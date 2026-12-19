// Capturas v199 (script propio con helpers de tests/e2e; capturas.mjs
// se atasca en «Relleno», que ahora vive en la subpantalla Apariencia).
// 4 pestañas a 320/375/390/430 claro/oscuro, subpantallas a 390,
// hojas principales y zoom 200 %.
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';

const out = process.argv[2] || '/tmp/aine-v199-capturas';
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
  await page.waitForTimeout(350);
};
const push = async (page, v) => {
  await page.locator(`[data-action="push-view"][data-v="${v}"]`).click();
  await page.waitForTimeout(500);
};
let n = 0;
const shot = async (page, name) => { await page.screenshot({ path: `${out}/${name}.png` }); n++; };
for (const theme of ['dark', 'light']) {
  for (const width of [320, 375, 390, 430]) {
    const seed = seedState();
    seed.settings = { ...(seed.settings || {}), theme };
    const { ctx, page } = await newPage(browser, baseURL, { seed, width });
    for (const tab of tabs) { await goTab(page, tab); await shot(page, `${tab}-${width}-${theme}`); }
    if (width === 390) {
      await goTab(page, 'calendario'); await push(page, 'resumen-ano');
      await shot(page, `calendario-resumen-390-${theme}`);
      await goTab(page, 'ajustes');
      for (const v of ['dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado']) {
        await goTab(page, 'ajustes'); await push(page, v);
        await shot(page, `ajustes-${v}-390-${theme}`);
      }
      await goTab(page, 'hoy');
      await page.click('#tab-anadir'); await page.waitForTimeout(450);
      await shot(page, `hoja-anadir-390-${theme}`);
      await goTab(page, 'calendario');
      await page.locator('[data-action="month-jump"]').click(); await page.waitForTimeout(450);
      await shot(page, `hoja-ir-a-un-mes-390-${theme}`);
      await goTab(page, 'ajustes'); await push(page, 'apariencia');
      await page.click('[data-action="cal-style"][data-v="relleno"]'); await page.waitForTimeout(350);
      for (const tab of ['hoy', 'calendario']) {
        await goTab(page, tab); await shot(page, `${tab}-390-${theme}-relleno`);
      }
      await goTab(page, 'ajustes'); await push(page, 'apariencia');
      await page.click('[data-action="cal-style"][data-v="puntos"]'); await page.waitForTimeout(350);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
      for (const tab of tabs) { await goTab(page, tab); await shot(page, `${tab}-390-${theme}-zoom200`); }
    }
    await ctx.close();
  }
}
// Barra de Adri (H21): 402 raíz 23, Ajustes tras scroll al final.
{
  const { ctx, page } = await newPage(browser, baseURL, { width: 402 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  await goTab(page, 'ajustes');
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(400);
  await shot(page, 'ajustes-402-dark-raiz23-scroll');
  await ctx.close();
}
await browser.close(); close();
console.log(`${n} capturas en ${out}`);
