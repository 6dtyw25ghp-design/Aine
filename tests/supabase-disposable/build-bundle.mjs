#!/usr/bin/env node
// Builds the disposable-Supabase SQL bundle from the existing fixtures.
// This script never connects to Supabase. It only concatenates reviewed SQL
// in a fixed order behind an operator-confirmation guard.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PRODUCTION_PROJECT_REF = 'maektudgytoaygyetsoj';
// The branch currently points at this project, but nothing in the repo proves
// it is disposable. Treat it as unconfirmed until Adri says otherwise.
export const UNCONFIRMED_PROJECT_REF = 'goczmevlwvinnbhzgpyf';
export const CONFIRMATION = 'I-CONFIRM-THIS-IS-A-DISPOSABLE-SUPABASE-PROJECT';

export function assertDisposableRef(ref, confirmation) {
  if (!ref || !/^[a-z0-9]{20}$/.test(ref)) {
    throw new Error('AINE_DISPOSABLE_PROJECT_REF must be the 20-character Supabase project ref');
  }
  if (ref === PRODUCTION_PROJECT_REF) {
    throw new Error(`Refusing production Supabase project ${ref}`);
  }
  if (confirmation !== CONFIRMATION) {
    throw new Error(`Set AINE_CONFIRM_DISPOSABLE=${CONFIRMATION} only for a throwaway project`);
  }
  if (ref === UNCONFIRMED_PROJECT_REF && process.env.AINE_CONFIRM_GOCZ_DISPOSABLE !== CONFIRMATION) {
    throw new Error(
      `${ref} is the unconfirmed project configured on this branch; ` +
      'it is not proven disposable. Set AINE_CONFIRM_GOCZ_DISPOSABLE to the same ' +
      'confirmation only if Adri has explicitly identified it as throwaway.',
    );
  }
  return ref;
}

const PARTS = [
  ['schema.sql', 'legacy schema (aine_data, RLS, grants, delete-account RPC)'],
  ['tests/postgres/ledger-schema.sql', 'ledger tables, RLS, no direct client grants'],
  ['tests/supabase-disposable/provisioning.sql', 'head provisioning trigger + backfill'],
  ['tests/postgres/ledger-legacy-compatibility.sql', 'legacy/ledger lock + version triggers'],
  ['tests/postgres/ledger-read-rpc.sql', 'aine_sync_read RPC'],
  ['tests/postgres/ledger-write-rpc.sql', 'aine_sync_commit/reset/capabilities RPCs'],
  ['tests/supabase-disposable/verify.sql', 'post-install assertions'],
];

export function buildBundle(root, ref, confirmation, { allowExistingRows = false } = {}) {
  assertDisposableRef(ref, confirmation);
  const guard = `-- ============================================================
-- AINE DISPOSABLE SUPABASE BUNDLE — DO NOT RUN IN PRODUCTION
-- Intended project ref (verify it in the Supabase dashboard URL
-- before running): ${ref}
-- Production ref ${PRODUCTION_PROJECT_REF} is refused by the builder.
-- SQL cannot read its own project ref, so this header plus the
-- empty-table guard below are operator safeguards, not proof.
-- ============================================================
`;
  const emptyGuard = `
-- Disposable guard: a fresh throwaway project must not already hold
-- user snapshots or ledger rows. Existing rows mean "wrong project".
do $aine_disposable_guard$
begin
  if ${allowExistingRows ? 'false' : 'true'} and exists (select 1 from public.aine_data) then
    raise exception 'AINE_DISPOSABLE_GUARD: aine_data already has rows; refusing';
  end if;
end
$aine_disposable_guard$;
`;
  const chunks = [guard];
  for (const [path, label] of PARTS) {
    const sql = readFileSync(join(root, path), 'utf8');
    chunks.push(`\n-- ===== ${path}: ${label} =====\n${sql.trim()}\n`);
    if (path === 'schema.sql') chunks.push(emptyGuard);
  }
  chunks.push("\nnotify pgrst, 'reload schema';\n");
  return chunks.join('');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(here, '..', '..');
  const outArg = process.argv.indexOf('--out');
  const out = outArg >= 0 ? process.argv[outArg + 1] : join(here, 'bundle.sql');
  try {
    const bundle = buildBundle(
      root,
      process.env.AINE_DISPOSABLE_PROJECT_REF,
      process.env.AINE_CONFIRM_DISPOSABLE,
      { allowExistingRows: process.env.AINE_ALLOW_EXISTING_ROWS === '1' },
    );
    writeFileSync(out, bundle);
    console.log(`Wrote ${out} (${bundle.length} chars). Verify the project ref in the dashboard before running it.`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
