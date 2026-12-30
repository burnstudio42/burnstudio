/* 3D viewport guides, selection outlines, Export Camera wireframe, and Move/Rotate/Scale gizmos.
   This overlay canvas is never exported in PNG. */
(function () {
  'use strict';

  const tau = 2 * Math.PI;
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scale3 = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
  function norm3(v) {
    const m = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / m, v[1] / m, v[2] / m];
  }

  const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
  const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
  const len2 = v => Math.hypot(v[0], v[1]);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function boundary(points) {
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    function half(vertices) {
      const path = [];
      for (const point of vertices) {
        while (path.length > 1 && cross2(sub2(path.at(-1), path.at(-2)), sub2(point, path.at(-1))) <= 0) {
          path.pop();
        }
        path.push(point);
      }
      return path.slice(0, -1);
    }
    return half(sorted).concat(half(sorted.reverse()));
  }

  function distanceToSegment(point, a, b) {
    const dir = sub2(b, a);
    const off = sub2(point, a);
    const sz = dot2(dir, dir);
    const t = sz ? clamp(dot2(off, dir) / sz, 0, 1) : 0;
    return Math.hypot(off[0] - t * dir[0], off[1] - t * dir[1]);
  }

  function pointInPolygon(pt, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi || 1e-9) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function closestParamOnAxis(ray, axisOrigin, axisDir) {
    const w0 = sub3(ray.origin, axisOrigin);
    const b = dot3(ray.dir, axisDir);
    const d = dot3(ray.dir, w0);
    const e = dot3(axisDir, w0);
    const denom = 1 - b * b;
    if (Math.abs(denom) < 1e-4) return 0;
    return (e - b * d) / denom;
  }

  function rayPlaneHit(ray, planeOrigin, planeNormal) {
    const denom = dot3(ray.dir, planeNormal);
    if (Math.abs(denom) < 1e-4) return null;
    const t = dot3(sub3(planeOrigin, ray.origin), planeNormal) / denom;
    if (t < 0) return null;
    return add3(ray.origin, scale3(ray.dir, t));
  }

  function drawFloorGrid(ctx, camera, ratio, style, areaRadius = 12) {
    const blockSize = 16;
    const radius = Math.max(4, Math.min(64, Number(areaRadius) || 12));
    const extent = radius * blockSize;
    const step = blockSize;
    ctx.save();
    ctx.lineCap = 'butt';
    for (let v = -extent; v <= extent; v += step) {
      const major = v % (blockSize * 4) === 0;
      const border = Math.abs(v) === extent;
      const isZAxis = v === 0;
      const isXAxis = v === 0;

      const xSeg = camera.projectSegment([-extent, 0, v], [extent, 0, v]);
      if (xSeg) {
        ctx.beginPath();
        ctx.moveTo(xSeg[0][0], xSeg[0][1]);
        ctx.lineTo(xSeg[1][0], xSeg[1][1]);
        ctx.strokeStyle = isZAxis
          ? 'rgba(255, 130, 131, 0.48)'
          : border ? 'rgba(245, 244, 242, 0.22)' : major ? 'rgba(245, 244, 242, 0.12)' : 'rgba(245, 244, 242, 0.045)';
        ctx.lineWidth = (isZAxis ? 1.5 : 1) * ratio;
        ctx.stroke();
      }

      const zSeg = camera.projectSegment([v, 0, -extent], [v, 0, extent]);
      if (zSeg) {
        ctx.beginPath();
        ctx.moveTo(zSeg[0][0], zSeg[0][1]);
        ctx.lineTo(zSeg[1][0], zSeg[1][1]);
        ctx.strokeStyle = isXAxis
          ? 'rgba(134, 186, 252, 0.48)'
          : border ? 'rgba(245, 244, 242, 0.22)' : major ? 'rgba(245, 244, 242, 0.12)' : 'rgba(245, 244, 242, 0.045)';
        ctx.lineWidth = (isXAxis ? 1.5 : 1) * ratio;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawExportCameraRig(ctx, viewCamera, exportCam, width, height, ratio, style) {
    const cam = window.BurnStudioSceneRenderer.createCamera(exportCam, width, height);
    const frustumDepth = 5.5;
    const tanH = Math.tan((cam.fov || 36) * 0.5 * Math.PI / 180);
    const halfH = cam.ortho ? 2.4 : (frustumDepth * tanH);
    const halfW = halfH * (width / height);
    const center = add3(cam.eye, scale3(cam.forward, frustumDepth));
    const dx = scale3(cam.right, halfW);
    const dy = scale3(cam.up, halfH);

    const tl = add3(sub3(center, dx), dy);
    const tr = add3(add3(center, dx), dy);
    const br = add3(add3(center, dx), scale3(dy, -1));
    const bl = add3(sub3(center, dx), scale3(dy, -1));

    const upApex = add3(center, scale3(cam.up, halfH * 1.42));
    const upLeft = add3(sub3(center, scale3(cam.right, halfW * 0.32)), scale3(cam.up, halfH * 1.08));
    const upRight = add3(add3(center, scale3(cam.right, halfW * 0.32)), scale3(cam.up, halfH * 1.08));

    const amber = style.getPropertyValue('--color-slot-02').trim() || '#FDAF4B';

    function drawSeg3(a, b, color, lw, dashed = false) {
      const seg = viewCamera.projectSegment(a, b);
      if (!seg) return;
      ctx.save();
      if (dashed) ctx.setLineDash([4 * ratio, 4 * ratio]);
      ctx.beginPath();
      ctx.moveTo(seg[0][0], seg[0][1]);
      ctx.lineTo(seg[1][0], seg[1][1]);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw * ratio;
      ctx.stroke();
      ctx.restore();
    }

    // Sightline to target
    drawSeg3(cam.eye, cam.target, 'rgba(253, 175, 75, 0.25)', 1, true);
    // Frustum pyramid
    [tl, tr, br, bl].forEach(c => drawSeg3(cam.eye, c, 'rgba(253, 175, 75, 0.72)', 1.25));
    drawSeg3(tl, tr, amber, 1.5);
    drawSeg3(tr, br, amber, 1.5);
    drawSeg3(br, bl, amber, 1.5);
    drawSeg3(bl, tl, amber, 1.5);
    // Top orientation triangle (Blender camera style)
    drawSeg3(upLeft, upRight, amber, 1.25);
    drawSeg3(upRight, upApex, amber, 1.25);
    drawSeg3(upApex, upLeft, amber, 1.25);

    const eyePt = viewCamera.project(cam.eye);
    if (eyePt) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(eyePt[0], eyePt[1], 3.5 * ratio, 0, tau);
      ctx.fillStyle = amber;
      ctx.fill();
      ctx.font = `700 ${10 * ratio}px ${style.fontFamily}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.strokeStyle = style.getPropertyValue('--color-canvas').trim() || '#050505';
      ctx.lineWidth = 3 * ratio;
      ctx.strokeText('CAM', eyePt[0] + 7 * ratio, eyePt[1]);
      ctx.fillStyle = amber;
      ctx.fillText('CAM', eyePt[0] + 7 * ratio, eyePt[1]);
      ctx.restore();
    }
  }

  function drawCameraViewfinder(ctx, width, height, ratio, style) {
    const pad = 18 * ratio;
    const arm = 24 * ratio;
    const strokeColor = 'rgba(245, 244, 242, 0.55)';
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.5 * ratio;
    const corners = [
      [pad, pad, 1, 1],
      [width - pad, pad, -1, 1],
      [width - pad, height - pad, -1, -1],
      [pad, height - pad, 1, -1]
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * arm);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(canvas, state) {
    const { view, selectedViews = [], hoveredPartView, model, mode, hoveredHandle, viewMode, exportCam, dragLabel, dragPoint } = state;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const ratio = rect.width > 0 ? canvas.width / rect.width : 1;
    const style = getComputedStyle(canvas);
    const bgColor = style.getPropertyValue('--color-canvas').trim() || '#050505';
    const colors = ['x', 'y', 'z'].map(axis => style.getPropertyValue(`--color-scene-axis-${axis}`).trim());
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!model || !Number.isFinite(ratio)) return [];

    const camera = model.camera;

    if (viewMode === '3d') {
      if (exportCam) {
        drawExportCameraRig(ctx, camera, exportCam, canvas.width, canvas.height, ratio, style);
      }
    } else {
      drawCameraViewfinder(ctx, canvas.width, canvas.height, ratio, style);
    }

    function path(points, closed = false) {
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      if (closed) ctx.closePath();
    }

    function strokeOutline(points, color, closed, lw = 1.5) {
      if (points.length < 2) return;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      path(points, closed);
      ctx.strokeStyle = bgColor;
      ctx.lineWidth = (lw + 2.5) * ratio;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw * ratio;
      ctx.stroke();
      ctx.restore();
    }

    function drawBoxEdges(edges, color, lw = 1.5, dash = null, alpha = 1) {
      if (!edges?.length) return;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha;
      const trace = () => {
        ctx.beginPath();
        for (const [a, b] of edges) {
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
        }
      };
      if (dash) {
        ctx.setLineDash(dash.map(v => v * ratio));
      } else {
        trace();
        ctx.strokeStyle = bgColor;
        ctx.lineWidth = (lw + 2.5) * ratio;
        ctx.stroke();
      }
      trace();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw * ratio;
      ctx.stroke();
      ctx.restore();
    }

    // Subtle hover outline on non-selected part
    if (hoveredPartView && !selectedViews.includes(hoveredPartView)) {
      if (hoveredPartView.boxEdges?.length) {
        drawBoxEdges(hoveredPartView.boxEdges, 'rgba(245, 244, 242, 0.55)', 1.25, [4, 4]);
      } else if (hoveredPartView.outline?.length > 2) {
        ctx.save();
        ctx.setLineDash([4 * ratio, 4 * ratio]);
        path(boundary(hoveredPartView.outline), true);
        ctx.strokeStyle = 'rgba(245, 244, 242, 0.5)';
        ctx.lineWidth = 1.25 * ratio;
        ctx.stroke();
        ctx.restore();
      }
    }

    const accentColor = style.getPropertyValue('--color-slot-01').trim();
    if (state.blockEdit) {
      const color = state.removeBlock ? style.getPropertyValue('--color-danger').trim() : accentColor;
      const edges = state.blockGuide ?? [];
      drawBoxEdges(edges, color, state.removeBlock ? 1.15 : 1.5, state.removeBlock ? [4, 3] : null, state.removeBlock ? 0.65 : 1);
      if (edges.length && Array.isArray(state.hoveredCell)) {
        const xs = edges.flatMap(e => [e[0][0], e[1][0]]);
        const ys = edges.flatMap(e => [e[0][1], e[1][1]]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const topY = Math.min(...ys) - 10 * ratio;
        const text = `X ${state.hoveredCell[0]}  Y ${state.hoveredCell[1]}  Z ${state.hoveredCell[2]}`;
        ctx.save();
        ctx.font = `600 ${Math.round(11 * ratio)}px ${style.getPropertyValue('--font-mono') || 'monospace'}`;
        const padX = 7 * ratio;
        const h = 20 * ratio;
        const w = ctx.measureText(text).width + padX * 2;
        const rx = clamp(cx - w / 2, 8 * ratio, canvas.width - w - 8 * ratio);
        const ry = Math.max(8 * ratio, topY - h);
        ctx.fillStyle = 'rgba(22, 22, 23, 0.88)';
        ctx.strokeStyle = color;
        ctx.lineWidth = ratio;
        ctx.fillRect(rx, ry, w, h);
        ctx.strokeRect(rx, ry, w, h);
        ctx.fillStyle = '#F5F4F2';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, rx + w / 2, ry + h / 2);
        ctx.restore();
      }
      return [];
    }
    for (const selView of selectedViews) {
      if (selView?.boxEdges?.length) {
        drawBoxEdges(selView.boxEdges, accentColor, 1.5);
      } else if (selView?.outline?.length > 2) {
        strokeOutline(boundary(selView.outline), accentColor, true, 1.5);
      }
    }

    if (!view || mode === 'frame' || !view.pivot) return [];

    const pivot3D = view.pivot3D;
    const [px, py] = view.pivot;
    const handles = [];
    const axisNames = ['X', 'Y', 'Z'];

    if (mode === 'position') {
      const worldLen = camera.worldSizeAt(pivot3D, 54 * ratio);
      const axes3D = view.localAxes;

      // Planar handles (XY, XZ, YZ)
      const planes = [
        { indices: [0, 1], color: colors[2], label: 'XY' },
        { indices: [0, 2], color: colors[1], label: 'XZ' },
        { indices: [1, 2], color: colors[0], label: 'YZ' }
      ];
      for (const pInfo of planes) {
        const [ia, ib] = pInfo.indices;
        const axA = axes3D[ia], axB = axes3D[ib];
        const minF = 0.24 * worldLen, maxF = 0.44 * worldLen;
        const c00 = add3(pivot3D, add3(scale3(axA, minF), scale3(axB, minF)));
        const c10 = add3(pivot3D, add3(scale3(axA, maxF), scale3(axB, minF)));
        const c11 = add3(pivot3D, add3(scale3(axA, maxF), scale3(axB, maxF)));
        const c01 = add3(pivot3D, add3(scale3(axA, minF), scale3(axB, maxF)));
        const poly = [c00, c10, c11, c01].map(pt => camera.project(pt));
        const normal = norm3(cross3(axA, axB));
        if (poly.every(Boolean) && Math.abs(dot3(camera.unprojectRay(px, py).dir, normal)) >= 0.06) {
          const handleIdx = 10 + ia * 3 + ib;
          const isHover = hoveredHandle === handleIdx;
          ctx.save();
          path(poly, true);
          ctx.fillStyle = pInfo.color;
          ctx.globalAlpha = isHover ? 0.45 : 0.16;
          ctx.fill();
          ctx.globalAlpha = isHover ? 1 : 0.7;
          ctx.strokeStyle = pInfo.color;
          ctx.lineWidth = (isHover ? 2 : 1.2) * ratio;
          ctx.stroke();
          ctx.restore();
          handles.push({
            id: handleIdx,
            kind: 'plane',
            indices: [ia, ib],
            axes: [axA, axB],
            normal,
            pivot3D,
            polygon: poly,
            camera
          });
        }
      }

      // Axis arrows
      axes3D.forEach((axis, index) => {
        const start3D = add3(pivot3D, scale3(axis, worldLen * 0.16));
        const end3D = add3(pivot3D, scale3(axis, worldLen));
        const pStart = camera.project(start3D);
        const pEnd = camera.project(end3D);
        if (!pStart || !pEnd) return;
        const dir2 = sub2(pEnd, pStart);
        const visLen = len2(dir2);
        if (visLen < 5 * ratio) return;
        const unit2 = [dir2[0] / visLen, dir2[1] / visLen];
        const color = hoveredHandle === index ? '#F5F4F2' : colors[index];
        const tip = 7 * ratio;

        strokeOutline([pStart, pEnd], color, false, hoveredHandle === index ? 2.4 : 1.75);
        const arrowPoly = [
          pEnd,
          [pEnd[0] - tip * unit2[0] - tip * 0.55 * unit2[1], pEnd[1] - tip * unit2[1] + tip * 0.55 * unit2[0]],
          [pEnd[0] - tip * unit2[0] + tip * 0.55 * unit2[1], pEnd[1] - tip * unit2[1] - tip * 0.55 * unit2[0]]
        ];
        path(arrowPoly, true);
        ctx.fillStyle = color;
        ctx.fill();

        ctx.save();
        ctx.font = `700 ${11 * ratio}px ${style.fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.strokeStyle = bgColor;
        ctx.lineWidth = 3 * ratio;
        const lx = pEnd[0] + unit2[0] * 11 * ratio;
        const ly = pEnd[1] + unit2[1] * 11 * ratio;
        ctx.strokeText(axisNames[index], lx, ly);
        ctx.fillStyle = color;
        ctx.fillText(axisNames[index], lx, ly);
        ctx.restore();

        handles.push({
          id: index,
          kind: 'axis',
          index,
          axis,
          pivot3D,
          points: [pStart, pEnd],
          camera
        });
      });
    } else if (mode === 'rotation') {
      const toCam = norm3(sub3(camera.eye, pivot3D));
      view.localAxes.forEach((axis, index) => {
        const radiusWorld = camera.worldSizeAt(pivot3D, (38 + index * 7) * ratio);
        const side = norm3(cross3(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
        const upper = norm3(cross3(axis, side));
        const steps = 64;
        const ring3D = [];
        const ring2D = [];
        for (let i = 0; i <= steps; i++) {
          const a = i * tau / steps;
          const pt3 = add3(pivot3D, add3(scale3(side, Math.cos(a) * radiusWorld), scale3(upper, Math.sin(a) * radiusWorld)));
          ring3D.push(pt3);
          ring2D.push(camera.project(pt3));
        }

        const isHover = hoveredHandle === index;
        const color = isHover ? '#F5F4F2' : colors[index];

        // Draw back half first (dimmed), then front half (crisp)
        for (const frontPass of [false, true]) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = color;
          ctx.lineWidth = (frontPass ? (isHover ? 2.8 : 2.0) : 1.1) * ratio;
          ctx.globalAlpha = frontPass ? 1 : 0.25;
          if (!frontPass) ctx.setLineDash([3 * ratio, 3 * ratio]);
          ctx.beginPath();
          let drawing = false;
          for (let i = 0; i < steps; i++) {
            const p0 = ring2D[i], p1 = ring2D[i + 1];
            if (!p0 || !p1) { drawing = false; continue; }
            const mid3 = scale3(add3(ring3D[i], ring3D[i + 1]), 0.5);
            const isFront = dot3(sub3(mid3, pivot3D), toCam) >= -0.05 * radiusWorld;
            if (isFront !== frontPass) { drawing = false; continue; }
            if (!drawing) { ctx.moveTo(p0[0], p0[1]); drawing = true; }
            ctx.lineTo(p1[0], p1[1]);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Find best front point for axis label
        let bestIdx = 0;
        let bestScore = -Infinity;
        for (let i = 0; i < steps; i++) {
          if (!ring2D[i]) continue;
          const dir = sub3(ring3D[i], pivot3D);
          const frontScore = dot3(dir, toCam) - Math.abs(dot3(dir, camera.up)) * 0.2 + dot3(dir, camera.right) * 0.3;
          if (frontScore > bestScore) { bestScore = frontScore; bestIdx = i; }
        }
        const labelPt = ring2D[bestIdx];
        if (labelPt) {
          ctx.save();
          ctx.font = `700 ${11 * ratio}px ${style.fontFamily}`;
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          ctx.strokeStyle = bgColor;
          ctx.lineWidth = 3 * ratio;
          ctx.strokeText(axisNames[index], labelPt[0] + 7 * ratio, labelPt[1] - 7 * ratio);
          ctx.fillStyle = color;
          ctx.fillText(axisNames[index], labelPt[0] + 7 * ratio, labelPt[1] - 7 * ratio);
          ctx.restore();
        }

        const validPoints = ring2D.filter(Boolean);
        if (validPoints.length > 2) {
          handles.push({
            id: index,
            kind: 'rotate',
            index,
            axis,
            side,
            upper,
            radiusWorld,
            pivot3D,
            points: validPoints,
            ring3D,
            ring2D,
            camera
          });
        }
      });
    } else if (mode === 'scale') {
      const worldLen = camera.worldSizeAt(pivot3D, 50 * ratio);
      view.localAxes.forEach((axis, index) => {
        const start3D = add3(pivot3D, scale3(axis, worldLen * 0.22));
        const end3D = add3(pivot3D, scale3(axis, worldLen));
        const pStart = camera.project(start3D);
        const pEnd = camera.project(end3D);
        if (!pStart || !pEnd) return;
        const dir2 = sub2(pEnd, pStart);
        const visLen = len2(dir2);
        if (visLen < 5 * ratio) return;
        const unit2 = [dir2[0] / visLen, dir2[1] / visLen];
        const isHover = hoveredHandle === index;
        const color = isHover ? '#F5F4F2' : colors[index];

        strokeOutline([pStart, pEnd], color, false, isHover ? 2.4 : 1.75);
        const boxSize = (isHover ? 5.5 : 4.5) * ratio;
        ctx.save();
        ctx.fillStyle = color;
        ctx.strokeStyle = bgColor;
        ctx.lineWidth = 1.5 * ratio;
        ctx.fillRect(pEnd[0] - boxSize, pEnd[1] - boxSize, boxSize * 2, boxSize * 2);
        ctx.strokeRect(pEnd[0] - boxSize, pEnd[1] - boxSize, boxSize * 2, boxSize * 2);

        ctx.font = `700 ${11 * ratio}px ${style.fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.strokeStyle = bgColor;
        ctx.lineWidth = 3 * ratio;
        const lx = pEnd[0] + unit2[0] * 12 * ratio;
        const ly = pEnd[1] + unit2[1] * 12 * ratio;
        ctx.strokeText(axisNames[index], lx, ly);
        ctx.fillStyle = color;
        ctx.fillText(axisNames[index], lx, ly);
        ctx.restore();

        handles.push({
          id: index,
          kind: 'scaleAxis',
          index,
          axis,
          worldLen,
          pivot3D,
          points: [pStart, pEnd],
          camera
        });
      });

      // Center uniform scale ring
      const uniRadius = 15 * ratio;
      const uniHover = hoveredHandle === 99;
      const uniColor = uniHover ? '#FDAF4B' : '#F5F4F2';
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, uniRadius, 0, tau);
      ctx.strokeStyle = bgColor;
      ctx.lineWidth = 3.5 * ratio;
      ctx.stroke();
      ctx.strokeStyle = uniColor;
      ctx.lineWidth = (uniHover ? 2.2 : 1.5) * ratio;
      ctx.stroke();
      ctx.restore();

      const uniPts = Array.from({ length: 25 }, (_, i) => {
        const a = i * tau / 24;
        return [px + Math.cos(a) * uniRadius, py + Math.sin(a) * uniRadius];
      });
      handles.push({
        id: 99,
        kind: 'scaleUniform',
        index: -1,
        origin: [px, py],
        radiusPx: uniRadius,
        points: uniPts,
        camera
      });
    }

    // Center pivot dot
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 3.2 * ratio, 0, tau);
    ctx.fillStyle = '#F5F4F2';
    ctx.fill();
    ctx.strokeStyle = bgColor;
    ctx.lineWidth = 1.2 * ratio;
    ctx.stroke();
    ctx.restore();

    // Live drag numeric pill
    if (dragLabel && dragPoint) {
      ctx.save();
      ctx.font = `700 ${12 * ratio}px ${style.fontFamily}`;
      const padX = 8 * ratio;
      const metrics = ctx.measureText(dragLabel);
      const boxW = metrics.width + padX * 2;
      const boxH = 22 * ratio;
      const bx = clamp(dragPoint[0] + 16 * ratio, 8 * ratio, canvas.width - boxW - 8 * ratio);
      const by = clamp(dragPoint[1] - 28 * ratio, 8 * ratio, canvas.height - boxH - 8 * ratio);
      ctx.fillStyle = '#0C0C0E';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = style.getPropertyValue('--color-slot-01').trim() || '#F57C4C';
      ctx.lineWidth = 1 * ratio;
      ctx.strokeRect(bx, by, boxW, boxH);
      ctx.fillStyle = '#F5F4F2';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(dragLabel, bx + padX, by + boxH / 2 + 0.5 * ratio);
      ctx.restore();
    }

    return handles;
  }

  function hit(handles, point, radius) {
    let best;
    for (const handle of handles) {
      if (handle.kind === 'plane') {
        if (pointInPolygon(point, handle.polygon)) {
          return { ...handle, distance: 0 };
        }
        continue;
      }
      const pts = handle.kind === 'rotate' ? handle.ring2D : handle.points;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        if (!a || !b) continue;
        const distance = distanceToSegment(point, a, b);
        if (distance > radius || (best && distance >= best.distance)) continue;
        const d2 = sub2(b, a);
        const l2 = len2(d2) || 1;
        best = {
          ...handle,
          segIndex: i - 1,
          distance,
          tangent: [d2[0] / l2, d2[1] / l2]
        };
      }
    }
    return best;
  }

  function beginTransform(handle, start, moveUnit = 1) {
    const cam = handle.camera;
    const startRay = cam.unprojectRay(start[0], start[1]);
    const displayMove = value => Number((value / moveUnit).toFixed(2));

    if (handle.kind === 'axis') {
      const t0 = closestParamOnAxis(startRay, handle.pivot3D, handle.axis);
      return (point, step) => {
        const ray = cam.unprojectRay(point[0], point[1]);
        const t1 = closestParamOnAxis(ray, handle.pivot3D, handle.axis);
        const delta = Math.round((t1 - t0) / step) * step;
        return { delta, label: `${delta > 0 ? '+' : ''}${displayMove(delta)}` };
      };
    }

    if (handle.kind === 'plane') {
      const hit0 = rayPlaneHit(startRay, handle.pivot3D, handle.normal);
      const [axA, axB] = handle.axes;
      let previous = { values: [0, 0], label: '' };
      return (point, step) => {
        const ray = cam.unprojectRay(point[0], point[1]);
        if (Math.abs(dot3(ray.dir, handle.normal)) < 0.02) return previous;
        const hit1 = rayPlaneHit(ray, handle.pivot3D, handle.normal);
        if (!hit0 || !hit1) return previous;
        const delta = sub3(hit1, hit0);
        const va = Math.round(dot3(delta, axA) / step) * step;
        const vb = Math.round(dot3(delta, axB) / step) * step;
        previous = { values: [va, vb], label: `${displayMove(va)}, ${displayMove(vb)}` };
        return previous;
      };
    }

    if (handle.kind === 'rotate') {
      const hit0 = rayPlaneHit(startRay, handle.pivot3D, handle.axis);
      const edgeOn = Math.abs(dot3(startRay.dir, handle.axis)) < 0.16 || !hit0;
      const angleOnPlane = pt => {
        const rel = sub3(pt, handle.pivot3D);
        return Math.atan2(dot3(rel, handle.upper), dot3(rel, handle.side));
      };
      let prevAngle = hit0 ? angleOnPlane(hit0) : 0;
      let accum = 0;

      let screenTangent = handle.tangent || [1, 0];
      if (edgeOn && handle.ring3D && handle.segIndex != null) {
        const p3 = handle.ring3D[handle.segIndex];
        const rel = norm3(sub3(p3, handle.pivot3D));
        const tang3 = cross3(handle.axis, rel);
        const pA = cam.project(p3);
        const pB = cam.project(add3(p3, scale3(tang3, handle.radiusWorld * 0.25)));
        if (pA && pB && len2(sub2(pB, pA)) > 0.5) {
          const d = sub2(pB, pA);
          const l = len2(d);
          screenTangent = [d[0] / l, d[1] / l];
        }
      }

      return (point, step) => {
        if (edgeOn) {
          const pxRadius = Math.max(len2(sub2(cam.project(add3(handle.pivot3D, scale3(handle.side, handle.radiusWorld))) || [0, 0], cam.project(handle.pivot3D) || [0, 0])), 24);
          accum = dot2(sub2(point, start), screenTangent) / pxRadius;
        } else {
          const ray = cam.unprojectRay(point[0], point[1]);
          const hit1 = rayPlaneHit(ray, handle.pivot3D, handle.axis);
          if (hit1) {
            const nextAngle = angleOnPlane(hit1);
            accum += Math.atan2(Math.sin(nextAngle - prevAngle), Math.cos(nextAngle - prevAngle));
            prevAngle = nextAngle;
          }
        }
        const delta = Math.round(accum * 180 / Math.PI / step) * step;
        return { delta, label: `${delta > 0 ? '+' : ''}${delta}°` };
      };
    }

    if (handle.kind === 'scaleAxis') {
      const t0 = closestParamOnAxis(startRay, handle.pivot3D, handle.axis);
      return point => {
        const ray = cam.unprojectRay(point[0], point[1]);
        const t1 = closestParamOnAxis(ray, handle.pivot3D, handle.axis);
        return 1 + (t1 - t0) / Math.max(handle.worldLen, 1);
      };
    }

    if (handle.kind === 'scaleUniform') {
      const startDist = len2(sub2(start, handle.origin));
      return point => 1 + (len2(sub2(point, handle.origin)) - startDist) / handle.radiusPx;
    }
  }

  window.BurnStudioSceneTools = { draw, hit, beginTransform, drawFloorGrid };
})();
