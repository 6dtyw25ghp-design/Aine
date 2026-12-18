import { MERGE_COLLECTIONS } from './model.js';

// Cifrado de extremo a extremo opcional (v11 Fase 3.3), apagado por
// defecto. Solo afecta a lo que sube a Supabase: en este aparato los
// datos siguen en claro bajo aine-data-v1, como siempre.
//
// La frase de cifrado es distinta de la contraseña de la cuenta (esa
// llega al servidor de Auth; esta no sale del aparato). De la frase se
// deriva la clave con PBKDF2-SHA256 (600.000 iteraciones) y el estado
// se cifra con AES-GCM-256: en la nube va {v:1, salt, iv, ct, iter}.
// El código de recuperación no cifra una segunda copia del estado
// (quedaría vieja al siguiente guardado): cifra la frase, en `rec`;
// con el código se recupera la frase y con la frase se abre el estado.
// Re-cifrar con la misma frase conserva `rec`, así que el código
// sigue valiendo. Sin frase ni código no hay forma de recuperar lo de
// la nube: ni Áine ni quien administra el proyecto pueden abrirlo.
export const PBKDF2_ITERATIONS = 600000;
// Cotas al abrir un sobre (v12 Fase 1.5): un iter manipulado no puede
// ni debilitar la clave (mínimo) ni colgar el aparato (máximo).
export const MIN_ITERATIONS = 100000;
export const MAX_ITERATIONS = 2000000;

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('Este aparato no ofrece WebCrypto: no se puede cifrar.');
  return s;
};
const b64 = bytes => {
  let bin = '';
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 0x8000)
    bin += String.fromCharCode(...view.subarray(i, i + 0x8000));
  return btoa(bin);
};
const unb64 = text => {
  const bin = atob(String(text || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const randomBytes = n => globalThis.crypto.getRandomValues(new Uint8Array(n));

export const isEncryptedData = data => !!data && typeof data === 'object' &&
  !Array.isArray(data) && data.v === 1 &&
  typeof data.salt === 'string' && typeof data.iv === 'string' &&
  typeof data.ct === 'string' && !('movements' in data) && !('accounts' in data);

// Código de recuperación legible: 24 caracteres sin ambiguos (0/O, 1/I).
export function generateRecoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(24);
  const chars = [...bytes].map(b => alphabet[b % alphabet.length]).join('');
  return chars.match(/.{4}/g).join('-');
}
const normalizeSecret = (secret, norm = 1) => {
  const text = String(secret ?? '').trim();
  return norm === 1 ? text.normalize('NFKC') : text;
};
export const MIN_PASSPHRASE = 12;
const PASSPHRASE_WORDS = ['alba','arena','barco','brisa','campo','cielo','cobre','coral','duna','faro','flor','fuente','gato','hierro','isla','jardin','lago','luna','marea','monte','nube','olivo','piedra','playa','puente','rio','roble','sal','sierra','sol','tierra','torre','valle','velero','viento','zumo','aceite','almendra','azahar','bosque','calma','canela','cedro','clavel','desierto','espejo','estrella','fragua','granada','huerto','limon','marfil','niebla','naranja','orilla','palmera','perla','pino','plaza','prado','romero','sendero','trigo','uva'];
export function generatePassphrase(words = 5) {
  const out = [];
  while (out.length < words) {
    const b = randomBytes(1)[0];
    if (b < 192) out.push(PASSPHRASE_WORDS[b % PASSPHRASE_WORDS.length]);
  }
  return out.join(' ');
}
export function passphraseStrength(passphrase) {
  const text = normalizeSecret(passphrase);
  if (!text) return 0;
  let score = text.length >= MIN_PASSPHRASE ? 1 : 0;
  if (text.length >= 20) score++;
  if (text.trim().split(/\s+/).length >= 4) score++;
  if (/[^\p{L}\s]/u.test(text) || /\d/.test(text)) score++;
  return Math.min(4, score);
}

async function deriveKey(secret, salt, iterations, norm = 1) {
  const material = await subtle().importKey('raw',
    new TextEncoder().encode(normalizeSecret(secret, norm)), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
// AAD (v12 Fase 1.5): versión e iteraciones autenticadas en los sobres
// nuevos (aad:1); manipularlas rompe el descifrado. Los sobres antiguos
// sin aad se abren como antes, sin AAD.
const aadFor = (v, iter) => new TextEncoder().encode(`aine-e2e-v${v}:${iter}`);
async function encryptText(text, secret) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = await deriveKey(secret, salt, PBKDF2_ITERATIONS, 1);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: aadFor(1, PBKDF2_ITERATIONS) }, key,
    new TextEncoder().encode(text));
  return { salt: b64(salt), iv: b64(iv), ct: b64(ct), iter: PBKDF2_ITERATIONS, aad: 1, norm: 1 };
}
async function decryptText(box, secret) {
  const iterations = Number(box.iter) || PBKDF2_ITERATIONS;
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS)
    throw new Error('Sobre cifrado con iteraciones fuera de rango: no abre tus datos.');
  const key = await deriveKey(secret, unb64(box.salt), iterations, box.norm === 1 ? 1 : 0);
  const params = { name: 'AES-GCM', iv: unb64(box.iv) };
  if (box.aad) params.additionalData = aadFor(box.v || 1, iterations);
  const plain = await subtle().decrypt(params, key, unb64(box.ct));
  return new TextDecoder().decode(plain);
}

// Sesión de cifrado (v12 Fase 1.5): la clave se deriva UNA vez por
// sesión (PBKDF2 600k es caro en el móvil) y cada subida usa un IV
// nuevo con la misma sal. La sesión vive solo en memoria.
export async function createE2ESession(passphrase, envelope = null) {
  if (!normalizeSecret(passphrase))
    throw new Error('Pon una frase de cifrado: sin ella no se puede cifrar.');
  const salt = envelope?.salt ? unb64(envelope.salt) : randomBytes(16);
  const iter = envelope?.iter || PBKDF2_ITERATIONS;
  if (iter < MIN_ITERATIONS || iter > MAX_ITERATIONS)
    throw new Error('Sobre cifrado con iteraciones fuera de rango: no abre tus datos.');
  const key = await deriveKey(passphrase, salt, iter, 1);
  const legacyKey = envelope?.norm !== 1 && normalizeSecret(passphrase, 0) !== normalizeSecret(passphrase, 1)
    ? await deriveKey(passphrase, salt, iter, 0) : null;
  return { key, legacyKey, salt: b64(salt), iter, norm: 1,
    passphrase: normalizeSecret(passphrase), rec: envelope?.rec || null };
}
// Payloads de tombstones del ledger: contexto criptográfico separado
// del snapshot. El sobre de snapshot y su AAD histórica no cambian.
const LEDGER_BATCH_PURPOSE = 'aine-ledger-batch-v1';
const ledgerBatchContext = ({ userId, accountEpoch, batchId }) => {
  if (typeof userId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId))
    throw new Error('Contexto de lote inválido: user_id debe ser UUID.');
  if (!Number.isSafeInteger(accountEpoch) || accountEpoch < 1)
    throw new Error('Contexto de lote inválido: epoch fuera de rango.');
  if (typeof batchId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(batchId))
    throw new Error('Contexto de lote inválido: batch_id debe ser UUID.');
  return new TextEncoder().encode(
    `aine-e2e-ledger-batch-v1:${userId.toLowerCase()}:${accountEpoch}:${batchId.toLowerCase()}:${LEDGER_BATCH_PURPOSE}`);
};

// PostgreSQL jsonb rechaza \u0000 y surrogados sueltos: un id así no
// puede viajar en un batch en claro y al cifrarlo TextEncoder lo
// alteraría (U+FFFD), dejando un tombstone que ya no nombra su fila.
function jsonbTextRejected(value) {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code === 0) return true;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) return true;
  }
  return false;
}

// Normalización determinista: una eliminación por (colección, id), con
// la marca causal más reciente. No se inventan nombres de colección aquí;
// la capa de modelo valida que c pertenezca a sus colecciones conocidas.
export function normalizeLedgerTombstones(tombstones) {
  if (!Array.isArray(tombstones))
    throw new Error('Un lote ledger debe ser un array de tombstones.');
  const byKey = new Map();
  for (const item of tombstones) {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        Object.keys(item).sort().join(',') !== 'at,c,id' ||
        typeof item.c !== 'string' || !MERGE_COLLECTIONS.includes(item.c) ||
        typeof item.id !== 'string' || !item.id.trim() || item.id.length > 512 ||
        jsonbTextRejected(item.id) ||
        !Number.isSafeInteger(item.at) || item.at <= 0)
      throw new Error('Tombstone inválido: se esperan exactamente c, id y at.');
    const key = JSON.stringify([item.c, item.id]);
    const old = byKey.get(key);
    if (!old || item.at > old.at) byKey.set(key, { c: item.c, id: item.id, at: item.at });
  }
  return [...byKey.values()].sort((a, b) =>
    a.c < b.c ? -1 : a.c > b.c ? 1 :
      a.id < b.id ? -1 : a.id > b.id ? 1 : a.at - b.at);
}

/**
 * Cifra un lote inmutable. El llamante debe persistir el sobre devuelto
 * junto con batch_id antes de enviar el commit y reutilizarlo en retries.
 */
export async function encryptLedgerBatch(session, tombstones, context) {
  if (!session?.key || !session?.salt || !Number.isSafeInteger(session.iter))
    throw new Error('Sesión E2E bloqueada: no se puede cifrar el lote.');
  const normalized = normalizeLedgerTombstones(tombstones);
  const iv = randomBytes(12);
  const aad = ledgerBatchContext(context);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: aad }, session.key,
    new TextEncoder().encode(JSON.stringify(normalized)));
  return {
    v: 1, purpose: LEDGER_BATCH_PURPOSE, salt: session.salt,
    iv: b64(iv), ct: b64(ct), iter: session.iter, aad: 2,
  };
}

/**
 * Descifra solo sobres ledger-batch y exige el mismo contexto exacto.
 * No hay fallback a snapshot ni a texto plano.
 */
export async function decryptLedgerBatch(session, envelope, context) {
  if (!session?.key || !session?.salt || !Number.isSafeInteger(session.iter))
    throw new Error('Sesión E2E bloqueada: no se puede descifrar el lote.');
  if (!envelope || typeof envelope !== 'object' ||
      envelope.v !== 1 || envelope.purpose !== LEDGER_BATCH_PURPOSE ||
      envelope.aad !== 2 || typeof envelope.salt !== 'string' ||
      typeof envelope.iv !== 'string' || typeof envelope.ct !== 'string' ||
      envelope.iter !== session.iter || envelope.salt !== session.salt)
    throw new Error('Sobre ledger inválido o incompatible con la sesión.');
  const plain = await subtle().decrypt({
    name: 'AES-GCM', iv: unb64(envelope.iv),
    additionalData: ledgerBatchContext(context),
  }, session.legacyKey || session.key, unb64(envelope.ct));
  return normalizeLedgerTombstones(JSON.parse(new TextDecoder().decode(plain)));
}

export async function encryptWithSession(session, state, recoveryCode = null) {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: aadFor(1, session.iter) }, session.key,
    new TextEncoder().encode(JSON.stringify(state)));
  const envelope = { v: 1, salt: session.salt, iv: b64(iv), ct: b64(ct),
    iter: session.iter, aad: 1, norm: 1 };
  if (recoveryCode)
    envelope.rec = await encryptText(session.passphrase, recoveryCode);
  else if (session.rec) envelope.rec = session.rec;
  session.rec = envelope.rec || null;
  return envelope;
}

// Cifra el estado con la frase. Si se pasa código de recuperación, se
// genera `rec` (la frase cifrada con el código). Si se pasa el sobre
// anterior y no hay código nuevo, `rec` se conserva tal cual.
export async function encryptState(state, passphrase, recoveryCode = null, previous = null) {
  if (!normalizeSecret(passphrase))
    throw new Error('Pon una frase de cifrado: sin ella no se puede cifrar.');
  const box = await encryptText(JSON.stringify(state), passphrase);
  const envelope = /** @type {any} */ ({ v: 1, ...box });
  if (recoveryCode)
    envelope.rec = await encryptText(normalizeSecret(passphrase), recoveryCode);
  else if (previous?.rec) envelope.rec = previous.rec;
  return envelope;
}

// Abre el sobre con la frase o con el código de recuperación y
// devuelve también la frase (si entró el código, se recupera de `rec`:
// las siguientes subidas cifran con la frase, no con el código).
export async function unlockState(envelope, secret) {
  if (!isEncryptedData(envelope))
    throw new Error('Lo de la nube no es un sobre cifrado de Áine.');
  if (!normalizeSecret(secret))
    throw new Error('Pon tu frase de cifrado o tu código de recuperación.');
  for (const candidate of [...new Set([secret, normalizeSecret(secret)])]) {
    try {
      const state = JSON.parse(await decryptText(envelope, candidate));
      return { state, passphrase: normalizeSecret(candidate),
        session: await createE2ESession(candidate, envelope) };
    } catch { /* prueba variante/código */ }
  }
  if (envelope.rec) {
    try {
      const recovered = await decryptText(envelope.rec, secret);
      let state;
      try { state = JSON.parse(await decryptText(envelope, recovered)); }
      catch { state = JSON.parse(await decryptText(envelope, normalizeSecret(recovered))); }
      const passphrase = normalizeSecret(recovered);
      return { state, passphrase,
        session: await createE2ESession(passphrase, envelope) };
    } catch { /* ni frase ni código */ }
  }
  throw new Error('Esa frase o código no abre tus datos cifrados. Sin la frase ni el código de recuperación no se pueden recuperar los datos de la nube.');
}

export async function decryptState(envelope, secret) {
  return (await unlockState(envelope, secret)).state;
}
