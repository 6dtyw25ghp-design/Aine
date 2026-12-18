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

## Fase C run so far (2026-12-18)

Done:

1. Adri ran the full bundle in **Aine pruebas** → SQL Editor; it finished
   with `Success. No rows returned` (the bundle ends in `verify.sql`, so
   the post-install assertions passed; the empty-table guard did not
   abort).
2. Adri created two autoconfirmed throwaway Auth users in that project.
   Their passwords are not in chat or the repo, by design.
3. Unauthenticated checks from outside, publishable key only, all as
   expected:
   - GoTrue healthy; email sign-up enabled, `mailer_autoconfirm` off.
   - `aine_sync_capabilities`, `aine_sync_read`, `aine_sync_commit`,
     `aine_sync_reset` and `aine_delete_account` exist and deny `anon`
     (`401`, SQLSTATE `42501` permission denied).
   - Direct `anon` reads of `aine_data` and `aine_sync_heads` are denied
     (`401`, `42501`).

Still missing: the authenticated `integration.mjs` run (step 5 below).
It needs the two test users' passwords, which must not travel through
chat. Clean ways to unblock, either one:

- Adri temporarily disables **Confirm email** in Aine pruebas
  (Authentication → Providers → Email), so two fresh throwaway users can
  be signed up programmatically with generated passwords that never
  enter chat; re-enable it afterwards. Or:
- Adri runs step 5 himself where he can type the passwords locally.

Until that run passes, Fase C is **partial**: install + anon surface
proven on managed Supabase, authenticated coexistence/RLS/replay/reset
not yet proven there. No production change, no ledger activation, no UI
connection, no merge.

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

## Exactly what is missing to finish Fase C

1. ~~A disposable project ref identified as throwaway~~ — done
   2026-12-18: `goczmevlwvinnbhzgpyf` (Aine pruebas).
2. ~~Paste the bundle and create the two test users~~ — done 2026-12-18.
3. The authenticated integration output from step 5, unblocked as
   described in "Fase C run so far" without passwords in chat.
