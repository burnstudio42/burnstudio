(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const allowed = new Set(['image/png', 'image/jpeg', 'image/webp']);

  function png(image) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  async function decode(source, maxSide = 512, pixelated = false) {
    const img = new Image();
    img.src = source;
    await img.decode();
    if (!img.naturalWidth || img.naturalWidth * img.naturalHeight > 24_000_000) throw Error('fileSize');
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (pixelated) ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  async function attachment(file, maxSide = 512) {
    if (!allowed.has(file.type)) throw Error('imageFile');
    if (file.size > 12_000_000) throw Error('fileSize');
    const url = URL.createObjectURL(file);
    try {
      let src = png(await decode(url, maxSide));
      // Leave space for four attachments, references and the prompt in the IPC request.
      if (src.length > 1300000) src = png(await decode(url, 512));
      return { name: file.name, src, kind: 'image' };
    }
    finally { URL.revokeObjectURL(url); }
  }

  const dialog = $('texgenAiAttachmentEditor');
  const stage = $('texgenAiEditCanvas');
  const ctx = stage.getContext('2d', { willReadFrequently: true });
  const undo = $('texgenAiEditUndo');
  let history = [], pointer, writeAttachment, editKind, editSequence = 0;

  function restore(image) {
    stage.width = image.width;
    stage.height = image.height;
    ctx.putImageData(image, 0, 0);
  }

  function snapshot() { return ctx.getImageData(0, 0, stage.width, stage.height); }

  function point(event) {
    const r = stage.getBoundingClientRect();
    return [
      Math.max(0, Math.min(stage.width - 1, Math.floor((event.clientX - r.left) * stage.width / r.width))),
      Math.max(0, Math.min(stage.height - 1, Math.floor((event.clientY - r.top) * stage.height / r.height)))
    ];
  }

  function rectangle(from, to) {
    return [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.abs(from[0] - to[0]) + 1, Math.abs(from[1] - to[1]) + 1];
  }

  function mark(to) {
    const { tool, start, before, previous } = pointer;
    if (tool === 'crop') {
      ctx.putImageData(before, 0, 0);
      ctx.strokeStyle = '#fff';
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(...rectangle(start, to));
      ctx.setLineDash([]);
    } else {
      ctx.save();
      ctx.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over';
      ctx.strokeStyle = ctx.fillStyle = $('texgenAiEditColor').value;
      ctx.lineWidth = Math.max(1, Math.min(40, Number($('texgenAiEditSize').value) || 4));
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (previous[0] === to[0] && previous[1] === to[1]) {
        ctx.arc(to[0] + 0.5, to[1] + 0.5, ctx.lineWidth / 2, 0, 2 * Math.PI);
        ctx.fill();
      } else {
        ctx.moveTo(previous[0] + 0.5, previous[1] + 0.5);
        ctx.lineTo(to[0] + 0.5, to[1] + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }
    pointer.previous = to;
  }

  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer) return;
    const start = point(event);
    pointer = { id: event.pointerId, tool: $('texgenAiEditTool').value, start, previous: start, before: snapshot() };
    stage.setPointerCapture(event.pointerId);
    if (pointer.tool !== 'crop') mark(start);
  });
  stage.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId) mark(point(event));
  });
  stage.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    const { before, tool, start } = pointer;
    const end = point(event);
    if (tool === 'crop') {
      ctx.putImageData(before, 0, 0);
      if (start[0] === end[0] && start[1] === end[1]) { pointer = null; return; }
      restore(ctx.getImageData(...rectangle(start, end)));
    } else mark(end);
    pointer = null;
    history.push(before);
    if (history.length > 12) history.shift();
    undo.disabled = false;
  });
  function discardStroke(event) {
    if (pointer?.id !== event.pointerId) return;
    restore(pointer.before);
    pointer = null;
  }
  stage.addEventListener('pointercancel', discardStroke);
  stage.addEventListener('lostpointercapture', discardStroke);
  undo.addEventListener('click', () => {
    if (!pointer && history.length) restore(history.pop());
    undo.disabled = !history.length;
  });
  $('texgenAiEditSave').addEventListener('click', () => {
    if (pointer || !writeAttachment) return;
    const image = snapshot();
    const grid = editKind === 'sketch' && Math.max(image.width, image.height) <= 128
      ? window.BurnStudioTextureRecipe.pack(image) : undefined;
    writeAttachment({ src: png(image), grid, kind: editKind }, image);
    dialog.close();
  });
  dialog.addEventListener('close', () => { pointer = null; writeAttachment = null; });

  async function edit(item, save) {
    const sequence = ++editSequence;
    const image = await decode(item.src);
    if (sequence !== editSequence) return;
    restore(image);
    undo.disabled = true;
    history = [];
    editKind = item.kind;
    writeAttachment = save;
    if (!dialog.open) dialog.showModal();
  }

  const blocks = {
    stone: 'stone rock granite камень каменный скала гранит',
    cobblestone: 'cobble stone rough булыжник камень грубый',
    stone_bricks: 'stone brick wall каменный кирпич кладка',
    bricks: 'brick clay masonry кирпич глина кладка',
    oak_planks: 'oak wood plank board дуб дерево доски',
    spruce_planks: 'spruce wood dark plank ель дерево доски',
    dirt: 'dirt soil earth ground земля почва грунт',
    grass_block_top: 'grass leaf turf трава дёрн дерн',
    sand: 'sand beach desert песок пустыня',
    obsidian: 'obsidian volcanic glass обсидиан вулканическое стекло',
    diamond_ore: 'diamond ore crystal алмаз руда кристалл',
    iron_ore: 'iron ore metal железо руда металл',
    ice: 'ice frozen frost лёд лед мороз',
    snow: 'snow white снег белый',
    glowstone: 'glowstone gold light glowing светокамень светящийся',
    moss_block: 'moss mossy green мох мшистый зелёный'
  };
  const words = text => String(text).toLowerCase().replaceAll('ё', 'е').match(/[\p{L}\p{N}]{2,}/gu) || [];
  const bilingualMap = [
    [/^(?:метал|желез|сталь|хром|серебр)/, ['iron', 'metal', 'steel', 'ingot']],
    [/^(?:золот|злат)/, ['gold', 'golden']],
    [/^(?:медн|медь|бронз)/, ['copper', 'bronze']],
    [/^(?:алмаз)/, ['diamond']],
    [/^(?:изумруд)/, ['emerald']],
    [/^(?:незерит)/, ['netherite']],
    [/^(?:редстоун)/, ['redstone']],
    [/^(?:лазурит)/, ['lapis']],
    [/^(?:кварц)/, ['quartz']],
    [/^(?:аметист)/, ['amethyst']],
    [/^(?:обсидиан)/, ['obsidian']],
    [/^(?:угол|угл)/, ['coal', 'charcoal']],
    [/^(?:дерев|древ|дуб|берез|ель|сосн|акац)/, ['wood', 'wooden', 'oak', 'birch', 'spruce', 'log', 'planks', 'stick', 'vines', 'sections']],
    [/^(?:камен|камн|булыж|гранит|сланец|черепиц)/, ['stone', 'cobble', 'cobblestone', 'granite', 'deepslate', 'slate']],
    [/^(?:крыш|кровл|козыр|навес|дом|хижин|изб|коттедж|крыльц)/, ['roof', 'canopy', 'stall', 'house', 'estate', 'market', 'deluxe']],
    [/^(?:секц|балк|перегород|окон|панел)/, ['sections', 'panels', 'wood', 'frame']],
    [/^(?:стекл|хрустал)/, ['glass', 'crystal', 'bottle', 'flask']],
    [/^(?:палк|стерж|прут|трост|жезл|древк)/, ['stick', 'rod', 'wand', 'staff', 'handle']],
    [/^(?:меч|клинок|сабл|катан)/, ['sword', 'blade']],
    [/^(?:кирк)/, ['pickaxe']],
    [/^(?:топор|секир)/, ['axe']],
    [/^(?:лопат)/, ['shovel']],
    [/^(?:мотыг)/, ['hoe']],
    [/^(?:копь|трезуб|пик)/, ['spear', 'trident']],
    [/^(?:лук|арбалет|стрел)/, ['bow', 'crossbow', 'arrow']],
    [/^(?:щит)/, ['shield']],
    [/^(?:брон|шлем|кирас|нагруд|понож|ботин|сапог)/, ['armor', 'helmet', 'chestplate', 'leggings', 'boots']],
    [/^(?:груш)/, ['pear', 'fruit', 'apple']],
    [/^(?:яблок)/, ['apple', 'fruit']],
    [/^(?:ягод|вишн|клубн)/, ['berry', 'berries', 'cherry', 'fruit']],
    [/^(?:морков|арбуз|тыкв|хлеб|пирог|сыр|мяс|рыб|ед)/, ['carrot', 'melon', 'pumpkin', 'bread', 'pie', 'meat', 'fish', 'food']],
    [/^(?:зель|колб|флакон|бутыл|пузыр|эликсир)/, ['potion', 'bottle', 'flask']],
    [/^(?:ключ)/, ['key', 'keys']],
    [/^(?:монет)/, ['coin', 'gold']],
    [/^(?:кольц|амулет|самоцвет|кристалл)/, ['ring', 'gem', 'crystal', 'amethyst', 'charms']],
    [/^(?:фонар|ламп|свеч|факел|огн|эмбер|плам)/, ['lantern', 'torch', 'candle', 'blaze', 'fire', 'ember']],
    [/^(?:книг|свит|фолиант|журнал|пергамент|карт)/, ['book', 'scroll', 'journal', 'parchment', 'map', 'quest']],
    [/^(?:цвет|роза|тюльп|лист|мох|мшист|трав|лиан|луг)/, ['flower', 'leaf', 'leaves', 'moss', 'mossy', 'grass', 'vines', 'meadow']],
    [/^(?:кирпич|кладк)/, ['brick', 'bricks']],
    [/^(?:руд)/, ['ore']],
    [/^(?:доск)/, ['planks', 'plank', 'wooden']],
    [/^(?:сундук|ящик|бочк)/, ['chest', 'crate', 'barrel']],
    [/^(?:желт|золот|латун|мед|янтар|тепл)/, ['yellow', 'gold', 'brass', 'copper', 'amber', 'warm']],
    [/^(?:зелен|изумруд)/, ['green', 'emerald', 'moss']],
    [/^(?:красн|алый|борд|рубин)/, ['red', 'redstone', 'crimson', 'warm']],
    [/^(?:син|голуб|бирюз|лед|мороз|зим)/, ['blue', 'cyan', 'ice', 'frost', 'winter']],
    [/^(?:фиолет|магич|чар|неоно|лилов|кибер|терминал|элт)/, ['purple', 'violet', 'amethyst', 'enchanted', 'neon', 'crt', 'terminal', 'cyber']],
    [/^(?:розов|пастел|мил|конфет)/, ['pink', 'pastel', 'violet', 'cute']],
    [/^(?:хэллоуин|тыкв|жутк|мрачн|темн)/, ['halloween', 'pumpkin', 'dark', 'night']],
    [/^(?:торгов|магазин|аукцион|обмен|лавк|рынок|витрин|банк)/, ['trade', 'shop', 'auction', 'market', 'stall', 'bank', 'marketplace']],
    [/^(?:рпг|фэнтез|средневеков|рыцар|навык|квест)/, ['rpg', 'fantasy', 'medieval', 'skills', 'quest']],
    [/^(?:скин|персонаж|герой|девушк|парен|человек)/, ['skin', 'character', 'outfit']],
    [/^(?:волос|челк|чёлк|пряд|прическ|причёск|косич|хвост)/, ['hair', 'hairstyle', 'blonde', 'brunette', 'bangs']],
    [/^(?:худи|толстовк|свитер|кофт|куртк|пальто|плащ|пиджак|мундир|жилет|рубаш|комбинезон)/, ['hoodie', 'sweater', 'jacket', 'coat', 'cloak', 'uniform', 'vest', 'shirt', 'overalls']],
    [/^(?:брюк|штан|джинс|шорт|ботин|сапог|обув|перчатк|манжет|шарф|пояс|ремен)/, ['pants', 'jeans', 'shorts', 'boots', 'gloves', 'cuffs', 'scarf', 'belt']],
    [/^(?:киборг|робот|техн|визор|кибер)/, ['cyborg', 'cyber', 'visor', 'tech', 'neon']],
    [/^(?:рыцар|доспех|лат|шлем|корон|ведьм|маг|фея|клоун|скелет|муми|призрак)/, ['knight', 'armor', 'helmet', 'crown', 'witch', 'fairy', 'clown', 'skeleton', 'mummy', 'phantom']],
    [/^(?:садовник|следопыт|путник|пират|водолаз|гольф|матрос)/, ['gardener', 'ranger', 'traveler', 'diver', 'sailor', 'casual']],
    [/^(?:ушк|рог|рожк|кошач|заяч|звер|динозавр)/, ['ears', 'horns', 'bunny', 'animal', 'dinosaur']],
    [/^(?:тонк|алекс|худо)/, ['slim', 'alex']],
    [/^(?:обыч|стив|широк)/, ['classic', 'steve', 'wide']],
    [/^(?:рыж|оранж|медн)/, ['orange', 'copper', 'ginger']],
    [/^(?:бел|серебр|светл|кремов)/, ['white', 'silver', 'light', 'cream']],
    [/^(?:черн|тёмн|темн|графит)/, ['black', 'dark', 'graphite', 'goth']]
  ];

  function queryWords(text) {
    const out = new Set();
    for (const token of words(text)) {
      if (token.length >= 3) out.add(token);
      for (const [pattern, aliases] of bilingualMap) {
        if (pattern.test(token)) {
          for (const alias of aliases) out.add(alias);
        }
      }
    }
    return out;
  }

  function score(query, text) {
    const candidates = new Set(words(text));
    return [...query].reduce((total, word) => total + (candidates.has(word) ? 2 :
      word.length >= 5 && [...candidates].some(value => value.startsWith(word.slice(0, 4))) ? 1 : 0), 0);
  }

  function bitmapDataUrl(bmp, sx = 0, sy = 0, sw = bmp.width, sh = bmp.height, outSize = 32) {
    const canvas = document.createElement('canvas');
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, outSize, outSize);
    return canvas.toDataURL();
  }

  async function references(prompt, kind, invoke, options = {}) {
    const { blockAtlas = null, limit = 3 } = options;
    const query = queryWords(prompt);
    if (!query.size) return [];
    const wantItems = kind === 'item' || kind === 'both';
    const wantBlocks = kind === 'block' || kind === 'both';
    const folder = invoke('ai_reference_index').catch(() => null);
    const catalog = wantItems && window.BurnStudioCatalog ? window.BurnStudioCatalog.loadItems().catch(() => null) : Promise.resolve(null);
    const [index, items] = await Promise.all([folder, catalog]);
    const choices = [];
    if (index) {
      const sections = new Map();
      let section = '';
      for (const line of index.description.split(/\r?\n/)) {
        const heading = /^#{1,6}\s+(.+)$/.exec(line);
        if (heading) section = heading[1].trim().replace(/^`|`$/g, '').toLowerCase();
        else sections.set(section, ((sections.get(section) || '') + ' ' + line.trim()).slice(0, 1600));
      }
      for (const name of index.files) {
        const key = name.toLowerCase();
        const description = sections.get(key) || sections.get(key.replace(/\.[^.]+$/, '')) || sections.get('') || '';
        const rank = score(query, name) * 2 + score(query, description);
        if (rank) choices.push({ id: 'folder:' + name, sourceKind: 'folder', name, description, rank, load: () => invoke('ai_reference_read', { name }) });
      }
    }
    if (items) {
      for (const group of items.groups) {
        const name = window.BurnStudioCatalog.itemName(items, group.id);
        const rank = score(query, name + ' ' + group.id) * 2 + (options.prefer === 'item' ? 0.5 : 0);
        if (rank >= 1) choices.push({
          id: 'item:' + group.id, sourceKind: 'item', name, description: 'Minecraft item: ' + group.id, rank,
          load: async () => (await window.BurnStudioSceneImport.itemTexture(items, group.variants[0])).toDataURL()
        });
      }
    }
    if (wantBlocks) {
      if (blockAtlas?.materials?.length) {
        const isRu = document.documentElement.lang === 'ru';
        const sz = blockAtlas.iconSize || 32;
        for (const mat of blockAtlas.materials) {
          const rank = score(query, mat.search || `${mat.id} ${mat.en} ${mat.ru}`) * 2 + (options.prefer === 'block' ? 0.5 : 0);
          if (rank >= 1) choices.push({
            id: 'block:' + mat.id, sourceKind: 'block',
            name: (isRu ? mat.ru : mat.en) || mat.id,
            description: 'Minecraft block: ' + mat.id, rank,
            load: async () => bitmapDataUrl(blockAtlas.iconBitmap, mat.col * sz, mat.row * sz, sz, sz, sz)
          });
        }
      } else {
        for (const [name, terms] of Object.entries(blocks)) {
          const rank = score(query, terms) * 2;
          if (rank) choices.push({
            id: 'block:' + name, sourceKind: 'block', name, description: 'Minecraft block: ' + name, rank,
            load: async () => {
              const result = await invoke('load_block_textures', { names: [name] });
              if (!result.textures[name]) throw Error('folder');
              return 'data:image/png;base64,' + result.textures[name];
            }
          });
        }
      }
    }
    choices.sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name));
    const top = await Promise.allSettled(choices.slice(0, limit).map(async choice => {
      const image = await decode(await choice.load(), 128);
      return { id: choice.id, sourceKind: choice.sourceKind, name: choice.name, src: png(image), description: choice.description,
        grid: window.BurnStudioTextureRecipe.pack(image), kind: 'reference', rank: choice.rank };
    }));
    return top.filter(result => result.status === 'fulfilled').map(result => result.value);
  }

  let examplePacksPromise = null;
  function parsePackSections(markdown) {
    const sections = new Map();
    if (!markdown || typeof markdown !== 'string') return sections;
    let current = '';
    for (const line of markdown.split(/\r?\n/)) {
      const heading = /^##\s+(.+?)\s*$/.exec(line);
      if (heading) {
        current = heading[1].trim().replace(/^`|`$/g, '');
      } else if (current && line.trim()) {
        const prev = sections.get(current) || '';
        sections.set(current, (prev ? prev + ' ' : '') + line.trim());
      }
    }
    return sections;
  }

  function loadExamplePacks(invoke) {
    if (!invoke) return Promise.resolve([]);
    examplePacksPromise ??= invoke('ai_example_packs')
      .then(list => Array.isArray(list) ? list.map(pack => ({
        id: String(pack.id || ''),
        files: Array.isArray(pack.files) ? pack.files : [],
        sections: parsePackSections(pack.description || '')
      })).filter(p => p.id && p.files.length) : [])
      .catch(() => []);
    return examplePacksPromise;
  }

  const blockNamePattern = /(?:planks|log|stone|bricks|cobble|deepslate|granite|diorite|andesite|ore|wool|terracotta|concrete|glass|leaves|sand|dirt|grass|nether|end_stone|obsidian|amethyst_block|copper|prismarine|quartz_block)/i;
  function buildStyleTraining(packs, options = {}) {
    const { prompt = '', kind = 'item', limit = 2 } = options;
    const craftPrinciples = [
      'SILENT CRAFT PRINCIPLES (internalized reference discipline):',
      '- Use distinct 2-4px tonal clusters with crisp color transitions instead of random single-pixel confetti.',
      '- Keep hue-shifted ramps: shadows shift cooler/deeper, highlights shift warmer/brighter; frame silhouettes with tinted dark outlines.',
      kind === 'block'
        ? '- For blocks: stretch wood grain along longer strokes, follow diagonal mineral veins across stone strata, keep seamless borders 100% opaque.'
        : '- For items: carve bold top-left highlight arcs to describe 3D volume, separate sub-parts (blade/guard/grip/rim) with deliberate dark crease pixels.'
    ].join('\n');

    if (!Array.isArray(packs) || !packs.length) {
      return { trainingPrompt: craftPrinciples, matches: [] };
    }
    const query = queryWords(prompt);
    const candidates = [];
    for (const pack of packs) {
      const fileSet = new Set(pack.files);
      for (const [file, desc] of pack.sections.entries()) {
        if (!fileSet.has(file)) continue;
        const isBlockLike = blockNamePattern.test(file);
        const kindBonus = kind === 'block' ? (isBlockLike ? 1.5 : -0.5) : (!isBlockLike ? 0.8 : -0.4);
        const qRank = query.size ? score(query, file.replace(/[_.-]+/g, ' ') + ' ' + desc) : 0;
        if (!query.size || qRank > 0) {
          candidates.push({
            pack: pack.id,
            file,
            description: desc.slice(0, 220),
            rank: qRank + kindBonus
          });
        }
      }
    }
    candidates.sort((a, b) => b.rank - a.rank || a.file.localeCompare(b.file));
    const chosen = [];
    const byPack = new Map();
    for (const c of candidates) {
      if (!byPack.has(c.pack)) byPack.set(c.pack, c);
    }
    if (limit >= 2 && byPack.size >= 2) {
      for (const pick of byPack.values()) {
        if (chosen.length < limit) chosen.push(pick);
      }
    }
    for (const c of candidates) {
      if (chosen.length >= limit) break;
      if (!chosen.includes(c)) chosen.push(c);
    }
    const notes = chosen.length
      ? '\nReference craft patterns (visual study notes only — adapt natively to request):\n' +
        chosen.map(c => `- ${c.description}`).join('\n')
      : '';
    return {
      trainingPrompt: craftPrinciples + notes,
      matches: chosen
    };
  }

  async function matchExampleVisuals(packs, prompt, kind, invoke, limit = 2) {
    const { trainingPrompt, matches } = buildStyleTraining(packs, { prompt, kind, limit });
    if (!invoke || !matches.length) return { trainingPrompt, visuals: [] };
    const loaded = await Promise.allSettled(matches.map(async m => {
      const src = await invoke('ai_example_read', { pack: m.pack, name: m.file });
      const image = await decode(src, 128);
      return {
        src: png(image),
        name: m.file, description: m.description,
        grid: window.BurnStudioTextureRecipe.packPxl ? window.BurnStudioTextureRecipe.packPxl(image, 12) : undefined
      };
    }));
    const visuals = loaded.filter(r => r.status === 'fulfilled').map(r => r.value);
    return { trainingPrompt, visuals };
  }

  let skinExamplesPromise = null;
  function parseSkinReadme(markdown, files) {
    const fileSet = new Set(files || []);
    const entries = [];
    const seenFiles = new Set();
    if (markdown) {
      let curTitle = '';
      let curBody = [];
      const flush = () => {
        if (!curTitle || !curBody.length) return;
        const body = curBody.join(' ');
        const linkMatch = /\[Исходник\]\(([^)]+)\)|\[[^\]]+\]\(([^)]+\.(?:png|jpe?g|webp))\)/i.exec(body);
        const rawLink = linkMatch?.[1] || linkMatch?.[2] || '';
        let file = '';
        if (rawLink) {
          try { file = decodeURIComponent(rawLink.trim()); } catch { file = rawLink.trim(); }
        }
        if (file && fileSet.has(file)) {
          seenFiles.add(file);
          const cleanDesc = body.replace(/\[[^\]]+\]\([^)]+\)\s*·?/g, '').replace(/\s+/g, ' ').trim();
          entries.push({
            id: 'skin-photo:' + file,
            sourceKind: 'skin',
            kind: 'photo',
            file,
            name: curTitle,
            description: cleanDesc,
            search: `${curTitle} ${cleanDesc} ${file}`.toLowerCase().replaceAll('ё', 'е'),
            rankBonus: 2
          });
        }
      };
      for (const line of markdown.split(/\r?\n/)) {
        const h = /^##\s+(.+?)\s*$/.exec(line);
        if (h) {
          flush();
          curTitle = h[1].trim();
          curBody = [];
        } else if (curTitle && line.trim()) {
          curBody.push(line.trim());
        }
      }
      flush();
    }
    for (const file of files || []) {
      if (seenFiles.has(file)) continue;
      const base = file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      entries.push({
        id: 'skin-photo:' + file,
        sourceKind: 'skin',
        kind: 'photo',
        file,
        name: base,
        description: base,
        search: `${base} ${file}`.toLowerCase().replaceAll('ё', 'е'),
        rankBonus: 1
      });
    }
    return entries;
  }

  function parseSkinSheetsReadme(markdown, files) {
    const fileSet = new Set(files || []);
    const entries = [];
    const seen = new Set();
    if (markdown) {
      for (const line of markdown.split(/\r?\n/)) {
        const m = /^\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|\s*([^|]+)\|\s*([^|]+)\|/.exec(line);
        if (!m) continue;
        const file = m[2].trim();
        if (!fileSet.has(file)) continue;
        seen.add(file);
        const model = /alex/i.test(m[3]) ? 'slim' : 'classic';
        const desc = m[4].trim();
        const title = file.replace(/\.png$/i, '').replace(/[-_]+/g, ' ');
        entries.push({
          id: 'skin-sheet:' + file,
          sourceKind: 'skin',
          kind: 'sheet',
          model,
          file,
          name: title,
          description: `${desc} (${model === 'slim' ? 'Slim / Alex' : 'Classic / Steve'})`,
          search: `${title} ${desc} ${model} ${file}`.toLowerCase().replaceAll('ё', 'е'),
          rankBonus: 0
        });
      }
    }
    for (const file of files || []) {
      if (seen.has(file)) continue;
      const title = file.replace(/\.png$/i, '').replace(/[-_]+/g, ' ');
      entries.push({
        id: 'skin-sheet:' + file,
        sourceKind: 'skin',
        kind: 'sheet',
        model: 'classic',
        file,
        name: title,
        description: title,
        search: `${title} ${file}`.toLowerCase().replaceAll('ё', 'е'),
        rankBonus: 0
      });
    }
    return entries;
  }

  function loadSkinExamples(invoke) {
    if (!invoke) return Promise.resolve({ photos: [], sheets: [], all: [] });
    skinExamplesPromise ??= invoke('ai_skin_example_index')
      .then(res => {
        if (!res) return { photos: [], sheets: [], all: [] };
        const photos = parseSkinReadme(res.photos?.readme || '', res.photos?.files || []);
        const sheets = parseSkinSheetsReadme(res.sheets?.readme || '', res.sheets?.files || []);
        return { photos, sheets, all: [...photos, ...sheets] };
      })
      .catch(() => ({ photos: [], sheets: [], all: [] }));
    return skinExamplesPromise;
  }

  function matchSkinExamples(skinCatalog, prompt, options = {}) {
    const { limit = 3, photosFirst = true, balancedMix = false, preferModel = '', minScore = 0 } = options;
    const pool = skinCatalog?.all || [];
    if (!pool.length) return [];
    const query = queryWords(prompt || '');
    const ranked = pool.map(entry => {
      const qRank = query.size ? score(query, entry.search) : 0;
      const photoBoost = photosFirst && entry.kind === 'photo' ? 2.5 : 0;
      const modelBoost = preferModel && entry.model === preferModel ? 0.4 : 0;
      return {
        entry,
        rank: qRank < minScore ? 0 : qRank > 0 ? (qRank * 2 + photoBoost + modelBoost) : (query.size ? 0 : (entry.rankBonus + photoBoost))
      };
    }).filter(x => x.rank > 0);
    ranked.sort((a, b) => b.rank - a.rank || a.entry.name.localeCompare(b.entry.name));
    if (balancedMix && limit >= 2) {
      const topPhoto = ranked.find(x => x.entry.kind === 'photo')?.entry;
      const topSheet = ranked.find(x => x.entry.kind === 'sheet')?.entry;
      const out = [];
      if (topPhoto) out.push(topPhoto);
      if (topSheet && topSheet !== topPhoto) out.push(topSheet);
      for (const item of ranked) {
        if (out.length >= limit) break;
        if (!out.includes(item.entry)) out.push(item.entry);
      }
      return out;
    }
    return ranked.slice(0, limit).map(x => x.entry);
  }

  window.BurnStudioTexGenAiInputs = {
    png, decode, attachment, edit, references, bitmapDataUrl, queryWords, score,
    loadExamplePacks, buildStyleTraining, matchExampleVisuals,
    loadSkinExamples, matchSkinExamples
  };
})();
