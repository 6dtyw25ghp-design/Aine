// Helper de tests (Fase 1, Paso 0): lee las fuentes del proyecto sea cual
// sea la disposición (aine-plano en raíz o argent-pwa con js/ y css/) y
// concatena los módulos de interfaz para que ui.test.mjs no dependa de que
// todo viva en app.js. Al extraer un módulo nuevo de app.js entra solo en
// la concatenación; model.js y sync.js quedan fuera porque son capas puras
// con sus propios tests que los importan de verdad.
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const plano = existsSync(new URL('app.js', root));
const jsDir = plano ? '' : 'js/';
const cssPath = plano ? 'styles.css' : 'css/styles.css';

export const readProject = rel => readFileSync(new URL(rel, root), 'utf8');
export const projectFileExists = rel => rel === '.' || existsSync(new URL(rel, root));

// Todos los .js junto a app.js, con su ruta dentro del proyecto, para el
// test que cruza imports reales contra ASSETS del service worker.
const jsNames = readdirSync(plano ? root : new URL('js/', root))
  .filter(name => name.endsWith('.js'))
  .sort();
export const jsSources = jsNames.map(name => ({
  name,
  path: jsDir + name,
  text: readProject(jsDir + name),
}));

// Interfaz concatenada: app.js primero (los slice entre funciones de los
// tests siguen valiendo) y después los módulos extraídos, en orden
// alfabético. boot/theme-boot/sw son arranque y service worker, no UI.
const NOT_UI = ['app.js', 'model.js', 'sync.js', 'boot.js', 'theme-boot.js', 'sw.js'];
const uiNames = ['app.js', ...jsNames.filter(name => !NOT_UI.includes(name))];
export const app = uiNames
  .map(name => jsSources.find(source => source.name === name).text)
  .join('\n');

// v317 Fase 4d: css sigue siendo la sección base de styles.css
// (antes todo el archivo); la capa iOS va tras el banner Fase 4d.
export const css = readProject(cssPath).split('/* ── Fase 4d · capa iOS')[0];
export const html = readProject('index.html');
export const sw = readProject('sw.js');
export const boot = readProject('boot.js');
export const manifest = JSON.parse(readProject('manifest.webmanifest'));
