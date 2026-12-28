// Tema antes del primer pintado: clave local diminuta aine-theme (v172, externo para CSP sin inline).
// IIFE con const/let (v202): en script clásico, `var status` chocaba con
// window.status (accesor a texto) y la meta de la barra de estado nunca
// pasaba a «default» en claro; ninguna global debe quedar creada.
(function () {
  try {
    let t = null;
    try { t = localStorage.getItem('aine-theme'); } catch (e) {}
    if (t !== 'dark' && t !== 'light' && t !== 'system') {
      let d = null;
      for (let i = 0; i < 2 && !d; i++) {
        try { d = JSON.parse(localStorage.getItem(['aine-data-v1', 'argent-data-v1'][i]) || 'null'); } catch (e) {}
      }
      t = d && d.settings && d.settings.theme;
      if (t === 'dark' || t === 'light' || t === 'system') {
        try { localStorage.setItem('aine-theme', t); } catch (e) {}
      }
    }
    const dark = t === 'dark' || (t !== 'light' && t !== 'system') ||
      (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    // v285: marca de app instalada para la banda #top-edge, por si
    // Safari no responde a (display-mode: standalone).
    if ((typeof navigator !== 'undefined' &&
        /** @type {any} */ (navigator).standalone) ||
        matchMedia('(display-mode: standalone)').matches)
      document.documentElement.dataset.standalone = '1';
    // v303 splash claro: manifest según tema desde el primer script,
    // para que el arranque instalado no salga negro en tema claro.
    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (manifestLink?.setAttribute) manifestLink.setAttribute('href',
      dark ? 'manifest.webmanifest' : 'manifest-light.webmanifest');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) /** @type {HTMLMetaElement} */ (meta).content = dark ? '#000000' : '#f2f2f7';
    const statusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    // v285: «default» en los dos temas. Con black-translucent, iOS
    // 26/27 pinta su degradado/blur de borde superior sobre la
    // fecha en la PWA instalada y nunca lo oculta.
    if (statusMeta) /** @type {HTMLMetaElement} */ (statusMeta).content = 'default';
  } catch (e) {}
})();
(function () {
  let cal = 'puntos';
  try {
    const p = JSON.parse(localStorage.getItem('aine-prefs-v1') || 'null');
    if (p && p.calStyle === 'relleno') cal = 'relleno';
  } catch (e) {}
  document.documentElement.dataset.cal = cal;
})();
