// Kleine UI-Bausteine: Toasts, Dialoge, Menüs, Avatare, Skeletons, Formularhilfen.
import { h, icon, clear, trapFocus, $$ } from '../lib/dom.js';
import { t } from '../i18n.js';

// ── Toasts ────────────────────────────────────────────────────────────
let toastHost;
export function toast(message, { type = 'ok', duration = 4200, action } = {}) {
  if (!toastHost) {
    toastHost = h('div', { class: 'toasts', role: 'region', 'aria-live': 'polite', 'aria-label': t('common.notifications') });
    document.body.append(toastHost);
  }
  const iconName = type === 'error' ? 'alert-circle' : type === 'info' ? 'info' : 'check-circle';
  const el = h('div', { class: ['toast', type], role: type === 'error' ? 'alert' : 'status' },
    icon(iconName, 20), h('span', {}, message),
    action ? h('button', { class: 't-action', onClick: () => { action.onClick(); dismiss(); } }, action.label) : null);
  toastHost.append(el);
  const dismiss = () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  };
  if (duration) setTimeout(dismiss, duration);
  return dismiss;
}
export const toastError = (e) => toast(typeof e === 'string' ? e : errorMessage(e), { type: 'error', duration: 6000 });

/** Übersetzt einen ApiError in eine verständliche Meldung. */
export function errorMessage(err) {
  if (!err) return t('err.INTERNAL');
  const key = `err.${err.code}`;
  const translated = t(key);
  if (translated !== key) return translated;
  return err.message || t('err.INTERNAL');
}

// ── Dialoge ───────────────────────────────────────────────────────────
let modalDepth = 0;
const modalStack = [];
export function openModal({ title, subtitle, body, actions = [], wide = false, onClose, dismissible = true }) {
  const previous = document.activeElement;
  const titleId = `m-${Math.random().toString(36).slice(2, 8)}`;
  const close = (result) => {
    release();
    document.removeEventListener('keydown', onDocKey);
    const at = modalStack.indexOf(backdrop);
    if (at >= 0) modalStack.splice(at, 1);
    backdrop.remove();
    modalDepth--;
    if (modalDepth === 0) document.body.style.overflow = '';
    previous?.focus?.();
    onClose?.(result);
  };
  const dialog = h('div', { class: ['modal', wide && 'wide'], role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    dismissible ? h('button', { class: 'btn btn-ghost btn-icon btn-sm modal-close', 'aria-label': t('common.close'), onClick: () => close(null) }, icon('x', 18)) : null,
    title ? h('h2', { id: titleId }, title) : null,
    subtitle ? h('p', { class: 'modal-sub' }, subtitle) : null,
    body,
    actions.length ? h('div', { class: 'modal-actions' }, actions.map((a) => {
      const btn = h('button', { class: ['btn', a.primary && 'btn-primary', a.danger && 'btn-danger', a.className], type: 'button' }, a.label);
      btn.addEventListener('click', async () => {
        if (a.onClick) {
          btn.disabled = true;
          try {
            const r = await a.onClick(close);
            if (r === false) btn.disabled = false;
          } catch (e) {
            btn.disabled = false;
            throw e;
          }
        } else close(a.value);
      });
      return btn;
    })) : null);
  const backdrop = h('div', { class: 'modal-backdrop' }, dialog);
  backdrop.addEventListener('mousedown', (e) => {
    if (dismissible && e.target === backdrop) close(null);
  });
  backdrop.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dismissible) {
      e.stopPropagation();
      close(null);
    }
  });
  // Escape schließt den obersten Dialog auch dann, wenn der Fokus gerade noch nicht im Dialog liegt.
  const onDocKey = (e) => {
    if (e.key === 'Escape' && dismissible && !e.defaultPrevented && modalStack[modalStack.length - 1] === backdrop) {
      e.preventDefault();
      close(null);
    }
  };
  document.addEventListener('keydown', onDocKey);
  modalStack.push(backdrop);
  document.body.append(backdrop);
  modalDepth++;
  document.body.style.overflow = 'hidden';
  const release = trapFocus(dialog);
  const focusTarget = dialog.querySelector('[autofocus], input, textarea, select') || dialog.querySelector('.modal-actions .btn-primary') || dialog.querySelector('button');
  setTimeout(() => focusTarget?.focus(), 30);
  return { close, el: dialog };
}

/** Bestätigungsdialog → Promise<boolean> */
export function confirmDialog({ title, message, confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    openModal({
      title,
      subtitle: message,
      onClose: (r) => resolve(r === true),
      actions: [
        { label: t('common.cancel'), value: false },
        { label: confirmLabel || t('common.confirm'), value: true, primary: !danger, danger },
      ],
    });
  });
}

/** Texteingabe-Dialog → Promise<string|null> */
export function promptDialog({ title, subtitle, label, value = '', placeholder = '', confirmLabel, maxLength = 80, type = 'text' }) {
  return new Promise((resolve) => {
    const input = h('input', { class: 'input', type, value, placeholder, maxlength: maxLength, autofocus: true });
    const field = h('div', { class: 'field' }, label ? h('label', {}, label) : null, input, h('div', { class: 'error' }, t('validation.required')));
    const submit = (close) => {
      const v = input.value.trim();
      if (!v) {
        field.classList.add('invalid');
        input.focus();
        return false;
      }
      close(v);
      return true;
    };
    const m = openModal({
      title,
      subtitle,
      body: field,
      onClose: (r) => resolve(typeof r === 'string' ? r : null),
      actions: [
        { label: t('common.cancel'), value: null },
        { label: confirmLabel || t('common.save'), primary: true, onClick: submit },
      ],
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submit(m.close);
      }
    });
    input.addEventListener('input', () => field.classList.remove('invalid'));
  });
}

// ── Popover-Menü ──────────────────────────────────────────────────────
let openMenuEl = null;
export function closeMenu() {
  if (openMenuEl) {
    openMenuEl.cleanup();
    openMenuEl = null;
  }
}

/**
 * items: { label, icon, onClick, href, danger, checked, heading } | { sep: true }
 * opts.align: 'start' | 'end'; opts.placement: 'bottom' | 'top'
 */
export function openMenu(anchor, items, { align = 'start', placement = 'bottom' } = {}) {
  closeMenu();
  const menu = h('div', { class: 'menu', role: 'menu' });
  const trigger = anchor;
  for (const it of items) {
    if (it.sep) menu.append(h('div', { class: 'menu-sep', role: 'separator' }));
    else if (it.heading) menu.append(h('div', { class: 'menu-label' }, it.label));
    else {
      const tag = it.href ? 'a' : 'button';
      const el = h(tag, { class: ['menu-item', it.danger && 'danger'], role: 'menuitem', type: it.href ? undefined : 'button', href: it.href, 'data-link': it.href && !it.external ? true : undefined, target: it.external ? '_blank' : undefined, rel: it.external ? 'noopener' : undefined },
        it.icon ? icon(it.icon, 18) : null, h('span', {}, it.label), it.checked ? icon('check', 16, 'check') : null);
      el.addEventListener('click', () => {
        closeMenu();
        it.onClick?.();
      });
      menu.append(el);
    }
  }
  document.body.append(menu);
  const r = trigger.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  let left = align === 'end' ? r.right - mw : r.left;
  left = Math.max(10, Math.min(left, window.innerWidth - mw - 10));
  let top = placement === 'top' ? r.top - mh - 8 : r.bottom + 8;
  if (top + mh > window.innerHeight - 10) top = Math.max(10, r.top - mh - 8);
  if (top < 10) top = 10;
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  const items$ = () => $$('.menu-item', menu);
  const onDoc = (e) => {
    if (!menu.contains(e.target) && !trigger.contains(e.target)) closeMenu();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      closeMenu();
      trigger.focus?.();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const list = items$();
      const i = list.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
      list[next]?.focus();
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', onDoc, true), 0);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', closeMenu, { once: true });
  window.addEventListener('scroll', closeMenu, { once: true, capture: true });
  items$()[0]?.focus();
  openMenuEl = {
    cleanup() {
      document.removeEventListener('pointerdown', onDoc, true);
      document.removeEventListener('keydown', onKey);
      menu.remove();
    },
  };
  trigger.setAttribute?.('aria-expanded', 'true');
  const origCleanup = openMenuEl.cleanup;
  openMenuEl.cleanup = () => {
    trigger.removeAttribute?.('aria-expanded');
    origCleanup();
  };
  return menu;
}

// ── Avatare & Seiten-Icons ────────────────────────────────────────────
function hashString(s) {
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(hash);
}
const PALETTE = [
  ['#7c5cff', '#3b82f6'], ['#e24d8b', '#8b5cf6'], ['#14b8a6', '#3b82f6'], ['#f59e0b', '#f43f5e'],
  ['#22c55e', '#06b6d4'], ['#6366f1', '#d946ef'], ['#0ea5e9', '#8b5cf6'], ['#f97316', '#ec4899'],
];

export function avatarEl(user, size = 40) {
  const el = h('div', { class: 'avatar', style: { '--size': `${size}px` }, 'aria-hidden': 'true' });
  if (user?.avatarVersion) {
    el.append(h('img', { src: `/api/users/me/avatar?v=${user.avatarVersion}`, alt: '', width: size, height: size, loading: 'lazy' }));
  } else {
    const name = user?.displayName || user?.username || '?';
    const [c1, c2] = PALETTE[hashString(user?.username || name) % PALETTE.length];
    el.style.background = `linear-gradient(135deg, ${c1}, ${c2})`;
    el.textContent = name.trim().slice(0, 1).toUpperCase();
  }
  return el;
}

export function siteIcon(label, host = label, size = 44) {
  const [c1, c2] = PALETTE[hashString(String(host)) % PALETTE.length];
  const letter = String(label || host || '?').replace(/^www\./, '').trim().slice(0, 1) || '?';
  return h('div', { class: 'site-icon', style: { '--size': `${size}px`, '--c1': c1, '--c2': c2 }, 'aria-hidden': 'true' }, letter);
}

// ── Skeletons & Zustände ──────────────────────────────────────────────
export const skeleton = (w = '100%', hgt = '16px', radius) => h('div', { class: 'skeleton', style: { width: w, height: hgt, ...(radius ? { borderRadius: radius } : {}) } });
export const loaderCenter = (label = t('common.loading')) => h('div', { class: 'loader-center', role: 'status' }, h('div', { class: 'spinner' }), h('span', {}, label));

export function emptyState({ icon: ic = 'globe', title, text, action }) {
  return h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, icon(ic, 34)), h('h3', {}, title), text ? h('p', { class: 'muted' }, text) : null, action || null);
}

/** Button mit Lade-Zustand: führt fn aus, zeigt Spinner. */
export function loadingButton(btn, fn) {
  return async (...args) => {
    if (btn.classList.contains('loading')) return undefined;
    btn.classList.add('loading');
    const spinner = h('span', { class: 'spinner' });
    btn.prepend(spinner);
    try {
      return await fn(...args);
    } finally {
      btn.classList.remove('loading');
      spinner.remove();
    }
  };
}

/** Zeigt Feldfehler eines ApiError an den .field-Elementen eines Formulars. */
export function showFieldErrors(form, err, messages = {}) {
  let shown = false;
  for (const f of $$('.field', form)) f.classList.remove('invalid');
  for (const [name, code] of Object.entries(err?.fields || {})) {
    const input = form.querySelector(`[name="${name}"]`);
    const field = input?.closest('.field');
    if (!field) continue;
    field.classList.add('invalid');
    const msg = field.querySelector('.error');
    if (msg) {
      const key = `validation.${code}`;
      const text = t(key);
      msg.textContent = text !== key ? text : t('validation.invalid');
    }
    shown = true;
  }
  return shown;
}

export function setError(container, message) {
  clear(container);
  if (!message) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  container.append(icon('alert-circle', 18), h('span', {}, message));
}

export function copyText(text) {
  return navigator.clipboard?.writeText(text);
}
