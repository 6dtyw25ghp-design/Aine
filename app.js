import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, reducedMotion, announce, icon, scrollTopSmooth, currentTranslate } from './util.js';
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

// Almacén local (store.js): carga el estado y respalda el texto dañado
// antes que nada, como antes. onLocalChange/notify enlazan tarde con
// sync-ui/toast, que aún no existen; save() solo se llama después.
// `state` es el espejo local del estado del store: toda reasignación
// pasa por setState para que espejo y store digan siempre lo mismo.
const store = createStore({
  onLocalChange: () => syncUI.markLocalChange(),
  notify: (...args) => toast(...args),
  getTab: () => tab,
  getCalView: () => calView,
});
let state = store.getState();
const setState = next => { state = store.setState(next); };
const corrupt = store.corrupt;
const { STORE_KEY, LEGACY_STORE_KEY, safeGet, ensureStateShape, save, savePrefs, saveAutoBackup } = store;


// Cuenta y sincronización (sync-ui.js): se crea en el mismo punto del
// arranque que antes; lo que aún no existe (toast, field, hojas) se
// enlaza tarde por inyección, sin capturar estado.
const syncUI = createSyncUI({
  getState: store.getState, setState, save, ensureStateShape, saveAutoBackup,
  isCorruptDecisionPending: () => corrupt.decisionPending,
  getTab: () => tab, render,
  toast: (...args) => toast(...args),
  field: (...args) => field(...args),
  openSheet: (...args) => openSheet(...args),
  closeSheet: (...args) => closeSheet(...args),
  clearUndo: (...args) => clearUndo(...args),
  setSkipTypedOnce: value => { skipTypedOnce = value; },
});
const {
  syncClient, scheduleSync, runSync, syncErrorText, openAuthSheet,
  openNewPasswordSheet, openDeleteCloudSheet, syncPill, syncStatusText,
  syncMeta, setSyncStatus, bumpSyncGeneration,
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
const vacMode = () => state.settings.vacationCountMode === 'laborables' ? 'laborables' : 'naturales';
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
const prefs = store.loadPrefs();
let tab = prefs.tab || 'hoy';
let calView = prefs.calView || 'mes';
let calMonth = M.todayStr().slice(0, 7);
let calWeekBase = null; // lunes de la semana mostrada (navegable)
let horaShow = 8;
let finCatKind = 'gasto';
let finFilter = { accountId: '', category: '', range: 'mes', pendingOnly: false };
let finShow = 120; // filas de Finanzas pintadas (Fase 5: DOM, no modelo)
let catKind = 'gasto';
let finMonth = M.todayStr().slice(0, 7);
let chartSel = null;
let prevTabIdx = null;  // dirección de la transición entre pestañas
let monthSlide = 0;     // -1/1 al cambiar de mes deslizando o con flechas
let dayRefreshPending = false;
let skipTypedOnce = false; // importar/deshacer: no resucitar valores tecleados
// Háptica diferenciada donde la plataforma la permite: en iPhone web
// navigator.vibrate no existe y no pasa nada (sin fingirla); donde sí
// existe, cada confirmación suena distinto.
const HAPTIC = { tap: 8, ok: [12, 40, 12], info: 8, error: [28, 50, 28], long: 18 };
const vibrate = (kind = 'tap') => {
  if (state.settings.vibration && navigator.vibrate) navigator.vibrate(HAPTIC[kind] ?? 10);
};
const today = () => M.todayStr();
// Navegación de meses dentro de años representables: ni 0000 ni 10000.
const clampPeriod = period =>
  !/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || period < '0001-01' ? '0001-01'
  : period > '9999-12' ? '9999-12' : period;
const shiftPeriod = (period, dir) => clampPeriod(dir > 0 ? M.nextPeriod(period) : M.prevPeriod(period));
const fmtSignedEUR = (cents, sign) => cents ? `${sign}${M.fmtEUR(Math.abs(cents))}` : M.fmtEUR(0);
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;

function applyTheme() {
  const pref = state.settings.theme || 'dark';
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#000000' : '#f2f2f7';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

// Hojas (sheets.js): escudo anti-ghost-tap y open/close/chain verbatim;
// render y el aviso de refresco se inyectan, sin capturar estado.
const {
  openSheet, closeSheet, openSheetAfterClose, chainSheet, labelGroups,
  armGhostClickShield, bumpChainToken,
} = createSheets({
  render,
  consumeDayRefresh: () => {
    const pending = dayRefreshPending; dayRefreshPending = false; return pending;
  },
});

// Gestos (gestures.js): barra con cápsula, pulsación larga, filas
// deslizables y swipe de calendario; de sheets solo usa el escudo y
// bumpChainToken, inyectados. La pestaña se lee/escribe sin capturarla.
const {
  renderTabbar, bindLongPress, swipeRow, bindSwipes, bindCalendarSwipe,
  repositionPill, resetOpenSwipe, isClickSuppressed, closeOpenSwipeOutside,
} = createGestures({
  getTab: () => tab,
  setTab: next => { tab = next; },
  savePrefs, render, openAddMenu: (...args) => openAddMenu(...args), vibrate,
  armGhostClickShield, bumpChainToken,
  onSwipeWeek: (dir, opts) => shiftWeek(dir, opts?.paged),
  onSwipeMonth: (dir, opts) => {
    monthSlide = opts?.paged ? 0 : dir;
    calMonth = shiftPeriod(calMonth, dir);
    render();
    announce(capFirst(monthName(calMonth)));
  },
});

// Toasts + deshacer (toast.js): contexto inyectado, estado siempre
// fresco vía getState/setState; bumpChain invalida encadenados y
// valores tecleados al deshacer, como hacía el código en línea.
const { toast, withUndo, clearUndo, snapshot, pushUndo } = createToast({
  getState: store.getState,
  setState,
  save, render, closeSheet, vibrate,
  bumpChain: () => { bumpChainToken(); skipTypedOnce = true; },
});

// Comandos (dispatch.js, Paso 10): mutación -> save -> render -> undo.
const { dispatch } = createDispatch({ withUndo, save, render, toast, onAction: recordHistory });

const signField = (label, id, attrs = '') => field(label,
  `<span class="suffix-wrap" style="display:block"><input id="${id}" inputmode="decimal" ${attrs}>` +
  `<button type="button" class="sign-btn" data-sign="${id}" aria-label="Cambiar el signo de ${label}">±</button></span>`);
const field = (label, inner) => {
  const id = inner.match(/id="([^"]+)"/)?.[1];
  return `<div class="field"><label${id ? ` for="${id}"` : ''}>${label}</label>${inner}</div>`;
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
const TAB_TITLES = { hoy: 'Tu dinero', calendario: 'Calendario', finanzas: 'Finanzas', ajustes: 'Ajustes' };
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
const late = name => (...args) => extracted[name](...args);
const appCtx = {
  getState: store.getState, setState, save, savePrefs, render, toast,
  dispatch, withUndo, clearUndo, snapshot, pushUndo,
  openSheet, closeSheet, openSheetAfterClose, chainSheet, labelGroups,
  armGhostClickShield, bumpChainToken,
  amountKeypadHTML, bindAmountKeypad, field, signField,
  accountOptions, categoryOptions, header,
  holidayName, holidaysForYear, holidayYearsLoaded, vacMode, vacUsedCount,
  categorySummaryRows, renameCategoryEverywhere,
  deleteCategoryReassignEverywhere, recurringStart, freqLabel,
  vibrate, today, clampPeriod, shiftPeriod, fmtSignedEUR, dias,
  prefs, corrupt, ensureStateShape, STORE_KEY, LEGACY_STORE_KEY, safeGet,
  syncPill, syncStatusText, syncMeta, openAuthSheet,
  getTab: () => tab, setTab: next => { tab = next; },
  getCalView: () => calView,
  getCalMonth: () => calMonth, setCalMonth: next => { calMonth = next; },
  getCalWeekBase: () => calWeekBase, setCalWeekBase: next => { calWeekBase = next; },
  getHoraShow: () => horaShow,
  getFinMonth: () => finMonth, setFinMonth: next => { finMonth = next; },
  getFinCatKind: () => finCatKind, getChartSel: () => chartSel,
  getFinFilter: () => finFilter, setFinFilter: next => { finFilter = { ...finFilter, ...next }; },
  getFinShow: () => finShow, swipeRow,
  readHistory, syncClient, localHolidayEntries, saveAutoBackup,
  getCatKind: () => catKind, setCatKind: next => { catKind = next; },
  setMonthSlide: next => { monthSlide = next; },
  setSkipTypedOnce: next => { skipTypedOnce = next; },
  getLastExportAt: () => extracted.getLastExportAt(),
};
for (const name of ['pendingItems', 'dayType', 'TYPE_LABEL', 'renderHoy',
  'onboardingCard', 'openSetup', 'dayCell', 'overdueOn', 'LEGEND', 'monthNav',
  'renderCalendario', 'miniLine', 'weekBars', 'shiftWeek', 'openMonthJump',
  'paymentRow', 'allPaymentsForMonth', 'renderFinanzas', 'renderAjustes',
  'openHoraAdjust', 'openBoteSheet', 'openShiftSheet', 'openCloseDay',
  'openDaySheet', 'openContextMenu', 'openDayContext', 'openTransferSheet',
  'openAddAccount', 'openMovementContext', 'deleteMovement',
  'openMovementSheet', 'openRecurringSheet', 'confirmDeletePayment',
  'openPaySheet', 'openScheduledSheet', 'openAdjustSheet',
  'openCategoryMenu', 'openDeleteCategory', 'openAddMenu', 'openSearch',
  'shareOrDownload', 'exportBackup', 'exportCSV', 'exportRawText', 'importFromFile',
  'restoreAutoBackup']) appCtx[name] = late(name);
Object.assign(extracted,
  createViewHoy(appCtx), createViewCalendario(appCtx),
  createViewFinanzas(appCtx), createViewAjustes(appCtx),
  createSheetsDia(appCtx), createSheetsDinero(appCtx),
  createSheetsMisc(appCtx));
const {
  pendingItems, renderHoy, openSetup, renderCalendario, shiftWeek,
  openMonthJump, renderFinanzas, renderAjustes, openHoraAdjust,
  openBoteSheet, openShiftSheet, openCloseDay, openDaySheet,
  openDayContext, openTransferSheet, openAddAccount, openMovementContext,
  deleteMovement, openMovementSheet, openRecurringSheet,
  confirmDeletePayment, openPaySheet, openScheduledSheet, openAdjustSheet,
  openCategoryMenu, openDeleteCategory, openAddMenu, openSearch,
  exportBackup, exportCSV, exportRawText, importFromFile, restoreAutoBackup,
} = extracted;

// ---------- Render y acciones ----------
const seenTabs = new Set();
let rescueShown = false;
function showRescue(err) {
  if (rescueShown) return;
  rescueShown = true;
  const app = $('#app');
  if (!app) return;
  app.innerHTML = `<section class="card alert-card" style="margin-top:24px"><h2>Áine ha tropezado</h2>
    <p class="muted">Algo ha fallado al pintar la pantalla. Tus datos guardados no se han tocado:
    exporta el texto crudo tal cual está en este aparato o recarga la app.</p>
    <div class="btn-row"><button class="btn" id="rescue-export">Exportar datos crudos</button>
    <button class="btn secondary" id="rescue-reload">Recargar</button></div>
    ${err?.message ? `<p class="muted small" style="margin-top:12px">${esc(err.message)}</p>` : ''}</section>`;
  $('#rescue-reload', app).onclick = () => location.reload();
  $('#rescue-export', app).onclick = () =>
    exportRawText(safeGet(STORE_KEY) || safeGet(LEGACY_STORE_KEY) || corrupt.raw || '', `aine-datos-crudos-${today()}.json`);
}
function render() {
  try { renderInner(); rescueShown = false; window.__aineBooted = true; clearTimeout(window.__aineBootTimer); }
  catch (err) { console.error(err); showRescue(err); }
}
function renderInner() {
  const ae = document.activeElement;
  const focusKey = ae?.dataset?.action ? Object.fromEntries(
    ['action', 'id', 'v', 'date', 'period', 'd', 'c', 'i', 'tab', 'type']
      .filter(k => ae.dataset[k] !== undefined).map(k => [k, ae.dataset[k]])) : null;
  // La barra y la cabecera compacta también se repintan: sin esto, activar
  // una pestaña con teclado dejaba el foco en el body.
  const focusTab = ae?.closest?.('#tabbar') ? ae.dataset.tab : null;
  const focusCompact = !!ae?.closest?.('#compact-bar');
  const focusInputId = ae?.id && $('#app')?.contains(ae) ? ae.id : null;
  // Valores tecleados sin guardar (ajustes, categoría nueva) sobreviven a un
  // repintado por cambiar tema/vibración/tipo: no se pierden en silencio.
  const typed = {};
  if (skipTypedOnce) skipTypedOnce = false;
  else $('#app')?.querySelectorAll('input[id]:not([type="file"]),select[id],textarea[id]').forEach(el => { typed[el.id] = el.value; });
  applyTheme();
  const app = $('#app');
  const samePage = prevTabIdx === ['hoy','calendario','anadir','finanzas','ajustes'].indexOf(tab);
  const prevSeg = samePage ? [...app.querySelectorAll('.segmented')].map(seg =>
    [...seg.querySelectorAll('button')].findIndex(b => b.classList.contains('active'))) : [];
  // Posición visual de cada pastilla: repintar a mitad de muelle continúa
  // desde donde se ve, no desde la opción anterior.
  const prevSegX = samePage ? [...app.querySelectorAll('.segmented')].map(seg => {
    const thumb = seg.querySelector('.seg-thumb');
    return thumb ? currentTranslate(thumb).x : null;
  }) : [];
  const enter = !seenTabs.has(tab);
  seenTabs.add(tab);
  const tabIdx = ['hoy','calendario','anadir','finanzas','ajustes'].indexOf(tab);
  const tabDir = prevTabIdx === null || prevTabIdx === tabIdx ? '' : tabIdx > prevTabIdx ? ' tab-in-right' : ' tab-in-left';
  prevTabIdx = tabIdx;
  const monthCls = monthSlide ? (monthSlide > 0 ? ' month-in-right' : ' month-in-left') : '';
  monthSlide = 0;
  const cb = $('#compact-bar');
  if (cb) cb.innerHTML = `<button type="button" class="cb-title" aria-label="${TAB_TITLES[tab]}. Volver arriba">${TAB_TITLES[tab]}</button>${
    tab === 'ajustes' ? '' : `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>`}`;
  app.innerHTML = `<div class="page${enter && !tabDir ? ' enter' : ''}${tabDir}${monthCls}">${
    tab === 'hoy' ? renderHoy()
    : tab === 'calendario' ? renderCalendario()
    : tab === 'finanzas' ? renderFinanzas()
    : renderAjustes()}</div>`;
  document.title = `${TAB_TITLES[tab]} · Áine`;
  resetOpenSwipe(); // las filas abiertas eran del DOM anterior
  for (const [id, value] of Object.entries(typed)) {
    const el = document.getElementById(id);
    if (el && app.contains(el)) el.value = value;
  }
  renderTabbar();
  bindSwipes(app);
  if (tab === 'calendario') bindCalendarSwipe(app);
  app.querySelectorAll('[data-action="day"]').forEach(el => {
    bindLongPress(el, () => openDayContext(el.dataset.date));
  });
  app.querySelectorAll('[data-action="movement"]').forEach(el => {
    bindLongPress(el, () => openMovementContext(el.dataset.id));
  });
  if (ae !== document.body && !$('.sheet')) {
    let restored = null;
    if (focusTab) restored = $(`#tabbar [data-tab="${focusTab}"]`);
    else if (focusCompact) restored = $('#compact-bar [data-action="search"]') || $('#compact-bar .cb-title');
    else if (focusInputId) restored = document.getElementById(focusInputId);
    else if (focusKey) {
      const sel = Object.entries(focusKey)
        .map(([k, v]) => `[data-${k}="${String(v).replace(/["\\]/g, '\\$&')}"]`).join('');
      restored = app.querySelector(sel);
    }
    // Si el control desapareció (pago apuntado, categoría borrada), el foco
    // cae en el título de la pestaña en vez de perderse en el body.
    if (!restored && (focusKey || focusInputId)) {
      restored = $('header.top h1', app);
      if (restored) restored.tabIndex = -1;
    }
    restored?.focus({ preventScroll: true });
  }
  // Segmentados: pastilla que desliza con muelle desde la opción anterior.
  app.querySelectorAll('.segmented').forEach((seg, si) => {
    const btns = [...seg.querySelectorAll('button')];
    const cur = btns.findIndex(b => b.classList.contains('active'));
    if (cur < 0 || btns.length < 2) return;
    const thumb = document.createElement('span');
    thumb.className = 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
    seg.prepend(thumb);
    thumb.style.width = `calc((100% - 8px) / ${btns.length})`;
    const from = prevSeg[si] >= 0 && prevSeg[si] < btns.length && prevSeg[si] !== cur ? prevSeg[si] : cur;
    thumb.style.transition = 'none';
    thumb.style.transform = prevSegX[si] !== null && prevSegX[si] !== undefined
      ? `translate3d(${prevSegX[si]}px,0,0)` : `translateX(${from * 100}%)`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      thumb.style.transition = '';
      thumb.style.transform = `translateX(${cur * 100}%)`;
    }));
  });
  labelGroups(app);
  // Estado accesible en segmentados y chips
  app.querySelectorAll('.segmented button, .chip[data-type], .chip[data-v]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.classList.contains('active')));
  });
  const calc = $('#calc-details', app);
  if (calc) calc.ontoggle = () => { prefs.calcOpen = calc.open; savePrefs(); };
  const usage = $('#storage-usage', app);
  if (usage) {
    const paintUsage = (used, quota) => {
      if (!usage.isConnected) return;
      const mb = n => (n / 1048576).toFixed(n < 1048576 ? 2 : 1).replace('.', ',');
      if (quota > 0) {
        const pct = Math.round(used / quota * 100);
        usage.innerHTML = `Áine usa unos ${mb(used)} MB de ${mb(quota)} MB disponibles (${pct} %).`
          + (pct >= 70 ? ' <strong style="color:var(--amber)">Ojo: pasa del 70 %; exporta una copia y libera espacio si puedes.</strong>' : '');
      } else usage.textContent = `Áine usa unos ${mb(used)} MB en este aparato.`;
    };
    if (navigator.storage?.estimate) navigator.storage.estimate()
      .then(e => paintUsage(e.usage || 0, e.quota || 0)).catch(() => paintUsage((safeGet(STORE_KEY) || '').length, 0));
    else paintUsage((safeGet(STORE_KEY) || '').length, 0);
  }
}
document.addEventListener('click', e => {
  if (isClickSuppressed() && e.target.closest('#cal-track,#week-track')) return;
  closeOpenSwipeOutside(e.target);
  const el = e.target.closest('[data-action]');
  if (!el) return;
  bumpChainToken();
  const a = el.dataset.action;
  const actions = {
    search: openSearch,
    setup: openSetup,
    import: () => { document.getElementById('import-file')?.click(); },
    export: exportBackup,
    'export-csv-movements': () => exportCSV('movements'),
    'export-csv-bote': () => exportCSV('bote'),
    'fin-pending': () => dispatch({ undo: false, persist: false,
      mutate: () => { finFilter.pendingOnly = !finFilter.pendingOnly; finShow = 120; } }),
    'fin-clear-filters': () => dispatch({ undo: false, persist: false,
      mutate: () => { finFilter = { accountId: '', category: '', range: 'mes', pendingOnly: false }; finShow = 120; } }),
    'fin-more': () => dispatch({ undo: false, persist: false, mutate: () => { finShow += 120; } }),
    'history-clear': () => { try { localStorage.removeItem(HISTORY_KEY); } catch { /* opcional */ }
      toast('Histórico borrado.'); render(); },
    'restore-auto': () => restoreAutoBackup(),
    'restore-auto-prev': () => restoreAutoBackup('prev'),
    adjust: () => openAdjustSheet(el.dataset.id),
    'bote-hoy': () => openBoteSheet(today()),
    'week-bote': () => openBoteSheet(el.dataset.date),
    'close-day': () => openCloseDay(today()),
    'open-day': () => openDaySheet(today()),
    'add-shift-today': () => openShiftSheet(today()),
    'quick-gasto': () => openMovementSheet(null, 'gasto'),
    'quick-ingreso': () => openMovementSheet(null, 'ingreso'),
    transfer: () => openTransferSheet(),
    'add-account': () => openAddAccount(),
    'cat-kind': () => dispatch({ undo: false, persist: false, mutate: () => { catKind = el.dataset.v; } }),
    'copy-week': () => {
      const base = el.dataset.base;
      const copyable = Array.from({ length: 7 }, (_, i) => i).some(i =>
        state.shifts.some(x => x.date === M.addDays(base, i)) &&
        !state.shifts.some(x => x.date === M.addDays(base, i + 7)) &&
        !state.bote.some(b => b.date === M.addDays(base, i + 7)));
      if (!copyable) { toast('Nada que copiar: la semana siguiente ya está marcada.'); return; }
      let copied = 0;
      dispatch({ msg: 'Semana copiada a la siguiente.', mutate: () => {
        for (let i = 0; i < 7; i++) {
          const from = M.addDays(base, i), to = M.addDays(base, i + 7);
          const sh = state.shifts.find(x => x.date === from);
          if (!sh || state.shifts.some(x => x.date === to)) continue;
          if (state.bote.some(b => b.date === to)) continue; // día con bote = trabajado, no se pisa
          state.shifts.push({ id: M.uid(), date: to,
            type: sh.type === 'trabajado' ? 'previsto' : sh.type,
            start: sh.start, end: sh.end, shiftMode: sh.shiftMode || 'seguido',
            start2: sh.start2 || null, end2: sh.end2 || null,
            breakMinutes: sh.breakMinutes || 0, note: sh.note || '', auto: false });
          copied++;
        }
      } });
    },
    pending: () => pendingItems()[Number(el.dataset.i)]?.action(),
    goto: () => dispatch({ undo: false, persist: false, mutate: () => { tab = el.dataset.tab; savePrefs(); },
      after: () => window.scrollTo({ top: 0, behavior: 'instant' }) }),
    day: () => openDaySheet(el.dataset.date),
    calview: () => { monthSlide = el.dataset.v === 'semana' ? 1 : -1; calView = el.dataset.v;
      if (calView === 'semana') { const f = calMonth + '-01'; calWeekBase = calMonth === today().slice(0, 7)
        ? M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7))
        : M.addDays(f, -((new Date(f + 'T12:00:00').getDay() + 6) % 7)); }
      savePrefs(); render(); },
    week: () => shiftWeek(Number(el.dataset.d)),
    'week-today': () => { const monday = M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7));
      monthSlide = (calWeekBase || monday) < monday ? 1 : -1;
      calWeekBase = monday; calMonth = today().slice(0, 7); render(); },
    'hora-more': () => dispatch({ undo: false, persist: false, mutate: () => { horaShow += 12; } }),
    'hora-edit': () => openHoraAdjust(state.hora.find(h => h.id === el.dataset.id)),
    month: () => dispatch({ undo: false, persist: false, mutate: () => { monthSlide = Number(el.dataset.d) > 0 ? 1 : -1; calMonth = shiftPeriod(calMonth, Number(el.dataset.d)); calWeekBase = null; },
      after: () => announce(capFirst(monthName(calMonth))) }),
    'month-jump': openMonthJump,
    today: () => dispatch({ undo: false, persist: false, mutate: () => { monthSlide = calMonth < today().slice(0, 7) ? 1 : -1; calMonth = today().slice(0, 7); calWeekBase = null; },
      after: () => announce(capFirst(monthName(calMonth))) }),
    'chart-month': () => { monthSlide = el.dataset.period > calMonth ? 1 : el.dataset.period < calMonth ? -1 : 0;
      chartSel = el.dataset.period; calMonth = clampPeriod(el.dataset.period); calWeekBase = null; render();
      announce(capFirst(monthName(calMonth))); },
    'hora-adjust': () => openHoraAdjust(),
    'vac-range': () => openSheet(`<h2>Vacaciones por rango</h2>
      ${field('Desde', `<input type="date" id="v-from" value="${today()}">`)}
      ${field('Hasta', `<input type="date" id="v-to" value="${today()}">`)}
      <p class="muted small">Cuentan como días ${vacMode()} (se cambia en Ajustes). Antes de marcar verás el recuento.</p>
      <button class="btn" id="v-save">Revisar y marcar</button>`, sheet => {
      $('#v-save', sheet).onclick = () => {
        const from = $('#v-from', sheet).value, to = $('#v-to', sheet).value;
        if (!M.isDateStr(from) || !M.isDateStr(to) || to < from) { toast('Rango no válido.'); return; }
        const span = Math.round((new Date(to + 'T12:00:00') - new Date(from + 'T12:00:00')) / 86400000) + 1;
        if (span > 366) { toast('El rango no puede superar un año.'); return; }
        let marked = 0, skippedBote = 0, already = 0, countable = 0, weekendHoliday = 0;
        const countableByYear = {};
        for (let i = 0; i < span; i++) {
          const d = M.addDays(from, i);
          const dow = new Date(d + 'T12:00:00').getDay();
          const isCountable = vacMode() === 'naturales' || (![0, 6].includes(dow) && !holidayName(d));
          if (state.bote.some(b => b.date === d)) { skippedBote++; continue; }
          const isAlready = state.shifts.some(x => x.date === d && x.type === 'vacaciones');
          if (isAlready) already++; else marked++;
          if (isCountable && !isAlready) { countable++; const y = d.slice(0, 4); countableByYear[y] = (countableByYear[y] || 0) + 1; }
          else if (!isCountable) weekendHoliday++;
        }
        if (!marked && !already) { toast('Nada que marcar: esos días tienen bote y quedan como trabajados.'); return; }
        const yearLines = Object.entries(countableByYear).sort()
          .map(([y, n]) => `En ${y} pasarías a ${vacUsedCount(Number(y)) + n} de ${dias(state.settings.vacationDays)} usados.`)
          .join('<br>') || 'No gastan días nuevos.';
        openSheetAfterClose(() => openSheet(`<h2>Confirmar vacaciones</h2>
          <p class="muted">Del ${fmtDate(from)} al ${fmtDate(to)}: <strong style="color:var(--text)">${dias(span)}</strong> en total.</p>
          <div class="bolsa-lines">
            Se marcan ${dias(marked)} nuevos${already ? ` · ${dias(already)} ya eran vacaciones` : ''}.<br>
            Gastan <strong style="color:var(--text)">${dias(countable)} ${vacMode()}</strong>${weekendHoliday && vacMode() === 'laborables' ? ` (${dias(weekendHoliday)} de fin de semana o festivo no gastan)` : ''}.<br>
            ${skippedBote ? `${dias(skippedBote)} con bote quedan como trabajados.<br>` : ''}
            ${yearLines}
          </div>
          <button class="btn" id="v-confirm" style="margin-top:14px">Marcar vacaciones</button>
          <button class="btn secondary" id="v-cancel" style="margin-top:10px">Cancelar</button>`, s2 => {
          $('#v-cancel', s2).onclick = () => closeSheet();
          $('#v-confirm', s2).onclick = () => {
            dispatch({ msg: skippedBote ? `Vacaciones marcadas (${skippedBote} con bote quedan trabajados).` : 'Vacaciones marcadas.', mutate: () => {
              for (let i = 0; i < span; i++) {
                const d = M.addDays(from, i);
                if (!M.isDateStr(d) || state.bote.some(b => b.date === d)) continue;
                const prev = state.shifts.find(x => x.date === d);
                state.shifts = state.shifts.filter(x => x.date !== d);
                state.shifts.push({ ...(prev || {}), id: prev?.id || M.uid(), date: d, type: 'vacaciones',
                  start: null, end: null, start2: null, end2: null, breakMinutes: 0,
                  note: prev?.note || '', auto: prev?.auto ?? false });
              }
            } });
            closeSheet();
          };
        }));
      };
    }),
    'fin-month': () => { monthSlide = Number(el.dataset.d) > 0 ? 1 : -1; finMonth = shiftPeriod(finMonth, Number(el.dataset.d)); finShow = 120; render(); announce(capFirst(monthName(finMonth))); },
    'fin-month-jump': () => openSheet(`<h2>Ir a un mes</h2>
      ${field('Mes', `<input type="month" id="fj-month" value="${finMonth}" placeholder="AAAA-MM" autocomplete="off">`)}
      <button class="btn" id="fj-go">Ir</button>`, sheet => {
      $('#fj-go', sheet).onclick = () => {
        const v = $('#fj-month', sheet).value;
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '0001-01') { monthSlide = v > finMonth ? 1 : -1; finMonth = clampPeriod(v); finShow = 120; closeSheet(); render(); announce(capFirst(monthName(finMonth))); }
      };
    }),
    movement: () => openMovementSheet(state.movements.find(m => m.id === el.dataset.id)),
    'delete-movement': () => deleteMovement(el.dataset.id),
    'add-movement': () => openMovementSheet(),
    'add-recurring': () => openRecurringSheet(),
    'add-scheduled': () => openScheduledSheet(),
    'fin-cat-kind': () => dispatch({ undo: false, persist: false, mutate: () => { finCatKind = el.dataset.v; } }),
    'category-menu': () => openCategoryMenu(el.dataset.kind, el.dataset.c),
    'payment-menu': () => openSheetAfterClose(() => actions['edit-payment']()),
    pay: () => openPaySheet(el.dataset.type, el.dataset.id, el.dataset.period),
    unpay: () => {
      const paid = el.dataset.type === 'recurring'
        ? !!state.recurring.find(r => r.id === el.dataset.id)?.paidPeriods?.[el.dataset.period]
        : !!state.scheduled.find(p => p.id === el.dataset.id)?.paidMovementId;
      if (!paid) return;
      dispatch({ msg: 'Pago desapuntado.', mutate: () => el.dataset.type === 'recurring'
        ? M.unpayRecurring(state, el.dataset.id, el.dataset.period)
        : M.unpayScheduled(state, el.dataset.id) });
    },
    'edit-payment': () => el.dataset.type === 'recurring'
      ? openRecurringSheet(state.recurring.find(r => r.id === el.dataset.id))
      : openScheduledSheet(state.scheduled.find(p => p.id === el.dataset.id)),
    'delete-payment': () => {
      const pay = el.dataset.type === 'recurring'
        ? state.recurring.find(r => r.id === el.dataset.id)
        : state.scheduled.find(p => p.id === el.dataset.id);
      if (pay) confirmDeletePayment(el.dataset.type, pay.id, pay.name);
    },
    theme: () => { const prev = state.settings.theme; state.settings.theme = el.dataset.v;
      if (!save()) state.settings.theme = prev; render(); },
    vibration: () => { state.settings.vibration = !state.settings.vibration;
      if (!save()) state.settings.vibration = !state.settings.vibration; render(); vibrate(); },
    'bote-income': () => {
      const enabled = !state.settings.boteIncome;
      openContextMenu(enabled ? 'El bote contará como ingreso' : 'El bote dejará de contar como ingreso', [
        { ico: 'check', label: 'Aplicar también a los botes ya apuntados', fn: () => dispatch({ msg: 'Ajuste del bote aplicado a todo.', mutate: () => {
            M.setBoteIncome(state, enabled, true);
          } }) },
        { ico: 'clock', label: 'Solo desde ahora', fn: () => dispatch({ msg: 'Ajuste del bote aplicado desde ahora.', mutate: () => {
            M.setBoteIncome(state, enabled, false);
          } }) },
      ]);
    },
    'vac-mode': () => { const prev = state.settings.vacationCountMode; state.settings.vacationCountMode = el.dataset.v;
      if (save()) toast('Modo de vacaciones guardado.'); else state.settings.vacationCountMode = prev; render(); },
    'add-local-holiday': () => {
      const d = $('#lh-date')?.value, n = $('#lh-name')?.value.trim().slice(0, 80);
      if (!M.isDateStr(d) || !n) { toast('Pon fecha y nombre del festivo.'); return; }
      $('#lh-name').value = ''; // que el repintado no resucite el nombre ya añadido
      dispatch({ msg: 'Festivo local añadido.', mutate: () => {
        const lh = state.settings.localHolidays;
        if (Array.isArray(lh)) {
          const ex = lh.find(x => (Array.isArray(x) ? x[0] : x?.date) === d);
          if (ex) { if (Array.isArray(ex)) ex[1] = n; else ex.name = n; }
          else lh.push({ date: d, name: n });
        } else if (lh && typeof lh === 'object') lh[d] = n;
        else state.settings.localHolidays = { [d]: n };
      } });
    },
    'del-local-holiday': () => dispatch({ msg: 'Festivo local quitado.', mutate: () => {
      const lh = state.settings.localHolidays, d = el.dataset.date;
      if (Array.isArray(lh)) state.settings.localHolidays = lh.filter(x => (Array.isArray(x) ? x[0] : x?.date) !== d);
      else if (lh && typeof lh === 'object') delete lh[d];
    } }),
    'export-corrupt': () => exportRawText(corrupt.raw, `aine-texto-original-${today()}.txt`),
    'corrupt-accept': () => {
      corrupt.decisionPending = false;
      if (save()) toast('Seguimos con lo recuperado. El texto original queda guardado aparte.');
      render();
    },
    'sync-login': () => openAuthSheet('in'),
    'sync-signup': () => openAuthSheet('up'),
    'sync-now': () => runSync('manual'),
    'sync-delete-cloud': () => openDeleteCloudSheet(),
    'sync-logout': async () => {
      bumpSyncGeneration(); // un sync en vuelo no aplica tras cerrar sesión
      await syncClient.signOut();
      setSyncStatus('local');
      toast('Sesión cerrada. Tus datos siguen en este dispositivo.');
      render();
    },
    'add-category': () => {
      const v = $('#new-category').value.trim();
      state.categories = M.normalizeCategories(state.categories);
      if (v && !state.categories[catKind].some(c => M.normalizeText(c) === M.normalizeText(v))) {
        state.categories[catKind].push(v.slice(0, 80));
        if (save()) $('#new-category').value = '';
        else state.categories[catKind].pop(); // sin sitio: no queda a medias en memoria
        render();
      }
      else if (v) toast('Esa categoría ya existe.');
    },
    'del-category': () => openDeleteCategory(catKind, el.dataset.c),
  };
  actions[a]?.();
});
document.addEventListener('change', e => {
  if (['fin-f-account', 'fin-f-category', 'fin-f-range'].includes(e.target.id)) {
    const key = { 'fin-f-account': 'accountId', 'fin-f-category': 'category', 'fin-f-range': 'range' }[e.target.id];
    finFilter = { ...finFilter, [key]: e.target.value }; finShow = 120;
    render();
    return;
  }
  if (e.target.id === 'import-file' && e.target.files[0]) { importFromFile(e.target.files[0]); e.target.value = ''; return; }
  // Ajustes con guardado inmediato al salir del campo, sin botón Guardar.
  const id = e.target.id;
  if (!['set-work', 'set-vac', 'set-salary', 'set-municipality'].includes(id)) return;
  const v = e.target.value;
  const prevSettings = { ...state.settings };
  if (id === 'set-work') {
    const w = parseFloat(String(v).replace(',', '.'));
    if (!(w > 0)) { toast('Jornada no válida: no se ha guardado.'); render(); return; }
    state.settings.workdayMinutes = Math.min(1440, Math.max(1, Math.round(w * 60)));
  } else if (id === 'set-vac') {
    const n = parseInt(v, 10);
    if (!(n >= 0)) { toast('Vacaciones no válidas: no se ha guardado.'); render(); return; }
    state.settings.vacationDays = Math.min(366, n);
  } else if (id === 'set-salary') {
    const cents = v.trim() ? M.parseEUR(v) : null;
    if (v.trim() && (cents === null || cents < 0)) { toast('Salario no válido: no se ha guardado.'); render(); return; }
    state.settings.salaryCents = cents;
  } else {
    state.settings.municipality = v.trim().slice(0, 60);
  }
  if (save()) toast('Ajuste guardado.');
  else Object.assign(state.settings, prevSettings); // sin sitio: no se finge guardado
  render();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { bumpChainToken(); closeSheet(); }
  if (e.key === 'Enter' && e.target.id === 'new-category') {
    e.preventDefault(); $('[data-action="add-category"]')?.click(); return;
  }
  if (e.key === 'Enter' && ['set-work', 'set-vac', 'set-salary', 'set-municipality'].includes(e.target.id)) {
    e.preventDefault(); e.target.blur(); return; // blur dispara el guardado inmediato
  }
  if (e.key === 'Tab') {
    const sheet = $('.sheet');
    if (!sheet) return;
    const focusables = [...sheet.querySelectorAll('button,input,select,textarea,[tabindex]')]
      .filter(el => !el.disabled && el.tabIndex >= 0 &&
        (el.checkVisibility ? el.checkVisibility() : el.offsetParent !== null));
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    const ae = document.activeElement;
    if (!sheet.contains(ae) || ae.tabIndex < 0) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && ae === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && ae === last) { e.preventDefault(); first.focus(); }
  }
});

$('#compact-bar')?.addEventListener('click', e => {
  if (!e.target.closest('[data-action="search"]')) scrollTopSmooth();
});
// Al rotar o redimensionar, cápsula y pastillas se recolocan sin re-renderizar
// (re-renderizar perdería el estado de una hoja abierta).
addEventListener('resize', () => {
  repositionPill(); // la pastilla segmentada va en %: se recoloca sola
});
const syncScrolled = () => document.body.classList.toggle('scrolled', scrollY > 96);
addEventListener('scroll', syncScrolled, { passive: true });
syncScrolled();
if (!corrupt.decisionPending) save(); // con datos dañados, nada se sobrescribe hasta decidir
render();
const openHashShortcut = () => {
  if (location.hash === '#cerrar-dia') openCloseDay(today());
  else if (location.hash === '#bote') openBoteSheet(today());
  else return;
  history.replaceState(null, '', location.pathname + location.search);
};
openHashShortcut();
addEventListener('hashchange', openHashShortcut);
// Errores globales: pantalla de rescate si la app no llegó a pintar; si ya
// funciona, aviso honesto sin tirar la pantalla que Adri está usando.
addEventListener('error', e => {
  if (!window.__aineBooted) showRescue(e.error || new Error(e.message || 'Error de arranque'));
  else toast('Algo ha fallado en segundo plano; tus datos guardados no se han tocado.');
});
addEventListener('unhandledrejection', e => {
  if (!window.__aineBooted) showRescue(e.reason instanceof Error ? e.reason : new Error(String(e.reason || 'Error de arranque')));
});
// Otra pestaña de Áine guarda: esta se pone al día sin recargar.
addEventListener('storage', e => {
  if (![STORE_KEY, LEGACY_STORE_KEY].includes(e.key) || !e.newValue) return;
  if (e.newValue === JSON.stringify(state)) return;
  try {
    const next = M.normalizeState(JSON.parse(e.newValue));
    if (!next) return;
    setState(ensureStateShape(next));
    // Lo guardado en otra pestaña manda: el deshacer de esta apuntaba a un
    // estado anterior a ese guardado y lo habría pisado entero.
    clearUndo();
    corrupt.decisionPending = false; corrupt.raw = null;
    skipTypedOnce = true;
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
  if (calMonth === prevMonth) calMonth = t.slice(0, 7);
  if (finMonth === prevMonth) finMonth = t.slice(0, 7);
  if ($('.sheet')) dayRefreshPending = true; else render();
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
addEventListener('pageshow', refreshIfNewDay);
setInterval(refreshIfNewDay, 60000);
// Pedir almacenamiento persistente: que el sistema no desaloje los datos.
try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch { /* sin persistencia */ }
// Enlace de recuperación del correo: #access_token=…&type=recovery.
// Se limpia de la URL antes de nada y se pide la contraseña nueva.
let recoveryPending = false;
if (location.hash.includes('access_token=') && !location.hash.includes('type=recovery')) {
  // Confirmación de cuenta: el token no debe quedarse en la URL.
  history.replaceState(null, '', location.pathname + location.search);
  toast('Correo confirmado. Entra con tu contraseña.', null, { duration: 7000 });
}
if (location.hash.includes('type=recovery')) {
  const params = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname + location.search);
  recoveryPending = true;
  syncClient.adoptRecoverySession(params)
    .then(ok => { if (ok) { render(); openNewPasswordSheet(); } })
    .catch(e => toast(syncErrorText(e), null, { duration: 9000 }))
    .finally(() => { recoveryPending = false; });
}
if (syncClient.session && !recoveryPending) runSync('start');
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
if (corrupt.raw) toast('Tus datos guardados están dañados y no se ha sobrescrito nada: revisa el aviso en Hoy o en Ajustes.', null, { duration: 8000 });
if ('serviceWorker' in navigator) {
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
    }, { actionLabel: 'Actualizar', duration: 30000, keepUndo: true, noRender: true });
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
