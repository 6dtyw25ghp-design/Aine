// Capturas v250 (P2 13-24): un solo guardar + rápidos, teclado propio
// en pago fijo, Finanzas sin mes duplicado, leyenda presente, media
// desde 2 días, Gestos en Apariencia, diagnóstico plegado y copiar
// semana en Semana. Raíz 23px, 320/390/430 oscuro + claro 390 (barra).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { startServer, seedState, M } from './helpers.mjs';
const out = process.argv[2] || '/home/hatch/workspace/aine-v250-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const today = M.todayStr();
const period = today.slice(0, 7);
const seed = seedState();
seed.bote = seed.bote.filter(b => !b.date.startsWith(period));
seed.bote.push({ id: 'cap-b1', date: today, amountCents: 5860,
  status: 'cobrado', method: 'efectivo', cashCents: null, note: '',
  movementId: null, movementIds: [] });
seed.shifts = seed.shifts.filter(s => !s.date.startsWith(period));
seed.shifts.push(
  { id: 'cap-s1', date: M.addDays(today, -1), type: 'trabajado', start: '09:00', end: '17:00' },
  { id: 'cap-s2', date: today, type: 'libre' });
let bad = 0;
for (const width of [320, 390, 430]) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 },
    isMobile: true, hasTouch: true, locale: 'es-ES',
    timezoneId: 'Europe/Madrid', serviceWorkers: 'block', colorScheme: 'dark' });
  await ctx.addInitScript(st => {
    localStorage.setItem('aine-data-v1', JSON.stringify(st));
    localStorage.setItem('aine-theme', 'dark');
    localStorage.removeItem('aine-supabase-session-v1');
  }, seed);
  const page = await ctx.newPage();
  const check = (name, ok) => { if (!ok) { bad++; console.log(width, 'MAL', name); } };
  await page.goto(baseURL);
  await page.waitForFunction(() =>
    document.querySelector('#app')?.innerText.includes('Mi dinero'));
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  await page.waitForTimeout(400);
  const hoy = await page.evaluate(() => document.querySelector('#app').innerText);
  check('media no con 1 día', !/media 58,60/.test(hoy));
  await page.screenshot({ path: `${out}/hoy-${width}.png` });
  // Gasto: un solo guardar alcanzable + rápidos.
  await page.click('#tab-anadir'); await page.waitForTimeout(500);
  await page.locator('.sheet button', { hasText: 'Gasto' }).first().click();
  await page.waitForTimeout(600);
  const gasto = await page.evaluate(() => {
    const saves = [...document.querySelectorAll('.sheet button')]
      .filter(b => /Guardar/.test(b.textContent));
    const r = document.querySelector('#m-save')?.getBoundingClientRect();
    return { saves: saves.length, quick: document.querySelectorAll('#m-quick [data-quick]').length,
      saveVisible: !!r && r.bottom <= innerHeight && r.top >= 0,
      topSave: !!document.querySelector('[data-sheet-save]') };
  });
  check('gasto un guardar visible + rápidos',
    gasto.saves === 1 && gasto.saveVisible && gasto.quick > 0 && !gasto.topSave);
  await page.screenshot({ path: `${out}/gasto-${width}.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // Finanzas: mes una vez + leyenda gráfico clara.
  await page.click('#tab-finanzas'); await page.waitForTimeout(600);
  const fin = await page.evaluate(() => ({
    text: document.querySelector('#app').innerText,
    legend: document.querySelector('.fin-chart-legend')?.innerText || '' }));
  check('finanzas leyenda', fin.legend.includes('Gastos') && !fin.legend.includes('punta'));
  await page.screenshot({ path: `${out}/finanzas-${width}.png` });
  // Pago fijo con teclado propio.
  await page.locator('[data-action="add-recurring"]').last().click();
  await page.waitForTimeout(600);
  check('pago fijo teclado propio', await page.evaluate(() =>
    !!document.querySelector('#r-keypad') && !document.querySelector('#r-amount')));
  await page.screenshot({ path: `${out}/pago-fijo-${width}.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // Calendario mes: leyenda presente; Semana: copiar la visible.
  await page.click('#tab-calendario'); await page.waitForTimeout(600);
  const legend = await page.evaluate(() =>
    document.querySelector('.legend')?.innerText || '');
  check('leyenda presente', legend.includes('Trabajado') && !legend.includes('Vacaciones'));
  await page.screenshot({ path: `${out}/calendario-${width}.png` });
  await page.click('[data-action="cal-view"][data-v="semana"]');
  await page.waitForTimeout(600);
  check('copiar en semana', await page.evaluate(() =>
    !!document.querySelector('[data-action="copy-week"]')));
  await page.screenshot({ path: `${out}/semana-${width}.png` });
  // Ajustes: Gestos en Apariencia, jerga plegada en Avanzado.
  await page.click('#tab-ajustes'); await page.waitForTimeout(500);
  await page.click('[data-action="push-view"][data-v="apariencia"]');
  await page.waitForTimeout(500);
  check('gestos en apariencia', await page.evaluate(() =>
    document.querySelector('#app').innerText.includes('Gestos avanzados')));
  await page.screenshot({ path: `${out}/apariencia-${width}.png` });
  await page.click('[data-action="pop-view"]'); await page.waitForTimeout(500);
  await page.click('[data-action="push-view"][data-v="avanzado"]');
  await page.waitForTimeout(500);
  check('diagnóstico plegado', await page.evaluate(() => {
    const d = [...document.querySelectorAll('details')]
      .find(x => x.textContent.includes('Modo diagnóstico'));
    return !!d && !d.open && d.textContent.includes('Tombstones');
  }));
  await page.screenshot({ path: `${out}/avanzado-${width}.png` });
  console.log(width, JSON.stringify({ gasto, legend: legend.replace(/\n/g, ' ') }));
  await ctx.close();
}
// 375x667: guardar alcanzable sin scroll en Gasto.
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 },
    isMobile: true, hasTouch: true, locale: 'es-ES',
    timezoneId: 'Europe/Madrid', serviceWorkers: 'block', colorScheme: 'dark' });
  await ctx.addInitScript(st => {
    localStorage.setItem('aine-data-v1', JSON.stringify(st));
    localStorage.setItem('aine-theme', 'dark');
  }, seed);
  const page = await ctx.newPage();
  await page.goto(baseURL);
  await page.waitForFunction(() =>
    document.querySelector('#app')?.innerText.includes('Mi dinero'));
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  await page.click('#tab-anadir'); await page.waitForTimeout(500);
  await page.locator('.sheet button', { hasText: 'Gasto' }).first().click();
  await page.waitForTimeout(600);
  const g = await page.evaluate(() => {
    const r = document.querySelector('#m-save')?.getBoundingClientRect();
    const k = document.querySelector('#m-keypad')?.getBoundingClientRect();
    return { saveBottom: r?.bottom, keypadBottom: k?.bottom, h: innerHeight };
  });
  if (!(g.saveBottom <= g.h && g.keypadBottom <= g.h)) {
    bad++; console.log('375x667 MAL', JSON.stringify(g));
  } else console.log('375x667', JSON.stringify(g));
  await page.screenshot({ path: `${out}/gasto-375x667.png` });
  await ctx.close();
}
// Claro 390: degradado bajo la barra (P2-16).
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, locale: 'es-ES',
    timezoneId: 'Europe/Madrid', serviceWorkers: 'block', colorScheme: 'light' });
  await ctx.addInitScript(st => {
    localStorage.setItem('aine-data-v1', JSON.stringify(st));
    localStorage.setItem('aine-theme', 'light');
  }, seed);
  const page = await ctx.newPage();
  await page.goto(baseURL);
  await page.waitForFunction(() =>
    document.querySelector('#app')?.innerText.includes('Mi dinero'));
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/hoy-claro-390.png` });
  await ctx.close();
}
await browser.close(); await close();
console.log('fuera:', bad); process.exit(bad ? 1 : 0);
