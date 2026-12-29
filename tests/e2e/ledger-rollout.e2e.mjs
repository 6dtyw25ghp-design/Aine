import assert from 'node:assert/strict';
import { newPage } from './helpers.mjs';

const account = {
  projectRef: 'goczmevlwvinnbhzgpyf',
  userId: 'a1000000-0000-4000-8000-000000000001',
};
const other = { ...account, userId: 'a2000000-0000-4000-8000-000000000002' };

export const ledgerRolloutScenarios = [
  ['rollout ledger: persistencia por cuenta, CAS entre pestañas y corrupción',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const page2 = await ctx.newPage();
      await page2.goto(baseURL);
      await page2.waitForFunction(() =>
        document.querySelector('#app')?.innerText.trim().length > 0);

      const setup = async target => target.evaluate(async account => {
        const [{ LEDGER_GATES }, { createLedgerRolloutStore,
          ledgerRolloutStorageKey }] = await Promise.all([
          import(new URL('experimental/ledger-rollout.js', location.href).href),
          import(new URL('experimental/ledger-rollout-store.js', location.href).href),
        ]);
        localStorage.removeItem(ledgerRolloutStorageKey(account));
        window.__aineRollout = {
          store: createLedgerRolloutStore(),
          gates: Object.fromEntries(LEDGER_GATES.map(gate => [gate, true])),
          key: ledgerRolloutStorageKey(account),
        };
        return { locks: !!navigator.locks,
          initial: window.__aineRollout.store.read(account) };
      }, account);
      const first = await setup(page);
      const second = await setup(page2);
      assert.equal(first.locks, true, 'Web Locks disponible para mutar rollout');
      assert.equal(second.locks, true);
      assert.equal(first.initial.status, 'absent');

      const attempt = target => target.evaluate(async account => {
        try {
          const result = await window.__aineRollout.store.transition({
            account, nextPhase: 'pilot', gates: window.__aineRollout.gates,
            expectedRevision: 0, updatedAt: 10,
          });
          return { ok: true, phase: result.config.phase, revision: result.revision };
        } catch (error) {
          return { ok: false, message: error.message };
        }
      }, account);
      const race = await Promise.all([attempt(page), attempt(page2)]);
      assert.equal(race.filter(x => x.ok).length, 1,
        'solo una pestaña gana la transición CAS');
      assert.match(race.find(x => !x.ok).message, /AINE_LEDGER_ROLLOUT_STALE/);

      await page.reload();
      await page.waitForFunction(() =>
        document.querySelector('#app')?.innerText.trim().length > 0);
      const afterReload = await page.evaluate(async ({ account, other }) => {
        const [{ LEDGER_GATES }, { createLedgerRolloutStore,
          ledgerRolloutStorageKey }] = await Promise.all([
          import(new URL('experimental/ledger-rollout.js', location.href).href),
          import(new URL('experimental/ledger-rollout-store.js', location.href).href),
        ]);
        const store = createLedgerRolloutStore();
        const gates = Object.fromEntries(LEDGER_GATES.map(gate => [gate, true]));
        const persisted = store.read(account);
        const otherRead = store.read(other);
        const decision = store.evaluate(account,
          { gates, sessionUserId: account.userId });
        const key = ledgerRolloutStorageKey(account);
        const row = JSON.parse(localStorage.getItem(key));
        row.phase = 'legacy'; // manipulación sin checksum válido
        localStorage.setItem(key, JSON.stringify(row));
        const corrupt = store.read(account);
        const corruptDecision = store.evaluate(account,
          { gates, sessionUserId: account.userId });
        localStorage.removeItem(key);
        return { persisted, otherRead, decision, corrupt, corruptDecision };
      }, { account, other });
      assert.deepEqual([afterReload.persisted.status,
        afterReload.persisted.config.phase, afterReload.persisted.revision],
      ['ok', 'pilot', 1], 'la fase sobrevive a recarga real');
      assert.equal(afterReload.otherRead.status, 'absent');
      assert.equal(afterReload.decision.mode, 'ledger');
      assert.equal(afterReload.corrupt.status, 'corrupt');
      assert.deepEqual([afterReload.corruptDecision.mode,
        afterReload.corruptDecision.canWriteLegacy],
      ['blocked', false], 'corrupción nunca reactiva legacy');
    } finally { await ctx.close(); }
  }],
];
