// Estado de interfaz agrupado (v196, fase 4 auditoría v192).
// Antes cada pieza vivía en un `let` suelto de app.js y el repintado
// por innerHTML obligaba a perseguirlas una a una. Ahora hay un solo
// objeto `ui` con identidad estable y un único punto de escritura,
// setUI(): parche u función sobre el estado fresco. setUI no repinta:
// quien cambia la UI sigue llamando a render() como hasta ahora, y
// las claves desconocidas fallan en voz alta en vez de crear un campo
// fantasma que nadie lee. Esto es estado de pantalla, nunca datos:
// no se guarda ni se sincroniza (las prefs siguen en store.js).
export const UI_KEYS = Object.freeze([
  'tab', 'pendingScroll', 'calMonth', 'calWeek', 'horaShow', 'finCatKind',
  'finFiltersOpen', 'finFilter', 'finShow', 'finMonth', 'chartSel',
  'prevTabIdx', 'tabScroll', 'pushFrom', 'pushBack', 'popTo',
  'subView', 'subAnim', 'subScroll', 'pushBackSub', 'monthSlide',
  'dayRefreshPending', 'skipTypedOnce',
]);

const defaults = () => ({
  tab: 'hoy',
  pendingScroll: null, // sección destino al cambiar de pestaña
  calMonth: '',
  calWeek: '', // lunes de la vista Semana (v217); '' = semana de hoy
  horaShow: 8,
  finCatKind: 'gasto',
  finFiltersOpen: false, // filtros de Movimientos plegados tras «Filtrar»
  finFilter: { accountId: '', category: '', range: 'mes', pendingOnly: false },
  finShow: 120, // filas de Finanzas pintadas (DOM, no modelo)
  finMonth: '',
  chartSel: null,
  prevTabIdx: null,
  tabScroll: {}, // scroll guardado por pestaña
  pushFrom: null, pushBack: null, popTo: null, // push iOS y vuelta por borde
  subView: null, subAnim: null, subScroll: 0, pushBackSub: null, // subpantalla push
  monthSlide: 0, // -1/1 al cambiar de mes deslizando o con flechas
  dayRefreshPending: false,
  skipTypedOnce: false, // importar/deshacer: no resucitar valores tecleados
});

/**
 * @param {Partial<ReturnType<typeof defaults>>} [initial]
 * @returns {{ ui: ReturnType<typeof defaults>,
 *   setUI: (patch: Partial<ReturnType<typeof defaults>> |
 *     ((ui: ReturnType<typeof defaults>) => Partial<ReturnType<typeof defaults>>)) =>
 *     ReturnType<typeof defaults> }}
 */
/** @type {string[]} */ const TABS = ['hoy', 'calendario', 'finanzas', 'ajustes'];
export function createUIState(initial = {}) {
  // v207: tab inválida (null) y claves iniciales desconocidas fuera.
  for (const key of Object.keys(initial))
    if (!UI_KEYS.includes(key)) throw new Error(`ui inicial: clave desconocida «${key}»`);
  if ('tab' in initial && !TABS.includes(String(initial.tab)))
    throw new Error(`ui inicial: tab no válida «${initial.tab}»`);
  const ui = { ...defaults(), ...initial };
  const setUI = patch => {
    const next = typeof patch === 'function' ? patch(ui) : patch;
    if (!next || typeof next !== 'object' || Array.isArray(next))
      throw new TypeError('setUI: se espera un parche o una función que lo devuelva');
    for (const key of Object.keys(next))
      if (!UI_KEYS.includes(key))
        throw new Error(`setUI: clave de UI desconocida «${key}»`);
    if ('tab' in next && !TABS.includes(String(next.tab)))
      throw new Error(`setUI: tab no válida «${next.tab}»`);
    Object.assign(ui, next);
    return ui;
  };
  return { ui, setUI };
}
