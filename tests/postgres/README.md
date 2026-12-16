# PostgreSQL test harness

This directory contains an isolated PostgreSQL 16 environment for ledger integration testing.

## Start and test

Requires Docker Engine and Docker Compose v2:

```sh
docker compose -f tests/postgres/docker-compose.yml up -d --wait
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/smoke.sql
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/ledger-schema.sql
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/ledger-schema-test.sql
sh tests/postgres/concurrency.sh
docker compose -f tests/postgres/docker-compose.yml down -v
```

The database is disposable, listens on host port 55432 and uses test-only credentials. Never point it at production data.

## Supabase compatibility boundary

`bootstrap.sql` creates the minimum test fixtures: `anon` and `authenticated` roles, `auth.users`, `auth.uid()` backed by the JWT subject setting, and local `pgcrypto` in an `extensions` schema. This is not a full Supabase emulator: it does not reproduce PostgREST, GoTrue, Supabase role memberships, extension management or production RLS defaults.

## Ledger schema fixture

`ledger-schema.sql` is test-only SQL. It creates the four ledger tables, constraints, indexes and RLS settings. It grants no direct table access to client roles and defines no client policies; RPCs will be implemented and tested separately. The fixture checks that `extensions.digest(bytea, text)` exists rather than silently accepting a different extension layout.

`ledger-schema-test.sql` verifies SHA-256 availability, RLS/no client policies, absence of direct client privileges, denial of authenticated direct reads, batch payload limits, and Auth-user FK cascades through heads, batches and both receipt tables.

## Concurrency boundary

The two-session test uses independent `psql` processes to verify PostgreSQL row-lock behavior and snapshot-version CAS serialization. It does **not** validate the future Aine ledger RPC, its lock order, idempotency, epoch checks, or Supabase RLS/SECURITY DEFINER behavior.

The next phase must add RPC tests and then run them against Supabase CLI/local to verify PostgREST, real auth claims, SECURITY DEFINER ownership, grants and RLS semantics. Production migrations remain separate from this harness.
