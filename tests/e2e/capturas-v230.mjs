// Capturas v230: horario del previsto y libre previsto en Calendario
// (Mes) con raíz 23px (texto grande de Adri), 320/390/402/430.
// Mide que ninguna meta de celda se recorte (scroll <= client).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { startServer, seedState, M } from './helpers.mjs';

const out = process.argv[2] || '/home/hatch/workspace/aine-v230-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const seed = seedState();
const today = M.todayStr();
const d = n => M.addDays(today, n);
seed.shifts = seed.shifts.filter(s => s.date <= today);
seed.shifts.push(
  { id: 'v230-a', date: d(1), type: 'previsto', start: '09:00', end: '17:00', note: '', auto: false },
  { id: 'v230-b', date: d(2), type: 'previsto', start: '10:30', end: '18:30', note: '', auto: false },
  { id: 'v230-c', date: d(3), type: 'libre', start: null, end: null, note: '', auto: false },
  { id: 'v230-d', date: d(4), type: 'previsto', shiftMode: 'partido', start: '09:00', end: '13:00', start2: '19:00', end2: '23:00', note: '', auto: false },
  { id: 'v230-e', date: d(5), type: 'previsto', start: '19:00', end: '03:00', note: '', auto: false },
);
let bad = 0;
for (const [width, theme] of [[320, 'dark'], [390, 'dark'], [402, 'dark'], [430, 'dark'], [402, 'light']]) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true,
    hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid',
    serviceWorkers: 'block', colorScheme: theme });
  await ctx.addInitScript(({ st, theme }) => {
    localStorage.setItem('aine-data-v1', JSON.stringify(st));
    localStorage.setItem('aine-theme', theme);
    localStorage.removeItem('aine-supabase-session-v1');
  }, { st: seed, theme });
  const page = await ctx.newPage();
  await page.goto(baseURL);
  await page.waitForFunction(() => document.querySelector('#app')?.innerText.includes('Mi dinero'));
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  await page.click('#tab-calendario');
  await page.waitForTimeout(400);
  const rows = await page.evaluate(() => [...document.querySelectorAll(
    '.cal-panel.current .day.previsto, .cal-panel.current .day.libre-previsto')].map(cell => {
    const meta = cell.querySelector('.meta');
    return { date: cell.dataset.date, cls: cell.className, text: meta?.innerText.replace(/\n/g, ' / '),
      cellW: cell.clientWidth, cellH: cell.clientHeight,
      metaSW: meta?.scrollWidth, metaCW: meta?.clientWidth,
      metaSH: meta?.scrollHeight, metaCH: meta?.clientHeight,
      metaBottom: meta?.getBoundingClientRect().bottom, cellBottom: cell.getBoundingClientRect().bottom,
      font: meta ? getComputedStyle(meta).fontSize : null };
  }));
  console.log(width, theme, JSON.stringify(rows));
  for (const r of rows)
    if (r.metaSW > r.metaCW + 1 || r.metaBottom > r.cellBottom + 1) { bad++; console.log('RECORTE', width, r); }
  await page.screenshot({ path: `${out}/calendario-${width}-${theme}.png` });
  await ctx.close();
}
await browser.close();
await close();
console.log('recortes:', bad);
process.exit(bad ? 1 : 0);
