// Tabla de acciones (v11 Fase 5.3): antes se recreaba en cada clic
// dentro de app.js; ahora es una factory creada una sola vez y cada
// handler recibe el elemento pulsado. app.js solo escucha el clic,
// busca la acción y avisa en desarrollo si no existe. Las mutaciones
// pasan por dispatch (5.2); la navegación vive en `nav` (getters y
// setters de app.js) y el estado se pide fresco con getState().
import * as M from './model.js';
import { $, fmtDate, monthName, capFirst, announce, diasConModo, parseHoursText, parseIntStrict, esc, icon, sepCorto } from './util.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js */
export function createActions(ctx) {
  const { getState, savePrefs, render, toast, dispatch, nav, prefs,
    corrupt, today, clampPeriod, shiftPeriod, vacMode, vacUsedCount,
    holidayName, dias, vibrate, pendingItems, openSheet, closeSheet, closeSheetIfCurrent,
    openSheetAfterClose, openSearch, openSetup, openAdjustSheet,
    openBoteSheet, openCloseDay, openDaySheet, openShiftSheet,
    openMovementSheet, openTransferSheet, openAddAccount,
    openRecurringSheet, openScheduledSheet, openCategoryMenu,
    openDeleteCategory, openHoraAdjust, openMonthJump, openContextMenu,
    openPaymentContext, openMovementContext, deleteMovement,
    confirmDeletePayment, openPaySheet, exportBackup, exportCSV,
    exportRawText, importFromFile, importCsvFromFile, restoreAutoBackup, openAuthSheet,
    openDeleteCloudSheet, openDeleteAccountSheet, openE2ESheet, runSync, syncClient,
    setSyncStatus, bumpSyncGeneration, field, clearHistory, exportErrorLog, clearErrorLog, gesturesOff, setGesturesOff, deleteLegacyCopy } = ctx;
  // v280: id obsoleto avisa, no abre «nuevo».
  const stale = () => toast('Eso ya no está.', null, { kind: 'error' });
  const actions = {
  search: openSearch,
  setup: openSetup,
  import: el => { document.getElementById('import-file')?.click(); },
  'import-csv': el => { document.getElementById('import-csv-file')?.click(); },
  export: exportBackup,
  'backup-remind': el => dispatch({ undo: false, persist: false,
    msg: 'Te lo recuerdo en 7 días.',
    mutate: () => { prefs.backupRemindAt = Date.now() + 7 * 864e5; savePrefs(); } }),
  // v274: zona ampliada con pseudo; manda el centro más cercano (como chart-month).
  'fin-chart-month': (el, e) => {
    let period = el.dataset.period;
    if (e?.clientX) { // v303: pointerdown trae detail 0 pero clientX válido; teclado clientX 0
      let best = Infinity;
      for (const b of el.closest('.fin-chart-bars')?.querySelectorAll('[data-action="fin-chart-month"]') || []) {
        const r = b.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - e.clientX);
        if (d < best) { best = d; period = b.dataset.period; }
      }
    }
    dispatch({ undo:false, persist:false, mutate:()=>{ nav.chartSel=period; } });
  },
  'fin-filters': el => dispatch({ undo: false, persist: false,
    mutate: () => { nav.finFiltersOpen = !nav.finFiltersOpen; } }),
  'export-csv-movements': el => exportCSV('movements'),
  'export-csv-bote': el => exportCSV('bote'),
  'fin-pending': el => dispatch({ undo: false, persist: false,
    mutate: () => { nav.finFilter.pendingOnly = !nav.finFilter.pendingOnly; nav.finShow = 30; } }),
  'fin-clear-filters': el => dispatch({ undo: false, persist: false,
    mutate: () => { nav.finFilter = { accountId: '', category: '', range: 'mes', pendingOnly: false }; nav.finShow = 30; } }),
  'fin-more': el => dispatch({ undo: false, persist: false, mutate: () => { nav.finShow += 60; } }),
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
  adjust: el => getState().accounts.some(a => a.id === el.dataset.id)
    ? openAdjustSheet(el.dataset.id) : stale(),
  'bote-hoy': el => openBoteSheet(el.dataset.date || today()),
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
    if (!copyable) {
      const hasSource = Array.from({ length: 7 }, (_, i) => i)
        .some(i => getState().shifts.some(x => x.date === M.addDays(base, i)));
      toast(hasSource
        ? 'Nada que copiar: la semana siguiente ya está marcada.'
        : 'Nada que copiar: esta semana no tiene turnos marcados.',
        null, { kind: 'error' }); return;
    }
    dispatch({ msg: 'Semana copiada a la siguiente.',
      mutate: () => M.copyWeek(getState(), base) });
  },
  pending: el => pendingItems().find(p => p.key === el.dataset.key)?.action(),
  goto: el => dispatch({ undo: false, persist: false, mutate: () => {
      // Push iOS desde Ajustes (Cuentas/Presupuestos/Categorías a
      // Finanzas): entra desde la derecha y el borde izquierdo vuelve.
      if (el.dataset.push && nav.tab === 'ajustes' && el.dataset.tab !== nav.tab) {
        nav.pushFrom = nav.tab; nav.pushBack = nav.tab; nav.pushBackSub = nav.subView;
      }
      nav.tab = el.dataset.tab; nav.subView = null;
      // v280: Ajustes→Finanzas aterriza en el mes en curso.
      if (el.dataset.finCurrent) { nav.finMonth = today().slice(0, 7); nav.finShow = 30; }
      nav.pendingScroll = el.dataset.scroll || null; savePrefs(); },
    after: () => {} }),
  'spend-breakdown': () => {
    const f = M.forecast(getState(), today());
    const horizon = f.horizonDate; // v325: payday reserva antes del cobro
    const rows = f.reservedPayments.map(p => `<div class="totals-line"><span>${esc(p.name)} · ${fmtDate(p.date, { day:'numeric', month:'short' })}</span><strong>−${M.fmtEUR(p.amountCents)}</strong></div>`).join('');
    openSheet(`<h2>Puedes gastar</h2>
      <p class="muted small">Hasta el ${fmtDate(horizon, { day:'numeric', month:'long' })}. Solo pagos ya apuntados o previstos en ese horizonte; sin nómina futura.</p>
      <div class="totals-line"><span>Saldo que cuenta</span><strong>${M.fmtEUR(f.spendable)}</strong></div>
      ${rows || '<p class="muted small">Sin pagos reservados en el horizonte.</p>'}
      ${f.goalsCents ? `<div class="totals-line"><span>Apartado en metas</span><strong>−${M.fmtEUR(f.goalsCents)}</strong></div>` : ''}
      <div class="totals-line"><span>Puedes gastar</span><strong>${M.fmtEUR(f.puedesGastar)}</strong></div>
      ${f.excludedCents ? `<p class="muted small">Fuera de esta cifra: ${M.fmtEUR(f.excludedCents)} en cuentas excluidas.</p>` : ''}`);
  },
  // v195: subpantalla push dentro de la pestaña (índice de Ajustes,
  // «Resumen del año» de Calendario) con el push/pop de siempre.
  'push-view': el => dispatch({ undo: false, persist: false, mutate: () => {
      nav.subScroll = window.scrollY; nav.subView = el.dataset.v; nav.subAnim = 'push'; } }),
  'pop-view': el => dispatch({ undo: false, persist: false, mutate: () => {
      nav.subView = null; nav.subAnim = 'pop'; } }),
  day: el => openDaySheet(el.dataset.date),
  'hora-more': el => dispatch({ undo: false, persist: false, mutate: () => { nav.horaShow += 12; } }),
  'hora-edit': el => { const h = getState().hora.find(x => x.id === el.dataset.id);
    return h ? openHoraAdjust(h) : stale(); },
  month: el => dispatch({ undo: false, persist: false, mutate: () => { nav.monthSlide = Number(el.dataset.d) > 0 ? 1 : -1; nav.calMonth = shiftPeriod(nav.calMonth, Number(el.dataset.d)); },
    after: () => announce(capFirst(monthName(nav.calMonth))) }),
  // v217 (S4): Mes|Semana (pref local) y navegación semanal. El mes
  // mostrado sigue a la semana para que bolsa/resumen no se desalineen.
  'cal-view': el => dispatch({ undo: false, persist: false, mutate: () => {
      prefs.calView = el.dataset.v === 'semana' ? 'semana' : 'mes'; savePrefs();
      if (prefs.calView === 'semana' && !M.isDateStr(nav.calWeek)) {
        const base = nav.calMonth === today().slice(0, 7) ? today() : `${nav.calMonth}-01`;
        nav.calWeek = M.addDays(base, -((new Date(base + 'T12:00:00').getDay() + 6) % 7));
      } } }),
  'cal-week': el => dispatch({ undo: false, persist: false, mutate: () => {
      const base = M.isDateStr(nav.calWeek) ? nav.calWeek : today();
      nav.calWeek = M.addDays(base, Number(el.dataset.d) || 0);
      nav.calMonth = clampPeriod(nav.calWeek.slice(0, 7)); },
    after: () => announce(`Semana del ${fmtDate(nav.calWeek, { day: 'numeric', month: 'long' })}`) }),
  'cal-week-today': el => dispatch({ undo: false, persist: false, mutate: () => {
      const t = today();
      nav.calWeek = M.addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7));
      nav.calMonth = t.slice(0, 7); },
    after: () => announce('Semana de hoy') }),
  'month-jump': openMonthJump,
  today: el => dispatch({ undo: false, persist: false, mutate: () => { nav.monthSlide = nav.calMonth < today().slice(0, 7) ? 1 : -1; nav.calMonth = today().slice(0, 7); },
    after: () => announce(capFirst(monthName(nav.calMonth))) }),
  // v194: la zona táctil de cada barra se amplía con pseudo-elemento y
  // los pseudos se solapan sobre el centro de la vecina; el mes elegido
  // es el de centro más cercano al toque, no el del pseudo que lo recibe.
  // Con teclado/lector (detail 0, sin clientX útil) manda el elemento.
  'chart-month': (el, e) => {
    let period = el.dataset.period;
    if (e?.clientX) { // v303: pointerdown trae detail 0 pero clientX válido; teclado clientX 0
      let best = Infinity;
      for (const b of el.parentElement?.querySelectorAll('[data-action="chart-month"]') || []) {
        const r = b.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - e.clientX);
        if (d < best) { best = d; period = b.dataset.period; }
      }
    }
    dispatch({ undo: false, persist: false, mutate: () => {
      nav.monthSlide = period > nav.calMonth ? 1 : period < nav.calMonth ? -1 : 0;
      nav.chartSel = period; nav.calMonth = clampPeriod(period);
    }, after: () => announce(capFirst(monthName(nav.calMonth))) });
  },
  'hora-adjust': el => openHoraAdjust(),
  'vac-range': el => openSheet(`<h2>Vacaciones por rango</h2>
    ${field('Desde', `<input type="date" id="v-from" value="${today()}">`)}
    ${field('Hasta', `<input type="date" id="v-to" value="${today()}">`)}
    <p class="muted small">Cuentan como días naturales. Antes de marcar verás el recuento.</p>
    <button class="btn" id="v-save">Revisar y marcar</button>`, sheet => {
    $('#v-save', sheet).onclick = () => {
      const from = $('#v-from', sheet).value, to = $('#v-to', sheet).value;
      if (!M.isDateStr(from) || !M.isDateStr(to) || to < from) { toast('Rango no válido.', null, { kind: 'error' }); return; }
      const span = Math.round((new Date(to + 'T12:00:00').getTime() - new Date(from + 'T12:00:00').getTime()) / 86400000) + 1;
      if (span > 366) { toast('El rango no puede superar un año.', null, { kind: 'error' }); return; }
      const { marked, skippedBote, already, countable, weekendHoliday, countableByYear } =
        M.vacationRangePlan(getState(), from, to,
          { mode: vacMode(), holidayName });
      if (!marked && already) { toast('Esos días ya son vacaciones: nada nuevo que marcar.', null, { kind: 'info' }); return; }
      if (!marked && !already) { toast('Nada que marcar: esos días tienen bote y quedan como trabajados.', null, { kind: 'error' }); return; }
      const yearLines = Object.entries(countableByYear).sort()
        .map(([y, n]) => `En ${y} pasarías a ${vacUsedCount(Number(y)) + n} de ${dias(getState().settings.vacationDays)} ${getState().settings.vacationDays === 1 ? 'usado' : 'usados'}.`)
        .join('<br>') || 'No gastan días nuevos.';
      openSheetAfterClose(() => openSheet(`<h2>Confirmar vacaciones</h2>
        <p class="muted">Del ${fmtDate(from)} al ${fmtDate(to)}: <strong class="text-strong">${dias(span)}</strong> en total.</p>
        <div class="bolsa-lines">
          Se marcan ${dias(marked)} nuevos${already ? ` · ${dias(already)} ya eran vacaciones` : ''}.<br>
          Gastan <strong class="text-strong">${diasConModo(countable, vacMode())}</strong>${weekendHoliday && vacMode() === 'laborables' ? ` (${dias(weekendHoliday)} de fin de semana o festivo no gastan)` : ''}.<br>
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
      nav.finMonth = shiftPeriod(nav.finMonth, Number(el.dataset.d)); nav.finShow = 30;
    }, after: () => announce(capFirst(monthName(nav.finMonth))) }),
  // v258 (Adri, captura): fuera el input nativo de mes de iOS, que con
  // texto grande dejaba el lado derecho vacío/recortado. Mismo patrón
  // aprobado en Calendario: selector de año + rejilla de 12 meses.
  'fin-month-jump': el => {
    let year = Number(nav.finMonth.slice(0, 4));
    const grid = () => Array.from({ length: 12 }, (_, i) => {
      const period = `${String(year).padStart(4, '0')}-${String(i + 1).padStart(2, '0')}`;
      return `<button class="chip${period === nav.finMonth ? ' active' : ''}" data-period="${esc(period)}"
        aria-pressed="${period === nav.finMonth}" aria-label="${esc(capFirst(monthName(period)))}">${capFirst(sepCorto(new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(period + '-15T12:00:00')).replace('.', '')))}</button>`;
    }).join('');
    openSheet(`<h2>Ir a un mes</h2>
      <div class="mj-year">
        <button class="nav-btn" id="fj-prev-year" aria-label="Año anterior">${icon('chevL')}</button>
        <span class="mj-year-label" id="fj-year-label" aria-live="polite">${year}</span>
        <button class="nav-btn" id="fj-next-year" aria-label="Año siguiente">${icon('chevR')}</button>
      </div>
      <div class="month-grid" id="fj-grid" role="group" aria-labelledby="fj-year-label">${grid()}</div>`, sheet => {
      const paint = () => {
        $('#fj-year-label', sheet).textContent = String(year);
        $('#fj-grid', sheet).innerHTML = grid();
        sheet.querySelectorAll('[data-period]').forEach(b => b.onclick = () => {
          const v = b.dataset.period;
          closeSheet();
          dispatch({ undo: false, persist: false, mutate: () => {
            nav.monthSlide = v > nav.finMonth ? 1 : v < nav.finMonth ? -1 : 0;
            nav.finMonth = clampPeriod(v); nav.finShow = 30;
          }, after: () => announce(capFirst(monthName(nav.finMonth))) });
        });
      };
      $('#fj-prev-year', sheet).onclick = () => { year = Math.max(1, year - 1); paint(); };
      $('#fj-next-year', sheet).onclick = () => { year = Math.min(9999, year + 1); paint(); };
      paint();
    });
  },
  movement: el => { const m = getState().movements.find(x => x.id === el.dataset.id);
    return m ? openMovementSheet(m) : stale(); },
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
  'edit-payment': el => { const pay = el.dataset.type === 'recurring'
      ? getState().recurring.find(r => r.id === el.dataset.id)
      : getState().scheduled.find(p => p.id === el.dataset.id);
    if (!pay) return stale();
    return el.dataset.type === 'recurring' ? openRecurringSheet(pay) : openScheduledSheet(pay); },
  'delete-payment': el => {
    const pay = el.dataset.type === 'recurring'
      ? getState().recurring.find(r => r.id === el.dataset.id)
      : getState().scheduled.find(p => p.id === el.dataset.id);
    if (pay) confirmDeletePayment(el.dataset.type, pay.id, pay.name);
  },
  theme: el => dispatch({ undo: false, persist: false, mutate: () => {
    prefs.theme = ['dark','light','system'].includes(el.dataset.v) ? el.dataset.v : 'dark';
    savePrefs(); } }),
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
  'sync-signup': el => openAuthSheet('up'),
  'sync-now': el => runSync('manual'),
  'sync-delete-cloud': el => openDeleteCloudSheet(),
  'sync-delete-account': el => openDeleteAccountSheet(),
  'sync-e2e': el => openE2ESheet(),
  'delete-legacy-copy': () => openSheet(`<h2>Borrar copia antigua de Argent</h2>
    <p class="muted">Se borra solo la copia previa a la migración guardada en este aparato. Tus datos actuales de Áine no se tocan.</p>
    <button class="btn danger" id="legacy-del-yes">Sí, borrarla</button>
    <button class="btn secondary mt-10" id="legacy-del-no">Cancelar</button>`, sheet => {
    $('#legacy-del-no', sheet).onclick = () => closeSheet();
    $('#legacy-del-yes', sheet).onclick = () => {
      const ok = deleteLegacyCopy?.();
      closeSheet(); render();
      toast(ok ? 'Copia antigua de Argent borrada.' : 'No se pudo borrar la copia antigua.', null, { kind: ok ? 'ok' : 'error' });
    };
  }),
  'sync-logout-global': () => openSheet(`<h2>Cerrar sesión en todos los aparatos</h2>
    <p class="muted">Se cerrará tu sesión aquí y en el resto de aparatos. Tus datos siguen en este dispositivo y en tu cuenta.</p>
    <button class="btn danger" id="logout-global-yes">Sí, cerrar en todos</button>
    <button class="btn secondary mt-10" id="logout-global-no">Cancelar</button>`, sheet => {
    $('#logout-global-no', sheet).onclick = () => closeSheet();
    $('#logout-global-yes', sheet).onclick = async () => {
      bumpSyncGeneration();
      const globalOk = await syncClient.signOut('global');
      setSyncStatus('local'); closeSheetIfCurrent(sheet);
      toast(globalOk
        ? 'Sesión cerrada en todos los aparatos. Tus datos siguen en este dispositivo.'
        : 'Sesión cerrada aquí, pero sin conexión no se pudo cerrar en los demás aparatos: inténtalo cuando tengas cobertura.',
        null, { kind: globalOk ? 'ok' : 'error', duration: globalOk ? undefined : 8000 });
      render();
    };
  }),
  'sync-logout': async () => {
    bumpSyncGeneration(); // un sync en vuelo no aplica tras cerrar sesión
    await syncClient.signOut('local');
    setSyncStatus('local');
    toast('Sesión cerrada. Tus datos siguen en este dispositivo.', null, { kind: 'ok' });
    render();
  },
  'add-category': el => {
    const v = $('#new-category').value.trim().slice(0, 80); // v206: recortar antes de duplicados
    const kind = el.dataset.kind || nav.finCatKind;
    const cats = M.normalizeCategories(getState().categories);
    if (!v) { toast('Pon un nombre a la categoría.', null, { kind: 'error' }); return; }
    if (v === '__proto__') {
      toast('Ese nombre de categoría no se puede usar.', null, { kind: 'error' }); return;
    }
    if (cats[kind].some(c => M.normalizeText(c) === M.normalizeText(v))) {
      toast('Esa categoría ya existe.', null, { kind: 'error' }); return;
    }
    dispatch({ undo: false, mutate: () => {
        getState().categories = M.normalizeCategories(getState().categories);
        getState().categories[kind].push(v);
      }, after: () => { const input = $('#new-category'); if (input) input.value = ''; } });
  },
  goal: el => {
    const g = M.forecast(getState(), today()).goals.find(x => x.id === el.dataset.id);
    const eur = c => (c / 100).toFixed(2).replace('.', ',');
    const field = (id, label, value, mode, type = 'text') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" inputmode="${mode}" autocomplete="off" value="${esc(value)}"></div>`;
    openSheet(`<h2>${g ? 'Meta de ahorro' : 'Nueva meta'}</h2>
      ${field('goal-name', 'Nombre', g?.name || '', 'text')}
      ${field('goal-target', 'Objetivo (€)', g ? eur(g.targetCents) : '', 'decimal')}
      ${field('goal-pct', 'Apartar de cada bote (%)', g?.pct || '', 'numeric')}
      ${field('goal-due', 'Fecha límite (opcional)', g?.due || '', 'text', 'date')}
      ${g ? `<p class="muted">Apartado: ${M.fmtEUR(g.saved)}</p>${field('goal-amount', 'Importe a mano (€)', '', 'decimal')}
        <button type="button" class="btn secondary" data-goal="1">Apartar</button>
        <button type="button" class="btn secondary" data-goal="-1">Retirar</button>` : ''}
      <button type="button" class="btn" data-goal="0">Guardar</button>
      ${g ? '<button type="button" class="btn danger" data-goal="delete">Borrar meta</button>' : ''}`, () => {
      document.querySelectorAll('#sheet-root [data-goal]').forEach((/** @type {HTMLElement} */ button) => { button.onclick = () => {
        const op = button.dataset.goal;
        const others = () => (getState().settings.goals || []).filter(x => x.id !== g?.id);
        let next = null;
        if (op !== 'delete') {
          const name = $('#goal-name').value.trim().slice(0, 80);
          const targetCents = M.parseEUR($('#goal-target').value);
          const pct = Math.max(0, Math.min(100, Math.round(Number($('#goal-pct').value.replace(',', '.').replace('%', '')) || 0)));
          const amount = Number(op) ? M.parseEUR($('#goal-amount').value) : 0;
          if (!name || !(targetCents > 0)) { toast('Pon un nombre y un objetivo.', null, { kind: 'error' }); return; }
          if (Number(op) && !(amount > 0)) { toast('Pon un importe.', null, { kind: 'error' }); return; }
          if (op === '-1' && amount > (g?.saved || 0)) { toast(`Solo hay ${M.fmtEUR(g.saved)} apartado.`, null, { kind: 'error' }); return; }
          next = { id: g?.id || M.uid(), name, targetCents, pct, since: g?.since || today(),
            ...($('#goal-due').value ? { due: $('#goal-due').value } : {}) };
          const total = Math.max(0, Math.min(targetCents, (g?.saved || 0) + Number(op) * amount));
          /** @type {any} */ (next).savedCents = total - M.goalShare(getState(), next, today());
        }
        const list = getState().settings.goals || [];
        const goals = !next ? others() : g ? list.map(x => x.id === g.id ? next : x) : [...list, next];
        if (dispatch({ msg: next ? 'Meta guardada.' : 'Meta borrada.', mutate: () => { getState().settings.goals = goals; } })) closeSheet();
      }; });
    });
  },
  'del-category': el => openDeleteCategory(el.dataset.kind || nav.finCatKind, el.dataset.c),
  };
  function handleChange(e) {
    if (['fin-f-account', 'fin-f-category', 'fin-f-range'].includes(e.target.id)) {
      const key = { 'fin-f-account': 'accountId', 'fin-f-category': 'category', 'fin-f-range': 'range' }[e.target.id];
      dispatch({ undo: false, persist: false, mutate: () => {
        nav.finFilter = { ...nav.finFilter, [key]: e.target.value }; nav.finShow = 30;
      } });
      return;
    }
    if (e.target.id === 'import-file' && e.target.files[0]) {
      importFromFile(e.target.files[0]); e.target.value = ''; return;
    }
    if (e.target.id === 'import-csv-file' && e.target.files[0]) {
      importCsvFromFile(e.target.files[0]); e.target.value = ''; return;
    }
    // Ajustes con guardado inmediato al salir del campo, sin botón
    // Guardar. Validar primero; mutar solo dentro de dispatch (5.2),
    // que restaura el estado si guardar falla.
    const id = e.target.id;
    if (!['set-work', 'set-vac', 'set-salary', 'set-next-pay', 'set-weekly-contract', 'set-day-cutoff'].includes(id)) return;
    const v = e.target.value;
    const invalid = msg => { toast(msg, null, { kind: 'error' }); render(); };
    let apply = null;
    if (id === 'set-work') {
      const minutes = parseHoursText(v);
      if (minutes === null || minutes <= 0 || minutes > 1440) { invalid('Jornada no válida (máximo 24 h): no se ha guardado.'); return; }
      apply = () => { getState().settings.workdayMinutes = minutes; };
    } else if (id === 'set-vac') {
      const n = parseIntStrict(v);
      if (n === null || n < 0 || n > 366) { invalid('Vacaciones no válidas (0-366): no se ha guardado.'); return; }
      apply = () => { getState().settings.vacationDays = n; };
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
      const minutes = v.trim() ? parseHoursText(v) : 0;
      if (minutes === null || minutes > 168 * 60) { invalid('Contrato semanal no válido: no se ha guardado.'); return; }
      apply = () => { if (minutes > 0) getState().settings.weeklyContractMinutes = minutes;
        else delete getState().settings.weeklyContractMinutes; };
    } else if (id === 'set-day-cutoff') {
      const n = parseIntStrict(v);
      if (n === null || n > 12) { invalid('Hora de cambio de día no válida (0-12): no se ha guardado.'); return; }
      apply = () => { if (n > 0) getState().settings.dayCutoffHour = n;
        else delete getState().settings.dayCutoffHour; };
    } else return;
    dispatch({ undo: false, msg: 'Ajuste guardado.', mutate: apply });
  }
  return { actions, handleChange };
}