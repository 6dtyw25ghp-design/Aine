// Capturas v246: iconos SF iOS en barra YouTube, raíz 23px,
// 320/390/402/430 oscuro y 402 claro. Burbuja centrada y dentro.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { startServer, seedState } from './helpers.mjs';
const out = process.argv[2] || '/home/hatch/workspace/aine-v246-capturas';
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
        inside: pill.left >= bar.left - .5 && pill.right <= bar.right + .5 };
    });
  }
  await page.click('#tab-hoy'); await page.waitForTimeout(600);
  const geo = await page.evaluate(() => {
    const bar = document.querySelector('#tabbar').getBoundingClientRect();
    const cs = getComputedStyle(document.querySelector('#tabbar'));
    const ico = document.querySelector('#tab-hoy .svg-ico');
    const ics = getComputedStyle(ico);
    return { bg: cs.backgroundColor, bf: cs.backdropFilter, barH: bar.height,
      gapBottom: +(innerHeight - bar.bottom).toFixed(2), left: bar.left,
      labels: document.querySelectorAll('#tabbar .tab-label').length,
      stroke: ics.strokeWidth, icoW: ico.getBoundingClientRect().width,
      hoyFill: document.querySelector('#tab-hoy .svg-ico').innerHTML.includes('sf-fill'),
      calDots: document.querySelector('#tab-calendario .svg-ico').innerHTML.includes('circle'),
      trisquel: document.querySelector('#tab-anadir .svg-ico').innerHTML.includes('M15.01') };
  });
  console.log(width, theme, JSON.stringify({ deltas, ...geo }));
  const wantBg = theme === 'dark' ? 'rgba(15, 15, 15, 0.48)' : 'rgba(248, 248, 248, 0.55)';
  if (Object.values(deltas).some(d => Math.abs(d.dx) > .6 || Math.abs(d.dy) > .6 || !d.inside)
    || geo.bg !== wantBg || !geo.bf.includes('blur(18px)')
    || Math.abs(geo.barH - 52) > .5 || Math.abs(geo.gapBottom - 32) > .5
    || geo.labels !== 0 || geo.stroke !== '1.8px' || geo.hoyFill || geo.calDots
    || !geo.trisquel) bad++;
  await page.screenshot({ path: `${out}/barra-${width}-${theme}.png` });
  await ctx.close();
}
await browser.close(); await close();
console.log('fuera:', bad); process.exit(bad ? 1 : 0);
