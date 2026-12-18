# Disposable Supabase validation (Fase C)

Goal: prove the ledger fixtures work on a real managed Supabase project —
GoTrue Auth, real `authenticated`/`anon` roles, `SECURITY DEFINER`
ownership, RLS and grants — **without touching production** and without
activating the ledger in the app.

## Which project is disposable? (status 2026-12-18)

- Production (`main`): `maektudgytoaygyetsoj`. The builder and the
  integration script refuse this ref unconditionally. Adri confirmed on
  2026-12-18 that the dashboard project **Aine** is production and must
  not be touched.
- `goczmevlwvinnbhzgpyf` is the dashboard project **Aine pruebas**,
  explicitly identified by Adri on 2026-12-18 as the disposable project
  (the free plan already holds both projects, so no third one could be
  created). `AINE_CONFIRM_GOCZ_DISPOSABLE` may now carry the confirmation
  phrase for this ref. This branch already configures it in
  `sync.js`/CSP, which still does **not** activate the ledger or connect
  it to the UI.
- No Supabase access token, database password or secret key is available
  in this environment, and none should be pasted into chat or the repo.

## Fase C run completed (2026-12-18)

Done:

1. Adri ran the full bundle in **Aine pruebas** → SQL Editor; it finished
   with `Success. No rows returned` (the bundle ends in `verify.sql`, so
   the post-install assertions passed; the empty-table guard did not
   abort).
2. Adri created two autoconfirmed throwaway Auth users in that project.
   Their passwords are not in chat or the repo, by design.
3. Unauthenticated checks from outside, publishable key only, all as
   expected:
   - GoTrue healthy; email sign-up enabled, `mailer_autoconfirm` off at
     that point.
   - `aine_sync_capabilities`, `aine_sync_read`, `aine_sync_commit`,
     `aine_sync_reset` and `aine_delete_account` exist and deny `anon`
     (`401`, SQLSTATE `42501` permission denied).
   - Direct `anon` reads of `aine_data` and `aine_sync_heads` are denied
     (`401`, `42501`).
4. Adri temporarily disabled **Confirm email** in **Aine pruebas**
   (Authentication → Providers → Email). Auth settings then reported
   `mailer_autoconfirm: true`, and two fresh disposable users were signed
   up programmatically with generated passwords held only in the test
   process environment — never in chat or the repo.
5. The authenticated `integration.mjs` run passed **19/19 checks** on
   2026-12-18:
   - two distinct users, both provisioned independently;
   - reset, legacy INSERT, ledger read of the legacy snapshot, and a
     stale ledger commit conflicting instead of overwriting;
   - ledger commit and exact replay idempotency;
   - legacy PATCH advancing the version and the next stale commit
     conflicting;
   - RLS hiding the other user's legacy row and RPC reads staying
     own-account only;
   - direct ledger-table access and anon RPC denied;
   - second reset, reset replay idempotency, old-epoch commit fenced by
     `AINE_EPOCH_CHANGED`, and an empty post-reset snapshot.
   - Final line: `All disposable-Supabase integration checks passed.`

Fase C is therefore **complete** for the disposable project: install,
anon surface and authenticated coexistence/RLS/replay/reset are proven
on managed Supabase. **Confirm email must be re-enabled in Aine
pruebas now that the run is finished.** No production change, no ledger
activation, no UI connection and no merge were made.

## What is prepared

| File | Purpose |
|---|---|
| `build-bundle.mjs` | Concatenates reviewed SQL in fixed order behind guards; refuses production and unconfirmed refs. Never connects anywhere. |
| `provisioning.sql` | Head-provisioning trigger on `auth.users` + locked backfill (from the harness rehearsal). |
| `verify.sql` | Read-only post-install assertions: RLS, policies, grants, `SECURITY DEFINER` + pinned `search_path`, triggers, head honesty, `extensions.digest`. |
| `integration.mjs` | End-to-end checks with two throwaway Auth users: legacy↔ledger coexistence, CAS conflicts, replay idempotency, reset/epoch fence, RLS isolation, anon/direct-table denial. Publishable key only. |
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

## Fase C completion checklist

1. ~~A disposable project ref identified as throwaway~~ — done
   2026-12-18: `goczmevlwvinnbhzgpyf` (Aine pruebas).
2. ~~Paste the bundle and create the two test users~~ — done 2026-12-18.
3. ~~Authenticated integration output from step 5~~ — done 2026-12-18:
   19/19 checks passed, without passwords in chat or the repo.
4. Re-enable **Confirm email** in Aine pruebas after the temporary
   sign-up window. This is cleanup, not a Fase C test gate.
