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
