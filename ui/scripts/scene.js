/* Scene Creator controls, dual 3D/Export camera system, and local image I/O. */
(function () {
  'use strict';

  const initialViewportCam = Object.freeze({
    yaw: -48,
    pitch: 22,
    distance: 86,
    target: [0, 16, 0],
    fov: 40,
    ortho: false
  });
  const limits = { background: 32 * 1024 * 1024, skin: 16 * 1024 * 1024 };
  const isValidSkinSize = (w, h) =>
    (w === 64 && h === 32) || (w >= 64 && w <= 2048 && h === w && w % 64 === 0);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const angle = n => ((n + 180) % 360 + 360) % 360 - 180;
  const cloneCam = cam => ({ ...cam, target: [...cam.target] });

  function create() {
    const root = document.getElementById('sceneEditor');
    const blockTools = window.BurnStudioSceneBlocks;
    const mobTools = window.BurnStudioSceneMobs;
    const mobPanel = document.getElementById('sceneMobsPanel');
    const itemsPanel = document.getElementById('sceneItemsPanel');
    const modelsPanel = document.getElementById('sceneModelsPanel');
    const objectPanelOpen = () => !mobPanel.hidden || !itemsPanel.hidden || !modelsPanel.hidden;
    const itemSearch = document.getElementById('sceneItemSearch');
    const itemList = document.getElementById('sceneItemList');
    const itemStatus = document.getElementById('sceneItemStatus');
    const itemCount = document.getElementById('sceneItemCount');
    const itemRetry = document.getElementById('sceneItemRetry');
    const itemVariant = document.getElementById('sceneItemVariant');
    let itemCatalog;
    let itemLoad;
    let itemWindow;
    let itemScrollFrame;
    let itemSearchTimer;
    let addingItem = false;
    let changingItem = false;
    const modelFiles = document.getElementById('sceneModelFiles');
    const modelDrop = document.getElementById('sceneModelDrop');
    const modelAction = document.getElementById('sceneModelAction');
    const modelError = document.getElementById('sceneModelError');
    const charRounding = document.getElementById('sceneCharRounding');
    const mobRounding = document.getElementById('sceneMobRounding');
    const importedModels = new Map();
    const itemPackModels = new Map();
    const mobObjects = document.getElementById('sceneMobObjects');
    const mobSelect = document.getElementById('sceneMobSelect');
    const mobPart = document.getElementById('sceneMobPart');
    const mobTextureSelect = document.getElementById('sceneMobTexture');
    const mobCustomTexInput = document.getElementById('sceneMobCustomTexInput');
    const mobCustomTexBtn = document.getElementById('sceneMobCustomTexBtn');
    const mobCustomTexClear = document.getElementById('sceneMobCustomTexClear');
    const mobTransform = document.getElementById('sceneMobTransform');
    const mobReset = document.getElementById('sceneMobReset');
    const mobHide = document.getElementById('sceneMobHide');
    const mobDelete = document.getElementById('sceneMobDelete');
    const mobList = document.getElementById('sceneMobList');
    const mobSearch = document.getElementById('sceneMobSearch');
    const mobEmpty = document.getElementById('sceneMobEmpty');
    const mobCount = document.getElementById('sceneMobCount');
    const blockPanel = document.getElementById('sceneBlocksPanel');
    const characterPanel = document.getElementById('sceneCharacterPanel');
    const sceneSettingsPanel = document.getElementById('sceneSettingsPanel');
    const inspectorButtons = [...root.querySelectorAll('.scene-inspector-tabs [aria-controls]')];
    const blockStatus = document.getElementById('sceneBlocksStatus');
    const blockRetry = document.getElementById('sceneBlocksRetry');
    const blockList = document.getElementById('sceneBlocksList');
    const blockSearch = document.getElementById('sceneBlocksSearch');
    const blockAt = document.getElementById('sceneBlockAt');
    const blockClear = document.getElementById('sceneBlocksClear');
    const blockAreaInput = document.getElementById('sceneBlockArea');
    const blockAreaValue = document.getElementById('sceneBlockAreaValue');
    const ghostCharCheckbox = document.getElementById('sceneGhostChar');
    const blockFormError = document.getElementById('sceneBlocksFormError');
    const blockFormErrorText = document.getElementById('sceneBlocksFormErrorText');
    const blockFields = ['X', 'Y', 'Z'].map(axis => {
      const field = document.getElementById(`sceneBlock${axis}`);
      field.min = -blockTools.cellLimit;
      field.max = blockTools.cellLimit;
      return field;
    });
    const canvas = document.getElementById('sceneCanvas');
    const guides = document.getElementById('sceneGuides');
    const pipWrap = document.getElementById('scenePip');
    const pipHead = document.getElementById('scenePipHead');
    const pipReset = document.getElementById('scenePipReset');
    const pipCanvas = document.getElementById('scenePipCanvas');
    const pipToggle = document.getElementById('scenePipToggle');
    const pipOpen = document.getElementById('scenePipOpen');
    const flyCamBtn = document.getElementById('sceneFlyCam');
    const matchCamBtn = document.getElementById('sceneMatchCam');
    const resetCamBtn = document.getElementById('sceneResetCam');
    const projSelect = document.getElementById('sceneProj');
    const skinPreview = document.getElementById('sceneSkinPreview').getContext('2d');
    const renderError = document.getElementById('sceneRenderError');
    const exportButton = document.getElementById('sceneExport');
    const exportDialog = document.getElementById('sceneExportDialog');
    const exportForm = document.getElementById('sceneExportForm');
    const exportName = document.getElementById('sceneExportName');
    const exportTitle = document.getElementById('sceneExportTitle');
    const exportExt = document.getElementById('sceneExportExt');
    const exportImageFormats = document.getElementById('sceneExportImageFormats');
    const exportVideoFormats = document.getElementById('sceneExportVideoFormats');
    const exportVideoRange = document.getElementById('sceneExportVideoRange');
    const exportStartInput = document.getElementById('sceneExportStart');
    const exportEndInput = document.getElementById('sceneExportEnd');
    const exportVideoSpan = document.getElementById('sceneExportVideoSpan');
    const exportVideoProgress = document.getElementById('sceneExportVideoProgress');
    const exportProgressFill = document.getElementById('sceneExportProgressFill');
    const exportProgressText = document.getElementById('sceneExportProgressText');
    const formatButtons = [...root.closest('.app-shell').parentElement.querySelectorAll('[data-export-format]')];
    const videoFormatButtons = [...root.closest('.app-shell').parentElement.querySelectorAll('[data-export-video-format]')];
    const videoUnitButtons = [...root.closest('.app-shell').parentElement.querySelectorAll('[data-video-unit]')];
    const ssaaButtons = [...root.closest('.app-shell').parentElement.querySelectorAll('[data-export-ssaa]')];
    const exportPreset = document.getElementById('sceneExportPreset');
    const exportWidth = document.getElementById('sceneExportWidth');
    const exportHeight = document.getElementById('sceneExportHeight');
    const exportAlpha = document.getElementById('sceneExportAlpha');
    const exportQuality = document.getElementById('sceneExportQuality');
    const exportSharpness = document.getElementById('sceneExportSharpness');
    const exportSharpnessInput = document.getElementById('sceneExportSharpnessInput');
    const exportSave = document.getElementById('sceneExportSave');
    const exportBlender = document.getElementById('sceneExportBlender');
    const exportCancel = document.getElementById('sceneExportCancel');
    const exportClose = document.getElementById('sceneExportClose');
    const exportSwap = document.getElementById('sceneExportSwap');
    const exportStage = document.getElementById('sceneExportStage');
    const exportBackdropWrap = document.getElementById('sceneExportBackdropWrap');
    const exportBackdrop = document.getElementById('sceneExportBackdrop');
    const exportCropBox = document.getElementById('sceneExportCropBox');
    const exportPreview = document.getElementById('sceneExportPreview');
    const exportZoom = document.getElementById('sceneExportZoom');
    const exportZoomInput = document.getElementById('sceneExportZoomInput');
    const exportCropReset = document.getElementById('sceneExportCropReset');
    const exportSummary = document.getElementById('sceneExportSummary');
    const exportError = document.getElementById('sceneExportError');
    const status = document.getElementById('sceneStatus');
    const autosaveLabel = document.getElementById('sceneAutosave');
    const splitter = document.getElementById('sceneSplitter');
    const model = document.getElementById('sceneModel');
    const reset = document.getElementById('sceneReset');
    const camSliders = [...root.querySelectorAll('[data-scene-cam]')];
    const camNumInputs = [...root.querySelectorAll('[data-scene-cam-num]')];
    const blockRotInput = document.getElementById('sceneBlockRotInput');
    const selectedRotInput = document.getElementById('sceneSelectedRotInput');
    const wholeCharBtn = document.getElementById('sceneWholeChar');
    const charEmptyEl = document.getElementById('sceneCharEmpty');
    const charHideBtn = document.getElementById('sceneCharHide');
    const charDeleteBtn = document.getElementById('sceneCharDelete');
    const charSelectEl = document.getElementById('sceneCharSelect');
    const charAddBtn = document.getElementById('sceneCharAdd');
    const charSubtabsEl = document.getElementById('sceneCharSubtabs');
    const charSubTabButtons = [...root.querySelectorAll('[data-char-tab]')];
    const charSkinSection = document.getElementById('sceneCharSkinSection');
    const charPartsSection = document.getElementById('sceneCharPartsSection');
    const posesSection = document.getElementById('scenePosesSection');
    const editorEl = root.closest('.scene-editor') || root;
    const inspectorToggleBtn = document.getElementById('sceneInspectorToggle');
    let inspectorCollapsed = false;
    let charSubTab = 'transform';

    function setInspectorOpen(open) {
      inspectorCollapsed = !open;
      editorEl?.classList.toggle('is-inspector-collapsed', inspectorCollapsed);
      inspectorToggleBtn?.setAttribute('aria-expanded', String(open));
      if (typeof scheduleDraw === 'function') scheduleDraw();
      if (typeof drawGuides === 'function') drawGuides();
    }
    inspectorToggleBtn?.addEventListener('click', () => setInspectorOpen(inspectorCollapsed));
    charAddBtn?.addEventListener('click', () => addPlayer());
    charSelectEl?.addEventListener('change', () => {
      const id = Number(charSelectEl.value);
      if (!id || drag) return;
      activeCharId = id;
      selectedCharIds.clear();
      selectedCharIds.add(id);
      selectedMobIds.clear();
      selectedBlockCells.clear();
      syncActiveCharRefs();
      selection = ['whole'];
      openInspector(characterPanel.id);
      updateAsset('skin');
      animator?.refreshUI();
    });
    for (const btn of charSubTabButtons) {
      btn.addEventListener('click', () => {
        charSubTab = btn.dataset.charTab || 'transform';
        updatePose();
      });
    }
    const figure = document.getElementById('sceneFigure');
    const figureLabel = document.getElementById('sceneFigureLabel');
    const partButtons = [...root.querySelectorAll('[data-scene-part]')];
    const toolButtons = [...root.querySelectorAll('[data-scene-tool]')];
    const viewButtons = [...root.querySelectorAll('[data-scene-view]')];
    const poseSaveForm = document.getElementById('scenePoseSaveForm');
    const poseNameInput = document.getElementById('scenePoseName');
    const builtinPosesEl = document.getElementById('sceneBuiltinPoses');
    const customPosesEl = document.getElementById('sceneCustomPoses');
    const customEmptyEl = document.getElementById('sceneCustomEmpty');
    const transformPanel = document.getElementById('sceneTransform');
    const blockTransformPanel = document.getElementById('sceneBlockTransform');
    const blockPlaceSettings = document.getElementById('sceneBlocksPlaceSettings');
    const blockPalette = document.getElementById('sceneBlocksPalette');
    const blockSelectEmpty = document.getElementById('sceneBlockSelectEmpty');
    const blockTransformTitle = document.getElementById('sceneBlockTransformTitle');
    const blockSelectedSwatch = document.getElementById('sceneBlockSelectedSwatch');
    const blockTextureSelect = document.getElementById('sceneBlockTexture');
    const packSection = document.getElementById('sceneResourcePacksSection');
    const packAddZipBtn = document.getElementById('scenePackAddZip');
    const packAddDirBtn = document.getElementById('scenePackAddDir');
    const packModeButtons = [...root.querySelectorAll('[data-pack-mode]')];
    const packInput = document.getElementById('scenePackInput');
    const packDrop = document.getElementById('scenePackDrop');
    const packHintEl = document.getElementById('scenePackHint');
    const packErrorEl = document.getElementById('scenePackError');
    const packListEl = document.getElementById('scenePackList');
    const packEmptyEl = document.getElementById('scenePackEmpty');
    const blockHideSelected = document.getElementById('sceneBlockHide');
    const blockDeleteSelected = document.getElementById('sceneBlockDeleteSelected');
    const transformTitle = document.getElementById('sceneTransformTitle');
    const resetPart = document.getElementById('sceneResetPart');
    const baseLayer = document.getElementById('sceneBaseLayer');
    const outerLayer = document.getElementById('sceneOuterLayer');
    const allOuter = document.getElementById('sceneAllOuter');
    const undo = document.getElementById('sceneUndo');
    const redo = document.getElementById('sceneRedo');
    const shell = root.closest('.app-shell');
    const dictionaries = window.BurnStudioSceneI18n;
    const renderer = window.BurnStudioSceneRenderer;
    const tools = window.BurnStudioSceneTools;
    const defaultSkins = { classic: renderer.makeDefaultSkin(false), slim: renderer.makeDefaultSkin(true) };
    const assets = {};

    for (const kind of ['background', 'skin']) {
      const drop = root.querySelector(`[data-scene-file="${kind}"]`);
      assets[kind] = {
        drop,
        input: drop.previousElementSibling,
        clear: root.querySelector(`[data-scene-clear="${kind}"]`),
        error: root.querySelector(`[data-scene-error="${kind}"]`),
        action: drop.querySelector('.scene-drop-action'),
        hint: drop.querySelector('.scene-drop-hint'),
        image: null,
        name: '',
        errorKey: '',
        revision: 0,
        busy: false
      };
    }

    const ids = partButtons.map(button => button.dataset.scenePart);
    const initialParts = Object.fromEntries(ids.map(id => [id, {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      base: true,
      outer: true
    }]));

    const axes = ['X', 'Y', 'Z'];
    const vectorConfigs = {
      rotation: { step: '1', min: -Infinity, max: Infinity, scrubRate: 0.6, decimals: 0 },
      position: { step: '0.1', min: -2048, max: 2048, scrubRate: 0.06, decimals: 1 },
      blockPosition: { step: '0.1', min: -128, max: 128, scrubRate: 0.06, decimals: 1 },
      scale: { step: '0.05', min: 0.1, max: Infinity, scrubRate: 0.01, decimals: 2 },
      pivot: { step: '0.1', min: -256, max: 256, scrubRate: 0.06, decimals: 1 }
    };
    const preferenceStore = window.BurnStudioScenePrefs;
    const navigation = window.BurnStudioSceneNavigation;
    const flightLimit = (v, axis) => axis === 1 ? clamp(v, -512, 1024) : clamp(v, -2048, 2048);
    let scenePrefs = preferenceStore.load();
    const getDefaultExportCam = () => ({ ...scenePrefs.cam, target: [...initialViewportCam.target] });

    let matchedLens;
    let charSkinCache = new Map();
    function ensureCharSkinBitmap(skinInfo) {
      const url = skinInfo?.dataUrl;
      const cache = charSkinCache;
      if (!url || cache.has(url)) return;
      cache.set(url, null);
      preferenceStore.decodeImage(url).then(bmp => {
        if (cache !== charSkinCache || cache.get(url) !== null) {
          bmp.close();
          return;
        }
        if (!isValidSkinSize(bmp.width, bmp.height)) {
          bmp.close();
          cache.set(url, false);
          return;
        }
        cache.set(url, bmp);
        updateAsset('skin');
        scheduleDraw();
      }).catch(() => {
        if (cache.get(url) === null) cache.set(url, false);
      });
    }

    function activeHotkeys() {
      return Object.assign({}, preferenceStore.defaultHotkeys, scenePrefs?.hotkeys || {});
    }

    function syncHotkeysUI() {
      const keys = activeHotkeys();
      for (const node of document.querySelectorAll('[data-hotkey-kbd]')) {
        const action = node.dataset.hotkeyKbd;
        const label = preferenceStore.formatKey(keys[action]);
        node.textContent = label;
        const btn = node.closest('button');
        if (btn && btn.hasAttribute('aria-keyshortcuts')) {
          btn.setAttribute('aria-keyshortcuts', label);
        }
      }
      if (flyCamBtn) {
        flyCamBtn.title = `${t('flyCamTitle')} (${preferenceStore.formatKey(keys.flyToggle)})`;
      }
    }

    function applyScenePrefs() {
      const next = preferenceStore.load();
      if (!next.matchCamCopyLens || next.view.fov !== scenePrefs.view.fov || next.view.ortho !== scenePrefs.view.ortho) {
        matchedLens = undefined;
      }
      scenePrefs = next;
      cachedMatteColor = '';
      cachedGuidesStyle = null;
      if (next.defaultSkin?.dataUrl) ensureCharSkinBitmap(next.defaultSkin);
      syncHotkeysUI();
      updateHint();
      scheduleDraw();
      animator?.refreshUI();
    }

    let viewportCam = cloneCam(initialViewportCam);
    let exportCam = getDefaultExportCam();
    let viewMode = '3d';
    const defaultCharacterRoot = () => ({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], pivot: [0, 0, 0] });
    function makeCharacter(id, pos = [0, 0, 0]) {
      const prefs = scenePrefs;
      const skin = prefs.defaultSkin ? { name: prefs.defaultSkin.name, dataUrl: prefs.defaultSkin.dataUrl } : null;
      if (skin) ensureCharSkinBitmap(skin);
      return {
        id,
        model: prefs.defaultModel,
        skin,
        parts: structuredClone(initialParts),
        characterRoot: { position: [...pos], rotation: [0, 0, 0], scale: [1, 1, 1] }
      };
    }
    let characters = [makeCharacter(1)];
    let activeCharId = 1;
    let nextCharId = 2;
    const selectedCharIds = new Set([1]);
    const selectedMobIds = new Set();
    const selectedBlockCells = new Set();
    const blockCellKey = cell => cell.join(',');
    const selectedCharsList = () => characters.filter(c => selectedCharIds.has(c.id));
    const selectedMobsList = () => mobs.filter(m => selectedMobIds.has(m.id));
    const selectedBlocksList = () => blocks.filter(b => selectedBlockCells.has(blockCellKey(b.cell)));
    const selectedGroupCount = () =>
      (selectedCharIds.size > 0 ? 1 : 0) +
      (selectedMobIds.size > 0 ? 1 : 0) +
      (selectedBlockCells.size > 0 ? 1 : 0);
    const totalSelectedObjects = () => selectedCharIds.size + selectedMobIds.size + selectedBlockCells.size;
    const isMixedSelection = () => selectedGroupCount() > 1;
    const activeChar = () => characters.find(c => c.id === activeCharId) || null;
    let parts = characters[0].parts;
    let characterRoot = characters[0].characterRoot;
    function syncActiveCharRefs() {
      const ch = activeChar();
      parts = ch ? ch.parts : structuredClone(initialParts);
      characterRoot = ch ? ch.characterRoot : defaultCharacterRoot();
    }
    let blocks = [];
    let blockVersion = 0;
    let blockVariantVersion = 0;
    let cachedOccupied = null;
    let cachedOccupiedKey = '';
    function touchBlocks() {
      blockVersion++;
      cachedOccupied = null;
    }
    function touchBlockVariants() {
      blockVariantVersion++;
      cachedOccupied = null;
    }
    function getOccupied(defs = blockAtlas?.defs) {
      if (!defs) return new Map();
      const key = `${blockVersion}:${blockVariantVersion}:${blocks.length}`;
      if (cachedOccupied && cachedOccupiedKey === key) return cachedOccupied;
      cachedOccupied = blockTools.occupiedCells(blocks, defs);
      cachedOccupiedKey = key;
      return cachedOccupied;
    }
    let mobs = [];
    let nextMobId = 1;
    let selectedMobId;
    let selectedMobPart = 'root';
    const activeMob = () => mobs.find(mob => mob.id === selectedMobId);
    let hoveredMob;
    let vanillaBlockIcons = null;
    let vanillaIconsLoading = false;

    function captureVanillaIcons(atlas) {
      if (!atlas?.iconBitmap) return;
      if (packState.mode !== 'pack' || !packState.packs.some(p => p.enabled)) {
        vanillaBlockIcons = {
          iconBitmap: atlas.iconBitmap,
          iconSize: atlas.iconSize || 32,
          byId: new Map(atlas.materials.map(m => [m.id, { col: m.col, row: m.row }]))
        };
      }
    }

    async function ensureVanillaBlockIcons() {
      if (vanillaBlockIcons || vanillaIconsLoading || !window.__TAURI__?.core?.invoke) return;
      vanillaIconsLoading = true;
      try {
        const vAtlas = await ensureBlockVariantAtlas('vanilla');
        if (vAtlas?.iconBitmap) {
          vanillaBlockIcons = {
            iconBitmap: vAtlas.iconBitmap,
            iconSize: vAtlas.iconSize || 32,
            byId: new Map(vAtlas.materials.map(m => [m.id, { col: m.col, row: m.row }]))
          };
          if (blockPanelOpen) {
            blockWindow = null;
            renderBlocksList();
          }
          if (blockPanelOpen && blockTransformMode) updateBlockTransform();
        }
      } finally {
        vanillaIconsLoading = false;
      }
    }

    const blockVariantAtlases = new Map();
    const blockVariantLoading = new Map();

    async function ensureBlockVariantAtlas(source) {
      if (!source || blockVariantAtlases.has(source)) return blockVariantAtlases.get(source) || null;
      if (blockVariantLoading.has(source)) return blockVariantLoading.get(source);
      const promise = blockTools.load(source)
        .then(atlas => {
          blockVariantAtlases.set(source, atlas);
          touchBlockVariants();
          scheduleDraw();
          if (blockPanelOpen && blockTransformMode) updateBlockTransform();
          return atlas;
        })
        .catch(() => null)
        .finally(() => blockVariantLoading.delete(source));
      blockVariantLoading.set(source, promise);
      return promise;
    }

    function createTexturePicker(container, onSelect) {
      if (!container) return null;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scene-tex-picker__btn ui-press ui-press--on-dark ui-focus';
      btn.setAttribute('aria-haspopup', 'listbox');
      btn.setAttribute('aria-expanded', 'false');

      const btnIcon = document.createElement('span');
      btnIcon.className = 'scene-tex-picker__icon';
      const btnLabel = document.createElement('span');
      btnLabel.className = 'scene-tex-picker__label';
      const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      chev.setAttribute('class', 'scene-tex-picker__chev');
      chev.setAttribute('width', '12');
      chev.setAttribute('height', '12');
      chev.setAttribute('viewBox', '0 0 24 24');
      chev.setAttribute('fill', 'none');
      chev.setAttribute('stroke', 'currentColor');
      chev.setAttribute('stroke-width', '2.2');
      chev.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'm6 9 6 6 6-6');
      chev.appendChild(path);
      btn.append(btnIcon, btnLabel, chev);

      const menu = document.createElement('div');
      menu.className = 'scene-tex-picker__menu';
      menu.setAttribute('role', 'listbox');
      menu.hidden = true;
      container.replaceChildren(btn, menu);

      const makeIconNode = (kind, iconUrl) => {
        const wrap = document.createElement('span');
        wrap.className = 'scene-tex-picker__icon';
        if (iconUrl) {
          const img = document.createElement('img');
          img.src = iconUrl;
          img.alt = '';
          wrap.appendChild(img);
        } else if (kind === 'vanilla') {
          wrap.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>';
        } else if (kind === 'custom') {
          wrap.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>';
        } else {
          wrap.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 2 9 4.5-9 4.5-9-4.5L12 2Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 17.5 9 4.5 9-4.5"/></svg>';
        }
        return wrap;
      };

      let isDisabled = false;
      const close = () => {
        menu.hidden = true;
        container.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      };
      const open = () => {
        if (isDisabled) return;
        for (const other of document.querySelectorAll('.scene-tex-picker.is-open')) {
          if (other !== container) {
            other.classList.remove('is-open');
            other.querySelector('.scene-tex-picker__menu')?.setAttribute('hidden', '');
            other.querySelector('.scene-tex-picker__btn')?.setAttribute('aria-expanded', 'false');
          }
        }
        menu.hidden = false;
        container.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      };

      btn.addEventListener('click', event => {
        event.stopPropagation();
        if (menu.hidden) open();
        else close();
      });
      menu.addEventListener('click', event => {
        const item = event.target.closest('[data-tex-value]');
        if (!item || isDisabled) return;
        const val = item.dataset.texValue;
        close();
        onSelect(val);
      });
      document.addEventListener('pointerdown', event => {
        if (!menu.hidden && !container.contains(event.target)) close();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !menu.hidden) close();
      });

      return {
        close,
        update({ value = '', disabled = false, customLabel = '' }) {
          isDisabled = disabled;
          btn.disabled = disabled;
          container.classList.toggle('is-disabled', disabled);
          if (disabled) close();

          const items = [
            { value: '', label: t('textureDefault'), kind: 'default', iconUrl: null },
            { value: 'vanilla', label: t('textureVanilla'), kind: 'vanilla', iconUrl: null }
          ];
          if (packState.packs.length) {
            items.push({ divider: true });
            for (const pack of packState.packs) {
              items.push({
                value: `pack:${pack.id}`,
                label: pack.name,
                kind: 'pack',
                iconUrl: pack.iconUrl || null
              });
            }
          }
          if (customLabel) {
            items.push({ divider: true });
            items.push({ value: '__custom__', label: customLabel, kind: 'custom', iconUrl: null });
          }

          const activeValue = customLabel ? '__custom__' : value;
          const activeItem = items.find(it => !it.divider && it.value === activeValue) || items[0];
          btn.firstElementChild.replaceWith(makeIconNode(activeItem.kind, activeItem.iconUrl));
          btnLabel.textContent = activeItem.label;
          btn.title = activeItem.label;

          menu.replaceChildren();
          for (const it of items) {
            if (it.divider) {
              const sep = document.createElement('div');
              sep.className = 'scene-tex-picker__divider';
              menu.appendChild(sep);
              continue;
            }
            const opt = document.createElement('button');
            opt.type = 'button';
            opt.className = 'scene-tex-picker__item ui-press ui-press--on-dark ui-focus';
            opt.setAttribute('role', 'option');
            opt.dataset.texValue = it.value;
            const selected = it.value === activeItem.value;
            opt.setAttribute('aria-selected', String(selected));
            const lbl = document.createElement('span');
            lbl.className = 'scene-tex-picker__label';
            lbl.textContent = it.label;
            const chk = document.createElement('span');
            chk.className = 'scene-tex-picker__check';
            chk.textContent = selected ? '✓' : '';
            opt.append(makeIconNode(it.kind, it.iconUrl), lbl, chk);
            menu.appendChild(opt);
          }
        }
      };
    }

    const mobTexturePicker = createTexturePicker(mobTextureSelect, val => {
      const selMobs = selectedMobsList();
      if (!selMobs.length || drag || isMixedSelection()) return;
      if (val === '__custom__') return;
      change(() => {
        for (const m of selMobs) {
          if (val) m.textureSource = val;
          else delete m.textureSource;
          delete m.customTexture;
        }
      });
    });

    const blockTexturePicker = createTexturePicker(blockTextureSelect, val => {
      const selBlocks = selectedBlocksList();
      const targets = selBlocks.length ? selBlocks : (blockTransformMode && activeBlock() ? [activeBlock()] : []);
      if (!targets.length || drag || isMixedSelection()) return;
      change(() => {
        for (const b of targets) {
          if (val) b.textureSource = val;
          else delete b.textureSource;
        }
        touchBlocks();
      });
      if (val) ensureBlockVariantAtlas(val);
    });

    let blockAtlas;
    let blockPanelOpen = false;
    let blockLoading = false;
    let blockLoadFailed = false;
    let blockTool = 'place';
    let blockTransformMode;
    let selectedBlockCell;
    const blockResetTransform = document.getElementById('sceneBlockResetTransform');
    const activeBlock = () => selectedBlockCell && blocks.find(block => blockTools.sameCell(block.cell, selectedBlockCell));
    let blockInFloor = false;
    let blockRot = 0;
    let blockHalf = 'bottom';
    let blockCategory = 'all';
    let blockAreaRadius = blockTools.defaultAreaRadius || 12;
    let ghostCharacter = true;
    let selectedBlock;
    let hoveredCell;
    let hoveredBlockFrame;
    let hoveredBlock;
    let hoveredSelectBlock = null;
    let blockPointer;
    let flyMode = false;
    let flyLookActive = false;
    let flySpeedMult = 1;
    const flyPressed = new Set();
    let flyFrame = null;
    let flyLastTime = 0;
    let flyUndoBefore = null;
    let flyLookUndoBefore = null;
    let shiftBlockTool = false;
    const effectiveBlockTool = () => shiftBlockTool ? (blockTool === 'place' ? 'remove' : 'place') : blockTool;
    let selection = ['whole'];
    const isWholeSelected = () => selection.includes('whole');
    let mode = 'rotation';
    const scaleLocks = { character: false, block: false, mob: false };
    let pipCollapsed = false;
    let lastPipDraw = -Infinity;
    let pipDirty = true;
    let playingAnimTick = false;
    let cachedMatteColor = '';
    let cachedGuidesStyle = null;
    function getMatteColor() {
      if (!cachedMatteColor) cachedMatteColor = getComputedStyle(root).getPropertyValue('--color-scene-matte').trim();
      return cachedMatteColor;
    }
    let geometry;
    let handles = [];
    let hoveredHandle;
    let hoveredPart = null;
    let paint;
    let frame;
    let drag;
    let exporting = false;
    let wantsTransparentBackground = false;
    let failed = false;
    let statusKey = '';
    let statusError = false;
    let statusVars = null;
    let lastSavedAt = 0;
    let autosaveTimer = null;
    let writeScene;
    let saveRevision = 0;
    let hasSceneFrame = false;
    const pendingImports = new Set();
    let activeDrop;
    let packDropOver = false;
    let packState = { mode: 'vanilla', packs: [] };
    let packsBusy = false;
    let blockLoadSeq = 0;
    let pendingNumber;
    const undoStack = [];
    const redoStack = [];
    let animator = null;
    let animatorApplying = false;
    let sceneRevision = 0;
    const characterFields = createTransformFields(transformPanel, 'character');
    const blockTransformFields = createTransformFields(blockTransformPanel, 'block');
    const mobFields = createTransformFields(mobTransform, 'mob');

    function formatTimeHMS(ts) {
      const d = new Date(ts);
      const p = n => String(n).padStart(2, '0');
      return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    }

    function updateAutosaveLabel() {
      if (!lastSavedAt) {
        autosaveLabel.textContent = '';
        return;
      }
      autosaveLabel.textContent = t('autosavedAt').replace('{time}', formatTimeHMS(lastSavedAt));
    }

    function imageDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(new Blob([file], { type: 'image/png' }));
      });
    }

    function trackImport(task) {
      pendingImports.add(task);
      task.then(() => pendingImports.delete(task), () => pendingImports.delete(task));
      return task;
    }

    function sceneThumbnail() {
      if (mobs.some(mob => importedModels.has(mob.model) && !importedModels.get(mob.model).gpuTextures)) return;
      if (!hasSceneFrame || assets.background.busy || (blocks.length && !blockAtlas)) return;
      if (characters.some(character => charSkinCache.get(character.skin?.dataUrl) === null)) return;
      const shot = document.createElement('canvas');
      shot.width = 384;
      shot.height = 216;
      const ctx = shot.getContext('2d');
      const scale = Math.min(shot.width / canvas.width, shot.height / canvas.height);
      const width = canvas.width * scale;
      const height = canvas.height * scale;
      ctx.fillStyle = getMatteColor();
      ctx.fillRect(0, 0, shot.width, shot.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, (shot.width - width) / 2, (shot.height - height) / 2, width, height);
      return shot.toDataURL('image/webp', 0.85);
    }

    async function saveScene() {
      if (!writeScene) return true;
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
      const revision = ++saveRevision;
      if (frame) {
        cancelAnimationFrame(frame);
        frame = null;
        drawScene();
      }
      const now = Date.now();
      const { name, blob, dataUrl } = assets.background;
      const payload = {
        characters,
        activeCharId,
        blocks,
        mobs,
        customTextures: [...customTextures.values()].filter(entry => entry.icon).map(({ id, kind, name, blob }) => ({ id, kind, name, blob })),
        importedModels: [...new Set(mobs.map(mob => mob.model))]
          .filter(id => importedModels.has(id))
          .map(id => {
            const { name, bounds, batches, textures, parts } = importedModels.get(id);
            return { id, name, bounds, batches, textures, parts };
          }),
        blockAreaRadius,
        ghostCharacter,
        exportCam,
        viewportCam,
        matchedLens,
        viewMode,
        selection,
        animation: animator ? animator.exportState() : null,
        savedAt: now,
        background: blob || dataUrl ? { name, blob, dataUrl } : null
      };
      try {
        await writeScene(payload, sceneThumbnail());
        if (revision === saveRevision) {
          lastSavedAt = now;
          updateAutosaveLabel();
          if (statusKey === 'sceneSaveError') setStatus('');
        }
        return true;
      } catch (error) {
        console.error('Scene Creator save:', error);
        if (revision === saveRevision) setStatus('sceneSaveError', true);
        return false;
      }
    }

    function scheduleAutosave(delay = 600) {
      if (!writeScene) return;
      clearTimeout(autosaveTimer);
      autosaveTimer = setTimeout(saveScene, delay);
    }

    function t(key) {
      return dictionaries[document.documentElement.lang === 'ru' ? 'ru' : 'en'][key] || key;
    }

    function setStatus(key, error = false, vars = null) {
      statusKey = key;
      statusError = error;
      statusVars = vars;
      let text = key ? t(key) : '';
      if (text && vars) {
        for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, String(v));
      }
      status.textContent = text;
      status.classList.toggle('is-error', error);
    }

    function setExportState() {
      exportButton.disabled = failed || exporting || root.inert;
      exportBlender.disabled = exportSave.disabled = exporting;
      exportCancel.disabled = exporting && (!exportVideoMode || videoFinishing || exportAbortRequested);
      exportClose.disabled = exporting;
      exportForm.setAttribute('aria-busy', String(exporting));
      if (exportTitle) exportTitle.textContent = t(exportVideoMode ? 'exportVideoSettings' : 'exportSettings');
      exportSave.textContent = t(exporting ? 'exporting' : (exportVideoMode ? 'exportVideoSave' : 'saveImage'));
      updateExportOptions();
    }

    function getExportResolution() {
      if (exportPreset.value === 'custom') {
        const w = Math.round(exportWidth.valueAsNumber);
        const h = Math.round(exportHeight.valueAsNumber);
        return [
          Number.isFinite(w) && w >= 1 ? Math.min(w, 4096) : 1600,
          Number.isFinite(h) && h >= 1 ? Math.min(h, 4096) : 900
        ];
      }
      return exportPreset.value.split('x').map(Number);
    }

    function formatAspect(w, h) {
      const gcd = (a, b) => (b ? gcd(b, a % b) : a);
      const d = gcd(w, h) || 1;
      const rw = w / d, rh = h / d;
      return rw <= 32 && rh <= 32 ? `${rw}:${rh}` : `${(w / h).toFixed(2)}:1`;
    }

    let activeExportFormat = 'png';
    let activeVideoFormat = 'mp4';
    let exportVideoMode = false;
    let videoRangeUnit = 'frames';
    let videoRangeFrames = [0, 150];
    let videoFinishing = false;
    let exportAbortRequested = false;
    let activeVideoSessionId = null;
    let activeSsaa = 2;
    let cropState = { panX: 0, panY: 0, zoom: 1 };
    const EXPORT_SETTINGS_KEY = 'burncraft_scene_export_v1';
    const exportDimensions = [exportWidth, exportHeight];
    const lastExportSize = exportDimensions.map(field => field.valueAsNumber);

    function validExportDimension(value) {
      return Number.isInteger(value) && value >= 1 && value <= 4096;
    }

    function restoreExportPreferences() {
      try {
        const saved = JSON.parse(localStorage.getItem(EXPORT_SETTINGS_KEY));
        if (!saved) return;
        if (formatButtons.some(btn => btn.dataset.exportFormat === saved.format)) activeExportFormat = saved.format;
        if (videoFormatButtons.some(btn => btn.dataset.exportVideoFormat === saved.videoFormat)) activeVideoFormat = saved.videoFormat;
        if (saved.videoUnit === 'frames' || saved.videoUnit === 'seconds') videoRangeUnit = saved.videoUnit;
        if (ssaaButtons.some(btn => Number(btn.dataset.exportSsaa) === saved.ssaa)) activeSsaa = saved.ssaa;
        if ([...exportPreset.options].some(option => option.value === saved.preset)) exportPreset.value = saved.preset;
        exportDimensions.forEach((field, i) => {
          const value = saved.customSize?.[i];
          if (validExportDimension(value)) field.value = lastExportSize[i] = value;
        });
        if (Number.isFinite(saved.quality)) exportQuality.value = saved.quality;
        if (Number.isFinite(saved.sharpness)) exportSharpness.value = saved.sharpness;
        if (typeof saved.name === 'string') exportName.value = saved.name.slice(0, exportName.maxLength);
        wantsTransparentBackground = saved.transparent === true;
        const crop = saved.crop;
        if (crop && [crop.panX, crop.panY, crop.zoom].every(Number.isFinite)) {
          cropState = {
            panX: clamp(crop.panX, -0.85, 0.85),
            panY: clamp(crop.panY, -0.85, 0.85),
            zoom: clamp(crop.zoom, 1, 5)
          };
        }
      } catch {}
    }

    function saveExportPreferences() {
      exportDimensions.forEach((field, i) => {
        if (validExportDimension(field.valueAsNumber)) lastExportSize[i] = field.valueAsNumber;
      });
      try {
        localStorage.setItem(EXPORT_SETTINGS_KEY, JSON.stringify({
          format: activeExportFormat,
          videoFormat: activeVideoFormat,
          videoUnit: videoRangeUnit,
          ssaa: activeSsaa,
          preset: exportPreset.value,
          customSize: lastExportSize,
          quality: exportQuality.valueAsNumber,
          sharpness: exportSharpness.valueAsNumber,
          transparent: wantsTransparentBackground,
          name: exportName.value,
          crop: cropState
        }));
      } catch {}
    }

    restoreExportPreferences();

    function computeCropMetrics(w, h) {
      const bg = assets.background.image;
      const baseAspect = bg ? (bg.width / bg.height) : (16 / 9);
      const maxW = 460, maxH = 300;
      const bh = Math.max(48, Math.round(Math.min(maxH, maxW / baseAspect)));
      const bw = Math.max(48, Math.round(bh * baseAspect));
      const exportAspect = w / h;
      const baseCropH = exportAspect <= baseAspect ? bh : (bw / exportAspect);
      const ch = baseCropH / cropState.zoom;
      const cw = ch * exportAspect;
      const zoomFactor = bh / ch;
      return {
        bw,
        bh,
        cw,
        ch,
        left: bw / 2 + cropState.panX * bh - cw / 2,
        top: bh / 2 + cropState.panY * bh - ch / 2,
        cropForRenderer: {
          zoom: zoomFactor,
          offsetX: cropState.panX * zoomFactor,
          offsetY: cropState.panY * zoomFactor,
          baseAspect: bw / bh
        }
      };
    }

    function charEffectiveSkin(ch) {
      const bmp = ch?.skin?.dataUrl ? charSkinCache.get(ch.skin.dataUrl) : null;
      return bmp || defaultSkins[ch?.model ?? 'classic'];
    }

    function renderCharactersPayload() {
      return characters.filter(ch => !ch.hidden).map(ch => {
        const skin = charEffectiveSkin(ch);
        return {
          id: ch.id,
          skin,
          parts: ch.parts,
          slim: skin.height !== 32 && ch.model === 'slim',
          characterRoot: ch.characterRoot
        };
      });
    }

    function renderExportPreview() {
      if (!exportDialog.open || failed) return;
      paint ??= renderer.create(canvas, getComputedStyle(root).getPropertyValue('--color-scene-matte').trim());
      const [w, h] = getExportResolution();
      const format = exportVideoMode ? activeVideoFormat : activeExportFormat;
      const transparent = format !== 'jpeg' && format !== 'mp4' && exportAlpha.checked;
      const m = computeCropMetrics(w, h);

      exportBackdropWrap.style.width = `${m.bw}px`;
      exportBackdropWrap.style.height = `${m.bh}px`;
      if (exportBackdrop.width !== m.bw) exportBackdrop.width = m.bw;
      if (exportBackdrop.height !== m.bh) exportBackdrop.height = m.bh;

      exportCropBox.style.width = `${Math.round(m.cw)}px`;
      exportCropBox.style.height = `${Math.round(m.ch)}px`;
      exportCropBox.style.left = `${Math.round(m.left)}px`;
      exportCropBox.style.top = `${Math.round(m.top)}px`;

      const pw = Math.max(16, Math.round(m.cw));
      const ph = Math.max(16, Math.round(m.ch));
      if (exportPreview.width !== pw) exportPreview.width = pw;
      if (exportPreview.height !== ph) exportPreview.height = ph;

      const charsPayload = renderCharactersPayload();
      const itemTextures = itemRenderTextures();

      // Render dimmed full backdrop
      paint.exportImage(exportBackdrop, {
        characters: charsPayload,
        activeCharId,
        background: assets.background.image,
        cam: exportCam,
        blocks,
        blockVersion,
        mobs,
        itemTextures,
        blockAtlas,
        blockVariantAtlases,
        blockVariantVersion,
        showBackground: true,
        transparent: false
      });

      // Render bright active export crop window
      paint.exportImage(exportPreview, {
        characters: charsPayload,
        activeCharId,
        background: assets.background.image,
        cam: exportCam,
        blocks,
        blockVersion,
        mobs,
        itemTextures,
        blockAtlas,
        blockVariantAtlases,
        blockVariantVersion,
        showBackground: true,
        transparent,
        ssaa: activeSsaa,
        sharpness: exportSharpness.valueAsNumber / 100,
        crop: m.cropForRenderer
      });

      const zoomPct = Math.round(cropState.zoom * 100);
      exportZoom.value = String(clamp(zoomPct, 25, 500));
      if (document.activeElement !== exportZoomInput) exportZoomInput.value = String(zoomPct);
      exportCropReset.disabled = cropState.panX === 0 && cropState.panY === 0 && cropState.zoom === 1;

      const ssaaTag = activeSsaa > 1 ? ` · ${activeSsaa}× SSAA` : '';
      const bgTag = transparent ? t('previewTransparent') : t('previewWithBg');
      if (exportVideoMode) {
        const fps = animator?.getFps() || 30;
        const [f0, f1] = videoRangeFrames;
        const count = Math.max(0, f1 - f0 + 1);
        const secs = (count / fps).toFixed(2);
        exportSummary.textContent = `${w} × ${h} · ${activeVideoFormat.toUpperCase()} · ${fps} fps · ${f0}–${f1} (${secs}s)${ssaaTag} · ${bgTag}`;
      } else {
        const formatTag = format.toUpperCase() + (format !== 'png' ? ` ${exportQuality.value}%` : '');
        const mp = ((w * h) / 1_000_000).toFixed(1);
        exportSummary.textContent = `${w} × ${h} · ${formatAspect(w, h)} · ${mp} MP · ${formatTag}${ssaaTag} · ${bgTag}`;
      }
    }

    function syncVideoRangeUI(editedField) {
      if (!exportVideoRange) return;
      const fps = animator?.getFps() || 30;
      const maxDur = animator?.getDuration() || 150;
      videoRangeFrames[0] = clamp(Math.round(videoRangeFrames[0]), 0, maxDur);
      videoRangeFrames[1] = clamp(Math.round(videoRangeFrames[1]), 0, maxDur);
      for (const btn of videoUnitButtons) {
        btn.disabled = exporting;
        btn.setAttribute('aria-pressed', String(btn.dataset.videoUnit === videoRangeUnit));
      }
      exportStartInput.disabled = exportEndInput.disabled = exporting;
      if (videoRangeUnit === 'seconds') {
        const maxSec = (maxDur / fps).toFixed(3);
        exportStartInput.step = exportEndInput.step = 'any';
        exportStartInput.min = exportEndInput.min = '0';
        exportStartInput.max = exportEndInput.max = maxSec;
        if (editedField !== exportStartInput) exportStartInput.value = (videoRangeFrames[0] / fps).toFixed(3);
        if (editedField !== exportEndInput) exportEndInput.value = (videoRangeFrames[1] / fps).toFixed(3);
      } else {
        exportStartInput.step = exportEndInput.step = '1';
        exportStartInput.min = exportEndInput.min = '0';
        exportStartInput.max = exportEndInput.max = String(maxDur);
        if (editedField !== exportStartInput) exportStartInput.value = String(videoRangeFrames[0]);
        if (editedField !== exportEndInput) exportEndInput.value = String(videoRangeFrames[1]);
      }
      const total = Math.max(0, videoRangeFrames[1] - videoRangeFrames[0] + 1);
      const secs = (total / fps).toFixed(2);
      exportVideoSpan.textContent = t('videoRangeSummary')
        .replace('{frames}', String(total))
        .replace('{secs}', secs)
        .replace('{fps}', String(fps));
    }

    function updateExportOptions(editedField) {
      const custom = exportPreset.value === 'custom';
      const activeFmt = exportVideoMode ? activeVideoFormat : activeExportFormat;
      const noAlpha = activeFmt === 'jpeg' || activeFmt === 'mp4';
      const lossy = exportVideoMode ? activeFmt !== 'gif' : activeFmt !== 'png';
      exportPreset.disabled = exportName.disabled = exporting;
      if (exportImageFormats) exportImageFormats.hidden = exportVideoMode;
      if (exportVideoFormats) exportVideoFormats.hidden = !exportVideoMode;
      if (exportVideoRange) exportVideoRange.hidden = !exportVideoMode;
      if (exportVideoProgress) exportVideoProgress.hidden = !exporting || !exportVideoMode;
      for (const btn of formatButtons) {
        btn.disabled = exporting;
        btn.setAttribute('aria-pressed', String(btn.dataset.exportFormat === activeExportFormat));
      }
      for (const btn of videoFormatButtons) {
        btn.disabled = exporting;
        btn.setAttribute('aria-pressed', String(btn.dataset.exportVideoFormat === activeVideoFormat));
      }
      for (const btn of ssaaButtons) {
        btn.disabled = exporting;
        btn.setAttribute('aria-pressed', String(Number(btn.dataset.exportSsaa) === activeSsaa));
      }
      exportExt.textContent = `.${exportVideoMode ? activeFmt : (activeFmt === 'jpeg' ? 'jpg' : activeFmt)}`;
      document.getElementById('sceneExportSize').hidden = !custom;
      exportWidth.disabled = exportHeight.disabled = exportSwap.disabled = !custom || exporting;
      document.getElementById('sceneExportFramingNote').hidden = !custom ||
        !(exportWidth.valueAsNumber > 0 && exportHeight.valueAsNumber > 0) ||
        exportWidth.valueAsNumber * 9 === exportHeight.valueAsNumber * 16;
      document.getElementById('sceneExportQualityField').hidden = !lossy;
      exportQuality.disabled = !lossy || exporting;
      exportSharpness.disabled = exportSharpnessInput.disabled = exporting;
      exportAlpha.disabled = noAlpha || exporting;
      exportAlpha.checked = !noAlpha && wantsTransparentBackground;
      const alphaHint = document.getElementById('sceneExportAlphaHint');
      if (alphaHint) {
        alphaHint.hidden = !noAlpha;
        if (noAlpha) alphaHint.textContent = t(exportVideoMode ? 'mp4AlphaHint' : 'jpegBackground');
      }
      const qualityPercentage = `${exportQuality.value}%`;
      document.getElementById('sceneExportQualityValue').value = qualityPercentage;
      exportQuality.setAttribute('aria-valuetext', qualityPercentage);
      exportSharpness.setAttribute('aria-valuetext', `${exportSharpness.value}%`);
      if (editedField !== exportSharpnessInput) exportSharpnessInput.value = exportSharpness.value;
      if (exportVideoMode) syncVideoRangeUI(editedField);
      renderExportPreview();
    }

    function activeCam() {
      return viewMode === 'camera' ? exportCam : { ...viewportCam, ...(matchedLens || scenePrefs.view) };
    }

    function snapshot(includeBackground = false) {
      const state = structuredClone({ exportCam, characters, activeCharId, blocks, mobs, animation: animator ? animator.exportState() : null });
      if (includeBackground === true) {
        const {name,blob,dataUrl} = assets.background;
        state.connectedBackground = {name,blob,dataUrl};
      }
      return state;
    }

    function updateHistory() {
      undo.disabled = !pendingNumber && !undoStack.length;
      redo.disabled = Boolean(pendingNumber) || !redoStack.length;
    }

    function record(before) {
      if (animator && animator.isAutoKeyEnabled() && !animatorApplying) {
        animator.autoKeyDiff(before);
      }
      const current = { exportCam, characters, activeCharId, blocks, mobs, animation: animator ? animator.exportState() : null };
      if (JSON.stringify(before) === JSON.stringify(current)) return;
      sceneRevision++;
      undoStack.push(before);
      if (undoStack.length > 64) undoStack.shift();
      redoStack.length = 0;
      updateHistory();
    }

    function restore(state) {
      sceneRevision++;
      ({ exportCam, characters, activeCharId, blocks, mobs } = state);
      if (state.connectedBackground) {
        const bg = assets.background;
        bg.image?.close();
        Object.assign(bg,{revision:bg.revision+1,image:null,blob:null,name:'',dataUrl:'',busy:false,errorKey:''});
        restoreBackground(state.connectedBackground);
        updateAsset('background');
      }
      touchBlocks();
      if (animator) {
        animatorApplying = true;
        animator.importState(state.animation, { preserveOpen: true });
        animatorApplying = false;
      }
      for (const ch of characters) {
        ch.characterRoot ||= defaultCharacterRoot();
        if (ch.skin) ensureCharSkinBitmap(ch.skin);
      }
      if (!activeChar()) activeCharId = characters[0]?.id ?? null;
      syncActiveCharRefs();
      updateAsset('skin');
      updatePose();
      updateBlockPanel();
      if (!mobPanel.hidden) renderMobCatalog();
      scheduleDraw();
    }

    function stepHistory(from, to) {
      commitNumber();
      if (!from.length || drag) return;
      to.push(snapshot(!!from.at(-1).connectedBackground));
      restore(from.pop());
      updateHistory();
    }

    function commitNumber(activeField) {
      if (!pendingNumber) return;
      const { before } = pendingNumber;
      pendingNumber = null;
      record(before);
      updateHistory();
      updatePose(activeField);
    }

    function bindNumber(input, apply) {
      input.addEventListener('input', () => {
        if (drag || !Number.isFinite(input.valueAsNumber)) return;
        if (pendingNumber?.input !== input) {
          commitNumber(input);
          pendingNumber = { input, before: snapshot() };
        }
        apply(input.valueAsNumber);
        updatePose(input);
        updateHistory();
        scheduleDraw();
      });
      const commit = () => {
        commitNumber();
        updatePose();
      };
      input.addEventListener('change', commit);
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', event => {
        if (event.key === 'Escape' && pendingNumber?.input === input) {
          const { before } = pendingNumber;
          pendingNumber = null;
          restore(before);
          updateHistory();
        }
        if (event.key === 'Escape' || event.key === 'Enter') {
          event.preventDefault();
          input.blur();
        }
      });
    }

    function multiObjectTargets() {
      const out = [];
      for (const c of selectedCharsList()) {
        out.push({
          partId: `char:${c.id}`,
          view: geometry?.charViews?.get(c.id)?.whole || null,
          data: structuredClone(c.characterRoot),
          apply(property, vector) { c.characterRoot[property] = vector; }
        });
      }
      for (const m of selectedMobsList()) {
        out.push({
          partId: `mob:${m.id}`,
          view: geometry?.mobViews?.get(m.id)?.get('root') || null,
          data: structuredClone(m.transforms.root || mobTools.defaultTransform),
          apply(property, vector) {
            const cur = m.transforms.root || mobTools.defaultTransform;
            if ((cur[property] || [0, 0, 0]).every((v, i) => v === vector[i])) return;
            m.transforms.root = { ...cur, [property]: vector };
          }
        });
      }
      for (const b of selectedBlocksList()) {
        out.push({
          partId: `block:${blockCellKey(b.cell)}`,
          view: null,
          data: structuredClone(b.transform || blockTools.defaultTransform),
          apply(property, vector) {
            if (!b.transform && vector.every((v, i) => v === blockTools.defaultTransform[property][i])) return;
            b.transform = { ...(b.transform || blockTools.defaultTransform), [property]: vector };
            touchBlocks();
          }
        });
      }
      return out;
    }

    function transformTargets(block) {
      if (block) {
        return [{
          data: structuredClone(block.transform || blockTools.defaultTransform),
          apply(property, vector) {
            if (!block.transform && vector.every((value, i) => value === blockTools.defaultTransform[property][i])) return;
            block.transform = { ...(block.transform || blockTools.defaultTransform), [property]: vector };
            touchBlocks();
          }
        }];
      }
      if (isWholeSelected()) {
        return [{
          partId: 'whole',
          data: structuredClone(characterRoot),
          apply(property, vector) { characterRoot[property] = vector; }
        }];
      }
      return selection.map(partId => ({
        partId,
        data: structuredClone(parts[partId]),
        apply(property, vector) { parts[partId][property] = vector; }
      }));
    }

    function mobTargets() {
      const mob = activeMob();
      if (!mob) return [];
      const part = selectedMobPart;
      return [{
        partId: part,
        data: structuredClone(mob.transforms[part] || mobTools.defaultTransform),
        apply(property, vector) {
          const current = mob.transforms[part] || mobTools.defaultTransform;
          if ((current[property] || [0, 0, 0]).every((value, i) => value === vector[i])) return;
          mob.transforms[part] = { ...current, [property]: vector };
        }
      }];
    }

    function scaleTargets(targets, index, factor, uniform) {
      const { min, max } = vectorConfigs.scale;
      if (uniform) {
        const values = targets.flatMap(({ data }) => data.scale);
        factor = clamp(factor, min / Math.min(...values), max / Math.max(...values));
      }
      for (const { data, apply } of targets) {
        apply('scale', data.scale.map((value, i) =>
          uniform || i === index ? clamp(value * factor, min, max) : value
        ));
      }
      return factor;
    }

    function createTransformFields(panel, kind) {
      const isBlock = kind === 'block';
      const container = panel.querySelector('[data-transform-fields]');
      container.append(document.getElementById('sceneTransformFields').content.cloneNode(true));
      const lock = container.querySelector('.scene-lock-btn');
      const isLocked = () => scaleLocks[kind];
      lock.addEventListener('click', () => {
        scaleLocks[kind] = !isLocked();
        lock.setAttribute('aria-pressed', String(isLocked()));
        drawGuides();
      });

      const fields = {};
      for (const section of container.querySelectorAll('[data-scene-vector]')) {
        const property = section.dataset.sceneVector;
        if (isBlock && property === 'pivot') {
          section.hidden = true;
          continue;
        }
        const { min, max, step, scrubRate, decimals } = isBlock && property === 'position'
          ? vectorConfigs.blockPosition
          : vectorConfigs[property];
        const unit = isBlock && property === 'position' ? blockTools.size : 1;
        const labelKey = unit === 1 ? property : 'blockOffset';
        section.querySelector('[data-scene-text]').dataset.sceneText = labelKey;
        const snap = property === 'rotation' ? 5 : property === 'scale' || unit !== 1 ? 0.5 : 0;
        const row = document.createElement('div');
        row.className = 'scene-vector-fields';
        fields[property] = axes.map((axis, index) => {
          const label = document.createElement('label');
          label.className = 'scene-axis';
          label.dataset.axis = axis;
          const badge = document.createElement('span');
          badge.textContent = axis;
          const input = document.createElement('input');
          input.type = 'number';
          input.className = 'ui-focus';
          input.step = step;
          if (Number.isFinite(min)) input.min = String(min);
          if (Number.isFinite(max)) input.max = String(max);
          label.append(badge, input);
          row.append(label);

          function getTargets() {
            if (totalSelectedObjects() > 1) return multiObjectTargets();
            if (kind === 'mob') return mobTargets();
            if (!isBlock) return transformTargets();
            const block = blockTransformMode && activeBlock();
            return block ? transformTargets(block) : [];
          }

          function applyEdit(targets, value, uniform) {
            const base = (targets.at(-1).data[property] || [0, 0, 0])[index];
            const delta = value * unit - base;
            if (property === 'scale' && uniform) {
              scaleTargets(targets, index, (base + delta) / base, true);
              return;
            }
            for (const { data, partId, apply } of targets) {
              const vector = [...(data[property] || [0, 0, 0])];
              const prevVal = vector[index];
              const next = prevVal + delta;
              vector[index] = property === 'rotation'
                ? Math.round(next)
                : clamp(Number((next / unit).toFixed(2)) * unit, min * unit, max * unit);
              apply(property, vector);
              if (property === 'pivot') {
                const deltaP = vector[index] - prevVal;
                if (deltaP !== 0) {
                  const limit = vectorConfigs.position.max;
                  const isMobTarget = kind === 'mob' || (typeof partId === 'string' && partId.startsWith('mob:'));
                  const sc = isMobTarget && partId !== 'root'
                    ? (geometry?.mobViews.get(selectedMobId)?.get(partId)?.partScale || data.scale || [1, 1, 1])
                    : (data.scale || [1, 1, 1]);
                  const deltaVec = [0, 0, 0];
                  deltaVec[index] = deltaP * (sc[index] || 1);
                  if (isMobTarget && partId !== 'root' && !String(partId).startsWith('mob:')) {
                    const model = mobTools.models.get(activeMob()?.model);
                    const partDef = model?.parts.find(p => p.id === partId);
                    const baseRot = partDef?.rot ? renderer.joint(partDef.rot) : v => v;
                    const userRot = renderer.joint(data.rotation || [0, 0, 0]);
                    const posShift = baseRot(userRot(deltaVec));
                    apply('position', data.position.map((v, i) => clamp(v + posShift[i], -limit, limit)));
                  } else {
                    const rotFn = renderer.joint(data.rotation || [0, 0, 0]);
                    const worldShift = rotFn(deltaVec);
                    const isWholeOrRoot = partId === 'whole' || partId === 'root' || String(partId).startsWith('char:') || String(partId).startsWith('mob:');
                    apply('position', data.position.map((v, i) => clamp(v + (isWholeOrRoot ? worldShift[i] - deltaVec[i] : worldShift[i]), -limit, limit)));
                  }
                }
              }
            }
          }

          badge.addEventListener('pointerdown', event => {
            if (event.button !== 0 || drag) return;
            const targets = getTargets();
            if (!targets.length) return;
            event.preventDefault();
            commitNumber();
            const before = snapshot();
            const start = (targets.at(-1).data[property] || [0, 0, 0])[index] / unit;
            badge.setPointerCapture(event.pointerId);
            const onMove = move => {
              const fine = move.shiftKey && property !== 'scale' ? 0.25 : 1;
              const interval = move.ctrlKey && snap ? snap : 10 ** -decimals;
              const delta = (move.clientX - event.clientX) * scrubRate * fine;
              const value = start + Math.round(delta / interval) * interval;
              applyEdit(targets, clamp(value, min, max), isLocked() || move.shiftKey);
              updatePose();
              scheduleDraw();
            };
            const onEnd = end => {
              badge.removeEventListener('pointermove', onMove);
              badge.removeEventListener('pointerup', onEnd);
              badge.removeEventListener('pointercancel', onEnd);
              badge.removeEventListener('lostpointercapture', onEnd);
              if (end.type === 'pointercancel') restore(before);
              else record(before);
            };
            badge.addEventListener('pointermove', onMove);
            badge.addEventListener('pointerup', onEnd);
            badge.addEventListener('pointercancel', onEnd);
            badge.addEventListener('lostpointercapture', onEnd);
          });

          function editNumber(value, uniform) {
            if (!Number.isFinite(value) || drag) return;
            if (pendingNumber?.input !== input) {
              commitNumber(input);
              const targets = getTargets();
              if (!targets.length) return;
              pendingNumber = { input, before: snapshot(), targets };
            }
            applyEdit(pendingNumber.targets, clamp(value, min, max), uniform);
            updatePose(input);
            updateHistory();
            scheduleDraw();
          }

          input.addEventListener('input', () => editNumber(input.valueAsNumber, isLocked()));
          input.addEventListener('change', () => commitNumber());
          input.addEventListener('blur', () => {
            commitNumber();
            updatePose();
          });
          input.addEventListener('keydown', event => {
            const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
            if (direction && ((event.ctrlKey && snap) || (event.shiftKey && property === 'scale'))) {
              event.preventDefault();
              commitNumber();
              const interval = event.ctrlKey && snap ? snap : Number(step);
              const value = input.valueAsNumber + direction * interval;
              editNumber(value, isLocked() || event.shiftKey);
              commitNumber();
            }
            if (event.key === 'Escape' && pendingNumber) {
              const { before } = pendingNumber;
              pendingNumber = null;
              restore(before);
              updateHistory();
            }
            if (event.key === 'Enter' || event.key === 'Escape') {
              commitNumber();
              input.blur();
            }
          });
          return { input, badge, unit, labelKey };
        });
        section.append(row);
      }
      window.BurnStudioEnhanceNumbers?.(container);
      return { fields, lock };
    }

    function syncTransformFields(panel, vector, activeField) {
      panel.lock.title = t('uniformScale');
      for (const [property, fields] of Object.entries(panel.fields)) {
        const vec = vector[property] || [0, 0, 0];
        fields.forEach(({ input, badge, unit, labelKey }, i) => {
          badge.title = t('scrubAxis');
          input.setAttribute('aria-label', `${t(labelKey)} ${axes[i]}`);
          if (input !== activeField) input.value = Number((vec[i] / unit).toFixed(2));
        });
      }
    }

    const { catalogPageSize, catalogCardLimit, extendCatalogWindow } = window.BurnStudioCatalog;
    const mobIcons = new Map();
    let mobWindow;
    let mobScrollFrame;
    let mobSearchTimer;
    let mobCategory = 'all';

    function touchMobIconCache(id, srcCanvas) {
      if (mobIcons.has(id)) {
        const existing = mobIcons.get(id);
        mobIcons.delete(id);
        mobIcons.set(id, existing);
        return existing;
      }
      if (!srcCanvas) return null;
      const copy = document.createElement('canvas');
      copy.width = srcCanvas.width;
      copy.height = srcCanvas.height;
      copy.getContext('2d').drawImage(srcCanvas, 0, 0);
      mobIcons.set(id, copy);
      while (mobIcons.size > catalogCardLimit) {
        const oldest = mobIcons.keys().next().value;
        mobIcons.delete(oldest);
      }
      return copy;
    }

    const locale = () => document.documentElement.lang === 'ru' ? 'ru' : 'en';
    const mobName = id => {
      const option = id.startsWith('item:') && itemCatalog?.byVariant.get(id.slice(5));
      return option ? itemName(option.group.id) : mobTools.models.get(id)?.[locale()] || id;
    };
    const normalizeMobSearch = value => value.toLowerCase().replaceAll('ё', 'е');
    let mobCatalogKey;
    let mobObjectsKey;
    let mobPartsKey;

    function hydrateMobIcons(canvases) {
      const missingIds = [...new Set(canvases.filter(c => !mobIcons.has(c.dataset.mobIcon)).map(c => c.dataset.mobIcon))];
      if (!missingIds.length) return;
      mobTools.ensureMobTextures(missingIds).then(() => {
        for (const canvasEl of canvases) {
          if (!canvasEl.isConnected) continue;
          const id = canvasEl.dataset.mobIcon;
          const cached = touchMobIconCache(id);
          if (cached) {
            canvasEl.getContext('2d').drawImage(cached, 0, 0);
          } else if (mobTools.drawIcon(canvasEl, id)) {
            touchMobIconCache(id, canvasEl);
          }
        }
      });
    }

    function makeMobCard(model, lang, full, pendingIcons) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'scene-tool scene-block-tile ui-press ui-press--on-dark ui-focus';
      button.dataset.mobModel = model.id;
      button.title = t('mobAdd').replace('{name}', model[lang]);
      button.setAttribute('aria-label', button.title);
      button.disabled = full;
      const icon = document.createElement('canvas');
      icon.width = icon.height = 32;
      icon.dataset.mobIcon = model.id;
      icon.setAttribute('aria-hidden', 'true');
      const cached = touchMobIconCache(model.id);
      if (cached) icon.getContext('2d').drawImage(cached, 0, 0);
      else pendingIcons.push(icon);
      button.append(icon, document.createTextNode(model[lang]));
      return button;
    }

    function makePlayerCard(fullChars) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'scene-tool scene-block-tile scene-mob-player-tile ui-press ui-press--on-dark ui-focus';
      button.dataset.addPlayer = '1';
      button.disabled = fullChars;
      button.title = t('playerCardHint');
      button.setAttribute('aria-label', t('playerCardTitle'));
      const icon = document.createElement('img');
      icon.className = 'scene-mob-player-icon';
      icon.src = 'assets/NoAcc.png';
      icon.alt = '';
      icon.width = 20;
      icon.height = 20;
      icon.decoding = 'async';
      const label = document.createElement('span');
      label.className = 'scene-mob-player-label';
      label.textContent = t('playerCardTitle');
      button.append(icon, label);
      return button;
    }

    function renderMobPage(start, end) {
      const pendingIcons = [];
      const cards = [];
      if (mobWindow.hasPlayer && start === 0) cards.push(makePlayerCard(mobWindow.fullChars));
      for (const model of mobWindow.results.slice(start, end)) {
        cards.push(makeMobCard(model, mobWindow.lang, mobWindow.full, pendingIcons));
      }
      if (pendingIcons.length) requestAnimationFrame(() => hydrateMobIcons(pendingIcons));
      return cards;
    }

    function extendMobWindow() {
      mobScrollFrame = null;
      if (!mobWindow || mobPanel.hidden) return;
      extendCatalogWindow(mobList, mobWindow, renderMobPage, mobWindow.hasPlayer && mobWindow.start === 0 ? 1 : 0);
    }

    function renderMobCatalog() {
      clearTimeout(mobSearchTimer);
      const lang = locale();
      const rawQuery = mobSearch.value.trim();
      const query = normalizeMobSearch(rawQuery);
      const full = mobs.length >= mobTools.maxMobs;
      const fullChars = characters.length >= 32;
      const hasPlayer = mobCategory === 'all' && (!query || normalizeMobSearch('player игрок персонаж').includes(query));
      for (const button of mobPanel.querySelectorAll('[data-mob-cat]')) {
        button.setAttribute('aria-pressed', String(button.dataset.mobCat === mobCategory));
      }
      const key = JSON.stringify([lang, mobCategory, query, full, fullChars]);
      if (key === mobCatalogKey) return;
      mobCatalogKey = key;
      if (mobScrollFrame != null) cancelAnimationFrame(mobScrollFrame);
      mobScrollFrame = null;

      const results = mobTools.catalog.filter(model =>
        (mobCategory === 'all' || model.cat === mobCategory)
        && normalizeMobSearch(`${model.id} ${model.en} ${model.ru}`).includes(query)
      );
      mobCount.textContent = t('mobCount').replace('{count}', results.length);
      mobWindow = { lang, full, fullChars, hasPlayer, results, start: 0, end: Math.min(catalogPageSize, results.length), scrollTop: 0 };
      mobList.replaceChildren(...renderMobPage(0, mobWindow.end));
      mobList.scrollTop = 0;
      mobEmpty.hidden = (results.length > 0 || hasPlayer) && !full;
      mobEmpty.textContent = full ? t('mobLimit').replace('{count}', mobTools.maxMobs) : t('noMobsFound');
    }

    const ruPartTokens = {
      left: 'лев.', right: 'прав.', front: 'передн.', hind: 'задн.', back: 'задн.',
      middle: 'средн.', upper: 'верхн.', lower: 'нижн.', top: 'верх', bottom: 'низ',
      head: 'голова', body: 'туловище', arm: 'рука', arms: 'руки', leg: 'нога', legs: 'ноги',
      wing: 'крыло', base: 'основа', tip: 'кончик', tail: 'хвост', neck: 'шея',
      jaw: 'челюсть', beak: 'клюв', ear: 'ухо', horn: 'рог', fin: 'плавник',
      paddle: 'ласт', gills: 'жабры', tendril: 'усик', tentacle: 'щупальце',
      ribcage: 'грудина', nose: 'нос', hat: 'шляпа', rim: 'поля', eye: 'глаз', eyes: 'глаза',
      mouth: 'рот', foot: 'ступня', feet: 'лапы', rod: 'стержень', wind: 'вихрь',
      shell: 'панцирь', lid: 'крышка', lock: 'замок', cushion: 'подушка',
      mushroom: 'гриб', corals: 'кораллы', coral: 'коралл', flower: 'цветок',
      tongue: 'язык', mane: 'грива', jacket: 'куртка', sleeve: 'рукав', pants: 'штаны',
      haunch: 'бедро', shoulder: 'плечо', stick: 'перекладина', hump: 'горб',
      bristle: 'щетина', segment: 'сегмент', spike: 'шип', inner: 'внутренний', outer: 'внешний'
    };

    function mobPartName(id) {
      if (id === 'root') return t('mobWhole');
      if (dictionaries[locale()]?.[id]) return t(id);
      if (locale() === 'ru') {
        const clean = id.replace(/([a-z])([A-Z])/g, '$1_$2').replace(/(\D)(\d+)$/, '$1_$2').toLowerCase();
        const words = clean.split('_').map(w => ruPartTokens[w] || w);
        const text = words.join(' ');
        return text[0].toUpperCase() + text.slice(1);
      }
      return id.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ')
        .replace(/^\w/, ch => ch.toUpperCase());
    }

    function updateMobPanel(activeField) {
      if (!objectPanelOpen()) return;
      const panel = mobObjects.parentElement;
      const visibleObjects = mobs.filter(item => objectPanelFor(item) === panel);
      const selMobs = selectedMobsList().filter(item => objectPanelFor(item) === panel);
      const mob = visibleObjects.find(item => item.id === selectedMobId) || selMobs.at(-1);
      const multiMob = selMobs.length > 1 || isMixedSelection();
      const mixed = isMixedSelection();
      const imported = importedModels.has(mob?.model);
      const itemId = mob?.model.startsWith('item:') ? mob.model.slice(5) : null;
      const showCharacters = panel === mobPanel;
      mobObjects.hidden = visibleObjects.length === 0 && (!showCharacters || characters.length === 0);
      mobTransform.hidden = !mob;
      mobDelete.disabled = selMobs.length === 0 && !mob;
      const mobHiddenState = (selMobs.length ? selMobs : (mob ? [mob] : [])).every(item => Boolean(item.hidden)) && (selMobs.length > 0 || Boolean(mob));
      if (mobHide) {
        mobHide.disabled = selMobs.length === 0 && !mob;
        mobHide.setAttribute('aria-pressed', String(mobHiddenState));
        const hideLabel = t(mobHiddenState ? 'showObject' : 'hideObject');
        mobHide.title = hideLabel;
        mobHide.setAttribute('aria-label', hideLabel);
      }
      const key = JSON.stringify([
        locale(),
        panel.id,
        Boolean(itemCatalog),
        showCharacters ? characters.map(c => [c.id, c.skin?.name || '', Boolean(c.hidden)]) : [],
        visibleObjects.map(item => [item.id, item.model, Boolean(item.hidden)])
      ]);
      if (key !== mobObjectsKey) {
        mobObjectsKey = key;
        const nodes = [new Option(t(panel === itemsPanel ? 'selectItem' : panel === modelsPanel ? 'selectModel' : 'mobSelect'), '')];
        if (showCharacters && characters.length) {
          const charGroup = document.createElement('optgroup');
          charGroup.label = t('playersGroup');
          characters.forEach((item, idx) => {
            const base = t('charDefaultName').replace('{n}', String(idx + 1));
            const labelBase = item.skin?.name ? `${base} (${item.skin.name})` : base;
            const label = item.hidden ? `${labelBase} (${t('hiddenTag')})` : labelBase;
            charGroup.appendChild(new Option(label, `char:${item.id}`));
          });
          nodes.push(charGroup);
        }
        if (showCharacters && characters.length && visibleObjects.length) {
          nodes.push(document.createElement('hr'));
        }
        if (visibleObjects.length) {
          const mobGroup = document.createElement('optgroup');
          mobGroup.label = t('mobsGroup');
          const totals = new Map();
          for (const item of visibleObjects) {
            const name = mobName(item.model);
            totals.set(name, (totals.get(name) || 0) + 1);
          }
          const occurrences = new Map();
          const options = [];
          for (const item of visibleObjects) {
            const name = mobName(item.model);
            const number = (occurrences.get(name) || 0) + 1;
            occurrences.set(name, number);
            const baseLabel = totals.get(name) > 1 ? `${name} ${number}` : name;
            options.push(new Option(item.hidden ? `${baseLabel} (${t('hiddenTag')})` : baseLabel, `mob:${item.id}`));
          }
          if (showCharacters) {
            mobGroup.append(...options);
            nodes.push(mobGroup);
          } else {
            nodes.push(...options);
          }
        }
        mobSelect.replaceChildren(...nodes);
      }
      mobSelect.value = mob ? `mob:${mob.id}` : '';
      if (!mob) return;
      updateItemVariants(itemId, multiMob);
      document.getElementById('sceneMobTextureRow').hidden = imported && !itemId;
      document.getElementById('sceneMobCustomTexRow').hidden = imported;
      mobPart.parentElement.hidden = Boolean(itemId);
      const partKey = JSON.stringify([locale(), mob.model]);
      if (partKey !== mobPartsKey) {
        mobPartsKey = partKey;
        mobPart.replaceChildren(new Option(mobPartName('root'), 'root'),
          ...mobTools.models.get(mob.model).parts.map(part => new Option(part.name || mobPartName(part.id), part.id)));
      }
      if (multiMob) selectedMobPart = 'root';
      mobPart.value = selectedMobPart;
      mobPart.disabled = multiMob;
      document.getElementById('sceneMobRoundingRow').hidden = imported;
      mobRounding.disabled = mixed || selMobs.some(item => importedModels.has(item.model));
      const roundingValues = selMobs.flatMap(item => {
        const keys = selectedMobPart === 'root' ? ['root', ...mobTools.models.get(item.model).parts.map(part => part.id)] : [selectedMobPart];
        return keys.map(key => item.rounding?.[key] ?? item.rounding?.root ?? 0);
      });
      syncRounding(mobRounding, roundingValues, activeField);
      if (mobTexturePicker) {
        if (mixed) {
          mobTexturePicker.update({ value: '', disabled: true });
        } else {
          const allSameCustom = selMobs.length <= 1
            ? (mob.customTexture?.name || '')
            : (selMobs.every(m => m.customTexture?.dataUrl && m.customTexture.dataUrl === mob.customTexture?.dataUrl) ? (mob.customTexture?.name || '') : '');
          const firstSrc = mob.textureSource || '';
          const allSameSrc = selMobs.length <= 1 || selMobs.every(m => (m.textureSource || '') === firstSrc && !m.customTexture);
          mobTexturePicker.update({ value: allSameSrc ? firstSrc : '', disabled: imported && !itemId, customLabel: allSameCustom });
        }
      }
      if (mobCustomTexBtn) mobCustomTexBtn.disabled = mixed || imported;
      if (mobCustomTexClear) {
        mobCustomTexClear.disabled = mixed;
        mobCustomTexClear.hidden = mixed || !selMobs.some(m => Boolean(m.customTexture?.dataUrl));
      }
      mobReset.disabled = selectedMobPart === 'root'
        ? !selMobs.some(m => Object.keys(m.transforms).length > 0)
        : !mob.transforms[selectedMobPart];
      syncTransformFields(mobFields, mob.transforms[selectedMobPart] || mobTools.defaultTransform, activeField);
    }

    function selectMob(id, part = 'root', keepMulti = false) {
      commitNumber();
      if (!keepMulti) {
        selectedMobIds.clear();
        selectedCharIds.clear();
        selectedBlockCells.clear();
        if (id) selectedMobIds.add(id);
      }
      selectedMobId = id;
      selectedMobPart = part;
      hoveredHandle = undefined;
      canvas.classList.remove('has-handle');
      updateMobPanel();
      drawGuides();
      animator?.refreshUI();
    }

    function inspectorForMob(id) {
      return objectPanelFor(mobs.find(mob => mob.id === id));
    }

    function objectPanelFor(mob) {
      if (mob?.model.startsWith('item:')) return itemsPanel;
      if (mob?.model.startsWith('import:')) return modelsPanel;
      return mobPanel;
    }

    function pickMob(point) {
      if (!geometry) return;
      if (!geometry.hasPickData) drawScene({ forcePick: true });
      const hit = geometry?.pickMob(...point);
      selectMob(hit?.mobId, hit?.mobId === selectedMobId ? hit?.part : 'root');
    }

    function addPlayer() {
      if (drag || characters.length >= 32) return;
      const id = nextCharId++;
      const occupied = new Set([
        ...characters.map(c => `${c.characterRoot.position[0]},${c.characterRoot.position[2]}`),
        ...mobs.map(m => `${m.position[0]},${m.position[2]}`)
      ]);
      const base = viewportCam.target.map(v => Math.round(v / 20) * 20);
      let slot = 0;
      let pos;
      do {
        const col = slot % 5;
        const row = Math.floor(slot / 5);
        pos = [base[0] + (col % 2 === 0 ? 1 : -1) * Math.floor((col + 1) / 2) * 20, 0, base[2] - row * 20];
        slot++;
      } while (occupied.has(`${pos[0]},${pos[2]}`));
      change(() => {
        const created = makeCharacter(id, pos);
        characters.push(created);
        activeCharId = id;
        selectedCharIds.clear();
        selectedCharIds.add(id);
        selectedMobIds.clear();
        selectedBlockCells.clear();
        syncActiveCharRefs();
        selection = ['whole'];
      });
      renderMobCatalog();
      openInspector(characterPanel.id);
      updateAsset('skin');
      animator?.refreshUI();
    }

    function addMob(model) {
      if (drag || mobs.length >= mobTools.maxMobs) return;
      const id = nextMobId++;
      const cells = new Set([
        ...mobs.map(({ position: [x, , z] }) => `${x},${z}`),
        ...characters.map(c => `${c.characterRoot.position[0]},${c.characterRoot.position[2]}`)
      ]);
      const base = viewportCam.target.map(value => Math.round(value / 20) * 20);
      let slot = 0;
      let position;
      do {
        const col = slot % 5;
        const row = Math.floor(slot / 5);
        position = [base[0] + (col % 2 === 0 ? 1 : -1) * (1 + Math.floor(col / 2)) * 20, 0, base[2] - row * 20];
        slot++;
      } while (cells.has(`${position[0]},${position[2]}`));
      change(() => {
        mobs.push({ id, model, position, transforms: {} });
        selectedMobId = id;
        selectedMobPart = 'root';
        selectedMobIds.clear();
        selectedMobIds.add(id);
        selectedCharIds.clear();
        selectedBlockCells.clear();
      });
      if (!mobPanel.hidden) renderMobCatalog();
      if (!itemsPanel.hidden) renderItems();
      mobSelect.focus({ preventScroll: true });
      animator?.refreshUI();
    }

    function registerImportedModel(asset, images) {
      importedModels.set(asset.id, asset);
      mobTools.models.set(asset.id, {
        id: asset.id, en: asset.name, ru: asset.name, texKeys: [], parts: asset.parts || [],
        rootOffset: [0, 0, 0], rootScale: [1, 1, 1], rootFaces: [],
        _restCenter: asset.bounds[0].map((v, i) => (v + asset.bounds[1][i]) / 2),
        imported: asset
      });
      if (images) {
        asset.gpuTextures = images.map(image => ({ image }));
      } else {
        trackImport(Promise.all(asset.textures.map(blob => createImageBitmap(blob))).then(bitmaps => {
          if (importedModels.get(asset.id) !== asset) {
            bitmaps.forEach(bitmap => bitmap.close());
            return;
          }
          asset.gpuTextures = bitmaps.map(image => ({ image }));
          scheduleDraw();
        }).catch(error => {
          console.error(error);
          setStatus('modelInvalid', true);
        }));
      }
    }

    const customTextures = new Map();
    const customControls = Object.fromEntries(['Item', 'Block'].map(kind => [kind,
      Object.fromEntries(['File', 'Upload', 'Status', 'List'].map(part =>
        [part, document.getElementById(`sceneCustom${kind}${part}`)]))]));
    const isCustomBlock = id => typeof id === 'string' && id.startsWith('custom_');

    function customMessage(kind, key = '') {
      const status = customControls[kind].Status;
      status.textContent = key ? t(key) : '';
      status.hidden = !key;
    }

    function syncCustomBlockDefs() {
      if (!blockAtlas && [...customTextures.values()].some(entry => entry.kind === 'Block' && entry.icon)) {
        blockAtlas = { defs: new Map(), materials: [] };
      }
      if (!blockAtlas) return;
      for (const [id, entry] of customTextures) {
        const def = entry.kind === 'Block' && blockVariantAtlases.get(id)?.defs.get(id);
        if (def) blockAtlas.defs.set(id, def);
      }
    }

    function renderCustomTextures() {
      for (const [kind, { List }] of Object.entries(customControls)) {
        List.replaceChildren(...[...customTextures.values()].filter(entry => entry.kind === kind && entry.icon)
          .map(({ id, name, icon }) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'scene-tool scene-block-tile ui-press ui-press--on-dark ui-focus';
            button.title = name;
            const thumb = document.createElement('canvas');
            thumb.width = thumb.height = 32;
            thumb.setAttribute('aria-hidden', 'true');
            thumb.getContext('2d').drawImage(icon, 0, 0);
            const label = document.createElement('span');
            label.textContent = name;
            button.append(thumb, label);
            if (kind === 'Block') {
              button.dataset.blockId = id;
              button.setAttribute('aria-pressed', String(id === selectedBlock && effectiveBlockTool() === 'place'));
            } else {
              button.addEventListener('click', () => addItem(id));
            }
            return button;
          }));
        List.hidden = !List.childElementCount;
      }
    }

    async function prepareCustomTexture(entry) {
      const image = await createImageBitmap(entry.blob);
      let retained = false;
      try {
        if (image.width > 2048 || image.height > 2048) throw new RangeError('customTextureSize');
        if (customTextures.get(entry.id) !== entry) return;
        const icon = document.createElement('canvas');
        icon.width = icon.height = 32;
        const scale = 32 / Math.max(image.width, image.height);
        const w = image.width * scale, h = image.height * scale;
        const ctx = icon.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, (32 - w) / 2, (32 - h) / 2, w, h);
        if (entry.kind === 'Block') {
          blockVariantAtlases.set(entry.id, blockTools.customAtlas(entry.id, entry.name, image));
          touchBlockVariants();
          retained = true;
        }
        entry.icon = icon;
        syncCustomBlockDefs();
        renderCustomTextures();
        updateBlockPanel();
        scheduleDraw();
      } finally {
        if (!retained) image.close();
      }
    }

    for (const [kind, { Upload, File }] of Object.entries(customControls)) {
      const upload = blob => {
        if (root.hidden || root.inert || !blob || Upload.disabled) return;
        const entry = { id: 'custom_' + crypto.randomUUID().replaceAll('-', ''),
          kind, name: blob.name.replace(/\.[^.]+$/, '') || blob.name, blob };
        customTextures.set(entry.id, entry);
        customMessage(kind, 'reading');
        Upload.disabled = true;
        trackImport(prepareCustomTexture(entry).then(() => {
          if (customTextures.get(entry.id) !== entry) return;
          customMessage(kind);
          scheduleAutosave();
        }).catch(error => {
          if (customTextures.get(entry.id) !== entry) return;
          customTextures.delete(entry.id);
          customMessage(kind, error instanceof RangeError ? 'customTextureSize' : 'readError');
        }).finally(() => { Upload.disabled = false; }));
      };
      Upload.addEventListener('click', () => File.click());
      File.addEventListener('change', () => {
        upload(File.files[0]);
        File.value = '';
      });
      Upload.addEventListener('dragover', event => { event.preventDefault(); });
      Upload.addEventListener('drop', event => {
        event.preventDefault();
        event.stopPropagation();
        upload(event.dataTransfer.files[0]);
      });
    }

    function itemMessage(key) {
      itemStatus.textContent = key ? t(key) : '';
      itemStatus.hidden = !key;
    }

    function itemName(id) {
      return window.BurnStudioCatalog.itemName(itemCatalog, id);
    }

    async function ensureItemModel(id) {
      const key = `item:${id}`;
      if (!importedModels.has(key)) {
        const custom = customTextures.get(id);
        if (custom?.kind === 'Item') {
          const source = URL.createObjectURL(custom.blob);
          try {
            const catalog = { entries: { [id]: { layers: [id] } } };
            const { images, ...asset } = await window.BurnStudioSceneImport.makeItem(catalog, id, { [id]: source }, 64);
            registerImportedModel({ ...asset, id: key, name: custom.name }, images);
          } finally {
            URL.revokeObjectURL(source);
          }
          return key;
        }
        const { images, ...asset } = await window.BurnStudioSceneImport.makeItem(itemCatalog, id);
        const group = itemCatalog.byVariant.get(id)?.group;
        const name = itemName(group?.id || id);
        registerImportedModel({ ...asset, id: key, name }, images);
      }
      return key;
    }

    function itemTextureEntry(mob) {
      const { model } = mob;
      if (!model.startsWith('item:') || customTextures.has(model.slice(5))) return;
      const source = mob.textureSource || '';
      const invoke = window.__TAURI__?.core?.invoke;
      if (!invoke || source === 'vanilla' || (!source && packState.mode !== 'pack')) return;
      const key = JSON.stringify([model, source]);
      if (itemPackModels.has(key)) return itemPackModels.get(key);
      const entry = {};
      itemPackModels.set(key, entry);
      entry.promise = (async () => {
        await loadItemCatalog();
        const id = model.slice(5);
        const item = itemCatalog.entries[id];
        if (!item || itemPackModels.get(key) !== entry) return;
        const api = window.BurnStudioSceneImport;
        const overrides = await invoke('load_item_pack_textures', { keys: api.itemTextureKeys(item), source });
        if (!Object.keys(overrides).length || itemPackModels.get(key) !== entry) return;
        const { images, batches } = await api.makeItem(itemCatalog, id, overrides);
        if (itemPackModels.get(key) !== entry) return;
        entry.asset = { batches, gpuTextures: images.map(image => ({ image })) };
        scheduleDraw();
        renderExportPreview();
      })().catch(error => {
        console.error('Scene Creator item texture pack:', error);
      });
      return entry;
    }

    function itemRenderTextures() {
      const textures = new Map();
      for (const mob of mobs) {
        const asset = itemTextureEntry(mob)?.asset;
        if (asset) textures.set(mob.id, asset);
      }
      return textures;
    }

    async function addItem(id) {
      if (addingItem || drag) return;
      if (mobs.length >= mobTools.maxMobs) {
        itemMessage('modelLimit');
        return;
      }
      addingItem = true;
      itemList.setAttribute('aria-busy', 'true');
      itemMessage('reading');
      try {
        const key = await trackImport(ensureItemModel(id));
        itemMessage('');
        addMob(key);
      } catch (error) {
        console.error(error);
        itemMessage('itemLoadError');
      } finally {
        addingItem = false;
        itemList.removeAttribute('aria-busy');
      }
    }

    function hydrateItemIcons() {
      if (!itemsPanel.hidden) window.BurnStudioCatalog.hydrateItemIcons(itemList, itemCatalog);
    }

    function renderItemPage(start, end) {
      return itemWindow.results.slice(start, end).map(group =>
        window.BurnStudioCatalog.makeItemCard(itemCatalog, group, itemName(group.id), itemWindow.full));
    }

    function renderItems() {
      clearTimeout(itemSearchTimer);
      if (!itemCatalog || itemsPanel.hidden) return;
      const query = normalizeMobSearch(itemSearch.value.trim().replaceAll('_', ' '));
      const full = mobs.length >= mobTools.maxMobs;
      const key = JSON.stringify([locale(), query, full]);
      if (itemWindow?.key === key) {
        hydrateItemIcons();
        return;
      }
      if (itemScrollFrame != null) cancelAnimationFrame(itemScrollFrame);
      itemScrollFrame = null;
      const results = window.BurnStudioCatalog.findItems(itemCatalog, query);
      itemWindow = { key, results, full, start: 0, end: Math.min(catalogPageSize, results.length), scrollTop: 0 };
      itemList.replaceChildren(...renderItemPage(0, itemWindow.end));
      itemList.scrollTop = 0;
      itemCount.textContent = t('itemCount').replace('{count}', results.length);
      itemMessage(full ? 'modelLimit' : results.length ? '' : 'noItems');
      requestAnimationFrame(hydrateItemIcons);
    }

    function loadItemCatalog() {
      itemLoad ??= window.BurnStudioCatalog.loadItems().then(catalog => {
        itemCatalog = catalog;
      }).catch(error => {
        itemLoad = null;
        throw error;
      });
      return itemLoad;
    }

    async function openItems() {
      itemRetry.hidden = true;
      if (!itemCatalog) itemMessage('reading');
      try {
        await loadItemCatalog();
        if (!itemsPanel.hidden) {
          renderItems();
          updateMobPanel();
        }
      } catch (error) {
        console.error(error);
        itemMessage('itemLoadError');
        itemRetry.hidden = false;
      }
    }

    function updateItemVariants(id, disabled) {
      const row = itemVariant.parentElement;
      const info = id && itemCatalog?.byVariant.get(id);
      row.hidden = !info || info.group.variants.length < 2;
      if (id && !itemCatalog && !itemLoad) {
        loadItemCatalog().then(() => updateMobPanel()).catch(console.error);
      }
      if (row.hidden) return;
      const { group, value } = info;
      const key = `${locale()}:${group.id}`;
      if (itemVariant.dataset.group !== key) {
        itemVariant.dataset.group = key;
        itemVariant.replaceChildren(...window.BurnStudioCatalog.itemOptions(itemCatalog, group));
      }
      itemVariant.value = value;
      itemVariant.disabled = disabled || changingItem;
    }

    async function changeItemVariant() {
      const mob = activeMob();
      const id = itemVariant.value;
      if (!mob || changingItem || drag) return;
      changingItem = true;
      itemVariant.disabled = true;
      try {
        const key = await trackImport(ensureItemModel(id));
        if (mobs.includes(mob)) change(() => { mob.model = key; });
      } catch (error) {
        console.error(error);
        setStatus('itemLoadError', true);
      } finally {
        changingItem = false;
        updateMobPanel();
        if (activeMob() === mob && !itemVariant.parentElement.hidden && !itemVariant.disabled) itemVariant.focus();
      }
    }

    itemSearch.addEventListener('input', () => {
      clearTimeout(itemSearchTimer);
      itemSearchTimer = setTimeout(renderItems, 120);
    });
    itemList.addEventListener('scroll', () => {
      if (itemScrollFrame != null) return;
      itemScrollFrame = requestAnimationFrame(() => {
        itemScrollFrame = null;
        if (!itemWindow || itemsPanel.hidden) return;
        extendCatalogWindow(itemList, itemWindow, renderItemPage);
        hydrateItemIcons();
      });
    }, { passive: true });
    new ResizeObserver(hydrateItemIcons).observe(itemList);
    itemRetry.addEventListener('click', openItems);
    itemVariant.addEventListener('change', () => {
      trackImport(changeItemVariant());
    });
    itemList.addEventListener('click', event => {
      const id = event.target.closest('[data-scene-item]')?.dataset.sceneItem;
      if (id) trackImport(addItem(id));
    });

    async function importModel(files) {
      if (!files.length || modelDrop.disabled) return;
      modelError.textContent = '';
      modelDrop.disabled = true;
      modelDrop.setAttribute('aria-busy', 'true');
      modelAction.textContent = t('reading');
      try {
        if (mobs.length >= mobTools.maxMobs) throw { key: 'modelLimit' };
        const { images, ...asset } = await window.BurnStudioSceneImport.load(files, scenePrefs.allowHeavyModels);
        if (mobs.length >= mobTools.maxMobs || drag) throw { key: 'modelLimit' };
        asset.id = `import:${crypto.randomUUID()}`;
        registerImportedModel(asset, images);
        openInspector(modelsPanel.id);
        addMob(asset.id);
      } catch (error) {
        if (!error.key) console.error(error);
        modelError.textContent = t(error.key || 'modelInvalid');
      } finally {
        modelDrop.disabled = false;
        modelDrop.removeAttribute('aria-busy');
        modelAction.textContent = t('chooseModel');
      }
    }

    modelDrop.addEventListener('click', () => modelFiles.click());
    modelFiles.addEventListener('change', () => {
      trackImport(importModel([...modelFiles.files]));
      modelFiles.value = '';
    });

    mobList.addEventListener('scroll', () => {
      if (mobScrollFrame == null) mobScrollFrame = requestAnimationFrame(extendMobWindow);
    }, { passive: true });
    mobList.addEventListener('click', event => {
      if (event.target.closest('[data-add-player]')) {
        addPlayer();
        return;
      }
      const button = event.target.closest('[data-mob-model]');
      if (button) addMob(button.dataset.mobModel);
    });
    for (const button of mobPanel.querySelectorAll('[data-mob-cat]')) {
      button.addEventListener('click', () => {
        mobCategory = button.dataset.mobCat || 'all';
        renderMobCatalog();
      });
    }
    mobSearch.addEventListener('input', () => {
      clearTimeout(mobSearchTimer);
      mobSearchTimer = setTimeout(renderMobCatalog, 120);
    });
    mobSelect.addEventListener('change', () => {
      const value = mobSelect.value;
      if (value.startsWith('char:')) {
        const id = Number(value.slice(5));
        if (!id) return;
        activeCharId = id;
        syncActiveCharRefs();
        selection = ['whole'];
        openInspector(characterPanel.id);
        updateAsset('skin');
        return;
      }
      if (value.startsWith('mob:')) {
        selectMob(Number(value.slice(4)) || undefined);
        return;
      }
      selectMob(undefined);
    });
    mobPart.addEventListener('change', () => selectMob(selectedMobId, mobPart.value));
    mobCustomTexBtn?.addEventListener('click', () => {
      if (selectedMobsList().length && !drag && !isMixedSelection()) mobCustomTexInput?.click();
    });
    mobCustomTexClear?.addEventListener('click', () => {
      const selMobs = selectedMobsList();
      if (!selMobs.length || drag || isMixedSelection()) return;
      change(() => {
        for (const m of selMobs) delete m.customTexture;
      });
    });
    mobCustomTexInput?.addEventListener('change', () => {
      const file = mobCustomTexInput.files?.[0];
      mobCustomTexInput.value = '';
      const selMobs = selectedMobsList();
      if (!file || !selMobs.length || isMixedSelection() || !/\.png$/i.test(file.name) || file.size > 4 * 1024 * 1024) return;
      trackImport(importMobTexture(file, selMobs));
    });

    async function importMobTexture(file, selMobs) {
      try {
        const hdr = new Uint8Array(await file.slice(0, 8).arrayBuffer());
        const sig = [137, 80, 78, 71, 13, 10, 26, 10];
        if (!sig.every((b, i) => b === hdr[i])) return;
        const dataUrl = await imageDataUrl(file);
        change(() => {
          for (const m of selMobs) {
            m.customTexture = { name: file.name, dataUrl };
            delete m.textureSource;
          }
        });
      } catch {}
    }
    mobReset.addEventListener('click', () => {
      const selMobs = selectedMobsList();
      const mob = activeMob();
      if (!selMobs.length && !mob || drag) return;
      change(() => {
        if (selectedMobPart === 'root') {
          for (const m of (selMobs.length ? selMobs : [mob])) m.transforms = {};
        } else if (mob) {
          delete mob.transforms[selectedMobPart];
        }
      });
    });
    mobHide?.addEventListener('click', () => {
      const selMobs = selectedMobsList();
      const targets = selMobs.length ? selMobs : (activeMob() ? [activeMob()] : []);
      if (!targets.length || drag) return;
      const nextHidden = !targets.every(m => Boolean(m.hidden));
      change(() => {
        for (const m of targets) m.hidden = nextHidden;
      });
    });
    mobDelete.addEventListener('click', () => {
      const selMobs = selectedMobsList();
      const targets = selMobs.length ? selMobs : (activeMob() ? [activeMob()] : []);
      if (!targets.length || drag) return;
      change(() => {
        for (const m of targets) {
          const idx = mobs.indexOf(m);
          if (idx >= 0) mobs.splice(idx, 1);
        }
        selectedMobIds.clear();
        selectedMobId = undefined;
        selectedMobPart = 'root';
      });
      if (!mobPanel.hidden) {
        renderMobCatalog();
        mobSearch.focus({ preventScroll: true });
      } else if (!itemsPanel.hidden) {
        renderItems();
        itemSearch.focus({ preventScroll: true });
      } else {
        modelDrop.focus({ preventScroll: true });
      }
    });

    function updateBlockTransform(activeField) {
      const selBlocks = selectedBlocksList();
      const block = blockTransformMode && (activeBlock() || selBlocks.at(-1));
      const mixed = isMixedSelection();
      const multiBlocks = selBlocks.length > 1;
      blockTransformPanel.hidden = !block;
      blockSelectEmpty.hidden = !blockAtlas || !blockTransformMode || Boolean(block);
      blockResetTransform.disabled = Boolean(drag) || !selBlocks.some(b => Boolean(b.transform));
      if (blockHideSelected) {
        const bTargets = selBlocks.length ? selBlocks : (block ? [block] : []);
        const bHidden = bTargets.length > 0 && bTargets.every(b => Boolean(b.hidden));
        blockHideSelected.disabled = Boolean(drag) || !bTargets.length;
        blockHideSelected.setAttribute('aria-pressed', String(bHidden));
        const hideLabel = t(bHidden ? 'showObject' : 'hideObject');
        blockHideSelected.title = hideLabel;
        blockHideSelected.setAttribute('aria-label', hideLabel);
      }
      if (!block) return;
      const lang = document.documentElement.lang === 'ru' ? 'ru' : 'en';
      const mat = blockAtlas?.materials.find(item => item.id === block.id);
      const custom = customTextures.get(block.id);
      blockTransformTitle.textContent = mixed
        ? t('selectedObjectsCount').replace('{n}', String(totalSelectedObjects()))
        : multiBlocks
          ? t('selectedBlocksCount').replace('{n}', String(selBlocks.length))
          : (custom?.name || (mat ? mat[lang] : t('selectedBlock')));
      if (custom?.icon && !multiBlocks && !mixed) {
        drawBlockIcon(blockSelectedSwatch, custom);
      } else if (mat && !multiBlocks && !mixed) {
        drawBlockIcon(blockSelectedSwatch, mat);
      } else {
        drawBlockIcon(blockSelectedSwatch, null);
      }
      if (blockTexturePicker) {
        if (mixed || selBlocks.some(b => isCustomBlock(b.id)) || custom) {
          blockTexturePicker.update({ value: '', disabled: true });
        } else {
          const firstSrc = block.textureSource || '';
          const allSame = selBlocks.length <= 1 || selBlocks.every(b => (b.textureSource || '') === firstSrc);
          blockTexturePicker.update({ value: allSame ? firstSrc : '', disabled: false });
        }
      }
      const rot = ((Number(block.rot) || 0) % 360 + 360) % 360;
      const anyCanFlip = !mixed && selBlocks.some(b => Boolean(blockAtlas?.defs.get(b.id)?.top));
      const half = anyCanFlip && block.half === 'top' ? 'top' : 'bottom';
      for (const button of blockTransformPanel.querySelectorAll('[data-selected-rot]')) {
        button.disabled = mixed;
        button.setAttribute('aria-pressed', String(!mixed && Number(button.dataset.selectedRot) === rot));
      }
      if (selectedRotInput) {
        selectedRotInput.disabled = mixed;
        if (activeField !== selectedRotInput) {
          selectedRotInput.value = mixed ? '' : String(rot);
        }
      }
      for (const button of blockTransformPanel.querySelectorAll('[data-selected-half]')) {
        button.disabled = !anyCanFlip;
        button.setAttribute('aria-pressed', String(anyCanFlip && button.dataset.selectedHalf === half));
      }
      syncTransformFields(blockTransformFields, block.transform || blockTools.defaultTransform, activeField);
    }

    function effectiveSkin() {
      return charEffectiveSkin(activeChar());
    }

    function syncCharSubTabs(ch) {
      const hasChar = Boolean(ch);
      if (charSubtabsEl) charSubtabsEl.hidden = !hasChar;
      for (const btn of charSubTabButtons) {
        btn.setAttribute('aria-pressed', String(btn.dataset.charTab === charSubTab));
      }
      charPartsSection.hidden = !hasChar;
      if (charSkinSection) charSkinSection.hidden = !hasChar || charSubTab !== 'skin';
      posesSection.hidden = !hasChar || charSubTab !== 'poses';
    }

    function updateCharObjectsUI() {
      const ch = activeChar();
      if (charSelectEl) {
        const opts = characters.length
          ? characters.map(item => {
              const base = t('animCharacter').replace('{n}', item.id);
              const named = item.skin?.name ? `${base} (${item.skin.name})` : base;
              const label = item.hidden ? `${named} (${t('hiddenTag')})` : named;
              return new Option(label, String(item.id));
            })
          : [new Option(t('charSelect'), '')];
        charSelectEl.replaceChildren(...opts);
        charSelectEl.disabled = characters.length === 0;
        charSelectEl.value = ch ? String(ch.id) : '';
      }
      if (charAddBtn) charAddBtn.disabled = characters.length >= 32;
      if (charEmptyEl) charEmptyEl.hidden = Boolean(ch);
      charDeleteBtn.disabled = !ch;
      if (charHideBtn) {
        const selChars = selectedCharsList();
        const cTargets = selChars.length ? selChars : (ch ? [ch] : []);
        const cHidden = cTargets.length > 0 && cTargets.every(c => Boolean(c.hidden));
        charHideBtn.disabled = !cTargets.length;
        charHideBtn.setAttribute('aria-pressed', String(cHidden));
        const hideLabel = t(cHidden ? 'showObject' : 'hideObject');
        charHideBtn.title = hideLabel;
        charHideBtn.setAttribute('aria-label', hideLabel);
      }
      syncCharSubTabs(ch);
      if (!ch) transformPanel.hidden = true;
    }

    function updateAsset(kind) {
      const asset = assets[kind];
      const ch = kind === 'skin' ? activeChar() : null;
      const hasImage = kind === 'skin' ? Boolean(ch?.skin?.dataUrl) : Boolean(asset.image);
      const capital = kind === 'skin' ? 'Skin' : 'Background';
      asset.drop.setAttribute('aria-busy', String(asset.busy));
      asset.action.textContent = t(asset.busy ? 'reading' : hasImage ? `replace${capital}` : `choose${capital}`);
      const name = kind === 'skin' ? (ch?.skin?.name || '') : asset.name;
      const hint = asset === activeDrop ? t('dropHere') : name || t(`${kind}Hint`);
      asset.hint.textContent = hint;
      asset.hint.title = name;
      asset.error.textContent = asset.errorKey ? t(asset.errorKey) : '';
      asset.clear.hidden = !hasImage;
      if (kind === 'skin') {
        const skin = effectiveSkin();
        model.disabled = !ch || skin.height === 32;
        model.value = model.disabled ? 'classic' : (ch?.model ?? 'classic');
        model.title = skin.height === 32 ? t('legacyModel') : '';
        const s = (skin.width || 64) / 64;
        const cw = skinPreview.canvas.width;
        const chh = skinPreview.canvas.height;
        skinPreview.imageSmoothingEnabled = false;
        skinPreview.clearRect(0, 0, cw, chh);
        skinPreview.drawImage(skin, 8 * s, 8 * s, 8 * s, 8 * s, 0, 0, cw, chh);
        skinPreview.drawImage(skin, 40 * s, 8 * s, 8 * s, 8 * s, 0, 0, cw, chh);
        updatePose();
      }
    }

    function resetVector(id) {
      const ch = activeChar();
      if (!ch) return;
      if (id === 'whole') {
        ch.characterRoot = defaultCharacterRoot();
        characterRoot = ch.characterRoot;
        return;
      }
      const { position, rotation, scale } = initialParts[id];
      Object.assign(parts[id], { position: [...position], rotation: [...rotation], scale: [...scale], pivot: [0, 0, 0] });
    }

    function isInitial(id) {
      if (id === 'whole') {
        const def = defaultCharacterRoot();
        const hasPivot = (characterRoot.pivot || [0, 0, 0]).some(v => v !== 0);
        return !hasPivot && ['position', 'rotation', 'scale'].every(property =>
          characterRoot[property].every((value, i) => value === def[property][i])
        );
      }
      const hasPivot = (parts[id].pivot || [0, 0, 0]).some(v => v !== 0);
      return !hasPivot && ['position', 'rotation', 'scale'].every(property =>
        parts[id][property].every((value, i) => value === initialParts[id][property][i])
      );
    }

    function hasOuter(id) {
      return effectiveSkin().height !== 32 || id === 'head';
    }

    function updateHint() {
      const hint = document.getElementById('sceneMoveHint');
      if (flyMode) {
        hint.textContent = navigation.hint(t, activeHotkeys(), flySpeedMult, flyLookActive);
        hint.title = hint.textContent;
        return;
      }
      const current = currentTool();
      const transformHint = {
        position: blockPanelOpen ? 'blockMoveSnapHint' : 'moveSnapHint',
        rotation: 'rotationSnapHint',
        scale: 'scaleSnapHint'
      }[current];
      const hintKey = !itemsPanel.hidden ? 'itemHint' : !modelsPanel.hidden ? 'modelHintSelect' : !mobPanel.hidden ? 'mobHint'
        : blockPanelOpen ? (blockTransformMode ? 'blockTransformHint' : effectiveBlockTool() === 'remove' ? 'removeBlockHint' : 'placeBlockHint') : current === 'frame'
        ? (viewMode === 'camera' ? 'frameHintCam' : 'frameHint3d')
        : (viewMode === 'camera' ? 'poseHintCam' : 'poseHint3d');
      hint.textContent = transformHint ? `${t(transformHint)} · ${t(hintKey)}` : t(hintKey);
      hint.title = hint.textContent;
    }

    function updateBlockPanel() {
      document.getElementById('sceneBlockCount').textContent = `${t('blockCount').replace('{count}', blocks.length)} / ${blockTools.maxBlocks}`;
      updateBlockTransform();
      document.getElementById('sceneBlocksActions').hidden = !blockAtlas;
      document.getElementById('sceneBlocksCoords').hidden = !blockAtlas;
      blockRetry.hidden = !blockLoadFailed;
      blockStatus.textContent = blockLoading
        ? t('loadingBlocks')
        : blockLoadFailed ? t('blockLoadError')
          : blockAtlas?.version ? `Minecraft Java ${blockAtlas.version}` : '';
      const activeTool = blockTransformMode ? 'select' : effectiveBlockTool();
      blockPlaceSettings.hidden = activeTool === 'select';
      blockPalette.hidden = activeTool === 'select';
      blockAt.textContent = t({ select: 'selectBlockAt', remove: 'removeBlock', place: 'placeBlock' }[activeTool]);
      blockAt.disabled = activeTool === 'place' && !selectedBlock;
      blockClear.disabled = blocks.length === 0;
      blockAreaInput.value = blockAreaRadius;
      blockAreaValue.textContent = `${blockAreaRadius * 2} × ${blockAreaRadius * 2}`;
      ghostCharCheckbox.checked = ghostCharacter;
      for (const button of blockPanel.querySelectorAll('[data-block-tool]')) {
        button.setAttribute('aria-pressed', String(button.dataset.blockTool === activeTool));
      }
      for (const button of blockPanel.querySelectorAll('[data-block-layer]')) {
        button.setAttribute('aria-pressed', String(button.dataset.blockLayer === (blockInFloor ? 'in' : 'on')));
      }
      for (const button of blockPanel.querySelectorAll('[data-block-rot]')) {
        button.setAttribute('aria-pressed', String(Number(button.dataset.blockRot) === blockRot));
      }
      if (blockRotInput && document.activeElement !== blockRotInput) {
        blockRotInput.value = String(blockRot);
      }
      for (const button of blockPanel.querySelectorAll('[data-block-half]')) {
        const canFlip = blockAtlas?.defs.get(selectedBlock)?.top;
        button.disabled = !canFlip;
        button.setAttribute('aria-pressed', String(button.dataset.blockHalf === (canFlip ? blockHalf : 'bottom')));
      }
      for (const button of blockPanel.querySelectorAll('[data-block-cat]')) {
        button.setAttribute('aria-pressed', String(button.dataset.blockCat === blockCategory));
      }
      for (const list of [blockList, customControls.Block.List]) {
        const previous = list.querySelector('[aria-pressed="true"]');
        const current = effectiveBlockTool() === 'place' && selectedBlock
          ? Array.from(list.children).find(button => button.dataset.blockId === selectedBlock)
          : null;
        if (previous !== current) {
          previous?.setAttribute('aria-pressed', 'false');
          current?.setAttribute('aria-pressed', 'true');
        }
      }
    }

    let blockWindow;
    let blockScrollFrame;
    let blockSearchTimer;

    function drawBlockIcon(canvasEl, mat) {
      if (!canvasEl) return;
      const ctx = canvasEl.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      if (!mat) return;
      if (mat.icon) {
        ctx.drawImage(mat.icon, 0, 0, canvasEl.width, canvasEl.height);
        return;
      }
      const vSlot = vanillaBlockIcons?.byId.get(mat.id);
      if (vSlot && vanillaBlockIcons?.iconBitmap) {
        const sz = vanillaBlockIcons.iconSize || 32;
        ctx.drawImage(vanillaBlockIcons.iconBitmap, vSlot.col * sz, vSlot.row * sz, sz, sz, 0, 0, canvasEl.width, canvasEl.height);
        return;
      }
      if (!blockAtlas?.iconBitmap) return;
      const sz = blockAtlas.iconSize || 32;
      ctx.drawImage(blockAtlas.iconBitmap, mat.col * sz, mat.row * sz, sz, sz, 0, 0, canvasEl.width, canvasEl.height);
    }

    function makeBlockCard(block, lang) {
      return window.BurnStudioCatalog.makeBlockCard(block, lang,
        block.id === selectedBlock && effectiveBlockTool() === 'place', drawBlockIcon);
    }

    function renderBlockPage(start, end) {
      return blockWindow.results.slice(start, end).map(block => makeBlockCard(block, blockWindow.lang));
    }

    function extendBlockWindow() {
      blockScrollFrame = null;
      if (!blockWindow || !blockPanelOpen) return;
      extendCatalogWindow(blockList, blockWindow, renderBlockPage);
    }

    function renderBlocksList() {
      clearTimeout(blockSearchTimer);
      updateBlockPanel();
      if (!blockAtlas) return;
      const lang = document.documentElement.lang === 'ru' ? 'ru' : 'en';
      const query = blockSearch.value.trim().toLowerCase().replaceAll('ё', 'е');
      const filter = JSON.stringify([lang, blockCategory, query]);
      if (blockWindow?.filter === filter) return;
      if (blockScrollFrame != null) cancelAnimationFrame(blockScrollFrame);
      blockScrollFrame = null;
      const results = blockAtlas.materials.filter(block =>
        (blockCategory === 'all' || block.cat === blockCategory) && block.search.includes(query));
      document.getElementById('sceneBlocksEmpty').hidden = results.length > 0;
      blockWindow = { filter, lang, results, start: 0, end: Math.min(catalogPageSize, results.length), scrollTop: 0 };
      blockList.replaceChildren(...renderBlockPage(0, blockWindow.end));
      blockList.scrollTop = 0;
    }

    let blockTask;
    function loadBlocks(force = false) {
      if (!force && blockLoading) return blockTask;
      return blockTask = loadBlockAtlas(force);
    }

    async function loadBlockAtlas(force) {
      if (blockAtlas?.version && !force) return;
      if (blockLoading && !force) return;
      const seq = ++blockLoadSeq;
      if (force) {
        blockAtlas?.image?.close?.();
        if (blockAtlas?.iconBitmap && blockAtlas.iconBitmap !== vanillaBlockIcons?.iconBitmap) {
          blockAtlas.iconBitmap.close?.();
        }
        blockAtlas = null;
        syncCustomBlockDefs();
        blockWindow = null;
      }
      blockLoading = true;
      blockLoadFailed = false;
      updateBlockPanel();
      try {
        const nextAtlas = await blockTools.load();
        if (seq !== blockLoadSeq) {
          nextAtlas.image?.close?.();
          nextAtlas.iconBitmap?.close?.();
          return;
        }
        blockAtlas = nextAtlas;
        touchBlocks();
        syncCustomBlockDefs();
        captureVanillaIcons(blockAtlas);
        if (!vanillaBlockIcons) ensureVanillaBlockIcons();
        if (!selectedBlock || !blockAtlas.defs.has(selectedBlock)) {
          selectedBlock = blockAtlas.materials[0]?.id || [...blockAtlas.defs.keys()][0];
        }
        if (blocks.length) scheduleDraw();
      } catch (error) {
        if (seq !== blockLoadSeq) return;
        blockLoadFailed = true;
        console.error('Scene Creator block textures:', error);
      } finally {
        if (seq === blockLoadSeq) {
          blockLoading = false;
          if (blockPanelOpen) renderBlocksList();
          else updateBlockPanel();
        }
      }
    }

    function openInspector(panelId, preserveSelection = false) {
      if (drag) return;
      commitNumber();
      if (panelId) setInspectorOpen(true);
      const objectPanel = [itemsPanel, modelsPanel].find(panel => panel.id === panelId) || mobPanel;
      if (mobObjects.parentElement !== objectPanel) objectPanel.prepend(mobObjects);
      const objectTitle = document.getElementById('sceneMobObjectsTitle');
      objectTitle.dataset.sceneText = objectPanel === itemsPanel ? 'itemsInScene'
        : objectPanel === modelsPanel ? 'modelsInScene' : 'mobsInScene';
      objectTitle.textContent = t(objectTitle.dataset.sceneText);
      if (!preserveSelection && [itemsPanel.id, modelsPanel.id, mobPanel.id].includes(panelId)) {
        for (const id of selectedMobIds) {
          if (inspectorForMob(id) !== objectPanel) selectedMobIds.delete(id);
        }
        if (inspectorForMob(selectedMobId) !== objectPanel) {
          selectedMobId = [...selectedMobIds].at(-1);
          selectedMobPart = 'root';
        }
      }
      blockPanelOpen = panelId === blockPanel.id;
      if (!blockPanelOpen && !preserveSelection) {
        blockTransformMode = null;
        selectedBlockCell = null;
        selectedBlockCells.clear();
      } else if (!blockPanelOpen) {
        blockTransformMode = null;
      }
      blockPointer = null;
      hoveredCell = null;
      for (const button of inspectorButtons) {
        const id = button.getAttribute('aria-controls');
        button.setAttribute('aria-pressed', String(id === panelId));
        document.getElementById(id).hidden = id !== panelId;
      }
      blockPanel.parentElement.scrollTop = 0;
      hoveredHandle = undefined;
      hoveredPart = null;
      hoveredMob = null;
      hoveredSelectBlock = null;
      syncTools();
      canvas.classList.remove('has-handle', 'is-hover-part');
      if (blockPanelOpen && blockAtlas) {
        renderBlocksList();
        if (!blockAtlas.version) loadBlocks();
      }
      else {
        if (blockPanelOpen) loadBlocks();
        updateBlockPanel();
      }
      if (objectPanelOpen()) updateMobPanel();
      if (!mobPanel.hidden) renderMobCatalog();
      if (!itemsPanel.hidden) openItems();
      updateHint();
      scheduleDraw();
      animator?.refreshUI();
    }

    function setBlockTool(next) {
      if (drag) return;
      if (next !== 'select') blockTool = next;
      setBlockTransformMode(next === 'select' ? 'select' : null);
    }

    function setBlockTransformMode(next) {
      if (drag) return;
      commitNumber();
      blockTransformMode = next;
      hoveredHandle = undefined;
      hoveredCell = null;
      canvas.classList.remove('has-handle');
      syncTools();
      updateBlockPanel();
      updateHint();
      drawGuides();
    }

    function selectPlacedBlock(block, keepMulti = false) {
      if (!keepMulti) {
        selectedBlockCells.clear();
        selectedCharIds.clear();
        selectedMobIds.clear();
        if (block) selectedBlockCells.add(blockCellKey(block.cell));
      }
      selectedBlockCell = block?.cell;
      if (block) {
        blockFields.forEach((field, i) => { field.value = block.cell[i]; });
        clearBlockFormError();
      }
      updateBlockPanel();
      drawGuides();
      animator?.refreshUI();
    }

    blockHideSelected?.addEventListener('click', () => {
      const selBlocks = selectedBlocksList();
      const targets = selBlocks.length ? selBlocks : (activeBlock() ? [activeBlock()] : []);
      if (drag || !targets.length) return;
      const nextHidden = !targets.every(b => Boolean(b.hidden));
      change(() => {
        for (const blk of targets) blk.hidden = nextHidden;
        touchBlocks();
      });
    });

    blockDeleteSelected.addEventListener('click', () => {
      const selBlocks = selectedBlocksList();
      const targets = selBlocks.length ? selBlocks : (activeBlock() ? [activeBlock()] : []);
      if (drag || !targets.length) return;
      commitNumber();
      const before = snapshot();
      for (const blk of targets) {
        const idx = blocks.indexOf(blk);
        if (idx >= 0) blocks.splice(idx, 1);
      }
      touchBlocks();
      selectedBlockCells.clear();
      selectedBlockCell = null;
      setStatus('');
      record(before);
      updateBlockPanel();
      scheduleDraw();
    });

    const normalizeBlockRotation = value => ((Math.round(value) % 360) + 360) % 360;
    function rotatePlacedBlock(block, degrees) {
      const defs = blockAtlas.defs;
      const cells = blockTools.footprint({ ...block, rot: degrees }, defs);
      if (cells.some(cell => !blockTools.validCell(cell))) {
        setStatus('blockOutsideArea');
        return;
      }
      const occupied = getOccupied(defs);
      if (cells.some(cell => occupied.has(cell.join()) && occupied.get(cell.join()) !== block)) {
        setStatus('blockOccupied');
        return;
      }
      block.rot = degrees;
      touchBlocks();
      setStatus('');
    }

    for (const button of blockTransformPanel.querySelectorAll('[data-selected-rot]')) {
      button.addEventListener('click', () => {
        const selBlocks = selectedBlocksList();
        const targets = selBlocks.length ? selBlocks : (activeBlock() ? [activeBlock()] : []);
        if (drag || !targets.length || isMixedSelection()) return;
        const deg = Number(button.dataset.selectedRot);
        change(() => {
          for (const b of targets) rotatePlacedBlock(b, deg);
        });
      });
    }

    for (const button of blockTransformPanel.querySelectorAll('[data-selected-half]')) {
      button.addEventListener('click', () => {
        const selBlocks = selectedBlocksList();
        const targets = (selBlocks.length ? selBlocks : (activeBlock() ? [activeBlock()] : []))
          .filter(b => Boolean(blockAtlas?.defs.get(b.id)?.top));
        if (drag || !targets.length || isMixedSelection()) return;
        const nextHalf = button.dataset.selectedHalf === 'top' ? 'top' : 'bottom';
        if (targets.every(b => (b.half || 'bottom') === nextHalf)) return;
        commitNumber();
        const before = snapshot();
        for (const b of targets) b.half = nextHalf;
        touchBlocks();
        record(before);
        updateBlockPanel();
        scheduleDraw();
      });
    }

    blockResetTransform.addEventListener('click', () => {
      const selBlocks = selectedBlocksList();
      const targets = selBlocks.length ? selBlocks : (activeBlock() ? [activeBlock()] : []);
      if (drag || !targets.some(b => Boolean(b.transform))) return;
      commitNumber();
      const before = snapshot();
      for (const b of targets) delete b.transform;
      touchBlocks();
      record(before);
      updateBlockPanel();
      scheduleDraw();
    });

    function editBlock(cell, remove = effectiveBlockTool() === 'remove', radius = blockTools.cellLimit) {
      if (!blockAtlas || !blockTools.validCell(cell)) return;
      const occupied = getOccupied(blockAtlas.defs);
      const owner = occupied.get(cell.join());
      const block = { id: selectedBlock, cell: [...cell], rot: blockRot,
        half: blockAtlas.defs.get(selectedBlock)?.top ? blockHalf : 'bottom' };
      const cells = blockTools.footprint(block, blockAtlas.defs);
      if (!remove && cells.some(c => !blockTools.validCell(c, radius))) {
        setStatus('blockOutsideArea');
        return;
      }
      if (remove ? !owner : !selectedBlock || cells.some(c => occupied.has(c.join()))) {
        setStatus(remove ? 'noBlockHere' : 'blockOccupied');
        return;
      }
      if (!remove && blocks.length >= blockTools.maxBlocks) {
        setStatus('blockLimit');
        return;
      }
      const before = snapshot();
      if (remove) blocks.splice(blocks.indexOf(owner), 1);
      else blocks.push(block);
      touchBlocks();
      blockFields.forEach((field, i) => { field.value = cell[i]; });
      hoveredCell = null;
      setStatus('');
      record(before);
      updateBlockPanel();
      scheduleDraw();
    }

    let hoveredFigurePart = null;

    function updateFigureSkin() {
      const skin = effectiveSkin();
      const legacy = skin.height === 32;
      const slim = !legacy && model.value === 'slim';
      const armW = slim ? 3 : 4;
      const s = (skin.width || 64) / 64;
      const resScale = Math.min(4, Math.max(1, Math.round(s)));
      figure.classList.toggle('is-slim', slim);

      const rects = {
        head: { base: [8, 8, 8, 8], outer: [40, 8, 8, 8] },
        body: { base: [20, 20, 8, 12], outer: legacy ? null : [20, 36, 8, 12] },
        rightArm: { base: [44, 20, armW, 12], outer: legacy ? null : [44, 36, armW, 12] },
        leftArm: { base: legacy ? [44, 20, armW, 12] : [36, 52, armW, 12], outer: legacy ? null : [52, 52, armW, 12], mirror: legacy },
        rightLeg: { base: [4, 20, 4, 12], outer: legacy ? null : [4, 36, 4, 12] },
        leftLeg: { base: legacy ? [4, 20, 4, 12] : [20, 52, 4, 12], outer: legacy ? null : [4, 52, 4, 12], mirror: legacy }
      };

      for (const button of partButtons) {
        const id = button.dataset.scenePart;
        const partCanvas = button.querySelector('canvas');
        const spec = rects[id];
        const [, , w, h] = spec.base;
        const cw = w * resScale;
        const chh = h * resScale;
        if (partCanvas.width !== cw || partCanvas.height !== chh) {
          partCanvas.width = cw;
          partCanvas.height = chh;
        }
        const ctx = partCanvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, cw, chh);

        const drawFace = (rect) => {
          if (!rect) return;
          ctx.save();
          if (spec.mirror) {
            ctx.translate(cw, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(skin, rect[0] * s, rect[1] * s, rect[2] * s, rect[3] * s, 0, 0, cw, chh);
          ctx.restore();
        };

        if (parts[id].base) drawFace(spec.base);
        if (parts[id].outer && hasOuter(id)) drawFace(spec.outer);
      }
    }

    const primaryPart = () => selection.at(-1) || null;

    function selectionLabel() {
      if (selection.length === 0) return t('noneSelected');
      if (isWholeSelected()) return t('wholeCharacter');
      if (selection.length === 1) return t(selection[0]);
      const key = selection.length < 5 ? 'partsCountFew' : 'partsCountMany';
      return t(key).replace('{n}', String(selection.length));
    }

    function updateFigureLabel() {
      figureLabel.textContent = hoveredFigurePart ? t(hoveredFigurePart) : selectionLabel();
    }

    function syncRounding(field, values, activeField) {
      const value = values[0] ?? 0;
      if (field !== activeField) field.value = value;
      const display = values.some(other => other !== value) ? t('mixedRounding') : `${value}%`;
      field.setAttribute('aria-valuetext', display);
      document.getElementById(`${field.id}Value`).value = display;
    }

    bindNumber(charRounding, value => {
      const targets = isWholeSelected() ? ids : selection;
      for (const character of selectedCharsList()) {
        for (const part of targets) character.parts[part].rounding = value;
      }
    });
    bindNumber(mobRounding, value => {
      for (const mob of selectedMobsList()) {
        if (selectedMobPart === 'root') mob.rounding = { root: value };
        else (mob.rounding ||= {})[selectedMobPart] = value;
      }
    });

    function updatePose(activeField) {
      for (const slider of camSliders) {
        const key = slider.dataset.sceneCam;
        const raw = Math.round(exportCam[key]);
        const value = key === 'yaw' && (raw < -180 || raw > 180) ? angle(raw) : raw;
        const unit = key === 'distance' ? '' : '°';
        const text = `${String(value).replace('-', '−')}${unit}`;
        slider.value = value;
        slider.setAttribute('aria-valuetext', text);
      }
      for (const numInput of camNumInputs) {
        if (numInput === activeField) continue;
        const key = numInput.dataset.sceneCamNum;
        numInput.value = String(Math.round(exportCam[key]));
      }
      projSelect.value = exportCam.ortho ? 'ortho' : 'persp';
      const selChars = selectedCharsList();
      const multiChar = selChars.length > 1 || isMixedSelection();
      const mixed = isMixedSelection();
      if (multiChar && !isWholeSelected()) selection = ['whole'];
      charRounding.disabled = mixed || !selChars.length;
      const roundingParts = isWholeSelected() ? ids : selection;
      syncRounding(charRounding,
        selChars.flatMap(character => roundingParts.map(id => character.parts[id].rounding ?? 0)), activeField);
      reset.disabled = isInitial('whole') && ids.every(isInitial);
      if (wholeCharBtn) wholeCharBtn.setAttribute('aria-pressed', String(isWholeSelected()));
      figure.classList.toggle('scene-is-disabled', multiChar);
      posesSection.classList.toggle('scene-is-disabled', multiChar);
      if (model) model.disabled = mixed || !activeChar() || effectiveSkin().height === 32;
      if (assets.skin?.drop) {
        assets.skin.drop.classList.toggle('scene-is-disabled', mixed || !activeChar());
      }
      allOuter.disabled = mixed;

      for (const button of partButtons) {
        const id = button.dataset.scenePart;
        const hidden = !parts[id].base && !(hasOuter(id) && parts[id].outer);
        button.disabled = multiChar;
        button.setAttribute('aria-pressed', String(!isWholeSelected() && selection.includes(id)));
        button.classList.toggle('is-hidden', hidden);
        const label = hidden ? `${t(id)} · ${t('partHidden')}` : t(id);
        button.setAttribute('aria-label', label);
        button.title = label;
      }
      const ch = activeChar();
      updateCharObjectsUI();
      updateFigureSkin();
      updateFigureLabel();

      const primaryId = ch ? primaryPart() : null;
      updateBlockTransform(activeField);
      updateMobPanel(activeField);
      transformPanel.hidden = (!primaryId && totalSelectedObjects() === 0) || (Boolean(ch) && charSubTab !== 'transform');
      if (primaryId) {
        transformTitle.textContent = mixed
          ? t('selectedObjectsCount').replace('{n}', String(totalSelectedObjects()))
          : multiChar
            ? t('selectedBlocksCount').replace('{n}', String(selChars.length))
            : selectionLabel();
        resetPart.disabled = selection.every(isInitial);
        syncTransformFields(characterFields, isWholeSelected() ? characterRoot : parts[primaryId], activeField);
        const affectedIds = isWholeSelected() ? ids : selection;
        baseLayer.disabled = mixed;
        baseLayer.checked = affectedIds.every(id => parts[id].base);
        baseLayer.indeterminate = !baseLayer.checked && affectedIds.some(id => parts[id].base);
        const outerCapable = affectedIds.filter(hasOuter);
        outerLayer.disabled = mixed || outerCapable.length === 0;
        outerLayer.checked = !outerLayer.disabled && outerCapable.every(id => parts[id].outer);
        outerLayer.indeterminate = !outerLayer.disabled && !outerLayer.checked && outerCapable.some(id => parts[id].outer);
        outerLayer.parentElement.title = outerLayer.disabled ? t('legacyLayers') : '';
      }
      const available = ids.filter(hasOuter);
      allOuter.checked = available.every(id => parts[id].outer);
      allOuter.indeterminate = !allOuter.checked && available.some(id => parts[id].outer);
    }

    function drawGuides() {
      const ch = activeChar();
      const primaryId = ch ? primaryPart() : null;
      const block = blockTransformMode && activeBlock();
      const blockView = block && geometry && blockAtlas
        ? blockTools.blockView(geometry.camera, block, blocks, blockAtlas.defs, getOccupied())
        : null;
      const mobView = geometry?.mobViews.get(selectedMobId)?.get(selectedMobPart);
      const activeCharViews = ch ? geometry?.charViews?.get(ch.id) : null;
      const charHoverView = hoveredPart
        ? ((!characterPanel.hidden && hoveredPart.charId === activeCharId && selection.length > 0 && selectedCharIds.size <= 1 && !isMixedSelection())
          ? (!selection.includes(hoveredPart.part) ? activeCharViews?.[hoveredPart.part] : null)
          : geometry?.charViews?.get(hoveredPart.charId)?.whole)
        : null;
      const hoverMobView = hoveredMob
        ? ((objectPanelOpen() && hoveredMob.mobId === selectedMobId && selectedMobIds.size <= 1 && !isMixedSelection())
          ? (hoveredMob.part !== selectedMobPart ? geometry?.mobViews.get(hoveredMob.mobId)?.get(hoveredMob.part) : null)
          : geometry?.mobViews.get(hoveredMob.mobId)?.get('root'))
        : null;
      const hoverBlockView = hoveredSelectBlock && geometry && blockAtlas
        && !selectedBlockCells.has(blockCellKey(hoveredSelectBlock.cell))
        ? blockTools.blockView(geometry.camera, hoveredSelectBlock, blocks, blockAtlas.defs, getOccupied())
        : null;
      const allSelectedViews = [];
      if (geometry) {
        if (totalSelectedObjects() > 1) {
          for (const cid of selectedCharIds) {
            const v = geometry.charViews?.get(cid)?.whole;
            if (v) allSelectedViews.push(v);
          }
          for (const mid of selectedMobIds) {
            const v = geometry.mobViews?.get(mid)?.get('root');
            if (v) allSelectedViews.push(v);
          }
          if (blockAtlas && selectedBlockCells.size) {
            const occupied = getOccupied();
            for (const b of selectedBlocksList()) {
              const v = blockTools.blockView(geometry.camera, b, blocks, blockAtlas.defs, occupied);
              if (v) allSelectedViews.push(v);
            }
          }
        } else if (!characterPanel.hidden) {
          for (const id of selection) {
            if (activeCharViews?.[id]) allSelectedViews.push(activeCharViews[id]);
          }
        } else if (blockPanelOpen && blockView) {
          allSelectedViews.push(blockView);
        } else if (objectPanelOpen() && mobView) {
          allSelectedViews.push(mobView);
        }
      }
      handles = tools.draw(guides, {
        view: blockPanelOpen ? blockView : objectPanelOpen() ? mobView : characterPanel.hidden ? null : activeCharViews?.[primaryId],
        selectedViews: allSelectedViews,
        hoveredPartView: charHoverView || hoverMobView || hoverBlockView || null,
        model: geometry,
        mode: drag && drag.kind !== 'transform' ? 'frame' : currentTool(),
        hoveredHandle,
        viewMode,
        exportCam,
        dragLabel: drag?.label,
        dragPoint: drag?.currentPoint,
        blockEdit: blockPanelOpen && !blockTransformMode,
        hoveredCell,
        blockGuide: geometry && hoveredCell
          ? blockTools.outline(
            geometry.camera,
            hoveredCell,
            hoveredBlockFrame,
            hoveredBlock,
            blockAtlas?.defs,
            null,
            effectiveBlockTool() === 'remove' && hoveredBlock ? getOccupied() : null
          )
          : null,
        removeBlock: effectiveBlockTool() === 'remove'
      });
    }

    function drawScene(opts = {}) {
      if (failed || root.hidden) return;
      hasSceneFrame = false;
      try {
        paint ??= renderer.create(canvas, getMatteColor());
        const charsPayload = renderCharactersPayload();
        const itemTextures = itemRenderTextures();
        const needPick = Boolean(opts?.forcePick) || (!drag && !playingAnimTick);
        if (!cachedGuidesStyle) cachedGuidesStyle = getComputedStyle(guides);
        geometry = paint({
          characters: charsPayload,
          activeCharId,
          selectedCharIds,
          selectedMobId,
          selectedMobIds,
          picking: needPick,
          background: assets.background.image,
          cam: activeCam(),
          blocks,
          blockVersion,
          mobs,
          itemTextures,
          blockAtlas,
          blockVariantAtlases,
          blockVariantVersion,
          onMobTextureReady: scheduleDraw,
          characterAlpha: (blockPanelOpen && ghostCharacter) ? 0.36 : 1,
          showBackground: viewMode === 'camera',
          drawFloor: viewMode === '3d' ? (ctx, camera) => {
            const ratio = canvas.width / (canvas.getBoundingClientRect().width || canvas.width);
            tools.drawFloorGrid(ctx, camera, ratio, cachedGuidesStyle || getComputedStyle(guides), blockAreaRadius);
          } : null
        });
        const now = performance.now();
        const allowPipNow = (!drag && !playingAnimTick) || (now - lastPipDraw >= 80);
        if (viewMode === '3d' && !pipCollapsed && pipDirty && allowPipNow) {
          lastPipDraw = now;
          if (!drag) pipDirty = false;
          geometry.renderPreview(pipCanvas, {
            characters: charsPayload,
            activeCharId,
            background: assets.background.image,
            cam: exportCam,
            blocks,
            blockVersion,
            mobs,
            itemTextures,
            blockAtlas,
            blockVariantAtlases,
            blockVariantVersion,
            onMobTextureReady: scheduleDraw,
            showBackground: true
          });
        }
        drawGuides();
        hasSceneFrame = true;
      } catch (error) {
        console.error('Scene Creator rendering:', error);
        failed = true;
        paint = null;
        renderError.hidden = false;
        setExportState();
      }
    }

    function scheduleDraw(skipAutosave = false, opts = {}) {
      const skip = typeof skipAutosave === 'boolean' ? skipAutosave : Boolean(skipAutosave?.skipAutosave);
      const viewportOnly = Boolean((typeof skipAutosave === 'object' ? skipAutosave?.viewportOnly : opts?.viewportOnly));
      if (!viewportOnly) pipDirty = true;
      if (!skip) scheduleAutosave(viewportOnly ? 1800 : 600);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        drawScene({ viewportOnly });
      });
    }

    function setViewMode(next) {
      if (drag) return;
      viewMode = next;
      hoveredHandle = undefined;
      hoveredPart = null;
      hoveredMob = null;
      hoveredSelectBlock = null;
      hoveredCell = null;
      canvas.classList.remove('has-handle', 'is-hover-part');
      for (const button of viewButtons) {
        button.setAttribute('aria-pressed', String(button.dataset.sceneView === viewMode));
      }
      pipWrap.hidden = viewMode !== '3d';
      if (!pipWrap.hidden) fitPipBox();
      matchCamBtn.hidden = viewMode !== '3d';
      updateHint();
      scheduleDraw();
      animator?.refreshUI();
    }

    function setMode(next) {
      if (drag) return;
      mode = next;
      hoveredHandle = undefined;
      canvas.classList.remove('has-handle');
      syncTools();
      updateHint();
      drawGuides();
    }

    function currentTool() {
      if (blockPanelOpen) return blockTransformMode;
      return sceneSettingsPanel.hidden ? mode : 'frame';
    }

    function syncTools() {
      const current = currentTool();
      canvas.dataset.tool = current ?? 'frame';
      canvas.classList.toggle('is-block-edit', blockPanelOpen && !blockTransformMode);
      for (const button of toolButtons) {
        button.setAttribute('aria-pressed', String(button.dataset.sceneTool === current));
      }
    }

    function activateTool(next) {
      if (drag) return;
      if (blockPanelOpen) {
        setBlockTransformMode(next === 'frame' ? null : next);
      } else {
        if (!sceneSettingsPanel.hidden) {
          if (next === 'frame') return;
          openInspector(characterPanel.id);
        }
        setMode(next);
      }
    }

    function clearAsset(kind) {
      const asset = assets[kind];
      asset.revision++;
      if (kind === 'skin') {
        const ch = activeChar();
        if (ch) {
          change(() => {
            ch.skin = null;
          });
          updateAsset('skin');
        }
        asset.drop.focus();
        return;
      }
      asset.image?.close();
      Object.assign(asset, { image: null, name: '', blob: null, dataUrl: '', errorKey: '', busy: false });
      updateAsset(kind);
      scheduleDraw();
      asset.drop.focus();
    }

    async function importAsset(kind, files) {
      if (!files.length) return;
      const asset = assets[kind];
      const revision = ++asset.revision;
      const [file] = files;
      const character = kind === 'skin' ? activeChar() : null;
      const accepted = kind === 'skin' ? /\.png$/i : /\.(png|jpe?g|webp)$/i;
      asset.errorKey = '';
      asset.busy = false;

      if (files.length > 1) asset.errorKey = 'oneFile';
      else if (!accepted.test(file.name)) asset.errorKey = `${kind}Type`;
      else if (file.size > limits[kind]) asset.errorKey = `${kind}Size`;
      if (asset.errorKey) {
        updateAsset(kind);
        return;
      }

      asset.busy = true;
      updateAsset(kind);
      let image;
      let errorKey = 'readError';
      try {
        if (kind === 'skin') {
          const bytes = new Uint8Array(await file.slice(0, 24).arrayBuffer());
          const signature = [137, 80, 78, 71, 13, 10, 26, 10];
          if (bytes.length < 24 || !signature.every((byte, i) => bytes[i] === byte)) {
            errorKey = 'skinType';
            throw new Error('Invalid PNG header');
          }
          const header = new DataView(bytes.buffer);
          if (!isValidSkinSize(header.getUint32(16), header.getUint32(20))) {
            errorKey = 'skinDimensions';
            throw new Error('Invalid skin dimensions');
          }
        }
        const dataUrl = kind === 'skin' ? await imageDataUrl(file) : '';
        image = await createImageBitmap(file);
        if (asset.revision !== revision) {
          image.close();
          return;
        }
        if (kind === 'skin') {
          if (characters.includes(character)) {
            const previous = charSkinCache.get(dataUrl);
            previous?.close?.();
            charSkinCache.set(dataUrl, image);
            change(() => {
              character.skin = { name: file.name, dataUrl };
            });
          } else {
            image.close();
          }
        } else {
          asset.image?.close();
          asset.image = image;
          asset.name = file.name;
          asset.blob = file;
          asset.dataUrl = '';
          scheduleDraw();
        }
      } catch {
        if (asset.revision === revision) asset.errorKey = errorKey;
      } finally {
        if (asset.revision === revision) {
          asset.busy = false;
          updateAsset(kind);
        }
      }
    }

    for (const [kind, asset] of Object.entries(assets)) {
      asset.drop.addEventListener('click', () => asset.input.click());
      asset.input.addEventListener('change', () => {
        trackImport(importAsset(kind, [...asset.input.files]));
        asset.input.value = '';
      });
      asset.clear.addEventListener('click', () => clearAsset(kind));
    }

    function setDrop(next, dragging = false) {
      shell.classList.toggle('is-file-drag', dragging);
      if (activeDrop === next) return;
      const previous = activeDrop;
      activeDrop = next;
      if (previous) {
        previous.drop.classList.remove('is-over');
        updateAsset(previous.drop.dataset.sceneFile);
      }
      if (activeDrop) {
        activeDrop.drop.classList.add('is-over');
        updateAsset(activeDrop.drop.dataset.sceneFile);
      }
    }

    function setPackDropOver(over) {
      if (packDropOver === over) return;
      packDropOver = over;
      if (packDrop) packDrop.classList.toggle('is-over', over);
      renderResourcePacks();
    }

    function renderResourcePacks() {
      if (!packSection) return;
      const hasPacks = packState.packs.length > 0;
      for (const btn of packModeButtons) {
        const m = btn.dataset.packMode;
        btn.setAttribute('aria-pressed', String(packState.mode === m));
        btn.disabled = packsBusy;
      }
      if (packAddZipBtn) packAddZipBtn.disabled = packsBusy;
      if (packAddDirBtn) packAddDirBtn.disabled = packsBusy || !window.__TAURI__?.core?.invoke;
      if (packDrop) packDrop.setAttribute('aria-busy', String(packsBusy));
      if (packHintEl) {
        packHintEl.textContent = packDropOver ? t('dropHere') : (packsBusy ? t('packApplying') : t('packHint'));
      }
      packListEl.hidden = !hasPacks;
      packListEl.classList.toggle('is-inactive', packState.mode !== 'pack');
      packEmptyEl.hidden = hasPacks;
      if (!hasPacks) {
        packListEl.replaceChildren();
        return;
      }
      const nodes = packState.packs.map((pack, idx) => {
        const row = document.createElement('div');
        row.className = 'scene-pack-item';
        if (!pack.enabled) row.classList.add('is-disabled');
        row.dataset.packId = pack.id;

        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.className = 'scene-pack-toggle ui-focus';
        toggle.checked = pack.enabled;
        toggle.disabled = packsBusy;
        toggle.dataset.packAction = 'toggle';

        const icon = document.createElement('img');
        icon.className = 'scene-pack-icon';
        icon.alt = '';
        icon.width = 28;
        icon.height = 28;
        icon.src = pack.iconUrl || 'assets/NoAcc.png';

        const meta = document.createElement('div');
        meta.className = 'scene-pack-meta';
        const name = document.createElement('div');
        name.className = 'scene-pack-name';
        name.textContent = pack.name;
        name.title = pack.description ? `${pack.name} — ${pack.description}` : pack.name;
        const sub = document.createElement('div');
        sub.className = 'scene-pack-sub';
        sub.textContent = t('packStats')
          .replace('{blocks}', String(pack.blockTextures || 0))
          .replace('{mobs}', String(pack.mobTextures || 0));
        sub.title = pack.description || sub.textContent;
        meta.append(name, sub);

        const actions = document.createElement('div');
        actions.className = 'scene-pack-actions';

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'scene-pack-btn ui-press ui-press--on-dark ui-focus';
        upBtn.dataset.packAction = 'up';
        upBtn.title = t('packMoveUp');
        upBtn.disabled = packsBusy || idx === 0;
        upBtn.textContent = '▲';

        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'scene-pack-btn ui-press ui-press--on-dark ui-focus';
        downBtn.dataset.packAction = 'down';
        downBtn.title = t('packMoveDown');
        downBtn.disabled = packsBusy || idx === packState.packs.length - 1;
        downBtn.textContent = '▼';

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'scene-pack-btn is-remove ui-press ui-press--on-dark ui-focus';
        delBtn.dataset.packAction = 'remove';
        delBtn.title = t('packRemove');
        delBtn.disabled = packsBusy;
        delBtn.textContent = '✕';

        actions.append(upBtn, downBtn, delBtn);
        row.append(toggle, icon, meta, actions);
        return row;
      });
      if (mobs.length || blockPanelOpen) {
        if (!mobPanel.hidden) updateMobPanel();
        if (blockPanelOpen && blockTransformMode) updateBlockTransform();
      }
      packListEl.replaceChildren(...nodes);
    }

    async function applyResourcePackTextures() {
      itemPackModels.clear();
      mobTools.resetTextures?.();
      mobIcons.clear();
      mobCatalogKey = null;
      for (const [source, atlas] of blockVariantAtlases) {
        if (isCustomBlock(source)) continue;
        blockVariantAtlases.delete(source);
        atlas?.image?.close?.();
        atlas?.iconBitmap?.close?.();
      }
      touchBlockVariants();
      touchBlocks();
      if (objectPanelOpen()) updateMobPanel();
      if (!mobPanel.hidden) renderMobCatalog();
      if (blockPanelOpen && blockTransformMode) updateBlockTransform();
      if (mobs.length) scheduleDraw();
      const variantSources = [...new Set(blocks.map(b => b.textureSource).filter(Boolean))];
      for (const src of variantSources) ensureBlockVariantAtlas(src);
      if (blockAtlas || blockLoading || blockPanelOpen || blocks.length) {
        await loadBlocks(true);
      }
      scheduleDraw();
    }

    async function loadResourcePacksState() {
      const invoke = window.__TAURI__?.core?.invoke;
      if (!invoke) {
        renderResourcePacks();
        return;
      }
      try {
        packState = await invoke('get_resource_packs');
      } catch {}
      renderResourcePacks();
      if (objectPanelOpen()) updateMobPanel();
      if (mobs.some(mob => mob.model.startsWith('item:'))) scheduleDraw();
    }

    async function importPackFiles(files) {
      const zips = [...files].filter(file => /\.zip$/i.test(file.name));
      if (!zips.length) {
        if (packErrorEl) packErrorEl.textContent = t('packNoZip');
        return;
      }
      const invoke = window.__TAURI__?.core?.invoke;
      if (!invoke || packsBusy) return;
      packsBusy = true;
      if (packErrorEl) packErrorEl.textContent = '';
      renderResourcePacks();
      let changed = false;
      try {
        for (const file of zips) {
          const bytes = await file.arrayBuffer();
          packState = await invoke('import_resource_pack_bytes', bytes, {
            headers: { 'x-file-name': encodeURIComponent(file.name) }
          });
          changed = true;
        }
      } catch (error) {
        if (packErrorEl) packErrorEl.textContent = String(error?.message || error || 'Error');
      } finally {
        packsBusy = false;
        renderResourcePacks();
        if (changed) await applyResourcePackTextures();
      }
    }

    async function commitPackChanges(nextMode, nextPacks, reloadTextures = true) {
      const invoke = window.__TAURI__?.core?.invoke;
      if (!invoke || packsBusy) return;
      packsBusy = true;
      if (packErrorEl) packErrorEl.textContent = '';
      renderResourcePacks();
      try {
        packState = await invoke('update_resource_packs', {
          mode: nextMode,
          order: nextPacks.map(p => ({ id: p.id, enabled: Boolean(p.enabled) }))
        });
      } catch (error) {
        if (packErrorEl) packErrorEl.textContent = String(error?.message || error || 'Error');
      } finally {
        packsBusy = false;
        renderResourcePacks();
        if (reloadTextures) await applyResourcePackTextures();
      }
    }

    packAddZipBtn?.addEventListener('click', () => packInput?.click());
    packDrop?.addEventListener('click', () => packInput?.click());
    packInput?.addEventListener('change', () => {
      importPackFiles([...packInput.files]);
      packInput.value = '';
    });
    packAddDirBtn?.addEventListener('click', async () => {
      const invoke = window.__TAURI__?.core?.invoke;
      if (!invoke || packsBusy) return;
      const before = JSON.stringify(packState);
      packsBusy = true;
      if (packErrorEl) packErrorEl.textContent = '';
      renderResourcePacks();
      try {
        packState = await invoke('pick_resource_pack_folders');
      } catch (error) {
        if (packErrorEl) packErrorEl.textContent = String(error?.message || error || 'Error');
      } finally {
        packsBusy = false;
        renderResourcePacks();
        if (JSON.stringify(packState) !== before) await applyResourcePackTextures();
      }
    });
    for (const btn of packModeButtons) {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.packMode === 'pack' ? 'pack' : 'vanilla';
        if (packState.mode === nextMode) return;
        commitPackChanges(nextMode, packState.packs, true);
      });
    }
    packListEl?.addEventListener('change', event => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.dataset.packAction !== 'toggle') return;
      const row = target.closest('[data-pack-id]');
      const id = row?.dataset.packId;
      if (!id) return;
      const nextPacks = packState.packs.map(p => p.id === id ? { ...p, enabled: target.checked } : p);
      commitPackChanges(packState.mode, nextPacks, packState.mode === 'pack');
    });
    packListEl?.addEventListener('click', event => {
      const btn = event.target.closest('button[data-pack-action]');
      if (!btn) return;
      const action = btn.dataset.packAction;
      const row = btn.closest('[data-pack-id]');
      const id = row?.dataset.packId;
      if (!id) return;
      const idx = packState.packs.findIndex(p => p.id === id);
      if (idx < 0) return;
      const nextPacks = packState.packs.map(p => ({ ...p }));
      if (action === 'up' && idx > 0) {
        const [moved] = nextPacks.splice(idx, 1);
        nextPacks.splice(idx - 1, 0, moved);
        commitPackChanges(packState.mode, nextPacks, packState.mode === 'pack');
      } else if (action === 'down' && idx < nextPacks.length - 1) {
        const [moved] = nextPacks.splice(idx, 1);
        nextPacks.splice(idx + 1, 0, moved);
        commitPackChanges(packState.mode, nextPacks, packState.mode === 'pack');
      } else if (action === 'remove') {
        nextPacks.splice(idx, 1);
        const nextMode = nextPacks.length ? packState.mode : 'vanilla';
        commitPackChanges(nextMode, nextPacks, packState.mode === 'pack');
      }
    });

    document.addEventListener('dragover', event => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      const kind = !root.hidden && event.target.closest?.('[data-scene-file]')?.dataset.sceneFile;
      event.dataTransfer.dropEffect = kind ? 'copy' : 'none';
      setDrop(kind && assets[kind] ? assets[kind] : undefined, !root.hidden);
      setPackDropOver(kind === 'pack');
      modelDrop.classList.toggle('is-over', kind === 'model');
    });
    document.addEventListener('dragleave', event => {
      if (!event.relatedTarget) {
        setDrop();
        setPackDropOver(false);
        modelDrop.classList.remove('is-over');
      }
    });
    document.addEventListener('drop', event => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      setDrop();
      setPackDropOver(false);
      modelDrop.classList.remove('is-over');
      const kind = !root.hidden && event.target.closest?.('[data-scene-file]')?.dataset.sceneFile;
      if (kind === 'pack') importPackFiles([...event.dataTransfer.files]);
      else if (kind === 'model') trackImport(importModel([...event.dataTransfer.files]));
      else if (kind && assets[kind]) trackImport(importAsset(kind, [...event.dataTransfer.files]));
    });

    model.addEventListener('change', () => {
      const ch = activeChar();
      if (!ch) return;
      change(() => {
        ch.model = model.value === 'slim' ? 'slim' : 'classic';
      });
      updateAsset('skin');
    });

    function selectChar(id, nextSelection = ['whole']) {
      commitNumber();
      activeCharId = id;
      syncActiveCharRefs();
      selection = id ? nextSelection : [];
      hoveredHandle = undefined;
      updateAsset('skin');
      drawGuides();
    }

    charHideBtn?.addEventListener('click', () => {
      const selChars = selectedCharsList();
      const targets = selChars.length ? selChars : (activeChar() ? [activeChar()] : []);
      if (!targets.length || drag) return;
      const nextHidden = !targets.every(c => Boolean(c.hidden));
      change(() => {
        for (const c of targets) c.hidden = nextHidden;
      });
    });

    charDeleteBtn.addEventListener('click', () => {
      const selChars = selectedCharsList();
      const targets = selChars.length ? selChars : (activeChar() ? [activeChar()] : []);
      if (!targets.length || drag) return;
      change(() => {
        for (const c of targets) {
          const idx = characters.indexOf(c);
          if (idx >= 0) characters.splice(idx, 1);
        }
        selectedCharIds.clear();
        activeCharId = characters[0]?.id ?? null;
        if (activeCharId) selectedCharIds.add(activeCharId);
        syncActiveCharRefs();
        selection = activeCharId ? ['whole'] : [];
      });
      renderMobCatalog();
      updateAsset('skin');
    });

    function change(action) {
      commitNumber();
      const before = snapshot();
      action();
      updatePose();
      scheduleDraw();
      record(before);
    }

    function selectPart(id, additive = false) {
      commitNumber();
      if (!activeChar()) {
        selection = [];
        return;
      }
      if (id === 'whole') {
        selection = ['whole'];
      } else if (additive) {
        if (!id) return;
        const base = selection.filter(item => item !== 'whole');
        selection = base.includes(id)
          ? base.filter(item => item !== id)
          : [...base, id];
      } else {
        selection = id ? [id] : [];
      }
      hoveredHandle = undefined;
      updatePose();
      drawGuides();
      animator?.refreshUI();
    }

    function pickCharacter(picked, shiftKey) {
      if (!picked) {
        selectPart(null, false);
        return;
      }
      const sameActiveChar = !characterPanel.hidden && picked.charId === activeCharId && selection.length > 0;
      if (picked.charId !== activeCharId) {
        activeCharId = picked.charId;
        syncActiveCharRefs();
        updateAsset('skin');
      }
      if (shiftKey) {
        selectPart(picked.part || 'whole', sameActiveChar);
        return;
      }
      selectPart(sameActiveChar ? (picked.part || 'whole') : 'whole', false);
    }

    wholeCharBtn?.addEventListener('click', () => selectPart('whole', false));

    const POSES_STORAGE_KEY = 'burncraft_scene_poses_v1';
    const builtinPoses = [
      { key: 'poseAttention', parts: {} },
      {
        key: 'poseIdle',
        parts: {
          head: { rotation: [-2, 8, 0] },
          rightArm: { rotation: [6, 0, -4] },
          leftArm: { rotation: [-8, 0, 4] },
          rightLeg: { rotation: [2, 0, -1] },
          leftLeg: { rotation: [-2, 0, 1] }
        }
      },
      {
        key: 'poseWalk',
        parts: {
          head: { rotation: [0, 5, 0] },
          rightArm: { rotation: [-32, 0, -4] },
          leftArm: { rotation: [32, 0, 4] },
          rightLeg: { rotation: [34, 0, 0] },
          leftLeg: { rotation: [-34, 0, 0] }
        }
      },
      {
        key: 'poseRun',
        parts: {
          body: { rotation: [12, 0, 0], position: [0, -0.5, 0] },
          head: { rotation: [-10, 0, 0] },
          rightArm: { rotation: [-58, 0, -8] },
          leftArm: { rotation: [52, 0, 8] },
          rightLeg: { rotation: [55, 0, 0] },
          leftLeg: { rotation: [-50, 0, 0] }
        }
      },
      {
        key: 'poseWave',
        parts: {
          head: { rotation: [-5, -10, 6] },
          rightArm: { rotation: [-135, -10, -22] },
          leftArm: { rotation: [8, 0, 6] }
        }
      },
      {
        key: 'poseSit',
        parts: {
          body: { position: [0, -10, 0] },
          head: { rotation: [4, 0, 0], position: [0, -10, 0] },
          rightArm: { rotation: [-76, -8, -6], position: [0, -10, 0] },
          leftArm: { rotation: [-76, 8, 6], position: [0, -10, 0] },
          rightLeg: { rotation: [-90, -6, 0], position: [0, -10, 0] },
          leftLeg: { rotation: [-90, 6, 0], position: [0, -10, 0] }
        }
      },
      {
        key: 'poseJump',
        parts: {
          body: { position: [0, 3, 0] },
          head: { rotation: [-8, 0, 0], position: [0, 3, 0] },
          rightArm: { rotation: [-125, 0, -18], position: [0, 3, 0] },
          leftArm: { rotation: [-110, 0, 18], position: [0, 3, 0] },
          rightLeg: { rotation: [-28, 0, 0], position: [0, 3, 0] },
          leftLeg: { rotation: [22, 0, 0], position: [0, 3, 0] }
        }
      },
      {
        key: 'poseGuard',
        parts: {
          body: { rotation: [6, -24, 0] },
          head: { rotation: [-4, 22, 0] },
          rightArm: { rotation: [-68, 18, -12] },
          leftArm: { rotation: [-52, -24, 14] },
          rightLeg: { rotation: [16, -12, -4] },
          leftLeg: { rotation: [-18, 12, 4] }
        }
      }
    ];

    function loadCustomPoses() {
      try {
        const raw = localStorage.getItem(POSES_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    function saveCustomPoses(list) {
      try {
        localStorage.setItem(POSES_STORAGE_KEY, JSON.stringify(list));
      } catch {}
    }

    let customPoses = loadCustomPoses();

    function setPose(target, presetParts) {
      for (const id of ids) {
        const pose = presetParts?.[id];
        for (const property of ['position','rotation','scale']) {
          target[id][property] = [...(pose?.[property] || initialParts[id][property])];
        }
        target[id].pivot = [0,0,0];
      }
    }

    function applyPosePreset(presetParts) {
      change(() => setPose(parts, presetParts));
    }

    function renderPoseCatalog() {
      builtinPosesEl.innerHTML = '';
      for (const preset of builtinPoses) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'scene-pose-btn ui-press ui-press--on-dark ui-focus';
        btn.textContent = t(preset.key);
        btn.addEventListener('click', () => applyPosePreset(preset.parts));
        builtinPosesEl.appendChild(btn);
      }

      customPosesEl.innerHTML = '';
      customEmptyEl.hidden = customPoses.length > 0;
      customPoses.forEach((pose, idx) => {
        const row = document.createElement('div');
        row.className = 'scene-pose-custom-row';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'scene-pose-btn ui-press ui-press--on-dark ui-focus';
        btn.textContent = pose.name;
        btn.title = pose.name;
        btn.addEventListener('click', () => applyPosePreset(pose.parts));

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'scene-pose-del ui-press ui-press--on-dark ui-focus';
        del.setAttribute('aria-label', `${t('deletePose')}: ${pose.name}`);
        del.title = t('deletePose');
        del.textContent = '×';
        del.addEventListener('click', () => {
          customPoses.splice(idx, 1);
          saveCustomPoses(customPoses);
          renderPoseCatalog();
        });
        row.append(btn, del);
        customPosesEl.appendChild(row);
      });
    }

    poseSaveForm.addEventListener('submit', event => {
      event.preventDefault();
      const rawName = poseNameInput.value.trim();
      const name = rawName || `${t('customPoses')} ${customPoses.length + 1}`;
      const snapshotParts = Object.fromEntries(ids.map(id => [id, {
        position: [...parts[id].position],
        rotation: [...parts[id].rotation],
        scale: [...parts[id].scale]
      }]));
      customPoses.unshift({ name, parts: snapshotParts });
      saveCustomPoses(customPoses);
      poseNameInput.value = '';
      renderPoseCatalog();
    });

    for (const button of viewButtons) {
      button.addEventListener('click', () => setViewMode(button.dataset.sceneView));
    }
    for (const button of toolButtons) {
      button.addEventListener('click', () => activateTool(button.dataset.sceneTool));
    }
    for (const button of inspectorButtons) {
      button.addEventListener('click', () => openInspector(button.getAttribute('aria-controls')));
    }
    blockRetry.addEventListener('click', () => loadBlocks(true));
    blockSearch.addEventListener('input', () => {
      clearTimeout(blockSearchTimer);
      blockSearchTimer = setTimeout(renderBlocksList, 120);
    });
    blockList.addEventListener('scroll', () => {
      if (blockScrollFrame == null) blockScrollFrame = requestAnimationFrame(extendBlockWindow);
    }, { passive: true });
    blockPanel.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button?.dataset.blockTool) setBlockTool(button.dataset.blockTool);
      if (button?.dataset.blockId) {
        selectedBlock = button.dataset.blockId;
        setBlockTool('place');
      }
    });
    function clearBlockFormError() {
      blockFormError.hidden = true;
      blockFormErrorText.textContent = '';
      for (const field of blockFields) field.closest('.scene-axis')?.classList.remove('is-invalid');
    }
    for (const field of blockFields) {
      field.addEventListener('input', () => {
        field.closest('.scene-axis')?.classList.remove('is-invalid');
        if (!blockFields.some(item => item.closest('.scene-axis')?.classList.contains('is-invalid'))) {
          blockFormError.hidden = true;
        }
      });
    }
    blockClear.addEventListener('click', () => {
      if (!blocks.length) return;
      const before = snapshot();
      blocks.length = 0;
      touchBlocks();
      selectedBlockCell = null;
      hoveredCell = null;
      setStatus('');
      record(before);
      updateBlockPanel();
      scheduleDraw();
    });
    for (const button of blockPanel.querySelectorAll('[data-block-layer]')) {
      button.addEventListener('click', () => {
        blockInFloor = button.dataset.blockLayer === 'in';
        hoveredCell = null;
        updateBlockPanel();
        drawGuides();
      });
    }
    function setPlacementRotation(value) {
      blockRot = normalizeBlockRotation(value);
      updateBlockPanel();
      updateBlockHover(true);
    }

    for (const button of blockPanel.querySelectorAll('[data-block-rot]')) {
      button.addEventListener('click', () => setPlacementRotation(Number(button.dataset.blockRot)));
    }
    blockRotInput.addEventListener('input', () => {
      if (Number.isFinite(blockRotInput.valueAsNumber)) setPlacementRotation(blockRotInput.valueAsNumber);
    });
    blockRotInput.addEventListener('blur', () => { blockRotInput.value = String(blockRot); });
    blockRotInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') blockRotInput.blur();
    });
    bindNumber(selectedRotInput, value => {
      const block = activeBlock();
      if (block && blockAtlas) rotatePlacedBlock(block, normalizeBlockRotation(value));
    });
    for (const button of blockPanel.querySelectorAll('[data-block-half]')) {
      button.addEventListener('click', () => {
        blockHalf = button.dataset.blockHalf === 'top' ? 'top' : 'bottom';
        updateBlockPanel();
      });
    }
    for (const button of blockPanel.querySelectorAll('[data-block-cat]')) {
      button.addEventListener('click', () => {
        blockCategory = button.dataset.blockCat || 'all';
        renderBlocksList();
      });
    }
    blockAreaInput.addEventListener('input', () => {
      blockAreaRadius = clamp(blockAreaInput.valueAsNumber || 12, 4, 32);
      hoveredCell = null;
      updateBlockPanel();
      scheduleDraw();
      scheduleAutosave();
    });
    ghostCharCheckbox.addEventListener('change', () => {
      ghostCharacter = ghostCharCheckbox.checked;
      scheduleDraw();
      scheduleAutosave();
    });
    document.getElementById('sceneBlocksForm').addEventListener('submit', event => {
      event.preventDefault();
      clearBlockFormError();
      const emptyFields = blockFields.filter(field => field.value.trim() === '' || !Number.isFinite(field.valueAsNumber));
      if (emptyFields.length) {
        emptyFields.forEach(field => field.closest('.scene-axis')?.classList.add('is-invalid'));
        blockFormErrorText.textContent = t('coordsFillRequired');
        blockFormError.hidden = false;
        emptyFields[0].focus();
        return;
      }
      const coords = blockFields.map(field => field.valueAsNumber);
      if (!blockTools.validCell(coords)) {
        blockFields.forEach((field, i) => {
          const val = coords[i];
          if (!Number.isInteger(val) || val < -blockTools.cellLimit || val > blockTools.cellLimit) {
            field.closest('.scene-axis')?.classList.add('is-invalid');
          }
        });
        blockFormErrorText.textContent = t('coordsInvalidRange').replaceAll('{max}', blockTools.cellLimit);
        blockFormError.hidden = false;
        (blockFields.find(f => f.closest('.scene-axis')?.classList.contains('is-invalid')) || blockFields[0]).focus();
        return;
      }
      if (blockTransformMode && blockAtlas) {
        const block = getOccupied(blockAtlas.defs).get(coords.join());
        selectPlacedBlock(block);
        if (!block) {
          blockFormErrorText.textContent = t('noBlockHere');
          blockFormError.hidden = false;
        }
        setStatus(block ? '' : 'noBlockHere');
      } else {
        editBlock(coords);
      }
    });
    for (const button of partButtons) {
      button.addEventListener('click', event => {
        if (mode === 'frame') setMode('rotation');
        selectPart(button.dataset.scenePart, event.shiftKey);
      });
      button.addEventListener('pointerenter', () => {
        hoveredFigurePart = button.dataset.scenePart;
        updateFigureLabel();
      });
      button.addEventListener('pointerleave', () => {
        if (hoveredFigurePart === button.dataset.scenePart) {
          hoveredFigurePart = null;
          updateFigureLabel();
        }
      });
    }

    let pipBox = null; // { left, top, width, bodyHeight }
    const pipFrame = pipWrap.parentElement;

    function syncPipCanvasResolution() {
      if (pipCollapsed) return;
      const rect = pipOpen.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const units = clamp(Math.round(Math.min(rect.width / 16, rect.height / 9) * dpr), 9, 80);
      if (pipCanvas.width !== units * 16 || pipCanvas.height !== units * 9) {
        pipCanvas.width = units * 16;
        pipCanvas.height = units * 9;
        return true;
      }
    }

    new ResizeObserver(() => {
      if (syncPipCanvasResolution()) scheduleDraw();
    }).observe(pipOpen);

    function applyPipBox(left, top, width, bodyHeight) {
      pipBox = { left, top, width, bodyHeight };
      fitPipBox();
    }

    function fitPipBox() {
      if (!pipBox || pipWrap.hidden) return;
      const { left, top, width, bodyHeight } = pipBox;
      const frameRect = pipFrame.getBoundingClientRect();
      if (!frameRect.width || !frameRect.height) return;
      const frameW = Math.floor(frameRect.width);
      const frameH = Math.floor(frameRect.height);
      const minW = Math.min(140, frameW);
      const nextW = clamp(Math.round(width), minW, Math.max(minW, frameW - 8));
      pipWrap.classList.add('is-custom');
      pipWrap.style.width = `${nextW}px`;
      pipReset.hidden = false;
      const headH = Math.ceil(pipHead.getBoundingClientRect().height);
      const borderH = 2;
      const availableH = Math.max(0, frameH - headH - borderH);
      const minH = Math.min(78, availableH);
      const nextBodyH = clamp(Math.round(bodyHeight), minH, Math.max(minH, availableH - 8));
      const totalH = (pipCollapsed ? headH : headH + nextBodyH) + borderH;
      const nextLeft = clamp(Math.round(left), 0, Math.max(0, frameW - nextW));
      const nextTop = clamp(Math.round(top), 0, Math.max(0, frameH - totalH));

      pipWrap.style.left = `${nextLeft}px`;
      pipWrap.style.top = `${nextTop}px`;
      pipWrap.style.right = 'auto';
      pipWrap.style.bottom = 'auto';
      pipOpen.style.height = `${nextBodyH}px`;
      syncPipCanvasResolution();
      scheduleDraw();
    }

    function resetPipLayout() {
      pipBox = null;
      pipWrap.classList.remove('is-custom');
      pipWrap.style.left = '';
      pipWrap.style.top = '';
      pipWrap.style.right = '';
      pipWrap.style.bottom = '';
      pipWrap.style.width = '';
      pipOpen.style.height = '';
      pipCanvas.width = 320;
      pipCanvas.height = 180;
      pipReset.hidden = true;
      scheduleDraw();
    }

    pipOpen.addEventListener('click', () => setViewMode('camera'));
    pipReset.addEventListener('click', event => {
      event.stopPropagation();
      resetPipLayout();
    });
    pipToggle.addEventListener('click', event => {
      event.stopPropagation();
      pipCollapsed = !pipCollapsed;
      pipWrap.classList.toggle('is-collapsed', pipCollapsed);
      pipToggle.setAttribute('aria-expanded', String(!pipCollapsed));
      pipToggle.textContent = pipCollapsed ? '+' : '−';
      if (pipBox) {
        fitPipBox();
      }
      if (!pipCollapsed) {
        pipDirty = true;
        scheduleDraw();
      }
    });

    pipHead.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest('button')) return;
      event.preventDefault();
      event.stopPropagation();
      const frameRect = pipWrap.parentElement.getBoundingClientRect();
      const wrapRect = pipWrap.getBoundingClientRect();
      const bodyRect = pipOpen.getBoundingClientRect();
      const startLeft = wrapRect.left - frameRect.left;
      const startTop = wrapRect.top - frameRect.top;
      const startW = wrapRect.width;
      const startH = bodyRect.height || (pipBox?.bodyHeight ?? Math.round(startW * 9 / 16));
      pipHead.setPointerCapture(event.pointerId);

      const onMove = move => {
        applyPipBox(startLeft + move.clientX - event.clientX, startTop + move.clientY - event.clientY, startW, startH);
      };
      const onEnd = () => {
        pipHead.removeEventListener('pointermove', onMove);
        pipHead.removeEventListener('pointerup', onEnd);
        pipHead.removeEventListener('pointercancel', onEnd);
        pipHead.removeEventListener('lostpointercapture', onEnd);
      };
      pipHead.addEventListener('pointermove', onMove);
      pipHead.addEventListener('pointerup', onEnd);
      pipHead.addEventListener('pointercancel', onEnd);
      pipHead.addEventListener('lostpointercapture', onEnd);
    });

    for (const handle of pipWrap.querySelectorAll('[data-pip-resize]')) {
      handle.addEventListener('pointerdown', event => {
        if (event.button !== 0 || pipCollapsed) return;
        event.preventDefault();
        event.stopPropagation();
        const dir = handle.dataset.pipResize;
        const isCorner = dir.length === 2;
        const frameRect = pipWrap.parentElement.getBoundingClientRect();
        const wrapRect = pipWrap.getBoundingClientRect();
        const bodyRect = pipOpen.getBoundingClientRect();
        const headH = Math.round(pipHead.getBoundingClientRect().height) || 25;
        const borderH = 2;
        const startLeft = wrapRect.left - frameRect.left;
        const startTop = wrapRect.top - frameRect.top;
        const startW = wrapRect.width;
        const startH = bodyRect.height;
        const rightEdge = startLeft + startW;
        const bottomEdge = startTop + headH + startH + borderH;
        const minW = 140;
        const minH = 78;
        handle.setPointerCapture(event.pointerId);

        const onMove = move => {
          const dx = move.clientX - event.clientX;
          const dy = move.clientY - event.clientY;
          let nextLeft = startLeft;
          let nextTop = startTop;
          let nextW = startW;
          let nextH = startH;

          if (isCorner) {
            const sx = (dir.includes('e') ? startW + dx : startW - dx) / startW;
            const sy = (dir.includes('s') ? startH + dy : startH - dy) / startH;
            const rawScale = Math.abs(dx / startW) >= Math.abs(dy / startH) ? sx : sy;
            const availW = dir.includes('w') ? rightEdge : frameRect.width - startLeft;
            const availH = dir.includes('n') ? bottomEdge - headH - borderH : frameRect.height - startTop - headH - borderH;
            const minScale = Math.max(minW / startW, minH / startH);
            const maxScale = Math.max(minScale, Math.min(availW / startW, availH / startH));
            const s = clamp(rawScale, minScale, maxScale);
            nextW = startW * s;
            nextH = startH * s;
            if (dir.includes('w')) nextLeft = rightEdge - nextW;
            if (dir.includes('n')) nextTop = bottomEdge - headH - nextH - borderH;
          } else {
            if (dir === 'e') {
              nextW = clamp(startW + dx, minW, frameRect.width - startLeft);
            } else if (dir === 'w') {
              nextW = clamp(startW - dx, minW, rightEdge);
              nextLeft = rightEdge - nextW;
            } else if (dir === 's') {
              nextH = clamp(startH + dy, minH, frameRect.height - startTop - headH - borderH);
            } else if (dir === 'n') {
              nextH = clamp(startH - dy, minH, bottomEdge - headH - borderH);
              nextTop = bottomEdge - headH - nextH - borderH;
            }
          }
          applyPipBox(nextLeft, nextTop, nextW, nextH);
        };
        const onEnd = () => {
          handle.removeEventListener('pointermove', onMove);
          handle.removeEventListener('pointerup', onEnd);
          handle.removeEventListener('pointercancel', onEnd);
          handle.removeEventListener('lostpointercapture', onEnd);
        };
        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onEnd);
        handle.addEventListener('pointercancel', onEnd);
        handle.addEventListener('lostpointercapture', onEnd);
      });
    }

    new ResizeObserver(fitPipBox).observe(pipFrame);

    function stopFlyMotion(commitHistory = true) {
      if (flyFrame != null) {
        cancelAnimationFrame(flyFrame);
        flyFrame = null;
      }
      flyPressed.clear();
      flyLastTime = 0;
      if (commitHistory && flyUndoBefore) {
        record(flyUndoBefore);
        flyUndoBefore = null;
      } else if (!commitHistory) {
        flyUndoBefore = null;
      }
    }

    function enterFlyLook() {
      if (!flyMode || flyLookActive || root.hidden || failed || exportDialog.open) return;
      if (viewMode === 'camera' && !flyLookUndoBefore) flyLookUndoBefore = snapshot();
      flyLookActive = true;
      hoveredHandle = undefined;
      hoveredPart = null;
      hoveredMob = null;
      hoveredSelectBlock = null;
      canvas.classList.remove('has-handle', 'is-hover-part');
      canvas.classList.add('is-fly-look');
      drawGuides();
      updateHint();
      try {
        canvas.requestPointerLock?.();
      } catch {}
    }

    function exitFlyLook(commitHistory = true) {
      const wasActive = flyLookActive;
      flyLookActive = false;
      canvas.classList.remove('is-fly-look');
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock?.();
        } catch {}
      }
      if (commitHistory && flyLookUndoBefore) {
        record(flyLookUndoBefore);
        flyLookUndoBefore = null;
      } else if (!commitHistory) {
        flyLookUndoBefore = null;
      }
      if (wasActive) updateHint();
    }

    function setFlyMode(next) {
      const targetState = Boolean(next);
      if (flyMode === targetState) return;
      flyMode = targetState;
      if (flyCamBtn) flyCamBtn.setAttribute('aria-pressed', String(flyMode));
      if (!flyMode) {
        exitFlyLook(true);
        stopFlyMotion(true);
      }
      updateHint();
    }

    function startFlyLoop() {
      if (flyFrame != null) return;
      if (viewMode === 'camera' && !flyUndoBefore) flyUndoBefore = snapshot();
      flyLastTime = performance.now();
      const tick = now => {
        flyFrame = null;
        if (!flyMode || !flyPressed.size || root.hidden || failed || exportDialog.open) {
          stopFlyMotion(true);
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - flyLastTime) / 1000));
        flyLastTime = now;
        const keys = activeHotkeys();
        const targetCam = viewMode === 'camera' ? exportCam : viewportCam;
        const camObj = geometry?.camera || renderer.createCamera(activeCam(), canvas.width, canvas.height);
        if (navigation.move(targetCam, camObj, flyPressed, keys, dt, flySpeedMult, flightLimit)) {
          updatePose();
          if (viewMode === 'camera') pipDirty = true;
          drawScene({ viewportOnly: viewMode !== 'camera' });
        }
        if (flyPressed.size && flyMode) {
          flyFrame = requestAnimationFrame(tick);
        }
      };
      flyFrame = requestAnimationFrame(tick);
    }

    flyCamBtn?.addEventListener('click', () => {
      setFlyMode(!flyMode);
      canvas.focus({ preventScroll: true });
    });

    matchCamBtn.addEventListener('click', () => {
      commitNumber();
      viewportCam.yaw = exportCam.yaw;
      viewportCam.pitch = exportCam.pitch;
      viewportCam.distance = exportCam.distance;
      viewportCam.target = [...exportCam.target];
      matchedLens = scenePrefs.matchCamCopyLens ? { fov: exportCam.fov, ortho: exportCam.ortho } : undefined;
      setStatus('camMatched');
      scheduleDraw();
    });

    resetCamBtn.addEventListener('click', () => {
      change(() => {
        exportCam = getDefaultExportCam();
      });
    });

    projSelect.addEventListener('change', () => {
      change(() => {
        exportCam.ortho = projSelect.value === 'ortho';
      });
    });

    undo.addEventListener('click', () => stepHistory(undoStack, redoStack));
    redo.addEventListener('click', () => stepHistory(redoStack, undoStack));
    reset.addEventListener('click', () => change(() => {
      resetVector('whole');
      ids.forEach(resetVector);
    }));
    resetPart.addEventListener('click', () => change(() => selection.forEach(resetVector)));
    baseLayer.addEventListener('change', () => change(() => {
      const targets = isWholeSelected() ? ids : selection;
      for (const id of targets) parts[id].base = baseLayer.checked;
    }));
    outerLayer.addEventListener('change', () => change(() => {
      const targets = isWholeSelected() ? ids : selection;
      for (const id of targets.filter(hasOuter)) parts[id].outer = outerLayer.checked;
    }));
    allOuter.addEventListener('change', () => change(() => {
      for (const id of ids.filter(hasOuter)) parts[id].outer = allOuter.checked;
    }));

    for (const slider of camSliders) {
      let before;
      slider.addEventListener('input', () => {
        before ??= snapshot();
        const key = slider.dataset.sceneCam;
        const value = slider.valueAsNumber;
        const current = exportCam[key];
        exportCam[key] = key === 'yaw' && (current < -180 || current > 180)
          ? current + angle(value - current)
          : value;
        updatePose();
        scheduleDraw();
      });
      slider.addEventListener('change', () => {
        if (before) record(before);
        before = null;
      });
    }
    for (const input of camNumInputs) {
      const key = input.dataset.sceneCamNum;
      bindNumber(input, value => { exportCam[key] = key === 'yaw' ? value : preferenceStore.number(value, key, exportCam[key]); });
    }

    const WIDTH_STORAGE_KEY = 'burncraft_scene_inspector_width_v1';
    const MIN_INSPECTOR_WIDTH = 320;
    function applyInspectorWidth(px, persist = false, maxWOverride = null) {
      let maxW = maxWOverride;
      if (maxW == null) {
        const editorRect = root.getBoundingClientRect();
        maxW = editorRect.width > 0 ? Math.max(MIN_INSPECTOR_WIDTH, Math.min(560, editorRect.width - 320)) : 560;
      }
      const w = clamp(Math.round(px), MIN_INSPECTOR_WIDTH, maxW);
      root.style.setProperty('--scene-inspector-width', `${w}px`);
      if (persist) {
        try { localStorage.setItem(WIDTH_STORAGE_KEY, String(w)); } catch {}
      }
    }
    try {
      const savedWidth = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
      if (Number.isFinite(savedWidth) && savedWidth >= MIN_INSPECTOR_WIDTH) {
        root.style.setProperty('--scene-inspector-width', `${Math.round(savedWidth)}px`);
      }
    } catch {}

    let splitDrag = null;
    let splitFrame = null;
    let pendingSplitWidth = null;
    splitter.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      const editorRect = root.getBoundingClientRect();
      const maxW = editorRect.width > 0 ? Math.max(MIN_INSPECTOR_WIDTH, Math.min(560, editorRect.width - 320)) : 560;
      splitDrag = { id: event.pointerId, right: editorRect.right, maxW };
      splitter.classList.add('is-dragging');
      splitter.setPointerCapture(event.pointerId);
    });
    splitter.addEventListener('pointermove', event => {
      if (!splitDrag || splitDrag.id !== event.pointerId) return;
      pendingSplitWidth = splitDrag.right - event.clientX;
      if (splitFrame == null) {
        splitFrame = requestAnimationFrame(() => {
          splitFrame = null;
          if (pendingSplitWidth != null && splitDrag) {
            applyInspectorWidth(pendingSplitWidth, false, splitDrag.maxW);
          }
        });
      }
    });
    const endSplitDrag = event => {
      if (!splitDrag || splitDrag.id !== event.pointerId) return;
      if (splitter.hasPointerCapture(event.pointerId)) splitter.releasePointerCapture(event.pointerId);
      if (splitFrame != null) {
        cancelAnimationFrame(splitFrame);
        splitFrame = null;
      }
      if (pendingSplitWidth != null) {
        applyInspectorWidth(pendingSplitWidth, false, splitDrag.maxW);
        pendingSplitWidth = null;
      }
      splitter.classList.remove('is-dragging');
      splitDrag = null;
      const current = parseInt(getComputedStyle(root).getPropertyValue('--scene-inspector-width'), 10);
      if (Number.isFinite(current)) applyInspectorWidth(current, true);
    };
    splitter.addEventListener('pointerup', endSplitDrag);
    splitter.addEventListener('pointercancel', endSplitDrag);
    splitter.addEventListener('dblclick', () => {
      root.style.removeProperty('--scene-inspector-width');
      try { localStorage.removeItem(WIDTH_STORAGE_KEY); } catch {}
    });

    let guidesFrame = null;
    new ResizeObserver(() => {
      if (guidesFrame != null) return;
      guidesFrame = requestAnimationFrame(() => {
        guidesFrame = null;
        drawGuides();
      });
    }).observe(canvas);

    function pointOnCanvas(event, bounds) {
      return [
        (event.clientX - bounds.x) * canvas.width / bounds.width,
        (event.clientY - bounds.y) * canvas.height / bounds.height
      ];
    }

    function finishDrag(cancel = false) {
      const active = drag;
      drag = null;
      if (canvas.hasPointerCapture(active.id)) canvas.releasePointerCapture(active.id);
      if (cancel) {
        if (active.camTarget === 'viewport') {
          viewportCam = cloneCam(active.startCam);
        } else {
          restore(active.before);
        }
      } else if (active.camTarget !== 'viewport') {
        record(active.before);
      }
      if (active.restoreMode) {
        setMode(active.restoreMode);
      } else {
        drawGuides();
      }
      if (blockPanelOpen) {
        syncTools();
        updateBlockPanel();
      }
      scheduleDraw(false, { viewportOnly: !cancel && active.camTarget === 'viewport' });
    }

    function blockTargetsAt(point) {
      if (!blockAtlas) return {};
      return blockTools.targets(geometry.camera.unprojectRay(...point), blocks, blockAtlas, {
        variants: blockVariantAtlases,
        occupied: getOccupied(),
        inFloor: blockInFloor,
        radius: blockAreaRadius
      });
    }

    function pickBlockWithDepth(point) {
      if (!blockAtlas || !geometry || !blocks.length) return null;
      const ray = geometry.camera.unprojectRay(...point);
      const res = blockTools.targets(ray, blocks, blockAtlas, {
        variants: blockVariantAtlases,
        occupied: getOccupied(),
        inFloor: blockInFloor,
        radius: blockAreaRadius
      });
      if (!res?.block || !Number.isFinite(res.distance)) return null;
      const hitPos = [
        ray.origin[0] + ray.dir[0] * res.distance,
        ray.origin[1] + ray.dir[1] * res.distance,
        ray.origin[2] + ray.dir[2] * res.distance
      ];
      const clip = geometry.camera.projectClip(hitPos);
      const depth = clip && clip[3] > 0 ? clip[2] / clip[3] : Infinity;
      return { kind: 'block', block: res.block, cell: res.cell, depth };
    }

    function pickAnyAt(point) {
      if (!geometry) return null;
      if (!geometry.hasPickData) drawScene({ forcePick: true });
      const charPartHit = geometry.pickCharDepth?.(...point) || null;
      const charWholeHit = geometry.pickWholeDepth?.(...point) || null;
      const mobHit = geometry.pickMobDepth?.(...point) || null;
      const blockHit = pickBlockWithDepth(point);

      const candidates = [];
      if (charPartHit) {
        candidates.push({
          kind: 'char',
          charId: charPartHit.id.charId,
          part: charPartHit.id.part,
          mesh: true,
          depth: charPartHit.depth
        });
      } else if (charWholeHit) {
        candidates.push({
          kind: 'char',
          charId: charWholeHit.id.charId,
          part: 'whole',
          mesh: false,
          depth: charWholeHit.depth
        });
      }
      if (mobHit) {
        candidates.push({
          kind: 'mob',
          mobId: mobHit.id.mobId,
          part: mobHit.id.part,
          mesh: true,
          depth: mobHit.depth
        });
      }
      if (blockHit) {
        candidates.push({
          kind: 'block',
          block: blockHit.block,
          cell: blockHit.cell,
          mesh: true,
          depth: blockHit.depth
        });
      }
      if (!candidates.length) return null;
      candidates.sort((a, b) => {
        if (a.mesh !== b.mesh) return a.mesh ? -1 : 1;
        return a.depth - b.depth;
      });
      return candidates[0];
    }

    function applyPickedHit(hit, shiftKey) {
      if (!hit) {
        if (shiftKey) return;
        selectedCharIds.clear();
        selectedMobIds.clear();
        selectedBlockCells.clear();
        if (objectPanelOpen()) selectMob();
        else if (blockTransformMode) selectPlacedBlock(null);
        else if (!characterPanel.hidden) selectPart(null, false);
        return;
      }

      if (shiftKey) {
        const onlySameChar = !characterPanel.hidden && hit.kind === 'char'
          && selectedCharIds.size === 1 && selectedCharIds.has(hit.charId)
          && selectedMobIds.size === 0 && selectedBlockCells.size === 0;
        if (onlySameChar) {
          selectPart(hit.part || 'whole', true);
          return;
        }
        if (hit.kind === 'char') {
          if (selectedCharIds.has(hit.charId) && totalSelectedObjects() > 1) {
            selectedCharIds.delete(hit.charId);
            if (activeCharId === hit.charId) {
              activeCharId = [...selectedCharIds].at(-1) || characters[0]?.id || null;
              syncActiveCharRefs();
            }
          } else {
            selectedCharIds.add(hit.charId);
            activeCharId = hit.charId;
            syncActiveCharRefs();
            updateAsset('skin');
          }
          selection = ['whole'];
          if (characterPanel.hidden) openInspector(characterPanel.id, true);
          updatePose();
          drawGuides();
          return;
        }
        if (hit.kind === 'mob') {
          if (selectedMobIds.has(hit.mobId) && totalSelectedObjects() > 1) {
            selectedMobIds.delete(hit.mobId);
            if (selectedMobId === hit.mobId) selectedMobId = [...selectedMobIds].at(-1);
          } else {
            selectedMobIds.add(hit.mobId);
            selectedMobId = hit.mobId;
          }
          selectedMobPart = 'root';
          const panel = inspectorForMob(selectedMobId);
          if (panel.hidden) openInspector(panel.id, true);
          updateMobPanel();
          drawGuides();
          return;
        }
        if (hit.kind === 'block') {
          const k = blockCellKey(hit.block.cell);
          if (selectedBlockCells.has(k) && totalSelectedObjects() > 1) {
            selectedBlockCells.delete(k);
            const fallback = selectedBlocksList().at(-1);
            selectedBlockCell = fallback ? fallback.cell : null;
          } else {
            selectedBlockCells.add(k);
            selectedBlockCell = hit.block.cell;
            blockFields.forEach((field, i) => { field.value = hit.block.cell[i]; });
            clearBlockFormError();
          }
          if (!blockPanelOpen) openInspector(blockPanel.id, true);
          if (!blockTransformMode) setBlockTransformMode(mode !== 'frame' ? mode : 'select');
          else {
            updateBlockPanel();
            drawGuides();
          }
          return;
        }
      }

      selectedCharIds.clear();
      selectedMobIds.clear();
      selectedBlockCells.clear();

      if (hit.kind === 'char') {
        selectedCharIds.add(hit.charId);
        const wasOnChar = !characterPanel.hidden;
        if (!wasOnChar) openInspector(characterPanel.id, true);
        const sameActiveChar = wasOnChar && hit.charId === activeCharId && selection.length > 0;
        if (hit.charId !== activeCharId) {
          activeCharId = hit.charId;
          syncActiveCharRefs();
          updateAsset('skin');
        }
        selectPart(sameActiveChar ? (hit.part || 'whole') : 'whole', false);
        return;
      }
      if (hit.kind === 'mob') {
        selectedMobIds.add(hit.mobId);
        const panel = inspectorForMob(hit.mobId);
        const wasOnMob = !panel.hidden;
        if (!wasOnMob) openInspector(panel.id, true);
        selectMob(hit.mobId, wasOnMob && hit.mobId === selectedMobId ? hit.part : 'root', true);
        return;
      }
      if (hit.kind === 'block') {
        selectedBlockCells.add(blockCellKey(hit.block.cell));
        if (!blockPanelOpen) openInspector(blockPanel.id, true);
        if (!blockTransformMode) setBlockTransformMode(mode !== 'frame' ? mode : 'select');
        selectPlacedBlock(hit.block, true);
      }
    }

    function updateBlockHover(force = false) {
      if (!blockPanelOpen || blockTransformMode || !blockPointer || !geometry || drag) return;
      const { cell, place, block } = blockTargetsAt(blockPointer);
      const removing = effectiveBlockTool() === 'remove';
      const next = removing ? cell : place;
      const nextGuideBlock = !next ? null : removing ? block
        : selectedBlock ? { id: selectedBlock, cell: next, rot: blockRot, half: blockHalf } : null;
      const sameCell = next && hoveredCell ? blockTools.sameCell(next, hoveredCell) : !next && !hoveredCell;
      if (force || !sameCell) {
        hoveredCell = next;
        hoveredBlock = nextGuideBlock;
        hoveredBlockFrame = removing && block?.transform ? blockTools.blockFrame(block, blockAtlas.defs) : null;
        drawGuides();
      }
    }

    function setBlockShift(held) {
      if (shiftBlockTool === held) return;
      shiftBlockTool = held;
      if (!blockPanelOpen) return;
      updateBlockPanel();
      updateHint();
      updateBlockHover(true);
    }

    function updateModifiers(event) {
      if (event.key === 'Shift') setBlockShift(event.shiftKey);
      if ((event.key === 'Shift' || event.key === 'Control') &&
          drag?.kind === 'transform' && drag.currentPoint !== drag.point) {
        drag.label = drag.transform(drag.currentPoint, event);
        updatePose();
        scheduleDraw();
      }
    }
    document.addEventListener('keydown', updateModifiers);
    document.addEventListener('keyup', updateModifiers);
    window.addEventListener('blur', () => {
      setBlockShift(false);
      exitFlyLook(true);
      stopFlyMotion(true);
    });
    document.addEventListener('pointerlockchange', () => {
      if (flyLookActive && document.pointerLockElement !== canvas) {
        exitFlyLook(true);
      }
    });
    document.addEventListener('mousemove', event => {
      if (!flyLookActive || !flyMode || root.hidden || failed || exportDialog.open) return;
      const mx = event.movementX || 0;
      const my = event.movementY || 0;
      if (!mx && !my) return;
      const targetCam = viewMode === 'camera' ? exportCam : viewportCam;
      const beforeCamObj = geometry?.camera || renderer.createCamera(targetCam, canvas.width, canvas.height);
      navigation.look(targetCam, beforeCamObj.eye, mx, my, canvas, targetCam === exportCam ? v => v : angle, flightLimit);
      updatePose();
      scheduleDraw(false, { viewportOnly: targetCam !== exportCam });
    });

    canvas.addEventListener('contextmenu', event => event.preventDefault());
    root.querySelector('.scene-inspector')?.addEventListener('pointerdown', () => animator?.clearFocus());
    canvas.addEventListener('pointerdown', event => {
      animator?.clearFocus();
      if (flyLookActive) {
        event.preventDefault();
        exitFlyLook(true);
        return;
      }
      if (event.button > 2 || drag || failed || !geometry) return;
      commitNumber();
      if (frame) drawScene();
      if (failed) return;
      canvas.focus({ preventScroll: true });
      const bounds = canvas.getBoundingClientRect();
      const point = pointOnCanvas(event, bounds);

      if (blockPanelOpen && !blockTransformMode && event.button === 0 && !event.altKey) {
        const { cell: hitCell, place } = blockTargetsAt(point);
        setBlockShift(event.shiftKey);
        const remove = effectiveBlockTool() === 'remove';
        const cell = remove ? hitCell : place;
        if (cell) editBlock(cell, remove, blockAreaRadius);
        return;
      }
      const removeOnTap = blockPanelOpen && blockTransformMode !== 'select' &&
        event.button === 2 && !event.altKey && !event.shiftKey;
      const actionCell = removeOnTap ? blockTargetsAt(point).cell : null;
      hoveredCell = null;

      const isCameraGesture = event.button !== 0 || event.altKey || currentTool() === 'frame';
      if (isCameraGesture) {
        const camAction = event.shiftKey ? 'pan' : 'orbit';
        const camTarget = viewMode === 'camera' ? 'export' : 'viewport';
        const startCam = cloneCam(camTarget === 'export' ? exportCam : viewportCam);
        const startCameraObj = renderer.createCamera(activeCam(), canvas.width, canvas.height);
        const restoreMode = (!characterPanel.hidden || objectPanelOpen()) && mode !== 'frame' ? mode : null;
        if (restoreMode) setMode('frame');
        drag = {
          id: event.pointerId,
          kind: camAction,
          camTarget,
          startCam,
          startCameraObj,
          before: snapshot(),
          point,
          currentPoint: point,
          restoreMode,
          removeOnTap,
          actionCell,
          allowPickOnTap: !(blockPanelOpen && !blockTransformMode) && event.button === 0 && !event.altKey && !restoreMode,
          flyLookOnTap: flyMode && !(blockPanelOpen && !blockTransformMode) && event.button === 0 && !event.altKey && !restoreMode
        };
        canvas.setPointerCapture(event.pointerId);
        if (blockPanelOpen) drawGuides();
        return;
      }

      const hitRadius = 9 * canvas.width / bounds.width;
      const handle = tools.hit(handles, point, hitRadius);
      if (!handle) {
        const hit = pickAnyAt(point);
        if (flyMode && !hit && event.button === 0 && !event.altKey) {
          enterFlyLook();
          return;
        }
        applyPickedHit(hit, event.shiftKey);
        return;
      }

      event.preventDefault();
      const multi = totalSelectedObjects() > 1;
      const block = !multi && blockTransformMode && activeBlock();
      const isMob = !multi && objectPanelOpen();
      const targets = multi
        ? multiObjectTargets()
        : (isMob ? mobTargets() : transformTargets(block)).map(target => ({
          ...target,
          view: block ? null : isMob ? geometry.mobViews.get(selectedMobId)?.get(target.partId) : geometry.charViews?.get(activeCharId)?.[target.partId]
        }));
      if (!targets.length) return;
      const evaluator = tools.beginTransform(handle, point, block ? blockTools.size : 1);
      const transform = (cursor, { ctrlKey, shiftKey }) => {
        if (handle.kind === 'axis' || handle.kind === 'plane') {
          const res = evaluator(cursor, block && ctrlKey ? blockTools.size / 2 : !block && shiftKey ? 1 : 0.1);
          const worldDelta = handle.kind === 'axis'
            ? handle.axis.map(component => component * res.delta)
            : handle.axes[0].map((component, i) => component * res.values[0] + handle.axes[1][i] * res.values[1]);
          const limit = block
            ? vectorConfigs.blockPosition.max * blockTools.size
            : vectorConfigs.position.max;
          for (const { data, view, apply } of targets) {
            if (view?.parent && targets.some(item => item.partId === view.parent)) continue;
            const position = view ? view.positionAxes.map((axis, i) => {
              const delta = axis.reduce((value, component, j) => value + component * worldDelta[j], 0);
              return data.position[i] + delta;
            }) : data.position.map((value, i) => value + worldDelta[i]);
            apply('position', position.map(value => clamp(value, -limit, limit)));
          }
          return res.label;
        } else if (handle.kind === 'rotate') {
          const res = evaluator(cursor, ctrlKey ? 5 : 1);
          for (const { data, apply } of targets) {
            apply('rotation', renderer.rotateLocal(data.rotation, handle.index, res.delta));
          }
          return res.label;
        }
        const index = handle.kind === 'scaleUniform' ? 0 : handle.index;
        const uniform = handle.kind === 'scaleUniform' || shiftKey || scaleLocks[block ? 'block' : isMob ? 'mob' : 'character'];
        const initial = targets.at(-1).data.scale[index];
        const rawFactor = evaluator(cursor);
        const factor = ctrlKey
          ? (initial + Math.round((rawFactor - 1) * initial * 2) / 2) / initial
          : Math.max(0.05, Math.round(rawFactor * 20) / 20);
        const applied = scaleTargets(targets, index, Math.max(0, factor), uniform);
        const scale = clamp(initial * applied, vectorConfigs.scale.min, vectorConfigs.scale.max);
        return `${scale.toFixed(2)}×`;
      };

      drag = {
        id: event.pointerId,
        kind: 'transform',
        camTarget: 'export',
        before: snapshot(),
        point,
        currentPoint: point,
        label: '',
        transform
      };
      canvas.setPointerCapture(event.pointerId);
    });

    canvas.addEventListener('pointermove', event => {
      const bounds = canvas.getBoundingClientRect();
      const point = pointOnCanvas(event, bounds);

      if (!drag) {
        if (flyLookActive || !geometry) return;
        if (blockPanelOpen && !blockTransformMode) {
          blockPointer = point;
          const previous = shiftBlockTool;
          setBlockShift(event.shiftKey);
          if (previous === shiftBlockTool) updateBlockHover();
          return;
        }
        const handle = tools.hit(handles, point, 9 * canvas.width / bounds.width);
        const nextHandle = handle?.id;
        const hoverHit = handle ? null : pickAnyAt(point);
        const nextPart = hoverHit?.kind === 'char'
          ? { charId: hoverHit.charId, part: (!characterPanel.hidden && hoverHit.charId === activeCharId && selection.length > 0) ? hoverHit.part : 'whole' }
          : null;
        const nextMob = hoverHit?.kind === 'mob'
          ? { mobId: hoverHit.mobId, part: (objectPanelOpen() && hoverHit.mobId === selectedMobId) ? hoverHit.part : 'root' }
          : null;
        const nextHoverBlock = hoverHit?.kind === 'block' ? hoverHit.block : null;
        const nextIsHover = Boolean(!handle && (
          (nextPart && (characterPanel.hidden || nextPart.charId !== activeCharId || !selection.length || !selection.includes(nextPart.part)))
          || (nextMob && (!objectPanelOpen() || nextMob.mobId !== selectedMobId || nextMob.part !== selectedMobPart))
          || (nextHoverBlock && !(blockPanelOpen && blockTransformMode && activeBlock() && blockTools.sameCell(nextHoverBlock.cell, activeBlock().cell)))
        ));
        if (hoveredHandle !== nextHandle
          || hoveredPart?.charId !== nextPart?.charId
          || hoveredPart?.part !== nextPart?.part
          || hoveredMob?.mobId !== nextMob?.mobId
          || hoveredMob?.part !== nextMob?.part
          || hoveredSelectBlock !== nextHoverBlock) {
          hoveredHandle = nextHandle;
          hoveredPart = nextPart;
          hoveredMob = nextMob;
          hoveredSelectBlock = nextHoverBlock;
          canvas.classList.toggle('has-handle', Boolean(handle));
          canvas.classList.toggle('is-hover-part', nextIsHover);
          drawGuides();
        }
        return;
      }

      if (drag.id !== event.pointerId) return;
      drag.currentPoint = point;
      if (drag.removeOnTap) {
        if (Math.hypot(point[0] - drag.point[0], point[1] - drag.point[1]) < 5 * canvas.width / bounds.width) return;
        drag.removeOnTap = false;
      }
      const dx = (point[0] - drag.point[0]) / canvas.width;
      const dy = (point[1] - drag.point[1]) / canvas.height;

      if (drag.kind === 'orbit') {
        const targetCam = drag.camTarget === 'export' ? exportCam : viewportCam;
        const s = drag.startCam;
        const yaw = Math.round(s.yaw - dx * 260);
        targetCam.yaw = targetCam === exportCam ? yaw : angle(yaw);
        targetCam.pitch = clamp(Math.round(s.pitch + dy * 170), -90, 90);
      } else if (drag.kind === 'pan') {
        const targetCam = drag.camTarget === 'export' ? exportCam : viewportCam;
        const s = drag.startCam;
        const camObj = drag.startCameraObj;
        const panScale = camObj.worldSizeAt(s.target, canvas.height);
        const panX = -dx * panScale * (canvas.width / canvas.height);
        const panY = dy * panScale;
        targetCam.target = [
          clamp(s.target[0] + camObj.right[0] * panX + camObj.up[0] * panY, -1024, 1024),
          clamp(s.target[1] + camObj.right[1] * panX + camObj.up[1] * panY, -256, 512),
          clamp(s.target[2] + camObj.right[2] * panX + camObj.up[2] * panY, -1024, 1024)
        ];
      } else {
        drag.label = drag.transform(point, event);
      }

      updatePose();
      scheduleDraw(false, {
        viewportOnly: (drag.kind === 'orbit' || drag.kind === 'pan') && drag.camTarget !== 'export'
      });
    });

    canvas.addEventListener('pointerleave', () => {
      canvas.classList.remove('has-handle', 'is-hover-part');
      blockPointer = null;
      if (hoveredCell) {
        hoveredCell = null;
        drawGuides();
      }
      if (hoveredHandle !== undefined || hoveredPart !== null || hoveredMob || hoveredSelectBlock) {
        hoveredHandle = undefined;
        hoveredPart = null;
        hoveredMob = null;
        hoveredSelectBlock = null;
        drawGuides();
      }
    });
    canvas.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      const active = drag;
      const bounds = canvas.getBoundingClientRect();
      const point = pointOnCanvas(event, bounds);
      const moved = Math.hypot(point[0] - active.point[0], point[1] - active.point[1]);
      if (active.kind === 'transform' && moved > 0) {
        active.transform(point, event);
        updatePose();
      }
      finishDrag();
      if (active.actionCell && active.removeOnTap && moved < 5 * canvas.width / bounds.width) {
        editBlock(active.actionCell, true);
      }
      if (active.allowPickOnTap && moved < 6 * canvas.width / bounds.width && geometry) {
        const hit = pickAnyAt(point);
        if (active.flyLookOnTap && !hit) enterFlyLook();
        else applyPickedHit(hit, event.shiftKey);
      }
    });
    canvas.addEventListener('pointercancel', event => {
      if (drag?.id === event.pointerId) finishDrag(true);
    });
    canvas.addEventListener('lostpointercapture', event => {
      if (drag?.id === event.pointerId) finishDrag(true);
    });

    let wheelTimer;
    let wheelBefore;
    canvas.addEventListener('wheel', event => {
      if (failed || !geometry) return;
      event.preventDefault();
      if (flyMode) {
        flySpeedMult = navigation.wheelSpeed(flySpeedMult, event.deltaY);
        updateHint();
        return;
      }
      const targetCam = viewMode === 'camera' ? exportCam : viewportCam;
      if (viewMode === 'camera' && !wheelBefore) wheelBefore = snapshot();
      targetCam.distance = clamp(Math.round(targetCam.distance * Math.exp(event.deltaY * 0.001) * 10) / 10, 1, 180);
      updatePose();
      scheduleDraw(false, { viewportOnly: targetCam !== exportCam });
      if (viewMode === 'camera') {
        clearTimeout(wheelTimer);
        wheelTimer = setTimeout(() => {
          if (wheelBefore) {
            record(wheelBefore);
            wheelBefore = null;
          }
        }, 250);
      }
    }, { passive: false });

    document.addEventListener('keydown', event => {
      if (exportDialog.open || event.target.closest?.('#texgenAiPanel, #texgenAiToggle, dialog')) return;
      if (root.hidden || root.inert || failed) return;
      const inField = Boolean(event.target.closest?.('input, select, textarea, [contenteditable]'));
      const inAnimator = Boolean(event.target.closest?.('#sceneAnimator')) || Boolean(animator?.isOpen() && animator?.hasFocus());
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !inField) {
        if (event.code === 'KeyZ' || event.code === 'KeyY') {
          event.preventDefault();
          if (event.shiftKey || event.code === 'KeyY') stepHistory(redoStack, undoStack);
          else stepHistory(undoStack, redoStack);
        } else if (inAnimator && event.code === 'KeyC' && animator?.hasSelectedKeys()) {
          if (animator.copySelectedKeys()) event.preventDefault();
        } else if (inAnimator && event.code === 'KeyV' && animator?.hasCopiedKeys()) {
          if (animator.pasteKeysAtPlayhead()) event.preventDefault();
        }
        return;
      }

      if (inField || event.altKey || event.ctrlKey || event.metaKey) return;

      if (event.key === 'Escape') {
        if (flyLookActive) exitFlyLook(true);
        else if (drag) finishDrag(true);
        else {
          selectedCharIds.clear();
          selectedMobIds.clear();
          selectedBlockCells.clear();
          if (objectPanelOpen()) selectMob();
          else if (blockTransformMode) setBlockTransformMode(null);
          else if (blockPanelOpen) openInspector(characterPanel.id);
          else if (!characterPanel.hidden) selectPart(null);
        }
        event.preventDefault();
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && inAnimator) {
        animator?.deleteSelectedKeys();
        event.preventDefault();
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && isMixedSelection()) {
        change(() => {
          for (const c of selectedCharsList()) {
            const idx = characters.indexOf(c);
            if (idx >= 0) characters.splice(idx, 1);
          }
          for (const m of selectedMobsList()) {
            const idx = mobs.indexOf(m);
            if (idx >= 0) mobs.splice(idx, 1);
          }
          for (const b of selectedBlocksList()) {
            const idx = blocks.indexOf(b);
            if (idx >= 0) blocks.splice(idx, 1);
          }
          if (selectedBlockCells.size) touchBlocks();
          selectedCharIds.clear();
          selectedMobIds.clear();
          selectedBlockCells.clear();
          activeCharId = characters[0]?.id ?? null;
          if (activeCharId) selectedCharIds.add(activeCharId);
          selectedMobId = undefined;
          selectedMobPart = 'root';
          selectedBlockCell = null;
          syncActiveCharRefs();
          selection = activeCharId ? ['whole'] : [];
        });
        renderMobCatalog();
        updateAsset('skin');
        updateBlockPanel();
        event.preventDefault();
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && blockTransformMode && (activeBlock() || selectedBlocksList().length)) {
        blockDeleteSelected.click();
        event.preventDefault();
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && objectPanelOpen() && (activeMob() || selectedMobsList().length)) {
        mobDelete.click();
        event.preventDefault();
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && !characterPanel.hidden && (activeChar() || selectedCharsList().length)) {
        charDeleteBtn.click();
        event.preventDefault();
        return;
      }
      if (drag) return;

      const keys = activeHotkeys();
      if (preferenceStore.matchKey(event.code, keys.flyToggle)) {
        setFlyMode(!flyMode);
        event.preventDefault();
        return;
      }
      const isFlyMove = navigation.isMovement(event.code, keys);
      if (flyMode && isFlyMove) {
        flyPressed.add(event.code);
        startFlyLoop();
        event.preventDefault();
        return;
      }

      if (animator?.isOpen()) {
        if (event.code === 'Space') {
          animator.togglePlay();
          event.preventDefault();
          return;
        }
        if (event.code === 'KeyK') {
          animator.insertKeyForSelection();
          event.preventDefault();
          return;
        }
        if (event.target.closest?.('#sceneAnimator') && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
          animator.stepFrame(event.code === 'ArrowLeft' ? -1 : 1);
          event.preventDefault();
          return;
        }
      }

      const toolShortcut = preferenceStore.matchKey(event.code, keys.frameTool) ? 'frame'
        : preferenceStore.matchKey(event.code, keys.moveTool) ? 'position'
        : preferenceStore.matchKey(event.code, keys.rotateTool) ? 'rotation'
        : preferenceStore.matchKey(event.code, keys.scaleTool) ? 'scale'
        : null;
      if (toolShortcut) {
        activateTool(toolShortcut);
        event.preventDefault();
      } else if (preferenceStore.matchKey(event.code, keys.viewToggle) || event.code === 'Digit0' || event.code === 'Numpad0') {
        setViewMode(viewMode === '3d' ? 'camera' : '3d');
        event.preventDefault();
      } else if (preferenceStore.matchKey(event.code, keys.focusSelected) && viewMode === '3d') {
        const primaryId = primaryPart();
        const selBlock = blockPanelOpen && blockTransformMode && activeBlock();
        const pivot = objectPanelOpen()
          ? geometry?.mobViews.get(selectedMobId)?.get(selectedMobPart)?.pivot3D
          : selBlock && blockAtlas && geometry
            ? blockTools.blockView(geometry.camera, selBlock, blocks, blockAtlas.defs, getOccupied())?.pivot3D
            : primaryId && geometry?.charViews?.get(activeCharId)?.[primaryId]?.pivot3D;
        viewportCam.target = pivot ? [...pivot] : [0, 16, 0];
        scheduleDraw(false, { viewportOnly: true });
        event.preventDefault();
      } else if (viewMode === '3d' && (event.code === 'Digit1' || event.code === 'Numpad1')) {
        Object.assign(viewportCam, { yaw: 0, pitch: 0, target: [0, 16, 0] });
        scheduleDraw(false, { viewportOnly: true });
        event.preventDefault();
      } else if (viewMode === '3d' && (event.code === 'Digit3' || event.code === 'Numpad3')) {
        Object.assign(viewportCam, { yaw: 90, pitch: 0, target: [0, 16, 0] });
        scheduleDraw(false, { viewportOnly: true });
        event.preventDefault();
      } else if (viewMode === '3d' && (event.code === 'Digit7' || event.code === 'Numpad7')) {
        Object.assign(viewportCam, { yaw: 0, pitch: 85, target: [0, 16, 0] });
        scheduleDraw(false, { viewportOnly: true });
        event.preventDefault();
      }
    });

    document.addEventListener('keyup', event => {
      if (!flyPressed.size) return;
      let removed = false;
      for (const held of [...flyPressed]) {
        if (held === event.code || preferenceStore.matchKey(held, event.code)) {
          flyPressed.delete(held);
          removed = true;
        }
      }
      if (removed && flyMode) event.preventDefault();
      if (!flyPressed.size) stopFlyMotion(true);
    });

    exportButton.addEventListener('click', () => {
      if (exporting || failed) return;
      animator?.pause();
      exportVideoMode = Boolean(animator?.isOpen());
      exportAbortRequested = false;
      if (exportVideoMode) {
        const maxDur = animator.getDuration();
        videoRangeFrames = [0, maxDur];
      }
      exportDimensions.forEach((field, i) => { field.value = lastExportSize[i]; });
      exportError.textContent = '';
      exportDialog.showModal();
      setExportState();
    });

    for (const btn of formatButtons) {
      btn.addEventListener('click', () => {
        activeExportFormat = btn.dataset.exportFormat;
        saveExportPreferences();
        exportError.textContent = '';
        updateExportOptions();
      });
    }
    for (const btn of videoFormatButtons) {
      btn.addEventListener('click', () => {
        activeVideoFormat = btn.dataset.exportVideoFormat;
        saveExportPreferences();
        exportError.textContent = '';
        updateExportOptions();
      });
    }
    for (const btn of videoUnitButtons) {
      btn.addEventListener('click', () => {
        videoRangeUnit = btn.dataset.videoUnit;
        saveExportPreferences();
        exportError.textContent = '';
        syncVideoRangeUI();
        renderExportPreview();
      });
    }
    const handleRangeInput = (isStart, inputEl) => {
      if (!Number.isFinite(inputEl.valueAsNumber)) return;
      const fps = animator?.getFps() || 30;
      const maxDur = animator?.getDuration() || 150;
      const frameVal = videoRangeUnit === 'seconds'
        ? Math.round(inputEl.valueAsNumber * fps)
        : Math.round(inputEl.valueAsNumber);
      videoRangeFrames[isStart ? 0 : 1] = clamp(frameVal, 0, maxDur);
      exportError.textContent = videoRangeFrames[1] < videoRangeFrames[0] ? t('videoRangeInvalid') : '';
      syncVideoRangeUI(inputEl);
      const previousFrame = animator?.getCurrentFrame();
      try {
        animator?.evalFrameForExport(videoRangeFrames[isStart ? 0 : 1]);
        renderExportPreview();
      } finally {
        if (previousFrame != null) animator.evalFrameForExport(previousFrame);
      }
    };
    exportStartInput?.addEventListener('input', () => handleRangeInput(true, exportStartInput));
    exportEndInput?.addEventListener('input', () => handleRangeInput(false, exportEndInput));
    exportStartInput?.addEventListener('blur', () => syncVideoRangeUI());
    exportEndInput?.addEventListener('blur', () => syncVideoRangeUI());
    for (const btn of ssaaButtons) {
      btn.addEventListener('click', () => {
        activeSsaa = Number(btn.dataset.exportSsaa) || 1;
        saveExportPreferences();
        updateExportOptions();
      });
    }
    exportZoomInput.addEventListener('input', () => {
      if (!Number.isFinite(exportZoomInput.valueAsNumber)) return;
      cropState.zoom = clamp(exportZoomInput.valueAsNumber / 100, 1, 5);
      saveExportPreferences();
      renderExportPreview();
    });
    exportZoomInput.addEventListener('blur', () => {
      exportZoomInput.value = String(Math.round(cropState.zoom * 100));
    });
    function commitSharpnessInput() {
      exportSharpnessInput.value = exportSharpness.value;
    }
    exportSharpnessInput.addEventListener('change', commitSharpnessInput);
    exportSharpnessInput.addEventListener('blur', commitSharpnessInput);
    exportSharpnessInput.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      commitSharpnessInput();
    });
    exportForm.addEventListener('input', event => {
      if (event.target === exportAlpha) wantsTransparentBackground = exportAlpha.checked;
      if (event.target === exportZoom) {
        cropState.zoom = Number(exportZoom.value) / 100;
      }
      if (event.target === exportZoomInput) return;
      if (event.target === exportSharpnessInput) {
        if (!Number.isFinite(exportSharpnessInput.valueAsNumber)) return;
        exportSharpness.valueAsNumber = clamp(Math.round(exportSharpnessInput.valueAsNumber), 0, 100);
      }
      saveExportPreferences();
      exportError.textContent = '';
      updateExportOptions(event.target);
    });
    exportCropReset.addEventListener('click', () => {
      cropState = { panX: 0, panY: 0, zoom: 1 };
      saveExportPreferences();
      renderExportPreview();
    });

    let cropDrag = null;
    exportStage.addEventListener('pointerdown', event => {
      if (event.button !== 0 || exporting) return;
      event.preventDefault();
      const [w, h] = getExportResolution();
      const m = computeCropMetrics(w, h);
      cropDrag = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        panX: cropState.panX,
        panY: cropState.panY,
        bh: m.bh
      };
      exportStage.setPointerCapture(event.pointerId);
    });
    exportStage.addEventListener('pointermove', event => {
      if (!cropDrag || cropDrag.id !== event.pointerId) return;
      const dx = event.clientX - cropDrag.startX;
      const dy = event.clientY - cropDrag.startY;
      cropState.panX = clamp(cropDrag.panX + dx / cropDrag.bh, -0.85, 0.85);
      cropState.panY = clamp(cropDrag.panY + dy / cropDrag.bh, -0.85, 0.85);
      renderExportPreview();
    });
    const endCropDrag = event => {
      if (!cropDrag || cropDrag.id !== event.pointerId) return;
      if (exportStage.hasPointerCapture(event.pointerId)) exportStage.releasePointerCapture(event.pointerId);
      cropDrag = null;
      saveExportPreferences();
    };
    exportStage.addEventListener('pointerup', endCropDrag);
    exportStage.addEventListener('pointercancel', endCropDrag);
    exportStage.addEventListener('wheel', event => {
      if (exporting) return;
      event.preventDefault();
      cropState.zoom = clamp(Math.round(cropState.zoom * Math.exp(-event.deltaY * 0.0012) * 20) / 20, 1, 5);
      saveExportPreferences();
      renderExportPreview();
    }, { passive: false });
    exportSwap.addEventListener('click', () => {
      const tmp = exportWidth.value;
      exportWidth.value = exportHeight.value;
      exportHeight.value = tmp;
      saveExportPreferences();
      exportError.textContent = '';
      updateExportOptions();
    });
    exportCancel.addEventListener('click', () => {
      if (exporting && exportVideoMode) {
        exportAbortRequested = true;
        exportCancel.disabled = true;
        return;
      }
      exportDialog.close();
    });
    exportClose.addEventListener('click', () => { if (!exporting) exportDialog.close(); });
    exportDialog.addEventListener('cancel', event => {
      if (exporting) event.preventDefault();
    });

    exportForm.addEventListener('submit', event => {
      event.preventDefault();
      exportSceneFile(false);
    });
    exportBlender.addEventListener('click', () => exportSceneFile(true));

    async function exportSceneFile(blender) {
      if (exporting || failed) return;
      const [width, height] = exportPreset.value === 'custom'
        ? [exportWidth.valueAsNumber, exportHeight.valueAsNumber]
        : exportPreset.value.split('x').map(Number);
      if (![width, height].every(n => Number.isInteger(n) && n >= 1 && n <= 4096) || width * height > 4096 * 2160) {
        exportError.textContent = t('imageSizeLimit');
        return;
      }
      if (!blender && exportVideoMode && videoRangeFrames[1] < videoRangeFrames[0]) {
        exportError.textContent = t('videoRangeInvalid');
        return;
      }
      const cleanName = exportName.value.trim().replace(/[\\/:*?"<>|]/g, '') || 'burnstudio-scene';
      exporting = true;
      exportAbortRequested = false;
      exportError.textContent = '';
      setStatus('');
      setExportState();
      if (blender) exportCancel.disabled = true;
      const savedAnimFrame = !blender && exportVideoMode ? animator?.getCurrentFrame() : null;
      const saveAfterExport = !blender && exportVideoMode && autosaveTimer != null;
      if (saveAfterExport) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
      try {
        paint ??= renderer.create(canvas, getMatteColor());
        const m = computeCropMetrics(width, height);
        await Promise.all([...pendingImports]);
        if (blocks.some(block => (!blender || !block.hidden) && !blockAtlas?.defs.has(block.id))) {
          exportError.textContent = t('exportBlocksMissing');
          return;
        }
        if (mobs.length) {
          await mobTools.ensureTexturesForMobs(mobs);
          await Promise.all([...pendingImports]);
          await Promise.all(mobs.map(mob => itemTextureEntry(mob)?.promise));
        }
        const neededSources = [...new Set(blocks.map(b => b.textureSource).filter(Boolean))];
        if (neededSources.length) {
          await Promise.all(neededSources.map(ensureBlockVariantAtlas));
        }

        if (blender) {
          const payload = renderCharactersPayload();
          for (const ch of payload) {
            const skinName = characters.find(c => c.id === ch.id)?.skin?.name;
            ch.name = skinName?.replace(/\.png$/i, '') || 'Player';
          }
          const bytes = await window.BurnStudioSceneGLB.encodeScene({
            characters: payload, mobs, blocks, blockAtlas, blockVariantAtlases,
            itemTextures: itemRenderTextures(), mobName, cam: exportCam,
            crop: m.cropForRenderer, emptyMessage: t('blenderEmpty')
          }, {width, height}, cleanName);
          await saveSceneOutput(new Blob([bytes], {type:'model/gltf-binary'}), cleanName, 'glb');
          return;
        }

        const target = document.createElement('canvas');
        target.width = width;
        target.height = height;
        if (exportVideoMode) {
          const fps = animator?.getFps() || 30;
          const format = activeVideoFormat;
          const transparent = format !== 'mp4' && exportAlpha.checked;
          const [startF, endF] = videoRangeFrames;
          const totalFrames = endF - startF + 1;
          const quality = Number(exportQuality.value);

          let session = null;
          if (window.__BurnStudioVideoMock) {
            session = await window.__BurnStudioVideoMock.begin({ width, height, fps, format, quality, transparent, fileName: cleanName, startF, endF });
          } else if (window.__TAURI__?.core) {
            session = await window.__TAURI__.core.invoke('begin_scene_video', {
              params: { width, height, fps, format, quality, transparent, fileName: cleanName }
            });
          } else {
            throw new Error(t('videoFfmpegMissing'));
          }
          if (!session) return;
          activeVideoSessionId = session.sessionId;

          const ctx = target.getContext('2d', { willReadFrequently: true });
          const sharpness = exportSharpness.valueAsNumber / 100;
          const itemTex = itemRenderTextures();
          for (let i = 0; i < totalFrames; i++) {
            if (exportAbortRequested) return;
            const curFrame = startF + i;
            animator.evalFrameForExport(curFrame);
            paint.exportImage(target, {
              characters: renderCharactersPayload(),
              activeCharId,
              background: assets.background.image,
              cam: exportCam,
              blocks,
              blockVersion,
              mobs,
              itemTextures: itemTex,
              blockAtlas,
              blockVariantAtlases,
              blockVariantVersion,
              onMobTextureReady: scheduleDraw,
              showBackground: true,
              transparent,
              ssaa: activeSsaa,
              sharpness,
              crop: m.cropForRenderer
            });
            const rgba = ctx.getImageData(0, 0, width, height).data;
            if (window.__BurnStudioVideoMock) {
              await window.__BurnStudioVideoMock.pushFrame(session.sessionId, curFrame, rgba);
            } else {
              await window.__TAURI__.core.invoke('push_scene_video_frame', new Uint8Array(rgba.buffer), {
                headers: { 'x-session-id': activeVideoSessionId }
              });
            }
            const done = i + 1;
            const pct = Math.round((done / totalFrames) * 100);
            if (exportProgressFill) exportProgressFill.style.width = `${pct}%`;
            if (exportProgressText) exportProgressText.textContent = t('videoProgress')
              .replace('{done}', String(done)).replace('{total}', String(totalFrames)).replace('{pct}', String(pct));
            await new Promise(r => requestAnimationFrame(r));
          }

          if (exportAbortRequested) return;
          videoFinishing = exportCancel.disabled = true;
          if (exportProgressText) exportProgressText.textContent = t('videoEncoding').replace('{format}', format.toUpperCase());
          if (window.__BurnStudioVideoMock) {
            await window.__BurnStudioVideoMock.finish(session.sessionId);
          } else {
            await window.__TAURI__.core.invoke('finish_scene_video', { sessionId: activeVideoSessionId });
          }
          activeVideoSessionId = null;
          setStatus('videoSaved');
          exportDialog.close();
          return;
        }

        const format = activeExportFormat;
        const mime = `image/${format}`;
        const ext = format === 'jpeg' ? 'jpg' : format;
        const transparent = format !== 'jpeg' && exportAlpha.checked;
        const quality = Number(exportQuality.value) / 100;
        paint.exportImage(target, {
          characters: renderCharactersPayload(),
          activeCharId,
          background: assets.background.image,
          cam: exportCam,
          blocks,
          blockVersion,
          mobs,
          itemTextures: itemRenderTextures(),
          blockAtlas,
          blockVariantAtlases,
          blockVariantVersion,
          onMobTextureReady: scheduleDraw,
          showBackground: true,
          transparent,
          ssaa: activeSsaa,
          sharpness: exportSharpness.valueAsNumber / 100,
          crop: m.cropForRenderer
        });
        const blob = await new Promise(resolve => target.toBlob(resolve, mime, quality));
        if (!blob || blob.type !== mime) throw new Error(`Could not encode ${mime}`);
        await saveSceneOutput(blob, cleanName, ext);
      } catch (error) {
        console.error('Scene Creator export:', error);
        exportError.textContent = String(error?.message || error || t('saveError'));
      } finally {
        if (activeVideoSessionId) {
          try {
            if (window.__BurnStudioVideoMock) await window.__BurnStudioVideoMock.cancel?.(activeVideoSessionId);
            else await window.__TAURI__.core.invoke('cancel_scene_video', { sessionId: activeVideoSessionId });
          } catch (error) {
            console.error('Scene Creator export cleanup:', error);
          }
          activeVideoSessionId = null;
        }
        videoFinishing = exporting = false;
        if (exportVideoMode && savedAnimFrame != null) animator?.evalFrameForExport(savedAnimFrame);
        if (saveAfterExport) scheduleAutosave();
        setExportState();
        if (exportDialog.open) (blender ? exportBlender : exportSave).focus();
        else exportButton.focus();
      }
    }

    async function saveSceneOutput(blob, name, ext) {
      if (window.__TAURI__?.core) {
        const saved = await window.__TAURI__.core.invoke('save_scene_image',
          new Uint8Array(await blob.arrayBuffer()),
          { headers: { 'x-file-name-encoded': encodeURIComponent(name) } });
        if (!saved) return;
        setStatus('saved');
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${name}.${ext}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        setStatus('downloaded');
      }
      exportDialog.close();
    }

    function resetScene() {
      itemPackModels.clear();
      for (const [id, entry] of customTextures) {
        if (entry.kind !== 'Block') continue;
        blockVariantAtlases.get(id)?.image.close?.();
        blockVariantAtlases.delete(id);
        blockAtlas?.defs.delete(id);
      }
      if (isCustomBlock(selectedBlock)) selectedBlock = blockAtlas?.materials[0]?.id;
      customTextures.clear();
      renderCustomTextures();
      customMessage('Block');
      customMessage('Item');
      for (const [id, asset] of importedModels) {
        mobTools.models.delete(id);
        asset.gpuTextures?.forEach(texture => texture.image.close?.());
      }
      importedModels.clear();
      modelError.textContent = '';
      hasSceneFrame = false;
      geometry = undefined;
      for (const bitmap of charSkinCache.values()) bitmap?.close?.();
      charSkinCache = new Map();
      for (const asset of Object.values(assets)) {
        asset.revision++;
        asset.image?.close();
        Object.assign(asset, { image: null, name: '', blob: null, dataUrl: '', errorKey: '', busy: false });
      }
      characters = [makeCharacter(1)];
      activeCharId = 1;
      nextCharId = 2;
      syncActiveCharRefs();
      blocks = [];
      touchBlocks();
      touchBlockVariants();
      mobs = [];
      nextMobId = 1;
      selectedCharIds.clear();
      selectedMobIds.clear();
      selectedBlockCells.clear();
      selectedMobId = undefined;
      selectedMobPart = 'root';
      hoveredBlock = hoveredBlockFrame = null;
      selectedBlockCell = null;
      blockAreaRadius = blockTools.defaultAreaRadius || 12;
      ghostCharacter = true;
      viewportCam = cloneCam(initialViewportCam);
      exportCam = getDefaultExportCam();
      matchedLens = undefined;
      viewMode = '3d';
      selection = ['whole'];
      mode = 'rotation';
      setFlyMode(false);
      flySpeedMult = 1;
      undoStack.length = redoStack.length = 0;
      lastSavedAt = 0;
      animator?.reset();
      setStatus('');
    }

    function restoreBackground(info) {
      if (!info?.blob && !info?.dataUrl) return;
      const asset = assets.background;
      const revision = ++asset.revision;
      Object.assign(asset, { name: info.name || '', blob: info.blob, dataUrl: info.dataUrl, busy: true });
      const decoding = info.blob ? createImageBitmap(info.blob) : preferenceStore.decodeImage(info.dataUrl);
      decoding.then(bitmap => {
        if (revision !== asset.revision) {
          bitmap.close();
          return;
        }
        asset.image = bitmap;
      }).catch(() => {
        if (revision === asset.revision) asset.errorKey = 'readError';
      }).finally(() => {
        if (revision !== asset.revision) return;
        asset.busy = false;
        updateAsset('background');
        scheduleDraw();
      });
    }

    function restoreScene(saved) {
      if (!saved) return;
      if (Array.isArray(saved.customTextures)) {
        for (const entry of saved.customTextures) {
          if (!entry || !/^custom_[0-9a-f]{32}$/.test(entry.id) || !Object.hasOwn(customControls, entry.kind) ||
              typeof entry.name !== 'string' || !(entry.blob instanceof Blob)) continue;
          customTextures.set(entry.id, entry);
          trackImport(prepareCustomTexture(entry).catch(error => console.error('Scene Creator custom texture:', error)));
        }
      }
      try {
        if (Array.isArray(saved.characters)) {
          const validVec = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
          const restored = [];
          for (const src of saved.characters.slice(0, 32)) {
            if (!src || !Number.isSafeInteger(src.id) || src.id < 1) continue;
            const cParts = structuredClone(initialParts);
            if (src.parts) {
              for (const id of ids) {
                const sp = src.parts[id];
                if (!sp) continue;
                if (validVec(sp.position)) cParts[id].position = [...sp.position];
                if (validVec(sp.rotation)) cParts[id].rotation = [...sp.rotation];
                if (validVec(sp.scale)) cParts[id].scale = [...sp.scale];
                if (validVec(sp.pivot)) cParts[id].pivot = [...sp.pivot];
                if (typeof sp.base === 'boolean') cParts[id].base = sp.base;
                if (typeof sp.outer === 'boolean') cParts[id].outer = sp.outer;
              if (Number.isFinite(sp.rounding)) cParts[id].rounding = clamp(sp.rounding, 0, 100);
              }
            }
            const cRoot = defaultCharacterRoot();
            if (src.characterRoot && typeof src.characterRoot === 'object') {
              const cr = src.characterRoot;
              if (validVec(cr.position)) cRoot.position = cr.position.map(v => clamp(Number(v) || 0, -2048, 2048));
              if (validVec(cr.rotation)) cRoot.rotation = cr.rotation.map(v => Number.isFinite(Number(v)) ? Number(v) : 0);
              if (validVec(cr.scale)) cRoot.scale = cr.scale.map(v => Math.max(v, vectorConfigs.scale.min));
              if (validVec(cr.pivot)) cRoot.pivot = [...cr.pivot];
            }
            const cSkin = src.skin && typeof src.skin.dataUrl === 'string'
              ? { name: String(src.skin.name || 'skin.png'), dataUrl: src.skin.dataUrl }
              : null;
            if (cSkin) ensureCharSkinBitmap(cSkin);
            restored.push({
              id: src.id,
              model: src.model === 'slim' ? 'slim' : 'classic',
              skin: cSkin,
              parts: cParts,
              characterRoot: cRoot,
              ...(src.hidden ? { hidden: true } : {})
            });
          }
          characters = restored;
          nextCharId = Math.max(1, ...characters.map(c => c.id + 1));
          activeCharId = characters.some(c => c.id === saved.activeCharId) ? saved.activeCharId : (characters[0]?.id ?? null);
          syncActiveCharRefs();
        } else {
          const legacyParts = structuredClone(initialParts);
          if (saved.parts) {
            for (const id of ids) {
              if (!saved.parts[id]) continue;
              const src = saved.parts[id];
              if (Array.isArray(src.position)) legacyParts[id].position = [...src.position];
              if (Array.isArray(src.rotation)) legacyParts[id].rotation = [...src.rotation];
              if (Array.isArray(src.scale)) legacyParts[id].scale = [...src.scale];
              if (typeof src.base === 'boolean') legacyParts[id].base = src.base;
              if (typeof src.outer === 'boolean') legacyParts[id].outer = src.outer;
            }
          }
          const legacyRoot = defaultCharacterRoot();
          if (saved.characterRoot && typeof saved.characterRoot === 'object') {
            const cr = saved.characterRoot;
            if (Array.isArray(cr.position) && cr.position.length === 3) legacyRoot.position = cr.position.map(v => clamp(Number(v) || 0, -2048, 2048));
            if (Array.isArray(cr.rotation) && cr.rotation.length === 3) legacyRoot.rotation = cr.rotation.map(v => Number.isFinite(Number(v)) ? Number(v) : 0);
            if (Array.isArray(cr.scale) && cr.scale.length === 3) legacyRoot.scale = cr.scale.map(v => Math.max(Number(v) || 1, vectorConfigs.scale.min));
          }
          const legacySkin = saved.skin && typeof saved.skin.dataUrl === 'string'
            ? { name: String(saved.skin.name || 'skin.png'), dataUrl: saved.skin.dataUrl }
            : null;
          if (legacySkin) ensureCharSkinBitmap(legacySkin);
          const modelOverride = saved.modelOverride ?? (saved.selectedModel === 'slim' || Boolean(saved.skin));
          const legacyModel = modelOverride && ['slim', 'classic'].includes(saved.selectedModel)
            ? saved.selectedModel
            : scenePrefs.defaultModel;
          characters = [{
            id: 1,
            model: legacyModel,
            skin: legacySkin,
            parts: legacyParts,
            characterRoot: legacyRoot
          }];
          activeCharId = 1;
          nextCharId = 2;
          syncActiveCharRefs();
        }
        if (Array.isArray(saved.exportCam?.target)) exportCam = cloneCam(saved.exportCam);
        if (Array.isArray(saved.blocks)) {
          blocks = saved.blocks.filter(block => block && (blockTools.validId(block.id) || customTextures.get(block.id)?.kind === 'Block') && blockTools.validCell(block.cell))
            .slice(0, blockTools.maxBlocks).map(block => {
              const { transform } = block;
              if (!transform) return block;
              if (['position', 'rotation', 'scale'].every(key => Array.isArray(transform[key])
                && transform[key].length === 3 && transform[key].every(Number.isFinite))) {
                block.transform = {
                  position: transform.position.map(v => clamp(v, -2048, 2048)),
                  rotation: [...transform.rotation],
                  scale: transform.scale.map(v => Math.max(v, vectorConfigs.scale.min))
                };
              } else delete block.transform;
              if (typeof block.textureSource === 'string' && block.textureSource) {
                ensureBlockVariantAtlas(block.textureSource);
              }
              return block;
            });
          touchBlocks();
        }
        if (Array.isArray(saved.importedModels)) {
          for (const asset of saved.importedModels) registerImportedModel(asset);
        }
        if (Array.isArray(saved.mobs)) {
          const validVector = values => Array.isArray(values) && values.length === 3 && values.every(Number.isFinite);
          const byId = new Map();
          for (const mob of saved.mobs) {
            if (byId.size >= mobTools.maxMobs) break;
            if (!mob || !Number.isSafeInteger(mob.id) || mob.id < 1 || mob.id >= Number.MAX_SAFE_INTEGER ||
              byId.has(mob.id) || !mobTools.models.has(mob.model) || !validVector(mob.position)) continue;
            const transforms = {};
            for (const part of ['root', ...mobTools.models.get(mob.model).parts.map(item => item.id)]) {
              const pose = mob.transforms?.[part];
              if (!pose || !['position', 'rotation', 'scale'].every(key => validVector(pose[key]))) continue;
              transforms[part] = {
                position: pose.position.map(v => clamp(v, -2048, 2048)),
                rotation: [...pose.rotation],
                scale: pose.scale.map(v => Math.max(v, vectorConfigs.scale.min)),
                ...(validVector(pose.pivot) ? { pivot: [...pose.pivot] } : {})
              };
            }
            const restoredMob = {
              id: mob.id,
              model: mob.model,
              position: mob.position.map(v => clamp(v, -4096, 4096)),
              transforms,
              ...(mob.hidden ? { hidden: true } : {})
            };
            if (mob.rounding && typeof mob.rounding === 'object') {
              restoredMob.rounding = Object.fromEntries(Object.entries(mob.rounding)
                .filter(([, value]) => Number.isFinite(value))
                .map(([part, value]) => [part, clamp(value, 0, 100)]));
            }
            if (typeof mob.textureSource === 'string' && mob.textureSource) {
              restoredMob.textureSource = mob.textureSource;
            }
            if (mob.customTexture && typeof mob.customTexture.dataUrl === 'string') {
              restoredMob.customTexture = {
                name: String(mob.customTexture.name || 'texture.png'),
                dataUrl: mob.customTexture.dataUrl
              };
            }
            byId.set(mob.id, restoredMob);
          }
          mobs = [...byId.values()];
          nextMobId = Math.max(0, ...byId.keys()) + 1;
        }
        if (Number.isFinite(saved.blockAreaRadius)) {
          blockAreaRadius = clamp(Math.round(saved.blockAreaRadius), 4, 32);
        }
        if (typeof saved.ghostCharacter === 'boolean') {
          ghostCharacter = saved.ghostCharacter;
        }
        if (Array.isArray(saved.viewportCam?.target)) viewportCam = cloneCam(saved.viewportCam);
        if (Number.isFinite(saved.matchedLens?.fov) && typeof saved.matchedLens.ortho === 'boolean') {
          matchedLens = saved.matchedLens;
        }
        if (saved.viewMode === 'camera' || saved.viewMode === '3d') viewMode = saved.viewMode;
        if (Array.isArray(saved.selection)) {
          selection = saved.selection.filter(id => id === 'whole' || ids.includes(id));
        }
        if (Number.isFinite(saved.savedAt)) lastSavedAt = saved.savedAt;
        if (animator) {
          animatorApplying = true;
          animator.importState(saved.animation);
          animatorApplying = false;
        }

        restoreBackground(saved.background);
      } catch (error) {
        console.error('Scene Creator restore:', error);
      }
    }

    function readTrackFromData(src, trackId) {
      if (trackId === 'camera:export') {
        const cam = src.exportCam;
        return cam ? {
          target: [...cam.target],
          yaw: cam.yaw,
          pitch: cam.pitch,
          distance: cam.distance,
          fov: cam.fov,
          ortho: Boolean(cam.ortho)
        } : null;
      }
      if (trackId.startsWith('char:')) {
        const [, idStr, partId] = trackId.split(':');
        const ch = src.characters.find(c => c.id === Number(idStr));
        if (!ch) return null;
        if (partId === 'whole') {
          const r = ch.characterRoot || defaultCharacterRoot();
          return { position: [...r.position], rotation: [...r.rotation], scale: [...r.scale], pivot: [...(r.pivot || [0, 0, 0])] };
        }
        const p = ch.parts?.[partId];
        return p ? { position: [...p.position], rotation: [...p.rotation], scale: [...p.scale] } : null;
      }
      if (trackId.startsWith('mob:')) {
        const [, idStr, ...rest] = trackId.split(':');
        const partId = rest.join(':');
        const m = src.mobs.find(item => item.id === Number(idStr));
        if (!m) return null;
        const tr = m.transforms?.[partId] || mobTools.defaultTransform;
        return { position: [...tr.position], rotation: [...tr.rotation], scale: [...tr.scale], ...(tr.pivot ? { pivot: [...tr.pivot] } : {}) };
      }
      if (trackId.startsWith('block:')) {
        const key = trackId.slice(6);
        const b = src.blocks.find(item => blockCellKey(item.cell) === key);
        if (!b) return null;
        const tr = b.transform || blockTools.defaultTransform;
        return { position: [...tr.position], rotation: [...tr.rotation], scale: [...tr.scale] };
      }
      return null;
    }

    if (window.BurnStudioSceneAnimator) {
      animator = window.BurnStudioSceneAnimator.create({
        getTracksDescriptor() {
          const out = [{ id: 'camera:export', label: t('animCamera'), children: [] }];
          for (const ch of characters) {
            out.push({
              id: `char:${ch.id}`,
              label: t('animCharacter').replace('{n}', ch.id),
              children: [
                { id: `char:${ch.id}:whole`, label: t('animWhole') },
                ...ids.map(pid => ({ id: `char:${ch.id}:${pid}`, label: t(pid) }))
              ]
            });
          }
          for (const m of mobs) {
            const def = mobTools.models.get(m.model);
            const isItem = m.model.startsWith('item:');
            const partsList = isItem ? [] : (def?.parts || []);
            out.push({
              id: `mob:${m.id}`,
              label: `${mobName(m.model)} #${m.id}`,
              children: [
                { id: `mob:${m.id}:root`, label: mobPartName('root') },
                ...partsList.map(p => ({ id: `mob:${m.id}:${p.id}`, label: p.name || mobPartName(p.id) }))
              ]
            });
          }
          const animTracks = animator?.getTrackIds() || [];
          const trackedBlocks = new Set([
            ...selectedBlockCells,
            ...animTracks.filter(id => id.startsWith('block:')).map(id => id.slice(6))
          ]);
          for (const cellKey of trackedBlocks) {
            const blk = blocks.find(b => blockCellKey(b.cell) === cellKey);
            if (!blk) continue;
            const bName = blockAtlas?.defs.get(blk.id)?.label || blk.id.replace('minecraft:', '');
            out.push({ id: `block:${cellKey}`, label: `${bName} (${cellKey})`, children: [] });
          }
          return out;
        },
        readTargetValue: trackId => readTrackFromData({ exportCam, characters, mobs, blocks }, trackId),
        writeTargetValue(trackId, val) {
          if (trackId === 'camera:export') {
            if (Array.isArray(val.target)) exportCam.target = val.target.map(v => clamp(Number(v) || 0, -4096, 4096));
            if (Number.isFinite(val.yaw)) exportCam.yaw = val.yaw;
            if (Number.isFinite(val.pitch)) exportCam.pitch = clamp(val.pitch, -90, 90);
            if (Number.isFinite(val.distance)) exportCam.distance = clamp(val.distance, 1, 180);
            if (Number.isFinite(val.fov)) exportCam.fov = clamp(val.fov, 5, 150);
            return;
          }
          if (trackId.startsWith('char:')) {
            const [, idStr, partId] = trackId.split(':');
            const ch = characters.find(c => c.id === Number(idStr));
            if (!ch) return;
            const target = partId === 'whole' ? (ch.characterRoot ||= defaultCharacterRoot()) : ch.parts?.[partId];
            if (!target) return;
            if (Array.isArray(val.position)) target.position = val.position.map(v => clamp(Number(v) || 0, -2048, 2048));
            if (Array.isArray(val.rotation)) target.rotation = [...val.rotation];
            if (Array.isArray(val.scale)) target.scale = val.scale.map(v => Math.max(Number(v) || 1, vectorConfigs.scale.min));
            if (partId === 'whole' && Array.isArray(val.pivot)) target.pivot = val.pivot.map(v => clamp(Number(v) || 0, -256, 256));
            if (ch.id === activeCharId) syncActiveCharRefs();
            return;
          }
          if (trackId.startsWith('mob:')) {
            const [, idStr, ...rest] = trackId.split(':');
            const partId = rest.join(':');
            const m = mobs.find(item => item.id === Number(idStr));
            if (!m) return;
            const base = m.transforms[partId] || mobTools.defaultTransform;
            m.transforms[partId] = {
              position: Array.isArray(val.position) ? val.position.map(v => clamp(Number(v) || 0, -2048, 2048)) : [...base.position],
              rotation: Array.isArray(val.rotation) ? [...val.rotation] : [...base.rotation],
              scale: Array.isArray(val.scale) ? val.scale.map(v => Math.max(Number(v) || 1, vectorConfigs.scale.min)) : [...base.scale],
              ...(Array.isArray(val.pivot) ? { pivot: val.pivot.map(v => clamp(Number(v) || 0, -256, 256)) } : (base.pivot ? { pivot: [...base.pivot] } : {}))
            };
            return;
          }
          if (trackId.startsWith('block:')) {
            const key = trackId.slice(6);
            const b = blocks.find(item => blockCellKey(item.cell) === key);
            if (!b) return;
            b.transform = {
              position: Array.isArray(val.position) ? val.position.map(v => clamp(Number(v) || 0, -2048, 2048)) : [...blockTools.defaultTransform.position],
              rotation: Array.isArray(val.rotation) ? [...val.rotation] : [...blockTools.defaultTransform.rotation],
              scale: Array.isArray(val.scale) ? val.scale.map(v => Math.max(Number(v) || 1, vectorConfigs.scale.min)) : [...blockTools.defaultTransform.scale]
            };
            touchBlocks();
          }
        },
        getSelectedTrackIds() {
          if (!sceneSettingsPanel.hidden) return ['camera:export'];
          if (!characterPanel.hidden && selectedCharsList().length) {
            if (isWholeSelected()) return selectedCharsList().map(c => `char:${c.id}:whole`);
            if (activeChar()) return selection.map(pid => `char:${activeCharId}:${pid}`);
          }
          if (objectPanelOpen() && selectedMobsList().length) {
            return selectedMobsList().map(m => `mob:${m.id}:${selectedMobsList().length === 1 ? selectedMobPart : 'root'}`);
          }
          if (blockPanelOpen && blockTransformMode && selectedBlocksList().length) {
            return selectedBlocksList().map(b => `block:${blockCellKey(b.cell)}`);
          }
          if (viewMode === 'camera') return ['camera:export'];
          return activeChar() ? [`char:${activeCharId}:whole`] : [];
        },
        selectTrackId(trackId) {
          if (trackId === 'camera:export') {
            openInspector(sceneSettingsPanel.id, true);
            return;
          }
          if (trackId.startsWith('char:')) {
            const [, idStr, partId] = trackId.split(':');
            const id = Number(idStr);
            const ch = characters.find(c => c.id === id);
            if (!ch) return;
            selectedCharIds.clear();
            selectedCharIds.add(id);
            selectedMobIds.clear();
            selectedBlockCells.clear();
            activeCharId = id;
            syncActiveCharRefs();
            if (characterPanel.hidden) openInspector(characterPanel.id, true);
            updateAsset('skin');
            selectPart(partId || 'whole', false);
            return;
          }
          if (trackId.startsWith('mob:')) {
            const [, idStr, ...rest] = trackId.split(':');
            const id = Number(idStr);
            const partId = rest.join(':') || 'root';
            const mob = mobs.find(m => m.id === id);
            if (!mob) return;
            const panel = inspectorForMob(id);
            if (panel.hidden) openInspector(panel.id, true);
            selectMob(id, partId, false);
            return;
          }
          if (trackId.startsWith('block:')) {
            const key = trackId.slice(6);
            const blk = blocks.find(b => blockCellKey(b.cell) === key);
            if (!blk) return;
            if (!blockPanelOpen) openInspector(blockPanel.id, true);
            if (!blockTransformMode) setBlockTransformMode('select');
            selectPlacedBlock(blk, false);
          }
        },
        diffSnapshotTracks(before) {
          const after = { exportCam, characters, mobs, blocks };
          const candidates = new Set(['camera:export']);
          for (const c of [...before.characters, ...characters]) {
            candidates.add(`char:${c.id}:whole`);
            for (const pid of ids) candidates.add(`char:${c.id}:${pid}`);
          }
          for (const m of [...before.mobs, ...mobs]) {
            const def = mobTools.models.get(m.model);
            candidates.add(`mob:${m.id}:root`);
            for (const p of def?.parts || []) candidates.add(`mob:${m.id}:${p.id}`);
          }
          for (const b of [...before.blocks, ...blocks]) {
            candidates.add(`block:${blockCellKey(b.cell)}`);
          }
          const changed = [];
          for (const trackId of candidates) {
            const beforeVal = readTrackFromData(before, trackId);
            const afterVal = readTrackFromData(after, trackId);
            if (beforeVal && afterVal && JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
              changed.push({ trackId, beforeVal, afterVal });
            }
          }
          return changed;
        },
        takeRawSnapshot: () => snapshot(),
        pushRawSnapshot: before => record(before),
        recordSnapshot(fn) {
          const before = snapshot();
          animatorApplying = true;
          let ok = false;
          try { ok = Boolean(fn()); } finally { animatorApplying = false; }
          if (ok) {
            record(before);
            scheduleAutosave();
          }
          return ok;
        },
        onFrameApplied({ syncInspector, autosave, playingTick }) {
          if (syncInspector) updatePose();
          if (playingTick) {
            if (frame) {
              cancelAnimationFrame(frame);
              frame = null;
            }
            playingAnimTick = true;
            pipDirty = true;
            drawScene();
            playingAnimTick = false;
          } else {
            scheduleDraw(!autosave);
          }
        },
        onLayoutChanged: () => drawGuides(),
        scheduleAutosave,
        setStatus(key, arg) {
          if (typeof arg === 'number') setStatus(key, false, { frame: arg });
          else setStatus(key, Boolean(arg));
        }
      });
    }

    const planner = window.BurnStudioSceneAI;
    const poses = Object.fromEntries(builtinPoses.map(p => [p.key.slice(4).toLowerCase(), p.parts]));
    const sceneSelection = () => ({
      players: [...selectedCharIds].map(id=>'c'+id), playerParts:selection,
      mobs: [...selectedMobIds].map(id=>'m'+id), mobPart:selectedMobPart,
      blocks: [...selectedBlockCells].map(cell=>'b'+cell)
    });
    const ai = {
      prompt: planner.prompt, schema: planner.schema, starters: planner.starters,
      prepare() {
        commitNumber();
        if (animator.isPlaying()) animator.pause();
      },
      ready: () => !root.hidden && !root.inert && !failed && !!writeScene,
      revision: () => JSON.stringify([sceneRevision,activeCharId,sceneSelection(),animator.getCurrentFrame(),
        animator.getDuration(),animator.getFps(),animator.isAutoKeyEnabled()]),
      context() {
        return planner.context({characters,mobs,blocks,exportCam,activeCharId,animation:animator.exportState()},
          poses,sceneSelection(),ids);
      },
      view: sceneThumbnail,
      dimensions: getExportResolution,
      connectScope: sceneSelection,
      async applyConnected(project, check) {
        if (project.type !== 'burnstudio-scene-v1' || !Array.isArray(project.batches) ||
            project.batches.length > 512 || !Number.isInteger(project.fps) || project.fps < 10 || project.fps > 60)
          throw Error('Scene Creator');
        const embedded = new Map();
        const png = src => typeof src === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src);
        const loadItem = async id => {
          if (embedded.has(id)) return;
          const source = project.models?.[id], sprite = project.sprites?.[id];
          if (Object.hasOwn(project.models || {},id)) {
            const model = JSON.parse(source);
            if (!Array.isArray(model.elements) || model.textures?.some(texture => !png(texture.source))) throw Error('BBMODEL');
            const asset = await window.BurnStudioSceneImport.load([new File([source],id+'.bbmodel')],false);
            embedded.set(id,asset);
          } else if (Object.hasOwn(project.sprites || {},id)) {
            if (!png(sprite)) throw Error('PNG');
            const asset = await window.BurnStudioSceneImport.makeItem({entries:{[id]:{layers:[id]}}},id,{[id]:sprite},64);
            embedded.set(id,asset);
          } else {
            await loadItemCatalog();
            if (!itemCatalog.byVariant.has(id)) throw Error('Unknown item '+id);
            await trackImport(ensureItemModel(id));
          }
        };
        if (!/^(#[a-f0-9]{6}|transparent)$/i.test(project.background)) throw Error('RGB');
        let dataUrl = project.backdrop;
        if (dataUrl) {
          if (!png(dataUrl)) throw Error('PNG');
          const bg = await preferenceStore.decodeImage(dataUrl);
          bg.close();
        } else if (project.background !== 'transparent') {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 1;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = project.background;
          ctx.fillRect(0,0,1,1);
          dataUrl = canvas.toDataURL();
        }
        const validate = () => {
          check();
          if (drag || pendingNumber || exporting || animator.isPlaying() || packsBusy) throw Error('sceneChanged');
        };
        validate();
        if (project.blocks.length || project.batches.some(batch => batch.some(line => /^\s*(block|fill)\s/.test(line)))) {
          await loadBlocks();
          validate();
          if (!blockAtlas?.defs.size) throw Error('sceneBlocks');
        }
        const used = new Set();
        const placed = project.blocks.map(({id,cell,rot,half}) => {
          const block = {id,cell,rot,half};
          if (!blockAtlas.defs.has(id) || ![0,90,180,270].includes(rot) ||
              cell.length !== 3 || !cell.every(Number.isInteger)) throw Error('sceneBlocks');
          for (const p of blockTools.footprint(block,blockAtlas.defs)) {
            if (!blockTools.validCell(p) || used.has(p.join())) throw Error('sceneBlocks');
            used.add(p.join());
          }
          return block;
        });
        const draft = {characters:[],mobs:[],activeCharId:null,blocks:placed,
          exportCam:{...getDefaultExportCam(),target:[0,16,0],yaw:22,pitch:14,distance:85,fov:40,ortho:false},
          animation:{...animator.exportState(),tracks:{},fps:project.fps,currentFrame:0,duration:project.fps*3,autoKey:false}};
        draft.connectedBackground = {name:dataUrl ? 'MCP.png' : '',dataUrl};
        for (const batch of project.batches) {
          const plan = planner.compile(batch,draft,{
            parts:ids,poses,pose:setPose,read:readTrackFromData,
            makeCharacter(id,pos) {
              const c = makeCharacter(id,pos);
              c.model = 'classic'; c.skin = null; setPose(c.parts,{});
              return c;
            },
            nextCharId:draft.characters.length+1,nextMobId:draft.mobs.length+1,
            models:new Set(mobTools.catalog.map(m=>m.id)),defs:blockAtlas?.defs,
            occupied:blockTools.occupiedCells(draft.blocks,blockAtlas?.defs)
          });
          for (const track of plan.changed) {
            if (draft.animation.tracks[track] && !plan.explicitKeys.has(track+'@0'))
              window.BurnStudioSceneAnimator.upsertKey(draft.animation,track,0,readTrackFromData(draft,track));
          }
          for (const id of plan.items) {
            await loadItem(id);
            validate();
          }
        }
        for (const [key,dataUrl] of Object.entries(project.skins || {})) {
          const char = draft.characters.find(c => key === 'c'+c.id);
          if (!char || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) throw Error('PNG');
          const image = await preferenceStore.decodeImage(dataUrl);
          const valid = isValidSkinSize(image.width,image.height);
          image.close();
          if (!valid) throw Error('PNG');
          char.skin = {name:key+'.png',dataUrl};
        }
        validate();
        const before = snapshot(true);
        for (const [id,{images,...asset}] of embedded) {
          asset.id = 'import:' + crypto.randomUUID();
          registerImportedModel(asset,images);
          for (const m of draft.mobs) if (m.model === 'item:' + id) m.model = asset.id;
        }
        try {
          restore(draft);
          animatorApplying = true;
          record(before);
          nextCharId = Math.max(nextCharId, draft.characters.length+1);
          nextMobId = Math.max(nextMobId, draft.mobs.length+1);
        } catch (e) { restore(before); throw e; }
        finally { animatorApplying = false; }
        scheduleDraw();
      },
      async apply(reply, check) {
        if (reply.mode !== 'edit') throw Error('Use edit, never replace.');
        const validate = () => {
          check();
          if (drag || pendingNumber || exporting || animator.isPlaying() || packsBusy) throw Error('sceneChanged');
        };
        validate();
        if (reply.steps.some(line => /^\s*(block|fill)\s/.test(line))) {
          await loadBlocks();
          validate();
          if (!blockAtlas?.defs.size) throw Error('sceneBlocks');
        }
        const before = snapshot();
        const plan = planner.compile(reply.steps, structuredClone(before), {
          parts:ids, poses, pose:setPose, read:readTrackFromData, makeCharacter, nextCharId, nextMobId,
          models:new Set(mobTools.catalog.map(m=>m.id)), defs:blockAtlas?.defs, occupied:getOccupied()
        });
        if (plan.items.size) {
          await loadItemCatalog();
          validate();
          for (const id of plan.items) {
            if (!itemCatalog.byVariant.has(id)) throw Error('Unknown item '+id);
            await trackImport(ensureItemModel(id));
            validate();
          }
        }
        const {draft,firstFrame,counts} = plan;
        const anim = draft.animation;
        // Opening or resizing the timeline while waiting should not undo its layout.
        const {height,zoom,loop,open} = animator.exportState();
        Object.assign(anim,{height,zoom,loop,open});
        Object.assign(before.animation,{height,zoom,loop,open});
        const timeline = window.BurnStudioSceneAnimator;
        // Match manual auto-key edits without replacing explicit keys in this reply.
        for (const track of plan.changed) {
          const old = before.animation.tracks[track];
          if (!old && !anim.autoKey) continue;
          const frame = Math.round(anim.currentFrame);
          const original = readTrackFromData(before,track);
          if (!old && frame && original && !anim.tracks[track]?.some(k=>k.frame===0)) {
            timeline.upsertKey(anim,track,0,original);
          }
          if (!plan.explicitKeys.has(track+'@'+frame)) {
            timeline.upsertKey(anim,track,frame,readTrackFromData(draft,track));
          }
        }
        if (JSON.stringify(before) === JSON.stringify(draft)) throw Error('No changes. Check occupied cells and existing values.');
        try {
          restore(draft);
          if (firstFrame != null) {
            animator.setOpen(true);
            animator.evalFrameForExport(firstFrame);
            animator.refreshUI();
            updatePose();
          }
          animatorApplying = true;
          record(before);
          nextCharId = plan.nextCharId;
          nextMobId = plan.nextMobId;
        } catch (error) {
          restore(before);
          throw error;
        } finally {
          animatorApplying = false;
        }
        scheduleDraw();
        return planner.summary(counts);
      }
    };

    applyScenePrefs();
    window.addEventListener('burnstudio:scene-prefs', applyScenePrefs);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && autosaveTimer) saveScene();
    });
    window.addEventListener('pagehide', () => { if (autosaveTimer) saveScene(); });

    return {
      ai,
      localize() {
        for (const node of document.querySelectorAll('[data-scene-text]')) {
          node.textContent = t(node.dataset.sceneText);
        }
        for (const node of document.querySelectorAll('[data-scene-label]')) {
          node.setAttribute('aria-label', t(node.dataset.sceneLabel));
        }
        for (const node of document.querySelectorAll('[data-scene-title]')) {
          node.title = t(node.dataset.sceneTitle);
        }
        for (const node of document.querySelectorAll('[data-scene-placeholder]')) {
          node.setAttribute('placeholder', t(node.dataset.scenePlaceholder));
        }
        undo.title = t('undo');
        redo.title = t('redo');
        syncHotkeysUI();
        setStatus(statusKey, statusError, statusVars);
        updateAutosaveLabel();
        updateHint();
        updatePose();
        renderPoseCatalog();
        animator?.localize();
      },
      show(saved, save) {
        sceneRevision++;
        failed = false;
        cachedMatteColor = '';
        cachedGuidesStyle = null;
        pipDirty = true;
        renderError.hidden = true;
        resetScene();
        restoreScene(saved);
        if (activeCharId != null) selectedCharIds.add(activeCharId);
        writeScene = save;
        for (const node of document.querySelectorAll('[data-scene-text]')) {
          node.textContent = t(node.dataset.sceneText);
        }
        for (const node of document.querySelectorAll('[data-scene-label]')) {
          node.setAttribute('aria-label', t(node.dataset.sceneLabel));
        }
        for (const node of document.querySelectorAll('[data-scene-title]')) {
          node.title = t(node.dataset.sceneTitle);
        }
        for (const node of document.querySelectorAll('[data-scene-placeholder]')) {
          node.setAttribute('placeholder', t(node.dataset.scenePlaceholder));
        }
        charSubTab = 'transform';
        setInspectorOpen(true);
        openInspector(characterPanel.id);
        updateHistory();
        renderPoseCatalog();
        if (blocks.length) loadBlocks();
        else if (window.__TAURI__?.core && !blockAtlas) {
          // Let the first editor frame paint before warming the block catalog.
          requestAnimationFrame(() => setTimeout(() => {
            if (!root.hidden && !blockLoadFailed) loadBlocks();
          }, 0));
        }
        undo.title = t('undo');
        redo.title = t('redo');
        syncHotkeysUI();
        setStatus(statusKey, statusError);
        updateAutosaveLabel();
        setExportState();
        updateAsset('background');
        updateAsset('skin');
        loadResourcePacksState();
        updatePose();
        setViewMode(viewMode);
        setMode(mode);
        animatorApplying = true;
        animator?.refreshUI();
        animatorApplying = false;
        drawScene();
      },
      async hide() {
        sceneRevision++;
        animator?.pause();
        commitNumber();
        exitFlyLook(true);
        stopFlyMotion(true);
        if (drag) finishDrag(true);
        clearTimeout(wheelTimer);
        if (wheelBefore) record(wheelBefore);
        wheelBefore = null;
        setDrop();
        setPackDropOver(false);
        await Promise.allSettled([...pendingImports]);
        if (!await saveScene()) return false;
        writeScene = null;
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
        cachedOccupied = null;
        cachedGuidesStyle = null;
        cachedMatteColor = '';
        paint?.dispose?.();
        paint = null;
        geometry = undefined;
        return true;
      }
    };
  }

  window.BurnStudioScene = { create };
})();
