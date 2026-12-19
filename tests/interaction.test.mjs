// Tests de interacción, conflictos/red de sync y accesibilidad básica.
//
// SIN DEPENDENCIAS: no hay jsdom ni ningún paquete. Como en
// tests/modules.test.mjs, el DOM es un mínimo propio (un #toast-root y un
// botón Deshacer simulados a mano) suficiente para ejecutar de verdad
// toast.js + dispatch.js sobre el modelo puro (model.js, céntimos) y el
// cliente de sync.js con fetchFn simulado. La accesibilidad se comprueba
// parseando las fuentes reales vía tests/sources.mjs (index.html,
// styles.css y los módulos de interfaz concatenados), sin navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createSyncClient, decideSync, SESSION_KEY } from '../sync.js';
import { app, css, html } from './sources.mjs';

// --- DOM mínimo propio (sin jsdom) para toast.js/dispatch.js ---
const toastRoot = {
  _html: '', firstChild: null,
  set innerHTML(v) {
    this._html = v;
    this.firstChild = v ? { classList: { add() {} }, addEventListener() {} } : null;
  },
  get innerHTML() { return this._html; },
};
let undoButton = null;
globalThis.document = {
  querySelector: sel => sel === '#toast-root' ? toastRoot
    : sel === '#toast-undo' ? undoButton : null,
};
globalThis.matchMedia = () => ({ matches: true }); // reduced motion: sin esperas

const { createToast } = await import('../toast.js');
const { createDispatch } = await import('../dispatch.js');

// Arnés de interacción: estado reasignable (como en app.js al
// deshacer/importar/sync) + dispatch y toast reales.
function harness(initial) {
  let state = initial, saves = 0, renders = 0;
  toastRoot.innerHTML = '';
  undoButton = {};
  const save = () => { saves++; return true; };
  const render = () => { renders++; };
  const toastApi = createToast({
    getState: () => state, setState: next => { state = next; },
    save, render, closeSheet: () => {}, bumpChain: () => {}, vibrate: () => {},
  });
  const { dispatch } = createDispatch(
    { withUndo: toastApi.withUndo, save, render, toast: toastApi.toast });
  return {
    dispatch, toast: toastApi.toast,
    get state() { return state; },
    counts: () => ({ saves, renders }),
    undo: () => undoButton.onclick(),
  };
}
const cash = st => M.accountBalance(st, M.cashAccount(st));
const bank = st => M.accountBalance(st, M.bankAccount(st));
const inv = st => assert.deepEqual(M.assertInvariants(st), []);

// ---------- Flujos de interacción (modelo + dispatch/toast) ----------

test('un aviso sin deshacer no borra el deshacer pendiente: reaparece al caducar', async () => {
  const h = harness(M.emptyState());
  h.dispatch({ msg: 'Gasto apuntado.', mutate: () => { h.state.movements.push({ id: 'x', date: '2026-12-18', kind: 'gasto', amountCents: 100, accountId: M.cashAccount(h.state).id, category: 'Otros', note: '', link: null }); } });
  h.toast('Ajuste guardado.', null, { duration: 1 });
  assert.match(toastRoot.innerHTML, /Ajuste guardado/);
  for (let i = 0; i < 100 && !/Gasto apuntado/.test(toastRoot.innerHTML); i++)
    await new Promise(r => setTimeout(r, 10));
  assert.match(toastRoot.innerHTML, /Gasto apuntado/);
  assert.match(toastRoot.innerHTML, /id="toast-undo"/);
  h.undo();
  assert.equal(h.state.movements.length, 0);
});

test('cerrar día: turno trabajado + bote cobrado en Efectivo + gasto, y Deshacer lo revierte', () => {
  const st = M.emptyState();
  st.shifts.push({ id: 'prev', date: '2026-12-12', type: 'previsto',
    start: '09:00', end: '17:00', shiftMode: 'seguido', breakMinutes: 0, note: '', auto: false });
  const h = harness(st);
  // Misma mutación que compone la hoja «Cerrar el día» (sheets-dia.js):
  // turno trabajado, upsertBote cobrado y gasto opcional del día.
  h.dispatch({ msg: 'Día cerrado.', mutate: () => {
    const s = h.state;
    s.shifts = s.shifts.filter(x => x.date !== '2026-12-12');
    s.shifts.push({ id: 'prev', date: '2026-12-12', type: 'trabajado',
      start: '09:00', end: '17:00', shiftMode: 'seguido', start2: null, end2: null,
      breakMinutes: 0, note: '', auto: false, convertedFromPrevisto: true });
    M.upsertBote(s, { date: '2026-12-12', amountCents: 4520, status: 'cobrado', method: 'efectivo' });
    s.movements.push({ id: M.uid(), date: '2026-12-12', kind: 'gasto', amountCents: 600,
      accountId: M.cashAccount(s).id, category: 'Comida', note: 'Gasto del día', link: null });
  } });
  const s = h.state;
  assert.equal(s.shifts.find(x => x.date === '2026-12-12').type, 'trabajado');
  assert.equal(cash(s), 4520 - 600); // el bote entra en Efectivo una vez
  assert.equal(bank(s), 0);
  assert.equal(M.totalBalance(s), 3920);
  assert.equal(s.movements.filter(m => m.link?.type === 'bote').length, 1);
  inv(s);
  assert.match(toastRoot.innerHTML, /role="status"/);
  assert.match(toastRoot.innerHTML, /Día cerrado\./);
  assert.match(toastRoot.innerHTML, /id="toast-undo"/);
  assert.ok(h.counts().saves >= 1 && h.counts().renders >= 1);
  h.undo(); // vuelve el previsto y desaparecen bote y gasto
  assert.equal(h.state.shifts.find(x => x.date === '2026-12-12').type, 'previsto');
  assert.equal(h.state.bote.length, 0);
  assert.equal(M.totalBalance(h.state), 0);
  inv(h.state);
});

test('apuntar bote: pendiente no entra, cobrado entra y editar no duplica', () => {
  const h = harness(M.emptyState());
  const apuntar = (amountCents, status, extra = {}) => h.dispatch({
    msg: 'Bote apuntado.',
    mutate: () => M.upsertBote(h.state,
      { date: '2026-12-08', amountCents, status, ...extra }),
  });
  apuntar(5000, 'pendiente');
  assert.equal(M.totalBalance(h.state), 0); // pendiente: aún no es dinero
  assert.equal(h.state.movements.length, 0);
  assert.equal(h.state.shifts.find(x => x.date === '2026-12-08').type, 'trabajado');
  inv(h.state);

  apuntar(5000, 'cobrado'); // al cobrar entra en Efectivo, una sola pata
  assert.equal(cash(h.state), 5000);
  assert.equal(h.state.movements.length, 1);
  inv(h.state);

  apuntar(6200, 'cobrado'); // editar importe reconstruye, no suma otra vez
  assert.equal(h.state.bote.length, 1);
  assert.equal(h.state.movements.length, 1);
  assert.equal(cash(h.state), 6200);
  inv(h.state);

  apuntar(6200, 'cobrado', { method: 'mixto', cashCents: 2000, cardCents: 4200 });
  assert.equal(cash(h.state), 2000);
  assert.equal(bank(h.state), 4200);
  assert.equal(M.totalBalance(h.state), 6200); // mismo total, dos patas
  assert.equal(h.state.movements.length, 2);
  inv(h.state);

  apuntar(6200, 'pendiente'); // volver a pendiente retira las patas
  assert.equal(M.totalBalance(h.state), 0);
  assert.equal(h.state.movements.length, 0);
  inv(h.state);
  h.undo(); // deshacer restaura el cobrado mixto tal cual
  assert.equal(M.totalBalance(h.state), 6200);
  inv(h.state);
});

test('pagar recurrente: paga una vez, el segundo pago del periodo falla sin duplicar y desapuntar revierte', () => {
  const st = M.emptyState();
  st.recurring.push({ id: 'coche', name: 'Coche', amountCents: 32735, day: 5,
    accountId: 'banco', category: 'Transporte', kind: 'gasto', everyMonths: 1,
    createdAt: '2026-11-01', paidPeriods: {} });
  const h = harness(st);
  const pagar = () => h.dispatch({ msg: 'Pago apuntado.',
    mutate: () => M.payRecurring(h.state, 'coche', '2026-12') });
  pagar();
  assert.equal(bank(h.state), -32735);
  assert.equal(h.state.movements.length, 1);
  assert.equal(h.state.movements[0].date, '2026-12-05');
  assert.equal(M.recurringStatus(h.state, h.state.recurring[0], '2026-12', '2026-12-11'), 'pagado');
  assert.ok(!M.pendingPayments(h.state, '2026-12-11')
    .some(p => p.id === 'coche' && p.period === '2026-12'));
  inv(h.state);

  // Doble toque / segundo pago del mismo periodo: dispatch restaura la
  // foto previa al lanzar la mutación; ni un céntimo duplicado.
  assert.throws(pagar, /ya está apuntado en ese mes/);
  assert.equal(bank(h.state), -32735);
  assert.equal(h.state.movements.length, 1);
  inv(h.state);

  h.dispatch({ msg: 'Pago desapuntado.',
    mutate: () => M.unpayRecurring(h.state, 'coche', '2026-12') });
  assert.equal(bank(h.state), 0);
  assert.equal(h.state.movements.length, 0);
  assert.deepEqual(h.state.recurring[0].paidPeriods, {});
  inv(h.state);
  M.unpayRecurring(h.state, 'coche', '2026-12'); // desapuntar de nuevo: no-op
  assert.equal(M.totalBalance(h.state), 0);
  pagar(); // y se puede volver a apuntar, una sola vez
  assert.equal(bank(h.state), -32735);
  assert.equal(h.state.movements.length, 1);
  inv(h.state);
});

test('import/export: la copia conserva totales e invariantes y exportar no muta el origen', () => {
  const st = M.emptyState();
  M.adjustAccount(st, 'banco', 111515, '2026-12-01');
  st.recurring.push({ id: 'coche', name: 'Coche', amountCents: 32735, day: 5,
    accountId: 'banco', category: 'Transporte', kind: 'gasto', everyMonths: 1,
    createdAt: '2026-11-01', paidPeriods: {} });
  M.payRecurring(st, 'coche', '2026-12');
  M.upsertBote(st, { date: '2026-12-10', amountCents: 4520, status: 'cobrado' });
  M.upsertBote(st, { date: '2026-12-08', amountCents: 3000, status: 'pendiente' });
  st.shifts.push({ id: 'vac', date: '2026-12-20', type: 'vacaciones',
    start: null, end: null, note: '', auto: false });
  st.scheduled.push({ id: 'taller', name: 'Taller', amountCents: 12113,
    date: '2026-12-31', accountId: 'banco', category: 'Transporte', kind: 'gasto',
    paidMovementId: null });
  inv(st);
  const before = JSON.stringify(st);
  const restored = M.importBackup(M.exportBackup(st));
  assert.equal(JSON.stringify(st), before); // exportar no toca el origen
  assert.equal(M.totalBalance(restored), M.totalBalance(st));
  assert.equal(cash(restored), cash(st));
  assert.equal(bank(restored), bank(st));
  assert.equal(restored.movements.length, st.movements.length);
  assert.equal(M.boteInRange(restored, '2026-12-01', '2026-12-31').totalCents, 4520);
  assert.ok(restored.recurring.find(r => r.id === 'coche').paidPeriods['2026-12']);
  assert.equal(restored.shifts.find(s => s.date === '2026-12-20').type, 'vacaciones');
  inv(restored);
  // Segunda vuelta idempotente en totales (copia de la copia).
  const again = M.importBackup(M.exportBackup(restored));
  assert.equal(M.totalBalance(again), M.totalBalance(st));
  inv(again);
});

test('import dañado: lanza y el estado en uso queda intacto (patrón del llamante)', () => {
  const st = M.emptyState();
  M.upsertBote(st, { date: '2026-12-10', amountCents: 4520, status: 'cobrado' });
  let current = st;
  const snapshot = JSON.stringify(st);
  for (const bad of ['{roto', '{"movements":{}}', '{"foo":1}',
      JSON.stringify({ app: 'Áine', version: 99, data: { movements: [] } })]) {
    assert.throws(() => { current = M.importBackup(bad); });
    assert.equal(current, st); // solo se reasigna si importBackup no lanza
    assert.equal(JSON.stringify(current), snapshot);
    assert.equal(M.totalBalance(current), 4520);
  }
  inv(current);
});

// ---------- Conflictos de sync: casos no cubiertos en sync.test.mjs ----------
// (allí ya están upload/download/none básicos, conflicto en ambos sentidos
// con base común, dirty sin base con local más nuevo y nube futura sucia.)

test('decideSync: empates, sin dirty y base común al día', () => {
  const both = { localHasData: true, cloudHasData: true, now: 100000 };
  // Nube movida desde la base con cambios sucios: conflicto (v12 1.2,
  // un solo 'conflict'; el empate con el reloj local ya no importa).
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 2000,
    lastSyncedAt: 1000, dirty: true }), 'conflict');
  // Nube movida sin dirty: baja lo nuevo, no «nada que mover» como
  // decía la regla vieja al empatar marcas locales.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 2000,
    lastSyncedAt: 1000 }), 'download');
  // Sin dirty no hay nada que subir aunque el reloj local diga otra
  // cosa (v12 1.2): dirty es la verdad de «cambios sin subir».
  assert.equal(decideSync({ ...both, localUpdatedAt: 3000, cloudUpdatedAt: 2000,
    lastSyncedAt: 2000 }), 'none');
  // Dirty pero la nube no se ha movido desde la base: sube sin conflicto.
  assert.equal(decideSync({ ...both, localUpdatedAt: 3000, cloudUpdatedAt: 2000,
    lastSyncedAt: 2000, dirty: true }), 'upload');
  // Dirty sin base y sin marcas (ambos a 0): decide la persona.
  assert.equal(decideSync({ ...both, localUpdatedAt: 0, cloudUpdatedAt: 0,
    lastSyncedAt: 0, dirty: true }), 'needs-decision');
  // Sin datos locales manda la nube aunque haya dirty/futuro; y al revés.
  assert.equal(decideSync({ localHasData: false, cloudHasData: true,
    cloudUpdatedAt: 999999999, dirty: true, now: 100000 }), 'download');
  assert.equal(decideSync({ localHasData: true, cloudHasData: false,
    localUpdatedAt: 0, dirty: false, now: 100000 }), 'upload');
});

test('decideSync: la marca del servidor manda, sin umbral de reloj (v12 1.2)', () => {
  const now = 100000, both = { localHasData: true, cloudHasData: true, now };
  // Antes había un umbral de +5 min para «reloj adelantado» que hacía
  // ganar lo local. Ya no: la marca es del servidor, siempre fiable.
  assert.equal(decideSync({ ...both,
    cloudUpdatedAt: now + 300000, lastSyncedAt: 500, dirty: true }), 'conflict');
  assert.equal(decideSync({ ...both,
    cloudUpdatedAt: now + 300001, lastSyncedAt: 500, dirty: true }), 'conflict');
  // Nube futura SIN cambios locales: baja normal si hay base común…
  assert.equal(decideSync({ ...both, localUpdatedAt: 90000,
    cloudUpdatedAt: now + 86400000, lastSyncedAt: 90000 }), 'download');
  // …y decisión de la persona si no hay base (primera entrada).
  assert.equal(decideSync({ ...both, localUpdatedAt: 90000,
    cloudUpdatedAt: now + 86400000, lastSyncedAt: 0 }), 'needs-decision');
  // Reloj local adelantado con base al día: sube, no bloquea.
  assert.equal(decideSync({ ...both, localUpdatedAt: now + 86400000,
    cloudUpdatedAt: 2000, lastSyncedAt: 2000, dirty: true }), 'upload');
});

// ---------- Errores de red de sync (fetchFn simulado) ----------

const memStorage = () => {
  const m = new Map();
  return { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v),
    del: k => m.delete(k), m };
};
const jsonRes = (body, status = 200) => ({
  ok: status < 400, status, text: async () => JSON.stringify(body),
});
const textRes = (text, status) => ({ ok: status < 400, status, text: async () => text });
// Cliente ya con sesión; `data` atiende todo lo que no es login/refresh.
async function signedIn(data, { now = () => 1000 } = {}) {
  const storage = memStorage();
  const calls = [];
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } });
    return data(url, opts);
  };
  const c = createSyncClient({ fetchFn, storage, now });
  await c.signIn('a@b.es', 'secreta');
  calls.length = 0;
  return { c, storage, calls };
}
const sessionKept = (c, storage, token = 'tok') => {
  assert.equal(c.session?.access_token, token);
  assert.equal(JSON.parse(storage.get(SESSION_KEY)).access_token, token);
};

test('sync offline: fetch rechaza y la sesión no se borra ni en cliente ni en disco', async () => {
  const { c, storage } = await signedIn(async () => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(() => c.fetchCloud(),
    e => e instanceof TypeError && /Failed to fetch/.test(e.message) && e.status === undefined);
  sessionKept(c, storage);
  await assert.rejects(() => c.pushCloud({ onboarded: true }, 2000), /Failed to fetch/);
  sessionKept(c, storage);
});

test('sync 500 no-JSON: Error 500 con status y code vacío, sin reintento ni perder sesión', async () => {
  const { c, storage, calls } = await signedIn(async () =>
    textRes('<html>Bad Gateway</html>', 500));
  await assert.rejects(() => c.pushCloud({ onboarded: true }, 2000),
    e => e.message === 'Error 500' && e.status === 500 && e.code === '' && e.hint === '');
  assert.equal(calls.length, 1); // un 500 no se reintenta (solo el 401 refresca)
  sessionKept(c, storage);
});

test('sync 401 con refresh rechazado (400): sesión caducada y se limpia', async () => {
  const { c, storage } = await signedIn(async url =>
    url.includes('grant_type=refresh_token')
      ? jsonRes({ error: 'invalid_grant', error_description: 'Refresh token revoked' }, 400)
      : jsonRes({ message: 'JWT expired' }, 401));
  await assert.rejects(() => c.fetchCloud(),
    e => e.status === 400 && /Refresh token revoked/.test(e.message));
  assert.equal(c.session, null);
  assert.equal(storage.get(SESSION_KEY), null);
});

test('sync 401 con refresh que falla por red o 500: la sesión se conserva', async () => {
  for (const refreshFail of [
    async () => { throw new TypeError('Failed to fetch'); },
    async () => textRes('oops', 500),
  ]) {
    const { c, storage } = await signedIn(async url =>
      url.includes('grant_type=refresh_token')
        ? refreshFail()
        : jsonRes({ message: 'JWT expired' }, 401));
    await assert.rejects(() => c.fetchCloud());
    sessionKept(c, storage); // un fallo transitorio no desloguea
  }
});

test('sync 401 tras refrescar bien y otro 401: un solo reintento y sesión nueva intacta', async () => {
  let dataCalls = 0, refreshCalls = 0;
  const { c, storage } = await signedIn(async url => {
    if (url.includes('grant_type=refresh_token')) {
      refreshCalls++;
      return jsonRes({ access_token: 'tok2', refresh_token: 'ref2', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } });
    }
    dataCalls++;
    return jsonRes({ message: 'JWT expired' }, 401);
  });
  await assert.rejects(() => c.fetchCloud(), e => e.status === 401);
  assert.equal(dataCalls, 2); // original + un reintento, nunca en bucle
  assert.equal(refreshCalls, 1);
  sessionKept(c, storage, 'tok2');
});

test('sync timeout/abort simulado: se pasa AbortSignal y el rechazo no borra la sesión', async () => {
  // El timeout real es de 20 s (AbortSignal.timeout en sync.js): aquí el
  // fetchFn simulado comprueba la señal y rechaza como haría el navegador
  // al vencer, sin esperar de verdad.
  let seenSignal = null;
  const { c, storage } = await signedIn(async (url, opts) => {
    seenSignal = opts.signal;
    throw new DOMException('The operation timed out.', 'TimeoutError');
  });
  await assert.rejects(() => c.fetchCloud(), e => e.name === 'TimeoutError');
  assert.ok(seenSignal instanceof AbortSignal);
  sessionKept(c, storage);
});

test('sync sin sesión: fetchCloud/pushCloud/deleteCloud/updatePassword no llaman a la red', async () => {
  let calls = 0;
  const c = createSyncClient({ storage: memStorage(),
    fetchFn: async () => { calls++; return jsonRes({}); } });
  await assert.rejects(() => c.fetchCloud(), /Sin sesión\./);
  await assert.rejects(() => c.pushCloud({ onboarded: true }), /Sin sesión\./);
  await assert.rejects(() => c.deleteCloud(), /Sin sesión\./);
  await assert.rejects(() => c.updatePassword('nueva-secreta'), /Sin sesión\./);
  assert.equal(calls, 0);
  assert.equal(c.session, null);
});

test('sync login fallido (offline o 500 no-JSON): no se crea sesión', async () => {
  for (const fetchFn of [
    async () => { throw new TypeError('Failed to fetch'); },
    async () => textRes('<html>error</html>', 500),
  ]) {
    const storage = memStorage();
    const c = createSyncClient({ fetchFn, storage });
    await assert.rejects(() => c.signIn('a@b.es', 'secreta'));
    assert.equal(c.session, null);
    assert.equal(storage.get(SESSION_KEY), null);
  }
});

// ---------- Accesibilidad básica (fuentes reales, sin navegador) ----------

test('a11y estructura: idioma, announcer, toast en vivo y tabbar con nombre', () => {
  assert.match(html, /<html lang="es"/);
  assert.match(html, /<div id="announcer" class="sr-only" role="status"><\/div>/);
  assert.match(html, /<div id="toast-root" aria-live="polite"><\/div>/);
  assert.match(html, /<nav id="tabbar" aria-label="Pestañas"><\/nav>/);
  assert.match(html, /<main id="app"><\/main>/);
  // La barra pintada por gestures.js: nombre propio, cada pestaña con
  // aria-label, la activa con aria-current="page" (nunca la de añadir,
  // que abre diálogo) y sin roles tab/tabpanel a medias.
  assert.match(app, /setAttribute\('aria-label', 'Pestañas de Áine'\)/);
  assert.match(app, /data-tab=\"\$\{esc\(t\.id\)\}\"[^>]*aria-label=\"\$\{esc\(t\.label\)\}\"/); // v196 esc()
  assert.match(app, /t\.id !== 'anadir' \? ' aria-current="page"'/);
  assert.match(app, /aria-haspopup="dialog"/);
  assert.doesNotMatch(app, /role="tab(list|panel)?"/);
  // Hojas como diálogo modal etiquetado y su botón de cerrar con nombre.
  assert.match(app, /role="dialog" aria-modal="true" aria-label=/);
  assert.match(app, /class="sheet-close" data-sheet-close aria-label="Cerrar"/);
});

test('a11y nombres: botones solo-icono con aria-label e inputs con label o aria-label', () => {
  // Todo botón de las clases solo-icono lleva aria-label en su etiqueta.
  const iconOnly = [...app.matchAll(/<button\b[^>]*>/g)]
    .map(m => m[0])
    .filter(tag => /class="[^"]*\b(icon-btn|chip-del|nav-btn|sheet-close|sign-btn)\b/.test(tag));
  assert.ok(iconOnly.length >= 8, `botones solo-icono encontrados: ${iconOnly.length}`);
  for (const tag of iconOnly) assert.match(tag, /aria-label="[^"]+"/, tag);
  // Interruptores: role=switch con estado y nombre.
  for (const m of app.matchAll(/<button\b[^>]*role="switch"[^>]*>/g)) {
    assert.match(m[0], /aria-checked=/, m[0]);
    assert.match(m[0], /aria-label="[^"]+"/, m[0]);
  }
  // field()/signField() generan <label for="id"> desde el id del control;
  // el resto de inputs/selects o van dentro de field(...) o traen
  // aria-label o un <label for> explícito en las fuentes.
  assert.match(app, /<label\$\{id \? ` for=\"\$\{esc\(id\)\}\"` : ''\}>/); // v196 esc()
  const controls = [...app.matchAll(/<(input|select|textarea)\b[^>]*>/g)];
  assert.ok(controls.length >= 40, `controles encontrados: ${controls.length}`);
  for (const m of controls) {
    const tag = m[0];
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    const before = app.slice(Math.max(0, m.index - 220), m.index);
    const labelled = /aria-label="[^"]+"/.test(tag)
      || (id && app.includes(`<label for="${id}">`))
      || /\b(field|signField|moneyField)\(/.test(before);
    assert.ok(labelled, `control sin etiqueta: ${tag}`);
  }
  // Buscador y nueva categoría, fuera de field(), se nombran solos.
  assert.match(app, /id="q" type="search" aria-label="Buscar en Áine"/);
  assert.match(app, /id="new-category"[^>]*aria-label="Nueva categoría de/);
});

// Contraste WCAG calculado desde las variables reales de styles.css,
// aplicando la cascada en orden (las redefiniciones posteriores mandan) y
// sin los bloques @media (prefers-contrast es un refuerzo, no la base).
// Pares excluidos a propósito, no forzados: bordes/hairlines, gráfica y
// puntos pastel son decorativos o no textuales; --amber-bg es rgba
// translúcido (su compuesto depende del fondo), así que el ámbar se mide
// sobre --bg/--surface, que es donde se lee como texto.
function themeVars() {
  const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let plain = '', i = 0;
  while (i < css.length) {
    const at = cssNoComments.slice(i).match(/@(media|supports)\b/);
    if (!at) { plain += cssNoComments.slice(i); break; }
    const start = i + at.index;
    plain += cssNoComments.slice(i, start);
    let j = cssNoComments.indexOf('{', start), depth = 0;
    for (; j < cssNoComments.length; j++) {
      if (cssNoComments[j] === '{') depth++;
      else if (cssNoComments[j] === '}' && --depth === 0) { j++; break; }
    }
    i = j;
  }
  const collect = selector => {
    const vars = {};
    const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}', 'g');
    for (const m of plain.matchAll(re))
      for (const decl of m[1].split(';')) {
        const [k, v] = decl.split(':').map(s => s?.trim());
        if (k?.startsWith('--')) vars[k] = v;
      }
    return vars;
  };
  const dark = collect(':root');
  return { dark, light: { ...dark, ...collect('html[data-theme="light"]') } };
}
const luminance = hex => {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('a11y contraste: pares de texto clave >= 4.5:1 en oscuro y claro (variables reales)', () => {
  const themes = themeVars();
  // Las variables se leen de styles.css, no se inventan: temas distintos.
  assert.notEqual(themes.dark['--bg'], themes.light['--bg']);
  assert.notEqual(themes.dark['--text'], themes.light['--text']);
  const pairs = [
    ['--text', '--bg'], ['--text', '--surface'],
    ['--muted', '--bg'], ['--muted', '--surface'], ['--muted', '--surface2'],
    ['--danger', '--surface'], ['--danger', '--danger-bg'],
    ['--ok', '--surface'], ['--ok', '--ok-bg'],
    ['--amber', '--bg'], ['--amber', '--surface'],
    ['--accent', '--bg'], ['--on-accent', '--accent'],
    // Chips y pasteles del calendario (texto sobre su fondo, Fase 4).
    ['--p-trab-t', '--p-trab'], ['--p-libre-t', '--p-libre'],
    ['--p-vac-t', '--p-vac'], ['--p-baja-t', '--p-baja'],
    ['--p-fest-t', '--p-fest'], ['--p-prev-t', '--p-prev'],
  ];
  for (const [theme, vars] of Object.entries(themes))
    for (const [fg, bg] of pairs) {
      assert.match(vars[fg] ?? '', /^#[0-9a-f]{6}$/i, `${theme} ${fg} no es hex: ${vars[fg]}`);
      assert.match(vars[bg] ?? '', /^#[0-9a-f]{6}$/i, `${theme} ${bg} no es hex: ${vars[bg]}`);
      const ratio = contrast(vars[fg], vars[bg]);
      assert.ok(ratio >= 4.5,
        `${theme} ${fg} (${vars[fg]}) sobre ${bg} (${vars[bg]}): ${ratio.toFixed(2)}:1 < 4.5:1`);
    }
});
