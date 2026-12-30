/*
 * better-design · interaction kit (JS, no dependencies)
 */
(function (root) {
  'use strict';

  var MIN_PRESS_MS = 90;
  var reduceMq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var PRESSABLE = '.ui-press, .ui-switch';

  function disabled(el) { return el.disabled || el.getAttribute('aria-disabled') === 'true'; }

  function pressScale(el) {
    if (el.classList.contains('ui-press--surface')) return 0.985;
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) return 0.96;
    return clamp(1 - 8 / (r.width + r.height), 0.9, 0.985).toFixed(4);
  }

  function pressOn(el, x, y) {
    if (disabled(el)) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty('--ui-press-scale', pressScale(el));
    if (x != null && r.width > 0 && r.height > 0) {
      el.style.setProperty('--ui-px', ((x - r.left) / r.width * 100).toFixed(1) + '%');
      el.style.setProperty('--ui-py', ((y - r.top) / r.height * 100).toFixed(1) + '%');
    } else {
      el.style.setProperty('--ui-px', '50%');
      el.style.setProperty('--ui-py', '50%');
    }
    el._uiPressAt = performance.now();
    clearTimeout(el._uiPressTimer);
    el.setAttribute('data-pressed', '');
  }

  function pressOff(el) {
    if (!el || !el.hasAttribute('data-pressed')) return;
    var held = performance.now() - (el._uiPressAt || 0);
    var wait = Math.max(0, MIN_PRESS_MS - held);
    clearTimeout(el._uiPressTimer);
    el._uiPressTimer = setTimeout(function () { el.removeAttribute('data-pressed'); }, wait);
  }

  function init(scope) {
    scope = scope || document;
    var active = null;
    function down(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var el = e.target.closest && e.target.closest(PRESSABLE);
      if (!el || !scope.contains(el)) return;
      active = el;
      pressOn(el, e.clientX, e.clientY);
    }
    function up() { pressOff(active); active = null; }
    function key(e) {
      if (e.repeat) return;
      var el = e.target.closest && e.target.closest(PRESSABLE);
      if (!el) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (e.type === 'keydown') pressOn(el);
        else pressOff(el);
      }
    }
    scope.addEventListener('pointerdown', down, { passive: true });
    root.addEventListener('pointerup', up, { passive: true });
    root.addEventListener('pointercancel', up, { passive: true });
    scope.addEventListener('keydown', key);
    scope.addEventListener('keyup', key);
    scope.addEventListener('focusout', function (e) {
      var el = e.target.closest && e.target.closest(PRESSABLE);
      if (el) pressOff(el);
    });
    return {
      destroy: function () {
        scope.removeEventListener('pointerdown', down);
        root.removeEventListener('pointerup', up);
        root.removeEventListener('pointercancel', up);
        scope.removeEventListener('keydown', key);
        scope.removeEventListener('keyup', key);
      }
    };
  }

  function shake(el) {
    if (reduceMq.matches) return;
    el.classList.remove('ui-shake');
    void el.offsetWidth;
    el.classList.add('ui-shake');
    el.addEventListener('animationend', function () { el.classList.remove('ui-shake'); }, { once: true });
  }

  function originFrom(pop, trigger) {
    var p = pop.getBoundingClientRect();
    var t = trigger.getBoundingClientRect();
    var x = clamp(t.left + t.width / 2 - p.left, 0, p.width);
    var y = t.top + t.height / 2 < p.top ? 0 : p.height;
    pop.style.setProperty('--ui-origin', x + 'px ' + y + 'px');
  }

  var api = root.BetterUI = root.BetterUI || {};
  api.init = init;
  api.shake = shake;
  api.originFrom = originFrom;
  api.pressScale = pressScale;
})(typeof globalThis !== 'undefined' ? globalThis : window);
