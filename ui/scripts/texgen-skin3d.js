/* Interactive 3D Skin viewer & lightweight Scene Creator inside TexGen. */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const partOrder = ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'];
  const creatures = window.BurnStudioTexGenRig;

  const strings = {
    en: {
      slimArms: 'Slim arms',
      clearSelection: 'Deselect (Esc)', freeCam: 'Free', viewMode: 'View mode', view2d: 'Show texture', view3d: 'Show 3D', toolsGroup: '3D tools', cameraGroup: 'Camera angles',
      toolOrbit: 'Orbit', toolMove: 'Move', toolRotate: 'Rotate',
      outerLayer: 'Outer layer', outerPart: 'Outer layer',
      camFront: 'Front', cam34: '3/4', camBack: 'Back', camReset: 'Reset camera',
      limbsTitle: 'Model parts', showAll: 'Show all', hidePanel: 'Hide model panel', showPanel: 'Show model panel',
      exportModel: 'Save model', exportFailed: 'Could not save the model.', exportDone: 'Model saved.',
      nearLegs: ['Front right leg', 'Front left leg', 'Hind right leg', 'Hind left leg'],
      transformTitle: 'Transform', resetPart: 'Reset limb', resetAll: 'Reset pose',
      rotationLabel: 'Rotation', positionLabel: 'Position',
      hideLimb: 'Hide limb', showLimb: 'Show limb', hiddenSuffix: '(hidden)',
      posesLabel: 'Poses', poseIdle: 'Idle', poseWalk: 'Walk', poseWave: 'Wave', poseSit: 'Sit',
      hintOrbit: 'Drag to orbit · Right-drag to pan · Wheel to zoom',
      hintMove: 'Drag a part to move it · Drag the background to orbit',
      hintRotate: 'Drag a part to turn it · Drag the background to orbit',
      noWebgl: 'WebGL is unavailable for interactive 3D preview.', back2d: 'Show texture',
      parts: {
        head: 'Head', body: 'Body', rightArm: 'Right Arm', leftArm: 'Left Arm', rightLeg: 'Right Leg', leftLeg: 'Left Leg'
      }
    },
    ru: {
      slimArms: 'Тонкие руки',
      clearSelection: 'Снять выделение (Esc)', freeCam: 'Свободно', viewMode: 'Режим просмотра', view2d: 'Показать развёртку', view3d: 'Показать 3D', toolsGroup: 'Инструменты 3D', cameraGroup: 'Ракурс камеры',
      toolOrbit: 'Орбита', toolMove: 'Двигать', toolRotate: 'Вращать',
      outerLayer: '2-й слой', outerPart: '2-й слой части',
      camFront: 'Спереди', cam34: '3/4', camBack: 'Сзади', camReset: 'Сброс камеры',
      limbsTitle: 'Части модели', showAll: 'Показать все', hidePanel: 'Скрыть панель модели', showPanel: 'Показать панель модели',
      exportModel: 'Сохранить модель', exportFailed: 'Не удалось сохранить модель.', exportDone: 'Модель сохранена.',
      nearLegs: ['Передняя правая', 'Передняя левая', 'Задняя правая', 'Задняя левая'],
      transformTitle: 'Трансформация', resetPart: 'Сброс части', resetAll: 'Сбросить позу',
      rotationLabel: 'Поворот', positionLabel: 'Смещение',
      hideLimb: 'Скрыть часть', showLimb: 'Показать часть', hiddenSuffix: '(скрыто)',
      posesLabel: 'Позы', poseIdle: 'Стойка', poseWalk: 'Шаг', poseWave: 'Привет', poseSit: 'Сидя',
      hintOrbit: 'Тяните для вращения · ПКМ для сдвига · Колесо для масштаба',
      hintMove: 'Перетащите часть для сдвига или фон для поворота камеры',
      hintRotate: 'Перетащите часть для её поворота или фон для поворота камеры',
      noWebgl: 'WebGL недоступен для 3D-просмотра.', back2d: 'Показать развёртку',
      parts: {
        head: 'Голова', body: 'Туловище', rightArm: 'Правая рука', leftArm: 'Левая рука', rightLeg: 'Правая нога', leftLeg: 'Левая нога'
      }
    }
  };

  const presets = {
    idle: () => ({}),
    walk: () => ({
      head: { rotation: [3, -8, 0] },
      rightArm: { rotation: [26, 0, -4] },
      leftArm: { rotation: [-28, 0, 4] },
      rightLeg: { rotation: [-28, 0, 0] },
      leftLeg: { rotation: [26, 0, 0] }
    }),
    wave: () => ({
      head: { rotation: [-6, 12, -5] },
      rightArm: { rotation: [-145, -10, 16] },
      leftArm: { rotation: [8, 0, -6] },
      rightLeg: { rotation: [4, 4, 0] },
      leftLeg: { rotation: [-4, -4, 0] }
    }),
    sit: () => ({
      head: { position: [0, -6, 0], rotation: [4, -6, 0] },
      body: { position: [0, -6, 0] },
      rightArm: { position: [0, -6, 0], rotation: [-28, 0, -5] },
      leftArm: { position: [0, -6, 0], rotation: [-28, 0, 5] },
      rightLeg: { position: [0, -6, 0], rotation: [-78, 8, 0] },
      leftLeg: { position: [0, -6, 0], rotation: [-78, -8, 0] }
    })
  };

  let rigId = null;
  const defaultCam = () => ({
    target: rigId ? [0, 10, 4] : [0, 17, 0], distance: 64, fov: 36,
    yaw: rigId ? 48 : 24, pitch: rigId ? 13 : 10, roll: 0, ortho: false
  });
  const freshPart = () => ({ visible: true, outer: true, position: [0, 0, 0], rotation: [0, 0, 0] });

  const lang = () => (document.documentElement.lang === 'ru' ? 'ru' : 'en');
  const t = (key, vars) => {
    let text = strings[lang()][key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, String(v));
    }
    return text;
  };
  const partLabel = id => {
    const leg = partOrder.indexOf(id) - 2;
    return rigId && leg >= 0 ? strings[lang()].nearLegs[leg] : strings[lang()].parts[id] || id;
  };
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const roundHalf = v => Math.round(v * 2) / 2;
  const roundDeg = v => {
    const wrapped = ((Math.round(v) + 180) % 360 + 360) % 360 - 180;
    return wrapped === -180 && v > 0 ? 180 : wrapped;
  };

  let initialized = false;
  let viewMode = '2d';
  let dragTool = 'orbit';
  let slim = false;
  let globalOuter = true;
  let selectedPart = null;
  let axisMode = 'rotate';
  let panelCollapsed = false;
  let cam = defaultCam();
  let partStates = Object.fromEntries(partOrder.map(id => [id, freshPart()]));

  let glCanvas, overlayCanvas, overlayCtx, viewport, panel, stage, skinStage, emptyCard;
  let draw3D = null;
  let webglFailed = false;
  let textureDirty = true;
  let rafId = 0;
  let lastDrawResult = null;
  let drag = null;
  let resizeObserver = null;

  function currentSkinSize() {
    const canvas = $('texgenCanvas');
    return { w: canvas?.width || 0, h: canvas?.height || 0 };
  }

  function isSkinDimensionsValid() {
    const { w, h } = currentSkinSize();
    return w === 64 && (h === 64 || h === 32);
  }

  function initRenderer() {
    if (draw3D || webglFailed || !glCanvas) return !!draw3D;
    if (!window.BurnStudioSceneRenderer?.create) { webglFailed = true; return false; }
    try {
      draw3D = window.BurnStudioSceneRenderer.create(glCanvas, 'transparent');
      return true;
    } catch {
      webglFailed = true;
      return false;
    }
  }

  function buildSceneParts() {
    const out = {};
    for (const id of partOrder) {
      const p = partStates[id];
      out[id] = {
        position: p.position.slice(),
        rotation: p.rotation.slice(),
        scale: [1, 1, 1],
        base: Boolean(p.visible),
        outer: Boolean(p.visible && globalOuter && p.outer)
      };
    }
    return out;
  }

  function drawOverlay() {
    if (!overlayCtx || !overlayCanvas) return;
    overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    const views = lastDrawResult?.charViews?.get(1);
    if (!views || !isSkinDimensionsValid()) return;
    const dpr = glCanvas.width / Math.max(1, glCanvas.clientWidth || 1);

    const drawPartBox = (partId, color, alpha, dashed) => {
      const st = partStates[partId];
      const view = views[partId];
      if (!st?.visible || !view?.boxEdges?.length) return;
      overlayCtx.save();
      overlayCtx.strokeStyle = color;
      overlayCtx.globalAlpha = alpha;
      overlayCtx.lineWidth = Math.max(1, 1.35 * dpr);
      overlayCtx.setLineDash(dashed ? [4 * dpr, 3 * dpr] : []);
      overlayCtx.beginPath();
      for (const [a, b] of view.boxEdges) {
        overlayCtx.moveTo(a[0], a[1]);
        overlayCtx.lineTo(b[0], b[1]);
      }
      overlayCtx.stroke();
      overlayCtx.restore();
    };

    if (selectedPart && partStates[selectedPart]?.visible) {
      drawPartBox(selectedPart, '#fdaf4b', 0.92, false);
      const pv = views[selectedPart]?.pivot;
      if (pv) {
        overlayCtx.save();
        overlayCtx.fillStyle = '#fdaf4b';
        overlayCtx.strokeStyle = '#050505';
        overlayCtx.lineWidth = 1.5 * dpr;
        overlayCtx.beginPath();
        overlayCtx.arc(pv[0], pv[1], 3.5 * dpr, 0, Math.PI * 2);
        overlayCtx.fill();
        overlayCtx.stroke();
        overlayCtx.restore();
      }
    }
  }

  function resizeCanvases() {
    if (!viewport || !glCanvas || !overlayCanvas) return false;
    const rect = viewport.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (glCanvas.width !== w || glCanvas.height !== h) {
      glCanvas.width = w;
      glCanvas.height = h;
      overlayCanvas.width = w;
      overlayCanvas.height = h;
      return true;
    }
    return false;
  }

  function renderNow() {
    rafId = 0;
    if (!initialized || viewMode === '2d' || $('texgenEditor')?.hidden) return;
    resizeCanvases();
    if (!initRenderer()) {
      syncEmptyState();
      if (overlayCtx) overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
      lastDrawResult = null;
      return;
    }
    if (!isSkinDimensionsValid()) return;
    const skin = $('texgenCanvas');
    if (textureDirty) {
      draw3D.invalidateSkin(skin);
      textureDirty = false;
    }
    lastDrawResult = draw3D({
      cam: { ...cam, target: cam.target.slice() },
      showBackground: false,
      transparent: true,
      ssaa: 1,
      characters: [{
        id: 1,
        skin,
        slim,
        parts: buildSceneParts(),
        model: creatures.get(rigId)?.parts
      }]
    });
    drawOverlay();
  }

  function scheduleRender() {
    if (!initialized || viewMode === '2d' || rafId) return;
    rafId = requestAnimationFrame(renderNow);
  }

  function syncEmptyState() {
    if (!emptyCard) return;
    emptyCard.hidden = !webglFailed;
    if (webglFailed) $('texgenSkin3dEmptyText').textContent = t('noWebgl');
  }

  function renderLimbList() {
    const list = $('texgenSkin3dLimbList');
    if (!list) return;
    list.replaceChildren(...partOrder.map(id => {
      const st = partStates[id];
      const row = document.createElement('div');
      row.className = 'texgen-skin3d__limb-row';
      row.dataset.part = id;
      row.classList.toggle('is-selected', selectedPart === id);
      row.classList.toggle('is-hidden', !st.visible);

      const sel = document.createElement('button');
      sel.type = 'button';
      sel.className = 'texgen-skin3d__limb-select ui-press ui-press--on-dark ui-focus';
      sel.setAttribute('aria-pressed', String(selectedPart === id));
      const labelSpan = document.createElement('span');
      labelSpan.className = 'texgen-skin3d__limb-name';
      labelSpan.textContent = partLabel(id);
      sel.append(labelSpan);
      sel.addEventListener('click', () => {
        selectPart(selectedPart === id ? null : id);
        list.querySelector(`[data-part="${id}"] .texgen-skin3d__limb-select`)?.focus({ preventScroll: true });
      });

      const layerBtn = document.createElement('button');
      layerBtn.type = 'button';
      layerBtn.className = 'texgen-skin3d__limb-mini ui-press ui-press--on-dark ui-focus';
      layerBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 9 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5"/></svg>';
      layerBtn.title = t('outerPart');
      layerBtn.setAttribute('aria-label', `${t('outerPart')}: ${partLabel(id)}`);
      layerBtn.setAttribute('aria-pressed', String(st.outer));
      layerBtn.disabled = !st.visible || !globalOuter;
      layerBtn.addEventListener('click', e => {
        e.stopPropagation();
        st.outer = !st.outer;
        syncInspector();
        list.querySelector(`[data-part="${id}"] .texgen-skin3d__limb-mini`)?.focus({ preventScroll: true });
        scheduleRender();
      });

      const eyeBtn = document.createElement('button');
      eyeBtn.type = 'button';
      eyeBtn.className = 'texgen-skin3d__limb-eye ui-press ui-press--on-dark ui-focus';
      eyeBtn.title = t(st.visible ? 'hideLimb' : 'showLimb');
      eyeBtn.setAttribute('aria-label', `${t(st.visible ? 'hideLimb' : 'showLimb')}: ${partLabel(id)}`);
      eyeBtn.setAttribute('aria-pressed', String(st.visible));
      eyeBtn.innerHTML = st.visible
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.2A10.4 10.4 0 0 1 22 12s-1.5 2.6-4.2 4.4M6.6 6.6C4 8.3 2 12 2 12s3.5 6 10 6c1.6 0 3-.3 4.3-.9"/></svg>';
      eyeBtn.addEventListener('click', e => {
        e.stopPropagation();
        st.visible = !st.visible;
        syncInspector();
        list.querySelector(`[data-part="${id}"] .texgen-skin3d__limb-eye`)?.focus({ preventScroll: true });
        scheduleRender();
      });

      row.append(sel);
      if (!rigId) row.append(layerBtn);
      row.append(eyeBtn);
      return row;
    }));
    const anyHidden = partOrder.some(id => !partStates[id].visible);
    if ($('texgenSkin3dShowAll')) $('texgenSkin3dShowAll').hidden = !anyHidden;
  }

  function selectPart(id) {
    selectedPart = id;
    syncInspector();
    if (id && !panelCollapsed) {
      panel.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
    }
    drawOverlay();
  }

  function syncAxes() {
    $('texgenSkin3dRotation').hidden = axisMode !== 'rotate';
    $('texgenSkin3dPosition').hidden = axisMode !== 'move';
    for (const button of $('texgenSkin3dAxes').children) {
      button.setAttribute('aria-pressed', String(button.dataset.axisMode === axisMode));
    }
  }

  function syncSliders() {
    const st = partStates[selectedPart];
    $('texgenSkin3dTransform').hidden = !st;
    if (!st) return;
    syncAxes();
    if ($('texgenSkin3dActiveName')) {
      $('texgenSkin3dActiveName').textContent = st.visible
        ? partLabel(selectedPart)
        : `${partLabel(selectedPart)} ${t('hiddenSuffix')}`;
    }
    const axes = ['x', 'y', 'z'];
    axes.forEach((ax, i) => {
      const rotEl = $(`texgenSkin3dRot${ax.toUpperCase()}`);
      const rotVal = $(`texgenSkin3dRot${ax.toUpperCase()}Val`);
      if (rotEl) { rotEl.value = String(st.rotation[i]); rotEl.disabled = !st.visible; }
      if (rotVal) rotVal.textContent = `${st.rotation[i]}°`;

      const posEl = $(`texgenSkin3dPos${ax.toUpperCase()}`);
      const posVal = $(`texgenSkin3dPos${ax.toUpperCase()}Val`);
      if (posEl) { posEl.value = String(st.position[i]); posEl.disabled = !st.visible; }
      if (posVal) posVal.textContent = Number.isInteger(st.position[i]) ? String(st.position[i]) : st.position[i].toFixed(1);
    });
  }

  function syncToolbar() {
    const toggle = $('texgenSkinViewToggle');
    const btn2d = $('texgenSkinView2d');
    const btn3d = $('texgenSkinView3d');
    const isValid = isSkinDimensionsValid();
    if (toggle) toggle.hidden = !isValid;
    if (btn2d) {
      btn2d.setAttribute('aria-pressed', String(viewMode === '2d'));
      btn2d.title = t('view2d');
    }
    if (btn3d) {
      btn3d.setAttribute('aria-pressed', String(viewMode === '3d'));
      btn3d.title = t('view3d');
    }
    for (const btn of document.querySelectorAll('#texgenSkin3dTools [data-skin3d-tool]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.skin3dTool === dragTool));
    }
    const outerBtn = $('texgenSkin3dOuter');
    if (outerBtn) {
      outerBtn.hidden = Boolean(rigId);
      outerBtn.setAttribute('aria-pressed', String(globalOuter));
    }
    $('texgenSkin3dExport').hidden = !rigId;
    $('texgenSkin3dSlim').hidden = Boolean(rigId) || currentSkinSize().h !== 64;
    $('texgenSkin3dSlim').setAttribute('aria-pressed', String(slim));
    for (const btn of $('texgenSkin3dPoses').querySelectorAll('[data-skin3d-pose]')) {
      btn.hidden = Boolean(rigId && ['wave', 'sit'].includes(btn.dataset.skin3dPose));
    }
    if (panel) panel.hidden = panelCollapsed;
    const panelToggle = $('texgenPanelToggle');
    if (panelToggle && viewMode === '3d') {
      const label = t(panelCollapsed ? 'showPanel' : 'hidePanel');
      panelToggle.title = label;
      panelToggle.setAttribute('aria-label', label);
      panelToggle.setAttribute('aria-expanded', String(!panelCollapsed));
      panelToggle.setAttribute('aria-controls', 'texgenSkin3dPanel');
    }
    window.BurnStudioTexGen?.syncActionState?.(viewMode === '3d');
    if (glCanvas) glCanvas.dataset.tool = dragTool;
    const hintKey = dragTool === 'move' ? 'hintMove' : dragTool === 'rotate' ? 'hintRotate' : 'hintOrbit';
    if ($('texgenSkin3dHint')) $('texgenSkin3dHint').textContent = t(hintKey);
  }

  function togglePanel() {
    panelCollapsed = !panelCollapsed;
    if (panelCollapsed) {
      dragTool = 'orbit';
      selectPart(null);
    } else syncToolbar();
    requestAnimationFrame(() => { resizeCanvases(); scheduleRender(); });
  }

  function syncInspector() {
    renderLimbList();
    syncSliders();
    syncToolbar();
  }

  function setViewMode(nextMode) {
    if (viewMode !== nextMode) {
      selectedPart = null;
      dragTool = 'orbit';
      axisMode = 'rotate';
    }
    viewMode = nextMode === '3d' && isSkinDimensionsValid() ? '3d' : '2d';
    if (!stage || !skinStage) return;
    const canvasPane = $('texgenCanvasPane');
    const workspace = stage.closest('.texgen-workspace');
    stage.dataset.skinView = viewMode;
    if (workspace) workspace.dataset.skinView = viewMode;
    if ($('texgenEditor')) $('texgenEditor').dataset.skinView = viewMode;
    if (canvasPane) canvasPane.hidden = viewMode === '3d';
    skinStage.hidden = viewMode === '2d';
    syncToolbar();
    if (viewMode !== '2d') {
      textureDirty = true;
      syncInspector();
      scheduleRender();
    } else {
      window.BurnStudioTexGen?.syncPanelToggle?.();
      window.BurnStudioTexGen?.syncActionState?.(false);
    }
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  function applyPosePreset(key) {
    const preset = rigId && key === 'walk'
      ? Object.fromEntries(partOrder.slice(2).map((id, i) => [id, { rotation: [[18, -18, -18, 18][i], 0, 0] }]))
      : presets[key]?.();
    if (!preset) return;
    selectedPart = null;
    for (const id of partOrder) {
      const spec = preset[id] || {};
      partStates[id].position = spec.position ? spec.position.slice() : [0, 0, 0];
      partStates[id].rotation = spec.rotation ? spec.rotation.slice() : [0, 0, 0];
      partStates[id].visible = true;
    }
    syncInspector();
    scheduleRender();
  }

  function cameraBasis(cameraState) {
    const rad = Math.PI / 180;
    const pitchRad = cameraState.pitch * rad;
    const yawRad = cameraState.yaw * rad;
    const cp = Math.cos(pitchRad), sp = Math.sin(pitchRad);
    const cy = Math.cos(yawRad), sy = Math.sin(yawRad);
    const eye = [
      cameraState.target[0] + cameraState.distance * cp * sy,
      cameraState.target[1] + cameraState.distance * sp,
      cameraState.target[2] + cameraState.distance * cp * cy
    ];
    const forward = [
      cameraState.target[0] - eye[0],
      cameraState.target[1] - eye[1],
      cameraState.target[2] - eye[2]
    ];
    const fl = Math.hypot(...forward) || 1;
    forward[0] /= fl; forward[1] /= fl; forward[2] /= fl;
    const rx = -forward[2], rz = forward[0];
    const rl = Math.hypot(rx, rz) || 1;
    const right = [rx / rl, 0, rz / rl];
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0]
    ];
    return { right, up };
  }

  function canvasCoordsFromEvent(e) {
    const rect = glCanvas.getBoundingClientRect();
    return {
      px: (e.clientX - rect.left) * (glCanvas.width / Math.max(1, rect.width)),
      py: (e.clientY - rect.top) * (glCanvas.height / Math.max(1, rect.height))
    };
  }

  function bindViewportEvents() {
    glCanvas.addEventListener('contextmenu', e => e.preventDefault());

    glCanvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
      e.preventDefault();
      const { px, py } = canvasCoordsFromEvent(e);
      const hit = lastDrawResult?.pick(px, py);
      const hitPart = hit?.part && partStates[hit.part] ? hit.part : null;
      const isPan = e.button === 1 || e.button === 2 || e.altKey || e.shiftKey && dragTool === 'orbit';
      const activeMode = isPan ? 'pan' : (dragTool !== 'orbit' && hitPart ? dragTool : 'orbit');

      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      drag = {
        id: e.pointerId,
        mode: activeMode,
        part: hitPart,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
        rawPos: hitPart ? partStates[hitPart].position.slice() : [0, 0, 0],
        rawRot: hitPart ? partStates[hitPart].rotation.slice() : [0, 0, 0]
      };
      glCanvas.setPointerCapture(e.pointerId);
    });

    glCanvas.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) <= 3) return;
        drag.moved = true;
        if (drag.mode === 'rotate' || drag.mode === 'move') {
          axisMode = drag.mode;
          selectPart(drag.part);
        }
      }
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      if (!dx && !dy) return;

      if (drag.mode === 'orbit') {
        $('texgenSkin3dCamera').value = 'free';
        cam.yaw -= dx * 0.55;
        cam.pitch = clamp(cam.pitch + dy * 0.45, -80, 80);
        scheduleRender();
      } else if (drag.mode === 'pan') {
        const { right, up } = cameraBasis(cam);
        const cssH = Math.max(120, glCanvas.clientHeight || 360);
        const worldPerPx = (2 * cam.distance * Math.tan(cam.fov * 0.5 * Math.PI / 180)) / cssH;
        for (let i = 0; i < 3; i++) {
          cam.target[i] = clamp(cam.target[i] - right[i] * dx * worldPerPx + up[i] * dy * worldPerPx, i === 1 ? -16 : -28, i === 1 ? 48 : 28);
        }
        scheduleRender();
      } else if (drag.mode === 'move') {
        const st = partStates[drag.part];
        if (!st) return;
        const { right, up } = cameraBasis(cam);
        const cssH = Math.max(120, glCanvas.clientHeight || 360);
        const worldPerPx = (2 * cam.distance * Math.tan(cam.fov * 0.5 * Math.PI / 180)) / cssH;
        for (let i = 0; i < 3; i++) {
          drag.rawPos[i] = clamp(drag.rawPos[i] + right[i] * dx * worldPerPx - up[i] * dy * worldPerPx, -16, 16);
          st.position[i] = roundHalf(drag.rawPos[i]);
        }
        syncSliders();
        scheduleRender();
      } else if (drag.mode === 'rotate') {
        const st = partStates[drag.part];
        if (!st) return;
        const yawRad = cam.yaw * Math.PI / 180;
        drag.rawRot[1] += dx * 0.7;
        drag.rawRot[0] += dy * 0.7 * Math.cos(yawRad);
        drag.rawRot[2] -= dy * 0.7 * Math.sin(yawRad);
        st.rotation[0] = roundDeg(drag.rawRot[0]);
        st.rotation[1] = roundDeg(drag.rawRot[1]);
        st.rotation[2] = roundDeg(drag.rawRot[2]);
        syncSliders();
        scheduleRender();
      }
    });

    const endDrag = e => {
      if (!drag || drag.id !== e.pointerId) return;
      if (e.type === 'pointerup' && drag.mode !== 'pan' && !drag.moved) {
        selectPart(drag.part === selectedPart ? null : drag.part);
      }
      if (glCanvas.hasPointerCapture(e.pointerId)) glCanvas.releasePointerCapture(e.pointerId);
      drag = null;
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      glCanvas.addEventListener(type, endDrag);
    }
    glCanvas.addEventListener('wheel', e => {
      if (!e.deltaY) return;
      e.preventDefault();
      e.stopPropagation();
      cam.distance = clamp(cam.distance * Math.pow(1.0014, e.deltaY), 18, 110);
      scheduleRender();
    }, { passive: false });

    glCanvas.addEventListener('dblclick', e => {
      const { px, py } = canvasCoordsFromEvent(e);
      if (!lastDrawResult?.pick(px, py)) {
        setCamera('angled');
      }
    });
  }

  function setCamera(angle) {
    cam = defaultCam();
    if (angle === 'front' || angle === 'back') {
      cam.yaw = angle === 'front' ? 0 : 180;
      cam.pitch = 8;
    }
    $('texgenSkin3dCamera').value = angle;
    scheduleRender();
  }

  function bindInspectorEvents() {
    $('texgenSkin3dSlim').addEventListener('click', () => {
      window.BurnStudioTexGen.setSkinModel(slim ? 'classic' : 'slim');
    });
    $('texgenSkin3dClear').addEventListener('click', () => selectPart(null));
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || viewMode !== '3d' || !selectedPart || $('texgenEditor').hidden ||
          document.querySelector('dialog[open]') || event.target.closest('.texgen-ai, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      event.stopPropagation();
      selectPart(null);
    }, true);
    for (const button of $('texgenSkin3dAxes').children) {
      button.addEventListener('click', () => {
        axisMode = button.dataset.axisMode;
        syncAxes();
      });
    }
    $('texgenSkinView2d')?.addEventListener('click', () => setViewMode('2d'));
    $('texgenSkinView3d')?.addEventListener('click', () => setViewMode('3d'));
    for (const btn of document.querySelectorAll('#texgenSkin3dTools [data-skin3d-tool]')) {
      btn.addEventListener('click', () => {
        dragTool = btn.dataset.skin3dTool;
        if (dragTool !== 'orbit') axisMode = dragTool;
        syncAxes();
        syncToolbar();
      });
    }
    $('texgenSkin3dOuter')?.addEventListener('click', () => {
      globalOuter = !globalOuter;
      syncInspector();
      scheduleRender();
    });
    $('texgenSkin3dCamera').addEventListener('change', event => setCamera(event.target.value));
    $('texgenSkin3dCamReset').addEventListener('click', () => setCamera('angled'));
    $('texgenSkin3dShowAll')?.addEventListener('click', () => {
      for (const id of partOrder) partStates[id].visible = true;
      syncInspector();
      scheduleRender();
    });
    $('texgenSkin3dResetPart')?.addEventListener('click', () => {
      const st = partStates[selectedPart];
      if (!st) return;
      st.position = [0, 0, 0];
      st.rotation = [0, 0, 0];
      st.visible = true;
      st.outer = true;
      syncInspector();
      scheduleRender();
    });
    $('texgenSkin3dResetAll')?.addEventListener('click', () => {
      globalOuter = true;
      selectedPart = null;
      for (const id of partOrder) partStates[id] = freshPart();
      syncInspector();
      scheduleRender();
    });
    for (const btn of document.querySelectorAll('#texgenSkin3dPoses [data-skin3d-pose]')) {
      btn.addEventListener('click', () => applyPosePreset(btn.dataset.skin3dPose));
    }

    ['X', 'Y', 'Z'].forEach((ax, idx) => {
      $(`texgenSkin3dRot${ax}`)?.addEventListener('input', e => {
        const st = partStates[selectedPart];
        if (!st) return;
        st.rotation[idx] = Number(e.target.value) || 0;
        syncSliders();
        scheduleRender();
      });
      $(`texgenSkin3dPos${ax}`)?.addEventListener('input', e => {
        const st = partStates[selectedPart];
        if (!st) return;
        st.position[idx] = Number(e.target.value) || 0;
        syncSliders();
        scheduleRender();
      });
      $(`texgenSkin3dRot${ax}Zero`)?.addEventListener('click', () => {
        const st = partStates[selectedPart];
        if (!st) return;
        st.rotation[idx] = 0;
        syncSliders();
        scheduleRender();
      });
      $(`texgenSkin3dPos${ax}Zero`)?.addEventListener('click', () => {
        const st = partStates[selectedPart];
        if (!st) return;
        st.position[idx] = 0;
        syncSliders();
        scheduleRender();
      });
    });

    $('texgenSkin3dBack2d')?.addEventListener('click', () => setViewMode('2d'));
    $('texgenSkin3dExport').addEventListener('click', async event => {
      if (!rigId) return;
      const button = event.currentTarget;
      const status = $('texgenSkin3dExportStatus');
      button.disabled = true;
      status.textContent = '';
      try {
        const editor = window.BurnStudioTexGen;
        const source = window.BurnStudioTexGenAiInputs.png(editor.aiCanvas());
        if (await creatures.save(rigId, editor.getCanvasName(), source)) status.textContent = t('exportDone');
      } catch {
        status.textContent = t('exportFailed');
      } finally {
        button.disabled = false;
      }
    });
  }

  function localize() {
    if (!initialized) return;
    for (const node of document.querySelectorAll('[data-skin3d-text]')) {
      node.textContent = t(node.dataset.skin3dText);
    }
    for (const node of document.querySelectorAll('[data-skin3d-label]')) {
      const label = t(node.dataset.skin3dLabel);
      node.setAttribute('aria-label', label);
      if (node.tagName === 'BUTTON' || node.getAttribute('role') === 'group') {
        if (node.tagName === 'BUTTON') node.title = label;
      }
    }
    for (const [prefix, key] of [['Rot', 'rotationLabel'], ['Pos', 'positionLabel']]) {
      for (const axis of ['X', 'Y', 'Z']) {
        const label = `${t(key)} ${axis}`;
        $(`texgenSkin3d${prefix}${axis}`).setAttribute('aria-label', label);
        $(`texgenSkin3d${prefix}${axis}Zero`).setAttribute('aria-label', `${label} → 0`);
      }
    }
    syncInspector();
    syncEmptyState();
  }

  function init() {
    if (initialized) return;
    stage = $('texgenStage');
    skinStage = $('texgenSkin3dStage');
    viewport = $('texgenSkin3dViewport');
    glCanvas = $('texgenSkin3dCanvas');
    overlayCanvas = $('texgenSkin3dOverlay');
    panel = $('texgenSkin3dPanel');
    emptyCard = $('texgenSkin3dEmpty');
    if (!stage || !skinStage || !glCanvas || !overlayCanvas) return;

    overlayCtx = overlayCanvas.getContext('2d');
    initialized = true;
    bindViewportEvents();
    bindInspectorEvents();

    resizeObserver = new ResizeObserver(() => {
      if (viewMode !== '2d') {
        resizeCanvases();
        scheduleRender();
      }
    });
    resizeObserver.observe(viewport);

    window.addEventListener('texgen:imagechange', event => {
      textureDirty = true;
      const model = event.detail.skinModel;
      const nextRig = creatures.get(model) ? model : null;
      if (nextRig !== rigId) {
        rigId = nextRig;
        setCamera('angled');
        applyPosePreset('idle');
        $('texgenSkin3dExportStatus').textContent = '';
      }
      slim = model === 'slim';
      if (viewMode === '3d') syncToolbar();
      if (viewMode === '3d' && !isSkinDimensionsValid()) setViewMode('2d');
      else {
        $('texgenSkinViewToggle').hidden = !isSkinDimensionsValid();
        scheduleRender();
      }
    });
    window.addEventListener('texgen:open', () => {
      textureDirty = true;
      setCamera('angled');
      setViewMode('2d');
    });
    window.addEventListener('texgen:unload', () => {
      setViewMode('2d');
    });

    localize();
    setViewMode('2d');
  }

  window.BurnStudioTexGenSkin3D = {
    init,
    localize,
    setViewMode,
    syncToolbar,
    togglePanel,
    getViewMode: () => viewMode,
    setOuterLayer: enabled => { globalOuter = Boolean(enabled); syncInspector(); scheduleRender(); },
    setPartVisible: (id, visible) => { if (partStates[id]) { partStates[id].visible = Boolean(visible); syncInspector(); scheduleRender(); } },
    setPartOuter: (id, outer) => { if (partStates[id]) { partStates[id].outer = Boolean(outer); syncInspector(); scheduleRender(); } },
    setPartTransform: (id, next) => {
      const st = partStates[id];
      if (!st || !next) return;
      if (Array.isArray(next.position)) st.position = next.position.slice(0, 3).map(v => clamp(Number(v) || 0, -16, 16));
      if (Array.isArray(next.rotation)) st.rotation = next.rotation.slice(0, 3).map(v => roundDeg(Number(v) || 0));
      selectedPart = id;
      syncInspector();
      scheduleRender();
    },
    selectPart: id => { if (id === null || partStates[id]) selectPart(id); },
    applyPosePreset,
    getState: () => ({
      viewMode,
      dragTool,
      slim,
      globalOuter,
      selectedPart,
      cam: { ...cam, target: cam.target.slice() },
      parts: Object.fromEntries(partOrder.map(id => [id, {
        ...partStates[id],
        position: partStates[id].position.slice(),
        rotation: partStates[id].rotation.slice()
      }]))
    }),
    syncView: () => {
      textureDirty = true;
      if (viewMode !== '2d') {
        syncInspector();
        scheduleRender();
      }
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
