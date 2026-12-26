// v274: revisión exhaustiva, tanda UI/accesibilidad y código/docs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v274-1 · setup paso 1: Atrás oculto no reserva espacio', () => {
  const hoy = src('view-hoy.js');
  assert.doesNotMatch(hoy, /su-back.*visibility/);
  assert.match(hoy, /\$\('#su-back', sheet\)\.hidden = step === 0/);
  assert.match(src('styles.css'), /#su-back\[hidden\]\{display:none\}/);
});

test('v274-2 · bienvenida compacta a texto grande (320 root28)', () => {
  const css = src('ios.css');
  assert.match(css, /\.welcome\{[^}]*padding:clamp\(20px,6dvh,56px\) 24px 24px/);
  assert.match(css, /\.welcome-logo\{width:min\(96px,24vw\);height:min\(96px,24vw\)/);
  assert.match(css, /\.welcome h1\{font-size:max\(12px,min\(2rem,11vw\)\)/);
  assert.match(css, /\.welcome-text\{font-size:max\(12px,min\(1\.0625rem,5\.3vw\)\)/);
  assert.match(css, /\.welcome \.btn\{font-size:max\(12px,min\(var\(--fs-base\),5\.3vw\)\)\}/);
  assert.match(css, /\.welcome-legal\{font-size:max\(12px,min\(0\.75rem,3\.8vw\)\)/);
});

test('v274-3 · chips Repetir esta semana ≥44 de ancho', () => {
  const css = src('styles.css');
  assert.match(css, /#s-repeat-days\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(44px,1fr\)\);gap:4px\}/);
  assert.match(css, /#s-repeat-days \.chip\{min-width:44px;min-height:44px/);
});

test('v274-4 · título barra compacta ≥44×44', () => {
  assert.match(src('styles.css'),
    /#compact-bar \.cb-title\{[^}]*min-width:44px;min-height:44px/);
});

test('v274-5 · meses gráfico Finanzas: zona ≥44 y centro más cercano', () => {
  assert.match(src('ios.css'), /\.fin-chart-col button::after\{[^}]*inset:0 -11px/);
  const actions = src('actions.js');
  assert.match(actions, /'fin-chart-month': \(el, e\) => \{/);
  assert.match(actions, /closest\('\.fin-chart-bars'\)/);
});

test('v274-6 · setup anuncia el paso y mueve el foco', () => {
  const hoy = src('view-hoy.js');
  assert.match(hoy, /id="su-live" aria-live="polite"/);
  assert.match(hoy, /\$\('#su-live', sheet\)\.textContent = `Paso \$\{step \+ 1\} de 3`/);
  assert.match(hoy, /setup-step" tabindex="-1"/);
  assert.match(hoy, /if \(focusStep\) \$\('\.setup-step', sheet\)\?\.focus\?\.\(\)/);
});

test('v274-7 · package.json raíz honesto, no duplicado del E2E', () => {
  const pkg = JSON.parse(src('package.json'));
  assert.equal(pkg.name, 'aine');
  assert.equal(pkg.type, 'module');
  assert.match(pkg.scripts.test, /node --test tests\/\*\.test\.mjs/);
  assert.doesNotMatch(JSON.stringify(pkg.scripts), /run\.mjs/);
  const e2e = JSON.parse(src('tests/e2e/package.json'));
  assert.equal(e2e.name, 'aine-e2e');
  assert.ok(existsSync(new URL('../tests/e2e/run.mjs', import.meta.url)));
});

test('v274-8 · SUPABASE.md alineado con registro público abierto', () => {
  const s = src('SUPABASE.md');
  const sec = s.slice(s.indexOf('## Endurecimiento'), s.indexOf('## Tamaño'));
  assert.match(sec, /registro público queda abierto por decisión de Adri/);
  assert.doesNotMatch(sec, /\*\*Desactivar el alta abierta\*\*/);
});

test('v274-9 · workflows preparados: suelo de tests y tsc al día', () => {
  for (const f of ['docs/pages-workflow.yml', 'docs/ci-workflow.yml']) {
    const w = src(f);
    assert.match(w, /n>=1136/, f); // suite v274: 1110 + 11
    assert.match(w, /typescript@5\.9\.3/, f);
  }
});

test('v274-10 · E2E puede servir dist/ por entorno', () => {
  const h = src('tests/e2e/helpers.mjs');
  assert.match(h, /AINE_E2E_ROOT/);
  assert.match(h, /serveRoot/);
  assert.match(src('README.md'), /AINE_E2E_ROOT=dist/);
});

test('v274-11 · versión aine-v275', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v275'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v275$/m);
});
