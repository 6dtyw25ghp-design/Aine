// v284 · capturas Hoy (fecha sin sombra encima) y Resumen mensual
// 320/402, raíz 23/28, claro/oscuro, con geometría comprobada.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';
const out = '/home/hatch/workspace/aine-v284-capturas';
mkdirSync(out, { recursive: true });
// Antes: capturas v282 de Hoy (mismos tamaños/temas).
for (const theme of ['dark', 'light']) for (const width of [320, 402]) for (const root of [23, 28]) {
  const src = `/home/hatch/workspace/aine-v282-capturas/hoy-${width}-r${root}-${theme}.png`;
  if (existsSync(src)) copyFileSync(src, `${out}/hoy-antes-${width}-r${root}-${theme}.png`);
}
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
let bad = 0;
for (const theme of ['dark', 'light']) for (const width of [320, 402]) for (const root of [23, 28]) {
  const seed = seedState();
  seed.settings = { ...(seed.settings || {}), theme };
  const y = new Date().getFullYear();
  seed.bote.push(
    { id: 'cap1', date: `${y}-01-05`, amountCents: 6120, status: 'cobrado', method: 'efectivo' },
    { id: 'cap2', date: `${y}-01-06`, amountCents: 4830, status: 'cobrado', method: 'efectivo' },
    { id: 'cap3', date: `${y}-06-12`, amountCents: 12700, status: 'cobrado', method: 'efectivo' },
    { id: 'cap4', date: `${y}-06-13`, amountCents: 5540, status: 'cobrado', method: 'efectivo' });
  seed.shifts.push(
    { id: 'cap-t1', date: `${y}-01-05`, type: 'trabajado', start: '09:00', end: '17:00', note: '' },
    { id: 'cap-t2', date: `${y}-06-12`, type: 'trabajado', start: '09:00', end: '17:00', note: '' });
  const { ctx, page } = await newPage(browser, baseURL, { seed, width, height: 874 });
  const tag = `${width}-r${root}-${theme}`;
  await page.evaluate(r => { document.documentElement.style.fontSize = r + 'px'; }, root);
  await page.waitForTimeout(500);
  const hoy = await page.evaluate(() => {
    const d = document.querySelector('.date-line')?.getBoundingClientRect();
    const cb = document.querySelector('#compact-bar');
    const cs = getComputedStyle(cb);
    return { dateTop: d ? Math.round(d.top) : null,
      compactVisibility: cs.visibility, compactBottom: Math.round(cb.getBoundingClientRect().bottom),
      overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  await page.screenshot({ path: `${out}/hoy-despues-${tag}.png` });
  // Scroll: la compacta aparece; al volver casi arriba se retira.
  await page.evaluate(() => scrollTo(0, 300));
  await page.waitForTimeout(450);
  const scrolled = await page.evaluate(() => document.body.classList.contains('scrolled'));
  await page.evaluate(() => scrollTo(0, 10));
  await page.waitForTimeout(450);
  const backTop = await page.evaluate(() => document.body.classList.contains('scrolled'));
  // Resumen mensual en Calendario → Resumen del año.
  await page.evaluate(() => document.querySelector('#tab-calendario')?.click());
  await page.waitForTimeout(600);
  await page.evaluate(r => { document.documentElement.style.fontSize = r + 'px'; }, root);
  await page.evaluate(() => {
    const d = document.querySelector('#cal-year-details');
    if (d) d.open = true;
    document.querySelector('.year-months')?.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(500);
  const monthly = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.year-month-row')];
    const amounts = [...document.querySelectorAll('.year-month-amount')];
    return { rows: rows.length,
      amountClipped: amounts.some(a => a.scrollWidth > a.clientWidth + 1),
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      order: (() => { const t = document.body.innerText;
        return t.indexOf('El bote por meses') < t.indexOf('Resumen mensual')
          && t.indexOf('Resumen mensual') < t.indexOf('El año en cifras'); })() };
  });
  await page.screenshot({ path: `${out}/resumen-mensual-${tag}.png` });
  const ok = hoy.dateTop >= 22 && hoy.compactBottom <= 0 && !hoy.overflowX
    && scrolled && !backTop && monthly.rows === 12 && !monthly.amountClipped
    && !monthly.overflowX && monthly.order;
  if (!ok) bad++;
  console.log(tag, JSON.stringify({ hoy, scrolled, backTop, monthly }), ok ? 'OK' : 'MAL');
  await ctx.close();
}
await browser.close(); close();
process.exit(bad ? 1 : 0);
