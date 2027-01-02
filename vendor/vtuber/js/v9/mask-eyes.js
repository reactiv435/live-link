// THE EYES of Reactiv Core and the default face (Ryan, Dec 23, 76 and 77). A cut gold iris with a ruby ring on the Core,
// amber crystal on the default face, a black pupil that moves with the song, a dim warm eyeball and one window highlight.
//   VTMaskEyes.on(G) -> { draw({ look: 'core' | 'classic', co, eyes, t, audio, kicks, model, vp, fade, gain, mood }) -> drawn? }
//   VTMaskEyes.choose('static' | 'spiral' | '')   the static of an old television inside the iris, as an eye choice (Dec 24 evening, 52)
// Energy is inside the iris, between pupil and rim, behind the highlight and under the lids: never painted over the eye (70).
//   RVMaskParts.eyes = false, or any error: false comes back and the caller draws the eyes it had before
// Units: 1 = the distance between the eyes. The face is points added to black; these are solid, so a pupil can be black.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VTMaskEyes = api;
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  const RING = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]];
  const IRIS = 0.145, GAZE = 0.20, SIDES = 64, FLOATS = 2 * SIDES * 3 * 5, SHUT = 0.13, HOLD = 0.07;
  const PUSH = { core: [1.18, 1.42], classic: [1.14, 1.40] };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  /** pupil and lids over time: the numbers only */
  function clock() {
    const s = { pupil: 0.44, lid: [1, 1] }, shut = [-9, -9]; let last = null, loud = 0;
    return { state: () => s, step(t, { open, kicks, level }) {
      const dt = last === null || t < last ? 0 : Math.min(0.1, t - last); if (last !== null && t < last) shut[0] = shut[1] = -9; last = t;
      loud += ((level > 0.7 ? 1 : 0) - loud) * (1 - Math.exp(-dt / 0.4));
      let k = 0; for (const h of kicks || []) if (h && h[0] >= 0 && h[0] < 0.28) k = Math.max(k, (h[0] < 0.06 ? h[0] / 0.06 : 1 - sstep(0.06, 0.28, h[0])) * clamp(h[1], 0, 1));
      s.pupil = clamp(0.44 + 0.04 * loud - 0.05 * k, 0.28, 0.52);
      for (let e = 0; e < 2; e++) { if (open[e] < SHUT) shut[e] = t; s.lid[e] = t - shut[e] < HOLD ? 0 : sstep(SHUT, 0.40, open[e]); }
      return s;
    } };
  }
  /** where the iris stands: inside the corners, near the middle, and calm */
  function aim() {
    const at = [null, null];
    return (co, E, ei) => {
      let cx = 0, cy = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const v of RING[ei]) { const x = co[v * 3], y = co[v * 3 + 1]; cx += x / 16; cy += y / 16; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const hw = Math.max(0, (x1 - x0) / 2 - IRIS * 0.95), hh = 0.30 * (y1 - y0) / 2, mx = (x0 + x1) / 2;
      const tx = clamp(E.c[0] + E.gaze[0] * GAZE, mx - hw, mx + hw), ty = clamp(E.c[1] + 0.012 + E.gaze[1] * GAZE, cy - hh, cy + hh);
      let p = at[ei]; if (!p) p = at[ei] = [tx - cx, ty - cy];
      else { const dx = tx - cx - p[0], dy = ty - cy - p[1], k = Math.hypot(dx, dy) < 0.006 ? 0.04 : 0.30; p[0] += dx * k; p[1] += dy * k; }
      const x = clamp(cx + p[0], mx - hw, mx + hw); p[0] = x - cx; return { x, y: cy + p[1], r: IRIS };
    };
  }
  /** the opening: 16 lid points, smoothed to 64, as a fan. Per corner: place, 0 at the lid .. 1 in the middle, +1 top lid / -1 lower lid */
  function lids(co, ei, { look, lid, turn }, out, o) {
    const ring = RING[ei], P = []; let cx = 0, cy = 0, cz = 0;
    for (const v of ring) { cx += co[v * 3] / 16; cy += co[v * 3 + 1] / 16; cz += co[v * 3 + 2] / 16; }
    const calm = 1 - sstep(0.12, 0.52, Math.abs(turn)), ax = 1 + (PUSH[look][0] - 1) * calm, ay = (1 + (PUSH[look][1] - 1) * (0.45 + 0.55 * calm)) * lid;
    ring.forEach((v, k) => { const up = k > 8 ? 1 : k > 0 && k < 8 ? -1 : 0, bow = Math.sin((k % 8) / 8 * Math.PI) * (0.011 + 0.004 * (1 - lid)); P.push([cx + (co[v * 3] - cx) * ax, cy + (co[v * 3 + 1] - cy) * ay + up * bow, co[v * 3 + 2] + 0.02]); });
    const at = (i) => { const k = Math.floor(i / 4), f = (i % 4) / 4, a = P[(k + 15) % 16], b = P[k % 16], c = P[(k + 1) % 16], d = P[(k + 2) % 16]; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f)); };
    for (let i = 0; i < SIDES; i++) {
      const a = at(i), b = at((i + 1) % SIDES), side = i >= 32 ? 1 : -1;
      out.set([cx, cy, cz + 0.02, 1, side, a[0], a[1], a[2], 0, side, b[0], b[1], b[2], 0, side], o); o += 15;
    }
    return out;
  }

  /** the two lid edges as nine heights each from corner to corner, out of what lids() wrote: for the shadows, the gold edge and the shut lid */
  const ARCH = Float32Array.from({ length: SIDES + 1 }, (_, i) => { const t = i % 32 / 32; return 1 + 4 * t * (1 - t); });      // 1 at both corners .. 2 over the middle
  /** how much room a lid point has to grow by its place on ITS lid, not by where it stands: a corner lifted by a smile tore a wedge out of the eye */
  function room(d) { for (let e = 0; e < 2; e++) for (let i = 0; i < SIDES; i++) { const p = e * SIDES * 15 + i * 15, side = i >= 32 ? 1 : -1; d[p + 9] = side * ARCH[i]; d[p + 14] = side * ARCH[i + 1]; } }
  const lidT = new Float32Array(9), lidB = new Float32Array(9);
  function edges(d, o) {
    let x0 = 9, x1 = -9; for (let i = 0; i < SIDES; i++) { const x = d[o + i * 15 + 5]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    const near = (out, top) => { for (let k = 0; k < 9; k++) { const x = x0 + (x1 - x0) * Math.min(0.9999, Math.max(0.0001, k / 8)); let y = 0, best = 9; for (let i = 0; i < SIDES; i++) { const p = o + i * 15; if ((i >= 32) !== top) continue; const ax = d[p + 5], ay = d[p + 6], bx = d[p + 10], by = d[p + 11], w = bx - ax, f = Math.abs(w) < 1e-9 ? 0 : Math.max(0, Math.min(1, (x - ax) / w)), e = Math.abs(ax + w * f - x); if (e < best) { best = e; y = ay + (by - ay) * f; } } out[k] = y; } };
    near(lidT, true); near(lidB, false); return { T: lidT, B: lidB, x0, x1, y: d[o + 1] };
  }

  // the lips (js/v9/mask-mouth.js) are drawn by this same program: uPart 0 = an eye, 1 = the mouth
  const MAT = (root.RVMaterial && root.RVMaterial.MARK) || '';      // where the shared material (js/v9/mask-material.js) goes in: its program is made beside the picture
  const LIPS = (root.VTMaskMouth && root.VTMaskMouth.GLSL) || { vs: '\n  void lipsAt() {}', fs: '\n  void lips() { o = vec4(0.0); }' };
  const VS = `#version 300 es
  precision highp float; layout(location = 0) in vec3 aPos; layout(location = 1) in vec4 aIn; uniform mat4 uModel, uViewProj; uniform vec4 uMatK, uLidX; uniform float uPart, uOpen; uniform vec2 uIris; out vec2 vP, vIn;` + LIPS.vs + `
  void main() { vIn = aIn.xy; lipsAt(); vec3 at = aPos; if (uPart > 0.5) { if (aIn.z < 1.5) at.z -= 0.017 * uMatK.x * (1.0 - aIn.y); } else if (aIn.x < 0.5) { float w = max(uLidX.y - uLidX.x, 0.01), u = clamp((aPos.x - uLidX.x) / w, 0.0, 1.0); at.xy += uMatK.x * vec2((u - 0.5) * 0.10, (aIn.y > 0.0 ? 0.070 + 0.175 * (1.0 - uOpen) : -0.080) * sqrt(sqrt(clamp(abs(aIn.y) - 1.0, 0.0, 1.0)))); } vP = at.xy; if (uPart < 0.5) at.z -= 0.045 * uMatK.x; gl_Position = uViewProj * (uModel * vec4(at, 1.0)); if (uPart < 0.5) gl_Position.z -= 0.0030 * uMatK.x * gl_Position.w; }`;      // (the lips lie down onto the skin at their border; round an eye there is room for the lids)
  const FS = `#version 300 es
  precision highp float; in vec2 vP, vIn; uniform vec2 uIris; uniform float uR, uPupil, uOpen, uTurn, uClassic, uFade, uGain, uSmile, uPower, uStatic, uSpiral, uTime, uPart; uniform vec3 uMood; out vec4 o;` + MAT + LIPS.fs + `
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float window(vec2 p, vec2 s) { vec2 q = abs(p) - s; return 1.0 - smoothstep(-0.006, 0.008, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.011); }
#ifdef RV_MAT
  // THE EYE IN REAL MATERIALS (maps classic-eye, js/v9/mask-material.js): a sculpted iris that lies deeper than the clear cornea over it, a warm
  // white with fine vessels that turns away from the light, one film of water over both; lids of enamel over the ball, edged with worn gold.
  uniform float uLidT[9], uLidB[9]; uniform vec4 uLidX;      // the two lid edges at nine places from corner to corner; x: left corner, right corner, the ball's middle (y), 0 open .. 1 shut
  float n2(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); float a = i.x + i.y * 57.31; return mix(mix(hash(a), hash(a + 1.0), f.x), mix(hash(a + 57.31), hash(a + 58.31), f.x), f.y); }
  /** height of both edges at a place u (0..1) between the corners, and how steep they are */
  vec4 lidEdges(float u) {
    float x = clamp(u, 0.0, 1.0) * 8.0, i = min(floor(x), 7.0), f = x - i; int k = int(i + 0.5), a = max(k - 1, 0), d = min(k + 2, 8); vec4 T = vec4(uLidT[a], uLidT[k], uLidT[k + 1], uLidT[d]), B = vec4(uLidB[a], uLidB[k], uLidB[k + 1], uLidB[d]);
    vec4 w = 0.5 * vec4(f * (f * (2.0 - f) - 1.0), f * f * (3.0 * f - 5.0) + 2.0, f * (f * (4.0 - 3.0 * f) + 1.0), f * f * (f - 1.0)), s = 0.5 * vec4(f * (4.0 - 3.0 * f) - 1.0, f * (9.0 * f - 10.0), f * (8.0 - 9.0 * f) + 1.0, f * (3.0 * f - 2.0)); return vec4(dot(w, T), dot(w, B), vec2(dot(s, T), dot(s, B)) * 8.0 / max(uLidX.y - uLidX.x, 0.01));
  }
  Surf irisMaps(vec2 q, float d, float pupil, vec3 Ng, vec3 T, vec3 V, float lidAO, out vec3 fire) {
    vec3 Vl = transpose(mat3(uModel)) * V; vec2 qi = q - Vl.xy / max(Vl.z, 0.4) * (0.24 / 1.376) * (1.0 - 0.8 * d * d); float di = length(qi), rho = clamp((di - pupil) / max(1.0 - pupil, 0.1), 0.0, 1.0);
    vec2 uv = vec2(0.5) + 0.5 * vec2(1.0, -1.0) * qi / max(di, 1e-3) * 0.97 * mix(di / pupil * 0.30, 0.30 + 0.70 * rho, step(pupil, di)); float spread, dr; Maps m = mapsAt(uv, 0.0);
    Surf s = surf(); s.Ng = Ng; s.T = T; s.N = normalOf(uv, Ng, T, vec2(0.0), 1.0, 0.0, spread, dr); s.base = m.col; s.rough = roughOf(m.rough, spread, 0.0); s.ao = m.ao * lidAO; s.shade = mix(0.35, 1.0, lidAO);
    float live = 0.80 + 0.35 * uPower + 0.12 * uSmile, inside = smoothstep(pupil - 0.02, pupil + 0.03, di);
    fire = m.col * (0.55 + 3.4 * m.glow) * live * mix(1.0, m.ao, 0.55) * (0.62 + 0.55 * smoothstep(-0.7, 0.9, dot(q, vec2(0.45 + uTurn, -0.85)))); fire *= (0.45 + 0.55 * lidAO) * inside; s.base *= inside; s.f0 = 0.04 * inside; return s;      // the light gathers opposite the lamp, as in a real iris
  }
  vec4 eyeNew(vec3 old, vec2 q, float d, float one) {
    vec3 V = normalize(uCam - mW), G = normalize(mat3(uModel) * vec3(0.0, 0.0, 1.0)), T = normalize(mat3(uModel)[0]); float ps = uPupil * mix(1.0, 0.55, max(uStatic, uSpiral)), aa = 0.70 * length(vec2(dFdx(vP.y), dFdy(vP.y))) + 1e-5;
    float wide = max(uLidX.y - uLidX.x, 0.01), u = (vP.x - uLidX.x) / wide, shut = uLidX.w, arch = 4.0 * max(u * (1.0 - u), 0.0); vec4 E = lidEdges(u); vec2 ballC = vec2(0.5 * (uLidX.x + uLidX.y), uLidX.z);
    float yL = E.x - 0.050 * shut * shut * arch, yB = min(E.y, yL + 0.004 * shut), slope = E.z - 0.050 * shut * shut * 4.0 * (1.0 - 2.0 * u) / wide, lean = inversesqrt(1.0 + slope * slope), dT = (yL - vP.y) * lean, dB = (vP.y - yB) * inversesqrt(1.0 + E.w * E.w);      // dT: how far under the upper lid's edge, dB: how far over the lower one's
    float ends = smoothstep(-0.03, 0.02, u) * smoothstep(1.03, 0.98, u), nose = uIris.x < 0.0 ? 1.0 - u : u, sag = n2(vec2(vP.x * 46.0, 3.0));
    float lidAO = mix(0.13, 1.0, smoothstep(-0.004, 0.085, dT)) * mix(0.55, 1.0, smoothstep(0.0, 0.030, dB)), corner = smoothstep(0.02, 0.30, u) * smoothstep(0.98, 0.70, u);
    vec2 b = (vP - ballC) / 0.34; vec3 Nb = normalize(mat3(uModel) * vec3(b, sqrt(max(1.0 - dot(b, b), 0.15)))), Nc = normalize(mix(Nb, normalize(mat3(uModel) * vec3(q * 0.62, 1.0)), 1.0 - smoothstep(0.80, 1.25, d))), fire = vec3(0.0); Surf all;
    { // the white: ivory, bloodshot towards the corners, never lit evenly
      vec2 p = vec2(vP.x * 11.0, vP.y * 30.0) + 1.3 * vec2(n2(vP * 19.0), n2(vP * 23.0 + 7.0)); float v1 = 1.0 - abs(2.0 * n2(p) - 1.0), v2 = 1.0 - abs(2.0 * n2(p * vec2(2.1, 1.7) + 11.0) - 1.0), vein = (smoothstep(0.86, 0.99, v1) + 0.6 * smoothstep(0.88, 0.99, v2)) * mix(1.0, 0.16, corner) * smoothstep(0.98, 1.25, d);
      Surf s = surf(); s.N = s.Ng = Nb; s.T = T; s.base = mix(vec3(0.40, 0.150, 0.095), vec3(0.80, 0.630, 0.470), corner) * (0.90 + 0.20 * n2(vP * 37.0)); s.base = mix(s.base, vec3(0.42, 0.035, 0.022), 0.75 * sat(vein)); s.base *= mix(vec3(0.30, 0.16, 0.11), vec3(1.0), smoothstep(0.98, 1.22, d));      // (the dark ring where the iris sinks in)
      float bud = exp(-sq(nose / 0.075) - sq(dB / 0.030)); s.base = mix(s.base, vec3(0.46, 0.085, 0.065), sat(1.3 * bud)); s.rough = 0.42; s.skin = 0.8; s.thin = 0.10; s.ao = lidAO * mix(0.40, 1.0, corner); s.shade = lidAO * mix(0.45, 1.0, corner); all = s; }
    { float k = 1.0 - smoothstep(0.970 - one, 1.030 + one, d); Surf s = surf(); if (uStatic + uSpiral > 0.5) { fire = old * smoothstep(ps - one, ps + one, d); s.base = vec3(0.0); s.f0 = 0.0; s.N = G; s.T = T; } else s = irisMaps(q, d, ps, G, T, V, lidAO, fire); all = blend(all, s, k); fire *= k; }
    all.Ng = Nc; all.wet = mix(1.0, 0.06, (1.0 - smoothstep(ps - 0.06, ps + 0.02, d)) * (1.0 - step(0.5, uStatic + uSpiral))); all.coatR = 0.10; all.clear = 0.30 / max(all.shade, 0.2); all.ao *= mix(0.55, 1.0, smoothstep(0.3, 1.0, lidAO)); all.skin *= 0.6;      // one film of water over iris and ball, with a curve of its own; over the pupil only the lamp's window shows in it, or the black turns brown
    // the lamp's window in the water: soft corners, brighter above, it slides against the iris and goes behind the lid
    vec2 h = vP - mix(ballC, uIris, 0.62) - vec2(-0.044 - 0.05 * uTurn, 0.050); h = vec2(h.x + 0.22 * h.y, h.y - 0.12 * h.x); float pane = 1.0 - smoothstep(-0.004, 0.013, length(max(abs(h) - vec2(0.009, 0.014), 0.0)) - 0.006); fire += vec3(1.0, 0.93, 0.83) * pane * (1.05 + 26.0 * clamp(h.y, -0.02, 0.02)) * smoothstep(0.004, 0.050, dT);
    fire -= vec3(0.090, 0.048, 0.022) * (1.45 + 0.50 * uPower + 0.12 * uSmile) * (1.0 - smoothstep(ps - 0.10, ps + 0.01, d)) * (1.0 - pane) * (1.0 - step(0.5, uStatic + uSpiral));      // the glow of the picture spreads the iris' own light over the pupil: taken off again there, so it stays a black hole
    vec2 h2 = q - vec2(0.34, -0.55); fire += vec3(1.0, 0.60, 0.34) * 0.16 * exp(-dot(h2, h2) * vec2(9.0, 20.0).x) * smoothstep(1.05, 0.85, d);
    fire += vec3(1.0, 0.82, 0.66) * 0.50 * exp(-sq((dB - 0.0115) / 0.0032)) * smoothstep(0.30, 0.75, n2(vec2(vP.x * 33.0, 9.0))) * smoothstep(0.03, 0.18, u) * smoothstep(0.97, 0.82, u) * (1.0 - shut);      // water standing on the lower lid, broken
    // the upper lid: enamel drawn over the ball. Open it is a narrow fold; the more it shuts, the more of it there is
    float up = -dT, high = (0.030 + 0.135 * shut) * mix(1.0, 0.30 + 0.78 * sqrt(arch), shut), low1 = smoothstep(0.075, 0.020, up), lidK = smoothstep(high + 0.075 * shut + 0.004, high * 0.25, up) * smoothstep(0.0, 0.5, shut) * mix(smoothstep(0.02, 0.24, u) * smoothstep(0.98, 0.76, u), smoothstep(-0.01, 0.05, u) * smoothstep(1.01, 0.95, u), low1) * smoothstep(-aa, aa, up);
    { Surf s = surf(); float y = clamp(up / 0.16, 0.0, 1.0), wear = n2(vP * vec2(31.0, 44.0)), age = n2(vP * 9.0 + 4.0); vec2 bl = vec2((u - 0.5) * 1.25, y * 1.05 - 0.30); s.Ng = s.N = normalize(mat3(uModel) * vec3(bl, sqrt(max(1.0 - dot(bl, bl), 0.1)))); s.N = normalize(s.N + mat3(uModel) * vec3(n2(vP * 70.0) - 0.5, n2(vP * 70.0 + 31.0) - 0.5, 0.0) * 0.10); s.T = T;
      s.base = mix(vec3(0.085, 0.0038, 0.0060), vec3(0.190, 0.0088, 0.0100), (0.55 + 0.45 * smoothstep(0.25, 0.75, age)) * (0.35 + 0.65 * sin(3.14159 * sat(0.10 + 0.8 * y)))); s.rough = 0.40 + 0.18 * wear; s.f0 = 0.022; s.coat = 0.30; s.coatR = 0.34 + 0.16 * wear * age; s.ao = mix(0.55, 1.0, smoothstep(0.0, 0.03, up)) * mix(0.35, 1.0, smoothstep(1.0, 0.55, y)); s.shade = mix(1.0, 0.45, smoothstep(0.55, 1.0, y)); if (uClassic < 0.5) { s.metal = 0.92; s.base = vec3(0.165, 0.160, 0.176) * (0.75 + 0.5 * age); s.rough = 0.22 + 0.16 * wear; s.f0 = 0.04; s.coat = 0.0; }      // Core's lid is the same black chrome as his face
      s.shade *= 0.72; float over = smoothstep(-aa, aa, up) * step(0.001, shut); all = blend(all, s, over); fire *= 1.0 - over; }
    // its edge: worn gold, half a round bar, heavier over the middle, never twice the same width; a thin one on the lower lid
    float k = max(aa * 0.9, 0.0), wu = max((0.0046 + 0.0060 * pow(arch, 0.7) + 0.0030 * shut * arch) * (0.78 + 0.45 * sag), 1.7 * k), wd = max((0.0030 + 0.0028 * arch) * (0.75 + 0.50 * n2(vec2(vP.x * 30.0, 17.0))), 1.7 * k) * (1.0 - smoothstep(0.55, 0.95, shut));
    float gu = dT / wu, gd = (dB) / max(wd, 1e-5), ku = 1.0 - smoothstep(1.0 - k / wu, 1.0 + k / wu, abs(gu)), kd = wd > 1e-4 ? 1.0 - smoothstep(1.0 - k / wd, 1.0 + k / wd, abs(gd)) : 0.0, t = clamp(ku > kd ? -gu : gd, -1.0, 1.0), gold = max(ku, kd), face = n2(vec2(vP.x * 90.0, t * 1.5));
    { Surf s = surf(); vec2 across = ku > kd ? vec2(-slope, 1.0) * lean : normalize(vec2(-E.w, 1.0)); s.N = s.Ng = normalize(mat3(uModel) * vec3(across * (0.88 * t + 0.35 * (face - 0.5)) + vec2(0.45 * (face - 0.5), 0.0), sqrt(1.0 - 0.75 * t * t))); s.T = T; s.metal = 1.0; s.base = mix(vec3(0.930, 0.545, 0.170), vec3(0.42, 0.170, 0.045), smoothstep(0.35, 0.90, abs(t)) * 0.75 + 0.25 * face * sag); s.rough = 0.26 + 0.22 * face; s.ao = 1.0 - 0.55 * t * t; s.shade = mix(1.0, 0.35, smoothstep(0.2, -1.0, t)); all = blend(all, s, gold); fire *= 1.0 - gold; }
    float inside = smoothstep(-aa, aa, dT) * smoothstep(-aa, aa, dB) * smoothstep(0.0, 0.012, u) * smoothstep(1.0, 0.988, u), al = max(max(inside, lidK), gold * ends);
    vec3 c = material(all, V) + fire;
    // what the lids throw on the enamel round them: the fold over the upper lid, a soft shadow under the edge
    float fold = exp(-sq((up - high - 0.012) / (0.010 + 0.012 * shut))) * step(0.0, up) * (0.42 + 0.30 * shut) * smoothstep(0.02, 0.25, u) * smoothstep(0.98, 0.75, u), low = exp(-max(-dB, 0.0) / 0.020) * step(dB, 0.0) * (0.40 + 0.35 * shut) * ends;
    float sh = max(fold, low); return vec4(c * al, al + (1.0 - al) * sh);
  }
#endif
  void main() {
    if (uPart > 0.5) { lips(); return; }
    vec2 q = (vP - uIris) / uR; float d = length(q), a = atan(q.y, q.x), px = vIn.x / max(fwidth(vIn.x), 1e-5), one = fwidth(d) + 1e-5;
    float top = step(0.0, vIn.y);
    vec3 ball = vec3(0.105, 0.040, 0.014) * mix(0.22, 1.0, smoothstep(0.0, 0.55, vIn.x)) * (1.0 - 0.45 * smoothstep(1.35, 0.95, d));
    // CORE: fine cuts in gold, two soft bands of light that slide as the head turns, a thin ruby ring round the pupil
    float cutW = 6.2831853 * max(d, 0.2) / 60.0 / one, cut = mix(1.0, 0.72 + 0.28 * sin(a * 60.0), smoothstep(1.5, 3.0, cutW));
    float band = pow(abs(cos(a - 0.9 - uTurn * 1.4)), 9.0), step2 = 0.80 + 0.20 * smoothstep(0.70, 0.73, d);
    vec3 gold = vec3(1.0, 0.40, 0.030) * (0.62 + 2.60 * band) * cut * step2; gold += vec3(1.0, 0.30, 0.02) * 0.9 * exp(-pow((d - uPupil) / 0.22, 2.0)); gold *= mix(1.0, 0.10, smoothstep(0.80, 0.97, d));
    gold += vec3(1.0, 0.010, 0.022) * exp(-pow((d - uPupil - 0.050) / 0.040, 2.0)) * 1.7;
    // DEFAULT FACE: amber crystal, soft fibres, bright at the pupil and deep at the rim
    float f = a * 48.0 / 6.2831853, id = floor(f), fib = mix(hash(id), hash(mod(id + 25.0, 48.0) - 24.0), smoothstep(0.0, 1.0, fract(f)));
    vec3 amber = mix(vec3(2.60, 1.02, 0.085), vec3(1.05, 0.085, 0.012), smoothstep(uPupil, 0.92, d)) * (0.45 + 0.85 * fib);
    amber *= 0.72 + 0.75 * smoothstep(0.35, 1.0, dot(normalize(q + 1e-4), normalize(vec2(0.45 + uTurn, -0.85)))); amber = mix(amber, uMood * (0.35 + 0.6 * fib), 0.06);
    amber *= mix(1.0, 0.14, smoothstep(0.84, 0.98, d));
    vec3 iris = mix(gold, amber, uClassic) * (1.0 + 0.15 * uSmile) * 1.12;
    // energy: fine threads that turn slowly round the pupil and light the crystal from behind
    float wave = a + 0.55 * sin(d * 7.0 - uTime * 2.2) + uTime * 0.25, t1 = pow(0.5 + 0.5 * sin(wave * 7.0 + 2.0 * sin(d * 11.0 + uTime * 1.7)), 14.0), t2 = pow(0.5 + 0.5 * sin(wave * 11.0 - uTime * 3.1 + 3.0 * sin(d * 6.0 - uTime)), 22.0);
    float room = smoothstep(uPupil, uPupil + 0.12, d) * (1.0 - smoothstep(0.74, 0.94, d));
    iris += (vec3(1.0, 0.62, 0.22) * t1 + vec3(1.0, 0.86, 0.60) * t2 + vec3(1.0, 0.16, 0.05) * 0.30) * room * uPower * 1.7;
    // static: grains and rolling lines, new twenty times a second, only in the iris
    vec2 g = floor(q * 12.0); float z = floor(uTime * 20.0), snow = hash(g.x * 1.7 + g.y * 37.3 + z * 5.1), roll = 0.72 + 0.28 * sin(q.y * 42.0 - uTime * 9.0);
    iris = mix(iris, mix(vec3(0.80, 0.94, 1.10), vec3(1.10, 0.92, 0.80), step(0.5, fract(snow * 7.0))) * (0.34 + 1.9 * snow * snow) * (0.5 + 0.5 * roll) * mix(1.0, 0.45, smoothstep(0.93, 1.0, d)), uStatic);
    // spiral: two arms of cream and ruby that wind into the pupil and keep turning
    float arm = sin(a * 2.0 + log(max(d, 0.12)) * 5.5 + uTime * 2.6), soft = clamp(one * 5.5 / max(d, 0.2), 0.10, 0.9);
    iris = mix(iris, mix(vec3(0.42, 0.006, 0.016), vec3(1.35, 0.88, 0.44), smoothstep(-soft, soft, arm)) * mix(1.0, 0.35, smoothstep(0.88, 1.0, d)) * (1.0 + 0.5 * uPower), uSpiral);
    vec3 col = mix(ball, iris, 1.0 - smoothstep(1.0 - one, 1.0 + one, d));
    col = mix(vec3(0.0015, 0.0006, 0.0005), col, smoothstep(uPupil * mix(1.0, 0.55, max(uStatic, uSpiral)) - one, uPupil * mix(1.0, 0.55, max(uStatic, uSpiral)) + one, d));
    col *= 1.0 - 0.62 * top * (1.0 - smoothstep(0.05, 0.52, vIn.x));                                       // the top lid's shade
    vec2 h = vP - uIris; float s = mix(1.0, 1.35, uClassic);
    col += vec3(1.0, 0.93, 0.82) * (1.9 * window(h - vec2(-0.052, 0.040), vec2(0.011, 0.015) * s) + 0.5 * window(h - vec2(0.055, -0.045), vec2(0.006) * s));
    // the lids: a line that swells in the middle, heavier on top; shut, the two become one
    float mid = smoothstep(0.30, 0.05, abs(vP.x - uIris.x)), w = mix(1.3, mix(1.2, 3.0, mid), top); w = mix(4.6, w, smoothstep(0.0, 0.25, uOpen));
    col = mix(vec3(1.0, 0.42, 0.045) * mix(0.70, 2.3 + 0.9 * (1.0 - smoothstep(0.0, 0.25, uOpen)), max(top, 1.0 - smoothstep(0.0, 0.25, uOpen))), col, smoothstep(w - 0.7, w + 0.7, px));
    float al = smoothstep(0.0, 1.0, px) * uFade; o = vec4(col * uGain * al, al);
#ifdef RV_MAT
    if (uMatK.x > 0.001) { vec4 fresh = eyeNew(iris, q, d, one); o = mix(o, vec4(fresh.rgb * uGain, fresh.a) * uFade, uMatK.x); }
#endif
  }`;

  // both looks share one pair on one canvas: one drawing program, prepared before the show by js/host28/mask-ready.js
  let style = '', force = 0; const choose = (s) => (style = s === 'static' || s === 'spiral' ? s : '');
  /** how much energy is in them: a little with the music, much with a spell or a high hype level */
  function power(t, kicks, level) {
    let m = 0; try { const H = root.RVHandSpells; if (H && H.enabled && H.enabled() && ['fire', 'lightning', 'void', 'star', 'mech', 'wings', 'vanish'].includes((H.hint() || {}).kind)) m = 1; } catch (_) { /* no spells here */ }
    try { m = Math.max(m, clamp((root.RVHypeForms.level() - 1) / 3, 0, 1)); } catch (_) { /* no hype here */ }
    const k = kicks && kicks[0] && kicks[0][0] >= 0 ? clamp(kicks[0][1], 0, 1) * Math.exp(-kicks[0][0] * 5) : 0, want = 0.10 + 0.14 * clamp(level, 0, 1) + 0.9 * m; force += (want - force) * 0.08; return force * (1 + 0.4 * k);
  }
  const one = new WeakMap(), program = (G) => { let p = one.get(G); if (!p) { one.set(G, p = G.program(VS, FS)); if (root.RVMaterial) root.RVMaterial.on(G).twin(p, VS, FS); } return p; }, pairs = new WeakMap();
  const busy = (gl) => { const c = root.VTMaskGL && root.VTMaskGL.create; return !!(c && c.busy && c.busy(gl, VS, FS)); };
  function on(G) { let p = pairs.get(G); if (!p) pairs.set(G, p = pair(G)); return p; }
  function pair(G) {
    const gl = G.gl, beat = clock(), look = aim(), data = new Float32Array(FLOATS); let gpu = null, off = false, seen = 0, was = 0;
    const build = () => { const p = program(G), vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      G.attrib(p, 'aPos', b, 3, { stride: 20, offset: 0 }); G.attrib(p, 'aIn', b, 2, { stride: 20, offset: 12 }); gl.bindVertexArray(null); return { p, vao, b }; };
    function draw(c) {
      if (off || (root.RVMaskParts && root.RVMaskParts.eyes === false)) return false;
      try {
        if (!gpu && busy(gl)) return false;      // (a moment longer with the old eyes, not a picture that stands still)
        if (!gpu) gpu = build();
        if (!(c.fade > 0.004)) return true;
        const m = c.model, turn = Math.atan2(m[8], m[10]), s = beat.step(c.t, { open: c.eyes.map((e) => e.open), kicks: c.kicks, level: c.audio.level });
        const at = c.eyes.map((e, i) => { lids(c.co, i, { look: c.look, lid: s.lid[i], turn: turn * (was > 0.5 ? 0.55 : 1) }, data, i * FLOATS / 2); return look(c.co, e, i); });
        if (was > 0.5) room(data);
        gl.bindBuffer(gl.ARRAY_BUFFER, gpu.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        const M = root.RVMaterial, maps = c.cam ? (c.look === 'core' ? 'core-eye' : 'classic-eye') : '', P = M ? M.on(G).pick(gpu.p, maps, { part: 'Eyes' }) : gpu.p;
        P.use().u('uPart', 0).u('uModel', m).u('uViewProj', c.vp).u('uTurn', turn).u('uPupil', s.pupil).u('uClassic', c.look === 'classic' ? 1 : 0).u('uGain', c.gain).u('uSmile', c.smile || 0).u('uMood', c.mood || [1, 0.4, 0.05]).u('uTime', c.t % 200).u('uStatic', style === 'static' ? 1 : 0).u('uSpiral', style === 'spiral' ? 1 : 0).u('uPower', power(c.t, c.kicks, c.audio.level));
        let mk = 0; if (M) { P.u('uCam', c.cam || [0, -0.6, 14]).u('uMatPx', (G.H || 1280) / 1280); mk = M.on(G).bind(P, maps, { part: 'Eyes' }); } was = mk; if (mk > 0.5) gl.enable(gl.DEPTH_TEST);      // (in the maps' look his own nose may stand before the far eye)
        gl.bindVertexArray(gpu.vao);
        for (let i = 0; i < 2; i++) {
          // a head turned far away takes its far eye with it (turn > 0 shows more of the picture-left side)
          const away = (i ? 1 : -1) * turn > 0 ? sstep(mk > 0.5 ? 1.05 : 0.73, mk > 0.5 ? 1.25 : 0.96, Math.abs(turn)) : 0; if (away >= 1) continue;
          const e9 = edges(data, i * FLOATS / 2); P.uv('uLidT', 1, e9.T).uv('uLidB', 1, e9.B).u('uLidX', [e9.x0, e9.x1, e9.y, 1 - s.lid[i]]).u('uIris', [at[i].x, at[i].y]).u('uR', at[i].r).u('uOpen', s.lid[i]).u('uFade', c.fade * (1 - away)); gl.drawArrays(gl.TRIANGLES, i * SIDES * 3, SIDES * 3);
        }
        seen++; return true;
      } catch (e) { off = true; if (typeof console !== 'undefined') console.warn('new mask eyes switched off, the old ones are drawn: ' + String(e && e.message || e).slice(0, 160)); return false; }
      finally { try { gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } catch (_) { /* the picture is gone */ } }
    }
    return { draw, stats: () => ({ off, seen, ...beat.state() }) };
  }
  return { on, program, busy, choose, power, style: () => style, clock, aim, lids, RING, FLOATS };
});
