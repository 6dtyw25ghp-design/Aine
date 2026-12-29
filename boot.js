// Vigilancia de arranque (v203 B2/B5): paciente con la red lenta.
// Antes, a los 4 s sin pintar borraba las cachés aine-* y recargaba, y
// si seguía vacío mostraba el rescate aunque solo fuera red lenta con
// más de 40 módulos. Ahora se espera a `load` + margen (con suelo de
// 12 s) y las cachés solo se borran con señal real de fallo de carga
// de un script/módulo; sin esa señal, rescate sin tocar cachés.
// Nunca se toca localStorage: los datos de Adri no son la caché. El
// rescate exporta lo más reciente entre localStorage e IndexedDB
// (aine-backups: principal y copias automáticas), porque si el espejo
// no cupo por cuota, lo reciente solo está en IndexedDB.
(function () {
  var w = /** @type {any} */ (window);
  w.__aineBooted = false;
  // Clickjacking (B5): dentro de un marco ajeno no se pinta la app.
  var framed = false;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (framed) {
    w.__aineFramed = true;
    var appFramed = document.getElementById('app');
    if (appFramed) appFramed.innerHTML = '<section class="boot-card">'
      + '<h2>Áine no se abre dentro de un marco</h2>'
      + '<p>Esta página está incrustada en otra ventana (iframe). '
      + 'Abre Áine directamente en tu navegador o desde tu pantalla de inicio.</p></section>';
    return;
  }
  var loadError = false;
  window.addEventListener('error', function (e) {
    var target = /** @type {any} */ (e && e.target);
    // v207: un icono/manifest caído no es fallo de arranque ni borra cachés.
    if (target && (target.tagName === 'SCRIPT' ||
        (target.tagName === 'LINK' && /stylesheet|modulepreload/.test(target.rel || ''))))
      loadError = true;
  }, true);
  var checked = false;
  var check = function () {
    if (checked || w.__aineBooted) return;
    checked = true;
    var appEl = document.getElementById('app');
    if (appEl && appEl.innerHTML) return; // rescate ya pintado
    var retried = false;
    try { retried = sessionStorage.getItem('aine-boot-retry') === '1'; } catch (e) {}
    if (!retried) {
      try {
        var last = Number(localStorage.getItem('aine-boot-retry-at') || 0);
        retried = !!(last && Date.now() - last < 60000);
      } catch (e) {}
    }
    // Sin conexión no se borra ninguna caché: es justo lo que permite
    // abrir Áine sin red. Y sin error de carga tampoco: puede ser red
    // lenta, y borrar la caché dejaría la app sin nada que servir.
    var offline = navigator.onLine === false;
    if (loadError && !retried && !offline) {
      try { sessionStorage.setItem('aine-boot-retry', '1'); } catch (e) {}
      try { localStorage.setItem('aine-boot-retry-at', String(Date.now())); } catch (e) {}
      var done = function () { location.reload(); };
      if (window.caches) {
        var guard = setTimeout(done, 1500);
        var finish = function () { clearTimeout(guard); done(); };
        caches.keys().then(function (keys) {
          return Promise.all(keys
            // argent-* no se toca (v12 Fase 1.7)
            .filter(function (k) { return k.indexOf('aine-') === 0; })
            .map(function (k) { return caches.delete(k); }));
        }).then(finish, finish);
      } else done();
      return;
    }
    showRescue();
  };
  var showRescue = function () {
    var app = document.getElementById('app');
    if (!app || app.innerHTML) return;
    app.innerHTML = '<section class="boot-card" data-rescue="1">'
      + '<h2>Áine no ha podido arrancar</h2>'
      + '<p>Tus datos guardados no se han tocado. Exporta el texto crudo tal cual está en este aparato o recarga.</p>'
      + '<button id="boot-export" class="boot-btn">Exportar datos crudos</button> '
      + '<button id="boot-reload" class="boot-btn secondary">Recargar</button></section>';
    document.getElementById('boot-reload').onclick = function () { location.reload(); };
    document.getElementById('boot-export').onclick = function () {
      newestRaw().then(function (raw) { download(raw); }, function () {
        var fallback = '';
        try { fallback = localStorage.getItem('aine-data-v1') || localStorage.getItem('argent-data-v1') || ''; } catch (e) {}
        download(fallback);
      });
    };
  };
  var download = function (raw) {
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
  // Recencia de un texto de estado: mayor updatedAt de sus filas.
  var recency = function (text) {
    try {
      var parsed = JSON.parse(text);
      // v319: las copias automáticas envuelven el estado en .data y su
      // fecha de guardado no es recencia del contenido.
      var root = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      var max = 0;
      var walk = function (v, depth) {
        if (!v || typeof v !== 'object' || depth > 6) return;
        for (var k in v) {
          if ((k === 'updatedAt' || k === 'at' || k === 'onboardedUpdatedAt' ||
               k === 'categoriesUpdatedAt') && typeof v[k] === 'number')
            max = Math.max(max, v[k]);
          else if (k === 'settingsUpdatedAt' || k === 'entryUpdatedAt' || k === 'rowFieldUpdatedAt')
            walk(v[k], depth + 1);
          else if (Array.isArray(v[k])) walk(v[k], depth + 1);
        }
      };
      walk(root, 0);
      return max;
    } catch (e) { return 0; }
  };
  var idbGet = function (key) {
    return new Promise(function (resolve) {
      if (typeof indexedDB === 'undefined' || !indexedDB) return resolve(null);
      var req;
      try { req = indexedDB.open('aine-backups', 2); } catch (e) { return resolve(null); }
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains('auto'))
          req.result.createObjectStore('auto');
      };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
      req.onsuccess = function () {
        var db = req.result;
        try {
          var get = db.transaction('auto', 'readonly').objectStore('auto').get(key);
          get.onsuccess = function () { try { db.close(); } catch (e) {} resolve(get.result); };
          get.onerror = function () { try { db.close(); } catch (e) {} resolve(null); };
        } catch (e) { resolve(null); }
      };
    });
  };
  var newestRaw = function () {
    var candidates = [];
    try {
      var local = localStorage.getItem('aine-data-v1') || localStorage.getItem('argent-data-v1') || '';
      if (local) candidates.push({ text: local, at: recency(local), rank: 1 });
    } catch (e) {}
    return Promise.all([idbGet('aine-data-v1'), idbGet('slots')]).then(function (values) {
      var primary = values[0], slots = values[1];
      if (typeof primary === 'string' && primary)
        candidates.push({ text: primary, at: recency(primary), rank: 3 });
      if (Array.isArray(slots)) {
        for (var i = 0; i < slots.length; i++) {
          var slot = slots[i];
          if (slot && typeof slot.text === 'string' && slot.text)
            candidates.push({ text: slot.text,
              at: recency(slot.text),
              rank: 2 });
        }
      }
      candidates.sort(function (a, b) { return b.at - a.at || b.rank - a.rank; });
      return candidates.length ? candidates[0].text : '';
    });
  };
  // Suelo de 12 s y, si load aún no llegó, load + 6 s de margen: una
  // red lenta ya no dispara el rescate ni el borrado de cachés.
  var floor = setTimeout(function () {
    if (document.readyState === 'complete') check();
  }, 12000);
  w.__aineBootTimer = floor;
  var onLoad = function () {
    clearTimeout(floor); // v206: manda load+6, no el suelo de 12 s
    w.__aineBootTimer = setTimeout(check, 6000);
  };
  if (document.readyState === 'complete') onLoad();
  else window.addEventListener('load', onLoad);
})();
