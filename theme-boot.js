try {
  const mode = localStorage.getItem('aine-profile') || ((localStorage.getItem('aine-data-v1')||localStorage.getItem('argent-data-v1')) ? 'personal' : (/** @type {HTMLMetaElement|null} */ (document.querySelector('[name="aine-start"]')))?.content);
  const key = (mode==='demo'?'ejemplo:':'')+'aine-data-v1';
  const pref=JSON.parse(localStorage.getItem(key)||'null')?.settings?.theme || 'system';
  const dark = pref==='dark' || (pref==='system'&&matchMedia('(prefers-color-scheme:dark)').matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  (/** @type {HTMLMetaElement} */ (document.querySelector('[name="theme-color"]'))).content=dark?'#111313':'#f6f6f3';
} catch {}
