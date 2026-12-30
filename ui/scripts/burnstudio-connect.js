(() => {
  'use strict';
  const $ = (id) => document.getElementById('connect' + id);
  const call = (name, args = {}) => window.__TAURI__.core.invoke('connect_' + name, args);
  const key = 'burnstudio_connect_receive_v1';
  const batches = new Map(),
    pending = new Map();
  const labels = {
    receive: ['Принимать результаты MCP', 'Receive MCP results'],
    receiveHint: ['Из внешних приложений во входящие. Действует сразу, без ключа и модели.', 'Receive files from other apps immediately. No key or model needed.'],
    chat: ['Чат в BurnStudio', 'Chat in BurnStudio'],
    keep: ['Только входящие · не менять настройки чата', 'Inbox only · keep current chat settings'],
    inbox: ['Входящие MCP', 'MCP inbox'],
    external: ['Внешний клиент', 'External client'],
    externalHint: ['Если сервер ещё не подключён, добавьте его в конфигурацию mcpServers вашего клиента.', 'If the server is missing, add it to your client’s mcpServers configuration.'],
    copyConfig: ['Скопировать JSON', 'Copy JSON'],
    copied: ['Скопировано', 'Copied'],
    result: ['Результат MCP', 'MCP result'],
    prompt: ['Запрос инструмента', 'Tool request'],
    reply: ['Переданное сообщение', 'Published reply'],
    empty: ['Нет результатов', 'No results'],
    apply: ['Применить', 'Apply'],
    copy: ['Открыть копию', 'Open copy'],
    open: ['Открыть', 'Open'],
    refine: ['Уточнить', 'Refine'],
    read: ['Прочитано', 'Mark read'],
    retry: ['Повторить подключение', 'Reconnect'],
    cancelled: ['Остановлено', 'Stopped'],
    late: ['Получено после отмены', 'Received after cancellation'],
    stale: ['Проект изменился. Откройте копию.', 'Project changed. Open a copy.'],
    failed: ['Не удалось открыть результат', 'Unable to open result'],
    newChat: ['Начать новый диалог', 'Start new chat'],
    login: ['Выполните codex login и повторите проверку', 'Run codex login and check again'],
    checking: ['Проверка…', 'Checking…'],
    signed: ['Вход выполнен', 'Signed in'],
    ready: ['Клиент подключён', 'Client connected'],
    cliLogin: ['Войдите в клиент и повторите проверку', 'Sign in to the client and check again'],
    claudeLogin: ['Войдите через PowerShell и повторите проверку', 'Sign in using PowerShell and check again'],
    noModels: ['Клиент не вернул модели. Проверьте вход и настройки.', 'No models returned. Check sign-in and client settings.'],
    install: ['Установите CLI и перезапустите BurnStudio', 'Install the CLI and restart BurnStudio'],
    tool: ['Разрешить действие один раз', 'Allow this action once'],
    missing: ['Проверьте подключение burnstudio-texgen', 'Check the burnstudio-texgen connection'],
    share: [
      'Передать тип редактора, размеры и ревизию клиенту',
      'Share editor type, dimensions and revision with'
    ],
    snapshot: ['Передать снимок редактора', 'Share editor snapshot'],
    selection: ['Передать выделение', 'Share selection'],
    attachments: ['Передать изображения из поля ввода', 'Share images in the composer'],
    allow: ['Разрешить', 'Allow'],
    deny: ['Отказать', 'Deny'],
    play: ['Смотреть видео', 'Play video'],
    selected: ['Выбран вариант', 'Selected variant'],
    unavailable: ['Недоступно', 'Unavailable'],
    connectionLabel: ['Подключение ИИ / API', 'AI / API connection'],
    setup: ['Настройки ИИ', 'AI settings']
  };
  const t = (k) => labels[k][document.documentElement.lang === 'ru' ? 0 : 1];
  const moduleFor = (thread) =>
    thread && ({ bb: 'bbenchgen', scene: 'scenecreator', build: 'schembuild' }[thread.kind] || 'texgen');
  let ui,
    ready,
    cache = new Map(),
    applying = false;
  const adapter = (thread) =>
    ({ bb: window.BBenchGen, build: window.SchemBuild, scene: ui.scene() })[thread?.kind];
  const revision = (thread) => adapter(thread)?.revision() ?? ui.fingerprint(ui.editor.aiCanvas());
  const file = (batch, variant, role) =>
    call('read_artifact', { batchId: batch.batchId, variantId: variant.id, role });
  const texture = async (b, v) => 'data:image/png;base64,' + (await file(b, v, 'texture'));
  function text(parent, value, tag = 'p') {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  }
  function formatReply(node, value = '') {
    node.replaceChildren();
    for (const part of value.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g)) {
      if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) text(node, part.slice(2, -2), 'strong');
      else if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) text(node, part.slice(1, -1), 'code');
      else node.append(part);
    }
  }
  const moduleName = (id) => ({ texgen: 'TexGen', bbenchgen: 'BBenchGen', schembuild: 'SchemBuild', scenecreator: 'Scene Creator' }[id] || id);
  function updateInboxLabel() {
    const count = [...batches.values()].filter((b) => !b.read && !pending.has(b.requestId)).length;
    $('Inbox').textContent = count ? t('inbox') + ' · ' + count : t('inbox');
  }
  function locale() {
    for (const el of document.querySelectorAll('[data-connect]')) el.textContent = t(el.dataset.connect);
    $('Settings').textContent = t('setup');
    updateInboxLabel();
  }
  async function mark(batch) {
    await call('mark_read', { batchId: batch.batchId });
    batch.read = true;
    updateInboxLabel();
  }
  async function route(thread, batch) {
    if (
      !thread ||
      thread.loading ||
      thread.deleted ||
      batch.route?.chat !== thread.id ||
      batch.module !== moduleFor(thread) ||
      batch.route.cancelled
    )
      return;
    const entry = thread.entries.find((e) => e.connectId === batch.requestId);
    if (!entry || entry.stopped) return;
    entry.batches ??= [];
    if (!entry.batches.includes(batch.batchId)) entry.batches.push(batch.batchId);
    ui.refresh(thread, true);
    if (await ui.persist(thread)) await mark(batch);
  }
  function restore(thread) {
    for (const batch of batches.values()) if (!batch.read) route(thread, batch).catch(report);
  }
  function report(error) {
    const out = $('Dialog').open ? $('Message') : $('Error');
    out.hidden = false;
    out.textContent = String(error?.message || error);
  }
  async function event({ payload: p }) {
    if (p.type === 'batch') {
      const b = p.batch;
      batches.set(b.batchId, b);
      await route(ui.getThread(b.route?.chat), b);
      updateInboxLabel();
      if ($('Dialog').open) inbox();
      return;
    }
    if (p.type === 'permission') {
      const allowed = await consent(p.client, [t('tool'), p.title, p.detail].filter(Boolean).join('\n'));
      await call('context', {eventId: p.eventId, context: allowed});
      return;
    }
    if (p.type === 'context') {
      const thread = ui.active(),
        module = moduleFor(thread);
      let dimensions = [],
        rev = 0;
      if (thread) {
        const tool = adapter(thread);
        if (!tool || thread.kind === 'bb') {
          const image = ui.editor.aiCanvas();
          dimensions = [image.width, image.height];
        } else dimensions = tool.dimensions?.() || [];
        const current = revision(thread);
        rev =
          typeof current === 'number'
            ? current
            : [...String(current)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 0);
      }
      let context = null;
      try {
        if (thread && (await consent(p.client, t('share'))) && thread === ui.active()) {
          context = { module, revision: rev, dimensions };
          const tool = adapter(thread);
          if (p.include && (await consent(p.client, t(p.include))) && thread === ui.active()) {
            if (p.include === 'selection')
              context.selection = ['build', 'scene'].includes(thread.kind)
                ? tool.connectScope() || null
                : ui.editor.connectSelection();
            if (p.include === 'snapshot') {
              const src =
                thread.kind === 'scene'
                  ? tool.view()
                  : thread.kind === 'build'
                    ? tool.baseImage()?.src
                    : thread.kind === 'bb'
                      ? tool.views()?.src
                      : ui.inputs.png(ui.editor.aiCanvas());
              if (src) context.snapshot = await compactImage(src, 220000);
            }
            if (p.include === 'attachments')
              context.attachments = await Promise.all(
                thread.attachments
                  .filter((a) => a.src?.startsWith('data:image/'))
                  .slice(0, 4)
                  .map((a) => compactImage(a.src, 55000))
              );
          }
        }
      } finally {
        await call('context', { eventId: p.eventId, context });
      }
      return;
    }
    const turn = pending.get(p.requestId);
    if (!turn) return;
    const { thread, entry } = turn;
    if (p.type === 'progress') {
      entry.text = p.text;
      entry.stage = p.stage;
      if (ui.active() === thread) {
        const node = document.querySelector('[data-connect-id="' + entry.connectId + '"]');
        if (node) {
          const log = document.getElementById('texgenAiLog');
          const end = log.scrollTop + log.clientHeight >= log.scrollHeight - 16;
          formatReply(node.querySelector('.connect-stream'), entry.text || '');
          if (end) log.scrollTop = log.scrollHeight;
        }
      }
    } else if (p.type === 'done') {
      pending.delete(p.requestId);
      const result = p.result;
      entry.text = result.text || entry.text;
      entry.stopped = result.cancelled || thread.job?.cancelled;
      entry.problem = result.problem;
      entry.recovery = result.recovery;
      delete entry.stage;
      thread.job = null;
      thread.status = '';
      if (thread.entries.length > 30) thread.entries = thread.entries.slice(-30);
      ui.persist(thread);
      ui.refresh(thread, true);
      updateInboxLabel();
    }
  }
  function consent(client, question) {
    const dialog = $('Consent');
    if (dialog.open) return false;
    $('Question').textContent = question + ' · ' + client + '?';
    return new Promise((resolve) => {
      dialog.returnValue = 'deny';
      const timer = setTimeout(() => dialog.close('deny'), 14000);
      dialog.addEventListener(
        'close',
        () => {
          clearTimeout(timer);
          resolve(dialog.returnValue === 'allow');
        },
        { once: true }
      );
      dialog.showModal();
    });
  }
  async function compactImage(src, limit) {
    if (!src.startsWith('data:image/')) return null;
    if (src.length <= limit) return src;
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    for (let scale = 1; scale > 0.01; scale *= 0.7) {
      canvas.width = Math.max(1, Math.floor(image.width * scale));
      canvas.height = Math.max(1, Math.floor(image.height * scale));
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/png');
      if (data.length <= limit) return data;
    }
    return null;
  }
  async function enable(enabled) {
    $('Receive').disabled = true;
    $('Error').hidden = true;
    try {
      await call('enable', { enabled });
      localStorage.setItem(key, enabled ? '1' : '0');
      $('Receive').checked = enabled;
    } catch (e) {
      $('Receive').checked = false;
      report(e);
    } finally {
      $('Receive').disabled = false;
    }
  }
  function init(api) {
    ui = api;
    locale();
    $('Settings').onclick = ui.openSettings;
    if (window.__TAURI_INTERNALS__ && navigator.platform.startsWith('Linux')) {
      document.querySelector('[data-ai-provider-btn="mcp"]').hidden = true;
      document.querySelector('#texgenAiProvider option[value="mcp"]').disabled = true;
      return;
    }
    $('Copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText($('Json').value);
        $('Copy').textContent = t('copied');
        setTimeout(() => { $('Copy').textContent = t('copyConfig'); }, 1500);
      } catch {
        $('Json').focus();
        $('Json').select();
      }
    };
    $('Receive').onchange = () => enable($('Receive').checked);
    $('Inbox').onclick = inbox;
    $('Dialog').onclose = () => $('List').replaceChildren();
    if (!window.__TAURI__?.event?.listen) return;
    ready = window.__TAURI__.event
      .listen('connect://event', (e) => event(e).catch(report))
      .then(async () => {
        if (localStorage.getItem(key) === '1') await enable(true);
        for (const b of await call('list_batches', { all: true }))
          if (!batches.has(b.batchId)) batches.set(b.batchId, b);
        if (ui.active()) {
          restore(ui.active());
          ui.refresh(ui.active(), true);
        }
        updateInboxLabel();
      })
      .catch(report);
  }
  async function showServer(visible) {
    $('Server').hidden = !visible;
    if (!visible) return;
    $('Copy').disabled = true;
    try {
      const config = await call('server_config');
      if (!config) throw Error(t('missing'));
      $('Json').value = JSON.stringify(config, null, 2);
      $('Copy').disabled = false;
    } catch (e) {
      $('Json').value = e.message || String(e);
    }
  }
  async function models(client) {
    const status = $('Status');
    status.dataset.state = '';
    status.textContent = t('checking');
    status.title = '';
    try {
      if (!cache.has(client)) cache.set(client, call('status', {client}).finally(() => cache.delete(client)));
      const info = await cache.get(client);
      if ($('Client').value !== client) return [];
      if (!info.signed) {
        if (client === 'claude') throw Error(t('claudeLogin') + '\n' + (info.login || 'claude auth login'));
        throw Error(t(client === 'codex' ? 'login' : 'cliLogin'));
      }
      if (!info.models?.length) throw Error(t('noModels'));
      if (!info.modules.length) throw Error(t('missing'));
      status.textContent = t(['opencode', 'antigravity'].includes(client) ? 'ready' : 'signed') + ' · ' + info.modules.map(moduleName).join(', ');
      status.title = [info.version, info.server].filter(Boolean).join('\n');
      return info.models.map((m) => ({
        id: m.model || m.id,
        name: m.displayName,
        tools: true,
        architecture: { input_modalities: m.inputModalities || ['text'] }
      }));
    } catch (e) {
      if ($('Client').value === client) {
        status.dataset.state = 'error';
        const reason = e.message || String(e);
        status.textContent = reason.endsWith(' · PATH') ? t('install') + ' · ' + reason : reason;
      }
      throw e;
    }
  }
  function selectVariant(thread, text) {
    const last = thread.entries.findLast((e) => e.batches?.length && !e.stopped);
    const b = batches.get(last?.batches.at(-1));
    if (b) {
      const number = text.match(/(?:вариант\w*|variant|#|№)\s*([1-8])|([1-8])(?:-?(?:й|го|му)|st|nd|rd|th)/i);
      const index = number
        ? Number(number[1] || number[2]) - 1
        : [
            'перв|first',
            'втор|second',
            'трет|third',
            'четв[её]рт|fourth',
            'пят|fifth',
            'шест|sixth',
            'седьм|seventh',
            'восьм|eighth'
          ].findIndex((pattern) => new RegExp('(?:^|\\s)(?:' + pattern + ')', 'i').test(text));
      if (b.variants[index]) return { batchId: b.batchId, variantId: b.variants[index].id };
    }
    if (thread.selected?.revision !== undefined && thread.selected.revision !== revision(thread)) return;
    if (thread.selected) return { batchId: thread.selected.batchId, variantId: thread.selected.variantId };
  }
  async function run(thread, original, count, current, baseRevision) {
    const config = { ...ui.settings() },
      requestId = crypto.randomUUID();
    original.connectInput = true;
    const entry = { role: 'assistant', connectId: requestId, text: '', model: config.model };
    const job = (thread.job = {
      config,
      connect: requestId,
      startedAt: performance.now(),
      targetCount: count,
      bytesPerVariant: 1600
    });
    pending.set(requestId, { thread, entry });
    thread.status = 'mcpWorking';
    thread.entries.push(entry);
    ui.persist(thread);
    ui.refresh(thread, true);
    try {
      const selected = selectVariant(thread, original.text);
      const images = config.vision
        ? [...original.attachments, ...(original.references || [])].map((a) => a.src).filter(Boolean)
        : [];
      const sketchIndex = original.attachments.findIndex(item => item.guiNotes);
      const context = {
        ...(sketchIndex >= 0 ? { guiSketch: { image: config.vision ? sketchIndex + 1 : null,
          notes: original.attachments[sketchIndex].guiNotes,
          guide: original.attachments[sketchIndex].guiGuide,
          ...(!config.vision ? { grid: original.attachments[sketchIndex].grid } : {}) } } : {}),
        kind: thread.kind,
        variations: count,
        width: original.width,
        height: original.height,
        layout: original.layoutId,
        model: original.skinModel,
        finish: original.skinFinish,
        current: structuredClone(current),
        ...(thread.kind === 'build' && adapter(thread)?.connectScope?.())
      };
      const request = {
        requestId,
        chat: thread.id,
        module: moduleFor(thread),
        client: config.client,
        model: config.model,
        text: original.text,
        revision: baseRevision ?? original.baseline,
        context,
        images,
        selected,
        vision: config.vision
      };
      if (!selected) request.source = adapter(thread)?.connectSource?.();
      else delete context.current;
      thread.selected = null;
      await ready;
      if (job.cancelled) throw Error('cancelled');
      if (!ready) throw Error(t('unavailable'));
      await call('start_turn', { request });
      if (job.cancelled) cancel(requestId);
    } catch (e) {
      await event({
        payload: { type: 'done', requestId, result: { problem: String(e), cancelled: job.cancelled } }
      });
    }
  }
  function cancel(requestId) {
    call('cancel', { requestId }).catch(report);
  }
  function forget(chat) {
    if (ready) call('forget', { chat }).catch(report);
  }

  async function open(batch, variant, copy, target) {
    if (applying) return;
    applying = true;
    try {
      const current = ui.active();
      const before = current && revision(current);
      const tex = batch.module === 'texgen';
      const data = tex
        ? await ui.inputs.decode(await texture(batch, variant), ui.editor.maxSize)
        : JSON.parse(await file(batch, variant, 'project'));
      if (current !== ui.active() || (current && before !== revision(current))) throw Error(t('stale'));
      if (copy) {
        for (const id of ['connectDialog', 'texgenAiConfig', 'settingsDialog'])
          document.getElementById(id).close();
        const id = await window.BurnStudioOpenCopy(
          batch.module,
          variant.name,
          data.width || 128,
          data.height || 128
        );
        target = ui.active();
        if (target?.id !== id) throw Error(t('stale'));
        for (let i = 0; i < 300 && (target.loading || (adapter(target) && !adapter(target).ready())); i++)
          await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const baseline = copy ? revision(target) : before;
      const check = () => {
        if (
          ui.active() !== target ||
          moduleFor(target) !== batch.module ||
          revision(target) !== baseline ||
          (!copy &&
            batch.route &&
            (batch.route.chat !== target.id || batch.route.revision !== baseline || batch.route.cancelled))
        )
          throw Error(t('stale'));
      };
      check();
      if (tex) {
        const model = batch.kind === 'skin' ? (batch.model === 'slim' ? 'slim' : 'classic') : null;
        if (model && (data.width !== 64 || ![32, 64].includes(data.height))) throw Error(t('failed'));
        if (!ui.editor.applyAiTexture(data, model)) throw Error(t('stale'));
        target.kind = ['block', 'item', 'gui', 'skin'].includes(batch.kind) ? batch.kind : 'item';
        if (target.kind === 'gui' && batch.layout && window.BurnStudioTexGenGui.layout(batch.layout))
          target.layoutId = batch.layout;
        if (model) target.skinModel = model;
        document.getElementById('texgenAiKind').value = target.kind;
      } else {
        const tool = adapter(target);
        if (!tool.ready()) throw Error(t('unavailable'));
        await tool.applyConnected(data, check);
      }
      for (const id of ['connectDialog', 'texgenAiConfig', 'settingsDialog']) document.getElementById(id).close();
      if (!target.entries.some((e) => e.batches?.includes(batch.batchId))) {
        target.entries.push({ role: 'assistant', model: 'MCP', batches: [batch.batchId], external: true });
      }
      target.selected = { batchId: batch.batchId, variantId: variant.id, revision: revision(target) };
      ui.refresh(target, true);
      if (await ui.persist(target)) await mark(batch);
    } finally {
      applying = false;
    }
  }
  const previews = new Map();
  function cards(node, batch, thread, external) {
    const section = document.createElement('section');
    section.className = 'connect-card';
    text(section, t('result') + ' · ' + moduleName(batch.module), 'strong');
    if (batch.route?.cancelled) text(section, t('late'));
    if (!batch.route && batch.prompt) text(section, t('prompt') + ' · ' + batch.prompt);
    if (batch.reply) text(section, t('reply') + ' · ' + batch.reply);
    const grid = document.createElement('div');
    grid.className = 'texgen-ai-grid';
    grid.style.setProperty('--ai-cols', batch.variants.length > 1 ? 2 : 1);
    section.append(grid);
    node.append(section);
    for (const [index, v] of batch.variants.entries()) {
      const card = document.createElement('div');
      card.className = 'texgen-ai-result connect-card';
      const role = batch.module === 'texgen' ? 'texture' : 'preview';
      if (v.files.some((f) => f.role === role)) {
        const img = document.createElement('img');
        img.alt = v.name;
        img.className = 'texgen-checker';
        const k = batch.eventId + '/' + v.id;
        const load = () => {
          if (!previews.has(k)) {
            if (previews.size >= 24) previews.delete(previews.keys().next().value);
            previews.set(k, file(batch, v, role));
          }
          previews
            .get(k)
            .then((data) => {
              const src = 'data:image/png;base64,' + data;
              if (batch.module === 'texgen' && batch.kind === 'block')
                img.replaceWith(ui.blockPreview({ src, name: v.name }));
              else img.src = src;
            })
            .catch(() => {
              previews.delete(k);
              img.alt = t('unavailable');
            });
        };
        const observer = new IntersectionObserver(([entry]) => {
          if (!img.isConnected || entry.isIntersecting) observer.disconnect();
          if (entry.isIntersecting) load();
        });
        observer.observe(img);
        card.append(img);
      }
      text(card, index + 1 + ' · ' + v.name, 'strong');
      if (v.warnings?.length) text(card, v.warnings.join('\n'), 'small');
      const actions = document.createElement('div');
      actions.className = 'texgen-ai-result__actions';
      const failure = text(card, '', 'small');
      const action = (label, fn, primary = false) => {
        const button = ui.button(
          label,
          async () => {
            button.disabled = true;
            failure.textContent = '';
            try {
              await fn();
            } catch (e) {
              const msg = e?.message || String(e);
              failure.textContent = msg;
              if (!card.isConnected) report(e);
            } finally {
              button.disabled = false;
            }
          },
          primary
        );
        button.setAttribute('aria-label', label + ' · ' + (index + 1) + ' · ' + v.name);
        actions.append(button);
      };
      const same =
        moduleFor(thread) === batch.module &&
        !batch.route?.cancelled &&
        (!batch.route || (thread.id === batch.route.chat && revision(thread) === batch.route.revision));
      if (same) action(t('apply'), () => open(batch, v, false, thread), true);
      action(t(thread ? 'copy' : 'open'), () => open(batch, v, true, thread), !same);
      if (thread && moduleFor(thread) === batch.module && !external)
        action(t('refine'), () => {
          thread.selected = { batchId: batch.batchId, variantId: v.id };
          failure.textContent = t('selected') + ' ' + (index + 1);
          document.getElementById('texgenAiPrompt').focus();
        });
      if (v.files.some((f) => f.role === 'model'))
        action('Blockbench', () => call('open_model', { batchId: batch.batchId, variantId: v.id }));
      const video = v.files.find((f) => f.role === 'video');
      if (video) {
        text(card, video.path, 'small');
        action(t('play'), async () => {
          const player = document.createElement('video');
          player.controls = true;
          player.src = 'data:video/mp4;base64,' + (await file(batch, v, 'video'));
          card.querySelector('video')?.remove();
          card.append(player);
          await player.play();
        });
      }
      card.append(actions);
      grid.append(card);
    }
    if (external && !batch.read)
      section.append(
        ui.button(t('read'), async () => {
          await mark(batch);
          inbox();
        })
      );
  }
  function inbox() {
    $('List').replaceChildren();
    $('Message').textContent = '';
    if (!batches.size) text($('List'), t('empty'));
    for (const b of [...batches.values()].reverse()) {
      const item = document.createElement('article');
      item.className = 'texgen-ai-message is-assistant';
      cards(item, b, ui.active(), true);
      $('List').append(item);
    }
    if (!$('Dialog').open) $('Dialog').showModal();
  }
  function render(node, thread, entry) {
    if (entry.connectId) {
      if (pending.has(entry.connectId)) node.dataset.connectId = entry.connectId;
      const body = node.querySelector('p') || text(node, '');
      body.classList.add('connect-stream');
      formatReply(body, entry.text || '');
    }
    if (entry.stopped) text(node, t('cancelled'));
    else if (entry.problem) {
      text(node, entry.problem === 'MCP · Inbox' ? t('inbox') : entry.problem);
      if (entry.problem === 'MCP · Inbox') node.append(ui.button(t('inbox'), inbox));
      else if (entry.recovery)
        node.append(
          ui.button(t('retry'), async () => {
            try {
              await call('retry', { event: entry.recovery });
              delete entry.recovery;
              delete entry.problem;
              ui.persist(thread);
              ui.refresh(thread, true);
            } catch (e) {
              text(node, String(e));
            }
          })
        );
      else if (/thread\/resume|session\/(resume|load)/.test(entry.problem))
        node.append(
          ui.button(t('newChat'), async () => {
            await call('forget', { chat: thread.id });
            delete entry.problem;
            ui.persist(thread);
            ui.refresh(thread, true);
          })
        );
      else node.append(ui.button(t('retry'), ui.openSettings));
    }
    for (const id of entry.batches || []) {
      const b = batches.get(id);
      if (b) cards(node, b, thread, false);
    }
  }
  window.BurnStudioConnect = { init, locale, showServer, models, run, render, restore, cancel, forget };
})();
