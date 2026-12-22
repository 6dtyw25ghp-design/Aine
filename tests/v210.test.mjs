// v210 · Fase 3 (prompt v207): bloque C preparado sin activar, con
// vigencia revisada tras v208/v209. C1 ya estaba activo desde v205.
// En v226 Adri activó C3 tras probarlo en Aine pruebas y aplicarlo en
// producción. En v227 C5 está en curso: Adri creó él mismo
// .github/workflows/pages.yml con su OK, pero faltan la variable
// AINE_PAGES_ACTIONS=true y Source=GitHub Actions, así que Pages
// sigue sirviendo la raíz de main. C2 sigue sin activar y C4 abierto
// por decisión suya. Estos tests fijan ese estado actual sin borrar
// la cobertura histórica de la preparación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { emptyState, mergeStates } from '../model.js';
import { duplicadosEnEstado, informeDuplicados }
  from '../experimental/bloque-c-propuestas.js';
import { runtimeFiles } from '../scripts/build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v210 C2: el informe distingue duplicados distintos de idénticos', () => {
  const st = emptyState();
  // Distintos: mismo id, importe y marca diferentes. Hoy mergeStates
  // se queda con el ÚLTIMO del array aunque su marca sea más vieja.
  st.movements = [
    { id: 'm1', amountCents: 100, updatedAt: 2000 },
    { id: 'm1', amountCents: 999, updatedAt: 1000 },
    { id: 'm2', amountCents: 100, updatedAt: 2000 },
    { id: 'm2', amountCents: 100, updatedAt: 2000 },
  ];
  assert.deepEqual(duplicadosEnEstado(st), [
    { c: 'movements', id: 'm1', n: 2, distintos: true,
      sinClave: false, sobrevive: 1 },
    { c: 'movements', id: 'm2', n: 2, distintos: false,
      sinClave: false, sobrevive: 3 },
  ]);
});

test('v210 C2: filas sin clave también colapsan y se informan', () => {
  const st = emptyState();
  // Sin id entran en el Map de mergeStates bajo la clave '' y solo
  // sobrevive la última: el informe de v204 las saltaba.
  st.movements = [
    { amountCents: 100 }, { id: null, amountCents: 200 },
    { id: 'm1', amountCents: 300 },
  ];
  st.bote = [
    { id: 'b1', date: '2026-12-01', amountCents: 5000 },
    { id: 'b2', date: '2026-12-01', amountCents: 5000 },
  ];
  // Id numérico y en texto son la misma clave en mergeStates.
  st.recurring = [{ id: 7 }, { id: '7' }];
  assert.deepEqual(duplicadosEnEstado(st), [
    { c: 'movements', id: '', n: 2, distintos: true,
      sinClave: true, sobrevive: 1 },
    { c: 'bote', id: '2026-12-01', n: 2, distintos: true,
      sinClave: false, sobrevive: 1 },
    { c: 'recurring', id: '7', n: 2, distintos: false,
      sinClave: false, sobrevive: 1 },
  ]);
  assert.deepEqual(informeDuplicados(emptyState(), st).local, []);
  assert.equal(informeDuplicados(emptyState(), st).cloud.length, 3);
});

test('v210 C2 sin activar: mergeStates sigue colapsando sin conflicto', () => {
  // Pin del comportamiento vigente: si algún día se activa C2 con el
  // OK de Adri, este test debe ponerse rojo y actualizarse a propósito.
  const local = emptyState();
  local.movements = [
    { id: 'm1', date: '2026-12-01', amountCents: 100,
      accountId: 'banco', category: 'Comida', title: 'A',
      updatedAt: 2000 },
    { id: 'm1', date: '2026-12-01', amountCents: 999,
      accountId: 'banco', category: 'Comida', title: 'A',
      updatedAt: 1000 },
  ];
  const r = mergeStates(local, emptyState(), 5000);
  assert.equal(r.conflicts.length, 0);
  assert.equal(r.state.movements.length, 1);
  assert.equal(r.state.movements[0].amountCents, 999); // gana el último
  // Ningún módulo de runtime importa la propuesta ni experimental/.
  for (const f of readdirSync(root).filter(f => f.endsWith('.js')))
    assert.ok(!/bloque-c|from\s+['"]\.\/experimental\//.test(read(f)),
      `${f} no importa la propuesta del bloque C`);
  assert.ok(!read('index.html').includes('experimental'));
  assert.ok(!read('sw.js').includes('experimental'));
});

test('v210/v226 C3 activado: schema.sql endurecido, migración y rollback listos', () => {
  const schema = read('schema.sql');
  assert.ok(schema.includes('force row level security'));
  assert.ok(schema.includes('aine_data_data_object'));
  assert.ok(/revoke all on table public\.aine_data from public, anon/.test(schema));
  assert.ok(!/grant[^;]*to (anon|public)/i.test(schema));
  const mig = read('docs/bloque-c-migracion.sql');
  for (const marca of ['begin;', 'commit;',
    'force row level security',
    'revoke all on table public.aine_data from public, anon',
    "jsonb_typeof(data) = 'object'", "set search_path = ''",
    'lock_timeout', 'APLICADO el 2026-12-21'])
    assert.ok(mig.includes(marca), `migración lleva: ${marca}`);
  // La migración no toca el registro ni los grants de authenticated.
  assert.ok(!/grant[^;]*to (anon|public)/i.test(mig));
  assert.ok(!/disable_signup|auth\.users/.test(mig));
  const rollback = read('docs/bloque-c-migracion-rollback.sql');
  for (const marca of ['begin;', 'commit;',
    'no force row level security',
    'drop constraint if exists aine_data_data_object',
    'NO ejecutado'])
    assert.ok(rollback.includes(marca), `rollback lleva: ${marca}`);
  // El rollback no re-concede nada a anon/public: volver atrás no
  // debe dejar la tabla más abierta que antes de C3.
  assert.ok(!/grant[^;]*to (anon|public)/i.test(rollback));
});

test('v210/v227 C5 en curso: workflow creado, Pages aún desde la raíz y dist/ limpio', () => {
  // v227: Adri creó pages.yml en GitHub con su OK (la integración no
  // puede escribir workflows). Hasta poner la variable y cambiar
  // Source, el despliegue se omite y Pages sirve la raíz de main.
  assert.ok(existsSync(new URL('../.github/workflows/pages.yml',
    import.meta.url)), 'el workflow de Pages ya existe');
  assert.deepEqual(
    readdirSync(new URL('../.github/workflows/', import.meta.url))
      .sort(), ['ci.yml', 'pages.yml']);
  const files = runtimeFiles(root);
  for (const fuera of ['schema.sql', 'SUPABASE.md', 'CHANGELOG.md',
    'README.md'])
    assert.ok(!files.includes(fuera), `${fuera} fuera de dist/`);
  assert.ok(files.every(f => !/^(tests|docs|experimental)\//.test(f)),
    'dist/ sin tests/, docs/ ni experimental/');
  for (const dentro of ['index.html', 'sw.js', 'app.js', 'model.js',
    'styles.css', 'ios.css', 'manifest.webmanifest', 'icon-180.png',
    'icon-192.png', 'icon-512.png'])
    assert.ok(files.includes(dentro), `${dentro} dentro de dist/`);
  const wf = read('docs/pages-workflow.yml');
  // Despliegue cerrado: configure, upload y deploy solo con la variable.
  assert.equal(wf.match(/vars\.AINE_PAGES_ACTIONS == 'true'/g).length, 3);
  assert.ok(wf.includes('node scripts/build.mjs dist'));
  // Pasos manuales exactos y en orden seguro en la cabecera.
  const pasos = ['.github/workflows/pages.yml', 'AINE_PAGES_ACTIONS',
    'GitHub Actions', 'Verificar', 'Rollback'];
  const posiciones = pasos.map(p => wf.indexOf(p));
  assert.ok(posiciones.every(p => p >= 0),
    `cabecera del workflow con pasos: ${pasos.join(', ')}`);
  assert.deepEqual([...posiciones].sort((a, b) => a - b), posiciones,
    'los pasos de activación van en orden');
});

test('v210/v226: diseño vigente, C3 activado y OK por punto restante', () => {
  const diseno = read('docs/bloque-c-diseno.md');
  for (const marca of ['preparados sin activar nada en v204', 'C1 activado en aine-v205',
    'no se rehace', 'OK explícito de Adri por punto',
    'normalizeState(cloud.data)', 'Aine pruebas',
    'bloque-c-migracion-rollback.sql', 'C3 activado en aine-v226'])
    assert.ok(diseno.includes(marca), `diseño lleva: ${marca}`);
  // CSP estricta intacta, sin unsafe-inline.
  assert.ok(!read('index.html').includes('unsafe-inline'));
  assert.match(read('constants.js'), /VERSION = 'aine-v248'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v248'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v248$/m);
});
