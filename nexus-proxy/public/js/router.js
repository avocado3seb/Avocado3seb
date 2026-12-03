// Client-Router (History API) mit Zugriffsschutz, Lazy-Loading der Ansichten und
// "persistenten" Ansichten (der Browser bleibt im Hintergrund erhalten, damit Tabs nicht neu laden).
import { ROUTES, matchRoute } from './routes.js';
import { state, emit } from './store.js';
import { t } from './i18n.js';
import { h, clear } from './lib/dom.js';
import { loaderCenter } from './components/ui.js';

let host = null; // Element, in das Ansichten gerendert werden
let current = null; // { route, view, container, cleanup, module }
const persistent = new Map(); // viewName → { container, module }
let token = 0;
const listeners = new Set();

export const onRouteChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function setHost(el) {
  host = el;
  persistent.clear();
  current = null;
}

export const currentRoute = () => current?.route || null;

function resolveView(route) {
  if (!route) return { view: 'notfound', redirect: null };
  const user = state.user;
  const maintenance = state.meta?.maintenance?.enabled && user?.role !== 'admin';
  if (maintenance && !['/login', '/help', '/faq', '/imprint', '/privacy', '/about', '/contact'].includes(route.path)) return { view: 'maintenance', redirect: null };
  if (route.auth === 'guest' && user) return { view: null, redirect: '/' };
  if (route.auth === 'user' && !user) {
    if (route.path === '/') return { view: 'landing', redirect: null };
    return { view: null, redirect: `/login?next=${encodeURIComponent(location.pathname + location.search)}` };
  }
  if (route.auth === 'admin') {
    if (!user) return { view: null, redirect: `/login?next=${encodeURIComponent(location.pathname)}` };
    if (user.role !== 'admin') return { view: 'notfound', redirect: null };
  }
  return { view: route.view, redirect: null };
}

export async function render() {
  if (!host) return;
  const my = ++token;
  const route = matchRoute(location.pathname);
  const { view, redirect } = resolveView(route);
  if (redirect) {
    history.replaceState({}, '', redirect);
    return render();
  }
  const ctx = { route: route || { path: location.pathname, view, title: 'nav.notfound' }, params: new URLSearchParams(location.search) };

  // Vorherige Ansicht verlassen
  if (current) {
    if (current.module?.persistent) {
      current.module.deactivate?.();
      current.container.hidden = true;
    } else {
      try {
        current.cleanup?.();
      } catch (e) {
        console.error(e);
      }
      current.container.remove();
    }
    current = null;
  }

  let entry = persistent.get(view);
  let container;
  let module;
  if (entry) {
    ({ container, module } = entry);
    container.hidden = false;
    module.activate?.(ctx);
    current = { route: ctx.route, view, container, module };
  } else {
    container = h('div', { class: ['view', `view-${view}`], id: 'view', tabindex: '-1' }, loaderCenter());
    host.append(container);
    current = { route: ctx.route, view, container, module: null };
    try {
      module = await import(`./views/${view}.js`);
    } catch (e) {
      console.error(`Ansicht "${view}" konnte nicht geladen werden`, e);
      if (my !== token) return;
      clear(container);
      container.append(h('div', { class: 'empty' }, h('h3', {}, t('err.INTERNAL')), h('button', { class: 'btn', onClick: () => location.reload() }, t('common.reload'))));
      return;
    }
    if (my !== token) {
      if (!module.persistent) container.remove();
      return;
    }
    current.module = module;
    clear(container);
    if (module.persistent) {
      container.classList.add('persist');
      persistent.set(view, { container, module });
    }
    try {
      const cleanup = await module.mount(container, ctx);
      if (my !== token) {
        cleanup?.();
        return;
      }
      current.cleanup = cleanup;
    } catch (e) {
      console.error(`Ansicht "${view}" fehlgeschlagen`, e);
      clear(container);
      container.append(h('div', { class: 'empty' }, h('h3', {}, t('err.INTERNAL')), h('p', { class: 'muted' }, String(e.message || e)), h('button', { class: 'btn', onClick: () => location.reload() }, t('common.reload'))));
    }
  }

  document.title = `${t(ctx.route.title || 'nav.notfound')} · NEXUS PROXY`;
  if (!module?.persistent) window.scrollTo({ top: 0 });
  for (const fn of listeners) fn(ctx.route, view);
  emit('route', ctx.route);
}

export function navigate(path, { replace = false } = {}) {
  const url = new URL(path, location.origin);
  if (url.origin !== location.origin) {
    location.href = path;
    return Promise.resolve();
  }
  const target = url.pathname + url.search + url.hash;
  if (target === location.pathname + location.search + location.hash && current) return Promise.resolve();
  if (replace) history.replaceState({}, '', target);
  else history.pushState({}, '', target);
  return render();
}

export function startRouter() {
  window.addEventListener('popstate', () => render());
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[data-link]');
    if (!a || a.target === '_blank') return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('http')) return;
    e.preventDefault();
    navigate(href);
  });
  return render();
}

/** Verwirft alle Ansichten (z. B. nach An-/Abmeldung oder Sprachwechsel), damit nichts veraltet bleibt. */
export function resetViews() {
  token++;
  if (current) {
    try {
      current.module?.persistent ? current.module.deactivate?.() : current.cleanup?.();
    } catch (e) {
      console.error(e);
    }
    current = null;
  }
  for (const [, p] of persistent) {
    try {
      p.module.destroy?.();
    } catch (e) {
      console.error(e);
    }
    p.container.remove();
  }
  persistent.clear();
}

export const knownPaths = ROUTES.map((r) => r.path);
