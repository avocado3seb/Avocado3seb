/* NEXUS PROXY – Frame-Runtime (läuft im sandboxed iframe, opaker Origin).
 * Sie ist das EINZIGE Skript, das in proxied Seiten ausgeführt werden darf (CSP-Nonce).
 * Aufgaben: Titel/URL an die Shell melden, Klicks mit Zusatztasten als "neuer Tab"
 * weiterreichen, Fehlerseiten-Aktionen auslösen. Kein Zugriff auf Cookies/Storage der App. */
(function () {
  'use strict';
  var cfg = window.__NEXUS__ || {};
  function post(msg) {
    msg.nexus = 1;
    try { window.parent.postMessage(msg, '*'); } catch (e) { /* ignore */ }
  }
  function realFromProxy(href) {
    try {
      var u = new URL(href, location.href);
      var m = /^\/p\/[^/]+\/(https?)\/([^/?#]+)(\/[^?#]*)?$/.exec(u.pathname);
      if (!m) return null;
      return m[1] + '://' + m[2] + (m[3] || '/') + u.search + u.hash;
    } catch (e) { return null; }
  }
  var reported = false;
  function report() {
    if (reported) return;
    reported = true;
    post({ type: 'loaded', url: cfg.real || '', title: document.title || '', error: cfg.err || null, status: cfg.status || 200 });
  }
  if (document.readyState === 'complete') report(); else window.addEventListener('load', report);
  setTimeout(report, 8000);
  document.addEventListener('DOMContentLoaded', function () {
    post({ type: 'title', url: cfg.real || '', title: document.title || '' });
  });
  document.addEventListener('click', function (e) {
    var t = e.target;
    var act = t && t.closest ? t.closest('[data-nexus-action]') : null;
    if (act) {
      e.preventDefault();
      post({ type: 'action', action: act.getAttribute('data-nexus-action'), data: act.getAttribute('data-nexus-data') || '' });
      return;
    }
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!a || e.defaultPrevented) return;
    var real = realFromProxy(a.href);
    if (!real) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey || a.getAttribute('target') === '_blank') {
      e.preventDefault();
      post({ type: 'open-tab', url: real });
    } else {
      post({ type: 'navigating', url: real });
    }
  }, true);
  document.addEventListener('auxclick', function (e) {
    if (e.button !== 1) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var real = realFromProxy(a.href);
    if (real) { e.preventDefault(); post({ type: 'open-tab', url: real }); }
  }, true);
  document.addEventListener('submit', function (e) {
    if (!e.defaultPrevented) post({ type: 'navigating', url: '' });
  }, true);
  document.addEventListener('mouseover', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    post({ type: 'hover', url: a ? (realFromProxy(a.href) || '') : '' });
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      post({ type: 'action', action: e.key === 'ArrowLeft' ? 'back' : 'forward', data: '' });
    }
  }, true);
})();
