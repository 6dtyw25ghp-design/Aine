// La versión se lee de constants.js: subirla ya no obliga a editar pruebas.
import { VERSION } from '../constants.js';
export { VERSION };
export const rx = r => new RegExp(r.source.replaceAll('__V__', VERSION), r.flags);
