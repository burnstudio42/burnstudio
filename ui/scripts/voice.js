(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const core = window.__TAURI__?.core;
  const ru = () => document.documentElement.lang === 'ru';
  const t = (a,b) => ru() ? a : b;
  const key = 'burnstudio.voice.v1';
  const input = $('texgenAiPrompt'), mic = $('voiceMic'), active = $('voiceActive');
  let cfg, packs = [], languages = [], recording, ready = false, installing = false;
  try { cfg = JSON.parse(localStorage.getItem(key)); } catch {}
  let initial = !cfg?.langs;
  const save = () => { if (!initial) localStorage.setItem(key, JSON.stringify(cfg)); };
  const status = (text, error = false) => {
    $('voiceStatus').textContent = text;
    $('voiceStatus').classList.toggle('is-error',error);
    $('voiceRetry').hidden = !error;
  };
  function name(code) {
    if (code === 'auto') return t('Авто ⚠','Auto ⚠');
    const base = code.split(/[-_]/)[0];
    const label = new Intl.DisplayNames([ru()?'ru':'en'], {type:'language'}).of(base);
    return label[0].toUpperCase()+label.slice(1);
  }
  function size() {
    const bytes = packs.filter((p,i) => !i || (i===1 && cfg.auto) || p.langs.some(l=>cfg.langs.includes(l)))
      .reduce((n,p)=>n+p.size,0);
    return Math.ceil(bytes/1048576)+t(' МБ',' MiB');
  }
  function draw() {
    $('voiceTitle').textContent = t('Голосовой ввод в ИИ-чате','AI chat dictation')+' · TinyASR';
    $('voiceHelp').textContent = t('При включении скачаются модели. Речь обрабатывается на устройстве.',
      'Models download when enabled. Speech stays on this device.');
    $('voiceWarning').textContent = t('Автоопределение работает неточно. Поддерживаются не все языки. Надёжнее выбирать язык вручную.',
      'Detection can be inaccurate. Some languages are unsupported. Manual selection is more reliable.');
    $('voiceAutoLabel').textContent = t('Определять язык среди выбранных при начале диктовки','Detect among selected languages when dictation starts');
    $('voiceRetry').textContent = t('Повторить','Retry');
    $('voiceOn').checked = !!cfg.enabled;
    $('voiceOn').disabled = installing || !packs.length;
    $('voiceAuto').checked = !!cfg.auto;
    $('voiceAuto').disabled = installing || cfg.langs.length < 2;
    $('voiceChoices').replaceChildren(...cfg.langs.map(code=>{
      const b=document.createElement('button');
      b.type='button';
      b.className='btn btn--secondary btn--sm ui-focus';
      b.textContent=name(code)+(cfg.langs.length>1?' ×':'');
      b.disabled=installing || cfg.langs.length===1;
      b.setAttribute('aria-label',t('Убрать ','Remove ')+name(code));
      b.onclick=()=>{cfg.langs=cfg.langs.filter(l=>l!==code); change();};
      return b;
    }));
    const add=$('voiceAdd');
    add.replaceChildren(new Option(t('+ Добавить язык','+ Add language'),''),
      ...languages.filter(l=>!cfg.langs.includes(l)).sort((a,b)=>name(a).localeCompare(name(b))).map(l=>new Option(name(l),l)));
    add.disabled=installing || !languages.length;
    add.setAttribute('aria-label',add.options[0].text);
    active.replaceChildren(...[...cfg.langs,...(cfg.auto?['auto']:[])].map(l=>new Option(name(l),l)));
    active.value=cfg.active;
    active.setAttribute('aria-label',t('Язык диктовки','Dictation language'));
    $('voiceActiveLabel').textContent=active.getAttribute('aria-label');
    mic.hidden=!cfg.enabled;
    if (!installing && packs.length) status((ready?t('Готово · ','Ready · '):t('Размер пакетов · ','Package size · '))+size());
    paint();
  }
  function paint(message) {
    const on=!!recording;
    active.disabled=on || installing || !packs.length;
    mic.disabled=!ready || !!recording?.stopping;
    mic.setAttribute('aria-pressed',String(on));
    mic.title=on?t('Остановить диктовку','Stop dictation'):t('Начать диктовку','Start dictation');
    mic.setAttribute('aria-label',mic.title);
    const info=$('voiceLive');
    info.hidden=on || !message || !cfg.enabled;
    info.textContent=info.hidden?'':message;
    if(on && message) mic.title+=' · '+message;
    if(!ready) mic.title=installing?t('Загрузка…','Downloading…'):t('Проверьте настройки','Check settings');
  }
  async function change(userAction = true) {
    if (userAction) initial = false;
    cancel();
    if(cfg.langs.length<2) cfg.auto=false;
    if(!cfg.langs.includes(cfg.active) && !(cfg.auto && cfg.active==='auto')) cfg.active=cfg.langs[0];
    save();
    ready=false;
    installing=cfg.enabled;
    draw();
    if(!installing) return;
    const progress=new core.Channel();
    const update=n=>status(t('Подготовка · ','Preparing · ')+Math.floor(n/1048576)+' / '+size());
    update(0);
    progress.onmessage=n=>{if(installing) update(n);};
    let error;
    try {
      await core.invoke('voice_install',{langs:cfg.langs,auto:cfg.auto,progress});
      ready=true;
    } catch(e) {error=String(e);}
    installing=false;
    draw();
    if(!ready) status(error==='disk'?t('Не удалось сохранить модели на диск.','Could not save models to disk.'):
      t('Не удалось загрузить и проверить модели TinyASR. Проверьте подключение к GitHub.','Could not download and verify TinyASR models. Check access to GitHub.'),true);
  }
  function stop(s) {
    if(!s || s.stopping) return;
    s.stopping=true;
    core.invoke('voice_control',{id:s.id,stop:true}).catch(()=>{});
    paint(t('Завершаю…','Finishing…'));
  }
  function cancel() {
    if(!recording) return;
    stop(recording);
    clearInterval(recording.timer);
    recording=null;
    paint();
  }
  function insert(s,text) {
    if(input.value!==s.last) return cancel();
    let part=(s.left && !/\s$/.test(s.left)?' ':'')+text;
    if(s.right && !/^[\s.,!?]/.test(s.right)) part+=' ';
    const remaining=input.maxLength-s.left.length-s.right.length;
    const full=part.length>remaining;
    if(full) part=part.slice(0,remaining).replace(/[\uD800-\uDBFF]$/,'');
    input.value=s.last=s.left+part+s.right;
    input.setSelectionRange(s.left.length+part.length,s.left.length+part.length);
    input.dispatchEvent(new Event('input',{bubbles:true}));
    if(full){cancel();paint(t('Достигнут лимит текста','Text limit reached'));}
  }
  async function start() {
    if(recording) return stop(recording);
    if(!ready) return;
    if(input.value.length>=input.maxLength && input.selectionStart===input.selectionEnd) return paint(t('Достигнут лимит текста','Text limit reached'));
    const s=recording={id:crypto.randomUUID(),last:input.value,left:input.value.slice(0,input.selectionStart),
      right:input.value.slice(input.selectionEnd)};
    input.focus();
    paint(t('Подключение…','Connecting…'));
    const events=new core.Channel();
    events.onmessage=msg=>{
      if(recording!==s) return;
      if(msg.done){
        clearInterval(s.timer);
        recording=null;
        if(!msg.error) return paint();
        paint(msg.error==='mic'?t('Проверьте микрофон и разрешения системы','Check microphone and system permissions'):
          msg.error==='busy'?t('Повторите через секунду','Try again in a second'):t('Проверьте модели в настройках','Check models in settings'));
      } else if(msg.text) insert(s,msg.text);
      else if(!s.stopping) paint(t('Слушаю','Listening')+(msg.lang && cfg.active==='auto'?' · '+name(msg.lang):'…'));
    };
    s.timer=setInterval(()=>{
      if(!input.getClientRects().length || input.disabled) return cancel();
      if(!s.stopping) core.invoke('voice_control',{id:s.id,stop:false}).catch(cancel);
    },1500);
    const auto=cfg.active==='auto';
    try {
      await core.invoke('voice_start',{id:s.id,langs:auto?cfg.langs:[cfg.active],auto,events});
      if(s.stopping) await core.invoke('voice_control',{id:s.id,stop:true});
    } catch(error) {events.onmessage({done:true,error});}
  }
  window.BurnVoice={cancel};
  mic.onclick=start;
  $('voiceOn').onchange=e=>{cfg.enabled=e.target.checked; change();};
  $('voiceAuto').onchange=e=>{cfg.auto=e.target.checked;cfg.active=cfg.auto?'auto':cfg.langs[0];change();};
  $('voiceAdd').onchange=e=>{if(e.target.value){cfg.langs.push(e.target.value);change();}};
  $('voiceRetry').onclick=init;
  active.onchange=()=>{initial=false;cfg.active=active.value;save();paint();};
  input.addEventListener('input',()=>{if(recording && input.value!==recording.last) cancel();});
  $('texgenAiForm').addEventListener('submit',cancel,true);
  window.addEventListener('pagehide',cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && recording) stop(recording);},true);
  async function init(){
    try {
      packs=await core.invoke('voice_catalog');
      const unique=new Map();
      for(const p of packs) for(const code of p.langs){
        const base=code.split(/[-_]/)[0];
        if(!unique.has(base)) unique.set(base,code);
      }
      languages=[...unique.values()];
    } catch {packs=[];}
    const langs=Array.isArray(cfg?.langs)?cfg.langs.filter(l=>languages.includes(l)):[];
    cfg={enabled:!!cfg?.enabled,auto:!!cfg?.auto,langs:langs.length?langs:[ru()?'ru':'en'],active:cfg?.active};
    if(packs.length) await change(false);
    else {
      cfg.enabled=false;
      draw();
      status(t('Требуется приложение BurnStudio с TinyASR','Requires BurnStudio with TinyASR'),true);
    }
  }
  new MutationObserver(()=>{
    if(!cfg?.langs) return;
    if(initial) { cfg.active=ru()?'ru':'en'; cfg.langs=[cfg.active]; }
    draw();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  init();
})();

