// aine-v203 · auditoría B: tsc limpio, vigilante de arranque paciente,
// higiene de scripts, aviso de festivos y clickjacking. Rojo primero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { checkHolidays } from '../scripts/check-holidays.mjs';
import { shouldIncludeInAudit } from '../scripts/package-audit.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const root = new URL('../', import.meta.url).pathname;

// ---------- B1 · tsc y CI ----------
test('v203 B1: storage-adapter tipa tail como Promise<unknown> y CI/README fijan el mismo tsc', () => {
  assert.match(read('storage-adapter.js'), /Promise<unknown>/);
  const ci = existsSync(root + '.github/workflows/ci.yml')
    ? read('.github/workflows/ci.yml') : '';
  const docsCi = existsSync(root + 'docs/ci-workflow.yml')
    ? read('docs/ci-workflow.yml') : '';
  const workflow = ci.includes('typescript@5.9.3') ? ci : docsCi;
  assert.match(workflow, /typescript@5\.9\.3/);
  assert.match(read('README.md'), /typescript@5\.9\.3/);
  // check-cache-version ya lo cubre la suite (v12-fase1) y además va
  // como paso explícito del job de tests.
  assert.match(read('tests/v12-fase1.test.mjs'), /checkCacheVersion\(\)/);
  assert.match(workflow, /node tests\/check-cache-version\.mjs/);
});

// ---------- B2/B5 · boot.js con DOM falso ----------
function runBoot({ framed = false, idbData = {}, localData = {} } = {}) {
  const timers = [];
  const listeners = {};
  const appEl = { innerHTML: '', querySelector: () => null };
  const buttons = {};
  const deleted = [];
  let reloads = 0;
  const document = {
    readyState: 'interactive',
    getElementById: id => id === 'app' ? appEl
      : (buttons[id] ||= { onclick: null }),
    createElement: () => ({ click() {}, remove() {} }),
    body: { appendChild() {} },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const window = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    caches: {
      keys: async () => ['aine-v202', 'otra-cache'],
      delete: async k => { deleted.push(k); return true; },
    },
  };
  window.self = window;
  window.top = framed ? {} : window;
  const sandbox = {
    window, document,
    navigator: { onLine: true },
    location: { reload: () => { reloads++; } },
    localStorage: {
      getItem: k => localData[k] ?? null, setItem: (k, v) => { localData[k] = v; },
    },
    sessionStorage: {
      getItem: () => null, setItem: () => {},
    },
    caches: window.caches,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    Blob: class { constructor(parts) { this.parts = parts; } },
    File: class { constructor(parts, name) { this.parts = parts; this.name = name; } },
    URL: { createObjectURL: blob => { sandbox.__blob = blob; return 'blob:x'; },
      revokeObjectURL: () => {} },
    indexedDB: {
      open: () => {
        const req = {};
        queueMicrotask(() => {
          req.result = {
            objectStoreNames: { contains: () => true },
            transaction: () => ({
              objectStore: () => ({
                get: key => {
                  const r = {};
                  queueMicrotask(() => { r.result = idbData[key]; r.onsuccess?.(); });
                  return r;
                },
              }),
            }),
            close() {},
          };
          req.onsuccess?.();
        });
        return req;
      },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(read('boot.js'), sandbox);
  return { timers, listeners, appEl, buttons, deleted, sandbox,
    reloads: () => reloads, document };
}
const tick = () => new Promise(r => setImmediate(r));

test('v203 B2: red lenta sin error no borra cachés ni recarga; rescate tras load + margen', async () => {
  const b = runBoot();
  assert.ok(b.timers.length >= 1);
  assert.ok(Math.max(...b.timers.map(t => t.ms)) >= 10000,
    'umbral mayor que los 4 s de antes');
  // Vence el primer temporizador sin load: aún no hay rescate.
  for (const t of [...b.timers]) t.fn();
  assert.equal(b.appEl.innerHTML, '');
  assert.deepEqual(b.deleted, []);
  assert.equal(b.reloads(), 0);
  // load + margen: rescate sin tocar cachés (sin señal de fallo).
  b.document.readyState = 'complete';
  b.listeners.load?.();
  for (const t of [...b.timers]) t.fn();
  await tick();
  assert.match(b.appEl.innerHTML, /no ha podido arrancar/);
  assert.deepEqual(b.deleted, []);
  assert.equal(b.reloads(), 0);
});
test('v203 B2: con error real de carga de script sí borra cachés aine-* y recarga una vez', async () => {
  const b = runBoot();
  b.listeners.error?.({ target: { tagName: 'SCRIPT', src: 'app.js' } });
  b.document.readyState = 'complete';
  b.listeners.load?.();
  for (const t of [...b.timers]) t.fn();
  await tick(); await tick();
  assert.deepEqual(b.deleted, ['aine-v202']);
  assert.equal(b.reloads(), 1);
});
test('v203 B2: el rescate exporta lo más reciente de IndexedDB, no solo localStorage', async () => {
  const viejo = JSON.stringify({ movements: [{ id: 1, updatedAt: 1000 }] });
  const nuevo = JSON.stringify({ movements: [{ id: 2, updatedAt: 2000 }] });
  const b = runBoot({
    localData: { 'aine-data-v1': viejo },
    idbData: { 'aine-data-v1': nuevo },
  });
  b.document.readyState = 'complete';
  b.listeners.load?.();
  for (const t of [...b.timers]) t.fn();
  await tick();
  assert.match(b.appEl.innerHTML, /Exportar datos crudos/);
  await b.buttons['boot-export'].onclick();
  await tick(); await tick();
  const blob = b.sandbox.__blob;
  assert.ok(blob, 'se crea el archivo de exportación');
  assert.equal(blob.parts.join(''), nuevo);
});
test('v203 B5: en un iframe ajeno muestra aviso en lugar de la app', () => {
  const b = runBoot({ framed: true });
  assert.match(b.appEl.innerHTML, /marco|iframe|ventana/i);
  assert.equal(b.sandbox.window.__aineFramed, true);
});

// ---------- B3 · higiene ----------
test('v203 B3: build.mjs --help enseña uso y un argumento desconocido sale con 2 sin construir', () => {
  const help = spawnSync(process.execPath, ['scripts/build.mjs', '--help'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout + help.stderr, /Uso:/);
  const bad = spawnSync(process.execPath, ['scripts/build.mjs', '--no-existe'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stdout + bad.stderr, /Uso:/);
  assert.match(read('.gitignore'), /^dist\/$/m);
});
test('v203 B3: el paquete de auditoría excluye node_modules y PNG de capturas', () => {
  assert.equal(shouldIncludeInAudit('tests/e2e/node_modules/playwright-core/index.js'), false);
  assert.equal(shouldIncludeInAudit('capturas-auditoria/hoy.png'), false);
  assert.equal(shouldIncludeInAudit('dist/app.js'), false);
  assert.equal(shouldIncludeInAudit('app.js'), true);
  assert.equal(shouldIncludeInAudit('icon-512.png'), true);
  assert.match(read('README.md'), /package-audit/);
});

// ---------- B4 · festivos ----------
test('v203 B4: desde octubre avisa si falta la tabla oficial del año siguiente', () => {
  assert.equal(checkHolidays('2026-12-19').ok, true); // 2027 oficial
  assert.equal(checkHolidays('2027-09-30').ok, true); // aún no es octubre
  const falta = checkHolidays('2027-10-01');
  assert.equal(falta.ok, false);
  assert.equal(falta.year, 2028);
  assert.match(falta.title, /2028/);
  assert.match(falta.body, /HOLIDAYS_OFFICIAL|holidays\.js/);
  const cli = spawnSync(process.execPath,
    ['scripts/check-holidays.mjs', '--date', '2027-10-01'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(cli.status, 3);
  assert.match(cli.stdout, /2028/);
  const ok = spawnSync(process.execPath,
    ['scripts/check-holidays.mjs', '--date', '2026-12-19'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(ok.status, 0);
});
test('v203 B4: workflow mensual de festivos listo (en .github o en docs con instrucciones)', () => {
  const enGithub = existsSync(root + '.github/workflows/holidays.yml')
    ? read('.github/workflows/holidays.yml') : '';
  const enDocs = existsSync(root + 'docs/holidays-workflow.yml')
    ? read('docs/holidays-workflow.yml') : '';
  const wf = enGithub || enDocs;
  assert.match(wf, /cron:/);
  assert.match(wf, /check-holidays/);
  assert.match(wf, /issues: write/);
  if (!enGithub) assert.match(wf, /\.github\/workflows\/holidays\.yml/);
});
