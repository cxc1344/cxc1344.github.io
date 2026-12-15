/* Spring response, signed distance to a rounded box, and RGB refraction. */
(() => {
  'use strict';
  const { clamp } = Studio;
  const lerp = (a, b, f) => a + (b - a) * f;
  function springEval(dt, stiff = 340, damp = 24, mass = 1) {
    if (dt <= 0) return 0;
    const w0 = Math.sqrt(stiff / mass),
      z = damp / (2 * Math.sqrt(stiff * mass));
    if (z < 1) {
      const wd = w0 * Math.sqrt(1 - z * z),
        env = Math.exp(-z * w0 * dt);
      return 1 - env * (Math.cos(wd * dt) + ((z * w0) / wd) * Math.sin(wd * dt));
    }
    const env = Math.exp(-w0 * dt);
    return 1 - env * (1 + w0 * dt);
  }
  function evalSpringPos(events, t, stiff = 340, damp = 24) {
    let p = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (t >= ev.snap) p += (ev.to === 1 ? 1 : -1) * springEval(t - ev.snap, stiff, damp);
    }
    return p;
  }

  function sdRoundedBox(px, py, bx, by, r) {
    const qx = Math.abs(px) - bx + r,
      qy = Math.abs(py) - by + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  }
  function sampleBilinear(data, w, h, fx, fy, ch) {
    const x0 = clamp(Math.floor(fx), 0, w - 2),
      y0 = clamp(Math.floor(fy), 0, h - 2);
    const tx = clamp(fx - x0, 0, 1),
      ty = clamp(fy - y0, 0, 1);
    const i00 = (y0 * w + x0) * 4 + ch;
    const top = data[i00] + (data[i00 + 4] - data[i00]) * tx;
    const bot = data[i00 + w * 4] + (data[i00 + w * 4 + 4] - data[i00 + w * 4]) * tx;
    return top + (bot - top) * ty;
  }

  Studio.physics = { lerp, springEval, evalSpringPos, sdRoundedBox, sampleBilinear };
})();
