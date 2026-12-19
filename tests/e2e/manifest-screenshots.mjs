// Screenshots del manifest (v197): capturas reales de la app con datos
// de ejemplo genéricos (importes distintos de los del seed y de Adri),
// oscuro 390×844, Hoy y Calendario. Salen a la raíz del repo como SVG
// con el PNG embebido en base64: el conector de GitHub solo sube texto
// UTF-8 y un PNG binario no puede viajar en el push.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState, projectRoot } from './helpers.mjs';

const seed = seedState();
seed.settings = { ...(seed.settings || {}), theme: 'dark' };
seed.accounts.forEach(a => {
  a.openingCents = a.id === 'banco' ? 184250 : 13200;
});
const amounts = [162000, 3850, 2740, 4725];
seed.movements.forEach((m, i) => { m.amountCents = amounts[i] ?? m.amountCents; });
seed.bote.forEach(b => { if (b.amountCents) b.amountCents = 4725; });
seed.scheduled.forEach((p, i) => {
  p.name = ['Seguro del coche', 'Gimnasio'][i] || p.name;
  p.amountCents = [8400, 3999][i] || p.amountCents;
});
seed.recurring.forEach(r => { r.name = 'Alquiler'; r.amountCents = 65000; });

const { baseURL, close } = await startServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const { ctx, page } = await newPage(browser, baseURL, { seed, width: 390 });
await page.waitForTimeout(600);
const shot = async (name, label) => {
  const png = await page.screenshot();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844" viewBox="0 0 390 844" role="img" aria-label="Áine, pantalla ${label}"><image width="390" height="844" href="data:image/png;base64,${png.toString('base64')}"/></svg>\n`;
  await writeFile(`${projectRoot}${name}.svg`, svg);
};
await shot('screenshot-hoy', 'Hoy');
await page.evaluate(() => document.querySelector('#tab-calendario')?.click());
await page.waitForTimeout(600);
await shot('screenshot-calendario', 'Calendario');
await ctx.close();
await browser.close(); close();
console.log('screenshot-hoy.svg y screenshot-calendario.svg en la raíz');
