// v289 · punto medio del fundido título↔compacto (vídeo de Adri):
// opacidades a scroll 0/24/42/60/120 en Hoy y Finanzas, raíz 23,
// y cambio de pestaña con scroll sin resto de la compacta anterior.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';
const out = '/home/hatch/workspace/aine-v289-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
let bad = 0;
const { page } = await newPage(browser, baseURL, { seed: seedState(), width: 402, height: 874 });
await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
for (const tab of ['finanzas', 'hoy']) {
  await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
  await page.waitForTimeout(500);
  for (const y of [0, 24, 42, 60, 120]) {
    await page.evaluate(yy => { document.documentElement.style.fontSize = '23px'; scrollTo(0, yy); }, y);
    await page.waitForTimeout(250);
    const m = await page.evaluate(() => ({
      y: Math.round(scrollY),
      compact: Number(getComputedStyle(document.querySelector('#compact-bar')).opacity),
      large: Number(getComputedStyle(document.querySelector('header.top')).opacity),
      barBg: getComputedStyle(document.querySelector('#compact-bar')).backgroundColor,
      bandBg: getComputedStyle(document.querySelector('#top-edge')).backgroundColor,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    }));
    const ok = !(m.compact > 0.6 && m.large > 0.6) && !m.overflowX &&
      (y < 72 || (m.compact === 1 && m.large === 0)) &&
      (y > 0 || (m.compact === 0 && m.large === 1));
    console.log(tab, JSON.stringify(m), ok ? 'OK' : 'MAL');
    if (!ok) bad++;
    await page.screenshot({ path: `${out}/${tab}-scroll${y}-402-r23.png`,
      clip: { x: 0, y: 0, width: 402, height: 260 } });
  }
}
// Cambio de pestaña con scroll: Finanzas abajo → Hoy (arriba guardado)
// no debe dejar la compacta de Finanzas sobre el título de Hoy.
await page.evaluate(() => scrollTo(0, 0)); // Hoy queda arriba guardado
await page.waitForTimeout(200);
await page.evaluate(() => document.querySelector('#tab-finanzas')?.click());
await page.waitForTimeout(400);
await page.evaluate(() => scrollTo(0, 500));
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('#tab-hoy')?.click());
await page.waitForTimeout(120);
const sw = await page.evaluate(() => ({
  y: Math.round(scrollY),
  compact: Number(getComputedStyle(document.querySelector('#compact-bar')).opacity),
  large: Number(getComputedStyle(document.querySelector('header.top')).opacity),
  title: document.querySelector('#compact-bar .cb-title')?.textContent.trim(),
}));
console.log('cambio-con-scroll', JSON.stringify(sw));
if (!(sw.compact < 0.05 && sw.large > 0.95)) bad++;
await page.screenshot({ path: `${out}/cambio-con-scroll-402-r23.png`,
  clip: { x: 0, y: 0, width: 402, height: 260 } });
await browser.close();
await close();
console.log(bad ? `MAL: ${bad}` : 'TODO OK');
process.exit(bad ? 1 : 0);
