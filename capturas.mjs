// Capturas de referencia (fuera del zip de la app): 4 pestañas a
// 320/375/390/430 en oscuro y claro, Hoy y Calendario en «Relleno» a 320 y 390,
// hojas principales a 390 y zoom 200 %.
// Uso: node capturas.mjs <carpeta-salida>
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';

const out = process.argv[2] || '/tmp/aine-capturas';
await mkdir(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.AINE_E2E_EXECUTABLE || undefined,
  args: ['--no-sandbox'] });
const tabs = ['hoy', 'calendario', 'finanzas', 'ajustes'];
const goTab = async (page, tab) => {
  for (let i = 0; i < 4; i++) {
    const c = page.locator('[data-sheet-close]').first();
    if (!(await c.count())) break;
    await c.click().catch(() => {}); await page.waitForTimeout(350);
  }
  await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
  await page.waitForTimeout(300);
};
let n = 0;
for (const theme of ['dark', 'light']) {
  for (const width of [320, 375, 390, 430]) {
    const seed = seedState();
    seed.settings = { ...(seed.settings || {}), theme };
    const { ctx, page } = await newPage(browser, baseURL, { seed, width });
    for (const tab of tabs) {
      await goTab(page, tab);
      await page.screenshot({ path: `${out}/${tab}-${width}-${theme}.png` });
      n++;
    }
    if (width === 320 || width === 390) {
      // v100: el otro aspecto del calendario («Relleno»), activado desde el selector real de
      // Ajustes, para compararlo con «Puntos» en las capturas de arriba; luego se devuelve.
      await goTab(page, 'ajustes');
      await page.click('[data-action="cal-style"][data-v="relleno"]'); await page.waitForTimeout(300);
      for (const tab of ['hoy', 'calendario']) {
        await goTab(page, tab);
        await page.screenshot({ path: `${out}/${tab}-${width}-${theme}-relleno.png` }); n++;
      }
      await goTab(page, 'ajustes');
      await page.click('[data-action="cal-style"][data-v="puntos"]'); await page.waitForTimeout(300);
    }
    if (width === 390) {
      // Hojas principales: menú +, bote, día de calendario, gasto.
      await goTab(page, 'hoy');
      await page.click('#tab-anadir'); await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/hoja-anadir-390-${theme}.png` }); n++;
      const bote = page.locator('#sheet-root button', { hasText: 'Bote de hoy' }).first();
      if (await bote.count()) {
        await bote.click(); await page.waitForTimeout(400);
        await page.screenshot({ path: `${out}/hoja-bote-390-${theme}.png` }); n++;
        await page.click('[data-sheet-close]').catch(()=>{}); await page.waitForTimeout(400);
      }
      await goTab(page, 'calendario');
      const day = page.locator('.cal-cell, [data-action="day"]').first();
      if (await day.count()) {
        await day.click(); await page.waitForTimeout(400);
        await page.screenshot({ path: `${out}/hoja-dia-390-${theme}.png` }); n++;
        await page.click('[data-sheet-close]').catch(()=>{}); await page.waitForTimeout(400);
      }
      // Zoom 200 %: escala de página vía CDP.
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
      for (const tab of tabs) {
        await goTab(page, tab);
        await page.screenshot({ path: `${out}/${tab}-390-${theme}-zoom200.png` }); n++;
      }
    }
    await ctx.close();
  }
}
await browser.close(); close();
console.log(`${n} capturas en ${out}`);
