// Helpers E2E (Fase 4 v9). Sirve la app tal cual está en disco (plana o
// con carpetas) y siembra localStorage con el seed del modelo
// (tests/seed.mjs). Dos modos de servir:
// - Normal: servidor HTTP local en 127.0.0.1 (service worker real: el
//   escenario offline lo necesita).
// - AINE_E2E_ROUTE=1: intercepta http://localhost/** y sirve desde disco
//   sin red (CI/sandbox sin localhost alcanzable); el service worker se
//   instala igual desde las respuestas interceptadas.
// AINE_E2E_EXECUTABLE apunta a un Chromium concreto si no hay navegador
// descargado por Playwright. AINE_E2E_ROOT=dist sirve dist/ (lo que
// despliega Pages) en vez de la raíz; el seed sigue saliendo del modelo
// de la raíz.
import http from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { buildSeed } from '../seed.mjs';

export const projectRoot = new URL('../../', import.meta.url).pathname;
const plano = existsSync(join(projectRoot, 'app.js'));
export const M = await import(plano
  ? join(projectRoot, 'model.js') : join(projectRoot, 'js/model.js'));
export const seedState = () => buildSeed(M);
export const routeMode = process.env.AINE_E2E_ROUTE === '1';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
export const serveRoot = process.env.AINE_E2E_ROOT
  ? join(projectRoot, process.env.AINE_E2E_ROOT) : projectRoot;
const fileFor = pathname => {
  const p = pathname === '/' ? '/index.html' : pathname;
  return join(serveRoot, decodeURIComponent(p));
};

export async function startServer() {
  if (routeMode) return { baseURL: 'http://localhost/', close: () => {} };
  const server = http.createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url, 'http://x').pathname;
      const data = await readFile(fileFor(pathname));
      res.writeHead(200, { 'content-type':
        TYPES[extname(pathname === '/' ? '/index.html' : pathname)] ||
        'application/octet-stream' });
      res.end(data);
    } catch { res.writeHead(404); res.end('nf'); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { baseURL: `http://127.0.0.1:${server.address().port}/`,
    close: () => server.close() };
}

// Página nueva con seed (y sesión/nube falsas si se piden). Devuelve
// también los errores de página y las peticiones a Supabase registradas.
export async function newPage(browser, baseURL, { seed = seedState(),
    session = null, cloud = null, blockSW = true, width = 390, height = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height },
    isMobile: true, hasTouch: true,
    serviceWorkers: blockSW ? 'block' : 'allow' });
  if (routeMode) {
    await ctx.route('http://localhost/**', async route => {
      try {
        const pathname = new URL(route.request().url()).pathname;
        const data = await readFile(fileFor(pathname));
        await route.fulfill({ status: 200, body: data, contentType:
          TYPES[extname(pathname === '/' ? '/index.html' : pathname)] ||
          'application/octet-stream' });
      } catch { await route.fulfill({ status: 404, body: 'nf' }); }
    });
  }
  const supabaseCalls = [];
  if (cloud) {
    // Regex explícita: evita ambigüedades del glob con el subdominio
    // del proyecto y permite interceptar también el preflight OPTIONS.
    await ctx.route(/^https:\/\/[^/]+\.supabase\.co\//, async route => {
      const req = route.request();
      supabaseCalls.push(`${req.method()} ${new URL(req.url()).pathname}`);
      // La llamada autenticada a PostgREST provoca preflight CORS en el
      // navegador. El mock debe responderlo igual que Supabase o fetch falla
      // antes de que runSync pueda mostrar la decisión de conflicto.
      const cors = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'apikey, authorization, content-type, prefer',
        'Access-Control-Expose-Headers': 'content-range, x-total-count',
      };
      if (req.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers: cors });
      if (req.method() === 'PATCH' && req.url().includes('/rest/v1/aine_data'))
        return route.fulfill({ status: 200, headers: cors,
          contentType: 'application/json',
          body: JSON.stringify([{ updated_at: new Date().toISOString() }]) });
      if (req.method() === 'GET' && req.url().includes('/rest/v1/aine_data'))
        return route.fulfill({ status: 200, headers: cors,
          contentType: 'application/json',
          body: JSON.stringify([{ data: cloud,
            updated_at: new Date().toISOString() }]) });
      return route.fulfill({ status: 200, headers: cors,
        contentType: 'application/json', body: '[]' });
    });
  }
  await ctx.addInitScript(({ st, sess }) => {
    // Solo sembrar si no hay datos: la recarga debe conservar lo apuntado.
    if (!localStorage.getItem('aine-data-v1'))
      localStorage.setItem('aine-data-v1', JSON.stringify(st));
    if (sess && !localStorage.getItem('aine-supabase-session-v1'))
      localStorage.setItem('aine-supabase-session-v1', JSON.stringify(sess));
    if (!sess) localStorage.removeItem('aine-supabase-session-v1');
  }, { st: seed, sess: session });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  const supabaseRequests = [];
  const failedRequests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => {
    if (req.url().includes('.supabase.co/'))
      supabaseRequests.push(`${req.method()} ${req.url()}`);
  });
  page.on('requestfailed', req => {
    failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText || 'unknown'}`);
  });
  await page.goto(baseURL);
  await page.waitForFunction(() =>
    document.querySelector('#app')?.innerText.trim().length > 0);
  return { ctx, page, errors, supabaseCalls, supabaseRequests, failedRequests };
}

// v303: keep-alive rasterizado (opacidad casi 0 bajo la página activa)
// no es texto visible; appText = página activa, no todo #app.
export const appText = page => page.locator('#app .active-page').innerText();
export const sheetText = page => page.locator('#sheet-root').innerText();
export const storedState = page => page.evaluate(() =>
  JSON.parse(localStorage.getItem('aine-data-v1')));
// v302: espera por condición (waitForFunction), nunca timeout ciego
// para afirmar; si expira, el error trae lo observado en pantalla.
export async function waitForObserved(page, fn, arg, { timeout = 8000,
    description = 'condición' } = {}) {
  try {
    await page.waitForFunction(fn, arg, { timeout });
  } catch (e) {
    let observed = '';
    try {
      observed = await page.evaluate(() =>
        (document.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 600));
    } catch { observed = '(sin texto observable)'; }
    throw new Error(
      `Esperando ${description} (${timeout} ms). Observado: «${observed}»`);
  }
}
export async function waitText(page, text, where = '#app') {
  await waitForObserved(page, ({ t, w }) =>
    document.querySelector(w)?.innerText.includes(t), { t: text, w: where },
    { description: `texto «${text}» en ${where}` });
}
// Barrido anti-undefined: ninguna pestaña puede pintar undefined/NaN
// (el P0 de la Fase 0 v9) ni lanzar errores de página.
export async function sweepUndefined(page, errors) {
  for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
    await page.click(`#tab-${tab}`);
    await waitForObserved(page, t =>
      document.querySelector(`#tab-${t}`)?.classList.contains('active') ||
      document.querySelector(`#tab-${t}`)?.getAttribute('aria-selected') === 'true',
      tab, { description: `pestaña ${tab} activa` });
    const text = await page.locator('#app .active-page').innerText(); // v303: sin keep-alive
    if (/\bundefined\b|\bNaN\b/.test(text))
      throw new Error(`undefined/NaN visible en la pestaña ${tab}`);
  }
  if (errors.length) throw new Error(`errores de página: ${errors.join(' | ')}`);
}
