// Favoriten: Kategorien, Umbenennen, Sortieren (auch per Drag & Drop), Löschen mit Rückgängig.
import { h, icon, clear } from '../lib/dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { t, relativeTime } from '../i18n.js';
import { siteIcon, skeleton, emptyState, openMenu, openModal, promptDialog, confirmDialog, toast, toastError, errorMessage, setError, showFieldErrors } from '../components/ui.js';
import { loadFavorites, loadAllowlist } from '../lib/actions.js';
import { browserHref } from '../lib/navigate.js';
import { navigate } from '../router.js';
import { openDomainRequestDialog } from '../components/dialogs.js';

const SWATCHES = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#f97316', '#f43f5e', '#ec4899'];
const SORTS = ['manual', 'az', 'visits', 'new'];

export function mount(container) {
  let filter = 'all'; // 'all' | 'none' | categoryId
  let sort = localStorage.getItem('nexus.favSort') || 'manual';
  if (!SORTS.includes(sort)) sort = 'manual';
  let query = '';
  let dragId = null;

  const list = h('div', { class: 'fav-grid' });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': t('favorites.categories') });
  const search = h('input', { class: 'input', type: 'search', placeholder: t('favorites.search'), 'aria-label': t('favorites.search'), maxlength: 60 });
  const sortSel = h('select', { class: 'select', 'aria-label': t('favorites.sortBy') }, SORTS.map((s) => h('option', { value: s, selected: s === sort }, t(`favorites.sort.${s}`))));
  const addBtn = h('button', { class: 'btn btn-primary', type: 'button', onClick: () => editDialog() }, icon('plus', 18), t('favorites.add'));
  const catBtn = h('button', { class: 'btn', type: 'button', onClick: manageCategories }, icon('folder', 18), t('favorites.manageCategories'));

  container.append(
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, t('nav.favorites')), h('p', {}, t('favorites.lead'))),
      h('div', { class: 'page-actions' }, catBtn, addBtn)),
    h('div', { class: 'toolbar-row' }, chips, h('div', { class: 'toolbar-fields' }, search, sortSel)),
    list);

  list.append(...Array.from({ length: 6 }, () => skeleton('100%', '116px', '18px')));

  const catById = (id) => state.categories.find((c) => c.id === id);
  const ordered = () => [...state.favorites].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  function visible() {
    let items = ordered();
    if (filter === 'none') items = items.filter((f) => f.categoryId == null);
    else if (filter !== 'all') items = items.filter((f) => f.categoryId === filter);
    const q = query.trim().toLowerCase();
    if (q) items = items.filter((f) => f.title.toLowerCase().includes(q) || f.host.includes(q));
    if (sort === 'az') items.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'visits') items.sort((a, b) => b.visitCount - a.visitCount || a.title.localeCompare(b.title));
    else if (sort === 'new') items.sort((a, b) => b.createdAt - a.createdAt);
    return items;
  }

  function renderChips() {
    clear(chips);
    const count = (fn) => state.favorites.filter(fn).length;
    const mk = (id, label, n, color) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(filter === id), style: color ? { '--chip-color': color } : undefined, onClick: () => { filter = id; render(); } },
      color ? h('span', { class: 'dot' }) : null, label, h('span', { class: 'chip-n' }, String(n)));
    chips.append(mk('all', t('common.all'), state.favorites.length));
    for (const c of state.categories) chips.append(mk(c.id, c.name, count((f) => f.categoryId === c.id), c.color));
    if (state.categories.length && count((f) => f.categoryId == null)) chips.append(mk('none', t('favorites.uncategorized'), count((f) => f.categoryId == null)));
  }

  function card(f) {
    const cat = catById(f.categoryId);
    const dragEnabled = sort === 'manual' && filter === 'all' && !query;
    const open = h('a', { class: 'fav-open', href: browserHref(f.url), 'data-link': true, onClick: () => api.post(`/favorites/${f.id}/visit`).catch(() => {}) },
      siteIcon(f.title, f.host, 48),
      h('div', { class: 'fav-meta' },
        h('b', { class: 'truncate' }, f.title),
        h('span', { class: 'truncate' }, f.host.replace(/^www\./, '')),
        h('div', { class: 'fav-tags' },
          cat ? h('span', { class: 'cat-pill', style: { '--chip-color': cat.color } }, h('i', {}), cat.name) : null,
          f.visitCount ? h('span', { class: 'faint' }, t(f.visitCount === 1 ? 'common.view' : 'common.views', { n: f.visitCount })) : null)));
    const menuBtn = h('button', { class: 'btn btn-ghost btn-icon btn-sm fav-menu', type: 'button', 'aria-label': t('favorites.actions', { name: f.title }), 'aria-haspopup': 'menu' }, icon('more-vertical', 18));
    menuBtn.addEventListener('click', () => openMenu(menuBtn, [
      { label: t('favorites.open'), icon: 'external-link', onClick: () => navigate(browserHref(f.url)) },
      { label: t('favorites.openNewTab'), icon: 'plus', onClick: () => navigate(browserHref(f.url, { newTab: true })) },
      { sep: true },
      { label: t('common.rename'), icon: 'edit-2', onClick: () => rename(f) },
      { label: t('favorites.edit'), icon: 'sliders', onClick: () => editDialog(f) },
      { label: t('favorites.moveUp'), icon: 'arrow-up', onClick: () => move(f, -1) },
      { label: t('favorites.moveDown'), icon: 'arrow-down', onClick: () => move(f, 1) },
      { sep: true },
      { label: t('common.delete'), icon: 'trash-2', danger: true, onClick: () => remove(f) },
    ], { align: 'end' }));
    const el = h('article', { class: ['fav-card', 'glass', dragEnabled && 'draggable'], dataset: { id: String(f.id) }, draggable: dragEnabled ? 'true' : undefined }, open, menuBtn);
    if (dragEnabled) {
      el.addEventListener('dragstart', (e) => {
        dragId = f.id;
        el.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(f.id));
      });
      el.addEventListener('dragend', () => {
        dragId = null;
        el.classList.remove('dragging');
        list.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
      });
      el.addEventListener('dragover', (e) => {
        if (dragId === null || dragId === f.id) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        el.classList.add('drop-target');
      });
      el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
      el.addEventListener('drop', async (e) => {
        e.preventDefault();
        el.classList.remove('drop-target');
        if (dragId === null || dragId === f.id) return;
        const ids = ordered().map((x) => x.id);
        ids.splice(ids.indexOf(dragId), 1);
        ids.splice(ids.indexOf(f.id), 0, dragId);
        await applyOrder(ids);
      });
    }
    return el;
  }

  function render() {
    renderChips();
    const items = visible();
    clear(list);
    if (!state.favorites.length) {
      list.append(emptyState({
        icon: 'star', title: t('favorites.emptyTitle'), text: t('favorites.emptyText'),
        action: h('div', { class: 'row wrap' }, h('button', { class: 'btn btn-primary', type: 'button', onClick: () => editDialog() }, icon('plus', 18), t('favorites.add')), h('a', { class: 'btn', href: '/browser', 'data-link': true }, t('home.openBrowser'))),
      }));
      list.classList.add('is-empty');
      return;
    }
    list.classList.remove('is-empty');
    if (!items.length) {
      list.append(emptyState({ icon: 'search', title: t('favorites.noMatch'), text: query ? t('common.noResults', { q: query }) : t('favorites.noMatchText') }));
      list.classList.add('is-empty');
      return;
    }
    list.append(...items.map(card));
  }

  async function applyOrder(ids) {
    const before = state.favorites.map((f) => ({ id: f.id, sortOrder: f.sortOrder }));
    ids.forEach((id, i) => { const f = state.favorites.find((x) => x.id === id); if (f) f.sortOrder = i; });
    render();
    try {
      await api.post('/favorites/reorder', { ids });
    } catch (e) {
      for (const b of before) { const f = state.favorites.find((x) => x.id === b.id); if (f) f.sortOrder = b.sortOrder; }
      render();
      toastError(e);
    }
  }

  async function move(f, dir) {
    const vis = visible();
    const i = vis.findIndex((x) => x.id === f.id);
    const other = vis[i + dir];
    if (!other) return;
    if (sort !== 'manual') {
      sort = 'manual';
      sortSel.value = 'manual';
      localStorage.setItem('nexus.favSort', 'manual');
    }
    const ids = ordered().map((x) => x.id);
    const a = ids.indexOf(f.id);
    const b = ids.indexOf(other.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    await applyOrder(ids);
  }

  async function rename(f) {
    const title = await promptDialog({ title: t('common.rename'), label: t('favorites.name'), value: f.title, maxLength: 80 });
    if (!title || title === f.title) return;
    try {
      const { favorite } = await api.patch(`/favorites/${f.id}`, { title });
      Object.assign(f, favorite);
      render();
    } catch (e) {
      toastError(e);
    }
  }

  async function remove(f) {
    try {
      await api.delete(`/favorites/${f.id}`);
    } catch (e) {
      toastError(e);
      return;
    }
    state.favorites = state.favorites.filter((x) => x.id !== f.id);
    render();
    toast(t('favorites.removed', { name: f.title }), {
      type: 'info', duration: 7000,
      action: {
        label: t('common.undo'),
        onClick: async () => {
          try {
            await api.post('/favorites', { title: f.title, url: f.url, categoryId: f.categoryId });
            await loadFavorites(true);
            render();
          } catch (e) { toastError(e); }
        },
      },
    });
  }

  /** Dialog zum Anlegen und Bearbeiten (Titel, Adresse, Kategorie). */
  function editDialog(f) {
    const editing = !!f;
    const url = h('input', { class: 'input', name: 'url', value: f?.url || '', placeholder: 'https://de.wikipedia.org/', inputmode: 'url', autocapitalize: 'off', spellcheck: false, maxlength: 2048 });
    const title = h('input', { class: 'input', name: 'title', value: f?.title || '', maxlength: 80, placeholder: t('favorites.titlePlaceholder') });
    const cat = h('select', { class: 'select', name: 'categoryId' }, h('option', { value: '' }, t('favorites.uncategorized')), state.categories.map((c) => h('option', { value: String(c.id), selected: f?.categoryId === c.id || (!editing && filter === c.id) }, c.name)));
    const err = h('div', { class: 'form-error', role: 'alert', hidden: true });
    const form = h('form', { class: 'stack', novalidate: true },
      h('div', { class: 'field' }, h('label', {}, t('favorites.address')), url, h('div', { class: 'error' })),
      h('div', { class: 'field' }, h('label', {}, `${t('favorites.name')} (${t('common.optional')})`), title, h('div', { class: 'error' })),
      h('div', { class: 'field' }, h('label', {}, t('favorites.category')), cat),
      err);
    form.addEventListener('submit', (e) => e.preventDefault());
    openModal({
      title: editing ? t('favorites.edit') : t('favorites.add'),
      body: form,
      actions: [
        { label: t('common.cancel'), value: false },
        {
          label: editing ? t('common.save') : t('common.add'), primary: true,
          onClick: async (close) => {
            setError(err, '');
            let address = url.value.trim();
            if (address && !/^[a-z][a-z0-9+.-]*:/i.test(address)) address = `https://${address}`;
            const body = { url: address, categoryId: cat.value ? Number(cat.value) : null };
            if (title.value.trim()) body.title = title.value.trim();
            try {
              if (editing) {
                if (!body.title) body.title = f.title;
                const { favorite } = await api.patch(`/favorites/${f.id}`, body);
                Object.assign(f, favorite);
              } else {
                const { favorite } = await api.post('/favorites', body);
                state.favorites.push(favorite);
              }
              close(true);
              render();
              return true;
            } catch (e) {
              if (e.code === 'DOMAIN_NOT_ALLOWED') {
                setError(err, t('favorites.notAllowed'));
                err.append(h('button', { class: 'btn btn-sm', type: 'button', onClick: () => openDomainRequestDialog(address.replace(/^https?:\/\//, '').split('/')[0]) }, t('omnibox.requestDomain')));
              } else if (!showFieldErrors(form, e)) setError(err, errorMessage(e));
              return false;
            }
          },
        },
      ],
    });
  }

  /** Kategorien verwalten: anlegen, umbenennen, Farbe ändern, löschen. */
  function manageCategories() {
    const body = h('div', { class: 'stack' });
    const modal = openModal({ title: t('favorites.manageCategories'), subtitle: t('favorites.categoriesHint'), body, wide: false, actions: [{ label: t('common.close'), value: true, primary: true }], onClose: () => render() });
    const paintRows = () => {
      clear(body);
      const newName = h('input', { class: 'input', placeholder: t('favorites.newCategory'), maxlength: 30, 'aria-label': t('favorites.newCategory') });
      let newColor = SWATCHES[state.categories.length % SWATCHES.length];
      const swatches = (current, onPick) => h('div', { class: 'swatches', role: 'group' }, SWATCHES.map((c) => h('button', { class: ['swatch', c === current && 'on'], type: 'button', style: { '--c': c }, 'aria-label': c, 'aria-pressed': String(c === current), onClick: (e) => {
        onPick(c);
        e.currentTarget.parentElement.querySelectorAll('.swatch').forEach((s) => { s.classList.toggle('on', s === e.currentTarget); s.setAttribute('aria-pressed', String(s === e.currentTarget)); });
      } })));
      const addRow = h('form', { class: 'cat-add' }, newName, swatches(newColor, (c) => { newColor = c; }), h('button', { class: 'btn btn-primary btn-sm', type: 'submit' }, icon('plus', 16), t('common.add')));
      addRow.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!newName.value.trim()) return newName.focus();
        try {
          const { category } = await api.post('/favorites/categories', { name: newName.value.trim(), color: newColor });
          state.categories.push(category);
          paintRows();
        } catch (er) {
          toastError(er);
        }
      });
      body.append(addRow);
      if (!state.categories.length) body.append(h('p', { class: 'muted center' }, t('favorites.noCategories')));
      for (const c of state.categories) {
        const name = h('input', { class: 'input', value: c.name, maxlength: 30, 'aria-label': t('favorites.name') });
        const saveName = async () => {
          const v = name.value.trim();
          if (!v || v === c.name) { name.value = c.name; return; }
          try {
            const { category } = await api.patch(`/favorites/categories/${c.id}`, { name: v });
            Object.assign(c, category);
          } catch (er) { toastError(er); name.value = c.name; }
        };
        name.addEventListener('change', saveName);
        name.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), name.blur()));
        const count = state.favorites.filter((f) => f.categoryId === c.id).length;
        body.append(h('div', { class: 'cat-row' },
          name,
          swatches(c.color, async (color) => {
            try {
              const { category } = await api.patch(`/favorites/categories/${c.id}`, { color });
              Object.assign(c, category);
            } catch (er) { toastError(er); }
          }),
          h('button', { class: 'btn btn-ghost btn-icon btn-sm', type: 'button', 'aria-label': t('common.delete'), title: t('common.delete'), onClick: async () => {
            if (!(await confirmDialog({ title: t('favorites.deleteCategory'), message: t('favorites.deleteCategoryText', { name: c.name, n: count }), confirmLabel: t('common.delete'), danger: true }))) return;
            try {
              await api.delete(`/favorites/categories/${c.id}`);
              state.categories = state.categories.filter((x) => x.id !== c.id);
              for (const f of state.favorites) if (f.categoryId === c.id) f.categoryId = null;
              if (filter === c.id) filter = 'all';
              paintRows();
            } catch (er) { toastError(er); }
          } }, icon('trash-2', 18))));
      }
    };
    paintRows();
    void modal;
  }

  search.addEventListener('input', () => { query = search.value; render(); });
  sortSel.addEventListener('change', () => { sort = sortSel.value; localStorage.setItem('nexus.favSort', sort); render(); });

  Promise.all([loadFavorites(true), loadAllowlist().catch(() => [])]).then(render).catch((e) => {
    clear(list).append(emptyState({ icon: 'alert-circle', title: errorMessage(e), action: h('button', { class: 'btn', type: 'button', onClick: () => navigate('/favorites') }, t('common.retry')) }));
  });
  void relativeTime;
  return undefined;
}
