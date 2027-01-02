// V4 MASK: the three looks (and a plain "clay" look for checking the geometry). Needs mask-gl.js; draws what
// mask-core.js produced. One call per frame:
//   const L = VTMaskLooks.create(G, core);
//   L.draw('chrome' | 'particles' | 'obsidian' | 'clay', { time, audio: { bass, mid, high, beat, level }, kicks: [[age, strength] x8],
//          hits: [[age, strength] x4], head: { R, x, y, scale } });
// Design notes (why each look is built the way it is) are in review/V4-MASK-NOTES.md.
(function (root) {
  'use strict';
  const { M4 } = root.VTMaskGL;
  const CRIM = 'vec3(1.0, 0.045, 0.03)';                    // crimson in linear light: warm, so hot cores go to warm white, never pink
  const COMMON = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform mat4 uModel, uViewProj; uniform vec3 uCam; uniform float uTime, uBass, uMid, uHigh, uBeat, uLevel, uEnvRot;
  uniform vec2 uKick[8]; uniform vec2 uHit[4];
  // round 3: the palette (mask-mood.js) and the gift / chat effects (mask-fx.js)
  uniform vec3 uShade, uShade2, uKeyCol, uAccent, uRingCol; uniform vec4 uFlash; uniform float uRainbow, uPulse, uShatter, uGain; uniform vec2 uRing;
  uniform vec4 uImp[10]; uniform vec4 uImpT[10]; uniform vec3 uImpC[10]; uniform int uNImp; uniform vec4 uLock; uniform vec4 uLockCol; uniform vec4 uTap[6]; uniform float uStreak, uViz; uniform int uBg; uniform vec4 uBgHue;
  // V8 (mask-v8.js; all zero = nothing changes): uDmg = holes that stay (rest space xyz, radius), uV8 = (cracks 0..1, cosmic 0..1, heat 0..1, spare), uV8Fire = the colour of what burns inside
  uniform vec4 uDmg[16]; uniform highp int uNDmg; uniform vec4 uV8; uniform vec3 uV8Fire;
  vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
  // V9 COLOURS: the house crimson is a number the picked colour theme sets (no theme = the constant it always was: CRIM3 below)
  uniform vec3 uCrim;
  #define CRIM uCrim
  float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
  vec3 hash3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453123); }
  float hash1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float v8dmg(vec3 at, float rnd) {
    float d = 0.0;
    for (int i = 0; i < 16; i++) { if (i >= uNDmg) break; float q = length(at - uDmg[i].xyz) / max(uDmg[i].w, 1e-3) + 0.09 * sin(at.x * 23.0 + at.y * 17.0 + float(i) * 2.4); d = max(d, 1.0 - smoothstep(0.60 + 0.32 * rnd, 1.0, q)); }
    return d;
  }
  // cracks: the edges of a 3D cell pattern fixed to his resting face -> (distance to the nearest edge, the cell's own number)
  vec2 v8cell(vec3 p) {
    vec3 ip = floor(p), fp = fract(p); float f1 = 9.0, f2 = 9.0, id = 0.0;
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 g = vec3(float(x), float(y), float(z)), o = hash3(ip + g), r = g + o - fp; float d = dot(r, r);
      if (d < f1) { f2 = f1; f1 = d; id = o.x; } else if (d < f2) f2 = d;
    }
    return vec2(sqrt(f2) - sqrt(f1), id);
  }
  float v8crack(vec3 at, out float cid) {
    vec2 ce = v8cell(at * 2.3 + 4.7); cid = ce.y;
    float reach = 1.0 - smoothstep(uV8.x * 3.6 - 0.55, uV8.x * 3.6, length(at - vec3(0.0, -0.45, 0.35)) + 0.5 * ce.y);
    return (1.0 - smoothstep(0.0, 0.035 + 0.075 * uV8.x, ce.x)) * reach;
  }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  // V9 HYPE (mask-hype.js; uHyW.w = 0 = nothing changes): the face's own material per rank, and the front of a rank-up crossing it.
  // uHyA / uHyB = the material before / behind the front: (coal edges, magma veins, molten, shards); uHyA2 / uHyB2 = (gold, stained
  // dark, a light crossing the face, glow); uHyW = (the front 0..1 or -1, how it crosses, lift, on); uHyP = (shards open, the light's
  // height, held breath, spare); uHyC = what burns, uHyC2 = the gold
  uniform vec4 uHyA, uHyB, uHyA2, uHyB2, uHyW, uHyP; uniform vec3 uHyC, uHyC2;
  // DEC 9 HANDS v2 (js/v9/fx-hand-powers.js lights(); uHL[i].w = 0 = nothing changes): up to 4 lights of his hand powers fall on the face.
  // uHL = (x, y in the frame: x -uHLA..uHLA, y -1..1; reach; strength), uHLc = their colours
  uniform vec4 uHL[4]; uniform vec3 uHLc[4]; uniform float uHLA;
  float hyFront(vec3 at, out float band) {
    band = 0.0; if (uHyW.x < 0.0) return 1.0;
    float kd = uHyW.y, d;
    if (kd < 0.5) d = length(at - vec3(0.0, -0.45, 0.45)) / 1.80;
    else if (kd < 1.5) d = (1.10 - at.y) / 3.1;
    else if (kd < 2.5) d = 1.0 - length((at.xy - vec2(0.0, -0.45)) / vec2(1.05, 1.52));
    else if (kd < 3.5) d = min(length(at.xy - vec2(-0.5, 0.15)), length(at.xy - vec2(0.5, 0.15))) / 2.2;
    else if (kd < 5.5) d = length(at.xy - vec2(0.0, -0.95)) / 2.2;
    else d = length(at.xy - vec2(0.0, 0.55)) / 2.6;
    d = clamp(d, 0.0, 1.06) + (vnoise(at * 3.3 + 7.0) - 0.5) * 0.14;
    float f = uHyW.x * 1.42 - 0.15, x = (d - f) / 0.070;
    band = exp(-x * x) * smoothstep(0.06, 0.34, f) * (1.0 - smoothstep(0.92, 1.0, uHyW.x));
    return 1.0 - smoothstep(f - 0.03, f + 0.03, d);
  }
  float hyVein(vec3 at) { float rv = abs(vnoise(at * 3.0 + 11.0) - 0.5) * 2.0, rv2 = abs(vnoise(at * 6.5 + 3.0) - 0.5) * 2.0; return max(1.0 - smoothstep(0.0, 0.17, rv), 0.6 * (1.0 - smoothstep(0.0, 0.10, rv2))); }
  vec3 hyLava(vec3 at, float t) { float ln = vnoise(at * vec3(2.6, 1.7, 2.6) + vec3(0.0, t * 0.55, 0.0)) * 0.6 + 0.4 * vnoise(at * 6.0 + vec3(0.0, t * 0.9, 1.0)); return mix(vec3(0.9, 0.07, 0.02), mix(uHyC, vec3(1.0, 0.9, 0.55), 0.4), smoothstep(0.35, 0.75, ln)) * (0.35 + 2.4 * ln * ln); }
  `;
  const FACE_VS = COMMON + `
  layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNrm; layout(location = 2) in vec3 aRest; layout(location = 3) in vec4 aMask; layout(location = 4) in vec2 aMask2; layout(location = 5) in float aAct; layout(location = 6) in vec3 aUv; layout(location = 7) in vec3 aTan;
  out vec3 vUv; out vec3 vTan;
  out vec3 vWorld, vNrm, vRest; out vec4 vMask; out vec2 vMask2; out float vAct;
  uniform float uRipple, uShrink;
  void main() {
    vec3 p = aPos;
    // a kick sends one ring of displacement out from the middle of the face (the silhouette moves with it)
    float d = 0.0, r = length(aRest - vec3(0.0, -0.45, 0.5));
    for (int i = 0; i < 8; i++) { float age = uKick[i].x, x = r - age * 4.2; d += cos(x * 9.0) * exp(-x * x * 9.0) * uKick[i].y * exp(-age * 2.4); }
    p += aNrm * (d * uRipple - uShrink);
    vec4 w = uModel * vec4(p, 1.0);
    vWorld = w.xyz; vNrm = mat3(uModel) * aNrm; vRest = aRest; vMask = aMask; vMask2 = aMask2; vAct = aAct; vUv = aUv; vTan = mat3(uModel) * aTan;
    gl_Position = uViewProj * w;
  }`;
  const MAT = (root.RVMaterial && root.RVMaterial.MARK) || '';      // the shared material (js/v9/mask-material.js); its program is made beside the picture, and without it the heads are drawn as before

  // ------------------------------------------------------------------------------------------------ LIQUID CHROME
  // A mirror shows only its surroundings, so the look is the room: black, with one long white soft box overhead
  // (the form), a warm low fill (the chin never goes dead), two crimson strips at the sides (the cheeks), a rim
  // behind (the edge against the void), and crimson rings round the lens that open on every kick. A ring round the
  // lens mirrors as a contour of equal slope, so each kick sweeps a red contour line out over forehead and cheeks.
  const ENV_CHROME = `
  vec3 envChrome(vec3 d, float sf) {
    float ca = cos(uEnvRot), sa = sin(uEnvRot);
    vec3 q = vec3(ca * d.x + sa * d.z, d.y, -sa * d.x + ca * d.z);
    float el = asin(clamp(q.y, -1.0, 1.0)), az = atan(q.x, q.z);
    vec3 c = vec3(0.012, 0.011, 0.010) * smoothstep(-0.5, 0.9, q.y);
    float key = band(el, 0.66, 0.98, 0.04 + sf) * band(az, -0.95, 0.55, 0.06 + sf);
    float mull = smoothstep(0.012, 0.04, abs(fract((az + 0.95) / 0.5 + 0.5) - 0.5));
    c += key * mix(0.45, 1.0, mull) * vec3(3.4, 3.28, 3.12) * (0.8 + 0.4 * uMid);
    c += band(el, -0.85, -0.40, 0.09 + sf) * band(az, -0.35, 0.95, 0.12 + sf) * vec3(1.0, 0.86, 0.76) * 0.30;
    float side = band(el, -0.45, 0.70, 0.10 + sf) * (band(az, 1.36, 1.50, 0.03 + sf) + band(az, -1.64, -1.50, 0.03 + sf));
    c += side * CRIM * (1.4 + 1.6 * uBeat + 0.6 * uBass);
    c += band(abs(az), 2.35, 3.3, 0.2) * band(el, -0.4, 0.7, 0.2) * CRIM * (0.30 + 0.5 * uBass);
    // rings round the lens
    float th = acos(clamp(d.z, -1.0, 1.0));
    float g = (th - 0.36) / (0.030 + sf * 0.3);
    vec3 rc = CRIM;
    c += rc * exp(-g * g) * (0.05 + 0.9 * uBass * uBass);
    for (int i = 0; i < 8; i++) {
      float age = uKick[i].x, rad = 0.10 + 1.55 * (1.0 - exp(-age * 2.6)), w = 0.035 + age * 0.07 + sf * 0.3, x = (th - rad) / w;
      c += rc * exp(-x * x) * uKick[i].y * exp(-age * 3.2) * 3.2;
    }
    return c;
  }`;
  const CHROME_FS = COMMON + ENV_CHROME + `
  in vec3 vWorld, vNrm, vRest; in vec4 vMask; in vec2 vMask2; in float vAct; out vec4 o;
  void main() {
    vec3 N = normalize(vNrm); bool back = !gl_FrontFacing; if (back) N = -N;
    vec3 V = normalize(uCam - vWorld), p = vRest; float t = uTime;
    // liquid: slow swells that grow with the bass and where his face is working, a fine shiver from the highs
    vec3 w = vec3(sin(p.y * 4.3 + t * 1.1) + sin(p.z * 5.1 - t * 0.8 + p.x * 2.0), sin(p.x * 3.7 - t * 0.9) + sin(p.z * 4.4 + t * 1.3 + p.y * 1.7), sin(p.x * 4.9 + t * 0.7) + sin(p.y * 3.3 - t * 1.2));
    w += vec3(sin(p.y * 17.0 + t * 5.0), sin(p.x * 19.0 - t * 6.0), sin(p.z * 23.0 + t * 4.0)) * uHigh * 0.20;
    float amp = 0.003 + 0.009 * uBass;
    vec3 c0 = vec3(0.0, -0.45, 0.5); float r = length(p - c0); vec3 rd = (p - c0) / max(r, 1e-3);
    for (int i = 0; i < 8; i++) { float age = uKick[i].x, x = r - age * 4.2; N += rd * (sin(x * 9.0) * exp(-x * x * 9.0) * uKick[i].y * exp(-age * 2.4) * 0.14); }
    N = normalize(N + w * amp);
    float nv = clamp(dot(N, V), 0.0, 1.0);
    vec3 R = reflect(-V, N);
    float satin = 0.05 * vMask.x + 0.03 * vMask.z;                       // lips and brow ridge: a slightly softer mirror, so they read as features
    vec3 col = envChrome(R, satin) * mix(vec3(0.93, 0.92, 0.90), vec3(1.0), pow(1.0 - nv, 5.0));
    // a hair of crimson light inside the lip line and the lid line: where his mouth and eyes are, at any size
    float line = smoothstep(0.55, 0.9, vMask2.x) + 0.7 * smoothstep(0.6, 0.95, vMask.y) + 1.6 * smoothstep(0.66, 0.9, vMask.z);   // lips, lids, brow line
    col += CRIM * line * (0.16 + 0.45 * uBeat + 0.25 * uBass);
    if (back) col = col * 0.10 + vec3(0.004, 0.002, 0.002);
    o = vec4(col, 1.0);
  }`;

  // ------------------------------------------------------------------------------------------------ MOLTEN OBSIDIAN
  // Black volcanic glass over a glow. The glass is chipped into plates (the cells of a 3D Voronoi pattern fixed to
  // his neutral face): each plate tilts a little, so the white soft box breaks into shards as he moves. The cracks
  // are the same pattern's edges, so light comes out exactly between the plates. How hot a crack is: the music's
  // level opens them from his eyes and mouth outward, a kick sends a front of heat across the face that cools behind
  // itself (white -> orange -> crimson -> dark), and where his face is working the cracks run hotter. A second, finer
  // and deeper layer (looked up a little way along the view ray) glows under the glass, so the heat has depth.
  const OBS_FS = COMMON + `
  in vec3 vWorld, vNrm, vRest; in vec4 vMask; in vec2 vMask2; in float vAct; out vec4 o;
  vec2 voro(vec3 x, out vec3 id) {
    vec3 n = floor(x), f = fract(x); float f1 = 8.0, f2 = 8.0; id = vec3(0.0);
    for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec3 g = vec3(float(i), float(j), float(k)), h = hash3(n + g), r = g + h - f; float d = dot(r, r);
      if (d < f1) { f2 = f1; f1 = d; id = h; } else if (d < f2) f2 = d;
    }
    return vec2(sqrt(f1), sqrt(f2));
  }
  vec3 lava(float t) {
    vec3 c = mix(vec3(0.0), vec3(0.10, 0.002, 0.002), smoothstep(0.0, 0.25, t));
    c = mix(c, vec3(0.85, 0.036, 0.024), smoothstep(0.2, 0.55, t));
    c = mix(c, vec3(2.6, 0.15, 0.07), smoothstep(0.5, 0.8, t));
    c = mix(c, vec3(6.0, 0.85, 0.30), smoothstep(0.75, 1.0, t));
    return mix(c, vec3(12.0, 5.0, 2.6), smoothstep(1.0, 1.5, t));
  }
  vec3 envObs(vec3 d) {
    float ca = cos(uEnvRot), sa = sin(uEnvRot);
    vec3 q = vec3(ca * d.x + sa * d.z, d.y, -sa * d.x + ca * d.z);
    float el = asin(clamp(q.y, -1.0, 1.0)), az = atan(q.x, q.z);
    vec3 c = vec3(0.020, 0.017, 0.016) * smoothstep(-0.4, 0.9, q.y);
    c += band(el, 0.55, 1.0, 0.05) * band(az, -1.1, 0.5, 0.06) * vec3(6.5, 6.2, 5.8);
    c += band(el, -0.2, 0.9, 0.05) * band(az, 1.15, 1.27, 0.02) * vec3(3.0, 2.8, 2.6);
    c += band(el, -0.15, 0.35, 0.12) * band(az, -1.35, -0.55, 0.15) * vec3(0.75, 0.70, 0.66);
    c += band(abs(az), 2.2, 3.3, 0.2) * band(el, -0.4, 0.7, 0.2) * vec3(1.0, 0.16, 0.10) * (0.7 + 1.2 * uBass);
    c += smoothstep(-0.25, -0.85, q.y) * CRIM * (0.25 + 1.0 * uBass + 0.9 * uBeat);      // the glow below, mirrored under chin, nose and brow
    return c;
  }
  void main() {
    vec3 N = normalize(vNrm); bool back = !gl_FrontFacing; if (back) N = -N;
    vec3 V = normalize(uCam - vWorld), p = vRest;
    vec3 id, id2, id3;
    vec2 f = voro(p * 2.5 + 3.7, id); float e = f.y - f.x;
    vec2 g = voro(p * 5.6 + 11.1, id2); float e2 = g.y - g.x;
    float smoothArea = clamp(vMask.y * 1.4 + vMask2.x, 0.0, 1.0);             // lids and the lip line stay smooth glass
    float crack = (1.0 - smoothstep(0.006, 0.022 + fwidth(e) * 1.5, e));
    float crack2 = 1.0 - smoothstep(0.004, 0.020 + fwidth(e2) * 1.5, e2);
    float halo = exp(-e * 14.0);
    // where the heat is
    float dv = min(length(p - vec3(0.0, -1.02, 0.36)), min(length(p - vec3(-0.5, 0.0, 0.02)), length(p - vec3(0.5, 0.0, 0.02))));
    float thr = 0.10 + clamp(dv * 0.42, 0.0, 1.0) * 0.50 + vnoise(p * 1.7 + 5.0) * 0.40;
    float E = 0.04 + 0.26 * uBass + 0.10 * uMid + 0.16 * uLevel;
    vec3 c0 = vec3(0.0, -0.55, 0.42); float r = length(p - c0), wave = 0.0;
    for (int i = 0; i < 8; i++) {
      float age = uKick[i].x, x = r - age * 4.6, s = uKick[i].y;
      wave += s * exp(-x * x * 12.0) * exp(-age * 2.2) + s * 0.30 * smoothstep(0.1, -0.5, x) * exp(-max(age - r / 4.6, 0.0) * 3.4) * exp(-age * 1.4);
    }
    float open = smoothstep(thr - 0.10, thr + 0.22, E + 0.28 * vAct + 0.40 * wave);
    float T = open * (0.40 + 0.16 * uBeat + 0.10 * uBass) + wave * 0.42 * (0.35 + 0.65 * open) + vAct * 0.16 * open;
    float open2 = smoothstep(thr + 0.10, thr + 0.50, E + 0.25 * vAct + 0.5 * wave);
    // the deeper layer, seen through the glass
    vec3 Vl = normalize(transpose(mat3(uModel)) * V);
    vec2 h = voro((p - Vl * 0.055) * 5.3 + 21.3, id3); float e3 = h.y - h.x;
    float deep = 1.0 - smoothstep(0.0, 0.11, e3);
    vec3 emis = lava(T) * crack + lava(T * 0.6) * halo * 0.07 + lava(T * 0.8) * crack2 * open2 * 0.40 + lava(T * 0.5) * deep * 0.10 * open;
    emis *= 1.0 - 0.55 * smoothArea;
    // the glass
    vec3 Nf = normalize(N + (id - 0.5) * 0.26 * (1.0 - smoothArea) * smoothstep(0.0, 0.16, e));
    float nv = clamp(dot(Nf, V), 0.0, 1.0), nv0 = clamp(dot(N, V), 0.0, 1.0);
    float F = 0.045 + 0.955 * pow(1.0 - nv, 5.0), F0 = 0.045 + 0.955 * pow(1.0 - nv0, 5.0);
    vec3 spec = envObs(reflect(-V, Nf)) * F * (1.0 - 0.85 * crack) + envObs(reflect(-V, N)) * F0 * 0.35;
    vec3 col = spec + emis + vec3(0.0035, 0.0025, 0.0022);
    // the lip line and lid line catch the glow from inside
    col += lava(0.30 + 0.30 * uBeat + 0.20 * uBass) * (smoothstep(0.6, 0.95, vMask2.x) * 0.45 + smoothstep(0.65, 0.97, vMask.y) * 0.30 + smoothstep(0.68, 0.92, vMask.z) * 0.40);
    if (back) col = lava(0.30 + 0.2 * uBass) * 0.10 + spec * 0.05;                 // the inside of the mask is lit by the glow
    o = vec4(col, 1.0);
  }`;

  // ------------------------------------------------------------------------------------------------ CLAY (geometry check)
  const CLAY_FS = COMMON + `
  in vec3 vWorld, vNrm, vRest; in vec4 vMask; in vec2 vMask2; in float vAct; out vec4 o;
  void main() {
    vec3 N = normalize(vNrm); if (!gl_FrontFacing) N = -N;
    float l = 0.12 + 0.88 * max(dot(N, normalize(vec3(-0.4, 0.6, 0.7))), 0.0);
    vec3 col = vec3(0.55) * l; col = mix(col, vec3(0.9, 0.2, 0.15) * l, vMask.x); col = mix(col, vec3(0.9, 0.7, 0.2) * l, vMask.z); col = mix(col, vec3(0.9) * l, vMask.y);
    if (!gl_FrontFacing) col *= 0.2;
    o = vec4(col, 1.0);
  }`;
  const OCCLUDE_FS = COMMON + `
  in vec3 vWorld, vNrm, vRest; in vec4 vMask; in vec2 vMask2; in float vAct; out vec4 o;
  void main() {
    vec3 N = normalize(vNrm); if (!gl_FrontFacing) N = -N;
    float rim = pow(1.0 - clamp(dot(N, normalize(uCam - vWorld)), 0.0, 1.0), 3.0);
    o = vec4(CRIM * rim * (0.012 + 0.03 * uBass), 1.0);
  }`;

  // ------------------------------------------------------------------------------------------------ eyes, mouth
  const EYE_VS = COMMON + `
  in vec3 aPos; out vec3 vLocal, vWorld; uniform vec3 uCenter; uniform float uRadius;
  void main() { vLocal = aPos; vec4 w = uModel * vec4(uCenter + aPos * uRadius, 1.0); vWorld = w.xyz; gl_Position = uViewProj * w; }`;
  const EYE_FS = COMMON + ENV_CHROME + `
  in vec3 vLocal, vWorld; out vec4 o; uniform vec3 uGaze; uniform int uStyle;
  void main() {
    if (uStyle == 2) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
    vec3 n = normalize(vLocal), N = normalize(mat3(uModel) * n), V = normalize(uCam - vWorld);
    float ang = acos(clamp(dot(n, uGaze), -1.0, 1.0));
    const float AP = 0.19, AI = 0.46;
    vec3 t1 = normalize(cross(vec3(0.0, 1.0, 0.0), uGaze)), t2 = cross(uGaze, t1);
    float phi = atan(dot(n, t2), dot(n, t1));
    float iris = band(ang, AP, AI, 0.018), edge = clamp((ang - AP) / (AI - AP), 0.0, 1.0);
    float fib = 0.55 + 0.45 * sin(phi * 34.0 + sin(phi * 7.0) * 2.0 + edge * 3.0);
    float pulse = 0.75 + 1.3 * uBeat + 0.7 * uBass;
    vec3 col;
    float nv = clamp(dot(N, V), 0.0, 1.0), F = 0.06 + 0.94 * pow(1.0 - nv, 5.0);
    vec3 glass = envChrome(reflect(-V, N), 0.0) * F;
    if (uStyle == 3) {
      // a soft lit iris: crimson, warmest in a ring round a dark pupil, a faint halo, one catch-light. No hard rings.
      float ir = (1.0 - smoothstep(AI - 0.07, AI + 0.01, ang)) * smoothstep(AP - 0.035, AP + 0.03, ang);
      vec3 em = CRIM * ir * (0.55 + 1.1 * edge * edge) + vec3(1.0, 0.50, 0.34) * ir * exp(-pow((ang - AP - 0.06) / 0.07, 2.0)) * 1.3;
      em += CRIM * exp(-pow((ang - AI) / 0.10, 2.0)) * 0.10;
      float cl = pow(max(dot(reflect(-V, N), normalize(vec3(-0.50, 0.52, 0.70))), 0.0), 220.0);
      col = em * (0.80 + 0.9 * uBeat + 0.4 * uBass) + vec3(1.0, 0.93, 0.86) * cl * 3.0 + CRIM * 0.006;
    } else if (uStyle == 0) {
      // black glass ball, a crimson iris lit from inside: brightest at its outer ring, a hot hair-line round the pupil
      vec3 em = CRIM * iris * (0.05 + 0.10 * edge) * pulse;
      em += CRIM * exp(-pow((ang - AI + 0.035) / 0.028, 2.0)) * 3.2 * pulse;      // the ring
      col = glass * 1.2 + em;
    } else {
      // an ember: hottest round the pupil, cooling outward, with dark flecks
      float heat = (1.0 - edge) * 0.55 + 0.42 + 0.20 * uBeat + 0.12 * uBass;
      vec3 c1 = mix(vec3(0.85, 0.036, 0.024), vec3(5.0, 0.8, 0.3), smoothstep(0.55, 1.1, heat));
      vec3 em = c1 * iris * (0.45 + 0.55 * fib) * (0.8 + 0.5 * uBeat);
      col = glass * 0.9 + em + vec3(0.003, 0.002, 0.002);
    }
    o = vec4(col, 1.0);
  }`;
  const MOUTH_VS = COMMON + `
  in vec3 aPos; in float aDepth; out float vDepth; out vec3 vWorld;
  void main() { vDepth = aDepth; vec4 w = uModel * vec4(aPos, 1.0); vWorld = w.xyz; gl_Position = uViewProj * w; }`;
  const MOUTH_FS = COMMON + `
  in float vDepth; in vec3 vWorld; out vec4 o; uniform int uStyle; uniform float uOpen;
  void main() {
    float dep = clamp(vDepth, 0.0, 1.0);      // smoothed edges read a little past the ends; a power of less than 0 is no number: black specks along the lips
    // nothing to see in a shut mouth; an open one shows light from inside, stronger the wider it is and with the music
    float g = pow(dep, 1.6) * uOpen;
    vec3 col = vec3(0.0);
    if (uStyle == 0) col = CRIM * g * g * (0.02 + 0.20 * uBeat + 0.06 * uMid);
    else if (uStyle == 1) col = mix(vec3(0.85, 0.036, 0.024), vec3(3.0, 0.3, 0.1), g * (0.3 + 0.7 * uBeat)) * g * g * (0.12 + 0.35 * uBass + 0.6 * uBeat);
    else if (uStyle == 3) col = uShade * uGain * (1.0 - clamp(uShatter * 1.5, 0.0, 1.0)) * (pow(1.0 - dep, 2.2) * (0.25 + 0.75 * uOpen) * (0.45 + 0.5 * uBeat + 0.35 * uMid) + g * 0.05);   // the inner lips glow, the throat is dark
    else col = CRIM * g * (0.05 + 0.25 * uBeat);
    o = vec4(col, 1.0);
  }`;

  // ------------------------------------------------------------------------------------------------ PARTICLE FACE
  // 150,000 points that live ON his face: each one is tied to a triangle of the smooth mask, so it follows every
  // expression exactly. They are small and many (density reads as a surface, not as dots), packed three times as
  // tightly on lids, lips and brows (so the features draw themselves in light), lit like a solid (a key light and a
  // rim), and have a lens: points in front of or behind the focus plane get larger and fainter. A big hit throws them
  // off the face along its surface normal and a swirl (a few fly far, most a little, so the face never vanishes),
  // and a spring pulls them back in about a second; every kick is a small version of that and a wave of white heat
  // across the face.
  const PART_VS = COMMON + `
  in vec3 aTri; in vec2 aBary; in vec4 aRnd; in vec3 aRest; in float aFeat;
  uniform sampler2D uPosTex, uNrmTex; uniform float uPx, uFocus, uDof; uniform int uMode; uniform vec3 uEyeC, uGaze; uniform float uEyeR, uEyeOpen;
  out vec4 vCol; out float vSoft;
  vec4 fetch(sampler2D t, float id) { int i = int(id + 0.5); return texelFetch(t, ivec2(i & 127, i >> 7), 0); }
  void main() {
    vec3 P, N; float act = 0.0, feat = aFeat; vec3 rest = aRest; float t = uTime;
    float burstK = 1.0;
    if (uMode == 0) {
      float b0 = aBary.x, b1 = aBary.y, b2 = 1.0 - b0 - b1;
      vec4 p0 = fetch(uPosTex, aTri.x), p1 = fetch(uPosTex, aTri.y), p2 = fetch(uPosTex, aTri.z);
      P = p0.xyz * b0 + p1.xyz * b1 + p2.xyz * b2; act = p0.w * b0 + p1.w * b1 + p2.w * b2;
      N = normalize(fetch(uNrmTex, aTri.x).xyz * b0 + fetch(uNrmTex, aTri.y).xyz * b1 + fetch(uNrmTex, aTri.z).xyz * b2);
      P += N * ((aRnd.x - 0.3) * 0.030);
    } else if (uMode == 1) {
      // the eye: aRest = (polar angle from the gaze, angle round it, kind)
      vec3 g = uGaze, t1 = normalize(cross(vec3(0.0, 1.0, 0.0), g)), t2 = cross(g, t1);
      float a = aRest.x, ph = aRest.y;
      N = normalize(g * cos(a) + (t1 * cos(ph) + t2 * sin(ph)) * sin(a));
      P = uEyeC + N * uEyeR; rest = uEyeC; feat = aRest.z; burstK = 0.12; act = 0.0;
    } else {
      // dust in the room: slow drift, wrapped in a box
      vec3 q = aRest + vec3(sin(t * 0.11 + aRnd.x * 6.3), t * (0.03 + 0.05 * aRnd.y), cos(t * 0.09 + aRnd.z * 6.3)) * vec3(0.3, 1.0, 0.3);
      q.y = mod(q.y + 5.0, 10.0) - 5.0; P = q; N = vec3(0.0, 0.0, 1.0); feat = 0.0; burstK = 0.0;
    }
    // shimmer: a slow flow along the face, a little more with the bass; single points twitch on the highs
    vec3 fl = vec3(sin(dot(rest, vec3(3.1, 1.7, 2.3)) + t * 1.3 + aRnd.y * 6.28), sin(dot(rest, vec3(2.2, 3.4, 1.1)) - t * 1.1 + aRnd.z * 6.28), sin(dot(rest, vec3(1.3, 2.6, 3.7)) + t * 0.9 + aRnd.w * 6.28));
    if (uMode != 2) P += fl * (0.004 + 0.012 * uBass + 0.03 * uHigh * step(0.86, aRnd.z)) * burstK * (uMode == 0 ? 1.0 : 3.0);
    // bursts
    vec3 c0 = vec3(0.0, -0.45, 0.2); float r = length(rest - c0);
    vec3 rnd3 = hash3(vec3(aRnd.xy * 91.7, aRnd.w * 37.1)) - 0.5;
    vec3 dir = normalize(N * 0.9 + normalize(rest - c0 + 1e-3) * 0.45 + rnd3 * 0.9);
    float far = pow(aRnd.w, 4.0) * 1.7 + 0.03, heat = 0.0, off = 0.0;
    for (int i = 0; i < 4; i++) {
      float age = uHit[i].x - r * 0.035, s = uHit[i].y;
      if (age > 0.0) { float a = s * (exp(-age * 4.2) - exp(-age * 18.0)) * 1.15; off += a; heat += s * exp(-age * 4.5) * 0.45; P += cross(dir, vec3(0.0, 1.0, 0.0)) * (a * far * 0.35 * sin(age * 3.0 + aRnd.x * 6.28)); }
    }
    for (int i = 0; i < 8; i++) {
      float age = uKick[i].x - r * 0.05, s = uKick[i].y;
      if (age > 0.0) { off += s * (exp(-age * 6.0) - exp(-age * 22.0)) * 0.05; float x = r - uKick[i].x * 3.6; heat += s * exp(-x * x * 7.0) * exp(-uKick[i].x * 2.2) * 0.8; }
    }
    P += dir * (off * far * burstK);
    vec4 w = uModel * vec4(P, 1.0);
    vec3 Nw = normalize(mat3(uModel) * N), V = normalize(uCam - w.xyz);
    vec4 clip = uViewProj * w; gl_Position = clip;
    // light: a key from the upper left, a rim; the far side of the face stays dark
    float nv = dot(Nw, V), key = pow(max(dot(Nw, normalize(vec3(-0.35, 0.45, 0.82))), 0.0), 1.6), rim = pow(1.0 - abs(nv), 3.0);
    float lit = (0.34 + 0.95 * key + 1.10 * rim) * (nv < 0.0 ? 0.10 : 1.0);
    float tw = 0.72 + 0.5 * sin(t * (2.0 + aRnd.y * 7.0) + aRnd.z * 40.0) + step(0.93, aRnd.x) * uHigh * 2.2;
    float flying = clamp(off * far * 3.0, 0.0, 1.0);
    float h = clamp(feat * 0.42 + act * 0.35 + heat * 0.7 + 0.08 * uBeat, 0.0, 1.6);
    vec3 col = mix(CRIM, vec3(1.0, 0.56, 0.40), smoothstep(0.25, 0.75, h)); col = mix(col, vec3(1.0, 0.90, 0.80), smoothstep(0.7, 1.3, h));
    float bright = (0.50 + 1.1 * feat + 0.5 * act) * lit * tw * (0.80 + 0.45 * uBeat + 0.5 * heat) * (1.0 - 0.45 * flying);
    if (uMode == 1) { bright = (0.3 + 1.7 * feat) * tw * (0.8 + 0.9 * uBeat + 0.4 * uBass) * (nv < 0.0 ? 0.0 : 1.0) * smoothstep(0.02, 0.25, uEyeOpen); col = mix(CRIM, vec3(1.0, 0.62, 0.45), feat * feat); }
    if (uMode == 2) { bright = 0.20 * (0.5 + aRnd.w) * (0.6 + 0.8 * uLevel); col = mix(CRIM, vec3(1.0, 0.7, 0.6), aRnd.x * 0.5); }
    // lens: size from distance, blur from the focus plane
    float dist = clip.w, base = uPx * (0.55 + 1.5 * aRnd.x * aRnd.x) * (1.0 + 0.5 * feat) * (uMode == 2 ? 1.6 : 1.0) / dist;
    float coc = abs(dist - uFocus) * uDof / dist;
    float size = max(base + coc, 1.6);
    bright *= (base * base) / (size * size) * max(1.0, 2.56 / max(base * base, 0.01) * 0.0 + 1.0);
    gl_PointSize = size; vSoft = clamp(coc / size, 0.0, 1.0);
    vCol = vec4(col * bright, 1.0);
  }`;
  const PART_FS = `#version 300 es
  precision highp float; in vec4 vCol; in float vSoft; out vec4 o;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0) discard;
    float core = exp(-r2 * 3.5), disc = smoothstep(1.0, 0.75, r2) * 0.55;       // in focus: a soft core; out of focus: a flat disc (bokeh)
    o = vec4(vCol.rgb * mix(core, disc, vSoft), 1.0);
  }`;


  // ------------------------------------------------------------------------------------------------ PARTICLE FACE, second round
  // What changed against the first particle look (kept above as 'particles' for the before / after):
  //   * FORM: a point's colour is its light. The key light is chrome-white, the shadow side and the rim are crimson, so
  //     the head turns from silver to red across its form and reads as a solid. Under the points the face itself is
  //     drawn as a very dim, smooth, lit surface: the cheeks and forehead are a soft volume, not noise.
  //   * FEATURES are LINES: the lip line, the lid lines and the brow lines are dense, larger, brighter points that hold
  //     their place through a burst; nose bridge, cheekbones and jaw get more points than flat skin.
  //   * FEWER, LARGER points and almost no per-point flicker; points that would be nearly dark are not drawn at all
  //     (fine noise in the dark is what a video encoder destroys first).
  //   * MUSIC: bass lifts the skin outward (and a kick is a short breath), mids drive a slow drift along the face,
  //     highs flash single points. A burst turns the flying points crimson, never white.
  //   * EDGE: the outline fades out, and a sparse tail of points continues the head backward, so a turned head has
  //     no shell edge.
  const PART2_VS = COMMON + `
  in vec3 aTri; in vec3 aBary; in vec4 aRnd; in vec3 aRest; in float aFeat; in vec4 aM;
  uniform sampler2D uPosTex, uNrmTex; uniform float uPx, uFocus, uDof; uniform int uMode;
  uniform float uKey, uAmb, uRim, uLine, uLineWhite, uBurst, uKickAmt, uSparkle, uWave, uQuiet;
  uniform vec3 uEyeC, uGaze; uniform float uEyeR, uEyeOpen;
  out vec4 vCol; out float vSoft;
  vec4 fetch(sampler2D t, float id) { int i = int(id + 0.5); return texelFetch(t, ivec2(i & 127, i >> 7), 0); }
  // VISUALIZER: where a point of the face goes when the face is broken up (world space), its colour and its size.
  // Four formations (uVizF), all made of the same points, so the face breaks into any of them and comes back:
  //   0 ORB      an orb that swells with the bass, a crown of 48 radial bars, rings that fly out of the depth
  //   1 TUNNEL   a spiral funnel the lens flies down (log depth: an endless zoom), a spoked wheel travelling ahead of it
  //   2 YINYANG  two swarms in two colours that orbit, chase and collide; where they meet the colours mix
  //   3 RIDGES   a landscape of ridge lines rolling toward the lens, the song as its mountains
  //   4 BLACKHOLE  a disc of matter round a dark middle, bent over it by its pull; jets on a drop
  //   5 HELIX    two strands winding up through the frame, the song in the rungs between them
  // uVizMove = (how far down the tunnel, the turn of the yin-yang, how far over the ridges, the turn of the disc / the helix), integrated from the music
  // on the page; uVizEnv = (kick envelope 0..1, drop envelope 0..1, 0, 0).
  uniform int uVizFa, uVizFb; uniform float uVizK; uniform vec4 uVizEnv, uVizMove; uniform vec3 uVizC1, uVizC2;
  mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  // a place on the picture plane (z = 0), pushed along the line of sight to a depth: it stays where it is in the
  // picture, but the lens sees its real size, blur and parallax
  vec3 onRay(vec3 p0, float dv) { return uCam + (p0 - uCam) * (dv / 14.0); }
  float ridgeH(float x, float W, float jf, float t) {
    float ax = abs(x);
    float amp = (0.16 + 0.95 * uBass) * exp(-x * x * 3.4) + (0.10 + 0.50 * uMid) * exp(-(ax - 0.40) * (ax - 0.40) * 16.0) + (0.04 + 0.34 * uHigh) * exp(-(ax - 0.74) * (ax - 0.74) * 26.0);
    float n = vnoise(vec3(x * 3.4 + 7.0, W * 0.36, t * 0.12)); n = 1.0 - abs(n * 2.0 - 1.0);
    float n2 = vnoise(vec3(x * 10.0, W * 0.9, 3.0 + t * 0.25));
    float h = amp * (0.20 + 0.90 * n * n + 0.12 * n2) * 0.62;
    for (int i = 0; i < 8; i++) { float age = uKick[i].x, d = (jf - age * 15.0) / 2.6; h += uKick[i].y * exp(-d * d) * exp(-age * 1.1) * 0.30 * exp(-x * x * 1.5); }
    return h;
  }
  vec2 ridgeXY(float x, float jf, float h, out float pers) {
    pers = 1.0 / (1.0 + 1.9 * jf / 30.0);
    float yb = -2.88 + 3.80 * (1.0 - pers) / 0.6552, room = max(0.94 - yb, 0.02), hh = h * 1.55 * pers;      // a ridge never reaches the horizon blade: its height runs out softly
    return vec2(x * 2.35 * pers, yb + room * (1.0 - exp(-hh / room)));
  }
  void vizEval(int f, vec4 r, float t, vec3 SH, vec3 CHROME, out vec3 pos, out vec3 col, out float psz) {
    vec3 c = vec3(0.0, -0.55, 0.0); psz = 1.0;
    if (f == 1) {
      // ---- HYPNOTIC TUNNEL
      float push = uVizEnv.x, open = uVizEnv.y, trav = uVizMove.x;
      vec2 swayF = vec2(sin(t * 0.37) + 0.5 * sin(t * 0.71 + 1.0), cos(t * 0.29) + 0.5 * sin(t * 0.53)) * 0.20;
      if (r.w < 0.20) {
        // the wheel: a rim, six curved spokes, a hub; it turns against the funnel and the lens closes on it with every kick
        float k = r.w / 0.20, Rw = 0.56 * (1.0 + 0.08 * uBeat + 0.34 * push + 0.25 * open), a, q, lv;
        if (k < 0.32) { q = (k < 0.22 ? 1.0 : 0.87) + (r.z - 0.5) * 0.018; a = r.x * 6.2832; lv = 0.75 + 0.6 * uBeat; }
        else if (k < 0.88) { float arm = floor(r.x * 6.0); q = 0.12 + 0.74 * r.y; a = arm / 6.0 * 6.2832 + 2.5 * q + (r.z - 0.5) * 0.085 / max(q, 0.2); float wv = fract(q * 1.0 - t * 0.9); lv = 0.40 + 0.5 * uMid + 0.9 * exp(-wv * 7.0) * (0.4 + uBass); }
        else { q = 0.105 * sqrt(r.y); a = r.x * 6.2832; lv = (0.20 + 0.16 * uBass) * (0.45 + 0.55 * r.y); }
        a -= uVizMove.y * 1.25;
        vec2 w2 = vec2(cos(a), sin(a)) * q * Rw; float tl = 0.50 * sin(t * 0.53), tl2 = 0.35 * sin(t * 0.41 + 2.0);
        float dz = sin(tl) * w2.x + sin(tl2) * w2.y; w2.x *= cos(tl); w2.y *= cos(tl2);
        pos = onRay(vec3(c.xy + swayF * 0.55 + w2, 0.0), 13.2 - dz * 2.0);
        col = mix(CHROME, uAccent, 0.5) * (k < 0.88 ? 0.26 + 1.0 * lv : lv) * (k < 0.88 ? 1.0 - 0.45 * smoothstep(0.34, 0.12, q) * smoothstep(0.5, 1.0, uBass) : 1.0); psz = 1.05;
      } else {
        float u = fract(r.x - trav), ang, lv, lowB = 1.0 - smoothstep(0.15, 0.60, uBass); vec3 base = SH * 1.55;
        if (r.w < 0.70) {
          // four spiral bands on the wall of the funnel: the hypnotic spiral
          float arm = floor(r.y * 4.0), e = abs(r.z - 0.5) * 2.0;
          ang = 6.2832 * (arm / 4.0 + (r.z - 0.5) * 0.125 + 1.0 * r.x) + 0.28 * sin(u * 9.0 - t * 1.4) * (0.3 + uMid);
          lv = (0.82 + 0.48 * uBass + 0.35 * uLevel + 0.22 * lowB) * (0.60 + 0.9 * smoothstep(0.70, 1.0, e));
          base = mix(mix(SH * 1.55, uVizC2 * 1.25, 0.45 * lowB), mix(SH, mix(CHROME, uVizC2, 0.65 * lowB), 0.55) * 1.1, smoothstep(0.80 - 0.18 * lowB, 1.0, e));
        } else if (r.w < 0.93) {
          // rings: the ribs of the funnel, lit by the beat
          float ring = floor(r.x * 14.0); u = fract((ring + 0.5) / 14.0 - trav); ang = r.y * 6.2832 + ring * 1.3;
          lv = 0.10 + 0.70 * uBeat * (mod(ring, 2.0) < 0.5 ? 1.0 : 0.40) + 0.15 * uHigh; base = mix(SH, CHROME, 0.6);
        } else { ang = r.y * 6.2832; lv = 0.55 + 0.9 * uHigh; base = CHROME; }
        float rho = 3.5 * exp(-u * 3.0 * (1.0 - 0.30 * open));
        if (r.w >= 0.93) rho *= 0.22 + 0.62 * r.z;
        // every kick sends a ring of light down the funnel
        for (int i = 0; i < 8; i++) { float age = uKick[i].x, x = (u - 0.04 - age * 0.80) * 8.0; lv += uKick[i].y * exp(-x * x) * exp(-age * 1.5) * 1.5; }
        float fog = smoothstep(1.0, 0.50, u) * smoothstep(0.0, 0.05, u) * mix(0.10, 1.0, smoothstep(0.22, 1.25, rho));
        pos = onRay(vec3(c.xy + swayF * smoothstep(0.05, 0.9, u) + vec2(cos(ang), sin(ang)) * rho, 0.0), mix(7.5, 22.0, pow(u, 0.6)));
        col = base * (lv * fog) + uAccent * (open * 0.5 * fog * lv);
      }
      return;
    }
    if (f == 2) {
      // ---- YIN-YANG COLLISION
      float sys = step(0.5, r.x), rx = fract(r.x * 2.0), kc = uVizEnv.x, mg = uVizEnv.y, kind = r.w;
      float R = 1.20 * (1.0 + 0.07 * uBass) * (1.0 - 0.36 * mg), th = uVizMove.y + sys * 3.14159, lv = 1.0, z = 0.0;
      float hr = 0.5 * R * (1.0 - clamp(0.62 * kc + 0.20 * mg, 0.0, 0.80));       // the heads' orbit: a kick throws them at each other
      vec2 hc = vec2(cos(th), sin(th)) * hr, p;
      vec3 h3 = hash3(vec3(r.yz * 41.0, r.x * 13.0));
      vec3 own = sys < 0.5 ? uVizC1 : uVizC2; float spark = 0.0;
      if (kind < 0.30) {
        // the head: a disc of points with a hole for the other colour's eye
        float q = mix(0.185, 0.47, sqrt(r.y)), a = r.z * 6.2832; p = hc + vec2(cos(a), sin(a)) * q * R;
        z = (h3.x - 0.5) * 0.55 * R * sqrt(max(0.0, 1.0 - q * q / 0.2209)); lv = 0.85 + 0.25 * h3.y;
      } else if (kind < 0.74) {
        // the tail: it trails round the orbit and thins to a point; the points stream along it
        float u = pow(fract(rx + t * 0.045), 1.25), a = th - 0.30 - u * (2.95 + 2.6 * mg);
        float rc = mix(hr + 0.10 * R, R * (0.58 + 0.38 * u), smoothstep(0.0, 0.32, u)), w = R * (0.37 * pow(1.0 - u, 1.35) + 0.012);
        p = vec2(cos(a), sin(a)) * (rc + (r.y - 0.5) * 2.0 * w); z = (h3.x - 0.5) * w * 0.9; lv = (0.30 + 0.70 * pow(1.0 - u, 0.8)) * min(1.0, w / (0.10 * R)) * smoothstep(1.0, 0.85, u) * smoothstep(0.0, 0.14, u);
      } else if (kind < 0.80) {
        float q = 0.105 * R * sqrt(r.y), a = r.z * 6.2832; p = -hc + vec2(cos(a), sin(a)) * q; lv = 1.5; psz = 1.15;      // the eye, in the other one's head
      } else if (kind < 0.87) {
        float a = th - r.y * 3.14159; p = vec2(cos(a), sin(a)) * R * (1.045 + (r.z - 0.5) * 0.012); lv = 0.28 + 0.55 * uBeat; psz = 0.8;      // the circle that holds them
      } else {
        // sparks: every collision throws them out of the middle, in the mixed colour
        float age = uKick[0].x, s = uKick[0].y; vec2 d = normalize(h3.xy - 0.5 + 1e-3);
        float dist = (0.20 + 2.4 * h3.z * h3.z) * (1.0 - exp(-age * 3.0));
        p = d * dist; z = (r.y - 0.5) * dist * 1.2; lv = s * exp(-age * 2.4) * 2.0; spark = 1.0; psz = 0.9;
      }
      vec3 q3 = vec3(p, z); q3.yz = rot2(0.42 * sin(t * 0.31)) * q3.yz; q3.xz = rot2(0.50 * sin(t * 0.23 + 1.0)) * q3.xz;
      pos = c + q3;
      vec3 mixc = mix((uVizC1 + uVizC2) * 0.55, uVizC2, 0.35);
      float dO = length(p + hc), dC = length(p);
      float mk = clamp(exp(-dO * dO / (0.20 * R * R)) * (0.20 + 2.2 * kc) + spark, 0.0, 1.0);
      col = mix(own, mixc, mk) * ((0.34 + 0.45 * uBass + 0.30 * uLevel) * lv * (1.0 - 0.35 * clamp(0.7 * kc, 0.0, 1.0) * (1.0 - spark)) * (1.0 + 0.35 * mg)) + mix(mixc, uAccent, 0.25) * ((kc * 1.1 + mg * 0.35) * exp(-dC * dC / (0.05 * R * R)) * (1.0 - spark));
      return;
    }
    if (f == 3) {
      // ---- RIDGES
      float scroll = uVizMove.z;
      if (r.w < 0.90) {
        float j0 = floor(r.x * 30.0), jf = mod(j0 - scroll, 30.0), W = jf + scroll, x = r.y * 2.0 - 1.0, pers, p2;
        float h = ridgeH(x, W, jf, t); vec2 xy = ridgeXY(x, jf, h, pers);
        // a nearer ridge hides what is behind it
        float vis = 1.0;
        for (int k = 1; k <= 4; k++) {
          float jn = jf - float(k); if (jn < 0.0) break;
          float pn = 1.0 / (1.0 + 1.9 * jn / 30.0), xn = xy.x / (2.35 * pn);
          if (abs(xn) < 1.0) { vec2 o = ridgeXY(xn, jn, ridgeH(xn, W - float(k), jn, t), p2); vis *= smoothstep(-0.035, 0.015, xy.y - o.y); }
        }
        float q = jf / 30.0, wave = 0.0;
        for (int i = 0; i < 8; i++) { float age = uKick[i].x, d = (jf - age * 15.0) / 2.6; wave += uKick[i].y * exp(-d * d) * exp(-age * 1.1); }
        float fade = smoothstep(0.0, 1.6, jf) * smoothstep(30.0, 23.0, jf) * smoothstep(1.0, 0.80, abs(x));
        pos = onRay(vec3(c.x + xy.x, xy.y + (r.z - 0.5) * 0.010 * pers, 0.0), mix(11.0, 20.0, q));
        col = mix(SH * 1.3, CHROME * 1.1, smoothstep(0.42, 1.0, h)) * min(0.34 + 0.62 * h + 0.5 * wave, 0.95) * mix(1.0, 0.42, q) * fade * vis + uAccent * (wave * 0.22 * fade * vis);
        psz = 1.0;
      } else if (r.w < 0.95) {
        // the horizon: one blade of light, behind the last ridge
        float x = r.x * 2.0 - 1.0;
        pos = onRay(vec3(x * 1.15, 0.985 + (r.z - 0.5) * 0.006, 0.0), 21.0);
        col = mix(SH, uAccent, 0.5) * (0.35 + 1.3 * uBeat + 0.5 * uBass) * exp(-x * x * 2.6); psz = 0.8;
      } else {
        // sparks that rise off the horizon with the highs
        float life = fract(r.x + t * (0.06 + 0.08 * r.y)), x = (r.z * 2.0 - 1.0) * 1.5;
        pos = onRay(vec3(x + 0.08 * sin(t * 0.7 + r.y * 30.0), 1.0 + life * (0.35 + 0.55 * r.y), 0.0), 19.0);
        col = mix(SH, CHROME, 0.6) * ((0.10 + 0.9 * uHigh) * (1.0 - life) * (1.0 - life) * smoothstep(0.0, 0.08, life) * exp(-x * x * 1.3) * (0.5 + 0.5 * sin(t * 6.0 + r.x * 90.0))); psz = 0.7;
      }
      return;
    }
    if (f == 4) {
      // ---- BLACK HOLE: a disc of matter in lanes (the inner ones faster), seen almost edge on; the half of it that passes
      // behind the hole is bent up over it (the arc), a thin ring of light hugs the dark, two jets leave along the axis,
      // and the far stars slide round it. Nothing is drawn inside the dark: additive points cannot make black.
      float kc = uVizEnv.x, dr = uVizEnv.y, rot = uVizMove.w * 0.5, lv = 0.0, Rs = 0.50 * (1.0 + 0.05 * uBass - 0.10 * kc);
      vec3 h3 = hash3(vec3(r.xy * 53.0, r.z * 17.0)), q3;
      float tilt = 0.30 + 0.07 * sin(t * 0.21), roll = 0.24 + 0.08 * sin(t * 0.17 + 1.0), ct = cos(tilt), st = sin(tilt);
      if (r.w < 0.70) {
        float lane = floor(r.x * 18.0), ql = (lane + r.y) / 18.0, q = Rs * 1.16 + 1.42 * pow(ql, 1.35) * (1.0 + 0.10 * dr), ks = 1.0 + floor(5.0 * (1.0 - lane / 18.0) * (1.0 - lane / 18.0) + 0.5);
        float a0 = h3.x * 6.2832, a = a0 - rot * ks;
        float clump = vnoise(vec3(cos(a0) * 2.2 + lane * 0.9, sin(a0) * 2.2, lane * 0.37)), arms = 0.5 + 0.5 * sin(2.0 * a0 + ql * 7.0);
        vec3 P = vec3(cos(a) * q, (r.z - 0.5) * 0.045 * (0.5 + q) * (1.0 + 1.2 * uMid), sin(a) * q);
        q3 = vec3(P.x, P.y * ct - P.z * st, P.z * ct + P.y * st);
        float dop = smoothstep(-1.0, 1.0, -cos(a)), hot = 1.0 - ql;                    // the side that turns toward the lens is brighter and whiter
        lv = (0.25 + 0.28 * uBass * hot + 0.13 * uLevel) * (0.22 + 1.00 * clump * clump + 0.35 * arms) * mix(0.22, 1.30, dop * dop) * (0.30 + 0.80 * hot * hot) * (0.55 + 0.95 * ql);
        for (int i = 0; i < 8; i++) { float age = uKick[i].x, x = (ql - age * 0.85) * 7.0; lv += uKick[i].y * exp(-x * x) * exp(-age * 1.7) * 0.55; }      // a kick: a ring of light out through the disc
        float heat = clamp(hot * hot * (0.50 + 0.85 * dop) + 0.10 * dop + 0.3 * kc, 0.0, 1.0);
        col = (heat < 0.6 ? mix(uVizC1 * 1.15, uVizC2, heat / 0.6) : mix(uVizC2, mix(uVizC2, CHROME, 0.45) * 1.15, (heat - 0.6) / 0.4)) * lv; psz = 1.05;      // the first colour far out, the second where it is hot, white only at the hottest
        // behind the hole its light is bent round the dark and reaches the lens over the top of it: the nearer a point's
        // line of sight passes to the dark, the further it is pushed out (far from it, not at all)
        float rho = max(length(q3.xy), 1e-3), R0 = Rs * 1.06, back = smoothstep(0.0, 0.30 * q, -P.z);
        float rn = pow(rho * rho * rho + R0 * R0 * R0 * 1.12, 1.0 / 3.0);
        q3.xy *= mix(1.0, rn / rho, back); q3.z = mix(q3.z, -0.02, back);
        col *= 1.0 + 0.9 * back * exp(-(rho - 0.3 * Rs) * (rho - 0.3 * Rs) * 6.0);              // the arc is the brightest part of the far side
      } else if (r.w < 0.79) {
        // the ring of light at the edge of the dark, and the fainter arc below it (the underside of the far disc)
        float a = r.x * 6.2832, low = step(0.62, r.y), rad = Rs * (low > 0.5 ? 1.09 + 0.34 * r.z * r.z : 1.0 + 0.085 * r.z * r.z * r.z);
        if (low > 0.5) a = 3.14159 + (0.10 + 0.80 * r.x) * 3.14159;
        q3 = vec3(cos(a) * rad, sin(a) * rad, 0.0);
        lv = low > 0.5 ? 0.20 * (1.0 - r.z) * sin((a - 3.14159)) * (0.5 + uBass) : (0.36 + 0.50 * uBeat + 0.9 * kc) * mix(0.40, 1.25, smoothstep(-1.0, 1.0, -cos(a))) * (1.0 - 0.6 * r.z);
        col = (low > 0.5 ? mix(uVizC1, uVizC2, 0.5) : mix(uVizC2, uAccent, 0.6)) * lv; psz = low > 0.5 ? 0.9 : 0.85;
      } else if (r.w < 0.85) {
        // the jets: matter thrown out along the axis; faint with the highs, they fire on a drop
        float sgn = r.y < 0.5 ? -1.0 : 1.0, s = fract(r.x + t * (0.22 + 0.5 * uLevel)), hgt = Rs * 1.12 / ct + 3.0 * pow(s, 1.25), rc = (0.020 + 0.20 * s) * sqrt(h3.y), b = h3.x * 6.2832 + s * 5.0;
        vec3 P = vec3(cos(b) * rc, sgn * hgt, sin(b) * rc);
        q3 = vec3(P.x, P.y * ct - P.z * st, P.z * ct + P.y * st);
        lv = (0.015 + 0.10 * uHigh + 1.0 * dr + 0.10 * kc) * pow(1.0 - s, 2.2) * smoothstep(0.0, 0.10, s) * (0.6 + 0.4 * sin(s * 40.0 - t * 9.0 + h3.z * 6.0));
        col = mix(uVizC2, uAccent, 0.6) * lv; psz = 0.85;
      } else {
        // the far stars: they drift across, and their light is pushed round the dark as they pass it
        vec2 sp = vec2(fract(r.x + t * 0.012) * 2.0 - 1.0, r.y * 2.0 - 1.0) * vec2(1.75, 2.9); float rr = max(length(sp), 1e-3);
        sp *= (rr + Rs * Rs * 2.0 / rr) / rr;
        pos = onRay(vec3(c.xy + sp, 0.0), 15.2);
        col = CHROME * ((0.10 + 0.55 * uHigh) * step(0.62, h3.z) * (0.6 + 0.4 * sin(t * (2.0 + 5.0 * h3.x) + h3.y * 40.0)) * smoothstep(1.0, 0.85, abs(fract(r.x + t * 0.012) * 2.0 - 1.0))); psz = 0.75;
        return;
      }
      q3.xy = rot2(roll) * q3.xy;
      pos = c + q3;
      return;
    }
    if (f == 5) {
      // ---- HELIX: two strands in the two colours wind up through the whole frame, in real depth; the rungs between them
      // are the song (bass at the foot, highs at the top; each fills from its strands toward the middle with its band);
      // a kick sends light climbing the strands, a drop pulls the strands apart and the rungs break in the middle.
      float kc = uVizEnv.x, op = uVizEnv.y, rot = uVizMove.w, lv, turns = 2.2, Rh = 0.60 * (1.0 + 0.10 * uBass + 0.40 * op), H0 = -2.95, H1 = 2.95;
      vec3 h3 = hash3(vec3(r.xz * 47.0, r.y * 19.0)), q3;
      if (r.w < 0.44) {
        float s = r.x, sys = step(0.5, r.y), ph = s * turns * 6.2832 + rot + sys * 3.14159, tube = (0.028 + 0.050 * uBass) * sqrt(h3.x), ta = h3.y * 6.2832;
        q3 = vec3(cos(ph) * (Rh + tube * cos(ta)), mix(H0, H1, s) + tube * sin(ta), sin(ph) * (Rh + tube * cos(ta)));
        lv = 0.34 + 0.30 * uLevel + 0.25 * uBass;
        for (int i = 0; i < 8; i++) { float age = uKick[i].x, x = (s - 0.02 - age * 0.75) * 7.0; lv += uKick[i].y * exp(-x * x) * exp(-age * 1.3) * 1.9; }
        col = (sys < 0.5 ? uVizC1 : uVizC2) * lv; psz = 1.0;
      } else if (r.w < 0.90) {
        float N = 46.0, j = floor(r.x * N), s = (j + 0.5) / N, ph = s * turns * 6.2832 + rot, u = r.y * 2.0 - 1.0;
        float bl = mix(mix(uBass, uMid, smoothstep(0.12, 0.48, s)), uHigh, smoothstep(0.52, 0.92, s));
        float fill = clamp(0.14 + 1.40 * bl * (0.55 + 0.45 * sin(j * 91.0 + t * (2.0 + 3.0 * bl))) + 0.25 * kc - 0.45 * op, 0.04, 1.0);
        float lit = smoothstep(1.0 - fill - 0.03, 1.0 - fill + 0.03, abs(u));
        q3 = vec3(cos(ph) * Rh * u, mix(H0, H1, s) + (r.z - 0.5) * 0.016, sin(ph) * Rh * u);
        lv = lit * (0.20 + 0.75 * bl) + 0.022;
        col = mix(uVizC2, uVizC1, u * 0.5 + 0.5) * lv + uAccent * (lit * smoothstep(0.10, 0.0, abs(abs(u) - (1.0 - fill))) * 0.30 * bl); psz = 0.9;      // the tip of each bar is hot
      } else {
        float s = fract(r.x + t * (0.015 + 0.03 * r.y)), ang = r.z * 6.2832 + rot, rad = 0.95 + 0.9 * h3.x;
        q3 = vec3(cos(ang) * rad, mix(H0, H1, s), sin(ang) * rad);
        col = CHROME * ((0.08 + 0.6 * uHigh) * (0.5 + 0.5 * sin(t * (2.0 + 5.0 * h3.y) + h3.z * 40.0)) * smoothstep(0.0, 0.08, s) * smoothstep(1.0, 0.92, s)); psz = 0.75;
      }
      col *= 0.40 + 0.60 * smoothstep(-0.7, 0.7, q3.z);                                  // the far side of the turn is dimmer: it reads as depth
      q3.yz = rot2(0.10) * q3.yz; q3.xy = rot2(0.16 * sin(t * 0.19)) * q3.xy;
      pos = c + q3;
      return;
    }
    // ---- ORB + CROWN + RINGS
    float lvl;
    if (r.w < 0.26) {
      vec3 d = normalize(hash3(vec3(r.xy * 37.0, r.z * 11.0)) - 0.5);
      lvl = 0.35 + 0.65 * uBass;
      pos = c + d * (0.34 + 0.22 * uBass + 0.16 * uBeat + 0.07 * sin(dot(d, vec3(4.0, 5.0, 3.0)) + t * 1.3) * (0.5 + uMid));
    } else if (r.w < 0.76) {
      float seg = floor(r.x * 48.0) / 48.0, a = seg * 6.2832 + t * 0.10, sy = sin(seg * 6.2832);
      lvl = mix(mix(uBass, uMid, smoothstep(-0.9, 0.0, sy)), uHigh, smoothstep(0.0, 0.9, sy));
      float jig = 0.55 + 0.45 * sin(seg * 91.0 + t * (2.0 + 3.0 * lvl)), h = 0.06 + (0.10 + 0.62 * lvl) * jig + 0.22 * uBeat * fract(seg * 7.3);
      float rad = 0.80 + r.y * h, a2 = a + (r.z - 0.5) * 0.085;
      pos = c + vec3(cos(a2) * rad, sin(a2) * rad, (r.z - 0.5) * 0.12);
    } else {
      float ring = floor(r.x * 9.0), ph = fract(ring / 9.0 + t * 0.11), a = r.y * 6.2832 + ring * 0.7 + t * 0.2;
      lvl = (0.25 + 0.75 * uBeat) * smoothstep(0.0, 0.15, ph) * (1.0 - smoothstep(0.8, 1.0, ph));
      float rad = 1.55 + 0.25 * sin(ring * 2.3) + 0.25 * uBass;
      pos = c + vec3(cos(a) * rad, sin(a) * rad, -7.5 + ph * 11.0);
    }
    col = mix(SH * 1.2, CHROME * 1.25, smoothstep(0.35, 0.95, lvl)) * (0.35 + 1.5 * lvl);
  }
  void main() {
    vec3 CHROME = uKeyCol;
    float t = uTime; vec3 P, N; float act = 0.0; vec3 rest = aRest;
    float lipIn = aM.x, lid = aM.y, brow = aM.z, bone = aM.w, rimM = aBary.z;
    if (uMode == 2) {
      vec3 q = aRest + vec3(sin(t * 0.11 + aRnd.x * 6.3), t * (0.03 + 0.05 * aRnd.y), cos(t * 0.09 + aRnd.z * 6.3)) * vec3(0.3, 1.0, 0.3);
      q.y = mod(q.y + 5.0, 10.0) - 5.0;
      vec4 w = uModel * vec4(q, 1.0); vec4 clip = uViewProj * w; gl_Position = clip;
      float base = uPx * 1.3 * (0.5 + aRnd.x) / clip.w, coc = abs(clip.w - uFocus) * uDof * 2.0 / clip.w, size = max(base + coc, 2.0);
      gl_PointSize = size; vSoft = clamp(coc / size, 0.0, 1.0);
      vCol = vec4(uShade * 0.16 * (0.4 + aRnd.w) * (0.5 + 0.8 * uLevel + 0.6 * uBeat + 0.8 * uPulse) * (base * base) / (size * size), 1.0); return;
    }
    float eyeB = 0.0, eyeW = 0.0, part = -1.0, flame = 0.0;
    if (uMode == 4) {
      // a part of the HEAD round the face (cranium, neck, ears, hair, horns, flames): fixed in head space, so it turns and
      // tilts with him in 3D. aRest = where, aTri = its normal, aM.x = which part, aBary.x = along a strand / horn / a flame's phase
      P = aRest; N = normalize(aTri); part = aM.x; lipIn = 0.0; lid = 0.0; brow = 0.0; bone = 0.0; rimM = 0.0;
      if (part > 2.5) {
        flame = fract(t * (0.30 + 0.45 * aBary.y) + aBary.x);
        float lick = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(atan(aRest.x, aRest.z + 0.9) * 9.0 + sin(t * 0.7) * 1.5 + aRest.y * 3.0), 2.0);      // tongues, not a haze
        float h = (0.30 + 0.85 * aRnd.x) * (0.50 + 0.75 * uBass + 0.55 * uBeat) * aBary.z * lick * 1.25;
        P += vec3(sin(t * 2.0 + aRnd.y * 20.0 + flame * 5.0) * 0.10 * flame, flame * h, -0.12 * flame + cos(t * 1.7 + aRnd.z * 17.0) * 0.06 * flame);
      } else if (part > 0.5 && part < 1.5) P += vec3(sin(t * 1.3 + aRnd.y * 6.28 + aBary.x * 2.0), 0.0, cos(t * 1.1 + aRnd.z * 6.28)) * (0.03 * aBary.x * (1.0 + 2.2 * uBass));
    } else if (uMode == 1) {
      // an eye made of the same points: aRest = (angle from the gaze, angle round it, brightness), aM.x = how white
      vec3 g = uGaze, t1 = normalize(cross(vec3(0.0, 1.0, 0.0), g)), t2 = cross(g, t1);
      N = normalize(g * cos(aRest.x) + (t1 * cos(aRest.y) + t2 * sin(aRest.y)) * sin(aRest.x));
      P = uEyeC + N * uEyeR; rest = uEyeC; eyeB = aRest.z; eyeW = aM.x; lipIn = 0.0; lid = 0.0; brow = 0.0; bone = 0.0; rimM = 0.0;
    } else {
      float b0 = aBary.x, b1 = aBary.y, b2 = 1.0 - b0 - b1;
      vec4 p0 = fetch(uPosTex, aTri.x), p1 = fetch(uPosTex, aTri.y), p2 = fetch(uPosTex, aTri.z);
      P = p0.xyz * b0 + p1.xyz * b1 + p2.xyz * b2; act = p0.w * b0 + p1.w * b1 + p2.w * b2;
      N = normalize(fetch(uNrmTex, aTri.x).xyz * b0 + fetch(uNrmTex, aTri.y).xyz * b1 + fetch(uNrmTex, aTri.z).xyz * b2);
    }
    // the gradient across the face: one shade at the chin, another at the forehead, drifting slowly
    vec3 SH = mix(uShade, uShade2, smoothstep(-1.5, 0.8, rest.y + 0.30 * sin(rest.x * 1.7 + t * 0.35)));
    // the lines of the face: lips, lids, brows
    float lLip = smoothstep(0.50, 0.88, lipIn), lLid = smoothstep(0.55, 0.90, lid), lBrow = smoothstep(0.74, 0.96, brow);
    float line = max(lLip, max(lLid, lBrow * 0.75));
    float feat = uMode == 1 || uMode == 4 ? 0.0 : aFeat;
    float hold = uMode == 1 ? 0.75 : uMode == 4 ? (part > 1.5 && part < 2.5 ? 0.85 : 0.25) : clamp(max(line, feat * 0.55), 0.0, 1.0);    // lines keep their place when the skin flies
    float tail = 0.0;
    if (uMode == 3) {
      // the tail: the head goes on behind the edge of the mask, thinning out
      tail = pow(aRnd.w, 1.3) * 1.25;
      P.z -= tail; P.xy *= 1.0 - 0.20 * tail * tail; P += (hash3(vec3(aRnd.xyz * 53.1)) - 0.5) * (0.05 + 0.16 * tail);
      hold = 0.0; line = 0.0;
    } else if (uMode == 0) P += N * ((aRnd.x - 0.3) * 0.028 * (1.0 - line));
    // bass: the skin lifts; mids: a slow drift along the face
    vec3 fl = vec3(sin(dot(rest, vec3(3.1, 1.7, 2.3)) + t * 0.8 + aRnd.y * 6.28), sin(dot(rest, vec3(2.2, 3.4, 1.1)) - t * 0.7 + aRnd.z * 6.28), sin(dot(rest, vec3(1.3, 2.6, 3.7)) + t * 0.6 + aRnd.w * 6.28));
    fl -= N * dot(fl, N);
    P += (N * (0.030 * uBass * aRnd.y) + fl * (0.004 + 0.030 * uMid)) * (1.0 - hold);
    // bursts (big hits) and breaths (kicks): out fast, back on a spring
    vec3 c0 = vec3(0.0, -0.45, 0.2); float r = length(rest - c0);
    vec3 rnd3 = hash3(vec3(aRnd.xy * 91.7, aRnd.w * 37.1)) - 0.5;
    vec3 dir = normalize(N * 0.9 + normalize(rest - c0 + 1e-3) * 0.45 + rnd3 * 0.9);
    float far = pow(aRnd.z, 4.0) * 1.7 + 0.03, off = 0.0, kOff = 0.0, wave = 0.0;
    for (int i = 0; i < 4; i++) {
      float age = uHit[i].x - r * 0.02, s = uHit[i].y;
      if (age > 0.0) { float a = s * (exp(-age * 4.4) - exp(-age * 26.0)) * uBurst; off += a; P += cross(dir, vec3(0.0, 1.0, 0.0)) * (a * far * 0.4 * sin(age * 3.0 + aRnd.x * 6.28)) * (1.0 - hold); }
    }
    for (int i = 0; i < 8; i++) {
      float age = uKick[i].x, s = uKick[i].y;
      kOff += s * (exp(-age * 7.0) - exp(-age * 30.0)) * uKickAmt;
      float x = r - age * 4.5; wave += s * exp(-x * x * 6.0) * exp(-age * 2.6);
    }
    float move = (off * far + kOff * (0.3 + 0.7 * aRnd.z)) * (1.0 - 0.85 * hold);    // a kick lifts every point a little; only a big hit throws some far
    P += dir * move;
    // gifts and chat: each impact blasts the points round it off the face (features too) and lets them come back;
    // a shatter throws everything
    vec3 impCol = vec3(0.0); float impMove = 0.0;
    vec3 at0 = uMode == 1 ? uEyeC : aRest;      // (for a head part aRest is its own place in head space)
    for (int i = 0; i < 10; i++) {
      if (i >= uNImp) break;                                             // no gift landing: no work
      float age = uImpT[i].x, sI = uImpT[i].y;
      if (sI > 0.0 && age >= 0.0 && age < 6.0) {
        vec3 dv = at0 - uImp[i].xyz; float wI = exp(-dot(dv, dv) / (uImp[i].w * uImp[i].w));
        float aI = sI * wI * (exp(-age * uImpT[i].z) - exp(-age * 22.0));
        vec3 dI = normalize(normalize(dv + 1e-3) * 0.8 + N * 0.9 + rnd3 * 0.9);
        P += dI * aI * (0.20 + 1.7 * aRnd.z * aRnd.z) * (1.0 - 0.40 * hold); impMove += aI;
        impCol += uImpC[i] * (wI * sI * exp(-age * 5.0));
        float bl = uImpT[i].w;                                           // a gift: an explosion
        if (bl > 0.0) {
          float dI2 = length(dv), rg = (dI2 - age * (1.9 + 0.5 * bl)) / (0.055 + 0.02 * bl);
          impCol += mix(uImpC[i], vec3(1.0, 0.95, 0.9), 0.55) * (exp(-rg * rg) * exp(-age * 3.0) * (0.95 + 0.30 * bl));      // the shock ring, over the face
          impCol += mix(uImpC[i], CRIM, clamp(age * 1.2, 0.0, 1.0)) * (wI * exp(-age * 1.5) * 0.30 * min(bl, 2.0));            // the scorch: it glows on for a second
        }
      }
    }
    // V8: holes that stay, cracks with fire behind them
    float dmg = 0.0, crk = 0.0, cid = 0.0;
    if (uNDmg > 0 && uMode != 1) dmg = v8dmg(at0, aRnd.w);
    if (uV8.x > 0.0 && uMode != 1) { crk = v8crack(at0, cid); P += N * ((cid - 0.5) * 0.07 * uV8.x * (1.0 - crk)) * (1.0 - 0.6 * hold); }
    P += dir * uShatter * (0.22 + 2.4 * aRnd.z * aRnd.z) + cross(dir, vec3(0.0, 1.0, 0.0)) * uShatter * 0.5 * sin(t * 2.0 + aRnd.x * 6.28) * aRnd.z;
    // V9 HYPE: the front of a rank-up lifts the points it passes; WILDFIRE's shards float apart (each cell as one piece)
    float hyBand = 0.0; vec4 hyS = vec4(0.0), hyS2 = vec4(0.0); vec2 hyCe = vec2(1.0, 0.0);
    if (uHyW.w > 0.0 && uMode == 0) {
      float hk = hyFront(at0, hyBand); hyS = mix(uHyA, uHyB, hk); hyS2 = mix(uHyA2, uHyB2, hk);
      if (hyS.w > 0.001) { hyCe = v8cell(at0 * 1.9 + 1.3); vec3 hr = hash3(vec3(hyCe.y * 17.0, 3.0, 9.0)) - 0.5; P += (vec3(0.0, 0.03, 0.16) + hr * vec3(0.42, 0.42, 0.30)) * ((0.45 + 0.9 * hyCe.y) * hyS.w * uHyP.x); }
      P += N * ((hyBand * uHyW.z * (0.4 + 1.3 * aRnd.z) - uHyP.z * 0.035) * (1.0 - 0.5 * hold));
    }
    // taps: each one is a small ring that runs through the points from where it landed
    float tapRing = 0.0;
    for (int i = 0; i < 6; i++) { float ta = uTap[i].w; if (ta < 1.3) { float dT = length(at0 - uTap[i].xyz), x = (dT - ta * 1.5) / 0.095; float rg = exp(-x * x) * exp(-ta * 2.0); tapRing += rg * 1.25 + exp(-dT * dT / 0.030) * exp(-ta * 7.0) * 0.9; P += N * rg * 0.050 * (1.0 - hold); } }
    vec4 w = uModel * vec4(P, 1.0);
    // Face <-> Visualizer: every point leaves at its own moment, swings round the middle, and lands in the formation
    float vm = 0.0, vpsz = 1.0; vec3 vcol = vec3(0.0);
    if (uViz > 0.0 && uMode != 1) {
      vec3 vp; vizEval(uVizFa, aRnd, t, SH, CHROME, vp, vcol, vpsz);
      if (uVizK < 1.0) {
        // one formation into another: each point leaves at its own moment and takes a curved way
        vec3 vp0, vc0; float ps0; vizEval(uVizFb, aRnd, t, SH, CHROME, vp0, vc0, ps0);
        float k = smoothstep(0.0, 1.0, clamp(uVizK * 1.5 - aRnd.z * 0.5, 0.0, 1.0)), arc = sin(3.14159 * k);
        vec3 d0 = vp0 - vec3(0.0, -0.55, 0.0);
        vp = mix(vp0, vp, k) + vec3(-d0.y, d0.x, 0.6) * (0.30 * arc); vcol = mix(vc0, vcol, k) * (1.0 + 0.6 * arc); vpsz = mix(ps0, vpsz, k);
      }
      vm = smoothstep(0.0, 1.0, clamp(uViz * 1.45 - aRnd.y * 0.45, 0.0, 1.0));
      vec3 fromC = w.xyz - vec3(0.0, -0.55, 0.0);
      w.xyz = mix(w.xyz, vp, vm) + vec3(-fromC.y, fromC.x, 0.4) * (0.55 * sin(3.14159 * vm));
    }
    vec3 Nw = normalize(mat3(uModel) * N), V = normalize(uCam - w.xyz);
    vec4 clip = uViewProj * w; gl_Position = clip;
    float nv = dot(Nw, V);
    float kd = pow(max((dot(Nw, normalize(vec3(-0.50, 0.52, 0.70))) + 0.30) / 1.30, 0.0), 1.7), rim = pow(1.0 - abs(nv), 2.5);   // a wrapped key: the far cheek is not dead
    float flying = clamp((move + impMove * 0.7 + uShatter * 0.6) * 2.2 - 0.12, 0.0, 1.0);
    // colour IS light: the key colour where the key falls, the shade colour in the shade and on the rim
    vec3 col = SH * (uAmb + uRim * rim + 0.5 * act + uWave * wave) + CHROME * (uKey * kd * (0.55 + 0.75 * bone + 0.4 * feat));
    if (uMode == 0) col *= mix(1.0, clamp(0.10 + 0.8 * feat + 0.7 * bone + 1.8 * rim + line + 0.5 * act + 0.5 * wave, 0.0, 1.0), uQuiet);      // over the solid head the flat skin stays clean: gold gathers on brows, nose, cheekbones and rim
    col *= 0.70 + 0.5 * feat + 0.5 * bone;
    float clearK = 1.0, quiet2 = 1.0; vec3 lineCol = mix(SH * 1.6, uAccent, uLineWhite * (0.55 + 0.45 * kd));
    col += lineCol * line * uLine * (0.75 + 0.45 * uBeat + 0.3 * act) * (lLip >= lBrow ? 1.0 : 0.8);
    if (uMode == 0 && uQuiet > 0.9) {      // the maps are on: the skin belongs to the material. Points live on the outline, on the broken crown and in the air; the music throws them up from there, never off his skin. Only a gift or a tap may cross the face, and it stays off his eyes and lips
      float q2 = clamp((uQuiet - 0.9) * 10.0, 0.0, 1.0), side = smoothstep(-0.16, -0.42, at0.z) * smoothstep(0.42, 0.78, rim), top = smoothstep(0.60, 0.74, at0.y), an = atan(at0.y + 0.2, at0.x), wisp = smoothstep(0.35, 1.30, sin(an * 3.0 + t * 0.21) + 0.8 * sin(an * 7.0 - t * 0.17 + 1.7)), few = step(aRnd.x, 0.0015 + 0.040 * wisp * wisp), rimK = max(side * few, top * step(aRnd.x, 0.30)), hit = clamp(1.6 * (impMove * 1.5 + uShatter * 1.3 - 0.12), 0.0, 1.0);
      vec2 ey = (vec2(abs(at0.x) - 0.50, at0.y)) / vec2(0.50, 0.37), li = (at0.xy - vec2(0.0, -1.05)) / vec2(0.63, 0.36); clearK = smoothstep(0.90, 1.25, min(length(ey), length(li)));
      float wake = clamp((1.6 * flying + min(0.30 * wave, 0.10) + 0.03 * uBeat) * rimK + hit * mix(0.25, 1.0, clearK) + 0.9 * tapRing * clearK, 0.0, 1.0); quiet2 = mix(1.0, max(rimK, hit), q2);      // a few embers in loose wisps that come off him here and there and leave most of his edge bare: a row of dots all round read as a drawn outline
      gl_Position += uViewProj * vec4(normalize(Nw.xy + vec2(0.0, 0.45) + 0.5 * (aRnd.zw - 0.5)) * (few * side * wisp * q2 * (0.02 + 0.55 * aRnd.y * aRnd.y) * (0.7 + 0.3 * sin(t * (0.6 + aRnd.z) + aRnd.w * 40.0))), 0.0, 0.0); col *= mix(vec3(1.0), vec3(1.15, 0.70, 0.45) * max((0.20 + 0.55 * aRnd.z * aRnd.z) * rim * few * side * (1.0 - 0.75 * aRnd.y), wake), q2); col = min(col, vec3(mix(9.0, 0.45, q2 * (1.0 - wake))));
    }
    if (uMode == 4) {
      if (part < 0.5) col = (SH * (uAmb * 0.28 + uRim * 1.0 * rim) + CHROME * (uKey * kd * 0.40)) * (0.45 + 0.8 * aFeat);                       // the head: quieter than the face, so the face stays the picture
      else if (part < 1.5) col = (SH * (0.45 + 1.3 * rim) + CHROME * (kd * 1.5 + 0.10)) * (0.5 + 2.2 * aFeat * aFeat) * (0.8 + 0.6 * aBary.x);                // hair: strands with their own sheen
      else if (part < 2.5) col = SH * (0.30 + 1.5 * rim + 1.3 * aFeat) + CHROME * (kd * (0.35 + 0.9 * aFeat)) + uAccent * (pow(aBary.x, 3.0) * (0.5 + 1.4 * uBeat + 0.6 * uBass));      // horns: ridges catch the light, the tips burn on the beat
      else { float heat = 1.0 - flame; col = mix(SH * 1.9, uAccent * 2.4, heat * heat * heat) * (pow(heat, 1.2) * (0.7 + 1.1 * aRnd.w)) * smoothstep(0.0, 0.05, flame); }      // flame: white-gold at the root, the shade colour above, gone at the top
    }
    if (uMode == 1) col = mix(SH * 1.6, uAccent, eyeW) * eyeB * 2.5 * (0.80 + 0.5 * uBeat + 0.25 * uBass) * smoothstep(0.02, 0.22, uEyeOpen);
    float sp = step(0.955, aRnd.x) * (uHigh * uSparkle + 2.5 * uPulse) * (0.5 + 0.5 * sin(t * (9.0 + aRnd.y * 14.0) + aRnd.z * 60.0));
    col += uAccent * sp * (uMode != 2 ? 1.6 * mix(1.0, uMode == 0 ? quiet2 : 0.1, clamp((uQuiet - 0.9) * 10.0, 0.0, 1.0)) : 1.6);
    col *= 1.0 + 0.55 * uPulse;
    col += uAccent * tapRing * 4.0 * mix(1.0, 0.45 * clearK, clamp((uQuiet - 0.9) * 10.0, 0.0, 1.0)) + SH * (rim * 1.3 + 0.10) * uStreak * quiet2;      // the tap ring; a streak of taps makes the rim glow
    col = mix(col, SH * (dot(col, vec3(0.5, 0.3, 0.2)) * 1.6 + 0.25), flying);            // what flies takes the shade colour
    col += impCol * (2.2 + 2.0 * aRnd.x);
    if (crk > 0.0) col = col * (1.0 - 0.5 * crk) + mix(uV8Fire, vec3(1.0, 0.96, 0.88), crk * crk * 0.7) * (crk * (1.6 + 2.6 * uV8.z + 1.2 * uBeat));
    if (uHyW.w > 0.0 && uMode == 0) {
      vec2 he = (at0.xy - vec2(0.0, -0.45)) / vec2(1.05, 1.52); float hEdge = smoothstep(0.50, 0.98, length(he)), hn = vnoise(at0 * 7.0 + vec3(0.0, -t * 0.5, t * 0.2));
      vec3 hHot = mix(uHyC, vec3(1.0, 0.95, 0.85), 0.25);
      // coals: the middle cools and darkens, the edges glow
      if (hyS.x > 0.001) { col *= 1.0 - 0.62 * hyS.x * (1.0 - hEdge) * (1.0 - 0.7 * line); col += mix(CRIM, uHyC, 0.45 + 0.4 * hn) * (hEdge * hyS.x * (0.5 + 3.4 * hn * hn) * (0.9 + 0.7 * uBeat + 0.5 * uBass)); }
      // veins of magma
      if (hyS.y > 0.001) { float vein = hyVein(at0), flow = 0.65 + 0.35 * sin(length(he) * 16.0 - t * 3.2 + hn * 4.0); col = col * (1.0 - 0.55 * hyS.y * (1.0 - vein)) + mix(mix(CRIM, uHyC, 0.6), vec3(1.0, 0.90, 0.6), vein * vein * 0.6) * (vein * hyS.y * flow * (2.6 + 1.8 * uBeat)); }
      // molten
      if (hyS.z > 0.001) col = mix(col, hyLava(at0, t) * (1.0 + 0.5 * uBass) + col * 0.35, hyS.z * 0.85);
      // shards: each one a facet, its edge lit by what burns between them
      if (hyS.w > 0.001) { float ed = 1.0 - smoothstep(0.0, 0.11, hyCe.x); col = col * (0.55 + 0.9 * hyCe.y) * (1.0 - 0.3 * hyS.w) + hHot * (ed * hyS.w * (1.6 + 1.5 * uBeat)); }
      // gold: polished, with glints
      if (hyS2.x > 0.001) { float glint = step(0.90, aRnd.x) * (0.5 + 0.5 * sin(t * (3.0 + aRnd.y * 9.0) + aRnd.z * 50.0)); vec3 g = uHyC2 * (0.22 + 1.5 * kd + 1.2 * rim) + vec3(1.0, 0.97, 0.9) * (pow(kd, 5.0) * 1.8 + glint * 2.2); col = mix(col, g + col * 0.25, hyS2.x * 0.85); }
      if (hyS2.y > 0.001) col *= 1.0 - 0.62 * hyS2.y * (1.0 - 0.8 * line) * (0.6 + 0.4 * hn);
      // a light crossing the face (a ring's, a spotlight's)
      if (hyS2.z > 0.001) { float sx = (at0.y - uHyP.y) / 0.11; col += hHot * (exp(-sx * sx) * hyS2.z * 2.4) + uHyC * (hyS2.z * 0.10); }
      col *= 1.0 + hyS2.w;
      col += mix(uHyC, vec3(1.0, 0.97, 0.9), 0.55) * (hyBand * 4.6);
      col *= 1.0 - 0.35 * uHyP.z;
    }
    if (uV8.y > 0.0) {
      // MYTHIC: the skin of points thins to starlight so the galaxy inside shows; the lines of the face are drawn in gold light
      float st = step(0.90, aRnd.x) * (0.55 + 0.45 * sin(t * (1.5 + aRnd.y * 5.0) + aRnd.z * 40.0));
      vec3 cc = mix(uV8Fire, vec3(1.0, 0.96, 0.88), 0.35 + 0.4 * kd) * (line * (2.3 + 0.8 * uBeat) + 0.05) + vec3(1.0, 0.95, 0.86) * st * 1.5 + SH * (rim * 0.55);
      col = uMode == 1 ? col * (1.0 - uV8.y) : mix(col, cc, uV8.y);
    }
    if (dmg > 0.0) { float keep = uMode == 0 ? 0.42 * line : 0.0; col = col * (1.0 - dmg * (1.0 - keep)) + uV8Fire * (dmg * (1.0 - dmg) * 1.5 * (0.5 + 0.5 * uBeat + uV8.z)); }
    if (uLockCol.a > 0.0) { float dl = (length(at0 - uLock.xyz) - uLock.w) / 0.045; col += uLockCol.rgb * (exp(-dl * dl) * uLockCol.a * 3.2); }      // lock-on: a ring closing on the face                                                    // the flash of an impact, in the gift's own colour
    float lum = dot(col, vec3(0.45, 0.35, 0.20));
    col = mix(col, uFlash.rgb * (lum * 1.9 + 0.05 * quiet2), uFlash.a);
    // a shatter is HEAT, not a rainbow: white-hot as it bursts, gold as it flies, crimson as it comes home
    float ht = clamp(uRainbow + (aRnd.y - 0.5) * 0.30, 0.0, 1.0);
    vec3 heatCol = ht > 0.6 ? mix(vec3(1.0, 0.62, 0.16), vec3(1.0, 0.96, 0.90), (ht - 0.6) / 0.4) : mix(CRIM, vec3(1.0, 0.62, 0.16), ht / 0.6);
    col = mix(col, heatCol * (lum * 2.6 + 0.14), clamp(uRainbow * 1.6, 0.0, 1.0));
    if (uMode == 1) col *= 1.0 - smoothstep(0.0, 0.35, uViz);
    for (int i = 0; i < 4; i++) {      // DEC 9 HANDS v2: his hands' fire and light fall on the face (the side that faces them, falling off with distance)
      if (uHL[i].w <= 0.0) continue;
      vec2 sp = clip.xy / clip.w; sp.x *= uHLA; vec2 dl = uHL[i].xy - sp; float q = dot(dl, dl) / (uHL[i].z * uHL[i].z), fall = 1.0 / (1.0 + q * 4.0);
      float lam = 0.25 + 0.75 * max(dot(Nw, normalize(vec3(dl, 0.22))), 0.0);
      col += uHLc[i] * (uHL[i].w * fall * lam * (0.9 + 0.6 * line + 0.4 * rim)) * (uMode == 1 ? 0.3 : 1.0);
    }
    float spv = uVizFa == 0 && uVizK >= 1.0 ? sp : step(0.955, fract(aRnd.x * 7.31 + aRnd.w * 3.77)) * (uHigh * uSparkle + 2.5 * uPulse) * (0.5 + 0.5 * sin(t * (9.0 + aRnd.y * 14.0) + aRnd.z * 60.0)) * 0.55 * min(1.0, dot(vcol, vcol) * 2.0);
    vec3 vizCol = (vcol + uAccent * spv * 1.6) * (0.7 + 0.5 * aRnd.x) * (1.0 + 0.55 * uPulse) + impCol * 2.5 + uAccent * tapRing;
    col = mix(col, vizCol, vm);
    col *= uGain * mix(nv < 0.0 && part < 2.5 ? 0.0 : 1.0, 1.0, vm) * (1.0 - 0.80 * smoothstep(0.15, 0.9, rimM) * (1.0 - vm)) * (0.92 + 0.12 * sin(t * (1.5 + aRnd.y * 3.0) + aRnd.z * 40.0));
    if (uMode == 3 && vm < 0.5) { float f = 1.0 - tail / 1.25; col = (SH * (0.30 + 0.9 * rim) + CHROME * kd * 0.35) * f * f * (0.6 + 0.5 * uBass) * (dot(Nw, V) < -0.2 ? 0.25 : 1.0) * uGain;
      float q3 = clamp((uQuiet - 0.9) * 10.0, 0.0, 1.0); if (q3 > 0.0) { float an = atan(at0.y + 0.2, at0.x), wisp = smoothstep(0.35, 1.30, sin(an * 3.0 + t * 0.21) + 0.8 * sin(an * 7.0 - t * 0.17 + 1.7)), few = step(aRnd.y, 0.003 + 0.075 * wisp * wisp), out1 = 0.03 + 0.50 * aRnd.x * aRnd.x; col *= mix(1.0, few * 2.4 * (1.0 - 0.7 * aRnd.x), q3); gl_Position += uViewProj * vec4(normalize(Nw.xy + vec2(0.0, 0.55) + 0.6 * (aRnd.zw - 0.5) + 1e-3) * (few * q3 * out1 * (0.75 + 0.25 * sin(t * (0.5 + aRnd.z) + aRnd.w * 40.0))), 0.0, 0.0); }      // with the maps on: a few embers in loose wisps, most of his edge bare
    }
    float dist = clip.w, base = uPx * (0.70 + 0.9 * aRnd.x * aRnd.x) * (1.0 + 0.45 * line) * mix(1.0, vpsz, vm) / dist;
    float coc = abs(dist - uFocus) * uDof / dist, size = max(base + coc, 1.8);
    col *= (base * base) / (size * size);
    if (max(col.r, max(col.g, col.b)) < 0.035) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vCol = vec4(0.0); vSoft = 0.0; return; }   // too dark to matter: not drawn
    gl_PointSize = size; vSoft = clamp(coc / size, 0.0, 1.0); vCol = vec4(col, 1.0);
  }`;
  const SKIN_FS = COMMON + MAT + `
  in vec3 vWorld, vNrm, vRest; in vec4 vMask; in vec2 vMask2; in float vAct; out vec4 o; uniform float uSkin, uEnamel, uSkull, uBody; uniform vec4 uSeatCut, uOrb[4];
  // THE SOLID HEAD (Dec 31): under the points stands polished ruby enamel, so the head has a form, a mouth and a back of its
  // own whatever world is behind it. One soft window up and left, one strip on the right, the shade colour on the edge.
  vec3 enamelOf(vec3 N, vec3 V, vec3 at, vec3 SH) {
    vec3 K = normalize(vec3(-0.50, 0.52, 0.70)), R = reflect(-V, N);
    float nv = clamp(dot(N, V), 0.0, 1.0), d = max(dot(N, K), 0.0), fr = pow(1.0 - nv, 3.5);
    float w1 = max(dot(R, K), 0.0), win = 0.42 * pow(w1, 9.0) + 0.75 * pow(w1, 60.0), strip = pow(max(dot(R, normalize(vec3(0.90, 0.12, 0.42))), 0.0), 18.0);
    float lip = uSkull > 0.5 ? 0.0 : smoothstep(0.30, 0.75, vMask.x), sock = uSkull > 0.5 ? 0.0 : clamp(vMask.y, 0.0, 1.0);
    // the light keeps its warmth whatever colour the mood gives the points: ruby under a pale light turned mauve
    float kl = dot(uKeyCol, vec3(0.30, 0.59, 0.11)), sl = max(SH.r, max(SH.g, SH.b)); vec3 warm = mix(uKeyCol, vec3(1.0, 0.70, 0.46) * kl, 0.70), edge = mix(vec3(1.0, 0.20, 0.035) * sl, SH, smoothstep(0.55, 0.90, 1.0 - min(SH.r, min(SH.g, SH.b)) / max(sl, 1e-4)));      // a pale shade gives a warm edge, a rich one keeps its own colour
    vec3 c = CRIM * (0.008 + 0.15 * d * d + 0.02 * nv) * (1.0 - 0.45 * sock);
    c += warm * win * 0.30 * (1.0 - 0.7 * sock) + mix(edge, warm, 0.4) * strip * 0.16;
    c += edge * (fr * 0.80 + 0.025 * pow(1.0 - nv, 1.6));
    if (uSkull < 0.5) {
      // engraved gold laid into the enamel: two fine lines from each cheekbone to the chin, and a small ruby in gold under the lid
      float r = (length((at.xy - vec2(0.0, -0.42)) / vec2(0.80, 1.18)) - 1.0) * 0.92, aa = fwidth(r) + 1e-5, run = smoothstep(-0.16, -0.36, at.y) * smoothstep(0.10, 0.17, abs(at.x));
      float g = max(smoothstep(0.0095 + aa, 0.0095 - aa, abs(r)), 0.8 * smoothstep(0.0040 + aa, 0.0040 - aa, abs(r - 0.040))) * run;
      float k = abs(at.x) / 0.050 + abs(at.y - 0.50) / 0.105 - 1.0, ka = fwidth(k) + 1e-5, ax = fwidth(at.x) + 1e-5;
      g = max(g, smoothstep(0.0050 + ax, 0.0050 - ax, abs(at.x)) * smoothstep(0.60, 0.63, at.y));
      c = mix(c, vec3(1.6, 0.045, 0.020) * (0.35 + 0.65 * smoothstep(0.02, -0.02, at.x + 0.3 * (at.y - 0.50))) * (0.8 + 0.6 * uBeat), smoothstep(ka, -ka, k + 0.28));
      g = max(g, smoothstep(ka, -ka, k) * smoothstep(-ka, ka, k + 0.28));
      c = mix(c, vec3(1.0, 0.47, 0.085) * (0.30 + 0.75 * d + 1.3 * win + 0.6 * strip) + edge * fr * 0.4, g);
    }
    return c * (0.90 + 0.15 * uBass + 0.15 * uBeat);
  }
  // Reactiv Core's body: black chrome under its gold points. It is nearly black and shows its form only by what it mirrors
  vec3 chromeOf(vec3 N, vec3 V) {
    vec3 R = reflect(-V, N), gold = vec3(1.0, 0.50, 0.13); float nv = clamp(dot(N, V), 0.0, 1.0), up = max(dot(R, normalize(vec3(-0.42, 0.60, 0.68))), 0.0), hz = (R.y + 0.18) / 0.15;
    float sock = uSkull > 0.5 ? 0.0 : clamp(vMask.y, 0.0, 1.0);
    vec3 c = vec3(0.007, 0.0045, 0.0035) + (vec3(1.0, 0.60, 0.28) * 0.050 * pow(up, 7.0) + vec3(1.0, 0.70, 0.38) * 0.16 * pow(up, 90.0)) * (1.0 - 0.7 * sock);
    c += gold * (0.050 * exp(-hz * hz) + 0.14 * pow(max(dot(R, normalize(vec3(0.92, 0.05, 0.38))), 0.0), 16.0) + 0.45 * pow(1.0 - nv, 3.5));
    // the large orbs that pass close by: a soft shadow away from the key light, and their warm light slides over the chrome (js/v9/mask-orbits.js lamps)
    const vec3 KEY = vec3(-0.4199, 0.5999, 0.6809); float sh = 1.0;
    for (int i = 0; i < 4; i++) { vec3 l = uOrb[i].xyz - vWorld; float t = max(dot(l, KEY), 0.0); sh *= 1.0 - 0.62 * min(1.0, uOrb[i].w * 6.0) * smoothstep(0.11 + 0.10 * t, 0.03, length(l - KEY * t)) * smoothstep(1.3, 0.3, t); }
    c *= sh;
    for (int i = 0; i < 4; i++) { vec3 l = uOrb[i].xyz - vWorld; float d2 = dot(l, l), k = uOrb[i].w / (1.0 + 14.0 * d2); if (k > 0.002) { l /= sqrt(d2) + 1e-4; c += vec3(1.0, 0.36, 0.07) * k * (0.16 * max(dot(N, l), 0.0) + 0.9 * pow(max(dot(R, l), 0.0), 24.0)); } }
    return c * (0.85 + 0.25 * uBass + 0.20 * uBeat);
  }
  float crownTri(float x) { return 1.0 - abs(2.0 * fract(x) - 1.0); }
  float crownEdge(float ph) { float t = ph / 6.2831853; return 0.800 + 0.030 * cos(ph) + 0.036 * sin(2.0 * ph + 0.6) + 0.022 * sin(3.0 * ph + 2.1) + 0.050 * (crownTri(t * 5.0 + 0.13) - 0.5) + 0.034 * (crownTri(t * 11.0 + 0.47) - 0.5) + 0.014 * (crownTri(t * 26.0 + 0.2) - 0.5); }
  vec3 crownPolar(vec3 h) { vec3 u = (h - vec3(0.0, 0.12, -0.92)) / vec3(1.0835, 1.3987, 1.2411); u = vec3(u.x, u.y * 0.9743701 + u.z * 0.2249511, u.z * 0.9743701 - u.y * 0.2249511); float r = max(length(u), 1e-6); return vec3(r, acos(clamp(u.y / r, -1.0, 1.0)), atan(u.x, u.z)); }
  float crownCut(vec3 h) { vec3 p = crownPolar(h); return p.y > 1.2 ? -1.0 : crownEdge(p.z) + 0.062 * smoothstep(0.30, 0.95, cos(p.z)) - p.y; }
  // where the wires and nerves end on his brow and temples they go on as fine veins under the skin, and the same pulse runs on through them (js/v9/mask-crown.js NERVES): x the vein, y the pulse, z the shadow under the wire's last stretch
  vec3 crownVein(vec3 h, float time, float beat) {
    const vec4 way[6] = vec4[6](vec4(0.50, -0.34, 1.16, -0.60), vec4(0.56, 0.36, 1.14, 0.56), vec4(0.52, -0.85, 1.18, -0.99), vec4(0.54, 0.82, 1.18, 1.00), vec4(0.60, -1.30, 1.16, -1.42), vec4(0.58, 1.28, 1.16, 1.46));
    vec3 v = vec3(0.0); if (h.y < -0.95 || h.y > 1.0) return v; vec3 p = crownPolar(h); if (p.y < 0.9 || p.y > 2.5 || abs(p.z) < 0.2) return v; float si = max(sin(p.y), 0.5);
    for (int i = 0; i < 6; i++) {
      float id = float(i), s = (p.y - way[i].x) / (way[i].z - way[i].x); if (s < 0.55 || s > 2.6 || abs(p.z - way[i].w) > 0.9) continue;
      float ph = way[i].y + (way[i].w - way[i].y) * s + ((sin(s * 4.3 + id * 1.7) - sin(id * 1.7)) * 0.060 + (sin(s * 9.5 + id * 2.9) - sin(id * 2.9)) * 0.016) / si, d = abs(p.z - ph) * si;
      float d2 = abs(p.z - ph + (mod(id, 2.0) > 0.5 ? -0.40 : 0.40) * max(s - 1.12, 0.0) + 0.02 * sin(s * 13.0 + id)) * si, live = smoothstep(0.70, 0.95, s) * smoothstep(2.6, 1.3, s), w = 0.0080 * max(1.45 - 0.42 * s, 0.35);
      float line = max(smoothstep(w * 1.9, w * 0.4, d), 0.7 * smoothstep(w * 1.6, w * 0.3, d2) * step(1.12, s)), halo = exp(-min(d, s > 1.12 ? d2 * 1.3 : 9.0) * 26.0);
      float run = fract(s * 0.85 - time * (0.42 + 0.05 * mod(id, 3.0)) - id * 0.37), e = (run - 0.5) / 0.055, fire = exp(-e * e) * (0.55 + 0.9 * beat);
      float sh = (p.z - ph) * si - 0.010; v = max(v, vec3(live * vec2(line, fire * (line + 0.30 * halo)), exp(-sh * sh * 1500.0) * smoothstep(1.02, 0.80, s)));
    }
    return v;
  }
#ifdef RV_MAT
  in vec3 vUv; in vec3 vTan;      // vUv.z: how far inside the outline (0 = on it), in head units
  float gLip = -1.0;      // how near the broken edge of the skull (0 = at it)
  float lipShade() { return mix(0.22, 1.0, smoothstep(-0.040, -0.170, gLip)); }
  vec3 backN(vec3 at) { return normalize(mat3(uModel) * ((at - vec3(0.0, 0.12, -0.92)) / vec3(1.174, 1.956, 1.540))); }
  // CLASSIC'S FACE (js/v9/mask-material.js, maps classic-face): ruby enamel poured between raised gold, over dark iron. Fire glows
  // through the glass where it is thin and rises with the music.
  uniform vec4 uMatGold, uMatGlow, uMatFire;      // the mood's colour of the gold + the light of the kick (never more than three a second: RVMaterial.life); what glows in it; the fire's colour + the bass
  vec3 glassFire(float thin, float glow, vec3 base, float nv) { float b = 0.60 + 0.35 * uMatFire.a; return base * thin * (0.64 + 0.92 * nv) * (b + 2.3 * uMatGold.a) + uMatFire.rgb * (glow * glow * (0.42 * b + 0.95 * uMatGold.a)); }
  /** the broken glass of the back (detail-metal's fourth part, a height), laid on from the side w and its slopes there */
  vec3 shellAt(vec2 p) { vec2 e = vec2(1.0 / 512.0, 0.0); float h = texture(uMatDet, p).a; return vec3(texture(uMatDet, p + e.xy).a - h, texture(uMatDet, p + e.yx).a - h, h); }
  // the back of the head has no maps of its own: the same enamel without gold, its fine relief laid on from three sides
  Surf backMat(vec3 at, vec3 Ng, vec3 Lr, vec3 V, float broken) {      // broken: how much of the cracks and chips shows. None where the face begins: a chip half faded in is a drawn outline on his forehead
    Ng = backN(at); broken *= smoothstep(0.16, 0.50, dot(Ng, V));      // the round head's own normal: the face runs into it without a step. Seen from the edge a crack is a pen stroke: there it is gone
    bool lite = uMatK.z < 0.01; vec3 broad = lite ? vec3(0.0) : textureLod(uMatDet, at.xy * 0.19 + at.z * 0.13, 5.0).xyz - 0.502, d = vec3(0.0); float dr = 0.0, med = 0.0, age = 2.2 * broad.z, dust = sat(0.5 + 3.0 * (textureLod(uMatDet, at.yx * 0.41 + 0.37, 4.0).z - 0.502));
    float ht = 0.75, gild = 0.0; vec3 w = pow(abs(Lr), vec3(6.0)); w /= w.x + w.y + w.z; vec2 pz = at.zy * 0.62, py = at.xz * 0.62 + 0.31, px = at.xy * 0.62 + vec2(0.31, 0.83);
    if (!lite) {      // three sizes: broad waves in the glass, cracks and broken places, the fine grain
      vec3 a = vec3(0.0), b = a, e = a, sh = vec3(0.0); ht = 0.0;
      if (w.x > 0.04) { vec3 q = shellAt(pz); d += vec3(0.0, -q.y, -q.x) * w.x; ht += q.z * w.x; } if (w.y > 0.04) { vec3 q = shellAt(py); d += vec3(-q.x, 0.0, -q.y) * w.y; ht += q.z * w.y; } if (w.z > 0.04) { vec3 q = shellAt(px); d += vec3(-q.x, -q.y, 0.0) * w.z; ht += q.z * w.z; }
      ht /= dot(w, step(vec3(0.04), w)); d *= 5.5 * broken; ht = mix(0.75, ht, broken);
      if (uMatK.y > 0.003) { a = texture(uMatDet, pz * 1.7).xyz; b = texture(uMatDet, py * 1.7).xyz; e = texture(uMatDet, px * 1.7).xyz; d += (vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(e.x, e.y, 0.0) * w.z - 0.502 * (1.0 - w)) * uMatK.y; dr = (dot(vec3(a.z, b.z, e.z), w) - 0.502) * uMatK.y; }
      gild = smoothstep(0.56, 0.70, textureLod(uMatDet, at.yx * 0.23 + 0.11 + at.z * 0.09, 5.0).z + 0.08) * smoothstep(0.24, 0.12, ht); }
    if (uMatShow.y == 2) ht = 0.75; if (uMatShow.y == 3) d = vec3(0.0);
    float deep = smoothstep(0.50, 0.42, ht), thick = smoothstep(0.55, 1.0, ht), iron = deep * (1.0 - gild);
    Surf q = surf(); q.base = mix(vec3(0.060, 0.0032, 0.0060), vec3(0.190, 0.0066, 0.0084), sat(0.35 + age * 1.2 + 0.55 * (1.0 - thick))); q.base = mix(q.base, vec3(0.016, 0.0085, 0.0075), 0.92 * iron); q.base = mix(q.base, vec3(0.915, 0.540, 0.175), gild); q.metal = gild;      // thick glass is dark, thin glass burns; under it lies iron, and somebody has mended a few of the cracks with gold
    Ng = normalize(Ng + mat3(uModel) * vec3(broad.xy, 0.0) * 8.0); q.Ng = Ng; q.N = normalize(Ng + mat3(uModel) * d); q.T = normalize(cross(vec3(0.0, 1.0, 0.13), Ng)); q.rough = mix(clamp(0.48 + 0.20 * dust + dr + 0.25 * iron, 0.1, 0.85), 0.34, gild); q.f0 = 0.022; q.coatR = clamp(0.12 + 0.20 * dust + dr, 0.08, 0.6); q.coat = 0.85 * (1.0 - deep) * (1.0 - 0.55 * smoothstep(0.35, 0.80, dust));
    q.ao = lipShade() * mix(0.55, 1.0, smoothstep(-1.9, -0.9, at.y)) * (1.0 - 0.60 * iron); q.shade = 1.0 - 0.45 * iron; return q;      // dark under the broken edge, in the cracks and at the neck
  }
  // the long shadow the key lamp throws over the face (baked): true while he looks ahead, gone as he turns away from that
  float sunOf(float sun) { return mix(1.0, sun, smoothstep(0.70, 0.96, dot(normalize(transpose(mat3(uModel)) * K_DIR), K_DIR)) * step(0.01, uMatK.x)); }
  float gPlain = 1.0;      // 0 on gold: no vein shows through it
  // (faceSurf and coreSurf say what the surface is; headMat lights it, once)
  Surf faceSurf(vec3 at, vec3 Ng, vec3 V, bool mapped, out vec3 fire, out vec3 nt, out Maps m) {
    vec3 Lr = normalize(transpose(mat3(uModel)) * Ng); fire = vec3(0.0); nt = vec3(0.0, 0.0, 1.0); m = Maps(vec3(0.0), 1.0, 0.5, 0.0, 0.5, 0.0, 0.0, 1.0); Surf q;
    if (mapped) {
    float in1 = vUv.z, run = smoothstep(0.34, 0.0, in1); Ng = normalize(mix(Ng, backN(at), run)); Lr = normalize(transpose(mat3(uModel)) * Ng);      // no seam at the temples: long before the outline the face takes on the curve of the whole head
    vec3 T = tangentOf(vTan, Ng); float spread, dr; m = mapsAt(vUv.xy, 0.0); gFine = mix(mix(0.25, 2.3, smoothstep(0.20, 0.58, m.rough)), 1.5, m.metal); vec3 N = normalOf(vUv.xy, Ng, T, vUv.xy * 7.0, 1.0, 0.0, spread, dr); float nv = max(dot(N, V), 0.0);
    q = surf(); q.base = mix(pow(m.col, vec3(1.0 + 0.45 * (1.0 / max(nv, 0.34) - 1.0))), m.col, m.metal); q.base *= mix(vec3(1.45, 1.0, 1.10), vec3(1.0), m.metal);      // glass swallows more light the longer the way through it: that gives the head its roundness
    q.N = N; q.Ng = Ng; q.T = T; q.metal = m.metal; q.rough = roughOf(m.rough, spread, dr); float sun = sunOf(m.sun); q.ao = m.ao * m.ao * lipShade() * mix(0.62, 1.0, sun); q.f0 = mix(0.022, 0.045, m.metal); q.coat = (1.0 - m.metal) * smoothstep(0.86, 0.38, m.rough); q.coatR = clamp(0.06 + 0.60 * (m.rough - 0.14) + 0.6 * dr, 0.06, 0.60); q.coat *= 1.0 - 0.75 * smoothstep(0.24, 0.52, q.coatR);      // worn glass has no clear layer left: a dull white veil over red looked like dried mud
   
    q.aniso = 0.35 * m.metal; q.shade = heightShade(vUv.xy, Ng, T, m.ht, 0.014, 8.0) * mix(0.10, 1.0, sun);
    float pit = hollow(vUv.xy, m.ht, 5.0), deep = 0.70 * smoothstep(0.0, 0.110, pit), crest = sat(-pit * 14.0);      // the glass lies thick and dark in the hollows and beside the gold; gold is polished on its crests and black in its grooves
    q.base *= mix(vec3(1.0), mix(vec3(0.42, 0.26, 0.30), vec3(0.40, 0.30, 0.24), m.metal), deep); q.base = mix(q.base, q.base * vec3(1.12, 1.16, 1.22), crest * m.metal); q.rough = clamp(q.rough + m.metal * (0.16 * deep - 0.09 * crest), 0.16, 0.95); q.shade *= 1.0 - 0.45 * deep; q.ao *= 1.0 - 0.30 * deep;
    q.rough = min(q.rough + m.metal * 0.10 * clamp(length(fwidth(vUv.xy)) * 720.0 - 0.8, 0.0, 1.4), 0.95);      // far away one dot covers several dots of the map: thin gold answers softer there, so its shine does not crawl when the head moves
    q.base *= mix(vec3(1.0), uMatGold.rgb, m.metal); float near = textureLod(uMatOrm, vUv.xy, 4.6).b * (1.0 - m.metal);      // near: gold close by. Its light falls on the glass beside it
    gPlain = 1.0 - m.metal; fire = (glassFire(m.thin, m.glow, m.col, nv) + m.metal * (uMatGlow.rgb * 1.5 + vec3(1.70, 0.90, 0.26) * uMatGold.rgb * uMatGold.a) * mix(0.18, 1.0, crest) * (1.0 - 0.9 * deep) * (0.25 + 0.95 * sat(dot(N, K_DIR))) + near * (vec3(0.95, 0.20, 0.042) * uMatGold.rgb * uMatGold.a + 0.25 * uMatGlow.rgb)) * mix(0.35, 1.0, m.ao); nt = normalize(vec3(dot(N, T), dot(N, cross(Ng, T)), dot(N, Ng)));
    if (in1 < 0.27) { float k = smoothstep(0.27, 0.05, in1 + 0.30 * smoothstep(0.02, 0.14, in1) * (textureLod(uMatDet, at.xy * 0.23, 4.0).z - 0.502)); q = blend(q, backMat(at, Ng, Lr, V, smoothstep(0.55, 0.96, k)), k); fire *= 1.0 - k; gPlain = mix(gPlain, 1.0, k); }
    } else q = backMat(at, Ng, Lr, V, 1.0);
    return q;
  }
  // REACTIV CORE'S FACE (maps core-face): plates of black chrome over the bones, worn bright on their edges, a gold wire in the joints, fire in the cuts
  Surf coreSurf(vec3 at, vec3 Ng, vec3 V, bool mapped, out vec3 fire, out vec3 nt, out Maps m) {
    vec3 Nh = backN(at), Lr = normalize(transpose(mat3(uModel)) * Ng); fire = vec3(0.0); nt = vec3(0.0, 0.0, 1.0); m = Maps(vec3(0.0), 1.0, 0.5, 0.0, 0.5, 0.0, 0.0, 1.0); Surf q, b; float in1 = mapped ? vUv.z : 0.0, k = mapped ? smoothstep(0.20, 0.03, in1) : 1.0;
    if (k > 0.001) {      // the back: one plain shell of the same steel, its fine relief from the side it looks to
      vec2 p = (abs(Lr.x) > 0.6 ? at.zy : abs(Lr.y) > 0.6 ? at.xz : at.xy) * 1.05; vec3 d = (texture(uMatDet, p).xyz - 0.502) * uMatK.y; float age = textureLod(uMatDet, at.xy * 0.19 + at.z * 0.13, 5.0).z - 0.502;
      b = surf(); b.Ng = Nh; b.N = normalize(Nh + mat3(uModel) * vec3(d.xy, 0.0) * 0.5); b.T = normalize(cross(vec3(0.0, 1.0, 0.13), Nh)); b.metal = 0.9; b.base = mix(vec3(0.085, 0.070, 0.064), vec3(0.130, 0.072, 0.095), sat(0.5 + 4.0 * age)); b.rough = clamp(0.30 + 1.2 * age + d.z, 0.16, 0.7); b.ao = lipShade() * mix(0.45, 1.0, smoothstep(-1.9, -0.9, at.y)); b.f0 = 0.04; }
    if (k < 0.999) {
      Ng = normalize(mix(Ng, Nh, smoothstep(0.30, 0.0, in1))); vec3 T = tangentOf(vTan, Ng); float spread, dr; m = mapsAt(vUv.xy, 0.0); gFine = 0.35 + 1.6 * smoothstep(0.20, 0.60, m.rough); vec3 N = normalOf(vUv.xy, Ng, T, vUv.xy * 8.0, 1.0, 0.0, spread, dr); float sun = sunOf(m.sun);
      q = surf(); q.base = m.col * mix(1.35, 1.0, smoothstep(0.25, 0.60, m.col.r)); q.N = N; q.Ng = Ng; q.T = T; q.metal = m.metal; q.f0 = 0.04; q.rough = clamp(roughOf(m.rough, spread, dr) + 0.08 * clamp(length(fwidth(vUv.xy)) * 720.0 - 0.8, 0.0, 1.4), 0.10, 0.95); q.aniso = 0.30 * m.metal;
      q.ao = m.ao * mix(1.0, m.ao, 0.4) * lipShade() * mix(0.62, 1.0, sun); q.shade = heightShade(vUv.xy, Ng, T, m.ht, 0.014, 8.0) * mix(0.08, 1.0, sun);
      float pit = hollow(vUv.xy, m.ht, 5.0); q.base *= mix(vec3(1.0), vec3(0.45, 0.38, 0.36), 0.70 * smoothstep(0.0, 0.110, pit)); gPlain = 1.0 - smoothstep(0.1, 0.5, m.glow);
      float beat = 0.60 + 0.45 * uMatFire.a + 1.1 * uMatGold.a; fire = (uMatFire.rgb * vec3(1.0, 0.73, 0.73) * (m.glow * 1.10 + 0.20 * m.thin * m.thin) + vec3(1.0, 0.62, 0.22) * 1.3 * m.glow * m.glow * m.glow) * beat; nt = normalize(vec3(dot(N, T), dot(N, cross(Ng, T)), dot(N, Ng)));
      if (k > 0.001) { q = blend(q, b, k); fire *= 1.0 - k; }
    } else q = b;
    return q;
  }
  vec3 headMat(bool core, vec3 at, vec3 Ng, vec3 V) {
    vec3 fire, nt; Maps m; Surf q; bool mapped = uSkull < 0.5; if (core) q = coreSurf(at, Ng, V, mapped, fire, nt, m); else q = faceSurf(at, Ng, V, mapped, fire, nt, m);
    gRim = rimOf(backN(at), V); vec3 c = material(q, V); if (core) {
    // the large orbs that pass close by: their soft shadow away from the key lamp, and their warm light on the steel (js/v9/mask-orbits.js lamps)
    vec3 R = reflect(-V, q.N); float sh = 1.0; for (int i = 0; i < 4; i++) { vec3 l = uOrb[i].xyz - vWorld; float t = max(dot(l, K_DIR), 0.0); sh *= 1.0 - 0.62 * min(1.0, uOrb[i].w * 6.0) * smoothstep(0.11 + 0.10 * t, 0.03, length(l - K_DIR * t)) * smoothstep(1.3, 0.3, t); } c *= sh;
    for (int i = 0; i < 4; i++) { vec3 l = uOrb[i].xyz - vWorld; float d2 = dot(l, l), w = uOrb[i].w / (1.0 + 14.0 * d2); if (w > 0.002) { l /= sqrt(d2) + 1e-4; c += vec3(1.0, 0.36, 0.07) * w * q.ao * (0.10 * max(dot(q.N, l), 0.0) + (q.base * 3.0 + 0.1) * sq(sq(sq(sq(max(dot(R, l), 0.0)))))); } }
    } c += fire; if (mapped) showMap(m, nt, c); return c;
  }
#endif
  void main() {
    float lip = uSeatCut.w > 0.0 && vRest.y > 0.2 ? crownCut(vRest) : -1.0;      // (below the brows nothing is cut, so nothing is worked out)
    if (lip > -0.045) discard;      // (his skull is broken open, the brain lies inside: js/v9/mask-crown.js)
    vec3 N = normalize(vNrm); if (!gl_FrontFacing) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
    vec3 V = normalize(uCam - vWorld);
    vec3 SH = mix(uShade, uShade2, smoothstep(-1.5, 0.8, vRest.y + 0.30 * sin(vRest.x * 1.7 + uTime * 0.35)));
    float kd = pow(max(dot(N, normalize(vec3(-0.50, 0.52, 0.70))), 0.0), 1.3), rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    vec3 col = SH * (0.10 + 0.60 * kd + 0.9 * rim) * uSkin * uGain * (0.8 + 0.4 * uBass + 0.3 * uBeat) * (1.0 - clamp(uShatter * 1.6, 0.0, 1.0));
#ifdef RV_MAT
    gLip = lip; if (uEnamel > 0.0) col *= 1.0 - uMatK.x;                              // the mood lights the edge, it never paints the enamel
#endif
    float hole = 0.0;                                                     // where a gift has blasted the points off, the surface under them is gone too
    for (int i = 0; i < 10; i++) { if (i >= uNImp) break; float age = uImpT[i].x; if (uImpT[i].y > 0.0 && age >= 0.0 && age < 6.0) { vec3 dv = vRest - uImp[i].xyz; hole += uImpT[i].y * exp(-dot(dv, dv) / (uImp[i].w * uImp[i].w)) * exp(-age * uImpT[i].z); } }
    float lum = dot(col, vec3(0.45, 0.35, 0.20));
    col = mix(col, uFlash.rgb * lum * 1.9, uFlash.a);
    vec3 scorch = vec3(0.0);
    for (int i = 0; i < 10; i++) { if (i >= uNImp) break; float age = uImpT[i].x, bl = uImpT[i].w; if (bl > 0.0 && age >= 0.0 && age < 3.0) { float d = length(vRest - uImp[i].xyz), rr = uImp[i].w, x = (d - rr * 0.8) / (rr * 0.33); scorch += mix(uImpC[i], CRIM, clamp(age * 1.1, 0.0, 1.0)) * (exp(-x * x) * exp(-age * 1.6) * 0.20 * min(bl, 2.0)); } }
    // V8: holes that stay; cracks: the fire shows through the surface; MYTHIC: a galaxy inside the face
    float dmgS = uNDmg > 0 ? v8dmg(vRest, 0.5) : 0.0; vec3 v8c = vec3(0.0);
    if (uV8.x > 0.0) { float cid; float ck = v8crack(vRest, cid); v8c += mix(uV8Fire, vec3(1.0, 0.95, 0.85), ck * ck * 0.8) * (ck * (1.3 + 2.4 * uV8.z + 1.0 * uBeat)) + uV8Fire * (0.10 * uV8.x * (0.5 + cid) * (0.4 + uV8.z)); }
    if (uV8.y > 0.0) {
      // deep space behind the face (it slides against the surface as the head turns): thin wisps of cloud, two layers of
      // stars, and one spiral galaxy on the brow, seen at a tilt
      vec2 gp = vRest.xy + V.xy * 0.34;
      float neb = vnoise(vec3(gp * 1.7, uTime * 0.04)) * vnoise(vec3(gp * 4.4 + 3.0, uTime * 0.07)), wisp = smoothstep(0.24, 0.62, neb) * 0.36;
      vec2 gc = gp - vec2(0.0, 0.34); float ca = cos(0.45), sa = sin(0.45); gc = vec2(ca * gc.x - sa * gc.y, (sa * gc.x + ca * gc.y) * 2.0);
      float gr = length(gc), ga = atan(gc.y, gc.x), arms = pow(0.5 + 0.5 * cos(2.0 * ga - 5.6 * log(gr + 0.05) + uTime * 0.45), 3.0), disc = exp(-gr * 4.4);
      vec3 gal = uV8Fire * (arms * disc * 5.0) + vec3(1.0, 0.96, 0.88) * (exp(-gr * gr * 220.0) * 4.0 + arms * disc * disc * 4.0) + uShade * (disc * 0.9);
      float star = 0.0;
      for (int ly = 0; ly < 2; ly++) {
        float scl = ly == 0 ? 26.0 : 52.0; vec2 sp = (vRest.xy + V.xy * (ly == 0 ? 0.50 : 0.22)) * scl, sg = floor(sp); float sh = hash1(vec3(sg, 1.0 + float(ly)));
        vec2 sf = fract(sp) - 0.5 - (hash3(vec3(sg, 2.0)).xy - 0.5) * 0.6;
        star += step(ly == 0 ? 0.80 : 0.72, sh) * exp(-dot(sf, sf) * (ly == 0 ? 55.0 : 30.0)) * (0.40 + 0.60 * sin(uTime * (1.0 + sh * 5.0) + sh * 40.0)) * (ly == 0 ? 3.0 : 1.2);
      }
      col = mix(col, vec3(0.0), uV8.y * 0.96); v8c += (uShade * (wisp * 0.9 + 0.012) + gal + vec3(1.0, 0.95, 0.86) * star) * (uV8.y * (0.85 + 0.35 * uBass + 0.25 * uBeat));
    }
    if (uHyW.w > 0.0) {
      // V9 HYPE: under the points the surface carries the same material (the veins are solid lines, fire shows between the shards)
      float hb; float hk = hyFront(vRest, hb); vec4 s = mix(uHyA, uHyB, hk), s2 = mix(uHyA2, uHyB2, hk);
      vec2 he = (vRest.xy - vec2(0.0, -0.45)) / vec2(1.05, 1.52);
      if (s.y > 0.001) { float flow = 0.65 + 0.35 * sin(length(he) * 16.0 - uTime * 3.2); v8c += mix(CRIM, uHyC, 0.65) * (hyVein(vRest) * s.y * flow * (1.3 + 0.9 * uBeat)); }
      if (s.z > 0.001) v8c += hyLava(vRest, uTime) * (s.z * 0.42);
      if (s.w > 0.001) { vec2 ce = v8cell(vRest * 1.9 + 1.3); float gap = 1.0 - smoothstep(0.0, 0.05 + 0.20 * s.w * uHyP.x, ce.x), fn = vnoise(vRest * 6.0 + vec3(0.0, -uTime * 2.2, uTime));
        col *= 1.0 - 0.7 * s.w; v8c += mix(uHyC, vec3(1.0, 0.95, 0.85), gap * gap * mix(0.45, 1.0, s2.x)) * (gap * s.w * (0.8 + 1.7 * fn + 1.2 * uBeat)); }
      if (s2.x > 0.001) col = mix(col, uHyC2 * (0.04 + 0.45 * kd * kd + 0.8 * rim) * uGain, s2.x * 0.8);
      if (s2.y > 0.001) col *= 1.0 - 0.6 * s2.y;
      v8c += mix(uHyC, vec3(1.0), 0.6) * (hb * 1.5);
    }
    col = col * (1.0 - dmgS) + v8c * (1.0 - dmgS);
    // no edge: the surface is gone before the outline, and at grazing angles
    if (uEnamel > 0.0) {
      vec3 under = vec3(0.0); float dusk = 1.0; if (uSeatCut.w > 0.0) { vec3 vn = crownVein(vRest, mod(uTime, 300.0), uBeat) * max(smoothstep(0.30, 0.42, vRest.y), smoothstep(0.72, 0.86, abs(vRest.x))) * (1.0 - clamp(vMask.y, 0.0, 1.0));
#ifdef RV_MAT
      { float sv = (crownPolar(vRest).y - 0.55) / 0.62 + 90.0 * max(length(fwidth(vRest)) - 0.0022, 0.0); vn.xy *= mix(1.0, smoothstep(2.05, 1.20, sv), uMatK.x); }      // they thin out and sink into the glass; where a vein would be thinner than a dot it is gone, instead of breaking into a dotted line
#endif
      dusk = 1.0 - 0.62 * vn.z; under = vec3(0.50, 0.085, 0.016) * vn.x + (vec3(1.0, 0.22, 0.045) + vec3(1.0, 0.70, 0.36) * vn.x) * vn.y * 2.4 + vec3(1.0, 0.13, 0.022) * exp(lip * 15.0) * (0.16 + 0.26 * uBeat + 0.10 * uBass); }      // (the last part: the brain's light spills over the broken edge)
      vec3 paint = vec3(0.0), body = vec3(0.0);
#ifdef RV_MAT
      bool core = uBody > 0.02;      // (which mask's maps are on: Core's from here on, Classic's paint is as good as gone by then)
      if (uGain > 0.001 && (core || uMatK.x < 0.999)) paint = enamelOf(N, V, vRest, SH);
      if (uBody > 0.0 && (!core || uMatK.x < 0.999)) body = chromeOf(N, V); if (uMatK.x > 0.001 && (core || uGain > 0.001)) { vec3 lit = headMat(core, vRest, N, V); if (core) body = mix(body, lit, uMatK.x); else paint = mix(paint, lit, uMatK.x); }
      under *= mix(1.0, 0.62 * gPlain, uMatK.x);
#else
      paint = enamelOf(N, V, vRest, SH); if (uBody > 0.0) body = chromeOf(N, V);
#endif
      vec3 en = dusk * ((paint + under) * uEnamel * uGain + (uBody > 0.0 ? (body + under * 0.8) * uBody : vec3(0.0))) * (1.0 - clamp(uShatter * 1.6, 0.0, 1.0)) * (1.0 - clamp(hole * 1.4, 0.0, 1.0)) * (1.0 - dmgS) * (1.0 - 0.9 * uV8.y);
      if (uHyW.w > 0.0) { float hb2; vec4 s = mix(uHyA, uHyB, hyFront(vRest, hb2)); en *= 1.0 - 0.8 * clamp(max(s.z, s.w), 0.0, 1.0); }      // molten and shards bring their own surface
#ifdef RV_MAT
      float fl = uFlash.a * (1.0 - 0.75 * uMatK.x);      // a flash of the music lights enamel, it does not repaint it (a sung aah turned the whole face mauve-grey)
#else
      float fl = uFlash.a;
#endif
      en = mix(en, uFlash.rgb * dot(en, vec3(0.45, 0.35, 0.20)) * 1.9, fl);
      if (uSkull > 0.5) { o = vec4(en, 1.0); return; }
      float old = 1.0 - smoothstep(0.0, 0.11, vMask.w);
#ifdef RV_MAT
      old *= 1.0 - uMatK.x;      // (the old skin's rim light drew a line where the face runs into the head)
#endif
      o = vec4(en + scorch + col * (1.0 - clamp(hole * 1.4, 0.0, 1.0)) * old, 1.0); return;
    }
    o = vec4((col * (1.0 - clamp(hole * 1.4, 0.0, 1.0)) + scorch) * (1.0 - smoothstep(0.0, 0.11, vMask.w)) * smoothstep(0.05, 0.45, dot(N, V)), 1.0);
  }`;
  // missiles and comment streaks: plain points with a colour and a size, made on the CPU each frame (a few hundred)
  const FXP_VS = `#version 300 es
  precision highp float; in vec3 aPos; in vec4 aCol; uniform mat4 uViewProj; uniform float uPx; out vec4 vCol; out float vSoft;
  void main() { vec4 c = uViewProj * vec4(aPos, 1.0); gl_Position = c; gl_PointSize = max(aCol.a * uPx / c.w, 1.5); vCol = vec4(aCol.rgb, 1.0); vSoft = 0.0; }`;

  // ------------------------------------------------------------------------------------------------ the void behind
  const BG_FS = COMMON + `
  // V9 COLOURS: a house-crimson light of the backgrounds in the picked theme's light, as the Mask's own CRIM is (its red
  // amount times the theme's light). Exact under Crimson (CRIM is then the house crimson: the mix weight is 0); the forge's
  // lava and the summer sunset are scenery, not house crimson, and keep their own fire.
  vec3 crimAs(vec3 c) { return mix(c, c.r * CRIM, clamp(distance(CRIM, vec3(1.0, 0.045, 0.03)) * 6.0, 0.0, 1.0)); }
  in vec2 vUv; out vec4 o; uniform vec2 uHead; uniform float uAspect, uHeadR, uAway; uniform int uStyle; uniform vec4 uHole;
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // ---- round 4: four more backgrounds. Each is a scene in layers of depth; the slow drift of the lens (uCam) moves the
  // layers against each other (far ones with the lens, near ones against it), so they are rooms, not pictures.
  float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 x) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(x); x = x * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
  vec2 voro(vec2 x) {
    vec2 n = floor(x), f = fract(x); float f1 = 8.0, f2 = 8.0, id = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = vec2(h21(n + g), h21(n + g + 71.7)), rr = g + o - f; float d = dot(rr, rr); if (d < f1) { f2 = f1; f1 = d; id = h21(n + g + 13.1); } else if (d < f2) f2 = d; }
    return vec2(sqrt(f2) - sqrt(f1), id);
  }
  // FORGE: volcanic. A floor of cooling crust whose seams glow where the heat moves under it, running to a far edge of
  // fire; a black ridge against the glow with a stream of lava coming down it; smoke lit from below; embers rising at
  // three depths (the nearest out of focus, in front of him).
  vec3 bgForge(vec2 p, vec2 par) {
    float T = uTime, hz = -0.50; vec2 q = p - par; float y = q.y - hz, pulse = 0.70 + 0.50 * uBass + 0.22 * uBeat;
    const vec3 EMB = vec3(1.30, 0.17, 0.020), GOLD = vec3(1.45, 0.58, 0.10), HOT = vec3(1.75, 1.20, 0.60);
    vec3 col;
    if (y > 0.0) {
      vec2 gs = vec2(q.x + 0.26, y * 1.6);
      col = vec3(0.014, 0.004, 0.003) + EMB * (0.20 * exp(-y * 4.0) + 0.030 * exp(-y * 0.9) + 0.42 * exp(-dot(gs, gs) * 7.0)) * pulse;      // the sky over the fire, hottest where the crater is
      float sm = fbm(vec2(q.x * 1.7 + T * 0.012, y * 1.4 - T * 0.040)), sm2 = fbm(vec2(q.x * 3.1 - T * 0.018 + 7.0, y * 2.4 - T * 0.070 + 3.0));
      col += mix(EMB, GOLD, 0.25) * smoothstep(0.40, 0.72, sm) * 0.26 * exp(-y * 1.25) * pulse;       // smoke lit from below
      col *= 1.0 - 0.70 * smoothstep(0.40, 0.70, sm2) * smoothstep(0.0, 0.45, y);                     // darker billows in front of it
      // the ridge: black rock against the glow, nearer than the sky
      vec2 rq = p - par * 0.72; float rx = rq.x, ry = rq.y - hz;
      float rh = 0.050 + 0.26 * fbm(vec2(rx * 1.9 + 4.0, 2.0)) * smoothstep(-0.10, 0.50, abs(rx + 0.26)) + 0.035 * n2(vec2(rx * 13.0, 5.0));
      float rock = smoothstep(rh + 0.004, rh - 0.004, ry);
      vec3 rc = vec3(0.010, 0.0035, 0.0025) + EMB * 0.05 * exp(-ry * 9.0) * pulse;
      // a stream of lava down its right flank
      float lx = rx - 0.40 - 0.030 * sin(ry * 21.0 + 1.0) - 0.012 * sin(ry * 57.0), lw = 0.004 + 0.010 * (1.0 - ry / max(rh, 0.01));
      float flow = 0.55 + 0.45 * n2(vec2(3.0, ry * 26.0 + T * 1.6));
      rc += (HOT * exp(-lx * lx / (lw * lw)) * 1.3 * flow + EMB * exp(-abs(lx) * 34.0) * 0.30) * pulse;
      col = mix(col, rc, rock) + GOLD * exp(-abs(ry - rh) * 90.0) * 0.10 * exp(-gs.x * gs.x * 5.0) * pulse;      // its edge catches the crater
    } else {
      float d = -y, z = 1.0 / (d + 0.04);
      vec2 w = vec2(uCam.x * 0.30 + q.x * z * 1.15, z * 0.62);
      vec2 wq = w * 1.05 + 0.60 * vec2(fbm(w * 0.9), fbm(w * 0.9 + 7.3));
      vec2 v = voro(wq);
      float heat = smoothstep(0.40, 0.66, fbm(w * 0.42 + vec2(T * 0.03, -T * 0.06))) * pulse, fl2 = n2(wq * 3.0 + vec2(v.y * 9.0, T * 0.35));
      float wd = 0.012 + 0.085 * heat * (0.4 + 0.6 * fl2), seam = smoothstep(wd, wd * 0.25, v.x);
      vec3 lava = mix(EMB, GOLD, min(heat * (0.5 + 0.6 * fl2), 1.0)) * seam * (0.05 + 1.5 * heat) + HOT * smoothstep(wd * 0.35, 0.0, v.x) * heat * heat * (0.3 + 0.9 * fl2);
      vec3 crust = vec3(0.030, 0.008, 0.004) * (0.25 + 0.75 * fbm(wq * 3.5 + v.y * 20.0)) + EMB * 0.30 * heat * exp(-v.x * 7.0);      // the plates, lit from their seams
      col = mix(mix(EMB, GOLD, 0.3) * 0.45 * pulse, crust + lava, smoothstep(0.0, 0.10, d)) * (0.50 + 0.50 * exp(-d * 2.0));
    }
    col += GOLD * exp(-abs(y) * 60.0) * 0.40 * pulse;                                                  // the far edge of the floor, white-gold
    for (int l = 0; l < 3; l++) {
      float fl = float(l), sc = l == 0 ? 3.2 : l == 1 ? 6.5 : 13.0, kp = l == 0 ? -0.9 : l == 1 ? 0.25 : 0.7;
      vec2 g = (p - par * kp) * sc + vec2(fl * 3.7 + 0.25 * sin(T * 0.31 + fl * 2.0), -T * (0.050 + 0.016 * fl) * sc); vec2 cell = floor(g), f = fract(g);
      float rnd = h21(cell + fl * 31.0);
      if (rnd > 0.55) {
        vec2 c = vec2(0.25 + 0.5 * h21(cell + 1.7) + 0.10 * sin(T * (0.9 + rnd) + rnd * 40.0), 0.25 + 0.5 * h21(cell + 4.1)); float dd = length(f - c), rad = l == 0 ? 0.085 : l == 1 ? 0.05 : 0.045;
        float life = smoothstep(-1.05, -0.45, p.y) * smoothstep(1.05, 0.1, p.y), fk = 0.55 + 0.45 * sin(T * (3.0 + 4.0 * rnd) + rnd * 90.0);
        float m = l == 0 ? smoothstep(rad, rad * 0.62, dd) * (0.6 + 0.4 * smoothstep(rad * 0.4, rad * 0.9, dd)) * 0.20 : exp(-dd * dd / (rad * rad * 0.10)) * (l == 1 ? 1.3 : 0.9);
        col += mix(GOLD, HOT, rnd) * m * life * fk * (0.55 + 0.9 * uBass);
      }
    }
    return col;
  }
  // NEBULA: deep space. A crimson cloud with gold-white cores and dark lanes of dust lies across the frame, stars at
  // three depths (the big ones with spikes), and the lit limb of a dark world low in the picture, much nearer.
  vec3 bgNebula(vec2 p, vec2 par) {
    float T = uTime; vec2 q = p - par * 0.92;
    vec3 CR = crimAs(vec3(0.95, 0.045, 0.030)), EM = crimAs(vec3(1.25, 0.22, 0.04)); const vec3 GO = vec3(1.35, 0.78, 0.26), WH = vec3(1.40, 1.20, 0.95);
    vec2 a = q * 1.25 + vec2(T * 0.006, -T * 0.004);
    vec2 wv = vec2(fbm(a * 1.3 + vec2(0.0, T * 0.010)), fbm(a * 1.3 + vec2(5.2, 1.3 - T * 0.008)));
    float d1 = fbm(a * 1.7 + 2.4 * wv), d2 = fbm(a * 3.6 - 1.7 * wv + 9.0), fil = 1.0 - abs(2.0 * fbm(a * 2.6 + 1.6 * wv + 3.0) - 1.0);
    float bc = dot(q - vec2(0.0, 0.10), vec2(0.588, 0.809)), band = exp(-bc * bc * 2.4), dd1 = d1 * (0.50 + 0.80 * band);
    float dens = smoothstep(0.30, 0.74, dd1), dust = smoothstep(0.42, 0.62, d2), core = smoothstep(0.62, 0.84, dd1 * (0.80 + 0.35 * fil));
    vec3 col = CR * 0.05 * dens + mix(CR, EM, fil * fil) * dens * dens * 0.32 * (0.20 + 1.1 * fil * fil * fil);
    col += mix(mix(EM, GO, core), WH, core * core * core * 0.35) * core * (0.30 + 0.70 * fil) * 0.36 * (0.8 + 0.5 * uBass);
    col *= 1.0 - 0.88 * dust * smoothstep(0.1, 0.6, dens);
    for (int l = 0; l < 3; l++) {
      float fl = float(l), sc = l == 0 ? 9.0 : l == 1 ? 17.0 : 30.0; vec2 g = (p - par * (0.80 + 0.08 * fl)) * sc + fl * 13.7; vec2 cell = floor(g), f = fract(g);
      float rnd = h21(cell + fl * 7.0);
      if (rnd > 0.60) {
        vec2 dd = (f - vec2(0.2 + 0.6 * h21(cell + 2.3), 0.2 + 0.6 * h21(cell + 6.1))) / sc; float d = length(dd), m = (rnd - 0.60) / 0.40, tw = 0.65 + 0.35 * sin(T * (0.7 + 2.0 * rnd) + rnd * 80.0);
        vec3 sc3 = mix(mix(WH, GO, step(0.5, fract(rnd * 17.0))), EM, step(0.85, fract(rnd * 29.0)));
        float pt = exp(-d * d * (l == 0 ? 60000.0 : 160000.0)) * (0.4 + 2.2 * m * m);
        float spike = l == 0 && m > 0.70 ? (exp(-abs(dd.x) * 700.0 - abs(dd.y) * 60.0) + exp(-abs(dd.y) * 700.0 - abs(dd.x) * 60.0)) * 0.5 : 0.0;
        col += sc3 * (pt + spike) * tw * (1.0 - 0.6 * dust * dens);
      }
    }
    vec2 pc = (p - par * 0.45) - vec2(0.34, -2.02); float pr = length(pc), R = 1.42, inside = smoothstep(R + 0.004, R - 0.004, pr);
    float lit = clamp(dot(pc / pr, vec2(-0.55, 0.835)), 0.0, 1.0);
    col *= 1.0 - inside;
    col += mix(EM, GO, lit * lit) * (exp(-max(pr - R, 0.0) * 70.0) * (1.0 - inside) + exp(-max(R - pr, 0.0) * 26.0) * inside) * (0.06 + 1.0 * lit * lit * lit) * (0.9 + 0.3 * uBass);
    return col;
  }
  // STUDIO: a black studio. A slot of white light where the wall meets the floor, two crimson tubes at the sides, a
  // blade of light overhead; the floor is liquid metal: it mirrors all of it, its swell breaks the mirror, every kick
  // sends rings out from under him, and his own light lies on it as a long smear.
  vec3 studioWall(vec2 s) {
    const vec3 CH = vec3(1.0, 0.96, 0.92);
    vec3 c = vec3(0.003, 0.0027, 0.0026) + CH * 0.010 * exp(-s.y * 2.6);
    c += CH * (exp(-s.y * 110.0) * 1.0 + exp(-s.y * 12.0) * 0.06) * (0.85 + 0.3 * uBass);
    for (int i = 0; i < 2; i++) {
      float dx = abs(s.x - (i == 0 ? -0.465 : 0.465)), on = smoothstep(0.02, 0.05, s.y) * smoothstep(1.22, 1.12, s.y);
      c += CRIM * (exp(-dx * dx / 0.00003) * 3.0 + exp(-dx * 30.0) * 0.26 + exp(-dx * 6.0) * 0.05) * on * (0.8 + 0.6 * uBeat);
    }
    vec2 b = vec2(s.x, s.y - 1.37); float bd = length(vec2(max(abs(b.x) - 0.33, 0.0), max(abs(b.y) - 0.004, 0.0)));
    c += CH * (smoothstep(0.006, 0.0, bd) * 2.2 + exp(-bd * 30.0) * 0.20 + exp(-bd * 6.0) * 0.016);
    return c;
  }
  vec3 bgStudio(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, hz = -0.50; vec2 q = p - par * vec2(0.5, 1.0); float y = q.y - hz;
    const vec3 CH = vec3(1.0, 0.96, 0.92);
    if (y >= 0.0) return studioWall(vec2(q.x, y));
    float d = -y, z = 1.0 / (d + 0.03);
    vec2 w = vec2(uCam.x * 0.3 + q.x * z, z);
    float sw = n2(w * vec2(1.3, 0.45) + vec2(T * 0.10, T * 0.22)) - 0.5 + 0.4 * (n2(w * vec2(3.4, 1.2) - vec2(T * 0.16, T * 0.30)) - 0.5);
    vec2 wc = vec2(uCam.x * 0.3 + (hd.x - par.x * 0.5) * 5.9, 5.9); float dr = length((w - wc) * vec2(1.0, 0.45)), rings = 0.0;
    for (int i = 0; i < 8; i++) { float age = uKick[i].x, x = dr - age * 3.2; rings += uKick[i].y * cos(x * 5.0) * exp(-x * x * 1.6) * exp(-age * 1.8); }
    float slope = sw * 0.9 + rings * 0.55;
    vec3 col = studioWall(vec2(q.x + slope * 0.045 * (0.3 + d), max(d * (1.0 + slope * 0.7), 0.0))) * mix(0.55, 0.92, exp(-d * 3.0));
    float sheen = max(0.0, slope + 0.25);
    col += CH * sheen * sheen * sheen * 0.055 * exp(-d * 1.5);                                              // the swell catches the blade overhead
    float mx = p.x - hd.x + slope * 0.09;
    col += (uKeyCol * 0.45 + uShade * 0.75) * exp(-mx * mx / (0.020 + 0.22 * d * d)) * exp(-d * 2.0) * 0.42 * (0.7 + 0.5 * uBass + 0.6 * abs(rings)) * (0.75 + 0.9 * slope);
    return col;
  }
  // STREET: a wet street at night, seen down its length. Neon bars and lamps on both sides run off to the vanishing
  // point, out of focus; the road mirrors them as long streaks broken by the rain; rain falls at two depths.
  vec3 streetLights(vec2 s) {
    vec3 c = vec3(0.0), LC = crimAs(vec3(1.30, 0.050, 0.035)); float T = uTime;
    for (int i = 0; i < 22; i++) {
      float fi = float(i), side = mod(fi, 2.0) < 0.5 ? -1.0 : 1.0, rn = h21(vec2(fi, 3.0)), rn2 = h21(vec2(fi, 9.0)), z = 0.95 + 0.24 * floor(fi * 0.5) + rn * 0.2;
      vec2 dd = s - vec2((side * (0.56 + 0.10 * rn2) - uCam.x * 0.25) / z, (mod(fi, 4.0) < 2.0 ? 0.12 + 1.0 * fract(rn2 * 5.3 + fi * 0.37) : 1.25 + 1.2 * fract(rn2 * 5.3 + fi * 0.37)) * 0.85 / z); float rb = 0.012 + 0.034 / z, tc = fract(rn * 7.3 + rn2 * 3.1);
      vec3 lc = tc < 0.45 ? LC : tc < 0.85 ? vec3(1.35, 0.50, 0.06) : vec3(1.20, 1.00, 0.75);
      float fk = 0.85 + 0.15 * sin(T * (1.0 + 3.0 * rn) + fi), m;
      if (rn > 0.50) { float dist = length(vec2(max(abs(dd.x) - 0.010 / z, 0.0), max(abs(dd.y) - (0.10 + 0.22 * rn2) / z, 0.0))); m = smoothstep(rb * 0.55, 0.0, dist) * 1.1 + exp(-dist * dist / (rb * rb * 2.0)) * 0.40 + exp(-dist * 9.0) * 0.06; fk *= 0.85 + 0.5 * uBeat; }
      else { float len = length(dd); m = smoothstep(rb, rb * 0.82, len) * (0.5 + 0.5 * smoothstep(rb * 0.45, rb, len)) * 0.55 + exp(-len * 11.0) * 0.05; }
      c += lc * m * fk;
    }
    return c;
  }
  // the walls of the street: where a line of sight meets them (how far down the street, how high up), blocks of
  // different heights against a dull red sky, and their lit windows
  vec3 streetFacade(vec2 s) {
    float side = s.x < 0.0 ? -1.0 : 1.0, z = 0.52 / (abs(s.x) + 1e-3), h = s.y * z, blk = floor(z * 0.9 + side * 3.3), top = 1.5 + 1.9 * h21(vec2(blk, side * 7.0 + 2.0));
    vec3 sky = crimAs(vec3(0.085, 0.012, 0.008)) * (0.45 + 0.55 * exp(-s.y * 1.2)) * (0.9 + 0.3 * uBass);
    if (h > top || z > 9.0) return sky;
    vec2 g = vec2(z * 9.0, h * 8.5), cell = floor(g), f = fract(g); float rn = h21(cell + side * 17.0 + blk);
    float win = smoothstep(0.16, 0.26, f.x) * smoothstep(0.84, 0.74, f.x) * smoothstep(0.20, 0.30, f.y) * smoothstep(0.80, 0.70, f.y) * step(0.70, rn) * smoothstep(1.05, 1.5, z);
    vec3 wc = fract(rn * 9.0) < 0.60 ? vec3(1.30, 0.50, 0.07) : fract(rn * 9.0) < 0.90 ? crimAs(vec3(1.25, 0.06, 0.04)) : vec3(1.25, 0.80, 0.40);
    return vec3(0.007, 0.0025, 0.002) + sky * 0.10 * exp(-(top - h) * 3.0) + wc * win * 0.20 * exp(-z * 0.14) * (0.75 + 0.25 * sin(uTime * 0.4 + rn * 40.0));
  }
  vec3 bgStreet(vec2 p, vec2 par) {
    float T = uTime, hz = -0.46; vec2 q = p - par; float y = q.y - hz;
    vec2 fq = vec2(q.x * 1.5, y);
    vec3 fog = (crimAs(vec3(1.10, 0.16, 0.05)) * exp(-dot(fq, fq) * 2.6) * 0.20 + vec3(0.014, 0.004, 0.004)) * (0.85 + 0.4 * uBass);
    vec3 col;
    if (y >= 0.0) col = fog + streetFacade(vec2(q.x, y)) + streetLights(vec2(q.x, y));
    else {
      float d = -y, z = 1.0 / (d + 0.03); vec2 w = vec2(uCam.x * 0.25 + q.x * z, z);
      float wet = smoothstep(0.38, 0.60, fbm(w * vec2(0.9, 0.35) + 4.0)), wob = (n2(w * vec2(5.0, 1.5) + vec2(0.0, T * 0.6)) - 0.5) * (0.010 + 0.016 * d);
      vec2 g = w * 2.6; vec2 cell = floor(g), f = fract(g); float rr = h21(cell + 5.0), ph = fract(T * (0.7 + 0.5 * rr) + rr * 9.0);
      float rd = length(f - vec2(0.3 + 0.4 * h21(cell + 1.1), 0.3 + 0.4 * rr)), rx = (rd - ph * 0.28) / 0.030, ring = exp(-rx * rx) * (1.0 - ph) * (1.0 - ph) * step(0.35, rr);
      wob += ring * 0.010;
      vec3 rf = streetLights(vec2(q.x + wob, d)) * 0.42 + streetLights(vec2(q.x + wob * 1.6, d * 1.9)) * 0.34 + streetLights(vec2(q.x + wob * 2.2, d * 3.3)) * 0.24 + streetFacade(vec2(q.x + wob * 1.6, d * 2.4)) * 0.55;
      col = (rf * 1.35 + fog) * mix(0.30, 1.0, wet) * mix(0.45, 1.0, exp(-d * 2.5)) + vec3(0.012, 0.005, 0.004) * (0.5 + n2(w * 9.0)) + (rf + fog * 0.5) * ring * 0.8;
    }
    float lum = dot(col, vec3(0.4, 0.4, 0.2));
    for (int l = 0; l < 2; l++) {
      vec2 a = p - par * (l == 0 ? -0.6 : 0.3); float sc = l == 0 ? 26.0 : 55.0, cx = (a.x + a.y * 0.10) * sc, id = floor(cx), fx = fract(cx) - 0.5, rn = h21(vec2(id, float(l) * 5.0 + 1.0));
      float ph = fract(a.y * (l == 0 ? 0.9 : 1.6) + T * (1.9 + 1.2 * rn) + rn * 17.0);
      col += vec3(1.0, 0.72, 0.55) * pow(ph, 22.0) * step(0.40, rn) * exp(-fx * fx * (l == 0 ? 110.0 : 160.0)) * (l == 0 ? 0.24 : 0.13) * (0.35 + 2.5 * lum);
    }
    return col;
  }
  void main() {
    vec2 p = vUv * 2.0 - 1.0; p.x *= uAspect; vec2 hd = vec2(uHead.x * uAspect, uHead.y); float r = length(p - hd);
    vec3 col = vec3(0.0);
    if (uStyle == 0) {
      // a breath of haze and one thin neon ring behind the head; every kick sends a second ring outward
      col += CRIM * (0.002 + 0.006 * uBass) * exp(-r * r * 2.2);
      float R0 = uHeadR * 1.50, x = (r - R0) / 0.0032;
      vec3 rc = CRIM;
      col += rc * (exp(-x * x) * (0.8 + 3.2 * uBeat + 0.8 * uBass) + exp(-abs(r - R0) * 40.0) * (0.015 + 0.05 * uBeat + 0.02 * uBass));
      for (int i = 0; i < 8; i++) { float age = uKick[i].x, rad = R0 + age * 0.95, w = 0.004 + age * 0.02, y = (r - rad) / w; col += rc * exp(-y * y) * uKick[i].y * exp(-age * 3.4) * 1.4; }
    } else if (uStyle == 1) {
      col += uShade * (0.0015 + 0.004 * uBass + 0.004 * uBeat + 0.02 * uFlash.a) * exp(-r * r * 1.6) * (1.0 - 0.75 * uViz);      // the breath of haze behind the face (a formation wants black behind it)
      col += uShade * uStreak * 0.06 * exp(-r * r * 1.4) * (1.0 - 0.6 * uViz);                 // a streak of taps: a glow round the face
      if (uBg == 1) {
        // SUMMER: the last minutes of a sunset over water. Depth in layers: the far sky (ember above, gold at the
        // horizon), a real sun half sunk beside the jaw (never behind the face) with its glow and slow rays, long clouds
        // lit from below that drift across it, the water with the sun's broken path of light coming toward the lens,
        // and warm motes of light drifting up in front of it all.
        float hz = -0.55, y = p.y - hz; vec2 sp = vec2(p.x - 0.33, y - 0.060); float sd = length(sp);
        vec3 sky = mix(vec3(1.05, 0.43, 0.085), vec3(0.40, 0.070, 0.020), smoothstep(0.0, 0.50, y));
        sky = mix(sky, vec3(0.070, 0.013, 0.008), smoothstep(0.30, 1.45, y));
        sky += vec3(1.30, 0.60, 0.15) * (exp(-sd * sd * 9.0) * 1.10 + exp(-sd * 2.6) * 0.34) * (1.0 + 0.12 * uBass);                 // the glow round the sun
        float ang = atan(sp.y, sp.x), rays = vnoise(vec3(ang * 4.0, uTime * 0.045, 1.0)) * vnoise(vec3(ang * 11.0 + 4.0, uTime * 0.07, 7.0));
        sky += vec3(1.25, 0.58, 0.16) * rays * exp(-sd * 1.7) * 0.75 * (0.8 + 0.5 * uBass);                                      // slow rays through the haze
        float cl = vnoise(vec3(p.x * 1.3 + uTime * 0.014, y * 10.0, 2.0)) * 0.62 + vnoise(vec3(p.x * 3.1 - uTime * 0.022, y * 26.0, 5.0)) * 0.38;
        float cloud = smoothstep(0.42, 0.82, cl) * smoothstep(0.015, 0.16, y) * smoothstep(1.25, 0.25, y);
        float under = smoothstep(0.42, 0.56, cl) * (1.0 - smoothstep(0.56, 0.78, cl));                                           // the lit lower edge of a cloud
        sky = mix(sky, sky * 0.50, cloud) + vec3(1.35, 0.60, 0.15) * under * exp(-sd * 2.0) * 0.38 * smoothstep(0.015, 0.16, y);
        float disc = smoothstep(0.118, 0.104, sd), haze = smoothstep(0.30, 0.62, vnoise(vec3(p.x * 2.0 + uTime * 0.02, y * 46.0, 9.0)));
        sky += mix(vec3(2.6, 0.95, 0.16), vec3(3.4, 2.3, 1.0), smoothstep(0.118, 0.0, sd)) * disc * (0.72 + 0.28 * haze) * 2.2;                                                      // the sun itself, cut by bands of haze
        if (y < 0.004) {
          // the water: the sky's colour sinking into the dark, and the sun's path of light, broken by the swell
          float d = -y, wx = sp.x / (0.085 + d * 0.50), path = exp(-wx * wx);
          vec3 w = mix(vec3(0.46, 0.135, 0.030), vec3(0.022, 0.006, 0.005), smoothstep(0.0, 0.45, d));
          float pv = 1.0 / (d + 0.05), rip = 0.62 * vnoise(vec3(p.x * pv * 2.2, pv * 5.0 + uTime * 0.9, uTime * 0.30)) + 0.38 * vnoise(vec3(p.x * pv * 6.0 + 3.0, pv * 13.0 + uTime * 1.6, uTime * 0.5));
          w += vec3(1.55, 0.80, 0.24) * path * (0.10 + 1.6 * smoothstep(0.50, 0.72, rip)) * exp(-d * 2.2) * smoothstep(0.50, 0.22, d) * (0.9 + 0.5 * uHigh);
          float rip3 = vnoise(vec3(p.x * pv * 15.0 + 9.0, pv * 34.0 + uTime * 2.6, uTime * 0.8)), fine = smoothstep(0.10, 0.42, d);      // fine ripples: only near the lens, where the swell is large enough to carry them
          w += (vec3(1.55, 0.80, 0.24) * path * 1.3 + vec3(0.95, 0.34, 0.07) * 0.16) * smoothstep(0.60, 0.82, rip3) * (0.35 + 0.65 * rip) * fine * exp(-d * 1.6);
          w *= 1.0 - 0.30 * fine * smoothstep(0.42, 0.20, rip3);                                                                         // and the dark backs of them
          float rip2 = vnoise(vec3(p.x * pv * 3.0 + 5.0, pv * 7.0 + uTime * 0.7, 4.0));
          w += vec3(0.95, 0.34, 0.07) * 0.20 * smoothstep(0.60, 0.80, rip2) * exp(-d * 3.0) * smoothstep(0.42, 0.12, d);                                     // the sky caught on the swell, away from the sun
          sky = mix(sky, w, smoothstep(0.004, -0.004, y));
        }
        sky += vec3(1.25, 0.60, 0.16) * exp(-abs(y) * 70.0) * 0.32 * exp(-sp.x * sp.x * 1.4);                                    // the line of the horizon, hot under the sun
        for (int l = 0; l < 3; l++) {
          // motes of light, three depths: large soft discs with a brighter edge near the lens, sparks far away
          float fl = float(l), sc = l == 0 ? 2.6 : l == 1 ? 4.6 : 11.0; vec2 g = p * sc + vec2(fl * 3.7 + uTime * 0.025 + 0.15 * sin(uTime * 0.11 + fl), -uTime * (0.035 + 0.022 * fl)); vec2 cell = floor(g), f = fract(g);
          float rnd = h21(cell + fl * 31.0);
          if (rnd > (l == 2 ? 0.40 : 0.34)) {
            float d = length(f - vec2(0.3 + 0.4 * h21(cell + 1.7), 0.3 + 0.4 * h21(cell + 4.1))), rad = l == 2 ? 0.045 : 0.10 + 0.13 * rnd, tw = 0.55 + 0.45 * sin(uTime * (0.6 + rnd) + rnd * 30.0);
            float disc2 = smoothstep(rad, rad * 0.82, d) * (0.55 + 0.45 * smoothstep(rad * 0.55, rad * 0.95, d));
            sky += vec3(1.15, 0.58, 0.17) * disc2 * tw * (l == 2 ? 0.30 : 0.050 + 0.035 * fl) * (0.6 + 1.2 * exp(-sd * 2.0));
          }
        }
        vec2 fe = (p - hd) * vec2(1.30, 0.86);
        col += sky * (0.24 + 0.76 * max(smoothstep(0.20, 0.64, length(fe)), uAway)) * 0.36;      // darker straight behind the face, so the face reads
      } else if (uBg == 2) {
        // ICE: a frozen dark. Cold light from above, frost growing in from the edges, slow drifting crystals.
        float y = p.y;
        vec3 sky = mix(vec3(0.002, 0.008, 0.016), vec3(0.012, 0.06, 0.10), smoothstep(-1.0, 1.1, y));
        sky += vec3(0.25, 0.85, 1.0) * 0.20 * exp(-pow((y - 0.78 - 0.10 * sin(p.x * 2.3 + uTime * 0.12)) * 3.2, 2.0)) * (0.6 + 0.4 * vnoise(vec3(p.x * 2.0 + uTime * 0.05, y * 3.0, uTime * 0.04))) * (0.8 + 0.5 * uBass);
        vec3 q = vec3(p * 5.5, 0.4); vec3 n0 = floor(q), f0 = fract(q); float f1 = 8.0, f2 = 8.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 g = vec3(float(i), float(j), 0.0), o2 = hash3(n0 + g); vec2 rr = g.xy + o2.xy - f0.xy; float d = dot(rr, rr); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
        float frost = (1.0 - smoothstep(0.0, 0.06, sqrt(f2) - sqrt(f1))) * smoothstep(0.55, 1.25, length(p * vec2(1.25, 0.85)));
        sky += vec3(0.55, 0.90, 1.0) * frost * 0.10;
        for (int l = 0; l < 2; l++) {
          float sc = l == 0 ? 7.0 : 12.0; vec2 g = p * sc + vec2(sin(uTime * 0.2 + float(l)) * 0.3, uTime * (0.10 + 0.05 * float(l)) * sc * 0.3); vec2 cell = floor(g), f = fract(g);
          float rnd = h21(cell + float(l) * 17.0);
          if (rnd > 0.72) { vec2 dd = (f - vec2(0.25 + 0.5 * h21(cell + 2.3), 0.25 + 0.5 * h21(cell + 6.1))) / sc; float d = length(dd); sky += vec3(0.75, 0.95, 1.0) * (exp(-d * d * (l == 0 ? 30000.0 : 90000.0)) * 1.4 + exp(-abs(dd.x) * 900.0 - abs(dd.y) * 120.0) * 0.25) * (0.5 + 0.5 * sin(uTime * 2.0 + rnd * 50.0)); }
        }
        col += sky * (0.25 + 0.75 * max(smoothstep(0.30, 1.15, r), uAway)) * 0.8;
      } else if (uBg >= 3) {
        vec2 par = vec2(uCam.x, uCam.y + 0.5) * 0.416;                  // how far the drift of the lens moves what is infinitely far (in picture units)
        vec3 sc = uBg == 3 ? bgForge(p, par) : uBg == 4 ? bgNebula(p, par) : uBg == 5 ? bgStudio(p, par, hd) : bgStreet(p, par);
        if (uBgHue.w > 0.0) sc = mix(sc, uBgHue.xyz * dot(sc, vec3(0.45, 0.45, 0.10)) * 0.8, 0.94 * uBgHue.w);      // a green look keeps a green world
        vec2 fe = (p - hd) * vec2(1.30, 0.86);
        col += sc * mix(0.22 + 0.78 * max(smoothstep(0.20, 0.66, length(fe)), uAway), 0.30, uViz) * (uBg == 3 ? 0.55 : uBg == 4 ? 0.85 : uBg == 5 ? 0.70 : 0.75);      // darker straight behind the face, so the face reads
      }
      if (uRing.y > 0.0 && uRing.x < 2.0) {                           // a ring round the face: a follow, a share, a big gift
        float age = uRing.x, rad = uHeadR * 1.15 + 1.1 * (1.0 - exp(-age * 2.4)), wd = 0.005 + age * 0.012, y = (r - rad) / wd;
        col += uRingCol * (exp(-y * y) * 2.6 + exp(-abs(r - rad) * 22.0) * 0.10) * uRing.y * exp(-age * 2.2);
      }
    } else {
      // the glow of whatever is molten below, and embers rising out of it
      vec2 q = p - vec2(hd.x, -1.25);
      col += crimAs(vec3(1.0, 0.06, 0.03)) * (0.012 + 0.03 * uBass + 0.03 * uBeat) * exp(-dot(q * vec2(0.9, 1.5), q * vec2(0.9, 1.5)) * 1.1);
      col += CRIM * (0.002 + 0.005 * uBass) * exp(-r * r * 1.5);
      for (int l = 0; l < 2; l++) {
        float sc = l == 0 ? 9.0 : 15.0, sp = l == 0 ? 0.22 : 0.13;
        vec2 g = p * sc + vec2(float(l) * 7.3, -uTime * sp * sc); vec2 cell = floor(g), f = fract(g);
        float rnd = h21(cell + float(l) * 19.0);
        if (rnd > 0.80) {
          vec2 c = vec2(0.2 + 0.6 * h21(cell + 3.1) + 0.12 * sin(uTime * 1.3 + rnd * 40.0), 0.2 + 0.6 * h21(cell + 5.7));
          float d = length((f - c) / sc), life = smoothstep(-1.0, 0.1, -p.y) * smoothstep(1.0, -0.2, p.y);
          col += crimAs(vec3(2.4, 0.22, 0.08)) * exp(-d * d * (l == 0 ? 90000.0 : 200000.0)) * life * (0.5 + 0.5 * sin(uTime * 5.0 + rnd * 90.0)) * (0.5 + 1.2 * uBass);
        }
      }
    }
    // the black hole's dark: points only add light, so the scene itself goes black where the hole is (x, y, radius, how much)
    if (uHole.w > 0.0) col *= 1.0 - uHole.w * smoothstep(uHole.z * 1.03, uHole.z * 0.93, length(p - vec2(uHole.x * uAspect, uHole.y)));
    o = vec4(col, 1.0);
  }`;

  function create(G, core) {
    const gl = G.gl, M = core.mesh, nF = M.nFine;
    // DEC 9 HANDS v2: the hand lights (uHL*) are compiled into the face shaders and sent only on a page that has the hand powers
    // (js/v9/fx-hand-powers.js); without them the shader texts and the graphics calls are the old ones to the byte (off = no change)
    const HL_ON = !!root.VTHandPowersFx;
    const hlCut = (s) => (HL_ON ? s : s.replace(/\n  \/\/ DEC 9 HANDS v2 \(js[^\n]*\n[^\n]*\n  uniform vec4 uHL\[4\];[^\n]*/g, '').replace(/\n    for \(int i = 0; i < 4; i\+\+\) \{      \/\/ DEC 9 HANDS v2[\s\S]*?\n    \}(?=\n)/g, ''));
    const prog = (v, f) => G.program(hlCut(v), hlCut(f));
    const hlU = (q, X) => (HL_ON ? q.uv('uHL', 4, X ? X.pos : HL0).uv('uHLc', 3, X ? X.col : HLC0).u('uHLA', G.W / G.H) : q);
    const progs = { chrome: prog(FACE_VS, CHROME_FS), obsidian: prog(FACE_VS, OBS_FS), clay: prog(FACE_VS, CLAY_FS), occlude: prog(FACE_VS, OCCLUDE_FS) };
    progs.skin = prog(FACE_VS, SKIN_FS); if (root.RVMaterial) root.RVMaterial.on(G).twin(progs.skin, FACE_VS, SKIN_FS);
    const pEye = prog(EYE_VS, EYE_FS), pMouth = prog(MOUTH_VS, MOUTH_FS), pPart = prog(PART_VS, PART_FS), pPart2 = prog(PART2_VS, PART_FS), pFx = prog(FXP_VS, PART_FS), pBg = prog(G.FS_TRI, BG_FS);
    // ---- the face mesh
    const bPos = G.buffer(core.pos, true), bNrm = G.buffer(core.nrm, true), bAct = G.buffer(core.act, true), bRest = G.buffer(M.rest);
    const mask4 = new Float32Array(nF * 4), mask2 = new Float32Array(nF * 2);
    for (let i = 0; i < nF; i++) { mask4[i * 4] = M.mask.lip[i]; mask4[i * 4 + 1] = M.mask.lid[i]; mask4[i * 4 + 2] = M.mask.brow[i]; mask4[i * 4 + 3] = M.mask.rim[i]; mask2[i * 2] = M.mask.lipIn[i]; mask2[i * 2 + 1] = M.mask.feature[i]; }
    const bMask = G.buffer(mask4), bMask2 = G.buffer(mask2);
    const FUV = root.RVMaterial && root.VTMaskV9 && root.VTFaceCanonical ? root.VTMaskV9.fineUV(M, root.VTFaceCanonical.UV) : null, bUv = FUV && G.buffer(root.RVMaterial.withEdge(FUV, M.rest, M.mask.rim)), bTan = FUV && G.buffer(root.RVMaterial.tangents(M.rest, M.restN, FUV, M.index));      // where each point lies on the maps
    const ibo = gl.createBuffer();
    const faceVao = {};
    for (const k in progs) {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      G.attrib(progs[k], 'aPos', bPos, 3); G.attrib(progs[k], 'aNrm', bNrm, 3); G.attrib(progs[k], 'aRest', bRest, 3); G.attrib(progs[k], 'aMask', bMask, 4); G.attrib(progs[k], 'aMask2', bMask2, 2); G.attrib(progs[k], 'aAct', bAct, 1); if (FUV && k === 'skin') { G.attrib({ a: () => 6 }, '', bUv, 3); G.attrib({ a: () => 7 }, '', bTan, 3); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      if (!faceVao._filled) { gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, M.index, gl.STATIC_DRAW); faceVao._filled = true; }
      faceVao[k] = vao;
    }
    // ---- the back of the head: the cranium the points' head and Reactiv Core have too, a little inside them (skin program)
    const SKULL = { c: [0, 0.12, -0.92], r: [1.10 * 0.985, 1.42 * 0.985, 1.26 * 0.985] }, skull = (() => {
      const p = [], n = [], ix = [], A = 40, B = 24;
      for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const a = j / B * Math.PI, b = i / A * Math.PI * 2, u = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], hy = Math.min(1, Math.max(0, (SKULL.c[1] + u[1] * SKULL.r[1] - 0.66) / 0.24)), flat = u[2] > 0 ? 0.42 + 0.58 * hy * hy * (3 - 2 * hy) : 1, r = [SKULL.r[0], SKULL.r[1], SKULL.r[2] * flat], m = u.map((x, k) => x / r[k]), l = Math.hypot(...m); p.push(...u.map((x, k) => SKULL.c[k] + x * r[k])); /* flat behind the face: the round skull came out through the eye sockets and drew a hard dark wedge under each eye */ n.push(...m.map((x) => x / l)); }
      for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
      const own = root.RVMaterial && root.RVMaterial.backOfHead(SKULL, M.rest, M.mask.rim); if (own) { p.length = 0; n.length = 0; ix.length = 0; for (const x of own.p) p.push(x); for (const x of own.n) n.push(x); for (const x of own.ix) ix.push(x); }      // the one that meets his own face
      const vao = gl.createVertexArray(), bp = G.buffer(new Float32Array(p)); gl.bindVertexArray(vao);
      G.attrib(progs.skin, 'aPos', bp, 3); G.attrib(progs.skin, 'aRest', bp, 3); G.attrib(progs.skin, 'aNrm', G.buffer(new Float32Array(n)), 3);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null);
      return { vao, n: ix.length };
    })();
    // ---- an eyeball
    const sv = [], si = [], SEG = 28, RINGS = 18;
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SEG; i++) { const a = j / RINGS * Math.PI, b = i / SEG * 2 * Math.PI; sv.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); }
    for (let j = 0; j < RINGS; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + SEG + 1; si.push(a, a + 1, b, b, a + 1, b + 1); }
    const eyeVao = gl.createVertexArray(); gl.bindVertexArray(eyeVao);
    G.attrib(pEye, 'aPos', G.buffer(new Float32Array(sv)), 3);
    const eyeIbo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eyeIbo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(si), gl.STATIC_DRAW);
    // ---- the inside of the mouth: the lip line, a smaller ring behind it, a point behind that
    const NR = core.mouth.ring.length / 3, mouthPos = new Float32Array((NR * 2 + 1) * 3), mouthDepth = new Float32Array(NR * 2 + 1), mi = [];
    for (let k = 0; k < NR; k++) { mouthDepth[k] = 0; mouthDepth[NR + k] = 0.75; const k1 = (k + 1) % NR; mi.push(k, k1, NR + k, k1, NR + k1, NR + k, NR + k, NR + k1, NR * 2); }
    mouthDepth[NR * 2] = 1;
    const bMouth = G.buffer(mouthPos, true);
    const mouthVao = gl.createVertexArray(); gl.bindVertexArray(mouthVao);
    G.attrib(pMouth, 'aPos', bMouth, 3); G.attrib(pMouth, 'aDepth', G.buffer(mouthDepth), 1);
    const mouthIbo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mouthIbo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mi), gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    // ---- particles (built on first use)
    let part = null, hfxErr = null;
    function buildParticles(count = 150000) {
      // a fixed random series: the same particles every run
      let seed = 1234567;
      const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const ix = M.index, nT = ix.length / 3, cum = new Float64Array(nT), R = M.rest, feat = M.mask.feature, rimM = M.mask.rim, lipIn = M.mask.lipIn, lid = M.mask.lid;
      let total = 0;
      for (let t = 0; t < nT; t++) {
        const a = ix[t * 3], b = ix[t * 3 + 1], c = ix[t * 3 + 2];
        const ux = R[b * 3] - R[a * 3], uy = R[b * 3 + 1] - R[a * 3 + 1], uz = R[b * 3 + 2] - R[a * 3 + 2], vx = R[c * 3] - R[a * 3], vy = R[c * 3 + 1] - R[a * 3 + 1], vz = R[c * 3 + 2] - R[a * 3 + 2];
        const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        const f = (feat[a] + feat[b] + feat[c]) / 3, rm = (rimM[a] + rimM[b] + rimM[c]) / 3, edge = Math.max(lipIn[a], lipIn[b], lipIn[c], lid[a], lid[b], lid[c]);
        total += area * (1.0 + 2.0 * f + 2.5 * Math.pow(edge, 3)) * (1 - 0.55 * rm);
        cum[t] = total;
      }
      const aTri = new Float32Array(count * 3), aBary = new Float32Array(count * 2), aRnd = new Float32Array(count * 4), aRest = new Float32Array(count * 3), aFeat = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const u = rnd() * total; let lo = 0, hi = nT - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < u) lo = mid + 1; else hi = mid; }
        const a = ix[lo * 3], b = ix[lo * 3 + 1], c = ix[lo * 3 + 2];
        let b0 = rnd(), b1 = rnd(); if (b0 + b1 > 1) { b0 = 1 - b0; b1 = 1 - b1; }
        const b2 = 1 - b0 - b1;
        aTri.set([a, b, c], i * 3); aBary.set([b0, b1], i * 2); aRnd.set([rnd(), rnd(), rnd(), rnd()], i * 4);
        for (let k = 0; k < 3; k++) aRest[i * 3 + k] = R[a * 3 + k] * b0 + R[b * 3 + k] * b1 + R[c * 3 + k] * b2;
        aFeat[i] = feat[a] * b0 + feat[b] * b1 + feat[c] * b2;
      }
      const mk = (n, tri, bary, rn, rest, ft) => {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        G.attrib(pPart, 'aTri', G.buffer(tri), 3); G.attrib(pPart, 'aBary', G.buffer(bary), 2); G.attrib(pPart, 'aRnd', G.buffer(rn), 4); G.attrib(pPart, 'aRest', G.buffer(rest), 3); G.attrib(pPart, 'aFeat', G.buffer(ft), 1);
        return { vao, n };
      };
      const face = mk(count, aTri, aBary, aRnd, aRest, aFeat);
      // one eye: an iris ring (dense, bright), a faint ball round it
      const NE = 2600, eR = new Float32Array(NE * 3), eRnd = new Float32Array(NE * 4);
      for (let i = 0; i < NE; i++) {
        const kind = rnd();
        let a, f;
        if (kind < 0.62) { const e = Math.pow(rnd(), 0.55); a = 0.21 + 0.29 * e; f = 0.35 + 0.65 * e * e; if (rnd() < 0.22) { a = 0.20 + rnd() * 0.02; f = 0.9; } }     // iris, heavier toward its outer ring, and the pupil's edge
        else { a = 0.52 + rnd() * 0.75; f = 0.05; }                                                              // the ball
        eR.set([a, rnd() * Math.PI * 2, f], i * 3); eRnd.set([rnd(), rnd(), rnd(), rnd()], i * 4);
      }
      const eye = mk(NE, new Float32Array(NE * 3), new Float32Array(NE * 2), eRnd, eR, new Float32Array(NE));
      const ND = 2200, dR = new Float32Array(ND * 3), dRnd = new Float32Array(ND * 4);
      for (let i = 0; i < ND; i++) { dR.set([(rnd() - 0.5) * 9, (rnd() - 0.5) * 10, -6 + rnd() * 14], i * 3); dRnd.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
      const dust = mk(ND, new Float32Array(ND * 3), new Float32Array(ND * 2), dRnd, dR, new Float32Array(ND));
      const rows = Math.ceil(nF / 128), posTex = G.dataTex(128, rows), nrmTex = G.dataTex(128, rows);
      part = { face, eye, dust, posTex, nrmTex, posData: new Float32Array(128 * rows * 4), nrmData: new Float32Array(128 * rows * 4) };
      gl.bindVertexArray(null);
    }

    // ---- second-round particles: one set per variant
    const V2 = {
      // refined: more, finer points; a silver key light; restrained bursts
      particlesA: { count: 64000, tail: 9000, px: 0.0235, key: 1.45, amb: 0.16, rim: 1.00, line: 2.0, lineWhite: 0.85, burst: 0.80, kick: 0.030, wave: 0.7, sparkle: 1.0, skin: 0.060, bloom: 0.36, dof: 0.0026 },
      // bolder: fewer, larger points; more crimson, hotter lines, bigger bursts and breaths
      particlesB: { count: 30000, tail: 6000, px: 0.0400, key: 0.85, amb: 0.26, rim: 2.30, line: 2.4, lineWhite: 0.45, burst: 1.50, kick: 0.060, wave: 1.8, sparkle: 1.8, skin: 0.105, bloom: 0.55, dof: 0.0040 },
    };
    // round 3: Bolder as the base for the colour system, the particle eyes and the gift / chat effects
    V2.particlesC = { ...V2.particlesB, line: 1.7, lineWhite: 0.22 };      // brows of gold, not burnt out to white
    const part2 = {};
    const FXMAX = 24000, fxData = new Float32Array(FXMAX * 7), fxBuf = G.buffer(fxData, true), fxVao = gl.createVertexArray();
    gl.bindVertexArray(fxVao); G.attrib(pFx, 'aPos', fxBuf, 3, { stride: 28, offset: 0 }); G.attrib(pFx, 'aCol', fxBuf, 4, { stride: 28, offset: 12 }); gl.bindVertexArray(null);
    function buildParticles2(name) {
      const cfg = V2[name];
      let seed = 987654 + cfg.count;
      const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const ix = M.index, nT = ix.length / 3, R = M.rest, K = M.mask;
      const sample = (count, weight) => {
        const cum = new Float64Array(nT); let total = 0;
        for (let t = 0; t < nT; t++) {
          const a = ix[t * 3], b = ix[t * 3 + 1], c = ix[t * 3 + 2];
          const ux = R[b * 3] - R[a * 3], uy = R[b * 3 + 1] - R[a * 3 + 1], uz = R[b * 3 + 2] - R[a * 3 + 2], vx = R[c * 3] - R[a * 3], vy = R[c * 3 + 1] - R[a * 3 + 1], vz = R[c * 3 + 2] - R[a * 3 + 2];
          total += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * weight(a, b, c); cum[t] = total;
        }
        const aTri = new Float32Array(count * 3), aBary = new Float32Array(count * 3), aRnd = new Float32Array(count * 4), aRest = new Float32Array(count * 3), aFeat = new Float32Array(count), aM = new Float32Array(count * 4);
        for (let i = 0; i < count; i++) {
          const u = rnd() * total; let lo = 0, hi = nT - 1;
          while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < u) lo = mid + 1; else hi = mid; }
          const a = ix[lo * 3], b = ix[lo * 3 + 1], c = ix[lo * 3 + 2];
          let b0 = rnd(), b1 = rnd(); if (b0 + b1 > 1) { b0 = 1 - b0; b1 = 1 - b1; }
          const b2 = 1 - b0 - b1, mix = (arr) => arr[a] * b0 + arr[b] * b1 + arr[c] * b2;
          aTri.set([a, b, c], i * 3); aBary.set([b0, b1, mix(K.rim)], i * 3); aRnd.set([rnd(), rnd(), rnd(), rnd()], i * 4);
          for (let k = 0; k < 3; k++) aRest[i * 3 + k] = R[a * 3 + k] * b0 + R[b * 3 + k] * b1 + R[c * 3 + k] * b2;
          aFeat[i] = mix(K.feature); aM.set([mix(K.lipIn), mix(K.lid), mix(K.brow), mix(K.struct)], i * 4);
        }
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        G.attrib(pPart2, 'aTri', G.buffer(aTri), 3); G.attrib(pPart2, 'aBary', G.buffer(aBary), 3); G.attrib(pPart2, 'aRnd', G.buffer(aRnd), 4); G.attrib(pPart2, 'aRest', G.buffer(aRest), 3); G.attrib(pPart2, 'aFeat', G.buffer(aFeat), 1); G.attrib(pPart2, 'aM', G.buffer(aM), 4);
        return { vao, n: count };
      };
      const mx = (arr, a, b, c) => Math.max(arr[a], arr[b], arr[c]), av = (arr, a, b, c) => (arr[a] + arr[b] + arr[c]) / 3;
      // flat skin least, bones more, features more again, the three line features far above that; the outline thins out
      const face = sample(cfg.count, (a, b, c) => (0.55 + 1.6 * av(K.struct, a, b, c) + 2.0 * av(K.feature, a, b, c) + 7.0 * Math.pow(mx(K.lipIn, a, b, c), 3) + 5.0 * Math.pow(mx(K.lid, a, b, c), 3) + 4.0 * Math.pow(av(K.brow, a, b, c), 4)) * (1 - 0.7 * av(K.rim, a, b, c)));
      const tail = sample(cfg.tail, (a, b, c) => Math.pow(av(K.rim, a, b, c), 1.5));
      // two eyes to choose from, both made of points on the eyeball (angle from the gaze, angle round it, brightness; aM.x = how white)
      const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 0.58;
      const eyeSet = (kind) => {
        const NE = kind === 1 ? 2200 : 1700, eR = new Float32Array(NE * 3), eM = new Float32Array(NE * 4), eRnd = new Float32Array(NE * 4);
        for (let i = 0; i < NE; i++) {
          const u = rnd(); let a, ph = rnd() * Math.PI * 2, f, wh;
          if (kind === 1) {
            // A, "iris": fine radial fibres of points round an empty pupil, brightest in the middle of the ring, a small catch-light
            // (bold on purpose: 26 thick fibres, a ring at the rim, a clean dark pupil, a catch-light big enough to see on a phone)
            if (u < 0.52) { const e = Math.pow(rnd(), 0.7); a = 0.215 + 0.25 * e; ph = Math.floor(rnd() * 26) / 26 * Math.PI * 2 + gauss() * 0.045; f = 0.75 + 0.9 * Math.exp(-Math.pow((e - 0.45) / 0.4, 2)); wh = 0.12 + 0.45 * Math.pow(1 - e, 2); }
            else if (u < 0.70) { a = 0.465 + gauss() * 0.012; f = 1.25; wh = 0.05; }                 // the rim of the iris
            else if (u < 0.80) { a = 0.205 + Math.abs(gauss()) * 0.012; f = 1.5; wh = 0.75; }         // the edge of the pupil, bright
            else if (u < 0.90) { const q = Math.sqrt(rnd()) * 0.085, th = rnd() * Math.PI * 2, cx = 0.27 * Math.cos(2.25), cy = 0.27 * Math.sin(2.25), x = cx + q * Math.cos(th), y = cy + q * Math.sin(th); a = Math.hypot(x, y); ph = Math.atan2(y, x); f = 3.0; wh = 1; }     // the catch-light
            else { a = 0.50 + rnd() * 0.80; f = 0.10; wh = 0; }
          } else {
            // B, "star": no iris at all: a small hot core of points where he looks, a soft halo round it
            if (u < 0.50) { a = Math.abs(gauss()) * 0.11; f = 1.9 * Math.exp(-Math.pow(a / 0.15, 2)) + 0.3; wh = 0.9; }
            else if (u < 0.85) { const e = rnd(); a = 0.12 + 0.36 * e * e; f = 0.60 * (1 - e) + 0.10; wh = 0.15; }
            else { a = 0.50 + rnd() * 0.80; f = 0.09; wh = 0; }
          }
          eR.set([a, ph, f], i * 3); eM[i * 4] = wh; eRnd.set([rnd(), rnd(), rnd(), rnd()], i * 4);
        }
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        G.attrib(pPart2, 'aRnd', G.buffer(eRnd), 4); G.attrib(pPart2, 'aRest', G.buffer(eR), 3); G.attrib(pPart2, 'aM', G.buffer(eM), 4);
        return { vao, n: NE };
      };
      const eyes = { 1: eyeSet(1), 2: eyeSet(2) };
      const ND = 900, dR = new Float32Array(ND * 3), dRnd = new Float32Array(ND * 4);
      for (let i = 0; i < ND; i++) { dR.set([(rnd() - 0.5) * 9, (rnd() - 0.5) * 10, -6 + rnd() * 12], i * 3); dRnd.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
      const dv = gl.createVertexArray(); gl.bindVertexArray(dv);
      G.attrib(pPart2, 'aRnd', G.buffer(dRnd), 4); G.attrib(pPart2, 'aRest', G.buffer(dR), 3);
      const rows = Math.ceil(nF / 128);
      part2[name] = { face, tail, eyes, dust: { vao: dv, n: ND }, posTex: G.dataTex(128, rows), nrmTex: G.dataTex(128, rows), posData: new Float32Array(128 * rows * 4), nrmData: new Float32Array(128 * rows * 4) };
      gl.bindVertexArray(null);
    }

    // ---- HEAD options (V4-MASK.md, "Head options"): point sets fixed in head space round the face, so it reads as a head
    // made of particles and not a front mask. Units: his eye distance = 1; eyes at y = 0; +z toward the camera.
    const HL0 = new Float32Array(16), HLC0 = new Float32Array(12);      // DEC 9 HANDS v2: no hand lights
    const HEADS = { none: [], head: ['skull'], hair: ['skull', 'hair'], horns: ['skull', 'horns'], flames: ['skull', 'flames'], demon: ['skull', 'horns', 'embers'] };
    const headSets = {};
    function buildHeadSet(kind) {
      let seed = 4242 + kind.length * 977;
      const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const pos = [], nrm = [], ft = [], pm = [], bar = [];
      const add = (p, n, f, part, u = 0, v = 0, w = 1) => { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); ft.push(f); pm.push(part, 0, 0, 0); bar.push(u, v, w); };
      const inFace = (x, y) => { const ex = x / 1.02, ey = (y + 0.42) / 1.42; return ex * ex + ey * ey < 1; };      // the face oval, as an ellipse (centre (0, -0.42), half-axes 1.02 x 1.42)
      const C = [0, 0.12, -0.92], RX = 1.10, RY = 1.42, RZ = 1.26;        // the cranium: an ellipsoid behind the face
      const onSkull = (th, ph) => { const sx = Math.sin(ph) * Math.cos(th), sy = Math.cos(ph), sz = Math.sin(ph) * Math.sin(th); const p = [C[0] + RX * sx, C[1] + RY * sy, C[2] + RZ * sz], n = [sx / RX, sy / RY, sz / RZ], l = Math.hypot(n[0], n[1], n[2]); return [p, [n[0] / l, n[1] / l, n[2] / l]]; };
      if (kind === 'skull') {
        for (let i = 0; i < 15000; i++) {
          const [p, n] = onSkull(rnd() * Math.PI * 2, Math.acos(1 - 2 * rnd()));
          if (p[2] > -0.42 && inFace(p[0], p[1])) continue;                // the face is there
          if (p[1] < -0.95) continue;                                      // below: the neck takes over
          add(p, n, 0.35 + 0.5 * rnd(), 0);
        }
        for (let i = 0; i < 2200; i++) {                                     // the neck: a column that fades out downward
          const a = rnd() * Math.PI * 2, y = -0.85 - Math.pow(rnd(), 1.8) * 1.25, r = 0.50 + 0.16 * Math.pow(Math.max(0, -1.35 - y), 1.5);
          add([Math.cos(a) * r, y, -0.62 + Math.sin(a) * r * 0.92], [Math.cos(a), 0, Math.sin(a)], (0.3 + 0.4 * rnd()) * Math.pow(Math.max(0, 1 - (-0.85 - y) / 1.25), 1.5), 0);
        }
        for (const side of [-1, 1]) for (let i = 0; i < 700; i++) {         // the ears: a rim, an inner fold
          const a = rnd() * Math.PI * 2, inner = rnd() < 0.35 ? 0.55 : 1, w = (rnd() - 0.5) * 0.03;
          add([side * (1.10 + 0.07 * Math.abs(Math.sin(a)) * inner + w), -0.02 + 0.33 * Math.sin(a) * inner, -0.78 + 0.17 * Math.cos(a) * inner - 0.05 * inner], [side * 0.9, 0, 0.42], inner === 1 ? 0.95 : 0.5, 0);
        }
      } else if (kind === 'hair') {
        // strands: rooted on the scalp, combed back and down over the cranium to a bob at the jaw
        for (let sIdx = 0; sIdx < 2600; sIdx++) {
          let th = rnd() * Math.PI * 2, ph = Math.acos(1 - 1.25 * rnd());
          let [p, n] = onSkull(th, ph);
          if (p[2] > -0.30 && p[1] < 0.98) continue;                       // the hairline: above the forehead, behind the temples
          if (p[1] < -0.35) continue;
          const sheen = 0.25 + 0.75 * rnd(), len = 9 + Math.floor(rnd() * 12), lift = 0.05 + 0.07 * rnd();
          let q = p.slice();
          for (let k = 0; k < len; k++) {
            const u = k / 20;
            add([q[0] + n[0] * (lift + 0.10 * u), q[1] + n[1] * (lift + 0.10 * u), q[2] + n[2] * (lift + 0.10 * u)], n, sheen * (0.6 + 0.6 * Math.abs(Math.sin(k * 0.9 + sIdx))), 1, u);
            // comb: down and back along the surface
            let d = [0.25 * Math.sign(q[0] || 1) * (q[2] > -0.6 ? 1 : 0.2), -1, -0.55];
            const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; d = [d[0] - dn * n[0], d[1] - dn * n[1], d[2] - dn * n[2]];
            const dl = Math.hypot(d[0], d[1], d[2]) || 1; q = [q[0] + d[0] / dl * 0.085, q[1] + d[1] / dl * 0.085, q[2] + d[2] / dl * 0.085];
            if (q[1] > -0.85) {                                            // stay on the cranium; below it the hair hangs free
              const e = [(q[0] - C[0]) / RX, (q[1] - C[1]) / RY, (q[2] - C[2]) / RZ], el = Math.hypot(e[0], e[1], e[2]);
              q = [C[0] + RX * e[0] / el, C[1] + RY * e[1] / el, C[2] + RZ * e[2] / el]; n = [e[0] / el / RX, e[1] / el / RY, e[2] / el / RZ]; const nl = Math.hypot(n[0], n[1], n[2]); n = [n[0] / nl, n[1] / nl, n[2] / nl];
            }
            if (q[1] < -1.25) break;
          }
        }
      } else if (kind === 'horns') {
        // two horns from the upper forehead: out, up and back, then curling forward; ridged; thick at the root, a point at the tip
        for (const side of [-1, 1]) {
          const at = (u) => [side * (0.50 + 0.42 * u + 0.30 * u * u), 0.86 + 1.15 * u - 0.28 * u * u, 0.02 - 0.62 * u + 0.78 * u * u * u];
          for (let i = 0; i < 4200; i++) {
            const u = Math.pow(rnd(), 0.85), a = rnd() * Math.PI * 2, ridge = Math.pow(0.5 + 0.5 * Math.cos(u * 2 * Math.PI * 9), 6);
            const c = at(u), c2 = at(Math.min(1, u + 0.01)), tg = [c2[0] - c[0], c2[1] - c[1], c2[2] - c[2]], tl = Math.hypot(tg[0], tg[1], tg[2]) || 1, T = [tg[0] / tl, tg[1] / tl, tg[2] / tl];
            let b1 = [T[1], -T[0], 0]; const bl = Math.hypot(b1[0], b1[1], b1[2]) || 1; b1 = [b1[0] / bl, b1[1] / bl, b1[2] / bl];
            const b2 = [T[1] * b1[2] - T[2] * b1[1], T[2] * b1[0] - T[0] * b1[2], T[0] * b1[1] - T[1] * b1[0]];
            const r = (0.185 * Math.pow(1 - u, 0.75) + 0.008) * (1 + 0.10 * ridge), n = [b1[0] * Math.cos(a) + b2[0] * Math.sin(a), b1[1] * Math.cos(a) + b2[1] * Math.sin(a), b1[2] * Math.cos(a) + b2[2] * Math.sin(a)];
            add([c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], n, 0.25 + 0.75 * ridge, 2, u);
          }
        }
      } else {
        // flames (a crown of heat off the scalp) or embers (a few, off the brow and the horn roots)
        const n = kind === 'flames' ? 22000 : 2600, tall = kind === 'flames' ? 1 : 0.55;
        for (let i = 0; i < n; i++) {
          const [p, nn] = onSkull(rnd() * Math.PI * 2, Math.acos(1 - 0.75 * rnd()));
          if (p[2] > -0.30 && p[1] < 0.95) continue;
          add([p[0] + nn[0] * 0.03, p[1] + nn[1] * 0.03, p[2] + nn[2] * 0.03], nn, 1, 3, rnd(), rnd(), tall * (0.6 + 0.4 * Math.max(0, nn[1])));
        }
      }
      const cnt = ft.length, rn = new Float32Array(cnt * 4); for (let i = 0; i < cnt * 4; i++) rn[i] = rnd();
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      G.attrib(pPart2, 'aRest', G.buffer(new Float32Array(pos)), 3); G.attrib(pPart2, 'aTri', G.buffer(new Float32Array(nrm)), 3); G.attrib(pPart2, 'aFeat', G.buffer(new Float32Array(ft)), 1);
      G.attrib(pPart2, 'aM', G.buffer(new Float32Array(pm)), 4); G.attrib(pPart2, 'aBary', G.buffer(new Float32Array(bar)), 3); G.attrib(pPart2, 'aRnd', G.buffer(rn), 4);
      gl.bindVertexArray(null);
      return { vao, n: cnt };
    }

    let LIFE = null; const kickU = new Float32Array(16), hitU = new Float32Array(8);
    const CRIM3 = [1.0, 0.045, 0.03], CHROME3 = [1.0, 0.93, 0.86], IMP0 = new Float32Array(40), IMPT0 = new Float32Array(40).fill(0), IMPC0 = new Float32Array(30);
    for (let i = 0; i < 10; i++) IMPT0[i * 4] = 99;
    const TAP0 = new Float32Array(24); for (let i = 0; i < 6; i++) TAP0[i * 4 + 3] = 99;
    // ---- the visualizer's own motion. The shader knows only "now"; how far the lens has flown down the tunnel, how far the
    // yin-yang has turned and how far the ridges have rolled are sums over the song so far, kept here. A jump in time (a
    // still, a loop) starts them again from a fixed place, so one frame is always one picture.
    const BG_NAMES = ['black', 'summer', 'ice', 'forge', 'nebula', 'studio', 'street'];
    const VIZ_NAMES = ['orb', 'tunnel', 'yinyang', 'ridges', 'blackhole', 'helix'];
    // the two colours of the yin-yang, per background (linear light). They must mix to something clean: crimson + gold =
    // amber (black), ember + pale gold = orange (summer), deep cyan + white = pale cyan (ice). Never crimson + white (pink).
    const VIZ_COL = [[[1.30, 0.060, 0.035], [1.15, 0.70, 0.17]], [[1.30, 0.17, 0.05], [1.25, 1.02, 0.62]], [[0.07, 0.48, 1.20], [1.05, 1.15, 1.22]],
      [[1.35, 0.20, 0.03], [1.30, 1.00, 0.58]], [[1.30, 0.060, 0.035], [1.20, 0.74, 0.20]], [[1.15, 0.66, 0.15], [1.12, 1.08, 1.04]], [[1.30, 0.060, 0.035], [1.30, 0.52, 0.07]]];      // forge, nebula, studio, street
    const VZ = { t: null, env: new Float32Array(4), move: new Float32Array(4) };
    function vizStep(t, A, kicks, hits) {
      let kc = 0, kv = 0, mg = 0, hv = 0;
      for (const k of kicks) { const a = k[0], s = k[1]; if (a < 0 || a > 3) continue; kc += s * (Math.exp(-a * 6) - Math.exp(-a * 24)) * 1.9; kv += s * Math.exp(-a * 7); }
      for (const k of hits) { const a = k[0], s = k[1]; if (a < 0 || a > 6) continue; mg += s * (Math.exp(-a * 2.1) - Math.exp(-a * 10)) * 1.75; hv += s * Math.exp(-a * 2.5); }
      VZ.env[0] = Math.min(1, kc); VZ.env[1] = Math.min(1, mg);
      const dt = VZ.t === null ? -1 : t - VZ.t; VZ.t = t;
      if (dt <= 0 || dt > 0.3) { VZ.move[0] = t * 0.21; VZ.move[1] = t * 1.25; VZ.move[2] = t * 4.6; VZ.move[3] = (t * 0.85) % 12.566370614; return; }
      VZ.move[0] += dt * (0.07 + 0.17 * A.level + 0.10 * A.bass + 1.5 * kv);            // down the tunnel: the level carries it, a kick pushes
      VZ.move[1] += dt * (0.35 + 0.95 * A.level + 0.5 * A.mid + 2.2 * kv + 7.8 * hv);     // the yin-yang turns; a drop swings it half round (they swap sides)
      VZ.move[2] += dt * (1.2 + 4.0 * A.level + 1.5 * A.bass + 9.0 * kv);                // the ridges roll
      VZ.move[3] += dt * (0.30 + 0.70 * A.level + 0.35 * A.bass + 1.8 * kv);            // the black hole's disc and the helix turn (whole turns of every lane fit in 4 pi)
      VZ.move[0] %= 1; VZ.move[1] %= 25.132741; VZ.move[3] %= 12.566370614; if (VZ.move[2] > 30000) VZ.move[2] -= 30000;      // kept small: hours of show must not wear the numbers out
    }
    // ---- V9 viz fix: THE EYES IN THE VISUALIZER. His face is gone, his eyes stay: two hypnotic vortexes at his tracked eyes,
    // BEHIND the formation (drawn before its points and set back in depth, so the visuals pass in front of them). Each
    // is a funnel of light seen from its mouth: two spiral arms (crimson and gold; the gold one takes the cover's warm
    // colour once the Mask has eaten a song) that wind down into a white-hot core, pulses of light running down the
    // arms, a dashed rim turning the other way, sparks in orbit. They turn with the music (the same sum over the song
    // that turns the black hole's disc), swell on a kick, shut with his blinks, lean with his gaze, and burn hotter as
    // the show's hype climbs (heat = the stage's eyeHeat). k = how much of them is there (the Visualizer's own ease).
    const VX_CRIM0 = [1.0, 0.050, 0.030], VX_GOLD = [1.0, 0.50, 0.10], VX_HOT = [1.0, 0.93, 0.80];
    const vxh = (x) => { const v = Math.sin(x * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    function vortexEyes(k, t, A, mdl, sc, fire, heat, crim) {
      // V9 COLOURS: a colour theme's light (crim) burns in both arms, the second paler toward the white-hot core; none = crimson and gold
      const lit = (w) => { const m = Math.max(crim[0], crim[1], crim[2], 1e-3); return [0, 1, 2].map((i) => crim[i] / m + (VX_HOT[i] - crim[i] / m) * w); }, VX_CRIM = crim ? lit(0) : VX_CRIM0;
      let n = 0;
      const put = (x, y, z, r, g, b, sz) => { if (n >= FXMAX) return; const o = n * 7; fxData[o] = x; fxData[o + 1] = y; fxData[o + 2] = z; fxData[o + 3] = r; fxData[o + 4] = g; fxData[o + 5] = b; fxData[o + 6] = sz; n++; };
      const sm = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
      const kick = VZ.env[0], drop = VZ.env[1], turn = VZ.move[3], gold = crim ? lit(0.42) : fire || VX_GOLD;
      const R = 0.66 * (0.72 + 0.28 * k) * (1 + 0.09 * kick + 0.04 * A.bass + 0.07 * heat), turns = 1.30 + 0.70 * k + 0.22 * kick, DEEP = 0.95, BACK = -1.25;
      const lum = 2.6 * k * (0.62 + 0.30 * A.level + 0.50 * kick + 0.35 * drop + 0.40 * heat);
      // (lead's look note: bigger (1.6x: two at a full 2x do not fit side by side in a 9:16 picture), and their PLACE is damped toward the formation's middle: each eye sits 0.6 of the
      // way from his tracked eye to its own side of the middle, so a moving head only nudges them. Blinks, the music, the heat: as before.)
      const VX_DAMP = 0.6, wc = core.eyes.map((e) => [mdl[0] * e.c[0] + mdl[4] * e.c[1] + mdl[8] * e.c[2] + mdl[12], mdl[1] * e.c[0] + mdl[5] * e.c[1] + mdl[9] * e.c[2] + mdl[13]]), midX = wc.length > 1 ? (wc[0][0] + wc[1][0]) / 2 : 0;
      for (let ei = 0; ei < core.eyes.length; ei++) {
        const side = wc.length > 1 && Math.abs(wc[ei][0] - midX) > 1e-4 ? Math.sign(wc[ei][0] - midX) : ei === 0 ? -1 : 1, shx = (side * 0.80 * sc - wc[ei][0]) * VX_DAMP, shy = (VIEW.targetY + 0.30 * sc - wc[ei][1]) * VX_DAMP;
        const e = core.eyes[ei], dir = ei === 0 ? 1 : -1, lid = sm(0.04, 0.34, e.open), sq = 0.05 + 0.95 * lid, L = lum * (0.10 + 0.90 * lid);
        const gx = Math.max(-1, Math.min(1, e.gaze[0])) * 0.16, gy = Math.max(-1, Math.min(1, e.gaze[1])) * 0.12, spin = turn * 2;      // (the right eye is the left one in a mirror: they turn against each other)
        // a point of the funnel: (radius, angle, how far down 0..1) -> the world. The deep end leans to where he looks.
        const at = (r, a, u) => { const d = Math.pow(u, 1.6), p = [e.c[0] + dir * r * Math.cos(a) + gx * d, e.c[1] + r * Math.sin(a) * sq + gy * d, e.c[2] - DEEP * d]; return [mdl[0] * p[0] + mdl[4] * p[1] + mdl[8] * p[2] + mdl[12] + shx, mdl[1] * p[0] + mdl[5] * p[1] + mdl[9] * p[2] + mdl[13] + shy, mdl[2] * p[0] + mdl[6] * p[1] + mdl[10] * p[2] + mdl[14] + BACK]; };
        // the arms: a spine of light (so the spiral reads, the hypnotist's line), and round it the arm itself, made the way
        // the Mask is made: fine points scattered across its width that drift down the funnel and are swallowed
        const NA = 170, ND = 190, drift = turn * 0.159155;      // (0.159155 = 2 / 4 pi: whole trips of an arm in the song's sum, so a point never jumps)
        for (let arm = 0; arm < 2; arm++) {
          const c0 = arm ? gold : VX_CRIM, a0 = arm * Math.PI - spin;      // (minus: the bands run INWARD, down the funnel)
          const rad = (u) => R * (0.035 + 0.965 * Math.pow(1 - u, 1.22));
          for (let i = 0; i < NA; i++) {
            const u = (i + 0.5) / NA, a = a0 + turns * 6.2832 * u;
            const pulse = 0.72 + 0.28 * Math.pow(0.5 + 0.5 * Math.sin(6.2832 * 3.0 * u - 3.0 * turn + arm * 2.1), 2.0);
            const w = sm(0.0, 0.16, u) * (0.30 + 0.70 * Math.pow(u, 1.15)) * pulse, hot = sm(0.42, 1.0, u), br = 0.40 * L * w;
            const p = at(rad(u), a, u), cr = c0[0] + (VX_HOT[0] - c0[0]) * hot, cg = c0[1] + (VX_HOT[1] - c0[1]) * hot, cb = c0[2] + (VX_HOT[2] - c0[2]) * hot;
            put(p[0], p[1], p[2], cr * br, cg * br, cb * br, (2.3 - 1.1 * u) * sc);
            if (i % 3 === 1) put(p[0], p[1], p[2], c0[0] * br * 0.26, c0[1] * br * 0.26, c0[2] * br * 0.26, (11.0 - 6.0 * u) * sc);      // the arm's own glow
          }
          for (let i = 0; i < ND; i++) {
            const h = vxh(i * 1.37 + arm * 31.7 + ei * 9.1), h2 = vxh(i * 2.91 + arm * 17.3 + 5.0), h3 = vxh(i * 4.30 + arm * 7.7 + 9.0), h4 = vxh(i * 6.10 + arm * 3.3 + 2.0);
            const u = (h + drift) % 1, off = (h2 + h3 - 1), a = a0 + turns * 6.2832 * u + off * 0.34 * (1 - 0.5 * u), r = rad(u) * (1 + 0.20 * (h4 - 0.5) * (1 - u));
            const tw = 0.60 + 0.40 * Math.sin(t * (2.5 + 6.0 * h4) + i * 2.3), fall = 1 - Math.abs(off), hot = Math.max(sm(0.60, 1.0, u), h4 > 0.86 ? 0.75 : 0);
            const br = L * sm(0.0, 0.10, u) * sm(1.0, 0.94, u) * (0.40 + 0.90 * u) * fall * fall * (0.45 + 3.0 * h4 * h4 * h4) * tw, p = at(r, a, u);
            put(p[0], p[1], p[2], (c0[0] + (VX_HOT[0] - c0[0]) * hot) * br, (c0[1] + (VX_HOT[1] - c0[1]) * hot) * br, (c0[2] + (VX_HOT[2] - c0[2]) * hot) * br, (0.85 + 0.95 * h4) * sc);
          }
        }
        // the rim: dashes that turn against the arms
        for (let i = 0; i < 150; i++) {
          const a = i / 150 * 6.2832, d = Math.pow(0.5 + 0.5 * Math.sin(a * 5.0 + 1.5 * turn), 2.0), br = L * (0.05 + 0.17 * d) * (0.8 + 0.5 * kick), p = at(R * 1.085, a, 0);
          put(p[0], p[1], p[2], VX_CRIM[0] * br + gold[0] * br * 0.35 * d, VX_CRIM[1] * br + gold[1] * br * 0.35 * d, VX_CRIM[2] * br + gold[2] * br * 0.35 * d, (0.75 + 0.35 * d) * sc);
        }
        // sparks in orbit: the nearer the core, the faster (whole and half turns of the song's sum, so they never jump)
        for (let i = 0; i < 40; i++) {
          const h = vxh(i * 1.37 + ei * 9.1 + 77.0), h2 = vxh(i * 2.91 + 55.0), h3 = vxh(i * 4.30 + 99.0), u = 0.04 + 0.90 * h * h, r = R * (1 - u) * 1.02, a = h2 * 6.2832 - turn * 0.5 * Math.round(2 + 5 * u);
          const tw = 0.55 + 0.45 * Math.sin(t * (2.0 + 7.0 * h3) + i * 2.3), br = L * (0.25 + 1.5 * h3 * h3 * h3) * tw * (0.5 + 0.5 * u), p = at(r, a, u * 0.9);
          put(p[0], p[1], p[2], (gold[0] * 0.6 + 0.4) * br, (gold[1] * 0.6 + 0.4 * 0.9) * br, (gold[2] * 0.6 + 0.4 * 0.7) * br, (0.75 + 0.6 * h3) * sc);
        }
        // the core: white-hot, in a gold glow, in a wide breath of crimson (the well of the funnel)
        const pc = at(0, 0, 1), cb2 = L * (1.0 + 0.5 * A.beat);
        put(pc[0], pc[1], pc[2], VX_CRIM[0] * 0.07 * cb2, VX_CRIM[1] * 0.07 * cb2, VX_CRIM[2] * 0.07 * cb2, 34 * sc * (0.75 + 0.25 * sq));
        put(pc[0], pc[1], pc[2], gold[0] * 0.75 * cb2, gold[1] * 0.75 * cb2, gold[2] * 0.75 * cb2, 12.5 * sc * (0.6 + 0.4 * sq));
        put(pc[0], pc[1], pc[2], 6.5 * cb2, 5.9 * cb2, 4.9 * cb2, 4.0 * sc * (0.5 + 0.5 * sq));
      }
      return n;
    }
    const mind = root.VTMaskBrain && root.VTMaskBrain.light ? root.VTMaskBrain.light(G, 'mask/v9/') : null;      // Classic's brain (js/v9/mask-brain.js)
    const calm = root.VTMaskOrbits && root.RVMaskParts && root.RVMaskParts.classicOrbits === true ? root.VTMaskOrbits.on(G, { quiet: true }) : null; let calmAt = null;      // an option, off by itself: two quiet orbits round Classic (js/v9/mask-orbits.js)
    const jewel = root.VTMaskEyes ? root.VTMaskEyes.on(G) : null;
    // in the melt his lids are where the bent face has them: the coarse point each fine one stands for carries the place over
    let own = null, bentCo = null;
    const bent = () => {
      if (!own) { own = new Int32Array(M.nCoarse).fill(-1); for (let f = Math.min(M.nCoarse, M.nFine) - 1; f >= 0; f--) { let c = -1, w = 0; for (let k = M.ptr[f]; k < M.ptr[f + 1]; k++) if (M.wgt[k] > w) { w = M.wgt[k]; c = M.col[k]; } if (c >= 0) own[c] = f; } }
      if (!bentCo || bentCo.length !== core.coarse.length) bentCo = new Float32Array(core.coarse.length); bentCo.set(core.coarse);
      for (let v = 0; v < M.nCoarse; v++) if (own[v] >= 0) for (let k = 0; k < 3; k++) bentCo[v * 3 + k] = core.pos[own[v] * 3 + k];
      return bentCo;
    };
    // and the open head comes down with his hairline (corner 10), or the brain would hang in the air
    const sunk = (m) => { const at = bent(), d = [30, 31, 32].map((i) => at[i] - core.coarse[i]), o = Array.from(m); for (let r = 0; r < 3; r++) o[12 + r] += m[r] * d[0] + m[4 + r] * d[1] + m[8 + r] * d[2]; return o; };
    const lips = root.VTMaskMouth ? root.VTMaskMouth.on(G) : null;      // the solid mouth (js/v9/mask-mouth.js); without it the lit opening
    const VIEW = { fov: 19.5 * Math.PI / 180, dist: 14, targetY: -0.60, halfH: 2.405 };
    const LASTV = { vp: null, model: null, R: null, sc: 0, hx: 0, hy: 0, at: -9 };      // V9 GIFT MISSILES: the last picture's camera, for mask.headState() (read only)
    const ORB0 = new Float32Array(16), DMG0 = new Float32Array(64), V80 = [0, 0, 0, 0], V8FIRE0 = [1.0, 0.55, 0.12], HYW0 = [-1, 0, 0, 0];
    function draw(look, S) {
      const { time: t, audio: A } = S;
      for (let i = 0; i < 8; i++) { const k = S.kicks[i] || [99, 0]; kickU[i * 2] = k[0]; kickU[i * 2 + 1] = k[1]; }
      for (let i = 0; i < 4; i++) { const k = S.hits[i] || [99, 0]; hitU[i * 2] = k[0]; hitU[i * 2 + 1] = k[1]; }
      // camera: a long lens, a slow drift so a still face is never a still picture, a small push on the beat
      const sway = S.still ? 0 : 1, beatPush = 1 - 0.012 * A.beat - 0.010 * A.bass;
      const FX0 = S.fx || null, KK = FX0 ? FX0.kick : [0, 0, 0], HEADP = HEADS[S.headPart] || [], back = (FX0 ? 1 + 0.34 * Math.max(0, FX0.scale - 1) : 1) * (HEADP.length ? (S.headPart === 'head' ? 1.16 : 1.32) : 1) * (S.v9 ? S.v9.back : 1), hUp = HEADP.length ? (S.headPart === 'head' ? 0.10 : 0.34) : 0;
      const cam = [Math.sin(t * 0.31) * 0.42 * sway + KK[0] * 0.16, VIEW.targetY + 0.10 + Math.sin(t * 0.23 + 1.0) * 0.16 * sway + KK[1] * 0.12, VIEW.dist * beatPush * back * (1 - 0.035 * KK[2])];
      cam[1] += hUp;
      if (S.cam) S.cam(cam, S, VIEW, hUp);      // V9 SMART CAMERA (js/v9/smart-camera.js; S.cam not given = nothing changes): the eye moved round the point it looks at
      const view = M4.lookAt(cam, [-KK[0] * 0.05, VIEW.targetY - KK[1] * 0.04 + hUp, 0], [0, 1, 0]);
      const proj = M4.perspective(VIEW.fov, G.W / G.H, 2, 60);
      // V7: where the face sits and how big it is (S.place = { zoom, x, y }, x / y in parts of the picture, + = right / up).
      // Done AFTER the camera, on the finished picture positions, so the face and everything that belongs to it (its
      // points, missiles, rings, the Visualizer's formation) move and grow together; the background and the drifting
      // dust are drawn with the plain camera (vp0) and stay full frame.
      const vp0 = M4.mul(proj, view), PLC = S.place || null, ps = PLC ? PLC.zoom : 1, pox = PLC ? 2 * PLC.x : 0, poy = PLC ? 2 * PLC.y : 0;
      let vp = vp0;
      if (PLC && (ps !== 1 || pox || poy)) { vp = vp0.slice(); for (let c = 0; c < 4; c++) { vp[c * 4] = ps * vp0[c * 4] + pox * vp0[c * 4 + 3]; vp[c * 4 + 1] = ps * vp0[c * 4 + 1] + poy * vp0[c * 4 + 3]; } }
      const FX = S.fx || null, PAL = S.palette || null, V8U = S.v8 && S.v8.u ? S.v8.u : null, HY = V8U && V8U.hy ? V8U.hy : null;
      const hx = S.head.x, hy = S.head.y, sc = S.head.scale * (FX ? FX.scale * (1 + 0.03 * FX.pulse) : 1);
      const model = M4.trs(S.head.R, sc, [hx, hy, 0]);
      LASTV.vp = vp; LASTV.model = model; LASTV.R = S.head.R; LASTV.sc = sc; LASTV.hx = hx; LASTV.hy = hy; LASTV.at = t;
      const BGI = Math.max(0, BG_NAMES.indexOf(S.bg)), VIZ = FX ? FX.viz : 0;
      // the visualizer: which formation (and the one it is leaving), and how far the music has carried it
      const FORM = FX && FX.form ? FX.form : [S.viz || 'orb', S.viz || 'orb', 1];
      const VZF = [Math.max(0, VIZ_NAMES.indexOf(FORM[0])), Math.max(0, VIZ_NAMES.indexOf(FORM[1]))], VZK = FORM[2], VC = S.vizCol || VIZ_COL[BGI];
      vizStep(t, A, S.kicks, S.hits);
      const fa = FX ? FX.flash : [0, 0, 0, 0], fb = PAL && PAL.flash ? PAL.flash : [0, 0, 0, 0], flashU = fa[3] >= fb[3] ? fa : fb;
      // V9 (mask-v9.js; S.v9 not given = nothing changes): a style drawn on top of this look. fade = how much of the classic face
      // is still shown, solo = none of it (its points are not drawn at all), back = the camera steps back, render = the style itself
      const V9 = S.v9 || null; let gainK = 1;
      let HLX = null; try { HLX = S.hfx && typeof S.hfx.lights === 'function' ? S.hfx.lights() : null; } catch (e) { HLX = null; }      // DEC 9 HANDS v2: the hand powers' lights
      const envRot = 0.22 * Math.sin(t * 0.19) + 0.10 * Math.sin(t * 0.43 + 2.0);
      const common = (p) => hlU(p.use().u('uModel', model).u('uViewProj', vp).u('uCam', cam).u('uTime', t).u('uBass', A.bass).u('uMid', A.mid).u('uHigh', A.high).u('uBeat', A.beat).u('uLevel', A.level).u('uEnvRot', envRot).uv('uKick', 2, kickU).uv('uHit', 2, hitU)
        .u('uShade', PAL ? PAL.shade : CRIM3).u('uShade2', PAL ? PAL.shade2 : CRIM3).u('uKeyCol', PAL ? PAL.key : CHROME3).u('uAccent', PAL ? PAL.accent : CHROME3).u('uGain', (PAL ? PAL.gain : 1) * (FX ? 1 - 0.42 * FX.brace : 1) * gainK)
        .u('uLock', FX && FX.lock ? [FX.lock.pos[0], FX.lock.pos[1], FX.lock.pos[2], FX.lock.r] : [0, 0, 0, 9]).u('uLockCol', FX && FX.lock ? [FX.lock.col[0], FX.lock.col[1], FX.lock.col[2], FX.lock.a] : [0, 0, 0, 0])
        .u('uFlash', flashU).u('uRainbow', FX ? FX.rainbow : 0).u('uPulse', FX ? FX.pulse : 0).u('uShatter', FX ? FX.shatter : 0).u('uRing', FX ? FX.ring : [99, 0]).u('uRingCol', FX ? FX.ringCol : CRIM3).u('uCrim', S.crim || CRIM3)
        .ui('uNImp', FX ? FX.nImp : 0).uv('uTap', 4, FX ? FX.taps : TAP0).u('uStreak', FX ? FX.streak : 0).u('uViz', FX ? FX.viz : 0).ui('uVizFa', VZF[0]).ui('uVizFb', VZF[1]).u('uVizK', VZK).u('uVizEnv', VZ.env).u('uVizMove', VZ.move).u('uVizC1', VC[0]).u('uVizC2', VC[1]).ui('uBg', BGI).u('uBgHue', V9 && V9.hue ? V9.hue : [0, 0, 0, 0]).uv('uImp', 4, FX ? FX.imp : IMP0).uv('uImpT', 4, FX ? FX.impT : IMPT0).uv('uImpC', 3, FX ? FX.impC : IMPC0)
        .ui('uNDmg', V8U ? V8U.nDmg : 0).uv('uDmg', 4, V8U ? V8U.dmg : DMG0).u('uV8', V8U ? V8U.v8 : V80).u('uV8Fire', V8U ? V8U.fire : V8FIRE0)
        .u('uHyA', HY ? HY.a : V80).u('uHyB', HY ? HY.b : V80).u('uHyA2', HY ? HY.a2 : V80).u('uHyB2', HY ? HY.b2 : V80).u('uHyW', HY ? HY.w : HYW0).u('uHyP', HY ? HY.p : V80).u('uHyC', HY ? HY.c : V8FIRE0).u('uHyC2', HY ? HY.c2 : V8FIRE0), HLX);
      // where the head is on screen (for the background)
      const hc = [hx, hy - 0.45 * sc, 0];
      const cw = vp[3] * hc[0] + vp[7] * hc[1] + vp[11] * hc[2] + vp[15];
      const hs = [(vp[0] * hc[0] + vp[4] * hc[1] + vp[8] * hc[2] + vp[12]) / cw, (vp[1] * hc[0] + vp[5] * hc[1] + vp[9] * hc[2] + vp[13]) / cw];
      const headR = 1.15 * sc * ps / VIEW.halfH;

      gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lips && lips.skin && V2[look] && !(S.pts && S.pts.n > 0) ? lips.skin(core) : core.pos);      // (the skin fastened to the lips, or a gap opens beside them)
      gl.bindBuffer(gl.ARRAY_BUFFER, bNrm); gl.bufferSubData(gl.ARRAY_BUFFER, 0, core.nrm);
      gl.bindBuffer(gl.ARRAY_BUFFER, bAct); gl.bufferSubData(gl.ARRAY_BUFFER, 0, core.act);
      // mouth geometry
      const ring = core.mouth.ring; let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < NR; k++) { cx += ring[k * 3] / NR; cy += ring[k * 3 + 1] / NR; cz += ring[k * 3 + 2] / NR; }
      for (let k = 0; k < NR; k++) {
        mouthPos[k * 3] = ring[k * 3]; mouthPos[k * 3 + 1] = ring[k * 3 + 1]; mouthPos[k * 3 + 2] = ring[k * 3 + 2] - 0.012;
        mouthPos[(NR + k) * 3] = cx + (ring[k * 3] - cx) * 0.8; mouthPos[(NR + k) * 3 + 1] = cy + (ring[k * 3 + 1] - cy) * 0.8; mouthPos[(NR + k) * 3 + 2] = cz - 0.22;
      }
      mouthPos[NR * 6] = cx; mouthPos[NR * 6 + 1] = cy; mouthPos[NR * 6 + 2] = cz - 0.34;
      gl.bindBuffer(gl.ARRAY_BUFFER, bMouth); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mouthPos);

      if (root.RVMaterial) { try { root.RVMaterial.on(G).frame(t, { camera: !!G.alpha, mask: G.alpha || !V2[look] ? '' : V9 && V9.body > 0 ? 'core' : !V9 || V9.fade > 0 ? 'classic' : '' }); } catch (e) { root.RVMaskParts = Object.assign(root.RVMaskParts || {}, { material: false }); console.warn('mask material switched off: ' + String(e && e.message || e).slice(0, 160)); } }      // the maps, the studio light and the room's colours (js/v9/mask-material.js)
      G.beginScene();
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      const bgStyle = look === 'chrome' ? 0 : look === 'particles' || V2[look] ? 1 : look === 'obsidian' ? 2 : 1;
      // where the black hole's dark is in the picture (its middle is the formations' middle), and how much of it is there
      const bc = [0, -0.55, 0], bw = vp[3] * bc[0] + vp[7] * bc[1] + vp[11] * bc[2] + vp[15], holeW = VIZ * ((VZF[0] === 4 ? VZK : 0) + (VZF[1] === 4 && VZF[0] !== 4 ? 1 - VZK : 0));
      const hole = [(vp[0] * bc[0] + vp[4] * bc[1] + vp[8] * bc[2] + vp[12]) / bw, (vp[1] * bc[0] + vp[5] * bc[1] + vp[9] * bc[2] + vp[13]) / bw, 0.50 * (1.0 + 0.05 * A.bass - 0.10 * VZ.env[0]) * ps * proj[5] / bw, Math.max(0, Math.min(1, holeW * 1.6 - 0.6))];
      const away = S.away > 0 ? Math.min(1, S.away) : 0;      // VANISH: how far gone the performer is; the backgrounds then keep nothing dark for a face
      common(pBg).u('uHead', hs).u('uAway', away).u('uAspect', G.W / G.H).u('uHeadR', headR).ui('uStyle', bgStyle).u('uHole', hole);
      G.fsTri();
      let roomReady = !S.needsWorld || bgStyle !== 1;
      if (S.bgx && bgStyle === 1) {
        try { roomReady=S.bgx({ t, A, kicks:kickU, cam, head:hs, headR, aspect:G.W/G.H, viz:VIZ, hole, away })!==false; }
        catch (e) {
          roomReady=false;
          gl.disable(gl.BLEND);gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0);
          if(!G.bgxWarned){G.bgxWarned=true;console.warn('Mask room could not draw. Keeping the previous plate.',e&&e.message?e.message:e);}
        }
      }
      // Keep the face, its depth buffer, hand layers and captions above the
      // scene change. A failed first frame asks the live mask to roll back.
      if(S.roomFrame)S.roomFrame(roomReady);
      // VANISH: whatever this look is made of, it is drawn whole and then torn away (S.tear) to this very picture's own empty
      // room. (Dimmed instead, the dark skin stayed solid under its fading points: a black head.) No copy possible = dimmed.
      const FS = S.faceK === undefined ? 1 : S.faceK, cut = S.tear ? S.tear.k : 0, veiled = cut > 0 && cut < 1 && FS > 0.01 && G.worldVeil?.keep?.() === true;
      const FK = FS * (veiled ? 1 : 1 - away), FH = FK > 0.01; gainK = (V9 ? V9.fade : 1) * FK;      // V9 GALAXY: the face button (dimmed: lower; hidden: not drawn at all, the Visualizer rule)
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      const v2 = V2[look] || null;
      const style = v2 ? 2 : look === 'obsidian' ? 1 : look === 'particles' ? 2 : 0;
      const melting = !!(S.pts && S.pts.n > 0), wax = melting && !!v2 && !(V9 && V9.body > 0.02) && gainK > 0.02 && !!root.RVMaterial && root.RVMaterial.on(G).pick(progs.skin, 'classic-face', { part: 'Face' }) !== progs.skin;      // with the maps on, his enamel and his gold themselves go soft and run
      const enamel = v2 && (!melting || wax) ? Math.max(0, 1 - VIZ * 25) : 0;      // the solid head: Classic's own (another style fades it with uGain); a melting face is wax and keeps its points
      const body = enamel > 0 && V9 && V9.body ? V9.body * FK * (FX ? 1 - 0.42 * FX.brace : 1) : 0;      // (Reactiv Core: black chrome in place of the ruby, which left with the classic points)
      const open = v2 && enamel > 0 && !melting && root.VTMaskBrain && (body > 0.5 ? V9.bodyCut : mind && mind.stats().shown > 0.6);
      const faceProg = v2 ? 'skin' : look === 'particles' ? 'occlude' : look;
      const RM = root.RVMaterial, faceMaps = RM ? RM.faceSet(faceProg === 'skin' && enamel > 0, gainK, body) : '', skinP = RM && faceMaps ? RM.on(G).pick(progs.skin, faceMaps, { part: 'Face' }) : progs[faceProg];
      common(skinP).u('uRipple', look === 'chrome' ? 0.022 : look === 'obsidian' ? 0.006 : 0).u('uShrink', look === 'particles' || v2 ? 0.03 : 0).u('uSkin', v2 ? v2.skin : 0).u('uEnamel', enamel).u('uBody', body).uv('uOrb', 4, body > 0.02 && V9.orbs ? V9.orbs(model, sc) || ORB0 : ORB0).u('uSkull', 0).u('uSeatCut', open ? root.VTMaskBrain.SEAT : V80);
      const hue = PAL ? PAL.shade : null, hm = hue ? Math.max(hue[0], hue[1], hue[2], 1e-3) : 1;      // the mood colours the kicker only
      const matK = faceProg === 'skin' && RM ? RM.on(G).bind(skinP, faceMaps, { part: 'Face', detail: 'detail-metal', detailK: 1.0, kick: hue ? hue.map((x, i) => 0.5 * RM.KICK[i] + 0.15 * x / hm) : RM.KICK }) : 0;
      if (matK > 0) { LIFE = LIFE || RM.life(); const L = LIFE.step(t, A, PAL ? PAL.hype : 0, PAL, { bs: core.bs, names: core.bsNames }); skinP.u('uMatGold', [...L.gold, L.kick * L.power]).u('uMatGlow', [...L.glow, 0]).u('uMatFire', [...L.fire, L.bass]); }      // the kick and his mood stand in the gold
      const solid = VIZ < 0.04 && !(V8U && V8U.gone) && FH;                     // in the visualizer there is no head to hide points behind (V8: nor after the boss has exploded)
      // DEC 11 (owner bug: a BLACK disc round the rabbit's chin and jaw): a host model (the Hatter, Conjure, Neon, Toxic) owns the head and is smaller
      // than his tracked face, so the dark face under it showed past its jaw. Its hook's seeThrough (0..1) fades this dark face, its eyeballs and its
      // mouth out of the PICTURE (constant-alpha blend; at 1 depth only, colours off): the points behind his head stay hidden, the world shows round the model.
      const seeK = V9 && V9.seeThrough > 0 ? Math.min(1, V9.seeThrough) : 0, seeBlend = seeK > 0 && gl.isEnabled(gl.BLEND);
      if (seeK >= 0.999) gl.colorMask(false, false, false, false);
      else if (seeK > 0) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 - seeK); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
      if (solid) { gl.bindVertexArray(faceVao[faceProg]); gl.drawElements(gl.TRIANGLES, M.index.length, gl.UNSIGNED_INT, 0); }
      if (solid && enamel > 0 && !melting && (gainK > 0.02 || body > 0.02) && !seeK) { skinP.u('uShrink', 0).u('uRipple', 0).u('uSkull', 1); gl.bindVertexArray(skull.vao); gl.drawElements(gl.TRIANGLES, skull.n, gl.UNSIGNED_SHORT, 0); }
      common(pEye).ui('uStyle', style); gl.bindVertexArray(eyeVao);
      if (solid) for (const e of core.eyes) { pEye.u('uCenter', e.c).u('uRadius', look === 'particles' ? e.r * 0.94 : e.r * (1 - 0.60 * matK)).u('uGaze', e.gaze); gl.drawElements(gl.TRIANGLES, si.length, gl.UNSIGNED_SHORT, 0); }
      common(pMouth).ui('uStyle', v2 ? 3 : style).u('uOpen', core.mouth.open); gl.bindVertexArray(mouthVao); if (solid && !(V9 && V9.solo) && !(matK > 0.999 && lips && lips.full && lips.full())) gl.drawElements(gl.TRIANGLES, mi.length, gl.UNSIGNED_SHORT, 0);      // (the new lips bring an inside of their own)
      if (seeK > 0) { gl.colorMask(true, true, true, true); if (!seeBlend) gl.disable(gl.BLEND); }      // (the state as it was: what follows sets its own blend)

      if (look === 'particles') {
        if (!part) buildParticles();
        const pd = part.posData, nd = part.nrmData, P = core.pos, Nn = core.nrm, act = core.act;
        for (let i = 0; i < nF; i++) { pd[i * 4] = P[i * 3]; pd[i * 4 + 1] = P[i * 3 + 1]; pd[i * 4 + 2] = P[i * 3 + 2]; pd[i * 4 + 3] = act[i]; nd[i * 4] = Nn[i * 3]; nd[i * 4 + 1] = Nn[i * 3 + 1]; nd[i * 4 + 2] = Nn[i * 3 + 2]; }
        part.posTex.set(pd); part.nrmTex.set(nd);
        gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        common(pPart); G.bindTex(0, part.posTex.tex); G.bindTex(1, part.nrmTex.tex);
        pPart.ui('uPosTex', 0).ui('uNrmTex', 1).u('uPx', G.H * 0.017).u('uFocus', VIEW.dist - 0.35 * sc).u('uDof', G.H * 0.0032);
        pPart.ui('uMode', 2); gl.bindVertexArray(part.dust.vao);
        pPart.u('uViewProj', vp0).u('uModel', M4.trs([1, 0, 0, 0, 1, 0, 0, 0, 1], 1, [0, 0, 0])); gl.drawArrays(gl.POINTS, 0, part.dust.n);
        pPart.u('uViewProj', vp).u('uModel', model).u('uPx', G.H * 0.017 * ps).u('uDof', G.H * 0.0032 * ps);
        if (FH) { pPart.ui('uMode', 0); gl.bindVertexArray(part.face.vao); gl.drawArrays(gl.POINTS, 0, part.face.n);
        pPart.ui('uMode', 1); gl.bindVertexArray(part.eye.vao);
        for (const e of core.eyes) { pPart.u('uEyeC', e.c).u('uEyeR', e.r).u('uGaze', e.gaze).u('uEyeOpen', e.open); gl.drawArrays(gl.POINTS, 0, part.eye.n); } }
        gl.disable(gl.BLEND); gl.depthMask(true);
      }
      if (veiled && !v2) { G.worldVeil.lay(away, S.tear); gl.disable(gl.BLEND); }
      if (v2) {
        if (!part2[look]) buildParticles2(look);
        const pt = part2[look], pd = pt.posData, nd = pt.nrmData, P = core.pos, Nn = core.nrm, act = core.act;
        for (let i = 0; i < nF; i++) { pd[i * 4] = P[i * 3]; pd[i * 4 + 1] = P[i * 3 + 1]; pd[i * 4 + 2] = P[i * 3 + 2]; pd[i * 4 + 3] = act[i]; nd[i * 4] = Nn[i * 3]; nd[i * 4 + 1] = Nn[i * 3 + 1]; nd[i * 4 + 2] = Nn[i * 3 + 2]; }
        pt.posTex.set(pd); pt.nrmTex.set(nd);
        gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        // V9 viz fix: his eyes in the Visualizer, two vortexes, BEFORE the formation's points (the visuals pass in front). Nothing at all with his face on.
        if (VIZ > 0.25 && S.vizEyes !== false && !(V9 && V9.solo) && FH) {
          const vk = Math.min(1, (VIZ - 0.25) / 0.70), nV = vortexEyes(vk * vk * (3 - 2 * vk), t, A, model, sc, V8U ? V8U.fire : null, V8U && V8U.eyeHeat ? V8U.eyeHeat : 0, S.crim || null);
          gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fxData.subarray(0, nV * 7));
          pFx.use().u('uViewProj', vp).u('uPx', G.H * 0.066 * ps); gl.bindVertexArray(fxVao); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.POINTS, 0, nV); gl.enable(gl.DEPTH_TEST);
        }
        common(pPart2); G.bindTex(0, pt.posTex.tex); G.bindTex(1, pt.nrmTex.tex);
        pPart2.ui('uPosTex', 0).ui('uNrmTex', 1).u('uPx', G.H * v2.px).u('uFocus', VIEW.dist - 0.35 * sc).u('uDof', G.H * v2.dof)
          .u('uKey', v2.key).u('uAmb', v2.amb).u('uRim', v2.rim).u('uLine', v2.line).u('uLineWhite', v2.lineWhite).u('uBurst', v2.burst).u('uKickAmt', v2.kick).u('uSparkle', v2.sparkle).u('uWave', v2.wave).u('uQuiet', (0.9 + 0.1 * matK) * enamel);
        pPart2.ui('uMode', 2).u('uViewProj', vp0).u('uModel', M4.trs([1, 0, 0, 0, 1, 0, 0, 0, 1], 1, [0, 0, 0])); gl.bindVertexArray(pt.dust.vao); if (!(V9 && V9.dust === false)) gl.drawArrays(gl.POINTS, 0, pt.dust.n);      // (V9 INTEGRATION: only a style that says dust: false hides the dust; Quantum Flow says nothing and keeps it, as built)
        pPart2.u('uViewProj', vp).u('uModel', model).u('uPx', G.H * v2.px * ps).u('uDof', G.H * v2.dof * ps);
        if (!(V9 && V9.solo) && FH) {
        pPart2.ui('uMode', 3); gl.bindVertexArray(pt.tail.vao); gl.drawArrays(gl.POINTS, 0, pt.tail.n);
        pPart2.ui('uMode', 4);
        for (const k of HEADP) { const hs = headSets[k] || (headSets[k] = buildHeadSet(k)); gl.bindVertexArray(hs.vao); gl.drawArrays(gl.POINTS, 0, hs.n); }
        pPart2.ui('uMode', 0); gl.bindVertexArray(pt.face.vao); gl.drawArrays(gl.POINTS, 0, pt.face.n);
        if (mind) mind.draw({ core: wax ? {} : core, t, audio: A, kicks: S.kicks, model: wax && core.coarse ? sunk(model) : model, vp, cam, key: PAL ? PAL.key : null, px: G.H * 0.0105 * ps, fade: Math.min(1, Math.max(0, gainK)) * Math.max(0, 1 - VIZ * 3), gain: (PAL ? PAL.gain : 1) * (FX ? 1 - 0.42 * FX.brace : 1) });
        const eyeSetNow = pt.eyes[S.eyeStyle === 2 ? 2 : 1];
        pPart2.use().ui('uMode', 1); gl.bindVertexArray(eyeSetNow.vao);      // (use: the brain drew with its own program)
        // the ruby lips: not on a melting face, whose mouth runs with the wax
        if (lips && core.coarse && (!melting || wax)) { lips.draw({ look: 'classic', co: wax ? bent() : core.coarse, bs: core.bs, names: core.bsNames, t, audio: A, model, vp, cam, fade: Math.min(1, Math.max(0, gainK)) * Math.max(0, 1 - VIZ * 3), gain: (PAL ? PAL.gain : 1) * (FX ? 1 - 0.42 * FX.brace : 1) }); pPart2.use(); gl.bindVertexArray(eyeSetNow.vao); }
        // the amber eyes (js/v9/mask-eyes.js): solid, so they leave with the Visualizer as well; without them the eyes of points
        if (!(jewel && core.coarse && jewel.draw({ look: 'classic', cam, co: wax ? bent() : core.coarse, eyes: core.eyes, t, audio: A, kicks: S.kicks, model, vp, fade: Math.min(1, Math.max(0, gainK)) * Math.max(0, 1 - VIZ * 3), gain: (PAL ? PAL.gain : 1) * (FX ? 1 - 0.42 * FX.brace : 1), mood: PAL ? PAL.key : null })))
          for (const e of core.eyes) { pPart2.u('uEyeC', e.c).u('uEyeR', e.r).u('uGaze', e.gaze).u('uEyeOpen', e.open); gl.drawArrays(gl.POINTS, 0, eyeSetNow.n); }
        }
        if (calm && enamel > 0 && !(V9 && V9.solo) && FH) { calm.step(calmAt === null ? 0 : t - calmAt, A, S.hits); calmAt = t; calm.draw({ vp, model, cam, sc, core }, { k: Math.min(1, Math.max(0, gainK)), gain: PAL ? PAL.gain : 1 }); }
        if (veiled) G.worldVeil.lay(away, S.tear);      // VANISH: a gift on its way is drawn after this and stays
        if (FX && (FX.missiles.length || FX.bursts.length || FX.glints.length || FX.taps[3] < 0.3)) {
          // A missile is light: a white-hot core inside a wide glow (it blooms), and a thick tail of points along the
          // curve it has flown, in the colour of the gift, that keeps burning for a moment after it lands. A landing is a flash.
          let n = 0;
          const put = (x, y, z, r, g, b, sz) => { if (n >= FXMAX) return; const o = n * 7; fxData[o] = x; fxData[o + 1] = y; fxData[o + 2] = z; fxData[o + 3] = r; fxData[o + 4] = g; fxData[o + 5] = b; fxData[o + 6] = sz; n++; };
          const mdl = model, tw = (p) => [mdl[0] * p[0] + mdl[4] * p[1] + mdl[8] * p[2] + mdl[12], mdl[1] * p[0] + mdl[5] * p[1] + mdl[9] * p[2] + mdl[13], mdl[2] * p[0] + mdl[6] * p[1] + mdl[10] * p[2] + mdl[14]];
          for (const m of FX.missiles) {
            const end = tw(m.target), uu = Math.min(1, m.u), u1 = Math.pow(uu, 1.6), landed = m.u > 1;
            const burn = landed ? Math.max(0, 1 - (m.u - 1) * m.dur / 0.45) : 1;                 // after the landing the tail fades out
            const at = (u) => { const a = (1 - u) * (1 - u), b2 = 2 * u * (1 - u), c = u * u; return [a * m.start[0] + b2 * m.ctrl[0] + c * end[0], a * m.start[1] + b2 * m.ctrl[1] + c * end[1], a * m.start[2] + b2 * m.ctrl[2] + c * end[2]]; };
            const c = m.col, W = (w, k) => [(c[0] * (1 - w) + w) * k, (c[1] * (1 - w) + w) * k, (c[2] * (1 - w) + w) * k];
            if (!landed) {
              const h = at(u1), g = W(0.35, 1.5), core = W(0.85, 16);
              put(h[0], h[1], h[2], g[0], g[1], g[2], m.size * 15);                              // the glow
              put(h[0], h[1], h[2], core[0], core[1], core[2], m.size * 4.2);                    // the core
            }
            for (let k = 1; k < m.trail; k++) {
              const u = u1 - k * 0.0052 * (0.6 + uu); if (u < 0) break;
              const f = 1 - k / m.trail, hsh = Math.sin((k + 1) * 12.9898 + m.seed * 78.233) * 43758.5453, r1 = hsh - Math.floor(hsh), hs2 = Math.sin((k + 1) * 39.346 + m.seed * 11.135) * 24634.6345, r2 = hs2 - Math.floor(hs2);
              const p = at(u), j = k * 0.0020, col = W(k < 10 ? 0.6 : 0.12 * f, (k < 10 ? 5.5 : 3.4 * Math.pow(f, 1.3)) * burn);
              put(p[0] + (r1 - 0.5) * j, p[1] + (r2 - 0.5) * j, p[2], col[0], col[1], col[2], m.size * (0.9 + 1.9 * f) * (0.6 + 0.5 * r1));
            }
          }
          const h1 = (x) => { const v = Math.sin(x * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
          for (const bz of FX.bursts) {
            const p = tw(bz.pos), c = bz.col, sz = Math.sqrt(bz.s) * (bz.size || 1), age = bz.age;
            if (age < 0.32) {
              const q = 1 - age / 0.32;
              put(p[0], p[1], p[2] + 0.2, (c[0] * 0.5 + 0.5) * 9 * q * q, (c[1] * 0.5 + 0.5) * 9 * q * q, (c[2] * 0.5 + 0.5) * 9 * q * q, sz * (7 + 30 * (1 - q)));          // the flash, opening
              put(p[0], p[1], p[2] + 0.2, 22 * q * q * q, 21 * q * q * q, 20 * q * q * q, sz * 5);                                                                     // its white core
            }
            if (!bz.blast) continue;
            // a gift lands as an explosion: sparks thrown out fast (they slow, fall and cool from white through the
            // colour of the gift to crimson, each with a short streak), and embers that drift up and wink out
            const B = bz.blast, nS = Math.min(110, Math.round(40 * B)), nE = Math.min(40, Math.round(11 * B));
            for (let j = 0; j < nS; j++) {
              const r1 = h1(bz.seed * 91 + j), r2 = h1(bz.seed * 57 + j * 1.7 + 3), r3 = h1(bz.seed * 33 + j * 2.3 + 7), r4 = h1(bz.seed * 19 + j * 3.1 + 11);
              const life = 0.40 + 0.65 * r4; if (age > life) continue;
              const th = r1 * Math.PI * 2, up = 0.25 + 0.75 * r2, dx = Math.cos(th) * Math.sqrt(1 - up * up * 0.5), dy = Math.sin(th) * Math.sqrt(1 - up * up * 0.5) + 0.25, dz = up * 0.9;
              const v = (1.5 + 2.8 * r3) * Math.sqrt(B) * sc;
              for (let k = 0; k < 3; k++) {
                const a2 = age - k * 0.022; if (a2 < 0) break;
                const dist = v * (1 - Math.exp(-3.4 * a2)) / 3.4, f = 1 - a2 / life, w = Math.max(0, f * 1.6 - 0.6), cool = f < 0.4 ? f / 0.4 : 1, br = (k === 0 ? 11 : 4.5) * f * f;
                put(p[0] + dx * dist, p[1] + dy * dist - 1.5 * a2 * a2, p[2] + 0.15 + dz * dist,
                  (c[0] * (1 - w) + w) * br, (c[1] * (1 - w) + w) * br * (0.35 + 0.65 * cool), (c[2] * (1 - w) + w) * br * (0.2 + 0.8 * cool), (0.85 + 1.1 * r4) * Math.sqrt(B) * (k === 0 ? 1 : 0.7));
              }
            }
            for (let j = 0; j < nE; j++) {
              const r1 = h1(bz.seed * 71 + j * 1.3), r2 = h1(bz.seed * 43 + j * 2.9 + 5), r3 = h1(bz.seed * 29 + j * 4.1 + 9);
              const life = 0.9 + 0.8 * r3; if (age > life) continue;
              const th = r1 * Math.PI * 2, v = (0.35 + 0.7 * r2) * Math.sqrt(B) * sc, dist = v * (1 - Math.exp(-2.2 * age)) / 2.2, f = 1 - age / life;
              const tw2 = 0.6 + 0.4 * Math.sin(age * (14 + 20 * r2) + r1 * 40), br = 2.6 * f * tw2;
              put(p[0] + Math.cos(th) * dist + Math.sin(age * 3 + r1 * 9) * 0.03, p[1] + Math.sin(th) * dist * 0.7 + 0.42 * age, p[2] + 0.2 + r3 * 0.3,
                (c[0] * 0.5 + 0.5) * br, (c[1] * 0.5 + 0.12) * br, (c[2] * 0.5 + 0.06) * br, 0.75 + 0.5 * r3);
            }
          }
          for (let i = 0; i < 6; i++) { const ta = FX.taps[i * 4 + 3]; if (ta < 0.3) { const p = tw([FX.taps[i * 4], FX.taps[i * 4 + 1], FX.taps[i * 4 + 2]]), q = 1 - ta / 0.3; put(p[0], p[1], p[2] + 0.15, 22 * q * q, 20 * q * q, 18 * q * q, 4.0 + 5.0 * (1 - q)); put(p[0], p[1], p[2] + 0.15, 3.2 * q, 2.9 * q, 2.5 * q, 13.0); } }
          // lock-on / build-up: a glint at the edge of the picture: a hard point of light with a thin flare through it
          for (const gz of FX.glints) {
            const e = Math.sin(Math.PI * Math.min(1, gz.k)), k2 = e * e * (0.75 + 0.25 * Math.sin(gz.k * 40)), c = gz.col;
            // the glint sits at the EDGE OF THE PICTURE wherever the face has been moved to: its place is worked back
            // through the move (hw / hh: half the picture's width / height at the glint's depth), its size is not scaled
            const gzz = 1.0, hh = Math.tan(VIEW.fov / 2) * (cam[2] - gzz), hw = hh * G.W / G.H;
            const gx = (gz.side * 1.12 * back - pox * hw) / ps, gy = VIEW.targetY + (gz.y * back - poy * hh) / ps, gsz = gz.size / ps;
            put(gx, gy, gzz, (c[0] * 0.3 + 0.7) * 16 * k2, (c[1] * 0.3 + 0.7) * 16 * k2, (c[2] * 0.3 + 0.7) * 16 * k2, gsz * 3.2);
            put(gx, gy, gzz, c[0] * 2.2 * k2, c[1] * 2.2 * k2, c[2] * 2.2 * k2, gsz * 13);
            for (let j = 1; j <= 16; j++) { const f = 1 - j / 17, br = 3.2 * f * f * k2, o2 = j * 0.028 * gsz * (0.6 + 0.4 * e); put(gx + o2, gy, gzz, c[0] * br, c[1] * br, c[2] * br, (1.5 * f + 0.5) / ps); put(gx - o2, gy, gzz, c[0] * br, c[1] * br, c[2] * br, (1.5 * f + 0.5) / ps); if (j <= 6) { put(gx, gy + o2 * 0.6, gzz, c[0] * br, c[1] * br, c[2] * br, (1.2 * f + 0.4) / ps); put(gx, gy - o2 * 0.6, gzz, c[0] * br, c[1] * br, c[2] * br, (1.2 * f + 0.4) / ps); } }
          }
          gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fxData.subarray(0, n * 7));
          pFx.use().u('uViewProj', vp).u('uPx', G.H * 0.066 * ps); gl.bindVertexArray(fxVao); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.POINTS, 0, n); gl.enable(gl.DEPTH_TEST);
        }
        const late = veiled && (S.pts && S.pts.n > 0 || V9 && V9.render); if (late) G.worldVeil.keep();      // VANISH: the same for a style drawn on top
        // V9 MELT (mask-melt.js; S.pts not given = nothing changes): its drips, threads, pool and embers, plain points of light in the picture's own space
        if (S.pts && S.pts.n > 0 && FH) { const nP = Math.min(FXMAX, S.pts.n); gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, S.pts.data.subarray(0, nP * 7)); pFx.use().u('uViewProj', vp).u('uPx', G.H * 0.066 * ps); gl.bindVertexArray(fxVao); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.POINTS, 0, nP); gl.enable(gl.DEPTH_TEST); }
        if (V9 && V9.render && FH) { V9.render({ G, gl, vp, vp0, proj, model, cam, sc, ps, core, time: t, audio: A, kicks: S.kicks, hits: S.hits, palette: PAL, fx: FX, VIEW, faceK: FK }); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
        if (late) G.worldVeil.lay(away, S.tear);
        gl.disable(gl.BLEND); gl.depthMask(true);
        // V8: the stage (goo, fire, sparks, puppets ...) is drawn into the same HDR scene, so it blooms with the face
        if (S.v8 && S.v8.render) S.v8.render({ G, gl, vp, vp0, proj, model, cam, sc, ps, pox, poy, core, time: t, audio: A, kicks: S.kicks, palette: PAL, VIEW });
      }
      // V9 HANDS (mask-hands.js; S.hfx not given = nothing changes): his hands and the visual between them, in front of the face, in the same HDR scene
      // (galaxy fix 1, C1) the layer guards itself; an error that still comes out of it must not stop this frame before endScene: said once, the scene bound again
      if (S.hfx && S.hfx.render) { try { S.hfx.render({ G, gl, vp, hx, hy, sc, time: t }); } catch (e) { if (!hfxErr) { hfxErr = String(e); if (root.console) root.console.warn('V9 HANDS (draw):', e); } try { gl.bindVertexArray(null); G.bindScene(); } catch (e2) { /* a lost context */ } } gl.disable(gl.BLEND); gl.depthMask(true); }
      gl.bindVertexArray(null);
      const post = v2 ? { bloom: v2.bloom, exposure: 1.0, cool: BGI === 2 ? 1 : 0 } : look === 'chrome' ? { bloom: 0.38, exposure: 1.0 } : look === 'particles' ? { bloom: 0.40, exposure: 1.0 } : look === 'obsidian' ? { bloom: 0.42, exposure: 1.0 } : { bloom: 0.1, exposure: 1.0 };
      if (V9 && V9.post) Object.assign(post, V9.post);
      if (S.bgx && S.bgx.cool && bgStyle === 1) post.cool = 1;      // SCENE BACKGROUNDS: a natural-colour scene (sea, sky, snow) keeps its blue darks
      if(S.roomCool)post.cool=S.roomCool(post.cool||0);
      G.endScene({ ...post, time: S.still ? 0.37 : t, vignette: 0.55, grain: 1.5 / 255 });
    }
    return { draw, VIEW, VISUALIZERS: VIZ_NAMES.slice(), BACKGROUNDS: BG_NAMES.slice(), lastView: () => LASTV };
  }
  root.VTMaskLooks = { create };
})(typeof globalThis !== 'undefined' ? globalThis : self);
