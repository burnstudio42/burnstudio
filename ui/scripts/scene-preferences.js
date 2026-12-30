(function () {
  'use strict';

  const key = 'burncraft_scene_prefs_v1';
  const bounds = { yaw: [-180, 180], pitch: [-90, 90], distance: [1, 180], fov: [5, 150] };
  const camera = { yaw: -8, pitch: 5, distance: 64, fov: 36, ortho: false };
  const viewportLens = { fov: 40, ortho: false };
  const defaultHotkeys = {
    rotateTool: 'KeyE',
    moveTool: 'KeyW',
    scaleTool: 'KeyR',
    frameTool: 'KeyQ',
    viewToggle: 'KeyV',
    focusSelected: 'KeyF',
    flyToggle: 'KeyC',
    flyForward: 'KeyW',
    flyBackward: 'KeyS',
    flyLeft: 'KeyA',
    flyRight: 'KeyD',
    flyUp: 'Space',
    flyDown: 'ShiftLeft'
  };
  const defaults = () => ({
    matchCamCopyLens: false, cam: { ...camera }, view: { ...viewportLens },
    hotkeys: { ...defaultHotkeys },
    defaultModel: 'classic', defaultSkin: null, allowHeavyModels: false
  });

  function number(value, field, fallback) {
    if (!Number.isFinite(value)) return fallback;
    const [min, max] = bounds[field];
    return Math.max(min, Math.min(max, Math.round(value)));
  }

  function load() {
    const prefs = defaults();
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (!saved) return prefs;
      prefs.matchCamCopyLens = saved.matchCamCopyLens === true;
      prefs.allowHeavyModels = saved.allowHeavyModels === true;
      for (const field of Object.keys(bounds)) prefs.cam[field] = number(saved.cam?.[field], field, prefs.cam[field]);
      prefs.cam.ortho = saved.cam?.ortho === true;
      prefs.view.fov = number(saved.view?.fov, 'fov', prefs.view.fov);
      prefs.view.ortho = saved.view?.ortho === true;
      for (const hk of Object.keys(defaultHotkeys)) {
        if (typeof saved.hotkeys?.[hk] === 'string') prefs.hotkeys[hk] = saved.hotkeys[hk];
      }
      if (saved.defaultModel === 'slim') prefs.defaultModel = 'slim';
      if (typeof saved.defaultSkin?.dataUrl === 'string') {
        prefs.defaultSkin = { name: String(saved.defaultSkin.name || 'skin.png'), dataUrl: saved.defaultSkin.dataUrl };
      }
    } catch {}
    return prefs;
  }

  function save(prefs) {
    localStorage.setItem(key, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent('burnstudio:scene-prefs'));
  }

  async function decodeImage(dataUrl) {
    const match = /^data:(image\/(?:png|webp|jpeg));base64,([\s\S]+)$/.exec(dataUrl);
    if (!match) throw new Error('Invalid image data');
    const bytes = Uint8Array.from(atob(match[2]), char => char.charCodeAt(0));
    return createImageBitmap(new Blob([bytes], { type: match[1] }));
  }

  function formatKey(code) {
    if (!code) return '—';
    const keyMatch = /^Key([A-Z])$/.exec(code);
    if (keyMatch) return keyMatch[1];
    const digitMatch = /^(?:Digit|Numpad)(\d)$/.exec(code);
    if (digitMatch) return digitMatch[1];
    if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
    if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
    if (code === 'AltLeft' || code === 'AltRight') return 'Alt';
    if (code === 'Space') return 'Space';
    return ({
      ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
      Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
      Semicolon: ';', Quote: '\'', Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
      Tab: 'Tab', Enter: 'Enter'
    })[code] || code;
  }

  function matchKey(eventCode, boundCode) {
    if (!boundCode || !eventCode) return false;
    if (eventCode === boundCode) return true;
    const modGroups = [
      ['ShiftLeft', 'ShiftRight'],
      ['ControlLeft', 'ControlRight'],
      ['AltLeft', 'AltRight']
    ];
    return modGroups.some(g => g.includes(boundCode) && g.includes(eventCode));
  }

  window.BurnStudioScenePrefs = { defaults, load, save, number, decodeImage, defaultHotkeys, formatKey, matchKey };
})();
