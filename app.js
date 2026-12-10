import * as M from './model.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STORE_KEY = 'aine-data-v1';
const PREF_KEY = 'aine-prefs-v1';
const LEGACY_STORE_KEY = 'argent-data-v1';
const LEGACY_PREF_KEY = 'argent-prefs-v1';

let state;
try { state = JSON.parse(localStorage.getItem(STORE_KEY) || localStorage.getItem(LEGACY_STORE_KEY)) || M.emptyState(); }
catch { state = M.emptyState(); }
if (!state.accounts) state = M.emptyState();
let prefs = {};
try { prefs = JSON.parse(localStorage.getItem(PREF_KEY) || localStorage.getItem(LEGACY_PREF_KEY)) || {}; } catch { prefs = {}; }
let tab = prefs.tab || 'hoy';
let calView = prefs.calView || 'mes';
let calMonth = M.todayStr().slice(0, 7);
let finMonth = M.todayStr().slice(0, 7);
let chartSel = null;
let undoStack = [];

const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));
const savePrefs = () => localStorage.setItem(PREF_KEY, JSON.stringify({ tab, calView, calcOpen: prefs.calcOpen }));
const vibrate = () => { if (state.settings.vibration && navigator.vibrate) navigator.vibrate(10); };
const today = () => M.todayStr();
const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat('es-ES', opts).format(new Date(s + 'T12:00:00'));
const monthName = period => new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })
  .format(new Date(period + '-15T12:00:00'));
const capFirst = text => { const t = String(text ?? ''); return t ? t[0].toLocaleUpperCase('es-ES') + t.slice(1) : t; };
const fmtSignedEUR = (cents, sign) => cents ? `${sign}${M.fmtEUR(Math.abs(cents))}` : M.fmtEUR(0);
const ICON_PATHS = {
  home: '<path d="M4 11.2 12 4l8 7.2"/><path d="M6.4 9.4V20h11.2V9.4"/><path d="M9.6 20v-5.2h4.8V20"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10h16"/><path d="M8 3.5v4M16 3.5v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17"/><path d="M16.6 15h.01"/>',
  sliders: '<path d="M5 7h9M18 7h1M5 12h3M12 12h7M5 17h11M20 17h-1"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.4 4.4"/>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  euro: '<path d="M17.5 6.2A7 7 0 1 0 17.5 17.8"/><path d="M4 10h8M4 14h7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  moon: '<path d="M19.5 15.5A8 8 0 1 1 8.5 4.5a6.6 6.6 0 0 0 11 11Z"/>',
};
const icon = name => `<svg class="svg-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;

function applyTheme() {
  const pref = state.settings.theme || 'dark';
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0b0b0d' : '#f2f2f7';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

function toast(msg, undo) {
  const root = $('#toast-root');
  root.innerHTML = `<div class="toast"><span style="flex:1">${esc(msg)}</span>${undo ? '<button id="toast-undo">Deshacer</button>' : ''}</div>`;
  if (undo) $('#toast-undo').onclick = () => { undo(); root.innerHTML = ''; render(); };
  setTimeout(() => { if (root.firstChild) root.innerHTML = ''; }, 5200);
}
function snapshot() { return JSON.stringify(state); }
function withUndo(msg, fn) {
  const before = snapshot();
  fn(); save(); vibrate(); render();
  toast(msg, () => { state = JSON.parse(before); save(); });
}

// ---------- Hojas ----------
let sheetCleanup = null;
function openSheet(html, onMount) {
  closeSheet();
  const root = $('#sheet-root');
  root.innerHTML = `<div class="scrim"></div><section class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</section>`;
  $('.scrim', root).onclick = closeSheet;
  const prevFocus = document.activeElement;
  const first = $('.sheet input, .sheet select, .sheet button', root);
  setTimeout(() => first?.focus({ preventScroll: true }), 60);
  history.pushState({ aineSheet: true }, '');
  const onPop = () => closeSheet(true);
  addEventListener('popstate', onPop);
  sheetCleanup = () => { removeEventListener('popstate', onPop); prevFocus?.focus?.({ preventScroll: true }); };
  onMount?.($('.sheet', root));
}
function closeSheet(fromPop = false) {
  const root = $('#sheet-root');
  if (!root.innerHTML) return;
  root.innerHTML = '';
  sheetCleanup?.(); sheetCleanup = null;
  if (!fromPop && history.state?.aineSheet) history.back();
}
const field = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
const accountOptions = sel => state.accounts.map(a =>
  `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const categoryOptions = sel => state.categories.map(c =>
  `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');

// ---------- Barra de pestañas ----------
const TABS = [
  { id: 'hoy', label: 'Hoy', ico: 'home' },
  { id: 'calendario', label: 'Calendario', ico: 'calendar' },
  { id: 'anadir', label: 'Añadir', ico: 'plus' },
  { id: 'finanzas', label: 'Finanzas', ico: 'wallet' },
  { id: 'ajustes', label: 'Ajustes', ico: 'sliders' },
];
function renderTabbar() {
  const bar = $('#tabbar');
  const activeIdx = Math.max(0, TABS.findIndex(t => t.id === tab));
  bar.innerHTML = `<div class="pill-bg" aria-hidden="true"></div><div class="tabs">${TABS.map((t, i) =>
    `<button type="button" class="tab ${t.id === 'anadir' ? 'add' : ''} ${i === activeIdx ? 'active' : ''}" data-tab="${t.id}" data-index="${i}" aria-label="${t.label}"${i === activeIdx ? ' aria-current="page"' : ''}>
       <span class="ico">${icon(t.ico)}</span><span>${t.label}</span></button>`).join('')}</div>`;
  const pill = $('.pill-bg', bar);
  const place = idx => {
    const w = bar.clientWidth / TABS.length;
    pill.style.width = `${Math.max(0, w - 12)}px`;
    pill.style.transform = `translateX(${idx * w + 6}px)`;
  };
  requestAnimationFrame(() => place(activeIdx));

  let dragging = false, moved = false, startX = 0, curIdx = activeIdx;
  let downTab = null, downIdx = activeIdx, pointerId = null, suppressClickUntil = 0;
  const indexAt = clientX => {
    const rect = bar.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - rect.left, 0), Math.max(0, rect.width - 1));
    return Math.min(TABS.length - 1, Math.max(0, Math.floor(x / (rect.width / TABS.length))));
  };
  const selectTab = target => {
    if (!target) { place(activeIdx); return; }
    if (target === 'anadir') { place(activeIdx); setTimeout(openAddMenu, 30); return; }
    if (target === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); place(activeIdx); return; }
    tab = target; savePrefs(); render();
    window.scrollTo(0, 0);
  };

  bar.onpointerdown = e => {
    if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const btn = e.target.closest?.('[data-tab]');
    downIdx = btn ? Number(btn.dataset.index) : indexAt(e.clientX);
    downTab = TABS[downIdx]?.id || null;
    curIdx = downIdx;
    dragging = true; moved = false; startX = e.clientX; pointerId = e.pointerId;
    try { bar.setPointerCapture?.(e.pointerId); } catch { /* el toque sigue funcionando sin captura */ }
  };
  bar.onpointermove = e => {
    if (!dragging || e.pointerId !== pointerId) return;
    if (Math.abs(e.clientX - startX) > 6) { moved = true; bar.classList.add('dragging'); }
    if (!moved) return;
    e.preventDefault();
    const rect = bar.getBoundingClientRect();
    const w = rect.width / TABS.length;
    const x = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
    pill.style.width = `${Math.max(0, w - 12)}px`;
    pill.style.transform = `translateX(${Math.min(Math.max(x - w / 2, 6), rect.width - w + 6)}px)`;
    curIdx = indexAt(e.clientX);
    bar.querySelectorAll('.tab').forEach((el, i) => el.classList.toggle('active', i === curIdx));
  };
  const finish = e => {
    if (!dragging || e.pointerId !== pointerId) return;
    const target = moved ? TABS[curIdx]?.id : (downTab || TABS[indexAt(e.clientX)]?.id);
    dragging = false; pointerId = null; bar.classList.remove('dragging');
    suppressClickUntil = Date.now() + 450;
    selectTab(target);
  };
  bar.onpointerup = finish;
  bar.onpointercancel = e => {
    if (e.pointerId !== pointerId) return;
    dragging = false; pointerId = null; bar.classList.remove('dragging');
    bar.querySelectorAll('.tab').forEach((el, i) => el.classList.toggle('active', i === activeIdx));
    place(activeIdx);
  };
  // Respaldo para teclado, lectores de pantalla y navegadores sin Pointer Events.
  bar.onclick = e => {
    if (Date.now() < suppressClickUntil) return;
    const btn = e.target.closest?.('[data-tab]');
    if (btn) selectTab(btn.dataset.tab);
  };
  bar.ontouchmove = e => e.preventDefault();
  bar.oncontextmenu = e => e.preventDefault();
}

// ---------- Gestos: pulsación larga y filas deslizables ----------
function bindLongPress(el, fn) {
  let timer = null, sx = 0, sy = 0, fired = false;
  el.addEventListener('pointerdown', e => {
    sx = e.clientX; sy = e.clientY; fired = false;
    timer = setTimeout(() => { fired = true; vibrate(); fn(); }, 480);
  });
  el.addEventListener('pointermove', e => {
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clearTimeout(timer);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
    el.addEventListener(ev, () => clearTimeout(timer)));
  el.addEventListener('click', e => { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function swipeRow(inner, actions) {
  return `<div class="swipe"><div class="actions">${actions}</div><div class="content">${inner}</div></div>`;
}
function bindSwipes(root) {
  root.querySelectorAll('.swipe').forEach(wrap => {
    const content = $('.content', wrap);
    const width = wrap.querySelectorAll('.actions button').length * 84;
    let sx = 0, sy = 0, dx = 0, active = false, horizontal = false;
    content.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; dx = 0; active = true; horizontal = false; });
    content.addEventListener('pointermove', e => {
      if (!active) return;
      const mx = e.clientX - sx, my = e.clientY - sy;
      if (!horizontal && Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my)) { horizontal = true; wrap.classList.add('dragging'); }
      if (horizontal) {
        e.preventDefault();
        dx = Math.min(0, Math.max(-width, mx));
        content.style.transform = `translateX(${dx}px)`;
      }
    });
    const end = () => {
      if (!active) return;
      active = false; wrap.classList.remove('dragging');
      content.style.transform = `translateX(${dx < -width / 2 ? -width : 0}px)`;
      if (horizontal && dx !== 0) {
        const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); };
        content.addEventListener('click', swallow, { capture: true, once: true });
      }
    };
    content.addEventListener('pointerup', end);
    content.addEventListener('pointercancel', end);
  });
}
document.addEventListener('contextmenu', e => {
  if (!e.target.closest('input,textarea')) e.preventDefault();
});

// ---------- Hoy ----------
function pendingItems() {
  const items = [];
  const t = today();
  for (const sh of state.shifts) {
    if (sh.type === 'trabajado' && sh.date < t && !state.bote.some(b => b.date === sh.date)) {
      items.push({ kind: 'bote-falta', date: sh.date, text: `Te falta el bote del ${fmtDate(sh.date)}`, action: () => openBoteSheet(sh.date) });
    }
    if (sh.type === 'previsto' && sh.date < t) {
      items.push({ kind: 'previsto', date: sh.date, text: `Turno previsto sin confirmar: ${fmtDate(sh.date)}`, action: () => openDaySheet(sh.date) });
    }
  }
  for (const b of state.bote) {
    if (b.status === 'pendiente') items.push({ kind: 'bote-pendiente', date: b.date, text: `Bote pendiente de cobrar: ${fmtDate(b.date)}`, action: () => openBoteSheet(b.date) });
  }
  for (const p of M.pendingPayments(state)) {
    if (p.status === 'vencido') items.push({ kind: 'vencido', date: p.date, text: `${p.name} vencido: ${M.fmtEUR(p.amountCents)}`, action: () => { tab = 'finanzas'; render(); } });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}
function dayType(date) {
  const sh = state.shifts.find(s => s.date === date);
  if (sh) return sh.type;
  if (M.HOLIDAYS_2027[date]) return 'festivo';
  return null;
}
const TYPE_LABEL = { trabajado: 'Trabajado', libre: 'Libre', vacaciones: 'Vacaciones', baja: 'Baja', festivo: 'Festivo', previsto: 'Previsto' };

function renderHoy() {
  const t = today();
  const f = M.forecast(state);
  const ms = M.monthSummary(state, t.slice(0, 7));
  const cmp = M.sameSpanComparison(state);
  const pend = pendingItems();
  const nextPay = M.pendingPayments(state).find(p => p.date >= t) || M.pendingPayments(state)[0];
  const nextShift = state.shifts.filter(s => s.date >= t && (s.type === 'previsto' || s.type === 'trabajado'))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const monday = M.addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => M.addDays(monday, i));
  const year = M.yearStats(state, Number(t.slice(0, 4)));
  const todayShift = state.shifts.find(s => s.date === t);
  const isFree = todayShift && todayShift.type !== 'trabajado' && todayShift.type !== 'previsto';

  if (!state.onboarded) {
    return `
    <header class="top"><div><h1>Áine</h1><div class="sub">${capFirst(fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' }))}</div></div>
      <button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button></header>
    ${onboardingCard()}`;
  }
  return `
  <header class="top"><div><h1>Tu dinero</h1><div class="sub">${capFirst(fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' }))}</div></div>
    <button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button></header>
  <section class="card">
    <h3>Tienes en total</h3>
    <div class="big">${M.fmtEUR(f.total)}</div>
    <div class="accounts">
      ${state.accounts.map(a => `<button class="account" data-action="adjust" data-id="${esc(a.id)}">
        <div class="name">${esc(a.name)}${a.confirmed ? '' : ' · sin fijar'}</div>
        <div class="bal">${M.fmtEUR(M.accountBalance(state, a))}</div><span class="chev" aria-hidden="true">›</span></button>`).join('')}
    </div>
    <div style="margin-top:16px">
      <div class="muted small">Puedes gastar hasta fin de mes</div>
      <div style="font-size:28px;font-weight:750">${M.fmtEUR(f.puedesGastar)}</div>
      <div class="muted small">${M.fmtEUR(f.perDay)} al día · cierre previsto ${M.fmtEUR(f.cierre)}</div>
      <details class="calc" ${prefs.calcOpen ? 'open' : ''} id="calc-details">
        <summary>Cómo se calcula</summary>
        <p class="muted small">Tu total (${M.fmtEUR(f.total)}) menos los pagos pendientes de este mes
        (${M.fmtEUR(f.pendingCents)}, incluidos los vencidos y los de hoy). El cierre suma el bote
        estimado de tus turnos previstos (${M.fmtEUR(f.projectedBote)}). No cuenta ninguna nómina futura:
        cada mes cobras diferente.</p>
      </details>
    </div>
    ${isFree ? '' : `<button class="btn" style="margin-top:8px" data-action="bote-hoy">+ Bote de hoy</button>`}
  </section>
  ${pend.length ? `<section class="card"><h2>Pendientes</h2>${pend.map((p, i) =>
    `<button class="row" data-action="pending" data-i="${i}"><span class="pill warn">!</span>
     <span class="grow title">${esc(p.text)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</section>` : ''}
  <section class="card"><h2>Tu semana</h2>
    <div class="week-strip">${week.map(d => dayCell(d, true)).join('')}</div>
    <div class="row" style="border:0"><span class="grow muted">Bolsa de horas</span>
      <span class="amount">${M.fmtHours(M.hoursBankMinutes(state))}</span></div>
  </section>
  <section class="card"><h2>Lo próximo</h2>
    <button class="row" data-action="goto" data-tab="finanzas"><span class="grow">
      <span class="title">Próximo pago</span><br><span class="detail">${nextPay ? `${esc(nextPay.name)} · ${fmtDate(nextPay.date)}` : 'Sin pagos pendientes'}</span></span>
      <span class="amount">${nextPay ? '−' + M.fmtEUR(nextPay.amountCents) : ''}</span><span class="chev" aria-hidden="true">›</span></button>
    <button class="row" data-action="goto" data-tab="calendario"><span class="grow">
      <span class="title">Próximo turno</span><br><span class="detail">${nextShift ? `${fmtDate(nextShift.date)}${nextShift.start ? ` · ${nextShift.start}–${nextShift.end}` : ''}${nextShift.type === 'previsto' ? ' · previsto' : ''}` : 'Sin turnos apuntados'}</span></span>
      <span class="chev" aria-hidden="true">›</span></button>
  </section>
  <section class="card"><h2>El mes · ${capFirst(monthName(t.slice(0, 7)))}</h2>
    <div class="grid2">
      <div class="stat"><div class="label">Entra</div><div class="value">${fmtSignedEUR(ms.entra, '+')}</div></div>
      <div class="stat"><div class="label">Sale</div><div class="value">${fmtSignedEUR(ms.sale, '−')}</div></div>
      <div class="stat"><div class="label">Queda</div><div class="value">${M.fmtEUR(ms.queda)}</div></div>
      <div class="stat"><div class="label">Bote del mes</div><div class="value">${M.fmtEUR(ms.bote.totalCents)}</div>
        <div class="muted small">${ms.bote.days} días${cmp.pct !== null ? ` · ${cmp.pct >= 0 ? '+' : ''}${cmp.pct} % vs mes anterior a día ${cmp.day}` : ''}</div></div>
    </div>
    <p class="muted small" style="margin:12px 0 0">Bote de ${t.slice(0, 4)}: <strong style="color:var(--text)">${M.fmtEUR(year.totalCents)}</strong> en ${year.days} días.</p>
  </section>`;
}
function onboardingCard() {
  return `<section class="card welcome">
    <div class="welcome-mark" aria-hidden="true">${icon('moon')}</div>
    <p class="welcome-kicker">Finanzas y calendario laboral</p>
    <h2>Bienvenido a Áine</h2>
    <p class="muted">Tu dinero, tu bote, tus turnos y tu bolsa de horas, guardados solo en este dispositivo.
    Empieza fijando tu dinero real o importa tu copia si vienes de Argent en Muse.</p>
    <div class="btn-row"><button class="btn" data-action="setup">Fijar mi dinero</button>
    <button class="btn secondary" data-action="import">Importar copia</button></div>
    <p class="muted small welcome-note">Sin cuentas y sin servidor: cada persona usa Áine con sus propios datos.</p>
  </section>`;
}
function openSetup() {
  const bank = M.bankAccount(state), cash = M.cashAccount(state);
  openSheet(`<h2>Puesta en marcha</h2>
    ${field('En el banco tienes (€)', `<input id="su-bank" inputmode="decimal" placeholder="1.115,15">`)}
    ${field('En efectivo tienes (€)', `<input id="su-cash" inputmode="decimal" placeholder="0,00">`)}
    ${field('Tu jornada de referencia (horas)', `<input id="su-work" inputmode="decimal" value="${(state.settings.workdayMinutes / 60)}">`)}
    ${field('Días de vacaciones al año', `<input id="su-vac" inputmode="numeric" value="${state.settings.vacationDays}">`)}
    <button class="btn" id="su-save">Guardar y empezar</button>`, sheet => {
    $('#su-save', sheet).onclick = () => {
      const b = M.parseEUR($('#su-bank', sheet).value), c = M.parseEUR($('#su-cash', sheet).value);
      if (b === null && c === null) { toast('Fija al menos tu banco o tu efectivo.'); return; }
      if (b !== null) M.adjustAccount(state, bank.id, b);
      if (c !== null) M.adjustAccount(state, cash.id, c);
      const w = parseFloat(String($('#su-work', sheet).value).replace(',', '.'));
      if (w > 0) state.settings.workdayMinutes = Math.round(w * 60);
      const v = parseInt($('#su-vac', sheet).value, 10);
      if (v >= 0) state.settings.vacationDays = v;
      state.onboarded = true; save(); closeSheet(); render();
      toast('Áine está lista.');
    };
  });
}
function dayCell(date, strip = false) {
  const type = dayType(date);
  const sh = state.shifts.find(s => s.date === date);
  const bote = state.bote.find(b => b.date === date);
  const isToday = date === today();
  const out = !strip && M.monthKey(date) !== calMonth;
  const meta = [];
  if (sh?.start) meta.push(`${Math.round(M.shiftMinutes(sh) / 60 * 10) / 10} h`.replace('.', ','));
  if (bote && bote.status !== 'pendiente') meta.push(M.fmtEURCell(bote.amountCents));
  else if (bote) meta.push('pend.');
  else if (type === 'libre') meta.push('Libre');
  else if (type === 'vacaciones') meta.push('Vacac.');
  else if (type === 'previsto') meta.push('Prev.');
  const weekdayLetter = ['D', 'L', 'M', 'X', 'J', 'V', 'S'][new Date(date + 'T12:00:00').getDay()];
  return `<button class="day ${type || ''} ${isToday ? 'today' : ''} ${out ? 'out' : ''}" data-action="day" data-date="${date}"
    aria-label="${fmtDate(date)}${type ? ', ' + TYPE_LABEL[type] : ''}${isToday ? ', hoy' : ''}">
    ${strip ? `<span class="weekday-letter" aria-hidden="true">${weekdayLetter}</span>` : ''}
    <span class="num">${Number(date.slice(8, 10))}</span>
    ${meta.map(m => `<span class="meta">${esc(m)}</span>`).join('')}</button>`;
}

// ---------- Calendario ----------
function renderCalendario() {
  const [y, m] = calMonth.split('-').map(Number);
  const first = `${calMonth}-01`;
  const startOffset = (new Date(first + 'T12:00:00').getDay() + 6) % 7;
  const gridStart = M.addDays(first, -startOffset);
  const cells = Array.from({ length: 42 }, (_, i) => M.addDays(gridStart, i));
  const isCurrent = calMonth === today().slice(0, 7);
  const bank = M.hoursBankMinutes(state);
  const vacYear = state.shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y + 1))) && !state.shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y))) ? y + 1 : y;
  const vacUsed = state.shifts.filter(s => s.type === 'vacaciones' && s.date.startsWith(String(vacYear))).length;
  const festivos = Object.entries(M.HOLIDAYS_2027).filter(([d]) => d.startsWith(calMonth));

  let body = '';
  if (calView === 'mes') {
    body = `<div class="weekdays">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cal" id="cal-grid">${cells.map(d => dayCell(d)).join('')}</div>
      <div class="legend">
        <span><i class="dot" style="background:var(--red)"></i>Trabajado</span>
        <span><i class="dot" style="background:var(--green)"></i>Libre</span>
        <span><i class="dot" style="background:var(--blue)"></i>Vacaciones</span>
        <span><i class="dot" style="background:var(--purple)"></i>Baja</span>
        <span><i class="dot" style="background:var(--amber)"></i>Festivo</span>
        <span><i class="dot" style="background:var(--neutral);border:1px dashed var(--muted)"></i>Previsto</span>
        <span><i class="dot today-dot"></i>Hoy</span>
      </div>
      ${festivos.length ? `<div style="margin-top:12px">${festivos.map(([d, n]) =>
        `<div class="row"><span class="pill warn">Festivo</span><span class="grow">${esc(n)}</span><span class="muted">${fmtDate(d)}</span></div>`).join('')}</div>` : ''}`;
  } else {
    const monday = M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7));
    const base = calMonth === today().slice(0, 7) ? monday : M.addDays(first, -startOffset);
    body = Array.from({ length: 7 }, (_, i) => {
      const d = M.addDays(base, i);
      const type = dayType(d);
      const sh = state.shifts.find(s => s.date === d);
      const bote = state.bote.find(b => b.date === d);
      const impact = sh ? M.shiftImpact(state, sh) : 0;
      const mini = sh?.start ? miniLine(sh) : '';
      return `<button class="week-row ${type || ''} ${d === today() ? 'today' : ''} ${!sh?.start ? 'compact' : ''}" data-action="day" data-date="${d}">
        <span style="flex:1;min-width:0"><strong>${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric' }))}</strong>${d === today() ? ' · hoy' : ''}
        <br><span class="small">${sh?.start ? `${TYPE_LABEL[type]} ${sh.start}–${sh.end} · ${Math.round(M.shiftMinutes(sh) / 60 * 10) / 10} h`.replace('.', ',') : (type ? TYPE_LABEL[type] : 'Sin apuntar')}${M.HOLIDAYS_2027[d] ? ' · ' + esc(M.HOLIDAYS_2027[d]) : ''}</span>${mini}</span>
        <span class="right">${bote && bote.status !== 'pendiente' ? `<span class="amount">${M.fmtEUR(bote.amountCents)}</span><br>` : ''}
        ${sh?.type === 'trabajado' && sh.start ? `<span class="small">${M.fmtHours(impact)}<br>bolsa</span>` : ''}</span></button>`;
    }).join('');
  }

  const year = M.yearStats(state, y);
  const sel = chartSel && chartSel.startsWith(String(y)) ? chartSel : (isCurrent ? calMonth : null);
  const selMonth = year.months.find(x => x.period === sel);
  const weeks = isCurrent ? weekBars() : null;
  const wdNames = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

  return `
  <header class="top"><div><h1>Calendario</h1><div class="sub">Tu calendario laboral</div></div>
    <button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button></header>
  <div class="segmented">
    <button data-action="calview" data-v="mes" class="${calView === 'mes' ? 'active' : ''}">Mes</button>
    <button data-action="calview" data-v="semana" class="${calView === 'semana' ? 'active' : ''}">Semana</button>
  </div>
  <section class="card">
    <div class="month-nav">
      <button class="nav-btn" data-action="month" data-d="-1" aria-label="Mes anterior">‹</button>
      <button class="title" data-action="month-jump">${capFirst(monthName(calMonth))}</button>
      <button class="nav-btn" data-action="month" data-d="1" aria-label="Mes siguiente">›</button>
      <button class="today-btn ${isCurrent ? '' : 'away'}" data-action="today">Hoy</button>
    </div>
    ${body}
  </section>
  <section class="card">
    <h3>Tu bolsa de horas · saldo a ${fmtDate(today())}</h3>
    <div style="font-size:34px;font-weight:750">${M.fmtHours(bank)}</div>
    <p class="muted small" style="margin:6px 0 0">${bank < 0 ? 'Debes tiempo a la empresa.' : bank > 0 ? 'La empresa te debe tiempo.' : 'Estás a cero.'}
    Vacaciones en ${vacYear}: ${vacUsed} de ${state.settings.vacationDays} días usados.</p>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn secondary" data-action="hora-adjust">Ajustar bolsa</button>
      <button class="btn secondary" data-action="vac-range">Vacaciones por rango</button>
    </div>
  </section>
  <section class="card"><h2>El bote por meses</h2>
    <div class="muted small">${y}: ${M.fmtEUR(year.totalCents)}</div>
    <div class="bars">${year.months.map(mo => {
      const max = Math.max(1, ...year.months.map(x => x.totalCents));
      const h = Math.max(3, Math.round(mo.totalCents / max * 100));
      return `<button class="bar-col ${mo.period === sel ? 'selected' : ''}" data-action="chart-month" data-period="${mo.period}" aria-label="${esc(monthName(mo.period))}: ${M.fmtEUR(mo.totalCents)}">
        <span class="bar ${mo.period === today().slice(0, 7) ? 'current' : ''}" style="height:${h}%"></span>
        <span class="lab">${new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(mo.period + '-15T12:00:00')).replace('.', '')}</span></button>`;
    }).join('')}</div>
    <p class="small" style="margin:10px 0 0">${selMonth
      ? `<strong>${capFirst(monthName(selMonth.period))}</strong>: ${selMonth.days ? `${M.fmtEUR(selMonth.totalCents)} en ${selMonth.days} días · media ${M.fmtEUR(Math.round(selMonth.totalCents / selMonth.days))}` : 'sin bote apuntado.'}`
      : 'Toca un mes para verlo.'}</p>
  </section>
  ${weeks ? `<section class="card"><h2>El bote por semanas</h2>
    <div class="muted small">Mes en curso</div>
    <div class="bars">${weeks.map(w => {
      const max = Math.max(1, ...weeks.map(x => x.totalCents));
      return `<div class="bar-col"><span class="small muted">${w.totalCents ? M.fmtEURCell(w.totalCents) : ''}</span>
        <span class="bar ${w.current ? 'current' : ''}" style="height:${Math.max(3, Math.round(w.totalCents / max * 100))}%"></span>
        <span class="lab">${w.label}</span></div>`;
    }).join('')}</div></section>` : ''}
  <section class="card"><h2>El año en cifras</h2>
    ${year.days ? `<div class="grid2">
      <div class="stat"><div class="label">Total de ${y}</div><div class="value">${M.fmtEUR(year.totalCents)}</div></div>
      <div class="stat"><div class="label">Media por día trabajado</div><div class="value">${M.fmtEUR(Math.round(year.avgCents))}</div>
        <div class="muted small">${year.days} días con bote</div></div>
      <div class="stat"><div class="label">Mejor día</div><div class="value">${M.fmtEUR(year.best.amountCents)}</div>
        <button class="muted small" data-action="day" data-date="${year.best.date}" style="padding:0;min-height:44px">${capFirst(fmtDate(year.best.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ver el día</button></div>
      <div class="stat"><div class="label">Tu mejor día de la semana</div>
        <div class="value">${year.bestWeekday ? capFirst(wdNames[year.bestWeekday.weekday]) : '—'}</div>
        <div class="muted small">${year.bestWeekday ? `media de ${M.fmtEUR(Math.round(year.bestWeekday.avg))} en ${year.bestWeekday.days} días` : ''}</div></div>
    </div>` : `<div class="empty"><div class="glyph">${icon('calendar')}</div><p>Sin bote en ${y} todavía.</p>
      <button class="btn" data-action="bote-hoy">Apuntar bote</button></div>`}
  </section>`;
}
function miniLine(sh) {
  const toPct = t => { const [h, m] = t.split(':').map(Number); return (h * 60 + m) / 1440 * 100; };
  const a = toPct(sh.start), b = toPct(sh.end);
  const segs = b > a ? [[a, b]] : [[a, 100], [0, b]];
  return `<span class="mini-line" style="display:block">${segs.map(([x, y2]) =>
    `<i style="left:${x}%;width:${Math.max(2, y2 - x)}%"></i>`).join('')}</span>`;
}
function weekBars() {
  const t = today();
  const [y, m] = t.split('-').map(Number);
  const dim = M.daysInMonth(y, m);
  const weeks = [];
  for (let start = 1; start <= dim; start += 7) {
    const end = Math.min(dim, start + 6);
    const from = `${t.slice(0, 7)}-${String(start).padStart(2, '0')}`;
    const to = `${t.slice(0, 7)}-${String(end).padStart(2, '0')}`;
    weeks.push({ label: `${start}–${end}`, current: t >= from && t <= to, ...M.boteInRange(state, from, to) });
  }
  return weeks;
}
function bindCalendarSwipe(root) {
  const grid = $('#cal-grid', root);
  if (!grid) return;
  let sx = 0, sy = 0, active = false, horizontal = false;
  grid.addEventListener('touchstart', e => {
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; active = true; horizontal = false;
  }, { passive: true });
  grid.addEventListener('touchmove', e => {
    if (!active) return;
    const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
    if (!horizontal && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) horizontal = true;
    if (horizontal) e.preventDefault(); // blindado: nunca dispara «volver atrás»
  }, { passive: false });
  grid.addEventListener('touchend', e => {
    if (!active) return;
    active = false;
    if (!horizontal) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 56) {
      calMonth = dx < 0 ? M.nextPeriod(calMonth) : M.prevPeriod(calMonth);
      render();
    }
  }, { passive: true });
}
function openMonthJump() {
  const [y] = calMonth.split('-').map(Number);
  openSheet(`<h2>Ir a un mes</h2>
    ${field('Mes', `<input type="month" id="mj-month" value="${calMonth}">`)}
    <button class="btn" id="mj-go">Ir</button>
    <div class="chips" style="margin-top:14px">${[y - 1, y, y + 1].map(yy =>
      `<button class="chip" data-year="${yy}">${yy}</button>`).join('')}</div>`, sheet => {
    $('#mj-go', sheet).onclick = () => {
      const v = $('#mj-month', sheet).value;
      if (/^\d{4}-\d{2}$/.test(v)) { calMonth = v; closeSheet(); render(); }
    };
    sheet.querySelectorAll('[data-year]').forEach(b => b.onclick = () => {
      calMonth = `${b.dataset.year}-${calMonth.slice(5, 7)}`; closeSheet(); render();
    });
  });
}

// ---------- Finanzas ----------
function paymentRow(p) {
  const statusPill = p.status === 'pagado' ? '<span class="pill">Pagado</span>'
    : p.status === 'vencido' ? '<span class="pill bad">Vencido</span>'
    : p.status === 'hoy' ? '<span class="pill warn">Vence hoy</span>' : '<span class="pill">Pendiente</span>';
  const inner = `<div class="row" style="padding:12px"><span class="grow">
      <span class="title">${esc(p.name)}</span><br>
      <span class="detail">${fmtDate(p.date)} · ${p.type === 'recurring' ? 'Pago fijo' : 'Fecha exacta'}</span></span>
    ${statusPill}<span class="amount">${p.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(p.amountCents)}</span></div>`;
  const actions = p.status === 'pagado'
    ? `<button data-action="unpay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">Desapuntar</button>`
    : `<button class="pay" data-action="pay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">Apuntar</button>
       <button data-action="edit-payment" data-type="${p.type}" data-id="${esc(p.id)}">Editar</button>
       <button class="del" data-action="delete-payment" data-type="${p.type}" data-id="${esc(p.id)}">Borrar</button>`;
  return swipeRow(inner, actions);
}
function allPaymentsForMonth(period) {
  const t = today();
  const out = [];
  for (const rec of state.recurring) {
    if (rec.createdAt && period < rec.createdAt.slice(0, 7)) continue;
    const due = M.recurringDueDate(rec, period);
    if (rec.endDate && due > rec.endDate) continue;
    out.push({ type: 'recurring', id: rec.id, period, name: rec.name, amountCents: rec.amountCents, date: due, kind: rec.kind || 'gasto', status: M.recurringStatus(state, rec, period, t) });
  }
  for (const p of state.scheduled) {
    if (M.monthKey(p.date) !== period) continue;
    out.push({ type: 'scheduled', id: p.id, name: p.name, amountCents: p.amountCents, date: p.date, kind: p.kind || 'gasto', status: p.paidMovementId ? 'pagado' : p.date < t ? 'vencido' : p.date === t ? 'hoy' : 'pendiente' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
function renderFinanzas() {
  const ms = M.monthSummary(state, finMonth);
  const movements = state.movements.filter(m => M.monthKey(m.date) === finMonth)
    .sort((a, b) => b.date.localeCompare(a.date));
  const payments = allPaymentsForMonth(finMonth);
  const pendingTotal = state.scheduled.filter(p => !p.paidMovementId && p.kind !== 'ingreso')
    .reduce((s, p) => s + p.amountCents, 0);
  const isCurrent = finMonth === today().slice(0, 7);
  return `
  <header class="top"><div><h1>Finanzas</h1><div class="sub">${capFirst(monthName(finMonth))}</div></div>
    <button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button></header>
  <div class="month-nav">
    <button class="nav-btn" data-action="fin-month" data-d="-1" aria-label="Mes anterior">‹</button>
    <button class="title" data-action="fin-month-jump">${capFirst(monthName(finMonth))}</button>
    <button class="nav-btn" data-action="fin-month" data-d="1" aria-label="Mes siguiente">›</button>
    <button class="today-btn ${isCurrent ? '' : 'away'}" data-action="fin-today">Hoy</button>
  </div>
  <section class="card"><h3>Dinero</h3>
    <div class="big" style="font-size:34px">${M.fmtEUR(M.totalBalance(state))}</div>
    <div class="accounts">${state.accounts.map(a => `<button class="account" data-action="adjust" data-id="${esc(a.id)}">
      <div class="name">${esc(a.name)}${a.confirmed ? '' : ' · sin fijar'}</div>
      <div class="bal">${M.fmtEUR(M.accountBalance(state, a))}</div><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>
    <div class="grid2" style="margin-top:16px">
      <div class="stat"><div class="label">Entra</div><div class="value">${fmtSignedEUR(ms.entra, '+')}</div></div>
      <div class="stat"><div class="label">Sale</div><div class="value">${fmtSignedEUR(ms.sale, '−')}</div></div>
      <div class="stat"><div class="label">Queda</div><div class="value">${M.fmtEUR(ms.queda)}</div></div>
      <div class="stat"><div class="label">Bote</div><div class="value">${M.fmtEUR(ms.bote.totalCents)}</div></div>
    </div>
  </section>
  <section class="card"><h2>Movimientos</h2>
    ${movements.length ? movements.map(m => swipeRow(
      `<button class="row" style="padding:12px" data-action="movement" data-id="${esc(m.id)}"><span class="grow">
         <span class="title">${esc(m.note || m.category)}</span><br>
         <span class="detail">${fmtDate(m.date)} · ${esc(m.category)} · ${esc(state.accounts.find(a => a.id === m.accountId)?.name || '')}</span></span>
       <span class="amount ${m.kind === 'gasto' ? 'neg' : ''}">${m.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(m.amountCents)}</span></button>`,
      `<button data-action="movement" data-id="${esc(m.id)}">Editar</button>
       <button class="del" data-action="delete-movement" data-id="${esc(m.id)}">Borrar</button>`)).join('')
    : `<div class="empty"><div class="glyph">${icon('wallet')}</div><p>Sin movimientos este mes${ms.bote.days ? `, aunque sí hay bote (${M.fmtEUR(ms.bote.totalCents)})` : ''}.</p>
       <button class="btn" data-action="add-movement">Apuntar movimiento</button></div>`}
  </section>
  <section class="card"><h2>Pagos</h2>
    <p class="muted small">Desliza una fila para apuntar, editar o borrar.${pendingTotal ? ` Pendiente con fecha exacta: <strong style="color:var(--text)">${M.fmtEUR(pendingTotal)}</strong>.` : ''}</p>
    ${payments.length ? payments.map(paymentRow).join('')
      : `<div class="empty"><div class="glyph">${icon('clock')}</div><p>Sin pagos este mes.</p>
         <button class="btn" data-action="add-recurring">Añadir pago fijo</button></div>`}
    <div class="btn-row" style="margin-top:14px">
      <button class="btn secondary" data-action="add-recurring">+ Pago fijo</button>
      <button class="btn secondary" data-action="add-scheduled">+ Fecha exacta</button>
    </div>
  </section>`;
}

// ---------- Ajustes ----------
function renderAjustes() {
  const s = state.settings;
  const lastExport = localStorage.getItem('aine-last-export') || localStorage.getItem('argent-last-export');
  const stale = !lastExport || (Date.now() - Number(lastExport)) > 30 * 864e5;
  return `
  <header class="top"><div><h1>Ajustes</h1><div class="sub">Áine, a tu manera</div></div></header>
  <section class="card"><h3>Apariencia</h3>
    <div class="segmented" style="grid-template-columns:repeat(3,1fr);margin:0">
      ${[['dark', 'Oscuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([v, l]) =>
        `<button data-action="theme" data-v="${v}" class="${s.theme === v ? 'active' : ''}">${l}</button>`).join('')}
    </div>
    <div class="row"><span class="grow"><span class="title">Vibración suave</span><br>
      <span class="detail">Al apuntar bote o confirmar turno</span></span>
      <button class="switch ${s.vibration ? 'on' : ''}" data-action="vibration" aria-label="Vibración suave"></button></div>
  </section>
  <section class="card"><h3>Calendario laboral</h3>
    ${field('Jornada de referencia (h / día)', `<input id="set-work" inputmode="decimal" value="${s.workdayMinutes / 60}">`)}
    ${field('Vacaciones al año (días)', `<input id="set-vac" inputmode="numeric" value="${s.vacationDays}">`)}
    <button class="btn secondary" data-action="save-labor">Guardar</button>
  </section>
  <section class="card"><h3>Dinero</h3>
    ${state.accounts.map(a => `<button class="row" data-action="adjust" data-id="${esc(a.id)}">
      <span class="grow"><span class="title">${esc(a.name)}</span><br>
      <span class="detail">${a.openingDate ? `Saldo de partida desde el ${fmtDate(a.openingDate)}` : 'Sin fijar'}</span></span>
      <span class="amount">${M.fmtEUR(M.accountBalance(state, a))}</span></button>`).join('')}
    <div class="row"><span class="grow"><span class="title">El bote cuenta como ingreso</span><br>
      <span class="detail">Suma en el resumen del mes</span></span>
      <button class="switch ${s.boteIncome ? 'on' : ''}" data-action="bote-income" aria-label="El bote cuenta como ingreso"></button></div>
  </section>
  <section class="card"><h3>Categorías</h3>
    <div class="chips">${state.categories.map(c =>
      `<span class="chip">${esc(c)} <button data-action="del-category" data-c="${esc(c)}" aria-label="Borrar ${esc(c)}" style="min-height:44px;padding:0 2px">×</button></span>`).join('')}</div>
    <div class="btn-row" style="margin-top:12px">
      <input id="new-category" placeholder="Nueva categoría" style="flex:1;min-height:50px;border-radius:14px;border:1px solid var(--border);background:var(--surface2);color:var(--text);padding:12px 14px;font:inherit">
      <button class="btn secondary" style="flex:none;width:auto" data-action="add-category">Añadir</button>
    </div>
  </section>
  <section class="card"><h3>Copia de seguridad</h3>
    <p class="muted small">${stale
      ? 'Tu última copia es antigua o no has exportado ninguna en este aparato. Exporta una y guárdala donde quieras.'
      : `Última copia exportada el ${fmtDate(M.todayStr(new Date(Number(lastExport))))}.`}
    Antes de importar se guarda una copia automática de lo que hay.</p>
    <div class="btn-row">
      <button class="btn" data-action="export">Exportar copia</button>
      <button class="btn secondary" data-action="import">Importar copia</button>
    </div>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
  </section>
  <p class="muted small" style="text-align:center">Áine guarda tus datos solo en este dispositivo.</p>`;
}

// ---------- Hojas de acción ----------
function openAddMenu() {
  const item = (action, ico, label, detail) => `<button class="menu-item" data-menu="${action}">
    <span class="ico">${icon(ico)}</span><span class="grow">${label}<br><span class="muted small">${detail}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
  openSheet(`<h2>¿Qué apuntas?</h2>
    ${item('close-day', 'check', 'Cerrar el día', 'Turno, bote y gasto de una vez')}
    ${item('bote', 'euro', 'Bote', 'Entra en Efectivo')}
    ${item('shift', 'calendar', 'Turno o día', 'Trabajado, libre, vacaciones…')}
    ${item('movement', 'wallet', 'Movimiento', 'Ingreso o gasto')}
    ${item('recurring', 'clock', 'Pago fijo', 'Cada mes, el mismo día')}
    ${item('scheduled', 'calendar', 'Pago con fecha exacta', 'Una cuota concreta')}`, sheet => {
    sheet.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => {
      closeSheet();
      setTimeout(() => ({
        'close-day': () => openCloseDay(today()),
        bote: () => openBoteSheet(today()),
        shift: () => openShiftSheet(today()),
        movement: () => openMovementSheet(),
        recurring: () => openRecurringSheet(),
        scheduled: () => openScheduledSheet(),
      })[b.dataset.menu](), 60);
    });
  });
}
function openBoteSheet(date) {
  const existing = state.bote.find(b => b.date === date);
  openSheet(`<h2>Bote</h2>
    ${field('Fecha', `<input type="date" id="b-date" value="${date}">`)}
    ${field('Importe (€)', `<input id="b-amount" inputmode="decimal" placeholder="45,00" value="${existing ? (existing.amountCents / 100).toFixed(2).replace('.', ',') : ''}">`)}
    <div class="chips" style="margin-bottom:14px">${[25, 40, 45, 50, 60, 75].map(v =>
      `<button class="chip" data-quick="${v}">${v} €</button>`).join('')}</div>
    <div class="row"><span class="grow"><span class="title">Pendiente de cobrar</span><br>
      <span class="detail">Aún no te lo han dado</span></span>
      <button class="switch ${existing?.status === 'pendiente' ? 'on' : ''}" id="b-pending" aria-label="Pendiente de cobrar"></button></div>
    <button class="btn" id="b-save" style="margin-top:10px">Guardar bote</button>
    ${existing ? '<button class="btn danger" id="b-delete" style="margin-top:10px">Borrar bote</button>' : ''}`, sheet => {
    let pending = existing?.status === 'pendiente';
    $('#b-pending', sheet).onclick = e => { pending = !pending; e.currentTarget.classList.toggle('on', pending); };
    sheet.querySelectorAll('[data-quick]').forEach(c => c.onclick = () => { $('#b-amount', sheet).value = c.dataset.quick + ',00'; });
    $('#b-save', sheet).onclick = () => {
      const d = $('#b-date', sheet).value;
      const cents = M.parseEUR($('#b-amount', sheet).value);
      if (!M.isDateStr(d) || cents === null || cents < 0) { toast('Revisa la fecha y el importe.'); return; }
      const historical = !!existing && !existing.movementId && existing.status !== 'pendiente';
      withUndo('Bote apuntado.', () => M.upsertBote(state,
        { date: d, amountCents: cents, status: pending ? 'pendiente' : 'cobrado' }, { historical }));
      closeSheet();
    };
    const del = $('#b-delete', sheet);
    if (del) del.onclick = () => { withUndo('Bote borrado.', () => M.deleteBote(state, date)); closeSheet(); };
  });
}
function openShiftSheet(date) {
  const sh = state.shifts.find(s => s.date === date);
  let type = sh?.type || 'trabajado';
  openSheet(`<h2>Turno o día</h2>
    ${field('Fecha', `<input type="date" id="s-date" value="${date}">`)}
    <div class="field"><label>Tipo</label><div class="chips" id="s-types">
      ${Object.entries(TYPE_LABEL).map(([v, l]) => `<button class="chip ${v === type ? 'active' : ''}" data-type="${v}">${l}</button>`).join('')}
    </div></div>
    <div class="grid2">
      ${field('Inicio', `<input type="time" id="s-start" value="${sh?.start || '09:00'}">`)}
      ${field('Fin', `<input type="time" id="s-end" value="${sh?.end || '17:00'}">`)}
    </div>
    <p class="muted small">Un turno previsto no cuenta en la bolsa ni se marca trabajado hasta que apuntes el bote o lo confirmes.</p>
    <button class="btn" id="s-save">Guardar</button>
    ${sh ? '<button class="btn danger" id="s-delete" style="margin-top:10px">Borrar marca</button>' : ''}`, sheet => {
    sheet.querySelectorAll('[data-type]').forEach(c => c.onclick = () => {
      type = c.dataset.type;
      sheet.querySelectorAll('[data-type]').forEach(x => x.classList.toggle('active', x === c));
    });
    $('#s-save', sheet).onclick = () => {
      const d = $('#s-date', sheet).value;
      if (!M.isDateStr(d)) { toast('Fecha no válida.'); return; }
      const withTime = type === 'trabajado' || type === 'previsto';
      withUndo('Día apuntado.', () => {
        state.shifts = state.shifts.filter(s => s.date !== d);
        state.shifts.push({ id: M.uid(), date: d, type, start: withTime ? $('#s-start', sheet).value : null, end: withTime ? $('#s-end', sheet).value : null, note: '', auto: false });
      });
      closeSheet();
    };
    const del = $('#s-delete', sheet);
    if (del) del.onclick = () => {
      withUndo('Marca borrada.', () => { state.shifts = state.shifts.filter(s => s.date !== date); });
      closeSheet();
    };
  });
}
function openCloseDay(date) {
  const sh = state.shifts.find(s => s.date === date);
  const isFree = sh && sh.type !== 'trabajado' && sh.type !== 'previsto';
  openSheet(`<h2>Cerrar el día</h2>
    ${field('Fecha', `<input type="date" id="c-date" value="${date}">`)}
    <div class="row"><span class="grow"><span class="title">¿Has trabajado?</span></span>
      <button class="switch ${isFree ? '' : 'on'}" id="c-worked" aria-label="¿Has trabajado?"></button></div>
    <div class="grid2">
      ${field('Inicio', `<input type="time" id="c-start" value="${sh?.start || '09:00'}">`)}
      ${field('Fin', `<input type="time" id="c-end" value="${sh?.end || '17:00'}">`)}
    </div>
    ${field('Bote (€)', `<input id="c-bote" inputmode="decimal" placeholder="45,00">`)}
    ${field('Gasto del día (€, opcional)', `<input id="c-expense" inputmode="decimal" placeholder="0,00">`)}
    <button class="btn" id="c-save">Cerrar el día<span class="chev" aria-hidden="true">›</span></button>`, sheet => {
    let worked = !isFree;
    $('#c-worked', sheet).onclick = e => { worked = !worked; e.currentTarget.classList.toggle('on', worked); };
    $('#c-save', sheet).onclick = () => {
      const d = $('#c-date', sheet).value;
      if (!M.isDateStr(d)) { toast('Fecha no válida.'); return; }
      const bote = M.parseEUR($('#c-bote', sheet).value);
      const expense = M.parseEUR($('#c-expense', sheet).value);
      withUndo('Día cerrado.', () => {
        state.shifts = state.shifts.filter(s => s.date !== d);
        state.shifts.push({ id: M.uid(), date: d, type: worked ? 'trabajado' : 'libre', start: worked ? $('#c-start', sheet).value : null, end: worked ? $('#c-end', sheet).value : null, note: '', auto: false });
        if (bote !== null && bote >= 0 && $('#c-bote', sheet).value.trim()) {
          M.upsertBote(state, { date: d, amountCents: bote, status: 'cobrado' });
        }
        if (expense > 0) {
          state.movements.push({ id: M.uid(), date: d, kind: 'gasto', amountCents: expense, accountId: M.cashAccount(state).id, category: 'Otros', note: 'Gasto del día', link: null });
        }
      });
      closeSheet();
    };
  });
}
function openDaySheet(date) {
  const sh = state.shifts.find(s => s.date === date);
  const bote = state.bote.find(b => b.date === date);
  const type = dayType(date);
  openSheet(`<h2>${capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
    ${M.HOLIDAYS_2027[date] ? `<p><span class="pill warn">Festivo</span> ${esc(M.HOLIDAYS_2027[date])}</p>` : ''}
    <p class="muted">${type ? TYPE_LABEL[type] : 'Sin apuntar'}${sh?.start ? ` · ${sh.start}–${sh.end}` : ''}
    ${bote ? ` · Bote ${bote.status === 'pendiente' ? 'pendiente' : M.fmtEUR(bote.amountCents)}` : ''}</p>
    ${sh?.type === 'previsto' ? '<button class="btn" id="d-confirm" style="margin-bottom:10px">Confirmar turno trabajado</button>' : ''}
    <button class="menu-item" id="d-bote"><span class="ico">${icon('euro')}</span>${bote ? 'Editar bote' : 'Apuntar bote'}<span class="chev" aria-hidden="true">›</span></button>
    <button class="menu-item" id="d-shift"><span class="ico">${icon('calendar')}</span>Editar turno o día<span class="chev" aria-hidden="true">›</span></button>
    <button class="menu-item" id="d-close"><span class="ico">${icon('check')}</span>Cerrar el día<span class="chev" aria-hidden="true">›</span></button>`, sheet => {
    const go = fn => () => { closeSheet(); setTimeout(fn, 60); };
    $('#d-bote', sheet).onclick = go(() => openBoteSheet(date));
    $('#d-shift', sheet).onclick = go(() => openShiftSheet(date));
    $('#d-close', sheet).onclick = go(() => openCloseDay(date));
    const confirm = $('#d-confirm', sheet);
    if (confirm) confirm.onclick = () => {
      withUndo('Turno confirmado.', () => { sh.type = 'trabajado'; });
      closeSheet();
    };
  });
}
function openMovementSheet(existing = null) {
  const m = existing || { date: today(), kind: 'gasto', amountCents: 0, accountId: M.bankAccount(state).id, category: 'Otros', note: '' };
  let kind = m.kind;
  openSheet(`<h2>${existing ? 'Editar movimiento' : 'Movimiento'}</h2>
    <div class="segmented"><button data-kind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
      <button data-kind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button></div>
    ${field('Concepto', `<input id="m-note" value="${esc(m.note)}" placeholder="Nómina, compra…">`)}
    ${field('Importe (€)', `<input id="m-amount" inputmode="decimal" value="${existing ? (m.amountCents / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00">`)}
    ${field('Fecha', `<input type="date" id="m-date" value="${m.date}">`)}
    ${field('Cuenta', `<select id="m-account">${accountOptions(m.accountId)}</select>`)}
    ${field('Categoría', `<select id="m-category">${categoryOptions(m.category)}</select>`)}
    <button class="btn" id="m-save">Guardar</button>`, sheet => {
    sheet.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
      kind = b.dataset.kind;
      sheet.querySelectorAll('[data-kind]').forEach(x => x.classList.toggle('active', x === b));
    });
    $('#m-save', sheet).onclick = () => {
      const cents = M.parseEUR($('#m-amount', sheet).value);
      const date = $('#m-date', sheet).value;
      if (!M.isDateStr(date) || !(cents > 0)) { toast('Revisa la fecha y el importe.'); return; }
      withUndo('Movimiento guardado.', () => {
        const data = { date, kind, amountCents: cents, accountId: $('#m-account', sheet).value, category: $('#m-category', sheet).value, note: $('#m-note', sheet).value.trim() };
        if (existing) Object.assign(existing, data);
        else state.movements.push({ id: M.uid(), ...data, link: null });
      });
      closeSheet();
    };
  });
}
function openRecurringSheet(existing = null) {
  const r = existing || { name: '', amountCents: 0, day: 1, kind: 'gasto', accountId: M.bankAccount(state).id, category: 'Otros', endDate: null };
  openSheet(`<h2>${existing ? 'Editar pago fijo' : 'Pago fijo'}</h2>
    ${field('Nombre', `<input id="r-name" value="${esc(r.name)}" placeholder="Coche, dentista…">`)}
    ${field('Importe (€)', `<input id="r-amount" inputmode="decimal" value="${existing ? (r.amountCents / 100).toFixed(2).replace('.', ',') : ''}">`)}
    ${field('Día del mes', `<input id="r-day" inputmode="numeric" min="1" max="31" value="${r.day}">`)}
    ${field('Cuenta', `<select id="r-account">${accountOptions(r.accountId)}</select>`)}
    ${field('Categoría', `<select id="r-category">${categoryOptions(r.category)}</select>`)}
    ${field('Último pago (opcional)', `<input type="date" id="r-end" value="${r.endDate || ''}">`)}
    <button class="btn" id="r-save">Guardar</button>`, sheet => {
    $('#r-save', sheet).onclick = () => {
      const cents = M.parseEUR($('#r-amount', sheet).value);
      const day = Math.min(31, Math.max(1, parseInt($('#r-day', sheet).value, 10) || 1));
      if (!(cents > 0) || !$('#r-name', sheet).value.trim()) { toast('Revisa el nombre y el importe.'); return; }
      withUndo('Pago fijo guardado.', () => {
        const data = { name: $('#r-name', sheet).value.trim(), amountCents: cents, day, kind: 'gasto', accountId: $('#r-account', sheet).value, category: $('#r-category', sheet).value, endDate: $('#r-end', sheet).value || null };
        if (existing) Object.assign(existing, data);
        else state.recurring.push({ id: M.uid(), ...data, createdAt: today(), paidPeriods: {} });
      });
      closeSheet();
    };
  });
}
function openScheduledSheet(existing = null) {
  const p = existing || { name: '', amountCents: 0, date: today(), kind: 'gasto', accountId: M.bankAccount(state).id, category: 'Otros' };
  openSheet(`<h2>${existing ? 'Editar pago' : 'Pago con fecha exacta'}</h2>
    ${field('Nombre', `<input id="p-name" value="${esc(p.name)}" placeholder="Taller, cuota…">`)}
    ${field('Importe (€)', `<input id="p-amount" inputmode="decimal" value="${existing ? (p.amountCents / 100).toFixed(2).replace('.', ',') : ''}">`)}
    ${field('Fecha', `<input type="date" id="p-date" value="${p.date}">`)}
    ${field('Cuenta', `<select id="p-account">${accountOptions(p.accountId)}</select>`)}
    ${field('Categoría', `<select id="p-category">${categoryOptions(p.category)}</select>`)}
    <button class="btn" id="p-save">Guardar</button>`, sheet => {
    $('#p-save', sheet).onclick = () => {
      const cents = M.parseEUR($('#p-amount', sheet).value);
      const date = $('#p-date', sheet).value;
      if (!M.isDateStr(date) || !(cents > 0) || !$('#p-name', sheet).value.trim()) { toast('Revisa nombre, fecha e importe.'); return; }
      withUndo('Pago guardado.', () => {
        const data = { name: $('#p-name', sheet).value.trim(), amountCents: cents, date, kind: 'gasto', accountId: $('#p-account', sheet).value, category: $('#p-category', sheet).value };
        if (existing) Object.assign(existing, data);
        else state.scheduled.push({ id: M.uid(), ...data, paidMovementId: null });
      });
      closeSheet();
    };
  });
}
function openAdjustSheet(accountId) {
  const a = state.accounts.find(x => x.id === accountId);
  if (!a) return;
  openSheet(`<h2>${esc(a.name)}</h2>
    <p class="muted">Saldo actual en Áine: <strong style="color:var(--text)">${M.fmtEUR(M.accountBalance(state, a))}</strong>.
    ${a.openingDate ? `Saldo de partida desde el ${fmtDate(a.openingDate)}.` : 'Todavía sin fijar.'}</p>
    ${field('Tu saldo real hoy (€)', `<input id="a-amount" inputmode="decimal" placeholder="1.115,15">`)}
    <button class="btn" id="a-save">Ajustar al saldo real</button>`, sheet => {
    $('#a-save', sheet).onclick = () => {
      const cents = M.parseEUR($('#a-amount', sheet).value);
      if (cents === null) { toast('Importe no válido.'); return; }
      withUndo(`${a.name} ajustado.`, () => M.adjustAccount(state, a.id, cents));
      closeSheet();
    };
  });
}
function openSearch() {
  openSheet(`<h2>Buscar</h2>
    <input class="search-input" id="q" type="search" placeholder="taller, 121,13, dentista…" autocomplete="off">
    <div id="q-results"><p class="muted small">Movimientos, bote, días, pagos y categorías. Sin acentos y por importe también.</p></div>`, sheet => {
    const input = $('#q', sheet), results = $('#q-results', sheet);
    input.oninput = () => {
      const q = M.normalizeText(input.value.trim());
      if (!q) { results.innerHTML = '<p class="muted small">Escribe para buscar.</p>'; return; }
      const cents = M.parseEUR(input.value);
      const match = (text, amountCents) =>
        M.normalizeText(text).includes(q) || (cents !== null && amountCents === Math.abs(cents));
      const groups = [];
      const movs = state.movements.filter(m => match(`${m.note} ${m.category} ${m.date}`, m.amountCents)).slice(0, 8);
      if (movs.length) groups.push(['Movimientos', movs.map(m =>
        `<button class="row" data-go="movement" data-id="${esc(m.id)}"><span class="grow"><span class="title">${esc(m.note || m.category)}</span><br><span class="detail">${fmtDate(m.date)}</span></span><span class="amount">${M.fmtEUR(m.amountCents)}</span></button>`)]);
      const botes = state.bote.filter(b => match(`bote ${b.date}`, b.amountCents)).slice(0, 8);
      if (botes.length) groups.push(['Bote', botes.map(b =>
        `<button class="row" data-go="day" data-date="${b.date}"><span class="grow"><span class="title">${capFirst(fmtDate(b.date))}</span></span><span class="amount">${M.fmtEUR(b.amountCents)}</span></button>`)]);
      const pays = [
        ...state.recurring.filter(r => match(r.name, r.amountCents)).map(r => ({ name: r.name, amountCents: r.amountCents, detail: `Día ${r.day} de cada mes` })),
        ...state.scheduled.filter(p => match(p.name, p.amountCents)).map(p => ({ name: p.name, amountCents: p.amountCents, detail: fmtDate(p.date) })),
      ].slice(0, 8);
      if (pays.length) groups.push(['Pagos', pays.map(p =>
        `<button class="row" data-go="finanzas"><span class="grow"><span class="title">${esc(p.name)}</span><br><span class="detail">${esc(p.detail)}</span></span><span class="amount">${M.fmtEUR(p.amountCents)}</span></button>`)]);
      const days = state.shifts.filter(s => match(`${TYPE_LABEL[s.type]} ${s.date}`, 0)).slice(0, 8);
      if (days.length) groups.push(['Días', days.map(s =>
        `<button class="row" data-go="day" data-date="${s.date}"><span class="grow"><span class="title">${capFirst(fmtDate(s.date))}</span><br><span class="detail">${TYPE_LABEL[s.type]}</span></span></button>`)]);
      results.innerHTML = groups.length
        ? groups.map(([title, rows]) => `<h3 style="color:var(--muted);font-size:13px;text-transform:uppercase;letter-spacing:.06em">${title}</h3>${rows.join('')}`).join('')
        : '<div class="empty"><p>Sin resultados.</p></div>';
      results.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
        closeSheet();
        setTimeout(() => {
          if (b.dataset.go === 'movement') openMovementSheet(state.movements.find(m => m.id === b.dataset.id));
          else if (b.dataset.go === 'day') { calMonth = b.dataset.date.slice(0, 7); tab = 'calendario'; render(); openDaySheet(b.dataset.date); }
          else { tab = 'finanzas'; render(); }
        }, 60);
      });
    };
  });
}

// ---------- Copia de seguridad ----------
function exportBackup() {
  const blob = new Blob([M.exportBackup(state)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `aine-copia-${today()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  localStorage.setItem('aine-last-export', String(Date.now()));
  toast('Copia exportada.');
  render();
}
function importFromFile(file) {
  file.text().then(text => {
    let next;
    try { next = M.importBackup(text); }
    catch (e) { toast(e.message || 'No se pudo importar la copia.'); return; }
    localStorage.setItem('aine-auto-backup', M.exportBackup(state)); // copia automática previa
    const before = snapshot();
    state = next; save(); render();
    toast('Copia importada.', () => { state = JSON.parse(before); save(); });
  });
}

// ---------- Render y acciones ----------
function render() {
  applyTheme();
  const app = $('#app');
  app.innerHTML = `<div class="page">${
    tab === 'hoy' ? renderHoy()
    : tab === 'calendario' ? renderCalendario()
    : tab === 'finanzas' ? renderFinanzas()
    : renderAjustes()}</div>`;
  renderTabbar();
  bindSwipes(app);
  if (tab === 'calendario') bindCalendarSwipe(app);
  app.querySelectorAll('[data-action="day"]').forEach(el => {
    bindLongPress(el, () => openDaySheet(el.dataset.date));
  });
  const calc = $('#calc-details', app);
  if (calc) calc.ontoggle = () => { prefs.calcOpen = calc.open; savePrefs(); };
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  const actions = {
    search: openSearch,
    setup: openSetup,
    import: () => {
      if (tab !== 'ajustes') { tab = 'ajustes'; render(); }
      setTimeout(() => $('#import-file')?.click(), 50);
    },
    export: exportBackup,
    adjust: () => openAdjustSheet(el.dataset.id),
    'bote-hoy': () => openBoteSheet(today()),
    pending: () => pendingItems()[Number(el.dataset.i)]?.action(),
    goto: () => { tab = el.dataset.tab; savePrefs(); render(); window.scrollTo(0, 0); },
    day: () => openDaySheet(el.dataset.date),
    calview: () => { calView = el.dataset.v; savePrefs(); render(); },
    month: () => { calMonth = Number(el.dataset.d) > 0 ? M.nextPeriod(calMonth) : M.prevPeriod(calMonth); render(); },
    'month-jump': openMonthJump,
    today: () => { calMonth = today().slice(0, 7); render(); openDaySheet(today()); },
    'chart-month': () => { chartSel = el.dataset.period; calMonth = el.dataset.period; render(); },
    'hora-adjust': () => openSheet(`<h2>Ajustar bolsa</h2>
      ${field('Horas (+ a tu favor, − debes)', `<input id="h-amount" inputmode="decimal" placeholder="-1">`)}
      ${field('Concepto', `<input id="h-note" placeholder="Hora debida…">`)}
      <button class="btn" id="h-save">Guardar ajuste</button>`, sheet => {
      $('#h-save', sheet).onclick = () => {
        const v = parseFloat(String($('#h-amount', sheet).value).replace(',', '.'));
        if (!Number.isFinite(v) || v === 0) { toast('Importe de horas no válido.'); return; }
        withUndo('Bolsa ajustada.', () => state.hora.push({
          id: M.uid(), date: today(), minutes: Math.round(v * 60), note: $('#h-note', sheet).value.trim(),
        }));
        closeSheet();
      };
    }),
    'vac-range': () => openSheet(`<h2>Vacaciones por rango</h2>
      ${field('Desde', `<input type="date" id="v-from" value="${today()}">`)}
      ${field('Hasta', `<input type="date" id="v-to" value="${today()}">`)}
      <button class="btn" id="v-save">Marcar vacaciones</button>`, sheet => {
      $('#v-save', sheet).onclick = () => {
        let from = $('#v-from', sheet).value, to = $('#v-to', sheet).value;
        if (!M.isDateStr(from) || !M.isDateStr(to) || to < from) { toast('Rango no válido.'); return; }
        withUndo('Vacaciones marcadas.', () => {
          for (let d = from; d <= to; d = M.addDays(d, 1)) {
            state.shifts = state.shifts.filter(s => s.date !== d);
            state.shifts.push({ id: M.uid(), date: d, type: 'vacaciones', start: null, end: null, note: '', auto: false });
          }
        });
        closeSheet();
      };
    }),
    'fin-month': () => { finMonth = Number(el.dataset.d) > 0 ? M.nextPeriod(finMonth) : M.prevPeriod(finMonth); render(); },
    'fin-today': () => { finMonth = today().slice(0, 7); render(); },
    'fin-month-jump': () => openSheet(`<h2>Ir a un mes</h2>
      ${field('Mes', `<input type="month" id="fj-month" value="${finMonth}">`)}
      <button class="btn" id="fj-go">Ir</button>`, sheet => {
      $('#fj-go', sheet).onclick = () => {
        const v = $('#fj-month', sheet).value;
        if (/^\d{4}-\d{2}$/.test(v)) { finMonth = v; closeSheet(); render(); }
      };
    }),
    movement: () => openMovementSheet(state.movements.find(m => m.id === el.dataset.id)),
    'delete-movement': () => withUndo('Movimiento borrado.', () => {
      const m = state.movements.find(x => x.id === el.dataset.id);
      state.movements = state.movements.filter(x => x.id !== el.dataset.id);
      for (const b of state.bote) if (b.movementId === el.dataset.id) b.movementId = null;
      for (const r of state.recurring) for (const k in r.paidPeriods) if (r.paidPeriods[k] === el.dataset.id) delete r.paidPeriods[k];
      for (const p of state.scheduled) if (p.paidMovementId === el.dataset.id) p.paidMovementId = null;
      void m;
    }),
    'add-movement': () => openMovementSheet(),
    'add-recurring': () => openRecurringSheet(),
    'add-scheduled': () => openScheduledSheet(),
    pay: () => {
      try {
        withUndo('Pago apuntado.', () => el.dataset.type === 'recurring'
          ? M.payRecurring(state, el.dataset.id, el.dataset.period)
          : M.payScheduled(state, el.dataset.id));
      } catch (err) { toast(err.message); }
    },
    unpay: () => withUndo('Pago desapuntado.', () => el.dataset.type === 'recurring'
      ? M.unpayRecurring(state, el.dataset.id, el.dataset.period)
      : M.unpayScheduled(state, el.dataset.id)),
    'edit-payment': () => el.dataset.type === 'recurring'
      ? openRecurringSheet(state.recurring.find(r => r.id === el.dataset.id))
      : openScheduledSheet(state.scheduled.find(p => p.id === el.dataset.id)),
    'delete-payment': () => withUndo('Pago borrado.', () => {
      if (el.dataset.type === 'recurring') state.recurring = state.recurring.filter(r => r.id !== el.dataset.id);
      else state.scheduled = state.scheduled.filter(p => p.id !== el.dataset.id);
    }),
    theme: () => { state.settings.theme = el.dataset.v; save(); render(); },
    vibration: () => { state.settings.vibration = !state.settings.vibration; save(); render(); vibrate(); },
    'bote-income': () => { state.settings.boteIncome = !state.settings.boteIncome; save(); render(); },
    'save-labor': () => {
      const w = parseFloat(String($('#set-work').value).replace(',', '.'));
      const v = parseInt($('#set-vac').value, 10);
      if (w > 0) state.settings.workdayMinutes = Math.round(w * 60);
      if (v >= 0) state.settings.vacationDays = v;
      save(); toast('Guardado.'); render();
    },
    'add-category': () => {
      const v = $('#new-category').value.trim();
      if (v && !state.categories.includes(v)) { state.categories.push(v); save(); render(); }
    },
    'del-category': () => { state.categories = state.categories.filter(c => c !== el.dataset.c); save(); render(); },
  };
  actions[a]?.();
});
document.addEventListener('change', e => {
  if (e.target.id === 'import-file' && e.target.files[0]) importFromFile(e.target.files[0]);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

save();
render();
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
