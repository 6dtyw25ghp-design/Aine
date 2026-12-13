// Runner E2E (Fase 4 v9). Si Playwright no está instalado, se salta con
// un aviso claro y código 0: la suite de Node (node --test) no depende de
// esto y la app no lleva dependencias. Para correrla:
//   cd tests/e2e && npm install && npx playwright-core install chromium
//   npm test
// (o AINE_E2E_EXECUTABLE=/ruta/a/chromium npm test con un Chromium ya
// presente; AINE_E2E_ROUTE=1 sirve por interceptación sin red local.)
import { scenarios } from './aine.e2e.mjs';
import { startServer } from './helpers.mjs';

let chromium = null;
for (const pkg of ['playwright-core', 'playwright']) {
  try { ({ chromium } = await import(pkg)); break; } catch { /* sigue */ }
}
if (!chromium) {
  console.log('E2E saltado: Playwright no está instalado ' +
    '(cd tests/e2e && npm install). La suite queda lista; ' +
    'los tests de Node no se ven afectados.');
  process.exit(0);
}

const { baseURL, close } = await startServer();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.AINE_E2E_EXECUTABLE || undefined,
    args: ['--no-sandbox'] });
} catch (e) {
  console.log(`E2E saltado: no se pudo lanzar Chromium (${e.message.split('\n')[0]}). ` +
    'Instala el navegador con «npx playwright-core install chromium» o ' +
    'apunta AINE_E2E_EXECUTABLE a un Chromium presente.');
  close();
  process.exit(0);
}

let pass = 0, fail = 0, skipped = 0;
for (const [name, fn] of scenarios) {
  try {
    const note = await fn(browser, baseURL);
    if (typeof note === 'string' && note.startsWith('saltado')) {
      skipped++; console.log(`- ${name}: ${note}`);
    } else { pass++; console.log(`✔ ${name}`); }
  } catch (e) {
    fail++; console.log(`✖ ${name}\n  ${e.message.split('\n').join('\n  ')}`);
  }
}
await browser.close();
close();
console.log(`E2E: ${pass} en verde, ${fail} en rojo, ${skipped} saltados ` +
  `de ${scenarios.length}.`);
process.exit(fail ? 1 : 0);
