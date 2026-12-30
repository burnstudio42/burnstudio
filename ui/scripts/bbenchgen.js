(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const root = $('texgenEditor'),
    editor = window.BurnStudioTexGen,
    plan = window.BBenchPlan;
  const canvas = $('bbCanvas'),
    atlas = $('texgenCanvas');
  const library = {
    en: {
      projects: 'Models',
      all: 'All models',
      new: 'New model',
      rename: 'Rename model',
      deleteTitle: 'Delete model?',
      deleteFailed: 'Could not delete the model.',
      required: 'Enter a model name.',
      empty: 'No models yet.',
      error: 'Could not load models.',
      failed: 'Could not save model.',
      loading: 'Loading models…'
    },
    ru: {
      projects: 'Модели',
      all: 'Все модели',
      new: 'Новая модель',
      rename: 'Переименовать модель',
      deleteTitle: 'Удалить модель?',
      deleteFailed: 'Не удалось удалить модель.',
      required: 'Введите название модели.',
      empty: 'Моделей пока нет.',
      error: 'Не удалось загрузить модели.',
      failed: 'Не удалось сохранить модель.',
      loading: 'Загрузка моделей…'
    }
  };
  const labels = {
    large: ['Up to 1024 cubes', 'До 1024 кубов'],
    largeHint: [
      'Allow up to 1024 cubes and 320 groups. Large projects keep this mode.',
      'До 1024 кубов и 320 групп. Крупные проекты сохраняют этот режим.'
    ],
    modelSettings: ['Settings', 'Настройки'],
    generationSettings: ['Model generation settings', 'Настройки генерации модели'],
    fillDisplay: ['Fit empty slots for this model', 'Заполнить пустые слоты этой модели'],
    autoDisplay: ['Auto-fit display slots', 'Автонастройка слотов'],
    autoDisplayHint: [
      'Fit new AI models to all nine slots, including the grip in both hands and the first-person view.',
      'Для новых моделей ИИ настроит все 9 слотов, включая хват в обеих руках и вид от первого лица.'
    ],
    bare: ['No texture', 'Без текстуры'],
    bareHint: [
      'Generate and export geometry only. Turn off to restore the existing texture.',
      'Генерировать и экспортировать только геометрию. Выключите, чтобы вернуть прежнюю текстуру.'
    ],
    headphones: ['Headphones', 'Наушники'],
    views: ['Model views', 'Виды модели'],
    attachViews: ['Attach four views of the current model', 'Прикрепить четыре ракурса текущей модели'],
    importModel: ['Import .bbmodel', 'Импорт .bbmodel'],
    importFailed: ['Could not import model', 'Не удалось импортировать модель'],
    importHint: [
      'Select one .bbmodel file and any external textures together. A new project will be created.',
      'Выберите один .bbmodel и внешние текстуры вместе. Будет создан отдельный проект.'
    ],
    model: ['Model', 'Модель'],
    texture: ['Texture', 'Текстура'],
    animation: ['Animation', 'Анимация'],
    display: ['Display', 'Слоты'],
    displayPrompt: ['Describe how the item should fit the selected slot…', 'Опишите, как расположить предмет в выбранном слоте…'],
    fitSlot: ['Fit this item to the selected slot', 'Подгони предмет под выбранный слот'],
    fitHands: ['Adjust the grip for both hands in first and third person', 'Настрой хват для обеих рук от первого и третьего лица'],
    fitFloor: ['Lay the item flat on the ground', 'Положи предмет на землю плашмя'],
    newClip: ['+ New animation', '+ Новая анимация'],
    demo: ['Example · Spin', 'Пример · Вращение'],
    animate: ['Animate with AI', 'Создать с ИИ'],
    deleteClip: ['Delete animation', 'Удалить анимацию'],
    seconds: ['s', 'с'],
    animatePrompt: ['Describe the movement, parts and timing…', 'Опишите движение, детали модели и длительность…'],
    spin: ['Rotate the model slowly through 360° in a seamless loop', 'Плавно вращай модель на 360° по кругу без рывка на стыке'],
    jump: ['Make a little jump with a wind-up and soft landing', 'Сделай небольшой прыжок с замахом и мягким приземлением'],
    action: ['Animate the moving parts in a short action, then return to rest', 'Покажи в действии подвижные детали модели и верни их в исходное положение'],
    playback: ['Space: play or pause · Drag: orbit · Wheel: zoom', 'Пробел: воспроизведение или пауза · ЛКМ: вращение · Колесо: масштаб'],
    front: ['Front', 'Спереди'],
    side: ['Side', 'Сбоку'],
    back: ['Back', 'Сзади'],
    top: ['Top', 'Сверху'],
    free: ['Free', 'Свободно'],
    start: ['Create a model', 'Создайте модель'],
    intro: [
      'Describe the shape and materials or attach a reference in the AI chat. You can turn the texture off in chat settings.',
      'Опишите форму и материалы или прикрепите картинку в чате. Текстуру можно отключить в настройках чата.'
    ],
    reference: ['Image', 'Картинка'],
    ask: ['AI chat', 'Чат с ИИ'],
    example: ['Lantern', 'Фонарь'],
    fit: ['Fit model', 'Вписать модель'],
    face: ['Describe changes to the selected face…', 'Опишите изменения выбранной грани…'],
    paint: [
      'Describe texture changes. Geometry stays locked…',
      'Опишите изменения текстуры. Геометрия сохранится…'
    ],
    prompt: [
      'Describe a model, attach an image or ask for changes…',
      'Опишите модель, прикрепите картинку или попросите внести правки…'
    ],
    bareControls: [
      'Drag: orbit · Right/Shift-drag: pan · Wheel: zoom · Double-click: fit',
      'ЛКМ: вращение · ПКМ/Shift: сдвиг · Колесо: масштаб · Двойной клик: вписать'
    ],
    hint: [
      'Drag: orbit · Right/Shift-drag: pan · Wheel: zoom · Double-click face: paint',
      'ЛКМ: вращение · ПКМ/Shift: сдвиг · Колесо: масштаб · Двойной клик по грани: покраска'
    ],
    cubes: ['Cubes', 'Кубы'],
    saved: ['Model saved', 'Модель сохранена'],
    failed: ['Export failed', 'Ошибка экспорта'],
    camera: ['Camera', 'Камера'],
    error: ['3D preview unavailable', '3D-просмотр недоступен'],
    lantern: [
      'A brass lantern with a turquoise crystal and an arched handle',
      'Латунный фонарь с бирюзовым кристаллом и арочной ручкой'
    ],
    fox: [
      'A red woodland fox with a cream chest and a bushy tail',
      'Рыжая лиса с кремовой грудкой и пушистым хвостом'
    ],
    chest: [
      'A pirate chest with iron bands and a skull clasp',
      'Пиратский сундук с железными обручами и застёжкой в виде черепа'
    ]
  };
  const t = (k) =>
    labels[
      k === 'prompt' && ready() && display.active() ? 'displayPrompt' : k === 'prompt' && ready() && timeline.active() ? 'animatePrompt' : k === 'prompt' && ready() && !root.classList.contains('bb-model')
        ? editor.bbFace()
          ? 'face'
          : 'paint'
        : k
    ][document.documentElement.lang === 'ru' ? 1 : 0];
  const ready = () => root.classList.contains('is-bb') && !root.hidden;
  const lantern = [
    'mat bronze #A76334 metal', 'mat edge #E4A956 metal', 'mat light #63DACE glow',
    'group lamp - 0 0 0', 'group handle lamp 0 10 0',
    'box base lamp bronze 0 1 0 8 2 8',
    'box crystal lamp light 0 5 0 6 6 6',
    'box roof lamp bronze 0 9 0 8 2 8',
    'box crown lamp edge 0 10.5 0 4 1 4',
    'box left handle bronze -1.5 12 0 1 2 2',
    'box right handle bronze 1.5 12 0 1 2 2',
    'box bridge handle bronze 0 13.5 0 4 1 2',
    'paint base all 0 0 16 4 #D69248',
    'paint crystal south 3 3 2 5 #D8FFF0'
  ];
  const headphones = [
    'mat band #454A58 cloth', 'mat shell #393F50 metal', 'mat pad #262831 cloth',
    'group frame - 0 12 0',
    'box bridge frame band 0 13 0 14 2 2',
    ...[-1, 1].flatMap(s => [
      `box arm${s} frame band ${s * 6} 9 0 2 6 2`,
      `box housing${s} frame shell ${s * 6} 3 0 2 6 6`,
      `box pad${s} frame pad ${s * 4} 3 0 2 6 6`,
      `paint pad${s} ${s < 0 ? 'east' : 'west'} 6 4 4 8 #141822`,
      `paint housing${s} ${s < 0 ? 'west' : 'east'} 6 6 4 4 #ADC57D`
    ])
  ];
  const camera = [
    'mat body #464A57 metal', 'mat grip #30323D cloth', 'mat lens #303541 metal',
    'mat shutter #D9634E metal',
    'group camera - 0 0 0',
    'box body camera body 0 5 0 16 10 4',
    'box grip camera grip -6 5 3 4 10 2',
    'box finder camera body 1 11 0 6 2 4',
    'box shutter camera shutter -6 10.5 1 2 1 2',
    'box lens camera lens 1 5 4.5 8 8 5',
    'paint finder south 3 0 10 8 #EAE6D3',
    'paint finder south 3 8 10 8 #AAB7BD',
    'paint finder north 5 0 6 16 #1C2330',
    'paint body south 13 2 2 1 #BECBD2',
    'paint body south 14 5 1 1 #E07250',
    'paint body north 1 2 10 12 #202431',
    'paint body north 2 4 8 8 #3E6273',
    'paint body north 2 4 4 2 #668E99',
    'paint body north 2 6 2 2 #668E99',
    'paint body north 12 4 2 2 #9096A0',
    'paint body north 12 10 2 1 #222532',
    'paint lens east 0 0 3 16 #1F232E',
    'paint lens west 13 0 3 16 #1F232E',
    'paint lens up 0 13 16 3 #404654',
    'paint lens up 4 4 8 2 #777E89',
    'paint lens south 0 0 16 16 #191E29',
    'paint lens south 2 2 12 12 #254153',
    'paint lens south 4 2 8 2 #548998',
    'paint lens south 2 4 2 6 #548998',
    'paint lens south 4 4 8 8 #152A3B',
    'paint lens south 6 6 4 4 #101924',
    'paint lens south 4 4 4 2 #93D9CE',
    'paint lens south 4 4 2 2 #D9F9E6',
    'paint lens south 4 6 2 2 #578D9C',
    'paint lens south 10 8 2 4 #3F838E',
    'paint lens south 6 10 4 2 #3F838E',
    'paint lens south 8 12 4 2 #549AA0'
  ];

  // Local face axes point to the right and down on the atlas.
  const axes = {
    south: [1, -2, 3],
    north: [-1, -2, -3],
    east: [-3, -2, 1],
    west: [3, -2, -1],
    up: [1, 3, 2],
    down: [1, -3, -2]
  };
  function geometry(spec, motion) {
    const geo = window.BBenchGeometry, tiles = [];
    // UVs, local corners and triangle order stay fixed while the pose changes.
    const faces = spec.boxes.map(box => {
      const { lo, hi } = geo.bounds(box);
      const result = [];
      for (const [side, dirs] of Object.entries(axes)) {
        if (box.disabledFaces?.includes(side)) continue;
        const rect = box.uv[side], index = tiles.push({ rect, key: box.key });
        const corners = [[0,0],[1,0],[1,1],[0,1]].map(([u,v]) => {
          const p = [0,0,0];
          dirs.forEach((d,i) => {
            const axis = Math.abs(d)-1;
            p[axis] = ([u,v,1][i] === 1) === (d > 0) ? hi[axis] : lo[axis];
          });
          return { p, u: rect[2*u], v: rect[2*v+1] };
        });
        result.push({ corners, index, axis: Math.abs(dirs[2])-1, sign: Math.sign(dirs[2]) });
      }
      return result;
    });
    const vertices = new Float32Array(tiles.length * 6 * 9);
    const center = motion?.center || [0,0,0];
    const order = [0,1,2,0,2,3];
    function update(poses) {
      let offset = 0;
      geo.frames(spec, poses).forEach(({ axes: basis, center: origin }, box) => {
        for (const { corners, index, axis, sign } of faces[box]) {
          const normal = geo.cross(basis[(axis+1)%3], basis[(axis+2)%3]);
          const scale = sign / (Math.hypot(...normal) || 1);
          for (const c of order) {
            const { p, u, v } = corners[c];
            for (let i=0; i<3; i++) {
              vertices[offset+i] = origin[i] - center[i] + basis[0][i]*p[0] + basis[1][i]*p[1] + basis[2][i]*p[2];
              vertices[offset+i+3] = normal[i]*scale;
            }
            vertices[offset+6] = u;
            vertices[offset+7] = v;
            vertices[offset+8] = index;
            offset += 9;
          }
        }
      });
    }
    update(motion?.poses);
    let radius = motion?.radius || 0;
    if (!motion) {
      const lo = [Infinity, Infinity, Infinity], hi = lo.map(n => -n);
      for (let i=0; i<vertices.length; i+=9) {
        for (let j=0; j<3; j++) {
          lo[j] = Math.min(lo[j], vertices[i+j]);
          hi[j] = Math.max(hi[j], vertices[i+j]);
        }
      }
      for (let j=0; j<3; j++) center[j] = (lo[j]+hi[j])/2;
      for (let i=0; i<vertices.length; i+=9) {
        for (let j=0; j<3; j++) vertices[i+j] -= center[j];
        radius = Math.max(radius, Math.hypot(vertices[i], vertices[i+1], vertices[i+2]));
      }
    }
    radius = Math.max(2,radius);
    const floorY = -center[1] - 0.04;
    const step = radius <= 10 ? 4 : radius <= 28 ? 8 : 16;
    const gridHalf = Math.min(96, Math.max(step * 2, Math.ceil((radius * 1.35) / step) * step));
    const grid = [];
    for (let v = -gridHalf; v <= gridHalf; v += step) {
      const major = v % 16 === 0;
      const isAxis = v === 0;
      const colZ = isAxis ? [0.28, 0.58, 0.92] : major ? [0.48, 0.52, 0.60] : [0.40, 0.44, 0.52];
      const alphaZ = isAxis ? 0.52 : major ? 0.34 : 0.17;
      grid.push(
        v, floorY, -gridHalf, ...colZ, 0, 0, alphaZ,
        v, floorY, gridHalf, ...colZ, 0, 0, alphaZ
      );
      const colX = isAxis ? [0.88, 0.36, 0.36] : major ? [0.48, 0.52, 0.60] : [0.40, 0.44, 0.52];
      const alphaX = isAxis ? 0.52 : major ? 0.34 : 0.17;
      grid.push(
        -gridHalf, floorY, v, ...colX, 0, 0, alphaX,
        gridHalf, floorY, v, ...colX, 0, 0, alphaX
      );
    }
    const camDist = Math.max(radius * 3.5, Math.hypot(gridHalf, floorY, gridHalf) * 2.25);
    return {
      tiles,
      vertices, update,
      gridVertices: new Float32Array(grid),
      radius,
      camDist
    };
  }

  function renderer() {
    const layer = document.createElement('canvas'),
      gl = layer.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });
    if (!gl) throw Error(t('error'));
    const program = gl.createProgram();
    function shader(type, source) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program, sh);
      gl.deleteShader(sh);
    }
    shader(
      gl.VERTEX_SHADER,
      `
      attribute vec3 position;
      attribute vec3 normal;
      attribute vec3 texinfo;
      uniform vec2 angle;
      uniform vec2 pan;
      uniform vec2 scale;
      uniform float camDist;
      uniform float atlasSize;
      varying vec3 vTex;
      varying vec3 vWorldN;
      void main(){
        vec2 s = sin(angle), c = cos(angle);
        float x1 = position.x * c.x - position.z * s.x;
        float z1 = position.x * s.x + position.z * c.x;
        float y2 = position.y * c.y - z1 * s.y;
        float z2 = position.y * s.y + z1 * c.y;
        float w = max(0.18, 1.0 - z2 / camDist);
        gl_Position = vec4(vec2(x1, y2) * scale + pan * w, (-z2 / camDist), w);
        vWorldN = normal;
        vTex = vec3(texinfo.xy / atlasSize, texinfo.z);
      }`
    );
    shader(
      gl.FRAGMENT_SHADER,
      `
      precision highp float;
      varying vec3 vTex;
      varying vec3 vWorldN;
      uniform sampler2D skin;
      uniform bool pick, bare, gridPass, glassPass;
      void main(){
        if (gridPass) {
          gl_FragColor = vec4(vWorldN * vTex.z, vTex.z);
          return;
        }
        vec4 color = bare ? vec4(.74, .77, .81, 1.) : texture2D(skin, vTex.xy);
        if (color.a < .1) discard;
        if (pick) {
          float id = floor(vTex.z + .5);
          gl_FragColor = vec4(mod(id, 256.), floor(id / 256.), 0., 255.) / 255.;
          return;
        }
        // Face UVs run right and down, so outward triangles wind clockwise.
        vec3 n = normalize(vWorldN) * (gl_FrontFacing ? -1.0 : 1.0);
        float shade = dot(n * n, vec3(0.73, n.y > 0.0 ? 1.04 : 0.56, 0.90));
        if (glassPass != (color.a < .999)) discard;
        gl_FragColor = vec4(color.rgb * shade * color.a, color.a);
      }`
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);
    const modelBuf = gl.createBuffer(),
      gridBuf = gl.createBuffer();
    const bindLayout = (buf) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (const [name, count, offset] of [
        ['position', 3, 0],
        ['normal', 3, 12],
        ['texinfo', 3, 24]
      ]) {
        const loc = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, count, gl.FLOAT, false, 36, offset);
      }
    };
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, param, gl.NEAREST);
    // Display adds preview tiles beside the model, so this WebGL 1 texture can be non-power-of-two.
    for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
    const loc = (name) => gl.getUniformLocation(program, name);
    const angle = loc('angle'),
      panLoc = loc('pan'),
      scale = loc('scale'),
      camDistLoc = loc('camDist'),
      pick = loc('pick'),
      bare = loc('bare'),
      glassPass = loc('glassPass'),
      gridPassLoc = loc('gridPass'),
      atlasSize = loc('atlasSize');
    let cached, mesh, animated, lastSource;
    return (spec, source, w, h, view, point, showGrid = false, motion = null) => {
      const ss = point ? 1 : Math.min(2, Math.floor(2560 / Math.max(1, w, h)) >= 2 ? 2 : 1);
      const rw = w * ss,
        rh = h * ss;
      if (layer.width !== rw) layer.width = rw;
      if (layer.height !== rh) layer.height = rh;
      if (cached !== spec || animated !== motion?.center) {
        animated = motion?.center;
        mesh = geometry(spec, motion);
        gl.bindBuffer(gl.ARRAY_BUFFER, modelBuf);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, motion ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.gridVertices, gl.STATIC_DRAW);
        cached = spec;
      } else if (motion) {
        mesh.update(motion.poses);
        gl.bindBuffer(gl.ARRAY_BUFFER, modelBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.vertices);
      }
      if (dirty || source !== lastSource) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        lastSource = source;
        dirty = false;
      }
      gl.uniform1f(atlasSize, source.width || 1);
      gl.viewport(0, 0, rw, rh);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(angle, view.yaw, view.pitch);

      const distance = motion?.ortho ? 10000 : mesh.camDist;
      gl.uniform1f(camDistLoc, distance);
      const fit = (0.78 * Math.min(rw, rh) * view.zoom) / mesh.radius;
      const panY = (view.panY || 0) - (motion?.guiOffset || 0) * fit / rh;
      gl.uniform2f(panLoc, view.panX || 0, panY);
      gl.uniform2f(scale, fit / rw, fit / rh);
      if (motion?.display) {
        // Use the vertex shader's camera for the 2D drag handles and inventory.
        motion.pixelsPerUnit = fit / (2 * ss);
        motion.project = (point, ratio) => {
          const [x,y,z] = point.map((n,i) => n - motion.center[i]);
          const horizontal = x*Math.cos(view.yaw) - z*Math.sin(view.yaw);
          const depth = x*Math.sin(view.yaw) + z*Math.cos(view.yaw);
          const vertical = y*Math.cos(view.pitch) - depth*Math.sin(view.pitch);
          const d = y*Math.sin(view.pitch) + depth*Math.cos(view.pitch);
          const px = motion.pixelsPerUnit / Math.max(0.18, 1-d/distance);
          return [(w*(1+view.panX)/2 + horizontal*px)/ratio, (h*(1-panY)/2 - vertical*px)/ratio];
        };
      }
      gl.uniform1i(bare, spec.noTexture ? 1 : 0);
      gl.uniform1i(pick, point ? 1 : 0);
      gl.uniform1i(gridPassLoc, 0);
      gl.uniform1i(glassPass, 0);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      bindLayout(modelBuf);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.vertices.length / 9);
      if (point) {
        const pixel = new Uint8Array(4);
        gl.readPixels(point[0], h - 1 - point[1], 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return mesh.tiles[pixel[0] + 256 * pixel[1] - 1];
      }
      // Draw translucent surfaces over the opaque interior. Only the outward
      // face of each pane contributes, keeping thin glass from tinting twice.
      if (!spec.noTexture) {
        gl.uniform1i(glassPass, 1);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.FRONT);
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.vertices.length / 9);
        gl.depthMask(true);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
      }
      if (showGrid && mesh.gridVertices.length) {
        gl.uniform1i(gridPassLoc, 1);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        bindLayout(gridBuf);
        gl.drawArrays(gl.LINES, 0, mesh.gridVertices.length / 9);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      return layer;
    };
  }

  const initial = { yaw: 0.62, pitch: 0.31, zoom: 1, panX: 0, panY: 0 };
  let view = { ...initial },
    revision = 0,
    dirty = true,
    render,
    raf = 0,
    drag,
    exporting = false;
  const status = (text) => {
    $('bbStatus').textContent = text;
  };
  const stats = (spec) =>
    spec
      ? t('cubes') +
        ' · ' +
        spec.boxes.length +
        (spec.noTexture ? '' : '   /   UV ' + atlas.width + ' × ' + atlas.height)
      : '';
  function draw(point) {
    const spec = editor.getBBSpec();
    if (!ready() || !root.classList.contains('bb-model') || !canvas.clientWidth) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)),
      h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!point) ctx.clearRect(0, 0, w, h);
    if (!spec) return;
    try {
      render ??= renderer();
      const preview = display.active() && display.preview(atlas);
      const result = preview
        ? render(preview.model, preview.texture, w, h, view, null, false, preview.motion)
        : render(spec, atlas, w, h, view, point, !point, timeline.pose());
      if (point) return result;
      if (preview?.gui) {
        // Match the item's orthographic projection and keep the interface facing the camera.
        const bg = preview.gui;
        const pixel = preview.motion.pixelsPerUnit;
        const x = w * (1 + view.panX) / 2 - bg.width * pixel / 2;
        const y = h * (1 - view.panY) / 2 - (bg.height / 2) * pixel;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bg,x,y,bg.width * pixel,bg.height * pixel);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(result, 0, 0, w, h);
      if (preview) display.drawHandles(ctx,preview,dpr);
      if (preview?.crosshair) {
        ctx.fillStyle = $('bbView').classList.contains('light') ? '#242429' : '#f5f4f2';
        ctx.fillRect(w/2-6*dpr,h/2-dpr/2,12*dpr,dpr);
        ctx.fillRect(w/2-dpr/2,h/2-6*dpr,dpr,12*dpr);
      }
    } catch (error) {
      console.error(error);
      status(t('error'));
    }
  }
  function schedule() {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        draw();
      });
  }
  function reset() {
    view = { ...initial, ...(display.active() ? display.view() : {}) };
    $('bbCamera').value = display.active() ? 'free' : 'angle';
    schedule();
  }
  const display = window.BBenchDisplay.create({ editor, schedule, changed: () => revision++, resetView: reset });
  const timeline = window.createBBTimeline({ editor, schedule, t, changed: () => revision++ });
  function sync() {
    if (!ready()) return;
    const spec = editor.getBBSpec(),
      model = root.classList.contains('bb-model');
    const animation = !!spec && model && root.classList.contains('bb-animation');
    root.classList.toggle('bb-animation', animation);
    timeline.sync(animation);
    const slots = !!spec && model && root.classList.contains('bb-display');
    root.classList.toggle('bb-display', slots);
    display.sync(slots);
    $('bbDisplay').disabled = !spec;
    $('bbDisplay').setAttribute('aria-pressed',String(slots));
    $('bbAnimation').disabled = !spec;
    $('bbAnimation').setAttribute('aria-pressed', String(animation));
    $('bbCanvas').title = t(animation ? 'playback' : slots || spec?.noTexture ? 'bareControls' : 'hint');
    $('bbCanvas').setAttribute('aria-label', $('bbCanvas').title);
    $('bbEmpty').hidden = !!spec;
    $('texgenGridLight').disabled = !spec;
    $('bbView').classList.toggle(
      'light',
      !!spec && $('texgenGridLight').getAttribute('aria-pressed') === 'true'
    );
    $('bbExport').disabled = $('bbSlotJava').disabled = !spec || exporting;
    if (spec) noTexture = !!spec.noTexture;
    syncGenerationSettings(spec);

    $('bbTexture').disabled = !spec || !!spec.noTexture;
    $('bbCamera').disabled = $('bbFit').disabled = !spec;
    $('bbModel').setAttribute('aria-pressed', String(model && !animation && !slots));
    $('bbTexture').setAttribute('aria-pressed', String(!model));
    $('bbStats').textContent = stats(spec);
    const face = !model && editor.bbFace();
    status(
      slots ? display.t('status') : animation ? t('playback') : model && spec ? t(spec.noTexture ? 'bareControls' : 'hint') : face ? face.key + ' · ' + face.side : ''
    );
    $('texgenAiPrompt').placeholder = t('prompt');
    $('texgenAiPrompt').setAttribute('aria-label', t('prompt'));
    if (model) schedule();
  }
  let priorView;
  function mode(model, animation = false, slots = false) {
    const switchSlots = display.active() !== slots;
    const switched = root.classList.contains('bb-model') !== model || timeline.active() !== animation || switchSlots;
    if (switchSlots && slots) priorView = { view, camera: $('bbCamera').value };
    root.classList.toggle('bb-display', slots);
    if (switched) revision++;
    root.classList.toggle('bb-animation', animation);
    root.classList.toggle('bb-model', model);
    sync();
    if (switchSlots && slots) reset();
    if (switchSlots && !slots && priorView) {
      view = priorView.view;
      $('bbCamera').value = priorView.camera;
      priorView = null;
    }
    if (switched) window.BurnStudioTexGenAI?.refreshBBMode();
    (model ? canvas : atlas).focus({ preventScroll: true });
  }
  function localize() {
    for (const node of document.querySelectorAll('[data-bb]')) node.textContent = t(node.dataset.bb);
    for (const [id, key] of [
      ['bbCamera', 'camera'],
      ['bbFit', 'fit'],
      ['bbCanvas', 'hint']
    ]) {
      $(id).title = t(key);
      $(id).setAttribute('aria-label', t(key));
    }

    $('bbBare').title = t('bareHint');
    $('bbImportLibrary').title = $('bbImport').title = t('importHint');
    sync();
  }
  function apply(reply, context = {}) {
    if (context.view === 'display' || display.active()) return display.apply(reply);
    if (context.view === 'animation' || timeline.active()) return timeline.apply(reply);
    if (
      context.view === 'texture' &&
      (reply.mode !== 'edit' || reply.steps.some((s) => !/^\s*(mat|paint|drop\s+paint)\s/.test(s)))
    )
      throw Error('Texture mode locks geometry. Return edit using mat, paint or drop paint only.');
    if (
      context.face &&
      reply.steps.some((s) => {
        const [op, key, side] = s.trim().split(/\s+/);
        return op !== 'paint' || key !== context.face.key || side !== context.face.side;
      })
    )
      throw Error('Use paint only on ' + context.face.key + ' ' + context.face.side);
    const prior = reply.mode === 'edit' ? editor.getBBSpec() : null;
    const fitSlots = !prior && context.view === 'model' && context.autoDisplay;
    const result = window.BBenchDisplay.compile(reply.steps, prior,
      steps => plan.compile(steps, prior, atlas), fitSlots && display.autoFit);
    result.spec.noTexture = noTexture;
    editor.applyBB(result.spec, result.atlas);
    if (!prior) reset();
    mode(context.view !== 'texture');
    if (context.face) {
      const box = result.spec.boxes.find((b) => b.key === context.face.key);
      editor.selectBBFace(box.uv[context.face.side]);
      status(context.face.key + ' · ' + context.face.side);
    }
    return stats(result.spec) + (fitSlots ? '   /   ' + t('display') + ' · ' + Object.keys(result.spec.display).length : '');
  }
  $('bbLarge').checked = plan.limits().cubes > 128;
  $('bbLarge').onchange = (event) => {
    plan.setLarge(event.target.checked);
    revision++;
    sync();
  };
  const displayPreference = 'burnstudio_bb_auto_display_v1';
  let autoDisplay = false;
  try { autoDisplay = localStorage.getItem(displayPreference) === '1'; } catch {}
  function modelView() {
    return ready() && root.classList.contains('bb-model') && !timeline.active() && !display.active();
  }
  function syncGenerationSettings(spec) {
    const button = $('texgenAiBBSettings');
    button.classList.toggle('is-on', autoDisplay || noTexture);
    button.title = t('generationSettings');
    $('bbBare').setAttribute('aria-checked', String(noTexture));
    button.setAttribute('aria-label', button.title);
    $('bbAutoDisplay').setAttribute('aria-checked', String(autoDisplay));
    $('bbFillDisplay').hidden = !spec;
    $('bbFillDisplay').disabled = !spec || !display.hasEmptySlots(spec);
  }
  $('bbAutoDisplay').onclick = () => {
    autoDisplay = !autoDisplay;
    try { localStorage.setItem(displayPreference, autoDisplay ? '1' : '0'); } catch {}
    syncGenerationSettings(editor.getBBSpec());
  };
  $('bbFillDisplay').onclick = () => {
    const spec = editor.getBBSpec();
    if (!modelView() || !spec || !display.hasEmptySlots(spec)) return;
    const slots = { ...display.autoFit(spec), ...spec.display };
    editor.applyBB({ ...spec, display: slots }, editor.aiCanvas());
    $('texgenAiBBDialog').close();
    mode(true,false,true);
  };
  let noTexture = false;
  $('bbBare').onclick = () => setNoTexture(!noTexture);
  function setNoTexture(value) {
    if (value === noTexture) return;
    const spec = editor.getBBSpec();
    if (spec) editor.applyBB({ ...spec, noTexture: value }, editor.aiCanvas());
    noTexture = value;
    syncGenerationSettings(editor.getBBSpec());
    revision++;
  }
  $('bbDisplay').onclick = () => mode(true, false, true);
  $('bbAnimation').onclick = () => mode(true, true);
  $('bbModel').onclick = () => mode(true);
  $('bbTexture').onclick = () => {
    mode(false);
    editor.selectBBFace(null);
  };
  $('bbPng').onclick = () => $('texgenSave').click();
  for (const [id, steps] of [['bbCameraSample', camera], ['bbHeadphones', headphones], ['bbSample', lantern]]) {
    $(id).onclick = () => apply({ mode: 'replace', steps });
  }
  $('bbAsk').onclick = () => {
    if ($('texgenAiToggle').getAttribute('aria-expanded') !== 'true') $('texgenAiToggle').click();
    $('texgenAiPrompt').focus();
  };
  $('bbReference').onclick = () => {
    $('bbAsk').click();
    $('texgenAiAttach').click();
  };
  $('bbView').ondragover = (e) => {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  };
  $('bbView').ondrop = (e) => {
    e.preventDefault();
    if (!e.dataTransfer.files.length) return;
    if ([...e.dataTransfer.files].some((f) => /\.bbmodel$/i.test(f.name))) {
      window.BurnStudioTexGenProjects.importModel([...e.dataTransfer.files]);
      return;
    }
    $('bbAsk').click();
    window.BurnStudioTexGenAI.addAttachments([...e.dataTransfer.files]);
  };
  $('bbFit').onclick = reset;
  $('bbCamera').onchange = (e) => {
    const [yaw, pitch] = {
      angle: [initial.yaw, initial.pitch],
      front: [0, 0],
      side: [Math.PI / 2, 0],
      back: [Math.PI, 0],
      top: [0, Math.PI / 2]
    }[e.target.value];
    view = { yaw, pitch, zoom: 1, panX: 0, panY: 0 };
    schedule();
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    if (!editor.getBBSpec()) return;
    const pan = e.button === 1 || e.button === 2 || e.shiftKey;
    const axis = !pan && display.hit(e.offsetX, e.offsetY);
    drag = { x: e.clientX, y: e.clientY, pan, ...view, axis: axis && display.startMove(axis) };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) {
      canvas.style.cursor = display.hit(e.offsetX,e.offsetY) ? 'move' : '';
      return;
    }
    if (drag.axis) return drag.axis.move(e.clientX-drag.x, e.clientY-drag.y);
    if (drag.pan) {
      const cw = Math.max(1, canvas.clientWidth),
        ch = Math.max(1, canvas.clientHeight);
      view.panX = Math.max(-1.5, Math.min(1.5, drag.panX + ((e.clientX - drag.x) * 2) / cw));
      view.panY = Math.max(-1.5, Math.min(1.5, drag.panY - ((e.clientY - drag.y) * 2) / ch));
    } else {
      view.yaw = drag.yaw + (drag.x - e.clientX) * 0.01;
      view.pitch = Math.min(Math.PI / 2, Math.max(-Math.PI / 2, drag.pitch + (e.clientY - drag.y) * 0.01));
      $('bbCamera').value = 'free';
    }
    schedule();
  };
  canvas.onpointercancel = () => {
    if (drag?.axis) drag.axis.end(true);
    drag = null;
  };
  canvas.onlostpointercapture = () => {
    if (drag?.axis) drag.axis.end(false);
    drag = null;
    canvas.style.cursor = '';
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    view.zoom = Math.min(8, Math.max(0.25, view.zoom * Math.exp(-e.deltaY * 0.001)));
    schedule();
  };
  canvas.onkeydown = (e) => {
    if (!ready() || !root.classList.contains('bb-model') || !editor.getBBSpec()) return;
    if (e.key === 'Escape' && drag?.axis) {
      drag.axis.end(true);
      drag = null;
      return;
    }
    if (e.key === 'f' || e.key === 'F' || e.key === 'r' || e.key === 'R' || e.key === 'Home') {
      e.preventDefault();
      reset();
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      const step = e.shiftKey ? 0.05 : 0.14;
      if (e.key === 'ArrowLeft') view.yaw -= step;
      if (e.key === 'ArrowRight') view.yaw += step;
      if (e.key === 'ArrowUp') view.pitch = Math.min(Math.PI / 2, view.pitch + step);
      if (e.key === 'ArrowDown') view.pitch = Math.max(-Math.PI / 2, view.pitch - step);
      $('bbCamera').value = 'free';
      schedule();
    }
  };
  canvas.ondblclick = (e) => {
    if (display.active() || timeline.active() || editor.getBBSpec()?.noTexture) return reset();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const hit = draw([Math.floor(e.offsetX * dpr), Math.floor(e.offsetY * dpr)]);
    if (!hit) {
      reset();
      return;
    }
    mode(false);
    editor.selectBBFace(hit.rect);
    status(hit.key + ' · ' + editor.bbFace()?.side);
  };
  new ResizeObserver(schedule).observe(canvas);
  window.addEventListener('texgen:imagechange', () => {
    if (!ready()) return;
    revision++;
    dirty = true;
    if (!editor.getBBSpec() || editor.getBBSpec().noTexture) root.classList.add('bb-model');
    sync();
  });
  $('texgenGridLight').addEventListener('click', () => {
    if (ready()) sync();
  });
  $('bbSlotJava').onclick = () => exportModel(true);
  $('bbExport').onclick = () => exportModel(false);
  async function exportModel(java) {
    if (!ready() || exporting || !editor.getBBSpec()) return;
    const token = revision;
    exporting = true;
    $('bbExport').disabled = $('bbSlotJava').disabled = true;
    try {
      const name = editor.getCanvasName() + (java ? '-Java' : ''),
        model = plan.model(editor.getBBSpec(), name, atlas, java);
      const invoke = window.__TAURI__?.core?.invoke;
      let saved;
      if (invoke) saved = await invoke('save_texgen_model', { name, model });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(model)], { type: 'application/json' }));
        a.download = name + '.bbmodel';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        saved = true;
      }
      if (saved && revision === token) status(t('saved'));
    } catch (error) {
      if (revision === token) status(t('failed') + ' · ' + String(error));
    } finally {
      exporting = false;
      $('bbExport').disabled = $('bbSlotJava').disabled = !editor.getBBSpec();
    }
  };
  window.BBenchGen = {
    library,
    localize,
    t,
    ready,
    revision: () => revision,
    noTexture: () => noTexture,
    setNoTexture,
    modelView,
    apply,
    connectSource() {
      const spec = editor.getBBSpec();
      if (!spec) return;
      const pixels = editor.aiCanvas().data;
      const chunks = [];
      for (let i=0; i<pixels.length; i+=32768) chunks.push(String.fromCharCode(...pixels.subarray(i,i+32768)));
      return {type:'burnstudio-bb-v1',spec:structuredClone(spec),rgba:btoa(chunks.join(''))};
    },
    applyConnected(project, check) {
      const old = project.spec;
      if (project.type !== 'burnstudio-bb-v1' || !old?.boxes?.length ||
          old.boxes.length > 1024 || old.groups?.length > 320 || ![1,2].includes(old.texelsPerUnit ?? 2))
        throw Error('BBenchGen');
      const large = plan.limits().cubes > 128;
      let restored;
      try {
        plan.setLarge(large || old.boxes.length > 128 || old.groups.length > 80);
        restored = plan.compile(old.steps,null,null,{...old,texelsPerUnit:old.texelsPerUnit ?? 2});
      } finally { plan.setLarge(large); }
      const {spec,atlas:bitmap} = restored;
      const bytes = atob(project.rgba);
      if (bytes.length !== bitmap.data.length || spec.boxes.length !== old.boxes.length ||
          spec.boxes.some((box,i) => JSON.stringify(box.uv) !== JSON.stringify(old.boxes[i].uv))) throw Error('UV');
      for (let i=0;i<bytes.length;i++) bitmap.data[i]=bytes.charCodeAt(i);
      spec.noTexture = !!old.noTexture;
      if (old.display) spec.display = window.BBenchDisplay.read(old.display);
      if (old.clips?.length) {
        spec.clips = old.clips.map(c => window.BBenchMotion.parse(spec,c.steps,true));
        spec.activeClip = old.activeClip;
      }
      const prior = editor.getBBSpec();
      if (prior && !modelView()) {
        const geometry = model => JSON.stringify([model.groups,model.boxes.map(b => [b.key,b.center,b.size,b.rot,b.uv])]);
        if (geometry(prior) !== geometry(spec)) throw Error('BBenchGen · ' + t('model'));
        if (!timeline.active() && !display.active()) {
          const current = editor.aiCanvas();
          const face = editor.bbFace();
          if (bitmap.width !== current.width || bitmap.height !== current.height || spec.noTexture) throw Error('UV');
          if (face) {
            const rect = prior.boxes.find(b => b.key === face.key).uv[face.side];
            const [x0,y0,x1,y1] = rect;
            for (let y=0;y<bitmap.height;y++) for (let x=0;x<bitmap.width;x++) {
              if (x>=x0 && x<x1 && y>=y0 && y<y1) continue;
              const offset = (y*bitmap.width+x)*4;
              bitmap.data.set(current.data.subarray(offset,offset+4),offset);
            }
          }
          check();
          editor.applyBB(prior,bitmap);
          if (face) editor.selectBBFace(prior.boxes.find(b => b.key === face.key).uv[face.side]);
          sync();
          return;
        }
        if (timeline.active() || display.active()) {
          const field = timeline.active() ? {clips:spec.clips,activeClip:spec.activeClip} : {display:spec.display};
          check();
          editor.applyBB({...prior,...field},editor.aiCanvas());
          sync();
          return;
        }
      }
      check();
      editor.applyBB(spec,bitmap);
      reset();
      mode(true);
    },
    picking: () => false,
    open() {
      priorView = null;
      display.sync(false);
      display.open();
      noTexture = !!editor.getBBSpec()?.noTexture;
      dirty = true;
      reset();
      mode(true);
    },
    selectionChanged() {
      if (ready() && !root.classList.contains('bb-model')) {
        revision++;
        sync();
      }
    },
    context(text = '') {
      if (display.active()) return display.context();
      if (timeline.active()) return timeline.context();
      const spec = editor.getBBSpec(),
        model = root.classList.contains('bb-model');
      const context = {
        steps: spec?.steps || [],
        display: spec?.display,
        view: model ? 'model' : 'texture',
        limits: plan.limits(spec),
        noTexture
      };
      if (model && autoDisplay) context.autoDisplay = true;
      if (!spec) {
        if (model && /(?:^|[^а-яёa-z])(?:гелик[а-яё]*|геленд[а-яё]*|g[ -]?(?:class|wagen|wagon|63|65|550|500)|gel[aä]ndewagen)(?![а-яёa-z0-9])/i.test(text))
          context.suvBase = window.BBenchSUV();
        if (!noTexture) {
          if (/наушник|гарнитур|headphones?|headset|g[ -]?435/i.test(text)) context.example = headphones;
          else if (/фотоаппарат|камер[аыуеой]|\bcamera\b|\bdslr\b/i.test(text)) context.example = camera;
          else if (/фонар|lantern/i.test(text)) context.example = lantern;
        }
      }
      if (!model && spec) context.face = editor.bbFace();
      if (spec?.boxes.some((b) => b.sourceSizes)) {
        context.imported = true;
        context.transforms = [
          ...spec.groups.filter((g) => g.rotation).map((g) => ({ id: g.key, rotation: g.rotation })),
          ...spec.boxes
            .filter((b) => b.origin && b.rot.some(Boolean))
            .map((b) => ({ id: b.key, pivot: b.origin }))
        ];
      }
      return context;
    },
    starters: () =>
      (display.active() ? ['fitSlot','fitHands','fitFloor'] : timeline.active() ? ['spin', 'jump', 'action'] : ['lantern', 'fox', 'chest']).map((k, i) => ({
        text: t(k),
        kind: 'bb',
        count: '1',
        tag: ['01', '02', '03'][i]
      })),
    views() {
      const spec = editor.getBBSpec();
      if (!spec || !ready()) return null;
      render ??= renderer();
      const c = document.createElement('canvas');
      c.width = c.height = 768;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#24252a';
      ctx.fillRect(0, 0, 768, 768);
      const angles = [
        { ...initial, label: '3/4' },
        { yaw: 0, pitch: 0, label: 'FRONT (+Z)' },
        { yaw: Math.PI / 2, pitch: 0, label: 'SIDE (+X)' },
        { yaw: Math.PI, pitch: 0.25, label: 'BACK (-Z)' }
      ];
      ctx.font = '600 13px sans-serif';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      angles.forEach((angle, i) => {
        const ox = (i % 2) * 384,
          oy = Math.floor(i / 2) * 384;
        ctx.drawImage(
          render(spec, atlas, 384, 384, { ...angle, zoom: 1, panX: 0, panY: 0 }, null, false),
          ox,
          oy,
          384,
          384
        );
        ctx.fillStyle = 'rgba(245, 244, 242, 0.72)';
        ctx.fillText(angle.label, ox + 12, oy + 22);
      });
      return { kind: 'image', name: t('views'), src: c.toDataURL() };
    },
    thumbnail(spec, image) {
      try {
        render ??= renderer();
        const c = document.createElement('canvas');
        c.width = 240;
        c.height = 144;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(render(spec, image, 240, 144, initial, null, false), 0, 0, 240, 144);
        return { width: 240, height: 144, pixels: ctx.getImageData(0, 0, 240, 144).data };
      } catch {
        return null;
      }
    }
  };
  localize();
})();
