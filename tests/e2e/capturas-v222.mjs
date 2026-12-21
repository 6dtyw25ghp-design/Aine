import {chromium} from 'playwright-core'; import {mkdirSync} from 'node:fs'; import {startServer,seedState} from './helpers.mjs';
const out=process.argv[2]||'/home/hatch/workspace/aine-v222-capturas/despues'; mkdirSync(out,{recursive:true});
const {baseURL,close}=await startServer(); const browser=await chromium.launch({args:['--no-sandbox']}); const seed=seedState(); let n=0;
for(const theme of ['dark','light']) for(const width of [195,260,320,375,390,430]){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,locale:'es-ES',timezoneId:'Europe/Madrid',serviceWorkers:'block',colorScheme:theme});
 await ctx.addInitScript(({st,theme})=>{localStorage.setItem('aine-data-v1',JSON.stringify(st));localStorage.setItem('aine-theme',theme);localStorage.removeItem('aine-supabase-session-v1')},{st:seed,theme});
 const page=await ctx.newPage(); await page.goto(baseURL); await page.waitForFunction(()=>document.querySelector('#app')?.innerText.includes('Mi dinero'));
 for(const tab of ['hoy','calendario','finanzas','ajustes']){await page.evaluate(t=>document.querySelector('#tab-'+t)?.click(),tab);await page.waitForTimeout(300);await page.screenshot({path:`${out}/${tab}-${width}-${theme}.png`});n++;}
 await ctx.close();
}
for(const theme of ['dark','light']) for(const [w,h] of [[375,667],[390,844],[195,700]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,locale:'es-ES',timezoneId:'Europe/Madrid',serviceWorkers:'block',colorScheme:theme});
 await ctx.addInitScript(({st,theme})=>{localStorage.setItem('aine-data-v1',JSON.stringify(st));localStorage.setItem('aine-theme',theme)},{st:seed,theme});
 const page=await ctx.newPage();await page.goto(baseURL);await page.waitForFunction(()=>document.querySelector('#app')?.innerText.includes('Mi dinero'));
 for(const menu of ['gasto','ingreso','transfer']){await page.click('#tab-anadir');await page.waitForTimeout(250);await page.locator(`#sheet-root [data-menu="${menu}"]`).click();await page.waitForTimeout(400);await page.screenshot({path:`${out}/hoja-${menu}-${w}x${h}-${theme}.png`});n++;await page.locator('#sheet-root [data-sheet-close]').first().click();await page.waitForTimeout(250);}
 await ctx.close();
}
console.log(n); await browser.close(); await close();
