// v285 · capturas Hoy (degradado superior fuera) 320/402, raíz
// 23/28, claro/oscuro, reposo y scroll, con geometría de la banda
// #top-edge emulando standalone (display-mode) en Chromium.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState } from './helpers.mjs';
const out = '/home/hatch/workspace/aine-v285-capturas';
mkdirSync(out, { recursive: true });
for (const theme of ['dark', 'light']) for (const width of [320, 402]) for (const root of [23, 28]) {
  const src = `/home/hatch/workspace/aine-v284-capturas/hoy-despues-${width}-r${root}-${theme}.png`;
  if (existsSync(src)) copyFileSync(src, `${out}/hoy-antes-${width}-r${root}-${theme}.png`);
}
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
let bad = 0;
for (const theme of ['dark', 'light']) for (const width of [320, 402]) for (const root of [23, 28]) {
  const seed = seedState();
  seed.settings = { ...(seed.settings || {}), theme };
  const { ctx, page } = await newPage(browser, baseURL, { seed, width, height: 874 });
  const tag = `${width}-r${root}-${theme}`;
  // Standalone como en el iPhone de Adri: Chromium no emula
  // display-mode, así que se pone la misma marca que theme-boot
  // pone por navigator.standalone en la app instalada.
  await page.evaluate(r => {
    document.documentElement.dataset.standalone = '1';
    document.documentElement.style.fontSize = r + 'px';
  }, root);
  await page.waitForTimeout(500);
  const rest = await page.evaluate(() => {
    const te = document.querySelector('#top-edge');
    const cs = getComputedStyle(te);
    const d = document.querySelector('.date-line');
    const cb = document.querySelector('#compact-bar');
    return {
      standalone: document.documentElement.dataset.standalone === '1',
      bandDisplay: cs.display, bandHeight: Math.round(te.getBoundingClientRect().height),
      bandBg: cs.backgroundColor, bodyBg: getComputedStyle(document.body).backgroundColor,
      bandTop: Math.round(te.getBoundingClientRect().top),
      dateColor: d ? getComputedStyle(d).color : null,
      dateTop: d ? Math.round(d.getBoundingClientRect().top) : null,
      compactBottom: Math.round(cb.getBoundingClientRect().bottom),
      compactVisibility: getComputedStyle(cb).visibility,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    };
  });
  await page.screenshot({ path: `${out}/hoy-despues-${tag}.png` });
  await page.screenshot({ path: `${out}/hoy-arriba-despues-${tag}.png`,
    clip: { x: 0, y: 0, width, height: 180 } });
  await page.evaluate(() => scrollTo(0, 300));
  await page.waitForTimeout(450);
  const scrolled = await page.evaluate(() => ({
    on: document.body.classList.contains('scrolled'),
    compactTop: Math.round(document.querySelector('#compact-bar').getBoundingClientRect().top),
  }));
  await page.screenshot({ path: `${out}/hoy-scroll-${tag}.png`,
    clip: { x: 0, y: 0, width, height: 180 } });
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(450);
  const backTop = await page.evaluate(() => document.body.classList.contains('scrolled'));
  const ok = rest.standalone && rest.bandDisplay === 'block' && rest.bandHeight >= 12
    && rest.bandBg === rest.bodyBg && rest.bandTop === 0 && rest.dateTop >= 22
    && rest.compactBottom <= 0 && rest.compactVisibility === 'hidden' && !rest.overflowX
    && scrolled.on && scrolled.compactTop === 0 && !backTop;
  if (!ok) bad++;
  console.log(tag, JSON.stringify({ rest, scrolled, backTop }), ok ? 'OK' : 'MAL');
  await ctx.close();
}
// Todas las pestañas + subpágina push (Ajustes → Apariencia),
// reposo y scroll, 402 raíz 23 claro/oscuro (Adri: «En las
// páginas el título también, revisa todo»).
for (const theme of ['dark', 'light']) {
  const seed = seedState();
  seed.settings = { ...(seed.settings || {}), theme };
  const { ctx, page } = await newPage(browser, baseURL, { seed, width: 402, height: 874 });
  await page.evaluate(() => {
    document.documentElement.dataset.standalone = '1';
    document.documentElement.style.fontSize = '23px';
  });
  for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
    await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      document.documentElement.dataset.standalone = '1';
      document.documentElement.style.fontSize = '23px';
      scrollTo(0, 0);
    });
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${out}/${tab}-reposo-402-r23-${theme}.png`,
      clip: { x: 0, y: 0, width: 402, height: 180 } });
    await page.evaluate(() => scrollTo(0, 400));
    await page.waitForTimeout(500);
    const sc = await page.evaluate(() => {
      const cb = document.querySelector('#compact-bar');
      const title = cb.querySelector('.cb-title');
      return {
        on: document.body.classList.contains('scrolled'),
        title: title ? title.textContent.trim() : null,
        barBg: getComputedStyle(cb).backgroundColor,
        barTop: Math.round(cb.getBoundingClientRect().top),
        bandBg: getComputedStyle(document.querySelector('#top-edge')).backgroundColor,
        bodyBg: getComputedStyle(document.body).backgroundColor,
      };
    });
    await page.screenshot({ path: `${out}/${tab}-scroll-402-r23-${theme}.png`,
      clip: { x: 0, y: 0, width: 402, height: 180 } });
    const ok = sc.on && sc.barTop === 0 && sc.bandBg === sc.bodyBg && !!sc.title;
    if (!ok) bad++;
    console.log(tab, theme, JSON.stringify(sc), ok ? 'OK' : 'MAL');
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(450);
  }
  // Push: Ajustes → Apariencia.
  await page.evaluate(() => {
    document.querySelector('[data-action="ajustes-sub"][data-sub="apariencia"]')?.click()
      || [...document.querySelectorAll('button')].find(b => b.textContent.includes('Apariencia'))?.click();
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    document.documentElement.dataset.standalone = '1';
    document.documentElement.style.fontSize = '23px';
    scrollTo(0, 0);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/apariencia-reposo-402-r23-${theme}.png`,
    clip: { x: 0, y: 0, width: 402, height: 180 } });
  await page.evaluate(() => scrollTo(0, 400));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/apariencia-scroll-402-r23-${theme}.png`,
    clip: { x: 0, y: 0, width: 402, height: 180 } });
  const push = await page.evaluate(() => ({
    sub: document.querySelector('.sub-page')?.dataset.sub || null,
    bandBg: getComputedStyle(document.querySelector('#top-edge')).backgroundColor,
    bodyBg: getComputedStyle(document.body).backgroundColor,
  }));
  const okPush = push.sub === 'apariencia' && push.bandBg === push.bodyBg;
  if (!okPush) bad++;
  console.log('apariencia', theme, JSON.stringify(push), okPush ? 'OK' : 'MAL');
  await ctx.close();
}
await browser.close(); close();
process.exit(bad ? 1 : 0);
