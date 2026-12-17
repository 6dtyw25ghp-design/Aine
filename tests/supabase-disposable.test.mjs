import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  assertDisposableRef, buildBundle, CONFIRMATION,
  PRODUCTION_PROJECT_REF, UNCONFIRMED_PROJECT_REF,
} from './supabase-disposable/build-bundle.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, p), 'utf8');

test('disposable guard refuses production and unconfirmed projects', () => {
  assert.throws(() => assertDisposableRef(PRODUCTION_PROJECT_REF, CONFIRMATION), /production/);
  assert.throws(() => assertDisposableRef(UNCONFIRMED_PROJECT_REF, CONFIRMATION), /not proven disposable/);
  assert.throws(() => assertDisposableRef('abcdefghijklmnopqrst', 'yes'), /AINE_CONFIRM_DISPOSABLE/);
  assert.throws(() => assertDisposableRef('short', CONFIRMATION), /20-character/);
  assert.equal(assertDisposableRef('abcdefghijklmnopqrst', CONFIRMATION), 'abcdefghijklmnopqrst');
});

test('bundle concatenates fixtures in order behind the empty-table guard', () => {
  const root = mkdtempSync(join(tmpdir(), 'aine-disposable-'));
  const parts = {
    'schema.sql': '-- legacy',
    'tests/postgres/ledger-schema.sql': '-- ledger schema',
    'tests/supabase-disposable/provisioning.sql': '-- provisioning',
    'tests/postgres/ledger-legacy-compatibility.sql': '-- compat',
    'tests/postgres/ledger-read-rpc.sql': '-- read rpc',
    'tests/postgres/ledger-write-rpc.sql': '-- write rpc',
    'tests/supabase-disposable/verify.sql': '-- verify',
  };
  for (const [path, content] of Object.entries(parts)) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  const bundle = buildBundle(root, 'abcdefghijklmnopqrst', CONFIRMATION);
  const order = ['-- legacy', 'AINE_DISPOSABLE_GUARD', '-- ledger schema',
    '-- provisioning', '-- compat', '-- read rpc', '-- write rpc', '-- verify'];
  let at = -1;
  for (const marker of order) {
    const next = bundle.indexOf(marker);
    assert.ok(next > at, `${marker} out of order`);
    at = next;
  }
  assert.match(bundle, /DO NOT RUN IN PRODUCTION/);
  assert.throws(
    () => buildBundle(root, PRODUCTION_PROJECT_REF, CONFIRMATION), /production/);
});

test('provisioning, verify and teardown keep the security boundary', () => {
  const provisioning = read('supabase-disposable/provisioning.sql');
  assert.match(provisioning, /security definer/);
  assert.match(provisioning, /set search_path = ''/);
  assert.match(provisioning, /share row exclusive/);
  assert.match(provisioning, /on conflict \(user_id\) do update/);

  const verify = read('supabase-disposable/verify.sql');
  assert.match(verify, /relrowsecurity/);
  assert.match(verify, /has_table_privilege\('anon'/);
  assert.match(verify, /prosecdef/);
  assert.match(verify, /snapshot_exists is distinct from/);

  const teardown = read('supabase-disposable/teardown.sql');
  for (const table of ['aine_sync_heads', 'aine_tombstone_batches',
    'aine_sync_commit_receipts', 'aine_sync_reset_receipts']) {
    assert.match(teardown, new RegExp(`drop table if exists public\\.${table}`));
  }
  assert.doesNotMatch(teardown, /drop table if exists public\.aine_data/);
});

test('integration script refuses production before any request', () => {
  let error;
  try {
    execFileSync(process.execPath, [join(here, 'supabase-disposable/integration.mjs')], {
      env: {
        ...process.env,
        AINE_DISPOSABLE_URL: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
        AINE_DISPOSABLE_PUBLISHABLE_KEY: 'sb_publishable_test',
        AINE_CONFIRM_DISPOSABLE: CONFIRMATION,
      },
      encoding: 'utf8',
    });
  } catch (e) { error = e; }
  assert.ok(error, 'integration must exit non-zero for production');
  assert.match(String(error.stderr), /Refusing production/);
});

test('no secret keys in the disposable package', () => {
  for (const file of ['README.md', 'build-bundle.mjs', 'integration.mjs',
    'provisioning.sql', 'verify.sql', 'teardown.sql']) {
    assert.doesNotMatch(read(`supabase-disposable/${file}`), /sb_secret_[A-Za-z0-9]/, file);
  }
});
