// Conteo de tests GENERADO desde el runner (Fase 4 v9): nadie cuenta a
// mano en README/CHANGELOG. Ejecuta la suite archivo a archivo con el
// reporter TAP de node:test y clasifica cada test por su título:
//   [texto]  -> solo regex/copys sobre fuentes, NO es cobertura de
//               comportamiento (ui.test.mjs y fase4.test.mjs).
//   resto    -> comportamiento (modelo, interacción, sync, fases v9…).
// Uso: node tests/count-tests.mjs [--json]
// Sale con código 1 si algún test falla (sirve también de verificación).
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const dir = new URL('./', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort();
const rows = [];
let failed = 0;
for (const file of files) {
  const res = spawnSync(process.execPath,
    ['--test', '--test-reporter=tap', new URL(file, dir).pathname],
    { encoding: 'utf8' });
  const tap = `${res.stdout || ''}\n${res.stderr || ''}`;
  let total = 0, texto = 0, pass = 0;
  for (const line of tap.split('\n')) {
    const ok = line.match(/^ok \d+ - (.*)$/);
    const notOk = line.match(/^not ok \d+ - (.*)$/);
    if (!ok && !notOk) continue;
    total++;
    if (ok) pass++;
    if ((ok || notOk)[1].startsWith('[texto]')) texto++;
  }
  failed += total - pass;
  rows.push({ file, total, texto, comportamiento: total - texto, pass });
}
const sum = k => rows.reduce((s, r) => s + r[k], 0);
const totals = { total: sum('total'), texto: sum('texto'),
  comportamiento: sum('comportamiento'), pass: sum('pass'), failed };
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ files: rows, totals }, null, 2));
} else {
  for (const r of rows)
    console.log(`${r.file.padEnd(24)} ${String(r.total).padStart(3)}  ` +
      `(comportamiento ${r.comportamiento}, [texto] ${r.texto})` +
      (r.pass === r.total ? '' : `  ¡${r.total - r.pass} en rojo!`));
  console.log(`TOTAL ${totals.total} tests: ${totals.comportamiento} de ` +
    `comportamiento + ${totals.texto} [texto] (solo fuentes, no cuentan ` +
    `como cobertura). En verde: ${totals.pass}/${totals.total}.`);
}
process.exit(failed ? 1 : 0);
