// Läuft synchron im <head>: setzt gespeichertes Design, bevor etwas gezeichnet wird (kein Aufblitzen).
(function () {
  try {
    var d = document.documentElement;
    var s = JSON.parse(localStorage.getItem('nexus.theme') || '{}');
    var mode = s.mode || 'dark';
    if (mode === 'auto') mode = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    d.setAttribute('data-mode', mode);
    d.setAttribute('data-theme', s.theme || 'nexus');
    if (s.animations === false) d.setAttribute('data-anim', 'off');
  } catch (e) {
    document.documentElement.setAttribute('data-mode', 'dark');
  }
})();
