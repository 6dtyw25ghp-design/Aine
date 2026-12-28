// Comprueba que exista tabla oficial de festivos del año siguiente
// (v203 B4). Desde octubre, si falta, el workflow mensual abre un
// issue; la heurística «estimado» no se toca. Testeable en Node:
//   node scripts/check-holidays.mjs [--date YYYY-MM-DD]
// Salida: JSON {ok, year, title, body}; código 0 si está, 3 si falta.
import { HOLIDAYS_OFFICIAL } from '../holidays.js';

const HOLIDAYS_USAGE = 'Uso: node scripts/check-holidays.mjs [--date YYYY-MM-DD]';
export function parseCheckHolidaysArgs(args) {
  if (!args.length) return {};
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h'))
    return { help: true };
  if (args.length === 2 && args[0] === '--date' && args[1])
    return { date: args[1] };
  throw new Error(`${HOLIDAYS_USAGE} (argumento no válido: ${args.join(' ')})`);
}
const isRealDate = (y, m, d) => {
  if (m < 1 || m > 12 || d < 1) return false;
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
};
export function checkHolidays(dateText, official = HOLIDAYS_OFFICIAL) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText || ''));
  if (!m || !isRealDate(Number(m[1]), Number(m[2]), Number(m[3])))
    return { ok: false, year: null, title: 'Fecha no válida',
    body: `check-holidays: fecha «${dateText}» no válida (YYYY-MM-DD real).` };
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
  let parsed;
  try { parsed = parseCheckHolidaysArgs(process.argv.slice(2)); }
  catch (e) { console.error(e.message); process.exit(2); }
  if (parsed.help) { console.log(HOLIDAYS_USAGE); process.exit(0); }
  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const result = checkHolidays(parsed.date || localToday);
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 3);
}
