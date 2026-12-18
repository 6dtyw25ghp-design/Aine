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
    'provisioning.sql', 'verify.sql', 'teardown.sql', 'pilot.mjs']) {
    assert.doesNotMatch(read(`supabase-disposable/${file}`), /sb_secret_[A-Za-z0-9]/, file);
  }
});

test('authenticated pilot refuses production before any request', () => {
  let error;
  try {
    execFileSync(process.execPath, [join(here, 'supabase-disposable/pilot.mjs')], {
      env: {
        ...process.env,
        AINE_DISPOSABLE_URL: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
        AINE_DISPOSABLE_PUBLISHABLE_KEY: 'sb_publishable_test',
        AINE_CONFIRM_DISPOSABLE: CONFIRMATION,
        AINE_PILOT_CREATE_USERS: '1',
      },
      encoding: 'utf8',
    });
  } catch (e) { error = e; }
  assert.ok(error, 'pilot must exit non-zero for production');
  assert.match(String(error.stderr), /Refusing production/);
});

test('pilot backup is hash-verified and refuses overwrite/tampering', async () => {
  const { writeVerifiedBackup, readVerifiedBackup } =
    await import('./supabase-disposable/pilot.mjs');
  const root = mkdtempSync(join(tmpdir(), 'aine-pilot-backup-'));
  const path = join(root, 'backup.json');
  const record = writeVerifiedBackup(path, { snapshot: { ct: 'x' }, epoch: 3 });
  assert.equal(readVerifiedBackup(path).sha256, record.sha256);
  assert.throws(() => writeVerifiedBackup(path, { epoch: 4 }), /overwrite/);
  const tampered = JSON.parse(readFileSync(path, 'utf8'));
  tampered.payload.epoch = 99;
  writeFileSync(path, JSON.stringify(tampered));
  assert.throws(() => readVerifiedBackup(path), /verification/);
});

test('authenticated pilot: backup, offline, E2E, conflict, replay, reset', async () => {
  const { runAuthenticatedPilot } = await import('./supabase-disposable/pilot.mjs');
  const users = new Map(); // email -> account
  const byToken = new Map();
  let clock = 0;
  const stamp = () => new Date(Date.UTC(2026, 11, 18, 9, 0, ++clock)).toISOString();
  const account = email => {
    if (!users.has(email)) users.set(email, {
      id: `a${users.size + 1}000000-0000-4000-8000-00000000000${users.size + 1}`,
      epoch: 1, snapshotVersion: 0, ledgerVersion: 0, baseSeq: 0,
      snapshot: null, updatedAt: null, batches: [], commits: new Map(),
      resets: new Map(),
    });
    return users.get(email);
  };
  const reply = (status, body) => ({
    ok: status < 400, status,
    text: async () => body === undefined ? '' : JSON.stringify(body),
    json: async () => body,
  });
  const fetchFn = async (rawUrl, opts = {}) => {
    const url = new URL(rawUrl);
    const body = opts.body ? JSON.parse(opts.body) : {};
    if (url.pathname === '/auth/v1/settings')
      return reply(200, { mailer_autoconfirm: true });
    if (url.pathname === '/auth/v1/signup') {
      const acct = account(body.email);
      const token = `token-${acct.id}`;
      byToken.set(token, acct);
      return reply(200, { access_token: token, refresh_token: 'r',
        expires_in: 3600, user: { id: acct.id, email: body.email } });
    }
    if (url.pathname === '/rest/v1/aine_sync_heads')
      return reply(403, { code: '42501', message: 'permission denied' });
    const acct = byToken.get((opts.headers.Authorization || '').replace('Bearer ', ''));
    if (!acct) return reply(401, { message: 'no session' });
    if (url.pathname === '/rest/v1/aine_data' && opts.method === 'POST') {
      if (acct.snapshot) return reply(409, { message: 'duplicate' });
      acct.snapshot = body.data; acct.updatedAt = stamp();
      acct.snapshotVersion++;
      return reply(201, [{ updated_at: acct.updatedAt }]);
    }
    if (url.pathname === '/rest/v1/aine_data' && opts.method === 'PATCH') {
      if (!url.search.includes(encodeURIComponent(acct.updatedAt)))
        return reply(200, []);
      acct.snapshot = body.data; acct.updatedAt = stamp();
      acct.snapshotVersion++;
      return reply(200, [{ updated_at: acct.updatedAt }]);
    }
    if (url.pathname === '/rest/v1/aine_data')
      return reply(200, acct.snapshot
        ? [{ data: acct.snapshot, updated_at: acct.updatedAt }] : []);
    const rpc = url.pathname.replace('/rest/v1/rpc/', '');
    if (rpc === 'aine_sync_capabilities')
      return reply(200, { ok: true, protocol: 1, provisioned: true,
        account_epoch: acct.epoch });
    if (rpc === 'aine_sync_reset') {
      if (acct.resets.has(body.p_reset_id))
        return reply(200, { ...acct.resets.get(body.p_reset_id), replayed: true });
      if (body.p_expected_account_epoch !== acct.epoch)
        return reply(400, { message: 'AINE_EPOCH_CHANGED' });
      const receipt = { ok: true, reset_id: body.p_reset_id,
        previous_account_epoch: acct.epoch, account_epoch: acct.epoch + 1,
        ledger_version: acct.ledgerVersion, replayed: false };
      acct.epoch++; acct.snapshot = null; acct.updatedAt = null;
      acct.snapshotVersion = 0; acct.batches = [];
      acct.baseSeq = acct.ledgerVersion;
      acct.resets.set(body.p_reset_id, receipt);
      return reply(200, receipt);
    }
    if (rpc === 'aine_sync_read') {
      if (body.p_expected_account_epoch !== null &&
          body.p_expected_account_epoch !== acct.epoch)
        return reply(400, { message: 'AINE_EPOCH_CHANGED' });
      return reply(200, { ok: true, account_epoch: acct.epoch,
        ledger_version: acct.ledgerVersion,
        snapshot_version: acct.snapshotVersion,
        snapshot_exists: !!acct.snapshot,
        snapshot: { exists: !!acct.snapshot,
          updated_at: acct.snapshot ? acct.updatedAt : null,
          data: acct.snapshot },
        through_seq: acct.ledgerVersion, epoch_base_seq: acct.baseSeq,
        next_after_seq: acct.ledgerVersion, has_more: false,
        batches: acct.batches });
    }
    if (rpc === 'aine_sync_commit') {
      if (acct.commits.has(body.p_commit_id))
        return reply(200, { ...acct.commits.get(body.p_commit_id), replayed: true });
      if (body.p_expected_account_epoch !== acct.epoch)
        return reply(400, { message: 'AINE_EPOCH_CHANGED' });
      if (body.p_expected_snapshot_version !== acct.snapshotVersion)
        return reply(400, { message: 'AINE_SNAPSHOT_CONFLICT' });
      for (const batch of body.p_batches)
        acct.batches.push({ batch_id: batch.batch_id,
          seq: ++acct.ledgerVersion, payload: batch.payload });
      acct.snapshot = body.p_snapshot; acct.updatedAt = stamp();
      acct.snapshotVersion++;
      const receipt = { ok: true, commit_id: body.p_commit_id,
        account_epoch: acct.epoch, snapshot_version: acct.snapshotVersion,
        ledger_version: acct.ledgerVersion,
        inserted_batch_ids: body.p_batches.map(b => b.batch_id),
        snapshot_updated_at: acct.updatedAt, replayed: false };
      acct.commits.set(body.p_commit_id, receipt);
      return reply(200, receipt);
    }
    return reply(404, { message: `unexpected ${url.pathname}` });
  };
  const root = mkdtempSync(join(tmpdir(), 'aine-pilot-'));
  const backupPath = join(root, 'backup.json');
  const result = await runAuthenticatedPilot({
    url: 'https://abcdefghijklmnopqrst.supabase.co',
    key: 'sb_publishable_test', confirmation: CONFIRMATION,
    createUsers: true, fetchFn, backupPath,
  });
  assert.ok(result.checks.length >= 14, JSON.stringify(result.checks));
  assert.ok(result.checks.every(c => c.ok));
  assert.ok(readFileSync(backupPath, 'utf8').includes('ledger-pilot-backup'));
  assert.ok(readFileSync(`${backupPath}.conflict.json`, 'utf8')
    .includes('ledger-pilot-backup'));
  // Ensayo por cuenta con evidencia derivada del piloto desechable:
  // listo para pedir autorización, sin abrir gates ni activar nada.
  assert.equal(result.rehearsal.status, 'ready-for-authorization-request',
    JSON.stringify(result.rehearsal));
  assert.deepEqual(result.rehearsal.missing, []);
  assert.deepEqual(result.rehearsal.gates, {
    backupVerified: false, rollbackVerified: false,
    legacyClientsCutOver: false });
  assert.deepEqual(result.rehearsal.authorizationMissing,
    ['pilotAuthorization', 'migrationAuthorization', 'grantsAuthorization']);
  const evidence = JSON.parse(readFileSync(result.evidencePath, 'utf8'));
  assert.equal(evidence.kind, 'ledger-account-rehearsal-evidence');
  assert.equal(evidence.rehearsal.status, 'ready-for-authorization-request');
  assert.equal(evidence.cutover.directRestDenialTestedDisposable, true);
  assert.equal(evidence.pendingLedgerOps, 0);
  assert.ok(!JSON.stringify(evidence).includes('password'));
});

test('pilot preflight is read-only and reports the signup window', async () => {
  const { runPilotPreflight } = await import('./supabase-disposable/pilot.mjs');
  const calls = [];
  const fetchFn = async (url, opts = {}) => {
    calls.push({ url: String(url), method: opts.method || 'GET' });
    return { ok: true, status: 200, json: async () => ({
      mailer_autoconfirm: false, disable_signup: false,
      external: { email: true } }) };
  };
  const closed = await runPilotPreflight({
    url: 'https://abcdefghijklmnopqrst.supabase.co',
    key: 'sb_publishable_test', confirmation: CONFIRMATION, fetchFn });
  assert.equal(closed.ready, false);
  assert.equal(closed.mailerAutoconfirm, false);
  assert.match(closed.reason, /Confirm email/);
  assert.deepEqual(calls, [{
    url: 'https://abcdefghijklmnopqrst.supabase.co/auth/v1/settings',
    method: 'GET' }]);

  const open = await runPilotPreflight({
    url: 'https://abcdefghijklmnopqrst.supabase.co',
    key: 'sb_publishable_test', confirmation: CONFIRMATION,
    fetchFn: async () => ({ ok: true, status: 200, json: async () => ({
      mailer_autoconfirm: true, disable_signup: false,
      external: { email: true } }) }) });
  assert.equal(open.ready, true);

  let requested = false;
  await assert.rejects(runPilotPreflight({
    url: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
    key: 'sb_publishable_test', confirmation: CONFIRMATION,
    fetchFn: async () => { requested = true; } }), /Refusing production/);
  assert.equal(requested, false);
});

test('cutover probe is read-only: anon direct REST and RPC denied', async () => {
  const { runCutoverProbe } = await import('./supabase-disposable/pilot.mjs');
  const calls = [];
  const fetchFn = async (url, opts = {}) => {
    calls.push({ url: String(url), method: opts.method || 'GET' });
    return { ok: false, status: 401,
      json: async () => ({ code: '42501' }) };
  };
  const probe = await runCutoverProbe({
    url: 'https://abcdefghijklmnopqrst.supabase.co',
    key: 'sb_publishable_test', confirmation: CONFIRMATION, fetchFn });
  assert.equal(probe.directRestDenied, true);
  assert.equal(probe.rpcDeniedAnon, true);
  assert.ok(calls.every(c => c.method === 'GET' ||
    c.url.includes('/rpc/aine_sync_capabilities')));
  let requested = false;
  await assert.rejects(runCutoverProbe({
    url: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
    key: 'sb_publishable_test', confirmation: CONFIRMATION,
    fetchFn: async () => { requested = true; } }), /Refusing production/);
  assert.equal(requested, false);
});
