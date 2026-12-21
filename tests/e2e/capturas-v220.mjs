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
await page.waitForTimeout(500);
const info = await page.evaluate(() => {
  const t = document.querySelector('#app').innerText;
  const order = ['Mi dinero','Este mes','Tu semana','Lo que viene'].map(x => t.indexOf(x));
  return { order, puedo: t.indexOf('Banco') < t.indexOf('Puedo gastar') && t.indexOf('Puedo gastar') < t.indexOf('Este mes'),
    tiles: document.querySelectorAll('.home-tile').length,
    calc: t.includes('Cómo se calcula'), patrimonio: t.includes('Patrimonio total'),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
});
console.log(JSON.stringify(info));
await page.screenshot({ path: '/home/hatch/workspace/aine-v220-hoy.png' });
await browser.close(); await close();
