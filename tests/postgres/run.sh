#!/usr/bin/env sh
set -eu
FILE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
COMPOSE="$FILE_DIR/docker-compose.yml"

docker compose -f "$COMPOSE" up -d --wait
cleanup() {
  docker compose -f "$COMPOSE" down -v
}
trap cleanup EXIT INT TERM

docker compose -f "$COMPOSE" exec -T db \
  psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/smoke.sql
