// Tabla de acciones (v11 Fase 5.3): antes se recreaba en cada clic
// dentro de app.js; ahora es una factory creada una sola vez y cada
// handler recibe el elemento pulsado. app.js solo escucha el clic,
// busca la acción y avisa en desarrollo si no existe. Las mutaciones
// pasan por dispatch (5.2); la navegación vive en `nav` (getters y
// setters de app.js) y el estado se pide fresco con getState().
import * as M from './model.js';
import { $, fmtDate, monthName, capFirst, announce } from './util.js';
import { VERSION } from './constants.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js */
export function createActions(ctx) {
  const { getState, savePrefs, render, toast, dispatch, nav, prefs,
    corrupt, today, clampPeriod, shiftPeriod, vacMode, vacUsedCount,
    holidayName, dias, vibrate, pendingItems, openSheet, closeSheet,
    openSheetAfterClose, openSearch, openSetup, openAdjustSheet,
    openBoteSheet, openCloseDay, openDaySheet, openShiftSheet,
    openMovementSheet, openTransferSheet, openAddAccount,
    openRecurringSheet, openScheduledSheet, openCategoryMenu,
    openDeleteCategory, openHoraAdjust, openMonthJump, openContextMenu,
    openPaymentContext, openMovementContext, deleteMovement,
    confirmDeletePayment, openPaySheet, exportBackup, exportCSV,
    exportRawText, importFromFile, restoreAutoBackup, openAuthSheet,
    openDeleteCloudSheet, openDeleteAccountSheet, openE2ESheet, runSync, syncClient,
    setSyncStatus, bumpSyncGeneration, field, clearHistory, exportErrorLog, clearErrorLog, gesturesOff, setGesturesOff } = ctx;
  const actions = {
  search: openSearch,
  setup: openSetup,
  import: el => { document.getElementById('import-file')?.click(); },
  export: exportBackup,
  'backup-remind': el => dispatch({ undo: false, persist: false,
    msg: 'Te lo recuerdo en 7 días.',
    mutate: () => { prefs.backupRemindAt = Date.now() + 7 * 864e5; savePrefs(); } }),
  'fin-chart-month': el => dispatch({ undo:false, persist:false, mutate:()=>{ nav.chartSel=el.dataset.period; } }),
  'fin-filters': el => dispatch({ undo: false, persist: false,
    mutate: () => { nav.finFiltersOpen = !nav.finFiltersOpen; } }),
  'export-csv-movements': el => exportCSV('movements'),
  'export-csv-bote': el => exportCSV('bote'),
  'fin-pending': el => dispatch({ undo: false, persist: false,
    mutate: () => { nav.finFilter.pendingOnly = !nav.finFilter.pendingOnly; nav.finShow = 120; } }),
  'fin-clear-filters': el => dispatch({ undo: false, persist: false,
    mutate: () => { nav.finFilter = { accountId: '', category: '', range: 'mes', pendingOnly: false }; nav.finShow = 120; } }),
  'fin-more': el => dispatch({ undo: false, persist: false, mutate: () => { nav.finShow += 120; } }),
  'history-clear': el => dispatch({ undo: false, persist: false,
    msg: 'Histórico borrado.', mutate: () => clearHistory() }),
  'export-error-log': el => exportRawText(exportErrorLog(), `aine-errores-${today()}.txt`),
  'clear-error-log': el => dispatch({ undo: false, persist: false,
    msg: 'Registro de errores borrado.', mutate: () => clearErrorLog() }),
  'gestures-toggle': el => dispatch({ undo: false, persist: false,
    msg: gesturesOff() ? 'Gestos avanzados activados.' : 'Gestos avanzados apagados: asa, cabecera y ⋯ siguen funcionando.',
    mutate: () => setGesturesOff(!gesturesOff()) }),
  'restore-auto': el => restoreAutoBackup(),
  'restore-auto-prev': el => restoreAutoBackup('prev'),
  'restore-auto-prev2': el => restoreAutoBackup('prev2'),
  adjust: el => openAdjustSheet(el.dataset.id),
  'bote-hoy': el => openBoteSheet(el.dataset.date || today()),
  'hero-detail': el => { const d = /** @type {HTMLDetailsElement|null} */ (document.getElementById('calc-details')); if (d) { d.open = !d.open; prefs.calcOpen = d.open; savePrefs(); d.scrollIntoView({behavior:'smooth',block:'nearest'}); } },
  'week-bote': el => openBoteSheet(el.dataset.date),
  'close-day': el => openCloseDay(el.dataset.date || today()),
  'open-day': el => openDaySheet(el.dataset.date || today()),
  'add-shift-today': el => openShiftSheet(today()),
  'quick-gasto': el => openMovementSheet(null, 'gasto'),
  'quick-ingreso': el => openMovementSheet(null, 'ingreso'),
  transfer: el => openTransferSheet(),
  'add-account': el => openAddAccount(),
  'copy-week': el => {
    const base = el.dataset.base;
    // Regla en el modelo (M.copyWeek); aquí solo se avisa si no hay
    // nada copiable, sin mutar fuera de dispatch.
    const copyable = Array.from({ length: 7 }, (_, i) => i).some(i =>
      getState().shifts.some(x => x.date === M.addDays(base, i)) &&
      !getState().shifts.some(x => x.date === M.addDays(base, i + 7)) &&
      !getState().bote.some(b => b.date === M.addDays(base, i + 7)));
    if (!copyable) { toast('Nada que copiar: la semana siguiente ya está marcada.', null, { kind: 'error' }); return; }
    dispatch({ msg: 'Semana copiada a la siguiente.',
      mutate: () => M.copyWeek(getState(), base) });
  },
  pending: el => pendingItems().find(p => p.key === el.dataset.key)?.action(),
  goto: el => dispatch({ undo: false, persist: false, mutate: () => { nav.tab = el.dataset.tab;
      nav.pendingScroll = el.dataset.scroll || null; savePrefs(); },
    after: () => { if (!nav.pendingScroll) window.scrollTo({ top: 0, behavior: 'instant' }); } }),
  day: el => openDaySheet(el.dataset.date),
  'hora-more': el => dispatch({ undo: false, persist: false, mutate: () => { nav.horaShow += 12; } }),
  'hora-edit': el => openHoraAdjust(getState().hora.find(h => h.id === el.dataset.id)),
  month: el => dispatch({ undo: false, persist: false, mutate: () => { nav.monthSlide = Number(el.dataset.d) > 0 ? 1 : -1; nav.calMonth = shiftPeriod(nav.calMonth, Number(el.dataset.d)); },
    after: () => announce(capFirst(monthName(nav.calMonth))) }),
  'month-jump': openMonthJump,
  today: el => dispatch({ undo: false, persist: false, mutate: () => { nav.monthSlide = nav.calMonth < today().slice(0, 7) ? 1 : -1; nav.calMonth = today().slice(0, 7); },
    after: () => announce(capFirst(monthName(nav.calMonth))) }),
  'chart-month': el => dispatch({ undo: false, persist: false, mutate: () => {
      nav.monthSlide = el.dataset.period > nav.calMonth ? 1 : el.dataset.period < nav.calMonth ? -1 : 0;
      nav.chartSel = el.dataset.period; nav.calMonth = clampPeriod(el.dataset.period);
    }, after: () => announce(capFirst(monthName(nav.calMonth))) }),
  'hora-adjust': el => openHoraAdjust(),
  'vac-range': el => openSheet(`<h2>Vacaciones por rango</h2>
    ${field('Desde', `<input type="date" id="v-from" value="${today()}">`)}
    ${field('Hasta', `<input type="date" id="v-to" value="${today()}">`)}
    <p class="muted small">Cuentan como días ${vacMode()} (se cambia en Ajustes). Antes de marcar verás el recuento.</p>
    <button class="btn" id="v-save">Revisar y marcar</button>`, sheet => {
    $('#v-save', sheet).onclick = () => {
      const from = $('#v-from', sheet).value, to = $('#v-to', sheet).value;
      if (!M.isDateStr(from) || !M.isDateStr(to) || to < from) { toast('Rango no válido.', null, { kind: 'error' }); return; }
      const span = Math.round((new Date(to + 'T12:00:00').getTime() - new Date(from + 'T12:00:00').getTime()) / 86400000) + 1;
      if (span > 366) { toast('El rango no puede superar un año.', null, { kind: 'error' }); return; }
      const { marked, skippedBote, already, countable, weekendHoliday, countableByYear } =
        M.vacationRangePlan(getState(), from, to,
          { mode: vacMode(), holidayName });
      if (!marked && !already) { toast('Nada que marcar: esos días tienen bote y quedan como trabajados.', null, { kind: 'error' }); return; }
      const yearLines = Object.entries(countableByYear).sort()
        .map(([y, n]) => `En ${y} pasarías a ${vacUsedCount(Number(y)) + n} de ${dias(getState().settings.vacationDays)} usados.`)
        .join('<br>') || 'No gastan días nuevos.';
      openSheetAfterClose(() => openSheet(`<h2>Confirmar vacaciones</h2>
        <p class="muted">Del ${fmtDate(from)} al ${fmtDate(to)}: <strong class="text-strong">${dias(span)}</strong> en total.</p>
        <div class="bolsa-lines">
          Se marcan ${dias(marked)} nuevos${already ? ` · ${dias(already)} ya eran vacaciones` : ''}.<br>
          Gastan <strong class="text-strong">${dias(countable)} ${vacMode()}</strong>${weekendHoliday && vacMode() === 'laborables' ? ` (${dias(weekendHoliday)} de fin de semana o festivo no gastan)` : ''}.<br>
          ${skippedBote ? `${dias(skippedBote)} con bote quedan como trabajados.<br>` : ''}
          ${yearLines}
        </div>
        <button class="btn mt-14" id="v-confirm">Marcar vacaciones</button>
        <button class="btn secondary mt-10" id="v-cancel">Cancelar</button>`, s2 => {
        $('#v-cancel', s2).onclick = () => closeSheet();
        $('#v-confirm', s2).onclick = () => {
          dispatch({ msg: skippedBote ? `Vacaciones marcadas (${skippedBote} con bote quedan trabajados).` : 'Vacaciones marcadas.',
            mutate: () => M.markVacationRange(getState(), from, to) });
          closeSheet();
        };
      }));
    };
  }),
  'fin-month': el => dispatch({ undo: false, persist: false, mutate: () => {
      nav.monthSlide = Number(el.dataset.d) > 0 ? 1 : -1;
      nav.finMonth = shiftPeriod(nav.finMonth, Number(el.dataset.d)); nav.finShow = 120;
    }, after: () => announce(capFirst(monthName(nav.finMonth))) }),
  'fin-month-jump': el => openSheet(`<h2>Ir a un mes</h2>
    ${field('Mes', `<input type="month" id="fj-month" value="${nav.finMonth}" placeholder="AAAA-MM" autocomplete="off">`)}
    <button class="btn" id="fj-go">Ir</button>`, sheet => {
    $('#fj-go', sheet).onclick = () => {
      const v = $('#fj-month', sheet).value;
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '0001-01') {
        closeSheet();
        dispatch({ undo: false, persist: false, mutate: () => {
          nav.monthSlide = v > nav.finMonth ? 1 : -1;
          nav.finMonth = clampPeriod(v); nav.finShow = 120;
        }, after: () => announce(capFirst(monthName(nav.finMonth))) });
      }
    };
  }),
  movement: el => openMovementSheet(getState().movements.find(m => m.id === el.dataset.id)),
  'delete-movement': el => deleteMovement(el.dataset.id),
  'add-movement': el => openMovementSheet(),
  'add-recurring': el => openRecurringSheet(),
  'add-scheduled': el => openScheduledSheet(),
  'fin-cat-kind': el => dispatch({ undo: false, persist: false, mutate: () => { nav.finCatKind = el.dataset.v; } }),
  'category-menu': el => openCategoryMenu(el.dataset.kind, el.dataset.c),
  'payment-menu': el => openPaymentContext(el.dataset.type, el.dataset.id, el.dataset.period),
  'movement-menu': el => openMovementContext(el.dataset.id),
  pay: el => openPaySheet(el.dataset.type, el.dataset.id, el.dataset.period),
  'pay-other': el => openPaySheet(el.dataset.type, el.dataset.id, el.dataset.period),
  unpay: el => {
    const paid = el.dataset.type === 'recurring'
      ? !!getState().recurring.find(r => r.id === el.dataset.id)?.paidPeriods?.[el.dataset.period]
      : !!getState().scheduled.find(p => p.id === el.dataset.id)?.paidMovementId;
    if (!paid) return;
    dispatch({ msg: 'Pago desapuntado.', mutate: () => el.dataset.type === 'recurring'
      ? M.unpayRecurring(getState(), el.dataset.id, el.dataset.period)
      : M.unpayScheduled(getState(), el.dataset.id) });
  },
  'skip-payment': el => {
    if (el.dataset.type !== 'recurring' || !el.dataset.period) return;
    try {
      dispatch({ msg: el.dataset.v === 'unskip' ? 'Pago contado otra vez.' : 'Mes omitido.',
        mutate: () => el.dataset.v === 'unskip'
          ? M.unskipRecurring(getState(), el.dataset.id, el.dataset.period)
          : M.skipRecurring(getState(), el.dataset.id, el.dataset.period) });
    } catch (err) { toast(err.message, null, { kind: 'error' }); }
  },
  'spend-horizon': el => dispatch({ undo: false,
    msg: 'Horizonte de «puedes gastar» guardado.', mutate: () => {
      getState().settings.spendHorizon = el.dataset.v === 'payday' ? 'payday' : 'month';
      if (getState().settings.spendHorizon === 'payday' &&
          !M.isDateStr(getState().settings.nextPayDate))
        getState().settings.nextPayDate = M.addDays(today(), 30);
    } }),
  'edit-payment': el => el.dataset.type === 'recurring'
    ? openRecurringSheet(getState().recurring.find(r => r.id === el.dataset.id))
    : openScheduledSheet(getState().scheduled.find(p => p.id === el.dataset.id)),
  'delete-payment': el => {
    const pay = el.dataset.type === 'recurring'
      ? getState().recurring.find(r => r.id === el.dataset.id)
      : getState().scheduled.find(p => p.id === el.dataset.id);
    if (pay) confirmDeletePayment(el.dataset.type, pay.id, pay.name);
  },
  theme: el => dispatch({ undo: false,
    mutate: () => { getState().settings.theme = el.dataset.v; } }),
  vibration: el => dispatch({ undo: false,
    mutate: () => { getState().settings.vibration = !getState().settings.vibration; },
    after: () => vibrate() }),
  'bote-income': el => {
    const enabled = !getState().settings.boteIncome;
    openContextMenu(enabled ? 'El bote contará como ingreso' : 'El bote dejará de contar como ingreso', [
      { ico: 'check', label: 'Aplicar también a los botes ya apuntados', fn: () => dispatch({ msg: 'Ajuste del bote aplicado a todo.', mutate: () => {
          M.setBoteIncome(getState(), enabled, true);
        } }) },
      { ico: 'clock', label: 'Solo desde ahora', fn: () => dispatch({ msg: 'Ajuste del bote aplicado desde ahora.', mutate: () => {
          M.setBoteIncome(getState(), enabled, false);
        } }) },
    ]);
  },
  'vac-mode': el => dispatch({ undo: false, msg: 'Modo de vacaciones guardado.',
    mutate: () => { getState().settings.vacationCountMode = el.dataset.v; } }),
  'holiday-region': el => dispatch({ undo: false, msg: 'Festivos de referencia guardados.',
    mutate: () => { getState().settings.region =
      el.dataset.v === 'nacionales' ? 'nacionales' : 'comunitat-valenciana'; } }),
  'add-local-holiday': el => {
    const d = $('#lh-date')?.value, n = $('#lh-name')?.value.trim().slice(0, 80);
    if (!M.isDateStr(d) || !n) { toast('Pon fecha y nombre del festivo.', null, { kind: 'error' }); return; }
    $('#lh-name').value = ''; // que el repintado no resucite el nombre ya añadido
    dispatch({ msg: 'Festivo local añadido.', mutate: () => {
      const lh = getState().settings.localHolidays;
      if (Array.isArray(lh)) {
        const ex = lh.find(x => (Array.isArray(x) ? x[0] : x?.date) === d);
        if (ex) { if (Array.isArray(ex)) ex[1] = n; else ex.name = n; }
        else lh.push({ date: d, name: n });
      } else if (lh && typeof lh === 'object') lh[d] = n;
      else getState().settings.localHolidays = { [d]: n };
    } });
  },
  'del-local-holiday': el => dispatch({ msg: 'Festivo local quitado.', mutate: () => {
    const lh = getState().settings.localHolidays, d = el.dataset.date;
    if (Array.isArray(lh)) getState().settings.localHolidays = lh.filter(x => (Array.isArray(x) ? x[0] : x?.date) !== d);
    else if (lh && typeof lh === 'object') delete lh[d];
  } }),
  'export-corrupt': el => exportRawText(corrupt.raw, `aine-texto-original-${today()}.txt`),
  'corrupt-accept': el => dispatch({ undo: false,
    msg: 'Seguimos con lo recuperado. El texto original queda guardado aparte.',
    mutate: () => { corrupt.decisionPending = false; } }),
  'sync-login': el => openAuthSheet('in'),
  // Botón «Comprobar actualización» de Diagnóstico: el aviso automático
  // duraba 30 s y si no se veía, no había forma de actualizar desde la
  // app. Aquí la comprobación es a petición, con activación inmediata
  // (SKIP_WAITING + recarga al tomar el control) o el aviso de que ya
  // estás en la última versión.
  'check-update': async () => {
    if (!('serviceWorker' in navigator)) {
      toast('Este navegador no guarda la app sin conexión: recarga la página para cargar la versión más reciente.', null, { kind: 'info', duration: 7000 });
      return;
    }
    toast('Comprobando actualización…', null, { kind: 'info', duration: 3000 });
    try {
      const reg = (await navigator.serviceWorker.getRegistration()) ||
        await navigator.serviceWorker.register('sw.js?v=' + VERSION);
      // Verdad cruda del servidor: URL única + no-store. Ni el caché del
      // navegador ni el del proxy pueden responder con un sw.js viejo.
      const truth = async url => {
        try {
          const sep = url.includes('?') ? '&' : '?';
          const t = await (await fetch(url + sep + '_=' + Date.now(), { cache: 'no-store' })).text();
          return t.match(/CACHE = '([^']+)'/)?.[1] || null;
        } catch { return null; }
      };
      const remote = await truth('sw.js');
      await reg.update().catch(() => {});
      let worker = reg.waiting || reg.installing;
      if (!worker && remote && remote !== VERSION) {
        // El registro sigue con la URL vieja: registramos la URL con la
        // versión nueva (query única) para forzar la descarga limpia.
        const r2 = await navigator.serviceWorker.register('sw.js?v=' + remote).catch(() => null);
        worker = r2 ? (r2.waiting || r2.installing) : null;
      }
      if (worker) {
        const installed = await new Promise(res => {
          if (worker.state === 'installed' || worker.state === 'activated') return res(true);
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' || worker.state === 'activated') res(true);
            else if (worker.state === 'redundant') res(false);
          });
        });
        if (!installed) {
          toast('No se pudo preparar la actualización: inténtalo otra vez.', null, { kind: 'error' });
          return;
        }
        let done = false;
        const go = () => { if (!done) { done = true; location.reload(); } };
        navigator.serviceWorker.addEventListener('controllerchange', go, { once: true });
        setTimeout(go, 2500); // página no controlada: sin controllerchange
        worker.postMessage({ type: 'SKIP_WAITING' });
        toast('Actualizando…', null, { kind: 'info', duration: 3000 });
        return;
      }
      if (remote && remote !== VERSION) {
        // Hay versión en el servidor y no se pudo activar: recarga con
        // URL única para que ni el HTML ni los assets vengan de caché.
        location.replace(location.pathname + '?_=' + Date.now());
        return;
      }
      const activeV = reg.active ? await truth(reg.active.scriptURL) : null;
      if (activeV && activeV !== VERSION) {
        // La página va desfasada del service worker: recarga y que el
        // service worker sirva el conjunto entero fresco.
        location.replace(location.pathname + '?_=' + Date.now());
        return;
      }
      toast(`Estás en la última versión (${VERSION}).`, null, { kind: 'info', duration: 5000 });
    } catch {
      toast('No se pudo comprobar la actualización: revisa la conexión.', null, { kind: 'error' });
    }
  },
  'sync-signup': el => openAuthSheet('up'),
  'sync-now': el => runSync('manual'),
  'sync-delete-cloud': el => openDeleteCloudSheet(),
  'sync-delete-account': el => openDeleteAccountSheet(),
  'sync-e2e': el => openE2ESheet(),
  'sync-logout': async () => {
    bumpSyncGeneration(); // un sync en vuelo no aplica tras cerrar sesión
    await syncClient.signOut();
    setSyncStatus('local');
    toast('Sesión cerrada. Tus datos siguen en este dispositivo.', null, { kind: 'ok' });
    render();
  },
  'add-category': el => {
    const v = $('#new-category').value.trim();
    const kind = el.dataset.kind || nav.finCatKind;
    const cats = M.normalizeCategories(getState().categories);
    if (!v) return;
    if (cats[kind].some(c => M.normalizeText(c) === M.normalizeText(v))) {
      toast('Esa categoría ya existe.', null, { kind: 'error' }); return;
    }
    dispatch({ undo: false, mutate: () => {
        getState().categories = M.normalizeCategories(getState().categories);
        getState().categories[kind].push(v.slice(0, 80));
      }, after: () => { const input = $('#new-category'); if (input) input.value = ''; } });
  },
  'del-category': el => openDeleteCategory(el.dataset.kind || nav.finCatKind, el.dataset.c),
  };
  function handleChange(e) {
    if (['fin-f-account', 'fin-f-category', 'fin-f-range'].includes(e.target.id)) {
      const key = { 'fin-f-account': 'accountId', 'fin-f-category': 'category', 'fin-f-range': 'range' }[e.target.id];
      dispatch({ undo: false, persist: false, mutate: () => {
        nav.finFilter = { ...nav.finFilter, [key]: e.target.value }; nav.finShow = 120;
      } });
      return;
    }
    if (e.target.id === 'import-file' && e.target.files[0]) {
      importFromFile(e.target.files[0]); e.target.value = ''; return;
    }
    // Ajustes con guardado inmediato al salir del campo, sin botón
    // Guardar. Validar primero; mutar solo dentro de dispatch (5.2),
    // que restaura el estado si guardar falla.
    const id = e.target.id;
    if (!['set-work', 'set-vac', 'set-salary', 'set-municipality', 'set-next-pay', 'set-weekly-contract', 'set-day-cutoff'].includes(id)) return;
    const v = e.target.value;
    const invalid = msg => { toast(msg, null, { kind: 'error' }); render(); };
    let apply;
    if (id === 'set-work') {
      const w = parseFloat(String(v).replace(',', '.'));
      if (!(w > 0)) { invalid('Jornada no válida: no se ha guardado.'); return; }
      apply = () => { getState().settings.workdayMinutes =
        Math.min(1440, Math.max(1, Math.round(w * 60))); };
    } else if (id === 'set-vac') {
      const n = parseInt(v, 10);
      if (!(n >= 0)) { invalid('Vacaciones no válidas: no se ha guardado.'); return; }
      apply = () => { getState().settings.vacationDays = Math.min(366, n); };
    } else if (id === 'set-salary') {
      const cents = v.trim() ? M.parseEUR(v) : null;
      if (v.trim() && (cents === null || cents < 0)) {
        invalid('Salario no válido: no se ha guardado.'); return;
      }
      apply = () => { getState().settings.salaryCents = cents; };
    } else if (id === 'set-next-pay') {
      if (!M.isDateStr(v)) { invalid('Fecha de cobro no válida: no se ha guardado.'); return; }
      apply = () => { getState().settings.nextPayDate = v;
        getState().settings.spendHorizon = 'payday'; };
    } else if (id === 'set-weekly-contract') {
      const w = v.trim() ? parseFloat(String(v).replace(',', '.')) : 0;
      if (!(w >= 0) || w > 168) { invalid('Contrato semanal no válido: no se ha guardado.'); return; }
      apply = () => { if (w > 0) getState().settings.weeklyContractMinutes = Math.round(w * 60);
        else delete getState().settings.weeklyContractMinutes; };
    } else if (id === 'set-day-cutoff') {
      const n = parseInt(v, 10);
      if (!(n >= 0 && n <= 12)) { invalid('Hora de cambio de día no válida (0-12): no se ha guardado.'); return; }
      apply = () => { if (n > 0) getState().settings.dayCutoffHour = n;
        else delete getState().settings.dayCutoffHour; };
    } else {
      apply = () => { getState().settings.municipality = v.trim().slice(0, 60); };
    }
    dispatch({ undo: false, msg: 'Ajuste guardado.', mutate: apply });
  }
  return { actions, handleChange };
}