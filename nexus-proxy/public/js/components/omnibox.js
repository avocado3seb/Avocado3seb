// Intelligente Adress- und Suchleiste mit Vorschlägen (Whitelist-Seiten, eigener Suchverlauf, Suchmaschine).
import { h, icon, clear, debounce } from '../lib/dom.js';
import { api } from '../api.js';
import { state, on } from '../store.js';
import { t } from '../i18n.js';
import { ENGINES } from '../shared/engines.js';
import { classifyInput } from '../shared/omnibox.js';
import { openMenu, siteIcon } from './ui.js';
import { saveSettings, loadAllowlist } from '../lib/actions.js';
import { resolveInput, currentEngine } from '../lib/navigate.js';
import { toastError } from './ui.js';

/**
 * @param {{variant?:'hero'|'toolbar', value?:string, onSubmit:(r:{url:string,type:string,query?:string})=>void, leading?:Node[], trailing?:Node[], placeholder?:string, autofocus?:boolean}} opts
 */
export function createOmnibox({ variant = 'hero', value = '', onSubmit, leading = [], trailing = [], placeholder, autofocus = false }) {
  const input = h('input', {
    class: 'omni-input', type: 'text', value, 'data-omnibox': true, role: 'combobox', 'aria-expanded': 'false', 'aria-autocomplete': 'list', 'aria-controls': 'omni-list',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: false, enterkeyhint: 'go', inputmode: 'url', maxlength: 2048,
    placeholder: placeholder || t('omnibox.placeholder'), 'aria-label': t('omnibox.label'),
  });
  const engineBtn = h('button', { class: 'omni-engine', type: 'button', 'aria-haspopup': 'menu', title: t('omnibox.engine') });
  const goBtn = h('button', { class: 'omni-go', type: 'submit', 'aria-label': t('common.search') }, icon('arrow-right', variant === 'hero' ? 22 : 18));
  const panel = h('div', { class: 'omni-panel glass', id: 'omni-list', role: 'listbox', hidden: true });
  const form = h('form', { class: ['omni', `omni-${variant}`], role: 'search', novalidate: true },
    ...leading,
    variant === 'hero' ? h('span', { class: 'omni-icon' }, icon('search', 22)) : null,
    input,
    ...trailing,
    engineBtn, goBtn, panel);

  const renderEngine = () => {
    const e = currentEngine();
    clear(engineBtn).append(h('span', { class: 'dot', style: { background: e.color } }), h('span', { class: 'name' }, e.name), icon('chevron-down', 14));
  };
  renderEngine();
  const offSettings = on('settings', renderEngine);
  engineBtn.addEventListener('click', () => openMenu(engineBtn, [
    { heading: true, label: t('omnibox.engine') },
    ...ENGINES.map((e) => ({ label: e.name, checked: e.id === currentEngine().id, onClick: () => saveSettings({ searchEngine: e.id }).catch(toastError) })),
  ], { align: 'end' }));

  // ── Vorschläge ──────────────────────────────────────────────────
  let items = [];
  let active = -1;
  let seq = 0;
  let abort = null;

  const close = () => {
    panel.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };
  const setActive = (i) => {
    active = i;
    [...panel.querySelectorAll('.omni-item')].forEach((el, idx) => {
      el.classList.toggle('active', idx === i);
      el.setAttribute('aria-selected', String(idx === i));
      if (idx === i) {
        input.setAttribute('aria-activedescendant', el.id);
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  };
  const choose = async (item) => {
    close();
    if (item.kind === 'site') {
      input.value = item.url;
      submitRaw(item.url);
    } else {
      input.value = item.text;
      submitRaw(item.text);
    }
  };
  const row = (item, idx) => {
    const ic = item.kind === 'site' ? siteIcon(item.label, item.domain, 30)
      : h('span', { class: 'omni-ico' }, icon(item.kind === 'go' ? 'arrow-right' : item.kind === 'recent' ? 'clock' : 'search', 16));
    const el = h('div', { class: 'omni-item', role: 'option', id: `omni-opt-${idx}`, 'aria-selected': 'false' },
      ic,
      h('span', { class: 'omni-text' }, h('b', {}, item.title), item.sub ? h('small', {}, item.sub) : null),
      item.kind === 'go' ? h('span', { class: 'kbd' }, '↵') : null);
    el.addEventListener('pointerdown', (e) => e.preventDefault());
    el.addEventListener('click', () => choose(item));
    el.addEventListener('mousemove', () => active !== idx && setActive(idx));
    return el;
  };
  const section = (label) => h('div', { class: 'omni-label' }, label);

  function paint(groups) {
    clear(panel);
    items = [];
    for (const g of groups) {
      if (!g.items.length) continue;
      if (g.label) panel.append(section(g.label));
      for (const it of g.items) {
        panel.append(row(it, items.length));
        items.push(it);
      }
    }
    panel.hidden = items.length === 0;
    input.setAttribute('aria-expanded', String(!panel.hidden));
    active = -1;
  }

  async function update() {
    const q = input.value.trim();
    const my = ++seq;
    abort?.abort();
    abort = new AbortController();
    const { signal } = abort;
    const engine = currentEngine();
    const lower = q.toLowerCase();
    try {
      await loadAllowlist();
    } catch { /* ohne Whitelist keine Seiten-Vorschläge */ }
    const sites = (q
      ? state.allowlist.filter((e) => e.label.toLowerCase().includes(lower) || e.domain.includes(lower)).sort((a, b) => Number(b.label.toLowerCase().startsWith(lower)) - Number(a.label.toLowerCase().startsWith(lower)))
      : state.allowlist.filter((e) => e.featured)
    ).slice(0, q ? 4 : 5).map((e) => ({ kind: 'site', title: e.label, sub: e.domain, label: e.label, domain: e.domain, url: e.startUrl }));

    const parsed = q ? classifyInput(q, { engine: engine.id }) : null;
    const lead = [];
    if (parsed?.type === 'url') lead.push({ kind: 'go', title: t('omnibox.open', { url: parsed.url.replace(/^https?:\/\//, '').replace(/\/$/, '') }), text: q });
    else if (parsed?.type === 'search') lead.push({ kind: 'search', title: t('omnibox.searchWith', { q, engine: engine.name }), text: q });

    // Sofort anzeigen, was lokal bekannt ist …
    paint([{ items: lead }, { label: t('omnibox.sites'), items: sites }]);

    // … dann Verlauf und Server-Vorschläge nachladen.
    const wantRemote = q.length >= 2 && parsed?.type === 'search' && state.settings?.privacy?.remoteSuggestions;
    const [recent, remote] = await Promise.all([
      state.settings?.privacy?.saveSearches ? api.get(`/searches?limit=${q ? 4 : 6}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal }).then((r) => r.items).catch(() => []) : [],
      wantRemote ? api.get(`/proxy/suggest?q=${encodeURIComponent(q)}&engine=${engine.id}`, { signal }).then((r) => r.suggestions).catch(() => []) : [],
    ]);
    if (my !== seq || document.activeElement !== input) return;
    const recentItems = recent.filter((r) => r.query.toLowerCase() !== lower).map((r) => ({ kind: 'recent', title: r.query, text: r.query }));
    const remoteItems = remote.filter((s) => !recentItems.some((r) => r.text.toLowerCase() === s.toLowerCase())).map((s) => ({ kind: 'search', title: s, text: s }));
    paint([
      { items: lead },
      { label: t('omnibox.sites'), items: sites },
      { label: t('omnibox.recent'), items: recentItems },
      { label: t('omnibox.suggestions'), items: remoteItems },
    ]);
  }
  const debouncedUpdate = debounce(update, 150);

  async function submitRaw(raw) {
    close();
    const res = await resolveInput(raw);
    if (res) onSubmit(res);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (active >= 0 && items[active]) choose(items[active]);
    else submitRaw(input.value);
  });
  input.addEventListener('input', debouncedUpdate);
  let quietFocus = false;
  input.addEventListener('focus', () => {
    form.classList.add('focused');
    if (quietFocus) quietFocus = false; // automatischer Fokus beim Laden: Vorschläge erst bei Interaktion zeigen
    else update();
  });
  input.addEventListener('click', () => panel.hidden && update());
  input.addEventListener('blur', () => {
    form.classList.remove('focused');
    setTimeout(close, 120);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (panel.hidden) {
        update();
        return;
      }
      e.preventDefault();
      const n = items.length;
      setActive(e.key === 'ArrowDown' ? (active + 1) % n : (active - 1 + n) % n);
    } else if (e.key === 'Escape') {
      if (!panel.hidden) {
        e.stopPropagation();
        close();
      } else {
        input.blur();
      }
    } else if (e.key === 'Tab') close();
  });
  if (autofocus) {
    quietFocus = true;
    setTimeout(() => input.focus(), 120);
  }

  return {
    el: form,
    input,
    setValue(v) { input.value = v; },
    focus() { input.focus(); input.select(); },
    destroy() { offSettings(); abort?.abort(); debouncedUpdate.cancel(); },
  };
}
