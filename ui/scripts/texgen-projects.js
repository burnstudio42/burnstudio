/* Shared project library with separate IndexedDB stores for TexGen and SchemBuild. */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  let editor = window.BurnStudioTexGen;
  let schem = false;
  let bb = false;
  const root = $('texgenLibrary');
  const grid = $('texgenProjectGrid');
  const select = $('texgenProjectSelect');
  const status = $('texgenLibraryStatus');
  const retry = $('texgenLibraryRetry');
  const add = $('texgenProjectNew');
  const searchInput = $('texgenLibrarySearch');
  const searchClear = $('texgenLibrarySearchClear');
  const sortSelect = $('texgenLibrarySort');
  const dialog = $('texgenProjectDialog');
  const presetField = $('schemPresetField');
  const presetSelect = $('schemProjectPreset');
  const nameInput = $('texgenProjectName');
  const widthInput = $('texgenProjectWidth');
  const heightInput = $('texgenProjectHeight');
  const submit = $('texgenProjectSubmit');
  const menu = $('texgenCardMenu');
  const deleteDialog = $('texgenDeleteDialog');
  const deleteConfirm = $('texgenDeleteConfirm');
  const createOption = ':new-canvas';
  let legacyId = 'previous-texture';
  const messages = {
    en: {
      projects: 'Canvases', all: 'All canvases', new: 'New canvas', rename: 'Rename canvas',
      renameAction: 'Rename', deleteAction: 'Delete', deleteTitle: 'Delete canvas?', deleteFailed: 'Could not delete the canvas.',
      cardActions: 'Actions', search: 'Search…', clearSearch: 'Clear search',
      sortRecent: 'Recent', sortName: 'Name A–Z', sortLabel: 'Sort projects', noMatches: 'No matching items.',
      presetLabel: 'Starting template', presetEmpty: 'Empty build',
      presets: ['Tudor mill cottage', 'Sakura pagoda', 'Modern villa', 'Gothic gatehouse'],
      name: 'Name', width: 'Width, px', height: 'Height, px', cancel: 'Cancel',
      create: 'Create', save: 'Save', retry: 'Try again', required: 'Enter a canvas name.',
      empty: 'No canvases yet.', error: 'Could not load canvases.', failed: 'Could not save the canvas.',
      loading: 'Loading canvases…', legacy: 'Previous texture'
    },
    ru: {
      projects: 'Холсты', all: 'Все холсты', new: 'Новый холст', rename: 'Переименовать холст',
      renameAction: 'Переименовать', deleteAction: 'Удалить', deleteTitle: 'Удалить холст?', deleteFailed: 'Не удалось удалить холст.',
      cardActions: 'Действия', search: 'Поиск…', clearSearch: 'Очистить поиск',
      sortRecent: 'Сначала новые', sortName: 'По названию', sortLabel: 'Сортировка', noMatches: 'Ничего не найдено.',
      presetLabel: 'Стартовый шаблон', presetEmpty: 'Пустая постройка',
      presets: ['Фахверковый коттедж', 'Пагода в саду сакуры', 'Современная вилла', 'Готические ворота'],
      name: 'Название', width: 'Ширина, px', height: 'Высота, px', cancel: 'Отмена',
      create: 'Создать', save: 'Сохранить', retry: 'Повторить', required: 'Введите название холста.',
      empty: 'Холстов пока нет.', error: 'Не удалось загрузить холсты.', failed: 'Не удалось сохранить холст.',
      loading: 'Загрузка холстов…', legacy: 'Предыдущая текстура'
    }
  };
  const builds = {
    en: { projects:'Builds', all:'All builds', new:'New build', rename:'Rename build', deleteTitle:'Delete build?',
      deleteFailed:'Could not delete the build.', required:'Enter a build name.', empty:'No builds yet.',
      error:'Could not load builds.', failed:'Could not save the build.', loading:'Loading builds…', legacy:'Previous build' },
    ru: { projects:'Постройки', all:'Все постройки', new:'Новая постройка', rename:'Переименовать постройку', deleteTitle:'Удалить постройку?',
      deleteFailed:'Не удалось удалить постройку.', required:'Введите название постройки.', empty:'Построек пока нет.',
      error:'Не удалось загрузить постройки.', failed:'Не удалось сохранить постройку.', loading:'Загрузка построек…', legacy:'Предыдущая постройка' }
  };
  const t = key => {
    const lang = document.documentElement.lang === 'ru' ? 'ru' : 'en';
    return (bb ? window.BBenchGen.library[lang][key] : undefined) ?? (schem ? builds[lang][key] : undefined) ?? messages[lang][key];
  };
  const connections = {};
  let current;
  let cards = [];
  let loadedProjects = [];
  let busy = false;
  let editing;
  let imported;
  let menuCard;
  let deleting;
  let showScreen;

  function database(name = bb ? 'burnstudio-bbenchgen' : schem ? 'burnstudio-schembuild' : 'burncraft-texgen') {
    connections[name] ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('projects', { keyPath: 'id' });
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); delete connections[name]; };
        db.onclose = () => { delete connections[name]; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    }).catch(error => { delete connections[name]; throw error; });
    return connections[name];
  }

  function read(db, id) {
    return new Promise((resolve, reject) => {
      const store = db.transaction('projects').objectStore('projects');
      const request = id ? store.get(id) : store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function write(db, action) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('projects', 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      action(transaction.objectStore('projects'));
    });
  }

  function migrate(db) {
    if (bb) return;
    const data = editor.legacy();
    if (!data) return;
    return write(db, store => {
      const request = store.get(legacyId);
      request.onsuccess = () => {
        if (!request.result) store.add({
          id: legacyId, name: data.name && data.name !== 'texture' ? data.name : t('legacy'),
          data, savedAt: Date.now()
        });
      };
    });
  }

  function announce(key, error = false) {
    status.hidden = !key;
    status.textContent = key ? t(key) : '';
    status.classList.toggle('is-error', error);
  }

  function setBusy(value) {
    busy = value;
    $('bbImportLibrary').disabled = $('bbImport').disabled = value;
    add.disabled = select.disabled = submit.disabled = value;
    $('texgenBack').disabled = value;
    $('texgenEditor').inert = value;
  }

  function updatePicker() {
    select.replaceChildren(new Option(t('all'), ''),
      ...cards.map(card => new Option(card.name, card.id)), new Option('+ ' + t('new'), createOption));
    select.value = current?.id || '';
  }

  function localize() {

    $('bbImportLibrary').hidden = !bb;
    $('texgenLibraryHeading').textContent = t('projects');
    add.querySelector('span').textContent = t('new');
    select.setAttribute('aria-label', t('projects'));
    $('texgenBack').querySelector('span').textContent =
      current ? t('projects') : window.BurnStudioSceneI18n[document.documentElement.lang === 'ru' ? 'ru' : 'en'].back;
    $('texgenProjectNameLabel').textContent = t('name');
    $('texgenProjectWidthLabel').textContent = t('width');
    $('texgenProjectHeightLabel').textContent = t('height');
    $('texgenProjectCancel').textContent = t('cancel');
    retry.textContent = t('retry');
    $('texgenMenuRename').textContent = t('renameAction');
    $('texgenMenuDelete').textContent = deleteConfirm.textContent = t('deleteAction');
    $('texgenDeleteTitle').textContent = t('deleteTitle');
    $('texgenDeleteCancel').textContent = t('cancel');
    if (searchInput) {
      searchInput.placeholder = t('search');
      searchInput.setAttribute('aria-label', t('search'));
    }
    if (searchClear) searchClear.setAttribute('aria-label', t('clearSearch'));
    if (sortSelect) {
      sortSelect.setAttribute('aria-label', t('sortLabel'));
      sortSelect.options[0].textContent = t('sortRecent');
      sortSelect.options[1].textContent = t('sortName');
    }
    if ($('schemPresetLabel')) $('schemPresetLabel').textContent = t('presetLabel');
    if (presetSelect) {
      const names = t('presets');
      presetSelect.replaceChildren(
        new Option(t('presetEmpty'), ''),
        ...names.map((label, idx) => new Option(label, String(idx)))
      );
    }
    updatePicker();
  }

  function editName(card, draft) {
    editing = card;
    imported = draft;
    $('bbImportInfo').hidden = !draft;
    $('bbImportInfo').textContent = draft?.info || '';
    $('texgenProjectDialogTitle').textContent = t(card ? 'rename' : 'new');
    submit.textContent = t(card ? 'save' : 'create');
    nameInput.value = card?.name || draft?.name || '';
    nameInput.setCustomValidity('');
    $('texgenProjectSize').hidden = bb || schem || !!card;
    if (presetField) presetField.hidden = !schem || !!card;
    if (presetSelect) presetSelect.value = '';
    widthInput.value = heightInput.value = 16;
    dialog.showModal();
    nameInput.focus();
    if (card) nameInput.select();
  }

  dialog.addEventListener('close', () => { imported = null; });
  async function importModel(files) {
    if (!bb || busy || dialog.open || !files.length) return;
    setBusy(true);
    let draft;
    try {
      draft = await window.BBenchImport(files);
    } catch (error) {
      $('bbImportReason').textContent = error.message || String(error);
      $('bbImportError').showModal();
    } finally { setBusy(false); }
    if (draft) editName(null, draft);
  }
  const input = $('bbImportFile');
  $('bbImportLibrary').onclick = $('bbImport').onclick = () => input.click();
  input.onchange = () => {
    importModel([...input.files]);
    input.value = '';
  };
  root.addEventListener('dragover', e => { if (bb && e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  root.addEventListener('drop', e => {
    if (!bb) return;
    e.preventDefault();
    importModel([...e.dataTransfer.files]);
  });

  function makeCard(card) {
    const item = $('sceneCardTemplate').content.firstElementChild.cloneNode(true);
    const open = item.querySelector('.scene-card__open');
    const rename = item.querySelector('.scene-card__rename');
    const more = item.querySelector('.scene-card__menu');
    const label = item.querySelector('.scene-card__name');
    const preview = document.createElement('canvas');
    const { width, height, pixels } = bb || schem ? card.data.preview || {width:1,height:1} : card.data;
    preview.width = width;
    preview.height = height;
    preview.setAttribute('aria-hidden', 'true');
    if (pixels?.length === width * height * 4) {
      preview.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
    }
    item.querySelector('.scene-card__preview').replaceChildren(preview);
    label.textContent = label.title = card.name;
    const size = document.createElement('span');
    size.className = 'scene-card__size';
    size.textContent = bb ? (card.data.bbSpec ? card.data.bbSpec.boxes.length + ' · ' + card.data.width + " × " + card.data.height + " px" : '—') : schem ? (card.data.city ? [card.data.city.size,card.data.city.size].join(' × ') : window.SchemBuildPlan.bounds(card.data.blocks)?.size.join(' × ') || '—') : `${width} × ${height} px`;
    open.append(size);
    const openCardMenu = (x, y) => {
      if (busy) return;
      menuCard = card;
      if (!menu.matches(':popover-open')) menu.showPopover();
      menu.style.left = Math.max(0, Math.min(x, document.documentElement.clientWidth - menu.offsetWidth)) + 'px';
      menu.style.top = Math.max(0, Math.min(y, document.documentElement.clientHeight - menu.offsetHeight)) + 'px';
      $('texgenMenuRename').focus({ preventScroll: true });
    };
    open.addEventListener('click', () => switchTo(card.id));
    rename.title = t('rename');
    rename.setAttribute('aria-label', `${t('rename')} «${card.name}»`);
    rename.addEventListener('click', () => { if (!busy) editName(card); });
    more?.setAttribute('aria-label', `${t('cardActions')} «${card.name}»`);
    if (more) more.title = t('cardActions');
    more?.addEventListener('click', event => {
      event.stopPropagation();
      const bounds = more.getBoundingClientRect();
      openCardMenu(bounds.right - (menu.offsetWidth || 204), bounds.bottom + 4);
    });
    item.addEventListener('contextmenu', event => {
      event.preventDefault();
      const bounds = open.getBoundingClientRect();
      const keyboard = !event.clientX && !event.clientY;
      openCardMenu(keyboard ? bounds.left : event.clientX, keyboard ? bounds.top : event.clientY);
    });
    return item;
  }

  function renderProjectGrid() {
    const q = (searchInput?.value || '').trim().toLowerCase();
    if (searchClear) searchClear.hidden = !q;
    let visible = q ? loadedProjects.filter(record => record.name.toLowerCase().includes(q)) : loadedProjects.slice();
    if (sortSelect?.value === 'name') {
      visible.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      visible.sort((a, b) => b.savedAt - a.savedAt);
    }
    grid.replaceChildren(...visible.map(makeCard));
    window.BurnStudioRecent.markProject(bb ? 'slot-04' : schem ? 'slot-03' : 'slot-02', loadedProjects, visible, grid);
    announce(loadedProjects.length ? (visible.length ? '' : 'noMatches') : 'empty');
  }

  async function loadLibrary() {
    grid.replaceChildren();
    announce('loading');
    retry.hidden = true;
    add.disabled = true;
    try {
      const db = await database();
      await migrate(db);
      loadedProjects = (await read(db)).filter(record => !record.deleted).sort((a, b) => b.savedAt - a.savedAt);
      cards = loadedProjects.map(({ id, name }) => ({ id, name }));
      renderProjectGrid();
      updatePicker();
    } catch (error) {
      console.error('TexGen projects:', error);
      announce('error', true);
      retry.hidden = false;
    }
  }

  function enter(db, record) {
    current = record;
    if (!cards.some(card => card.id === record.id)) cards.unshift({ id: record.id, name: record.name });
    localize();
    showScreen(bb ? 'bb' : schem ? 'schembuild' : 'texgen', record.name);
    editor.show(bb ? { ...record.data, name: record.name } : record.data, data => write(db, store => store.put({
      id: record.id, name: record.name, data, savedAt: Date.now()
    })));
    window.BurnStudioTexGenAI.openProject(record.id, bb ? 'bb' : schem ? 'build' : undefined);
    window.BurnStudioRecent.remember(bb ? 'slot-04' : schem ? 'slot-03' : 'slot-02', record.id);
  }

  async function switchTo(id) {
    if (busy || id === current?.id) return;
    menu.hidePopover();
    setBusy(true);
    try {
      if (current && !(await editor.flush())) return;
      if (!id) {
        current = null;
        editor.unload();
        localize();
        showScreen(bb ? 'bb-library' : schem ? 'schembuild-library' : 'texgen-library');
        $('texgenLibraryHeading').focus();
        await loadLibrary();
        return;
      }
      const db = await database();
      const record = await read(db, id);
      if (!record || record.deleted) throw new Error('Project missing');
      enter(db, record);
    } catch (error) {
      console.error('TexGen switch:', error);
      if (!current) announce('error', true);
      else editor.reportProjectError('projectOpenFailed');
    } finally {
      setBusy(false);
      updatePicker();
      if (current) $(schem ? 'schemCanvas' : 'texgenCanvas').focus({ preventScroll: true });
    }
  }

  function dimension(input) {
    return Math.max(16, Math.min(editor.maxSize, Math.round(input.valueAsNumber || 16)));
  }
  for (const input of [widthInput, heightInput]) {
    input.addEventListener('input', () => { if (input.valueAsNumber > editor.maxSize) input.value = editor.maxSize; });
    input.addEventListener('change', () => { input.value = dimension(input); });
  }
  nameInput.addEventListener('input', () => nameInput.setCustomValidity(''));
  searchInput?.addEventListener('input', renderProjectGrid);
  searchClear?.addEventListener('click', () => {
    if (!searchInput) return;
    searchInput.value = '';
    renderProjectGrid();
    searchInput.focus();
  });
  sortSelect?.addEventListener('change', renderProjectGrid);
  add.addEventListener('click', () => editName());
  retry.addEventListener('click', () => switchTo(''));
  select.addEventListener('change', () => {
    if (select.value !== createOption) return switchTo(select.value);
    updatePicker();
    if (!busy) editName();
  });
  $('texgenProjectCancel').addEventListener('click', () => dialog.close());
  $('texgenMenuRename').addEventListener('click', () => {
    menu.hidePopover();
    if (!busy && menuCard) editName(menuCard);
  });
  $('texgenMenuDelete').addEventListener('click', () => {
    menu.hidePopover();
    if (busy || !menuCard) return;
    deleting = menuCard;
    $('texgenDeleteName').textContent = deleting.name;
    deleteDialog.showModal();
  });
  $('texgenDeleteCancel').addEventListener('click', () => deleteDialog.close());
  $('texgenDeleteForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!deleting || busy) return;
    const { id } = deleting;
    setBusy(true);
    deleteConfirm.disabled = true;
    try {
      const db = await database();
      await write(db, store => {
        if (id === legacyId) store.put({ id, deleted: true });
        else store.delete(id);
      });
      window.BurnStudioTexGenAI.removeProject(id);
      deleteDialog.close();
      await loadLibrary();
    } catch (error) {
      console.error('TexGen delete:', error);
      deleteDialog.close();
      announce('deleteFailed', true);
    } finally {
      deleteConfirm.disabled = false;
      setBusy(false);
      add.focus();
    }
  });
  $('texgenProjectForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.setCustomValidity(t('required'));
      nameInput.reportValidity();
      return;
    }
    setBusy(true);
    try {
      const db = await database();
      if (!editing && current && !(await editor.flush())) return;
      let data;
      if (editing) {
        data = (await read(db, editing.id)).data;
      } else if (bb) {
        data = imported ? { ...imported.data, name } : { name, width: 128, height: 128 };
      } else if (schem) {
        const idx = presetSelect?.value !== '' ? Number(presetSelect.value) : -1;
        const steps = idx >= 0 ? window.SchemBuildPlan.examples[idx] : null;
        if (steps && window.SchemBuild.buildPreset) {
          data = window.SchemBuild.buildPreset(steps);
        } else {
          data = { blocks: [], steps: steps || [], presetIndex: idx >= 0 ? idx : undefined };
        }
      } else {
        data = { width: dimension(widthInput), height: dimension(heightInput), name };
      }
      if (editing && data.name === editing.name) data.name = name;
      const record = { id: editing?.id || (bb ? 'bb:' : schem ? 'schembuild:' : '') + crypto.randomUUID(), name, data, savedAt: Date.now() };
      await write(db, store => store.put(record));
      dialog.close();
      if (editing) await loadLibrary();
      else enter(db, record);
    } catch (error) {
      console.error('TexGen create:', error);
      nameInput.setCustomValidity(t('failed'));
      nameInput.reportValidity();
    } finally {
      setBusy(false);
      if (current) $(schem ? 'schemCanvas' : 'texgenCanvas').focus({ preventScroll: true });
    }
  });

  window.BurnStudioTexGenProjects = {
    database,
    localize,
    importModel,
    async createConnected(name, width, height) {
      if (busy) throw Error('busy');
      setBusy(true);
      try {
        const db = await database();
        const data = schem ? {blocks:[], steps:[]} : {name, width, height};
        const record = {id:(bb ? 'bb:' : schem ? 'schembuild:' : '') + crypto.randomUUID(), name, data, savedAt:Date.now()};
        await write(db, store => store.add(record));
        enter(db, record);
        return record.id;
      } finally { setBusy(false); }
    },
    showLibrary: () => switchTo(''),
    show(screen, useBuilds = false) {
      bb = useBuilds === 'bb';
      schem = useBuilds === true;
      editor = schem ? window.SchemBuild : window.BurnStudioTexGen;
      legacyId = schem ? 'schembuild:main' : 'previous-texture';
      cards = [];
      loadedProjects = [];
      if (searchInput) searchInput.value = '';
      if (searchClear) searchClear.hidden = true;
      showScreen = screen;
      localize();
      return switchTo('');
    },
    async leave() {
      if (busy) return false;
      menu.hidePopover();
      setBusy(true);
      try {
        if (current && !(await editor.flush())) return false;
        current = null;
        editor.unload();
        return true;
      } finally {
        setBusy(false);
      }
    }
  };
})();
