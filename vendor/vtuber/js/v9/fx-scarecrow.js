// V9 SPECTRAL SCARECROW, the smoke between his hands (the hands layer's effect 'scarecrow-smoke'; his board's panels):
//   SMOKE ORBIT          two hands up, open      = a ring of smoke circles between his hands
//   PARTICLE COMPRESSION fist (the charge)       = the smoke is pulled into a dense, glowing ball
//   VORTEX CONTROL       twist                   = the smoke winds into a spiral (a twist turns it the other way)
//   TENDRIL STRETCH      pinch and pull apart    = strands of smoke web between his fingers
//   SPECTRAL SHOCKWAVE   palm push               = a blast of smoke rings runs out
//   DUALITY COLLISION    hands slam together     = a burst of embers where they meet
// (ASH REASSEMBLY and PHANTOM FORM are the face's: js/v9/mask-scarecrow.js. The smoke here flares with PHANTOM FORM.)
// The music: the level thickens the smoke and speeds it, a kick throws embers off it. Smoke = a warm neutral grey,
// straw gold and ember orange for the sparks; no blue. Nothing here flashes the whole frame.
// Registered with mask-hands.js (the framework owns the hands, the buffers and the drawing; a throw in here switches
// the effect off and leaves the plain hand, never a frozen frame).
(function (root) {
  'use strict';
  if (!root.VTMaskHands || typeof root.VTMaskHands.register !== 'function') return;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), TAU = Math.PI * 2;
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const ease = (v, to, dt, r) => v + (to - v) * (1 - Math.exp(-dt * r));
  const SM = [1.0, 0.965, 0.915], WARM = [1.0, 0.86, 0.66], STRAW = [1.0, 0.56, 0.13], EMBER = [1.0, 0.26, 0.03];
  const PALETTE = { rim: [0.95, 0.92, 0.87], glow: [0.62, 0.59, 0.55], fill: [0.050, 0.046, 0.042], style: [0.20, 1.9, 0.55, 1.0] };
  const TIPS = [4, 8, 12, 16, 20];

  function make({ rnd }) {
    const NS = 120, strand = []; for (let i = 0; i < NS; i++) strand.push([rnd(), rnd(), rnd(), rnd(), rnd(), rnd()]);
    const NB = 420, ball = []; for (let i = 0; i < NB; i++) ball.push([rnd(), rnd(), rnd(), rnd()]);
    const st = { orb: 0, comp: 0, vort: 0, vortAt: -9, tend: 0, shock: -9, shockP: 0, shockX: 0, shockY: 0, coll: -9, collX: 0, collY: 0, dPrev: null, spin: 0, flow: 0, dir: 1, dirE: 1, cx: 0, cy: 0, half: 0.2, seen: false, lastGesture: '', counts: { orbit: 0, compression: 0, vortex: 0, tendril: 0, shockwave: 0, collision: 0 } };
    const link = () => root.VTScarecrowLink || null;

    function frame(F) {
      const { t, dt, c, au, hands } = F, K = F.k; if (K < 0.004) { st.dPrev = null; return; }
      const L = link(), ph = L ? L.phantom || 0 : 0, lvl = au.level || 0, kick = au.kick || 0;
      const on = hands.filter((h) => h.k > 0.05), two = on.length >= 2, h0 = on[0] || null, h1 = on[1] || null;
      // where the smoke lives: between two hands, or just above one
      let cx = c.x, cy = c.y, half = Math.max(0.05, c.r);
      if (two) { cx = (h0.x + h1.x) / 2; cy = (h0.y + h1.y) / 2; half = Math.max(0.06, Math.hypot(h0.x - h1.x, h0.y - h1.y) / 2); }
      else if (h0) { cx = h0.x; cy = h0.y + h0.L * 0.9; half = h0.L * 0.9; }
      if (!st.seen) { st.cx = cx; st.cy = cy; st.half = half; st.seen = true; }
      st.cx = ease(st.cx, cx, dt, 14); st.cy = ease(st.cy, cy, dt, 14); st.half = ease(st.half, half, dt, 10); cx = st.cx; cy = st.cy; half = st.half;
      const pose = (h, p) => h && h.pose === p, fists = on.filter((h) => pose(h, 'fist')).length, pinches = on.filter((h) => pose(h, 'pinch')).length;
      // ---- what happened
      for (const e of F.ev) {
        if (e.type === 'blast') { st.shock = t; st.shockP = clamp(e.power || 1, 0.5, 1.4); st.shockX = cx; st.shockY = cy; st.counts.shockwave++; st.lastGesture = 'shockwave'; }
        else if (e.type === 'reverse') { st.vortAt = t; st.dir = e.dir || -st.dir; st.counts.vortex++; st.lastGesture = 'vortex'; }
      }
      // DUALITY COLLISION: two hands come together fast
      if (two) {
        const d = Math.hypot(h0.x - h1.x, h0.y - h1.y), Lm = (h0.L + h1.L) / 2, near = Lm * 2.2;
        if (st.dPrev !== null && dt > 0) { const rate = (d - st.dPrev) / dt; if (rate < -Lm * 4.5 && d < near && st.dPrev >= near && t - st.coll > 0.9) { st.coll = t; st.collX = (h0.x + h1.x) / 2; st.collY = (h0.y + h1.y) / 2; st.counts.collision++; st.lastGesture = 'collision'; } }
        st.dPrev = d;
      } else st.dPrev = null;
      const charging = !!c.charging || fists > 0, tendOn = pinches >= (two ? 2 : 1) || !!c.grabbing;
      const vortOn = t - st.vortAt < 2.6;
      st.comp = ease(st.comp, charging ? 1 : 0, dt, charging ? 5 : 3);
      st.tend = ease(st.tend, tendOn && !charging ? 1 : 0, dt, 6);
      st.vort = ease(st.vort, vortOn ? 1 : 0, dt, vortOn ? 6 : 2.2);
      st.orb = ease(st.orb, two && !charging && !tendOn ? 1 : 0, dt, 4);
      if (st.orb > 0.6 && st.lastGesture !== 'orbit' && !vortOn) { st.lastGesture = 'orbit'; st.counts.orbit++; }
      if (st.comp > 0.6 && st.lastGesture !== 'compression') { st.lastGesture = 'compression'; st.counts.compression++; }
      if (st.tend > 0.6 && st.lastGesture !== 'tendril') { st.lastGesture = 'tendril'; st.counts.tendril++; }
      st.dirE = ease(st.dirE, st.dir, dt, 3);
      const speed = 0.55 + 1.5 * lvl + 2.4 * st.comp + 3.2 * st.vort + 1.5 * ph;
      st.spin += dt * speed * st.dirE; st.flow += dt * (0.6 + 1.4 * lvl + 1.2 * ph);
      const dens = 0.55 + 0.45 * Math.min(1, lvl * 1.3) + 0.5 * ph, gain = K * (0.85 + 0.35 * lvl + 0.25 * kick + 0.6 * ph);
      const charge = Math.max(c.charge || 0, st.comp * 0.35), hot = Math.max(c.heat || 0, charge);

      // ---- SMOKE ORBIT: a ring of smoke that circles between his hands (and the VORTEX: the same smoke wound into a spiral)
      const ringK = Math.max(st.orb, st.vort) * (1 - 0.85 * st.comp) * (1 - 0.7 * st.tend);
      if (ringK > 0.02) {
        const tilt = two ? Math.atan2(h1.y - h0.y, h1.x - h0.x) : 0, ct = Math.cos(tilt), sn = Math.sin(tilt), R = half * (two ? 0.92 : 1.1), V = st.vort, squash = 0.40 + 0.25 * V;
        const nStr = Math.round(NS * Math.min(1, dens));
        for (let s = 0; s < nStr; s++) {
          const z = strand[s], wide = s % 7 === 0, n = 22, a0 = z[0] * TAU + st.spin * (0.7 + 0.6 * z[1]), span = (0.5 + 1.3 * z[2]) * (1 + 0.8 * V), rr = R * (0.74 + 0.46 * z[3]), wob = 0.05 + 0.10 * z[4];
          const al = gain * ringK * (wide ? 0.11 : 0.62) * (0.5 + 0.7 * z[5]) * (1 - 0.8 * V);
          F.ribbon(n, (i, o) => {
            const u = i / (n - 1), a = a0 + u * span * st.dirE, rad = rr * (1 + wob * Math.sin(a * 3 + z[4] * 20 + st.flow * 1.3) + 0.05 * Math.sin(a * 7 - st.flow * 2 + z[1] * 30)) * (1 - V * 0.72 * (1 - u) * (0.4 + 0.6 * z[3]));
            const ex = Math.cos(a) * rad, ey = Math.sin(a) * rad * squash + R * 0.10 * Math.sin(a * 2 + z[2] * 9 + st.flow);
            o[0] = cx + ex * ct - ey * sn; o[1] = cy + ex * sn + ey * ct;
          }, (i) => { const u = i / (n - 1); return (wide ? 0.045 + 0.04 * z[1] : 0.0040 + 0.0060 * z[1]) * (0.35 + Math.sin(Math.PI * u)); },
          (i, o) => { const u = i / (n - 1), f = 0.6 + 0.4 * Math.sin(u * 11 + z[5] * 30 - st.flow * 3); o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = al * Math.sin(Math.PI * u) * f; });
        }
        // a soft body of smoke in the ring, and its embers on the kick
        for (let q = 0; q < 10; q++) { const a = st.spin * 0.8 + q * TAU / 10, ex = Math.cos(a) * R, ey = Math.sin(a) * R * squash; F.point(cx + ex * ct - ey * sn, cy + ex * sn + ey * ct, R * 0.42, SM[0], SM[1], SM[2], gain * ringK * 0.09, 2); }
        if (kick > 0.4 && rnd() < dt * 60 * 0.6) for (let q = 0; q < 5; q++) { const a = rnd() * TAU, ex = Math.cos(a) * R, ey = Math.sin(a) * R * squash; F.spark(cx + ex * ct - ey * sn, cy + ex * sn + ey * ct, -Math.sin(a) * 0.5 * st.dirE + (rnd() - 0.5) * 0.3, 0.3 + 0.5 * rnd(), 0.5 + 0.6 * rnd(), 0.006 + 0.006 * rnd(), EMBER[0], EMBER[1] + 0.2 * rnd(), EMBER[2], 0, 1.6, 0.5); }
        // VORTEX CONTROL: the heart of the spiral
        if (V > 0.05) for (let arm = 0; arm < 6; arm++) for (let q = 0; q < 6; q++) {
          const z = strand[arm * 6 + q], n = 30, wide = q === 0, Rv = R * 1.25, a0 = arm * TAU / 6 + st.spin * 1.6 + (z[0] - 0.5) * 0.5;
          F.ribbon(n, (i, o) => { const u = i / (n - 1), r = Rv * (0.05 + 0.95 * u) * (0.85 + 0.3 * z[1]), a = a0 - st.dirE * (4.6 * Math.pow(u, 0.7) + 0.25 * Math.sin(u * 9 + z[2] * 20 + st.flow * 2)); o[0] = cx + Math.cos(a) * r; o[1] = cy + Math.sin(a) * r * 0.78; },
            (i) => { const u = i / (n - 1); return (wide ? 0.05 : 0.004 + 0.007 * z[3]) * (0.3 + u); }, (i, o) => { const u = i / (n - 1); o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = gain * V * (wide ? 0.10 : 0.60) * (0.5 + 0.6 * z[4]) * Math.sin(Math.PI * Math.min(1, u * 1.1)) * (0.6 + 0.4 * Math.sin(u * 14 - st.flow * 5 + z[5] * 20)); });
        }
        if (V > 0.05) { F.point(cx, cy, R * 0.55, SM[0], SM[1], SM[2], gain * V * 0.35, 2); F.point(cx, cy, R * 0.16, WARM[0], WARM[1], WARM[2], gain * V * 0.9, 0); }
      }
      // ---- PARTICLE COMPRESSION: the smoke is pulled into a dense ball that glows hotter as it fills
      if (st.comp > 0.02) {
        const Rb = Math.max(0.03, half * (two ? 0.55 : 0.75)) * (1.15 - 0.55 * charge), Kc = gain * st.comp;
        for (let i = 0; i < NB; i++) {
          const z = ball[i], a = z[0] * TAU + st.spin * (1.2 + 2.2 * z[1]), r = Rb * Math.pow(z[2], 0.6) * (1 + 0.12 * Math.sin(t * 3 + z[3] * 40));
          const hotK = hot * (1 - z[2]);
          F.point(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92, Rb * (0.08 + 0.16 * z[3]), SM[0] * (1 - hotK) + WARM[0] * hotK, SM[1] * (1 - hotK) + WARM[1] * hotK, SM[2] * (1 - hotK) + WARM[2] * hotK, Kc * (0.55 + 0.7 * z[1]) * (1.2 - z[2]), 0);
        }
        F.point(cx, cy, Rb * 2.6, SM[0], SM[1], SM[2], Kc * (0.16 + 0.10 * kick), 2);
        F.point(cx, cy, Rb * 1.15, WARM[0], WARM[1], WARM[2], Kc * (0.35 + 0.9 * hot), 2);
        F.point(cx, cy, Rb * (0.30 + 0.25 * hot), 1.0, 0.80 - 0.25 * hot, 0.50 - 0.35 * hot, Kc * (0.5 + 1.6 * hot), 0);
        // the smoke streaming in: curved strands from far out, winding into the ball
        for (let s = 0; s < 34; s++) {
          const z = strand[s], n = 18, a0 = z[0] * TAU + st.spin * 0.6, far = Rb * (2.6 + 2.6 * z[1]), life = (st.flow * (0.5 + 0.5 * z[2]) + z[3]) % 1;
          F.ribbon(n, (i, o) => { const u = i / (n - 1), w = clamp(life + u * 0.45, 0, 1), r = far * (1 - w) * (1 - w) + Rb * 0.5, a = a0 + w * (2.2 + 1.5 * z[4]) * st.dirE; o[0] = cx + Math.cos(a) * r; o[1] = cy + Math.sin(a) * r * 0.92; },
            (i) => 0.004 + 0.008 * z[5] * Math.sin(Math.PI * i / (n - 1)), (i, o) => { const u = i / (n - 1); o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = Kc * 0.75 * Math.sin(Math.PI * u) * Math.sin(Math.PI * life); });
        }
        if (rnd() < dt * 60 * (0.3 + charge)) { const a = rnd() * TAU, d = Rb * (2.4 + 2 * rnd()); F.spark(cx + Math.cos(a) * d, cy + Math.sin(a) * d, -Math.cos(a) * d * 2.4, -Math.sin(a) * d * 2.4, 0.4, 0.006, STRAW[0], STRAW[1], STRAW[2], 0, 0.3, 0); }
      }
      // ---- TENDRIL STRETCH: strands of smoke web between his fingers
      if (st.tend > 0.02) {
        const Kt = gain * st.tend;
        if (two) {
          const d = half * 2, taut = ss(h0.L * 1.2, h0.L * 6, d);
          for (let s = 0; s < 40; s++) {
            const z = strand[s], n = 24, ja = TIPS[s % 5], jb = TIPS[(s % 5 + (s >= 25 ? 1 + (s % 3) : 0)) % 5], ax = h0.pts[ja * 2], ay = h0.pts[ja * 2 + 1], bx = h1.pts[jb * 2], by = h1.pts[jb * 2 + 1];
            const sag = (0.10 + 0.30 * z[0]) * d * (1 - 0.55 * taut) * (z[1] < 0.5 ? 1 : -0.6), wide = s % 9 === 0;
            F.ribbon(n, (i, o) => { const u = i / (n - 1), b = Math.sin(Math.PI * u), wv = 0.03 * d * Math.sin(u * (7 + 9 * z[2]) + st.flow * (2 + 3 * z[3]) + z[4] * 20) * b; o[0] = ax + (bx - ax) * u + wv * 0.4; o[1] = ay + (by - ay) * u - sag * b + wv; },
              (i) => { const u = i / (n - 1); return (wide ? 0.035 : 0.0036 + 0.0050 * z[5]) * (1.25 - Math.sin(Math.PI * u) * (0.3 + 0.5 * taut)); },
              (i, o) => { const u = i / (n - 1), bead = 0.6 + 0.4 * Math.sin(u * 23 + z[2] * 40 - st.flow * 4); o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = Kt * (wide ? 0.10 : 0.80) * (0.5 + 0.6 * z[3]) * bead * (0.45 + 0.55 * Math.abs(Math.cos(Math.PI * u))); });
          }
          // the web: short threads across neighbouring strands
          const A = [0, 0], B = [0, 0];
          for (let s = 0; s < 16; s++) {
            const z = strand[40 + s], u = 0.15 + 0.7 * z[0], ja = TIPS[s % 5], jb = TIPS[(s + 1) % 5], n = 8;
            const at = (j, o) => { const ax = h0.pts[j * 2], ay = h0.pts[j * 2 + 1], bx = h1.pts[j * 2], by = h1.pts[j * 2 + 1]; o[0] = ax + (bx - ax) * u; o[1] = ay + (by - ay) * u - 0.2 * d * (1 - 0.55 * taut) * Math.sin(Math.PI * u); };
            at(ja, A); at(jb, B); const a0 = A[0], a1 = A[1], b0 = B[0], b1 = B[1];
            F.ribbon(n, (i, o) => { const v = i / (n - 1); o[0] = a0 + (b0 - a0) * v; o[1] = a1 + (b1 - a1) * v + 0.01 * Math.sin(Math.PI * v); }, () => 0.0022, (i, o) => { o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = Kt * 0.22 * Math.sin(Math.PI * i / (n - 1)); });
          }
          for (const h of [h0, h1]) for (const j of TIPS) F.point(h.pts[j * 2], h.pts[j * 2 + 1], h.L * 0.16, SM[0], SM[1], SM[2], Kt * 0.5, 0);
        } else if (h0) {
          // one hand: strands drawn up out of the pinched fingers
          const px = h0.pts[8 * 2], py = h0.pts[8 * 2 + 1];
          for (let s = 0; s < 14; s++) {
            const z = strand[s], n = 20, len = h0.L * (1.5 + 2.5 * z[0]), a = Math.PI / 2 + (z[1] - 0.5) * 2.2;
            F.ribbon(n, (i, o) => { const u = i / (n - 1), wv = 0.12 * len * Math.sin(u * 5 + st.flow * 2 + z[2] * 20) * u; o[0] = px + Math.cos(a) * len * u - Math.sin(a) * wv; o[1] = py + Math.sin(a) * len * u + Math.cos(a) * wv; }, () => 0.003 + 0.003 * z[3], (i, o) => { const u = i / (n - 1); o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = Kt * 0.35 * (1 - u) * Math.min(1, u * 8); });
          }
        }
      }
      // ---- SPECTRAL SHOCKWAVE: ragged rings of smoke run out from between his hands (nothing full-frame: rings and streaks only)
      const sa = t - st.shock;
      if (sa >= 0 && sa < 1.25) {
        const e = sa / 1.25, P = st.shockP, x0 = st.shockX, y0 = st.shockY;
        for (let ring = 0; ring < 4; ring++) {
          const e2 = clamp(e * 1.15 - ring * 0.10, 0, 1); if (e2 <= 0) continue;
          const rr = (0.10 + 1.55 * P * (1 - Math.pow(1 - e2, 2.4))) * (1 - 0.13 * ring), al = K * (1 - e2) * (1 - e2) * P * (ring === 0 ? 1.5 : 0.9), n = 96;
          F.ribbon(n, (i, o) => { const a = (i / (n - 1)) * TAU, rag = 1 + 0.07 * Math.sin(a * 9 + ring * 2 + t * 3) + 0.05 * Math.sin(a * 23 - t * 5 + ring); o[0] = x0 + Math.cos(a) * rr * rag; o[1] = y0 + Math.sin(a) * rr * rag * 0.94; },
            (i) => (ring === 0 ? 0.060 : 0.022) * (1 - 0.6 * e2) * (0.6 + 0.4 * Math.sin(i * 0.9 + ring)), (i, o) => { const f = 0.55 + 0.45 * Math.sin(i * 0.55 + ring * 3 + t * 6); o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = al * f; });
        }
        // streaks of smoke thrown outward
        for (let s = 0; s < 44; s++) {
          const z = strand[s], a = z[0] * TAU, r0 = (0.05 + 1.5 * P * (1 - Math.pow(1 - e, 2.0))) * (0.55 + 0.6 * z[1]), len = 0.10 + 0.22 * z[2], n = 8;
          F.ribbon(n, (i, o) => { const u = i / (n - 1), r = Math.max(0, r0 - len * (1 - u)), cu = (z[3] - 0.5) * 0.6 * (1 - u); o[0] = x0 + Math.cos(a + cu) * r; o[1] = y0 + Math.sin(a + cu) * r * 0.94; }, (i) => 0.005 + 0.012 * z[4] * (i / (n - 1)), (i, o) => { o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = K * P * 0.9 * (1 - e) * (i / (n - 1)); });
        }
        if (sa < dt * 1.5) for (let q = 0; q < 150 * P; q++) { const a = rnd() * TAU, sp = (0.5 + 2.2 * rnd()) * P, em = rnd() < 0.45, C = em ? (rnd() < 0.5 ? EMBER : STRAW) : SM, g = em ? 1 : 0.5; F.spark(x0 + Math.cos(a) * 0.05, y0 + Math.sin(a) * 0.05, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + 0.8 * rnd(), em ? 0.008 + 0.012 * rnd() : 0.014 + 0.02 * rnd(), C[0] * g, C[1] * g, C[2] * g, 0, 2.4, em ? 0.4 : 0.1); }
        F.point(x0, y0, 0.30 * (1 + 2 * e), SM[0], SM[1], SM[2], K * P * 0.35 * (1 - e) * (1 - e), 2);
      }
      // ---- DUALITY COLLISION: embers burst where his hands meet (a small hot heart, two arcs of smoke thrown apart)
      const ca = t - st.coll;
      if (ca >= 0 && ca < 1.0) {
        const e = ca, x0 = st.collX, y0 = st.collY;
        if (ca < dt * 1.5) for (let q = 0; q < 260; q++) { const a = rnd() * TAU, up = Math.abs(Math.sin(a)) * 0.6, sp = (0.4 + 2.6 * rnd() * rnd()) * (1 + up), C = rnd() < 0.62 ? EMBER : rnd() < 0.7 ? STRAW : WARM; F.spark(x0 + (rnd() - 0.5) * 0.04, y0 + (rnd() - 0.5) * 0.04, Math.cos(a) * sp * 0.55, Math.sin(a) * sp, 0.6 + 1.1 * rnd(), 0.008 + 0.018 * rnd() * rnd(), C[0], C[1] + 0.15 * rnd(), C[2], rnd() < 0.12 ? 1 : 0, 2.0, 0.7); }
        const fl = (1 - e) * (1 - e) * (1 - e);
        F.point(x0, y0, 0.34 + 0.3 * e, EMBER[0], EMBER[1] + 0.12, EMBER[2], K * 1.2 * fl, 2); F.point(x0, y0, 0.16, WARM[0], WARM[1], WARM[2], K * 2.2 * fl, 1); F.point(x0, y0, 0.09, 1.0, 0.75, 0.4, K * 1.6 * fl, 0);
        for (let side = -1; side <= 1; side += 2) for (let s = 0; s < 12; s++) {
          const z = strand[s + (side > 0 ? 12 : 0)], n = 16, rr = (0.06 + 0.75 * (1 - Math.pow(1 - e, 2.2))) * (0.6 + 0.6 * z[0]), k2 = 1 - e;
          F.ribbon(n, (i, o) => { const u = i / (n - 1), a = (side > 0 ? 0 : Math.PI) + (u - 0.5) * (1.6 + 1.2 * z[1]) + (z[2] - 0.5) * 0.5; o[0] = x0 + Math.cos(a) * rr * (0.5 + 0.6 * z[3]); o[1] = y0 + Math.sin(a) * rr; }, () => 0.005 + 0.012 * z[4], (i, o) => { const u = i / (n - 1); o[0] = SM[0] * (1 - 0.5 * k2) + EMBER[0] * 0.5 * k2; o[1] = SM[1] * (1 - 0.5 * k2) + EMBER[1] * 0.5 * k2; o[2] = SM[2] * (1 - 0.5 * k2) + EMBER[2] * 0.5 * k2; o[3] = K * 0.9 * (1 - e) * Math.sin(Math.PI * u); });
        }
      }
      // ---- his hands smoke: wisps licking up off the fingertips and the edge of the hand (they grow with the music and with PHANTOM FORM)
      on.forEach((h, hi) => {
        const hk = h.k * K; if (hk < 0.02) return;
        for (let w = 0; w < 12; w++) {
          const z = strand[(hi * 13 + w * 5) % NS], j = [8, 12, 16, 20, 4, 17, 5, 0, 9, 13, 6, 14][w], sx = h.pts[j * 2], sy = h.pts[j * 2 + 1], life = (st.flow * (0.5 + 0.4 * z[0]) + z[1]) % 1;
          const len = h.L * (0.45 + 0.7 * z[2] + 0.5 * lvl + 1.2 * ph) * (w < 5 ? 1 : 0.7), n = 16, lean = (z[3] - 0.5) * 0.7 - (h.vx || 0) * 0.25;
          F.ribbon(n, (i, o) => { const u = i / (n - 1), v = life * 0.5 + u * 0.6, wv = h.L * 0.22 * Math.sin(v * 6 + z[4] * 30 + t * 1.3) * v; o[0] = sx + lean * len * v + wv; o[1] = sy + len * v + 0.4 * wv; },
            (i) => 0.004 + 0.014 * z[5] * (i / (n - 1)), (i, o) => { const u = i / (n - 1); o[0] = SM[0]; o[1] = SM[1]; o[2] = SM[2]; o[3] = hk * (0.16 + 0.25 * lvl + 0.4 * ph) * Math.sin(Math.PI * u) * Math.sin(Math.PI * life); });
        }
        F.point(h.x, h.y + h.L * 0.3, h.L * 1.6, SM[0], SM[1], SM[2], hk * (0.035 + 0.05 * lvl + 0.08 * ph), 2);
        if (kick > 0.5 && rnd() < 0.35) { const j = TIPS[Math.floor(rnd() * 5) % 5]; F.spark(h.pts[j * 2], h.pts[j * 2 + 1], (rnd() - 0.5) * 0.4, 0.4 + 0.5 * rnd(), 0.5 + 0.5 * rnd(), 0.005 + 0.004 * rnd(), EMBER[0], EMBER[1] + 0.15 * rnd(), EMBER[2], 0, 1.4, 0.5); }
      });
    }
    return { palette: PALETTE, frame, stats: () => ({ gesture: st.lastGesture, orbit: +st.orb.toFixed(2), compression: +st.comp.toFixed(2), vortex: +st.vort.toFixed(2), tendril: +st.tend.toFixed(2), counts: { ...st.counts } }) };
  }
  root.VTMaskHands.register('scarecrow-smoke', make);
  root.VTScarecrowSmoke = { NAME: 'scarecrow-smoke', PALETTE, make };
})(typeof globalThis !== 'undefined' ? globalThis : self);
