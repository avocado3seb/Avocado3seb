// App-Hülle: Seitenleiste (Desktop), Schiene (Tablet), Kopf- und Tab-Leiste (Smartphone),
// öffentlicher Kopf für Besucher, Fußzeile, Wartungshinweis.
import { h, icon, clear, $$ } from './lib/dom.js';
import { state, isAdmin, emit } from './store.js';
import { t, getLanguage, LANGUAGES } from './i18n.js';
import { logo } from './components/logo.js';
import { avatarEl, openMenu, toastError } from './components/ui.js';
import { openFeedbackDialog, openShortcutsDialog } from './components/dialogs.js';
import { applyTheme } from './lib/theme.js';
import { saveSettings, logout } from './lib/actions.js';
import { navigate } from './router.js';

const MAIN_NAV = [
  { path: '/', icon: 'home', label: 'nav.home' },
  { path: '/browser', icon: 'compass', label: 'nav.browser' },
  { path: '/favorites', icon: 'star', label: 'nav.favorites' },
  { path: '/saved', icon: 'bookmark', label: 'nav.saved' },
  { path: '/history', icon: 'clock', label: 'nav.history' },
];
const INSIGHT_NAV = [{ path: '/stats', icon: 'bar-chart-2', label: 'nav.stats' }];
const ACCOUNT_NAV = [
  { path: '/settings', icon: 'settings', label: 'nav.settings' },
  { path: '/profile', icon: 'user', label: 'nav.profile' },
];
const ADMIN_NAV = [{ path: '/admin', icon: 'shield', label: 'nav.admin' }];
const HELP_NAV = [
  { path: '/help', icon: 'life-buoy', label: 'nav.help' },
  { path: '/faq', icon: 'help-circle', label: 'nav.faq' },
  { path: '/contact', icon: 'mail', label: 'nav.contact' },
];
const LEGAL_LINKS = [
  { path: '/imprint', label: 'nav.imprint' },
  { path: '/privacy', label: 'nav.privacy' },
  { path: '/about', label: 'nav.about' },
];

let active = null; // { setRoute }

const versionText = () => `v${state.meta?.version || '1.0.0'} · ${state.meta?.edition || 'Ultimate Edition'}`;
const isLight = () => document.documentElement.getAttribute('data-mode') === 'light';

async function toggleMode() {
  const next = isLight() ? 'dark' : 'light';
  const current = state.settings || { theme: document.documentElement.getAttribute('data-theme') || 'nexus', animations: !document.documentElement.hasAttribute('data-anim') };
  applyTheme({ ...current, mode: next });
  if (state.user) {
    try {
      await saveSettings({ mode: next });
    } catch (e) {
      toastError(e);
    }
  }
}

function modeButton(extra = '') {
  return h('button', { class: ['btn', 'btn-ghost', 'btn-icon', 'btn-sm', extra], type: 'button', 'aria-label': t('theme.toggle'), title: t('theme.toggle'), onClick: toggleMode },
    h('span', { class: 'mode-ico ico-dark' }, icon('moon', 20)), h('span', { class: 'mode-ico ico-light' }, icon('sun', 20)));
}

function languageSwitch() {
  const current = getLanguage();
  return h('div', { class: 'segmented seg-sm', role: 'group', 'aria-label': t('settings.language') },
    LANGUAGES.map((l) => h('button', { type: 'button', 'aria-pressed': String(l.code === current), title: l.name, onClick: () => emit('language', l.code) }, l.code.toUpperCase())));
}

function navLink(item, extraClass = 'nav-item') {
  return h('a', { class: extraClass, href: item.path, 'data-link': true, 'data-path': item.path, title: t(item.label) },
    icon(item.icon, 22), h('span', { class: 'label' }, t(item.label)));
}

function markCurrent(rootEl, route) {
  for (const a of $$('[data-path]', rootEl)) {
    if (route && a.dataset.path === route.path) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

function userMenuItems() {
  const items = [
    { heading: true, label: `@${state.user.username}` },
    { label: t('nav.profile'), icon: 'user', href: '/profile' },
    { label: t('nav.settings'), icon: 'settings', href: '/settings' },
    { label: t('nav.help'), icon: 'life-buoy', href: '/help' },
    { label: t('feedback.open'), icon: 'message-circle', onClick: openFeedbackDialog },
    { label: t('shortcuts.title'), icon: 'command', onClick: openShortcutsDialog },
    { sep: true },
    { label: t('auth.logout'), icon: 'log-out', danger: true, onClick: () => logout().catch(toastError) },
  ];
  if (isAdmin()) items.splice(3, 0, { label: t('nav.admin'), icon: 'shield', href: '/admin' });
  return items;
}

function userCard() {
  const u = state.user;
  const btn = h('button', { class: 'user-card', type: 'button', 'aria-haspopup': 'menu', 'aria-label': t('nav.account') },
    avatarEl(u, 38),
    h('span', { class: 'who' }, h('b', {}, u.displayName || u.username), h('span', {}, `@${u.username}`)),
    icon('more-vertical', 18));
  btn.addEventListener('click', () => openMenu(btn, userMenuItems(), { placement: 'top', align: 'start' }));
  return btn;
}

function footer(extra) {
  const year = new Date().getFullYear();
  return h('footer', { class: 'page-footer' },
    h('span', {}, `© ${year} NEXUS PROXY · ${versionText()}`),
    h('nav', { 'aria-label': t('footer.links') },
      [...LEGAL_LINKS, { path: '/help', label: 'nav.help' }, { path: '/faq', label: 'nav.faq' }, { path: '/contact', label: 'nav.contact' }]
        .map((l) => h('a', { href: l.path, 'data-link': true }, t(l.label))),
      extra));
}

// ── Angemeldet ──────────────────────────────────────────────────────
function userShell(root) {
  const nav = h('nav', { class: 'sidebar-nav', 'aria-label': t('nav.main') },
    MAIN_NAV.map((i) => navLink(i)),
    h('div', { class: 'nav-group-label' }, t('nav.group.insights')),
    INSIGHT_NAV.map((i) => navLink(i)),
    h('div', { class: 'nav-group-label' }, t('nav.group.account')),
    ACCOUNT_NAV.map((i) => navLink(i)),
    isAdmin() ? ADMIN_NAV.map((i) => navLink(i)) : null,
    h('div', { class: 'nav-group-label' }, t('nav.group.help')),
    HELP_NAV.map((i) => navLink(i)));

  const sidebar = h('aside', { class: 'sidebar' },
    logo({ size: 40 }),
    nav,
    h('div', { class: 'sidebar-foot' },
      h('div', { class: 'sidebar-actions' },
        h('button', { class: 'btn btn-sm sidebar-feedback', type: 'button', onClick: openFeedbackDialog }, icon('message-circle', 18), h('span', { class: 'label' }, t('feedback.open'))),
        modeButton()),
      userCard(),
      h('div', { class: 'sidebar-links' }, LEGAL_LINKS.map((l) => h('a', { href: l.path, 'data-link': true }, t(l.label)))),
      h('div', { class: 'version-tag' }, versionText())));

  const topbar = h('header', { class: 'topbar' },
    logo({ size: 34 }),
    h('span', { class: 'spacer' }),
    modeButton(),
    h('button', { class: 'btn btn-ghost btn-icon btn-sm', type: 'button', 'aria-label': t('nav.account'), onClick: (e) => openMenu(e.currentTarget, userMenuItems(), { align: 'end' }) }, avatarEl(state.user, 32)));

  const banner = h('div', { class: 'banner warn', role: 'status', hidden: true },
    icon('tool', 18), h('span', {}, t('maintenance.adminBanner')), h('a', { href: '/admin', 'data-link': true }, t('nav.admin')));
  const host = h('main', { class: 'main-host', id: 'main' });
  const mainCol = h('div', { class: 'main' }, topbar, banner, host, footer());

  const more = h('button', { type: 'button', 'aria-haspopup': 'menu', 'aria-label': t('nav.more') }, icon('menu', 22), h('span', {}, t('nav.more')));
  more.addEventListener('click', () => {
    const items = [
      { label: t('nav.saved'), icon: 'bookmark', href: '/saved' },
      { label: t('nav.history'), icon: 'clock', href: '/history' },
      { label: t('nav.settings'), icon: 'settings', href: '/settings' },
      { label: t('nav.profile'), icon: 'user', href: '/profile' },
      ...(isAdmin() ? [{ label: t('nav.admin'), icon: 'shield', href: '/admin' }] : []),
      { sep: true },
      { label: t('nav.help'), icon: 'life-buoy', href: '/help' },
      { label: t('nav.faq'), icon: 'help-circle', href: '/faq' },
      { label: t('nav.contact'), icon: 'mail', href: '/contact' },
      { label: t('feedback.open'), icon: 'message-circle', onClick: openFeedbackDialog },
      { sep: true },
      ...LEGAL_LINKS.map((l) => ({ label: t(l.label), icon: 'file-text', href: l.path })),
      { sep: true },
      { label: t('auth.logout'), icon: 'log-out', danger: true, onClick: () => logout().catch(toastError) },
    ];
    openMenu(more, items, { align: 'end', placement: 'top' });
  });
  const bottom = h('nav', { class: 'bottomnav', 'aria-label': t('nav.main') },
    [MAIN_NAV[0], MAIN_NAV[1], MAIN_NAV[2], INSIGHT_NAV[0]].map((i) => h('a', { href: i.path, 'data-link': true, 'data-path': i.path }, icon(i.icon, 22), h('span', {}, t(`nav.short.${i.label.split('.')[1]}`)))),
    more);

  const app = h('div', { class: 'app' }, sidebar, mainCol, bottom);
  clear(root).append(app);

  return {
    host,
    setRoute(route, view) {
      markCurrent(app, route);
      app.dataset.view = view;
      const m = state.meta?.maintenance;
      banner.hidden = !(m?.enabled && isAdmin());
      more.toggleAttribute('data-active', !!route && ['/saved', '/history', '/settings', '/profile', '/admin', '/help', '/faq', '/contact'].includes(route.path));
    },
  };
}

// ── Besucher ────────────────────────────────────────────────────────
function publicShell(root) {
  const links = [
    { path: '/welcome', label: 'nav.welcome' },
    { path: '/help', label: 'nav.help' },
    { path: '/faq', label: 'nav.faq' },
    { path: '/about', label: 'nav.about' },
    { path: '/contact', label: 'nav.contact' },
  ];
  const menuBtn = h('button', { class: 'btn btn-ghost btn-icon btn-sm pub-menu', type: 'button', 'aria-label': t('nav.more'), 'aria-haspopup': 'menu' }, icon('menu', 22));
  menuBtn.addEventListener('click', () => openMenu(menuBtn, [
    ...links.map((l) => ({ label: t(l.label), icon: l.path === '/welcome' ? 'home' : l.path === '/help' ? 'life-buoy' : l.path === '/faq' ? 'help-circle' : l.path === '/about' ? 'info' : 'mail', href: l.path })),
    { sep: true },
    ...LEGAL_LINKS.filter((l) => l.path !== '/about').map((l) => ({ label: t(l.label), icon: 'file-text', href: l.path })),
    { sep: true },
    { label: t('auth.login'), icon: 'log-in', href: '/login' },
  ], { align: 'end' }));

  const head = h('header', { class: 'pub-head' },
    logo({ size: 38, href: '/welcome' }),
    h('nav', { 'aria-label': t('nav.main') }, links.map((l) => h('a', { href: l.path, 'data-link': true, 'data-path': l.path }, t(l.label)))),
    h('div', { class: 'actions' },
      languageSwitch(),
      modeButton(),
      h('a', { class: 'btn btn-sm btn-ghost pub-login', href: '/login', 'data-link': true, 'data-path': '/login' }, t('auth.login')),
      state.meta?.registration === 'closed' ? null : h('a', { class: 'btn btn-sm btn-primary', href: '/register', 'data-link': true, 'data-path': '/register' }, t('auth.register')),
      menuBtn));
  const host = h('main', { class: 'main-host', id: 'main' });
  const wrap = h('div', { class: 'pub-main' }, head, host, footer());
  clear(root).append(wrap);
  return {
    host,
    setRoute(route, view) {
      markCurrent(wrap, route);
      wrap.dataset.view = view;
    },
  };
}

export function buildShell(root) {
  active = state.user ? userShell(root) : publicShell(root);
  return active;
}

export const shellRoute = (route, view) => active?.setRoute(route, view);

// ── Globale Tastenkürzel ────────────────────────────────────────────
const typing = (e) => {
  const el = e.target;
  return el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
};

export function installShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (!state.user || e.defaultPrevented) return;
    const mod = e.ctrlKey || e.metaKey;
    if ((e.key === '/' && !typing(e) && !mod && !e.altKey) || (mod && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      const box = document.querySelector('[data-omnibox]');
      if (box) {
        box.focus();
        box.select?.();
      } else {
        navigate('/').then(() => setTimeout(() => document.querySelector('[data-omnibox]')?.focus(), 80));
      }
    } else if (e.key === '?' && !typing(e) && !mod) {
      e.preventDefault();
      openShortcutsDialog();
    }
  });
}
