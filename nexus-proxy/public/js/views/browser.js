// Der Proxy-Browser: Tabs, Navigation (zurück/vor/neu laden/Startseite), Ladebalken, Favoriten & Lesezeichen.
// Die Ansicht ist "persistent": beim Wechsel zu anderen Seiten bleiben Tabs und geladene Inhalte im Hintergrund erhalten.
import { h, icon, clear } from '../lib/dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { t } from '../i18n.js';
import { buildProxyUrl } from '../shared/proxyurl.js';
import { hostLabel } from '../shared/omnibox.js';
import { createOmnibox } from '../components/omnibox.js';
import { openMenu, siteIcon, toast, toastError, errorMessage, copyText, confirmDialog } from '../components/ui.js';
import { openDomainRequestDialog, openShortcutsDialog } from '../components/dialogs.js';
import { loadAllowlist, loadFavorites, findFavorite } from '../lib/actions.js';
import { browserHref } from '../lib/navigate.js';
import { navigate } from '../router.js';
import { logoMark } from '../components/logo.js';

export const persistent = true;

const MAX_TABS = 12;
const LOAD_TIMEOUT_MS = 40_000;
const rid = () => Math.random().toString(36).slice(2, 10);

let S = null; // Zustand der gemounteten Ansicht

const storageKey = () => `nexus.tabs.${state.user?.id ?? 'x'}`;

function safeUrl(raw) {
  try {
    const u = new URL(String(raw));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    return u.href;
  } catch {
    return null;
  }
}

function persist() {
  if (!S) return;
  try {
    localStorage.setItem(storageKey(), JSON.stringify({ active: S.activeId, tabs: S.tabs.map((x) => ({ id: x.id, url: x.url, title: x.title })) }));
  } catch { /* Speicher evtl. gesperrt */ }
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()) || 'null');
    if (saved && Array.isArray(saved.tabs)) {
      const tabs = saved.tabs.slice(0, MAX_TABS).map((x) => ({ id: String(x.id || rid()), url: safeUrl(x.url) || '', title: String(x.title || '').slice(0, 200) }));
      if (tabs.length) return { tabs, active: tabs.some((x) => x.id === saved.active) ? saved.active : tabs[0].id };
    }
  } catch { /* beschädigt → neu beginnen */ }
  return null;
}

export function mount(container) {
  const restored = restore();
  S = {
    container,
    tabs: [],
    activeId: null,
    ticket: null,
    ticketAt: 0,
    ticketTtl: 0,
    listeners: [],
    saved: null, // gespeicherte Seite zum aktiven Tab
    omni: null,
    el: {},
    active: true,
  };
  for (const r of restored?.tabs || [{ id: rid(), url: '', title: '' }]) S.tabs.push(newTabObject(r));
  S.activeId = restored?.active || S.tabs[0].id;

  buildChrome();
  on(window, 'message', onMessage);
  on(window, 'keydown', onKey);
  switchTo(S.activeId, { initial: true });
  Promise.allSettled([loadFavorites(), loadAllowlist()]).then(() => {
    if (!S) return;
    refreshNewTabPages();
    paintMarks();
  });
  handleParams(new URLSearchParams(location.search));
  return undefined;
}

export function activate(ctx) {
  if (!S) return;
  S.active = true;
  handleParams(ctx.params);
  syncUi();
}

export function deactivate() {
  if (S) S.active = false;
  persist();
}

export function destroy() {
  if (!S) return;
  persist();
  for (const off of S.listeners) off();
  for (const tab of S.tabs) clearTimeout(tab.timer);
  clearInterval(S.progressTimer);
  S.omni?.destroy();
  S = null;
}

// ── Hilfsfunktionen ──────────────────────────────────────────────────
function on(target, type, fn) {
  target.addEventListener(type, fn);
  S.listeners.push(() => target.removeEventListener(type, fn));
}

function newTabObject({ id = rid(), url = '', title = '' } = {}) {
  return { id, url, title, loading: false, progress: 0, error: null, frame: null, hist: url ? [{ url, title }] : [], idx: url ? 0 : -1, nav: null, timer: 0, timedOut: false };
}

const activeTab = () => S.tabs.find((x) => x.id === S.activeId);
const tabLabel = (tab) => tab.title || (tab.url ? hostLabel(tab.url) : t('browser.newTab'));

function handleParams(params) {
  const open = params.get('open');
  if (!open) return;
  history.replaceState({}, '', '/browser');
  const url = safeUrl(open);
  if (!url) return;
  const cur = activeTab();
  if (params.get('tab') !== 'new' && cur && !cur.url) go(cur, url);
  else openTab(url);
}

// ── Ticket ───────────────────────────────────────────────────────────
async function getTicket(force = false) {
  const age = Date.now() - S.ticketAt;
  if (!force && S.ticket && age < (S.ticketTtl * 1000) / 2) return S.ticket;
  const res = await api.get('/proxy/ticket');
  S.ticket = res.ticket;
  S.ticketTtl = res.ttl;
  S.ticketAt = Date.now();
  return S.ticket;
}

// ── Tabs ─────────────────────────────────────────────────────────────
function openTab(url = '', { background = false } = {}) {
  if (S.tabs.length >= MAX_TABS) {
    toast(t('browser.maxTabs', { n: MAX_TABS }), { type: 'error' });
    return null;
  }
  const tab = newTabObject({ url: '' });
  const at = S.tabs.findIndex((x) => x.id === S.activeId);
  S.tabs.splice(at + 1, 0, tab);
  if (!background) switchTo(tab.id, { initial: !!url });
  if (url) go(tab, url);
  else {
    renderTabs();
    persist();
    if (!background) setTimeout(() => S.omni?.input.focus(), 50);
  }
  return tab;
}

function closeTab(id) {
  const i = S.tabs.findIndex((x) => x.id === id);
  if (i < 0) return;
  const [tab] = S.tabs.splice(i, 1);
  clearTimeout(tab.timer);
  tab.frame?.remove();
  tab.page?.remove();
  if (!S.tabs.length) {
    const fresh = newTabObject();
    S.tabs.push(fresh);
    switchTo(fresh.id);
    return;
  }
  if (S.activeId === id) switchTo(S.tabs[Math.min(i, S.tabs.length - 1)].id);
  else {
    renderTabs();
    persist();
  }
}

function switchTo(id, { initial = false } = {}) {
  S.activeId = id;
  const tab = activeTab();
  if (!tab) return;
  if (tab.url && !tab.frame && !tab.error) go(tab, tab.url, 'replace');
  ensureNewTabPage(tab);
  for (const x of S.tabs) {
    if (x.frame) x.frame.hidden = x.id !== id;
    if (x.page) x.page.hidden = x.id !== id || !!x.url;
  }
  renderTabs();
  syncUi();
  persist();
  if (!initial && !tab.url) setTimeout(() => S.omni?.input.focus(), 50);
}

// ── Navigation ───────────────────────────────────────────────────────
function newFrame(tab) {
  const frame = h('iframe', {
    class: 'frame', title: tabLabel(tab), sandbox: 'allow-scripts allow-forms', referrerpolicy: 'no-referrer', allow: '', 'data-tab': tab.id,
  });
  frame.addEventListener('load', () => {
    if (tab.frame !== frame) return;
    if (tab.loading) finishLoad(tab);
    // Nicht-HTML-Antworten (Bilder, Text) melden sich nicht per Nachricht – Verlauf trotzdem fortschreiben.
    setTimeout(() => {
      if (S && tab.frame === frame && tab.nav && tab.url) syncHistory(tab, tab.url, tab.title);
    }, 500);
  });
  return frame;
}

async function go(tab, url, mode = 'push') {
  const target = safeUrl(url);
  if (!target) {
    toast(t('omnibox.err.bad_url'), { type: 'error' });
    return;
  }
  tab.url = target;
  tab.error = null;
  tab.timedOut = false;
  tab.nav = { mode };
  if (tab.page) tab.page.hidden = true;
  startLoading(tab);
  let ticket;
  try {
    ticket = await getTicket();
  } catch (e) {
    failTab(tab, e);
    return;
  }
  if (!S || !S.tabs.includes(tab)) return;
  const src = buildProxyUrl(ticket, target, { upgradeHttp: !state.meta?.insecureUpstream });
  if (!src) {
    failTab(tab, { code: 'ERROR' });
    return;
  }
  const old = tab.frame;
  tab.frame = newFrame(tab);
  tab.frame.hidden = tab.id !== S.activeId;
  if (old) old.replaceWith(tab.frame);
  else S.el.frames.append(tab.frame);
  tab.frame.src = src;
  syncUi();
  renderTabs();
  persist();
}

function startLoading(tab) {
  tab.loading = true;
  tab.progress = 8;
  clearTimeout(tab.timer);
  tab.timer = setTimeout(() => {
    if (!tab.loading) return;
    tab.loading = false;
    tab.timedOut = true;
    tab.progress = 0;
    syncUi();
    renderTabs();
  }, LOAD_TIMEOUT_MS);
  if (!S.progressTimer) {
    S.progressTimer = setInterval(() => {
      let any = false;
      for (const x of S.tabs) {
        if (x.loading) {
          any = true;
          x.progress += (92 - x.progress) * 0.07;
        }
      }
      paintProgress();
      if (!any) {
        clearInterval(S.progressTimer);
        S.progressTimer = 0;
      }
    }, 180);
  }
  paintProgress();
  renderTabs();
}

function finishLoad(tab) {
  clearTimeout(tab.timer);
  tab.loading = false;
  tab.progress = 100;
  paintProgress();
  setTimeout(() => {
    if (!tab.loading) {
      tab.progress = 0;
      paintProgress();
    }
  }, 450);
  renderTabs();
  syncUi();
}

function failTab(tab, err) {
  clearTimeout(tab.timer);
  tab.loading = false;
  tab.progress = 0;
  tab.error = err?.code || 'ERROR';
  tab.errorMessage = errorMessage(err);
  paintProgress();
  renderTabs();
  syncUi();
}

function paintProgress() {
  const tab = activeTab();
  const bar = S.el.bar;
  if (!tab || !bar) return;
  const p = tab.progress;
  bar.style.width = `${p}%`;
  S.el.progress.classList.toggle('on', p > 0 && p < 100);
  S.el.progress.classList.toggle('done', p >= 100);
}

function back() {
  const tab = activeTab();
  if (!tab || tab.idx <= 0) return;
  tab.idx--;
  go(tab, tab.hist[tab.idx].url, 'traverse');
}
function forward() {
  const tab = activeTab();
  if (!tab || tab.idx >= tab.hist.length - 1) return;
  tab.idx++;
  go(tab, tab.hist[tab.idx].url, 'traverse');
}
function reload() {
  const tab = activeTab();
  if (tab?.url) go(tab, tab.url, 'replace');
}
function home() {
  const tab = activeTab();
  if (!tab) return;
  clearTimeout(tab.timer);
  tab.loading = false;
  tab.progress = 0;
  tab.url = '';
  tab.title = '';
  tab.error = null;
  tab.timedOut = false;
  tab.frame?.remove();
  tab.frame = null;
  tab.hist = [];
  tab.idx = -1;
  ensureNewTabPage(tab);
  switchTo(tab.id);
  setTimeout(() => S.omni?.input.focus(), 50);
}

// ── Nachrichten aus dem Seiten-Frame ─────────────────────────────────
function onMessage(e) {
  const d = e.data;
  if (!S || !d || typeof d !== 'object' || d.nexus !== 1) return;
  const tab = S.tabs.find((x) => x.frame?.contentWindow === e.source);
  if (!tab) return;
  const title = typeof d.title === 'string' ? d.title.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  switch (d.type) {
    case 'title':
    case 'loaded': {
      const real = safeUrl(d.url);
      if (real) tab.url = real;
      if (title) tab.title = title;
      else if (real && d.type === 'loaded') tab.title = '';
      if (d.type === 'loaded') {
        tab.error = d.error || null;
        syncHistory(tab, real, title);
        finishLoad(tab);
        if (real && !d.error && (d.status || 200) < 400) recordHistory(tab);
      }
      renderTabs();
      syncUi();
      persist();
      break;
    }
    case 'navigating':
      tab.nav = { mode: 'push' };
      startLoading(tab);
      break;
    case 'hover': {
      const u = safeUrl(d.url);
      S.el.status.textContent = u || '';
      S.el.status.hidden = !u;
      break;
    }
    case 'open-tab': {
      const u = safeUrl(d.url);
      if (u) openTab(u);
      break;
    }
    case 'action':
      if (d.action === 'back') back();
      else if (d.action === 'forward') forward();
      else if (d.action === 'reload') reload();
      else if (d.action === 'home') home();
      else if (d.action === 'request-domain') openDomainRequestDialog(String(d.data || '').slice(0, 253));
      break;
    default:
  }
}

/** Hält den Verlaufsstapel eines Tabs synchron – auch bei Navigation innerhalb der Seite oder Browser-Zurück. */
function syncHistory(tab, real, title) {
  if (!real) return;
  const mode = tab.nav?.mode;
  tab.nav = null;
  if (mode === 'replace' || mode === 'traverse') {
    if (tab.hist[tab.idx]) tab.hist[tab.idx] = { url: real, title };
    else {
      tab.hist = [{ url: real, title }];
      tab.idx = 0;
    }
    return;
  }
  const cur = tab.hist[tab.idx];
  if (cur?.url === real) {
    cur.title = title || cur.title;
  } else if (!mode && tab.hist[tab.idx - 1]?.url === real) {
    tab.idx--; // Zurück-Taste des Browsers innerhalb des Frames
  } else if (!mode && tab.hist[tab.idx + 1]?.url === real) {
    tab.idx++;
  } else {
    tab.hist = tab.hist.slice(0, tab.idx + 1);
    tab.hist.push({ url: real, title });
    tab.idx = tab.hist.length - 1;
  }
}

let lastRecorded = '';
function recordHistory(tab) {
  const key = `${tab.id}|${tab.url}`;
  if (key === lastRecorded || !state.settings?.privacy?.saveHistory) return;
  lastRecorded = key;
  api.post('/history', { url: tab.url, title: tab.title || '' }).catch(() => {});
}

// ── Aktionen: Favorit & Lesezeichen ──────────────────────────────────
async function syncMarks() {
  const tab = activeTab();
  S.saved = null;
  if (tab?.url && S.active !== false) {
    try {
      const r = await api.get(`/saved/by-url/lookup?url=${encodeURIComponent(tab.url)}`);
      if (activeTab() === tab) S.saved = r.saved;
    } catch { /* Anzeige bleibt neutral */ }
  }
  paintMarks();
}

function paintMarks() {
  const tab = activeTab();
  if (!S.el.star) return;
  const fav = tab?.url ? findFavorite(normalizeFavUrl(tab.url)) : null;
  S.el.star.classList.toggle('on', !!fav);
  S.el.star.setAttribute('aria-pressed', String(!!fav));
  S.el.star.title = fav ? t('browser.removeFavorite') : t('browser.addFavorite');
  S.el.star.disabled = !tab?.url;
  S.el.bookmark.classList.toggle('on', !!S.saved);
  S.el.bookmark.setAttribute('aria-pressed', String(!!S.saved));
  S.el.bookmark.title = S.saved ? t('browser.removeSaved') : t('browser.savePage');
  S.el.bookmark.disabled = !tab?.url;
}

const normalizeFavUrl = (url) => {
  try {
    const u = new URL(url);
    u.hash = '';
    return u.href;
  } catch {
    return url;
  }
};

async function toggleFavorite() {
  const tab = activeTab();
  if (!tab?.url) return;
  const url = normalizeFavUrl(tab.url);
  const fav = findFavorite(url);
  try {
    if (fav) {
      await api.delete(`/favorites/${fav.id}`);
      state.favorites = state.favorites.filter((f) => f.id !== fav.id);
      toast(t('browser.favoriteRemoved'), { type: 'info', action: { label: t('common.undo'), onClick: () => api.post('/favorites', { title: fav.title, url: fav.url, categoryId: fav.categoryId }).then(() => loadFavorites(true)).then(paintMarks).catch(toastError) } });
    } else {
      const res = await api.post('/favorites', { title: (tab.title || hostLabel(url)).slice(0, 80), url });
      state.favorites.push(res.favorite);
      toast(t('browser.favoriteAdded'), { action: { label: t('browser.manage'), onClick: () => navigate('/favorites') } });
    }
  } catch (e) {
    if (e.code === 'DOMAIN_NOT_ALLOWED') openDomainRequestDialog(hostLabel(url));
    else toastError(e);
  }
  paintMarks();
}

async function toggleSaved() {
  const tab = activeTab();
  if (!tab?.url) return;
  try {
    if (S.saved) {
      await api.delete(`/saved/${S.saved.id}`);
      S.saved = null;
      toast(t('browser.savedRemoved'), { type: 'info' });
    } else {
      const res = await api.post('/saved', { title: (tab.title || hostLabel(tab.url)).slice(0, 160), url: tab.url });
      S.saved = res.saved;
      toast(t('browser.savedAdded'), { action: { label: t('browser.manage'), onClick: () => navigate('/saved') } });
    }
  } catch (e) {
    if (e.code === 'ALREADY_EXISTS') await syncMarks();
    else toastError(e);
  }
  paintMarks();
}

// ── Oberfläche ───────────────────────────────────────────────────────
function iconBtn(name, label, onClick, extra = '') {
  const b = h('button', { class: ['tb-btn', extra], type: 'button', 'aria-label': label, title: label }, icon(name, 19));
  b.addEventListener('click', onClick);
  return b;
}

function buildChrome() {
  const el = S.el;
  el.back = iconBtn('arrow-left', t('browser.back'), back);
  el.forward = iconBtn('arrow-right', t('browser.forward'), forward, 'tb-forward');
  el.reload = iconBtn('rotate-cw', t('browser.reload'), reload);
  el.home = iconBtn('home', t('browser.home'), home, 'tb-home');
  el.lock = h('span', { class: 'omni-lock', title: t('browser.secure') }, icon('lock', 16));
  el.star = iconBtn('star', t('browser.addFavorite'), toggleFavorite, 'tb-mark tb-star');
  el.bookmark = iconBtn('bookmark', t('browser.savePage'), toggleSaved, 'tb-mark tb-bookmark');
  el.tabsBtn = h('button', { class: 'tb-btn tb-tabs', type: 'button', 'aria-label': t('browser.tabs'), title: t('browser.tabs') }, h('span', { class: 'tabs-count' }, '1'));
  el.tabsBtn.addEventListener('click', () => openMenu(el.tabsBtn, [
    { heading: true, label: t('browser.tabs') },
    ...S.tabs.map((x) => ({ label: tabLabel(x), icon: x.id === S.activeId ? 'check' : 'globe', onClick: () => switchTo(x.id) })),
    { sep: true },
    { label: t('browser.newTab'), icon: 'plus', onClick: () => openTab() },
  ], { align: 'end' }));
  el.more = iconBtn('more-vertical', t('common.more'), () => openMenu(el.more, moreItems(), { align: 'end' }));

  S.omni = createOmnibox({
    variant: 'toolbar',
    onSubmit: (r) => {
      const tab = activeTab();
      if (tab) go(tab, r.url);
    },
    leading: [el.lock],
    trailing: [el.star, el.bookmark],
    placeholder: t('browser.addressPlaceholder'),
  });
  S.omni.input.addEventListener('focus', () => setTimeout(() => S.omni.input.select(), 0));

  el.tabbar = h('div', { class: 'tabbar', role: 'tablist', 'aria-label': t('browser.tabs') });
  el.newTab = h('button', { class: 'tb-btn tab-new', type: 'button', 'aria-label': t('browser.newTab'), title: `${t('browser.newTab')} (Alt+T)`, onClick: () => openTab() }, icon('plus', 18));
  el.progress = h('div', { class: 'load-progress', role: 'progressbar', 'aria-label': t('browser.loading'), 'aria-hidden': 'true' }, el.bar = h('span', {}));
  el.frames = h('div', { class: 'frames' });
  el.status = h('div', { class: 'frame-status', hidden: true });
  el.overlay = h('div', { class: 'frame-overlay', hidden: true });

  S.container.append(
    h('div', { class: 'browser' },
      h('div', { class: 'tabstrip' }, el.tabbar, el.newTab),
      h('div', { class: 'toolbar' }, el.back, el.forward, el.reload, el.home, S.omni.el, el.tabsBtn, el.more),
      el.progress,
      h('div', { class: 'stage' }, el.frames, el.overlay, el.status)));
}

function moreItems() {
  const tab = activeTab();
  return [
    { label: t('browser.newTab'), icon: 'plus', onClick: () => openTab() },
    { label: t('browser.duplicate'), icon: 'copy', onClick: () => tab?.url && openTab(tab.url) },
    { label: t('browser.closeOthers'), icon: 'x-circle', onClick: closeOthers },
    { sep: true },
    { label: t('browser.forward'), icon: 'arrow-right', onClick: forward },
    { label: t('browser.home'), icon: 'home', onClick: home },
    { label: t('browser.copyAddress'), icon: 'link', onClick: () => tab?.url && copyText(tab.url)?.then(() => toast(t('common.copied'), { type: 'info' })) },
    { label: t('browser.fullscreen'), icon: 'maximize-2', onClick: toggleFullscreen },
    { sep: true },
    { label: t('nav.history'), icon: 'clock', href: '/history' },
    { label: t('nav.favorites'), icon: 'star', href: '/favorites' },
    { label: t('browser.requestSite'), icon: 'shield', onClick: () => openDomainRequestDialog(tab?.url ? hostLabel(tab.url) : '') },
    { label: t('shortcuts.title'), icon: 'command', onClick: openShortcutsDialog },
  ];
}

async function closeOthers() {
  if (S.tabs.length < 2) return;
  if (!(await confirmDialog({ title: t('browser.closeOthers'), message: t('browser.closeOthersText', { n: S.tabs.length - 1 }), confirmLabel: t('browser.closeOthers') }))) return;
  for (const x of [...S.tabs]) if (x.id !== S.activeId) closeTab(x.id);
}

function toggleFullscreen() {
  const stage = S.container;
  if (document.fullscreenElement) document.exitFullscreen();
  else stage.requestFullscreen?.().catch(() => toast(t('browser.fullscreenFail'), { type: 'error' }));
}

function renderTabs() {
  const bar = S.el.tabbar;
  clear(bar);
  for (const tab of S.tabs) {
    const isActive = tab.id === S.activeId;
    const el = h('div', { class: ['tab', isActive && 'active', tab.loading && 'loading'], role: 'tab', 'aria-selected': String(isActive), tabindex: isActive ? 0 : -1, title: tabLabel(tab), 'data-id': tab.id },
      tab.loading ? h('span', { class: 'spinner tab-spin' }) : tab.url ? siteIcon(hostLabel(tab.url), hostLabel(tab.url), 18) : h('span', { class: 'tab-ico' }, icon('compass', 15)),
      h('span', { class: 'tab-title truncate' }, tabLabel(tab)),
      h('button', { class: 'tab-close', type: 'button', 'aria-label': t('browser.closeTab'), title: t('browser.closeTab') }, icon('x', 14)));
    el.addEventListener('click', (e) => {
      if (e.target.closest('.tab-close')) closeTab(tab.id);
      else switchTo(tab.id);
    });
    el.addEventListener('auxclick', (e) => {
      if (e.button === 1) {
        e.preventDefault();
        closeTab(tab.id);
      }
    });
    el.addEventListener('keydown', (e) => {
      const i = S.tabs.indexOf(tab);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const next = S.tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + S.tabs.length) % S.tabs.length];
        switchTo(next.id);
        bar.querySelector(`[data-id="${next.id}"]`)?.focus();
      } else if (e.key === 'Delete') closeTab(tab.id);
    });
    bar.append(el);
  }
  S.el.tabsBtn.firstChild.textContent = String(S.tabs.length);
  bar.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function refreshNewTabPages() {
  for (const tab of S.tabs) {
    if (!tab.url && tab.page) {
      tab.page.remove();
      tab.page = null;
      ensureNewTabPage(tab);
    }
  }
}

function ensureNewTabPage(tab) {
  if (tab.url || tab.page) return;
  const favs = [...state.favorites].sort((a, b) => b.visitCount - a.visitCount).slice(0, 8);
  const featured = state.allowlist.filter((e) => e.featured).slice(0, 8);
  const entries = favs.length ? favs.map((f) => ({ title: f.title, host: f.host, url: f.url })) : featured.map((e) => ({ title: e.label, host: e.domain, url: e.startUrl }));
  const page = h('div', { class: 'newtab' },
    h('div', { class: 'newtab-inner' },
      h('div', { class: 'newtab-mark' }, logoMark(72)),
      h('h2', {}, t('browser.newTabTitle')),
      h('p', { class: 'muted' }, t('browser.newTabText')),
      entries.length ? h('div', { class: 'tiles newtab-tiles' }, entries.map((e) => {
        const a = h('a', { class: 'tile', href: browserHref(e.url), title: e.url }, siteIcon(e.title, e.host, 44), h('span', { class: 'tile-title truncate' }, e.title), h('span', { class: 'tile-sub truncate' }, e.host.replace(/^www\./, '')));
        a.addEventListener('click', (ev) => {
          ev.preventDefault();
          go(tab, e.url);
        });
        return a;
      })) : null,
      h('div', { class: 'newtab-hint muted' }, icon('shield', 16), t('browser.newTabSafe'))));
  tab.page = page;
  S.el.frames.append(page);
  page.hidden = tab.id !== S.activeId;
}

/** Spiegelt den Zustand des aktiven Tabs in der Leiste (Adresse, Schaltflächen, Overlay). */
function syncUi() {
  if (!S) return;
  const tab = activeTab();
  const el = S.el;
  if (!tab) return;
  const focused = document.activeElement === S.omni.input;
  if (!focused) S.omni.setValue(tab.url || '');
  el.back.disabled = !(tab.idx > 0);
  el.forward.disabled = !(tab.idx < tab.hist.length - 1);
  el.reload.disabled = !tab.url;
  el.reload.classList.toggle('spin', tab.loading);
  el.lock.hidden = !tab.url;
  el.status.hidden = true;
  paintProgress();
  const marksKey = `${tab.id}|${tab.url}`;
  if (S.marksKey !== marksKey) {
    S.marksKey = marksKey;
    syncMarks();
  } else paintMarks();
  // Overlay: Zeitüberschreitung / Ticketfehler
  const overlay = el.overlay;
  if (tab.timedOut || (tab.error && !tab.frame)) {
    clear(overlay).append(h('div', { class: 'overlay-card glass' },
      h('div', { class: 'empty-icon' }, icon(tab.timedOut ? 'clock' : 'wifi', 30)),
      h('h3', {}, tab.timedOut ? t('browser.timeoutTitle') : t('browser.loadFailedTitle')),
      h('p', { class: 'muted' }, tab.timedOut ? t('browser.timeoutText') : tab.errorMessage || t('err.INTERNAL')),
      h('div', { class: 'row wrap overlay-actions' },
        h('button', { class: 'btn btn-primary', type: 'button', onClick: reload }, icon('rotate-cw', 18), t('common.retry')),
        h('button', { class: 'btn', type: 'button', onClick: home }, icon('home', 18), t('browser.home')))));
    overlay.hidden = false;
  } else overlay.hidden = true;
}

// ── Tastaturkürzel (nur solange die Ansicht aktiv ist) ───────────────
function onKey(e) {
  if (!S?.active || e.defaultPrevented) return;
  const mod = e.ctrlKey || e.metaKey;
  if (e.altKey && !mod) {
    const k = e.key.toLowerCase();
    if (e.key === 'ArrowLeft') back();
    else if (e.key === 'ArrowRight') forward();
    else if (k === 't') openTab();
    else if (k === 'w') closeTab(S.activeId);
    else if (k === 'r') reload();
    else if (k === 'h') home();
    else return;
    e.preventDefault();
  } else if (e.key === 'F5' && !mod) {
    e.preventDefault();
    reload();
  }
}
