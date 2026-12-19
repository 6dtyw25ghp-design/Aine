// Snapshot de estilos computados v197: todos los elementos visibles de
// cada pestaña/hoja en claro/oscuro y con reduced-motion, para comparar
// antes/después de consolidar el CSS sin cambio visual.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';
const out = process.argv[2];
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const snap = page => page.evaluate(() => {
  const rows = [];
  const els = document.querySelectorAll('body, body *');
  els.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const props = {};
    for (const p of cs) props[p] = cs.getPropertyValue(p);
    rows.push({ i, tag: el.tagName, id: el.id || '', cls: String(el.className || ''),
      text: (el.children.length ? '' : (el.textContent || '').trim().slice(0, 40)),
      rect: [r.x, r.y, r.width, r.height].map(v => Math.round(v * 100) / 100), props });
  });
  return rows;
});
const result = {};
for (const theme of ['dark', 'light']) {
  for (const reduced of [false, true]) {
    const seed = seedState();
    seed.settings = { ...(seed.settings || {}), theme };
    const { ctx, page } = await newPage(browser, baseURL, { seed, width: 390 });
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
      await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
      await page.waitForTimeout(400);
      result[`${theme}-${reduced ? 'rm' : 'normal'}-${tab}`] = await snap(page);
    }
    await page.evaluate(() => document.querySelector('#tab-hoy')?.click());
    await page.waitForTimeout(300);
    await page.click('#tab-anadir'); await page.waitForTimeout(500);
    result[`${theme}-${reduced ? 'rm' : 'normal'}-hoja-anadir`] = await snap(page);
    await ctx.close();
  }
}
await browser.close(); close();
await writeFile(out, JSON.stringify(result));
console.log('snapshot', out, Object.keys(result).length, 'escenas');
