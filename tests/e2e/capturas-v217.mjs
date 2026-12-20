// Capturas v217 (prompt visual): pestañas a 195/260/320/375/390/430,
// claro y oscuro, es-ES + Europe/Madrid, y hojas clave. Mide desborde
// horizontal por pantalla y lo deja en medidas.json junto a los PNG.
// Uso: node capturas-v217.mjs <carpeta-salida>
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer, seedState } from './helpers.mjs';

const out = process.argv[2] || '/tmp/aine-v217-capturas';
await mkdir(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.AINE_E2E_EXECUTABLE || undefined,
  args: ['--no-sandbox'] });
const tabs = ['hoy', 'calendario', 'finanzas', 'ajustes'];
const measures = [];

async function newSeededPage(width, height, theme) {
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
  page.setDefaultTimeout(10000);
  await page.goto(baseURL);
  await page.waitForFunction(() =>
    document.querySelector('#app')?.innerText.trim().length > 0);
  return { ctx, page };
}
const measure = async (page, name) => {
  const m = await page.evaluate(() => ({
    innerWidth, scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
    lang: document.documentElement.lang,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }));
  measures.push({ name, ...m });
};
const goTab = async (page, tab) => {
  await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
  await page.waitForTimeout(320);
};

for (const theme of ['dark', 'light']) {
  for (const width of [195, 260, 320, 375, 390, 430]) {
    const { ctx, page } = await newSeededPage(width, 844, theme);
    for (const tab of tabs) {
      await goTab(page, tab);
      const name = `${tab}-${width}-${theme}`;
      await measure(page, name);
      await page.screenshot({ path: `${out}/${name}.png` });
    }
    await ctx.close();
  }
  // Hojas: Añadir, Gasto (coma del teclado), Turno y Cerrar el día.
  for (const [width, height] of [[390, 844], [375, 667], [195, 700]]) {
    const { ctx, page } = await newSeededPage(width, height, theme);
    await page.click('#tab-anadir'); await page.waitForTimeout(420);
    let name = `hoja-anadir-${width}x${height}-${theme}`;
    await measure(page, name);
    await page.screenshot({ path: `${out}/${name}.png` });
    await page.click('[data-menu="gasto"]'); await page.waitForTimeout(450);
    name = `hoja-gasto-${width}x${height}-${theme}`;
    await measure(page, name);
    await page.screenshot({ path: `${out}/${name}.png` });
    await page.evaluate(() =>
      document.querySelector('[data-sheet-close]')?.click());
    await page.waitForTimeout(420);
    await page.click('#tab-anadir'); await page.waitForTimeout(420);
    await page.click('[data-menu="shift"]'); await page.waitForTimeout(450);
    name = `hoja-turno-${width}x${height}-${theme}`;
    await measure(page, name);
    await page.screenshot({ path: `${out}/${name}.png` });
    await page.evaluate(() =>
      document.querySelector('[data-sheet-close]')?.click());
    await page.waitForTimeout(420);
    await page.click('#tab-anadir'); await page.waitForTimeout(420);
    await page.click('[data-menu="close-day"]'); await page.waitForTimeout(450);
    name = `hoja-cerrar-dia-${width}x${height}-${theme}`;
    await measure(page, name);
    await page.screenshot({ path: `${out}/${name}.png` });
    await ctx.close();
  }
}
await browser.close(); close();
await writeFile(`${out}/medidas.json`, JSON.stringify(measures, null, 2));
const bad = measures.filter(m => m.overflow > 0);
console.log(`${measures.length} pantallas en ${out}; desborde>0: ${bad.length}`);
for (const m of bad) console.log(`  ${m.name}: +${m.overflow}px`);
