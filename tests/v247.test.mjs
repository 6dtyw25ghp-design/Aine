import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSyncClient } from '../sync.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Cuando voy a confirmar el correo la página da
// error 404». Causa: el alta no pasaba redirect_to (la recuperación
// sí), así que el enlace de confirmación caía en la Site URL del
// panel de Supabase; si esa no es la URL pública de Áine, 404. El
// alta pide ahora volver a la página actual, igual que recuperar.
test('v247 el alta pide redirect_to a la página actual', async () => {
  const calls = [];
  const m = new Map();
  const storage = { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v),
    del: k => m.delete(k) };
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    return { ok: true, status: 200,
      text: async () => JSON.stringify({ id: 'u1', email: 'a@b.es' }) };
  };
  const c = createSyncClient({ fetchFn, storage });
  const r = await c.signUp('a@b.es', 'secreta-larga',
    'https://6dtyw25ghp-design.github.io/Aine/');
  assert.equal(r.needsConfirmation, true);
  assert.match(calls.at(-1)[0],
    /\/auth\/v1\/signup\?redirect_to=https%3A%2F%2F6dtyw25ghp-design\.github\.io%2FAine%2F$/);
  // La interfaz pasa origen + ruta actual, como en recuperación.
  assert.match(read('sync-ui.js'),
    /syncClient\.signUp\(email, pass, location\.origin \+ location\.pathname\)/);
  // Y la doc deja la configuración exacta del panel y el síntoma 404.
  const doc = read('SUPABASE.md');
  assert.match(doc, /Site URL\*\*: `https:\/\/6dtyw25ghp-design\.github\.io\/Aine\/`/);
  assert.match(doc, /404/);
});

test('v247 versión aine-v259', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v259'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v259'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v259$/m);
});
