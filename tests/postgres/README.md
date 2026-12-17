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
sh tests/postgres/postgrest-smoke.sh
docker compose -f tests/postgres/docker-compose.yml down -v
```

The database is disposable, stays on the Compose network (no host port is published), and uses test-only credentials. The optional PostgREST smoke binds an ephemeral loopback port to avoid collisions between parallel CI jobs. Never point it at production data.

## Supabase compatibility boundary

`bootstrap.sql` creates test-only `anon`, `authenticated` and `authenticator` roles, `auth.users`, an `auth.uid()` compatible with legacy and PostgREST JWT claims, a minimal RLS-protected `aine_data` table and local `pgcrypto` in an `extensions` schema. The optional `postgrest` Compose profile runs a pinned PostgREST image and exercises JWT role switching, `auth.uid()`, RPC calls and direct-table denial. This is still not a full Supabase emulator: it does not reproduce GoTrue, Supabase's managed role memberships, extension management or production RLS defaults.

## Ledger schema and read RPC fixtures

`ledger-schema.sql` creates the four ledger tables, constraints, indexes and RLS settings. It grants no direct table access to client roles and defines no client policies. `ledger-schema-test.sql` checks SHA-256 availability, RLS, grants, batch size and Auth-user cascades.

`ledger-read-rpc.sql` implements the read RPC; `ledger-write-rpc.sql` implements commit, reset and capabilities, all only in the isolated harness. The read tests check authenticated execution, user isolation, first-page snapshot consistency, fixed-cursor pagination, stale-epoch rejection, and the post-reset snapshot fence. The write tests check atomic snapshot+batches, server sequence allocation, snapshot CAS, SHA-256 receipts and replay, batch-ID reuse, size/count limits, rollback after a forced snapshot failure, reset idempotency across later epochs, monotonic counters, capabilities, unprovisioned/auth errors, account isolation, and test-only Auth signup provisioning with rollback.

These files are test fixtures, not production migrations. The four RPCs are implemented and tested only in this disposable harness; no production migration or Supabase deployment exists.

## Concurrency boundary

The tests use independent `psql` processes to verify PostgreSQL row-lock behavior and the test-only RPCs. They cover snapshot-version CAS (`AINE_SNAPSHOT_CONFLICT`), two simultaneous identical commits (one new commit plus one `replayed=true` receipt), both reset/commit lock orderings, read/commit serialization in both directions, reset between read pages, and independent-account commits proceeding without blocking each other. The legacy compatibility fixtures now install a test-only BEFORE STATEMENT advisory lock and AFTER ROW head-version trigger. They verify that legacy INSERT/UPDATE/DELETE advance the CAS version, stale ledger commits conflict instead of overwriting legacy data, and concurrent legacy/ledger writes serialize in both lock orders. This is a candidate protocol under test, not a production migration. The PostgREST smoke validates the local HTTP/JWT boundary against these fixtures, but does not prove production SECURITY DEFINER ownership, GoTrue integration, or actual project RLS configuration. Remaining gaps include proving direct legacy writes are denied after cutover and validating the exact managed Supabase project's roles, extensions and policies. Production migrations remain separate from this harness.

## Legacy/ledger coexistence limits

Commit and reset depend on the compatibility trigger advancing `snapshot_version` exactly once per snapshot write. Both RPCs now verify that advance inside the same transaction and fail closed with `AINE_SYNC_INVARIANT_BROKEN` if the trigger is missing or disabled, rolling back the snapshot, batches, deletes and receipts instead of reporting a version the head does not hold. `ledger-legacy-compatibility-test.sql` drops the trigger to prove this and retries the same commit/reset IDs after restoring it.

The account epoch fences ledger clients only. A legacy client does not know the epoch and, while it keeps direct write permission on `aine_data`, a late legacy INSERT after a reset resurrects a snapshot inside the new epoch (characterized in the same test file: stale ledger commits then conflict by epoch/version and never overwrite it, but the legacy data is back). The only complete fence is removing direct legacy write permission at cutover. Likewise, a legacy UPDATE or DELETE after a ledger commit moves the snapshot and advances the CAS version while tombstone batches remain, so `snapshot_exists = false` must never be read as "empty account" during reconciliation.

Direct writes without `auth.uid()` (for example service-role backfills or support scripts) fail closed with `AINE_AUTH_REQUIRED` outside the Auth-user cascade. That is deliberate, but any future administrative write path needs an explicit, reviewed exception rather than bypassing the triggers.

Legacy UPSERTs (`INSERT ... ON CONFLICT DO UPDATE`, as sent by PostgREST with `resolution=merge-duplicates`) advance the CAS version exactly once on both the insert and update branches; `DO NOTHING` and `DO UPDATE ... WHERE false` write no row and do not advance it. Repeated resets advance the epoch on every new `reset_id` even when no snapshot remains, while `snapshot_version` only moves when a snapshot is actually deleted; replaying a `reset_id` is idempotent, and an old-epoch commit fails on the epoch fence even if its expected snapshot version still matches.

Legacy-vs-legacy races serialize on the same per-account advisory lock: two conditional PATCHes on one `updated_at` produce one `UPDATE 1` and one `UPDATE 0` with a single version advance, and two unconditional updates both apply with two advances and no deadlock (last writer wins, which is why unconditional legacy writes remain unsafe for reconciliation). A read that starts while a legacy write has already advanced the head waits on the head share lock and returns the new snapshot together with its new version, never a mixed pair.
