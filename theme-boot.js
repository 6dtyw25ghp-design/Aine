// Tema antes del primer pintado: clave local diminuta aine-theme (v172, externo para CSP sin inline).
try {
  var t = null;
  try { t = localStorage.getItem('aine-theme'); } catch(e) {}
  if (t !== 'dark' && t !== 'light' && t !== 'system') {
    var d = null;
    for (var i = 0; i < 2 && !d; i++) {
      try { d = JSON.parse(localStorage.getItem(['aine-data-v1', 'argent-data-v1'][i]) || 'null'); } catch (e) {}
    }
    t = d && d.settings && d.settings.theme;
    if (t === 'dark' || t === 'light' || t === 'system') {
      try { localStorage.setItem('aine-theme', t); } catch(e) {}
    }
  }
  var dark = t === 'dark' || (t !== 'light' && t !== 'system') ||
    (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) /** @type {HTMLMetaElement} */ (meta).content = dark ? '#000000' : '#f2f2f7';
  var status = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (status) /** @type {HTMLMetaElement} */ (status).content = dark ? 'black-translucent' : 'default';
} catch (e) {}
(function () {
  var cal = 'puntos';
  try {
    var p = JSON.parse(localStorage.getItem('aine-prefs-v1') || 'null');
    if (p && p.calStyle === 'relleno') cal = 'relleno';
  } catch (e) {}
  document.documentElement.dataset.cal = cal;
})();
