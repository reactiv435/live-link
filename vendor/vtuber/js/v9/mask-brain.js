// REACTIVE CORE and CLASSIC: the working brain (Ryan, Dec 23, 76). Dec 31: "it doesn't look like his brain": it now lies INSIDE his
// head. The skull carries on over the top and is broken open (mask-crown.js: thick edge, clamps, nerves); two halves with
// real folds fill it, dark in the furrows and wet on top. Nerves run over the edge into the temples and the brow, and a
// neuron that fires runs on into the face. The gear Ryan asked for on Core is a toothed ring let into the skull; a kick
// clicks it one tooth. Kicks swell the brain, bass glows in the folds.
// Dec 24 evening (66 to 69): it never steps aside. A spell or a high hype level makes all of it brighter.
//   VTMaskBrain.on(G, base) -> { load, sort, step, skull, draw }   used by mask/mask-v9.js for the Core look only
//   VTMaskBrain.light(G, base) -> { load, draw }                   used by mask/mask-looks.js for Classic only
//   VTMaskBrain.status() -> { ready, failed, tries }               a load that failed is tried again by itself; the desk may say so
//   RVMaskParts.brain = false (before the look is picked): the closed head of points, exactly as before
// Sizes are head units: 1 = the distance between the eyes, y up, z to the camera. Model: masks/classic/brain (bake.py, pack.py).
(function (root) {
  'use strict';
  const K = root.VTMaskCrown || (typeof require === 'function' ? require('./mask-crown.js') : null); if (!K) return;
  const TEETH = 24, TOOTH = Math.PI * 2 / TEETH, SEAT = [1, 0, 0, 1], SPARKS = 7;      // at most so many small arcs at a time
  const SPELL = new Set(['fire', 'lightning', 'void', 'star', 'mech', 'wings', 'vanish']), AGAIN = [2500, 8000, 20000, 45000, 90000];
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
  const seat = K.seat, above = K.above;

  /** the model, as [place in the skull's round space, normal on the head, openness, height] per corner */
  function shape(meta, buf) {
    const n = meta.points, s16 = new Int16Array(buf, 0, n * 8), v = new Float32Array(n * 8);
    for (let i = 0; i < n * 8; i++) v[i] = s16[i] / (i % 8 < 3 ? meta.posScale : 32000);
    // it is set down into the skull: lower along the wall, most of all behind his forehead, and the halves lie close together
    for (let i = 0; i < n; i++) {
      const o = i * 8, x = v[o], a = Math.abs(x); v[o] -= 0.90 * x * Math.exp(-a / 0.15);
      const r = Math.hypot(v[o], v[o + 1], v[o + 2]) || 1, ph = Math.atan2(v[o], v[o + 2]), k = 1 - (0.016 + 0.62 * K.front(ph)) * smooth(1 - (K.edge(ph) - Math.acos(Math.min(1, v[o + 1] / r))) / 0.30); v[o] *= k; v[o + 1] *= k; v[o + 2] *= k;
    }
    for (let i = 0; i < n; i++) { const o = i * 8, r = Math.hypot(v[o], v[o + 1], v[o + 2]) || 1; v[o + 6] *= 1 - 0.72 * K.cast(Math.acos(Math.min(1, v[o + 1] / r)), Math.atan2(v[o], v[o + 2])); }      // the wires' shadow on the folds under them
    return { parts: [{ name: 'halves', v, i: new Uint16Array(buf.slice(n * 16, n * 16 + meta.indices * 2)), halves: meta.halves }] };
  }

  /** the movement, from the music clock only (no graphics): gear, halves, glow, and how much magic is in it. It is always there. */
  function clock() {
    const s = { turn: 0, from: 0, to: 0, at: -9, open: 0, glow: 0, show: 1, magic: 0, beat: 0, kickAge: 99, last: null };
    const click = (t) => { s.from = s.to; s.to += TOOTH; s.at = t; };
    function step(t, kicks, bass, kind, hype = 0) {
      const dt = s.last === null ? 0 : Math.max(0, Math.min(0.1, t - s.last)); if (s.last !== null && t < s.last) s.at = t; s.last = t;
      const k = kicks && kicks[0] ? kicks[0] : [99, 0], fresh = k[0] >= 0 && k[0] < 0.25 && k[0] < s.kickAge - 1e-6; s.kickAge = k[0];
      if (s.at < -8) s.at = t;
      if (fresh && t - s.at >= 0.18) click(t); else if (k[0] > 2 && t - s.at >= 1) click(t);
      const q = clamp01((t - s.at) / 0.13), back = q < 0.7 ? 1.12 * smooth(q / 0.7) : 1.12 - 0.12 * smooth((q - 0.7) / 0.3); s.turn = s.from + (s.to - s.from) * back;
      const deep = Math.min(1, Math.max(0, bass) / 0.35); let o = 0;
      for (const h of kicks || []) if (h && h[0] >= 0 && h[0] < 0.34) o = Math.max(o, (h[0] < 0.04 ? h[0] / 0.04 : 1 - smooth((h[0] - 0.04) / 0.26)) * clamp01(h[1]));
      s.open = 5.5 * Math.PI / 180 * o * deep;
      const g = 0.25 + 0.75 * clamp01(bass); s.glow += (g - s.glow) * (1 - Math.exp(-dt / (g > s.glow ? 0.08 : 0.25)));
      const m = Math.max(SPELL.has(kind) ? 1 : kind === 'drawing' ? 0.6 : 0, 0.8 * clamp01(hype)); s.magic += (m - s.magic) * (1 - Math.exp(-dt / (m > s.magic ? 0.18 : 0.9)));
      s.beat = k[0] >= 0 && k[0] < 1 ? clamp01(k[1]) * Math.exp(-k[0] * 5) : 0;
      return s;
    }
    return { step, state: () => s };
  }

  /** the head's points above the seat move to the end of their block, so they can be left out: returns how many stay */
  function sort(B) {
    const keep = (i) => above(B.rest[i * 3], B.rest[i * 3 + 1], B.rest[i * 3 + 2]) < -0.05, order = [], count = {};
    for (const [name, a, n] of [['face', 0, B.nFace], ['dome', B.nFace, B.nDome]]) { const yes = [], no = []; for (let i = a; i < a + n; i++) (keep(i) ? yes : no).push(i); count[name] = yes.length; for (const i of yes) order.push(i); for (const i of no) order.push(i); }
    for (const [key, w] of [['tri', 3], ['bary', 3], ['rn', 4], ['rest', 3], ['tx', 4]]) { const src = B[key].slice(0, order.length * w), dst = B[key]; order.forEach((from, to) => { for (let c = 0; c < w; c++) dst[to * w + c] = src[from * w + c]; }); }
    return count;
  }

  const MAP = `
  vec3 toHead(vec3 u) { return vec3(0.0, 0.12, -0.92) + vec3(1.0835, 1.3987, 1.2411) * vec3(u.x, u.y * 0.9743701 - u.z * 0.2249511, u.y * 0.2249511 + u.z * 0.9743701); }`;
  const MAT = (root.RVMaterial && root.RVMaterial.MARK) || '';      // the shared material (js/v9/mask-material.js); without it the open head is drawn as before
  const VS = `#version 300 es
  precision highp float; layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNrm; layout(location = 2) in vec3 aOff; layout(location = 3) in vec2 aMat; uniform mat4 uModel, uViewProj; uniform float uKind, uOpen, uSide; out vec3 vN, vW, vP, vH, vA, vB; out vec2 vM;` + MAP + `
  void main() {
    vec3 h = aPos + aOff; const vec3 C = vec3(0.0, 0.12, -0.92), RR = vec3(1.0835, 1.3987, 1.2411); vA = vec3(dot(aNrm, normalize((aPos - C) / (RR * RR)))); vB = vec3(0.0);      // (aOff: how far his own face moved under this place; vA: how far a corner looks out of the head)
    if (uKind < 0.5) { vec3 u = aPos * (1.0 + 0.16 * uOpen * smoothstep(0.2, 0.9, aPos.y)); u.x += uSide * 0.10 * uOpen; h = toHead(u); vec3 d = normalize(aPos); mat3 M = mat3(uModel); vA = M * (toHead(vec3(1.0, 0.0, 0.0) - d * d.x) - C); vB = M * (toHead(vec3(0.0, 0.0, 1.0) - d * d.z) - C); }
    vec4 w = uModel * vec4(h, 1.0); vP = aPos; vH = h; vM = aMat; vW = w.xyz; vN = mat3(uModel) * aNrm; gl_Position = uViewProj * w;
  }`;
  // the nerves: pulses that run along the brain's own arteries (path: how much of one is here), and single cells that flash
  const NERVE = `
  uniform float uTime, uBeat, uMagic;
  float nh(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float nz(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(nh(i), nh(i + vec3(1, 0, 0)), f.x), mix(nh(i + vec3(0, 1, 0)), nh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(nh(i + vec3(0, 0, 1)), nh(i + vec3(1, 0, 1)), f.x), mix(nh(i + vec3(0, 1, 1)), nh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  vec2 nerve(vec3 p, float path, float a) {
    vec3 q = p + 20.0; float way = dot(p, vec3(1.3, 2.1, 2.9)) + a * 1.3;
    float run = pow(0.5 + 0.5 * sin(way * 5.2 - uTime * (3.4 + 2.6 * uMagic)), 9.0) + 0.6 * pow(0.5 + 0.5 * sin(way * 3.7 + uTime * 2.3 + a * 5.0), 14.0);
    vec3 c = floor(q * 7.0); float h = nh(c), s = uTime * (0.9 + 0.8 * h) + h * 9.0, on = step(0.90 - 0.10 * uMagic - 0.06 * uBeat, nh(c + floor(s) * 3.7)), near = length(fract(q * 7.0) - 0.5);
    return vec2(path * (0.10 + run * (0.85 + 0.9 * uBeat)), on * exp(-fract(s) * 5.0) * smoothstep(0.34, 0.03, near)) * (1.0 + 1.5 * uMagic);
  }`;
  // uKind: 0 brain, 1 the broken edge, 2 clamps, 3 nerves. uCore: 1 = black chrome and bronze, 0 = ruby enamel, gold and bone
  const FS = `#version 300 es
  precision highp float; in vec3 vN, vW, vP, vH, vA, vB; in vec2 vM; uniform mat4 uModel; uniform vec3 uCam; uniform float uGain, uShow, uGlow, uKind, uCore; uniform sampler2D uVes; out vec4 o;` + MAT + NERVE + K.GLSL + `
  const vec3 KEY = vec3(-0.500, 0.720, 0.480), WARM = vec3(0.860, 0.220, 0.460);
  float ggx(vec3 N, vec3 V, vec3 L, float r) { vec3 H = normalize(V + L); float a = r * r, h = max(dot(N, H), 0.0), d; a *= a; d = h * h * (a - 1.0) + 1.0; return a / (4.0 * d * d) * clamp(dot(N, L), 0.0, 1.0); }
  float room(vec3 r) { float w = smoothstep(0.62, 0.90, dot(r, KEY)), s = smoothstep(0.88, 0.97, dot(r, WARM)); return 0.05 + 0.10 * clamp(r.y * 0.5 + 0.5, 0.0, 1.0) + w + 0.45 * s; }
  vec3 metal(vec3 c, vec3 N, vec3 V, float r) { return c * (0.10 + 0.55 * max(dot(N, KEY), 0.0) + 0.85 * room(reflect(-V, N)) + 0.8 * ggx(N, V, KEY, r) + 0.5 * ggx(N, V, WARM, r)); }
#ifdef RV_MAT
  // THE OPEN HEAD IN REAL MATERIALS (js/v9/mask-material.js, Classic): wet living tissue, spongy bone, worn gold, nerves. The folds' depth and
  // openness are baked into the model, vessels and slopes of its skin come from core-brain-v.jpg, the metal's and bone's grain from detail-tissue.
  in vec4 vPre; in float vBlot;      // worked out at the brain's corners (60 000 triangles: they lie as close as the dots): inside the edge, cosine of the way round, age, fine grain; blotches
  vec3 finely(vec3 at, vec3 Nm, float s, float k, out float dr) {
    dr = 0.0; if (uMatK.y < 0.003 || uMatK.z < 0.01) return vec3(0.0); vec3 w = pow(abs(Nm), vec3(4.0)); w /= w.x + w.y + w.z; vec3 a = texture(uMatDet, at.zy * s + 0.31).xyz, b = texture(uMatDet, at.xz * s + 0.67).xyz, c = texture(uMatDet, at.xy * s).xyz;
    vec3 d = vec3(0.0, a.y - 0.502, a.x - 0.502) * w.x + vec3(b.x - 0.502, 0.0, b.y - 0.502) * w.y + vec3(c.xy - 0.502, 0.0) * w.z; dr = uMatShow.y == 8 ? 0.0 : dot(vec3(a.z, b.z, c.z) - 0.502, w) * uMatK.y;
    return uMatShow.y == 8 ? vec3(0.0) : d * (2.0 * k * uMatK.y);
  }
  Surf goldOf(vec3 N, float dr, float worn, float ao) {
    Surf q = surf(); q.Ng = q.N = N; q.T = normalize(cross(vec3(0.0, 1.0, 0.13), N)); q.metal = 1.0; q.ao = ao; q.base = mix(vec3(0.915, 0.540, 0.175), vec3(0.330, 0.125, 0.034), worn); q.rough = clamp(0.29 + 0.26 * worn + dr, 0.2, 0.8); return q;
  }
  /** the open cells of broken bone: xy = which way out of the next hole, z = how deep inside one (0..1) */
  vec3 cells(vec2 p) {
    vec2 g = floor(p), f = p - g, to = vec2(1.0); float best = 9.0, id = 0.0; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 o = vec2(float(i), float(j)); vec3 at = vec3(g + o, 3.0); vec2 d = o + 0.15 + 0.70 * vec2(nh(at), nh(at + 9.0)) - f; float k = dot(d, d); if (k < best) { best = k; to = d; id = nh(at + 17.0); } }
    float r = 0.07 + 0.46 * id * id, l = sqrt(best); return vec3(to / max(l, 1e-3), smoothstep(r + 0.14, r - 0.14, l));
  }
  vec3 openHead(vec3 N, vec3 V, float heat, float fr) {
    vec3 Nm = transpose(mat3(uModel)) * N, p = vec3(0.0), c = vec3(0.0); if (uKind > 0.5) p = crownPolar(vH); float in0 = uKind < 0.5 ? vPre.x : crownEdge(p.z) - p.y, dr; if (uKind < 0.5 && in0 < -0.55) return c; Surf q = surf();      // (far under the skull nobody ever sees it)
    q.Ng = N; q.T = normalize(cross(vec3(0.0, 1.0, 0.13), N));
    if (uKind < 0.5) {
      float ahead = smoothstep(0.30, 0.95, vPre.y), h = vM.y, wall = smoothstep(-0.03 + 0.045 * ahead, 0.20 + 0.075 * ahead, in0) * (0.35 + 0.65 * smoothstep(0.012, 0.075, abs(vP.x))), ao = uMatShow.y == 6 ? 1.0 : pow(max(vM.x, 0.0), 1.9) * (0.08 + 0.92 * wall), l = max(length(vP.xz), 1e-4), age = vPre.z, top = smoothstep(0.30, 0.75, h);
      vec2 uv = vP.xz / l * atan(l, vP.y) * 1.06 + 0.37; vec3 t = texture(uVes, uv).xyz * 2.0 - 1.004, up = normalize(cross(vB, vA)); float face = smoothstep(0.52, 0.86, abs(dot(N, up)) / max(length(up), 0.5)); t *= face;
      // seen from the top the picture lies flat on it; where a fold turns down to the front or the side it is laid on again from there
      vec3 nH = abs(Nm); nH /= max(nH.x + nH.y + nH.z, 1e-4); float side = 1.0 - face, ws = smoothstep(0.35, 0.65, nH.x / max(nH.x + nH.z, 1e-3)); bool lite = uMatK.z < 0.01; vec3 t2 = vec3(0.0); if (!lite && side > 0.02) t2 = (mix(textureLod(uVes, vH.xy * 1.15 + 0.13, 1.0), textureLod(uVes, vH.zy * 1.15 + 0.61, 1.0), ws).xyz * 2.0 - 1.004) * side; if (uMatShow.y == 3) t2.xy = vec2(0.0);
      float fine = vPre.w, blot = vBlot, art = clamp(t.z * 1.3, 0.0, 1.0), ven = clamp(-t.z * 1.3, 0.0, 1.0), art2 = clamp(t2.z * 1.3, 0.0, 1.0), ven2 = clamp(-t2.z * 1.3, 0.0, 1.0), soft = lite ? 0.0 : clamp(texture(uVes, uv, 4.0).z * 2.0 - 1.0, 0.0, 1.0) * face;
      if (uMatShow.y == 3) t.xy = vec2(0.0); q.N = normalize(N + (vA * t.x + vB * t.y) * (0.60 + 1.05 * top)); q.N = normalize(q.N + mat3(uModel) * mix(vec3(t2.x, t2.y, 0.0), vec3(0.0, t2.y, t2.x), ws) * 0.75 / max(length(vB), 0.2)); q.base = mix(vec3(0.045, 0.0022, 0.0036), vec3(0.350, 0.034, 0.031), h * h * (1.6 - 0.6 * h)) * (0.62 + 0.76 * age) + vec3(0.17, 0.070, 0.048) * smoothstep(0.55, 1.0, h) * (1.0 - 0.5 * age); q.base = mix(q.base, vec3(0.070, 0.0055, 0.0150), ven * 0.80 * top); q.base = mix(q.base, vec3(0.44, 0.011, 0.0075), art * 0.75);
      q.base = mix(q.base, q.base * mix(vec3(0.42, 0.34, 0.50), vec3(1.22, 1.45, 1.20), smoothstep(0.25, 0.75, blot)), 0.55 + 0.45 * side); q.base = mix(q.base, vec3(0.045, 0.0040, 0.0140), min(1.0, ven2 * 1.1) * 0.85); q.base = mix(q.base, vec3(0.40, 0.010, 0.0075), art2 * 0.70); q.base *= 1.0 - (0.30 + 0.45 * side) * smoothstep(0.86, 0.30, h);      // blotches, and darker down into the creases
      if (uMatShow.y == 1) q.base = vec3(0.21, 0.028, 0.025); q.rough = clamp(0.36 + 0.30 * smoothstep(0.30, 0.68, age) + 0.16 * side * (fine - 0.35), 0.25, 0.8); q.ao = ao; q.skin = uMatShow.y == 7 ? 0.0 : 1.0; q.thin = 0.10; q.f0 = 0.028; q.coat = mix(0.45, 1.0, smoothstep(0.2, 0.6, h)) * mix(0.5, 1.0, wall) * mix(0.55, 1.0, smoothstep(0.85, 0.45, age)) * mix(1.0, smoothstep(0.30, 0.62, fine), 0.55); q.coatR = clamp(0.085 + 0.20 * age * age - 0.03 * max(art, ven), 0.06, 0.5); q.shade = mix(0.12, 1.0, wall) * mix(0.35, 1.0, vM.x);
      c += vec3(0.95, 0.045, 0.008) * heat * 0.62 * smoothstep(0.45, 0.03, h) * (0.30 + 0.70 * wall);      // the bass glows deep in the furrows
      vec2 e = nerve(vP, art, age), f = vec2(0.0); if (!lite) f = nerve(vP, soft, age); c += (vec3(1.0, 0.22, 0.035) * min(e.x, 1.4) * 1.0 + vec3(1.0, 0.74, 0.36) * pow(clamp(e.x, 0.0, 2.4), 2.2) * 0.8 + vec3(1.0, 0.13, 0.015) * f.x * 0.50) * (0.35 + 0.65 * ao) + vec3(1.0, 0.36, 0.08) * e.y * 0.8 + vec3(0.62, 0.030, 0.012) * uMagic * (0.12 + 0.5 * fr);
    } else {
    vec3 fine = finely(vH, Nm, 1.7, 1.0, dr); N = normalize(N + mat3(uModel) * fine * 0.6);
    if (uKind < 1.5) {
      float l = vM.x, big = nz(vH * 13.0 + 9.0), veil = 1.0 - 0.72 * max(vM.y, 0.0);
      if (vM.y < -0.5) {      // the dark skin between the halves: wet, with its own vessels
        vec3 t = texture(uVes, vP.zy * 0.9 + vP.x * 3.0).xyz * 2.0 - 1.004; float up = smoothstep(1.6, 1.2, l) * (0.25 + 0.75 * smoothstep(0.35, 0.05, p.y)); q.N = normalize(N + vec3(t.x, 0.0, t.y) * 0.8); q.base = mix(vec3(0.070, 0.0058, 0.0066), vec3(0.020, 0.002, 0.005), clamp(-t.z * 1.3, 0.0, 1.0)) + vec3(0.12, 0.005, 0.004) * clamp(t.z * 1.3, 0.0, 1.0); q.rough = 0.5; q.f0 = 0.028; q.wet = 0.45 * smoothstep(0.35, 0.75, nz(vH * 21.0)); q.coatR = 0.32; q.ao = 0.6 * up; q.shade = 0.55 * up; c = vec3(0.55, 0.020, 0.005) * heat * 0.05; }
      else if (l < 0.145) { q.N = N; q.base = mix(vec3(0.115, 0.0062, 0.0066), vec3(0.040, 0.0034, 0.0050), big); q.rough = 0.34; q.f0 = 0.022; q.coat = 1.0; q.coatR = clamp(0.20 + 0.3 * big + dr, 0.1, 0.5); q.shade = veil; c = vec3(1.0, 0.075, 0.018) * heat * 0.06; }
      else if (l < 0.29) { q = goldOf(N, dr, 0.25 + 0.6 * big, 0.75); q.shade = veil; }
      else {      // spongy bone: open cells with a floor in the shade, a hard pale shell above them, blood towards the inside
      float deep = smoothstep(0.92, 1.25, l), open = smoothstep(0.40, 0.49, l) * smoothstep(0.84, 0.70, l), a = p.z * 0.95 * max(sin(p.y), 0.4); float worn = nz(vH * 5.0 + 13.0); vec2 bp = vec2(a * 50.0, l * 11.0) * (0.75 + 0.55 * step(0.52, worn)) + 1.7 * vec2(nz(vH * 11.0), nz(vH * 11.0 + 5.0)); float px = length(fwidth(bp)); open *= mix(0.25, 1.0, smoothstep(0.30, 0.55, worn)) * smoothstep(1.1, 0.35, px); vec3 cv = cells(bp); float pore = cv.z * open * smoothstep(0.34, 0.62, nz(vH * 8.0 + 2.0) + 0.16), stain = smoothstep(0.30, 0.72, nz(vH * 7.0 + 21.0) * 0.6 + big * 0.4);
      vec3 Ta = normalize(mat3(uModel) * vec3(cos(p.z), 0.0, -sin(p.z))), Tb = cross(N, Ta); q.N = normalize(N + (Ta * cv.x + Tb * cv.y) * (3.6 * cv.z * (1.0 - cv.z) * open));
      q.base = mix(vec3(0.56, 0.385, 0.240), vec3(0.235, 0.050, 0.030), sat(0.85 * stain + 0.75 * smoothstep(0.62, 1.0, l) * (0.35 + 0.65 * big))) * (0.78 + 0.44 * nz(vH * 58.0)); q.base *= mix(1.0, 0.62, smoothstep(0.42, 0.50, l) * smoothstep(0.62, 0.50, l)); q.base = mix(q.base, vec3(0.150, 0.0120, 0.0090), smoothstep(0.48, 0.62, stain * 0.7 + 0.45 * smoothstep(0.55, 0.95, l)) * open * 0.75); q.base = mix(q.base, vec3(0.055, 0.0060, 0.0050), 0.95 * pore);      // a hard pale shell with a dark step under it, blood standing in the low places
      q.base = mix(q.base, vec3(0.055, 0.0040, 0.0040), deep);
      q.rough = mix(0.60 + dr, 0.45, deep); q.ao = (1.0 - 0.75 * pore) * (1.0 - 0.35 * open) * mix(1.0, 0.10, smoothstep(0.62, 1.35, l)); q.shade = (1.0 - 0.80 * smoothstep(0.75, 1.1, l)) * (1.0 - 0.75 * pore) * veil; q.skin = 0.6; q.thin = 0.25; q.wet = max(max(0.55 * smoothstep(0.55, 1.0, l), 0.8 * pore), 0.7 * stain); q.coatR = 0.28; if (uMatShow.y == 6) q.ao = 1.0;
      c = vec3(1.0, 0.075, 0.018) * heat * (0.42 * smoothstep(0.45, 1.0, l) * exp(-max(l - 1.0, 0.0) * 2.6) * (0.35 + 0.65 * big));      // the brain's own light on the inside of the edge
      }
    } else if (uKind < 2.5) { float under = 0.25 + 0.75 * smoothstep(-0.5, 0.7, vA.x); q = goldOf(N, dr, smoothstep(0.35, 0.75, nz(vH * 21.0 + 40.0)), 0.85 * under); q.shade = under; c = vec3(1.0, 0.08, 0.02) * heat * 0.16 * smoothstep(0.45, 0.9, vM.x); }
    else {      // the wires and nerves: round strands. They glow from within, so the light keeps their form
      float s = vM.x, id = floor(vM.y + 0.01), gold = step(0.25, fract(vM.y + 0.01)), run = fract(s * 0.85 - uTime * (0.42 + 0.05 * mod(id, 3.0)) - id * 0.37), fire = exp(-sq((run - 0.5) / 0.055)) * (0.55 + 0.9 * uBeat + 0.8 * uMagic) + 0.10 * uBeat * exp(-s * 1.6), under = 0.10 + 0.90 * smoothstep(-0.55, 0.80, vA.x), ao = under * (0.30 + 0.70 * max(smoothstep(-0.10, 0.03, -in0), smoothstep(0.04, 0.20, in0)));
      if (gold > 0.5) q = goldOf(N, dr, 0.55 * nz(vH * 60.0), ao); else { q.N = N; q.base = vec3(0.310, 0.026, 0.022); q.rough = 0.45; q.skin = 0.5; q.thin = 0.25; q.wet = 0.9; q.coatR = 0.20; q.ao = ao; } q.shade = under;
      fire *= sq(sq(clamp(dot(N, V), 0.0, 1.0))); c = (vec3(1.0, 0.20, 0.035) * 1.5 + vec3(1.0, 0.66, 0.30) * 1.5 * fire) * fire; } }
    return c + material(q, V);      // one light for tissue, bone, gold and nerves
  }
#endif
  void main() {
    if (uKind > 0.5 && uKind < 1.5 && vM.x > 1.2 && vM.y > -0.5 && vH.y < 0.5 && vH.z > -0.6) discard;      // (the inner wall came out through the face in the deep corners beside the nose)
    if (uShow < 0.999 && nh(floor(vP * 95.0) + 7.0) > uShow) discard;
    vec3 N = normalize(vN), V = normalize(uCam - vW), c; if (dot(N, V) < 0.0) N = -N; float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0), heat = uGlow * uGlow + 0.7 * uMagic;
#ifdef RV_MAT
    vec3 real = uMatK.x > 0.001 ? openHead(N, V, heat, fr) : vec3(0.0); if (uMatK.x > 0.999) { o = vec4(real * uGain, 1.0); return; }
#endif
    if (uKind < 0.5) {
      // it lies in a hole: darker the nearer it is to the wall
      vec3 p = crownPolar(vH); float ahead = smoothstep(0.30, 0.95, cos(p.z)), in1 = smoothstep(-0.02 + 0.065 * ahead, 0.17 + 0.105 * ahead, crownEdge(p.z) - p.y), h = vM.y, ao = vM.x * (0.35 + 0.65 * vM.x) * (0.05 + 0.95 * in1) * (0.22 + 0.78 * smoothstep(0.08, 0.62, h)) * (0.35 + 0.65 * smoothstep(0.012, 0.075, abs(vP.x)));      // (and dark in the cleft)
      ao *= 1.0 - 0.80 * uCore * ahead * smoothstep(0.34, 0.12, crownEdge(p.z) - p.y);      // Core's edge is thicker, with a ring in it: in front the brain rises out of its shadow
      // its thin skin (mask/v9/core-brain-v.jpg): slopes of vessels and grain; blue over the middle: arteries, under it: veins
      float l = max(length(vP.xz), 1e-4), patch_ = nz(vH * 4.3 + 31.0); vec2 uv = vP.xz / l * atan(l, vP.y) * 1.06 + 0.37; vec3 t = texture(uVes, uv).xyz * 2.0 - 1.004, up = normalize(cross(vB, vA)); float face = smoothstep(0.52, 0.86, abs(dot(N, up)) / max(length(up), 0.5)); t *= face;
      // seen from the top the picture lies flat on it; where a fold turns down to the front or the side it is laid on again from there
      vec3 nH = abs(vN * mat3(uModel)); nH /= max(nH.x + nH.y + nH.z, 1e-4); float wall = 1.0 - face, ws = nH.x / max(nH.x + nH.z, 1e-3); ws = smoothstep(0.35, 0.65, ws); vec3 t2 = mix(texture(uVes, vH.xy * 1.15 + 0.13), texture(uVes, vH.zy * 1.15 + 0.61), ws).xyz * 2.0 - 1.004; t2 *= wall;
      float fine = nz(vH * 27.0 + 11.0), blot = nz(vH * vec3(11.0, 13.0, 11.0) + 3.0); float art = clamp(t.z * 1.3, 0.0, 1.0), ven = clamp(-t.z * 1.3, 0.0, 1.0), art2 = clamp(t2.z * 1.3, 0.0, 1.0), ven2 = clamp(-t2.z * 1.3, 0.0, 1.0), soft = clamp(texture(uVes, uv, 4.0).z * 2.0 - 1.0, 0.0, 1.0) * face, top = smoothstep(0.30, 0.75, h);
      N = normalize(N + (vA * t.x + vB * t.y) * (0.35 + 0.65 * top)); N = normalize(N + mat3(uModel) * mix(vec3(t2.x, t2.y, 0.0), vec3(0.0, t2.y, t2.x), ws) * 0.75 / max(length(vB), 0.2)); float rough = 0.30 + 0.34 * smoothstep(0.30, 0.68, patch_) + 0.12 * (1.0 - h) - 0.05 * max(art, ven) + 0.16 * wall * (fine - 0.35);
      vec3 alb = mix(vec3(0.040, 0.002, 0.003), vec3(0.56, 0.058, 0.046), h * h * (1.6 - 0.6 * h)) * (0.70 + 0.60 * patch_) + vec3(0.24, 0.105, 0.070) * smoothstep(0.55, 1.0, h) * (1.0 - 0.5 * patch_); alb = mix(alb, vec3(0.050, 0.004, 0.014), min(1.0, ven * 1.2) * 0.85 * top); alb = mix(alb, vec3(0.50, 0.012, 0.008), art * 0.75);
      alb = mix(alb, alb * mix(vec3(0.42, 0.34, 0.50), vec3(1.22, 1.45, 1.20), smoothstep(0.25, 0.75, blot)), 0.55 + 0.45 * wall); alb = mix(alb, vec3(0.045, 0.004, 0.014), min(1.0, ven2 * 1.1) * 0.85); alb = mix(alb, vec3(0.42, 0.010, 0.008), art2 * 0.70); alb *= 1.0 - (0.30 + 0.45 * wall) * smoothstep(0.86, 0.30, h);      // (blotches, and darker down into the creases)
      float nl = clamp((dot(N, KEY) + 0.18) / 1.18, 0.0, 1.0), wet = mix(1.0, 0.25 + 3.0 * smoothstep(0.40, 0.70, fine), 0.50 + 0.50 * wall);      // (the wet light breaks up)
      c = alb * (0.08 + 1.34 * nl) * ao + vec3(1.0, 0.86, 0.76) * wet * (0.16 * min(ggx(N, V, KEY, rough), 14.0) + 0.04 * ggx(N, V, KEY, 0.66)) * ao + vec3(1.0, 0.42, 0.15) * 0.13 * wet * min(ggx(N, V, WARM, rough), 12.0) * ao + vec3(0.55, 0.05, 0.02) * fr * 0.24 * ao;
      c += vec3(0.95, 0.040, 0.008) * heat * (0.02 + 0.40 * smoothstep(0.36, 0.04, h) * smoothstep(0.0, 0.22, h)) * (0.20 + 0.80 * in1);      // the bass glows in the furrows
      vec2 e = nerve(vP, art, patch_), f = nerve(vP, soft, patch_); c += (vec3(1.0, 0.22, 0.035) * min(e.x, 1.4) * 1.1 + vec3(1.0, 0.74, 0.36) * pow(min(e.x, 2.4), 2.2) * 0.9 + vec3(1.0, 0.13, 0.015) * f.x * 0.55) * (0.35 + 0.65 * ao) + vec3(1.0, 0.36, 0.08) * e.y * 0.9 + vec3(0.62, 0.030, 0.012) * uMagic * (0.12 + 0.5 * fr);
    } else if (uKind < 1.5) {
      float l = vM.x, g = nz(vH * 30.0 + 40.0) * 0.6 + nz(vH * 75.0 + 40.0) * 0.4, nl = max(dot(N, KEY), 0.0), ahead = 0.0;
      vec3 bone = vec3(0.58, 0.40, 0.25) * (0.45 + 0.85 * g) * (1.0 - 0.72 * smoothstep(0.55, 1.05, l)), shell = mix(vec3(0.34, 0.004, 0.006), vec3(0.014, 0.011, 0.010), uCore);
      float spongy = smoothstep(0.41, 0.50, l) * smoothstep(0.76, 0.66, l), pore = spongy * smoothstep(0.58, 0.36, nz(vH * 105.0 + 5.0) * 0.65 + nz(vH * 48.0 + 2.0) * 0.35); bone *= mix(vec3(0.90, 0.72, 0.50), vec3(0.60, 0.34, 0.20), spongy); bone = mix(bone, vec3(0.26, 0.020, 0.012), 0.60 * smoothstep(0.72, 1.0, l) * smoothstep(0.35, 0.65, nz(vH * 9.0 + 7.0)));
      vec3 cutc = bone * (0.10 + 0.95 * nl) + vec3(1.0, 0.85, 0.66) * 0.10 * ggx(N, V, KEY, 0.5);
      if (uCore > 0.5) {      // old iron: rust in the recesses, bare and bright where it is worn
        // hammered and pitted: its relief turns the light
        float hi = 0.65 * nz(vH * 23.0 + 3.0) + 0.35 * g; vec3 px = dFdx(vW), py = dFdy(vW), r1 = cross(py, N), r2 = cross(N, px); float dt = dot(px, r1); N = normalize(abs(dt) * N - 0.030 * sign(dt) * (dFdx(hi) * r1 + dFdy(hi) * r2) + N * 1e-9); nl = max(dot(N, KEY), 0.0);
        ahead = smoothstep(0.30, 0.95, cos(crownPolar(vH).z)); float pt = nz(vH * 12.0 + 9.0), worn = clamp(smoothstep(0.50, 0.40, l) + (1.0 - ahead) * exp(-pow((l - 0.90) / 0.055, 2.0)), 0.0, 1.0) * smoothstep(0.25, 0.60, g), rust = smoothstep(0.34, 0.56, 0.45 * g + 0.45 * pt + 0.20 * smoothstep(0.42, 0.80, l)) * (1.0 - 0.85 * worn), lit = clamp(nl + (g - 0.5) * 0.7, 0.0, 1.0); rust *= 1.0 - 0.45 * ahead * smoothstep(0.62, 0.40, pt);
        vec3 iron = metal(vec3(0.30, 0.165, 0.090) * (0.5 + 0.7 * g), N, V, 0.30 + 0.25 * g), rusty = mix(vec3(0.105, 0.022, 0.006), vec3(0.44, 0.130, 0.028), g * g * 1.5) * (0.12 + 1.05 * lit);
        cutc = mix(iron, rusty, rust) * (1.0 - 0.45 * smoothstep(0.75, 1.05, l)) + vec3(1.0, 0.72, 0.44) * worn * (0.06 + 0.42 * nl + 0.35 * room(reflect(-V, N))) * (1.0 - 0.60 * ahead);
        cutc *= mix(1.0, 0.25 + 1.3 * hi, 0.8) * (1.0 - (0.55 + 0.33 * ahead) * smoothstep(0.45, 0.88, l));      // its inner half turns down into the hole
        cutc += vec3(1.0, 0.56, 0.24) * (exp(-pow((l - 0.36) / 0.040, 2.0)) * 0.75 + ahead * 0.42 * exp(-pow((l - 0.965) / 0.030, 2.0))) * smoothstep(0.28, 0.68, hi) * (0.08 + 0.75 * nl);      // its lip catches the lamp, and thinly the corner where it turns down
      }
      cutc *= (1.0 - 0.72 * max(vM.y, 0.0)) * (1.0 - 0.80 * pore) * (1.0 - 0.50 * uCore * spongy);
      vec3 lac = shell * (0.15 + 0.9 * nl) + vec3(1.0, 0.86, 0.74) * 0.35 * ggx(N, V, KEY, 0.24) + vec3(1.0, 0.45, 0.14) * (mix(0.25, 0.95, uCore) * fr + mix(0.20, 0.60, uCore) * ggx(N, V, WARM, 0.3));
      c = mix(lac, metal(vec3(1.0, 0.50, 0.13), N, V, 0.3), smoothstep(0.13, 0.17, l)); c = mix(c, cutc, smoothstep(0.28, 0.33, l));
      float deep = smoothstep(1.0, 1.1, l); c = mix(c, vec3(0.045, 0.006, 0.004) * exp(-(l - 1.0) * 2.4) * (0.3 + nl), deep);
      if (vM.y < -0.5) {      // the dark skin between the halves: wet, with its own vessels, lit a little from below
        vec3 t = texture(uVes, vP.zy * 0.9 + vP.x * 3.0).xyz * 2.0 - 1.004; N = normalize(N + vec3(t.x, 0.0, t.y) * 0.8); float up = smoothstep(1.6, 1.2, l) * (0.25 + 0.75 * smoothstep(0.35, 0.05, crownPolar(vH).y));      // (dark, save at the crown)
       
        c = mix(vec3(0.060, 0.005, 0.006), vec3(0.020, 0.002, 0.005), clamp(-t.z * 1.3, 0.0, 1.0)) * (0.15 + 0.9 * max(dot(N, KEY), 0.0)) * up * (0.35 + 1.2 * nz(vH * vec3(26.0, 9.0, 9.0) + 4.0)) + vec3(0.16, 0.006, 0.005) * clamp(t.z * 1.3, 0.0, 1.0) * up + vec3(1.0, 0.62, 0.52) * 0.022 * min(ggx(N, V, KEY, 0.46), 5.0) * up * smoothstep(0.35, 0.75, nz(vH * 21.0)) + vec3(0.55, 0.020, 0.005) * heat * 0.05; o = vec4(c * uGain, 1.0); return;
      }
      c += vec3(1.0, 0.075, 0.018) * heat * (0.55 * smoothstep(0.35, 1.0, l) * exp(-max(l - 1.0, 0.0) * 2.6) * (0.4 + g)) * (1.0 - 0.82 * ahead);      // the brain's own light on the inside of the edge
    } else if (uKind < 2.5) {
      float g = nz(vH * 42.0 + 40.0); c = metal(mix(vec3(1.0, 0.40, 0.075), vec3(0.62, 0.30, 0.12), uCore) * (0.30 + 0.95 * g * g), N, V, 0.24 + 0.22 * g); c *= 0.30 + 0.70 * smoothstep(-0.5, 0.7, vA.x); c += vec3(1.0, 0.08, 0.02) * heat * 0.20 * smoothstep(0.45, 0.9, vM.x);
    } else {
      float s = vM.x, id = floor(vM.y + 0.01), gold = step(0.25, fract(vM.y + 0.01)), run = fract(s * 0.85 - uTime * (0.42 + 0.05 * mod(id, 3.0)) - id * 0.37), fire = exp(-pow((run - 0.5) / 0.055, 2.0)) * (0.55 + 0.9 * uBeat + 0.8 * uMagic) + 0.10 * uBeat * exp(-s * 1.6), nl = max(dot(N, KEY), 0.0);
      vec3 p = crownPolar(vH); float in1 = 0.25 + 0.75 * smoothstep(-0.10, 0.02, p.y - crownEdge(p.z)) + 0.6 * smoothstep(0.02, 0.18, crownEdge(p.z) - p.y);
      c = mix(vec3(0.42, 0.028, 0.022) * (0.10 + 0.9 * nl) + vec3(1.0, 0.82, 0.68) * 0.22 * ggx(N, V, KEY, 0.32), metal(vec3(1.0, 0.44, 0.10) * (0.65 + 0.5 * nz(vH * 60.0)), N, V, 0.26), gold) * min(in1, 1.0) * (0.10 + 0.90 * smoothstep(-0.55, 0.80, vA.x)) * (0.45 + 0.55 * smoothstep(0.05, 0.55, dot(N, V)));      // round: dark where it turns under and away
      fire *= pow(clamp(dot(N, V), 0.0, 1.0), 3.0); c += (vec3(1.0, 0.20, 0.035) * 1.5 + vec3(1.0, 0.66, 0.30) * 1.5 * fire) * fire;      // (it glows from within, so the wire stays round)
    }
#ifdef RV_MAT
    if (uMatK.x > 0.001) c = mix(c, real, uMatK.x);      // the maps have just come in
#endif
    o = vec4(c * uGain, 1.0);
  }`;
  // sparks that jump from place to place over it: no data, each one is made from its number and the time
  const BVS = `#version 300 es
  precision highp float; uniform mat4 uModel, uViewProj; uniform float uTime, uBeat, uMagic, uFade, uAsp; out vec2 vB;` + MAP + `
  float h(float a, float b) { return fract(sin(a * 127.1 + b * 311.7) * 43758.5453); }
  vec2 disc(float a, float b) { float t = 6.2831853 * h(a, b), r = sqrt(h(a + 3.0, b)); return vec2(cos(t), sin(t)) * 0.60 * r; }
  vec4 at(float u, vec2 a, vec2 b, float i, float g, float lift) {
    float s = sin(3.14159265 * u), k = floor(u * 12.0 + 0.5), z = floor(uTime * 16.0); vec2 q = mix(a, b, u), d = normalize(b - a + 1e-4); q += vec2(-d.y, d.x) * (sin(u * (7.0 + 6.0 * h(i, g + z)) + 6.28 * h(i, z)) * 0.10 + (h(i + k * 7.0, g + z) - 0.5) * 0.11) * length(b - a) * s;      // a long bend and a little shiver on it: a spark, not a saw
    float d2 = min(dot(q, q), 0.9), th = asin(sqrt(d2)), r = 0.958 - 0.125 * pow(th / 0.95, 2.2) + lift * s + (h(i + k * 3.0, g + z + 5.0) - 0.4) * 0.05 * length(b - a) * s;
    return uViewProj * (uModel * vec4(toHead(vec3(q.x, sqrt(1.0 - d2), q.y) * r), 1.0));
  }
  void main() {
    float i = float(gl_InstanceID), u = float(gl_VertexID >> 1) / 12.0, side = float(gl_VertexID & 1) * 2.0 - 1.0, s = uTime * (1.5 + 0.9 * h(i, 1.0)) + 7.0 * h(i, 2.0), g = mod(floor(s), 512.0), age = fract(s);
    float live = step(h(i, g + 9.0), 0.30 + 0.45 * uBeat + 0.60 * uMagic), k = live * uFade * smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.6) * (0.65 + 0.35 * h(i, floor(uTime * 24.0)));
    vec2 a = disc(i, g), b = disc(i + 50.0, g); b = a + (b - a) * min(1.0, 0.26 / max(length(b - a), 1e-3)); float lift = mod(i, 3.0) < 2.0 ? 0.004 : 0.012 + 0.022 * h(i, g + 4.0) * (1.0 + 1.2 * uMagic);      // two of three run through the folds, one jumps
    vec4 p = at(u, a, b, i, g, lift), q = at(u + (u < 0.99 ? 0.0834 : -0.0834), a, b, i, g, lift); vec2 d = (q.xy / q.w - p.xy / p.w) * vec2(uAsp, 1.0) * (u < 0.99 ? 1.0 : -1.0); d = normalize(d + 1e-6);
    p.xy += vec2(-d.y / uAsp, d.x) * side * (0.0050 + 0.0030 * uMagic) * p.w * sqrt(k) * (0.10 + 0.90 * smoothstep(0.0, 0.22, u) * smoothstep(1.0, 0.50, u));      /* it swells out of nothing and dies away in a thread */ if (k < 0.004) p = vec4(9.0, 9.0, 9.0, 1.0); vB = vec2(side, k * smoothstep(0.0, 0.10, u) * smoothstep(1.0, 0.72, u)); gl_Position = p;
  }`;
  const BFS = `#version 300 es
  precision highp float; in vec2 vB; uniform float uGain; out vec4 o; void main() { float x = vB.x * vB.x; o = vec4((vec3(1.0, 0.24, 0.05) * exp(-x * 2.6) * 0.8 + vec3(1.0, 0.86, 0.62) * exp(-x * 26.0) * 3.4) * vB.y * uGain, min(1.0, vB.y * exp(-x * 2.6))); }`;
  // the solid head behind the points, open above the seat
  const SVS = `#version 300 es
  precision highp float; in vec3 aPos; uniform mat4 uModel, uViewProj; uniform vec3 uC, uRad; out vec3 vH;
  void main() { vH = uC + aPos * uRad; gl_Position = uViewProj * (uModel * vec4(vH, 1.0)); }`;
  const SFS = `#version 300 es
  precision highp float; in vec3 vH; out vec4 o;` + K.GLSL + `
  void main() { if (crownCut(vH) > -0.045) discard; o = vec4(0.0, 0.0, 0.0, 1.0); }`;

  // both looks read one model, once. A failed read is tried again by itself: the show must not lose its brain to one slow moment
  // the picture of its skin. Without it the brain is there all the same, only plainer: this one never holds the show up
  const skin = (base) => { try { return fetch(base + 'core-brain-v.jpg').then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).catch(() => null); } catch (_) { return Promise.resolve(null); } };
  const paint = (gl, img) => {
    const t = gl.createTexture(), P = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v), X = gl.getExtension('EXT_texture_filter_anisotropic'); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    gl.generateMipmap(gl.TEXTURE_2D); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR); P(gl.TEXTURE_WRAP_S, gl.REPEAT); P(gl.TEXTURE_WRAP_T, gl.REPEAT); if (X) P(X.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.bindTexture(gl.TEXTURE_2D, null); return t;
  };
  const said = { ready: false, failed: '', tries: 0 }; let model1 = null;
  function open(base) {
    return model1 || (model1 = new Promise((done, no) => {
      const read = (n) => Promise.all([skin(base), fetch(base + 'core-brain.json').then((r) => { if (!r.ok) throw new Error('core-brain.json'); return r.json(); }), fetch(base + 'core-brain.bin').then((r) => { if (!r.ok) throw new Error('core-brain.bin'); return r.arrayBuffer(); })])
        .then(([pic, m, b]) => { const s = shape(m, b); s.pic = pic; said.ready = true; said.failed = ''; done(s); }).catch((e) => {
          said.failed = String(e && e.message || e).slice(0, 120); said.tries = n + 1; if (typeof console !== 'undefined') console.warn('brain not loaded yet: ' + said.failed);
          if (n < AGAIN.length && root.setTimeout) root.setTimeout(() => read(n + 1), AGAIN[n]); else { model1 = null; no(e); } });
      read(0);
    }));
  }
  const kindNow = () => { try { const H = root.RVHandSpells; return H && H.enabled && H.enabled() ? (H.hint() || {}).kind : null; } catch (_) { return null; } };      // (or the spells are not on this page)
  const hypeNow = () => { try { return (root.RVHypeForms.level() - 1) / 5; } catch (_) { return 0; } };
  // the programs of a canvas, made once; js/host28/mask-ready.js prepares them before the show
  const VSM = VS.replace('  void main() {', () => NERVE + K.GLSL + '\n  out vec4 vPre; out float vBlot;\n  void main() {').replace('gl_Position = uViewProj * w;', 'gl_Position = uViewProj * w; vPre = vec4(0.0); vBlot = 0.0;\n    if (uKind < 0.5) { vec3 p = crownPolar(h); vPre = vec4(crownEdge(p.z) - p.y, cos(p.z), nz(h * 4.3 + 31.0), nz(h * 27.0 + 11.0)); vBlot = nz(h * vec3(11.0, 13.0, 11.0) + 3.0); }');      // the material's own corners: what changes slowly is worked out there
  const sets = new WeakMap(), program = (G) => { let s = sets.get(G); if (!s) sets.set(G, s = { bolt: G.program(BVS, BFS), solid: G.program(VS, FS) }); if (root.RVMaterial) root.RVMaterial.on(G).twin(s.solid, VSM, FS); return s; };
  const busy = (gl) => { const c = root.VTMaskGL && root.VTMaskGL.create; return !!(c && c.busy && (c.busy(gl, BVS, BFS) || c.busy(gl, VS, FS))); };
  function bolts(G, ctx, s, count, gain, fade) {
    const gl = G.gl, st = G.__brainAir || (G.__brainAir = gl.createVertexArray());
    program(G).bolt.use().u('uModel', ctx.model).u('uViewProj', ctx.vp).u('uTime', (s.last || 0) % 300).u('uBeat', s.beat).u('uMagic', s.magic).u('uFade', fade).u('uAsp', (G.W || 9) / (G.H || 16)).u('uGain', gain);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.bindVertexArray(st); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 26, count); gl.bindVertexArray(null);
  }

  // the brain as it is on Core: the same model, the same material
  const mesh = (G, p, list) => {
    const gl = G.gl, parts = {};
    for (const m of list) {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = G.buffer(m.v);
      G.attrib(p, 'aPos', b, 3, { stride: 32, offset: 0 }); G.attrib(p, 'aNrm', b, 3, { stride: 32, offset: 12 }); G.attrib(p, 'aMat', b, 2, { stride: 32, offset: 24 });
      const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); parts[m.name] = { vao, n: m.i.length, halves: m.halves };
    }
    gl.bindVertexArray(null); return parts;
  };
  const solid = (G, p, q, ctx, s, gain, show, core) => {
    const gl = G.gl; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); q.crown.move(ctx.core); G.bindTex(13, q.skin); gl.activeTexture(gl.TEXTURE0);      // (13: 4 to 12 are the shared material's)
    const M = root.RVMaterial, maps = core ? '' : 'classic-face'; if (M) p = M.on(G).pick(p, maps, { part: 'Brain' }); p.use().u('uModel', ctx.model).u('uViewProj', ctx.vp).u('uCam', ctx.cam).u('uGain', gain).u('uShow', show).u('uGlow', s.glow).u('uOpen', s.open).u('uTime', s.last % 300).u('uBeat', s.beat).u('uMagic', s.magic).u('uCore', core ? 1 : 0).ui('uVes', 13); if (M) M.on(G).bind(p, maps, { part: 'Brain', detail: 'detail-tissue' });
    gl.bindVertexArray(q.halves.vao); p.u('uKind', 0); if (!core) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); }      // (60 000 small triangles: half of them look away. Core's halves open, there one can look inside)
    q.halves.halves.forEach(([from, n], i) => { p.u('uSide', i ? 1 : -1); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, from * 2); });
    gl.disable(gl.CULL_FACE);
    ['rim', 'clamps', 'nerves'].forEach((name, k) => { const m = q.crown.parts[name]; p.u('uKind', k + 1); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); });
  };
  /** the open edge of HIS skull: made for his face at rest, and made again when that changes; move() lets the nerves follow his brows */
  function crownOn(G, p) {
    const gl = G.gl, me = { parts: null, mesh: null, hold: null, off: null, buf: null };
    const make = (M) => {
      const m = K.build(M ? M.rest : null); me.mesh = M; me.rest = M ? M.rest : null; me.hold = m.nerves.hold;
      me.parts = mesh(G, p, ['rim', 'clamps', 'nerves'].map((name) => ({ name, ...m[name] })));
      me.off = new Float32Array(me.hold.length * 3); me.buf = G.buffer(me.off, true); gl.bindVertexArray(me.parts.nerves.vao); G.attrib(p, 'aOff', me.buf, 3); gl.bindVertexArray(null);
    };
    me.move = (core) => {
      const M = core && core.mesh ? core.mesh : null; if (!me.parts || (M && M !== me.mesh)) make(M); if (!M || !core.pos || !me.rest) return;
      const P = core.pos, Q = me.rest, h = me.hold, o = me.off; for (let i = 0; i < h.length; i++) { const k = h[i] * 3; if (k >= 0) { o[i * 3] = P[k] - Q[k]; o[i * 3 + 1] = P[k + 1] - Q[k + 1]; o[i * 3 + 2] = P[k + 2] - Q[k + 2]; } }
      gl.bindBuffer(gl.ARRAY_BUFFER, me.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o);
    };
    return me;
  }

  // ---- Core's own gear (Ryan, Dec 25: "maybe like rustic metal texture into it"; Dec 31: nothing for the brain to sit on). A ring of old
  // bronze let into the inside of the skull's edge, its 24 teeth towards the brain: worn bright on the corners, dark in the gaps, with stones
  // of ruby enamel. Its two pictures (mask/v9/core-gear-n.png: slopes and roughness, core-gear-c.jpg: the metal's colour) are the ones of Dec 25.
  // Without them there is no ring; the edge and its clamps are whole without it. Classic has none
  //   GROW: [angle from the crown, how much of a tooth is added, how far out, place in the pictures] from the teeth over the top to the wall
  const GTEETH = 24, GDEEP = 0.062, GROW = [[0.742, 1, 0.884, 0.72], [0.742, 1, 0.924, 0.58], [0.748, 0.92, 0.932, 0.545], [0.750, 0, 0.932, 0.44], [0.756, 0, 0.942, 0.42], [0.792, 0, 0.942, 0.25], [0.798, 0, 0.932, 0.23], [0.798, 0, 0.880, 0.02]];
  /** the shape, as [place, normal, along the turn, picture place] per corner */
  function gearShape() {
    const cuts = [0, 0.07, 0.14, 0.187, 0.234, 0.28, 0.39, 0.5, 0.61, 0.72, 0.766, 0.813, 0.86, 0.93], top = (t) => clamp01((0.36 - Math.abs(t - 0.5)) / 0.14), v = [], ix = [];
    const chance = (n) => { const x = Math.sin(n * 127.1 + 7.3) * 43758.5453; return x - Math.floor(x); };
    // an old ring: no two teeth are worn alike, some lean, every fifth or so is broken off
    const at = (j, k, t) => { k %= GTEETH; const a = (k + t + (chance(k + 0.31) - 0.5) * 0.30 * top(t) * GROW[j][1]) / GTEETH * Math.PI * 2, th = GROW[j][0] - GROW[j][1] * GDEEP * top(t) * (chance(k + 0.17) < 0.17 ? 0.22 : 0.58 + 0.42 * chance(k + 0.53)) * (1 + 0.7 * (chance(k + 0.11) - 0.5) * (t - 0.5) * 2); return K.unit(th, a, GROW[j][2]); };
    for (let k = 0; k < GTEETH; k++) for (let c = 0; c < cuts.length; c++) for (let j = 0; j + 1 < GROW.length; j++) {
      const t = [cuts[c], c + 1 < cuts.length ? cuts[c + 1] : 1], p = [at(j, k, t[0]), at(j, k, t[1]), at(j + 1, k, t[1]), at(j + 1, k, t[0])];
      const u = [0, 1, 2].map((i) => p[1][i] - p[0][i] + p[2][i] - p[3][i]), w = [0, 1, 2].map((i) => p[3][i] - p[0][i] + p[2][i] - p[1][i]);
      let n = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; const l = Math.hypot(...n), lu = Math.hypot(...u) || 1; if (l < 1e-9) continue;      // (between the teeth their tops have no width)
      n = n.map((x) => x / l); const o = v.length / 11;
      p.forEach((q, i) => v.push(...q, ...n, u[0] / lu, u[1] / lu, u[2] / lu, (k + t[i === 1 || i === 2 ? 1 : 0]) / GTEETH * 2, GROW[j + (i > 1 ? 1 : 0)][3]));
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    return { v: Float32Array.from(v), i: Uint16Array.from(ix) };
  }
  const GVS = `#version 300 es
  precision highp float; in vec3 aPos, aNrm, aTan; in vec2 aUV; uniform mat4 uModel, uViewProj; uniform float uSpin; out vec3 vN, vT, vW, vP, vC; out vec2 vUV;` + MAP + `
  vec3 seat(vec3 p) { return vec3(p.x, p.y * 0.9743701 - p.z * 0.2249511, p.y * 0.2249511 + p.z * 0.9743701); }
  vec3 spin(vec3 p) { float c = cos(uSpin), s = sin(uSpin); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
  // the ring runs along the skull's broken edge, up and down with it
  vec3 track(vec3 p) { float r = length(p), ph = atan(p.x, p.z), th = acos(clamp(p.y / r, -1.0, 1.0)) + 0.030 * cos(ph) + 0.036 * sin(2.0 * ph + 0.6) + 0.022 * sin(3.0 * ph + 2.1); return r * vec3(sin(th) * sin(ph), cos(th), sin(th) * cos(ph)); }
  void main() {
    const vec3 R = vec3(1.0835, 1.3987, 1.2411); vP = aPos; vUV = aUV; vN = mat3(uModel) * (seat(spin(aNrm)) / R); vT = mat3(uModel) * (seat(spin(aTan)) * R); vC = (uModel * vec4(toHead(vec3(0.0, 0.62, 0.0)), 1.0)).xyz;
    vec4 w = uModel * vec4(toHead(track(spin(aPos))), 1.0); vW = w.xyz; gl_Position = uViewProj * w;
  }`;
  const GFS = `#version 300 es
  precision highp float; in vec3 vN, vT, vW, vP, vC; in vec2 vUV; uniform vec3 uCam; uniform float uGain, uShow, uGlow, uMagic; uniform sampler2D uGearN, uGearC; out vec4 o;
  float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  // one soft lamp in the room, wider and weaker the rougher the metal is
  float lamp(vec3 r, vec3 d, float size, float a) { float w = size + a * 0.55; return size / w * exp((dot(r, d) - 1.0) / w); }
  void main() {
    if (uShow < 0.999 && hash(floor(vP * 95.0) + 7.0) > uShow) discard;
    vec3 g = normalize(vN), T = normalize(vT), V = normalize(uCam - vW), m = texture(uGearN, vUV).xyz, c = texture(uGearC, vUV).rgb; c *= c * (0.3 * c + 0.7);
    vec2 s = m.xy * 2.0 - 1.0; vec3 N = normalize(T * s.x + cross(T, g) * s.y + g * sqrt(max(0.05, 1.0 - dot(s, s))));
    // what is finer than a dot of the picture becomes roughness instead of sparkle
    vec3 dx = dFdx(N), dy = dFdy(N); float r = m.z, a = r * r; a = min(1.0, a * a + min(0.35, 0.35 * (dot(dx, dx) + dot(dy, dy))));
    float nv = clamp(dot(N, V), 0.0, 1.0), ruby = smoothstep(0.08, 0.22, c.r - 3.0 * c.g), old = smoothstep(0.55, 0.92, r); float rust = (1.0 - ruby) * smoothstep(0.50, 0.16, c.r) * smoothstep(0.16, 0.42, r); c = mix(c * (1.0 + 0.35 * (1.0 - ruby) * smoothstep(0.30, 0.55, c.r)), vec3(0.58, 0.165, 0.028) * (0.16 + 3.4 * c.r), 0.90 * rust); vec3 R = reflect(-V, N), F = c + (1.0 - c) * pow(1.0 - nv, 5.0) * (1.0 - r) * 0.7;
    const vec3 KEY = vec3(-0.500, 0.720, 0.480), WARM = vec3(0.860, 0.220, 0.460), LOW = vec3(-0.16, -0.80, 0.578), TOP = vec3(0.10, 0.86, -0.50), RED = vec3(0.70, -0.50, 0.51);
    vec3 e = vec3(0.070, 0.050, 0.046) + vec3(0.24, 0.215, 0.21) * smoothstep(-0.25, 0.25, R.y);
    e += vec3(1.0, 0.93, 0.84) * 9.0 * lamp(R, KEY, 0.05, a) + vec3(1.0, 0.66, 0.36) * 6.0 * lamp(R, WARM, 0.04, a) + vec3(1.0, 0.90, 0.80) * 4.0 * lamp(R, LOW, 0.08, a) + vec3(1.0, 0.86, 0.66) * 4.5 * lamp(R, TOP, 0.12, a) + vec3(1.0, 0.16, 0.10) * 2.2 * lamp(R, RED, 0.08, a);
    vec3 d = vec3(0.20) + vec3(1.0, 0.93, 0.84) * 1.5 * max(dot(N, KEY), 0.0) + vec3(1.0, 0.70, 0.42) * 0.75 * max(dot(N, LOW), 0.0) + vec3(1.0, 0.6, 0.35) * 0.45 * max(dot(N, WARM), 0.0);
    vec3 q = mix(F * e * (1.0 - 0.55 * old) + c * d * (0.04 + 0.55 * old), c * d * 0.75 + vec3(0.95, 0.88, 0.82) * lamp(R, LOW, 0.03, a), ruby);      // enamel: red below, clear glass over it
    float beat = uGlow * uGlow + 0.8 * uMagic; q += c * vec3(1.0, 0.10, 0.03) * beat * 1.5 * max(dot(N, normalize(vC - vW)), 0.0);      // the brain's own light falls on it
    q += vec3(0.85, 0.030, 0.012) * ruby * (0.05 + 0.30 * beat);      // the enamel glows with the bass
    float ahead = smoothstep(0.10, 0.62, dot(normalize(vW - vC), V)); q *= 1.0 - ahead * mix(0.965, 0.86, smoothstep(0.44, 0.62, vUV.y));      // on the side turned to us it lies in the shadow between the brain and the edge, its two raised lines deepest
    q *= mix(vec3(1.0), vec3(1.12, 0.92, 0.80), ahead);
    o = vec4(q * uGain, 1.0);
  }`;
  let metal1 = null;
  const metal = (base, n = 0) => metal1 || (metal1 = Promise.all(['core-gear-n.png', 'core-gear-c.jpg'].map((f) => fetch(base + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))))
    .catch((e) => { metal1 = null; if (n < 3 && root.setTimeout) return new Promise((go) => root.setTimeout(go, AGAIN[n])).then(() => metal(base, n + 1)); throw e; }));
  /** Core's gear on one canvas: draw() says whether it was drawn */
  function ownGear(G, base) {
    const gl = G.gl, p = G.program(GVS, GFS); let g = null, off = false;
    const fail = (e) => { off = true; g = null; if (typeof console !== 'undefined') console.warn('the plain gear stands in: ' + String(e && e.message || e).slice(0, 120)); };
    const pic = (img) => {
      const t = gl.createTexture(), X = gl.getExtension('EXT_texture_filter_anisotropic'), P = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR); P(gl.TEXTURE_WRAP_S, gl.REPEAT); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (X) P(X.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
    };
    const load = () => metal(base).then(([n, c]) => {
      const m = gearShape(), tn = pic(n), tc = pic(c), vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = G.buffer(m.v);
      [['aPos', 3, 0], ['aNrm', 3, 12], ['aTan', 3, 24], ['aUV', 2, 36]].forEach(([k, w, offset]) => G.attrib(p, k, b, w, { stride: 44, offset })); const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
      gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, null); g = { vao, n: m.i.length, tn, tc };
    }).catch(fail);
    function draw(ctx, s, gain, show) {
      try {
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); G.bindTex(0, g.tn); G.bindTex(1, g.tc);
        p.use().ui('uGearN', 0).ui('uGearC', 1).u('uModel', ctx.model).u('uViewProj', ctx.vp).u('uCam', ctx.cam).u('uGain', gain).u('uShow', show).u('uGlow', s.glow).u('uMagic', s.magic).u('uSpin', s.turn * TEETH / GTEETH % (Math.PI * 2));      // one kick is one tooth here too
        gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(null);
      } catch (e) { fail(e); }
    }
    return { load, draw, ready: () => !!g && !off };
  }

  function on(G, base) {
    if (root.RVMaskParts && root.RVMaskParts.brain === false) return null;
    const gl = G.gl, move = clock(); let loading = null, model = null, gpu = null, off = false, cut = null, shown = 0, last = null;
    const fail = (e) => { if (!off && typeof console !== 'undefined') console.warn('core brain switched off, the closed head is drawn: ' + String(e && e.message || e).slice(0, 160)); off = true; shown = 0; };
    let made = null; const programs = () => made || (made = { p: G.program(VS, FS), sk: G.program(SVS, SFS), air: program(G), gear: ownGear(G, base) });
    function load() {
      if (loading) return loading;
      try { programs(); } catch (e) { fail(e); return (loading = Promise.resolve()); }      // first, so that they can be prepared before the show
      made.gear.load(); return (loading = open(base).then((s) => { model = s; build(); }).catch(fail));
    }
    function build() {
      const { p, sk } = programs(), parts = mesh(G, p, model.parts); parts.skin = paint(gl, model.pic); parts.crown = crownOn(G, p); if (last && last.core) parts.crown.move(last.core);
      const sv = [], si = [], S = 32, RG = 20;
      for (let j = 0; j <= RG; j++) for (let i = 0; i <= S; i++) { const a = j / RG * Math.PI, b = i / S * 2 * Math.PI; sv.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); }
      for (let j = 0; j < RG; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; si.push(a, a + 1, b, b, a + 1, b + 1); }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); G.attrib(sk, 'aPos', G.buffer(new Float32Array(sv)), 3); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(si), gl.STATIC_DRAW);
      gl.bindVertexArray(null); model = null; gpu = { p, sk, parts, skull: { vao, n: si.length } };
    }
    /** once a frame, first: how much of it shows (0 = draw the closed head as before) */
    function step(ctx, e, t) {
      last = ctx; if (off || !gpu || !cut) return (shown = 0);
      const s = move.step(t, ctx.kicks, ctx.audio.bass, kindNow(), hypeNow());
      return (shown = s.show * smooth((e - 0.55) / 0.45) * clamp01(ctx.faceK === undefined ? 1 : ctx.faceK));
    }
    function skull(ctx, C, R) {
      const g = gpu; g.sk.use().u('uModel', ctx.model).u('uViewProj', ctx.vp).u('uC', C).u('uRad', [R[0] * 0.965, R[1] * 0.965, R[2] * 0.965]);
      gl.bindVertexArray(g.skull.vao); gl.drawElements(gl.TRIANGLES, g.skull.n, gl.UNSIGNED_SHORT, 0);
    }
    function draw(ctx, gain) {
      try {
        const s = move.state(); solid(G, gpu.p, gpu.parts, ctx, s, gain, shown, true); if (made.gear.ready()) made.gear.draw(ctx, s, gain, shown);
        bolts(G, ctx, s, SPARKS, gain, shown);
      } catch (e) { fail(e); }
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    }
    return { load, step, skull, draw, sort: (B) => (cut = sort(B)), cut: () => cut, stats: () => ({ shown, off, ready: !!gpu, gear: !!made && made.gear.ready(), ...move.state() }) };
  }
  /** Classic's own: Core's brain in Classic's head, behind the enamel of his forehead; draw() leaves the state as those points need it */
  function light(G, base) {
    if (root.RVMaskParts && root.RVMaskParts.brain === false) return null;
    const gl = G.gl, move = clock(); let loading = null, gpu = null, off = false, data = null, up = 0, last = null;
    const fail = (e) => { off = true; if (typeof console !== 'undefined') console.warn('classic brain switched off: ' + String(e && e.message || e).slice(0, 160)); };
    const load = () => loading || (loading = open(base).then((s) => { data = s; }).catch(fail));
    function draw(ctx) {
      if (off) return false; load(); if (!data && !gpu) return false;
      try {
        if (!gpu) { if (busy(gl)) return false; const p = program(G).solid; gpu = { p, parts: mesh(G, p, data.parts) }; gpu.parts.skin = paint(gl, data.pic); gpu.parts.crown = crownOn(G, p); data = null; }
        const s = move.step(ctx.t, ctx.kicks, ctx.audio.bass, kindNow(), hypeNow()), dt = last === null ? 0 : clamp01(ctx.t - last); last = ctx.t; up = Math.min(1, up + dt / 0.9); const fade = ctx.fade * smooth(up); if (!(fade > 0.004)) return true;
        solid(G, gpu.p, gpu.parts, ctx, s, ctx.gain, fade, false);
        bolts(G, ctx, s, SPARKS, ctx.gain, fade); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); return true;
      } catch (e) { fail(e); return false; }
    }
    return { load, draw, stats: () => ({ off, ready: !!gpu, shown: up, ...move.state() }) };
  }
  /** an even handful of the model's corners */
  function pick(v, n) {
    const all = v.length / 8, out = new Float32Array(Math.min(n, all) * 8), step = all / (out.length / 8);
    for (let i = 0; i < out.length / 8; i++) { const k = Math.min(all - 1, Math.floor((i + 0.5 * ((i * 0.618034) % 1)) * step)) * 8; for (let c = 0; c < 8; c++) out[i * 8 + c] = v[k + c]; }
    return out;
  }
  root.VTMaskBrain = { on, light, program, pick, status: () => ({ ...said }), sort, shape, gearShape, seat, clock, TEETH, SEAT };
  if (typeof module === 'object' && module && module.exports) module.exports = root.VTMaskBrain;
})(typeof window !== 'undefined' ? window : globalThis);
