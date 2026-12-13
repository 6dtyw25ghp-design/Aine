// Tema antes del primer pintado (externo para poder llevar CSP sin inline).
try {
  var d = null;
  for (var i = 0; i < 2 && !d; i++) {
    try { d = JSON.parse(localStorage.getItem(['aine-data-v1', 'argent-data-v1'][i]) || 'null'); } catch { /* copia ilegible */ }
  }
  var t = d && d.settings && d.settings.theme;
  var dark = t === 'dark' || (t !== 'light' && t !== 'system') ||
    (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) /** @type {HTMLMetaElement} */ (meta).content = dark ? '#000000' : '#f2f2f7';
} catch { /* sin localStorage */ }
