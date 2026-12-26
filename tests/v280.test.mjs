// v280 · tanda finita de auditoría fresca: datos, gestos e interfaz.
// Test en rojo primero por grupo; sin cambiar cifras/formato/sync/SQL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import * as I from '../import-csv.js';
import { createActions } from '../actions.js';
import { createSyncUI } from '../sync-ui.js';
import { scrollAfterRestore } from '../render-restore.js';
import { createViewHoy } from '../view-hoy.js';

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const seed = () => { const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
  return st; };

// ---------- DATOS ----------
test('v280 datos · Cerrar el día no cobra en silencio un bote pendiente conocido', () => {
  const st = seed();
  M.upsertBote(st, { date: '2026-12-20', amountCents: 5000, status: 'pendiente', method: 'efectivo' });
  const cashBefore = M.accountBalance(st, M.cashAccount(st), '2026-12-26');
  M.closeDay(st, { date: '2026-12-20', worked: true, start: '09:00', end: '17:00',
    boteCents: 5000, method: 'efectivo' });
  const b = st.bote.find(x => x.date === '2026-12-20');
  assert.equal(b.status, 'pendiente', 'sigue pendiente: cobrar exige el control explícito de Bote');
  assert.equal(b.amountCents, 5000);
  assert.ok(!b.movementId && !(b.movementIds || []).length, 'sin patas en cuentas');
  assert.equal(M.accountBalance(st, M.cashAccount(st), '2026-12-26'), cashBefore, 'saldo intacto');
  assert.match(src('sheets-dia.js'), /seguirá pendiente|seguira pendiente/i,
    'la hoja avisa de que seguirá pendiente');
});

test('v280 datos · CSV: previsión por cuenta afectada, no todo a Banco', () => {
  const st = seed();
  const items = [
    { include: true, kind: 'ingreso', amountCents: 10000, date: '2026-12-20', accountId: 'efectivo', status: 'new', note: 'Efectivo' },
    { include: true, kind: 'gasto', amountCents: 3000, date: '2026-12-21', accountId: 'banco', status: 'new', note: 'Banco' },
    { include: true, kind: 'ingreso', amountCents: 2000, date: '2027-01-10', accountId: 'efectivo', status: 'new', note: 'Futuro' },
  ];
  const sum = I.summarize(items, st.accounts.find(a => a.id === 'banco'), '2026-12-26', st.accounts);
  const by = Object.fromEntries((sum.byAccount || []).map(x => [x.accountId, x]));
  assert.equal(by.efectivo?.net, 12000);
  assert.equal(by.efectivo?.futureNet, 2000, 'lo futuro no mueve el saldo de hoy de su cuenta');
  assert.equal(by.banco?.net, -3000, 'Banco solo carga lo suyo');
  assert.match(src('sheets-misc.js'), /byAccount/, 'el pie pinta una previsión por cuenta');
});

test('v280 datos · applyImport valida antes de mutar y no deja huérfanos', () => {
  const badItems = [
    { accountId: 'no-existe' }, { date: '2026-02-31' }, { kind: 'otro' },
    { amountCents: 0 }, { amountCents: -5 }, { amountCents: 10.5 },
  ];
  for (const patch of badItems) {
    const st = seed(); const before = JSON.stringify(st);
    const item = { include: true, kind: 'gasto', amountCents: 1000, date: '2026-12-20',
      accountId: 'banco', category: 'Otros', note: 'X', status: 'new', ...patch };
    assert.throws(() => I.applyImport(st, [item], 'banco'), /revisa|no válida|no existe|cuenta/i,
      JSON.stringify(patch));
    assert.equal(JSON.stringify(st), before, `sin mutar: ${JSON.stringify(patch)}`);
  }
  // Duplicado aparecido tras la revisión (status new): no entra dos veces.
  const st = seed();
  st.movements.push({ id: 'm1', date: '2026-12-20', kind: 'gasto', amountCents: 1000,
    accountId: 'banco', category: 'Otros', note: 'Mercadona', origin: 'manual', link: null });
  assert.throws(() => I.applyImport(st, [{ include: true, kind: 'gasto', amountCents: 1000,
    date: '2026-12-20', accountId: 'banco', category: 'Otros', note: 'Mercadona', status: 'new' }], 'banco'),
    /ya está|duplicad|revisa/i);
  assert.equal(st.movements.length, 1);
  // Pero marcar a mano un dup/near sigue siendo decisión de la persona.
  const ok = I.applyImport(st, [{ include: true, kind: 'gasto', amountCents: 1000,
    date: '2026-12-20', accountId: 'banco', category: 'Otros', note: 'Mercadona', status: 'dup' }], 'banco');
  assert.equal(ok.added, 1);
});

test('v280 datos · sync pending no dice Sincronizado y none con hash distinto no marca ok', () => {
  const ui = createSyncUI({ getState: seed, setState() {}, save: () => true,
    ensureStateShape: s => s, saveAutoBackup: async () => {},
    isCorruptDecisionPending: () => false, getTab: () => 'ajustes',
    render() {}, toast() {}, field: (l, i) => i, openSheet() {}, closeSheet() {},
    clearUndo() {}, setSkipTypedOnce() {} });
  ui.syncClient.setMeta({ lastSyncOkAt: Date.parse('2026-12-26T10:00:00'), dirty: false });
  ui.setSyncStatus('pending');
  assert.doesNotMatch(ui.syncStatusText(), /^Sincronizado/);
  assert.match(ui.syncStatusText(), /pendiente/i);
  const s = src('sync-ui.js');
  assert.match(s, /sameAsCloud/, 'la rama none compara hash local/nube');
  assert.match(s, /decision === 'none' && sameAsCloud|sameAsCloud[\s\S]{0,200}Ya estaba todo sincronizado/,
    '«Ya estaba todo sincronizado» solo si el hash casa');
});

test('v280 datos · acción por id obsoleto no abre «nuevo»: toast «Eso ya no está»', () => {
  const st = seed(); const toasts = []; let opened = 0;
  const ctx = new Proxy({}, { get: (_, k) => ({
    getState: () => st, today: () => '2026-12-26', nav: {}, prefs: {},
    toast: m => toasts.push(m),
    openMovementSheet: () => opened++, openRecurringSheet: () => opened++,
    openScheduledSheet: () => opened++, openHoraAdjust: () => opened++,
    openAdjustSheet: () => opened++,
  })[k] || (() => {}) });
  const { actions } = createActions(ctx);
  const el = dataset => ({ dataset });
  actions.movement(el({ id: 'fantasma' }));
  actions['edit-payment'](el({ type: 'recurring', id: 'fantasma' }));
  actions['edit-payment'](el({ type: 'scheduled', id: 'fantasma' }));
  actions['hora-edit'](el({ id: 'fantasma' }));
  actions.adjust(el({ id: 'fantasma' }));
  assert.equal(opened, 0, 'ninguna hoja «nuevo»');
  assert.equal(toasts.filter(m => /Eso ya no está/.test(m)).length, 5, toasts.join(' | '));
});

test('v280 datos · ajuste de bolsa futuro no suma hoy y semana no cuenta trabajado futuro', () => {
  const st = seed();
  st.hora.push({ id: 'h1', date: '2027-01-05', minutes: 120, note: 'Futuro' });
  st.hora.push({ id: 'h2', date: '2026-12-20', minutes: 30, note: 'Pasado' });
  assert.equal(M.hoursBankMinutes(st, '2026-12-26'), 30);
  st.shifts.push(
    { id: 's1', date: '2026-12-22', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 's2', date: '2026-12-27', type: 'trabajado', start: '09:00', end: '17:00' });
  const week = M.calendarWeek(st, '2026-12-26', { today: '2026-12-26' });
  assert.equal(week.workedMinutes, 480, 'el domingo futuro no es trabajado aún');
});

// ---------- GESTOS ----------
test('v280 gestos · borde volver: pan-y, un solo puntero y click suprimido', () => {
  const g = src('gestures.js'), app = src('app.js'), css = src('ios.css') + src('styles.css');
  assert.match(css, /#app\{[^}]*touch-action:pan-y/, 'el borde recibe el gesto horizontal');
  assert.match(g, /edgePointerId/, 'un solo puntero manda en el borde');
  assert.match(app, /isClickSuppressed\(\) && target\.closest\('\[data-action\]'\)/,
    'el click tras el gesto de borde no dispara la acción de debajo');
});

test('v280 gestos · render sin push limpia clon .push-out y nav-animating', () => {
  const app = src('app.js'), g = src('gestures.js');
  assert.match(g, /clearPushGhost/, 'helper de limpieza del fantasma');
  assert.match(app, /if \(!\(pushAnim && outgoing\)\) clearPushGhost\(\)|else clearPushGhost\(\)/,
    'render sin push no deja fantasma al cambiar de pestaña a mitad');
});

test('v280 gestos · re-agarrar calendario/filas pinta la posición visual', () => {
  const g = src('gestures.js');
  assert.match(g, /paint\(baseX\);[\s\S]{0,120}track\.style\.transition = 'none'/,
    'calendario: visual pintada antes de quitar la transición');
  assert.match(g, /content\.style\.transform = `translate3d\(\$\{baseDx\}px,0,0\)`/,
    'filas: visual pintada al re-agarrar');
});

test('v280 gestos · barra ignora pointerup ajeno sin pintar', () => {
  const g = src('gestures.js');
  const finish = g.slice(g.indexOf('const finish = e =>'));
  assert.ok(finish.indexOf('e.pointerId !== pointerId') < finish.indexOf('paintDrag()'),
    'la comprobación de puntero va antes de pintar/mover');
  assert.match(g, /if \(barState\.dragging\) return;/, 'segundo dedo no re-agarra la barra');
});

test('v280 gestos · fold-animating no queda atascada al interrumpir', () => {
  const u = src('util.js');
  assert.doesNotMatch(u, /gen === foldGen/, 'el contador no depende de una generación global');
  assert.match(u, /setTimeout\(done, dur \+ \d+\)/, 'red de seguridad si finished no llega');
});

// ---------- INTERFAZ / TEXTOS ----------
test('v280 interfaz · Hoy: Puedes gastar con horizonte «hasta el X» discreto', () => {
  const st = seed();
  const html = createViewHoy({
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    header: t => `<h1>${t}</h1>`, holidayName: () => null, today: () => '2026-12-26',
    fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
    prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {}, setFinMonth: () => {},
    openBoteSheet: () => {}, openDaySheet: () => {}, syncClient: { session: null },
    swipeRow: i => i, syncAlertState: () => ({}), save: () => true, toast: () => {},
  }).renderHoy();
  assert.match(html, /home-spend-horizon[^>]*>hasta el \d+ (ene|dic)/i);
});

test('v280 interfaz · «Media por día con bote» donde divide por días con bote', () => {
  for (const f of ['view-hoy.js', 'view-calendario.js', 'view-finanzas.js'])
    assert.doesNotMatch(src(f), /media por día trabajado/i, f);
  assert.match(src('view-hoy.js'), /Media por día con bote/);
});

test('v280 interfaz · enlaces Ajustes aterrizan: mes en curso y plegable abierto', () => {
  const ajustes = src('view-ajustes.js'), actions = src('actions.js');
  assert.match(ajustes, /data-fin-current/, 'los enlaces piden mes en curso');
  assert.match(actions, /fin-current|finCurrent/, 'goto fija el mes en curso');
  // scrollAfterRestore abre el details destino y sus ancestros.
  const opened = [];
  const parent = { tagName: 'DETAILS', open: false, parentElement: null };
  const target = { tagName: 'DETAILS', open: false, parentElement: parent,
    scrollIntoView() { opened.push(this.open, parent.open); } };
  scrollAfterRestore({ window: { scrollTo() {} },
    document: { getElementById: () => target },
    snapshot: { scrollY: 0 }, sameTab: false,
    pendingScroll: 'fin-gestionar-categorias', reducedMotion: () => true });
  assert.deepEqual(opened, [true, true]);
  assert.match(src('view-finanzas.js'), /id="fin-gestionar-categorias"/);
});

test('v280 interfaz · Añadir: Turno fuera del grupo Dinero', () => {
  const s = src('sheets-misc.js');
  const dinero = s.slice(s.indexOf('>Dinero<'), s.indexOf('>Trabajo<'));
  assert.doesNotMatch(dinero, /'shift'/, 'Turno no va en Dinero');
  const trabajo = s.slice(s.indexOf('>Trabajo<'));
  assert.match(trabajo.slice(0, 600), /'shift'/, 'Turno va en Trabajo');
});

test('v280 interfaz · mensajes: categoría vacía, copiar semana vacía, vacaciones 0', () => {
  const a = src('actions.js');
  assert.match(a, /Pon un nombre a la categoría/);
  assert.match(a, /esta semana no tiene turnos|semana no tiene turnos marcados/);
  assert.match(a, /ya son vacaciones|nada nuevo que marcar/);
});

test('v280 interfaz · hoja de conflicto sync etiquetada, no «Menú»', () => {
  const s = src('sync-ui.js');
  assert.doesNotMatch(s, /<div class="sync-choice" aria-labelledby="sync-choice-title">\s*<h2 id="sync-choice-title">/,
    'el h2 va primero para que la hoja lo tome como título/etiqueta');
  assert.match(s, /openSheet\(`<h2>\$\{sheetTitle\}<\/h2>/);
});

test('v280 interfaz · docs: README ruta de capturas y PRUEBAS ítems v278 en su sección', () => {
  assert.match(src('README.md'), /node tests\/e2e\/capturas-version\.mjs/);
  const p = src('PRUEBAS-MANUALES.md');
  const tail = p.slice(p.indexOf('no certifican conformidad'));
  assert.doesNotMatch(tail, /CSV bote|CSV del banco/, 'nada colgando tras el cierre');
  assert.match(p, /## Copias[\s\S]*CSV del banco/);
});
