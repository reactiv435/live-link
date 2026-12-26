// V9 GALAXY HANDS: THE GALAXY ITSELF, on the graphics card. Registered with mask-hands.js as the effect 'galaxy'.
// Look target: tile 2 ("Particle Play") of his hand-effects sheet: a THICK painted spiral with depth, a white-hot core,
// dust lanes and clusters, electric tendrils off his fingers, his dark hands lit by it. Not a thin swirl of dots.
//
//   make({ rnd, A, G }) -> { palette, frame(F), drawAfterHands(gl, sU, F), alive(g), setPalette('particle' | 'crimson'), stats() }
//   (V9 INTEGRATION: the hook was `draw`; the cables' effects (v9-cables) already use `draw(X)` for their drawing in front of the hands)
//
// What it is given each frame (mask-hands.js): F, plus
//   F.galaxy = { state: galaxy-state step(), ctl: galaxy-control step(), music: galaxy-music step() | null,
//                palette: 'particle' | 'crimson', extras: { stars: [{ id, img | null, letter, size, life }], tint } | null }
// WITH NO HOST (F.galaxy not given: the render tool, a try page, the tests) it runs galaxy-state.js / galaxy-control.js
// (and galaxy-music.js when that file is on the page) itself, and calls the galaxy up the first time a hand is up.
// VTFxGalaxy.last is then the handle: .request(form), .setPalette(name), .stats().
// With no galaxy-music the music is read straight from the framework's sound (level = brightness, a kick = the flash).
//
// How it is drawn (all into the Mask's own HDR scene, so it blooms with it):
//   1. STARS: 120 000 points whose place and speed live on the graphics card (transform feedback, two buffers). Each
//      star is pulled to its place in the form by a spring of its own stiffness, so the galaxy trails and gathers when it
//      is thrown, flies apart in the supernova and falls back, and spirals into the black hole. (A weak graphics card,
//      one with no float render targets, gets 20 000.)
//   2. GAS: two painted glow layers (assets/galaxy/gas-0.webp, gas-1.webp: Blender bakes, greyscale, tinted here),
//      turning with the disc, the second swaying a little against the first (parallax).
//   3. DUST: assets/galaxy/dust-0.webp MULTIPLIES the gas and the stars behind it; the bulge, the clusters and the core
//      are drawn after it, in front.
//   4. BLACK HOLE: a real screen-space warp of the Mask scene round it, then a black disc, the accretion ring
//      (assets/galaxy/ring.webp, a polar strip) bent over and under it, and its near side across the front.
//   5. SUPERNOVA: a white flash, the shock ring (assets/galaxy/shock.webp) growing, every star flung out and pulled back.
//   6. With the framework's own tools: the core's glow and flare, electric tendrils from his fingertips to the rim,
//      the point stream, sparks. And the light it throws on his hands (the palette's `light`).
// A layer file that is missing (or still loading) has a stand-in painted on the graphics card to the same layout, so
// nothing breaks; stats().standIns names them. The spiral is the bake's: an arm is where N * (angle - 3 ln radius) is a
// multiple of 2 pi; gas-0 carries two arms, gas-1 the two between them.
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), TAU = Math.PI * 2;
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const ease = (v, to, dt, r) => v + (to - v) * (1 - Math.exp(-dt * r));
  const N_FULL = 120000, N_LOW = 20000, FRONT = 0.25;      // FRONT: the part of the stars drawn in front of the dust: the bulge, the clusters and the haze (f < 0.25; M5: was 0.22, from before T6 LOOK moved the classes)
  const WIND = 3.0, INC = 0.42;                            // the bake's spiral; how far the disc leans back (radians)
  // GALAXY T6 FIX (C1): a star's spring is semi-implicit Euler, stable only while ks*h^2 + 2*kd*h < 4 (the stiffest star
  // blew up below about 26 fps). A frame's time is cut to DT_MAX and stepped in SUB_HZ pieces (at most SUB_MAX of them):
  // 30 fps and faster is one step, as before; 10 fps is three. Any star that is still not finite goes back to its place.
  const SUB_HZ = 30, SUB_MAX = 4, DT_MAX = 0.1, fin = Number.isFinite;
  function simStep(s, tg, ks, kd, dt) {
    dt = clamp(fin(dt) ? dt : 1 / 30, 0.001, DT_MAX);
    const n = Math.min(SUB_MAX, Math.max(1, Math.ceil(dt * SUB_HZ - 0.05))), h = dt / n;
    for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) { s[2 + c] += h * (ks * (tg[c] - s[c]) - kd * s[2 + c]); s[c] += s[2 + c] * h; }
    if (!(Math.abs(s[0] - tg[0]) < 64 && Math.abs(s[1] - tg[1]) < 64 && Math.abs(s[2]) < 64 && Math.abs(s[3]) < 64)) { s[0] = tg[0]; s[1] = tg[1]; s[2] = s[3] = 0; }
    return n;
  }
  // GALAXY T6 FIX (I1): hand data that is not finite (a tracker glitch: NaN or missing landmarks) never reaches the galaxy.
  // At its input a hand that is not finite is taken as LOST: its last good copy stands in, not seen and still, for up to
  // HOLD seconds (the reader's own 2 s hold), then it is gone. So no star target, flame or uniform is ever NaN.
  const HOLD = 2.0;
  const finArr = (a, n) => { if (!a || typeof a.length !== 'number' || a.length < (n || 0)) return false; for (let i = 0, e = n || a.length; i < e; i++) if (!fin(a[i])) return false; return true; };
  const opt = (v) => v === undefined || v === null || fin(v), optArr = (a, n) => a === undefined || a === null || finArr(a, n);
  const goodSnapHand = (h) => !!h && fin(h.x) && fin(h.y) && opt(h.k) && opt(h.vx) && opt(h.vy) && opt(h.size) && optArr(h.tip, 2) && optArr(h.pinchAt, 2) && optArr(h.pts);
  const goodFrameHand = (h) => !!h && fin(h.x) && fin(h.y) && fin(h.L) && fin(h.k) && finArr(h.pts, 42) && optArr(h.tip, 2) && optArr(h.dir, 2) && optArr(h.z, 21) && opt(h.vx) && opt(h.vy) && opt(h.size);
  const copyArr = (a) => (a && typeof a.length === 'number' ? (ArrayBuffer.isView(a) ? a.slice() : Array.from(a)) : a);
  /** the hands as the galaxy takes them: good ones as they are; a bad one = its last good copy (seen: false, held, still) for HOLD s */
  function cleanHands(list, good, store, t, heldOf) {
    const out = [], seen = new Set();
    for (const h of Array.isArray(list) ? list : []) {
      const id = h && h.id !== undefined ? h.id : -1;
      // (the copy is taken while it is good: the host refills a hand's arrays in place, so a reference would turn bad with it)
      if (good(h)) { store.set(id, { at: t, held: heldOf(h) }); out.push(h); seen.add(id); continue; }
      const e = store.get(id);
      if (e && t - e.at <= HOLD && !seen.has(id)) { out.push(e.held); seen.add(id); }
    }
    for (const [id, e] of store) if (t - e.at > HOLD) store.delete(id);
    return out;
  }
  const heldSnap = (h) => Object.assign({}, h, { seen: false, held: true, vx: 0, vy: 0, tip: copyArr(h.tip), pinchAt: copyArr(h.pinchAt), pts: copyArr(h.pts) });
  const heldFrame = (h) => Object.assign({}, h, { held: true, moving: false, vx: 0, vy: 0, pts: copyArr(h.pts), z: copyArr(h.z), tip: copyArr(h.tip), dir: copyArr(h.dir) });
  // LOOK ROUND 2 (his tile 2 again): drawn bigger than galaxy-control's radius (its numbers and its smoothing unchanged),
  // and denser and brighter: the gas, its body between the arms, the core, the stars, a violet glow round it. Measured
  // (tools/v9-galaxy-render.mjs dens: a face-wide square on the core): his tile V 193 / 71 % > 128, round 1 202 / 70 %,
  // these numbers 211 / 86 % (on the bake of fee8b03; a denser re-bake moves it: gas and stars are the knobs)
  const LOOK = { size: 1.35, gas: 0.62, body: 0.05, stars: 0.26, starSz: 1.12, halo: 0.08, bloom: 0.55, armSparks: 3, level: 0.5, edge: 1.0 };     // (T6 LOOK: bloom, sparks off the arms)
  // (LOOK R4) level: the disc's light, all but its white heart, toward his density (round 3 measured V 235 / 94 % > 128 against
  // his 193 / 71 %; the Mask's tone curve makes V 235 -> 193 about half the light). edge: his obsidian hands' lit edge (FS_OBSIDIAN)
  const LAYERS = ['gas-0', 'gas-1', 'dust-0', 'ring', 'shock'];
  const SIZES = { 'gas-0': [1024, 1024], 'gas-1': [1024, 1024], 'dust-0': [1024, 1024], ring: [1024, 256], shock: [512, 512] };
  const BASE = (() => { try { const s = root.document && root.document.currentScript && root.document.currentScript.src; return s ? new URL('../../assets/galaxy/', s).href : null; } catch (e) { return null; } })();

  // colours are HDR (the scene blooms). 'particle' = his tile, as shown (violet / blue / magenta: his pick, the one
  // exception to the brand rule). 'crimson' = the brand: black, crimson, chrome; every colour warm (R >= G >= B).
  const PALETTES = {
    particle: {
      core: [1.9, 1.7, 2.0], armA: [0.03, 0.26, 2.0], armA2: [0.08, 1.05, 2.0], armB: [0.85, 0.03, 1.7], armB2: [1.75, 0.16, 1.55],
      haze: [0.40, 0.14, 1.5], outer: [0.20, 0.08, 0.95], ringHot: [2.0, 1.35, 1.9], ringCool: [0.95, 0.12, 1.75], bolt: [0.95, 0.38, 2.0],
      absorb: [0.92, 1.0, 0.78],
      hands: { rim: [0.60, 0.14, 1.7], glow: [0.40, 0.08, 1.3], fill: [0.07, 0.02, 0.30], lightC: [0.62, 0.14, 1.75] },
      flameA: [0.55, 0.10, 1.85], flameB: [1.45, 0.12, 1.65], flameW: [1.5, 1.15, 1.9],
    },
    crimson: {
      core: [2.0, 1.80, 1.62], armA: [1.60, 0.03, 0.03], armA2: [2.0, 0.10, 0.07], armB: [0.95, 0.86, 0.80], armB2: [1.7, 1.5, 1.38],
      haze: [0.60, 0.03, 0.02], outer: [0.34, 0.02, 0.015], ringHot: [2.0, 1.7, 1.5], ringCool: [1.8, 0.08, 0.05], bolt: [2.0, 0.22, 0.14],
      absorb: [0.80, 0.98, 1.0],
      hands: { rim: [1.5, 0.07, 0.05], glow: [1.0, 0.04, 0.03], fill: [0.24, 0.015, 0.01], lightC: [1.6, 0.10, 0.07] },
      flameA: [1.55, 0.05, 0.04], flameB: [1.9, 0.35, 0.12], flameW: [2.0, 1.55, 1.25],
    },
    // (fix 1, I2) chat's two other picks (!gold, !white), the brand's too: every colour warm (R >= G >= B), no blue, no purple.
    // GOLD: molten gold arms, pale chrome-gold between them. WHITE: chrome, a warm white, the brand's silver.
    gold: {
      core: [2.0, 1.82, 1.36], armA: [1.60, 0.82, 0.05], armA2: [2.0, 1.22, 0.10], armB: [1.0, 0.88, 0.68], armB2: [1.8, 1.55, 1.12],
      haze: [0.60, 0.29, 0.03], outer: [0.34, 0.15, 0.015], ringHot: [2.0, 1.76, 1.3], ringCool: [1.8, 0.82, 0.06], bolt: [2.0, 1.18, 0.16],
      absorb: [0.80, 0.98, 1.0],
      hands: { rim: [1.5, 0.78, 0.06], glow: [1.0, 0.5, 0.03], fill: [0.24, 0.11, 0.01], lightC: [1.6, 0.88, 0.09] },
      flameA: [1.55, 0.7, 0.05], flameB: [1.9, 1.08, 0.14], flameW: [2.0, 1.7, 1.2],
    },
    white: {
      core: [2.0, 1.9, 1.74], armA: [1.25, 1.14, 1.0], armA2: [1.9, 1.74, 1.54], armB: [0.72, 0.65, 0.57], armB2: [1.6, 1.47, 1.3],
      haze: [0.42, 0.37, 0.31], outer: [0.24, 0.2, 0.17], ringHot: [2.0, 1.9, 1.72], ringCool: [1.3, 1.15, 1.0], bolt: [2.0, 1.84, 1.6],
      absorb: [0.80, 0.98, 1.0],
      hands: { rim: [1.3, 1.17, 1.02], glow: [0.85, 0.76, 0.66], fill: [0.16, 0.14, 0.12], lightC: [1.5, 1.36, 1.18] },
      flameA: [1.3, 1.15, 0.98], flameB: [1.8, 1.6, 1.35], flameW: [2.0, 1.9, 1.72],
    },
  };
  const PAL_FADE = 0.3;                          // s: a colour change cross-fades (fix 1, I2: never a hard cut)
  /** a palette between two (k: 0 = a, 1 = b) */
  function mixPal(a, b, k) { const o = {}; for (const key of Object.keys(b)) { const x = a[key], y = b[key]; o[key] = Array.isArray(y) ? y.map((v, i) => (x ? x[i] : v) + (v - (x ? x[i] : v)) * k) : mixPal(x || y, y, k); } return o; }
  // HIS HANDS: Quantum Flow's modelled hand (js/v9/fx-quantum-stream.js), skinned to his 21 points with their depth
  // (js/v9/hand-skin.js); since T11 drawn by the galaxy as DARK OBSIDIAN (VS_HAND / FS_OBSIDIAN: black polished stone lit by
  // the galaxy; LOOK R4's neon outlines are gone, the owner's call), in FRONT of the disc and the plasma. Until the model has come,
  // Quantum Flow's drawn obsidian stand-in. Only on a page with no Quantum Flow at all: the framework's drawn hand, told to
  // drop the neon (a thin rim, no drawn bones, hardly any flame, a black inside).
  const HAND_STYLE = [0.22, 0.05, 0.0, 0.30];
  const QFA = () => { const q = root.VTQuantumFlowAssets; return q && q.shaders && q.shaders.FS_HM && root.VTHandSkin ? q : null; };

  // ------------------------------------------------------------------------------------------------ the shaders
  const HASH = `
  const float TAU = 6.28318530718;
  uint hu(uint x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
  float h1(uint id, uint s) { return float(hu(id * 747796405U + s * 2891336453U + 1U) >> 8) / 16777216.0; }`;
  // one star's place in the form. Disc units: the rim is 1. cls: 0 bulge, 1 cluster, 2 field (far sparkle), 3 arm, 4 haze
  const STAR = HASH + `
  uniform float uN, uT, uR, uFlip, uWindK, uBH, uMag;
  uniform vec2 uC, uInc, uRoll, uSpin, uHand[2];
  struct Star { vec3 d; float cls, arm, rho, q; };
  Star star(int vid) {
    uint id = uint(vid); float f = float(vid) / uN;
    float a = h1(id, 1U), b = h1(id, 2U), c = h1(id, 3U), e = h1(id, 4U), g = h1(id, 5U), k = h1(id, 6U);
    float ga = (a + c + e + g - 2.0) * 1.73, gb = (b + k + h1(id, 8U) + h1(id, 9U) - 2.0) * 1.73;
    Star s; s.arm = 0.0; s.q = 1.0;
    float rho, th, z;
    if (f < 0.10) { s.cls = 0.0; rho = 0.012 + 0.21 * a * a; th = b * TAU; z = gb * 0.045 * (1.0 - rho * 3.0); }
    else if (f < 0.21) {                                // (T6 LOOK) 11 % of the stars in 72 clusters (were 8 % in 44)
      s.cls = 1.0; uint kn = uint(a * 72.0); float kr = 0.14 + 0.76 * h1(kn, 21U), ka = floor(h1(kn, 22U) * 4.0);
      float kt = WIND * log(kr) * uWindK + ka * TAU * 0.25 + (h1(kn, 23U) - 0.5) * 0.22 + uSpin[int(ka) & 1];
      float sg = (0.012 + 0.026 * h1(kn, 24U)) * abs(ga), an = b * TAU;
      vec2 p = vec2(cos(kt), sin(kt)) * kr + vec2(cos(an), sin(an)) * sg;
      rho = length(p); th = atan(p.y, p.x); z = gb * 0.02; s.arm = mod(ka, 2.0);
      s.d = vec3(p, z); s.rho = rho;
    }
    else if (f < 0.25) { s.cls = 2.0; rho = 0.35 + 1.35 * sqrt(a); th = b * TAU + uSpin.x * 0.4; z = (c - 0.5) * 0.5; }
    else if (f < 0.87) {
      s.cls = 3.0; rho = 0.05 + 0.93 * pow(a, 0.78);
      float ka = floor(b * 4.0); s.arm = mod(ka, 2.0);
      float spread = (0.13 + 0.05 / (rho + 0.12)) * (s.arm > 0.5 ? 0.85 : 1.0);
      th = WIND * log(max(rho, 0.03)) * uWindK + ka * TAU * 0.25 + ga * spread + uSpin[int(ka) & 1] + 0.03 * sin(uT * 0.7 + k * 40.0);
      rho *= 1.0 + 0.035 * gb; z = gb * 0.014;
    }
    else { s.cls = 4.0; rho = 0.08 + 0.95 * sqrt(a); th = b * TAU + uSpin.x; z = gb * 0.03; }
    if (s.cls != 1.0) { s.d = vec3(cos(th) * rho, sin(th) * rho, z); s.rho = rho; }
    if (uBH > 0.001) {
      // the black hole's own disc: every star falls inward on a turning path and comes round again from outside
      float q = fract(a + 0.31 * k - uT * (0.05 + 0.06 * c)), rb = 0.30 + 0.95 * q * q;
      float tb = b * TAU + uT * (0.9 + 2.6 * c) / (0.35 + rb) * sign(uFlip + 1e-4);
      vec3 db = vec3(cos(tb) * rb, sin(tb) * rb, gb * 0.01 * rb);
      float w = smoothstep(0.0, 1.0, uBH * 1.35 - 0.35 * k);
      s.d = mix(s.d, db, w); s.rho = mix(s.rho, rb, w); s.q = mix(1.0, smoothstep(0.0, 0.10, q) * (1.0 - smoothstep(0.80, 1.0, q)), w);
    }
    return s;
  }
  vec2 proj(vec3 d) {
    d.x *= uFlip; vec2 p = vec2(d.x, d.y * uInc.x - d.z * uInc.y);
    return uC + uR * vec2(p.x * uRoll.x - p.y * uRoll.y, p.x * uRoll.y + p.y * uRoll.x);
  }`;
  const VS_SIM = `#version 300 es
  precision highp float;
  layout(location=0) in vec4 aS; out vec4 vS;
  const float WIND = ${WIND.toFixed(3)};
  ${STAR}
  uniform float uDt, uReset, uBlast, uLoose, uStiff;
  void main() {
    uint id = uint(gl_VertexID); Star s = star(gl_VertexID);
    vec2 tg = proj(s.d), p = aS.xy, v = aS.zw;
    if (!all(lessThan(abs(tg), vec2(64.0)))) tg = vec2(0.0);
    float lag = h1(id, 11U), l2 = h1(id, 12U), l3 = h1(id, 13U);
    if (uMag > 0.001 && lag < 0.7) {             // the palm pull: most of them leave for a tight swirl on his hands
      vec2 hc = uHand[int(id & 1U)]; float an = l2 * TAU + uT * 5.0 * (1.4 - l3);
      tg = mix(tg, hc + vec2(cos(an), sin(an) * 0.85) * uR * 0.42 * (0.25 + 0.85 * sqrt(l3)), smoothstep(lag * 0.5, lag * 0.5 + 0.45, uMag));
    }
    if (uReset > 0.5) { float an = l2 * TAU; p = uC + vec2(cos(an), sin(an)) * uR * 0.03 * l3; v = vec2(cos(an), sin(an)) * uR * (0.4 + 2.2 * lag); }
    if (uBlast > 0.0) {
      vec2 d = p - uC; float dl = length(d) + 1e-5; float an = l2 * TAU;
      v += (d / dl) * uBlast * (0.35 + 2.4 * lag * lag + 0.9 * l3) + vec2(cos(an), sin(an)) * uBlast * 0.22;
    }
    // loose (the supernova): the spring lets go, star by star, and takes hold again as uLoose falls
    float lo = smoothstep(0.0, 0.5, uLoose * 1.5 - 0.5 * l2);
    float ks = mix(70.0, 520.0, lag * lag) * uStiff * (1.0 - 0.992 * lo), kd = mix(2.0 * sqrt(ks) * 0.92, 1.5, lo);
    float nS = clamp(ceil(uDt * ${SUB_HZ.toFixed(1)} - 0.05), 1.0, ${SUB_MAX.toFixed(1)}), h = uDt / nS;
    for (int i = 0; i < ${SUB_MAX}; i++) { if (float(i) >= nS) break; v += h * (ks * (tg - p) - kd * v); p += v * h; }
    vec4 sv = vec4(p - tg, v);
    if (!all(lessThan(abs(sv), vec4(64.0))) || any(isnan(sv)) || any(isinf(sv))) { p = tg; v = vec2(0.0); }   // (C1) the self-heal
    vS = vec4(p, v);
    gl_Position = vec4(0.0); gl_PointSize = 1.0;
  }`;
  const FS_NONE = `#version 300 es
  precision mediump float; out vec4 o; void main() { o = vec4(0.0); }`;
  const VS_STAR = `#version 300 es
  precision highp float;
  layout(location=0) in vec4 aS;
  const float WIND = ${WIND.toFixed(3)};
  ${STAR}
  uniform vec2 uS; uniform float uSz, uGain, uTw, uHeat, uFlash;
  uniform vec3 uCore, uArmA, uArmA2, uArmB, uArmB2, uHaze, uOuter, uRingHot, uRingCool;
  out vec4 vC; out float vF;
  void main() {
    uint id = uint(gl_VertexID); Star s = star(gl_VertexID);
    float h = h1(id, 14U), h2 = h1(id, 15U), h3 = h1(id, 16U);
    vec3 col; float br = 1.0, sz = 0.75 + 1.9 * h * h * h; vF = 0.0;
    vec3 arm = s.arm > 0.5 ? mix(uArmB, uArmB2, h2) : mix(uArmA, uArmA2, h2);
    if (s.cls < 0.5) { col = mix(uCore, arm, smoothstep(0.03, 0.24, s.rho) * 0.75); br = 1.15 + 1.2 * uHeat; sz *= 1.1; }
    else if (s.cls < 1.5) { col = mix(arm, uCore, 0.15 + 0.35 * h2); br = 1.7; sz *= 1.3; vF = step(0.93, h3); }
    else if (s.cls < 2.5) { col = mix(uHaze, uCore, h2 * 0.6); br = 0.55 * (1.0 - smoothstep(1.0, 1.75, s.rho)); sz *= 1.3; vF = step(0.80, h3); }
    else if (s.cls < 3.5) { col = mix(arm, uCore, exp(-s.rho * 8.0) * 0.6 + 0.08 * h3 * h3); col = mix(col, uOuter + 0.4 * arm, smoothstep(0.62, 1.0, s.rho) * 0.6); br = 0.80 + 0.5 * exp(-s.rho * 3.0); vF = step(0.988, h3); }
    else { col = mix(uHaze, uOuter, s.rho); br = 0.42; }
    if (uBH > 0.001) { vec3 hot = mix(uRingHot, uRingCool, smoothstep(0.30, 0.95, s.rho)); col = mix(col, hot, uBH * 0.85); br = mix(br, (0.30 + 0.75 * (1.0 - smoothstep(0.3, 0.9, s.rho))) * s.q, uBH); }
    br *= 1.0 + uTw * (sin(uT * (2.0 + 7.0 * h2) + h * 50.0) * 0.5 + 0.2 * step(0.97, fract(h3 * 7.0 + uT * 0.6)) * 4.0);
    // how fast it is going (flung in the supernova, trailing in a throw): hotter
    float sp = length(aS.zw) / max(uR, 1e-3); br *= 1.0 + min(sp * 0.10, 0.7); col = mix(col, uCore, min(sp * 0.025, 0.25));
    col = mix(col, uCore, uFlash * 0.2);
    float px = uSz * sz * (1.0 + 1.8 * vF) * uS.y, pm = max(px, 1.3);
    gl_Position = vec4(aS.x * uS.x, aS.y, 0.0, 1.0); gl_PointSize = pm;
    vC = vec4(col * br * uGain * min(1.0, (px * px) / (pm * pm)), 1.0);
  }`;
  const FS_STAR = `#version 300 es
  precision highp float; in vec4 vC; in float vF; out vec4 o;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p); if (r2 > 1.0) discard;
    float a = exp(-r2 * 4.2) * (1.0 - r2);
    if (vF > 0.5) a = exp(-r2 * 30.0) * 1.6 + 0.8 * (exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 3.5) + exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 3.5)) * (1.0 - r2);
    o = vec4(vC.rgb * a, 1.0);
  }`;
  // the painted layers on the disc's plane. uMode 0 = the gas (both layers, added), 1 = the dust (it multiplies)
  const VS_DISC = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aQ; uniform vec2 uC, uInc, uRoll, uS; uniform float uR, uFlip, uExt; out vec2 vD;
  void main() {
    vD = (aQ * 2.0 - 1.0) * uExt; vec2 p = vec2(vD.x * uFlip, vD.y * uInc.x);
    vec2 w = uC + uR * vec2(p.x * uRoll.x - p.y * uRoll.y, p.x * uRoll.y + p.y * uRoll.x);
    gl_Position = vec4(w.x * uS.x, w.y, 0.0, 1.0);
  }`;
  const FS_DISC = `#version 300 es
  precision highp float; in vec2 vD; out vec4 o;
  uniform sampler2D uGas0, uGas1, uDust; uniform int uMode; uniform vec2 uSpin; uniform float uGain, uDustK, uHeat, uFlash, uBody, uBloom, uLevel;
  uniform vec3 uCore, uArmA, uArmA2, uArmB, uArmB2, uHaze, uOuter, uAbsorb;
  vec2 lay(vec2 d, float a) { float c = cos(a), s = sin(a); vec2 q = vec2(d.x * c + d.y * s, -d.x * s + d.y * c); return vec2(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5); }
  void main() {
    float r = length(vD);
    if (uMode == 1) { float a = min(1.0, pow(texture(uDust, lay(vD, uSpin.x)).a, 0.75) * 1.25) * uDustK * (1.0 - smoothstep(0.9, 1.02, r)); o = vec4(a * uAbsorb, 1.0); return; }
    float g0 = pow(texture(uGas0, lay(vD, uSpin.x)).r, 2.2), g1 = pow(texture(uGas1, lay(vD, uSpin.y)).r, 2.2);          // (the layers are display-referred)
    float edge = (1.0 - smoothstep(0.86, 1.02, r)), in0 = exp(-r * 4.5);
    vec3 a = mix(uArmA, uArmA2, smoothstep(0.05, 0.7, g0)), b = mix(uArmB, uArmB2, smoothstep(0.05, 0.7, g1));
    vec3 c = g0 * mix(a, uCore, clamp(in0 * 1.0 + smoothstep(0.45, 1.0, g0) * 0.55, 0.0, 1.0)) * 1.55 + g1 * mix(b, uCore, clamp(in0 * 0.8 + smoothstep(0.55, 1.0, g1) * 0.35, 0.0, 1.0)) * 0.95;
    // (look round 2) the body of the disc between the arms: a glow of its own, blue inside, violet out to the rim
    c += mix(uArmA2 * 0.55 + uHaze * 0.5, uHaze, smoothstep(0.1, 0.8, r)) * uBody * exp(-r * r * 2.2) * (0.75 + 0.5 * (g0 + g1));
    // (LOOK R4) the disc's level, toward his density: everything but the white heart (and the gas right round it) dimmed
    float lev = mix(1.0, uLevel, smoothstep(0.04, 0.28, r));
    c *= lev;
    // the white-hot heart, a bulb of pink-white, a magenta glow round it
    c += uCore * (exp(-r * r * 160.0) * (2.0 + 3.0 * uHeat) + exp(-r * r * 40.0) * (0.32 + 0.8 * uHeat)) + uArmB2 * exp(-r * r * 14.0) * 0.07 * lev;
    c *= edge;
    // (T6 LOOK) bloom: the arms' own light spread wide (two coarse levels of the same layers: a blur for nothing), past the rim,
    // and a wide halo round the heart
    vec2 l0 = lay(vD, uSpin.x), l1 = lay(vD, uSpin.y);
    float b0 = pow(textureLod(uGas0, l0, 4.0).r, 2.2) * 0.6 + pow(textureLod(uGas0, l0, 6.0).r, 2.2) * 0.9;
    float b1 = pow(textureLod(uGas1, l1, 4.0).r, 2.2) * 0.6 + pow(textureLod(uGas1, l1, 6.0).r, 2.2) * 0.9;
    c += (mix(uArmA2, uCore, 0.35) * b0 + mix(uArmB2, uCore, 0.25) * b1 * 0.7) * uBloom * uLevel * (1.0 - smoothstep(1.0, 1.3, r));
    c += uCore * exp(-r * r * 9.0) * 0.22 * uBloom * lev * (1.0 + uHeat);
    c = mix(c, uCore * dot(c, vec3(0.34)), uFlash * 0.4);
    o = vec4(c * uGain, 1.0);
  }`;
  // the black hole: the ring bent over and under the hole, its near side across the front, and the hole itself.
  // Drawn premultiplied (the alpha is the black). p is in hole radii.
  const VS_BOX = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aQ; uniform vec2 uC, uS; uniform float uExt; out vec2 vP;
  void main() { vP = (aQ * 2.0 - 1.0) * uExt; vec2 w = uC + vP; gl_Position = vec4(w.x * uS.x, w.y, 0.0, 1.0); }`;
  const FS_HOLE = `#version 300 es
  precision highp float; in vec2 vP; out vec4 o;
  uniform sampler2D uRing; uniform float uRh, uK, uT, uSq, uDir, uHeat; uniform vec2 uRoll; uniform vec3 uHot, uCool;
  const float TAU = 6.28318530718;
  void main() {
    vec2 p = vec2(vP.x * uRoll.x + vP.y * uRoll.y, -vP.x * uRoll.y + vP.y * uRoll.x) / uRh; float r = length(p), an = atan(p.y, p.x);
    // the far side of the ring, bent right round the hole by its pull
    float v1 = (r / 2.155 - 0.42) / 0.58;
    float t1 = pow(texture(uRing, vec2(an / TAU + uT * 0.035 * uDir, clamp(v1, 0.0, 1.0))).r, 2.2);
    float e1 = t1 * step(0.0, v1) * (1.0 - smoothstep(1.25, 2.15, r)) * (0.42 + 0.58 * abs(sin(an)));
    // the near side: the tilted disc, across the front of the hole
    vec2 q = vec2(p.x, p.y / uSq); float rq = length(q), aq = atan(q.y, q.x), v2 = (rq - 1.18) / 2.3;
    float t2 = pow(texture(uRing, vec2(aq / TAU + uT * uDir * 0.16 / (0.5 + max(v2, 0.0)), 0.17 + 0.83 * clamp(v2, 0.0, 1.0))).r, 2.2);
    float band = t2 * step(1.18, rq) * (1.0 - smoothstep(2.3, 3.48, rq));
    float front = step(q.y, 0.0), e2 = band * max(front, step(1.0, r)) * (1.0 + 0.75 * cos(aq - 0.45 * uDir));
    float ph = exp(-abs(r - 1.03) * 46.0) * 1.2 + exp(-abs(r - 1.03) * 9.0) * 0.35;            // the thin bright line at its edge
    vec3 c = mix(uCool, uHot, clamp(e1 * 1.3, 0.0, 1.0)) * e1 * 1.9 + mix(uCool, uHot, clamp(band * 0.9 + 0.25 * (1.0 - v2), 0.0, 1.0)) * e2 * 2.3 + uHot * ph * (0.8 + 0.6 * uHeat);
    float hole = (1.0 - smoothstep(0.95, 1.03, r)) * (1.0 - clamp(e2 * front * 1.6, 0.0, 1.0));
    float dark = max(hole, 0.55 * (1.0 - smoothstep(1.0, 2.4, r)) * (1.0 - hole));                       // it also dims the space near it
    o = vec4(c * uK, dark * uK);
  }`;
  // the warp: the Mask scene as it is so far, pulled round the hole. Nothing moves at the box's edge.
  const FS_WARP = `#version 300 es
  precision highp float; in vec2 vP; out vec4 o;
  uniform sampler2D uScene; uniform vec2 uC, uUV; uniform float uRh, uK;
  void main() {
    float r = length(vP) / uRh, fall = (1.0 - smoothstep(1.8, 4.4, r));
    vec2 src = uC + vP - normalize(vP + 1e-6) * uRh * uK * 1.25 / max(r, 0.55) * fall;
    o = vec4(texture(uScene, vec2(src.x * uUV.x, src.y) * 0.5 + 0.5).rgb, 1.0);
  }`;
  const FS_SHOCK = `#version 300 es
  precision highp float; in vec2 vP; out vec4 o;
  uniform sampler2D uTex; uniform float uExt, uK, uT; uniform vec3 uA, uB;
  void main() {
    vec2 uv = vP / uExt; float r = length(uv), g = pow(texture(uTex, vec2(uv.x * 0.5 + 0.5, 0.5 - uv.y * 0.5)).r, 2.2);
    o = vec4(mix(uB, uA, clamp(g * 1.4, 0.0, 1.0)) * g * uK * (1.0 - smoothstep(0.92, 1.0, r)), 1.0);
  }`;
  // LOOK ROUND 2: the violet PLASMA round each hand: flames licking off the hand's outline (its 21 points as capsules,
  // swept upward by rising noise), thin hot filaments in them, and tall wisps with a fine bright spray rising from the hand
  // past his head, leaning out and away from his face; where they cross his face they are behind it (left out).
  // Drawn after the hands, added. p in frame units; one box per hand.
  const VS_HB = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aQ; uniform vec4 uBox; uniform vec2 uS; out vec2 vP, vU;
  void main() { vU = aQ; vP = mix(uBox.xy, uBox.zw, aQ); gl_Position = vec4(vP.x * uS.x, vP.y, 0.0, 1.0); }`;
  const FS_FLAME = `#version 300 es
  precision highp float; in vec2 vP, vU; out vec4 o;
  uniform vec2 uJt[21], uHc; uniform float uL, uK, uT, uSeed, uOut, uHot, uWisp; uniform vec4 uFace; uniform vec3 uA, uB, uW, uGal;
  float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.07 + 5.3; a *= 0.5; } return s * 1.0667; }
  float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0.0, 1.0)); }
  // the hand's outline: the fingers thin capsules, the palm fat ones (in hand lengths, < 0 inside)
  float hand(vec2 p) {
    float f = 1e3;
    for (int k = 0; k < 5; k++) { int b = 1 + k * 4; f = min(f, min(min(seg(p, uJt[b], uJt[b + 1]), seg(p, uJt[b + 1], uJt[b + 2])), seg(p, uJt[b + 2], uJt[b + 3]))); }
    float m = min(min(seg(p, uJt[0], uJt[5]), seg(p, uJt[0], uJt[9])), min(seg(p, uJt[0], uJt[13]), seg(p, uJt[0], uJt[17])));
    m = min(m, min(seg(p, uJt[5], uJt[17]), seg(p, uJt[0], uJt[1])));
    return min(f - 0.065 * uL, m - 0.15 * uL) / uL;
  }
  void main() {
    vec2 p = vP, q = (p - uHc) / uL; float t = uT;
    // (T6 LOOK, his tile 2: sparse crisp violet splashes and sparks round the hands, black space between; no fog, no curtains)
    // where it is (no noise yet): how far from his hand's outline, how high above it, inside the licks' column or not
    float d0 = hand(p), hh = (p.y - uHc.y) / uL, below = smoothstep(-1.1, -0.3, hh);   // flames rise: none hang under his wrist
    float gal = mix(0.12, 1.0, smoothstep(0.6, 1.15, length(p - uGal.xy) / max(uGal.z, 1e-3)));
    float cx = uHc.x + uOut * uL * (0.22 * hh + 0.05 * hh * hh), wx = (p.x - cx) / (uL * (0.34 + 0.16 * max(hh, 0.0)));
    float env = exp(-wx * wx * 3.2) * smoothstep(-0.2, 0.5, hh) * exp(-max(hh, 0.0) * 0.75) * gal;
    float senv = max(env * 1.15, 0.7 * exp(-max(d0, 0.0) * 2.2) * below * gal);       // the splashes: round the hand (sparse: LOOK R4) and up the column
    // most of the box is far from his hand and outside the column: nothing to draw there, so none of the noise is worked out
    bool nearH = d0 < 1.1, inW = senv > 0.012;
    if (!nearH && !inW) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
    // the stir: the coordinates themselves are carried by two rising, turning noises, so every lick curls and tears as it goes
    vec2 qs = q * 1.35 - vec2(0.0, t * 0.9);
    vec2 tw = vec2(fbm(vec3(qs, t * 0.45 + uSeed)), fbm(vec3(qs + 5.2, t * 0.45 + uSeed * 1.3))) - 0.5;
    vec2 qw = q + tw * 1.15;
    // licks off his hand: the outline swept up by the stirred noise, and only the crests of that noise kept (defined tongues)
    float n2 = 0.0, tongue = 0.0, fil = 0.0;
    if (nearH) {
      n2 = fbm(vec3(qw * 4.6 - vec2(0.0, t * 2.6), t * 0.55 + uSeed * 1.37));
      float d = hand(p - vec2(tw.x * 0.35 * uL, (0.03 + 0.62 * n2 * n2) * uL));
      tongue = exp(-max(d, 0.0) * 30.0) * smoothstep(0.50, 0.80, n2) * smoothstep(-0.02, 0.03, d0) * below * gal * 2.0;
      if (d0 < 0.8) {
        float rid = 1.0 - abs(2.0 * fbm(vec3(qw * vec2(6.5, 3.2) + vec2(0.0, -t * 3.4), t * 0.8 + uSeed * 2.1)) - 1.0);
        fil = pow(clamp(rid, 0.0, 1.0), 10.0) * exp(-max(d0, 0.0) * 7.0) * smoothstep(-0.02, 0.02, d0) * below * gal;
      }
    }
    // up the column: thin crisp strands in pieces (a slow mask lets some through), and small curls of plasma where they are not
    float w1 = 0.0, strand = 0.0, spl = 0.0;
    if (inW) {
      float m = fbm(vec3(qw * 1.6 - vec2(0.0, t * 1.1), t * 0.2 + uSeed * 3.1));
      w1 = fbm(vec3(qw.x * 5.0, qw.y * 1.1 - t * 1.5, t * 0.25 + uSeed));
      strand = env * smoothstep(0.52, 0.72, m) * pow(clamp(1.0 - abs(2.0 * w1 - 1.0), 0.0, 1.0), 22.0) * 3.2;
      float r2 = 1.0 - abs(2.0 * fbm(vec3(qw * 7.5 + vec2(0.0, -t * 2.0), t * 0.6 + uSeed * 0.7)) - 1.0);
      spl = senv * (1.0 - smoothstep(0.16, 0.30, m)) * pow(clamp(r2, 0.0, 1.0), 16.0) * 2.6;
    }
    // the spray: fine bright specks carried up in it
    vec2 sg = q * vec2(22.0, 15.0) + vec2(0.0, -t * 6.5); vec2 cl = floor(sg), fr = fract(sg) - 0.5;
    float hs = h3(vec3(cl, uSeed * 7.0)), sp = step(0.92, hs) * exp(-dot(fr, fr) * 44.0) * (0.5 + 0.5 * sin(t * 9.0 + hs * 60.0));
    float spray = sp * senv * 2.2;
    // behind his head: nothing of it over his face
    vec2 fd = (p - uFace.xy) / max(uFace.zw, vec2(1e-3)); float behind = smoothstep(0.80, 1.12, length(fd));
    float edge = smoothstep(0.0, 0.06, vU.x) * (1.0 - smoothstep(0.94, 1.0, vU.x)) * smoothstep(0.0, 0.05, vU.y) * (1.0 - smoothstep(0.92, 1.0, vU.y));
    float up = (strand + spl) * uWisp * behind, hot = tongue + 0.7 * up;
    vec3 c = mix(uA, uB, smoothstep(0.55, 0.9, n2)) * (tongue * 0.6) + mix(uA, uB, 0.35 * w1) * strand * uWisp * behind * 0.85
           + uA * spl * uWisp * behind * 0.9 + mix(uB, uW, 0.45) * fil * 0.75
           + uW * (pow(clamp(hot, 0.0, 1.4), 3.0) * (0.24 + 0.5 * uHot) + spray * behind);
    o = vec4(c * (uK * edge), 1.0);
  }`;
  // (T11) HIS HANDS AS DARK OBSIDIAN (the owner, Dec 3: "hands are dark obsidian, not neon outlines"): Quantum Flow's
  // modelled hand (cables-hand), skinned exactly as its VS_HM does, plus how near each point is to a fingertip (the rest
  // hand's joints 4, 8, 12, 16, 20). Quantum Flow's own hand is untouched.
  const VS_HAND = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aBone; layout(location=3) in vec4 aW;
  uniform mat4 uB[21]; uniform float uSide, uZk; uniform vec2 uS; uniform vec3 uTip[5];
  out vec3 vP, vN, vR; out float vAo, vTip;
  void main() {
    vec3 p = vec3(aPos.x * uSide, aPos.yz), n = vec3(aNrm.x * uSide, aNrm.yz);
    mat4 M = uB[int(aBone.x + 0.5)] * aW.x + uB[int(aBone.y + 0.5)] * aW.y + uB[int(aBone.z + 0.5)] * aW.z;
    vec4 w = M * vec4(p, 1.0); vP = w.xyz; vN = mat3(M) * n; vR = aPos; vAo = aBone.w / 255.0;
    float tp = 0.0; for (int i = 0; i < 5; i++) { vec3 d = aPos - uTip[i]; tp = max(tp, exp(-dot(d, d) * 110.0)); }
    vTip = tp;
    gl_Position = vec4(w.x * uS.x, w.y, clamp(-w.z * uZk, -0.98, 0.98), 1.0);
  }`;
  // one pass: black polished stone. It mirrors a soft room (a long light above: the streak down the back of each finger;
  // two sharp white glints), and the galaxy lights it as a big lamp at its centre (uGal: x, y, its radius, its light):
  // a hot highlight on what faces it, the galaxy's colours mirrored softly in the polish, and a thin lit edge on the side
  // that faces it (a lit EDGE of the stone, never an outline drawn round it). A charge warms the fingertips.
  const FS_OBSIDIAN = `#version 300 es
  precision highp float; in vec3 vP, vN, vR; in float vAo, vTip; out vec4 o;
  uniform vec3 uColA, uColB, uWhite; uniform vec4 uGal; uniform float uK, uL, uTime, uHot, uGain;
  void main() {
    vec3 N = normalize(vN); if (N.z < 0.0) N = normalize(vec3(N.xy, -N.z * 0.35));      // (a normal the stretch turned away still faces us)
    vec3 V = vec3(0.0, 0.0, 1.0), R = reflect(-V, N);
    float nv = clamp(N.z, 0.0, 1.0), e = 1.0 - nv, fr = e * e * e * e * e, ao = 0.30 + 0.70 * vAo;
    float top = smoothstep(0.50, 0.86, R.y) * smoothstep(-0.25, 0.45, R.z);
    float g1 = pow(max(dot(R, normalize(vec3(-0.50, 0.55, 0.67))), 0.0), 80.0), g2 = pow(max(dot(R, normalize(vec3(0.35, 0.70, 0.62))), 0.0), 110.0);
    vec2 dg = uGal.xy - vP.xy; float Rg = max(uGal.z, 0.02), dd = dot(dg, dg) / (Rg * Rg);
    vec3 Lg = normalize(vec3(dg, 0.16 * Rg + 0.08 * uL));                                 // the galaxy sits BESIDE his hands: a side light, so it catches the sides that face it (a light on the camera axis would turn every palm to steel)
    float att = min(max(uGal.w, 0.0) / (1.0 + 0.45 * dd), 1.5);                          // (a supernova must not turn the stone to steel)
    float dif = max(dot(N, Lg), 0.0), hs = max(dot(N, normalize(Lg + V)), 0.0), rf = max(dot(R, Lg), 0.0);
    float face = smoothstep(-0.2, 0.9, dot(normalize(N.xy + 1e-5), normalize(dg + 1e-5)));
    vec3 gc = mix(uColA, uColB, 0.5 + 0.5 * sin(uTime * 0.9 + vP.y * 4.0 + vP.x * 2.0));
    vec3 c = vec3(0.0016, 0.0011, 0.0024);                                                   // the stone: black, a breath of violet
    c += vec3(0.80, 0.84, 1.0) * top * 0.016 + vec3(1.0, 0.97, 1.0) * (g1 + g2) * 0.8;    // two hard studio glints: the polish
    c += gc * (dif * 0.004 + pow(rf, 14.0) * 0.035) * att;                                    // the galaxy, mirrored small and tight
    c += mix(gc, uWhite, 0.35) * pow(hs, 90.0) * 0.6 * att * (0.25 + 0.75 * face);           // its hot highlight, a pin not a sheen
    c += gc * fr * (0.06 + 1.10 * face * min(att, 1.2)) * uGain;                              // the stone's lit edge: thin, violet, on the side that faces the galaxy
    c += mix(gc, uWhite, 0.5) * (vTip * vTip) * uHot * 0.35 * min(att, 1.2);                 // a charge: the fingertips warm
    c *= ao;
    float arm = smoothstep(-0.58, -0.04, vR.y);                                              // the forearm runs out into the dark
    o = vec4(c * (arm * uK), arm * uK);
  }`;
  // the stand-ins: each missing layer painted once on the graphics card, to the bake's own layout (greyscale in the
  // colour, premultiplied; the alpha as the bake has it). uv.y = 0 is the top of the picture.
  const FS_GEN = `#version 300 es
  precision highp float; in vec2 vU; out vec4 o; uniform int uKind;
  const float TAU = 6.28318530718, WIND = ${WIND.toFixed(3)};
  float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
  float sq(float x) { return x * x; }
  float ridge(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { float n = 1.0 - abs(2.0 * vn(p) - 1.0); s += a * n * n; p = p * 2.1 + 3.7; a *= 0.5; } return s; }
  // coordinates that run ALONG the arms (ph = across, lr = along): noise read here is wound into the spiral
  vec3 along(float ph, float lr, float across, float len, float off) { return vec3(cos(ph) * across, sin(ph) * across, lr * len + off); }
  void main() {
    vec2 p = vec2(vU.x * 2.0 - 1.0, 1.0 - vU.y * 2.0); float r = length(p), an = atan(p.y, p.x), lr = log(max(r, 0.012));
    if (uKind <= 2) {
      float off = uKind == 1 ? TAU * 0.25 : 0.0, wob = 0.22 * (fbm(vec3(p * 2.3, 4.0 + off)) - 0.5);
      float ph = an - WIND * lr - off + wob, env = (1.0 - smoothstep(0.52, 0.97, r)) * smoothstep(0.02, 0.10, r);
      float armc = max(0.5 + 0.5 * cos(2.0 * ph), 0.0);
      if (uKind == 2) {
        // dust: thin threads along the inner edge of the arms, and feathered spurs
        float edge = pow(max(0.5 + 0.5 * cos(2.0 * (ph + 0.42)), 0.0), 3.0);
        float th = pow(ridge(along(ph, lr, 5.5, 1.6, 2.0)), 2.2) * 2.4 + pow(ridge(along(ph + lr * 0.55, lr, 9.0, 3.0, 9.0)), 3.0) * 1.3;
        float a = clamp(edge * th * (0.55 + 0.8 * fbm(vec3(p * 5.0, 1.0))), 0.0, 0.93) * env * smoothstep(0.10, 0.24, r);
        // (T6 LOOK) more dust: lanes on the inner edge of the other two arms too, and a mottled band along the first ones
        float edge2 = pow(max(0.5 + 0.5 * cos(2.0 * (ph - TAU * 0.25 + 0.38)), 0.0), 4.0), mott = smoothstep(0.42, 0.72, fbm(vec3(p * 7.0, 3.0)));
        a = clamp(a + (edge2 * th * 0.55 + edge * mott * 0.35) * env * smoothstep(0.10, 0.24, r), 0.0, 0.93);
        o = vec4(0.0, 0.0, 0.0, a); return;
      }
      float arm = pow(armc, uKind == 0 ? 2.6 : 3.4);
      float st = pow(ridge(along(ph, lr, 6.5, 1.25, off)), 1.7), fine = pow(ridge(along(ph, lr, 15.0, 2.6, 5.0 + off)), 2.4);
      float cloud = fbm(vec3(p * (uKind == 0 ? 5.5 : 7.5), 2.0 + off)), bold = exp(-sq((1.0 - armc) * 5.5));
      float g;
      if (uKind == 0) g = arm * (0.30 + 1.25 * st + 0.7 * fine) * (0.45 + 1.0 * cloud) + bold * 0.55 * (0.5 + cloud) + 0.05 * cloud
                         + pow(smoothstep(0.62, 0.88, fbm(vec3(p * 11.0, 5.0))), 1.6) * arm * 1.6;                 // (T6 LOOK) knots: young clusters
      else { float kn = pow(smoothstep(0.60, 0.86, fbm(vec3(p * 9.0, 11.0))), 1.5) * arm * 3.2; g = arm * (0.22 + 0.9 * st + 0.9 * fine) * (0.4 + 0.9 * cloud) + kn + 0.035 * cloud; }
      g *= env * (0.42 + 1.25 * exp(-r * 2.3));
      g += uKind == 0 ? exp(-r * r * 420.0) * 1.2 + exp(-r * r * 60.0) * 0.30 : exp(-r * r * 36.0) * 0.22;
      g = pow(clamp(g, 0.0, 1.0), 0.4545); o = vec4(g, g, g, g); return;
    }
    if (uKind == 3) {
      // the ring as a polar strip: x = the angle (it tiles), y = the radius (top = the inner edge)
      float a = vU.x * TAU, v = vU.y, sh = a + v * 5.5;
      float photon = exp(-sq((v - 0.10) / 0.014)) * 1.0;
      float disc = smoothstep(0.17, 0.25, v) * pow(max(1.0 - v, 0.0), 1.5) * 1.5;
      float stk = 0.30 + 1.3 * pow(ridge(vec3(cos(sh) * 2.2, sin(sh) * 2.2, v * 26.0)), 1.4) + 0.5 * fbm(vec3(cos(a) * 3.0, sin(a) * 3.0, v * 9.0));
      float g = pow(clamp(photon + disc * stk * 0.62, 0.0, 1.0), 0.4545); o = vec4(g, g, g, g); return;
    }
    // the shock: a bright limb with fingers, radial streaks, a faint veil inside
    float fing = fbm(vec3(cos(an) * 3.0, sin(an) * 3.0, 1.0)), rr = r / (0.74 + 0.10 * (fing - 0.5));
    float limb = exp(-sq((rr - 1.0) / 0.035)) + 0.5 * exp(-sq((rr - 0.97) / 0.11)) * step(rr, 1.0);
    float strk = pow(ridge(vec3(cos(an) * 9.0, sin(an) * 9.0, 3.0)), 2.0) * smoothstep(0.25, 0.95, rr) * step(rr, 1.02) * 0.6;
    float g = clamp((limb * (0.6 + 0.9 * fing) + strk + 0.07 * (1.0 - smoothstep(0.2, 1.0, rr)) * step(rr, 1.0)) * (1.0 - smoothstep(0.94, 1.0, r)), 0.0, 1.0);
    g = pow(g, 0.4545); o = vec4(g, g, g, g);
  }`;
  const VS_GEN = `#version 300 es
  precision highp float; layout(location=0) in vec2 aQ; out vec2 vU; void main() { vU = aQ; gl_Position = vec4(aQ * 2.0 - 1.0, 0.0, 1.0); }`;

  function make({ rnd, A, G }) {
    const gl = G.gl;
    // a weak graphics card (no float render targets) gets fewer stars; asked at the first draw, so that an effect that
    // is on but never shown touches nothing
    let low = false, N = N_FULL, NF = Math.floor(N * FRONT);
    const st = {
      pal: 'particle', P: PALETTES.particle, palFrom: null, palK: 1, gs: null, gc: null, gm: null, asked: false, own: null,
      Q: null, spin: 0, wob: 0, flip: 1, bh: 0, loose: 0, blast: 0, reset: true, novaAt: -99, novaC: [0, 0], novaR: 0.2, flash: 0, heat: 0, k: 0,
      born: false, lost: false, drawMs: 0, drawn: 0, T: 0, m: null, standIns: LAYERS.slice(), bolts: [], inc: INC, roll: 0, R: 0.2, c: [0, 0], lastT: -1,
      flames: [], hs: new Map(), face: [0, 0.3, 0.5], cam: false,
      failed: null, failedHand: null, inSnap: new Map(), inFrame: new Map(), inDraw: new Map(), hIn: [], goodQ: null,     // (GALAXY T6 FIX, I4) a build that failed: latched until the context is lost and back
    };
    // (I4) a failed build is told once and latched: the galaxy is off (never built again every frame), the Mask frame goes on
    function fail(what, e) {
      const why = what + ': ' + String((e && e.message) || e).slice(0, 300);
      if (what === 'hands') st.failedHand = why; else st.failed = why;
      if (root.console && root.console.warn) root.console.warn('galaxy: ' + why + (what === 'hands' ? ' (the drawn hands stand in)' : ' (the galaxy is off until the graphics context is lost and back)'));
    }
    let R = null;              // everything made on the graphics card (null until the first draw, and again after a lost context)
    const palOut = { rim: [0, 0, 0], glow: [0, 0, 0], fill: [0, 0, 0], style: HAND_STYLE, light: [0, 0, 1, 0], lightC: [0, 0, 0] };

    // (fix 1, I4) a program in two halves: programStart() only HANDS the sources to the compiler (nothing is asked, so nothing
    // waits); programEnd() asks whether it compiled and linked (that waits for the compiler when it has not done) and wraps it.
    function programStart(vs, fs, varyings) {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const p = gl.createProgram(), sv = sh(gl.VERTEX_SHADER, vs), sf = sh(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, sv); gl.attachShader(p, sf);
      if (varyings) gl.transformFeedbackVaryings(p, varyings, gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(p);
      return { p, sv, sf };
    }
    function programEnd(h) {
      const p = h.p;
      for (const s of [h.sv, h.sf]) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('galaxy shader: ' + gl.getShaderInfoLog(s));
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('galaxy program: ' + gl.getProgramInfoLog(p));
      const locs = new Map(), loc = (n) => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(p, n)); return locs.get(n); };
      const o = {
        p, use() { gl.useProgram(p); return o; },
        u(n, v) { const l = loc(n); if (l === null) return o; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else gl.uniform4fv(l, v); return o; },
        ui(n, v) { const l = loc(n); if (l !== null) gl.uniform1i(l, v); return o; },
      };
      return o;
    }
    function texture(w, h, wrapS) {
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    }
    // ------------------------------------------------------------------ making it on the graphics card, IN STEPS (fix 1, I4)
    // Before: all of it (8 programs, two 120 000-star buffers, five painted layers) was made inside the frame of his first
    // key press, and again after every remake of the Mask: a hitch on air at his big moment. Now it is a list of small
    // steps. warm() (below) takes one step per call, between frames, long before his key; draw() finishes whatever is
    // left at once, as before (a key pressed in the first second, a context that came back).
    const PROGS = [['sim', VS_SIM, FS_NONE, ['vS']], ['star', VS_STAR, FS_STAR], ['disc', VS_DISC, FS_DISC], ['hole', VS_BOX, FS_HOLE], ['warp', VS_BOX, FS_WARP], ['shock', VS_BOX, FS_SHOCK], ['genP', VS_GEN, FS_GEN], ['flame', VS_HB, FS_FLAME]];
    let B = null;              // a build under way: { r, i (the next step), h (programs handed to the compiler), par (the "has it done?" extension) }
    const STEPS = PROGS.length + 1 + LAYERS.length;
    /** one step of the build. wait: true = ask the compiler and wait for it (draw); false = a program still compiling is left for the next call.
     *  inFrame: true = called inside the Mask's frame (blending is on there and is left on). -> true once R is made */
    function buildStep(wait, inFrame) {
      if (!B) {
        low = !gl.getExtension('EXT_color_buffer_float'); N = low ? N_LOW : N_FULL; NF = Math.floor(N * FRONT);
        const ext = wait ? null : gl.getExtension('KHR_parallel_shader_compile');
        B = { r: { tex: {}, gen: 0 }, i: 0, h: {}, par: ext && ext.COMPLETION_STATUS_KHR ? ext.COMPLETION_STATUS_KHR : 0 };
        // (with that extension every program is handed over at once: the compiler works on them beside the page)
        if (B.par) { for (const [name, vs, fs, vary] of PROGS) B.h[name] = programStart(vs, fs, vary); return false; }
      }
      const r = B.r, i = B.i;
      if (i < PROGS.length) {
        const [name, vs, fs, vary] = PROGS[i], h = B.h[name] || (B.h[name] = programStart(vs, fs, vary));
        if (!wait && B.par && !gl.getProgramParameter(h.p, B.par)) return false;      // (not done yet: asked again at the next call)
        r[name] = programEnd(h);
        if (name === 'sim') r.uHand = gl.getUniformLocation(r.sim.p, 'uHand'); if (name === 'flame') r.uJtF = gl.getUniformLocation(r.flame.p, 'uJt');
      } else if (i === PROGS.length) {
        // the stars: two buffers of (place, speed), written by the graphics card in turn
        r.buf = [0, 1].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, N * 16, gl.DYNAMIC_COPY); return b; });
        r.vao = r.buf.map((b) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); return v; });
        r.qv = gl.createVertexArray(); const qb = gl.createBuffer(); gl.bindVertexArray(r.qv); gl.bindBuffer(gl.ARRAY_BUFFER, qb);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
      } else {
        // a layer: its stand-in, painted on the graphics card (the baked file takes its place when there is one and it has loaded)
        const k = i - PROGS.length - 1, name = LAYERS[k], fbo = gl.createFramebuffer(), back = gl.getParameter(gl.FRAMEBUFFER_BINDING);
        gl.disable(gl.BLEND); r.genP.use(); gl.bindVertexArray(r.qv);
        const [w, h] = SIZES[name], tex = texture(w, h, name === 'ring' ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.viewport(0, 0, w, h); r.genP.ui('uKind', k); gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D);
        r.tex[name] = tex;
        gl.bindFramebuffer(gl.FRAMEBUFFER, back === 'pretend' || back === undefined ? null : back); gl.deleteFramebuffer(fbo);
        gl.viewport(0, 0, G.W, G.H); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, null); if (inFrame) gl.enable(gl.BLEND);
      }
      if (++B.i < STEPS) return false;
      B = null; R = r; st.standIns = LAYERS.slice(); st.reset = true; r.src = 0; st.lost = false;
      // (fix 1, I4; ruling R29: the Blender bakes are parked) the baked layer files are asked for ONLY where a page says they are
      // there (VT_GALAXY_BAKES = true: the render tool with --bakes). The show page asks for none: no request, no 404.
      if (BASE && root.VT_GALAXY_BAKES === true && root.Image) {
        for (const name of LAYERS) {
          const img = new root.Image();
          img.onload = () => {
            if (R !== r || (gl.isContextLost && gl.isContextLost()) || img.width !== SIZES[name][0] || img.height !== SIZES[name][1]) return;
            gl.bindTexture(gl.TEXTURE_2D, r.tex[name]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
            st.standIns = st.standIns.filter((n) => n !== name);
          };
          img.onerror = () => {};
          img.src = BASE + name + '.webp';
        }
      }
      return true;
    }
    /** all that is left of it, at once (inside the Mask's frame) */
    function build() { for (let n = 0; n < STEPS + 2 && !R; n++) buildStep(true, true); return R; }
    /** (fix 1, I4) AHEAD OF HIS KEY: one small step per call, BETWEEN frames (the page calls it while idle: js/mask-page.js),
     *  until everything his key, his black hole and his hands need is on the graphics card and every program has drawn once
     *  (into a scratch target of 8 x 8, never the picture), so the frame of his key press makes nothing and compiles nothing.
     *  X: { extra: [{ p, vao, mode, n }] the hands layer's own programs, to draw once too } -> true = all done (or it cannot be made: latched) */
    const WM = { scene: false, hand: 0, dry: false };
    function warm(X) {
      if (st.failed) return true;
      if (gl.isContextLost && gl.isContextLost()) { B = null; return false; }
      try {
        if (!R) { if (!buildStep(false, false)) return false; WM.scene = false; WM.dry = false; WM.hand = 0; return false; }
        // the black hole's copy of the Mask scene (made at his first black hole before)
        if (!WM.scene) { WM.scene = true; if (!R.scene) { const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING); R.scene = G.target(G.W, G.H); gl.bindFramebuffer(gl.FRAMEBUFFER, fb === 'pretend' || fb === undefined ? null : fb); gl.bindTexture(gl.TEXTURE_2D, null); } return false; }
        // his modelled hands (Quantum Flow's hand file comes by itself: asked for here, waited for a while, never for ever)
        if (WM.hand >= 0) {
          const q = st.cam || st.failedHand ? null : QFA();
          if (!q) WM.hand = -1;
          else { if (!q.files.asked) q.preload(); if (q.files.hand) { handModel(q.files.hand, G); WM.hand = -1; } else if (++WM.hand > 240) WM.hand = -1; }
          return false;
        }
        if (!WM.dry) { WM.dry = true; dry(X); return false; }
        return true;
      } catch (e) { B = null; R = null; fail('build', e); return true; }
    }
    /** every program draws once into a scratch target: a graphics driver that finishes a program at its first draw does it here */
    function dry(X) {
      const sc = G.target(8, 8), quad = (p) => { p.use(); gl.bindVertexArray(R.qv); gl.drawArrays(gl.TRIANGLES, 0, 6); };
      try {
        gl.bindTexture(gl.TEXTURE_2D, null); gl.viewport(0, 0, 8, 8); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        R.sim.use().u('uN', N).u('uDt', 1 / 60).u('uReset', 1).u('uR', 0.2);
        gl.bindVertexArray(R.vao[R.src]); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, R.buf[1 - R.src]);
        gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, N); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
        R.star.use().u('uN', N).u('uR', 0.2).u('uS', [1, 4]); gl.bindVertexArray(R.vao[R.src]); gl.drawArrays(gl.POINTS, 0, N);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, R.tex['dust-0']); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.tex['gas-1']); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tex['gas-0']);
        R.disc.use().ui('uGas0', 0).ui('uGas1', 1).ui('uDust', 2).u('uR', 0.2).u('uS', [1, 4]).u('uExt', 1); gl.bindVertexArray(R.qv); gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR); R.disc.ui('uMode', 1); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.blendFunc(gl.ONE, gl.ONE);
        for (const name of ['hole', 'warp', 'shock', 'flame']) quad(R[name].use().u('uS', [1, 4]).u('uExt', 1).u('uBox', [-1, -1, 1, 1]).u('uL', 0.1));
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); quad(R.hole);
        if (HM) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); HM.p.use().u('uS', [1, 4]).u('uL', 0.1); gl.bindVertexArray(HM.vao); gl.drawElements(gl.TRIANGLES, HM.n, gl.UNSIGNED_SHORT, 0); }
        gl.blendFunc(gl.ONE, gl.ONE);
        for (const e of (X && X.extra) || []) { if (!e || !e.p || !e.vao) continue; e.p.use(); gl.bindVertexArray(e.vao); gl.drawArrays(e.mode, 0, e.n); }
      } finally {
        gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(sc.fbo); gl.deleteTexture(sc.tex); gl.viewport(0, 0, G.W, G.H);
        st.reset = true;                                        // (the stars are laid out anew when he calls it)
      }
    }

    // ------------------------------------------------------------------ with no host: its own forms and control
    const own = {
      request(form) { return st.gs ? st.gs.request({ form, src: 'key' }, st.T) : false; },
      setPalette, stats, form: () => (st.Q ? st.Q.form : 'none'),
    };
    function ownGalaxy(F) {
      const GS = root.VTGalaxyState, GC = root.VTGalaxyControl;
      if (!GS || !GC) return null;
      if (!st.gs) { st.gs = GS.create(); st.gc = GC.create(); st.gm = root.VTGalaxyMusic ? root.VTGalaxyMusic.create() : null; }
      const s = F.snap || { aspect: 0.5625, hands: [], events: [] };      // (I1: frame() hands it the cleaned snapshot)
      if (!st.asked && s.hands.some((h) => h.on && h.k > 0.3)) st.asked = st.gs.request({ form: 'galaxy', src: 'key' }, F.t);
      const state = st.gs.step(F.t, F.dt, s, F.au), ctl = st.gc.step(F.t, F.dt, s, F.ctl || null, state.form);
      return { state, ctl, music: st.gm ? st.gm.step(F.t, F.dt, F.au) : null, palette: st.pal, extras: null };
    }
    function alive(g) { if (st.failed) return false; const q = g || st.own; return !!(q && q.state && q.state.form !== 'none') || st.k > 0.004; }
    /** its colours: cross-faded from what is shown now over PAL_FADE s (frame() does it; at once while it is not out) */
    function setPalette(name) { if (!PALETTES[name]) return false; if (name === st.pal) return true; st.palFrom = st.P; st.pal = name; st.palK = 0; return true; }

    // ------------------------------------------------------------------ each frame: what it is doing, and what the framework draws for it
    const b2 = [0, 0];
    function frame(F) {
      if (st.failed) { st.flames.length = 0; st.k = 0; palOut.light = [0, 0, 1, 0]; return palOut; }      // (M1: no galaxy light left on the stand-in hands)
      // (I1) the input boundary: time, his face, his hands; nothing that is not finite goes past here
      const t = fin(F.t) ? F.t : st.T + 1 / 30, dt = fin(F.dt) && F.dt >= 0 ? Math.min(F.dt, DT_MAX) : 1 / 30, au = F.au || {}; st.T = t; st.flames.length = 0;
      if (F.face && fin(F.face.x) && fin(F.face.y) && fin(F.face.w) && F.face.w > 0) { st.face[0] = F.face.x; st.face[1] = F.face.y; st.face[2] = F.face.w; }
      const hands = st.hIn = cleanHands(F.hands, goodFrameHand, st.inFrame, t, heldFrame);
      const snap = F.snap ? Object.assign({}, F.snap, { hands: cleanHands(F.snap.hands, goodSnapHand, st.inSnap, t, heldSnap) }) : null;
      let g = F.galaxy || null;
      if (!g) { g = st.own = ownGalaxy({ t, dt, snap, au: F.au, ctl: F.ctl }); } else st.own = null;
      if (g && g.palette && g.palette !== st.pal) setPalette(g.palette);
      if (st.palK < 1) { st.palK = st.k > 0.004 ? Math.min(1, st.palK + dt / PAL_FADE) : 1; if (st.palK > 0.9999) st.palK = 1; st.P = st.palK >= 1 ? PALETTES[st.pal] : mixPal(st.palFrom, PALETTES[st.pal], st.palK * st.palK * (3 - 2 * st.palK)); if (st.palK >= 1) st.palFrom = null; }
      const P = st.P, hp = P.hands;
      palOut.rim = hp.rim; palOut.glow = hp.glow; palOut.fill = hp.fill; palOut.lightC = hp.lightC; palOut.light = [0, 0, 1, 0];
      // ---- one plain description of it, in frame units
      let Q;
      if (g && g.state && g.ctl && F.map) {
        const c = g.ctl, s = g.state;
        Q = { form: s.form, from: s.from, phase: s.phase, p: s.p, k: s.k, x: F.map.x(c.x * F.map.asp), y: F.map.y(c.y), r: c.r * F.map.s, tilt: c.tilt || [0, 0], spin: c.spin, dir: c.dir, charge: c.charge || 0, grab: c.grab || 0, flying: !!c.flying, held: !!c.held, touches: c.touches || [], ev: (s.events || []).concat(c.events || []) };
      } else {
        const c = F.c; Q = { form: F.k > 0.004 ? 'galaxy' : 'none', from: 'none', phase: 'hold', p: 1, k: F.k, x: c.x, y: c.y, r: c.r, tilt: [0, 0], spin: c.dir * (1 + 0.8 * c.charge), dir: c.dir, charge: c.charge, grab: c.grab, flying: c.flying, held: c.mode === 'two', touches: [], ev: [] };
      }
      // (I1) a form whose place or size is not finite keeps its last good one (or is not shown at all)
      if (fin(Q.x) && fin(Q.y) && fin(Q.r) && fin(Q.k)) st.goodQ = { x: Q.x, y: Q.y, r: Q.r, k: Q.k };
      else if (st.goodQ) { const L = st.goodQ; Q.x = L.x; Q.y = L.y; Q.r = L.r; if (!fin(Q.k)) Q.k = L.k; }
      else { Q.x = 0; Q.y = 0; Q.r = 0.2; Q.k = 0; }
      Q.tilt = [fin(Q.tilt && Q.tilt[0]) ? Q.tilt[0] : 0, fin(Q.tilt && Q.tilt[1]) ? Q.tilt[1] : 0];
      if (!fin(Q.spin)) Q.spin = Q.dir < 0 ? -1 : 1;
      if (!fin(Q.charge)) Q.charge = 0;
      if (!fin(Q.grab)) Q.grab = 0;
      if (!fin(Q.p)) Q.p = 1;
      Q.touches = (Q.touches || []).filter((tc) => tc && fin(tc.x) && fin(tc.y) && fin(tc.k));
      st.Q = Q; st.g = g;
      // ---- the music (galaxy-music's numbers; without it, straight from the sound)
      const m = (g && g.music) || { flash: au.kick, breathe: au.bass, sparkle: au.high, spin: clamp(0.6 + 1.3 * au.level, 0.6, 2.2), wind: 0, build: 0, drop: au.hit, bright: au.level };
      st.m = m;
      // ---- what happened
      for (const e of Q.ev) {
        if (e.type === 'spawn') { st.reset = true; st.flash = Math.max(st.flash, 0.6); }
        else if (e.type === 'hit' && e.form === 'supernova') { const big = g && g.nova > 1 ? Math.min(g.nova, 2) : 1; st.novaAt = t; st.novaC = [st.c[0], st.c[1]]; st.novaR = st.R * big; st.blast = 1; st.loose = 1; st.flash = big > 1 ? 2.0 : 1.6; }      // (big: a 5,000 coin gift's, js/v9/galaxy.js)
        else if (e.type === 'hit' && e.form === 'blackhole') st.flash = Math.max(st.flash, 0.7);
        else if (e.type === 'throw' || e.type === 'catch' || e.type === 'grab') st.flash = Math.max(st.flash, 0.3);
      }
      const nova = t - st.novaAt;
      st.loose = nova < 0.85 ? 1 : Math.max(0, 1 - (nova - 0.85) / 1.25);
      st.flash = Math.max(0, st.flash - dt * (st.flash > 1 ? 3.2 : 2.0));
      // the black hole: it draws in through the build-up and is there at the hit
      const bhTo = Q.form === 'blackhole' ? (Q.phase === 'in' && Q.p < 0.33 ? 0.35 : 1) : 0;
      st.bh = ease(st.bh, bhTo, dt, bhTo > st.bh ? 5.5 : 7);
      if (st.bh < 0.002) st.bh = 0;
      st.k = Q.k; st.heat = ease(st.heat, clamp(Q.charge + 0.5 * (m.build || 0), 0, 1), dt, 6);
      st.flip = Q.k < 0.1 || (Q.phase === 'in' && Q.from === 'none') ? (Q.dir < 0 ? -1 : 1) : ease(st.flip, Q.dir < 0 ? -1 : 1, dt, 9);            // (a twist turns it over like a coin; it never blooms half-turned)
      // it turns: its own slow turn, times what his hands and the music say; the black hole's disc races
      st.spin += dt * 0.34 * Q.spin * m.spin * (1 + 1.6 * st.bh);
      st.wob = 0.07 * Math.sin(t * 0.23);
      st.inc = clamp(INC + (Q.tilt[0] || 0) * 0.9 + 0.62 * st.bh, 0.05, 1.25); st.roll = -0.30 + (Q.tilt[1] || 0);
      const grow = Q.phase === 'in' && Q.from === 'none' ? Math.sqrt(Q.k) : Q.phase === 'out' ? Q.k : 1;
      st.R = clamp(Q.r * LOOK.size, 0.02, 0.92 * A) * (1 + 0.12 * (m.breathe || 0) + 0.05 * (m.flash || 0)) * grow;
      st.c[0] = Q.x; st.c[1] = Q.y;
      st.windK = Q.phase === 'in' && Q.from === 'none' ? ss(0.0, 0.85, Q.p) : 1;
      if (!(Q.k > 0.004)) { st.bolts.length = 0; st.flames.length = 0; return palOut; }

      const K = Q.k, R0 = st.R, cx = Q.x, cy = Q.y, bright = (0.78 + 0.34 * (m.bright || 0) + 0.5 * (m.flash || 0) + 0.8 * st.heat) * K;
      st.gain = bright;
      // ---- the light it throws on his hands
      palOut.light = [cx, cy, R0 * 3.4, (0.85 + 0.6 * (m.flash || 0) + 0.8 * st.heat + 1.5 * st.flash) * K * (1 - 0.45 * st.bh)];
      // ---- its heart: a wide glow and a flare (the framework's points, drawn after the stars)
      const core = P.core, hb = (1 - st.bh) * K;
      if (hb > 0.01) {
        F.point(cx, cy, R0 * 1.1, core[0], core[1], core[2], 0.07 * hb * (1 + 2 * st.heat + 1.5 * (m.flash || 0)), 2);
        F.point(cx, cy, R0 * 0.26, core[0], core[1], core[2], 0.5 * hb * (1 + 1.2 * st.heat), 2);
        F.point(cx, cy, R0 * (0.42 + 0.22 * (m.flash || 0) + 0.3 * st.heat), core[0], core[1], core[2], 0.6 * hb, 1);
      }
      // the supernova's flash, and what is left glowing where it went off
      if (st.flash > 0.02) F.point(cx, cy, R0 * (1.6 + 2.6 * Math.min(1.6, st.flash)), core[0], core[1], core[2], Math.min(2.6, st.flash * 1.5) * K, 2);
      // (look round 2) a violet glow round the whole disc, so it reads as one bright mass, as his tile does
      if (hb > 0.01) F.point(cx, cy, R0 * 2.3, P.haze[0], P.haze[1], P.haze[2], LOOK.halo * LOOK.level * hb * (1 + 0.6 * (m.flash || 0) + 0.4 * st.heat), 2);
      // ---- (look round 2) PLASMA tendrils: thick, smooth, branching. From his fingertips round onto its rim while his hands
      // are on it: a wide soft body, two hot strands braided down it, branches that fork again. (The flames and wisps off
      // his hands are drawn on the graphics card: draw(), FS_FLAME.)
      const bolt = P.bolt, hot2 = P.armB2, ci = Math.cos(st.inc), cr = Math.cos(st.roll), sr = Math.sin(st.roll);
      let nb = 0;
      const tw = (i, n) => Math.sin(Math.PI * i / (n - 1));
      const plasma = (x0, y0, x1, y1, seed, wide, a, curl, depth) => {
        const n = depth ? 12 : 18, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-6, nx = -dy / L, ny = dx / L, ph = seed * 1.7;
        const off = (u) => curl * L * Math.sin(Math.PI * u) * (0.55 * Math.sin(u * 5.2 + t * 2.3 + ph) + 0.30 * Math.sin(u * 11.7 - t * 3.9 + ph * 2.3) + 0.15 * Math.sin(u * 23 + t * 7.1 + ph * 0.7));
        const put = (u, k, o) => { const d = off(u) + k; o[0] = x0 + dx * u + nx * d; o[1] = y0 + dy * u + ny * d; };
        const fl = 0.8 + 0.2 * Math.sin(t * 13 + seed * 5);
        // the body: wide and soft
        F.ribbon(n, (i, o) => put(i / (n - 1), 0, o), (i) => wide * (0.55 + 0.45 * tw(i, n)), (i, o) => { o[0] = bolt[0]; o[1] = bolt[1]; o[2] = bolt[2]; o[3] = a * 0.34 * fl * (0.4 + 0.6 * tw(i, n)); });
        // two hot strands braided round its middle
        for (let k = 0; k < (depth ? 1 : 2); k++) {
          const c2 = k ? hot2 : bolt;
          F.ribbon(n, (i, o) => { const u = i / (n - 1); put(u, wide * 0.42 * Math.sin(Math.PI * u) * Math.sin(u * 9 - t * 6.5 + k * Math.PI + ph), o); }, (i) => wide * 0.30 * (0.5 + 0.5 * tw(i, n)),
            (i, o) => { o[0] = c2[0]; o[1] = c2[1]; o[2] = c2[2]; o[3] = a * (0.85 + 0.3 * k) * fl * (0.35 + 0.65 * tw(i, n)); });
        }
        // branches: off the middle, and once more off those
        if (depth < 2) {
          for (let b = 0; b < (depth ? 1 : 2); b++) {
            const u = 0.30 + 0.30 * b + 0.08 * Math.sin(t * 1.3 + seed + b), o2 = [0, 0]; put(u, 0, o2);
            const ang = Math.atan2(dy, dx) + (b % 2 ? 1 : -1) * (0.55 + 0.35 * Math.sin(seed * 3.1 + b + t * 0.8)), bl = L * (0.42 - 0.12 * depth) * (0.8 + 0.2 * Math.sin(t * 2.1 + seed * 2 + b));
            plasma(o2[0], o2[1], o2[0] + Math.cos(ang) * bl, o2[1] + Math.sin(ang) * bl, seed + 17.3 * (b + 1), wide * 0.55, a * 0.75, curl * 1.2, depth + 1);
          }
        }
      };
      // (T6 LOOK) sparks thrown off the arms: from the outer half of an arm (the stars' own spiral), flung out and along its turn
      const nAS = (st.bh < 0.5 && st.loose < 0.5 ? LOOK.armSparks : 0) * K * (0.6 + 0.8 * (m.sparkle || 0) + 0.8 * (m.flash || 0)), sgn = Q.spin < 0 ? -1 : 1;
      for (let n = 0, cnt = Math.floor(nAS) + (rnd() < nAS % 1 ? 1 : 0); n < cnt; n++) {
        const ka = Math.floor(rnd() * 4), rho = 0.45 + 0.55 * Math.sqrt(rnd()), th = WIND * Math.log(rho) * st.windK + ka * TAU * 0.25 + st.spin + (ka & 1 ? st.wob : 0) + (rnd() - 0.5) * 0.25;
        const ct = Math.cos(th), sn = Math.sin(th), dx = ct * rho * st.flip, dy = sn * rho * ci;
        const vdx = (ct * 0.55 - sn * sgn * 0.45) * st.flip, vdy = (sn * 0.55 + ct * sgn * 0.45) * ci, sp = R0 * (0.5 + 0.9 * rnd()), c2 = ka & 1 ? P.armB2 : P.armA2;
        F.spark(cx + R0 * (dx * cr - dy * sr), cy + R0 * (dx * sr + dy * cr), sp * (vdx * cr - vdy * sr), sp * (vdx * sr + vdy * cr), 0.5 + 0.7 * rnd(), 0.005 + 0.006 * rnd(), c2[0], c2[1], c2[2], rnd() < 0.2 ? 1 : 0, 1.6, 0);
      }
      st.flames.length = 0;
      for (const [id, sm] of st.hs) if (t - sm.at > 1) st.hs.delete(id);
      for (const h of hands) {
        const d = Math.hypot(h.x - cx, h.y - cy), near = ss(R0 * 3.2 + h.L, R0 * 1.3, d) * h.k * K * (1 - 0.3 * st.bh);
        // the plasma round this hand (drawn on the graphics card): always while it is up and the galaxy is out, more when near it
        if (h.k > 0.05) {
          // the flames' own frame (their size and middle) is smoothed, so the jitter of his tracked hand does not make them shimmer;
          // their outline is the hand's points as they are
          let sm = st.hs.get(h.id); if (!sm || !(fin(sm.L) && fin(sm.x) && fin(sm.y))) { sm = { L: h.L, x: h.x, y: h.y, at: t }; st.hs.set(h.id, sm); }
          sm.L = ease(sm.L, h.L, dt, 3); sm.x = ease(sm.x, h.x, dt, 12); sm.y = ease(sm.y, h.y, dt, 12); sm.at = t;
          st.flames.push({ h, sm, k: (0.55 * h.k * K + 0.45 * near) * (1 + 0.35 * (m.flash || 0) + 0.25 * (m.sparkle || 0)), out: h.x < st.face[0] ? -1 : 1 });
        }
        if (near > 0.03) {
          const tips = [8, 12, 4, 20, 16];
          for (let j = 0; j < tips.length; j++) {
            const sd = h.id * 13.7 + j * 3.1, fl = 0.5 + 0.5 * Math.sin(t * (5.3 + j) * 0.6 + sd);
            if (j > 2 && fl < 0.35) continue;                                    // thumb, index and middle always; the others come and go
            const tx = h.pts[tips[j] * 2], ty = h.pts[tips[j] * 2 + 1];
            // to the rim, round from where the fingertip points at it (so a fingertip inside it still has its tendril, along the rim)
            const a0 = Math.atan2((ty - cy) / Math.max(0.2, ci), tx - cx), an = a0 + (h.x < cx ? 1 : -1) * (0.45 + 0.35 * Math.sin(t * 0.9 + sd)) * (j % 2 ? 1 : -1);
            const ex = Math.cos(an) * R0 * 0.95, ey = Math.sin(an) * R0 * 0.95 * ci, rx = cx + ex * cr - ey * sr, ry = cy + ex * sr + ey * cr;
            if (Math.hypot(rx - tx, ry - ty) < R0 * 0.25) continue;
            const wd = (0.020 + 0.008 * (m.flash || 0)) * Math.min(1.4, Math.max(0.7, R0 / 0.25)), al = near * (0.75 + 0.35 * fl) * (0.9 + 0.6 * (m.sparkle || 0));
            plasma(tx, ty, rx, ry, sd, wd, al, 0.14, 0); nb++;
            if (rnd() < 0.10 * near) F.spark(rx, ry, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4, 0.3 + 0.3 * rnd(), 0.012, bolt[0], bolt[1], bolt[2], 1, 3, 0);
          }
        }
        // the spray: sparks off his hand, rising
        if (h.k > 0.05 && rnd() < 0.9 * K) for (let s2 = 0; s2 < 2; s2++) { const j = Math.floor(rnd() * 21), c2 = rnd() < 0.3 ? P.armA2 : rnd() < 0.5 ? P.flameB : bolt; F.spark(h.pts[j * 2] + (rnd() - 0.5) * h.L * 0.5, h.pts[j * 2 + 1], (rnd() - 0.5) * 0.12 + (h.x - cx) * 0.15, 0.12 + 0.34 * rnd(), 0.8 + 1.0 * rnd(), 0.006 + 0.008 * rnd(), c2[0], c2[1], c2[2], rnd() < 0.15 ? 1 : 0, 0.8, 0.12); }
      }
      // a touch: a spark of light where his fingertip is in it
      for (const tc of Q.touches) if (F.map) { const x = F.map.x(tc.x * F.map.asp), y = F.map.y(tc.y); F.point(x, y, R0 * 0.3, core[0], core[1], core[2], 0.8 * tc.k * K, 1); }
      // the point stream: stars from his fingertip into the disc
      if (F.c && F.c.beam && F.c.beamK > 0.05 && finArr(F.c.beam.tip, 2)) {
        const h = F.c.beam, n = 3;
        for (let i = 0; i < n; i++) { const sp = 1.6 + 1.2 * rnd(), dxx = cx - h.tip[0], dyy = cy - h.tip[1], l = Math.hypot(dxx, dyy) || 1e-6, c2 = rnd() < 0.5 ? P.armA2 : P.armB2; F.spark(h.tip[0], h.tip[1], dxx / l * sp + (rnd() - 0.5) * 0.3, dyy / l * sp + (rnd() - 0.5) * 0.3, Math.min(0.9, l / sp), 0.010 + 0.008 * rnd(), c2[0], c2[1], c2[2], rnd() < 0.2 ? 1 : 0, 0.2, 0); }
      }
      // chat's stars (Task 9 fills them): each one a bright star riding the disc
      const ex = g && g.extras;
      if (ex && ex.stars) for (const s of ex.stars.slice(0, 64)) {
        const hsh = (Math.sin((Number(s.id) || 0) * 12.9898) * 43758.5453) % 1, rr = 0.25 + 0.6 * Math.abs(hsh), an = hsh * 40 + st.spin * (1.3 - rr), x = Math.cos(an) * rr * R0, y = Math.sin(an) * rr * R0 * ci;
        const c2 = ex.tint || P.armB2, lf = clamp(s.life === undefined ? 1 : s.life, 0, 1);
        F.point(cx + x * cr - y * sr, cy + x * sr + y * cr, R0 * 0.16 * (s.size || 1), c2[0], c2[1], c2[2], 1.2 * lf * K, 1);
      }
      st.nb = nb; b2[0] = 0;
      return palOut;
    }

    // ------------------------------------------------------------------ the graphics card's part
    function draw(gl2, sU, F) {
      if ((F && F.lost) || (gl.isContextLost && gl.isContextLost())) { R = null; B = null; HM = null; WM.scene = WM.dry = false; WM.hand = 0; st.lost = true; st.reset = true; st.failed = st.failedHand = null; return; }
      if (st.failed) return;
      const Q = st.Q; if (!Q || !(Q.k > 0.004)) { st.born = false; return; }
      const b0 = root.performance ? root.performance.now() : 0;
      if (!R) { try { build(); } catch (e) { B = null; R = null; fail('build', e); return; } if (!R) return; st.lost = false; }
      const P = st.P, t = st.T, dt = clamp(fin(F.dt) ? F.dt : 1 / 30, 0.001, DT_MAX), K = Q.k, m = st.m || {};
      const inc = [Math.cos(st.inc), Math.sin(st.inc)], roll = [Math.cos(st.roll), Math.sin(st.roll)], spin = [st.spin, st.spin + TAU * 0 + st.wob];
      const hands = st.hIn, h0 = hands[0] || { x: st.c[0], y: st.c[1] }, h1 = hands[1] || h0, mag = F.c && fin(F.c.magnet) ? F.c.magnet : 0;      // (I1: the cleaned hands)
      const common = (p) => p.u('uN', N).u('uT', t).u('uR', st.R).u('uFlip', st.flip).u('uWindK', st.windK).u('uBH', st.bh).u('uMag', hands.length ? mag : 0).u('uC', st.c).u('uInc', inc).u('uRoll', roll).u('uSpin', spin);
      // ---- 1. the stars move (transform feedback)
      const src = R.src, dst = 1 - src;
      common(R.sim.use()).u('uDt', dt).u('uReset', st.reset || !st.born ? 1 : 0).u('uBlast', st.blast * st.R * 5.2).u('uLoose', st.loose).u('uStiff', Q.flying ? 0.45 : 1);
      gl.uniform2fv(R.uHand, [h0.x, h0.y, h1.x, h1.y]);
      gl.bindVertexArray(R.vao[src]); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, R.buf[dst]);
      gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, N); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      R.src = dst; st.reset = false; st.born = true; st.blast = 0;

      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND);
      const pal = (p) => p.u('uCore', P.core).u('uArmA', tint(P.armA)).u('uArmA2', P.armA2).u('uArmB', P.armB).u('uArmB2', P.armB2).u('uHaze', P.haze).u('uOuter', P.outer);
      const Rh = st.R * 0.42, flashK = Math.min(1, st.flash);
      // ---- 2. the black hole bends the Mask scene behind it
      if (st.bh > 0.02) {
        // (GALAXY T6 FIX, I2) the Mask's framebuffer is read BEFORE the copy target is made: making it binds its own
        const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING), ext = Rh * 4.4;
        if (!R.scene) { R.scene = G.target(G.W, G.H); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); }
        const x0 = clamp(Math.floor((((st.c[0] - ext) / A) * 0.5 + 0.5) * G.W) - 2, 0, G.W), x1 = clamp(Math.ceil((((st.c[0] + ext) / A) * 0.5 + 0.5) * G.W) + 2, 0, G.W);
        const y0 = clamp(Math.floor(((st.c[1] - ext) * 0.5 + 0.5) * G.H) - 2, 0, G.H), y1 = clamp(Math.ceil(((st.c[1] + ext) * 0.5 + 0.5) * G.H) + 2, 0, G.H);
        if (x1 > x0 && y1 > y0) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.scene.fbo);
          gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
          gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
          gl.disable(gl.BLEND); R.warp.use().u('uC', st.c).u('uS', sU).u('uExt', ext).u('uRh', Rh).u('uK', st.bh * K).u('uUV', [1 / A, 1]).ui('uScene', 0);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.scene.tex); gl.bindVertexArray(R.qv); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.enable(gl.BLEND);
        }
      }
      const disc = (mode) => {
        R.disc.use().u('uC', st.c).u('uInc', inc).u('uRoll', roll).u('uS', sU).u('uR', st.R).u('uFlip', st.flip).u('uExt', mode ? 1.04 : 1.32).ui('uMode', mode).u('uSpin', spin).u('uHeat', st.heat).u('uFlash', flashK)
          .u('uGain', st.gain * (1 - st.bh) * (1 - 0.85 * ss(0, 0.5, st.loose) * 0.9) * ss(0.2, 1, st.windK) * 0.72 * LOOK.gas).u('uBody', LOOK.body).u('uBloom', LOOK.bloom).u('uLevel', LOOK.level).u('uDustK', K * (1 - st.bh) * (1 - st.loose) * st.windK * 0.92).u('uAbsorb', P.absorb);
        pal(R.disc).ui('uGas0', 0).ui('uGas1', 1).ui('uDust', 2);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, R.tex['dust-0']); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.tex['gas-1']); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tex['gas-0']);
        gl.bindVertexArray(R.qv); gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      const stars = (from, count) => {
        common(R.star.use()).u('uS', sU).u('uSz', (low ? 0.0052 : 0.0024 * LOOK.starSz) * (0.55 + 1.7 * Math.min(st.R, 0.5))).u('uGain', st.gain * (low ? 1.3 : LOOK.stars) * Math.sqrt(LOOK.level)).u('uTw', 0.22 + 0.55 * (m.sparkle || 0)).u('uHeat', st.heat).u('uFlash', flashK);
        pal(R.star).u('uRingHot', P.ringHot).u('uRingCool', P.ringCool);
        gl.bindVertexArray(R.vao[R.src]); gl.drawArrays(gl.POINTS, from, count);
      };
      // ---- 3. gas, the stars behind the dust, the dust, the stars in front of it
      gl.blendFunc(gl.ONE, gl.ONE);
      if (st.bh < 0.98) disc(0);
      stars(NF, N - NF);
      if (st.bh < 0.98 && st.loose < 0.98) { gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR); disc(1); gl.blendFunc(gl.ONE, gl.ONE); }
      stars(0, NF);
      // ---- 4. the hole and its ring
      if (st.bh > 0.02) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        R.hole.use().u('uC', st.c).u('uS', sU).u('uExt', Rh * 3.6).u('uRh', Rh).u('uK', ss(0.1, 0.9, st.bh) * K).u('uT', t).u('uSq', 0.26).u('uDir', st.flip < 0 ? -1 : 1).u('uHeat', st.heat + (m.flash || 0)).u('uRoll', roll).u('uHot', P.ringHot).u('uCool', P.ringCool).ui('uRing', 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tex.ring); gl.bindVertexArray(R.qv); gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.blendFunc(gl.ONE, gl.ONE);
      }
      // ---- 5. the supernova's shock ring
      const nova = t - st.novaAt;
      if (nova >= 0 && nova < 1.5) {
        const q = nova / 1.5, e = 1 - (1 - q) * (1 - q) * (1 - q), ext = st.novaR * (0.5 + 4.6 * e) / 0.74;
        R.shock.use().u('uC', st.novaC).u('uS', sU).u('uExt', ext).u('uK', 2.6 * (1 - q) * (1 - q) * K).u('uT', t).u('uA', P.core).u('uB', P.armB2).ui('uTex', 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tex.shock); gl.bindVertexArray(R.qv); gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      // ---- 6. (look round 2) the plasma round his hands: flames, filaments, wisps rising past his head, a spray
      if (st.flames.length) {
        const fc = st.face, w = fc[2];
        R.flame.use().u('uS', sU).u('uT', t).u('uHot', Math.min(1, st.heat + 0.6 * (m.flash || 0))).u('uA', P.flameA).u('uB', P.flameB).u('uW', P.flameW)
          .u('uFace', [fc[0], fc[1] + 0.12 * w, 0.52 * w, 0.72 * w]).u('uWisp', 1 - 0.6 * st.bh).u('uGal', [st.c[0], st.c[1], st.R * 0.85]);
        gl.bindVertexArray(R.qv);
        for (const f of st.flames) {
          const h = f.h, L = Math.max(f.sm.L, 1e-3); let x0 = 9, x1 = -9, y0 = 9;
          for (let j = 0; j < 21; j++) { x0 = Math.min(x0, h.pts[j * 2]); x1 = Math.max(x1, h.pts[j * 2]); y0 = Math.min(y0, h.pts[j * 2 + 1]); }
          // (T6 LOOK) a smaller box: the licks reach about 3 hand lengths out and 4.6 up (were 5.5 and 7: curtains)
          const box = f.out < 0 ? [x0 - 3.2 * L, y0 - 0.7 * L, x1 + 1.0 * L, Math.min(1.02, h.y + 4.6 * L)] : [x0 - 1.0 * L, y0 - 0.7 * L, x1 + 3.2 * L, Math.min(1.02, h.y + 4.6 * L)];
          if (box[3] <= box[1]) continue;
          R.flame.u('uBox', box).u('uL', L).u('uK', f.k).u('uSeed', (h.id % 16) * 3.71).u('uOut', f.out).u('uHc', [f.sm.x, f.sm.y]); gl.uniform2fv(R.uJtF, h.pts);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      }
      gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, null);
      st.drawn++;
      if (root.performance) st.drawMs += (root.performance.now() - b0 - st.drawMs) * 0.05;
    }
    // ------------------------------------------------------------------ his hands (T11: dark obsidian, lit by the galaxy)
    // The framework asks drawHands() before it would draw a hand (true = drawn here): the skins are eased there, and the
    // hands are DRAWN in drawFront(), the framework's "in front" hook (api.draw), so the disc, the plasma and the sparks pass
    // behind his hands, never over them. Camera mode: his own hands are in the picture, so none is drawn. No model yet: false,
    // and the framework draws handFS (Quantum Flow's drawn obsidian hand) until it comes.
    let HM = null;             // the modelled hand on the graphics card (made at the first hand drawn; again after a lost context)
    function handsKind() { const q = QFA(); return st.cam ? 'none (camera)' : st.failed || st.failedHand ? 'drawn (the galaxy failed)' : !q ? 'framework (dark)' : q.files.hand ? 'model' : 'obsidian (drawn)'; }
    /** the modelled hand on the graphics card (once per hand file; made ahead by warm(), else at the first hand drawn) -> false: it cannot be made (latched, said once) */
    function handModel(hd, G2) {
      if (HM && HM.of === hd) return true;
      let SK, m, p, skin;
      try { SK = root.VTHandSkin; m = SK.parse(hd.meta, hd.buf); skin = SK.create(hd.meta); p = G2.program(VS_HAND, FS_OBSIDIAN); } catch (e) { HM = null; fail('hands', e); return false; }      // (M2: all of it latched)
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const fb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fb); gl.bufferData(gl.ARRAY_BUFFER, m.f32, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      const bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, m.u8, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 8, 0); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 8, 4);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const J = hd.meta.joints, tips = new Float32Array(15);
      [4, 8, 12, 16, 20].forEach((jt, i) => { for (let c = 0; c < 3; c++) tips[i * 3 + c] = J[jt * 3 + c]; });
      HM = { of: hd, p, vao, n: m.idx.length, uB: gl.getUniformLocation(p.p, 'uB'), tips, skin, tr: new Map() };
      return true;
    }
    function drawHands(X, H) {
      st.hd = null;
      if (st.cam) return true;
      if (st.failed || st.failedHand) return false;
      H = cleanHands(H, goodFrameHand, st.inDraw, fin(X.t) ? X.t : st.T, heldFrame);      // (I1) the model hand reads only finite hands too
      const q = QFA(); if (!q) return false;
      if (!q.files.asked) q.preload();
      const hd = q.files.hand;
      if (!hd || !H.length || (gl.isContextLost && gl.isContextLost())) return false;
      if (!handModel(hd, X.G)) return false;
      for (const id of HM.tr.keys()) if (!H.some((h) => h.id === id)) HM.tr.delete(id);
      const up = [];
      for (const h of H) {
        if (!(h.k > 0.01) || !h.pts) continue;
        let tr = HM.tr.get(h.id); if (!tr) { tr = HM.skin.tracker(h.side >= 0 ? 1 : -1); HM.tr.set(h.id, tr); }
        tr.update(h.pts, h.z, X.dt === undefined ? 1 / 30 : X.dt);
        if (tr.ok) up.push({ tr, k: h.k });
      }
      st.hd = up;
      return true;
    }
    // (api.draw: the framework's "in front" hook) the hands eased in drawHands(): the obsidian hands, one pass (they hide
    // each other and themselves by their own depth), lit by the galaxy (its light: palOut.light, when it is out)
    function drawFront(X) {
      const up = st.hd; st.hd = null;
      if (!HM || !up || !up.length || st.cam || st.failed || st.failedHand || (gl.isContextLost && gl.isContextLost())) return;
      const P = st.P, NH = P.hands;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const Lt = st.k > 0.004 && palOut.light ? palOut.light : null, gal = [st.c[0], st.c[1], Math.max(st.R, 0.02), Lt && fin(Lt[3]) ? Lt[3] : 0];
      HM.p.use().u('uS', X.sU).u('uZk', 0.45).u('uColA', P.armA2).u('uColB', P.armB2).u('uWhite', P.flameW).u('uGal', gal)
        .u('uTime', X.t).u('uHot', st.heat).u('uGain', LOOK.edge).uv('uTip', 3, HM.tips);
      gl.bindVertexArray(HM.vao);
      for (const { tr, k } of up) {
        HM.p.u('uSide', tr.side).u('uK', k).u('uL', tr.L); gl.uniformMatrix4fv(HM.uB, false, tr.mats);
        gl.drawElements(gl.TRIANGLES, HM.n, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE);
    }
    // camera mode (his real camera is the picture; Task 8 hosts the galaxy there): no hands drawn
    function setCamera(on) { st.cam = !!on; return st.cam; }
    // chat's tint (extras.tint) leans the main arms towards it
    function tint(c) { const g = st.g, tn = g && g.extras && g.extras.tint; return tn && tn.length === 3 ? [c[0] * 0.6 + tn[0] * 0.4, c[1] * 0.6 + tn[1] * 0.4, c[2] * 0.6 + tn[2] * 0.4] : c; }
    function stats() { return { particles: N, drawMs: st.drawMs, low, lost: st.lost, drawn: st.drawn, standIns: st.standIns.slice(), palette: st.pal, palK: st.palK, armA: st.P.armA.slice(), form: st.Q ? st.Q.form : 'none', k: st.k, bh: st.bh, tendrils: st.nb || 0, host: !st.own, music: !!(st.g && st.g.music), hands: handsKind(), cam: !!st.cam, failed: st.failed, failedHand: st.failedHand, built: !!R, warm: !!R && WM.scene && WM.hand < 0 && WM.dry, geo: { c: st.c.slice(), R: st.R, face: st.face.slice(), flames: st.flames.length } }; }

    const api = {
      palette: palOut, frame, drawAfterHands: draw, drawHands, draw: drawFront, alive, setPalette, setCamera, stats, request: own.request, warm,
      // (GALAXY LOOK R2) the stand-in hand while the model has not come: Quantum Flow's drawn obsidian hand when it is on the page
      get handFS() { const q = QFA(); return q && !st.cam ? q.shaders.FS_HD : undefined; },
    };
    root.VTFxGalaxy.last = api;
    return api;
  }

  root.VTFxGalaxy = { make, PALETTES, last: null, N_FULL, N_LOW, sim: { step: simStep, SUB_HZ, SUB_MAX, DT_MAX } };
  if (root.VTMaskHands) root.VTMaskHands.register('galaxy', make);
})(typeof globalThis !== 'undefined' ? globalThis : self);
