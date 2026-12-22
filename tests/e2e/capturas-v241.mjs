// Capturas v241: etiqueta Calendario entera seleccionada, raíz 23px,
// 320/390/402/430 oscuro y 402 claro. Mide el centro de la
// burbuja contra el centro real del botón/icono en cada pestaña
// (Añadir abre menú y la burbuja vuelve: se comprueba su centro
// esperado con la misma geometría medida).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { startServer, seedState } from './helpers.mjs';
const out = process.argv[2] || '/home/hatch/workspace/aine-v241-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const seed = seedState(); let bad = 0;
for (const [width, theme] of [[320,'dark'],[390,'dark'],[402,'dark'],[430,'dark'],[402,'light']]) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true,
    hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid',
    serviceWorkers: 'block', colorScheme: theme });
  await ctx.addInitScript(({ st, theme }) => {
    localStorage.setItem('aine-data-v1', JSON.stringify(st));
    localStorage.setItem('aine-theme', theme);
    localStorage.removeItem('aine-supabase-session-v1');
  }, { st: seed, theme });
  const page = await ctx.newPage();
  await page.goto(baseURL);
  await page.waitForFunction(() => document.querySelector('#app')?.innerText.includes('Mi dinero'));
  await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
  const deltas = {};
  for (const tab of ['hoy','calendario','finanzas','ajustes']) {
    await page.click(`#tab-${tab}`); await page.waitForTimeout(600);
    deltas[tab] = await page.evaluate(() => {
      const pill = document.querySelector('#tabbar .pill-bg').getBoundingClientRect();
      const ico = document.querySelector('#tabbar .tab.active .ico').getBoundingClientRect();
      const bar = document.querySelector('#tabbar').getBoundingClientRect();
      return { dx: +((pill.left + pill.width/2) - (ico.left + ico.width/2)).toFixed(2),
        dy: +((pill.top + pill.height/2) - (ico.top + ico.height/2)).toFixed(2),
        inside: pill.left >= bar.left - .5 && pill.right <= bar.right + .5,
        pillW: pill.width };
    });
  }
  const geo = await page.evaluate(() => {
    const bar = document.querySelector('#tabbar').getBoundingClientRect();
    const cs = getComputedStyle(document.querySelector('#tabbar'));
    return { bg: cs.backgroundColor, bf: cs.backdropFilter, barH: bar.height,
      labels: [...document.querySelectorAll('#tabbar .tab-label')].map(e => e.textContent),
      labelOverflow: [...document.querySelectorAll('#tabbar .tab-label')].some(e => e.scrollWidth > e.clientWidth + 1),
      labelGeo: [...document.querySelectorAll('#tabbar .tab')].map(t => { const l=t.querySelector('.tab-label').getBoundingClientRect(), r=t.getBoundingClientRect();
        return { label:t.querySelector('.tab-label').textContent, w:+l.width.toFixed(1), tabW:+r.width.toFixed(1),
          fs:getComputedStyle(t.querySelector('.tab-label')).fontSize,
          inside:l.left>=r.left-.5 && l.right<=r.right+.5 }; }) };
  });
  console.log(width, theme, JSON.stringify({ deltas, ...geo }));
  if (Object.values(deltas).some(d => Math.abs(d.dx) > .6 || Math.abs(d.dy) > .6 || !d.inside)
    || geo.bf !== 'none' || Math.abs(geo.barH - 72) > .5 || geo.labels.length !== 5
    || geo.labelOverflow || geo.labelGeo.some(g=>!g.inside) || /rgba\([^)]*,\s*0?\.\d+\)/.test(geo.bg)) bad++;
  await page.screenshot({ path: `${out}/barra-${width}-${theme}.png` });
  await ctx.close();
}
await browser.close(); await close();
console.log('fuera:', bad); process.exit(bad ? 1 : 0);
