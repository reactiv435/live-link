// V9 HOST MASKS, between the hands (the hands layer's effects for js/v9/mask-hostmasks.js; each look picks its own):
//   'hostmask-crystal'  NEON KITTY: a CRYSTAL BALL held between his hands (or over one hand): a glass sphere with a pink
//                       swirl inside and a glowing PAW PRINT in its heart; long pink NAILS on every finger. The bass
//                       swells the swirl, a kick flashes the paw and throws glitter; two hands apart = a bigger ball.
//   'hostmask-toxic'    TOXIC GLITCH: a RADIOACTIVE ORB: a green core with a turning trefoil, PURPLE LIGHTNING jumping
//                       from the orb to his fingertips on the kick, glitch blocks; long hooked CLAWS on every finger.
//   'hostmask-conjure'  THE CONJURE MAN: the 16 elements of his sheet between the hands (VTHostMasks.VARIATIONS).
//                       A TWIST of the hand = the next variation; hands SLAM together = a variation further on (a burst);
//                       a palm PUSH = a burst of the element outward. The board: VTHostMasks.setVariation(n) / next().
// A hand gesture changes the variation for everyone: the face (its colours) and this effect read the same state.
// The music: level = size and speed, bass = swell, highs = glitter / static, a kick = a flash and a burst of sparks.
// Registered with mask-hands.js (a throw in here switches the effect off and leaves the plain hand, never a frozen frame).
(function (root) {
  'use strict';
  if (!root.VTMaskHands || typeof root.VTMaskHands.register !== 'function') return;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), TAU = Math.PI * 2;
  const ease = (v, to, dt, r) => v + (to - v) * (1 - Math.exp(-dt * r));
  const TIPS = [4, 8, 12, 16, 20];
  const HM = () => root.VTHostMasks || null;

  /** where the held thing lives: between two hands, over one, or where the framework keeps it */
  function place(F, st, scale) {
    const { dt, c, hands } = F, on = hands.filter((h) => h.k > 0.05), two = on.length >= 2, h0 = on[0] || null, h1 = on[1] || null;
    let cx = c.x, cy = c.y, R = Math.max(0.05, c.r) * scale;
    if (two) { cx = (h0.x + h1.x) / 2; cy = (h0.y + h1.y) / 2; R = clamp(Math.hypot(h0.x - h1.x, h0.y - h1.y) * 0.36, 0.06, 0.42); }
    else if (h0) { cx = h0.x; cy = h0.y + h0.L * 1.15; R = h0.L * 0.75; }
    if (!st.seen) { st.cx = cx; st.cy = cy; st.R = R; st.seen = true; }
    st.cx = ease(st.cx, cx, dt, 14); st.cy = ease(st.cy, cy, dt, 14); st.R = ease(st.R, R, dt, 9);
    // a slam: two hands come together fast
    let slam = false;
    if (two) {
      const d = Math.hypot(h0.x - h1.x, h0.y - h1.y), Lm = (h0.L + h1.L) / 2, near = Lm * 2.2;
      if (st.dPrev !== null && dt > 0) { const rate = (d - st.dPrev) / dt; if (rate < -Lm * 4.5 && d < near && st.dPrev >= near && F.t - st.slamAt > 0.9) { st.slamAt = F.t; slam = true; } }
      st.dPrev = d;
    } else st.dPrev = null;
    return { on, two, slam };
  }
  /** nails / claws: a curved blade off each fingertip along the finger, curling at the end */
  function blades(F, on, K, len, w, col, curl, glow) {
    on.forEach((h) => {
      const hk = h.k * K; if (hk < 0.02) return;
      for (const j of TIPS) {
        const tx = h.pts[j * 2], ty = h.pts[j * 2 + 1], dx0 = tx - h.pts[(j - 1) * 2], dy0 = ty - h.pts[(j - 1) * 2 + 1], l = Math.hypot(dx0, dy0) || 1e-6, dx = dx0 / l, dy = dy0 / l;
        const L = h.L * len * (j === 4 ? 0.8 : 1), side = h.side === 'left' ? -1 : 1, n = 8;
        F.ribbon(n, (i, o) => { const u = i / (n - 1), a = curl * u * u * side; const cx = dx * Math.cos(a) - dy * Math.sin(a), cy = dx * Math.sin(a) + dy * Math.cos(a); o[0] = tx + cx * L * u; o[1] = ty + cy * L * u; },
          (i) => w * h.L * (1 - 0.85 * i / (n - 1)) + 0.0015, (i, o) => { o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = hk * (0.9 + glow * (1 - i / (n - 1))); });
        F.point(tx, ty, h.L * 0.18, col[0], col[1], col[2], hk * 0.25 * glow, 2);
      }
    });
  }
  function circle(F, x, y, r, n, w, col, a, wob, t) {
    F.ribbon(n + 1, (i, o) => { const q = i / n * TAU, rr = r * (1 + (wob ? wob(q) : 0)); o[0] = x + Math.cos(q) * rr; o[1] = y + Math.sin(q) * rr; }, () => w, (i, o) => { o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = a; });
  }
  function poly(F, pts, w, col, a, closed) {
    const n = pts.length + (closed ? 1 : 0);
    F.ribbon(n, (i, o) => { const p = pts[i % pts.length]; o[0] = p[0]; o[1] = p[1]; }, () => w, (i, o) => { o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = a; });
  }
  function jagged(F, x0, y0, x1, y1, n, amp, seed, w, col, a) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1e-6, nx = -dy / l, ny = dx / l, rr = (k) => { const s = Math.sin(seed * 91.7 + k * 12.9898) * 43758.5453; return s - Math.floor(s); };
    F.ribbon(n, (i, o) => { const u = i / (n - 1), e = Math.sin(Math.PI * u) * l * amp * ((rr(i) - 0.5) * 2 + (rr(i >> 1) - 0.5)); o[0] = x0 + dx * u + nx * e; o[1] = y0 + dy * u + ny * e; }, (i) => w * (1 - 0.5 * i / (n - 1)), (i, o) => { o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = a; });
  }
  /** a skull glyph (cranium, cheek line, jaw, two lit sockets, a nose) */
  function skull(F, x, y, s, col, a, jaw) {
    const w = Math.max(0.0025, s * 0.07);
    F.ribbon(20, (i, o) => { const q = Math.PI * (-0.18 + 1.36 * i / 19); o[0] = x + Math.cos(q) * s; o[1] = y + Math.sin(q) * s * 1.05; }, () => w, (i, o) => { o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = a; });
    poly(F, [[x - s * 0.98, y - s * 0.20], [x - s * 0.70, y - s * 0.62], [x - s * 0.42, y - s * (0.95 + jaw)], [x + s * 0.42, y - s * (0.95 + jaw)], [x + s * 0.70, y - s * 0.62], [x + s * 0.98, y - s * 0.20]], w, col, a, false);
    for (const sx of [-1, 1]) { F.point(x + sx * s * 0.42, y - s * 0.05, s * 0.55, col[0], col[1], col[2], a * 0.9, 2); F.point(x + sx * s * 0.42, y - s * 0.05, s * 0.22, 1.6, 1.6, 1.6, a, 0); }
    poly(F, [[x - s * 0.12, y - s * 0.45], [x, y - s * 0.30], [x + s * 0.12, y - s * 0.45]], w * 0.8, col, a, false);
    for (let k = -2; k <= 2; k++) poly(F, [[x + k * s * 0.17, y - s * (0.70 + jaw * 0.5)], [x + k * s * 0.17, y - s * (0.86 + jaw)]], w * 0.6, col, a * 0.8, false);
  }
  function paw(F, x, y, s, col, a) {
    F.point(x, y - s * 0.25, s * 1.15, col[0], col[1], col[2], a, 0); F.point(x, y - s * 0.25, s * 2.2, col[0], col[1], col[2], a * 0.35, 2);
    for (const [px, py] of [[-0.58, 0.32], [-0.22, 0.62], [0.22, 0.62], [0.58, 0.32]]) F.point(x + px * s, y + py * s, s * 0.52, col[0], col[1], col[2], a, 0);
  }

  // ============================================================ NEON KITTY: the crystal ball
  const PINK = [1.0, 0.16, 0.62], PINK2 = [1.0, 0.62, 0.86], GLASS = [0.95, 0.85, 0.95];
  function makeCrystal({ rnd }) {
    const motes = []; for (let i = 0; i < 160; i++) motes.push([rnd(), rnd(), rnd(), rnd()]);
    const st = { seen: false, cx: 0, cy: 0, R: 0.1, dPrev: null, slamAt: -9, flash: 0, spin: 0, counts: { slam: 0, blast: 0 } };
    const PAL = { rim: [1.0, 0.22, 0.66], glow: [0.9, 0.10, 0.50], fill: [0.020, 0.010, 0.016], style: [1.2, 0.35, 0.0, 0.9] };
    function frame(F) {
      const { t, dt, au } = F, K = F.k; if (K < 0.004) { st.dPrev = null; return PAL; }
      const P = place(F, st, 1.0), lvl = au.level || 0, bass = au.bass || 0, hi = au.high || 0, kick = au.kick || 0;
      if (P.slam) st.counts.slam++;
      for (const e of F.ev) if (e.type === 'blast') { st.flash = 1; st.counts.blast++; }
      if (P.slam) st.flash = 1;
      st.flash = Math.max(st.flash * Math.exp(-dt * 3.5), kick * 0.8);
      st.spin += dt * (0.6 + 1.8 * lvl);
      const x = st.cx, y = st.cy, R = st.R * (1 + 0.10 * bass + 0.06 * st.flash);
      // the glass: a dark heart, a pink swirl inside, a bright rim and a highlight
      F.point(x, y, R * 2.4, PINK[0], PINK[1], PINK[2], K * (0.10 + 0.12 * bass + 0.25 * st.flash), 2);
      F.point(x, y, R * 1.9, 0.05, 0.0, 0.03, K * 0.4, 0);
      for (let s = 0; s < 3; s++) {
        const n = 40; F.ribbon(n, (i, o) => { const u = i / (n - 1), q = st.spin * (1 + 0.3 * s) + s * 2.1 + u * 5.2, r = R * (0.15 + 0.7 * u) * (0.85 + 0.15 * Math.sin(t * 2 + s)); o[0] = x + Math.cos(q) * r; o[1] = y + Math.sin(q) * r * 0.9; },
          (i) => R * (0.05 + 0.04 * Math.sin(Math.PI * i / (n - 1))), (i, o) => { const u = i / (n - 1); o[0] = PINK2[0]; o[1] = PINK2[1] * (0.5 + 0.5 * u); o[2] = PINK2[2]; o[3] = K * (0.25 + 0.4 * lvl) * Math.sin(Math.PI * u); });
      }
      motes.forEach((m) => { const q = m[0] * TAU + st.spin * (0.4 + m[1]), r = R * 0.9 * Math.sqrt(m[2]), tw = Math.pow(0.5 + 0.5 * Math.sin(t * (3 + 7 * m[3]) + m[0] * 50), 4); F.point(x + Math.cos(q) * r, y + Math.sin(q) * r * 0.9, R * (0.03 + 0.03 * m[3]), 1.0, 0.75, 0.95, K * tw * (0.3 + 1.2 * hi), m[3] > 0.85 ? 1 : 0); });
      paw(F, x, y - R * 0.05, R * 0.30 * (1 + 0.25 * st.flash), [1.0, 0.30 + 0.5 * st.flash, 0.75 + 0.2 * st.flash], K * (0.55 + 0.35 * bass + 0.6 * st.flash));
      circle(F, x, y, R, 64, R * 0.035 + 0.002, GLASS, K * (0.55 + 0.3 * lvl), null, t);
      circle(F, x, y, R * 1.02, 64, R * 0.09, PINK, K * (0.25 + 0.4 * bass + 0.5 * st.flash), null, t);
      F.ribbon(14, (i, o) => { const q = 1.9 + 0.9 * i / 13; o[0] = x + Math.cos(q) * R * 0.78; o[1] = y + Math.sin(q) * R * 0.78; }, (i) => R * 0.05 * Math.sin(Math.PI * i / 13), (i, o) => { o[0] = 1.4; o[1] = 1.3; o[2] = 1.4; o[3] = K * 0.8; });
      // a stand of light under it (a little claw stand when over one hand)
      if (!P.two) for (const sx of [-1, 0, 1]) F.ribbon(6, (i, o) => { const u = i / 5; o[0] = x + sx * R * (0.55 - 0.2 * u); o[1] = y - R * (0.82 + 0.35 * u); }, () => R * 0.03, (i, o) => { o[0] = PINK[0]; o[1] = PINK[1]; o[2] = PINK[2]; o[3] = K * 0.6; });
      // the beat: glitter and tiny paw prints thrown off the glass
      if (kick > 0.5 && rnd() < 0.5) for (let k = 0; k < 4; k++) { const q = rnd() * TAU, v = 0.3 + 0.5 * rnd(); F.spark(x + Math.cos(q) * R, y + Math.sin(q) * R, Math.cos(q) * v, Math.sin(q) * v, 0.5 + 0.5 * rnd(), 0.006 + 0.006 * rnd(), PINK2[0], PINK2[1], PINK2[2], rnd() < 0.3 ? 1 : 0, 1.6, 0.1); }
      if (st.flash > 0.6 && rnd() < 0.3) { const q = rnd() * TAU; paw(F, x + Math.cos(q) * R * 1.5, y + Math.sin(q) * R * 1.5, R * 0.12, PINK, K * st.flash); }
      blades(F, P.on, K, 0.42, 0.11, [1.0, 0.18, 0.62], 0.25, 0.6 + 0.8 * bass);
      return PAL;
    }
    return { palette: PAL, frame, stats: () => ({ ball: +st.R.toFixed(3), flash: +st.flash.toFixed(2), counts: { ...st.counts } }) };
  }

  // ============================================================ TOXIC GLITCH: the radioactive orb
  const LIME = [0.45, 1.0, 0.05], LIME2 = [0.8, 1.0, 0.45], VIOLET = [0.62, 0.15, 1.0], VIOLET2 = [0.9, 0.6, 1.0];
  function makeToxic({ rnd }) {
    const st = { seen: false, cx: 0, cy: 0, R: 0.1, dPrev: null, slamAt: -9, flash: 0, spin: 0, arcs: [], blocks: [], counts: { slam: 0, blast: 0, bolts: 0 } };
    const PAL = { rim: [0.50, 1.0, 0.10], glow: [0.20, 0.70, 0.02], fill: [0.008, 0.018, 0.004], style: [1.3, 0.25, 1.4, 0.7] };
    function frame(F) {
      const { t, dt, au } = F, K = F.k; if (K < 0.004) { st.dPrev = null; return PAL; }
      const P = place(F, st, 1.0), lvl = au.level || 0, bass = au.bass || 0, hi = au.high || 0, kick = au.kick || 0;
      for (const e of F.ev) if (e.type === 'blast') { st.flash = 1; st.counts.blast++; }
      if (P.slam) { st.flash = 1; st.counts.slam++; }
      st.flash = Math.max(st.flash * Math.exp(-dt * 3), kick * 0.7);
      st.spin += dt * (0.8 + 2.5 * lvl + 3 * st.flash);
      const x = st.cx, y = st.cy, R = st.R * 0.9 * (1 + 0.12 * bass + 0.1 * st.flash);
      F.point(x, y, R * 3.0, LIME[0], LIME[1], LIME[2], K * (0.12 + 0.15 * bass + 0.3 * st.flash), 2);
      F.point(x, y, R * 1.6, LIME[0], LIME[1], LIME[2], K * 0.55, 0);
      F.point(x, y, R * 0.9, 1.2, 1.4, 0.8, K * (0.6 + 0.4 * bass), 0);
      // the trefoil: three dark blades turning on the core, a dark hub
      for (let b = 0; b < 3; b++) {
        const q0 = st.spin + b * TAU / 3, n = 10;
        F.ribbon(n, (i, o) => { const q = q0 + (i / (n - 1) - 0.5) * 1.0; o[0] = x + Math.cos(q) * R * 0.62; o[1] = y + Math.sin(q) * R * 0.62; }, () => R * 0.42, (i, o) => { o[0] = 0.02; o[1] = 0.05; o[2] = 0.0; o[3] = K * 0.85; });
      }
      F.point(x, y, R * 0.28, 0.02, 0.05, 0.0, K * 0.9, 0); F.point(x, y, R * 0.16, LIME2[0], LIME2[1], LIME2[2], K, 0);
      // the shell: a wobbling radioactive edge, an outer hazard ring of dashes
      circle(F, x, y, R * 1.05, 72, R * 0.06, LIME2, K * (0.6 + 0.4 * lvl), (q) => 0.05 * Math.sin(q * 7 + t * 5) * (0.4 + bass), t);
      for (let d = 0; d < 18; d++) { const q = d / 18 * TAU - st.spin * 0.3; if (d % 3 === 2) continue; F.ribbon(4, (i, o) => { const qq = q + i / 3 * 0.25; o[0] = x + Math.cos(qq) * R * 1.45; o[1] = y + Math.sin(qq) * R * 1.45; }, () => R * 0.04, (i, o) => { o[0] = VIOLET[0]; o[1] = VIOLET[1]; o[2] = VIOLET[2]; o[3] = K * (0.4 + 0.5 * hi); }); }
      // purple lightning: orb -> fingertips (and wild arcs off the orb) on the kick and the highs
      if (rnd() < dt * (2 + 16 * kick + 8 * hi + 20 * st.flash)) {
        const tips = []; P.on.forEach((h) => TIPS.forEach((j) => tips.push([h.pts[j * 2], h.pts[j * 2 + 1]])));
        const q = rnd() * TAU, to = tips.length && rnd() < 0.7 ? tips[Math.floor(rnd() * tips.length)] : [x + Math.cos(q) * R * (2.2 + 1.5 * rnd()), y + Math.sin(q) * R * (2.2 + 1.5 * rnd())];
        st.arcs.push({ t0: t, life: 0.08 + 0.14 * rnd(), to, seed: rnd() * 99 }); st.counts.bolts++;
      }
      for (let k = st.arcs.length - 1; k >= 0; k--) {
        const A = st.arcs[k], age = (t - A.t0) / A.life; if (age >= 1) { st.arcs.splice(k, 1); continue; }
        const q = Math.atan2(A.to[1] - y, A.to[0] - x), fx = x + Math.cos(q) * R, fy = y + Math.sin(q) * R, s = A.seed + Math.floor(t * 30);
        jagged(F, fx, fy, A.to[0], A.to[1], 16, 0.16, s, R * 0.05, VIOLET2, K * (1 - age) * 1.3);
        jagged(F, fx, fy, A.to[0], A.to[1], 16, 0.22, s + 3, R * 0.14, VIOLET, K * (1 - age) * 0.5);
        F.point(A.to[0], A.to[1], R * 0.5, VIOLET[0], VIOLET[1], VIOLET[2], K * (1 - age), 2);
      }
      // glitch blocks round it (they jump on the kick)
      const tick = Math.floor(t * (6 + 14 * kick));
      for (let b = 0; b < 10; b++) {
        const r1 = Math.abs(Math.sin(tick * 3.1 + b * 7.7) * 43758.5) % 1, r2 = Math.abs(Math.sin(tick * 5.3 + b * 3.3) * 23421.6) % 1; if (r1 > 0.35 + 0.5 * kick + 0.3 * hi) continue;
        const bx = x + (r2 - 0.5) * R * 5, by = y + (r1 - 0.5) * R * 4, bw = R * (0.2 + 0.5 * r2), col = b % 3 ? LIME : VIOLET;
        F.ribbon(2, (i, o) => { o[0] = bx + (i ? bw : 0); o[1] = by; }, () => R * (0.04 + 0.06 * r1), (i, o) => { o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = K * 0.6; });
      }
      if (st.flash > 0.5 && rnd() < 0.5) for (let k = 0; k < 5; k++) { const q = rnd() * TAU, v = 0.5 + 0.6 * rnd(); F.spark(x, y, Math.cos(q) * v, Math.sin(q) * v, 0.4 + 0.4 * rnd(), 0.008, LIME2[0], LIME2[1], LIME2[2], 0, 2.0, 0); }
      blades(F, P.on, K, 0.75, 0.16, [0.88, 1.0, 0.82], 0.85, 0.4 + 0.6 * kick);
      blades(F, P.on, K, 0.75, 0.30, [0.30, 0.9, 0.05], 0.85, 0.0);
      return PAL;
    }
    return { palette: PAL, frame, stats: () => ({ orb: +st.R.toFixed(3), bolts: st.arcs.length, counts: { ...st.counts } }) };
  }

  // ============================================================ THE CONJURE MAN: 16 elements
  const FALLBACK = [['Root Circle', [1.55, 0.55, 0.06], [1.6, 1.05, 0.35], 'circle']];
  function makeConjure({ rnd }) {
    const motes = []; for (let i = 0; i < 220; i++) motes.push([rnd(), rnd(), rnd(), rnd(), rnd()]);
    const st = { seen: false, cx: 0, cy: 0, R: 0.1, dPrev: null, slamAt: -9, flash: 0, spin: 0, burst: -9, lastVar: -1, swap: 1, counts: { twist: 0, slam: 0, blast: 0 } };
    const PAL = { rim: [1, 0.5, 0.05], glow: [0.8, 0.3, 0.02], fill: [0.012, 0.008, 0.004], style: [1.0, 0.55, 0.6, 0.9] };
    function vr() {
      const H = HM(); if (!H) return { i: 0, el: 'circle', A: FALLBACK[0][1], B: FALLBACK[0][2] };
      const v = H.variation(); return { i: v.i, el: v.element, A: v.colour.map((c) => Math.min(1.4, c / 1.3)), B: v.colour2.map((c) => Math.min(1.4, c / 1.3)) };
    }
    function frame(F) {
      const { t, dt, au } = F, K = F.k; if (K < 0.004) { st.dPrev = null; return PAL; }
      const P = place(F, st, 1.0), lvl = au.level || 0, bass = au.bass || 0, hi = au.high || 0, kick = au.kick || 0, H = HM();
      // the gestures that change the variation (the face follows: it reads the same state)
      for (const e of F.ev) {
        if (e.type === 'reverse' && H) { H.next(e.dir < 0 ? -1 : 1, 'twist'); st.counts.twist++; }
        if (e.type === 'blast') { st.burst = t; st.counts.blast++; }
      }
      if (P.slam && H) { H.next(1, 'slam'); st.burst = t; st.counts.slam++; }
      const V = vr(); if (V.i !== st.lastVar) { if (st.lastVar >= 0) { st.swap = 0; st.burst = t; } st.lastVar = V.i; }
      st.swap = Math.min(1, st.swap + dt / 0.5);
      st.flash = Math.max(st.flash * Math.exp(-dt * 3.5), kick * 0.8, Math.exp(-(t - st.burst) * 4));
      st.spin += dt * (0.5 + 1.6 * lvl);
      const x = st.cx, y = st.cy, R = st.R * (1 + 0.10 * bass) * (0.6 + 0.4 * st.swap) * (1 + 0.15 * st.flash), A = V.A, B = V.B, k = K * (0.4 + 0.6 * st.swap), sp = st.spin;
      PAL.rim = A; PAL.glow = A.map((c) => c * 0.6);
      F.point(x, y, R * 2.6, A[0], A[1], A[2], k * (0.08 + 0.1 * bass + 0.2 * st.flash), 2);
      const ring = (r, a, w) => circle(F, x, y, r, 64, w || R * 0.03, A, a, null, t);
      const shard = (px, py, s, q, col, a) => poly(F, [[px + Math.cos(q) * s, py + Math.sin(q) * s], [px + Math.cos(q + 1.7) * s * 0.4, py + Math.sin(q + 1.7) * s * 0.4], [px - Math.cos(q) * s * 0.7, py - Math.sin(q) * s * 0.7], [px + Math.cos(q - 1.7) * s * 0.4, py + Math.sin(q - 1.7) * s * 0.4]], s * 0.12, col, a, true);
      switch (V.el) {
        case 'circle': { // ROOT CIRCLE: a rune circle (rings, ticks, a seven-point star) turning
          ring(R, k * 0.9); ring(R * 0.8, k * 0.6); ring(R * 1.18, k * 0.35, R * 0.015);
          for (let i = 0; i < 24; i++) { const q = sp + i / 24 * TAU, l = i % 3 ? 0.08 : 0.18; poly(F, [[x + Math.cos(q) * R * 0.82, y + Math.sin(q) * R * 0.82], [x + Math.cos(q) * R * (0.82 + l), y + Math.sin(q) * R * (0.82 + l)]], R * 0.02, B, k * 0.8, false); }
          const star = []; for (let i = 0; i < 7; i++) { const q = -sp * 0.7 + i * 3 / 7 * TAU; star.push([x + Math.cos(q) * R * 0.75, y + Math.sin(q) * R * 0.75]); } poly(F, star, R * 0.025, A, k * (0.7 + 0.3 * bass), true);
          F.point(x, y, R * 0.3, B[0], B[1], B[2], k * (0.6 + 0.4 * st.flash), 1); break;
        }
        case 'river': { // RIVER SPIRIT: streams of water winding through, a spirit face of foam
          for (let s = 0; s < 6; s++) { const n = 30; F.ribbon(n, (i, o) => { const u = i / (n - 1); o[0] = x - R * 1.4 + u * R * 2.8; o[1] = y + (s - 2.5) * R * 0.16 + Math.sin(u * 7 + t * 3 + s) * R * 0.18 * (0.6 + bass); }, (i) => R * (0.04 + 0.03 * Math.sin(Math.PI * i / (n - 1))), (i, o) => { const u = i / (n - 1); const c = s % 2 ? A : B; o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = k * 0.7 * Math.sin(Math.PI * u); }); }
          motes.slice(0, 60).forEach((m) => { const u = (m[0] + t * (0.3 + 0.4 * m[1])) % 1; F.point(x - R * 1.4 + u * R * 2.8, y + (m[2] - 0.5) * R * 0.9, R * 0.04, B[0], B[1], B[2], k * Math.sin(Math.PI * u), 0); }); break;
        }
        case 'breath': { // SPIRIT BREATH: a purple skull exhaling smoke that rises off it
          skull(F, x, y, R * 0.55, A, k, 0.15 * bass + 0.1 * st.flash);
          for (let w = 0; w < 10; w++) { const z = motes[w], life = (t * (0.3 + 0.3 * z[0]) + z[1]) % 1, n = 14; F.ribbon(n, (i, o) => { const u = i / (n - 1), v = life * 0.5 + u * 0.5; o[0] = x + (z[2] - 0.5) * R * 0.5 + Math.sin(v * 6 + z[3] * 20 + t) * R * 0.25 * v; o[1] = y + R * 0.3 + v * R * 1.6; }, (i) => R * (0.03 + 0.05 * i / (n - 1)), (i, o) => { const u = i / (n - 1); o[0] = B[0]; o[1] = B[1]; o[2] = B[2]; o[3] = k * 0.4 * Math.sin(Math.PI * u) * Math.sin(Math.PI * life); }); } break;
        }
        case 'leaves': { // GREENBONE PATH: leaves spiralling round a little bone
          poly(F, [[x - R * 0.45, y - R * 0.1], [x + R * 0.45, y + R * 0.1]], R * 0.07, B, k * 0.7, false);
          for (const ex of [-1, 1]) for (const ey of [-1, 1]) F.point(x + ex * R * 0.5 + ey * R * 0.03, y + ex * R * 0.11 + ey * R * 0.07, R * 0.12, B[0], B[1], B[2], k * 0.8, 0);
          for (let l = 0; l < 14; l++) { const z = motes[l], q = sp * (0.8 + 0.4 * z[0]) + l / 14 * TAU, r = R * (0.75 + 0.45 * z[1]), lx = x + Math.cos(q) * r, ly = y + Math.sin(q) * r * 0.8, a = q + 1.2 + Math.sin(t * 2 + l), s = R * (0.14 + 0.08 * z[2]), n = 8;
            F.ribbon(n, (i, o) => { const u = i / (n - 1); o[0] = lx + Math.cos(a) * s * (u - 0.5) * 2; o[1] = ly + Math.sin(a) * s * (u - 0.5) * 2; }, (i) => s * 0.45 * Math.sin(Math.PI * i / (n - 1)), (i, o) => { o[0] = A[0]; o[1] = A[1]; o[2] = A[2]; o[3] = k * 0.75; }); } break;
        }
        case 'crystal': { // CRYSTAL BIND: shards orbiting a cluster, chains of light between them
          for (let c = 0; c < 5; c++) shard(x + (c - 2) * R * 0.12, y - R * 0.1 + Math.abs(c - 2) * -R * 0.06, R * (0.45 - 0.08 * Math.abs(c - 2)), Math.PI / 2 + (c - 2) * 0.25, A, k * (0.8 + 0.4 * st.flash));
          for (let s = 0; s < 9; s++) { const q = sp + s / 9 * TAU, px = x + Math.cos(q) * R * 1.1, py = y + Math.sin(q) * R * 0.7; shard(px, py, R * 0.18, q * 2 + t, B, k * 0.8); if (s % 3 === 0) poly(F, [[x, y], [px, py]], R * 0.01, B, k * 0.3 * (0.5 + hi), false); } break;
        }
        case 'fire': { // FIRE JUDGE: flames licking up, embers, a burning ring
          for (let f = 0; f < 16; f++) { const z = motes[f], life = (t * (0.9 + 0.6 * z[0]) + z[1]) % 1, bx = x + (z[2] - 0.5) * R * 1.4 * (1 - 0.3 * life), n = 12, h = R * (0.8 + 0.8 * z[3]) * (0.7 + 0.6 * lvl);
            F.ribbon(n, (i, o) => { const u = i / (n - 1); o[0] = bx + Math.sin(u * 5 + t * 6 + f) * R * 0.12 * u; o[1] = y - R * 0.5 + u * h; }, (i) => R * 0.16 * (1 - i / (n - 1)) * Math.sin(Math.PI * life), (i, o) => { const u = i / (n - 1); o[0] = B[0] * (1 - u) + A[0] * u; o[1] = B[1] * (1 - u) + A[1] * u; o[2] = B[2] * (1 - u) + A[2] * u; o[3] = k * 0.75; }); }
          ring(R * 0.9, k * (0.5 + 0.4 * bass));
          if (rnd() < 0.4 + kick) F.spark(x + (rnd() - 0.5) * R, y, (rnd() - 0.5) * 0.2, 0.4 + 0.5 * rnd(), 0.6 + 0.6 * rnd(), 0.006, B[0], B[1], B[2], 0, 1.2, 0.4); break;
        }
        case 'orbit': { // ORBITAL MANIFEST: three tilted orbits with planets, a sun
          F.point(x, y, R * 0.45, B[0], B[1], B[2], k * (0.7 + 0.4 * bass), 1); F.point(x, y, R * 1.0, A[0], A[1], A[2], k * 0.3, 2);
          for (let o3 = 0; o3 < 3; o3++) { const tilt = o3 * 1.05 + 0.3, ry = 0.35 + 0.1 * o3, rr = R * (0.65 + 0.28 * o3); F.ribbon(65, (i, o) => { const q = i / 64 * TAU, px = Math.cos(q) * rr, py = Math.sin(q) * rr * ry; o[0] = x + px * Math.cos(tilt) - py * Math.sin(tilt); o[1] = y + px * Math.sin(tilt) + py * Math.cos(tilt); }, () => R * 0.015, (i, o) => { o[0] = A[0]; o[1] = A[1]; o[2] = A[2]; o[3] = k * 0.6; });
            const q = sp * (1.5 - 0.3 * o3) + o3 * 2, px = Math.cos(q) * rr, py = Math.sin(q) * rr * ry; F.point(x + px * Math.cos(tilt) - py * Math.sin(tilt), y + px * Math.sin(tilt) + py * Math.cos(tilt), R * 0.16, B[0], B[1], B[2], k, 0); } break;
        }
        case 'swarm': { // LIVING SWARM: butterflies flapping round in a cloud
          for (let b = 0; b < 18; b++) { const z = motes[b], q = sp * (0.6 + 0.8 * z[0]) * (z[4] > 0.5 ? 1 : -1) + z[1] * TAU, r = R * (0.4 + 0.9 * z[2]), bx = x + Math.cos(q) * r, by = y + Math.sin(q * 1.3) * r * 0.7, s = R * (0.10 + 0.07 * z[3]), flap = 0.3 + 0.7 * Math.abs(Math.sin(t * (9 + 5 * z[3]) + b));
            for (const sx of [-1, 1]) { F.point(bx + sx * s * 0.7 * flap, by + s * 0.35, s * 1.0 * flap + s * 0.2, A[0], A[1], A[2], k * 0.8, 0); F.point(bx + sx * s * 0.5 * flap, by - s * 0.35, s * 0.6 * flap + s * 0.15, B[0], B[1], B[2], k * 0.7, 0); }
            F.point(bx, by, s * 0.25, 1.4, 1.3, 1.4, k, 0); } break;
        }
        case 'liquid': { // LIQUID VEIL: a wobbling water globe, drips and a veil of droplets
          circle(F, x, y, R * 0.8, 72, R * 0.05, A, k * 0.85, (q) => 0.08 * Math.sin(q * 3 + t * 2.3) + 0.05 * Math.sin(q * 5 - t * 3.1) * (0.5 + bass), t);
          circle(F, x, y, R * 0.55, 72, R * 0.03, B, k * 0.6, (q) => 0.1 * Math.sin(q * 4 - t * 2), t);
          F.point(x - R * 0.25, y + R * 0.25, R * 0.12, 1.5, 1.5, 1.6, k * 0.8, 0);
          motes.slice(0, 40).forEach((m) => { const u = (m[0] + t * (0.25 + 0.3 * m[1])) % 1; F.point(x + (m[2] - 0.5) * R * 2.2, y + R * 0.9 - u * R * 2.2, R * 0.035, B[0], B[1], B[2], k * 0.6 * Math.sin(Math.PI * u), 0); }); break;
        }
        case 'static': { // SPIRIT STATIC: a cloud of pixels in pink and cyan, snapping to a grid on the beat
          const g = R * 0.11, tick = Math.floor(t * (8 + 20 * hi));
          for (let p = 0; p < 120; p++) { const z = motes[p], r1 = Math.abs(Math.sin(tick * 1.7 + p * 9.1) * 43758.5) % 1; if (r1 > 0.45 + 0.4 * lvl + 0.3 * kick) continue; const q = z[0] * TAU, r = R * 1.1 * Math.sqrt(z[1]), px = Math.round((x + Math.cos(q) * r) / g) * g, py = Math.round((y + Math.sin(q) * r) / g) * g, c = z[2] > 0.5 ? A : B;
            F.ribbon(2, (i, o) => { o[0] = px - g * 0.35 + (i ? g * 0.7 : 0); o[1] = py; }, () => g * 0.35, (i, o) => { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = k * (0.5 + 0.5 * r1); }); } break;
        }
        case 'vortex': { // HOLLOW PULL: spiral arms pulled into a black eye
          for (let a = 0; a < 5; a++) { const n = 36; F.ribbon(n, (i, o) => { const u = i / (n - 1), q = -sp * 2.2 + a / 5 * TAU + u * 3.6, r = R * 1.2 * (1 - u) + R * 0.08; o[0] = x + Math.cos(q) * r; o[1] = y + Math.sin(q) * r * 0.85; }, (i) => R * 0.07 * (1 - 0.7 * i / (n - 1)), (i, o) => { const u = i / (n - 1); o[0] = A[0] * (1 - u) + B[0] * u; o[1] = A[1] * (1 - u) + B[1] * u; o[2] = A[2] * (1 - u) + B[2] * u; o[3] = k * 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.1)); }); }
          F.point(x, y, R * 0.3, 0.01, 0.0, 0.02, k, 0); ring(R * 0.18, k, R * 0.02); break;
        }
        case 'gate': { // GATEWALKER: nested triangles turning both ways, a lit doorway
          for (let g = 0; g < 4; g++) { const s = R * (1.15 - 0.25 * g), q0 = (g % 2 ? -1 : 1) * sp * (0.8 + 0.3 * g) + Math.PI / 2, tri = []; for (let i = 0; i < 3; i++) tri.push([x + Math.cos(q0 + i * TAU / 3) * s, y + Math.sin(q0 + i * TAU / 3) * s]); poly(F, tri, R * 0.03, g % 2 ? B : A, k * (0.85 - 0.1 * g), true); }
          poly(F, [[x - R * 0.14, y - R * 0.28], [x - R * 0.14, y + R * 0.12], [x, y + R * 0.26], [x + R * 0.14, y + R * 0.12], [x + R * 0.14, y - R * 0.28]], R * 0.03, B, k, false);
          F.point(x, y - R * 0.05, R * 0.3, B[0], B[1], B[2], k * (0.5 + 0.5 * st.flash), 2); break;
        }
        case 'skulls': { // DEADMAN'S COMPANY: three skulls circling, their jaws chattering with the beat
          for (let s = 0; s < 3; s++) { const q = sp + s * TAU / 3, sx = x + Math.cos(q) * R * 0.75, sy = y + Math.sin(q) * R * 0.45; skull(F, sx, sy, R * (0.28 + 0.05 * Math.sin(q)), s === 1 ? B : A, k * (0.7 + 0.3 * Math.sin(q)), 0.2 * kick + 0.1 * Math.abs(Math.sin(t * 6 + s))); }
          F.point(x, y, R * 1.2, A[0], A[1], A[2], k * 0.12, 2); break;
        }
        case 'hud': { // CONJURE HUD: an open book of light under turning reticles
          const bw = R * 0.65, bh = R * 0.42, by = y - R * 0.35;
          for (const sx of [-1, 1]) { poly(F, [[x, by], [x + sx * bw, by + bh * 0.15], [x + sx * bw, by + bh], [x, by + bh * 0.8]], R * 0.025, A, k, true); for (let l = 0; l < 4; l++) poly(F, [[x + sx * bw * 0.15, by + bh * (0.3 + 0.13 * l)], [x + sx * bw * 0.85, by + bh * (0.38 + 0.13 * l)]], R * 0.01, B, k * 0.6, false); }
          for (let r = 0; r < 3; r++) { const rr = R * (0.35 + 0.25 * r), cyy = y + R * 0.55, q0 = (r % 2 ? -1 : 1) * sp * (1 + r * 0.4);
            for (let d = 0; d < 4; d++) F.ribbon(10, (i, o) => { const q = q0 + d * TAU / 4 + i / 9 * 1.1; o[0] = x + Math.cos(q) * rr; o[1] = cyy + Math.sin(q) * rr * 0.5; }, () => R * 0.02, (i, o) => { o[0] = A[0]; o[1] = A[1]; o[2] = A[2]; o[3] = k * 0.7; }); }
          poly(F, [[x - R * 0.2, y + R * 0.55], [x + R * 0.2, y + R * 0.55]], R * 0.012, B, k, false); poly(F, [[x, y + R * 0.4], [x, y + R * 0.7]], R * 0.012, B, k, false); break;
        }
        case 'lotus': { // BLOOMING ROOT: a lotus opening with the music, roots under it
          const open = 0.35 + 0.5 * lvl + 0.3 * st.flash;
          for (let layer = 0; layer < 2; layer++) for (let p = 0; p < 7; p++) { const q = Math.PI / 2 + (p - 3) * (0.32 + 0.12 * open) * (layer ? 0.7 : 1), s = R * (layer ? 0.6 : 0.85), n = 12, bx = x, by = y - R * 0.2;
            F.ribbon(n, (i, o) => { const u = i / (n - 1), ww = Math.sin(Math.PI * u) * s * 0.22; const px = Math.cos(q) * s * u, py = Math.sin(q) * s * u; o[0] = bx + px - Math.sin(q) * ww; o[1] = by + py + Math.cos(q) * ww; }, () => R * 0.02, (i, o) => { const c = layer ? B : A; o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = k * 0.85; });
            F.ribbon(n, (i, o) => { const u = i / (n - 1), ww = -Math.sin(Math.PI * u) * s * 0.22; const px = Math.cos(q) * s * u, py = Math.sin(q) * s * u; o[0] = bx + px - Math.sin(q) * ww; o[1] = by + py + Math.cos(q) * ww; }, () => R * 0.02, (i, o) => { const c = layer ? B : A; o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = k * 0.85; }); }
          for (let r = 0; r < 5; r++) { const n = 10; F.ribbon(n, (i, o) => { const u = i / (n - 1); o[0] = x + (r - 2) * R * 0.15 * u + Math.sin(u * 6 + r) * R * 0.05; o[1] = y - R * 0.2 - u * R * 0.7; }, (i) => R * 0.02 * (1 - i / (n - 1)), (i, o) => { o[0] = B[0]; o[1] = B[1]; o[2] = B[2]; o[3] = k * 0.5; }); }
          F.point(x, y - R * 0.1, R * 0.25, 1.5, 1.2, 1.5, k * 0.8, 1); break;
        }
        case 'phoenix': { // RESURRECTION BRAND: a phoenix spreading its wings, a fire tail
          const flap = Math.sin(t * (3 + 4 * lvl)) * 0.35 + 0.15 * st.flash;
          for (const sx of [-1, 1]) for (let f = 0; f < 6; f++) { const n = 12, len = R * (1.2 - 0.12 * f); F.ribbon(n, (i, o) => { const u = i / (n - 1), q = (sx > 0 ? 0 : Math.PI) + sx * (0.25 + flap + f * 0.12) * (0.4 + u); o[0] = x + Math.cos(q) * len * u; o[1] = y + R * 0.1 + Math.sin(q) * len * u * 0.9 - f * R * 0.04 * u; }, (i) => R * 0.05 * (1 - i / (n - 1)) + R * 0.01, (i, o) => { const u = i / (n - 1), c = f % 2 ? B : A; o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = k * (0.9 - 0.5 * u); }); }
          for (let tl = 0; tl < 5; tl++) { const n = 14; F.ribbon(n, (i, o) => { const u = i / (n - 1); o[0] = x + (tl - 2) * R * 0.12 * u + Math.sin(u * 5 + t * 4 + tl) * R * 0.08 * u; o[1] = y - u * R * 1.1; }, (i) => R * 0.05 * (1 - i / (n - 1)), (i, o) => { o[0] = A[0]; o[1] = A[1]; o[2] = A[2]; o[3] = k * 0.7; }); }
          F.point(x, y + R * 0.25, R * 0.16, B[0], B[1], B[2], k, 1); F.point(x, y, R * 1.3, A[0], A[1], A[2], k * 0.15, 2);
          if (rnd() < 0.5 + kick) F.spark(x + (rnd() - 0.5) * R * 0.4, y - R, (rnd() - 0.5) * 0.15, -0.1 - 0.2 * rnd(), 0.5 + 0.5 * rnd(), 0.006, B[0], B[1], B[2], 0, 1.4, -0.3); break;
        }
        default: ring(R, k);
      }
      // a variation change / a burst: a shockwave ring and pixels thrown out
      const be = t - st.burst; if (be < 0.8) { const e = be / 0.8; circle(F, x, y, R * (1 + 2.2 * e), 64, R * 0.06 * (1 - e), B, K * (1 - e) * 1.2, null, t); if (be < 0.05) for (let p = 0; p < 24; p++) { const q = p / 24 * TAU, v = 0.6 + 0.4 * rnd(); F.spark(x, y, Math.cos(q) * v, Math.sin(q) * v, 0.6, 0.009, A[0], A[1], A[2], 0, 2.2, 0); } }
      // pixel glints on his fingertips in the variation's colour
      P.on.forEach((h) => { const hk = h.k * K; TIPS.forEach((j, n) => F.point(h.pts[j * 2], h.pts[j * 2 + 1], h.L * (0.08 + 0.06 * Math.sin(t * 7 + n)), A[0], A[1], A[2], hk * (0.5 + 0.5 * kick), 1)); });
      return PAL;
    }
    return { palette: PAL, frame, stats: () => ({ variation: (HM() && HM().variation().name) || null, element: vr().el, counts: { ...st.counts } }) };
  }

  root.VTMaskHands.register('hostmask-crystal', makeCrystal);
  root.VTMaskHands.register('hostmask-toxic', makeToxic);
  root.VTMaskHands.register('hostmask-conjure', makeConjure);
  root.VTHostMaskFx = { NAMES: ['hostmask-crystal', 'hostmask-toxic', 'hostmask-conjure'], makeCrystal, makeToxic, makeConjure };
})(typeof globalThis !== 'undefined' ? globalThis : self);
