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
import { scenarios as appScenarios } from './aine.e2e.mjs';
import { ledgerQueueScenarios } from './ledger-queue.e2e.mjs';
import { ledgerRolloutScenarios } from './ledger-rollout.e2e.mjs';
const scenarios = [...appScenarios, ...ledgerQueueScenarios, ...ledgerRolloutScenarios];
import { startServer } from './helpers.mjs';
import { formatE2EResults, githubErrorAnnotation } from './results.mjs';
import { appendFileSync, writeFileSync } from 'node:fs';

const engineName = process.env.AINE_E2E_BROWSER || 'chromium';
let engine = null;
for (const pkg of ['playwright-core', 'playwright']) {
  try { engine = (await import(pkg))[engineName]; if (engine) break; } catch { /* sigue */ }
}
// En CI el navegador se instala en el paso anterior: si aun así no
// arranca, es un fallo, no un salto verde (v199). En local se sigue
// saltando con aviso, como siempre.
const skipExit = process.env.GITHUB_ACTIONS ? 1 : 0;
if (!engine) {
  console.log('E2E saltado: Playwright no está instalado ' +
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
  console.log(`E2E saltado: no se pudo lanzar ${engineName} (${e.message.split('\n')[0]}). ` +
    `Instala el navegador con «npx playwright-core install ${engineName}» o ` +
    'apunta AINE_E2E_EXECUTABLE a uno presente.');
  close();
  process.exit(skipExit);
}

const results = [];
for (const [name, fn] of scenarios) {
  try {
    const note = await fn(browser, baseURL);
    if (typeof note === 'string' && note.startsWith('saltado')) {
      results.push({ name, status: 'skip', message: note.replace(/^saltado:?\s*/, '') });
      console.log(`- ${name}: ${note}`);
    } else {
      results.push({ name, status: 'pass' });
      console.log(`✔ ${name}`);
    }
  } catch (e) {
    if (e.name === 'Skip') {
      results.push({ name, status: 'skip', message: e.message });
      console.log(`- ${name}: saltado (${e.message})`);
      continue;
    }
    results.push({ name, status: 'fail', message: e.stack || e.message });
    console.log(`✖ ${name}\n  ${e.message.split('\n').join('\n  ')}`);
    // Anotación con escenario y causa: sin esto, un fallo en CI solo
    // se ve como «exit code 1» si no hay acceso a los logs del job.
    if (process.env.GITHUB_ACTIONS) console.log(githubErrorAnnotation(engineName, name, e));
  }
}
await browser.close();
close();
const summary = formatE2EResults(engineName, results);
try {
  writeFileSync(new URL(`./e2e-results-${engineName}.txt`, import.meta.url), summary);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `\n## E2E ${engineName}\n\n\`\`\`\n${summary}\`\`\`\n`);
} catch { /* el diagnóstico nunca debe tapar el resultado real */ }
console.log(summary.trimEnd().split('\n').at(-1));
process.exit(results.some(r => r.status === 'fail') ? 1 : 0);
