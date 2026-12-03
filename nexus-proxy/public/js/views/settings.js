// Einstellungen: Design, Sprache, Suchmaschine, Datenschutz, Sicherheit (Passwort, Sitzungen), Daten & Konto.
import { h, icon, clear } from '../lib/dom.js';
import { api } from '../api.js';
import { state, emit, setSession } from '../store.js';
import { t, LANGUAGES, formatDate, relativeTime } from '../i18n.js';
import { ENGINES } from '../shared/engines.js';
import { toast, toastError, errorMessage, setError, showFieldErrors, openModal, loadingButton } from '../components/ui.js';
import { passwordField } from '../components/password.js';
import { saveSettings, logout } from '../lib/actions.js';
import { applyTheme } from '../lib/theme.js';

const THEMES = [
  { id: 'nexus', colors: ['#8b5cf6', '#3b82f6'] },
  { id: 'aurora', colors: ['#14b8a6', '#38bdf8'] },
  { id: 'sunset', colors: ['#f43f5e', '#fb923c'] },
  { id: 'matrix', colors: ['#22c55e', '#a3e635'] },
];
const MODES = [['dark', 'moon'], ['light', 'sun'], ['auto', 'monitor']];

function section(id, iconName, title, sub, ...children) {
  return h('section', { class: 'card glass settings-card', id },
    h('div', { class: 'card-head' }, h('div', {}, h('h2', { class: 'card-title' }, icon(iconName, 20), title), sub ? h('p', { class: 'muted small' }, sub) : null)),
    ...children);
}

function switchRow(titleKey, textKey, checked, onChange) {
  const input = h('input', { type: 'checkbox', checked, role: 'switch', 'aria-label': t(titleKey) });
  input.addEventListener('change', () => onChange(input.checked, input));
  return h('label', { class: 'setting-row' },
    h('div', { class: 'info' }, h('b', {}, t(titleKey)), h('span', {}, t(textKey))),
    h('span', { class: 'switch' }, input, h('span', { class: 'track' })));
}

export function mount(container) {
  const s = () => state.settings;
  const save = async (patch, { quiet = false } = {}) => {
    try {
      await saveSettings(patch);
      if (!quiet) toast(t('settings.saved'), { duration: 1800 });
      return true;
    } catch (e) {
      toastError(e);
      applyTheme(state.settings);
      return false;
    }
  };

  // ── Darstellung ──
  const modeSeg = h('div', { class: 'segmented', role: 'group', 'aria-label': t('settings.mode') }, MODES.map(([m, ic]) => h('button', { type: 'button', 'data-m': m, 'aria-pressed': String(s().mode === m), onClick: async () => {
    for (const b of modeSeg.children) b.setAttribute('aria-pressed', String(b.dataset.m === m));
    applyTheme({ ...s(), mode: m });
    await save({ mode: m });
  } }, icon(ic, 16), t(`settings.modes.${m}`))));

  const themeGrid = h('div', { class: 'theme-grid', role: 'radiogroup', 'aria-label': t('settings.theme') }, THEMES.map((th) => h('button', { type: 'button', class: ['theme-card', s().theme === th.id && 'on'], role: 'radio', 'aria-checked': String(s().theme === th.id), 'data-t': th.id, onClick: async () => {
    for (const b of themeGrid.children) { b.classList.toggle('on', b.dataset.t === th.id); b.setAttribute('aria-checked', String(b.dataset.t === th.id)); }
    applyTheme({ ...s(), theme: th.id });
    await save({ theme: th.id });
  } },
    h('span', { class: 'theme-swatch', style: { '--a': th.colors[0], '--b': th.colors[1] } }, h('i', {}), h('i', {}), h('i', {})),
    h('b', {}, t(`settings.themes.${th.id}`)),
    h('span', { class: 'muted small' }, t(`settings.themes.${th.id}Text`)),
    h('span', { class: 'theme-check' }, icon('check', 16)))));

  const appearance = section('appearance', 'sliders', t('settings.appearance'), t('settings.appearanceSub'),
    h('div', { class: 'setting-row stack-row' }, h('div', { class: 'info' }, h('b', {}, t('settings.mode')), h('span', {}, t('settings.modeText'))), modeSeg),
    h('div', { class: 'field' }, h('label', { class: 'label' }, t('settings.theme')), themeGrid),
    switchRow('settings.animations', 'settings.animationsText', s().animations, async (v) => {
      applyTheme({ ...s(), animations: v });
      await save({ animations: v });
    }));

  // ── Sprache & Suche ──
  const langSel = h('select', { class: 'select', 'aria-label': t('settings.language') }, LANGUAGES.map((l) => h('option', { value: l.code, selected: l.code === s().language }, l.name)));
  langSel.addEventListener('change', () => emit('language', langSel.value));
  const engineList = h('div', { class: 'engine-list', role: 'radiogroup', 'aria-label': t('settings.engine') }, ENGINES.map((e) => h('button', { type: 'button', class: ['engine-card', s().searchEngine === e.id && 'on'], role: 'radio', 'aria-checked': String(s().searchEngine === e.id), 'data-e': e.id, onClick: async () => {
    for (const b of engineList.children) { b.classList.toggle('on', b.dataset.e === e.id); b.setAttribute('aria-checked', String(b.dataset.e === e.id)); }
    await save({ searchEngine: e.id });
  } },
    h('span', { class: 'dot', style: { background: e.color } }),
    h('span', { class: 'grow' }, h('b', {}, e.name), h('span', { class: 'muted small' }, e.blurb[state.settings.language] || e.blurb.de)),
    h('span', { class: 'theme-check' }, icon('check', 16)))));
  const langSearch = section('language', 'globe', t('settings.langSearch'), t('settings.langSearchSub'),
    h('div', { class: 'field' }, h('label', { class: 'label' }, t('settings.language')), langSel),
    h('div', { class: 'field' }, h('label', { class: 'label' }, t('settings.engine')), engineList));

  // ── Datenschutz ──
  const priv = (key) => (v) => save({ privacy: { [key]: v } });
  const privacy = section('privacy', 'shield', t('settings.privacy'), t('settings.privacySub'),
    switchRow('settings.p.saveHistory', 'settings.p.saveHistoryText', s().privacy.saveHistory, priv('saveHistory')),
    switchRow('settings.p.saveSearches', 'settings.p.saveSearchesText', s().privacy.saveSearches, priv('saveSearches')),
    switchRow('settings.p.collectStats', 'settings.p.collectStatsText', s().privacy.collectStats, priv('collectStats')),
    switchRow('settings.p.remoteSuggestions', 'settings.p.remoteSuggestionsText', s().privacy.remoteSuggestions, priv('remoteSuggestions')),
    h('div', { class: 'row wrap settings-actions' },
      h('a', { class: 'btn btn-sm', href: '/history', 'data-link': true }, icon('clock', 16), t('settings.manageHistory')),
      h('a', { class: 'btn btn-sm', href: '/stats', 'data-link': true }, icon('bar-chart-2', 16), t('nav.stats'))));

  // ── Passwort ──
  const pwErr = h('div', { class: 'form-error', role: 'alert', hidden: true });
  const cur = passwordField({ name: 'current', label: t('settings.pw.current'), autocomplete: 'current-password' });
  const next = passwordField({ name: 'next', label: t('settings.pw.new'), autocomplete: 'new-password', meter: true });
  const next2 = passwordField({ name: 'next2', label: t('auth.passwordRepeat'), autocomplete: 'new-password' });
  const pwSubmit = h('button', { class: 'btn btn-primary', type: 'submit' }, t('settings.pw.change'));
  const pwForm = h('form', { class: 'stack pw-form', novalidate: true }, cur.field, next.field, next2.field, pwErr, h('div', {}, pwSubmit));
  const doPw = loadingButton(pwSubmit, async () => {
    setError(pwErr, '');
    const fields = {};
    if (!cur.input.value) fields.current = 'required';
    if (next.input.value.length < 10) fields.next = next.input.value ? 'too_short' : 'required';
    if (next2.input.value !== next.input.value) fields.next2 = 'mismatch';
    if (Object.keys(fields).length) return showFieldErrors(pwForm, { fields });
    try {
      await api.post('/auth/password', { current: cur.input.value, next: next.input.value });
      pwForm.reset();
      pwForm.querySelectorAll('.meter > span').forEach((b) => { b.style.width = '0'; });
      toast(t('settings.pw.changed'));
      loadSessions();
    } catch (e) {
      if (!showFieldErrors(pwForm, e)) setError(pwErr, errorMessage(e));
    }
    return undefined;
  });
  pwForm.addEventListener('submit', (e) => { e.preventDefault(); doPw(); });

  const sessionsBox = h('div', { class: 'list' });
  const security = section('security', 'lock', t('settings.security'), t('settings.securitySub'),
    h('h3', { class: 'sub-title' }, t('settings.pw.title')), pwForm,
    h('hr', { class: 'divider' }),
    h('div', { class: 'row wrap between' }, h('h3', { class: 'sub-title' }, t('settings.sessions.title')),
      h('button', { class: 'btn btn-sm', type: 'button', onClick: revokeOthers }, icon('log-out', 16), t('settings.sessions.revokeOthers'))),
    sessionsBox);

  const deviceName = (ua) => {
    const u = String(ua || '');
    const browser = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : t('common.unknown');
    const os = /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad|iOS/.test(u) ? 'iOS' : /Mac OS X/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : '';
    return os ? `${browser} · ${os}` : browser;
  };
  async function loadSessions() {
    try {
      const { sessions } = await api.get('/auth/sessions');
      clear(sessionsBox).append(...sessions.map((se) => h('div', { class: 'list-row' },
        h('span', { class: 'omni-ico' }, icon(/Android|iPhone|iPad/.test(se.userAgent || '') ? 'smartphone' : 'monitor', 16)),
        h('div', { class: 'grow' }, h('div', { class: 'title' }, deviceName(se.userAgent), se.current ? h('span', { class: 'badge ok sess-badge' }, t('settings.sessions.current')) : null), h('div', { class: 'sub' }, t('settings.sessions.lastSeen', { time: relativeTime(se.lastSeenAt), created: formatDate(se.createdAt, { dateStyle: 'medium' }) }))),
        se.current ? null : h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: async () => {
          try { await api.delete(`/auth/sessions/${se.id}`); loadSessions(); } catch (e) { toastError(e); }
        } }, t('settings.sessions.end')))));
    } catch (e) {
      clear(sessionsBox).append(h('p', { class: 'muted' }, errorMessage(e)));
    }
  }
  async function revokeOthers() {
    try {
      const r = await api.post('/auth/sessions/revoke-others');
      toast(t('settings.sessions.revoked', { n: r.revoked }));
      loadSessions();
    } catch (e) { toastError(e); }
  }

  // ── Daten & Konto ──
  const exportBtn = h('button', { class: 'btn', type: 'button' }, icon('download', 18), t('settings.export'));
  exportBtn.addEventListener('click', loadingButton(exportBtn, async () => {
    try {
      const res = await fetch('/api/users/me/export', { credentials: 'same-origin' });
      if (!res.ok) throw new Error('export');
      const blob = await res.blob();
      const a = h('a', { href: URL.createObjectURL(blob), download: `nexus-proxy-export-${state.user.username}.json` });
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch {
      toastError(t('err.INTERNAL'));
    }
  }));
  const deleteBtn = h('button', { class: 'btn btn-danger', type: 'button', onClick: deleteAccount }, icon('trash-2', 18), t('settings.deleteAccount'));
  const logoutBtn = h('button', { class: 'btn', type: 'button', onClick: () => logout().catch(toastError) }, icon('log-out', 18), t('auth.logout'));
  const data = section('data', 'database', t('settings.data'), t('settings.dataSub'),
    h('div', { class: 'setting-row' }, h('div', { class: 'info' }, h('b', {}, t('settings.export')), h('span', {}, t('settings.exportText'))), exportBtn),
    h('div', { class: 'setting-row' }, h('div', { class: 'info' }, h('b', {}, t('auth.logout')), h('span', {}, t('settings.logoutText'))), logoutBtn),
    h('div', { class: 'setting-row danger-zone' }, h('div', { class: 'info' }, h('b', {}, t('settings.deleteAccount')), h('span', {}, t('settings.deleteText'))), deleteBtn));

  function deleteAccount() {
    const pw = passwordField({ name: 'delpw', label: t('common.password'), autocomplete: 'current-password' });
    const err = h('div', { class: 'form-error', role: 'alert', hidden: true });
    const form = h('form', { class: 'stack', novalidate: true }, h('div', { class: 'notice warn' }, icon('alert-triangle', 20), h('div', {}, t('settings.deleteWarning'))), pw.field, err);
    form.addEventListener('submit', (e) => e.preventDefault());
    openModal({
      title: t('settings.deleteAccount'),
      body: form,
      actions: [
        { label: t('common.cancel'), value: false },
        {
          label: t('settings.deleteConfirm'), danger: true,
          onClick: async (close) => {
            setError(err, '');
            if (!pw.input.value) {
              showFieldErrors(form, { fields: { delpw: 'required' } });
              return false;
            }
            try {
              await api.delete('/users/me', { body: { password: pw.input.value } });
            } catch (e) {
              const mapped = e.fields?.password ? { fields: { delpw: e.fields.password } } : null;
              if (!mapped || !showFieldErrors(form, mapped)) setError(err, errorMessage(e));
              return false;
            }
            close(true);
            const me = await api.get('/auth/me').catch(() => ({ user: null, csrfToken: null }));
            setSession(me.user, me.csrfToken);
            toast(t('settings.deleted'), { type: 'info' });
            return true;
          },
        },
      ],
    });
  }

  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t('nav.settings')), h('p', {}, t('settings.lead')))),
    h('div', { class: 'settings-layout' },
      h('nav', { class: 'settings-nav glass', 'aria-label': t('nav.settings') }, [['appearance', 'sliders'], ['language', 'globe'], ['privacy', 'shield'], ['security', 'lock'], ['data', 'database']].map(([id, ic]) => h('a', { href: `#${id}`, onClick: (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, icon(ic, 18), t(`settings.nav.${id}`)))),
      h('div', { class: 'stack-l settings-main' }, appearance, langSearch, privacy, security, data)));
  loadSessions();
  return undefined;
}
