/* TexGen's editable RGBA texture. */
(function () {
  'use strict';

  const minSize = 16;
  const maxSize = 512;
  const draftKey = 'burncraft_texgen_draft_v1';
  const preferencesKey = 'burncraft_texgen_preferences_v1';
  const palette = [
    '#101014', '#292A31', '#50525D', '#888B95', '#BBC0CB', '#F6F4EA',
    '#32190F', '#63351E', '#925433', '#C27D4E', '#FDAF4B', '#FFE1A8',
    '#203323', '#38543A', '#5C7C49', '#88AB58', '#ACC56D', '#D7E19B',
    '#352B58', '#444982', '#4E74A1', '#72ACBD', '#BD4C4D', '#EF8D7D'
  ];
  const strings = {
    en: {
      open: 'Open', save: 'Save', openFull: 'Open PNG', saveFull: 'Save PNG', undo: 'Undo', redo: 'Redo', grid: 'Pixel grid',
      zoom: 'Zoom', fit: 'Fit', tools: 'Drawing tools', toggleTools: 'Show or hide tools', canvas: 'Texture canvas', palette: 'Palette',
      color: 'Pick color', hex: 'Hex color', pencil: 'Pencil', eraser: 'Eraser',
      brush: 'Brush size', rectangle: 'Rectangle', ellipse: 'Ellipse', resize: 'Canvas size',
      width: 'Width, px', height: 'Height, px', apply: 'Apply', cancel: 'Cancel',
      items: 'Items', itemSearch: 'Find an item', variant: 'Variant', openTexture: 'Save',
      lightBackground: 'Light background', marquee: 'Rectangular selection', line: 'Line', blur: 'Blur', gradient: 'Gradient',
      strength: 'Strength', gradientEnd: 'End color', gradientType: 'Gradient type',
      linear: 'Linear', radial: 'Radial', dither: 'Dithering', smooth: 'None',
      addColor: 'Save color to palette', removeColor: 'Remove saved color',
      adjust: 'Colors', adjustTitle: 'Color adjustments', preview: 'Color preview',
      projectSaveFailed: 'Could not save the project. Try again.',
      projectOpenFailed: 'Could not open the project. Try again.',
      wand: 'Magic wand', tolerance: 'Tolerance', connected: 'Contiguous', diagonal: 'Include diagonals',
      opacity: 'Opacity', shapeFill: 'Fill shape', sidebar: 'Tool panel width',
      resizeTopLeft: 'Resize from top left', resizeTopRight: 'Resize from top right',
      resizeBottomLeft: 'Resize from bottom left', resizeBottomRight: 'Resize from bottom right',
      rotateSelection: 'Rotate selection', pasted: 'Image pasted and fitted to canvas',
      saturation: 'Saturation', brightness: 'Brightness', contrast: 'Contrast', invert: 'Invert colors',
      fill: 'Fill', eyedropper: 'Eyedropper', reading: 'Opening texture…', saving: 'Saving PNG…',
      saved: 'PNG saved', failed: 'Could not save PNG.', invalid: 'Choose one PNG up to 512 × 512.',
      invalidColor: 'Enter a six-digit hex color.', opened: 'Texture opened', onlyIn2d: 'Available in 2D view'
    },
    ru: {
      open: 'Открыть', save: 'Сохранить', openFull: 'Открыть PNG', saveFull: 'Сохранить PNG', undo: 'Отменить', redo: 'Повторить', grid: 'Сетка пикселей',
      zoom: 'Масштаб', fit: 'По размеру', tools: 'Инструменты рисования', toggleTools: 'Показать или скрыть инструменты', canvas: 'Холст текстуры', palette: 'Палитра',
      color: 'Выбрать цвет', hex: 'HEX-код цвета', pencil: 'Карандаш', eraser: 'Ластик',
      brush: 'Размер кисти', rectangle: 'Прямоугольник', ellipse: 'Эллипс', resize: 'Размер холста',
      width: 'Ширина, px', height: 'Высота, px', apply: 'Применить', cancel: 'Отмена',
      items: 'Предметы', itemSearch: 'Найти предмет', variant: 'Вариант', openTexture: 'Сохранить',
      lightBackground: 'Светлый фон', marquee: 'Прямоугольное выделение', line: 'Линия', blur: 'Размытие', gradient: 'Градиент',
      strength: 'Сила', gradientEnd: 'Конечный цвет', gradientType: 'Тип градиента',
      linear: 'Линейный', radial: 'Радиальный', dither: 'Дизеринг', smooth: 'Без дизеринга',
      addColor: 'Сохранить цвет в палитру', removeColor: 'Убрать сохранённый цвет',
      adjust: 'Цвета', adjustTitle: 'Коррекция цвета', preview: 'Предпросмотр цвета',
      projectSaveFailed: 'Не удалось сохранить проект. Попробуйте ещё раз.',
      projectOpenFailed: 'Не удалось открыть проект. Попробуйте ещё раз.',
      wand: 'Волшебная палочка', tolerance: 'Допуск', connected: 'Только смежные', diagonal: 'Учитывать диагонали',
      opacity: 'Непрозрачность', shapeFill: 'Заливка фигуры', sidebar: 'Ширина панели инструментов',
      resizeTopLeft: 'Масштабировать за верхний левый угол', resizeTopRight: 'Масштабировать за верхний правый угол',
      resizeBottomLeft: 'Масштабировать за нижний левый угол', resizeBottomRight: 'Масштабировать за нижний правый угол',
      rotateSelection: 'Повернуть выделение', pasted: 'Изображение вставлено и подогнано под холст',
      saturation: 'Насыщенность', brightness: 'Яркость', contrast: 'Контрастность', invert: 'Инверсия цветов',
      fill: 'Заливка', eyedropper: 'Пипетка', reading: 'Открываем текстуру…', saving: 'Сохраняем PNG…',
      saved: 'PNG сохранён', failed: 'Не удалось сохранить PNG.', invalid: 'Выберите один PNG размером до 512 × 512.',
      invalidColor: 'Введите HEX-код из шести цифр.', opened: 'Текстура открыта', onlyIn2d: 'Доступно в режиме 2D'
    }
  };
  const $ = id => document.getElementById(id);
  const root = $('texgenEditor');
  const stage = $('texgenStage');
  const canvasPane = $('texgenCanvasPane') || stage;
  const board = $('texgenBoard');
  const canvas = $('texgenCanvas');
  const cursor = $('texgenCursor');
  const selectionBox = $('texgenSelection');
  const selectionOutline = $('texgenSelectionOutline');
  const handles = $('texgenSelectionHandles');
  const hover = $('texgenHover');
  const hoverContext = hover.getContext('2d');
  const ctx = canvas.getContext('2d');
  let image = ctx.createImageData(minSize, minSize);
  let skinModel = null;
  let guiLayoutId = null;
  let bbSpec = null;
  const fileInput = $('texgenFile');
  const hexInput = $('texgenHex');
  const colorInput = $('texgenColor');
  const swatches = $('texgenSwatches');
  const undo = $('texgenUndo');
  const redo = $('texgenRedo');
  const save = $('texgenSave');
  const zoom = $('texgenZoom');
  const grid = $('texgenGrid');
  const gridToggle = $('texgenGridToggle');
  const gridLight = $('texgenGridLight');
  const brush = $('texgenBrush');
  const opacity = $('texgenOpacity');
  const toolSizes = {};
  const toolOpacities = {};
  const shapeFills = {};
  const shapeFill = $('texgenShapeFill');
  const tolerance = $('texgenTolerance');
  const wandConnected = $('texgenWandConnected');
  const wandDiagonal = $('texgenWandDiagonal');
  const splitter = $('texgenSplitter');
  const workspace = root.querySelector('.texgen-workspace');
  const panelToggle = $('texgenPanelToggle');
  let toolsCollapsed = false;
  function syncPanelToggle() {
    if (!panelToggle) return;
    if (window.BurnStudioTexGenSkin3D?.getViewMode?.() === '3d') {
      window.BurnStudioTexGenSkin3D.syncToolbar?.();
      return;
    }
    const label = t('toggleTools');
    panelToggle.setAttribute('aria-expanded', String(!toolsCollapsed));
    panelToggle.setAttribute('aria-controls', 'texgenSidebar');
    panelToggle.setAttribute('aria-label', label);
    panelToggle.title = label;
  }
  function syncActionState(is3d) {
    const itemsBtn = $('texgenItemsOpen');
    const resizeBtn = $('texgenResizeOpen');
    if (itemsBtn) {
      itemsBtn.disabled = Boolean(is3d);
      itemsBtn.title = is3d ? t('onlyIn2d') : t('items');
    }
    if (resizeBtn) {
      resizeBtn.disabled = Boolean(is3d);
      resizeBtn.title = is3d ? t('onlyIn2d') : t('resize');
    }
  }
  function setToolsOpen(open) {
    toolsCollapsed = !open;
    workspace.classList.toggle('left-collapsed', toolsCollapsed);
    syncPanelToggle();
    syncZoom?.();
  }
  panelToggle?.addEventListener('click', () => {
    if (window.BurnStudioTexGenSkin3D?.getViewMode?.() === '3d') {
      window.BurnStudioTexGenSkin3D.togglePanel?.();
      return;
    }
    setToolsOpen(toolsCollapsed);
  });
  const blur = $('texgenBlur');
  const gradientEnd = $('texgenGradientEnd');
  const gradientType = $('texgenGradientType');
  const dither = $('texgenDither');
  const addColor = $('texgenAddColor');
  const removeColor = $('texgenRemoveColor');
  const adjustDialog = $('texgenAdjustDialog');
  const adjustCanvas = $('texgenAdjustPreview');
  const adjustContext = adjustCanvas.getContext('2d');
  const adjustFields = ['Saturation', 'Brightness', 'Contrast'];
  const invert = $('texgenInvert');
  const resizeDialog = $('texgenResizeDialog');
  const widthInput = $('texgenWidth');
  const heightInput = $('texgenHeight');
  const itemsDialog = $('texgenItemsDialog');
  const itemSearch = $('texgenItemSearch');
  const itemList = $('texgenItemList');
  const itemVariant = $('texgenItemVariant');
  const itemApply = $('texgenItemApply');
  const catalogApi = window.BurnStudioCatalog;
  const pixels = window.BurnStudioTexGenPixels;
  const { clamp, rgb, contains, bounds, fullBounds } = pixels;
  const tools = [...root.querySelectorAll('[data-texgen-tool]')];
  const history = [], future = [];
  let name = 'texture';
  let mode = 'pencil';
  let selectedColor = '#FDAF4B';
  let customColors = [];
  let lightGrid = false;
  let selection = null;
  let adjustedImage;
  let panX = 0, panY = 0;
  let pan;
  let sidebarWidth;
  let activeStroke;
  let keyboardAnchor;
  let cellPixels = 8;
  let wheelZoom;
  let currentCell = [0, 0];
  let reading = false, saving = false;
  let status = '', error = false;
  let catalog, itemWindow, selectedItem, itemSearchTimer, itemScrollFrame;
  let itemOpenVersion = 0;
  let saveProject;
  let pendingSave = Promise.resolve(true);
  let viewSaveTimer;

  const t = key => strings[document.documentElement.lang === 'ru' ? 'ru' : 'en'][key];
  const snapshot = () => ({ pixels: image.data.slice(), width: image.width, height: image.height, name, selection, skinModel, guiLayoutId, bbSpec });
  const validSize = value => Number.isInteger(value) && value >= minSize && value <= maxSize;
  const clampCell = (value, limit) => clamp(value, 0, limit - 1);
  const inSelection = (x, y) => !selection || contains(selection, x, y);
  const hexPattern = /^#[0-9a-f]{6}$/i;

  function setStatus(key, failed = false) {
    status = key;
    error = failed;
    const node = $('texgenStatus');
    node.textContent = key ? t(key) : '';
    node.title = node.textContent;
    node.classList.toggle('is-error', failed);
  }

  function persist() {
    try {
      localStorage.setItem(preferencesKey, JSON.stringify({
        color: selectedColor,
        customColors, lightGrid, gradientEnd: gradientEnd.value, toolSizes, toolOpacities, shapeFills, sidebarWidth
      }));
    } catch {}
    if (!saveProject) return pendingSave;
    clearTimeout(viewSaveTimer);
    pendingSave = saveProject({
      ...(bbSpec ? { bbSpec, preview: window.BBenchGen.thumbnail(bbSpec, image) } : {}),
      width: image.width, height: image.height, pixels: image.data.slice(), name, skinModel, guiLayoutId,
      view: {
        zoom: zoom.value, wheel: wheelZoom?.value, panX, panY, selection, mode, sidebarWidth,
        gridOverlay: !grid.hidden, lightGrid, color: selectedColor, gradientEnd: gradientEnd.value,
        gradientType: gradientType.value, dither: dither.value, blur: blur.valueAsNumber,
        tolerance: tolerance.valueAsNumber, wandConnected: wandConnected.checked, wandDiagonal: wandDiagonal.checked
      }
    }).then(() => true, error => {
      console.error('TexGen save:', error);
      setStatus('projectSaveFailed', true);
      return false;
    });
    return pendingSave;
  }

  function scheduleViewSave() {
    clearTimeout(viewSaveTimer);
    if (saveProject) viewSaveTimer = setTimeout(persist, 220);
  }

  function legacy() {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey));
      if (!saved) return null;
      if (validSize(saved?.width) && validSize(saved?.height) && typeof saved.rgba === 'string') {
        const pixels = Uint8ClampedArray.from(atob(saved.rgba), byte => byte.charCodeAt(0));
        if (pixels.length === saved.width * saved.height * 4) {
          return { width: saved.width, height: saved.height, pixels, name: saved.name, view: saved };
        }
      } else if (saved?.pixels?.length === minSize * minSize * 4) {
        return { width: minSize, height: minSize, pixels: Uint8ClampedArray.from(saved.pixels), name: saved.name, view: saved };
      }
    } catch {}
    return null;
  }

  function restorePreferences() {
    try {
      const saved = JSON.parse(localStorage.getItem(preferencesKey)) || JSON.parse(localStorage.getItem(draftKey));
      if (hexPattern.test(saved?.color)) selectedColor = saved.color.toUpperCase();
      if (hexPattern.test(saved?.gradientEnd)) gradientEnd.value = saved.gradientEnd;
      if (Array.isArray(saved?.customColors)) {
        customColors = [...new Set(saved.customColors.filter(color => hexPattern.test(color))
          .map(color => color.toUpperCase()).filter(color => !palette.includes(color)))];
      }
      lightGrid = saved?.lightGrid === true;
      for (const button of tools) {
        const key = button.dataset.texgenTool;
        if (Number.isInteger(saved?.toolSizes?.[key])) toolSizes[key] = clamp(saved.toolSizes[key], 1, 16);
        if (Number.isInteger(saved?.toolOpacities?.[key])) toolOpacities[key] = clamp(saved.toolOpacities[key], 0, 100);
        shapeFills[key] = saved?.shapeFills?.[key] === true;
      }
      if (Number.isFinite(saved?.sidebarWidth)) sidebarWidth = saved.sidebarWidth;
    } catch {}
  }

  function draw() {
    if (canvas.width !== image.width || canvas.height !== image.height) {
      canvas.width = image.width;
      canvas.height = image.height;
      syncDimensions();
      syncZoom();
    }
    ctx.putImageData(image, 0, 0);
    undo.disabled = reading || !history.length;
    redo.disabled = reading || !future.length;
    save.disabled = reading || saving;
    $('texgenOpen').disabled = reading || saving;
    window.dispatchEvent(new CustomEvent('texgen:imagechange', { detail: { width: image.width, height: image.height, skinModel } }));
  }

  function commit(before) {
    if (image.width !== 64 || ![32, 64].includes(image.height)) skinModel = null;
    else if (image.height === 32 && skinModel && skinModel !== 'classic') skinModel = 'classic';
    if (guiLayoutId && before.guiLayoutId === guiLayoutId && (before.width !== image.width || before.height !== image.height)) guiLayoutId = null;
    if (before.guiLayoutId === guiLayoutId && before.bbSpec === bbSpec && before.skinModel === skinModel && before.name === name && before.width === image.width && before.height === image.height &&
        !image.data.some((value, i) => value !== before.pixels[i])) return;
    history.push(before);
    if (history.length > 64) history.shift();
    future.length = 0;
    persist();
    draw();
  }

  function stepHistory(from, to) {
    finishStroke();
    if (reading || !from.length) return;
    to.push(snapshot());
    const frame = from.pop();
    keyboardAnchor = null;
    image = new ImageData(frame.pixels, frame.width, frame.height);
    skinModel = frame.skinModel;
    guiLayoutId = frame.guiLayoutId;
    bbSpec = frame.bbSpec;
    setSelection(frame.selection);
    name = frame.name;
    persist();
    setStatus('');
    draw();
  }

  function setTool(tool) {
    finishStroke();
    mode = tool;
    keyboardAnchor = null;
    const hasSize = ['pencil', 'eraser', 'line', 'rectangle', 'ellipse', 'blur'].includes(mode);
    const hasOpacity = hasSize || mode === 'gradient' || mode === 'fill';
    $('texgenSizeOptions').hidden = !hasSize;
    $('texgenOpacityOptions').hidden = !hasOpacity;
    $('texgenShapeOptions').hidden = mode !== 'rectangle' && mode !== 'ellipse';
    $('texgenWandOptions').hidden = mode !== 'wand';
    $('texgenBlurOptions').hidden = mode !== 'blur';
    $('texgenGradientOptions').hidden = mode !== 'gradient';
    $('texgenToolOptions').hidden = !hasOpacity && mode !== 'wand';
    setBrushValue(toolSizes[mode] ?? 1);
    setOpacityValue(toolOpacities[mode] ?? 100);
    shapeFill.checked = !!shapeFills[mode];
    handles.hidden = !isSelectionTool();
    showCell(null);
    for (const button of tools) button.setAttribute('aria-pressed', String(button.dataset.texgenTool === tool));
    scheduleViewSave();
  }

  function setColor(color) {
    selectedColor = color.toUpperCase();
    colorInput.value = selectedColor;
    hexInput.value = selectedColor;
    hexInput.setCustomValidity('');
    for (const button of swatches.children) {
      button.setAttribute('aria-pressed', String(button.dataset.color === selectedColor));
    }
    addColor.disabled = palette.includes(selectedColor) || customColors.includes(selectedColor);
    removeColor.disabled = !customColors.includes(selectedColor);
    persist();
  }

  const offset = (x, y) => (y * image.width + x) * 4;
  const alpha = () => opacity.valueAsNumber / 100;
  const isSelectionTool = () => mode === 'marquee' || mode === 'wand';
  const fillArea = (x, y) => pixels.matchColor(image, x, y, 0, true, false, selection || fullBounds(image));

  function brushArea(x, y, size) {
    const left = x - Math.floor((size - 1) / 2), top = y - Math.floor((size - 1) / 2);
    return {
      left: Math.max(0, left), top: Math.max(0, top),
      right: Math.min(image.width - 1, left + size - 1), bottom: Math.min(image.height - 1, top + size - 1)
    };
  }

  function mark(x, y, stroke) {
    const idx = offset(x, y);
    if (mode === 'eyedropper') {
      if (image.data[idx + 3]) setColor('#' + [...image.data.slice(idx, idx + 3)]
        .map(channel => channel.toString(16).padStart(2, '0')).join(''));
    } else {
      const width = brush.valueAsNumber;
      const area = mode === 'fill' ? fillArea(x, y) : brushArea(x, y, width);
      if (!area) return;
      const color = rgb(selectedColor), amount = alpha();
      pixels.forPixels(image.width, area, (index, col, row) => {
        if (!inSelection(col, row) || stroke?.visited?.[index / 4]) return;
        if (stroke?.visited) stroke.visited[index / 4] = 1;
        if (mode === 'blur') {
          pixels.blurPixel(image, stroke.before.pixels, col, row, Math.max(1, Math.floor(width / 4)),
            blur.valueAsNumber / 100 * amount);
        } else if (mode === 'eraser') {
          image.data[index + 3] *= 1 - amount;
          if (!image.data[index + 3]) image.data.fill(0, index, index + 4);
        } else {
          pixels.blend(image.data, index, ...color, amount);
        }
      });
    }
  }

  const isShape = () => mode === 'rectangle' || mode === 'ellipse' || mode === 'line' || mode === 'gradient';
  const isFreehand = () => mode === 'pencil' || mode === 'eraser' || mode === 'blur';

  function squareEnd([x, y], [endX, endY]) {
    const sx = endX < x ? -1 : 1, sy = endY < y ? -1 : 1;
    const size = Math.min(Math.max(Math.abs(endX - x), Math.abs(endY - y)),
      sx < 0 ? x : image.width - 1 - x, sy < 0 ? y : image.height - 1 - y);
    return [x + size * sx, y + size * sy];
  }

  function drawShape(start, end, constrain) {
    const { left, right, top, bottom } = bounds(start, constrain ? squareEnd(start, end) : end);
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const rx = (right - left + 1) / 2, ry = (bottom - top + 1) / 2;
    const thickness = brush.valueAsNumber;
    const color = rgb(selectedColor), amount = alpha(), solid = shapeFill.checked;
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        const dx = col - cx, dy = row - cy;
        const border = mode === 'rectangle'
          ? solid || Math.min(col - left, right - col, row - top, bottom - row) < thickness
          : (dx / rx) ** 2 + (dy / ry) ** 2 <= 1 &&
            (solid || rx <= thickness || ry <= thickness ||
             (dx / (rx - thickness)) ** 2 + (dy / (ry - thickness)) ** 2 >= 1);
        if (border && inSelection(col, row)) pixels.blend(image.data, offset(col, row), ...color, amount);
      }
    }
  }

  function strokeLine([x, y], [endX, endY], stroke) {
    const dx = Math.abs(endX - x), dy = -Math.abs(endY - y);
    const stepX = x < endX ? 1 : -1, stepY = y < endY ? 1 : -1;
    let remaining = dx + dy;
    while (true) {
      mark(x, y, stroke);
      if (x === endX && y === endY) break;
      const distance = 2 * remaining;
      if (distance >= dy) { remaining += dy; x += stepX; }
      if (distance <= dx) { remaining += dx; y += stepY; }
    }
  }

  function drawBetween(from, to, shift) {
    if (mode === 'rectangle' || mode === 'ellipse') {
      drawShape(from, to, shift);
      return;
    }
    if (shift) {
      const dx = to[0] - from[0], dy = to[1] - from[1];
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const length = Math.hypot(dx, dy);
      to = [clampCell(Math.round(from[0] + Math.cos(angle) * length), image.width),
        clampCell(Math.round(from[1] + Math.sin(angle) * length), image.height)];
    }
    if (mode === 'line') strokeLine(from, to, { visited: new Uint8Array(image.width * image.height) });
    else pixels.fillGradient(image, selection || fullBounds(image), from, to, rgb(selectedColor),
      rgb(gradientEnd.value), gradientType.value, Number(dither.value), alpha());
  }

  function setSelection(rect) {
    selection = rect;
    if (bbSpec && root.classList.contains('is-bb')) window.BBenchGen?.selectionChanged();
    if (!activeStroke) scheduleViewSave();
    selectionBox.hidden = !rect;
    if (!rect) return;
    selectionOutline.setAttribute('viewBox', `0 0 ${image.width} ${image.height}`);
    const path = pixels.selectionPath(image.width, rect);
    for (const outline of selectionOutline.children) outline.setAttribute('d', path);
    handles.style.left = `${rect.left * 100 / image.width}%`;
    handles.style.top = `${rect.top * 100 / image.height}%`;
    handles.style.width = `${(rect.right - rect.left + 1) * 100 / image.width}%`;
    handles.style.height = `${(rect.bottom - rect.top + 1) * 100 / image.height}%`;
  }

  function showPaintPreview(cell) {
    hover.hidden = !cell || !!activeStroke || !!pan || isSelectionTool() || mode === 'eyedropper';
    if (hover.hidden) return;
    const [x, y] = cell;
    const area = mode === 'fill' ? fillArea(x, y)
      : brushArea(x, y, isFreehand() || mode === 'line' ? brush.valueAsNumber : 1);
    if (hover.width !== image.width || hover.height !== image.height) {
      hover.width = image.width;
      hover.height = image.height;
    }
    hoverContext.clearRect(0, 0, image.width, image.height);
    if (!area) return;
    const erasing = mode === 'eraser';
    hoverContext.globalAlpha = Math.max(0.2, alpha());
    hoverContext.fillStyle = erasing || mode === 'blur' ? '#f5f4f2' : selectedColor;
    pixels.forPixels(image.width, area, (_, col, row) => {
      if (inSelection(col, row)) hoverContext.fillRect(col, row, 1, 1);
    });
  }

  function showCell(cell) {
    showPaintPreview(cell);
    cursor.hidden = !cell;
    if (cell) {
      currentCell = cell;
      cursor.style.left = `${cell[0] * 100 / image.width}%`;
      cursor.style.top = `${cell[1] * 100 / image.height}%`;
    }
    $('texgenPosition').textContent = cell ? `${cell[0] + 1}, ${cell[1] + 1}` : '';
  }

  function locate(event, constrain = false) {
    const bounds = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - bounds.left) * image.width / bounds.width);
    const y = Math.floor((event.clientY - bounds.top) * image.height / bounds.height);
    if (constrain) return [clampCell(x, image.width), clampCell(y, image.height)];
    return x >= 0 && x < image.width && y >= 0 && y < image.height ? [x, y] : null;
  }

  function finishStroke(cancel = false) {
    if (!activeStroke) return;
    const { id, before } = activeStroke;
    activeStroke = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    if (cancel) {
      image.data.set(before.pixels);
      setSelection(before.selection);
      draw();
    } else commit(before);
    scheduleViewSave();
  }

  let copiedSelection = null;
  function scaleSelection(rect, corner, dx, dy, keepRatio = false) {
    const origW = rect.right - rect.left + 1;
    const origH = rect.bottom - rect.top + 1;
    if (!keepRatio) {
      const horizontal = corner[1] === 'l' ? 'left' : 'right';
      const vertical = corner[0] === 't' ? 'top' : 'bottom';
      return {
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        [horizontal]: clamp(rect[horizontal] + dx, horizontal === 'left' ? 0 : rect.left,
          horizontal === 'left' ? rect.right : image.width - 1),
        [vertical]: clamp(rect[vertical] + dy, vertical === 'top' ? 0 : rect.top,
          vertical === 'top' ? rect.bottom : image.height - 1)
      };
    }
    const anchorRight = corner[1] === 'l';
    const anchorBottom = corner[0] === 't';
    const ax = anchorRight ? rect.right : rect.left;
    const ay = anchorBottom ? rect.bottom : rect.top;
    const rawW = anchorRight ? origW - dx : origW + dx;
    const rawH = anchorBottom ? origH - dy : origH + dy;
    const scaleX = rawW / origW;
    const scaleY = rawH / origH;
    let factor = Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY;
    const maxW = anchorRight ? ax + 1 : image.width - ax;
    const maxH = anchorBottom ? ay + 1 : image.height - ay;
    const minFactor = Math.max(1 / origW, 1 / origH);
    const maxFactor = Math.min(maxW / origW, maxH / origH);
    factor = clamp(factor, minFactor, Math.max(minFactor, maxFactor));
    const nextW = clamp(Math.round(origW * factor), 1, maxW);
    const nextH = clamp(Math.round(origH * factor), 1, maxH);
    return {
      left: anchorRight ? ax - nextW + 1 : ax,
      right: anchorRight ? ax : ax + nextW - 1,
      top: anchorBottom ? ay - nextH + 1 : ay,
      bottom: anchorBottom ? ay : ay + nextH - 1
    };
  }

  function updateMarquee(stroke, cell, event) {
    const [x, y] = stroke.start;
    const rect = stroke.before.selection;
    if (stroke.rotate) {
      let angle = Math.atan2(event.clientY - stroke.centerY, event.clientX - stroke.centerX) - stroke.startAngle;
      if (event.shiftKey) {
        const snap = Math.PI / 12;
        angle = Math.round(angle / snap) * snap;
      }
      setSelection(pixels.rotatePixels(image, stroke.before.pixels, rect, angle));
      const deg = Math.round(angle * 180 / Math.PI);
      $('texgenPosition').textContent = `${deg}°`;
      return;
    }
    if (stroke.corner) {
      const dx = Math.round((event.clientX - stroke.clientX) / cellPixels);
      const dy = Math.round((event.clientY - stroke.clientY) / cellPixels);
      setSelection(pixels.transformPixels(image, stroke.before.pixels, rect, scaleSelection(rect, stroke.corner, dx, dy, event.shiftKey)));
      return;
    }
    if (!stroke.moving) {
      const operation = stroke.operation || 'replace';
      if (event.shiftKey && operation === 'replace') cell = squareEnd(stroke.start, cell);
      const single = x === cell[0] && y === cell[1];
      const area = operation === 'subtract' && single && rect
        ? pixels.matchColor(image, x, y, 255, true, false, rect)
        : bounds(stroke.start, cell);
      setSelection(pixels.combineSelection(image, rect, area, operation));
      return;
    }
    const dx = clamp(cell[0] - x, -rect.left, image.width - 1 - rect.right);
    const dy = clamp(cell[1] - y, -rect.top, image.height - 1 - rect.bottom);
    setSelection(pixels.transformPixels(image, stroke.before.pixels, rect,
      { left: rect.left + dx, right: rect.right + dx, top: rect.top + dy, bottom: rect.bottom + dy }));
  }

  function wandSelect([x, y], operation) {
    if (operation === 'subtract' && !inSelection(x, y)) return;
    const area = pixels.matchColor(image, x, y, tolerance.valueAsNumber, wandConnected.checked, wandDiagonal.checked);
    setSelection(pixels.combineSelection(image, selection, area, operation));
  }

  function previewStroke(event, cell) {
    if (isSelectionTool()) updateMarquee(activeStroke, cell, event);
    else if (isShape()) {
      image.data.set(activeStroke.before.pixels);
      drawBetween(activeStroke.start, cell, event.shiftKey);
    } else strokeLine(activeStroke.previous || cell, cell, activeStroke);
  }

  board.addEventListener('contextmenu', event => {
    if (isSelectionTool()) event.preventDefault();
  });
  board.addEventListener('pointerdown', event => {
    const corner = event.target.dataset.corner;
    const rotateHandle = event.target.dataset.rotate;
    const transformHandle = Boolean(corner || rotateHandle);
    if ((event.button !== 0 && !(event.button === 2 && isSelectionTool())) || activeStroke || pan || reading) return;
    const cell = locate(event, transformHandle);
    if (!cell) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    showCell(cell);
    const before = snapshot();
    keyboardAnchor = null;
    setStatus('');
    const operation = event.button === 2 ? 'subtract' : event.shiftKey ? 'add' : 'replace';
    if (mode === 'wand' && !transformHandle) wandSelect(cell, operation);
    else if (isFreehand() || isShape() || isSelectionTool()) {
      activeStroke = { id: event.pointerId, before, previous: cell, start: cell };
      if (isFreehand()) activeStroke.visited = new Uint8Array(image.width * image.height);
      if (isSelectionTool()) {
        const boundsRect = canvas.getBoundingClientRect();
        const centerX = selection ? boundsRect.left + ((selection.left + selection.right + 1) / 2) * boundsRect.width / image.width : 0;
        const centerY = selection ? boundsRect.top + ((selection.top + selection.bottom + 1) / 2) * boundsRect.height / image.height : 0;
        Object.assign(activeStroke, {
          operation, corner, rotate: rotateHandle || null,
          centerX, centerY, startAngle: rotateHandle ? Math.atan2(event.clientY - centerY, event.clientX - centerX) : 0,
          clientX: event.clientX, clientY: event.clientY,
          moving: !transformHandle && operation === 'replace' && selection && contains(selection, ...cell)
        });
      }
      hover.hidden = true;
      canvas.setPointerCapture(event.pointerId);
      previewStroke(event, cell);
    } else {
      mark(...cell);
      commit(before);
    }
    draw();
  });
  canvas.addEventListener('pointermove', event => {
    if (pan || (activeStroke && activeStroke.id !== event.pointerId)) return;
    const cell = locate(event, Boolean(activeStroke && (isShape() || isSelectionTool())));
    showCell(cell);
    if (!activeStroke) return;
    if (cell) {
      previewStroke(event, cell);
      draw();
    }
    activeStroke.previous = cell;
  });
  canvas.addEventListener('pointerup', event => {
    if (activeStroke?.id !== event.pointerId) return;
    const cell = locate(event, isShape() || isSelectionTool());
    if (cell) {
      previewStroke(event, cell);
      draw();
    }
    finishStroke();
    showPaintPreview(cell);
  });
  canvas.addEventListener('pointercancel', event => {
    if (activeStroke?.id === event.pointerId) finishStroke(true);
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (activeStroke?.id === event.pointerId) finishStroke();
  });
  canvas.addEventListener('pointerleave', () => showCell(null));
  canvas.addEventListener('blur', () => showCell(null));

  function syncDimensions() {
    board.style.setProperty('--texgen-width', image.width);
    board.style.setProperty('--texgen-height', image.height);
    const size = `${image.width} × ${image.height}`;
    $('texgenResizeOpen').textContent = size;
    $('texgenDimensions').textContent = size + ' px';
    currentCell = [clampCell(currentCell[0], image.width), clampCell(currentCell[1], image.height)];
    showCell(null);
  }

  function syncZoom() {
    if (root.hidden || canvasPane?.hidden) return;
    const host = canvasPane || stage;
    const style = getComputedStyle(host);
    const width = host.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = host.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const fit = Math.max(1, Math.floor(Math.min(width / image.width, height / image.height)));
    cellPixels = zoom.value === 'fit' ? fit : zoom.value === 'wheel' ? wheelZoom.value : Number(zoom.value);
    board.style.setProperty('--texgen-pixel', `${cellPixels}px`);
    $('texgenZoomValue').textContent = `${cellPixels * 100}%`;
    setPan(panX, panY);
  }

  function setPan(x, y) {
    const host = canvasPane || stage;
    const limitX = (image.width * cellPixels + host.clientWidth) / 2 - cellPixels;
    const limitY = (image.height * cellPixels + host.clientHeight) / 2 - cellPixels;
    panX = clamp(x, -Math.max(0, limitX), Math.max(0, limitX));
    panY = clamp(y, -Math.max(0, limitY), Math.max(0, limitY));
    board.style.setProperty('--texgen-pan-x', `${panX}px`);
    board.style.setProperty('--texgen-pan-y', `${panY}px`);
  }

  stage.addEventListener('pointerdown', event => {
    if (event.target.closest?.('#texgenSkin3dStage')) return;
    if (event.button !== 1 || pan || activeStroke) return;
    event.preventDefault();
    pan = { id: event.pointerId, x: event.clientX - panX, y: event.clientY - panY };
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('is-panning');
    showCell(null);
  });
  stage.addEventListener('pointermove', event => {
    if (pan?.id === event.pointerId) setPan(event.clientX - pan.x, event.clientY - pan.y);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stage.addEventListener(type, event => {
      if (pan?.id !== event.pointerId) return;
      pan = null;
      stage.classList.remove('is-panning');
      if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
      scheduleViewSave();
    });
  }
  for (const type of ['mousedown', 'auxclick']) {
    stage.addEventListener(type, event => {
      if (event.button === 1) event.preventDefault();
    });
  }

  stage.addEventListener('wheel', event => {
    if (event.target.closest?.('#texgenSkin3dStage')) return;
    if (!event.ctrlKey || !event.deltaY || activeStroke || pan) return;
    event.preventDefault();
    const rect = board.getBoundingClientRect();
    const x = (event.clientX - rect.left) / cellPixels;
    const y = (event.clientY - rect.top) / cellPixels;
    const step = Math.max(1, Math.round(cellPixels * .15));
    const limit = Math.max(96, cellPixels);
    const value = Math.max(1, Math.min(limit, cellPixels - Math.sign(event.deltaY) * step));
    if (value === cellPixels) return;
    setWheelZoom(value);
    syncZoom();
    const next = board.getBoundingClientRect();
    setPan(panX + event.clientX - next.left - x * value, panY + event.clientY - next.top - y * value);
    showCell(null);
    scheduleViewSave();
  }, { passive: false });

  function setWheelZoom(value) {
    if (!wheelZoom) {
      const option = new Option('', 'wheel');
      zoom.append(option);
      wheelZoom = { option, value };
    }
    wheelZoom.value = value;
    wheelZoom.option.textContent = `${value * 100}%`;
    zoom.value = 'wheel';
  }

  function resizeTexture(width, height) {
    const next = ctx.createImageData(width, height);
    const columns = Math.min(width, image.width);
    for (let row = 0; row < Math.min(height, image.height); row++) {
      next.data.set(image.data.subarray(offset(0, row), offset(0, row) + columns * 4), row * width * 4);
    }
    image = next;
    if (selection) {
      setSelection(selection.left < width && selection.top < height ? pixels.combineSelection(image, null, {
        ...selection, right: clampCell(selection.right, width), bottom: clampCell(selection.bottom, height)
      }, 'replace') : null);
    }
  }

  function openBitmap(bitmap, fileName) {
    const width = Math.max(minSize, bitmap.width), height = Math.max(minSize, bitmap.height);
    const before = snapshot();
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(bitmap, 0, 0);
    image = ctx.getImageData(0, 0, width, height);
    skinModel = null;
    guiLayoutId = null;
    name = fileName;
    setSelection(null);
    panX = panY = 0;
    syncDimensions();
    syncZoom();
    commit(before);
    draw();
  }

  function itemMessage(text = '') {
    const node = $('texgenItemStatus');
    node.textContent = text;
    node.hidden = !text;
  }

  function sceneStrings() {
    return window.BurnStudioSceneI18n[document.documentElement.lang === 'ru' ? 'ru' : 'en'];
  }

  function selectItem(group) {
    selectedItem = group;
    for (const card of itemList.children) {
      card.setAttribute('aria-pressed', String(card.dataset.sceneItem === group?.variants[0]));
    }
    $('texgenItemVariantRow').hidden = !group || group.variants.length < 2;
    itemVariant.replaceChildren(...(group ? catalogApi.itemOptions(catalog, group) : []));
    itemApply.disabled = !group || reading;
  }

  function renderItemPage(start, end) {
    return itemWindow.results.slice(start, end).map(group => {
      const card = catalogApi.makeItemCard(catalog, group, catalogApi.itemName(catalog, group.id));
      card.setAttribute('aria-pressed', String(group === selectedItem));
      return card;
    });
  }

  function hydrateItems() {
    if (itemsDialog.open && catalog) catalogApi.hydrateItemIcons(itemList, catalog);
  }

  function renderItems() {
    if (!itemsDialog.open || !catalog) return;
    const results = catalogApi.findItems(catalog, itemSearch.value);
    itemWindow = { results, start: 0, end: Math.min(catalogApi.catalogPageSize, results.length), scrollTop: 0 };
    itemList.replaceChildren(...renderItemPage(0, itemWindow.end));
    itemList.scrollTop = 0;
    if (selectedItem && !results.includes(selectedItem)) selectItem(null);
    $('texgenItemCount').textContent = sceneStrings().itemCount.replace('{count}', results.length);
    itemMessage(results.length ? '' : sceneStrings().noItems);
    requestAnimationFrame(hydrateItems);
  }

  async function openItems() {
    if (reading || saving) return;
    finishStroke();
    const version = ++itemOpenVersion;
    itemsDialog.showModal();
    itemSearch.focus();
    if (!catalog) {
      itemList.setAttribute('aria-busy', 'true');
      itemMessage(t('reading'));
      try {
        catalog = await catalogApi.loadItems();
      } catch {
        if (version === itemOpenVersion && itemsDialog.open) itemMessage(sceneStrings().itemLoadError);
        return;
      } finally {
        itemList.removeAttribute('aria-busy');
      }
    }
    if (version === itemOpenVersion) renderItems();
  }

  async function applyItem() {
    if (!selectedItem || reading) return;
    const id = itemVariant.value;
    const version = itemOpenVersion;
    reading = true;
    itemApply.disabled = true;
    itemMessage(t('reading'));
    draw();
    try {
      const texture = await window.BurnStudioSceneImport.itemTexture(catalog, id);
      if (version !== itemOpenVersion || !itemsDialog.open) return;
      if (texture.width > maxSize || texture.height > maxSize) throw new Error(t('invalid'));
      itemsDialog.close();
      openBitmap(texture, id);
      setStatus('opened');
      canvas.focus();
    } catch {
      if (version === itemOpenVersion && itemsDialog.open) itemMessage(sceneStrings().itemLoadError);
    } finally {
      reading = false;
      itemApply.disabled = !selectedItem;
      draw();
    }
  }

  function insertBitmapFitted(bitmap) {
    const srcW = bitmap.width, srcH = bitmap.height;
    if (!srcW || !srcH) return;
    const scale = Math.min(image.width / srcW, image.height / srcH);
    const dstW = Math.max(1, Math.min(image.width, Math.round(srcW * scale)));
    const dstH = Math.max(1, Math.min(image.height, Math.round(srcH * scale)));
    const dstX = Math.floor((image.width - dstW) / 2);
    const dstY = Math.floor((image.height - dstH) / 2);
    const tmp = document.createElement('canvas');
    tmp.width = dstW;
    tmp.height = dstH;
    const tmpCtx = tmp.getContext('2d');
    const cleanScale = Math.max(srcW, srcH) <= Math.max(dstW, dstH) * 2;
    tmpCtx.imageSmoothingEnabled = !cleanScale;
    if (!cleanScale) tmpCtx.imageSmoothingQuality = 'high';
    tmpCtx.drawImage(bitmap, 0, 0, dstW, dstH);
    const srcPixels = tmpCtx.getImageData(0, 0, dstW, dstH).data;
    const before = snapshot();
    const mask = new Uint8Array(image.width * image.height);
    let hasMask = false;
    for (let y = 0; y < dstH; y++) {
      for (let x = 0; x < dstW; x++) {
        const si = (y * dstW + x) * 4;
        if (!srcPixels[si + 3]) continue;
        const dx = dstX + x, dy = dstY + y;
        const di = (dy * image.width + dx) * 4;
        pixels.blend(image.data, di, srcPixels[si], srcPixels[si + 1], srcPixels[si + 2], srcPixels[si + 3] / 255);
        mask[dy * image.width + dx] = 1;
        hasMask = true;
      }
    }
    setTool('marquee');
    setSelection(hasMask ? { left: dstX, top: dstY, right: dstX + dstW - 1, bottom: dstY + dstH - 1, width: image.width, mask } : null);
    commit(before);
    draw();
    setStatus('pasted');
  }

  async function openImage(files, forceFit = false) {
    if (reading || saving) return;
    const [file] = files;
    if (!file || files.length !== 1 || !(/^image\//i.test(file.type) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name || ''))) {
      setStatus('invalid', true);
      return;
    }
    finishStroke();
    reading = true;
    setStatus('reading');
    draw();
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const isNativePng = !bbSpec && !forceFit && (/^image\/png$/i.test(file.type) || /\.png$/i.test(file.name || '')) &&
        bitmap.width >= minSize && bitmap.height >= minSize && bitmap.width <= maxSize && bitmap.height <= maxSize;
      if (isNativePng) {
        openBitmap(bitmap, (file.name || 'texture').replace(/\.png$/i, '').slice(0, 80) || 'texture');
        setStatus('opened');
      } else {
        insertBitmapFitted(bitmap);
      }
    } catch {
      setStatus('invalid', true);
    } finally {
      bitmap?.close();
      reading = false;
      draw();
    }
  }

  async function saveImage() {
    if (reading || saving) return;
    finishStroke();
    saving = true;
    setStatus('saving');
    draw();
    try {
      const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw new Error('PNG encoding failed');
      const invoke = window.__TAURI__?.core?.invoke;
      if (invoke) {
        const saved = await invoke('save_scene_image', new Uint8Array(await png.arrayBuffer()),
          { headers: { 'x-file-name-encoded': encodeURIComponent(name) } });
        setStatus(saved ? 'saved' : '');
      } else {
        const url = URL.createObjectURL(png);
        const link = document.createElement('a');
        link.download = `${name}.png`;
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        setStatus('saved');
      }
    } catch {
      setStatus('failed', true);
    } finally {
      saving = false;
      draw();
    }
  }

  function makeSwatch(color) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'texgen-swatch ui-press ui-press--on-dark ui-focus';
    button.dataset.color = color;
    button.title = color;
    button.setAttribute('aria-label', color);
    button.style.setProperty('--swatch', color);
    button.append(document.createElement('span'));
    button.addEventListener('click', () => setColor(color));
    return button;
  }

  function renderPalette() {
    swatches.replaceChildren(...palette.concat(customColors).map(makeSwatch));
    setColor(selectedColor);
  }

  addColor.addEventListener('click', () => {
    if (palette.includes(selectedColor) || customColors.includes(selectedColor)) return;
    customColors.push(selectedColor);
    renderPalette();
    swatches.lastElementChild.focus();
  });
  removeColor.addEventListener('click', () => {
    customColors = customColors.filter(color => color !== selectedColor);
    renderPalette();
    addColor.focus();
  });
  gradientEnd.addEventListener('change', persist);

  colorInput.addEventListener('input', () => setColor(colorInput.value));
  hexInput.addEventListener('input', () => {
    hexInput.setCustomValidity('');
    if (/^#?[a-f0-9]{6}$/i.test(hexInput.value)) setColor('#' + hexInput.value.replace(/^#/, ''));
  });
  hexInput.addEventListener('blur', () => { hexInput.value = selectedColor; });
  hexInput.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    if (hexInput.value !== selectedColor) {
      hexInput.setCustomValidity(t('invalidColor'));
      hexInput.reportValidity();
    }
  });

  for (const button of tools) button.addEventListener('click', () => setTool(button.dataset.texgenTool));

  function normalizeNumber(input, fallback) {
    const entered = input.valueAsNumber;
    const value = Number.isFinite(entered) ? Math.round(entered) : fallback;
    return clamp(value, Number(input.min), Number(input.max));
  }

  function bindNumber(slider, unit, onInput = () => {}) {
    const field = $(slider.id + 'Value');
    function sync(value, updateField) {
      slider.value = value;
      slider.setAttribute('aria-valuetext', value + ' ' + unit);
      if (updateField) field.value = value;
      onInput();
    }
    slider.addEventListener('input', () => sync(slider.value, true));
    field.addEventListener('input', () => {
      if (Number.isFinite(field.valueAsNumber)) sync(normalizeNumber(field, slider.valueAsNumber), false);
    });
    const applyField = () => sync(normalizeNumber(field, slider.valueAsNumber), true);
    field.addEventListener('change', applyField);
    field.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || field.form) return;
      event.preventDefault();
      applyField();
      canvas.focus();
    });
    sync(slider.value, true);
    return value => sync(value, true);
  }

  function updateAdjustPreview() {
    if (!adjustDialog.open) return;
    const settings = { invert: invert.checked };
    for (const key of adjustFields) settings[key.toLowerCase()] = $('texgen' + key).valueAsNumber;
    adjustedImage = pixels.adjustColors(image, selection || fullBounds(image), settings);
    adjustContext.putImageData(adjustedImage, 0, 0);
  }

  const setBrushValue = bindNumber(brush, 'px', () => { toolSizes[mode] = brush.valueAsNumber; });
  const setOpacityValue = bindNumber(opacity, '%', () => { toolOpacities[mode] = opacity.valueAsNumber; });
  for (const field of [brush, $('texgenBrushValue'), opacity, $('texgenOpacityValue')]) {
    field.addEventListener('change', persist);
  }
  shapeFill.addEventListener('change', () => {
    shapeFills[mode] = shapeFill.checked;
    persist();
  });
  const setToleranceValue = bindNumber(tolerance, '', scheduleViewSave);
  wandConnected.addEventListener('change', () => { wandDiagonal.disabled = !wandConnected.checked; });
  const setBlurValue = bindNumber(blur, '%', scheduleViewSave);
  for (const control of [gradientType, dither, wandConnected, wandDiagonal]) {
    control.addEventListener('change', scheduleViewSave);
  }
  const resetAdjust = adjustFields.map(key => bindNumber($('texgen' + key), '%', updateAdjustPreview));
  invert.addEventListener('change', updateAdjustPreview);
  $('texgenAdjustOpen').addEventListener('click', () => {
    if (reading || saving) return;
    finishStroke();
    for (const reset of resetAdjust) reset(0);
    invert.checked = false;
    adjustCanvas.width = image.width;
    adjustCanvas.height = image.height;
    const size = Math.max(image.width, image.height);
    adjustCanvas.style.setProperty('--texgen-preview-width', `${100 * image.width / size}%`);
    adjustCanvas.style.setProperty('--texgen-preview-height', `${100 * image.height / size}%`);
    adjustDialog.showModal();
    updateAdjustPreview();
  });
  $('texgenAdjustForm').addEventListener('submit', event => {
    event.preventDefault();
    const before = snapshot();
    updateAdjustPreview();
    image = adjustedImage;
    commit(before);
    adjustDialog.close();
    canvas.focus({ preventScroll: true });
  });
  adjustDialog.addEventListener('close', () => { adjustedImage = null; });
  undo.addEventListener('click', () => root.classList.contains('is-schem') ? window.SchemBuild.undo() : stepHistory(history, future));
  redo.addEventListener('click', () => root.classList.contains('is-schem') ? window.SchemBuild.redo() : stepHistory(future, history));
  zoom.addEventListener('change', () => {
    if (zoom.value === 'fit') panX = panY = 0;
    syncZoom();
    scheduleViewSave();
  });
  new ResizeObserver(syncZoom).observe(canvasPane);
  function resizeSidebar(requested, store = false) {
    if (root.hidden) return;
    const min = parseFloat(getComputedStyle(root).getPropertyValue('--texgen-panel-width'));
    const max = Math.max(min, Math.min(420, workspace.clientWidth - 240));
    const width = Math.round(clamp(requested ?? min, min, max));
    workspace.style.setProperty('--texgen-left-width', width + 'px');
    splitter.setAttribute('aria-valuemin', min);
    splitter.setAttribute('aria-valuemax', max);
    splitter.setAttribute('aria-valuenow', width);
    if (store) sidebarWidth = width;
  }
  new ResizeObserver(() => resizeSidebar(sidebarWidth)).observe(workspace);
  let panelDrag;
  splitter.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    splitter.setPointerCapture(event.pointerId);
    splitter.classList.add('is-dragging');
    panelDrag = { id: event.pointerId, origin: event.clientX - Number(splitter.getAttribute('aria-valuenow')) };
  });
  splitter.addEventListener('pointermove', event => {
    if (panelDrag?.id === event.pointerId) resizeSidebar(event.clientX - panelDrag.origin, true);
  });
  splitter.addEventListener('lostpointercapture', event => {
    if (panelDrag?.id !== event.pointerId) return;
    panelDrag = null;
    splitter.classList.remove('is-dragging');
    persist();
  });
  splitter.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    resizeSidebar(Number(splitter.getAttribute('aria-valuenow')) + (event.key === 'ArrowRight' ? 8 : -8), true);
    persist();
  });
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  handles.addEventListener('keydown', event => {
    const direction = directions[event.key];
    if (!direction || !selection || !event.target.dataset.corner) return;
    event.preventDefault();
    const before = snapshot();
    setSelection(pixels.transformPixels(image, before.pixels, selection,
      scaleSelection(selection, event.target.dataset.corner, ...direction, event.shiftKey)));
    commit(before);
  });
  gridToggle.addEventListener('click', () => {
    grid.hidden = !grid.hidden;
    gridToggle.setAttribute('aria-pressed', String(!grid.hidden));
    scheduleViewSave();
  });
  function syncGridTheme() {
    gridLight.setAttribute('aria-pressed', String(lightGrid));
    board.classList.toggle('is-light', lightGrid);
    adjustCanvas.classList.toggle('is-light', lightGrid);
    $('texgenSkin3dViewport').classList.toggle('is-light', lightGrid);
  }
  gridLight.addEventListener('click', () => {
    lightGrid = !lightGrid;
    syncGridTheme();
    persist();
  });
  $('texgenOpen').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) openImage([...fileInput.files]);
    fileInput.value = '';
  });
  save.addEventListener('click', saveImage);
  $('texgenResizeOpen').addEventListener('click', () => {
    if (reading) return;
    finishStroke();
    widthInput.value = image.width;
    heightInput.value = image.height;
    resizeDialog.showModal();
  });
  for (const input of [widthInput, heightInput]) {
    input.addEventListener('input', () => {
      if (input.valueAsNumber > maxSize) input.value = maxSize;
    });
    input.addEventListener('change', () => {
      input.value = normalizeNumber(input, input === widthInput ? image.width : image.height);
    });
  }
  $('texgenResizeForm').addEventListener('submit', event => {
    event.preventDefault();
    const width = normalizeNumber(widthInput, image.width), height = normalizeNumber(heightInput, image.height);
    const before = snapshot();
    resizeTexture(width, height);
    resizeDialog.close();
    setStatus('');
    keyboardAnchor = null;
    commit(before);
    canvas.focus();
  });
  for (const button of root.querySelectorAll('[data-texgen-close]')) {
    button.addEventListener('click', () => $(button.dataset.texgenClose).close());
  }
  $('texgenItemsOpen').addEventListener('click', openItems);
  itemApply.addEventListener('click', applyItem);
  itemSearch.addEventListener('input', () => {
    clearTimeout(itemSearchTimer);
    itemSearchTimer = setTimeout(renderItems, 120);
  });
  itemList.addEventListener('click', event => {
    const id = event.target.closest('[data-scene-item]')?.dataset.sceneItem;
    if (id && !reading) selectItem(catalog.byVariant.get(id)?.group);
  });
  itemList.addEventListener('scroll', () => {
    if (!itemWindow || itemScrollFrame) return;
    itemScrollFrame = requestAnimationFrame(() => {
      itemScrollFrame = null;
      if (!itemsDialog.open) return;
      catalogApi.extendCatalogWindow(itemList, itemWindow, renderItemPage);
      hydrateItems();
    });
  });
  stage.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    stage.classList.add('is-over');
  });
  stage.addEventListener('dragleave', event => {
    if (!stage.contains(event.relatedTarget)) stage.classList.remove('is-over');
  });
  stage.addEventListener('drop', event => {
    event.preventDefault();
    stage.classList.remove('is-over');
    openImage([...event.dataTransfer.files], true);
  });

  document.addEventListener('paste', event => {
    if (root.hidden || root.classList.contains('is-schem') || root.classList.contains('bb-model') || reading || saving || document.querySelector('dialog[open]')) return;
    if (event.target.closest?.('input, textarea, .texgen-ai, [contenteditable="true"]')) return;
    const files = [...(event.clipboardData?.files || [])].filter(f => /^image\//i.test(f.type));
    const itemFile = files[0] || [...(event.clipboardData?.items || [])]
      .find(it => /^image\//i.test(it.type))?.getAsFile();
    if (itemFile) {
      event.preventDefault();
      openImage([itemFile], true);
    } else if (copiedSelection) {
      event.preventDefault();
      insertBitmapFitted(copiedSelection);
    }
  });

  const toolKeys = {
    KeyB: 'pencil', KeyE: 'eraser', KeyG: 'fill', KeyI: 'eyedropper', KeyR: 'rectangle',
    KeyO: 'ellipse', KeyM: 'marquee', KeyL: 'line', KeyJ: 'blur', KeyD: 'gradient', KeyW: 'wand'
  };
  document.addEventListener('keydown', event => {
    if (root.hidden || root.classList.contains('is-schem') || reading || event.isComposing || document.querySelector('dialog[open]')) return;
    if (event.target.closest?.('input:not([type="range"]):not([type="color"]), textarea, [contenteditable="true"]')) return;
    if (root.classList.contains('bb-model') &&
        (!(event.ctrlKey || event.metaKey) || !['KeyS','KeyZ','KeyY'].includes(event.code))) return;
    const key = event.code || (event.key.length === 1 ? 'Key' + event.key.toUpperCase() : event.key);
    if (event.altKey) return;
    if (event.ctrlKey || event.metaKey) {
      if (key === 'KeyZ' || key === 'KeyY') {
        event.preventDefault();
        event.stopPropagation();
        if (key === 'KeyY' || event.shiftKey) stepHistory(future, history);
        else stepHistory(history, future);
      } else if (key === 'KeyS') {
        event.preventDefault();
        if (root.classList.contains('is-bb')) $('bbExport').click();
        else saveImage();
      } else if ((key === 'KeyC' || key === 'KeyX') && selection && !activeStroke) {
        event.preventDefault();
        const w = selection.right - selection.left + 1, h = selection.bottom - selection.top + 1;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const cImg = c.getContext('2d').createImageData(w, h);
        pixels.forPixels(image.width, selection, (i, x, y) => {
          const di = ((y - selection.top) * w + (x - selection.left)) * 4;
          cImg.data.set(image.data.subarray(i, i + 4), di);
        });
        c.getContext('2d').putImageData(cImg, 0, 0);
        copiedSelection = c;
        if (key === 'KeyX') {
          const before = snapshot();
          pixels.clearPixels(image, selection);
          commit(before);
          draw();
        }
        c.toBlob(blob => {
          if (blob && navigator.clipboard?.write && window.ClipboardItem) {
            navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).catch(() => {});
          }
        }, 'image/png');
      } else if (key === 'KeyD' || key === 'KeyA') {
        event.preventDefault();
        finishStroke();
        setSelection(key === 'KeyA' ? fullBounds(image) : null);
      }
      return;
    }
    if (toolKeys[key] && event.target.tagName !== 'SELECT' && !event.target.closest?.('#texgenSkin3dStage')) {
      event.preventDefault();
      setTool(toolKeys[key]);
    }
    if (event.key === 'Escape' && (activeStroke || selection || keyboardAnchor)) {
      keyboardAnchor = null;
      if (activeStroke) finishStroke(true);
      else setSelection(null);
      return;
    }
    if (event.key === 'Delete' && selection && !activeStroke) {
      event.preventDefault();
      const before = snapshot();
      pixels.clearPixels(image, selection);
      commit(before);
      return;
    }
    if (event.target !== canvas) return;
    const direction = directions[event.key];
    if (direction) {
      event.preventDefault();
      showCell([clampCell(currentCell[0] + direction[0], image.width),
        clampCell(currentCell[1] + direction[1], image.height)]);
    } else if ((event.key === ' ' || event.key === 'Enter') && !activeStroke) {
      event.preventDefault();
      if ((isShape() || mode === 'marquee') && !keyboardAnchor) {
        keyboardAnchor = currentCell;
        showCell(currentCell);
        return;
      }
      const before = snapshot();
      if (keyboardAnchor) {
        if (mode === 'marquee') updateMarquee({ start: keyboardAnchor, before, operation: event.shiftKey ? 'add' : 'replace' }, currentCell, event);
        else drawBetween(keyboardAnchor, currentCell, event.shiftKey);
        keyboardAnchor = null;
      } else if (mode === 'wand') {
        wandSelect(currentCell, event.shiftKey ? 'add' : 'replace');
      } else if (mode === 'blur') {
        mark(...currentCell, { before, visited: new Uint8Array(image.width * image.height) });
      } else mark(...currentCell);
      commit(before);
    }
  }, true);

  restorePreferences();
  setTool('pencil');
  renderPalette();
  syncGridTheme();
  syncDimensions();
  draw();
  window.BurnStudioTexGen = {
    maxSize,
    show(data, save) {
      if (data) {
        saveProject = null;
        clearTimeout(viewSaveTimer);
        bbSpec = data.bbSpec || null;
        guiLayoutId = data.guiLayoutId || null;
        const { width, height, pixels: rgba, view = {} } = data;
        image = rgba ? new ImageData(rgba, width, height) : ctx.createImageData(width, height);
        skinModel = width === 64 && height === 64 && (data.skinModel === 'slim' || window.BurnStudioTexGenRig.get(data.skinModel)) ? data.skinModel
          : width === 64 && [32, 64].includes(height) && data.skinModel ? 'classic' : null;
        history.length = future.length = 0;
        name = data.name || 'texture';
        currentCell = [0, 0];
        setSelection(view.selection || null);
        panX = view.panX || 0;
        panY = view.panY || 0;
        zoom.value = 'fit';
        if (view.zoom === 'wheel' && view.wheel > 0) setWheelZoom(view.wheel);
        else if ([...zoom.options].some(option => option.value === view.zoom && view.zoom !== 'wheel')) zoom.value = view.zoom;
        lightGrid = view.lightGrid ?? false;
        sidebarWidth = view.sidebarWidth;
        grid.hidden = view.gridOverlay !== true;
        gridToggle.setAttribute('aria-pressed', String(!grid.hidden));
        gradientEnd.value = view.gradientEnd || '#101014';
        gradientType.value = view.gradientType || 'linear';
        dither.value = view.dither || '0';
        wandConnected.checked = view.wandConnected !== false;
        wandDiagonal.checked = !!view.wandDiagonal;
        wandDiagonal.disabled = !wandConnected.checked;
        setToleranceValue(view.tolerance ?? 0);
        setBlurValue(view.blur ?? 50);
        if (hexPattern.test(view.color)) setColor(view.color);
        else setColor('#FDAF4B');
        setTool(tools.some(button => button.dataset.texgenTool === view.mode) ? view.mode : 'pencil');
        setStatus('');
        syncGridTheme();
        syncDimensions();
        draw();
        saveProject = save;
        window.dispatchEvent(new CustomEvent('texgen:open', { detail: { width: image.width, height: image.height, name } }));
      }
      if (root.classList.contains('is-bb')) window.BBenchGen.open();
      this.localize();
      setStatus(status, error);
      resizeSidebar(sidebarWidth);
      syncZoom();
      window.BurnStudioTexGenSkin3D?.syncView?.();
      canvas.focus({ preventScroll: true });
    },
    localize() {
      const shell = root.closest('.app-shell') || document;
      for (const node of shell.querySelectorAll('[data-texgen-text]')) node.textContent = t(node.dataset.texgenText);
      for (const node of shell.querySelectorAll('[data-texgen-label]')) {
        const label = t(node.dataset.texgenLabel);
        node.setAttribute('aria-label', label);
        if (node.tagName === 'BUTTON') node.title = node.getAttribute('aria-keyshortcuts')
          ? `${label} (${node.getAttribute('aria-keyshortcuts')})` : label;
      }
      itemSearch.placeholder = t('itemSearch');
      itemSearch.setAttribute('aria-label', t('itemSearch'));
      setStatus(status, error);
      syncActionState(window.BurnStudioTexGenSkin3D?.getViewMode?.() === '3d');
      syncPanelToggle();
      window.BurnStudioTexGenSkin3D?.localize?.();
    },
    syncPanelToggle,
    syncActionState,
    legacy,
    aiCanvas() {
      finishStroke();
      return new ImageData(image.data.slice(), image.width, image.height);
    },
    getBBSpec: () => bbSpec,
    connectSelection() {
      if (!selection) return null;
      const {left,top,right,bottom} = selection;
      return {left,top,right,bottom};
    },
    bbFace() {
      if (!selection || !bbSpec) return null;
      const {left,top,right,bottom}=selection;
      for (const box of bbSpec.boxes) {
        for (const [side,[x,y,u,v]] of Object.entries(box.uv)) {
          if (left===x && top===y && right===u-1 && bottom===v-1) return {key:box.key,side};
        }
      }
      return null;
    },
    selectBBFace(rect) {
      finishStroke();
      if (!rect) {
        setSelection(null);
        zoom.value = 'fit';
        panX = panY = 0;
        syncZoom();
        return;
      }
      const [left,top,x,y] = rect;
      setSelection(pixels.combineSelection(image,null,{left,top,right:x-1,bottom:y-1},'replace'));
      setTool('pencil');
      const scale = Math.floor(.65 * Math.min(canvasPane.clientWidth / (x-left), canvasPane.clientHeight / (y-top)));
      setWheelZoom(clamp(scale, 1, 32));
      panX = (image.width-left-x)*wheelZoom.value/2;
      panY = (image.height-top-y)*wheelZoom.value/2;
      syncZoom();
    },
    applyBB(spec, atlas) {
      if (!root.classList.contains('is-bb') || reading || saving || activeStroke) throw Error('bbChanged');
      const before = snapshot();
      bbSpec = spec;
      image = atlas;
      setSelection(null);
      keyboardAnchor = null;
      panX = panY = 0;
      zoom.value = 'fit';
      commit(before);
      syncZoom();
    },
    getSkinModel() { return skinModel; },
    getCanvasName() { return name; },
    setSkinModel(model) {
      if (root.hidden || reading || saving || image.width !== 64 || ![32, 64].includes(image.height)) return;
      finishStroke();
      const before = snapshot();
      if (window.BurnStudioTexGenRig.get(skinModel)) return;
      skinModel = model === 'slim' && image.height === 64 ? 'slim' : 'classic';
      commit(before);
    },
    getGuiLayoutId() { return guiLayoutId; },
    applyAiTexture(next, model = null, layoutId = null) {
      if (root.hidden || reading || saving || !validSize(next.width) || !validSize(next.height)) return false;
      finishStroke();
      const before = snapshot();
      image = next;
      skinModel = model;
      guiLayoutId = layoutId;
      if (layoutId) {
        zoom.value = 'fit';
        panX = panY = 0;
      }
      keyboardAnchor = null;
      setSelection(null);
      setStatus('');
      commit(before);
      if (layoutId) syncZoom();
      canvas.focus({ preventScroll: true });
      return true;
    },
    reportProjectError: key => setStatus(key, true),
    flush() {
      if (reading || saving) return Promise.resolve(false);
      finishStroke();
      return persist();
    },
    unload() {
      bbSpec = null;
      root.classList.remove('bb-model', 'bb-animation', 'bb-display');
      clearTimeout(viewSaveTimer);
      saveProject = null;
      grid.hidden = true;
      gridToggle.setAttribute('aria-pressed', 'false');
      window.BurnStudioTexGenAI?.closeProject();
      window.dispatchEvent(new CustomEvent('texgen:unload'));
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && saveProject && !root.hidden) window.BurnStudioTexGen.flush();
  });
})();
