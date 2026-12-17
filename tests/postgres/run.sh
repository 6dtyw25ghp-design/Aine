#!/usr/bin/env sh
set -eu
FILE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
COMPOSE="$FILE_DIR/docker-compose.yml"

docker compose -f "$COMPOSE" up -d --wait
cleanup() {
  docker compose -f "$COMPOSE" down -v
}
trap cleanup EXIT INT TERM

for script in \
  smoke.sql \
  ledger-schema.sql \
  ledger-schema-test.sql \
  ledger-read-rpc.sql \
  ledger-read-rpc-test.sql \
  ledger-write-rpc.sql \
  ledger-write-rpc-test.sql \
  ledger-backfill-test.sql \
  ledger-legacy-compatibility.sql \
  ledger-legacy-compatibility-test.sql
do
  docker compose -f "$COMPOSE" exec -T db \
    psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f "/tests/$script"
done

sh "$FILE_DIR/concurrency.sh"
sh "$FILE_DIR/legacy-compatibility-concurrency.sh"
sh "$FILE_DIR/postgrest-smoke.sh"
