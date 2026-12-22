// Capturas v249 (P1 6-12): Hoy «Puedes gastar» + vencidos, Finanzas
// mes en curso y mes pasado sin cifras de hoy, búsqueda de categoría
// → Finanzas categorías y revisión CSV con «Este es tu pago X».
// Raíz 23px, 320/390/430 oscuro. Datos de ejemplo relativos a hoy.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { startServer, seedState, M } from './helpers.mjs';
const out = process.argv[2] || '/home/hatch/workspace/aine-v249-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const today = M.todayStr();
const seed = seedState();
// Alquiler vencido este mes + ingreso vencido (P1-10) y movimiento del
// mes pasado (P1-9). El CSV de la captura casa con el alquiler (P1-11).
seed.recurring.push({ id: 'cap-alq', name: 'Alquiler', kind: 'gasto', amountCents: 60000,
  day: 1, accountId: 'banco', category: 'Casa', everyMonths: 1,
  createdAt: M.addDays(today, -40), paidPeriods: {} });
seed.scheduled.push({ id: 'cap-ing', name: 'Reembolso', date: M.addDays(today, -2),
  amountCents: 5000, kind: 'ingreso', accountId: 'banco', category: 'Otros ingresos',
  paidMovementId: null });
seed.movements.push({ id: 'cap-past', date: `${M.prevPeriod(today.slice(0, 7))}-15`,
  kind: 'gasto', category: 'Comida', accountId: 'banco', amountCents: 4230,
  note: 'Mercado mes pasado', link: null });
const csvDate = `02/${today.slice(5, 7)}/${today.slice(0, 4)}`; // día después del vencimiento
let bad = 0;
for (const width of [320, 390, 430]) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true,
    hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid',
    serviceWorkers: 'block', colorScheme: 'dark' });
  await ctx.addInitScript(st => {
    localStorage.setItem('aine-data-v1', JSON.stringify(st));
    localStorage.setItem('aine-theme', 'dark');
    localStorage.removeItem('aine-supabase-session-v1');
  }, seed);
  const page = await ctx.newPage();
  const check = (name, ok) => { if (!ok) { bad++; console.log(width, 'MAL', name); } };
  await page.goto(baseURL);
  await page.waitForFunction(() => document.querySelector('#app')?.innerText.includes('Mi dinero'));
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  await page.waitForTimeout(400);
  const hoy = await page.evaluate(() => document.querySelector('#app').innerText);
  check('hoy Puedes gastar', hoy.includes('Puedes gastar') && !hoy.includes('Puedo gastar'));
  await page.screenshot({ path: `${out}/hoy-${width}.png` });
  // Finanzas mes en curso: banner sí.
  await page.click('#tab-finanzas'); await page.waitForTimeout(600);
  check('finanzas banner', await page.evaluate(() =>
    !!document.querySelector('.spend-banner')));
  await page.screenshot({ path: `${out}/finanzas-actual-${width}.png` });
  // Mes pasado: sin banner/cuentas/vencidos de hoy, con lo del mes.
  await page.click('[data-action="fin-month"][data-d="-1"]'); await page.waitForTimeout(600);
  const past = await page.evaluate(() => ({
    banner: !!document.querySelector('.spend-banner'),
    accounts: document.querySelectorAll('.account-row').length,
    overdue: !!document.querySelector('.overdue-fold'),
    text: document.querySelector('#app').innerText }));
  check('mes pasado sin hoy', !past.banner && past.accounts === 0 && !past.overdue
    && past.text.includes('Mercado mes pasado'));
  await page.screenshot({ path: `${out}/finanzas-pasado-${width}.png` });
  await page.click('[data-action="fin-month"][data-d="1"]'); await page.waitForTimeout(400);
  // Búsqueda de categoría → Finanzas categorías tipo ingreso (P1-6).
  await page.locator('[data-action="search"]:visible').first().click(); await page.waitForTimeout(500);
  await page.fill('#q', 'nomina'); await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/buscar-categoria-${width}.png` });
  await page.click('#q-results [data-go="categoria"]'); await page.waitForTimeout(800);
  const landed = await page.evaluate(() => ({
    tab: document.querySelector('#tab-finanzas')?.classList.contains('active'),
    cat: !!document.querySelector('#fin-categorias'),
    ingreso: document.querySelector('[data-action="fin-cat-kind"][data-v="ingreso"]')
      ?.classList.contains('active'),
    y: document.querySelector('#fin-categorias')?.getBoundingClientRect().top }));
  check('buscar aterriza', landed.tab && landed.cat && landed.ingreso
    && landed.y < 844);
  await page.screenshot({ path: `${out}/categorias-${width}.png` });
  // Revisión CSV con sugerencia de enlace (P1-11).
  await page.click('#tab-ajustes'); await page.waitForTimeout(500);
  await page.click('[data-action="push-view"][data-v="datos"]'); await page.waitForTimeout(500);
  await page.setInputFiles('#import-csv-file', {
    name: 'banco.csv', mimeType: 'text/csv',
    buffer: Buffer.from(`Fecha;Concepto;Importe\n${csvDate};ALQUILER PISO;-600,00\n`) });
  await page.waitForTimeout(900);
  const csv = await page.evaluate(() => ({
    pay: document.querySelector('[data-csv-pay]')?.value || '',
    text: document.body.innerText }));
  check('csv sugiere pago', csv.pay.startsWith('recurring:cap-alq:')
    && csv.text.includes('Este es tu pago Alquiler'));
  await page.screenshot({ path: `${out}/csv-enlace-${width}.png` });
  console.log(width, JSON.stringify({ landed, csvPay: csv.pay }));
  await ctx.close();
}
await browser.close(); await close();
console.log('fuera:', bad); process.exit(bad ? 1 : 0);
