import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (sync-datos),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp1, { test as __imp9 } from 'node:test';
import __imp2 from 'node:assert/strict';
import { readFileSync as __imp3, existsSync as __imp29, statSync as __imp34 } from 'node:fs';
import * as __imp4 from '../model.js';
import { createSyncClient as __imp5, hasData as __imp6, decideSync as __imp15, passwordProblem as __imp16, syncRetryDelay as __imp17, syncErrorInfo as __imp18, stateHash as __imp36 } from '../sync.js';
import { createStore as __imp7 } from '../store.js';
import { createDispatch as __imp8 } from '../dispatch.js';
import { app as __imp10, boot as __imp11, css as __imp12, projectFileExists as __imp13, readProject as __imp14, sw as __imp28 } from './sources.mjs';
import { createSyncUI as __imp19 } from '../sync-ui.js';
import { encryptState as __imp20, decryptState as __imp21, isEncryptedData as __imp22, generateRecoveryCode as __imp23, PBKDF2_ITERATIONS as __imp24, unlockState as __imp30, createE2ESession as __imp31, encryptWithSession as __imp32 } from '../crypto.js';
import { createErrorLog as __imp25, gesturesEnabled as __imp26, setGesturesEnabled as __imp27 } from '../diagnostics.js';
import { buildSeed as __imp33 } from './seed.mjs';
import __imp35 from 'node:vm';
import { compactTitleProgress as __imp37 } from '../render-restore.js';

// ── Origen: tests/auditoria-v54.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/auditoria-v54.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp4;
const createSyncClient = __imp5;
const hasData = __imp6;
const createStore = __imp7;
const createDispatch = __imp8;
// Auditoría v54: regresiones de los fallos reales cazados revisando
// interfaz, animaciones, código, datos y sync sin añadir ruido.

const fakeStorage = () => {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
};
const memStorage = () => {
  const m = new Map();
  return { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v), del: k => m.delete(k) };
};
const jsonRes = (body, status = 200) => ({
  ok: status < 400, status, text: async () => JSON.stringify(body),
});

test('v54 sync: la app vacía no «tiene datos» por los sobres vacíos', () => {
  assert.equal(hasData(M.emptyState()), false);
  assert.equal(hasData(M.normalizeState(M.emptyState())), false);
  const st = M.emptyState();
  st.settings.budgets.gasto.Comida = 10000;
  assert.equal(hasData(st), true);
});

test('v54 datos: schemaVersion futuro dentro de data no se enmascara', () => {
  const wrapped = JSON.stringify({ app: 'Áine', version: M.SCHEMA_VERSION,
    schemaVersion: M.SCHEMA_VERSION,
    data: { ...M.emptyState(), schemaVersion: M.SCHEMA_VERSION + 1,
      movements: [{ id: 'x' }] } });
  assert.throws(() => M.importBackup(wrapped), /versión más nueva/);
  const future = { ...M.emptyState(), version: 99 };
  assert.equal(M.normalizeState(future), future); // tal cual, sin degradar
});

test('v54 store: parseable pero dañado bloquea save y respalda el texto', () => {
  for (const raw of ['12345', '[{"id":1}]',
      JSON.stringify({ movements: 'corrupto', bote: [{ date: '2026-12-01', amountCents: 5000 }] }),
      JSON.stringify({ settings: 'roto' })]) {
    globalThis.localStorage = fakeStorage();
    localStorage.setItem('aine-data-v1', raw);
    const store = createStore({ onLocalChange: () => {}, notify: () => {},
      getTab: () => 'hoy', getCalView: () => 'mes' });
    assert.equal(store.corrupt.decisionPending, true, raw);
    assert.equal(localStorage.getItem(store.corrupt.backupKey), raw);
    assert.equal(store.save(), false);
    assert.equal(localStorage.getItem('aine-data-v1'), raw); // intacto
  }
  // Estado sano: ni decisión ni bloqueo.
  globalThis.localStorage = fakeStorage();
  localStorage.setItem('aine-data-v1', JSON.stringify(M.emptyState()));
  const ok = createStore({ onLocalChange: () => {}, notify: () => {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  assert.equal(ok.corrupt.decisionPending, false);
  assert.equal(ok.save(), true);
});

test('v54 store: copia automática rota a dos huecos sin perder la anterior', async () => {
  globalThis.localStorage = fakeStorage();
  const store = createStore({ onLocalChange: () => {}, notify: () => {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.saveAutoBackup('primera');
  await store.saveAutoBackup('segunda');
  assert.equal(localStorage.getItem('aine-auto-backup'), 'segunda');
  assert.equal(localStorage.getItem('aine-auto-backup-prev'), 'primera');
  await store.saveAutoBackup('segunda'); // misma: no rota ni destruye
  assert.equal(localStorage.getItem('aine-auto-backup-prev'), 'primera');
});

test('v54 sync: push condicionado no pisa una subida ajena entre lectura y escritura', async () => {
  const storage = memStorage();
  storage.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3,
    user: { id: 'u1', email: 'a@b.es' } }));
  const calls = [];
  const fetchFn = async (url, opts = {}) => {
    calls.push([url, opts.method || 'GET']);
    if ((opts.method || 'GET') === 'PATCH') return jsonRes([]); // ya no casa updated_at
    return jsonRes([{ data: { onboarded: true }, updated_at: '2026-12-11T00:00:00.000Z' }]);
  };
  const c = createSyncClient({ fetchFn, storage });
  const cloud = await c.fetchCloud();
  assert.equal(cloud.updatedAtRaw, '2026-12-11T00:00:00.000Z');
  await assert.rejects(() => c.pushCloud({ onboarded: true }, 2000, cloud.updatedAtRaw),
    e => e.code === 'AINE_SYNC_RACE');
  assert.match(calls[1][0], /updated_at=eq\.2026-12-11T00%3A00%3A00\.000Z/);
  // Sin fila previa: insertar; si otro aparato creó la fila, 409 -> carrera.
  const c2 = createSyncClient({ storage,
    fetchFn: async () => jsonRes({ code: '23505' }, 409) });
  await assert.rejects(() => c2.pushCloud({ onboarded: true }, 2000, null),
    e => e.code === 'AINE_SYNC_RACE');
});

test('v54 invariantes: bolsa de horas y salario también se comprueban', () => {
  const st = M.emptyState();
  st.hora = [{ id: 'h1', date: 'no-es-fecha', minutes: 999999 },
             { id: 'h1', date: '2026-12-01', minutes: 60 }];
  st.settings.salaryCents = -5;
  const problems = M.assertInvariants(st).join(' | ');
  assert.match(problems, /bolsa/);
  assert.match(problems, /salaryCents/);
  const ok = M.emptyState();
  ok.hora = [{ id: 'h1', date: '2026-12-01', minutes: -60 }];
  ok.settings.salaryCents = 145000;
  assert.deepEqual(M.assertInvariants(ok), []);
});

test('v54 dispatch: persist/renderAfter se respetan también con deshacer', () => {
  const seen = [];
  const { dispatch } = createDispatch({
    withUndo: (msg, fn, opts) => { fn(); seen.push(opts); return true; },
    save: () => true, render: () => {}, toast: () => {}, onAction: () => {},
  });
  dispatch({ msg: 'X.', mutate: () => {}, persist: false, renderAfter: false });
  assert.deepEqual(seen, [{ persist: false, renderAfter: false }]);
});

test('v54 interfaz: vencido legible, foco en text-input, barras sin re-animar', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.overdue-label/); // v298: CSS muerto fuera
  assert.doesNotMatch(css, /\.week-row/); // semana eliminada (Fase 4)
  assert.match(css, /\.text-input:focus-visible/);
  // v224 (Adri: simplifica animaciones): las barras ya no crecen al entrar.
  assert.doesNotMatch(css, /\.page\.enter \.bar/);
  assert.doesNotMatch(css, /^\.bar\{animation:bar-grow/m);
  assert.doesNotMatch(css, /\.state-dot|\.grid3|\.big-section/);
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /HOLIDAYS_2027|naturales'\)\.toString|if \(M\.setBoteIncome\)/);
});

});

// ── Origen: tests/fase1-v9.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/fase1-v9.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const app = __imp10;
const boot = __imp11;
const css = __imp12;
const projectFileExists = __imp13;
const readProject = __imp14;
// Fase 1 v9: fiabilidad, privacidad y documentación.
// Cada test reproduce primero el fallo descrito en la auditoría.

const plano = projectFileExists('app.js');
const syncText = readProject(plano ? 'sync.js' : 'js/sync.js');
const sync = await import(plano ? '../sync.js' : '../js/sync.js');
const model = await import(plano ? '../model.js' : '../js/model.js');
const readme = readProject('README.md');
const supabase = readProject('SUPABASE.md');
const changelog = readProject('CHANGELOG.md');

test('1.1 privacidad coherente en README y app, sin «sin servidor/sin cuentas»', () => {
  assert.doesNotMatch(readme, /Sin servidor, sin cuentas/);
  assert.equal((readme.match(/^## Privacidad/gm) || []).length, 1);
  for (const text of [readme, app]) {
    assert.match(text, /sin cuenta/i);
    assert.match(text, /no sale[n]? (de|del) (este )?(aparato|dispositivo)/i);
    assert.match(text, /sin cifrado de extremo a extremo/i);
    assert.match(text, /administra(dor)? (el|del) proyecto/i);
    assert.match(text, /puede leer/i);
  }
  // Borrar nube no borra la cuenta de acceso; v249 (P1-7): eliminarla
  // se hace en la app con «Borrar mi cuenta», no pidiendo al administrador.
  assert.match(app, /no borra tu cuenta de acceso/i);
  assert.match(app, /Borrar mi cuenta/);
  assert.doesNotMatch(app, /pide a quien administra el proyecto que la borre/i);
  assert.match(readme, /no borra la cuenta de acceso/i);
  assert.doesNotMatch(app, /solo tú los ves|solo tu sesión puede leerlos|Cada persona ve solo lo suyo/);
});

test('1.1/1.2 SUPABASE.md y schema.sql reales: PATCH/POST condicionado, CHECK, RLS y grants', () => {
  assert.ok(projectFileExists('schema.sql'), 'schema.sql en la raíz del paquete plano');
  const schema = readProject('schema.sql');
  for (const text of [schema, supabase]) {
    assert.match(text, /pg_column_size\(data\)/);
    assert.match(text, /5242880|5 \* 1024 \* 1024/);
    assert.match(text, /enable row level security/i);
    assert.match(text, /grant select, insert, update, delete on public\.aine_data to authenticated/i);
    assert.match(text, /auth\.uid\(\) = user_id/);
  }
  assert.doesNotMatch(syncText, /on_conflict|merge-duplicates/);
  assert.match(supabase, /PATCH[\s\S]{0,200}updated_at=eq/);
  assert.match(supabase, /POST[\s\S]{0,200}(sin fila|no había fila|insert)/i);
  assert.doesNotMatch(supabase, /on_conflict|merge-duplicates|upsert sobre la PK/);
  // Endurecimiento y crecimiento documentados.
  assert.match(supabase, /desactivar el alta|Allow new users to sign up|captcha/i);
  assert.match(supabase, /385 ?KB/);
  assert.match(supabase, /1,9 ?MB/);
  assert.match(supabase, /sin cifrado de extremo a extremo/i);
});

test('1.2 hash canónico: mismo estado con claves reordenadas no se resube; tamaño medido', () => {
  assert.equal(typeof sync.stateHash, 'function');
  assert.equal(typeof sync.stateBytes, 'function');
  assert.equal(sync.stateHash({ a: 1, b: { c: [1, 2], d: 'ñ' } }),
    sync.stateHash({ b: { d: 'ñ', c: [1, 2] }, a: 1 }));
  assert.notEqual(sync.stateHash({ a: 1 }), sync.stateHash({ a: 2 }));
  assert.ok(sync.stateBytes({ nota: 'ñ' }) > JSON.stringify({ nota: 'ñ' }).length - 1);
  assert.ok(sync.MAX_CLOUD_BYTES <= 5 * 1024 * 1024);
  // La UI de sync compara el hash antes de subir y guarda el último subido.
  assert.match(app, /stateHash\(getState\(\)\)/);
  assert.match(app, /lastSyncedHash/);
});

test('1.3 boot.js sin conexión no borra cachés y el rescate no toca datos', () => {
  assert.match(boot, /navigator\.onLine === false/);
  const offline = boot.indexOf('navigator.onLine === false');
  const borrar = boot.indexOf('caches.delete');
  assert.ok(offline !== -1 && offline < borrar, 'la guarda offline va antes de borrar');
  assert.doesNotMatch(boot, /localStorage\.(removeItem|clear)/);
});

test('1.4 copys: copia dos estados, tipo de cuenta, Dinero huérfano, vibración y Argent', () => {
  // Hoy y Ajustes distinguen nunca exportada de antigua de N días.
  assert.match(app, /Nunca has exportado una copia/);
  assert.match(app, /hace \$\{[^}]*\} días|hace .* días/);
  assert.doesNotMatch(app, /antigua o no has exportado/);
  // Tipo oculto si coincide con el nombre («Efectivo · Efectivo»).
  assert.match(app, /normalizeText\(String\(a\.name\)\.trim\(\)\) !== M\.normalizeText\(M\.ACCOUNT_TYPES\[a\.type\]/);
  // Sin subtítulo huérfano «Dinero» en Finanzas (el de Ajustes es sección).
  assert.doesNotMatch(app, /section-title[^>]*>Dinero</);
  // Vibración solo si la plataforma la tiene.
  assert.match(app, /'vibrate' in navigator/);
  // Sin mención visible a Argent en Muse; queda «Importar copia».
  assert.doesNotMatch(app, /si vienes de Argent en Muse/);
  assert.match(app, /Importar copia/);
});

test('1.4 medidor de almacenamiento: claves Áine, tope medido y avisos 60/80 %', () => {
  assert.match(app, /navigator\.storage\?\.estimate/);
  assert.match(app, /5_000_000|5000000/);
  assert.match(app, /startsWith\('aine-'\)|startsWith\("aine-"\)/);
  assert.match(app, /caracteres/);
  assert.match(app, />= 60/); assert.match(app, />= 80/);
});

test('1.5 colores de gráfica ≥3:1 frente a tarjeta y pista, distintos, oscuro y claro', () => {
  const block = sel => {
    const m = css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}'));
    assert.ok(m, `bloque ${sel}`);
    return Object.fromEntries([...m[1].matchAll(/(--[\w-]+):(#[0-9a-f]{6})/gi)]
      .map(x => [x[1], x[2].toLowerCase()]));
  };
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const vars of [block(':root'), block('html[data-theme="light"]')]) {
    const charts = [1, 3, 4].map(i => vars[`--chart${i}`]); // --chart2 era de la evolución retirada
    assert.ok(charts.every(Boolean), 'los --chart* en uso existen');
    assert.equal(new Set(charts).size, 3, 'sin duplicados');
    for (const c of charts) {
      assert.ok(ratio(c, vars['--surface']) >= 3, `${c} vs tarjeta ${vars['--surface']}: ${ratio(c, vars['--surface']).toFixed(2)}`);
      assert.ok(ratio(c, vars['--surface2']) >= 3, `${c} vs pista ${vars['--surface2']}: ${ratio(c, vars['--surface2']).toFixed(2)}`);
    }
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++)
      assert.ok(ratio(charts[i], charts[j]) >= 1.4,
        `${charts[i]} y ${charts[j]} apenas se distinguen: ${ratio(charts[i], charts[j]).toFixed(2)}`);
  }
});

test('1.6 festivos 2026 contrastados con DOGV y 2028+ estimados en UI', () => {
  // Decreto 100/2025 (DOGV 7-7-2025), calendario laboral CV 2026:
  // 12 festivos nacionales/autonómicos, sin locales.
  assert.deepEqual(Object.keys(model.HOLIDAYS[2026]), [
    '2026-01-01', '2026-01-06', '2026-03-19', '2026-04-03', '2026-04-06',
    '2026-05-01', '2026-06-24', '2026-08-15', '2026-10-09', '2026-10-12',
    '2026-12-08', '2026-12-25',
  ]);
  assert.match(changelog + readProject('CHANGELOG-archive.md'), /2026[\s\S]{0,300}(DOGV|Decreto 100\/2025)/);
  assert.match(app, /y >= 2028[\s\S]{0,160}estimados/);
});

});

// ── Origen: tests/v11-fase1.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v11-fase1.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const M = __imp4;
// Áine v11 Fase 1: integridad de datos y almacenamiento.
// Comportamiento, no regex: pérdida silenciosa, IndexedDB y cuota.

function fakeLocalStorage(limit = Infinity) {
  const map = new Map();
  const size = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    map,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem(k, v) {
      v = String(v);
      const next = size() - (map.has(k) ? k.length + map.get(k).length : 0) + k.length + v.length;
      if (next > limit) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      map.set(k, v);
    },
    removeItem: k => map.delete(k),
  };
}

// IndexedDB mínima con la superficie que usa store.js.
function fakeIndexedDB({ abortWrites = false } = {}) {
  const data = new Map();
  // IndexedDB real serializa las transacciones readwrite con ámbito
  // solapado en orden de creación, también entre conexiones/pestañas.
  let rwActive = false;
  const rwQueue = [];
  const req = value => {
    const r = { result: value, error: null, onsuccess: null, onerror: null };
    queueMicrotask(() => r.onsuccess?.());
    return r;
  };
  const db = {
    objectStoreNames: { contains: n => n === 'auto' },
    createObjectStore: () => ({}),
    transaction: (_name, mode) => {
      const writes = new Map(), deletes = new Set();
      const read = k => deletes.has(k) ? undefined : writes.has(k) ? writes.get(k) : data.get(k);
      // Como IndexedDB real: la transacción sigue viva mientras un
      // onsuccess encole más peticiones; completa al quedarse sin
      // ninguna pendiente (antes completaba en el primer microtask).
      let pending = 0, finished = false, active = mode !== 'readwrite';
      const jobs = [];
      const tx = { objectStore: () => store, oncomplete: null, onerror: null, onabort: null };
      const maybeFinish = () => queueMicrotask(() => {
        if (finished || !active || pending > 0) return;
        finished = true;
        if (mode === 'readwrite' && abortWrites) tx.onabort?.();
        else {
          if (mode === 'readwrite') {
            for (const k of deletes) data.delete(k);
            for (const [k, v] of writes) data.set(k, v);
          }
          tx.oncomplete?.();
        }
        if (mode === 'readwrite') { rwActive = false; rwQueue.shift()?.(); }
      });
      // La petición se ejecuta (y lee) cuando su transacción está
      // activa, no al crearla: una readwrite encolada ve lo que la
      // anterior confirmó.
      const txReq = run => {
        pending++;
        const r = { result: undefined, error: null, onsuccess: null, onerror: null };
        const job = () => queueMicrotask(() => {
          pending--; r.result = run(); r.onsuccess?.(); maybeFinish();
        });
        if (active) job(); else jobs.push(job);
        return r;
      };
      const store = {
        get: k => txReq(() => read(k)),
        put: (v, k) => txReq(() => { writes.set(k, v); deletes.delete(k); return k; }),
        delete: k => txReq(() => { writes.delete(k); deletes.add(k); return undefined; }),
        getAllKeys: () => txReq(() => [...new Set([...data.keys(), ...writes.keys()])]
          .filter(k => !deletes.has(k))),
      };
      if (mode === 'readwrite') {
        const start = () => { rwActive = true; active = true;
          jobs.splice(0).forEach(job => job()); maybeFinish(); };
        if (rwActive) rwQueue.push(start); else start();
      } else maybeFinish();
      return tx;
    },
    close() {},
  };
  return {
    data,
    open() {
      const r = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    },
  };
}

const baseState = movements => ({
  version: 2, schemaVersion: 2, onboarded: true,
  accounts: [{ id: 'banco', name: 'Banco', type: 'banco', openingCents: 0,
    openingDate: null, openingBaselineCents: 0, confirmed: true }],
  movements, bote: [], shifts: [], recurring: [], scheduled: [], hora: [],
  categories: { gasto: ['Otros'], ingreso: ['Nómina'] },
  settings: {},
});
const mov = (id, date = '2026-12-01') => ({ id, date, kind: 'gasto',
  amountCents: 100, accountId: 'banco', category: 'Otros', note: '' });

test('1.1 normalizeState informa de las filas descartadas', () => {
  const raw = baseState([mov('ok'), mov('mal1', 'no-es-fecha'), null]);
  const { state, report } = M.normalizeStateWithReport(raw);
  assert.equal(state.movements.length, 1);
  assert.equal(report.dropped.movements, 2);
  assert.ok(Array.isArray(report.repaired));
  // normalizeState también lleva el informe, sin persistirlo al guardar.
  const st = M.normalizeState(raw);
  assert.equal(st.normalizeReport.dropped.movements, 2);
  assert.doesNotMatch(JSON.stringify(st), /normalizeReport/);
  // Sin descartes, informe a cero: no se bloquea un arranque normal.
  const clean = M.normalizeStateWithReport(baseState([mov('ok')]));
  assert.equal(Object.values(clean.report.dropped).reduce((a, b) => a + b, 0), 0);
});

test('1.1 carga con descartes: copia del original, aviso y save() bloqueado', async () => {
  const raw = baseState([mov('ok'), mov('mal', 'ayer'), { id: 'sin-fecha' }]);
  const text = JSON.stringify(raw);
  globalThis.localStorage = fakeLocalStorage();
  localStorage.setItem('aine-data-v1', text);
  delete globalThis.indexedDB;
  const { createStore } = await import('../store.js?fase1-corrupt');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  assert.equal(store.getState().movements.length, 1);
  assert.equal(store.corrupt.decisionPending, true);
  assert.equal(store.corrupt.report.dropped.movements, 2);
  assert.ok(store.corrupt.backupKey?.startsWith('aine-corrupt-backup'));
  assert.equal(localStorage.getItem(store.corrupt.backupKey), text);
  assert.equal(store.save(), false);
  assert.equal(localStorage.getItem('aine-data-v1'), text); // original intacto
});

test('1.2 copias automáticas en IndexedDB: rotan 3 y migran las de localStorage', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  localStorage.setItem('aine-auto-backup', 'vieja-1');
  localStorage.setItem('aine-auto-backup-prev', 'vieja-2');
  localStorage.setItem('aine-auto-backup-meta',
    JSON.stringify([{ at: '2026-12-01T00:00:00.000Z' }, { at: '2026-11-30T00:00:00.000Z' }]));
  const { createStore } = await import('../store.js?fase1-idb');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.initAutoBackups();
  let rows = await store.getAutoBackups();
  assert.deepEqual(rows.map(r => r.text), ['vieja-1', 'vieja-2']);
  assert.equal(localStorage.getItem('aine-auto-backup'), null); // migrada y borrada
  await store.saveAutoBackup('nueva-1');
  await store.saveAutoBackup('nueva-2');
  rows = await store.getAutoBackups();
  assert.deepEqual(rows.map(r => r.text), ['nueva-2', 'nueva-1', 'vieja-1']);
  assert.ok(rows.every(r => typeof r.at === 'string' && r.at));
  assert.equal(store.autoBackupInfo().backend, 'indexedDB');
});

test('v325 auditoría · rotación IndexedDB entre pestañas no borra la previa de la otra', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  indexedDB.data.set('slots', [{ at: '2026-12-01T00:00:00.000Z', text: 'base' }]);
  const { createStore } = await import('../store.js?fase1-idb-pestanas');
  const mk = () => createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  const tabA = mk(), tabB = mk(); // dos pestañas: cada una con su autoCache
  await tabA.initAutoBackups(); await tabB.initAutoBackups();
  await tabB.saveAutoBackup('previa-de-b');
  // A sigue con la caché vieja ([base]): rotar desde ahí borraba la de B.
  await tabA.saveAutoBackup('nueva-de-a');
  assert.deepEqual((await tabA.getAutoBackups()).map(r => r.text),
    ['nueva-de-a', 'previa-de-b', 'base']);
  // Y a la vez: la rotación de una no pisa la de la otra.
  await Promise.all([tabA.saveAutoBackup('a-la-vez-a'),
    tabB.saveAutoBackup('a-la-vez-b')]);
  const texts = (await tabB.getAutoBackups()).map(r => r.text);
  assert.ok(texts.includes('a-la-vez-a') && texts.includes('a-la-vez-b'),
    JSON.stringify(texts));
  assert.equal(texts.length, 3);
});

test('1.2 migración combina copias locales e IndexedDB por fecha y deduplica', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  indexedDB.data.set('slots', [
    { at: '2026-12-01T00:00:00.000Z', text: 'idb-antigua' },
    { at: '2026-12-04T00:00:00.000Z', text: 'duplicada' },
    { at: '', text: 'idb-sin-fecha' },
  ]);
  localStorage.setItem('aine-auto-backup', 'local-mas-nueva');
  localStorage.setItem('aine-auto-backup-prev', 'duplicada');
  localStorage.setItem('aine-auto-backup-prev2', 'local-sin-fecha');
  localStorage.setItem('aine-auto-backup-meta', JSON.stringify([
    { at: '2026-12-06T00:00:00.000Z' },
    { at: '2026-12-04T00:00:00.000Z' },
    { at: '' },
  ]));
  const { createStore } = await import('../store.js?fase1-merge-fechas');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  const rows = await store.getAutoBackups();
  assert.deepEqual(rows.map(r => r.text),
    ['local-mas-nueva', 'duplicada', 'idb-antigua']);
  assert.equal(rows[0].at, '2026-12-06T00:00:00.000Z');
  assert.equal(localStorage.getItem('aine-auto-backup'), null,
    'el origen solo se borra tras confirmar la lista combinada');
});

test('1.2 transacción IndexedDB abortada no se considera copia guardada', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB({ abortWrites: true });
  const { createStore } = await import('../store.js?fase1-idb-abort');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.saveAutoBackup('copia-tras-aborto');
  assert.equal(indexedDB.data.size, 0,
    'una transacción abortada no debe dejar escrituras parciales en IndexedDB');
  assert.equal(store.autoBackupInfo().backend, 'localStorage');
  assert.match(store.autoBackupInfo().warning, /IndexedDB falló/);
  assert.equal((await store.getAutoBackups())[0].text, 'copia-tras-aborto');
});

test('1.2 sin IndexedDB: comportamiento anterior con aviso', async () => {
  globalThis.localStorage = fakeLocalStorage();
  delete globalThis.indexedDB;
  const { createStore } = await import('../store.js?fase1-fallback');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.initAutoBackups();
  await store.saveAutoBackup('copia-local');
  const rows = await store.getAutoBackups();
  assert.equal(rows[0].text, 'copia-local');
  assert.equal(store.autoBackupInfo().backend, 'localStorage');
  assert.match(store.autoBackupInfo().warning, /IndexedDB/);
});

test('1.2 cuota 5M y 10.000 movimientos: importar cabe con copia previa en IndexedDB', async () => {
  const movements = Array.from({ length: 10000 }, (_, i) =>
    mov(`m${i}`, `2026-${String(1 + i % 12).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}`));
  const state = M.normalizeState(baseState(movements));
  const text = JSON.stringify(state);
  globalThis.localStorage = fakeLocalStorage(5_000_000);
  globalThis.indexedDB = fakeIndexedDB();
  localStorage.setItem('aine-data-v1', text);
  const { createStore } = await import('../store.js?fase1-quota');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.initAutoBackups();
  // Tres copias previas grandes ya no compiten por localStorage.
  for (let i = 0; i < 3; i++) await store.saveAutoBackup(M.exportBackup(state));
  const rows = await store.getAutoBackups();
  assert.equal(rows.length, 1); // misma copia: no rota ni duplica
  await store.saveAutoBackup(M.exportBackup({ ...state, onboarded: true,
    movements: state.movements.slice(1) }));
  assert.equal((await store.getAutoBackups()).length, 2);
  assert.equal(store.save(), true); // el estado sigue cabiendo
  const usage = await store.storageUsage();
  assert.ok(usage.localChars < 5_000_000);
  assert.ok(usage.idbChars > text.length);
});


test('1.1 tombstones dañados no hacen desaparecer las colecciones válidas', () => {
  const raw = baseState([mov('movimiento-conservado')]);
  raw.tombstones = { c: 'movements', id: 'borrado', at: 123 };
  const { state, report } = M.normalizeStateWithReport(raw);
  assert.equal(state.movements.length, 1);
  assert.equal(state.movements[0].id, 'movimiento-conservado');
  assert.equal(state.tombstones, undefined);
  assert.equal(report.dropped.tombstones, 1);
  assert.equal(M.droppedTotal(report), 1);
});

});

// ── Origen: tests/v11-fase3.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v11-fase3.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp4;
const createSyncClient = __imp5;
const decideSync = __imp15;
const hasData = __imp6;
const passwordProblem = __imp16;
const syncRetryDelay = __imp17;
const syncErrorInfo = __imp18;
const createSyncUI = __imp19;
const createStore = __imp7;
const encryptState = __imp20;
const decryptState = __imp21;
const isEncryptedData = __imp22;
const generateRecoveryCode = __imp23;
const PBKDF2_ITERATIONS = __imp24;
// Áine v11 Fase 3: sincronización y privacidad.
// Comportamiento: updated_at de servidor, fusión por registro con
// tombstones, cifrado E2E opcional, contraseña mínima y errores de red.

const memStorage = () => {
  const m = new Map();
  return { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v), del: k => m.delete(k), m };
};
const jsonRes = (body, status = 200) => ({
  ok: status < 400, status, text: async () => JSON.stringify(body),
});
const signedClient = async fetchFn => {
  const c = createSyncClient({ fetchFn: async (url, opts) =>
    url.includes('grant_type=password')
      ? jsonRes({ access_token: 'at', refresh_token: 'rt', expires_in: 3600,
          user: { id: 'u1', email: 'a@b.es' } })
      : fetchFn(url, opts), storage: memStorage(), now: () => 5000 });
  await c.signIn('a@b.es', 'secreta-larga');
  return c;
};
const mov = (id, cents, updatedAt, over = {}) => ({ id, date: '2026-12-01',
  kind: 'gasto', amountCents: cents, accountId: 'banco', category: 'Casa',
  note: id, link: null, ...(updatedAt ? { updatedAt } : {}), ...over });
const baseState = () => { const st = M.emptyState(); st.onboarded = true; return st; };

test('3.1 updated_at lo pone el servidor y el cliente usa el valor devuelto', async () => {
  const calls = [];
  const serverStamp = '2026-12-11T10:00:00.123456+00:00';
  const c = await signedClient(async (url, opts) => {
    calls.push([url, opts]);
    if (opts.method === 'POST') return jsonRes([{ updated_at: serverStamp }], 201);
    if (opts.method === 'PATCH') return jsonRes([{ updated_at: '2026-12-11T10:01:00+00:00' }]);
    return jsonRes([]);
  });
  // Insert: no manda updated_at (lo fija el trigger) y pide representación.
  const ins = await c.pushCloud({ onboarded: true }, 6000, null);
  assert.equal(ins.updatedAtRaw, serverStamp);
  assert.equal(ins.updatedAt, Date.parse(serverStamp));
  assert.equal(JSON.parse(calls.at(-1)[1].body).updated_at, undefined);
  assert.match(calls.at(-1)[1].headers.Prefer, /return=representation/);
  // PATCH condicional con la marca exacta leída; tampoco manda updated_at.
  const patch = await c.pushCloud({ onboarded: true }, 7000, serverStamp);
  assert.equal(patch.updatedAtRaw, '2026-12-11T10:01:00+00:00');
  assert.match(calls.at(-1)[0], /updated_at=eq\.2026-12-11T10%3A00%3A00\.123456%2B00%3A00/);
  assert.equal(JSON.parse(calls.at(-1)[1].body).updated_at, undefined);
  // El SQL trae el trigger before insert or update.
  const sql = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  assert.match(sql, /before insert or update/i);
  assert.match(sql, /new\.updated_at\s*:?=\s*now\(\)/i);
});

test('3.2 fusión: filas distintas de dos aparatos se unen sin pérdida', () => {
  const local = baseState(); local.movements = [mov('a', 100, 1000)];
  const cloud = baseState(); cloud.movements = [mov('b', 200, 1000)];
  const { state, conflicts, changed } = M.mergeStates(local, cloud, 5000);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(state.movements.map(m => m.id).sort(), ['a', 'b']);
  assert.equal(changed, 1); // un cambio venido de la nube
  assert.deepEqual(M.assertInvariants(state), []);
});

test('3.2 fusión: gana la edición más reciente y la misma fila en ambos es conflicto', () => {
  const local = baseState(); local.movements = [mov('a', 100, 2000)];
  const cloud = baseState(); cloud.movements = [mov('a', 999, 1000)];
  const r1 = M.mergeStates(local, cloud, 5000);
  assert.equal(r1.state.movements[0].amountCents, 100);
  assert.deepEqual(r1.conflicts, []);
  // Misma marca y contenido distinto: no se decide a ciegas.
  cloud.movements = [mov('a', 999, 2000)];
  const r2 = M.mergeStates(local, cloud, 5000);
  assert.equal(r2.conflicts.length, 1);
  assert.equal(r2.conflicts[0].c, 'movements');
  // Sin marcas (legado) y contenido distinto: también conflicto.
  const l3 = baseState(); l3.movements = [mov('a', 100, 0)];
  const c3 = baseState(); c3.movements = [mov('a', 999, 0)];
  assert.equal(M.mergeStates(l3, c3, 5000).conflicts.length, 1);
  // Ajustes por clave: cada clave gana por su marca.
  const l4 = baseState(); l4.settings.theme = 'light';
  l4.settingsUpdatedAt = { theme: 2000, municipality: 1000 };
  const c4 = baseState(); c4.settings.municipality = 'Benidorm';
  c4.settingsUpdatedAt = { theme: 1000, municipality: 3000 };
  const r4 = M.mergeStates(l4, c4, 5000);
  assert.equal(r4.state.settings.theme, 'light');
  assert.equal(r4.state.settings.municipality, 'Benidorm');
});

test('3.2 tombstones: borrado posterior gana, edición posterior resucita, sin purga (v12 1.6)', () => {
  const now = 200 * 864e5;
  const local = baseState();
  local.tombstones = [{ c: 'movements', id: 'a', at: now - 1000 }];
  const cloud = baseState(); cloud.movements = [mov('a', 100, now - 2000)];
  const r1 = M.mergeStates(local, cloud, now);
  assert.equal(r1.state.movements.length, 0);
  assert.equal(r1.state.tombstones.length, 1);
  // Edición posterior al borrado: la fila se queda.
  cloud.movements = [mov('a', 100, now - 500)];
  assert.equal(M.mergeStates(local, cloud, now).state.movements.length, 1);
  // v12 Fase 1.6: ya no hay purga a 90 días; un aparato que vuelve
  // tras meses sin sincronizar no resucita lo borrado.
  local.tombstones = [{ c: 'movements', id: 'a', at: now - 91 * 864e5 }];
  cloud.movements = [];
  assert.equal((M.mergeStates(local, cloud, now).state.tombstones || []).length, 1);
  // Turnos/bote se identifican por fecha en la fusión.
  const l2 = baseState();
  l2.shifts = [{ id: 'x', date: '2026-12-01', type: 'libre', updatedAt: 1000 }];
  const c2 = baseState();
  c2.shifts = [{ id: 'y', date: '2026-12-01', type: 'vacaciones', updatedAt: 2000 }];
  const r2 = M.mergeStates(l2, c2, now);
  assert.equal(r2.state.shifts.length, 1);
  assert.equal(r2.state.shifts[0].type, 'vacaciones');
});

test('v321 · transferencia atómica: borrar contra editar nota no crea dinero', () => {
  const leg = (id, kind, accountId, updatedAt, over = {}) => mov(id, 10000, updatedAt, {
    kind, accountId, category: 'Transferencia', note: 'Entre cuentas',
    link: { type: 'transfer', id: 't1' }, ...over });
  const pair = at => [leg('out', 'gasto', 'banco', at),
    leg('in', 'ingreso', 'efectivo', at)];
  const deleted = baseState();
  deleted.tombstones = [{ c: 'movements', id: 'out', at: 2000 },
    { c: 'movements', id: 'in', at: 2000 }];
  const edited = baseState();
  edited.movements = pair(1000);
  edited.movements[1] = { ...edited.movements[1], note: 'Nota nueva', updatedAt: 3000 };
  for (const [local, cloud, kept] of [[deleted, edited, 0], [edited, deleted, 2]]) {
    const r = M.mergeStates(structuredClone(local), structuredClone(cloud), 5000,
      { baseAt: 1500 });
    assert.equal(r.conflicts.length, 1, 'pareja a medias = conflicto explícito');
    assert.equal(r.state.movements.length, kept, 'provisional local íntegro o ausente');
    assert.equal(r.state.movements.reduce((s, m) =>
      s + (m.kind === 'ingreso' ? m.amountCents : -m.amountCents), 0), 0,
      'la fusión provisional no crea ni destruye dinero');
  }
  // Importe de una pata contra nota de la otra: tampoco descuadra en silencio.
  const amount = baseState(); amount.movements = pair(1000);
  amount.movements[0] = { ...amount.movements[0], amountCents: 15000, updatedAt: 3000 };
  const note = baseState(); note.movements = pair(1000);
  note.movements[1] = { ...note.movements[1], note: 'Otra nota', updatedAt: 3000 };
  const r = M.mergeStates(amount, note, 5000, { baseAt: 1500 });
  assert.equal(r.conflicts.length, 1);
  assert.deepEqual(r.state.movements.map(m => m.amountCents).sort(), [10000, 10000],
    'provisional es la pareja válida, no la descuadrada');
  assert.ok(r.state.movements.every(m => m.link?.type === 'transfer'),
    'provisional conserva el enlace para decidir');
});

test('fusión atómica bote/pago: borrar o desapuntar contra editar no descuadra', () => {
  const clone = x => structuredClone(x);
  const branch = (base, at, edit) => { const st = clone(base); edit(st);
    M.stampStateChanges(base, st, at); return st; };
  const merge = (a, b) => M.mergeStates(clone(a), clone(b), 5000, { baseAt: 1500 });

  // Bote: fila + patas son una unidad, como la pareja de transferencia.
  const boteBase = baseState();
  M.upsertBote(boteBase, { date: '2026-12-01', amountCents: 5000,
    status: 'cobrado', note: 'orig', method: 'efectivo' });
  M.stampStateChanges(baseState(), boteBase, 1000);
  const boteDeleted = branch(boteBase, 2000, st => M.deleteBote(st, '2026-12-01'));
  // Editar solo la nota (campo propio en la fusión) no toca las patas.
  const boteNote = branch(boteBase, 3000, st => { st.bote[0].note = 'nueva'; });
  for (const [local, cloud, kept] of [[boteDeleted, boteNote, 0],
      [boteNote, boteDeleted, 5000]]) {
    const r = merge(local, cloud);
    assert.equal(r.conflicts.length, 1, 'bote a medias = conflicto explícito');
    assert.equal(r.conflicts[0].c, 'bote');
    assert.equal(M.totalBalance(r.state, '2026-12-10'), kept,
      'provisional local íntegro o ausente, nunca histórico sin saldo');
    assert.equal(M.monthSummary(r.state, '2026-12', '2026-12-10').entra, kept);
    if (kept) assert.equal(r.state.bote[0].historical, false);
  }
  // Editar el importe reconstruye las patas con ids que el borrado
  // concurrente no conoce: no puede quedar un ingreso suelto.
  const boteAmount = branch(boteBase, 2000, st => M.moveBote(st, '2026-12-01',
    { date: '2026-12-01', amountCents: 7000, status: 'cobrado',
      note: 'orig', method: 'efectivo' }));
  const boteDeletedLate = branch(boteBase, 3000,
    st => M.deleteBote(st, '2026-12-01'));
  for (const [local, cloud, kept] of [[boteAmount, boteDeletedLate, 7000],
      [boteDeletedLate, boteAmount, 0]]) {
    const r = merge(local, cloud);
    assert.equal(r.conflicts.length, 1, 'pata sin bote = conflicto explícito');
    assert.equal(r.conflicts[0].c, 'bote');
    assert.equal(M.totalBalance(r.state, '2026-12-10'), kept);
    assert.equal(r.state.movements.length, kept ? 1 : 0,
      'provisional local íntegro o ausente, sin ingreso suelto');
    if (kept) assert.equal(r.state.movements[0].link?.type, 'bote');
  }

  // Pago apuntado: entrada (paidPeriods/paidMovementId) + movimiento
  // son una unidad. Desapuntar contra editar la nota del movimiento
  // no puede dejar el gasto vivo y el pago pendiente a la vez
  // («Puedes gastar» lo descontaba dos veces).
  for (const kind of ['recurring', 'scheduled']) {
    const payBase = baseState();
    payBase.accounts[1].openingCents = 100000;
    if (kind === 'recurring') {
      payBase.recurring.push({ id: 'rec1', name: 'Coche', amountCents: 10000,
        accountId: 'banco', category: 'Casa', kind: 'gasto', day: 5,
        everyMonths: 1, createdAt: '2026-12-01', endDate: '2026-12-31',
        paidPeriods: {} });
      M.payRecurring(payBase, 'rec1', '2026-12');
    } else {
      payBase.scheduled.push({ id: 'sch1', name: 'Taller', amountCents: 10000,
        accountId: 'banco', category: 'Casa', kind: 'gasto',
        date: '2026-12-05', paidMovementId: null });
      M.payScheduled(payBase, 'sch1');
    }
    M.stampStateChanges(baseState(), payBase, 1000);
    const unpaid = branch(payBase, 2000, st => kind === 'recurring'
      ? M.unpayRecurring(st, 'rec1', '2026-12') : M.unpayScheduled(st, 'sch1'));
    const payNote = branch(payBase, 3000,
      st => { st.movements[0].note = 'nota nueva'; });
    for (const [local, cloud, paid] of [[unpaid, payNote, false],
        [payNote, unpaid, true]]) {
      const r = merge(local, cloud);
      assert.equal(r.conflicts.length, 1, `${kind} a medias = conflicto`);
      assert.equal(r.conflicts[0].c, kind);
      const row = r.state[kind][0];
      assert.equal(kind === 'recurring'
        ? !!row.paidPeriods?.['2026-12'] : !!row.paidMovementId, paid,
        'provisional local: apuntado entero o desapuntado entero');
      assert.equal(r.state.movements.length, paid ? 1 : 0);
      if (paid) assert.equal(r.state.movements[0].note, 'nota nueva');
      assert.equal(M.forecast(r.state, '2026-12-01').puedesGastar, 90000,
        'Puedes gastar descuenta el pago una sola vez');
    }
  }
});

test('3.2 guardar sella updatedAt, crea tombstones y la copia los conserva', () => {
  const backing = new Map();
  globalThis.localStorage = {
    getItem: k => backing.get(k) ?? null,
    setItem: (k, v) => backing.set(k, String(v)),
    removeItem: k => backing.delete(k),
    key: i => [...backing.keys()][i] ?? null,
    get length() { return backing.size; },
  };
  try {
    const store = createStore({ onLocalChange() {}, notify() {},
      getTab: () => 'hoy', getCalView: () => 'mes' });
    const st = store.getState();
    st.onboarded = true;
    st.movements.push(mov('a', 100, 0));
    assert.equal(store.save(), true);
    assert.ok(st.movements[0].updatedAt > 0, 'fila nueva sellada');
    const stamp = st.movements[0].updatedAt;
    st.movements[0].amountCents = 150;
    store.save();
    assert.ok(st.movements[0].updatedAt >= stamp);
    st.settings.theme = 'light';
    store.save();
    assert.equal(st.settingsUpdatedAt?.theme, undefined); // v172 tema local
    st.movements = [];
    store.save();
    assert.equal(st.tombstones.length, 1);
    assert.equal(st.tombstones[0].c, 'movements');
    assert.equal(st.tombstones[0].id, 'a');
    // Ida y vuelta de copia: updatedAt, tombstones y marcas de ajustes.
    st.movements.push(mov('b', 200, 123456));
    const round = M.importBackup(M.exportBackup(st));
    assert.equal(round.movements[0].updatedAt, 123456);
    assert.equal(round.tombstones.length, 1);
    assert.equal(round.settingsUpdatedAt?.theme, undefined);
    assert.equal(hasData({ tombstones: [{ c: 'movements', id: 'a', at: 1 }] }), true);
  } finally { delete globalThis.localStorage; }
});

test('3.3 cifrado E2E: frase y código de recuperación descifran, otra clave no', async () => {
  assert.ok(PBKDF2_ITERATIONS >= 600000);
  const st = baseState(); st.movements = [mov('a', 12345, 1000)];
  const recovery = generateRecoveryCode();
  assert.match(recovery, /^[A-Z0-9]{4}(-[A-Z0-9]{4}){5}$/);
  const env = await encryptState(st, 'frase-larga-de-cifrado', recovery);
  assert.equal(isEncryptedData(env), true);
  assert.equal(env.v, 1);
  assert.ok(env.salt && env.iv && env.ct);
  assert.doesNotMatch(JSON.stringify(env), /12345|movements/);
  assert.deepEqual((await decryptState(env, 'frase-larga-de-cifrado')).movements[0].amountCents, 12345);
  assert.deepEqual((await decryptState(env, recovery)).movements[0].amountCents, 12345);
  await assert.rejects(() => decryptState(env, 'otra-frase-distinta'), /frase|código/i);
  // Re-cifrar conservando el envoltorio de recuperación: el código sigue valiendo.
  st.movements[0].amountCents = 999;
  const env2 = await encryptState(st, 'frase-larga-de-cifrado', null, env);
  assert.equal((await decryptState(env2, recovery)).movements[0].amountCents, 999);
  assert.equal(isEncryptedData(st), false);
  // El tope de 5 MB mide el texto cifrado: un sobre gigante no sube.
  const c = await signedClient(async () => jsonRes([{ updated_at: '2026-12-11T00:00:00Z' }], 201));
  await assert.rejects(
    () => c.pushCloud({ v: 1, salt: 'x', iv: 'y', ct: 'A'.repeat(6 * 1024 * 1024) }, 1, null),
    /5 MB/);
});

test('3.4 contraseña: mínimo 8 al crear/cambiar, entrar con 6 sigue valiendo', async () => {
  assert.match(passwordProblem('corta12'), /8/); // 7 caracteres
  assert.equal(passwordProblem('ocho-ocho'), null);
  const calls = [];
  const c = createSyncClient({ storage: memStorage(), fetchFn: async (url, opts) => {
    calls.push(url);
    return jsonRes({ access_token: 'at', refresh_token: 'rt', expires_in: 3600,
      user: { id: 'u1', email: 'a@b.es' } });
  } });
  await assert.rejects(() => c.signUp('a@b.es', 'corta12'), /8/);
  assert.equal(calls.length, 0); // ni llega a la red
  await c.signIn('a@b.es', 'seis66'); // cuenta antigua de 6: entra
  await assert.rejects(() => c.updatePassword('corta12'), /8/);
  await c.updatePassword('ocho-ocho');
});

test('3.5 errores accionables, espera creciente y última sync en la píldora', () => {
  assert.equal(syncRetryDelay(0), 5000);
  assert.ok(syncRetryDelay(1) > syncRetryDelay(0));
  assert.ok(syncRetryDelay(99) <= 60000);
  const offline = syncErrorInfo(new TypeError('Failed to fetch'));
  assert.equal(offline.kind, 'offline');
  assert.match(offline.text, /sin conexión/i);
  assert.equal(offline.retry, true);
  const perm = syncErrorInfo(Object.assign(new Error('permission denied'), { code: '42501' }));
  assert.match(perm.text, /SQL/);
  assert.equal(perm.retry, false);
  const server = syncErrorInfo(Object.assign(new Error('boom'), { status: 503 }));
  assert.match(server.text, /reintentará|vuelve a intentarlo/i);
  assert.equal(server.retry, true);
  const auth = syncErrorInfo(Object.assign(new Error('JWT expired'), { status: 401 }));
  assert.match(auth.text, /sesión|entra/i);
  // La píldora muestra la hora de la última sincronización correcta,
  // aunque haya cambios pendientes después.
  const ui = createSyncUI({ getState: () => baseState(), setState() {}, save: () => true,
    ensureStateShape: s => s, saveAutoBackup: async () => {},
    isCorruptDecisionPending: () => false, getTab: () => 'ajustes',
    render() {}, toast() {}, field: (l, i) => i, openSheet() {}, closeSheet() {},
    clearUndo() {}, setSkipTypedOnce() {} });
  ui.syncClient.setMeta({ lastSyncOkAt: Date.parse('2026-12-11T09:30:00'), dirty: true });
  // Sin sesión no hay píldora; el texto de estado sí nombra la última sync.
  assert.match(ui.syncStatusText(), /09:30/);
});

});

// ── Origen: tests/v11-fase7.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v11-fase7.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const createErrorLog = __imp25;
const gesturesEnabled = __imp26;
const setGesturesEnabled = __imp27;
const createStore = __imp7;
const app = __imp10;
const css = __imp12;
const sw = __imp28;

const fakeStorage = (initial = {}, { failSet = false } = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { if (failSet) throw new Error('lleno'); map.set(k, String(v)); },
    removeItem: k => map.delete(k), map,
  };
};
const withStorage = (storage, fn) => {
  const old = globalThis.localStorage;
  globalThis.localStorage = storage;
  try { return fn(); } finally {
    if (old === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = old;
  }
};

test('7.1 registro circular de errores sin datos financieros', () => {
  const storage = fakeStorage();
  const log = createErrorLog({ storage, version: 'aine-v71', now: () => '2026-12-12T00:00:00.000Z' });
  for (let i = 0; i < 55; i++) log.record(new Error(`fallo ${i} 1.234,56 € adri@example.com`), 'app.js:1');
  const rows = log.read();
  assert.equal(rows.length, 50);
  assert.match(rows[0].message, /fallo 5/);
  assert.doesNotMatch(JSON.stringify(rows), /1\.234|example\.com|€/);
  assert.equal(rows[0].version, 'aine-v71');
  assert.match(log.exportText(), /aine-v71/);
  log.clear(); assert.deepEqual(log.read(), []);
  assert.match(app, /recordError\(/);
  assert.match(app, /Registro de errores/);
  assert.match(app, /export-error-log/);
});

test('7.2 rescate: corrupto, colección no lista, lleno y bloqueado no pisan', async () => {
  for (const raw of ['{roto', '{"movements":"no"}', '[]']) {
    const storage = fakeStorage({ 'aine-data-v1': raw });
    withStorage(storage, () => {
      const store = createStore({ onLocalChange() {}, notify() {}, getTab: () => 'hoy' });
      assert.equal(store.corrupt.decisionPending, true, raw);
      assert.equal(store.save(), false);
      assert.equal(storage.getItem('aine-data-v1'), raw);
    });
  }
  // v196 (fase 4): con el espejo lleno, save() intenta IndexedDB antes
  // de avisar; sin IndexedDB el aviso llega al iniciar el principal.
  const full = fakeStorage({}, { failSet: true });
  {
    const oldLs = globalThis.localStorage, oldIdb = globalThis.indexedDB;
    globalThis.localStorage = full; delete globalThis.indexedDB;
    try {
      let notified = '';
      const store = createStore({ onLocalChange() {}, notify: m => { notified = m; }, getTab: () => 'hoy' });
      assert.equal(store.save(), true, 'pendiente de IndexedDB: aún no se revierte');
      await store.initAutoBackups();
      assert.match(notified, /No se ha podido guardar/);
    } finally {
      if (oldLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = oldLs;
      if (oldIdb === undefined) delete globalThis.indexedDB; else globalThis.indexedDB = oldIdb;
    }
  }
  const blocked = { get length() { throw new Error('bloqueado'); },
    key() { throw new Error('bloqueado'); }, getItem() { throw new Error('bloqueado'); },
    setItem() { throw new Error('bloqueado'); }, removeItem() { throw new Error('bloqueado'); } };
  {
    const oldLs = globalThis.localStorage, oldIdb = globalThis.indexedDB;
    globalThis.localStorage = blocked; delete globalThis.indexedDB;
    try {
      let notified = '';
      const store = createStore({ onLocalChange() {}, notify: m => { notified = m; }, getTab: () => 'hoy' });
      assert.ok(store.getState().accounts.length);
      assert.equal(store.save(), true, 'pendiente de IndexedDB');
      await store.initAutoBackups();
      assert.match(notified, /No se ha podido guardar/);
    } finally {
      if (oldLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = oldLs;
      if (oldIdb === undefined) delete globalThis.indexedDB; else globalThis.indexedDB = oldIdb;
    }
  }
  assert.match(app, /showRescue/);
});

test('7.3/7.5 accesibilidad y interruptor interno de gestos', () => {
  const storage = fakeStorage();
  assert.equal(gesturesEnabled(storage), true);
  setGesturesEnabled(storage, false);
  assert.equal(gesturesEnabled(storage), false);
  setGesturesEnabled(storage, true);
  assert.equal(gesturesEnabled(storage), true);
  assert.match(app, /gesturesOff/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /prefers-contrast/);
  assert.match(app, /aria-modal="true"|role="dialog"/);
});

test('7.6 actualización atómica y offline documentados en código', () => {
  assert.match(sw, /cache\.addAll/);
  assert.match(sw, /aine-v[0-9]+/);
  assert.match(app, /Nueva versión de Áine lista/);
});

});

// ── Origen: tests/v12-fase1.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v12-fase1.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const existsSync = __imp29;
const M = __imp4;
const decideSync = __imp15;
const createSyncClient = __imp5;
const encryptState = __imp20;
const unlockState = __imp30;
const createE2ESession = __imp31;
const encryptWithSession = __imp32;
const generateRecoveryCode = __imp23;
const buildSeed = __imp33;
// v12 Fase 1 · sincronización y datos. Tests de comportamiento escritos
// antes del arreglo: parche JSON canónico, decideSync solo con marcas
// del servidor, nube borrada, borrado de cuenta, cifrado con clave de
// sesión + AAD, tombstones sin purga, cachés argent-* intocadas y
// versión de caché atada al contenido.

const plano = existsSync(new URL('../app.js', import.meta.url));
const read = p => readFileSync(new URL('../' + (plano || ['sw.js','boot.js','schema.sql'].includes(p)
  ? p : 'js/' + p), import.meta.url), 'utf8');
const jsonbOrder = v => Array.isArray(v) ? v.map(jsonbOrder)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v)
        .sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))
        .map(k => [k, jsonbOrder(v[k])]))
    : v;

test('1.1 fusión: orden de claves jsonb no crea conflictos en anidados', () => {
  const now = Date.now();
  const st = buildSeed(M);
  const rec = st.recurring[0];
  rec.paidPeriods = { '2026-12': 'pm-dec', '2026-11': 'pm-nov' };
  rec.skippedPeriods = ['2026-10'];
  st.settings.budgets = { gasto: { Comida: 30000, Ocio: 10000 }, ingreso: { Nómina: 1 } };
  st.settings.localHolidays = { '2027-11-15': 'Fiestas', '2027-11-16': 'Fiestas' };
  st.movements[0].link = { type: 'recurring', id: rec.id, period: '2026-12' };
  M.stampStateChanges(M.emptyState(), st, now - 10000);
  const local = M.normalizeState(JSON.parse(JSON.stringify(st)));
  const cloud = M.normalizeState(jsonbOrder(JSON.parse(JSON.stringify(st))));
  assert.deepEqual(M.mergeStates(local, cloud, now).conflicts, []);
  // Y un cambio real dentro de un anidado sí se detecta.
  const cloud2 = M.normalizeState(JSON.parse(JSON.stringify(st)));
  cloud2.settings.budgets.gasto.Comida = 31000;
  cloud2.settingsUpdatedAt = { ...(cloud2.settingsUpdatedAt || {}),
    budgets: (local.settingsUpdatedAt?.budgets || now) + 1000 };
  const r = M.mergeStates(local, cloud2, now);
  assert.equal(r.state.settings.budgets.gasto.Comida, 31000);
});

test('1.2 decideSync: solo marcas del servidor + dirty, sin reloj local', () => {
  const both = { localHasData: true, cloudHasData: true, cloudExists: true };
  // Nube sin moverse desde la base: dirty sube, sin dirty nada. La marca
  // local (reloj del móvil, aunque vaya adelantado) no decide.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 2000, lastSyncedAt: 2000, dirty: true }), 'upload');
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 2000, lastSyncedAt: 2000, dirty: false }), 'none');
  // Nube movida desde la base: baja; con dirty, conflicto (fusión).
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 3000, lastSyncedAt: 2000, dirty: false }), 'download');
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 3000, lastSyncedAt: 2000, dirty: true }), 'conflict');
  // Sin base común: decisión, mande quien mande por reloj.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 3000, lastSyncedAt: 0, dirty: true }), 'needs-decision');
  // Marca del servidor que retrocede (restauración): decisión, no pisar.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 1000, lastSyncedAt: 2000, dirty: true }), 'needs-decision');
  // Parámetros viejos ignorados aunque vengan en la llamada.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 2000, lastSyncedAt: 2000,
    dirty: false, localUpdatedAt: 999999999, now: 1 }), 'none');
});

test('1.2 reloj híbrido: editar tras ver una marca futura la supera', () => {
  const prev = buildSeed(M);
  const future = Date.now() + 86400000;
  M.stampStateChanges(M.emptyState(), prev, future); // otro aparato, reloj mal
  const next = JSON.parse(JSON.stringify(prev));
  next.movements[0].note = 'Editado aquí con la hora bien';
  M.stampStateChanges(prev, next, Date.now());
  assert.ok(next.movements[0].updatedAt > future,
    'la edición causal gana a la marca futura que ya había visto');
  const r = M.mergeStates(next, prev, Date.now());
  assert.equal(r.state.movements.find(m => m.id === next.movements[0].id).note,
    'Editado aquí con la hora bien');
});

test('1.3 nube borrada con sync previa: decisión, no resubida silenciosa', () => {
  assert.equal(decideSync({ localHasData: true, cloudHasData: false,
    cloudExists: false, lastSyncedAt: 2000, dirty: false }), 'cloud-deleted');
  assert.equal(decideSync({ localHasData: true, cloudHasData: false,
    cloudExists: true, lastSyncedAt: 2000, dirty: true }), 'cloud-deleted');
  // Sin sync previa es la primera subida normal.
  assert.equal(decideSync({ localHasData: true, cloudHasData: false,
    cloudExists: false, lastSyncedAt: 0 }), 'upload');
  assert.equal(decideSync({ localHasData: false, cloudHasData: false,
    cloudExists: false, lastSyncedAt: 2000 }), 'none');
  const ui = read('sync-ui.js');
  assert.match(ui, /cloud-deleted/);
});

test('1.4 borrado de cuenta: RPC security definer y hoja de confirmación', async () => {
  const calls = [];
  const storage = { get: () => null, set: () => {}, del: () => {} };
  const client = createSyncClient({ storage, fetchFn: async (url, opts) => {
    calls.push([url, opts?.method]);
    if (url.includes('/auth/v1/token'))
      return { ok: true, status: 200, text: async () => JSON.stringify({
        access_token: 'tok', refresh_token: 'ref', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } }) };
    return { ok: true, status: 200, text: async () => 'null' };
  } });
  await client.signIn('a@b.es', 'password-larga');
  await client.deleteAccount();
  assert.ok(calls.some(([u, m]) => u.includes('/rest/v1/rpc/aine_delete_account') && m === 'POST'));
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  assert.match(schema, /create or replace function public\.aine_delete_account\(\)/);
  assert.match(schema, /security definer/);
  assert.match(schema, /delete from auth\.users where id = auth\.uid\(\)/);
  assert.match(schema, /user_id uuid primary key references auth\.users \(id\) on delete cascade/i,
    'el borrado de la cuenta debe eliminar también su fila de datos en la nube');
  assert.match(schema, /revoke all on function public\.aine_delete_account\(\) from public, anon/);
  assert.match(schema, /grant execute on function public\.aine_delete_account\(\) to authenticated/);
  assert.match(read('sync-ui.js'), /openDeleteAccountSheet/);
  assert.match(read('sync-ui.js'), /Exporta una copia antes si quieres/,
    'la confirmación debe recordar exportar antes del borrado irreversible');
});

test('1.5 cifrado: clave de sesión, IV nuevo, AAD e iter acotado', async () => {
  const st = { movements: [{ id: 'm1', amountCents: 100 }] };
  const session = await createE2ESession('frase larga de prueba');
  const a = await encryptWithSession(session, st);
  const b = await encryptWithSession(session, st);
  assert.notEqual(a.iv, b.iv, 'IV nuevo por subida');
  assert.equal(a.salt, b.salt, 'misma sal de sesión: clave derivada una vez');
  assert.equal(a.aad, 1);
  assert.deepEqual((await unlockState(a, 'frase larga de prueba')).state, st);
  // Manipular iter o versión rompe la autenticación (AAD).
  await assert.rejects(() => unlockState({ ...a, iter: a.iter + 1 }, 'frase larga de prueba'));
  await assert.rejects(() => unlockState({ ...a, iter: 99999999 }, 'frase larga de prueba'),
    /iteraciones|no abre/);
  await assert.rejects(() => unlockState({ ...a, iter: 10 }, 'frase larga de prueba'));
  // Sobre antiguo sin AAD sigue abriendo (compatibilidad).
  const legacy = await encryptState(st, 'frase larga de prueba');
  assert.deepEqual((await unlockState(legacy, 'frase larga de prueba')).state, st);
  // Ofrecerlo al crear la cuenta.
  assert.match(read('sync-ui.js'), /auth-e2e|Activar el cifrado.*recomendado|recomendado.*cifrado/i);
});

test('1.6 tombstones viejos no resucitan filas tras >90 días', () => {
  const now = Date.now();
  const old = now - 200 * 864e5;
  const local = buildSeed(M);
  const cloud = buildSeed(M);
  const victim = cloud.movements[0];
  local.movements = local.movements.filter(m => m.id !== victim.id);
  local.tombstones = [{ c: 'movements', id: victim.id, at: old }];
  victim.updatedAt = old - 1000;
  const r = M.mergeStates(local, cloud, now);
  assert.ok(!r.state.movements.some(m => m.id === victim.id),
    'el borrado antiguo sigue ganando');
  // Y al guardar tampoco se purga.
  const next = JSON.parse(JSON.stringify(local));
  M.stampStateChanges(local, next, now);
  assert.ok((next.tombstones || []).some(t => t.id === victim.id));
});

test('1.7 sw/boot no borran cachés argent-*', () => {
  for (const f of ['sw.js', 'boot.js']) {
    const src = read(f);
    assert.doesNotMatch(src, /startsWith\('argent-'\)|indexOf\('argent-'\)/,
      `${f} no debe borrar argent-*`);
  }
});

test('1.8 versión de caché atada al contenido', async () => {
  const { checkCacheVersion } = await import('./check-cache-version.mjs');
  const r = checkCacheVersion();
  assert.equal(r.ok, true, r.message);
});


test('1.9 código de recuperación sobrevive a subidas cifradas sucesivas', async () => {
  const state = { movements: [{ id: 'm1', amountCents: 1250 }] };
  const passphrase = 'frase de cifrado de prueba';
  const code = generateRecoveryCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}(?:-[A-HJ-NP-Z2-9]{4}){5}$/);
  const session = await createE2ESession(passphrase);
  const first = await encryptWithSession(session, state, code);
  const second = await encryptWithSession(session, { ...state, revision: 2 });
  assert.deepEqual((await unlockState(second, code)).state, { ...state, revision: 2 });
  assert.deepEqual((await unlockState(second, passphrase)).state, { ...state, revision: 2 });
  assert.deepEqual((await unlockState(first, code)).state, state);
});


test('1.10 sync cancela operaciones asíncronas al cambiar de cuenta', () => {
  const ui = read('sync-ui.js');
  assert.match(ui, /const assertCurrentSync = \(\) =>/);
  assert.match(ui, /gen !== syncGeneration \|\| syncClient\.session\?\.user\?\.id !== userId/);
  assert.match(ui, /assertCurrentSync\(\);[\s\S]{0,500}const pushedHash/,
    'la subida comprueba la sesión tras las copias previas');
  assert.match(ui, /await encryptWithSession\(e2eSession, payload\);[\s\S]{0,160}assertCurrentSync\(\);/,
    'la subida vuelve a comprobar después del cifrado');
  assert.match(ui, /assertCurrentSync\(\);[\s\S]{0,400}const before = JSON\.stringify\(getState\(\)\)/,
    'la descarga no sustituye el estado tras cambiar de sesión');
  const decryptAt = ui.indexOf('await unlockState(cloudRaw.data, e2ePassphrase,'); // v251: con sesión reutilizable
  const uploadAt = ui.indexOf('await syncClient.pushCloud(payload,');
  assert.ok(decryptAt >= 0 && ui.indexOf('assertCurrentSync();', decryptAt) > decryptAt,
    'el descifrado no permite continuar con una sesión distinta');
  assert.ok(uploadAt >= 0 && ui.indexOf('assertCurrentSync();', uploadAt) > uploadAt,
    'la respuesta de subida no actualiza metadatos de otra cuenta');
  assert.match(ui, /AINE_SYNC_CANCELLED/);
});


test('1.12 fusión que supera 200.000 tombstones se marca y no se normaliza en silencio', () => {
  const limit = M.LIMITS.MAX_ROWS_PER_COLLECTION;
  const local = M.emptyState(), cloud = M.emptyState();
  const localCount = Math.floor(limit / 2) + 1;
  const cloudCount = limit - localCount + 1;
  local.tombstones = Array.from({ length: localCount },
    (_, i) => ({ c: 'movements', id: `local-deleted-${i}`, at: i + 1 }));
  cloud.tombstones = Array.from({ length: cloudCount },
    (_, i) => ({ c: 'movements', id: `cloud-deleted-${i}`, at: i + 1 }));
  const merged = M.mergeStates(local, cloud);
  assert.equal(merged.state.tombstones.length, limit + 1);
  assert.deepEqual(merged.oversized, ['tombstones'],
    'la fusión debe señalar que la unión supera el límite aunque cada lado sea válido');
  assert.equal(local.tombstones.length, localCount);
  assert.equal(cloud.tombstones.length, cloudCount);
  const ui = read('sync-ui.js');
  assert.match(ui, /La fusión supera el límite seguro/);
  assert.match(ui, /mergeTooLarge/,
    'la sincronización debe pedir elegir una copia y no aplicar la fusión oversized');
});

test('1.11 carga local con más de 200.000 tombstones conserva el estado intacto', () => {
  const raw = M.emptyState();
  raw.movements = [{ id: 'm1', date: '2026-12-01', kind: 'gasto',
    amountCents: 100, accountId: raw.accounts[0].id, category: 'Otros', note: '' }];
  raw.tombstones = Array.from({ length: M.LIMITS.MAX_ROWS_PER_COLLECTION + 1 },
    (_, i) => ({ c: 'movements', id: `deleted-${i}`, at: i + 1 }));
  const loaded = M.normalizeStateWithReport(raw);
  assert.strictEqual(loaded.state, raw,
    'el normalizador debe devolver el estado original, no caer a uno vacío');
  assert.equal(loaded.state.tombstones.length, M.LIMITS.MAX_ROWS_PER_COLLECTION + 1);
  assert.equal(M.droppedTotal(loaded.report), 0);
  assert.deepEqual(loaded.report.oversized, ['tombstones'],
    'la carga debe señalar que la colección se conserva sin normalizar');
  const storeSource = read('store.js');
  assert.match(storeSource, /loaded\.report\.oversized\?\.length/,
    'el almacén debe bloquear guardados y respaldar el original');
  assert.match(storeSource, /'tombstones','entryTombstones','categoryRenames'\]/,
    'un tombstones que no sea lista también requiere revisión');
  const appSource = read('app.js');
  assert.match(appSource, /report\.oversized\?\.length/,
    'los cambios recibidos desde otra pestaña tampoco se aplican en silencio');
  assert.match(appSource, /const malformed =/,
    'una colección con forma incorrecta recibida de otra pestaña requiere revisión');
  assert.match(appSource, /Number\(parsed\.schemaVersion\) > M\.SCHEMA_VERSION/,
    'una versión futura recibida de otra pestaña no debe poder sobrescribirse');
  assert.throws(() => M.importBackup(JSON.stringify(raw)), /demasiado grande/,
    'la importación explícita sigue rechazando copias que superan el límite');
});

});

// ── Origen: tests/v12-resto.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v12-resto.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const existsSync = __imp29;
const buildSeed = __imp33;
// v12 Fases 2-6: flujos, diseño, accesibilidad, código y cierre.
// Comportamiento donde se puede; estructura donde es la única vía.
const M = await import(existsSync(new URL('../app.js', import.meta.url)) ? '../model.js' : '../js/model.js');

const plano = existsSync(new URL('../app.js', import.meta.url));
const read = p => readFileSync(new URL('../' + (plano ? p
  : p.endsWith('.css') ? 'css/' + p
  : p.endsWith('.js') && !p.includes('/') ? 'js/' + p : p), import.meta.url), 'utf8');

test('2 madrugada: effectiveToday con hora de cambio de día', () => {
  const at130 = new Date(2026, 11, 12, 1, 30);
  assert.equal(M.effectiveToday(at130, 0), '2026-12-12');
  assert.equal(M.effectiveToday(at130, 4), '2026-12-11',
    'a la 1:30 con corte a las 4, cerrar el día cierra ayer');
  assert.equal(M.effectiveToday(new Date(2026, 11, 12, 4, 0), 4), '2026-12-12');
  assert.equal(M.effectiveToday(at130, 99), '2026-12-11', 'corte acotado');
  const st = buildSeed(M);
  st.settings.dayCutoffHour = 4;
  st.settings.weeklyContractMinutes = 2400;
  const round = M.normalizeState(JSON.parse(JSON.stringify(st)));
  assert.equal(round.settings.dayCutoffHour, 4);
  assert.equal(round.settings.weeklyContractMinutes, 2400);
  assert.match(read('sheets-dia.js'), /effectiveToday|de madrugada/);
  assert.match(read('view-ajustes.js'), /set-day-cutoff|Hora de cambio de día/);
});

test('2 contrato semanal: resumen de la semana frente al contrato', () => {
  const st = buildSeed(M, '2026-12-11'); // viernes
  st.settings.weeklyContractMinutes = 2400; // 40 h
  const r = M.weeklyContractSummary(st, '2026-12-11');
  assert.equal(r.weekStart, '2026-12-07');
  assert.equal(r.contractMinutes, 2400);
  assert.ok(r.workedMinutes >= 0);
  assert.equal(r.diffMinutes, r.workedMinutes - 2400);
  const sin = buildSeed(M, '2026-12-11');
  assert.equal(M.weeklyContractSummary(sin, '2026-12-11').contractMinutes, null);
  assert.match(read('view-calendario.js'), /weeklyContractSummary|contrato semanal/i);
  assert.match(read('view-ajustes.js'), /set-weekly-contract|Contrato semanal/);
});

test('2 estados con texto y acción; plurales correctos', () => {
  const ui = read('sync-ui.js') + read('view-hoy.js') + read('view-ajustes.js');
  for (const re of [/Sin conexión/, /Cifrado bloqueado/, /dañados|dañado/])
    assert.match(ui, re);
  assert.doesNotMatch(read('sync-ui.js'), /\$\{merged\.changed\} \$\{merged\.changed === 1/);
});

test('3 diseño: tokens, capas, animaciones ≤350 ms, sin overflow', () => {
  const css = read('styles.css');
  assert.match(css, /@layer/);
  for (const token of ['--radius', '--space', '--motion', '--shadow'])
    assert.ok(css.includes(token), `token ${token}`);
  const durations = [...css.matchAll(/(?:transition|animation)[^;{}]*?(\d+)ms/g)]
    .map(m => Number(m[1]));
  assert.ok(durations.every(d => d <= 350),
    `animación >350ms: ${Math.max(...durations)}`);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /prefers-contrast/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /\.check-row/);
});

test('4 accesibilidad: foco devuelto, errores asociados, gesto con alternativa', () => {
  assert.match(read('sheets.js'), /lastFocused|restoreFocus|focus\(\)/);
  assert.match(read('sync-ui.js'), /aria-describedby|role="alert"/);
  // Toda acción de swipe tiene botón ⋯ equivalente (ya en v11, se fija).
  assert.match(read('view-finanzas.js'), /⋯|menu|context/i);
});

test('5 código: migraciones fuera del modelo y presupuestos medidos', async () => {
  assert.ok(existsSync(new URL(plano ? '../migrations.js' : '../js/migrations.js',
    import.meta.url)), 'migrations.js existe');
  const modelLines = ['model.js','model-dinero.js','model-turnos.js','model-pagos.js']
    .reduce((n, f) => n + read(f).split('\n').length, 0); // v316 Fase 4c: fachada + 3 submódulos
  // v248: presupuesto 2200 -> 2500; v256: -> 2600; v257: -> 2700; v299/v300: -> 2950; v301: -> 3300 (marcas por campo/renombres junto a merge/stamp). La fusión por entrada P0
  // (paidPeriods/skippedPeriods/scheduled/bote y ajustes por entrada)
  // vive en model.js junto a mergeStates; extraerla a otro módulo
  // tocaría grafo de imports, ASSETS y dist sin ganar seguridad.
  assert.ok(modelLines < 3620, // v334: fusión de metas por entrada
     // v316: +cabeceras/imports; fusión atómica bote/pago: 3550 -> 3600
     `model.js ${modelLines} líneas`);
  const mig = await import(plano ? '../migrations.js' : '../js/migrations.js');
  assert.equal(typeof mig.importLegacy, 'function');
  // Compatibilidad: importar sigue funcionando igual tras la extracción.
  const st = buildSeed(M);
  const back = M.importBackup(M.exportBackup(st));
  assert.deepEqual(M.assertInvariants(back), []);
});

test('6 cierre: checklist QA y README con líneas reales', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /checklist|QA/i);
  assert.doesNotMatch(readme, /app\.js[^\n]*\b870\b/);
});

});

// ── Origen: tests/v168.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v168.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp4;

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const misc = read('sheets-misc.js');
const dia = read('sheets-dia.js');
const dinero = read('sheets-dinero.js');

test('[texto] v168 · Hoy: tarjetas separadas 14px, ninguna pegada', () => {
  assert.doesNotMatch(ios, /\.home-tiles\{/); // v220: tarjeta bajo Mi dinero fuera
});

test('[texto] v168 · grupos de hoja redondeados como iOS (Añadir y día)', () => {
  assert.match(misc, /<div class="add-grid">/); // v261 rejilla Añadir
  assert.match(misc, /<div class="sheet-group">/); // v261 filas pequeñas
  assert.match(dia, /<div class="sheet-group">\s*<button class="menu-item" id="d-bote">/);
});

test('[texto] v168 · fila de Hoy a 320px sin solape: título en una línea', () => {
  assert.match(ios, /@media \(max-width:360px\)\{\.home-coming-row\{grid-template-columns:30px minmax\(0,1fr\) auto;/);
});

test('[texto] v168 · clon de salida de fila tipado (tsc limpio)', () => {
  assert.match(dinero, /\/\*\* @type \{HTMLElement\|undefined\} \*\/ \(btn\?\.closest\('\.pay-row'\)\)/);
  assert.match(dinero, /\/\*\* @type \{HTMLElement\} \*\/ \(row\.cloneNode\(true\)\)/);
});


test('v168 · merge: mismo bote en dos aparatos no suma las dos patas', () => {
  const mk = (at, cents) => {
    const s = M.emptyState();
    s.accounts = [{ id: 1, name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: '2026-01-01', confirmed: true }];
    M.upsertBote(s, { date: '2026-12-18', amountCents: cents, status: 'cobrado', method: 'efectivo' });
    s.bote[0].updatedAt = at; s.movements.forEach(m => { m.updatedAt = at; });
    return s;
  };
  const r = M.mergeStates(mk(1000, 5000), mk(2000, 6000));
  assert.equal(r.state.bote.length, 1);
  assert.equal(r.state.bote[0].amountCents, 6000);
  assert.deepEqual(r.state.movements.map(m => m.amountCents), [6000]);
});

test('v168 · merge: desapuntar en un aparato no reabre el pago al fusionar', () => {
  const mk = at => {
    const s = M.emptyState();
    s.accounts = [{ id: 2, name: 'Banco', type: 'banco', openingCents: 100000, openingDate: '2026-01-01', confirmed: true }];
    s.recurring = [{ id: 'r1', name: 'Coche', amountCents: 32735, day: 5, accountId: 2, category: 'Coche', paidPeriods: {}, skippedPeriods: {} }];
    M.payRecurring(s, 'r1', '2026-12');
    s.recurring[0].updatedAt = at; s.movements.forEach(m => { m.updatedAt = at; });
    return s;
  };
  const a = mk(1000); const b = mk(1000);
  // v248: desapuntar de verdad deja tombstone del movimiento al
  // guardar (stampStateChanges); sin él, la entrada del otro aparato
  // sobrevive, que es justo el arreglo P0-1 (meses distintos). Tras
  // una sync previa el movimiento es el mismo en ambos (id
  // compartido): el tombstone nombra ese id, aquí los dos ids del
  // montaje sintético.
  const bMovId = b.movements[0].id;
  M.unpayRecurring(b, 'r1', '2026-12'); b.recurring[0].updatedAt = 2000;
  b.tombstones = [{ c: 'movements', id: bMovId, at: 2000 },
    { c: 'movements', id: a.movements[0].id, at: 2000 }];
  const r = M.mergeStates(a, b);
  assert.deepEqual(r.state.recurring[0].paidPeriods, {});
  assert.equal(r.state.movements.length, 0);
});

test('[texto] v168 · chevron AA en claro y blanco en «Cerrar el día»', () => {
  assert.match(ios, /html\[data-theme="light"\]\{[^}]*--chev:#5c5c62/);
  assert.match(ios, /\.add-hero \.chev\{color:inherit\}/);
});

test('[texto] v168 · accesibilidad no anulada por la capa iOS', () => {
  assert.match(ios, /@media \(prefers-contrast:more\)\{:root\{--dim:var\(--contrast-dim\)/);
  assert.match(ios, /@media \(prefers-reduced-transparency:reduce\)\{#tabbar\{background:rgb\(15,15,15\)/); // v234: ya sin cristal siempre
  assert.match(ios, /@media \(forced-colors:active\)\{\.card,#tabbar,\.segmented,\.sheet\{border:1px solid ButtonText\}/);
});

test('[texto] v168 · sin precarga ni caché de módulos muertos', () => {
  const index = read('index.html'); const sw = read('sw.js');
  for (const dead of ['demo.js','design.js','interactions.js','navigation.js','overview.js','profile.js','search.js','symbols.js','types.js','ledger-queue-runner.js']) {
    assert.doesNotMatch(index, new RegExp(`modulepreload" href="${dead}"`), dead);
    assert.doesNotMatch(sw, new RegExp(`'${dead}'`), dead);
  }
});

});

// ── Origen: tests/v178.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v178.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const M = __imp4;
const createStore = __imp7;
// v178: recuperación sin espejo local desde IndexedDB.
// v196 (fase 4): comportamiento con almacenamientos falsos (mismo
// patrón que v196.test.mjs), sin regex sobre store.js/app.js.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function fakeLocal(){
  const map=new Map();
  return {map,get length(){return map.size;},key:i=>[...map.keys()][i]??null,
    getItem:k=>map.has(k)?map.get(k):null,
    setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
}
function fakeIDB(){
  const data=new Map();
  const idb={data,open(){
    const db={objectStoreNames:{contains:n=>n==='auto'},createObjectStore:()=>({}),
      transaction:(_n,mode)=>{
        const writes=new Map(),deletes=new Set();
        const req=v=>{const r={result:v,error:null,onsuccess:null,onerror:null};
          queueMicrotask(()=>r.onsuccess?.());return r;};
        const store={get:k=>req(deletes.has(k)?undefined:writes.has(k)?writes.get(k):data.get(k)),
          put:(v,k)=>{writes.set(k,v);deletes.delete(k);return req(k);},
          delete:k=>{writes.delete(k);deletes.add(k);return req(undefined);}};
        const tx={objectStore:()=>store,oncomplete:null,onerror:null,onabort:null};
        queueMicrotask(()=>{if(mode==='readwrite'){
          for(const k of deletes)data.delete(k);
          for(const [k,v] of writes)data.set(k,v);}tx.oncomplete?.();});
        return tx;},close(){}};
    const r={result:db,error:null,onsuccess:null,onerror:null,onupgradeneeded:null};
    queueMicrotask(()=>{r.onupgradeneeded?.();r.onsuccess?.();});
    return r;}};
  return idb;
}
function savedText(cents){
  const st=M.emptyState(); st.onboarded=true;
  st.accounts[0].openingCents=cents; st.accounts[0].confirmed=true;
  return JSON.stringify(st);
}
async function makeStore({local,idbText}){
  globalThis.localStorage=fakeLocal();
  globalThis.indexedDB=fakeIDB();
  if(local) localStorage.setItem('aine-data-v1',local);
  if(idbText) indexedDB.data.set('aine-data-v1',idbText);
  const store=createStore({onLocalChange:()=>{},notify:()=>{},getTab:()=>'hoy'});
  return store;
}
test('v178: sin espejo local, IndexedDB recupera y no se pisa',async()=>{
  const text=savedText(424242);
  const store=await makeStore({local:null,idbText:text});
  assert.notEqual(store.getState().accounts[0].openingCents,424242);
  await store.initAutoBackups(); await sleep(30);
  assert.equal(store.getState().accounts[0].openingCents,424242);
  assert.equal(store.consumePrimaryRecovery(),true,'recuperación señalada una vez');
  assert.equal(store.consumePrimaryRecovery(),false,'y solo una vez');
  assert.equal(indexedDB.data.get('aine-data-v1'),text,'IndexedDB no se pisó');
  assert.equal(localStorage.getItem('aine-data-v1'),text,'el espejo se rellena');
});
test('v178: con espejo válido no hay recuperación que señalar',async()=>{
  const text=savedText(111111);
  const store=await makeStore({local:text,idbText:text});
  await store.initAutoBackups(); await sleep(30);
  assert.equal(store.getState().accounts[0].openingCents,111111);
  assert.equal(store.consumePrimaryRecovery(),false);
});

});

// ── Origen: tests/v179.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v179.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;

test('v179 · escrituras IndexedDB se serializan y no resucita la antigua', async () => {
  const { createStorageAdapter } = await import('../storage-adapter.js');
  const local = { getItem: () => null, setItem() {}, removeItem() {} };
  let stored = '';
  const started = [];
  let releaseFirst;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const idb = {
    get: async () => stored,
    put: async (_key, text) => {
      started.push(text);
      if (text === 'antiguo') await firstGate;
      stored = text;
    },
  };
  const adapter = createStorageAdapter({ local, idb });
  const first = adapter.write('antiguo');
  const second = adapter.write('nuevo');
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(started, ['antiguo']);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(started, ['antiguo', 'nuevo']);
  assert.equal(stored, 'nuevo');
  assert.equal(adapter.backend(), 'indexedDB');
});

});

// ── Origen: tests/v196.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v196.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp4;
// Fase 4 de la auditoría v192 (aine-v196): datos y robustez.
// 1) cuota de localStorage -> IndexedDB; aviso solo si fallan ambas.
// 2) estado de UI agrupado (ui-state.js) + restauración foco/scroll/
//    valores encapsulada (render-restore.js).
// 3) lint esc(): texto de usuario/importado solo entra en HTML vía esc().
// 4) la sustitución de regex de fuente por comportamiento vive en los
//    archivos convertidos (v176-v192, v195) y en el E2E de geometría.

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- fakes de almacenamiento (mismo patrón que v11-fase1) ---
function fakeLocalStorage() {
  const map = new Map();
  const ls = {
    map, quotaData: false,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem(k, v) {
      if (ls.quotaData && k === 'aine-data-v1') {
        const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
      }
      map.set(k, String(v));
    },
    removeItem: k => map.delete(k),
  };
  return ls;
}
function fakeIndexedDB() {
  const data = new Map();
  const idb = {
    data, abortWrites: false,
    open() {
      const db = {
        objectStoreNames: { contains: n => n === 'auto' },
        createObjectStore: () => ({}),
        transaction: (_name, mode) => {
          const writes = new Map(), deletes = new Set();
          const readK = k => deletes.has(k) ? undefined
            : writes.has(k) ? writes.get(k) : data.get(k);
          const req = value => {
            const r = { result: value, error: null, onsuccess: null, onerror: null };
            queueMicrotask(() => r.onsuccess?.());
            return r;
          };
          const store = {
            get: k => req(readK(k)),
            put: (v, k) => { writes.set(k, v); deletes.delete(k); return req(k); },
            delete: k => { writes.delete(k); deletes.add(k); return req(undefined); },
          };
          const tx = { objectStore: () => store, oncomplete: null, onerror: null, onabort: null };
          queueMicrotask(() => {
            if (mode === 'readwrite' && idb.abortWrites) tx.onabort?.();
            else {
              if (mode === 'readwrite') {
                for (const k of deletes) data.delete(k);
                for (const [k, v] of writes) data.set(k, v);
              }
              tx.oncomplete?.();
            }
          });
          return tx;
        },
        close() {},
      };
      const r = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    },
  };
  return idb;
}
const baseState = () => ({
  version: 2, schemaVersion: 2, onboarded: true,
  accounts: [{ id: 'banco', name: 'Banco', type: 'banco', openingCents: 0,
    openingDate: null, openingBaselineCents: 0, confirmed: true }],
  movements: [], bote: [], shifts: [], recurring: [], scheduled: [], hora: [],
  categories: { gasto: ['Otros'], ingreso: ['Nómina'] }, settings: {},
});
async function makeStore({ seedLocal = true } = {}) {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  if (seedLocal) localStorage.setItem('aine-data-v1', JSON.stringify(baseState()));
  const { createStore } = await import('../store.js');
  const notices = [];
  let changes = 0;
  const store = createStore({
    onLocalChange: () => { changes++; },
    notify: (msg, _undo, opts) => notices.push({ msg, kind: opts?.kind }),
    getTab: () => 'hoy',
  });
  return { store, notices, changes: () => changes };
}
const addMovement = store => {
  store.getState().movements.push({ id: 'm-cuota', date: '2026-12-19', kind: 'gasto',
    amountCents: 123, accountId: 'banco', category: 'Otros', note: 'cuota' });
};

test('v196 · cuota en localStorage: guarda en IndexedDB y no avisa', async () => {
  const { store, notices, changes } = await makeStore();
  await store.initAutoBackups();
  const mirrorBefore = localStorage.getItem('aine-data-v1');
  localStorage.quotaData = true;
  addMovement(store);
  assert.equal(store.save(), true, 'no revierte: IndexedDB aún puede guardar');
  await sleep(30);
  const inIdb = JSON.parse(indexedDB.data.get('aine-data-v1'));
  assert.equal(inIdb.movements[0].id, 'm-cuota', 'el dato nuevo está en IndexedDB');
  assert.equal(localStorage.getItem('aine-data-v1'), mirrorBefore,
    'el espejo local queda como estaba (no se retira ni se pisa a medias)');
  assert.deepEqual(notices, [], 'sin aviso: una de las dos escrituras salió');
  assert.equal(changes(), 1, 'el cambio local se marca una vez');
});

test('v196 · cuota + IndexedDB caído: avisa una vez y el reintento guarda', async () => {
  const { store, notices, changes } = await makeStore();
  await store.initAutoBackups();
  localStorage.quotaData = true;
  indexedDB.abortWrites = true;
  addMovement(store);
  assert.equal(store.save(), true, 'al llamar aún no se sabe si IndexedDB fallará');
  await sleep(30);
  assert.equal(notices.length, 1, 'avisa solo cuando han fallado ambas');
  assert.match(notices[0].msg, /No se ha podido guardar/);
  assert.equal(notices[0].kind, 'error');
  // IndexedDB vuelve: el mismo save() sin cambios nuevos reintenta y
  // vuelve a marcar el cambio (la base no quedó como «guardada»).
  indexedDB.abortWrites = false;
  const before = changes();
  assert.equal(store.save(), true);
  await sleep(30);
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements[0].id, 'm-cuota');
  assert.equal(changes(), before + 1, 'el reintento marca el cambio local');
  assert.equal(notices.length, 1, 'sin segundo aviso');
});

test('v196 · localStorage bien + IndexedDB caído: no avisa (el espejo guardó)', async () => {
  const { store, notices } = await makeStore();
  await store.initAutoBackups();
  indexedDB.abortWrites = true;
  addMovement(store);
  assert.equal(store.save(), true);
  await sleep(30);
  assert.equal(JSON.parse(localStorage.getItem('aine-data-v1')).movements[0].id, 'm-cuota');
  assert.deepEqual(notices, []);
});

test('v196 · cuota antes de que IndexedDB esté listo: queda pendiente y entra al iniciar', async () => {
  const { store, notices } = await makeStore();
  localStorage.quotaData = true;
  addMovement(store);
  assert.equal(store.save(), true);
  await sleep(10);
  assert.deepEqual(notices, [], 'aún no se sabe: no avisar antes de intentarlo');
  await store.initAutoBackups();
  await sleep(10);
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements[0].id, 'm-cuota');
  assert.deepEqual(notices, []);
});

test('v196 · cuota antes de iniciar + IndexedDB caído: avisa al iniciar', async () => {
  const { store, notices } = await makeStore();
  localStorage.quotaData = true;
  indexedDB.abortWrites = true;
  addMovement(store);
  assert.equal(store.save(), true);
  await store.initAutoBackups();
  await sleep(10);
  assert.equal(notices.length, 1);
  assert.match(notices[0].msg, /No se ha podido guardar/);
});

test('v196 · IndexedDB bloqueado (texto no válido) + cuota: save() falla y avisa', async () => {
  const { store, notices } = await makeStore({ seedLocal: false });
  indexedDB.data.set('aine-data-v1', '{roto-no-valido');
  await store.initAutoBackups(); // bloquea el principal: no se pisa lo ilegible
  localStorage.quotaData = true;
  store.getState().onboarded = true;
  assert.equal(store.save(), false, 'sin ninguna vía de guardado, quien llama revierte');
  await sleep(10);
  assert.equal(notices.length, 1);
  assert.equal(indexedDB.data.get('aine-data-v1'), '{roto-no-valido',
    'el texto bloqueado no se sobrescribe');
});

// --- 2) estado de UI agrupado ---
test('v196 · ui-state: un solo objeto, setUI mezcla y rechaza claves desconocidas', async () => {
  const { createUIState, UI_KEYS } = await import('../ui-state.js');
  const { ui, setUI } = createUIState({ tab: 'finanzas', calMonth: '2026-12' });
  assert.equal(ui.tab, 'finanzas');
  assert.equal(ui.finShow, 30);
  assert.deepEqual(ui.finFilter, { accountId: '', category: '', range: 'mes', pendingOnly: false });
  for (const k of ['tab', 'pendingScroll', 'calMonth', 'horaShow', 'finCatKind',
    'finFiltersOpen', 'finFilter', 'finShow', 'finMonth', 'chartSel', 'prevTabIdx',
    'tabScroll', 'pushFrom', 'pushBack', 'popTo', 'subView', 'subAnim', 'subScroll',
    'pushBackSub', 'monthSlide', 'dayRefreshPending', 'skipTypedOnce'])
    assert.ok(UI_KEYS.includes(k), `clave ${k} en el objeto UI`);
  const same = ui;
  assert.equal(setUI({ tab: 'hoy', subView: null }), ui, 'setUI devuelve el mismo objeto');
  assert.equal(ui, same, 'la identidad no cambia: nadie captura una copia vieja');
  setUI(u => ({ finShow: u.finShow + 60 }));
  assert.equal(ui.finShow, 90, 'setUI acepta función sobre el estado fresco');
  setUI({ finFilter: { ...ui.finFilter, category: 'Casa' } });
  assert.equal(ui.finFilter.category, 'Casa');
  assert.throws(() => setUI({ pestana: 'hoy' }), /desconocida/);
  assert.throws(() => setUI(null), TypeError);
  // Dos instancias no comparten el filtro ni el scroll por pestaña.
  const other = createUIState();
  other.ui.finFilter.category = 'X'; other.ui.tabScroll.hoy = 9;
  assert.equal(ui.finFilter.category, 'Casa');
  assert.equal(ui.tabScroll.hoy, undefined);
});

// --- 2) restauración foco/scroll/valores ---
test('v196 · render-restore: captura foco, valores tecleados y scroll', async () => {
  const { captureRenderState } = await import('../render-restore.js');
  const input = { id: 'set-work', value: '7,5' };
  const app = {
    contains: el => el === input || el?.inApp,
    querySelectorAll: () => [input, { id: 'new-category', value: 'Viajes' }],
  };
  const ae = { id: 'set-work', inApp: true, dataset: {}, closest: () => null };
  const snap = captureRenderState({ activeElement: ae, app, scrollY: 321 });
  assert.equal(snap.scrollY, 321);
  assert.equal(snap.focusInputId, 'set-work');
  assert.deepEqual(snap.typed, { 'set-work': '7,5', 'new-category': 'Viajes' });
  // Importar/deshacer: no resucitar valores tecleados.
  const skipped = captureRenderState({ activeElement: ae, app, scrollY: 0, skipTyped: true });
  assert.deepEqual(skipped.typed, {});
  // Botón con data-*: la clave de foco guarda solo los atributos conocidos.
  const btn = { dataset: { action: 'pay', id: 'p"1', period: '2026-12', basura: 'x' },
    closest: () => null };
  const snap2 = captureRenderState({ activeElement: btn, app, scrollY: 0 });
  assert.deepEqual(snap2.focusKey, { action: 'pay', id: 'p"1', period: '2026-12' });
  // Pestaña de la barra y cabecera compacta.
  const tabBtn = { dataset: { tab: 'ajustes' }, closest: sel => sel === '#tabbar' ? {} : null };
  assert.equal(captureRenderState({ activeElement: tabBtn, app, scrollY: 0 }).focusTab, 'ajustes');
  const cb = { dataset: {}, closest: sel => sel === '#compact-bar' ? {} : null };
  assert.equal(captureRenderState({ activeElement: cb, app, scrollY: 0 }).focusCompact, true);
});

test('v196 · render-restore: restaura valores y foco (con caída al título)', async () => {
  const { restoreTypedValues, restoreFocus, focusSelectorFor } =
    await import('../render-restore.js');
  assert.equal(focusSelectorFor({ action: 'pay', id: 'p"1\\x' }),
    '[data-action="pay"][data-id="p\\"1\\\\x"]', 'comillas y barras escapadas en el selector');
  const els = { 'set-work': { id: 'set-work', value: '8' } };
  const app = { contains: el => Object.values(els).includes(el),
    querySelector: () => null };
  const doc = { getElementById: id => els[id] || null, querySelector: () => null };
  assert.equal(restoreTypedValues({ document: doc, app, typed: { 'set-work': '7,5', fuera: 'x' } }), 1);
  assert.equal(els['set-work'].value, '7,5');
  // Foco a un campo que sigue existiendo.
  let focused = null;
  els['set-work'].focus = opts => { focused = opts; };
  const snap = { focusInputId: 'set-work', focusKey: null, focusTab: null,
    focusCompact: false, activeWasBody: false };
  assert.equal(restoreFocus({ document: doc, app, snapshot: snap }), els['set-work']);
  assert.deepEqual(focused, { preventScroll: true });
  // El control desapareció: foco al H1 (tabIndex -1), no al body.
  const h1 = { focus() { this.hit = true; } };
  const doc2 = { getElementById: () => null,
    querySelector: sel => sel.includes('h1') ? h1 : null };
  const gone = { focusInputId: null, focusKey: { action: 'pay', id: 'p1' },
    focusTab: null, focusCompact: false, activeWasBody: false };
  assert.equal(restoreFocus({ document: doc2, app, snapshot: gone }), h1);
  assert.equal(h1.tabIndex, -1); assert.equal(h1.hit, true);
  // Con hoja abierta o foco en body no se toca nada.
  assert.equal(restoreFocus({ document: doc, app, snapshot: snap, hasSheet: true }), null);
  assert.equal(restoreFocus({ document: doc, app,
    snapshot: { ...snap, activeWasBody: true } }), null);
});

test('v196 · render-restore: scroll de pestaña, subpantalla, misma página y destino', async () => {
  const { scrollAfterPaint, scrollAfterRestore } = await import('../render-restore.js');
  const calls = [];
  const win = { scrollTo: (...a) => calls.push(a) };
  const raf = fn => { calls.push(['raf']); fn(); };
  assert.equal(scrollAfterPaint({ window: win, requestAnimationFrame: raf,
    tabChanged: true, tabScrollY: 480, subAnim: null, subScroll: 0 }), 'tab');
  assert.deepEqual(calls, [[0, 480]]);
  calls.length = 0;
  assert.equal(scrollAfterPaint({ window: win, requestAnimationFrame: raf,
    tabChanged: false, tabScrollY: 0, subAnim: 'pop', subScroll: 222 }), 'sub');
  assert.deepEqual(calls, [[0, 222], ['raf'], [0, 222]],
    'pop vuelve al scroll guardado y el rAF gana al repintado');
  calls.length = 0;
  assert.equal(scrollAfterPaint({ window: win, requestAnimationFrame: raf,
    tabChanged: false, tabScrollY: 0, subAnim: 'push', subScroll: 222 }), 'sub');
  assert.deepEqual(calls, [[0, 0], ['raf'], [0, 0]], 'push empieza arriba');
  calls.length = 0;
  assert.equal(scrollAfterRestore({ window: win, document: { getElementById: () => null },
    snapshot: { scrollY: 333 }, sameTab: true, pendingScroll: null,
    reducedMotion: () => false }), 'same');
  assert.deepEqual(calls, [[{ top: 333, behavior: 'instant' }]]);
  let intoView = null;
  const target = { scrollIntoView: opts => { intoView = opts; } };
  assert.equal(scrollAfterRestore({ window: win,
    document: { getElementById: id => id === 'fin-pagos' ? target : null },
    snapshot: { scrollY: 333 }, sameTab: false, pendingScroll: 'fin-pagos',
    reducedMotion: () => true }), 'pending');
  assert.deepEqual(intoView, { behavior: 'instant', block: 'start' });
  assert.equal(scrollAfterRestore({ window: win, document: { getElementById: () => null },
    snapshot: { scrollY: 0 }, sameTab: true, pendingScroll: null,
    reducedMotion: () => false }), 'none');
});

// --- 3) lint esc() ---
// Archivos servidos: los de ASSETS en sw.js (invariante, no comportamiento).
const servedJs = () => {
  const sw = read('sw.js');
  const assets = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1]
    .matchAll(/'([a-z0-9-]+\.js)'/g)].map(m => m[1]);
  return [...new Set(assets)];
};
// Extrae TODAS las interpolaciones ${...} de una línea (también las
// anidadas dentro de otra plantilla), con llaves equilibradas.
function interpolations(line) {
  const out = [];
  for (let i = 0; i + 1 < line.length; i++) {
    if (line[i] !== '$' || line[i + 1] !== '{') continue;
    let depth = 1, j = i + 2;
    while (j < line.length && depth > 0) {
      if (line[j] === '{') depth++;
      else if (line[j] === '}') depth--;
      j++;
    }
    if (depth === 0) out.push(line.slice(i + 2, j - 1));
  }
  return out;
}
// Quita los tramos esc(...) equilibrados: lo que queda es salida en crudo.
function stripEsc(expr) {
  let out = '', i = 0;
  while (i < expr.length) {
    const m = expr.slice(i).match(/\besc\s*\(/);
    if (!m) { out += expr.slice(i); break; }
    out += expr.slice(i, i + m.index);
    let depth = 1, j = i + m.index + m[0].length;
    while (j < expr.length && depth > 0) {
      if (expr[j] === '(') depth++;
      else if (expr[j] === ')') depth--;
      j++;
    }
    out += 'ESC';
    i = j;
  }
  return out;
}
// Quita las plantillas anidadas `...`: sus interpolaciones se comprueban
// por separado, así la expresión exterior solo se juzga por lo suyo.
function stripTemplates(expr) {
  let out = '', i = 0;
  while (i < expr.length) {
    if (expr[i] !== '`') { out += expr[i++]; continue; }
    i++;
    let depth = 0;
    while (i < expr.length) {
      if (expr[i] === '$' && expr[i + 1] === '{') { depth++; i += 2; continue; }
      if (expr[i] === '}' && depth > 0) { depth--; i++; continue; }
      if (expr[i] === '`' && depth === 0) { i++; break; }
      i++;
    }
    out += 'TPL';
  }
  return out;
}
// Campos que pueden traer texto de la persona o de una importación/sync.
// Salir en crudo en una plantilla HTML está prohibido: esc() o nada.
// (fecha/hora/periodo/tipo también: aunque la normalización los valida,
// la defensa en el punto de pintado no depende de eso.)
const USER_FIELD = /\.(?:name|note|category|email|municipality|accountName|id|date|period|type|kind|status|level|method|start|end|start2|end2|label|title|text|message|msg)\b/;
// Contextos que no son HTML: claves internas, selectores, comparaciones,
// argumentos de formateadores/toast/announce (escapan o van a textContent)
// y búsquedas en mapas de etiquetas. Se reconocen por forma, no por línea.
function isSafeContext(expr, line) {
  const e = stripTemplates(stripEsc(expr)).trim();
  if (!USER_FIELD.test(e)) return true;
  // Solo condición: el campo decide y las ramas no lo pintan.
  let q = -1; for (let i = 0; i < e.length; i++)
    if (e[i] === '?' && e[i + 1] !== '.' && e[i + 1] !== '?' && e[i - 1] !== '?') { q = i; break; }
  if (q > 0 && !USER_FIELD.test(e.slice(q + 1))) return true;
  // Comparación pura (aria-pressed y similares): sale true/false.
  if (/===|!==/.test(e) && !e.includes('+')) return true;
  // Índice de mapa/lista de etiquetas: sale la etiqueta, no el campo.
  if (/\}\[/.test(e) || /^\[[^\]]*\]\[/.test(e)) return true;
  // Claves/firmas internas y texto plano que se escapa al pintar o va a
  // textContent (pendingItems.text no se pinta: solo busca la acción).
  if (/overdueSig|announceKey|vencidoKeys/.test(line)) return true;
  if (/\.join\('\|'\)|firma interna/.test(line)) return true; // firma de caché, no DOM
  if (/^\s*text:/.test(line)) return true;
  if (/^(?:!|typeof\s)/.test(e) && !e.includes('?')) return true;
  // Argumento de una función que formata/escapa/no pinta HTML.
  if (/^(?:M\.\w+|fmtDate|monthName|capFirst|dias|icon|Number|String|Math\.\w+|accountOptions|categoryOptions|colOptions|holidayName|freqLabel|TYPE_LABEL|TYPE_SHORT|typeLabelFor|compactTime|relDate|dateText|match|esc|field|signField|header|openSheet|openContextMenu|amountKeypadHTML)\b/.test(e)
      && !/^\w+\([^)]*\)\s*\+/.test(e)) return true;
  // Clave de mapa/conjunto o texto de búsqueda: no llega al DOM.
  if (/(?:new Set|new Map|\.get\(|\.has\(|match\(|normalizeText|startsWith|includes\()/.test(line)) return true;
  // Selector CSS (no HTML): no inyecta marcado; el foco escapa comillas
  // en render-restore.focusSelectorFor (con test).
  if (/querySelector|closest\(|\$\(`/.test(line)) return true;
  // textContent/announce/toast: toast escapa msg y etiqueta, announce va
  // a textContent y el msg de dispatch termina en toast.
  if (/\.textContent\s*=|\bannounce\(|\btoast\(|\bmsg:/.test(line)) return true;
  return false;
}
test('v196 · lint esc(): ningún campo de usuario/importado sale en crudo en plantillas', () => {
  const offenders = [];
  for (const file of servedJs()) {
    if (['model.js', 'model-dinero.js', 'model-turnos.js', 'model-pagos.js', 'migrations.js', 'sync.js', 'crypto.js', 'holidays.js',
      'home-model.js', 'import-csv.js', 'store.js', 'storage-adapter.js',
      'dispatch.js', 'diagnostics.js', 'constants.js', 'boot.js', 'theme-boot.js',
      'ledger-observe.js', 'ledger-sync-observer.js', 'ledger-rollout.js',
      'ledger-rollout-store.js', 'ledger-capabilities.js', 'ledger-queue.js',
      'ui-state.js', 'render-restore.js'].includes(file)) continue; // no pintan HTML
    read(file).split('\n').forEach((line, idx) => {
      for (const expr of interpolations(line))
        if (!isSafeContext(expr, line))
          offenders.push(`${file}:${idx + 1} \${${expr.trim().slice(0, 90)}}`);
    });
  }
  assert.deepEqual(offenders, [],
    'texto de usuario/importado sin esc():\n' + offenders.join('\n'));
});

test('v196 · lint esc(): sin innerHTML/insertAdjacentHTML con datos y textContent sin esc()', () => {
  for (const file of servedJs()) {
    const src = read(file);
    assert.doesNotMatch(src, /insertAdjacentHTML|document\.write|outerHTML\s*=/, file);
    // textContent y setAttribute ya son seguros: esc() ahí enseñaría «&amp;».
    for (const [i, line] of src.split('\n').entries()) {
      if (/\.textContent\s*=/.test(line))
        assert.doesNotMatch(line, /\besc\(/, `${file}:${i + 1} esc() en textContent`);
      if (/setAttribute\(/.test(line))
        assert.doesNotMatch(line, /\besc\(/, `${file}:${i + 1} esc() en setAttribute`);
    }
  }
});

test('v196 · vistas con datos hostiles: el payload nunca sale sin escapar', async () => {
  const { createViewHoy } = await import('../view-hoy.js');
  const { createViewCalendario } = await import('../view-calendario.js');
  const { createViewFinanzas } = await import('../view-finanzas.js');
  const { createViewAjustes } = await import('../view-ajustes.js');
  const PAY = '"><svg onload=alert(1)>';
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01';
    a.name = PAY; });
  const today = M.todayStr();
  st.movements = [{ id: PAY, date: today, kind: 'gasto', amountCents: 100,
    category: PAY, accountId: st.accounts[0].id, note: PAY }];
  st.recurring = [{ id: PAY, name: PAY, amountCents: 100, kind: 'gasto', day: 5,
    category: PAY, accountId: st.accounts[0].id, paidPeriods: {}, skippedPeriods: [] }];
  st.scheduled = [{ id: PAY, name: PAY, date: M.addDays(today, -1), amountCents: 100,
    kind: 'gasto', category: PAY, accountId: st.accounts[0].id }];
  st.categories = { gasto: [PAY], ingreso: [PAY] };
  st.settings.municipality = PAY;
  st.settings.localHolidays = { [today]: PAY };
  const header = (title, opts = {}) => `<header><h1>${title}</h1></header>`;
  const base = {
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => `<div>${l}${i}</div>`, header,
    holidaysForYear: () => [[today, PAY]], holidayName: () => PAY,
    vacMode: () => 'naturales', vacUsedCount: () => 0,
    today: () => today, clampPeriod: p => p,
    dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
    getCalMonth: () => today.slice(0, 7), setCalMonth: () => {}, getHoraShow: () => 8,
    getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
    prefs: {}, corrupt: {}, safeGet: () => null,
    syncStatusText: () => PAY, syncClient: { session: { user: { email: PAY } } },
    localHolidayEntries: () => [[today, PAY]], readHistory: () => [{ at: today, label: PAY }],
    readErrorLog: () => [], gesturesOff: () => false, autoBackupInfo: () => ({ rows: [] }),
    e2eState: () => 'off', ledgerObservationText: () => '', hasLegacyCopy: () => false,
    getSubView: () => null,
  };
  const views = {
    hoy: createViewHoy({ ...base, save: () => true, toast: () => {},
      fmtSignedEUR: (c, sg) => c ? `${sg}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
      setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
      openDaySheet: () => {}, swipeRow: inner => inner, syncAlertState: () => ({}) }).renderHoy(),
    calendario: createViewCalendario({ ...base,
      dayCell: d => `<button>${Number(d.slice(8))}</button>` }).renderCalendario(),
    finanzas: createViewFinanzas({ ...base,
      categorySummaryRows: () => [{ category: PAY, totalCents: 100 }],
      freqLabel: () => 'Día 5', fmtSignedEUR: (c, s) => M.fmtEUR(c),
      getFinMonth: () => today.slice(0, 7), getFinCatKind: () => 'gasto',
      monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
      swipeRow: inner => inner, getFinShow: () => 120,
      getFinFiltersOpen: () => true }).renderFinanzas(),
    ajustes: createViewAjustes(base).renderAjustes(),
    ajustesTurnos: createViewAjustes({ ...base, getSubView: () => 'turnos' }).renderAjustes(),
    ajustesCuenta: createViewAjustes({ ...base, getSubView: () => 'cuenta' }).renderAjustes(),
    ajustesAvanzado: createViewAjustes({ ...base, getSubView: () => 'avanzado' }).renderAjustes(),
  };
  for (const [name, html] of Object.entries(views)) {
    assert.ok(!html.includes(PAY), `${name}: payload en crudo`);
    assert.ok(!html.includes('<svg onload'), `${name}: svg inyectado`);
  }
});

test('v196 · versión aine-v196 y módulos nuevos en ASSETS + modulepreload', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  for (const mod of ['ui-state.js', 'render-restore.js']) {
    assert.ok(servedJs().includes(mod), `${mod} en ASSETS de sw.js`);
    assert.match(read('index.html'),
      new RegExp(`rel="modulepreload" href="${mod}"`), `${mod} precargado`);
  }
});

});

// ── Origen: tests/v208.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v208.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp4;
const createSyncUI = __imp19;
const encryptState = __imp20;
const decryptState = __imp21;
// v208 · Fase 1 del prompt v207: fallos pendientes de la auditoría
// v206/v207. Seq E2E quemado antes de subir, contaminación E2E entre
// cuentas, copia vieja importada que ganaba a la nube, ediciones
// durante la copia previa de sync y hojas que cerraban como guardado
// cuando save() fallaba. Conductual con fetch/localStorage falsos,
// como fase0-p0; sin tocar Supabase real.

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLOUD_AT = '2026-12-11T10:00:00.000Z';
const CLOUD_MS = Date.parse(CLOUD_AT);

const stateWith = id => {
  const st = M.emptyState();
  st.onboarded = true;
  st.movements.push({ id, date: '2026-12-02', kind: 'gasto', amountCents: 50,
    accountId: 'banco', category: 'Otros', note: id });
  return st;
};
const fakeEl = () => ({
  value: '', textContent: '', innerHTML: '', hidden: false, dataset: {},
  classList: { add() {}, remove() {}, toggle() {} },
  addEventListener() {}, click() { this.onclick?.(); },
});
const fakeSheet = () => {
  const byId = new Map();
  return {
    querySelector(sel) {
      if (!byId.has(sel)) byId.set(sel, fakeEl());
      return byId.get(sel);
    },
    querySelectorAll() { return []; },
  };
};

// SyncUI con sesión y nube falsas. fetchImpl puede interceptar
// escrituras; por defecto GET devuelve cloudData y PATCH/POST ok.
function makeSync({ meta = {}, userId = 'u1', cloudData = null, local,
  fetchImpl = null, saveAutoBackup = null }) {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
    key: i => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  mem.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'tok', refresh_token: 'ref',
    expires_at: Date.now() + 3600_000, user: { id: userId, email: 'a@b.es' } }));
  mem.set('aine-sync-meta-v1', JSON.stringify(meta));
  globalThis.document = { activeElement: null, querySelector: () => null };
  const calls = [], sheets = [], backups = [];
  let state = local;
  globalThis.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method, url, body });
    if (fetchImpl) {
      const r = await fetchImpl({ method, url, body, calls });
      if (r) return r;
    }
    const data = method === 'GET'
      ? (cloudData ? [{ data: cloudData, updated_at: CLOUD_AT }] : [])
      : [{ updated_at: '2026-12-12T10:00:00.000Z' }];
    return { ok: true, status: 200, text: async () => JSON.stringify(data) };
  };
  const ui = createSyncUI({
    getState: () => state, setState: next => { state = next; },
    save: () => true, ensureStateShape: st => st,
    saveAutoBackup: saveAutoBackup || (async text => { backups.push(text); }),
    isCorruptDecisionPending: () => false, getTab: () => 'hoy',
    render: () => {}, toast: () => {}, field: (l, i) => i,
    openSheet: (html, fn) => sheets.push({ html, binder: fn }),
    closeSheet: () => {}, clearUndo: () => {}, setSkipTypedOnce: () => {},
  });
  return { ui, calls, sheets, backups, getState: () => state,
    writes: () => calls.filter(c => c.method !== 'GET') };
}
const choose = async (sheets, id) => {
  const sheet = fakeSheet();
  sheets[sheets.length - 1].binder(sheet);
  await sheet.querySelector(id).onclick();
};

test('v208 · seq E2E: una subida fallida no quema el seq ni finge replay', async () => {
  const pass = 'frase de prueba larga';
  const cloudState = { ...stateWith('cloud'), syncSeq: 5 };
  const envelope = await encryptState(cloudState, pass, 'ABCD-EFGH-JKLM-NPQR');
  let patches = 0, uploaded = null;
  const { ui, sheets, writes } = makeSync({
    meta: { userId: 'u1', e2e: true, e2eSyncSeqMax: 5,
      lastSyncedAt: CLOUD_MS, dirty: true, localUpdatedAt: 1 },
    cloudData: envelope, local: stateWith('local'),
    fetchImpl: ({ method, body }) => {
      if (method === 'GET') return null;
      patches++;
      if (patches === 1)
        return { ok: false, status: 403, text: async () => '{"message":"forbidden"}' };
      uploaded = body.data;
      return null;
    },
  });
  await ui.runSync('manual'); // bloqueado: pide la frase
  assert.match(sheets.at(-1).html, /Desbloquear tus datos cifrados/);
  const unlock = fakeSheet();
  sheets.at(-1).binder(unlock);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 && patches < 1; i++) await sleep(50);
  assert.equal(patches, 1, 'la primera subida se intentó y falló');
  await sleep(100);
  assert.equal(ui.syncMeta().e2eSyncSeqMax, 5,
    'el seq no se quema antes de que la subida exista en la nube');
  const sheetsBefore = sheets.length;
  await ui.runSync('manual');
  assert.ok(!sheets.slice(sheetsBefore).some(s => /copia antigua/.test(s.html)),
    'sin falso aviso de replay tras el fallo');
  assert.equal(patches, 2, 'el reintento sube');
  assert.equal(ui.syncMeta().e2eSyncSeqMax, 6, 'el seq se sella tras subir');
  const opened = await decryptState(uploaded, pass);
  assert.equal(opened.syncSeq, 6);
  assert.equal(opened.movements[0].id, 'local');
  assert.ok(uploaded.rec, 'el código de recuperación se conserva');
  assert.equal(writes().length, 2);
});

test('v208 · otra cuenta no hereda cifrado, seq ni oferta de la anterior', async () => {
  const { ui, sheets, writes } = makeSync({
    meta: { userId: 'uA', e2e: true, e2eSyncSeqMax: 9, lastSyncedAt: 123,
      dirty: true, e2eOfferPending: true },
    userId: 'uB', cloudData: stateWith('cloud'), local: stateWith('local'),
  });
  await ui.runSync('manual');
  assert.match(sheets.at(-1).html, /¿Qué datos mandan\?/,
    'sin base común con la cuenta nueva: decide la persona');
  assert.doesNotMatch(sheets.at(-1).html, /dejó de estar cifrada/);
  assert.equal(ui.syncMeta().e2e, false, 'el cifrado de A no se aplica a B');
  assert.equal(ui.syncMeta().e2eSyncSeqMax, 0);
  assert.equal(ui.syncMeta().e2eOfferPending, false);
  await choose(sheets, '#sync-choose-device');
  const [write] = writes();
  assert.equal(write.body.data.movements[0].id, 'local');
  assert.equal(write.body.data.ct, undefined, 'sube en claro: nada heredado cifra por B');
  assert.equal(write.body.data.rec, undefined, 'sin código de recuperación heredado');
});

test('v208 · importar una copia vieja no gana a la nube sin decidir', async () => {
  const { ui, sheets, writes, backups } = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS, dirty: true,
      localUpdatedAt: 5, pendingImportDecision: true },
    cloudData: stateWith('cloud'), local: stateWith('importado-viejo'),
  });
  await ui.runSync('manual');
  assert.match(sheets.at(-1).html, /¿Qué datos mandan\?/,
    'aunque la nube sea la base conocida, la copia importada pregunta');
  assert.deepEqual(writes(), [], 'nada sube antes de decidir');
  await choose(sheets, '#sync-choose-device');
  assert.equal(writes().length, 1, 'al elegir este aparato, sube');
  assert.match(backups.join(''), /cloud/, 'la nube quedó en la copia previa');
  assert.equal(ui.syncMeta().pendingImportDecision, false,
    'la decisión consume la marca de importado');
  // La hoja de importar no sella la copia como edición nueva y avisa
  // a sync para que pregunte en vez de ganar en silencio.
  assert.match(src('sheets-misc.js'), /saveDurable\(\{ stamp: false \}\)/, 'v281: importar espera durable sin sellar');
  assert.match(src('sheets-misc.js'), /markImportedState\?\.\(\)/);
  assert.match(src('app.js'), /markImportedState/);
});

test('v321 · hash distinto sin dirty fusiona y copia importada sube a nube vacía', async () => {
  const stuck = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: stateWith('cloud'), local: stateWith('local'),
  });
  await stuck.ui.runSync('manual');
  assert.equal(stuck.writes().length, 1,
    'hash distinto con base común no queda atascado en none');
  assert.deepEqual(stuck.getState().movements.map(m => m.id).sort(),
    ['cloud', 'local'], 'la salida es fusionar, no elegir copia a ciegas');

  const imported = makeSync({
    meta: { userId: 'u1', lastSyncedAt: 0, dirty: true,
      localUpdatedAt: 5, pendingImportDecision: true },
    cloudData: null, local: stateWith('importado'),
  });
  await imported.ui.runSync('manual');
  assert.equal(imported.writes().length, 1,
    'sin datos en la nube es primera subida, no bucle de redecisión');
  assert.equal(imported.calls.filter(c => c.method === 'GET').length, 1);
  assert.equal(imported.ui.syncMeta().pendingImportDecision, false);
});

test('v208 · edición durante la copia previa de descarga no se pisa', async () => {
  const local = stateWith('local');
  let uiRef = null, edited = false;
  const made = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS - 1000, dirty: false },
    cloudData: stateWith('cloud'), local,
    saveAutoBackup: async () => {
      if (edited) return;
      edited = true;
      local.movements.push({ id: 'edit', date: '2026-12-03', kind: 'gasto',
        amountCents: 75, accountId: 'banco', category: 'Otros', note: 'edit' });
      uiRef.syncClient.setMeta({ dirty: true, localUpdatedAt: Date.now() });
    },
  });
  uiRef = made.ui;
  await made.ui.runSync('manual');
  assert.equal(made.getState(), local, 'la descarga no sustituye lo editado en vuelo');
  assert.deepEqual(made.getState().movements.map(m => m.id), ['local', 'edit']);
  assert.deepEqual(made.writes(), [], 'nada se subió pisando la edición');
  await sleep(700); // el reintento redecide y fusiona sin perder la edición
  assert.ok(made.getState().movements.some(m => m.id === 'edit'),
    'la edición sobrevive a la redecisión');
});

test('v208 · edición durante la copia previa de fusión no se pisa', async () => {
  const local = stateWith('local');
  let uiRef = null, edited = false;
  const made = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS - 1000, dirty: true,
      localUpdatedAt: 5 },
    cloudData: stateWith('cloud'), local,
    saveAutoBackup: async () => {
      if (edited) return;
      edited = true;
      local.movements.push({ id: 'edit', date: '2026-12-03', kind: 'gasto',
        amountCents: 75, accountId: 'banco', category: 'Otros', note: 'edit' });
      uiRef.syncClient.setMeta({ dirty: true, localUpdatedAt: Date.now() });
    },
  });
  uiRef = made.ui;
  await made.ui.runSync('manual');
  assert.equal(made.getState(), local, 'la fusión vieja no sustituye lo editado');
  assert.deepEqual(made.writes(), [], 'la fusión sin la edición no se sube');
  await sleep(700);
  assert.ok(made.getState().movements.some(m => m.id === 'edit'));
  assert.ok(made.getState().movements.some(m => m.id === 'cloud'),
    'la redecisión fusiona con la edición incluida');
});

test('v208 · la hoja no cierra como guardado si dispatch/save falla', async () => {
  const { createSheetsDinero } = await import('../sheets-dinero.js');
  let closes = 0, dispatchOk = false, sheetHtml = '', binder = null;
  const state = stateWith('local');
  const dinero = createSheetsDinero({
    getState: () => state, toast: () => {},
    dispatch: () => dispatchOk,
    openSheet: (html, fn) => { sheetHtml = html; binder = fn; },
    closeSheet: () => { closes++; }, openSheetAfterClose: () => {},
    amountKeypadHTML: () => '', bindAmountKeypad: () => ({ cents: () => 100, setSource() {} }),
    field: (l, i) => i, signField: () => '', accountOptions: () => '',
    categoryOptions: () => '', renameCategoryEverywhere: () => {},
    deleteCategoryReassignEverywhere: () => {}, recurringStart: () => '2026-12',
    today: () => '2026-12-19', getFinMonth: () => '2026-12',
    openBoteSheet: () => {}, openContextMenu: () => {},
  });
  dinero.openMovementSheet(null, 'gasto');
  assert.match(sheetHtml, /Nuevo gasto/);
  const sheet = fakeSheet();
  binder(sheet);
  sheet.querySelector('#m-date').value = '2026-12-19';
  sheet.querySelector('#m-account').value = 'banco';
  sheet.querySelector('#m-category').value = 'Otros';
  sheet.querySelector('#m-save').onclick();
  assert.equal(closes, 0, 'con save() fallido la hoja sigue abierta con lo tecleado');
  dispatchOk = true;
  sheet.querySelector('#m-save').onclick();
  assert.equal(closes, 1, 'guardando bien, cierra como siempre');
  // Ninguna hoja de día/dinero cierra en línea suelta tras dispatch:
  // el cierre va condicionado al resultado (patrón de importar CSV).
  for (const f of ['sheets-dia.js', 'sheets-dinero.js'])
    assert.doesNotMatch(src(f), /^\s+closeSheet\(\);$/m,
      `${f}: cierre sin condicionar a que guardar haya ido bien`);
});

});

// ── Origen: tests/v219-core.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v219-core.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const existsSync = __imp29;
const readFileSync = __imp3;
const statSync = __imp34;
const vm = __imp35;
const M = __imp4;
// v219 core (A4/D/E/F-propuestas): sin CSS/vistas/hojas/versión.
// A4 reloj, D1 sellado por tocadas + debounce IDB, D2 merge/normalize,
// D3 aviso de espejo (hook), E1 muertos seguros, E2 CI, E4 ASSETS,
// F propuestas sin ejecutar. Cifras y formato de datos intactos.

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const exists = f => existsSync(new URL('../' + f, import.meta.url));
const clone = x => JSON.parse(JSON.stringify(x));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NOW = Date.UTC(2026, 11, 20, 12);
const H = 36e5;
const mv = (note, updatedAt, id = 'm1') => ({ id, date: '2026-12-01',
  kind: 'gasto', category: 'Comida', accountId: 'banco',
  amountCents: 100, note, updatedAt });
const st = rows => { const s = M.emptyState(); s.movements = rows; return s; };

// ---------- A4 · reloj: 12h/now y desempate stamp vs recorte ----------
test('v219 A4 · +12/+23/+24 ganan a now; +36 recortado pierde sin conflicto', () => {
  for (const h of [12, 23, 24]) {
    const r = M.mergeStates(st([mv('now', NOW)]), st([mv('futuro', NOW + h * H)]), NOW);
    assert.equal(r.state.movements[0].note, 'futuro', `+${h}h dentro de tolerancia`);
    assert.equal(r.conflicts.length, 0, `+${h}h sin conflicto`);
    const rev = M.mergeStates(st([mv('futuro', NOW + h * H)]), st([mv('now', NOW)]), NOW);
    assert.equal(rev.state.movements[0].note, 'futuro', `+${h}h conmutativo`);
  }
  const r = M.mergeStates(st([mv('now', NOW)]), st([mv('futuro', NOW + 36 * H)]), NOW);
  assert.equal(r.state.movements[0].note, 'now', '+36h recortado no gana a now');
  assert.equal(r.conflicts.length, 0, '+36h: desempate, no conflicto espurio');
  assert.ok(r.state.movements[0].updatedAt <= NOW + 24 * H);
  const rev = M.mergeStates(st([mv('futuro', NOW + 36 * H)]), st([mv('now', NOW)]), NOW);
  assert.equal(rev.state.movements[0].note, 'now', '+36h conmutativo');
  assert.equal(rev.conflicts.length, 0);
  // Empate real en now con contenido distinto: conflicto, como siempre.
  const tie = M.mergeStates(st([mv('a', NOW)]), st([mv('b', NOW)]), NOW);
  assert.equal(tie.conflicts.length, 1, 'empate now/now sigue preguntando');
});

test('v219 A4 · edición causal tras ver +12/+23/+24/+36 gana determinista', () => {
  for (const h of [12, 23, 24, 36]) {
    const prev = st([mv('antes', NOW + h * H)]);
    const next = clone(prev);
    next.movements[0].note = 'editada';
    M.stampStateChanges(prev, next, NOW);
    for (const [a, b] of [[next, prev], [prev, next]]) {
      const r = M.mergeStates(clone(a), clone(b), NOW);
      assert.equal(r.state.movements[0].note, 'editada', `causal +${h}h`);
      assert.equal(r.conflicts.length, 0, `causal +${h}h sin conflicto`);
    }
  }
});

test('v219 A4 · tombstone y ajustes con el mismo desempate', () => {
  // Tombstone +36 no borra una edición de now; tombstone now sí borra
  // la fila +36 recortada; borrado causal tras ver +36 sí borra.
  const cloud = st([]); cloud.tombstones = [{ c: 'movements', id: 'm1', at: NOW + 36 * H }];
  assert.equal(M.mergeStates(st([mv('now', NOW)]), cloud, NOW).state.movements.length, 1);
  const cloud2 = st([]); cloud2.tombstones = [{ c: 'movements', id: 'm1', at: NOW }];
  assert.equal(M.mergeStates(st([mv('futuro', NOW + 36 * H)]), cloud2, NOW).state.movements.length, 0);
  const prev = st([mv('antes', NOW + 36 * H)]);
  const next = clone(prev); next.movements = [];
  M.stampStateChanges(prev, next, NOW);
  assert.equal(M.mergeStates(clone(next), clone(prev), NOW).state.movements.length, 0,
    'borrado causal tras +36');
  // Ajustes: +36 pierde contra now; edición causal tras +36 gana.
  const a = M.emptyState(); a.settings.municipality = 'now';
  a.settingsUpdatedAt = { municipality: NOW };
  const b = M.emptyState(); b.settings.municipality = 'futuro';
  b.settingsUpdatedAt = { municipality: NOW + 36 * H };
  const r = M.mergeStates(clone(a), clone(b), NOW);
  assert.equal(r.state.settings.municipality, 'now');
  assert.equal(r.conflicts.length, 0);
  const edited = clone(b); edited.settings.municipality = 'editada';
  M.stampStateChanges(b, edited, NOW);
  const r2 = M.mergeStates(clone(edited), clone(b), NOW);
  assert.equal(r2.state.settings.municipality, 'editada');
  assert.equal(r2.conflicts.length, 0);
});

// ---------- D1 · sellado por filas tocadas, equivalencia y conteo ----------
function seededState(n = 60) {
  const s = M.emptyState();
  for (let i = 0; i < n; i++)
    s.movements.push({ id: 'm' + i, date: '2026-12-01', kind: 'gasto',
      category: 'Comida', accountId: 'banco', amountCents: 100 + i,
      note: 'n' + i, link: null, updatedAt: 1000 + i });
  s.bote = [{ id: 'b1', date: '2026-12-02', amountCents: 5000,
    status: 'cobrado', method: 'efectivo', note: '', updatedAt: 2000 }];
  s.shifts = [{ date: '2026-12-02', type: 'trabajado', start: '09:00',
    end: '17:00', updatedAt: 2000 }];
  return s;
}

test('v219 D1 · tocadas ≡ diff completo (propiedad, semilla fija)', () => {
  let seed = 219219;
  const rnd = () => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return seed / 0x7fffffff; };
  for (let round = 0; round < 40; round++) {
    const live = seededState(30);
    const baseline = M.createStampBaseline(live);
    const prev = clone(live);
    // Mutaciones en vivo: editar, borrar, añadir, ajustes, categorías.
    for (let op = 0; op < 8; op++) {
      const k = Math.floor(rnd() * 6);
      if (k === 0 && live.movements.length)
        live.movements[Math.floor(rnd() * live.movements.length)].note = 'x' + round + '-' + op;
      else if (k === 1 && live.movements.length > 5)
        live.movements.splice(Math.floor(rnd() * live.movements.length), 1);
      else if (k === 2)
        live.movements.push({ id: `nuevo-${round}-${op}`, date: '2026-12-03',
          kind: 'ingreso', category: 'Nómina', accountId: 'banco',
          amountCents: 12345, note: '', link: null });
      else if (k === 3) live.bote[0].amountCents += 100;
      else if (k === 4) live.settings.municipality = 'Pueblo ' + op;
      else live.categories.gasto = [...live.categories.gasto, 'Extra' + op];
    }
    if (round % 5 === 4) live.shifts = []; // borrado por fecha
    const fullNext = clone(live);
    const touched = M.touchedSinceStamp(baseline, live);
    const changedTouched = M.stampStateChanges(clone(prev), live, 500000, touched);
    const changedFull = M.stampStateChanges(clone(prev), fullNext, 500000);
    assert.equal(changedTouched, changedFull, `ronda ${round}: conteo`);
    assert.deepEqual(clone(live), clone(fullNext), `ronda ${round}: estado sellado idéntico`);
  }
});

test('v219 D1 · conteo rowContent: 1 edición entre 2000 no recalcula todo', () => {
  const live = seededState(2000);
  const baseline = M.createStampBaseline(live);
  const prev = clone(live);
  live.movements[1234].note = 'tocada';
  const before = M.rowContentStats().computations;
  const touched = M.touchedSinceStamp(baseline, live);
  const changed = M.stampStateChanges(prev, live, 500000, touched);
  const used = M.rowContentStats().computations - before;
  assert.equal(changed, 1);
  assert.equal(live.movements[1234].updatedAt, 500000);
  assert.ok(used <= 10, `rowContent calculados: ${used} (antes ~4000)`);
});

test('v219 D1 · fallback diff: colección omitida y claves duplicadas', () => {
  const live = seededState(10);
  const baseline = M.createStampBaseline(live);
  const prev = clone(live);
  live.bote = []; // sin hint de bote: el diff completo lo detecta
  const changed = M.stampStateChanges(prev, live, 500000,
    { movements: new Set() });
  assert.equal(changed, 1);
  assert.ok(live.tombstones.some(t => t.c === 'bote'));
  // Duplicados: touchedSinceStamp deja la colección en fallback.
  const dup = seededState(5);
  dup.movements.push({ ...dup.movements[0], note: 'dup' });
  const dupBase = M.createStampBaseline(dup);
  const touched = M.touchedSinceStamp(dupBase, dup);
  assert.equal(touched.movements, undefined, 'duplicados → fallback diff');
});

test('v219 D1 · debounce IDB coalesce la ráfaga, espejo síncrono intacto', async () => {
  const { createStorageAdapter } = await import('../storage-adapter.js');
  const localMap = new Map();
  const local = { getItem: k => localMap.get(k) ?? null,
    setItem: (k, v) => localMap.set(k, v), removeItem: k => localMap.delete(k) };
  const puts = [];
  let stored = '';
  const idb = { get: async () => stored,
    put: async (_k, text) => { puts.push(text); stored = text; } };
  const adapter = createStorageAdapter({ local, idb, debounceMs: 40 });
  const first = adapter.write('uno');
  assert.equal(localMap.get('aine-data-v1'), 'uno', 'espejo síncrono');
  await first; // primera escritura: inmediata, sin esperar al debounce
  assert.deepEqual(puts, ['uno']);
  const burst = [adapter.write('dos'), adapter.write('tres'), adapter.write('cuatro')];
  assert.equal(localMap.get('aine-data-v1'), 'cuatro', 'espejo siempre al día');
  await sleep(10);
  assert.deepEqual(puts, ['uno'], 'ráfaga aún coalesciendo');
  await Promise.all(burst);
  assert.deepEqual(puts, ['uno', 'cuatro'], 'solo viaja el último texto');
  assert.equal(stored, 'cuatro');
  assert.equal(adapter.backend(), 'indexedDB');
  // flush() fuerza lo pendiente sin esperar.
  const pending = adapter.write('cinco');
  const flushed = adapter.flush();
  await Promise.all([pending, flushed]);
  assert.equal(stored, 'cinco');
});

// ---------- D2 · merge/normalize sin cambiar resultados ----------
test('v219 D2 · isDateStr y normalizeText equivalen en los bordes', () => {
  for (const [s, ok] of [['2026-12-20', true], ['2024-02-29', true],
    ['2026-02-29', false], ['2026-02-30', false], ['2026-13-01', false],
    ['2026-00-10', false], ['2026-01-00', false], ['2026-04-31', false],
    ['0000-02-29', true], ['1900-02-29', false], ['2000-02-29', true],
    ['2026-1-01', false], ['x', false], [null, false], [20261220, false]])
    assert.equal(M.isDateStr(s), ok, String(s));
  assert.equal(M.normalizeText('Nómina'), 'nomina');
  assert.equal(M.normalizeText('Nómina'), 'nomina', 'caché no altera');
  assert.equal(M.normalizeText(null), '');
  const raw = seededState(50);
  const norm = M.normalizeState(clone(raw));
  assert.equal(norm.movements.length, 50);
  assert.equal(norm.movements[49].amountCents, 149);
  // Fusión con conflicto real intacta: mismo empate, mismo provisional.
  const r = M.mergeStates(st([mv('a', 1000)]), st([mv('b', 1000)]), 5000);
  assert.equal(r.conflicts.length, 1);
  assert.equal(r.state.movements[0].note, 'a');
});

// ---------- D3 · aviso espejo no cabe (hook) + boot/export IDB ----------
function fakeLocalStorage() {
  const map = new Map();
  const ls = { map, quotaData: false,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem(k, v) {
      if (ls.quotaData && k === 'aine-data-v1') throw new Error('quota');
      map.set(k, String(v));
    },
    removeItem: k => map.delete(k) };
  return ls;
}
function fakeIndexedDB() {
  const data = new Map();
  return { data, open() {
    const db = { objectStoreNames: { contains: n => n === 'auto' },
      createObjectStore: () => ({}),
      transaction: (_n, mode) => {
        const writes = new Map();
        const req = value => { const r = { result: value };
          queueMicrotask(() => r.onsuccess?.()); return r; };
        const store = { get: k => req(writes.has(k) ? writes.get(k) : data.get(k)),
          put: (v, k) => { writes.set(k, v); return req(k); },
          delete: k => { writes.delete(k); return req(undefined); } };
        const tx = { objectStore: () => store };
        queueMicrotask(() => {
          if (mode === 'readwrite') for (const [k, v] of writes) data.set(k, v);
          tx.oncomplete?.();
        });
        return tx;
      }, close() {} };
    const r = { result: db };
    queueMicrotask(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
    return r;
  } };
}

test('v219 D3 · espejo sin sitio: hook de aviso para Ajustes › Datos', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  const base = { version: 2, schemaVersion: 2, onboarded: true,
    accounts: [{ id: 'banco', name: 'Banco', type: 'banco', openingCents: 0,
      openingDate: null, openingBaselineCents: 0, confirmed: true }],
    movements: [], bote: [], shifts: [], recurring: [], scheduled: [],
    hora: [], categories: { gasto: ['Otros'], ingreso: ['Nómina'] }, settings: {} };
  localStorage.setItem('aine-data-v1', JSON.stringify(base));
  const { createStore } = await import('../store.js');
  const store = createStore({ onLocalChange: () => {}, notify: () => {},
    getTab: () => 'ajustes' });
  await store.initAutoBackups();
  assert.equal(store.autoBackupInfo().mirrorWarning, '', 'sin aviso si cabe');
  localStorage.quotaData = true;
  store.getState().movements.push({ id: 'm1', date: '2026-12-20',
    kind: 'gasto', amountCents: 100, accountId: 'banco',
    category: 'Otros', note: '' });
  assert.equal(store.save(), true);
  await sleep(30);
  const info = store.autoBackupInfo();
  assert.match(info.mirrorWarning, /espejo/i, 'hook mirrorWarning');
  assert.match(info.warning, /espejo/i,
    'warning ya se pinta en Datos: no hace falta tocar la vista');
  assert.ok(JSON.parse(indexedDB.data.get('aine-data-v1')).movements.length,
    'el dato sí está en IndexedDB');
  localStorage.quotaData = false;
  store.getState().movements[0].note = 'otra vez';
  assert.equal(store.save(), true);
  assert.equal(store.autoBackupInfo().mirrorWarning, '', 'se limpia al caber');
});

test('v219 D3 · boot/export elige lo más reciente entre espejo, IDB y copias', async () => {
  const timers = [], listeners = {}, buttons = {};
  const appEl = { innerHTML: '' };
  const viejo = JSON.stringify({ movements: [{ id: 1, updatedAt: NOW }] });
  const copia = JSON.stringify({ movements: [{ id: 2, updatedAt: NOW + 1000 }] });
  const nuevo = JSON.stringify({ movements: [{ id: 3, updatedAt: NOW + 2000 }] });
  const idbData = { 'aine-data-v1': nuevo,
    slots: [{ at: new Date(NOW + 1000).toISOString(), text: copia }] };
  const document = { readyState: 'complete',
    getElementById: id => id === 'app' ? appEl : (buttons[id] ||= {}),
    createElement: () => ({ click() {}, remove() {} }),
    body: { appendChild() {} },
    addEventListener: (t, fn) => { listeners[t] = fn; } };
  const window = { addEventListener: (t, fn) => { listeners[t] = fn; },
    caches: { keys: async () => [], delete: async () => true } };
  window.self = window; window.top = window;
  const sandbox = { window, document, navigator: { onLine: true },
    location: { reload: () => {} },
    localStorage: { getItem: k => k === 'aine-data-v1' ? viejo : null,
      setItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    caches: window.caches,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    Blob: class { constructor(parts) { this.parts = parts; } },
    File: class { constructor(parts, name) { this.parts = parts; this.name = name; } },
    URL: { createObjectURL: b => { sandbox.__blob = b; return 'blob:x'; },
      revokeObjectURL: () => {} },
    indexedDB: { open: () => { const req = {};
      queueMicrotask(() => { req.result = {
        objectStoreNames: { contains: () => true },
        transaction: () => ({ objectStore: () => ({ get: key => {
          const r = {}; queueMicrotask(() => { r.result = idbData[key]; r.onsuccess?.(); });
          return r; } }) }), close() {} }; req.onsuccess?.(); });
      return req; } } };
  vm.createContext(sandbox);
  vm.runInContext(read('boot.js'), sandbox);
  for (const t of [...timers]) t.fn();
  await sleep(0);
  assert.match(appEl.innerHTML, /Exportar datos crudos/);
  await buttons['boot-export'].onclick();
  await sleep(0); await sleep(0);
  assert.equal(sandbox.__blob.parts.join(''), nuevo,
    'exporta IndexedDB principal si es lo más reciente');
});

// ---------- E1 · muertos seguros fuera; screenshots NO ----------
test('v219 E1 · muertos de raíz fuera, vivos y screenshots intactos', () => {
  for (const dead of ['test_ui.py', 'capturas_regresion.py',
    'requirements.txt', 'fixture-v3.json', 'alex.webp', 'aine.svg'])
    assert.equal(exists(dead), false, `${dead} borrado (sin referencias vivas)`);
  assert.equal(exists('tests/fixture-v3.json'), true, 'fixture vivo en tests/');
  assert.equal(exists('screenshot-hoy.svg'), true, 'screenshots SVG: propuesta, no borrado');
  assert.equal(exists('screenshot-calendario.svg'), true);
  assert.equal(exists('CAMBIOS.md'), true, 'CAMBIOS se valora, no se rompe');
  assert.equal(exists('CHANGELOG-archive.md'), true);
});

// ---------- E2 · CI alineada ----------
test('v219/v228 E2 · CI preparada en docs con TS 5.9.3, caché y build', () => {
  // v228: el ci.yml real sigue antiguo (la integración no puede
  // escribir workflows, 403); exigirlo aquí ponía rojo todo checkout
  // limpio. La versión preparada vive en docs/ci-workflow.yml y su
  // pegado en .github/workflows/ci.yml es paso manual de Adri.
  for (const f of ['docs/ci-workflow.yml']) {
    const ci = read(f);
    assert.match(ci, /typescript@5\.9\.3/, f);
    assert.doesNotMatch(ci, /typescript@5\.6\.3/, f);
    assert.match(ci, /check-cache-version\.mjs/, f);
    assert.match(ci, /scripts\/build\.mjs/, f);
  }
});

// ---------- E4 · ASSETS medidos ----------
test('v219 E4 · ASSETS existen y el peso total queda acotado', () => {
  const sw = read('sw.js');
  const assets = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1]
    .matchAll(/'([^']+)'/g)].map(m => m[1]).filter(a => a !== '.');
  let total = 0;
  for (const a of assets) { assert.ok(exists(a), a); total += statSync(new URL('../' + a, import.meta.url)).size; }
  assert.ok(assets.length >= 40);
  assert.ok(total < 1_380_000, // v302 auditoría completa
     `ASSETS ${total} bytes`); // v293: +perf/nav-cache/chrome; v301: metadata sync
});

// ---------- F · propuestas, sin ejecutar ----------
test('v219 F · docs/v219-propuestas.md: ledger, registro y archivado', () => {
  const doc = read('docs/v219-propuestas.md');
  for (const needle of [/ledger/i, /registro/i, /archivad/i,
    /NO ejecutar|sin ejecutar/i, /screenshot/i, /CAMBIOS/,
    /espejo/i, /ASSETS/, /403/])
    assert.match(doc, needle, String(needle));
});

});

// ── Origen: tests/v226.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v226.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri dio el OK a C3 el 2026-12-21. Primero lo ejecutó en
// «Aine pruebas» y después en producción «Aine»; la comprobación
// anónima posterior contra producción devolvió 401 / 42501.
test('v226 C3: schema.sql nace endurecido e idempotente', () => {
  const schema = read('schema.sql');
  for (const marca of [
    'aine_data_data_object',
    "check (jsonb_typeof(data) = 'object')",
    "set search_path = ''",
    'alter table public.aine_data force row level security;',
    'revoke all on table public.aine_data from public, anon;',
    'grant select, insert, update, delete on public.aine_data to authenticated;',
  ]) assert.ok(schema.includes(marca), `schema.sql lleva: ${marca}`);

  // El revoke va antes del grant de sesión: una instalación nueva no
  // debe reabrir anon/public ni depender del orden de Supabase.
  assert.ok(
    schema.indexOf('revoke all on table public.aine_data') <
      schema.indexOf('grant select, insert, update, delete'),
    'revoke anon/public antes que grant authenticated');
  assert.ok(!/grant[^;]*to (anon|public)/i.test(schema),
    'schema.sql no concede nada a anon/public');
});

test('v226/v253 C3: SUPABASE.md documenta producción; C2 pendiente y C5 activado', () => {
  const doc = read('SUPABASE.md');
  for (const marca of [
    'C3 aplicado en producción (2026-12-21)',
    '401',
    '42501',
    'force row level security',
    'revoke all on table public.aine_data from public, anon',
    'aine_data_data_object',
  ]) assert.ok(doc.includes(marca), `SUPABASE.md lleva: ${marca}`);

  const diseno = read('docs/bloque-c-diseno.md');
  assert.match(diseno, /C3[^\n]*activado[^\n]*aine-v226/i);
  assert.match(diseno, /C2[^\n]*sin activar/i);
  assert.match(diseno, /C5[^\n]*activado[^\n]*aine-v253/i);
});

test('v226 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v247.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v247.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const createSyncClient = __imp5;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Cuando voy a confirmar el correo la página da
// error 404». Causa: el alta no pasaba redirect_to (la recuperación
// sí), así que el enlace de confirmación caía en la Site URL del
// panel de Supabase; si esa no es la URL pública de Áine, 404. El
// alta pide ahora volver a la página actual, igual que recuperar.
test('v247 el alta pide redirect_to a la página actual', async () => {
  const calls = [];
  const m = new Map();
  const storage = { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v),
    del: k => m.delete(k) };
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    return { ok: true, status: 200,
      text: async () => JSON.stringify({ id: 'u1', email: 'a@b.es' }) };
  };
  const c = createSyncClient({ fetchFn, storage });
  const r = await c.signUp('a@b.es', 'secreta-larga',
    'https://6dtyw25ghp-design.github.io/Aine/');
  assert.equal(r.needsConfirmation, true);
  assert.match(calls.at(-1)[0],
    /\/auth\/v1\/signup\?redirect_to=https%3A%2F%2F6dtyw25ghp-design\.github\.io%2FAine%2F$/);
  // La interfaz pasa origen + ruta actual, como en recuperación.
  assert.match(read('sync-ui.js'),
    /syncClient\.signUp\(email, pass, location\.origin \+ location\.pathname\)/);
  // Y la doc deja la configuración exacta del panel y el síntoma 404.
  const doc = read('SUPABASE.md');
  assert.match(doc, /Site URL\*\*: `https:\/\/6dtyw25ghp-design\.github\.io\/Aine\/`/);
  assert.match(doc, /404/);
});

test('v247 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v248.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v248.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const M = __imp4;
const createSyncUI = __imp19;
const encryptState = __imp20;
const decryptState = __imp21;
const isEncryptedData = __imp22;
// v248 · Tanda P0 de la auditoría externa sobre v246.
// 1) La fusión entre aparatos borraba pagos (paidPeriods/skippedPeriods,
//    patas de bote y scheduled se fusionan por entrada, no por fila).
// 3) El código de recuperación E2E se podía perder: nada se activa hasta
//    confirmar que se ha guardado tecleando un grupo del código.
// 4) Desactivar el cifrado podía revertirse solo tras recargar: la
//    intención vive en los metadatos locales de sync hasta subir.
// 5) localHolidays/budgets/categories se fusionaban como bloque y la
//    edición perdedora de una fila no se avisaba (discarded + mensaje).
// Conductual: modelo puro y sync-ui con fetch/localStorage falsos,
// como v208. Sin tocar Supabase real.

const clone = x => JSON.parse(JSON.stringify(x));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Base común sellada en ~1000: cada aparato edita después (2000/3000)
// y mergeStates recibe baseAt=1500 (la marca de servidor de la última
// sync común, posterior a los sellos de la base), como sync-ui pasa
// lastSyncedAt.
function baseState() {
  const st = M.emptyState();
  st.onboarded = true;
  st.recurring.push({ id: 'r1', name: 'Alquiler', kind: 'gasto',
    amountCents: 20000, day: 5, accountId: 'banco', category: 'Casa',
    everyMonths: 1, createdAt: '2026-10-01', paidPeriods: {} });
  st.scheduled.push({ id: 's1', name: 'Taller', amountCents: 12113,
    date: '2026-12-31', kind: 'gasto', accountId: 'banco',
    category: 'Transporte', paidMovementId: null });
  M.stampStateChanges(M.emptyState(), st, 1000);
  return st;
}
const device = (base, at, edit) => {
  const st = clone(base);
  edit(st);
  M.stampStateChanges(base, st, at);
  return st;
};
const merge = (a, b) => M.mergeStates(clone(a), clone(b), 10000, { baseAt: 1500 });

test('v248 P0-1 · meses distintos en cada aparato: se unen, saldo −400 €', () => {
  const base = baseState();
  const a = device(base, 2000, st => M.payRecurring(st, 'r1', '2026-11'));
  const b = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-12'));
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(Object.keys(r.state.recurring[0].paidPeriods).sort(),
    ['2026-11', '2026-12']);
  assert.equal(r.state.movements.length, 2);
  assert.equal(M.totalBalance(r.state), -40000);
  assert.equal(r.discarded, 0, 'nadie editó lo mismo: nada descartado');
  // Conmutativa: el orden local/nube no cambia el resultado en dinero.
  const rev = merge(b, a);
  assert.equal(M.totalBalance(rev.state), -40000);
  assert.deepEqual(Object.keys(rev.state.recurring[0].paidPeriods).sort(),
    ['2026-11', '2026-12']);
  assert.deepEqual(M.assertInvariants(r.state), []);
});

test('v248 P0-1 · mismo mes en ambos: un solo movimiento, nunca dos', () => {
  const base = baseState();
  const a = device(base, 2000, st => M.payRecurring(st, 'r1', '2026-11'));
  const b = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-11'));
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.movements.length, 1);
  assert.equal(M.totalBalance(r.state), -20000);
  assert.equal(r.state.recurring[0].paidPeriods['2026-11'],
    r.state.movements[0].id);
  // Mismo mes con importes distintos: conflicto, no se decide a ciegas.
  const c = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-11', 21000));
  const r2 = merge(a, c);
  assert.equal(r2.conflicts.length, 1);
  assert.equal(r2.conflicts[0].c, 'recurring');
});

test('v248 P0-1 · apuntar contra desapuntar: manda el desapuntado real', () => {
  const base = baseState();
  M.payRecurring(base, 'r1', '2026-11');
  M.stampStateChanges(M.emptyState(), base, 1000);
  const unpay = device(base, 2000, st => M.unpayRecurring(st, 'r1', '2026-11'));
  const idle = clone(base);
  for (const r of [merge(unpay, idle), merge(idle, unpay)]) {
    assert.deepEqual(r.conflicts, []);
    assert.deepEqual(r.state.recurring[0].paidPeriods, {});
    assert.equal(r.state.movements.length, 0);
    assert.equal(M.totalBalance(r.state), 0);
  }
  // Desapuntar y volver a apuntar (movimiento nuevo) gana al desapuntado.
  const repay = device(base, 3000, st => {
    M.unpayRecurring(st, 'r1', '2026-11');
    M.payRecurring(st, 'r1', '2026-11');
  });
  const r = merge(unpay, repay);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.movements.length, 1);
  assert.equal(M.totalBalance(r.state), -20000);
});

test('v248 P0-1 · omitir contra apuntar y omisión que no se pierde', () => {
  const base = baseState();
  const skip = device(base, 2000, st => M.skipRecurring(st, 'r1', '2026-11'));
  const paySame = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-11'));
  const r = merge(skip, paySame);
  assert.deepEqual(r.conflicts, []);
  assert.ok(r.state.recurring[0].paidPeriods['2026-11'], 'apuntado manda');
  assert.ok(!(r.state.recurring[0].skippedPeriods || []).includes('2026-11'));
  assert.equal(M.totalBalance(r.state), -20000);
  // Omitir un mes y apuntar otro: las dos cosas sobreviven.
  const payOther = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-12'));
  const r2 = merge(skip, payOther);
  assert.deepEqual(r2.conflicts, []);
  assert.deepEqual(r2.state.recurring[0].skippedPeriods, ['2026-11']);
  assert.ok(r2.state.recurring[0].paidPeriods['2026-12']);
});

test('v248 P0-1 · scheduled: pagar en uno y editar el nombre en otro', () => {
  const base = baseState();
  const pay = device(base, 2000, st => M.payScheduled(st, 's1'));
  const rename = device(base, 3000,
    st => { st.scheduled[0].name = 'Taller (revisado)'; });
  const r = merge(pay, rename);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.scheduled[0].name, 'Taller (revisado)');
  assert.ok(r.state.scheduled[0].paidMovementId, 'el pago no se pierde');
  assert.equal(r.state.movements.length, 1);
  assert.equal(M.totalBalance(r.state, '2026-12-31'), -12113); // v252: el 31 es Programado hasta su fecha
  // Desapuntar de verdad (tombstone) sí quita el pago.
  const basePaid = baseState();
  M.payScheduled(basePaid, 's1');
  M.stampStateChanges(M.emptyState(), basePaid, 1000);
  const unpay = device(basePaid, 2000, st => M.unpayScheduled(st, 's1'));
  const r2 = merge(unpay, clone(basePaid));
  assert.equal(r2.state.scheduled[0].paidMovementId, null);
  assert.equal(r2.state.movements.length, 0);
});

test('v248 P0-1 · bote cobrado en ambos: una sola pata; cobrado contra pendiente avisa', () => {
  const base = baseState();
  const a = device(base, 2000,
    st => M.upsertBote(st, { date: '2026-12-10', amountCents: 5000 }));
  const b = device(base, 3000,
    st => M.upsertBote(st, { date: '2026-12-10', amountCents: 5000 }));
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.bote.length, 1);
  assert.equal(r.state.movements.length, 1, 'sin patas duplicadas');
  assert.equal(M.totalBalance(r.state), 5000);
  assert.equal(r.discarded, 0);
  // Cobrado en uno, pendiente (posterior) en otro: manda el posterior,
  // pero queda contado como edición coincidente, no en silencio.
  const pending = device(base, 3000, st => M.upsertBote(st,
    { date: '2026-12-10', amountCents: 0, status: 'pendiente', note: 'aún no' }));
  const r2 = merge(a, pending);
  assert.deepEqual(r2.conflicts, []);
  assert.equal(r2.state.bote[0].status, 'pendiente');
  assert.equal(r2.state.movements.length, 0);
  assert.equal(r2.discarded, 1);
});

test('v248 P0-5 · festivos, presupuestos y categorías se unen por entrada', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    st.settings.localHolidays = { '2027-01-06': 'Reyes' };
    st.settings.budgets = { gasto: { Comida: 30000 }, ingreso: {} };
    st.categories.gasto = [...st.categories.gasto, 'Mascota'];
  });
  const b = device(base, 3000, st => {
    st.settings.localHolidays = { '2027-05-01': 'Trabajo' };
    st.settings.budgets = { gasto: { Ocio: 10000 }, ingreso: {} };
    st.categories.gasto = [...st.categories.gasto, 'Deporte'];
  });
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(r.state.settings.localHolidays,
    { '2027-01-06': 'Reyes', '2027-05-01': 'Trabajo' });
  assert.deepEqual(r.state.settings.budgets.gasto,
    { Comida: 30000, Ocio: 10000 });
  assert.ok(r.state.categories.gasto.includes('Mascota'));
  assert.ok(r.state.categories.gasto.includes('Deporte'));
  assert.equal(r.discarded, 0);
  // Misma entrada con valores distintos: manda el sello posterior y
  // la edición coincidente queda contada.
  const c = device(base, 2000, st => {
    st.settings.localHolidays = { '2027-01-06': 'Reyes' };
    st.settings.budgets = { gasto: { Comida: 30000 }, ingreso: {} };
  });
  const d = device(base, 3000, st => {
    st.settings.localHolidays = { '2027-01-06': 'Epifanía' };
    st.settings.budgets = { gasto: { Comida: 35000 }, ingreso: {} };
  });
  const r2 = merge(c, d);
  assert.deepEqual(r2.conflicts, []);
  assert.equal(r2.state.settings.localHolidays['2027-01-06'], 'Epifanía');
  assert.equal(r2.state.settings.budgets.gasto.Comida, 35000);
  assert.equal(r2.discarded, 2);
});

test('v248 P0-5 · misma fila editada en ambos: gana la última y se cuenta', () => {
  const base = baseState();
  base.movements.push({ id: 'm1', date: '2026-12-02', kind: 'gasto',
    amountCents: 1000, accountId: 'banco', category: 'Casa', note: 'x' });
  M.stampStateChanges(M.emptyState(), base, 1000);
  const a = device(base, 2000, st => { st.movements[0].amountCents = 1500; });
  const b = device(base, 3000, st => { st.movements[0].amountCents = 1800; });
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.movements[0].amountCents, 1800);
  assert.equal(r.discarded, 1);
  // Editada solo en un aparato (el otro trae la base): nada descartado.
  const r2 = merge(a, clone(base));
  assert.equal(r2.state.movements[0].amountCents, 1500);
  assert.equal(r2.discarded, 0);
});

// ---------- sync-ui con fetch/localStorage falsos (como v208) ----------
const CLOUD_AT = '2026-12-11T10:00:00.000Z';
const CLOUD_MS = Date.parse(CLOUD_AT);
const stateWith = id => {
  const st = M.emptyState();
  st.onboarded = true;
  st.movements.push({ id, date: '2026-12-02', kind: 'gasto', amountCents: 50,
    accountId: 'banco', category: 'Otros', note: id });
  return st;
};
const fakeEl = () => ({
  value: '', textContent: '', innerHTML: '', hidden: false, dataset: {},
  classList: { add() {}, remove() {}, toggle() {} },
  addEventListener() {}, click() { this.onclick?.(); },
});
const fakeSheet = () => {
  const byId = new Map();
  return {
    querySelector(sel) {
      if (!byId.has(sel)) byId.set(sel, fakeEl());
      return byId.get(sel);
    },
    querySelectorAll() { return []; },
  };
};
function makeSync({ meta = {}, cloudData = null, local, fetchImpl = null,
  mem = new Map(), shareOrDownload = null }) {
  globalThis.localStorage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
    key: i => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  if (!mem.has('aine-supabase-session-v1'))
    mem.set('aine-supabase-session-v1', JSON.stringify({
      access_token: 'tok', refresh_token: 'ref',
      expires_at: Date.now() + 3600_000,
      user: { id: 'u1', email: 'a@b.es' } }));
  if (!mem.has('aine-sync-meta-v1'))
    mem.set('aine-sync-meta-v1', JSON.stringify(meta));
  globalThis.document = { activeElement: null, querySelector: () => null };
  const calls = [], sheets = [], toasts = [];
  let state = local;
  globalThis.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method, url, body });
    if (fetchImpl) {
      const r = await fetchImpl({ method, url, body, calls });
      if (r) return r;
    }
    const data = method === 'GET'
      ? (cloudData ? [{ data: cloudData, updated_at: CLOUD_AT }] : [])
      : [{ updated_at: '2026-12-12T10:00:00.000Z' }];
    return { ok: true, status: 200, text: async () => JSON.stringify(data) };
  };
  const ui = createSyncUI({
    getState: () => state, setState: next => { state = next; },
    save: () => true, ensureStateShape: st => st,
    saveAutoBackup: async () => {},
    isCorruptDecisionPending: () => false, getTab: () => 'hoy',
    render: () => {}, toast: msg => toasts.push(msg),
    field: (l, i) => i,
    openSheet: (html, fn) => sheets.push({ html, binder: fn }),
    closeSheet: () => {}, clearUndo: () => {}, setSkipTypedOnce: () => {},
    shareOrDownload,
  });
  return { ui, calls, sheets, toasts, mem, getState: () => state,
    writes: () => calls.filter(c => c.method !== 'GET') };
}
const bindLast = sheets => {
  const sheet = fakeSheet();
  sheets[sheets.length - 1].binder(sheet);
  return sheet;
};

test('v248 P0-3/4 · activar E2E: nada se activa hasta guardar el código; recargar antes de subir no lo pierde', async () => {
  const pass = 'frase de prueba larga';
  const local = stateWith('local');
  let failWrites = true;
  const shared = [];
  const made = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: clone(local), local,
    fetchImpl: ({ method }) => (method !== 'GET' && failWrites)
      ? { ok: false, status: 403, text: async () => '{"message":"forbidden"}' }
      : null,
    shareOrDownload: async (blob, filename) => {
      shared.push({ text: await blob.text(), filename });
      return 'shared';
    },
  });
  const { ui, sheets } = made;
  ui.openE2ESheet();
  const form = bindLast(sheets);
  form.querySelector('#e2e-pass').value = pass;
  form.querySelector('#e2e-pass2').value = pass;
  await form.querySelector('#e2e-on-go').onclick();
  // Hoja del código: el cifrado aún NO está activado en metadatos.
  assert.match(sheets.at(-1).html, /código de recuperación/i);
  assert.ok(!ui.syncMeta().e2e, 'sin confirmar el código no se activa');
  assert.ok(!ui.syncMeta().pendingEncryptUpload);
  const recovery = sheets.at(-1).html.match(/[A-Z0-9]{4}(?:-[A-Z0-9]{4}){5}/)[0];
  const sheet = bindLast(sheets);
  // Exportar usa el mismo camino que las copias (shareOrDownload).
  await sheet.querySelector('#e2e-rec-export').onclick();
  assert.equal(shared.length, 1);
  assert.match(shared[0].text, new RegExp(recovery));
  assert.equal(shared[0].filename, 'aine-codigo-recuperacion.txt');
  // Cerrar sin confirmar (X/gesto/cancelar): sigue sin activarse y al
  // reabrir se ofrece activar de nuevo, no «está activado».
  ui.openE2ESheet();
  assert.match(sheets.at(-1).html, /Activar el cifrado/);
  assert.ok(!ui.syncMeta().e2e);
  // Confirmación tecleando un grupo: grupo erróneo no activa.
  const form2 = bindLast(sheets);
  form2.querySelector('#e2e-pass').value = pass;
  form2.querySelector('#e2e-pass2').value = pass;
  await form2.querySelector('#e2e-on-go').onclick();
  const recovery2 = sheets.at(-1).html.match(/[A-Z0-9]{4}(?:-[A-Z0-9]{4}){5}/)[0];
  const sheet2 = bindLast(sheets);
  sheet2.querySelector('#e2e-rec-confirm').value = 'ZZZZ';
  await sheet2.querySelector('#e2e-rec-done').onclick();
  assert.ok(!ui.syncMeta().e2e, 'grupo erróneo: no se activa');
  assert.match(sheet2.querySelector('#e2e-rec-error').textContent, /grupo/i);
  // Grupo correcto: se activa y la intención + sobre de recuperación
  // quedan persistidos en metadatos locales hasta subir.
  sheet2.querySelector('#e2e-rec-confirm').value = recovery2.split('-')[0];
  await sheet2.querySelector('#e2e-rec-done').onclick();
  for (let i = 0; i < 100 && !made.writes().length; i++) await sleep(50);
  await sleep(100);
  assert.equal(ui.syncMeta().e2e, true);
  assert.equal(ui.syncMeta().pendingEncryptUpload, true,
    'la subida falló: la intención persiste');
  assert.ok(ui.syncMeta().pendingE2ERecovery,
    'el sobre de recuperación persiste hasta subir');
  // Recargar (nuevo sync-ui, mismo localStorage): la nube sigue en
  // claro, no sale «ha dejado de estar cifrada» y al desbloquear con
  // la frase sube cifrado conservando el código de recuperación.
  failWrites = false;
  const reloaded = makeSync({ cloudData: clone(local), local: clone(local),
    mem: made.mem });
  await reloaded.ui.runSync('manual');
  assert.ok(!reloaded.sheets.some(s => /dejó de estar cifrada/.test(s.html)),
    'sin falso aviso de nube descifrada');
  assert.match(reloaded.sheets.at(-1).html, /Desbloquear/);
  const unlock = bindLast(reloaded.sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 && !reloaded.writes().length; i++) await sleep(50);
  const [write] = reloaded.writes();
  assert.ok(isEncryptedData(write.body.data), 'sube cifrado tras recargar');
  assert.ok(write.body.data.rec, 'conserva el código de recuperación');
  const opened = await decryptState(write.body.data, recovery2);
  assert.equal(opened.movements[0].id, 'local',
    'el código guardado abre lo subido');
  assert.equal(reloaded.ui.syncMeta().pendingEncryptUpload, false);
  assert.ok(!reloaded.ui.syncMeta().pendingE2ERecovery,
    'confirmada la subida, el sobre local se limpia');
});

test('v248 P0-4 · desactivar E2E: si la subida en claro falla y se recarga, no se reactiva solo', async () => {
  const pass = 'frase de prueba larga';
  const local = stateWith('local');
  const envelope = await encryptState(clone(local), pass, 'ABCD-EFGH-JKLM-NPQR');
  let failWrites = true;
  const made = makeSync({
    meta: { userId: 'u1', e2e: true, lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: envelope, local,
    fetchImpl: ({ method }) => (method !== 'GET' && failWrites)
      ? { ok: false, status: 403, text: async () => '{"message":"forbidden"}' }
      : null,
  });
  const { ui, sheets } = made;
  await ui.runSync('manual'); // bloqueado: pide la frase
  const unlock = bindLast(sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  await sleep(300);
  ui.openE2ESheet();
  assert.match(sheets.at(-1).html, /Está activado/);
  const sheet = bindLast(sheets);
  sheet.querySelector('#e2e-off').onclick();
  for (let i = 0; i < 100 && !made.writes().length; i++) await sleep(50);
  await sleep(100);
  assert.equal(ui.syncMeta().e2e, false);
  assert.equal(ui.syncMeta().pendingEncryptUpload, true,
    'la intención de desactivar persiste tras el fallo');
  // Recargar: la nube sigue cifrada, pero la desactivación no se
  // revierte; al poner la frase se resube en claro.
  failWrites = false;
  const reloaded = makeSync({ cloudData: envelope, local: clone(local),
    mem: made.mem });
  await reloaded.ui.runSync('manual');
  assert.equal(reloaded.ui.syncMeta().e2e, false,
    'no vuelve a e2e:true por ver la nube cifrada');
  assert.match(reloaded.sheets.at(-1).html, /Desbloquear/);
  const unlock2 = bindLast(reloaded.sheets);
  unlock2.querySelector('#e2e-secret').value = pass;
  unlock2.querySelector('#e2e-unlock-go').onclick();
  // La escritura se registra antes de limpiar la intención en metadatos:
  // esperar a ambas cosas (bajo carga, mirar solo writes era intermitente).
  for (let i = 0; i < 100 && (!reloaded.writes().length ||
    reloaded.ui.syncMeta().pendingEncryptUpload !== false); i++) await sleep(50);
  const [write] = reloaded.writes();
  assert.ok(!isEncryptedData(write.body.data), 'resube en claro');
  assert.equal(write.body.data.movements[0].id, 'local');
  assert.equal(reloaded.ui.syncMeta().pendingEncryptUpload, false);
  assert.equal(reloaded.ui.syncMeta().e2e, false);
});

test('v322 riesgo 2 · logout no borra la intención E2E pendiente ni su código', async () => {
  const pass = 'frase de prueba larga';
  const recovery = 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ';
  const local = stateWith('local');
  const envelope = await encryptState(clone(local), pass, recovery);
  const { createPassphraseVerifier } = await import('../crypto.js');
  const verifier = await createPassphraseVerifier(pass);
  const made = makeSync({
    // Sin userId a propósito (activación antes del primer sello): el
    // logout debe sellar el dueño, no dejar la intención heredable.
    meta: { e2e: true, pendingEncryptUpload: true,
      pendingE2ERecovery: envelope.rec, pendingE2EVerifier: verifier,
      lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: clone(local), local,
  });
  made.ui.bumpSyncGeneration();
  await made.ui.syncClient.signOut();
  assert.equal(made.ui.syncMeta().pendingEncryptUpload, true);
  assert.deepEqual(made.ui.syncMeta().pendingE2ERecovery, envelope.rec);
  assert.deepEqual(made.ui.syncMeta().pendingE2EVerifier, verifier);
  assert.equal(made.ui.syncMeta().e2e, true);
  assert.equal(made.ui.syncMeta().userId, 'u1');
  // Al volver a la misma cuenta no hay falso «dejó de estar cifrada»:
  // pide desbloquear y sube cifrado abriendo con el mismo código.
  const reloaded = makeSync({ cloudData: clone(local), local: clone(local),
    mem: made.mem });
  await reloaded.ui.runSync('manual');
  assert.ok(!reloaded.sheets.some(s => /dejó de estar cifrada/.test(s.html)));
  assert.match(reloaded.sheets.at(-1).html, /Desbloquear/);
  const unlock = bindLast(reloaded.sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 && !reloaded.writes().length; i++) await sleep(50);
  const [write] = reloaded.writes();
  assert.ok(isEncryptedData(write.body.data));
  assert.deepEqual(write.body.data.rec, envelope.rec);
  assert.equal((await decryptState(write.body.data, recovery)).movements[0].id,
    'local');
  assert.equal(reloaded.ui.syncMeta().pendingEncryptUpload, false);
});

test('v322 riesgo 2 · logout con desactivación pendiente no la revierte; borrar nube sí limpia', async () => {
  const pass = 'frase de prueba larga';
  const local = stateWith('local');
  const envelope = await encryptState(clone(local), pass, 'ABCD-EFGH-JKLM-NPQR');
  const made = makeSync({
    meta: { userId: 'u1', e2e: false, pendingEncryptUpload: true,
      lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: envelope, local,
  });
  made.ui.bumpSyncGeneration();
  await made.ui.syncClient.signOut();
  assert.equal(made.ui.syncMeta().pendingEncryptUpload, true);
  assert.equal(made.ui.syncMeta().e2e, false);
  const reloaded = makeSync({ cloudData: envelope, local: clone(local),
    mem: made.mem });
  await reloaded.ui.runSync('manual');
  assert.equal(reloaded.ui.syncMeta().e2e, false,
    'ver la nube cifrada no reactiva una desactivación pendiente');
  const unlock = bindLast(reloaded.sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 && (!reloaded.writes().length ||
    reloaded.ui.syncMeta().pendingEncryptUpload !== false); i++) await sleep(50);
  assert.ok(!isEncryptedData(reloaded.writes()[0].body.data));
  assert.equal(reloaded.ui.syncMeta().e2e, false);
  // Borrar la nube con éxito sí retira intención, rec y verificador.
  const del = makeSync({
    meta: { userId: 'u1', e2e: true, pendingEncryptUpload: true,
      pendingE2ERecovery: envelope.rec, pendingE2EVerifier: { v: 1 },
      lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: clone(local), local: clone(local),
  });
  del.ui.openDeleteCloudSheet();
  const sheet = bindLast(del.sheets);
  await sheet.querySelector('#dc-yes').onclick();
  assert.equal(del.ui.syncMeta().pendingEncryptUpload, false);
  assert.equal(del.ui.syncMeta().pendingE2ERecovery, null);
  assert.equal(del.ui.syncMeta().pendingE2EVerifier, null);
  assert.equal(del.ui.syncMeta().e2e, false);
  assert.equal(del.ui.syncMeta().userId, '');
});

test('v323 riesgo 3 · evento storage de sesión/meta pone esta pestaña al día', async () => {
  const local = stateWith('local');
  const made = makeSync({
    meta: { userId: 'u1', e2e: true, pendingEncryptUpload: true,
      pendingE2ERecovery: { rec: 1 }, lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: clone(local), local,
  });
  // Logout en otra pestaña: esta deja de verse conectada y la
  // intención E2E persistida no se toca.
  made.mem.delete('aine-supabase-session-v1');
  assert.equal(made.ui.handleStorageEvent(
    { key: 'aine-supabase-session-v1', newValue: null }), true);
  assert.equal(made.ui.syncClient.session, null);
  assert.equal(made.ui.getSyncStatus(), 'local');
  assert.equal(made.ui.syncMeta().pendingEncryptUpload, true);
  assert.deepEqual(made.ui.syncMeta().pendingE2ERecovery, { rec: 1 });
  // Login de otra cuenta en otra pestaña (meta ya reseteada allí):
  // se adopta y la sync programada pide la nube de u2, no la de u1.
  made.mem.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'tok-u2', refresh_token: 'r-u2',
    expires_at: Date.now() + 3600_000,
    user: { id: 'u2', email: 'u2@b.es' } }));
  made.mem.set('aine-sync-meta-v1', JSON.stringify(
    { userId: 'u2', lastSyncedAt: 0, dirty: false }));
  made.ui.handleStorageEvent({ key: 'aine-supabase-session-v1', newValue: 'x' });
  assert.equal(made.ui.syncClient.session.user.id, 'u2');
  assert.equal(made.ui.getSyncStatus(), 'pending');
  await sleep(600);
  assert.ok(made.calls.some(c => c.method === 'GET' &&
    /user_id=eq\.u2/.test(c.url)), 'pide la nube de la cuenta nueva');
  assert.ok(!made.calls.some(c => /user_id=eq\.u1/.test(c.url)));
  // Meta con intención de otro dueño: no se muestra como propia ni
  // dispara peticiones (sin ping-pong entre pestañas).
  const before = made.calls.length;
  made.mem.set('aine-sync-meta-v1', JSON.stringify(
    { userId: 'u9', e2e: true, pendingEncryptUpload: true, dirty: false }));
  made.ui.handleStorageEvent({ key: 'aine-sync-meta-v1', newValue: 'x' });
  assert.notEqual(made.ui.e2eState(), 'pending');
  await sleep(400);
  assert.equal(made.calls.length, before);
});

test('v324 riesgo 5 · rec retirado del sobre se detecta y no se sube en silencio', async () => {
  const pass = 'frase de prueba larga';
  const recovery = 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ';
  const local = stateWith('local');
  const intact = await encryptState(
    { ...clone(local), syncSeq: 5, e2eRec: 1 }, pass, recovery);
  const stripped = { ...intact }; delete stripped.rec;
  const made = makeSync({
    meta: { userId: 'u1', e2e: true, e2eSyncSeqMax: 5,
      lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: stripped, local: clone(local),
  });
  await made.ui.runSync('manual');
  assert.match(made.sheets.at(-1).html, /Desbloquear/);
  const unlock = bindLast(made.sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 &&
    !/Falta tu código de recuperación/.test(made.sheets.at(-1)?.html || ''); i++)
    await sleep(50);
  assert.match(made.sheets.at(-1).html, /Falta tu código de recuperación/);
  assert.equal(made.writes().length, 0, 'sin escrituras hasta decidir');
  // Aceptar seguir sin código: queda registrado para este sobre y
  // no vuelve a preguntar en bucle ni sube nada por sorpresa.
  const sheet = bindLast(made.sheets);
  await sheet.querySelector('#e2e-problem-accept').onclick();
  await sleep(700);
  assert.equal(made.writes().length, 0);
  assert.ok(made.ui.syncMeta().e2eRecAcceptedFor);
});

test('v324 riesgo 5 · con copia local de rec se restaura y la marca viaja cifrada', async () => {
  const pass = 'frase de prueba larga';
  const recovery = 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ';
  const local = stateWith('local');
  const intact = await encryptState(
    { ...clone(local), syncSeq: 5, e2eRec: 1 }, pass, recovery);
  let cloudEnv = intact;
  const made = makeSync({
    meta: { userId: 'u1', e2e: true, e2eSyncSeqMax: 5,
      lastSyncedAt: CLOUD_MS, dirty: true, localUpdatedAt: CLOUD_MS },
    cloudData: intact, local: clone(local),
    fetchImpl: ({ method }) => method === 'GET'
      ? { ok: true, status: 200, text: async () => JSON.stringify(
          [{ data: cloudEnv, updated_at: CLOUD_AT }]) }
      : null,
  });
  await made.ui.runSync('manual');
  const unlock = bindLast(made.sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 && !made.writes().length; i++) await sleep(50);
  assert.equal(made.writes().length, 1);
  assert.deepEqual(made.writes()[0].body.data.rec, intact.rec);
  assert.equal((await decryptState(made.writes()[0].body.data, pass)).e2eRec, 1,
    'la marca de rec esperado viaja dentro del cifrado');
  // Alguien retira rec del sobre en la nube: la siguiente sync lo
  // detecta antes de subir y ofrece restaurarlo desde la sesión.
  cloudEnv = { ...made.writes()[0].body.data }; delete cloudEnv.rec;
  await made.ui.runSync('manual');
  assert.match(made.sheets.at(-1).html, /código de recuperación/i);
  assert.equal(made.writes().length, 1, 'aún no ha subido nada');
  const sheet = bindLast(made.sheets);
  await sheet.querySelector('#e2e-problem-reencrypt').onclick();
  for (let i = 0; i < 100 && made.writes().length < 2; i++) await sleep(50);
  assert.equal(made.writes().length, 2);
  assert.deepEqual(made.writes()[1].body.data.rec, intact.rec,
    'rec restaurado tal cual');
  assert.equal((await decryptState(made.writes()[1].body.data, recovery))
    .movements[0].id, 'local', 'el código guardado vuelve a abrir la nube');
});

test('v325 auditoría · rec que solo vive en meta se reengancha al subir', async () => {
  const pass = 'frase de prueba larga';
  const recovery = 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ';
  const local = stateWith('local');
  const intact = await encryptState(
    { ...clone(local), syncSeq: 5, e2eRec: 1 }, pass, recovery);
  const stripped = { ...intact }; delete stripped.rec;
  const { createPassphraseVerifier } = await import('../crypto.js');
  const made = makeSync({
    meta: { userId: 'u1', e2e: true, pendingEncryptUpload: true,
      pendingE2ERecovery: intact.rec,
      pendingE2EVerifier: await createPassphraseVerifier(pass),
      e2eSyncSeqMax: 5, lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: stripped, local: clone(local),
  });
  await made.ui.runSync('manual');
  const unlock = bindLast(made.sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 && !made.writes().length; i++) await sleep(50);
  assert.equal(made.writes().length, 1);
  assert.deepEqual(made.writes()[0].body.data.rec, intact.rec,
    'el rec de meta vuelve al sobre');
  assert.equal((await decryptState(made.writes()[0].body.data, recovery))
    .movements[0].id, 'local');
  assert.equal(made.ui.syncMeta().pendingE2ERecovery, null,
    'meta se limpia solo tras subir con rec');
});

test('v325 auditoría · logout en otra pestaña y login en esta conserva la intención E2E', async () => {
  const pass = 'frase de prueba larga';
  const local = stateWith('local');
  const envelope = await encryptState(clone(local), pass,
    'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ');
  const { createPassphraseVerifier } = await import('../crypto.js');
  const made = makeSync({
    meta: { userId: 'u1', e2e: true, pendingEncryptUpload: true,
      pendingE2ERecovery: envelope.rec,
      pendingE2EVerifier: await createPassphraseVerifier(pass),
      lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: clone(local), local: clone(local),
  });
  made.mem.delete('aine-supabase-session-v1');
  made.ui.handleStorageEvent({ key: 'aine-supabase-session-v1', newValue: null });
  assert.equal(made.ui.syncClient.session, null);
  // Vuelve a entrar en esta misma pestaña/instancia.
  made.mem.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'tok-u1', refresh_token: 'r-u1',
    expires_at: Date.now() + 3600_000,
    user: { id: 'u1', email: 'a@b.es' } }));
  made.ui.syncClient.reloadExternal();
  assert.equal(made.ui.e2eState(), 'pending');
  await made.ui.runSync('manual');
  assert.ok(!made.sheets.some(s => /dejó de estar cifrada/.test(s.html)),
    'sin falso aviso de nube descifrada');
  assert.match(made.sheets.at(-1).html, /Desbloquear/);
});

test('v325 auditoría · intención E2E vieja con nube movida desde la base pide decisión', async () => {
  const pass = 'frase de prueba larga';
  const recovery = 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ';
  const local = stateWith('local');
  const envelope = await encryptState(clone(local), pass, recovery);
  const { createPassphraseVerifier } = await import('../crypto.js');
  // Activación quedó pendiente y, mientras, otro aparato subió datos
  // nuevos en claro: la nube se movió desde la base conocida. Antes
  // se fusionaba y se cifraba en silencio, ganando la intención vieja.
  const made = makeSync({
    meta: { userId: 'u1', e2e: true, pendingEncryptUpload: true,
      pendingE2ERecovery: envelope.rec,
      pendingE2EVerifier: await createPassphraseVerifier(pass),
      lastSyncedAt: CLOUD_MS - 86400000, dirty: true, localUpdatedAt: 5 },
    cloudData: stateWith('cloud'), local,
  });
  await made.ui.runSync('manual');
  const unlock = bindLast(made.sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 &&
    !/¿Qué datos mandan\?/.test(made.sheets.at(-1)?.html || ''); i++)
    await sleep(50);
  assert.match(made.sheets.at(-1).html, /¿Qué datos mandan\?/,
    'hoja de decisión, no fusión+cifrado en silencio');
  assert.match(made.sheets.at(-1).html, /cifrado quedó pendiente/);
  assert.deepEqual(made.writes(), [], 'nada sube antes de decidir');
  assert.equal(made.ui.syncMeta().pendingEncryptUpload, true);
  // Elegir la nube conserva sus datos y solo entonces se aplica el
  // formato pendiente sobre ellos.
  const sheet = bindLast(made.sheets);
  await sheet.querySelector('#sync-choose-cloud').onclick();
  for (let i = 0; i < 100 && !made.writes().length; i++) await sleep(50);
  assert.equal(made.writes().length, 1);
  assert.ok(isEncryptedData(made.writes()[0].body.data));
  assert.deepEqual(made.writes()[0].body.data.rec, envelope.rec);
  assert.equal((await decryptState(made.writes()[0].body.data, pass))
    .movements[0].id, 'cloud', 'manda la nube elegida, cifrada después');
  assert.equal(made.ui.syncMeta().pendingEncryptUpload, false);
});

test('v325 auditoría · importar marca la decisión antes de sustituir el estado', () => {
  const misc = __imp3(new URL('../sheets-misc.js', import.meta.url), 'utf8');
  const begin = misc.indexOf("markImportedState?.('begin')");
  const set = misc.indexOf('setState(next)');
  assert.ok(begin >= 0 && set > begin,
    'la marca pendingImportDecision existe antes de setState/save');
  assert.match(misc, /markImportedState\?\.\('cancel'\)/);
});

test('v248 P0-5 · fusión con edición coincidente: el aviso no dice «sin perder nada»', async () => {
  const local = stateWith('m1');
  local.movements[0].amountCents = 1500;
  local.movements[0].updatedAt = CLOUD_MS - 5000;
  const cloud = stateWith('m1');
  cloud.movements[0].amountCents = 1800;
  cloud.movements[0].updatedAt = CLOUD_MS - 4000;
  const made = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS - 10000, dirty: true,
      localUpdatedAt: CLOUD_MS - 5000 },
    cloudData: cloud, local,
  });
  await made.ui.runSync('manual');
  assert.equal(made.getState().movements[0].amountCents, 1800,
    'manda la edición más reciente');
  assert.equal(made.writes().length, 1, 'la fusión se sube');
  const toast = made.toasts.join(' ');
  assert.match(toast, /mandó la edición más reciente/);
  assert.doesNotMatch(toast, /sin perder nada/);
});

});

// ── Origen: tests/v251.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v251.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const existsSync = __imp29;
// v251 · Tanda P3 (25-31) de la auditoría externa sobre v246.
// Conductual: conteo real de derivaciones PBKDF2, almacén falso con
// registro de escrituras, vistas pintadas y plan de capturas. Los
// puntos 28-30 son documentos/workflows: se comprueba su contenido
// porque eso es lo entregado, sin fingir comportamiento de app.

const M = await import('../model.js');
const C = await import('../crypto.js');
const { createStore } = await import('../store.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewAjustes } = await import('../view-ajustes.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-22';
const header = (t, o = {}) => `<header>${o.dateLine ? `<p>${o.dateLine}</p>` : ''}<h1>${t}</h1></header>`;
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;

// Cuenta derivaciones PBKDF2 reales parcheando subtle.deriveKey.
async function countingDerivations(fn) {
  const subtle = crypto.subtle;
  const orig = subtle.deriveKey.bind(subtle);
  let n = 0;
  subtle.deriveKey = (...a) => { n++; return orig(...a); };
  try { return { result: await fn(), n }; }
  finally { subtle.deriveKey = orig; }
}
const PASS = 'frase de prueba larga 251';

test('v251 P3-25 · unlockState deriva una vez y reutiliza la sesión si la sal no cambia', async () => {
  const session = await C.createE2ESession(PASS);
  const envelope = await C.encryptWithSession(session, { hola: 1 });
  // Antes: decryptText derivaba y createE2ESession volvía a derivar (2).
  const first = await countingDerivations(() => C.unlockState(envelope, PASS));
  assert.equal(first.n, 1, `derivaciones al desbloquear: ${first.n}`);
  assert.deepEqual(first.result.state, { hola: 1 });
  // Con la sesión viva y misma sal/frase: cero derivaciones, misma sesión.
  const second = await countingDerivations(() =>
    C.unlockState(envelope, PASS, first.result.session));
  assert.equal(second.n, 0, `derivaciones reutilizando sesión: ${second.n}`);
  assert.equal(second.result.session, first.result.session);
  assert.deepEqual(second.result.state, { hola: 1 });
  // Sal distinta (otra sesión): no reutiliza, deriva una y devuelve sesión nueva.
  const other = await C.createE2ESession(PASS);
  const env2 = await C.encryptWithSession(other, { hola: 2 });
  const third = await countingDerivations(() =>
    C.unlockState(env2, PASS, first.result.session));
  assert.equal(third.n, 1);
  assert.notEqual(third.result.session, first.result.session);
  assert.equal(third.result.session.salt, env2.salt);
  // Frase distinta con sesión ajena: no abre y no devuelve la sesión vieja.
  await assert.rejects(() => C.unlockState(envelope, 'otra frase distinta 251',
    first.result.session), /no abre/);
});

test('v251 P3-25 · código de recuperación: tres derivaciones, no cuatro', async () => {
  const envelope = await C.encryptState({ hola: 3 }, PASS, 'codigo-recuperacion-251');
  const { result, n } = await countingDerivations(() =>
    C.unlockState(envelope, 'codigo-recuperacion-251'));
  assert.deepEqual(result.state, { hola: 3 });
  assert.equal(result.passphrase, PASS);
  // Intento como frase (1, falla) + rec (1) + sobre (1); la sesión sale
  // de la clave del sobre, sin la cuarta derivación de antes.
  assert.equal(n, 3, `derivaciones con código: ${n}`);
});

const fakeStorage = () => {
  const map = new Map(); const writes = [];
  return { map, writes,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => { writes.push([k, String(v).length]); map.set(k, String(v)); },
    removeItem: k => map.delete(k) };
};

test('v251 P3-26 · storageUsage estima sin llenar localStorage', async () => {
  globalThis.localStorage = fakeStorage();
  localStorage.setItem('aine-data-v1', JSON.stringify(M.emptyState()));
  const hadNavigator = 'navigator' in globalThis;
  const prevNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', { configurable: true,
    value: { storage: { estimate: async () => ({ quota: 20_000_000, usage: 1234 }) } } });
  try {
    const store = createStore({ onLocalChange: () => {}, notify: () => {}, getTab: () => 'hoy' });
    localStorage.writes.length = 0;
    const u = await store.storageUsage();
    const maxWrite = Math.max(0, ...localStorage.writes.map(([, len]) => len));
    assert.ok(maxWrite < 1024, `escritura máxima al estimar: ${maxWrite} caracteres`);
    assert.equal(localStorage.getItem('aine-storage-probe-v1'), null);
    // Heurística documentada: min(5M caracteres, quota/2 UTF-16).
    assert.equal(u.localLimit, 5_000_000);
    assert.equal(u.estimate.quota, 20_000_000);
    // Cuota pequeña manda: 2 MB de origen -> 1M caracteres prácticos.
    globalThis.navigator.storage.estimate = async () => ({ quota: 2_000_000, usage: 0 });
    assert.equal((await store.storageUsage()).localLimit, 1_000_000);
    // Sin estimate: fallback seguro de 5M sin escribir sonda.
    globalThis.navigator.storage.estimate = async () => { throw new Error('no'); };
    localStorage.writes.length = 0;
    assert.equal((await store.storageUsage()).localLimit, 5_000_000);
    assert.ok(Math.max(0, ...localStorage.writes.map(([, l]) => l)) < 1024);
  } finally {
    if (hadNavigator) Object.defineProperty(globalThis, 'navigator',
      { configurable: true, value: prevNavigator });
    else delete globalThis.navigator;
  }
});

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-10-01'; a.openingCents = 100000; });
  return st;
}
const ajustesHtml = ({ lastExport = null, autoRows = [] } = {}) =>
  createViewAjustes({ getState: () => seed(), prefs: {}, header,
    vacMode: () => 'naturales', today: () => TODAY, dias, corrupt: {},
    safeGet: k => k === 'aine-last-export' ? lastExport : null,
    syncStatusText: () => '', syncClient: { session: null },
    localHolidayEntries: () => [], readHistory: () => [], readErrorLog: () => [],
    gesturesOff: () => false,
    autoBackupInfo: () => ({ rows: autoRows, warning: '' }), e2eState: () => 'off',
    ledgerObservationText: () => 'Ledger: observación.', hasLegacyCopy: () => false,
    getSubView: () => null }).renderAjustes();

test('v251 P3-27 · la copia automática no cuenta como exportada en Ajustes', () => {
  const recentAuto = [{ at: new Date().toISOString() }];
  const never = ajustesHtml({ autoRows: recentAuto });
  assert.match(never, /Última copia exportada/);
  assert.match(never, /Nunca exportada en este aparato/);
  const old = String(Date.now() - 90 * 864e5);
  const stale = ajustesHtml({ lastExport: old, autoRows: recentAuto });
  assert.match(stale, /conviene exportar una nueva/);
  assert.doesNotMatch(src('view-ajustes.js'), /autoAt/);
});

test('v251 P3-28 · PRUEBAS-MANUALES fiel al estado actual', () => {
  const doc = src('PRUEBAS-MANUALES.md');
  assert.doesNotMatch(doc, /perfil de ejemplo/i);
  assert.doesNotMatch(doc, /configuración de nube continúa vacía/i);
  assert.match(doc, /producción/);
  assert.match(doc, /adopta la última|la última guardada manda|manda la última/);
  assert.match(doc, /VoiceOver/);
  assert.match(doc, /WebKit/);
  assert.match(doc, rx(/__V__/)); // v272: manuales al día
});

test('v251 P3-29 · TypeScript unificado y despliegue tras E2E en docs/', () => {
  const ci = src('docs/ci-workflow.yml');
  const pages = src('docs/pages-workflow.yml');
  const readme = src('README.md');
  for (const [name, text] of [['ci', ci], ['pages', pages], ['readme', readme]]) {
    assert.doesNotMatch(text, /typescript@5\.6\.3|typescript@6\./, name);
  }
  assert.match(ci, /typescript@5\.9\.3/);
  assert.match(pages, /typescript@5\.9\.3/);
  assert.match(readme, /typescript@5\.9\.3/);
  // El despliegue (deploy) depende también del job E2E, no solo de build.
  assert.match(pages, /e2e:/);
  assert.match(pages, /needs:\s*\[build, e2e\]/);
  assert.match(readme, /\.github\/workflows\/ci\.yml/);
  assert.match(readme, /\.github\/workflows\/pages\.yml/);
});

test('v251 P3-30 · propuesta ledger-runtime con bytes, vuelta atrás y pérdida', () => {
  assert.ok(existsSync(new URL('../docs/ledger-runtime-propuesta.md', import.meta.url)));
  const doc = src('docs/ledger-runtime-propuesta.md');
  assert.match(doc, /ledger-observe\.js/);
  assert.match(doc, /bytes/);
  assert.match(doc, /[Vv]olver|rollback/);
  assert.match(doc, /observación/);
  assert.match(doc, /OK de Adri|pendiente de.*OK/);
  // v314: retirado con OK de Adri (Fase 4a): fuera de ASSETS.
  assert.doesNotMatch(src('sw.js'), /ledger-observe\.js/);
});

test('v251 P3-31 · capturas parametrizadas: parseo y plan sin navegador', async () => {
  const mod = await import('./e2e/capturas-version.mjs');
  const opts = mod.parseCapturasArgs(['--version', 'v251', '--out', '/tmp/x',
    '--widths', '320,390', '--themes', 'dark', '--tabs', 'hoy,ajustes', '--font', '23']);
  assert.equal(opts.version, 'v251');
  assert.deepEqual(opts.widths, [320, 390]);
  assert.deepEqual(opts.tabs, ['hoy', 'ajustes']);
  assert.equal(opts.fontPx, 23);
  const plan = mod.planCapturas(opts);
  assert.equal(plan.length, 4);
  assert.ok(plan.every(p => p.path.startsWith('/tmp/x/') && p.path.endsWith('.png')));
  assert.throws(() => mod.parseCapturasArgs(['--tabs', 'nope']), /pestaña/);
  assert.match(src('README.md'), /capturas-version\.mjs/);
});

// --- P3-31 lote convertido de [texto] a comportamiento (ui/fase4) ---
const hoyHtml = st => createViewHoy({ getState: () => st, save: () => true,
  render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
  header, holidayName: () => null, today: () => TODAY, fmtSignedEUR, prefs: {},
  corrupt: {}, safeGet: () => String(Date.now()), setTab: () => {},
  setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: i => i,
  syncAlertState: () => ({}) }).renderHoy();

test('v251 P3-31 convertido · sin onboarding, bienvenida sin panel en ceros', () => {
  const st = M.emptyState(); st.onboarded = false;
  const html = hoyHtml(st);
  assert.match(html, /Bienvenido a Áine/);
  assert.match(html, /Fijar mi dinero/);
  assert.doesNotMatch(html, /Mi dinero/);
});

test('v251 P3-31 convertido · nombre Áine en manifest y título', () => {
  const manifest = JSON.parse(src('manifest.webmanifest'));
  assert.equal(manifest.name, 'Áine');
  assert.equal(manifest.short_name, 'Áine');
  assert.match(src('index.html'), /<title>Áine<\/title>/);
});

test('v251 P3-31 convertido · cero sin signo en importes', () => {
  assert.equal(fmtSignedEUR(0, '−'), M.fmtEUR(0));
  assert.doesNotMatch(M.fmtEUR(0), /[−-]/);
  assert.match(fmtSignedEUR(-150, '−'), /−/);
});

test('v251 P3-31 convertido · Hoy: bote pendiente y Puedes gastar sin tarjeta vieja', () => {
  const st = seed();
  st.bote.push({ id: 'b1', date: TODAY, amountCents: 5000, status: 'pendiente',
    method: 'efectivo', cashCents: null, note: '', movementId: null, movementIds: [] });
  const html = hoyHtml(st);
  assert.match(html, /Puedes gastar/);
  assert.doesNotMatch(html, /Cierre previsto|Cómo se calcula|today-pending-bote/);
});

test('v251 P3-31 convertido · teclado de importe con aria-live', async () => {
  const { createAmountKeypad } = await import('../keypad.js');
  const kp = createAmountKeypad({ getState: () => seed(), vibrate: () => {} });
  const html = kp.amountKeypadHTML('m', { label: 'Importe' });
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /quick-amounts/);
  assert.match(html, /data-key="7"/);
});

test('v251 P3-31 convertido · iconos SVG reales sin glifos de texto', async () => {
  const { ICON_PATHS, icon } = await import('../util.js');
  for (const n of ['home', 'calendar', 'wallet', 'sliders', 'trisquel'])
    assert.ok(ICON_PATHS[n], n);
  assert.match(icon('home'), /<svg class="svg-ico"/);
  assert.doesNotMatch(Object.values(ICON_PATHS).join(''), /[⌂▦▤⚙]/);
});

test('v251 P3-31 convertido · cuenta Tarjeta/Otra y borrado seguro en el modelo', () => {
  assert.equal(M.ACCOUNT_TYPES.tarjeta, 'Tarjeta');
  assert.equal(M.ACCOUNT_TYPES.otra, 'Otra');
  const st = seed();
  const extra = { id: 'acc-x', name: 'Tarjeta X', type: 'tarjeta',
    openingCents: 0, openingDate: '2026-10-01', confirmed: true };
  st.accounts.push(extra);
  assert.equal(M.accountDeleteBlocker(st, 'acc-x'), null);
  st.movements.push({ id: 'm1', date: TODAY, amountCents: -100,
    accountId: 'acc-x', category: 'Comida', note: '', kind: 'gasto' });
  assert.ok(M.accountDeleteBlocker(st, 'acc-x'), 'con movimientos no se borra');
  assert.throws(() => M.deleteAccount(st, 'acc-x'));
  st.movements = st.movements.filter(m => m.id !== 'm1');
  M.deleteAccount(st, 'acc-x');
  assert.ok(!st.accounts.some(a => a.id === 'acc-x'));
});

test('v251 P3-31 convertido · media de bote en Hoy desde 2 días', () => {
  const st = seed();
  const bote = (id, date, cents) => ({ id, date, amountCents: cents,
    status: 'cobrado', method: 'efectivo', cashCents: null, note: '',
    movementId: null, movementIds: [] });
  st.bote.push(bote('b1', '2026-12-20', 4000), bote('b2', '2026-12-21', 6000));
  const html = hoyHtml(st);
  assert.match(html, /home-month/);
  assert.match(html, /Media por día con bote[\s\S]*?50,00/);
});

test('v251 P3-31 convertido · Calendario Mes con selector y etiqueta de día', async () => {
  const { createViewCalendario } = await import('../view-calendario.js');
  const st = seed();
  st.shifts.push({ id: 's1', date: TODAY, type: 'trabajado', start: '09:00', end: '17:00' });
  const hoyApi = createViewHoy({ getState: () => st, save: () => true,
    render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
    header, holidayName: () => null, today: () => TODAY, fmtSignedEUR, prefs: {},
    corrupt: {}, safeGet: () => String(Date.now()), setTab: () => {},
    setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
    syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}) });
  const html = createViewCalendario({ getState: () => st, render: () => {},
    openSheet: () => {}, closeSheet: () => {},
    field: (l, c) => `<label>${l}${c}</label>`, header,
    holidaysForYear: () => [], vacMode: () => 'naturales',
    vacUsedCount: () => 0, today: () => TODAY, clampPeriod: p => p, dias,
    getCalMonth: () => '2026-12', setCalMonth: () => {}, getHoraShow: () => 12,
    getChartSel: () => null, setMonthSlide: () => {}, shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: hoyApi.dayCell, getSubView: () => null, prefs: { calView: 'mes' },
    holidayName: () => null, getCalWeek: () => '' }).renderCalendario();
  assert.match(html, /Vista del calendario/);
  assert.match(html, /cal-grid/);
  assert.match(html, /aria-label="[^"]*Trabajado/);
});

});

// ── Origen: tests/v281.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v281.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp4;
const stateHash = __imp36;
// v281 · guardado durable de sync: «Sincronizado» solo tras confirmación
// local durable (espejo o IndexedDB) y hash que casa con la nube.

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tick = () => sleep(0);

function fakeLocalStorage() {
  const map = new Map();
  const ls = { map, quotaData: false, quotaMeta: false,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem(k, v) {
      if ((ls.quotaData && k === 'aine-data-v1') ||
          (ls.quotaMeta && k === 'aine-sync-meta-v1')) {
        const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
      }
      map.set(k, String(v));
    },
    removeItem: k => map.delete(k) };
  return ls;
}
function fakeIndexedDB() {
  const data = new Map(); let gate = null;
  const idb = { data, abortWrites: false,
    holdWrites() { let release; gate = new Promise(r => { release = r; });
      return () => { gate = null; release(); }; },
    open() {
      const db = { objectStoreNames: { contains: n => n === 'auto' },
        createObjectStore: () => ({}),
        transaction: (_name, mode) => {
          const writes = new Map(), deletes = new Set();
          const readK = k => deletes.has(k) ? undefined
            : writes.has(k) ? writes.get(k) : data.get(k);
          const req = value => { const r = { result: value, error: null,
            onsuccess: null, onerror: null };
            queueMicrotask(() => r.onsuccess?.()); return r; };
          const store = { get: k => req(readK(k)),
            put: (v, k) => { writes.set(k, v); deletes.delete(k); return req(k); },
            delete: k => { writes.delete(k); deletes.add(k); return req(undefined); } };
          const tx = { objectStore: () => store, oncomplete: null, onerror: null, onabort: null };
          const finish = () => {
            if (mode === 'readwrite' && idb.abortWrites) tx.onabort?.();
            else { if (mode === 'readwrite') {
                for (const k of deletes) data.delete(k);
                for (const [k, v] of writes) data.set(k, v); }
              tx.oncomplete?.(); } };
          if (mode === 'readwrite' && gate) gate.then(() => queueMicrotask(finish));
          else queueMicrotask(finish);
          return tx;
        }, close() {} };
      const r = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    } };
  return idb;
}
const baseState = () => { const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
  return st; };
async function makeStore() {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  localStorage.setItem('aine-data-v1', JSON.stringify(baseState()));
  const { createStore } = await import('../store.js');
  const notices = []; let changes = 0;
  const store = createStore({ onLocalChange: () => { changes++; },
    notify: (msg, _u, opts) => notices.push({ msg, kind: opts?.kind }),
    getTab: () => 'hoy' });
  return { store, notices, changes: () => changes };
}
const addMovement = (store, id = 'm1') => store.getState().movements.push(
  { id, date: '2026-12-26', kind: 'gasto', amountCents: 123,
    accountId: store.getState().accounts[0].id, category: 'Otros', note: id });

test('v281 store · cuota: saveDurable espera a que IndexedDB confirme', async () => {
  const { store } = await makeStore();
  await store.initAutoBackups();
  localStorage.quotaData = true;
  const release = indexedDB.holdWrites();
  addMovement(store);
  let settled = false;
  const p = store.saveDurable().then(v => { settled = true; return v; });
  await sleep(30);
  assert.equal(settled, false, 'sin confirmar IndexedDB no hay durable');
  release();
  assert.equal(await p, true);
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements[0].id, 'm1');
});

test('v281 store · cuota + IndexedDB caído: durable false y reintento guarda', async () => {
  const { store, notices } = await makeStore();
  await store.initAutoBackups();
  localStorage.quotaData = true; indexedDB.abortWrites = true;
  addMovement(store);
  assert.equal(await store.saveDurable(), false);
  assert.equal(notices.filter(n => /No se ha podido guardar/.test(n.msg)).length, 1);
  indexedDB.abortWrites = false;
  assert.equal(await store.saveDurable(), true, 'el mismo estado reintenta');
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements[0].id, 'm1');
});

test('v281 store · espejo ok es durable aunque IndexedDB caiga; antes de init espera', async () => {
  const a = await makeStore(); await a.store.initAutoBackups();
  indexedDB.abortWrites = true; addMovement(a.store);
  assert.equal(await a.store.saveDurable(), true, 'localStorage síncrono ya confirmó');
  const b = await makeStore();
  localStorage.quotaData = true; addMovement(b.store, 'm-pending');
  let settled = false;
  const p = b.store.saveDurable().then(v => { settled = true; return v; });
  await sleep(20); assert.equal(settled, false);
  await b.store.initAutoBackups();
  assert.equal(await p, true);
});

test('v281 store · edición posterior durable cubre el snapshot anterior', async () => {
  const { store } = await makeStore();
  await store.initAutoBackups();
  localStorage.quotaData = true;
  const release = indexedDB.holdWrites();
  addMovement(store, 'm1');
  const first = store.saveDurable();
  addMovement(store, 'm2');
  const second = store.saveDurable();
  release();
  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements.length, 2);
});

// ---------- sync-ui con nube falsa ----------
async function makeSync({ cloudState, cloudAt = 1000, meta = {}, durable = async () => true,
  saveDurable = async () => true, onPush = null } = {}) {
  globalThis.localStorage = fakeLocalStorage();
  delete globalThis.indexedDB;
  const user = { id: 'u1', email: 'a@b.es' };
  localStorage.setItem('aine-supabase-session-v1', JSON.stringify(
    { access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3, user }));
  localStorage.setItem('aine-sync-meta-v1', JSON.stringify(
    { userId: 'u1', lastSyncedAt: 1000, lastSyncOkAt: 900, dirty: true,
      lastSyncedHash: 'viejo', ...meta }));
  let cloud = cloudState ? { data: cloudState, updatedAt: cloudAt } : null;
  const pushes = [];
  globalThis.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    const json = body => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (method === 'GET') return json(cloud ? [{ data: cloud.data,
      updated_at: new Date(cloud.updatedAt).toISOString() }] : []);
    if (method === 'POST' || method === 'PATCH') {
      const body = JSON.parse(opts.body);
      pushes.push(body);
      if (onPush) await onPush(body);
      cloud = { data: body.data, updatedAt: 2000 };
      return json([{ data: body.data, updated_at: new Date(2000).toISOString() }]);
    }
    return json([]);
  };
  let state = baseState();
  const toasts = [];
  const { createSyncUI } = await import('../sync-ui.js');
  const ui = createSyncUI({ getState: () => state,
    setState: next => { state = next; }, save: () => true,
    saveDurable, awaitDurableState: durable,
    ensureStateShape: s => s, saveAutoBackup: async () => {},
    isCorruptDecisionPending: () => false, getTab: () => 'hoy',
    render() {}, toast: m => toasts.push(m), field: (l, i) => i,
    openSheet() {}, closeSheet() {}, clearUndo() {}, setSkipTypedOnce() {} });
  return { ui, toasts, pushes, getState: () => state,
    setState: next => { state = next; }, cloud: () => cloud };
}

test('v281 sync · subida no sella ok hasta durable; si falla queda pendiente', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const old = baseState();
  const { ui } = await makeSync({ cloudState: old,
    durable: () => gate.then(() => false) });
  ui.getState?.();
  const run = ui.runSync('manual');
  await sleep(30);
  assert.equal(ui.syncMeta().lastSyncOkAt, 900, 'aún no sella');
  release();
  await run;
  assert.equal(ui.syncMeta().lastSyncOkAt, 900, 'sin durable no hay ok nuevo');
  assert.equal(ui.syncMeta().dirty, true, 'queda pendiente para reintentar');
  assert.doesNotMatch(ui.syncStatusText(), /^Sincronizado/);
  ui.bumpSyncGeneration(); // cancela el reintento automático del test
});

test('v281 sync · descarga no se aplica ni sella si no queda durable', async () => {
  const cloudState = baseState();
  cloudState.movements.push({ id: 'cloud1', date: '2026-12-26', kind: 'gasto',
    amountCents: 500, accountId: cloudState.accounts[0].id, category: 'Otros', note: 'nube' });
  const { ui, getState } = await makeSync({ cloudState, cloudAt: 2000,
    meta: { dirty: false, lastSyncedAt: 1000 }, saveDurable: async () => false });
  const before = JSON.stringify(getState());
  await ui.runSync('manual');
  assert.equal(JSON.stringify(getState()), before, 'estado local intacto');
  assert.equal(ui.syncMeta().lastSyncOkAt, 900);
  assert.doesNotMatch(ui.syncStatusText(), /^Sincronizado/);
  ui.bumpSyncGeneration();
});

test('v281 sync · edición durante la subida queda dirty, no ok limpio', async () => {
  const old = baseState();
  let ctx;
  ctx = await makeSync({ cloudState: old, onPush: async () => {
    ctx.getState().movements.push({ id: 'durante', date: '2026-12-26', kind: 'gasto',
      amountCents: 700, accountId: ctx.getState().accounts[0].id, category: 'Otros', note: 'x' });
    ctx.ui.markLocalChange();
  } });
  ctx.getState().movements.push({ id: 'antes', date: '2026-12-26', kind: 'gasto',
    amountCents: 300, accountId: ctx.getState().accounts[0].id, category: 'Otros', note: 'y' });
  await ctx.ui.runSync('manual');
  assert.equal(ctx.ui.syncMeta().dirty, true);
  assert.notEqual(ctx.ui.syncMeta().lastSyncedHash, stateHash(ctx.getState()));
  assert.doesNotMatch(ctx.ui.syncStatusText(), /^Sincronizado/);
  ctx.ui.bumpSyncGeneration();
});

test('v281 sync · mismo hash sin durable no sella; meta sin persistir tampoco', async () => {
  const same = baseState();
  const a = await makeSync({ cloudState: same, meta: { dirty: false },
    durable: async () => false });
  a.setState(structuredClone(same));
  await a.ui.runSync('manual');
  assert.equal(a.ui.syncMeta().lastSyncOkAt, 900);
  assert.doesNotMatch(a.ui.syncStatusText(), /^Sincronizado/);
  const b = await makeSync({ cloudState: baseState(), meta: { dirty: true } });
  b.getState().movements.push({ id: 'm', date: '2026-12-26', kind: 'gasto',
    amountCents: 100, accountId: b.getState().accounts[0].id, category: 'Otros', note: 'm' });
  localStorage.quotaMeta = true;
  await b.ui.runSync('manual');
  assert.doesNotMatch(b.ui.syncStatusText(), /^Sincronizado/,
    'si la marca ok no persiste, no se anuncia');
  a.ui.bumpSyncGeneration(); b.ui.bumpSyncGeneration();
});

test('v281 · doble toque importar/restaurar y elecciones sync en curso', () => {
  const misc = src('sheets-misc.js'), sync = src('sync-ui.js');
  assert.match(misc, /replaceBusy/, 'confirmReplace con guarda en curso');
  assert.match(misc, /saveDurable/, 'importar espera durable y revierte si falla');
  assert.match(sync, /choiceBusy/, 'elecciones sync con guarda en curso');
  assert.match(src('app.js'), /saveDurable/, 'app inyecta saveDurable');
  assert.match(src('app.js'), /awaitDurableState/, 'app inyecta awaitDurableState');
});

});

// ── Origen: tests/v287.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v287.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v287 · banda superior siempre opaca y hit-testeable', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const band = ios.match(/(?:^|\n)#top-edge\{([^}]*)\}/); // v288: sin gate standalone
  assert.ok(band, 'banda siempre presente');
  assert.match(band[1], /position:fixed;top:0;left:0;right:0/);
  assert.match(band[1], /height:max\(env\(safe-area-inset-top\),18px\)/);
  assert.match(band[1], /background:#000(?:;|$)/);
  assert.match(band[1], /pointer-events:auto/);
  assert.match(band[1], /visibility:visible/);
  assert.match(band[1], /opacity:1/);
  assert.match(band[1], /transform:none/);
  assert.doesNotMatch(ios, /#top-edge\{[^}]*opacity:\.76/);
  assert.doesNotMatch(ios, /body\.nav-animating #top-edge/);
});

test('v287 · html y body comparten fondo opaco de página', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /html,body\{[^}]*background:var\(--bg\)/);
});

test('v287 · sin black-translucent en runtime', () => {
  for (const f of ['index.html', 'theme-boot.js', 'app.js']) {
    assert.doesNotMatch(read(f), /content\s*=\s*['"]black-translucent|content="black-translucent"/, f);
  }
  assert.match(read('index.html'), /apple-mobile-web-app-status-bar-style" content="default"/);
});

});

// ── Origen: tests/v289.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v289.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const compactTitleProgress = __imp37;
// v289 · animación del título al scroll (vídeo de Adri, iOS
// 27.2.1: degradado arreglado, «se ve mal la animación»).
// Causa: umbral binario a 72px + compacta que baja/sube con
// transición temporal de 250ms desacoplada del dedo: al bajar,
// el título grande ya se fue y la compacta aún no llega (hueco
// sin título); al volver, la compacta tarda en salir y tapa/
// recorta el título grande. Arreglo por causa, sin quitar el
// efecto: fundido ligado a la posición de scroll (como iOS),
// secuencial para que nunca convivan los dos títulos plenos.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v289 título · progreso ligado al scroll, secuencial', () => {
  assert.deepEqual(compactTitleProgress(0), { compact: 0, large: 1 });
  assert.deepEqual(compactTitleProgress(-30), { compact: 0, large: 1 },
    'rebote arriba: título grande pleno, sin compacta');
  const mid = compactTitleProgress(42);
  assert.ok(mid.large < 0.35 && mid.compact < 0.35,
    `a mitad de camino ninguno manda (large=${mid.large}, compact=${mid.compact})`);
  for (let y = 0; y <= 120; y += 2) {
    const p = compactTitleProgress(y);
    assert.ok(p.compact >= 0 && p.compact <= 1 && p.large >= 0 && p.large <= 1);
    assert.ok(!(p.compact > 0.6 && p.large > 0.6),
      `sin duplicado pleno a scrollY=${y}`);
  }
  assert.deepEqual(compactTitleProgress(72), { compact: 1, large: 0 });
  assert.deepEqual(compactTitleProgress(600), { compact: 1, large: 0 });
  // Monótono en ambos sentidos: volver arriba deshace el fundido
  // al ritmo del dedo, sin cola temporal.
  let prev = compactTitleProgress(0);
  for (let y = 2; y <= 90; y += 2) {
    const p = compactTitleProgress(y);
    assert.ok(p.compact >= prev.compact && p.large <= prev.large);
    prev = p;
  }
});

test('v289 título · movimiento reducido: cambio seco, sin fundido', () => {
  assert.deepEqual(compactTitleProgress(30, true), { compact: 0, large: 1 });
  assert.deepEqual(compactTitleProgress(80, true), { compact: 1, large: 0 });
});

test('v289 título · CSS sin transición temporal en la compacta', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // v293: sin variables CSS por frame (invalidaban el subárbol);
  // opacity/transform directos con dedupe en render-restore.js.
  assert.doesNotMatch(ios, /--compact-p|--large-p/);
  const bar = ios.match(/#compact-bar\{[^}]*\}/);
  assert.ok(bar, 'compacta presente');
  assert.match(bar[0], /opacity:0/);
  assert.match(bar[0], /transition:none/,
    'sin cola de 250ms: manda la posición de scroll');
  assert.doesNotMatch(bar[0], /backdrop-filter|gradient/,
    'sin blur ni degradado nuevos');
  assert.match(ios, /#top-edge\{display:block;position:fixed[^}]*background:#000[^}]*opacity:1/);
  assert.match(ios, /#compact-bar\{background:#000;border-bottom-color:var\(--hairline\);/,
    'compacta del color literal de la página, como v288');
});

test('v289 título · app sincroniza al scroll y al repintar', () => {
  const app = src('app.js');
  assert.match(app, /createCompactScroll/);
  const rr = src('render-restore.js');
  assert.match(rr, /syncCompactTitle\(\{ bar: barEl, head: headEl,[^}]*scrollY/);
  assert.doesNotMatch(rr, /setProperty\('--compact-p'|setProperty\('--large-p'/);
  assert.match(rr, /style\.opacity/);
  assert.doesNotMatch(app, /scrollY > 72 \|\| \(on && scrollY > 24\)/,
    'fuera el umbral binario con histéresis');
  const render = app.slice(app.indexOf('function renderInner()'));
  assert.match(render.slice(0, render.indexOf('\n}\n')), /syncCompact\(\)/,
    'renderInner sincroniza la compacta antes de entregar el frame');
});

test('v289 versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v299.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v299.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const M = __imp4;
// v299 · Tombstones por entrada: borrar presupuesto/categoría/festivo/
// omisión no resucita al sincronizar con un aparato viejo.

const clone = x => JSON.parse(JSON.stringify(x));
function baseState() {
  const st = M.emptyState();
  st.onboarded = true;
  st.settings.localHolidays = { '2027-01-06': 'Reyes', '2027-05-01': 'Trabajo' };
  st.settings.budgets = { gasto: { Comida: 30000, Ocio: 10000 }, ingreso: {} };
  st.categories.gasto = [...st.categories.gasto, 'Mascota'];
  st.recurring.push({ id: 'r1', name: 'Alquiler', kind: 'gasto',
    amountCents: 20000, day: 5, accountId: 'banco', category: 'Casa',
    everyMonths: 1, createdAt: '2026-10-01', paidPeriods: {},
    skippedPeriods: ['2026-11'] });
  M.stampStateChanges(M.emptyState(), st, 1000);
  return st;
}
const device = (base, at, edit) => {
  const st = clone(base);
  edit(st);
  M.stampStateChanges(base, st, at);
  return st;
};
const merge = (a, b) => M.mergeStates(clone(a), clone(b), 10000, { baseAt: 1500 });

test('v299 · A borra entradas y B viejo sincroniza: no resucitan', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    delete st.settings.localHolidays['2027-01-06'];
    delete st.settings.budgets.gasto.Comida;
    st.categories.gasto = st.categories.gasto.filter(c => c !== 'Mascota');
    M.unskipRecurring(st, 'r1', '2026-11');
  });
  for (const r of [merge(a, base), merge(base, a)]) {
    assert.deepEqual(r.conflicts, []);
    assert.equal(r.state.settings.localHolidays['2027-01-06'], undefined);
    assert.equal(r.state.settings.localHolidays['2027-05-01'], 'Trabajo');
    assert.equal(r.state.settings.budgets.gasto.Comida, undefined);
    assert.equal(r.state.settings.budgets.gasto.Ocio, 10000);
    assert.ok(!r.state.categories.gasto.includes('Mascota'));
    assert.ok(!(r.state.recurring[0].skippedPeriods || []).includes('2026-11'));
    assert.deepEqual(M.assertInvariants(r.state), []);
  }
  // La copia exportada conserva marcas y tombstones de entrada.
  const round = M.importBackup(M.exportBackup(a));
  assert.ok(round.entryTombstones.some(t => t.c === 'budgets'));
  assert.ok(round.entryTombstones.some(t => t.c === 'categories'));
  assert.ok(round.entryTombstones.some(t => t.c === 'localHolidays'));
  assert.ok(round.entryTombstones.some(t => t.c === 'skippedPeriods'));
  assert.ok(round.entryUpdatedAt);
});

test('v299 · B edita otra entrada: no resucita la borrada por A', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    delete st.settings.budgets.gasto.Comida;
    delete st.settings.localHolidays['2027-01-06'];
    st.categories.gasto = st.categories.gasto.filter(c => c !== 'Mascota');
    M.unskipRecurring(st, 'r1', '2026-11');
  });
  const b = device(base, 3000, st => {
    st.settings.budgets.gasto.Ocio = 12000;
    st.settings.localHolidays['2027-05-01'] = 'Día del Trabajo';
    st.categories.gasto = [...st.categories.gasto, 'Deporte'];
    st.recurring[0].name = 'Alquiler revisado';
  });
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.settings.budgets.gasto.Comida, undefined);
  assert.equal(r.state.settings.budgets.gasto.Ocio, 12000);
  assert.equal(r.state.settings.localHolidays['2027-01-06'], undefined);
  assert.equal(r.state.settings.localHolidays['2027-05-01'], 'Día del Trabajo');
  assert.ok(!r.state.categories.gasto.includes('Mascota'));
  assert.ok(r.state.categories.gasto.includes('Deporte'));
  assert.equal(r.state.recurring[0].name, 'Alquiler revisado');
  assert.ok(!(r.state.recurring[0].skippedPeriods || []).includes('2026-11'));
});

test('v299 · B edita/recrea la misma entrada tras el borrado: manda la edición', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    delete st.settings.budgets.gasto.Comida;
    delete st.settings.localHolidays['2027-01-06'];
    st.categories.gasto = st.categories.gasto.filter(c => c !== 'Mascota');
    M.unskipRecurring(st, 'r1', '2026-11');
  });
  const b0 = device(base, 2500, st => M.unskipRecurring(st, 'r1', '2026-11'));
  const b = device(b0, 3000, st => {
    st.settings.budgets.gasto.Comida = 35000;
    st.settings.localHolidays['2027-01-06'] = 'Epifanía';
    st.categories.gasto = st.categories.gasto.map(c => c === 'Mascota' ? 'MASCOTA' : c);
    M.skipRecurring(st, 'r1', '2026-11');
    M.skipRecurring(st, 'r1', '2026-12');
  });
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.settings.budgets.gasto.Comida, 35000);
  assert.equal(r.state.settings.localHolidays['2027-01-06'], 'Epifanía');
  assert.ok(r.state.categories.gasto.some(c => M.normalizeText(c) === 'mascota'));
  assert.ok(r.state.recurring[0].skippedPeriods.includes('2026-11'));
  assert.ok(r.state.recurring[0].skippedPeriods.includes('2026-12'));
});

test('v299 · recrear en A y deshacer el borrado ganan al tombstone', () => {
  const base = baseState();
  const deleted = device(base, 2000, st => {
    delete st.settings.budgets.gasto.Comida;
  });
  const recreated = device(deleted, 3000, st => {
    st.settings.budgets.gasto.Comida = 30000;
  });
  assert.equal(merge(recreated, base).state.settings.budgets.gasto.Comida, 30000);
  // Deshacer restaura la foto previa y guardar sella contra el estado
  // borrado: la entrada recreada lleva marca posterior al tombstone.
  const undone = clone(base);
  M.stampStateChanges(deleted, undone, 4000);
  assert.equal(merge(undone, deleted).state.settings.budgets.gasto.Comida, 30000);
});

test('v299 · importar copia antigua no gana a un borrado posterior', () => {
  const base = baseState();
  const deleted = device(base, 2000, st => {
    delete st.settings.budgets.gasto.Comida;
    st.categories.gasto = st.categories.gasto.filter(c => c !== 'Mascota');
  });
  // Copia anterior a v299: sin entryUpdatedAt ni tombstones de entrada.
  const old = clone(base);
  delete old.entryUpdatedAt;
  old.tombstones = (old.tombstones || []).filter(t =>
    ['accounts','movements','bote','shifts','recurring','scheduled','hora'].includes(t.c));
  const imported = M.importBackup(JSON.stringify(old));
  const r = merge(deleted, imported);
  assert.equal(r.state.settings.budgets.gasto.Comida, undefined);
  assert.ok(!r.state.categories.gasto.includes('Mascota'));
});

test('v299 · renombrar categoría no resucita nombre ni sobre antiguos', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    M.renameCategory(st, 'gasto', 'Comida', 'Alimentación');
  });
  const r = merge(a, base);
  assert.deepEqual(r.conflicts, []);
  assert.ok(r.state.categories.gasto.includes('Alimentación'));
  assert.ok(!r.state.categories.gasto.includes('Comida'));
  assert.equal(r.state.settings.budgets.gasto.Comida, undefined);
  assert.equal(r.state.settings.budgets.gasto['Alimentación'], 30000);
});

test('v299 · desapuntar recurrente/programado no resucita el enlace', () => {
  let a = baseState();
  a.scheduled.push({ id: 'p1', name: 'Taller', kind: 'gasto', amountCents: 5000, date: '2026-12-10', accountId: 'banco', category: 'Casa', paidMovementId: null });
  M.payRecurring(a, 'r1', '2026-12');
  M.payScheduled(a, 'p1');
  M.stampStateChanges(M.emptyState(), a, 1000);
  const bOld = clone(a);
  M.unpayRecurring(a, 'r1', '2026-12');
  M.unpayScheduled(a, 'p1');
  M.stampStateChanges(bOld, a, 2000);
  const merged = M.mergeStates(a, bOld, 3000).state;
  assert.equal(merged.recurring[0].paidPeriods['2026-12'], undefined);
  assert.equal(merged.scheduled[0].paidMovementId, null);
  assert.equal(merged.movements.length, 0);
});

test('v299 · ajuste escalar borrado no resucita desde B viejo', () => {
  let a = baseState();
  a.scheduled.push({ id: 'p1', name: 'Taller', kind: 'gasto', amountCents: 5000, date: '2026-12-10', accountId: 'banco', category: 'Casa', paidMovementId: null }); a.settings.salaryCents = 145000; M.stampStateChanges(M.emptyState(), a, 1000);
  const bOld = clone(a);
  delete a.settings.salaryCents; M.stampStateChanges(bOld, a, 2000);
  const merged = M.mergeStates(a, bOld, 3000).state;
  assert.equal(merged.settings.salaryCents ?? null, null);
});

test('v299 · export/import conserva marcas; aparato viejo las pierde sin dañar', () => {
  let a = baseState();
  a.scheduled.push({ id: 'p1', name: 'Taller', kind: 'gasto', amountCents: 5000, date: '2026-12-10', accountId: 'banco', category: 'Casa', paidMovementId: null }); M.stampStateChanges(M.emptyState(), a, 1000);
  const bOld = clone(a);
  M.setBudget(a, 'gasto', 'Comida', null);
  M.stampStateChanges(bOld, a, 2000);
  const round = M.importBackup(M.exportBackup(a));
  assert.ok(round.entryTombstones.some(t => t.c === 'budgets'));
  assert.ok(round.entryUpdatedAt['categories:gasto:comida']);
  // Simulación v298: reconstruir sin campos nuevos no bloquea ni
  // inventa datos; al volver a un aparato nuevo con tombstone, el
  // borrado se reaplica (la convergencia exige actualizar aparatos).
  const oldDevice = clone(bOld);
  delete oldDevice.entryTombstones; delete oldDevice.entryUpdatedAt;
  const merged = M.mergeStates(a, oldDevice, 3000).state;
  assert.equal(merged.settings.budgets.gasto.Comida, undefined);
});

});

__imp9('v318 · boot crea el almacén auto si abre IndexedDB primero', async () => {
  const fs = await import('node:fs');
  const boot = fs.readFileSync(new URL('../boot.js', import.meta.url), 'utf8');
  __imp2.match(boot, /onupgradeneeded[\s\S]{0,200}createObjectStore\('auto'\)/);
});

__imp9('v318 · código recuperación minúsculas y errores permanentes sin reintento', async () => {
  const fs = await import('node:fs');
  const crypto = fs.readFileSync(new URL('../crypto.js', import.meta.url), 'utf8');
  __imp2.match(crypto, /toUpperCase\(\)/);
  const sync = fs.readFileSync(new URL('../sync.js', import.meta.url), 'utf8');
  __imp2.match(sync, /versión más nueva/);
  __imp2.match(sync, /dañada/);
});

__imp9('v318 · sellado de subida no borra marcas aparecidas en vuelo', async () => {
  const fs = await import('node:fs');
  const ui = fs.readFileSync(new URL('../sync-ui.js', import.meta.url), 'utf8');
  __imp2.match(ui, /pendingImportDecision: !!syncMeta\(\)\.pendingImportDecision/);
  __imp2.match(ui, /pendingEncryptSeq/);
  __imp2.doesNotMatch(ui, /pendingImportDecision: false,\n\s+\.\.\.\(e2eSeq/);
});

__imp9('v318 · marca servidor con microsegundos no se confunde en el mismo ms', async () => {
  const fs = await import('node:fs');
  const ui = fs.readFileSync(new URL('../sync-ui.js', import.meta.url), 'utf8');
  __imp2.match(ui, /lastSyncedAtRaw/);
  __imp2.match(ui, /updatedAtRaw !== meta.lastSyncedAtRaw/);
});

__imp9('v319 · IndexedDB divergente sin marcas no se pisa con el espejo', async () => {
  const map = new Map();
  globalThis.localStorage = { get length(){return map.size;}, key:i=>[...map.keys()][i]??null,
    getItem:k=>map.get(k)??null, setItem:(k,v)=>map.set(k,String(v)), removeItem:k=>map.delete(k) };
  const data = new Map();
  globalThis.indexedDB = { data, open(){ const db={objectStoreNames:{contains:n=>n==='auto'},createObjectStore:()=>({}),
    transaction:(_n,mode)=>{ const writes=new Map(); const req=v=>{const r={result:v,error:null};queueMicrotask(()=>r.onsuccess?.());return r;};
      const store={get:k=>req(writes.has(k)?writes.get(k):data.get(k)),put:(v,k)=>{writes.set(k,v);return req(k);},delete:k=>req(undefined)};
      const tx={objectStore:()=>store}; queueMicrotask(()=>{if(mode==='readwrite')for(const [k,v] of writes)data.set(k,v);tx.oncomplete?.();}); return tx; },close(){}};
    const r={result:db,error:null}; queueMicrotask(()=>{r.onupgradeneeded?.();r.onsuccess?.();}); return r; } };
  const mk = cents => { const st=__imp4.emptyState(); st.onboarded=true; st.accounts[0].openingCents=cents; st.accounts[0].confirmed=true; return JSON.stringify(st); };
  localStorage.setItem('aine-data-v1', mk(111111));
  data.set('aine-data-v1', mk(424242));
  const store = __imp7({ onLocalChange:()=>{}, notify:()=>{}, getTab:()=>'hoy' });
  await store.initAutoBackups();
  __imp2.equal(JSON.parse(data.get('aine-data-v1')).accounts[0].openingCents, 424242,
    'IndexedDB divergente se conserva, no lo pisa el espejo');
});

__imp9('v319 · boot no exporta copia automática vieja por su fecha de guardado', async () => {
  const fs = await import('node:fs');
  const boot = fs.readFileSync(new URL('../boot.js', import.meta.url), 'utf8');
  __imp2.doesNotMatch(boot, /Math\.max\(Date\.parse\(slot\.at/);
  __imp2.match(boot, /parsed\.data/);
});

__imp9('v319 · sync espera a la recuperación IndexedDB antes de subir', async () => {
  const fs = await import('node:fs');
  const ui = fs.readFileSync(new URL('../sync-ui.js', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  __imp2.match(ui, /await ctx\.initReady\?\.\(\)/);
  __imp2.match(app, /initReady: initAutoBackups/);
});
