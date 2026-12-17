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

$PSQL <<SQL
drop trigger harness_delay_ledger_head on public.aine_sync_heads;
drop function public.harness_delay_ledger_head();
delete from auth.users where id='$USER_ID';
SQL
rm -f "$LEDGER_OUT" "$LEGACY_OUT"
echo "Legacy/ledger lock-order races passed in both directions."
