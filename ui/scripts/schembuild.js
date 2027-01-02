(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const sb = (id) => $('schem' + id);
  const plan = window.SchemBuildPlan,
    region = window.SchemBuildRegion,
    tools = window.BurnStudioSceneBlocks,
    catalog = window.BurnStudioCatalog;
  const storageKey = 'burnstudio_schembuild_v1';
  const root = $('texgenEditor'),
    list = sb('List'),
    notice = sb('Notice');
  const strings = {
    en: {
      camera: 'Camera',
      toolsGroup: 'Build tools',
      selectShort: 'Area',
      chooseExample: 'Choose example build',
      activeBlock: 'Active block',
      halfLabel: 'Half',
      bottom: 'Bottom',
      clearSearch: 'Clear search',
      quickAll: 'All',
      quickUsed: 'Used',
      quickFav: 'Saved',
      quickRecent: 'Recent',
      sidebar: 'Block catalog width',
      aiScopeTag: 'AI',
      controlsHelp: 'Mouse & keyboard controls',
      presets: ['Tudor mill cottage', 'Sakura pagoda', 'Modern villa', 'Gothic gatehouse'],
      helpItems: [
        ['Drag / Shift+Drag', 'Orbit / Pan camera'],
        ['Wheel', 'Zoom (or flight speed)'],
        ['Right-click (Orbit)', 'Select connected build'],
        ['Left / Right (Place)', 'Place / Remove block'],
        ['Middle-click', 'Pick block & rotation'],
        ['1–9', 'Hotbar slots'],
        ['C / Q / F', 'Flight / Orbit / Fit'],
        ['Numpad 1 / 3 / 7', 'Front / Right / Top']
      ],
      hotbar: 'Block hotbar',
      lod: 'City LOD', lodHint: 'Simplify distant models. Textures stay visible. Turn off for full detail everywhere.',
      distance: 'Full detail distance', distanceHint: 'Blocks from the camera. Higher values use more GPU memory.',
      hotbarHint: 'Drag blocks from the catalog. Press 1–9 to select a slot. Use the numpad for camera views.',
      free: 'Free',
      front: 'Front',
      right: 'Right',
      above: 'Top',
      export: 'Export',
      blocks: 'Blocks',
      example: 'Example',
      clear: 'Clear',
      fit: 'Fit build',
      selectArea: 'Select area',
      bounds: 'Selection bounds',
      deselect: 'Clear selection (Esc)',
      rangeHelp:
        'Enter two opposite corners in X, Y, Z. The box includes both corners and empty cells. Extend it for raised details.',
      selectHint: 'Drag across a wall or click two opposite corners',
      second: 'Pick the opposite corner',
      selected: 'AI · Area',
      connected: 'AI · Build',
      fromBuild: 'Use current build as base',
      base: 'Current build',
      emptyBase: 'Place a block first.',
      scopePrompt: 'Describe changes inside the selection…',
      orbit: 'Orbit',
      place: 'Place',
      erase: 'Remove',
      rotation: 'Rotation',
      top: 'Top half',
      search: 'Search blocks',
      list: 'Show names',
      category: 'Block category',
      favorite: 'Favorite block',
      favorites: 'Favorites',
      recent: 'Recently selected',
      used: 'In this build',
      noFavorites: 'Use the star beside a selected block to save it here.',
      noRecent: 'Select a block to see it here.',
      noUsed: 'Place a block to see it here.',
      viewport: '3D build',
      retry: 'Retry',
      exportTitle: 'Export build',
      target: 'Minecraft Java version',
      format: 'Open with',
      structure: 'Structure block (.nbt)',
      use_litematic:
        'Build by hand using a hologram. Install Litematica for your game version and open the file from the schematics folder.',
      use_schem3: 'Paste with current WorldEdit. Use //schem load followed by the file name, then //paste.',
      use_schem: 'Choose v2 for older WorldEdit versions or tools that require Sponge v2.',
      use_nbt: 'Load with a vanilla structure block. Maximum size is 48 × 48 × 48.',
      use_schematic: 'Build from a guide in Schematica for Java 1.12.2 or edit in MCEdit.',
      tooLarge: 'Exceeds 48 blocks per side. Choose WorldEdit or Litematica.',
      cancel: 'Cancel',
      save: 'Save',
      legacy: 'New blocks and some states will be substituted. No entities or container contents.',
      modern: 'Java 1.20.1 block data for import into newer versions. No entities or container contents.',
      hint: 'Right-click to select a build · Drag to orbit · Shift + drag to pan · Middle-click to pick',
      placeHint: 'Left-click to place · Right-click to remove · Middle-click to pick · Shift to reverse',
      eraseHint: 'Left-click to remove · Shift + click to place · Middle-click to pick',
      prompt: 'Describe a build or change…',
      loading: 'Loading Minecraft blocks…',
      failed: 'Could not open Minecraft Java blocks or WebGL.',
      storage: 'Could not save your build.',
      saved: 'Schematic saved',
      error: 'Export failed',
      empty: 'No blocks found',
      count: 'blocks',
      types: 'materials',
      full: 'Block limit reached',
      blocked: 'Occupied or outside grid',
      sample: 'Local example',
      unsupported: 'Unsupported block',
      overlap: 'Blocked second half',
      build: 'Build',
      examples: [
        'A timber mill with a water wheel and a covered entrance',
        'A sandstone observatory with a copper dome',
        'A Japanese garden with a pagoda and a bridge'
      ]
    },
    ru: {
      camera: 'Ракурс',
      toolsGroup: 'Режимы постройки',
      selectShort: 'Область',
      chooseExample: 'Выбрать пример постройки',
      activeBlock: 'Выбранный блок',
      halfLabel: 'Половина',
      bottom: 'Низ',
      clearSearch: 'Очистить поиск',
      quickAll: 'Все',
      quickUsed: 'В сцене',
      quickFav: 'Избр.',
      quickRecent: 'Недавние',
      sidebar: 'Ширина каталога блоков',
      aiScopeTag: 'ИИ',
      controlsHelp: 'Управление мышью и клавишами',
      presets: ['Фахверковый коттедж', 'Пагода в саду сакуры', 'Современная вилла', 'Готические ворота'],
      helpItems: [
        ['Тянуть / Shift+тянуть', 'Вращение / Сдвиг камеры'],
        ['Колесо', 'Зум (в полёте — скорость)'],
        ['ПКМ (Орбита)', 'Выделить постройку'],
        ['ЛКМ / ПКМ (Ставить)', 'Поставить / Убрать блок'],
        ['СКМ', 'Пипетка (блок и поворот)'],
        ['1–9', 'Слоты хотбара'],
        ['C / Q / F', 'Полёт / Орбита / Вписать'],
        ['Num 1 / 3 / 7', 'Спереди / Справа / Сверху']
      ],
      hotbar: 'Хотбар блоков',
      lod: 'LOD городов', lodHint: 'Упрощает далёкие модели, сохраняя текстуры. Отключите для полной детализации на любом расстоянии.',
      distance: 'Дальность детализации', distanceHint: 'В блоках от камеры. Чем дальше, тем больше нужно видеопамяти.',
      hotbarHint: 'Перетащите блоки из каталога. Клавиши 1–9 выбирают слот, цифровая панель меняет ракурс.',
      free: 'Свободно',
      front: 'Спереди',
      right: 'Справа',
      above: 'Сверху',
      export: 'Экспорт',
      blocks: 'Блоки',
      example: 'Пример',
      clear: 'Очистить',
      fit: 'Вписать постройку',
      selectArea: 'Выделить область',
      bounds: 'Границы выделения',
      deselect: 'Снять выделение (Esc)',
      rangeHelp:
        'Укажите два противоположных угла по X, Y, Z. В область войдут обе границы и пустые клетки. Для выступающих деталей расширьте область.',
      selectHint: 'Протяните по стене или выберите два угла',
      second: 'Выберите второй угол',
      selected: 'ИИ · Область',
      connected: 'ИИ · Постройка',
      fromBuild: 'Взять текущую постройку за основу',
      base: 'Текущая постройка',
      emptyBase: 'Сначала поставьте блок.',
      scopePrompt: 'Что изменить внутри выделения?',
      orbit: 'Орбита',
      place: 'Ставить',
      erase: 'Убрать',
      rotation: 'Поворот',
      top: 'Верхняя часть',
      search: 'Найти блок',
      list: 'Показывать названия',
      category: 'Категория блоков',
      favorite: 'Избранный блок',
      favorites: 'Избранное',
      recent: 'Недавние',
      used: 'В постройке',
      noFavorites: 'Нажмите звезду рядом с выбранным блоком, чтобы добавить его сюда.',
      noRecent: 'Здесь появятся выбранные блоки.',
      noUsed: 'Здесь появятся установленные блоки.',
      viewport: 'Обзор постройки',
      retry: 'Повторить',
      exportTitle: 'Экспорт постройки',
      target: 'Версия Minecraft Java',
      format: 'Чем откроете файл',
      structure: 'Структурный блок (.nbt)',
      use_litematic:
        'Для строительства по контуру. Установите Litematica под свою версию игры и откройте файл из папки schematics.',
      use_schem3: 'Для вставки через современный WorldEdit. Введите //schem load с именем файла, затем //paste.',
      use_schem: 'Для старых версий WorldEdit и редакторов, которым нужен Sponge v2.',
      use_nbt: 'Для загрузки структурным блоком без модов. Максимальный размер 48 × 48 × 48.',
      use_schematic: 'Для строительства по контуру в Schematica на Java 1.12.2 или правки в MCEdit.',
      tooLarge: 'Размер превышает 48 блоков по одной из осей. Выберите WorldEdit или Litematica.',
      cancel: 'Отмена',
      save: 'Сохранить',
      legacy: 'Новые блоки и часть состояний будут заменены. Без сущностей и содержимого контейнеров.',
      modern: 'Данные блоков Java 1.20.1 для импорта в новые версии. Без сущностей и содержимого контейнеров.',
      hint: 'ПКМ — выделить постройку · Тяните для вращения · Shift + мышь — сдвиг · СКМ — взять блок',
      placeHint: 'ЛКМ — поставить · ПКМ — убрать · СКМ — взять блок · Shift — сменить режим',
      eraseHint: 'ЛКМ — убрать · Shift + ЛКМ — поставить · СКМ — взять блок',
      prompt: 'Опишите постройку или правку…',
      loading: 'Загружаю блоки Minecraft…',
      failed: 'Не удалось открыть блоки Minecraft Java или WebGL.',
      storage: 'Не удалось сохранить постройку.',
      saved: 'Схема сохранена',
      error: 'Ошибка экспорта',
      empty: 'Блоки не найдены',
      count: 'блоков',
      types: 'материалов',
      full: 'Достигнут лимит блоков',
      blocked: 'Место занято или вне сетки',
      sample: 'Локальный пример',
      unsupported: 'Недоступный блок',
      overlap: 'Нет места для второй части',
      build: 'Постройка',
      examples: [
        'Фахверковая мельница с водяным колесом и навесом над входом',
        'Обсерватория из песчаника с медным куполом',
        'Японский сад с пагодой и мостом'
      ]
    }
  };
  const lang = () => (document.documentElement.lang === 'ru' ? 'ru' : 'en');
  const t = (k) => strings[lang()][k];
  const starters = () => t('examples').map((text) => ({ text, tag: t('build'), kind: 'build', count: '1' }));
  const active = () => root.classList.contains('is-schem');
  const sceneText = (key) => window.BurnStudioSceneI18n[lang()][key];
  const prefs = window.BurnStudioScenePrefs;
  let keys = prefs.load().hotkeys;
  let area = null,
    pickingSecond = false;
  let flight = false,
    looking = false,
    speed = 1;
  let sidebarWidth;
  function hover(cell, block) {
    const hoverNode = sb('HoverCell');
    if (!hoverNode) return;
    if (flight || !cell) {
      hoverNode.hidden = true;
      hoverNode.textContent = '';
      return;
    }
    const item = block ? items.get(block.id) : null;
    hoverNode.textContent = [cell.join(', '), item ? item[lang()] : block?.id].filter(Boolean).join(' · ');
    hoverNode.hidden = false;
  }
  function hint() {
    const node = sb('Hint');
    const help = t(mode === 'orbit' ? 'hint' : mode + 'Hint');
    const controls = window.BurnStudioSceneNavigation.hint(sceneText, keys, speed, looking);
    node.title = flight ? controls : help;
    node.textContent = node.title;
    node.classList.toggle('is-flying', flight);
    if (flight) hover(null);
    const button = sb('FlyCam');
    button.title = flight
      ? controls
      : sceneText('flyCam') +
        ' · ' +
        ['flyToggle', 'flyForward', 'flyLeft', 'flyBackward', 'flyRight', 'flyUp', 'flyDown']
          .map((action) => prefs.formatKey(keys[action]))
          .join(' / ');
    button.setAttribute('aria-label', sceneText('flyCam') + ' (' + prefs.formatKey(keys.flyToggle) + ')');
    button.setAttribute('aria-pressed', String(flight));
    button.textContent = sceneText('flyCam');
  }
  let state = { blocks: [], steps: [] },
    version = 0,
    mode = 'orbit',
    material = 'stone_bricks',
    atlas,
    similar,
    view,
    loading = false;
  let page,
    writeProject,
    saveTimer,
    pending = Promise.resolve(true),
    dirty = false,
    occupied = new Map(),
    exampleIndex = 0;
  const past = [],
    future = [];
  function status(msg = '') {
    sb('Status').textContent = msg;
    sb('Status').title = msg;
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 250);
  }
  async function flush() {
    clearTimeout(saveTimer);
    if (!dirty || !writeProject) return pending;
    const write = writeProject;
    dirty = false;
    pending = (async () => {
      try {
        let preview = null;
        if ((state.blocks.length || state.city || state.cityV2) && view) {
          try {
            preview = view.thumbnail();
          } catch (error) {
            console.warn('SchemBuild preview', error);
          }
        }
        await write({ ...state, draftPlan, hotbar: [...slots], preview });
        return true;
      } catch {
        if (write === writeProject) {
          dirty = true;
          status(t('storage'));
        }
        return false;
      }
    })();
    return pending;
  }
  const city = window.SchemCity;
  const cityV2 = window.SchemCityV2;
  const planV2 = window.SchemCityPlanV2;
  const cityMaterials = window.SchemCityMaterials;
  let town,
    preparedTown,
    cityJob,
    cityRev = 0,
    draftPlan,
    normalScale = false;
  const tr = (ru, en) => (lang() === 'ru' ? ru : en);
  // Keep the planner available for testing without exposing unfinished controls.
  const plannerEnabled = document.documentElement.dataset.planEditor === 'enabled';
  const cityTitle = () => tr('План', 'Plan');
  function prepareWorld(w) {
    w.bounds = w.info();
    w.occupied = {
      get(k) {
        const cell = k.split(',').map(Number),
          code = w.get(...cell);
        if (!code) return undefined;
        const [x, y, z] = cell;
        if (w.isV2) {
          const props = w.propsPalette[code] || {};
          const rot = ['north', 'east', 'south', 'west'].includes(props.facing)
            ? ['north', 'east', 'south', 'west'].indexOf(props.facing) * 90
            : 0;
          const half = props.half === 'top' || props.type === 'top' ? 'top' : 'bottom';
          return { id: w.basePalette[code], cell, rot, half, props };
        }
        return { id: w.palette[code], cell, rot: 0, ...w.attributes.get(((y + 32) * w.N + z + w.r) * w.N + x + w.r) };
      },
      has(k) {
        return !!this.get(k);
      }
    };
    return w;
  }
  function compileCity(spec, notify) {
    return new Promise((resolve, reject) => {
      const rev = ++cityRev;
      const worker = new Worker(new URL('scripts/schembuild-city-worker.js', document.baseURI));
      const stop = () => {
        worker.terminate();
        if (cityJob === cancel) cityJob = null;
      };
      const cancel = () => {
        cityRev++;
        stop();
        reject(Error('cancelled'));
      };
      cityJob?.();
      cityJob = cancel;
      worker.onerror = (e) => {
        stop();
        reject(Error(e.message || 'Worker'));
      };
      worker.onmessage = ({ data }) => {
        // Discard stale worker responses from superseded revisions.
        if (data.rev !== undefined && data.rev !== rev) return;
        if (data.stage) {
          notify(data.stage, data.done, data.total);
          return;
        }
        stop();
        if (data.error) reject(Error(data.error));
        else
          try {
            const revived = prepareWorld(city.revive(data));
            if (data.fluidAudit) revived.fluidAudit = data.fluidAudit;
            resolve(revived);
          } catch (e) {
            reject(e);
          }
      };
      worker.postMessage({ __rev: rev, __spec: spec, __tiles: atlas.cityTiles });
    });
  }
  async function createCity(spec, check = () => {}, review) {
    const snapshot = version;
    const isV2 = spec?.type === city.typeV2;
    const steps = isV2
      ? ['terrain', 'hydrology', 'district', 'structure', 'connect', 'water', 'detail', 'validate']
      : ['terrain', 'district', 'structure', 'connect', 'detail'];
    const titles =
      lang() === 'ru'
        ? isV2
          ? ['Рельеф', 'Вода', 'Районы', 'Здания', 'Дороги', 'Заливка', 'Оформление', 'Проверка']
          : ['Рельеф', 'Районы', 'Здания', 'Дороги', 'Оформление']
        : steps;
    const planned = isV2 ? planV2.validatePlan(spec).plan : city.plan('', spec);
    if (isV2 && !planned) {
      const errs = planV2.validatePlan(spec).errors;
      throw Error('Invalid CityPlanV2: ' + errs.map((e) => `${e.path}: ${e.reason}`).join('; '));
    }
    let world = await compileCity(planned, (stage, done, total) => {
      const i = steps.indexOf(stage),
        msg = (titles[i] || stage) + ' · ' + (i + 1) + '/' + steps.length;
      const label = done ? msg + ' · ' + done + '/' + total : msg;
      status(label);
      sb('CityStatus').textContent = label;
      // Atomic checkpoint of recipe + stage progress before full completion.
      if (isV2 && stage === 'hydrology' && done === 1 && snapshot === version && writeProject && !area) {
        const writer = writeProject;
        pending = pending.then(async () => {
          if (snapshot === version && writer === writeProject) {
            await writer({ ...state, hotbar: [...slots], draftPlan: planned, completedStage: 'hydrology' });
            if (snapshot === version && writer === writeProject) draftPlan = planned;
          }
          return true;
        }).catch(() => {
          dirty = true;
          status(t('storage'));
          return false;
        });
      }
    });
    await pending;
    check();
    if (snapshot !== version || !active()) throw Error('Project changed');
    if (review) {
      const fix = await review(world);
      check();
      if (fix && !world.p.exact) {
        const nextSpec = isV2
          ? planV2.validatePlan({ ...world.p, ...fix }).plan || world.p
          : city.plan('', { ...world.p, ...fix, sketch: world.p.sketch });
        world = await compileCity(nextSpec, () => {});
      }
      check();
    }
    preparedTown = world;
    draftPlan = null;
    normalScale = false;
    setArea(null);
    change({ blocks: [], steps: [], city: isV2 ? undefined : world.p, cityV2: isV2 ? world.p : undefined });
    const blocking = world.validation?.blockingErrors || 0;
    const warns = world.validation?.warningCount ?? world.warnings?.length ?? 0;
    const fluidNote =
      !isV2 && world.fluidAudit?.breachCount
        ? ' · ' + tr('Утечек воды: ', 'Fluid breaches: ') + world.fluidAudit.breachCount
        : '';
    const result =
      (blocking ? tr('Блокирующих ошибок: ', 'Blocking errors: ') + blocking + ' · ' : '') +
      world.sites.length +
      ' ' +
      tr('участков', 'lots') +
      ' · ' +
      tr('Спавн', 'Spawn') +
      ' ' +
      world.spawn.join(', ') +
      (warns ? ' · ' + tr('Предупр.: ', 'Warnings: ') + warns : '') +
      fluidNote +
      (world.warnings.length ? ' · ' + world.warnings.slice(0, 3).join(' / ') : '');
    status(result);
    return summary() + ' · ' + result;
  }
  function manualCity(hit, tool) {
    const cell = tool === 'erase' ? hit.cell : hit.place;
    if (!cell || !town.inside(...cell)) return status(t('blocked'));
    if (
      tool !== 'erase' &&
      (atlas.defs.get(material)?.companion || !Object.hasOwn(window.SchemBuildData.states, material))
    )
      return status(t('unsupported'));
    const id = tool === 'erase' ? 'air' : material;
    const baseSpec = town.isV2 ? state.cityV2 : state.city;
    const edits = (baseSpec.edits || []).filter((a) => a.slice(0, 3).join() !== cell.join());
    const rot = tool === 'erase' ? 0 : Number(sb('Rotation').value),
      half =
        tool !== 'erase' && !sb('Half').disabled && sb('Half').getAttribute('aria-pressed') === 'true'
          ? 'top'
          : 'bottom';
    edits.push([...cell, id, rot, half]);
    const next = town.isV2 ? { ...baseSpec, edits } : city.plan('', { ...baseSpec, edits });
    town.set(...cell, id, rot, half);
    town.p = next;
    // Invalidate edited section and all 6 neighbor sections (handles negative coordinate boundaries).
    const keys = new Set([town.key(...cell)]);
    for (let i = 0; i < 3; i++)
      for (const d of [-1, 1]) {
        const n = cell.slice();
        n[i] += d;
        if (town.inside(...n)) keys.add(town.key(...n));
      }
    town.parts = city.overview(town, keys, {tiles: atlas.cityTiles});
    town.bounds = town.info();
    preparedTown = town;
    change(town.isV2 ? { ...state, cityV2: next } : { ...state, city: next }, false);
  }
  function cityContext(data) {
    if (data?.type === city.typeV2 && planV2) {
      return {
        cityV2: true,
        plan: {
          meta: data.meta,
          site: data.site,
          rules: data.rules,
          spawn: data.spawn,
          landmarks: data.landmarks,
          terrain: data.terrain,
          hydrology: data.hydrology,
          districts: data.districts,
          routes: data.routes,
          buildings: data.buildings, parcels: data.parcels, decoration: data.decoration,
          locks: data.locks, patches: data.patches, sightlines: data.sightlines,
          manual: data.edits?.length || 0
        },
        district: area && { min: area.min, max: area.max },
        issues: (town?.issues || []).slice(0, 20),
        instructions: cityV2.instructions
      };
    }
    const { sketch, edits, lots, ...config } = data;
    return {
      city: config,
      sketch: sketch || undefined,
      manual: edits.length,
      sites: (town?.sites || lots).slice(0, 128).map(({ kind, x, z, theme }) => [kind, x, z, theme]),
      district: area && { min: area.min, max: area.max },
      instructions: city.instructions + (data.exact ? ' The sketch is authoritative. Only change requested style or season. Preserve all painted zones and leave empty areas clear.' : '')
    };
  }
  function applyCity(reply, request, check, review) {
    const first = reply.steps?.[0] || '';
    const base = draftPlan || state.cityV2 || state.city;
    if (base?.type === city.typeV2 && area && town?.isV2) {
      const delta = reply.plan || (first.startsWith('city ') ? JSON.parse(first.slice(5)) : {});
      const theme = delta.patches?.[0]?.theme || delta.theme || delta.meta?.theme;
      if (!theme) throw Error('Specify district theme');
      const patch = { id: 'p' + Date.now(), op: 'restyle', min: [...area.min], max: [...area.max], theme, preserveManual: true };
      // Rebuild off-screen. Only commit the result once validation and lock checks pass.
      return createCity({ ...base, patches: [...base.patches, patch] }, check);
    }
    if (base?.exact && reply.plan) {
      // A replacement masterplan has no pixel mask. Keep the user's authoritative zones.
      const style=reply.plan.meta?.theme;
      const theme=style==='japanese'?'sakura':style;
      const season=reply.plan.meta?.season;
      return createCity({...base,theme:Object.hasOwn(city.themes,theme)?theme:base.theme,
        season:['summer','autumn','winter'].includes(season)?season:base.season},check);
    }
    if (reply.plan && planV2) {
      const previous = base?.type === city.typeV2 && reply.mode === 'edit' ? base : null;
      const spec = previous ? { ...previous, ...reply.plan, edits: previous.edits,
        patches: previous.patches, locks: previous.locks } : reply.plan;
      const checked = planV2.validatePlan(spec);
      if (!checked.ok) throw Error('Invalid CityPlanV2: ' + checked.errors.map((e) => e.path + ': ' + e.reason).join('; '));
      return createCity(checked.plan, check, review);
    }
    if (base?.type === city.typeV2) throw Error('Expected a structured CityPlanV2 plan');
    if (!first.startsWith('city ') && first !== 'city') throw Error('Return a CityPlanV2 plan or city JSON step');
    const delta = first.startsWith('city ') ? JSON.parse(first.slice(5)) : {};
    const config = { ...base, ...delta };
    if(base?.exact) Object.assign(config,{exact:true,landscape:1,size:base.size,sketch:base.sketch,lots:base.lots});
    if (base?.sketch) config.sketch = base.sketch;
    if (base && delta.edits) config.edits = [...(base.edits || []), ...delta.edits];
    if (base && delta.patches) config.patches = [...(base.patches || []), ...delta.patches];
    if (area && state.city && !draftPlan) {
      const theme = delta.patches?.[0]?.theme || delta.theme;
      if (!theme) throw Error('Specify district theme');
      return createCity(
        {
          ...state.city,
          patches: [
            ...state.city.patches,
            { x: area.min[0], z: area.min[2], w: region.dimensions(area)[0], d: region.dimensions(area)[2], theme }
          ]
        },
        check
      );
    }
    return createCity(city.plan(request, config), check, review);
  }
  function summary() {
    if (town) return town.bounds.size.join(' × ') + ' · ' + town.bounds.count.toLocaleString(lang()) + ' ' + t('count');
    const bounds = plan.bounds([...occupied.keys()].map((k) => ({ cell: k.split(',').map(Number) })));
    return (bounds ? bounds.size.join(' × ') + ' · ' : '') + occupied.size + ' ' + t('count');
  }
  function syncOrientationUI() {
    const rotVal = sb('Rotation').value;
    for (const btn of document.querySelectorAll('[data-sb-rot]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.sbRot === rotVal));
    }
    const supportsTop = !!atlas?.defs.get(material)?.top;
    const isTop = supportsTop && sb('Half').getAttribute('aria-pressed') === 'true';
    sb('Half').disabled = !supportsTop;
    if (sb('HalfBottom')) {
      sb('HalfBottom').disabled = !supportsTop;
      sb('HalfBottom').setAttribute('aria-pressed', String(supportsTop && !isTop));
    }
    if (!supportsTop) sb('Half').setAttribute('aria-pressed', 'false');
  }
  function syncQuickFilters() {
    const cat = sb('Category').value;
    for (const btn of document.querySelectorAll('[data-sb-quick]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.sbQuick === cat));
    }
  }
  function sync() {
    if (!active()) return;
    $('texgenUndo').disabled = !past.length;
    $('texgenRedo').disabled = !future.length;
    sb('Clear').disabled = sb('Export').disabled = !view || !(state.blocks.length || town);
    sb('CityOpen').hidden = !plannerEnabled;
    sb('CityOpen').disabled = !plannerEnabled || !view;
    sb('CityOpen').setAttribute('aria-pressed', String(!!draftPlan));
    sb('CityOpen').title = cityTitle();
    sb('CityOpen').setAttribute('aria-label', cityTitle());
    sb('Example').disabled = !view;
    if (sb('ExamplePick')) sb('ExamplePick').disabled = !view;
    sb('Stats').textContent = summary();
    hint();
    sb('FlyCam').disabled = !view;
    sb('Select').disabled = !view;
    sb('Select').setAttribute('aria-pressed', String(mode === 'select' || !!area));
    sb('Scope').hidden = !area && mode !== 'select';
    sb('Range').textContent = area
      ? t(area.members ? 'connected' : 'selected') + ' · ' + region.dimensions(area).join(' × ')
      : t(pickingSecond ? 'second' : 'selectHint');
    $('texgenAiPrompt').placeholder = t(area ? 'scopePrompt' : 'prompt');
    $('texgenAiPrompt').setAttribute('aria-label', $('texgenAiPrompt').placeholder);
    updateSelected();
    syncHotbar();
    syncOrientationUI();
    syncQuickFilters();
    window.BurnStudioTexGenAI?.syncBuildContext?.();
    for (const node of list.querySelectorAll('[data-block-id]'))
      node.setAttribute('aria-pressed', String(mode === 'place' && node.dataset.blockId === material));
  }
  function markTool(current) {
    for (const node of document.querySelectorAll('[data-sb-tool]'))
      node.setAttribute('aria-pressed', String(node.dataset.sbTool === current));
  }
  function selectTool(next) {
    if (mode === 'select' && next !== 'select') version++;
    pickingSecond = false;
    mode = next;
    view?.setMode(next);
    sync();
  }
  function setArea(next, pending = false) {
    area = next;
    pickingSecond = pending;
    version++;
    view?.setSelection(area);
    if (!pending) selectTool('orbit');
    else sync();
  }
  sb('Select').onclick = () => {
    if (mode === 'select') return setArea(null);
    view.toggleFlight(false);
    setArea(null);
    selectTool('select');
    sb('Canvas').focus();
  };
  sb('Deselect').onclick = () => setArea(null);
  sb('Range').onclick = () => {
    const bounds = town?.bounds || plan.bounds([...occupied.keys()].map((k) => ({ cell: k.split(',').map(Number) })));
    const range = area || (bounds ? region.box(bounds.min, bounds.max) : region.box([0, 0, 0], [0, 0, 0]));
    const fields = [...range.min, ...range.max].map((n, i) => {
      const label = document.createElement('label');
      label.className = 'field';
      label.textContent = 'XYZ'[i % 3] + (i < 3 ? '₁' : '₂');
      const input = document.createElement('input');
      input.className = 'text-input ui-field';
      Object.assign(input, {
        type: 'number',
        min: town ? '-512' : '-64',
        max: town ? '512' : '64',
        required: true,
        value: n
      });
      label.append(input);
      return label;
    });
    sb('Corners').replaceChildren(...fields);
    sb('RangeDialog').showModal();
  };
  sb('RangeCancel').onclick = () => sb('RangeDialog').close();
  sb('RangeForm').onsubmit = (e) => {
    e.preventDefault();
    const values = [...sb('Corners').querySelectorAll('input')].map((input) => input.valueAsNumber);
    sb('RangeDialog').close();
    setArea(region.box(values.slice(0, 3), values.slice(3)));
    sb('Canvas').focus();
  };
  function validate(blocks) {
    const used = new Set();
    let faces = 0;
    for (const b of blocks) {
      if (!atlas.defs.has(b.id) || !Object.hasOwn(window.SchemBuildData.states, b.id))
        throw Error(t('unsupported') + ' ' + b.id);
      const def = atlas.defs.get(b.id);
      faces += def.quads.length + (def.companion?.quads.length || 0);
      if (faces > 300000) throw Error(t('full'));
      if (![0, 90, 180, 270].includes(b.rot)) throw Error(t('rotation'));
      for (const cell of tools.footprint(b, atlas.defs)) {
        if (!tools.validCell(cell) || used.has(cell.join())) throw Error(t('overlap') + ' ' + b.id + ' ' + cell);
        used.add(cell.join());
      }
    }
    if (used.size > plan.limit) throw Error(t('full'));
  }
  function render(reset) {
    if (state.cityV2 || state.city) {
      if (!preparedTown) {
        const spec = state.cityV2 || state.city;
        const w = city.generate(spec);
        w.parts = city.overview(w, null, {tiles: atlas.cityTiles});
        preparedTown = prepareWorld(w);
      }
      town = preparedTown;
      preparedTown = null;
      occupied = town.occupied;
      view.update([], reset, town, town.parts);
    } else {
      town = null;
      occupied = tools.occupiedCells(state.blocks, atlas.defs);
      view.update(state.blocks, reset);
    }
    if (sb('Category').value === 'used') filter(true);
    sync();
  }
  function change(next, reset = true) {
    validate(next.blocks);
    past.push(state);
    if (past.length > 40) past.shift();
    future.length = 0;
    state = next;
    version++;
    dirty = true;
    status();
    render(reset);
    save();
  }
  function history(from, to) {
    if (!from.length || !view) return;
    to.push(state);
    state = from.pop();
    version++;
    dirty = true;
    status();
    // Manual edits retain the plan, so undoing a block should keep the current viewpoint.
    render(state.steps !== to.at(-1).steps);
    save();
  }
  const undo = () => history(past, future),
    redo = () => history(future, past);
  const agedFinish = (request) =>
    /заброш|обветша|состар|замшел|разруш|руин|древн|abandoned|weathered|ruin|ancient|overgrown/i.test(request);
  const exactFinish = (request) =>
    /только из|из одного (?:вида )?(?:блока|материала)|без (?:примесей|вариаций|шейдинга)|пиксель[ -]?арт|pixel[ -]?art|only (?:use|made of)|made (?:only|entirely) of|single[ -]material|no shading/i.test(
      request
    );
  function context(request = '', base = false, promote = false) {
    if (!normalScale && (draftPlan || state.cityV2 || state.city || (!area && !base && (promote && !state.blocks.length || city.wants(request) &&
        (!state.blocks.length || (planV2?.requestScale(request).size && !region.cosmetic(request) &&
          !/добав|замени|измени|оставь|сохрани|вокруг|достро|\b(?:add|edit|preserve|around|keep)\b/i.test(request))))))) {
      if (draftPlan && draftPlan.type !== city.typeV2) return cityContext(draftPlan);
      if (state.cityV2 || draftPlan?.type === city.typeV2) {
        const data = draftPlan || state.cityV2;
        return { ...cityContext(data), constraints: planV2.extractConstraints(request, {size:data.site.size, sketch:data.rules.sketch, selection:area}) };
      }
      if (state.city) return cityContext(state.city);
      // Fresh city requests default to structured CityPlanV2!
      if (planV2 && cityV2) {
        const constraints = planV2.extractConstraints(request, { sketch: draftPlan?.sketch, selection: area });
        return {
          cityV2: true,
          constraints,
          instructions: cityV2.instructions,
          city: null
        };
      }
      return cityContext(draftPlan || city.plan(request));
    }
    const local = area ? region.partition(state.blocks, atlas.defs, area).editable : state.blocks;
    const counts = new Map();
    for (const b of local) counts.set(b.id, (counts.get(b.id) || 0) + 1);
    const materials = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 40);
    const bases = new Set([
      ...materials.slice(0, 12).map(([id]) => id),
      'stone_bricks',
      'stone',
      'cobblestone',
      'deepslate_bricks',
      'deepslate_tiles',
      'deepslate_tile_stairs',
      'sandstone',
      'bricks',
      'oak_planks',
      'white_concrete'
    ]);
    const matches = {};
    const accents = {};
    for (const id of bases) {
      const options = similar?.(id, agedFinish(request));
      if (options?.length) matches[id] = options;
      const pair = similar?.accents(id);
      if (pair?.length && counts.has(id)) accents[id] = pair;
    }
    return {
      bounds: plan.bounds(state.blocks),
      base,
      groundY: plan.bounds(state.blocks)?.min[1] ?? 0,
      geometry: base || area || state.manual ? region.describe(local, area) : undefined,
      materials,
      matches,
      accents,
      recentSteps: area ? [] : state.steps.slice(-80),
      manualChanges: state.manual || 0,
      localExample: !!state.example
    };
  }
  function apply(reply, request = '', base = false) {
    const edit = reply.mode === 'edit';
    if (!edit && (area || base || (state.blocks.length && region.cosmetic(request))))
      throw Error('Use edit mode. Keep the current build and its coordinates.');
    const scope = region.partition(edit ? state.blocks : [], atlas.defs, area);
    const plain = exactFinish(request);
    const result = plan.build(reply.steps, scope.editable, Math.random() * 100, {
      similar,
      allows: area ? scope.allows : null,
      allowEmpty: scope.fixed.length > 0,
      aged: agedFinish(request),
      plain
    });
    if (edit) region.checkEdit(scope.editable, result, request);
    const blocks = area ? region.merge(scope, result, atlas.defs) : result;
    const types = new Set(blocks.map((b) => b.id)).size;
    if (
      !edit &&
      state.steps.length &&
      JSON.stringify(reply.steps) === JSON.stringify(state.steps) &&
      !/повтор|такой же|тот же|same|repeat|again/i.test(request)
    )
      throw Error('Repeated layout. Change the footprint, massing, material family and roof.');
    if (
      !edit &&
      blocks.length > 180 &&
      types < 6 &&
      !plain &&
      !reply.steps.some((step) => /^solid all$/.test(step)) &&
      /дом|здани|башн|замок|коттедж|house|building|tower|castle/i.test(request) &&
      !/однотон|только|одного блока|only|monochrome/i.test(request)
    )
      throw Error('Flat palette. Add contrasting trim, foundations, lighting and shading.');
    change(
      {
        blocks,
        steps: area ? state.steps : [...(edit ? state.steps : []), ...reply.steps].slice(-180),
        manual: area ? (state.manual || 0) + 1 : edit ? state.manual : 0
      },
      !area && !base
    );
    selectTool('orbit');
    return summary() + ' · ' + types + ' ' + t('types');
  }
  function pick(hit, tool) {
    if (tool === 'sample') {
      if (!hit.block) return;
      sb('Rotation').value = String(hit.block.rot);
      sb('Half').setAttribute('aria-pressed', String(hit.block.half === 'top'));
      choose(hit.block.id);
      return;
    }
    if (town) {
      try {
        manualCity(hit, tool);
      } catch (e) {
        status(e.message);
      }
      return;
    }
    const { blocks } = state;
    let next;
    if (tool === 'erase') {
      if (!hit.block) return;
      next = blocks.filter((b) => b !== hit.block);
    } else {
      if (!hit.place) {
        status(t('blocked'));
        return;
      }
      const b = { id: material, cell: hit.place, rot: Number(sb('Rotation').value) };
      if (!sb('Half').disabled && sb('Half').getAttribute('aria-pressed') === 'true') b.half = 'top';
      next = blocks.concat(b);
    }
    try {
      change({ ...state, blocks: next, manual: (state.manual || 0) + 1 }, false);
    } catch (e) {
      status(e.message);
    }
  }
  const catalogKey = 'burnstudio_schembuild_catalog_v1';
  const basics = [
    'stone',
    'cobblestone',
    'stone_bricks',
    'bricks',
    'deepslate_tiles',
    'oak_log',
    'oak_planks',
    'spruce_log',
    'spruce_planks',
    'dark_oak_planks',
    'grass_block',
    'dirt',
    'sand',
    'sandstone',
    'gravel',
    'glass',
    'glass_pane',
    'oak_leaves',
    'lantern',
    'glowstone',
    'oak_stairs',
    'spruce_stairs',
    'stone_brick_stairs',
    'oak_slab',
    'stone_brick_slab',
    'oak_door',
    'spruce_trapdoor',
    'oak_fence',
    'cobblestone_wall',
    'iron_bars'
  ];
  let items = new Map(),
    recent = [],
    favorites = new Set(),
    showNames = false;
  function restoreCatalog() {
    items = new Map(
      atlas.materials.filter((b) => Object.hasOwn(window.SchemBuildData.states, b.id)).map((b) => [b.id, b])
    );
    try {
      const saved = JSON.parse(localStorage.getItem(catalogKey));
      if (Array.isArray(saved?.recent)) recent = saved.recent.filter((id) => items.has(id)).slice(0, 30);
      if (Array.isArray(saved?.favorites)) favorites = new Set(saved.favorites.filter((id) => items.has(id)));
      showNames = saved?.showNames === true;
      if (Number.isFinite(saved?.sidebarWidth)) sidebarWidth = saved.sidebarWidth;
    } catch {}
    material = recent[0] || material;
    resizeSidebar(sidebarWidth);
    setLayout();
  }
  function saveCatalog() {
    try {
      localStorage.setItem(catalogKey, JSON.stringify({ favorites: [...favorites], recent, showNames, sidebarWidth }));
    } catch {
      status(t('storage'));
    }
  }
  function categories() {
    const menu = sb('Category');
    const value = menu.value || 'all';
    const options = [...document.querySelectorAll('#sceneBlocksCats [data-block-cat]')].map(
      (b) => new Option(sceneText(b.dataset.sceneText), b.dataset.blockCat)
    );
    options.splice(1, 0, ...['used', 'favorites', 'recent'].map((k) => new Option(t(k), k)));
    menu.replaceChildren(...options);
    menu.value = value;
  }
  function setLayout() {
    list.classList.toggle('is-grid', !showNames);
    sb('Layout').setAttribute('aria-pressed', String(showNames));
  }
  function icon(canvas, item) {
    const n = atlas.iconSize;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 32, 32);
    ctx.drawImage(atlas.iconBitmap, item.col * n, item.row * n, n, n, 0, 0, 32, 32);
  }
  function updateSelected() {
    const item = items.get(material);
    if (!item) return;
    const selected = sb('Selected');
    selected.disabled = sb('Favorite').disabled = false;
    selected.title = item[lang()] + ' · ' + item.id;
    selected.querySelector('span').textContent = item[lang()];
    if (sb('SelectedId')) sb('SelectedId').textContent = 'minecraft:' + item.id;
    icon(selected.querySelector('canvas'), item);
    sb('Favorite').setAttribute('aria-pressed', String(favorites.has(material)));
  }
  function cards(start, end) {
    return page.results.slice(start, end).map((item) => {
      const card = catalog.makeBlockCard(item, lang(), mode === 'place' && item.id === material, icon);
      card.setAttribute('aria-label', card.title);
      card.draggable = true;
      card.title += ' · ' + item.id;
      return card;
    });
  }
  const normalize = (value) =>
    value
      .toLowerCase()
      .trim()
      .replace(/^minecraft:/, '')
      .replaceAll('ё', 'е')
      .replace(/[_\s]+/g, ' ');
  function filter(keep = false) {
    if (!items.size) return;
    const q = normalize(sb('Search').value);
    if (sb('SearchClear')) sb('SearchClear').hidden = !sb('Search').value.length;
    const words = q.split(' ');
    const category = sb('Category').value;
    const special = {
      favorites,
      recent,
      used: category === 'used' && new Set(town ? town.palette : state.blocks.map((b) => b.id))
    }[category];
    let results = special
      ? [...special].map((id) => items.get(id))
      : [...items.values()].filter((b) => category === 'all' || b.cat === category);
    if (q) {
      results = results.filter((b) => words.every((word) => b.search.includes(word)));
      const rank = (b) => ([b.id, b.en, b.ru].some((name) => normalize(name) === q) ? 0 : b.search.includes(q) ? 1 : 2);
      results.sort((a, b) => rank(a) - rank(b));
    } else if (category === 'all') {
      const first = new Set([...basics, ...items.keys()]);
      results = [...first].map((id) => items.get(id)).filter(Boolean);
    }
    const start = keep && page && page.start < results.length ? page.start : 0;
    const scrollTop = keep ? list.scrollTop : 0;
    const end = Math.min(start + catalog.catalogCardLimit, results.length);
    page = { results, start, end, scrollTop };
    list.replaceChildren(...cards(start, end));
    sb('Matches').textContent = results.length;
    if (!results.length) {
      const empty = document.createElement('div');
      empty.className = 'schem-empty';
      empty.textContent = t(
        (!q && { favorites: 'noFavorites', recent: 'noRecent', used: 'noUsed' }[category]) || 'empty'
      );
      list.append(empty);
    }
    list.scrollTop = scrollTop;
    page.scrollTop = list.scrollTop;
  }
  const bar = sb('Hotbar');
  const enabled = $('settingSchemHotbar');
  const lod = $('settingSchemLod'), distance = $('settingSchemDistance');
  const lodKey = 'burnstudio_schem_lod', rangeKey = 'burnstudio_schem_distance';
  lod.checked = localStorage.getItem(lodKey) !== 'false';
  distance.value = localStorage.getItem(rangeKey) || '160';
  function syncDetail() {
    distance.disabled = !lod.checked;
    $('settingSchemDistanceValue').value = lod.checked ? distance.value : '∞';
    view?.refresh();
  }
  syncDetail();
  lod.addEventListener('change', () => {
    localStorage.setItem(lodKey, String(lod.checked));
    syncDetail();
  });
  distance.addEventListener('input', () => {
    localStorage.setItem(rangeKey, distance.value);
    syncDetail();
  });
  const visibilityKey = 'burnstudio_schem_hotbar_visible';
  enabled.checked = localStorage.getItem(visibilityKey) !== 'false';
  const defaults = [
    'stone_bricks',
    'oak_planks',
    'spruce_log',
    'glass',
    'cobblestone',
    'oak_stairs',
    'grass_block',
    'oak_leaves',
    'lantern'
  ];
  let slots = [...defaults],
    selectedSlot = -1;
  function syncHotbar() {
    bar.hidden = !enabled.checked || !items.size;
    for (const [i, button] of [...bar.children].entries()) {
      button.setAttribute('aria-pressed', String(mode === 'place' && i === selectedSlot && slots[i] === material));
    }
  }
  function drawHotbar() {
    if (!items.size) return;
    bar.replaceChildren(
      ...slots.map((id, i) => {
        const item = items.get(id) || items.get(defaults[i]) || items.values().next().value;
        slots[i] = item.id;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'scene-tool ui-press ui-press--on-dark ui-focus';
        button.dataset.slot = i;
        button.title = i + 1 + ' · ' + item[lang()];
        button.setAttribute('aria-label', button.title);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 32;
        icon(canvas, item);
        const key = document.createElement('kbd');
        key.textContent = i + 1;
        button.append(canvas, key);
        button.onclick = () => choose(slots[i], i);
        return button;
      })
    );
    syncHotbar();
  }
  enabled.onchange = () => {
    localStorage.setItem(visibilityKey, String(enabled.checked));
    syncHotbar();
  };
  const dragType = 'application/x-burnstudio-block';
  list.addEventListener('dragstart', (e) => {
    const tile = e.target.closest('[data-block-id]');
    if (!tile || bar.hidden) return e.preventDefault();
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData(dragType, tile.dataset.blockId);
  });
  bar.addEventListener('dragover', (e) => {
    const button = e.target.closest('[data-slot]');
    if (!button || !e.dataTransfer.types.includes(dragType)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    button.classList.add('is-target');
  });
  bar.addEventListener('dragleave', (e) => e.target.closest('[data-slot]')?.classList.remove('is-target'));
  bar.addEventListener('drop', (e) => {
    e.preventDefault();
    const button = e.target.closest('[data-slot]');
    const id = e.dataTransfer.getData(dragType);
    if (!button || !items.has(id)) return;
    const index = Number(button.dataset.slot);
    slots[index] = id;
    drawHotbar();
    choose(id, index);
    dirty = true;
    save();
  });
  function choose(id, slot = slots.indexOf(id)) {
    selectedSlot = slot;
    material = id;
    recent = [id, ...recent.filter((other) => other !== id)].slice(0, 30);
    saveCatalog();
    selectTool('place');
    if (sb('Category').value === 'recent') filter();
    sb('Canvas').focus({ preventScroll: true });
  }
  list.addEventListener('scroll', () => {
    if (page) catalog.extendCatalogWindow(list, page, cards);
  });
  list.addEventListener('click', (e) => {
    const button = e.target.closest('[data-block-id]');
    if (button) choose(button.dataset.blockId);
  });
  list.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tile = e.target.closest('[data-block-id]');
    if (!tile) return;
    const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
    if (!step) return;
    e.preventDefault();
    const index = Array.prototype.indexOf.call(list.children, tile);
    list.children[index + step]?.focus();
  });
  sb('Selected').onclick = () => choose(material);
  sb('Favorite').onclick = () => {
    if (!favorites.delete(material)) favorites.add(material);
    saveCatalog();
    updateSelected();
    if (sb('Category').value === 'favorites') filter(true);
  };
  sb('Layout').onclick = () => {
    showNames = !showNames;
    setLayout();
    saveCatalog();
    filter();
  };
  sb('Category').onchange = () => {
    syncQuickFilters();
    filter();
  };
  for (const btn of document.querySelectorAll('[data-sb-quick]')) {
    btn.addEventListener('click', () => {
      sb('Category').value = btn.dataset.sbQuick;
      syncQuickFilters();
      filter();
    });
  }
  sb('SearchClear')?.addEventListener('click', () => {
    sb('Search').value = '';
    filter();
    sb('Search').focus();
  });
  sb('Search').addEventListener('input', () => filter());
  sb('Search').addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' && page?.results.length) {
      e.preventDefault();
      list.firstElementChild.focus();
    }
    if (e.key === 'Enter' && page?.results.length) {
      e.preventDefault();
      choose(page.results[0].id);
    }
  });
  for (const node of document.querySelectorAll('[data-sb-tool]'))
    node.addEventListener('click', () => selectTool(node.dataset.sbTool));
  for (const btn of document.querySelectorAll('[data-sb-rot]')) {
    btn.addEventListener('click', () => {
      sb('Rotation').value = btn.dataset.sbRot;
      syncOrientationUI();
    });
  }
  sb('Rotation').onchange = () => syncOrientationUI();
  sb('HalfBottom')?.addEventListener('click', () => {
    sb('Half').setAttribute('aria-pressed', 'false');
    syncOrientationUI();
  });
  sb('Half').onclick = () => {
    sb('Half').setAttribute('aria-pressed', 'true');
    syncOrientationUI();
  };
  sb('Palette').onclick = () => {
    sb('Sidebar').hidden = !sb('Sidebar').hidden;
    sb('Palette').setAttribute('aria-expanded', String(!sb('Sidebar').hidden));
  };
  const workspace = root.querySelector('.texgen-workspace');
  const splitter = sb('Splitter');
  function resizeSidebar(requested, store = false) {
    if (!workspace || !splitter) return;
    const min = 232;
    const max = Math.max(min, Math.min(384, workspace.clientWidth - 300));
    const base = parseFloat(getComputedStyle(root).getPropertyValue('--schem-panel-width')) || 264;
    const width = Math.round(Math.max(min, Math.min(max, requested ?? base)));
    workspace.style.setProperty('--schem-left-width', width + 'px');
    splitter.setAttribute('aria-valuemin', min);
    splitter.setAttribute('aria-valuemax', max);
    splitter.setAttribute('aria-valuenow', width);
    if (store) sidebarWidth = width;
  }
  if (splitter && workspace) {
    new ResizeObserver(() => {
      if (active()) resizeSidebar(sidebarWidth);
    }).observe(workspace);
    let dragSplit;
    splitter.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      splitter.setPointerCapture(e.pointerId);
      splitter.classList.add('is-dragging');
      dragSplit = { id: e.pointerId, origin: e.clientX - Number(splitter.getAttribute('aria-valuenow') || 264) };
    });
    splitter.addEventListener('pointermove', (e) => {
      if (dragSplit?.id === e.pointerId) resizeSidebar(e.clientX - dragSplit.origin, true);
    });
    splitter.addEventListener('lostpointercapture', (e) => {
      if (dragSplit?.id !== e.pointerId) return;
      dragSplit = null;
      splitter.classList.remove('is-dragging');
      saveCatalog();
    });
    splitter.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      resizeSidebar(Number(splitter.getAttribute('aria-valuenow') || 264) + (e.key === 'ArrowRight' ? 8 : -8), true);
      saveCatalog();
    });
  }
  function positionPopover(pop, anchor, preferAbove = false) {
    if (!pop || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const w = pop.offsetWidth || 220;
    const h = pop.offsetHeight || 160;
    const left = Math.max(8, Math.min(rect.left, document.documentElement.clientWidth - w - 8));
    const top = preferAbove
      ? Math.max(8, rect.top - h - 6)
      : Math.max(8, Math.min(rect.bottom + 4, document.documentElement.clientHeight - h - 8));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }
  sb('ExampleMenu')?.addEventListener('toggle', (e) => {
    if (e.newState === 'open') positionPopover(sb('ExampleMenu'), sb('Example'), false);
  });
  sb('HelpPopover')?.addEventListener('toggle', (e) => {
    if (e.newState === 'open') positionPopover(sb('HelpPopover'), sb('HelpBtn'), true);
  });
  sb('Fit').onclick = () => view?.fit();
  sb('Camera').onchange = () => view?.fit(sb('Camera').value);
  sb('Clear').onclick = () => {
    draftPlan = null;
    normalScale = false;
    setArea(null);
    change({ blocks: [], steps: [] });
    selectTool('place');
  };
  function loadExampleAt(idx) {
    setArea(null);
    const steps = plan.examples[idx];
    try {
      change({ blocks: plan.build(steps, [], 1, { similar }), steps, example: true });
      exampleIndex = (idx + 1) % plan.examples.length;
      selectTool('orbit');
      status(t('sample'));
    } catch (e) {
      status(e.message);
    }
  }
  sb('Example').onclick = () => loadExampleAt(exampleIndex);
  function openCity(fresh = false) {
    const dialog = sb('City'),
      form = sb('CityForm'),
      map = sb('CityMap'),
      ctx = map.getContext('2d'),
      fields = sb('CityFields'),
      msg = sb('CityStatus');
    const storage = 'burnstudio-city-modules-v1';
    const modules = JSON.parse(localStorage.getItem(storage) || '[]');
    const v2Active = fresh === true ? null : draftPlan ? (draftPlan.type === city.typeV2 ? draftPlan : null) : state.cityV2;
    const prev = v2Active
      ? {
          size: v2Active.site.size,
          seed: v2Active.meta.seed,
          layout: 'spawn',
          theme: city.themes[v2Active.meta.theme] ? v2Active.meta.theme : 'sakura',
          season: v2Active.meta.season === 'spring' ? 'summer' : v2Active.meta.season,
          sketch: v2Active.rules.sketch || '',
          lots: [],
          river: !!v2Active.hydrology?.length,
          walls: !!v2Active.rules.walls
        }
      : (fresh !== true && (draftPlan || state.city)) || city.plan('', { size: 256, season: 'autumn', landscape: 1 });
    let pixels = (prev.sketch || '0'.repeat(4096)).split(''),
      brush = 4,
      drag,
      custom = prev.lots.slice();
    const colors = ['#1b2431', '#338bdd', '#489264', '#b88050', '#de5246', '#f4bd44', '#a572dc', '#d3deeb'];
    const names =
      lang() === 'ru'
        ? ['Ластик', 'Вода', 'Лес', 'Дорога', 'Дом', 'Площадь', 'Замок', 'Горы']
        : ['Erase', 'Water', 'Forest', 'Road', 'House', 'Square', 'Castle', 'Hills'];
    fields.replaceChildren();
    sb('CityTitle').textContent = cityTitle();
    sb('CityClose').ariaLabel = t('cancel');
    sb('CityImport').textContent = tr('Открыть план', 'Open plan');
    sb('CityChat').textContent = tr('В чат', 'Use in chat');
    sb('CityBuild').textContent = tr('Построить', 'Build');
    msg.textContent = v2Active ? tr(
      'Построить заново по генплану. Для изменения размещения объектов передайте эскиз в чат.',
      'Rebuild from the masterplan. Send the sketch to chat to change placements.'
    ) : tr(
      'Рисуйте сверху. Одна метка дома или замка задаёт центр здания. Пустые области заполняются автоматически.',
      'Draw from above. Each house or castle mark sets a building center. Empty areas fill automatically.'
    );
    const field = (title, key, value, list, wide = false) => {
      const label = document.createElement('label'),
        input = document.createElement(list ? 'select' : 'input');
      label.className = 'field' + (wide ? ' wide' : '');
      label.textContent = title;
      input.className = (list ? 'select-input' : 'text-input') + ' ui-field';
      input.id = 'schemCity' + key;
      if (list) for (const [v, n] of Object.entries(list)) input.add(new Option(n, v));
      else {
        input.type = 'number';
        input.required = true;
      }
      input.value = value;
      label.append(input);
      fields.append(label);
      return input;
    };
    const btn = (title, run) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn--secondary ui-focus';
      b.textContent = title;
      b.onclick = run;
      fields.append(b);
      return b;
    };
    function heading(text) {
      const h = document.createElement('strong');
      h.className = 'wide plan-heading';
      h.textContent = text;
      fields.append(h);
    }
    map.parentNode.prepend(msg);
    msg.className='plan-hint';
    const mode = !v2Active && field(tr('Режим','Mode'),'Mode',prev.exact?'exact':'auto',{
      auto:tr('Автозаполнение','Auto-fill'),
      exact:tr('Точно по эскизу','Follow sketch')
    },true);
    if(v2Active) {
      btn(tr('Новый план с нуля','New blank plan'),()=>openCity(true)).classList.add('wide');
      msg.textContent=tr('Генплан ИИ. Для рисования откройте новый план.','AI masterplan. Start a blank plan to draw.');
    }
    if(fresh===true) mode.value='exact';
    const areaLabel=tr('Размер карты','Map size');
    heading(areaLabel);
    const scale = field(tr('Масштаб', 'Scale'), 'Scale', 'auto', {
      auto: tr('Авто', 'Auto'),
      normal: tr('Обычный', 'Normal'),
      large: tr('Крупный', 'Large'),
      complex: tr('Комплекс', 'Complex'),
      city: tr('Город', 'City')
    });
    const size = field(tr('Сторона, блоков', 'Side in blocks'), 'Size', prev.size);
    size.min = 96;
    size.max = 1024;
    scale.onchange = () => {
      if (city.scales[scale.value]) size.value = city.scales[scale.value];
      sb('CityBuild').disabled = scale.value === 'normal';
    };
    const layout = field(tr('Планировка', 'Layout'), 'Layout', prev.layout, {
      spawn: tr('Спавн', 'Spawn'),
      village: tr('Деревня', 'Village'),
      city: tr('Город', 'City'),
      castle: tr('Замок', 'Castle')
    });
    const seed = field(tr('Зерно', 'Seed'), 'Seed', prev.seed);
    const theme = field(
      tr('Архитектура', 'Style'),
      'Theme',
      prev.theme,
      lang() === 'ru'
        ? {
            alpine: 'Альпийская',
            royal: 'Дворцовая',
            sakura: 'Японская',
            desert: 'Пустынная',
            gothic: 'Готика',
            modern: 'Современная',
            brick: 'Кирпичная'
          }
        : Object.fromEntries(Object.keys(city.themes).map((a) => [a, a]))
    );
    const season = field(tr('Сезон', 'Season'), 'Season', prev.season, {
      summer: tr('Лето', 'Summer'),
      autumn: tr('Осень', 'Autumn'),
      winter: tr('Зима', 'Winter')
    });
    const yesno = { yes: tr('Да', 'Yes'), no: tr('Нет', 'No') };
    const river = field(tr('Река', 'River'), 'River', prev.river ? 'yes' : 'no', yesno),
      walls = field(tr('Стены', 'Walls'), 'Walls', prev.walls ? 'yes' : 'no', yesno);
    if (v2Active) {
      layout.add(new Option(tr('Генплан ИИ', 'AI masterplan'), 'v2'));
      layout.value = 'v2';
      layout.disabled = river.disabled = walls.disabled = true;
      if (v2Active.meta.season === 'spring') {
        season.add(new Option(tr('Весна', 'Spring'), 'spring'));
        season.value = prev.season = 'spring';
      }
      if (!city.themes[v2Active.meta.theme] && v2Active.meta.theme !== 'japanese') {
        theme.add(new Option(v2Active.meta.theme, v2Active.meta.theme));
        theme.value = prev.theme = v2Active.meta.theme;
      }
    }
    const enhanced = !v2Active && prev.landscape === 1;
    const slider = (title,key,n,min,max) => {
      const input = field(title,key,n*100);
      input.type='range';
      input.min=min;
      input.max=max;
      input.step=5;
      input.value=Math.round(n*100);
      const sync=()=>input.parentElement.firstChild.textContent=title+' · '+input.value+'%';
      input.oninput=sync;
      sync();
      return input;
    };
    let forest,relief,density;
    if (!v2Active) {
      heading(tr('Ландшафт и застройка','Landscape and buildings'));
      relief=slider(tr('Рельеф','Relief'),'Relief',prev.relief ?? 1,0,200);
      forest=slider(tr('Лес','Forest'),'Forest',prev.forest ?? 1,0,200);
      density=slider(tr('Застройка','Buildings'),'Density',prev.density,25,150);
    }
    let autoSwitch=!!mode && !prev.exact && !prev.sketch && !prev.lots.length;
    const syncMode=()=>{
      if(!mode)return;
      const exact=mode.value==='exact';
      for(const field of [layout,river,walls,density]) field.parentElement.hidden=exact;
      msg.textContent=exact
        ? tr('Рисуйте зоны. Пустые клетки останутся равниной. Дом и замок ставятся одним кликом.','Paint zones. Blank cells stay flat. Click once for a house or castle.')
        : tr('Контуры — участки. Первый мазок на новом плане переключает режим на «Точно по эскизу».','Outlines show lots. Painting a new map switches to Follow sketch.');
    };
    if(mode) mode.onchange=()=>{autoSwitch=false;syncMode();};
    syncMode();
    const toolbar=document.createElement('div');
    toolbar.className='plan-tools';
    map.parentNode.querySelector('.plan-tools')?.remove();
    map.after(toolbar);
    const info=document.createElement('span');
    const width=document.createElement('select');
    width.className='select-input ui-field';
    width.ariaLabel=tr('Диаметр кисти','Brush diameter');
    for(const n of [1,3,5,9]) width.add(new Option(tr('Кисть ','Brush ')+n+' × '+n,n));
    const history=[];
    const undo=btn(tr('Отменить','Undo'),()=>{
      const snapshot=history.pop();
      if(!snapshot)return;
      if(mode) mode.value=snapshot.mode;
      autoSwitch=snapshot.autoSwitch;
      syncMode();
      pixels=snapshot.pixels;
      custom=snapshot.custom;
      undo.disabled=!history.length;
      draw();
    });
    undo.disabled=true;
    function remember(){
      history.push({pixels:pixels.slice(),custom:custom.slice(),mode:mode?.value,autoSwitch});
      if(history.length>40)history.shift();
      undo.disabled=false;
    }
    toolbar.append(info,width,undo);
    if(mode) {
      const demo=btn(tr('Пример','Example'),()=>{
        remember();
        pixels.fill('0');
        custom=[];
        mode.value='exact';
        autoSwitch=false;
        syncMode();
        const rect=(x,z,w,d,c)=>{
          for(let j=z;j<z+d;j++) pixels.fill(String(c),j*64+x,j*64+x+w);
        };
        rect(2,2,60,8,7);
        rect(3,10,57,8,2);
        rect(3,48,57,13,2);
        rect(22,22,25,21,5);
        rect(27,26,15,13,2);
        rect(30,29,9,7,5);
        rect(33,18,3,29,3);
        rect(12,31,44,3,3);
        for(let z=0;z<64;z++)rect(7+Math.round(3*Math.sin(z/6)),z,4,1,1);
        for(const x of [17,52]) for(const z of [23,41]) rect(x,z,1,1,4);
        draw();
      });
      toolbar.append(demo);
    }
    sb('CityBrushes').hidden=!!v2Active;
    width.hidden=undo.hidden=!!v2Active;
    map.style.cursor=v2Active?'default':'crosshair';
    heading(tr('Постройки и файлы','Buildings and files'));
    const library = field(
      tr('Мои постройки', 'My buildings'),
      'Library',
      'none',
      { none: tr('Стандартный дом', 'Default house'), ...Object.fromEntries(modules.map((m, i) => [i, m.name])) },
      true
    );
    btn(tr('Сохранить здание', 'Save building'), () => {
      try {
        const bounds = plan.bounds(state.blocks);
        if (!bounds || bounds.size.some((a) => a > 65))
          throw Error(tr('Откройте здание до 65 блоков по оси', 'Open a building up to 65 blocks per axis'));
        const blocks = state.blocks.map(({ id, cell, rot, half }) => [
          ...cell.map((v, i) => v - bounds.min[i] - (i === 1 ? -1 : Math.floor(bounds.size[i] / 2))),
          id,
          rot || 0,
          half || 'bottom'
        ]);
        const item = {
          name: tr('Здание ', 'Building ') + (modules.length + 1) + ' · ' + bounds.size.join('×'),
          blocks
        };
        localStorage.setItem(storage, JSON.stringify([...modules, item]));
        modules.push(item);
        library.add(new Option(item.name, modules.length - 1));
        library.value = modules.length - 1;
        msg.textContent = tr('Выберите кисть «Дом» и отметьте место.', 'Choose House and mark a position.');
      } catch (e) {
        msg.textContent = e.message;
      }
    }).disabled = !state.blocks.length;
    if(mode) btn(tr('Очистить план', 'Clear plan'), () => {
      remember();
      mode.value='exact';syncMode();
      pixels.fill('0');
      custom = [];
      draw();
    });
    btn(tr('Сохранить план в файл', 'Save plan to file'), async () => {
      try {
        const isV2 = !!v2Active;
        const data = isV2
          ? {
              type: city.typeV2,
              schemaVersion: planV2.SCHEMA_VERSION,
              generatorVersion: planV2.GENERATOR_VERSION,
              catalogVersion: planV2.CATALOG_VERSION,
              name: state.cityV2?.meta?.name || 'City',
              plan: read(),
              spawnMeta: town?.spawnMeta || null
            }
          : { type: city.type, name: 'City', city: read() };
        const bytes = Array.from(new TextEncoder().encode(JSON.stringify(data)));
        if (await window.__TAURI__.core.invoke('save_schembuild', { format: isV2 ? 'city-v2' : 'city', bytes }))
          msg.textContent = t('saved');
      } catch (e) {
        msg.textContent = e.message || String(e);
      }
    }).classList.add('wide');
    if (v2Active && planV2) {
      btn(tr('2D-генплан', '2D Masterplan'), () => {
        const mp = planV2.compileMasterplan(read());
        if (!mp.ok) {
          msg.textContent = mp.errors.map((e) => e.reason).join('; ');
          return;
        }
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, 384, 384);
          ctx.drawImage(img, 0, 0, 384, 384);
        };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(planV2.renderMasterplanSvg(mp, 384));
        msg.textContent = tr(
          `Генплан v2: участков ${mp.parcels.length}, зданий ${mp.buildings.length}, дорог ${mp.routes.length}, дубликатов ${Math.round(mp.duplicateRatio * 100)}%.`,
          `Masterplan v2: ${mp.parcels.length} parcels, ${mp.buildings.length} buildings, ${mp.routes.length} routes, ${Math.round(mp.duplicateRatio * 100)}% duplicates.`
        );
      });
    }
    if (town) {
      btn(tr('Вид со спавна', 'View from spawn'), () => {
        dialog.close();
        view?.viewFromSpawn(town.spawn, town.spawnTarget);
      });
    }
    if (town && !town.isV2 && city.repairCopy) {
      btn(tr('Исправить в копии', 'Repair in copy'), () => {
        try {
          const { world: fixed, repair } = city.repairCopy(town);
          fixed.parts = city.overview(fixed, null, {tiles: atlas.cityTiles});
          preparedTown = prepareWorld(fixed);
          change({ blocks: [], steps: [], city: fixed.p }, false);
          msg.textContent = tr(
            `Исправлено в копии: ${repair.changesCount} блоков (осталось брешей: ${repair.after.breaches.length}).`,
            `Repaired copy: ${repair.changesCount} blocks (remaining breaches: ${repair.after.breaches.length}).`
          );
          dialog.close();
        } catch (e) {
          msg.textContent = e.message;
        }
      });
    }
    for (const [i, issue] of (town?.issues || []).entries()) {
      btn(tr('Проблема ', 'Issue ') + (i + 1) + ' · ' + issue.code + ' · ' + issue.zoneId, () => {
        dialog.close();
        view?.focusPoint(issue.x, issue.y, issue.z, 420);
        status(issue.code + ' @ ' + [issue.x,issue.y,issue.z].join(', ') + ' · ' + issue.suggestion);
      }).classList.add('wide');
    }
    if (area && town)
      btn(tr('Применить стиль к выделению', 'Restyle selected district'), async () => {
        try {
          await applyCity({ steps: ['city ' + JSON.stringify({ theme: theme.value })] }, '');
          dialog.close();
        } catch (e) {
          msg.textContent = e.message;
        }
      }).classList.add('wide');
    let preview, timer;
    function refresh(){
      if(v2Active) return;
      try {
        preview=city.generate(read(),undefined,{preview:true});
        info.textContent=preview.warnings.length
          ? tr('Конфликтов: ','Conflicts: ')+preview.warnings.length
          : preview.N+' × '+preview.N+' · '+preview.sites.length+tr(' уч.',' lots');
        info.title=preview.warnings.join('\n');
      } catch(err) {
        preview=null;
        info.textContent=String(err.message);
      }
      draw(false);
    }
    const draw = (update=true) => {
      if(update && !v2Active) {
        clearTimeout(timer);
        timer=setTimeout(refresh,130);
      }
      const N=preview?.N;
      for (let i = 0; i < 4096; i++) {
        let color=colors[pixels[i]];
        if (preview && pixels[i]==='0') {
          const x=Math.floor((i%64+0.5)*N/64), z=Math.floor((Math.floor(i/64)+0.5)*N/64);
          const k=z*N+x, h=preview.ground[k], m=preview.mask[k];
          const hue=theme.value==='desert'?39:season.value==='winter'?204:season.value==='autumn'?76:125;
          const light=24+Math.min(18,h*1.6)+((x*13+z*17)%7);
          color=m===1?'#245888':m===4?'#514338':
            'hsl('+hue+',24%,'+light+'%)';
        }
        ctx.fillStyle = color;
        ctx.fillRect((i % 64) * 6, Math.floor(i / 64) * 6, 6, 6);
      }
      if(preview) {
        const k=384/N;
        ctx.strokeStyle='#ffce86';
        for(const site of preview.sites)
          ctx.strokeRect(192+(site.x-site.a)*k,192+(site.z-site.a)*k,2*site.a*k,2*site.a*k);
      }
      ctx.fillStyle = '#ffffff18';
      for (let i = 0; i < 384; i += 48) {
        ctx.fillRect(i, 0, 1, 384);
        ctx.fillRect(0, i, 384, 1);
      }
      ctx.fillStyle = '#fff9';
      ctx.fillRect(185, 192, 15, 1);
      ctx.fillRect(192, 185, 1, 15);
      if (!preview && town && Number(size.value) === town.N) {
        ctx.strokeStyle = '#ffffff55';
        for (const s of town.sites) {
          const k = 384 / town.N;
          ctx.strokeRect(192 + (s.x - s.a) * k, 192 + (s.z - s.a) * k, 2 * s.a * k, 2 * s.a * k);
        }
      }
      for (const lot of custom) {
        ctx.fillStyle = '#ffbb77';
        ctx.fillRect(189 + (lot.x / size.value) * 384, 189 + (lot.z / size.value) * 384, 7, 7);
      }
      if (!preview && town?.spawn && Number(size.value) === town.N) {
        const k = 384 / town.N;
        const sx = 192 + town.spawn[0] * k, sz = 192 + town.spawn[2] * k;
        if (town.spawnTarget) {
          const tx = 192 + (town.spawnTarget.xz ? town.spawnTarget.xz[0] : town.spawnTarget.x) * k;
          const tz = 192 + (town.spawnTarget.xz ? town.spawnTarget.xz[1] : town.spawnTarget.z) * k;
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx, sz);
          ctx.lineTo(tx, tz);
          ctx.stroke();
        }
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(sx, sz, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const select = () =>
      sb('CityBrushes').replaceChildren(
        ...names.map((name, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn btn--secondary ui-focus';
          b.setAttribute('aria-pressed', String(brush === i));
          const dot = document.createElement('i');
          dot.style.setProperty('--swatch', colors[i]);
          b.append(dot, name);
          b.onclick = () => {
            brush = i;
            width.disabled=[4,6].includes(i);
            msg.textContent=[
              tr('Сотрите метку, чтобы вернуть автоматическую генерацию.','Erase marks to restore automatic generation.'),
              tr('Нарисуйте русло. Оно заменит автоматическую реку.','Draw a channel to replace the automatic river.'),
              tr('Закрасьте лесные участки. Ползунок «Лес» задаёт густоту.','Paint woodland. Forest controls tree density.'),
              tr('Проведите дорогу между участками.','Draw a road between lots.'),
              tr('Щёлкните для размещения дома. Метки заменяют автоматическую застройку.','Click to place houses instead of automatic buildings.'),
              tr('Закрасьте площадь. Для внутреннего двора сотрите середину.','Paint a plaza. Erase the middle to leave a courtyard.'),
              tr('Оставьте вокруг замка свободную территорию.','Leave room around the castle.'),
              tr('Закрасьте возвышенности.','Paint raised terrain.')
            ][i];
            select();
          };
          return b;
        })
      );
    select();
    width.disabled=true;
    fields.oninput=()=>draw();
    fields.onchange=()=>draw();
    function dab(e) {
      const bounds = map.getBoundingClientRect(),
        x = Math.floor(((e.clientX - bounds.left) * 64) / bounds.width),
        z = Math.floor(((e.clientY - bounds.top) * 64) / bounds.height);
      if (x < 0 || x >= 64 || z < 0 || z >= 64) return;
      if (brush === 4 && library.value !== 'none') {
        if (!drag)
          custom.push({
            kind: 'custom',
            x: Math.floor(((x + 0.5) * size.value) / 64) - Math.floor(size.value / 2),
            z: Math.floor(((z + 0.5) * size.value) / 64) - Math.floor(size.value / 2),
            blocks: modules[library.value].blocks
          });
      } else {
        const [u, v] = drag || [x, z],
          steps = Math.max(1, Math.abs(u - x), Math.abs(v - z));
        const radius=width.disabled ? 0 : (+width.value-1)/2;
        for (let i=1;i<=steps;i++) {
          const X=Math.round(u+(x-u)*i/steps), Z=Math.round(v+(z-v)*i/steps);
          for(let j=-radius;j<=radius;j++) for(let k=-radius;k<=radius;k++){
            const a=X+j,b=Z+k;
            if(a>=0 && b>=0 && a<64 && b<64 && j*j+k*k<=(radius+0.4)**2)
              pixels[b*64+a]=String(brush);
          }
          if(!brush) custom=custom.filter(lot=>Math.hypot(
            Math.floor((lot.x+Math.floor(size.value/2))*64/size.value)-X,
            Math.floor((lot.z+Math.floor(size.value/2))*64/size.value)-Z)>radius+0.4);
        }
      }
      drag = [x, z];
      draw();
    }
    map.onpointerdown = (e) => {
      if(v2Active || e.button!==0 || !e.isPrimary)return;
      remember();
      if(autoSwitch){mode.value='exact';syncMode();autoSwitch=false;}
      map.setPointerCapture(e.pointerId);
      dab(e);
    };
    map.onpointermove = (e) => {
      if (drag && e.isPrimary && ![4,6].includes(brush)) dab(e);
    };
    map.onlostpointercapture = () => (drag = null);
    const read = () => {
      const sketch = pixels.some((v) => v !== '0') ? pixels.join('') : '';
      if (v2Active) {
        const spec = structuredClone(v2Active);
        if (+size.value !== prev.size) {
          spec.site.size = +size.value;
          const radius = Math.floor(spec.site.size / 2);
          spec.site.origin = [-radius, spec.site.minY, -radius];
        }
        if (+seed.value !== prev.seed) spec.meta.seed = +seed.value;
        if (season.value !== prev.season) spec.meta.season = season.value;
        if (theme.value !== prev.theme) {
          const style = theme.value === 'sakura' ? 'japanese' : theme.value;
          for (const b of spec.buildings) if (b.theme === spec.meta.theme) b.theme = style;
          spec.meta.theme = style;
        }
        spec.rules.sketch = sketch;
        const checked = planV2.validatePlan(spec);
        if (!checked.ok) throw Error(checked.errors.map(e => e.path + ': ' + e.reason).join('; '));
        return checked.plan;
      }
      return city.plan('', {
        ...prev,
        size: +size.value,
        layout: layout.value,
        theme: theme.value,
        season: season.value,
        river: river.value === 'yes',
        walls: walls.value === 'yes',
        seed: +seed.value,
        ...(enhanced || mode.value==="exact" || +forest.value!==100 || +relief.value!==100
          ? {landscape:1,exact:mode.value==="exact",forest:+forest.value/100,relief:+relief.value/100} : {}),
        density:+density.value/100,
        lots: custom,
        sketch: pixels.some((v) => v !== '0') ? pixels.join('') : ''
      });
    };
    const generate = async (spec) => {
      try {
        sb('CityBuild').disabled = sb('CityChat').disabled = sb('CityImport').disabled = true;
        await createCity(spec);
        dialog.close();
      } catch (e) {
        msg.textContent = e.message;
      } finally {
        sb('CityBuild').disabled = sb('CityChat').disabled = sb('CityImport').disabled = false;
      }
    };
    sb('CityFile').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        if (file.size > 16 * 1024 * 1024) throw Error('16 MiB');
        const data = JSON.parse(await file.text());
        if (data.type === city.typeV2) {
          await generate(data.plan || data.city);
        } else if (data.type === city.type) {
          await generate(data.city);
        } else {
          throw Error(t('unsupported'));
        }
      } catch (e) {
        msg.textContent = e.message;
      } finally {
        e.target.value = '';
      }
    };
    sb('CityImport').onclick = () => sb('CityFile').click();
    sb('CityChat').onclick = () => {
      if (!form.reportValidity()) return;
      try {
        normalScale = scale.value === 'normal';
        draftPlan = normalScale ? null : read();
        version++;
        dirty = true;
        save();
        sb('CityOpen').setAttribute('aria-pressed', String(!!draftPlan));
        dialog.close();
        const prompt = $('texgenAiPrompt');
        if (!prompt.value && draftPlan) {
          prompt.value = tr('Построй по моему плану. ', 'Build from my plan. ');
          prompt.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (!prompt.getClientRects().length) $('texgenAiToggle').click();
        prompt.focus();
      } catch (e) {
        msg.textContent = e.message;
      }
    };
    sb('CityClose').onclick = () => dialog.close();
    dialog.onclose = () => { clearTimeout(timer); cityJob?.(); };
    if(v2Active) draw(false);
    else refresh();
    form.onsubmit = (e) => {
      e.preventDefault();
      try {
        generate(read());
      } catch (err) {
        msg.textContent = err.message;
      }
    };
    if(!dialog.open) dialog.showModal();
    fields.scrollTop=dialog.querySelector('.dialog-body').scrollTop=0;
  }
  sb('CityOpen').onclick = openCity;
  function renderExampleMenu() {
    const menu = sb('ExampleMenu');
    if (!menu) return;
    const names = t('presets');
    menu.replaceChildren(
      ...(plannerEnabled ? [...names, cityTitle()] : names).map((label, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'slot-menu__item ui-focus';
        btn.textContent = label;
        btn.onclick = () => {
          menu.hidePopover();
          if (idx === names.length) openCity();
          else loadExampleAt(idx);
        };
        return btn;
      })
    );
  }
  function renderHelpPopover() {
    const pop = sb('HelpPopover');
    if (!pop) return;
    const listWrap = document.createElement('div');
    listWrap.className = 'schem-help-list';
    for (const [k, desc] of t('helpItems')) {
      const row = document.createElement('div');
      row.className = 'schem-help-row';
      const kbd = document.createElement('kbd');
      kbd.textContent = k;
      const span = document.createElement('span');
      span.textContent = desc;
      row.append(kbd, span);
      listWrap.append(row);
    }
    pop.replaceChildren(listWrap);
  }
  sb('FlyCam').onclick = () => view?.toggleFlight();
  const field = 'input, textarea, select, dialog, [contenteditable], .texgen-ai';
  document.addEventListener('focusin', (e) => {
    if (active() && e.target.closest(field)) view?.stopMotion();
  });
  window.addEventListener('blur', () => view?.stopMotion());
  window.addEventListener('burnstudio:scene-prefs', () => {
    keys = prefs.load().hotkeys;
    if (active()) {
      view?.stopMotion();
      hint();
    }
  });
  document.addEventListener('keyup', (e) => {
    view?.keyUp(e.code);
    if (e.key === 'Shift') view?.setShift(e.shiftKey);
  });
  document.addEventListener('keydown', (e) => {
    if (
      !active() ||
      root.inert ||
      !view ||
      e.isComposing ||
      e.defaultPrevented ||
      e.target.closest(field) ||
      document.querySelector('dialog[open]')
    )
      return;
    if (e.ctrlKey && ['KeyY', 'KeyZ'].includes(e.code)) {
      e.preventDefault();
      if (e.shiftKey || e.code === 'KeyY') redo();
      else undo();
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Shift') view.setShift(true);
    const matches = (action) => prefs.matchKey(e.code, keys[action]);
    const angle = /^(?:Digit|Numpad)([137])$/.exec(e.code);
    if (!bar.hidden && /^Digit[1-9]$/.test(e.code)) {
      e.preventDefault();
      const index = Number(e.code.at(-1)) - 1;
      if (!e.repeat) choose(slots[index], index);
      return;
    }
    if (e.key === 'Escape') {
      if (!view.releaseLook()) setArea(null);
    } else if (matches('flyToggle')) {
      if (!e.repeat) view.toggleFlight();
    } else if (view.moveKey(e.code, keys)) {
      e.preventDefault();
      return;
    } else if (matches('frameTool')) selectTool('orbit');
    else if (matches('focusSelected')) view.fit();
    else if (angle) view.fit({ 1: 'front', 3: 'right', 7: 'top' }[angle[1]]);
    else return;
    e.preventDefault();
  });
  let lastModern = 'litematic';
  function warning() {
    const format = sb('Format').value;
    sb('Usage').textContent = t('use_' + format);
    const vol = town?.bounds || window.SchemBuildExport.volume(state.blocks, atlas.defs);
    const types = town?.bounds.types || new Set(state.blocks.map((b) => b.id)).size;
    if (sb('ExportSummary')) {
      sb('ExportSummary').textContent =
        vol.size.join(' × ') +
        ' · ' +
        vol.count +
        ' ' +
        t('count') +
        ' · ' +
        types +
        ' ' +
        t('types') +
        ' · Java 1.20.1 (3465)';
    }
    const size = format === 'nbt' ? vol.size : null;
    const tooLarge = size?.some((v) => v > 48);
    const largeVolume = town && vol.size.reduce((a, b) => a * b) > 24000000 && !['schem', 'schem3'].includes(format);
    sb('Form').querySelector('[type=submit]').disabled = !!tooLarge || !!largeVolume;
    sb('Warning').textContent = largeVolume
      ? tr('Для этого объёма выберите WorldEdit', 'Choose WorldEdit for this volume')
      : tooLarge
        ? size.join(' × ') + ' · ' + t('tooLarge')
        : t(sb('Target').value);
    sb('WarningBox')?.classList.toggle('is-danger', !!tooLarge);
    for (const btn of document.querySelectorAll('[data-sb-format-btn]')) {
      const f = btn.dataset.sbFormatBtn;
      const isLeg = f === 'schematic';
      const legacy = sb('Target').value === 'legacy';
      btn.disabled = isLeg !== legacy;
      btn.setAttribute('aria-pressed', String(f === format));
    }
  }
  sb('Target').onchange = () => {
    const legacy = sb('Target').value === 'legacy';
    const select = sb('Format');
    for (const option of select.options) option.hidden = option.disabled = (option.value === 'schematic') !== legacy;
    select.value = legacy ? 'schematic' : lastModern;
    select.disabled = legacy;
    warning();
  };
  for (const btn of document.querySelectorAll('[data-sb-format-btn]')) {
    btn.addEventListener('click', () => {
      const f = btn.dataset.sbFormatBtn;
      if (f === 'schematic') {
        sb('Target').value = 'legacy';
        sb('Target').onchange();
      } else {
        if (sb('Target').value === 'legacy') {
          sb('Target').value = 'modern';
          sb('Target').onchange();
        }
        sb('Format').value = lastModern = f;
        warning();
      }
    });
  }
  sb('Export').onclick = () => {
    if (town) {
      lastModern = 'schem3';
      sb('Target').value = 'modern';
    }
    sb('Target').onchange();
    sb('Dialog').showModal();
  };
  sb('Cancel').onclick = () => sb('Dialog').close();
  sb('DialogClose')?.addEventListener('click', () => sb('Dialog').close());
  sb('Format').onchange = () => {
    lastModern = sb('Format').value;
    warning();
  };
  sb('Form').onsubmit = async (e) => {
    e.preventDefault();
    const format = sb('Format').value,
      form = sb('Form');
    if (form.inert) return;
    form.inert = true;
    try {
      const { bytes } = await window.SchemBuildExport.encode(town || state.blocks, atlas.defs, format);
      if (!sb('Dialog').open) return;
      const saved = await window.__TAURI__.core.invoke('save_schembuild', { format, bytes: Array.from(bytes) });
      if (saved) {
        sb('Dialog').close();
        status(t('saved'));
      }
    } catch (error) {
      sb('Warning').textContent = t('error') + ' · ' + String(error);
    } finally {
      form.inert = false;
    }
  };
  function localize() {
    for (const node of document.querySelectorAll('[data-sb]')) node.textContent = t(node.dataset.sb);
    for (const node of document.querySelectorAll('[data-sb-label]')) {
      node.title = t(node.dataset.sbLabel);
      node.setAttribute('aria-label', node.title);
    }
    sb('Search').placeholder = t('search');
    for (const button of document.querySelectorAll('[data-sb-tool]'))
      button.title = t(button.dataset.sbTool === 'orbit' ? 'hint' : button.dataset.sbTool + 'Hint');
    categories();
    drawHotbar();
    renderExampleMenu();
    renderHelpPopover();
    if (active()) {
      filter();
      sync();
      if (sb('Dialog').open) warning();
    }
  }
  async function load() {
    if (loading || view) return;
    loading = true;
    notice.hidden = false;
    notice.querySelector('span').textContent = t('loading');
    notice.querySelector('button').hidden = true;
    try {
      atlas = await tools.load('vanilla');
      // Fluids use a game shader, so Java clients usually ship no standalone model.
      for (const [id, proxy, en, ru] of [
        ['water', 'light_blue_stained_glass', 'Water', 'Вода'],
        ['lava', 'magma_block', 'Lava', 'Лава']
      ]) {
        if (atlas.defs.has(id) || !atlas.defs.has(proxy)) continue;
        const material = atlas.materials.find((b) => b.id === proxy);
        atlas.defs.set(id, atlas.defs.get(proxy));
        atlas.materials.push({ ...material, id, en, ru, search: id + ' ' + ru.toLowerCase() });
      }
      if (!writeProject) return;
      if (cityMaterials) cityMaterials.installAtlas(atlas);
      atlas.cityTiles = window.SchemBuildView.tileTable(atlas);
      similar = window.SchemBuildPalette.create(atlas);
      if (Number.isInteger(state.presetIndex) && !state.blocks.length && plan.examples[state.presetIndex]) {
        const steps = plan.examples[state.presetIndex];
        state = { blocks: plan.build(steps, [], 1, { similar }), steps, example: true };
        dirty = true;
      }
      validate(state.blocks);
      restoreCatalog();
      view = window.SchemBuildView.create(
        sb('Canvas'),
        atlas,
        pick,
        hover,
        (enabled, look, multiplier) => {
          flight = enabled;
          looking = look;
          speed = multiplier;
          hint();
        },
        markTool,
        setArea
      );
      drawHotbar();
      filter();
      render(true);
      view.setMode(mode);
      notice.hidden = true;
    } catch (error) {
      console.error('SchemBuild', error);
      notice.querySelector('span').textContent = t('failed') + ' ' + String(error.message || error);
      notice.querySelector('button').hidden = false;
    } finally {
      loading = false;
    }
  }
  notice.querySelector('button').onclick = load;
  function show(data, write) {
    unload();
    writeProject = write;
    const { hotbar, preview, draftPlan: savedPlan, ...build } = data;
    draftPlan = savedPlan || null;
    if (savedPlan && build.completedStage === 'hydrology') {
      delete build.completedStage;
      queueMicrotask(() => {
        if (plannerEnabled && draftPlan === savedPlan) status(tr('План восстановлен. Откройте «План» → «Построить».','Plan recovered. Open Plan → Build.'));
      });
    }
    state = build;
    slots = defaults.map((id, i) => hotbar?.[i] || id);
    selectedSlot = -1;
    occupied = new Map();
    mode = 'orbit';
    keys = prefs.load().hotkeys;
    sb('Search').value = '';
    sb('Category').value = 'all';
    sb('Rotation').value = '0';
    sb('Half').setAttribute('aria-pressed', 'false');
    status();
    localize();
    if (view) {
      if (Number.isInteger(state.presetIndex) && !state.blocks.length && plan.examples[state.presetIndex]) {
        const steps = plan.examples[state.presetIndex];
        state = { blocks: plan.build(steps, [], 1, { similar }), steps, example: true };
        dirty = true;
      }
      render(true);
      view.setMode(mode);
    } else load();
    if (!preview && state.blocks.length) dirty = true;
  }
  function unload() {
    cityJob?.();
    town = null;
    preparedTown = null;
    draftPlan = null;
    normalScale = false;
    clearTimeout(saveTimer);
    view?.toggleFlight(false);
    area = null;
    pickingSecond = false;
    view?.setSelection(null);
    writeProject = null;
    dirty = false;
    pending = Promise.resolve(true);
    past.length = future.length = 0;
    version++;
    window.BurnStudioTexGenAI.closeProject();
  }
  window.SchemBuild = {
    show,
    unload,
    flush,
    legacy() {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : null;
    },
    reportProjectError() {
      status(t('failed'));
    },
    localize,
    undo,
    redo,
    context,
    dimensions: () => town?.bounds.size || plan.bounds(state.blocks)?.size || [],
    applyCity,
    connectSource() {
      if (normalScale && town) return;
      if (draftPlan ? draftPlan.type === city.typeV2 : state.cityV2)
        return {
          type: city.typeV2,
          schemaVersion: planV2.SCHEMA_VERSION,
          generatorVersion: planV2.GENERATOR_VERSION,
          catalogVersion: planV2.CATALOG_VERSION,
          name: 'BurnStudio',
          plan: draftPlan?.type === city.typeV2 ? draftPlan : state.cityV2
        };
      if (draftPlan || state.city) return { type: city.type, name: 'BurnStudio', city: draftPlan || state.city };
      if (!state.blocks.length) return;
      return {
        type: 'burnstudio-schembuild-v1',
        name: 'BurnStudio',
        blocks: structuredClone(state.blocks),
        steps: state.steps.length ? state.steps.slice(-180) : ['solid all']
      };
    },
    connectScope() {
      if (normalScale) return { scale: 'normal' };
      if (town || draftPlan) return { city: true, cityV2: draftPlan ? draftPlan.type===city.typeV2 : !!town?.isV2, district: area && { min: area.min, max: area.max } };
      if (!area) return;
      return area.members
        ? { connected: [...area.members][0].split(',').map(Number) }
        : { selection: { min: area.min, max: area.max } };
    },
    applyConnected(project, check) {
      if (project.type === city.typeV2) {
        return createCity(project.plan || project.city, check);
      }
      if (project.type === city.type) {
        if (area && state.city)
          return applyCity(
            { steps: ['city ' + JSON.stringify({ theme: project.city.patches?.at(-1)?.theme || project.city.theme })] },
            '',
            check
          );
        return createCity(project.city, check);
      }
      if (
        project.type !== 'burnstudio-schembuild-v1' ||
        !project.blocks?.length ||
        !Array.isArray(project.steps) ||
        project.steps.some((line) => typeof line !== 'string')
      )
        throw Error(t('unsupported'));
      const blocks = project.blocks.map(({ id, cell, rot, half }) => {
        if (
          !Array.isArray(cell) ||
          cell.length !== 3 ||
          !cell.every(Number.isInteger) ||
          (half !== undefined && !['top', 'bottom'].includes(half))
        )
          throw Error(t('unsupported'));
        return { id, cell, rot, ...(half && { half }) };
      });
      validate(blocks);
      let result = blocks;
      if (area) {
        const scope = region.partition(state.blocks, atlas.defs, area);
        const next = region.partition(blocks, atlas.defs, area);
        const signature = (list) =>
          list
            .map((b) => [b.id, ...b.cell, b.rot, b.half].join('/'))
            .sort()
            .join(';');
        if (signature(scope.fixed) !== signature(next.fixed)) throw Error(t('overlap'));
        result = region.merge(scope, next.editable, atlas.defs);
      }
      check();
      change({ blocks: result, steps: project.steps }, !area);
    },
    selection: () => !!area,
    selectionBounds: () => (area ? region.dimensions(area) : null),
    clearSelection: () => setArea(null),
    picking: () => mode === 'select',
    buildPreset: (steps) => (similar ? { blocks: plan.build(steps, [], 1, { similar }), steps, example: true } : null),
    baseImage: () =>
      (state.blocks.length || town) && view ? { kind: 'buildBase', name: t('base'), src: view.snapshot() } : null,
    apply,
    viewFromSpawn: () => town && view?.viewFromSpawn(town.spawn, town.spawnTarget),
    focusPoint: (x, y, z, d) => view?.focusPoint(x, y, z, d),
    getWorld: () => town,
    starters,
    t,
    ready: () => !!view && active() && !root.inert,
    revision: () => version
  };
})();
