(() => {
  'use strict';
  const prefs = window.BurnStudioScenePrefs;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const actions = ['Forward', 'Left', 'Backward', 'Right', 'Up', 'Down'];
  const isMovement = (code, keys) => actions.some((a) => prefs.matchKey(code, keys['fly' + a]));
  const wheelSpeed = (speed, delta) => clamp(Math.round(speed * Math.exp(-delta * 0.001) * 20) / 20, 0.2, 5);

  function hint(t, keys, speed, looking) {
    let text = t(looking ? 'flyLookHint' : 'flyHint').replace('{speed}', String(Number(speed.toFixed(2))));
    for (const action of actions)
      text = text.replace('{' + action.toLowerCase() + '}', prefs.formatKey(keys['fly' + action]));
    return text;
  }

  // Orbit cameras store a target and distance. Free look rotates about the eye instead.
  function look(cam, eye, dx, dy, canvas, wrap, constrain) {
    cam.yaw = wrap(cam.yaw - dx * 0.18);
    cam.pitch = clamp(cam.pitch + dy * 0.18, -89.5, 89.5);
    const after = window.BurnStudioSceneRenderer.createCamera(cam, canvas.width, canvas.height);
    cam.target = eye.map((v, i) => constrain(v + after.forward[i] * (cam.distance || 40), i));
  }

  function move(cam, basis, pressed, keys, dt, multiplier, constrain) {
    const held = (action) => Number([...pressed].some((code) => prefs.matchKey(code, keys['fly' + action])));
    const forward = held('Forward') - held('Backward');
    const right = held('Right') - held('Left');
    const up = held('Up') - held('Down');
    if (!forward && !right && !up) return false;
    const [rx, , rz] = basis.right;
    let [fx, , fz] = basis.forward;
    const length = Math.hypot(fx, fz);
    if (length > 1e-4) {
      fx /= length;
      fz /= length;
    } else {
      fx = rz;
      fz = -rx;
    }
    const x = fx * forward + rx * right;
    const z = fz * forward + rz * right;
    const norm = Math.hypot(x, z);
    const horizontal = norm > 1e-4 ? 1 / norm : 0;
    const step = clamp((cam.distance || 40) * 1.4, 52, 180) * multiplier * dt;
    cam.target = [x * horizontal, up, z * horizontal].map((amt, i) => constrain(cam.target[i] + amt * step, i));
    return true;
  }
  window.BurnStudioSceneNavigation = { hint, move, look, wheelSpeed, isMovement };
})();
