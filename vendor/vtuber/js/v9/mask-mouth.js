// THE MOUTH of the default face and Reactiv Core (Dec 31). Both had a line of light where the lips meet and nothing else, so a
// shut mouth was a streak and an open one a brown hole. Now: two rounded lips in ruby enamel with a thin gold edge, a near-black
// inside with an ember that breathes with the song, a row of upper teeth and a tongue.
//   VTMaskMouth.on(G) -> { draw({ look: 'core' | 'classic', co, bs, names, t, audio, model, vp, fade, gain }) -> drawn? }
//   VTMaskMouth.shape(co, face, out) the numbers only: where every corner stands
// The lips follow the host's own lip points. Where the points lag behind what the phone says (jaw, smile), the phone's word is
// added, never taken away, so singing and a smile always show.
//   RVMaskParts.mouth = false, or any error: false comes back and the caller draws the mouth it had before
// Units: 1 = the distance between the eyes. Solid like the eyes (js/v9/mask-eyes.js): the points are only added light.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VTMaskMouth = api;
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  // corner to corner, picture-left to picture-right: outer and inner edge of the upper lip, inner and outer edge of the lower lip
  const EDGE = [[61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291], [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308], [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291]];
  const CUTS = 4, COLS = 10 * CUTS + 1, LIP = 6, IN = 2, ROWS = LIP * 2 + IN, STRIDE = 9, FLOATS = COLS * ROWS * STRIDE;
  const JAW = 0.24, WIDE = 0.53, SMILE = 0.36;      // measured on a real face: the gap of an open jaw, a mouth at rest, how much wider a smile is
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  const INDEX = (() => {      // two lips and the inside; the inside first, the lips lie over its edge
    const q = [], band = (from, rows) => { for (let r = 0; r < rows - 1; r++) for (let c = 0; c < COLS - 1; c++) { const a = (from + r) * COLS + c, b = a + COLS; q.push(a, b, a + 1, a + 1, b, b + 1); } };
    band(LIP * 2, IN); band(0, LIP); band(LIP, LIP); return new Uint16Array(q);
  })();
  /** what the phone says about the mouth, by name */
  function face(bs, names) {
    const at = (n) => { const i = bs && names ? names.indexOf(n) : -1; return i < 0 ? 0 : clamp(bs[i] || 0, 0, 1); };
    return { jaw: at('jawOpen') * (1 - at('mouthClose')), smile: (at('mouthSmileLeft') + at('mouthSmileRight')) / 2, round: Math.max(at('mouthFunnel'), at('mouthPucker')), tongue: at('tongueOut') };
  }
  const P = EDGE.map(() => new Float32Array(33)), S = EDGE.map(() => new Float32Array(COLS * 3));
  /** every corner: place, along (-1 .. 1), across (lip: 0 outer edge .. 1 inner edge; inside: 0 top .. 1 bottom), part (0 upper, 1 lower, 2 inside), gap, direction across */
  function shape(co, f, out) {
    EDGE.forEach((e, j) => e.forEach((v, i) => { for (let k = 0; k < 3; k++) P[j][i * 3 + k] = co[v * 3 + k]; }));
    const k = f.full || 0, x0 = P[0][0], x1 = P[0][30], cx = (x0 + x1) / 2, half = Math.max(0.05, Math.abs(x1 - x0) / 2), gap0 = Math.max(0, P[1][16] - P[2][16]);
    const more = clamp(JAW * sstep(0.04, 0.22, f.jaw) * f.jaw * 1.25 - gap0, 0, 0.30), wide = clamp(WIDE * (1 + SMILE * f.smile) - half * 2, 0, 0.16) * sstep(0.15, 0.45, f.smile), tight = more > 0.02 ? 0.16 * f.round : 0;
    for (let i = 0; i < 11; i++) {
      const s = (i - 5) / 5, mid = 1 - s * s, up = wide * 0.55 * s * s;
      // the lips themselves a little fuller than life, so they read on a phone; the corners stay where they are
      const u = Math.sqrt(mid), a = P[0][i * 3 + 1] - P[1][i * 3 + 1], b = P[2][i * 3 + 1] - P[3][i * 3 + 1];
      if (P[2][i * 3 + 1] > P[1][i * 3 + 1]) P[1][i * 3 + 1] = P[2][i * 3 + 1] = (P[2][i * 3 + 1] + P[1][i * 3 + 1]) / 2;      // lips never cross
      P[0][i * 3 + 1] = P[1][i * 3 + 1] + Math.max(a * (1.02 + 0.16 * k), (0.058 + 0.014 * k) * u); P[3][i * 3 + 1] = P[2][i * 3 + 1] - Math.max(b * (1.08 + 0.20 * k), (0.080 + 0.022 * k) * u);      // (k: real lips are fuller; only their outer edges move, the opening stays his)
      for (let j = 0; j < 4; j++) { const p = P[j]; p[i * 3] = cx + (p[i * 3] - cx) * (1 + wide / half) * (1 - tight); p[i * 3 + 1] += up + (j < 2 ? 0.22 : -0.78) * more * Math.pow(mid, 0.6); }
    }
    for (let j = 0; j < 4; j++) for (let c = 0; c < COLS; c++) {      // smooth between the points
      const i = Math.min(9, Math.floor(c / CUTS)), t = c / CUTS - i, p = P[j], n = (x) => clamp(x, 0, 10) * 3;
      for (let k = 0; k < 3; k++) { const a = p[n(i - 1) + k], b = p[n(i) + k], d = p[n(i + 1) + k], e = p[n(i + 2) + k]; S[j][c * 3 + k] = 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); }
    }
    let o = 0, open = 0;
    const row = (A, B, v, part) => { for (let c = 0; c < COLS; c++) {
      const q = c * 3, dx = B[q] - A[q], dy = B[q + 1] - A[q + 1], l = Math.hypot(dx, dy) || 1, g = Math.max(0, S[1][q + 1] - S[2][q + 1]); if (g > open) open = g;
      out[o++] = A[q] + dx * v; out[o++] = A[q + 1] + dy * v; out[o++] = A[q + 2] + (B[q + 2] - A[q + 2]) * v + (part < 2 ? 0.02 + (0.035 + 0.020 * k) * Math.sin(Math.PI * v) : 0);
      out[o++] = c / (COLS - 1) * 2 - 1; out[o++] = v; out[o++] = part; out[o++] = g; out[o++] = dx / l; out[o++] = dy / l;
    } };
    for (let r = 0; r < LIP; r++) row(S[0], S[1], r / (LIP - 1), 0);
    for (let r = 0; r < LIP; r++) row(S[3], S[2], r / (LIP - 1), 1);
    for (let r = 0; r < IN; r++) row(S[1], S[2], r / (IN - 1), 2);
    return { open, half: half * (1 + wide / half) * (1 - tight), cx, tongue: f.tongue };
  }

  // THE LIPS AND THE FACE ARE ONE SKIN (Dec 31). The lips above are not where the face's own points are: they are fuller, open further, stretch with a smile. The skin round
  // them stayed behind, and between the two one saw through his head. weld() carries the skin along: every lip corner exactly, the cheeks and the chin less and less.
  const seats = new WeakMap(), LIPS4 = EDGE.flat();
  function seat(M) {
    let s = seats.get(M); if (s) return s; const at = new Float32Array(M.nCoarse * 3).fill(NaN), best = new Float32Array(M.nCoarse);
    for (let f = 0; f < M.nFine; f++) for (let k = M.ptr[f]; k < M.ptr[f + 1]; k++) { const c = M.col[k]; if (M.wgt[k] > best[c]) { best[c] = M.wgt[k]; for (let q = 0; q < 3; q++) at[c * 3 + q] = M.rest[f * 3 + q]; } }
    const lip = [...new Set(LIPS4)], is = new Set(lip), mid = (at[13 * 3 + 1] + at[14 * 3 + 1]) / 2, go = [], used = new Uint8Array(M.nCoarse);
    for (let c = 0; c < M.nCoarse; c++) {
      if (is.has(c)) { go.push([c, [[c, 1]]]); used[c] = 1; continue; } if (!(best[c] > 0)) continue;
      const d = lip.map((v) => Math.hypot(at[c * 3] - at[v * 3], at[c * 3 + 1] - at[v * 3 + 1], 0.6 * (at[c * 3 + 2] - at[v * 3 + 2]))), near = Math.min(...d), reach = at[c * 3 + 1] > mid ? 0.30 : 0.52, k = 1 - sstep(0.02, reach, near); if (k < 0.004) continue;
      const w = d.map((x) => 1 / Math.pow(x * x + 1e-5, 2)), sum = w.reduce((a, b) => a + b, 0); go.push([c, lip.map((v, i) => [v, k * w[i] / sum]).filter((x) => x[1] > 0.002)]); used[c] = 1;
    }
    const tie = new Float32Array(M.nCoarse); for (const [c, w] of go) tie[c] = Math.min(1, w.reduce((a, x) => a + x[1], 0)); const fine = [], held = []; for (let f = 0; f < M.nFine; f++) for (let k = M.ptr[f]; k < M.ptr[f + 1]; k++) if (used[M.col[k]]) { let q = 0; for (let j = M.ptr[f]; j < M.ptr[f + 1]; j++) q += tie[M.col[j]] * M.wgt[j]; fine.push(f); held.push(Math.max(0, Math.min(1, q * q * (3 - 2 * q)))); break; }
    seats.set(M, s = { go, fine: Int32Array.from(fine), held: Float32Array.from(held), by: new Float32Array(M.nCoarse * 3), out: new Float32Array(M.nFine * 3) }); return s;
  }
  function weld(core, f, scratch, k = 1, shrink = 0) {      // shrink: how far inside its own surface the face is drawn (uShrink). Round the lips that is taken back, or the lips float over it when he nods
    const M = core.mesh, s = seat(M), co = core.coarse, by = s.by; shape(co, f, scratch);
    const to = {}, over = (j, i, q) => j === 0 || j === 3 ? P[j][i * 3 + q] : P[j][i * 3 + q] + (P[j === 1 ? 0 : 3][i * 3 + q] - P[j][i * 3 + q]) * (j === 1 ? 0.44 : 0.50) * (1 - Math.pow(Math.abs(i - 5) / 5, 1.7)) - (q === 2 ? 0.075 * (1 - Math.pow(Math.abs(i - 5) / 5, 3)) : 0);      // the skin ends under the lips, not at their edge: and turned in behind the window: its smoothed rim looked out of the mouth
    EDGE.forEach((e, j) => e.forEach((v, i) => { to[v] = [0, 1, 2].map((q) => k * (over(j, i, q) - co[v * 3 + q])); }));
    for (const [c, w] of s.go) { let x = 0, y = 0, z = 0; for (const [v, q] of w) { const t = to[v]; x += t[0] * q; y += t[1] * q; z += t[2] * q; } by[c * 3] = x; by[c * 3 + 1] = y; by[c * 3 + 2] = z; }
    s.out.set(core.pos); const N = core.nrm; for (let i = 0; i < s.fine.length; i++) { const v = s.fine[i], g = N ? shrink * k * s.held[i] : 0; let x = 0, y = 0, z = 0; for (let p = M.ptr[v]; p < M.ptr[v + 1]; p++) { const c = M.col[p] * 3, w = M.wgt[p]; x += by[c] * w; y += by[c + 1] * w; z += by[c + 2] * w; } if (g) { x += N[v * 3] * g; y += N[v * 3 + 1] * g; z += N[v * 3 + 2] * g; } s.out[v * 3] += x; s.out[v * 3 + 1] += y; s.out[v * 3 + 2] += z; }
    return s.out;
  }
  // The window into the mouth (after shape()): it reaches under both lips and past both corners, a little behind the skin, so the skin itself draws its edge
  const DROWS = 6, DEEP = DROWS * COLS, DEEPIX = (() => { const q = []; for (let r = 0; r < DROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c, b = a + COLS; q.push(a, b, a + 1, a + 1, b, b + 1); } return new Uint16Array(q); })();
  function window_(out) {
    const mid = (COLS - 1) / 2 * 3, [uo, ui, li, lo] = S, rows = [[ui, uo, 0.75, 0.055], [ui, uo, 0.25, 0.040], [ui, li, 0.02, 0.010], [ui, li, 0.98, 0.010], [li, lo, 0.25, 0.040], [li, lo, 0.75, 0.055]]; let o = 0;
    for (const [A, B, v, back] of rows) for (let c = 0; c < COLS; c++) {
      const q = c * 3, s = c / (COLS - 1) * 2 - 1, e = v > 0 && back < 0.02 ? 0 : Math.pow(Math.abs(s), 6) * 2.6, end = s < 0 ? 0 : (COLS - 1) * 3, y = A[q + 1] + (B[q + 1] - A[q + 1]) * v;
      out[o++] = A[q] + (B[q] - A[q]) * v + (uo[end] - ui[end]) * e; out[o++] = y + (uo[end + 1] - ui[end + 1]) * e; out[o++] = A[q + 2] + (B[q + 2] - A[q + 2]) * v - back + (uo[end + 2] - ui[end + 2]) * e;
      out[o++] = s; out[o++] = ui[q + 1] - y; out[o++] = 3; out[o++] = Math.max(0, ui[q + 1] - li[q + 1]); out[o++] = 0; out[o++] = 1;
    }
    return [ui[mid + 1], li[mid + 1], Math.min(ui[mid + 2], li[mid + 2]) - 0.050, Math.max(0, ui[mid + 1] - li[mid + 1])];
  }

  // The lips share the eyes' drawing program (js/v9/mask-eyes.js puts these two pieces into its own): not one program more to prepare
  const GLSL = { vs: `
  layout(location = 2) in vec2 aDir; out vec4 mIn; out vec3 mN, mP, mT, mW, mD; 
  void lipsAt() { float a = aIn.y * 3.14159265; mP = aPos; mIn = aIn; mN = mat3(uModel) * vec3(-aDir * cos(a) * 0.95, 0.42 + 0.75 * sin(a)); mD = vec3(aDir, aIn.y * aIn.w); mT = mat3(uModel) * vec3(aIn.z < 0.5 ? vec2(-aDir.y, aDir.x) : vec2(aDir.y, -aDir.x), 0.0); mW = (uModel * vec4(aPos, 1.0)).xyz; }`, fs: `
  in vec4 mIn; in vec3 mN, mP, mT, mW, mD; uniform vec4 uMouth; uniform vec3 uCam; uniform mat4 uModel; uniform float uCore, uLevel, uTongue;
#ifdef RV_MAT
  // LIVING LIPS (js/v9/mask-material.js, maps classic-lips): blood under a thin folded skin, a broken film of water, red light through the thin edge
  Maps gM; vec3 gT; float gLip = 0.0;
  Surf lipSkin(float low, float s, float v, float gap, out float al) {
    // stretched over a wide mouth the lip gets thinner, and its folds are pulled flat
    float wide = smoothstep(0.10, 0.46, uMouth.x), e0 = (low > 0.5 ? 0.20 : 0.15) * wide, v1 = v; v = sat((v - e0) / (1.0 - e0));
    float across = min(v, 0.990) * 0.5, open = sat(gap * 7.0); vec2 uv = vec2(s * 0.5 + 0.5, low > 0.5 ? 1.0 - across : across);
    // the lip's own form: a raised border, full in the middle, turned in where the lips meet; the upper one keeps its bow and its two pillows
    float top = low > 0.5 ? 0.42 : 0.60, slope = v < top ? (low > 0.5 ? 1.05 : 0.72) * (1.0 - 0.30 * wide) * sin((1.0 - v / top) * 1.5708) * smoothstep(-0.02, 0.16, v) : -(low > 0.5 ? 1.15 : 0.95) * pow(max((v - top) / (1.0 - top), 0.0), 1.3), side = low > 0.5 ? 0.30 * s + 0.10 * s * exp(-s * s * 9.0) : 0.30 * s - 0.34 * sin(s * 7.0) * exp(-s * s * 6.0);
    vec3 Ng = normalize(mat3(uModel) * vec3(-mD.xy * slope + vec2(side, low > 0.5 ? -0.05 : 0.05), 1.0)), T = tangentOf(mT, Ng), V = normalize(uCam - mW);
    float spread, dr; Maps m = mapsAt(uv, 0.0); gM = m; vec3 N = normalOf(uv, Ng, T, vec2(s * 5.0, v * 1.15 + low * 0.37), 1.0 - 0.40 * wide, 0.0, spread, dr);
    Surf q = surf(); q.base = m.col * (uCore > 0.5 ? vec3(0.50, 0.42, 0.62) : vec3(0.74, 0.44, 0.62));
    q.N = N; q.T = T; { vec3 b = (textureLod(uMatNrm, uv, 4.6).xyz * 255.0 - 128.0) / 127.0; if (uMatShow.y == 3) b = vec3(0.0, 0.0, 1.0); q.Ng = normalize(T * b.x + cross(Ng, T) * b.y + Ng * max(b.z, 0.2)); } q.clear = 1.0;      // the film of water lies over the full cushions and the big folds, not over every small line: one soft shine on each cushion, not frost
    q.ao = m.ao; q.f0 = 0.022; q.skin = 1.0; q.thin = m.thin; q.wet = m.glow * (1.0 - 0.25 * wide) * 1.25; q.rough = roughOf(m.rough, spread, dr); q.coatR = clamp(0.20 + 0.45 * (m.rough - 0.32) + dr * 0.15, 0.13, 0.34);
    q.shade = heightShade(uv, Ng, T, m.ht, 0.034, 9.0);
    float pit = hollow(uv, m.ht, 4.0) * (1.0 - 0.5 * wide); q.base *= mix(vec3(1.0), vec3(0.72, 0.58, 0.62), sat(pit * 12.0)); q.base *= 1.0 + vec3(0.14, 0.18, 0.16) * sat(-pit * 14.0) + vec3(0.10, 0.16, 0.15) * wide * smoothstep(0.1, 0.5, v); q.coatR = clamp(q.coatR + 0.06 * sat(pit * 12.0), 0.13, 0.38);      // blood shows darker in the folds; between them, and when the lip is pulled tight, the skin is paler
    gT = normalize(vec3(dot(N, T), dot(N, cross(Ng, T)), dot(N, Ng))); gLip = 1.0;
    // the border: clear at the cupid's bow, elsewhere the red of the lip runs out into the face, wider here and narrower there
    float e = v1 - e0 + 0.045 * (m.ht - 0.5) + 0.010 * sin(s * 23.0) + 0.006 * sin(s * 61.0 + 1.0), aa = fwidth(v1) + 0.004, soft = 0.10 + 0.05 * sin(s * 5.3 + 0.6 + low * 2.0) + 0.035 * sin(s * 14.0 + low) - 0.07 * exp(-s * s * 12.0) * (1.0 - low); al = smoothstep(0.012 - aa, 0.030 + soft + aa, e) * smoothstep(1.0, 0.86, abs(s)); return q;
  }
  // THE INSIDE OF THE MOUTH: the opening is a window, and behind it stand real shapes the eye's own ray meets: two curved rows of teeth that keep their size, a
  // tongue, and the dark. So they shift against the lips when the head turns, run back into the shadow and cannot be drawn outside the opening (formulas, no maps)
  uniform vec4 uJaw;      // height of the upper lip's inner edge in the middle, of the lower one's, how far forward the teeth stand, how far apart the lips are
  /** one row of teeth: a = the place on the arch as an angle. Gives the tooth's number, -1..1 across it, and its own chance number */
  vec3 toothAt(float a, float first) {
    float b = abs(a) / first, id = b < 1.0 ? 0.0 : b < 1.76 ? 1.0 : b < 2.62 ? 2.0 : b < 3.42 ? 3.0 : b < 4.22 ? 4.0 : 5.0, p = id < 0.5 ? 0.0 : id < 1.5 ? 1.0 : id < 2.5 ? 1.76 : id < 3.5 ? 2.62 : id < 4.5 ? 3.42 : 4.22, q = id < 0.5 ? 1.0 : id < 1.5 ? 1.76 : id < 2.5 ? 2.62 : id < 3.5 ? 3.42 : id < 4.5 ? 4.22 : 5.4;
    return vec3(id, (b - p) / (q - p) * 2.0 - 1.0, fract(sin((id + (a < 0.0 ? 7.0 : 1.0)) * 12.9898) * 43758.5453));
  }
  /** a row of teeth on an upright oval: front = how far forward, y1 = the height of the cutting edge, dir = 1 upper row (it hangs), -1 lower row (it stands) */
  Surf teeth(vec3 p, vec3 rd, vec2 r, float front, float y1, float first, float dir, float px, out float k, out float turn) {
    Surf q = surf(); k = 0.0; turn = 1.5; vec2 c = vec2(uMouth.y, front - r.y), o2 = (p.xz - c) / r, d2 = rd.xz / r; float A = dot(d2, d2), B = dot(o2, d2), C = dot(o2, o2) - 1.0, D = B * B - A * C; if (D < 0.0) return q;
    float t = (-B - sqrt(D)) / A; vec3 h = p + rd * t; vec2 e = (h.xz - c) / r; if (e.y < 0.0) return q; float a = atan(e.x, e.y); turn = abs(a); vec3 T = toothAt(a, first); float id = T.x, tt = T.y, own = T.z, at = abs(tt), len = 0.150 - 0.008 * id;
    float y = dir * (h.y - y1) - (0.008 * own + 0.010 * step(0.5, id) * step(id, 1.5) + 0.022 * a * a) - (id > 1.5 && id < 2.5 ? 0.012 * at * at : 0.0) - 0.015 * at * at * at * at, e1 = px / 0.9;      // height over the cutting edge: rounded corners, a pointed eye tooth, the row rises to the back
    if (y < -e1 || turn > 1.45) return q; k = smoothstep(-e1, e1, y) * smoothstep(1.45, 1.20, turn);
    float near = 1.0 - at, w = max(fwidth(tt), 0.0); w = w > 0.6 ? 0.25 : w; float slit = smoothstep(0.0, 0.10 + 0.16 * sat(1.0 - y / 0.035) + 1.2 * w, near), root = smoothstep(len - 0.012, len + 0.010, y + 0.016 * tt * tt);
    vec3 n0 = normalize(vec3(e.x / r.x, 0.0, e.y / r.y)), s0 = vec3(n0.z, 0.0, -n0.x), n = normalize(n0 + s0 * (0.70 * tt * tt * tt + 0.10 * tt + 0.10 * (own - 0.5) + 0.05 * sin(tt * 7.0 + own * 9.0)) + vec3(0.0, dir * (0.20 * y / len - 0.50 * smoothstep(0.022, 0.0, y)), 0.0)); mat3 M = mat3(uModel);
    q.T = normalize(M * s0); q.N = q.Ng = normalize(M * n); q.f0 = 0.048; q.skin = 0.55; q.thin = 0.10 * smoothstep(0.030, 0.0, y); q.rough = 0.34; q.wet = 0.80 * smoothstep(0.10, 0.45, dot(n, -rd)); q.coatR = 0.16 + 0.05 * own;
    q.base = mix(vec3(0.640, 0.555, 0.440), vec3(0.560, 0.420, 0.270), sat(y / len)) * (0.92 + 0.10 * own) * (1.0 - 0.045 * id); q.base = mix(q.base, vec3(0.50, 0.47, 0.42), 0.45 * smoothstep(0.018, 0.0, y));      // ivory, warmer to the gum, a little glassy at the edge
    q.base = mix(q.base, vec3(0.270, 0.040, 0.042), root); q.ao = mix(0.16, 1.0, slit) * (1.0 - 0.25 * root); q.base *= mix(vec3(0.42, 0.22, 0.17), vec3(1.0), slit); q.shade = mix(0.2, 1.0, slit); return q;
  }
  Surf mouthIn(vec3 p, float under, float gap) {      // p: the place in the window, under: how far below the upper lip's edge, gap: how far the lips are apart right here
    vec3 rd = normalize(transpose(mat3(uModel)) * (mW - uCam)); mat3 M = mat3(uModel); float px = length(vec2(dFdx(p.x), dFdy(p.y))) * 0.75 + 1e-5, wide = smoothstep(0.03, 0.17, uJaw.w), x = (p.x - uMouth.y) / uMouth.z;
    // the dark: a wet red wall close behind the lips, black where it goes down
    Surf all = surf(); all.base = mix(vec3(0.016, 0.0012, 0.0018), vec3(0.110, 0.0080, 0.0095), sq(smoothstep(0.45, 1.05, abs(x))) + 0.25 * smoothstep(0.10, 0.0, under)); all.rough = 0.6; all.skin = 1.0; all.wet = 0.0; all.T = normalize(M[0]); all.N = all.Ng = normalize(M * vec3(-0.6 * x, 0.25, 1.0)); all.ao = 0.02 + 0.11 * sq(smoothstep(0.25, 1.05, abs(x))) + 0.10 * (1.0 - wide); all.shade = 0.0;
    // the tongue: a cushion with a groove, light on its front half, gone in the dark behind
    { vec3 c = vec3(uMouth.y, uJaw.y - 0.045 + 0.045 * uTongue, uJaw.z - 0.345 + 0.170 * uTongue), r = vec3(0.250 - 0.03 * uTongue, 0.110 + 0.02 * wide, 0.300), o2 = (p - c) / r, d2 = rd / r; float A = dot(d2, d2), B = dot(o2, d2), C = dot(o2, o2) - 1.0, D = B * B - A * C;
      if (D > 0.0) { float t = (-B - sqrt(D)) / A; vec3 h = p + rd * t, n = normalize((h - c) / (r * r)); float gx = (h.x - c.x) / 0.040, groove = exp(-gx * gx) * smoothstep(0.2, 0.9, n.y), back = smoothstep(-0.46, -0.10, h.z - uJaw.z), rim = smoothstep(0.0, 0.18, sqrt(D) / A / max(r.x, 0.01)); vec2 tp = h.xz * vec2(5.2, 4.1); vec3 g = textureLod(uMatDet, tp, 1.5).xyz - 0.502;
        Surf q = surf(); q.T = normalize(M[0]); q.skin = 1.0; q.base = mix(vec3(0.130, 0.012, 0.016), vec3(0.250, 0.036, 0.036), back) * (1.0 - 0.45 * groove) * (1.0 + 0.9 * g.z); q.rough = 0.50; q.f0 = 0.028; q.wet = 0.62 * back * (1.0 - 0.6 * groove) * smoothstep(0.35, 0.80, rim) * smoothstep(0.12, 0.45, dot(n, -rd)); q.coatR = 0.26 + 0.25 * g.z; q.thin = 0.06; q.f0 *= smoothstep(0.12, 0.45, dot(n, -rd)); q.base *= 0.25 + 0.75 * smoothstep(0.05, 0.40, dot(n, -rd));
        q.Ng = normalize(M * normalize(n + vec3(0.85 * gx * exp(-gx * gx), 0.0, 0.0))); q.N = normalize(q.Ng + M * vec3(g.x, 0.0, g.y) * 0.35); q.ao = (0.02 + 0.55 * back * rim) * mix(0.08, 1.0, smoothstep(0.15, 0.55, dot(n, -rd))); q.shade = back * wide * smoothstep(0.20, 0.60, dot(n, -rd)); all = blend(all, q, smoothstep(0.0, 0.03, D / A) * smoothstep(0.02, 0.10, uJaw.w)); } }
    float k, a; Surf q = teeth(p, rd, vec2(0.290, 0.265), uJaw.z - 0.040, uJaw.y + 0.004 + 0.030 * smoothstep(0.10, 0.26, uJaw.w), 0.215, -1.0, px, k, a);      // the lower row, only just over the lip
    k *= smoothstep(0.05, 0.13, uJaw.w) * (1.0 - uTongue); if (k > 0.003) { { float f = smoothstep(1.10, 0.25, a); q.base *= f; q.ao *= 0.55 * f; q.shade *= 0.6 * wide * f; q.wet *= f; } all = blend(all, q, k); }
    q = teeth(p, rd, vec2(0.330, 0.300), uJaw.z, uJaw.x - min(0.078, 0.55 * uJaw.w), 0.330, 1.0, px, k, a);
    if (k > 0.003) { q.ao *= (0.10 + 0.90 * smoothstep(-0.006, 0.048, under)) * smoothstep(1.25, 0.30, a); q.base *= smoothstep(1.35, 0.45, a); q.shade *= smoothstep(0.004, 0.050, under) * smoothstep(1.15, 0.30, a); q.wet *= smoothstep(1.1, 0.5, a); all = blend(all, q, k); }
    float part = smoothstep(0.002, 0.050, gap); all.ao *= mix(0.06, 1.0, part); all.base *= mix(0.30, 1.0, part); all.shade *= part; all.wet *= part; return all;      // lips only just apart: a soft dark line, the teeth come out of it
  }
#endif
  void lips() {
    float part = floor(mIn.z + 0.5), s = mIn.x, v = mIn.y, gap = mIn.w, open = smoothstep(0.015, 0.07, uMouth.x); vec3 col = vec3(0.0); float al = 1.0;
#ifdef RV_MAT
    vec4 fresh = vec4(0.0); bool within = part > 2.5; if (within || (uMatK.x > 0.001 && part < 1.5)) {      // (one surface first, then one light for it)
      float fa = 1.0; Surf q; if (within) q = mouthIn(mP, v, gap); else q = lipSkin(part, s, v, gap, fa); vec3 lit = material(q, normalize(uCam - mW));
      if (within) { o = vec4(lit * uGain, 1.0) * (uFade * uMatK.x); return; } if (gLip > 0.5 && showMap(gM, gT, lit)) fa = 1.0; fresh = vec4(lit, fa); }
    if (uMatK.x > 0.999) { al = fresh.a * uFade; o = vec4(fresh.rgb * uGain * al, al); return; }
#endif
    if (part < 1.5) {
      // ruby enamel: deep in the folds, one broad soft light from above, one sharp window on it, a gold edge
      vec3 N = normalize(mN), K = normalize(vec3(-0.35, 0.62, 0.70)), H = normalize(K + vec3(0.0, 0.0, 1.0));
      float d = max(dot(N, K), 0.0), low = part, px = v / max(fwidth(v), 1e-5), pin = (1.0 - v) / max(fwidth(v), 1e-5);
      float folds = 0.90 + 0.10 * sin(mP.x * 95.0 + s * 3.0), side = 1.0 - 0.45 * pow(abs(s), 3.0);
      vec3 ruby = mix(vec3(0.40, 0.010, 0.012), vec3(0.30, 0.012, 0.008), uCore);
      col = ruby * (0.10 + mix(0.62, 1.05, low) * d * d) * folds * side;
      col += vec3(1.0, 0.56, 0.30) * pow(max(dot(N, H), 0.0), 26.0) * mix(0.07, 0.20, low) * side * (0.75 + 0.25 * folds);
      col += vec3(1.0, 0.80, 0.58) * smoothstep(0.965, 0.990, dot(N, normalize(vec3(-0.10, 0.36, 0.93)))) * low * smoothstep(0.62, 0.25, abs(s + 0.16 + uTurn * 0.25)) * 0.50;
      col *= mix(1.0, 0.22, smoothstep(0.72, 1.0, v));                                            // where the lips meet: dark
      float w = mix(1.6, 3.2, smoothstep(1.0, 0.3, abs(s))); vec3 gold = vec3(1.0, 0.44, 0.060) * mix(1.70, 1.15, low) * (0.75 + 0.6 * d);
      col = mix(gold, col, smoothstep(w - 0.8, w + 0.8, px));
      col += vec3(1.0, 0.16, 0.03) * (1.0 - smoothstep(0.0, 2.2, pin)) * open * (0.25 + 0.5 * uLevel);      // the ember's light on the inner edge
      al = smoothstep(0.0, 1.0, px);
    } else {
      float y = v * gap, x = (mP.x - uMouth.y) / uMouth.z + uTurn * 0.10, one = fwidth(x) + 1e-5, oy = fwidth(y) + 1e-5;
      col = vec3(0.010, 0.0012, 0.0016) + vec3(0.95, 0.075, 0.018) * exp(-pow((v - 0.78) / 0.34, 2.0) - x * x * 2.2) * (0.05 + 0.26 * uLevel) * open;
      // the tongue: a dark red cushion at the bottom, further out when the host shows it
      float ty = mix(0.60, 0.20, uTongue) + 0.42 * x * x, tk = smoothstep(ty, ty + 0.16, v) * smoothstep(0.05, 0.12, uMouth.x) * smoothstep(0.80, 0.55, abs(x));
      col = mix(col, vec3(0.30, 0.014, 0.014) * (0.35 + 0.65 * smoothstep(ty, ty + 0.35, v)) * (0.80 + 0.20 * smoothstep(0.0, 0.05, abs(x))) + vec3(1.0, 0.6, 0.4) * 0.06 * smoothstep(0.14, 0.0, abs(v - ty - 0.20)) * smoothstep(0.4, 0.1, abs(x + 0.12)), tk * 0.9);
      // upper teeth: a clean row that follows the lip, in the lip's shade at the top, thin dark lines between
      float len = min(0.058, uMouth.x * 0.36) * (1.0 - 0.45 * x * x), arch = smoothstep(0.86, 0.60, abs(x)), n = x * 5.0, c = abs(fract(n) - 0.5), r = len * (1.0 - 0.14 * pow(c * 2.0, 4.0));
      float tooth = (1.0 - smoothstep(r - oy, r + oy, y)) * arch * open, line = mix(1.0, 0.45, smoothstep(0.5 - one * 5.0 - 0.02, 0.5, c));
      col = mix(col, vec3(0.86, 0.70, 0.54) * (0.20 + 0.72 * smoothstep(0.0, 0.034, y)) * line * (1.0 - 0.55 * x * x), tooth);
      al = smoothstep(0.0, 0.004, gap);
    }
    al *= uFade; o = vec4(col * uGain * al, al);
#ifdef RV_MAT
    if (uMatK.x > 0.001) o = mix(o, vec4(fresh.rgb * uGain, 1.0) * (fresh.a * uFade), uMatK.x);      // the maps have just come in: from the old lips to the new ones
#endif
  }` };

  const program = (G) => root.VTMaskEyes.program(G), all = new WeakMap();
  const busy = (gl) => !!(root.VTMaskEyes && root.VTMaskEyes.busy(gl));
  function on(G) { let p = all.get(G); if (!p) all.set(G, p = make(G)); return p; }
  function make(G) {
    const gl = G.gl, data = new Float32Array(FLOATS); let gpu = null, off = false, seen = 0, last = null, shown = 0; const deep = new Float32Array(DEEP * STRIDE);
    const build = () => { const p = program(G), vao = gl.createVertexArray(), b = gl.createBuffer(), i = gl.createBuffer(), B = STRIDE * 4; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      G.attrib(p, 'aPos', b, 3, { stride: B, offset: 0 }); G.attrib(p, 'aIn', b, 4, { stride: B, offset: 12 }); G.attrib(p, 'aDir', b, 2, { stride: B, offset: 28 });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, INDEX, gl.STATIC_DRAW); const vaoD = gl.createVertexArray(), bD = gl.createBuffer(), iD = gl.createBuffer(); gl.bindVertexArray(vaoD); gl.bindBuffer(gl.ARRAY_BUFFER, bD); gl.bufferData(gl.ARRAY_BUFFER, deep.byteLength, gl.DYNAMIC_DRAW);
      G.attrib(p, 'aPos', bD, 3, { stride: B, offset: 0 }); G.attrib(p, 'aIn', bD, 4, { stride: B, offset: 12 }); G.attrib(p, 'aDir', bD, 2, { stride: B, offset: 28 }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iD); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, DEEPIX, gl.STATIC_DRAW);
      gl.bindVertexArray(null); return { p, vao, b, vaoD, bD }; };
    const ready = () => { if (off || (root.RVMaskParts && root.RVMaskParts.mouth === false)) return false; return !!gpu || !busy(gl); };
    function draw(c) {
      if (!ready()) return false;
      try {
        if (!gpu) gpu = build();
        if (!(c.fade > 0.004)) return true;
        const m = c.model, turn = Math.atan2(m[8], m[10]); last = shape(c.co, { ...face(c.bs, c.names), full: c.cam ? shown : 0 }, data);
        gl.bindBuffer(gl.ARRAY_BUFFER, gpu.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        const M = root.RVMaterial, lipMaps = c.cam ? (c.look === 'core' ? 'core-lips' : 'classic-lips') : '', P = M ? M.on(G).pick(gpu.p, lipMaps, { part: 'Lips' }) : gpu.p;
        P.use().u('uPart', 1).u('uModel', m).u('uViewProj', c.vp).u('uMouth', [last.open, last.cx, last.half, 0]).u('uTurn', turn).u('uCore', c.look === 'core' ? 1 : 0).u('uFade', c.fade * (1 - sstep(1.15, 1.45, Math.abs(turn)))).u('uGain', c.gain).u('uLevel', clamp(c.audio.level || 0, 0, 1)).u('uTongue', last.tongue); if (M) { P.u('uCam', c.cam || [0, -0.6, 14]); shown = M.on(G).bind(P, lipMaps, { part: 'Lips', detail: 'detail-skin', key: M.KEY.map((x) => x * (c.lamp || 1)) }); }
        if (shown > 0) {      // the inside first, behind the skin: the face itself cuts it to the opening
          P.u('uJaw', window_(deep)); gl.bindBuffer(gl.ARRAY_BUFFER, gpu.bD); gl.bufferSubData(gl.ARRAY_BUFFER, 0, deep); gl.bindVertexArray(gpu.vaoD); const row = (COLS - 1) * 6, part = (r, n) => gl.drawElements(gl.TRIANGLES, n * row, gl.UNSIGNED_SHORT, r * row * 2);
          gl.enable(gl.DEPTH_TEST); part(0, 2); part(3, 2); gl.disable(gl.DEPTH_TEST); part(2, 1);      // under the lips the skin may cover it, between their edges nothing may
        }
        gl.bindVertexArray(gpu.vao); gl.drawElements(gl.TRIANGLES, INDEX.length, gl.UNSIGNED_SHORT, 0); seen++; return true;
      } catch (e) { off = true; if (typeof console !== 'undefined') console.warn('new mask mouth switched off, the old one is drawn: ' + String(e && e.message || e).slice(0, 160)); return false; }
      finally { try { gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } catch (_) { /* the picture is gone */ } }
    }
    /** the face's own points for this picture, its skin fastened to the lips that are about to be drawn (the points themselves while the old lips are drawn) */
    const skin = (core) => { if (!(shown > 0) || off || !core.coarse || (root.RVMaskParts && root.RVMaskParts.mouth === false)) return core.pos; try { return weld(core, { ...face(core.bs, core.bsNames), full: shown }, data, shown, 0.03); } catch (e) { return core.pos; } };
    return { draw, skin, full: () => shown > 0.999 && !off, stats: () => ({ off, seen, ...(last || {}) }) };
  }
  return { on, GLSL, weld, window_, DEEP, DEEPIX, shape, face, EDGE, INDEX, FLOATS, STRIDE, COLS };
});
