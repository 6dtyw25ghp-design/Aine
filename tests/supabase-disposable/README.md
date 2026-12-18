# Disposable Supabase validation (Fase C)

Goal: prove the ledger fixtures work on a real managed Supabase project —
GoTrue Auth, real `authenticated`/`anon` roles, `SECURITY DEFINER`
ownership, RLS and grants — **without touching production** and without
activating the ledger in the app.

## Which project is disposable? (status 2026-12-17)

- Production (`main`): `maektudgytoaygyetsoj`. The builder and the
  integration script refuse this ref unconditionally.
- This branch configures `goczmevlwvinnbhzgpyf` in `sync.js`/CSP. Nothing
  in the repo proves it is throwaway; PR #2 flags it as unconfirmed. It is
  therefore treated as **not disposable** until Adri explicitly identifies
  it as such. Both scripts refuse it unless
  `AINE_CONFIRM_GOCZ_DISPOSABLE` carries the confirmation phrase.
- No Supabase access token, database password or secret key is available
  in this environment, and none should be pasted into chat or the repo.
  Creating a project and applying SQL remain dashboard actions for Adri
  (or whoever owns the Supabase org). Everything below is prepared so
  that part takes minutes.

## What is prepared

| File | Purpose |
|---|---|
| `build-bundle.mjs` | Concatenates reviewed SQL in fixed order behind guards; refuses production and unconfirmed refs. Never connects anywhere. |
| `provisioning.sql` | Head-provisioning trigger on `auth.users` + locked backfill (from the harness rehearsal). |
| `verify.sql` | Read-only post-install assertions: RLS, policies, grants, `SECURITY DEFINER` + pinned `search_path`, triggers, head honesty, `extensions.digest`. |
| `integration.mjs` | End-to-end checks with two throwaway Auth users: legacy↔ledger coexistence, CAS conflicts, replay idempotency, reset/epoch fence, RLS isolation, anon/direct-table denial. Publishable key only. |
| `pilot.mjs` | Authenticated Fase E pilot through the app's real sync client, E2E encryption, commit preparation and reconciliation coordinator: hash-verified backup before reset, offline window keeping the queued commit pending, reconnect, replay, legacy-conflict rebase with verified conflict backup, batch decryption, cross-user isolation, reset/epoch fence and derived account-rehearsal evidence (`*.evidence.json`, gates stay closed). `--cutover-probe` is a read-only anon direct-REST/RPC denial check. Publishable key only. |
| `teardown.sql` | Removes all ledger objects, restores plain `schema.sql` behaviour. |

Bundle order: `schema.sql` → empty-table guard → `ledger-schema.sql` →
`provisioning.sql` → `ledger-legacy-compatibility.sql` →
`ledger-read-rpc.sql` → `ledger-write-rpc.sql` → `verify.sql`.
The fixtures keep their test-only headers on purpose: this bundle is for
a throwaway project, it is **not** a production migration, and the app
must not be pointed at the ledger because of it.

## Runbook (Adri, ~10 minutes)

1. In Supabase, create a **new free project** (any name, e.g.
   `aine-disposable`), or confirm that `goczmevlwvinnbhzgpyf` is already
   throwaway. Note its project ref from the dashboard URL.
2. Build the bundle locally:
   ```sh
   AINE_DISPOSABLE_PROJECT_REF=<ref> \
   AINE_CONFIRM_DISPOSABLE=I-CONFIRM-THIS-IS-A-DISPOSABLE-SUPABASE-PROJECT \
   node tests/supabase-disposable/build-bundle.mjs --out /tmp/aine-bundle.sql
   ```
   (Add `AINE_CONFIRM_GOCZ_DISPOSABLE=...` with the same phrase only if
   step 1 confirmed that specific project.)
3. Open that project's **SQL Editor**, verify the ref in the URL matches,
   paste `/tmp/aine-bundle.sql`, Run. It must end with
   `AINE_VERIFY: disposable ledger install OK`. The guard aborts if
   `aine_data` already has rows — that means wrong project; stop.
   If `extensions.digest` is missing, enable `pgcrypto` in the
   `extensions` schema (Database → Extensions) and re-run; the bundle is
   idempotent.
4. In **Authentication → Users**, create two throwaway users with
   passwords (auto-confirm them). Do not reuse real credentials.
5. Run the integration checks:
   ```sh
   AINE_DISPOSABLE_URL=https://<ref>.supabase.co \
   AINE_DISPOSABLE_PUBLISHABLE_KEY=sb_publishable_... \
   AINE_TEST_USER_A_EMAIL=... AINE_TEST_USER_A_PASSWORD=... \
   AINE_TEST_USER_B_EMAIL=... AINE_TEST_USER_B_PASSWORD=... \
   AINE_CONFIRM_DISPOSABLE=I-CONFIRM-THIS-IS-A-DISPOSABLE-SUPABASE-PROJECT \
   node tests/supabase-disposable/integration.mjs
   ```
   The publishable key is in Project Settings → API. Never use the
   secret/service key; the script rejects non-publishable keys.
6. Record the output (pass/fail per check) in the PR. Then either delete
   the project or run `teardown.sql` in its SQL Editor.

## What this proves, and what it does not

Proves on managed Supabase: provisioning trigger on real signups,
backfill, legacy REST writes advancing `snapshot_version`, stale ledger
commits conflicting instead of overwriting, receipt replay, reset epoch
fence, RLS isolation between users, anon and direct-table denial, and
`SECURITY DEFINER` RPCs under the real role model.

Does not prove: production cutover safety, old-client behaviour in the
wild, email/redirect configuration, or performance. Production still
needs its own reviewed migration, client coordination and explicit
authorization. The epoch still cannot fence a legacy client that keeps
direct `aine_data` write permission (see `tests/postgres/README.md`).

## Exactly what is missing to finish Fase C

1. A disposable project ref that Adri has identified as throwaway
   (new project, or confirmation about `goczmevlwvinnbhzgpyf`).
2. Someone with dashboard access to paste the bundle (step 3) and create
   the two test users (step 4) — no credentials should be shared.
3. The integration output from step 5, or the publishable key + test-user
   credentials of the throwaway project if Adri prefers it run for him.

## Authenticated pilot (Fase E step 3)

`pilot.mjs` is ready and covered by unit tests against a fake
Supabase-shaped server (`tests/supabase-disposable.test.mjs`): backup
hash verification and tamper refusal, offline pending, E2E commit,
reconnect, coordinator and RPC replay, legacy-conflict rebase, merged
state, batch decryption, isolation and reset fence. The real run
against **Aine pruebas** passed 19/19 on 2026-12-18 (evidence at the
end of this section).
Safe procedure used, in order: Adri temporarily disables **Confirm
email** in **Aine pruebas only** (Authentication → Providers →
Email), the preflight must print `READY`, the pilot runs with
`AINE_PILOT_CREATE_USERS=1` (generated passwords stay in that
process), Adri re-enables **Confirm email** immediately after, and
the preflight must print `NOT READY` again. Never disable it in
production, and never send passwords through chat.

Read-only preflight (no user creation, no writes; exit 0 = window
open, exit 3 = window closed):

```sh
AINE_DISPOSABLE_URL=https://goczmevlwvinnbhzgpyf.supabase.co \
AINE_DISPOSABLE_PUBLISHABLE_KEY=sb_publishable_... \
AINE_CONFIRM_DISPOSABLE=I-CONFIRM-THIS-IS-A-DISPOSABLE-SUPABASE-PROJECT \
AINE_CONFIRM_GOCZ_DISPOSABLE=I-CONFIRM-THIS-IS-A-DISPOSABLE-SUPABASE-PROJECT \
node tests/supabase-disposable/pilot.mjs --preflight
```

```sh
AINE_DISPOSABLE_URL=https://goczmevlwvinnbhzgpyf.supabase.co \
AINE_DISPOSABLE_PUBLISHABLE_KEY=sb_publishable_... \
AINE_CONFIRM_DISPOSABLE=I-CONFIRM-THIS-IS-A-DISPOSABLE-SUPABASE-PROJECT \
AINE_CONFIRM_GOCZ_DISPOSABLE=I-CONFIRM-THIS-IS-A-DISPOSABLE-SUPABASE-PROJECT \
AINE_TEST_USER_A_EMAIL=... AINE_TEST_USER_A_PASSWORD=<redacted> \
AINE_TEST_USER_B_EMAIL=... AINE_TEST_USER_B_PASSWORD=<redacted> \
AINE_PILOT_BACKUP_PATH=/tmp/aine-pilot-backup.json \
node tests/supabase-disposable/pilot.mjs
```

Real run executed 2026-12-18 against **Aine pruebas**: preflight
printed `READY` after Adri temporarily disabled **Confirm email**
there only, then the pilot ran with `AINE_PILOT_CREATE_USERS=1`
(generated passwords stayed in that process) and passed **19/19
checks**: autoconfirmed fresh users, verified backup before reset,
legacy E2E snapshot read, durable queued commit, offline window
pending, reconnect, coordinator and RPC replay, legacy-conflict
rebase with verified conflict backup, merged state, snapshot and
batch decryption, cross-user isolation, second reset, old-epoch
fence and empty post-reset snapshot. Adri re-enabled **Confirm
email** in **Aine pruebas** afterwards and the read-only preflight
printed `NOT READY` again (`mailer_autoconfirm=false`): window
closed. Activation gates stay incomplete: no UI write path, no
merge, no production change.

Account-rehearsal evidence run executed 2026-12-18 against **Aine
pruebas**: Adri temporarily disabled **Confirm email** there only,
preflight printed `READY`, and the pilot with
`AINE_PILOT_CREATE_USERS=1` passed **20/20 checks**, including
`account rehearsal evidence ready for authorization request`. The
derived `*.evidence.json` (no passwords) reports
`ready-for-authorization-request` with `missing: []`, zero pending
ledger ops, backup verified by reread and decrypted back, snapshot
reconstructed with tombstones squared against decoded batches,
`rollback-hold` stopping both paths, obsolete client blocked
without legacy fallback and direct REST denied; gates
`backupVerified`/`rollbackVerified`/`legacyClientsCutOver` stay
`false` and pilot/migration/grants authorization is still missing.
Adri must re-enable **Confirm email** in **Aine pruebas**
immediately after this run and the preflight must print
`NOT READY` again. No gate opened, no UI write path, no merge, no
production change.
