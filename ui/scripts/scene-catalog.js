/* Shared Scene Creator and TexGen catalogs. */
(function () {
  'use strict';
  const catalogPageSize = 20;
  const catalogCardLimit = 100;
  let items;
  const normalize = value => value.toLowerCase().replaceAll('ё', 'е');
  const locale = () => document.documentElement.lang === 'ru' ? 'ru' : 'en';
  const strings = () => window.BurnStudioSceneI18n[locale()];

  function itemName(catalog, id) {
    return (locale() === 'ru' && catalog?.namesRu?.[id]) || strings().itemNames[id] ||
      id.replaceAll('_', ' ').replace(/^./, char => char.toUpperCase());
  }

  function findItems(catalog, search) {
    const query = normalize(search.trim().replaceAll('_', ' '));
    return catalog.groups.filter(group => normalize(itemName(catalog, group.id)).includes(query)
      || group.variants.some(id => id.replaceAll('_', ' ').includes(query)));
  }

  function itemOptions(catalog, group) {
    const { itemDefault, itemFrame, itemVariants } = strings();
    return group.variants.map(id => {
      const suffix = id.slice(group.id.length + 1);
      const label = id === group.id ? itemDefault
        : /^\d\d$/.test(suffix) ? itemFrame.replace('{n}', suffix)
          : itemVariants[suffix] || itemName(catalog, suffix);
      return new Option(label, id);
    });
  }

  function loadItems() {
    items ??= fetch('assets/items/catalog.json').then(response => {
      if (!response.ok) throw new Error('Item catalog unavailable');
      return response.json();
    }).then(catalog => window.BurnStudioSceneImport.groupItems(catalog)).catch(error => {
      items = null;
      throw error;
    });
    return items;
  }

  function extendCatalogWindow(list, state, renderPage, leadingCards = 0) {
    const { start, end, results, scrollTop: previousTop } = state;
    const scrollTop = list.scrollTop;
    state.scrollTop = scrollTop;
    const edge = 2;
    const forward = scrollTop > previousTop && end < results.length
      && list.scrollHeight - list.clientHeight - scrollTop <= edge;
    const backward = scrollTop < previousTop && start > 0 && scrollTop <= edge;
    if (!forward && !backward) return;

    const nextEnd = forward ? Math.min(end + catalogPageSize, results.length) : end;
    const nextStart = backward ? Math.max(0, start - catalogPageSize)
      : nextEnd - start > catalogCardLimit ? start + catalogPageSize : start;
    const keepEnd = Math.min(nextEnd, nextStart + catalogCardLimit);
    const anchor = forward
      ? list.children[leadingCards + Math.max(0, nextStart - start)]
      : list.firstElementChild;
    if (!anchor) return;
    const before = anchor.getBoundingClientRect().top;

    if (forward) {
      const removeCount = (nextStart > start ? leadingCards : 0) + Math.max(0, nextStart - start);
      for (let i = 0; i < removeCount; i++) list.firstElementChild?.remove();
      list.append(...renderPage(end, nextEnd));
    } else {
      for (let i = end; i > keepEnd; i--) list.lastElementChild?.remove();
      list.prepend(...renderPage(nextStart, start));
    }
    list.scrollTop += anchor.getBoundingClientRect().top - before;
    Object.assign(state, { start: nextStart, end: keepEnd, scrollTop: list.scrollTop });
  }

  const itemIcons = new Map();
  function hydrateItemIcons(itemList, itemCatalog) {
    const viewport = itemList.getBoundingClientRect();
    for (const canvasEl of itemList.querySelectorAll('[data-item-icon]')) {
      const bounds = canvasEl.getBoundingClientRect();
      if (bounds.bottom <= viewport.top || bounds.top >= viewport.bottom) continue;
      const key = canvasEl.dataset.itemIcon;
      delete canvasEl.dataset.itemIcon;
      let cached = itemIcons.get(key);
      if (!cached) {
        const icon = new Image();
        icon.src = `data:image/png;base64,${itemCatalog.textures[key]}`;
        cached = icon.decode().then(() => icon, () => null);
      }
      itemIcons.delete(key);
      itemIcons.set(key, cached);
      if (itemIcons.size > catalogCardLimit) itemIcons.delete(itemIcons.keys().next().value);
      cached.then(icon => {
        if (!icon || !canvasEl.isConnected) return;
        const ctx = canvasEl.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        const scale = 32 / Math.max(icon.width, icon.height);
        const width = icon.width * scale, height = icon.height * scale;
        ctx.drawImage(icon, (32 - width) / 2, (32 - height) / 2, width, height);
      });
    }
  }

  function makeItemCard(itemCatalog, group, label, disabled = false) {
    const id = group.variants[0];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'scene-tool scene-block-tile ui-press ui-press--on-dark ui-focus';
    button.dataset.sceneItem = id;
    button.disabled = disabled;
    const item = itemCatalog.entries[id];
    const icon = document.createElement('canvas');
    icon.width = icon.height = 32;
    icon.setAttribute('aria-hidden', 'true');
    icon.dataset.itemIcon = item.layers[0] || Object.values(item.elements[0].faces)[0].texture;
    button.append(icon, document.createTextNode(label));
    return button;
  }

  function makeBlockCard(block, lang, selected, drawIcon) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'scene-tool scene-block-tile ui-press ui-press--on-dark ui-focus';
    button.dataset.blockId = block.id;
    button.title = block[lang];
    button.setAttribute('aria-pressed', String(selected));
    const icon = document.createElement('canvas');
    icon.width = icon.height = 32;
    icon.setAttribute('aria-hidden', 'true');
    drawIcon(icon, block);
    const label = document.createElement('span');
    label.textContent = block[lang];
    button.append(icon, label);
    return button;
  }

  window.BurnStudioCatalog = {
    makeBlockCard,
    catalogPageSize, catalogCardLimit, extendCatalogWindow, loadItems, hydrateItemIcons, makeItemCard,
    itemName, findItems, itemOptions
  };
})();
