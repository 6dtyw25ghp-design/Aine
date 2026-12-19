// Comprueba que exista tabla oficial de festivos del año siguiente
// (v203 B4). Desde octubre, si falta, el workflow mensual abre un
// issue; la heurística «estimado» no se toca. Testeable en Node:
//   node scripts/check-holidays.mjs [--date YYYY-MM-DD]
// Salida: JSON {ok, year, title, body}; código 0 si está, 3 si falta.
import { HOLIDAYS_OFFICIAL } from '../holidays.js';

export function checkHolidays(dateText, official = HOLIDAYS_OFFICIAL) {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(dateText || ''));
  if (!m) return { ok: false, year: null, title: 'Fecha no válida',
    body: `check-holidays: fecha «${dateText}» no válida (YYYY-MM-DD).` };
  const year = Number(m[1]) + 1;
  if (Number(m[2]) < 10)
    return { ok: true, year, title: '', body: '' };
  if (Object.hasOwn(official, year))
    return { ok: true, year, title: '', body: '' };
  return {
    ok: false,
    year,
    title: `Falta la tabla oficial de festivos de ${year}`,
    body: [
      `Desde octubre toca contrastar el DOGV y añadir la tabla oficial`,
      `de ${year} a \`HOLIDAYS_OFFICIAL\` en \`holidays.js\`, fecha a fecha,`,
      `con la referencia del decreto (como 2026/2027). Hasta entonces la`,
      `app usa la heurística marcada «estimado» para ${year}.`,
      ``,
      `Comprobación: \`node scripts/check-holidays.mjs\` (v203).`,
    ].join('\n'),
  };
}

if (process.argv[1] && process.argv[1].endsWith('scripts/check-holidays.mjs')) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--date');
  const today = at >= 0 ? args[at + 1]
    : new Date().toISOString().slice(0, 10);
  const result = checkHolidays(today);
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 3);
}
