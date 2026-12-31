/* BurnStudio Launcher Controller */
(function () {
  'use strict';

  var tauri = window.__TAURI__ || null;
  var isTauri = Boolean(tauri && tauri.core && typeof tauri.core.invoke === 'function');

  var state = {
    slots: [],
    settings: { language: 'en', font: 'outfit', minimizeOnLaunch: false },
    viewMode: 'grid'
  };

  var PREVIEW_STORAGE_KEY = 'burncraft_launcher_preview_v2';
  var SCENE_SLOT = 'slot-01';
  var TEXGEN_SLOT = 'slot-02';
  var BB_SLOT = 'slot-04';
  var SCHEM_SLOT = 'slot-03';
  function isBuiltIn(slot) { return [SCENE_SLOT, TEXGEN_SLOT, SCHEM_SLOT, BB_SLOT].includes(slot.id); }
  var sceneEditor;
  var sceneLibrary;
  var activeScene;
  var sceneLauncher;
  var listeningHotkey = null;

  var HOTKEY_GROUPS = [
    {
      titleKey: 'settingHotkeysToolsGroup',
      items: [
        ['rotateTool', 'hotkeyRotateTool'],
        ['moveTool', 'hotkeyMoveTool'],
        ['scaleTool', 'hotkeyScaleTool'],
        ['frameTool', 'hotkeyFrameTool'],
        ['viewToggle', 'hotkeyViewToggle'],
        ['focusSelected', 'hotkeyFocusSelected'],
        ['flyToggle', 'hotkeyFlyToggle']
      ]
    },
    {
      titleKey: 'settingHotkeysFlyGroup',
      items: [
        ['flyForward', 'hotkeyFlyForward'],
        ['flyBackward', 'hotkeyFlyBackward'],
        ['flyLeft', 'hotkeyFlyLeft'],
        ['flyRight', 'hotkeyFlyRight'],
        ['flyUp', 'hotkeyFlyUp'],
        ['flyDown', 'hotkeyFlyDown']
      ]
    }
  ];

  function renderHotkeySettings() {
    var titleEl = $('settingHotkeysTitle');
    var hintEl = $('settingHotkeysHint');
    var grid = $('settingHotkeysGrid');
    var prefsApi = window.BurnStudioScenePrefs;
    if (!titleEl || !hintEl || !grid || !prefsApi) return;

    titleEl.textContent = t('settingHotkeysTitle');
    hintEl.textContent = t('settingHotkeysHint');
    var resetHotkeysBtn = $('settingResetHotkeys');
    if (resetHotkeysBtn) resetHotkeysBtn.textContent = t('settingResetHotkeys');
    var resetSceneBtn = $('settingResetSceneDefaults');
    if (resetSceneBtn) resetSceneBtn.textContent = t('settingResetScene');

    var stored = prefsApi.load();
    var hotkeys = Object.assign({}, prefsApi.defaultHotkeys, stored.hotkeys || {});
    grid.innerHTML = '';

    HOTKEY_GROUPS.forEach(function (group) {
      var box = document.createElement('div');
      box.className = 'settings-hotkey-group';

      var head = document.createElement('div');
      head.className = 'settings-hotkey-group__title';
      head.textContent = t(group.titleKey);
      box.appendChild(head);

      var list = document.createElement('div');
      list.className = 'settings-hotkey-list';

      group.items.forEach(function (pair) {
        var action = pair[0];
        var labelKey = pair[1];
        var row = document.createElement('div');
        row.className = 'settings-hotkey-row';

        var lbl = document.createElement('span');
        lbl.className = 'settings-hotkey-label';
        lbl.textContent = t(labelKey);

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'settings-hotkey-btn ui-press ui-press--on-dark ui-focus';
        btn.dataset.hotkeyAction = action;
        if (listeningHotkey === action) {
          btn.classList.add('is-listening');
          btn.textContent = t('settingHotkeyListening');
        } else {
          btn.textContent = prefsApi.formatKey(hotkeys[action]);
        }

        row.appendChild(lbl);
        row.appendChild(btn);
        list.appendChild(row);
      });

      box.appendChild(list);
      grid.appendChild(box);
    });
  }

  function defaultPreviewState() {
    return {
      slots: [
        { id: 'slot-01', index: 1, accent: 'ember', name: 'X', description: 'X', status: 'empty' },
        { id: 'slot-02', index: 2, accent: 'gold', name: 'X', description: 'X', status: 'empty' },
        { id: 'slot-04', index: 4, accent: 'blue', name: 'BBenchGen', status: 'ready' },
        { id: 'slot-03', index: 3, accent: 'crimson', name: 'X', description: 'X', status: 'empty' }
      ],
      settings: { language: 'en', font: 'outfit', minimizeOnLaunch: false }
    };
  }

  function loadPreview() {
    try {
      var raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.slots) && parsed.slots.length > 0) return parsed;
      }
    } catch (_) {}
    var d = defaultPreviewState();
    savePreview(d);
    return d;
  }

  function savePreview(data) {
    try {
      localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify({
        slots: data.slots,
        settings: data.settings
      }));
    } catch (_) {}
  }

  function t(key, vars) {
    var lang = state.settings.language === 'ru' ? 'ru' : 'en';
    var dict = window.BurnStudioI18n[lang] || window.BurnStudioI18n.en;
    var str = dict[key] || window.BurnStudioI18n.en[key] || key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return str;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function $(id) {
    return document.getElementById(id);
  }

  function setStatus(msg) {
    $('footerStatus').textContent = msg;
  }

  function applyDefaultStatus() {
    setStatus('BURNSTUDIO v' + window.BurnStudioRelease.version);
  }

  async function backendGetState() {
    if (isTauri) {
      return await tauri.core.invoke('get_state');
    }
    return loadPreview();
  }

  async function backendSaveSettings(settings) {
    if (isTauri) {
      return await tauri.core.invoke('save_settings', { settings: settings });
    }
    var cur = loadPreview();
    cur.settings = Object.assign({}, cur.settings, settings);
    savePreview(cur);
    return cur;
  }

  function normalizeFont(font) {
    return ['outfit', 'bahnschrift', 'segoe', 'mono'].includes(font) ? font : 'outfit';
  }

  function applyBackendState(data, keepStatus) {
    state.settings = Object.assign({ language: 'en', font: 'outfit', minimizeOnLaunch: false }, data.settings || {});
    state.settings.font = normalizeFont(state.settings.font);
    state.slots = (data.slots || defaultPreviewState().slots).slice();
    var moduleNames = {
      [SCENE_SLOT]: ['Scene Creator', 'sceneDescription', 'tagScene', 'formatsScene'],
      [TEXGEN_SLOT]: ['TexGen', 'texgenDescription', 'tagTexgen', 'formatsTexgen'],
      [BB_SLOT]: ['BBenchGen','bbDescription','tagBB','formatsBB'],
      [SCHEM_SLOT]: ['SchemBuild', 'schembuildDescription', 'tagSchem', 'formatsSchem']
    };
    defaultPreviewState().slots.filter(isBuiltIn).forEach(function (slot) {
      var index = state.slots.findIndex(function (candidate) { return candidate.id === slot.id; });
      var [name, description, tagKey, formatsKey] = moduleNames[slot.id];
      var builtIn = Object.assign({}, slot, { name, description: t(description), tagKey, formatsKey, status: 'ready' });
      if (index === -1) state.slots.push(builtIn);
      else state.slots[index] = builtIn;
    });
    document.documentElement.lang = state.settings.language === 'ru' ? 'ru' : 'en';
    document.documentElement.dataset.font = normalizeFont(state.settings.font);
    renderAll();
    refreshActiveScreenLocale();
    if (!keepStatus) {
      applyDefaultStatus();
    }
  }

  function sortedSlots() {
    return state.slots.slice().sort(function (a, b) {
      return a.index - b.index;
    });
  }

  var currentScreen = 'launcher';
  function refreshActiveScreenLocale() {
    var lang = document.documentElement.lang === 'ru' ? 'ru' : 'en';
    var strings = window.BurnStudioSceneI18n?.[lang];
    if (strings && $('sceneBackLabel')) {
      $('sceneBackLabel').textContent = currentScreen === 'editor' ? strings.sceneLibrary : strings.back;
    }
    if (sceneEditor?.localize) sceneEditor.localize();
    else if (strings) {
      document.querySelectorAll('[data-scene-text]').forEach(function (node) { node.textContent = strings[node.dataset.sceneText] || node.textContent; });
      document.querySelectorAll('[data-scene-label]').forEach(function (node) { node.setAttribute('aria-label', strings[node.dataset.sceneLabel] || node.getAttribute('aria-label') || ''); });
      document.querySelectorAll('[data-scene-title]').forEach(function (node) { node.title = strings[node.dataset.sceneTitle] || node.title; });
      document.querySelectorAll('[data-scene-placeholder]').forEach(function (node) { node.setAttribute('placeholder', strings[node.dataset.scenePlaceholder] || ''); });
    }
    sceneLibrary?.updatePicker();
    window.BurnStudioTexGenProjects?.localize?.();
    window.BurnStudioTexGen?.localize?.();
    window.BurnStudioTexGenAI?.localize?.();
    window.SchemBuild?.localize();
    window.BBenchGen?.localize();
  }

  function showSceneScreen(screen, projectName) {
    currentScreen = screen;
    if (screen === 'launcher') window.BurnStudioRecent.refresh();
    var open = screen !== 'launcher';
    var editing = screen === 'editor';
    var bb = screen === 'bb' || screen === 'bb-library';
    var texgen = bb || screen === 'texgen' || screen === 'texgen-library';
    var schem = screen === 'schembuild' || screen === 'schembuild-library';
    var strings = window.BurnStudioSceneI18n[document.documentElement.lang === 'ru' ? 'ru' : 'en'];
    $('sceneTitle').hidden = !open;
    $('sceneHeaderActions').hidden = !open || texgen || schem;
    $('texgenHeaderActions').hidden = !texgen && !schem;
    if ($('texgenSave')) $('texgenSave').hidden = screen !== 'texgen';
    if ($('schemExport')) $('schemExport').hidden = screen !== 'schembuild';
    ['launcherTitle', 'launcherMain', 'launcherFooter'].forEach(function (id) { $(id).hidden = open; });
    document.querySelectorAll('[data-launcher-chrome]').forEach(function (node) { node.hidden = open; });
    document.querySelector('.app-shell').classList.toggle('is-editing', open);
    $('sceneLibrary').hidden = screen !== 'library';
    $('sceneEditor').hidden = !editing;
    $('bbExport').hidden = screen !== 'bb';
    if (screen !== 'bb') $('texgenGridLight').disabled = false;
    $('texgenEditor').classList.toggle('is-bb', screen === 'bb');
    $('texgenEditor').classList.toggle('is-schem', screen === 'schembuild');
    $('texgenEditor').hidden = screen !== 'bb' && screen !== 'texgen' && screen !== 'schembuild';
    $('sceneProjectSelect').hidden = schem;
    $('texgenLibrary').hidden = screen !== 'bb-library' && screen !== 'texgen-library' && screen !== 'schembuild-library';
    $('sceneExport').hidden = !editing;
    $('sceneBackLabel').textContent = editing ? strings.sceneLibrary : strings.back;
    $('workspaceIndex').textContent = bb ? '04' : schem ? '03' : texgen ? '02' : '01';
    $('workspaceIndex').classList.toggle('slot-index-badge--crimson', schem);
    $('workspaceIndex').classList.toggle('slot-index-badge--gold', texgen && !bb);
    $('workspaceIndex').classList.toggle('slot-index-badge--blue', bb);
    $('workspaceIndex').classList.toggle('slot-index-badge--ember', !texgen && !schem);
    $('sceneHeading').textContent = bb ? projectName || 'BBenchGen' : schem ? projectName || 'SchemBuild' : editing ? activeScene.name : texgen ? projectName || 'TexGen' : 'Scene Creator';
    $('sceneHeading').title = editing ? activeScene.name : projectName || '';
    document.title = open ? $('sceneHeading').textContent + ' · BurnStudio' : 'BurnStudio';
  }

  function openScene(card, data, save) {
    sceneEditor ??= window.BurnStudioScene.create();
    activeScene = card;
    showSceneScreen('editor');
    sceneEditor.show(data, save);
    window.BurnStudioTexGenAI.openScene(card.id, sceneEditor.ai);
    $('sceneHeading').focus();
  }

  function showSceneLibrary(focusId, action) {
    sceneLibrary ??= window.BurnStudioSceneLibrary.create(openScene, () => {
      if (currentScreen === 'library') return true;
      return currentScreen === 'editor' && saveBeforeExit();
    }, returnToSceneLibrary);
    showSceneScreen('library');
    $('sceneLibraryHeading').focus();
    return sceneLibrary.show(focusId, action);
  }

  async function returnToSceneLibrary(create) {
    if (!activeScene || !(await saveBeforeExit())) return;
    var id = activeScene.id;
    activeScene = null;
    showSceneLibrary(create ? undefined : id, create ? 'new' : undefined);
  }

  async function saveBeforeExit() {
    if (currentScreen === 'schembuild') return window.SchemBuild.flush();
    if (!$('texgenEditor').hidden) return window.BurnStudioTexGen.flush();
    if ($('sceneEditor').hidden) return true;
    if ($('sceneEditor').inert) return false;
    var exportDisabled = $('sceneExport').disabled;
    $('sceneEditor').inert = true;
    $('sceneBack').disabled = $('sceneExport').disabled = true;
    try {
      const saved = await sceneEditor.hide();
      if (saved) window.BurnStudioTexGenAI.closeProject();
      return saved;
    } finally {
      $('sceneEditor').inert = false;
      $('sceneBack').disabled = false;
      $('sceneExport').disabled = exportDisabled || !$('sceneRenderError').hidden;
    }
  }

  window.BurnStudioOpenCopy = async function (module, name, width, height) {
    const projects = window.BurnStudioTexGenProjects;
    if (activeScene) {
      if (!(await saveBeforeExit())) throw Error('busy');
      activeScene = null;
    } else if (currentScreen !== 'launcher' && currentScreen !== 'library' && !(await projects.leave())) {
      throw Error('busy');
    }
    const slot = {scenecreator: SCENE_SLOT, texgen: TEXGEN_SLOT, bbenchgen: BB_SLOT, schembuild: SCHEM_SLOT}[module];
    sceneLauncher = document.querySelector('[data-slot-id="' + slot + '"] .slot-card__primary-btn');
    window.BurnStudioRecent.launch(slot);
    if (module === 'scenecreator') {
      await showSceneLibrary();
      return sceneLibrary.createConnected(name);
    }
    await projects.show(showSceneScreen, module === 'bbenchgen' ? 'bb' : module === 'schembuild');
    return projects.createConnected(name, width, height);
  };

  function buildPrimaryButton(slot) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--primary ui-press ui-focus slot-card__primary-btn';
    var builtIn = isBuiltIn(slot);
    var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('width', '11');
    icon.setAttribute('height', '11');
    icon.setAttribute('viewBox', '0 0 12 12');
    icon.setAttribute('fill', 'currentColor');
    icon.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M3 2l7 4-7 4Z');
    icon.appendChild(path);
    var text = document.createElement('span');
    text.textContent = t('btnLaunch');
    btn.append(icon, text);
    if (builtIn) {
      btn.addEventListener('click', function () {
        window.BurnStudioRecent.launch(slot.id);
        sceneLauncher = btn;
        if (slot.id === BB_SLOT) {
          window.BurnStudioTexGenProjects.show(showSceneScreen, 'bb');
        } else if (slot.id === SCHEM_SLOT) {
          window.BurnStudioTexGenProjects.show(showSceneScreen, true);
        } else if (slot.id === TEXGEN_SLOT) {
          showSceneScreen('texgen-library');
          window.BurnStudioTexGenProjects.show(showSceneScreen);
        } else showSceneLibrary();
      });
    }
    return btn;
  }

  function buildFormatsList(slot) {
    var list = document.createElement('ul');
    list.className = 'slot-formats';
    var items = slot.formatsKey ? t(slot.formatsKey) : [];
    if (!Array.isArray(items)) return list;
    items.forEach(function (item) {
      var li = document.createElement('li');
      li.className = 'slot-format-chip';
      li.textContent = item;
      list.appendChild(li);
    });
    return list;
  }

  function renderGrid(list) {
    var grid = $('modulesGrid');
    grid.innerHTML = '';

    list.forEach(function (slot) {
      var card = document.createElement('article');
      card.className = 'slot-card';
      card.dataset.slotId = slot.id;

      var top = document.createElement('div');
      top.className = 'slot-card__top';

      var badge = document.createElement('span');
      badge.className = 'slot-index-badge slot-index-badge--' + slot.accent;
      badge.textContent = pad2(slot.index);
      top.appendChild(badge);

      var tag = document.createElement('span');
      tag.className = 'slot-card__meta-tag';
      tag.textContent = slot.tagKey ? t(slot.tagKey) : '';
      top.appendChild(tag);

      var body = document.createElement('div');
      body.className = 'slot-card__body';

      var title = document.createElement('h2');
      title.className = 'slot-card__title';
      title.textContent = slot.name;
      body.appendChild(title);

      var desc = document.createElement('p');
      desc.className = 'slot-card__desc';
      desc.textContent = slot.description;
      body.appendChild(desc);

      body.appendChild(buildFormatsList(slot));

      var actions = document.createElement('div');
      actions.className = 'slot-card__actions';
      actions.appendChild(buildPrimaryButton(slot));

      card.appendChild(top);
      var content = document.createElement('div');
      content.className = 'slot-card__content';
      content.appendChild(body);
      card.appendChild(content);
      card.appendChild(actions);
      grid.appendChild(card);
    });
    window.BurnStudioRecent.refresh();
  }

  function renderTable(list) {
    var tbody = $('modulesTableBody');
    tbody.innerHTML = '';

    list.forEach(function (slot) {
      var tr = document.createElement('tr');
      tr.dataset.slotId = slot.id;

      var tdIdx = document.createElement('td');
      var badge = document.createElement('span');
      badge.className = 'slot-index-badge slot-index-badge--' + slot.accent;
      badge.textContent = pad2(slot.index);
      tdIdx.appendChild(badge);

      var tdName = document.createElement('td');
      tdName.className = 'table-title';
      tdName.textContent = slot.name;

      var tdDesc = document.createElement('td');
      tdDesc.className = 'table-desc';
      tdDesc.textContent = slot.description;

      var tdTarget = document.createElement('td');
      tdTarget.className = 'table-target';
      var fmts = slot.formatsKey ? t(slot.formatsKey) : [];
      tdTarget.textContent = Array.isArray(fmts) ? fmts.join(' · ') : '';

      var tdAct = document.createElement('td');
      var actWrap = document.createElement('div');
      actWrap.className = 'table-actions';
      var prim = buildPrimaryButton(slot);
      prim.classList.remove('slot-card__primary-btn');
      actWrap.appendChild(prim);
      tdAct.appendChild(actWrap);

      tr.appendChild(tdIdx);
      tr.appendChild(tdName);
      tr.appendChild(tdDesc);
      tr.appendChild(tdTarget);
      tr.appendChild(tdAct);
      tbody.appendChild(tr);
    });
  }

  function renderTextChrome() {
    renderHotkeySettings();
    $('suitePill').textContent = t('suitePill');
    $('btnViewGrid').textContent = t('viewGrid');
    $('btnViewTable').textContent = t('viewTable');
    $('btnSettings').setAttribute('aria-label', t('settingsTitle'));
    $('btnSettings').title = t('settingsTitle');
    $('btnWinMin').setAttribute('aria-label', t('winMinimize'));
    $('btnWinMax').setAttribute('aria-label', t('winMaximize'));
    $('btnWinClose').setAttribute('aria-label', t('winClose'));

    $('sectionRailTitle').textContent = t('sectionTitle');

    $('thIndex').textContent = t('colIndex');
    $('thModule').textContent = t('colModule');
    $('thDesc').textContent = t('colDesc');
    $('thTarget').textContent = t('colTarget');
    $('thActions').textContent = t('colActions');

    $('settingsDialogTitle').textContent = t('dialogSettingsTitle');
    $('settingLanguageLabel').textContent = t('settingLanguage');
    $('settingLanguageHint').textContent = t('settingLanguageHint');
    $('settingFontLabel').textContent = t('settingFont');
    $('settingFontHint').textContent = t('settingFontHint');
    $('settingAppsTitle').textContent = t('settingAppsTitle');
    $('settingResetSceneDefaults').textContent = t('settingResetDefaults');
    $('settingMatchCamLensLabel').textContent = t('settingMatchCamLens');
    $('settingMatchCamLensHint').textContent = t('settingMatchCamLensHint');
    $('settingBaseCamLabel').textContent = t('settingBaseCam');
    $('settingBaseCamHint').textContent = t('settingBaseCamHint');
    $('settingCamYawLbl').textContent = t('settingCamYawShort');
    $('settingCamPitchLbl').textContent = t('settingCamPitchShort');
    $('settingCamDistLbl').textContent = t('settingCamDistShort');
    $('settingCamFovLbl').textContent = t('settingCamFovShort');
    $('settingCamProjLbl').textContent = t('settingProjection');
    $('settingCamProjPersp').textContent = t('settingProjPersp');
    $('settingCamProjOrtho').textContent = t('settingProjOrtho');
    $('settingCamProj').setAttribute('aria-label', t('settingProjection'));
    $('settingViewportLabel').textContent = t('settingViewport');
    $('settingViewportFovLbl').textContent = t('settingCamFovShort');
    $('settingViewportProj').setAttribute('aria-label', t('settingProjection'));
    $('settingViewportProjPersp').textContent = t('settingProjPersp');
    $('settingViewportProjOrtho').textContent = t('settingProjOrtho');
    $('settingDefaultModelLabel').textContent = t('settingDefaultModel');
    $('settingModelClassic').textContent = t('settingModelClassic');
    $('settingModelSlim').textContent = t('settingModelSlim');
    $('settingDefaultSkinLabel').textContent = t('settingDefaultSkin');
    $('settingHeavyModelsLabel').textContent = t('settingHeavyModels');
    $('settingHeavyModelsHint').textContent = t('settingHeavyModelsHint');
    $('settingDefaultSkinBtn').textContent = t('settingChoosePng');
    $('settingDefaultSkinReset').textContent = t('settingResetDefaults');
    window.BurnStudioUpdates.localize();
    $('btnCloseSettings').textContent = t('btnDone');
  }

  function renderAll() {
    renderTextChrome();

    $('btnViewGrid').setAttribute('aria-pressed', state.viewMode === 'grid' ? 'true' : 'false');
    $('btnViewTable').setAttribute('aria-pressed', state.viewMode === 'table' ? 'true' : 'false');

    var visible = sortedSlots();
    $('sectionRailCount').textContent = visible.length === 1
      ? t('slotCountOne')
      : t('slotCountMany', { n: visible.length });

    var grid = $('modulesGrid');
    var tableWrap = $('tableWrap');

    if (state.viewMode === 'table') {
      grid.hidden = true;
      tableWrap.hidden = false;
      renderTable(visible);
      window.BurnStudioRecent.markSection();
    } else {
      tableWrap.hidden = true;
      grid.hidden = false;
      renderGrid(visible);
    }
  }

  var scenePrefs = window.BurnStudioScenePrefs;
  var settingsSkinPreviewRev = 0;

  function drawHeadPreview(canvas, img) {
    if (!canvas || !img) return;
    var ctx = canvas.getContext('2d');
    var s = (img.width || 64) / 64;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 8 * s, 8 * s, 8 * s, 8 * s, 0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 40 * s, 8 * s, 8 * s, 8 * s, 0, 0, canvas.width, canvas.height);
  }

  function syncScenePrefsUI() {
    var prefs = scenePrefs.load();
    $('settingMatchCamLens').checked = prefs.matchCamCopyLens;
    $('settingHeavyModels').checked = prefs.allowHeavyModels;
    $('settingCamYaw').value = String(prefs.cam.yaw);
    $('settingCamPitch').value = String(prefs.cam.pitch);
    $('settingCamDist').value = String(prefs.cam.distance);
    $('settingCamFov').value = String(prefs.cam.fov);
    $('settingCamProj').value = prefs.cam.ortho ? 'ortho' : 'persp';
    $('settingViewportFov').value = String(prefs.view.fov);
    $('settingViewportProj').value = prefs.view.ortho ? 'ortho' : 'persp';
    $('settingDefaultModel').value = prefs.defaultModel;
    $('settingDefaultSkinName').textContent = prefs.defaultSkin?.name || t('settingSkinBuiltin');
    $('settingDefaultSkinReset').hidden = !prefs.defaultSkin;

    var previewCanvas = $('settingDefaultSkinPreview');
    var rev = ++settingsSkinPreviewRev;
    if (prefs.defaultSkin?.dataUrl) {
      scenePrefs.decodeImage(prefs.defaultSkin.dataUrl).then(function (bmp) {
        if (rev === settingsSkinPreviewRev) drawHeadPreview(previewCanvas, bmp);
        bmp.close();
      }).catch(function () {});
    } else if (window.BurnStudioSceneRenderer?.makeDefaultSkin) {
      drawHeadPreview(previewCanvas, window.BurnStudioSceneRenderer.makeDefaultSkin(prefs.defaultModel === 'slim'));
    }
  }

  function openSettingsDialog() {
    $('selectLanguage').value = state.settings.language;
    $('selectFont').value = normalizeFont(state.settings.font);
    $('settingSceneAppToggle').setAttribute('aria-expanded', 'false');
    $('settingSceneAppBody').hidden = true;
    $('settingSchemToggle').setAttribute('aria-expanded', 'false');
    $('settingSchemBody').hidden = true;
    $('settingBBToggle').setAttribute('aria-expanded', 'false');
    $('settingBBBody').hidden = true;
    syncScenePrefsUI();
    $('settingsDialog').showModal();
    $('selectLanguage').focus();
  }

  function switchView(mode) {
    if (state.viewMode === mode) return;
    var stage = $('catalogStage');
    stage.classList.add('is-switching');
    setTimeout(function () {
      state.viewMode = mode;
      renderAll();
      stage.classList.remove('is-switching');
    }, 90);
  }

  function wireInputContextMenu() {
    var menu = $('appInputMenu');
    if (!menu) return;
    var activeInput = null;
    var labels = {
      ru: { cut: 'Вырезать', copy: 'Копировать', paste: 'Вставить', selectAll: 'Выделить всё' },
      en: { cut: 'Cut', copy: 'Copy', paste: 'Paste', selectAll: 'Select all' }
    };
    var isEditableText = function (el) {
      if (!el) return false;
      if (el.tagName === 'TEXTAREA') return !el.disabled && !el.readOnly;
      if (el.tagName !== 'INPUT') return false;
      var bad = /^(checkbox|radio|range|color|file|button|submit|reset|hidden)$/i;
      return !bad.test(el.type || 'text') && !el.disabled;
    };
    document.addEventListener('contextmenu', function (event) {
      var target = event.target instanceof Element ? event.target.closest('input, textarea') : null;
      if (!isEditableText(target)) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      if (target.hasAttribute('data-no-autofill')) target.readOnly = false;
      activeInput = target;
      var lang = document.documentElement.lang === 'ru' ? 'ru' : 'en';
      var dict = labels[lang];
      var hasSel = (target.selectionEnd || 0) > (target.selectionStart || 0);
      var isSecret = target.type === 'password';
      menu.querySelectorAll('[data-app-input-cmd]').forEach(function (btn) {
        var cmd = btn.dataset.appInputCmd;
        btn.textContent = dict[cmd] || cmd;
        if (cmd === 'cut') btn.disabled = !hasSel || target.readOnly || isSecret;
        else if (cmd === 'copy') btn.disabled = !hasSel || isSecret;
        else if (cmd === 'paste') btn.disabled = target.readOnly;
        else btn.disabled = !target.value;
      });
      if (!menu.matches(':popover-open')) menu.showPopover();
      menu.style.left = Math.max(4, Math.min(event.clientX, document.documentElement.clientWidth - menu.offsetWidth - 4)) + 'px';
      menu.style.top = Math.max(4, Math.min(event.clientY, document.documentElement.clientHeight - menu.offsetHeight - 4)) + 'px';
    });
    menu.addEventListener('click', async function (event) {
      var btn = event.target instanceof Element ? event.target.closest('[data-app-input-cmd]') : null;
      if (!btn || !activeInput || btn.disabled) return;
      var target = activeInput;
      var cmd = btn.dataset.appInputCmd;
      menu.hidePopover();
      target.focus();
      var start = target.selectionStart ?? 0;
      var end = target.selectionEnd ?? 0;
      if (cmd === 'selectAll') {
        target.select();
        return;
      }
      if (cmd === 'copy' || cmd === 'cut') {
        var slice = target.value.slice(start, end);
        if (slice) navigator.clipboard?.writeText(slice).catch(function () {});
        if (cmd === 'cut' && !target.readOnly) {
          target.setRangeText('', start, end, 'start');
          target.dispatchEvent(new Event('input', { bubbles: true }));
        }
        return;
      }
      if (cmd === 'paste' && !target.readOnly) {
        try {
          var clip = await navigator.clipboard.readText();
          if (typeof clip === 'string') {
            target.setRangeText(clip, start, end, 'end');
            target.dispatchEvent(new Event('input', { bubbles: true }));
          }
        } catch (err) {}
      }
    });
  }

  function wireEvents() {
    window.BetterUI.init(document);
    wireInputContextMenu();
    $('sceneBack').addEventListener('click', function () {
      if (activeScene) return returnToSceneLibrary();
      showSceneScreen('launcher');
      sceneLauncher.focus();
    });
    $('texgenBack').addEventListener('click', async function () {
      if (currentScreen === 'bb' || currentScreen === 'texgen' || currentScreen === 'schembuild') return window.BurnStudioTexGenProjects.showLibrary();
      if (!(await window.BurnStudioTexGenProjects.leave())) return;
      showSceneScreen('launcher');
      sceneLauncher.focus();
    });

    if (isTauri && tauri.window) {
      document.body.classList.add('is-desktop');
      var appWin = tauri.window.getCurrentWindow();
      $('btnWinMin').addEventListener('click', function () { appWin.minimize(); });
      $('btnWinMax').addEventListener('click', function () { appWin.toggleMaximize(); });
      $('btnWinClose').addEventListener('click', function () { appWin.close(); });
      appWin.onCloseRequested(async function (event) {
        if (!(await saveBeforeExit())) event.preventDefault();
      });
    }

    $('btnViewGrid').addEventListener('click', function () { switchView('grid'); });
    $('btnViewTable').addEventListener('click', function () { switchView('table'); });

    $('btnSettings').addEventListener('click', openSettingsDialog);

    var settingsDialog = $('settingsDialog');
    $('btnCloseSettingsTop').addEventListener('click', function () { settingsDialog.close(); });
    $('btnCloseSettings').addEventListener('click', function () { settingsDialog.close(); });

    $('selectLanguage').addEventListener('change', e => setLanguage(e.target.value));

    $('selectFont').addEventListener('change', async function (e) {
      var data = await backendSaveSettings({
        language: state.settings.language,
        font: e.target.value,
        minimizeOnLaunch: state.settings.minimizeOnLaunch
      });
      applyBackendState(data, true);
    });

    var skinRevision = 0;
    var skinError = $('settingDefaultSkinError');
    function showScenePrefsError(key) {
      skinError.hidden = !key;
      skinError.textContent = key ? t(key) : '';
    }

    function updateScenePrefs(mutator) {
      var prefs = scenePrefs.load();
      mutator(prefs);
      try {
        scenePrefs.save(prefs);
        showScenePrefsError('');
      } catch (_) {
        showScenePrefsError('settingSceneSaveError');
      }
      syncScenePrefsUI();
    }

    $('settingMatchCamLens').addEventListener('change', function (e) {
      updateScenePrefs(function (p) { p.matchCamCopyLens = e.target.checked; });
    });
    $('settingHeavyModels').addEventListener('change', function (e) {
      updateScenePrefs(function (p) { p.allowHeavyModels = e.target.checked; });
    });
    for (const id of ['settingSchemToggle', 'settingBBToggle']) {
      $(id).addEventListener('click', function () {
        var body = $(this.getAttribute('aria-controls'));
        body.hidden = !body.hidden;
        this.setAttribute('aria-expanded', String(!body.hidden));
      });
    }
    $('settingSceneAppToggle').addEventListener('click', function () {
      var body = $('settingSceneAppBody');
      var nextOpen = body.hidden;
      body.hidden = !nextOpen;
      $('settingSceneAppToggle').setAttribute('aria-expanded', String(nextOpen));
      if (!nextOpen) listeningHotkey = null;
      renderHotkeySettings();
    });
    $('settingHotkeysGrid').addEventListener('click', function (event) {
      var btn = event.target.closest('button[data-hotkey-action]');
      if (!btn) return;
      var action = btn.dataset.hotkeyAction;
      listeningHotkey = listeningHotkey === action ? null : action;
      renderHotkeySettings();
    });
    document.addEventListener('pointerdown', function (event) {
      if (!listeningHotkey) return;
      if (event.target && event.target.closest && event.target.closest('#settingHotkeysGrid')) return;
      listeningHotkey = null;
      renderHotkeySettings();
    }, true);
    document.addEventListener('keydown', function (event) {
      if (!listeningHotkey) return;
      var dlg = $('settingsDialog');
      if (!dlg || !dlg.hasAttribute('open')) {
        listeningHotkey = null;
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') {
        listeningHotkey = null;
        renderHotkeySettings();
        return;
      }
      var nextCode = event.code || '';
      if (!nextCode) return;
      var keyAction = listeningHotkey;
      listeningHotkey = null;
      updateScenePrefs(function (p) {
        p.hotkeys = Object.assign({}, scenePrefs.defaultHotkeys, p.hotkeys || {});
        p.hotkeys[keyAction] = nextCode;
      });
      renderHotkeySettings();
    }, true);
    for (const [id, group, field] of [
      ['settingCamYaw', 'cam', 'yaw'], ['settingCamPitch', 'cam', 'pitch'],
      ['settingCamDist', 'cam', 'distance'], ['settingCamFov', 'cam', 'fov'],
      ['settingViewportFov', 'view', 'fov']
    ]) {
      $(id).addEventListener('change', function (event) {
        updateScenePrefs(prefs => {
          prefs[group][field] = scenePrefs.number(event.target.valueAsNumber, field, prefs[group][field]);
        });
      });
    }
    $('settingCamProj').addEventListener('change', function (e) {
      updateScenePrefs(function (p) { p.cam.ortho = e.target.value === 'ortho'; });
    });
    $('settingViewportProj').addEventListener('change', function (e) {
      updateScenePrefs(function (p) { p.view.ortho = e.target.value === 'ortho'; });
    });
    $('settingDefaultModel').addEventListener('change', function (e) {
      updateScenePrefs(function (p) { p.defaultModel = e.target.value === 'slim' ? 'slim' : 'classic'; });
    });
    $('settingDefaultSkinBtn').addEventListener('click', function () {
      $('settingDefaultSkinInput').click();
    });
    async function setDefaultSkin(files) {
      if (!files.length) return;
      var revision = ++skinRevision;
      var file = files[0];
      if (files.length !== 1 || !/\.png$/i.test(file.name) || file.size > 16 * 1024 * 1024) {
        showScenePrefsError('settingSkinInvalid');
        return;
      }
      try {
        var bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
        var signature = [137, 80, 78, 71, 13, 10, 26, 10];
        if (!signature.every((byte, i) => byte === bytes[i])) throw new Error('Invalid PNG');
        var bitmap = await createImageBitmap(file);
        var valid = (bitmap.width === 64 && bitmap.height === 32)
          || (bitmap.width >= 64 && bitmap.width <= 2048 && bitmap.height === bitmap.width && bitmap.width % 64 === 0);
        bitmap.close();
        if (!valid) throw new Error('Invalid skin size');
        var dataUrl = await new Promise((resolve, reject) => {
          var reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        if (revision === skinRevision) {
          updateScenePrefs(function (p) { p.defaultSkin = { name: file.name, dataUrl }; });
        }
      } catch (_) {
        if (revision === skinRevision) showScenePrefsError('settingSkinInvalid');
      }
    }
    var defaultSkinInput = $('settingDefaultSkinInput');
    var defaultSkinButton = $('settingDefaultSkinBtn');
    defaultSkinInput.addEventListener('change', function () {
      setDefaultSkin([...defaultSkinInput.files]);
      defaultSkinInput.value = '';
    });
    defaultSkinButton.addEventListener('dragover', event => {
      if (event.dataTransfer.types.includes('Files')) {
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
      }
    });
    defaultSkinButton.addEventListener('drop', event => {
      event.preventDefault();
      event.stopPropagation();
      setDefaultSkin([...event.dataTransfer.files]);
    });
    $('settingDefaultSkinReset').addEventListener('click', function () {
      skinRevision++;
      updateScenePrefs(function (p) { p.defaultSkin = null; });
    });
    $('settingResetHotkeys').addEventListener('click', function () {
      listeningHotkey = null;
      updateScenePrefs(function (prefs) {
        prefs.hotkeys = Object.assign({}, scenePrefs.defaultHotkeys);
      });
      renderHotkeySettings();
    });
    $('settingResetSceneDefaults').addEventListener('click', function () {
      skinRevision++;
      updateScenePrefs(function (prefs) {
        var keptHotkeys = Object.assign({}, scenePrefs.defaultHotkeys, prefs.hotkeys || {});
        Object.assign(prefs, scenePrefs.defaults(), { hotkeys: keptHotkeys });
      });
      renderHotkeySettings();
    });
  }

  function enhanceNumberInputs(root) {
    if (!root) return;
    for (var input of root.querySelectorAll('input[type="number"]')) {
      if (input.dataset.hasStepper === '1') continue;
      input.dataset.hasStepper = '1';
      var stepper = document.createElement('span');
      stepper.className = 'num-stepper';
      stepper.setAttribute('aria-hidden', 'true');
      var makeBtn = function (dir, pathD) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.className = 'num-step-btn';
        btn.innerHTML = '<svg width="7" height="5" viewBox="0 0 8 6" fill="currentColor"><path d="' + pathD + '"/></svg>';
        btn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          e.stopPropagation();
        });
        btn.addEventListener('click', (function (targetInput, delta) {
          return function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (targetInput.disabled || targetInput.readOnly) return;
            var cur = Number.isFinite(targetInput.valueAsNumber) ? targetInput.valueAsNumber : (Number(targetInput.value) || 0);
            var next = Number((cur + delta * (Number(targetInput.dataset.step) || 1)).toFixed(4));
            var minVal = targetInput.min !== '' ? Number(targetInput.min) : -Infinity;
            var maxVal = targetInput.max !== '' ? Number(targetInput.max) : Infinity;
            if (Number.isFinite(minVal)) next = Math.max(minVal, next);
            if (Number.isFinite(maxVal)) next = Math.min(maxVal, next);
            if (next === cur) return;
            targetInput.value = String(next);
            targetInput.dispatchEvent(new Event('input', { bubbles: true }));
            targetInput.dispatchEvent(new Event('change', { bubbles: true }));
          };
        })(input, dir));
        return btn;
      };
      stepper.append(makeBtn(1, 'M4 1 7.5 5h-7z'), makeBtn(-1, 'M4 5 .5 1h7z'));
      if (input.closest('.scene-axis, .scene-range-box, .scene-export-number')) {
        input.after(stepper);
      } else {
        var wrap = document.createElement('span');
        wrap.className = 'num-step-wrap';
        input.parentNode.insertBefore(wrap, input);
        wrap.append(input, stepper);
      }
    }
  }
  window.BurnStudioEnhanceNumbers = enhanceNumberInputs;

  async function setLanguage(language) {
    const data = await backendSaveSettings({
      language,
      font: state.settings.font,
      minimizeOnLaunch: state.settings.minimizeOnLaunch
    });
    applyBackendState(data, false);
  }

  function chooseFirstLanguage() {
    const dialog = $('firstLanguage');
    const choices = dialog.querySelectorAll('button');
    const error = dialog.querySelector('[role=alert]');
    const preferred = state.settings.language === 'ru' ? 'ru' : 'en';
    for (const button of choices) {
      button.classList.add(button.lang === preferred ? 'btn--primary' : 'btn--secondary');
      button.onclick = async () => {
        choices.forEach(b => b.disabled = true);
        try {
          await setLanguage(button.lang);
          dialog.close();
        } catch {
          choices.forEach(b => b.disabled = false);
          error.hidden = false;
          error.textContent = button.lang === 'ru' ? 'Не удалось сохранить язык. Попробуйте ещё раз.' : 'Could not save your language. Try again.';
          button.focus();
        }
      };
    }
    dialog.oncancel = e => e.preventDefault();
    dialog.showModal();
    dialog.querySelector('.btn--primary').focus();
  }

  async function boot() {
    enhanceNumberInputs(document);
    wireEvents();
    try {
      var data = await backendGetState();
      applyBackendState(data, false);
      if (data.firstRun) chooseFirstLanguage();
    } catch (_) {
      applyBackendState(defaultPreviewState(), false);
    }
    window.BurnStudioUpdates.start();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
