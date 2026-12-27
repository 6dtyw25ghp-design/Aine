// Vista Ajustes (listas agrupadas iOS, una página). Estado fresco, nunca capturado.
import * as M from './model.js';
import { VERSION } from './constants.js';
import { esc, fmtDate, capFirst, icon, sepCorto } from './util.js';
import { perfRowsText } from './perf.js';

// ---------- piezas de la lista agrupada (sin estilos en línea: CSP) ----------
// Contrato esc() (v196): label/title de campo es texto plano y se escapa
// en el helper; body/detail/foot/buttons son HTML ya construido por el
// llamante, que escapa ahí el texto de usuario (email, festivo, error…).
const tile = (name, color) => `<span class="tile-ico ${color}" aria-hidden="true">${icon(name)}</span>`;
const group = (title, body, foot = '') =>
  `<section class="set-group"><h2>${title}</h2><div class="card settings-card set-card">${body}</div>${foot}</section>`;
const foot = (text, id = '', more = '') =>
  `<div class="set-foot-row"><p class="set-foot"${id ? ` id="${id}"` : ''}>${text}</p>${infoFold('esta sección', more)}</div>`;
const lines = (title, detail) => `<span class="grow"><span class="set-title">${title}</span>${detail ? `<span class="set-detail">${detail}</span>` : ''}</span>`;
const row = (ico, color, title, detail, control = '') =>
  `<div class="set-row">${tile(ico, color)}${lines(title, detail)}${control}</div>`;
// Fila que lleva a otra cosa (exportar, importar…): icono, texto y «›».
const chev = `<span class="chev" aria-hidden="true">${icon('chevR')}</span>`;
const link = (act, ico, color, title, detail) =>
  `<button class="set-row set-link" data-action="${act}">${tile(ico, color)}${lines(title, detail)}${chev}</button>`;
// v195 (fase 3): ayuda visible de una línea; el resto tras ⓘ.
const infoFold = (label, text) => text
  ? `<details class="set-info"><summary aria-label="Más información: ${esc(label)}">${icon('info')}</summary><p>${text}</p></details>` : '';
const hintHtml = (label, hint) => {
  if (!hint) return '';
  const [short, long] = Array.isArray(hint) ? hint : [hint, ''];
  return `<div class="set-hint-row"><p class="set-hint">${short}</p>${infoFold(label, long)}</div>`;
};
// Acción de texto (azul; en rojo si es destructiva).
const action = (act, label, cls = '') =>
  `<button class="set-row set-action${cls ? ' ' + cls : ''}" data-action="${esc(act)}">${esc(label)}</button>`;
// Campo en línea: etiqueta a la izquierda, valor a la derecha, ayuda debajo.
/** @param {string} label @param {string} id @param {string} attrs @param {string} [suffix]
 *  @param {string|string[]} [hint] @param {boolean} [wide] @param {string} [type]
 *  @param {string} [ico] @param {string} [color] */
const inputRow = (label, id, attrs, suffix = '', hint = '', wide = false, type = '', ico = '', color = '') =>
  `<div class="set-item"><label class="set-row" for="${id}">${ico ? tile(ico, color) : ''}<span class="set-label">${esc(label)}</span>` +
  `<input class="set-input${wide ? ' wide' : ''}"${type ? ` type="${type}"` : ''} id="${id}" ${attrs}>${suffix ? `<span class="set-suffix">${suffix}</span>` : ''}</label>` +
  `${hintHtml(label, hint)}</div>`;
/** @param {string} label @param {string} buttons @param {string|string[]} [hint] @param {string} [cls] */
const segRow = (label, buttons, hint = '', cls = '') =>
  `<div class="set-item set-seg"><span class="set-label">${esc(label)}</span>` +
  `<div class="segmented m-0${cls ? ' ' + cls : ''}" role="group" aria-label="${esc(label)}">${buttons}</div>` +
  `${hintHtml(label, hint)}</div>`;
const switchRow = (ico, color, title, detail, act, on, label) =>
  row(ico, color, title, detail,
    `<button class="switch${on ? ' on' : ''}" data-action="${act}" role="switch" aria-label="${esc(label)}" aria-checked="${!!on}"></button>`);
const segInlineRow = (label, buttons, cls = '') =>
  `<div class="set-row set-seg-inline"><span class="set-label">${esc(label)}</span>` +
  `<div class="segmented m-0${cls ? ' ' + cls : ''}" role="group" aria-label="${esc(label)}">${buttons}</div></div>`;
const valueLink = (act, ico, color, title, value, scroll = '') =>
  `<button class="set-row set-link" data-action="${act}"${scroll ? ` data-tab="finanzas" data-scroll="${scroll}" data-push="1" data-fin-current="1"` : ''}>${tile(ico, color)}${lines(title, '')}${value ? `<span class="set-value">${value}</span>` : ''}${chev}</button>`;
const empty = text => `<p class="set-row set-empty">${text}</p>`;
const hours = min => (min / 60).toString().replace('.', ',');

// v288 · diagnóstico del borde superior (degradado iOS 26/27 en la
// PWA instalada): qué detecta la app en este aparato, sin datos
// personales. Se mide al pintar Avanzado, en reposo: el hit-test
// en el centro a 4px es el que WebKit usa para decidir si pinta
// su blur de borde o lo sustituye por el elemento opaco.
const edgeDiagnostics = () => {
  if (typeof document === 'undefined' || typeof window === 'undefined') return '';
  try {
    const band = document.querySelector('#top-edge');
    const rect = band ? band.getBoundingClientRect() : null;
    const probe = document.createElement('div');
    probe.style.position = 'fixed'; probe.style.top = '0'; probe.style.left = '0';
    probe.style.width = '1px'; probe.style.height = 'env(safe-area-inset-top)';
    probe.style.visibility = 'hidden'; probe.style.pointerEvents = 'none';
    document.body.appendChild(probe);
    const safeTop = Math.round(probe.getBoundingClientRect().height);
    probe.remove();
    const hit = document.elementFromPoint(window.innerWidth / 2, 4);
    const hitName = hit
      ? (hit.id ? '#' + hit.id : hit.tagName.toLowerCase()) +
        (typeof hit.className === 'string' && hit.className
          ? '.' + hit.className.trim().split(/\s+/).join('.') : '')
      : 'nada';
    const meta = /** @type {HTMLMetaElement|null} */ (
      document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'));
    const navStandalone = /** @type {any} */ (navigator).standalone;
    const lines = [
      `versión: ${VERSION}`,
      `data-standalone: ${document.documentElement.dataset.standalone || '—'}`,
      `navigator.standalone: ${String(navStandalone)}`,
      `display-mode standalone: ${matchMedia('(display-mode: standalone)').matches ? 'sí' : 'no'}`,
      `safe-area-inset-top: ${safeTop}px`,
      `apple-mobile-web-app-status-bar-style: ${meta ? meta.content : '—'}`,
      `#top-edge: ${rect ? `${Math.round(rect.width)}×${Math.round(rect.height)}px` : 'no está'}` +
        (band ? ` · fondo ${getComputedStyle(band).backgroundColor}` : ''),
      `elementFromPoint(centro, 4): ${hitName}`,
      `innerHeight: ${window.innerHeight}px`,
    ];
    return lines.map(esc).join('<br>');
  } catch { return 'No se pudo medir en este aparato.'; }
};

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewAjustes(ctx) {
  const { getState, prefs, header, vacMode, today, dias, corrupt, safeGet,
    syncStatusText, syncClient, localHolidayEntries, readHistory, readErrorLog, gesturesOff, autoBackupInfo, e2eState, ledgerObservationText, hasLegacyCopy, getSubView, readPerfLog } = ctx;
  // ---------- Ajustes ----------
  function renderAjustes() {
    const s = getState().settings;
    const lastExport = safeGet('aine-last-export') || safeGet('argent-last-export');
    const stale = !lastExport || (Date.now() - Number(lastExport)) > 30 * 864e5;
    const exportDays = lastExport ? Math.floor((Date.now() - Number(lastExport)) / 864e5) : null;
    const session = syncClient.session;
    const sub = getSubView ? getSubView() : null;
    const subHead = title => `<header class="top sub-top"><button class="back-btn" data-action="pop-view" aria-label="Volver a Ajustes">${icon('chevL')}Ajustes</button><h1>${esc(title)}</h1></header>`;

    const buildCuenta = () => {
    const e2e = e2eState ? e2eState() : 'off';
    // ----- Cuenta y sincronización -----
    const cuenta = session
      ? group('Cuenta y sincronización', `
        ${row('user', 'blue', 'Sesión iniciada', esc(session.user.email || 'tu cuenta'))}
        <div class="set-row">${tile('cloud', 'green')}<span class="grow"><span class="set-title">Sincronización</span>
          <span class="set-detail" aria-live="polite" data-sync-text>${esc(syncStatusText())}</span></span></div>
        <div class="set-row enc-line">${tile('lock', 'purple')}${lines('Cifrado de extremo a extremo', e2e === 'pending'
          ? '<strong>Pendiente de subir:</strong> el cambio de cifrado aún no está confirmado en la nube.'
          : e2e !== 'off'
          ? '<strong>Activado:</strong> la nube va cifrada con tu frase.'
          : '<strong>Sin cifrar:</strong> puedes activarlo abajo con tu frase.')}</div>
        ${action('sync-now', 'Sincronizar ahora')}
        ${action('sync-e2e', e2e === 'locked' ? 'Desbloquear el cifrado' : e2e === 'pending' ? 'Cifrado pendiente de subir' : e2e === 'on' ? 'Cifrado activado' : 'Activar cifrado de extremo a extremo')}
        ${action('sync-logout', 'Cerrar sesión', 'danger')}
        ${action('sync-logout-global', 'Cerrar sesión en todos los aparatos', 'danger')}
        <div class="set-fold flush"><details class="privacy-fold adv-fold">
          <summary>Opciones avanzadas${chev}</summary>
          <p class="desc">Puedes exportar una copia abajo antes de borrar nada. Borrar tus datos de la nube no elimina tu cuenta de acceso; para eso está «Borrar mi cuenta».</p>
          ${action('sync-delete-cloud', 'Borrar mis datos de la nube', 'danger')}
          ${action('sync-delete-account', 'Borrar mi cuenta', 'danger')}
        </details></div>`,
      foot('Se sincroniza sola cuando hay conexión.', '',
        'Si el estado indica «pendientes» o «sin conexión», espera a que aparezca «Sincronizado» antes de dar por terminada la copia en la nube. Tus datos locales se conservan aunque cierres sesión. Las demás cuentas no pueden verlos.'))
      : group('Cuenta y sincronización', `
        ${row('user', 'gray', 'Sin cuenta', 'Tus datos no salen de este aparato')}
        ${action('sync-login', 'Entrar')}
        ${action('sync-signup', 'Crear cuenta')}`,
      foot('Con cuenta, tus datos se sincronizan entre aparatos.', '',
        'Se guardan también en Supabase. Por defecto sin cifrado de extremo a extremo: quien administra el proyecto puede leerlos; puedes activarlo con una frase tuya tras entrar.'));

      return cuenta;
    };
    const buildDatos = () => {
    const backups = autoBackupInfo ? autoBackupInfo() : { rows: [], warning: '' };
    const backupRows = backups.rows || [];
    const acts = ['restore-auto', 'restore-auto-prev', 'restore-auto-prev2'];
    // ----- Datos -----
    const exportMsg = !lastExport
      ? 'Nunca has exportado una copia en este aparato. Exporta una y guárdala donde quieras.'
      : stale
        ? `Tu última copia exportada es del ${fmtDate(M.todayStr(new Date(Number(lastExport))))}, hace ${exportDays} días. Exporta una nueva y guárdala donde quieras.`
        : `Última copia exportada el ${fmtDate(M.todayStr(new Date(Number(lastExport))))}, hace ${exportDays} ${exportDays === 1 ? 'día' : 'días'}.`;
    const datos = group('Datos', `
        ${link('export', 'download', 'blue', 'Exportar copia', '')}
        ${link('import', 'upload', 'orange', 'Importar copia', '')}
        ${link('import-csv', 'upload', 'green', 'Importar CSV del banco', 'Revisas cada movimiento antes de guardar.')}
        ${link('export-csv-movements', 'download', 'green', 'CSV movimientos', '')}
        ${link('export-csv-bote', 'download', 'green', 'CSV bote', '')}
        ${corrupt.raw ? `${action('export-corrupt', 'Exportar texto original dañado')}${action('corrupt-accept', 'Seguir con lo recuperado')}` : ''}
`,
    foot('La copia completa es el JSON; el CSV es para Excel o Numbers.', '',
      'El CSV lleva fecha, categoría, cuenta e importe. Para importar el CSV de tu banco hacen falta fecha, concepto e importe; lo que ya tienes no se repite.')
      + (backups.warning ? foot(esc(backups.warning)) : '')
      + foot('Calculando el espacio que usa Áine…', 'storage-usage'));
    const copias = backupRows.length ? group('Copias automáticas', backupRows.map((r, i) =>
      `<div class="auto-backup-row"><span class="grow"><span class="set-title">Copia automática</span>
          <span class="set-detail">${r.at ? sepCorto(new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.at))) : 'sin fecha'}</span></span>
          <button class="btn secondary" data-action="${acts[i]}">Restaurar</button></div>`).join('')) : '';

      return datos + copias;
    };
    const buildCalendario = () => {
    // ----- Calendario laboral y festivos -----
    const region = M.holidayRegion(s);
    const calendario = group('Turnos y bote', `
        ${inputRow('Jornada de referencia', 'set-work', `inputmode="decimal" value="${hours(s.workdayMinutes)}"`, 'h', '', false, '', 'clock', 'blue')}
        ${inputRow('Vacaciones', 'set-vac', `inputmode="numeric" value="${s.vacationDays}"`, 'días', '', false, '', 'plane', 'cyan')}
        ${inputRow('Contrato semanal', 'set-weekly-contract',
          `inputmode="decimal" value="${s.weeklyContractMinutes ? hours(s.weeklyContractMinutes) : ''}" placeholder="Ninguno"`, 'h/semana',
          ['Compara tus horas de la semana con tu contrato.', 'Vacío = solo jornada diaria.'])}
        ${inputRow('Hora de cambio de día', 'set-day-cutoff', `inputmode="numeric" value="${s.dayCutoffHour || 0}"`, 'h',
          ['Para turnos que acaban de madrugada.', 'Pon por ejemplo 4: antes de esa hora, «Cerrar el día» cierra ayer. 0 = medianoche, como siempre.'])}
        ${segRow('Festivos de referencia', `
          <button data-action="holiday-region" data-v="comunitat-valenciana" class="${region === 'comunitat-valenciana' ? 'active' : ''}" aria-pressed="${region === 'comunitat-valenciana'}">Comunitat Valenciana</button>
          <button data-action="holiday-region" data-v="nacionales" class="${region === 'nacionales' ? 'active' : ''}" aria-pressed="${region === 'nacionales'}">Solo nacionales</button>`,
          region === 'nacionales'
            ? ['Solo nacionales, estimados por reglas.', 'Añade los de tu comunidad o municipio como locales si te faltan.']
            : ['2026 y 2027 salen del DOGV.', 'De 2028 en adelante son estimados hasta que salga el calendario oficial.'])}`,
    foot('Tu jornada marca cuánto suma o resta cada turno en la bolsa.'));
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

      return calendario + festivos;
    };
    const buildDinero = () => {
    // ----- Dinero -----
    // Un solo grupo (v194): los enlaces a Finanzas y los ajustes de
    // dinero vivían en dos grupos «Dinero» separados por otras secciones.
    const dinero = group('Dinero', `
        ${valueLink('goto', 'euro', 'green', 'Cuentas', getState().accounts.length, 'fin-cuentas')}
        ${valueLink('goto', 'chart', 'orange', 'Presupuestos', Object.keys(s.budgets?.gasto || {}).length + Object.keys(s.budgets?.ingreso || {}).length, 'fin-categorias')}
        ${valueLink('goto', 'tag', 'purple', 'Categorías', '', 'fin-gestionar-categorias')}
        ${inputRow('Salario (opcional)', 'set-salary',
          `inputmode="decimal" placeholder="Sin fijar" value="${s.salaryCents ? (s.salaryCents / 100).toFixed(2).replace('.', ',') : ''}"`, '€/mes',
          ['Solo referencia: no entra en la previsión.', 'Cada mes cobras una cantidad distinta, así que Áine nunca cuenta una nómina media.'])}
        ${segRow('«Puedes gastar» mira hasta', `
          <button data-action="spend-horizon" data-v="month" class="${s.spendHorizon !== 'payday' ? 'active' : ''}" aria-pressed="${s.spendHorizon !== 'payday'}">Fin de mes + 7 días</button>
          <button data-action="spend-horizon" data-v="payday" class="${s.spendHorizon === 'payday' ? 'active' : ''}" aria-pressed="${s.spendHorizon === 'payday'}">Tu próximo cobro</button>`,
          ['Incluye los 7 días tras fin de mes.', 'Así el alquiler del día 1 no te pilla por sorpresa.'])}
        ${s.spendHorizon === 'payday' ? inputRow('Fecha de tu próximo cobro', 'set-next-pay', `value="${esc(s.nextPayDate || '')}"`, '',
          ['Descuenta solo lo que vence antes de ese día.', 'Si la fecha pasa, Áine la rueda al mes siguiente.'], false, 'date') : ''}
        ${switchRow('coins', 'orange', 'El bote cuenta como ingreso', 'Suma en el resumen del mes y entra en Efectivo', 'bote-income', s.boteIncome, 'El bote cuenta como ingreso')}`,
    foot('Los ajustes se guardan al salir de cada campo.', '',
      'El salario es solo una referencia: la previsión nunca cuenta una nómina media. Las cuentas se ajustan desde Hoy o Finanzas.'));

      return dinero;
    };
    const buildApariencia = () => {
    // ----- Apariencia -----
    const apariencia = group('Apariencia', `
        ${segInlineRow('Tema', [['dark', 'Oscuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([v, l]) =>
          `<button data-action="theme" data-v="${v}" class="${(prefs?.theme || s.theme) === v ? 'active' : ''}" aria-pressed="${(prefs?.theme || s.theme) === v}">${l}</button>`).join(''), 'seg-3')}
        ${segInlineRow('Calendario', [['puntos', 'Puntos'], ['relleno', 'Relleno']].map(([v, l]) =>
          `<button data-action="cal-style" data-v="${v}" class="${(prefs?.calStyle === 'relleno' ? 'relleno' : 'puntos') === v ? 'active' : ''}" aria-pressed="${(prefs?.calStyle === 'relleno' ? 'relleno' : 'puntos') === v}">${l}</button>`).join(''))}
        ${'vibrate' in navigator ? switchRow('vibrate', 'orange', 'Vibración suave', 'Confirmaciones y avisos al guardar y al tocar', 'vibration', s.vibration, 'Vibración suave') : ''}
        ${switchRow('sliders', 'blue', 'Gestos avanzados',
          'Cerrar hojas desde el cuerpo, deslizar filas y volver desde el borde. La barra y el calendario siguen igual.',
          'gestures-toggle', !(gesturesOff && gesturesOff()), 'Gestos avanzados')}`,
    foot('Oscuro es el modo principal de Áine.'));

      return apariencia;
    };
    const buildPrivacidad = () => {
    // ----- Privacidad -----
    const privacidad = group('Privacidad, en claro', `
      <div class="set-fold"><details class="privacy-fold">
        <summary>Sin cuenta, nada sale de este aparato. Con cuenta, se guarda en Supabase; el cifrado de extremo a extremo es opcional.${chev}</summary>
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
        está «Borrar mi cuenta» en «Cuenta y sincronización».</p>
      </details></div>`);

      return privacidad;
    };
    const buildDiagnostico = () => {
    // ----- Diagnóstico -----
    const mov = getState().movements.length;
    // v288: el borde se mide solo al pintar Avanzado (en reposo,
    // antes de hacer scroll hasta Diagnóstico).
    const edgeRow = getSubView && getSubView() === 'avanzado'
      ? row('pulse', 'gray', 'Borde superior', edgeDiagnostics()) : '';
    const diagnostico = group('Diagnóstico', `
        ${row('pulse', 'gray', `Versión ${VERSION}`,
          `${mov} ${mov === 1 ? 'movimiento' : 'movimientos'} · ${dias(getState().bote.length)} de bote · ${dias(getState().shifts.length)} marcados`)}
        ${edgeRow}
        ${row('pulse', 'gray', 'Fluidez', perfRowsText(readPerfLog ? readPerfLog() : []))}
        ${M.holidayTableWarning(M.todayStr()) ? row('pulse','gray','Festivos',M.holidayTableWarning(M.todayStr())) : ''}
        <div class="set-fold flush"><details class="privacy-fold adv-fold">
          <summary>Modo diagnóstico${chev}</summary>
          ${row('pulse', 'gray', 'Tombstones', `${(getState().tombstones||[]).length + (getState().entryTombstones||[]).length} registros · ${JSON.stringify(getState().tombstones||[]).length + JSON.stringify(getState().entryTombstones||[]).length} caracteres (sin purga)`)}
          ${row('pulse', 'gray', 'Sincronización ledger', ledgerObservationText ? ledgerObservationText() : 'Ledger: observación no disponible.')}
          ${hasLegacyCopy?.() ? action('delete-legacy-copy', 'Borrar copia antigua de Argent', 'danger') : ''}
        </details></div>`);
    const errores = readErrorLog ? readErrorLog() : [];
    const registro = group('Registro de errores', `
        ${errores.length ? errores.slice(-5).reverse().map(r =>
          `<div class="set-row">${lines(esc(r.message), `${esc(String(r.at).slice(0, 16).replace('T', ' '))} · ${esc(r.version || '')}`)}</div>`).join('')
          + action('export-error-log', 'Exportar registro') + action('clear-error-log', 'Borrar registro', 'danger')
          : empty('Sin errores registrados en este aparato.')}`,
    foot('Máximo 50, sin importes ni datos financieros.'));
    const historia = readHistory ? readHistory() : [];
    const acciones = group('Últimas acciones', historia.length
      ? historia.slice(0, 8).map(r => `<div class="set-row">${lines(esc(r.label),
          capFirst(fmtDate(String(r.at).slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })))}</div>`).join('')
        + action('history-clear', 'Borrar histórico', 'danger')
      : empty('Sin acciones registradas en este aparato.'));

      return diagnostico + registro + acciones;
    };
    // v293: solo se construye la subpantalla visible. Antes el índice
    // y cada push generaban las seis secciones (cuenta, datos,
    // calendario, dinero, apariencia, diagnóstico) en el tap: era
    // trabajo síncrono antes del primer frame de la animación.
    if (sub === 'dinero') return `<div class="sub-page" data-sub="dinero">${subHead('Dinero')}${buildDinero()}</div>`;
    if (sub === 'turnos') return `<div class="sub-page" data-sub="turnos">${subHead('Turnos y bote')}${buildCalendario()}</div>`;
    if (sub === 'apariencia') return `<div class="sub-page" data-sub="apariencia">${subHead('Apariencia')}${buildApariencia()}</div>`;
    if (sub === 'datos') return `<div class="sub-page" data-sub="datos">${subHead('Datos y copia')}${buildDatos()}${buildPrivacidad()}</div>`;
    if (sub === 'cuenta') return `<div class="sub-page" data-sub="cuenta">${subHead('Cuenta y sincronización')}${buildCuenta()}</div>`;
    if (sub === 'avanzado') return `<div class="sub-page" data-sub="avanzado">${subHead('Avanzado')}${buildDiagnostico()}</div>`;
    // v195 (fase 3): Ajustes es un índice estilo iOS; cada sección es
    // una subpantalla push (mismo push/pop y gesto de borde que el
    // resto) y lo técnico vive en «Avanzado», oculto por defecto.
    const indexRow = (v, ico, color, title, detail) =>
      `<button class="set-row set-link" data-action="push-view" data-v="${v}">${tile(ico, color)}${lines(title, detail)}${chev}</button>`;
    // v217 (S5): estado real arriba (sync + última copia) y Cuenta/Datos
    // justo debajo. v251 (P3-27): la fecha es SOLO la de exportación.
    // Antes se mezclaba con las copias automáticas vía Number(r.at)
    // sobre una fecha ISO (siempre 0, código muerto) y el título
    // «Última copia» hacía creer que la automática contaba como
    // exportada: no cuenta, vive en el mismo aparato.
    const copyAt = Number(lastExport) || 0;
    const copyDays = copyAt ? Math.floor((Date.now() - copyAt) / 864e5) : null;
    const copyWarn = !copyAt || copyDays > 30;
    const statusCard = `<section class="card settings-status" aria-label="Estado de sincronización y copia">
      <button class="settings-status-row" data-action="push-view" data-v="cuenta">${tile(session ? 'cloud' : 'user', session ? 'green' : 'gray')}
        <span class="grow"><span class="set-title">${session ? 'Sincronización' : 'Sin cuenta'}</span>
        <span class="set-detail" aria-live="polite" data-sync-text>${session ? esc(syncStatusText()) : 'Solo en este aparato: nada sale de aquí.'}</span></span>${chev}</button>
      <button class="settings-status-row" data-action="push-view" data-v="datos">${tile('download', copyWarn ? 'orange' : 'blue')}
        <span class="grow"><span class="set-title">Última copia exportada</span>
        <span class="set-detail${copyWarn ? ' status-warn' : ''}">${copyAt
          ? `${fmtDate(M.todayStr(new Date(copyAt)))} · hace ${copyDays} ${copyDays === 1 ? 'día' : 'días'}${copyWarn ? ' · conviene exportar una nueva' : ''}`
          : 'Nunca exportada en este aparato · conviene exportar una'}</span></span>${chev}</button>
    </section>`;
    // v263 (Adri): índice agrupado estilo iOS —cuenta, dinero/trabajo
    // y la app— con la versión al pie; mismas subpáginas push.
    const indexGroup = (title, rows) => `<section class="set-group"><h2>${title}</h2>
      <div class="card settings-card set-card">${rows}</div></section>`;
    return `<div class="ajustes-index">
    ${header('Ajustes', { search: false })}
    ${statusCard}
    ${indexGroup('Cuenta', `
      ${indexRow('cuenta', 'user', 'gray', 'Cuenta y sincronización', session ? esc(session.user.email || 'Sesión iniciada') : 'Sin cuenta')}
      ${indexRow('datos', 'download', 'purple', 'Datos y copia', 'Exportar, importar y copias')}`)}
    ${indexGroup('Tu dinero y tu trabajo', `
      ${indexRow('dinero', 'euro', 'green', 'Dinero', 'Cuentas, presupuestos y categorías')}
      ${indexRow('turnos', 'clock', 'blue', 'Turnos y bote', 'Jornada, vacaciones y festivos')}`)}
    ${indexGroup('La app', `
      ${indexRow('apariencia', 'palette', 'orange', 'Apariencia', 'Tema y calendario')}
      ${indexRow('avanzado', 'sliders', 'gray', 'Avanzado', 'Opciones técnicas de la app')}`)}
    <p class="ajustes-version">Áine ${VERSION}</p>
    </div>`;
  }
  return { renderAjustes };
}
