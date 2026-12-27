// v94 · Estados con colores de sistema, gráficos con el acento, calendario «Puntos» y Hoy más
// tranquilo. Lo que se puede medir o renderizar se mide o se renderiza; lo que solo lee fuentes
// lleva [texto]. Los valores efectivos son los de ios.css sobre styles.css (ios.css va sin
// @layer y gana siempre), igual que en v87.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('ios.css');
const M = await import('../model.js');

const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const after = css.split(':root{')[1];
const iosRoot = ios.split(':root{')[1].split('\n}')[0];
const iosLight = ios.split('html[data-theme="light"]{')[1].split('\n}')[0];
const baseDark = toks(after.split('html[data-theme="light"]{')[0]);
const baseLight = { ...baseDark, ...toks(after.split('html[data-theme="light"]{')[1].split('}')[0]) };
const resolve = T => Object.fromEntries(Object.entries(T).map(([k, v]) => {
  let x = v; for (let i = 0; i < 4; i++) x = x.replace(/var\((--[a-z0-9-]+)\)/g, (_, n) => T[n] ?? '');
  return [k, x];
}));
const DARK = resolve({ ...baseDark, ...toks(iosRoot) });
const LIGHT = resolve({ ...baseLight, ...toks(iosRoot), ...toks(iosLight) });

const rgba = v => {
  if (v.startsWith('#')) { let h = v.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const p = v.match(/rgba?\(([^)]+)\)/)[1].split(',').map(Number); return [p[0], p[1], p[2], p[3] ?? 1];
};
const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

for (const [theme, T] of [['oscuro', DARK], ['claro', LIGHT]]) {
  test(`v94 · ok, peligro y aviso (valores efectivos) llegan a AA como texto sobre fondo y superficies en ${theme}`, () => {
    for (const fg of ['--ok', '--danger', '--amber'])
      for (const bg of ['--bg', '--surface', '--surface2', '--sheet-bg']) {
        const b = rgba(T[bg]), r = ratio(rgba(T[fg]), b);
        assert.ok(r >= 4.5, `${fg} (${T[fg]}) sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
  });
  test(`v94 · ok, peligro y aviso llegan a AA sobre su propio tinte (píldoras, avisos) en ${theme}`, () => {
    for (const [fg, tint] of [['--ok', '--ok-bg'], ['--danger', '--danger-bg'], ['--amber', '--amber-bg']])
      for (const bg of ['--surface', '--surface2', '--sheet-bg']) {
        const base = rgba(T[bg]), b = over(rgba(T[tint]), base), r = ratio(rgba(T[fg]), b);
        assert.ok(r >= 4.5, `${fg} sobre ${tint} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
  });
  test(`v94 · las barritas de tipo de día y las barras seleccionadas pasan 3:1 (no texto) en ${theme}`, () => {
    for (const bg of ['--surface', '--surface2'])
      for (const k of ['trab', 'libre', 'vac', 'baja', 'fest']) {
        const r = ratio(rgba(T[`--p-${k}-d`]), rgba(T[bg]));
        assert.ok(r >= 3, `--p-${k}-d sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
    for (const [fg, bg] of [['--accent', '--surface'], ['--sys-gray', '--surface'], ['--ios-fill', '--surface']]) {
      const r = ratio(rgba(T[fg]), rgba(T[bg]));
      assert.ok(r >= 3, `${fg} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
    }
  });
}

test('[texto] v94 · ios.css es la fuente efectiva de los estados: los semánticos salen de --sys-* en oscuro', () => {
  assert.match(iosRoot, /--ok:var\(--sys-green\)/);
  assert.match(iosRoot, /--amber:var\(--sys-orange\)/);
  assert.match(iosRoot, /--overdue-dot:var\(--sys-red\)/);
  // styles.css conserva los valores antiguos: quitar el <link> de ios.css sigue devolviendo el diseño anterior.
  assert.match(css, /--ok:#a8c8ae/);
  assert.match(css, /--danger:#e2a08f/);
});

test('[texto] v94 · un solo desenfoque y una sola sombra para la barra compacta y la de pestañas', () => {
  // v234: barras opacas sin cristal; --material-blur queda para el menú contextual.
  assert.match(ios, /#tabbar\{[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)/); // v243 cristal YouTube
  assert.doesNotMatch(ios, /#compact-bar[^{]*\{[^}]*backdrop-filter/);
  assert.match(ios, /#compact-bar\{background:#000/); // v288: literal de página, sin --bar-bg
  assert.match(ios, /#tabbar\{[^}]*border:0;overflow:hidden;box-shadow:inset 0 0 0 1px rgba\(255,255,255,\.16\),0 10px 30px/); // v197: --bar-shadow estaba sombreada por la sombra Liquid Glass efectiva
  assert.equal((ios.match(/blur\(18px\)/g) || []).length, 2); // v244: -webkit- y estándar, un solo desenfoque
});

test('[texto] v94 · los gráficos usan el acento y el gris de sistema, no los grises plateados --chart*', () => {
  const nuevo = ios.slice(ios.indexOf('/* v94 · Gráficos'));
  assert.doesNotMatch(nuevo.slice(0, nuevo.indexOf('/* v94 · Calendario')), /--chart[1-4]/);
  assert.doesNotMatch(nuevo, /\.evolution/); // gráfico retirado en v160
  assert.match(nuevo, /\.bar\.selected\{background:var\(--accent\)\}/);
});

// ---------- preferencia del calendario ----------
const { createViewAjustes } = await import('../view-ajustes.js');
const ctxAjustes = prefs => ({ getState: () => { const s = M.emptyState(); s.onboarded = true; return s; },
  prefs, header: t => `<header><h1>${t}</h1></header>`, field: (l, i) => i, holidayName: () => null,
  holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales', vacUsedCount: () => 0,
  today: () => '2026-12-14', clampPeriod: p => p, dias: n => `${n} días`, corrupt: {},
  safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => 'Al día', syncClient: { session: null },
  getCatKind: () => 'gasto', readHistory: () => [], localHolidayEntries: () => [], e2eState: () => 'off',
  getSubView: () => 'apariencia' }); // v195: subpantalla Apariencia
const activo = (html, v) => new RegExp(`data-action="cal-style" data-v="${v}" class="active"`).test(html);

test('v94 · Ajustes ofrece Puntos y Relleno; Puntos es el valor por defecto y Relleno se recuerda', () => {
  for (const prefs of [{}, { calStyle: 'puntos' }, { calStyle: 'cualquier-cosa' }, undefined]) {
    const html = createViewAjustes(ctxAjustes(prefs)).renderAjustes();
    assert.ok(activo(html, 'puntos') && !activo(html, 'relleno'), JSON.stringify(prefs));
  }
  const html = createViewAjustes(ctxAjustes({ calStyle: 'relleno' })).renderAjustes();
  assert.ok(activo(html, 'relleno') && !activo(html, 'puntos'));
  assert.doesNotMatch(html, /\bundefined\b|\bNaN\b/);
});

test('[texto] v94 · la preferencia es local y se aplica antes del primer pintado y al cambiarla', () => {
  assert.ok(read('theme-boot.js').includes("localStorage.getItem('aine-prefs-v1')"));
  assert.ok(read('theme-boot.js').includes('document.documentElement.dataset.cal = cal'));
  assert.match(read('chrome.js'), /document\.documentElement\.dataset\.cal = prefs\.calStyle === 'relleno'/);
  assert.match(read('actions.js'), /'cal-style': el => dispatch\(\{ undo: false, persist: false/);
  assert.match(read('store.js'), /calStyle: prefs\.calStyle === 'relleno' \? 'relleno' : 'puntos'/);
  // No es un dato de la app: no entra en settings ni en el esquema que se sincroniza.
  assert.doesNotMatch(read('model.js'), /calStyle/);
});

test('[texto] v94 · «Relleno» devuelve las casillas de color: todas las reglas nuevas cuelgan de :not([data-cal="relleno"])', () => {
  const bloque = ios.slice(ios.indexOf('/* v94 · Calendario'), ios.indexOf('/* v94 · Hoy'));
  const reglas = bloque.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(r => r.trim()).filter(Boolean);
  assert.ok(reglas.length >= 15);
  for (const r of reglas) assert.match(r, /^html:not\(\[data-cal="relleno"\]\)/, r.slice(0, 80));
});

// ---------- Hoy: solo lo que ya toca lleva «Apuntar» ----------
test('v94 · Hoy: «Apuntar» solo en vencidos y en lo de hoy; lo demás es una fila tranquila (v195: icono, sin glifo)', async () => {
  const { createViewHoy } = await import('../view-hoy.js');
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  // Fechas relativas al reloj real: homeModel usa new Date(), así que el test vale cualquier día.
  const d = n => M.addDays(M.todayStr(), n);
  const pago = (id, name, date) => ({ id, name, date, amountCents: 1000, kind: 'gasto', accountId: 'banco',
    category: 'Otros', paidMovementId: null });
  st.scheduled = [pago('p-vencido', 'Vencido', d(-3)), pago('p-hoy', 'Hoy', d(0)), pago('p-futuro', 'Futuro', d(3))];
  const hoy = createViewHoy({
    getState: () => st, save: () => true, render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => i, header: t => `<h1>${t}</h1>`, holidayName: () => null, vacUsedCount: () => 0,
    today: () => M.todayStr(), fmtSignedEUR: c => M.fmtEUR(c), dias: n => `${n} días`, prefs: {}, corrupt: {},
    safeGet: () => null, syncPill: () => '', setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
    openDaySheet: () => {}, syncClient: { session: null },
  });
  const html = hoy.renderHoy();
  const fila = id => { const m = html.match(new RegExp(`<div class="pay-row pay-unified home-coming-row[^"]*" data-key="[^"]*${id}[^"]*">[\\s\\S]*?</div>`)); return m?.[0] || ''; };
  const vencido = fila('p-vencido'), deHoy = fila('p-hoy'), futuro = fila('p-futuro');
  assert.ok(vencido && deHoy && futuro, 'las tres filas existen');
  for (const f of [vencido, deHoy]) {
    assert.match(f, /data-action="pay"/); assert.match(f, /more-btn[^>]*><svg/); assert.doesNotMatch(f, /home-coming-row calm/);
  }
  assert.match(futuro, /home-coming-row calm/);
  assert.doesNotMatch(futuro, /data-action="pay"/);
  assert.match(futuro, /data-action="payment-menu"[^>]*aria-label="Más acciones de Futuro"><svg/);
});

test('[texto] v94 · Hoy: tarjeta agrupada para las tres cifras y «Evolución» con indicio de botón', () => {
  const bloque = ios.slice(ios.indexOf('/* v94 · Hoy'));
  assert.doesNotMatch(bloque, /\.home-tiles?\{/); // v220: tarjeta bajo Mi dinero fuera
  assert.doesNotMatch(bloque, /\.evolution-title/);
  assert.match(bloque, /\.home-coming-row\.calm \.more-btn\{grid-column:4/);
});
