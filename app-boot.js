/* app-boot.js — Yeni modülleri sırayla yükler ve başlatır */
(function() {
  'use strict';
  function loadScript(src) {
    return new Promise((resolve) => {
      if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => { console.warn('Yüklenemedi:', src); resolve(); };
      document.head.appendChild(s);
    });
  }
  async function boot() {
    await loadScript('app-voice.js');
    await loadScript('app-interact.js');
    await loadScript('app-tts.js');
    if (typeof upgradeTTS === 'function') upgradeTTS();
    if (window.Interact && typeof Interact.init === 'function') Interact.init();
    console.log('[boot] modüller yüklendi');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
