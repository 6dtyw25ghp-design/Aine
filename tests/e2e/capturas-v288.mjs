// v288 · capturas arriba Hoy/Finanzas reposo+scroll, claro/oscuro,
// raíz 23, SIN marca standalone (la banda se pinta siempre: ese es
// el arreglo). Geometría: banda ≥18px del color de la página,
// hit-test centro a 4px = #top-edge en reposo, compacta del color
// de la página al scroll, cabecera sin tapar. Más la fila
// «Borde superior» de Ajustes → Avanzado → Diagnóstico.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';
const out = '/home/hatch/workspace/aine-v288-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
let bad = 0;
for (const theme of ['dark', 'light']) {
  const seed = seedState();
  seed.settings = { ...(seed.settings || {}), theme };
  const { ctx, page } = await newPage(browser, baseURL, { seed, width: 402, height: 874 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  for (const tab of ['hoy', 'finanzas']) {
    await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '23px';
      scrollTo(0, 0);
    });
    await page.waitForTimeout(450);
    const rest = await page.evaluate(() => {
      const te = document.querySelector('#top-edge');
      const hit = document.elementFromPoint(innerWidth / 2, 4);
      const head = document.querySelector('header.top');
      return {
        standalone: document.documentElement.dataset.standalone || null,
        bandH: Math.round(te.getBoundingClientRect().height),
        bandW: Math.round(te.getBoundingClientRect().width),
        bandBg: getComputedStyle(te).backgroundColor,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        hit: hit ? (hit.id ? '#' + hit.id : hit.tagName.toLowerCase()) : null,
        headTop: head ? Math.round(head.getBoundingClientRect().top) : null,
        overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      };
    });
    await page.screenshot({ path: `${out}/${tab}-reposo-402-r23-${theme}.png`,
      clip: { x: 0, y: 0, width: 402, height: 220 } });
    await page.evaluate(() => scrollTo(0, 400));
    await page.waitForTimeout(500);
    const sc = await page.evaluate(() => {
      const cb = document.querySelector('#compact-bar');
      return {
        on: document.body.classList.contains('scrolled'),
        barTop: Math.round(cb.getBoundingClientRect().top),
        barBg: getComputedStyle(cb).backgroundColor,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        title: cb.querySelector('.cb-title')?.textContent.trim() || null,
      };
    });
    await page.screenshot({ path: `${out}/${tab}-scroll-402-r23-${theme}.png`,
      clip: { x: 0, y: 0, width: 402, height: 220 } });
    const ok = rest.bandH >= 18 && rest.bandW >= 402 * 0.9 &&
      rest.bandBg === rest.bodyBg && rest.hit === '#top-edge' &&
      rest.headTop >= rest.bandH && !rest.overflowX &&
      sc.on && sc.barTop === 0 && sc.barBg === sc.bodyBg && !!sc.title;
    if (!ok) bad++;
    console.log(tab, theme, JSON.stringify({ rest, sc }), ok ? 'OK' : 'MAL');
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(450);
  }
  // Diagnóstico del borde en Ajustes → Avanzado.
  await page.evaluate(() => document.querySelector('#tab-ajustes')?.click());
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '23px';
    document.querySelector('[data-action="push-view"][data-v="avanzado"]')?.click();
  });
  await page.waitForTimeout(700);
  const diag = await page.evaluate(() => {
    document.documentElement.style.fontSize = '23px';
    const row = [...document.querySelectorAll('.set-row')]
      .find(r => r.textContent.includes('Borde superior'));
    if (row) row.scrollIntoView({ block: 'center' });
    return row ? row.textContent.replace(/\s+/g, ' ').trim() : null;
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/ajustes-diagnostico-402-r23-${theme}.png` });
  const diagOk = !!diag && diag.includes('aine-v288') &&
    diag.includes('data-standalone') && diag.includes('navigator.standalone') &&
    diag.includes('display-mode standalone') &&
    diag.includes('safe-area-inset-top') && diag.includes('#top-edge') &&
    diag.includes('elementFromPoint(centro, 4): #top-edge') &&
    diag.includes('innerHeight');
  if (!diagOk) bad++;
  console.log('diagnostico', theme, JSON.stringify(diag), diagOk ? 'OK' : 'MAL');
  await ctx.close();
}
await browser.close();
await close();
console.log(bad ? `MAL: ${bad}` : 'TODO OK');
process.exit(bad ? 1 : 0);
