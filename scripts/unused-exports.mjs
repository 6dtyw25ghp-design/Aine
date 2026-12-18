// Lista exports de un módulo sin importadores en el resto del repo
// (auditoría v170, 4.4). Uso: node scripts/unused-exports.mjs model.js
// No borra nada: un export puede ser API para tests o para el futuro.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';

const target = process.argv[2] || 'model.js';
const root = process.cwd();
const source = readFileSync(join(root, target), 'utf8');
const names = new Set();
for (const m of source.matchAll(/^export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm))
  names.add(m[1]);
for (const m of source.matchAll(/^export\s*\{([^}]+)\}/gm))
  for (const part of m[1].split(','))
    names.add(part.trim().split(/\s+as\s+/).pop().trim());
names.delete('');

const walk = dir => readdirSync(dir).flatMap(name => {
  if (['node_modules', '.git', 'dist', 'capturas-auditoria'].includes(name)) return [];
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const others = walk(root)
  .filter(f => /\.(js|mjs|html)$/.test(f) && basename(f) !== basename(target))
  .map(f => readFileSync(f, 'utf8')).join('\n');
const unused = [...names].filter(n => !new RegExp(`\\b${n}\\b`).test(others)).sort();
console.log(`${target}: ${names.size} exports, ${unused.length} exports sin importadores`);
for (const n of unused) console.log(`- ${n}`);
