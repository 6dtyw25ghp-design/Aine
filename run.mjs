// Runner E2E (Fase 4 v9). Si Playwright no está instalado, se salta con
// un aviso claro y código 0: la suite de Node (node --test) no depende de
// esto y la app no lleva dependencias. Para correrla:
//   cd tests/e2e && npm install && npx playwright-core install chromium
//   npm test
// Motor de WebKit (el de Safari): AINE_E2E_BROWSER=webkit y
//   npx playwright-core install webkit. Los escenarios que necesitan CDP
//   (arrastres táctiles) solo existen en Chromium y se saltan con aviso.
// (o AINE_E2E_EXECUTABLE=/ruta/a/chromium npm test con un Chromium ya
// presente; AINE_E2E_ROUTE=1 sirve por interceptación sin red local.)
import { scenarios } from './aine.e2e.mjs';
import { startServer } from './helpers.mjs';

const engineName = process.env.AINE_E2E_BROWSER || 'chromium';
// En local, un motor ausente se salta con aviso (la suite de Node no depende
// de él). En CI (CI=true) sería un verde engañoso: ahí es un fallo.
const skipExit = process.env.CI ? 1 : 0;
// Tope por escenario: un cuelgue no debe bloquear el resto ni la CI.
const SCENARIO_TIMEOUT_MS = Number(process.env.AINE_E2E_TIMEOUT) || 60000;
const withTimeout = (promise, ms, name) => {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`superó ${ms / 1000} s: «${name}»`)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
};
let engine = null;
for (const pkg of ['playwright-core', 'playwright']) {
  try { engine = (await import(pkg))[engineName]; if (engine) break; } catch { /* sigue */ }
}
if (!engine) {
  console.log(`E2E ${process.env.CI ? 'FALLA' : 'saltado'}: Playwright no está instalado ` +
    '(cd tests/e2e && npm install). La suite queda lista; ' +
    'los tests de Node no se ven afectados.');
  process.exit(skipExit);
}

const { baseURL, close } = await startServer();
let browser;
try {
  browser = await engine.launch({
    executablePath: process.env.AINE_E2E_EXECUTABLE || undefined,
    args: engineName === 'chromium' ? ['--no-sandbox'] : [] });
} catch (e) {
  console.log(`E2E ${process.env.CI ? 'FALLA' : 'saltado'}: no se pudo lanzar ${engineName} (${e.message.split('\n')[0]}). ` +
    `Instala el navegador con «npx playwright-core install ${engineName}» o ` +
    'apunta AINE_E2E_EXECUTABLE a uno presente.');
  close();
  process.exit(skipExit);
}

let pass = 0, fail = 0, skipped = 0, notRun = 0;
for (const [i, [name, fn]] of scenarios.entries()) {
  try {
    const note = await withTimeout(fn(browser, baseURL), SCENARIO_TIMEOUT_MS, name);
    if (typeof note === 'string' && note.startsWith('saltado')) {
      skipped++; console.log(`- ${name}: ${note}`);
    } else { pass++; console.log(`✔ ${name}`); }
  } catch (e) {
    if (e.name === 'Skip') { skipped++; console.log(`- ${name}: saltado (${e.message})`); continue; }
    fail++; console.log(`✖ ${name}\n  ${e.message.split('\n').join('\n  ')}`);
    // Si el navegador cayó, el resto fallaría por esa misma causa: no se
    // reportan como fallos propios, se cuentan aparte y se corta aquí.
    if (!browser.isConnected()) {
      notRun = scenarios.length - i - 1;
      console.log(`✖ el navegador se cerró durante «${name}»; ${notRun} escenarios sin ejecutar.`);
      break;
    }
  }
}
await browser.close().catch(() => {});
close();
console.log(`E2E (${engineName}): ${pass} en verde, ${fail} en rojo, ${skipped} saltados` +
  `${notRun ? `, ${notRun} sin ejecutar` : ''} de ${scenarios.length}.`);
process.exit(fail || notRun ? 1 : 0);
