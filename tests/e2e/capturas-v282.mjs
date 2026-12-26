// v282 · capturas Hoy/Finanzas/Añadir/búsqueda 320/402, raíz 23/28,
// claro/oscuro: duplicados fuera, € entero y sin desbordamiento X.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';
const out = '/home/hatch/workspace/aine-v282-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
let bad = 0;
for (const theme of ['dark', 'light']) for (const width of [320, 402]) for (const root of [23, 28]) {
  const seed = seedState();
  seed.settings = { ...(seed.settings || {}), theme };
  const { ctx, page } = await newPage(browser, baseURL, { seed, width, height: 874 });
  const tag = `${width}-r${root}-${theme}`;
  await page.evaluate(r => { document.documentElement.style.fontSize = r + 'px'; }, root);
  await page.waitForTimeout(500);
  const hoy = await page.evaluate(() => ({
    overdueSummary: document.querySelectorAll('.overdue-summary').length,
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
  }));
  await page.screenshot({ path: `${out}/hoy-${tag}.png` });
  await page.evaluate(() => document.querySelector('#tab-finanzas')?.click());
  await page.waitForTimeout(600);
  await page.evaluate(r => { document.documentElement.style.fontSize = r + 'px'; }, root);
  const fin = await page.evaluate(() => ({
    conFechaFija: document.body.innerText.includes('Con fecha fija'),
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
  }));
  await page.screenshot({ path: `${out}/finanzas-${tag}.png` });
  await page.evaluate(() => document.querySelector('#tab-anadir')?.click());
  await page.waitForTimeout(600);
  await page.evaluate(r => { document.documentElement.style.fontSize = r + 'px'; }, root);
  const add = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > innerWidth + 1 }));
  await page.screenshot({ path: `${out}/anadir-${tag}.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('[data-action="search"]')?.click());
  await page.waitForTimeout(500);
  await page.evaluate(r => { document.documentElement.style.fontSize = r + 'px'; }, root);
  const input = await page.$('.sheet input, dialog input, [role="dialog"] input');
  if (input) { await input.fill('bote'); await page.waitForTimeout(500); }
  const bus = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > innerWidth + 1 }));
  await page.screenshot({ path: `${out}/busqueda-${tag}.png` });
  const ok = hoy.overdueSummary === 0 && !fin.conFechaFija &&
    !hoy.overflowX && !fin.overflowX && !add.overflowX && !bus.overflowX;
  if (!ok) bad++;
  console.log(tag, JSON.stringify({ hoy, fin, add, bus }), ok ? 'OK' : 'MAL');
  await ctx.close();
}
await browser.close(); close();
process.exit(bad ? 1 : 0);
