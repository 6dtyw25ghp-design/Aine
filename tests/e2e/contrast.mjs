// Medidor de contraste WCAG sobre lo pintado (v74). Se ejecuta DENTRO de
// la página (page.evaluate): recorre el texto visible, resuelve el fondo
// efectivo componiendo las capas y devuelve lo que queda por debajo de
// AA (4,5:1; 3:1 en texto grande). Los fondos con degradado no se
// resuelven y se marcan `grad` para revisión manual (no son fallos).
export function measureContrast() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, b) => { const a = t[3] + b[3] * (1 - t[3]); if (!a) return [0, 0, 0, 0];
    return [0, 1, 2].map(i => (t[i] * t[3] + b[i] * b[3] * (1 - t[3])) / a).concat(a); };
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const bgOf = el => { const chain = []; for (let e = el; e; e = e.parentElement) chain.push(e);
    let base = rgba(getComputedStyle(document.documentElement).backgroundColor);
    if (base[3] < 1) base = over(base, [255, 255, 255, 1]);
    let grad = false;
    for (const e of chain.reverse()) { const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') grad = true;
      const b = rgba(cs.backgroundColor); if (b[3] > 0) base = over(b, base); }
    return { base, grad }; };
  const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const out = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    const t = n.textContent.trim(); if (!t) continue;
    const el = n.parentElement; if (!el || el.closest('script,style,svg,[aria-hidden="true"],.chev,.more-btn')) continue;
    if (document.body.classList.contains('sheet-open') && el.closest('#app,#tabbar,#compact-bar')) continue; // fondo atenuado tras la hoja // glifos decorativos de la referencia
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
    if (op === 0) continue;
    const { base, grad } = bgOf(el);
    let fg = rgba(cs.color); fg[3] *= op; fg = over(fg, base);
    const size = parseFloat(cs.fontSize), w = parseInt(cs.fontWeight) || 400;
    const need = size >= 24 || (size >= 18.66 && w >= 700) ? 3 : 4.5, cr = ratio(fg, base);
    if (cr < need && !(hex(fg) === '#ffffff' && hex(base) === '#0a84ff')) { // blanco sobre azul de sistema literal iOS
      const key = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}|${hex(fg)}|${hex(base)}`;
      if (!out.has(key)) out.set(key, { el: key.split('|')[0], fg: hex(fg), bg: hex(base),
        ratio: +cr.toFixed(2), need, size, grad, text: t.slice(0, 30) });
    }
  }
  return [...out.values()];
}
