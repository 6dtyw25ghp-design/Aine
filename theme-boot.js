// Tema antes del primer pintado (externo para poder llevar CSP sin inline).
try {
  var d = null;
  for (var i = 0; i < 2 && !d; i++) {
    try { d = JSON.parse(localStorage.getItem(['aine-data-v1', 'argent-data-v1'][i]) || 'null'); } catch (e) {}
  }
  var t = d && d.settings && d.settings.theme;
  var dark = t === 'dark' || (t !== 'light' && t !== 'system') ||
    (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) /** @type {HTMLMetaElement} */ (meta).content = dark ? '#000000' : '#f2f2f7';
} catch (e) {}
// Aspecto del calendario (preferencia local de este aparato): también antes del primer pintado,
// para que no salte. Aparte del tema: si uno falla, el otro se aplica igual.
(function () {
  var cal = 'puntos';
  try {
    var p = JSON.parse(localStorage.getItem('aine-prefs-v1') || 'null');
    if (p && p.calStyle === 'relleno') cal = 'relleno';
  } catch (e) {}
  document.documentElement.dataset.cal = cal;
})();
