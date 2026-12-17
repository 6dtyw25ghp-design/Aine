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
