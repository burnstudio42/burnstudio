/* Scene Creator's block geometry with a static vertex buffer for larger builds. */
(() => {
  'use strict';
  const tools = window.BurnStudioSceneBlocks;
  const renderer = window.BurnStudioSceneRenderer;
  const vertex = `
    attribute vec3 pos;
    attribute vec2 uv;
    attribute float light;
    uniform vec3 eye, right, up, forward;
    varying vec3 worldPos;
    varying vec2 coord;
    varying float shade;
    void main(){
      worldPos=pos/16.;
      vec3 p=pos-eye;
      float z=dot(p,forward);
      gl_Position=vec4(dot(p,right),dot(p,up),z*1.00001-1.0,z);
      coord=uv;
      shade=light;
    }`;
  const fragment = `
    precision highp float;
    uniform sampler2D atlas, smallAtlas;
    uniform vec2 atlasSize;
    uniform float pixelScale;
    uniform float alphaPass;
    varying vec3 worldPos;
    varying vec2 coord;
    varying float shade;
    void main(){
      // Negative V identifies a repeated tile. Reconstruct UV from the block
      // position so a whole wall can share two triangles without stretching.
      if(coord.y<0.0){
        vec2 code=floor(vec2(coord.x,-coord.y)+.5);
        vec2 origin=floor(code/vec2(8.,512.));
        float face=mod(code.x,8.);
        float size=mod(code.y,512.);
        vec2 p=face<2.?vec2(worldPos.z,-worldPos.y):
          face<4.?worldPos.xz:vec2(worldPos.x,-worldPos.y);
        if(face==1. || face==4.) p.x=-p.x;
        vec2 tile=fract(p)*size;
        vec4 c=texture2D(atlas,(origin+clamp(tile,vec2(.5),vec2(size-.5)))/atlasSize);
        float blur=smoothstep(.8,3.5,size*pixelScale/gl_FragCoord.w);
        if(blur>0. && size>=8.){
          vec2 uv=(origin+clamp(tile,vec2(2.),vec2(size-2.)))/atlasSize;
          c=mix(c,texture2D(smallAtlas,uv),blur);
        }
        if(c.a<.12)discard;
        gl_FragColor=vec4(c.rgb*shade,c.a*alphaPass);
        return;
      }
      if(coord.x<0.0){
        float q=floor(-coord.x-.5);
        vec3 col=vec3(floor(q/256.),mod(q,256.),coord.y)/255.;
        float grain=fract(sin(dot(floor(worldPos+.001),vec3(5.4,8.2,1.3)))*314.23);
        gl_FragColor=vec4(col*shade*(.955+grain*.09),alphaPass);
        return;
      }
      vec4 c=texture2D(atlas,coord);
      if(c.a<0.12)discard;
      gl_FragColor=vec4(c.rgb*shade,c.a*alphaPass);
    }`;

  // Send compact tile descriptors to the worker, never the atlas bitmap.
  function tileTable(atlas) {
    const table = new Map();
    for (const [id, def] of atlas.defs) {
      const faces = [];
      for (let f = 0; f < 6; f++) {
        const axis = f >> 1, sign = f % 2 ? 1 : -1;
        const quad = def.quads.find(q => q.normal[axis] * sign > .7) || def.quads[0];
        if (!quad) continue;
        const x = quad.texels.map(t => t[0]), y = quad.texels.map(t => t[1]);
        const size = Math.max(Math.max(...x)-Math.min(...x), Math.max(...y)-Math.min(...y));
        const side = Math.max(16, 2 ** Math.ceil(Math.log2(size)));
        const ax = Math.floor(Math.min(...x)/side)*side, ay = Math.floor(Math.min(...y)/side)*side;
        faces[f] = [ax*8+f, -(ay*512+side)];
      }
      table.set(id, {faces, cube: /^(glass|.*_stained_glass|.*_leaves|ice|frosted_ice|sea_lantern|slime_block|honey_block)$/.test(id)});
    }
    return table;
  }
  function create(canvas, atlas, onPick, onHover, onFlight, onTool, onSelect) {
    const navigation = window.BurnStudioSceneNavigation;
    const region = window.SchemBuildRegion;
    const outline = document.getElementById('schemOutline');
    let area,
      anchor,
      floorY = 0;
    const grid = document.getElementById('schemGrid'),
      guide = document.getElementById('schemGuide');
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
    if (!gl) throw Error('WebGL');
    const program = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const primary = gl.createBuffer(),
      buffers = new Map();
    let city = null;
    const upload = (part) => {
      if (!part || !part.length) return null;
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, part, gl.STATIC_DRAW);
      return { buffer, n: part.length / 6 };
    };
    const alphaLoc = gl.getUniformLocation(program, 'alphaPass');
    gl.uniform1f(alphaLoc, 1.0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    function releaseBuf(bufObj) {
      if (bufObj?.buffer) gl.deleteBuffer(bufObj.buffer);
    }
    function release(b) {
      releaseBuf(b);
      releaseBuf(b.trans);
      releaseBuf(b.simple);
      releaseBuf(b.simpleTrans);
      if (b.near) {
        releaseBuf(b.near);
        releaseBuf(b.near.trans);
      }
    }
    const attr = ['pos','uv','light'].map(name => gl.getAttribLocation(program,name));
    function bind(buffer) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.vertexAttribPointer(attr[0],3,gl.FLOAT,false,24,0);
      gl.vertexAttribPointer(attr[1],2,gl.FLOAT,false,24,12);
      gl.vertexAttribPointer(attr[2],1,gl.FLOAT,false,24,20);
    }
    for (const loc of attr) gl.enableVertexAttribArray(loc);
    bind(primary);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.image);
    const pixelScale = gl.getUniformLocation(program, 'pixelScale');
    gl.uniform2f(gl.getUniformLocation(program,'atlasSize'),atlas.image.width,atlas.image.height);
    const small = new OffscreenCanvas(atlas.image.width/4,atlas.image.height/4);
    const ctx = small.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(atlas.image,0,0,small.width,small.height);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,small);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program,'smallAtlas'),1);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    let count = 0,
      camera,
      drag,
      frame,
      occupied = new Map(),
      mode = 'orbit',
      bounds;
    const cam = { target: [0, 0, 0], distance: 360, yaw: 32, pitch: 24, fov: 46 };
    const color = (key) => getComputedStyle(canvas).getPropertyValue('--color-' + key);
    function lines(layer, segments, tint, thickness = 1) {
      const ctx = layer.getContext('2d');
      ctx.strokeStyle = tint;
      ctx.lineWidth = thickness;
      ctx.beginPath();
      for (const line of segments)
        if (line) {
          const [a, b] = line;
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
        }
      ctx.stroke();
    }
    function clear(layer) {
      layer.getContext('2d').clearRect(0, 0, layer.width, layer.height);
    }
    function drawSelection(box = area) {
      clear(outline);
      if (!box || !camera) return;
      const corners = renderer.aabbCorners(
        box.min.map((n) => 16 * n),
        box.max.map((n) => 16 * (n + 1)),
        (p) => p
      );
      const edges = renderer.projectBoxEdges(camera, corners);
      const ratio = canvas.width / canvas.clientWidth;
      lines(outline, edges, color('canvas'), 3 * ratio);
      lines(outline, edges, color('slot-02'), 1.6 * ratio);
    }
    function drawPart(part) {
      if (!part?.n) return;
      bind(part.buffer);
      gl.drawArrays(gl.TRIANGLES,0,part.n);
    }
    function draw() {
      frame = null;
      if (!canvas.clientWidth) return;
      const ratio = Math.min(
        2,
        Math.max(window.devicePixelRatio, Math.sqrt(1500000 / (canvas.clientWidth * canvas.clientHeight)))
      );
      const w = Math.round(canvas.clientWidth * ratio),
        h = Math.round(canvas.clientHeight * ratio);
      for (const c of [grid, canvas, guide, outline])
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
      camera = renderer.createCamera(cam, w, h);
      const scale = 1 / Math.tan((cam.fov * Math.PI) / 360);
      for (const key of ['eye', 'forward', 'right', 'up']) {
        const factor = key === 'right' ? (scale * h) / w : key === 'up' ? scale : 1;
        gl.uniform3fv(
          gl.getUniformLocation(program, key),
          camera[key].map((v) => v * factor)
        );
      }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (city) {
        // Hysteresis LOD distances to avoid popping at chunk boundaries.
        gl.uniform1f(pixelScale, 2/(16*h*scale));
        const enterNear = document.getElementById('settingSchemLod').checked
          ? Number(document.getElementById('settingSchemDistance').value)*16 : Infinity;
        const exitNear = enterNear + 240;
        const deadline = performance.now() + 4;
        const sx=scale*h/w, mx=222*Math.hypot(1,sx), my=222*Math.hypot(1,scale);
        let builtCount = 0;
        const transDraws = [];
        gl.uniform1f(alphaLoc, 1.0);
        gl.depthMask(true);
        for (const [key, section] of buffers) {
          const { center } = section;
          const dx=center[0]-camera.eye[0], dy=center[1]-camera.eye[1], dz=center[2]-camera.eye[2];
          const dot = v => dx*v[0]+dy*v[1]+dz*v[2];
          const dist2=dx*dx+dy*dy+dz*dz;
          const radius = section.near ? exitNear : enterNear;
          const wantNear = section.detail && dist2 < radius*radius;
          if (!wantNear && section.near) {
            releaseBuf(section.near);
            releaseBuf(section.near.trans);
            section.near = null;
          }
          const depth = dot(camera.forward);
          if (depth < -222 || Math.abs(dot(camera.right))*sx > depth+mx || Math.abs(dot(camera.up))*scale > depth+my) continue;
          if (wantNear && !section.near) {
            if (!builtCount || performance.now() < deadline) {
              builtCount++;
              const built = window.SchemCityV2.meshSections(city, new Set([key]), {
                lod: 'near', dual: true, atlas, tiles: atlas.cityTiles, detailOnly: true
              });
              const op = built.opaque.get(key);
              const tr = built.translucent.get(key);
              const nearObj = upload(op) || { buffer: null, n: 0 };
              nearObj.trans = upload(tr);
              section.near = nearObj;
            } else {
              schedule();
            }
          }
          drawPart(section);
          drawPart(section.near || section.simple);
          if (section.trans) transDraws.push({part:section.trans,depth});
          const extra=section.near ? section.near.trans : section.simpleTrans;
          if (extra) transDraws.push({part:extra,depth});
        }
        if (transDraws.length) {
          gl.uniform1f(alphaLoc, 0.72);
          gl.depthMask(false);
          transDraws.sort((a,b)=>b.depth-a.depth);
          for (const {part:td} of transDraws) {
            bind(td.buffer);
            gl.drawArrays(gl.TRIANGLES, 0, td.n);
          }
          gl.depthMask(true);
          gl.uniform1f(alphaLoc, 1.0);
        }
      } else {
        gl.uniform1f(alphaLoc, 1.0);
        gl.depthMask(true);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      }
      clear(grid);
      clear(guide);
      const segments = [];
      const y = floorY * 16;
      for (let i = -64; !city && i <= 65; i++) {
        const s = i * 16;
        segments.push(
          camera.projectSegment([-1024, y, s], [1040, y, s]),
          camera.projectSegment([s, y, -1024], [s, y, 1040])
        );
      }
      lines(grid, segments, color('border-hairline'), ratio);
      drawSelection();
      preview();
    }
    function schedule() {
      frame ??= requestAnimationFrame(draw);
    }
    function fit(angle = 'angle', forPreview = false) {
      document.getElementById('schemCamera').value = angle;
      cam.yaw = angle === 'angle' ? 32 : angle === 'right' ? 90 : 0;
      cam.pitch = angle === 'angle' ? 24 : angle === 'top' ? 89.99 : 0;
      cam.target = bounds ? bounds.min.map((v, i) => (v + bounds.size[i] / 2) * 16) : [0, 0, 0];
      const aspect = canvas.clientWidth / (canvas.clientHeight || 1) || 1;
      const radius = bounds ? Math.hypot(...bounds.size) * 8 : 132;
      const bar = document.getElementById('schemHotbar');
      const available = forPreview || bar.hidden ? 1 : Math.max(0.6, 1 - (bar.offsetHeight + 12) / canvas.clientHeight);
      cam.distance = Math.max(80, (radius * (city ? 2.45 : 2.14)) / Math.min(available, aspect));
      schedule();
    }
    function update(blocks, reset, world, modified) {
      if (city !== world) {
        for (const b of buffers.values()) release(b);
        buffers.clear();
        city = world;
      }
      if (city) {
        bounds = city.bounds;
        floorY = bounds.min[1];
        occupied = city.occupied;
        const yBase = city.yBase ?? -32;
        for (const [k, part] of modified || city.parts) {
          if (buffers.has(k)) release(buffers.get(k));
          buffers.delete(k);
          if (!part?.length) continue;
          const center = [(k & 63) * 16 - city.r, (k >> 12) * 16 + yBase, ((k >> 6) & 63) * 16 - city.r].map(
            (a) => a * 16 + 128
          );
          const [solid,trans,simple,simpleTrans] = Array.isArray(part) ? part : [part];
          buffers.set(k, { ...upload(solid), center, trans:upload(trans), simple:upload(simple),
            simpleTrans:upload(simpleTrans), detail:!!(simple?.length || simpleTrans?.length) });
        }
        city.parts = null;
        if (reset) fit();
        else schedule();
        return;
      }
      bind(primary);
      bounds = window.SchemBuildPlan.bounds(blocks);
      floorY = bounds?.min[1] ?? 0;
      const { defs, image } = atlas;
      occupied = tools.occupiedCells(blocks, defs);
      const chunks = [];
      let vertices = [];
      for (const block of blocks) {
        for (const { origin, quads, rot, cell } of tools.blockParts(block, defs, occupied)) {
          const glow = /lantern|glowstone|shroomlight|torch/.test(block.id);
          for (const q of quads) {
            const normal = tools.rotateXZ(q.normal, rot);
            const adjacent = cell.map((v, i) => v + normal[i]);
            const next = occupied.get(adjacent.join());
            if (next && renderer.isOpaqueCube(defs.get(block.id)) && renderer.isOpaqueCube(defs.get(next.id))) continue;
            const neighbor = (axis, step) => occupied.has(adjacent.map((v, i) => (i === axis ? v + step : v)).join());
            const shade = glow
              ? 1.12
              : (0.81 + 0.19 * normal[1] + 0.08 * normal[2] - 0.1 * normal[0]) *
                (normal[1] === 0 && neighbor(1, 1) ? 0.76 : 1);
            const corners = q.corners.map((pt) => tools.rotateXZ(pt, rot).map((v, i) => v + origin[i]));
            for (const i of [0, 1, 2, 0, 2, 3]) {
              const [u, v] = q.texels[i];
              vertices.push(...corners[i], u / image.width, v / image.height, shade);
            }
            if (vertices.length >= 65536) {
              chunks.push(new Float32Array(vertices));
              vertices = [];
            }
          }
        }
      }
      chunks.push(new Float32Array(vertices));
      const size = chunks.reduce((n, chunk) => n + chunk.byteLength, 0);
      gl.bufferData(gl.ARRAY_BUFFER, size, gl.STATIC_DRAW);
      let offset = 0;
      for (const chunk of chunks) {
        if (chunk.length) gl.bufferSubData(gl.ARRAY_BUFFER, offset, chunk);
        offset += chunk.byteLength;
      }
      count = size / 24;
      if (reset) fit();
      else schedule();
    }
    // Visit only cells crossed by the pointer ray, then use Scene Creator's exact face test.
    function rayAt(e) {
      const rect = canvas.getBoundingClientRect();
      return camera.unprojectRay(
        ((e.clientX - rect.left) * canvas.width) / rect.width,
        ((e.clientY - rect.top) * canvas.height) / rect.height
      );
    }
    function pick(e) {
      const ray = rayAt(e);
      const hits = new Set();
      const radius = city ? Math.max(city.r, 160) : 64;
      const entry = ray.dir.map((d, i) =>
        d ? ((d > 0 ? -radius - 1 : radius + 2) * 16 - ray.origin[i]) / d : -Infinity
      );
      const start = Math.max(0, ...entry) + 0.001;
      const cell = ray.origin.map((v, i) => Math.floor((v + ray.dir[i] * start) / 16));
      const delta = ray.dir.map((d) => 16 / Math.abs(d));
      const next = ray.dir.map((d, i) => (d ? ((cell[i] + Number(d > 0)) * 16 - ray.origin[i]) / d : Infinity));
      for (let n = 0; n < (radius + 2) * 6 && cell.every((v) => v >= -radius - 1 && v <= radius + 1); n++) {
        const block = occupied.get(cell.join());
        if (block && city) {
          const axis = next.map((n, i) => n - delta[i]);
          const face = axis.indexOf(Math.max(...axis.map((a) => (Number.isNaN(a) ? -Infinity : a))));
          const place = cell.slice();
          place[face] -= Math.sign(ray.dir[face]);
          return { cell, block, place: city.inside(...place) ? place : null };
        }
        if (block) hits.add(block);
        const axis = next.indexOf(Math.min(...next));
        cell[axis] += Math.sign(ray.dir[axis]);
        next[axis] += delta[axis];
      }
      if (city) return {};
      return tools.targets(ray, hits, atlas, { occupied, floorY, floorMax: 64 });
    }
    // Keep a drag on the starting face even across a window or an open doorway.
    // Two separate corner clicks can still span several planes.
    function dragCorner(e, start) {
      const ray = rayAt(e);
      const axis = start.axis;
      if (Math.abs(ray.dir[axis]) < 1e-6) return null;
      const distance = (start.plane - ray.origin[axis]) / ray.dir[axis];
      if (distance < 0) return null;
      return ray.origin.map((v, i) =>
        i === axis
          ? start.startCell[i]
          : Math.max(city ? -city.r : -64, Math.min(city ? city.r : 64, Math.floor((v + distance * ray.dir[i]) / 16)))
      );
    }
    let pointer,
      shift = false,
      flying = false,
      looking = false,
      speed = 1,
      flyFrame,
      lastTime,
      hotkeys;
    const pressed = new Set();
    const free = () => {
      document.getElementById('schemCamera').value = 'free';
    };
    const basis = () => renderer.createCamera(cam, canvas.width, canvas.height);
    // The full build grid is ±64 blocks and a fitted camera can be thousands of units away.
    const limit = (v) => Math.max(-32768, Math.min(32768, v));
    const wrap = (yaw) => ((((yaw + 180) % 360) + 360) % 360) - 180;
    const effective = (reverse) =>
      !reverse || mode === 'orbit' || mode === 'select' ? mode : mode === 'place' ? 'erase' : 'place';
    function preview() {
      if (!camera || !pointer || drag || looking) return;
      clear(guide);
      const target = pick(pointer);
      const tool = effective(shift);
      const cell = tool === 'place' ? target.place : tool === 'select' ? target.cell || target.place : target.cell;
      if (anchor) drawSelection(region.box(anchor, cell || anchor));
      onHover(cell, target.block);
      if (tool !== 'orbit' && cell)
        lines(guide, tools.outline(camera, cell), color(tool === 'erase' ? 'danger' : 'slot-02'), 2);
    }
    function setShift(value) {
      if (shift === value) return;
      shift = value;
      onTool(effective(shift));
      preview();
    }
    function updateFlight() {
      onFlight(flying, looking, speed);
    }
    function releaseLook() {
      const wasLooking = looking;
      looking = false;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      if (wasLooking) updateFlight();
      return wasLooking;
    }
    function stopMotion() {
      pressed.clear();
      if (flyFrame != null) cancelAnimationFrame(flyFrame);
      flyFrame = null;
      releaseLook();
      if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
      drag = null;
      setShift(false);
    }
    function toggleFlight(enable = !flying) {
      stopMotion();
      flying = enable;
      if (flying) canvas.focus({ preventScroll: true });
      updateFlight();
    }
    function tick(now) {
      flyFrame = null;
      if (!flying || !pressed.size || !canvas.clientWidth) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (navigation.move(cam, basis(), pressed, hotkeys, dt, speed, limit)) {
        free();
        schedule();
      }
      flyFrame = requestAnimationFrame(tick);
    }
    function moveKey(code, keys) {
      if (!flying || !navigation.isMovement(code, keys)) return false;
      pressed.add(code);
      hotkeys = keys;
      if (flyFrame == null) {
        lastTime = performance.now();
        flyFrame = requestAnimationFrame(tick);
      }
      return true;
    }
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== canvas) releaseLook();
      else if (!looking) document.exitPointerLock();
    });
    document.addEventListener('mousemove', (e) => {
      if (!looking || (!e.movementX && !e.movementY)) return;
      navigation.look(cam, basis().eye, e.movementX, e.movementY, canvas, wrap, limit);
      free();
      schedule();
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (!camera || drag || e.button > 2 || releaseLook()) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      const selecting =
        !e.altKey &&
        !e.shiftKey &&
        ((mode === 'select' && e.button === 0) || (e.button === 2 && (mode === 'orbit' || mode === 'select')));
      const hit = selecting && pick(e);
      const normal = hit?.normal || [0, 1, 0];
      const axis = normal.reduce((best, n, i) => (Math.abs(n) > Math.abs(normal[best]) ? i : best), 0);
      const ray = hit?.cell && rayAt(e);
      drag = {
        axis,
        plane: ray ? ray.origin[axis] + hit.distance * ray.dir[axis] : floorY * 16,
        startCell: hit && (hit.cell || (mode === 'select' ? hit.place : null)),
        id: e.pointerId,
        button: e.button,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        pan: e.shiftKey,
        alt: e.altKey,
        yaw: cam.yaw,
        pitch: cam.pitch,
        target: cam.target,
        basis: camera
      };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!camera || looking) return;
      pointer = e;
      if (shift !== e.shiftKey) setShift(e.shiftKey);
      if (!drag) return preview();
      if (e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      clear(guide);
      if (drag.startCell) {
        const end = dragCorner(e, drag);
        if (end) {
          drag.endCell = end;
          drawSelection(region.box(anchor || drag.startCell, end));
        }
        return;
      } else if (drag.pan) {
        const k = drag.basis.worldSizeAt(drag.target, canvas.height / canvas.clientHeight);
        cam.target = drag.target.map((v, i) => limit(v + k * (dy * drag.basis.up[i] - dx * drag.basis.right[i])));
      } else {
        free();
        cam.yaw = wrap(drag.yaw - (dx * 260) / canvas.clientWidth);
        cam.pitch = Math.max(-89.99, Math.min(89.99, drag.pitch + (dy * 170) / canvas.clientHeight));
      }
      schedule();
    });
    canvas.addEventListener('pointerup', (e) => {
      if (drag?.id !== e.pointerId) return;
      const start = drag;
      drag = null;
      if (start.startCell && start.moved) {
        const from = anchor || start.startCell;
        anchor = null;
        if (start.endCell) onSelect(region.box(from, start.endCell));
        else drawSelection();
        return;
      }
      if (start.moved || start.alt || Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 5) return;
      const hit = pick(e);
      if (start.button === 2 && !start.pan && (mode === 'orbit' || mode === 'select')) {
        anchor = null;
        if (city && hit.cell) onSelect(region.box(hit.cell, hit.cell));
        else if (!city) onSelect(region.connected(hit.cell, occupied));
      } else if (mode === 'select' && start.button === 0 && start.startCell) {
        if (anchor) {
          const box = region.box(anchor, start.startCell);
          anchor = null;
          onSelect(box);
        } else {
          anchor = start.startCell;
          onSelect(null, true);
          drawSelection(region.box(anchor, anchor));
        }
      } else if (start.button === 1) onPick(hit, 'sample');
      else if (mode === 'select') return;
      else if (mode !== 'orbit') {
        if (start.button === 0) onPick(hit, effective(start.pan));
        else if (!start.pan) onPick(hit, 'erase');
      } else if (flying && !hit.block && start.button === 0 && !start.pan) {
        looking = true;
        pointer = null;
        clear(guide);
        updateFlight();
        try {
          canvas.requestPointerLock?.()?.catch(releaseLook);
        } catch {
          releaseLook();
        }
      }
    });
    canvas.addEventListener('lostpointercapture', (e) => {
      if (drag?.id === e.pointerId) drag = null;
    });
    canvas.addEventListener('pointerleave', () => {
      pointer = null;
      clear(guide);
      onHover();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('auxclick', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (flying) {
          speed = navigation.wheelSpeed(speed, e.deltaY);
          updateFlight();
          return;
        }
        cam.distance = Math.max(12, Math.min(city ? 90000 : 16000, cam.distance * Math.exp(e.deltaY * 0.001)));
        schedule();
      },
      { passive: false }
    );
    new ResizeObserver(schedule).observe(canvas);
    return {
      snapshot() {
        if (frame != null) cancelAnimationFrame(frame);
        draw();
        const image = document.createElement('canvas');
        const scale = Math.min(1, 768 / Math.max(canvas.width, canvas.height));
        image.width = Math.round(canvas.width * scale);
        image.height = Math.round(canvas.height * scale);
        const ctx = image.getContext('2d');
        ctx.fillStyle = '#17171b';
        ctx.fillRect(0, 0, image.width, image.height);
        for (const layer of [canvas, outline]) ctx.drawImage(layer, 0, 0, image.width, image.height);
        return image.toDataURL('image/png');
      },
      setSelection(next) {
        area = next;
        drawSelection();
      },
      thumbnail() {
        if (!canvas.clientWidth) return null;
        const previous = { ...cam };
        const picker = document.getElementById('schemCamera');
        const angle = picker.value;
        const width = 240,
          height = 180;
        const thumb = document.createElement('canvas');
        thumb.width = width;
        thumb.height = height;
        const ctx = thumb.getContext('2d');
        try {
          fit('angle', true);
          cancelAnimationFrame(frame);
          draw();
          const side = Math.min(canvas.width, canvas.height);
          ctx.drawImage(
            canvas,
            (canvas.width - side) / 2,
            (canvas.height - side) / 2,
            side,
            side,
            30,
            0,
            height,
            height
          );
          return { width, height, pixels: ctx.getImageData(0, 0, width, height).data };
        } finally {
          Object.assign(cam, previous);
          picker.value = angle;
          draw();
        }
      },
      update,
      refresh: schedule,
      fit,
      focusPoint(x, y, z, distance = 520, yaw = cam.yaw, pitch = 22) {
        document.getElementById('schemCamera').value = 'free';
        cam.target = [x * 16 + 8, y * 16 + 8, z * 16 + 8];
        cam.distance = Math.max(80, distance);
        cam.yaw = yaw;
        cam.pitch = Math.max(-89, Math.min(89, pitch));
        schedule();
      },
      viewFromSpawn(spawn, lookTarget = null) {
        if (!spawn) return;
        const [sx, sy, sz] = spawn;
        let yaw = 0;
        if (lookTarget) {
          const tx = lookTarget.xz ? lookTarget.xz[0] : lookTarget.x;
          const tz = lookTarget.xz ? lookTarget.xz[1] : lookTarget.z;
          // BurnStudio createCamera uses yaw=0 -> forward -Z, yaw=90 -> forward -X, yaw=180 -> forward +Z.
          yaw = (Math.atan2(-(tx - sx), -(tz - sz)) * 180) / Math.PI;
        }
        document.getElementById('schemCamera').value = 'free';
        const eyeX = sx * 16 + 8, eyeY = (sy + 1.62) * 16, eyeZ = sz * 16 + 8;
        const rad = (yaw * Math.PI) / 180;
        const dist = 32;
        cam.target = [eyeX - Math.sin(rad) * dist, eyeY + 2, eyeZ - Math.cos(rad) * dist];
        cam.distance = dist;
        cam.yaw = yaw;
        cam.pitch = -6;
        schedule();
      },
      getCamera: () => ({ ...cam }),
      dispose() {
        for (const b of buffers.values()) release(b);
        buffers.clear();
        gl.deleteBuffer(primary);
      },
      toggleFlight,
      moveKey,
      setShift,
      stopMotion,
      releaseLook,
      keyUp(code) {
        pressed.delete(code);
      },
      setMode(next) {
        anchor = null;
        drawSelection();
        mode = next;
        onTool(effective(shift));
        canvas.classList.toggle('draw', next !== 'orbit');
        clear(guide);
        preview();
      }
    };
  }
  window.SchemBuildView = { create, tileTable };
})();
