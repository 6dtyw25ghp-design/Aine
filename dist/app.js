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
import { createErrorLog, createErrorNoticeGate, gesturesEnabled, setGesturesEnabled, createShowRescue } from './diagnostics.js';
import { createPerfLog, createFrameProbe, installFrameProbe } from './perf.js';
import { createNavCache, createDeferredRender } from './nav-cache.js';
import { installEarlyTap } from './early-tap.js'; import { createApplyTheme, createChrome } from './chrome.js';
import { createUIState } from './ui-state.js'; import { homeModel } from './home-model.js';
import { captureRenderState, restoreTypedValues, restoreFocus,
  scrollAfterPaint, scrollAfterRestore, syncCompactTitle, createCompactScroll } from './render-restore.js';
let navCache = null;
const store = createStore({
  onLocalChange: () => { navCache?.markDirty(); syncUI.markLocalChange(); },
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
const perfLog = createPerfLog({ storage: localStorage, version: VERSION });
const frameProbe = createFrameProbe({ record: row => perfLog.record(row) }); // diagnóstico Fluidez
const renderForSync = createDeferredRender(() => render());
const syncUI = createSyncUI({
  getState: store.getState, setState, save, saveDurable, awaitDurableState, ensureStateShape, saveAutoBackup,
  initReady: initAutoBackups,
  isCorruptDecisionPending: () => corrupt.decisionPending,
  getTab: () => ui.tab, render: renderForSync,
  toast: (...args) => toast(.../** @type {Parameters<typeof toast>} */ (args)),
  field: (...args) => field(.../** @type {Parameters<typeof field>} */ (args)),
  openSheet: (...args) => openSheet(.../** @type {Parameters<typeof openSheet>} */ (args)),
  closeSheet: (...args) => closeSheet(.../** @type {Parameters<typeof closeSheet>} */ (args)),
  closeSheetIfCurrent: sheetEl => closeSheetIfCurrent(sheetEl),
  clearUndo: (...args) => clearUndo(.../** @type {Parameters<typeof clearUndo>} */ (args)),
  setSkipTypedOnce: value => setUI({ skipTypedOnce: value }),
  shareOrDownload: (...args) => extracted.shareOrDownload(...args),
});
const {
  syncClient, scheduleSync, runSync, syncErrorText, openAuthSheet, markImportedState,
  openNewPasswordSheet, openDeleteCloudSheet, openDeleteAccountSheet, openE2ESheet, e2eState,
  syncStatusText, syncAlertState,
  syncMeta, setSyncStatus, bumpSyncGeneration,
} = syncUI;
// --- Adaptadores finos sobre el modelo (sin respaldo: el modelo viaja en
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
  M.categorySummary(state, period, kind, today()).filter(x => x.totalCents > 0);
const renameCategoryEverywhere = (kind, oldName, newName) =>
  M.renameCategory(state, kind, oldName, newName);
const deleteCategoryReassignEverywhere = (kind, name, target) =>
  M.deleteCategoryReassign(state, kind, name, target);
const recurringStart = rec =>
  (rec.anchorPeriod || rec.createdAt || Object.keys(rec.paidPeriods || {}).sort()[0] || today()).slice(0, 7);
const freqLabel = rec => {
  const n = Math.max(1, Number(rec.everyMonths) || 1);
  const when = M.isLastDayRecurring(rec) ? 'Último día' : `Día ${rec.day}`;
  return n === 1 ? `${when} de cada mes` : `${when} cada ${n} meses`;
};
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
const { ui, setUI } = createUIState({
  tab: prefs.tab || 'hoy',
  calMonth: M.effectiveToday(new Date(), state.settings.dayCutoffHour || 0).slice(0, 7),
  finMonth: M.effectiveToday(new Date(), state.settings.dayCutoffHour || 0).slice(0, 7),
});
// Háptica diferenciada donde la plataforma la permite: en iPhone web
// navigator.vibrate no existe y no pasa nada (sin fingirla); donde sí
// existe, cada confirmación suena distinto.
const HAPTIC = { tap: 8, ok: [12, 40, 12], info: 8, error: [28, 50, 28], long: 18 };
// v303 (Adri: vibración al tocar): iPhone Safari no expone
// navigator.vibrate; el tick del sistema se pide con un switch iOS
// oculto (input[switch] dentro de label: al alternarlo, iOS da el
// tick háptico donde la plataforma lo permite). Sin fingirlo: si el
// sistema no lo da, no pasa nada. Ajuste «Vibración suave» manda.
let hapticLabel = null, lastTickAt = 0;
const iosTick = () => {
  try {
    if (!hapticLabel) {
      hapticLabel = document.createElement('label');
      hapticLabel.setAttribute('aria-hidden', 'true');
      hapticLabel.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      const input = document.createElement('input');
      input.type = 'checkbox'; input.setAttribute('switch', '');
      input.tabIndex = -1; input.setAttribute('aria-hidden', 'true');
      hapticLabel.append(input);
      document.body.append(hapticLabel);
    }
    hapticLabel.click();
  } catch { /* sin tick en esta plataforma */ }
};
const vibrate = (kind = 'tap') => {
  if (!state.settings.vibration) return;
  const nowMs = Date.now();
  if (nowMs - lastTickAt < 30) return; // un tick por gesto, no ráfaga
  lastTickAt = nowMs;
  if ('vibrate' in navigator && navigator.vibrate) navigator.vibrate(HAPTIC[kind] ?? 10);
  else iosTick();
};
// Sonda de plegables: handler y DOM al togglear en pointerdown.
const foldHooks = {
  onActivate: (det, origin) => frameProbe.handler('plegable', origin || 'puntero'),
  onDomReady: (det, wrap) => {
    frameProbe.dom({ cache: 'na', nodes: wrap.getElementsByTagName('*').length });
    frameProbe.handlerEnd();
  },
  onPress: () => vibrate('tap'),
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
const applyTheme = createApplyTheme({ getPrefs: () => prefs, getState: () => state });
// Hojas (sheets.js): escudo anti-ghost-tap y open/close/chain verbatim;
// render y el aviso de refresco se inyectan, sin capturar estado.
const {
  openSheet, closeSheet, closeSheetIfCurrent, openSheetAfterClose, chainSheet, labelGroups,
  armGhostClickShield, bumpChainToken,
} = createSheets({
  render, gesturesOff, frameProbe,
  consumeDayRefresh: () => {
    const pending = ui.dayRefreshPending; setUI({ dayRefreshPending: false }); return pending;
  },
});
// Gestos (gestures.js): barra con cápsula, pulsación larga, filas
// deslizables y swipe de calendario; de sheets solo usa el escudo y
// bumpChainToken, inyectados. La pestaña se lee/escribe sin capturarla.
const {
  renderTabbar, bindLongPress, swipeRow, bindSwipes, bindCalendarSwipe, bindEdgeBack, animatePush, clearPushGhost, createNavLayer,
  repositionPill, resetOpenSwipe, isClickSuppressed, closeOpenSwipeOutside,
} = createGestures({
  getTab: () => ui.tab,
  setTab: next => setUI({ tab: next, subView: null }),
  savePrefs, render, openAddMenu: (...args) => openAddMenu(...args),
  openBoteToday: () => openBoteSheet(workDate()), vibrate,
  onRetap: () => ui.subView ? (setUI({ subView: null, subAnim: 'pop' }), render(), true) : false,
  armGhostClickShield, bumpChainToken, gesturesOff, frameProbe,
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
const { TAB_TITLES, header } = createChrome();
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
  syncStatusText, syncMeta, openAuthSheet, markImportedState, e2eState, syncAlertState,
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
  readHistory, readErrorLog: errorLog.read, readPerfLog: perfLog.read, exportErrorLog: errorLog.exportText,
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
const LATE_NAMES = ['pendingItems', 'dayType', 'renderHoy', 'prepareDayCells', 'renderYearSummary',
  'onboardingCard', 'openSetup', 'dayCell', 'overdueOn', 'monthNav',
  'renderCalendario', 'miniLine', 'weekBars', 'openMonthJump',
  'paymentRow', 'allPaymentsForMonth', 'renderFinanzas', 'renderInformes', 'renderFinanzasFold', 'renderAjustes',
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
  createViewCalendario(pickCtx('getState render openSheet closeSheet field header holidaysForYear vacMode vacUsedCount today clampPeriod dias getCalMonth setCalMonth getHoraShow getChartSel setMonthSlide shiftPeriod dayCell prepareDayCells getSubView prefs holidayName getCalWeek'.split(' '))),
  createViewFinanzas(pickCtx('getState header categorySummaryRows freqLabel today fmtSignedEUR dias getFinMonth getFinCatKind monthNav getFinFilter swipeRow getFinShow getFinFiltersOpen getChartSel'.split(' '))),
  createViewAjustes(pickCtx('getState prefs field header holidayYearsLoaded vacMode today dias corrupt safeGet hasLegacyCopy syncStatusText syncClient localHolidayEntries readHistory readErrorLog readPerfLog gesturesOff autoBackupInfo e2eState getSubView'.split(' '))),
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
  pendingItems, renderHoy, prepareDayCells, renderYearSummary, openSetup, renderCalendario,
  openMonthJump, renderFinanzas, renderInformes, renderFinanzasFold, renderAjustes, openHoraAdjust,
  openBoteSheet, openShiftSheet, openCloseDay, openDaySheet,
  openDayContext, openContextMenu, openTransferSheet, openAddAccount, openMovementContext,
  deleteMovement, openMovementSheet, openRecurringSheet,
  confirmDeletePayment, openPaymentContext, openPaySheet, openScheduledSheet, openAdjustSheet,
  openCategoryMenu, openDeleteCategory, openAddMenu, openSearch,
  exportBackup, exportCSV, exportRawText, importFromFile, importCsvFromFile, restoreAutoBackup,
} = extracted;
navCache = createNavCache({ getUI: () => ui, getPrefs: () => prefs,
  getState: () => state, corrupt, today, syncStatusText, syncAlertState,
  sessionEmail: () => syncClient.session?.user?.email || '',
  pageHTMLFor: (tab, sub) => pageHTMLFor(tab, sub), applyGeometry,
  animateFolds, labelGroups, bindSwipes, bindCalendarSwipe, bindLongPress,
  openDayContext, openMovementContext, openPaymentContext, savePrefs, foldHooks,
  renderYearSummary, renderFinanzasFold, recordError });
const { fillLazyFold, preparePage, makePage } = navCache;
// ---------- Render y acciones ----------
const showRescue = createShowRescue({ exportRawText, safeGet, STORE_KEY, LEGACY_STORE_KEY, corrupt, today });
function render() { if (document.querySelector('.sheet:not(.closing)')) return; // guardar no repinta antes de cerrar
  // Clickjacking (v203 B5): boot.js ya pintó el aviso de marco.
  if (/** @type {import('./types.js').AineWindow} */ (window).__aineFramed) return;
  try { renderInner(); document.querySelector('#app > [data-rescue]')?.remove();
    /** @type {import('./types.js').AineWindow} */ (window).__aineBooted = true; clearTimeout(/** @type {import('./types.js').AineWindow} */ (window).__aineBootTimer); }
  catch (err) { console.error(err); recordError(err, 'render'); showRescue(err); }
}
let lastPageKey = '';
const pageHTMLFor = (tab, sub = null) => {
  if (tab === 'hoy') return renderHoy();
  if (tab === 'calendario') return renderCalendario();
  if (tab === 'finanzas') return sub === 'informes' ? renderInformes() : renderFinanzas();
  const prevSub = ui.subView;
  if (prevSub !== sub) setUI({ subView: sub });
  try { return renderAjustes(); }
  finally { if (prevSub !== sub) setUI({ subView: prevSub }); }
};
function renderInner() {
  const ae = /** @type {HTMLElement|null} */ (document.activeElement);
  const prevTabForScroll = ui.prevTabIdx;
  const tabIdxEarly = TAB_ORDER.indexOf(ui.tab);
  const navigationOnly = (ui.prevTabIdx !== null && ui.prevTabIdx !== tabIdxEarly) ||
    !!ui.pushFrom || !!ui.popTo || !!ui.subAnim;
  const snapshot = captureRenderState({ activeElement: ae, app: $('#app'),
    scrollY: window.scrollY, skipTyped: ui.skipTypedOnce || navigationOnly });
  if (ui.skipTypedOnce) setUI({ skipTypedOnce: false });
  applyTheme();
  document.body.classList.toggle('welcome-open', !state.onboarded);
  const app = $('#app');
  const samePage = ui.prevTabIdx === TAB_ORDER.indexOf(ui.tab);
  const prevSeg = samePage && !navigationOnly ? [...(app.querySelector(':scope > .page.active-page')?.querySelectorAll('.segmented')||[])].map(seg =>
    [...seg.querySelectorAll('button')].findIndex(b => b.classList.contains('active'))) : [];
  // Posición visual de pastilla: continuar desde donde se ve.
  const prevSwitch = samePage && !navigationOnly ? Object.fromEntries([...(app.querySelector(':scope > .page.active-page')?.querySelectorAll('.switch[data-action]')||[])].map(sw => [sw.dataset.action, sw.classList.contains('on')])) : {};
  const prevSegX = samePage && !navigationOnly ? [...(app.querySelector(':scope > .page.active-page')?.querySelectorAll('.segmented')||[])].map(seg => {
    const thumb = seg.querySelector('.seg-thumb');
    return thumb ? currentTranslate(thumb).x : null;
  }) : [];
  const tabIdx = TAB_ORDER.indexOf(ui.tab);
  const tabDir = ui.prevTabIdx === null || ui.prevTabIdx === tabIdx ? 0 : tabIdx > ui.prevTabIdx ? 1 : -1; // dirección, ya no clase de animación (v224)
  if (ui.prevTabIdx !== null && ui.prevTabIdx !== tabIdx)
    ui.tabScroll[TAB_ORDER[ui.prevTabIdx]] = snapshot.scrollY;
  setUI({ prevTabIdx: tabIdx });
  setUI({ monthSlide: 0 }); // v224: mes instantáneo, sin clase de entrada
  // movido a la capa de navegación (antes se clonaba el DOM entero en
  // Adri y primer frame tardío). detachOutgoingPage lo saca de #app
  const pushAnim = !reducedMotion() && ((ui.pushFrom || ui.popTo) && tabDir ? (ui.popTo ? 'pop' : 'push') : ui.subAnim);
  const activePage = () => app.querySelector(':scope > .page.active-page') || app.querySelector(':scope > .page');
  const detachOutgoingPage = () => {
    const old = activePage();
    if (!old) return null;
    old.dataset.scrollY = String(Math.round(window.scrollY));
    const layer = createNavLayer(old, Math.round(window.scrollY));
    document.body.append(layer.wrap);
    return layer;
  };
  navCache.invalidateIfDirty();
  // v303: fuera de navegación se refresca la firma (localStorage);
  // en el tap de navegación la firma sale de memoria.
  if (!navigationOnly) navCache.refreshSignature();
  const incomingKey = navCache.keyFor();
  const oldPage = activePage();
  if (!pushAnim && navigationOnly && oldPage && lastPageKey && lastPageKey !== incomingKey)
    navCache.put(lastPageKey, oldPage);
  const outgoing = pushAnim ? detachOutgoingPage() : null;
  if (ui.tab !== 'finanzas') setUI({ pushBack: null });
  const cb = $('#compact-bar');
  const SUB_TITLES = { dinero: 'Dinero', turnos: 'Turnos y bote', apariencia: 'Apariencia', datos: 'Datos y copia', cuenta: 'Cuenta y sincronización', avanzado: 'Avanzado', informes: 'Informes' };
  const compactKey = `${ui.tab}:${ui.subView || ''}`;
  if (cb && cb.dataset.key !== compactKey) { cb.dataset.key = compactKey; cb.innerHTML = ui.subView
    ? `<button type="button" class="cb-back" data-action="pop-view" aria-label="Volver a ${ui.tab === 'finanzas' ? 'Finanzas' : 'Ajustes'}">${icon('chevL')}${ui.tab === 'finanzas' ? 'Finanzas' : 'Ajustes'}</button><span class="cb-title">${esc(SUB_TITLES[ui.subView] || 'Ajustes')}</span><span class="cb-spacer"></span>`
    : `<button type="button" class="cb-title" aria-label="${TAB_TITLES[ui.tab]}. Volver arriba">${TAB_TITLES[ui.tab]}</button>${
    ui.tab === 'ajustes' ? '' : `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>`}`; }
  const cachedPage = navigationOnly ? navCache.take(incomingKey) : null;
  const cachedPrepared = !!(cachedPage && cachedPage.dataset.prepared);
  const host = navCache.ensureHost();
  if (oldPage && oldPage !== cachedPage && !pushAnim && !(navigationOnly && lastPageKey)) oldPage.remove();
  const incomingPage = cachedPage || makePage(pageHTMLFor(ui.tab, ui.subView));
  incomingPage.classList.add('active-page'); incomingPage.inert=false;
  incomingPage.removeAttribute('aria-hidden');
  app.insertBefore(incomingPage, host);
  // iOS: cambio de pestaña inmediato; solo viaja la pastilla de la barra.
  frameProbe.dom({ cache: navigationOnly ? (cachedPage ? 'hit' : 'miss') : 'na', nodes: Number(incomingPage.dataset.nodes || 0) });
  // v303: en hit preparado los lazy ya se rellenaron en prewarm;
  // repetir querySelectorAll en el tap solo robaba primer frame.
  if (!cachedPrepared) incomingPage.querySelectorAll('details[data-lazy-year][open], details[data-lazy-fin][open]')
    .forEach(fillLazyFold);
  const outgoingKey = lastPageKey; lastPageKey = incomingKey;
  scrollAfterPaint({ window, requestAnimationFrame,
    tabChanged: !!tabDir, tabScrollY: ui.tabScroll[ui.tab] || 0,
    subAnim: ui.subAnim, subScroll: ui.subScroll });
  setUI({ pushFrom: null, popTo: null, subAnim: null });
  if (ui.pushBack && ui.tab === 'finanzas') bindEdgeBack(app, (o = {}) => { setUI({ popTo: ui.pushBack, pushBack: null, tab: ui.pushBack, subView: ui.pushBackSub, pushBackSub: null, popFromX: o.fromX || 0, popVelocity: o.velocity || 0 }); savePrefs(); render(); });
  else if (ui.subView) bindEdgeBack(app, (o = {}) => { setUI({ subView: null, subAnim: 'pop', popFromX: o.fromX || 0, popVelocity: o.velocity || 0 }); render(); });
  else bindEdgeBack(app, null); // v291: sin atrás, sin handler obsoleto
  // el primer frame (deferPostRender) para no retrasar el arranque.
  if (pushAnim && outgoing) animatePush(incomingPage, outgoing, pushAnim, { fromX: ui.popFromX, velocity: ui.popVelocity, onDone: page => { if (outgoingKey && page !== incomingPage) navCache.put(outgoingKey, page); } });
  if (ui.popFromX || ui.popVelocity) setUI({ popFromX: 0, popVelocity: 0 });
  else if (!pushAnim) clearPushGhost();
  if (!incomingPage.dataset.prepared) applyGeometry(incomingPage);
  document.title = `${TAB_TITLES[ui.tab]} · Áine`;
  resetOpenSwipe(); // las filas abiertas eran del DOM anterior
  restoreTypedValues({ document, app, typed: snapshot.typed });
  renderTabbar();
  const pageAtRender = incomingPage;
  const deferPostRender = fn => { if (prevTabForScroll === null) { fn(); return; }
    // v294: binds tras la animación, no en el frame 2-3 compitiendo
    // con el arranque que Adri nota como lag.
    const run = () => { if (pageAtRender.classList.contains('active-page')) fn(); };
    // Binds en idle tras la animación: a 380 ms robaban un frame.
    if (pushAnim || tabDir) window.requestIdleCallback
      ? requestIdleCallback(run, { timeout: 1200 }) : setTimeout(run, 900);
    else requestAnimationFrame(run); };
  // v302 UI2: lo accesible no espera al idle: folds abiertos
  // rellenados, labels, aria-pressed/expanded y foco, ya.
  // v303: en hit preparado todo eso ya es vigente (firma + época
  // garantizan el mismo estado): no se repite en el tap. En miss,
  // una sola pasada y plegables atados ya (pointerdown desde el
  // primer toque, no tras el idle); diferidos quedan los binds
  // pesados de preparePage (swipes/long-press).
  if (!cachedPrepared) {
    labelGroups(pageAtRender);
    pageAtRender.querySelectorAll(
      'details[open], .segmented button, .chip[data-type], .chip[data-v], details > summary')
      .forEach(el => {
        if (el.tagName === 'DETAILS') fillLazyFold(el);
        else if (el.tagName === 'SUMMARY')
          el.setAttribute('aria-expanded', String(!!el.parentElement?.open));
        else el.setAttribute('aria-pressed', String(el.classList.contains('active')));
      });
    animateFolds(pageAtRender, (det, opening) => {
      if (det.id === 'week-details') { prefs.weekOpen = opening; savePrefs(); }
      if (det.id === 'cal-year-details') { prefs.calYearOpen = opening; savePrefs(); }
    }, fillLazyFold, foldHooks);
  }
  restoreFocus({ document, app, snapshot, hasSheet: !!$('.sheet') });
  deferPostRender(() => {
  preparePage(pageAtRender);
  });
  // Segmentados: pastilla que desliza con muelle desde la opción anterior.
  if (samePage || !pageAtRender.dataset.prepared) pageAtRender.querySelectorAll('.segmented').forEach((seg, si) => {
    const btns = [...seg.querySelectorAll('button')];
    const cur = btns.findIndex(b => b.classList.contains('active'));
    if (cur < 0 || btns.length < 2) return;
    let thumb = seg.querySelector('.seg-thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
      seg.prepend(thumb);
    }
    thumb.style.width = `calc((100% - 4px) / ${btns.length})`;
    const from = prevSeg[si] >= 0 && prevSeg[si] < btns.length && prevSeg[si] !== cur ? prevSeg[si] : cur;
    thumb.style.transition = 'none';
    thumb.style.transform = prevSegX[si] !== null && prevSegX[si] !== undefined
      ? `translate3d(${prevSegX[si]}px,0,0)` : `translateX(${from * 100}%)`;
    requestAnimationFrame(() => { thumb.style.transition = '';
      thumb.style.transform = `translateX(${cur * 100}%)`; });
  });
  if (samePage) pageAtRender.querySelectorAll('.switch[data-action]').forEach(sw => { const was = prevSwitch[sw.dataset.action];
    if (was !== undefined && was !== sw.classList.contains('on') && !reducedMotion())
      sw.classList.add(sw.classList.contains('on') ? 'switch-flip-on' : 'switch-flip-off'); });
  scrollAfterRestore({ window, document, snapshot,
    sameTab: prevTabForScroll === tabIdx && !navigationOnly, pendingScroll: ui.pendingScroll,
    reducedMotion });
  syncCompact(); // v289: en este frame
  if (ui.pendingScroll) setUI({ pendingScroll: null });
  deferPostRender(() => {
  const weekFold = $('#week-details', pageAtRender);
  if (weekFold) weekFold.ontoggle = () => { prefs.weekOpen = weekFold.open; savePrefs(); };
  const yearFold = $('#cal-year-details', pageAtRender);
  if (yearFold) yearFold.ontoggle = () => { prefs.calYearOpen = yearFold.open; savePrefs(); };
  // v303: animateFolds ya se ató en síncrono (o en prewarm); aquí
  // solo quedan los ontoggle de persistencia de semana/año.
  });
  const usage = $('#storage-usage', pageAtRender);
  if (usage && !usage.dataset.filled) {
    // Medidor honesto: tope real medido y copias IndexedDB aparte.
    const LIMIT = 5_000_000;
    Promise.all([storageUsage(),
      Promise.resolve(navigator.storage?.persisted?.()).catch(() => null)])
      .then(([u, persisted]) => {
        if (!usage.isConnected) return;
        const pct = Math.round(u.localChars / (u.localLimit > 0 ? u.localLimit : LIMIT) * 100);
        const protegido = persisted === true || storagePersisted === true;
        // La medida sigue siendo en caracteres; a la persona le basta el porcentaje.
        usage.dataset.filled = '1';
        usage.innerHTML = `Tus datos ocupan ${pct < 1 ? 'menos del 1' : 'un ' + pct} % del espacio práctico de este aparato.`
          + (u.idbChars ? ' Las copias automáticas se guardan aparte.' : '')
          + ` Protegidos contra el borrado automático: ${protegido ? 'sí' : 'no'}.`
          + (pct >= 80 ? ' <strong class="text-amber">Ojo: pasa del 80 %; exporta una copia y libera espacio cuanto antes.</strong>'
            : pct >= 60 ? ' <strong class="text-amber">Ojo: pasa del 60 %; conviene exportar una copia.</strong>' : '');
      }).catch(() => {});
  }
  frameProbe.handlerEnd();
  navCache.schedulePrewarm();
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
const runAction = (el, e) => {
  bumpChainToken();
  const handler = actions[el.dataset.action];
  if (!handler) {
    console.warn(`Acción desconocida: ${el.dataset.action}`);
    return false;
  }
  handler(el, e); // e: solo lo usa chart-month (centro más cercano, v194)
  return true;
};
document.addEventListener('click', e => {
  const target = /** @type {Element} */ (e.target);
  // v280: click fantasma tras swipe/borde no dispara acciones.
  if (isClickSuppressed() && target.closest('[data-action]')) return;
  closeOpenSwipeOutside(target);
  const el = /** @type {HTMLElement|null} */ (target.closest('[data-action]'));
  if (el) runAction(el, e);
});
installFrameProbe(document, frameProbe, fillLazyFold);
// v303: lo seguro actúa en pointerdown (early-tap.js). La reversión
// restaura la foto de UI/prefs de antes de apoyar: arrastrar fuera,
// scroll, pointercancel o pulsación larga dejan todo como estaba.
// Segmentados/chips de hoja sin data-action: click temprano y
// reversión re-pulsando la opción que estaba activa.
installEarlyTap(document, {
  onPress: () => vibrate('tap'),
  activate: (el, e) => {
    if (isClickSuppressed()) return false;
    const sheet = $('.sheet');
    if (sheet && !sheet.contains(el)) return false; // fondo inert tras hoja
    if (!el.dataset.action) {
      const prev = el.parentElement?.querySelector('.active');
      frameProbe.handler('segmentado', 'puntero');
      el.click();
      frameProbe.dom({ cache: 'na', nodes: el.parentElement?.childElementCount || 0 });
      frameProbe.handlerEnd();
      return prev && prev !== el ? () => prev.click() : null;
    }
    const uiSnap = { ...ui, finFilter: { ...ui.finFilter },
      tabScroll: { ...ui.tabScroll } };
    const prefsSnap = { ...prefs };
    const sheetWasOpen = !!sheet;
    closeOpenSwipeOutside(el);
    frameProbe.handler(
      `${el.dataset.action}:${el.dataset.v || el.dataset.scroll || ''}`, 'puntero');
    if (!runAction(el, e)) return false;
    return () => {
      setUI({ ...uiSnap, subAnim: null, pushFrom: null, popTo: null });
      Object.assign(prefs, prefsSnap);
      savePrefs();
      if (!sheetWasOpen && $('.sheet')) closeSheet();
      render();
    };
  },
});
let resizeRaf = 0; addEventListener('resize', () => { if (!resizeRaf) resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; repositionPill(); }); });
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
    const toastBtn = /** @type {(HTMLElement & {disabled?: boolean})|null} */ (document.querySelector('#toast-root button')); // en el ciclo Tab
    const focusables = [.../** @type {NodeListOf<HTMLElement & {disabled?: boolean}>} */ (sheet.querySelectorAll('button,input,select,textarea,summary,[tabindex]')), ...(toastBtn ? [toastBtn] : [])]
      .filter(el => !el.disabled && el.tabIndex >= 0 && (el.checkVisibility ? el.checkVisibility() : el.offsetParent !== null));
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    const ae = /** @type {HTMLElement|null} */ (document.activeElement);
    if ((!sheet.contains(ae) && ae !== toastBtn) || ae.tabIndex < 0) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && ae === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && ae === last) { e.preventDefault(); first.focus(); }
  }
});
const syncCompact = createCompactScroll();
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
  if (!framed) recordError(e.error || new Error(e.message || 'Error de arranque'), e.filename ? `${e.filename}:${e.lineno || ''}` : 'error');
  if (!/** @type {import('./types.js').AineWindow} */ (window).__aineBooted) showRescue(e.error || new Error(e.message || 'Error de arranque'));
  else if (errorNotice.shouldNotify(e)) toast('Algo ha fallado en segundo plano; tus datos guardados no se han tocado.', null, { kind: 'error' });
});
addEventListener('unhandledrejection', e => {
  if (!framed) recordError(e.reason instanceof Error ? e.reason : new Error(String(e.reason || 'Error de arranque')), 'unhandledrejection');
  if (!/** @type {import('./types.js').AineWindow} */ (window).__aineBooted) showRescue(e.reason instanceof Error ? e.reason : new Error(String(e.reason || 'Error de arranque')));
  else if (errorNotice.shouldNotify({ message: e.reason?.message || String(e.reason || '') })) toast('Algo ha fallado en segundo plano; tus datos guardados no se han tocado.', null, { kind: 'error' });
});
// Otra pestaña de Áine guarda: esta se pone al día sin recargar.
// v302 B3: en iframe ni esto: solo el aviso, sin efectos.
if (!framed) addEventListener('storage', e => {
  // v323 (riesgo 3): sesión/meta de otra pestaña primero; sync-ui
  // decide por clave y adopta sin operar bajo la cuenta anterior.
  if (syncUI.handleStorageEvent(e)) return;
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
if (!framed) try { navigator.storage?.persist?.()
  .then(v => { storagePersisted = v === true; }).catch(() => {}); } catch { /* sin persistencia */ }
// v216 M1: en iPhone sin instalar, Safari puede borrar el almacenamiento
// de sitios sin uso; avisar una vez para añadirla a pantalla de inicio.
if (!framed) try {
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
// v302 A3: parsear el hash ANTES de limpiarlo y ramificar por type.
// Recovery adopta sesión y abre contraseña nueva; confirmación de
// cuenta es otra rama; otros tokens se limpian sin afirmar nada.
// En iframe no se procesa ninguno (B3).
if (!framed && location.hash.length > 1) {
  const params = new URLSearchParams(location.hash.slice(1));
  const type = params.get('type');
  if (params.has('access_token') || params.has('error_description')) {
    history.replaceState(null, '', location.pathname + location.search);
    if (type === 'recovery') {
      recoveryPending = true;
      syncClient.adoptRecoverySession(params)
        .then(ok => {
          if (ok) { render(); openNewPasswordSheet(); }
          else toast('El enlace de recuperación no es válido o ha caducado. Pide otro desde «He olvidado mi contraseña».', null, { kind: 'error', duration: 9000 });
        })
        .catch(e => toast(syncErrorText(e), null, { kind: 'error', duration: 9000 }))
        .finally(() => { recoveryPending = false; });
    } else if (type === 'signup' || type === 'email_change') {
      toast('Correo confirmado. Entra con tu contraseña.', null, { kind: 'info', duration: 7000 });
    } else if (params.has('error_description')) {
      toast('Ese enlace del correo no es válido o ha caducado. Pide otro nuevo.', null, { kind: 'error', duration: 9000 });
    }
  }
}
if (!framed && syncClient.session && !recoveryPending) runSync('start');
if (!framed) addEventListener('online', () => scheduleSync(300));
// Al volver a primer plano se comprueba la nube aunque no haya cambios
// locales: otro aparato pudo editar mientras Áine estaba en segundo plano.
// Con freno de 30 s para no pedir en cada vistazo rápido.
let lastForegroundSync = Date.now();
document.addEventListener('visibilitychange', () => {
  if (framed || document.hidden || !syncClient.session || recoveryPending) return;
  if (syncMeta().dirty) { scheduleSync(300); return; }
  if (Date.now() - lastForegroundSync < 30000) return;
  lastForegroundSync = Date.now();
  scheduleSync(300);
});
if (!framed && corrupt.raw) toast('Tus datos guardados están dañados y no se ha sobrescrito nada: revisa el aviso en Hoy o en Ajustes.', null, { kind: 'error', duration: 8000 });
if (!framed && 'serviceWorker' in navigator) {
  let swUpdating = false, swReloaded = false, lastOfferAt = 0;
  // Con hoja abierta hay tecleado: ni ofrecer ni recargar tirándolo.
  let pendingSwWorker = null, swRetryTimer = 0;
  const sheetOpenForSw = () => !!document.querySelector('.sheet:not(.closing)');
  const scheduleSwRetry = () => { if (!swRetryTimer) swRetryTimer = setTimeout(() => { swRetryTimer = 0; if (pendingSwWorker) offerUpdate(pendingSwWorker); }, 4000); };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!swUpdating || swReloaded) return;
    if (!sheetOpenForSw()) { swReloaded = true; location.reload(); return; }
    const wait = setInterval(() => { if (sheetOpenForSw() || swReloaded) return;
      clearInterval(wait); swReloaded = true; location.reload(); }, 1000);
  });
  const offerUpdate = worker => {
    if (!worker) return;
    if (sheetOpenForSw()) { pendingSwWorker = worker; scheduleSwRetry(); return; }
    pendingSwWorker = null; lastOfferAt = Date.now(); toast('Nueva versión de Áine lista.', () => {
      if (sheetOpenForSw()) { pendingSwWorker = worker; scheduleSwRetry();
        setTimeout(() => toast('Actualización lista: te la ofrezco al cerrar esta hoja, sin perder lo tecleado.',
          null, { kind: 'info', duration: 6000, keepUndo: true, noRender: true }), 50);
        return false; }
      swUpdating = true; worker.postMessage({ type: 'SKIP_WAITING' }); return false;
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