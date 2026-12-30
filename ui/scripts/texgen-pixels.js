/* Pixel operations shared by TexGen tools and previews. */
(function () {
  'use strict';

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const contains = (rect, x, y) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom &&
    (!rect.mask || rect.mask[y * rect.width + x] === 1);
  const bounds = ([x, y], [endX, endY]) => ({
    left: Math.min(x, endX), right: Math.max(x, endX),
    top: Math.min(y, endY), bottom: Math.max(y, endY)
  });
  const fullBounds = ({ width, height }) => ({ left: 0, right: width - 1, top: 0, bottom: height - 1 });

  function forPixels(width, rect, visit) {
    for (let y = rect.top; y <= rect.bottom; y++) {
      for (let x = rect.left; x <= rect.right; x++) {
        if (contains(rect, x, y)) visit((y * width + x) * 4, x, y);
      }
    }
  }

  function clearPixels(image, rect) {
    forPixels(image.width, rect, i => image.data.fill(0, i, i + 4));
  }

  function blend(data, dst, r, g, b, opacity) {
    if (!opacity) return;
    const background = data[dst + 3] / 255 * (1 - opacity);
    const alpha = opacity + background;
    data[dst] = (r * opacity + data[dst] * background) / alpha;
    data[dst + 1] = (g * opacity + data[dst + 1] * background) / alpha;
    data[dst + 2] = (b * opacity + data[dst + 2] * background) / alpha;
    data[dst + 3] = 255 * alpha;
  }

  function selectionFromMask(image, mask) {
    const { width, height } = image;
    const rect = { left: width, top: height, right: -1, bottom: -1, width, mask };
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const x = i % width, y = Math.floor(i / width);
      rect.left = Math.min(rect.left, x);
      rect.right = Math.max(rect.right, x);
      rect.top = Math.min(rect.top, y);
      rect.bottom = Math.max(rect.bottom, y);
    }
    return rect.right < 0 ? null : rect;
  }

  function combineSelection(image, original, area, operation) {
    const mask = new Uint8Array(image.width * image.height);
    if (original && operation !== 'replace') forPixels(image.width, original, i => { mask[i / 4] = 1; });
    if (area) forPixels(image.width, area, i => { mask[i / 4] = operation === 'subtract' ? 0 : 1; });
    return selectionFromMask(image, mask);
  }

  function rotatePixels(image, original, rect, angleRad) {
    const { data, width, height } = image;
    data.set(original);
    if (!rect || Math.abs(angleRad) < 0.001) return rect;
    clearPixels(image, rect);
    const cx = (rect.left + rect.right + 1) / 2;
    const cy = (rect.top + rect.bottom + 1) / 2;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const corners = [
      [rect.left, rect.top], [rect.right + 1, rect.top],
      [rect.left, rect.bottom + 1], [rect.right + 1, rect.bottom + 1]
    ].map(([px, py]) => {
      const dx = px - cx, dy = py - cy;
      return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
    });
    const minX = clamp(Math.floor(Math.min(...corners.map(c => c[0]))), 0, width - 1);
    const maxX = clamp(Math.ceil(Math.max(...corners.map(c => c[0]))), 0, width - 1);
    const minY = clamp(Math.floor(Math.min(...corners.map(c => c[1]))), 0, height - 1);
    const maxY = clamp(Math.ceil(Math.max(...corners.map(c => c[1]))), 0, height - 1);
    const mask = new Uint8Array(width * height);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const col = Math.floor(cx + dx * cos + dy * sin);
        const row = Math.floor(cy - dx * sin + dy * cos);
        if (!contains(rect, col, row)) continue;
        const i = (y * width + x) * 4;
        const j = (row * width + col) * 4;
        mask[y * width + x] = 1;
        blend(data, i, original[j], original[j + 1], original[j + 2], original[j + 3] / 255);
      }
    }
    return selectionFromMask(image, mask);
  }

  function matchColor(image, x, y, tolerance, contiguous, diagonal, limit = fullBounds(image)) {
    const { width, height, data } = image;
    const mask = new Uint8Array(width * height);
    const start = y * width + x;
    const alpha = data[start * 4 + 3];
    function matches(col, row) {
      const i = (row * width + col) * 4;
      if (Math.abs(data[i + 3] - alpha) > tolerance) return false;
      if (!alpha && !data[i + 3]) return true;
      for (let c = 0; c < 3; c++) {
        if (Math.abs(data[i + c] - data[start * 4 + c]) > tolerance) return false;
      }
      return true;
    }
    if (!contiguous) {
      forPixels(width, limit, (i, col, row) => { mask[i / 4] = Number(matches(col, row)); });
      return selectionFromMask(image, mask);
    }
    if (!contains(limit, x, y)) return null;
    const queue = [start];
    mask[start] = 1;
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const col = queue[cursor] % width, row = Math.floor(queue[cursor] / width);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!diagonal && dx && dy) continue;
          const cx = col + dx, cy = row + dy, next = cy * width + cx;
          if (cx < 0 || cx >= width || cy < 0 || cy >= height || mask[next] ||
              !contains(limit, cx, cy) || !matches(cx, cy)) continue;
          mask[next] = 1;
          queue.push(next);
        }
      }
    }
    return selectionFromMask(image, mask);
  }

  function transformPixels(image, original, rect, dest) {
    const { data, width } = image;
    data.set(original);
    if (rect.left === dest.left && rect.right === dest.right && rect.top === dest.top && rect.bottom === dest.bottom) return rect;
    clearPixels(image, rect);
    const sx = (rect.right - rect.left + 1) / (dest.right - dest.left + 1);
    const sy = (rect.bottom - rect.top + 1) / (dest.bottom - dest.top + 1);
    const mask = new Uint8Array(width * image.height);
    forPixels(width, dest, (i, x, y) => {
      const col = rect.left + Math.floor((x - dest.left + 0.5) * sx);
      const row = rect.top + Math.floor((y - dest.top + 0.5) * sy);
      if (!contains(rect, col, row)) return;
      const j = (row * width + col) * 4;
      mask[i / 4] = 1;
      blend(data, i, original[j], original[j + 1], original[j + 2], original[j + 3] / 255);
    });
    return selectionFromMask(image, mask);
  }

  function rotatePixels(image, original, rect, angleRad) {
    const { data, width, height } = image;
    data.set(original);
    if (!rect || Math.abs(angleRad) < 0.001) return rect;
    clearPixels(image, rect);
    const cx = (rect.left + rect.right + 1) / 2;
    const cy = (rect.top + rect.bottom + 1) / 2;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const corners = [
      [rect.left, rect.top], [rect.right + 1, rect.top],
      [rect.left, rect.bottom + 1], [rect.right + 1, rect.bottom + 1]
    ].map(([px, py]) => {
      const dx = px - cx, dy = py - cy;
      return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
    });
    const minX = clamp(Math.floor(Math.min(...corners.map(c => c[0]))), 0, width - 1);
    const maxX = clamp(Math.ceil(Math.max(...corners.map(c => c[0]))), 0, width - 1);
    const minY = clamp(Math.floor(Math.min(...corners.map(c => c[1]))), 0, height - 1);
    const maxY = clamp(Math.ceil(Math.max(...corners.map(c => c[1]))), 0, height - 1);
    const mask = new Uint8Array(width * height);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const col = Math.floor(cx + dx * cos + dy * sin);
        const row = Math.floor(cy - dx * sin + dy * cos);
        if (!contains(rect, col, row)) continue;
        const i = (y * width + x) * 4;
        const j = (row * width + col) * 4;
        mask[y * width + x] = 1;
        blend(data, i, original[j], original[j + 1], original[j + 2], original[j + 3] / 255);
      }
    }
    return selectionFromMask(image, mask);
  }

  function selectionPath(width, rect) {
    let path = '';
    forPixels(width, rect, (_, x, y) => {
      if (!contains(rect, x, y - 1)) path += `M${x} ${y}h1`;
      if (!contains(rect, x, y + 1)) path += `M${x} ${y + 1}h1`;
      if (!contains(rect, x - 1, y)) path += `M${x} ${y}v1`;
      if (!contains(rect, x + 1, y)) path += `M${x + 1} ${y}v1`;
    });
    return path;
  }

  function blurPixel(image, original, x, y, radius, strength) {
    const { width, height, data } = image;
    const dest = (y * width + x) * 4;
    const rect = {
      left: Math.max(0, x - radius), right: Math.min(width - 1, x + radius),
      top: Math.max(0, y - radius), bottom: Math.min(height - 1, y + radius)
    };
    const rgbSum = [0, 0, 0];
    let alphaSum = 0;
    forPixels(width, rect, i => {
      const alpha = original[i + 3];
      alphaSum += alpha;
      for (let c = 0; c < 3; c++) rgbSum[c] += original[i + c] * alpha;
    });
    const count = (rect.right - rect.left + 1) * (rect.bottom - rect.top + 1);
    const originalWeight = original[dest + 3] * (1 - strength);
    const alpha = originalWeight + alphaSum / count * strength;
    for (let c = 0; c < 3; c++) {
      const mixed = original[dest + c] * originalWeight + rgbSum[c] / count * strength;
      data[dest + c] = alpha >= 0.5 ? mixed / alpha : 0;
    }
    data[dest + 3] = alpha;
  }

  const bayer = [[0, 2], [3, 1]];
  function bayerIndex(x, y, size) {
    let index = 0;
    for (let bit = 1; bit < size; bit *= 2) {
      index = index * 4 + bayer[Number(Boolean(y & bit))][Number(Boolean(x & bit))];
    }
    return (index + 0.5) / (size * size);
  }

  function fillGradient(image, rect, [x, y], [endX, endY], start, end, type, matrix, opacity) {
    const dx = endX - x, dy = endY - y;
    const lengthSq = dx * dx + dy * dy;
    if (!lengthSq) return;
    const radial = type === 'radial';
    const length = Math.sqrt(lengthSq);
    forPixels(image.width, rect, (i, col, row) => {
      const dot = (col - x) * dx + (row - y) * dy;
      const value = radial ? Math.hypot(col - x, row - y) / length : dot / lengthSq;
      const ratio = matrix ? Number(value >= bayerIndex(col, row, matrix)) : clamp(value, 0, 1);
      const [r, g, b] = start.map((channel, c) => channel + (end[c] - channel) * ratio);
      blend(image.data, i, r, g, b, opacity);
    });
  }

  function adjustColors(image, rect, { saturation, brightness, contrast, invert }) {
    const next = new ImageData(image.data.slice(), image.width, image.height);
    const sat = 1 + saturation / 100;
    const light = brightness * 255 / 100;
    const tone = 1 + contrast / 100;
    const data = next.data;
    forPixels(image.width, rect, i => {
      if (!data[i + 3]) return;
      const luma = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      for (let c = 0; c < 3; c++) {
        const chroma = luma + (data[i + c] - luma) * sat;
        const value = (chroma - 127.5) * tone + 127.5 + light;
        data[i + c] = invert ? 255 - value : value;
      }
    });
    return next;
  }

  window.BurnStudioTexGenPixels = {
    clamp, rgb, contains, bounds, fullBounds, forPixels, clearPixels, blend,
    combineSelection, matchColor, transformPixels, rotatePixels, selectionPath, blurPixel, fillGradient, adjustColors
  };
})();
