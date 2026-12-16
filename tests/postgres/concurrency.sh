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
