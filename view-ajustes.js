// Vista Ajustes, extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { esc, fmtDate, capFirst, icon } from './util.js';

/** @param <class 'object'> ctx contexto inyectado desde app.js */
export function createViewAjustes(ctx) {
  const { getState, field, header, holidayYearsLoaded, vacMode, today, dias, corrupt, safeGet,
    syncPill, syncStatusText, getCatKind, syncClient, localHolidayEntries, readHistory } = ctx;
  // ---------- Ajustes ----------
  function renderAjustes() {
    const s = getState().settings;
    const lastExport = safeGet('aine-last-export') || safeGet('argent-last-export');
    const stale = !lastExport || (Date.now() - Number(lastExport)) > 30 * 864e5;
    return `
    ${header('Ajustes', { search: false })}
    <section class="card settings-card"><h2>Apariencia</h2>
      <p class="desc">Oscuro es el modo principal de Áine; el claro queda a un toque.</p>
      <div class="segmented" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0">
        ${[['dark', 'Oscuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([v, l]) =>
          `<button data-action="theme" data-v="${v}" class="${s.theme === v ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      <div class="row plain" style="margin-top:8px"><span class="grow"><span class="title lg">Vibración suave</span>
        <span class="detail lg">Confirmaciones y avisos, donde el aparato la permita (en iPhone web no vibra)</span></span>
        <button class="switch ${s.vibration ? 'on' : ''}" data-action="vibration" role="switch" aria-label="Vibración suave" aria-checked="${!!s.vibration}"></button></div>
    </section>
    <section class="card settings-card"><h2>Calendario laboral</h2>
      <p class="desc">Tu jornada de referencia marca cuánto suma o resta cada turno en la bolsa.</p>
      ${field('Jornada de referencia', `<span class="suffix-wrap" style="display:block"><input id="set-work" inputmode="decimal" value="${(s.workdayMinutes / 60).toString().replace('.', ',')}"><span class="suffix">h/día</span></span>`)}
      ${field('Vacaciones al año', `<span class="suffix-wrap" style="display:block"><input id="set-vac" inputmode="numeric" value="${s.vacationDays}"><span class="suffix">días</span></span>`)}
      <div class="field"><label>Cómo cuentan las vacaciones</label>
        <div class="segmented" style="margin:0">
          <button data-action="vac-mode" data-v="laborables" class="${vacMode() === 'laborables' ? 'active' : ''}">Laborables</button>
          <button data-action="vac-mode" data-v="naturales" class="${vacMode() === 'naturales' ? 'active' : ''}">Naturales</button>
        </div>
        <div class="help">Laborables: fines de semana y festivos no gastan vacaciones. Se guarda al momento, como el resto de ajustes.</div></div>
    </section>
    <section class="card settings-card"><h2>Festivos locales</h2>
      <p class="desc">Los de tu municipio, además de los cargados en Áine${holidayYearsLoaded().length ? ` (${holidayYearsLoaded().join(', ')})` : ''}.</p>
      ${field('Municipio', `<input id="set-municipality" value="${esc(s.municipality || '')}" placeholder="Tu municipio">`)}
      ${localHolidayEntries().sort((a, b) => a[0].localeCompare(b[0])).map(([d, n]) =>
        `<div class="row plain"><span class="grow"><span class="title lg">${esc(n)}</span>
          <span class="detail lg">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</span></span>
          <button class="chip-del" data-action="del-local-holiday" data-date="${esc(d)}" aria-label="Quitar ${esc(n)}">${icon('trash')}</button></div>`).join('')
        || '<p class="muted small">Sin festivos locales añadidos.</p>'}
      <div class="grid2" style="margin-top:12px">
        ${field('Fecha', `<input type="date" id="lh-date" value="${today()}">`)}
        ${field('Nombre', `<input id="lh-name" placeholder="Fiestas patronales…">`)}
      </div>
      <button class="btn secondary" data-action="add-local-holiday">Añadir festivo local</button>
    </section>
    <section class="card settings-card"><h2>Dinero</h2>
      <p class="desc">El salario es solo una referencia: la previsión nunca cuenta una nómina media. Las cuentas se ajustan desde Hoy o Finanzas.</p>
      <div style="margin-top:14px">
      ${field('Salario (opcional)', `<span class="suffix-wrap" style="display:block"><input id="set-salary" inputmode="decimal" placeholder="Sin fijar" value="${s.salaryCents ? (s.salaryCents / 100).toFixed(2).replace('.', ',') : ''}"><span class="suffix">€/mes</span></span>
        <div class="help">Solo como referencia tuya. Cada mes cobras una cantidad distinta, así que no entra en la previsión.</div>`)}
      </div>
      <div class="row plain"><span class="grow"><span class="title lg">El bote cuenta como ingreso</span>
        <span class="detail lg">Suma en el resumen del mes y entra en Efectivo</span></span>
        <button class="switch ${s.boteIncome ? 'on' : ''}" data-action="bote-income" role="switch" aria-label="El bote cuenta como ingreso" aria-checked="${!!s.boteIncome}"></button></div>
      <p class="muted small">Los ajustes se guardan al momento al salir de cada campo.</p>
    </section>
    <section class="card settings-card"><h2>Categorías</h2>
      <p class="desc">Las que usas al apuntar gastos e ingresos.</p>
      <div class="segmented" style="margin-bottom:12px">
        <button data-action="cat-kind" data-v="gasto" class="${getCatKind() === 'gasto' ? 'active' : ''}">Gasto</button>
        <button data-action="cat-kind" data-v="ingreso" class="${getCatKind() === 'ingreso' ? 'active' : ''}">Ingreso</button>
      </div>
      <div class="chips">${M.normalizeCategories(getState().categories)[getCatKind()].map(c =>
        `<span class="chip"><button data-action="category-menu" data-c="${esc(c)}" data-kind="${getCatKind()}" aria-label="Renombrar o borrar ${esc(c)}" style="min-height:44px">${esc(c)}</button><button class="chip-del" data-action="del-category" data-c="${esc(c)}" aria-label="Borrar ${esc(c)} reasignando sus movimientos">${icon('trash')}</button></span>`).join('')}</div>
      <p class="muted small">Toca una categoría para renombrarla; la papelera la borra reasignando sus movimientos a otra.</p>
      <div class="btn-row" style="margin-top:14px">
        <input id="new-category" class="text-input" aria-label="Nueva categoría de ${getCatKind()}" placeholder="Nueva categoría de ${getCatKind()}">
        <button class="btn secondary" style="flex:none;width:auto;min-height:52px" data-action="add-category">Añadir</button>
      </div>
    </section>
    <section class="card settings-card"><h2>Cuenta y sincronización</h2>
      ${syncClient.session ? `
      <p class="desc">Sesión iniciada como <strong>${esc(syncClient.session.user.email || 'tu cuenta')}</strong>.
      Tus cambios se suben solos a la nube; si entras en otro aparato con la misma cuenta, se descargan allí.</p>
      <p class="desc sync-line" aria-live="polite">${syncPill()}<span>${esc(syncStatusText())}</span></p>
      <div class="backup-grid">
        <button class="btn" data-action="sync-now">Sincronizar ahora</button>
        <button class="btn secondary" data-action="sync-logout">Cerrar sesión</button>
      </div>
      <button class="btn secondary" data-action="sync-delete-cloud" style="margin-top:10px">Borrar mis datos de la nube</button>` : `
      <p class="desc">Sin cuenta, tus datos viven solo en este dispositivo. Con cuenta se guardan
      también en la nube y Áine los sincroniza sola entre aparatos. Cada persona ve solo lo suyo.</p>
      <div class="backup-grid">
        <button class="btn" data-action="sync-login">Entrar</button>
        <button class="btn secondary" data-action="sync-signup">Crear cuenta</button>
      </div>`}
    </section>
    <section class="card settings-card"><h2>Copia de seguridad</h2>
      <p class="desc">${stale
        ? 'Tu última copia es antigua o no has exportado ninguna en este aparato. Exporta una y guárdala donde quieras.'
        : `Última copia exportada el ${fmtDate(M.todayStr(new Date(Number(lastExport))))}.`}
      Antes de importar se guarda una copia automática de lo que hay. También acepta copias de Argent.</p>
      <div class="backup-grid">
        <button class="btn" data-action="export">${icon('download')}Exportar</button>
        <button class="btn" data-action="import">${icon('upload')}Importar</button>
      </div>
      <div class="backup-grid" style="margin-top:10px">
        <button class="btn" data-action="export-csv-movements">${icon('download')}CSV movimientos</button>
        <button class="btn" data-action="export-csv-bote">${icon('download')}CSV bote</button>
      </div>
      <p class="muted small">El CSV abre en Excel o Numbers con fecha, categoría, cuenta e importe. La copia completa sigue siendo el JSON.</p>
      <button class="btn secondary" data-action="restore-auto" style="margin-top:10px">Restaurar copia automática previa</button>
      ${safeGet('aine-auto-backup-prev') ? `<button class="btn secondary" data-action="restore-auto-prev" style="margin-top:10px">Restaurar la copia automática anterior a esa</button>` : ''}
      ${corrupt.raw ? `<button class="btn secondary" data-action="export-corrupt" style="margin-top:10px">Exportar texto original dañado</button>
      <button class="btn secondary" data-action="corrupt-accept" style="margin-top:10px">Seguir con lo recuperado</button>` : ''}
      <p class="desc" id="storage-usage" style="margin-top:14px">Calculando el espacio que usa Áine…</p>
    </section>
    <section class="card settings-card"><h2>Privacidad, en claro</h2>
      <p class="desc">Sin cuenta, tus datos viven solo en este dispositivo: Áine no los manda a ningún sitio.
      Con cuenta, se guardan también en tu proyecto de Supabase y solo tu sesión puede leerlos o escribirlos;
      cada persona ve solo lo suyo. No hay publicidad ni rastreadores. Exportar una copia o un CSV crea un archivo
      con tus cifras: guárdalo donde guardarías un extracto del banco y no lo compartas a la ligera.
      Puedes borrar tus datos de la nube desde «Cuenta y sincronización» cuando quieras.</p>
    </section>
    ${(() => { const rows = readHistory ? readHistory() : []; return rows.length ? `<section class="card settings-card"><h2>Últimas acciones</h2>
      <p class="desc">Solo en este dispositivo, sin importes. Para deshacer algo concreto, el aviso de cada acción trae su «Deshacer».</p>
      ${rows.slice(0, 8).map(r => `<div class="row plain"><span class="grow"><span class="title lg">${esc(r.label)}</span>
        <span class="detail lg">${capFirst(fmtDate(String(r.at).slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' }))}</span></span></div>`).join('')}
      <button class="btn secondary" data-action="history-clear" style="margin-top:10px">Borrar histórico</button>
    </section>` : ''; })()}
    <p class="footer-counts">${getState().movements.length} ${getState().movements.length === 1 ? 'movimiento' : 'movimientos'} · ${dias(getState().bote.length)} de bote · ${dias(getState().shifts.length)} marcados<br>
    ${syncClient.session ? 'Áine guarda tus datos en este dispositivo y los sincroniza con tu cuenta.' : 'Áine guarda tus datos solo en este dispositivo.'}</p>`;
  }
  return { renderAjustes };
}
