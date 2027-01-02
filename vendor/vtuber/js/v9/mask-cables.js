// V9 CABLES: the cable looks of the Mask (V9-CABLES.md). The first: 'quantum' = QUANTUM FLOW (tile 2 of his cables sheet).
//   a head of black obsidian full of glitter specks, read from its rim light (round 7: its fine form is a Blender
//   normal bake, mask/v9/cables-face-normal.png); glowing almond eyes; a gold crest with a
//   gem, a ribbed tube, ear cups with light rings (Blender: tools/v9/blender_build_gear.py -> mask/v9/cables-gear.bin);
//   glowing liquid CABLES that hang from sockets on the head as ropes with weight (js/v9/cable-rig.js) and carry the
//   music (kicks run out along them, a drop lights them all and whips them) and the chat (taps and gifts run in).
// Everything here is real 3D in the Mask's own scene (a virtual camera can look at it from the side, above, below).
// The stream between his hands is the hands layer's effect 'quantum-stream' (js/v9/fx-quantum-stream.js).
//
// HOW IT IS SWITCHED: this file is loaded AFTER mask/mask-v9.js and takes its place (window.VTMaskV9) with one more
// style in the list. Reactiv Core and the classic Mask go through to mask-v9.js untouched: with this look off, the Mask
// makes exactly the graphics calls it made before (tests/v9-cables.test.js). No old file is changed for it.
//   mask.setStyle('quantum')      the change is a TRANSFORM: the gear materialises, the cables GROW out of their sockets
//   VTMaskCables.charge(0..1)     how alive the look is: 0 = dormant (dark, eyes shut off, cables dim), 1 = alive
//                                 (for a countdown: taps run IN along the cables and fill it up; see the notes)
//   VTMaskCables.hype(rank)       -1..5: the hype rank warms it (more cables lit, a brighter gem)
//   VTMaskCables.LOOKS            the palettes: a new cable look = one entry here + its between-the-hands effect
//   VTMaskCables.wake(o | null)   COUNTDOWN 2.0 (js/v9-countdown.js): its numbers for the cables, the eyes and the light
//                                 that fills the head (js/v9/cable-wake.js). null (the default) = exactly as without it.
(function (root) {
  'use strict';
  const Base = root.VTMaskV9, Rig = root.VTCableRig;
  if (!Base || !Rig) return;                             // without mask-v9.js or the rig there is nothing to add to
  const HERE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/js\/v9\/[^/]*$/, 'mask/v9/') : 'mask/v9/';
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  // A LOOK = its colours (linear light). a / b = the two cable colours (a to the picture's left), eye = the eyes' glow,
  // gem, ring = the ear cups' light, metal = the crest, tone = what the classic programs (background glow, gift effects) are tinted with.
  const LOOKS = {
    quantum: {
      label: 'Quantum Flow', effect: 'quantum-stream',
      a: [0.36, 0.09, 1.65], b: [1.75, 0.95, 0.10], eye: [0.62, 0.22, 1.70], eyeCore: [1.0, 0.92, 1.0], gem: [0.66, 0.20, 1.70], ring: [1.10, 0.25, 1.50],
      metal: [1.0, 0.70, 0.22], speck: [1.0, 0.86, 0.60],
      // Dec 31: sculpt = the head and the body are SEEN (lit form, inlaid brows and lips, a lit mouth, a body with shoulders). A look without it draws as it did.
      sculpt: { skin: [0.0100, 0.0034, 0.0180], eye: [0.36, 0.035, 1.75], inlay: [1.0, 0.62, 0.20], lip: [0.225, 0.034, 0.112], tooth: [0.62, 0.51, 0.40], tongue: [0.120, 0.016, 0.050], white: [0.200, 0.165, 0.290], flesh: [0.150, 0.026, 0.080], irisK: 0.62, body: 2 },
      eyeY: 1.36, lidTop: 0.76,
      tone: { shade: [0.0006, 0.0002, 0.0016], shade2: [0.0010, 0.0003, 0.0022], key: [0.80, 0.62, 1.0], accent: [1.0, 0.80, 0.45] },
    },
  };
  const SKULL = Rig.SKULL;
  const EYE_RING = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]];
  const EYE_OUT = [[130, 25, 110, 24, 23, 22, 26, 112, 243, 190, 56, 28, 27, 29, 30, 247], [359, 255, 339, 254, 253, 252, 256, 341, 463, 414, 286, 258, 257, 259, 260, 467]];      // (the skin round each lid point, one step further out)
  const SEG = 56, SIDES = 8;
  const TAP_EMPH = 3.4;      // countdown 2.0: how much louder a pulse running IN is with a wake (1 without)
  let CHARGE = 1, HYPE = null, FLARES = 0, WAKE = null;
  const GOLDEN = [1.75, 0.95, 0.10], GREENEST = [0.80, 1.75, 0.60], LIME = [0.10, 0.95, 0.42];      // (Matrix stays green at every hype level, and so does a warm world behind it)

  const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform mat4 uModel, uViewProj; uniform vec3 uCam, uColA, uColB; uniform float uTime, uBass, uHigh, uBeat, uLevel, uGain, uForm, uCharge, uSurge, uFlowT;
  uniform float uBody; uniform vec4 uHype;                                    // the hype rank: x = heat (HEATING UP ..), y = fire (ON FIRE, WILDFIRE), z = gold (LEGENDARY), w = cosmic (MYTHIC)
  uniform float uDim;                                    // countdown 2.0: how lit the Mask itself is (1 without a wake)
  float wakeK() { return uDim * smoothstep(0.40, 0.85, uDim); }      // glints, threads: none while it sleeps (1 without a wake)
  float hash1(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123); }
  vec3 hash3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453123); }`;
  // ---------------------------------------------------------------- what is solid: the obsidian head, the gear, the bust
  /** a music drop as one wave: [seconds since it began, how strong it still is]. hit = a drop heard in this picture (0 = none). Hits closer than 0.4 s belong to the same wave: never more than three rises in a second */
  function dropWave(S, t, hit) {
    if (S.at !== undefined && t < S.at) S.at = undefined;
    if (hit > 0 && !(t - S.at < 0.4)) { S.at = t; S.k = Math.min(1, hit); }
    const age = t - S.at, k = S.k * Math.exp(-2.1 * Math.max(0, age - 0.10)); return S.at !== undefined && k > 0.004 ? [age, k] : [0, 0];
  }
  /** January 1: how a body hangs under a head. at = where the skull sits on the neck (head space, eye distances); between hi and lo the neck
   *  passes from the skull to the chest; the chest turns about a point low in the breast. share = how much of the head's turn, nod and lean it takes; slow = how fast it comes (1 / s).
   *  still = the point of the head that stays where it is when he turns, nods or leans as the page places him: the chest hangs under that one, so it never slides against the head */
  const NECK = { at: [0, -1.2, -1.0], still: [0, -0.60, -0.44], hi: -1.25, lo: -2.20, axis: -0.98, pivot: -3.4, share: [0.175, 0.05, 0.10], slow: { turn: 6.4, side: 9.5, up: 15, size: 6 }, reach: 0.78, chin: [0, -1.95, -0.15] };
  /** model = the head as it is drawn (column by column, same size along each axis), t = seconds, S = what it remembers (an empty object at first). { neck: the head's own, chest, chin: how far his chin has moved over his breast }.
   *  Each part is a weight on a spring without a bounce, worked out exactly for the time that has passed: the same at 15 and at 60 pictures a second */
  function bodyPose(model, t, S) {
    const s = Math.hypot(model[0], model[1], model[2]), cl = (v, a) => Math.max(-a, Math.min(a, v)), P = NECK, A = P.at;
    if (!(s > 1e-6) || !Number.isFinite(model[12] + model[13] + model[14] + model[5] + model[10] + t)) return S.last || { neck: model, chest: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), chin: [0, 0] };
    const F = P.still, J = [0, 1, 2].map((r) => model[r] * F[0] + model[4 + r] * F[1] + model[8 + r] * F[2] + model[12 + r] + s * (A[r] - F[r])), W = P.slow;
    const to = [J[0], J[1], J[2], Math.log(s), P.share[0] * Math.asin(cl(-model[2] / s, 1)), P.share[1] * Math.atan2(model[6], model[10]), P.share[2] * Math.atan2(model[1], model[0])], w = [W.side, W.up, W.side, W.size, W.turn, W.turn, W.turn];
    const dt = S.t === undefined ? -1 : t - S.t, far = S.J ? Math.hypot(J[0] - S.J[0], J[1] - S.J[1], J[2] - S.J[2]) / s : 9;
    if (!S.x || dt < 0 || dt > 0.5 || far > 1.2) { S.x = to.slice(); S.v = to.map(() => 0); }      // (the first picture, or he was away: the body is simply there)
    else if (dt > 0) {
      for (let i = 0; i < 7; i++) { const d = S.x[i] - to[i], g = S.v[i] + w[i] * d, k = Math.exp(-w[i] * dt); S.x[i] = to[i] + (d + g * dt) * k; S.v[i] = (S.v[i] - w[i] * g * dt) * k; }
      // the neck is only so long: past its reach he pulls the chest along
      const pull = (is, a) => { const l = Math.hypot(...is.map((i) => to[i] - S.x[i])), m = a * s; if (l > m) for (const i of is) { const n = to[i] - (to[i] - S.x[i]) * m / l; S.v[i] = 0.6 * (n - S.x[i]) / dt + 0.4 * S.v[i]; S.x[i] = n; } }; pull([0, 2], P.reach); pull([1], 0.16);
      S.x[3] = to[3] + cl(S.x[3] - to[3], 0.10);
    }
    S.t = t; S.J = J;
    const x = S.x, z = Math.exp(x[3]), cy = Math.cos(x[4]), sy = Math.sin(x[4]), cp = Math.cos(x[5]), sp = Math.sin(x[5]), cr = Math.cos(x[6]), sr = Math.sin(x[6]);
    const R = [cr * cy, sr * cy, -sy, cr * sy * sp - sr * cp, sr * sy * sp + cr * cp, cy * sp, cr * sy * cp + sr * sp, sr * sy * cp - cr * sp, cy * cp], at = [x[0], x[1] + (P.pivot - A[1]) * z, x[2]], o = at.map((v, r) => v - z * (R[3 + r] * P.pivot + R[6 + r] * A[2]));
    const chest = new Float32Array([R[0] * z, R[1] * z, R[2] * z, 0, R[3] * z, R[4] * z, R[5] * z, 0, R[6] * z, R[7] * z, R[8] * z, 0, o[0], o[1], o[2], 1]), C = P.chin, q = [0, 1, 2].map((r) => model[r] * C[0] + model[4 + r] * C[1] + model[8 + r] * C[2] + model[12 + r] - o[r]);
    return (S.last = { neck: model, chest, chin: [0, 1].map((c) => cl((R[c * 3] * q[0] + R[c * 3 + 1] * q[1] + R[c * 3 + 2] * q[2]) / z - C[c], 0.9)) });
  }
  /** a point of the body at rest -> where it is drawn (the same sums as bentAt below) */
  function bentPoint(B, p) {
    const on = (m, q) => [0, 1, 2].map((r) => m[r] * q[0] + m[4 + r] * q[1] + m[8 + r] * q[2] + m[12 + r]), k = sstep(NECK.lo, NECK.hi, p[1]), c = [0, p[1], NECK.axis], a = on(B.chest, p), b = on(B.neck, p), ca = on(B.chest, c), cb = on(B.neck, c), mid = lerp3(ca, cb, k), v = lerp3(a, b, k).map((n, i) => n - mid[i]);
    const l = Math.hypot(...v), L = Math.hypot(a[0] - ca[0], a[1] - ca[1], a[2] - ca[2]) * (1 - k) + Math.hypot(b[0] - cb[0], b[1] - cb[1], b[2] - cb[2]) * k; return mid.map((n, i) => n + (l > 1e-6 ? v[i] * L / l : 0));
  }
  // uModel = the chest, uNeck = the head, uBend = 1 while a body (or what hangs on it) is drawn, 0 for everything else
  const BEND = `
  uniform mat4 uNeck; uniform float uBend; uniform vec2 uChin;
  float bendK(float y) { return uBend * smoothstep(${NECK.lo.toFixed(2)}, ${NECK.hi.toFixed(2)}, y); }
  mat3 bentM(float y) { float k = bendK(y); return mat3(uModel) * (1.0 - k) + mat3(uNeck) * k; }
  vec4 bentAt(vec3 p) { float k = bendK(p.y); vec4 c = vec4(0.0, p.y, ${NECK.axis.toFixed(2)}, 1.0); vec3 a = (uModel * vec4(p, 1.0)).xyz, b = (uNeck * vec4(p, 1.0)).xyz, ca = (uModel * c).xyz, cb = (uNeck * c).xyz, m = mix(ca, cb, k), v = mix(a, b, k) - m;
    return vec4(m + v * (mix(length(a - ca), length(b - cb), k) / max(length(v), 1e-6)), 1.0); }
  vec3 bentN(vec3 p, vec3 n) { mat3 M = bentM(p.y); float q = clamp((p.y - (${NECK.lo.toFixed(2)})) / ${(NECK.hi - NECK.lo).toFixed(2)}, 0.0, 1.0), dk = uBend * 6.0 * q * (1.0 - q) / ${(NECK.hi - NECK.lo).toFixed(2)};
    vec3 d = ((uNeck * vec4(p, 1.0)).xyz - (uModel * vec4(p, 1.0)).xyz) * M / max(dot(M[0], M[0]), 1e-9); return M * (n - vec3(0.0, dk * dot(d, n) / max(1.0 + dk * d.y, 0.35), 0.0)); }
  `;
  const SOLID_VS = HEAD + BEND + `
  layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNrm; layout(location = 2) in vec2 aUv; layout(location = 3) in vec2 aMat; out vec3 vW, vN, vL; out vec2 vUv, vMat; uniform vec4 uWag; uniform float uSculpt; uniform vec3 uDropL, uDropR; uniform vec2 uSmile;      // uWag: how the ribbed tubes on the crown hang after the head (x, z), the kick, on (only while the gear is drawn)
  // Dec 24 evening (82): the top tubes are soft. They bend from the root, trail the head and a wave runs up them with the bass
  // round 18: the far head ends under the ear, as a skull does: its lower half hung behind the jaw as one round bulge
  vec3 nape(vec3 p) { return p.y < -0.22 ? vec3(p.x * (1.0 - 0.10 * smoothstep(-0.5, -1.2, p.y)), -0.22 + (p.y + 0.22) * 0.42, p.z) : p; }
  vec3 wag(vec3 p) { float h = max(p.y - 1.50, 0.0) * uWag.w, b = h * h / (h + 0.55), s = sin(uTime * 2.3 - h * 1.9 + p.x * 0.8), r = sin(uTime * 7.4 - h * 4.2);
    return p + vec3(b * (uWag.x + 0.075 * s) + 0.045 * r * min(h, 1.0) * uWag.z, -0.10 * b * abs(uWag.x), b * (uWag.y + 0.05 * cos(uTime * 1.7 - h * 1.6))); }
  void main() { vec3 at = wag(aPos), nr = aNrm; float lift = 0.0; if (uSculpt > 0.5 && aMat.y > 8.0) { at = nape(aPos); if (aPos.y < -0.22) nr = normalize(aNrm * vec3(1.0, 2.38, 1.0)); } if (uSculpt > 0.5 && aMat.y > 8.0 && aPos.z > -0.92) at.z -= 0.40 * (1.0 - smoothstep(0.80, 1.14, length((aPos.xy - vec2(0.0, -0.08)) / vec2(0.86, 0.80))));      // (the cranium stays behind his eye sockets: it came through them as a flat dark patch)
    if (uSculpt > 0.5 && uWag.w > 0.5 && aPos.z > -0.56 && aPos.y > 0.24 && aPos.y < 0.70) { float o = smoothstep(0.30, 0.42, abs(aPos.x)) * (1.0 - smoothstep(1.06, 1.08, abs(aPos.x))); at += vec3(sign(aPos.x) * 0.02, 0.0, 0.04) * o; lift = 0.26 * o; }      // (the gold band lies ON his brow, it does not dip into it)
    if (uSculpt > 0.5 && uWag.w < 0.5 && aMat.y < 8.0 && aPos.z > -0.60) lift = max(lift, 0.16 * (1.0 - smoothstep(0.62, 1.0, length((vec2(abs(aPos.x), aPos.y) - vec2(0.50, 0.03)) / vec2(0.46, 0.34)))));      // (round 6: the shared Mask lays two black eyeballs under every look; they came out between shut lids as a torn patch. The lids win over them)
    if (uSculpt > 0.5 && uWag.w < 0.5 && aMat.y < 8.0) lift = max(lift, max(0.14 * (aPos.x < 0.0 ? uSmile.x : uSmile.y) * (1.0 - smoothstep(0.55, 1.0, length((vec2(abs(aPos.x), aPos.y) - vec2(0.52, -0.82)) / vec2(0.46, 0.48)))), 0.11 * smoothstep(0.40, 0.62, abs(aPos.x)) * smoothstep(-0.30, -0.46, aPos.y) * smoothstep(-1.62, -1.45, aPos.y)));      // (round 14: a smile moves his face off the black face the shared Mask lays under every look: it wins there too)
    if (uSculpt > 0.5 && uDropL.x + uDropR.x > 0.0) { vec3 D = aPos.x < 0.0 ? uDropL : uDropR; at.y -= D.x * smoothstep(D.y, mix(D.y, D.z, 0.7), aPos.y) * (1.0 - smoothstep(D.z, D.z + 0.26, aPos.y)) * (1.0 - smoothstep(0.16, 0.36, abs(abs(aPos.x) - 0.5))); }      // (round 12: the upper lid of a wide eye comes down to the line that is drawn, or the hole under it shows as a dark sliver)
    vec4 w = uBend > 0.5 ? bentAt(at) : uModel * vec4(at, 1.0); vW = w.xyz; vL = aMat.y > 8.0 ? at : aPos; vN = uBend > 0.5 ? bentN(at, nr) : mat3(uModel) * nr; vUv = aUv; vMat = aMat; gl_Position = uViewProj * w;
    if (lift > 0.0) { vec4 c = uViewProj * vec4(w.xyz + normalize(uCam - w.xyz) * lift * length(uModel[0].xyz), 1.0); gl_Position.z = c.z / c.w * gl_Position.w; } }`;
  // (the body's forms, for every shader that draws on it: Matrix Link's circuits use them too)
  const FORM = `float ss(float a, float b, float x) { return smoothstep(a, b, x); }
  float g2(float x, float s) { return exp(-x * x / (s * s)); }
  float vn(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash1(vec3(i, 3.0, 7.0)), hash1(vec3(i + 1.0, 3.0, 7.0)), f); }
  // round 6, the body's small forms as a height over its smooth skin (bodyMesh): collar bones, the hollow between them, the hollows over and under them, the neck's two muscles, the breast bone
  float boneY(float ax) { return -2.86 + 0.17 * ss(0.10, 1.25, ax) + 0.07 * ss(1.1, 2.1, ax) - 0.035 * sin(clamp(ax, 0.2, 2.0) * 3.3); }
  float relief(vec2 p) {
    float ax = abs(p.x), y = p.y, b = y - boneY(ax), h = 0.120 * g2(b, mix(0.092, 0.070, ss(0.2, 1.3, ax))) * ss(0.09, 0.24, ax) * (1.0 - ss(1.70, 2.15, ax));
    h -= 0.130 * g2(ax, 0.115) * g2(y + 2.80, 0.125);
    h -= 0.085 * g2(b - 0.23, 0.13) * ss(0.36, 0.75, ax) * (1.0 - ss(1.15, 1.65, ax)) + 0.050 * g2(b + 0.21, 0.12) * ss(0.7, 1.2, ax) * (1.0 - ss(1.7, 2.1, ax));
    float xs = 0.115 + 0.36 * clamp((y + 2.78) / 1.35, 0.0, 1.2); h += 0.062 * g2(ax - xs, 0.072) * ss(-2.84, -2.62, y); h -= 0.030 * g2(ax - xs * 0.42, 0.085) * ss(-2.70, -2.40, y);
    h -= 0.055 * g2(ax, 0.085) * ss(-2.98, -3.25, y); h -= 0.045 * g2(ax - 1.66 + 0.10 * (y + 3.2), 0.085) * ss(-2.95, -3.25, y);
    return h;
  }
  // the slope of relief(), by formula (round 9: checked against relief() in tests/swarm-cables-sculpt.test.cjs)
  float dss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return 6.0 * t * (1.0 - t) / (b - a); }
  vec2 reliefD(vec2 p) {
    float ax = abs(p.x), y = p.y, b = y - boneY(ax), db = -(0.17 * dss(0.10, 1.25, ax) + 0.07 * dss(1.1, 2.1, ax) - (ax > 0.2 && ax < 2.0 ? 0.1155 * cos(ax * 3.3) : 0.0)), gx = 0.0, gy = 0.0, T, d;
    float w = mix(0.092, 0.070, ss(0.2, 1.3, ax)), e1 = ss(0.09, 0.24, ax), e2 = 1.0 - ss(1.70, 2.15, ax), G = 0.120 * g2(b, w); T = G * e1 * e2; d = -2.0 * b / (w * w) * T; gy += d; gx += d * db + G * (dss(0.09, 0.24, ax) * e2 - dss(1.70, 2.15, ax) * e1);
    T = -0.130 * g2(ax, 0.115) * g2(y + 2.80, 0.125); gx -= 2.0 * ax / 0.013225 * T; gy -= 2.0 * (y + 2.80) / 0.015625 * T;
    e1 = ss(0.36, 0.75, ax); e2 = 1.0 - ss(1.15, 1.65, ax); G = -0.085 * g2(b - 0.23, 0.13); d = -2.0 * (b - 0.23) / 0.0169 * G * e1 * e2; gy += d; gx += d * db + G * (dss(0.36, 0.75, ax) * e2 - dss(1.15, 1.65, ax) * e1);
    e1 = ss(0.7, 1.2, ax); e2 = 1.0 - ss(1.7, 2.1, ax); G = -0.050 * g2(b + 0.21, 0.12); d = -2.0 * (b + 0.21) / 0.0144 * G * e1 * e2; gy += d; gx += d * db + G * (dss(0.7, 1.2, ax) * e2 - dss(1.7, 2.1, ax) * e1);
    float q = (y + 2.78) / 1.35, xs = 0.115 + 0.36 * clamp(q, 0.0, 1.2), dx = q > 0.0 && q < 1.2 ? 0.26667 : 0.0; G = 0.062 * g2(ax - xs, 0.072); T = G * ss(-2.84, -2.62, y); d = -2.0 * (ax - xs) / 0.005184 * T; gx += d; gy += G * dss(-2.84, -2.62, y) - d * dx;
    G = -0.030 * g2(ax - xs * 0.42, 0.085); T = G * ss(-2.70, -2.40, y); d = -2.0 * (ax - xs * 0.42) / 0.007225 * T; gx += d; gy += G * dss(-2.70, -2.40, y) - d * dx * 0.42;
    float ev = ss(-2.95, -3.25, y); G = -0.055 * g2(ax, 0.085); gx -= 2.0 * ax / 0.007225 * G * ss(-2.98, -3.25, y); gy += G * dss(-2.98, -3.25, y);
    float u = ax - 1.66 + 0.10 * (y + 3.2); G = -0.045 * g2(u, 0.085); d = -2.0 * u / 0.007225 * G * ev; gx += d; gy += d * 0.10 + G * dss(-2.95, -3.25, y);
    return vec2(p.x < 0.0 ? -gx : gx, gy);
  }
  // Matrix Link's armour: how far to the nearest seam between two panels, and which panel this is
  float seam(vec2 p, out float id) {
    float ax = abs(p.x), y = p.y, yk = boneY(ax) - 0.20, a = ax - 0.060, d = 9.0; id = 0.0;
    float gorget = y - (-2.58 + 0.24 * ax * ax);
    d = min(d, abs(gorget) * 0.85);
    if (gorget < 0.0) {
      d = min(d, abs(y - yk)); id = 1.0;
      if (y < yk) {
        float sh = ax - (1.58 - 0.10 * (y + 3.2)), rib = y - (-4.02 + 0.30 * (ax - 0.75) * (ax - 0.75)), brest = ax - (0.44 + 0.10 * (y + 3.3)); id = 2.0;
        d = min(d, abs(a)); if (a < 0.0) id = 7.0;
        else { d = min(d, abs(sh)); if (sh > 0.0) id = 3.0; else { d = min(d, abs(rib)); if (rib < 0.0) id = 4.0; else { d = min(d, abs(brest)); if (brest < 0.0) id = 5.0; } } }
      } else { float cap = ax - 1.30; d = min(d, abs(cap)); if (cap > 0.0) id = 6.0; }
    }
    return d;
  }`;
  const SOLID_FS = HEAD + BEND + `
  in vec3 vW, vN, vL; in vec2 vUv, vMat; out vec4 o;
  uniform int uKind; uniform sampler2D uFormTex, uLineTex, uNormTex; uniform vec3 uGem, uRingC, uMetal; uniform float uGemK, uUnder, uDetail, uMouth; uniform float uSculpt; uniform vec2 uShut2; uniform vec3 uSkin, uInlay, uLip, uTooth, uTongue; uniform vec4 uRim, uMo; uniform float uLk; uniform sampler2D uSkinN, uSkinO, uLipN, uLipO; uniform float uMap;      // (uSkin/uLip N O: the map sets, see needMaps; uMap: 0 until they have come. uLk: 0 = a look without sculpt, 2 = Quantum Flow, 3 = Matrix Link; uMo: the middle of the mouth, half its width, how far it is open)
  // the room the head is in (it is only ever seen in what it mirrors): the look's first colour from the picture's left,
  // its second from the right, a cool strip above, the stream's glow from below
  vec3 env(vec3 r, float sharp) {
    float l = pow(max(dot(r, normalize(vec3(-0.86, 0.22, 0.30))), 0.0), 5.0 * sharp), rt = pow(max(dot(r, normalize(vec3(0.86, 0.26, 0.30))), 0.0), 5.0 * sharp);
    float top = pow(max(dot(r, normalize(vec3(0.05, 0.92, 0.40))), 0.0), 12.0 * sharp), un = pow(max(dot(r, normalize(vec3(0.0, -0.78, 0.62))), 0.0), 3.0);
    return uColA * (l * 1.7) + uColB * (rt * 1.5) + vec3(0.80, 0.82, 1.0) * (top * 0.8) + mix(uColA, uColB, 0.4) * (un * uUnder);
  }
  // Dec 31, the lit form: black chrome under two soft boxes and a rim. s = how much of it is seen, k = how rough
  vec3 lit(vec3 N, vec3 V, vec3 R, vec3 skin, float ao, float baked, float soft) {
    float nv = max(dot(N, V), 0.0), l1 = dot(N, normalize(vec3(-0.50, 0.58, 0.64))), l2 = dot(N, normalize(vec3(0.82, 0.10, 0.56)));
    vec3 key = mix(uColA, vec3(1.0, 0.94, 0.98), 0.72), fill = mix(uColB, vec3(1.0, 0.85, 0.70), 0.25);
    float d1 = smoothstep(-0.25, 1.0, l1) * baked, d2 = smoothstep(0.05, 1.0, l2);
    vec3 c = skin * (0.35 + 3.2 * d1 * d1 + (1.0 - soft) * 5.0 * pow(max(l1, 0.0), 6.0)) * ao + skin * fill * (2.6 * d2 * d2) * ao;
    float b1 = smoothstep(0.74, 0.97, dot(R, normalize(vec3(-0.55, 0.50, 0.67)))), b2 = smoothstep(0.78, 0.98, dot(R, normalize(vec3(0.78, 0.22, 0.58))));
    float h1 = pow(max(dot(R, normalize(vec3(-0.42, 0.62, 0.66))), 0.0), 70.0);
    c += key * (0.036 * b1 * b1 + 0.34 * h1) * soft * ao + fill * 0.034 * b2 * b2 * ao * soft;
    float e = pow(1.0 - nv, mix(5.2, 3.6, soft)) * (uKind == 1 ? 0.35 : 1.0); c += mix(mix(uColA, uColB, smoothstep(-0.45, 0.45, N.x)), uRim.rgb, uRim.a) * e * 0.50 * (0.35 + 0.65 * ao);
    return c;
  }
  vec3 goldLit(vec3 N, vec3 V, vec3 R, vec3 f0, float ao) {
    float up = smoothstep(-0.55, 0.85, R.y), b1 = smoothstep(0.45, 0.95, dot(R, normalize(vec3(-0.45, 0.62, 0.64)))), b2 = smoothstep(0.55, 0.96, dot(R, normalize(vec3(0.75, 0.10, 0.65))));
    return f0 * (0.05 + 0.26 * up * up + 0.85 * b1 + 0.38 * b2) * ao + mix(f0, vec3(1.0, 0.95, 0.86), 0.45) * pow(max(dot(R, normalize(vec3(-0.30, 0.62, 0.72))), 0.0), 60.0) * 0.85;
  }
  ${FORM}
  // round 10, skin: light sinks in, wraps round and comes out redder; its shine is broken by pores and fine lines. A map set feeds it: N = the form, Nd = the form with the fine height on it,
  // rough / cav / tone = its roughness, its hollows and its colour variation (0.5 = plain). ao = the large shadows. The look's two colours are two real lights here, left and right, not a line on the edge
  float gCheek = 0.0;      // (round 17: how much of the cheek's slope this is: it takes a little light from the front, so the turn from one side light to the other is not a black hole)
  vec3 skinLit(vec3 N, vec3 Nd, vec3 V, vec3 base, float rough, float cav, float tone, float ao, float rimK) {
    vec3 K = normalize(vec3(-0.42, 0.62, 0.66)), A = normalize(vec3(-0.93, 0.06, 0.20)), B = normalize(vec3(0.93, 0.10, 0.22)), Nm = normalize(mix(N, Nd, 0.55)), key = uRim.a > 0.0 ? mix(uColA, vec3(0.86, 1.0, 0.97), 0.90) * 1.75 : mix(uColA, vec3(1.0, 0.95, 0.97), 0.70), warm = base * base / max(max(base.r, max(base.g, base.b)), 1e-4), ca = uRim.a > 0.0 ? mix(uColA, uRim.rgb, 0.5) : uColA;
    float nk = dot(Nm, K), dk = max((nk + 0.32) / 1.32, 0.0), da = max((dot(Nm, A) + 0.22) / 1.22, 0.0), db = max((dot(Nm, B) + 0.22) / 1.22, 0.0), nv = max(dot(Nd, V), 0.0);
    vec3 c = mix(base, warm, 0.18) * mix(0.62, 1.38, tone) * mix(0.45, 1.0, cav) * (key * (0.030 + gCheek * 0.42 * nv * nv + 3.0 * dk * dk * dk) + ca * 0.95 * da * da * da + uColB * 1.9 * db * db * (uRim.a > 0.0 ? db : 0.22 + 0.60 * db)) * ao + warm * key * 0.55 * g2(nk + 0.05, 0.30) * ao;
    float a2 = rough * rough, e1 = 2.0 / (a2 * a2) - 1.0, e2 = 2.0 / (a2 * a2 * 0.16) - 1.0, f = 0.030 + 0.42 * pow(1.0 - nv, 5.0) * (1.0 - 0.6 * rough);
    vec3 Hk = normalize(K + V), Ha = normalize(A + V), Hb = normalize(B + V); float sk = max(dot(Nd, Hk), 0.0), sa = max(dot(Nd, Ha), 0.0), sb = max(dot(Nd, Hb), 0.0);
    c += (key * ((e1 + 8.0) * 0.105 * pow(sk, e1) + (e2 + 8.0) * 0.0230 * pow(sk, e2)) * max(nk + 0.1, 0.0) + ca * (e1 + 8.0) * 0.055 * pow(sa, e1) * da + uColB * (e1 + 8.0) * 0.150 * pow(sb, e1) * db) * f * mix(0.30, 1.0, cav) * ao;
    c += (uColB * 0.030 * db * db * (uRim.a > 0.0 ? db : 0.22 + 0.60 * db) + ca * 0.010 * da * da * da) * mix(0.45, 1.35, tone) * mix(0.4, 1.0, cav) * ao;      // (round 11: gold on violet came out brown: part of each side light lies ON the skin, in its own colour)
    return c + mix(ca, uColB, ss(-0.4, 0.4, N.x)) * pow(1.0 - max(dot(N, V), 0.0), 3.2) * 0.16 * rimK * cav;
  }
  // the skin of the face, the far head and the neck: one set, one light. uv = where on the map, fineK = how much of its fine height, ao = the large shadows
  vec3 skinAt(vec3 N, vec3 V, vec2 uv, vec2 uv2, float fineK, float ao, float rimK) {
    vec3 sn = texture(uSkinN, uv, -0.4).rgb, so = mix(vec3(1.0, 0.5, 0.5), texture(uSkinO, uv).rgb, uMap), s2 = mix(vec3(1.0, 0.5, 0.5), texture(uSkinO, uv2).rgb, uMap); vec2 ds = (sn.xy - 0.502) * 2.0 * uMap;
    vec3 Nd = normalize(N + mat3(uModel) * vec3(ds.x, -ds.y, 0.0) * 1.5 * fineK * mix(0.75, 1.25, s2.y) / max(length(uModel[0].xyz), 1e-5));
    return skinLit(N, Nd, V, uSkin * 2.6, clamp(0.27 + 0.50 * (0.45 * so.y + 0.55 * s2.y), 0.30, 0.90), so.x, clamp(0.5 * (so.z + s2.z), 0.0, 1.0), ao, rimK * mix(0.30, 1.0, ss(0.38, 0.62, s2.z)));
  }
  // skin-like lips: light sinks in and comes out a little further on (wrapped), a satin sheen, a thin film of water. A map set can take the place of base, crease and wet (s = along the lip -1..1, v = from its outer edge 0 to the line where the lips meet 1)
  vec3 lipLit(vec3 N, vec3 V, vec3 base, float cav, float wet) {
    vec3 K = normalize(vec3(-0.50, 0.58, 0.64)), W = normalize(vec3(0.82, 0.10, 0.56)), key = mix(uColA, vec3(1.0, 0.94, 0.96), 0.80), fill = mix(uColB, vec3(1.0, 0.85, 0.70), 0.35);
    float d1 = max((dot(N, K) + 0.35) / 1.35, 0.0), d2 = max((dot(N, W) + 0.25) / 1.25, 0.0), nh = max(dot(N, normalize(K + V)), 0.0), nh2 = max(dot(N, normalize(W + V)), 0.0), nv = max(dot(N, V), 0.0);
    vec3 c = base * (0.10 + 1.05 * d1 * d1 * key + 0.42 * d2 * d2 * fill) * mix(0.45, 1.0, cav) + base * base * 1.4 * (1.0 - abs(dot(N, K))) * 0.5;
    c += key * (0.050 * pow(nh, 14.0) + 0.055 * pow(nh, 42.0)) * mix(0.35, 1.0, cav) + fill * 0.030 * pow(nh2, 20.0) * cav;
    return c + (uRim.a > 0.0 ? vec3(0.85, 1.0, 0.96) : key) * wet * (0.55 * pow(nh, 130.0) + 0.075 * pow(nh, 34.0)) + mix(uColA, uColB, ss(-0.4, 0.4, N.x)) * pow(1.0 - nv, 4.0) * 0.10 * cav * cav;
  }
  void main() {
    // the transform: it materialises grain by grain
    if (uForm < 0.999) { float q = hash1(floor(vL * 38.0) + 3.0); if (q > uForm * 1.15 - 0.10) discard; }
    vec3 N = normalize(vN), V = normalize(uCam - vW); if (dot(N, V) < 0.0 && uKind != 2) N = -N;
    vec3 Ng = N; float fold = 0.0; if (uKind == 0 && uSculpt > 0.5) { vec2 fu = vec2(abs(vUv.x - 0.5), vUv.y); fold = min(1.0, exp(-dot((fu - vec2(0.125, 0.575)) / 0.050, (fu - vec2(0.125, 0.575)) / 0.050)) + exp(-dot((fu - vec2(0.165, 0.655)) / 0.058, (fu - vec2(0.165, 0.655)) / 0.058)) + exp(-dot((fu - vec2(0.225, 0.715)) / vec2(0.062, 0.085), (fu - vec2(0.225, 0.715)) / vec2(0.062, 0.085))) + exp(-dot((fu - vec2(0.035, 0.290)) / vec2(0.060, 0.055), (fu - vec2(0.035, 0.290)) / vec2(0.060, 0.055)))); }
    if (uKind == 0) {
      // the face's fine form: the Blender sculpt's DETAIL NORMALS (tools/v9/blender_bake_core.py ... normal -> cables-face-normal.png,
      // canonical UV space: how the sculpt turns the surface away from the smooth face), so brow, cheekbones, nose and
      // lips catch the edge light as sculpted while his live face stays what moves
      vec3 dn = (texture(uNormTex, vUv).rgb * 2.0 - 1.0) / 1.5;
      if (uSculpt > 0.5) { vec2 nq = vec2(vUv.x - 0.5, vUv.y - 0.520) / 0.038, nb = vec2(vUv.x - 0.5, vUv.y - 0.345) / vec2(0.028, 0.032); dn *= mix(0.92, 0.30, fold) * (1.0 - 0.95 * max(exp(-dot(nq, nq)), exp(-dot(nb, nb))));
        dn *= 1.0 - 0.88 * ss(2.05, 1.55, length(vec2(abs(vL.x) - 0.5, vL.y - 0.03) / vec2(0.42, 0.26))) * ss(0.02, 0.14, vL.y); }      // (and no hard nub on the tip and the root of the nose, no ripples under the brows)
           // (round 6: the folds from the nose to the mouth and the crease between the brows are half as deep: singing is not anger)
      N = normalize(N + mat3(uModel) * dn * (uDetail / max(length(uModel[0].xyz), 1e-5)));
    }
    float nv = clamp(dot(N, V), 0.0, 1.0), fr = pow(1.0 - nv, 5.0); vec3 R = reflect(-V, N);
    float side = smoothstep(-0.5, 0.5, N.x);                                  // which rim light this part of the surface sees
    vec3 rimC = mix(uColA, uColB, side), col;
    int mat = MAT; float ao = uKind == 2 ? vMat.y : 1.0;
    float live = 0.25 + 0.75 * uCharge;
    if (uKind == 3) {
      // inside the mouth: dark, a glow of the look's colour deep in it, specks on its walls
      float gm = vUv.x, hm = hash1(floor(vL * 70.0)), twm = pow(0.5 + 0.5 * sin(hm * 40.0 + uTime * 1.3), 6.0);
      vec3 cmo = uColA * (0.002 + 0.060 * gm * gm * gm) * (0.55 + 0.5 * uBeat + 0.4 * uBass) * uCharge + vec3(1.0, 0.9, 0.8) * step(0.955, hm) * twm * 0.10 * (0.15 + gm) * live;
      if (uSculpt > 0.5) {
        // singing shows at once: the throat is lit in the look's colour, white-hot at its heart, dark at the lips so their line stays crisp
        // round 6: a mouth, not a lamp. Dark and deep, the upper teeth in the shadow of the lip, a tongue; a breath of the look's colour far back
        // (vUv: x = across, -1..1, y = how far below the upper lip here; vMat.x = the whole opening here)
        // round 10: teeth of real sizes on a real arch (vMat.y = half the mouth's width, so they do not grow and shrink with it), rounded, a warm ivory, wet; a tongue with a soft hollow, not a slit
        float x = vUv.x, y = vUv.y, gap = max(vMat.x, 1e-3), v = clamp(y / gap, 0.0, 1.0), open = ss(0.03, 0.12, uMo.w), px = fwidth(y) + 1e-4, X = x * max(vMat.y, 0.05);
        vec3 K = normalize(vec3(-0.35, 0.45, 0.82)), Hm = normalize(K + vec3(0.0, 0.0, 1.0)), tint = mix(uColA, vec3(1.0), 0.80); float under = ss(-0.01, 0.085, y);
        cmo = uSkin * 0.08 + uColA * 0.0035 * g2(x, 0.45) * g2(v - 0.45, 0.22) * (0.5 + 0.6 * uBass);
        float top = mix(0.70, 0.50, ss(0.10, 0.40, uMo.w)) + 0.34 * x * x, up = clamp((v - top) / max(1.0 - top, 0.05), 0.0, 1.0), tk = ss(top - 0.03, top + 0.07, v) * ss(0.92, 0.55, abs(x)) * open;
        vec3 tm = mix(vec3(0.5), texture(uSkinN, vec2(X, y) * 3.3 + 0.31).rgb, uMap); float gr = g2(X + 0.010 * sin(up * 5.0), 0.034) * ss(0.0, 0.30, up); vec3 tf = mix(vec3(0.5), texture(uSkinN, vec2(X, y) * vec2(9.0, 7.0) + 0.17).rgb, uMap); tm.xy += (tf.xy - 0.502) * 1.3;
        vec3 Nt = normalize(vec3(0.95 * x - X / 0.034 * gr * 0.62 + (tm.x - 0.5) * 1.8, 1.10 - 1.60 * up - (tm.y - 0.5) * 1.8, 0.80)); float lt = max((dot(Nt, K) + 0.2) / 1.2, 0.0), ht = max(dot(Nt, Hm), 0.0);
        cmo = mix(cmo, uTongue * (0.07 + 0.80 * lt * lt) * (1.0 - 0.62 * gr) * mix(0.60, 1.15, tm.z) * mix(0.78, 1.12, tf.z) * ss(-0.10, 0.55, up) + tint * (0.030 * pow(ht, 18.0) + 0.13 * pow(ht, 90.0)) * ss(0.05, 0.40, up), tk);
        float R0 = 0.50, ar = asin(clamp(X / R0, -0.98, 0.98)) * R0, aa = abs(ar); vec3 td = aa < 0.137 ? vec3(0.0685, 0.0685, 0.128) : aa < 0.245 ? vec3(0.191, 0.054, 0.108) : aa < 0.360 ? vec3(0.3025, 0.0575, 0.122) : aa < 0.468 ? vec3(0.414, 0.054, 0.104) : vec3(0.522, 0.054, 0.096);
        float tt = (aa - td.x) / td.y, len = min(td.z, gap * 0.52) * (1.0 - 0.055 * tt * tt - 0.20 * pow(abs(tt), 5.0)), dn2 = clamp(y / max(len, 1e-3), 0.0, 1.0), pxx = fwidth(ar) / td.y + 0.02;
        float tooth = (1.0 - ss(len - px, len + px, y)) * open * ss(0.99, 0.93, abs(x)), gapK = ss(1.0, 1.0 - max(0.16 + 0.10 * dn2, 1.5 * pxx), abs(tt)), back = 1.0 - 0.80 * ss(0.10, 0.52, aa);
        vec3 Nh = normalize(vec3(1.25 * X / R0 + 0.55 * sign(ar) * tt * tt * tt, 0.30 - 0.75 * dn2 * dn2, 0.90)); float th = max((dot(Nh, K) + 0.15) / 1.15, 0.0), hh = max(dot(Nh, Hm), 0.0), win = g2(tt * sign(ar) + 0.30, 0.30) * g2(dn2 - 0.46, 0.20);
        vec3 en = uTooth * mix(vec3(1.0, 0.90, 0.78), vec3(1.0), ss(0.0, 0.45, dn2)) * mix(1.0, 0.80, ss(0.80, 1.0, dn2));      // (warmer toward the gum, a little glassy at the edge)
        cmo = mix(cmo, (en * (0.05 + 0.62 * th * th) * mix(0.42, 1.0, gapK) + tint * (0.05 * pow(hh, 24.0) + 0.16 * win) * back) * mix(0.16, 1.0, under) * back, tooth * mix(0.55, 1.0, gapK));
        cmo *= mix(0.30, 1.0, ss(0.0, 0.05, y)) * ss(1.0, 0.86, abs(x)) * (0.55 + 0.45 * live);
      }
      o = vec4(cmo * uGain, 1.0); return;
    }
    if (mat == 6) { col = goldLit(N, V, R, uInlay, 1.0) * mix(0.30, 1.0, ao) + uInlay * mix(uColA, uColB, side) * pow(1.0 - nv, 3.0) * 0.25; }      // (round 6: the necklace, real links and a real setting: chainMesh)
    else if (mat == 0 || mat == 1) {
      // metal: it shows the room. Gold (the crest, the collars, the ferrules) / the darker ribbed pipes
      vec3 f0 = mat == 0 ? uMetal : uMetal * vec3(0.42, 0.44, 0.50);
      if (uSculpt > 0.5 && mat == 0 && uLk < 2.5) R = reflect(-V, normalize(N + 0.30 * vec3(vn(vL.x * 4.3 + 1.6 * vn(vL.y * 2.9)) - 0.5, vn(vL.y * 3.7 + 1.3 * vn(vL.x * 3.1) + 7.0) - 0.5, 0.0)));      // (round 8: worked metal is never quite flat: a wide face does not turn into one flat colour)
      float sky = mix(0.05, 0.50, smoothstep(-0.25, 0.75, R.y)) + 0.35 * pow(max(R.z, 0.0), 3.0), band = 0.55 + 0.45 * sin(R.y * 9.0 + R.x * 4.0);
      col = f0 * (sky * band * 0.16 + 0.006) + f0 * env(R, 0.6) * 1.5 + vec3(1.0, 0.95, 0.85) * (pow(max(dot(R, normalize(vec3(-0.3, 0.6, 0.75))), 0.0), 40.0) * 3.0 + pow(max(dot(R, normalize(vec3(0.5, 0.3, 0.8))), 0.0), 60.0) * 2.0);
      col = mix(col, vec3(1.0), fr * 0.5) * (0.25 + 0.75 * ao) * (mat == 0 ? 0.72 : 0.55);
      col += f0 * rimC * pow(1.0 - nv, 2.5) * 0.35;
      if (uSculpt > 0.5) { float mm = max(col.r, max(col.g, col.b)); col /= 1.0 + 1.25 * max(mm - 0.26, 0.0); if (mat == 0 && uLk < 2.5) col = mix(col, goldLit(N, V, R, uInlay * 1.1, 0.30 + 0.70 * ao), 0.68); }      // (bright metal keeps its shape; the crest, the ferrules and the chain are one and the same gold)
      col *= 1.0 + 0.9 * uHype.z;                                               // LEGENDARY: the gold takes over
    } else if (mat == 7) {
      // the necklace's stone: cut facets, dark inside, each one mirrors something else
      float fk = hash1(floor(normalize(vN) * 23.0)), gl = pow(max(dot(R, normalize(vec3(-0.35, 0.60, 0.72))), 0.0), 16.0), g3 = pow(max(dot(R, normalize(vec3(0.60, 0.20, 0.77))), 0.0), 22.0);
      col = uGem * (0.035 + 0.30 * fk * fk + 0.35 * pow(1.0 - nv, 2.0)) * (0.75 + 0.45 * uBeat + 0.25 * uBass + 1.4 * uGemK) * live + vec3(1.0, 0.95, 1.0) * (0.75 * gl + 0.30 * g3) + uGem * gl * 0.5;
    } else if (mat == 2) {
      // the gem: lit from inside, its facets glint
      float facet = 0.45 + 0.9 * pow(nv, 2.0) + 1.3 * pow(max(dot(R, normalize(vec3(-0.2, 0.5, 0.85))), 0.0), 24.0);
      col = mix(uGem, vec3(1.7, 0.95, 0.30), 0.8 * uHype.z) * facet * (0.75 + 0.55 * uBeat + 0.35 * uBass + 2.6 * uGemK + 1.3 * uHype.x) * live + vec3(1.0, 0.92, 1.0) * (pow(nv, 9.0) * (0.55 + 2.2 * uGemK) * live) + env(R, 1.0) * 0.25;
      if (uSculpt > 0.5) col = col * 0.55 + uGem * pow(1.0 - nv, 2.5) * 0.50 * live + vec3(1.0, 0.97, 1.0) * pow(max(dot(R, normalize(vec3(-0.35, 0.65, 0.67))), 0.0), 50.0) * 0.9;      // (cut glass: deep inside, bright at the edge, one clean glint)
    } else if (mat == 3) {
      // the light ring of an ear cup: DARK glass with a thin neon line where it turns away (it was a flat pink band)
      float rimE = pow(1.0 - nv, 2.2);
      col = uRingC * (0.05 + 3.4 * rimE * rimE + 0.9 * pow(max(dot(R, normalize(vec3(0.0, 0.5, 0.86))), 0.0), 30.0)) * (1.0 + 0.9 * uBeat + 0.5 * uBass + 2.6 * uSurge) * live;
    } else {
      // obsidian: black glass. Nothing of it is seen but what it mirrors and the light on its edge.
      float gloss = mat == 4 ? 0.50 : uKind == 0 ? 0.045 : uKind == 1 ? 0.07 : 0.55, f = 0.035 + 0.965 * fr, form = 1.0, line = 0.0, ridge = 0.0, lightB = 0.5;
      if (uKind == 0) { vec3 fm = texture(uFormTex, vUv).rgb; form = 0.30 + 0.70 * fm.r; ridge = max(fm.g - 0.5, 0.0) * 2.0; lightB = fm.b; line = texture(uLineTex, vUv).r; }
      bool body = uSculpt > 0.5 && mat == 5 && uBody > 1.5; col = vec3(0.0);
      if (!body) {      // (round 9: a sculpted body has its own light, further down: the old glass is not worked out just to be thrown away)
      f = 0.016 + 0.984 * fr;
      if (uSculpt < 0.5 || uKind != 0) {      // (round 10: a sculpted face is skin: skinLit, further down)
      col = env(R, 2.6) * f * gloss * form;
      col += rimC * pow(1.0 - nv, 5.4) * (0.13 + 0.18 * ridge) * form * (mat == 4 ? 0.5 : 1.0);         // the rim light: the head is a silhouette lit from its edges
      if (uKind == 0) {
        // thin highlights where the sculpted form turns into a light: the brow ridge, the nose, the cheekbones, the lips
        float ka = pow(max(dot(R, normalize(vec3(-0.70, 0.28, 0.66))), 0.0), 46.0), kb = pow(max(dot(R, normalize(vec3(0.70, 0.30, 0.66))), 0.0), 46.0), kt = pow(max(dot(R, normalize(vec3(0.0, 0.72, 0.70))), 0.0), 70.0);
        col += (mix(uColA, vec3(1.0), 0.35) * ka * 0.20 + mix(uColB, vec3(1.0), 0.35) * kb * 0.18 + vec3(0.85, 0.88, 1.0) * kt * 0.12) * form;
        col += mix(uColA, uColB, 0.35) * pow(max(dot(R, normalize(vec3(0.0, -0.80, 0.60))), 0.0), 9.0) * 0.012 * uUnder * form;      // the stream under the chin: jaw, lips, the underside of the nose
      }
      col += env(N, 0.35) * (0.0015 + 0.004 * ridge) * form;                    // (almost nothing lies on the planes: it is black)
      col += mix(uColA, vec3(0.8, 0.7, 1.0), 0.4) * line * 0.016;               // lids, lips, the nose's contour: a breath of light
      }
      col += uColB * pow(1.0 - nv, 2.2) * 0.55 * uHype.z * form;                 // LEGENDARY: the edge of the face is lit in gold
      if (uHype.w > 0.01 && (uKind == 0 || uKind == 1)) {
        // MYTHIC: a galaxy inside the face (two arms that turn slowly, a bright heart between the brows, stars)
        vec2 gp = vL.xy * vec2(1.0, 0.82) + vec2(0.0, 0.28); float rr = length(gp), an = atan(gp.y, gp.x);
        float arm = pow(0.5 + 0.5 * sin(an * 2.0 - log(rr + 0.08) * 5.0 + uTime * 0.30), 3.0) * exp(-rr * 1.05), sh = hash1(floor(vL * 52.0));
        vec3 gc = mix(vec3(0.22, 0.10, 0.95), vec3(1.0, 0.36, 0.85), arm) * (arm + 0.30 * exp(-rr * rr * 4.0)) * 0.70 + vec3(1.0, 0.9, 0.7) * exp(-rr * rr * 26.0) * 0.9;
        gc += vec3(1.0) * step(0.972, sh) * pow(0.5 + 0.5 * sin(sh * 50.0 + uTime * 2.0), 4.0) * 0.9;
        col += gc * uHype.w * (0.45 + 0.55 * nv);
      }
      if (mat == 5 || uKind == 1) {
        // specks in the glass itself (the bust and the far head; the face has its own points)
        vec3 cell = floor(vL * 46.0); float h = hash1(cell);
        float tw = pow(0.5 + 0.5 * sin(dot(N, V) * 31.0 + h * 40.0 + uTime * 0.7), 8.0);
        col += vec3(1.0, 0.9, 0.75) * step(0.985, h) * tw * 0.14 * (uKind == 1 ? 0.0 : 1.0);
      }
      }
      if (body) {
        // Dec 31: a body with a neck, shoulders and a chest (bodyMesh) in the face's own black glass; its small forms (relief) turn the light here, pixel by pixel
        vec2 p = vL.xy; float ax = abs(p.x), front = ss(0.05, 0.55, normalize(vN).z), idp = 0.0, tone = 1.0, cut = 0.0, bev = 0.0, rub = 0.0; vec3 wear = vec3(0.5);
        vec2 pa = dFdx(p), pb = dFdy(p); float det = pa.x * pb.y - pa.y * pb.x; det = abs(det) < 1e-9 ? 1e-9 : det;
        vec3 gN = vec3(-reliefD(p) * vec2(ss(0.0, 0.07, ax), 1.0), 0.0) * front; vec3 sideC = mix(uColA, uColB, ss(-0.5, 0.5, vL.x)); float flat1 = ss(-2.80, -3.14, p.y) * front;      // (flat1: the broad flat of the chest, where one light would lie as a pale cloud)
        if (uLk > 2.5) {
          // Matrix Link: dark glass panels with seams between them, each a little different; their edges are bevelled
          float sd = seam(p, idp), fw = fwidth(p.y) + 1e-4;
          // round 17: real plates. A dark gap, a wide bevel that catches the lamp, a slightly domed face; each plate leans a little its own way, so no two mirror the same. Metal is brushed (long fine scratches), the soft parts are ribbed rubber
          rub = idp > 2.5 && idp < 4.5 || idp > 6.5 ? 1.0 : 0.0; float hd = hash1(vec3(idp, 6.0, 2.0)), on = step(0.5, idp); vec2 gs = clamp(vec2(dFdx(sd) * pb.y - dFdy(sd) * pa.y, dFdy(sd) * pa.x - dFdx(sd) * pb.x) / det, -1.0, 1.0);
          cut = (1.0 - ss(0.014, 0.014 + 1.5 * fw, sd)) * front; bev = (1.0 - ss(0.045, 0.062, sd)) * front * (1.0 - cut) * on; gN *= mix(1.0, 0.50 - 0.35 * g2(ax, 0.30), on); gN += vec3(gs, 0.0) * -(0.95 * bev + 0.16 * on * exp(-sd / 0.055) * (1.0 - bev)) * front;
          gN.xy += on * (1.0 - rub) * front * vec2((p.x < 0.0 ? -1.0 : 1.0) * ss(0.02, 0.45, ax), 1.0) * (vec2(hash1(vec3(idp, 2.0, 7.0)), hash1(vec3(idp, 5.0, 1.0))) - vec2(0.5, 0.35)) * 0.30; tone = idp < 1.5 ? 0.80 : idp < 2.5 ? 1.15 : idp < 5.5 ? 0.55 : 1.0;
          vec3 bn = mix(vec3(0.502), texture(uSkinN, p.yx * vec2(0.55, 13.0) + hd).rgb, uMap); wear = mix(vec3(0.502), texture(uSkinN, p * 0.9 + hd).rgb, uMap);
          float rk = ss(0.024, 0.008, fw), rb = sin(p.y * 105.0); gN += on * front * mix(vec3((bn.yx - 0.502) * vec2(0.45, 2.60), 0.0), vec3(0.0, cos(p.y * 105.0) * 0.55 * rk * (1.0 - bev), 0.0), rub); tone *= mix((0.70 + 0.60 * wear.z) * (0.76 + 0.46 * ss(0.36, 0.64, bn.z)), 0.80 + 0.35 * rb * rk, rub);
        }
        vec3 Nb = normalize(N + bentM(vL.y) * gN / max(length(uModel[0].xyz), 1e-5)), Rb = reflect(-V, Nb);
        // shadow: the head over the neck, the hollows of the collar bones, the arm pits
        vec2 cs = (p - vec2(0.16, -1.72) - uChin * 0.55 * (1.0 - bendK(p.y))) / vec2(0.98, 0.98); float shade = mix(0.06, 1.0, ss(0.42, 1.22, length(cs))) * mix(0.12, 1.0, ss(-1.46, -2.26, p.y + 0.10 * ax)), hol = 1.0 - 0.62 * g2(ax, 0.13) * g2(p.y + 2.80, 0.13) - 0.40 * g2(p.y - boneY(ax) - 0.22, 0.13) * ss(0.36, 0.75, ax) * (1.0 - ss(1.15, 1.65, ax)); hol = mix(1.0, hol, front);
        float skinK = uLk > 2.5 ? step(idp, 0.5) : 1.0;      // (round 10: his neck, and all of Quantum Flow's body, is the skin of the face; Matrix Link's armour is glass)
        if (skinK > 0.5) col = skinAt(Nb, V, vec2(vL.x + 0.6 * vL.z, vL.y) * 1.7, vec2(vL.x - 0.4 * vL.z, vL.y) * 0.47 + 0.3, 0.8, hol * mix(0.10, 1.0, shade) * mix(1.0, 0.62, flat1), 0.55) * (1.0 - 0.90 * cut); else {
        vec3 K = normalize(vec3(-0.42, 0.62, 0.66)), H = normalize(K + V), key = mix(uColA, vec3(0.90, 1.0, 0.97), 0.88), f0 = mix(vec3(0.0085, 0.0215, 0.0175), vec3(0.0055, 0.0240, 0.0178), step(4.5, idp) * step(idp, 5.5)) * tone; float sh2 = mix(0.16, 1.0, shade) * mix(1.0, hol, 0.4) * mix(0.42, 1.0, ss(-4.5, -3.05, p.y)), nk = max(dot(Nb, K), 0.0), nh = max(dot(Nb, H), 0.0), la = max(dot(Nb, normalize(vec3(-0.93, 0.10, 0.20))), 0.0), lb = max(dot(Nb, normalize(vec3(0.93, 0.14, 0.22))), 0.0), ro = mix(16.0, 60.0, ss(0.35, 0.65, wear.z));
        float up = ss(-0.55, 0.85, Rb.y), b1 = ss(0.45, 0.95, dot(Rb, normalize(vec3(-0.45, 0.62, 0.64)))), cq = mix(1.0, 0.25, step(idp, 1.5) * step(0.5, idp) * g2(ax, 0.55));      // (cq: the middle of the collar is satin: the lamp broke up into pale spots there)
        vec3 steel = f0 * (0.12 + 0.30 * up * up + 0.80 * b1 * cq) + f0 * key * (0.10 + 0.55 * nk * nk) + key * (f0 + vec3(0.007, 0.012, 0.010)) * (0.10 * ro / 16.0) * pow(nh, ro) * 5.0 * cq + (f0 + vec3(0.011, 0.019, 0.016)) * bev * (0.16 + 2.3 * nk * nk) * mix(0.4, 1.5, wear.x) + f0 * (uColA * la * la * 0.55 + uColB * lb * lb * 0.90);
        vec3 gum = vec3(0.0085, 0.0125, 0.0120) * tone * (0.5 + 3.4 * nk * nk) * key + key * 0.018 * pow(nh, 9.0) * tone + vec3(0.010, 0.014, 0.013) * (uColA * la * la + uColB * lb * lb);
        col = mix(steel, gum, rub) * sh2 * (1.0 - 0.93 * cut);
        }
        if (uLk < 2.5) {
          // its streams: two colours climbing to the neck, as channels CUT into the glass: a dark groove, its lower lip catching the light, a thin line of light at the bottom
          float down = clamp((-1.9 - vL.y) / 2.6, 0.0, 1.4), dark = 0.0, li = 0.0, lipL = 0.0;
          for (int i = 0; i < 2; i++) {
            float fi = float(i), u = ax * (2.1 + 0.9 * fi) / (0.42 + 1.25 * down) + 0.34 * sin(vL.y * (1.7 + 0.6 * fi) + uTime * (0.22 + 0.08 * fi) + fi * 2.1) + 0.37 * fi, q0 = fract(u) - 0.5, d = abs(q0), fw2 = fwidth(u) + 1e-4, w = max(0.016 + 0.004 * fi, fw2 * 0.8);
            float rn = pow(0.5 + 0.5 * sin(vL.y * (3.2 + 1.4 * fi) - uTime * (2.2 + fi) + floor(u) * 2.3), 6.0), kp = step(0.30, hash1(vec3(floor(u), fi, 2.0)));
            dark = max(dark, kp * (1.0 - ss(w * 1.6, w * 3.2, d))); lipL = max(lipL, kp * g2(q0 - w * 3.4, w * 0.9)); li += kp * g2(d, w * 0.75) * (0.10 + 0.90 * rn);
          }
          float vis = ss(0.05, 0.45, nv) * mix(0.25, 1.0, shade);
          col *= 1.0 - 0.80 * dark * vis; col += goldLit(Nb, V, Rb, uInlay, 1.0) * lipL * 0.22 * vis; col += sideC * li * (0.26 + 0.16 * uBass) * vis;
          // what the necklace shades (its links and the stone are real: chainMesh)
          vec2 ps = p + vec2(-0.045, 0.050); float axs = abs(ps.x), td = (ps.y - (-3.07 + 0.96 * pow(axs, 1.35))) / sqrt(1.0 + 1.68 * pow(axs, 0.7)), vd = length(vec2(axs + 0.255, ps.y + 3.44)) - 0.425;
          col *= 1.0 - 0.82 * max(g2(td, 0.062) * step(axs, 1.3) * step(-3.12, ps.y), 1.0 - ss(0.02, 0.12, vd)) * front;
          col += uGem * exp(-max(length(vec2(ax + 0.255, p.y + 3.42)) - 0.425, 0.0) * 9.0) * 0.045 * (0.6 + 0.7 * uBeat) * front;
        }
        col *= ss(-7.5, -4.2, vL.y);
      } else if (mat == 5 && uBody > 0.5) {
        // Dec 24 evening: Quantum's body is not an empty shape. Streams of its two colours climb to the neck, a heart beats in the chest
        float ax = abs(vL.x), down = clamp((-1.9 - vL.y) / 2.6, 0.0, 1.4), fl = 0.0; vec3 side = mix(uColA, uColB, smoothstep(-0.35, 0.35, vL.x));
        for (int i = 0; i < 3; i++) {
          float fi = float(i), u = ax * (2.4 + 1.1 * fi) / (0.42 + 1.25 * down) + 0.34 * sin(vL.y * (1.7 + 0.6 * fi) + uTime * (0.22 + 0.08 * fi) + fi * 2.1) + 0.37 * fi, d = abs(fract(u) - 0.5);
          fl += exp(-d * d * (900.0 - 180.0 * fi)) * (0.22 + 1.9 * pow(0.5 + 0.5 * sin(vL.y * (4.2 + 1.7 * fi) - uTime * (2.2 + fi) + floor(u) * 2.3), 6.0));
        }
        vec2 hq = vL.xy - vec2(0.0, -3.95); float hr = length(hq * vec2(1.0, 0.9)), ha = atan(hq.y, hq.x);
        col += side * fl * (0.16 + 0.10 * uBass) * smoothstep(0.10, 0.60, nv) + side * pow(1.0 - nv, 2.4) * 0.50;
        col += uGem * (0.55 * exp(-hr * hr * 5.0) + (exp(-pow((hr - 0.36 - 0.05 * uBeat) / 0.020, 2.0)) + 0.7 * exp(-pow((hr - 0.56) / 0.014, 2.0)) * step(0.0, sin(ha * 6.0 + uTime * 0.7))) * 0.9) * (0.7 + 0.8 * uBeat);
        col += vec3(1.0, 0.90, 1.0) * exp(-hr * hr * 70.0) * (0.9 + 0.8 * uBeat);
        col *= smoothstep(-6.4, -4.6, vL.y);
      } else if (mat == 5) col *= smoothstep(-4.4, -2.0, vL.y) * 0.42;                   // the shoulders sink into the dark
      if (uSculpt > 0.5 && uKind == 0) {
        float ex2 = abs(vL.x) - 0.5, sx2 = sign(vL.x), eR = length(vec2(ex2, vL.y - 0.03) / vec2(0.42, 0.26));
        vec3 Ns = normalize(mat3(uModel) * vec3(sx2 * (0.30 + ex2 * 1.1), (vL.y - 0.03) * 2.3 + 0.10, 1.0));      // (the ball under the lids: smooth, whatever his lids' small triangles do)
        float lz = 1.0 - ss(0.92, 1.42, eR); N = normalize(mix(N, Ns, 0.96 * lz)); R = reflect(-V, N);      // (round 8: no pleats and no second oval round an open eye)
        float inl = smoothstep(0.35, 0.80, line) * (uLk > 2.5 ? 0.0 : 1.0) * ss(0.075, 0.110, length((vUv - vec2(0.5, 0.694)) * vec2(0.55, 1.6))) * ss(0.88, 1.15, eR) * mix(1.0, ss(1.75, 2.15, eR), ss(0.05, 0.16, vL.y)) * max(ss(0.090, 0.125, abs(vUv.x - 0.5)), ss(0.34, 0.27, vUv.y)), brow = smoothstep(0.36, 0.60, vMat.x) * mix(0.10, 1.0, ss(0.050, 0.125, abs(vUv.x - 0.5))) * ss(1.22, 1.52, eR), ao2 = mix(mix(mix(0.42, 1.0, form), 0.92, 0.55 * fold), 0.86, lz);
        //@brow
        // round 10: the skin. Its fine height (pores, the net of small lines) and a second, larger cut of the same set, so neither its shine nor its colour is ever even
        vec2 lu = vec2((vUv.x - 0.5) / 0.118, vUv.y - 0.694); float op = ss(0.05, 0.36, uMo.w);
        { vec2 cq = vec2((abs(lu.x) - 1.10) / 0.20, lu.y / 0.018); N = normalize(mix(N, normalize(mat3(uModel) * vec3(sx2 * 0.50, -0.05, 0.86)), 0.92 * exp(-dot(cq, cq)))); }      // (round 12: his mouth's corner folds the live mesh into small ticks: one smooth normal there)
        { vec2 nq = (vec2(abs(vUv.x - 0.5), vUv.y) - vec2(0.056, 0.495)) / vec2(0.042, 0.080); N = normalize(mix(N, normalize(mat3(uModel) * vec3(sx2 * 0.62 * ss(0.004, 0.062, abs(vUv.x - 0.5)), 0.12, 0.70)), 0.82 * exp(-dot(nq, nq))));
          vec2 rq = vec2((vUv.x - 0.5) / 0.034, (vUv.y - 0.430) / 0.085); N = normalize(mix(N, normalize(mat3(uModel) * vec3((vUv.x - 0.5) * 15.0, 0.18, 0.85)), 0.72 * exp(-dot(rq * rq, rq * rq)))); }      // (round 17: the bridge is round: one light does not end in a line down its middle)
             // (round 15: the live mesh folds along the wing of the nose; the side light made a hard-edged patch of it)
        { float fx = abs(vUv.x - 0.5), th = min(fx / 0.45, 1.0) * 1.45; vec2 kq = (vec2(fx, vUv.y) - vec2(0.300, 0.595)) / vec2(fx < 0.300 ? 0.150 : 0.130, 0.140); float cw = exp(-dot(kq, kq) * dot(kq, kq));
          N = normalize(mix(N, normalize(mat3(uModel) * vec3(sx2 * sin(th), mix(0.20, -0.16, ss(0.46, 0.80, vUv.y)), cos(th))), 0.70 * cw * (1.0 - 0.5 * fold))); ao2 = mix(ao2, 1.0, 0.75 * cw); gCheek = cw; }      // (round 17: from the cheek bone to the jaw his cheek is one slope: the painted hollow and the mesh together made a black pit there)
        { // round 18: the edge of the jaw, from the ear to the chin: above it the skin catches the lamp, below it turns under. jd = how far inside the outline of his face
          float fx = abs(vUv.x - 0.5), jo = 0.957 - 0.30 * fx - 0.30 * fx * fx - 4.0 * pow(max(fx - 0.32, 0.0), 2.0), jd = jo - vUv.y, jt = ss(0.050, 0.002, jd), je = g2(jd - 0.076, 0.030) * ss(0.10, 0.24, fx);
          N = normalize(N + normalize(uModel[1].xyz) * (0.30 * je - 1.05 * jt) - normalize(uModel[2].xyz) * 0.30 * jt * ss(0.2, 0.4, fx)); ao2 *= (1.0 - 0.62 * jt) * (1.0 + 0.30 * je); }
        float jaw = ss(-0.62, -1.30, vL.y), under = ss(0.10, -0.62, normalize(vN).y) * jaw; ao2 *= mix(1.0, 0.16, under);      // (the jaw turns into the shadow of the neck)
        //@form
        float sideK = ss(0.23, 0.34, abs(vUv.x - 0.5)); { vec2 hc = (vec2(abs(vUv.x - 0.5), vUv.y) - vec2(0.325, 0.600)) / vec2(0.105, 0.060); ao2 *= 1.0 - 0.05 * exp(-dot(hc, hc)); }
        col += skinAt(N, V, vUv * vec2(5.2, 5.6), vUv * 1.7 + 0.37, mix(mix(0.78, 1.55, sideK), 0.40, lz), ao2, mix(1.0, 0.10, jaw) * ss(1.05, 0.62, vL.y));      // (no line where his face runs out into the far head)
        //@skin
        col *= 1.0 - 0.30 * lz * g2(vL.y - 0.03 - (0.185 - 0.60 * ex2 * ex2), 0.026) * ss(0.36, 0.22, abs(ex2));      // (the soft crease of the upper lid)
        float gk = max(brow * (uLk > 2.5 ? 0.50 : 0.92), inl * 0.45); if (gk > 0.003) {      // (round 11: leaf laid ON skin: it takes the skin's fine height, is thin on the ridges and thicker in the hollows, and has no even edge)
          vec3 lf = mix(vec3(0.502, 0.502, 0.5), texture(uSkinN, vUv * vec2(7.3, 7.7) + 0.2, -0.4).rgb, uMap), l2 = mix(vec3(0.5), texture(uSkinO, vUv * 4.1).rgb, uMap); vec3 Ng2 = normalize(N + mat3(uModel) * vec3(lf.x - 0.502, 0.502 - lf.y, 0.0) * 1.9 / max(length(uModel[0].xyz), 1e-5));
          gk = ss(0.10, 0.72, gk + 0.55 * (l2.y - 0.5) + 0.30 * (0.5 - lf.z)) * min(1.0, gk * 3.0); col = mix(col, goldLit(Ng2, V, reflect(-V, Ng2), uInlay * mix(0.55, 1.15, l2.z), ao2), gk * 0.95); }
        // the lips: their own form over his (full in the middle, turned in where they meet), their own map set, no edge where they run out into the skin. Round 10: they get thinner and smoother as they are stretched (op), and there is no tick at the corner
        float ls = clamp(lu.x, -1.0, 1.0), k1 = max(1.0 - ls * ls, 0.0), low = step(0.0, lu.y);
        float lh = low > 0.5 ? 0.042 * pow(k1, mix(0.70, 1.30, op)) * (1.0 - 0.12 * op) : (0.040 * pow(k1, mix(0.55, 0.80, op)) + mix(0.0042, 0.0095, op) * g2(abs(ls) - 0.24, 0.16)) * (1.0 + 0.12 * op), lv = 1.0 - (abs(lu.y) - 0.0012) / max(lh * 1.06, 1e-4);
        float t = clamp(lv, 0.0, 1.0); vec2 lm = vec2(0.5 + 0.485 * ls, (low + clamp(t, 0.02, 0.98)) * 0.5); vec3 lo = mix(vec3(1.0, 0.45, 0.5), texture(uLipO, lm).rgb, uMap);
        { float od = abs(lu.y) - lh; col *= 1.0 - (0.22 + 0.14 * op) * ss(0.044, -0.004, od) * ss(1.30, 0.70, abs(lu.x)) * mix(0.45, 1.0, low); }      // (round 12: the skin turns in under the lip: a soft shadow lies there, no line of light)
        float la = ss(-0.12, 0.26, lv + 0.10 * (lo.z - 0.5)) * ss(1.03, 0.74, abs(lu.x));
        if (la > 0.002) {
          vec2 dl = (texture(uLipN, lm, -0.3).xy - 0.502) * 2.0 * uMap; float str = mix(1.0, 1.15, op), slope = t < 0.58 ? (low > 0.5 ? 1.15 : 0.95) * sin((1.0 - t / 0.58) * 1.5708) : -1.05 * pow((t - 0.58) / 0.42, 1.3); slope *= mix(1.0, 0.72, op) * mix(0.04, 1.0, ss(mix(0.02, 0.26, op), mix(0.62, 0.88, op), k1));
          vec3 Nl = normalize(Ng + mat3(uModel) * vec3(0.30 * ls + dl.x * 2.1 * str, (low > 0.5 ? -1.0 : 1.0) * slope + (low > 0.5 ? dl.y : -dl.y) * 1.6 * str, 0.15) / max(length(uModel[0].xyz), 1e-5));
          vec3 lb = uLip * 0.72 * mix(uLk > 2.5 ? vec3(1.9, 0.62, 0.50) : vec3(0.80, 0.9, 1.15), uLk > 2.5 ? vec3(0.8, 1.10, 1.12) : vec3(1.12, 1.0, 0.92), ss(0.30, 0.62, 0.6 * lo.z + 0.4 * vn(lu.x * 5.0 + vUv.y * 90.0))) * mix(0.55, 1.45, lo.z) * mix(1.0, 0.66, ss(0.74, 1.0, t)) * mix(0.80, 1.0, ss(0.0, 0.35, t)); float cv = mix(1.0, lo.x, str) * mix(1.0, 0.40, ss(0.86, 1.0, t) * (1.0 - 0.6 * op));
          col = mix(col, lipLit(Nl, V, lb, cv, mix(0.45, 1.0, low * ss(0.10, 0.55, k1)) * mix(1.0, ss(0.30, 0.86, k1), op) * ss(0.22, 0.55, t) * ss(1.0, 0.86, t) * ss(0.62, 0.30, lo.y)), la);
        }
        col *= 1.0 - 0.42 * mix(1.0, 0.45, op) * exp(-dot(vec2((abs(lu.x) - 0.99) / 0.15, lu.y / 0.020), vec2((abs(lu.x) - 0.99) / 0.15, lu.y / 0.020)));      // (a soft hollow where the lips meet)
        // shut lids are smooth and dark, so the line of light between them reads alone (last: no gold inlay on a lid that is shut)
        { vec2 le = vec2(abs(vL.x) - 0.5, vL.y - 0.03) / vec2(0.42, 0.26); float sk = vL.x < 0.0 ? uShut2.x : uShut2.y, el = length(le), cre = vL.y - (0.135 - 0.55 * (abs(vL.x) - 0.5) * (abs(vL.x) - 0.5));      // (cre: over the soft crease of the lid)
          if (sk > 0.004 && el < 1.0) { vec3 Nd = Ns, lid = skinLit(Nd, normalize(mix(Nd, N, 0.35)), V, uSkin * 2.6, 0.52, 1.0, 0.5, 0.95, 0.2) * (1.0 - 0.55 * g2(cre, 0.022) * ss(0.30, 0.18, abs(abs(vL.x) - 0.5)));
          col = mix(col, lid, sk * (1.0 - ss(0.66, 1.0, el))); } }
        //@face
      } else if (uSculpt > 0.5 && uKind == 1) { col = skinAt(N, V, vL.xy * 2.1, vL.xy * 0.66 + 0.2, 0.75, 0.92 * mix(1.0, 0.10, ss(-0.30, -0.80, vL.y)), 0.5 * ss(-0.70, -0.20, vL.y)); if (vL.z > -0.5) col *= mix(0.06, 0.80, ss(0.03, 0.10, vL.y)) + (1.0 - mix(0.06, 0.80, ss(0.03, 0.10, vL.y))) * smoothstep(0.60, 1.10, length(vec2(abs(vL.x) - 0.5, vL.y) / vec2(0.40, 0.26))); }      // (behind the eyes it is dark: nothing pale looks out between his lids)
      else if (uSculpt > 0.5 && mat == 4) col += lit(N, V, R, vec3(0.030, 0.026, 0.040), 0.3 + 0.7 * ao, 0.9, 1.0) * 0.8;
      col *= 0.65 + 0.35 * live;
    }
    if (uSculpt > 0.5 && uKind == 2 && uBody < 0.5) { float inw = -sign(vL.x) * dot(Ng, normalize(uModel[0].xyz)); float ins = -sign(vL.x) * dot(V, normalize(uModel[0].xyz)) * step(0.85, abs(vL.x)); col *= 1.0 - max(0.75 * ss(0.45, 0.85, inw) * ss(0.80, 0.95, abs(vL.x)), 0.94 * ss(0.08, 0.30, ins) * ss(-0.25, -0.55, inw)); }      // (round 14: what faces his head from inside an ear cup lies in its shadow: it was a flat pale disc behind his cheek)
    o = vec4(col * uGain, 1.0);
  }`;
  // Round 9, speed: SOLID_FS is the text for everything solid. As ONE program every pixel paid for all of it (measured on the card: the gear cost
  // 0.06 ms before the body and the lips came into the same program, and 0.59 ms after, though it had hardly changed). So it is made in parts, with
  // the switches written in as constants: what a part does not need is not in its program. Same formulas, same picture.
  // part: 'plain' = a look without sculpt (all of it, as before) / 'face' 'skull' 'gear' 'body' 'mouth' of a look with sculpt; lk = 2 Quantum Flow, 3 Matrix Link, 0 = either (the skull, the gear and the mouth are shared, so a second look has only two to make)
  // own (sculpt.own of a look with body 4: Ethereal Bind) = { brow, form, skin, face } lines put in at the marks //@ in the face, { bodyMain } a whole main() for the body. A look with none gets the text as it is
  function solidFS(part, lk, own) {
    const D = part === 'plain' ? { uSculpt: '0.0', uLk: '0.0' } : { uSculpt: '1.0', ...(lk ? { uLk: (own ? 1 : lk) + '.0' } : {}), uKind: String({ face: 0, skull: 1, gear: 2, body: 2, mouth: 3 }[part]), uBody: part === 'body' ? '2.0' : '0.0' };
    D.MAT = part === 'plain' ? '(uKind == 2 ? int(vMat.x + 0.5) : -1)' : part === 'gear' ? 'int(vMat.x + 0.5)' : part === 'body' ? '5' : '-1';
    let s = SOLID_FS.slice(HEAD.length); for (const n in D) s = s.replace(new RegExp('uniform (int|float) ' + n + ';'), '');
    if (own && part === 'face') for (const n of ['brow', 'form', 'skin', 'face']) s = s.replace('//@' + n, () => own[n] || '');
    if (own && part === 'face') s = s.replace('mix(0.78, 1.55, sideK)', () => own.fine).replace('vUv * vec2(5.2, 5.6)', () => own.pores).replace(' 0.90), so.x,', () => ' 0.90), ' + own.cav + ',');
    if (own && part === 'body') s = s.slice(0, s.indexOf('  void main() {')) + own.bodyMain;
    return HEAD + '\n' + Object.keys(D).map((n) => '  #define ' + n + ' ' + D[n]).join('\n') + s;
  }
  // ---------------------------------------------------------------- the glitter: specks on the face and the far head
  const DUST = [[0.70, -0.34, 0.27, 0.075, 0.42, 1.0], [0.93, 0.20, 0.12, 0.26, 0, 0.8], [0.60, 0.53, 0.32, 0.060, -0.22, 0.7]], DUST_NOT = [[0.50, 0.03, 0.44, 0.25], [0, -0.98, 0.62, 0.34]], DUST_F = (v) => v.toFixed(3);
  /** the same sums as dustK in the shader below: 0..1 at a point of the face at rest (head space, eye distance 1) */
  function dustAt(x, y) {
    const ax = Math.abs(x); let k = 0; for (const [cx, cy, sx, sy, lean, a] of DUST) { const p = (ax - cx) / sx, q = (y - cy - lean * (ax - cx)) / sy; k = Math.max(k, a * Math.exp(-p * p - q * q)); }
    for (const [cx, cy, rx, ry] of DUST_NOT) k *= sstep(1.0, 1.25, Math.hypot((ax - cx) / rx, (y - cy) / ry)); return k;
  }
  const DUST_GLSL = '  float dustK(vec3 r) { float ax = abs(r.x), k = 0.0; vec2 d;' + DUST.map(([cx, cy, sx, sy, l, a]) => ` d = vec2((ax - ${DUST_F(cx)}) / ${DUST_F(sx)}, (r.y - ${DUST_F(cy)} - ${DUST_F(l)} * (ax - ${DUST_F(cx)})) / ${DUST_F(sy)}); k = max(k, ${DUST_F(a)} * exp(-dot(d, d)));`).join('') + DUST_NOT.map(([cx, cy, rx, ry]) => ` k *= smoothstep(1.0, 1.25, length(vec2((ax - ${DUST_F(cx)}) / ${DUST_F(rx)}, (r.y - ${DUST_F(cy)}) / ${DUST_F(ry)})));`).join('') + ' return k; }';
  const PT_VS = HEAD + `
  in vec3 aTri; in vec3 aBary; in vec4 aRnd; in vec3 aRest; in vec4 aTex;
  uniform sampler2D uPosTex, uNrmTex; uniform int uMode; uniform float uPx, uMinPx; uniform vec2 uKick[8]; uniform vec3 uSpeck; uniform float uSculpt, uZone;
  uniform vec4 uImp[10]; uniform vec4 uImpT[10]; uniform vec3 uImpC[10]; uniform int uNImp; uniform vec4 uFlash;
  out vec4 vCol;
  // where dust lies: along the cheek bone, on the temple, over the brow; none on the eyes and their lids, none on the lips. DUST: middle x y, half size x y, lean, how much
${DUST_GLSL}
  vec4 fetch(sampler2D t, float id) { int i = int(id + 0.5); return texelFetch(t, ivec2(i & 127, i >> 7), 0); }
  void main() {
    vec3 P, N; float ao = aTex.x, form = aTex.z, line = aTex.w;
    if (uMode == 0) {
      float b0 = aBary.x, b1 = aBary.y, b2 = 1.0 - b0 - b1;
      P = fetch(uPosTex, aTri.x).xyz * b0 + fetch(uPosTex, aTri.y).xyz * b1 + fetch(uPosTex, aTri.z).xyz * b2;
      N = normalize(fetch(uNrmTex, aTri.x).xyz * b0 + fetch(uNrmTex, aTri.y).xyz * b1 + fetch(uNrmTex, aTri.z).xyz * b2);
    } else { P = aRest; N = normalize(aTri); if (uSculpt > 0.5 && P.y < -0.22) P.y = -0.22 + (P.y + 0.22) * 0.42; }
    P += N * 0.012;
    vec4 w = uModel * vec4(P, 1.0);
    // the transform: the specks fly in from a shell of dust round the head
    float arrive = uForm * 1.5 - aRnd.y * 0.5, kf = smoothstep(0.0, 1.0, clamp(arrive, 0.0, 1.0)), seen = smoothstep(0.0, 0.22, arrive);
    vec3 centre = (uModel * vec4(0.0, -0.45, -0.3, 1.0)).xyz, farP = centre + normalize(hash3(aRnd.xyz * 17.3) - 0.5) * (2.0 + 2.8 * aRnd.w), fromC = w.xyz - centre;
    w.xyz = mix(farP, w.xyz, kf) + vec3(-fromC.y, fromC.x, 0.35) * (0.6 * sin(3.14159 * kf));
    vec3 Nw = normalize(mat3(uModel) * N), V = normalize(uCam - w.xyz);
    vec4 clip = uViewProj * w; gl_Position = clip;
    vec4 near = uViewProj * vec4(w.xyz + V * 0.10, 1.0); gl_Position.z = near.z / near.w * clip.w;
    float nv = dot(Nw, V), fres = pow(1.0 - abs(nv), 2.2);
    // a speck is a tiny mirror: it flashes when its own facet catches the light, and that changes as the head moves
    vec3 facet = normalize(Nw + (aRnd.xyz - 0.5) * 1.5);
    float tw = pow(0.5 + 0.5 * sin(dot(facet, V) * (20.0 + 34.0 * aRnd.w) + aRnd.z * 40.0 + uTime * (0.5 + 1.1 * aRnd.y)), 7.0);
    float r = length(aRest - vec3(0.0, -0.45, 0.2)), wave = 0.0;
    for (int i = 0; i < 8; i++) { float age = uKick[i].x, x = r - age * 4.5; wave += uKick[i].y * exp(-x * x * 6.0) * exp(-age * 2.6); }
    float star = pow(aRnd.x, 9.0), big = step(0.9962, aRnd.w) * step(float(uMode), 0.5), huge = step(0.99935, aRnd.w) * step(float(uMode), 0.5);      // a few large glints among the specks, a handful of them stars
    big *= wakeK(); huge *= wakeK();                                              // (countdown 2.0: no glints while it sleeps)
    float b = (0.085 + 2.10 * tw) * (0.20 + 0.85 * form * (0.35 + 0.65 * ao) + 0.75 * line + 0.30 * fres) * (0.50 + 8.0 * star) * (1.0 + 2.2 * wave + 0.35 * uBeat + 0.9 * uHigh * step(0.8, aRnd.w)) * (1.0 + 2.2 * big + 2.6 * huge);
    if (uSculpt > 0.5) b *= uMode == 1 ? 0.34 / (1.0 + 1.6 * wave) : (0.035 + 0.42 * fres * fres + 0.09 * wave + 0.26 * max(big, huge)) * mix(1.0, 0.04, smoothstep(1.25, 0.95, length((aRest.xy - vec2(0.0, -1.16)) / vec2(0.46, 0.30)))) * mix(1.0, 0.15, smoothstep(0.62, 0.30, length((aRest.xy - vec2(0.0, -0.62)) * vec2(1.0, 0.9))));      // (Dec 31: diamond dust at the edges of the face; its planes are clear, so the sculpt reads)
    if (uMode == 1) b *= 0.55; else b *= 1.0 - 0.65 * aBary.z;                 // (no bright line where the face mesh ends: it is one head)
    vec3 tint = aRnd.z > 0.955 ? mix(uColA, vec3(1.0), 0.35) * 1.4 : mix(vec3(1.0, 0.97, 0.94), uSpeck, step(0.55, aRnd.y));
    tint = mix(tint, uColB * 0.9 + 0.25, 0.6 * uHype.z);
    vec3 col = tint * b * (0.15 + 0.85 * uCharge) * (1.0 + 0.9 * uHype.x + 0.6 * uHype.w);      // HEATING UP: the specks brighten
    for (int i = 0; i < 10; i++) {
      if (i >= uNImp) break;
      float age = uImpT[i].x, sI = uImpT[i].y;
      if (sI > 0.0 && age >= 0.0 && age < 6.0) { vec3 dv = aRest - uImp[i].xyz; float wI = exp(-dot(dv, dv) / (uImp[i].w * uImp[i].w)); col += uImpC[i] * (wI * sI * exp(-age * 4.0)) * (0.6 + 1.6 * aRnd.x); float rg = (length(dv) - age * 2.2) / 0.07; col += uImpC[i] * exp(-rg * rg) * exp(-age * 3.0) * step(0.001, uImpT[i].w); }
    }
    if (uSculpt > 0.5) { if (hash1(aRnd.wxy) > (uMode == 0 ? 0.09 + 0.16 * uZone : 0.40)) col *= 0.0; col *= 0.62; col *= smoothstep(0.16, 0.40, nv); vec3 tc = mix(uColA, uColB, smoothstep(-0.4, 0.4, Nw.x)); col = mix(col, tc / max(tc.r, max(tc.g, tc.b)) * dot(col, vec3(0.34)) * 1.5, 0.55); }      // (fewer, and in the colour of the light they stand in)
    if (uZone > 0.5) col *= dustK(aRest) * (uMode == 1 ? 0.35 : 1.0);      // (Ethereal: the few that stay follow the form)
    float lum = dot(col, vec3(0.4, 0.4, 0.2)); col = mix(col, uFlash.rgb * (lum * 1.9 + 0.03), uFlash.a);
    col *= uGain * seen * smoothstep(-0.06, 0.14, nv);
    float base = uPx * (0.40 + 0.75 * aRnd.x * aRnd.x + 1.6 * star + 3.6 * big + 7.5 * huge) / clip.w, size = max(base, uMinPx);
    col *= (base * base) / (size * size);
    if (max(col.r, max(col.g, col.b)) < 0.010) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vCol = vec4(0.0); return; }
    gl_PointSize = size; vCol = vec4(col, big + huge);
  }`;
  const PT_FS = `#version 300 es
  precision highp float; in vec4 vCol; out vec4 o;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0) discard; float a = exp(-r2 * 5.5) * 1.25;      // crisp
    if (vCol.a > 1.5) { vec2 aq = abs(q); a = exp(-r2 * 90.0) * 2.2 + (exp(-aq.x * 3.0 - aq.y * 110.0) + exp(-aq.y * 3.0 - aq.x * 110.0)) * 1.5 * (1.0 - r2) + 0.35 * exp(-abs(aq.x - aq.y) * 80.0 - r2 * 9.0); }      // a star: long thin rays (and short ones between)
    else if (vCol.a > 0.5) { vec2 aq = abs(q); a = exp(-r2 * 30.0) * 1.6 + (exp(-aq.x * 4.0 - aq.y * 60.0) + exp(-aq.y * 4.0 - aq.x * 60.0)) * 1.3 * (1.0 - r2); }      // a glint: a hot point with four rays
    o = vec4(vCol.rgb * a, 1.0);
  }`;
  // ---------------------------------------------------------------- the cables: tubes round the rig's ropes
  const CAB_VS = HEAD + `
  in vec3 aCab; uniform sampler2D uRig; uniform float uRad, uSc, uRich; uniform int uNodes;
  out vec3 vW, vN; out float vS; out vec4 vPar; out float vPk; out vec2 vA; out vec3 vTn; out vec2 vCs;
  vec3 node(int c, int i) { return texelFetch(uRig, ivec2(clamp(i, 0, uNodes - 1), c), 0).xyz; }
  vec3 curve(int c, float s) {
    float f = clamp(s, 0.0, 1.0) * float(uNodes - 1); int i = min(int(floor(f)), uNodes - 2); float k = f - float(i);
    vec3 p0 = node(c, i - 1), p1 = node(c, i), p2 = node(c, i + 1), p3 = node(c, i + 2);
    return 0.5 * ((2.0 * p1) + (-p0 + p2) * k + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * k * k + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * k * k * k);
  }
  void main() {
    int c = int(aCab.x + 0.5); float s = aCab.y, a = aCab.z * 6.2831853;
    vec3 p = curve(c, s), T = normalize(curve(c, s + 0.012) - curve(c, s - 0.012) + 1e-6), V = normalize(uCam - p);
    vec3 A = normalize(cross(T, V) + 1e-5), B = cross(A, T);
    vec4 par = texelFetch(uRig, ivec2(uNodes, c), 0);                  // hue, glow, radius, surge
    float pk = 0.0;
    for (int j = 1; j <= 3; j++) { vec4 q = texelFetch(uRig, ivec2(uNodes + j, c), 0); float d = (s - q.x) / (0.045 + 0.02 * q.z); pk += q.y * (exp(-d * d) * (1.0 + 0.5 * q.z) + (q.w > 0.0 && s > q.x ? 0.6 * exp(-(s - q.x) / q.w) : 0.0)); }
    float taper = mix(1.0, 0.62, s) * sqrt(clamp((1.0 - s) / 0.035, 0.0, 1.0)) * (0.8 + 0.2 * smoothstep(0.0, 0.04, s));
    float lump = 1.0 + 0.30 * sin(s * 41.0 + par.x * 7.0 + float(c) * 1.7) * sin(s * 13.0 + float(c) * 0.9) + 0.10 * sin(s * 97.0 + float(c));      // a liquid cable is never even
    if (uRich > 0.5) lump = 1.0 + 0.07 * sin(s * 19.0 + float(c) * 1.7);      // (Dec 31: a clean glass tube; the light in it moves, not its wall)
    float r = par.z * 0.85 * taper * lump * (1.0 + 0.50 * min(pk, 1.5)) * uRad * uSc; vA = vec2(aCab.z, float(c));
    vec3 n = A * cos(a) + B * sin(a);
    vec3 w = p + n * r; vW = w; vN = n; vS = s; vPar = par; vPk = pk; vTn = T; vCs = vec2(cos(a), sin(a));
    gl_Position = uViewProj * vec4(w, 1.0);
  }`;
  const CAB_FS = HEAD + `
  in vec3 vW, vN; in float vS; in vec4 vPar; in float vPk; in vec2 vA; in vec3 vTn; in vec2 vCs; out vec4 o; uniform int uPass; uniform float uRich; uniform vec2 uDrop;
  void main() {
    if (vS > uForm) discard;
    float nv = clamp(dot(normalize(vN), normalize(uCam - vW)), 0.0, 1.0), hue = vPar.x, sheath = step(1.5, hue); hue -= 2.0 * sheath;
    vec3 base = mix(uColA, uColB, hue), hot = mix(base, vec3(1.0, 0.94, 0.90), 0.75), hotC = mix(base, vec3(1.0, 0.94, 0.90), 0.50);
    // the liquid inside: it runs along the cable, thicker and thinner, and it never stands still
    float run = vS * 30.0 - uFlowT, flow = 0.60 + 0.40 * sin(run + 2.5 * sin(vS * 7.0 + uTime * 0.6 + hue * 3.0));
    float glow = vPar.y * (0.2 + 0.8 * uCharge) * (1.0 + 0.9 * uHype.y), surge = vPar.w, pk = min(vPk, 2.0);
    vec3 col;
    vec3 Nn = normalize(vN), Vv = normalize(uCam - vW), Rr = reflect(-Vv, Nn);
    vec3 deep = mix(base, base * base / max(max(base.r, max(base.g, base.b)), 1e-3), 0.55);                        // the look's colour, more saturated
    if (uPass == 0) {
      // (countdown 2.0 on round 8, as it was on round 7: the tube's own light dims with uDim while the Mask sleeps, the pulses and
      // surges on it do not; the streaks and the wet glints are gone while it sleeps (wakeK). Without a wake uDim = wakeK = 1.)
      // (round 8) a GLASS TUBE FULL OF LIQUID LIGHT: a white-hot thread down its middle, the look's colour deep and
      // saturated round it, darker toward the wall, then the wall itself as a thin bright line; long specular streaks
      // from two lights; wet glints. (It was a pastel matte tube: too much light everywhere in it.)
      float mid = pow(nv, 2.6), wall = pow(1.0 - nv, 5.0);
      if (uRich > 0.5) {
        // round 6: a tube of dark glass with ribs moulded into it and the light inside; at the socket a braided sleeve with a metal collar, in the socket's shadow
        float L1 = vS * 120.0, ang = atan(vCs.y, vCs.x) / 6.2831853, far = clamp(1.6 - fwidth(L1) * 2.2, 0.0, 1.0), sleeve = 1.0 - smoothstep(0.128, 0.130, vS), collar = smoothstep(0.128, 0.130, vS) * (1.0 - smoothstep(0.150, 0.152, vS)), worn = hash1(vec3(floor(vS * 90.0), floor(ang * 6.0), vA.y));
        vec3 Tn = normalize(vTn); float rib = cos(L1 * 6.2831853 * 0.5), br1 = sin((L1 * 0.9 + ang * 7.0) * 6.2831853), br2 = sin((L1 * 0.9 - ang * 7.0) * 6.2831853), over = step(0.0, sin(L1 * 0.9 * 6.2831853) * sin(ang * 14.0 * 6.2831853));
        float bump = sleeve > 0.5 ? mix(br1, br2, over) * 0.55 : sin(L1 * 6.2831853 * 0.5) * 0.030 * (1.0 - collar); vec3 Nc = normalize(Nn + Tn * bump * far), Rc = reflect(-Vv, Nc);
        float s1 = pow(max(dot(Rc, normalize(vec3(-0.45, 0.70, 0.55))), 0.0), 34.0), s2 = pow(max(dot(Rc, normalize(vec3(0.62, 0.30, 0.72))), 0.0), 50.0), d1 = max(dot(Nc, normalize(vec3(-0.50, 0.58, 0.64))), 0.0), sock = smoothstep(0.0, 0.075, vS), slug = pow(0.5 + 0.5 * sin(vS * 23.0 - uFlowT * 0.8 + vA.y * 2.1), 3.0), fil = pow(nv, 22.0);
        glow = glow / (1.0 + 0.55 * max(glow - 0.70, 0.0)); surge = surge / (1.0 + 0.9 * surge); pk = pk / (1.0 + 0.45 * pk);      // (round 7: loud is deeper colour and a brighter core, not a flat pale rope)
        vec3 pure = deep * deep / max(max(deep.r, max(deep.g, deep.b)), 1e-3); pure = mix(deep, pure, 0.6);
        vec3 glassC = pure * (0.012 + 0.030 * d1 + 0.17 * mid * (0.22 + 0.78 * slug) * (0.80 + 0.20 * rib * far)) * (0.35 + glow) * uDim + mix(base, vec3(1.0, 0.95, 0.92), 0.30) * fil * (0.04 + 0.80 * slug) * (0.25 + 0.9 * glow) * (0.94 + 0.06 * rib * far) * uDim;
        glassC += pure * pow(1.0 - nv, 3.6) * 0.30 * (0.35 + glow) * uDim + vec3(1.0, 0.97, 1.0) * (s1 * 0.42 + s2 * 0.22) * (0.80 + 0.20 * worn) * wakeK();
        vec3 braid = (mix(vec3(0.012, 0.010, 0.014), pure * 0.05, 0.5) * (0.4 + 2.6 * d1) + (mix(base, vec3(1.0), 0.6) * 0.055 * s1 + 0.03 * s2) * (0.5 + 0.5 * worn)) * (0.45 + 0.55 * (0.5 + 0.5 * mix(br1, br2, over) * far)) + pure * pow(1.0 - nv, 4.0) * 0.12;
        vec3 metalC = mix(vec3(1.0, 0.66, 0.26), vec3(0.50, 0.84, 0.74), step(max(base.r, base.b * 0.99), base.g)) * (0.035 + 0.30 * d1 * d1 + 0.75 * s1 + 0.35 * s2) * (0.75 + 0.25 * worn);
        col = mix(mix(glassC, braid * uDim, sleeve), metalC * uDim, collar) * mix(0.10, 1.0, sock);
        col += (mix(base, vec3(1.0, 0.94, 0.90), 0.30) * pk * (0.05 + 1.1 * mid * mid) + mix(pure, base, 0.25) * surge * (0.03 + 0.42 * mid * mid)) * (0.80 + 0.20 * rib * far) * (1.0 - 0.80 * max(sleeve, collar));
        float mx = max(col.r, max(col.g, col.b)); col *= 1.0 / (1.0 + 1.10 * max(mx - 0.34, 0.0)); col += vec3(1.0, 0.97, 1.0) * (s1 * 0.16 + s2 * 0.07) * (1.0 - sleeve) * wakeK();      // (bright light keeps its colour: it does not wash out to pastel; the wet streak stays on top)
        if (uDrop.y > 0.0) { float d = uDrop.x * 2.6 - vS, w = uDrop.y * (d > 0.0 ? 0.30 + 0.70 * exp(-d * 2.2) : exp(-d * d * 300.0)); col += (mix(pure, base, 0.35) * (0.10 + 0.85 * mid) + mix(base, vec3(1.0, 0.95, 0.98), 0.55) * fil * 1.1) * w * (0.80 + 0.20 * rib * far) * (1.0 - 0.85 * max(sleeve, collar)); }      // (a drop: the front of light, and the cable still lit behind it)
        o = vec4(col * uGain, 1.0); return;
      }
      float thread = pow(nv, 34.0) * (0.72 + 0.28 * sin(vS * 61.0 + uTime * 3.0 + hue * 5.0)) * (0.66 + 0.34 * flow);
      col = deep * (0.22 + 1.05 * mid) * flow * glow * uDim;
      col += (hotC * thread * (2.4 * (0.30 + glow)) + vec3(1.0, 0.97, 0.95) * pow(nv, 90.0) * 1.2 * glow) * uDim;
      col += hot * (pk * (0.6 + 2.6 * mid) + surge * (0.5 + 2.2 * mid));
      col += (deep * wall * 1.10 * (0.35 + glow) + vec3(1.0, 0.95, 1.0) * pow(1.0 - nv, 14.0) * 0.16 * (0.3 + glow)) * uDim;
      float sp1 = pow(max(dot(Rr, normalize(vec3(-0.45, 0.70, 0.55))), 0.0), 48.0), sp2 = pow(max(dot(Rr, normalize(vec3(0.55, 0.45, 0.70))), 0.0), 64.0);
      col += vec3(1.0, 0.97, 1.0) * (sp1 * 1.1 + sp2 * 0.8) * (0.45 + 0.55 * glow) * wakeK();                  // the streak along the glass
      // wet: tiny glints that come and go along it (countdown 2.0: none while the Mask sleeps)
      float hs = hash1(vec3(floor(vS * 320.0), floor(vA.x * 8.0), vA.y));
      col += vec3(1.0, 0.97, 0.95) * (1.0 + 2.5 * uHype.x) * step(0.955 - 0.07 * uHype.x, hs) * pow(0.5 + 0.5 * sin(uTime * (5.0 + 11.0 * hs) + hs * 60.0), 5.0) * 2.2 * (0.4 + glow) * wakeK();
    } else {
      // the glow round it, and the ELECTRICITY that rides it: two jagged threads of lightning that wind round every
      // cable, jump and flicker (a kick and a surge make them fierce), a sheathed cable's clear tube
      float a = pow(nv, 1.5);
      col = deep * a * a * (0.085 * glow * uDim + 0.26 * pk + 0.20 * surge) * (uRich > 0.5 ? 0.6 : 1.0);
      float seg = floor(vS * 46.0), jag = (hash1(vec3(seg, vA.y, floor(uTime * 14.0))) - 0.5) * 0.20, jag2 = (hash1(vec3(seg, vA.y + 9.0, floor(uTime * 11.0))) - 0.5) * 0.26;
      float t1 = exp(-pow((fract(vS * 5.0 + vA.x + jag + uTime * 0.30 + vA.y * 0.37) - 0.5) / 0.026, 2.0)), t2 = exp(-pow((fract(-vS * 3.4 + vA.x + jag2 - uTime * 0.21 + vA.y * 0.61) - 0.5) / 0.020, 2.0));
      float fk = step(0.50, hash1(vec3(floor(vS * 3.0 + uTime * 2.2), vA.y, 1.0))), fk2 = step(0.62, hash1(vec3(floor(vS * 2.0 - uTime * 3.1), vA.y, 2.0)));
      col += mix(base, vec3(1.0), 0.72) * (t1 * fk * 0.62 + t2 * fk2 * 0.50) * (uRich > 0.5 ? 0.0 : 1.0) * (0.30 + 0.9 * glow + 1.3 * pk + 1.3 * surge) * a * wakeK();      // (countdown 2.0: no lightning while it sleeps)
      col += (uRich > 0.5 ? 0.0 : sheath) * mix(base, vec3(1.0), 0.5) * (exp(-pow((nv - 0.42) / 0.10, 2.0)) * 0.16 * (0.4 + glow)) * uDim;      // the clear tube: a thin bright line at its edge
      if (uDrop.y > 0.0) { float d = uDrop.x * 2.6 - vS; col += deep * a * a * 0.16 * uDrop.y * (d > 0.0 ? 0.30 + 0.70 * exp(-d * 2.2) : exp(-d * d * 300.0)); }
    }
    o = vec4(col * uGain, 1.0);
  }`;
  // ---------------------------------------------------------------- the eyes: the lid opening itself, lit from inside
  const EYE_VS = HEAD + `
  in vec4 aEye; out vec3 vP; out float vIn;
  void main() { vP = aEye.xyz; vIn = aEye.w; gl_Position = uViewProj * (uModel * vec4(aEye.xyz, 1.0)); }`;
  const EYE_FS = HEAD + `
  in vec3 vP; in float vIn; out vec4 o; uniform vec3 uIris, uEye, uEyeCore; uniform vec2 uIrisR; uniform float uOpen;
  void main() {
    vec2 q = (vP.xy - uIris.xy) / uIrisR; float d2 = dot(q, q);
    float lid = smoothstep(0.0, 0.34, vIn);                                          // the light dies toward the lids: it never crosses them
    // a white-hot heart where he looks, the look's colour filling the opening, the lids a glowing outline
    // Dec 24 evening (82, 83): a real eye. A dark pupil with a hot edge, an iris of fine fibres with energy turning inside it, a crisp outer ring, one highlight
    vec2 e = q * vec2(uIrisR.x / uIrisR.y, 1.0) * 0.86; float d = length(e), a = atan(e.y, e.x), pu = 0.27 + 0.07 * uBass;
    float fib = 0.55 + 0.45 * sin(a * 34.0 + 5.0 * sin(d * 5.0)), in1 = smoothstep(pu, pu + 0.07, d) * (1.0 - smoothstep(0.90, 1.02, d));
    float run = pow(0.5 + 0.5 * sin(a * 3.0 + d * 8.0 - uTime * 2.6), 6.0) + 0.7 * pow(0.5 + 0.5 * sin(a * 5.0 - d * 6.0 + uTime * 1.9), 9.0);
    vec3 col = uEye * (0.10 + 0.22 * exp(-d * 1.1)) + in1 * (uEye * (0.55 + 0.75 * fib) + mix(uEye, uEyeCore, 0.55) * run * (0.7 + 0.9 * uBeat + 1.2 * uSurge));
    col += uEyeCore * (1.5 * exp(-pow((d - pu - 0.03) / 0.045, 2.0))) + uEye * (1.9 * exp(-pow((d - 0.93) / 0.055, 2.0)));
    col *= mix(0.03, 1.0, smoothstep(pu - 0.05, pu + 0.02, d)); col += uEyeCore * 2.4 * smoothstep(0.15, 0.07, length(e - vec2(-0.30, 0.34)));
    col = col * lid + uEye * (exp(-pow(vIn / 0.10, 2.0)) * 1.5);
    o = vec4(col * (uOpen * (0.90 + 0.32 * uBeat + 0.14 * uBass + 1.6 * uSurge) * uGain), 1.0);
  }`;
  // ---------------------------------------------------------------- round 14: the eye of a look with sculpt. A round ball under two lids that have a thickness
  // The opening and the lids round it are one small mesh lying ON his face (eyeMesh), drawn with the depth of the face: on a turn the bridge of the nose and the curve of
  // the temple cover the far eye, nothing cuts it. The ball itself is found for every pixel (a ray against a sphere), so iris, pupil and shadow sit on something round.
  const BALL_VS = HEAD + `
  layout(location = 0) in vec4 aEye; layout(location = 1) in vec4 aLid; out vec3 vP, vW; out vec4 vL4; out float vU; uniform float uBand;
  void main() { vP = aEye.xyz; vU = aEye.w; vL4 = aLid; vec4 w = uModel * vec4(aEye.xyz, 1.0); vW = w.xyz; gl_Position = uViewProj * w;
    float lift = 0.16 * (1.0 - smoothstep(0.62, 1.0, length((vec2(abs(aEye.x), aEye.y) - vec2(0.50, 0.03)) / vec2(0.46, 0.34)))) + (uBand > 0.5 ? 0.085 : 0.075) + 0.045 * smoothstep(0.50, 0.90, aLid.x);      // (as far toward the eye of the camera as the face itself is moved there, SOLID_VS, and a hair more)
    vec4 c = uViewProj * vec4(w.xyz + normalize(uCam - w.xyz) * lift * length(uModel[0].xyz), 1.0); gl_Position.z = c.z / c.w * gl_Position.w; }`;
  const BALL_FS = HEAD + `
  in vec3 vP, vW; in vec4 vL4; in float vU; out vec4 o; uniform float uBand, uOpen, uShut, uSeam, uIrS, uIrK; uniform vec4 uBall, uRim; uniform vec3 uGz, uCamL, uSkin, uWhite, uFlesh, uEye, uEyeCore;
  float ss(float a, float b, float x) { return smoothstep(a, b, x); }
  float g2(float x, float s) { return exp(-x * x / (s * s)); }
  void main() {
    vec3 K = normalize(vec3(-0.42, 0.62, 0.66)), A = normalize(vec3(-0.93, 0.06, 0.20)), B = normalize(vec3(0.93, 0.10, 0.22)), V = normalize(uCam - vW);
    vec3 key = uRim.a > 0.0 ? mix(uColA, vec3(0.80, 1.0, 0.95), 0.80) : mix(uColA, vec3(1.0, 0.95, 0.97), 0.70), ca = uRim.a > 0.0 ? mix(uColA, uRim.rgb, 0.5) : uColA, col; float al = 1.0, a = vL4.x, s = vL4.y;
    vec3 rd = normalize(vP - uCamL), oc = uCamL - uBall.xyz; float b = dot(oc, rd), h = b * b - dot(oc, oc) + uBall.w * uBall.w; vec3 n = normalize(oc + rd * (-b - sqrt(max(h, 0.0))));
    if (uBand < 0.5) {
      // ---- the ball: its white (here a deep, cool one), the iris behind its clear dome, the pupil
      float dU = vL4.z, dL = vL4.w; vec3 e1 = normalize(cross(vec3(0.0, 1.0, 0.0), uGz)), e2 = cross(uGz, e1), W = normalize(mat3(uModel) * n);
      vec2 p = vec2(dot(n, e1), dot(n, e2)) / uIrS, vt = vec2(dot(-rd, e1), dot(-rd, e2)), p2; float fr = step(0.0, dot(n, uGz)), d = length(p), px = fwidth(d);
      p2 = p - vt * 0.17 * ss(1.05, 0.7, d); float d2 = length(p2), an = atan(p2.y, p2.x), pu = 0.36 + 0.04 * uBass, iris = fr * (1.0 - ss(0.95 - px, 1.03 + px, d));      // (the iris lies a little behind the dome: it moves under it when the head turns)
      vec3 lam = key * (0.09 + 1.10 * pow(max((dot(W, K) + 0.30) / 1.30, 0.0), 2.0)) + ca * 0.30 * pow(max((dot(W, A) + 0.2) / 1.2, 0.0), 3.0) + uColB * 0.30 * pow(max((dot(W, B) + 0.2) / 1.2, 0.0), 3.0);
      col = uWhite * lam * (1.0 - 0.60 * a * a * a * a) * (1.0 - 0.55 * fr * ss(1.42, 1.0, d));
      col = mix(col, uFlesh * lam, 0.85 * ss(0.80, 0.93, a));                       // the small flesh in the inner corner
      float fine = ss(0.5, 0.12, px), fib = 0.5 + 0.5 * sin(an * 19.0 + 2.2 * sin(an * 5.0 + 1.0) + d2 * 3.0), fi2 = 0.5 + 0.5 * sin(an * 31.0 - 3.0 * sin(an * 3.0) - d2 * 5.0);
      fib = mix(0.5, 0.65 * fib + 0.35 * fi2, fine);
      vec3 inn = mix(uEye * 0.8, uColB * 0.55 + uEyeCore * 0.12, 0.62), ir = mix(inn * (0.42 + 0.42 * fib), uEye * (0.34 + 0.62 * fib), ss(pu + 0.05, pu + 0.30, d2)) * uIrK;
      ir *= (0.62 + 0.75 * max(dot(p2, normalize(vec2(0.42, -0.62))) + 0.35, 0.0)) * (1.0 + 0.15 * uBeat + 0.4 * uSurge);      // (light through the dome gathers on the side away from the lamp)
      ir *= 1.0 - 0.90 * ss(0.70, 0.97, d); ir *= mix(0.015, 1.0, ss(pu - 0.03 - px, pu + 0.05 + px, d2));      // the dark rim, the pupil
      col = mix(col, ir, iris);
      col *= mix(0.13, 1.0, ss(0.0, clamp(0.48 * (dU + dL), 0.030, 0.085), dU)) * mix(0.45, 1.0, ss(0.0, 0.035, dL)) * mix(0.45, 1.0, ss(0.10, 0.55, dot(W, V)));      // the shadow of the upper lid lies on the ball
      vec3 Nc = normalize(mat3(uModel) * (n + (e1 * p.x + e2 * p.y) * 0.27 * fr * ss(1.1, 0.6, d))), Rf = reflect(-V, Nc);
      col += key * (1.25 * mix(0.22, 1.0, ss(0.07, 0.19, dU + dL)) * ss(0.9765, 0.9915, dot(Rf, normalize(vec3(-0.44, 0.40, 0.80)))) * fr * ss(0.95, 0.80, d) + 0.045 * pow(max(dot(Rf, K), 0.0), 7.0)) * ss(0.002, 0.012, dU) + uColB * 0.030 * ss(0.93, 1.0, dot(Rf, normalize(vec3(0.50, -0.20, 0.84))));
      col += key * g2(dL - 0.009, 0.0065) * (0.10 + 0.50 * g2(a + 0.22, 0.30) + 0.18 * g2(a - 0.45, 0.16));      // the wet edge along the lower lid
      col = mix(col, mix(uSkin * 2.3 * lam, uSkin * 0.30, g2(vU - 0.42, 0.26)), ss(0.060, 0.026, dU + dL) * ss(0.4, 0.9, uShut));
    } else {
      // ---- the lids: u = 0 at their edge .. 1 where they are his skin again
      float u = vU, up = ss(-0.25, 0.30, s), low = 1.0 - up, sh = ss(0.45, 1.0, uShut);
      vec3 Nl = normalize(mat3(uModel) * (n + vec3(0.0, s, 0.0) * mix(-0.85, 0.42, ss(0.05, 0.55, u)) * ss(1.0, 0.7, u)));
      float dk = max((dot(Nl, K) + 0.32) / 1.32, 0.0), da = max((dot(Nl, A) + 0.22) / 1.22, 0.0), db = max((dot(Nl, B) + 0.22) / 1.22, 0.0), hk = max(dot(Nl, normalize(K + V)), 0.0);
      vec3 lam = key * (0.030 + 3.0 * dk * dk * dk) + ca * 0.95 * da * da * da + uColB * 1.9 * db * db * db, skin = uSkin * 2.6 * lam + key * (0.030 * pow(hk, 9.0) + 0.050 * pow(hk, 36.0)) * dk;
      // the lower lid: a pale wet shelf, then it turns down into his cheek
      float shelf = ss(0.50, 0.22, u) * (1.0 - sh); vec3 cl = mix(skin, mix(uSkin * 2.6, uFlesh * 0.40, 0.40) * (lam + 0.25 * key) + key * (0.16 * pow(hk, 40.0) + 0.030), shelf);
      // the upper lid: the dark root of the lashes along its edge (heavier to the outer corner), its round front over it
      float lw = mix(0.20, 0.40, ss(0.7, -0.7, a)) * mix(1.0, 0.24, sh), lash = 1.0 - ss(lw, lw + 0.16, u); vec3 cu = mix(skin * 1.15, uSkin * 0.30, lash);
      col = mix(cl, cu, up); al = mix(mix(0.80 * ss(1.0, 0.45, u), 0.97, shelf), max(0.80 * ss(1.0, 0.55, u), lash * 0.97), up);
      { float k = a * 13.0 + s * u * 1.6, hair = ss(0.30, 0.12, abs(fract(k) - 0.5) + 0.30 * u) * ss(0.95, 0.35, u) * ss(0.95, 0.70, abs(a)) * ss(1.2, 0.5, fwidth(k) * 2.0); col = mix(col, uSkin * 0.30, low * sh * max(ss(0.17, 0.02, u), 0.60 * hair)); al = max(al, low * sh * hair * 0.8); }      // (shut: the lashes of both lids lie in one dark line)
    }
    col += uEye * uSeam * (uBand < 0.5 ? 1.0 : g2(vU, 0.22)); 
    o = vec4(col * uGain * uOpen, uOpen) * al;
  }`;
  // ---------------------------------------------------------------- glows: the eyes' bloom, the gem, the rings; the bokeh behind
  const GLOW_VS = `#version 300 es
  precision highp float; in vec4 aP; in vec4 aC; uniform mat4 uViewProj; uniform float uPx; out vec4 vC;
  void main() { vec4 c = uViewProj * vec4(aP.xyz, 1.0); gl_Position = c; gl_PointSize = clamp(uPx * aP.w / c.w, 1.0, 700.0); vC = aC; }`;
  const GLOW_FS = `#version 300 es
  precision highp float; in vec4 vC; out vec4 o;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0) discard; float r = sqrt(r2), a;
    if (vC.a < 0.5) a = exp(-r2 * 4.0) * 0.6 + exp(-r2 * 26.0) * 1.2;                  // a glow with a hot heart
    else if (vC.a < 1.5) { vec2 aq = abs(q); a = exp(-r2 * 5.0) * 0.5 + (exp(-aq.x * 3.2 - aq.y * 70.0) + exp(-aq.y * 3.2 - aq.x * 70.0)) * 2.4 * (1.0 - r2); }      // a four-point star
    else a = (0.22 * (1.0 - smoothstep(0.80, 0.98, r)) + 0.9 * exp(-pow((r - 0.86) / 0.07, 2.0))) * (0.75 + 0.5 * q.y);      // a droplet out of focus: a disc with a bright rim
    o = vec4(vC.rgb * a, 1.0);
  }`;

  /** where the tubes from the crown end, in stage units from the top: behind the middle of the song bar while it is up; it slides there and back */
  const roofs = { k: 0, y: 0, at: null };
  function roof(t) {
    const r = roofs, H = root.RVSongHype, dt = r.at === null ? 0 : Math.max(0, Math.min(0.1, t - r.at)); let b = null; r.at = t;
    try { b = H && H.native && H.native() ? H.occupiedBox() : null; } catch (e) { b = null; }
    const up = !!b && b.y < 330; if (up) r.y = b.y + b.h - 44;
    r.k += ((up ? 1 : 0) - r.k) * (1 - Math.exp(-dt * 5)); if (r.k < 0.004) r.k = 0;
    return r.k * r.y;
  }
  /** the tubes trail the head: a soft spring on how fast it moves and how far it leans. Numbers only */
  function wagging(st, model, t, A) {
    const w = st.wag || (st.wag = { x: 0, z: 0, vx: 0, vz: 0, px: model[12], pz: model[9], t }), dt = Math.max(0, Math.min(0.05, t - w.t)); w.t = t;
    if (dt > 0) {
      const s = Math.hypot(model[0], model[1], model[2]) || 1, lim = (v) => Math.max(-0.42, Math.min(0.42, v));
      const mx = lim(-(model[12] - w.px) / s / dt * 0.16 + model[4] / s * -0.35), mz = lim(-(model[9] - w.pz) / dt * 0.05); w.px = model[12]; w.pz = model[9];
      w.vx += ((mx - w.x) * 60 - w.vx * 5) * dt; w.vz += ((mz - w.z) * 60 - w.vz * 5) * dt; w.x = lim(w.x + w.vx * dt); w.z = lim(w.z + w.vz * dt);
    }
    return [w.x, w.z, Math.min(1, 0.25 + 0.75 * (A.bass || 0) + 0.5 * (A.beat || 0)), 1];
  }
  /** a program of a look's own on the shared vertex program: everything the lit surfaces have (skinAt, lipLit, goldLit, the maps) and its own main() */
  const ownFS = (main) => solidFS('body', 4, { bodyMain: main });
  const SRC = { FORM, HEAD, BEND, SOLID_VS, CAB_VS, CAB_FS, solidFS, ownFS };

  function loadPixels(url) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); res({ w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }); } catch (e) { rej(e); } };
      im.onerror = () => rej(new Error('style picture missing: ' + url));
      im.src = url;
    });
  }
  /** the Blender gear as typed arrays: { meta, v16 (Int16 x 8 per point), i32 } */
  function parseGear(meta, buf) {
    const v16 = new Int16Array(buf, 0, meta.points * 8), i32 = new Uint32Array(buf.slice(meta.points * 16, meta.points * 16 + meta.indices * 4));
    return { meta, v16, i32 };
  }
  /** Dec 31: the body: a neck, the slope of the shoulders, collar bones and a chest, as one smooth skin. { v: x y z nx ny nz u v per point, i } (u = round it, v = how far down it) */
  let BODY = null;
  const BODY_K = [[-0.55, 0.53, 0.50, 0.54, 2], [-1.20, 0.58, 0.54, 0.58, 2], [-1.62, 0.61, 0.54, 0.62, 2], [-1.95, 0.72, 0.55, 0.66, 2], [-2.17, 1.02, 0.58, 0.70, 2], [-2.33, 1.45, 0.66, 0.78, 2.1], [-2.48, 1.92, 0.76, 0.86, 2.2], [-2.67, 2.31, 0.86, 0.92, 2.3], [-2.94, 2.60, 0.96, 0.98, 2.4], [-3.32, 2.78, 1.08, 1.04, 2.5], [-3.90, 2.84, 1.16, 1.08, 2.5], [-4.80, 2.78, 1.12, 1.06, 2.5], [-6.2, 2.66, 1.02, 1.0, 2.4], [-8.5, 2.56, 1.0, 1.0, 2.4], [-12.0, 2.5, 1.0, 1.0, 2.4]];
  const bodyAt = (t, c) => { const K = BODY_K, f = Math.min(K.length - 1.0001, t * (K.length - 1)), i = Math.floor(f), k = f - i, g = (j) => K[Math.max(0, Math.min(K.length - 1, j))][c], a = g(i - 1), b = g(i), d = g(i + 1), e = g(i + 2); return 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k); };
  const gauss = (x, s) => Math.exp(-(x * x) / (s * s)), bodyForm = (ax, y) => 0.17 * gauss(y + 3.72, 0.46) * gauss(ax - 0.98, 0.72);      // (the chest)
  /** how far in front the body's skin is at (x, y), or null beside it */
  function skinZ(x, y) {
    let a = 0, b = 1; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (bodyAt(m, 0) > y) a = m; else b = m; }
    const w = bodyAt(a, 1), df = bodyAt(a, 2), n = 2 / bodyAt(a, 4), ax = Math.abs(x); if (ax >= w) return null;
    const ca = Math.sqrt(Math.max(0, 1 - Math.pow(Math.pow(ax / w, 1 / n), 2))); return df * Math.pow(ca, n) + Math.sqrt(ca) * bodyForm(ax, y) - 0.98;
  }
  /** round 6: Quantum Flow's necklace as real things: a chain of links that lies on the skin, a marquise setting, a cut stone. { v: x y z nx ny nz material ao per point, i } */
  let CHAIN = null;
  function chainMesh() {
    if (CHAIN) return CHAIN;
    const V = [], I = [], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], un = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const nrm = (x, y) => { const e = 0.02, z = skinZ(x, y), q = (a, b) => { const w = skinZ(a, b); return w === null ? z : w; }; return un([-(q(x + e, y) - q(x - e, y)) / (2 * e), -(q(x, y + e) - q(x, y - e)) / (2 * e), 1]); };
    /** a tube round a closed line of points: at(k) = [middle, outward], up = across */
    const tube = (N, S, at, up, r, mat, ao) => { const o = V.length / 8; for (let k = 0; k < N; k++) { const [c, out] = at(k / N * 2 * Math.PI); for (let j = 0; j < S; j++) { const a = j / S * 2 * Math.PI, n = add(mul(out, Math.cos(a)), mul(up, Math.sin(a))); V.push(...add(c, mul(n, r)), ...n, mat, ao === undefined ? 1 : ao + (1 - ao) * (0.5 + 0.5 * Math.sin(a))); } }
      for (let k = 0; k < N; k++) for (let j = 0; j < S; j++) { const a = o + k * S + j, b = o + k * S + (j + 1) % S, c = o + ((k + 1) % N) * S + j, d = o + ((k + 1) % N) * S + (j + 1) % S; I.push(a, c, b, b, c, d); } };
    const line = (ax) => -3.07 + 0.96 * Math.pow(ax, 1.35), HALF = 0.058, WID = 0.036, WIRE = 0.0155, STEP = 0.083;
    for (const side of [-1, 1]) {
      const P = []; let x = 0.015, last = null;
      for (let k = 0; k < 400 && x < 1.3; k++) { const y = line(x), z = skinZ(x, y); if (z === null) break; const q = [side * x, y, z]; if (!last || Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) >= STEP) { P.push([q, nrm(side * x, y)]); last = q; } x += 0.004; }
      for (let k = 0; k < 5; k++) { const q = P[P.length - 1][0]; P.push([[q[0] - side * 0.012 * k, q[1] - 0.004 * k, q[2] - STEP], [side * 0.35, 0.93, 0]]); }      // (and on over the shoulder, behind the neck)
      P.forEach(([q, n], k) => { const a = P[Math.max(0, k - 1)][0], b = P[Math.min(P.length - 1, k + 1)][0], T = un([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), B = un(cr(n, T)), Nn = un(cr(T, B)), an = k % 2 ? 0.95 : -0.62, W = un(add(mul(B, Math.cos(an)), mul(Nn, Math.sin(an)))), U = un(cr(T, W)), c = add(q, mul(n, 0.012 + WID * Math.abs(Math.sin(an)) + WIRE));
        tube(14, 6, (f) => { const cs = Math.cos(f), sn = Math.sin(f), sx = Math.sign(cs) * Math.pow(Math.abs(cs), 0.8); return [add(c, add(mul(T, sx * HALF), mul(W, sn * WID))), un(add(mul(T, cs * WID), mul(W, sn * HALF)))]; }, U, WIRE, 6, 0.55); });
    }
    // the setting and the stone: a vesica (two arcs) standing a little off the breast bone
    const PY = -3.42, z0 = skinZ(0, PY) + 0.030, n0 = nrm(0, PY), Y = un([0, n0[2], -n0[1]]), X = [1, 0, 0], O = [0, PY, z0], H = 0.340, vx = (t) => Math.sqrt(Math.max(0, 0.425 * 0.425 - t * t * H * H)) - 0.255;
    const mq = (f, k = 1) => { const t = Math.sin(f), w = Math.max(0, vx(t)) * Math.sign(Math.cos(f) || 1); return [w * k, t * H * k]; };
    const place = (p, z) => add(add(add(O, mul(X, p[0])), mul(Y, p[1])), mul(n0, z));
    const out2 = (f) => { const p = mq(f), t = Math.sin(f); return Math.abs(t) > 0.985 ? un(mul(Y, t)) : un(add(mul(X, p[0] + 0.255 * Math.sign(Math.cos(f) || 1)), mul(Y, p[1]))); };
    for (const [k, z, r] of [[1.10, 0.010, 0.036], [0.985, 0.040, 0.020]]) tube(48, 8, (f) => [place(mq(f, k), z), out2(f)], n0, r, 6, 0.45);
    for (let k = 0; k < 16; k++) { const f = k / 16 * 2 * Math.PI, p = add(place(mq(f, 1.10), 0.046), [0, 0, 0]); tube(6, 5, (g) => [add(p, add(mul(X, Math.cos(g) * 0.007), mul(Y, Math.sin(g) * 0.007))), add(mul(X, Math.cos(g)), mul(Y, Math.sin(g)))], n0, 0.012, 6, 0.7); }      // (small beads round the setting)
    tube(16, 7, (g) => [add(place([0, H * 1.10 + 0.030], 0.030), add(mul(n0, Math.cos(g) * 0.034), mul(Y, Math.sin(g) * 0.046))), add(mul(n0, Math.cos(g)), mul(Y, Math.sin(g)))], X, 0.014, 6, 0.7);      // (the ring it hangs from)
    const face = (a, b, c) => { let n = un(cr([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])); if (n[0] * n0[0] + n[1] * n0[1] + n[2] * n0[2] < 0) n = mul(n, -1); const o = V.length / 8; for (const p of [a, b, c]) V.push(...p, ...n, 7, 1); I.push(o, o + 1, o + 2); };
    const NF = 16, R1 = [], R2 = [], R3 = []; for (let k = 0; k < NF; k++) { const f = (k + 0.5) / NF * 2 * Math.PI, g = k / NF * 2 * Math.PI; R1.push(place(mq(f, 0.97), 0.036)); R2.push(place(mq(g, 0.74), 0.082)); R3.push(place(mq(f, 0.50), 0.108)); }
    const C3 = place([0, 0], 0.110); for (let k = 0; k < NF; k++) { const m = (k + 1) % NF, l = (k + NF - 1) % NF; face(R1[l], R1[k], R2[k]); face(R2[k], R1[k], R2[m]); face(R2[k], R2[m], R3[k]); face(R2[k], R3[k], R3[l]); face(R3[k], R3[m], C3); }
    return (CHAIN = { v: new Float32Array(V), i: new Uint32Array(I) });
  }
  /** round 6: the inside of the mouth of a lit head: columns from the upper lip to the lower one, hollow in the middle. 7 numbers a point: x y z, across (-1..1), how far below the upper lip, the opening here, 0. Answers how many points */
  function mouthMesh(ring, out) {
    const P = (k) => [ring[k * 3], ring[k * 3 + 1], ring[k * 3 + 2]], cx = (ring[0] + ring[30]) / 2, hw = Math.max(0.05, Math.abs(ring[30] - ring[0]) / 2); let o = 0;
    const pt = (c, r) => { const a = P(c), b = P((20 - c) % 20), v = r / 3, gap = Math.max(0, Math.hypot(a[0] - b[0], a[1] - b[1])), x = a[0] + (b[0] - a[0]) * v; return [x, a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v - 0.012 - (r === 1 || r === 2 ? 0.10 * Math.min(1, gap / 0.12) : 0), (x - cx) / hw, gap * v, gap, hw]; };
    for (let c = 0; c < 10; c++) for (let r = 0; r < 3; r++) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { out.set(pt(c + i, r + j), o * 7); o++; }
    return o;
  }
  function bodyMesh(rings = 56, sides = 64) {
    if (BODY) return BODY;
    const at = bodyAt, v = new Float32Array((rings + 1) * (sides + 1) * 8), ix = new Uint32Array(rings * sides * 6); let run = 0, pw = 0, py = BODY_K[0][0];
    for (let r = 0; r <= rings; r++) {
      const t = r / rings, y = at(t, 0), w = at(t, 1), df = at(t, 2), db = at(t, 3), n = 2 / at(t, 4); if (r) run += Math.hypot(w - pw, y - py); pw = w; py = y;
      for (let s = 0; s <= sides; s++) {
        const a = s / sides * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), x = w * Math.sign(sa) * Math.pow(Math.abs(sa), n), front = Math.max(0, ca), ax = Math.abs(x);
        let z = (ca >= 0 ? df : -db) * Math.pow(Math.abs(ca), n);
        z += Math.sqrt(front) * bodyForm(ax, y);      // (its small forms are drawn by the shader: relief)
        const o = (r * (sides + 1) + s) * 8; v[o] = x; v[o + 1] = y; v[o + 2] = z - 0.98; v[o + 6] = s / sides; v[o + 7] = run;
      }
    }
    let q = 0; for (let r = 0; r < rings; r++) for (let s = 0; s < sides; s++) { const a = r * (sides + 1) + s, b = a + sides + 1; ix[q++] = a; ix[q++] = b; ix[q++] = a + 1; ix[q++] = a + 1; ix[q++] = b; ix[q++] = b + 1; }
    for (let k = 0; k < ix.length; k += 3) {
      const a = ix[k] * 8, b = ix[k + 1] * 8, c = ix[k + 2] * 8, x = v[a], y = v[a + 1], z = v[a + 2], ex = v[b] - x, ey = v[b + 1] - y, ez = v[b + 2] - z, fx = v[c] - x, fy = v[c + 1] - y, fz = v[c + 2] - z;
      const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; v[a + 3] += nx; v[a + 4] += ny; v[a + 5] += nz; v[b + 3] += nx; v[b + 4] += ny; v[b + 5] += nz; v[c + 3] += nx; v[c + 4] += ny; v[c + 5] += nz;
    }
    for (let r = 0; r <= rings; r++) { const a = r * (sides + 1) * 8, b = a + sides * 8; for (let j = 3; j < 6; j++) v[a + j] = v[b + j] = v[a + j] + v[b + j]; }
    for (let o = 0; o < v.length; o += 8) { const l = Math.hypot(v[o + 3], v[o + 4], v[o + 5]) || 1; v[o + 3] /= l; v[o + 4] /= l; v[o + 5] /= l; }
    return (BODY = { v, i: ix });
  }
  /** Dec 31: the opening of a lit eye: his 16 lid points (one lid from corner 0 to corner 8, then the other lid back) as a smooth
   *  32-point line with sharp corners. Shut (0..1): both lids meet on one curve, a pen stroke wide in the middle, none at the corners */
  const shutK = (open) => 1 - sstep(0.16, 0.34, open);      // (a tracked blink stops a little before nothing: that is shut too)
  function lidLine(p, shut = 0) {
    const out = [];
    for (let k = 0; k < 16; k++) { const a = p[k], b = p[(k + 1) % 16], z = p[(k + 15) % 16], c = p[(k + 2) % 16], c0 = k % 8 === 0, c1 = (k + 1) % 8 === 0;
      out.push(a.slice(), a.map((v, i) => { const l = c0 ? 2 * v - b[i] : z[i], r = c1 ? 2 * b[i] - v : c[i]; return (9 * (v + b[i]) - l - r) / 16; })); }
    if (shut > 0) {
      const y = out.map((q) => q[1]), up = out[8][1] > out[24][1] ? 1 : -1;
      for (let k = 0; k < 32; k++) { const mid = (y[k] + y[(32 - k) % 32]) / 2, w = 0.011 * Math.sin((k % 16) / 16 * Math.PI) * (k < 16 ? up : -up); out[k][1] = y[k] + (mid + w - y[k]) * shut; }
    }
    return out;
  }
  /** round 6: a rope without kinks: the drawn points of one cable (x y z 0 each, from o) eased over their neighbours, its socket and first point kept */
  function smoothRope(a, o, n, tmp, times = 4) {
    for (let q = 0; q < times; q++) {
      for (let i = 1; i < n; i++) for (let k = 0; k < 3; k++) { const p = o + i * 4 + k, l = a[p - 4], m = a[p], r = i < n - 1 ? a[p + 4] : 2 * m - l; tmp[i * 3 + k] = i < 2 ? m : m + (0.25 * l - 0.5 * m + 0.25 * r) * 1.0; }
      for (let i = 1; i < n; i++) for (let k = 0; k < 3; k++) a[o + i * 4 + k] = tmp[i * 3 + k];
    }
  }
  /** round 14: the tracking shuts a lid between one camera picture and the next; the drawn lid needs about two pictures of the screen for it (28 ms: not seen as a delay), so a blink has an in-between */
  const lidStep = (dt) => 1 - Math.exp(-Math.max(0, dt) / 0.028);
  function lidEase(st, i, open, dt) { const o = st.lidO || (st.lidO = [open, open]); return (o[i] += (open - o[i]) * lidStep(dt)); }
  /** round 14: the opening and the lids round it as one mesh. q: the 32 points of the lid line (0 outer corner, 1..15 one lid, 16 inner corner, 17..31 the other lid back), ball: [x, y, z, r],
   *  skinZ(k, x, y): how deep his skin lies there. Written to out from o, 8 numbers a point: x y z, v or u | along -1 outer .. 1 inner, side, to the upper lid, to the lower lid.
   *  First the opening (17 columns from corner to corner, EYE_R rows from the lower lid to the upper one: a strip, so a shut eye is a thin line and never a filled bow), then the lids (32 round, LID_R rows out) */
  const BALL_R = 0.36, IRIS_R = 0.132, EYE_R = 6, LID_R = 4, EYE_NV = 17 * EYE_R + 32 * LID_R, EYE_NI = 16 * (EYE_R - 1) * 6, LID_NI = 32 * (LID_R - 1) * 6;
  function eyeMesh(q, ball, skinZ, out, o, far = 0) {      // far: 0..1, the head is turned well away from this eye: the ball sinks back behind the outer edge of the socket
    const upK = q[24][1] >= q[8][1] ? 1 : -1, xo = q[0][0], xi = q[16][0], along = (x) => Math.max(-1, Math.min(1, 2 * (x - xo) / ((xi - xo) || 1e-6) - 1)); let w = o;
    for (let r = 0; r < EYE_R; r++) for (let k = 0; k <= 16; k++) {
      const A = q[k], B = q[(32 - k) % 32], l = upK > 0 ? A : B, u = upK > 0 ? B : A, v = r / (EYE_R - 1), H = Math.max(0, u[1] - l[1]), x = l[0] + (u[0] - l[0]) * v, y = l[1] + (u[1] - l[1]) * v, z = l[2] + (u[2] - l[2]) * v;
      const dx = x - ball[0], dy = y - ball[1], zb = ball[2] + Math.sqrt(Math.max(0, ball[3] * ball[3] - dx * dx - dy * dy)), m = Math.sin(Math.PI * v) * Math.min(1, H / 0.10) * (1 - 0.75 * far);      // (the middle of it stands out as far as the ball does)
      out[w++] = x; out[w++] = y; out[w++] = z + (zb - z) * m; out[w++] = v; out[w++] = along(x); out[w++] = 0; out[w++] = H * (1 - v); out[w++] = H * v;
    }
    for (let r = 0; r < LID_R; r++) for (let k = 0; k < 32; k++) {
      const p = q[k], a = q[(k + 31) % 32], b = q[(k + 1) % 32], side = (k < 16 ? -1 : 1) * upK * Math.pow(Math.abs(Math.sin(k / 16 * Math.PI)), 0.6), u = r / (LID_R - 1);
      let nx = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nx, ny) || 1; if (k % 16 === 0 ? nx * (p[0] - q[k ? 0 : 16][0]) < 0 : ny * side < 0) { nx = -nx; ny = -ny; }
      const wd = (side > 0 ? 0.080 : 0.058) * (0.55 + 0.45 * Math.abs(side)) * u, x = p[0] + nx / l * wd, y = p[1] + ny / l * wd;
      out[w++] = x; out[w++] = y; out[w++] = r ? skinZ(k, x, y) : p[2]; out[w++] = u; out[w++] = along(p[0]); out[w++] = side; out[w++] = 0; out[w++] = 0;
    }
    return w;
  }
  function eyeIndex() {
    const I = []; for (let e = 0; e < 2; e++) { const o = e * EYE_NV, L = o + 17 * EYE_R;
      for (let r = 0; r < EYE_R - 1; r++) for (let k = 0; k < 16; k++) { const a = o + r * 17 + k; I.push(a, a + 1, a + 18, a, a + 18, a + 17); }
      for (let r = 0; r < LID_R - 1; r++) for (let k = 0; k < 32; k++) { const a = L + r * 32 + k, b = L + r * 32 + (k + 1) % 32; I.push(a, b, b + 32, a, b + 32, a + 32); } }
    return new Uint16Array(I);
  }
  /** round 14, a smile: his tracked mouth gets wide but its corners hardly rise and his cheeks stay flat (the tracker's mesh is shy there). This adds what a smile does, from the same two smile values
   *  the tracking already gives, so nothing happens without one: corners up and out, the middle of the upper lip down, cheeks bunched up under the eyes, the brow off the eyes.
   *  smileAt(u, v, brow): where on the face map; returns per side (0 = the picture's left, 1 = its right) [dx, dy, dz, nx, ny] for a full smile. Head space, eye distance 1; 1 of the map = 3.3 */
  function smileAt(u, v, brow, side, o) {
    const sg = side ? 1 : -1, fx = (u - 0.5) * sg, G2 = (a, b, sa, sb) => { const p = (fx - a) / sa, q = (v - b) / sb; return Math.exp(-p * p - q * q); };
    const c = G2(0.125, 0.690, 0.062, 0.042), m = G2(0, 0.668, 0.060, 0.030) * 0.5, k = G2(0.195, 0.535, 0.075, 0.060), bi = G2(0.055, 0.285, 0.060, 0.042) * brow, bo = G2(0.185, 0.262, 0.090, 0.040) * brow;
    o[0] = sg * (0.035 * c + 0.012 * k); o[1] = 0.115 * c - 0.040 * m * 2 + 0.055 * k + 0.085 * bi + 0.035 * bo; o[2] = -0.030 * c + 0.080 * k + 0.010 * bi;
    const h = 0.080 * k * 2 / 3.3; o[3] = sg * h * k * (fx - 0.195) / (0.075 * 0.075); o[4] = -h * k * (v - 0.535) / (0.060 * 0.060) + 0.10 * bi; return o;
  }
  /** round 14, the head from the side: the tracker's mesh runs from cheek to ear as one smooth egg. A sculpted head has a cheek bone from under the eye to the ear, a hollow below it, a jaw with a corner and
   *  a plane under it. BONE: where on the face map (distance from the middle, down), how wide each way, how far out (+) or in (-) along the skin, how far down. It never changes, so it is worked out once for a mesh */
  const BONE = [[0.318, 0.400, 0.052, 0.090, 0.062, 0], [0.285, 0.485, 0.105, 0.052, 0.020, 0], [0.400, 0.475, 0.085, 0.056, 0.010, 0], [0.315, 0.625, 0.090, 0.090, -0.012, 0], [0.415, 0.745, 0.060, 0.050, 0.014, 0], [0.280, 0.840, 0.110, 0.040, 0.016, -0.022]], BONE_N = 1.0;
  function boneAt(u, v, side, o) {
    const sg = side ? 1 : -1, fx = (u - 0.5) * sg, th = Math.max(0, Math.min(1, fx / 0.45)) * 1.45, s = Math.sin(th), c = Math.cos(th); let h = 0, hu = 0, hv = 0, dy = 0, dz = 0;
    if (fx > 0) for (const [a, b, sa, sb, k, d] of BONE) { const p = (fx - a) / sa, q = (v - b) / sb, g = Math.exp(-p * p - q * q); h += k * g; dy += d * g; hu -= 2 * k * g * p / sa; hv -= 2 * k * g * q / sb; }
    if (fx > 0) { const g = Math.exp(-(((fx - 0.475) / 0.070) ** 2) - ((v - 0.612) / 0.092) ** 2), k = Math.exp(-(((fx - 0.340) / 0.085) ** 2) - ((v - 0.830) / 0.072) ** 2); dy += 0.048 * k; dz = 0.072 * g + 0.042 * k; }      // (round 18: his jaw has a corner. The line from the ear down to it comes forward, the line from it to the chin comes up; the corner itself stays)
    hu /= 3.8; hv /= 3.3; o[0] = sg * s * h; o[1] = dy; o[2] = c * h + dz; o[3] = -sg * c * hu * BONE_N; o[4] = hv * BONE_N; o[5] = s * hu * BONE_N; return o;
  }
  function boneField(uv, n) { const id = [], d = [], o = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { boneAt(uv[i * 2], uv[i * 2 + 1], uv[i * 2] > 0.5 ? 1 : 0, o); if (Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) > 0.0012) { id.push(i); d.push(...o); } } return { id: new Uint32Array(id), d: new Float32Array(d) }; }
  function boneMove(F, pos, nrm) { const { id, d } = F; for (let j = 0; j < id.length; j++) { const i = id[j] * 3, e = j * 6; for (let c = 0; c < 3; c++) { pos[i + c] += d[e + c]; nrm[i + c] += d[e + 3 + c]; } } }
  /** the points a smile moves, once for a mesh: for each side { id, d: 5 numbers a point } */
  function smileField(uv, n, brow) {
    return [0, 1].map((side) => { const id = [], d = [], o = [0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { smileAt(uv[i * 2], uv[i * 2 + 1], brow, side, o); if (Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) > 0.0012) { id.push(i); d.push(o[0], o[1], o[2], o[3], o[4]); } } return { id: new Uint32Array(id), d: new Float32Array(d) }; });
  }
  /** round 17: a look with a heavy brow (Matrix Link) lifts it a little while he talks: the brow part of the smile alone. Not when he frowns */
  function browField(uv, n, k) { const f = (s) => { const id = [], d = [], a = [0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { smileAt(uv[i * 2], uv[i * 2 + 1], k, s, a); smileAt(uv[i * 2], uv[i * 2 + 1], 0, s, b); if (Math.abs(a[1] - b[1]) > 0.0012) { id.push(i); d.push(0, a[1] - b[1], a[2] - b[2], 0, a[4] - b[4]); } } return { id: new Uint32Array(id), d: new Float32Array(d) }; }; return [f(0), f(1)]; }
  /** round 18: the underside of the jaw: from the line of the jaw (ear, chin, ear) in to a point in front of the neck. Without it one looked past the jaw into an empty head. Its points follow his face */
  const JAW = [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234], JAW_T = [0, 0.10, 0.34, 0.66, 1];
  function jawIndex() { const n = JAW.length, ix = []; for (let r = 0; r < JAW_T.length - 1; r++) for (let i = 0; i < n - 1; i++) { const a = r * n + i, b = a + n; ix.push(a, b, a + 1, a + 1, b, b + 1); } return new Uint16Array(ix); }
  function jawFloor(pos, out) {
    const n = JAW.length, C = [0, -0.98, -0.72]; for (let r = 0; r < JAW_T.length; r++) { const t = JAW_T[r], ty = t * t * (3 - 2 * t); for (let i = 0; i < n; i++) { const a = JAW[i] * 3, o = (r * n + i) * 6; out[o] = pos[a] + (C[0] - pos[a]) * t; out[o + 1] = pos[a + 1] + (C[1] - pos[a + 1]) * ty; out[o + 2] = pos[a + 2] + (C[2] - pos[a + 2]) * t; } }
    for (let r = 0; r < JAW_T.length; r++) for (let i = 0; i < n; i++) {
      const o = (r * n + i) * 6, i0 = (r * n + Math.max(0, i - 1)) * 6, i1 = (r * n + Math.min(n - 1, i + 1)) * 6, r0 = (Math.max(0, r - 1) * n + i) * 6, r1 = (Math.min(JAW_T.length - 1, r + 1) * n + i) * 6;
      const ax = out[i1] - out[i0], ay = out[i1 + 1] - out[i0 + 1], az = out[i1 + 2] - out[i0 + 2], bx = out[r1] - out[r0], by = out[r1 + 1] - out[r0 + 1], bz = out[r1 + 2] - out[r0 + 2];
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = (Math.hypot(x, y, z) || 1) * (y > 0 ? -1 : 1); out[o + 3] = x / l; out[o + 4] = y / l; out[o + 5] = z / l;
    }
    return out;
  }
  function smileMove(F, k, pos, nrm) {
    for (let s = 0; s < 2; s++) { const { id, d } = F[s], q = k[s]; if (q < 0.004) continue; for (let j = 0; j < id.length; j++) { const i = id[j] * 3, e = j * 5; pos[i] += d[e] * q; pos[i + 1] += d[e + 1] * q; pos[i + 2] += d[e + 2] * q; if (nrm) { nrm[i] += d[e + 3] * q; nrm[i + 1] += d[e + 4] * q; } } }
  }
  /** the lift of a raised brow: the whole arch goes up, its highest part most. (The inner end alone going up is a worried face.) The eye and the forehead's top stay */
  function raiseAt(u, v, side) { const fx = (u - 0.5) * (side ? 1 : -1), g = (a, b, sa, sb) => { const p = (fx - a) / sa, q = (v - b) / sb; return Math.exp(-p * p - q * q); }; return 0.040 * g(0.070, 0.280, 0.050, 0.040) + 0.075 * g(0.180, 0.262, 0.080, 0.042); }
  function raiseField(uv, n, k) { return [0, 1].map((s) => { const id = [], d = []; for (let i = 0; i < n; i++) { const h = k * raiseAt(uv[i * 2], uv[i * 2 + 1], s); if (h > 0.0012) { id.push(i); d.push(0, h, 0.10 * h, 0, 0); } } return { id: new Uint32Array(id), d: new Float32Array(d) }; }); }
  /** how far each brow is raised, 0..1 [the picture's left, right], from what the face sends: [browInnerUp, browOuterUpRight, browOuterUpLeft]. A resting face gives 0 */
  function browRaise(b) { return [1, 2].map((i) => sstep(0.14, 0.55, Math.max(b[0], b[i]))); }
  /** wide eyes stay eyes: how much of a wide opening (h: its height) is drawn */
  const calmK = (h) => h > 0.165 ? (0.165 + (h - 0.165) * 0.16) / h : 1;
  /** how far his own upper lid comes down to the drawn one: [how far, the eye's middle, its top, which side] */
  function lidDrop(co, ring, look) {
    let cx = 0, cy = 0, y0 = 9, y1 = -9; for (const v of ring) { const y = co[v * 3 + 1]; cx += co[v * 3] / ring.length; cy += y / ring.length; y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const top = cy + (y1 - cy) * (look.eyeY || 1.70) * calmK(y1 - y0) * (look.lidTop || 1); return [Math.min(0.12, Math.max(0, y1 - top + 0.022)) * sstep(0.10, 0.16, y1 - y0), cy, y1, Math.sign(cx)];
  }
  /** round 10: no cable ends in mid-air. The ropes hang between his head and somewhere out of the picture: where cable c leaves is fixed by how it hangs when he looks
   *  straight ahead (so a turned head does not pull the ends in), pushed out past the edge; the rope is led there, more and more toward its end. a: the drawn points (n of 4 numbers from o),
   *  ext: this cable's own memory { d: [x, y, z], on }, tip: its end when he looks straight ahead, dir: [x, y] the way it hangs, vp: the view, k: 0..1 how much */
  function leadOut(a, o, n, ext, tip, dir, vp, k) {
    const at = (x, y, z) => { const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; return w > 1e-4 ? [(vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w, (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w] : null; }, OUT = 1.22;
    // (round 11: each cable leaves by ONE side of the picture, the one it runs toward; it changes that side only when its way is clearly another. A nearest side, chosen anew each time, jumped when he moved, and for some pictures the end hung free)
    const p = at(tip[0], tip[1], tip[2]), e = 0.05, q = p && at(tip[0] + dir[0] * e, tip[1] + dir[1] * e, tip[2]); let add = ext.k || 0;
    if (q) {
      const v = [(q[0] - p[0]) / e, (q[1] - p[1]) / e], big = Math.abs(v[0]) > Math.abs(v[1]) ? 0 : 1; if (ext.ax === undefined || (big !== ext.ax && Math.abs(v[big]) > 1.3 * Math.abs(v[ext.ax]))) ext.ax = big;
      const w = v[ext.ax]; if (Math.abs(w) > 1e-4) add = Math.min(60, Math.max(0, ((w > 0 ? OUT : -OUT) - p[ext.ax]) / w));
    }
    ext.k = add;
    const b = o + (n - 1) * 4, dx = tip[0] + dir[0] * ext.k - a[b], dy = tip[1] + dir[1] * ext.k - a[b + 1], dz = tip[2] - a[b + 2];
    for (let i = 2; i < n; i++) { const u = (i - 1) / (n - 2), w = u * u * (3 - 2 * u) * k; a[o + i * 4] += dx * w; a[o + i * 4 + 1] += dy * w; a[o + i * 4 + 2] += dz * w; }
  }
  const mulberry = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  function createCables(G, { base = HERE, assets: given = null } = {}) {
    const gl = G.gl, M4 = root.VTMaskGL.M4;
    const st = { hy: -1, flowT: 0, flare: 0, flares: FLARES, pulseAt: 0, nDrip: 0, dripAcc: 0, litN: 0, want: 'classic', look: 'quantum', k: 0, need: 0, e: 0, ready: false, failed: '', loading: null, core: null, set: null, lastT: null, dt: 1 / 30, iris: [null, null], gemK: 0, surge: 0, taps: 0, seen: {}, hype: -1, fxNow: null, v8u: null };
    let assets = given, prog = null, rig = null, gpu = null;
    st.next = null; st.hot = {};      // (next: the cable look that comes when the one on has gone; hot: the looks with hooks.warm made ready)
    // (review I-1: a look's hook is called in a try. One that throws is switched off for the session, said once, and the shared
    //  part is drawn instead (the shared gear, the shared cable glass, no glow of its own): a look's bug never freezes the Mask)
    const HK_OFF = st.hkOff = {}, HK_FAIL = {};
    function guard(name, part, fn) {
      const key = name + '.' + part; if (HK_OFF[key]) return undefined;
      try { return fn(); } catch (e) { HK_OFF[key] = true; if (typeof console !== 'undefined' && console.warn) console.warn('cable look ' + key + ' failed: switched off, the shared part is drawn instead (' + String(e && e.message ? e.message : e).slice(0, 200) + ')'); return HK_FAIL; }
    }
    const kickU = new Float32Array(16), IMP0 = new Float32Array(40), IMPC0 = new Float32Array(30);
    const eyeData = new Float32Array(2 * 16 * 3 * 4), ballData = new Float32Array(2 * EYE_NV * 8), mouthData = new Float32Array(20 * 3 * 5), mouthIn = new Float32Array(180 * 7), smoothN = new Float32Array(16 * 3), glowData = new Float32Array(360 * 8), drips = new Float32Array(200 * 8);
    const rnd = mulberry(0xcab1e5), EXT = [];

    function load() {
      if (assets) { if (!st.ready) build(); return st.loading || (st.loading = Promise.resolve()); }
      if (st.loading) return st.loading;
      st.loading = Promise.all([loadPixels(base + 'core-form.png'), loadPixels(base + 'core-lines.png'), loadPixels(base + 'cables-face-normal.png').catch(() => null), fetch(base + 'cables-gear.json').then((r) => { if (!r.ok) throw new Error('cables-gear.json ' + r.status); return r.json(); }), fetch(base + 'cables-gear.bin').then((r) => { if (!r.ok) throw new Error('cables-gear.bin ' + r.status); return r.arrayBuffer(); })])
        .then(([form, lines, normal, meta, buf]) => { assets = { form, lines, normal, gear: parseGear(meta, buf) }; build(); }, (e) => { st.failed = String(e && e.message ? e.message : e); });
      return st.loading;
    }
    function programs() {
      if (prog) return prog;
      prog = { solid: G.program(SOLID_VS, solidFS('plain')), pt: G.program(PT_VS, PT_FS), cab: G.program(CAB_VS, CAB_FS), eye: G.program(EYE_VS, EYE_FS), glow: G.program(GLOW_VS, GLOW_FS) };
      return prog;
    }
    /** the solid parts of a look with sculpt, each its own small program (null for a look without it) */
    const PARTS = {}, EARLY = {}, TEXT = {}, KP = gl.getExtension ? gl.getExtension('KHR_parallel_shader_compile') : null, MK = root.VTMaskGL.create;
    const partKey = (name) => { const SC = LOOKS[name] && LOOKS[name].sculpt; return SC ? SC.body || 2 : 0; }, partList = (k) => [['face', k], ['body', k], ['skull', 0], ['gear', 0], ['mouth', 0], ['eye', 0]], vsOf = (n) => (n === 'eye' ? BALL_VS : SOLID_VS);
    const ownOf = (lk) => { const L = lk > 3 && Object.values(LOOKS).find((q) => q.sculpt && q.sculpt.body === lk); return L ? L.sculpt.own : undefined; };
    const text = (n, lk) => TEXT[n + lk] || (TEXT[n + lk] = n === 'eye' ? BALL_FS : solidFS(n, lk, ownOf(lk))), whole = (k) => (PARTS[k] = Object.fromEntries(partList(k).map(([n, lk]) => [n, PARTS[n + lk]])));
    /** a program that was started early becomes one of G's (it waits here if it is not finished); a refused one is made again the plain way, which says why */
    function adopt(p, f, vs = SOLID_VS) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return G.program(vs, f);
      const was = MK.ready; MK.ready = (g, v, t) => (g === gl && v === vs && t === f ? p : was ? was(g, v, t) : null);
      try { return G.program(vs, f); } finally { MK.ready = was; }
    }
    function parts(name) {
      const k = partKey(name); if (!k) return null;
      if (PARTS[k]) return PARTS[k];
      for (const [n, lk] of partList(k)) { const q = n + lk; if (!PARTS[q]) PARTS[q] = EARLY[q] ? adopt(EARLY[q], text(n, lk), vsOf(n)) : G.program(vsOf(n), text(n, lk)); }
      return whole(k);
    }
    /** are they finished? The first call starts them all, side by side, while the picture goes on; nobody stands still for them.
     *  (Prepared before the show by js/host28/mask-ready.js: taken from there. A card that cannot do this: made at once, as ever) */
    function partsReady(name) {
      const k = partKey(name); if (!k || PARTS[k]) return true;
      try {
        if (!KP) { parts(name); return true; }
        let all = true;
        for (const [n, lk] of partList(k)) {
          const q = n + lk, f = text(n, lk), vs = vsOf(n); if (PARTS[q]) continue;
          if (!EARLY[q]) {
            if (MK.busy && MK.busy(gl, vs, f)) { all = false; continue; }
            EARLY[q] = MK.ready ? MK.ready(gl, vs, f) : null;
            if (!EARLY[q]) { const p = EARLY[q] = gl.createProgram(); for (const [type, t] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(type); gl.shaderSource(x, t); gl.compileShader(x); gl.attachShader(p, x); } gl.linkProgram(p); all = false; continue; }
          }
          if (!gl.getProgramParameter(EARLY[q], KP.COMPLETION_STATUS_KHR)) { all = false; continue; }
          PARTS[q] = adopt(EARLY[q], f, vs);
        }
        if (all) whole(k);
        return all;
      } catch (e) { st.failed = String(e && e.message ? e.message : e); return false; }
    }
    const pixTex = (img) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, img.w, img.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(img.d.buffer, img.d.byteOffset, img.d.byteLength)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    /** round 10: the map sets of the skin and the lips (height as a normal; occlusion, roughness and tone in one picture). Asked for when a look with sculpt is picked; it shows without them and
     *  they fade in (uMap). A look may bring its own: sculpt.maps = { skinN, skinO, lipN, lipO }, file names beside the others or whole addresses */
    const MAPS = { asked: null, key: '', tex: null, k: 0 }, flatMap = { w: 1, h: 1, d: new Uint8Array([128, 128, 128, 255]) };
    const mapTex = (img, wrap) => { const t = pixTex(img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (wrap) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); } return t; };
    function needMaps(name) {
      const SC = LOOKS[name] && LOOKS[name].sculpt; if (!SC) return;
      const F = { skinN: 'cables-skin-normal.webp', skinO: 'cables-skin-orm.webp', lipN: 'cables-lip-normal.webp', lipO: 'cables-lip-orm.webp', ...(SC.maps || {}) }, N4 = ['skinN', 'skinO', 'lipN', 'lipO'], key = N4.map((n) => F[n]).join('|');
      if (MAPS.key === key) return; MAPS.key = key;
      const mine = given && given.maps ? Promise.resolve(N4.map((n) => given.maps[n])) : typeof Image === 'undefined' ? null : Promise.all(N4.map((n) => loadPixels(/^[a-z]+:|^\//i.test(F[n]) ? F[n] : base + F[n])));
      MAPS.asked = mine && mine.then((m) => { if (MAPS.key !== key) return; const old = MAPS.tex; MAPS.tex = m.map((q, i) => mapTex(q, i < 2)); if (old) for (const t of old) gl.deleteTexture(t); else MAPS.k = 0; }).catch((e) => { if (typeof console !== 'undefined' && console.warn) console.warn('skin maps: ' + String(e && e.message ? e.message : e).slice(0, 200) + ' (the plain skin stays)'); });
    }
    const elem = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };

    /** everything that is made once (the gear, the cables' tubes, the cranium, the bokeh) */
    function buildStatic() {
      if (gpu) return gpu;
      const P = programs(), gear = assets.gear, n = gear.meta.points, gv = new Float32Array(n * 8);
      for (let i = 0; i < n; i++) { const o = i * 8; gv[o] = gear.v16[o] / gear.meta.posScale; gv[o + 1] = gear.v16[o + 1] / gear.meta.posScale; gv[o + 2] = gear.v16[o + 2] / gear.meta.posScale; gv[o + 3] = gear.v16[o + 3] / 32767; gv[o + 4] = gear.v16[o + 4] / 32767; gv[o + 5] = gear.v16[o + 5] / 32767; gv[o + 6] = gear.v16[o + 7]; gv[o + 7] = gear.v16[o + 6] / 32767; }
      const gearVao = gl.createVertexArray(); gl.bindVertexArray(gearVao);
      const gb = G.buffer(gv); G.attrib(P.solid, 'aPos', gb, 3, { stride: 32, offset: 0 }); G.attrib(P.solid, 'aNrm', gb, 3, { stride: 32, offset: 12 }); G.attrib(P.solid, 'aMat', gb, 2, { stride: 32, offset: 24 });
      elem(gear.i32);
      // the cranium (a ball in head space, a little inside the specks)
      const sv = [], si = [], S1 = 32, S2 = 20, k = 0.975;
      for (let j = 0; j <= S2; j++) for (let i = 0; i <= S1; i++) { const a = j / S2 * Math.PI, b = i / S1 * 2 * Math.PI, d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; const nn = [d[0] / SKULL.r[0], d[1] / SKULL.r[1], d[2] / SKULL.r[2]], l = Math.hypot(nn[0], nn[1], nn[2]); sv.push(SKULL.c[0] + d[0] * SKULL.r[0] * k, SKULL.c[1] + d[1] * SKULL.r[1] * k, SKULL.c[2] + d[2] * SKULL.r[2] * k, nn[0] / l, nn[1] / l, nn[2] / l); }
      for (let j = 0; j < S2; j++) for (let i = 0; i < S1; i++) { const a = j * (S1 + 1) + i, b = a + S1 + 1; si.push(a, a + 1, b, b, a + 1, b + 1); }
      const jawData = new Float32Array(JAW.length * JAW_T.length * 6), jawIx = jawIndex(), jawVao = gl.createVertexArray(); gl.bindVertexArray(jawVao); const jawBuf = G.buffer(jawData, true); G.attrib(P.solid, 'aPos', jawBuf, 3, { stride: 24, offset: 0 }); G.attrib(P.solid, 'aNrm', jawBuf, 3, { stride: 24, offset: 12 }); elem(jawIx);
      const skullVao = gl.createVertexArray(); gl.bindVertexArray(skullVao);
      const sb = G.buffer(new Float32Array(sv)); G.attrib(P.solid, 'aPos', sb, 3, { stride: 24, offset: 0 }); G.attrib(P.solid, 'aNrm', sb, 3, { stride: 24, offset: 12 }); elem(new Uint16Array(si));
      // the cables: one tube mesh, every point knows its cable, how far along it is and where round it
      const C = rig.count, cv = new Float32Array(C * (SEG + 1) * SIDES * 3), ci = new Uint32Array(C * SEG * SIDES * 6); let q = 0, w = 0;
      for (let c = 0; c < C; c++) {
        const b0 = c * (SEG + 1) * SIDES;
        for (let s = 0; s <= SEG; s++) for (let a = 0; a < SIDES; a++) { cv[q++] = c; cv[q++] = Math.pow(s / SEG, 1.0); cv[q++] = a / SIDES; }
        for (let s = 0; s < SEG; s++) for (let a = 0; a < SIDES; a++) { const a1 = (a + 1) % SIDES, i0 = b0 + s * SIDES + a, i1 = b0 + s * SIDES + a1, j0 = i0 + SIDES, j1 = i1 + SIDES; ci[w++] = i0; ci[w++] = j0; ci[w++] = i1; ci[w++] = i1; ci[w++] = j0; ci[w++] = j1; }
      }
      const cabVao = gl.createVertexArray(); gl.bindVertexArray(cabVao); G.attrib(P.cab, 'aCab', G.buffer(cv), 3); elem(ci);
      const mouthBuf = G.buffer(mouthData, true), mouthVao = gl.createVertexArray(); gl.bindVertexArray(mouthVao); G.attrib(P.solid, 'aPos', mouthBuf, 3, { stride: 20, offset: 0 }); G.attrib(P.solid, 'aUv', mouthBuf, 2, { stride: 20, offset: 12 });
      const mouthBuf2 = G.buffer(mouthIn, true), mouthVao2 = gl.createVertexArray(); gl.bindVertexArray(mouthVao2); G.attrib(P.solid, 'aPos', mouthBuf2, 3, { stride: 28, offset: 0 }); G.attrib(P.solid, 'aUv', mouthBuf2, 2, { stride: 28, offset: 12 }); G.attrib(P.solid, 'aMat', mouthBuf2, 2, { stride: 28, offset: 20 });
      const eyeBuf = G.buffer(eyeData, true), eyeVao = gl.createVertexArray(); gl.bindVertexArray(eyeVao); G.attrib(P.eye, 'aEye', eyeBuf, 4);
      const glowBuf = G.buffer(glowData, true), glowVao = gl.createVertexArray(); gl.bindVertexArray(glowVao); G.attrib(P.glow, 'aP', glowBuf, 4, { stride: 32, offset: 0 }); G.attrib(P.glow, 'aC', glowBuf, 4, { stride: 32, offset: 16 });
      // the bokeh behind: droplets out of focus, far away, faint
      const NB = 34, bd = new Float32Array(NB * 8), look = LOOKS[st.look];
      const BS = new Uint8Array(NB), BL = new Float64Array(NB);      // (which of the look's two colours each droplet wears, and how bright: so another look can re-colour them)
      for (let i = 0; i < NB; i++) { const c = (BS[i] = rnd() < 0.5 ? 0 : 1) ? look.b : look.a, l = (BL[i] = 0.014 + 0.040 * rnd() * rnd()); bd.set([(rnd() - 0.5) * 9.5, -0.6 + (rnd() - 0.5) * 13, -3.5 - 5 * rnd(), 0.7 + 1.9 * rnd() * rnd(), c[0] * l, c[1] * l, c[2] * l, 2], i * 8); }
      const bokehVao = gl.createVertexArray(); gl.bindVertexArray(bokehVao); const bb = G.buffer(bd); G.attrib(P.glow, 'aP', bb, 4, { stride: 32, offset: 0 }); G.attrib(P.glow, 'aC', bb, 4, { stride: 32, offset: 16 });
      gl.bindVertexArray(null);
      gpu = { jawVao, jawBuf, jawData, jawN: jawIx.length, gearVao, gearN: gear.i32.length, ranges: gear.meta.ranges, skullVao, skullN: si.length, bodyN: 0, bodyVao: null, cabVao, cabN: ci.length, mouthBuf, mouthVao, mouthBuf2, mouthVao2, chainN: 0, chainVao: null, eyeBuf, eyeVao, glowBuf, glowVao, bokehVao, bokehN: NB, formTex: pixTex(assets.form), lineTex: pixTex(assets.lines), normTex: pixTex(assets.normal || { w: 1, h: 1, d: new Uint8Array([128, 128, 128, 255]) }), detail: assets.normal ? 1 : 0, rigTex: G.dataTex(rig.nodes + 4, rig.count), rigData: new Float32Array((rig.nodes + 4) * rig.count * 4), aUv: P.solid.a('aUv'), aMat: P.solid.a('aMat') };
      gpu.bokeh = { bd, BS, BL, buf: bb, look: st.look };      // (baked with the look shown first; render re-colours them when another look is on)
      return gpu;
    }
    /** the body with shoulders, made when a look with sculpt is picked (never for a look without it) */
    function needBody(name) {
      if (gpu && gpu.bodyN && LOOKS[name] && LOOKS[name].sculpt && LOOKS[name].sculpt.body === 2) needChain();
      if (!gpu || gpu.bodyN || !LOOKS[name] || !LOOKS[name].sculpt) return;
      const P = programs(), bm = bodyMesh(), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const b = G.buffer(bm.v); G.attrib(P.solid, 'aPos', b, 3, { stride: 32, offset: 0 }); G.attrib(P.solid, 'aNrm', b, 3, { stride: 32, offset: 12 }); G.attrib(P.solid, 'aUv', b, 2, { stride: 32, offset: 24 }); elem(bm.i);
      if (LOOKS[name].sculpt.body === 2) needChain(); gl.bindVertexArray(null); gpu.bodyVao = vao; gpu.bodyN = bm.i.length;
    }
    /** Quantum Flow's necklace (links, setting, stone), once */
    function needBall(p) { if (gpu.ballVao) return; const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = G.buffer(ballData, true); G.attrib(p, 'aEye', b, 4, { stride: 32, offset: 0 }); G.attrib(p, 'aLid', b, 4, { stride: 32, offset: 16 }); elem(eyeIndex()); gl.bindVertexArray(null); gpu.ballBuf = b; gpu.ballVao = vao; }
    function needChain() { if (gpu.chainN) return; const P = programs(), c = chainMesh(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = G.buffer(c.v); G.attrib(P.solid, 'aPos', b, 3, { stride: 32, offset: 0 }); G.attrib(P.solid, 'aNrm', b, 3, { stride: 32, offset: 12 }); G.attrib(P.solid, 'aMat', b, 2, { stride: 32, offset: 24 }); elem(c.i); gl.bindVertexArray(null); gpu.chainVao = vao; gpu.chainN = c.i.length; }
    /** what depends on his face mesh (again after a new resting face) */
    function build() {
      if (!assets || !st.core) return;
      try {
        if (!rig) rig = Rig.create({ cables: Rig.layout() });
        const M = st.core.mesh, P = programs(); partsReady(st.next || st.look); buildStatic(); needBody(st.next || st.look);
        const B = Base.buildCore(M, root.VTFaceCanonical.UV, assets.form, assets.lines, { face: 86000, dome: 20000, sparks: 0, seed: 20261126 });
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        G.attrib(P.pt, 'aTri', G.buffer(B.tri), 3); G.attrib(P.pt, 'aBary', G.buffer(B.bary), 3); G.attrib(P.pt, 'aRnd', G.buffer(B.rn), 4); G.attrib(P.pt, 'aRest', G.buffer(B.rest), 3); G.attrib(P.pt, 'aTex', G.buffer(B.tx), 4);
        // the face itself, solid: his live mesh
        const faceVao = gl.createVertexArray(); gl.bindVertexArray(faceVao);
        const bPos = G.buffer(new Float32Array(M.nFine * 3), true), bNrm = G.buffer(new Float32Array(M.nFine * 3), true);
        const faceUv = Base.fineUV(M, root.VTFaceCanonical.UV); G.attrib(P.solid, 'aPos', bPos, 3); G.attrib(P.solid, 'aNrm', bNrm, 3); G.attrib(P.solid, 'aUv', G.buffer(faceUv), 2);
        if (M.mask && M.mask.lip && M.mask.brow) { const lb = new Float32Array(M.nFine * 2); for (let i = 0; i < M.nFine; i++) { lb[i * 2] = M.mask.brow[i]; lb[i * 2 + 1] = M.mask.lip[i]; } G.attrib(P.solid, 'aMat', G.buffer(lb), 2); }      // (where his brows and lips are: read only by a look with sculpt)
        elem(new Uint32Array(M.index));
        gl.bindVertexArray(null);
        const rows = Math.ceil(M.nFine / 128);
        st.set = { vao, nFace: B.nFace, nDome: B.nDome, n: B.n, faceVao, faceN: M.index.length, bPos, bNrm, uv: faceUv, posTex: G.dataTex(128, rows), nrmTex: G.dataTex(128, rows), posData: new Float32Array(128 * rows * 4), nrmData: new Float32Array(128 * rows * 4) };
        st.ready = true;
      } catch (e) { st.failed = String(e && e.message ? e.message : e); }
    }
    function setCore(core) { st.core = core; st.set = null; st.ready = false; st.iris = [null, null]; if (assets && st.want !== 'classic') build(); }      // (nothing is made while the look is not asked for)
    // (from one cable look to another, one leaves before the other comes: the next one waits in st.next until st.k is 0)
    function setStyle(name) { if (name !== 'classic' && !Object.prototype.hasOwnProperty.call(LOOKS, name)) return false; st.want = name; if (name !== 'classic') { if (name !== st.look && st.k > 0) st.next = name; else { st.look = name; st.next = null; } partsReady(name); load(); needBody(name); needMaps(name); warmUp(name); } else st.next = null; return true; }
    /** a look with hooks.warm(W) is made ready the moment it is picked, before it shows (its files, programs, pictures, meshes):
     *  W = { gl, G, P, src, look, set, core }; it answers true when it is ready, anything else = not yet (asked again each frame
     *  until then, while the Mask shows what it showed). A look without hooks.warm is ready at once. */
    function warmUp(name) {
      const L = LOOKS[name], H = L && L.hooks;
      if (!H || !H.warm || st.hot[name]) return true;
      let ok = guard(name, 'warm', () => H.warm({ gl, G, P: programs(), src: SRC, look: L, set: st.set, core: st.core }) === true);
      if (ok === HK_FAIL || HK_OFF[name + '.warm']) ok = true;      // (a look that throws here shows with what it has: its hooks fall back part by part)
      if (ok) st.hot[name] = true;
      return ok;
    }

    /** once per frame. null = this look is not on (and not on its way out). */
    function pre(t, dt, { palette, fx, v8u }) {
      if (st.next && st.k <= 0) { st.look = st.next; st.next = null; }      // (the look that was on has gone: the next one comes in)
      const hot = !!st.hot[st.look] || !(LOOKS[st.look].hooks && LOOKS[st.look].hooks.warm);      // (made ready at the pick or in an earlier frame: never shown in the frame that made it)
      if (st.want !== 'classic') warmUp(st.next || st.look);
      const made = st.want === 'classic' || partsReady(st.next || st.look), target = st.want !== 'classic' && st.ready && !st.next && hot && made ? 1 : 0;
      if (target === 0 && st.k <= 0) { st.lastT = null; st.e = 0; if (root.VTCableLink) root.VTCableLink.on = 0; return null; }
      st.k = clamp01(st.k + Math.max(-dt / 1.5, Math.min(dt / 2.0, target - st.k)));
      const v8need = v8u && (v8u.gone || v8u.nDmg > 0 || v8u.v8[0] > 0.02) ? 1 : 0;      // (DEC 11 rehearsal: MYTHIC, v8[1], keeps this look on; its star ring draws round it)
      st.need = clamp01(st.need + Math.max(-dt / 1.1, Math.min(dt / 0.6, v8need - st.need)));
      const need = Math.max(sstep(0, 1, st.need), fx ? sstep(0.0, 0.35, fx.viz) : 0);
      const e = sstep(0, 1, st.k) * (1 - need), tone = sstep(0.0, 0.6, st.k), L = LOOKS[st.look].tone;
      st.e = e; st.fxNow = fx || null; st.v8u = v8u || null;
      { const link = root.VTCableLink || (root.VTCableLink = { inbox: [] }); link.on = e * (WAKE ? st.pw || 0 : 1); link.t = t; link.look = LOOKS[st.look]; link.charge = CHARGE; }      // the stream between his hands reads this (js/v9/fx-quantum-stream.js)
      root.VTCableLink.next = st.next ? LOOKS[st.next].effect || null : null;      // (on the way from one cable look to another: the hand effect of the next one; the hands layer keeps the old effect until this look has gone)
      const pal = palette ? { ...palette, shade: lerp3(palette.shade, L.shade, tone), shade2: lerp3(palette.shade2, L.shade2, tone), key: lerp3(palette.key, L.key, tone), accent: lerp3(palette.accent, L.accent, tone) } : { ...L, gain: 1 };
      const bump = 4 * e * (1 - e), fx2 = fx ? { ...fx, shatter: Math.max(fx.shatter, 0.55 * bump) } : fx;
      const hook = { hue: st.look === 'matrix' && e > 0.02 ? [LIME[0], LIME[1], LIME[2], e] : null, fade: 1 - sstep(0.0, 0.55, e), solo: e >= 0.999, seeThrough: LOOKS[st.look].sculpt ? sstep(0.68, 0.95, e) : 0, back: 1 + 0.52 * sstep(0, 1, st.k), post: { bloom: 0.55 + ((LOOKS[st.look].bloom === undefined ? 0.15 : LOOKS[st.look].bloom) - 0.55) * e, cool: e > 0.02 ? 1 : 0 }, render: (ctx) => render({ ...ctx, solo: e >= 0.999 }, e, t) };
      return { palette: pal, fx: fx2, hook };
    }

    function events(t, dt, ctx) {
      // the music: every kick runs out along the cables, a drop is a surge and a whip
      // (each thing once: by the moment it happened, whatever the frame rate does)
      const fresh = (key, age) => { const at = t - age, last = st.seen[key]; if (!(age >= 0 && age < 0.25) || (last !== undefined && at <= last + 1e-3)) return false; st.seen[key] = at; return true; };
      const ks = (ctx.kicks || []).slice().sort((a, b) => b[0] - a[0]), hs = (ctx.hits || []).slice().sort((a, b) => b[0] - a[0]);
      const L = WAKE ? clamp01(WAKE.life) : 1;          // (countdown 2.0: asleep, the music moves it less)
      for (const k of ks) if (k[1] * L > 0.05 && fresh('kick', k[0])) rig.kick(t - k[0], k[1] * L);
      let hit = 0; for (const h of hs) if (h[1] * L > 0.3 && fresh('hit', h[0])) { hit = Math.max(hit, h[1] * L); rig.drop(t - h[0], h[1] * L); st.gemK = Math.max(st.gemK, h[1] * L); }
      // the chat: a tap is a spark down one cable; a gift is a burst by its size
      const FX = WAKE && WAKE.ownChat ? null : st.fxNow;      // (countdown 2.0 sends the chat's pulses itself, cable by cable)
      if (FX) {
        const ages = []; if (FX.taps) for (let k = 0; k < 6; k++) ages.push(FX.taps[k * 4 + 3]);
        for (const age of ages.sort((a, b) => b - a)) if (fresh('tap', age)) rig.tap(t - age, rnd());
        for (const b of (FX.bursts || []).slice().sort((p, q) => q.age - p.age)) if (b.blast > 0 && fresh('gift', b.age)) { rig.gift(t - b.age, Math.pow(10, 0.6 + b.blast)); st.gemK = Math.max(st.gemK, 0.4 + 0.2 * b.blast); }
      }
      // the stream between his hands talks to the cables through this (js/v9/fx-quantum-stream.js)
      const link = root.VTCableLink || (root.VTCableLink = { inbox: [] });
      for (const m of link.inbox.splice(0)) if (m === 'drain') rig.drain(t);
      if (WAKE && WAKE.inbox) for (const m of WAKE.inbox.splice(0)) if (m && /^(tap|gift|drain|whip|drop|kick)$/.test(m.k)) rig[m.k](Number.isFinite(m.t) ? m.t : t, m.v);
      link.burst = rig.burst(t);
      st.gemK *= Math.exp(-dt * 2.4);
      // an extra MYTHIC: a flare (every cable surges and whips, the gem and the ring flash)
      if (FLARES !== st.flares) { st.flares = FLARES; if (!WAKE || (st.pw || 0) > 0.5) { st.flare = 1; st.gemK = Math.max(st.gemK, 1.5); rig.drop(t, 1); hit = 1; } }      // (countdown 2.0: a flare while it sleeps is let go)
      st.wave = dropWave(st.waveS || (st.waveS = {}), t, hit);
      st.flare *= Math.exp(-dt * 1.6);
      // with a hype rank the cables pulse by themselves, faster with every rank
      const pw = WAKE ? (st.pw || 0) : 1;      // (countdown 2.0: asleep, it does not pulse by itself)
      if (st.hy > -0.5 && pw > 0.5 && t - st.pulseAt > 1.9 - 0.26 * Math.max(0, st.hy)) { st.pulseAt = t; rig.kick(t, (0.40 + 0.08 * Math.max(0, st.hy)) * pw); }
    }

    function render(ctx, e, t) {
      const S = st.set, core = st.core; if (!S || !core || !rig || e <= 0) return;
      const P = programs(), Gp = buildStatic(), { vp, vp0, model, cam, sc, ps, audio: A, fx: FX, palette: PAL } = ctx, look = LOOKS[st.look];
      const dt = st.lastT === null ? 1 / 30 : Math.max(0, Math.min(0.1, t - st.lastT)); st.lastT = t; st.dt = dt;
      const gain = (PAL && PAL.gain !== undefined ? PAL.gain : 1) * (FX ? 1 - 0.42 * FX.brace : 1), form = sstep(0.0, 0.75, e), grow = sstep(0.25, 1.0, e), M = core.mesh, nF = M.nFine;
      const hypeT = HYPE !== null ? HYPE : st.v8u ? -1 + 6 * clamp01(st.v8u.v8[2]) : -1, charge = clamp01(CHARGE);
      // the rank is reached smoothly (a step of the hype bar is a change you watch, about a second)
      st.hy += Math.max(-dt * 3.0, Math.min(dt * 3.0, hypeT - st.hy));
      const PW = WAKE ? (WAKE.alive !== undefined ? clamp01(Number(WAKE.alive) || 0) : sstep(0.55, 0.95, clamp01(Number(WAKE.life) || 0))) : 1; st.pw = PW;      // (countdown 2.0: asleep, no hype of its own until it wakes at the zero)
      const hype = WAKE ? -1 + (st.hy + 1) * PW : st.hy, LV = hype + 1, warm = clamp01(LV / 6);
      const heat = clamp01(LV - 1), fire = 0.5 * clamp01(LV - 2) + 0.5 * clamp01(LV - 3), gold = clamp01(LV - 4), cosmic = clamp01(LV - 5), hyU = [heat, fire, gold, cosmic];
      st.gold = gold; st.cosmic = cosmic; st.flowT += dt * (1.6 + 2.6 * A.level) * (1 + 1.6 * fire + 0.8 * cosmic);
      const green = st.look === 'matrix', colA = lerp3(look.a, green ? GREENEST : GOLDEN, 0.85 * gold), eyeC = lerp3(look.sculpt && look.sculpt.eye || look.eye, green ? [0.9, 1.8, 0.7] : [1.7, 1.05, 0.35], 0.6 * gold);
      { const link = root.VTCableLink; if (link) { link.hype = hype; link.gold = gold; } }
      events(t, dt, ctx);
      rig.step(t, dt, model, WAKE ? { grow, bass: A.bass * clamp01(WAKE.life), level: A.level * clamp01(WAKE.life), slack: WAKE.slack, tight: WAKE.tight } : { grow, bass: A.bass, level: A.level });
      if (WAKE && WAKE.gem > st.gemK) st.gemK = WAKE.gem;
      let surge = 0; for (let c = 0; c < rig.count; c++) surge = Math.max(surge, rig.surge(c, t)); st.surge = surge;
      for (let i = 0; i < 8; i++) { const k = ctx.kicks[i] || [99, 0]; kickU[i * 2] = k[0]; kickU[i * 2 + 1] = k[1]; }
      const dim = WAKE ? clamp01(WAKE.lum === undefined ? 1 : Number(WAKE.lum)) : 1;      // (countdown 2.0: the Mask dark asleep, lit by the fill)
      const com = (p, m) => p.use().u('uModel', m || model).u('uViewProj', vp).u('uCam', cam).u('uTime', t).u('uBass', A.bass).u('uHigh', A.high).u('uBeat', A.beat).u('uLevel', A.level).u('uGain', gain * dim).u('uDim', dim).u('uColA', colA).u('uColB', look.b).u('uHype', hyU).u('uFlowT', st.flowT).u('uDrop', look.sculpt && look.sculpt.drop ? st.wave : [0, 0]).u('uForm', form).u('uCharge', charge).u('uSurge', Math.min(1.2, surge));
      // (a look may bring its own parts: look.hooks { gear(X), cable(X) -> a program, backdrop, glow(X) }; a look without hooks draws exactly as before)
      // THE HOOK API (R25; Matrix Link and Ethereal Bind use it). Call order in a frame: gear(X) with P.solid in use and the shared
      //   gear's VAO bound (answer false = nothing drawn, the shared gear stands in; rebind X.gpu.gearVao after your own), then
      //   cable(X) (a program whose aCab sits where P.cab has it, or null), then glow(X) last, added on top (blend ONE/ONE, depth
      //   tested, not written: leave it so). backdrop: true = no bokeh behind. warm(W) is called at the PICK (W = { gl, G, P, src,
      //   look, set, core }; true = ready). X = { gl, G, P: the shared programs, gpu: their buffers, set, core: his face,
      //   rig, com(p, m): use p with the shared uniforms, ctx: the frame (audio, kicks, model, vp), t, dt, e: how much shows,
      //   form, grow, charge, gain, hype, look, src: SRC, dim: countdown 2.0's sleep }. Treat all of it as read-only.
      const HK = look.hooks || null, X = HK ? { gl, G, P, gpu: Gp, set: S, core, rig, com, ctx, t, dt, e, form, grow, charge, gain, hype: hyU, look, src: SRC, dim, smile: st.smile || (st.smile = [0, 0]) } : null;      // (dim: countdown 2.0's sleep, 0..1)
      // the rig -> one small data texture: the ropes' points, then per cable its colour, glow, width, surge and its packets of light
      const RD = Gp.rigData, W = rig.nodes + 4, SC = look.sculpt || null; let nLit = 0;
      for (let c = 0; c < rig.count; c++) {
        const C = rig.cables[c], o = c * W * 4; RD.set(rig.pos.subarray(c * rig.nodes * 4, (c + 1) * rig.nodes * 4), o); if (SC) smoothRope(RD, o, rig.nodes, smoothN);
        if (SC) {
          // (its end when he looks straight ahead: the rest shape, not turned)
          const E = EXT[c] || (EXT[c] = {}), r = E.r || (E.r = rig.restLocal(c, rig.nodes - 1)), sM = Math.hypot(model[0], model[1], model[2]) || 1, f = E.f || (E.f = (() => { const l = Math.hypot(C.fall[0], C.fall[1]) || 1; return [C.fall[0] / l, C.fall[1] / l]; })());
          leadOut(RD, o, rig.nodes, E, [model[12] + sM * r[0], model[13] + sM * r[1], model[14] + sM * r[2]], f, vp, sstep(0.55, 1, grow));
        }
        const q = o + rig.nodes * 4, pk = rig.packets(c, t);
        RD[q] = C.hue + (C.sheath ? 2 : 0); const lt = rig.lit(c, hype); if (lt > 0.6) nLit++;
        RD[q + 1] = rig.glow(c, t, A) * lt * (1 + 0.25 * warm); RD[q + 2] = rig.width(c, A) * (1 + 0.15 * fire); RD[q + 3] = Math.max(rig.surge(c, t), 0.85 * cosmic);      // (MYTHIC: every cable white-hot)
        for (let j = 0; j < 3; j++) { const p = pk[pk.length - 1 - j]; RD[q + 4 + j * 4] = p ? (WAKE && p.inward ? Math.pow(clamp01(p.u), 2) : p.u) : -9; RD[q + 5 + j * 4] = p ? p.s : 0; RD[q + 6 + j * 4] = p && p.inward ? (WAKE ? TAP_EMPH : 1) : 0; RD[q + 7 + j * 4] = p && p.inward && WAKE ? 0.03 + 0.20 * Math.min(1, Math.max(0, p.u) / 0.25) : 0; }
      }
      Gp.rigTex.set(RD); st.litN = nLit;
      // ---- 0. a smile, on a copy of his face (and the bones of the head, always; a look without sculpt keeps the tracked face)
      let FP = core.pos, FN = core.nrm, MR = core.mouth.ring; const smK = st.smile || (st.smile = [0, 0]);
      if (SC && S.uv) {
        const nm = core.bsNames, bs = core.bs, at = st.bsAt && st.bsAt.nm === nm ? st.bsAt : (st.bsAt = { nm, s: nm ? [nm.indexOf('mouthSmileRight'), nm.indexOf('mouthSmileLeft')] : [-1, -1], t: nm ? [nm.indexOf('jawOpen'), nm.indexOf('browDownRight'), nm.indexOf('browDownLeft')] : [-1, -1, -1], b: nm ? [nm.indexOf('browInnerUp'), nm.indexOf('browOuterUpRight'), nm.indexOf('browOuterUpLeft')] : [-1, -1, -1] });
        if (SC.raiseBrow) { const to = browRaise(at.b.map((i) => (bs && i >= 0 ? bs[i] || 0 : 0))), rb = st.raise || (st.raise = [0, 0]), e1 = 1 - Math.exp(-dt / 0.05); for (let i = 0; i < 2; i++) rb[i] += (to[i] - rb[i]) * e1; }
        for (let i = 0; i < 2; i++) { const v = bs && at.s[i] >= 0 ? bs[at.s[i]] || 0 : 0; smK[i] += (Math.max(SC.restSmile || 0, sstep(0.08, 0.80, v)) - smK[i]) * (1 - Math.exp(-dt / 0.045)); }
        if (SC.talkBrow) { const g = (i) => (bs && at.t[i] >= 0 ? bs[at.t[i]] || 0 : 0); st.talk = (st.talk || 0) + (sstep(0.05, 0.28, g(0)) * (1 - sstep(0.30, 0.65, (g(1) + g(2)) / 2)) * (1 - Math.max(smK[0], smK[1])) - (st.talk || 0)) * (1 - Math.exp(-dt / 0.16)); }      // (slow: his brow does not beat with every word)
        {
          const br = SC.smileBrow === undefined ? 0.7 : SC.smileBrow; if (!S.smF || S.smB !== br) { S.smB = br; S.boF = boneField(S.uv, nF); S.smF = smileField(S.uv, nF, br); S.tkF = SC.talkBrow ? browField(S.uv, nF, SC.talkBrow) : null; S.rbF = SC.raiseBrow ? raiseField(S.uv, nF, SC.raiseBrow) : null; const L = root.VTMaskCore && root.VTMaskCore.LIP_IN, U = root.VTFaceCanonical.UV; S.smL = L ? smileField(Float32Array.from(L.flatMap((i) => [U[i * 2], U[i * 2 + 1]])), L.length, br) : null; S.sp = new Float32Array(nF * 3); S.sn = new Float32Array(nF * 3); S.sr = new Float32Array(MR.length); }
          S.sp.set(core.pos.length === S.sp.length ? core.pos : core.pos.subarray(0, S.sp.length)); S.sn.set(core.nrm.length === S.sn.length ? core.nrm : core.nrm.subarray(0, S.sn.length)); boneMove(S.boF, S.sp, S.sn); smileMove(S.smF, smK, S.sp, S.sn); if (S.tkF && st.talk > 0.004) smileMove(S.tkF, [st.talk, st.talk], S.sp, S.sn); if (S.rbF && st.raise) smileMove(S.rbF, st.raise, S.sp, S.sn); FP = S.sp; FN = S.sn;
          if (S.smL && (smK[0] > 0.004 || smK[1] > 0.004)) { S.sr.set(MR); smileMove(S.smL, smK, S.sr); MR = S.sr; }
        }
      }
      // ---- 1. what is solid (it hides what is behind it): the cranium, his face, the gear, the bust, the cables' cores
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      if (SC && form > 0.965) gl.clear(gl.DEPTH_BUFFER_BIT);      // (round 18: a sculpted head has its own shape. The black face the shared Mask lays under a look is not in the picture here (seeThrough, below) and must not hide the skin either)
      const under = (0.30 + 0.55 * A.bass + 0.5 * A.beat + 0.8 * surge) * charge;
      const scK = SC ? 1 : 0, shutOf = (i) => { const E = core.eyes && core.eyes[i]; return SC && E ? shutK(lidEase(st, i, E.open, dt)) : 0; }, sh2 = core.eyes && core.eyes[0] && core.eyes[0].c[0] > 0 ? [shutOf(1), shutOf(0)] : [shutOf(0), shutOf(1)], mo = core.mouth && core.mouth.open || 0;
      const Q = SC ? parts(st.look) : null, part = (n) => (Q ? Q[n] : P.solid), solid = (p) => { com(p).u('uBend', 0).u('uWag', [0, 0, 0, 0]).u('uSculpt', scK).u('uMouth', mo).u('uShut2', sh2).u('uSkin', SC ? SC.skin : [0, 0, 0]).u('uInlay', SC ? SC.inlay : [0, 0, 0]).u('uLip', SC ? SC.lip : [0, 0, 0]).u('uTooth', SC && SC.tooth || [0, 0, 0]).u('uTongue', SC && SC.tongue || [0, 0, 0]).u('uRim', SC && SC.rim || [0, 0, 0, 0]).u('uLk', SC ? SC.body || 2 : 0).u('uMo', [0, 0, 1, mo]).u('uGem', look.gem).u('uRingC', look.ring).u('uMetal', look.metal).u('uGemK', st.gemK + 0.25 * warm).u('uUnder', under).u('uDetail', 1.15 * Gp.detail).ui('uFormTex', 0).ui('uLineTex', 1).ui('uNormTex', 2);
        G.bindTex(0, Gp.formTex); G.bindTex(1, Gp.lineTex); G.bindTex(2, Gp.normTex);
        if (SC) { if (!Gp.flat) Gp.flat = mapTex(flatMap, true); for (let i = 0; i < 4; i++) G.bindTex(3 + i, MAPS.tex ? MAPS.tex[i] : Gp.flat); gl.activeTexture(gl.TEXTURE0); p.ui('uSkinN', 3).ui('uSkinO', 4).ui('uLipN', 5).ui('uLipO', 6).u('uMap', MAPS.k); }
        gl.vertexAttrib2f(Gp.aUv, 0, 0); gl.vertexAttrib2f(Gp.aMat, 4, 1); };
      if (X) { X.Q = Q; X.solid = (p) => { solid(p); return p; }; }      // (a look with sculpt: its small programs, and the way to set up one more of that kind, SRC.ownFS)
      if (SC && MAPS.tex) MAPS.k = Math.min(1, MAPS.k + dt * 2.5);
      if (!Q) solid(P.solid);
      const skull = () => { if (Q) { solid(Q.skull); gl.vertexAttrib2f(Gp.aMat, 4, 9); } part('skull').ui('uKind', 1); gl.bindVertexArray(Gp.skullVao); gl.drawElements(gl.TRIANGLES, Gp.skullN, gl.UNSIGNED_SHORT, 0); if (SC) gl.vertexAttrib2f(Gp.aMat, 4, 1); };      // (round 9: a sculpted look draws the face first, so the far head is not lit where the face hides it)
      if (!SC) skull();
      gl.bindBuffer(gl.ARRAY_BUFFER, S.bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, FP); gl.bindBuffer(gl.ARRAY_BUFFER, S.bNrm); gl.bufferSubData(gl.ARRAY_BUFFER, 0, FN);
      if (Q) { solid(Q.face); Q.face.u('uSmile', smK); } part('face').ui('uKind', 0);
      if (Q) for (let ei = 0; ei < 2; ei++) { const l = lidDrop(core.coarse, EYE_RING[ei], look); part('face').u(l[3] < 0 ? 'uDropL' : 'uDropR', l.slice(0, 3)); }
      gl.bindVertexArray(S.faceVao); gl.drawElements(gl.TRIANGLES, S.faceN, gl.UNSIGNED_INT, 0);
      if (SC) { skull(); jawFloor(FP, Gp.jawData); gl.bindBuffer(gl.ARRAY_BUFFER, Gp.jawBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Gp.jawData); gl.bindVertexArray(Gp.jawVao); gl.drawElements(gl.TRIANGLES, Gp.jawN, gl.UNSIGNED_SHORT, 0); }
      if (ctx.solo && SC) {
        const n = mouthMesh(MR, mouthIn); gl.bindBuffer(gl.ARRAY_BUFFER, Gp.mouthBuf2); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mouthIn);
        solid(Q.mouth); gl.bindVertexArray(Gp.mouthVao2); gl.drawArrays(gl.TRIANGLES, 0, n);
      } else if (ctx.solo) {
        // the mouth: a hollow behind the lips (dark, glowing deep inside)
        const ring = core.mouth.ring, NR = ring.length / 3; let mx = 0, my = 0, mz = 0;
        for (let k = 0; k < NR; k++) { mx += ring[k * 3] / NR; my += ring[k * 3 + 1] / NR; mz += ring[k * 3 + 2] / NR; }
        for (let k = 0; k < NR; k++) { const k1 = (k + 1) % NR; mouthData.set([mx, my, mz - 0.16, 1, 0, ring[k * 3], ring[k * 3 + 1], ring[k * 3 + 2] - 0.012, 0, 0, ring[k1 * 3], ring[k1 * 3 + 1], ring[k1 * 3 + 2] - 0.012, 0, 0], k * 15); }
        gl.bindBuffer(gl.ARRAY_BUFFER, Gp.mouthBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mouthData);
        P.solid.ui('uKind', 3); gl.bindVertexArray(Gp.mouthVao); gl.drawArrays(gl.TRIANGLES, 0, NR * 3);
      }
      const W4 = wagging(st, model, t, A); if (Q) solid(Q.gear); part('gear').ui('uKind', 2).u('uWag', W4); gl.bindVertexArray(Gp.gearVao);
      const bustR = Gp.ranges.bust || [0, 0], headN = bustR[0];                          // (the bust is the last material)
      const cutTop = roof(t);      // the ribbed tubes from the crown end behind the song bar: nothing of them stands out above it
      if (cutTop > 0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, G.W, Math.round(G.H * (1 - cutTop / 1280))); }
      let ownGear = HK && HK.gear ? guard(st.look, 'gear', () => HK.gear(X) !== false) : false;      // (a look's own gear answers false when it has nothing to draw, not come yet or failed: the shared gear stands in)
      if (ownGear === HK_FAIL) { ownGear = false; gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); solid(part('gear')); part('gear').ui('uKind', 2).u('uWag', W4); gl.bindVertexArray(Gp.gearVao); }      // (it threw: the solid pass as it was)
      ownGear = ownGear === true;
      if (!ownGear) gl.drawElements(gl.TRIANGLES, headN, gl.UNSIGNED_INT, 0);
      if (cutTop > 0) gl.disable(gl.SCISSOR_TEST);
      // the body under his head: the neck's top is the skull's, the chest comes late (bodyPose)
      const s0 = Math.hypot(model[0], model[1], model[2]) || 1, BP = bodyPose(model, t, st.body || (st.body = {})), Mb = BP.chest, bend = (p) => p.u('uModel', Mb).u('uNeck', BP.neck).u('uChin', BP.chin).u('uBend', 1); st.pose = BP; if (X) X.pose = BP;
      if (SC && Gp.bodyN) { solid(Q.body); bend(Q.body); gl.bindVertexArray(Gp.bodyVao); gl.vertexAttrib2f(Gp.aMat, 5, 1); gl.drawElements(gl.TRIANGLES, Gp.bodyN, gl.UNSIGNED_INT, 0); gl.vertexAttrib2f(Gp.aMat, 4, 1); if (SC.body === 2 && Gp.chainN) { bend(Q.gear.use().u('uWag', [0, 0, 0, 0])); gl.bindVertexArray(Gp.chainVao); gl.drawElements(gl.TRIANGLES, Gp.chainN, gl.UNSIGNED_INT, 0); } }
      else if (bustR[1]) { bend(part('gear').u('uBody', st.look === 'quantum' ? 1 : 0)); gl.drawElements(gl.TRIANGLES, bustR[1], gl.UNSIGNED_INT, bustR[0] * 4); }
      // the cables' cores
      const pOwn = HK && HK.cable ? guard(st.look, 'cable', () => HK.cable(X)) : null, Pc = pOwn && pOwn !== HK_FAIL ? pOwn : P.cab;
      if (pOwn === HK_FAIL) { gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); }
      com(Pc).u('uRich', scK).u('uGain', gain).u('uDim', dim).ui('uRig', 0).ui('uNodes', rig.nodes).u('uSc', s0).u('uForm', grow > 0.999 ? 2 : grow).ui('uPass', 0).u('uRad', 1);
      G.bindTex(0, Gp.rigTex.tex); gl.bindVertexArray(Gp.cabVao); gl.drawElements(gl.TRIANGLES, Gp.cabN, gl.UNSIGNED_INT, 0);
      // ---- 2. what glows (added on top; hidden by what is solid)
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      Pc.ui('uPass', 1).u('uRad', 2.1); gl.drawElements(gl.TRIANGLES, Gp.cabN, gl.UNSIGNED_INT, 0);
      // the bokeh, far behind
      if (Gp.bokeh && Gp.bokeh.look !== st.look && !(HK && HK.backdrop)) { const B = Gp.bokeh; for (let i = 0; i < Gp.bokehN; i++) { const c = B.BS[i] ? look.b : look.a, l = B.BL[i]; B.bd[i * 8 + 4] = c[0] * l; B.bd[i * 8 + 5] = c[1] * l; B.bd[i * 8 + 6] = c[2] * l; } gl.bindBuffer(gl.ARRAY_BUFFER, B.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, B.bd); B.look = st.look; }      // (its own colours, whichever look was shown first)
      if (!(HK && HK.backdrop)) { P.glow.use().u('uViewProj', vp0 || vp).u('uPx', G.H * 0.12 * e); gl.bindVertexArray(Gp.bokehVao); gl.drawArrays(gl.POINTS, 0, Gp.bokehN); }
      // the specks
      const pd = S.posData, nd = S.nrmData, Pp = FP, Nn = FN;
      for (let i = 0; i < nF; i++) { pd[i * 4] = Pp[i * 3]; pd[i * 4 + 1] = Pp[i * 3 + 1]; pd[i * 4 + 2] = Pp[i * 3 + 2]; nd[i * 4] = Nn[i * 3]; nd[i * 4 + 1] = Nn[i * 3 + 1]; nd[i * 4 + 2] = Nn[i * 3 + 2]; }
      S.posTex.set(pd); S.nrmTex.set(nd);
      com(P.pt).u('uSculpt', scK).u('uZone', look.dust ? 1 : 0).u('uForm', sstep(0.1, 1.0, e)); if (look.speckK) P.pt.u('uGain', gain * dim * look.speckK); G.bindTex(0, S.posTex.tex); G.bindTex(1, S.nrmTex.tex);
      P.pt.ui('uPosTex', 0).ui('uNrmTex', 1).u('uPx', G.H * 0.0195 * ps).u('uMinPx', 1.35).uv('uKick', 2, kickU).u('uSpeck', look.speck).ui('uNImp', FX ? FX.nImp : 0).uv('uImp', 4, FX ? FX.imp : IMP0).uv('uImpT', 4, FX ? FX.impT : IMP0).uv('uImpC', 3, FX ? FX.impC : IMPC0).u('uFlash', FX ? FX.flash : [0, 0, 0, 0]);
      gl.bindVertexArray(S.vao);
      P.pt.ui('uMode', 1); gl.drawArrays(gl.POINTS, S.nFace, S.nDome);
      P.pt.ui('uMode', 0); gl.drawArrays(gl.POINTS, 0, S.nFace);
      // (countdown 2.0: the light that fills the head; it leaves the state as it found it: additive, no depth write)
      if (WAKE && root.VTCableWake) root.VTCableWake.draw(G, { t, e, vp, model, cam, gain, look, core, faceVao: S.faceVao, faceN: S.faceN, skullVao: Gp.skullVao, skullN: Gp.skullN, aPos: P.solid.a('aPos'), aNrm: P.solid.a('aNrm'), rig, wake: WAKE, audio: A, ps });
      // ---- the eyes: the opening between his lids as it is right now (it closes with a blink), glowing
      const mw = (p) => [model[0] * p[0] + model[4] * p[1] + model[8] * p[2] + model[12], model[1] * p[0] + model[5] * p[1] + model[9] * p[2] + model[13], model[2] * p[0] + model[6] * p[1] + model[10] * p[2] + model[14]];
      let ng = 0; const glow = (p, size, c, l, kind = 0) => { if (ng >= 360) return; glowData.set([p[0], p[1], p[2], size, c[0] * l, c[1] * l, c[2] * l, kind], ng * 8); ng++; };
      const co = core.coarse, lit = [], alive = sstep(0.15, 0.6, charge), mS = model[0] * model[0] + model[1] * model[1] + model[2] * model[2] || 1, mD = [cam[0] - model[12], cam[1] - model[13], cam[2] - model[14]], camL = [0, 4, 8].map((j) => (model[j] * mD[0] + model[j + 1] * mD[1] + model[j + 2] * mD[2]) / mS);
      if (SC) needBall(Q.eye);
      /** one eye of a look with sculpt: its lids where they are drawn now, the ball behind them, where it looks */
      const ballEye = (ei, ring, E, ex, ey, alive) => {
        const skin = EYE_OUT[ei], zOn = (k, x, y) => { const r = ring[k] * 3, u = skin[k] * 3, dx = co[u] - co[r], dy = co[u + 1] - co[r + 1], q = ((x - co[r]) * dx + (y - co[r + 1]) * dy) / Math.max(1e-6, dx * dx + dy * dy); return co[r + 2] + Math.max(-0.2, Math.min(1.8, q)) * (co[u + 2] - co[r + 2]); };
        const eased = (st.lids || (st.lids = []))[ei], kE = eased ? lidStep(dt) : 1, P16 = eased || (st.lids[ei] = ring.map(() => [0, 0, 0]));
        const sq = smK[E.c[0] > 0 ? 1 : 0], xm = (ex(ring[0]) + ex(ring[8])) / 2, xh = Math.abs(ex(ring[8]) - ex(ring[0])) / 2 || 1;
        for (let k = 0; k < 16; k++) { const x = ex(ring[k]), y = ey(ring[k]) + sq * (k < 9 ? 0.022 : 0.030) * (1 - ((x - xm) / xh) ** 2), z = zOn(k, x, y), p = P16[k]; p[0] += (x - p[0]) * kE; p[1] += (y - p[1]) * kE; p[2] += (z - p[2]) * kE; }
        const eo = st.lidO ? st.lidO[ei] : E.open, shut = shutK(eo), q = lidLine(P16, shut), a = P16[0], b = P16[8], R = BALL_R, show = (WAKE ? 1 : alive) * sstep(0.5, 1.0, e);
        const ball = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.012, (P16[4][2] + P16[12][2]) / 2 + 0.022 - R, R], hw = Math.max(0, Math.abs(b[0] - a[0]) / 2 - IRIS_R * 0.80), tx = Math.max(-hw, Math.min(hw, E.gaze[0] * R)), ty = Math.max(-0.05, Math.min(0.05, E.gaze[1] * R));
        let ir = st.iris[ei]; if (!ir) ir = st.iris[ei] = [tx, ty]; else { const dx = tx - ir[0], dy = ty - ir[1], kk = Math.hypot(dx, dy) < 0.006 ? 0.04 : 0.30; ir[0] += dx * kk; ir[1] += dy * kk; }
        const gx = ir[0] / R, gy = ir[1] / R, gz = [gx, gy, Math.sqrt(Math.max(0.05, 1 - gx * gx - gy * gy))];
        eyeMesh(q, ball, (k, x, y) => (k % 2 ? (zOn(k >> 1, x, y) + zOn(((k >> 1) + 1) % 16, x, y)) / 2 : zOn(k >> 1, x, y)), ballData, ei * EYE_NV * 8, clamp01((-Math.sign(a[0] + b[0]) * model[2] / Math.sqrt(mS) - 0.40) / 0.25));
        const y0 = q[8][1], y1 = q[24][1];
        return { x: ball[0] + ir[0], y: ball[1] + ir[1], z: ball[2] + R, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0, y1, r: IRIS_R, open: E.open, light: sstep(0.13, 0.40, eo) * show * (WAKE ? alive : 1), shut, show, seam: WAKE ? clamp01(WAKE.seam) : 0, ball, gz, w: Math.abs(b[0] - a[0]), h: Math.abs(y1 - y0) };
      };
      for (let ei = 0; ei < 2; ei++) {
        const ring = EYE_RING[ei], E = core.eyes[ei]; let cx = 0, cy = 0, cz = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
        for (const v of ring) { const x = co[v * 3], y = co[v * 3 + 1]; cx += x / 16; cy += y / 16; cz += co[v * 3 + 2] / 16; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        const z = cz - 0.012, o = ei * 16 * 12;
        // (drawn a little larger than his real opening, round its middle: the look's eyes are wide almonds; it still closes with a blink)
        const calm = look.sculpt ? calmK(y1 - y0) : 1, EX = look.eyeX || 1.36, EY = (look.eyeY || 1.70) * calm *      // (calm: wide eyes stay eyes: singing is not a shock)
          (WAKE ? 0.08 + 0.92 * (1 - clamp01(Number(WAKE.shut) || 0)) : 1), ET = (look.eyeTilt || 0) * Math.sign(cx),
          // (a turned head: the far eye's outer corner goes back to his real one, or it would stick out past the edge of his face)
          far = look.sculpt ? clamp01((-Math.sign(cx) * model[2] / Math.max(1e-6, Math.hypot(model[0], model[1], model[2])) - 0.22) / 0.34) : 0, EI = look.sculpt ? EX + (0.98 - EX) * sstep(0.04, 0.30, -Math.sign(cx) * model[2] / Math.max(1e-6, Math.hypot(model[0], model[1], model[2]))) : EX, EO = EX + (0.90 - EX) * far, ex = (v) => cx + (co[v * 3] - cx) * ((co[v * 3] - cx) * cx > 0 ? EO : EI), ey = (v) => cy + (co[v * 3 + 1] - cy) * EY * (co[v * 3 + 1] > cy ? look.lidTop || 1 : 1) + (co[v * 3] - cx) * EX * ET;
        if (look.sculpt) { lit.push(ballEye(ei, ring, E, ex, ey, alive)); continue; }
        for (let k = 0; k < 16; k++) { const a = ring[k], b = ring[(k + 1) % 16]; eyeData.set([cx, cy, z, 1, ex(a), ey(a), co[a * 3 + 2] - 0.012, 0, ex(b), ey(b), co[b * 3 + 2] - 0.012, 0], o + k * 12); }
        // the white-hot heart sits where he looks, held INSIDE the corners of the lids, eased so it never trembles (the Reactiv Core eye work)
        const rI = 0.15, hw = Math.max(0, (x1 - x0) / 2 - rI * 0.92), hh = 0.30 * (y1 - y0) / 2, mx = (x0 + x1) / 2, GAZE = 0.20;
        const tx2 = Math.min(mx + hw, Math.max(mx - hw, E.c[0] + E.gaze[0] * GAZE)), ty = Math.min(cy + hh, Math.max(cy - hh, E.c[1] + 0.012 + E.gaze[1] * GAZE));
        let ir = st.iris[ei];
        if (!ir) ir = st.iris[ei] = [tx2 - cx, ty - cy];
        else { const dx = tx2 - cx - ir[0], dy = ty - cy - ir[1], d = Math.hypot(dx, dy), kk = d < 0.006 ? 0.04 : 0.30; ir[0] += dx * kk; ir[1] += dy * kk; }
        const open = WAKE ? Math.max(sstep(0.13, 0.40, E.open) * alive, clamp01(WAKE.seam)) * sstep(0.5, 1.0, e) : sstep(0.13, 0.40, E.open) * sstep(0.5, 1.0, e) * alive;      // (countdown 2.0: a glow along the shut lids)
        const ix = Math.min(mx + hw, Math.max(mx - hw, cx + ir[0])); ir[0] = ix - cx;
        lit.push({ x: ix, y: cy + ir[1], z, x0, x1, y0, y1, r: rI, open: E.open, light: open, shut: 0, w: x1 - x0, h: (y1 - y0) * calm });
      }
      st.eyeDbg = lit;
      gl.bindBuffer(gl.ARRAY_BUFFER, Gp.eyeBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, eyeData);
      if (SC) {
        gl.bindBuffer(gl.ARRAY_BUFFER, Gp.ballBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ballData);
        com(Q.eye).u('uSkin', SC.skin).u('uWhite', SC.white || [0.2, 0.2, 0.24]).u('uFlesh', SC.flesh || SC.lip).u('uRim', SC.rim || [0, 0, 0, 0]).u('uEye', eyeC).u('uEyeCore', look.eyeCore).u('uIrK', SC.irisK || 0.6).u('uIrS', IRIS_R / BALL_R).u('uCamL', camL);
        gl.bindVertexArray(Gp.ballVao); gl.depthMask(true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);      // (it covers what lies under it, and it hides its own far side)
        lit.forEach((L, ei) => { if (L.show <= 0) return; const at = ei * (EYE_NI + LID_NI) * 2;
          Q.eye.u('uBall', L.ball).u('uGz', L.gz).u('uOpen', L.show).u('uShut', L.shut).u('uSeam', L.seam);
          Q.eye.u('uBand', 0); gl.drawElements(gl.TRIANGLES, EYE_NI, gl.UNSIGNED_SHORT, at); Q.eye.u('uBand', 1); gl.drawElements(gl.TRIANGLES, LID_NI, gl.UNSIGNED_SHORT, at + EYE_NI * 2);
          glow(mw([L.x, L.y, L.z + 0.08]), 20, eyeC, (SC.glow == null ? 0.045 : SC.glow) * L.light * (0.9 + 0.3 * A.beat + 1.2 * surge)); });
        gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE);
      } else {
        com(P.eye).u('uGain', gain).u('uEye', eyeC).u('uEyeCore', look.eyeCore); gl.bindVertexArray(Gp.eyeVao); gl.disable(gl.DEPTH_TEST);
        lit.forEach((L, ei) => {
          if (L.light <= 0) return;
          P.eye.u('uIris', [L.x, L.y, L.z]).u('uIrisR', [Math.max(0.12, L.w * 0.34), Math.max(0.07, L.h * 0.55)]).u('uOpen', L.light);
          gl.drawArrays(gl.TRIANGLES, ei * 48, 48);
          glow(mw([L.x, L.y, L.z + 0.08]), 22, eyeC, 0.75 * L.light * (0.9 + 0.3 * A.beat + 1.2 * surge));
        });
        gl.enable(gl.DEPTH_TEST);
      }
      const nEyeGlow = ng;
      // MYTHIC: star eyes, and a ring of light round the head
      if (cosmic > 0.01) {
        for (const L of lit) if (L.light > 0) glow(mw([L.x, L.y, L.z + 0.10]), 34, [1.6, 1.4, 1.7], 0.9 * cosmic * L.light, 1);
        const NR2 = 96, rr = 2.35 + 0.06 * A.bass + 0.25 * st.flare, k2 = cosmic * (0.55 + 0.35 * A.beat + 1.4 * st.flare) * charge;
        for (let i = 0; i < NR2; i++) { const an = i / NR2 * 6.2832 + t * 0.12; glow(mw([Math.cos(an) * rr, 0.10 + Math.sin(an) * rr, -1.0]), 5.5 + 2.5 * Math.sin(an * 8.0 + t * 2.0), i % 4 ? [1.6, 1.25, 0.7] : [1.4, 0.9, 1.7], k2); }
      }
      // ON FIRE / WILDFIRE: energy drips off the ends of the cables
      st.dripAcc += dt * (26 * clamp01(LV - 2) + 34 * clamp01(LV - 3) + 20 * cosmic) * e;
      while (st.dripAcc >= 1) { st.dripAcc -= 1; if (st.nDrip >= 200) break; const c = Math.floor(rnd() * rig.count), q = (c * rig.nodes + rig.nodes - 1 - Math.floor(rnd() * 4)) * 4, d = st.nDrip++ * 8; const DP = SC ? RD : rig.pos, dq = SC ? q + c * 16 : q; drips.set([DP[dq], DP[dq + 1], DP[dq + 2], 0, (rnd() - 0.5) * 0.5, 0.2 * rnd(), 0.7 + 0.9 * rnd(), rig.cables[c].hue], d); }
      for (let i = st.nDrip - 1; i >= 0; i--) {
        const d = i * 8; drips[d + 3] += dt; if (drips[d + 3] >= drips[d + 6]) { st.nDrip--; if (i !== st.nDrip) drips.copyWithin(d, st.nDrip * 8, st.nDrip * 8 + 8); continue; }
        drips[d + 5] -= 3.2 * dt; drips[d] += drips[d + 4] * dt; drips[d + 1] += drips[d + 5] * dt;
        const u = 1 - drips[d + 3] / drips[d + 6]; glow([drips[d], drips[d + 1], drips[d + 2]], 2.4 + 1.6 * u, drips[d + 7] > 0.5 ? look.b : colA, 0.9 * Math.min(1, u * 3) * charge, i % 3 ? 0 : 2);
      }
      // the gem's and the rings' own glow
      const meta = assets.gear.meta;
      if (form > 0.6 && meta.gem && !ownGear) { const g = meta.gem; glow(mw([g.at[0] + g.n[0] * 0.10, g.at[1] + g.n[1] * 0.10, g.at[2] + g.n[2] * 0.10]), 9 + 8 * st.gemK, lerp3(look.gem, [1.7, 0.95, 0.3], 0.8 * gold), (0.30 + 0.25 * A.beat + 1.6 * st.gemK + 0.9 * heat) * charge, st.gemK > 0.25 || heat > 0.5 ? 1 : 0); }
      if (form > 0.6 && !ownGear) for (const r of meta.rings || []) glow(mw([r.at[0] + r.axis[0] * 0.06, r.at[1], r.at[2]]), 16, look.ring, (0.10 + 0.10 * A.beat + 0.5 * surge) * charge);
      if (ng > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, Gp.glowBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, glowData.subarray(0, ng * 8));
        P.glow.use().u('uViewProj', vp).u('uPx', G.H * 0.066 * ps); gl.bindVertexArray(Gp.glowVao);
        const nEye = nEyeGlow;
        if (nEye) { gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.POINTS, 0, nEye); gl.enable(gl.DEPTH_TEST); }
        if (ng > nEye) gl.drawArrays(gl.POINTS, nEye, ng - nEye);
      }
      if (HK && HK.glow && guard(st.look, 'glow', () => HK.glow(X)) === HK_FAIL) { gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
      gl.bindVertexArray(null);
    }
    const snap = () => { st.k = st.want !== 'classic' && st.ready ? 1 : 0; };      // V9 TRANSFORMS: shown whole at once (as mask-v9.js snap)
    return { setCore, setStyle, pre, load, snap, has: (n) => Object.prototype.hasOwnProperty.call(LOOKS, n), rig: () => rig, stats: () => ({ style: st.want, shown: st.e || 0, ready: (st.want === 'classic' || partsReady(st.next || st.look)) && st.ready, failed: st.failed, hooksOff: Object.keys(HK_OFF), points: st.set ? st.set.n : 0, cables: rig ? rig.count : 0, charge: CHARGE, hype: st.hy, lit: st.litN, drips: st.nDrip, ring: st.cosmic || 0, cosmic: st.cosmic || 0, gold: st.gold || 0, surge: st.surge, eyes: st.eyeDbg || null, effect: LOOKS[st.look].effect }) };
  }

  /** mask-v9.js's object with the cable looks added: Classic and Reactiv Core go through to it untouched */
  function create(G, o) {
    const base = Base.create(G, o), cab = createCables(G, o || {});
    let which = 'base';
    return {
      setCore(c) { base.setCore(c); cab.setCore(c); },
      setStyle(name) {
        if (cab.has(name)) { base.setStyle('classic'); which = 'cab'; return cab.setStyle(name); }
        const ok = base.setStyle(name); if (ok) { cab.setStyle('classic'); which = 'base'; } return ok;
      },
      // one style at a time: the one that is leaving finishes its way out before the other starts its way in
      pre(t, dt, env) {
        if (which === 'cab') { const b = base.pre(t, dt, env); if (b) return b; return cab.pre(t, dt, env); }
        const c = cab.pre(t, dt, env); if (c) return c; return base.pre(t, dt, env);
      },
      load: () => (which === 'cab' ? cab.load() : base.load()),
      snap() { base.snap(); cab.snap(); },      // V9 TRANSFORMS: the leaving style is gone and the new one whole, at once
      // (while a cable look is still on its way out, the numbers are its own)
      stats: () => { if (which === 'cab') return cab.stats(); const c = cab.stats(); return c.shown > 0 ? { ...c, style: base.stats().style } : base.stats(); },
      cables: cab, STYLES: STYLES.slice(),
    };
  }
  const STYLES = Base.STYLES.concat(Object.keys(LOOKS));
  const api = Object.assign({}, Base, { create, STYLES, base: Base });
  root.VTMaskV9 = api;
  root.VTMaskCables = { LOOKS, createCables, parseGear, bodyMesh, chainMesh, mouthMesh, skinZ, dustAt, NECK, bodyPose, bentPoint, dropWave, browRaise, raiseAt, SRC, STYLES,
    /** an extra MYTHIC: one flare (n = 0 only reads how many there were) */
    flare: (n) => { if (n !== 0) FLARES++; return FLARES; },
    /** the avatar page's Mask: what the show tells it about the hype (mask.setHype(rank -1..5), mask.hypePlus()) reaches the cable looks too */
    attach: (mask) => { if (!mask || mask.__cables) return mask; const sh = mask.setHype, hp = mask.hypePlus; mask.__cables = true; mask.setHype = (r, k) => { const n = Math.round(Number(r)); HYPE = Number.isFinite(n) ? Math.max(-1, Math.min(5, n)) : null; return sh ? sh(r, k) : false; }; mask.hypePlus = () => { FLARES++; return hp ? hp() : false; }; return mask; }, charge: (v) => { if (v !== undefined) CHARGE = clamp01(Number(v)); return CHARGE; }, hype: (r) => { if (r !== undefined) HYPE = r === null ? null : Math.max(-1, Math.min(5, Number(r))); return HYPE; },
    /** COUNTDOWN 2.0 (js/v9-countdown.js): its numbers for the cables, the eyes and the light that fills the head. null = exactly as without it */
    wake: (o) => { WAKE = o && typeof o === 'object' ? o : null; return WAKE; } };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
