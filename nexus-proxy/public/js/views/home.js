// Startseite: Begrüßung, intelligente Suchleiste, Favoriten, zuletzt besucht, Mini-Dashboard.
import { h, icon, clear } from '../lib/dom.js';
import { api } from '../api.js';
import { state, lang } from '../store.js';
import { t, formatDate, relativeTime, formatNumber, formatMs } from '../i18n.js';
import { createOmnibox } from '../components/omnibox.js';
import { siteIcon, skeleton, emptyState, errorMessage } from '../components/ui.js';
import { loadAllowlist, loadFavorites } from '../lib/actions.js';
import { browserHref } from '../lib/navigate.js';
import { navigate } from '../router.js';
import { sparkline } from '../lib/charts.js';
import { hostLabel } from '../shared/omnibox.js';
import { siteDescription } from '../shared/siteDescriptions.js';
import { openDomainRequestDialog } from '../components/dialogs.js';

function greetingKey() {
  const hr = new Date().getHours();
  if (hr < 5) return 'night';
  if (hr < 11) return 'morning';
  if (hr < 17) return 'day';
  if (hr < 22) return 'evening';
  return 'night';
}

const card = (titleKey, iconName, body, action) => h('section', { class: 'card glass home-card' },
  h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon(iconName, 20), t(titleKey)), action || null),
  body);

const loadingList = (n = 4) => h('div', { class: 'stack' }, Array.from({ length: n }, () => h('div', { class: 'row' }, skeleton('44px', '44px', '14px'), h('div', { class: 'grow stack-s' }, skeleton('55%', '14px'), skeleton('35%', '11px')))));

function failed(e, retry) {
  return h('div', { class: 'empty small' }, h('p', { class: 'muted' }, errorMessage(e)), h('button', { class: 'btn btn-sm', type: 'button', onClick: retry }, t('common.retry')));
}

export function mount(container) {
  const user = state.user;
  const openResult = (r) => navigate(browserHref(r.url));

  const omni = createOmnibox({ variant: 'hero', onSubmit: openResult, autofocus: !window.matchMedia('(pointer: coarse)').matches });
  const quick = h('div', { class: 'quick-links', 'aria-label': t('home.popular') });

  const favBody = h('div', {}, loadingList(3));
  const recentBody = h('div', {}, loadingList(4));
  const dashBody = h('div', {}, h('div', { class: 'stack' }, skeleton('100%', '70px', '16px'), skeleton('100%', '90px', '16px')));
  const popularBody = h('div', {}, loadingList(3));

  container.append(
    h('section', { class: 'home-hero' },
      h('p', { class: 'eyebrow' }, formatDate(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })),
      h('h1', {}, t(`home.greet.${greetingKey()}`), ', ', h('span', { class: 'grad-text' }, user.displayName || user.username)),
      h('p', { class: 'hero-lead' }, t('home.lead')),
      omni.el, quick),
    h('div', { class: 'home-grid' },
      h('div', { class: 'stack-l' },
        card('home.favorites', 'star', favBody, h('a', { class: 'btn btn-ghost btn-sm', href: '/favorites', 'data-link': true }, t('home.manage'))),
        card('home.recent', 'clock', recentBody, h('a', { class: 'btn btn-ghost btn-sm', href: '/history', 'data-link': true }, t('home.allHistory')))),
      h('div', { class: 'stack-l' },
        card('home.dashboard', 'activity', dashBody, h('a', { class: 'btn btn-ghost btn-sm', href: '/stats', 'data-link': true }, t('home.details'))),
        card('home.popular', 'compass', popularBody),
        card('home.shortcuts', 'zap', h('div', { class: 'quick-grid' }, [
          ['/favorites', 'star', 'nav.favorites'], ['/saved', 'bookmark', 'nav.saved'], ['/history', 'clock', 'nav.history'],
          ['/stats', 'bar-chart-2', 'nav.stats'], ['/settings', 'settings', 'nav.settings'], ['/help', 'life-buoy', 'nav.help'],
        ].map(([href, ic, key]) => h('a', { class: 'quick-tile', href, 'data-link': true }, icon(ic, 22), h('span', {}, t(key)))))))));

  const tile = (f) => h('a', { class: 'tile', href: browserHref(f.url), 'data-link': true, title: f.url, onClick: () => api.post(`/favorites/${f.id}/visit`).catch(() => {}) },
    siteIcon(f.title, f.host, 48), h('span', { class: 'tile-title truncate' }, f.title), h('span', { class: 'tile-sub truncate' }, f.host.replace(/^www\./, '')));

  // Favoriten
  const loadFavs = async () => {
    try {
      await loadFavorites(true);
      clear(favBody);
      const favs = [...state.favorites].sort((a, b) => a.sortOrder - b.sortOrder).slice(0, 8);
      if (!favs.length) {
        favBody.append(emptyState({ icon: 'star', title: t('home.noFavorites'), text: t('home.noFavoritesText'), action: h('a', { class: 'btn btn-primary btn-sm', href: '/browser', 'data-link': true }, t('home.openBrowser')) }));
      } else favBody.append(h('div', { class: 'tiles' }, favs.map(tile)));
    } catch (e) {
      clear(favBody).append(failed(e, loadFavs));
    }
  };

  // Zuletzt besucht
  const loadRecent = async () => {
    try {
      const { items } = await api.get('/history/recent');
      clear(recentBody);
      if (!items.length) {
        recentBody.append(emptyState({ icon: 'clock', title: t('home.noRecent'), text: state.settings.privacy.saveHistory ? t('home.noRecentText') : t('home.historyOff') }));
        return;
      }
      recentBody.append(h('div', { class: 'list' }, items.slice(0, 6).map((it) => h('a', { class: 'list-row', href: browserHref(it.url), 'data-link': true },
        siteIcon(it.title || it.host, it.host, 40),
        h('div', { class: 'grow' }, h('div', { class: 'title truncate' }, it.title || hostLabel(it.url)), h('div', { class: 'sub truncate' }, `${hostLabel(it.url)} · ${relativeTime(it.visitedAt)}`)),
        icon('chevron-right', 18)))));
    } catch (e) {
      clear(recentBody).append(failed(e, loadRecent));
    }
  };

  // Dashboard
  const loadDash = async () => {
    try {
      const tz = -new Date().getTimezoneOffset();
      const s = await api.get(`/stats?days=7&tz=${tz}`);
      clear(dashBody);
      const kpi = (label, value, ic) => h('div', { class: 'kpi-mini' }, h('span', { class: 'kpi-ico' }, icon(ic, 16)), h('b', {}, value), h('span', {}, label));
      dashBody.append(
        h('div', { class: 'kpi-row' },
          kpi(t('home.today'), formatNumber(s.today), 'eye'),
          kpi(t('home.streak'), t('home.days', { n: s.streak }), 'award'),
          kpi(t('home.avgLoad'), s.totals.views ? formatMs(s.totals.avgMs) : '–', 'zap')),
        s.totals.views
          ? h('div', { class: 'spark-wrap' }, h('div', { class: 'spark-title' }, t('home.last7', { n: formatNumber(s.totals.views) })), sparkline(s.daily.map((d) => d.views), { label: t('home.sparkLabel') }))
          : h('p', { class: 'muted small' }, state.settings.privacy.collectStats ? t('home.noStats') : t('home.statsOff')));
    } catch (e) {
      clear(dashBody).append(failed(e, loadDash));
    }
  };

  // Beliebte Seiten
  const loadPopular = async () => {
    try {
      const entries = await loadAllowlist();
      clear(popularBody);
      const featured = entries.filter((e) => e.featured);
      clear(quick).append(...featured.slice(0, 6).map((e) => h('a', { class: 'chip', href: browserHref(e.startUrl), 'data-link': true }, siteIcon(e.label, e.domain, 20), e.label)));
      popularBody.append(
        h('div', { class: 'list' }, featured.slice(0, 5).map((e) => h('a', { class: 'list-row', href: browserHref(e.startUrl), 'data-link': true },
          siteIcon(e.label, e.domain, 38),
          h('div', { class: 'grow' }, h('div', { class: 'title truncate' }, e.label), h('div', { class: 'sub truncate' }, siteDescription(e, lang()) || e.domain)),
          icon('external-link', 16)))),
        h('button', { class: 'btn btn-sm btn-block home-request', type: 'button', onClick: () => openDomainRequestDialog() }, icon('plus', 16), t('home.requestSite')));
    } catch (e) {
      clear(popularBody).append(failed(e, loadPopular));
    }
  };

  loadFavs();
  loadRecent();
  loadDash();
  loadPopular();

  return () => omni.destroy();
}
