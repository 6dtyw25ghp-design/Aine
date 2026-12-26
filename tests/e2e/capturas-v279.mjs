// v279 · capturas Hoy: etiqueta «Día X de Y» sobre la barra de Este mes.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage } from './helpers.mjs';
const out = '/home/hatch/workspace/aine-v279-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
for (const width of [320, 402]) for (const root of [23, 28]) {
  const { page } = await newPage(browser, baseURL, { width, height: 874 });
  await page.evaluate(r => { document.documentElement.style.fontSize = r + 'px'; }, root);
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => {
    const label = document.querySelector('.home-month-progress-label');
    const card = document.querySelector('.home-month');
    label.scrollIntoView({ block: 'center' });
    const lr = label.getBoundingClientRect(), cr = card.getBoundingClientRect();
    return { text: label.textContent, labelW: Math.round(lr.width),
      inside: lr.left >= cr.left && lr.right <= cr.right,
      overflowX: document.documentElement.scrollWidth > innerWidth };
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/hoy-${width}-root${root}.png` });
  console.log(width, root, JSON.stringify(m));
  await page.context().close();
}
await browser.close(); close();
