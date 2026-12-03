// Einstiegspunkt: lädt Metadaten + Sitzung, richtet Sprache/Design ein und startet Shell und Router.
import { api } from './api.js';
import { state, on, setSession } from './store.js';
import { setLanguage, getLanguage, detectLanguage, t } from './i18n.js';
import { applyTheme, initTheme } from './lib/theme.js';
import { startBackground } from './lib/background.js';
import { h, clear } from './lib/dom.js';
import { setHost, startRouter, render, resetViews, onRouteChange } from './router.js';
import { buildShell, shellRoute, installShortcuts } from './shell.js';
import { toast, toastError } from './components/ui.js';
import { saveSettings } from './lib/actions.js';

const root = document.getElementById('app');

async function fetchInitial() {
  const [meta, me] = await Promise.all([api.get('/meta'), api.get('/auth/me')]);
  state.meta = meta;
  setSession(me.user, me.csrfToken); // beim Start gibt es noch keine Listener
}

function mount() {
  const shell = buildShell(root);
  setHost(shell.host);
  return shell;
}

async function applyLanguage(code) {
  if (!code || code === getLanguage()) return;
  await setLanguage(code);
  mount();
  resetViews();
  await render();
}

function fatal(err) {
  clear(root).append(h('div', { class: 'fatal' },
    h('div', { class: 'fatal-card glass' },
      h('h1', {}, 'NEXUS PROXY'),
      h('p', {}, err?.code === 'NETWORK' ? 'Keine Verbindung zum Server. / Cannot reach the server.' : 'Der Dienst ist gerade nicht erreichbar. / The service is currently unavailable.'),
      h('button', { class: 'btn btn-primary', type: 'button', onClick: () => location.reload() }, 'Neu laden / Reload'))));
}

async function boot() {
  initTheme();
  startBackground(document.getElementById('bg-canvas'));
  await setLanguage(detectLanguage());
  try {
    await fetchInitial();
  } catch (e) {
    console.error(e);
    fatal(e);
    return;
  }
  if (state.user) {
    applyTheme(state.settings);
    await setLanguage(state.settings.language);
  }

  // Ereignisse der App
  on('session', async (user) => {
    if (user) {
      applyTheme(state.settings);
      await setLanguage(state.settings.language);
    }
    mount();
    resetViews();
    // Nach dem Anmelden zur gewünschten Seite (next) oder zur Startseite
    const next = new URLSearchParams(location.search).get('next');
    if (user && /^\/(?!\/)/.test(next || '')) history.replaceState({}, '', next);
    else if (user && ['/login', '/register', '/welcome'].includes(location.pathname)) history.replaceState({}, '', '/');
    else if (!user) history.replaceState({}, '', '/welcome');
    await render();
  });
  on('settings', (s) => {
    if (s?.language && s.language !== getLanguage()) applyLanguage(s.language);
  });
  on('language', async (code) => {
    if (state.user) {
      try {
        await saveSettings({ language: code });
      } catch (e) {
        toastError(e);
      }
    } else {
      await applyLanguage(code);
    }
  });
  on('session-expired', () => {
    if (!state.user) return;
    toast(t('auth.sessionExpired'), { type: 'info' });
    setSession(null, null);
  });
  on('maintenance', (message) => {
    state.meta = { ...state.meta, maintenance: { enabled: true, message } };
    if (state.user?.role !== 'admin') {
      resetViews();
      render();
    }
  });
  let offlineShown = false;
  on('offline', () => {
    if (offlineShown) return;
    offlineShown = true;
    toastError(t('err.NETWORK'));
    setTimeout(() => { offlineShown = false; }, 8000);
  });
  window.addEventListener('online', () => toast(t('common.backOnline'), { type: 'info' }));

  mount();
  onRouteChange((route, view) => shellRoute(route, view));
  installShortcuts();
  document.getElementById('boot-screen')?.remove();
  await startRouter();
  // Skip-Link-ähnlich: Fokus auf Inhalt nach Navigation (Barrierefreiheit)
  onRouteChange(() => {
    const view = document.getElementById('view');
    if (view && document.activeElement === document.body) view.focus({ preventScroll: true });
  });
}

boot().catch((e) => {
  console.error(e);
  fatal(e);
});
