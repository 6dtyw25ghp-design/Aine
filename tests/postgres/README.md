# PostgreSQL test harness

This directory contains an isolated PostgreSQL 16 environment for ledger integration testing.

## Start and test

Requires Docker Engine and Docker Compose v2:

```sh
docker compose -f tests/postgres/docker-compose.yml up -d --wait
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/smoke.sql
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/ledger-schema.sql
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/ledger-schema-test.sql
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/ledger-read-rpc.sql
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/ledger-read-rpc-test.sql
sh tests/postgres/concurrency.sh
docker compose -f tests/postgres/docker-compose.yml down -v
```

The database is disposable, listens on host port 55432 and uses test-only credentials. Never point it at production data.

## Supabase compatibility boundary

`bootstrap.sql` creates test-only `anon` and `authenticated` roles, `auth.users`, `auth.uid()`, a minimal RLS-protected `aine_data` table and local `pgcrypto` in an `extensions` schema. This is not a full Supabase emulator: it does not reproduce PostgREST, GoTrue, Supabase role memberships, extension management or production RLS defaults.

## Ledger schema and read RPC fixtures

`ledger-schema.sql` creates the four ledger tables, constraints, indexes and RLS settings. It grants no direct table access to client roles and defines no client policies. `ledger-schema-test.sql` checks SHA-256 availability, RLS, grants, batch size and Auth-user cascades.

`ledger-read-rpc.sql` implements only the read RPC in the isolated harness. `ledger-read-rpc-test.sql` checks authenticated execution, user isolation, first-page snapshot consistency, fixed-cursor pagination, stale-epoch rejection, the unprovisioned/auth errors, and the post-reset state where `snapshot_version` remains monotonic while `snapshot_exists` is false.

These files are test fixtures, not production migrations. Commit, reset and capabilities RPCs remain unimplemented.

`ledger-read-rpc.sql` adds the first test-only RPC, `aine_sync_read`, with `SECURITY DEFINER`, identity from `auth.uid()`, head row share-locking, snapshot existence invariant, and fixed-through-sequence pagination. `ledger-read-rpc-test.sql` checks authenticated access, snapshot presence/absence, pagination, and isolation by JWT subject. This is still only the local PostgreSQL harness, not a Supabase/PostgREST deployment.

## Concurrency boundary

The two-session test uses independent `psql` processes to verify PostgreSQL row-lock behavior and snapshot-version CAS serialization. The RPC fixture is not a full Supabase emulator and does not prove PostgREST, production SECURITY DEFINER ownership, or actual project RLS configuration. Production migrations remain separate from this harness.
