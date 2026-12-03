// Wartungsseite (für alle außer Administratoren, solange der Wartungsmodus aktiv ist).
import { h, icon } from '../lib/dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { t } from '../i18n.js';
import { toast, loadingButton } from '../components/ui.js';
import { render, resetViews } from '../router.js';

export function mount(container) {
  const message = state.meta?.maintenance?.message || t('maintenance.default');
  const btn = h('button', { class: 'btn btn-primary', type: 'button' }, icon('refresh-cw', 18), t('maintenance.retry'));
  const check = loadingButton(btn, async () => {
    try {
      const meta = await api.get('/meta');
      state.meta = meta;
      if (!meta.maintenance.enabled) {
        resetViews();
        await render();
        return;
      }
      toast(t('maintenance.stillDown'), { type: 'info' });
    } catch {
      toast(t('err.NETWORK'), { type: 'error' });
    }
  });
  btn.addEventListener('click', check);
  container.append(h('section', { class: 'status-page' },
    h('div', { class: 'status-icon' }, icon('tool', 44)),
    h('h1', {}, t('maintenance.title')),
    h('p', { class: 'muted' }, t('maintenance.text')),
    h('p', { class: 'maint-message glass' }, message),
    h('div', { class: 'row wrap center-row' }, btn,
      state.user ? null : h('a', { class: 'btn', href: '/login', 'data-link': true }, icon('log-in', 18), t('maintenance.adminLogin')))));
  return undefined;
}
