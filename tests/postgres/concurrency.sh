#!/usr/bin/env sh
set -eu
FILE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
COMPOSE="$FILE_DIR/docker-compose.yml"
PSQL="docker compose -f $COMPOSE exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test"

$PSQL <<'SQL'
drop table if exists public.harness_counter;
create table public.harness_counter (id integer primary key, value integer not null);
insert into public.harness_counter values (1, 0);
SQL

# Two independent PostgreSQL sessions update the same row concurrently.
# PostgreSQL must serialize the row updates; both increments must survive.
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "begin; update public.harness_counter set value = value + 1 where id = 1; select pg_sleep(1); commit" &
PID_A=$!
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "begin; update public.harness_counter set value = value + 1 where id = 1; commit" &
PID_B=$!

wait "$PID_A"
wait "$PID_B"

RESULT=$($PSQL -Atc "select value from public.harness_counter where id = 1")
if [ "$RESULT" != "2" ]; then
  echo "Concurrency check failed: expected 2, got $RESULT" >&2
  exit 1
fi

echo "Two-session row-lock test passed (value=$RESULT)."

# Logical snapshot CAS: both sessions start from version 7; only the first
# transaction may publish version 8. The second waits, then sees the new version.
$PSQL <<'SQL'
drop table if exists public.harness_snapshot_head;
create table public.harness_snapshot_head (id integer primary key, snapshot_version bigint not null);
insert into public.harness_snapshot_head values (1, 7);
SQL

docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "begin; select snapshot_version from public.harness_snapshot_head where id=1 for update; update public.harness_snapshot_head set snapshot_version=8 where id=1 and snapshot_version=7; select pg_sleep(1); commit" >/dev/null &
CAS_A=$!
sleep 0.2
set +e
CAS_B_OUTPUT=$(docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "begin; select snapshot_version from public.harness_snapshot_head where id=1 for update; do \$\$ begin if (select snapshot_version from public.harness_snapshot_head where id=1) <> 7 then raise exception 'AINE_SNAPSHOT_CONFLICT'; end if; update public.harness_snapshot_head set snapshot_version=8 where id=1; end \$\$; commit" 2>&1)
CAS_B_STATUS=$?
set -e
wait "$CAS_A"
if [ "$CAS_B_STATUS" -eq 0 ] || ! printf '%s' "$CAS_B_OUTPUT" | grep -q 'AINE_SNAPSHOT_CONFLICT'; then
  echo "Snapshot CAS check failed: second writer did not receive expected conflict" >&2
  printf '%s\n' "$CAS_B_OUTPUT" >&2
  exit 1
fi
CAS_VERSION=$($PSQL -Atc "select snapshot_version from public.harness_snapshot_head where id=1")
if [ "$CAS_VERSION" != "8" ]; then
  echo "Snapshot CAS check failed: expected version 8, got $CAS_VERSION" >&2
  exit 1
fi
echo "Snapshot CAS serialization test passed (version=$CAS_VERSION; second writer conflicted)."


# Exercise the real SECURITY DEFINER commit RPC with two independent sessions.
# Writer A pauses inside the aine_data trigger while holding the per-user head
# lock. Writer B starts from the same snapshot_version and must wait, then
# receive the stable CAS conflict after A commits.
$PSQL <<'SQL'
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000031', 'concurrent-commit@example.invalid');
insert into public.aine_sync_heads (user_id)
values ('00000000-0000-4000-8000-000000000031');

create or replace function public.harness_delay_ledger_snapshot()
returns trigger
language plpgsql
as $$
begin
  if new.user_id = '00000000-0000-4000-8000-000000000031'::uuid then
    perform pg_sleep(2);
  end if;
  return new;
end
$$;

create trigger harness_delay_ledger_snapshot
before insert or update on public.aine_data
for each row execute function public.harness_delay_ledger_snapshot();
SQL

docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000031',false); select public.aine_sync_commit('51000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('writer','A'),'[]'::jsonb)" >/dev/null &
RPC_A=$!
LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event='PgSleep' and query like '%aine_sync_commit%'")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Ledger RPC concurrency check failed: writer A did not enter the delayed snapshot trigger" >&2
  wait "$RPC_A"
  exit 1
fi
set +e
RPC_B_OUTPUT=$(docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000031',false); select public.aine_sync_commit('51000000-0000-4000-8000-000000000002',1,0,jsonb_build_object('writer','B'),'[]'::jsonb)" 2>&1)
RPC_B_STATUS=$?
set -e
wait "$RPC_A"

if [ "$RPC_B_STATUS" -eq 0 ] || ! printf '%s' "$RPC_B_OUTPUT" | grep -q 'AINE_SNAPSHOT_CONFLICT'; then
  echo "Ledger RPC concurrency check failed: second writer did not receive AINE_SNAPSHOT_CONFLICT" >&2
  printf '%s\\n' "$RPC_B_OUTPUT" >&2
  exit 1
fi

RPC_STATE=$($PSQL -Atc "select h.account_epoch || ':' || h.snapshot_version || ':' || (d.data->>'writer') || ':' || (select count(*) from public.aine_sync_commit_receipts r where r.user_id=h.user_id) from public.aine_sync_heads h join public.aine_data d on d.user_id=h.user_id where h.user_id='00000000-0000-4000-8000-000000000031'")
if [ "$RPC_STATE" != "1:1:A:1" ]; then
  echo "Ledger RPC concurrency check failed: unexpected committed state $RPC_STATE" >&2
  exit 1
fi

$PSQL <<'SQL'
drop trigger harness_delay_ledger_snapshot on public.aine_data;
drop function public.harness_delay_ledger_snapshot();
delete from auth.users where id = '00000000-0000-4000-8000-000000000031';
SQL

echo "Ledger RPC two-session CAS test passed (writer A committed; writer B conflicted)."

# Two simultaneous requests with the same commit_id and identical payload.
# The second request must wait for the first receipt and return replay=true.
$PSQL <<'SQL'
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000032', 'concurrent-replay@example.invalid');
insert into public.aine_sync_heads (user_id)
values ('00000000-0000-4000-8000-000000000032');
create or replace function public.harness_delay_replay_snapshot()
returns trigger
language plpgsql
as 'begin
  if new.user_id = ''00000000-0000-4000-8000-000000000032''::uuid then
    perform pg_sleep(2);
  end if;
  return new;
end';
create trigger harness_delay_replay_snapshot
before insert or update on public.aine_data
for each row execute function public.harness_delay_replay_snapshot();
SQL

REPLAY_A=$(mktemp)
REPLAY_B=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000032',false); select public.aine_sync_commit('52000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('writer','same-operation'),'[{\"batch_id\":\"53000000-0000-4000-8000-000000000001\",\"payload\":[]} ]'::jsonb)" >"$REPLAY_A" 2>&1 &
REPLAY_PID_A=$!
LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event='PgSleep' and query like '%aine_sync_commit%' and query like '%52000000-0000-4000-8000-000000000001%'")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Commit replay concurrency check failed: first request did not hold the delayed head lock" >&2
  wait "$REPLAY_PID_A"
  exit 1
fi
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000032',false); select public.aine_sync_commit('52000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('writer','same-operation'),'[{\"batch_id\":\"53000000-0000-4000-8000-000000000001\",\"payload\":[]} ]'::jsonb)" >"$REPLAY_B" 2>&1 &
REPLAY_PID_B=$!
wait "$REPLAY_PID_A"
wait "$REPLAY_PID_B"
if ! grep -q '"replayed": false' "$REPLAY_A" || ! grep -q '"replayed": true' "$REPLAY_B"; then
  echo "Commit replay concurrency check failed: expected one new commit and one replay" >&2
  cat "$REPLAY_A" "$REPLAY_B" >&2
  exit 1
fi
rm -f "$REPLAY_A" "$REPLAY_B"
REPLAY_STATE=$($PSQL -Atc "select h.snapshot_version || ':' || h.ledger_version || ':' || (select count(*) from public.aine_tombstone_batches b where b.user_id=h.user_id) || ':' || (select count(*) from public.aine_sync_commit_receipts r where r.user_id=h.user_id) || ':' || (d.data->>'writer') from public.aine_sync_heads h join public.aine_data d on d.user_id=h.user_id where h.user_id='00000000-0000-4000-8000-000000000032'")
if [ "$REPLAY_STATE" != "1:1:1:1:same-operation" ]; then
  echo "Commit replay concurrency check failed: unexpected state $REPLAY_STATE" >&2
  exit 1
fi
$PSQL <<'SQL'
drop trigger harness_delay_replay_snapshot on public.aine_data;
drop function public.harness_delay_replay_snapshot();
delete from auth.users where id = '00000000-0000-4000-8000-000000000032';
SQL
echo "Ledger same-commit replay test passed (one commit, one replay)."

# Reset wins the head lock: a stale commit must wait, then fail on epoch.
$PSQL <<'SQL'
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000033', 'reset-commit-race@example.invalid');
insert into public.aine_sync_heads (user_id)
values ('00000000-0000-4000-8000-000000000033');
SQL
$PSQL -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000033',false); select public.aine_sync_commit('54000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('writer','seed'),'[]'::jsonb)" >/dev/null

$PSQL <<'SQL'
create or replace function public.harness_delay_ledger_reset()
returns trigger
language plpgsql
as 'begin
  if old.user_id = ''00000000-0000-4000-8000-000000000033''::uuid then
    perform pg_sleep(2);
  end if;
  return old;
end';
create trigger harness_delay_ledger_reset
before delete on public.aine_data
for each row execute function public.harness_delay_ledger_reset();
SQL

RESET_OUT=$(mktemp)
STALE_COMMIT_OUT=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000033',false); select public.aine_sync_reset('55000000-0000-4000-8000-000000000001',1)" >"$RESET_OUT" 2>&1 &
RESET_PID=$!
LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event='PgSleep' and query like '%aine_sync_reset%'")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Reset/commit concurrency check failed: reset did not enter the delayed delete trigger" >&2
  wait "$RESET_PID"
  exit 1
fi
set +e
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000033',false); select public.aine_sync_commit('54000000-0000-4000-8000-000000000002',1,1,jsonb_build_object('writer','stale'),'[]'::jsonb)" >"$STALE_COMMIT_OUT" 2>&1
STALE_COMMIT_STATUS=$?
set -e
wait "$RESET_PID"
if [ "$STALE_COMMIT_STATUS" -eq 0 ] || ! grep -q 'AINE_EPOCH_CHANGED' "$STALE_COMMIT_OUT"; then
  echo "Reset/commit concurrency check failed: stale commit did not receive AINE_EPOCH_CHANGED" >&2
  cat "$RESET_OUT" "$STALE_COMMIT_OUT" >&2
  exit 1
fi
if ! grep -q '"account_epoch": 2' "$RESET_OUT"; then
  echo "Reset/commit concurrency check failed: reset did not advance to epoch 2" >&2
  cat "$RESET_OUT" >&2
  exit 1
fi
rm -f "$RESET_OUT" "$STALE_COMMIT_OUT"
RESET_STATE=$($PSQL -Atc "select h.account_epoch || ':' || h.snapshot_version || ':' || h.snapshot_exists || ':' || exists(select 1 from public.aine_data d where d.user_id=h.user_id) || ':' || (select count(*) from public.aine_sync_commit_receipts r where r.user_id=h.user_id) || ':' || (select count(*) from public.aine_sync_reset_receipts r where r.user_id=h.user_id) from public.aine_sync_heads h where h.user_id='00000000-0000-4000-8000-000000000033'")
if [ "$RESET_STATE" != "2:2:false:false:0:1" ]; then
  echo "Reset/commit concurrency check failed: unexpected state $RESET_STATE" >&2
  exit 1
fi
$PSQL <<'SQL'
drop trigger harness_delay_ledger_reset on public.aine_data;
drop function public.harness_delay_ledger_reset();
delete from auth.users where id = '00000000-0000-4000-8000-000000000033';
SQL
echo "Ledger reset/commit serialization test passed (reset won; stale commit fenced)."

# A reader arriving during a commit waits on FOR SHARE and then observes
# the complete snapshot, ledger head and batch set from that commit.
$PSQL <<'SQL'
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000034', 'read-commit-race@example.invalid');
insert into public.aine_sync_heads (user_id)
values ('00000000-0000-4000-8000-000000000034');
create or replace function public.harness_delay_read_commit_snapshot()
returns trigger
language plpgsql
as 'begin
  if new.user_id = ''00000000-0000-4000-8000-000000000034''::uuid then
    perform pg_sleep(2);
  end if;
  return new;
end';
create trigger harness_delay_read_commit_snapshot
before insert or update on public.aine_data
for each row execute function public.harness_delay_read_commit_snapshot();
SQL

COMMIT_OUT=$(mktemp)
READ_OUT=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000034',false); select public.aine_sync_commit('56000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('state','committed-before-read'),'[{\"batch_id\":\"57000000-0000-4000-8000-000000000001\",\"payload\":[{\"tombstone\":1}]}]'::jsonb)" >"$COMMIT_OUT" 2>&1 &
COMMIT_PID=$!
LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event='PgSleep' and query like '%aine_sync_commit%' and query like '%56000000-0000-4000-8000-000000000001%'")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Read/commit concurrency check failed: writer did not enter the delayed snapshot trigger" >&2
  wait "$COMMIT_PID"
  exit 1
fi
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000034',false); select public.aine_sync_read(null,0,null,10)" >"$READ_OUT" 2>&1 &
READ_PID=$!
READER_ACTIVE=0
for attempt in $(seq 1 50); do
  READER_ACTIVE=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and query like '%aine_sync_read%' and query like '%00000000-0000-4000-8000-000000000034%'")
  if [ "$READER_ACTIVE" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$READER_ACTIVE" -eq 0 ]; then
  echo "Read/commit concurrency check failed: reader did not start while writer held the head" >&2
  wait "$COMMIT_PID"
  wait "$READ_PID"
  exit 1
fi
wait "$COMMIT_PID"
wait "$READ_PID"
if ! grep -q '"snapshot_version": 1' "$READ_OUT" \
   || ! grep -q '"ledger_version": 1' "$READ_OUT" \
   || ! grep -q '"state": "committed-before-read"' "$READ_OUT" \
   || ! grep -q '"seq": 1' "$READ_OUT"; then
  echo "Read/commit concurrency check failed: reader did not observe the complete commit" >&2
  cat "$COMMIT_OUT" "$READ_OUT" >&2
  exit 1
fi
rm -f "$COMMIT_OUT" "$READ_OUT"
$PSQL <<'SQL'
drop trigger harness_delay_read_commit_snapshot on public.aine_data;
drop function public.harness_delay_read_commit_snapshot();
delete from auth.users where id = '00000000-0000-4000-8000-000000000034';
SQL
echo "Ledger read/commit serialization test passed (reader observed full committed state)."

# A reader that starts first keeps the head FOR SHARE until its transaction
# ends; a concurrent writer must wait and then publish the next version.
$PSQL <<'SQL'
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000035', 'read-first-commit@example.invalid');
insert into public.aine_sync_heads (user_id)
values ('00000000-0000-4000-8000-000000000035');
SQL
$PSQL -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000035',false); select public.aine_sync_commit('58000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('state','before-read'),'[]'::jsonb)" >/dev/null

READ_FIRST_OUT=$(mktemp)
WRITER_OUT=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000035',false); begin; select public.aine_sync_read(1,0,null,10); select pg_sleep(2); commit" >"$READ_FIRST_OUT" 2>&1 &
READ_FIRST_PID=$!
READER_SLEEPING=0
for attempt in $(seq 1 50); do
  READER_SLEEPING=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event='PgSleep' and query like '%pg_sleep(2)%'")
  if [ "$READER_SLEEPING" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$READER_SLEEPING" -eq 0 ]; then
  echo "Read-first concurrency check failed: reader did not hold its transaction during the pause" >&2
  wait "$READ_FIRST_PID"
  exit 1
fi
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000035',false); select public.aine_sync_commit('58000000-0000-4000-8000-000000000002',1,1,jsonb_build_object('state','after-read'),'[]'::jsonb)" >"$WRITER_OUT" 2>&1 &
WRITER_PID=$!
WRITER_WAITING=0
for attempt in $(seq 1 50); do
  WRITER_WAITING=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event_type='Lock' and query like '%aine_sync_commit%' and query like '%58000000-0000-4000-8000-000000000002%'")
  if [ "$WRITER_WAITING" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$WRITER_WAITING" -eq 0 ]; then
  echo "Read-first concurrency check failed: commit did not wait for the reader's FOR SHARE lock" >&2
  wait "$READ_FIRST_PID"
  wait "$WRITER_PID"
  cat "$READ_FIRST_OUT" "$WRITER_OUT" >&2
  exit 1
fi
wait "$READ_FIRST_PID"
wait "$WRITER_PID"
if ! grep -q '"snapshot_version": 1' "$READ_FIRST_OUT" \
   || ! grep -q '"state": "before-read"' "$READ_FIRST_OUT" \
   || ! grep -q '"snapshot_version": 2' "$WRITER_OUT"; then
  echo "Read-first concurrency check failed: reader/writer versions were not serialized" >&2
  cat "$READ_FIRST_OUT" "$WRITER_OUT" >&2
  exit 1
fi
rm -f "$READ_FIRST_OUT" "$WRITER_OUT"
READ_FIRST_STATE=$($PSQL -Atc "select h.snapshot_version || ':' || (d.data->>'state') from public.aine_sync_heads h join public.aine_data d on d.user_id=h.user_id where h.user_id='00000000-0000-4000-8000-000000000035'")
if [ "$READ_FIRST_STATE" != "2:after-read" ]; then
  echo "Read-first concurrency check failed: unexpected final state $READ_FIRST_STATE" >&2
  exit 1
fi
delete_user_sql="delete from auth.users where id = '00000000-0000-4000-8000-000000000035';"
$PSQL -c "$delete_user_sql"
echo "Ledger read-first/commit serialization test passed (writer waited for FOR SHARE)."

# Commit wins the head lock: a reset waits, then clears the committed state
# and advances the epoch without allowing the old snapshot to reappear.
$PSQL <<'SQL'
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000036', 'commit-reset-race@example.invalid');
insert into public.aine_sync_heads (user_id)
values ('00000000-0000-4000-8000-000000000036');
create or replace function public.harness_delay_commit_reset_snapshot()
returns trigger
language plpgsql
as 'begin
  if new.user_id = ''00000000-0000-4000-8000-000000000036''::uuid then
    perform pg_sleep(2);
  end if;
  return new;
end';
create trigger harness_delay_commit_reset_snapshot
before insert or update on public.aine_data
for each row execute function public.harness_delay_commit_reset_snapshot();
SQL

COMMIT_FIRST_OUT=$(mktemp)
RESET_AFTER_OUT=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000036',false); select public.aine_sync_commit('59000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('state','commit-wins'),'[{\"batch_id\":\"5a000000-0000-4000-8000-000000000001\",\"payload\":[]}]'::jsonb)" >"$COMMIT_FIRST_OUT" 2>&1 &
COMMIT_FIRST_PID=$!
LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event='PgSleep' and query like '%aine_sync_commit%' and query like '%59000000-0000-4000-8000-000000000001%'")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Commit-first reset check failed: commit did not enter the delayed snapshot trigger" >&2
  wait "$COMMIT_FIRST_PID"
  exit 1
fi
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000036',false); select public.aine_sync_reset('5b000000-0000-4000-8000-000000000001',1)" >"$RESET_AFTER_OUT" 2>&1 &
RESET_AFTER_PID=$!
RESET_WAITING=0
for attempt in $(seq 1 50); do
  RESET_WAITING=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event_type='Lock' and query like '%aine_sync_reset%' and query like '%5b000000-0000-4000-8000-000000000001%'")
  if [ "$RESET_WAITING" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$RESET_WAITING" -eq 0 ]; then
  echo "Commit-first reset check failed: reset did not wait for the in-flight commit" >&2
  wait "$COMMIT_FIRST_PID"
  wait "$RESET_AFTER_PID"
  cat "$COMMIT_FIRST_OUT" "$RESET_AFTER_OUT" >&2
  exit 1
fi
wait "$COMMIT_FIRST_PID"
wait "$RESET_AFTER_PID"
if ! grep -q '"snapshot_version": 1' "$COMMIT_FIRST_OUT" \
   || ! grep -q '"account_epoch": 2' "$RESET_AFTER_OUT"; then
  echo "Commit-first reset check failed: commit/reset responses are unexpected" >&2
  cat "$COMMIT_FIRST_OUT" "$RESET_AFTER_OUT" >&2
  exit 1
fi
rm -f "$COMMIT_FIRST_OUT" "$RESET_AFTER_OUT"
$PSQL <<'SQL'
drop trigger harness_delay_commit_reset_snapshot on public.aine_data;
drop function public.harness_delay_commit_reset_snapshot();
SQL
COMMIT_RESET_STATE=$($PSQL -Atc "select h.account_epoch || ':' || h.snapshot_version || ':' || h.ledger_version || ':' || h.snapshot_exists || ':' || exists(select 1 from public.aine_data d where d.user_id=h.user_id) || ':' || (select count(*) from public.aine_tombstone_batches b where b.user_id=h.user_id) || ':' || (select count(*) from public.aine_sync_commit_receipts r where r.user_id=h.user_id) || ':' || (select count(*) from public.aine_sync_reset_receipts r where r.user_id=h.user_id) from public.aine_sync_heads h where h.user_id='00000000-0000-4000-8000-000000000036'")
if [ "$COMMIT_RESET_STATE" != "2:2:1:false:false:0:0:1" ]; then
  echo "Commit-first reset check failed: reset did not leave an empty fenced epoch: $COMMIT_RESET_STATE" >&2
  exit 1
fi
$PSQL -c "delete from auth.users where id = '00000000-0000-4000-8000-000000000036'"
echo "Ledger commit-first/reset serialization test passed (reset cleared committed state)."

# Two different users hold different head rows: a slow commit for A must not
# block an independent commit for B.
$PSQL <<'SQL'
insert into auth.users (id, email) values
 ('00000000-0000-4000-8000-000000000038', 'independent-a@example.invalid'),
 ('00000000-0000-4000-8000-000000000039', 'independent-b@example.invalid');
insert into public.aine_sync_heads (user_id) values
 ('00000000-0000-4000-8000-000000000038'),
 ('00000000-0000-4000-8000-000000000039');
create or replace function public.harness_delay_independent_user()
returns trigger
language plpgsql
as 'begin
  if new.user_id = ''00000000-0000-4000-8000-000000000038''::uuid then
    perform pg_sleep(3);
  end if;
  return new;
end';
create trigger harness_delay_independent_user
before insert or update on public.aine_data
for each row execute function public.harness_delay_independent_user();
SQL

INDEPENDENT_A_OUT=$(mktemp)
INDEPENDENT_B_OUT=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000038',false); select public.aine_sync_commit('5c000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('writer','A'),'[]'::jsonb)" >"$INDEPENDENT_A_OUT" 2>&1 &
INDEPENDENT_A_PID=$!
LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event='PgSleep' and query like '%aine_sync_commit%' and query like '%5c000000-0000-4000-8000-000000000001%'")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Independent-account concurrency check failed: user A did not enter the delayed trigger" >&2
  wait "$INDEPENDENT_A_PID"
  exit 1
fi
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000039',false); select public.aine_sync_commit('5d000000-0000-4000-8000-000000000001',1,0,jsonb_build_object('writer','B'),'[]'::jsonb)" >"$INDEPENDENT_B_OUT" 2>&1 &
INDEPENDENT_B_PID=$!
wait "$INDEPENDENT_B_PID"
A_STILL_SLEEPING=$($PSQL -Atc "select count(*) from pg_stat_activity where state='active' and wait_event='PgSleep' and query like '%5c000000-0000-4000-8000-000000000001%'")
if [ "$A_STILL_SLEEPING" -eq 0 ] || ! grep -q '"snapshot_version": 1' "$INDEPENDENT_B_OUT"; then
  echo "Independent-account concurrency check failed: user B did not commit while A was still paused" >&2
  cat "$INDEPENDENT_A_OUT" "$INDEPENDENT_B_OUT" >&2
  wait "$INDEPENDENT_A_PID"
  exit 1
fi
wait "$INDEPENDENT_A_PID"
if ! grep -q '"snapshot_version": 1' "$INDEPENDENT_A_OUT"; then
  echo "Independent-account concurrency check failed: user A did not commit" >&2
  cat "$INDEPENDENT_A_OUT" >&2
  exit 1
fi
rm -f "$INDEPENDENT_A_OUT" "$INDEPENDENT_B_OUT"
$PSQL <<'SQL'
drop trigger harness_delay_independent_user on public.aine_data;
drop function public.harness_delay_independent_user();
delete from auth.users
where id in ('00000000-0000-4000-8000-000000000038','00000000-0000-4000-8000-000000000039');
SQL
echo "Ledger independent-account concurrency test passed (B committed while A was paused)."
