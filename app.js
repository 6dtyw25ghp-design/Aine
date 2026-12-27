import * as M from './model.js';
import { $, esc, monthName, capFirst, reducedMotion, announce, icon, scrollTopSmooth, currentTranslate, applyGeometry, animateFolds } from './util.js';
import { createStore } from './store.js';
import { createSyncUI } from './sync-ui.js';
import { createSheets } from './sheets.js';
import { createGestures } from './gestures.js';
import { createAmountKeypad } from './keypad.js';
import { createToast } from './toast.js';
import { createDispatch } from './dispatch.js';
import { createViewHoy } from './view-hoy.js';
import { createViewCalendario } from './view-calendario.js';
import { createViewFinanzas } from './view-finanzas.js';
import { createViewAjustes } from './view-ajustes.js';
import { createSheetsDia } from './sheets-dia.js';
import { createSheetsDinero } from './sheets-dinero.js';
import { createSheetsMisc } from './sheets-misc.js';
import { createActions } from './actions.js';
import { VERSION, TAB_ORDER } from './constants.js';
import { createErrorLog, createErrorNoticeGate, gesturesEnabled, setGesturesEnabled } from './diagnostics.js';
import { createUIState } from './ui-state.js'; import { homeModel } from './home-model.js';
import { captureRenderState, restoreTypedValues, restoreFocus,
  scrollAfterPaint, scrollAfterRestore, syncCompactTitle } from './render-restore.js';
// Almacén local (store.js): carga el estado y respalda el texto dañado
// antes que nada, como antes. onLocalChange/notify enlazan tarde con
// sync-ui/toast, que aún no existen; save() solo se llama después.
// `state` es el espejo local del estado del store: toda reasignación
// pasa por setState para que espejo y store digan siempre lo mismo.
const store = createStore({
  onLocalChange: () => syncUI.markLocalChange(),
  notify: (...args) => toast(.../** @type {Parameters<typeof toast>} */ (args)),
  getTab: () => ui.tab,
});
let state = store.getState();
const setState = next => { state = store.setState(next); };
const corrupt = store.corrupt;
let storagePersisted = null; // resultado de navigator.storage.persist()
const { STORE_KEY, LEGACY_STORE_KEY, safeGet, ensureStateShape, save, saveDurable, awaitDurableState, savePrefs, saveAutoBackup, hasLegacyCopy, deleteLegacyCopy,
  getAutoBackups, autoBackupInfo, storageUsage, initAutoBackups } = store;
const errorLog = createErrorLog({ storage: localStorage, version: VERSION });
const recordError = (err, source = '') => errorLog.record(err, source);
const errorNotice = createErrorNoticeGate({ origin: location.origin });
const gesturesOff = () => !gesturesEnabled(localStorage);
// Cuenta y sincronización (sync-ui.js): se crea en el mismo punto del
// arranque que antes; lo que aún no existe (toast, field, hojas) se
// enlaza tarde por inyección, sin capturar estado.
const syncUI = createSyncUI({
  getState: store.getState, setState, save, saveDurable, awaitDurableState, ensureStateShape, saveAutoBackup,
  isCorruptDecisionPending: () => corrupt.decisionPending,
  getTab: () => ui.tab, render,
  toast: (...args) => toast(.../** @type {Parameters<typeof toast>} */ (args)),
  field: (...args) => field(.../** @type {Parameters<typeof field>} */ (args)),
  openSheet: (...args) => openSheet(.../** @type {Parameters<typeof openSheet>} */ (args)),
  closeSheet: (...args) => closeSheet(.../** @type {Parameters<typeof closeSheet>} */ (args)),
  closeSheetIfCurrent: sheetEl => closeSheetIfCurrent(sheetEl),
  clearUndo: (...args) => clearUndo(.../** @type {Parameters<typeof clearUndo>} */ (args)),
  setSkipTypedOnce: value => setUI({ skipTypedOnce: value }),
  // v248: exportar el código de recuperación usa el mismo camino que
  // las copias (sheets-misc, aún sin crear: enlace tardío).
  shareOrDownload: (...args) => extracted.shareOrDownload(...args),
});
const {
  syncClient, scheduleSync, runSync, syncErrorText, openAuthSheet, markImportedState,
  openNewPasswordSheet, openDeleteCloudSheet, openDeleteAccountSheet, openE2ESheet, e2eState,
  syncStatusText, syncAlertState,
  syncMeta, setSyncStatus, bumpSyncGeneration, ledgerObservationText,
} = syncUI;
// --- Adaptadores finos sobre el modelo (sin respaldo: el modelo viaja en
// la misma caché atómica que app.js, así que las ramas «por si falta»
// eran inalcanzables; verificado en la auditoría v54) ---
const localHolidayEntries = () => {
  const lh = state.settings.localHolidays;
  if (Array.isArray(lh)) return lh.map(x => Array.isArray(x) ? [x[0], x[1]] : [x?.date, x?.name]).filter(([d, n]) => d && n);
  return Object.entries(lh || {}).filter(([d, n]) => d && n);
};
const holidayName = date => M.holidayName(date, state.settings);
const holidaysForYear = year =>
  Object.entries(M.holidaysForYear(year, state.settings)).sort((a, b) => a[0].localeCompare(b[0]));
const holidayYearsLoaded = () => [...M.HOLIDAY_YEARS_LOADED];
const vacMode = () => 'naturales'; // v259: la bolsa es de días naturales
const vacUsedCount = year => M.vacUsedCount(state, year);
const categorySummaryRows = (period, kind) =>
  M.categorySummary(state, period, kind).filter(x => x.totalCents > 0);
const renameCategoryEverywhere = (kind, oldName, newName) =>
  M.renameCategory(state, kind, oldName, newName);
const deleteCategoryReassignEverywhere = (kind, name, target) =>
  M.deleteCategoryReassign(state, kind, name, target);
const recurringStart = rec =>
  // Ancla del ciclo everyMonths; recurringStartPeriod es el suelo de vencidos.
  (rec.anchorPeriod || rec.createdAt || Object.keys(rec.paidPeriods || {}).sort()[0] || today()).slice(0, 7);
const freqLabel = rec => {
  const n = Math.max(1, Number(rec.everyMonths) || 1);
  const when = M.isLastDayRecurring(rec) ? 'Último día' : `Día ${rec.day}`;
  return n === 1 ? `${when} de cada mes` : `${when} cada ${n} meses`;
};
// Histórico ligero local de últimas acciones (solo etiquetas y fecha, sin
// cifras): vive en localStorage aparte, no entra en aine-data-v1 ni sync.
const HISTORY_KEY = 'aine-history';
const readHistory = () => {
  try { const rows = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(rows) ? rows.filter(r => r && typeof r.label === 'string').slice(0, 20) : [];
  } catch { return []; }
};
const recordHistory = label => {
  try {
    const rows = [{ at: new Date().toISOString(), label: String(label).slice(0, 120) },
      ...readHistory()].slice(0, 20);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(rows));
  } catch { /* sin sitio: el histórico es opcional */ }
};
const clearHistory = () => {
  try { localStorage.removeItem(HISTORY_KEY); } catch { /* opcional */ }
};
const prefs = store.loadPrefs();
// Estado de interfaz en un solo objeto (v196): setUI() es el único
// punto de escritura; render() sigue siendo explícito.
const { ui, setUI } = createUIState({
  tab: prefs.tab || 'hoy',
  calMonth: M.effectiveToday(new Date(), state.settings.dayCutoffHour || 0).slice(0, 7),
  finMonth: M.effectiveToday(new Date(), state.settings.dayCutoffHour || 0).slice(0, 7),
});
// Háptica diferenciada donde la plataforma la permite: en iPhone web
// navigator.vibrate no existe y no pasa nada (sin fingirla); donde sí
// existe, cada confirmación suena distinto.
const HAPTIC = { tap: 8, ok: [12, 40, 12], info: 8, error: [28, 50, 28], long: 18 };
const vibrate = (kind = 'tap') => {
  if (state.settings.vibration && navigator.vibrate) navigator.vibrate(HAPTIC[kind] ?? 10);
};
const today = () => M.effectiveToday(new Date(), state.settings.dayCutoffHour || 0); // fecha efectiva en toda la app (v13 A/regla 7)
// v286: en madrugada tras turno nocturno, Cerrar/Bote apuntan al día del turno.
const workDate = () => { try { return homeModel(state, new Date(), { holidayName }).work.date || today(); } catch { return today(); } };
// Navegación de meses dentro de años representables: ni 0000 ni 10000.
const clampPeriod = period =>
  !/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || period < '0001-01' ? '0001-01'
  : period > '9999-12' ? '9999-12' : period;
const shiftPeriod = (period, dir) => clampPeriod(dir > 0 ? M.nextPeriod(period) : M.prevPeriod(period));
const fmtSignedEUR = (cents, sign) => cents ? `${sign}${M.fmtEUR(Math.abs(cents))}` : M.fmtEUR(0);
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;
function applyTheme() {
  const pref = prefs.theme || state.settings.theme || 'dark';
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.documentElement.dataset.cal = prefs.calStyle === 'relleno' ? 'relleno' : 'puntos';
  try { if (/** @type {any} */ (navigator).standalone === true || matchMedia('(display-mode: standalone)').matches) document.documentElement.dataset.standalone = '1'; } catch { /* v288: re-marca standalone además de theme-boot; la banda se pinta igual sin ella */ }
  /** @type {HTMLMetaElement} */ (document.querySelector('meta[name="theme-color"]')).content = dark ? '#000000' : '#f2f2f7'; const statusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'); if (statusMeta) /** @type {HTMLMetaElement} */ (statusMeta).content = 'default'; // v286: default en ambos temas, sin degradado iOS
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
// Hojas (sheets.js): escudo anti-ghost-tap y open/close/chain verbatim;
// render y el aviso de refresco se inyectan, sin capturar estado.
const {
  openSheet, closeSheet, closeSheetIfCurrent, openSheetAfterClose, chainSheet, labelGroups,
  armGhostClickShield, bumpChainToken,
} = createSheets({
  render, gesturesOff,
  consumeDayRefresh: () => {
    const pending = ui.dayRefreshPending; setUI({ dayRefreshPending: false }); return pending;
  },
});
// Gestos (gestures.js): barra con cápsula, pulsación larga, filas
// deslizables y swipe de calendario; de sheets solo usa el escudo y
// bumpChainToken, inyectados. La pestaña se lee/escribe sin capturarla.
const {
  renderTabbar, bindLongPress, swipeRow, bindSwipes, bindCalendarSwipe, bindEdgeBack, animatePush, clearPushGhost,
  repositionPill, resetOpenSwipe, isClickSuppressed, closeOpenSwipeOutside,
} = createGestures({
  getTab: () => ui.tab,
  setTab: next => setUI({ tab: next, subView: null }),
  savePrefs, render, openAddMenu: (...args) => openAddMenu(...args),
  openBoteToday: () => openBoteSheet(workDate()), vibrate,
  onRetap: () => ui.subView ? (setUI({ subView: null, subAnim: 'pop' }), render(), true) : false,
  armGhostClickShield, bumpChainToken, gesturesOff,
  onSwipeMonth: (dir, opts) => {
    setUI({ monthSlide: opts?.paged ? 0 : dir,
      calMonth: shiftPeriod(ui.calMonth, dir) });
    render();
    announce(capFirst(monthName(ui.calMonth)));
  },
});
// Toasts + deshacer (toast.js): contexto inyectado, estado siempre
// fresco vía getState/setState; bumpChain invalida encadenados y
// valores tecleados al deshacer, como hacía el código en línea.
const { toast, withUndo, clearUndo, snapshot, pushUndo } = createToast({
  getState: store.getState,
  setState,
  save, render, closeSheet, vibrate,
  bumpChain: () => { bumpChainToken(); setUI({ skipTypedOnce: true }); },
});

// Comandos (dispatch.js, Paso 10): mutación -> save -> render -> undo.
const { dispatch } = createDispatch({ withUndo, save, render, toast,
  onAction: recordHistory, snapshot, setState });

const signField = (label, id, attrs = '') => field(label,
  `<span class="suffix-wrap block"><input id="${esc(id)}" inputmode="decimal" ${attrs}>` +
  `<button type="button" class="sign-btn" data-sign="${esc(id)}" aria-label="Cambiar el signo de ${esc(label)}">±</button></span>`);
const field = (label, inner) => {
  const id = inner.match(/id="([^"]+)"/)?.[1];
  // label es texto plano (se escapa aquí); inner es HTML ya construido.
  return `<div class="field"><label${id ? ` for="${esc(id)}"` : ''}>${esc(label)}</label>${inner}</div>`;
};
const accountOptions = sel => state.accounts.map(a =>
  `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const categoryOptions = (sel, kind = 'gasto') => {
  const cats = M.categoriesFor(state, kind);
  const list = sel && !cats.includes(sel) ? [sel, ...cats] : cats;
  return list.map(c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
};

// Teclado de importe (keypad.js): getState inyectado para los rápidos
// aprendidos, sin capturar el estado.
const { amountKeypadHTML, bindAmountKeypad } = createAmountKeypad({
  getState: store.getState, vibrate,
});
// ---------- Cabecera ----------
const TAB_TITLES = { hoy: 'Hoy', calendario: 'Calendario', finanzas: 'Finanzas', ajustes: 'Ajustes' };
function header(title, { dateLine = '', hoy = false, search = true } = {}) {
  return `<header class="top"><div>${dateLine ? `<p class="date-line">${esc(dateLine)}</p>` : ''}
    <h1${hoy ? ' class="hoy-title"' : ''}>${esc(title)}</h1></div>
    ${search ? `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>` : ''}</header>`;
}
// Vistas por pestaña y hojas de acción (view-*.js, sheets-*.js; Pasos 8
// y 9): factories con un único contexto inyectado. El estado se pide
// fresco con getState(), la navegación con getters/setters y las
// funciones entre módulos con envoltorios tardíos (extracted), para no
// capturar nada ni crear ciclos de imports. El binding de eventos sigue
// en renderInner/acciones, como hasta ahora.
const extracted = {};
// late() solo envuelve funciones entre módulos. Una constante aquí
// (TYPE_LABEL, LEGEND) se indexaría como objeto y daría undefined:
// las constantes viven en constants.js y se importan directamente.
const late = name => (...args) => {
  const fn = extracted[name];
  if (typeof fn !== 'function')
    throw new Error(`late("${name}"): el destino no es una función (${typeof fn}); ` +
      'las constantes se importan de constants.js, no pasan por late().');
  return fn(...args);
};
// nav (abajo) es la vista de lectura/escritura del objeto UI para
// actions.js; cada escritura pasa por setUI (clave validada).
// nav (abajo) lee/escribe el objeto UI vivo vía setUI con
// defineProperties: fromEntries guardaría los descriptores como
// valores y la navegación push/pop dejaría de funcionar (v196).
const appCtx = {
  getState: store.getState, setState, save, saveDurable, awaitDurableState, savePrefs, render, toast,
  dispatch, withUndo, clearUndo, snapshot, pushUndo,
  openSheet, closeSheet, closeSheetIfCurrent, openSheetAfterClose, chainSheet, labelGroups,
  armGhostClickShield, bumpChainToken,
  amountKeypadHTML, bindAmountKeypad, field, signField,
  accountOptions, categoryOptions, header,
  holidayName, holidaysForYear, holidayYearsLoaded, vacMode, vacUsedCount,
  categorySummaryRows, renameCategoryEverywhere,
  deleteCategoryReassignEverywhere, recurringStart, freqLabel,
  vibrate, today, clampPeriod, shiftPeriod, fmtSignedEUR, dias,
  prefs, corrupt, ensureStateShape, STORE_KEY, LEGACY_STORE_KEY, safeGet, hasLegacyCopy, deleteLegacyCopy,
  syncStatusText, syncMeta, openAuthSheet, markImportedState, e2eState, syncAlertState, ledgerObservationText,
  openDeleteCloudSheet, openDeleteAccountSheet, openE2ESheet, runSync,
  setSyncStatus, bumpSyncGeneration,
  getTab: () => ui.tab, setTab: (next, scrollId = null) => setUI({ tab: next, pendingScroll: scrollId, subView: null }), getSubView: () => ui.subView,
  getCalMonth: () => ui.calMonth, setCalMonth: next => setUI({ calMonth: next }), getCalWeek: () => ui.calWeek,
  getHoraShow: () => ui.horaShow,
  getFinMonth: () => ui.finMonth, setFinMonth: next => setUI({ finMonth: next }),
  getFinCatKind: () => ui.finCatKind, getChartSel: () => ui.chartSel,
  getFinFilter: () => ui.finFilter, setFinFilter: next => { setUI({ finFilter: { ...ui.finFilter, ...next } }); },
  getFinFiltersOpen: () => ui.finFiltersOpen,
  getFinShow: () => ui.finShow, swipeRow,
  readHistory, readErrorLog: errorLog.read, exportErrorLog: errorLog.exportText,
  clearErrorLog: errorLog.clear, gesturesOff,
  setGesturesOff: off => setGesturesEnabled(localStorage, !off),
  syncClient, localHolidayEntries, saveAutoBackup, getAutoBackups, autoBackupInfo,
  setMonthSlide: next => setUI({ monthSlide: next }),
  setSkipTypedOnce: next => setUI({ skipTypedOnce: next }),
  getLastExportAt: () => extracted.getLastExportAt(),
  setCatKind: next => setUI({ finCatKind: next }),
  clearHistory,
  nav: Object.defineProperties({}, Object.fromEntries(['tab', 'calMonth', 'calWeek',
    'finMonth', 'finCatKind', 'finFiltersOpen', 'finFilter', 'finShow',
    'horaShow', 'chartSel', 'monthSlide', 'pendingScroll', 'pushFrom',
    'pushBack', 'subView', 'subAnim', 'subScroll', 'pushBackSub', 'popFromX', 'popVelocity']
    .map(key => [key, {
      enumerable: true,
      get: () => ui[key], set: v => setUI({ [key]: v }),
    }]))),
};
// Contexto mínimo por factory (v11 Fase 5.4): cada una recibe solo la
// lista explícita de nombres que desestructura; un test comprueba que
// ninguna recibe el appCtx entero.
// El subconjunto no trae todo AppCtx: cada factory desestructura solo lo
// que pidió, y el test de pickCtx garantiza que todo nombre pedido existe
// en appCtx o en LATE_NAMES (nada llega undefined).
/** @param {string[]} names @returns {import('./types.js').AppCtx} */
const pickCtx = names => /** @type {import('./types.js').AppCtx} */ (
  Object.fromEntries(names.map(n => [n, appCtx[n]])));
const LATE_NAMES = ['pendingItems', 'dayType', 'renderHoy',
  'onboardingCard', 'openSetup', 'dayCell', 'overdueOn', 'monthNav',
  'renderCalendario', 'miniLine', 'weekBars', 'openMonthJump',
  'paymentRow', 'allPaymentsForMonth', 'renderFinanzas', 'renderAjustes',
  'openHoraAdjust', 'openBoteSheet', 'openShiftSheet', 'openCloseDay',
  'openDaySheet', 'openContextMenu', 'openDayContext', 'openTransferSheet',
  'openAddAccount', 'openMovementContext', 'deleteMovement',
  'openMovementSheet', 'openRecurringSheet', 'confirmDeletePayment', 'openPaymentContext',
  'openPaySheet', 'openScheduledSheet', 'openAdjustSheet',
  'openCategoryMenu', 'openDeleteCategory', 'openAddMenu', 'openSearch',
  'shareOrDownload', 'exportBackup', 'exportCSV', 'exportRawText', 'importFromFile',
  'importCsvFromFile', 'restoreAutoBackup'];
for (const name of LATE_NAMES) appCtx[name] = late(name);
Object.assign(extracted,
  createViewHoy(pickCtx('getState save dispatch render toast openSheet closeSheet header holidayName today fmtSignedEUR prefs corrupt safeGet setTab setFinMonth openBoteSheet openDaySheet syncClient swipeRow syncAlertState syncStatusText'.split(' '))),
  createViewCalendario(pickCtx('getState render openSheet closeSheet field header holidaysForYear vacMode vacUsedCount today clampPeriod dias getCalMonth setCalMonth getHoraShow getChartSel setMonthSlide shiftPeriod dayCell getSubView prefs holidayName getCalWeek'.split(' '))),
  createViewFinanzas(pickCtx('getState header categorySummaryRows freqLabel today fmtSignedEUR dias getFinMonth getFinCatKind monthNav getFinFilter swipeRow getFinShow getFinFiltersOpen getChartSel'.split(' '))),
  createViewAjustes(pickCtx('getState prefs field header holidayYearsLoaded vacMode today dias corrupt safeGet hasLegacyCopy syncStatusText syncClient localHolidayEntries readHistory readErrorLog gesturesOff autoBackupInfo e2eState ledgerObservationText getSubView'.split(' '))),
  createSheetsDia(pickCtx('getState toast dispatch openSheet closeSheet chainSheet amountKeypadHTML bindAmountKeypad field signField accountOptions categoryOptions holidayName vibrate today dayType'.split(' '))),
  createSheetsDinero(pickCtx('getState toast dispatch openSheet closeSheet openSheetAfterClose amountKeypadHTML bindAmountKeypad field signField accountOptions categoryOptions renameCategoryEverywhere deleteCategoryReassignEverywhere recurringStart today getFinMonth openBoteSheet openContextMenu prefs savePrefs'.split(' '))),
  createSheetsMisc(pickCtx('getState setState save saveDurable render toast snapshot pushUndo dispatch markImportedState accountOptions categoryOptions openSheet closeSheet closeSheetIfCurrent chainSheet holidayName freqLabel today dias corrupt safeGet saveAutoBackup getAutoBackups getTab setTab setCalMonth setCatKind setSkipTypedOnce openHoraAdjust openBoteSheet openShiftSheet openCloseDay openDaySheet openTransferSheet openMovementSheet openRecurringSheet openScheduledSheet'.split(' '))));
// Al arrancar, no al primer toque: cada entrada late() debe resolver a
// una función de verdad; si un módulo deja de exportarla, error claro.
for (const name of LATE_NAMES)
  if (typeof extracted[name] !== 'function')
    throw new Error(`late("${name}"): el destino no es una función (${typeof extracted[name]}); ` +
      'las constantes se importan de constants.js, no pasan por late().');
const {
  pendingItems, renderHoy, openSetup, renderCalendario,
  openMonthJump, renderFinanzas, renderAjustes, openHoraAdjust,
  openBoteSheet, openShiftSheet, openCloseDay, openDaySheet,
  openDayContext, openContextMenu, openTransferSheet, openAddAccount, openMovementContext,
  deleteMovement, openMovementSheet, openRecurringSheet,
  confirmDeletePayment, openPaymentContext, openPaySheet, openScheduledSheet, openAdjustSheet,
  openCategoryMenu, openDeleteCategory, openAddMenu, openSearch,
  exportBackup, exportCSV, exportRawText, importFromFile, importCsvFromFile, restoreAutoBackup,
} = extracted;
// ---------- Render y acciones ----------
let rescueShown = false;
function showRescue(err) {
  if (rescueShown) return;
  rescueShown = true;
  const app = $('#app');
  if (!app) return;
  app.innerHTML = `<section class="card alert-card mt-24"><h2>Áine ha tropezado</h2>
    <p class="muted">Algo ha fallado al pintar la pantalla. Tus datos guardados no se han tocado:
    exporta el texto crudo tal cual está en este aparato o recarga la app.</p>
    <div class="btn-row"><button class="btn" id="rescue-export">Exportar datos crudos</button>
    <button class="btn secondary" id="rescue-reload">Recargar</button></div>
    ${err?.message ? `<p class="muted small mt-12">${esc(err.message)}</p>` : ''}</section>`;
  $('#rescue-reload', app).onclick = () => location.reload();
  $('#rescue-export', app).onclick = () =>
    exportRawText(safeGet(STORE_KEY) || safeGet(LEGACY_STORE_KEY) || corrupt.raw || '', `aine-datos-crudos-${today()}.json`);
}
function render() {
  // Clickjacking (v203 B5): boot.js ya pintó el aviso de marco.
  if (/** @type {import('./types.js').AineWindow} */ (window).__aineFramed) return;
  try { renderInner(); rescueShown = false; /** @type {import('./types.js').AineWindow} */ (window).__aineBooted = true; clearTimeout(/** @type {import('./types.js').AineWindow} */ (window).__aineBootTimer); }
  catch (err) { console.error(err); recordError(err, 'render'); showRescue(err); }
}
function renderInner() {
  const ae = /** @type {HTMLElement|null} */ (document.activeElement);
  const prevTabForScroll = ui.prevTabIdx;
  // Foco, valores tecleados y scroll: foto antes de repintar
  // (render-restore.js); importar/deshacer no resucita valores.
  const snapshot = captureRenderState({ activeElement: ae, app: $('#app'),
    scrollY: window.scrollY, skipTyped: ui.skipTypedOnce });
  if (ui.skipTypedOnce) setUI({ skipTypedOnce: false });
  applyTheme();
  document.body.classList.toggle('welcome-open', !state.onboarded);
  const app = $('#app');
  const samePage = ui.prevTabIdx === TAB_ORDER.indexOf(ui.tab);
  const prevSeg = samePage ? [...app.querySelectorAll('.segmented')].map(seg =>
    [...seg.querySelectorAll('button')].findIndex(b => b.classList.contains('active'))) : [];
  // Posición visual de cada pastilla: repintar a mitad de muelle continúa
  // desde donde se ve, no desde la opción anterior.
  const prevSwitch = samePage ? Object.fromEntries([...app.querySelectorAll('.switch[data-action]')].map(sw => [sw.dataset.action, sw.classList.contains('on')])) : {};
  const prevSegX = samePage ? [...app.querySelectorAll('.segmented')].map(seg => {
    const thumb = seg.querySelector('.seg-thumb');
    return thumb ? currentTranslate(thumb).x : null;
  }) : [];
  const tabIdx = TAB_ORDER.indexOf(ui.tab);
  const tabDir = ui.prevTabIdx === null || ui.prevTabIdx === tabIdx ? 0 : tabIdx > ui.prevTabIdx ? 1 : -1; // dirección, ya no clase de animación (v224)
  if (ui.prevTabIdx !== null && ui.prevTabIdx !== tabIdx)
    ui.tabScroll[TAB_ORDER[ui.prevTabIdx]] = snapshot.scrollY;
  setUI({ prevTabIdx: tabIdx });
  setUI({ monthSlide: 0 }); // v224: mes instantáneo, sin clase de entrada
  // Push/pop iOS: clon visual de la saliente para el paralaje −30%.
  const pushAnim = !reducedMotion() && ((ui.pushFrom || ui.popTo) && tabDir ? (ui.popTo ? 'pop' : 'push') : ui.subAnim);
  const outgoing = pushAnim ? app.firstElementChild?.cloneNode(true) : null;
  if (outgoing) outgoing.dataset.scrollY = String(Math.round(window.scrollY));
  if (ui.tab !== 'finanzas') setUI({ pushBack: null });
  const cb = $('#compact-bar');
  const SUB_TITLES = { dinero: 'Dinero', turnos: 'Turnos y bote', apariencia: 'Apariencia', datos: 'Datos y copia', cuenta: 'Cuenta y sincronización', avanzado: 'Avanzado' };
  if (cb) cb.innerHTML = ui.subView
    ? `<button type="button" class="cb-back" data-action="pop-view" aria-label="Volver a Ajustes">${icon('chevL')}Ajustes</button><span class="cb-title">${esc(SUB_TITLES[ui.subView] || 'Ajustes')}</span><span class="cb-spacer"></span>`
    : `<button type="button" class="cb-title" aria-label="${TAB_TITLES[ui.tab]}. Volver arriba">${TAB_TITLES[ui.tab]}</button>${
    ui.tab === 'ajustes' ? '' : `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>`}`;
  app.innerHTML = `<div class="page">${ // v224: página instantánea, sin cascada ni slide
    ui.tab === 'hoy' ? renderHoy()
    : ui.tab === 'calendario' ? renderCalendario()
    : ui.tab === 'finanzas' ? renderFinanzas()
    : renderAjustes()}</div>`;
  scrollAfterPaint({ window, requestAnimationFrame,
    tabChanged: !!tabDir, tabScrollY: ui.tabScroll[ui.tab] || 0,
    subAnim: ui.subAnim, subScroll: ui.subScroll });
  setUI({ pushFrom: null, popTo: null, subAnim: null });
  if (ui.pushBack && ui.tab === 'finanzas') bindEdgeBack(app, (o = {}) => { setUI({ popTo: ui.pushBack, pushBack: null, tab: ui.pushBack, subView: ui.pushBackSub, pushBackSub: null, popFromX: o.fromX || 0, popVelocity: o.velocity || 0 }); savePrefs(); render(); });
  else if (ui.subView) bindEdgeBack(app, (o = {}) => { setUI({ subView: null, subAnim: 'pop', popFromX: o.fromX || 0, popVelocity: o.velocity || 0 }); render(); });
  else bindEdgeBack(app, null); // v291: sin atrás, sin handler obsoleto
  applyGeometry(app);
  document.title = `${TAB_TITLES[ui.tab]} · Áine`;
  resetOpenSwipe(); // las filas abiertas eran del DOM anterior
  restoreTypedValues({ document, app, typed: snapshot.typed });
  renderTabbar();
  bindSwipes(app);
  if (ui.tab === 'calendario') bindCalendarSwipe(app);
  app.querySelectorAll('[data-action="day"]').forEach(el => {
    bindLongPress(el, () => openDayContext(el.dataset.date));
  });
  app.querySelectorAll('[data-action="movement"]').forEach(el => {
    bindLongPress(el, () => openMovementContext(el.dataset.id));
  });
  app.querySelectorAll('[data-action="edit-payment"][data-period]').forEach(el => {
    if (el.dataset.period) bindLongPress(el, () =>
      openPaymentContext(el.dataset.type, el.dataset.id, el.dataset.period));
  });
  restoreFocus({ document, app, snapshot, hasSheet: !!$('.sheet') });
  // Segmentados: pastilla que desliza con muelle desde la opción anterior.
  app.querySelectorAll('.segmented').forEach((seg, si) => {
    const btns = [...seg.querySelectorAll('button')];
    const cur = btns.findIndex(b => b.classList.contains('active'));
    if (cur < 0 || btns.length < 2) return;
    const thumb = document.createElement('span');
    thumb.className = 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
    seg.prepend(thumb);
    thumb.style.width = `calc((100% - 4px) / ${btns.length})`;
    const from = prevSeg[si] >= 0 && prevSeg[si] < btns.length && prevSeg[si] !== cur ? prevSeg[si] : cur;
    thumb.style.transition = 'none';
    thumb.style.transform = prevSegX[si] !== null && prevSegX[si] !== undefined
      ? `translate3d(${prevSegX[si]}px,0,0)` : `translateX(${from * 100}%)`;
    requestAnimationFrame(() => requestAnimationFrame(() => { thumb.style.transition = '';
      thumb.style.transform = `translateX(${cur * 100}%)`; }));
  });
  app.querySelectorAll('.switch[data-action]').forEach(sw => { const was = prevSwitch[sw.dataset.action];
    if (was !== undefined && was !== sw.classList.contains('on') && !reducedMotion())
      sw.classList.add(sw.classList.contains('on') ? 'switch-flip-on' : 'switch-flip-off'); });
  scrollAfterRestore({ window, document, snapshot,
    sameTab: prevTabForScroll === tabIdx, pendingScroll: ui.pendingScroll,
    reducedMotion });
  syncCompact(); // v289: en este frame
  if (ui.pendingScroll) setUI({ pendingScroll: null });
  if (pushAnim && outgoing) animatePush(app.firstElementChild, outgoing, pushAnim, { fromX: ui.popFromX, velocity: ui.popVelocity });
  if (ui.popFromX || ui.popVelocity) setUI({ popFromX: 0, popVelocity: 0 }); // v290
  else clearPushGhost();
  labelGroups(app);
  // Estado accesible en segmentados y chips
  app.querySelectorAll('.segmented button, .chip[data-type], .chip[data-v]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.classList.contains('active')));
  });
  const weekFold = $('#week-details', app);
  if (weekFold) weekFold.ontoggle = () => { prefs.weekOpen = weekFold.open; savePrefs(); };
  const yearFold = $('#cal-year-details', app);
  if (yearFold) yearFold.ontoggle = () => { prefs.calYearOpen = yearFold.open; savePrefs(); };
  // v225: plegables fluidos; la semana guarda su estado al tocar,
  // sin esperar a que acabe la animación de cierre.
  animateFolds(app, (det, opening) => {
    if (det.id === 'week-details') { prefs.weekOpen = opening; savePrefs(); }
    if (det.id === 'cal-year-details') { prefs.calYearOpen = opening; savePrefs(); }
  });
  const usage = $('#storage-usage', app);
  if (usage) {
    // Medidor honesto: tope real medido y copias IndexedDB aparte.
    const LIMIT = 5_000_000;
    Promise.all([storageUsage(),
      Promise.resolve(navigator.storage?.persisted?.()).catch(() => null)])
      .then(([u, persisted]) => {
        if (!usage.isConnected) return;
        const pct = Math.round(u.localChars / (u.localLimit > 0 ? u.localLimit : LIMIT) * 100);
        const protegido = persisted === true || storagePersisted === true;
        // La medida sigue siendo en caracteres; a la persona le basta el porcentaje.
        usage.innerHTML = `Tus datos ocupan ${pct < 1 ? 'menos del 1' : 'un ' + pct} % del espacio práctico de este aparato.`
          + (u.idbChars ? ' Las copias automáticas se guardan aparte.' : '')
          + ` Protegidos contra el borrado automático: ${protegido ? 'sí' : 'no'}.`
          + (pct >= 80 ? ' <strong class="text-amber">Ojo: pasa del 80 %; exporta una copia y libera espacio cuanto antes.</strong>'
            : pct >= 60 ? ' <strong class="text-amber">Ojo: pasa del 60 %; conviene exportar una copia.</strong>' : '');
      }).catch(() => {});
  }
}
// Tabla de acciones (actions.js, v11 Fase 5.3): creada una sola vez;
// aquí solo se escucha el clic y se despacha por nombre.
const { actions, handleChange } = createActions(pickCtx((
  'getState savePrefs render toast dispatch nav prefs corrupt today ' +
  'clampPeriod shiftPeriod vacMode vacUsedCount holidayName dias vibrate ' +
  'pendingItems openSheet closeSheet closeSheetIfCurrent openSheetAfterClose openSearch ' +
  'openSetup openAdjustSheet openBoteSheet openCloseDay openDaySheet ' +
  'openShiftSheet openMovementSheet openTransferSheet openAddAccount ' +
  'openRecurringSheet openScheduledSheet openCategoryMenu ' +
  'openDeleteCategory openHoraAdjust openMonthJump openContextMenu ' +
  'openPaymentContext openMovementContext deleteMovement ' +
  'confirmDeletePayment openPaySheet exportBackup exportCSV ' +
  'exportRawText importFromFile importCsvFromFile restoreAutoBackup openAuthSheet ' +
  'openDeleteCloudSheet openDeleteAccountSheet openE2ESheet runSync syncClient setSyncStatus ' +
  'bumpSyncGeneration field clearHistory readErrorLog exportErrorLog clearErrorLog gesturesOff setGesturesOff deleteLegacyCopy').split(' ')));
document.addEventListener('click', e => {
  const target = /** @type {Element} */ (e.target);
  // v280: click fantasma tras swipe/borde no dispara acciones.
  if (isClickSuppressed() && target.closest('[data-action]')) return;
  closeOpenSwipeOutside(target);
  const el = /** @type {HTMLElement|null} */ (target.closest('[data-action]'));
  if (!el) return;
  bumpChainToken();
  const handler = actions[el.dataset.action];
  if (!handler) {
    console.warn(`Acción desconocida: ${el.dataset.action}`);
    return;
  }
  handler(el, e); // e: solo lo usa chart-month (centro más cercano, v194)
});
document.addEventListener('change', handleChange);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { bumpChainToken(); closeSheet(); }
  const target = /** @type {HTMLElement} */ (e.target);
  if (e.key === 'Enter' && target.id === 'new-category') {
    e.preventDefault(); $('[data-action="add-category"]')?.click(); return;
  }
  if (e.key === 'Enter' && ['set-work', 'set-vac', 'set-salary'].includes(target.id)) {
    e.preventDefault(); target.blur(); return; // blur dispara el guardado inmediato
  }
  if (e.key === 'Tab') {
    const sheet = $('.sheet');
    if (!sheet) return;
    const focusables = [.../** @type {NodeListOf<HTMLElement & {disabled?: boolean}>} */ (sheet.querySelectorAll('button,input,select,textarea,summary,[tabindex]'))]
      .filter(el => !el.disabled && el.tabIndex >= 0 &&
        (el.checkVisibility ? el.checkVisibility() : el.offsetParent !== null));
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    const ae = /** @type {HTMLElement|null} */ (document.activeElement);
    if (!sheet.contains(ae) || ae.tabIndex < 0) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && ae === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && ae === last) { e.preventDefault(); first.focus(); }
  }
});
$('#top-edge')?.addEventListener('click', () => scrollTopSmooth()); // v291: toque en barra de estado
$('#compact-bar')?.addEventListener('click', e => {
  if (!e.target.closest('[data-action="search"]') && !e.target.closest('[data-action="pop-view"]')) scrollTopSmooth();
});
// Al rotar o redimensionar, cápsula y pastillas se recolocan sin re-renderizar
// (re-renderizar perdería el estado de una hoja abierta).
let resizeRaf = 0; addEventListener('resize', () => { if (!resizeRaf) resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; repositionPill(); }); });
let compactRaf = 0;
const syncCompact = () => syncCompactTitle({ bar: $('#compact-bar'), head: document.querySelector('header.top'),
  body: document.body, scrollY, reduced: reducedMotion() });
const syncScrolled = () => { if (!compactRaf) compactRaf = requestAnimationFrame(() => { compactRaf = 0; syncCompact(); }); };
addEventListener('scroll', syncScrolled, { passive: true });
syncCompact();
const framed = /** @type {import('./types.js').AineWindow} */ (window).__aineFramed;
if (!framed && !corrupt.decisionPending) save(); // v206: en marco ajeno, solo el aviso: ni save/hash/sync/SW
render();
// Copias automáticas: migrar a IndexedDB al abrir (confirmar y borrar
// el origen); si Ajustes está a la vista, repintar con el resultado.
if (!framed) initAutoBackups().then(() => { state = store.getState(); if (store.consumePrimaryRecovery() || ui.tab === 'ajustes') render(); }).catch(() => {}); // v206: refrescar espejo tras recuperación IndexedDB
const openHashShortcut = () => {
  if (location.hash === '#cerrar-dia') openCloseDay(workDate());
  else if (location.hash === '#bote') openBoteSheet(workDate());
  else return;
  history.replaceState(null, '', location.pathname + location.search);
};
if (!framed) { openHashShortcut(); addEventListener('hashchange', openHashShortcut); }
// Errores globales: pantalla de rescate si la app no llegó a pintar; si ya
// funciona, aviso honesto sin tirar la pantalla que Adri está usando.
addEventListener('error', e => {
  recordError(e.error || new Error(e.message || 'Error de arranque'), e.filename ? `${e.filename}:${e.lineno || ''}` : 'error');
  if (!/** @type {import('./types.js').AineWindow} */ (window).__aineBooted) showRescue(e.error || new Error(e.message || 'Error de arranque'));
  else if (errorNotice.shouldNotify(e)) toast('Algo ha fallado en segundo plano; tus datos guardados no se han tocado.', null, { kind: 'error' });
});
addEventListener('unhandledrejection', e => {
  recordError(e.reason instanceof Error ? e.reason : new Error(String(e.reason || 'Error de arranque')), 'unhandledrejection');
  if (!/** @type {import('./types.js').AineWindow} */ (window).__aineBooted) showRescue(e.reason instanceof Error ? e.reason : new Error(String(e.reason || 'Error de arranque')));
  else if (errorNotice.shouldNotify({ message: e.reason?.message || String(e.reason || '') })) toast('Algo ha fallado en segundo plano; tus datos guardados no se han tocado.', null, { kind: 'error' });
});
// Otra pestaña de Áine guarda: esta se pone al día sin recargar.
addEventListener('storage', e => {
  if (![STORE_KEY, LEGACY_STORE_KEY].includes(e.key) || !e.newValue) return;
  if (e.newValue === JSON.stringify(state)) return;
  try {
    const parsed = JSON.parse(e.newValue);
    const malformed = !parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
      ['accounts','movements','bote','shifts','recurring','scheduled','hora','tombstones']
        .some(k => k in parsed && parsed[k] !== undefined && !Array.isArray(parsed[k])) ||
      ('settings' in parsed && parsed.settings != null &&
        (typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) ||
      ('categories' in parsed && parsed.categories != null &&
        (typeof parsed.categories !== 'object' || Array.isArray(parsed.categories)));
    const future = parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
      (Number(parsed.version) > M.SCHEMA_VERSION ||
       Number(parsed.schemaVersion) > M.SCHEMA_VERSION);
    const { state: next, report } = M.normalizeStateWithReport(parsed);
    if (!next) return;
    if (malformed || future || M.droppedTotal(report) > 0 || report.oversized?.length > 0) {
      // Otra pestaña guardó algo que aquí no se lee entero: no se aplica
      // en silencio; el original queda respaldado y se avisa en Hoy.
      corrupt.raw = e.newValue; corrupt.report = report;
      corrupt.decisionPending = true;
      try {
        corrupt.backupKey = `aine-corrupt-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
        localStorage.setItem(corrupt.backupKey, e.newValue);
      } catch { corrupt.backupKey = null; }
      render();
      toast('Datos de otra pestaña con filas ilegibles: no se ha aplicado nada; revisa el aviso en Hoy.', null, { kind: 'error', duration: 8000 });
      return;
    }
    setState(ensureStateShape(next));
    store.adoptBaseline();
    // Lo guardado en otra pestaña manda: el deshacer de esta apuntaba a un
    // estado anterior a ese guardado y lo habría pisado entero.
    clearUndo();
    corrupt.decisionPending = false; corrupt.raw = null; corrupt.report = null;
    setUI({ skipTypedOnce: true });
    if ($('.sheet')) closeSheet(false, true); // la hoja editaba objetos del estado anterior
    render();
    announce('Datos actualizados desde otra pestaña.');
  } catch { /* texto raro de otra pestaña: se ignora, no se pisa lo de aquí */ }
});
// Si Áine queda abierta de un día para otro (o se reanuda al día siguiente),
// «hoy», el mes en curso y los vencidos se refrescan sin tocar nada.
let lastKnownToday = today();
const refreshIfNewDay = () => {
  const t = today();
  if (t === lastKnownToday) return;
  const prevMonth = lastKnownToday.slice(0, 7);
  lastKnownToday = t;
  setUI({
    ...(ui.calMonth === prevMonth ? { calMonth: t.slice(0, 7) } : {}),
    ...(ui.finMonth === prevMonth ? { finMonth: t.slice(0, 7) } : {}),
    ...($('.sheet') ? { dayRefreshPending: true } : {}),
  });
  if (!$('.sheet')) render();
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
addEventListener('pageshow', refreshIfNewDay);
setInterval(refreshIfNewDay, 60000);
// Pedir almacenamiento persistente: que el sistema no desaloje los datos.
// El resultado se muestra en Ajustes («Almacenamiento protegido: sí/no»).
try { navigator.storage?.persist?.()
  .then(v => { storagePersisted = v === true; }).catch(() => {}); } catch { /* sin persistencia */ }
// v216 M1: en iPhone sin instalar, Safari puede borrar el almacenamiento
// de sitios sin uso; avisar una vez para añadirla a pantalla de inicio.
try {
  const instalada = /** @type {any} */ (navigator).standalone === true ||
    matchMedia('(display-mode: standalone)').matches;
  const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (esIOS && !instalada && state.onboarded &&
      !localStorage.getItem('aine-aviso-instalar-v1')) {
    // v283: no quemar el aviso en segundo plano; espera a ser visible.
    const showInstallHint = () => {
      if (document.hidden) { setTimeout(showInstallHint, 3000); return; }
      localStorage.setItem('aine-aviso-instalar-v1', '1');
      toast('Para que el iPhone no borre tus datos: Compartir → «Añadir a pantalla de inicio». Y exporta una copia en Ajustes.', null, { kind: 'info', duration: 9000 });
    };
    setTimeout(showInstallHint, 2500);
  }
} catch { /* aviso opcional */ }
// Enlace de recuperación del correo: #access_token=…&type=recovery.
// Se limpia de la URL antes de nada y se pide la contraseña nueva.
let recoveryPending = false;
if (location.hash.includes('access_token=') && !location.hash.includes('type=recovery')) {
  // Confirmación de cuenta: el token no debe quedarse en la URL.
  history.replaceState(null, '', location.pathname + location.search);
  toast('Correo confirmado. Entra con tu contraseña.', null, { kind: 'info', duration: 7000 });
}
if (location.hash.includes('type=recovery')) {
  const params = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname + location.search);
  recoveryPending = true;
  syncClient.adoptRecoverySession(params)
    .then(ok => { if (ok) { render(); openNewPasswordSheet(); } })
    .catch(e => toast(syncErrorText(e), null, { kind: 'error', duration: 9000 }))
    .finally(() => { recoveryPending = false; });
}
if (!framed && syncClient.session && !recoveryPending) runSync('start');
addEventListener('online', () => scheduleSync(300));
// Al volver a primer plano se comprueba la nube aunque no haya cambios
// locales: otro aparato pudo editar mientras Áine estaba en segundo plano.
// Con freno de 30 s para no pedir en cada vistazo rápido.
let lastForegroundSync = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !syncClient.session || recoveryPending) return;
  if (syncMeta().dirty) { scheduleSync(300); return; }
  if (Date.now() - lastForegroundSync < 30000) return;
  lastForegroundSync = Date.now();
  scheduleSync(300);
});
if (corrupt.raw) toast('Tus datos guardados están dañados y no se ha sobrescrito nada: revisa el aviso en Hoy o en Ajustes.', null, { kind: 'error', duration: 8000 });
if (!framed && 'serviceWorker' in navigator) {
  let swUpdating = false, swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swUpdating && !swReloaded) { swReloaded = true; location.reload(); }
  });
  let lastOfferAt = 0;
  const offerUpdate = worker => {
    if (!worker) return;
    lastOfferAt = Date.now();
    toast('Nueva versión de Áine lista.', () => {
      swUpdating = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
      return false;
    }, { kind: 'info', actionLabel: 'Actualizar', duration: 30000, keepUndo: true, noRender: true });
  };
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
      });
    });
    let lastSwCheck = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - lastSwCheck < 60000) return;
      lastSwCheck = Date.now();
      // Si el aviso caducó sin tocarlo, se reofrece: no se pierde la versión.
      if (reg.waiting && navigator.serviceWorker.controller && Date.now() - lastOfferAt > 35000)
        offerUpdate(reg.waiting);
      reg.update().catch(() => {});
    });
  }).catch(() => {}));
}