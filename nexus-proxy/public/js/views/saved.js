// Gespeicherte Seiten ("Später lesen") mit Notizen und Suche.
import { h, icon, clear, debounce } from '../lib/dom.js';
import { api } from '../api.js';
import { t, relativeTime, formatDate } from '../i18n.js';
import { siteIcon, skeleton, emptyState, openMenu, openModal, toast, toastError, errorMessage, copyText, setError, showFieldErrors } from '../components/ui.js';
import { browserHref } from '../lib/navigate.js';
import { navigate } from '../router.js';

export function mount(container) {
  let items = [];
  let query = '';
  const list = h('div', { class: 'stack' });
  const search = h('input', { class: 'input', type: 'search', placeholder: t('saved.search'), 'aria-label': t('saved.search'), maxlength: 100 });
  const count = h('span', { class: 'muted small' });

  container.append(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, t('nav.saved')), h('p', {}, t('saved.lead'))), h('div', { class: 'page-actions' }, count)),
    h('div', { class: 'toolbar-row' }, h('div', { class: 'toolbar-fields grow' }, search)),
    list);
  list.append(...Array.from({ length: 4 }, () => skeleton('100%', '84px', '16px')));

  function row(s) {
    const menuBtn = h('button', { class: 'btn btn-ghost btn-icon btn-sm', type: 'button', 'aria-label': t('favorites.actions', { name: s.title }), 'aria-haspopup': 'menu' }, icon('more-vertical', 18));
    menuBtn.addEventListener('click', () => openMenu(menuBtn, [
      { label: t('favorites.open'), icon: 'external-link', onClick: () => navigate(browserHref(s.url)) },
      { label: t('favorites.openNewTab'), icon: 'plus', onClick: () => navigate(browserHref(s.url, { newTab: true })) },
      { label: t('browser.copyAddress'), icon: 'link', onClick: () => copyText(s.url)?.then(() => toast(t('common.copied'), { type: 'info' })) },
      { sep: true },
      { label: t('saved.edit'), icon: 'edit-2', onClick: () => edit(s) },
      { label: t('common.delete'), icon: 'trash-2', danger: true, onClick: () => remove(s) },
    ], { align: 'end' }));
    return h('article', { class: 'saved-row glass' },
      h('a', { class: 'saved-main', href: browserHref(s.url), 'data-link': true },
        siteIcon(s.title, s.host, 46),
        h('div', { class: 'grow' },
          h('b', { class: 'truncate' }, s.title),
          h('span', { class: 'truncate sub' }, s.url.replace(/^https?:\/\//, '')),
          s.note ? h('p', { class: 'saved-note' }, icon('message-circle', 14), s.note) : null)),
      h('time', { class: 'saved-date faint small', datetime: new Date(s.createdAt).toISOString(), title: formatDate(s.createdAt) }, relativeTime(s.createdAt)),
      menuBtn);
  }

  function render() {
    clear(list);
    count.textContent = items.length ? t('common.items', { n: items.length }) : '';
    if (!items.length) {
      list.append(query
        ? emptyState({ icon: 'search', title: t('saved.noMatch'), text: t('common.noResults', { q: query }) })
        : emptyState({ icon: 'bookmark', title: t('saved.emptyTitle'), text: t('saved.emptyText'), action: h('a', { class: 'btn btn-primary', href: '/browser', 'data-link': true }, t('home.openBrowser')) }));
      return;
    }
    list.append(...items.map(row));
  }

  async function load() {
    try {
      const res = await api.get(`/saved${query ? `?q=${encodeURIComponent(query)}` : ''}`);
      items = res.saved;
      render();
    } catch (e) {
      clear(list).append(emptyState({ icon: 'alert-circle', title: errorMessage(e), action: h('button', { class: 'btn', type: 'button', onClick: load }, t('common.retry')) }));
    }
  }

  function edit(s) {
    const title = h('input', { class: 'input', name: 'title', value: s.title, maxlength: 160 });
    const note = h('textarea', { class: 'textarea', name: 'note', maxlength: 500, rows: 4, placeholder: t('saved.notePlaceholder') }, s.note || '');
    const err = h('div', { class: 'form-error', role: 'alert', hidden: true });
    const form = h('form', { class: 'stack', novalidate: true },
      h('div', { class: 'field' }, h('label', {}, t('favorites.name')), title, h('div', { class: 'error' })),
      h('div', { class: 'field' }, h('label', {}, t('saved.note')), note, h('div', { class: 'hint' }, t('saved.noteHint')), h('div', { class: 'error' })),
      err);
    form.addEventListener('submit', (e) => e.preventDefault());
    openModal({
      title: t('saved.edit'),
      body: form,
      actions: [
        { label: t('common.cancel'), value: false },
        {
          label: t('common.save'), primary: true,
          onClick: async (close) => {
            setError(err, '');
            try {
              const { saved } = await api.patch(`/saved/${s.id}`, { title: title.value.trim(), note: note.value.trim() });
              Object.assign(s, saved);
              close(true);
              render();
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

  async function remove(s) {
    try {
      await api.delete(`/saved/${s.id}`);
    } catch (e) {
      toastError(e);
      return;
    }
    items = items.filter((x) => x.id !== s.id);
    render();
    toast(t('saved.removed'), {
      type: 'info', duration: 7000,
      action: { label: t('common.undo'), onClick: () => api.post('/saved', { title: s.title, url: s.url, note: s.note }).then(load).catch(toastError) },
    });
  }

  search.addEventListener('input', debounce(() => { query = search.value.trim(); load(); }, 220));
  load();
  return undefined;
}
