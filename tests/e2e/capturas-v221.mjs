import { chromium } from 'playwright-core';
import { startServer, seedState } from './helpers.mjs';
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const seed = seedState();
const ctx = await browser.newContext({ viewport:{width:402,height:874}, isMobile:true, hasTouch:true, locale:'es-ES', timezoneId:'Europe/Madrid', serviceWorkers:'block', colorScheme:'dark' });
await ctx.addInitScript(st => { localStorage.setItem('aine-data-v1', JSON.stringify(st)); localStorage.setItem('aine-theme','dark'); localStorage.removeItem('aine-supabase-session-v1'); }, seed);
const page = await ctx.newPage();
await page.goto(baseURL);
await page.waitForFunction(() => document.querySelector('#app')?.innerText.includes('Mi dinero'));
await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
await page.click('[data-tab="calendario"]');
await page.waitForTimeout(600);
const info = await page.evaluate(() => {
  const color = sel => { const el = document.querySelector(sel); return el ? getComputedStyle(el).color : null; };
  return {
    finde: color('#app .day.weekend:not(.today) .num'),
    laborable: color('#app .day:not(.weekend):not(.today) .num'),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});
console.log(JSON.stringify(info));
await page.screenshot({ path: '/home/hatch/workspace/aine-v221-calendario.png' });
await browser.close(); await close();
