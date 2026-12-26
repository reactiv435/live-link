// V9 ETHEREAL BIND: a cable look of the Mask (tile 6 of his cables sheet: "Spectral Cables - Spirit Energy").
// It is Quantum Flow's rig with its own skin (js/v9/mask-cables.js does the head, the specks, the eyes, the gear, the
// ropes, the transform, the music, the chat, the hype): this file only ADDS
//   - the look's colours (pale lavender-white and spirit blue; a cool silver for the metal),
//   - SPECTRAL CABLES: its own cable material (round 9: glowing LAVENDER GLASS: bright at its edges, dim and see-through in
//     its middle, a lavender glow round it; a few tubes full of electric blue; ribbed collars at the head; a thread of
//     lightning inside, three fainter ones winding round it),
//   - the SPIRIT ENERGY round the head: lightning that arcs from cable to cable, fine roots of lightning that trail off
//     the cables and writhe, the four-point star on the gem. (Round 9: the mist is no longer drawn, the background is
//     black as in the tile; its mist bake was dropped.)
// All of it rides the same numbers as Quantum Flow (the look's `e`, the charge, the hype rank, the music), so it fades
// with the face when the Visualizer is in front and wears the hype looks.
// The stream between his hands is the hands layer's effect 'ethereal-bind' (js/v9/fx-ethereal-bind.js).
// HOW IT IS ADDED (round 9, ruling R25): one entry in VTMaskCables.LOOKS with `hooks`, the one cable-look hook API of
// the shared file (Matrix Link's): cable(X) -> its own cable program, gear(X) -> the crest drawn as a dark plate,
// glow(X) -> its energy, the gem's star and the gem's and the rings' own glow (the shared file leaves those to a look
// that draws its own gear). Each hook catches its own failure: it warns once, and from then on the stock part is drawn.
// Loaded AFTER js/v9/mask-cables.js. Without it the Mask is exactly what it was.
(function (root) {
  'use strict';
  const MC = root.VTMaskCables, V9 = root.VTMaskV9;
  if (!MC || !MC.LOOKS || !MC.SRC || !V9) return;
  const NAME = 'ethereal';
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  // countdown 2.0's sleep (X.dim 0..1, 1 awake or without a countdown): the look's own light dims with the Mask, its
  // lightning is gone while it sleeps (wake = dim x smoothstep(0.40, 0.85, dim), the shared HEAD's wakeK())
  const dimOf = (X) => (X && Number.isFinite(X.dim) ? clamp01(X.dim) : 1), wakeOf = (d) => { const u = clamp01((d - 0.40) / 0.45); return d * u * u * (3 - 2 * u); };
  const GOLD = [1.75, 0.95, 0.10];
  // ---------------------------------------------------------------- the spectral cable (same vertex shader, same attributes)
  const CAB_FS = MC.SRC.HEAD + `
  in vec3 vW, vN; in float vS; in vec4 vPar; in float vPk; in vec2 vA; out vec4 o; uniform int uPass;
  void main() {
    if (vS > uForm) discard;
    vec3 Nn = normalize(vN), Vv = normalize(uCam - vW), Rr = reflect(-Vv, Nn);
    float nv = clamp(dot(Nn, Vv), 0.0, 1.0), hue = vPar.x, sheath = step(1.5, hue); hue -= 2.0 * sheath;
    float cid = vA.y, kind = hash1(vec3(cid, 3.0, 7.0)), full = step(kind, 0.12);            // one cable in eight is a glossy tube FULL of electric blue; the others are clear glass
    vec3 base = mix(uColA, uColB, hue), lav = mix(base, vec3(0.70, 0.55, 1.45), 0.55), pale = mix(lav, vec3(0.92, 0.88, 1.10), 0.35), blue = mix(vec3(0.20, 0.50, 2.4), uColA, 0.20 + 0.5 * uHype.z);
    float glow = vPar.y * (0.2 + 0.8 * uCharge) * (1.0 + 0.9 * uHype.y), surge = vPar.w, pk = min(vPk, 2.0);
    float run = vS * 26.0 - uFlowT, ang = vA.x * 6.2831853;
    vec3 col;
    if (uPass == 0) {
      // the glass: a lavender tube seen by its glowing EDGES; its middle is dim and clear (what is behind it shows through)
      float rim = pow(1.0 - nv, 2.4), edge = pow(1.0 - nv, 7.0);
      col = (lav * rim * 0.55 * (0.40 + glow) + pale * edge * 1.15 * (0.45 + glow)) * uDim;      // (countdown 2.0: the glass's own light dims while the Mask sleeps)
      // the spirit inside: faint wisps that drift along the tube, seen most toward its edges
      float w1 = pow(0.5 + 0.5 * sin(run + 3.0 * sin(vS * 9.0 + uTime * 0.5 + cid) + ang), 18.0);
      float w2 = pow(0.5 + 0.5 * sin(-run * 0.6 + 2.0 * sin(vS * 5.0 - uTime * 0.4 + cid * 2.0) + ang * 2.0), 24.0);
      col += lav * (w1 * 0.42 + w2 * 0.30) * (0.25 + glow) * (1.0 - full) * (0.35 + 0.65 * rim) * uDim;
      // lightning INSIDE the glass: a thin lavender-white thread that winds along it, jumps and flickers (on less often)
      float sg = floor(vS * 46.0), jt = (hash1(vec3(sg, cid, floor(uTime * 14.0))) - 0.5) * 0.22;
      float d0 = (fract(vA.x + jt + vS * 2.2 + uTime * 0.21 + cid * 0.31) - 0.5) / 0.024, th = exp(-d0 * d0);
      float on = step(0.52, hash1(vec3(floor(vS * 3.0 + uTime * 2.3), cid, 5.0)));
      col += mix(lav, vec3(1.0), 0.45) * th * on * (0.25 + 0.45 * nv) * 0.85 * (0.30 + glow + 0.8 * pk + 0.8 * surge + 0.4 * uHigh) * wakeK();      // (no lightning while it sleeps)
      // the tubes full of light: electric blue, glossy, a white thread down the middle, brighter and dimmer along their length
      float body = 0.65 + 0.35 * sin(run * 0.45 + 2.0 * sin(vS * 6.0 + cid));
      col += (blue * full * (0.22 + 1.35 * pow(nv, 1.3)) * body * (0.45 + glow) + vec3(0.92, 0.96, 1.0) * full * pow(nv, 30.0) * 1.3 * (0.3 + glow)) * uDim;
      col += mix(lav, vec3(1.0), 0.5) * (pk * (0.45 + 1.6 * pow(nv, 2.0)) + surge * (0.35 + 1.5 * pow(nv, 2.0)));      // a kick's packet, a surge
      // the collars at the head: a chain of glass ribs
      float nearHead = 1.0 - smoothstep(0.035, 0.115, vS), rib = smoothstep(0.30, 0.50, abs(fract(vS * 120.0) - 0.5) * 2.0) * nearHead;
      float sp = pow(max(dot(Rr, normalize(vec3(-0.45, 0.70, 0.55))), 0.0), 40.0) + pow(max(dot(Rr, normalize(vec3(0.55, 0.45, 0.70))), 0.0), 56.0);
      col += vec3(0.62, 0.56, 1.05) * rib * (0.05 + 0.85 * pow(1.0 - nv, 2.6) + 1.2 * sp) * uDim;
      col += mix(lav, vec3(1.0), 0.5) * sp * 0.40 * (0.4 + 0.6 * glow) * wakeK();                                         // the streak along the glass
      float hs = hash1(vec3(floor(vS * 300.0), floor(vA.x * 8.0), cid));
      col += mix(lav, vec3(1.0), 0.6) * (1.0 + 2.5 * uHype.x) * step(0.962 - 0.07 * uHype.x, hs) * pow(0.5 + 0.5 * sin(uTime * (5.0 + 11.0 * hs) + hs * 60.0), 5.0) * 1.8 * (0.4 + glow) * wakeK();
      // SPECTRAL: where a clear tube shows nothing it IS nothing (what is behind it is seen through it)
      if (full < 0.5 && rib < 0.2 && max(col.r, max(col.g, col.b)) < 0.05) discard;
    } else {
      // a soft lavender haze round it, and the lightning that rides it: three jagged threads that wind round every cable, jump and flicker
      float a = pow(nv, 1.5);
      vec3 deep = mix(lav, mix(vec3(0.30, 0.46, 1.8), base, 0.4), full);
      col = deep * a * a * (0.17 * glow * uDim + 0.28 * pk + 0.22 * surge) * (1.0 + 1.2 * full);      // (asleep: the haze dims, a packet and a surge do not)
      float seg = floor(vS * 52.0);
      float j1 = (hash1(vec3(seg, cid, floor(uTime * 15.0))) - 0.5) * 0.30, j2 = (hash1(vec3(seg, cid + 9.0, floor(uTime * 12.0))) - 0.5) * 0.36, j3 = (hash1(vec3(seg, cid + 17.0, floor(uTime * 9.0))) - 0.5) * 0.44;
      float d1 = (fract(vS * 4.0 + vA.x + j1 + uTime * 0.27 + cid * 0.37) - 0.5) / 0.024, t1 = exp(-d1 * d1);
      float d2 = (fract(-vS * 2.6 + vA.x + j2 - uTime * 0.19 + cid * 0.61) - 0.5) / 0.019, t2 = exp(-d2 * d2);
      float d3 = (fract(vS * 1.3 + vA.x + j3 + uTime * 0.11 + cid * 0.83) - 0.5) / 0.015, t3 = exp(-d3 * d3);
      float f1 = step(0.40, hash1(vec3(floor(vS * 3.0 + uTime * 2.2), cid, 1.0))), f2 = step(0.52, hash1(vec3(floor(vS * 2.0 - uTime * 3.1), cid, 2.0))), f3 = step(0.45, hash1(vec3(floor(vS * 1.5 + uTime * 1.7), cid, 3.0)));
      col += mix(lav, vec3(1.0), 0.35) * (t1 * f1 * 0.85 + t2 * f2 * 0.70 + t3 * f3 * 0.58) * 0.55 * (0.40 + 0.9 * glow + 1.3 * pk + 1.3 * surge + 0.5 * uHigh) * a * wakeK();
    }
    o = vec4(col * uGain, 1.0);
  }`;
  // ---------------------------------------------------------------- ribbons of light in the scene (the arcs, the roots, the star)
  const RB_VS = `#version 300 es
  precision highp float; layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform mat4 uViewProj; out vec4 vC; out float vU;
  void main() { gl_Position = uViewProj * vec4(aP.xyz, 1.0); vC = aC; vU = aP.w; }`;
  const RB_FS = `#version 300 es
  precision highp float; in vec4 vC; in float vU; out vec4 o; uniform float uGain;
  void main() { float u = vU * vU, a = 1.5 * exp(-u * 60.0) + 0.30 * exp(-u * 5.0); a *= 1.0 - smoothstep(0.80, 1.0, abs(vU)); o = vec4(vC.rgb * (vC.a * a * uGain), 1.0); }`;
  const mulberry = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const MAXV = 9000, NROOT = 30, MAXARC = 26;
  const STATE = new WeakMap(), WARNED = {};
  function stateOf(G) {
    let S = STATE.get(G); if (S) return S;
    const rnd = mulberry(0xe7be4ea1);
    S = { G, pRb: null, rb: null, data: new Float32Array(MAXV * 8), n: 0, rnd, roots: [], arcs: [], arcAcc: 0, nArc: 0, cab: undefined, glow: null, glowData: new Float32Array(3 * 8), gemK: 0, flares: -1, lastT: null, off: { cable: false, gear: false, glow: false, rings: false }, failed: '' };
    for (let i = 0; i < NROOT; i++) S.roots.push({ c: -1, node: 0, ax: 0, ay: 0, len: 0.7 + 1.0 * rnd(), ph: rnd() * 6.283, sp: 0.16 + 0.22 * rnd(), seed: rnd() * 99, fork: [0.30 + 0.25 * rnd(), 0.55 + 0.30 * rnd()], turn: 0 });
    STATE.set(G, S); return S;
  }
  /** a part of the look failed (a program did not compile, a draw threw): say so ONCE, and that part is the stock one from then on */
  function trouble(S, part, err) {
    const m = String(err && err.message ? err.message : err); S.failed = part + ': ' + m; S.off[part] = true;
    if (!WARNED[part]) { WARNED[part] = true; if (typeof console !== 'undefined' && console.warn) console.warn('Ethereal Bind: its ' + part + ' failed, the stock one is drawn instead (' + m + ')'); }
  }
  // ---- the gear's own numbers (where the gem and the ear rings are): its shared file, read once when this file loads
  // (the shared look keeps them to itself; a test gives them: VTMaskEthereal.give({ gear: meta }))
  const GEAR = { meta: null, asked: null };
  const HERE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/js\/v9\/[^/]*$/, 'mask/v9/') : 'mask/v9/';
  function preload() {
    if (GEAR.asked) return GEAR.asked;
    if (typeof fetch !== 'function' || typeof document === 'undefined') return (GEAR.asked = Promise.resolve(GEAR));
    return (GEAR.asked = fetch(HERE + 'cables-gear.json').then((r) => (r.ok ? r.json() : null)).then((m) => { if (m && !GEAR.meta) GEAR.meta = m; return GEAR; }, () => GEAR));
  }
  const give = (o) => { if (o && o.gear) GEAR.meta = o.gear; return GEAR; };
  preload();
  const PX = new Float32Array(64 * 3), PW = new Float32Array(64), PL = new Float32Array(64), KEEP = new Float32Array(64 * 3);
  /** a ribbon through n points PX (world) with half widths PW and lights PL, facing the camera */
  function ribbon(S, n, c, cam) {
    const D = S.data; let pax = 0, pay = 0, paz = 0, pl = 0;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), x = PX[i * 3], y = PX[i * 3 + 1], z = PX[i * 3 + 2];
      const tx = PX[i1 * 3] - PX[i0 * 3], ty = PX[i1 * 3 + 1] - PX[i0 * 3 + 1], tz = PX[i1 * 3 + 2] - PX[i0 * 3 + 2], vx = cam[0] - x, vy = cam[1] - y, vz = cam[2] - z;
      let ax = ty * vz - tz * vy, ay = tz * vx - tx * vz, az = tx * vy - ty * vx; const l = Math.hypot(ax, ay, az) || 1e-9, w = PW[i] / l; ax *= w; ay *= w; az *= w;
      if (i > 0 && (PL[i] > 0.004 || pl > 0.004)) {
        if (S.n + 6 > MAXV) return;
        const j = (i - 1) * 3, bx = PX[j], by = PX[j + 1], bz = PX[j + 2];
        const put = (px, py, pz, u, a) => { const q = S.n++ * 8; D[q] = px; D[q + 1] = py; D[q + 2] = pz; D[q + 3] = u; D[q + 4] = c[0]; D[q + 5] = c[1]; D[q + 6] = c[2]; D[q + 7] = a; };
        put(bx + pax, by + pay, bz + paz, 1, pl); put(bx - pax, by - pay, bz - paz, -1, pl); put(x + ax, y + ay, z + az, 1, PL[i]);
        put(bx - pax, by - pay, bz - paz, -1, pl); put(x - ax, y - ay, z - az, -1, PL[i]); put(x + ax, y + ay, z + az, 1, PL[i]);
      }
      pax = ax; pay = ay; paz = az; pl = PL[i];
    }
  }
  /** a jagged line from a to b (world): n points into PX; the jag is `amp` of its length, new every `tick` */
  function jag(a, b, n, amp, seed, tick) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-6;
    // two directions across it
    let ux = -dy, uy = dx, uz = 0; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), env = Math.sin(Math.PI * Math.min(1, u * 1.15)) * len * amp;
      const j1 = (hash(seed + i * 7.31, tick) - 0.5) * 2 + (hash(seed * 1.7 + (i >> 1) * 3.1, tick + 5) - 0.5) * 1.4, j2 = (hash(seed * 2.3 + i * 5.7, tick + 11) - 0.5) * 1.6;
      PX[i * 3] = a[0] + dx * u + ux * j1 * env; PX[i * 3 + 1] = a[1] + dy * u + uy * j1 * env; PX[i * 3 + 2] = a[2] + dz * u + uz * j1 * env + j2 * env * 0.6;
    }
    return len;
  }

  const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  /** the energy, the gem's star, and the gem's and the rings' own glow: last, added on top (depth tested, nothing written) */
  function energy(S, X, only) {
    const { G, gl, ctx, e, t, dt, rig, look, charge, hype, grow } = X;
    if (!(e > 0.004) || !rig) return;
    const { vp, model, cam, audio: A } = ctx, rnd = S.rnd, gear = GEAR.meta;
    const mw = (p) => [model[0] * p[0] + model[4] * p[1] + model[8] * p[2] + model[12], model[1] * p[0] + model[5] * p[1] + model[9] * p[2] + model[13], model[2] * p[0] + model[6] * p[1] + model[10] * p[2] + model[14]];
    let surge = 0; for (let c = 0; c < rig.count; c++) surge = Math.max(surge, rig.surge(c, t)); surge = Math.min(1.2, surge);
    const s0 = Math.hypot(model[0], model[1], model[2]) || 1, gold = hype ? hype[2] : 0, heat = hype ? hype[0] : 0, fire = hype ? hype[1] : 0, cosmic = hype ? hype[3] : 0;
    const cb = [look.b[0] + (GOLD[0] - look.b[0]) * 0.7 * gold, look.b[1] + (GOLD[1] - look.b[1]) * 0.7 * gold, look.b[2] + (GOLD[2] - look.b[2]) * 0.7 * gold];
    const cw = [0.92 + 0.5 * gold, 0.93 + 0.2 * gold, 1.08 - 0.4 * gold], live = (0.12 + 0.88 * clamp01(charge)) * e, K = live * (ctx.palette && ctx.palette.gain !== undefined ? ctx.palette.gain : 1), dim = dimOf(X), wk = wakeOf(dim);
    const N = rig.nodes, node = (c, i, out) => { const q = (c * N + i) * 4; out[0] = rig.pos[q]; out[1] = rig.pos[q + 1]; out[2] = rig.pos[q + 2]; return out; };
    const reach = Math.max(1, Math.floor((N - 1) * clamp01(grow)));                       // (while the cables grow, only what has grown carries light)
    const centre = mw([0, -0.2, 0]);
    // ---- 1. the gem's and the ear rings' own glow (the shared look's, which it leaves to a look that draws its own gear;
    //         its flash on a hit, a gift and a flare is kept here the way the shared look keeps it)
    glows(S, X, gear, mw, surge, gold, heat);
    if (only) return;                                                                    // (its energy failed once: the glow of the gem and the rings is kept)
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    // ---- 2. the roots: fine lightning that trails off the cables and writhes (each lives on one cable, fades, moves on)
    S.n = 0;
    const a3 = [0, 0, 0], b3 = [0, 0, 0], tick = Math.floor(t * 11);
    for (let r = 0; r < S.roots.length; r++) {
      const R = S.roots[r], cyc = t * R.sp + R.ph, turn = Math.floor(cyc), u01 = cyc - turn, envl = Math.pow(Math.sin(Math.PI * u01), 1.5);
      if (R.c < 0 || turn !== R.turn) { R.turn = turn; R.c = Math.floor(rnd() * rig.count); R.node = 2 + Math.floor(rnd() * (N - 3)); const an = rnd() * 6.283; R.ax = Math.cos(an); R.ay = Math.sin(an) - 0.55; R.seed = rnd() * 99; }
      if (R.node > reach) continue;
      node(R.c, R.node, a3);
      // away from the head, and a little down (spirit energy sinks like smoke)
      let ox = a3[0] - centre[0] + R.ax * s0 * 1.2, oy = a3[1] - centre[1] + R.ay * s0 * 1.2; const ol = Math.hypot(ox, oy) || 1; ox /= ol; oy /= ol;
      const len = R.len * s0 * (0.75 + 0.4 * A.bass + 0.5 * surge);
      b3[0] = a3[0] + ox * len + Math.sin(t * 0.9 + R.seed) * 0.16 * len; b3[1] = a3[1] + oy * len + Math.cos(t * 0.7 + R.seed * 1.3) * 0.16 * len; b3[2] = a3[2] + Math.sin(t * 0.5 + R.seed * 2.1) * 0.25 * len;
      const n = 14, li = K * wk * envl * (0.34 + 0.5 * A.high + 0.35 * A.beat + 0.9 * surge + 0.3 * heat), w0 = 0.011 * s0;
      jag(a3, b3, n, 0.085, R.seed, tick + r);
      for (let i = 0; i < n; i++) { const u = i / (n - 1); PW[i] = w0 * (1 - 0.65 * u); PL[i] = li * Math.pow(1 - u, 0.8) * Math.min(1, i * 0.7); }
      ribbon(S, n, r % 3 ? cw : cb, cam);
      // two forks
      for (let f = 0; f < 2; f++) {
        const k = Math.round(R.fork[f] * (n - 1)), fa = [PX[k * 3], PX[k * 3 + 1], PX[k * 3 + 2]], sgn = f ? 1 : -1, fl = len * (0.42 - 0.12 * f);
        const fb = [fa[0] + (ox * 0.55 - oy * 0.83 * sgn) * fl, fa[1] + (oy * 0.55 + ox * 0.83 * sgn) * fl, fa[2] + (hash(R.seed, f + 3) - 0.5) * fl];
        KEEP.set(PX.subarray(0, n * 3));
        jag(fa, fb, 8, 0.12, R.seed + 31 * (f + 1), tick + r);
        for (let i = 0; i < 8; i++) { const u = i / 7; PW[i] = w0 * 0.7 * (1 - 0.7 * u); PL[i] = li * 0.7 * (1 - u) * Math.pow(1 - R.fork[f], 0.8); }
        ribbon(S, 8, cw, cam); PX.set(KEEP.subarray(0, n * 3));
      }
    }
    // ---- 3. the arcs: lightning that jumps from cable to cable, gone in a blink (the highs, a kick, a surge, the hype)
    S.arcAcc += dt * (5 + 16 * A.high + 14 * A.beat + 60 * surge + 9 * heat + 14 * fire + 12 * cosmic) * e;
    if (S.arcAcc > 8) S.arcAcc = 8;
    while (S.arcAcc >= 1) { S.arcAcc -= 1; if (S.arcs.length >= MAXARC) break; const c0 = Math.floor(rnd() * rig.count), hop = 1 + Math.floor(rnd() * 3), c1 = (c0 + (rnd() < 0.5 ? hop : rig.count - hop)) % rig.count; S.arcs.push({ c0, c1, i0: 1 + Math.floor(rnd() * (N - 2)), i1: 1 + Math.floor(rnd() * (N - 2)), t0: t, life: 0.09 + 0.17 * rnd(), seed: rnd() * 99, k: 0.55 + 0.6 * rnd() }); }
    for (let q = S.arcs.length - 1; q >= 0; q--) {
      const a = S.arcs[q], age = (t - a.t0) / a.life; if (!(age >= 0 && age < 1)) { S.arcs.splice(q, 1); continue; }
      if (a.i0 > reach || a.i1 > reach) continue;
      node(a.c0, a.i0, a3); node(a.c1, a.i1, b3);
      const len = Math.hypot(b3[0] - a3[0], b3[1] - a3[1], b3[2] - a3[2]); if (len > 3.4 * s0) continue;        // (never a line right across the face)
      const n = 12, li = K * wk * a.k * (1 - age * age) * (0.75 + 0.5 * A.high);
      jag(a3, b3, n, 0.11, a.seed, Math.floor(t * 24));
      for (let i = 0; i < n; i++) { PW[i] = 0.013 * s0; PL[i] = li * Math.sin(Math.PI * (0.08 + 0.84 * i / (n - 1))); }
      ribbon(S, n, cw, cam);
    }
    S.nArc = S.arcs.length;
    // ---- 4. the gem: a four-point star (long up and down, short across), always there, flashing with the music
    if (gear && gear.gem && e > 0.6) {
      const g = gear.gem, p = mw([g.at[0] + g.n[0] * 0.12, g.at[1] + g.n[1] * 0.12, g.at[2] + g.n[2] * 0.12]), k = K * dim * (0.75 + 0.6 * A.beat + 0.3 * A.bass + 1.2 * surge + 0.5 * heat), gc = [0.30 + 0.9 * gold, 0.55 + 0.25 * gold, 1.7 - 1.3 * gold];
      for (const [ux, uy, L, w] of [[0, 1, 0.62, 0.060], [1, 0, 0.36, 0.050]]) {
        for (let i = 0; i < 7; i++) { const u = i / 6 * 2 - 1; PX[i * 3] = p[0] + ux * u * L * s0; PX[i * 3 + 1] = p[1] + uy * u * L * s0; PX[i * 3 + 2] = p[2]; PW[i] = w * s0 * (1 - 0.8 * Math.abs(u)); PL[i] = k * Math.pow(1 - Math.abs(u), 1.6) * 2.0; }
        ribbon(S, 7, gc, cam);
      }
    }
    if (S.n) {
      if (!S.pRb) makeRb(S, G, gl);
      S.pRb.use().u('uViewProj', vp).u('uGain', 1);
      gl.bindVertexArray(S.rb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, S.rb.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, S.data.subarray(0, S.n * 8)); gl.drawArrays(gl.TRIANGLES, 0, S.n);
    }
  }

  /** the energy's ribbon program and its buffer (once per Mask) */
  function makeRb(S, G, gl) {
    S.pRb = G.program(RB_VS, RB_FS);
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, MAXV * 32, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); S.rb = { vao, buf };
    gl.bindVertexArray(null);
  }
  /** the gem's and the rings' glow buffer (once per Mask) */
  function makeGlow(S, G, gl, P) { const buf = G.buffer(S.glowData, true), vao = gl.createVertexArray(); gl.bindVertexArray(vao); G.attrib(P, 'aP', buf, 4, { stride: 32, offset: 0 }); G.attrib(P, 'aC', buf, 4, { stride: 32, offset: 16 }); S.glow = { buf, vao }; gl.bindVertexArray(null); }
  /** the gem's and the rings' glow, as the shared look draws them (its own glow program; this look's own small buffer) */
  function glows(S, X, gear, mw, surge, gold, heat) {
    const { G, gl, ctx, t, look, form } = X, charge = X.charge * dimOf(X), A = ctx.audio, dt = S.lastT === null ? 1 / 30 : Math.max(0, Math.min(0.1, t - S.lastT)); S.lastT = t;
    for (const h of ctx.hits || []) if (h[1] > 0.3 && h[0] >= 0 && h[0] < dt + 1e-4) S.gemK = Math.max(S.gemK, h[1]);
    for (const b of (ctx.fx && ctx.fx.bursts) || []) if (b.blast > 0 && b.age >= 0 && b.age < dt + 1e-4) S.gemK = Math.max(S.gemK, 0.4 + 0.2 * b.blast);
    const fl = MC.flare(0); if (S.flares >= 0 && fl !== S.flares) S.gemK = Math.max(S.gemK, 1.5); S.flares = fl;
    S.gemK *= Math.exp(-dt * 2.4);
    if (!gear || !(form > 0.6)) return;
    const D = S.glowData, put = (i, p, size, c, l, kind) => D.set([p[0], p[1], p[2], size, c[0] * l, c[1] * l, c[2] * l, kind], i * 8);
    let n = 0;
    if (gear.gem) { const g = gear.gem; put(n++, mw([g.at[0] + g.n[0] * 0.10, g.at[1] + g.n[1] * 0.10, g.at[2] + g.n[2] * 0.10]), 9 + 8 * S.gemK, lerp3(look.gem, [1.7, 0.95, 0.3], 0.8 * gold), (0.30 + 0.25 * A.beat + 1.6 * S.gemK + 0.9 * heat) * charge, S.gemK > 0.25 || heat > 0.5 ? 1 : 0); }
    for (const r of (gear.rings || []).slice(0, 2)) put(n++, mw([r.at[0] + r.axis[0] * 0.06, r.at[1], r.at[2]]), 16, look.ring, (0.10 + 0.10 * A.beat + 0.5 * surge) * charge, 0);
    if (!n) return;
    const P = X.P.glow;
    if (!S.glow) makeGlow(S, G, gl, P);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.glow.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D.subarray(0, n * 8));
    P.use().u('uViewProj', ctx.vp).u('uPx', G.H * 0.066 * ctx.ps); gl.bindVertexArray(S.glow.vao); gl.drawArrays(gl.POINTS, 0, n);
  }
  // the crest and the pipes, in his tile's way a dark plate that holds the glowing crystal: the shared solid program with
  // its brightness taken down and its metal colour raised by the same amount, so what the metal mirrors stays as it was
  // while its white edge and its warm glints are dimmed (the gold and the pipe ranges come first in the gear; the gem,
  // the rings and the black parts after them are drawn as the shared look draws them)
  const CREST = 0.44;
  const hooks = {
    /** at the PICK, before it shows (W = { gl, G, P, src, look, set, core }; R25 as Matrix Link): its cable glass, its energy's
     *  program and buffers, and its stream's programs, pictures and hand model are made NOW, not in a frame that shows it.
     *  A part that will not compile is said once and stands aside (its stock part is drawn), as in a frame. */
    warm(W) {
      preload();
      const S = stateOf(W.G), gl = W.gl || W.G.gl;
      hooks.cable({ G: W.G, P: W.P, src: W.src });
      if (!S.pRb && !S.off.glow) { try { makeRb(S, W.G, gl); } catch (e) { trouble(S, 'glow', e); } }
      if (!S.glow && W.P && W.P.glow) { try { makeGlow(S, W.G, gl, W.P.glow); } catch (e) { trouble(S, 'rings', e); } }
      const EB = root.VTEtherealBind; if (EB && EB.warm) { try { EB.warm(W.G); } catch (e) { /* its stream says so itself, in its own frame */ } }
      return true;
    },
    /** the cables' own program: the shared vertex program, this look's glass (its one attribute where the shared one has it) */
    cable(X) {
      const S = stateOf(X.G);
      if (S.cab === undefined && !S.off.cable) {
        try { const p = X.G.program(X.src.CAB_VS, CAB_FS); if (p.a('aCab') !== X.P.cab.a('aCab')) throw new Error('its cable attribute is not where the shared one is'); S.cab = p; }
        catch (e) { S.cab = null; trouble(S, 'cable', e); }
      }
      return S.cab || null;
    },
    /** the gear, in place of the shared one (the solid program is in use, its uniforms set; the shared gear's VAO stays bound) */
    gear(X) {
      const gl = X.gl, R = X.gpu.ranges || {}, headN = (R.bust || [0, 0])[0], S = stateOf(X.G), m = X.look.metal;
      const g0 = R.gold, p0 = R.pipe, mEnd = g0 && p0 && g0[0] === 0 && p0[0] === g0[1] ? p0[0] + p0[1] : 0;
      if (!S.off.gear && mEnd > 0 && mEnd <= headN) {
        try {
          X.P.solid.u('uGain', X.gain * dimOf(X) * CREST).u('uMetal', [m[0] / CREST, m[1] / CREST, m[2] / CREST]);
          gl.drawElements(gl.TRIANGLES, mEnd, gl.UNSIGNED_INT, 0);
          X.P.solid.u('uGain', X.gain * dimOf(X)).u('uMetal', m);
          if (headN > mEnd) gl.drawElements(gl.TRIANGLES, headN - mEnd, gl.UNSIGNED_INT, mEnd * 4);
          return;
        } catch (e) { trouble(S, 'gear', e); X.P.solid.u('uGain', X.gain * dimOf(X)).u('uMetal', m); }
      }
      gl.drawElements(gl.TRIANGLES, headN, gl.UNSIGNED_INT, 0);
    },
    /** last, added on top: the energy round the head, the gem's star, the gem's and the rings' glow */
    glow(X) {
      const S = stateOf(X.G), gl = X.gl;
      if (!S.off.glow) { try { energy(S, X, false); } catch (e) { trouble(S, 'glow', e); } }
      else if (!S.off.rings) { try { energy(S, X, true); } catch (e) { trouble(S, 'rings', e); } }
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);      // (as the shared look left it)
    },
  };
  MC.LOOKS[NAME] = {
    label: 'Ethereal Bind', effect: 'ethereal-bind',
    // a = spirit blue-violet (the picture's left), b = pale lavender (its right); the eyes and the gem are blue with a white heart
    a: [0.34, 0.40, 1.80], b: [0.92, 0.74, 1.78], eye: [0.30, 0.56, 2.50], eyeCore: [1.35, 1.35, 1.45], gem: [0.22, 0.58, 2.70], ring: [0.62, 0.66, 1.65],
    metal: [0.13, 0.15, 0.30], speck: [0.74, 0.84, 1.0],                     // (a dark blue chrome: his crest is a dark plate that holds a glowing crystal, not a silver shield)
    tone: { shade: [0.0004, 0.0003, 0.0020], shade2: [0.0007, 0.0005, 0.0030], key: [0.74, 0.76, 1.0], accent: [0.86, 0.80, 1.0] },
    bloom: 0.19,
    hooks,
  };
  if (Array.isArray(V9.STYLES) && !V9.STYLES.includes(NAME)) V9.STYLES.push(NAME);
  root.VTMaskEthereal = { NAME, preload, give, gear: GEAR, CAB_FS, RB_FS, stats: (G) => { const S = STATE.get(G); return S ? { verts: S.n, arcs: S.nArc, roots: S.roots.length, cable: S.cab ? 'own' : S.cab === null ? 'shared' : 'not yet', off: { ...S.off }, failed: S.failed } : null; } };
})(typeof globalThis !== 'undefined' ? globalThis : self);
