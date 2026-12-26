// V9 MATRIX LINK: what is between his hands, as numbers (no drawing here: js/v9/fx-matrix-link.js draws it;
// tests/v9-matrix-data.test.js runs this in Node). Tile 3 of his cables sheet: glass DATA BLOCKS that glow at his palms,
// a thin LINK of light from hand to hand with a bright node, PANELS of code floating at the chest.
// WHAT the thing between his hands does (where its ends are, apart / together, the orb a fist charges, a push, a drop,
// hands down, no hands, the music) is the shared js/v9/quantum-stream.js: this file only decides where the blocks, the
// link and the panels go for it.
//
//   const md = VTMatrixData.create();
//   const L = md.step(o, { t, dt, w, a, b, bass, level })     o = VTQuantumStream's step(); a / b = the two ends (frame units, y up)
//   L.cubes      Float32Array(N * CUBE): x, y, half size, picture (0..1 of the turn), tilt, light, heat, layer (0 behind the hands, 1 in front)
//   L.link       { k, ax, ay, bx, by, half }       the line of light from hand to hand (k = 0 when they are together)
//   L.node       { x, y, r, k }                     the bright node in its middle
//   L.panels     [{ x, y, w, h, k, rows, cols, tilt }]
//   L.orb        { k, x, y, r, fill }               the block a fist charges (fill 0..1 = its ring of digits)
//   L.bursts     [{ x, y, age (0..1), r }]          a push / a drop: a ring of signs that flies out, once
//   L.core       0 = two clusters at his palms and travellers on the link .. 1 = one cluster (hands together)
//   L.spread     how far the blocks are from the middle, in face widths (for the tests and the stats)
//
//   hands apart = two clusters and a long link; together = one turning core; a fist = the core pulled tight round one
//   bright block, a ring of digits fills; a palm push / a drop = the blocks fly apart and come back on springs, a ring
//   of signs flies out; hands down = it all shrinks away (the cables take it); no hands = a small core at the chest.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTMatrixData = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const N = 14, CUBE = 8, GOLDEN = 2.399963;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const PANELS = [{ ox: -0.30, oy: 0.34, w: 0.50, h: 0.64, rows: 4, cols: 5 }, { ox: 0.35, oy: 0.30, w: 0.44, h: 0.44, rows: 3, cols: 4 }, { ox: 0.02, oy: -0.50, w: 0.90, h: 0.19, rows: 1, cols: 11 }];

  function create({ seed = 0x4d4c31 } = {}) {
    let sd = seed | 0;
    const rnd = () => { sd = (sd + 0x6d2b79f5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const H = []; for (let i = 0; i < N; i++) H.push([rnd(), rnd(), rnd()]);
    const pos = new Float32Array(N * 2), vel = new Float32Array(N * 2), cubes = new Float32Array(N * CUBE);
    const pp = new Float32Array(PANELS.length * 2), pv = new Float32Array(PANELS.length * 2);
    const st = { born: false, bursts: [], scWas: 0, kick: 0 };
    const out = { n: N, cubes, link: { k: 0, ax: 0, ay: 0, bx: 0, by: 0, half: 0 }, node: { x: 0, y: 0, r: 0, k: 0 }, panels: PANELS.map((p) => ({ x: 0, y: 0, w: 0, h: 0, k: 0, rows: p.rows, cols: p.cols, tilt: 0 })), orb: { k: 0, x: 0, y: 0, r: 0, fill: 0 }, bursts: [], core: 0, spread: 0, mid: [0, 0] };

    function step(o, env) {
      const t = num(env && env.t, 0), w = clamp(num(env && env.w, 0.3), 0.02, 3), bass = clamp(num(env && env.bass, 0), 0, 1), level = clamp(num(env && env.level, 0), 0, 1);
      let dt = num(env && env.dt, 0); if (!(dt > 0)) dt = 0; if (dt > 0.5) { dt = 0; st.born = false; }      // a long gap: everything is laid where it belongs
      const A = (env && env.a) || (o && o.a) || [0, 0], B = (env && env.b) || (o && o.b) || [0, 0];
      const ax = clamp(num(A[0], 0), -4, 4), ay = clamp(num(A[1], 0), -4, 4), bx = clamp(num(B[0], 0), -4, 4), by = clamp(num(B[1], 0), -4, 4);
      const held = clamp(num(o && o.held, 0), 0, 1), coil = clamp(num(o && o.coil, 0.5), 0, 1), orb = clamp(num(o && o.orb, 0), 0, 1), sc = clamp(num(o && o.scatter, 0), 0, 1), pulse = clamp(num(o && o.pulse, 0), 0, 1.5);
      const ball = clamp(num(o && o.ball, w * 0.42), 0.005, 3), flow = num(o && o.flow, t), thick = clamp(num(o && o.thick, w * 0.1), 0, 1);
      const mx = (ax + bx) / 2, my = (ay + by) / 2; let dx = bx - ax, dy = by - ay; const len = Math.hypot(dx, dy) || 1e-6; dx /= len; dy /= len; const nx = -dy, ny = dx;
      const SZ = 0.55 + 0.45 * held, core = ss(0.25, 0.85, coil), swell = 1 + 0.20 * pulse + 0.14 * bass;
      // a kick knocks every block outward a little (it comes back on its spring)
      const kickNow = pulse > st.kick + 0.25; st.kick = pulse;
      let spread = 0;
      for (let i = 0; i < N; i++) {
        const h = H[i], g = i < 5 ? 0 : i < 10 ? 1 : 2, q = i * CUBE;
        // ---- apart: a cluster at each palm (a little toward the other hand), and travellers on the link
        let cx, cy, size, light = 1;
        if (g < 2) {
          const sgn = g ? -1 : 1, ex = g ? bx : ax, ey = g ? by : ay, an = i * GOLDEN + flow * (0.22 + 0.22 * h[0]) * sgn, rad = w * SZ * (0.10 + 0.36 * h[1]);
          cx = ex + dx * sgn * w * 0.20 * SZ + Math.cos(an) * rad * 1.15; cy = ey + dy * sgn * w * 0.20 * SZ + Math.sin(an) * rad * 0.85;
          size = w * SZ * (0.105 + 0.125 * h[2]);
        } else {
          const u = (((flow * 0.11 * (i % 2 ? 1 : -1) + i * 0.25) % 1) + 1) % 1, bow = Math.sin(Math.PI * u);
          cx = ax + (bx - ax) * u + nx * Math.sin(u * 6.283 + i) * thick * 0.6; cy = ay + (by - ay) * u + ny * Math.sin(u * 6.283 + i) * thick * 0.6;
          size = w * SZ * 0.050 * (1 + 0.5 * bow); light = bow * (1 - core);
        }
        // ---- together: one turning core
        const an2 = i * GOLDEN + flow * 0.55, rr = ball * SZ * (0.16 + 0.80 * Math.sqrt((i + 0.5) / N));
        const kx = mx + Math.cos(an2) * rr, ky = my + Math.sin(an2) * rr * 0.9, ksize = w * SZ * (0.085 + 0.095 * h[2]);
        let tx = cx + (kx - cx) * core, ty = cy + (ky - cy) * core; size += (ksize - size) * core; if (g === 2) light += (1 - light) * core;
        // ---- a fist pulls it tight; a push / a drop throws it apart
        tx = mx + (tx - mx) * (1 - 0.78 * orb); ty = my + (ty - my) * (1 - 0.78 * orb); size *= 1 - 0.45 * orb;
        const oa = i * GOLDEN * 1.7 + 0.6, far = sc * w * (0.9 + 1.7 * h[0]);
        tx += Math.cos(oa) * far; ty += Math.sin(oa) * far * 0.85;
        // ---- it gets there on a spring (it swings past and settles: nothing here moves in a straight line)
        const p = i * 2;
        if (!st.born) { pos[p] = tx; pos[p + 1] = ty; vel[p] = vel[p + 1] = 0; }
        else if (dt > 0) {
          if (kickNow) { vel[p] += Math.cos(oa) * w * 1.6 * pulse; vel[p + 1] += Math.sin(oa) * w * 1.6 * pulse; }
          const sub = Math.max(1, Math.ceil(dt / 0.02)), hdt = dt / sub, k = 70 + 60 * held, c = 13;
          for (let s = 0; s < sub; s++) { vel[p] += ((tx - pos[p]) * k - vel[p] * c) * hdt; vel[p + 1] += ((ty - pos[p + 1]) * k - vel[p + 1] * c) * hdt; pos[p] += vel[p] * hdt; pos[p + 1] += vel[p + 1] * hdt; }
          if (!Number.isFinite(pos[p] + pos[p + 1] + vel[p] + vel[p + 1])) { pos[p] = tx; pos[p + 1] = ty; vel[p] = vel[p + 1] = 0; }
          pos[p] = clamp(pos[p], -5, 5); pos[p + 1] = clamp(pos[p + 1], -5, 5); vel[p] = clamp(vel[p], -30, 30); vel[p + 1] = clamp(vel[p + 1], -30, 30);
        }
        cubes[q] = pos[p]; cubes[q + 1] = pos[p + 1]; cubes[q + 2] = size * swell;
        cubes[q + 3] = (((h[0] + flow * (0.10 + 0.16 * h[1]) * (i % 2 ? 1 : -1) + i * 0.137) % 1) + 1) % 1;
        cubes[q + 4] = (h[2] - 0.5) * 0.9 + 0.22 * Math.sin(t * 0.5 + i) + sc * (h[0] - 0.5) * 6;
        cubes[q + 5] = light * (0.70 + 0.55 * h[1]) * (1 - 0.35 * sc);
        cubes[q + 6] = clamp(pulse * 0.9 + orb * 0.8 + 0.25 * bass, 0, 2);
        cubes[q + 7] = g < 2 && i % 5 === 4 ? 1 : 0;
        spread += Math.hypot(pos[p] - mx, pos[p + 1] - my) / w / N;
      }
      // ---- the link and its node
      const L = out.link; L.k = (1 - core) * (1 - 0.6 * orb) * (1 - 0.5 * sc); L.ax = ax; L.ay = ay; L.bx = bx; L.by = by; L.half = Math.max(thick * 0.5, w * 0.028) * (1 + 0.5 * pulse);
      const nd = out.node; nd.x = mx; nd.y = my; nd.r = w * (0.13 + 0.10 * pulse + 0.05 * bass) * SZ; nd.k = L.k;
      // ---- the panels: above the link (one below), nearer the core when his hands are together
      const reach = (0.62 + 0.38 * Math.min(1, len / (w * 1.6))) * SZ;
      for (let i = 0; i < PANELS.length; i++) {
        const P = PANELS[i], o2 = out.panels[i], p = i * 2;
        const tx = mx + P.ox * w * reach + Math.sin(t * 0.7 + i * 2.1) * w * 0.012 + (i - 1) * sc * w * 0.5, ty = my + P.oy * w * reach + Math.sin(t * 0.9 + i * 1.3) * w * 0.016 + sc * w * 0.25 * (P.oy > 0 ? 1 : -1);
        if (!st.born) { pp[p] = tx; pp[p + 1] = ty; pv[p] = pv[p + 1] = 0; }
        else if (dt > 0) {
          const sub = Math.max(1, Math.ceil(dt / 0.02)), hdt = dt / sub;
          for (let s = 0; s < sub; s++) { pv[p] += ((tx - pp[p]) * 46 - pv[p] * 8.5) * hdt; pv[p + 1] += ((ty - pp[p + 1]) * 46 - pv[p + 1] * 8.5) * hdt; pp[p] += pv[p] * hdt; pp[p + 1] += pv[p + 1] * hdt; }
          if (!Number.isFinite(pp[p] + pp[p + 1] + pv[p] + pv[p + 1])) { pp[p] = tx; pp[p + 1] = ty; pv[p] = pv[p + 1] = 0; }
        }
        o2.x = pp[p]; o2.y = pp[p + 1]; o2.w = P.w * w * reach * 0.5; o2.h = P.h * w * reach * 0.5;
        o2.k = (1 - orb) * (1 - 0.85 * sc) * (0.45 + 0.55 * held) * (0.86 + 0.14 * Math.sin(t * 23 + i * 5.1) * Math.sin(t * 7.3 + i));
        o2.tilt = (i === 0 ? 0.035 : i === 1 ? -0.045 : 0) + 0.012 * Math.sin(t * 0.6 + i);
      }
      // ---- the block a fist charges
      const ob = out.orb; ob.k = orb; ob.x = mx; ob.y = my; ob.r = w * (0.16 + 0.26 * orb) * (1 + 0.15 * pulse); ob.fill = orb;
      // ---- a push / a drop: one ring of signs
      const ev = (o && o.events) || [];
      if (ev.includes('burst') || sc > st.scWas + 0.30) st.bursts.push({ x: mx, y: my, t0: t });
      st.scWas = sc;
      out.bursts.length = 0;
      for (let i = st.bursts.length - 1; i >= 0; i--) { const b = st.bursts[i], age = (t - b.t0) / 0.75; if (!(age >= 0 && age < 1)) { st.bursts.splice(i, 1); continue; } out.bursts.push({ x: b.x, y: b.y, age, r: w * (0.30 + 2.3 * (1 - (1 - age) * (1 - age))) }); }
      if (st.bursts.length > 6) st.bursts.splice(0, st.bursts.length - 6);
      st.born = true; out.core = core; out.spread = spread; out.mid[0] = mx; out.mid[1] = my;
      return out;
    }
    return { step, state: st };
  }
  return { create, N, CUBE, PANELS };
});
