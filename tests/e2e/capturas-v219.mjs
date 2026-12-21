// Capturas v219 (fases visuales A1-A3, A5, B, C): pestañas a
// 320/375/390/430 en oscuro y claro (844 de alto, como
// capturas-auditoria) y hojas Gasto/Ingreso/Transferencia a
// 375×667 y 390×844 en ambos temas, más 375×667 con raíz 23
// (texto grande de Adri). Uso: node capturas-v219.mjs <salida>
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer, seedState } from './helpers.mjs';

const out = process.argv[2] || '/tmp/aine-v219-capturas';
await mkdir(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.AINE_E2E_EXECUTABLE || undefined,
  args: ['--no-sandbox'] });

async function pageAt(width, height, theme, root = null) {
  const seed = seedState();
  seed.settings = { ...(seed.settings || {}), theme };
  const ctx = await browser.newContext({
    viewport: { width, height }, isMobile: true, hasTouch: true,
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
  if (root) await page.evaluate(r => {
    document.documentElement.style.fontSize = r + 'px';
  }, root);
  await page.waitForTimeout(350);
  return { ctx, page };
}

let n = 0;
for (const theme of ['dark', 'light'])
  for (const width of [195, 260, 320, 375, 390, 430]) {
    const { ctx, page } = await pageAt(width, 844, theme);
    for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
      await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/${tab}-${width}-${theme}.png` });
      n++;
    }
    await ctx.close();
  }

for (const theme of ['dark', 'light'])
  for (const [width, height] of [[375, 667], [390, 844], [195, 700]])
    for (const menu of ['gasto', 'ingreso', 'transfer']) {
      const { ctx, page } = await pageAt(width, height, theme);
      await page.evaluate(() => document.querySelector('#tab-anadir')?.click());
      await page.waitForTimeout(400);
      await page.locator(`#sheet-root [data-menu="${menu}"]`).click();
      await page.waitForTimeout(550);
      const name = menu === 'transfer' ? 'transferencia' : menu;
      await page.screenshot({
        path: `${out}/hoja-${name}-${width}x${height}-${theme}.png` });
      n++;
      await ctx.close();
    }

for (const menu of ['gasto', 'ingreso', 'transfer']) {
  const { ctx, page } = await pageAt(375, 667, 'dark', 23);
  await page.evaluate(() => document.querySelector('#tab-anadir')?.click());
  await page.waitForTimeout(400);
  await page.locator(`#sheet-root [data-menu="${menu}"]`).click();
  await page.waitForTimeout(550);
  const name = menu === 'transfer' ? 'transferencia' : menu;
  await page.screenshot({ path: `${out}/hoja-${name}-375x667-dark-r23.png` });
  n++;
  await ctx.close();
}

// Franja de trabajo de Hoy (compacta, una acción) y menú Añadir
// (título de hoja centrado).
{
  const { ctx, page } = await pageAt(375, 844, 'dark');
  await page.evaluate(() =>
    document.querySelector('.work-strip')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/hoy-franja-375-dark.png` }); n++;
  await page.evaluate(() => scrollTo(0, 0));
  await page.evaluate(() => document.querySelector('#tab-anadir')?.click());
  await page.waitForTimeout(550);
  await page.screenshot({ path: `${out}/hoja-anadir-375-dark.png` }); n++;
  await ctx.close();
}

console.log(`${n} capturas en ${out}`);
await browser.close();
close();
