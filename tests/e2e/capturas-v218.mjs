// Capturas v218 (V3+S1): barra en oscuro y claro a 402px, raíz 23px
// (texto grande de Adri), es-ES + Europe/Madrid. Mide la geometría de
// la barra y el círculo de Añadir. Uso: node capturas-v218.mjs <salida>
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer, seedState } from './helpers.mjs';

const out = process.argv[2] || '/tmp/aine-v218-capturas';
await mkdir(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.AINE_E2E_EXECUTABLE || undefined,
  args: ['--no-sandbox'] });

for (const theme of ['dark', 'light']) {
  const seed = seedState();
  seed.settings = { ...(seed.settings || {}), theme };
  const ctx = await browser.newContext({
    viewport: { width: 402, height: 844 }, isMobile: true, hasTouch: true,
    locale: 'es-ES', timezoneId: 'Europe/Madrid', serviceWorkers: 'block',
    colorScheme: theme === 'light' ? 'light' : 'dark' });
  await ctx.addInitScript(({ st, th }) => {
    localStorage.setItem('aine-data-v1', JSON.stringify(st));
    localStorage.setItem('aine-theme', th);
    localStorage.setItem('aine-prefs-v1', JSON.stringify({ theme: th }));
    localStorage.removeItem('aine-supabase-session-v1');
  }, { st: seed, th: theme });
  const page = await ctx.newPage();
  await page.goto(baseURL);
  await page.waitForFunction(() =>
    document.querySelector('#app')?.innerText.trim().length > 0);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '23px';
  });
  await page.waitForTimeout(400);
  const geo = await page.evaluate(() => {
    const bar = document.querySelector('#tabbar').getBoundingClientRect();
    const add = document.querySelector('#tab-anadir .ico').getBoundingClientRect();
    const active = getComputedStyle(document.querySelector('#tab-hoy')).color;
    const pill = getComputedStyle(document.querySelector('#tabbar .pill-bg')).backgroundColor;
    const addBg = getComputedStyle(document.querySelector('#tab-anadir .ico')).backgroundColor;
    return { barH: bar.height, barBottomGap: innerHeight - bar.bottom,
      addW: add.width, addH: add.height, active, pill, addBg,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  console.log(theme, JSON.stringify(geo));
  await page.screenshot({ path: `${out}/barra-${theme}.png`,
    clip: { x: 0, y: 844 - 160, width: 402, height: 160 } });
  await page.screenshot({ path: `${out}/hoy-${theme}.png` });
  await ctx.close();
}
await browser.close();
close();
