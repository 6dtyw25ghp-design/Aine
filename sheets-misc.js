// Hojas misceláneas (menú Añadir, búsqueda y copia de seguridad), extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { $, esc, fmtDate, capFirst, announce, icon } from './util.js';
import { TYPE_LABEL } from './constants.js';

// Problemas graves tras importar: importBackup ya reconcilia casi todo
// (patas, enlaces, duplicados…), así que lo que quede aquí es una copia
// incoherente y no se aplica. Único tolerado: un pago fijo apuntado fuera
// de su ciclo actual —el movimiento existe y el dinero es real; puede venir
// de Argent o de cambiar la frecuencia tras apuntarlo, y la app lo muestra
// como pagado—. El chequeo va aquí y en sync-ui, no dentro de importBackup:
// normalizeState lo usa al arrancar y un rechazo ahí vaciaría lo local.
const graveImportProblems = st =>
  M.assertInvariants(st).filter(p => !/apuntado fuera de ciclo/.test(p));

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createSheetsMisc(ctx) {
  const { getState, setState, save, render, toast, snapshot, pushUndo, openSheet, closeSheet, chainSheet,
    holidayName, freqLabel, today, dias, corrupt, safeGet, saveAutoBackup, getAutoBackups, getTab, setTab, setCalMonth,
    setCatKind, setSkipTypedOnce, openHoraAdjust, openBoteSheet,
    openShiftSheet, openCloseDay, openDaySheet, openTransferSheet, openMovementSheet,
    openRecurringSheet, openScheduledSheet } = ctx;
  // ---------- Hojas de acción ----------
  function openAddMenu() {
    const item = (action, ico, label, detail) => `<button class="menu-item" data-menu="${action}">
      <span class="ico">${icon(ico)}</span><span class="grow">${label}<span class="menu-detail">${detail}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
    const all = {
      bote: item('bote', 'coins', 'Bote de hoy', 'Entra en Efectivo'),
      shift: item('shift', 'calendarClock', 'Turno', 'Trabajado, libre, vacaciones…'),
      gasto: item('gasto', 'arrowUpRight', 'Gasto', 'Sale de una cuenta'),
      ingreso: item('ingreso', 'arrowDownLeft', 'Ingreso', 'Entra en una cuenta'),
      transfer: item('transfer', 'arrowLeftRight', 'Transferencia', 'Mover entre tus cuentas'),
      hora: item('hora', 'clock', 'Ajuste de bolsa', 'Horas a favor o que debes'),
    };
    const order = getTab() === 'finanzas' ? ['gasto', 'ingreso', 'transfer', 'bote', 'shift', 'hora']
      : getTab() === 'calendario' ? ['shift', 'bote', 'hora', 'gasto', 'ingreso', 'transfer']
      : ['bote', 'shift', 'gasto', 'ingreso', 'transfer', 'hora'];
    const contextLabel = getTab() === 'finanzas' ? 'Lo frecuente en Finanzas, primero'
      : getTab() === 'calendario' ? 'Lo frecuente en Calendario, primero' : 'Lo de cada día, primero';
    openSheet(`<h2>¿Qué apuntas?</h2>
      <button class="add-hero" data-menu="close-day"><span class="ico">${icon('bolt')}</span>
        <span class="grow">Cerrar el día<span class="menu-detail">Turno, bote y gasto en un paso</span></span>
        <span class="chev text-inherit" aria-hidden="true">›</span></button>
      <p class="menu-context">${contextLabel}</p>
      ${order.slice(0, 4).map(k => all[k]).join('')}
      <p class="menu-context secondary">También puedes</p>
      ${order.slice(4).map(k => all[k]).join('')}`, sheet => {
      sheet.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => {
        chainSheet(() => ({
          'close-day': () => openCloseDay(today()),
          bote: () => openBoteSheet(today()),
          shift: () => openShiftSheet(today()),
          gasto: () => openMovementSheet(null, 'gasto'),
          ingreso: () => openMovementSheet(null, 'ingreso'),
          transfer: () => openTransferSheet(),
          hora: () => openHoraAdjust(),
        })[b.dataset.menu]());
      });
    });
  }
  function openSearch() {
    openSheet(`<h2>Buscar</h2>
      <input class="search-input" id="q" type="search" aria-label="Buscar en Áine" placeholder="Movimientos, bote, días, pagos…" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search">
      <p class="sr-only" id="q-status" role="status"></p>
      <div id="q-results"><p class="muted small">Movimientos, bote, días, pagos y categorías. Sin acentos, por importe y por fecha en texto («12 diciembre») también.</p></div>`, sheet => {
      const input = $('#q', sheet), results = $('#q-results', sheet);
      const limits = {};
      input.onkeydown = e => {
        if (e.key === 'Enter') { e.preventDefault(); results.querySelector('[data-go]')?.click(); }
      };
      const dateText = d => `${d} ${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} ${fmtDate(d, { day: 'numeric', month: 'long' })}`;
      const paint = () => {
        const q = M.normalizeText(input.value.trim());
        if (!q) { $('#q-status', sheet).textContent = ''; results.innerHTML = '<p class="muted small">Escribe para buscar.</p>'; return; }
        const cents = M.parseEUR(input.value);
        const words = q.split(/\s+/).filter(Boolean);
        const match = (text, amountCents) => {
          const hay = M.normalizeText(text);
          return words.every(w => hay.includes(w)) || (cents > 0 && amountCents === Math.abs(cents));
        };
        const byDateDesc = (a, b) => b.date.localeCompare(a.date);
        /** @type {Array<[string, string[]]>} */ const groups = [];
        const movs = getState().movements.filter(m => match(`${m.note} ${m.category} ${dateText(m.date)}`, m.amountCents)).sort(byDateDesc);
        if (movs.length) groups.push(['Movimientos', movs.map(m =>
          `<button class="row" data-go="movement" data-id="${esc(m.id)}"><span class="grow"><span class="title">${esc(m.note || m.category)}</span><span class="detail">${fmtDate(m.date)}</span></span><span class="amount">${m.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(m.amountCents)}</span></button>`)]);
        const botes = getState().bote.filter(b => match(`bote ${dateText(b.date)} ${b.note || ''} ${b.method || ''}`, b.amountCents)).sort(byDateDesc);
        if (botes.length) groups.push(['Bote', botes.map(b =>
          `<button class="row" data-go="day" data-date="${b.date}"><span class="grow"><span class="title">${capFirst(fmtDate(b.date))}</span></span><span class="amount">${M.fmtEUR(b.amountCents)}</span></button>`)]);
        const pays = [
          ...getState().recurring.filter(r => match(`${r.name} ${freqLabel(r)}`, r.amountCents))
            .map(r => ({ type: 'recurring', id: r.id, name: r.name, amountCents: r.amountCents, kind: r.kind, detail: freqLabel(r), date: M.recurringDueDate(r, today().slice(0, 7)) })),
          ...getState().scheduled.filter(x => match(`${x.name} ${dateText(x.date)}`, x.amountCents))
            .map(x => ({ type: 'scheduled', id: x.id, name: x.name, amountCents: x.amountCents, kind: x.kind, detail: fmtDate(x.date), date: x.date })),
        ].sort(byDateDesc);
        if (pays.length) groups.push(['Pagos', pays.map(x =>
          `<button class="row" data-go="payment" data-type="${x.type}" data-id="${esc(x.id)}"><span class="grow"><span class="title">${esc(x.name)}</span><span class="detail">${esc(x.detail)} · tocar para editar</span></span><span class="amount">${x.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(x.amountCents)}</span></button>`)]);
        const dayMap = new Map();
        for (const sh of getState().shifts) dayMap.set(sh.date, sh.type);
        for (const b of getState().bote) if (!dayMap.has(b.date)) dayMap.set(b.date, 'trabajado');
        const days = [...dayMap.entries()]
          .filter(([d, type]) => match(`${TYPE_LABEL[type] || ''} ${dateText(d)} ${holidayName(d) || ''}`, 0))
          .sort((a, b) => b[0].localeCompare(a[0]));
        if (days.length) groups.push(['Días', days.map(([d, type]) =>
          `<button class="row" data-go="day" data-date="${d}"><span class="grow"><span class="title">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span><span class="detail">${TYPE_LABEL[type] || ''}${holidayName(d) ? ' · ' + esc(holidayName(d)) : ''}</span></span></button>`)]);
        const cats = [...M.categoriesFor(getState(), 'gasto').map(c => [c, 'Gasto']),
          ...M.categoriesFor(getState(), 'ingreso').map(c => [c, 'Ingreso'])]
          .filter(([c]) => match(c, 0));
        if (cats.length) groups.push(['Categorías', cats.map(([c, k]) =>
          `<button class="row" data-go="ajustes" data-kind="${k.toLowerCase()}"><span class="grow"><span class="title">${esc(c)}</span><span class="detail">De ${k.toLowerCase()}</span></span></button>`)]);
        const total = groups.reduce((n, [, rows]) => n + rows.length, 0);
        $('#q-status', sheet).textContent = groups.length
          ? `${total} ${total === 1 ? 'resultado' : 'resultados'}` : 'Sin resultados';
        results.innerHTML = groups.length
          ? groups.map(([title, rows]) => {
              const limit = limits[title] || 8;
              return `<h3 class="search-group-title">${title}</h3>
                ${rows.slice(0, limit).join('')}
                ${rows.length > limit ? `<button class="btn secondary small-btn search-more" data-more="${title}">Ver más (${rows.length - limit} restantes)</button>` : ''}`;
            }).join('')
          : '<div class="empty"><p class="empty-title">Nada con ese texto</p><p>Prueba con un importe, una categoría o una fecha como «12 diciembre».</p></div>';
        results.querySelectorAll('[data-more]').forEach(b => b.onclick = () => {
          limits[b.dataset.more] = (limits[b.dataset.more] || 8) + 16; paint();
          (results.querySelector(`[data-more="${b.dataset.more}"]`) || results.querySelector('[data-go]'))?.focus({ preventScroll: true });
        });
        results.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
          chainSheet(() => {
            if (b.dataset.go === 'movement') openMovementSheet(getState().movements.find(m => m.id === b.dataset.id));
            else if (b.dataset.go === 'payment') {
              if (b.dataset.type === 'recurring') openRecurringSheet(getState().recurring.find(r => r.id === b.dataset.id));
              else openScheduledSheet(getState().scheduled.find(x => x.id === b.dataset.id));
            }
            else if (b.dataset.go === 'day') { setCalMonth(b.dataset.date.slice(0, 7)); setTab('calendario'); render(); openDaySheet(b.dataset.date); }
            else if (b.dataset.go === 'ajustes') { setCatKind(b.dataset.kind); setTab('ajustes'); render(); }
          });
        });
      };
      input.oninput = () => { for (const k in limits) delete limits[k]; paint(); };
    });
  }

  // ---------- Copia de seguridad ----------
  let lastExportAt = 0;
  async function shareOrDownload(blob, filename) {
    // iPhone: compartir el archivo (Archivos, AirDrop, correo) es lo fiable;
    // si no se puede, descarga con el enlace en el DOM (Safari lo exige).
    try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch { /* sin persistencia */ }
    const file = new File([blob], filename, { type: blob.type || 'application/json' });
    if (navigator.canShare?.({ files: [file] }) && navigator.share) {
      try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
      catch (e) { if (e?.name === 'AbortError') return 'cancelled'; /* otro fallo: cae a descarga */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return 'downloaded';
  }
  async function exportBackup() {
    if (Date.now() - lastExportAt < 1200) return;
    lastExportAt = Date.now();
    const blob = new Blob([M.exportBackup(getState())], { type: 'application/json' });
    const result = await shareOrDownload(blob, `aine-copia-${today()}.json`);
    if (result === 'cancelled') { toast('Exportación cancelada: no se ha guardado ninguna copia.', null, { kind: 'error' }); return; }
    try { localStorage.setItem('aine-last-export', String(Date.now())); } catch { /* sin marca */ }
    toast(result === 'shared' ? 'Copia compartida. Guárdala donde quieras.' : 'Copia exportada.', null, { kind: 'ok' }); announce('Copia de seguridad exportada.');
    render();
  }
  async function exportCSV(kind) {
    const isBote = kind === 'bote';
    const blob = new Blob([isBote ? M.boteCSV(getState()) : M.movementsCSV(getState())],
      { type: 'text/csv;charset=utf-8' });
    const result = await shareOrDownload(blob,
      `aine-${isBote ? 'bote' : 'movimientos'}-${today()}.csv`);
    toast(result === 'cancelled' ? 'Exportación cancelada.'
      : isBote ? 'CSV del bote exportado.' : 'CSV de movimientos exportado.',
      null, { kind: result === 'cancelled' ? 'info' : 'ok' });
  }
  async function exportRawText(raw, filename) {
    if (!raw) { toast('No hay texto original que exportar.', null, { kind: 'error' }); return; }
    const result = await shareOrDownload(new Blob([raw], { type: 'text/plain' }), filename);
    toast(result === 'cancelled' ? 'Exportación cancelada.' : 'Texto original exportado, tal cual estaba guardado.', null, { kind: result === 'cancelled' ? 'info' : 'ok' });
  }
  // Importar/restaurar reemplaza todo: primero resumen y confirmación.
  // Lo actual queda en la copia automática (intercambio al restaurar) y
  // deshacer sigue disponible; nada se aplica solo por elegir el archivo.
  function confirmReplace(next, title, doneMsg) {
    const total = M.totalBalance(next);
    openSheet(`<h2>${title}</h2>
      <p class="muted">La copia trae <strong class="text-strong">${next.movements.length} movimientos</strong>,
      <strong class="text-strong">${dias(next.bote.length)} de bote</strong> y un saldo total de
      <strong class="text-strong">${M.fmtEUR(total)}</strong>. Sustituye a lo que tienes ahora en este aparato;
      lo actual queda guardado como copia automática por si quieres volver.</p>
      ${M.droppedTotal(next.normalizeReport) > 0 ? `<p class="muted"><strong class="text-amber">Ojo:</strong>
      ${M.droppedTotal(next.normalizeReport)} filas de esta copia no se han podido leer y no entrarán.</p>` : ''}
      <button class="btn" id="imp-yes">Sí, sustituir mis datos</button>
      <button class="btn secondary mt-10" id="imp-no">Cancelar</button>`, sheet => {
      $('#imp-no', sheet).onclick = () => closeSheet();
      $('#imp-yes', sheet).onclick = async () => {
        try { await saveAutoBackup(M.exportBackup(getState())); }
        catch { toast('No se pudo guardar la copia automática previa: no se ha sustituido nada.', null, { kind: 'error' }); return; }
        const before = snapshot();
        const wasCorruptPending = corrupt.decisionPending;
        setState(next);
        corrupt.decisionPending = false; // una copia válida es la decisión
        if (!save()) {
          setState(JSON.parse(before));
          corrupt.decisionPending = wasCorruptPending;
          render(); return;
        }
        closeSheet();
        setSkipTypedOnce(true); render();
        announce(doneMsg); pushUndo(doneMsg, before);
      };
    });
  }
  function importFromFile(file) {
    if (file.size > 15 * 1024 * 1024) { toast('El archivo es demasiado grande para ser una copia de Áine.', null, { kind: 'error' }); return; }
    file.text().then(text => {
      let next;
      try { next = M.importBackup(text); }
      catch (e) { toast(e.message || 'No se pudo importar la copia.', null, { kind: 'error' }); return; }
      const grave = graveImportProblems(next);
      if (grave.length) { toast(`La copia está dañada (${grave[0]}) No se ha importado nada.`, null, { kind: 'error' }); return; }
      confirmReplace(next, 'Importar esta copia',
        `Copia importada: ${next.movements.length} ${next.movements.length === 1 ? 'movimiento' : 'movimientos'}, ${dias(next.bote.length)} de bote.`);
    }).catch(() => toast('No se pudo leer el archivo.', null, { kind: 'error' }));
  }
  async function restoreAutoBackup(which) {
    const rows = getAutoBackups ? await getAutoBackups() : [];
    const raw = rows[which === 'prev2' ? 2 : which === 'prev' ? 1 : 0]?.text
      || (which ? null : safeGet('argent-auto-backup'));
    if (!raw) { toast('No hay copia automática guardada.', null, { kind: 'error' }); return; }
    let next;
    try { next = M.importBackup(raw); } catch { toast('La copia automática no es válida.', null, { kind: 'error' }); return; }
    if (graveImportProblems(next).length) { toast('La copia automática está dañada: no se ha restaurado nada.', null, { kind: 'error' }); return; }
    confirmReplace(next, 'Restaurar copia automática', 'Copia automática restaurada.');
  }
  const getLastExportAt = () => lastExportAt;
  return { openAddMenu, openSearch, shareOrDownload, exportBackup, exportCSV, exportRawText, importFromFile, restoreAutoBackup, getLastExportAt };
}
