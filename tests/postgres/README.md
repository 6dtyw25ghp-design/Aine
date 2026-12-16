# PostgreSQL test harness

This directory contains an isolated PostgreSQL 16 environment for future ledger integration tests.

## Start and smoke-test

Requires Docker Engine and Docker Compose v2:

```sh
docker compose -f tests/postgres/docker-compose.yml up -d --wait
docker compose -f tests/postgres/docker-compose.yml exec -T db \
  psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/smoke.sql
docker compose -f tests/postgres/docker-compose.yml down -v
```

The database is disposable. It listens on host port 55432 and uses test-only credentials. Never point this compose file at production data.

## Supabase compatibility boundary

`bootstrap.sql` creates only the minimum test fixtures:
- `anon` and `authenticated` roles;
- `auth.users`;
- `auth.uid()`, backed by PostgreSQL's `request.jwt.claim.sub` setting.

This is not a full Supabase emulator. It does not reproduce PostgREST, GoTrue, Supabase's role memberships, extensions, or production RLS defaults. Tests that depend on those behaviors must run against Supabase CLI/local in a later phase.

## Ledger test entry point

Add the ledger migration fixture and two-session SQL tests here only after the RPC/schema contract is frozen. Tests must use separate database connections for lock races; a single transaction with sequential statements cannot prove concurrency. Keep production migrations in the project's chosen migration directory, not in this harness.

The smoke test currently validates only database bootstrap and identity resolution. It does not claim that any ledger RPC or RLS policy is implemented.
