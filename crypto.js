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
const normalizeSecret = secret => String(secret ?? '').trim();

async function deriveKey(secret, salt, iterations) {
  const material = await subtle().importKey('raw',
    new TextEncoder().encode(normalizeSecret(secret)), 'PBKDF2', false, ['deriveKey']);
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
  const key = await deriveKey(secret, salt, PBKDF2_ITERATIONS);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: aadFor(1, PBKDF2_ITERATIONS) }, key,
    new TextEncoder().encode(text));
  return { salt: b64(salt), iv: b64(iv), ct: b64(ct), iter: PBKDF2_ITERATIONS, aad: 1 };
}
async function decryptText(box, secret) {
  const iterations = Number(box.iter) || PBKDF2_ITERATIONS;
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS)
    throw new Error('Sobre cifrado con iteraciones fuera de rango: no abre tus datos.');
  const key = await deriveKey(secret, unb64(box.salt), iterations);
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
  const key = await deriveKey(passphrase, salt, iter);
  return { key, salt: b64(salt), iter, passphrase: normalizeSecret(passphrase),
    rec: envelope?.rec || null };
}
export async function encryptWithSession(session, state, recoveryCode = null) {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: aadFor(1, session.iter) }, session.key,
    new TextEncoder().encode(JSON.stringify(state)));
  const envelope = { v: 1, salt: session.salt, iv: b64(iv), ct: b64(ct),
    iter: session.iter, aad: 1 };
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
  try {
    const state = JSON.parse(await decryptText(envelope, secret));
    return { state, passphrase: normalizeSecret(secret),
      session: await createE2ESession(secret, envelope) };
  } catch { /* puede ser el código de recuperación: sigue abajo */ }
  if (envelope.rec) {
    try {
      const passphrase = await decryptText(envelope.rec, secret);
      const state = JSON.parse(await decryptText(envelope, passphrase));
      return { state, passphrase,
        session: await createE2ESession(passphrase, envelope) };
    } catch { /* ni frase ni código */ }
  }
  throw new Error('Esa frase o código no abre tus datos cifrados. Sin la frase ni el código de recuperación no se pueden recuperar los datos de la nube.');
}

export async function decryptState(envelope, secret) {
  return (await unlockState(envelope, secret)).state;
}
