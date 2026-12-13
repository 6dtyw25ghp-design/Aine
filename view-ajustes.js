// Vista Ajustes, extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { VERSION } from './constants.js';
import { esc, fmtDate, capFirst, icon } from './util.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewAjustes(ctx) {
  const { getState, field, header, vacMode, today, dias, corrupt, safeGet,
    syncPill, syncStatusText, syncClient, localHolidayEntries, readHistory, readErrorLog, gesturesOff, autoBackupInfo, e2eState } = ctx;
  // ---------- Ajustes ----------
  function renderAjustes() {
    const s = getState().settings;
    const lastExport = safeGet('aine-last-export') || safeGet('argent-last-export');
    const stale = !lastExport || (Date.now() - Number(lastExport)) > 30 * 864e5;
    const exportDays = lastExport ? Math.floor((Date.now() - Number(lastExport)) / 864e5) : null;
    return `
    ${header('Ajustes', { search: false })}
    <div class="grp">
    <h2>Cuenta y sincronización</h2>
    <section class="card settings-card">
      ${syncClient.session ? `
      <p class="desc">Sesión iniciada como <strong>${esc(syncClient.session.user.email || 'tu cuenta')}</strong>.
      Tus cambios se suben solos a Supabase; si entras en otro aparato con la misma cuenta, se descargan allí.
      Las demás cuentas no pueden verlos.</p>
      <p class="desc sync-line" aria-live="polite">${syncPill()}<span>${esc(syncStatusText())}</span></p>
      <p class="desc enc-line">${e2eState && e2eState() !== 'off'
        ? '<strong>Cifrado de extremo a extremo activado:</strong> lo de la nube va cifrado con tu frase y quien administra el proyecto no puede leerlo.'
        : '<strong>Sin cifrado de extremo a extremo:</strong> quien administra el proyecto puede leer tus datos; puedes activarlo abajo con una frase tuya.'}</p>
      <div class="backup-grid">
        <button class="btn" data-action="sync-now">Sincronizar ahora</button>
        <button class="btn secondary" data-action="sync-logout">Cerrar sesión</button>
      </div>
      <button class="btn secondary mt-10" data-action="sync-e2e">${e2eState && e2eState() === 'locked' ? 'Desbloquear el cifrado' : e2eState && e2eState() === 'on' ? 'Cifrado activado' : 'Activar cifrado de extremo a extremo'}</button>
      <details class="privacy-fold adv-fold">
        <summary>Opciones avanzadas<span class="chev" aria-hidden="true">›</span></summary>
        <p class="desc">Puedes exportar una copia abajo antes de borrar nada. Borrar tus datos de la nube no elimina tu cuenta de acceso; para eso está el segundo botón.</p>
        <button class="btn danger" data-action="sync-delete-cloud">Borrar mis datos de la nube</button>
        <button class="btn danger mt-10" data-action="sync-delete-account">Borrar mi cuenta</button>
      </details>` : `
      <p class="desc">Sin cuenta, tus datos no salen de este aparato. Con cuenta se guardan
      también en Supabase y Áine los sincroniza sola entre aparatos. Por defecto
      sin cifrado de extremo a extremo: quien administra el proyecto puede
      leerlos; puedes activarlo con una frase tuya tras entrar.</p>
      <div class="backup-grid">
        <button class="btn" data-action="sync-login">Entrar</button>
        <button class="btn secondary" data-action="sync-signup">Crear cuenta</button>
      </div>`}
    </section>
    </div>
    <div class="grp">
    <h2>Datos</h2>
    <section class="card settings-card">
      <p class="desc">${!lastExport
        ? 'Nunca has exportado una copia en este aparato. Exporta una y guárdala donde quieras.'
        : stale
          ? `Tu última copia es del ${fmtDate(M.todayStr(new Date(Number(lastExport))))}, hace ${exportDays} días. Exporta una nueva y guárdala donde quieras.`
          : `Última copia exportada el ${fmtDate(M.todayStr(new Date(Number(lastExport))))}, hace ${exportDays} ${exportDays === 1 ? 'día' : 'días'}.`}
      Antes de importar se guarda una copia automática de lo que hay.</p>
      <div class="backup-grid">
        <button class="btn" data-action="export">${icon('download')}Exportar</button>
        <button class="btn" data-action="import">${icon('upload')}Importar</button>
      </div>
      <div class="backup-grid mt-10">
        <button class="btn" data-action="export-csv-movements">${icon('download')}CSV movimientos</button>
        <button class="btn" data-action="export-csv-bote">${icon('download')}CSV bote</button>
      </div>
      <p class="muted small">El CSV abre en Excel o Numbers con fecha, categoría, cuenta e importe. La copia completa sigue siendo el JSON.</p>
      ${(() => { const info = autoBackupInfo ? autoBackupInfo() : { rows: [], warning: '' };
        const rows = info.rows || [];
        const acts = ['restore-auto', 'restore-auto-prev', 'restore-auto-prev2'];
        return rows.length ? `<h3 class="mt-14">Copias automáticas</h3>${rows.map((r, i) =>
          `<div class="auto-backup-row"><span class="grow"><span class="title lg">Copia automática</span>
          <span class="detail lg">${r.at ? new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.at)) : 'sin fecha'}</span></span>
          <button class="btn secondary" data-action="${acts[i]}">Restaurar</button></div>`).join('')}` : '';
      })()}
      ${(() => { const info = autoBackupInfo ? autoBackupInfo() : {}; return info.warning ? `<p class="muted small">${esc(info.warning)}</p>` : ''; })()}
      ${corrupt.raw ? `<button class="btn secondary mt-10" data-action="export-corrupt">Exportar texto original dañado</button>
      <button class="btn secondary mt-10" data-action="corrupt-accept">Seguir con lo recuperado</button>` : ''}
      <p class="desc mt-14" id="storage-usage">Calculando el espacio que usa Áine…</p>
    </section>
    </div>
    <div class="grp">
    <h2>Calendario laboral</h2>
    <section class="card settings-card">
      <p class="desc">Tu jornada de referencia marca cuánto suma o resta cada turno en la bolsa.</p>
      ${field('Jornada de referencia', `<span class="suffix-wrap block"><input id="set-work" inputmode="decimal" value="${(s.workdayMinutes / 60).toString().replace('.', ',')}"><span class="suffix">h/día</span></span>`)}
      ${field('Vacaciones al año', `<span class="suffix-wrap block"><input id="set-vac" inputmode="numeric" value="${s.vacationDays}"><span class="suffix">días</span></span>`)}
      ${field('Contrato semanal (opcional)', `<span class="suffix-wrap block"><input id="set-weekly-contract" inputmode="decimal" value="${s.weeklyContractMinutes ? (s.weeklyContractMinutes / 60).toString().replace('.', ',') : ''}" placeholder="Sin contrato semanal"><span class="suffix">h/semana</span></span>`)}
      <div class="help">Si lo pones, Calendario compara tus horas de la semana con tu contrato. Vacío = solo jornada diaria.</div>
      ${field('Hora de cambio de día', `<span class="suffix-wrap block"><input id="set-day-cutoff" inputmode="numeric" value="${s.dayCutoffHour || 0}"><span class="suffix">h</span></span>`)}
      <div class="help">Si tu turno acaba pasada la medianoche, pon por ejemplo 4: antes de esa hora, «Cerrar el día» cierra ayer. 0 = medianoche, como siempre.</div>
      <div class="field"><label>Cómo cuentan las vacaciones</label>
        <div class="segmented m-0">
          <button data-action="vac-mode" data-v="laborables" class="${vacMode() === 'laborables' ? 'active' : ''}">Laborables</button>
          <button data-action="vac-mode" data-v="naturales" class="${vacMode() === 'naturales' ? 'active' : ''}">Naturales</button>
        </div>
        <div class="help">Laborables: fines de semana y festivos no gastan vacaciones. Se guarda al momento, como el resto de ajustes.</div></div>
    <div class="field"><label>Festivos de referencia</label>
        <div class="segmented m-0">
          <button data-action="holiday-region" data-v="comunitat-valenciana" class="${M.holidayRegion(s) === 'comunitat-valenciana' ? 'active' : ''}">Comunitat Valenciana</button>
          <button data-action="holiday-region" data-v="nacionales" class="${M.holidayRegion(s) === 'nacionales' ? 'active' : ''}">Solo nacionales</button>
        </div>
        <div class="help">${M.holidayRegion(s) === 'nacionales'
          ? 'Solo los nacionales, calculados por reglas y marcados como estimados; añade los de tu comunidad o municipio como locales si te faltan.'
          : 'Comunitat Valenciana: 2026 y 2027 salen del DOGV; de 2028 en adelante son estimados hasta que salga el calendario oficial.'}</div></div>
    <h3 class="mt-14">Festivos locales</h3>
      <p class="desc">Los de tu municipio, además de los de referencia.</p>
      ${field('Municipio', `<input id="set-municipality" value="${esc(s.municipality || '')}" placeholder="Tu municipio">`)}
      ${localHolidayEntries().sort((a, b) => a[0].localeCompare(b[0])).map(([d, n]) =>
        `<div class="row plain"><span class="grow"><span class="title lg">${esc(n)}</span>
          <span class="detail lg">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</span></span>
          <button class="chip-del" data-action="del-local-holiday" data-date="${esc(d)}" aria-label="Quitar ${esc(n)}">${icon('trash')}</button></div>`).join('')
        || '<p class="muted small">Sin festivos locales añadidos.</p>'}
      <div class="holiday-form">
        ${field('Fecha', `<input type="date" id="lh-date" value="${today()}">`)}
        ${field('Nombre', `<input id="lh-name" placeholder="Fiestas patronales…">`)}
      </div>
      <button class="btn secondary" data-action="add-local-holiday">Añadir festivo local</button>
    
    </section>
    </div>
    <div class="grp">
    <h2>Dinero</h2>
    <section class="card settings-card">
      <p class="desc">El salario es solo una referencia: la previsión nunca cuenta una nómina media. Las cuentas se ajustan desde Hoy o Finanzas.</p>
      <div class="mt-14">
      ${field('Salario (opcional)', `<span class="suffix-wrap block"><input id="set-salary" inputmode="decimal" placeholder="Sin fijar" value="${s.salaryCents ? (s.salaryCents / 100).toFixed(2).replace('.', ',') : ''}"><span class="suffix">€/mes</span></span>
        <div class="help">Solo como referencia tuya. Cada mes cobras una cantidad distinta, así que no entra en la previsión.</div>`)}
      </div>
      <div class="field"><label>«Puedes gastar» mira hasta</label>
        <div class="segmented m-0">
          <button data-action="spend-horizon" data-v="month" class="${s.spendHorizon !== 'payday' ? 'active' : ''}">Fin de mes + 7 días</button>
          <button data-action="spend-horizon" data-v="payday" class="${s.spendHorizon === 'payday' ? 'active' : ''}">Tu próximo cobro</button>
        </div>
        <div class="help">Por defecto descuenta también los pagos de los 7 días siguientes a fin de mes, para que el alquiler del día 1 no te pille por sorpresa.</div></div>
      ${s.spendHorizon === 'payday' ? field('Fecha de tu próximo cobro',
        `<input type="date" id="set-next-pay" value="${esc(s.nextPayDate || '')}">
        <div class="help">«Puedes gastar» descuenta solo lo que vence antes de ese día. Si la fecha pasa, Áine la rueda al mes siguiente.</div>`) : ''}
      <div class="row plain"><span class="grow"><span class="title lg">El bote cuenta como ingreso</span>
        <span class="detail lg">Suma en el resumen del mes y entra en Efectivo</span></span>
        <button class="switch ${s.boteIncome ? 'on' : ''}" data-action="bote-income" role="switch" aria-label="El bote cuenta como ingreso" aria-checked="${!!s.boteIncome}"></button></div>
      <p class="muted small">Los ajustes se guardan al momento al salir de cada campo.</p>
    </section>
    </div>
    <div class="grp">
    <h2>Apariencia</h2>
    <section class="card settings-card">
      <p class="desc">Oscuro es el modo principal de Áine; el claro queda a un toque.</p>
      <div class="segmented seg-3">
        ${[['dark', 'Oscuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([v, l]) =>
          `<button data-action="theme" data-v="${v}" class="${s.theme === v ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      ${'vibrate' in navigator ? `<div class="row plain mt-8"><span class="grow"><span class="title lg">Vibración suave</span>
        <span class="detail lg">Confirmaciones y avisos al guardar y al tocar</span></span>
        <button class="switch ${s.vibration ? 'on' : ''}" data-action="vibration" role="switch" aria-label="Vibración suave" aria-checked="${!!s.vibration}"></button></div>` : ''}
    </section>
    </div>
    <div class="grp">
    <h2>Privacidad, en claro</h2>
    <section class="card settings-card">
      <details class="privacy-fold">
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
      </details>
    </section>
    </div>
    <div class="grp">
    <h2>Diagnóstico</h2>
    <section class="card settings-card">
      <p class="desc">Versión ${VERSION} · ${getState().movements.length} ${getState().movements.length === 1 ? 'movimiento' : 'movimientos'} · ${dias(getState().bote.length)} de bote · ${dias(getState().shifts.length)} marcados.</p>
      <button class="btn secondary mt-10" data-action="check-update">Comprobar actualización</button>
      <div class="row plain"><span class="grow"><span class="title lg">Gestos avanzados</span>
        <span class="detail lg">Cerrar hojas desde el cuerpo y deslizar filas. Si en tu iPhone fallan, apágalos y quedan el asa, la cabecera y el botón ⋯.</span></span>
        <button class="switch ${gesturesOff && gesturesOff() ? '' : 'on'}" data-action="gestures-toggle" role="switch" aria-label="Gestos avanzados" aria-checked="${!(gesturesOff && gesturesOff())}"></button></div>
      <h3 class="mt-14">Registro de errores</h3>
      ${(() => { const rows = readErrorLog ? readErrorLog() : []; return rows.length ? `
      ${rows.slice(-5).reverse().map(r => `<div class="row plain"><span class="grow"><span class="title lg">${esc(r.message)}</span>
        <span class="detail lg">${esc(String(r.at).slice(0, 16).replace('T', ' '))} · ${esc(r.version || '')}</span></span></div>`).join('')}
      <div class="backup-grid mt-10"><button class="btn secondary" data-action="export-error-log">Exportar registro</button>
      <button class="btn secondary" data-action="clear-error-log">Borrar registro</button></div>`
        : '<p class="muted small">Sin errores registrados en este aparato. El registro guarda como máximo 50, sin importes ni datos financieros.</p>'; })()}
      ${(() => { const rows = readHistory ? readHistory() : []; return rows.length ? `
      <h3>Últimas acciones</h3>
      ${rows.slice(0, 8).map(r => `<div class="row plain"><span class="grow"><span class="title lg">${esc(r.label)}</span>
        <span class="detail lg">${capFirst(fmtDate(String(r.at).slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' }))}</span></span></div>`).join('')}
      <button class="btn secondary mt-10" data-action="history-clear">Borrar histórico</button>` : '<p class="muted small">Sin acciones registradas en este aparato.</p>'; })()}
    </section>
    </div>
    <p class="footer-counts">${syncClient.session ? 'Áine guarda tus datos en este dispositivo y los sincroniza con tu cuenta.' : 'Áine guarda tus datos solo en este dispositivo.'}</p>`;
  }
  return { renderAjustes };
}
