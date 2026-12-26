// v280 · capturas Hoy/Añadir/Ajustes 402 raíz 23 oscuro/claro:
// horizonte «hasta el X» en Puedes gastar y Turno fuera de Dinero.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';
const out = '/home/hatch/workspace/aine-v280-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
let bad = 0;
for (const theme of ['dark', 'light']) {
  const seed = seedState();
  seed.settings = { ...(seed.settings || {}), theme };
  const { ctx, page } = await newPage(browser, baseURL, { seed, width: 402, height: 874 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  await page.waitForTimeout(600);
  const hoy = await page.evaluate(() => ({
    horizon: document.querySelector('.home-spend-horizon')?.textContent || '',
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
  }));
  await page.screenshot({ path: `${out}/hoy-402-${theme}.png` });
  await page.evaluate(() => document.querySelector('#tab-anadir')?.click());
  await page.waitForTimeout(700);
  const add = await page.evaluate(() => {
    const sheet = document.querySelector('.sheet, dialog, [role="dialog"]');
    const text = (sheet ? sheet.innerText : document.body.innerText).toLowerCase();
    const dinero = text.indexOf('dinero'), trabajo = text.indexOf('trabajo');
    const turno = text.indexOf('turno'), gasto = text.indexOf('gasto');
    return { turnoEnTrabajo: turno > trabajo && trabajo > dinero,
      gastoEnDinero: gasto > dinero && gasto < trabajo,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  await page.screenshot({ path: `${out}/anadir-402-${theme}.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('#tab-ajustes')?.click());
  await page.waitForTimeout(700);
  const aj = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > innerWidth + 1 }));
  await page.screenshot({ path: `${out}/ajustes-402-${theme}.png` });
  const ok = hoy.horizon.startsWith('hasta el ') && !hoy.overflowX &&
    add.turnoEnTrabajo && add.gastoEnDinero && !add.overflowX && !aj.overflowX;
  if (!ok) bad++;
  console.log(theme, JSON.stringify({ hoy, add, aj }), ok ? 'OK' : 'MAL');
  await ctx.close();
}
await browser.close(); close();
process.exit(bad ? 1 : 0);
