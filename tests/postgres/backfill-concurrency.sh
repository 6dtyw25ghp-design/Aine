#!/usr/bin/env sh
set -eu
FILE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
COMPOSE="$FILE_DIR/docker-compose.yml"
PSQL="docker compose -f $COMPOSE exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test"
USER_ID="00000000-0000-4000-8000-000000000071"

# A legacy account and snapshot exist before the ledger backfill.
$PSQL <<SQL
insert into auth.users (id, email) values ('$USER_ID', 'backfill-race@example.invalid');
insert into public.aine_data (user_id, data)
values ('$USER_ID', '{"writer":"before"}'::jsonb);
SQL

# Session A performs the migration's critical section and deliberately pauses
# after materializing the head, keeping both table locks until COMMIT.
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "begin;
      lock table public.aine_data in share row exclusive mode;
      lock table auth.users in share row exclusive mode;
      insert into public.aine_sync_heads (user_id, snapshot_exists)
      select u.id, (d.user_id is not null)
      from auth.users u left join public.aine_data d on d.user_id=u.id
      where u.id='$USER_ID'
      on conflict (user_id) do update set snapshot_exists=excluded.snapshot_exists;
      select pg_sleep(2);
      commit" >/dev/null &
BACKFILL_PID=$!

# Wait until the backfill holds its table lock before starting a legacy write.
LOCK_HELD=0
for attempt in $(seq 1 50); do
  LOCK_HELD=$($PSQL -Atc "select count(*) from pg_locks l
    join pg_class c on c.oid=l.relation
    where c.oid='public.aine_data'::regclass
      and l.mode='ShareRowExclusiveLock' and l.granted")
  if [ "$LOCK_HELD" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$LOCK_HELD" -eq 0 ]; then
  echo "Backfill race check failed: migration did not acquire aine_data lock" >&2
  wait "$BACKFILL_PID"
  exit 1
fi

LEGACY_OUT=$(mktemp)
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "update public.aine_data set data='{\"writer\":\"legacy-after-backfill\"}'::jsonb where user_id='$USER_ID'" \
  >"$LEGACY_OUT" 2>&1 &
LEGACY_PID=$!

# The REST-era write must remain blocked until the backfill commits.
BLOCKED=0
for attempt in $(seq 1 50); do
  BLOCKED=$($PSQL -Atc "select count(*) from pg_stat_activity
    where wait_event_type='Lock'
      and query like 'update public.aine_data set data=%'")
  if [ "$BLOCKED" -gt 0 ]; then break; fi
  sleep 0.1
done
if [ "$BLOCKED" -eq 0 ]; then
  echo "Backfill race check failed: legacy writer was not blocked by migration lock" >&2
  kill "$LEGACY_PID" 2>/dev/null || true
  wait "$BACKFILL_PID"
  exit 1
fi

wait "$BACKFILL_PID"
wait "$LEGACY_PID"
rm -f "$LEGACY_OUT"

STATE=$($PSQL -Atc "select h.snapshot_exists::text || ':' || (d.data->>'writer')
  from public.aine_sync_heads h
  join public.aine_data d on d.user_id=h.user_id
  where h.user_id='$USER_ID'")
if [ "$STATE" != "true:legacy-after-backfill" ]; then
  echo "Backfill race check failed: unexpected post-lock state $STATE" >&2
  exit 1
fi

$PSQL -c "delete from auth.users where id='$USER_ID'" >/dev/null
echo "Backfill lock race test passed (legacy write waited for backfill COMMIT)."
