#!/usr/bin/env sh
set -eu
FILE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
COMPOSE="$FILE_DIR/docker-compose.yml"
PSQL="docker compose -f $COMPOSE exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test"
USER_ID="00000000-0000-4000-8000-000000000093"

$PSQL <<SQL
insert into auth.users (id, email) values ('$USER_ID', 'legacy-ledger-race@example.invalid');
insert into public.aine_sync_heads (user_id) values ('$USER_ID');
SQL

# Seed through the authenticated legacy route. The trigger must advance v0 -> v1.
$PSQL -c "set role authenticated;
  select set_config('request.jwt.claim.sub','$USER_ID',false);
  insert into public.aine_data (user_id,data) values ('$USER_ID',jsonb_build_object('writer','seed'))" >/dev/null
STAMP=$($PSQL -Atc "select updated_at::text from public.aine_data where user_id='$USER_ID'")

# Test-only pause points: the legacy statement pause is ordered after the
# compatibility BEFORE STATEMENT trigger, so the advisory lock is already held.
$PSQL <<SQL
create or replace function public.harness_delay_legacy_statement()
returns trigger language plpgsql as \$\$
begin
  if current_setting('application_name',true) = 'legacy-writer'
     and auth.uid() = '$USER_ID'::uuid then
    perform pg_sleep(2);
  end if;
  return null;
end
\$\$;
create trigger zz_harness_delay_legacy_statement
before update on public.aine_data
for each statement execute function public.harness_delay_legacy_statement();

create or replace function public.harness_delay_ledger_head()
returns trigger language plpgsql as \$\$
begin
  if new.user_id = '$USER_ID'::uuid
     and current_setting('application_name',true) = 'ledger-writer' then
    perform pg_sleep(2);
  end if;
  return new;
end
\$\$;
create trigger harness_delay_ledger_head
before update on public.aine_sync_heads
for each row execute function public.harness_delay_ledger_head();
SQL

# Case 1: legacy takes the per-account lock first. Ledger must wait, then CAS-conflict.
LEGACY_OUT=$(mktemp)
LEDGER_OUT=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated;
      select set_config('request.jwt.claim.sub','$USER_ID',false);
      set application_name='legacy-writer';
      update public.aine_data set data=jsonb_build_object('writer','legacy-first')
      where user_id='$USER_ID' and updated_at='$STAMP'" >"$LEGACY_OUT" 2>&1 &
LEGACY_PID=$!

LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_stat_activity
    where application_name='legacy-writer' and state='active' and wait_event='PgSleep'")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Legacy-first race: legacy statement did not pause after acquiring advisory lock" >&2
  wait "$LEGACY_PID" || true
  exit 1
fi

set +e
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated;
      select set_config('request.jwt.claim.sub','$USER_ID',false);
      set application_name='ledger-writer';
      select public.aine_sync_commit('63000000-0000-4000-8000-000000000001',1,1,
        jsonb_build_object('writer','ledger-loses-cas'),'[]'::jsonb)" >"$LEDGER_OUT" 2>&1
LEDGER_STATUS=$?
set -e
wait "$LEGACY_PID"
if [ "$LEDGER_STATUS" -eq 0 ] || ! grep -q 'AINE_SNAPSHOT_CONFLICT' "$LEDGER_OUT"; then
  echo "Legacy-first race: ledger did not wait and reject its stale snapshot version" >&2
  cat "$LEGACY_OUT" "$LEDGER_OUT" >&2
  exit 1
fi
STATE=$($PSQL -Atc "select h.snapshot_version || ':' || (d.data->>'writer')
  from public.aine_sync_heads h join public.aine_data d on d.user_id=h.user_id
  where h.user_id='$USER_ID'")
if [ "$STATE" != "2:legacy-first" ]; then
  echo "Legacy-first race: unexpected committed state $STATE" >&2
  exit 1
fi
rm -f "$LEGACY_OUT" "$LEDGER_OUT"
$PSQL -c "drop trigger zz_harness_delay_legacy_statement on public.aine_data;
  drop function public.harness_delay_legacy_statement();" >/dev/null

# Case 2: ledger takes the lock first. A stale REST PATCH must wait, then match
# zero rows because the ledger trigger changed updated_at.
STAMP=$($PSQL -Atc "select updated_at::text from public.aine_data where user_id='$USER_ID'")
LEDGER_OUT=$(mktemp)
LEGACY_OUT=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated;
      select set_config('request.jwt.claim.sub','$USER_ID',false);
      set application_name='ledger-writer';
      select public.aine_sync_commit('63000000-0000-4000-8000-000000000002',1,2,
        jsonb_build_object('writer','ledger-first'),'[]'::jsonb)" >"$LEDGER_OUT" 2>&1 &
LEDGER_PID=$!

LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_stat_activity
    where application_name='ledger-writer' and state='active' and wait_event='PgSleep'")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Ledger-first race: commit did not pause while holding the account lock" >&2
  wait "$LEDGER_PID" || true
  exit 1
fi

docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated;
      select set_config('request.jwt.claim.sub','$USER_ID',false);
      set application_name='legacy-writer';
      update public.aine_data set data=jsonb_build_object('writer','stale-legacy')
      where user_id='$USER_ID' and updated_at='$STAMP'" >"$LEGACY_OUT" 2>&1 &
LEGACY_PID=$!
WAITING=0
for attempt in $(seq 1 50); do
  WAITING=$($PSQL -Atc "select count(*) from pg_stat_activity
    where application_name='legacy-writer' and state='active' and wait_event_type='Lock'")
  if [ "$WAITING" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$WAITING" -eq 0 ]; then
  echo "Ledger-first race: stale legacy PATCH did not wait on the account lock" >&2
  kill "$LEGACY_PID" 2>/dev/null || true
  wait "$LEDGER_PID"
  exit 1
fi

wait "$LEDGER_PID"
wait "$LEGACY_PID"
STATE=$($PSQL -Atc "select h.snapshot_version || ':' || (d.data->>'writer')
  from public.aine_sync_heads h join public.aine_data d on d.user_id=h.user_id
  where h.user_id='$USER_ID'")
if [ "$STATE" != "3:ledger-first" ]; then
  echo "Ledger-first race: stale legacy PATCH overwrote the ledger snapshot: $STATE" >&2
  cat "$LEDGER_OUT" "$LEGACY_OUT" >&2
  exit 1
fi

rm -f "$LEDGER_OUT" "$LEGACY_OUT"
$PSQL -c "drop trigger harness_delay_ledger_head on public.aine_sync_heads;
  drop function public.harness_delay_ledger_head();" >/dev/null

# Recreate the legacy statement pause for the legacy-vs-legacy cases.
# State here: snapshot_version 3, writer 'ledger-first'.
$PSQL <<SQL
create or replace function public.harness_delay_legacy_statement()
returns trigger language plpgsql as \$\$
begin
  if current_setting('application_name',true) = 'legacy-writer'
     and auth.uid() = '$USER_ID'::uuid then
    perform pg_sleep(2);
  end if;
  return null;
end
\$\$;
create trigger zz_harness_delay_legacy_statement
before update on public.aine_data
for each statement execute function public.harness_delay_legacy_statement();
SQL

wait_for_sleep() {
  # $1 = application_name expected to be paused in PgSleep
  HELD=0
  for attempt in $(seq 1 50); do
    HELD=$($PSQL -Atc "select count(*) from pg_stat_activity
      where application_name='$1' and state='active' and wait_event='PgSleep'")
    if [ "$HELD" -gt 0 ]; then break; fi
    sleep 0.1
  done
  [ "$HELD" -gt 0 ]
}
wait_for_lock() {
  # $1 = application_name expected to be waiting on a lock
  WAITING=0
  for attempt in $(seq 1 50); do
    WAITING=$($PSQL -Atc "select count(*) from pg_stat_activity
      where application_name='$1' and state='active' and wait_event_type='Lock'")
    if [ "$WAITING" -gt 0 ]; then break; fi
    sleep 0.1
  done
  [ "$WAITING" -gt 0 ]
}
legacy_update() {
  # $1 = application_name, $2 = writer value, $3 = extra WHERE clause
  docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
    -c "set role authenticated;
        select set_config('request.jwt.claim.sub','$USER_ID',false);
        set application_name='$1';
        update public.aine_data set data=jsonb_build_object('writer','$2')
        where user_id='$USER_ID' $3"
}

# Case 3: legacy vs legacy, both conditional on the same updated_at.
# The first takes the account lock; the loser must wait, then match
# zero rows. Version advances exactly once (3 -> 4).
STAMP=$($PSQL -Atc "select updated_at::text from public.aine_data where user_id='$USER_ID'")
WINNER_OUT=$(mktemp)
LOSER_OUT=$(mktemp)
legacy_update legacy-writer legacy-cas-winner "and updated_at='$STAMP'" >"$WINNER_OUT" 2>&1 &
WINNER_PID=$!
if ! wait_for_sleep legacy-writer; then
  echo "Legacy CAS race: winner did not pause after acquiring advisory lock" >&2
  wait "$WINNER_PID" || true
  exit 1
fi
legacy_update legacy-cas-loser legacy-cas-loser "and updated_at='$STAMP'" >"$LOSER_OUT" 2>&1 &
LOSER_PID=$!
if ! wait_for_lock legacy-cas-loser; then
  echo "Legacy CAS race: loser did not wait on the account lock" >&2
  kill "$LOSER_PID" 2>/dev/null || true
  wait "$WINNER_PID"
  exit 1
fi
wait "$WINNER_PID"
wait "$LOSER_PID"
if ! grep -q 'UPDATE 1' "$WINNER_OUT" || ! grep -q 'UPDATE 0' "$LOSER_OUT"; then
  echo "Legacy CAS race: expected winner UPDATE 1 and loser UPDATE 0" >&2
  cat "$WINNER_OUT" "$LOSER_OUT" >&2
  exit 1
fi
STATE=$($PSQL -Atc "select h.snapshot_version || ':' || (d.data->>'writer')
  from public.aine_sync_heads h join public.aine_data d on d.user_id=h.user_id
  where h.user_id='$USER_ID'")
if [ "$STATE" != "4:legacy-cas-winner" ]; then
  echo "Legacy CAS race: unexpected committed state $STATE" >&2
  exit 1
fi
rm -f "$WINNER_OUT" "$LOSER_OUT"

# Case 4: legacy vs legacy, both unconditional. They must serialize
# on the account lock without deadlock, both apply, and the version
# advances twice (4 -> 6); the second writer wins the snapshot.
FIRST_OUT=$(mktemp)
SECOND_OUT=$(mktemp)
legacy_update legacy-writer legacy-uncond-first "" >"$FIRST_OUT" 2>&1 &
FIRST_PID=$!
if ! wait_for_sleep legacy-writer; then
  echo "Legacy unconditional race: first writer did not pause" >&2
  wait "$FIRST_PID" || true
  exit 1
fi
legacy_update legacy-uncond-second legacy-uncond-second "" >"$SECOND_OUT" 2>&1 &
SECOND_PID=$!
if ! wait_for_lock legacy-uncond-second; then
  echo "Legacy unconditional race: second writer did not wait on the account lock" >&2
  kill "$SECOND_PID" 2>/dev/null || true
  wait "$FIRST_PID"
  exit 1
fi
wait "$FIRST_PID"
wait "$SECOND_PID"
if ! grep -q 'UPDATE 1' "$FIRST_OUT" || ! grep -q 'UPDATE 1' "$SECOND_OUT"; then
  echo "Legacy unconditional race: both updates must apply exactly once" >&2
  cat "$FIRST_OUT" "$SECOND_OUT" >&2
  exit 1
fi
STATE=$($PSQL -Atc "select h.snapshot_version || ':' || (d.data->>'writer')
  from public.aine_sync_heads h join public.aine_data d on d.user_id=h.user_id
  where h.user_id='$USER_ID'")
if [ "$STATE" != "6:legacy-uncond-second" ]; then
  echo "Legacy unconditional race: unexpected committed state $STATE" >&2
  exit 1
fi
rm -f "$FIRST_OUT" "$SECOND_OUT"
$PSQL -c "drop trigger zz_harness_delay_legacy_statement on public.aine_data;
  drop function public.harness_delay_legacy_statement();" >/dev/null

# Case 5: aine_sync_read during an in-flight legacy write. The pause
# is an AFTER ROW trigger named to fire after the head-advance
# trigger, so the head row is already updated and locked inside the
# writer transaction. The reader must wait on the head share lock
# and then return the new snapshot with its new version (6 -> 7),
# never the new data with the old version or vice versa.
$PSQL <<SQL
create or replace function public.harness_delay_legacy_after()
returns trigger language plpgsql as \$\$
begin
  if current_setting('application_name',true) = 'legacy-read-writer'
     and auth.uid() = '$USER_ID'::uuid then
    perform pg_sleep(2);
  end if;
  return null;
end
\$\$;
create trigger zz_harness_delay_legacy_after
after update on public.aine_data
for each row execute function public.harness_delay_legacy_after();
SQL
WRITER_OUT=$(mktemp)
READER_OUT=$(mktemp)
legacy_update legacy-read-writer legacy-read-new "" >"$WRITER_OUT" 2>&1 &
WRITER_PID=$!
if ! wait_for_sleep legacy-read-writer; then
  echo "Read-during-legacy race: writer did not pause after advancing the head" >&2
  wait "$WRITER_PID" || true
  exit 1
fi
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -At \
  -c "set role authenticated;
      select set_config('request.jwt.claim.sub','$USER_ID',false);
      set application_name='sync-reader';
      select (r->>'snapshot_version') || ':' || (r#>>'{snapshot,data,writer}')
      from public.aine_sync_read(null,0,null,1) as r" >"$READER_OUT" 2>&1 &
READER_PID=$!
if ! wait_for_lock sync-reader; then
  echo "Read-during-legacy race: reader did not wait on the head lock" >&2
  kill "$READER_PID" 2>/dev/null || true
  wait "$WRITER_PID"
  exit 1
fi
wait "$WRITER_PID"
wait "$READER_PID"
if ! grep -q '^7:legacy-read-new$' "$READER_OUT"; then
  echo "Read-during-legacy race: reader returned an incoherent snapshot/version" >&2
  cat "$WRITER_OUT" "$READER_OUT" >&2
  exit 1
fi
rm -f "$WRITER_OUT" "$READER_OUT"

$PSQL <<SQL
drop trigger zz_harness_delay_legacy_after on public.aine_data;
drop function public.harness_delay_legacy_after();
delete from auth.users where id='$USER_ID';
SQL
echo "Legacy/ledger lock-order races passed in both directions."
echo "Legacy-vs-legacy CAS, unconditional serialization and read coherence passed."
