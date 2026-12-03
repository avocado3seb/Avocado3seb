// Administration: Übersicht, Whitelist, Postfach, Benutzer, Wartungsmodus und Protokoll.
import { h, icon, clear, fill, debounce } from '../lib/dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { t, formatDate, formatNumber, formatBytes, formatMs, relativeTime } from '../i18n.js';
import { skeleton, emptyState, openModal, toast, toastError, errorMessage, confirmDialog, setError, showFieldErrors, loadingButton, siteIcon } from '../components/ui.js';
import { loadAllowlist } from '../lib/actions.js';
import { DOMAIN_CATEGORIES } from '../shared/categories.js';

const TABS = ['overview', 'domains', 'inbox', 'users', 'system'];

const select = (name, options, value) => {
  const el = h('select', { class: 'select', name }, options.map(([v, label]) => h('option', { value: v }, label)));
  el.value = value;
  return el;
};

const switchField = (name, label, text, checked) => {
  const input = h('input', { type: 'checkbox', name, checked, role: 'switch', 'aria-label': label });
  return h('label', { class: 'setting-row compact' }, h('div', { class: 'info' }, h('b', {}, label), text ? h('span', {}, text) : null), h('span', { class: 'switch' }, input, h('span', { class: 'track' })));
};

function duration(sec) {
  const d = Math.floor(sec / 86400);
  const hr = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d) return t('admin.uptime.dh', { d, h: hr });
  if (hr) return t('admin.uptime.hm', { h: hr, m });
  return t('admin.uptime.m', { m: Math.max(1, m) });
}

export function mount(container, ctx) {
  let tab = TABS.includes(ctx.params.get('tab')) ? ctx.params.get('tab') : 'overview';
  const body = h('div', { class: 'admin-body' });
  const seg = h('div', { class: 'segmented admin-tabs', role: 'tablist', 'aria-label': t('nav.admin') },
    TABS.map((k) => h('button', { type: 'button', role: 'tab', id: `atab-${k}`, 'aria-controls': 'admin-panel', 'data-k': k, 'aria-selected': String(k === tab), onClick: () => show(k) },
      icon({ overview: 'activity', domains: 'globe', inbox: 'inbox', users: 'users', system: 'server' }[k], 16), h('span', {}, t(`admin.tab.${k}`)), k === 'inbox' ? h('span', { class: 'tab-badge', hidden: true, id: 'inbox-badge' }) : null)));
  body.setAttribute('role', 'tabpanel');
  body.id = 'admin-panel';
  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t('nav.admin')), h('p', {}, t('admin.lead')))),
    h('div', { class: 'seg-scroll' }, seg),
    body);

  let alive = true;
  const guard = (fn) => async (...a) => (alive ? fn(...a) : undefined);

  function show(k) {
    tab = k;
    for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.k === k));
    body.setAttribute('aria-labelledby', `atab-${k}`);
    history.replaceState({}, '', k === 'overview' ? '/admin' : `/admin?tab=${k}`);
    clear(body).append(...Array.from({ length: 3 }, () => skeleton('100%', '92px', '16px')));
    return ({ overview, domains, inbox, users, system })[k]();
  }
  const fail = (e, retry) => clear(body).append(emptyState({ icon: 'alert-circle', title: errorMessage(e), action: h('button', { class: 'btn', type: 'button', onClick: retry }, t('common.retry')) }));
  const setBadge = (n) => {
    const b = seg.querySelector('#inbox-badge');
    if (!b) return;
    b.hidden = !n;
    b.textContent = n > 99 ? '99+' : String(n);
  };

  // ── Übersicht ─────────────────────────────────────────────
  const overview = guard(async () => {
    let o;
    try {
      o = await api.get('/admin/overview');
    } catch (e) {
      return fail(e, overview);
    }
    setBadge(o.unreadMessages);
    const kpi = (ic, label, value, sub) => h('div', { class: 'kpi glass' }, h('span', { class: 'kpi-ico' }, icon(ic, 18)), h('span', { class: 'kpi-label' }, label), h('b', { class: 'kpi-value' }, value), h('span', { class: 'kpi-sub' }, sub || ' '));
    fill(clear(body),
      o.ephemeralSecret ? h('div', { class: 'notice warn' }, icon('alert-triangle', 20), h('div', {}, h('b', {}, t('admin.warn.secretTitle')), ' ', t('admin.warn.secretText'))) : null,
      !o.production ? h('div', { class: 'notice' }, icon('info', 20), h('div', {}, t('admin.warn.dev'))) : null,
      state.meta?.maintenance?.enabled ? h('div', { class: 'notice warn' }, icon('tool', 20), h('div', {}, t('maintenance.adminBanner'))) : null,
      h('div', { class: 'kpi-grid' },
        kpi('users', t('admin.kpi.users'), formatNumber(o.users), t('admin.kpi.usersSub', { n: formatNumber(o.usersNew7d) })),
        kpi('key', t('admin.kpi.sessions'), formatNumber(o.activeSessions), t('admin.kpi.sessionsSub')),
        kpi('eye', t('admin.kpi.views'), formatNumber(o.pageViews24h), t('admin.kpi.viewsSub')),
        kpi('zap', t('admin.kpi.load'), o.pageViews24h ? formatMs(o.avgLoadMs24h) : '–', t('admin.kpi.loadSub')),
        kpi('globe', t('admin.kpi.domains'), formatNumber(o.domains), t('admin.kpi.domainsSub')),
        kpi('inbox', t('admin.kpi.unread'), formatNumber(o.unreadMessages), t('admin.kpi.unreadSub'))),
      h('section', { class: 'card glass' },
        h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('server', 18), t('admin.system'))),
        h('dl', { class: 'dl-grid' },
          [['admin.sys.version', `${state.meta.version} · ${state.meta.edition}`], ['admin.sys.node', o.node], ['admin.sys.uptime', duration(o.uptimeSec)], ['admin.sys.db', formatBytes(o.dbBytes)], ['admin.sys.mode', t(o.production ? 'admin.sys.prod' : 'admin.sys.devMode')]]
            .map(([k, v]) => h('div', {}, h('dt', {}, t(k)), h('dd', {}, v))))));
  });

  // ── Whitelist ─────────────────────────────────────────────
  const domains = guard(async () => {
    let list;
    try {
      list = (await api.get('/admin/domains')).domains;
    } catch (e) {
      return fail(e, domains);
    }
    let query = '';
    let cat = 'all';
    const table = h('div', { class: 'table-wrap' });
    const count = h('span', { class: 'muted small' });
    const search = h('input', { class: 'input', type: 'search', placeholder: t('admin.domains.search'), 'aria-label': t('admin.domains.search'), maxlength: 100 });
    const catSel = select('cat', [['all', t('admin.allCategories')], ...DOMAIN_CATEGORIES.map((c) => [c, t(`category.${c}`)])], 'all');
    const addBtn = h('button', { class: 'btn btn-primary', type: 'button', onClick: () => editDomain(null) }, icon('plus', 18), t('admin.domains.add'));

    const filtered = () => list.filter((d) => (cat === 'all' || d.category === cat)
      && (!query || `${d.domain} ${d.label}`.toLowerCase().includes(query)));

    function paint() {
      const rows = filtered();
      count.textContent = t('admin.domains.count', { shown: rows.length, total: list.length });
      clear(table);
      if (!rows.length) {
        table.append(emptyState({ icon: 'globe', title: t('admin.domains.none'), text: query ? t('common.noResults', { q: query }) : '' }));
        return;
      }
      table.append(h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['admin.col.site', 'admin.col.category', 'admin.col.flags', 'admin.col.status', ''].map((k) => h('th', { scope: 'col' }, k ? t(k) : h('span', { class: 'sr-only' }, t('admin.col.actions')))))),
        h('tbody', {}, rows.map((d) => h('tr', {},
          h('td', {}, h('div', { class: 'site-cell' }, siteIcon(d.label, d.domain, 34), h('div', {}, h('b', {}, d.label), h('div', { class: 'sub mono' }, d.domain)))),
          h('td', {}, t(`category.${d.category}`)),
          h('td', {}, h('div', { class: 'flags' }, d.featured ? h('span', { class: 'badge' }, icon('star', 12), t('admin.flag.featured')) : null, d.subdomains ? h('span', { class: 'badge ok' }, t('admin.flag.sub')) : null)),
          h('td', {}, h('span', { class: ['badge', d.enabled ? 'ok' : 'danger'] }, t(d.enabled ? 'admin.enabled' : 'admin.disabled'))),
          h('td', { class: 'actions-cell' },
            h('button', { class: 'btn btn-ghost btn-icon btn-sm', type: 'button', 'aria-label': t('admin.domains.edit', { name: d.label }), title: t('common.edit'), onClick: () => editDomain(d) }, icon('edit-2', 18)),
            h('button', { class: 'btn btn-ghost btn-icon btn-sm', type: 'button', 'aria-label': t('admin.domains.remove', { name: d.label }), title: t('common.delete'), onClick: () => removeDomain(d) }, icon('trash-2', 18))))))));
    }

    async function removeDomain(d) {
      if (!(await confirmDialog({ title: t('admin.domains.removeTitle'), message: t('admin.domains.removeText', { name: d.label, domain: d.domain }), confirmLabel: t('common.delete'), danger: true }))) return;
      try {
        await api.delete(`/admin/domains/${encodeURIComponent(d.domain)}`);
        list = list.filter((x) => x.domain !== d.domain);
        loadAllowlist(true).catch(() => {});
        toast(t('admin.domains.removed'));
        paint();
      } catch (e) { toastError(e); }
    }

    search.addEventListener('input', debounce(() => { query = search.value.trim().toLowerCase(); paint(); }, 150));
    catSel.addEventListener('change', () => { cat = catSel.value; paint(); });
    clear(body).append(
      h('div', { class: 'toolbar-row' }, h('div', { class: 'toolbar-fields grow' }, search, catSel), h('div', { class: 'page-actions' }, count, addBtn)),
      h('section', { class: 'card glass flush' }, table));
    paint();

    // Dialog: anlegen/bearbeiten (auch vom Postfach aus mit vorbelegter Domain nutzbar)
    function editDomain(d, prefill = {}) {
      const isNew = !d;
      const f = { domain: d?.domain ?? prefill.domain ?? '', label: d?.label ?? '', category: d?.category ?? 'other', startUrl: d?.startUrl ?? '', description: d?.description ?? '', featured: d?.featured ?? false, subdomains: d?.subdomains ?? true, enabled: d?.enabled ?? true };
      const domain = h('input', { class: 'input', name: 'domain', value: f.domain, maxlength: 253, autocapitalize: 'off', spellcheck: false, readonly: !isNew, placeholder: 'beispiel.de' });
      const label = h('input', { class: 'input', name: 'label', value: f.label, maxlength: 60, placeholder: t('admin.domains.labelPh') });
      const category = select('category', DOMAIN_CATEGORIES.map((c) => [c, t(`category.${c}`)]), f.category);
      const startUrl = h('input', { class: 'input', name: 'startUrl', value: f.startUrl, maxlength: 2048, type: 'url', placeholder: 'https://www.beispiel.de/' });
      const description = h('input', { class: 'input', name: 'description', value: f.description, maxlength: 160 });
      const featured = switchField('featured', t('admin.f.featured'), t('admin.f.featuredText'), f.featured);
      const subs = switchField('subdomains', t('admin.f.subdomains'), t('admin.f.subdomainsText'), f.subdomains);
      const enabled = switchField('enabled', t('admin.f.enabled'), t('admin.f.enabledText'), f.enabled);
      const err = h('div', { class: 'form-error', role: 'alert', hidden: true });
      const form = h('form', { class: 'stack', novalidate: true },
        h('div', { class: 'field' }, h('label', {}, t('admin.f.domain')), domain, h('div', { class: 'hint' }, t('admin.f.domainHint')), h('div', { class: 'error' })),
        h('div', { class: 'grid-2' },
          h('div', { class: 'field' }, h('label', {}, t('admin.f.label')), label, h('div', { class: 'error' })),
          h('div', { class: 'field' }, h('label', {}, t('admin.f.category')), category, h('div', { class: 'error' }))),
        h('div', { class: 'field' }, h('label', {}, t('admin.f.startUrl')), startUrl, h('div', { class: 'hint' }, t('admin.f.startUrlHint')), h('div', { class: 'error' })),
        h('div', { class: 'field' }, h('label', {}, t('admin.f.description')), description, h('div', { class: 'error' })),
        h('div', { class: 'switch-list' }, featured, subs, enabled),
        err);
      form.addEventListener('submit', (e) => e.preventDefault());
      openModal({
        title: t(isNew ? 'admin.domains.add' : 'admin.domains.editTitle'),
        body: form,
        wide: true,
        actions: [
          { label: t('common.cancel'), value: false },
          {
            label: t('common.save'), primary: true,
            onClick: async (close) => {
              setError(err, '');
              const payload = {
                label: label.value.trim() || undefined,
                category: category.value,
                startUrl: startUrl.value.trim(),
                description: description.value.trim(),
                featured: featured.querySelector('input').checked,
                subdomains: subs.querySelector('input').checked,
                enabled: enabled.querySelector('input').checked,
              };
              try {
                const res = isNew
                  ? await api.post('/admin/domains', { domain: domain.value.trim(), ...payload })
                  : await api.patch(`/admin/domains/${encodeURIComponent(d.domain)}`, payload);
                const i = list.findIndex((x) => x.domain === res.domain.domain);
                if (i >= 0) list[i] = res.domain;
                else list.push(res.domain);
                list.sort((a, b) => a.label.localeCompare(b.label));
                loadAllowlist(true).catch(() => {});
                toast(t(isNew ? 'admin.domains.created' : 'admin.domains.updated'));
                close(true);
                if (alive && tab === 'domains') paint();
                return true;
              } catch (e) {
                if (!showFieldErrors(form, e)) setError(err, errorMessage(e));
                return false;
              }
            },
          },
        ],
      });
    }
    domainEditor = editDomain;
  });
  let domainEditor = null;

  // ── Postfach ──────────────────────────────────────────────
  const inbox = guard(async () => {
    let kind = ['all', 'contact', 'feedback', 'domain_request'].includes(sessionStorage.getItem('nexus.inboxKind')) ? sessionStorage.getItem('nexus.inboxKind') : 'all';
    const listEl = h('div', { class: 'stack' });
    const kinds = h('div', { class: 'chips' }, ['all', 'contact', 'feedback', 'domain_request'].map((k) => h('button', { class: 'chip', type: 'button', 'data-k': k, 'aria-pressed': String(k === kind), onClick: () => { kind = k; sessionStorage.setItem('nexus.inboxKind', k); sync(); load(); } }, t(`admin.kind.${k}`))));
    const sync = () => { for (const b of kinds.children) b.setAttribute('aria-pressed', String(b.dataset.k === kind)); };
    clear(body).append(kinds, listEl);

    async function load() {
      clear(listEl).append(skeleton('100%', '110px', '16px'), skeleton('100%', '110px', '16px'));
      let messages;
      try {
        messages = (await api.get(`/admin/messages${kind === 'all' ? '' : `?kind=${kind}`}`)).messages;
      } catch (e) {
        clear(listEl).append(emptyState({ icon: 'alert-circle', title: errorMessage(e), action: h('button', { class: 'btn', type: 'button', onClick: load }, t('common.retry')) }));
        return;
      }
      if (kind === 'all') setBadge(messages.filter((m) => !m.isRead).length);
      clear(listEl);
      if (!messages.length) {
        listEl.append(emptyState({ icon: 'inbox', title: t('admin.inbox.emptyTitle'), text: t('admin.inbox.emptyText') }));
        return;
      }
      listEl.append(...messages.map(messageCard));
    }

    function messageCard(m) {
      const card = h('article', { class: ['msg card glass', !m.isRead && 'unread'] });
      const kindIcon = { contact: 'mail', feedback: 'message-circle', domain_request: 'globe' }[m.kind];
      const title = m.kind === 'feedback' ? t(`feedback.cat.${m.subject}`) : m.kind === 'domain_request' ? m.subject : m.subject || '–';
      const actions = h('div', { class: 'msg-actions' });
      const rebuild = () => {
        fill(clear(actions),
          m.kind === 'domain_request' ? h('button', { class: 'btn btn-sm btn-primary', type: 'button', onClick: addFromRequest }, icon('plus', 16), t('admin.inbox.approve')) : null,
          m.kind === 'contact' && m.email ? h('a', { class: 'btn btn-sm', href: `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}` }, icon('send', 16), t('admin.inbox.reply')) : null,
          h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onClick: toggleRead }, icon(m.isRead ? 'eye-off' : 'check', 16), t(m.isRead ? 'admin.inbox.markUnread' : 'admin.inbox.markRead')),
          h('button', { class: 'btn btn-sm btn-ghost btn-danger-ghost', type: 'button', onClick: remove, 'aria-label': t('common.delete') }, icon('trash-2', 16), t('common.delete')));
        card.classList.toggle('unread', !m.isRead);
      };
      async function toggleRead() {
        try {
          await api.patch(`/admin/messages/${m.id}`, { isRead: !m.isRead });
          m.isRead = !m.isRead;
          rebuild();
          const open = await api.get('/admin/overview').catch(() => null);
          if (open) setBadge(open.unreadMessages);
        } catch (e) { toastError(e); }
      }
      async function remove() {
        if (!(await confirmDialog({ title: t('admin.inbox.deleteTitle'), message: t('admin.inbox.deleteText'), confirmLabel: t('common.delete'), danger: true }))) return;
        try {
          await api.delete(`/admin/messages/${m.id}`);
          card.remove();
          toast(t('admin.inbox.deleted'));
          if (!listEl.children.length) load();
        } catch (e) { toastError(e); }
      }
      async function addFromRequest() {
        // Zur Whitelist wechseln (Tab, Adresse und Liste bleiben konsistent) und den Dialog dort öffnen.
        await show('domains');
        if (!alive || !domainEditor) return;
        domainEditor(null, { domain: m.subject });
        if (!m.isRead) toggleRead().catch(() => {});
      }
      fill(card,
        h('div', { class: 'msg-head' },
          h('span', { class: 'kpi-ico static' }, icon(kindIcon, 18)),
          h('div', { class: 'grow' },
            h('div', { class: 'row wrap tight' }, h('b', {}, title), h('span', { class: 'badge' }, t(`admin.kind.${m.kind}`)), !m.isRead ? h('span', { class: 'badge warn' }, t('common.new')) : null),
            h('div', { class: 'sub small muted' }, [m.name || t('common.unknown'), m.email].filter(Boolean).join(' · '), ' · ', h('time', { datetime: new Date(m.createdAt).toISOString(), title: formatDate(m.createdAt) }, relativeTime(m.createdAt)))),
          m.rating ? h('span', { class: 'rating', role: 'img', 'aria-label': t('feedback.stars', { n: m.rating }) }, Array.from({ length: 5 }, (_, i) => icon('star', 14, i < m.rating ? 'on' : ''))) : null),
        m.body ? h('p', { class: 'msg-body' }, m.body) : null,
        m.pageUrl ? h('p', { class: 'faint small mono' }, m.pageUrl) : null,
        actions);
      rebuild();
      return card;
    }
    load();
  });

  // ── Benutzer ──────────────────────────────────────────────
  const users = guard(async () => {
    let list;
    try {
      list = (await api.get('/admin/users')).users;
    } catch (e) {
      return fail(e, users);
    }
    const wrap = h('div', { class: 'table-wrap' });
    function paint() {
      clear(wrap).append(h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['admin.col.user', 'admin.col.role', 'admin.col.status', 'admin.col.created', 'admin.col.lastLogin', ''].map((k) => h('th', { scope: 'col' }, k ? t(k) : h('span', { class: 'sr-only' }, t('admin.col.actions')))))),
        h('tbody', {}, list.map((u) => {
          const self = u.id === state.user.id;
          const next = u.status === 'active' ? 'disabled' : 'active';
          return h('tr', {},
            h('td', {}, h('div', { class: 'site-cell' }, siteIcon(u.displayName || u.username, u.username, 34), h('div', {}, h('b', {}, u.displayName || u.username), h('div', { class: 'sub mono' }, `@${u.username}`)))),
            h('td', {}, h('span', { class: ['badge', u.role === 'admin' && 'warn'] }, t(`profile.role.${u.role}`))),
            h('td', {}, h('span', { class: ['badge', u.status === 'active' ? 'ok' : 'danger'] }, t(`admin.userStatus.${u.status}`))),
            h('td', {}, formatDate(u.createdAt, { dateStyle: 'medium' })),
            h('td', {}, u.lastLoginAt ? relativeTime(u.lastLoginAt) : '–'),
            h('td', { class: 'actions-cell' }, self ? h('span', { class: 'faint small' }, t('admin.you')) : h('button', {
              class: ['btn btn-sm', next === 'disabled' && 'btn-ghost btn-danger-ghost'], type: 'button',
              onClick: async () => {
                if (next === 'disabled' && !(await confirmDialog({ title: t('admin.users.disableTitle'), message: t('admin.users.disableText', { name: u.username }), confirmLabel: t('admin.users.disable'), danger: true }))) return;
                try {
                  await api.patch(`/admin/users/${u.id}`, { status: next });
                  u.status = next;
                  toast(t(next === 'active' ? 'admin.users.enabledToast' : 'admin.users.disabledToast', { name: u.username }));
                  paint();
                } catch (e) { toastError(e); }
              },
            }, icon(next === 'active' ? 'user-check' : 'user-x', 16), t(next === 'active' ? 'admin.users.enable' : 'admin.users.disable'))));
        }))));
    }
    clear(body).append(h('p', { class: 'muted small' }, t('admin.users.count', { n: list.length })), h('section', { class: 'card glass flush' }, wrap));
    paint();
  });

  // ── System: Wartungsmodus + Protokoll ─────────────────────
  const system = guard(async () => {
    let m;
    let audit;
    try {
      [m, audit] = await Promise.all([api.get('/admin/maintenance'), api.get('/admin/audit')]);
    } catch (e) {
      return fail(e, system);
    }
    const maint = m.maintenance;
    const enabled = h('input', { type: 'checkbox', checked: maint.enabled, role: 'switch', 'aria-label': t('admin.maint.enable') });
    const message = h('textarea', { class: 'textarea', name: 'message', rows: 3, maxlength: 300, placeholder: t('admin.maint.messagePh') }, maint.message || '');
    const err = h('div', { class: 'form-error', role: 'alert', hidden: true });
    const saveBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, t('common.save'));
    const form = h('form', { class: 'stack', novalidate: true },
      h('label', { class: 'setting-row' }, h('div', { class: 'info' }, h('b', {}, t('admin.maint.enable')), h('span', {}, t('admin.maint.enableText'))), h('span', { class: 'switch' }, enabled, h('span', { class: 'track' }))),
      h('div', { class: 'field' }, h('label', { for: 'mt-msg' }, t('admin.maint.message')), message, h('div', { class: 'hint' }, t('admin.maint.messageHint')), h('div', { class: 'error' })),
      err, h('div', { class: 'settings-actions' }, saveBtn));
    message.id = 'mt-msg';
    const save = loadingButton(saveBtn, async () => {
      setError(err, '');
      try {
        const res = await api.put('/admin/maintenance', { enabled: enabled.checked, message: message.value.trim() });
        state.meta = { ...state.meta, maintenance: res.maintenance };
        toast(t(res.maintenance.enabled ? 'admin.maint.on' : 'admin.maint.off'), { type: 'info' });
      } catch (e) {
        if (!showFieldErrors(form, e)) setError(err, errorMessage(e));
      }
    });
    form.addEventListener('submit', (e) => { e.preventDefault(); save(); });

    clear(body).append(
      h('div', { class: 'two-col' },
        h('section', { class: 'card glass' }, h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('tool', 18), t('admin.maint.title'))), form),
        h('section', { class: 'card glass' },
          h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, icon('clipboard', 18), t('admin.audit.title'))),
          audit.entries.length
            ? h('ol', { class: 'audit' }, audit.entries.map((a) => h('li', {},
              h('span', { class: 'audit-action mono' }, a.action),
              h('span', { class: 'audit-detail truncate' }, a.detail || ''),
              h('span', { class: 'audit-meta faint small' }, `${a.username || t('common.unknown')} · ${formatDate(a.ts)}`))))
            : h('p', { class: 'muted' }, t('admin.audit.empty')))));
  });

  show(tab);
  if (tab !== 'overview') api.get('/admin/overview').then((o) => alive && setBadge(o.unreadMessages)).catch(() => {});
  return () => { alive = false; };
}
