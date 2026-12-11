// Vigilancia de arranque: si app.js no pinta en ~4 s (caché a medias tras
// una actualización), se borran SOLO las cachés de Áine y se recarga una vez.
// Nunca se toca localStorage: los datos de Adri no son la caché.
(function () {
  window.__aineBooted = false;
  window.__aineBootTimer = setTimeout(function () {
    if (window.__aineBooted) return;
    var retried = false;
    try { retried = sessionStorage.getItem('aine-boot-retry') === '1'; } catch (e) {}
    // Sin sessionStorage (modo privado raro), la marca va en localStorage
    // con hora: sin esto, un arranque imposible recargaba cada 4 s sin fin.
    var appEl = document.getElementById('app');
    if (appEl && appEl.innerHTML) return; // rescate ya pintado: no recargar encima
    if (!retried) {
      try {
        var last = Number(localStorage.getItem('aine-boot-retry-at') || 0);
        retried = last && Date.now() - last < 60000;
      } catch (e) {}
    }
    if (!retried) {
      try { sessionStorage.setItem('aine-boot-retry', '1'); } catch (e) {}
      try { localStorage.setItem('aine-boot-retry-at', String(Date.now())); } catch (e) {}
      var done = function () { location.reload(); };
      if (window.caches) {
        var guard = setTimeout(done, 1500); // si Cache Storage se cuelga, recargar igual
        var finish = function () { clearTimeout(guard); done(); };
        caches.keys().then(function (keys) {
          return Promise.all(keys
            .filter(function (k) { return k.indexOf('aine-') === 0 || k.indexOf('argent-') === 0; })
            .map(function (k) { return caches.delete(k); }));
        }).then(finish, finish);
      } else done();
      return;
    }
    var app = document.getElementById('app');
    if (!app || app.innerHTML) return;
    app.innerHTML = '<section style="margin:24px 0;padding:20px;border-radius:26px;background:#1c1c1e;color:#f5f5f7;font-family:-apple-system,sans-serif">'
      + '<h2 style="margin:0 0 8px">Áine no ha podido arrancar</h2>'
      + '<p style="color:#a7a7ae;line-height:1.5">Tus datos guardados no se han tocado. Exporta el texto crudo tal cual está en este aparato o recarga.</p>'
      + '<button id="boot-export" style="min-height:48px;padding:0 18px;border-radius:999px;border:0;background:#c9ccd1;color:#17181a;font-weight:800">Exportar datos crudos</button> '
      + '<button id="boot-reload" style="min-height:48px;padding:0 18px;border-radius:999px;border:0;background:#2c2c2e;color:#f5f5f7;font-weight:700">Recargar</button></section>';
    document.getElementById('boot-reload').onclick = function () { location.reload(); };
    document.getElementById('boot-export').onclick = function () {
      var raw = '';
      try { raw = localStorage.getItem('aine-data-v1') || localStorage.getItem('argent-data-v1') || ''; } catch (e) {}
      var blob = new Blob([raw], { type: 'application/json' });
      var file = null;
      try { file = new File([blob], 'aine-datos-crudos.json', { type: 'application/json' }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        navigator.share({ files: [file] }).catch(function () {});
        return;
      }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'aine-datos-crudos.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    };
  }, 4000);
})();
