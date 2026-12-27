// Perfil v293: recorridos de apertura con CPU limitada x6, texto raíz 23
// y datos con volumen parecido a un año real. Chromium, no iPhone.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState, M } from './helpers.mjs';
const out = process.env.AINE_PERFIL_OUT || '/tmp/aine-perfil';
mkdirSync(out, { recursive: true });
const seed = seedState(); const today = M.todayStr();
for (let i = 0; i < 900; i++) seed.movements.push({ id: 'perf-m' + i, date: M.addDays(today, -(i % 360)), kind: i % 5 ? 'gasto' : 'ingreso', category: ['Comida','Transporte','Ocio','Otros'][i % 4], accountId: i % 3 ? 'banco' : 'efectivo', amountCents: 300 + (i * 37) % 9000, note: 'Movimiento ' + i, link: null });
for (let i = 1; i <= 220; i++) { const d = M.addDays(today, -i); if (!seed.bote.some(b => b.date === d)) seed.bote.push({ id: 'perf-b' + i, date: d, amountCents: 2500 + (i * 53) % 6500, status: 'cobrado', method: 'efectivo' }); if (!seed.shifts.some(s => s.date === d)) seed.shifts.push({ id: 'perf-s' + i, date: d, type: 'trabajado', start: '09:00', end: '17:00', note: '', auto: false }); }
const { baseURL, close } = await startServer();
const browser = await chromium.launch({ executablePath: process.env.AINE_E2E_EXECUTABLE || undefined, args: ['--no-sandbox'] });
const { page, ctx } = await newPage(browser, baseURL, { seed, width: 402, height: 874 });
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.AINE_CPU_RATE || 6) });
page.on('console', m => console.log('PAGE', m.text()));
await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
await page.waitForTimeout(Number(process.env.AINE_PERFIL_IDLE || 700));
async function measure(name, selector, wait = 650) {
  const before = await page.evaluate(() => ({ nodes: document.querySelectorAll('*').length, appNodes: document.querySelector('#app')?.querySelectorAll('*').length, html: document.querySelector('#app')?.innerHTML.length }));
  const result = await page.evaluate(async sel => {
    const el = document.querySelector(sel); if (!el) return { missing: sel };
    const frames = []; let raf = 0; const loop = t => { frames.push(t); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
    const long = []; const po = new PerformanceObserver(list => long.push(...list.getEntries().map(e => Math.round(e.duration)))); try { po.observe({ entryTypes: ['longtask'] }); } catch {}
    const t0 = performance.now(); el.click(); const syncMs = performance.now() - t0;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const firstFramesMs = performance.now() - t0;
    await new Promise(r => setTimeout(r, 620)); cancelAnimationFrame(raf); po.disconnect();
    const gaps = frames.slice(1).map((t, i) => t - frames[i]);
    return { syncMs: +syncMs.toFixed(1), firstFramesMs: +firstFramesMs.toFixed(1), frames: frames.length,
      gt16: gaps.filter(g => g > 16.7).length, gt34: gaps.filter(g => g > 34).length,
      worst: +(Math.max(0, ...gaps)).toFixed(1), long,
      nodes: document.querySelectorAll('*').length, appNodes: document.querySelector('#app')?.querySelectorAll('*').length,
      sheetNodes: document.querySelector('#sheet-root')?.querySelectorAll('*').length,
      html: document.querySelector('#app')?.innerHTML.length, sheetHtml: document.querySelector('#sheet-root')?.innerHTML.length };
  }, selector);
  await page.waitForTimeout(wait);
  console.log(name, JSON.stringify({ before, ...result }));
  return result;
}
await measure('hoy->calendario', '#tab-calendario');
await measure('segmentado semana', '[data-action="cal-view"][data-v="semana"]');
await measure('segmentado mes', '[data-action="cal-view"][data-v="mes"]');
await measure('calendario->finanzas', '#tab-finanzas');
await measure('plegable finanzas', '.fold > summary');
await measure('finanzas->ajustes', '#tab-ajustes');
await measure('push turnos', '[data-action="push-view"][data-v="turnos"]');
await page.screenshot({ path: `${out}/push-fin.png` });
await measure('pop turnos', '[data-action="pop-view"]');
await measure('push apariencia', '[data-action="push-view"][data-v="apariencia"]');
await measure('segmentado apariencia', '[data-action="theme"][data-v="system"]');
await measure('pop apariencia', '[data-action="pop-view"]');
await measure('ajustes->hoy', '#tab-hoy');
await measure('plegable tu-semana', '#week-details > summary');
await measure('abrir anadir', '#tab-anadir');
await page.screenshot({ path: `${out}/hoja-anadir.png` });
await measure('cerrar hoja', '[data-sheet-close]');
await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(100);
console.log('errores', await page.evaluate(() => localStorage.getItem('aine-error-log-v1')));
console.log('scroll/dom final', await page.evaluate(() => ({ y: scrollY, nodes: document.querySelectorAll('*').length, svgs: document.querySelectorAll('svg').length, listenersHint: document.querySelectorAll('[data-action]').length })));
await browser.close(); close();
