import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri dio el OK a C3 el 2026-12-21. Primero lo ejecutó en
// «Aine pruebas» y después en producción «Aine»; la comprobación
// anónima posterior contra producción devolvió 401 / 42501.
test('v226 C3: schema.sql nace endurecido e idempotente', () => {
  const schema = read('schema.sql');
  for (const marca of [
    'aine_data_data_object',
    "check (jsonb_typeof(data) = 'object')",
    "set search_path = ''",
    'alter table public.aine_data force row level security;',
    'revoke all on table public.aine_data from public, anon;',
    'grant select, insert, update, delete on public.aine_data to authenticated;',
  ]) assert.ok(schema.includes(marca), `schema.sql lleva: ${marca}`);

  // El revoke va antes del grant de sesión: una instalación nueva no
  // debe reabrir anon/public ni depender del orden de Supabase.
  assert.ok(
    schema.indexOf('revoke all on table public.aine_data') <
      schema.indexOf('grant select, insert, update, delete'),
    'revoke anon/public antes que grant authenticated');
  assert.ok(!/grant[^;]*to (anon|public)/i.test(schema),
    'schema.sql no concede nada a anon/public');
});

test('v226/v253 C3: SUPABASE.md documenta producción; C2 pendiente y C5 activado', () => {
  const doc = read('SUPABASE.md');
  for (const marca of [
    'C3 aplicado en producción (2026-12-21)',
    '401',
    '42501',
    'force row level security',
    'revoke all on table public.aine_data from public, anon',
    'aine_data_data_object',
  ]) assert.ok(doc.includes(marca), `SUPABASE.md lleva: ${marca}`);

  const diseno = read('docs/bloque-c-diseno.md');
  assert.match(diseno, /C3[^\n]*activado[^\n]*aine-v226/i);
  assert.match(diseno, /C2[^\n]*sin activar/i);
  assert.match(diseno, /C5[^\n]*activado[^\n]*aine-v253/i);
});

test('v226 versión aine-v267', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v267'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v267'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v267$/m);
});
