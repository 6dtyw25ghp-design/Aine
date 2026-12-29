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
// v302 A4: verificador seguro de la frase pendiente. Solo guarda una
// constante conocida cifrada con la frase (PBKDF2/AES-GCM, sal e IV
// aleatorios): permite demostrar la frase tras recargar sin guardarla
// y sin reutilizar `rec` a ciegas. Frase errónea => false, nunca sube.
const VERIFIER_PLAIN = 'aine-e2e-verifier-v1';
export const createPassphraseVerifier = passphrase =>
  encryptText(VERIFIER_PLAIN, normalizeSecret(passphrase));
export async function verifyPassphraseVerifier(verifier, passphrase) {
  if (!verifier || typeof verifier !== 'object') return false;
  try {
    return await decryptText(verifier, normalizeSecret(passphrase)) === VERIFIER_PLAIN;
  } catch { return false; }
}
// Recupera la frase desde `rec` con el código de recuperación.
export async function recoverPassphraseFromRec(rec, recoveryCode) {
  const phrase = normalizeSecret(await decryptText(rec,
    String(recoveryCode || '').trim().toUpperCase()));
  if (!phrase) throw new Error('Código de recuperación no válido');
  return phrase;
}
// Lista de 1024 palabras comunes en español, sin tildes ni ambigüedades
// (v202): 6 palabras elegidas al azar = 6 × 10 = 60 bits. La anterior
// (64 palabras × 5 = 30 bits) se etiquetaba «Fuerte» sin serlo. Las
// frases ya creadas siguen abriendo: el sobre, iter y AAD no cambian.
export const PASSPHRASE_WORDS = [
  'alba','gato','pan','casa','calle','madre','cabeza','amor',
  'amar','grande','libro','valle','segundo','atomo','pintura','futbol',
  'arena','perro','queso','piso','avenida','padre','cara','odio',
  'odiar','alto','cuaderno','rio','minuto','molecula','escultura','baloncesto',
  'brisa','caballo','leche','cocina','plaza','hermano','frente','alegria',
  'reir','bajo','lapiz','lago','hora','celula','arquitectura','balonmano',
  'campo','vaca','mantequilla','salon','barrio','hermana','ceja','tristeza',
  'llorar','largo','boligrafo','mar','dia','gen','musica','voleibol',
  'cielo','cerdo','yogur','dormitorio','pueblo','hijo','pestana','miedo',
  'cantar','corto','pluma','oceano','semana','cromosoma','danza','rugby',
  'coral','oveja','nata','pasillo','ciudad','hija','ojo','ira',
  'bailar','ancho','rotulador','isla','mes','proteina','teatro','tenis',
  'duna','cabra','huevo','escalera','aldea','abuelo','nariz','sorpresa',
  'saltar','estrecho','goma','peninsula','siglo','enzima','cine','padel',
  'faro','burro','jamon','puerta','puerto','abuela','mejilla','calma',
  'correr','grueso','regla','cabo','milenio','hormona','literatura','golf',
  'flor','mula','chorizo','ventana','aeropuerto','nieto','boca','paciencia',
  'andar','delgado','compas','golfo','decada','vitamina','poesia','hockey',
  'fuente','gallina','salchicha','balcon','estacion','nieta','labio','prisa',
  'nadar','gordo','escuadra','bahia','lustro','bacteria','novela','patinaje',
  'gallo','morcilla','terraza','metro','tio','lengua','suerte','volar',
  'flaco','carpeta','trimestre','virus','cuento','esqui','jardin','pato',
  'tocino','patio','autobus','tia','barbilla','destino','caer','fuerte',
  'archivador','canal','semestre','hongo','ensayo','snowboard','ganso','panceta',
  'tren','primo','oreja','azar','subir','debil','sobre','delta',
  'bimestre','alga','cronica','surf','luna','cisne','lomo','garaje',
  'tranvia','prima','cuello','fortuna','bajar','duro','sello','desierto',
  'quincena','protozoo','biografia','vela','marea','paloma','solomillo','sotano',
  'taxi','sobrino','hombro','gloria','entrar','blando','carta','oasis',
  'jornada','fosil','retrato','remo','monte','cuervo','chuleta','desvan',
  'bicicleta','sobrina','brazo','honor','salir','suave','postal','selva',
  'tarde','mineral','paisaje','piraguismo','nube','buho','filete','tejado',
  'moto','esposo','codo','verguenza','llegar','aspero','paquete','bosque',
  'noche','roca','bodegon','natacion','olivo','aguila','albondiga','chimenea',
  'coche','esposa','mano','orgullo','partir','liso','telegrama','jungla',
  'madrugada','cristal','mural','atletismo','piedra','halcon','croqueta','pared',
  'camion','marido','dedo','humildad','volver','rugoso','telefono','sabana',
  'mediodia','metal','fresco','maraton','playa','milano','tortilla','suelo',
  'furgoneta','mujer','pulgar','envidia','quedar','caliente','movil','estepa',
  'medianoche','oro','mosaico','triatlon','puente','cernicalo','paella','techo',
  'tractor','hombre','indice','celos','pasar','frio','ordenador','tundra',
  'amanecer','plata','tapiz','ciclismo','golondrina','fabada','columna','remolque',
  'bebe','corazon','gratitud','cruzar','tibio','tableta','glaciar','atardecer',
  'cobre','bordado','motociclismo','roble','vencejo','cocido','viga','caravana',
  'anciano','anular','perdon','girar','templado','teclado','volcan','ocaso',
  'hierro','ceramica','automovilismo','sierra','alondra','lentejas','ladrillo','barco',
  'joven','pecho','venganza','parar','seco','raton','cueva','aluminio',
  'porcelana','boxeo','sol','mirlo','garbanzos','cemento','velero','adulto',
  'espalda','justicia','seguir','mojado','pantalla','gruta','aurora','zinc',
  'vidrio','judo','tierra','zorzal','alubias','madera','lancha','vecino',
  'cintura','libertad','buscar','humedo','impresora','caverna','crepusculo','plomo',
  'bronce','karate','torre','estornino','guisantes','ferry','vecina','cadera',
  'igualdad','encontrar','limpio','escaner','mina','invierno','estano','marmol',
  'taekwondo','gorrion','judias','espejo','crucero','amigo','pierna','fraternidad',
  'perder','sucio','camara','cantera','primavera','niquel','granito','esgrima',
  'pinzon','habas','lampara','avion','amiga','rodilla','democracia','ganar',
  'claro','foto','acantilado','verano','cromo','pizarra','lucha','viento',
  'canario','maiz','silla','helicoptero','jefe','tobillo','tirania','jugar',
  'oscuro','video','enero','titanio','arcilla','halterofilia','loro','arroz',
  'mesa','globo','jefa','pie','monarquia','trabajar','brillante','radio',
  'febrero','mercurio','yeso','gimnasia','cacatua','pasta','sofa','cohete',
  'empleado','talon','republica','descansar','opaco','television','arrecife','marzo',
  'azufre','cal','trampolin','cedro','pavo','macarrones','cama','satelite',
  'empleada','planta','imperio','dormir','transparente','altavoz','laguna','abril',
  'carbono','escalada','clavel','faisan','espaguetis','armario','cliente','hueso',
  'reino','despertar','turbio','auricular','pantano','mayo','oxigeno','alpinismo',
  'perdiz','fideos','comoda','tunel','clienta','musculo','nacion','sonar',
  'rojo','microfono','marisma','junio','hidrogeno','teja','senderismo','estrella',
  'codorniz','pizza','mesilla','carretera','medico','piel','patria','comer',
  'azul','guitarra','salina','julio','nitrogeno','acampada','granada','avutarda',
  'empanada','estanteria','autopista','medica','pelo','bandera','beber','verde',
  'piano','estuario','agosto','calcio','cuero','pesca','huerto','grulla',
  'bocadillo','libreria','rotonda','enfermero','barba','himno','cocinar','amarillo',
  'violin','fiordo','septiembre','sodio','lana','caza','marfil','garza',
  'tostada','escritorio','semaforo','enfermera','bigote','escudo','comprar','naranja',
  'trompeta','cala','octubre','potasio','seda','tiro','niebla','flamenco',
  'galleta','alfombra','acera','maestro','sangre','frontera','vender','rosa',
  'flauta','ensenada','noviembre','magnesio','algodon','arco','orilla','pelicano',
  'bizcocho','cortina','paso','maestra','vena','idioma','pagar','morado',
  'tambor','rada','diciembre','fosforo','lino','dardos','palmera','gaviota',
  'magdalena','persiana','cebra','profesor','arteria','cobrar','violeta','bateria',
  'lunes','silicio','yute','billar','perla','albatros','churro','cojin',
  'farola','profesora','nervio','dialecto','ahorrar','marron','arpa','muelle',
  'martes','cloro','esparto','ajedrez','pino','frailecillo','porra','manta',
  'banco','alumno','cerebro','acento','gastar','gris','clarinete','miercoles',
  'fluor','mimbre','damas','zorro','rosquilla','papelera','alumna','pulmon',
  'palabra','prestar','negro','saxofon','dique','jueves','yodo','corcho',
  'domino','prado','lobo','turron','almohada','abogado','higado','frase',
  'deber','blanco','acordeon','espigon','viernes','bromo','papel','cartas',
  'romero','oso','mazapan','toalla','parque','abogada','estomago','texto',
  'regalar','dorado','armonica','rompeolas','sabado','helio','carton','poker',
  'sendero','lince','polvoron','jabon','mercado','juez','intestino','recibir',
  'plateado','ukelele','paseo','domingo','neon','plastico','mus','trigo',
  'jabali','flan','cepillo','tienda','jueza','vejiga','poema','dar',
  'dulce','banjo','alameda','festivo','argon','brisca','cumbre','ciervo',
  'natillas','peine','farmacia','policia','bazo','tomar','salado','mandolina',
  'bulevar','vispera','radon','resina','tute','cascada','corzo','crema',
  'secador','panaderia','bombero','pancreas','poner','amargo','laud','uranio',
  'cera','cinquillo','gamo','helado','plancha','carniceria','bombera','tiroides',
  'fabula','quitar','acido','viola','callejon','vacaciones','plutonio','miel',
  'oca','muflon','sorbete','lavadora','pescaderia','cartero','garganta','leyenda',
  'abrir','picante','violonchelo','permiso','aceite','parchis','rebeco','granizado',
  'nevera','fruteria','cartera','traquea','mito','cerrar','soso','contrabajo',
  'glorieta','baja','polonio','vinagre','monopolio','marmota','batido','horno',
  'panadero','bronquio','historia','empujar','sabroso','oboe','jubilacion','energia',
  'sal','trivial','ardilla','zumo','microondas','papeleria','panadera','costilla',
  'tirar','rico','fagot','cruce','infancia','fuerza','azucar','scrabble',
  'manglar','castor','limonada','cafetera','ferreteria','carnicero','levantar','pobre',
  'trombon','juventud','masa','harina','crucigrama','nutria','horchata','tostadora',
  'zapateria','pescadero','vertebra','memoria','mover','caro','tuba','viaducto',
  'madurez','peso','levadura','sudoku','vison','cafe','batidora','peluqueria',
  'frutero','clavicula','olvido','encender','barato','corneta','acueducto','vejez',
  'volumen','rompecabezas','comadreja','chocolate','olla','barberia','librero','omoplato',
  'sueno','apagar','gratis','timbal','nacimiento','densidad','puzle','barranco',
  'huron','cacao','sarten','restaurante','zapatero','humero','pesadilla','romper',
  'nuevo','platillo','muerte','presion','marta','cazo','bar','peluquero',
  'cubito','esperanza','arreglar','viejo','maraca','collado','aniversario','temperatura',
  'colina','conejo','bandeja','cafeteria','barbero','deseo','construir','antiguo',
  'pandero','desfiladero','boda','calor','cordillera','liebre','mermelada','plato',
  'hotel','cocinero','femur','voluntad','destruir','moderno','triangulo','funeral',
  'luz','erizo','membrillo','vaso','hostal','camarero','tibia','razon',
  'pintar','xilofono','hoz','sonido','embalse','topo','taza','pension',
  'camarera','perone','locura','dibujar','organo','electricidad','estanque','murcielago',
  'copa','albergue','conductor','rotula','cordura','escribir','feliz','clavecin',
  'quebrada','magnetismo','cubierto','camping','conductora','sabiduria','leer','triste',
  'sintetizador','ladera','gravedad','rata','pimienta','cuchara','museo','piloto',
  'ignorancia','estudiar','alegre','amplificador','orbita','istmo','ballena','pimenton',
  'tenedor','marinero','verdad','aprender','serio','pedal','pico','planeta',
];
export function generatePassphrase(words = 6) {
  const out = [];
  while (out.length < words) {
    // 16 bits aleatorios con máscara de 10: índice uniforme en
    // 0..1023 sin sesgo de módulo ni rechazo.
    const b = randomBytes(2);
    out.push(PASSPHRASE_WORDS[((b[0] << 8) | b[1]) & 0x3ff]);
  }
  return out.join(' ');
}
const PASSPHRASE_WORD_SET = new Set(PASSPHRASE_WORDS);
// Bits estimados (v202): penaliza repeticiones. Palabras de la lista
// cuentan 10 bits por palabra única; palabras ajenas, menos (una frase
// común no es azar uniforme); el resto se estima por caracteres con
// descuento por repetidos. Nada por debajo de 60 bits es «Fuerte».
export function passphraseBits(passphrase) {
  const text = normalizeSecret(passphrase);
  if (!text) return 0;
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length >= 3 && tokens.every(w => /^[\p{L}]{3,}$/u.test(w))) {
    const unique = [...new Set(tokens)];
    const bits = unique.reduce((sum, w) =>
      sum + (PASSPHRASE_WORD_SET.has(w) ? 10 : 6.5), 0)
      + 2 * (tokens.length - unique.length);
    return Math.floor(bits);
  }
  let pool = 0;
  if (/[a-záéíóúñü]/.test(text)) pool += 27;
  if (/[A-ZÁÉÍÓÚÑÜ]/.test(text)) pool += 27;
  if (/\d/.test(text)) pool += 10;
  if (/[^\p{L}\d\s]/u.test(text)) pool += 30;
  if (!pool) pool = 10;
  const chars = [...text.replace(/\s+/g, '')];
  const uniqueChars = new Set(chars).size;
  const effective = uniqueChars + 0.3 * (chars.length - uniqueChars);
  return Math.floor(Math.log2(pool) * effective);
}
export function passphraseStrength(passphrase) {
  const text = normalizeSecret(passphrase);
  if (!text) return 0;
  const bits = passphraseBits(text);
  let score = bits >= 80 ? 4 : bits >= 60 ? 3 : bits >= 45 ? 2 : bits >= 28 ? 1 : 0;
  if (text.length < MIN_PASSPHRASE) score = Math.min(score, 1);
  return score;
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
async function decryptBoxWithKey(box, key) {
  const iterations = Number(box.iter) || PBKDF2_ITERATIONS;
  const params = { name: 'AES-GCM', iv: unb64(box.iv) };
  if (box.aad) params.additionalData = aadFor(box.v || 1, iterations);
  const plain = await subtle().decrypt(params, key, unb64(box.ct));
  return new TextDecoder().decode(plain);
}
async function decryptText(box, secret) {
  const iterations = Number(box.iter) || PBKDF2_ITERATIONS;
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS)
    throw new Error('Sobre cifrado con iteraciones fuera de rango: no abre tus datos.');
  const key = await deriveKey(secret, unb64(box.salt), iterations, box.norm === 1 ? 1 : 0);
  return decryptBoxWithKey(box, key);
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
    envelope.rec = await encryptText(session.passphrase, String(recoveryCode).trim().toUpperCase());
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
    envelope.rec = await encryptText(normalizeSecret(passphrase), String(recoveryCode).trim().toUpperCase());
  else if (previous?.rec) envelope.rec = previous.rec;
  return envelope;
}

// Abre el sobre con la frase o con el código de recuperación y
// devuelve también la frase (si entró el código, se recupera de `rec`:
// las siguientes subidas cifran con la frase, no con el código).
export async function unlockState(envelope, secret, existingSession = null) {
  if (!isEncryptedData(envelope))
    throw new Error('Lo de la nube no es un sobre cifrado de Áine.');
  if (!normalizeSecret(secret))
    throw new Error('Pon tu frase de cifrado o tu código de recuperación.');
  const iterations = Number(envelope.iter) || PBKDF2_ITERATIONS;
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS)
    throw new Error('Sobre cifrado con iteraciones fuera de rango: no abre tus datos.');
  // v251 (P3-25): con sesión viva de la MISMA sal, iteraciones y frase
  // se descifra con su clave: cero derivaciones PBKDF2 por sync. La
  // sesión solo vive en memoria y quien llama la invalida al cambiar
  // de cuenta/frase o cerrar sesión; si la sal cambia, no se reutiliza.
  if (existingSession?.key && existingSession.salt === envelope.salt &&
      existingSession.iter === iterations &&
      existingSession.passphrase === normalizeSecret(secret)) {
    try {
      const key = envelope.norm === 1 ? existingSession.key
        : (existingSession.legacyKey || existingSession.key);
      const state = JSON.parse(await decryptBoxWithKey(envelope, key));
      if (envelope.rec) existingSession.rec = envelope.rec;
      return { state, passphrase: existingSession.passphrase,
        session: existingSession };
    } catch { /* clave que no abre: se deriva de cero abajo */ }
  }
  // Abre derivando UNA vez: la clave que descifra es la de la sesión
  // (antes decryptText derivaba y createE2ESession volvía a derivar).
  const openWith = async candidate => {
    const norm = envelope.norm === 1 ? 1 : 0;
    const key = await deriveKey(candidate, unb64(envelope.salt), iterations, norm);
    const state = JSON.parse(await decryptBoxWithKey(envelope, key));
    const passphrase = normalizeSecret(candidate);
    // Sobre antiguo (norm 0) con normalización distinta: la sesión
    // cifra en norm 1 y conserva la clave vieja como legacyKey.
    const legacy = norm === 0 &&
      normalizeSecret(candidate, 0) !== normalizeSecret(candidate, 1);
    const sessionKey = legacy
      ? await deriveKey(candidate, unb64(envelope.salt), iterations, 1) : key;
    return { state, passphrase, session: { key: sessionKey,
      legacyKey: legacy ? key : null, salt: envelope.salt, iter: iterations,
      norm: 1, passphrase, rec: envelope.rec || null } };
  };
  for (const candidate of [...new Set([secret, normalizeSecret(secret)])]) {
    try { return await openWith(candidate); }
    catch { /* prueba variante/código */ }
  }
  if (envelope.rec) {
    try {
      let recovered;
      try { recovered = await decryptText(envelope.rec, String(secret).trim().toUpperCase()); }
      catch { recovered = await decryptText(envelope.rec, secret); } // v318: códigos viejos tal cual
      try { return await openWith(recovered); }
      catch { return await openWith(normalizeSecret(recovered)); }
    } catch { /* ni frase ni código */ }
  }
  throw new Error('Esa frase o código no abre tus datos cifrados. Sin la frase ni el código de recuperación no se pueden recuperar los datos de la nube.');
}

export async function decryptState(envelope, secret) {
  return (await unlockState(envelope, secret)).state;
}
