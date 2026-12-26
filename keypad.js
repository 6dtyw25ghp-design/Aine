// Teclado de importe (Bote, Movimiento, Cerrar el día), extraído de
// app.js (Fase 1, Paso 2) sin cambio de comportamiento: importe
// gigante + rápidos aprendidos + teclado propio, como Argent, sin
// teclado del sistema tapando la hoja y con cifras es-ES inmediatas.
// Factory con getState inyectado: los importes frecuentes se leen del
// estado fresco en cada pintado, nunca de un objeto capturado.
import * as M from './model.js';
import { $, icon, reducedMotion } from './util.js';

export function createAmountKeypad({ getState, vibrate }) {
  const centsToText = cents => cents ? (cents / 100).toFixed(2).replace('.', ',') : '';
  function amountKeypadHTML(prefix, { label = '', compact = false, part = 'all', quick = true } = {}) {
    const display = `<div class="amount-display${compact ? ' compact' : ''}" role="status" aria-live="polite" aria-label="Importe: 0 euros"><span class="amt" id="${prefix}-display" aria-hidden="true">0</span><span class="eur" aria-hidden="true">€</span></div>`;
    const keys = `<div class="keypad${compact ? ' compact' : ''}" id="${prefix}-keypad" role="group" aria-label="Teclado de importe">
        ${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'].map(k =>
          `<button type="button" data-key="${k}" aria-label="${k === 'del' ? 'Borrar último dígito' : k === ',' ? 'Coma decimal' : `Dígito ${k}`}">${k === 'del' ? icon('backspace') : k}</button>`).join('')}
      </div>`;
    if (part === 'display') return display;
    if (part === 'quick') return `<div class="quick-amounts" id="${prefix}-quick" role="group" aria-label="Importes rápidos"></div>`;
    if (part === 'keys') return keys;
    return `${label ? `<div class="field mb-0"><label>${label}</label></div>` : ''}${display}${quick ? `<div class="quick-amounts" id="${prefix}-quick" role="group" aria-label="Importes rápidos"></div>` : ''}${keys}`;
  }
  function bindAmountKeypad(sheet, prefix, { initialCents = 0, source = 'bote', onChange = null } = {}) {
    let text = centsToText(initialCents);
    let quickSource = source;
    const display = $(`#${prefix}-display`, sheet);
    const quickBox = $(`#${prefix}-quick`, sheet);
    const paint = (pulse = true) => {
      const [int, dec] = (text || '0').split(',');
      const grouped = (int || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      const nextText = dec !== undefined ? `${grouped},${dec}` : grouped;
      if (pulse && display.textContent !== nextText && !reducedMotion() && display.animate) {
        display.getAnimations?.().forEach(a => a.cancel()); // sin latidos apilados
        // Latido iOS: muelle casi crítico, sin rebote al volver a 1.
        display.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.012)', offset: .38 }, { transform: 'scale(1)' }],
          { duration: 160, easing: 'cubic-bezier(.28,1.03,.36,1)' });
      }
      display.textContent = nextText;
      if (onChange) onChange(M.parseEUR(text));
      display.parentElement.setAttribute('aria-label', `Importe: ${display.textContent} euros`);
      const cents = M.parseEUR(text);
      quickBox?.querySelectorAll('[data-quick]').forEach(b => {
        const on = cents !== null && Number(b.dataset.quick) === cents;
        b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
      });
    };
    const paintQuick = () => {
      if (!quickBox) { paint(); return; }
      quickBox.innerHTML = M.quickAmountsFor(getState(), quickSource).map(c =>
        `<button type="button" data-quick="${c}">${M.fmtEURCell(c)}</button>`).join('');
      quickBox?.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => {
        text = centsToText(Number(b.dataset.quick)); paint(); vibrate();
      });
      paint(false);
    };
    const pressKey = (k, pulse = true) => {
      if (k === 'del') text = text.slice(0, -1);
      else if (k === ',') { if (!text.includes(',')) text = (text || '0') + ','; }
      else {
        const [, decimals] = text.split(',');
        if (decimals !== undefined && decimals.length >= 2) return;
        if (text.replace(',', '').length >= 9) return;
        text = text === '0' ? k : text + k;
      }
      paint(pulse);
    };
    sheet.querySelectorAll(`#${prefix}-keypad [data-key]`).forEach(b => {
      let repeatTimer = null, repeated = false;
      b.onclick = () => { if (repeated) { repeated = false; return; } pressKey(b.dataset.key); };
      if (b.dataset.key === 'del') { // mantener para borrar en cadena
        const stop = () => { clearTimeout(repeatTimer); clearInterval(repeatTimer); repeatTimer = null;
          setTimeout(() => { repeated = false; }, 350); };
        b.addEventListener('pointerdown', () => {
          repeated = false;
          repeatTimer = setTimeout(() => {
            repeatTimer = setInterval(() => { if (!b.isConnected) { stop(); return; } repeated = true; pressKey('del', false); }, 60);
          }, 420);
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => b.addEventListener(ev, stop));
      }
    });
    // Teclado físico: dígitos, coma y retroceso sin tabular tecla a tecla.
    // v207: un solo keydown por hoja aunque se enlace dos veces.
    if (!sheet.dataset?.keypadBound) { if (sheet.dataset) sheet.dataset.keypadBound = '1';
    sheet.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest('input,select,textarea,[contenteditable="true"]')) return;
      if (/^[0-9]$/.test(e.key)) { pressKey(e.key); e.preventDefault(); }
      else if (e.key === ',' || e.key === '.') { pressKey(','); e.preventDefault(); }
      else if (e.key === 'Backspace') { pressKey('del'); e.preventDefault(); }
    }); }
    paintQuick();
    return {
      cents: () => M.parseEUR(text),
      entered: () => text !== '',
      setSource: next => { quickSource = next; paintQuick(); },
    };
  }
  return { amountKeypadHTML, bindAmountKeypad };
}
