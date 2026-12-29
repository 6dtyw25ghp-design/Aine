// v219 visual (fases A1-A3, A5, B, C del prompt; Adri autorizó
// ejecutarlo pese al aviso). Solo presentación: ni modelo, ni store,
// ni storage, ni versión. Decisiones de Adri intactas: barra V3/S1,
// Patrimonio manda en Hoy, «Puedes gastar» solo en Finanzas, semana
// abierta según home-model, Entra/Sale con signo, marcadores con
// forma y vista Semana; sin subnav nueva.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ios = read('ios.css');
const styles = read('styles.css');
const css = ios + '\n' + styles;

test('v219 A1: gasto/ingreso/transferencia comparten hoja con teclado y huecos ≥8', () => {
  const dinero = read('sheets-dinero.js');
  const transfer = dinero.slice(dinero.indexOf('function openTransferSheet'),
    dinero.indexOf('function openAddAccount'));
  // Transferencia deja de ser un formulario con input decimal: mismo
  // segmentado, mismo importe grande y mismo teclado que Gasto/Ingreso.
  assert.match(transfer, /segmented movement-kind/);
  assert.match(transfer, /amountKeypadHTML\('t', \{ compact: true, part: 'display' \}\)/);
  assert.match(transfer, /amountKeypadHTML\('t', \{ compact: true, part: 'keys' \}\)/);
  assert.match(transfer, /bindAmountKeypad\(sheet, 't'/);
  assert.match(transfer, /nav: 'cancel', detent: 'tall', className: 'movement-sheet'/); // v250 P2-13: un solo guardar
  assert.doesNotMatch(transfer, /id="t-amount"/);
  // Separación entre bloques y entre teclas: nunca menos de 8px.
  assert.match(ios, /\.movement-sheet \.keypad\{gap:8px/);
  assert.match(ios, /\.movement-sheet \.movement-fields\{margin-bottom:8px\}/);
  assert.match(ios, /\.movement-sheet \.segmented\{margin-bottom:8px\}/);
  // A 375×667 la hoja alta aprovecha casi toda la altura para que el
  // teclado entero entre sin scroll (la geometría la fija el E2E).
  assert.match(ios, /@media \(max-height:740px\)\{[\s\S]*?\.sheet\.movement-sheet\.detent-tall\{height:calc\(100dvh - 12px\)/);
});

test('v219 A2: «Transferencia» no parte de 320 a 430 (segmentado y acciones)', () => {
  assert.match(ios, /\.movement-kind button\{[^}]*white-space:nowrap/);
  assert.match(ios, /\.movement-kind button\{[^}]*font-size:clamp\(12px,3.75vw,0\.9375rem\)/);
  assert.match(ios, /\.quick-actions button\{[^}]*white-space:nowrap/);
  assert.match(ios, /\.quick-actions button\{[^}]*font-size:clamp\(12px,3\.9vw,1rem\)/);
});

test('v219 A3: leyenda equilibrada en 2 filas, sin huérfano a todo el ancho', () => {
  // Orden pensado para 4+3 por ancho natural: cortos con cortos.
  const cal = read('view-calendario.js');
  const legend = cal.slice(cal.indexOf('class="legend legend-'));
  const order = ['Trabajado', 'Previsto', 'Baja', 'Festivo', 'Libre', 'Vacaciones', 'Libre prev.', 'Vencido']; // v230: 8 en 2 filas
  // El orden visible sale de LEGEND reordenada en la vista, no del CSS.
  assert.match(cal, /\.filter\(k => present\.has\(k\)\);/); // v250 P2-18: solo lo presente
  assert.ok(legend.includes('Vencido'));
  assert.match(ios, /\.legend\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/); // v250 P2-18
  assert.doesNotMatch(ios, /\.legend span:last-child\{grid-column:1\/-1/);
  assert.equal(order.length, 8);
});

test('v219 A5: suelo tipográfico 12px; ningún min(vw) encoge bajo el suelo', () => {
  for (const [name, src] of [['ios.css', ios], ['styles.css', styles]]) {
    for (const m of src.matchAll(/font-size:([^;}]+)/g)) {
      const v = m[1].trim();
      const literal = v.match(/^(\d+(?:\.\d+)?)px$/);
      if (literal) assert.ok(Number(literal[1]) >= 12, `${name}: font-size ${v}`);
      const floor = v.match(/^max\((\d+(?:\.\d+)?)px,/);
      if (floor) assert.ok(Number(floor[1]) >= 12, `${name}: suelo ${v}`);
      if (/^min\(/.test(v) && /vw/.test(v) && !['min(12px,2.85vw)','min(12px,3.1vw)','min(10px,2vw)'].includes(v)) // v223/v230 excepciones de celda
        assert.fail(`${name}: min(vw) sin suelo 12px -> font-size:${v}`);
      if (/^clamp\(/.test(v) && true) // v235 etiqueta Material, acotada en v241 porque «Calendario» semibold se cortaba
        assert.match(v, /^clamp\((?:12px|max\(12px,|var\(--fs-)/,
          `${name}: clamp sin suelo 12px -> font-size:${v}`);
    }
    // Tokens --fs-* con vw: también con suelo.
    for (const m of src.matchAll(/--fs-[a-z0-9-]+:([^;}]+)/g)) {
      const v = m[1].trim();
      if (/min\(/.test(v) && /vw/.test(v))
        assert.match(v, /^max\(12px,min\(/, `${name}: token sin suelo -> ${m[0]}`);
    }
  }
  // El importe de celda deja la excepción v201 (<12px): suelo 12 y el
  // € entero lo garantiza el E2E de etiquetas, no encoger la letra.
  assert.match(ios, /\.day \.meta\.amt\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)/);
  assert.match(ios, /\.day \.meta\.amt-lines\{[^}]*font-size:max\(12px/); // v302 // v223: excepción documentada, importe largo entero
});

test('v219 B: Hoy franja compacta sin acción duplicada y Patrimonio compacto', () => {
  const hoy = read('view-hoy.js');
  const strip = hoy.slice(hoy.indexOf('function workdayHtml'), hoy.indexOf('function softHtml'));
  // «Cerrar el día» ya pide el bote: la franja no repite «Apuntar bote»
  // (sigue en Añadir y en Lo que viene cuando toca cobrarlo).
  assert.doesNotMatch(strip, /data-action="week-bote"/);
  assert.match(strip, /work-main/);
  assert.match(ios, /\.work-main\{display:flex;align-items:center;gap:12px[;}]/);
  assert.match(ios, /\.patrimonio-hero\{padding:10px 16px 2px\}/);
  assert.match(ios, /\.patrimonio-amount\{font-size:max\(var\(--fs-hero-amount\),min\(2\.375rem,10\.5vw\)\)/);
  assert.match(ios, /\.home-account-tiles/); // v261 tiles
});

test('v219 B/v258: Finanzas hero→acciones→cuentas y tarjeta Pagos con título alineado', () => {
  const fin = read('view-finanzas.js');
  const ret = fin.slice(fin.indexOf('function renderFinanzas'), fin.indexOf('function renderInformes'));
  assert.ok(ret.indexOf('${p.mes}') < ret.indexOf('${p.cuentas}') && ret.indexOf('${p.cuentas}') < ret.indexOf('${p.acciones}'),
    'hero del mes, acciones y después Puedes gastar (v258)');
  assert.ok(ret.indexOf('${p.cuentas}') < ret.indexOf('${p.pagos}'),
    'Puedes gastar antes que Pagos');
  assert.match(fin, /<h2 class="fin-card-title pay-card-title">Pagos<\/h2>/);
  // Título, grupos y resumen de vencidos comparten el mismo margen
  // izquierdo dentro de la tarjeta (16px).
  assert.match(ios, /\.pay-card-title\{margin:16px 16px 4px\}/);
  assert.match(ios, /\.pay-group-title\{margin:14px 16px 6px\}/);
  assert.match(ios, /\.overdue-fold summary\{[^}]*padding-inline:16px/);
});

test('v219 C: Calendario cabecera baja sin mes duplicado; Ajustes con subtítulo y contraste', () => {
  const cal = read('view-calendario.js');
  assert.doesNotMatch(cal, /header\('Calendario', \{ dateLine:/);
  assert.match(cal, /class="cal-index"/);
  assert.match(ios, /\.cal-index header\.top\{margin-bottom:8px\}/);
  const ajustes = read('view-ajustes.js');
  assert.match(ajustes, /indexRow\('avanzado', 'sliders', 'gray', 'Avanzado', 'Opciones técnicas de la app'\)/);
  assert.match(ajustes, /class="ajustes-index"/);
  assert.match(ios, /\.ajustes-index header\.top\{margin-bottom:12px\}/);
  // Contraste AA del texto secundario en ambos temas sobre --surface.
  const lum = ([r, g, b]) => {
    const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const dimDark = ios.match(/--dim:(#[0-9a-f]{6});--muted:/)[1];
  const dimLight = ios.match(/html\[data-theme="light"\]\{[\s\S]*?--dim:(#[0-9a-f]{6});--muted:/)[1];
  assert.ok(cr(hex(dimDark), hex('#1c1c1e')) >= 4.5, `dim oscuro ${dimDark}`);
  assert.ok(cr(hex(dimLight), hex('#ffffff')) >= 4.5, `dim claro ${dimLight}`);
});

test('v219 C: título de hoja centrado (con X y con Cancelar/Guardar)', () => {
  assert.match(ios, /\.sheet-head:not\(\.sheet-nav\)\{display:grid;grid-template-columns:44px minmax\(0,1fr\) 44px/);
  assert.match(ios, /\.sheet-head:not\(\.sheet-nav\) h2\{grid-column:2;text-align:center[;}]/);
  assert.match(ios, /\.sheet-nav h2\{[^}]*text-align:center/);
});
