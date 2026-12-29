// Hojas misceláneas. Factory: estado fresco con getState(), nunca capturado.
import * as M from './model.js';
import { $, esc, fmtDate, capFirst, announce, icon } from './util.js';
import { TYPE_LABEL, typeLabelFor } from './constants.js';
import * as I from './import-csv.js';
import { workElevation } from './home-model.js';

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
  const { getState, setState, save, render, toast, snapshot, pushUndo, dispatch, markImportedState, accountOptions, categoryOptions, openSheet, closeSheet, closeSheetIfCurrent, chainSheet,
    holidayName, freqLabel, today, dias, corrupt, safeGet, saveAutoBackup, getAutoBackups, getTab, setTab, setCalMonth,
    setCatKind, setSkipTypedOnce, openHoraAdjust, openBoteSheet,
    openShiftSheet, openCloseDay, openDaySheet, openTransferSheet, openMovementSheet,
    openRecurringSheet, openScheduledSheet } = ctx;
  const saveDurable = ctx.saveDurable || (async options => save(options));
  let replaceBusy = false; // v281: importar/restaurar en curso, no dos
  let importBusy = false;
  // ---------- Hojas de acción ----------
  function openAddMenu() {
    // v261 (Adri): héroe según el momento —«Cerrar el día» solo si
    // toca cerrar (misma elevación que Hoy, regla 3:00 intacta), si
    // no «Bote de hoy»—; rejilla de 2 columnas para lo frecuente y
    // filas pequeñas para el resto. Ninguna acción desaparece.
    const tile = (action, ico, label) => `<button class="menu-item add-tile" data-menu="${action}">
      <span class="ico">${icon(ico)}</span><span class="add-tile-label">${label}</span></button>`;
    const small = (action, ico, label) => `<button class="menu-item add-small-row" data-menu="${action}">
      <span class="ico">${icon(ico)}</span><span class="grow">${label}</span><span class="chev" aria-hidden="true">›</span></button>`;
    let closeDue = false; let workDate = today();
    try { const w = workElevation(getState(), new Date()); closeDue = !!w.elevated; workDate = w.date || workDate; }
    catch { closeDue = false; }
    const hero = closeDue
      ? `<button class="add-hero" data-menu="close-day"><span class="ico">${icon('bolt')}</span>
        <span class="grow">Cerrar el día</span>
        <span class="chev text-inherit" aria-hidden="true">›</span></button>`
      : `<button class="add-hero" data-menu="bote"><span class="ico">${icon('coins')}</span>
        <span class="grow">Bote de hoy</span>
        <span class="chev text-inherit" aria-hidden="true">›</span></button>`;
    openSheet(`<h2>¿Qué apuntas?</h2>
      ${hero}
      <p class="menu-context">Dinero</p>
      <div class="add-grid">${tile('gasto', 'arrowUpRight', 'Gasto')}${tile('ingreso', 'arrowDownLeft', 'Ingreso')}${tile('transfer', 'arrowLeftRight', 'Transferencia')}</div>
      <p class="menu-context secondary">Trabajo</p>
      <div class="sheet-group">${small('shift', 'calendarClock', 'Turno')}${closeDue ? small('bote', 'coins', 'Bote de hoy') : small('close-day', 'bolt', 'Cerrar el día')}${small('hora', 'clock', 'Ajuste de bolsa')}</div>`, sheet => {
      sheet.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => {
        chainSheet(() => ({
          'close-day': () => openCloseDay(workDate),
          bote: () => openBoteSheet(workDate),
          shift: () => openShiftSheet(today()),
          gasto: () => openMovementSheet(null, 'gasto'),
          ingreso: () => openMovementSheet(null, 'ingreso'),
          transfer: () => openTransferSheet(),
          hora: () => openHoraAdjust(),
        })[b.dataset.menu]());
      });
    }, { nav: 'close', closeLabel: 'Cancelar', detent: 'medium' });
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
          return words.every(w => hay.includes(w)) || (cents !== 0 && cents !== null && amountCents === Math.abs(cents));
        };
        const byDateDesc = (a, b) => b.date.localeCompare(a.date);
        /** @type {Array<[string, string[]]>} */ const groups = [];
        const movs = getState().movements.filter(m => !M.isBoteMovement(m) && match(`${m.note} ${m.category} ${dateText(m.date)}`, m.amountCents)).sort(byDateDesc);
        if (movs.length) groups.push(['Movimientos', movs.map(m =>
          `<button class="row" data-go="movement" data-id="${esc(m.id)}"><span class="grow"><span class="title">${esc(m.note || m.category)}</span><span class="detail">${fmtDate(m.date)}${m.date > today() ? ' · Programado' : ''}</span></span><span class="amount">${m.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(m.amountCents)}</span></button>`)]);
        const botes = getState().bote.filter(b => match(`bote ${dateText(b.date)} ${b.note || ''} ${b.method || ''}`, b.amountCents)).sort(byDateDesc);
        if (botes.length) groups.push(['Bote', botes.map(b =>
          `<button class="row" data-go="day" data-date="${esc(b.date)}"><span class="grow"><span class="title">${capFirst(fmtDate(b.date))}</span></span><span class="amount">${M.fmtEUR(b.amountCents)}</span></button>`)]);
        const pays = [
          ...getState().recurring.filter(r => match(`${r.name} ${freqLabel(r)}`, r.amountCents))
            .map(r => ({ type: 'recurring', id: r.id, name: r.name, amountCents: r.amountCents, kind: r.kind, detail: freqLabel(r), date: M.recurringDueDate(r, today().slice(0, 7)) })),
          ...getState().scheduled.filter(x => match(`${x.name} ${dateText(x.date)}`, x.amountCents))
            .map(x => ({ type: 'scheduled', id: x.id, name: x.name, amountCents: x.amountCents, kind: x.kind, detail: fmtDate(x.date), date: x.date })),
        ].sort(byDateDesc);
        if (pays.length) groups.push(['Pagos', pays.map(x =>
          `<button class="row" data-go="payment" data-type="${esc(x.type)}" data-id="${esc(x.id)}"><span class="grow"><span class="title">${esc(x.name)}</span><span class="detail">${esc(x.detail)} · tocar para editar</span></span><span class="amount">${x.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(x.amountCents)}</span></button>`)]);
        const boteDates = new Set(botes.map(b => b.date));
        const dayMap = new Map();
        for (const sh of getState().shifts) if (!boteDates.has(sh.date)) dayMap.set(sh.date, sh.type);
        for (const b of getState().bote) if (!boteDates.has(b.date) && !dayMap.has(b.date)) dayMap.set(b.date, 'trabajado');
        const days = [...dayMap.entries()]
          .filter(([d, type]) => match(`${typeLabelFor(type, d, today())} ${TYPE_LABEL[type] || ''} ${dateText(d)} ${holidayName(d) || ''}`, 0))
          .sort((a, b) => b[0].localeCompare(a[0]));
        if (days.length) groups.push(['Días', days.map(([d, type]) =>
          `<button class="row" data-go="day" data-date="${d}"><span class="grow"><span class="title">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span><span class="detail">${typeLabelFor(type, d, today())}${holidayName(d) ? ' · ' + esc(holidayName(d)) : ''}</span></span></button>`)]);
        const cats = [...M.categoriesFor(getState(), 'gasto').map(c => [c, 'Gasto']),
          ...M.categoriesFor(getState(), 'ingreso').map(c => [c, 'Ingreso'])]
          .filter(([c]) => match(c, 0));
        if (cats.length) groups.push(['Categorías', cats.map(([c, k]) =>
          `<button class="row" data-go="categoria" data-kind="${k.toLowerCase()}"><span class="grow"><span class="title">${esc(c)}</span><span class="detail">De ${k.toLowerCase()}</span></span></button>`)]);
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
          : `<div class="empty"><p class="empty-title">Nada con ese texto</p><p>Prueba con un importe, una categoría o una fecha como «12 diciembre», o toca una sugerencia:</p>
            <div class="search-suggests"><button class="search-suggest" data-suggest="bote">Bote</button><button class="search-suggest" data-suggest="vacaciones">Vacaciones</button><button class="search-suggest" data-suggest="libre">Días libres</button></div></div>`;
        results.querySelectorAll('[data-suggest]').forEach(b => b.onclick = () => {
          input.value = b.dataset.suggest; paint(); input.focus({ preventScroll: true });
        });
        results.querySelectorAll('[data-more]').forEach(b => b.onclick = () => {
          limits[b.dataset.more] = (limits[b.dataset.more] || 8) + 16; paint();
          (results.querySelector(`[data-more="${b.dataset.more}"]`) || results.querySelector('[data-go]'))?.focus({ preventScroll: true });
        });
        results.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
          chainSheet(() => {
            if (b.dataset.go === 'movement') { const m = getState().movements.find(x => x.id === b.dataset.id);
              if (m) openMovementSheet(m); else toast('Eso ya no está.', null, { kind: 'error' }); }
            else if (b.dataset.go === 'payment') {
              const pay = b.dataset.type === 'recurring'
                ? getState().recurring.find(r => r.id === b.dataset.id)
                : getState().scheduled.find(x => x.id === b.dataset.id);
              if (!pay) toast('Eso ya no está.', null, { kind: 'error' });
              else if (b.dataset.type === 'recurring') openRecurringSheet(pay);
              else openScheduledSheet(pay);
            }
            else if (b.dataset.go === 'day') { setCalMonth(b.dataset.date.slice(0, 7)); setTab('calendario'); render(); openDaySheet(b.dataset.date); }
            // v249 (P1-6): las categorías viven en Finanzas (#fin-categorias),
            // no en Ajustes raíz; se abre con el tipo de la categoría tocada.
            else if (b.dataset.go === 'categoria') { setCatKind(b.dataset.kind); setTab('finanzas', 'fin-categorias'); render();
              // Sin hoja destino: el foco va a Categorías al terminar
              // de cerrar Buscar (chainSheet ejecuta lo devuelto);
              // antes volvía al botón Buscar y Tab empezaba de cero.
              return () => { const target = /** @type {HTMLElement|null} */ (document.querySelector(
                  '#app > .page.active-page #fin-categorias > summary')
                  || document.querySelector('#fin-categorias > summary'));
                target?.focus({ preventScroll: true }); }; }
          });
        });
      };
      let paintRaf=0; input.oninput=()=>{for(const k in limits)delete limits[k]; if(typeof requestAnimationFrame!=='function'){paint();return;} if(!paintRaf)paintRaf=requestAnimationFrame(()=>{paintRaf=0;paint();});};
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
    toast(result === 'shared' ? 'Copia compartida. Guárdala donde quieras.' : 'Copia exportada.', null, { kind: 'ok' });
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
      ${(next.normalizeReport?.repaired || []).length ? `<p class="muted"><strong class="text-amber">Reparaciones de la copia:</strong></p>
      <ul class="muted">${next.normalizeReport.repaired.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      <button class="btn" id="imp-yes">Sí, sustituir mis datos</button>
      <button class="btn secondary mt-10" id="imp-no">Cancelar</button>`, sheet => {
      $('#imp-no', sheet).onclick = () => { if (!replaceBusy) closeSheet(); };
      $('#imp-yes', sheet).onclick = async () => {
        if (replaceBusy) return;
        replaceBusy = true;
        const yes = $('#imp-yes', sheet), no = $('#imp-no', sheet);
        if (yes) { yes.disabled = true; yes.textContent = 'Sustituyendo…'; }
        if (no) no.disabled = true;
        try {
          try { await saveAutoBackup(M.exportBackup(getState())); }
          catch { toast('No se pudo guardar la copia automática previa: no se ha sustituido nada.', null, { kind: 'error' }); return; }
          const before = snapshot();
          const wasCorruptPending = corrupt.decisionPending;
          markImportedState?.('begin'); // v325: antes de sustituir
          setState(next);
          corrupt.decisionPending = false; // una copia válida es la decisión
          // v208: sin sellar. Guardar con sello marcaba cada fila de la
          // copia como editada ahora (y tombstones para lo que la copia
          // no trae), así que una copia vieja ganaba a la nube en la
          // siguiente sync, también en la fusión por registro. Las
          // filas conservan sus marcas de la copia y sync pregunta
          // qué copia manda antes de subir/bajar nada.
          // v281: y solo se da por importada tras guardado durable.
          let durable = false;
          try { durable = await saveDurable({ stamp: false }); } catch { durable = false; }
          if (!durable) {
            markImportedState?.('cancel');
            setState(JSON.parse(before));
            corrupt.decisionPending = wasCorruptPending;
            toast('No se ha podido guardar la copia en este aparato: no se ha sustituido nada.', null, { kind: 'error' });
            render(); return;
          }
          markImportedState?.();
          closeSheetIfCurrent(sheet); // v283: no cerrar la hoja siguiente
          setSkipTypedOnce(true); render();
          pushUndo(doneMsg, before); // el toast de deshacer ya lo anuncia
        } finally {
          replaceBusy = false;
          if (yes && yes.isConnected) { yes.disabled = false; yes.textContent = 'Sí, sustituir mis datos'; }
          if (no && no.isConnected) no.disabled = false;
        }
      };
    });
  }
  function importFromFile(file) {
    if (importBusy) return;
    if (file.size > 15 * 1024 * 1024) { toast('El archivo es demasiado grande para ser una copia de Áine.', null, { kind: 'error' }); return; }
    importBusy = true;
    file.text().then(text => {
      let next;
      try { next = M.importBackup(text); }
      catch (e) { toast(e.message || 'No se pudo importar la copia.', null, { kind: 'error' }); return; }
      const grave = graveImportProblems(next);
      if (grave.length) { toast(`La copia está dañada (${grave[0]}) No se ha importado nada.`, null, { kind: 'error' }); return; }
      confirmReplace(next, 'Importar esta copia',
        `Copia importada: ${next.movements.length} ${next.movements.length === 1 ? 'movimiento' : 'movimientos'}, ${dias(next.bote.length)} de bote.`);
    }).catch(() => toast('No se pudo leer el archivo.', null, { kind: 'error' }))
      .finally(() => { importBusy = false; });
  }
  async function restoreAutoBackup(which) {
    if (importBusy || replaceBusy) return;
    importBusy = true;
    try {
    const rows = getAutoBackups ? await getAutoBackups() : [];
    const raw = rows[which === 'prev2' ? 2 : which === 'prev' ? 1 : 0]?.text
      || (which ? null : safeGet('argent-auto-backup'));
    if (!raw) { toast('No hay copia automática guardada.', null, { kind: 'error' }); return; }
    let next;
    try { next = M.importBackup(raw); } catch { toast('La copia automática no es válida.', null, { kind: 'error' }); return; }
    if (graveImportProblems(next).length) { toast('La copia automática está dañada: no se ha restaurado nada.', null, { kind: 'error' }); return; }
    confirmReplace(next, 'Restaurar copia automática', 'Copia automática restaurada.');
    } finally { importBusy = false; }
  }
  // ---------- Importar CSV del banco ----------
  // El archivo se lee, se adivinan las columnas y se enseña TODO para revisar:
  // qué entra, qué ya tenías apuntado (sin marcar) y con qué categoría. Hasta
  // pulsar «Importar» no se toca nada; al importar, un solo «Deshacer» lo quita.
  function importCsvFromFile(file) {
    if (file.size > I.MAX_CSV_BYTES) { toast('El archivo es demasiado grande (máximo 5 MB). Divídelo por años.', null, { kind: 'error' }); return; }
    file.arrayBuffer().then(buf => openImportCsv(I.decodeCsvBytes(buf), file.name))
      .catch(() => toast('No se pudo leer el archivo.', null, { kind: 'error' }));
  }
  function openImportCsv(text, fileName) {
    let rows;
    try { rows = I.parseCsv(text); }
    catch (e) { toast(e.message || 'No se pudo leer el CSV.', null, { kind: 'error' }); return; }
    if (rows.length < 2) { toast('No hay movimientos que leer en ese archivo.', null, { kind: 'error' }); return; }
    const guess = I.guessMapping(rows);
    /** @type {{accountId: string, mapping: import('./import-csv.js').CsvMapping, positive: 'ingreso'|'gasto',
     *   keepBalance: boolean, show: number, prepared: any, items: import('./import-csv.js').CsvItem[], csvBusy: boolean}} */
    const ui = { accountId: M.bankAccount(getState()).id, mapping: guess.mapping,
      positive: I.signHint(rows, guess.mapping), keepBalance: true, show: 100, prepared: null, items: [], csvBusy: false };
    const dataRows = rows.length - (guess.mapping.headerRow + 1);
    const colLabel = c => {
      const sample = rows[guess.mapping.headerRow + 1]?.[c] ?? '';
      return `${guess.headers[c] || `Columna ${c + 1}`}${sample ? ` · ${sample.slice(0, 22)}` : ''}`;
    };
    const colOptions = (sel, allowNone) => (allowNone
      ? `<option value="-1" ${sel < 0 ? 'selected' : ''}>— ninguna —</option>` : '')
      + Array.from({ length: guess.width }, (_, c) =>
        `<option value="${c}" ${c === sel ? 'selected' : ''}>${esc(colLabel(c))}</option>`).join('');
    const m0 = guess.mapping;
    openSheet(`<h2>Importar CSV</h2>
      <p class="muted">${esc(fileName || 'Archivo')} · ${dataRows} filas. Revisa antes de guardar: no se apunta nada hasta que pulses el botón.</p>
      <div class="field"><label for="csv-account">Cuenta donde entran</label>
        <select id="csv-account">${accountOptions(ui.accountId)}</select></div>
      <details class="csv-map"${I.mappingReady(m0) ? '' : ' open'}>
        <summary>Columnas del archivo</summary>
        <div class="field"><label for="csv-mode">Importes</label>
          <select id="csv-mode"><option value="signed"${m0.mode === 'signed' ? ' selected' : ''}>Una columna, con signo</option>
          <option value="split"${m0.mode === 'split' ? ' selected' : ''}>Cargo y abono en columnas distintas</option></select></div>
        <div class="field"><label for="csv-col-date">Fecha</label><select id="csv-col-date">${colOptions(m0.date, true)}</select></div>
        <div class="field"><label for="csv-col-concept">Concepto</label><select id="csv-col-concept">${colOptions(m0.concept, true)}</select></div>
        <div class="field" id="csv-f-amount"><label for="csv-col-amount">Importe</label><select id="csv-col-amount">${colOptions(m0.amount, true)}</select></div>
        <div class="field" id="csv-f-positive"><label for="csv-positive">Los importes positivos son</label>
          <select id="csv-positive"><option value="ingreso"${ui.positive === 'ingreso' ? ' selected' : ''}>Ingresos</option>
          <option value="gasto"${ui.positive === 'gasto' ? ' selected' : ''}>Gastos</option></select></div>
        <div class="field" id="csv-f-debit"><label for="csv-col-debit">Cargos (gastos)</label><select id="csv-col-debit">${colOptions(m0.debit, true)}</select></div>
        <div class="field" id="csv-f-credit"><label for="csv-col-credit">Abonos (ingresos)</label><select id="csv-col-credit">${colOptions(m0.credit, true)}</select></div>
      </details>
      <p class="csv-summary" id="csv-summary" role="status" aria-live="polite"></p>
      <div class="csv-bulk"><button type="button" class="chip" id="csv-new">Solo los nuevos</button>
        <button type="button" class="chip" id="csv-none">Ninguno</button></div>
      <div id="csv-list" class="csv-list"></div>
      <label class="csv-keep" id="csv-keep" hidden><input type="checkbox" id="csv-keep-cb" checked aria-label="Mantener el saldo de la cuenta">
        <span><strong>Mantener el saldo de la cuenta</strong><span class="csv-help" id="csv-keep-help"></span></span></label>
      <p class="csv-balance muted" id="csv-balance"></p>
      <button class="btn" id="csv-go">Importar</button>
      <button class="btn secondary" id="csv-cancel">Cancelar</button>`, sheet => {
      const q = sel => /** @type {HTMLElement} */ ($(sel, sheet));
      const money = M.fmtEUR;
      const nearText = it => {
        const mv = getState().movements.find(x => x.id === it.matchId);
        return mv ? `Parecido: ${fmtDate(mv.date, { day: 'numeric', month: 'short' })}${mv.note ? ` · ${esc(String(mv.note).slice(0, 40))}` : ''}`
          : 'Parecido a uno que ya tienes';
      };
      const payValue = c => esc(c.type + ':' + encodeURIComponent(c.id) + ':' + (c.period || ''));
      const rowHTML = (it, i) => {
        const label = `${esc(it.note || 'Sin concepto')}, ${esc(fmtDate(it.date))}`;
        const tag = it.status === 'dup' ? '<span class="csv-tag dup">Ya lo tienes</span>'
          : it.status === 'near' ? `<span class="csv-tag near">${nearText(it)}</span>` : '';
        // v249 (P1-11): si casa con un pago pendiente, la revisión lo
        // sugiere («Este es tu pago X») y la persona lo deja, lo cambia
        // o lo quita; ambiguo viene sin marcar.
        const paySelect = it.payCandidates?.length
          ? `<select class="csv-pay" data-csv-pay="${i}" aria-label="Enlazar ${label} con un pago pendiente">
              <option value=""${it.payLink ? '' : ' selected'}>No enlazar con un pago</option>
              ${it.payCandidates.map(c => `<option value="${payValue(c)}"${it.payLink && I.payCandidateKey(it.payLink) === I.payCandidateKey(c) ? ' selected' : ''}>Este es tu pago ${esc(c.name)} · vence ${esc(fmtDate(c.date, { day: 'numeric', month: 'short' }))}</option>`).join('')}
            </select>` : '';
        return `<div class="csv-row${it.include ? '' : ' off'}">
          <label class="csv-check"><input type="checkbox" data-csv-inc="${i}" ${it.include ? 'checked' : ''} aria-label="Importar ${label}"></label>
          <div class="csv-main"><span class="csv-note">${esc(it.note || 'Sin concepto')}</span>
            <span class="csv-sub">${esc(fmtDate(it.date, { day: 'numeric', month: 'short', year: 'numeric' }))}${tag}</span></div>
          <div class="csv-side"><span class="csv-amt ${it.kind === 'ingreso' ? 'in' : 'out'}">${it.kind === 'ingreso' ? '+' : '−'}${esc(money(it.amountCents))}</span>
            <select class="csv-cat" data-csv-cat="${i}" aria-label="Categoría de ${label}">${categoryOptions(it.category, it.kind)}</select>${paySelect}</div></div>`;
      };
      const paintMapping = () => {
        const split = ui.mapping.mode === 'split';
        q('#csv-f-amount').hidden = split; q('#csv-f-positive').hidden = split;
        q('#csv-f-debit').hidden = !split; q('#csv-f-credit').hidden = !split;
      };
      const paintList = () => {
        const box = q('#csv-list');
        if (!ui.prepared) { box.innerHTML = '<p class="muted">Elige las columnas de fecha e importe para ver los movimientos.</p>'; return; }
        if (!ui.items.length) { box.innerHTML = '<p class="muted">No he encontrado movimientos con esas columnas. Revisa cuál es la de fecha y cuál la de importe.</p>'; return; }
        const shown = ui.items.slice(0, ui.show);
        const rest = ui.items.length - shown.length;
        box.innerHTML = shown.map(rowHTML).join('')
          + (rest > 0 ? `<button type="button" class="btn secondary" id="csv-more">Mostrar ${Math.min(100, rest)} más (${rest} sin ver)</button>` : '');
      };
      const paintFoot = () => {
        const st = getState();
        const account = st.accounts.find(a => a.id === ui.accountId);
        const sum = I.summarize(ui.items, account, today(), st.accounts);
        const sk = ui.prepared?.skipped || { fecha: 0, importe: 0, cero: 0, divisa: 0, doble: 0 };
        const invalid = sk.fecha + sk.importe + sk.cero + sk.doble;
        const linked = ui.items.filter(i => i.include && i.payLink).length;
        const extra = [linked ? `${linked} ${linked === 1 ? 'enlazado' : 'enlazados'} con tu pago pendiente` : '',
          sum.dup ? `${sum.dup} ya los tienes` : '', sum.near ? `${sum.near} parecidos a movimientos tuyos` : '',
          sk.divisa ? `${sk.divisa} en otra divisa (solo entra EUR)` : '',
          invalid ? `${invalid} ${invalid === 1 ? 'fila omitida' : 'filas omitidas'} (sin fecha o importe válidos)` : ''].filter(Boolean).join(' · ');
        q('#csv-summary').innerHTML = ui.items.length
          ? `<strong class="text-strong">${sum.chosen}</strong> para importar: entran ${esc(money(sum.income))} y salen ${esc(money(sum.spent))}.`
            + (extra ? `<span class="csv-extra">${esc(extra)}</span>` : '')
            + (!sum.chosen ? '<span class="csv-extra">Ninguno viene marcado porque todos parecen ya apuntados; marca a mano los que sean nuevos de verdad.</span>' : '')
          : (extra ? esc(extra) : '');
        const keepBox = q('#csv-keep');
        keepBox.hidden = !sum.beforeCutoff;
        if (sum.beforeCutoff) {
          q('#csv-keep-help').textContent = sum.cutoff && (sum.byAccount || []).every(r => !r.beforeCutoff || r.cutoff === sum.cutoff)
            ? `${sum.beforeCutoff} ${sum.beforeCutoff === 1 ? 'movimiento es' : 'movimientos son'} del ${fmtDate(sum.cutoff, { day: 'numeric', month: 'short', year: 'numeric' })} o anteriores: el saldo que fijaste ya los incluía, así que no se suman otra vez.`
            : `${sum.beforeCutoff} ${sum.beforeCutoff === 1 ? 'movimiento es' : 'movimientos son'} anteriores al saldo fijado de su cuenta: esos saldos ya los incluían, así que no se suman otra vez.`;
        }
        // v280: previsión por cuenta afectada.
        const lines = (sum.byAccount || []).map(row => {
          const acc = st.accounts.find(a => a.id === row.accountId);
          if (!acc) return '';
          const now = M.accountBalance(st, acc);
          const after = now + row.net - row.futureNet
            - (ui.keepBalance ? row.beforeCutoffNet : 0);
          const accName = acc.name;
          return `Saldo de ${accName}: ${money(now)} → ${money(after)}`;
        }).filter(Boolean);
        q('#csv-balance').textContent = lines.length
          ? `${lines.join(' · ')}. Compáralo con el de tu banco.` : '';
        const go = /** @type {HTMLButtonElement} */ (q('#csv-go'));
        go.disabled = !sum.chosen;
        go.textContent = sum.chosen ? `Importar ${sum.chosen} ${sum.chosen === 1 ? 'movimiento' : 'movimientos'}` : 'Nada que importar';
      };
      const recompute = () => {
        ui.prepared = I.mappingReady(ui.mapping)
          ? I.prepareImport(rows, ui.mapping, getState(), ui.accountId, { positive: ui.positive }) : null;
        ui.items = ui.prepared?.items || [];
        ui.show = 100;
        paintList(); paintFoot();
      };
      const COLS = { 'csv-col-date': 'date', 'csv-col-concept': 'concept', 'csv-col-amount': 'amount',
        'csv-col-debit': 'debit', 'csv-col-credit': 'credit' };
      sheet.addEventListener('change', e => {
        const t = /** @type {HTMLInputElement & HTMLSelectElement} */ (e.target);
        if (t.id === 'csv-account') { ui.accountId = t.value; recompute(); return; }
        if (t.id === 'csv-mode') { ui.mapping.mode = t.value === 'split' ? 'split' : 'signed'; paintMapping(); recompute(); return; }
        if (t.id === 'csv-positive') { ui.positive = t.value === 'gasto' ? 'gasto' : 'ingreso'; recompute(); return; }
        if (COLS[t.id]) { ui.mapping[COLS[t.id]] = Number(t.value); recompute(); return; }
        if (t.id === 'csv-keep-cb') { ui.keepBalance = t.checked; paintFoot(); return; }
        if (t.dataset.csvInc !== undefined) {
          const it = ui.items[Number(t.dataset.csvInc)];
          if (it) { it.include = t.checked; t.closest('.csv-row')?.classList.toggle('off', !t.checked); paintFoot(); }
          return;
        }
        if (t.dataset.csvPay !== undefined) {
          const i = Number(t.dataset.csvPay), it = ui.items[i];
          if (!it) return;
          const cand = (it.payCandidates || []).find(c => payValue(c) === t.value) || null;
          it.payLink = !cand ? null
            : cand.type === 'recurring'
              ? { type: 'recurring', id: cand.id, period: cand.period }
              : { type: 'scheduled', id: cand.id };
          if (cand) {
            // Un pago, un enlace: si otra fila lo tenía, se le quita.
            ui.items.forEach((o, j) => {
              if (j === i || !o.payLink
                || I.payCandidateKey(o.payLink) !== I.payCandidateKey(cand)) return;
              o.payLink = null;
              const sel = /** @type {HTMLSelectElement|null} */ ($(`[data-csv-pay="${j}"]`, sheet));
              if (sel) sel.value = '';
            });
            if (!it.edited && cand.category) {
              it.category = cand.category;
              const sel = /** @type {HTMLSelectElement|null} */ ($(`[data-csv-cat="${i}"]`, sheet));
              if (sel) sel.value = cand.category;
            }
          }
          paintFoot();
          return;
        }
        if (t.dataset.csvCat !== undefined) {
          const i = Number(t.dataset.csvCat), it = ui.items[i];
          if (!it) return;
          it.category = t.value; it.edited = true;
          // Lo que acabas de elegir vale para las filas del mismo comercio que aún no has tocado.
          const key = I.merchantKey(it.note);
          if (key) ui.items.forEach((o, j) => {
            if (j === i || o.edited || o.kind !== it.kind || I.merchantKey(o.note) !== key) return;
            o.category = t.value;
            const sel = /** @type {HTMLSelectElement|null} */ ($(`[data-csv-cat="${j}"]`, sheet));
            if (sel) sel.value = t.value;
          });
        }
      });
      sheet.addEventListener('click', e => {
        const btn = /** @type {HTMLElement} */ (e.target).closest('button');
        if (!btn) return;
        if (btn.id === 'csv-more') { ui.show += 100; paintList(); return; }
        if (btn.id === 'csv-new' || btn.id === 'csv-none') {
          for (const it of ui.items) it.include = btn.id === 'csv-new' && it.status === 'new';
          paintList(); paintFoot(); return;
        }
        if (btn.id === 'csv-cancel') { closeSheet(); return; }
        if (btn.id !== 'csv-go') return;
        if (ui.csvBusy) return;
        ui.csvBusy = true;
        const n = ui.items.filter(i => i.include).length;
        if (!n) { ui.csvBusy = false; return; }
        if (getState().movements.length + n > M.LIMITS.MAX_ROWS_PER_COLLECTION) {
          ui.csvBusy = false;
          toast('Con esto superarías el máximo de movimientos que Áine guarda.', null, { kind: 'error' }); return;
        }
        // v283: applyImport puede lanzar (duplicado aparecido tras la
        // revisión, cuenta borrada…): el motivo se anuncia y el botón
        // revive; antes era excepción muda con csvBusy atascado.
        let ok = false;
        try {
          ok = dispatch({ msg: `Importados ${n} ${n === 1 ? 'movimiento' : 'movimientos'}.`,
            mutate: () => { I.applyImport(getState(), ui.items, ui.accountId, { keepBalance: ui.keepBalance }); } });
        } catch (e) { toast(e.message || 'No se pudo importar: revisa la lista y vuelve a intentarlo.', null, { kind: 'error', duration: 8000 }); }
        finally { ui.csvBusy = false; }
        if (ok !== false) closeSheet();
      });
      paintMapping();
      recompute();
    });
  }
  const getLastExportAt = () => lastExportAt;
  return { openAddMenu, openSearch, shareOrDownload, exportBackup, exportCSV, exportRawText, importFromFile, importCsvFromFile, restoreAutoBackup, getLastExportAt };
}
