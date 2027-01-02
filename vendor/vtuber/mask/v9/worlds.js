// V9 BACKGROUNDS: more backgrounds for the Mask (review/V9-BACKGROUNDS-NOTES.md). The seven of mask-looks.js stay where
// they are and draw exactly as before; these are drawn by this file, over mask-looks.js's own Black (its breath of haze
// and its rings), in the same HDR scene, so the face, its bloom and its grade sit on them like on the old ones.
//   music  : 'storm' (Crimson Storm), 'neon-city' (Neon City), 'aurora' (Ember Aurora): they move with the kick, the
//            bass and the level of the music (no music = they still move: clouds churn, traffic runs, curtains ripple)
//   tech   : 'matrix' (Crimson Matrix: the countdown card's rain), 'circuit' (Crimson Circuit)
//   painted: 'shrine' (Crimson Shrine), 'hall' (Ember Hall): Cycles renders in three depth layers
//            (tools/v9/blender_bg_layers.py -> tools/v9-bg-layers.py -> mask/v9/worlds/<name>-far|mid|near|glow.webp);
//            the layers drift apart as his head moves, the fire light in them flickers, the flames are drawn here
//   face   : 'face-world' = the world of the face style that is on: Classic -> 'world-classic' (Chrome Halo),
//            Reactiv Core -> 'world-core' (Reactor), Quantum Flow -> 'world-quantum' (Cable Abyss, its own violet).
//            A new face style gets its world with VTMaskWorlds.faceWorld('matrix', name); until then the Classic one.
// Every background darkens straight behind the face (the face stays the star) and keeps the phone's text area
// (x 60-930, y 200-1436 of 1080 x 1920) calm: what is busy sits low, high or at the edges.
//
// HOW IT IS HOOKED IN: mask-live.js asks this file for a name its own list does not have; with one of the seven nothing
// here runs, compiles or loads (tests/v9-int.test.js: the graphics calls are the same as before).
//   const w = VTMaskWorlds.create(G)       nothing is made yet
//   w.prep(name, style)                    start compiling its program (in parallel where the GPU allows) and decoding
//                                          its pictures, now, not in a frame
//   w.state(name, style)                   'ready' | 'wait' (still compiling / decoding / going up) | 'fail' (it cannot
//                                          show: the page keeps the background that is on, and warns once)
//   w.hook(name, style, t)                 once a frame: null = one of mask-looks.js's; otherwise a function that
//                                          mask-looks.js calls right after its background, with what it knows of the frame
//   w.due(name, style) / w.take(...)       'face-world' after a change of face style: a new world is due (once it is
//                                          ready, and never while a face-to-face transform runs); the page burns it in
//                                          behind the scan line (js/mask-page.js) and then takes it
// The transforms' flag: window.VTFaceTfRunning (false here; the face-to-face transforms set it while one runs), or
// window.VTFaceTfPage.status().running where that page is loaded.
// Shaders: our own code. h21 is "Hash without Sine" by Dave Hoskins (MIT). Credits: review/V9-BACKGROUNDS-NOTES.md.
(function (root) {
  'use strict';
  const HERE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^/]*$/, '') + 'worlds/' : 'mask/v9/worlds/';
  const fin = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  /** a vector uniform with every number finite (a lost face or a broken frame = its default, never NaN on screen) */
  const finv = (v, d) => d.map((x, i) => fin(v && v[i], x, -1e4, 1e4));
  /** the same, into a buffer made once (no garbage every frame) */
  const finvInto = (b, v, d) => { for (let i = 0; i < d.length; i++) b[i] = fin(v && v[i], d[i], -1e4, 1e4); return b; };
  /** one that could not be made (a program refused, a picture that did not load or upload) is tried ONCE more this long after,
   *  for a blip on the network or the graphics driver; never again after that (no request storm). (hardening, Dec 3) */
  const RETRY_MS = 30000;
  const nowMs = () => (typeof performance !== 'undefined' && performance && typeof performance.now === 'function' ? performance.now() : Date.now());
  if (typeof root.VTFaceTfRunning !== 'boolean') root.VTFaceTfRunning = false;
  /** a face-to-face transform is running (Face's World never burns in over one) */
  function tfBusy() {
    if (root.VTFaceTfRunning === true) return true;
    try { const T = root.VTFaceTfPage; return !!(T && typeof T.status === 'function' && T.status().running); } catch (e) { return false; }
  }

  // ------------------------------------------------------------------------------------------------ the shaders
  const PRE = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform float uTime, uBass, uMid, uHigh, uBeat, uLevel, uAspect, uHeadR, uViz, uGain, uFlip;      // uFlip 1 = the page turns this canvas over (Mirror) and the world has words on it
  uniform vec2 uHead, uRes; uniform vec3 uCam; uniform vec4 uHole; uniform vec2 uKick[8];
  uniform float uAway;                // how far gone the performer is (the Vanish spell), 0 = there: a face that is not there keeps nothing dark
  uniform sampler2D uTex; uniform float uTexOn;
  #define P2(x) ((x) * (x))
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 x) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(x); x = x * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
  float fbm3(vec2 x) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * n2(x); x = x * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
  // a falling edge: 1 below lo, 0 above hi (smoothstep's edges always in order, lo < hi: GLSL leaves the other way undefined)
  float fall(float lo, float hi, float x) { return 1.0 - smoothstep(lo, hi, x); }
  // how hard the kicks hit right now: the recent ones, each dying away at rate per second
  float kicks(float rate) { float s = 0.0; for (int i = 0; i < 8; i++) s += uKick[i].y * exp(-uKick[i].x * rate); return s; }
  // 1 inside the phone's text area (x 60-930, y 200-1436 of 1080 x 1920), 0 a little outside it
  float safeZone(vec2 p) { vec2 d = max(vec2(-0.50, -0.50) - p, p - vec2(0.41, 0.79)); return 1.0 - smoothstep(-0.03, 0.10, max(d.x, d.y)); }
  float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
  vec3 world(vec2 p, vec2 par, vec2 hd);
  void main() {
    vec2 p = vUv * 2.0 - 1.0; p.x *= uAspect; vec2 hd = vec2(uHead.x * uAspect, uHead.y);
    vec2 par = clamp(vec2(uCam.x, uCam.y + 0.5) * 0.416, -0.5, 0.5);      // the drift of the lens, as mask-looks.js's own backgrounds take it
    vec2 f = vec2(1.0 - 2.0 * uFlip, 1.0); vec3 col = world(p * f, par * f, hd * f);
    vec2 fe = (p - hd) * vec2(1.30, 0.86);
    col *= mix(0.16 + 0.84 * max(smoothstep(0.20, 0.72, length(fe)), uAway), 0.30, uViz);      // darker straight behind the face, so the face reads
    if (uHole.w > 0.0) col *= 1.0 - uHole.w * fall(uHole.z * 0.93, uHole.z * 1.03, length(p - vec2(uHole.x * uAspect, uHole.y)));
    o = vec4(max(col * uGain, vec3(0.0)), 1.0);
  }
  `;

  // CRIMSON STORM: a storm over a dark plain. Three decks of cloud at three depths: a high veil, the main deck that
  // churns (its warp turns all the time) with bellies lit crimson by fires beyond the horizon, and low rags of scud that
  // race over the plain. Far lightning flickers in the deep clouds between the kicks; every kick lights the clouds at an
  // edge of the picture, a strong one throws a bolt down there (never behind the face). The horizon burns, far fires
  // flicker on the plain, rain falls at three depths (the near sheets only round the text area), the wet plain mirrors it.
  const STORM = `
  const vec3 CR = vec3(0.90, 0.040, 0.025), EM = vec3(1.20, 0.26, 0.05), WH = vec3(1.35, 1.12, 0.92);
  float rainL(vec2 q, float dens, float speed, float slant, float seed, float len, float wd) {
    float cx = q.x * dens + q.y * slant, ci = floor(cx), cr = h21(vec2(ci, seed));
    float ry = fract(q.y * (0.7 + 0.5 * cr) + uTime * speed * (1.0 + 0.6 * cr) + cr * 7.0);
    return step(0.42, cr) * smoothstep(1.0 - len, 1.0, ry) * fall(wd * 0.3, wd, abs(fract(cx) - 0.5));
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, hz = -0.66, calm = safeZone(p), pulse = 0.60 + 0.50 * uBass + 0.25 * uLevel;
    vec2 q = p - par * 0.85; float y = q.y - hz;
    float fl = 0.0; vec3 strike = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float age = uKick[i].x, s = uKick[i].y;
      if (age > 0.7 || s <= 0.0) continue;
      float id = h21(vec2(floor((T - age) * 30.0), 3.7)), side = id < 0.5 ? -1.0 : 1.0;
      float bx = side < 0.0 ? -0.545 : 0.47 + 0.05 * fract(id * 7.3);                                                             // at the edges of the picture, never behind him
      float env = s * exp(-age * 6.0) * (0.55 + 0.45 * step(0.45, fract(age * 17.0 + id)));      // it flickers as it dies
      fl += env * exp(-P2(q.x - bx) * 4.0);
      if (s > 0.40 && age < 0.32) {
        float yb = 0.36 + 0.22 * fract(id * 13.1);
        float xb = bx + 0.08 * (n2(vec2(q.y * 5.0, id * 40.0)) - 0.5) + 0.03 * (n2(vec2(q.y * 23.0, id * 77.0)) - 0.5);
        float d = abs(p.x - xb), on = smoothstep(yb - 0.03, yb + 0.06, q.y);      // (on the screen, not the drifting sky: it stays out of the text area)
        float xf = xb + (q.y - yb - 0.25) * 0.35 * side + 0.02 * (n2(vec2(q.y * 31.0, id * 9.0)) - 0.5);      // a fork off it
        float df = abs(p.x - xf), onf = smoothstep(yb + 0.16, yb + 0.22, q.y) * fall(yb + 0.30, yb + 0.45, q.y);
        strike += (WH * (exp(-d * d / 0.000010) * 2.2 + exp(-df * df / 0.000006) * 1.1 * onf / max(on, 0.001)) + mix(CR, EM, 0.4) * exp(-d * 40.0) * 0.30) * on * env;
      }
    }
    // between the kicks: far lightning in the deep clouds, now one side, now the other, flickering and flashing again
    float far = 0.0;
    for (int j = 0; j < 2; j++) {
      float fj = float(j), per = j == 0 ? 2.3 : 3.7, ph0 = T / per + fj * 0.37, ep = floor(ph0), ph = (ph0 - ep) * per;
      float r1 = h21(vec2(ep, 1.7 + fj)), r2 = h21(vec2(ep, 5.3 + fj));
      if (r1 < 0.30) continue;
      vec2 c = vec2((r2 < 0.5 ? -1.0 : 1.0) * (0.24 + 0.30 * fract(r2 * 7.1)), hz + 0.32 + 0.80 * fract(r1 * 3.3));
      float env = exp(-ph * 9.0) * (0.45 + 0.55 * step(0.5, fract(ph * 21.0 + r1))) + 0.7 * exp(-P2((ph - 0.20) * 28.0));
      vec2 dd = (q - c) * vec2(1.0, 1.7);
      far += env * exp(-dot(dd, dd) * 4.0) * (0.30 + 0.35 * r1);
    }
    float flash = fl + far;
    float edge = 0.45 + 0.55 * max(smoothstep(0.20, 0.56, abs(p.x)), smoothstep(0.30, 0.95, p.y)), lit = 1.0 - 0.55 * calm;
    vec3 col;
    if (y > 0.0) {
      col = vec3(0.008, 0.0020, 0.0015) + CR * 0.09 * exp(-y * 2.2) * pulse + EM * 0.06 * exp(-y * 8.0) * pulse;      // the fires beyond the horizon light the low sky
      // the high veil: far, slow, drifting the other way
      vec2 q0 = p - par * 0.35;
      float c0 = fbm3(vec2(q0.x * 1.2 - T * 0.022, q0.y * 2.1 + T * 0.006) + 0.5 * vec2(sin(T * 0.05), cos(T * 0.04)));
      float d0 = smoothstep(0.42, 0.78, c0) * smoothstep(0.15, 0.60, y);
      col += mix(CR, EM, 0.35) * 0.045 * d0 * edge * lit * pulse + WH * 0.10 * d0 * flash;
      // the main deck: it churns (its warp turns), its bellies lit crimson from below
      vec2 a = vec2(q.x * 0.95 + T * 0.035, q.y * 1.25 - T * 0.010);
      vec2 wv = vec2(fbm3(a * 0.9 + vec2(0.0, T * 0.07)), fbm3(a * 0.9 + vec2(5.2, 1.3) - vec2(T * 0.06, 0.0)));
      vec2 ca = a * 2.4 + 2.0 * wv;
      float c1 = fbm(ca), c1b = fbm(ca - vec2(0.0, 0.085)), c2 = fbm3(a * 4.6 - 1.3 * wv + 7.0 + vec2(T * 0.05, 0.0));
      float dens = smoothstep(0.42, 0.70, c1), under = smoothstep(0.40, 0.60, c1) * fall(0.50, 0.78, c2);
      float rim = clamp((c1 - c1b) * 16.0, 0.0, 1.0) * dens;                                                       // a cloud's underside: thick here, thin just below
      col += mix(CR * 0.06, EM * 0.05, c2) * under * edge * lit * pulse * (1.0 + 1.2 * smoothstep(1.0, 1.7, y));
      col *= 1.0 - 0.80 * dens * (1.0 - rim) * (1.0 - 0.5 * c2);
      col += mix(CR, EM, 0.3 + 0.5 * c2) * 0.28 * rim * edge * lit * pulse * (exp(-y * 0.8) + 0.55 * smoothstep(1.0, 1.7, y));
      col += mix(CR, EM, 0.25 + 0.40 * c2) * 0.035 * dens * (0.4 + 0.6 * c2) * edge * lit * pulse * (0.6 + 1.2 * smoothstep(0.9, 1.7, y));
      col += (WH * dens * 0.55 + EM * under * 0.35) * flash;
      // the scud: low, fast rags racing over the plain, black against the fire light
      vec2 q2 = p - par * 1.40;
      float c3 = fbm3(vec2(q2.x * 1.7 + T * 0.10, q2.y * 3.4 + 0.3 * sin(T * 0.13)) + 0.7 * wv);
      float d3 = smoothstep(0.50, 0.70, c3) * fall(0.08, 0.50, y);
      col = mix(col, vec3(0.003, 0.0009, 0.0007) + CR * 0.07 * pulse * exp(-y * 5.0) * c3 + WH * 0.12 * flash * c3, d3 * 0.92);
      col += strike;
      // hills on the horizon, a far range and a near one, black on the fire light
      if (y < 0.10) {
        float xa = p.x - par.x * 0.55, xb2 = p.x - par.x * 1.10;
        float h1 = (0.010 + 0.040 * n2(vec2(xa * 2.4 + 3.0, 1.0)) + 0.016 * n2(vec2(xa * 7.0, 2.0))) * smoothstep(0.05, 0.55, abs(xa + 0.08));
        float h2 = (0.004 + 0.030 * n2(vec2(xb2 * 1.6 + 9.0, 4.0)) + 0.010 * n2(vec2(xb2 * 9.0, 5.0))) * smoothstep(0.15, 0.70, abs(xb2 - 0.05));
        if (y < h1) col = vec3(0.005, 0.0014, 0.0011) + CR * 0.05 * pulse * exp(-(h1 - y) * 60.0) + WH * 0.05 * flash * exp(-(h1 - y) * 30.0);
        if (y < h2) col = vec3(0.002, 0.0006, 0.0005) + CR * 0.025 * pulse * exp(-(h2 - y) * 90.0);
      }
    } else {
      // the plain: wet, its puddles mirror the fire light and the flashes, rain rings on them
      float d = -y, z = 1.0 / (d + 0.025), gx = (p.x - par.x * 0.9) * z;
      float pud = smoothstep(0.48, 0.66, n2(vec2(gx * 0.55, z * 0.45)));
      float ring = pud * smoothstep(0.80, 0.97, n2(vec2(gx * 4.0, z * 3.0 + T * 2.5)));
      col = vec3(0.005, 0.0014, 0.0011) + (CR * 0.07 * pulse + EM * 0.04 * pulse * exp(-d * 30.0) + WH * flash * 0.26) * exp(-d * 6.0) * (0.25 + 0.75 * pud) + WH * ring * 0.02 * (0.5 + flash);
    }
    // the horizon burns: a lit band, and far fires on the plain that flicker
    col += EM * exp(-abs(y) * 90.0) * 0.20 * pulse * (0.70 + 0.30 * n2(vec2(q.x * 7.0 + T * 0.4, 1.0)));
    if (abs(y) < 0.03) {
      float fx = q.x * 34.0, fi = floor(fx), fr = h21(vec2(fi, 2.9));
      if (fr > 0.70) { vec2 dp = vec2((fract(fx) - 0.5) / 34.0, y + 0.002 - 0.006 * fract(fr * 9.0)); col += mix(EM, vec3(1.4, 0.7, 0.2), 0.4) * exp(-dot(dp, dp) * 1.2e5) * (0.45 + 0.35 * sin(T * (6.0 + 6.0 * fr) + fr * 40.0)) * pulse; }
    }
    // rain at three depths: fine and far everywhere, thicker and faster nearer (the near sheets only round the text area)
    vec3 rc = mix(CR * 0.06, WH * 0.30, min(flash * 2.0, 1.0)) * (0.5 + 0.8 * uLevel + 1.5 * flash);
    float rn = rainL(p - par * 0.3, 170.0, 1.5, 24.0, 9.1, 0.22, 0.32) * 0.06
             + rainL(p - par * 0.8, 70.0, 2.3, 14.0, 3.3, 0.18, 0.24) * (0.05 + 0.22 * (1.0 - calm))
             + rainL(p - par * 1.6, 24.0, 3.4, 6.0, 5.7, 0.12, 0.20) * 0.32 * (1.0 - calm);
    col += rc * rn;
    return col * 0.75;
  }`;

  // THE SHARED LIGHT (Jan 1): one haze, one lamp, one floor, one set of shafts for every world that is a real place. Such a world brings
  // three baked pictures: uTex = its light, alpha = distance;  uTex1 = normal, roughness, occlusion;  uTex2 = its two families of lamps,
  // base colour, alpha = the world's own number. It sets its haze first (HAZE = how thick, HAZE_H = how high in metres it lies,
  // SHAFT_A / SHAFT_B = from which distance on light counts as a source of shafts) and then writes only what is its own.
  // The eye is at 0, 1.65, 0; y up, z into the picture, metres; the horizon sits at HZ. rigLight() below sends the rig's lamps.
  const PLACE = `
  uniform sampler2D uTex1, uTex2; uniform float uQ; uniform vec4 uL[8], uBm[18], uPow;
  #define M_NORMAL 1.0
  #define M_ROUGH 1.0
  #define M_METAL 1.0
  #define M_AO 1.0
  #define M_BASE 1.0
  #define M_HEIGHT 1.0
  #define M_DEPTH 1.0
  #define M_REFLECT 1.0
  #define M_SHAFTS 1.0
  #define M_LIGHTS 1.0
  const float HZ = -0.45, FY = 1.5, EYE = 1.65;
  const vec3 EM = vec3(1.0, 0.235, 0.060), GO = vec3(1.0, 0.55, 0.20);
  vec2 uvOf(vec2 p) { return vec2(1.0 - abs(1.0 - abs(p.x / 1.215 + 0.5)), 0.5 - p.y / 2.16); }
  float far(float a) { return 3.0 * exp2(a * 8.06); }
  vec3 hdr(vec3 e) { return e / max(1.0 - max(e.r, max(e.g, e.b)), 0.012); }
  vec2 glow(vec2 s) { s *= s; return s / max(1.0 - s, 0.015); }
  // one lamp on one point: diffuse and a GGX highlight
  vec3 lamp(vec3 L, vec3 V, vec3 N, vec3 base, float ro, float me, vec3 c) {
    float d2 = dot(L, L); L /= sqrt(d2); float nl = max(dot(N, L), 0.0); vec3 Hv = normalize(L + V); float nh = max(dot(N, Hv), 0.0), vh = max(dot(V, Hv), 0.0), a = max(ro * ro, 0.02), a2 = a * a;
    float D = a2 / P2(nh * nh * (a2 - 1.0) + 1.0); vec3 F0 = mix(vec3(0.04), base * 2.2, me), F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
    return c * nl / (d2 + 1.0) * (base * (1.0 - me) + F * min(D, 40.0) * 0.25 / (vh * vh * (ro + 0.5) + 0.05));
  }
  // where a dot of the picture is: the lens drifts, so near things slide over far ones
  struct Spot { vec4 A, B, C; vec3 W, V; vec2 q, uv, sh; float z, down, ground, lod, sky, ao, base, ro; };
  Spot spotOf(vec2 p, vec2 par) {
    Spot s; s.lod = max(0.0, log2(1316.0 / uRes.y)); s.sh = vec2(par.x * 0.34, par.y * 0.10) * FY * M_DEPTH; s.q = p; s.down = HZ - p.y; float zf = s.down > 0.0 ? EYE * FY / s.down : 1e5;
    for (int i = 0; i < 2; i++) { s.z = min(far(textureLod(uTex, uvOf(s.q), s.lod).a), zf * 1.04); s.q = p + s.sh / s.z; }
    s.uv = uvOf(s.q); s.A = textureLod(uTex, s.uv, s.lod); s.B = textureLod(uTex1, s.uv, s.lod); s.C = textureLod(uTex2, s.uv, s.lod);
    s.z = far(s.A.a); s.down = HZ - s.q.y; zf = s.down > 0.0 ? EYE * FY / s.down : 1e5;
    s.ground = s.down > 0.0 ? 1.0 - smoothstep(0.06, 0.13, abs(s.z / zf - 1.0)) : 0.0; if (s.ground > 0.5) s.z = zf;
    s.W = vec3(s.q.x * s.z / FY, EYE + (s.q.y - HZ) * s.z / FY, s.z); s.V = normalize(vec3(-s.q.x, HZ - s.q.y, -FY));
    s.sky = smoothstep(560.0, 700.0, s.z); s.ao = mix(1.0, s.B.a, M_AO); s.base = mix(0.30, s.C.b * s.C.b, M_BASE); s.ro = mix(0.5, s.B.b, M_ROUGH);
    return s;
  }
  // the haze: thin high up, thick low down, drifting (the two numbers of drift); what is left of a point through it, and the rig's own light in it
  vec2 drift(vec2 p, float T) { return vec2(n2(p * vec2(2.3, 4.6) + vec2(T * 0.045, -T * 0.020)), n2(p * vec2(1.1, 2.6) + vec2(-T * 0.075, T * 0.018) + 7.0)); }
  float clearOf(Spot s, vec2 w) {
    float dy = (s.W.y - EYE) / HAZE_H, thick = abs(dy) < 0.01 ? 0.91 : 0.91 * (1.0 - exp(-dy)) / dy, od = HAZE * s.z * thick * (0.55 + 0.55 * w.x + 0.35 * w.y) * M_DEPTH;
    return exp(-min(od, 9.0) * (1.0 - 0.35 * s.sky));
  }
  vec3 rigAir(vec2 p) { return (uL[1].rgb * exp(-P2(p.x + 0.48) * 9.0) + uL[3].rgb * exp(-P2(p.x - 0.48) * 9.0)) * 0.0030 + uL[5].rgb * 0.0013 * (1.0 - p.x) + uL[7].rgb * 0.0013 * (1.0 + p.x); }
  // the fires and the washes of the rig on a point
  vec3 rigOn(Spot s, vec3 N, vec3 b, float ro, float me, float fire) { vec3 l = vec3(0.0); for (int i = 0; i < (uQ > 0.5 ? 4 : 2); i++) { if (dot(uL[i * 2 + 1].rgb, vec3(1.0)) <= 0.0) continue; l += lamp(uL[i * 2].xyz - s.W, s.V, N, b, ro, me, uL[i * 2 + 1].rgb * (i < 2 ? fire : 1.0)); } return l; }
  // a standing surface's normal; and the soft one its mirror uses: where the relief is finer than a dot of the screen the mirror reads its
  // average (w = how much the dots disagree), and turns rougher by as much: no crawling sparks
  vec3 wallN(Spot s) { vec2 n = (s.B.rg * 2.0 - 1.0) * M_NORMAL; return normalize(vec3(n, -sqrt(max(0.02, 1.0 - dot(n, n))))); }
  vec4 softN(Spot s, vec3 N) { vec2 bl = (textureLod(uTex1, s.uv, s.lod + 2.2).rg * 2.0 - 1.0) * M_NORMAL; float dis = min(1.0, dot(bl - N.xy, bl - N.xy) * 9.0); return vec4(normalize(vec3(mix(N.xy, bl, 0.45 + 0.55 * dis), -sqrt(max(0.05, 1.0 - dot(bl, bl))))), dis); }
  // the floor as a mirror: the picture above it, stretched by roughness (lampA, lampB = the light of the world's two families of lamps now)
  vec3 mirrorOf(vec2 m, float rr, float ld, vec3 lampA, vec3 lampB) {
    float st = 0.006 + 0.20 * rr * rr + 0.05 * rr, sum = 0.0; vec3 R = vec3(0.0); int n = uQ > 0.5 ? 2 : 1;
    for (int i = -n; i <= n; i++) { float k = float(i) / float(n), w = 1.0 - 0.75 * k * k; vec2 u = uvOf(vec2(m.x, min(m.y + k * st * 2.0, HZ - 0.012))); vec2 s = glow(textureLod(uTex2, u, ld).rg); R += w * (hdr(textureLod(uTex, u, ld).rgb) + lampA * s.x + lampB * s.y); sum += w; }
    return R / sum;
  }
  // the rig on a floor: a pool where each beam lands (lit), the beam itself upside down in it (R), and the fires, long and broken
  void rigFloor(vec2 g, vec2 m, vec3 b, float rr, float F, float w1, inout vec3 lit, inout vec3 R) {
    for (int i = 0; i < (uQ > 0.5 ? 6 : 3); i++) {
      vec4 a = uBm[i * 3], c = uBm[i * 3 + 1], e = uBm[i * 3 + 2]; if (c.a < 0.01) continue;
      vec2 d = (g - a.xy) / a.z; float pool = exp(-dot(d, d) * 1.3) + 0.25 * exp(-length(d) * 1.6);
      vec2 u = e.zw - e.xy, r = m - e.xy; float l2 = dot(u, u), k = dot(r, u) / l2, x = (r.x * u.y - r.y * u.x) / sqrt(l2) / (0.030 + 0.10 * k + 0.10 * rr);
      lit += c.rgb * pool * (b * 9.0 + 0.10 * F + 0.05) * (0.7 + 0.6 * w1); R += c.rgb * exp(-x * x * 1.6) * smoothstep(-0.02, 0.05, k) * exp(-max(k, 0.0) * 1.7) * 1.1;
    }
    for (int i = 0; i < 2; i++) { if (uL[i * 2 + 1].r <= 0.0) continue; vec3 l = uL[i * 2].xyz; float x0 = l.x / l.z * FY, y0 = HZ - EYE * FY / l.z, dx = (m.x - x0) / (0.045 + 0.10 * rr), dyy = y0 - m.y; R += EM * uL[i * 2 + 1].r * 0.030 * exp(-dx * dx) * smoothstep(-0.02, 0.03, dyy) * exp(-max(dyy, 0.0) * 1.8) * (0.55 + 0.9 * n2(vec2(m.x * 30.0, m.y * 14.0 + uTime * 6.0))); }
  }
  // the shafts: what shines far off, marched toward one bright place (to = the way there), stopped by the world's shapes and the performer's head, combed by ray
  vec3 shafts(vec2 p, vec2 hd, vec2 to, float ground, float T) {
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.0 * floor(fract(T * 2.0) * 16.0), vec2(0.06711056, 0.00583715)))), w = 1.0; vec3 s = vec3(0.0);
    for (int i = 0; i < 7; i++) {
      vec2 a = p + to * ((float(i) + 0.5 + (j - 0.5) * 0.45) / 7.0) * 0.94, e = (a - hd) / (vec2(0.80, 1.06) * max(uHeadR, 0.05)); vec4 c = textureLod(uTex, uvOf(a), 4.3);
      s += w * min(hdr(c.rgb), vec3(1.6)) * smoothstep(SHAFT_A, SHAFT_B, c.a) * smoothstep(HZ - 0.02, HZ + 0.03, a.y) * mix(smoothstep(0.75, 1.15, length(e)), 1.0, max(uAway, uViz)); w *= 0.90;
    }
    float an = to.x / (abs(to.y) + abs(to.x) + 0.02), ray = n2(vec2(an * 13.0 + T * 0.05, T * 0.09)) * 0.6 + n2(vec2(an * 31.0 - T * 0.07, 4.0)) * 0.4;
    return s / 7.0 * (1.0 - 0.93 * ground) * exp(-dot(to, to) * 0.42) * mix(1.0, 0.16 + 5.5 * ray * ray * ray, smoothstep(0.10, 0.45, length(to)));
  }`;
  /** THE SHARED LIGHT: what the rig is doing this frame, as lamps for the stone and the floor of a world (js/v9/light-show.js; none = a quiet place) */
  function rigLight(world) {
    const L = new Float32Array(32), B = new Float32Array(72), W = new Float32Array(4), top = [], EYE = 1.65, FY = 1.5, HZ = -0.45;
    return (P, x, e, t, flip) => {      // flip: the world is drawn turned over (Mirror), so a lamp on our left lights its right side
      const m = flip ? -1 : 1;
      L.fill(0); B.fill(0); W.fill(0); top.length = 0;
      const S = root.RVLightShow, r = S && S.seen ? S.seen(world) : null, d = r && r.data, st = r ? r.stride : 16;
      L.set([-2.15, 2.0, 6.35, 0], 0); L.set([2.15, 2.0, 6.35, 0], 8); L.set([-4.4, 7.5, 9.5, 0], 16); L.set([4.4, 7.5, 9.5, 0], 24);
      if (d) for (let i = 0; i < r.n; i++) {
        const k = i * st, kind = d[k + 6];
        if (kind === 4) { const j = d[k] * m < 0 ? 4 : 12, b = d[k + 8] * (0.85 + 0.15 * Math.sin(t * 31 + j) + 0.12 * Math.sin(t * 17.3 + j * 2)) * 26; L[j] += b; L[j + 1] += b * 0.27; L[j + 2] += b * 0.055; W[0] = Math.max(W[0], d[k + 8]); }
        else if (kind === 0) {
          const j = d[k] * m < 0 ? 20 : 28; L[j] += d[k + 8] * 5.5; L[j + 1] += d[k + 9] * 5.5; L[j + 2] += d[k + 10] * 5.5;
          if (d[k + 15] > 0) top.push(k);
        }
      }
      const lum = (k) => d[k + 8] + d[k + 9] + d[k + 10];
      if (top.length > 6) top.sort((a, b) => lum(b) - lum(a));
      const cut = top.length > 6 ? lum(top[6]) : 0;      // the seventh is dark, so none pops in or out
      for (let i = 0; i < Math.min(6, top.length); i++) {
        const k = top[i], j = i * 12, z1 = d[k + 14], z0 = d[k + 15], g = Math.min(1, Math.max(0, (lum(k) - cut) / (0.2 * lum(k) + 1e-4)));
        B[j] = m * d[k + 2] * z1 / FY; B[j + 1] = z1; B[j + 2] = Math.max(0.5, d[k + 5] * z1 / FY * 1.25);
        B[j + 4] = d[k + 8] * g; B[j + 5] = d[k + 9] * g; B[j + 6] = d[k + 10] * g; B[j + 7] = g;
        B[j + 8] = m * d[k + 2]; B[j + 9] = d[k + 3]; B[j + 10] = m * d[k]; B[j + 11] = 2 * (HZ - EYE * FY / z0) - d[k + 1];
      }
      if (r && r.fade < 1) { for (let k = 0; k < 4; k++) { for (let c = 4; c < 7; c++) L[k * 8 + c] *= r.fade; W[k] *= r.fade; } for (let k = 0; k < 6; k++) for (let c = 4; c < 7; c++) B[k * 12 + c] *= r.fade; }      // BACK LIGHTS: fades with them
      P.uv('uL', 4, L).uv('uBm', 4, B).u('uPow', W).u('uQ', S && S.quality && S.quality() !== 'high' ? 0 : 1);
    };
  }

  /** the waves a world sends out on the kicks: at most one in WAVE_GAP seconds, so no spot of it ever rises more than three times a second */
  const WAVE_GAP = 0.36;
  function waves() {
    const out = new Float32Array(8), at = new Float64Array(4), power = new Float32Array(4); let n = 0, last = -1e9, seen = -1e9, clock = 0;
    const clear = () => { at.fill(-1e9); power.fill(0); n = 0; last = seen = -1e9; }; clear();
    return (kick, t) => {
      if (t < clock - 0.25) clear(); clock = t;
      for (let j = 0; j < 8; j++) {      // the new kicks, oldest first
        let born = 1e9, k = -1; for (let i = 0; i < 8; i++) { const b = t - kick[i * 2]; if (kick[i * 2 + 1] > 0.25 && kick[i * 2] >= 0 && kick[i * 2] < 3 && b > seen + 0.05 && b < born) { born = b; k = i; } }
        if (k < 0) break; seen = born; if (born - last < WAVE_GAP) continue;
        last = born; at[n & 3] = born; power[n & 3] = Math.min(1, kick[k * 2 + 1]); n++;
      }
      for (let i = 0; i < 4; i++) { out[i * 2] = Math.min(99, Math.max(0, t - at[i])); out[i * 2 + 1] = power[i]; }
      return out;
    };
  }
  /** a place with its rig light and its waves */
  function placeLight(world) { const rig = rigLight(world), wave = waves(); return (P, x, e, t, flip) => { rig(P, x, e, t, flip); P.uv('uWave', 2, wave(e.kick, t)); }; }

  // NEON CITY AT NIGHT, the real place (Dec 31): a wet plaza in front of a street canyon, modelled and path traced by us
  // (three pictures, neon-*.webp: light and distance; shape = normal, roughness, occlusion; glow = pink signs, cyan signs,
  // base colour, window number / puddle height / metal). Here the light is alive: the signs, the windows and the ember at
  // the end of the street follow the song, the fire and the rig light the stone, the haze thickens with distance and low
  // down, shafts break on the towers and on the performer, and the wet floor mirrors all of it as rough as it really is.
  const CITY = `
  #define HAZE 0.0095
  #define HAZE_H 17.0
  #define SHAFT_A 0.66
  #define SHAFT_B 0.90
` + PLACE + `
  const vec3 PK = vec3(1.0, 0.040, 0.17), CY = vec3(0.05, 0.50, 1.0);
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, kick = clamp(0.75 * uBeat + 0.5 * uBass, 0.0, 1.4); Spot S = spotOf(p, par);
    vec4 B = S.B, C = S.C; vec3 W = S.W, V = S.V; vec2 q = S.q; float z = S.z, lod = S.lod, sky = S.sky, ao = S.ao, base = S.base, ro = S.ro, ground = S.ground;
    // the haze: thin high up, thick in the street, drifting; it holds the light of the ember, of the signs beside it, of the rig
    vec3 sPink = PK * (0.62 + 0.75 * kick), sCyan = CY * (0.62 + 0.55 * uMid + 0.55 * kick), ember = EM * (0.75 + 0.55 * uBass + 0.35 * uLevel) + GO * uPow.x * 0.25;
    vec2 cd = (p - vec2(0.0, HZ + 0.10)) * vec2(1.15, 0.62); float c2 = dot(cd, cd), core = exp(-c2 * 9.0) * 0.42 + exp(-sqrt(c2) * 3.4) * 0.22, hot = exp(-c2 * 34.0) * (0.8 + 0.4 * kick) * (1.0 - 0.6 * ground);
    vec2 w = drift(p, T), near = glow(textureLod(uTex2, S.uv, 5.6).rg);
    vec3 air = ember * core * 0.50 + vec3(1.0, 0.46, 0.17) * hot * 1.3 + mix(vec3(0.024, 0.013, 0.026), vec3(0.040, 0.046, 0.150), smoothstep(HZ + 0.10, HZ + 1.05, p.y)) + (sPink * near.x + sCyan * near.y) * 0.13 + rigAir(p);
    float clear = clearOf(S, w);
    vec3 col;
    if (ground < 0.5) {
      // the city: its own light (some windows sleep and wake, some are the song's meter), the signs, and what the fire and the rig throw on it
      vec2 s = glow(C.rg); float id = C.a, win = step(0.012, id) * step(id, 0.93), h = h21(vec2(floor(id * 42.5 + 0.5), 7.0)), on = 1.0;
      if (win > 0.5) on = h > 0.62 ? 0.25 + 1.15 * smoothstep(fract(h * 23.0) - 0.12, fract(h * 23.0) + 0.05, 0.12 + (h > 0.80 ? uBass : uMid)) : 0.80 + 0.20 * sin(T * (0.3 + h) + id * 90.0) * step(0.5, h);
      float buzz = 0.90 + 0.10 * step(0.12, n2(vec2(T * 9.0, floor(W.x) * 3.0)));
      col = hdr(S.A.rgb) * mix(on, 1.0, sky) * (0.80 + 0.20 * ao) * mix(0.95, 1.0, max(win, sky)) + (sPink * s.x * buzz + sCyan * s.y);
      if (z > 21.6 && z < 24.6 && W.x > 6.0 && W.y > 18.7 && W.y < 25.3 && s.y > 1.0) {      // the big screen: the song's own bars, on lamps you can count
        vec2 g = vec2(W.x - 6.05, W.y - 18.75) * vec2(3.2, 6.0), f = fract(g) - 0.5; float bar = floor(g.x), v = 0.18 + 0.75 * mix(uBass, uHigh, bar / 16.0) * (0.55 + 0.45 * n2(vec2(bar * 1.7, T * 5.0)));
        float lvl = g.y / 39.0; col = (mix(sPink, GO, smoothstep(0.1, 0.8, lvl)) * fall(v - 0.02, v + 0.02, lvl) * 2.4 + sCyan * 0.05) * fall(0.3, 0.5, max(abs(f.x) * 1.05, abs(f.y)));
      }
      if (sky > 0.0) { vec2 k = vec2(p.x - S.sh.x * 0.02, p.y) * vec2(1.5, 3.6) + vec2(T * 0.010, 0.0); float cl = smoothstep(0.40, 0.78, fbm(k + 0.8 * n2(k * 0.7 + 3.0))); col += sky * cl * (ember * 0.16 * exp(-max(p.y - HZ, 0.0) * 1.15) + vec3(0.020, 0.013, 0.034)); }      // low cloud over the city, lit from below
      if (sky < 0.5 && win < 0.5) {
        vec3 N = wallN(S), b = vec3(base) * vec3(1.0, 0.96, 0.92); float me = step(0.96, id) * M_METAL;
        col += rigOn(S, N, b, ro, me, 1.0) * ao * 2.2 * M_LIGHTS;
        // what the wall mirrors: the street across from it (its windows and signs), sharp on metal and glazed tile, a soft sheen on rough stone
        vec4 sn = softN(S, N); vec3 Nm = sn.xyz; float rm = min(1.0, ro + sn.w * 0.6);
        vec3 r = reflect(-V, Nm); vec2 k = uvOf(vec2(r.x * 0.62 - q.x * 0.35, clamp(HZ + 0.42 + r.y * 0.95, HZ + 0.02, 1.0))); float lr = 1.5 + rm * 5.0; vec2 es = glow(textureLod(uTex2, k, lr).rg);
        vec3 f0 = mix(vec3(0.05), b * 2.2, me), fr = f0 + (1.0 - f0) * pow(1.0 - max(dot(Nm, V), 0.0), 5.0) * (1.0 - 0.80 * rm);
        col += (min(hdr(textureLod(uTex, k, lr).rgb), vec3(3.0)) + sPink * es.x + sCyan * es.y + ember * 0.10 * max(0.0, 0.4 - r.y)) * fr * ao * (1.25 - 0.5 * rm) * M_REFLECT;
      }
    } else {
      // the floor: slabs, joints, grit; water stands where it is low, flat and mirror-smooth, rings on it when the bass hits
      float height = mix(0.62, C.a, M_HEIGHT), wet = fall(0.475, 0.545, height), damp = fall(0.50, 0.72, height), rr = mix(mix(ro, ro * 0.72, damp), 0.035, wet);
      vec2 t = (B.rg * 2.0 - 1.0) * M_NORMAL * (1.0 - wet), g = W.xz; float rp = length(fract(g * 0.55 + 0.5 * floor(g.yx * 0.55)) - 0.5);
      t += wet * 0.016 * (vec2(n2(g * 3.1 + vec2(T * 0.7, 0.0)), n2(g * 3.1 + vec2(5.0, T * 0.6))) - 0.5) * (1.0 + 2.0 * uBass) + wet * 0.02 * sin(rp * 60.0 - T * 9.0) * exp(-rp * 7.0) * uBass;
      vec2 m = q + t * vec2(0.16, 0.34) * (0.35 + S.down); float cv = V.y, F = mix(0.045 + 0.955 * pow(1.0 - cv, 5.0), 1.0, 0.10) * mix(1.45, 0.05, smoothstep(0.03, 0.72, rr));
      vec3 R = mirrorOf(m, rr, lod + rr * 7.0, sPink, sCyan);
      float zr = far(textureLod(uTex, uvOf(vec2(m.x, 2.0 * HZ - m.y)), 2.0).a), cr = exp(-0.0095 * zr * 0.75 * M_DEPTH);
      vec2 mc = (vec2(m.x, 2.0 * HZ - m.y) - vec2(0.0, HZ + 0.10)) * vec2(1.15, 0.62); float mc2 = dot(mc, mc); R = R * cr + ember * (exp(-mc2 * 30.0) * 2.0 + exp(-mc2 * 7.0) * 0.45 + exp(-sqrt(mc2) * 2.9) * 0.22) * 0.17 * (1.0 - cr) * (0.45 + 1.0 * n2(vec2(m.x * 24.0, m.y * 7.0)));
      vec3 N = normalize(vec3(t.x * 0.8, 1.0, t.y * 0.8)), irr = hdr(textureLod(uTex, uvOf(vec2(q.x, min(q.y, HZ - 0.15))), 6.5).rgb) * 0.55 + ember * 0.05; vec3 b = vec3(base) * vec3(1.0, 0.95, 0.90) * mix(1.0, 0.45, damp);
      vec3 lit = rigOn(S, N, b, max(rr, 0.12), 0.0, 0.42); rigFloor(g, m, b, rr, F, w.x, lit, R);      // the rig's fires, pools and beams, upright and in the wet
      col = irr * b * ao + lit * ao * M_LIGHTS + R * F * mix(0.75, 1.0, ao) * M_REFLECT;
    }
    // cars far down the street
    if (abs(p.x) < 0.22 && p.y < HZ + 0.02 && p.y > HZ - 0.17) for (int i = 0; i < 6; i++) {
      float fi = float(i), dir = mod(fi, 2.0) * 2.0 - 1.0, k = fract(fi * 0.391 + T * (0.030 + 0.006 * fi)), zc = dir > 0.0 ? mix(170.0, 27.0, k) : mix(27.0, 170.0, k); if (zc > z * 1.02 && ground < 0.5) continue;
      vec2 c = vec2(-dir * 1.9 + S.sh.x / FY, -1.0) / zc * FY + vec2(0.0, HZ), d = p - c; float s = 0.62 / zc * FY, r = 0.16 / zc * FY + 0.0011; d.x = abs(d.x) - s;
      vec3 l = (dir > 0.0 ? vec3(1.0, 0.82, 0.60) * 2.6 : vec3(1.0, 0.05, 0.02) * 1.9) * exp(-zc * 0.012) * smoothstep(0.0, 0.08, k) * fall(0.92, 1.0, k);
      col += l * (exp(-dot(d, d) / (r * r)) + 0.10 * exp(-length(d) / (r * 3.0)) + 0.16 * exp(-d.x * d.x / (r * r * 1.5)) * step(d.y, 0.0) * exp(d.y * 22.0));
    }
    col = col * clear + air * (1.0 - clear);
    // the shafts: light from the end of the street and from every sign, marched toward the ember, stopped by towers, the bridge and the performer's head
    if (uQ > 0.5 && M_SHAFTS > 0.5) col += shafts(p, hd, vec2(0.0, HZ + 0.17) - p, ground, T) * mix(ember, vec3(1.0, 0.42, 0.14), 0.4) * (1.5 + 1.0 * kick) * (0.65 + 0.7 * w.x);
    return col * 0.95;
  }`;

  // the city as it was (flat, no pictures): while the place loads, and when it cannot be had
  const CITY_PLAIN = `
  const vec3 CR = vec3(1.0, 0.045, 0.03), AM = vec3(1.30, 0.42, 0.06), GO = vec3(1.35, 0.80, 0.28), CH = vec3(1.10, 1.02, 0.95), HZ = vec3(0.060, 0.016, 0.010);
  // one row of towers at q: hit (x), its roof (y), across the tower 0..1 (z), its random (w); lit = its lights
  vec4 tower(vec2 q, float sc, float hz, float L, out vec3 lit) {
    float bx = q.x * sc + L * 7.3, bi = floor(bx), bf = fract(bx), r1 = h21(vec2(bi, 1.7 + L)), r2 = h21(vec2(bi, 4.3 + L)), r3 = h21(vec2(bi, 8.9 + L));
    float cxp = (bi + 0.5 - L * 7.3) / sc, side = smoothstep(0.08, 0.50, abs(cxp));
    float top = L < 0.5 ? hz + 0.03 + 0.07 * r1 + 0.05 * side
              : L < 1.5 ? hz + 0.04 + 0.13 * r1 + 0.12 * side
              : L < 2.5 ? hz - 0.08 + 0.08 * r1 + 0.55 * side * (0.55 + 0.45 * r2)
              : (side > 0.55 ? hz + 0.55 + 0.75 * r2 : hz - 1.0);
    float w0 = 0.06 + 0.10 * r3, w1 = 0.94 - 0.08 * r2;
    lit = vec3(0.0);
    if (q.y > top || bf < w0 || bf > w1) return vec4(0.0);
    float u = (bf - w0) / (w1 - w0), fh = L < 0.5 ? 2.4 : L < 1.5 ? 3.6 : L < 2.5 ? 7.0 : 13.0, cols = L < 0.5 ? 3.0 : L < 1.5 ? 5.0 : L < 2.5 ? 8.0 : 14.0;
    vec2 wg = vec2(u * cols, (q.y - hz + 0.4) * sc * fh), wi = floor(wg), wf = fract(wg);
    float win = step(0.24, wf.x) * step(wf.x, 0.76) * step(0.30, wf.y) * step(wf.y, 0.72) * (0.55 + 0.45 * h21(wi * 1.3 + bi)), rnd = h21(wi + vec2(bi * 7.0, L * 13.0));
    float floors = max((top - hz + 0.4) * sc * fh, 1.0), lev = (wi.y + 0.5) / floors;
    float band = r2 < 0.33 ? uBass : r2 < 0.66 ? uMid : uHigh, eq = (L > 0.5 && L < 2.5 && r1 > 0.74) ? smoothstep(lev - 0.05, lev, 0.10 + 0.95 * band) : 0.0;
    float on = max(step(0.80 - 0.06 * L, rnd) * (0.6 + 0.4 * step(0.5, fract(uTime * 0.05 + rnd * 9.0))), eq * step(0.30, rnd));
    lit = (eq > 0.0 ? mix(CR, AM, step(0.5, rnd)) : mix(AM, GO, step(0.72, rnd))) * win * on;
    float ex = min(u, 1.0 - u) * (w1 - w0) / sc;
    float neon = (r1 > 0.55 && r1 < 0.74) ? exp(-ex * 900.0) * smoothstep(min(top - 0.25 * (1.0 - r3), top - 0.011), top - 0.01, q.y) : 0.0;
    float rim = exp(-(top - q.y) * 300.0) * step(0.5, r3);
    float buzz = step(0.08, fract(uTime * 1.7 + r2 * 5.0)) * (r3 > 0.85 ? step(0.25, h21(vec2(floor(uTime * 14.0), r2 * 78.0))) : 1.0);
    lit += CR * neon * (0.9 + 1.4 * uBeat + 0.8 * uBass) * (0.7 + 0.3 * buzz) + mix(CR, AM, 0.5) * rim * 0.5;
    if (L > 2.5) {                                                                                   // the near towers carry tall signs
      float su = r2 < 0.5 ? u - 0.10 : 0.90 - u, sy = top - q.y;
      float strip = step(0.0, su) * step(su, 0.10) * smoothstep(0.08, 0.10, sy) * fall(0.55 + 0.4 * r1, 0.58 + 0.4 * r1, sy);
      float blk = step(0.18, fract(sy * 14.0)), fk = step(0.06, h21(vec2(floor(sy * 14.0), floor(uTime * 9.0) + bi)));
      vec3 sc2 = r3 < 0.4 ? CR : r3 < 0.8 ? AM : CH * 0.8;
      lit += sc2 * strip * blk * mix(1.0, fk, step(0.6, r1)) * (1.1 + 0.8 * uBeat);
    }
    return vec4(1.0, top, u, r1);
  }
  vec3 city(vec2 p, vec2 par, float hz, float calm, float pulse, bool full) {
    float T = uTime;
    vec2 qs = p - par * 0.9; float ys = qs.y - hz;
    vec3 col = vec3(0.006, 0.0018, 0.0014) + (CR * 0.09 + AM * 0.04) * exp(-max(ys, 0.0) * 3.0) * pulse;       // the city's glow on the low sky
    float sm = 0.5;
    if (full) {
      sm = fbm3(vec2(qs.x * 1.5 + T * 0.012, qs.y * 2.6 - T * 0.008));
      col += mix(CR, AM, 0.30) * smoothstep(0.42, 0.80, sm) * 0.08 * exp(-max(ys, 0.0) * 1.4) * pulse;      // smog lit from below
      for (int i = 0; i < 2; i++) {
        float fi = float(i), sx = i == 0 ? -0.40 : 0.46, ang = (i == 0 ? 0.32 : -0.26) + 0.20 * sin(T * (0.11 + 0.04 * fi) + fi * 2.0);
        vec2 d = qs - vec2(sx, hz + 0.05), dir = vec2(sin(ang), cos(ang)); float al = dot(d, dir), ac = abs(d.x * dir.y - d.y * dir.x), wd = 0.010 + 0.07 * max(al, 0.0);
        col += GO * exp(-P2(ac / wd)) * smoothstep(0.0, 0.15, al) * exp(-al * 0.8) * 0.045 * (0.7 + 0.5 * uMid);
      }
    }
    vec3 lit; vec4 b;
    b = tower(p - par * 0.30, 22.0, hz, 0.0, lit);
    if (b.x > 0.0) col = mix(vec3(0.010, 0.0030, 0.0024) + lit * 0.05, HZ * pulse * 0.9, 0.55);          // far: grey in the smog
    else col += (CR * 0.05 + AM * 0.02) * exp(-max(ys - 0.05, 0.0) * 6.0) * pulse;                       // the glow of the city beyond, just over the far roofs
    b = tower(p - par * 0.55, 12.0, hz, 1.0, lit);
    if (b.x > 0.0) col = mix(vec3(0.008, 0.0024, 0.0019) + lit * 0.09 * mix(1.0, 0.55, calm), HZ * pulse * 0.5, 0.22);
    col += HZ * pulse * (0.3 + 0.7 * sm) * exp(-max(ys, 0.0) * 2.2) * 0.80;                              // the smog between, thick low down
    b = tower(p - par * 0.95, 6.0, hz, 2.0, lit);
    if (b.x > 0.0) col = mix(vec3(0.004, 0.0012, 0.0010) + lit * 0.15 * mix(1.0, 0.50, calm), HZ * pulse * 0.5, 0.15 * exp(-max(ys, 0.0) * 3.0));
    col += HZ * pulse * (0.3 + 0.7 * sm) * exp(-max(ys, 0.0) * 4.0) * 0.30;
    b = tower(p - par * 1.50, 2.6, hz, 3.0, lit);
    if (b.x > 0.0) col = vec3(0.0025, 0.0008, 0.0006) + lit * 0.20 * mix(1.0, 0.45, calm);
    return col;
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, hz = -0.60, pulse = 0.65 + 0.50 * uBass + 0.20 * uBeat, calm = safeZone(p), sy = hz - 0.17;
    if (p.y >= sy) return city(p, par, hz, calm, pulse, true) * 0.95;
    float d = sy - p.y, z = 1.0 / (d + 0.012);
    float rip = 0.006 * (n2(vec2(p.x * 9.0, d * 30.0 - T * 1.2)) - 0.5) + 0.002 * sin(d * 160.0 + T * 3.0);
    vec3 col = city(vec2(p.x + rip, sy + d * 0.16), par, hz, 0.0, pulse, false) * (0.20 + 0.25 * smoothstep(0.40, 0.75, n2(vec2(p.x * 70.0, d * 3.0))));      // the city in the wet street: long streaks down from each light
    col += vec3(0.004, 0.0012, 0.0010) + (CR * 0.05 + AM * 0.03) * exp(-d * 5.0) * pulse;
    float gx = (p.x - par.x * 1.2) * z * 0.25;
    for (int l = 0; l < 4; l++) {
      float fl = float(l), lx = -0.45 + 0.30 * fl, dir = l < 2 ? 1.0 : -1.0;
      float tr = exp(-P2((gx - lx) / (0.030 + 0.006 * fl)));
      float knot = 0.30 + 0.70 * pow(fract(z * 0.08 * (1.0 + 0.2 * fl) + T * (0.55 + 0.12 * fl) * dir + fl * 0.37), 6.0);
      col += (dir > 0.0 ? CR * 1.3 : vec3(1.30, 0.95, 0.62)) * tr * knot * (0.10 + 0.20 * exp(-d * 2.0)) * smoothstep(0.0, 0.02, d);
    }
    col += mix(CR, AM, 0.5) * exp(-d * 120.0) * 0.10 * pulse;
    return col * 0.95;
  }`;

  // EMBER AURORA, the real place (Jan 1): a frozen lake between snow-laden pines under real mountains, modelled and path
  // traced by us (three pictures, aurora-*.webp: dusk light and distance; normal, roughness, occlusion; the land as the left
  // half and as the right half of the sky light it, base colour, alpha = on the ice how much open sky it mirrors). The
  // curtains are alive: gold at the hem, crimson above, folding slowly; they colour snow, trees, peaks, mist and ice, the
  // ice mirrors them as rough as it is, every kick sends one ripple of light out along them, never two close together.
  const AURORA = `
  #define HAZE 0.0030
  #define HAZE_H 5.0
  #define SHAFT_A 0.955
  #define SHAFT_B 0.985
` + PLACE + `
  uniform vec2 uWave[4];              // the ripples: age in seconds, strength; never two closer than 0.36 s (waves(), above)
  const vec3 CR = vec3(1.0, 0.045, 0.040), GD = vec3(1.25, 0.62, 0.16), VI = vec3(0.34, 0.050, 0.40); const vec2 VALE = vec2(0.0, -0.33);
  float ripple(float x) { float s = 0.0; for (int i = 0; i < 4; i++) s += uWave[i].y * exp(-uWave[i].x * 1.5) * exp(-P2((abs(x) - uWave[i].x * 0.85) * 5.5)); return s; }
  // three curtains, one behind the other: fine rays in slow folds, a hot hem, crimson that thins into violet. soft: 1 = as rough ice mirrors them
  vec3 curtains(vec2 q, float T, float soft) {
    vec3 c = vec3(0.0); float live = 0.56 + 0.62 * uLevel, rp = ripple(q.x);
    for (int k = 0; k < 3; k++) {
      if (k == 2 && uQ < 0.5) break;      // a slower PC gets two
      float f = float(k), x = q.x * (1.0 + 0.28 * f) + f * 3.7, w1 = n2(vec2(x * 1.3 + T * 0.030, f * 5.0 + T * 0.021)), w2 = n2(vec2(x * 3.9 - T * 0.055, f * 9.0 + T * 0.03)), w3 = n2(vec2(x * 1.7 + 4.0, T * 0.05 + f));
      float base = 0.06 + 0.27 * f + 0.12 * (w1 - 0.5) + 0.075 * (w2 - 0.5) + 0.014 * sin(x * 13.0 + 9.0 * w1 + T * 0.11) + (0.17 - 0.03 * f) * q.x * (f == 1.0 ? -1.0 : 1.0), v = q.y - base, tall = 0.40 + 0.40 * w3;
      if (v < (k == 0 ? -0.9 : -0.42) || v > tall * 2.8) continue;
      float u = x + 0.30 * w1 + 0.16 * w2, w4 = n2(vec2(u * 4.6 - T * 0.045, f * 11.0 + T * 0.04)), ray = 0.50;
      if (soft < 0.9 && v > -0.20) ray = mix(P2(n2(vec2(u * 30.0 + T * 0.10, f * 3.0 + T * 0.10))) * 1.15 + 0.45 * n2(vec2(u * 75.0 - T * 0.16, f * 7.0)) * w4 + 0.12, 0.50, soft);
      float gap = 1.0; if (k < 2) { float r1 = n2(vec2(u * 24.0 - T * 0.06, 2.0 + f)), r2 = n2(vec2(u * 7.3 + T * 0.03, 8.0 + f)); v += ((r1 - 0.5) * (0.03 + 0.15 * r2) + 0.06 * (r2 - 0.5)) * (k == 0 ? 1.0 : 0.7); gap = smoothstep(0.34, 0.66, 0.45 * r1 + 0.55 * r2); }
      float fold = 0.35 + 1.0 * P2(w4), sf = min(1.0, soft + 0.75 * smoothstep(0.58, 0.90, w2) + (k == 0 ? 0.60 : k == 1 ? 0.35 : 0.0)), rise = smoothstep(-0.018 - 0.10 * sf, 0.016 + 0.09 * sf, v), y = max(v, 0.0) / tall;
      vec3 hue = mix(GD, CR, smoothstep(0.00, 0.20, y)); hue = mix(hue, VI, smoothstep(0.5, 1.5, y));
      float fade = 0.25 + 0.75 * smoothstep(0.25, 0.60, w3);      // a curtain comes and goes along its length
      c += ((hue * exp(-y * 1.55) * ray * fold * 1.25 + (GD + vec3(0.25, 0.20, 0.12)) * exp(-y * 15.0) * fold * (0.55 + 0.9 * ray) * (k == 0 ? 0.05 + 0.50 * gap : k == 1 ? 0.15 + 0.70 * gap : 1.0)) * rise * fade + mix(GD, CR, 0.80) * (k == 0 ? 0.13 : 0.05 + 0.08 * fold) * fade * exp(-abs(v) * (k == 0 ? 2.6 : 9.0))) * (live + 1.25 * rp) * (k == 0 ? 1.0 : k == 1 ? 0.62 : 0.36);
    }
    return c;
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, kk = 0.0; for (int i = 0; i < 4; i++) kk += uWave[i].y * exp(-uWave[i].x * 3.5); kk = min(kk, 1.3);
    Spot S = spotOf(p, par); vec4 C = S.C; vec3 W = S.W, V = S.V; float z = S.z, lod = S.lod, ao = S.ao, ro = S.ro, ground = S.ground, go = 0.5 + 0.5 * sin(T * 0.13);
    vec3 warm = mix(CR, GD, 0.34), sA = mix(warm, GD, 0.35 * go) * (0.46 + 0.30 * uLevel + 0.26 * kk + 0.10 * sin(T * 0.19)), sB = mix(warm, CR, 0.55 * go) * (0.46 + 0.30 * uLevel + 0.26 * kk + 0.10 * sin(T * 0.16 + 2.0)), dusk = vec3(1.0, 0.20, 0.060) * (0.75 + 0.35 * uBass);
    vec2 w = drift(p, T), vd = (p - VALE) * vec2(0.8, 1.9); float snow = smoothstep(0.16, 0.42, S.base);
    vec3 air = dusk * exp(-dot(vd, vd) * 5.0) * 0.12 + (sA * (0.6 - 0.5 * p.x) + sB * (0.6 + 0.5 * p.x)) * 0.050 + rigAir(p);
    float clear = clearOf(S, w); vec3 col;
    if (ground < 0.5) {
      vec2 s = glow(C.rg); col = hdr(S.A.rgb) * mix(0.85, 1.0, ao) + (sA * s.x + sB * s.y) * 1.15;
      if (S.sky > 0.0) {
        vec2 q = p - S.sh * 0.0012; vec3 st = vec3(0.0);
        for (int l = 0; l < 2; l++) { float sc = l == 0 ? 46.0 : 92.0; vec2 g = q * sc + float(l) * 7.7, ci = floor(g); float r = h21(ci + 3.3 + float(l)), d = length(fract(g) - vec2(0.2 + 0.6 * h21(ci + 1.1), 0.2 + 0.6 * h21(ci + 2.2))); st += mix(vec3(1.1, 1.0, 1.0), vec3(1.2, 0.75, 0.42), step(0.93, r)) * step(0.80, r) * exp(-d * d * 240.0) * (0.10 + 2.6 * P2(P2((r - 0.80) * 5.0))) * (0.75 + 0.25 * sin(T * (0.6 + 2.0 * r) + r * 70.0)); }
        col += S.sky * (st * smoothstep(HZ + 0.10, HZ + 0.45, p.y) + curtains(q, T, 0.0));
      }
      if (S.sky < 0.5) {
        vec3 N = wallN(S), b = S.base * mix(vec3(0.85, 1.20, 0.80), vec3(0.94, 0.98, 1.06), snow); col += rigOn(S, N, b, ro, 0.0, 1.0) * ao * M_LIGHTS;
        vec4 sn = softN(S, N); float rim = pow(1.0 - max(dot(sn.xyz, V), 0.0), 4.0); col += (sA * max(0.0, 0.5 - 0.5 * N.x) + sB * max(0.0, 0.5 + 0.5 * N.x)) * rim * (0.04 + 0.30 * snow) * ao * M_REFLECT;      // snow and needles against the light
        float gl = step(0.9965, h21(floor(S.uv * vec2(800.0, 1422.0)))); col += gl * snow * (sA + sB) * 1.6 * smoothstep(0.55, 1.0, sin(T * 0.9 + 60.0 * h21(floor(S.uv * vec2(800.0, 1422.0)) + 9.0) + p.x * 9.0 + par.x * 40.0)) * fall(20.0, 45.0, z);      // crystals that catch it
      }
    } else {
      // the ice: black and clear, white where it cracked, snow blown over it in tongues
      float open = C.a, sn = smoothstep(0.30, 0.52, S.base); vec2 t = (S.B.rg * 2.0 - 1.0) * M_NORMAL; vec3 N = normalize(vec3(t.x, 1.0, t.y)), b = S.base * mix(vec3(0.80, 0.95, 1.10), vec3(0.95, 0.98, 1.05), sn);
      vec2 m = S.q + t * vec2(0.14, 0.30) * (0.35 + S.down) * (1.0 - 0.6 * sn); float F = mix(0.05 + 0.95 * pow(1.0 - V.y, 5.0), 1.0, 0.16) * mix(1.5, 0.05, smoothstep(0.04, 0.62, ro));
      vec3 R = mirrorOf(m, ro, lod + ro * 6.5, sA, sB); float up = 2.0 * HZ - m.y; if (F * open > 0.01) R += open * curtains(vec2(m.x, up) + (n2(m * vec2(40.0, 9.0)) - 0.5) * vec2(0.02, 0.0) * ro * 4.0, T, smoothstep(0.02, 0.30, ro)) * 0.9;
      vec3 lA = normalize(vec3(-0.62, 0.62, 0.45)), lB = normalize(vec3(0.62, 0.62, 0.45)), irr = sA * (max(dot(N, lA), 0.0) + 0.18) * (0.62 - 0.35 * p.x) + sB * (max(dot(N, lB), 0.0) + 0.18) * (0.62 + 0.35 * p.x);
      irr = irr * 0.62 + vec3(0.020, 0.024, 0.040) + dusk * 0.30 * pow(max(dot(N, normalize(vec3(0.0, 0.35, 1.0))), 0.0), 2.0) * smoothstep(0.0, 30.0, z);
      vec3 lit = rigOn(S, N, b, max(ro, 0.12), 0.0, 0.5); rigFloor(W.xz, m, b * 0.75, ro, F, w.x, lit, R);
      float cell = h21(floor(W.xz * 34.0)), gl = step(0.985, cell) * sn * smoothstep(0.5, 1.0, sin(T * 0.8 + cell * 900.0 + p.x * 9.0 + par.x * 40.0)) * fall(8.0, 14.0, z);
      col = irr * b * mix(0.6, 1.0, ao) + gl * (sA + sB) * 1.2 + lit * ao * M_LIGHTS + R * F * mix(0.8, 1.0, ao) * M_REFLECT;
    }
    // mist lies on the far ice and drifts
    float mist = exp(-P2((p.y - HZ + 0.01) * 15.0)) * smoothstep(16.0, 70.0, z) * (1.0 - S.sky) * M_DEPTH; if (mist > 0.01) mist *= smoothstep(0.38, 0.80, fbm3(vec2(p.x * 2.4 + T * 0.022, (p.y - HZ) * 11.0 - T * 0.008)));
    col = col * clear + air * (1.0 - clear); col = mix(col, (sA + sB) * 0.16 + dusk * 0.10, mist * 0.55);
    if (uQ > 0.5 && M_SHAFTS > 0.5) col += shafts(p, hd, VALE - p, ground, T) * dusk * (2.2 + 1.2 * uBass) * (0.6 + 0.8 * w.x);
    // a few embers from the fires, rising at the sides, near ones soft
    if (uQ > 0.5) for (int l = 0; l < 2; l++) { float sc = l == 0 ? 7.0 : 4.0; vec2 g = (p - par * (l == 0 ? 0.35 : 0.9)) * sc + vec2(0.5 * sin(T * 0.3 + p.y * 2.0), -T * (l == 0 ? 0.42 : 0.50)), ci = floor(g); float r = h21(ci + float(l) * 31.0); if (r < 0.80) continue; vec2 d = fract(g) - 0.5 - 0.28 * vec2(sin(r * 90.0 + T * 0.7), cos(r * 50.0)); col += vec3(1.5, 0.42, 0.08) * exp(-dot(d, d) * (l == 0 ? 900.0 : 420.0)) * (0.7 + 0.3 * sin(T * 2.0 + r * 80.0)) * smoothstep(0.24, 0.42, abs(p.x)) * (0.7 + uLevel); }
    return col * 0.95;
  }`;

  const AURORA_PLAIN = `
  const vec3 CR = vec3(0.95, 0.045, 0.028), GO = vec3(1.35, 0.72, 0.16), WH = vec3(1.30, 1.15, 0.95);
  float kwave(float x) { float w = 0.0; for (int i = 0; i < 3; i++) w += uKick[i].y * exp(-uKick[i].x * 1.5) * exp(-P2(x + 0.9 - uKick[i].x * 1.4) * 5.0); return w; }
  vec3 sky(vec2 q, float T) {
    vec3 c = vec3(0.004, 0.0012, 0.001) + CR * 0.030 * exp(-max(q.y + 0.6, 0.0) * 2.0);
    float glow = 0.0;
    for (int k = 0; k < 3; k++) {
      float fk = float(k), x = q.x * (1.0 + 0.30 * fk) + fk * 3.1;
      float yc = 0.58 + 0.17 * fk - 0.16 * smoothstep(0.25, 0.60, abs(q.x)) + 0.07 * sin(x * 1.6 + T * 0.11 + fk * 2.0) + 0.10 * (fbm3(vec2(x * 1.2 + T * 0.035, fk * 5.0)) - 0.5);      // high over his head, lower at the sides
      float dy = q.y - yc;
      glow += exp(-abs(dy) * 4.0) * (k == 0 ? 1.0 : 0.55);
      if (dy < -0.06 || dy > 0.95) continue;
      float rays = 0.25 + 0.75 * P2(fbm3(vec2(x * 13.0 + T * (0.12 + 0.25 * uMid), fk * 3.0 + T * 0.06)) * 1.4);
      float hem = exp(-max(dy, 0.0) * (1.5 + 1.0 * fk)) * smoothstep(-0.03, 0.012, dy);
      float fold = 0.55 + 0.45 * sin(x * 5.0 + 2.5 * n2(vec2(x * 1.8, T * 0.08)) + T * 0.25);
      c += mix(GO, CR, smoothstep(0.0, 0.30, dy)) * hem * rays * fold * (0.15 + 0.12 * uLevel + 0.40 * kwave(x)) * (k == 0 ? 1.0 : k == 1 ? 0.65 : 0.40);
    }
    c += mix(GO, CR, 0.6) * 0.016 * glow * (0.7 + 0.3 * uLevel);                                              // the light they throw on the air
    float band = exp(-P2((q.y - 0.25 - 0.35 * q.x) * 2.2)) * smoothstep(0.35, 0.75, 0.6 * n2(q * 3.0 + 4.0) + 0.4 * n2(q * 7.0 + 1.0));
    c += vec3(0.9, 0.55, 0.35) * 0.010 * band;                                                                 // a faint band of far stars
    for (int l = 0; l < 2; l++) {
      float sc = l == 0 ? 34.0 : 70.0; vec2 g = q * sc + float(l) * 7.7, ci = floor(g), f = fract(g); float r = h21(ci + 3.3 + float(l));
      if (r > (l == 0 ? 0.86 : 0.80)) { float d = length(f - vec2(0.2 + 0.6 * h21(ci + 1.1), 0.2 + 0.6 * h21(ci + 2.2))); c += mix(WH, GO, step(0.95, r)) * exp(-d * d * (l == 0 ? 260.0 : 500.0)) * (l == 0 ? 0.10 + 0.25 * (r - 0.86) / 0.14 : 0.06) * (0.65 + 0.35 * sin(T * (1.0 + 3.0 * r) + r * 70.0) * (0.5 + uHigh)); }
    }
    float ep = floor(T / 6.0), ph = T - ep * 6.0, rs = h21(vec2(ep, 8.8));                                    // now and then a shooting star, high at a side
    if (rs > 0.4 && ph < 0.9) {
      vec2 a0 = vec2((rs < 0.7 ? -0.52 : 0.20) + 0.18 * fract(rs * 7.0), 0.86 + 0.08 * fract(rs * 3.0)), dir = normalize(vec2(rs < 0.7 ? 1.0 : -1.0, -0.40));
      vec2 dq = q - (a0 + dir * ph * 0.35); float al = dot(dq, -dir), ac = abs(dq.x * dir.y - dq.y * dir.x);
      c += WH * exp(-P2(ac / 0.0025)) * exp(-max(al, 0.0) * 14.0) * step(-0.004, al) * (1.0 - ph / 0.9) * 0.6;
    }
    return c;
  }
  float rdg(float x, float k) {
    return k < 0.5 ? -0.66 + (0.12 + 0.18 * n2(vec2(x * 1.4 + 2.0, 1.0)) + 0.06 * n2(vec2(x * 4.1, 2.0))) * (0.45 + 0.55 * smoothstep(0.0, 0.45, abs(x + 0.05)))
         : k < 1.5 ? -0.66 + (0.05 + 0.13 * n2(vec2(x * 2.6 + 9.0, 3.0)) + 0.04 * n2(vec2(x * 7.3 + 1.0, 4.0))) * (0.40 + 0.60 * smoothstep(0.0, 0.50, abs(x - 0.10)))
         : -0.70 + (0.02 + 0.10 * n2(vec2(x * 3.4 + 4.0, 5.0)) + 0.03 * n2(vec2(x * 11.0 + 3.0, 6.0))) * smoothstep(0.10, 0.60, abs(x));
  }
  vec3 land(vec2 q, vec2 par, float T) {
    float x0 = q.x - par.x * 0.40, x1 = q.x - par.x * 0.60, x2 = q.x - par.x * 0.80;
    float r2 = rdg(x2, 2.0); if (q.y < r2) return vec3(0.0020, 0.0006, 0.0005) + CR * 0.020 * exp(-(r2 - q.y) * 60.0);      // the near range: black, a crimson rim
    float r1 = rdg(x1, 1.0); if (q.y < r1) return vec3(0.0025, 0.0008, 0.0006) + CR * 0.025 * exp(-(r1 - q.y) * 60.0);
    float r0 = rdg(x0, 0.0);
    if (q.y < r0) { float dd = r0 - q.y, gul = 0.5 + 0.5 * n2(vec2(x0 * 34.0, q.y * 9.0)); return vec3(0.007, 0.0022, 0.0016) + GO * 0.05 * exp(-dd * 40.0) * (0.6 + 0.4 * uLevel) + mix(GO, CR, 0.4) * 0.018 * exp(-dd * 9.0) * gul; }      // the far range, its snow catching the light
    return sky(q - par * 0.95, T);
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, yl = -0.80;
    vec3 c;
    if (p.y > yl) c = land(p, par, T);
    else {
      float d = yl - p.y, rip = 0.006 * sin(p.x * 60.0 + T * 1.3 + 40.0 * d) * smoothstep(0.0, 0.2, d) + 0.004 * (n2(vec2(p.x * 20.0, d * 80.0 - T * 0.8)) - 0.5);
      c = land(vec2(p.x + rip, 2.0 * yl - p.y), par, T) * 0.45 + GO * exp(-d * 120.0) * 0.04;
    }
    float mist = smoothstep(0.45, 0.80, fbm3(vec2(p.x * 2.2 + T * 0.03, p.y * 7.0 - T * 0.01))) * exp(-abs(p.y - yl + 0.02) * 14.0);
    c += mix(GO, CR, 0.5) * 0.025 * mist * (0.6 + 0.4 * uLevel);
    return c;
  }`;

  // CRIMSON MATRIX: the countdown card's look, at four depths: a deep sheet of tiny glyphs, the far rain, the mid and the
  // near (big, few, with a soft glow round each column). A white-hot head and a crimson tail; the kick sends a surge and a
  // wave of light down them. In the phone's text area only the deep and far sheets fall, and no white heads (review I4).
  const MATRIX = `
  vec3 rain(vec2 px, float cell, float speed, float seed, float bright, float hk, float glow) {
    vec2 cs = vec2(cell, cell * 1.42), g = px / cs; float col = floor(g.x), row = floor(g.y);
    float rows = uRes.y / cs.y, sum = 0.0, headK = 0.0;
    for (int k = 0; k < 2; k++) {
      float s2 = seed + float(k) * 31.7, sp = (0.45 + 0.85 * h21(vec2(col, s2 + 3.1))) * speed, len = 10.0 + 26.0 * h21(vec2(col, s2 + 7.7)), period = rows + len + 4.0 + 30.0 * h21(vec2(col, s2 + 1.3));
      float head = mod(uTime * sp * 11.0 + h21(vec2(col, s2)) * period, period) - 2.0, d = head - row, b = d < 0.0 ? 0.0 : exp(-d / len * 3.4);
      sum = max(sum, b); headK = max(headK, d >= 0.0 && d < 1.0 ? 1.0 : d >= 1.0 && d < 2.5 ? 0.35 : 0.0);
    }
    if (sum < 0.012) return vec3(0.0);
    headK *= hk;
    float flick = floor(uTime * (1.5 + 5.0 * h21(vec2(col, row) + seed)) + h21(vec2(row, col) + seed) * 10.0);
    float gi = floor(h21(vec2(col * 1.7 + flick, row * 2.3 + seed)) * 64.0); vec2 f = fract(g);
    vec2 auv = (vec2(mod(gi, 8.0), floor(gi / 8.0)) + vec2(0.06 + f.x * 0.88, 0.04 + f.y * 0.92)) / 8.0;
    float a = mix(1.0, textureLod(uTex, auv, max(0.0, log2(56.0 / cell))).r, uTexOn), halo = exp(-P2((f.x - 0.5) * 2.2)) * glow;
    vec3 c = mix(vec3(0.50, 0.020, 0.012), vec3(0.98, 0.06, 0.045), smoothstep(0.25, 0.9, sum));
    c = mix(c, vec3(1.0, 0.42, 0.16), smoothstep(0.82, 1.0, sum) * 0.6);
    c = mix(c, vec3(1.0, 0.93, 0.84), headK);
    return c * (a + halo) * sum * bright * (1.0 + headK * 1.5) + vec3(0.9, 0.08, 0.06) * headK * 0.05 * bright;
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes; float calm = safeZone(p), open = 1.0 - calm, kk = min(kicks(3.0), 1.5), surge = 1.0 + 1.2 * kk, s = uRes.x / 1080.0;
    float away = max(smoothstep(0.25, 0.75, length((p - hd) * vec2(1.1, 0.8))), uAway);
    vec3 c = rain(px + par * uRes.y * 0.12, 13.0 * s, 0.26, 41.0, 0.06 * surge, open, 0.0);                        // the deep sheet: tiny, slow, everywhere
    c += rain(px + par * uRes.y * 0.25, 22.0 * s, 0.38, 9.0, 0.10 * surge, open, 0.15);                            // far: dim (its heads only outside the text area)
    c += rain(px + par * uRes.y * 0.45 + vec2(7.0, 0.0), 38.0 * s, 0.62, 21.0, 0.16 * surge, 1.0, 0.25) * open * away;      // mid: never in the text area
    c += rain(px + par * uRes.y * 0.80, 72.0 * s, 1.0, 1.0, 0.26 * surge, 1.0, 0.35) * open * away;                 // near: big, few, round the edges
    float wv = 0.0; for (int i = 0; i < 3; i++) wv += uKick[i].y * exp(-uKick[i].x * 2.0) * exp(-P2((1.0 - vUv.y) - uKick[i].x * 1.2) * 60.0);
    c *= 1.0 + 2.0 * wv * open;                                                                                      // the kick's wave runs down the rain
    c += vec3(0.50, 0.020, 0.012) * 0.030 * exp(-(p.y + 1.0) * 2.5) * (0.6 + 0.6 * uBass);                            // a crimson floor of light
    c += vec3(0.50, 0.020, 0.012) * 0.012 * smoothstep(0.35, 0.85, fbm3(vec2(p.x * 2.0, p.y * 1.2 + uTime * 0.05))) * (1.0 - 0.5 * calm);      // a faint haze in the depths
    c *= 0.90 + 0.10 * step(0.5, fract(px.y / (3.0 * s)));                                                              // scan lines, as on the card
    return c;
  }`;

  // CRIMSON CIRCUIT, the real place (Jan 1): a board seen the way a street is seen, modelled and path traced by us (three
  // pictures, circuit-*.webp: light and distance; normal, roughness, occlusion; crimson lamps, gold lamps, base colour,
  // alpha = the number of the copper lane on the board, or what a standing thing is made of: 0 dull, .5 steel, 1 copper).
  // Memory and capacitors near, coils and a cooler in the middle, the core behind its turning fan far away. Data runs down
  // the real lanes toward us, every kick sends one wave of light out of the core over board and parts, the lamps on the
  // memory are the song's meter, the blades comb the light into turning shafts, and the lacquered board mirrors it all.
  const CIRCUIT = `
  #define HAZE 0.0068
  #define HAZE_H 12.0
  #define SHAFT_A 0.425
  #define SHAFT_B 0.446
` + PLACE + `
  uniform vec2 uWave[4];              // the waves out of the core: age in seconds, strength; never two closer than 0.36 s (waves(), below)
  const vec3 RD = vec3(1.0, 0.040, 0.026), GD = vec3(1.0, 0.50, 0.16); const vec2 FAN = vec2(0.0, -0.2184);
  float front(float d) { float s = 0.0; for (int i = 0; i < 4; i++) s += uWave[i].y * exp(-uWave[i].x * 1.3) * exp(-P2((d - uWave[i].x * 40.0) / (2.0 + uWave[i].x * 3.5))); return s; }
  float blades(vec2 d, float T) { float r = length(d) / 0.1985, a = atan(d.y, d.x + 1e-5) + 1.1 * r; return smoothstep(0.24, 0.30, r) * fall(0.17, 0.215, abs(fract(a * 1.4323945 - T * 0.55) - 0.5)); }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, kk = 0.0; for (int i = 0; i < 4; i++) kk += uWave[i].y * exp(-uWave[i].x * 4.5); kk = min(kk, 1.3);
    Spot S = spotOf(p, par); vec4 C = S.C; vec3 W = S.W, V = S.V; float z = S.z, lod = S.lod, ao = S.ao, ro = S.ro, ground = S.ground;
    vec3 sA = RD * (0.52 + 0.33 * uBass + 0.55 * kk), sB = GD * (0.55 + 0.45 * uMid + 0.35 * kk), core = vec3(1.0, 0.150, 0.045) * (0.72 + 0.40 * uBass + 0.35 * uLevel + 0.45 * kk), haze = vec3(1.0, 0.150, 0.045) * (0.66 + 0.30 * uBass + 0.14 * kk);
    vec2 w = drift(p, T), near = glow(textureLod(uTex2, S.uv, 5.6).rg), fd = p - FAN, cd = fd * vec2(1.0, 0.72); float c2 = dot(cd, cd), wave = front(34.0 - z);
    vec3 air = haze * (exp(-c2 * 9.0) * 0.42 + exp(-sqrt(c2) * 3.4) * 0.095) + mix(vec3(0.016, 0.0040, 0.0060), vec3(0.016, 0.010, 0.020), smoothstep(HZ, 1.0, p.y)) + (sA * near.x + sB * near.y) * 0.060 + RD * wave * 0.055 + rigAir(p);
    float clear = clearOf(S, w); vec3 col;
    if (ground < 0.5) {
      // the parts: their own baked light, the lamps (the bars on the memory climb with the song), and what the fire, the rig and the wave throw on them
      vec2 s = glow(C.rg); float bar = h21(vec2(floor(W.z / 1.6), floor(W.x))), lit = 0.40 + 0.95 * smoothstep(bar - 0.25, bar + 0.25, 0.18 + 0.95 * mix(uBass, uHigh, bar) + 0.22 * sin(T * (0.35 + 0.4 * bar) + bar * 40.0));
      float lampy = smoothstep(0.55, 0.80, max(C.r, C.g)); col = hdr(S.A.rgb) * vec3(0.98, 1.10, 1.24) * mix(0.72, 1.0, ao) * (0.92 + 0.18 * kk) + (sA * s.x + sB * s.y) * mix(1.0, lit, lampy); col *= 1.0 - 0.48 * smoothstep(9.5, 11.5, W.y);      // the pipes overhead stay quiet metal
      float disc = (1.0 - smoothstep(0.1965, 0.2005, length(fd - S.sh / 36.0))) * smoothstep(35.2, 36.0, z);
      if (disc > 0.0) { vec2 d = fd - S.sh / 35.0; float b = blades(d, T), r = length(d) / 0.1985, e = blades(d * 1.05 + vec2(0.004, -0.004), T); vec3 hot = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.20, 0.06), smoothstep(0.25, 1.0, r)) * (0.8 + 0.35 * uBass + 0.35 * kk); col = mix(col, mix(vec3(0.012, 0.005, 0.005) + hot * 0.30 * max(0.0, e - b) + core * 0.045 * r * r, hot * (4.2 - 2.4 * r), b) + hot * 1.4 * exp(-P2((r - 0.262) * 60.0)), disc); }
      if (S.sky < 0.5) {
        float cls = C.a, me = step(0.25, cls) * M_METAL; vec3 N = wallN(S), b = vec3(S.base) * (cls > 0.75 ? vec3(1.45, 0.72, 0.36) : cls > 0.25 ? vec3(1.0, 0.97, 0.97) : vec3(1.10, 0.86, 0.84));
        col += rigOn(S, N, b, ro, me, 1.0) * ao * 1.5 * M_LIGHTS;
        col += (b + 0.05) * vec3(0.105, 0.135, 0.215) * (0.35 + 0.65 * max(N.y, 0.0) + 0.9 * me * pow(max(0.0, 0.5 + 0.5 * N.y - 0.4 * abs(N.z)), 2.0)) * ao * M_LIGHTS;      // a little cold light from the open top: steel looks like steel, copper like copper
        vec4 sn = softN(S, N); vec3 Nm = sn.xyz, f0 = mix(vec3(0.045), b * 1.5, me), fr = f0 + (1.0 - f0) * pow(1.0 - max(dot(Nm, V), 0.0), 5.0) * (1.0 - 0.80 * ro); float rm = min(1.0, ro + sn.w * 0.6);
        vec3 r = reflect(-V, Nm); vec2 k = uvOf(vec2(r.x * 0.62 - S.q.x * 0.35, clamp(HZ + 0.30 + r.y * 0.95, HZ + 0.02, 1.0))); float lr = 1.5 + rm * 5.0; vec2 es = glow(textureLod(uTex2, k, lr).rg);
        col += (min(hdr(textureLod(uTex, k, lr).rgb), vec3(1.3)) + min(sA * es.x + sB * es.y, vec3(1.3)) + core * 0.05 * max(0.0, 0.5 - r.y)) * fr * ao * (0.72 - 0.3 * rm) * M_REFLECT;
        col += RD * wave * 2.6 * exp(-W.y * 0.22) * (b * max(0.0, 0.45 - 0.55 * N.y) + fr * 0.55 * pow(max(0.0, 1.0 - abs(Nm.y + 0.35)), 3.0)) * ao;      // the wave passes: light from below on every side that looks down at the board
      }
    } else {
      // the board: red lacquer over copper, bare gold pads, white print; the lacquer mirrors, the dust on it dulls the mirror
      float id = floor(C.a * 255.0 + 0.5), cov = smoothstep(0.050, 0.092, S.base) * (1.0 - smoothstep(0.17, 0.28, S.base)), bare = smoothstep(0.17, 0.36, S.base), print = bare * smoothstep(0.34, 0.46, ro), gold = bare - print;
      vec2 t = (S.B.rg * 2.0 - 1.0) * M_NORMAL; vec3 b = S.base * (vec3(1.55, 0.075, 0.085) * (1.0 - bare) + vec3(1.35, 0.74, 0.27) * gold + vec3(1.0, 0.88, 0.82) * print);
      float rr = mix(ro, ro * 0.8, gold), F = mix(mix(0.05 + 0.95 * pow(1.0 - V.y, 5.0), 1.0, 0.07) * mix(1.5, 0.10, smoothstep(0.10, 0.75, rr)), 0.75, gold * 0.8 * M_METAL); vec2 m = S.q + t * vec2(0.20, 0.38) * (0.35 + S.down);
      vec3 R = mirrorOf(m, rr, lod + rr * 6.5, sA, sB); vec2 mc = vec2(m.x, -0.8273 - m.y); float mr = length(mc) / 0.1985;
      R *= mix(1.0, 0.13 + 0.22 * (0.5 - 0.5 * cos(9.0 * (atan(mc.y, mc.x + 1e-5) + 1.1 * mr) - T * 3.4557519)) * smoothstep(0.2, 0.5, mr), fall(0.98, 1.25, mr)); float zr = far(textureLod(uTex, uvOf(vec2(m.x, 2.0 * HZ - m.y)), 2.0).a), cr = exp(-HAZE * zr * 0.9 * M_DEPTH);
      R = R * cr + core * (exp(-dot(mc, mc) * 9.0) * 0.42 + exp(-length(mc) * 3.2) * 0.16) * (1.0 - cr) * (0.6 + 0.8 * n2(vec2(m.x * 20.0, m.y * 6.0)));
      vec3 N = normalize(vec3(t.x, 1.0, t.y)), irr = hdr(textureLod(uTex, uvOf(vec2(S.q.x, min(S.q.y, HZ - 0.15))), 6.5).rgb) * 1.3 + core * 0.05 + (sA * near.x + sB * near.y) * 0.5;
      vec3 rim = normalize(vec3(0.0, 0.55, 1.0)); irr += core * 0.55 * pow(max(dot(N, rim), 0.0), 3.0) * smoothstep(3.0, 20.0, z + 6.0 * (1.0 - abs(S.q.x)));      // the edges of the copper catch the core
      vec3 lit = rigOn(S, N, b, max(rr, 0.14), gold * M_METAL, 0.42); rigFloor(W.xz, m, b, rr, F, w.x, lit, R);
      // data: a bright head and a long tail on a lane, running from the core toward us; far off the lanes only shimmer
      float h = h21(vec2(id, 3.0)), h2 = h21(vec2(id, 11.0)), u = fract(z * mix(0.050, 0.085, h2) + T * mix(0.16, 0.34, h) + h * 7.0), run = step(0.36, h2) * exp(-u * 8.0) * smoothstep(0.0, 0.018, u) * (0.75 + 0.7 * uMid), fa = smoothstep(13.0, 26.0, z);
      float go = step(0.70, h), act = mix(run, 0.09, fa) * step(0.5, id + 99.0 * fa); vec3 hue = mix(RD, GD, go);
      col = irr * b * ao + lit * ao * M_LIGHTS + R * F * mix(0.75, 1.0, ao) * M_REFLECT + cov * (hue * (act * 2.3 + 0.020) + RD * wave * 1.5) + gold * (GD * wave * 1.1) + RD * (wave * 0.035 + act * 0.02);
    }
    col = col * clear + air * (1.0 - clear);
    // the shafts: the lamp behind the fan, cut by its blades, by the parts and by the performer's head
    if (uQ > 0.5 && M_SHAFTS > 0.5) { vec2 to = FAN - p; float an = atan(to.y, to.x + 1e-5); col += shafts(p, hd, to, ground, T) * mix(core, vec3(1.0, 0.36, 0.12), 0.45) * (0.42 + 0.40 * uBass) * (1.0 - exp(-z * 0.045)) * (0.6 + 0.8 * w.x) * (1.0 + 0.55 * sin(an * 9.0 - T * 3.4557519) * smoothstep(0.1, 0.35, length(to))); }
    return col * 0.95;
  }`;

  const CIRCUIT_PLAIN = `
  const vec3 CR = vec3(1.0, 0.045, 0.03), CH = vec3(0.95, 0.90, 0.86), GO = vec3(1.3, 0.70, 0.22);
  vec3 board(vec2 q, float sc, float seed, vec2 hd, float far, float soft, bool chips) {
    vec2 g = q * sc, c = floor(g), f = fract(g) - 0.5;
    float R = step(0.42, h21(c + seed)), U = step(0.50, h21(c + seed + 17.0)), Lf = step(0.42, h21(c - vec2(1.0, 0.0) + seed)), D = step(0.50, h21(c - vec2(0.0, 1.0) + seed + 17.0));
    float n = R + U + Lf + D, dh = 9.0, dv = 9.0;
    if (R > 0.5) dh = min(dh, seg(f, vec2(0.0), vec2(0.5, 0.0)));
    if (Lf > 0.5) dh = min(dh, seg(f, vec2(0.0), vec2(-0.5, 0.0)));
    if (U > 0.5) dv = min(dv, seg(f, vec2(0.0), vec2(0.0, 0.5)));
    if (D > 0.5) dv = min(dv, seg(f, vec2(0.0), vec2(0.0, -0.5)));
    float d = min(dh, dv), px = sc / uRes.y * 2.0 * (1.0 + soft), w = 0.055;
    float tr = n > 0.0 ? 1.0 - smoothstep(w - px, w + px, d) : 0.0, trg = n > 0.0 ? exp(-d * 14.0) : 0.0;
    float rr = length(f), node = (n == 1.0 || n >= 3.0) ? 1.0 : 0.0;
    float pad = node * (1.0 - smoothstep(0.03 - px, 0.03 + px, abs(rr - 0.15))), fill = node * (1.0 - smoothstep(0.08, 0.08 + px, rr));
    float ph = fract(g.x * 0.11 - uTime * (0.35 + 0.25 * h21(vec2(c.y, seed + 2.0))) + h21(vec2(c.y, seed + 9.0)));
    float pv = fract(g.y * 0.11 - uTime * (0.30 + 0.25 * h21(vec2(c.x, seed + 4.0))) + h21(vec2(c.x, seed + 7.0)));
    float data = dh < dv ? step(0.55, h21(vec2(c.y, seed + 3.0))) * pow(ph, 14.0) : step(0.55, h21(vec2(c.x, seed + 5.0))) * pow(pv, 14.0);
    float sweep = fract(dot(c, vec2(0.071, 0.043)) + h21(c * 0.13 + seed) * 0.15 - uTime * 0.16), sw = exp(-(1.0 - sweep) * 14.0) * step(0.55, h21(c + seed + 5.0));
    float ring = 0.0; vec2 cc = (c + 0.5) / sc;
    for (int i = 0; i < 4; i++) { float age = uKick[i].x; ring += uKick[i].y * exp(-age * 1.6) * exp(-P2(length((cc - hd) * vec2(1.0, 0.75)) - 0.10 - age * 0.95) * 320.0); }
    float act = 0.005 + 0.10 * sw + 0.55 * data + 0.7 * ring + 0.010 * uBass;
    vec3 col = CR * (tr * act + trg * act * 0.12) * far + CH * pad * (0.010 + 0.18 * ring + 0.10 * data) * far + GO * fill * (0.007 + 0.4 * ring + 0.15 * sw * uLevel) * far;
    if (chips) {
      vec2 kg = q * sc / 4.0, kc = floor(kg), kf = fract(kg) - 0.5; float kr = h21(kc + seed + 41.0);
      if (kr > 0.86) {
        vec2 hs = vec2(0.30 + 0.08 * fract(kr * 7.0), 0.22 + 0.08 * fract(kr * 13.0)), ad = abs(kf);
        float body = step(ad.x, hs.x) * step(ad.y, hs.y);
        float pins = step(hs.x, ad.x) * step(ad.x, hs.x + 0.05) * step(ad.y, hs.y - 0.02) * step(0.5, fract(kf.y * 16.0)) + step(hs.y, ad.y) * step(ad.y, hs.y + 0.05) * step(ad.x, hs.x - 0.02) * step(0.5, fract(kf.x * 16.0));
        float die = exp(-abs(kf.y) * 40.0) * step(ad.x, hs.x * 0.8);
        col = mix(col, (vec3(0.010, 0.004, 0.003) + CR * 0.06 * die * (0.4 + 0.6 * uBass + 1.5 * ring + 0.5 * sw)) * far, body);
        col += CH * pins * (0.03 + 0.20 * ring) * far;
      }
    }
    return col;
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float calm = safeZone(p), edge = 0.30 + 0.70 * max(smoothstep(0.22, 0.70, length((p - hd) * vec2(1.2, 0.8))), uAway);
    vec3 col = vec3(0.007, 0.0022, 0.0016) * (0.7 + 0.3 * n2(p * 40.0)) + vec3(0.9, 0.04, 0.03) * 0.012 * exp(-(p.y + 1.0) * 2.0) * (0.6 + 0.6 * uBass);
    col += board(p - par * 0.25, 44.0, 7.0, hd, 0.22, 1.5, false) * mix(1.0, 0.50, calm);                       // deep: fine and soft
    col += board(p - par * 0.55, 24.0, 3.0, hd, 0.45, 0.0, true) * mix(1.0, 0.35, calm);
    col += board(p - par * 1.10, 9.0, 11.0, hd, 1.0, 0.0, true) * mix(1.0, 0.30, calm) * edge;
    col += vec3(0.9, 0.04, 0.03) * 0.010 * smoothstep(0.40, 0.80, n2(p * 3.0 + uTime * 0.05)) * (0.6 + 0.6 * uBass) * (1.0 - 0.6 * calm);      // a glow where the data runs thickest
    return col;
  }`;

  // PAINTED WORLDS (Crimson Shrine, Ember Hall): three Cycles layers (far, mid, near: the near two with alpha) and the
  // share of each layer's light that is fire. The layers drift apart with the lens (parallax: near moves most); the fire
  // light in them, and only that, flickers with each fire (the page sends each fire's flicker: the kick flares them); the
  // hall's flames are drawn here at the braziers, with their mirror in the polished floor; embers rise from them, mist
  // drifts between the layers, the light that is not fire breathes as clouds pass the sun or the moon; at the shrine
  // maple leaves fall in front and behind and sparks drift. No pictures yet (or none at all): a dark stands in.
  const PAINTED = `
  uniform sampler2D uTex1, uTex2, uTex3; uniform vec4 uFire[20], uFireB[20]; uniform int uFireN; uniform float uOS, uScene; uniform vec3 uPK;
  vec2 tuv(vec2 uv, float k, vec2 par) { return 0.5 + (uv - 0.5) / uOS + vec2(-par.x, par.y) * k; }
  vec3 flame(vec2 lp, float seed, float T, float amp) {
    if (lp.y < -0.15 || lp.y > 1.45 || abs(lp.x) > 0.60) return vec3(0.0);
    float t = T * (1.0 + 0.1 * seed), y = max(lp.y, 0.0);
    float n = fbm3(vec2(lp.x * 4.0 + seed * 7.0, lp.y * 3.0 - t * 3.2));                                          // turbulence rising through it
    float xd = lp.x + (n - 0.5) * 0.50 * y + 0.06 * (n2(vec2(y * 6.0 - t * 4.0, seed * 3.0)) - 0.5) * y, body = 0.0, hot = 0.0;
    float rag = 0.75 + 0.50 * n2(vec2(lp.x * 16.0 + seed, lp.y * 9.0 - t * 7.0));                                // ragged edges
    for (int k = 0; k < 4; k++) {                                                                                   // four tongues, each its own height and sway
      float fk = float(k), r = h21(vec2(seed, fk));
      float cx = (fk - 1.5) * 0.12 + 0.05 * (n2(vec2(fk * 5.1 + seed, t * 0.9)) - 0.5) + 0.06 * sin(t * (2.0 + r) + fk * 1.7 + seed) * y;
      float h = (0.38 + 0.62 * n2(vec2(fk * 3.7 + seed, t * (1.6 + 0.5 * r)))) * (0.85 + 0.30 * amp) * (k == 1 || k == 2 ? 1.0 : 0.75);
      float yy = y / h, w = 0.17 * pow(max(1.0 - yy, 0.0), 0.75) * sqrt(clamp(yy * 4.0 + 0.5, 0.0, 1.0)), d = abs(xd - cx) * rag;
      body = max(body, fall(w * 0.35, w + 0.006, d) * fall(0.80, 1.0, yy));
      hot = max(hot, fall(0.0, w * 0.6 + 0.004, d) * fall(0.15, 0.60, yy));
    }
    float erode = smoothstep(0.30, 0.60, n + 0.50 - y * 0.70);                                                     // the tips break apart
    float I = body * mix(1.0, erode, smoothstep(0.20, 0.70, y)) * smoothstep(-0.12, 0.03, lp.y);
    float flick = 0.75 + 0.25 * n2(vec2(lp.x * 20.0, lp.y * 14.0 - t * 9.0));                                    // it flickers inside
    vec3 c = mix(vec3(0.70, 0.040, 0.015), vec3(1.25, 0.42, 0.07), smoothstep(0.10, 0.60, body * (1.0 - y * 0.6)));      // crimson edges and tips, an orange body
    c = mix(c, vec3(1.70, 1.10, 0.45), hot);                                                                        // a white-gold heart over the coals
    vec3 glow = vec3(0.50, 0.12, 0.02) * exp(-abs(lp.x) * 4.0) * fall(0.0, 1.2, y) * 0.25 * smoothstep(-0.15, 0.05, lp.y);      // the light round it
    return (c * I * flick + glow) * (0.9 + 0.5 * amp);
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, calm = safeZone(p), kk = min(kicks(4.0), 1.2);
    if (uTexOn < 0.5) return vec3(0.02, 0.004, 0.003) * (1.0 - vUv.y);
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    vec2 uF = tuv(uv, uPK.x, par), uM = tuv(uv, uPK.y, par), uN = tuv(uv, uPK.z, par);
    vec3 far = texture(uTex, uF).rgb;
    vec4 mid = texture(uTex1, uM); mid.rgb = min(mid.rgb, vec3(mid.a));
    vec4 nea = texture(uTex2, uN); nea.rgb = min(nea.rgb, vec3(nea.a));
    vec3 gF = vec3(texture(uTex3, uF).r, texture(uTex3, uM).g, texture(uTex3, uN).b); gF *= gF;               // the fire's share of each layer's light
    vec3 ws = vec3(0.0), wk = vec3(0.0), fF = vec3(0.0), fM = vec3(0.0), fN = vec3(0.0); float heat = 0.0;
    for (int i = 0; i < 20; i++) {
      if (i >= uFireN) break;
      vec4 f = uFire[i], fb = uFireB[i];
      float k = f.w < 0.5 ? uPK.x : f.w < 1.5 ? uPK.y : uPK.z; vec2 off = vec2(-par.x, par.y) * k * uOS;
      vec2 fp = vec2((2.0 * (f.x - off.x) - 1.0) * uAspect, 1.0 - 2.0 * (f.y - off.y));                        // where it is on the picture now (its layer's drift)
      float sz = 2.0 * f.z, sg = max(sz * 2.5, 0.10);
      vec2 dd = p - fp; float w = exp(-dot(dd, dd) / (sg * sg));
      vec3 lw = f.w < 0.5 ? vec3(1.0, 0.0, 0.0) : f.w < 1.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
      ws += lw * w; wk += lw * w * fb.y;
      if (fb.z > 1.5) {
        heat += exp(-P2(dd.x / (sz * 0.9))) * smoothstep(0.0, sz * 0.8, dd.y) * exp(-max(dd.y, 0.0) / (sz * 5.0));
        float footY = fp.y - 2.0 * (fb.x - f.y);
        vec3 fc = flame(vec2(dd.x, dd.y + 0.02 * sz) / sz, fb.w, T, fb.y - 1.0 + kk);
        fc += flame(vec2(dd.x + 0.012 * sz * sin(p.y * 160.0 + T * 3.0), (2.0 * footY - fp.y) - p.y) / sz, fb.w + 3.0, T, fb.y - 1.0 + kk) * 0.20;      // its mirror in the floor
        if (f.w < 0.5) fF += fc; else if (f.w < 1.5) fM += fc; else fN += fc;
      }
    }
    vec3 flk = (wk + 0.002) / (ws + 0.002);
    float cloud = 1.0 + 0.12 * (fbm3(vec2(p.x * 0.8 - T * 0.03, p.y * 0.5 + T * 0.01)) - 0.5) * 2.0;             // clouds passing the sun / the moon
    far *= mix(cloud, flk.x, gF.x);
    mid.rgb *= mix(cloud, flk.y, gF.y);
    nea.rgb *= 1.0 + gF.z * (flk.z - 1.0);
    // embers (the hall: rising from the fires; the shrine: sparks drifting) and falling maple leaves, at two depths
    vec3 emb0 = vec3(0.0), emb1 = vec3(0.0), lv0 = vec3(0.0), lv1 = vec3(0.0);
    for (int l = 0; l < 2; l++) {
      float fl2 = float(l), sc = l == 0 ? 26.0 : 11.0, rise = uScene > 0.5 ? (l == 0 ? 0.55 : 0.85) : 0.18;
      vec2 g = (p - par * (l == 0 ? 0.03 : 0.10)) * sc + vec2(0.6 * sin(T * 0.6 + p.y * 3.0 + fl2), -T * rise * sc * 0.25);
      vec2 cell = floor(g), f = fract(g); float rnd = h21(cell + fl2 * 31.0 + 4.0);
      if (rnd > 0.80) {
        float d = length(f - vec2(0.3 + 0.4 * h21(cell + 1.7), 0.3 + 0.4 * h21(cell + 4.1))), tw = 0.55 + 0.45 * sin(T * (5.0 + 6.0 * rnd) + rnd * 40.0);
        vec3 e = vec3(1.35, 0.50, 0.10) * exp(-d * d / (l == 0 ? 0.004 : 0.010)) * tw * (uScene > 0.5 ? 0.05 + 3.0 * heat : 0.30) * (l == 0 ? 0.25 : 0.40) * (0.7 + 0.6 * uBass + 0.8 * kk) * (1.0 - 0.5 * calm);
        if (l == 0) emb0 = e; else emb1 = e;
      }
      if (uScene < 0.5) {
        float sl = l == 0 ? 9.0 : 4.0;
        vec2 gl2 = (p - par * (l == 0 ? 0.05 : 0.12)) * sl + vec2(T * 0.03 * sl + 0.5 * sin(T * 0.4 + fl2 * 2.0), T * (0.06 + 0.04 * fl2) * sl);
        vec2 lc = floor(gl2), lf = fract(gl2); float lr = h21(lc + 13.0 + fl2 * 7.0);
        if (lr > 0.82) {
          float an = T * (1.2 + 1.5 * lr) + lr * 30.0, ca = cos(an), sa = sin(an);
          vec2 ld = lf - vec2(0.3 + 0.4 * h21(lc + 2.3), 0.3 + 0.4 * h21(lc + 5.9)); ld = vec2(ca * ld.x + sa * ld.y, -sa * ld.x + ca * ld.y);
          float flip = 0.35 + 0.65 * abs(sin(T * (2.0 + 2.0 * lr) + lr * 9.0));                                   // it turns over as it falls
          vec3 lfc = vec3(0.55, 0.035, 0.012) * fall(0.75, 1.0, length(ld / vec2(0.11, 0.06 * flip + 0.01))) * (l == 0 ? 0.09 : 0.16) * (1.0 - 0.7 * calm) * (0.8 + 0.4 * uBass);
          if (l == 0) lv0 = lfc; else lv1 = lfc;
        }
      }
    }
    float mist = smoothstep(0.40, 0.85, fbm3(vec2(p.x * 1.3 + T * 0.022, p.y * 3.2 - T * 0.006) + par * 0.2)) * (uScene < 0.5 ? smoothstep(-0.9, -0.2, p.y) * fall(0.1, 0.6, p.y) : fall(-0.6, 0.2, p.y));
    vec3 mistC = (uScene < 0.5 ? vec3(0.060, 0.035, 0.025) : vec3(0.080, 0.025, 0.010)) * (0.8 + 0.3 * flk.y) * (1.0 - 0.5 * calm);
    vec3 c = far + fF;
    c = mid.rgb + (1.0 - mid.a) * c + fM;
    c += mistC * mist * 0.45 + emb0 + lv0;
    c = nea.rgb + (1.0 - nea.a) * c + fN;
    return c + emb1 + lv1;
  }`;

  // CHROME HALO (Classic's world): black space over a black mirror floor. A thin chrome ring stands round his head with a
  // crimson edge and a glint that runs round it, a finer bead of chrome inside; a dashed ring turns further out with
  // chrome beads riding it; a ring of points leans round him in depth; far haze and stars at two depths; two columns of
  // light far out at the sides. The kick flares the rings and sends a ring of light out across the floor.
  const W_CLASSIC = `
  const vec3 CR = vec3(1.0, 0.045, 0.03), CH = vec3(1.0, 0.96, 0.92);
  vec3 halo(vec2 q, vec2 c, float R, float T) {
    vec2 d = (q - c) * vec2(1.0, 0.84); float r = length(d), a = r > 1e-6 ? atan(d.y, d.x) : 0.0, kk = min(kicks(3.5), 1.5), px = 2.0 / uRes.y;
    float lit = 0.55 + 0.45 * cos(a - 1.9), glint = pow(0.5 + 0.5 * cos(a - T * 0.7), 24.0);                 // a key light from the top left, and a glint that runs round
    vec3 col = CH * exp(-P2((r - R) / (0.0025 + px))) * (0.22 + 0.55 * lit + 1.2 * glint) * (1.0 + 1.5 * kk) + CR * exp(-abs(r - R) * 28.0) * (0.035 + 0.10 * kk + 0.03 * uBass);
    col += CH * exp(-P2((r - R * 0.965) / (0.0018 + px))) * 0.10 * (0.5 + 0.5 * lit);
    float R2 = R * 1.32, fa = fract(a / 6.2831853 * 48.0 + T * 0.012), dash = smoothstep(0.30, 0.36, fa) * fall(0.80, 0.86, fa);
    col += (CR * 0.9 + CH * 0.15) * dash * exp(-P2((r - R2) / (0.004 + px))) * (0.12 + 0.30 * uLevel + 0.6 * kk);
    float arc = (fract(a / 6.2831853 * 6.0 - T * 0.03) - 0.5) * 6.2831853 / 6.0 * r;
    col += CH * exp(-(P2(r - R2) + P2(arc)) / 0.00004) * 0.6 * (1.0 + kk);                                           // chrome beads riding the dashed ring
    for (int i = 0; i < 4; i++) { float age = uKick[i].x, rr = R + age * 1.1; col += CR * uKick[i].y * exp(-age * 2.6) * exp(-P2((r - rr) / (0.005 + age * 0.03))) * 0.9; }
    return col;
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, hz = -0.58, R = clamp(uHeadR * 1.2, 0.50, 0.64), kk = min(kicks(3.5), 1.5), px = 2.0 / uRes.y; vec2 c = hd + vec2(0.0, 0.06);      // round his head: its top arc over the text area
    vec3 col = vec3(0.006, 0.0018, 0.0014) + CR * 0.05 * exp(-abs(p.y - hz) * 6.0) * (0.6 + 0.5 * uBass);
    if (p.y > hz) {
      col += CR * 0.012 * smoothstep(0.45, 0.85, fbm3((p - par * 0.3) * 1.6 + vec2(T * 0.01, 0.0)));                 // a far crimson haze
      col += halo(p, c, R, T);
      float psi = 0.35 * sin(T * 0.07), cphi = 0.22 + 0.06 * sin(T * 0.11);                                          // a ring of points leaning round him in depth
      vec2 e = p - c; e = vec2(cos(psi) * e.x + sin(psi) * e.y, -sin(psi) * e.x + cos(psi) * e.y);
      vec2 m = e / vec2(R * 1.75, R * 1.75 * cphi); float lm = length(m), am = lm > 1e-6 ? atan(m.y, m.x) : 0.0;
      float dots = smoothstep(0.55, 1.0, 0.5 + 0.5 * cos(am * 40.0 - T * 1.2));
      col += mix(CR, CH, 0.4) * exp(-P2((lm - 1.0) * R * 1.75 * cphi / (0.0025 + px))) * (0.05 + 0.25 * dots) * (m.y < 0.0 ? 1.0 : 0.35) * (1.0 + kk);
      for (int l = 0; l < 2; l++) {
        vec2 g = (p - par * (0.6 + 0.6 * float(l))) * (l == 0 ? 26.0 : 55.0), ci = floor(g); float r = h21(ci + 7.0 + float(l));
        if (r > (l == 0 ? 0.93 : 0.90)) col += CH * exp(-length(fract(g) - 0.5) * 30.0) * (l == 0 ? 0.05 : 0.025) * (0.7 + 0.3 * sin(T * (1.0 + 2.0 * r) + r * 60.0));
      }
      col += CH * 0.025 * exp(-P2((abs(p.x) - 0.53) / 0.025)) * smoothstep(hz, hz + 1.2, p.y) * (0.6 + 0.4 * uBass);       // two columns of light far out at the sides
    } else {
      float d = hz - p.y, z = 1.0 / (d + 0.03), x = (p.x - par.x * 0.6) * z;
      float gln = exp(-abs(fract(x * 0.9) - 0.5) * 2.0 / (0.010 * z)), gz = exp(-abs(fract(z * 0.35 - T * 0.08) - 0.5) / (0.004 * z * z));
      col += CR * (gln + gz) * 0.06 * exp(-d * 1.5) * (0.5 + 0.6 * uBass);
      float gl = step(0.985, h21(floor(vec2(x * 0.9, z * 0.35 - T * 0.08)))) * gln * gz;                              // a glint now and then where the lines cross
      col += CH * gl * 0.4 * exp(-d * 1.2);
      vec2 m = vec2(p.x + 0.004 * sin(p.y * 90.0 + T), 2.0 * hz - p.y);
      col += halo(m, c, R, T) * 0.30 * exp(-d * 2.0);                                                                 // the floor mirrors the rings
      for (int i = 0; i < 4; i++) { float age = uKick[i].x, rz = 0.5 + age * 9.0; col += CR * uKick[i].y * exp(-age * 2.0) * exp(-P2((z - rz) / (0.25 + age))) * 0.25 * exp(-d * 1.0); }
    }
    col += CR * exp(-abs(p.y - hz) * 140.0) * 0.30 * (0.7 + 0.4 * uBass);
    return col;
  }`;

  // REACTOR (Reactiv Core's world): gold and amber points on black, like the face. Five great orbit rings of points lean
  // round him and turn, a spiral of gold dust winds round the core's glow, gold dust rises at three depths, a floor of
  // points runs away below with a lit ring under him; the kick pulses the rings and the core.
  const W_CORE = `
  vec3 orbit(vec2 p, vec2 c, vec2 rad, float ang, float n, float spd) {
    vec2 d = p - c; float cs = cos(ang), sn = sin(ang); d = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
    vec2 m = d / rad; float lm = length(m), a = lm > 1e-6 ? atan(m.y, m.x) : 0.0, e = (lm - 1.0) * min(rad.x, rad.y);
    float dots = fall(0.0, 0.30, abs(fract(a / 6.2831853 * n + uTime * spd) - 0.5) * 2.0 * 0.9);
    float back = m.y > 0.0 ? 0.55 : 1.0;                                                                   // the far half of the ring is dimmer
    return vec3(1.30, 0.80, 0.30) * exp(-P2(e / 0.0045)) * (0.25 + 0.75 * dots) * back;
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, kk = min(kicks(3.0), 1.5), hz = -0.62;
    const vec3 GO = vec3(1.30, 0.80, 0.30), AM = vec3(1.25, 0.42, 0.06), WH = vec3(1.40, 1.25, 1.00);
    vec2 c = hd + vec2(0.0, 0.05), q = p - par * 0.5;
    float rc = length((p - c) * vec2(1.0, 0.8));
    vec3 col = vec3(0.006, 0.0025, 0.0010) + AM * 0.040 * exp(-rc * 2.2) * (0.6 + 0.5 * uBass + 0.6 * kk);
    float br = 0.07 + 0.08 * uLevel + 0.35 * kk;
    col += orbit(q, c, vec2(0.62, 0.19), -0.32 + 0.05 * sin(T * 0.10), 140.0, 0.010) * br;
    col += orbit(q, c, vec2(0.72, 0.15), 0.28 + 0.05 * sin(T * 0.08 + 1.0), 160.0, -0.008) * br * 0.85;
    col += orbit(q, c, vec2(0.50, 0.30), 1.25 + 0.06 * sin(T * 0.07 + 2.0), 110.0, 0.014) * br * 0.70;
    col += orbit(p - par * 0.3, c, vec2(0.95, 0.12), -0.12 + 0.04 * sin(T * 0.05), 220.0, 0.005) * br * 0.45;      // two wide, far ones
    col += orbit(p - par * 0.3, c, vec2(0.86, 0.24), 0.62 + 0.04 * sin(T * 0.06 + 3.0), 200.0, -0.006) * br * 0.40;
    // a spiral of gold dust winding round the core
    vec2 dc = (p - c) * vec2(1.0, 1.2); float rr = length(dc), aa = rr > 1e-6 ? atan(dc.y, dc.x) : 0.0;
    float arm = exp(-P2((fract(aa / 6.2831853 * 2.0 - log(max(rr, 0.02)) * 1.6 + T * 0.03) - 0.5) * 5.0)) * smoothstep(0.30, 0.55, rr) * fall(0.70, 1.10, rr);
    vec2 sg = p * 90.0, si = floor(sg); float sr = h21(si + 2.7);
    if (sr > 0.75) col += GO * exp(-length(fract(sg) - 0.5) * 9.0) * arm * 0.20 * (0.7 + 0.5 * uMid + kk);
    for (int l = 0; l < 3; l++) {
      float fl = float(l), sc = l == 0 ? 7.0 : l == 1 ? 15.0 : 30.0; vec2 g = (p - par * (0.3 + 0.4 * fl)) * sc + vec2(fl * 5.1 + 0.3 * sin(T * 0.2 + fl), -T * (0.05 + 0.03 * fl) * sc); vec2 ci = floor(g), f = fract(g);
      float r = h21(ci + fl * 19.0);
      if (r > 0.80) { float d = length(f - vec2(0.25 + 0.5 * h21(ci + 2.0), 0.25 + 0.5 * h21(ci + 5.0))); col += mix(GO, WH, step(0.97, r)) * exp(-d * d * (l == 0 ? 120.0 : 400.0)) * (l == 0 ? 0.10 : 0.30) * (0.55 + 0.45 * sin(T * (1.0 + 2.0 * r) + r * 50.0)) * (0.7 + 0.6 * uHigh); }
    }
    if (p.y < hz) {
      float d = hz - p.y, z = 1.0 / (d + 0.04); vec2 fg = vec2((p.x - par.x * 0.6) * z * 2.0, z * 1.2 - T * 0.35);
      vec2 ff = fract(fg) - 0.5; float dot2 = exp(-dot(ff, ff) * 90.0 * min(z, 8.0));
      col += mix(AM, GO, 0.5) * dot2 * exp(-d * 1.2) * 0.12 * (0.6 + 0.6 * uBass + kk);
      float ringF = exp(-P2((length(vec2((p.x - c.x) * 1.0, (p.y - hz + 0.05) * 6.0)) - 0.45) / 0.012));            // a lit ring on the floor under him
      col += GO * ringF * 0.10 * (0.6 + 0.6 * uBass + kk);
    }
    col += GO * exp(-abs(p.y - hz) * 120.0) * 0.12 * (0.7 + 0.5 * uBass);
    return col;
  }`;

  // CABLE ABYSS (Quantum Flow's world, in its own violet and gold): a deep violet dark with fog at two depths and soft
  // shafts of light from above; glowing cables hang from above at the sides at two depths and sway, kicks run down them
  // as beads of light; gold glitter at two depths.
  const W_QUANTUM = `
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime;
    const vec3 VI = vec3(0.36, 0.09, 1.65), GO = vec3(1.75, 0.95, 0.10), VD = vec3(0.05, 0.012, 0.16);
    vec3 col = VD * 0.06 + VD * 0.30 * exp(-(p.y + 1.0) * 1.8) * (0.7 + 0.5 * uBass) + VI * 0.02 * exp(-length((p - hd) * vec2(1.0, 0.7)) * 2.5);
    float fog = fbm3(vec2((p.x - par.x * 0.3) * 2.0 + T * 0.02, p.y * 1.5 - T * 0.03)), fog2 = fbm3(vec2((p.x - par.x * 0.9) * 3.5 - T * 0.035, p.y * 2.4 + T * 0.02) + 3.0);
    col += VD * 0.25 * smoothstep(0.45, 0.85, fog) * exp(-(p.y + 1.0) * 0.8) + VD * 0.18 * smoothstep(0.50, 0.85, fog2) * exp(-(p.y + 1.0) * 1.2);
    for (int s = 0; s < 3; s++) {                                                                       // soft shafts of light from above
      float fs = float(s), sx = -0.42 + 0.42 * fs + 0.05 * sin(T * 0.07 + fs * 2.0), wd = 0.05 + 0.03 * fs;
      col += VI * 0.012 * exp(-P2((p.x - par.x * 0.4 - sx - (1.0 - p.y) * (0.12 - 0.12 * fs)) / wd)) * smoothstep(-0.6, 1.0, p.y) * (0.6 + 0.4 * uLevel);
    }
    for (int i = 0; i < 11; i++) {
      float fi = float(i), r = h21(vec2(fi, 4.2)), side = mod(fi, 2.0) < 0.5 ? -1.0 : 1.0, deep = i < 7 ? 1.0 : 0.45;
      float x0 = side * (0.20 + 0.36 * fract(r * 7.7 + fi * 0.21)), kp = i < 7 ? 0.4 + 0.8 * r : 0.20 + 0.15 * r;
      vec2 q = p - par * kp; float hang = 1.0 - q.y;
      float x = x0 + (0.04 + 0.05 * r) * sin(q.y * (1.2 + r) + T * (0.35 + 0.2 * r) + fi * 1.7) * hang * 0.6 + 0.02 * sin(q.y * 5.0 + T * 0.9 + fi);
      float end = -0.25 - 0.55 * fract(r * 3.1), on = smoothstep(end - 0.02, end + 0.08, q.y);
      float d = abs(q.x - x), w = (0.0035 + 0.003 * r) * deep, px = 2.0 / uRes.y;
      vec3 cc = mod(fi, 3.0) < 1.0 ? GO : VI;
      float bead = 0.0;
      for (int k = 0; k < 3; k++) { float age = uKick[k].x; bead += uKick[k].y * exp(-age * 1.2) * exp(-P2((1.0 - q.y) - age * 1.8 - 0.1 * r) * 90.0); }
      col += (cc * exp(-P2(d / (w + px))) * (0.30 + 0.25 * uLevel + 2.5 * bead) + cc * exp(-d * 30.0) * (0.025 + 0.12 * bead)) * on * (0.55 + 0.45 * r) * deep;
      col += mix(cc, vec3(1.3, 1.2, 1.4), 0.5) * exp(-length(q - vec2(x, end + 0.03)) * 60.0) * 0.35 * smoothstep(0.0, 1.0, on + 0.2) * deep;
    }
    for (int l = 0; l < 2; l++) {
      vec2 g = (p - par * (0.7 + 0.5 * float(l))) * (l == 0 ? 30.0 : 60.0), ci = floor(g), f = fract(g); float r = h21(ci + 9.0 + float(l) * 3.0);
      if (r > 0.90) { float d = length(f - vec2(0.2 + 0.6 * h21(ci + 1.0), 0.2 + 0.6 * h21(ci + 3.0))); col += GO * exp(-d * d * 500.0) * (l == 0 ? 0.30 : 0.15) * (0.5 + 0.5 * sin(T * (2.0 + 3.0 * r) + r * 80.0)) * (0.6 + 0.8 * uHigh); }
    }
    return col * 0.9;
  }`;

  // ------------------------------------------------------------------------------------------------ the list
  // the painted worlds' fires: [u, v from the top left of the 1080 x 1920 picture, size (picture heights), layer
  // 0 far / 1 mid / 2 near, v of what it stands on]; kind: 0 lit paper (glow only), 1 lit doors, 2 a flame (drawn here).
  // From tools/v9/blender_bg_layers.py --plan (the same projection Blender checks, worlds/<name>-fires.json).
  const SHRINE_FIRES = [[0.0078, 0.5821, 0.0404, 2, 0.8066], [0.9387, 0.5821, 0.0404, 2, 0.8066], [0.2831, 0.6008, 0.0105, 1, 0.6593], [0.7169, 0.6008, 0.0105, 1, 0.6593], [0.3112, 0.5514, 0.0092, 1, 0.6024], [0.6888, 0.5514, 0.0092, 1, 0.6024], [0.3329, 0.5134, 0.0081, 1, 0.5585], [0.6671, 0.5134, 0.0081, 1, 0.5585], [0.3501, 0.4832, 0.0073, 1, 0.5237], [0.6499, 0.4832, 0.0073, 1, 0.5237], [0.3641, 0.4540, 0.0066, 1, 0.4907], [0.6359, 0.4540, 0.0066, 1, 0.4907], [0.3757, 0.4340, 0.0060, 1, 0.4676], [0.6243, 0.4340, 0.0060, 1, 0.4676], [0.3622, 0.4255, 0.0061, 1, 0.4595], [0.6378, 0.4255, 0.0061, 1, 0.4595], [0.3322, 0.3687, 0.0082, 1, 0.4425], [0.6678, 0.3687, 0.0082, 1, 0.4425], [0.5000, 0.4107, 0.0400, 1, 0.4468]];
  const SHRINE_KIND = SHRINE_FIRES.map((f, i) => (i === SHRINE_FIRES.length - 1 ? 1 : 0));
  const HALL_FIRES = [[0.9131, 0.6681, 0.1522, 2, 0.8524], [0.0299, 0.6681, 0.1522, 2, 0.8524], [0.1340, 0.5996, 0.0392, 1, 0.6633], [0.8660, 0.5996, 0.0392, 1, 0.6633], [0.2854, 0.5915, 0.0230, 1, 0.6289], [0.7146, 0.5915, 0.0230, 1, 0.6289], [0.3482, 0.5881, 0.0163, 1, 0.6146], [0.6518, 0.5881, 0.0163, 1, 0.6146], [0.4215, 0.5615, 0.0141, 0, 0.5968], [0.5785, 0.5615, 0.0141, 0, 0.5968]];
  const HALL_KIND = HALL_FIRES.map(() => 2);
  const LAYERS = (n) => [n + '-far.webp', n + '-mid.webp', n + '-near.webp', n + '-glow.webp'];
  // tint = the light the face takes from it (mask-mood.js's tints; R >= G >= B, the warm rule); none = the face's own.
  const WORLDS = {
    storm: { label: 'Crimson Storm', kind: 'music', fs: STORM, tint: { shade: [1.15, 0.040, 0.030], shade2: [1.25, 0.34, 0.06], key: [1.12, 0.98, 0.88], accent: [1.25, 0.85, 0.55] } },
    'neon-city': { label: 'Neon City', kind: 'music', fs: CITY, imgs: ['neon-light.webp', 'neon-shape.webp', 'neon-glow.webp'], lin: [0, 1, 1], words: true, extra: rigLight('neon-city'), cool: 0.6, plain: 'neon-city-plain', tint: { shade: [1.15, 0.035, 0.03], shade2: [1.25, 0.36, 0.05], key: [1.20, 0.90, 0.62], accent: [1.35, 0.74, 0.18] } },
    aurora: { label: 'Ember Aurora', kind: 'music', fs: AURORA, imgs: ['aurora-light.webp', 'aurora-shape.webp', 'aurora-glow.webp'], lin: [0, 1, 1], extra: placeLight('aurora'), cool: 0.5, plain: 'aurora-plain', tint: { shade: [1.10, 0.08, 0.03], shade2: [1.30, 0.62, 0.10], key: [1.20, 1.02, 0.78], accent: [1.30, 0.95, 0.50] } },
    matrix: { label: 'Crimson Matrix', kind: 'tech', fs: MATRIX, glyphs: true, tint: { shade: [1.10, 0.030, 0.02], shade2: [1.20, 0.16, 0.05], key: [1.15, 0.94, 0.82], accent: [1.25, 0.50, 0.20] } },
    circuit: { label: 'Crimson Circuit', kind: 'tech', fs: CIRCUIT, imgs: ['circuit-light.webp', 'circuit-shape.webp', 'circuit-glow.webp'], lin: [0, 1, 1], words: true, extra: placeLight('circuit'), cool: 0.35, plain: 'circuit-plain', tint: { shade: [1.05, 0.05, 0.03], shade2: [1.15, 0.40, 0.10], key: [1.12, 1.08, 1.02], accent: [1.15, 1.10, 1.00] } },
    shrine: { label: 'Crimson Shrine', kind: 'painted', fs: PAINTED, imgs: LAYERS('shrine'), scene: 0, fires: SHRINE_FIRES, fireKind: SHRINE_KIND, tint: { shade: [1.15, 0.20, 0.06], shade2: [1.25, 0.55, 0.12], key: [1.25, 0.98, 0.70], accent: [1.25, 1.00, 0.70] } },
    hall: { label: 'Ember Hall', kind: 'painted', fs: PAINTED, imgs: LAYERS('hall'), scene: 1, fires: HALL_FIRES, fireKind: HALL_KIND, tint: { shade: [1.25, 0.14, 0.03], shade2: [1.35, 0.45, 0.06], key: [1.30, 1.00, 0.62], accent: [1.35, 1.08, 0.70] } },
    'world-classic': { label: 'Chrome Halo', kind: 'face', face: 'classic', fs: W_CLASSIC },
    'world-core': { label: 'Reactor', kind: 'face', face: 'core', fs: W_CORE },
    'world-quantum': { label: 'Cable Abyss', kind: 'face', face: 'quantum', fs: W_QUANTUM },
  };
  // the drawing a place had before it was one: what shows when a picture or the program of the new one cannot be had (never offered, not in the lists)
  const PLAIN = (name, of, fs) => Object.defineProperty(WORLDS, name, { value: { label: WORLDS[of].label, kind: WORLDS[of].kind, fs, tint: WORLDS[of].tint }, enumerable: false });
  PLAIN('neon-city-plain', 'neon-city', CITY_PLAIN); PLAIN('circuit-plain', 'circuit', CIRCUIT_PLAIN); PLAIN('aurora-plain', 'aurora', AURORA_PLAIN);
  const PAINT_SWAY = 1 / (0.416 * 0.08 * 1.10);      // WORLDS MUSIC: a sway of the frame -> the lens drift that slides the painted near layer (PK[2], OS) that far
  const OS = 1.10, PK = [0.012, 0.035, 0.08];       // the painted layers' overscan (tools/v9/blender_bg_layers.py) and how far each drifts
  // what the pickers offer, in this order ('face-world' = the world of the face that is on). A world taken out of this
  // list still draws when asked for by name (an old saved setting), it is only not offered. (To take one out: here and
  // js/logic.js MASK_WORLDS, the control page's copy.)
  const LISTED = ['storm', 'neon-city', 'aurora', 'matrix', 'circuit', 'shrine', 'hall', 'face-world'];
  // ============================================================================================ SCENE BACKGROUNDS
  // Seven scenes (his ask, 2026-11-26: "a background that looks like heaven, one looks like hell, one looks like the
  // middle of the ocean, one when it looks like you're in the middle of a hurricane, maybe one with a twister in the back
  // of us, maybe one that looks like a nice beach, and one that looks like the Arctic"). Natural colours (his ruling for
  // these seven: sky and sea blue, palm green, snow white); Hell stays crimson and orange, Heaven warm gold-white.
  // Each is built of:
  //   - painted depth layers from Blender (tools/v9/blender_scenes.py: Cycles, real volumetric clouds lit by the sun,
  //     terrain, icebergs, palms, rocks), assets/scenes/<name>-far.webp and -near.webp, rendered with a clear sky so this
  //     file paints and moves the sky, the sea and the lava itself; the clouds' alpha is the mask for light shafts
  //     through their gaps and for lightning inside them; the near layer slides more than the far one (parallax);
  //   - one full-screen shader of its own (Gerstner seas with the sky and the clouds in them, lava, flames, a turning
  //     funnel, a churning spiral, aurora), drawn opaque over mask-looks.js's Black, in the same HDR scene (the face, its
  //     bloom and its grade sit on it as on the others; worlds' layers are "untoned" so they show as Blender made them);
  //   - one draw of GPU particles (embers and ash, rain and leaves, snow, spray, debris, motes: 5 000 to 30 000 each,
  //     no state, every one placed from its number and the clock).
  // The music: the kicks flash and burst, the bass swells; with no music every scene is calm, finite and still alive.
  // Bright detail stays out of the phone's text area (x 60-930, y 200-1436): inside it everything is held under a soft
  // cap and the particles are dimmed; the defining things sit at the edges, high and low.
  // Warm-up (review I2): a pick compiles both programs (in parallel where KHR_parallel_shader_compile is there) and
  // decodes both pictures BEFORE the page burns the scene in (warm(): 1 ready, 0 still warming, -1 cannot: the page
  // keeps the background that was on). Leaving a scene deletes its textures; programs stay cached (7 at most).
  // Shaders: our own code. h21/h22/h31 "Hash without Sine" by Dave Hoskins (MIT); hu is "lowbias32" by Chris Wellons
  // (public domain); the exp(sin) wave shape is the well-known peaked-wave trick, written here from scratch.
  const SCENE_DIR = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/mask\/v9\/[^/]*$/, 'assets/scenes/') : 'assets/scenes/';
  const SPRE = `#version 300 es
  precision highp float; precision highp int;
  in vec2 vUv; out vec4 o;
  uniform float uTime, uBass, uMid, uHigh, uLevel, uAspect, uViz, uFlow, uSwell, uOn, uCap;
  uniform vec2 uHead; uniform vec3 uCam; uniform vec4 uHole; uniform vec2 uKick[8]; uniform float uAway;
  uniform vec4 uCamK;                 // x 12 / focal, y the horizon, z / w how far the far / near layer slide with the lens
  uniform vec2 uLOn;                  // the far / near picture is there (1) or not (0)
  uniform sampler2D uFar, uNear;
  uniform vec4 uMus;                  // WORLDS MUSIC (MOTION): xy the near layer's sway (of the frame), z its breath (a scale), w the music's energy 0..1; all 0 without music
  uniform float uMFlow;               // a clock that runs only while music plays (the energy, summed): what speeds up with the music takes it
  #define P2(x) ((x) * (x))
  vec2 PAR;
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float n3(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    float a = mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y);
    float b = mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y);
    return mix(a, b, f.z);
  }
  float fbm(vec2 x) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(x); x = x * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
  float fbm3o(vec2 x) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * n2(x); x = x * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
  float kicks(float rate) { float s = 0.0; for (int i = 0; i < 8; i++) s += uKick[i].y * exp(-uKick[i].x * rate); return s; }
  float safeZone(vec2 p) { vec2 d = max(vec2(-0.50, -0.50) - p, p - vec2(0.41, 0.79)); return 1.0 - smoothstep(-0.03, 0.10, max(d.x, d.y)); }
  float at2(float y, float x) { return abs(x) + abs(y) < 1e-6 ? 0.0 : atan(y, x); }
  float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0); return length(pa - ba * h); }
  float bolt(vec2 p, vec2 a, vec2 b, float seed) {
    float d = 1e3; vec2 pr = a;
    for (int i = 1; i <= 8; i++) { float t = float(i) / 8.0; vec2 nx = mix(a, b, t); nx.x += (h21(vec2(seed, float(i))) - 0.5) * 0.11 * (i < 8 ? 1.0 : 0.0); d = min(d, seg(p, pr, nx)); pr = nx; }
    return d;
  }
  // what Blender rendered, back through the page's own grade (mask-gl.js FINAL: the contrast curve, then the shoulder)
  vec3 untone(vec3 l) {
    vec3 x = clamp(l, 0.0, 0.985);
    for (int i = 0; i < 2; i++) { vec3 f = 0.65 * x + 0.35 * x * x * (3.0 - 2.0 * x) - l; x = clamp(x - f / (0.65 + 2.1 * x * (1.0 - x)), 0.0, 0.985); }
    float t = max(max(x.r, x.g), max(x.b, 1e-4));
    return x * (-log(1.0 - t) / t);
  }
  // a pixel in a layer's own frame (the frame Blender rendered): slid with the lens by f, zoomed 6 % so no edge shows
  vec2 lp(float f) { float k = f / max(uCamK.w, 1e-3); vec2 u = (vUv - 0.5) / (1.06 * (1.0 + uMus.z * k)) + PAR * f + uMus.xy * k; return vec2(u.x * 2.0 * uAspect, u.y * 2.0); }      // (WORLDS MUSIC: the layers sway and breathe with the music, the near one most)
  vec2 qtex(vec2 q) { return vec2(0.5 + q.x / (2.0 * uAspect), 0.5 - q.y * 0.5); }
  vec4 farAt(vec2 q) { return texture(uFar, qtex(q)) * uLOn.x; }
  vec4 nearAt(vec2 q) { return texture(uNear, qtex(q)) * uLOn.y; }
  vec3 over(vec3 c, vec4 l) { return mix(c, untone(l.rgb), l.a); }
  vec3 ray(vec2 q) { return normalize(vec3(q.x * uCamK.x, (q.y - uCamK.y) * uCamK.x, 1.0)); }
  vec2 scr(vec3 d) { float z = max(d.z, 1e-3); return vec2(d.x / z / uCamK.x, d.y / z / uCamK.x + uCamK.y); }
  vec3 scene(vec2 p, vec2 hd, float calm);
  void main() {
    vec2 p = vUv * 2.0 - 1.0; p.x *= uAspect; vec2 hd = vec2(uHead.x * uAspect, uHead.y);
    PAR = clamp(vec2(uCam.x, uCam.y + 0.5) * 0.416, vec2(-0.2), vec2(0.2));
    float calm = safeZone(p);
    vec3 col = scene(p, hd, calm);
    float m = max(col.r, max(col.g, col.b));
    vec2 dz = max(vec2(-0.50, -0.50) - p, p - vec2(0.41, 0.79)); float cz = 1.0 - smoothstep(-0.14, 0.22, max(dz.x, dz.y));
    col *= mix(1.0, uCap * (1.0 - exp(-m / uCap)) / max(m, 1e-4), cz);      // the text area: a soft cap (a wide feather, never a box), colour kept
    vec2 fe = (p - hd) * vec2(1.30, 0.86);
    col *= mix(0.22 + 0.78 * max(smoothstep(0.20, 0.74, length(fe)), uAway), 0.30, uViz);      // darker straight behind the face
    if (uHole.w > 0.0) { float hr = max(uHole.z, 1e-3); col *= 1.0 - uHole.w * (1.0 - smoothstep(hr * 0.93, hr * 1.03, length(p - vec2(uHole.x * uAspect, uHole.y)))); }
    o = vec4(max(col, vec3(0.0)) * uOn, 1.0);
  }
  `;
  // a sea of peaked Gerstner-like waves: OW[i] = (direction x, direction z, wavelength m, height m); g = the slope
  const SEA = `
  float seaH(vec2 x, float amp, out vec2 g) {
    float h = 0.0; g = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      vec4 w = OW[i]; float k = 6.2831853 / w.z, om = sqrt(9.81 * k);
      float th = k * dot(w.xy, x) - om * uTime + float(i) * 1.7, e = exp(sin(th) - 1.0);
      h += w.w * amp * e; g += w.w * amp * e * cos(th) * k * w.xy;
    }
    return h;
  }
  // where the ray from the lens (at height ch) meets the waves: t, the slope, the height
  float seaHit(vec3 d, float ch, float amp, out vec2 g, out float h) {
    float t = ch / max(-d.y, 1e-4); h = 0.0;
    for (int i = 0; i < 4; i++) { h = seaH(d.xz * t, amp, g); t = max(ch - h, 0.05) / max(-d.y, 1e-4); }
    return t;
  }
  vec3 seaN(vec2 g, vec2 x, float t, float fine) {
    vec3 n = vec3(-g.x, 1.0, -g.y);
    vec2 r = x * 0.9 + vec2(uTime * 0.35, uTime * 0.21);
    float a = n2(r), bx = n2(r + vec2(0.07, 0.0)), bz = n2(r + vec2(0.0, 0.07));
    n.xz -= vec2(bx - a, bz - a) * fine * (1.0 - smoothstep(8.0, 70.0, t));
    return normalize(mix(normalize(n), vec3(0.0, 1.0, 0.0), smoothstep(50.0, 1400.0, t)));
  }
  float fres(vec3 n, vec3 d) { float x = 1.0 - max(dot(n, -d), 0.0), x2 = x * x; return 0.02 + 0.98 * x2 * x2 * x; }
  `;

  // HEAVEN: high over a sea of cloud with walls of cumulus rising up both sides into a golden-white light just above
  // the top of the picture; its shafts come down through the gaps of the clouds; mist rolls over the cloud sea; golden
  // motes rise. A kick: a ring of light rolls out from the light and the shafts flare. The bass: the light swells.
  const S_HEAVEN = `
  vec3 scene(vec2 p, vec2 hd, float calm) {
    float T = uTime, K = kicks(2.5);
    vec2 dr = vec2(sin(T * 0.045), 0.6 * sin(T * 0.031 + 1.3));      // (Meshy 7.5, Dec 3: a slow drift of its own, the near layer most: depth while he is still)
    vec2 q = lp(uCamK.z) + dr * 0.006, qn = lp(uCamK.w) + dr * 0.022;
    vec2 dq = (0.004 + 0.003 * uMus.w) * vec2(sin(T * 0.05 + q.y * 2.0 + uMFlow * 0.35), cos(T * 0.04 + q.x * 3.0 + uMFlow * 0.30));      // (WORLDS MUSIC: the clouds drift further and faster in the music)
    vec4 F = mix(farAt(q + dq), textureLod(uFar, qtex(q + dq), 2.5) * uLOn.x, 1.0 - smoothstep(0.30, 0.50, q.y)), N = nearAt(vec2(qn.x * 0.93 - 0.012, qn.y) + vec2(0.010 * sin(T * 0.031), 0.004 * sin(T * 0.023)));      // (look-fix round: the angels a little apart, their wingtips off his jaw)
    vec2 L = vec2(0.02 + 0.03 * sin(T * 0.02), 1.10);
    float dl = length((q - L) * vec2(1.0, 0.85));
    vec3 sky = mix(vec3(0.24, 0.13, 0.05), vec3(0.62, 0.40, 0.19), smoothstep(-0.9, 1.0, q.y));      // (Meshy 7.5 fix round: deeper, so the heroes stand against it)
    float glow = exp(-dl * 3.2), core = exp(-dl * 7.0);
    sky += vec3(1.3, 0.95, 0.55) * glow * (1.0 + 0.10 * uSwell) + vec3(3.5, 3.0, 2.2) * core;      // (look-fix round, Dec 3: the light holds; only its shafts and ring answer a kick)
    sky *= 0.88 + 0.16 * fbm(q * vec2(1.4, 2.2) + vec2(uFlow * 0.004, -uFlow * 0.002));
    // (fix round, Dec 3: the clouds have form. Each is shaded by the cloud between it and the light, so the undersides go
    // warm grey and the tops catch the gold; the walls and the cloud sea read as clouds, not as a cream fog)
    vec2 toL = L - q; float lq = max(length(toL), 1e-3);
    float sh1 = textureLod(uFar, qtex(q + toL / lq * 0.05), 2.0).a, sh2 = textureLod(uFar, qtex(q + toL / lq * 0.12), 3.0).a, cs = clamp(0.55 * sh1 + 0.45 * sh2, 0.0, 1.0) * uLOn.x;
    float hs = smoothstep(0.90, 1.0, F.a); vec3 cl = untone(F.rgb) * mix(vec3(1.0), vec3(0.42, 0.31, 0.20), cs * 0.85 * (1.0 - 0.8 * hs)) + vec3(1.10, 0.85, 0.50) * (1.0 - cs) * glow * 0.35;
    // (look-fix round, Dec 3: the cloud toward the mock's amber, not a cream wash: hardest in the side bands behind the
    // columns; the heroes keep most of their own colour)
    float sb = smoothstep(0.26, 0.50, abs(p.x)) * smoothstep(-0.62, -0.40, p.y) * (1.0 - smoothstep(0.50, 0.70, p.y));
    cl *= mix(vec3(0.84, 0.48, 0.20) * (1.0 - 0.26 * sb), vec3(0.96, 0.88, 0.76), hs);
    vec3 col = mix(sky * 0.85, cl, F.a);
    float sh = 0.0, j = h21(gl_FragCoord.xy);
    for (int i = 0; i < 20; i++) { float t = (float(i) + j) / 20.0; sh += 1.0 - textureLod(uFar, qtex(q + toL * t), 3.0).a * uLOn.x; }
    sh /= 20.0;
    float ang = at2(q.x - L.x, L.y - q.y);
    float streak = 0.55 + 0.45 * fbm3o(vec2(ang * 7.0 + 3.0, T * 0.04 + uFlow * 0.003 + uMFlow * 0.10));
    streak *= 1.0 + 0.24 * uMus.w * (n2(vec2(ang * 23.0, uMFlow * 1.3)) - 0.5);      // (WORLDS MUSIC: the shafts turn faster and shimmer, light moved from shaft to shaft, never added)
    float rays = sh * streak * exp(-dl * 0.9) * (0.9 + 0.2 * uSwell), kr = sh * streak * exp(-dl * 0.9) * 0.28 * K * (1.0 - F.a);      // (look-fix round: a kick flares the shafts in the gaps, never the heroes or the cloud)
    col += vec3(1.0, 0.72, 0.36) * (rays * (1.0 - 0.75 * F.a) + kr) * 1.15;      // the shafts in the gaps, not a veil over the gates
    float ring = 0.0;
    for (int i = 0; i < 4; i++) { float a = uKick[i].x, s = uKick[i].y; ring += s * exp(-a * 2.2) * exp(-P2((dl - 0.15 - a * 1.25) * 6.0)); }
    col += vec3(1.3, 1.05, 0.65) * ring * 0.45 * (1.0 - 0.85 * F.a);
    float mist = smoothstep(0.42, 0.85, fbm(vec2(q.x * 2.2 - uFlow * 0.010, q.y * 4.5 + 1.7))) * (1.0 - smoothstep(-0.95, -0.35, q.y));
    col = mix(col, vec3(0.90, 0.58, 0.27) * (0.8 + 0.4 * glow), mist * 0.30);
    col *= 1.0 - 0.32 * (1.0 - smoothstep(-0.62, -0.40, p.y)) * smoothstep(0.14, 0.30, abs(p.x));      // (look-fix round: the cloud behind the angels a shade darker)
    N.rgb *= 1.0 - 0.22 * smoothstep(0.30, 0.54, abs(p.x)) * (1.0 - smoothstep(-0.55, -0.35, p.y));      // (look-fix round: the angels lit from the gate's side, their outer sides in shade)
    col = over(col, N);
    col += vec3(1.0, 0.82, 0.5) * rays * 0.12 * N.a;
    float e = length((p - hd - vec2(0.0, -0.015)) / vec2(0.48, 0.59));      // (look-fix round: a warm dark contact halo round his face, so his aura and rim glow read on it)
    return col * mix(vec3(0.44, 0.36, 0.28), vec3(1.0), max(smoothstep(1.0, 1.30, e), uAway));
  }`;

  // HELL: a lake of fire to the horizon (flowing crust, glowing cracks, a heat haze over it), black spires standing in
  // it (the far layer), a dark red sky of smoke whose bellies the lake lights, flames licking up both edges of the picture
  // over the near crags; embers rise in thousands, ash drifts down. A kick: the lake flares, the flames surge, embers burst.
  const S_HELL = `
  vec3 lava(vec2 q, float K) {
    vec3 d = ray(q); float t = 8.0 / max(-d.y, 1e-3); vec2 w = vec2(d.x, d.z) * t;
    vec2 u = w * vec2(0.030, 0.022) + vec2(0.0, uFlow * 0.020 + uMFlow * 0.030);      // (WORLDS MUSIC: the lake flows faster on the loud parts)
    vec2 wp = vec2(fbm(u * 1.3 + vec2(uTime * 0.010, 0.0)), fbm(u * 1.3 + vec2(7.1, -uTime * 0.008)));
    float c = fbm(u * 2.0 + wp * 1.6 - vec2(0.0, uTime * 0.02));
    float cr = 1.0 - abs(2.0 * fbm(u * 4.0 + wp * 2.0 + 3.3) - 1.0);
    float heat = smoothstep(0.62, 0.95, cr) * (0.6 + 0.6 * c) + smoothstep(0.55, 0.85, c) * 0.5;
    float far = smoothstep(40.0, 600.0, t);
    heat = mix(heat, 0.38, far) * (0.8 + 0.45 * uSwell + 0.9 * K);
    vec3 hot = mix(vec3(0.5, 0.04, 0.005), vec3(2.4, 0.55, 0.06), smoothstep(0.2, 0.7, heat));
    hot = mix(hot, vec3(4.0, 2.0, 0.6), smoothstep(0.75, 1.2, heat));
    return mix(vec3(0.035, 0.010, 0.006), hot, smoothstep(0.08, 0.6, heat)) + vec3(0.25, 0.035, 0.008) * far;
  }
  vec3 hsky(vec2 q, float K) {
    float h = q.y - uCamK.y;
    vec3 c = mix(vec3(0.75, 0.10, 0.02), vec3(0.10, 0.012, 0.006), smoothstep(0.0, 0.55, h));
    c = mix(c, vec3(0.014, 0.003, 0.002), smoothstep(0.5, 1.4, h));
    vec2 u = q * vec2(1.4, 1.9) + vec2(0.0, -uFlow * 0.012);
    vec2 wp = vec2(fbm3o(u * 1.2 + uTime * 0.010), fbm3o(u * 1.2 + vec2(5.3, 0.0) - uTime * 0.012));
    float s = fbm(u + wp * 1.4);
    c *= (0.35 + 1.1 * s) * 0.65 * (1.0 - 0.75 * smoothstep(0.5, 1.1, h));
    c += vec3(1.1, 0.22, 0.03) * P2(s) * exp(-h * 3.2) * (0.5 + 0.5 * uSwell + 0.8 * K);      // (look-fix round: the smoke round the skull near black)
    return c;
  }
  const vec2 GLO = vec2(2.6, 2.1); const vec4 EYE = vec4(-0.080, 0.760, 0.080, 0.021), JAW = vec4(0.0, 0.614, 0.034, 0.75);      // (look-fix round: the far rock's light; the skull's eyes, jaw)
  vec3 flames(vec2 p, float K) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? -1.0 : 1.0, e = uAspect - side * p.x;
      float reach = (i == 0 ? 0.11 : 0.20) * (1.0 + 0.35 * K + 0.15 * uSwell);
      vec2 u = vec2(p.x * 5.0 + side * 2.0, p.y * 2.2 - uTime * 1.6 - uFlow * 0.05);
      float n = fbm(u + vec2(fbm3o(u * 0.7 + side * 3.0) * 1.2, 0.0));
      float v = (p.y + 1.0) / (1.9 * (1.0 - smoothstep(0.0, reach, e)) + 0.25);
      float f = 1.0 - v + (n - 0.5) * 1.1;
      float a = smoothstep(0.15, 0.75, f) * (1.0 - smoothstep(reach * 0.6, reach * 1.6, e));
      c += mix(vec3(0.9, 0.08, 0.01), vec3(3.2, 1.1, 0.15), smoothstep(0.3, 0.9, f)) * a + vec3(1.8, 0.9, 0.25) * smoothstep(0.85, 1.2, f) * a;
    }
    return c * (0.85 + 0.5 * K);
  }
  vec3 scene(vec2 p, vec2 hd, float calm) {
    float K = kicks(3.0), hz = uCamK.y;
    vec2 dr = vec2(sin(uTime * 0.045), 0.6 * sin(uTime * 0.031 + 1.3));      // (Meshy 7.5, Dec 3: the slow drift, as Heaven's)
    vec2 q = lp(uCamK.z) + dr * 0.006, qn = lp(uCamK.w) + dr * 0.022;
    q.x += 0.0025 * (1.0 + 1.2 * uMus.w) * sin(q.y * 70.0 + uTime * 4.0 + uMFlow * 3.0) * exp(-abs(q.y - hz) * 5.0);      // (WORLDS MUSIC: the heat over the lake shimmers harder)
    vec4 F = farAt(q), N = nearAt(qn);
    vec3 col = q.y > hz ? hsky(q, K) : lava(q, K);
    col += vec3(1.2, 0.25, 0.04) * exp(-abs(q.y - hz) * 40.0) * (0.6 + 0.4 * uSwell + 0.5 * K);
    // (look-fix round, Dec 3) the far set is obsidian lit by the lake: its dark faces near-black red, what the lake lights
    // (brows, cheekbones, fangs, ribs) crimson-orange, never tan
    vec3 fc = untone(F.rgb); float fv = max(fc.r, max(fc.g, fc.b));
    col = mix(col, mix(fc * vec3(0.50, 0.24, 0.18), vec3(1.25, 0.36, 0.06) * min(fv * GLO.x, GLO.y), smoothstep(0.10, 0.45, fv)), F.a);
    float hm = smoothstep(0.10, 0.45, fc.r - 1.6 * fc.b) * smoothstep(0.15, 0.60, fc.r) * F.a;      // (Meshy 7.5: the heroes' glowing cracks
    col += fc * hm * clamp(0.18 * sin(uTime * 0.9 + q.x * 3.0 + uMFlow * 1.6) + 0.30 * uSwell + 0.50 * K + 0.12 * uMus.w, -0.2, 0.6);      // breathe and pump with the lake, at most x 1.6: orange, never white)
    // the skull's eye sockets and open jaw glow crimson from inside (where the gate is darkest)
    float sk = exp(-P2(length((q - EYE.xy) * vec2(1.0, 1.25)) / EYE.w)) + exp(-P2(length((q - vec2(EYE.z, EYE.y)) * vec2(1.0, 1.25)) / EYE.w)) + 0.9 * exp(-P2(length((q - JAW.xy) * vec2(0.75, 1.6)) / JAW.z));
    col += vec3(1.3, 0.10, 0.02) * sk * F.a * (1.0 - smoothstep(0.05, 0.30, fv)) * (JAW.w + 0.25 * sin(uTime * 1.7) + 0.4 * K);
    vec3 fl = flames(p, K);
    col += fl * 0.70;      // (look-fix round: the edge flames burn behind the spire clusters - under the near layer - 30 % lower at rest)
    vec3 nc = untone(N.rgb); float nl = max(nc.r, max(nc.g, nc.b)), hn = nl / (1.0 + 0.45 * nl), pump = 0.85 + 0.35 * uSwell + 0.45 * K;
    vec3 magma = mix(vec3(0.95, 0.09, 0.012), vec3(1.55, 0.42, 0.04), smoothstep(0.35, 1.2, hn)) * min(hn * pump, 1.0);      // (fix round, Dec 3: deep red at a crack's edge, orange-gold at its heart, never white)
    nc = mix(nc * vec3(0.55, 0.22, 0.16), magma, smoothstep(0.12, 0.5, nl));      // the crags: black-red rock, crimson-orange cracks
    col = mix(col, nc, N.a);
    float ne = N.a * (1.0 - textureLod(uNear, qtex(qn), 2.0).a * uLOn.y);      // (look-fix round: a thin crimson rim on every near silhouette, the fire behind them)
    col += vec3(0.85, 0.06, 0.012) * smoothstep(0.04, 0.45, ne) * pump;
    vec4 Nb = textureLod(uNear, qtex(qn), 3.5) * uLOn.y; float ng = max(Nb.r, max(Nb.g, Nb.b)) * Nb.a;
    col += vec3(1.05, 0.16, 0.025) * ng * ng * 0.9 * pump;      // (fix round: the cracks' heat glows on the rock and in the air round the crags)
    col *= min(1.0, 2.6 / max(col.r, 1e-4)); col.g = min(col.g, 0.36 * col.r); col.b = min(col.b, 0.05 * col.r + 0.004);      // (look-fix round: no fire paler than #FF9A30, the kick's flare included)
    return col;
  }`;

  // THE MIDDLE OF THE OCEAN: dusk at sea, no land anywhere. The afterglow of the sun just set at the left, the night
  // coming down from the top, stars, the moon high at the right; a bank of cumulus on the horizon (the far layer, lit from
  // below). The whole sea is drawn here: peaked waves to the horizon with the sky and the clouds mirrored in them, the
  // moon's glitter path, foam on the crests, haze far off. The bass: the swell rises. A kick: spray bursts off a crest low
  // in the picture and the glitter flares.
  const S_OCEAN = `
  const vec4 OW[6] = vec4[6](vec4(0.95, 0.31, 38.0, 0.75), vec4(0.62, 0.78, 23.0, 0.55), vec4(0.99, -0.12, 14.0, 0.32), vec4(0.30, 0.95, 9.0, 0.20), vec4(0.85, -0.53, 5.5, 0.12), vec4(-0.45, 0.89, 3.3, 0.07));
  const vec2 MOON = vec2(0.40, 0.84);
  ${SEA}
  vec3 osky(vec2 q) {
    float h = q.y - uCamK.y;
    vec3 c = mix(vec3(0.80, 0.34, 0.16), vec3(0.16, 0.12, 0.26), smoothstep(0.0, 0.30, h));
    c = mix(c, vec3(0.012, 0.022, 0.075), smoothstep(0.22, 1.10, h));
    c += vec3(0.85, 0.30, 0.10) * exp(-length((q - vec2(-0.40, uCamK.y)) * vec2(1.3, 5.0)) * 1.8);
    vec2 sc = q * 140.0, ci = floor(sc), cf = fract(sc) - 0.5; float hs = h21(ci);
    c += vec3(0.9, 0.95, 1.1) * step(0.985, hs) * exp(-dot(cf, cf) * 30.0) * (0.6 + 0.4 * sin(uTime * (1.0 + hs * 3.0) + hs * 40.0)) * smoothstep(0.25, 0.9, h) * 1.2;
    vec2 md = q - MOON; float r = length(md);
    c += vec3(0.55, 0.62, 0.75) * exp(-r * 9.0) * 0.8 + vec3(0.25, 0.30, 0.40) * exp(-r * 2.5) * 0.4;
    return mix(c, vec3(2.2, 2.2, 2.0) * (0.8 + 0.2 * n2(md * 90.0)), 1.0 - smoothstep(0.026, 0.030, r));
  }
  vec3 ocean(vec2 q, float K) {
    vec3 d = ray(q); float amp = 0.70 + 0.55 * uSwell, h; vec2 g;
    float t = seaHit(d, 3.0, amp, g, h);
    vec2 x = d.xz * t;
    vec3 n = seaN(g, x, t, 7.0), R = reflect(d, n); R.y = abs(R.y) + 0.002;
    vec2 rq = scr(R); vec4 rc = textureLod(uFar, qtex(rq), 2.0) * uLOn.x;
    vec3 rs = mix(osky(rq), untone(rc.rgb), rc.a);
    vec3 md = ray(MOON); float dm = dot(R, md);
    float gli = exp((dm - 1.0) * 900.0) * 6.0 + exp((dm - 1.0) * 90.0) * 0.45;
    float fr = fres(n, d), crest = smoothstep(0.55, 0.95, h / (2.01 * amp));
    vec3 c = vec3(0.004, 0.016, 0.030) + vec3(0.010, 0.060, 0.070) * crest + rs * fr + vec3(1.4, 1.45, 1.5) * gli * (1.0 + 1.2 * K);
    float foam = crest * smoothstep(0.45, 0.75, fbm(x * 0.22 + vec2(uTime * 0.05, 0.0))) * (1.0 - smoothstep(30.0, 300.0, t));
    c = mix(c, vec3(0.30, 0.32, 0.38) * (0.6 + 0.6 * uSwell), foam * 0.7);
    return mix(c, vec3(0.45, 0.22, 0.20), 1.0 - exp(-t * 0.0007));
  }
  vec3 scene(vec2 p, vec2 hd, float calm) {
    float K = kicks(2.5);
    vec2 q = lp(uCamK.z);
    vec4 F = farAt(q + vec2(0.008 * sin(uTime * 0.013), 0.0));
    vec3 col = q.y > uCamK.y ? over(osky(q), F) : ocean(q, K);
    col += vec3(0.7, 0.32, 0.18) * exp(-abs(q.y - uCamK.y) * 60.0) * 0.5;
    return col;
  }`;

  // HURRICANE: a wall of storm cloud from the horizon up, and above it the storm itself turning about an eye beyond the
  // top-left (the inner bands turn faster than the outer, so they shear and churn); a raging sea of whitecaps; rain driven
  // sideways in its tens of thousands; two palms at the edges bent hard and shaking in the gusts. A kick: lightning inside
  // the clouds, high or at the right edge, a strong one throws a bolt down at the right edge; the rain lights up.
  const S_HURRICANE = `
  const vec4 OW[6] = vec4[6](vec4(0.90, 0.44, 30.0, 0.85), vec4(0.70, 0.71, 17.0, 0.55), vec4(0.98, -0.20, 11.0, 0.40), vec4(0.40, 0.92, 7.0, 0.25), vec4(0.88, -0.47, 4.2, 0.15), vec4(-0.30, 0.95, 2.6, 0.09));
  ${SEA}
  vec3 stormSea(vec2 q, float K) {
    vec3 d = ray(q); float amp = 1.0 + 0.5 * uSwell, h; vec2 g;
    float t = seaHit(d, 4.0, amp, g, h);
    vec2 x = d.xz * t;
    vec3 n = seaN(g, x, t, 10.0), R = reflect(d, n); R.y = abs(R.y);
    vec3 rs = mix(vec3(0.05, 0.06, 0.07), vec3(0.22, 0.24, 0.27), smoothstep(0.0, 0.4, R.y));
    float crest = smoothstep(0.50, 0.90, h / (2.29 * amp));
    vec3 c = vec3(0.006, 0.014, 0.016) + vec3(0.012, 0.04, 0.04) * crest + rs * fres(n, d);
    float f = fbm(x * 0.30 + vec2(uTime * 0.40, 0.0));
    float foam = crest * smoothstep(0.35, 0.65, f) + 0.5 * smoothstep(0.62, 0.82, n2(x * vec2(0.06, 0.5) + vec2(uTime * 0.6, 0.0)));
    c = mix(c, vec3(0.50, 0.54, 0.56), clamp(foam, 0.0, 1.0) * (1.0 - smoothstep(60.0, 600.0, t)) * (0.8 + 0.4 * K));
    return mix(c, vec3(0.10, 0.11, 0.12), 1.0 - exp(-t * 0.0016));
  }
  vec3 scene(vec2 p, vec2 hd, float calm) {
    float K = kicks(3.0);
    vec2 q = lp(uCamK.z), qn = lp(uCamK.w);
    vec2 ce = vec2(-0.30, 1.18), dd = q - ce; float r = length(dd), lr = log(max(r, 0.02));
    float spin = uFlow * 0.030 * (1.0 + 0.6 / (r + 0.25)), cs = cos(spin), sn = sin(spin);
    vec2 u = vec2(cs * dd.x - sn * dd.y, sn * dd.x + cs * dd.y) * 2.0;
    vec2 wp = vec2(fbm3o(u * 1.1 + 1.3), fbm3o(u * 1.1 + 6.1));
    float ch = fbm(u * 1.4 + wp * 1.5), a = at2(dd.x, -dd.y);
    float arms = 0.5 + 0.5 * sin(3.0 * a + lr * 5.0 - uFlow * 0.10 + ch * 2.5);
    float cl = clamp(ch * 0.9 + arms * 0.45 - 0.15, 0.0, 1.0);
    vec3 sk = mix(vec3(0.030, 0.036, 0.042), vec3(0.30, 0.33, 0.36), cl) * (0.7 + 0.5 * (1.0 - smoothstep(0.2, 1.4, r)));
    sk += vec3(0.25, 0.28, 0.30) * exp(-P2((r - 0.35) * 5.0)) * cl;
    vec4 F = farAt(q + 0.012 * vec2(sin(uFlow * 0.02 + q.y * 3.0), cos(uFlow * 0.017 + q.x * 3.0)));
    float upper = smoothstep(-0.25, 0.45, q.y);
    vec3 col = q.y > uCamK.y ? mix(over(sk, F), sk, upper * 0.55) : stormSea(q, K);
    float fl = 0.0; vec3 bolts = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float age = uKick[i].x, s = uKick[i].y;
      if (age > 0.8 || s <= 0.0) continue;
      float id = h21(vec2(floor((uTime - age) * 30.0), 5.3 + float(i)));
      vec2 c = id < 0.5 ? vec2(-0.45 + 0.9 * fract(id * 7.1), 0.92) : vec2(0.48, 0.25 + 0.6 * fract(id * 5.3));
      float env = s * exp(-age * 7.0) * (0.55 + 0.45 * step(0.4, fract(age * 19.0 + id)));
      fl += env * exp(-dot(q - c, q - c) * 5.0);
      if (s > 0.35 && age < 0.25 && id >= 0.5) { float b = bolt(p, vec2(c.x, 0.98), vec2(c.x + 0.03, uCamK.y - 0.05), id * 91.0); bolts += vec3(1.6, 1.7, 2.0) * (exp(-b * 900.0) * 3.0 + exp(-b * 60.0) * 0.4) * env; }
    }
    col += vec3(0.75, 0.80, 0.95) * fl * (0.3 + 1.4 * max(cl, F.a)) * (q.y > uCamK.y ? 1.0 : 0.5) + bolts;
    float gust = 0.6 + 0.4 * sin(uTime * 0.9) + 0.35 * n2(vec2(uTime * 0.7, 1.0)) + 0.4 * K, hg = smoothstep(-0.9, 0.9, qn.y);
    vec4 N = nearAt(qn - vec2(0.020 * gust * hg * hg + 0.004 * sin(uTime * 11.0 + qn.y * 25.0) * hg, 0.0));
    col = over(col, N);
    return col + N.a * vec3(0.8, 0.85, 1.0) * fl * 0.6;
  }`;

  // TWISTER: a dark plain under a supercell, a pale band of light at the horizon under the storm, a farm far off at the
  // left (the far layer); at the right, beside and behind him, the funnel: it comes down out of the turning cloud base
  // to the ground, bending and swaying, streaked and spinning, a churning cloud of dust at its foot; debris orbits it
  // (hidden when it passes behind). Near: a broken fence and tall grass bent toward it. The bass: it spins faster, the
  // dust grows. A kick: lightning in the mother cloud, a strong one throws a bolt down at the right edge.
  const TW = `
  const float TW_TOP = 0.86, TW_BOT = -0.37;
  // the axis: a rope down the right edge beside him (v 0 = the ground), bending left above his head into the wall cloud
  float twAxis(float v, float T) { return 0.49 - 0.30 * smoothstep(0.50, 1.0, v) + (0.022 * sin(v * 3.2 + T * 0.35) + 0.010 * sin(T * 0.9 + v * 7.0)) * (1.0 - 0.7 * v); }
  float twRad(float v) { return mix(0.032, 0.080, v * v) + 0.20 * smoothstep(0.82, 1.0, v); }
  `;
  const S_TWISTER = `${TW}
  vec4 funnel(vec2 q, float T, float spin) {
    float v = (q.y - TW_BOT) / (TW_TOP - TW_BOT);
    if (v < -0.05 || v > 1.15) return vec4(0.0);
    float vc = clamp(v, 0.0, 1.0), ax = twAxis(vc, T), rr = twRad(vc), u = (q.x - ax) / rr, au = abs(u);
    if (au > 1.4) return vec4(0.0);
    float th = asin(clamp(u, -1.0, 1.0)) + spin + vc * 5.0;
    float n = n3(vec3(cos(th) * 2.2, sin(th) * 2.2, vc * 9.0 - T * 0.6));
    float m = n3(vec3(cos(th * 2.0) * 3.0, sin(th * 2.0) * 3.0, vc * 22.0 - T * 1.1));
    float a = (1.0 - smoothstep(0.80, 1.02, au + (n - 0.5) * 0.35)) * smoothstep(-0.05, 0.06, v) * (1.0 - smoothstep(0.92, 1.12, v));
    vec3 c = mix(vec3(0.045, 0.040, 0.035), vec3(0.17, 0.17, 0.16), smoothstep(0.30, 1.0, vc)) * (0.55 + 0.6 * (0.5 - 0.5 * u)) * (0.60 + 0.8 * m);
    c += vec3(0.34, 0.33, 0.27) * smoothstep(0.55, 0.98, au) * (0.4 + 0.6 * m) * (0.5 + 0.5 * vc);      // (fix round, Dec 3: its edge catches the pale light behind it)
    return vec4(c, a * 0.95);
  }
  vec4 dust(vec2 q, float T, float spin, float K) {
    vec2 d = (q - vec2(twAxis(0.0, T), TW_BOT)) * vec2(1.0, 1.6);
    float r = length(d), big = 0.10 + 0.03 * uSwell + 0.03 * K, cs = cos(spin * 1.5), sn = sin(spin * 1.5);
    float n = fbm(vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) * 12.0 + vec2(0.0, -T * 0.3));
    float a = (1.0 - smoothstep(big * 0.5, big * 1.4, r + (n - 0.5) * 0.06)) * smoothstep(TW_BOT - 0.03, TW_BOT, q.y);
    return vec4(vec3(0.16, 0.13, 0.10) * (0.6 + 0.8 * n), a * 0.85);
  }
  vec3 scene(vec2 p, vec2 hd, float calm) {
    float K = kicks(3.0), T = uTime, spin = uFlow * 0.6;
    vec2 q = lp(uCamK.z), qn = lp(uCamK.w);
    vec4 F = farAt(q);
    float h = q.y - uCamK.y;
    vec3 col = mix(vec3(0.95, 0.88, 0.62) * 1.15, vec3(0.20, 0.24, 0.20), smoothstep(0.01, 0.28, h));
    col = mix(col, vec3(0.045, 0.055, 0.050), smoothstep(0.25, 0.9, h));
    float bl = exp(-P2((q.x - 0.47) * 3.2) - P2((h - 0.20) * 2.6));      // a pale backlit gap in the storm behind the rope
    col += vec3(0.62, 0.60, 0.48) * bl;
    col = over(col, F);
    col += vec3(0.40, 0.39, 0.31) * bl * (1.0 - 0.5 * F.a);
    vec2 dt = (q - vec2(twAxis(1.0, T), TW_TOP + 0.05)) * vec2(1.0, 2.5); float rt = length(dt);
    float sp = uFlow * 0.08 * (1.0 + 0.5 / (rt + 0.2)), cs = cos(sp), sn = sin(sp);
    float sw = fbm(vec2(cs * dt.x - sn * dt.y, sn * dt.x + cs * dt.y) * 4.0);
    col *= mix(1.0, 0.70 + 0.6 * sw, F.a * (1.0 - smoothstep(0.2, 0.9, rt)));
    vec4 fu = funnel(q, T, spin); col = mix(col, fu.rgb, fu.a);
    vec4 du = dust(q, T, spin, K); col = mix(col, du.rgb, du.a);
    float fl = 0.0; vec3 bolts = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float age = uKick[i].x, s = uKick[i].y;
      if (age > 0.8 || s <= 0.0) continue;
      float id = h21(vec2(floor((T - age) * 30.0), 2.9 + float(i)));
      vec2 c = vec2(-0.40 + 0.95 * id, 0.55 + 0.35 * fract(id * 3.7));
      float env = s * exp(-age * 7.0) * (0.55 + 0.45 * step(0.4, fract(age * 17.0 + id)));
      fl += env * exp(-dot(q - c, q - c) * 4.0);
      if (s > 0.40 && age < 0.25) { float bx = id < 0.5 ? -0.52 : 0.50; float b = bolt(p, vec2(bx, 0.62), vec2(bx + 0.02, uCamK.y + 0.01), id * 57.0); bolts += vec3(1.5, 1.6, 1.9) * (exp(-b * 900.0) * 3.0 + exp(-b * 60.0) * 0.35) * env; }
    }
    col += vec3(0.65, 0.72, 0.75) * fl * F.a * 1.4 + bolts;
    float gust = 0.6 + 0.4 * sin(T * 0.8) + 0.3 * K, hg = smoothstep(-1.0, -0.5, qn.y);
    vec4 N = nearAt(qn - vec2(0.006 * gust * hg + 0.002 * sin(T * 7.0 + qn.x * 30.0) * hg, 0.0));
    col = over(col, N);
    return col + N.a * vec3(0.7, 0.75, 0.8) * fl * 0.3;
  }`;

  // BEACH: sunset on a quiet beach. A sky from gold at the horizon through rose to the night's blue; the sun low at the
  // right of him with its shafts through the clouds; a calm sea with the sun's glitter path; lines of surf rolling in and
  // running up the sand (wet sand shining behind each one); palms framing the picture, stirring. The bass: the sun's glow
  // swells. A kick: a wave runs further up, the glitter flares.
  const S_BEACH = `
  const vec4 OW[6] = vec4[6](vec4(0.20, 0.98, 16.0, 0.30), vec4(-0.30, 0.95, 9.0, 0.18), vec4(0.55, 0.83, 5.0, 0.09), vec4(-0.62, 0.78, 3.0, 0.05), vec4(0.85, 0.52, 1.8, 0.03), vec4(-0.10, 0.99, 1.1, 0.02));
  const vec2 SUN = vec2(0.47, -0.03);
  ${SEA}
  vec3 bsky(vec2 q, float K) {
    float h = q.y - uCamK.y;
    vec3 c = mix(vec3(1.35, 0.55, 0.16), vec3(0.95, 0.40, 0.30), smoothstep(0.0, 0.22, h));
    c = mix(c, vec3(0.32, 0.24, 0.42), smoothstep(0.18, 0.60, h));
    c = mix(c, vec3(0.07, 0.09, 0.22), smoothstep(0.55, 1.20, h));
    float r = length((q - SUN) * vec2(1.0, 1.3));
    c += vec3(1.6, 0.75, 0.25) * exp(-r * 5.0) * (1.0 + 0.3 * uSwell + 0.4 * K) + vec3(0.6, 0.25, 0.1) * exp(-r * 1.6);
    return mix(c, vec3(9.0, 5.5, 2.4), 1.0 - smoothstep(0.030, 0.034, length(q - SUN)));
  }
  vec3 bsea(vec2 q, float K) {
    vec3 d = ray(q); float amp = 0.35 + 0.15 * uSwell, h; vec2 g;
    float t = seaHit(d, 1.7, amp, g, h);
    vec2 x = d.xz * t;
    vec3 n = seaN(g, x, t, 5.0), R = reflect(d, n); R.y = abs(R.y) + 0.002;
    vec2 rq = scr(R); vec4 rc = textureLod(uFar, qtex(rq), 2.0) * uLOn.x;
    vec3 rs = mix(bsky(rq, K), untone(rc.rgb), rc.a * step(uCamK.y, rq.y));
    float ds = dot(R, ray(SUN));
    float gli = exp((ds - 1.0) * 1400.0) * 14.0 + exp((ds - 1.0) * 120.0) * 0.6;
    float sp = step(0.94, h21(floor(x * 3.0) + floor(uTime * 6.0))) * exp((ds - 1.0) * 40.0) * (1.0 - smoothstep(20.0, 300.0, t));
    vec3 c = vec3(0.010, 0.045, 0.055) + rs * fres(n, d) + vec3(2.5, 1.3, 0.5) * (gli + sp * 1.5) * (1.0 + 0.8 * K);
    float z = x.y, ph = z * 0.55 + uTime * 1.1 + 0.6 * n2(vec2(x.x * 0.08, 3.0));
    float br = smoothstep(0.78, 1.0, sin(ph)) * (1.0 - smoothstep(14.0, 40.0, z)) * smoothstep(11.0, 13.5, z);
    br *= smoothstep(0.35, 0.65, fbm3o(x * vec2(0.25, 0.6) + vec2(uTime * 0.2, 0.0)));
    c = mix(c, vec3(1.05, 0.92, 0.82), clamp(br * (0.7 + 0.5 * K), 0.0, 1.0));
    return mix(c, vec3(1.0, 0.50, 0.28), 1.0 - exp(-t * 0.0009));
  }
  vec3 scene(vec2 p, vec2 hd, float calm) {
    float K = kicks(2.5), hz = uCamK.y;
    vec2 q = lp(uCamK.z), qn = lp(uCamK.w);
    vec4 F = farAt(q);
    vec3 col = q.y > hz ? bsky(q, K) : bsea(q, K);
    if (q.y > hz) {
      vec2 toS = SUN - q; float sh = 0.0, j = h21(gl_FragCoord.xy);
      for (int i = 0; i < 16; i++) { float t = (float(i) + j) / 16.0; sh += 1.0 - textureLod(uFar, qtex(q + toS * t), 3.0).a * uLOn.x; }
      float ds = length((q - SUN) * vec2(1.0, 1.3));
      col += vec3(1.0, 0.55, 0.22) * (sh / 16.0) * exp(-ds * 1.6) * (0.35 + 0.3 * uSwell + 0.5 * K) * (0.6 + 0.4 * fbm3o(vec2(at2(q.x - SUN.x, q.y - SUN.y + 0.2) * 6.0, uTime * 0.05)));
    }
    col = over(col, F);
    vec3 d = ray(q);
    if (d.y < -0.05 && F.a > 0.3) {
      float t = (1.7 - 0.07 * 12.4) / max(-d.y - 0.07 * d.z, 1e-3), z = d.z * t, x = d.x * t;
      float ru = 1.8 + 1.4 * sin(uTime * 0.55 + 2.0 * n2(vec2(x * 0.1, 0.5))) + 0.9 * K, ze = 12.0 - max(ru, 0.0);
      float sheet = smoothstep(ze - 0.15, ze + 0.5, z) * (1.0 - smoothstep(12.0, 12.4, z));
      float line = exp(-P2((z - ze) * 7.0)) * smoothstep(0.3, 0.6, fbm3o(vec2(x * 0.8, z * 0.5 + uTime * 0.2)));
      float wet = smoothstep(8.8, 10.5, z);
      col *= mix(1.0, 0.60, wet);
      col += vec3(0.9, 0.45, 0.25) * wet * 0.10 * exp((dot(reflect(d, vec3(0.0, 1.0, 0.0)), ray(SUN)) - 1.0) * 30.0) * 4.0;
      col = mix(col, vec3(0.30, 0.22, 0.24) + vec3(0.6, 0.35, 0.2) * 0.4, sheet * 0.55 * F.a);
      col += vec3(1.0, 0.92, 0.85) * line * 0.8 * F.a;
    }
    float gust = 0.6 + 0.4 * sin(uTime * 0.6) + 0.2 * sin(uTime * 1.7), hg = smoothstep(-0.5, 0.9, qn.y);
    vec4 N = nearAt(qn - vec2(0.008 * gust * hg * hg + 0.002 * sin(uTime * 3.0 + qn.y * 20.0) * hg, 0.0));
    return over(col, N);
  }`;

  // ARCTIC: polar twilight over sea ice: the sky from a pale horizon to the night, stars, three curtains of aurora
  // (green at their hem, rose at their tops) folding and rippling in the top of the picture; the ice field, the glacier
  // wall and the icebergs (the far layer) faintly lit green by it, glints twinkling on the snow, spindrift blowing low,
  // blocks of ice in the corners; snow falling, the near flakes big and soft. The bass: the aurora brightens. A kick: a
  // ripple of light runs along the curtains and a gust drives the snow.
  const S_ARCTIC = `
  vec3 asky(vec2 q) {
    float h = q.y - uCamK.y;
    vec3 c = mix(vec3(0.30, 0.48, 0.62), vec3(0.06, 0.12, 0.26), smoothstep(0.0, 0.35, h));
    c = mix(c, vec3(0.008, 0.016, 0.05), smoothstep(0.30, 1.20, h));
    vec2 sc = q * 150.0, ci = floor(sc), cf = fract(sc) - 0.5; float hs = h21(ci + 3.0);
    return c + vec3(0.9, 0.95, 1.1) * step(0.986, hs) * exp(-dot(cf, cf) * 30.0) * (0.6 + 0.4 * sin(uTime * (1.0 + hs * 3.0) + hs * 40.0)) * smoothstep(0.2, 0.8, h);
  }
  vec3 aurora(vec2 q, out float tot) {
    vec3 a = vec3(0.0); tot = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i), x = q.x + 0.25 * sin(uFlow * 0.006 + fi * 2.1);
      float base = 0.30 + 0.17 * fi + 0.10 * sin(x * (1.6 + 0.4 * fi) + fi * 2.3 + uTime * 0.05) + 0.045 * sin(x * (5.3 + fi) + fi * 1.7 + uTime * 0.11) + 0.07 * fbm3o(vec2(x * 1.2 + fi * 3.7, uTime * 0.03 + fi));
      float y = q.y - base;
      float sheet = smoothstep(-0.035, 0.0, y) * exp(-max(y, 0.0) * (3.0 + 1.5 * fi)) + 0.7 * exp(-P2(y * 55.0));      // (fix round, Dec 3: a bright hem along its lower edge)
      float rf = fbm3o(vec2(x * 26.0 + 2.0 * sin(x * 3.0 + uTime * 0.25 + fi), uTime * 0.35 + fi * 5.0)), rg = n2(vec2(x * 95.0 + fi * 13.0, uTime * 0.6 + fi));
      float rays = 0.10 + 2.3 * rf * rf + 0.6 * rg * rg;      // (fix round: pleats, bright folds and dark gaps with fine rays in them, never a flat band)
      float pulse = 0.0;
      for (int j = 0; j < 4; j++) pulse += uKick[j].y * exp(-uKick[j].x * 1.6) * exp(-P2((x + 0.7 - uKick[j].x * 1.4) * 4.0));
      float I = sheet * rays * (0.55 + 0.35 * uSwell + 0.9 * pulse) * (1.0 - 0.25 * fi);
      a += mix(vec3(0.10, 1.25, 0.45), vec3(0.85, 0.10, 0.26), smoothstep(0.07, 0.38, y)) * I; tot += I;
    }
    return a;
  }
  vec3 scene(vec2 p, vec2 hd, float calm) {
    float K = kicks(2.0), hz = uCamK.y, tot;
    vec2 q = lp(uCamK.z), qn = lp(uCamK.w);
    vec4 F = farAt(q), N = nearAt(qn);
    vec3 col = asky(q) + aurora(q, tot);
    col = over(col, F);
    float below = 1.0 - step(hz, q.y);
    col += F.a * below * vec3(0.05, 0.35, 0.15) * (0.10 + 0.08 * uSwell);
    vec2 gq = q * 420.0, gi = floor(gq), gf = fract(gq) - 0.5; float gh = h21(gi + 17.0);
    col += vec3(1.6, 1.8, 2.0) * step(0.996, gh) * exp(-dot(gf, gf) * 18.0) * (0.5 + 0.5 * sin(uTime * (2.0 + 4.0 * gh) + gh * 30.0)) * F.a * below;
    float dr = smoothstep(0.5, 0.85, fbm(vec2(q.x * 3.0 - uFlow * 0.08, q.y * 26.0 + 2.0 * n2(vec2(q.x * 2.0, uTime * 0.2))))) * (1.0 - smoothstep(-0.75, -0.35, q.y));
    col += vec3(0.55, 0.62, 0.72) * dr * 0.35 * (0.6 + 0.6 * K);
    return over(col, N);
  }`;

  // STORM THRONE (Dec 4; HIDDEN: no picker offers it yet, the Mask draws it when asked for by name): a black throne on a
  // cliff edge in a lightning storm. Black-crimson cloud turning slowly about a point above the picture (the twister's
  // eye), rain in sheets far off (the particles: the rain close by, splashes on the ledge, debris swirling round the
  // edges), wet chrome-black rock, the abyss beyond the edge glowing crimson. The lightning is on the beat (STRIKE: a
  // kick = a bolt at one side; never closer than FLASH_GAP to the flash before, one rise and one fall): the world
  // crossfades from its dark bake toward the same world baked lit by the strike (only the strike's own light is taken,
  // graded crimson-orange, warm white only where it is strong near the bolt), the bolt's side most; the bolt is a baked
  // sprite, white-hot at its core, crimson-orange in its glow, never blue. A slow beat gets a smaller one between the
  // kicks, in the clouds over his head. Black, crimson and chrome only: every colour R >= G >= B at the end.
  // (WORLDS MUSIC, Dec 4, his words: "make sure it's dark enough where the lightning strikes really cascade the light to
  // the beat") REST: at rest the sky, the far bake (cloud deck, crags), the near bake (throne, ledge) and the abyss sink
  // toward black: night; the RAIN is not touched. CASC: a strike lights the clouds first, the far layer `far` s later, the
  // near layer `near` s later, and on every layer it rolls out sideways from the bolt (`lat` s per unit of x); each layer
  // one rise (`rise` s) and one fall; the strike before it fades on underneath (never a dip before a flash).
  const REST = { sky: 0.14, far: 0.12, near: 0.20, abyss: 0.18 }, CASC = { far: 0.05, near: 0.11, lat: 0.12, rise: 0.04 };
  const gf = (v) => { const t = String(v); return /[.e]/.test(t) ? t : t + '.0'; };
  const S_STORM = `
  uniform sampler2D uFarL, uNearL, uBolt; uniform vec3 uLOn2; uniform vec4 uStrike, uStrike2;
  uniform vec4 uCasc;                 // x this strike's peak (0 = none), y the peak of the strike before it, z that one's age s, w that one's x
  const vec4 STG = vec4(${gf(REST.far)}, 1.20, 1.30, 1.6);      // the dark far bake's gain, the strike's light on the far / near layer, its cap
  const vec3 STR = vec3(${gf(REST.sky)}, ${gf(REST.near)}, ${gf(REST.abyss)});      // at rest: the sky, the near bake, the abyss
  const vec4 CAS = vec4(${gf(CASC.far)}, ${gf(CASC.near)}, ${gf(CASC.lat)}, ${gf(CASC.rise)});
  float stC;
  // one rise, one fall (STRIKE.roll): the light of a strike a seconds old
  float stEnv(float a) { float b = max(a - CAS.w, 0.0); return clamp(a / max(CAS.w, 1e-3), 0.0, 1.0) * (0.62 * exp(-b * 10.0) + 0.38 * exp(-b * 2.2)); }
  // on a layer the light reaches d s late, at x: this strike's, or what is left of the one before it (the brighter), most at the bolt's side
  float stCas(float x, float d) {
    float a = uCasc.x * stEnv(uStrike.w - d - abs(x - uStrike.y) * CAS.z) * (0.38 + 0.62 * exp(-P2((x - uStrike.y) * 1.8)));
    float b = uCasc.y * stEnv(uCasc.z - d - abs(x - uCasc.w) * CAS.z) * (0.38 + 0.62 * exp(-P2((x - uCasc.w) * 1.8)));
    return max(a, b);
  }
  vec3 stSky(vec2 q) {
    vec2 d = q - vec2(-0.08, 1.45); float r = length(d);
    float sp = (0.016 * uFlow + 0.012 * uMFlow) * (0.5 + 0.5 / (r + 0.35)), cs = cos(sp), sn = sin(sp);      // (WORLDS MUSIC: the clouds roll faster in the music)
    vec2 u = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) * 1.7;
    vec2 wp = vec2(fbm3o(u * 1.2 + vec2(1.3, uTime * 0.020)), fbm3o(u * 1.2 + vec2(6.1, -uTime * 0.016)));
    stC = fbm(u * 1.6 + wp * 1.5);
    float h = q.y - uCamK.y;
    vec3 c = mix(vec3(0.17, 0.030, 0.018), vec3(0.026, 0.008, 0.007), smoothstep(0.0, 0.50, h)) * (0.40 + 1.15 * stC * stC);
    return (c + vec3(0.16, 0.15, 0.145) * smoothstep(0.58, 0.86, stC) * smoothstep(0.20, 1.20, h) * 0.30) * STR.x;      // the turning cloud's edges catch a little chrome
  }
  vec3 stAbyss(vec2 q) {
    float dn = uCamK.y - q.y, f = fbm(vec2(q.x * 3.0 + uTime * 0.02, dn * 6.0 - uTime * 0.05));
    return mix(vec3(0.30, 0.045, 0.018), vec3(0.05, 0.010, 0.006), smoothstep(0.0, 0.45, dn)) * (0.6 + 0.6 * f) * STR.z;
  }
  // the strike's own light (lit bake minus dark bake): crimson-orange, warm white only where strong and near the bolt
  vec3 stFlash(vec3 d, float nb) {
    float v = max(d.r, max(d.g, d.b));
    return min(v, STG.w) * mix(vec3(1.0, 0.30, 0.11), vec3(1.0, 0.84, 0.70), clamp(smoothstep(0.35, 1.30, v) * (0.35 + 0.65 * nb), 0.0, 1.0));
  }
  // a baked bolt (one channel of uBolt: |S.z| 1..3, mirrored when S.z < 0) at x S.y from top to bot, wd wide; part: how
  // much of the bolt's length (a small one is its upper part, its tip fading out in the cloud)
  vec3 stBolt(vec2 q, vec4 S, float top, float bot, float wd, float part) {
    float ch = abs(S.z), sg = S.z < 0.0 ? -1.0 : 1.0;
    vec2 uv = vec2(0.5 + sg * (q.x - S.y) / wd, (top - q.y) / (top - bot));
    if (S.x < 0.003 || uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec3(0.0);
    vec2 tv = vec2(uv.x, uv.y * part);
    vec3 m = vec3(step(abs(ch - 1.0), 0.5), step(abs(ch - 2.0), 0.5), step(abs(ch - 3.0), 0.5));
    float v = dot(texture(uBolt, tv).rgb, m), g = dot(textureLod(uBolt, tv, 3.5).rgb, m), g2 = dot(textureLod(uBolt, tv, 5.5).rgb, m);
    float fade = smoothstep(0.0, 0.06, uv.y) * (1.0 - smoothstep(0.55, 1.0, uv.y) * (1.0 - part)) * uLOn2.z;
    return (vec3(1.6, 1.28, 0.98) * smoothstep(0.70, 0.95, v) * exp(-S.w * 9.0) + vec3(1.0, 0.28, 0.09) * (v * 0.9 + g * 2.2) + vec3(0.75, 0.14, 0.04) * g2 * 4.0) * S.x * fade;
  }
  vec3 scene(vec2 p, vec2 hd, float calm) {
    float T = uTime, hz = uCamK.y;
    vec2 dr = vec2(sin(T * 0.045), 0.6 * sin(T * 0.031 + 1.3));
    vec2 q = lp(uCamK.z) + dr * 0.006, qn = lp(uCamK.w) + dr * 0.018;
    float hi = smoothstep(0.08, 0.60, q.y - hz);      // the cloud deck moves in the wind; the far crags low down do not
    vec2 wq = q + hi * vec2((0.010 + 0.006 * uMus.w) * sin(T * 0.11 + q.y * 3.1 + uFlow * 0.02 + uMFlow * 0.25), 0.005 * cos(T * 0.09 + q.x * 2.7));
    vec4 F = farAt(wq), N = nearAt(qn);
    vec3 col = q.y > hz ? stSky(q) : stAbyss(q);
    float cl = q.y > hz ? stC : 0.0;
    vec2 rq = vec2((q.x + q.y * 0.30) * 70.0, q.y * 2.2 + T * 7.0 + uMFlow * 2.0);      // rain in sheets far off, falling slantwise (faster in the music)
    float rs = smoothstep(0.66, 0.96, n2(rq)) * smoothstep(0.30, 0.75, fbm3o(vec2(q.x * 1.5 - T * 0.05, q.y * 0.6)));
    float e2 = uStrike2.x, nb = exp(-P2((q.x - uStrike.y) * 1.8));
    float w2 = e2 * 0.60 * exp(-P2((q.x - uStrike2.y) * 2.4) - P2((q.y - 0.90) * 1.6));
    vec3 fd = untone(F.rgb), nd = untone(N.rgb), fcol = fd * STG.x, ncol = nd * STR.y;
    if (uCasc.x + uCasc.y + e2 > 0.003) {      // (only while a strike lights it: the lit bakes are not read at rest)
      // the cascade: the clouds first, then the far layer, then the throne and the ledge, each rolling out from the bolt
      float ws = min(stCas(q.x, 0.0) + w2, 0.92), wf = min(stCas(q.x, CAS.x) + w2, 0.92), wn = min(stCas(qn.x, CAS.y) + w2, 0.92);
      vec3 df = max(untone(texture(uFarL, qtex(wq)).rgb) - fd, 0.0) * uLOn2.x, dn = max(untone(texture(uNearL, qtex(qn)).rgb) - nd, 0.0) * uLOn2.y;
      fcol += stFlash(df * STG.y, nb) * wf;
      ncol += stFlash(dn * STG.z, nb) * min(wn * 1.15, 0.95);
      col += vec3(0.95, 0.26, 0.10) * (0.20 + 0.80 * cl) * ws * 0.85 * hi + vec3(0.9, 0.42, 0.26) * ws * rs * 0.5;      // the sky's own cloud lit from inside
      float ag = uCasc.x * 0.22 * exp(-uStrike.w * 2.6) * exp(-P2((abs(q.x - uStrike.y) - 0.10 - uStrike.w * 1.1) * 3.2));      // the afterglow: a soft crimson band rolling out through the cloud, dying as it goes
      col += vec3(0.80, 0.13, 0.05) * ag * (0.25 + 0.75 * cl) * hi;
    }
    col += vec3(0.20, 0.17, 0.16) * rs * 0.10;
    col = mix(col, fcol, F.a);
    col += stBolt(q, uStrike, 1.08, hz - 0.08, 0.30, 1.0) + stBolt(q, uStrike2, 1.06, 0.64, 0.17, 0.45);
    col = mix(col, ncol, N.a);
    float e = length((p - hd - vec2(0.0, -0.015)) / vec2(0.48, 0.59));      // a warm dark contact halo round his face
    col *= mix(vec3(0.50, 0.42, 0.38), vec3(1.0), max(smoothstep(1.0, 1.30, e), uAway));
    col = min(col, vec3(3.0)); col.g = min(col.g, col.r); col.b = min(col.b, col.g);      // black, crimson, chrome: never blue or purple
    return col;
  }`;

  // ---------------------------------------------------------------- the particles: no state, each one from its number
  const PVS = `#version 300 es
  precision highp float; precision highp int;
  uniform float uTime, uBass, uFlow, uSwell, uAspect, uOn, uMFlow;
  uniform vec2 uHead, uRes; uniform vec2 uKick[8]; uniform vec4 uMus; uniform float uAway;
  out vec2 vQ; out vec3 vCol; out float vA, vShape, vOcc;
  #define P2(x) ((x) * (x))
  uint hu(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
  float rn(int id, int k) { return float(hu(uint(id) * 0x9E3779B9u + uint(k) * 0x85EBCA6Bu + 0x68E31DA4u) >> 8) / 16777216.0; }
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float kicks(float rate) { float s = 0.0; for (int i = 0; i < 8; i++) s += uKick[i].y * exp(-uKick[i].x * rate); return s; }
  float safeZone(vec2 p) { vec2 d = max(vec2(-0.50, -0.50) - p, p - vec2(0.41, 0.79)); return 1.0 - smoothstep(-0.03, 0.10, max(d.x, d.y)); }
  vec2 nz(vec2 v) { return v / max(length(v), 1e-5); }                   // a direction, never NaN (a zero vector stays zero)
  const vec2 CR[6] = vec2[6](vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, 1.0));
  // c: the centre (picture units, x -0.5625..0.5625, y -1..1); ax: half its length (a streak) or (w, 0); w: half its width;
  // col: its light; a: how much of it (0 = not there); occ: 0 = light added, 1 = it covers what is behind it
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape);
  void main() {
    int id = gl_VertexID / 6, k = gl_VertexID - id * 6;
    vec2 c, ax; float w, a, occ, shape; vec3 col;
    part(id, c, ax, w, col, a, occ, shape);
    float px = 2.0 / max(uRes.y, 1.0);
    if (w < 0.6 * px) { a *= P2(w / (0.6 * px)); w = 0.6 * px; }
    float al = length(ax);
    if (al < w) { ax = al > 1e-6 ? ax / al * w : vec2(w, 0.0); al = w; }
    vec2 hd = vec2(uHead.x * uAspect, uHead.y);
    float calm = safeZone(c);
    a *= mix(1.0, 0.35, calm) * (0.25 + 0.75 * max(smoothstep(0.20, 0.70, length((c - hd) * vec2(1.3, 0.86))), uAway)) * uOn;
    col = min(col, vec3(mix(8.0, 0.9, calm)));
    vec2 nr = vec2(-ax.y, ax.x) / al, cr = CR[k];
    vec2 P = c + ax * cr.x + nr * w * cr.y;
    gl_Position = a > 0.002 ? vec4(P.x / uAspect, P.y, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
    vQ = cr; vCol = col; vA = a; vOcc = occ; vShape = shape;
  }
  `;
  const PFS = `#version 300 es
  precision highp float;
  in vec2 vQ; in vec3 vCol; in float vA, vShape, vOcc; out vec4 o;
  void main() {
    float f = vShape < 0.5 ? exp(-4.5 * dot(vQ, vQ)) : exp(-4.5 * vQ.y * vQ.y) * (1.0 - smoothstep(0.45, 1.0, abs(vQ.x)));
    float a = vA * f;
    o = vec4(vCol * a, a * vOcc);
  }
  `;
  const P_HEAVEN = `
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape) {
    float r0 = rn(id, 0), r1 = rn(id, 1), r2 = rn(id, 2), r3 = rn(id, 3), z = r2 * r2;
    float y = fract(r1 + (uTime * 0.25 + uFlow * 0.05 + uMFlow * 0.12) * (0.012 + 0.03 * (0.3 + z))) * 2.3 - 1.15;      // (WORLDS MUSIC: the motes rise faster in the music)
    c = vec2((r0 * 2.0 - 1.0) * uAspect * 1.05 + 0.03 * sin(uTime * (0.2 + 0.3 * r3) + r3 * 40.0), y);
    w = (0.0015 + 0.006 * z * z) * (0.7 + 0.6 * r3); ax = vec2(w, 0.0); shape = 0.0; occ = 0.0;
    col = mix(vec3(1.5, 1.15, 0.65), vec3(1.6, 1.45, 1.1), r3) * (1.2 + 0.15 * kicks(4.0));
    a = (0.55 + 0.45 * sin(uTime * (1.0 + 2.5 * r3) + r0 * 50.0)) * (0.35 + 0.65 * (1.0 - z)) * smoothstep(-1.15, -0.95, y) * (1.0 - smoothstep(0.95, 1.15, y));
  }`;
  const P_HELL = `
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape) {
    float r0 = rn(id, 0), r1 = rn(id, 1), r2 = rn(id, 2), r3 = rn(id, 3), r4 = rn(id, 4), r5 = rn(id, 5);
    if (id < 20000) {
      float life = 2.0 + 3.0 * r2, ph = fract(r1 + (uTime * 0.35 + uFlow * 0.08 + uMFlow * 0.30) * 2.0 / life);      // (WORLDS MUSIC: the embers rise faster on the loud parts, and more of them)
      float side = r3 < 0.5 ? -1.0 : 1.0;
      float bx = r3 < 0.35 || r3 > 0.8 ? side * (uAspect - 0.16 * r4) : (r0 * 2.0 - 1.0) * uAspect;
      float th = ph * 6.0 + r0 * 30.0 + uTime * 0.8;
      c = vec2(bx + sin(th) * 0.06 * ph - side * 0.10 * ph * step(0.8, r3), -1.05 + 0.25 * r5 + ph * (1.6 + 1.0 * r2));
      vec2 vel = vec2(cos(th) * 0.36 * ph, 1.6 + 1.0 * r2);
      ax = nz(vel) * (0.0012 + 0.0022 * r4); w = 0.0014 + 0.0018 * r4; shape = 1.0; occ = 0.0;      // (look-fix round: shorter, rounder: sparks, not rain)
      col = mix(vec3(3.0, 0.7, 0.08), vec3(3.5, 1.6, 0.35), r5) * (1.0 - 0.7 * ph);
      float gate = r5 < 0.6 ? 1.0 : smoothstep(0.0, 0.3, kicks(1.5) * 0.8 + 0.30 * uMus.w - (r5 - 0.6));
      a = smoothstep(0.0, 0.05, ph) * (1.0 - smoothstep(0.6, 1.0, ph)) * (0.6 + 0.4 * sin(uTime * 13.0 + r0 * 90.0)) * gate * (r3 < 0.35 || r3 > 0.8 ? 1.0 : 0.55);
    } else {
      float ph = fract(r1 + uTime * (0.03 + 0.03 * r2));
      c = vec2((r0 * 2.0 - 1.0) * uAspect * 1.1 + 0.08 * sin(uTime * 0.4 + r3 * 20.0), 1.1 - ph * 2.2);
      w = 0.0015 + 0.0025 * r4; ax = vec2(cos(uTime * 2.0 + r3 * 9.0), sin(uTime * 2.0 + r3 * 9.0)) * w * 1.1; shape = 1.0; occ = 1.0;
      col = vec3(0.05, 0.04, 0.035); a = 0.55 * smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.9, 1.0, ph)) * mix(1.0, step(0.5, r5), smoothstep(0.55, 0.70, c.y));      // (half of it over the skull)
    }
  }`;
  const P_OCEAN = `
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape) {
    float r0 = rn(id, 0), r1 = rn(id, 1), r2 = rn(id, 2), r3 = rn(id, 3);
    occ = 0.0; shape = 0.0;
    if (id < 4800) {
      int j = id / 600; float age = uKick[j].x, s = uKick[j].y;
      float hb = h21(vec2(floor((uTime - age) * 30.0), float(j) + 0.5)), hb2 = h21(vec2(hb * 91.0, 3.3));
      vec2 o0 = vec2((hb * 2.0 - 1.0) * uAspect * 0.9, -0.78 - 0.14 * hb2), v0 = vec2((r0 - 0.5) * 0.9, 0.5 + 1.0 * r1) * (0.6 + 0.6 * s);
      c = o0 + v0 * age + vec2(0.0, -0.9) * age * age;
      w = 0.0015 + 0.004 * r2; ax = nz(v0 + vec2(0.0, -1.8 * age)) * w * 2.5; shape = 1.0;
      col = vec3(1.1, 1.2, 1.3) * (0.6 + 0.6 * r3);
      a = age < 1.6 && s > 0.05 ? s * (1.0 - smoothstep(0.6, 1.6, age)) * 0.8 : 0.0;
    } else {
      float y = -0.16 - 0.84 * r1 * r1, wd = 0.02 + 0.30 * (-0.16 - y);
      c = vec2(0.40 + (r0 - 0.5) * 2.0 * wd, y); w = 0.0012 + 0.002 * r2; ax = vec2(w, 0.0);
      float s = max(sin(uTime * (2.0 + 5.0 * r2) + r3 * 60.0), 0.0), s2 = s * s;
      col = vec3(1.4, 1.45, 1.5); a = s2 * s2 * s2 * (0.5 + 0.8 * kicks(3.0));
    }
  }`;
  const P_HURRICANE = `
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape) {
    float r0 = rn(id, 0), r1 = rn(id, 1), r2 = rn(id, 2), r3 = rn(id, 3), r4 = rn(id, 4);
    if (id < 28000) {
      float z = r2, sp = 2.0 + 4.0 * z;
      vec2 dir = normalize(vec2(1.0, -0.35 - 0.25 * r3));
      float ph = fract(r1 + (uTime + uFlow * 0.15) * sp / 2.8);
      c = vec2(-uAspect - 0.5, r0 * 2.9 - 1.0) + dir * ph * 2.8;
      ax = dir * (0.02 + 0.06 * z); w = 0.0008 + 0.0012 * z; shape = 1.0; occ = 0.0;
      col = vec3(0.55, 0.60, 0.68) * (0.4 + 0.6 * z) * (1.0 + 3.0 * kicks(6.0));
      a = 0.18 + 0.25 * z;
    } else {
      float ph = fract(r1 + (uTime * 0.5 + uFlow * 0.1) * (0.25 + 0.3 * r2));
      c = vec2(-uAspect - 0.2 + ph * (2.0 * uAspect + 0.4), r0 * 2.0 - 1.0 + 0.15 * sin(ph * 12.0 + r3 * 20.0));
      float sp = uTime * (6.0 + 6.0 * r4) + r3 * 9.0;
      w = 0.003 + 0.004 * r4; ax = vec2(cos(sp), sin(sp)) * w * 2.2; shape = 1.0; occ = 1.0;
      col = vec3(0.025, 0.035, 0.02); a = 0.8;
    }
  }`;
  const P_TWISTER = `${TW}
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape) {
    float r0 = rn(id, 0), r1 = rn(id, 1), r2 = rn(id, 2), r3 = rn(id, 3), r4 = rn(id, 4), r5 = rn(id, 5);
    shape = 1.0;
    if (id < 7000) {
      float v = pow(r0, 1.8) * 1.05, vc = clamp(v, 0.0, 1.0), x0 = twAxis(vc, uTime), rr = twRad(vc);
      float R = rr * (1.05 + 0.9 * r1 * (1.0 - vc));
      float th = r2 * 6.2831853 + uFlow * (1.5 + 2.5 / (vc + 0.25)) * (0.6 + 0.4 * r3), sx = sin(th), cz = cos(th);
      c = vec2(x0 + R * sx, mix(TW_BOT, TW_TOP, v) + 0.02 * sin(th * 2.0 + r4 * 10.0));
      w = 0.0010 + 0.0025 * r4 * r4; ax = nz(vec2(cz, 0.25 * sx)) * w * 1.8;
      bool lit = r5 > 0.85;
      col = lit ? vec3(0.45, 0.42, 0.36) : vec3(0.06, 0.05, 0.04); occ = lit ? 0.3 : 1.0;
      a = cz < 0.0 && abs(R * sx) < rr * 0.95 ? 0.0 : 0.85 * (1.0 - smoothstep(0.80, 1.02, v));      // (fix round: it thins into the cloud base, no edge at its top)
    } else {
      float ph = fract(r1 + (uTime * 0.2 + uFlow * 0.05) * (0.4 + 0.6 * r2)), gx = twAxis(0.0, uTime);
      float y = -1.25 + 0.87 * r0 * r0;
      c = vec2(mix(-uAspect - 0.1, gx, ph), mix(y, TW_BOT, ph * ph * 0.6));
      ax = vec2(0.012 + 0.03 * r3, 0.004) * (0.5 + y * -0.5); w = 0.0009 + 0.0012 * r3; occ = 0.0;
      col = vec3(0.45, 0.40, 0.32); a = 0.25 * smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.8, 1.0, ph)) * smoothstep(0.0, 0.5, r0);      // (fix round: the lowest paths fade, no hard lower edge)
    }
  }`;
  const P_BEACH = `
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape) {
    float r0 = rn(id, 0), r1 = rn(id, 1), r2 = rn(id, 2), r3 = rn(id, 3);
    float y = -0.085 - 0.35 * pow(r1, 0.8), wd = 0.01 + 0.55 * (-0.085 - y);
    c = vec2(0.47 + (r0 - 0.5) * 2.0 * wd * (0.6 + 0.4 * r3), y);
    w = 0.0010 + 0.0022 * r2 * (0.3 + 3.0 * (-0.085 - y)); ax = vec2(w, 0.0); shape = 0.0; occ = 0.0;
    float s = max(sin(uTime * (2.0 + 6.0 * r2) + r3 * 60.0), 0.0), s2 = s * s;
    col = vec3(2.6, 1.6, 0.7); a = s2 * s2 * s2 * (0.6 + 0.8 * kicks(3.0) + 0.3 * uSwell);
  }`;
  const P_ARCTIC = `
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape) {
    float r0 = rn(id, 0), r1 = rn(id, 1), r2 = rn(id, 2), r3 = rn(id, 3), r4 = rn(id, 4);
    float z = r2, zz = z * z * z;
    float y = 1.2 - fract(r1 + uTime * (0.08 + 0.25 * z) / 2.4) * 2.4;
    float X = uAspect * 1.1;
    float x = (r0 * 2.0 - 1.0) * X + (uTime * 0.05 + uFlow * 0.02 + 0.08 * kicks(1.0)) * (0.3 + z) + 0.02 * sin(uTime * (1.0 + r4) + r0 * 40.0);
    c = vec2(mod(x + X, 2.0 * X) - X, y);
    w = 0.0012 + 0.009 * zz; ax = vec2(w, 0.0); shape = 0.0; occ = 0.0;
    col = vec3(0.85, 0.92, 1.05) * (0.5 + 0.5 * z); a = 0.55 * (1.0 - 0.6 * zz);
  }`;
  // STORM THRONE's: the rain close by (three depths, driven slantwise by the wind), splashes on the ledge, and the
  // twister's debris (dark shards tumbling slowly round the edges of the picture, a chrome glint when the strike lights them)
  const P_STORM = `
  uniform vec4 uStrike, uStrike2;
  void part(int id, out vec2 c, out vec2 ax, out float w, out vec3 col, out float a, out float occ, out float shape) {
    float r0 = rn(id, 0), r1 = rn(id, 1), r2 = rn(id, 2), r3 = rn(id, 3), r4 = rn(id, 4);
    float fl = min(uStrike.x + 0.5 * uStrike2.x, 1.0);
    if (id < 12000) {
      float z = r2 * r2, sp = 1.6 + 2.6 * z;
      vec2 dir = nz(vec2(0.26 + 0.10 * r3 + 0.08 * sin(uTime * 0.35) + 0.07 * uMus.w, -1.0));      // (WORLDS MUSIC: the rain leans further and falls faster in the music; its count, its light and its colour as they were)
      float ph = fract(r1 + (uTime + uFlow * 0.10 + uMFlow * 0.30) * sp / 2.7);
      c = vec2(r0 * (2.0 * uAspect + 0.9) - uAspect - 0.9, 1.15) + dir * ph * 2.7;
      ax = dir * (0.018 + 0.050 * z); w = 0.0007 + 0.0011 * z; shape = 1.0; occ = 0.0;
      col = mix(vec3(0.30, 0.24, 0.23), vec3(1.15, 0.98, 0.88), fl) * (0.45 + 0.55 * z);
      a = (0.14 + 0.22 * z) * (1.0 + 1.2 * fl);
    } else if (id < 13500) {
      float ph = fract(r1 + uTime * (1.2 + 1.5 * r2));
      c = vec2((r0 * 2.0 - 1.0) * uAspect, -1.0 + 0.34 * r3 * r3);
      w = (0.0016 + 0.0030 * r4) * (0.4 + ph); ax = vec2(w * 2.2, 0.0); shape = 0.0; occ = 0.0;
      col = mix(vec3(0.38, 0.30, 0.28), vec3(1.10, 0.95, 0.85), fl);
      a = 0.30 * (1.0 - smoothstep(0.0, 0.35, ph));
    } else {
      float th = r0 * 6.2832 + uTime * (0.10 + 0.16 * r2) + uFlow * 0.015 + uMFlow * 0.06;
      float dep = sin(th + r3 * 1.5);
      c = vec2(cos(th) * uAspect * (0.88 + 0.22 * r1), sin(th) * (0.92 + 0.20 * r4) + 0.06 * sin(uTime * 0.5 + r3 * 7.0));
      float sz = mix(0.004, 0.016, r2 * r2) * (0.75 + 0.35 * dep), sp = uTime * (1.0 + 3.0 * r4) + r3 * 9.0;
      w = sz * 0.45; ax = vec2(cos(sp), sin(sp)) * sz; shape = 1.0; occ = 1.0;
      col = vec3(0.030, 0.022, 0.020) + vec3(0.95, 0.80, 0.72) * fl * step(0.6, r4) * 0.5;
      a = 0.85;
    }
  }`;

  // the seven: cam = [focal mm, lens height m, lens shift] (the same numbers as tools/v9/blender_scenes.py CAM),
  // par = how far the far / near layer slide with the lens, cap = the light allowed inside the text area,
  // cool = the page lets darks be blue (natural colours; mask-gl.js FINAL's uCool), parts = how many particles.
  const SCENES = {
    heaven: { label: 'Heaven', fs: S_HEAVEN, pvs: P_HEAVEN, parts: 14000, cam: [24, 0, 0.15], par: [0.05, 0.16], cap: 1.0, cool: 0, layers: ['heaven-far.webp', 'heaven-near.webp'],
      tint: { shade: [1.15, 0.85, 0.45], shade2: [1.25, 1.05, 0.70], key: [1.25, 1.15, 0.95], accent: [1.30, 1.10, 0.70] } },
    hell: { label: 'Hell', fs: S_HELL, pvs: P_HELL, parts: 24000, cam: [26, 8, 0.15], par: [0.05, 0.16], cap: 0.75, cool: 0, layers: ['hell-far.webp', 'hell-near.webp'],
      tint: { shade: [1.20, 0.10, 0.02], shade2: [1.35, 0.40, 0.05], key: [1.25, 0.85, 0.55], accent: [1.40, 0.60, 0.12] } },
    ocean: { label: 'Open Ocean', natural: true, fs: S_OCEAN, pvs: P_OCEAN, parts: 8000, cam: [30, 3, 0.06], par: [0.05, 0.16], cap: 0.7, cool: 1, layers: ['ocean-far.webp'],
      tint: { shade: [0.25, 0.45, 0.85], shade2: [0.85, 0.45, 0.35], key: [0.95, 1.00, 1.10], accent: [1.05, 0.70, 0.55] } },
    hurricane: { label: 'Hurricane', natural: true, fs: S_HURRICANE, pvs: P_HURRICANE, parts: 28800, cam: [24, 4, 0.20], par: [0.05, 0.16], cap: 0.7, cool: 1, layers: ['hurricane-far.webp', 'hurricane-near.webp'],
      tint: { shade: [0.40, 0.48, 0.60], shade2: [0.65, 0.72, 0.85], key: [0.95, 1.00, 1.08], accent: [0.95, 1.00, 1.15] } },
    twister: { label: 'Twister', natural: true, fs: S_TWISTER, pvs: P_TWISTER, parts: 12000, cam: [24, 1.7, 0.175], par: [0.05, 0.16], cap: 0.75, cool: 1, layers: ['twister-far.webp', 'twister-near.webp'],
      tint: { shade: [0.45, 0.52, 0.42], shade2: [0.95, 0.88, 0.62], key: [1.00, 1.00, 0.92], accent: [1.05, 0.98, 0.80] } },
    beach: { label: 'Sunset Beach', natural: true, fs: S_BEACH, pvs: P_BEACH, parts: 5000, cam: [30, 1.7, 0.04], par: [0.05, 0.16], cap: 0.85, cool: 1, layers: ['beach-far.webp', 'beach-near.webp'],
      tint: { shade: [1.10, 0.45, 0.25], shade2: [1.30, 0.75, 0.35], key: [1.25, 1.00, 0.80], accent: [1.35, 0.85, 0.45] } },
    arctic: { label: 'Arctic', natural: true, fs: S_ARCTIC, pvs: P_ARCTIC, parts: 30000, cam: [28, 2, 0.125], par: [0.05, 0.16], cap: 0.7, cool: 1, layers: ['arctic-far.webp', 'arctic-near.webp'],
      tint: { shade: [0.20, 0.55, 1.00], shade2: [0.35, 1.00, 0.70], key: [0.95, 1.08, 1.20], accent: [0.60, 1.15, 0.85] } },
    // (Dec 4; V9 PACK, the owner's call: selectable, not the opener) listed last (LISTED, js/logic.js MASK_WORLDS); nothing picks it on its own.
    // storm: its lightning (STRIKE) and three more pictures: the same world lit by a strike (far, near) and the bolts
    'storm-throne': { label: 'Storm Throne', storm: true, fs: S_STORM, pvs: P_STORM, parts: 14400, cam: [26, 6, 0.15], par: [0.05, 0.16], cap: 0.75, cool: 0,
      layers: ['storm-throne-far.webp', 'storm-throne-near.webp', 'storm-throne-lit-far.webp', 'storm-throne-lit-near.webp', 'storm-throne-bolts.webp'],
      tint: { shade: [1.10, 0.06, 0.03], shade2: [1.20, 0.30, 0.08], key: [1.12, 1.00, 0.92], accent: [1.25, 0.92, 0.72] } },
  };
  const SCENE_NAMES = Object.keys(SCENES);
  for (const n of SCENE_NAMES) WORLDS[n] = { kind: 'scene', ...SCENES[n] };
  LISTED.push(...SCENE_NAMES.filter((n) => !SCENES[n].hidden));

  /** STORM THRONE's lightning on the beat, stream safety first (tests: "STORM THRONE: the lightning gate"). A kick
   *  starts a strike (a bolt at one side, the world lit toward its lit bake); on a slow beat (kicks 0.72..1.6 s apart) a
   *  smaller one comes halfway to the next kick. Never closer than GAP to the flash before (mask-v8.js FLASH_GAP: under 3
   *  a second, in any second, whatever the kicks); each one rise and one fall (no flicker: a flash, not a strobe), never
   *  past full; a kick first seen late (the scene switched on mid-song) or too weak does not strike; time going back
   *  (a seek, a new song) starts it fresh. step() writes U = uStrike (light 0..1, bolt x, bolt 1..3 mirrored by its
   *  sign, age s) and uStrike2 (the small one's) and returns it; nothing is allocated per frame. */
  // V9 FIX, Dec 4 (final review I-1): the page's one flash ledger (js/v9/flash-ledger.js) counts each strike with every other
  // full-frame flash on the page (the strobe, the gift missiles, the stage's): a strike is a routine flash. One the ledger refuses
  // still comes, its bolt and its one rise and fall, but held to SOFT of full light (under the flash level); its cadence is as
  // before. No ledger (a check of this file alone): as before.
  const strikeFlash = () => { try { const F = root.VTFlashLedger, L = F && typeof F.page === 'function' ? F.page() : null; return L ? L.ask('strike') !== false : true; } catch (e) { return true; } };
  const STRIKE = {
    GAP: 0.36,
    SOFT: 0.1,      // (V9 FIX, I-1) a strike the page's flash ledger refused: at most this of full light
    REST, CASCADE: CASC,      // (WORLDS MUSIC) how dark Storm rests; the cascade's delays (the shader's own numbers: S_STORM takes these)
    /** the light of a strike `a` s old on one layer (the shader's stEnv): one rise over CASCADE.rise, then one fall; never past 1 */
    roll(a) { const r = CASC.rise, b = Math.max(a - r, 0); return a > 0 ? Math.min(1, a / r) * (0.62 * Math.exp(-b * 10) + 0.38 * Math.exp(-b * 2.2)) : 0; },
    env(a) { return a >= 0 && a < 2.5 ? Math.min(1, Math.min(1, a / 0.025) * (0.62 * Math.exp(-a * 10) + 0.38 * Math.exp(-a * 2.2)) / 0.8426) : 0; },
    make() { const U = new Float32Array(8); return { t: -1, kick: -1e9, last: -1e9, n: 0, off: -1, A: null, B: null, U, A4: U.subarray(0, 4), B4: U.subarray(4, 8) }; },
    step(z, t, K) {
      if (!(t >= 0 && t < 1e7)) t = 0;
      if (t < z.t - 1e-3) { z.kick = -1e9; z.last = -1e9; z.off = -1; z.A = null; z.B = null; }
      z.t = t;
      const h = (k) => { const v = Math.sin(z.n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
      const age = Number(K && K[0]), s = Number(K && K[1]);
      if (age >= 0 && age < 0.25 && s > 0.05 && s <= 2 && t - age > z.kick + 0.02) {      // a kick not seen before
        const on = t - age, gap = on - z.kick;
        z.kick = on; z.n++; z.off = -1;
        if (age < 0.12) {
          const st = t - Math.min(Math.max(age, 0.0125), 0.03);      // (at least half-way up its rise the first frame it shows: a kick seen at age 0 never blanks the last strike's tail for a frame, a dip and a flash)
          if (st - z.last >= STRIKE.GAP) {
            const sd = (z.n % 2 ? 1 : -1) * (h(3) < 0.25 ? -1 : 1);
            z.A = { at: st, p: Math.min(1, 0.55 + 0.5 * s), x: sd * (0.36 + 0.16 * h(1)), id: (1 + Math.min(2, Math.floor(h(2) * 3))) * (h(4) < 0.5 ? -1 : 1) };
            if (!strikeFlash()) z.A.p = Math.min(z.A.p, STRIKE.SOFT);      // (V9 FIX, I-1)
            z.last = st;
          }
          if (gap >= 2 * STRIKE.GAP && gap <= 1.6) z.off = on + gap / 2;
        }
      }
      if (z.off > 0 && t >= z.off) {
        if (t - z.off < 0.05 && z.off - z.last >= STRIKE.GAP) { z.B = { at: z.off, p: 0.45, x: (h(5) - 0.5) * 0.6, id: (1 + Math.min(2, Math.floor(h(6) * 3))) * (h(7) < 0.5 ? -1 : 1) }; z.last = z.off; }
        if (z.B && z.B.at === z.off && !strikeFlash()) z.B.p = Math.min(z.B.p, STRIKE.SOFT);      // (V9 FIX, I-1: the half-way strike, the same way)
        z.off = -1;
      }
      const U = z.U, A = z.A, B = z.B;
      U[0] = A ? STRIKE.env(t - A.at) * A.p : 0; U[1] = A ? A.x : 0; U[2] = A ? A.id : 1; U[3] = A ? Math.min(9, Math.max(0, t - A.at)) : 9;
      U[4] = B ? STRIKE.env(t - B.at) * B.p : 0; U[5] = B ? B.x : 0; U[6] = B ? B.id : 1; U[7] = B ? Math.min(9, Math.max(0, t - B.at)) : 9;
      if (A && t - A.at >= 2.5) z.A = null;
      if (B && t - B.at >= 2.5) z.B = null;
      for (let i = 0; i < 8; i++) if (!Number.isFinite(U[i])) U[i] = i === 3 || i === 7 ? 9 : 0;
      return U;
    },
  };

  /** WORLDS MUSIC (Dec 4, his words: "these environments through the music can slightly move or they can react ... these
   *  small slight touches"). The worlds with layers sway and breathe with the music; small, eased, the face the hero:
   *    sway   the near layer drifts at most NEAR_PX x NEAR_PY pixels of a 1080 x 1920 picture (a far layer its share of
   *           that: its parallax over the near one's, under 4 px), slowly (a turn takes 4.5 s or longer), with the energy;
   *    breath on a kick the near layer swells by at most BREATH (1 %), up in ~0.1 s, back in ~0.4 s;
   *    energy 0..1, eased over a second: what the shaders' own touches take (uMus.w), and `mf`, a clock that runs only
   *           while music plays (uMFlow), for what speeds up with it.
   *  SILENCE = STILL: music is a kick in the last 1.5 s or a feed that moves; the calm default numbers (no feed), a flat
   *  line and zeros are no music: every number here is then exactly 0, and after the music stops they ease back to
   *  exactly 0 (within OFF_S). Time going back or a jump: nothing moves that frame. Never NaN. step() allocates nothing. */
  const MOTION = {
    NEAR_PX: 12, NEAR_PY: 8, REF_W: 1080, REF_H: 1920, BREATH: 0.010, OFF_S: 8,
    make() { return { t: -1, en: 0, g: 0, ph: 0, br: 0, mf: 0, flux: 0, pb: -1, pl: -1, U: new Float32Array(4) }; },
    reset(z) { z.t = -1; z.en = 0; z.g = 0; z.ph = 0; z.br = 0; z.mf = 0; z.flux = 0; z.pb = -1; z.pl = -1; z.U.fill(0); return z; },
    step(z, t, bass, level, K) {
      t = fin(t, 0, 0, 1e7); bass = fin(bass, 0, 0, 2); level = fin(level, 0, 0, 2);
      let dt = z.t < 0 ? 0 : t - z.t; if (!(dt >= 0 && dt < 0.25)) dt = 0; z.t = t;
      let kn = 0, young = 99;
      for (let i = 0; i < 8; i++) { const a = Number(K && K[i * 2]), k = Number(K && K[i * 2 + 1]); if (a >= 0 && a < 99 && k > 0.05 && k <= 2) { kn += k * Math.exp(-a * 5); if (a < young) young = a; } }
      const d = z.pb < 0 || dt <= 0 ? 0 : Math.min(4, (Math.abs(bass - z.pb) + Math.abs(level - z.pl)) / Math.max(dt, 1 / 120));
      z.flux += (d - z.flux) * Math.min(1, dt * 3); z.pb = bass; z.pl = level;
      const on = young < 1.5 || z.flux > 0.12;
      z.g += ((on ? 1 : 0) - z.g) * Math.min(1, dt * (on ? 2.5 : 0.9));
      const want = z.g * Math.min(1, 0.75 * level + 0.40 * bass);
      z.en += (want - z.en) * Math.min(1, dt * (want > z.en ? 2.0 : 1.0));
      const bt = Math.min(1, kn) * z.g;
      z.br += (bt - z.br) * Math.min(1, dt * (bt > z.br ? 12 : 6));
      if (!on) { z.en = Math.max(0, z.en - dt * 0.04); z.g = Math.max(0, z.g - dt * 0.04); }      // (the tail runs out: exactly still again within OFF_S)
      if (!on && z.en < 0.004) { z.en = 0; z.g = 0; if (z.br < 0.004) z.br = 0; }
      if (!(z.en >= 0 && z.en <= 1)) z.en = 0;
      if (!(z.br >= 0 && z.br <= 1)) z.br = 0;
      z.ph += dt * (0.5 + 0.9 * z.en); if (!(z.ph < 1e5)) z.ph = 0;
      z.mf += dt * z.en; if (!(z.mf < 1e5)) z.mf = 0;
      const U = z.U;
      U[0] = z.en * (MOTION.NEAR_PX / MOTION.REF_W) * Math.sin(z.ph) + 0; U[1] = z.en * (MOTION.NEAR_PY / MOTION.REF_H) * Math.sin(z.ph * 0.71 + 1.3) + 0;      // (+ 0: never a minus zero at rest)
      U[2] = MOTION.BREATH * z.br; U[3] = z.en;
      return U;
    },
  };

  /** the scenes' own drawing: warm-up (programs and pictures before the first frame), textures freed on leaving, no
   *  allocation per frame. Nothing is made (no GL call at all) until a scene is first picked. */
  function sceneKit(G, MO) {
    const gl = G.gl, S = {};
    let ext = null, blank = null, vao = null, inited = false, active = null, pending = null, pendingAt = 0, lastT = -1, flow = 0, swell = 0.25;
    const KICK = new Float32Array(16), HEAD = new Float32Array(2), CAM = new Float32Array(3), HOLE = new Float32Array(4), RES = new Float32Array(2), CAMK = new Float32Array(4), LON = new Float32Array(2);
    const E = { bass: 0.25, mid: 0.3, high: 0.2, level: 0.45, kick: 0 };
    const is = (n) => Object.prototype.hasOwnProperty.call(SCENES, n);
    const warn = (s, ...a) => { if (!s.warned) { s.warned = true; console.warn('SCENE BACKGROUNDS:', ...a); } };
    function init() {
      if (inited) return; inited = true;
      try { ext = gl.getExtension('KHR_parallel_shader_compile'); } catch (e) { ext = null; }
      blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, blank);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.bindTexture(gl.TEXTURE_2D, null);
      vao = gl.createVertexArray();
    }
    function wrap(p) {
      const locs = new Map(), loc = (n) => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(p, n)); return locs.get(n); };
      return {
        p, use() { gl.useProgram(p); return this; },
        u(n, v) { const l = loc(n); if (l === null) return this; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else gl.uniform4fv(l, v); return this; },
        ui(n, v) { const l = loc(n); if (l !== null) gl.uniform1i(l, v); return this; },
        uv(n, arr) { const l = loc(n); if (l !== null) gl.uniform2fv(l, arr); return this; },
      };
    }
    /** compile and link now; with KHR_parallel_shader_compile the driver does it off the frame and poll() asks */
    function job(vs, fs) {
      const p = gl.createProgram(), v = gl.createShader(gl.VERTEX_SHADER), f = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(v, vs); gl.compileShader(v); gl.shaderSource(f, fs); gl.compileShader(f);
      gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      return { p, v, f, done: false, ok: false, prog: null, err: '' };
    }
    function poll(j) {
      if (!j || j.done) return true;
      if (ext && gl.getProgramParameter(j.p, ext.COMPLETION_STATUS_KHR) === false) return false;
      j.done = true; j.ok = !!gl.getProgramParameter(j.p, gl.LINK_STATUS);
      if (!j.ok) j.err = String(gl.getProgramInfoLog(j.p) || '') + ' | ' + String(gl.getShaderInfoLog(j.f) || '') + ' | ' + String(gl.getShaderInfoLog(j.v) || '');
      gl.detachShader(j.p, j.v); gl.detachShader(j.p, j.f); gl.deleteShader(j.v); gl.deleteShader(j.f);
      if (j.ok) j.prog = wrap(j.p); else gl.deleteProgram(j.p);
      return true;
    }
    /** a picture: fetched and decoded (createImageBitmap, or an Image and decode()) BEFORE it is uploaded, outside the frame */
    function layer(url, s) {
      const L = { tex: null, st: 0, cancel: false };      // st: 0 on its way, 1 ready, 2 no pictures in this place, -1 failed
      const up = (src) => {
        if (L.cancel) { if (src && src.close) src.close(); return; }
        let t = null, was = null, fy = null, pm = null, cs = null;
        try {
          was = gl.getParameter(gl.TEXTURE_BINDING_2D); fy = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL); pm = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL); cs = gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL);
          t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm); if (typeof cs === 'number') gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, cs);
          gl.bindTexture(gl.TEXTURE_2D, was || null);
          L.tex = t; L.st = 1; t = null;
        } catch (e) {
          L.st = -1; warn(s, 'could not upload', url, e);
          try { if (t) gl.deleteTexture(t); if (fy !== null) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm); } if (typeof cs === 'number') gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, cs); gl.bindTexture(gl.TEXTURE_2D, was || null); } catch (e2) { /* a lost context */ }
        }
        if (src && src.close) try { src.close(); } catch (e) { /* already closed */ }
      };
      const fail = (e) => { if (!L.cancel) { L.st = -1; warn(s, 'could not load', url, e && e.message ? e.message : e); } };
      const viaImg = () => {
        if (typeof Image === 'undefined') { L.st = 2; return; }
        const img = new Image(); img.decoding = 'async';
        const done = typeof img.decode === 'function' ? null : new Promise((ok, no) => { img.onload = ok; img.onerror = no; });
        img.src = url;
        (done || img.decode()).then(() => up(img), fail);
      };
      if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
        fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
          .then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(up, viaImg);
      } else viaImg();
      return L;
    }
    function free(n) {
      const s = S[n]; if (!s || !s.lay) return;
      for (const L of s.lay) { L.cancel = true; if (L.tex) gl.deleteTexture(L.tex); L.tex = null; }
      s.lay = null; s.readyAt = -1; s.early = false;
    }
    function sweep() {
      if (pending && pending !== active && Date.now() - pendingAt > 15000) pending = null;      // a warm-up nobody came back for
      for (const k in S) if (S[k].lay && k !== heldScene && k !== active && k !== pending) free(k);
    }
    /** where scene n is: programs made (in parallel where the driver can), pictures on their way; 1 / 0 / -1 as warm() */
    function ensure(n) {
      init();
      const D = SCENES[n];
      let s = S[n];
      if (!s) s = S[n] = { fs: job(G.FS_TRI, SPRE + D.fs), ps: D.parts ? job(PVS + D.pvs, PFS) : null, lay: null, bad: false, readyAt: -1, early: false, warned: false };
      if (s.bad) {      // could not be made: tried once more RETRY_MS on (its refused program made again, its pictures asked for again), then never
        if (s.tried || nowMs() - s.badAt < RETRY_MS) return -1;
        s.tried = true; s.bad = false;
        if (s.fs.done && !s.fs.ok) s.fs = job(G.FS_TRI, SPRE + D.fs);
        if (s.ps && s.ps.done && !s.ps.ok) s.ps = job(PVS + D.pvs, PFS);
      }
      if (!s.lay) { s.lay = []; for (const f of D.layers) s.lay.push(layer(SCENE_DIR + f, s)); }
      const a = poll(s.fs), b = poll(s.ps);
      if ((a && !s.fs.ok) || (b && s.ps && !s.ps.ok)) { s.bad = true; s.badAt = nowMs(); warn(s, n, 'program', s.fs.err || (s.ps && s.ps.err)); free(n); return -1; }
      let wait = !(a && b);
      for (const L of s.lay) { if (L.st < 0) { s.bad = true; s.badAt = nowMs(); free(n); return -1; } if (L.st === 0) wait = true; }      // a picture that will not load: asked for once more RETRY_MS on, then never (no request storm)
      return wait ? 0 : 1;
    }
    /** the page picks scene n: 1 ready to show, 0 still warming, -1 cannot be made (a program or a picture failed: keep what was on) */
    function warm(n) {
      if (!is(n)) return -1;
      if (n !== active) { pending = n; pendingAt = Date.now(); }
      return ensure(n);
    }
    function draw(x) {
      const n = active, s = n ? S[n] : null;
      if (!s || !s.fs.prog || !s.lay) return false;
      const D = SCENES[n], t = fin(x.t, 0, 0, 1e7);
      let dt = lastT < 0 ? 0 : t - lastT; if (!(dt >= 0 && dt < 0.25)) dt = 0; lastT = t;
      const A = x.A || {}, k = x.kicks;
      E.bass = fin(A.bass, 0.25, 0, 2); E.mid = fin(A.mid, 0.3, 0, 2); E.high = fin(A.high, 0.2, 0, 2); E.level = fin(A.level, 0.45, 0, 2); E.kick = 0;
      for (let i = 0; i < 8; i++) {
        const age = k ? Number(k[i * 2]) : NaN, st = k ? Number(k[i * 2 + 1]) : NaN;
        KICK[i * 2] = Number.isFinite(age) ? Math.min(99, Math.max(0, age)) : 99; KICK[i * 2 + 1] = Number.isFinite(st) ? Math.min(2, Math.max(0, st)) : 0;
        E.kick += KICK[i * 2 + 1] * Math.exp(-KICK[i * 2] * 3);
      }
      flow += dt * (1 + 1.6 * E.bass + 1.2 * Math.min(2, E.kick)); swell += (E.bass - swell) * Math.min(1, dt * 2);
      if (!(flow < 1e6)) flow = 0;
      if (s.readyAt < 0) s.readyAt = t;
      const on = s.early ? Math.min(1, Math.max(0, (t - s.readyAt) / 0.4)) : 1;
      const h = x.head, c = x.cam, o = x.hole;
      HEAD[0] = fin(h && h[0], 0, -1e4, 1e4); HEAD[1] = fin(h && h[1], 0.05, -1e4, 1e4);
      CAM[0] = fin(c && c[0], 0, -1e4, 1e4); CAM[1] = fin(c && c[1], -0.5, -1e4, 1e4); CAM[2] = fin(c && c[2], 1, -1e4, 1e4);
      for (let i = 0; i < 4; i++) HOLE[i] = fin(o && o[i], 0, -1e4, 1e4);
      RES[0] = G.W; RES[1] = G.H;
      CAMK[0] = 12 / D.cam[0]; CAMK[1] = -2 * D.cam[2]; CAMK[2] = D.par[0]; CAMK[3] = D.par[1];
      const far = s.lay[0] && s.lay[0].tex, near = s.lay[1] && s.lay[1].tex;
      LON[0] = far ? 1 : 0; LON[1] = near ? 1 : 0;
      const aspect = fin(x.aspect, 0.5625, 0.1, 10), viz = fin(x.viz, 0, 0, 1), AWAY = fin(x.away, 0, 0, 1);
      const MU = MOTION.step(MO, t, E.bass, E.level, KICK);      // WORLDS MUSIC: the layers' sway and breath, the energy (all 0 without music)
      gl.disable(gl.BLEND);
      const P = s.fs.prog.use();
      P.u('uMus', MU).u('uMFlow', MO.mf).u('uTime', t).u('uBass', E.bass).u('uMid', E.mid).u('uHigh', E.high).u('uLevel', E.level).u('uAspect', aspect).u('uViz', viz).u('uFlow', flow).u('uSwell', swell).u('uOn', on).u('uCap', D.cap)
        .u('uHead', HEAD).u('uAway', AWAY).u('uCam', CAM).u('uHole', HOLE).uv('uKick', KICK).u('uCamK', CAMK).u('uLOn', LON);
      G.bindTex(0, far || blank); G.bindTex(1, near || blank); P.ui('uFar', 0).ui('uNear', 1);
      const SU = D.storm ? storm(s, P, t) : null;
      G.fsTri();
      if (s.ps && s.ps.prog) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const pp = s.ps.prog.use().u('uMus', MU).u('uMFlow', MO.mf).u('uTime', t).u('uBass', E.bass).u('uFlow', flow).u('uSwell', swell).u('uAspect', aspect).u('uOn', on * (1 - 0.7 * viz)).u('uHead', HEAD).u('uAway', AWAY).u('uRes', RES).uv('uKick', KICK);
        if (SU) pp.u('uStrike', SU[0]).u('uStrike2', SU[1]);
        gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, D.parts * 6);
        gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
    }
    /** STORM THRONE: its three more pictures and its lightning. A lightning that throws is switched off for good (said
     *  once): the storm itself goes on being drawn, dark (the freeze class: a throwing part switches off, never the Mask) */
    const ZERO4 = new Float32Array(4), LON2 = new Float32Array(3), SU = [ZERO4, ZERO4], CASU = new Float32Array(4);
    function storm(s, P, t) {
      const z = s.st || (s.st = STRIKE.make());
      SU[0] = ZERO4; SU[1] = ZERO4; CASU.fill(0);
      if (!s.noBolt) {
        try {
          STRIKE.step(z, t, KICK); SU[0] = z.A4; SU[1] = z.B4;
          // (WORLDS MUSIC) the cascade: this strike's peak, and the strike before it, still fading under it (no dip before a flash)
          if (z.A && z.A !== s.cA) { s.pA = s.cA || null; s.cA = z.A; }
          const pv = s.pA, pa = pv ? t - pv.at : -1;
          CASU[0] = z.A ? fin(z.A.p, 0, 0, 1) : 0;
          if (pv && pa >= 0 && pa < 2.5) { CASU[1] = fin(pv.p, 0, 0, 1); CASU[2] = pa; CASU[3] = fin(pv.x, 0, -1, 1); } else if (pv) s.pA = null;
        } catch (e) {
          SU[0] = ZERO4; SU[1] = ZERO4; CASU.fill(0);
          s.noBolt = true;
          console.warn('SCENE BACKGROUNDS: Storm Throne\'s lightning threw and is switched off (the storm is drawn on, dark):', e && e.message ? e.message : e);
        }
      }
      const L = s.lay, fl = L[2] && L[2].tex, nl = L[3] && L[3].tex, bo = L[4] && L[4].tex;
      LON2[0] = fl ? 1 : 0; LON2[1] = nl ? 1 : 0; LON2[2] = bo ? 1 : 0;
      G.bindTex(2, fl || blank); G.bindTex(3, nl || blank); G.bindTex(4, bo || blank);
      P.ui('uFarL', 2).ui('uNearL', 3).ui('uBolt', 4).u('uLOn2', LON2).u('uStrike', SU[0]).u('uStrike2', SU[1]).u('uCasc', CASU);
      return SU;
    }
    /** once a frame while a scene is the background: the drawing function (draw.cool for mask-looks.js), or null */
    function hook(n, t) {
      if (active !== n) { active = n; MOTION.reset(MO); if (pending === n) pending = null; sweep(); } else if (pending && Date.now() - pendingAt > 15000) sweep();
      const w = ensure(n);
      if (w < 0) return null;                                   // cannot be made: mask-looks.js's Black (the page kept the old one)
      if (w === 0) { S[n].early = true; return null; }          // picked without waiting (a saved setting at start): Black, then a fade
      draw.cool = SCENES[n].cool; draw.scene = n;
      return draw;
    }
    function leave() { if (active || pending) { active = null; MOTION.reset(MO); sweep(); } }
    function stats() {
      const out = {};
      for (const k in S) { const s = S[k]; out[k] = s.bad ? 'broken' : !s.lay ? 'cold' : (s.fs.done && (!s.ps || s.ps.done) && s.lay.every((L) => L.st >= 1)) ? 'ready' : 'warming'; }
      return { active, pending, flow: Math.round(flow * 100) / 100, scenes: out, parallel: !!ext };
    }
    let heldScene=null;
    return { is,warm,hook,leave,stats,hold(){heldScene=active;},release(){heldScene=null;sweep();} };
  }
  // ========================================================================================= /SCENE BACKGROUNDS
  const LABELS = { 'face-world': "Face's World" };
  for (const k in WORLDS) LABELS[k] = WORLDS[k].label;
  // a face style -> its world. Matrix Link and Ethereal Bind (other builders) add theirs with faceWorld(); a style
  // without one gets the Classic world.
  const FACE = { classic: 'world-classic', core: 'world-core', quantum: 'world-quantum' };
  const has = (n) => n === 'face-world' || (Object.prototype.hasOwnProperty.call(WORLDS, n) && WORLDS[n].kind !== 'face');      // a face style's world shows as Face's World, never by its own name
  const resolve = (n, style) => (n === 'face-world' ? FACE[style] || 'world-classic' : n);
  /** a face style gets its own world (a name already in the list, or a new one with its fragment code: { label, fs, tint }) */
  function faceWorld(style, name, def) {
    if (typeof style !== 'string' || typeof name !== 'string' || !/^[a-z0-9-]{1,24}$/.test(name)) return false;
    if (def && typeof def.fs === 'string' && !WORLDS[name]) { WORLDS[name] = { label: String(def.label || name), kind: 'face', face: style, fs: def.fs, tint: def.tint || null }; LABELS[name] = WORLDS[name].label; regTint(name); }
    if (!WORLDS[name]) return false;
    FACE[style] = name; return true;
  }
  /** DEC 9 WORLDS: one more world, from a file of its own (mask/v9/worlds-dec9.js): { label, fs, imgs, lin, cool, tint, extra }; 3D WORLDS: + live (js/v9/world3d-host.js) */
  function add(name, def) {
    if (typeof name !== 'string' || !/^[a-z0-9-]{1,24}$/.test(name) || WORLDS[name] || !def || typeof def.fs !== 'string') return false;
    WORLDS[name] = Object.assign({ kind: 'music' }, def); LABELS[name] = String(def.label || name); regTint(name);
    if (root.VTMaskWorlds) { root.VTMaskWorlds.LISTED.push(name); root.VTMaskWorlds.NAMES.push(name); }
    return true;
  }
  function regTint(n) { const M = root.VTMaskMood; if (M && M.BG && WORLDS[n] && WORLDS[n].tint && !M.BG[n]) M.BG[n] = WORLDS[n].tint; }
  for (const n in WORLDS) regTint(n);

  /** the frame's numbers as the shaders take them: always finite (no music, a broken feed = a calm default, never NaN) */
  function env(A, kicks) { return envInto({ kick: new Float32Array(16) }, A, kicks); }
  function envInto(e, A, kicks) {
    const a = A || {}, k = e.kick;
    for (let i = 0; i < 8; i++) { const age = kicks ? Number(kicks[i * 2]) : NaN, s = kicks ? Number(kicks[i * 2 + 1]) : NaN; k[i * 2] = Number.isFinite(age) ? Math.min(99, Math.max(0, age)) : 99; k[i * 2 + 1] = Number.isFinite(s) ? Math.min(2, Math.max(0, s)) : 0; }
    e.bass = fin(a.bass, 0.25, 0, 2); e.mid = fin(a.mid, 0.3, 0, 2); e.high = fin(a.high, 0.2, 0, 2); e.beat = fin(a.beat, 0, 0, 2); e.level = fin(a.level, 0.45, 0, 2);
    return e;
  }
  // each fire's flicker this frame (1 = as Blender lit it): a flame dances, paper glows steadier, lit doors barely move;
  // the kicks flare them all
  const hsh = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const vnoise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hsh(i) * (1 - u) + hsh(i + 1) * u; };
  function flicker(t, i, kind, e) {
    let kk = 0; for (let j = 0; j < 8; j++) kk += e.kick[j * 2 + 1] * Math.exp(-e.kick[j * 2] * 4); kk = Math.min(kk, 1.2);
    const s = i * 1.37 + 0.5, amp = kind === 2 ? 1 : kind === 1 ? 0.3 : 0.55;
    const v = 0.16 * Math.sin(t * (8.3 + 2.1 * (s % 1)) + s * 20) * (0.6 + 0.4 * Math.sin(t * 2.3 + s * 7)) + 0.24 * (vnoise(t * 6.1 + s * 13) - 0.5) + 0.10 * (e.bass - 0.25);
    return fin(1 + amp * v + 0.40 * kk, 1, 0.3, 3);
  }

  function create(G) {
    const gl = G.gl, progs = {}, pend = {}, bad = {}, badAt = {}, tried = {}, tex = {}, up = [];
    const MO = MOTION.make(), kit = sceneKit(G, MO);      // SCENE BACKGROUNDS: the seven scenes draw through their own kit (nothing made until one is picked)
    let glyph = null, shown = null, dueAt = -1, cur = null, warned = false, imgWarned = false, KHR, sweepAt = 0, clock = 0, moName = null;
    let protectedRoom=null;
    const E = { kick: new Float32Array(16) }, B = { head: [0, 0.05], cam: [0, 0, 1], hole: [0, 0, 0, 0], res: [0, 0] }, FB = new Float32Array(80);
    const fireBuf = {};
    // ---- programs: compiled in parallel where the GPU allows (KHR_parallel_shader_compile); used once linked
    function wrap(p) {
      const locs = new Map(), loc = (n) => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(p, n)); return locs.get(n); };
      return {
        p, use() { gl.useProgram(p); return this; },
        u(n, v) { const l = loc(n); if (l === null) return this; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else if (v.length === 4) gl.uniform4fv(l, v); return this; },
        ui(n, v) { const l = loc(n); if (l !== null) gl.uniform1i(l, v); return this; },
        uv(n, size, arr) { const l = loc(n); if (l === null) return this; if (size === 2) gl.uniform2fv(l, arr); else gl.uniform4fv(l, arr); return this; },
      };
    }
    function fail(w, why) { bad[w] = String(why); badAt[w] = nowMs(); if (!warned) { warned = true; console.warn('V9 BACKGROUNDS:', w, why); } }
    /** world w could not be made (its program refused, or a picture of it did not load or upload): once, RETRY_MS after its last
     *  failure, it is tried again (the program compiled again, those pictures asked for again); never after that (hardening, Dec 3) */
    function again(w) {
      if (tried[w]) return;
      const W = WORLDS[w]; let at = bad[w] ? badAt[w] : -1;
      if (W.imgs) for (const f of W.imgs) { const t = tex[f]; if (t && t.failed && t.at > at) at = t.at; }
      if (at < 0 || nowMs() - at < RETRY_MS) return;
      tried[w] = true; delete bad[w];
      if (W.imgs) for (const f of W.imgs) if (tex[f] && tex[f].failed) delete tex[f];
    }
    function startProg(w) {
      if (progs[w] || pend[w] || bad[w]) return;
      if (KHR === undefined) KHR = (gl.getExtension && gl.getExtension('KHR_parallel_shader_compile')) || null;
      try {
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
        const vs = sh(gl.VERTEX_SHADER, G.FS_TRI), fs = sh(gl.FRAGMENT_SHADER, PRE + WORLDS[w].fs), p = gl.createProgram();
        gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
        pend[w] = { p, vs, fs };
      } catch (e) { fail(w, e); }
    }
    function poll(w) {
      const q = pend[w]; if (!q) return;
      if (KHR && !gl.getProgramParameter(q.p, KHR.COMPLETION_STATUS_KHR || 0x91B1)) return;      // still compiling: ask again next frame
      delete pend[w];
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) { fail(w, 'link: ' + gl.getProgramInfoLog(q.p) + ' ' + (gl.getShaderInfoLog(q.fs) || '')); return; }
      progs[w] = wrap(q.p);
    }
    // ---- pictures: decoded off the frame (img.decode / createImageBitmap), sent up one a frame, freed when unused
    function loadImg(file, srgb) {
      if (tex[file]) return tex[file];
      const t = tex[file] = { tex: null, ready: false, failed: false, none: false, used: clock };
      if (typeof Image === 'undefined') { t.none = true; return t; }
      const img = new Image(), bad2 = () => { if (tex[file] !== t) return; t.failed = true; t.at = nowMs(); if (!imgWarned) { imgWarned = true; console.warn('V9 BACKGROUNDS: picture', file, 'did not load: the background that is on stays'); } };
      img.decoding = 'async'; img.onerror = bad2; img.src = HERE + file;
      const dec = typeof img.decode === 'function' ? img.decode() : new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
      dec.then(() => (typeof createImageBitmap === 'function' ? createImageBitmap(img, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => img) : img))
        .then((src) => { if (tex[file] === t) up.push({ t, src, srgb, file }); else if (src && typeof src.close === 'function') src.close(); }, bad2);
      return t;
    }
    function pump() {
      const j = up.shift(); if (!j) return;
      let g = null, fy = null, pm = null;
      try {
        g = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, g);
        fy = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL); pm = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);      // (put back after: others may count on theirs)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, j.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, j.src); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm);
        j.t.tex = g; j.t.ready = true; g = null;
      } catch (e) {      // (hardening, Dec 3: the texture it had just made is deleted, the unpack state put back; it was leaked before)
        j.t.failed = true; j.t.at = nowMs();
        try { if (g) gl.deleteTexture(g); if (fy !== null) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm); } } catch (e2) { /* a lost context */ }
        if (!imgWarned) { imgWarned = true; console.warn('V9 BACKGROUNDS: picture', j.file || '', 'could not be sent to the graphics card: the background that is on stays'); }
      }
      if (j.src && typeof j.src.close === 'function') try { j.src.close(); } catch (e) { /* already closed */ }      // closed either way (it was left open on a throw)
    }
    /** pictures nobody has drawn for 15 s go (a painted world holds ~45 MB of the graphics card's memory) */
    function sweep() {
      if (clock - sweepAt < 2) return; sweepAt = clock;
      for(const f of Object.keys(tex)){
        const t=tex[f];
        // The camera may have hidden the mask for much longer than 15 s.
        if(!t.ready||clock-t.used<=15||WORLDS[cur]?.imgs?.includes(f)||
           WORLDS[protectedRoom?.cur]?.imgs?.includes(f))continue;
        try{gl.deleteTexture(t.tex);}catch(e){/* lost context */}
        delete tex[f];
      }
    }
    // ---- DEC 9 WORLDS: a MOVING base. A world may name a video (def.video, a file beside its pictures): it plays muted
    // and looped, its frames are decoded by the browser (the graphics card's decoder) and sent up ONLY when there is a new
    // one; nobody waits for it (the world draws on its picture until the first frame is up, then fades to the film); it is
    // paused a second after the world leaves and freed with the pictures. A stepped page (the render tools:
    // root.__videoStepped) does not play it: the tool seeks it frame by frame and every draw sends the frame up.
    const vids = {};
    function loadVid(file) {
      let v = vids[file]; if (v) return v;
      v = vids[file] = { el: null, tex: null, ready: false, failed: false, dirty: true, used: clock, since: 0, w: 0, h: 0, at: -1, ups: 0 };
      if (typeof document === 'undefined') { v.failed = true; return v; }
      const el = v.el = document.createElement('video');
      el.muted = true; el.defaultMuted = true; el.volume = 0; el.loop = true; el.playsInline = true; el.preload = 'auto'; el.disablePictureInPicture = true;
      el.onerror = () => { v.failed = true; };
      if (typeof el.requestVideoFrameCallback === 'function') { const mark = () => { v.dirty = true; if (vids[file] === v) el.requestVideoFrameCallback(mark); }; el.requestVideoFrameCallback(mark); } else v.poll = true;
      el.src = HERE + file;
      (root.__worldVideos || (root.__worldVideos = [])).push(el);      // (the render tools seek them)
      return v;
    }
    /** the video's texture and how far its fade-in is (0..1), or null while there is no frame yet */
    function vidOf(file) {
      const v = loadVid(file); v.used = clock;
      if (v.failed) return null;
      const el = v.el, stepped = !!root.__videoStepped;
      if (!stepped && el.paused && !v.asked) { v.asked = true; const pr = el.play(); if (pr && pr.then) pr.then(() => { v.asked = false; }, () => { v.asked = false; v.dirty = true; }); else v.asked = false; }
      if (el.readyState >= 2 && el.videoWidth > 0) {
        if (v.poll && el.currentTime !== v.at) v.dirty = true;
        if (v.dirty || stepped || !v.ready) {
          let fy = null, pm = null;
          try {
            fy = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL); pm = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            if (!v.tex || v.w !== el.videoWidth || v.h !== el.videoHeight) {
              if (v.tex) gl.deleteTexture(v.tex);
              v.tex = gl.createTexture(); v.w = el.videoWidth; v.h = el.videoHeight; gl.activeTexture(gl.TEXTURE0 + 6); gl.bindTexture(gl.TEXTURE_2D, v.tex);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            } else { gl.activeTexture(gl.TEXTURE0 + 6); gl.bindTexture(gl.TEXTURE_2D, v.tex); }      // (its own unit: the pictures' units keep theirs)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);      // (plain RGBA: the browser's straight copy from its decoder, card to card; an sRGB texture takes its slow road, measured: frames of 25-70 ms. The shader undoes the curve)
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm);
            if (!v.ready) { v.ready = true; v.since = clock; }
            v.dirty = false; v.at = el.currentTime; v.ups++;
          } catch (e) {
            v.failed = true; try { if (fy !== null) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm); } } catch (e2) { /* a lost context */ }
            if (!imgWarned) { imgWarned = true; console.warn('V9 BACKGROUNDS: video', file, 'could not be sent to the graphics card: the world stays on its picture'); }
            return null;
          }
        }
      }
      if (!v.ready) return null;
      VID.tex = v.tex; VID.on = stepped ? 1 : Math.min(1, Math.max(0, (clock - v.since) / 0.6)); VID.asp = v.w / Math.max(1, v.h);
      return VID;
    }
    const VID = { tex: null, on: 0, asp: 0.5625 }, VIDU = new Float32Array(2);
    /** a video nobody drew this second is paused (no decoding behind another background); after 15 s it is freed */
    function restVids() {
      for (const f of Object.keys(vids)) {
        const v = vids[f], idle = clock - v.used;
        if (idle > 1 && v.el && !v.el.paused) { try { v.el.pause(); } catch (e) { /* gone */ } }
        if (idle > 15) {
          try { if (v.tex) gl.deleteTexture(v.tex); } catch (e) { /* lost context */ }
          if (v.el) { try { v.el.pause(); v.el.removeAttribute('src'); v.el.load(); } catch (e) { /* gone */ } const L = root.__worldVideos, i = L ? L.indexOf(v.el) : -1; if (i >= 0) L.splice(i, 1); }
          delete vids[f];
        }
      }
    }
    // ---- 3D WORLDS (js/v9/world3d-host.js): a LIVE base. A world may bring a source of its own (def.live): something that
    // draws a picture of its own every frame (a real-time 3D scene on a canvas of its own). live.prep(w, h) starts making it,
    // live.state() says 'ready' | 'wait' | 'fail', live.frame(t, x, e, w, h) draws this frame and gives its canvas (null = none
    // this frame: the last one stays), live.rest(idle s) is told every frame while nobody draws it (it frees itself).
    // The canvas goes up as the video does (plain RGBA, its own unit) and the shader reads it as uVid.
    const lives = {};
    function liveOf(w, W, x, e) {
      let v = lives[w]; if (!v) v = lives[w] = { tex: null, w: 0, h: 0, ready: false, since: 0, used: clock, failed: false };
      v.used=clock;
      const incoming=protectedRoom&&w!==protectedRoom.cur;
      if(v.failed&&clock-v.failedAt>=4)v.failed=false;
      if(v.failed)return !incoming&&v.ready?liveTexture(v):null;
      let c = null; try { c = W.live.frame(clock, x, e, G.W, G.H); } catch (err) { c = null; if (!imgWarned) { imgWarned = true; console.warn('3D WORLDS:', w, 'threw while drawing (its last picture stays):', err && err.message ? err.message : err); } }
      if (c && c.width > 0 && c.height > 0) {
        let fy = null, pm = null;
        try {
          fy = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL); pm = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.activeTexture(gl.TEXTURE0 + 6);
          if (!v.tex) {
            v.tex=gl.createTexture();
            if(!v.tex)throw new Error('World texture allocation failed');
            gl.bindTexture(gl.TEXTURE_2D,v.tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          } else gl.bindTexture(gl.TEXTURE_2D, v.tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
          if((!v.ready||v.w!==c.width||v.h!==c.height)&&gl.getError()!==gl.NO_ERROR)
            throw new Error('World texture upload failed');
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm);
          v.w = c.width; v.h = c.height; if (!v.ready) { v.ready = true; v.since = clock; }
        } catch (err) {
          v.failed=true;v.failedAt=clock;
          try { if (fy !== null) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm); } } catch (e2) { /* a lost context */ }
          if (!imgWarned) { imgWarned = true; console.warn('3D WORLDS:', w, 'could not be sent to the graphics card'); }
          if(incoming||!v.ready)return null;
        }
      }else if(incoming)return null;
      if (!v.ready) return null;
      return liveTexture(v);
    }
    function liveTexture(v){
      // The HDR veil owns the reveal. A valid live texture must never
      // start at zero gain behind that veil, even on a quick return.
      VID.tex=v.tex;VID.on=1;VID.asp=v.w/Math.max(1,v.h);
      return VID;
    }
    function restLives() {
      for (const w of Object.keys(lives)) {
        // A slow frame (for example the first hand shader) is not a scene change.
        if (cur===w || protectedRoom?.cur===w) continue;
        const v = lives[w], idle = clock - v.used, W = WORLDS[w];
        if (idle > 0.5 && W && W.live && typeof W.live.rest === 'function') { try { W.live.rest(idle); } catch (e) { /* its own business */ } }
        if (idle > 15) { try { if (v.tex) gl.deleteTexture(v.tex); } catch (e) { /* lost context */ } delete lives[w]; }
        else if (idle > 0.5) v.ready = false;      // (it comes back from its first new picture, never an old one)
      }
    }
    // The Mask's main canvas can stay warm while a hero is on air. The
    // full-size copies of independent world canvases are no longer drawn.
    function parkLiveWorlds() {
      for (const w of Object.keys(lives)) {
        const tex = lives[w].tex;
        if (tex && VID.tex === tex) { VID.tex = null; VID.on = 0; }
        try { if (tex) gl.deleteTexture(tex); } catch (e) { /* context lost */ }
        delete lives[w];
      }
    }
    function texOf(w) {
      const W = WORLDS[w];
      if (W.glyphs) { if (!glyph) glyph = makeGlyphs(); return glyph.ready ? [glyph.tex] : null; }
      if (!W.imgs) return null;
      const ts = W.imgs.map((f, i) => loadImg(f, W.lin ? !W.lin[i] : i < 3));      // (DEC 9 WORLDS: a world may say which of its pictures are linear)
      if (ts.some((t) => !t.ready)) return null;
      for (const t of ts) t.used = clock;
      return ts.map((t) => t.tex);
    }
    function makeGlyphs() {
      const t = { tex: gl.createTexture() };
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      let c = null;
      try {
        c = document.createElement('canvas'); c.width = c.height = 512;
        const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 50px "MS Gothic", "Yu Gothic", Consolas, monospace';
        const GL = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789REACTIV♪♫';      // the countdown card's glyphs (js/v9-show-gl.js)
        for (let i = 0; i < 64; i++) g.fillText(GL[i % GL.length], (i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 34);
      } catch (e) { c = null; }
      if (c) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      t.ready = !!c; return t;
    }
    /** start compiling it (and decoding its pictures) now, so the frame that first shows it does not pay for it */
    function prepW(w) { startProg(w); poll(w); texOf(w); const L = WORLDS[w].live; if (L && typeof L.prep === 'function') { try { L.prep(G.W, G.H); } catch (e) { /* its state says so */ } } }      // (3D WORLDS: its scene starts loading now)
    function prep(name, style) { if (kit.is(name)) { kit.warm(name); return true; } if (!has(name)) return false; const w = resolve(name, style); if (name === 'face-world') shown = w; prepW(w); return true; }
    function stateW(w) {
      again(w);
      if (bad[w]) return 'fail';
      startProg(w); poll(w); if (bad[w]) return 'fail';
      const W = WORLDS[w];
      if (W.imgs) { texOf(w); for (const f of W.imgs) { const t = tex[f]; if (!t || t.failed) return 'fail'; if (!t.ready && !t.none) return 'wait'; } }
      if (W.glyphs && !glyph) glyph = makeGlyphs();
      // A room selected for a return must not be retired by the running
      // room's idle sweep between readiness and its first visible frame.
      if(W.live&&lives[w]){
        if(lives[w].failed&&clock-lives[w].failedAt<4)return 'fail';
        lives[w].used=clock;
      }
      if (W.live) { let ls = 'fail'; try { ls = W.live.state(G.W, G.H); } catch (e) { ls = 'fail'; } if (ls !== 'ready') return ls === 'wait' ? 'wait' : 'fail'; }      // 3D WORLDS: its scene is built and warm
      return progs[w] ? 'ready' : 'wait';
    }
    /** a place that cannot be had (a picture or its program failed) is drawn as it was before it was one; once it can, it is back the next time it is picked */
    const low = {};
    // A show that STARTS in such a place (nothing was drawn yet): the page keeps its built-in studio until we say ready, and gives up after 15 s.
    // So the old drawing, which needs no pictures, stands in at once and melts into the place when that is there. In the middle of a show the
    // world that is on stays instead. early = the place it stands in for; melt = { to, from, at } while one turns into the other.
    const MELT = 0.6; let drawn = false, early = null, melt = null;
    function sure(w) {
      const q = WORLDS[w] && WORLDS[w].plain; if (!q) return w;
      if (!drawn) startProg(q);      // the small one first
      const st = stateW(w); if (low[w]) { if (st === 'ready' && cur !== q) delete low[w]; } else if (st === 'fail') low[w] = true;
      return low[w] || (st === 'wait' && (!drawn || early === w) && stateW(q) === 'ready') ? q : w;
    }
    function stand(name, w) {
      if (melt && (melt.to !== w || clock < melt.at || clock - melt.at >= MELT)) melt = null;
      const q = WORLDS[name] && WORLDS[name].plain;
      if (early === name && w === name) melt = { to: w, from: q, at: clock };
      early = q && w === q && !low[name] ? name : null;
      if (drawn && !early && !melt && w === name && progs[q]) { try { gl.deleteProgram(progs[q].p); } catch (e) { /* a lost context */ } delete progs[q]; }      // its work is done
    }
    const melted = () => { const k = melt ? (clock - melt.at) / MELT : 1; return k * k * (3 - 2 * k); };
    /** 'ready' | 'wait' | 'fail' (the page swaps it in once ready; a 'fail' keeps the background that is on) */
    function state(name, style) {
      if (kit.is(name)) { const k = kit.warm(name); return k > 0 ? 'ready' : k < 0 ? 'fail' : 'wait'; }      // SCENE BACKGROUNDS: its kit warms it (programs, pictures)
      if (!has(name)) return 'fail'; return stateW(sure(resolve(name, style)));
    }
    function fireData(w) {
      const W = WORLDS[w];
      if (!fireBuf[w]) { const a = new Float32Array(80); W.fires.forEach((f, i) => { if (i < 20) a.set([f[0], f[1], f[2], f[3]], i * 4); }); fireBuf[w] = a; }
      for (let i = 0; i < Math.min(20, W.fires.length); i++) { const f = W.fires[i], k = W.fireKind[i]; FB[i * 4] = f[4]; FB[i * 4 + 1] = flicker(clock, i, k, E); FB[i * 4 + 2] = k; FB[i * 4 + 3] = (i * 0.618) % 1 * 10; }
      return fireBuf[w];
    }
    /** mask-looks.js calls this right after its background: draws the world over it, light added, in the HDR scene */
    function draw(x) {
      if (!cur) return;
      const k = melted(); if (k < 1) paint(melt.from, x, 1 - k);
      const r = paint(cur, x, k); if (r !== false) drawn = true; return r;
    }
    function paint(w, x, part) {
      again(w);
      if (!progs[w]) { startProg(w); poll(w); }
      const P = progs[w]; if (!P) return false;
      const e = envInto(E, x.A, x.kicks), tx = texOf(w), W = WORLDS[w];
      if((W.imgs||W.glyphs)&&!tx)return false;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      B.res[0] = G.W; B.res[1] = G.H;
      finvInto(B.cam, x.cam, [0, 0, 1]);
      if (W.kind === 'painted') { const MU = MOTION.step(MO, x.t, e.bass, e.level, e.kick); B.cam[0] += MU[0] * PAINT_SWAY; B.cam[1] += MU[1] * PAINT_SWAY; }      // WORLDS MUSIC: the painted layers sway with the music through the lens's own drift (the near one at most MOTION.NEAR_PX px; 0 without music)
      P.use().u('uTime', fin(x.t, 0, 0, 1e7)).u('uBass', e.bass).u('uMid', e.mid).u('uHigh', e.high).u('uBeat', e.beat).u('uLevel', e.level).uv('uKick', 2, e.kick)
        .u('uHead', finvInto(B.head, x.head, [0, 0.05])).u('uAway', fin(x.away, 0, 0, 1)).u('uAspect', fin(x.aspect, 0.5625, 0.1, 10)).u('uHeadR', fin(x.headR, 0.4, 0, 4)).u('uCam', B.cam).u('uViz', fin(x.viz, 0, 0, 1)).u('uHole', finvInto(B.hole, x.hole, [0, 0, 0, 0])).u('uRes', B.res).u('uGain', (root.RVStage?.gain?.() ?? 1) * part);
      if (tx) { for (let i = 0; i < tx.length; i++) G.bindTex(i, tx[i]); P.ui('uTex', 0).u('uTexOn', 1); if (tx.length > 1) P.ui('uTex1', 1).ui('uTex2', 2).ui('uTex3', 3); for (let i = 4; i < tx.length; i++) P.ui('uTex' + i, i); } else P.u('uTexOn', 0);
      if (W.video) { const V = vidOf(W.video); if (V) { G.bindTex(6, V.tex); VIDU[0] = V.on; VIDU[1] = V.asp; P.ui('uVid', 6).u('uVidOn', VIDU); } else { VIDU[0] = 0; VIDU[1] = 0.5625; P.ui('uVid', 0).u('uVidOn', VIDU); } }      // DEC 9 WORLDS: its moving base (none yet = its picture)
      if(W.live){
        const V=liveOf(w,W,x,e);
        if(!V){gl.disable(gl.BLEND);return false;}
        G.bindTex(6,V.tex);VIDU[0]=V.on;VIDU[1]=V.asp;
        P.ui('uVid',6).u('uVidOn',VIDU);
      }
      const flip = W.words && gl.canvas && gl.canvas.classList && gl.canvas.classList.contains('rvFlip') ? 1 : 0; P.u('uFlip', flip);      // Mirror (js/mask-page.js): its signs must still read right
      if (W.extra) W.extra(P, x, e, fin(x.t, 0, 0, 1e7), flip);      // DEC 9 WORLDS (mask/v9/worlds-dec9.js): a world's own numbers (what the song is doing: its drop, its sections)
      if (W.fires) { const fd = fireData(w); P.uv('uFire', 4, fd).uv('uFireB', 4, FB).ui('uFireN', Math.min(20, W.fires.length)).u('uOS', OS).u('uScene', W.scene).u('uPK', PK); }
      G.fsTri();
      gl.disable(gl.BLEND);
    }
    /** once a frame: null for a background of mask-looks.js's own; otherwise the drawing function */
    function hook(name, style, t, defer=false) {
      clock = fin(t, clock, 0, 1e7);
      if (name !== moName) { moName = name; MOTION.reset(MO); }      // WORLDS MUSIC: a change of background carries nothing of the music's touch over
      pump(); for (const w in pend) poll(w); sweep(); restVids(); restLives();
      if (kit.is(name)) { cur = null; drawn = true; stand('', ''); return kit.hook(name, t); }      // SCENE BACKGROUNDS
      kit.leave();
      if (!has(name)) { cur = null; stand('', ''); return null; }
      let w = sure(name);
      if (name === 'face-world') {
        const want = resolve(name, style);
        if (!shown) { shown = want; prepW(want); }
        if (want !== shown) {
          prepW(want);
          if (tfBusy() || stateW(want) !== 'ready') dueAt = -1;                                     // not over a transform, and only once it can draw
          else if (dueAt < 0) dueAt = clock; else if (!defer && clock - dueAt > 2.5) take(name, style);      // nobody burned it in: it comes anyway
        } else dueAt = -1;
        w = shown;
      }
      stand(name, w); const k = melted();
      cur = w; draw.cool = (WORLDS[w].cool || 0) * k + (melt ? WORLDS[melt.from].cool || 0 : 0) * (1 - k); return draw;      // (DEC 9 WORLDS: a world under water keeps its blue darks, as the scenes do)
    }
    function due(name, style) { if (name !== 'face-world' || !shown) return false; const want = resolve(name, style); return shown !== want && !tfBusy() && stateW(want) === 'ready'; }
    function take(name, style) { if (name !== 'face-world') return false; shown = resolve(name, style); dueAt = -1; prepW(shown); return true; }
    /** SCENE BACKGROUNDS (its name in that branch): state() as a number, 1 ready, 0 still warming, -1 cannot be */
    function warm(name, style) { const st = state(name, style); return st === 'ready' ? 1 : st === 'wait' ? 0 : -1; }
    // Keep the outgoing scene alive until the first replacement frame is
    // accepted. A failed transition can resume the same underlying stage.
    function tick(t){clock=fin(t,clock,0,1e7);}
    function hold(){
      protectedRoom={cur,shown};kit.hold();
    }
    function restore(){if(protectedRoom)shown=protectedRoom.shown;dueAt=-1;}
    function release(){protectedRoom=null;kit.release();}
    return { prep, state, warm, hook, due, take, tick, hold, restore, release, parkLiveWorlds, stats: () => ({ shown, compiled: Object.keys(progs), pending: Object.keys(pend), broken: Object.keys(bad), errors: Object.assign({}, bad), pictures: Object.keys(tex).filter((f) => tex[f].ready), scenes: kit.stats() }) };
  }
  root.VTMaskWorlds = { create, add, has, resolve, faceWorld, env, LISTED: LISTED.slice(), NAMES: Object.keys(WORLDS), LABELS, FACE, WORLDS, tfBusy, MANUAL: SCENE_NAMES.slice(), SCENES: SCENE_NAMES.slice(), STRIKE, MOTION, PAINT_SWAY };      // SCENE BACKGROUNDS: MANUAL = picked by hand only, never in the beat shuffle (ruling R30); STRIKE = Storm Throne's lightning gate (its tests)
})(typeof window !== 'undefined' ? window : globalThis);
