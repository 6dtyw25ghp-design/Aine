#!/usr/bin/env node
// Integration tests against a DISPOSABLE Supabase project with the bundle
// from build-bundle.mjs applied. Uses only the publishable key plus two
// throwaway Auth users; never a secret/service key, never production.
//
// Required env:
//   AINE_DISPOSABLE_URL            https://<ref>.supabase.co
//   AINE_DISPOSABLE_PUBLISHABLE_KEY sb_publishable_...
//   AINE_TEST_USER_A_EMAIL / AINE_TEST_USER_A_PASSWORD
//   AINE_TEST_USER_B_EMAIL / AINE_TEST_USER_B_PASSWORD
//   AINE_CONFIRM_DISPOSABLE        same confirmation as build-bundle.mjs
// Create both users first in the disposable project's Auth dashboard
// (or enable email sign-up there and sign up once). Their aine_data rows
// and ledger state WILL be reset by this script.
import { randomUUID } from 'node:crypto';
import { assertDisposableRef, CONFIRMATION } from './build-bundle.mjs';

const url = (process.env.AINE_DISPOSABLE_URL || '').replace(/\/$/, '');
const key = process.env.AINE_DISPOSABLE_PUBLISHABLE_KEY || '';
const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(url)?.[1];
try {
  assertDisposableRef(ref, process.env.AINE_CONFIRM_DISPOSABLE);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
if (!key.startsWith('sb_publishable_')) {
  console.error('AINE_DISPOSABLE_PUBLISHABLE_KEY must be a publishable key');
  process.exit(1);
}

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok' : 'FAIL'} - ${name}${ok ? '' : ` ${detail}`}`);
  if (!ok) failures++;
};

async function call(path, { token, method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${url}${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token || key}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* keep null */ }
  return { status: res.status, json, text };
}

async function signIn(email, password) {
  const { status, json } = await call('/auth/v1/token?grant_type=password', {
    method: 'POST', body: { email, password },
  });
  if (status !== 200 || !json?.access_token) {
    throw new Error(`sign-in failed for ${email}: HTTP ${status}`);
  }
  return { token: json.access_token, id: json.user.id };
}

const rpc = (user, name, body) =>
  call(`/rest/v1/rpc/${name}`, { token: user.token, method: 'POST', body });

const a = await signIn(process.env.AINE_TEST_USER_A_EMAIL, process.env.AINE_TEST_USER_A_PASSWORD);
const b = await signIn(process.env.AINE_TEST_USER_B_EMAIL, process.env.AINE_TEST_USER_B_PASSWORD);
check('two distinct test users', a.id !== b.id);

// Clean slate for user A through the ledger itself (epoch fence included).
let caps = (await rpc(a, 'aine_sync_capabilities', {})).json;
check('user A provisioned by trigger/backfill', caps?.provisioned === true, JSON.stringify(caps));
let epoch = caps.account_epoch;
let reset = (await rpc(a, 'aine_sync_reset', {
  p_reset_id: randomUUID(), p_expected_account_epoch: epoch,
})).json;
check('reset ok', reset?.ok === true, JSON.stringify(reset));
epoch = reset.account_epoch;

// Legacy client writes first (coexistence): insert advances CAS version.
let legacy = await call('/rest/v1/aine_data', {
  token: a.token, method: 'POST',
  headers: { Prefer: 'return=representation' },
  body: { user_id: a.id, data: { state: 'legacy-1' } },
});
check('legacy INSERT ok', legacy.status === 201, legacy.text);
let read = (await rpc(a, 'aine_sync_read', {
  p_expected_account_epoch: epoch, p_after_seq: 0, p_through_seq: null, p_limit: 10,
})).json;
check('ledger read sees legacy snapshot', read?.snapshot?.data?.state === 'legacy-1', JSON.stringify(read));
const versionAfterLegacy = read.snapshot_version;

// Stale ledger commit (pre-legacy version) must conflict, not overwrite.
let stale = await rpc(a, 'aine_sync_commit', {
  p_commit_id: randomUUID(), p_expected_account_epoch: epoch,
  p_expected_snapshot_version: versionAfterLegacy - 1,
  p_snapshot: { state: 'stale-ledger' }, p_batches: [],
});
check('stale commit conflicts', stale.status >= 400 && stale.text.includes('AINE_SNAPSHOT_CONFLICT'), stale.text);

// Ledger commit at the right version, then exact replay (lost response).
const commitId = randomUUID();
const commitBody = {
  p_commit_id: commitId, p_expected_account_epoch: epoch,
  p_expected_snapshot_version: versionAfterLegacy,
  p_snapshot: { state: 'ledger-1' },
  p_batches: [{ batch_id: randomUUID(), payload: { tombstones: [{ c: 'movements', id: 'x' }] } }],
};
let commit = (await rpc(a, 'aine_sync_commit', commitBody)).json;
check('ledger commit ok', commit?.ok === true && commit.replayed === false, JSON.stringify(commit));
let replay = (await rpc(a, 'aine_sync_commit', commitBody)).json;
check('commit replay idempotent', replay?.replayed === true
  && replay.snapshot_version === commit.snapshot_version, JSON.stringify(replay));

// Legacy PATCH after ledger commit advances version; next stale commit fails.
legacy = await call(`/rest/v1/aine_data?user_id=eq.${a.id}`, {
  token: a.token, method: 'PATCH',
  headers: { Prefer: 'return=representation' },
  body: { data: { state: 'legacy-2' } },
});
check('legacy PATCH ok', legacy.status === 200, legacy.text);
stale = await rpc(a, 'aine_sync_commit', {
  p_commit_id: randomUUID(), p_expected_account_epoch: epoch,
  p_expected_snapshot_version: commit.snapshot_version,
  p_snapshot: { state: 'stale-2' }, p_batches: [],
});
check('commit after legacy PATCH conflicts', stale.text.includes('AINE_SNAPSHOT_CONFLICT'), stale.text);

// Isolation: user B sees neither A's legacy row nor A's snapshot via RPC.
let bLegacy = await call(`/rest/v1/aine_data?user_id=eq.${a.id}&select=data`, { token: b.token });
check('RLS hides other user legacy row', bLegacy.status === 200 && bLegacy.json.length === 0, bLegacy.text);
let bCaps = (await rpc(b, 'aine_sync_capabilities', {})).json;
check('user B provisioned independently', bCaps?.provisioned === true, JSON.stringify(bCaps));
let bRead = (await rpc(b, 'aine_sync_read', {
  p_expected_account_epoch: bCaps.account_epoch, p_after_seq: 0, p_through_seq: null, p_limit: 10,
})).json;
check('RPC read is own-account only', bRead?.snapshot?.data?.state !== 'legacy-2', JSON.stringify(bRead));

// Direct ledger table access and anon RPC must be denied.
let direct = await call('/rest/v1/aine_sync_heads?select=user_id', { token: a.token });
check('direct ledger table denied', [401, 403, 404].includes(direct.status), direct.text);
let anon = await call('/rest/v1/rpc/aine_sync_capabilities', { method: 'POST', body: {} });
check('anon RPC denied', [401, 403, 404].includes(anon.status), anon.text);

// Reset + replay + old-epoch fence.
const resetId = randomUUID();
reset = (await rpc(a, 'aine_sync_reset', {
  p_reset_id: resetId, p_expected_account_epoch: epoch,
})).json;
check('second reset ok', reset?.ok === true, JSON.stringify(reset));
let resetReplay = (await rpc(a, 'aine_sync_reset', {
  p_reset_id: resetId, p_expected_account_epoch: epoch,
})).json;
check('reset replay idempotent', resetReplay?.replayed === true
  && resetReplay.account_epoch === reset.account_epoch, JSON.stringify(resetReplay));
let oldEpoch = await rpc(a, 'aine_sync_commit', {
  p_commit_id: randomUUID(), p_expected_account_epoch: epoch,
  p_expected_snapshot_version: 0, p_snapshot: { state: 'old-epoch' }, p_batches: [],
});
check('old-epoch commit fenced', oldEpoch.text.includes('AINE_EPOCH_CHANGED'), oldEpoch.text);
read = (await rpc(a, 'aine_sync_read', {
  p_expected_account_epoch: reset.account_epoch, p_after_seq: 0, p_through_seq: null, p_limit: 10,
})).json;
check('post-reset snapshot empty', read?.snapshot_exists === false, JSON.stringify(read));

console.log(failures ? `\n${failures} failure(s)` : '\nAll disposable-Supabase integration checks passed.');
process.exit(failures ? 1 : 0);
