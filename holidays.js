// Áine — festivos: tablas oficiales y heurística estimada (datos puros).
// --- Festivos: tablas oficiales por año y heurística estimada ---
// 2026: Decreto 100/2025, de 1 de julio, del Consell (DOGV núm. 10145,
// 7-7-2025, CVE DOGV-C-2025-24690), contrastado fecha a fecha.
// 2027: Decreto 42/2026, de 20 de marzo, del Consell (DOGV núm. 10329,
// 25-3-2026, CVE DOGV-C-2026-8641), contrastado fecha a fecha.
// Solo esos años son oficiales. Para años futuros sin DOGV publicado se
// usa una heurística marcada «estimado» en la UI: candidatos nacionales
// y valencianos, domingo perdido y máximo 12 (si sobra uno cae San Juan;
// si aun así sobra, la Inmaculada si cae en sábado). No se presenta como
// dato oficial: al publicarse el DOGV de un año, se añade su tabla aquí.
// Los 2 locales van aparte en settings.localHolidays, nunca aquí.
export const HOLIDAY_REGIONS = Object.freeze({
  'comunitat-valenciana': 'Comunitat Valenciana',
  nacionales: 'Solo nacionales',
});
export const holidayRegion = settings =>
  Object.hasOwn(HOLIDAY_REGIONS, settings?.region) ? settings.region : 'comunitat-valenciana';
const official = rows => Object.freeze(Object.fromEntries(rows));
export const HOLIDAYS_OFFICIAL = Object.freeze({
  2026: official([
    ['2026-01-01', 'Año Nuevo'], ['2026-01-06', 'Epifanía del Señor'],
    ['2026-03-19', 'San José'], ['2026-04-03', 'Viernes Santo'],
    ['2026-04-06', 'Lunes de Pascua'], ['2026-05-01', 'Fiesta del Trabajo'],
    ['2026-06-24', 'San Juan'], ['2026-08-15', 'Asunción de la Virgen'],
    ['2026-10-09', 'Día de la Comunidad Valenciana'],
    ['2026-10-12', 'Fiesta Nacional Española'],
    ['2026-12-08', 'Inmaculada Concepción'],
    ['2026-12-25', 'Natividad del Señor'],
  ]),
  2027: official([
    ['2027-01-01', 'Año Nuevo'], ['2027-01-06', 'Epifanía del Señor'],
    ['2027-03-19', 'San José'], ['2027-03-26', 'Viernes Santo'],
    ['2027-03-29', 'Lunes de Pascua'], ['2027-05-01', 'Fiesta del Trabajo'],
    ['2027-10-09', 'Día de la Comunidad Valenciana'],
    ['2027-10-12', 'Fiesta Nacional Española'],
    ['2027-11-01', 'Día de Todos los Santos'],
    ['2027-12-06', 'Día de la Constitución'],
    ['2027-12-08', 'Inmaculada Concepción'],
    ['2027-12-25', 'Natividad del Señor'],
  ]),
});
export const isHolidayYearOfficial = (year, settings = null) =>
  holidayRegion(settings) === 'comunitat-valenciana' && Object.hasOwn(HOLIDAYS_OFFICIAL, Number(year));
const easterSunday = year => { // cómputo gregoriano anónimo
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};
function holidaysByRule(year, region = 'comunitat-valenciana') {
  const y = String(year).padStart(4, '0');
  const easter = easterSunday(year);
  const shift = (date, n) => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n);
    const q = x => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${q(d.getMonth() + 1)}-${q(d.getDate())}`; };
  const national = [
    [`${y}-01-01`, 'Año Nuevo'], [`${y}-01-06`, 'Epifanía del Señor'],
    [shift(easter, -2), 'Viernes Santo'], [`${y}-05-01`, 'Fiesta del Trabajo'],
    [`${y}-08-15`, 'Asunción de la Virgen'],
    [`${y}-10-12`, 'Fiesta Nacional Española'],
    [`${y}-11-01`, 'Día de Todos los Santos'],
    [`${y}-12-06`, 'Día de la Constitución'],
    [`${y}-12-08`, 'Inmaculada Concepción'], [`${y}-12-25`, 'Natividad del Señor'],
  ];
  const candidates = (region === 'nacionales' ? national : [
    ...national.slice(0, 2), [`${y}-03-19`, 'San José'], national[2],
    [shift(easter, 1), 'Lunes de Pascua'], national[3],
    [`${y}-06-24`, 'San Juan'], national[4],
    [`${y}-10-09`, 'Día de la Comunidad Valenciana'], ...national.slice(5),
  ]).filter(([date]) => new Date(date + 'T12:00:00').getDay() !== 0);
  let rows = candidates;
  if (region !== 'nacionales' && rows.length > 12)
    rows = rows.filter(([date]) => date !== `${y}-06-24`);
  if (region !== 'nacionales' && rows.length > 12) rows = rows.filter(([date]) =>
    !(date === `${y}-12-08` && new Date(date + 'T12:00:00').getDay() === 6));
  return Object.fromEntries(rows.sort((a, b) => a[0].localeCompare(b[0])));
}
export const HOLIDAY_YEARS_LOADED = Object.freeze([2026, 2027, 2028, 2029, 2030]);
export const HOLIDAYS = Object.freeze(Object.fromEntries(
  HOLIDAY_YEARS_LOADED.map(year => [year,
    HOLIDAYS_OFFICIAL[year] || Object.freeze(holidaysByRule(year))])));
export const HOLIDAYS_2027 = HOLIDAYS[2027];
const baseHolidays = (year, settings) => {
  const region = holidayRegion(settings);
  return region === 'comunitat-valenciana' && HOLIDAYS_OFFICIAL[year]
    ? HOLIDAYS_OFFICIAL[year] : holidaysByRule(year, region);
};
// Festivos de un año con los locales del usuario encima: un local con el
// mismo día renombra, y con nombre vacío suprime el festivo de ese día.
export function holidaysForYear(year, settings = null) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 1 || y > 9999) return {};
  const out = { ...baseHolidays(y, settings) };
  const local = settings?.localHolidays;
  if (local && typeof local === 'object') {
    for (const [date, name] of Object.entries(local)) {
      if (!date.startsWith(`${String(y).padStart(4, '0')}-`)) continue;
      if (typeof name === 'string' && name.trim()) out[date] = name.trim();
      else delete out[date];
    }
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => a[0].localeCompare(b[0])));
}
export function holidayName(date, settings = null) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date||'')) return null;
  const local = settings?.localHolidays;
  if (local && typeof local === 'object' && Object.hasOwn(local, date)) {
    const name = local[date];
    return typeof name === 'string' && name.trim() ? name.trim() : null;
  }
  return baseHolidays(Number(date.slice(0, 4)), settings)[date] || null;
}
export const holidayTableWarning = today => {
  const m = /^(\d{4})-(\d{2})-/.exec(today || '');
  if (!m || Number(m[2]) < 12) return null;
  const next = Number(m[1]) + 1;
  return Object.hasOwn(HOLIDAYS_OFFICIAL, next) ? null
    : `Falta la tabla oficial de festivos de ${next}; se usa la estimación.`;
};
