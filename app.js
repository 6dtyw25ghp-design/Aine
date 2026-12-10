import * as M from './model.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STORE_KEY = 'aine-data-v1';
const PREF_KEY = 'aine-prefs-v1';
const LEGACY_STORE_KEY = 'argent-data-v1';
const LEGACY_PREF_KEY = 'argent-prefs-v1';

const loadJSON = (...keys) => {
  for (const k of keys) {
    try { const raw = localStorage.getItem(k); if (raw) return JSON.parse(raw); } catch { /* prueba la siguiente clave */ }
  }
  return null;
};
let state = M.normalizeState(loadJSON(STORE_KEY, LEGACY_STORE_KEY));
let prefs = loadJSON(PREF_KEY, LEGACY_PREF_KEY) || {};
if (!['hoy','calendario','finanzas','ajustes'].includes(prefs.tab)) prefs.tab = 'hoy';
if (!['mes','semana'].includes(prefs.calView)) prefs.calView = 'mes';
let tab = prefs.tab || 'hoy';
let calView = prefs.calView || 'mes';
let calMonth = M.todayStr().slice(0, 7);
let finMonth = M.todayStr().slice(0, 7);
let chartSel = null;
let undoStack = [];

let saveWarned = false;
const save = () => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    localStorage.removeItem(LEGACY_STORE_KEY);
    return true;
  } catch {
    if (!saveWarned) { saveWarned = true; setTimeout(() => toast('No se ha podido guardar: almacenamiento lleno o no disponible.'), 0); }
    return false;
  }
};
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify({ tab, calView, calcOpen: prefs.calcOpen })); localStorage.removeItem(LEGACY_PREF_KEY); } catch { /* preferencias no críticas */ } };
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
  bolt: '<path d="M13 2.5 4.5 13.5H11L9.8 21.5 18.5 10H12z"/>',
  arrowDown: '<path d="M12 4v13M6 12l6 6 6-6"/>',
  arrowUp: '<path d="M12 20V7M6 12l6-6 6 6"/>',
  transfer: '<path d="M4 8h13M13.5 4.5 17 8l-3.5 3.5"/><path d="M20 16H7M10.5 12.5 7 16l3.5 3.5"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6V4h5v2M6.5 6.5l.8 13h9.4l.8-13"/><path d="M10 10.5v5M14 10.5v5"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  chevL: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  chevR: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  backspace: '<path d="M9 5.5h10a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 18.5H9L3.5 12z"/><path d="m11.5 9.5 5 5M16.5 9.5l-5 5"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M4.5 19.5h15"/>',
  upload: '<path d="M12 15V4M7 8.5l5-5 5 5"/><path d="M4.5 19.5h15"/>',
  trisquel: '<path d="M12 12c0-2.2 1.8-4 4-4a4 4 0 1 1-4 4Z"/><path d="M12 12c1.9 1.1 2.5 3.5 1.4 5.4a4 4 0 1 1-1.4-5.4Z"/><path d="M12 12c-1.9 1.1-4.3.5-5.4-1.4a4 4 0 1 1 5.4 1.4Z"/>',
};
const icon = name => `<svg class="svg-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;

function applyTheme() {
  const pref = state.settings.theme || 'dark';
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#000000' : '#f2f2f7';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

function toast(msg, undo) {
  const root = $('#toast-root');
  root.innerHTML = `<div class="toast"><span style="flex:1">${esc(msg)}</span>${undo ? '<button id="toast-undo">Deshacer</button>' : ''}</div>`;
  const node = root.firstChild;
  if (undo) $('#toast-undo').onclick = () => { undo(); root.innerHTML = ''; render(); };
  setTimeout(() => { if (root.firstChild === node) root.innerHTML = ''; }, 5200);
}
function snapshot() { return JSON.stringify(state); }
function withUndo(msg, fn) {
  const before = snapshot();
  fn();
  if (!save()) { state = JSON.parse(before); render(); return; }
  vibrate(); render();
  toast(msg, () => { state = JSON.parse(before); save(); });
}

// ---------- Hojas ----------
let sheetCleanup = null;
function openSheet(html, onMount, opts = {}) {
  closeSheet();
  const root = $('#sheet-root');
  let body = html, head = '';
  const m = html.match(/^\s*<h2>([\s\S]*?)<\/h2>/);
  if (m && !opts.context) {
    body = html.slice(m[0].length);
    head = `<div class="sheet-head"><h2>${m[1]}</h2>
      <button type="button" class="sheet-close" data-sheet-close aria-label="Cerrar">${icon('x')}</button></div>`;
  }
  document.body.classList.add('sheet-open');
  root.innerHTML = `<div class="scrim"></div><section class="sheet${opts.context ? ' context' : ''}" role="dialog" aria-modal="true" aria-label="${esc(m && !opts.context ? m[1].replace(/<[^>]+>/g, '') : 'Menú')}"><div class="grab"></div>${head}${body}</section>`;
  $('.scrim', root).onclick = closeSheet;
  const closeBtn = $('[data-sheet-close]', root);
  if (closeBtn) closeBtn.onclick = () => closeSheet();
  // Pie con divisor: envuelve el botón principal final si va suelto en la hoja.
  const sheetEl = $('.sheet', root);
  const primaries = [...sheetEl.children].filter(el => el.classList?.contains('btn') && !el.classList.contains('secondary') && !el.classList.contains('danger'));
  const lastBtn = primaries[primaries.length - 1];
  if (lastBtn && !opts.context) {
    const foot = document.createElement('div');
    foot.className = 'sheet-foot';
    lastBtn.replaceWith(foot); foot.appendChild(lastBtn);
    lastBtn.style.marginTop = '0';
  }
  const prevFocus = document.activeElement;
  const first = $('.sheet input, .sheet select, .sheet button', root);
  setTimeout(() => first?.focus({ preventScroll: true }), 60);
  history.pushState({ aineSheet: true }, '');
  const onPop = () => closeSheet(true);
  addEventListener('popstate', onPop);
  sheetCleanup = () => { removeEventListener('popstate', onPop); prevFocus?.focus?.({ preventScroll: true }); };
  sheetEl.querySelectorAll('.btn').forEach(b => b.addEventListener('click', ev => {
    if (b.dataset.busy) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    b.dataset.busy = '1'; setTimeout(() => delete b.dataset.busy, 600);
  }, true));
  onMount?.(sheetEl);
}
function closeSheet(fromPop = false) {
  const root = $('#sheet-root');
  if (!root.innerHTML) return;
  root.innerHTML = '';
  document.body.classList.remove('sheet-open');
  sheetCleanup?.(); sheetCleanup = null;
  if (!fromPop && history.state?.aineSheet) history.back();
}
const field = (label, inner) => {
  const id = inner.match(/id="([^"]+)"/)?.[1];
  return `<div class="field"><label${id ? ` for="${id}"` : ''}>${label}</label>${inner}</div>`;
};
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
  const pillW = () => Math.min(bar.clientWidth / TABS.length - 14, 72);
  const place = idx => {
    const w = bar.clientWidth / TABS.length, pw = Math.max(0, pillW());
    pill.style.width = `${pw}px`;
    pill.style.transform = `translateX(${idx * w + (w - pw) / 2 + 6}px)`;
  };
  pill.style.transition = 'none';
  place(activeIdx);
  requestAnimationFrame(() => requestAnimationFrame(() => { pill.style.transition = ''; }));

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
    const w = rect.width / TABS.length, pw = Math.max(0, Math.min(w - 14, 72));
    const x = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
    pill.style.width = `${pw}px`;
    const px = Math.min(Math.max(x - pw / 2, (w - pw) / 2), rect.width - w + (w - pw) / 2);
    pill.style.transform = `translateX(${px}px) scale(1.05)`;
    curIdx = indexAt(e.clientX);
    bar.querySelectorAll('.tab').forEach((el, i) => {
      el.classList.toggle('active', i === curIdx);
      el.classList.toggle('focused', i === curIdx && TABS[i].id === 'anadir');
    });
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
  const safe = actions.replace(/<button/g, '<button tabindex="-1" aria-hidden="true"');
  return `<div class="swipe"><div class="actions" aria-hidden="true">${safe}</div><div class="content">${inner}</div></div>`;
}
function bindSwipes(root) {
  root.querySelectorAll('.swipe').forEach(wrap => {
    const content = $('.content', wrap);
    const width = wrap.querySelectorAll('.actions button').length * 76;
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
      const open = dx < -width / 2;
      content.style.transform = `translateX(${open ? -width : 0}px)`;
      wrap.querySelector('.actions')?.setAttribute('aria-hidden', String(!open));
      wrap.querySelectorAll('.actions button').forEach(b => {
        b.tabIndex = open ? 0 : -1;
        if (open) b.removeAttribute('aria-hidden'); else b.setAttribute('aria-hidden', 'true');
      });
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

// ---------- Cabecera ----------
const TAB_TITLES = { hoy: 'Tu dinero', calendario: 'Calendario', finanzas: 'Finanzas', ajustes: 'Ajustes' };
function header(title, { dateLine = '', hoy = false, search = true } = {}) {
  return `<header class="top"><div>${dateLine ? `<p class="date-line">${esc(dateLine)}</p>` : ''}
    <h1${hoy ? ' class="hoy-title"' : ''}>${esc(title)}</h1></div>
    ${search ? `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>` : ''}</header>`;
}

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
  const dateLine = capFirst(fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' }));
  const bank = M.hoursBankMinutes(state);
  const dayClosed = state.bote.some(b => b.date === t) || todayShift?.type === 'trabajado';
  const balances = state.accounts.map(a => ({ a, bal: M.accountBalance(state, a) }));
  const posTotal = balances.reduce((sum, x) => sum + Math.max(0, x.bal), 0);
  const splitColors = ['var(--chart1)', 'var(--chart2)', 'var(--chart3)', 'var(--chart4)'];
  const [yy, mm, dd] = t.split('-').map(Number);
  const dim = M.daysInMonth(yy, mm);
  const monthPct = Math.round(dd / dim * 100);
  const onlyBote = ms.entra > 0 && ms.entra === ms.bote.totalCents;
  const flowMax = Math.max(1, ms.entra, ms.sale);
  const cmpText = cmp.pct !== null
    ? `${cmp.pct >= 0 ? '+' : '−'}${Math.abs(cmp.pct)} % frente al mes anterior a día ${cmp.day} (${M.fmtEUR(cmp.prevSpan.totalCents)})`
    : 'Sin comparación con el mes anterior todavía';

  if (!state.onboarded) {
    return `${header('Áine', { dateLine, hoy: true })}${onboardingCard()}`;
  }
  const flowBlock = `
    <div class="flow-row"><span class="flabel">Entra</span><span class="fvalue">${fmtSignedEUR(ms.entra, '+')}</span></div>
    <div class="flow-bar"><i style="width:${Math.round(ms.entra / flowMax * 100)}%;background:var(--chart1)"></i></div>
    <div class="flow-row"><span class="flabel">Sale</span><span class="fvalue">${fmtSignedEUR(ms.sale, '−')}</span></div>
    <div class="flow-bar"><i style="width:${Math.round(ms.sale / flowMax * 100)}%;background:var(--chart3)"></i></div>
    <div class="flow-row"><span class="flabel">Queda</span><span class="fvalue" style="font-size:18px;font-weight:800">${M.fmtEUR(ms.queda)}</span></div>
    <div class="month-progress"><i style="width:${monthPct}%"></i></div>
    <div class="muted small" style="margin-top:6px">Día ${dd}/${dim} · ${monthPct} % del mes</div>`;
  const boteBlock = `
    <div class="muted small">Bote de ${new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date(t + 'T12:00:00'))}</div>
    <div class="bote-big">${M.fmtEUR(ms.bote.totalCents)}</div>
    <div class="muted small" style="margin-top:4px">${ms.bote.days} días · ${yy}: ${M.fmtEUR(year.totalCents)}</div>
    <div class="muted small" style="margin-top:2px">${cmpText}</div>
    ${isFree ? '' : `<button class="btn secondary silver-text small-btn" style="margin-top:14px" data-action="bote-hoy">+ Bote de hoy</button>`}`;
  return `
  ${header('Tu dinero', { dateLine, hoy: true })}
  <section class="card compact">
    <div class="wealth-head"><span class="label">Tienes en total</span>
      <button class="go" data-action="goto" data-tab="finanzas">Finanzas ›</button></div>
    <div class="big">${M.fmtEUR(f.total)}</div>
    ${posTotal > 0 && balances.length > 1 ? `<div class="split-bar" aria-hidden="true">${balances.map((x, i) =>
      `<i style="width:${Math.max(0, x.bal) / posTotal * 100}%;background:${splitColors[i % splitColors.length]}"></i>`).join('')}</div>` : ''}
    ${balances.map((x, i) => `<button class="balance-row" data-action="adjust" data-id="${esc(x.a.id)}">
      <span class="dot8" style="background:${splitColors[i % splitColors.length]}"></span>
      <span class="bname">${esc(x.a.name)}</span>
      ${x.a.confirmed ? '' : '<span class="unfixed">sin fijar</span>'}
      <span class="bamount">${M.fmtEUR(x.bal)}</span></button>`).join('')}
    <div class="spend-block">
      <div class="spend-line">Puedes gastar <strong>${M.fmtEUR(f.puedesGastar)}</strong> hasta fin de mes · ${M.fmtEUR(f.perDay)}/día contando hoy</div>
      <div class="close-line">Cierre previsto: ~${M.fmtEUR(f.cierre)}</div>
      <details class="calc" ${prefs.calcOpen ? 'open' : ''} id="calc-details">
        <summary>Cómo se calcula <span class="chev" aria-hidden="true">›</span></summary>
        <p class="muted small" style="margin:4px 0 0;line-height:1.55">Tu total (${M.fmtEUR(f.total)}) menos los pagos
        pendientes de este mes (${M.fmtEUR(f.pendingCents)}, incluidos los vencidos y los de hoy) da lo que puedes gastar.
        El cierre suma el bote estimado de tus turnos previstos (${M.fmtEUR(f.projectedBote)}).
        Sin contar la nómina: cada mes cobras una cantidad distinta.</p>
      </details>
    </div>
  </section>
  ${pend.length ? `<section class="card" style="padding:16px 10px">
    <div class="pending-head" style="padding:0 10px"><h2>Pendientes</h2>
      <span class="count">${pend.length} sin resolver</span></div>
    ${pend.slice(0, 5).map((p, i) =>
    `<button class="row" data-action="pending" data-i="${i}"><span class="dot8" style="background:var(--danger)"></span>
     <span class="grow"><span class="title">${esc(p.text)}</span><br>
     <span class="detail">${capFirst(fmtDate(p.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
     <span class="chev" aria-hidden="true">›</span></button>`).join('')}</section>` : ''}
  <section class="card compact"><div class="pending-head"><h2>Tu semana</h2>
      <span class="count">${fmtDate(monday, { day: 'numeric', month: 'short' })} – ${fmtDate(M.addDays(monday, 6), { day: 'numeric', month: 'short' })}</span></div>
    <div class="week-strip">${week.map(d => dayCell(d, true)).join('')}</div>
    <div class="week-foot">
      <span class="bolsa">Bolsa <strong>${M.fmtHours(bank)}</strong>${bank < 0 ? ' · debes tiempo' : bank > 0 ? ' · te deben tiempo' : ' · estás a cero'}</span>
      ${dayClosed
        ? `<button class="btn secondary" data-action="open-day">Abrir el día</button>`
        : `<button class="btn" data-action="close-day">Cerrar el día</button>`}
    </div>
  </section>
  <section class="card"><h2>Lo próximo</h2>
    <button class="next-row" data-action="goto" data-tab="finanzas">
      <span class="nicon">${icon('clock')}</span>
      <span class="grow" style="flex:1;min-width:0"><span class="title" style="font-size:14px;font-weight:600">${nextPay ? esc(nextPay.name) : 'Sin pagos pendientes'}</span><br>
      <span class="detail" style="color:var(--dim);font-size:12px">${nextPay ? `Pago · ${capFirst(fmtDate(nextPay.date, { weekday: 'long', day: 'numeric', month: 'long' }))}` : 'Nada a la vista'}</span></span>
      <span class="amount" style="font-size:16px">${nextPay ? '−' + M.fmtEUR(nextPay.amountCents) : ''}</span></button>
    <button class="next-row" data-action="goto" data-tab="calendario">
      <span class="nicon">${icon('calendar')}</span>
      <span class="grow" style="flex:1;min-width:0"><span class="title" style="font-size:14px;font-weight:600">${nextShift ? (nextShift.type === 'previsto' ? 'Turno previsto' : 'Turno') : 'Sin turnos apuntados'}</span><br>
      <span class="detail" style="color:var(--dim);font-size:12px">${nextShift ? `${capFirst(fmtDate(nextShift.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${nextShift.start ? ` · ${nextShift.start}–${nextShift.end}` : ''}` : 'Apunta el próximo desde Añadir'}</span></span>
      <span class="chev" aria-hidden="true">›</span></button>
  </section>
  ${onlyBote
    ? `<section class="card"><h2>El mes · ${monthName(t.slice(0, 7))}</h2>${flowBlock}
        <div style="border-top:1px solid var(--hairline);margin-top:16px;padding-top:14px">${boteBlock}</div></section>`
    : `<div class="grid2-cards">
        <section class="card"><h2 style="font-size:16px">El mes</h2>${flowBlock}</section>
        <section class="card"><h2 style="font-size:16px">Bote</h2>${boteBlock}</section>
      </div>`}`;
}
function onboardingCard() {
  return `<section class="card welcome">
    <div class="welcome-mark" aria-hidden="true">${icon('trisquel')}</div>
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
  let mark = '';
  if (sh?.start) mark = `${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h`;
  else if (type === 'libre') mark = 'Libre';
  else if (type === 'vacaciones') mark = 'Vacac.';
  else if (type === 'baja') mark = 'Baja';
  else if (type === 'festivo') mark = 'Festivo';
  else if (type === 'previsto') mark = 'Prev.';
  else if (type === 'trabajado') mark = 'Trab.';
  const amount = bote
    ? (bote.status === 'pendiente' ? 'pend.' : M.fmtEUR(bote.amountCents))
    : '';
  const weekdayLetter = ['D', 'L', 'M', 'X', 'J', 'V', 'S'][new Date(date + 'T12:00:00').getDay()];
  return `<button class="day ${type || ''} ${isToday ? 'today' : ''} ${out ? 'out' : ''}" data-action="day" data-date="${date}"
    aria-label="${fmtDate(date)}${type ? ', ' + TYPE_LABEL[type] : ''}${isToday ? ', hoy' : ''}">
    ${strip ? `<span class="weekday-letter" aria-hidden="true">${weekdayLetter}</span>` : ''}
    <span class="num">${Number(date.slice(8, 10))}</span>
    ${strip
      ? (amount || mark ? `<span class="meta amt">${esc(amount || mark)}</span>` : '<span class="meta dot-only">·</span>')
      : `${mark ? `<span class="meta">${esc(mark)}</span>` : ''}
         ${amount ? `<span class="meta amt">${esc(amount)}</span>` : (mark ? '' : '<span class="meta dot-only">·</span>')}`}
  </button>`;
}

// ---------- Calendario ----------
const LEGEND = [
  ['trabajado', 'Trabajado', 'var(--p-trab)'], ['previsto', 'Previsto', 'var(--p-prev)'],
  ['libre', 'Día libre', 'var(--p-libre)'], ['vacaciones', 'Vacaciones', 'var(--p-vac)'],
  ['baja', 'Baja', 'var(--p-baja)'], ['festivo', 'Festivo', 'var(--p-fest)'],
];
function monthNav(actionPrefix, period, isCurrent) {
  return `<div class="month-nav${actionPrefix === 'fin-' ? ' standalone' : ''}">
    <button class="nav-btn" data-action="${actionPrefix}month" data-d="-1" aria-label="Mes anterior">${icon('chevL')}</button>
    <button class="title" data-action="${actionPrefix}month-jump">${monthName(period)} <span class="chev" aria-hidden="true">›</span></button>
    <button class="nav-btn" data-action="${actionPrefix}month" data-d="1" aria-label="Mes siguiente">${icon('chevR')}</button>
    <button class="today-btn ${isCurrent ? '' : 'away'}" data-action="${actionPrefix}today">Hoy</button>
  </div>`;
}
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
  const monthBote = M.boteInRange(state, first, `${calMonth}-${String(M.daysInMonth(y, m)).padStart(2, '0')}`);
  const workedDays = state.shifts.filter(s => s.type === 'trabajado' && s.date.startsWith(calMonth)).length;
  const year = M.yearStats(state, y);
  const sel = chartSel && chartSel.startsWith(String(y)) ? chartSel : (isCurrent ? calMonth : null);
  const selMonth = year.months.find(x => x.period === sel);
  const weeks = isCurrent ? weekBars() : null;
  const wdNames = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
  const cmp = M.sameSpanComparison(state);
  const chartMax = Math.max(1, ...year.months.map(x => x.totalCents));

  let main = '';
  if (calView === 'mes') {
    main = `<section class="card" style="padding:16px">
      ${monthNav('', calMonth, isCurrent)}
      <div class="weekdays">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cal" id="cal-grid">${cells.map(d => dayCell(d)).join('')}</div>
      <div class="legend">
        ${LEGEND.map(([key, label, bg]) => `<span><i class="dot ${key === 'previsto' ? 'previsto' : ''}" style="background:${bg}"></i>${label}</span>`).join('')}
        <span><i class="dot today-dot"></i>Hoy</span>
      </div>
    </section>`;
  } else {
    const monday = M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7));
    const base = isCurrent ? monday : M.addDays(first, -startOffset);
    const rows = Array.from({ length: 7 }, (_, i) => {
      const d = M.addDays(base, i);
      const type = dayType(d);
      const sh = state.shifts.find(s => s.date === d);
      const bote = state.bote.find(b => b.date === d);
      const impact = sh ? M.shiftImpact(state, sh) : 0;
      const mini = sh?.start ? miniLine(sh) : '';
      return `<button class="week-row ${type || ''} ${d === today() ? 'today' : ''}" data-action="day" data-date="${d}">
        <span class="wr-main"><span class="wr-title">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric' }))}</span>${d === today() ? ' · hoy' : ''}
        <br><span class="wr-detail">${sh?.start ? `${TYPE_LABEL[type]} ${sh.start}–${sh.end} · ${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h` : (type ? TYPE_LABEL[type] : 'Sin apuntar')}${M.HOLIDAYS_2027[d] ? ' · ' + esc(M.HOLIDAYS_2027[d]) : ''}</span>${mini}</span>
        <span class="wr-side">${bote && bote.status !== 'pendiente' ? `<span class="amount" style="font-size:16px">${M.fmtEUR(bote.amountCents)}</span><br>` : ''}
        ${sh?.type === 'trabajado' && sh.start ? `<span class="wr-impact">${M.fmtHours(impact)}</span><br><span class="wr-impact-label">bolsa</span>` : ''}</span></button>`;
    }).join('');
    const weekBote = M.boteInRange(state, base, M.addDays(base, 6));
    main = `<section class="card" style="padding:16px">${monthNav('', calMonth, isCurrent)}${rows}
      <div class="week-foot"><span class="bolsa">Semana: <strong>${M.fmtEUR(weekBote.totalCents)}</strong> de bote en ${weekBote.days} días</span></div>
      <button class="btn secondary silver-text" style="min-height:48px;margin-top:12px" data-action="copy-week" data-base="${base}">Copiar semana a la siguiente</button>
    </section>`;
  }

  const monthShifts = state.shifts.filter(s => s.date.startsWith(calMonth)).sort((a, b) => a.date.localeCompare(b.date));
  const monthBotes = state.bote.filter(b => b.date.startsWith(calMonth)).sort((a, b) => a.date.localeCompare(b.date));
  const horaRows = [...state.hora].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 24);
  const fold = (title, count, rowsHtml, emptyText) => `<details class="fold">
    <summary>${title}<span class="fold-count">${count}</span><span class="chev" aria-hidden="true">›</span></summary>
    <div class="fold-body">${rowsHtml || `<div class="fold-empty">${emptyText}</div>`}</div></details>`;

  return `
  ${header('Calendario')}
  <div class="segmented">
    <button data-action="calview" data-v="mes" class="${calView === 'mes' ? 'active' : ''}">Mes</button>
    <button data-action="calview" data-v="semana" class="${calView === 'semana' ? 'active' : ''}">Semana</button>
  </div>
  ${main}
  ${festivos.length ? `<section class="card list-card">
    <h2 style="padding:12px 12px 0">Festivos de Benidorm</h2>
    ${festivos.map(([d, n]) => `<button class="row" data-action="day" data-date="${d}">
      <span class="dot8" style="background:var(--p-fest-d)"></span>
      <span class="grow"><span class="title lg">${esc(n)}</span><br>
      <span class="detail lg">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
      <span class="chev" aria-hidden="true">›</span></button>`).join('')}
  </section>` : ''}
  <div class="mini-stats">
    <section class="card"><div class="label">Trabajados</div><div class="value">${workedDays}</div>
      <div class="muted small">en ${new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date(first + 'T12:00:00'))}</div></section>
    <section class="card"><div class="label">Bote del mes</div><div class="value">${M.fmtEUR(monthBote.totalCents)}</div>
      <div class="muted small">${monthBote.days} días</div></section>
    <section class="card"><div class="label">Vacaciones ${vacYear}</div><div class="value">${vacUsed}/${state.settings.vacationDays}</div>
      <div class="muted small">días usados</div></section>
  </div>
  <p class="history-line">En ${y} llevas <strong>${M.fmtEUR(year.totalCents)}</strong> de bote en ${year.days} días${year.days ? `, a <strong>${M.fmtEUR(Math.round(year.avgCents))}</strong> de media por día trabajado` : ''}.</p>
  <section class="card">
    <div class="chart-head"><h2>El bote por meses</h2><span class="chart-total">${y} · ${M.fmtEUR(year.totalCents)}</span></div>
    <div class="bars">${year.months.map(mo => {
      const h = Math.max(2, Math.round(mo.totalCents / chartMax * 100));
      const cls = mo.period === sel ? 'selected' : mo.period === today().slice(0, 7) ? 'current' : '';
      return `<button class="bar-col ${mo.period === sel ? 'selected' : ''}" data-action="chart-month" data-period="${mo.period}" aria-label="${esc(monthName(mo.period))}: ${M.fmtEUR(mo.totalCents)}">
        <span class="bar-track"><span class="bar ${cls}" style="height:${h}%"></span></span>
        <span class="lab">${new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(mo.period + '-15T12:00:00')).replace('.', '')}</span></button>`;
    }).join('')}</div>
    <p class="chart-foot">${selMonth
      ? `<strong>${capFirst(monthName(selMonth.period))}</strong>: ${selMonth.days ? `${M.fmtEUR(selMonth.totalCents)} en ${selMonth.days} días · media ${M.fmtEUR(Math.round(selMonth.totalCents / selMonth.days))}` : 'sin bote apuntado.'}${selMonth.period === today().slice(0, 7) && cmp.pct !== null ? ` Comparación justa, mismo tramo: ${cmp.pct >= 0 ? '+' : '−'}${Math.abs(cmp.pct)} % frente al mes anterior a día ${cmp.day}.` : ''}`
      : 'Toca un mes para verlo.'}</p>
  </section>
  ${weeks ? `<section class="card">
    <div class="chart-head"><h2>El bote por semanas</h2><span class="chart-total">${capFirst(monthName(today().slice(0, 7)))}</span></div>
    <div class="bars weeks">${weeks.map(w => {
      const max = Math.max(1, ...weeks.map(x => x.totalCents));
      return `<div class="bar-col"><span class="bar-value">${w.totalCents ? M.fmtEURCell(w.totalCents) : '·'}</span>
        <span class="bar-track"><span class="bar ${w.current ? 'current' : ''}" style="height:${Math.max(2, Math.round(w.totalCents / max * 100))}%"></span></span>
        <span class="lab">${w.label}</span></div>`;
    }).join('')}</div></section>` : ''}
  <section class="card"><h2>El año en cifras</h2>
    ${year.days ? `<div class="grid2">
      <div class="stat"><div class="label">Total de ${y}</div><div class="value xl">${M.fmtEUR(year.totalCents)}</div></div>
      <div class="stat"><div class="label">Media por día trabajado</div><div class="value xl">${M.fmtEUR(Math.round(year.avgCents))}</div>
        <div class="muted small">${year.days} días con bote</div></div>
      <div class="stat"><div class="label">Mejor día</div><div class="value xl">${M.fmtEUR(year.best.amountCents)}</div>
        <button class="muted small" data-action="day" data-date="${year.best.date}" style="padding:0;min-height:44px;text-align:left">${capFirst(fmtDate(year.best.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ver el día</button></div>
      <div class="stat"><div class="label">Tu mejor día de la semana</div>
        <div class="value xl">${year.bestWeekday ? capFirst(wdNames[year.bestWeekday.weekday]) : '—'}</div>
        <div class="muted small">${year.bestWeekday ? `media de ${M.fmtEUR(Math.round(year.bestWeekday.avg))} en ${year.bestWeekday.days} días` : ''}</div></div>
    </div>` : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('calendar')}</span></div>
      <p class="empty-title">Sin bote en ${y} todavía</p><p>Apunta el primer bote y aquí verás tu año.</p>
      <button class="btn" data-action="bote-hoy">Apuntar bote</button></div>`}
  </section>
  <section class="card bolsa-card">
    <div class="bolsa-head"><h2>Bolsa de horas</h2><div class="bolsa-saldo">${M.fmtHours(bank)}</div></div>
    <div class="bolsa-lines">
      ${bank < 0 ? 'Debes tiempo a la empresa.' : bank > 0 ? 'La empresa te debe tiempo.' : 'Estás a cero.'}<br>
      Saldo a ${fmtDate(today())} · jornada de referencia ${(state.settings.workdayMinutes / 60).toString().replace('.', ',')} h/día.<br>
      Vacaciones en ${vacYear}: ${vacUsed} de ${state.settings.vacationDays} días usados.
    </div>
    <div class="btn-row" style="margin-top:14px">
      <button class="btn secondary small-btn" data-action="hora-adjust">Ajustar bolsa</button>
      <button class="btn secondary small-btn" data-action="vac-range">Vacaciones por rango</button>
    </div>
  </section>
  ${fold('Turnos', `${monthShifts.length} en el mes`, monthShifts.map(sh =>
    `<button class="row" data-action="day" data-date="${sh.date}">
      <span class="dot8" style="background:var(--p-${{ trabajado: 'trab', libre: 'libre', vacaciones: 'vac', baja: 'baja', festivo: 'fest', previsto: 'prev' }[sh.type] || 'prev'}-d)"></span>
      <span class="grow"><span class="title lg">${TYPE_LABEL[sh.type]}</span><br>
      <span class="detail lg">${capFirst(fmtDate(sh.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${sh.start ? ` · ${sh.start}–${sh.end}` : ''}</span></span>
      <span class="chev" aria-hidden="true">›</span></button>`).join(''), 'Sin turnos este mes.')}
  ${fold('Bote', `${monthBotes.length} en el mes`, monthBotes.map(b =>
    `<button class="row" data-action="day" data-date="${b.date}">
      <span class="grow"><span class="title lg">${capFirst(fmtDate(b.date, { weekday: 'long', day: 'numeric' }))}</span><br>
      <span class="detail lg">${b.status === 'pendiente' ? 'Pendiente de cobrar' : 'Cobrado · en Efectivo'}</span></span>
      <span class="amount">${M.fmtEUR(b.amountCents)}</span></button>`).join(''), 'Sin bote este mes.')}
  ${fold('Ajustes de bolsa', `${horaRows.length} apuntados`, horaRows.map(h =>
    `<div class="row"><span class="grow"><span class="title lg">${esc(h.note || 'Ajuste')}</span><br>
      <span class="detail lg">${capFirst(fmtDate(h.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
      <span class="amount">${M.fmtHours(h.minutes)}</span></div>`).join(''), 'Sin ajustes de bolsa.')}
  `;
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
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) { calMonth = v; closeSheet(); render(); }
    };
    sheet.querySelectorAll('[data-year]').forEach(b => b.onclick = () => {
      calMonth = `${b.dataset.year}-${calMonth.slice(5, 7)}`; closeSheet(); render();
    });
  });
}

// ---------- Finanzas ----------
function paymentRow(p) {
  const statusPill = p.status === 'pagado' ? '<span class="pill ok">Apuntado ✓</span>'
    : p.status === 'vencido' ? '<span class="pill bad">Vencido</span>'
    : p.status === 'hoy' ? '<span class="pill warn">Vence hoy</span>' : '<span class="pill">Pendiente</span>';
  const inner = `<div class="row"><span class="grow">
      <span class="title lg">${esc(p.name)}</span><br>
      <span class="detail lg">${capFirst(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${p.type === 'recurring' ? 'Pago fijo' : 'Fecha exacta'}</span></span>
    ${statusPill}<span class="amount">${p.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(p.amountCents)}</span></div>`;
  const actions = p.status === 'pagado'
    ? `<button data-action="unpay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">Deshacer</button>`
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
  const upcoming = payments.filter(p => p.status !== 'pagado');
  const done = payments.filter(p => p.status === 'pagado');
  const cuotas = state.scheduled.filter(p => !p.paidMovementId && p.kind !== 'ingreso');
  const cuotasTotal = cuotas.reduce((sum, p) => sum + p.amountCents, 0);
  const isCurrent = finMonth === today().slice(0, 7);
  const flowMax = Math.max(1, ms.entra, ms.sale);
  const monthLabel = new Intl.DateTimeFormat('es-ES', { month: 'long' })
    .format(new Date(finMonth + '-15T12:00:00'));
  return `
  ${header('Finanzas')}
  <h2 class="section-title" style="margin-top:0">Dinero</h2>
  ${monthNav('fin-', finMonth, isCurrent)}
  <section class="card fin-summary">
    <h3>El mes de ${monthLabel}, en claro</h3>
    <div class="flow-row"><span class="flabel">Entra</span><span class="fvalue">${fmtSignedEUR(ms.entra, '+')}</span></div>
    <div class="flow-bar"><i style="width:${Math.round(ms.entra / flowMax * 100)}%;background:var(--chart1)"></i></div>
    <div class="muted small" style="margin-top:5px">${ms.bote.days ? `Incluye ${M.fmtEUR(ms.bote.totalCents)} de bote en ${ms.bote.days} días.` : 'Sin bote este mes.'}</div>
    <div class="flow-row"><span class="flabel">Sale</span><span class="fvalue">${fmtSignedEUR(ms.sale, '−')}</span></div>
    <div class="flow-bar"><i style="width:${Math.round(ms.sale / flowMax * 100)}%;background:var(--chart3)"></i></div>
    <div class="queda-row"><span class="flabel">Queda</span><span class="fvalue">${M.fmtEUR(ms.queda)}</span></div>
  </section>
  <section class="card">
    <h3>Entre todas tus cuentas</h3>
    <div class="big fin">${M.fmtEUR(M.totalBalance(state))}</div>
    <div style="margin-top:16px">${state.accounts.map(a => `<button class="account-row" data-action="adjust" data-id="${esc(a.id)}">
      <span class="aname">${esc(a.name)}${a.confirmed ? '' : ' <span class="unfixed" style="color:var(--amber);font-size:12px;font-weight:600">sin fijar</span>'}</span>
      <span class="abal">${M.fmtEUR(M.accountBalance(state, a))}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}
    <button class="add-account" data-action="add-account">+ Otra cuenta</button></div>
  </section>
  <div class="quick-actions">
    <button data-action="quick-gasto">${icon('arrowUp')}Gasto</button>
    <button data-action="quick-ingreso">${icon('arrowDown')}Ingreso</button>
    <button data-action="transfer">${icon('transfer')}Mover</button>
  </div>
  <h2 class="section-title" style="font-size:18px">Movimientos</h2>
  <section class="card list-card">
    ${movements.length ? movements.map(m => swipeRow(
      `<button class="row" data-action="movement" data-id="${esc(m.id)}"><span class="grow">
         <span class="title lg">${esc(m.note || m.category)}</span><br>
         <span class="detail lg">${capFirst(fmtDate(m.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(m.category)} · ${esc(state.accounts.find(a => a.id === m.accountId)?.name || '')}</span></span>
       <span class="amount ${m.kind === 'gasto' ? 'neg' : 'pos'}">${m.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(m.amountCents)}</span></button>`,
      `<button data-action="movement" data-id="${esc(m.id)}">Editar</button>
       <button class="del" data-action="delete-movement" data-id="${esc(m.id)}">Borrar</button>`)).join('')
    : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('wallet')}</span></div>
       <p class="empty-title">Sin movimientos este mes</p>
       <p>${ms.bote.days ? `Aunque sí hay bote: ${M.fmtEUR(ms.bote.totalCents)} en ${ms.bote.days} días.` : 'Apunta el primer gasto o ingreso.'}</p>
       <button class="btn" data-action="add-movement">Apuntar movimiento</button></div>`}
  </section>
  <h2 class="section-title">Pagos</h2>
  <p class="section-hint">Desliza una fila para apuntar, editar o borrar.</p>
  <section class="card list-card">
    ${payments.length || state.recurring.length ? `
    <div class="pay-group-title">Próximos pagos</div>
    ${upcoming.length ? upcoming.map(paymentRow).join('')
      : '<div class="fold-empty" style="color:var(--dim);font-size:14px;padding:12px;text-align:center">Nada pendiente este mes.</div>'}
    ${done.length ? `<div class="pay-group-title">Ya apuntados</div>${done.map(paymentRow).join('')}` : ''}
    ${state.recurring.length ? `<div class="pay-group-title">Con fecha fija</div>
      ${[...state.recurring].sort((a, b) => a.day - b.day).map(r =>
      `<button class="row" data-action="edit-payment" data-type="recurring" data-id="${esc(r.id)}">
        <span class="grow"><span class="title lg">${esc(r.name)}</span><br>
        <span class="detail lg">Día ${r.day} de cada mes${r.endDate ? ` · hasta el ${fmtDate(r.endDate)}` : ''}</span></span>
        <span class="amount">${r.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(r.amountCents)}</span>
        <span class="chev" aria-hidden="true">›</span></button>`).join('')}` : ''}
    ${cuotas.length ? `<div class="totals-line"><span>Cuotas con fecha exacta pendientes (${cuotas.length})</span>
      <strong>${M.fmtEUR(cuotasTotal)}</strong></div>` : ''}`
    : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('clock')}</span></div>
       <p class="empty-title">Sin pagos este mes</p><p>Añade un pago fijo y Áine te lo recordará aquí.</p>
       <button class="btn" data-action="add-recurring">Añadir pago fijo</button></div>`}
    <div class="btn-row" style="margin:12px 8px 8px">
      <button class="btn secondary small-btn" data-action="add-recurring">+ Pago fijo</button>
      <button class="btn secondary small-btn" data-action="add-scheduled">+ Fecha exacta</button>
    </div>
  </section>`;
}

// ---------- Ajustes ----------
let catKind = 'gasto';
function renderAjustes() {
  const s = state.settings;
  const lastExport = localStorage.getItem('aine-last-export') || localStorage.getItem('argent-last-export');
  const stale = !lastExport || (Date.now() - Number(lastExport)) > 30 * 864e5;
  return `
  ${header('Ajustes', { search: false })}
  <section class="card settings-card"><h2>Apariencia</h2>
    <p class="desc">Oscuro es el modo principal de Áine; el claro queda a un toque.</p>
    <div class="segmented" style="grid-template-columns:repeat(3,1fr);margin:0">
      ${[['dark', 'Oscuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([v, l]) =>
        `<button data-action="theme" data-v="${v}" class="${s.theme === v ? 'active' : ''}">${l}</button>`).join('')}
    </div>
    <div class="row plain" style="margin-top:8px"><span class="grow"><span class="title lg">Vibración suave</span><br>
      <span class="detail lg">Al apuntar bote o confirmar turno</span></span>
      <button class="switch ${s.vibration ? 'on' : ''}" data-action="vibration" aria-label="Vibración suave" aria-pressed="${!!s.vibration}"></button></div>
  </section>
  <section class="card settings-card"><h2>Calendario laboral</h2>
    <p class="desc">Tu jornada de referencia marca cuánto suma o resta cada turno en la bolsa.</p>
    ${field('Jornada de referencia', `<span class="suffix-wrap" style="display:block"><input id="set-work" inputmode="decimal" value="${(s.workdayMinutes / 60).toString().replace('.', ',')}"><span class="suffix">h/día</span></span>`)}
    ${field('Vacaciones al año', `<span class="suffix-wrap" style="display:block"><input id="set-vac" inputmode="numeric" value="${s.vacationDays}"><span class="suffix">días</span></span>`)}
  </section>
  <section class="card settings-card"><h2>Dinero</h2>
    <p class="desc">Toca una cuenta para fijar su saldo real. El salario es solo una referencia: la previsión nunca cuenta una nómina media.</p>
    ${state.accounts.map(a => `<button class="row plain" data-action="adjust" data-id="${esc(a.id)}">
      <span class="grow"><span class="title lg">${esc(a.name)}</span><br>
      <span class="detail lg">${a.openingDate ? `Saldo de partida desde el ${fmtDate(a.openingDate)}` : 'Sin fijar'}</span></span>
      <span class="amount">${M.fmtEUR(M.accountBalance(state, a))}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}
    <div style="margin-top:14px">
    ${field('Salario (opcional)', `<span class="suffix-wrap" style="display:block"><input id="set-salary" inputmode="decimal" placeholder="Sin fijar" value="${s.salaryCents ? (s.salaryCents / 100).toFixed(2).replace('.', ',') : ''}"><span class="suffix">€/mes</span></span>
      <div class="help">Solo como referencia tuya. Cada mes cobras una cantidad distinta, así que no entra en la previsión.</div>`)}
    </div>
    <div class="row plain"><span class="grow"><span class="title lg">El bote cuenta como ingreso</span><br>
      <span class="detail lg">Suma en el resumen del mes y entra en Efectivo</span></span>
      <button class="switch ${s.boteIncome ? 'on' : ''}" data-action="bote-income" aria-label="El bote cuenta como ingreso" aria-pressed="${!!s.boteIncome}"></button></div>
    <button class="btn" style="margin-top:14px" data-action="save-settings">Guardar ajustes</button>
  </section>
  <section class="card settings-card"><h2>Categorías</h2>
    <p class="desc">Las que usas al apuntar gastos e ingresos.</p>
    <div class="segmented" style="margin-bottom:12px">
      <button data-action="cat-kind" data-v="gasto" class="${catKind === 'gasto' ? 'active' : ''}">Gasto</button>
      <button data-action="cat-kind" data-v="ingreso" class="${catKind === 'ingreso' ? 'active' : ''}">Ingreso</button>
    </div>
    <div class="chips">${state.categories.map(c =>
      `<span class="chip">${esc(c)}<button class="chip-del" data-action="del-category" data-c="${esc(c)}" aria-label="Borrar ${esc(c)}">${icon('trash')}</button></span>`).join('')}</div>
    <div class="btn-row" style="margin-top:14px">
      <input id="new-category" class="text-input" placeholder="Nueva categoría de ${catKind}">
      <button class="btn secondary" style="flex:none;width:auto;min-height:52px" data-action="add-category">Añadir</button>
    </div>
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
    <button class="btn secondary" data-action="restore-auto" style="margin-top:10px">Restaurar copia automática previa</button>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
  </section>
  <p class="footer-counts">${state.movements.length} movimientos · ${state.bote.length} días de bote · ${state.shifts.length} días marcados<br>
  Áine guarda tus datos solo en este dispositivo.</p>`;
}

// ---------- Hojas de acción ----------
function openAddMenu() {
  const item = (action, ico, label, detail) => `<button class="menu-item" data-menu="${action}">
    <span class="ico">${icon(ico)}</span><span class="grow">${label}<br><span class="menu-detail">${detail}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
  openSheet(`<h2>¿Qué apuntas?</h2>
    <button class="add-hero" data-menu="close-day"><span class="ico">${icon('bolt')}</span>
      <span class="grow">Cerrar el día<br><span class="menu-detail">Turno, bote y gasto en un paso</span></span>
      <span class="chev" aria-hidden="true" style="color:inherit">›</span></button>
    ${item('bote', 'euro', 'Bote de hoy', 'Entra en Efectivo')}
    ${item('shift', 'calendar', 'Turno', 'Trabajado, libre, vacaciones…')}
    ${item('gasto', 'arrowUp', 'Gasto', 'Sale de una cuenta')}
    ${item('ingreso', 'arrowDown', 'Ingreso', 'Entra en una cuenta')}
    ${item('transfer', 'transfer', 'Transferencia', 'Mover entre tus cuentas')}
    ${item('hora', 'clock', 'Ajuste de bolsa', 'Horas a favor o que debes')}`, sheet => {
    sheet.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => {
      closeSheet();
      setTimeout(() => ({
        'close-day': () => openCloseDay(today()),
        bote: () => openBoteSheet(today()),
        shift: () => openShiftSheet(today()),
        gasto: () => openMovementSheet(null, 'gasto'),
        ingreso: () => openMovementSheet(null, 'ingreso'),
        transfer: () => openTransferSheet(),
        hora: () => openHoraAdjust(),
      })[b.dataset.menu](), 60);
    });
  });
}
function openHoraAdjust() {
  openSheet(`<h2>Ajustar bolsa</h2>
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
  });
}
function openTransferSheet() {
  const [first, second] = state.accounts;
  openSheet(`<h2>Mover dinero</h2>
    ${field('Desde', `<select id="t-from">${accountOptions(first?.id)}</select>`)}
    ${field('Hasta', `<select id="t-to">${accountOptions(second?.id || first?.id)}</select>`)}
    ${field('Importe (€)', `<input id="t-amount" inputmode="decimal" placeholder="0,00">`)}
    ${field('Fecha', `<input type="date" id="t-date" value="${today()}">`)}
    <button class="btn" id="t-save">Mover</button>`, sheet => {
    $('#t-save', sheet).onclick = () => {
      const from = $('#t-from', sheet).value, to = $('#t-to', sheet).value;
      const cents = M.parseEUR($('#t-amount', sheet).value);
      const date = $('#t-date', sheet).value;
      if (from === to) { toast('Elige dos cuentas distintas.'); return; }
      if (!M.isDateStr(date) || !(cents > 0)) { toast('Revisa la fecha y el importe.'); return; }
      const nameOf = id => state.accounts.find(a => a.id === id)?.name || '';
      withUndo('Dinero movido.', () => {
        const linkId = M.uid();
        state.movements.push(
          { id: M.uid(), date, kind: 'gasto', amountCents: cents, accountId: from, category: 'Transferencia', note: `Transferencia a ${nameOf(to)}`, link: { type: 'transfer', id: linkId } },
          { id: M.uid(), date, kind: 'ingreso', amountCents: cents, accountId: to, category: 'Transferencia', note: `Transferencia de ${nameOf(from)}`, link: { type: 'transfer', id: linkId } },
        );
      });
      closeSheet();
    };
  });
}
function openAddAccount() {
  openSheet(`<h2>Otra cuenta</h2>
    ${field('Nombre', `<input id="ac-name" placeholder="Ahorro, otra tarjeta…">`)}
    ${field('Saldo de hoy (€)', `<input id="ac-amount" inputmode="decimal" placeholder="0,00">`)}
    <button class="btn" id="ac-save">Añadir cuenta</button>`, sheet => {
    $('#ac-save', sheet).onclick = () => {
      const name = $('#ac-name', sheet).value.trim();
      const cents = M.parseEUR($('#ac-amount', sheet).value);
      if (!name) { toast('Ponle un nombre a la cuenta.'); return; }
      withUndo('Cuenta añadida.', () => state.accounts.push({
        id: M.uid(), name, type: 'otra',
        openingCents: cents || 0, openingDate: cents === null ? null : today(),
        confirmed: cents !== null,
      }));
      closeSheet();
    };
  });
}
function openBoteSheet(date) {
  const existing = state.bote.find(b => b.date === date);
  let text = existing ? (existing.amountCents / 100).toFixed(2).replace('.', ',') : '';
  let pending = existing?.status === 'pendiente';
  openSheet(`<h2>Bote</h2>
    <div class="amount-display"><span class="amt" id="b-display">${text || '0'}</span><span class="eur">€</span></div>
    <div class="quick-amounts">${[25, 40, 45, 50, 60, 75].map(v =>
      `<button data-quick="${v}">${v} €</button>`).join('')}</div>
    <div class="keypad" id="b-keypad">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'].map(k =>
        `<button data-key="${k}" aria-label="${k === 'del' ? 'Borrar' : k}">${k === 'del' ? icon('backspace') : k}</button>`).join('')}
    </div>
    ${field('Fecha', `<input type="date" id="b-date" value="${date}">`)}
    <div class="row plain"><span class="grow"><span class="title lg">Pendiente de cobrar</span><br>
      <span class="detail lg">Aún no te lo han dado</span></span>
      <button class="switch ${pending ? 'on' : ''}" id="b-pending" aria-label="Pendiente de cobrar" aria-pressed="${pending}"></button></div>
    <button class="btn" id="b-save">Guardar bote</button>
    ${existing ? '<button class="btn danger" id="b-delete" style="margin-top:10px">Borrar bote</button>' : ''}`, sheet => {
    const display = $('#b-display', sheet);
    const paint = () => { display.textContent = text || '0'; };
    sheet.querySelectorAll('[data-key]').forEach(b => b.onclick = () => {
      const k = b.dataset.key;
      if (k === 'del') text = text.slice(0, -1);
      else if (k === ',') { if (!text.includes(',')) text = (text || '0') + ','; }
      else {
        const [, decimals] = text.split(',');
        if (decimals !== undefined && decimals.length >= 2) return;
        if (text.replace(',', '').length >= 7) return;
        text = text === '0' ? k : text + k;
      }
      paint();
    });
    sheet.querySelectorAll('[data-quick]').forEach(c => c.onclick = () => { text = c.dataset.quick + ',00'; paint(); });
    $('#b-pending', sheet).onclick = e => {
      pending = !pending;
      e.currentTarget.classList.toggle('on', pending);
      e.currentTarget.setAttribute('aria-pressed', String(pending));
    };
    $('#b-save', sheet).onclick = () => {
      const d = $('#b-date', sheet).value;
      const cents = M.parseEUR(text);
      if (!M.isDateStr(d) || cents === null || cents < 0) { toast('Revisa la fecha y el importe.'); return; }
      const historical = !!existing && !existing.movementId && existing.status !== 'pendiente';
      withUndo('Bote apuntado.', () => {
        if (existing && d !== date) M.deleteBote(state, date);
        M.upsertBote(state, { date: d, amountCents: cents, status: pending ? 'pendiente' : 'cobrado' }, { historical });
      });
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
      if (state.bote.some(b => b.date === d && b.amountCents > 0) && type !== 'trabajado') {
        toast('Ese día tiene bote: queda marcado como trabajado.'); type = 'trabajado';
      }
      withUndo('Día apuntado.', () => {
        state.shifts = state.shifts.filter(s => s.date !== d && s.date !== date);
        state.shifts.push({ id: M.uid(), date: d, type, start: withTime ? $('#s-start', sheet).value : null, end: withTime ? $('#s-end', sheet).value : null, note: '', auto: false });
      });
      closeSheet();
    };
    const del = $('#s-delete', sheet);
    if (del) del.onclick = () => {
      if (state.bote.some(b => b.date === date && b.amountCents > 0)) { toast('Ese día tiene bote: no se puede quitar la marca de trabajado.'); return; }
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
          const prev = state.bote.find(b => b.date === d);
          const historical = !!prev && !prev.movementId && prev.status !== 'pendiente';
          M.upsertBote(state, { date: d, amountCents: bote, status: 'cobrado' }, { historical });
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
  const impact = sh ? M.shiftImpact(state, sh) : 0;
  openSheet(`<h2>${capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
    <div class="day-block ${type || ''}">
      <div class="db-type">${type ? TYPE_LABEL[type] : 'Sin apuntar'}${date === today() ? ' · hoy' : ''}</div>
      <div class="db-detail">${[
        sh?.start ? `${sh.start}–${sh.end} · ${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h` : '',
        sh?.type === 'trabajado' && sh.start ? `Bolsa ${M.fmtHours(impact)}` : '',
        bote ? `Bote ${bote.status === 'pendiente' ? 'pendiente de cobrar' : M.fmtEUR(bote.amountCents)}` : 'Sin bote',
        M.HOLIDAYS_2027[date] ? `Festivo: ${M.HOLIDAYS_2027[date]}` : '',
      ].filter(Boolean).join('<br>')}</div>
    </div>
    ${sh?.type === 'previsto' ? '<button class="btn" id="d-confirm" style="margin-bottom:10px">Confirmar turno trabajado</button>' : ''}
    <button class="menu-item" id="d-bote"><span class="ico">${icon('euro')}</span><span class="grow">${bote ? 'Editar bote' : 'Apuntar bote'}</span><span class="chev" aria-hidden="true">›</span></button>
    <button class="menu-item" id="d-shift"><span class="ico">${icon('calendar')}</span><span class="grow">Editar turno o día</span><span class="chev" aria-hidden="true">›</span></button>
    <button class="menu-item" id="d-close"><span class="ico">${icon('bolt')}</span><span class="grow">Cerrar el día</span><span class="chev" aria-hidden="true">›</span></button>`, sheet => {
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
function openContextMenu(title, items) {
  openSheet(`<div class="context-menu">
      <div class="muted small" style="padding:10px 4px 2px;font-weight:700">${esc(title)}</div>
      ${items.map((it, i) => `<button class="menu-item" data-ctx="${i}">
        <span class="ico">${icon(it.ico)}</span><span class="grow" ${it.danger ? 'style="color:var(--danger)"' : ''}>${esc(it.label)}</span></button>`).join('')}
    </div>
    <button class="context-cancel" data-ctx-cancel>Cancelar</button>`, sheet => {
    sheet.querySelectorAll('[data-ctx]').forEach(b => b.onclick = () => {
      const fn = items[Number(b.dataset.ctx)].fn;
      closeSheet(); setTimeout(fn, 60);
    });
    $('[data-ctx-cancel]', sheet).onclick = () => closeSheet();
  }, { context: true });
}
function openDayContext(date) {
  const bote = state.bote.find(b => b.date === date);
  openContextMenu(capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })), [
    { ico: 'calendar', label: 'Ver el día', fn: () => openDaySheet(date) },
    { ico: 'euro', label: bote ? 'Editar bote' : 'Apuntar bote', fn: () => openBoteSheet(date) },
    { ico: 'clock', label: 'Editar turno o día', fn: () => openShiftSheet(date) },
    { ico: 'bolt', label: 'Cerrar el día', fn: () => openCloseDay(date) },
  ]);
}
function openMovementContext(id) {
  const m = state.movements.find(x => x.id === id);
  if (!m) return;
  openContextMenu(m.note || m.category, [
    { ico: 'wallet', label: 'Editar movimiento', fn: () => openMovementSheet(m) },
    { ico: 'trash', label: 'Borrar movimiento', danger: true, fn: () => deleteMovement(id) },
  ]);
}
function deleteMovement(id) {
  const target = state.movements.find(x => x.id === id);
  withUndo('Movimiento borrado.', () => {
    // Borrar una pata de transferencia borra las dos; el movimiento del bote borra el bote.
    if (target?.link?.type === 'transfer') {
      state.movements = state.movements.filter(x => !(x.link?.type === 'transfer' && x.link.id === target.link.id));
      return;
    }
    if (target?.link?.type === 'bote') {
      const b = state.bote.find(x => x.movementId === id);
      if (b) { M.deleteBote(state, b.date); return; }
    }
    state.movements = state.movements.filter(x => x.id !== id);
    for (const b of state.bote) if (b.movementId === id) b.movementId = null;
    for (const r of state.recurring) for (const k in r.paidPeriods) if (r.paidPeriods[k] === id) delete r.paidPeriods[k];
    for (const p of state.scheduled) if (p.paidMovementId === id) p.paidMovementId = null;
  });
}
function openMovementSheet(existing = null, presetKind = 'gasto') {
  const m = existing || { date: today(), kind: presetKind, amountCents: 0, accountId: M.bankAccount(state).id, category: 'Otros', note: '' };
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
        const data = { name: $('#r-name', sheet).value.trim(), amountCents: cents, day, kind: r.kind || 'gasto', accountId: $('#r-account', sheet).value, category: $('#r-category', sheet).value, endDate: $('#r-end', sheet).value || null };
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
        const data = { name: $('#p-name', sheet).value.trim(), amountCents: cents, date, kind: p.kind || 'gasto', accountId: $('#p-account', sheet).value, category: $('#p-category', sheet).value };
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
    <input class="search-input" id="q" type="search" aria-label="Buscar en Áine" placeholder="taller, 121,13, dentista…" autocomplete="off">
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
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  try { localStorage.setItem('aine-last-export', String(Date.now())); } catch { /* sin marca */ }
  toast('Copia exportada.');
  render();
}
function importFromFile(file) {
  file.text().then(text => {
    let next;
    try { next = M.importBackup(text); }
    catch (e) { toast(e.message || 'No se pudo importar la copia.'); return; }
    try { localStorage.setItem('aine-auto-backup', M.exportBackup(state)); }
    catch { toast('No se pudo guardar la copia automática previa: importación cancelada.'); return; }
    const before = snapshot();
    state = next;
    if (!save()) { state = JSON.parse(before); render(); return; }
    render();
    toast(`Copia importada: ${next.movements.length} movimientos, ${next.bote.length} días de bote.`,
      () => { state = JSON.parse(before); save(); });
  }).catch(() => toast('No se pudo leer el archivo.'));
}
function restoreAutoBackup() {
  const raw = localStorage.getItem('aine-auto-backup') || localStorage.getItem('argent-auto-backup');
  if (!raw) { toast('No hay copia automática guardada.'); return; }
  let next;
  try { next = M.importBackup(raw); } catch { toast('La copia automática no es válida.'); return; }
  const before = snapshot();
  state = next;
  if (!save()) { state = JSON.parse(before); render(); return; }
  render();
  toast('Copia automática restaurada.', () => { state = JSON.parse(before); save(); });
}

// ---------- Render y acciones ----------
const seenTabs = new Set();
function render() {
  const ae = document.activeElement;
  const focusKey = ae?.dataset?.action ? { a: ae.dataset.action, id: ae.dataset.id || '', v: ae.dataset.v || '' } : null;
  applyTheme();
  const app = $('#app');
  const enter = !seenTabs.has(tab);
  seenTabs.add(tab);
  const cb = $('#compact-bar');
  if (cb) cb.innerHTML = `<span class="cb-title">${TAB_TITLES[tab]}</span>${
    tab === 'ajustes' ? '' : `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>`}`;
  app.innerHTML = `<div class="page${enter ? ' enter' : ''}">${
    tab === 'hoy' ? renderHoy()
    : tab === 'calendario' ? renderCalendario()
    : tab === 'finanzas' ? renderFinanzas()
    : renderAjustes()}</div>`;
  renderTabbar();
  bindSwipes(app);
  if (tab === 'calendario') bindCalendarSwipe(app);
  app.querySelectorAll('[data-action="day"]').forEach(el => {
    bindLongPress(el, () => openDayContext(el.dataset.date));
  });
  app.querySelectorAll('[data-action="movement"]').forEach(el => {
    bindLongPress(el, () => openMovementContext(el.dataset.id));
  });
  if (focusKey && ae !== document.body) {
    const sel = `[data-action="${focusKey.a}"]${focusKey.id ? `[data-id="${focusKey.id}"]` : ''}${focusKey.v ? `[data-v="${focusKey.v}"]` : ''}`;
    app.querySelector(sel)?.focus({ preventScroll: true });
  }
  // Estado accesible en segmentados y chips
  app.querySelectorAll('.segmented button, .chip[data-type], .chip[data-v]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.classList.contains('active')));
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
    'restore-auto': restoreAutoBackup,
    adjust: () => openAdjustSheet(el.dataset.id),
    'bote-hoy': () => openBoteSheet(today()),
    'close-day': () => openCloseDay(today()),
    'open-day': () => openDaySheet(today()),
    'quick-gasto': () => openMovementSheet(null, 'gasto'),
    'quick-ingreso': () => openMovementSheet(null, 'ingreso'),
    transfer: () => openTransferSheet(),
    'add-account': () => openAddAccount(),
    'cat-kind': () => { catKind = el.dataset.v; render(); },
    'copy-week': () => {
      const base = el.dataset.base;
      let copied = 0;
      withUndo('Semana copiada a la siguiente.', () => {
        for (let i = 0; i < 7; i++) {
          const from = M.addDays(base, i), to = M.addDays(base, i + 7);
          const sh = state.shifts.find(x => x.date === from);
          if (!sh || state.shifts.some(x => x.date === to)) continue;
          state.shifts.push({ id: M.uid(), date: to,
            type: sh.type === 'trabajado' ? 'previsto' : sh.type,
            start: sh.start, end: sh.end, note: '', auto: false });
          copied++;
        }
      });
      if (!copied) toast('Nada que copiar: la semana siguiente ya está marcada.');
    },
    pending: () => pendingItems()[Number(el.dataset.i)]?.action(),
    goto: () => { tab = el.dataset.tab; savePrefs(); render(); window.scrollTo(0, 0); },
    day: () => openDaySheet(el.dataset.date),
    calview: () => { calView = el.dataset.v; savePrefs(); render(); },
    month: () => { calMonth = Number(el.dataset.d) > 0 ? M.nextPeriod(calMonth) : M.prevPeriod(calMonth); render(); },
    'month-jump': openMonthJump,
    today: () => { calMonth = today().slice(0, 7); render(); },
    'chart-month': () => { chartSel = el.dataset.period; calMonth = el.dataset.period; render(); },
    'hora-adjust': () => openHoraAdjust(),
    'vac-range': () => openSheet(`<h2>Vacaciones por rango</h2>
      ${field('Desde', `<input type="date" id="v-from" value="${today()}">`)}
      ${field('Hasta', `<input type="date" id="v-to" value="${today()}">`)}
      <button class="btn" id="v-save">Marcar vacaciones</button>`, sheet => {
      $('#v-save', sheet).onclick = () => {
        let from = $('#v-from', sheet).value, to = $('#v-to', sheet).value;
        if (!M.isDateStr(from) || !M.isDateStr(to) || to < from) { toast('Rango no válido.'); return; }
        const span = Math.round((new Date(to) - new Date(from)) / 86400000) + 1;
        if (span > 366) { toast('El rango no puede superar un año.'); return; }
        withUndo('Vacaciones marcadas.', () => {
          for (let d = from; d <= to; d = M.addDays(d, 1)) {
            if (state.bote.some(b => b.date === d && b.amountCents > 0)) continue; // día con bote = trabajado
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
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) { finMonth = v; closeSheet(); render(); }
      };
    }),
    movement: () => openMovementSheet(state.movements.find(m => m.id === el.dataset.id)),
    'delete-movement': () => deleteMovement(el.dataset.id),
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
    'save-settings': () => {
      const w = parseFloat(String($('#set-work').value).replace(',', '.'));
      const v = parseInt($('#set-vac').value, 10);
      if (w > 0) state.settings.workdayMinutes = Math.round(w * 60);
      if (v >= 0) state.settings.vacationDays = v;
      const sal = $('#set-salary').value.trim();
      const salCents = sal ? M.parseEUR(sal) : null;
      if (sal && (salCents === null || salCents < 0)) { toast('Salario no válido: no se ha guardado.'); return; }
      state.settings.salaryCents = salCents;
      save(); toast('Ajustes guardados.'); render();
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
  if (e.target.id === 'import-file' && e.target.files[0]) { importFromFile(e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet();
  if (e.key === 'Tab') {
    const sheet = $('.sheet');
    if (!sheet) return;
    const focusables = [...sheet.querySelectorAll('button,input,select,textarea,[tabindex]')].filter(el => !el.disabled && el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

addEventListener('scroll', () => {
  document.body.classList.toggle('scrolled', scrollY > 96);
}, { passive: true });
save();
render();
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
