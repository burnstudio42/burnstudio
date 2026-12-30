/* Saved scene catalog and its IndexedDB storage. */
(function () {
  'use strict';

  const legacyKey = 'burncraft_scene_last_v1';
  const legacyId = 'legacy-scene';
  let connection;

  function database() {
    connection ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('burncraft-scenes', 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('scenes')) db.createObjectStore('scenes');
        if (!db.objectStoreNames.contains('cards')) db.createObjectStore('cards', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('modelAssets')) db.createObjectStore('modelAssets');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => { connection = undefined; };
        db.onversionchange = () => {
          db.close();
          connection = undefined;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    }).catch(error => {
      connection = undefined;
      throw error;
    });
    return connection;
  }

  function read(db, store, key) {
    return new Promise((resolve, reject) => {
      const records = db.transaction(store).objectStore(store);
      const request = key === undefined ? records.getAll() : records.get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function write(db, stores, update) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(stores, 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error || new Error('Scene write aborted'));
      try {
        update(transaction);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  }

  async function migrate(db, name) {
    if (await read(db, 'cards', legacyId)) return;
    const raw = localStorage.getItem(legacyKey);
    if (!raw) return;
    let scene;
    try { scene = JSON.parse(raw); } catch { return; }
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return;
    await write(db, ['cards', 'scenes'], transaction => {
      const cards = transaction.objectStore('cards');
      const request = cards.get(legacyId);
      request.onsuccess = () => {
        if (request.result) return;
        cards.add({ id: legacyId, name, savedAt: scene.savedAt || Date.now() });
        transaction.objectStore('scenes').add(scene, legacyId);
      };
    });
  }

  function t(key) {
    return window.BurnStudioSceneI18n[document.documentElement.lang === 'ru' ? 'ru' : 'en'][key];
  }

  function create(openScene, beforeOpen, returnToLibrary) {
    const element = id => document.getElementById(id);
    const root = element('sceneLibrary');
    const picker = element('sceneProjectSelect');
    const newSceneOption = ':new-scene';
    const grid = element('sceneLibraryGrid');
    const status = element('sceneLibraryStatus');
    const retry = element('sceneLibraryRetry');
    const add = element('sceneNew');
    const searchInput = element('sceneLibrarySearch');
    const searchClear = element('sceneLibrarySearchClear');
    const sortSelect = element('sceneLibrarySort');
    const template = element('sceneCardTemplate');
    const dialog = element('sceneNameDialog');
    const form = element('sceneNameForm');
    const input = element('sceneNameInput');
    const cancel = element('sceneNameCancel');
    const submit = element('sceneNameSubmit');
    const nameError = element('sceneNameError');
    const menu = element('sceneCardMenu');
    const deleteDialog = element('sceneDeleteDialog');
    const deleteCancel = element('sceneDeleteCancel');
    const deleteConfirm = element('sceneDeleteConfirm');
    let menuCard;
    let db;
    let editing;
    let busy = false;
    let loadRevision = 0;
    let migrated = false;
    let cards = [];
    let selectedId = '';

    function updatePicker(id = selectedId) {
      selectedId = id;
      picker.setAttribute('aria-label', t('sceneLibrary'));
      picker.replaceChildren(new Option(t('allScenes'), ''),
        ...cards.map(card => new Option(card.name, card.id)),
        new Option('+ ' + t('newScene'), newSceneOption));
      picker.value = selectedId;
    }

    function showStatus(key, error = false) {
      status.textContent = key ? t(key) : '';
      status.hidden = !key;
      status.classList.toggle('is-error', error);
    }

    function editName(card) {
      editing = card;
      element('sceneNameTitle').textContent = t(card ? 'renameScene' : 'newScene');
      submit.textContent = t(card ? 'saveSceneName' : 'createScene');
      input.value = card?.name || '';
      input.setCustomValidity('');
      nameError.hidden = true;
      dialog.showModal();
      input.select();
    }

    function enter(card, scene) {
      let committedModels = scene?.modelAssetsKey;
      let pendingModelChanges = 0;
      const save = async ({ importedModels, ...data }, preview) => {
        const key = importedModels.map(model => model.id).sort().join('\n');
        const updateModels = key !== committedModels || pendingModelChanges > 0;
        if (updateModels) pendingModelChanges++;
        const stores = updateModels ? ['cards', 'scenes', 'modelAssets'] : ['cards', 'scenes'];
        try {
          await write(db, stores, transaction => {
            if (updateModels) {
              const store = transaction.objectStore('modelAssets');
              if (key) store.put(importedModels, card.id);
              else store.delete(card.id);
            }
            transaction.objectStore('scenes').put({ ...data, modelAssetsKey: key }, card.id);
            const cards = transaction.objectStore('cards');
            const request = cards.get(card.id);
            request.onsuccess = () => {
              const current = request.result;
              if (!current) {
                transaction.abort();
                return;
              }
              cards.put({ ...current, savedAt: data.savedAt, preview: preview || current.preview });
            };
          });
          committedModels = key;
        } finally {
          if (updateModels) pendingModelChanges--;
        }
      };
      if (!cards.some(item => item.id === card.id)) cards.unshift(card);
      updatePicker(card.id);
      openScene(card, scene, save);
      window.BurnStudioRecent.remember('slot-01', card.id);
    }

    function renderCard(card) {
      const item = template.content.firstElementChild.cloneNode(true);
      const open = item.querySelector('.scene-card__open');
      const rename = item.querySelector('.scene-card__rename');
      const more = item.querySelector('.scene-card__menu');
      const name = item.querySelector('.scene-card__name');
      name.textContent = name.title = card.name;
      open.setAttribute('aria-label', t('openScene').replace('{name}', () => card.name));
      rename.setAttribute('aria-label', t('renameSceneNamed').replace('{name}', () => card.name));
      rename.title = t('renameScene');
      if (more) {
        const moreLabel = t('sceneCardMenu').replace('{name}', () => card.name);
        more.setAttribute('aria-label', moreLabel);
        more.title = t('sceneCardActions');
      }
      if (card.preview) {
        const image = item.querySelector('img');
        image.src = card.preview;
        image.hidden = false;
      }

      const openCardMenu = (x, y) => {
        if (busy) return;
        menuCard = card;
        if (!menu.matches(':popover-open')) menu.showPopover();
        menu.style.left = Math.max(0, Math.min(x, document.documentElement.clientWidth - menu.offsetWidth)) + 'px';
        menu.style.top = Math.max(0, Math.min(y, document.documentElement.clientHeight - menu.offsetHeight)) + 'px';
        element('sceneMenuRename').focus({ preventScroll: true });
      };

      open.addEventListener('click', () => openSaved(card));
      rename.addEventListener('click', () => { if (!busy) editName(card); });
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

    async function openSaved(card) {
      if (busy || !card || card.id === selectedId) return;
      const revision = loadRevision;
      busy = picker.disabled = true;
      showStatus('');
      try {
        const scene = await read(db, 'scenes', card.id);
        if (scene === undefined) throw new Error('Missing scene');
        if (scene?.modelAssetsKey) {
          scene.importedModels = await read(db, 'modelAssets', card.id);
          if (!scene.importedModels) throw new Error('Missing scene model data');
        }
        if (revision !== loadRevision || !(await beforeOpen())) return;
        enter(card, scene);
      } catch (error) {
        console.error('Scene Creator open:', error);
        if (revision === loadRevision) {
          if (root.hidden) element('sceneStatus').textContent = t('sceneOpenError');
          else showStatus('sceneOpenError', true);
        }
      } finally {
        busy = picker.disabled = false;
        updatePicker();
      }
    }

    picker.addEventListener('change', () => {
      const id = picker.value;
      picker.value = selectedId;
      if (busy) return;
      if (id === newSceneOption && !root.hidden) editName(null);
      else if (!id || id === newSceneOption) returnToLibrary(id === newSceneOption);
      else openSaved(cards.find(card => card.id === id));
    });

    function renderLibraryGrid() {
      const q = (searchInput?.value || '').trim().toLowerCase();
      if (searchClear) searchClear.hidden = !q;
      let visible = q ? cards.filter(card => card.name.toLowerCase().includes(q)) : cards.slice();
      if (sortSelect?.value === 'name') {
        visible.sort((a, b) => a.name.localeCompare(b.name));
      } else {
        visible.sort((a, b) => b.savedAt - a.savedAt || a.name.localeCompare(b.name));
      }
      grid.replaceChildren(...visible.map(renderCard));
      window.BurnStudioRecent.markProject('slot-01', cards, visible, grid);
      showStatus(cards.length ? (visible.length ? '' : 'noMatchingScenes') : 'noScenes');
    }

    async function show(focusId, action = 'open') {
      const revision = ++loadRevision;
      picker.disabled = true;
      updatePicker('');
      for (const selector of [root, dialog]) {
        for (const node of selector.querySelectorAll('[data-scene-text]')) {
          node.textContent = t(node.dataset.sceneText);
        }
        for (const node of selector.querySelectorAll('[data-scene-placeholder]')) {
          node.setAttribute('placeholder', t(node.dataset.scenePlaceholder));
        }
        for (const node of selector.querySelectorAll('[data-scene-label]')) {
          node.setAttribute('aria-label', t(node.dataset.sceneLabel));
        }
      }
      if (searchInput) searchInput.value = '';
      if (searchClear) searchClear.hidden = true;
      grid.replaceChildren();
      retry.hidden = true;
      add.disabled = true;
      showStatus('loadingScenes');
      try {
        db = await database();
        if (!migrated) {
          await migrate(db, t('legacyScene'));
          migrated = true;
        }
        const loadedCards = (await read(db, 'cards')).filter(card => !card.deleted);
        if (loadRevision !== revision || root.hidden) return;
        cards = loadedCards.sort((a, b) => b.savedAt - a.savedAt || a.name.localeCompare(b.name));
        add.disabled = picker.disabled = false;
        updatePicker();
        renderLibraryGrid();
        const index = cards.findIndex(card => card.id === focusId);
        if (index >= 0 && !root.hidden) {
          grid.children[index]?.querySelector(`.scene-card__${action}`)?.focus();
        }
        if (action === 'new') editName(null);
      } catch (error) {
        console.error('Scene Creator library:', error);
        if (loadRevision !== revision || root.hidden) return;
        showStatus('sceneLibraryError', true);
        retry.hidden = false;
        if (!root.hidden) retry.focus();
      }
    }

    searchInput?.addEventListener('input', renderLibraryGrid);
    searchClear?.addEventListener('click', () => {
      if (!searchInput) return;
      searchInput.value = '';
      renderLibraryGrid();
      searchInput.focus();
    });
    sortSelect?.addEventListener('change', renderLibraryGrid);
    add.addEventListener('click', () => { if (!busy) editName(null); });
    retry.addEventListener('click', () => show());
    input.addEventListener('input', () => input.setCustomValidity(''));
    cancel.addEventListener('click', () => dialog.close());
    element('sceneMenuRename').addEventListener('click', () => {
      menu.hidePopover();
      if (!busy && menuCard) editName(menuCard);
    });
    element('sceneMenuDelete').addEventListener('click', () => {
      menu.hidePopover();
      if (busy || !menuCard) return;
      element('sceneDeleteName').textContent = menuCard.name;
      deleteDialog.showModal();
    });
    deleteCancel.addEventListener('click', () => deleteDialog.close());
    deleteDialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    element('sceneDeleteForm').addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !menuCard) return;
      const { id } = menuCard;
      busy = deleteConfirm.disabled = deleteCancel.disabled = true;
      try {
        await write(db, ['cards', 'scenes', 'modelAssets'], transaction => {
          const cards = transaction.objectStore('cards');
          if (id === legacyId) cards.put({ id, deleted: true });
          else cards.delete(id);
          transaction.objectStore('scenes').delete(id);
          transaction.objectStore('modelAssets').delete(id);
        });
        window.BurnStudioTexGenAI.removeProject('scene:' + id);
        deleteDialog.close();
        await show();
        if (!root.hidden && !add.disabled) add.focus();
      } catch (error) {
        console.error('Scene Creator delete:', error);
        deleteDialog.close();
        showStatus('sceneDeleteFailed', true);
      } finally {
        busy = deleteConfirm.disabled = deleteCancel.disabled = false;
      }
    });
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      const name = input.value.trim();
      if (!name) {
        input.setCustomValidity(t('sceneNameRequired'));
        input.reportValidity();
        return;
      }
      busy = true;
      submit.disabled = cancel.disabled = input.readOnly = true;
      nameError.hidden = true;
      const card = editing
        ? { ...editing, name }
        : { id: crypto.randomUUID(), name, savedAt: Date.now() };
      try {
        await write(db, editing ? ['cards'] : ['cards', 'scenes'], transaction => {
          const cards = transaction.objectStore('cards');
          if (editing) {
            const request = cards.get(card.id);
            request.onsuccess = () => {
              if (request.result) cards.put({ ...request.result, name });
              else transaction.abort();
            };
          } else {
            cards.add(card);
            transaction.objectStore('scenes').add(null, card.id);
          }
        });
        dialog.close();
        if (editing) await show(card.id, 'rename');
        else enter(card, null);
      } catch (error) {
        console.error('Scene Creator name:', error);
        nameError.textContent = t('sceneSaveError');
        nameError.hidden = false;
        input.focus();
      } finally {
        busy = false;
        submit.disabled = cancel.disabled = input.readOnly = false;
      }
    });
    async function createConnected(name) {
      if (busy) throw Error('busy');
      const card = {id:crypto.randomUUID(), name, savedAt:Date.now()};
      await write(db, ['cards','scenes'], tx => {
        tx.objectStore('cards').add(card);
        tx.objectStore('scenes').add(null, card.id);
      });
      enter(card, null);
      return 'scene:' + card.id;
    }
    return { show, updatePicker, createConnected };
  }

  window.BurnStudioSceneLibrary = { create, database };
})();
