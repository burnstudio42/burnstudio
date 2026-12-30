(() => {
  'use strict';
  const names = {
    'slot-02': 'burncraft-texgen',
    'slot-03': 'burnstudio-schembuild',
    'slot-04': 'burnstudio-bbenchgen'
  };
  const key = (slot) => 'burnstudio_recent_' + slot;
  let revision = 0;
  function recent(slot) {
    try {
      const ids = JSON.parse(localStorage.getItem(key(slot)));
      if (Array.isArray(ids)) return ids.filter((id) => typeof id === 'string').slice(0, 20);
    } catch {}
    return [];
  }
  function remember(slot, id) {
    try {
      localStorage.setItem(
        key(slot),
        JSON.stringify([id, ...recent(slot).filter((v) => v !== id)].slice(0, 20))
      );
    } catch {}
  }
  async function last(slot) {
    const scene = slot === 'slot-01';
    if (!scene && !names[slot]) return;
    const db = await (scene
      ? window.BurnStudioSceneLibrary.database()
      : window.BurnStudioTexGenProjects.database(names[slot]));
    const store = db.transaction(scene ? 'cards' : 'projects').objectStore(scene ? 'cards' : 'projects');
    const ids = recent(slot);
    // Read one project in the common case. Older installations only have savedAt.
    return new Promise((resolve, reject) => {
      store.transaction.onabort = () => reject(store.transaction.error);
      function next() {
        if (ids.length) {
          const request = store.get(ids.shift());
          request.onsuccess = () => {
            if (request.result && !request.result.deleted) resolve(request.result);
            else next();
          };
          return;
        }
        let latest;
        const cursor = store.openCursor();
        cursor.onsuccess = () => {
          const row = cursor.result;
          if (!row) return resolve(latest);
          if (!row.value.deleted && (!latest || row.value.savedAt > latest.savedAt)) latest = row.value;
          row.continue();
        };
      }
      next();
    });
  }
  function preview(slot, record) {
    if (!record) return;
    if (slot === 'slot-01') {
      if (!/^data:image\/(webp|png|jpeg);base64,/i.test(record.preview)) return;
      const image = new Image();
      image.alt = record.name;
      image.src = record.preview;
      return image;
    }
    const data = slot === 'slot-02' ? record.data : record.data?.preview;
    if (!data?.pixels || data.width * data.height * 4 !== data.pixels.length) return;
    // Trim transparent borders in the launcher only. Never change the project atlas.
    let x0 = data.width,
      y0 = data.height,
      x1 = -1,
      y1 = -1;
    for (let i = 3; i < data.pixels.length; i += 4)
      if (data.pixels[i]) {
        const x = (i >> 2) % data.width,
          y = Math.floor((i >> 2) / data.width);
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    if (x1 < 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = x1 - x0 + 1;
    canvas.height = y1 - y0 + 1;
    canvas.getContext('2d').putImageData(new ImageData(data.pixels, data.width, data.height), -x0, -y0);
    return canvas;
  }
  const slotKey = 'burnstudio_last_section';
  function launch(slot) {
    try {
      localStorage.setItem(slotKey, slot);
    } catch {}
  }
  function mark(parent) {
    const tag = document.createElement('span');
    tag.className = 'recent-label';
    tag.textContent = document.documentElement.lang === 'ru' ? 'Последний' : 'Last opened';
    parent.append(tag);
  }
  function markProject(slot, records, visible, grid) {
    const ids = new Set(records.map((card) => card.id));
    const lastId = recent(slot).find((id) => ids.has(id));
    const index = visible.findIndex((card) => card.id === lastId);
    if (index >= 0) mark(grid.children[index].querySelector('.scene-card__preview'));
  }
  function markSection() {
    let lastId;
    try {
      lastId = localStorage.getItem(slotKey);
    } catch {}
    for (const card of document.querySelectorAll('#modulesGrid .slot-card, #modulesTableBody tr')) {
      card.querySelector('.recent-label')?.remove();
      if (card.dataset.slotId !== lastId) continue;
      const title = card.querySelector('.slot-card__top, .table-title');
      mark(title);
      if (title.classList.contains('slot-card__top'))
        title.insertBefore(title.lastChild, title.querySelector('.slot-card__meta-tag'));
    }
  }
  function refresh() {
    markSection();
    const version = ++revision;
    for (const card of document.querySelectorAll('#modulesGrid .slot-card')) {
      const slot = card.dataset.slotId;
      last(slot)
        .then((record) => {
          if (version !== revision || !card.isConnected) return;
          card.querySelector('.slot-card__preview')?.remove();
          const media = preview(slot, record);
          if (!media) return;
          const frame = document.createElement('div');
          frame.className = 'slot-card__preview';
          frame.title = record.name;
          const label = document.createElement('span');
          label.textContent = record.name;
          frame.append(media, label);
          card.querySelector('.slot-card__content').append(frame);
        })
        .catch((error) => console.warn('Project preview', slot, error));
    }
  }
  window.BurnStudioRecent = { remember, refresh, launch, markSection, markProject };
})();
