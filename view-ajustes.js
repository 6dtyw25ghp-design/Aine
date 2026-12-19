// Vista Ajustes, extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
//
// v88: diseño de listas agrupadas como Ajustes de iOS. Una sola página con
// scroll (sin subpantallas): título de sección fuera de la tarjeta, filas con
// icono en cuadrado de color, campos con la etiqueta a la izquierda y el valor
// a la derecha, y el texto explicativo como pie de la sección. Los `id` de los
// campos y los `data-action` son los de siempre: el binding está en actions.js.
import * as M from './model.js';
import { VERSION } from './constants.js';
import { esc, fmtDate, capFirst, icon, sepCorto } from './util.js';

// ---------- piezas de la lista agrupada (sin estilos en línea: CSP) ----------
const tile = (name, color) => `<span class="tile-ico ${color}" aria-hidden="true">${icon(name)}</span>`;
const group = (title, body, foot = '') =>
  `<section class="set-group"><h2>${title}</h2><div class="card settings-card set-card">${body}</div>${foot}</section>`;
const foot = (text, id = '') => `<p class="set-foot"${id ? ` id="${id}"` : ''}>${text}</p>`;
const lines = (title, detail) => `<span class="grow"><span class="set-title">${title}</span>${detail ? `<span class="set-detail">${detail}</span>` : ''}</span>`;
const row = (ico, color, title, detail, control = '') =>
  `<div class="set-row">${tile(ico, color)}${lines(title, detail)}${control}</div>`;
// Fila que lleva a otra cosa (exportar, importar…): icono, texto y «›».
const link = (act, ico, color, title, detail) =>
  `<button class="set-row set-link" data-action="${act}">${tile(ico, color)}${lines(title, detail)}<span class="chev" aria-hidden="true">›</span></button>`;
// Acción de texto (azul; en rojo si es destructiva).
const action = (act, label, cls = '') =>
  `<button class="set-row set-action${cls ? ' ' + cls : ''}" data-action="${act}">${label}</button>`;
// Campo en línea: etiqueta a la izquierda, valor a la derecha, ayuda debajo.
const inputRow = (label, id, attrs, suffix = '', hint = '', wide = false, type = '', ico = '', color = '') =>
  `<div class="set-item"><label class="set-row" for="${id}">${ico ? tile(ico, color) : ''}<span class="set-label">${label}</span>` +
  `<input class="set-input${wide ? ' wide' : ''}"${type ? ` type="${type}"` : ''} id="${id}" ${attrs}>${suffix ? `<span class="set-suffix">${suffix}</span>` : ''}</label>` +
  `${hint ? `<p class="set-hint">${hint}</p>` : ''}</div>`;
const segRow = (label, buttons, hint = '', cls = '') =>
  `<div class="set-item set-seg"><span class="set-label">${label}</span>` +
  `<div class="segmented m-0${cls ? ' ' + cls : ''}" role="group" aria-label="${label}">${buttons}</div>` +
  `${hint ? `<p class="set-hint">${hint}</p>` : ''}</div>`;
const switchRow = (ico, color, title, detail, act, on, label) =>
  row(ico, color, title, detail,
    `<button class="switch${on ? ' on' : ''}" data-action="${act}" role="switch" aria-label="${label}" aria-checked="${!!on}"></button>`);
const segInlineRow = (label, buttons, cls = '') =>
  `<div class="set-row set-seg-inline"><span class="set-label">${label}</span>` +
  `<div class="segmented m-0${cls ? ' ' + cls : ''}" role="group" aria-label="${label}">${buttons}</div></div>`;
const valueLink = (act, ico, color, title, value, scroll = '') =>
  `<button class="set-row set-link" data-action="${act}"${scroll ? ` data-tab="finanzas" data-scroll="${scroll}" data-push="1"` : ''}>${tile(ico, color)}${lines(title, '')}${value ? `<span class="set-value">${value}</span>` : ''}<span class="chev" aria-hidden="true">›</span></button>`;
const empty = text => `<p class="set-row set-empty">${text}</p>`;
const hours = min => (min / 60).toString().replace('.', ',');

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewAjustes(ctx) {
  const { getState, prefs, header, vacMode, today, dias, corrupt, safeGet,
    syncStatusText, syncClient, localHolidayEntries, readHistory, readErrorLog, gesturesOff, autoBackupInfo, e2eState, ledgerObservationText, hasLegacyCopy } = ctx;
  // ---------- Ajustes ----------
  function renderAjustes() {
    const s = getState().settings;
    const lastExport = safeGet('aine-last-export') || safeGet('argent-last-export');
    const stale = !lastExport || (Date.now() - Number(lastExport)) > 30 * 864e5;
    const exportDays = lastExport ? Math.floor((Date.now() - Number(lastExport)) / 864e5) : null;
    const session = syncClient.session;
    const e2e = e2eState ? e2eState() : 'off';
    const backups = autoBackupInfo ? autoBackupInfo() : { rows: [], warning: '' };
    const backupRows = backups.rows || [];
    const acts = ['restore-auto', 'restore-auto-prev', 'restore-auto-prev2'];

    // ----- Cuenta y sincronización -----
    const cuenta = session
      ? group('Cuenta y sincronización', `
        ${row('user', 'blue', 'Sesión iniciada', esc(session.user.email || 'tu cuenta'))}
        <div class="set-row">${tile('cloud', 'green')}<span class="grow"><span class="set-title">Sincronización</span>
          <span class="set-detail" aria-live="polite">${esc(syncStatusText())}</span></span></div>
        <div class="set-row enc-line">${tile('lock', 'purple')}${lines('Cifrado de extremo a extremo', e2e !== 'off'
          ? '<strong>Cifrado de extremo a extremo activado:</strong> lo de la nube va cifrado con tu frase y quien administra el proyecto no puede leerlo.'
          : '<strong>Sin cifrado de extremo a extremo:</strong> quien administra el proyecto puede leer tus datos; puedes activarlo abajo con una frase tuya.')}</div>
        ${action('sync-now', 'Sincronizar ahora')}
        ${action('sync-e2e', e2e === 'locked' ? 'Desbloquear el cifrado' : e2e === 'on' ? 'Cifrado activado' : 'Activar cifrado de extremo a extremo')}
        ${action('sync-logout', 'Cerrar sesión', 'danger')}
        ${action('sync-logout-global', 'Cerrar sesión en todos los aparatos', 'danger')}
        <div class="set-fold flush"><details class="privacy-fold adv-fold">
          <summary>Opciones avanzadas<span class="chev" aria-hidden="true">›</span></summary>
          <p class="desc">Puedes exportar una copia abajo antes de borrar nada. Borrar tus datos de la nube no elimina tu cuenta de acceso; para eso está «Borrar mi cuenta».</p>
          ${action('sync-delete-cloud', 'Borrar mis datos de la nube', 'danger')}
          ${action('sync-delete-account', 'Borrar mi cuenta', 'danger')}
        </details></div>`,
      foot('Los cambios se sincronizan automáticamente cuando hay conexión. Si el estado indica «pendientes» o «sin conexión», espera a que aparezca «Sincronizado» antes de dar por terminada la copia en la nube. Tus datos locales se conservan aunque cierres sesión. Las demás cuentas no pueden verlos.'))
      : group('Cuenta y sincronización', `
        ${row('user', 'gray', 'Sin cuenta', 'Tus datos no salen de este aparato')}
        ${action('sync-login', 'Entrar')}
        ${action('sync-signup', 'Crear cuenta')}`,
      foot(`Con cuenta se guardan también en Supabase y Áine los sincroniza sola entre aparatos. Por defecto
      sin cifrado de extremo a extremo: quien administra el proyecto puede
      leerlos; puedes activarlo con una frase tuya tras entrar.`));

    // ----- Datos -----
    const exportMsg = !lastExport
      ? 'Nunca has exportado una copia en este aparato. Exporta una y guárdala donde quieras.'
      : stale
        ? `Tu última copia es del ${fmtDate(M.todayStr(new Date(Number(lastExport))))}, hace ${exportDays} días. Exporta una nueva y guárdala donde quieras.`
        : `Última copia exportada el ${fmtDate(M.todayStr(new Date(Number(lastExport))))}, hace ${exportDays} ${exportDays === 1 ? 'día' : 'días'}.`;
    const datos = group('Datos', `
        ${link('export', 'download', 'blue', 'Exportar copia', '')}
        ${link('import', 'upload', 'orange', 'Importar copia', '')}
        ${link('import-csv', 'upload', 'green', 'Importar CSV del banco', 'Revisas cada movimiento antes de guardar; lo que ya tienes no se repite.')}
        ${link('export-csv-movements', 'download', 'green', 'CSV movimientos', '')}
        ${link('export-csv-bote', 'download', 'green', 'CSV bote', '')}
        ${corrupt.raw ? `${action('export-corrupt', 'Exportar texto original dañado')}${action('corrupt-accept', 'Seguir con lo recuperado')}` : ''}
        ${hasLegacyCopy?.() ? action('delete-legacy-copy', 'Borrar copia antigua de Argent', 'danger') : ''}`,
    foot('El CSV abre en Excel o Numbers con fecha, categoría, cuenta e importe. La copia completa sigue siendo el JSON. Para importar el CSV de tu banco hacen falta fecha, concepto e importe.')
      + (backups.warning ? foot(esc(backups.warning)) : '')
      + foot('Calculando el espacio que usa Áine…', 'storage-usage'));
    const copias = backupRows.length ? group('Copias automáticas', backupRows.map((r, i) =>
      `<div class="auto-backup-row"><span class="grow"><span class="set-title">Copia automática</span>
          <span class="set-detail">${r.at ? sepCorto(new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.at))) : 'sin fecha'}</span></span>
          <button class="btn secondary" data-action="${acts[i]}">Restaurar</button></div>`).join('')) : '';

    // ----- Calendario laboral y festivos -----
    const region = M.holidayRegion(s);
    const calendario = group('Turnos y bote', `
        ${inputRow('Jornada de referencia', 'set-work', `inputmode="decimal" value="${hours(s.workdayMinutes)}"`, 'h', '', false, '', 'clock', 'blue')}
        ${inputRow('Municipio', 'set-municipality', `value="${esc(s.municipality || '')}" placeholder="Tu municipio"`, '', '', true, '', 'pin', 'red')}
        ${inputRow('Vacaciones', 'set-vac', `inputmode="numeric" value="${s.vacationDays}"`, 'días', '', false, '', 'plane', 'cyan')}
        ${inputRow('Contrato semanal', 'set-weekly-contract',
          `inputmode="decimal" value="${s.weeklyContractMinutes ? hours(s.weeklyContractMinutes) : ''}" placeholder="Ninguno"`, 'h/semana',
          'Si lo pones, Calendario compara tus horas de la semana con tu contrato. Vacío = solo jornada diaria.')}
        ${inputRow('Hora de cambio de día', 'set-day-cutoff', `inputmode="numeric" value="${s.dayCutoffHour || 0}"`, 'h',
          'Si tu turno acaba pasada la medianoche, pon por ejemplo 4: antes de esa hora, «Cerrar el día» cierra ayer. 0 = medianoche, como siempre.')}
        ${segRow('Cómo cuentan las vacaciones', `
          <button data-action="vac-mode" data-v="laborables" class="${vacMode() === 'laborables' ? 'active' : ''}" aria-pressed="${vacMode() === 'laborables'}">Laborables</button>
          <button data-action="vac-mode" data-v="naturales" class="${vacMode() === 'naturales' ? 'active' : ''}" aria-pressed="${vacMode() === 'naturales'}">Naturales</button>`,
          'Laborables: fines de semana y festivos no gastan vacaciones. Se guarda al momento, como el resto de ajustes.')}
        ${segRow('Festivos de referencia', `
          <button data-action="holiday-region" data-v="comunitat-valenciana" class="${region === 'comunitat-valenciana' ? 'active' : ''}" aria-pressed="${region === 'comunitat-valenciana'}">Comunitat Valenciana</button>
          <button data-action="holiday-region" data-v="nacionales" class="${region === 'nacionales' ? 'active' : ''}" aria-pressed="${region === 'nacionales'}">Solo nacionales</button>`,
          region === 'nacionales'
            ? 'Solo los nacionales, calculados por reglas y marcados como estimados; añade los de tu comunidad o municipio como locales si te faltan.'
            : 'Comunitat Valenciana: 2026 y 2027 salen del DOGV; de 2028 en adelante son estimados hasta que salga el calendario oficial.')}`,
    foot('Tu jornada de referencia marca cuánto suma o resta cada turno en la bolsa.'));
    const locales = localHolidayEntries().sort((a, b) => a[0].localeCompare(b[0])).map(([d, n]) =>
      `<div class="set-row">${lines(esc(n), capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })))}
          <button class="chip-del" data-action="del-local-holiday" data-date="${esc(d)}" aria-label="Quitar ${esc(n)}">${icon('trash')}</button></div>`).join('');
    const festivos = group('Festivos locales', `
        ${locales || empty('Sin festivos locales añadidos.')}
        <div class="holiday-form">
          ${inputRow('Fecha', 'lh-date', `value="${today()}"`, '', '', false, 'date')}
          ${inputRow('Nombre', 'lh-name', 'placeholder="Fiestas patronales…"', '', '', true)}
        </div>
        ${action('add-local-holiday', 'Añadir festivo local')}`,
    foot('Los de tu municipio, además de los de referencia.'));

    // ----- Dinero -----
    // Un solo grupo (v194): los enlaces a Finanzas y los ajustes de
    // dinero vivían en dos grupos «Dinero» separados por otras secciones.
    const turnosRef = calendario;
    const datosRef = datos;
    const dinero = group('Dinero', `
        ${valueLink('goto', 'euro', 'green', 'Cuentas', getState().accounts.length, 'fin-cuentas')}
        ${valueLink('goto', 'chart', 'orange', 'Presupuestos', Object.keys(s.budgets?.gasto || {}).length + Object.keys(s.budgets?.ingreso || {}).length, 'fin-categorias')}
        ${valueLink('goto', 'tag', 'purple', 'Categorías', '', 'fin-categorias')}
        ${inputRow('Salario (opcional)', 'set-salary',
          `inputmode="decimal" placeholder="Sin fijar" value="${s.salaryCents ? (s.salaryCents / 100).toFixed(2).replace('.', ',') : ''}"`, '€/mes',
          'Solo como referencia tuya. Cada mes cobras una cantidad distinta, así que no entra en la previsión.')}
        ${segRow('«Puedes gastar» mira hasta', `
          <button data-action="spend-horizon" data-v="month" class="${s.spendHorizon !== 'payday' ? 'active' : ''}" aria-pressed="${s.spendHorizon !== 'payday'}">Fin de mes + 7 días</button>
          <button data-action="spend-horizon" data-v="payday" class="${s.spendHorizon === 'payday' ? 'active' : ''}" aria-pressed="${s.spendHorizon === 'payday'}">Tu próximo cobro</button>`,
          'Por defecto descuenta también los pagos de los 7 días siguientes a fin de mes, para que el alquiler del día 1 no te pille por sorpresa.')}
        ${s.spendHorizon === 'payday' ? inputRow('Fecha de tu próximo cobro', 'set-next-pay', `value="${esc(s.nextPayDate || '')}"`, '',
          '«Puedes gastar» descuenta solo lo que vence antes de ese día. Si la fecha pasa, Áine la rueda al mes siguiente.', false, 'date') : ''}
        ${switchRow('coins', 'orange', 'El bote cuenta como ingreso', 'Suma en el resumen del mes y entra en Efectivo', 'bote-income', s.boteIncome, 'El bote cuenta como ingreso')}`,
    foot('El salario es solo una referencia: la previsión nunca cuenta una nómina media. Las cuentas se ajustan desde Hoy o Finanzas.')
      + foot('Los ajustes se guardan al momento al salir de cada campo.'));

    // ----- Apariencia -----
    const apariencia = group('Apariencia', `
        ${segInlineRow('Tema', [['dark', 'Oscuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([v, l]) =>
          `<button data-action="theme" data-v="${v}" class="${(prefs?.theme || s.theme) === v ? 'active' : ''}" aria-pressed="${(prefs?.theme || s.theme) === v}">${l}</button>`).join(''), 'seg-3')}
        ${segInlineRow('Calendario', [['puntos', 'Puntos'], ['relleno', 'Relleno']].map(([v, l]) =>
          `<button data-action="cal-style" data-v="${v}" class="${(prefs?.calStyle === 'relleno' ? 'relleno' : 'puntos') === v ? 'active' : ''}" aria-pressed="${(prefs?.calStyle === 'relleno' ? 'relleno' : 'puntos') === v}">${l}</button>`).join(''))}
        ${'vibrate' in navigator ? switchRow('bolt', 'orange', 'Vibración suave', 'Confirmaciones y avisos al guardar y al tocar', 'vibration', s.vibration, 'Vibración suave') : ''}`,
    foot('Oscuro es el modo principal de Áine; el claro queda a un toque.'));

    // ----- Privacidad -----
    const privacidad = group('Privacidad, en claro', `
      <div class="set-fold"><details class="privacy-fold">
        <summary>Sin cuenta, nada sale de este aparato. Con cuenta, se guarda en Supabase; el cifrado de extremo a extremo es opcional.<span class="chev" aria-hidden="true">›</span></summary>
        <p class="desc">Sin cuenta, tus datos no salen de este aparato: Áine no los manda a ningún sitio.
        Con cuenta, se guardan también en Supabase. Por defecto sin cifrado de
        extremo a extremo: quien administra el proyecto puede leerlos. Si activas
        el cifrado con tu frase, lo de la nube va cifrado y ni quien administra
        el proyecto puede abrirlo; sin frase ni código de recuperación no se
        pueden recuperar los datos de la nube. Las demás cuentas no
        pueden ver los tuyos. No hay publicidad ni rastreadores. Exportar una copia o un CSV crea un archivo
        con tus cifras: guárdalo donde guardarías un extracto del banco y no lo compartas a la ligera.
        Puedes exportar tus datos o borrarlos de la nube desde «Cuenta y sincronización»
        cuando quieras; borrar la nube no borra tu cuenta de acceso, para eliminarla
        pide a quien administra el proyecto que la borre.</p>
      </details></div>`);

    // ----- Diagnóstico -----
    const mov = getState().movements.length;
    const diagnostico = group('Diagnóstico', `
        ${row('pulse', 'gray', `Versión ${VERSION}`,
          `${mov} ${mov === 1 ? 'movimiento' : 'movimientos'} · ${dias(getState().bote.length)} de bote · ${dias(getState().shifts.length)} marcados`)}
        ${M.holidayTableWarning(new Date().toISOString().slice(0,10)) ? row('pulse','gray','Festivos',M.holidayTableWarning(new Date().toISOString().slice(0,10))) : ''}
        ${row('pulse', 'gray', 'Tombstones', `${(getState().tombstones||[]).length} registros · ${JSON.stringify(getState().tombstones||[]).length} caracteres (sin purga)`)}
        ${row('pulse', 'gray', 'Sincronización ledger', ledgerObservationText ? ledgerObservationText() : 'Ledger: observación no disponible.')}
        ${switchRow('sliders', 'blue', 'Gestos avanzados',
          'Cerrar hojas desde el cuerpo y deslizar filas. Si en tu iPhone fallan, apágalos y quedan el asa, la cabecera y el botón ⋯.',
          'gestures-toggle', !(gesturesOff && gesturesOff()), 'Gestos avanzados')}`);
    const errores = readErrorLog ? readErrorLog() : [];
    const registro = group('Registro de errores', `
        ${errores.length ? errores.slice(-5).reverse().map(r =>
          `<div class="set-row">${lines(esc(r.message), `${esc(String(r.at).slice(0, 16).replace('T', ' '))} · ${esc(r.version || '')}`)}</div>`).join('')
          + action('export-error-log', 'Exportar registro') + action('clear-error-log', 'Borrar registro', 'danger')
          : empty('Sin errores registrados en este aparato.')}`,
    foot('El registro guarda como máximo 50, sin importes ni datos financieros.'));
    const historia = readHistory ? readHistory() : [];
    const acciones = group('Últimas acciones', historia.length
      ? historia.slice(0, 8).map(r => `<div class="set-row">${lines(esc(r.label),
          capFirst(fmtDate(String(r.at).slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })))}</div>`).join('')
        + action('history-clear', 'Borrar histórico', 'danger')
      : empty('Sin acciones registradas en este aparato.'));

    return `
    ${header('Ajustes', { search: false })}
    ${dinero}${turnosRef}${apariencia}${datosRef}${cuenta}${copias}${festivos}${privacidad}${diagnostico}${registro}${acciones}
    <p class="footer-counts">${session ? 'Áine guarda tus datos en este dispositivo y los sincroniza con tu cuenta.' : 'Áine guarda tus datos solo en este dispositivo.'}</p>`;
  }
  return { renderAjustes };
}
