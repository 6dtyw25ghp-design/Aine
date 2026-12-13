/** El espacio de ejemplo nunca escribe en el perfil local ni en sus copias. */
function initialMode() {
  try {
    const pref = window.localStorage.getItem('aine-profile');
    if (pref === 'personal' || pref === 'demo') return pref;
    if (window.localStorage.getItem('aine-data-v1') || window.localStorage.getItem('argent-data-v1')) return 'personal';
  } catch {}
  const startMeta = /** @type {HTMLMetaElement|null} */ (document.querySelector('meta[name="aine-start"]'));
  return startMeta?.content || 'personal';
}
export const demo = initialMode() === 'demo';
export const prefix = demo ? 'ejemplo:' : '';
const memory = new Map();
let disk;
try {disk = window.localStorage;} catch {}
export const ephemeral = !disk;
/** @type {Storage} */
export const vault = {
  getItem: key => disk ? disk.getItem(prefix+key) : memory.get(prefix+key) ?? null,
  setItem: (key,val) => { if (disk) disk.setItem(prefix+key,val); else memory.set(prefix+key,String(val)); },
  removeItem: key => { if (disk) disk.removeItem(prefix+key); else memory.delete(prefix+key); },
  clear() { if (disk) {
    const keys = [];
    for (let i = 0; i < disk.length; i++) { const k = disk.key(i); if (k?.startsWith(prefix)) keys.push(k); }
    keys.forEach(k => disk.removeItem(k));
  } else memory.clear(); },
  get length() {return disk ? disk.length : memory.size},
  key: i => {const name=disk ? disk.key(i) : [...memory.keys()][i];return name?.startsWith(prefix)?name.slice(prefix.length):null;}
};
export function switchProfile(mode) {
  if (!disk) return false;
  if(mode==='reset' && demo){
    const names=Object.keys(disk).filter(k=>k.startsWith(prefix));
    names.forEach(k=>disk.removeItem(k));
    try {indexedDB.deleteDatabase(prefix+'aine-backups')} catch {}
    mode='demo';
  }
  disk.setItem('aine-profile',mode==='demo'?'demo':'personal');
  location.replace(location.pathname);
  return true;
}
export function displayName() {return vault.getItem('aine-display-name') || (demo?'Álex García':'Mi perfil');}
