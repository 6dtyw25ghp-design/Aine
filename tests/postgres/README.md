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
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/ledger-write-rpc.sql
docker compose -f tests/postgres/docker-compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d aine_test -f /tests/ledger-write-rpc-test.sql
sh tests/postgres/concurrency.sh
docker compose -f tests/postgres/docker-compose.yml down -v
```

The database is disposable, listens on host port 55432 and uses test-only credentials. Never point it at production data.

## Supabase compatibility boundary

`bootstrap.sql` creates test-only `anon` and `authenticated` roles, `auth.users`, `auth.uid()`, a minimal RLS-protected `aine_data` table and local `pgcrypto` in an `extensions` schema. This is not a full Supabase emulator: it does not reproduce PostgREST, GoTrue, Supabase role memberships, extension management or production RLS defaults.

## Ledger schema and read RPC fixtures

`ledger-schema.sql` creates the four ledger tables, constraints, indexes and RLS settings. It grants no direct table access to client roles and defines no client policies. `ledger-schema-test.sql` checks SHA-256 availability, RLS, grants, batch size and Auth-user cascades.

`ledger-read-rpc.sql` implements the read RPC; `ledger-write-rpc.sql` implements commit, reset and capabilities, all only in the isolated harness. The read tests check authenticated execution, user isolation, first-page snapshot consistency, fixed-cursor pagination, stale-epoch rejection, and the post-reset snapshot fence. The write tests check atomic snapshot+batches, server sequence allocation, snapshot CAS, SHA-256 receipts and replay, batch-ID reuse, size/count limits, rollback after a forced snapshot failure, reset idempotency across later epochs, monotonic counters, capabilities, unprovisioned/auth errors, account isolation, and test-only Auth signup provisioning with rollback.

These files are test fixtures, not production migrations. The four RPCs are implemented and tested only in this disposable harness; no production migration or Supabase deployment exists.

## Concurrency boundary

The two-session tests use independent `psql` processes to verify PostgreSQL row-lock behavior and the test-only RPCs. They cover snapshot-version CAS (`AINE_SNAPSHOT_CONFLICT`), two simultaneous identical commits (one new commit plus one `replayed=true` receipt), both reset/commit lock orderings (stale commit fenced when reset wins; committed data cleared when commit wins), read/commit serialization in both directions, the epoch fence when reset occurs between page one and page two, and independent-account commits proceeding without blocking each other. The RPC fixtures are not a full Supabase emulator and do not prove PostgREST, production SECURITY DEFINER ownership, or actual project RLS configuration. The remaining major gaps include the legacy-writer cutover test and PostgREST/Supabase-local validation. Production migrations remain separate from this harness.
