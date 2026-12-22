// Capturas parametrizadas por versión (v251, P3-31): sustituye a los
// ~29 capturas-vNNN.mjs casi iguales, que quedan como histórico de
// cada versión (el snapshot no borra archivos remotos; borrarlos
// exige OK y tarjetas de borrado, ver CHANGELOG v251).
//
// Uso:
//   node capturas-version.mjs --version v251 --out /tmp/aine-v251-capturas
//   node capturas-version.mjs --widths 320,390,430 --themes dark,light \
//     --tabs hoy,calendario,finanzas,ajustes --font 23 --out <carpeta>
//
// Sin flags: 320/390/430 oscuro + 390 claro, 4 pestañas, raíz 23px
// (el texto grande de Adri), semilla de helpers.mjs. Sale con
// código 1 si alguna pestaña no pinta o desborda en horizontal.
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const CAPTURAS_TABS = ['hoy', 'calendario', 'finanzas', 'ajustes'];

export function parseCapturasArgs(argv = []) {
  const opts = { version: 'actual', out: '/tmp/aine-capturas',
    widths: [320, 390, 430], themes: ['dark'], tabs: [...CAPTURAS_TABS],
    fontPx: 23, height: 844 };
  const list = (value, name) => {
    const items = String(value || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!items.length) throw new Error(`--${name} necesita al menos un valor`);
    return items;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`${arg} necesita un valor`);
      return argv[++i];
    };
    if (arg === '--version') opts.version = next();
    else if (arg === '--out') opts.out = next();
    else if (arg === '--widths')
      opts.widths = list(next(), 'widths').map(w => {
        const n = Number(w);
        if (!Number.isInteger(n) || n < 240 || n > 2560)
          throw new Error(`ancho no válido: ${w}`);
        return n;
      });
    else if (arg === '--themes')
      opts.themes = list(next(), 'themes').map(t => {
        if (!['dark', 'light'].includes(t)) throw new Error(`tema no válido: ${t}`);
        return t;
      });
    else if (arg === '--tabs')
      opts.tabs = list(next(), 'tabs').map(t => {
        if (!CAPTURAS_TABS.includes(t)) throw new Error(`pestaña no válida: ${t}`);
        return t;
      });
    else if (arg === '--font') {
      opts.fontPx = Number(next());
      if (!Number.isFinite(opts.fontPx) || opts.fontPx < 10 || opts.fontPx > 40)
        throw new Error('--font debe ser un tamaño de raíz entre 10 y 40');
    } else if (arg === '--height') {
      opts.height = Number(next());
      if (!Number.isInteger(opts.height) || opts.height < 320)
        throw new Error('--height debe ser un entero >= 320');
    } else if (!arg.startsWith('--') && opts.out === '/tmp/aine-capturas')
      opts.out = arg; // compatibilidad: carpeta posicional como antes
    else throw new Error(`opción no conocida: ${arg}`);
  }
  return opts;
}

export function planCapturas(opts) {
  const plan = [];
  for (const theme of opts.themes)
    for (const width of opts.widths)
      for (const tab of opts.tabs)
        plan.push({ theme, width, tab,
          path: `${opts.out}/${tab}-${width}-${theme}.png` });
  return plan;
}

async function main() {
  const opts = parseCapturasArgs(process.argv.slice(2));
  const { chromium } = await import('playwright-core');
  const { startServer, newPage, seedState } = await import('./helpers.mjs');
  mkdirSync(opts.out, { recursive: true });
  const { baseURL, close } = await startServer();
  const browser = await chromium.launch({
    executablePath: process.env.AINE_E2E_EXECUTABLE || undefined,
    args: ['--no-sandbox'] });
  let bad = 0, n = 0;
  try {
    for (const theme of opts.themes) {
      for (const width of opts.widths) {
        const seed = seedState();
        seed.settings = { ...(seed.settings || {}), theme };
        const { ctx, page } = await newPage(browser, baseURL, { seed, width });
        await page.setViewportSize({ width, height: opts.height });
        await page.evaluate(px => {
          document.documentElement.style.fontSize = px + 'px';
        }, opts.fontPx);
        await page.waitForTimeout(400);
        for (const tab of opts.tabs) {
          await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
          await page.waitForTimeout(500);
          const check = await page.evaluate(() => ({
            text: document.querySelector('#app')?.innerText.length || 0,
            overflow: document.documentElement.scrollWidth > innerWidth + 1,
          }));
          if (!check.text || check.overflow) {
            bad++;
            console.log('MAL', opts.version, tab, width, theme, JSON.stringify(check));
          }
          await page.screenshot({ path: `${opts.out}/${tab}-${width}-${theme}.png` });
          n++;
        }
        await ctx.close();
      }
    }
  } finally {
    await browser.close(); close();
  }
  console.log(`${n} capturas (${opts.version}, raíz ${opts.fontPx}px) en ${opts.out}; fuera: ${bad}`);
  process.exit(bad ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(e => { console.error(e); process.exit(1); });
