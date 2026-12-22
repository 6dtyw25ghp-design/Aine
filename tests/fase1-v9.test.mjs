// Fase 1 v9: fiabilidad, privacidad y documentación.
// Cada test reproduce primero el fallo descrito en la auditoría.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, boot, css, projectFileExists, readProject } from './sources.mjs';

const plano = projectFileExists('app.js');
const syncText = readProject(plano ? 'sync.js' : 'js/sync.js');
const sync = await import(plano ? '../sync.js' : '../js/sync.js');
const model = await import(plano ? '../model.js' : '../js/model.js');
const readme = readProject('README.md');
const supabase = readProject('SUPABASE.md');
const changelog = readProject('CHANGELOG.md');

test('1.1 privacidad coherente en README y app, sin «sin servidor/sin cuentas»', () => {
  assert.doesNotMatch(readme, /Sin servidor, sin cuentas/);
  assert.equal((readme.match(/^## Privacidad/gm) || []).length, 1);
  for (const text of [readme, app]) {
    assert.match(text, /sin cuenta/i);
    assert.match(text, /no sale[n]? (de|del) (este )?(aparato|dispositivo)/i);
    assert.match(text, /sin cifrado de extremo a extremo/i);
    assert.match(text, /administra(dor)? (el|del) proyecto/i);
    assert.match(text, /puede leer/i);
  }
  // Borrar nube no borra la cuenta de acceso; v249 (P1-7): eliminarla
  // se hace en la app con «Borrar mi cuenta», no pidiendo al administrador.
  assert.match(app, /no borra tu cuenta de acceso/i);
  assert.match(app, /Borrar mi cuenta/);
  assert.doesNotMatch(app, /pide a quien administra el proyecto que la borre/i);
  assert.match(readme, /no borra la cuenta de acceso/i);
  assert.doesNotMatch(app, /solo tú los ves|solo tu sesión puede leerlos|Cada persona ve solo lo suyo/);
});

test('1.1/1.2 SUPABASE.md y schema.sql reales: PATCH/POST condicionado, CHECK, RLS y grants', () => {
  assert.ok(projectFileExists('schema.sql'), 'schema.sql en la raíz del paquete plano');
  const schema = readProject('schema.sql');
  for (const text of [schema, supabase]) {
    assert.match(text, /pg_column_size\(data\)/);
    assert.match(text, /5242880|5 \* 1024 \* 1024/);
    assert.match(text, /enable row level security/i);
    assert.match(text, /grant select, insert, update, delete on public\.aine_data to authenticated/i);
    assert.match(text, /auth\.uid\(\) = user_id/);
  }
  assert.doesNotMatch(syncText, /on_conflict|merge-duplicates/);
  assert.match(supabase, /PATCH[\s\S]{0,200}updated_at=eq/);
  assert.match(supabase, /POST[\s\S]{0,200}(sin fila|no había fila|insert)/i);
  assert.doesNotMatch(supabase, /on_conflict|merge-duplicates|upsert sobre la PK/);
  // Endurecimiento y crecimiento documentados.
  assert.match(supabase, /desactivar el alta|Allow new users to sign up|captcha/i);
  assert.match(supabase, /385 ?KB/);
  assert.match(supabase, /1,9 ?MB/);
  assert.match(supabase, /sin cifrado de extremo a extremo/i);
});

test('1.2 hash canónico: mismo estado con claves reordenadas no se resube; tamaño medido', () => {
  assert.equal(typeof sync.stateHash, 'function');
  assert.equal(typeof sync.stateBytes, 'function');
  assert.equal(sync.stateHash({ a: 1, b: { c: [1, 2], d: 'ñ' } }),
    sync.stateHash({ b: { d: 'ñ', c: [1, 2] }, a: 1 }));
  assert.notEqual(sync.stateHash({ a: 1 }), sync.stateHash({ a: 2 }));
  assert.ok(sync.stateBytes({ nota: 'ñ' }) > JSON.stringify({ nota: 'ñ' }).length - 1);
  assert.ok(sync.MAX_CLOUD_BYTES <= 5 * 1024 * 1024);
  // La UI de sync compara el hash antes de subir y guarda el último subido.
  assert.match(app, /stateHash\(getState\(\)\)/);
  assert.match(app, /lastSyncedHash/);
});

test('1.3 boot.js sin conexión no borra cachés y el rescate no toca datos', () => {
  assert.match(boot, /navigator\.onLine === false/);
  const offline = boot.indexOf('navigator.onLine === false');
  const borrar = boot.indexOf('caches.delete');
  assert.ok(offline !== -1 && offline < borrar, 'la guarda offline va antes de borrar');
  assert.doesNotMatch(boot, /localStorage\.(removeItem|clear)/);
});

test('1.4 copys: copia dos estados, tipo de cuenta, Dinero huérfano, vibración y Argent', () => {
  // Hoy y Ajustes distinguen nunca exportada de antigua de N días.
  assert.match(app, /Nunca has exportado una copia/);
  assert.match(app, /hace \$\{[^}]*\} días|hace .* días/);
  assert.doesNotMatch(app, /antigua o no has exportado/);
  // Tipo oculto si coincide con el nombre («Efectivo · Efectivo»).
  assert.match(app, /normalizeText\(String\(a\.name\)\.trim\(\)\) !== M\.normalizeText\(M\.ACCOUNT_TYPES\[a\.type\]/);
  // Sin subtítulo huérfano «Dinero» en Finanzas (el de Ajustes es sección).
  assert.doesNotMatch(app, /section-title[^>]*>Dinero</);
  // Vibración solo si la plataforma la tiene.
  assert.match(app, /'vibrate' in navigator/);
  // Sin mención visible a Argent en Muse; queda «Importar copia».
  assert.doesNotMatch(app, /si vienes de Argent en Muse/);
  assert.match(app, /Importar copia/);
});

test('1.4 medidor de almacenamiento: claves Áine, tope medido y avisos 60/80 %', () => {
  assert.match(app, /navigator\.storage\?\.estimate/);
  assert.match(app, /5_000_000|5000000/);
  assert.match(app, /startsWith\('aine-'\)|startsWith\("aine-"\)/);
  assert.match(app, /caracteres/);
  assert.match(app, />= 60/); assert.match(app, />= 80/);
});

test('1.5 colores de gráfica ≥3:1 frente a tarjeta y pista, distintos, oscuro y claro', () => {
  const block = sel => {
    const m = css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}'));
    assert.ok(m, `bloque ${sel}`);
    return Object.fromEntries([...m[1].matchAll(/(--[\w-]+):(#[0-9a-f]{6})/gi)]
      .map(x => [x[1], x[2].toLowerCase()]));
  };
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  for (const vars of [block(':root'), block('html[data-theme="light"]')]) {
    const charts = [1, 3, 4].map(i => vars[`--chart${i}`]); // --chart2 era de la evolución retirada
    assert.ok(charts.every(Boolean), 'los --chart* en uso existen');
    assert.equal(new Set(charts).size, 3, 'sin duplicados');
    for (const c of charts) {
      assert.ok(ratio(c, vars['--surface']) >= 3, `${c} vs tarjeta ${vars['--surface']}: ${ratio(c, vars['--surface']).toFixed(2)}`);
      assert.ok(ratio(c, vars['--surface2']) >= 3, `${c} vs pista ${vars['--surface2']}: ${ratio(c, vars['--surface2']).toFixed(2)}`);
    }
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++)
      assert.ok(ratio(charts[i], charts[j]) >= 1.4,
        `${charts[i]} y ${charts[j]} apenas se distinguen: ${ratio(charts[i], charts[j]).toFixed(2)}`);
  }
});

test('1.6 festivos 2026 contrastados con DOGV y 2028+ estimados en UI', () => {
  // Decreto 100/2025 (DOGV 7-7-2025), calendario laboral CV 2026:
  // 12 festivos nacionales/autonómicos, sin locales.
  assert.deepEqual(Object.keys(model.HOLIDAYS[2026]), [
    '2026-01-01', '2026-01-06', '2026-03-19', '2026-04-03', '2026-04-06',
    '2026-05-01', '2026-06-24', '2026-08-15', '2026-10-09', '2026-10-12',
    '2026-12-08', '2026-12-25',
  ]);
  assert.match(changelog + readProject('CHANGELOG-archive.md'), /2026[\s\S]{0,300}(DOGV|Decreto 100\/2025)/);
  assert.match(app, /y >= 2028[\s\S]{0,160}estimados/);
});
