(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  window.createBBTimeline = ({ editor, schedule, changed, t }) => {
    const motion = window.BBenchMotion,
      panel = $('bbTimeline'),
      select = $('bbClips'),
      scrub = $('bbScrub');
    const transport = $('bbTransport');
    const buttons = {};
    for (const action of ['Start', 'Prev', 'Play', 'Next', 'Loop', 'DelKey']) {
      const button = $('sceneAnim' + action).cloneNode(true);
      button.id = 'bbAnim' + action;
      button.removeAttribute('data-scene-label');
      button.removeAttribute('data-scene-title');
      button.removeAttribute('aria-keyshortcuts');
      buttons[action] = button;
      if (action === 'DelKey') panel.append(button);
      else transport.append(button);
    }
    const scene = (key) => window.BurnStudioSceneI18n[document.documentElement.lang === 'ru' ? 'ru' : 'en'][key];
    const label = (el, text) => {
      el.title = text;
      el.setAttribute('aria-label', text);
    };
    let spec = null,
      clip = null,
      frame = 0,
      raf = 0,
      fit = null;
    const selected = new WeakMap();
    const active = () => !panel.hidden;
    function transportState() {
      buttons.Play.setAttribute('aria-pressed', String(!!raf));
      label(buttons.Play, scene(raf ? 'animPause' : 'animPlay'));
      buttons.Start.disabled = buttons.Prev.disabled = !clip || (!frame && !raf);
      buttons.Next.disabled = !clip || frame === clip.duration;
      scrub.value = frame;
      $('bbTime').textContent = clip
        ? (frame / clip.fps).toFixed(2) + ' / ' + (clip.duration / clip.fps).toFixed(2) + ' ' + t('seconds')
        : '';
    }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      transportState();
    }
    function seek(value) {
      frame = Math.max(0, Math.min(clip?.duration || 0, value));
      stop();
      schedule();
    }
    function play() {
      if (raf) return stop();
      if (!clip || !active()) return;
      if (frame === clip.duration) frame = 0;
      const start = performance.now() - (1000 * frame) / clip.fps;
      function tick(now) {
        if (!active() || !clip || document.hidden || editor.getBBSpec() !== spec) return stop();
        let f = Math.max(0, Math.floor(((now - start) * clip.fps) / 1000));
        if (f >= clip.duration) {
          if (!clip.loop) return seek(clip.duration);
          f %= clip.duration;
        }
        if (frame !== f) {
          frame = f;
          transportState();
          schedule();
        }
        raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
      transportState();
      schedule();
    }
    function sync(visible) {
      panel.hidden = !visible;
      if (!visible) {
        stop();
        spec = clip = fit = null;
        return;
      }
      const next = editor.getBBSpec();
      if (next !== spec) {
        stop();
        spec = next;
        clip = selected.has(spec)
          ? selected.get(spec)
          : spec.clips?.find((c) => c.name === spec.activeClip) || spec.clips?.[0] || null;
        fit = null;
        frame = 0;
      }
      select.replaceChildren(
        ...(spec.clips || []).map((c) => new Option(c.name, c.name)),
        new Option(t('newClip'), '')
      );
      select.value = clip?.name || '';
      label(select, t('animation'));
      label(transport, scene('animTimeline'));
      label(scrub, scene('animFrameLabel'));
      label(buttons.Start, scene('animStart'));
      label(buttons.Prev, scene('animPrevFrame'));
      label(buttons.Next, scene('animNextFrame'));
      label(buttons.Loop, scene('animLoop'));
      label(buttons.DelKey, t('deleteClip'));
      buttons.Loop.setAttribute('aria-pressed', String(!!clip?.loop));
      buttons.Play.disabled = buttons.Loop.disabled = buttons.DelKey.disabled = scrub.disabled = !clip;
      scrub.max = clip?.duration || 1;
      $('bbDemo').hidden = $('bbAnimateAsk').hidden = !!clip;
      transport.hidden = scrub.hidden = $('bbTime').hidden = buttons.DelKey.hidden = !clip;
      select.hidden = !spec.clips?.length;
      transportState();
    }
    function save(next) {
      editor.applyBB(next, editor.aiCanvas());
    }
    function apply(reply) {
      if (!active() || !spec || spec !== editor.getBBSpec()) throw Error('bbChanged');
      const next = motion.update(spec, clip, reply);
      save(next);
      play();
      return (
        clip.name + ' · ' + (clip.duration / clip.fps).toFixed(2) + ' ' + t('seconds') + ' · ' + clip.fps + ' FPS'
      );
    }
    select.onchange = () => {
      changed();
      clip = spec.clips.find((c) => c.name === select.value) || null;
      selected.set(spec, clip);
      fit = null;
      seek(0);
      sync(true);
    };
    buttons.Start.onclick = () => seek(0);
    buttons.Prev.onclick = () => seek(frame - 1);
    buttons.Next.onclick = () => seek(frame + 1);
    buttons.Play.onclick = play;
    buttons.Loop.onclick = () => {
      const resume = !!raf,
        at = frame;
      const next = { ...clip, loop: !clip.loop, steps: [...clip.steps] };
      next.steps[0] = next.steps[0].trim().replace(/\S+$/, next.loop ? 'loop' : 'once');
      save({ ...spec, activeClip: clip.name, clips: spec.clips.map((c) => (c === clip ? next : c)) });
      seek(at);
      if (resume) play();
    };
    buttons.DelKey.onclick = () => {
      const clips = spec.clips.filter((c) => c !== clip);
      save({ ...spec, clips, activeClip: clips[0]?.name || null });
    };
    scrub.oninput = () => seek(+scrub.value);
    $('bbAnimateAsk').onclick = () => $('bbAsk').click();
    $('bbDemo').onclick = () => {
      let name = 'turntable',
        n = 1;
      while (spec.clips?.some((c) => c.name === name)) name = 'turntable_' + ++n;
      try {
        apply({
          mode: 'replace',
          steps: [
            'clip ' + name + ' 60 240 loop',
            'key 0 whole rotation 0 0 0',
            'key 240 whole rotation 0 360 0 linear'
          ]
        });
        $('bbCanvas').focus({ preventScroll: true });
      } catch (error) {
        $('bbStatus').textContent = error.message;
      }
    };
    $('bbCanvas').addEventListener('keydown', (e) => {
      if (!active() || !clip || e.code !== 'Space' || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      if (!e.repeat) play();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && active()) stop();
    });
    window.addEventListener('texgen:unload', () => sync(false));
    return {
      sync,
      active,
      apply,
      context: () => motion.context(spec, clip),
      pose() {
        if (!active() || !clip) return null;
        fit ??= motion.framing(spec, clip);
        return { ...fit, poses: motion.poses(spec, clip, frame) };
      }
    };
  };
})();
