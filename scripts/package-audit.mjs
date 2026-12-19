// Paquete zip de auditoría sin dependencias (v203 B3): excluye
// node_modules (tests/e2e), dist/, capturas y PNG que no sean los
// iconos de la app, para que el zip no pese megas de ruido.
//   node scripts/package-audit.mjs [salida.zip]
// Zip «stored» (sin compresión): suficiente para auditar y sin deps.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export function shouldIncludeInAudit(path) {
  const p = String(path).replace(/\\/g, '/').replace(/^\.\//, '');
  if (!p || p.startsWith('.git/') || p === '.git') return false;
  if (p.split('/').includes('node_modules')) return false;
  if (p.startsWith('dist/') || p === 'dist') return false;
  if (/(^|\/)capturas/.test(p)) return false;
  if (/e2e-results-.*\.txt$/.test(p)) return false;
  if (p.endsWith('.DS_Store') || /\.zip$/i.test(p)) return false;
  // PNG: solo los iconos que la app sirve (ASSETS/manifest).
  if (/\.png$/i.test(p) && !/(^|\/)icon-[^/]+\.png$/.test(p)) return false;
  return true;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function auditFiles(root) {
  const out = [];
  const walk = dir => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = relative(root, full).replace(/\\/g, '/');
      if (statSync(full).isDirectory()) {
        if (shouldIncludeInAudit(rel + '/x')) walk(full);
      } else if (shouldIncludeInAudit(rel)) out.push(rel);
    }
  };
  walk(root);
  return out;
}

export function buildAuditZip(root) {
  const chunks = [], central = [];
  let offset = 0;
  for (const rel of auditFiles(root)) {
    const data = readFileSync(join(root, rel));
    const name = Buffer.from(rel, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6); // nombres UTF-8
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    chunks.push(local, name, data);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(0x800, 8);
    head.writeUInt32LE(crc, 16);
    head.writeUInt32LE(data.length, 20);
    head.writeUInt32LE(data.length, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(offset, 42);
    central.push(head, name);
    offset += 30 + name.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, end]);
}

if (process.argv[1] && process.argv[1].endsWith('scripts/package-audit.mjs')) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const out = process.argv[2] || join(root, 'aine-auditoria.zip');
  const zip = buildAuditZip(root);
  writeFileSync(out, zip);
  console.log(`zip de auditoría: ${out} (${zip.length} bytes, ` +
    `${auditFiles(root).length} archivos)`);
}
