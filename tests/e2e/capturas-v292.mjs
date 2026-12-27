// v292 · push/pop/hoja a mitad de animación (402, raíz 23): la vista
// anterior real debe verse debajo (sin vacío negro), y medición
// tap->primer frame + frames perdidos en Chromium (no es iPhone).
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';
const out = '/home/hatch/workspace/aine-v292-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
const { page } = await newPage(browser, baseURL, { seed: seedState(), width: 402, height: 874 });
await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
await page.evaluate(() => document.querySelector('#tab-ajustes')?.click());
await page.waitForTimeout(600);
// Instrumenta frames y marca el nodo raíz para comprobar identidad.
await page.evaluate(() => {
  window.__frames = []; window.__mark = document.querySelector('#app .page');
  const loop = t => { window.__frames.push(t); if (window.__frames.length < 240) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
const t0 = Date.now();
await page.evaluate(() => document.querySelector('[data-action="push-view"][data-v="turnos"]')?.click());
await page.waitForTimeout(120);
const mid = await page.evaluate(() => {
  const under = document.querySelector('.push-out .page');
  return { underText: under?.textContent.includes('Ajustes') || false,
    sameNode: under === window.__mark,
    underVisible: !!under && under.getBoundingClientRect().width > 300 };
});
await page.screenshot({ path: `${out}/push-mitad-402-r23.png` });
await page.waitForTimeout(500);
const frames = await page.evaluate(() => window.__frames);
const gaps = frames.slice(1).map((t, i) => t - frames[i]).filter(g => g > 34).length;
console.log('push mitad', JSON.stringify(mid), 'frames>34ms durante push:', gaps, 'tap->captura ms:', Date.now() - t0);
await page.screenshot({ path: `${out}/push-fin-402-r23.png` });
// Pop con botón, captura a mitad: la subvista sale y Ajustes debajo.
await page.evaluate(() => document.querySelector('[data-action="pop-view"]')?.click());
await page.waitForTimeout(120);
await page.screenshot({ path: `${out}/pop-mitad-402-r23.png` });
await page.waitForTimeout(500);
// Hoja Añadir a mitad de entrada.
await page.evaluate(() => document.querySelector('#tab-anadir')?.click());
await page.waitForTimeout(140);
await page.screenshot({ path: `${out}/hoja-mitad-402-r23.png` });
const sheet = await page.evaluate(() => {
  const el = document.querySelector('.sheet');
  return { open: !!el, transform: el ? getComputedStyle(el).transform : null };
});
console.log('hoja mitad', JSON.stringify(sheet));
await browser.close(); close();
if (!mid.underText || !mid.sameNode) process.exit(1);
