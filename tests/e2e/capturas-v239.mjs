// Capturas v239: círculo silver trisquel y barra silver, raíz 23px,
// 320/390/402/430 oscuro y 402 claro; mide cápsula dentro de la barra.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { startServer, seedState } from './helpers.mjs';
const out = process.argv[2] || '/home/hatch/workspace/aine-v239-capturas';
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
  await page.click('#tab-ajustes'); await page.waitForTimeout(600);
  const geo = await page.evaluate(() => {
    const bar = document.querySelector('#tabbar').getBoundingClientRect();
    const pill = document.querySelector('#tabbar .pill-bg').getBoundingClientRect();
    const cs = getComputedStyle(document.querySelector('#tabbar'));
    return { barL: bar.left, barR: bar.right, barB: bar.bottom, pillL: pill.left, pillR: pill.right,
      tabs: document.querySelectorAll('#tabbar .tab').length,
      built: document.querySelector('#tabbar').dataset.built,
      bg: cs.backgroundColor, bf: cs.backdropFilter, barH: bar.height,
      labels: [...document.querySelectorAll('#tabbar .tab-label')].map(e => e.textContent),
      labelOverflow: [...document.querySelectorAll('#tabbar .tab-label')].some(e => e.scrollWidth > e.clientWidth + 1),
      pillW: pill.width, pillH: pill.height,
      svgsPerTab: [...document.querySelectorAll('#tabbar .tab')].map(e => e.querySelectorAll('svg').length),
      strokes: [...document.querySelectorAll('#tabbar .tab .svg-ico')].map(e => getComputedStyle(e).strokeWidth),
      activeColor: getComputedStyle(document.querySelector('#tabbar .tab.active .ico')).color,
      pillBg: getComputedStyle(document.querySelector('#tabbar .pill-bg')).backgroundColor,
      addIco: (()=>{const e=document.querySelector('#tabbar .tab.add .ico');const r=e.getBoundingClientRect();const c=getComputedStyle(e);return{w:r.width,h:r.height,bg:c.backgroundColor,bgImage:c.backgroundImage,color:c.color,radius:c.borderRadius,top:r.top-bar.top,bottom:bar.bottom-r.bottom}})(),
      labelTops: [...document.querySelectorAll('#tabbar .tab-label')].map(e=>Math.round(e.getBoundingClientRect().top-bar.top)) };
  });
  console.log(width, theme, JSON.stringify(geo));
  if (geo.pillL < geo.barL - .5 || geo.pillR > geo.barR + .5 || geo.tabs !== 5 || geo.bf !== 'none' || geo.barL < 7.5 || geo.barR > width - 7.5 || Math.abs(geo.barH - 72) > .5 || geo.labels.length !== 5 || geo.labelOverflow || geo.pillH !== 32 || /rgba\([^)]*,\s*0?\.\d+\)/.test(geo.bg) || geo.svgsPerTab.some(n => n !== 1) || geo.addIco.w!==40 || !geo.addIco.bgImage.includes('rgb(192, 192, 192)') || geo.addIco.color!=='rgb(32, 33, 36)' || geo.addIco.top<0 || geo.addIco.bottom<0 || Math.max(...geo.labelTops)-Math.min(...geo.labelTops)>1 || (theme==='dark' ? geo.pillBg!=='rgb(95, 99, 104)' : geo.pillBg!=='rgb(218, 220, 224)')) bad++;
  await page.screenshot({ path: `${out}/barra-${width}-${theme}.png` });
  await ctx.close();
}
await browser.close(); await close();
console.log('fuera:', bad); process.exit(bad ? 1 : 0);
