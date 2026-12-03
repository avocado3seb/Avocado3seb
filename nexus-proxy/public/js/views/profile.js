// Profil: Anzeigename, Avatar (clientseitig verkleinert), Kontoübersicht.
import { h, icon, clear } from '../lib/dom.js';
import { api } from '../api.js';
import { state, setSession } from '../store.js';
import { t, formatDate, formatNumber } from '../i18n.js';
import { avatarEl, toast, toastError, errorMessage, setError, showFieldErrors, loadingButton, confirmDialog } from '../components/ui.js';

const AVATAR_SIZE = 256;
const MAX_INPUT_BYTES = 12 * 1024 * 1024;

/** Zuschneiden (Mitte, quadratisch), auf 256 px verkleinern und als WebP/PNG kodieren. */
async function prepareAvatar(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw Object.assign(new Error('type'), { code: 'invalid_image' });
  if (file.size > MAX_INPUT_BYTES) throw Object.assign(new Error('size'), { code: 'too_large' });
  const bitmap = await createImageBitmap(file).catch(() => { throw Object.assign(new Error('decode'), { code: 'invalid_image' }); });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  bitmap.close?.();
  for (const [type, quality] of [['image/webp', 0.88], ['image/jpeg', 0.88], ['image/png', undefined]]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
    if (blob && blob.type === type && blob.size <= 256 * 1024) return blob;
  }
  throw Object.assign(new Error('size'), { code: 'too_large' });
}

export function mount(container) {
  const u = state.user;
  const hero = h('section', { class: 'card glass profile-hero' });
  const facts = h('section', { class: 'card glass' });
  const fileInput = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', 'aria-label': t('profile.upload'), tabindex: '-1' });

  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t('nav.profile')), h('p', {}, t('profile.lead')))),
    h('div', { class: 'profile-grid' }, hero, h('div', { class: 'stack-l' }, nameCard(), facts)),
    fileInput);

  function paintHero() {
    const user = state.user;
    clear(hero);
    const uploadBtn = h('button', { class: 'btn btn-primary', type: 'button' }, icon('upload', 18), t(user.avatarVersion ? 'profile.change' : 'profile.upload'));
    uploadBtn.addEventListener('click', () => fileInput.click());
    const removeBtn = user.avatarVersion
      ? h('button', { class: 'btn btn-ghost', type: 'button', onClick: removeAvatar }, icon('trash-2', 18), t('profile.remove'))
      : null;
    hero.append(
      h('div', { class: 'profile-avatar' }, avatarEl(user, 128)),
      h('h2', { class: 'profile-name' }, user.displayName || user.username),
      h('p', { class: 'muted' }, `@${user.username}`),
      h('span', { class: ['badge', user.role === 'admin' && 'warn'] }, icon(user.role === 'admin' ? 'shield' : 'user', 14), t(`profile.role.${user.role}`)),
      h('div', { class: 'profile-actions' }, uploadBtn, removeBtn),
      h('p', { class: 'hint center' }, t('profile.avatarHint')),
      h('div', { class: 'form-error', role: 'alert', hidden: true, id: 'avatar-error' }));
  }

  const avatarError = () => hero.querySelector('#avatar-error');

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    setError(avatarError(), '');
    try {
      const blob = await prepareAvatar(file);
      const res = await api.upload('/users/me/avatar', blob, blob.type);
      toast(t('profile.avatarSaved'));
      setSession(res.user, state.csrf);
    } catch (e) {
      const code = e.code;
      const msg = code === 'invalid_image' ? t('validation.invalid_image') : code === 'too_large' ? t('profile.tooLarge') : errorMessage(e);
      setError(avatarError(), msg);
    }
  });

  async function removeAvatar() {
    if (!(await confirmDialog({ title: t('profile.remove'), message: t('profile.removeText'), confirmLabel: t('profile.remove'), danger: true }))) return;
    try {
      const res = await api.delete('/users/me/avatar');
      toast(t('profile.avatarRemoved'), { type: 'info' });
      setSession(res.user, state.csrf);
    } catch (e) {
      toastError(e);
    }
  }

  function nameCard() {
    const input = h('input', { class: 'input', name: 'displayName', id: 'pf-name', value: u.displayName || '', maxlength: 40, autocomplete: 'nickname' });
    const err = h('div', { class: 'form-error', role: 'alert', hidden: true });
    const btn = h('button', { class: 'btn btn-primary', type: 'submit' }, t('common.save'));
    const form = h('form', { class: 'stack', novalidate: true },
      h('div', { class: 'field' }, h('label', { for: 'pf-name' }, t('profile.displayName')), input, h('div', { class: 'hint' }, t('profile.displayNameHint')), h('div', { class: 'error' })),
      h('div', { class: 'field' }, h('label', { for: 'pf-user' }, t('common.username')), h('input', { class: 'input', id: 'pf-user', value: u.username, readonly: true, 'aria-describedby': 'pf-user-hint' }), h('div', { class: 'hint', id: 'pf-user-hint' }, t('profile.usernameFixed'))),
      err,
      h('div', { class: 'settings-actions' }, btn));
    const save = loadingButton(btn, async () => {
      setError(err, '');
      const value = input.value.trim();
      if (!value) {
        showFieldErrors(form, { fields: { displayName: 'required' } });
        return;
      }
      try {
        const res = await api.patch('/users/me', { displayName: value });
        toast(t('profile.nameSaved'));
        setSession(res.user, state.csrf);
      } catch (e) {
        if (!showFieldErrors(form, e)) setError(err, errorMessage(e));
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      save();
    });
    return h('section', { class: 'card glass' }, h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, t('profile.account'))), form);
  }

  async function paintFacts() {
    clear(facts).append(h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, t('profile.overview'))));
    const row = (ic, label, value) => h('div', { class: 'fact' }, h('span', { class: 'kpi-ico' }, icon(ic, 18)), h('div', {}, h('span', { class: 'muted small' }, label), h('b', {}, value)));
    const list = h('div', { class: 'facts' }, row('calendar', t('profile.memberSince'), formatDate(u.createdAt, { dateStyle: 'long' })));
    facts.append(list);
    try {
      const s = await api.get(`/stats?days=365&tz=${-new Date().getTimezoneOffset()}`);
      list.append(
        row('eye', t('profile.views'), formatNumber(s.totals.views)),
        row('star', t('profile.favorites'), formatNumber(s.extra.favorites)),
        row('search', t('profile.searches'), formatNumber(s.extra.searches)),
        row('award', t('profile.streak'), t('home.days', { n: s.streak })));
    } catch { /* Statistik ist optional */ }
    facts.append(h('div', { class: 'profile-links' },
      h('a', { class: 'btn btn-sm', href: '/settings', 'data-link': true }, icon('settings', 16), t('nav.settings')),
      h('a', { class: 'btn btn-sm', href: '/stats', 'data-link': true }, icon('bar-chart-2', 16), t('nav.stats'))));
  }

  paintHero();
  paintFacts();
  return undefined;
}
