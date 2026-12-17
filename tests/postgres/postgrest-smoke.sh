#!/usr/bin/env sh
set -eu
FILE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
COMPOSE="$FILE_DIR/docker-compose.yml"
BASE_URL="http://127.0.0.1:13000"
JWT_SECRET="aine-postgrest-test-secret-0123456789"
TEST_USER="00000000-0000-4000-8000-000000000070"
TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT INT TERM

docker compose -f "$COMPOSE" --profile postgrest up -d --wait postgrest
docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "notify pgrst, 'reload schema';"

HTTP_STATUS=000
for attempt in $(seq 1 40); do
  HTTP_STATUS=$(curl -sS -o "$TMP" -w '%{http_code}' "$BASE_URL/" || true)
  if [ "$HTTP_STATUS" = "200" ]; then break; fi
  sleep 0.25
done
if [ "$HTTP_STATUS" != "200" ]; then
  echo "PostgREST did not become ready (HTTP $HTTP_STATUS):" >&2
  cat "$TMP" >&2
  exit 1
fi

docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test <<SQL
insert into auth.users (id, email) values ('$TEST_USER', 'postgrest-smoke@example.invalid');
insert into public.aine_sync_heads (user_id) values ('$TEST_USER');
SQL

b64url() {
  openssl base64 -A | tr '+/' '-_' | tr -d '='
}
HEADER=$(printf '%s' '{"alg":"HS256","typ":"JWT"}' | b64url)
PAYLOAD=$(printf '%s' '{"role":"authenticated","sub":"'$TEST_USER'","aud":"authenticated","exp":1893456000}' | b64url)
SIGNATURE=$(printf '%s' "$HEADER.$PAYLOAD" | openssl dgst -sha256 -hmac "$JWT_SECRET" -binary | b64url)
TOKEN="$HEADER.$PAYLOAD.$SIGNATURE"

AUTH_HEADER="Authorization: Bearer $TOKEN"
JSON_HEADER="Content-Type: application/json"

CAPS_STATUS=000
for attempt in $(seq 1 40); do
  CAPS_STATUS=$(curl -sS -o "$TMP" -w '%{http_code}' -X POST \
    "$BASE_URL/rpc/aine_sync_capabilities" -H "$AUTH_HEADER" -H "$JSON_HEADER" -d '{}')
  if [ "$CAPS_STATUS" = "200" ]; then break; fi
  sleep 0.25
done
if [ "$CAPS_STATUS" != "200" ]; then
  echo "PostgREST did not expose authenticated capabilities RPC (HTTP $CAPS_STATUS):" >&2
  cat "$TMP" >&2
  exit 1
fi
CAPABILITIES=$(cat "$TMP")
printf '%s' "$CAPABILITIES" | grep -q '"provisioned": true'
printf '%s' "$CAPABILITIES" | grep -q '"account_epoch": 1'

READ_BEFORE=$(curl -fsS -X POST "$BASE_URL/rpc/aine_sync_read" \
  -H "$AUTH_HEADER" -H "$JSON_HEADER" \
  -d '{"p_expected_account_epoch":1,"p_after_seq":0,"p_through_seq":null,"p_limit":10}')
printf '%s' "$READ_BEFORE" | grep -q '"snapshot_exists": false'

COMMIT=$(curl -fsS -X POST "$BASE_URL/rpc/aine_sync_commit" \
  -H "$AUTH_HEADER" -H "$JSON_HEADER" \
  -d '{"p_commit_id":"79000000-0000-4000-8000-000000000001","p_expected_account_epoch":1,"p_expected_snapshot_version":0,"p_snapshot":{"state":"postgrest-roundtrip"},"p_batches":[]}')
printf '%s' "$COMMIT" | grep -q '"snapshot_version": 1'

READ_AFTER=$(curl -fsS -X POST "$BASE_URL/rpc/aine_sync_read" \
  -H "$AUTH_HEADER" -H "$JSON_HEADER" \
  -d '{"p_expected_account_epoch":1,"p_after_seq":0,"p_through_seq":null,"p_limit":10}')
printf '%s' "$READ_AFTER" | grep -q '"state": "postgrest-roundtrip"'

ANON_STATUS=$(curl -sS -o "$TMP" -w '%{http_code}' -X POST \
  "$BASE_URL/rpc/aine_sync_capabilities" -H "$JSON_HEADER" -d '{}')
case "$ANON_STATUS" in
  401|403|404) ;;
  *) echo "PostgREST anon RPC should be denied (HTTP $ANON_STATUS):" >&2; cat "$TMP" >&2; exit 1 ;;
esac

TABLE_STATUS=$(curl -sS -o "$TMP" -w '%{http_code}' \
  "$BASE_URL/aine_sync_heads?select=user_id" -H "$AUTH_HEADER")
case "$TABLE_STATUS" in
  401|403|404) ;;
  *) echo "PostgREST direct ledger table access should be denied (HTTP $TABLE_STATUS):" >&2; cat "$TMP" >&2; exit 1 ;;
esac

docker compose -f "$COMPOSE" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test \
  -c "delete from auth.users where id = '$TEST_USER';"

echo "PostgREST JWT/auth.uid, capabilities, read, commit and table isolation tests passed."
