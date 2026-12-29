#!/usr/bin/env node
// Authenticated ledger pilot against a DISPOSABLE Supabase project.
//
// This is the Fase E step-3 pilot harness: it exercises the app's real
// sync client, E2E encryption, durable-commit preparation and
// reconciliation coordinator against managed Supabase, with a verified
// backup before the first destructive reset and an offline window in
// which the queued commit must stay pending. It never activates the
// ledger in the app, never merges and refuses production before any
// request. Publishable key only; passwords never enter chat or repo.
//
// Run either with two existing throwaway users:
//   AINE_TEST_USER_A_EMAIL / AINE_TEST_USER_A_PASSWORD
//   AINE_TEST_USER_B_EMAIL / AINE_TEST_USER_B_PASSWORD
// or with AINE_PILOT_CREATE_USERS=1 to sign up two fresh users with
// generated passwords held only in this process, in a disposable
// project that already autoconfirms sign-ups.
//
// `--preflight` (or AINE_PILOT_PREFLIGHT=1) only reads Auth settings:
// it reports whether fresh sign-ups are autoconfirmed right now and
// never creates users or writes anything. Exit 0 = window open,
// exit 3 = window closed (Confirm email still on).
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertDisposableRef, CONFIRMATION } from './build-bundle.mjs';
import { createSyncClient } from '../../sync.js';
import { createE2ESession, decryptLedgerBatch, encryptWithSession,
  unlockState } from '../../crypto.js';
import { emptyState } from '../../model.js';
import { enqueueLedgerCommit } from '../../experimental/ledger-commit.js';
import { reconcileLedgerCommit } from '../../experimental/ledger-coordinator.js';
import { readLedgerConsistent } from '../../experimental/ledger-read.js';
import { evaluateAccountRehearsal } from '../../experimental/ledger-rehearsal.js';
import { LEDGER_GATES, evaluateLedgerRollout, ledgerAccountKey,
  transitionLedgerPhase } from '../../experimental/ledger-rollout.js';

const stable = value => {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value).sort()
      .map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
};
const sha256 = value => createHash('sha256').update(stable(value)).digest('hex');

/** Write a backup whose payload hash is verified by re-reading it. */
export function writeVerifiedBackup(path, payload) {
  if (existsSync(path))
    throw new Error(`Refusing to overwrite existing pilot backup: ${path}`);
  const record = { app: 'Áine', kind: 'ledger-pilot-backup', version: 1,
    createdAt: new Date().toISOString(), payload, sha256: sha256(payload) };
  const tmp = `${path}.tmp-${randomUUID()}`;
  writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' });
  renameSync(tmp, path);
  return readVerifiedBackup(path);
}

export function readVerifiedBackup(path) {
  const record = JSON.parse(readFileSync(path, 'utf8'));
  if (record?.kind !== 'ledger-pilot-backup' || record.version !== 1 ||
      !record.payload || record.sha256 !== sha256(record.payload))
    throw new Error(`Pilot backup failed verification: ${path}`);
  return record;
}

/**
 * In-memory queue with the durable queue's contract (inspect/list/get/
 * enqueue/enqueueReplacement/acknowledge/count). The browser E2E suite
 * covers the real IndexedDB implementation; this adapter lets the
 * authenticated pilot run the coordinator in Node.
 */
export function createMemoryLedgerQueue() {
  const rows = new Map();
  const clone = value => structuredClone(value);
  const batchIds = () => new Set([...rows.values()]
    .flatMap(row => (row.operation.batches || []).map(batch => batch.batch_id)));
  return Object.freeze({
    async inspect(id, userId) {
      const row = rows.get(id);
      return row && row.operation.userId === userId
        ? { operation: clone(row.operation), state: row.state,
            supersedesId: row.supersedesId, supersededBy: row.supersededBy,
            confirmedAt: row.confirmedAt }
        : null;
    },
    async get(id, userId) {
      const row = rows.get(id);
      return row?.operation.userId === userId ? clone(row.operation) : null;
    },
    async list(userId) {
      return [...rows.values()]
        .filter(row => row.operation.userId === userId && row.state === 'pending')
        .sort((a, b) => a.operation.createdAt - b.operation.createdAt)
        .map(row => clone(row.operation));
    },
    async count(userId) {
      return [...rows.values()]
        .filter(row => row.operation.userId === userId && row.state === 'pending')
        .length;
    },
    async enqueue(operation) {
      const existing = rows.get(operation.id);
      if (existing) {
        if (stable(existing.operation) !== stable(operation))
          throw new Error('AINE_QUEUE_ID_REUSED: id reutilizado con otro cuerpo.');
        return { stored: true, replay: true, id: operation.id };
      }
      if ((operation.batches || []).some(batch => batchIds().has(batch.batch_id)))
        throw new Error('AINE_QUEUE_BATCH_ID_REUSED: batch reutilizado.');
      rows.set(operation.id, { operation: clone(operation), state: 'pending',
        supersedesId: null, supersededBy: null, confirmedAt: null });
      return { stored: true, replay: false, id: operation.id };
    },
    async enqueueReplacement(operation, oldId) {
      const parent = rows.get(oldId);
      if (!parent || parent.state !== 'pending' ||
          parent.operation.userId !== operation.userId)
        throw new Error('AINE_QUEUE_PARENT_INVALID: padre no pendiente.');
      if (rows.has(operation.id))
        throw new Error('AINE_QUEUE_ID_REUSED: id reutilizado.');
      if ((operation.batches || []).some(batch => batchIds().has(batch.batch_id)))
        throw new Error('AINE_QUEUE_BATCH_ID_REUSED: batch reutilizado.');
      rows.set(operation.id, { operation: clone(operation), state: 'pending',
        supersedesId: oldId, supersededBy: null, confirmedAt: null });
      parent.state = 'superseded';
      parent.supersededBy = operation.id;
      return { stored: true, replay: false, id: operation.id, supersedesId: oldId };
    },
    async acknowledge(id, userId) {
      let row = rows.get(id);
      if (!row || row.operation.userId !== userId) return false;
      if (row.state === 'confirmed') return true;
      if (row.state !== 'pending') return false;
      const chain = [row];
      while (row.supersedesId) {
        row = rows.get(row.supersedesId);
        if (!row) return false;
        chain.push(row);
      }
      for (const item of chain) {
        item.state = 'confirmed';
        item.confirmedAt = Date.now();
      }
      return true;
    },
  });
}

const memoryStorage = () => {
  const map = new Map();
  return { get: key => map.get(key) ?? null,
    set: (key, value) => map.set(key, value),
    del: key => map.delete(key) };
};

const movement = (id, amountCents, updatedAt) => ({
  id, kind: 'gasto', amountCents, date: '2026-12-18', accountId: 'banco',
  category: 'Otros', note: id, updatedAt,
});
function stateWith(rows = [], tombstones = []) {
  const state = emptyState();
  state.onboarded = true;
  state.movements = rows;
  if (tombstones.length) state.tombstones = tombstones;
  return state;
}

/**
 * Read-only check of the disposable project's Auth settings. The
 * create-users pilot needs mailer_autoconfirm=true, which only holds
 * while Confirm email is temporarily disabled in the disposable
 * project; this tells the operator whether that window is open
 * without creating users or writing anything.
 */
export async function runPilotPreflight({
  url, key, confirmation,
  fetchFn = (...args) => fetch(...args),
} = {}) {
  const cleanUrl = String(url || '').replace(/\/$/, '');
  const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(cleanUrl)?.[1];
  assertDisposableRef(ref, confirmation);
  if (!String(key || '').startsWith('sb_publishable_'))
    throw new Error('AINE_DISPOSABLE_PUBLISHABLE_KEY must be a publishable key');
  const res = await fetchFn(`${cleanUrl}/auth/v1/settings`,
    { headers: { apikey: key } });
  const settings = await res.json().catch(() => null);
  if (!res.ok || !settings)
    throw new Error(`Auth settings read failed (HTTP ${res.status})`);
  const mailerAutoconfirm = settings.mailer_autoconfirm === true;
  const signupEnabled = settings.disable_signup !== true &&
    settings.external?.email === true;
  const ready = mailerAutoconfirm && signupEnabled;
  return { projectRef: ref, ready, mailerAutoconfirm, signupEnabled,
    reason: ready
      ? 'Fresh sign-ups are autoconfirmed; the create-users pilot can run.'
      : !signupEnabled
        ? 'Email sign-up is disabled in this disposable project.'
        : 'Confirm email is on (mailer_autoconfirm=false); temporarily ' +
          'disable it in the disposable project only, run the pilot, ' +
          'then re-enable it and re-run this preflight.' };
}

/**
 * Read-only cutover probe against the disposable project: anonymous
 * direct REST reads of the snapshot/head tables and the capabilities
 * RPC must all be denied. Writes nothing, creates no users and refuses
 * production before any request. This is cutover evidence only; it
 * does not revoke grants or cut over any client.
 */
export async function runCutoverProbe({
  url, key, confirmation,
  fetchFn = (...args) => fetch(...args),
} = {}) {
  const cleanUrl = String(url || '').replace(/\/$/, '');
  const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(cleanUrl)?.[1];
  assertDisposableRef(ref, confirmation);
  if (!String(key || '').startsWith('sb_publishable_'))
    throw new Error('AINE_DISPOSABLE_PUBLISHABLE_KEY must be a publishable key');
  const denied = async (path, opts = {}) => {
    const res = await fetchFn(`${cleanUrl}${path}`, {
      ...opts, headers: { apikey: key, ...(opts.headers || {}) } });
    return res.status === 401 || res.status === 403;
  };
  const directRestDenied =
    await denied('/rest/v1/aine_data?select=user_id&limit=1') &&
    await denied('/rest/v1/aine_sync_heads?select=user_id&limit=1');
  const rpcDeniedAnon = await denied('/rest/v1/rpc/aine_sync_capabilities', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: '{}' });
  return { projectRef: ref, directRestDenied, rpcDeniedAnon,
    writesPerformed: false };
}

export async function runAuthenticatedPilot({
  url, key, confirmation, credentials = null, createUsers = false,
  fetchFn = (...args) => fetch(...args), backupPath,
  log = () => {}, createId = randomUUID,
} = {}) {
  const cleanUrl = String(url || '').replace(/\/$/, '');
  const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(cleanUrl)?.[1];
  assertDisposableRef(ref, confirmation);
  if (!String(key || '').startsWith('sb_publishable_'))
    throw new Error('AINE_DISPOSABLE_PUBLISHABLE_KEY must be a publishable key');
  if (!backupPath) throw new Error('AINE_PILOT_BACKUP_PATH is required');
  if (!createUsers && (!credentials?.a?.email || !credentials?.a?.password ||
      !credentials?.b?.email || !credentials?.b?.password))
    throw new Error('Set both throwaway users or AINE_PILOT_CREATE_USERS=1');

  const checks = [];
  const check = (name, ok, detail = '') => {
    checks.push({ name, ok: !!ok });
    log(`${ok ? 'ok' : 'FAIL'} - ${name}${ok ? '' : ` ${detail}`}`);
    if (!ok) throw new Error(`Pilot check failed: ${name} ${detail}`);
  };

  let offline = false;
  const gatedFetch = async (...args) => {
    if (offline) throw new TypeError('fetch failed (pilot offline window)');
    return fetchFn(...args);
  };
  const newClient = () => createSyncClient({
    fetchFn: gatedFetch, storage: memoryStorage(), url: cleanUrl, key });

  if (createUsers) {
    const res = await gatedFetch(`${cleanUrl}/auth/v1/settings`,
      { headers: { apikey: key } });
    const settings = await res.json().catch(() => null);
    if (settings?.mailer_autoconfirm !== true)
      throw new Error('Fresh sign-ups are not autoconfirmed in this ' +
        'disposable project; run the pilot with two existing throwaway ' +
        'users supplied through the environment instead.');
    const fresh = () => ({
      email: `aine-pilot-${createId()}@example.com`,
      password: `Aa1!${randomBytes(24).toString('base64url')}`,
    });
    credentials = { a: fresh(), b: fresh() };
  }

  const clientA = newClient();
  const clientB = newClient();
  if (createUsers) {
    const a = await clientA.signUp(credentials.a.email, credentials.a.password);
    const b = await clientB.signUp(credentials.b.email, credentials.b.password);
    check('fresh disposable users autoconfirmed',
      !!a.session?.user?.id && !!b.session?.user?.id);
  } else {
    await clientA.signIn(credentials.a.email, credentials.a.password);
    await clientB.signIn(credentials.b.email, credentials.b.password);
  }
  const userA = clientA.session.user.id;
  const userB = clientB.session.user.id;
  check('two distinct authenticated users', userA !== userB);

  // Verified backup of whatever the disposable account holds, before
  // the first destructive reset.
  const capsBefore = await clientA.ledger.capabilities();
  check('user A provisioned', capsBefore?.provisioned === true,
    JSON.stringify(capsBefore));
  const before = await readLedgerConsistent({
    syncClient: clientA, userId: userA,
    expectedAccountEpoch: capsBefore.account_epoch });
  const backup = writeVerifiedBackup(backupPath, {
    projectRef: ref, userId: userA, accountEpoch: before.accountEpoch,
    snapshotVersion: before.snapshotVersion,
    ledgerVersion: before.ledgerVersion,
    snapshot: before.snapshot, batches: before.batches,
  });
  check('verified backup written before reset',
    readVerifiedBackup(backupPath).sha256 === backup.sha256);

  const reset = await clientA.ledger.reset(
    createId(), capsBefore.account_epoch);
  check('reset ok', reset?.ok === true, JSON.stringify(reset));
  const epoch = reset.account_epoch;

  const passphrase = `pilot-${randomBytes(18).toString('base64url')}`;
  const e2e = await createE2ESession(passphrase);
  const tombstone = { c: 'movements', id: 'pilot-deleted', at: 60 };
  const remoteState = stateWith([movement('pilot-remote', -200, 20)]);
  await clientA.pushCloud(await encryptWithSession(e2e, remoteState));
  const afterLegacy = await readLedgerConsistent({
    syncClient: clientA, userId: userA, expectedAccountEpoch: epoch });
  check('ledger read sees legacy E2E snapshot',
    afterLegacy.snapshotExists && afterLegacy.batches.length === 0);

  const queue = createMemoryLedgerQueue();
  const localState = stateWith(
    [movement('pilot-remote', -200, 20), movement('pilot-local', -100, 10)],
    [tombstone]);
  const queued = await enqueueLedgerCommit({
    queue, session: e2e, userId: userA, activeUserId: userA,
    accountEpoch: epoch,
    expectedSnapshotVersion: afterLegacy.snapshotVersion,
    remoteLedgerVersion: afterLegacy.ledgerVersion,
    snapshot: await encryptWithSession(e2e, localState),
    remoteTombstones: [], mergedTombstones: [tombstone],
    createId, createdAt: Date.now(),
  });
  check('E2E commit queued durably', queued.stored && queued.batchCount === 1);

  const reconcile = (operationId, captureState) => reconcileLedgerCommit({
    queue, syncClient: clientA, userId: userA, operationId, session: e2e,
    captureLocal: () => ({ state: structuredClone(captureState), revision: 1 }),
    decodeSnapshot: async envelope =>
      (await unlockState(envelope, passphrase)).state,
    encodeSnapshot: state => encryptWithSession(e2e, state),
    persistBackups: async payload => {
      writeVerifiedBackup(`${backupPath}.conflict.json`, {
        projectRef: ref, userId: userA, operationId, ...payload });
    },
    createId, createdAt: Date.now(),
  });

  offline = true;
  let offlineError = null;
  try { await reconcile(queued.id, localState); }
  catch (error) { offlineError = error; }
  offline = false;
  check('offline window keeps commit pending',
    !!offlineError && await queue.count(userA) === 1,
    offlineError?.message || 'no error while offline');

  const completed = await reconcile(queued.id, localState);
  check('reconnect completes queued commit',
    completed.status === 'completed' && await queue.count(userA) === 0,
    JSON.stringify(completed));
  const replay = await reconcile(queued.id, localState);
  check('coordinator replay after ack is completed',
    replay.status === 'completed' && replay.replayed === true);
  const operation = await queue.get(queued.id, userA);
  const directReplay = await clientA.ledger.commit({
    commitId: operation.id, expectedAccountEpoch: operation.accountEpoch,
    expectedSnapshotVersion: operation.expectedSnapshotVersion,
    snapshot: operation.snapshot, batches: operation.batches });
  check('RPC replay idempotent', directReplay?.replayed === true);

  // Conflict: queue against the current version, then a legacy writer
  // moves the snapshot; the coordinator must rebase, not overwrite.
  const current = await readLedgerConsistent({
    syncClient: clientA, userId: userA, expectedAccountEpoch: epoch });
  const local2 = stateWith([
    movement('pilot-remote', -200, 20), movement('pilot-local', -100, 10),
    movement('pilot-local-2', -300, 30)], [tombstone]);
  const queued2 = await enqueueLedgerCommit({
    queue, session: e2e, userId: userA, activeUserId: userA,
    accountEpoch: epoch, expectedSnapshotVersion: current.snapshotVersion,
    remoteLedgerVersion: current.ledgerVersion,
    snapshot: await encryptWithSession(e2e, local2),
    remoteTombstones: [tombstone], mergedTombstones: [tombstone],
    createId, createdAt: Date.now(),
  });
  const cloud = await clientA.fetchCloud();
  const remote2 = stateWith([
    movement('pilot-remote', -200, 20), movement('pilot-remote-2', -400, 40)],
    [tombstone]);
  await clientA.pushCloud(await encryptWithSession(e2e, remote2),
    Date.now(), cloud.updatedAtRaw);
  const rebased = await reconcile(queued2.id, local2);
  check('legacy conflict rebased with verified conflict backup',
    rebased.status === 'rebased-completed' &&
    !!readVerifiedBackup(`${backupPath}.conflict.json`).sha256,
    JSON.stringify(rebased));
  check('merged state keeps both sides',
    ['pilot-local', 'pilot-local-2', 'pilot-remote', 'pilot-remote-2']
      .every(id => rebased.mergedState.movements.some(row => row.id === id)));

  const final = await readLedgerConsistent({
    syncClient: clientA, userId: userA, expectedAccountEpoch: epoch });
  const finalState = (await unlockState(final.snapshot.data, passphrase)).state;
  check('final snapshot decrypts to merged state',
    finalState.movements.length === 4 &&
    finalState.tombstones?.some(row => row.id === tombstone.id));
  const decodedBatches = [];
  for (const batch of final.batches)
    decodedBatches.push(...await decryptLedgerBatch(e2e, batch.payload,
      { userId: userA, accountEpoch: epoch, batchId: batch.batch_id }));
  check('ledger batches decrypt to the tombstone',
    decodedBatches.some(row => row.id === tombstone.id));

  const capsB = await clientB.ledger.capabilities();
  const readB = await readLedgerConsistent({
    syncClient: clientB, userId: userB,
    expectedAccountEpoch: capsB.account_epoch });
  check('user B cannot read user A snapshot',
    readB.snapshot?.data?.ct !== final.snapshot.data.ct);

  // Account rehearsal evidence, derived from this disposable account
  // (not hand-set flags): verified final backup re-read and decrypted
  // back, reconstructed snapshot with tombstones squared against the
  // decoded batches, zero pending ops, rollback-hold simulation that
  // stops both write paths, obsolete-client blocking without legacy
  // REST fallback, and direct-REST denial. The rehearsal only reports
  // readiness to REQUEST authorization; it opens no gate.
  const account = { projectRef: ref, userId: userA };
  const uniqueTombstones = rows => [...new Map(
    rows.map(row => [`${row.c}:${row.id}`, row])).values()];
  const snapshotTombstones = uniqueTombstones(finalState.tombstones || []);
  const batchTombstones = uniqueTombstones(decodedBatches);
  const snapshotSha256 = sha256({
    movements: finalState.movements, tombstones: snapshotTombstones });
  const rehearsalBackupPath = `${backupPath}.rehearsal.json`;
  const rehearsalBackup = writeVerifiedBackup(rehearsalBackupPath, {
    projectRef: ref, userId: userA, accountEpoch: epoch,
    snapshotVersion: final.snapshotVersion,
    ledgerVersion: final.ledgerVersion, snapshotSha256,
    snapshot: final.snapshot, batches: final.batches });
  const restored = (await unlockState(
    readVerifiedBackup(rehearsalBackupPath).payload.snapshot.data,
    passphrase)).state;
  const rehearsalGates = Object.fromEntries(
    LEDGER_GATES.map(gate => [gate, true]));
  const pilotConfig = transitionLedgerPhase({
    account, nextPhase: 'pilot', gates: rehearsalGates, updatedAt: 1 });
  const holdConfig = transitionLedgerPhase({
    account, config: pilotConfig, nextPhase: 'rollback-hold', updatedAt: 2 });
  const held = evaluateLedgerRollout({
    account, config: holdConfig, gates: rehearsalGates,
    sessionUserId: userA, pendingLedgerOps: 0 });
  const obsolete = evaluateLedgerRollout({
    account, config: pilotConfig, gates: {}, sessionUserId: userA,
    pendingLedgerOps: 0 });
  const headsRes = await gatedFetch(
    `${cleanUrl}/rest/v1/aine_sync_heads?select=user_id&limit=1`,
    { headers: { apikey: key,
        Authorization: `Bearer ${clientA.session.access_token}` } });
  const anonRes = await gatedFetch(
    `${cleanUrl}/rest/v1/aine_data?select=user_id&limit=1`,
    { headers: { apikey: key } });
  const evidence = {
    app: 'Áine', kind: 'ledger-account-rehearsal-evidence', version: 1,
    createdAt: new Date().toISOString(), projectRef: ref,
    accountKey: ledgerAccountKey(account),
    pendingLedgerOps: await queue.count(userA),
    backup: {
      accountKey: ledgerAccountKey(account),
      sha256: rehearsalBackup.sha256, snapshotSha256,
      bytes: statSync(rehearsalBackupPath).size,
      createdAt: Date.parse(rehearsalBackup.createdAt),
      verifiedByReread:
        readVerifiedBackup(rehearsalBackupPath).sha256 ===
          rehearsalBackup.sha256 },
    snapshot: {
      reconstructed: finalState.movements.length === 4,
      includesTombstones: snapshotTombstones.length > 0,
      tombstoneCount: snapshotTombstones.length,
      batchTombstoneCount: batchTombstones.length,
      sha256: snapshotSha256 },
    rollback: {
      holdEntered: holdConfig.phase === 'rollback-hold',
      writesStopped: !held.canWriteLegacy && !held.canWriteLedger,
      restoredFromBackup:
        restored.movements.length === finalState.movements.length },
    cutover: {
      // Inventory of this rehearsal only: pilot client, second user
      // and the simulated legacy writer. A real account still needs
      // its own client inventory before any cutover authorization.
      clientsInventoried: true,
      oldTabsBlockedOrUpdated: !obsolete.canWriteLegacy &&
        !obsolete.canWriteLedger,
      obsoleteClientBlocksWithoutRestFallback:
        obsolete.mode === 'blocked' && !obsolete.canWriteLegacy,
      directRestDenialTestedDisposable:
        [401, 403].includes(headsRes.status) &&
        [401, 403].includes(anonRes.status),
      rpcPathTestedDisposable: true },
  };
  const rehearsal = evaluateAccountRehearsal({
    account, dryRun: true, now: Date.now(),
    pendingLedgerOps: evidence.pendingLedgerOps,
    backup: evidence.backup, snapshot: evidence.snapshot,
    rollback: evidence.rollback, cutover: evidence.cutover });
  evidence.rehearsal = rehearsal;
  const evidencePath = `${backupPath}.evidence.json`;
  if (existsSync(evidencePath))
    throw new Error(`Refusing to overwrite rehearsal evidence: ${evidencePath}`);
  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`,
    { flag: 'wx' });
  check('account rehearsal evidence ready for authorization request',
    rehearsal.status === 'ready-for-authorization-request' &&
    rehearsal.enforced === false && rehearsal.writesPerformed === false,
    JSON.stringify(rehearsal));

  const reset2 = await clientA.ledger.reset(createId(), epoch);
  check('second reset ok', reset2?.ok === true);
  let fenced = '';
  try {
    await clientA.ledger.commit({
      commitId: createId(), expectedAccountEpoch: epoch,
      expectedSnapshotVersion: 0,
      snapshot: await encryptWithSession(e2e, stateWith([])), batches: [] });
  } catch (error) { fenced = error.message; }
  check('old-epoch commit fenced', fenced.includes('AINE_EPOCH_CHANGED'), fenced);
  const afterReset = await readLedgerConsistent({
    syncClient: clientA, userId: userA,
    expectedAccountEpoch: reset2.account_epoch });
  check('post-reset snapshot empty', afterReset.snapshotExists === false);

  return { checks, backupPath, evidencePath, rehearsal, projectRef: ref };
}

const isMain = process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    if (process.argv.includes('--preflight') ||
        process.env.AINE_PILOT_PREFLIGHT === '1') {
      const preflight = await runPilotPreflight({
        url: process.env.AINE_DISPOSABLE_URL,
        key: process.env.AINE_DISPOSABLE_PUBLISHABLE_KEY,
        confirmation: process.env.AINE_CONFIRM_DISPOSABLE,
      });
      console.log(`Pilot preflight ${preflight.projectRef}: ` +
        `${preflight.ready ? 'READY' : 'NOT READY'} — ${preflight.reason}`);
      process.exit(preflight.ready ? 0 : 3);
    }
    if (process.argv.includes('--cutover-probe') ||
        process.env.AINE_CUTOVER_PROBE === '1') {
      const probe = await runCutoverProbe({
        url: process.env.AINE_DISPOSABLE_URL,
        key: process.env.AINE_DISPOSABLE_PUBLISHABLE_KEY,
        confirmation: process.env.AINE_CONFIRM_DISPOSABLE });
      console.log(`Cutover probe ${probe.projectRef}: direct REST ` +
        `${probe.directRestDenied ? 'denied' : 'NOT denied'}, anon RPC ` +
        `${probe.rpcDeniedAnon ? 'denied' : 'NOT denied'} (read-only).`);
      process.exit(probe.directRestDenied && probe.rpcDeniedAnon ? 0 : 3);
    }
    const result = await runAuthenticatedPilot({
      url: process.env.AINE_DISPOSABLE_URL,
      key: process.env.AINE_DISPOSABLE_PUBLISHABLE_KEY,
      confirmation: process.env.AINE_CONFIRM_DISPOSABLE,
      createUsers: process.env.AINE_PILOT_CREATE_USERS === '1',
      credentials: {
        a: { email: process.env.AINE_TEST_USER_A_EMAIL,
          password: process.env.AINE_TEST_USER_A_PASSWORD },
        b: { email: process.env.AINE_TEST_USER_B_EMAIL,
          password: process.env.AINE_TEST_USER_B_PASSWORD },
      },
      backupPath: process.env.AINE_PILOT_BACKUP_PATH ||
        `/tmp/aine-pilot-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
      log: line => console.log(line),
    });
    console.log(`\nAll authenticated-pilot checks passed (${result.checks.length}).`);
    console.log(`Verified backup: ${result.backupPath}`);
    console.log(`Rehearsal evidence: ${result.evidencePath} ` +
      `(${result.rehearsal.status}; no gate opened)`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
export { CONFIRMATION };
