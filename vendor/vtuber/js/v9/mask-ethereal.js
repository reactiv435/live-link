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
  // ---------------------------------------------------------------- Dec 31, round 8: its own surfaces on the lit head (js/v9/mask-cables.js, sculpt.own)
  // The skin, the lips, the lids, the eyes and the inside of the mouth are Quantum Flow's, in this look's colours. Its own: the brow, a clear coat over the
  // skin, and the body: a real neck, a worn gold collar with a small crystal, and under it a mantle of glass feathers that falls over the shoulders.
  // gold that has been worn: dark in its hollows and where fingers never go, clean on its edges, dented and scratched by the skin's own maps
  const GOLD_FN = `
  vec3 wornGold(vec3 N, vec3 V, vec2 uv, vec3 f0, float ao, float edge, float wear) {
    vec3 tn = mix(vec3(0.502, 0.502, 0.5), texture(uSkinN, uv).rgb, uMap), tr = mix(vec3(0.5), texture(uSkinO, uv * 0.55 + 0.3).rgb, uMap), t2 = mix(vec3(0.5), texture(uSkinO, uv * 0.17 + 0.6).rgb, uMap);
    vec3 n = normalize(N + mat3(uModel) * vec3(tn.x - 0.502, 0.502 - tn.y, 0.0) * 0.55 * wear / max(length(uModel[0].xyz), 1e-5)), R = reflect(-V, n);
    float clean = clamp(mix(0.72, ss(0.30, 0.72, 0.55 * tr.y + 0.45 * t2.z), wear) * ao + 0.55 * edge, 0.0, 1.0);
    vec3 g = f0 * mix(vec3(0.24, 0.17, 0.13), vec3(1.0), clean), c = goldLit(n, V, R, g, ao) * mix(0.35, 0.80, clean); float sp = max(dot(R, normalize(vec3(-0.38, 0.50, 0.78))), 0.0), s2 = max(dot(R, normalize(vec3(0.60, 0.34, 0.72))), 0.0); c = c * (0.40 + 0.60 * ss(-0.2, 0.7, dot(n, normalize(vec3(-0.36, 0.60, 0.72))))) + mix(f0, vec3(1.0, 0.90, 0.72), 0.35) * (0.55 * pow(sp, 26.0) + 0.30 * pow(s2, 30.0)) * clean * ao;
    float la = max(dot(n, normalize(vec3(-0.93, 0.06, 0.20))), 0.0), lb = max(dot(n, normalize(vec3(0.93, 0.10, 0.22))), 0.0);
    return c + g * (uColA * la * la * 0.40 + uColB * lb * lb * 0.55) * ao;
  }
`;
  /** the diadem: vMat.x 0 = the band, 1 = a leaf; vMat.y = how far up it (0..1) */
  const GOLD_MAIN = GOLD_FN + `
  void main() {
    if (uForm < 0.999) { float q = hash1(floor(vL * 38.0) + 3.0); if (q > uForm * 1.15 - 0.10) discard; }
    vec3 N = normalize(vN), V = normalize(uCam - vW); if (dot(N, V) < 0.0) N = -N;
    float leaf = step(0.5, vMat.x), y = vMat.y, ao, edge; vec3 upv = normalize(uModel[1].xyz), rt = normalize(uModel[0].xyz);
    if (leaf > 0.5) { ao = mix(0.04, 1.0, ss(0.16, 0.66, y)); edge = 0.8 * ss(0.72, 1.0, y); }      // (a leaf is black where it stands in the band)
    else {
      // the band: two beads with a sunk field between them, cut into small rays like the collar's: one set of jewellery
      float ca = atan(vL.x, vL.z + 0.45) * 15.0, cu = fract(ca) - 0.5, field = ss(0.20, 0.27, y) * ss(0.80, 0.73, y), v = (y - 0.5) / 0.26, fw = fwidth(ca), ray = ss(0.0, 0.05 + fw, abs(cu) - 0.32 * (1.0 - abs(v)) * step(abs(v), 0.95)), bd = y < 0.5 ? (y - 0.115) / 0.115 : (y - 0.885) / 0.115;
      N = normalize(N + upv * mix(bd * 0.95, (y - 0.5) * -0.8, field) + rt * sign(cu) * (1.0 - ray) * 0.65 * field);
      ao = mix(1.0, mix(0.22, 0.66, ray), field) * mix(1.0, 0.22, g2(y - 0.235, 0.030) + g2(y - 0.765, 0.030)) * mix(0.12, 1.0, ss(0.0, 0.10, y)) * mix(1.0, 0.35, ss(0.93, 1.0, y)); edge = (1.0 - field) * g2(bd, 0.45);
    }
    o = vec4(wornGold(N, V, vec2(atan(vL.x, vL.z + 0.45) * 1.1, vL.y) * 3.1, uMetal, ao, edge, leaf > 0.5 ? 0.18 : 0.8) * (0.25 + 0.75 * uCharge) * (1.0 + 0.7 * uHype.z) * uGain, 1.0);
  }`;
  const OWN = {
    fine: '0.40',      // how much of the skin's fine height: smooth, as under glass, not leather
    cav: 'mix(0.72, 1.0, so.x)',      // and its pores are not black dots
    pores: 'vUv * vec2(8.3, 8.9)',
    // before the skin is lit: no gold drawn into the lines of the face, no metal brow; the folds are half as deep
    brow: `inl = 0.0; brow = 0.0; N = normalize(mix(N, Ng, 0.50 * fold));
        { vec2 eq = vec2((abs(vL.x) - 0.5) / 0.44, (vL.y + 0.28) / 0.22); float ez = exp(-dot(eq, eq)); N = normalize(mix(N, normalize(mat3(uModel) * vec3(sign(vL.x) * 0.22 + 0.5 * vL.x, 0.16, 0.86)), 0.78 * ez)); ao2 = mix(ao2, 1.0, 0.70 * ez);
          vec2 iq = (vec2(abs(vUv.x - 0.5), vUv.y) - vec2(0.085, 0.330)) / vec2(0.060, 0.050); float iz = exp(-dot(iq, iq)); N = normalize(mix(N, normalize(mat3(uModel) * vec3((vUv.x - 0.5) * 5.0, 0.30, 0.86)), 0.40 * iz)); ao2 = mix(ao2, 1.0, 0.35 * iz); }`,
    // the bones, after the live face is smoothed and before it is lit: a small height field on the canonical face (so it moves with him) turns the skin, and large soft shadows lie where bone stands over hollow.
    // u = across from the middle, down the face; BUMP: middle, half sizes, lean, height
    form: `{ vec2 u = vec2(abs(vUv.x - 0.5), vUv.y), g = vec2(0.0), d, q; float sd = vUv.x < 0.5 ? -1.0 : 1.0, e;
#define BUMP(cx, cy, sx, sy, k, am) d = u - vec2(cx, cy); d.y -= (k) * d.x; q = d / vec2(sx, sy); e = (am) * exp(-dot(q, q)); g += e * vec2(-2.0 * q.x / sx + 2.0 * (k) * q.y / sy, -2.0 * q.y / sy);
          BUMP(0.165, 0.292, 0.150, 0.036, -0.06, 0.0190) BUMP(0.225, 0.500, 0.088, 0.056, -0.34, 0.0235) BUMP(0.255, 0.645, 0.078, 0.080, -0.60, -0.0200)
          BUMP(0.390, 0.330, 0.055, 0.085, 0.0, -0.0140) BUMP(0.0, 0.885, 0.072, 0.046, 0.0, 0.0170)
          g *= 1.0 - lz; N = normalize(N + mat3(uModel) * vec3(-sd * g.x, g.y, 0.0) / max(length(uModel[0].xyz), 1e-5));
          vec3 Lh = normalize(normalize(vec3(-0.42, 0.62, 0.66)) * mat3(uModel)); float away = ss(-0.15, 0.55, -Lh.x * sd), ax = abs(vL.x);      // (away: this half of his face lies behind his nose from the lamp)
          vec2 s1 = vec2((ax - 0.33) / 0.25, (vL.y - 0.345) / 0.115), s2 = vec2((ax - 0.74) / 0.22, (vL.y - 0.330) / 0.110), s3 = vec2(u.x / 0.058, (u.y - 0.593) / 0.017), s4 = vec2((u.x - 0.225) / 0.090, (u.y - 0.592 + 0.42 * (u.x - 0.235)) / 0.050), s5 = vec2((u.x - 0.400) / 0.050, (u.y - 0.330) / 0.090);
          float nose = g2(u.x - 0.060 - 0.16 * max(u.y - 0.45, 0.0), 0.030) * ss(0.335, 0.43, u.y) * ss(0.605, 0.540, u.y);
          ao2 *= (1.0 - (0.44 + 0.20 * away) * exp(-dot(s1, s1))) * (1.0 - 0.30 * exp(-dot(s2, s2))) * (1.0 - 0.50 * exp(-dot(s3, s3))) * (1.0 - (0.20 + 0.20 * away) * exp(-dot(s4, s4))) * (1.0 - 0.34 * exp(-dot(s5, s5))) * (1.0 - (0.14 + 0.52 * away) * nose); }`,
    // on the skin: the brow, soft hair in a calm arch, lighter than the skin; and the crown's own shadow where it sits
    skin: `{ float fk = max((dot(N, normalize(vec3(-0.36, 0.52, 0.77))) + 0.10) / 1.10, 0.0), gl = dot(col, vec3(0.30, 0.45, 0.25)), tm = g2(dot(N, normalize(vec3(-0.42, 0.62, 0.66))) - 0.14, 0.26);
          col = max(mix(vec3(gl), col, 1.12), vec3(0.0)) * mix(0.24, 1.80, fk * fk);
          // living skin: where the light runs out it turns to rose violet, and there is blood in the cheeks, the nose, the chin and round the eyes
          vec2 b1 = vec2((abs(vUv.x - 0.5) - 0.235) / 0.095, (vUv.y - 0.535) / 0.060), b2 = vec2((vUv.x - 0.5) / 0.050, (vUv.y - 0.525) / 0.050), b3 = vec2((vUv.x - 0.5) / 0.070, (vUv.y - 0.890) / 0.040); float bl = min(1.0, 0.85 * exp(-dot(b1, b1)) + 0.9 * exp(-dot(b2, b2)) + 0.6 * exp(-dot(b3, b3)) + 0.55 * (1.0 - ss(1.0, 1.6, eR)));
          col += uSkin * 0.55 * exp(-dot(vec2((vUv.x - 0.5) / 0.085, (vUv.y - 0.785) / 0.026), vec2((vUv.x - 0.5) / 0.085, (vUv.y - 0.785) / 0.026)));
          col *= mix(vec3(1.0), vec3(1.34, 0.86, 1.00), 0.48 * tm) * mix(vec3(1.0), vec3(1.55, 0.92, 0.98), 0.50 * bl); }      // (form before colour: what turns from the light goes deep, what faces it is violet and not one flat blue)
        { float fx = abs(vUv.x - 0.5), q = fx - 0.140, mid = 0.2660 + (q > 0.0 ? 2.3 : 0.35) * q * q, h = mix(0.0125, 0.0040, ss(0.07, 0.265, fx)), d = (vUv.y - mid) / h, on = ss(1.35, 0.35, abs(d)) * ss(0.044, 0.118, fx) * ss(0.290, 0.235, fx);
          if (on > 0.003) { float w = (fx * mix(0.9, 1.6, ss(0.06, 0.20, fx)) + (vUv.y - mid) * mix(-1.5, 0.9, ss(0.07, 0.16, fx))) * 330.0, fw = fwidth(w) * 0.7, hair = mix(0.5, 0.5 + 0.5 * sin(w * 3.14159 + 2.0 * vn(w * 0.31)), ss(1.1, 0.35, fw)); vec3 K = normalize(vec3(-0.42, 0.62, 0.66)); float dk = max((dot(N, K) + 0.3) / 1.3, 0.0);
            col = mix(col, vec3(0.235, 0.200, 0.375) * (0.14 + 0.86 * dk * dk) * mix(0.35, 1.30, hair) + col * 0.3, on * mix(0.45, 0.90, hair)); }
          col *= 1.0 - 0.72 * ss(0.060, 0.012, vUv.y - (0.107 + 0.50 * fx * fx + 3.3 * fx * fx * fx * fx)); }`,
    // last on the face: a thin clear coat, as over dark glass: two soft windows mirrored in it, broken by the skin's own roughness; none at the edge of the face, none on lips or lids
    face: `{ vec3 Nc = normalize(mix(N, Ng, 0.35)), Rc = reflect(-V, Nc); vec3 so = mix(vec3(1.0, 0.5, 0.5), texture(uSkinO, vUv * 3.1).rgb, uMap); float nvc = max(dot(Nc, V), 0.0);
          float keep = ss(0.30, 0.62, nvc) * ss(1.00, 1.35, length(vec2(lu.x / 1.10, lu.y / 0.060))) * ss(1.00, 1.35, eR) * ss(-1.42, -1.10, vL.y);
          float w1 = ss(0.800, 1.0, dot(Rc, normalize(vec3(-0.42, 0.52, 0.74)))), w2 = ss(0.780, 1.0, dot(Rc, normalize(vec3(0.66, 0.24, 0.71)))); w1 *= w1 * w1; w2 *= w2 * w2;      // (soft windows: no edge to them)
          col += (mix(uColA, vec3(1.0), 0.55) * 0.190 * w1 + mix(uColB, vec3(1.0), 0.20) * 0.055 * w2) * keep * (1.0 - 0.75 * ss(0.095, 0.055, abs(vUv.x - 0.5)) * ss(0.36, 0.44, vUv.y) * ss(0.60, 0.55, vUv.y)) * mix(1.25, 0.45, so.y) * so.x; }`,
    bodyMain: GOLD_FN + `
  const vec3 K1 = vec3(-0.50, 0.62, 0.60), K2 = vec3(0.72, 0.30, 0.62);
  float sat(float x) { return clamp(x, 0.0, 1.0); }
  // one feather of row n: x = across (-1..1 at its edge), y = 0 root .. 1 tip, z = how far inside its edge (below 0 outside), w = its own number
  vec4 feather(float u, float a, float n) {
    float t = (u - n) / 1.85, c = a * 5.1 + 0.5 * mod(n, 2.0), s = (fract(c) - 0.5) * 2.0, w = 1.12 * pow(max(1.0 - pow(sat(t), 2.2), 0.0), 0.72);
    return vec4(s / max(w, 0.05), t, w - abs(s) - 3.0 * max(t - 1.0, 0.0), hash1(vec3(floor(c), n, 3.0)));
  }
  // its light: curved glass, dark at the root where the one above covers it, silver where it turns to the light, a fine quill
  vec3 plume(vec4 F, float under, vec3 N, vec3 V, vec3 side3, vec3 out3, vec3 k1, vec3 k2, vec3 pearl, vec3 cool, float r, float du, float da) {
    float x = clamp(F.x, -1.0, 1.0), y = sat(F.y); vec3 fn = normalize(N + side3 * x * 0.80 + out3 * (y - 0.30) * 0.75), R = reflect(-V, fn);
    float d1 = sat(dot(fn, k1)), d2 = sat(dot(fn, k2)), sp = pow(sat(dot(R, k1)), 22.0), sp2 = pow(sat(dot(R, k2)), 16.0), broad = 0.30 + 0.95 * sat(dot(N, k1));
    float fy = max(du * 0.54, 1e-4), bw = sat(0.035 / fy - 0.30), barb = mix(0.5, 0.5 + 0.5 * sin((y + abs(x) * 0.34) * 88.0 + F.w * 20.0), bw), aw = da * 10.2 + 1e-4;
    float edge = 1.0 - smoothstep(0.0, 0.07 + 1.2 * aw, F.z), quill = 1.0 - smoothstep(0.012, 0.035 + aw, abs(x) * (0.35 + 0.65 * y)), lift = smoothstep(0.30, 1.0, y), wave = exp(-pow((r - 1.0 - 3.4 * fract(uTime * 0.15)) / 0.30, 2.0)) * (0.30 + 0.70 * uBass);
    vec3 c = mix(cool, pearl, 0.25 + 0.55 * d1) * (0.008 + 0.17 * d1 * d1 * d1 + 0.045 * d2 * d2) * (0.50 + 0.50 * barb) * (0.25 + 0.95 * lift);
    c += pearl * (0.55 * sp + 0.20 * sp2) * (0.40 + 0.60 * barb) * (0.30 + 0.70 * lift);
    c += mix(cool, pearl, d1) * edge * lift * (0.05 + 0.60 * d1 * d1 + 0.22 * d2 * d2) + pearl * quill * (0.03 + 0.16 * d1) * (1.0 - 0.5 * y);
    c += mix(cool, vec3(1.0), 0.30) * wave * (0.26 * edge * lift + 0.20 * quill + 0.05 * barb * lift) * uCharge * wakeK();      // a slow breath of light runs down the feathers with the bass
    return c * broad * (1.05 + 0.45 * F.w) * (1.0 - 0.90 * under);
  }
  uniform vec2 uDrop;
  void main() {
    if (uForm < 0.999) { float q = hash1(floor(vL * 38.0) + 3.0); if (q > uForm * 1.15 - 0.10) discard; }
    vec3 N = normalize(vN), V = normalize(uCam - vW), k1 = normalize(K1), k2 = normalize(K2), col = vec3(0.0); if (dot(N, V) < 0.0) N = -N;
    vec2 p = vL.xy, q = vec2(p.x, (p.y + 1.72) * 1.12); float ax = abs(p.x), front = ss(0.05, 0.55, normalize(vN).z), r = length(q), a = atan(q.x, -q.y), px = fwidth(r) + 1e-4;
    vec3 pearl = mix(uColB, vec3(0.95, 0.95, 1.10), 0.55), cool = mix(uColA, vec3(0.55, 0.65, 1.3), 0.35), out3 = normalize(vec3(sin(a), -cos(a), 0.0)), side3 = vec3(cos(a), sin(a), 0.0);
    // the head's shadow on the neck and on the breast
    vec2 cs = (p - vec2(0.16, -1.72) - uChin * 0.55 * (1.0 - bendK(p.y))) / vec2(0.98, 0.98); float shade = mix(0.06, 1.0, ss(0.42, 1.22, length(cs))) * mix(0.12, 1.0, ss(-1.46, -2.26, p.y + 0.10 * ax));
    if (r < 1.06) {
      // the neck: his skin, with its two muscles, the hollow between the collar bones
      vec3 gN = vec3(-reliefD(p) * vec2(ss(0.0, 0.07, ax), 1.0), 0.0) * front, Nb = normalize(N + bentM(vL.y) * gN / max(length(uModel[0].xyz), 1e-5)); float hol = mix(1.0, 1.0 - 0.62 * g2(ax, 0.13) * g2(p.y + 2.80, 0.13), front);
      col = skinAt(Nb, V, vec2(vL.x + 0.6 * vL.z, vL.y) * 1.7, vec2(vL.x - 0.4 * vL.z, vL.y) * 0.47 + 0.3, 0.8, hol * mix(0.10, 1.0, shade) * mix(1.0, 0.35, ss(0.55, 0.80, r)), 0.0);
      col = mix(col, dot(col, vec3(0.30, 0.45, 0.25)) * vec3(1.00, 0.62, 2.00), 0.30) * mix(0.62, 1.0, max(N.z, 0.0));
    }
    // the mantle
    float R0 = 1.04, fall = mix(0.30, 1.0, ss(-4.9, -2.9, vL.y));                                       // (it sinks into the dark toward the bottom of the picture: the face stays the brightest thing)
    if (r > R0) {
      float u = log(r / R0) / 0.235 + 0.72, n = floor(u); vec4 A = feather(u, a, n - 1.0), B = feather(u, a, n); float du = fwidth(log(r / R0)) / 0.235, da = fwidth(a), soft = min(du + da * 5.1, 0.25) + 0.012, on = ss(-soft, soft, A.z);
      vec3 cB = vec3(0.0), cA = vec3(0.0), so = mix(vec3(1.0, 0.5, 0.5), texture(uSkinO, p * 0.9).rgb, uMap);
      if (on < 0.999) cB = plume(B, exp(-max(-A.z, 0.0) * 5.0), N, V, side3, out3, k1, k2, pearl, cool, r, du, da);      // (a feather that is not seen here is not worked out)
      if (on > 0.001) cA = plume(A, 0.0, N, V, side3, out3, k1, k2, pearl, cool, r, du, da);
      vec3 pl = mix(cB, cA, on); col = pl * fall * (1.0 - 0.72 * ss(1.25, 2.6, r)) * mix(0.55, 1.0, ss(0.30, 1.0, shade)) * mix(0.72, 1.18, so.z) * vec3(0.27, 0.27, 0.36) + cool * 0.0012;
    }
    // a drop: a front of light runs down the feathers from under the collar; it lights each feather's own relief, so the eye sees feathers and not a flash
    if (r > R0 && uDrop.y > 0.0) { float d = uDrop.x * 4.6 - (r - R0), w = uDrop.y * (d > 0.0 ? 0.28 + 0.72 * exp(-d * 1.1) : exp(-d * d * 5.0)); col += col * 1.3 * w + (cool * 0.5 + pearl * 0.08) * dot(col, vec3(0.5)) * 2.4 * w + cool * 0.010 * w; }
    // the collar: a rounded band between two fine beads, cut with a row of small rays; it lies ON the feathers and on the neck, so both are dark beside it
    float h = (r - 0.93) / 0.115, lip = min(abs(r - 0.80), abs(r - 1.055)), in1 = 1.0 - ss(1.0, 1.0 + px / 0.115, abs(h)), in2 = 1.0 - ss(0.018, 0.018 + px, lip), on = sat(in1 + in2);
    col *= 1.0 - 0.80 * exp(-max(max(0.79 - r, r - 1.07), 0.0) * 14.0);
    if (on > 0.0) {
      float cut = fract(a * 9.55) - 0.5, ray = ss(0.0, 0.05 + fwidth(a) * 9.55, abs(cut) - 0.30 * (1.0 - abs(h)) * step(abs(h), 0.8));
      vec3 gn = normalize(N + out3 * h * 0.95 * in1 + side3 * sign(cut) * (1.0 - ray) * 0.55);
      col = mix(col, wornGold(gn, V, p * 2.3, uInlay, mix(0.30, 1.0, ray) * mix(0.35, 1.0, shade), g2(abs(h) - 0.85, 0.12), 1.0), on);
    }
    // its crystal, hung in the middle: dark glass, lit from inside
    vec2 g3 = vec2(vL.x, vL.y + 2.80); float dg = abs(g3.x) / 0.125 + abs(g3.y) / 0.215;
    if (dg < 1.45 && front > 0.0) {
      float ins = 1.0 - ss(0.97, 1.03, dg), fr = (1.0 - ss(1.36, 1.42, dg)) * (1.0 - ins), face = 0.45 + 0.55 * step(0.0, g3.x * g3.y) + 0.35 * step(g3.x, 0.0);
      col = mix(col, wornGold(normalize(N + vec3(g3 * 3.0, 0.0)), V, p * 2.3, uInlay, 1.0, 0.6, 0.5), fr);
      col = mix(col, uGem * face * (0.16 + 0.10 * uBeat + 0.40 * uGemK + 0.45 * uDrop.y) + mix(uGem, vec3(1.0), 0.6) * exp(-dg * dg * 9.0) * 0.35, ins);
    }
    col += mix(cool, pearl, ss(-0.4, 0.4, N.x)) * pow(1.0 - sat(dot(N, V)), 3.0) * 0.012 * ss(-5.6, -2.6, vL.y) * step(R0, r);
    o = vec4(col * (0.20 + 0.80 * uCharge) * (1.0 + 0.5 * uHype.z) * uGain, 1.0);
  }`,
  };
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
    S = { G, pRb: null, rb: null, pGold: null, dia: null, data: new Float32Array(MAXV * 8), idx: new Uint16Array(MAXV), n: 0, m: 0, rnd, roots: [], arcs: [], arcAcc: 0, nArc: 0, glow: null, glowData: new Float32Array(3 * 8), gemK: 0, flares: -1, lastT: null, off: { gear: false, glow: false, rings: false, diadem: false }, failed: '' };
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
    const D = S.data, I = S.idx, c0 = c[0], c1 = c[1], c2 = c[2]; let pl = 0;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), x = PX[i * 3], y = PX[i * 3 + 1], z = PX[i * 3 + 2];
      const tx = PX[i1 * 3] - PX[i0 * 3], ty = PX[i1 * 3 + 1] - PX[i0 * 3 + 1], tz = PX[i1 * 3 + 2] - PX[i0 * 3 + 2], vx = cam[0] - x, vy = cam[1] - y, vz = cam[2] - z;
      let ax = ty * vz - tz * vy, ay = tz * vx - tx * vz, az = tx * vy - ty * vx; const l = len3(ax, ay, az) || 1e-9, w = PW[i] / l; ax *= w; ay *= w; az *= w;
      if (S.n + 2 > MAXV) return;
      const lt = S.pose ? PL[i] * offBody(S.pose, x, y, z) : PL[i], v = S.n; S.n += 2; let q = v * 8;
      D[q] = x + ax; D[q + 1] = y + ay; D[q + 2] = z + az; D[q + 3] = 1; D[q + 4] = c0; D[q + 5] = c1; D[q + 6] = c2; D[q + 7] = lt; q += 8;
      D[q] = x - ax; D[q + 1] = y - ay; D[q + 2] = z - az; D[q + 3] = -1; D[q + 4] = c0; D[q + 5] = c1; D[q + 6] = c2; D[q + 7] = lt;
      if (i > 0 && (lt > 0.004 || pl > 0.004)) { let m = S.m; if (m + 6 > MAXV) return; I[m++] = v - 2; I[m++] = v - 1; I[m++] = v; I[m++] = v - 1; I[m++] = v + 1; I[m++] = v; S.m = m; }
      pl = lt;
    }
  }
  // how wide his body is at a height (eye distances, body space): the lightning lives beside it and above it, never on it
  const WIDE = [[-0.95, 0.56], [-1.95, 0.76], [-2.17, 1.06], [-2.33, 1.49], [-2.48, 1.96], [-2.67, 2.35], [-2.94, 2.64], [-4.5, 3.1], [-12, 3.3]];
  /** 1 = clear of his neck and feathers, 0 = on them. P = the body's pose (mask-cables.js, bodyPose), a point in the world */
  function offBody(P, x, y, z) {
    const on = (m, a) => { const dx = x - m[12], dy = y - m[13], dz = z - m[14]; return (dx * m[a] + dy * m[a + 1] + dz * m[a + 2]) / (m[0] * m[0] + m[1] * m[1] + m[2] * m[2]); };
    const ly = on(P.chest, 4); if (ly > -0.80) return 1;
    const q = clamp01((ly + 2.2) / 0.95), k = q * q * (3 - 2 * q), ax = Math.abs(on(P.chest, 0) * (1 - k) + on(P.neck, 0) * k); let w = WIDE[0][1];
    for (let i = 1; i < WIDE.length; i++) if (ly < WIDE[i - 1][0]) { const a = WIDE[i - 1], b = WIDE[i]; w = a[1] + (b[1] - a[1]) * Math.min(1, (a[0] - ly) / (a[0] - b[0])); }
    const u = clamp01((ax - w - 0.02) / 0.22), out = u * u * (3 - 2 * u), top = clamp01((ly + 0.95) / 0.15); return Math.max(out, top);
  }
  /** a jagged line from a to b (world): n points into PX; the jag is `amp` of its length, new every `tick` */
  function jag(a, b, n, amp, seed, tick, C) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-6;
    const k0 = Math.floor(tick), kq = tick - k0, kf = kq * kq * (3 - 2 * kq), kg = 1 - kf;      // (it flows from one shape to the next: no jump, no flicker)
    // two directions across it
    let ux = -dy, uy = dx, uz = 0; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    const Z = C.z || (C.z = new Float64Array(n * 6));
    if (C.k !== k0 || C.seed !== seed) { C.k = k0; C.seed = seed; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const q = i * 6 + j, k = k0 + j; Z[q] = hash(seed + i * 7.31, k); Z[q + 2] = hash(seed * 1.7 + (i >> 1) * 3.1, 500 + k); Z[q + 4] = hash(seed * 2.3 + i * 5.7, 900 + k); } }
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), q = i * 6, env = Math.sin(Math.PI * Math.min(1, u * 1.15)) * len * amp;
      const j1 = (Z[q] * kg + Z[q + 1] * kf - 0.5) * 2 + (Z[q + 2] * kg + Z[q + 3] * kf - 0.5) * 1.4, j2 = (Z[q + 4] * kg + Z[q + 5] * kf - 0.5) * 1.6;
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
    S.n = 0; S.m = 0; S.pose = X.pose || null;
    const a3 = [0, 0, 0], b3 = [0, 0, 0], tick = t * 1.6;
    for (let r = 0; r < S.roots.length; r++) {
      const R = S.roots[r], cyc = t * R.sp + R.ph, turn = Math.floor(cyc), u01 = cyc - turn, envl = Math.pow(Math.sin(Math.PI * u01), 1.5);
      if (R.c < 0 || turn !== R.turn) { R.turn = turn; R.c = Math.floor(rnd() * rig.count); R.node = 2 + Math.floor(rnd() * (N - 3)); const an = rnd() * 6.283; R.ax = Math.cos(an); R.ay = Math.sin(an) - 0.55; R.seed = rnd() * 99; }
      if (R.node > reach) continue;
      node(R.c, R.node, a3);
      // away from the head, and a little down (spirit energy sinks like smoke)
      let ox = a3[0] - centre[0] + R.ax * s0 * 1.2, oy = a3[1] - centre[1] + R.ay * s0 * 1.2; const ol = Math.hypot(ox, oy) || 1; ox /= ol; oy /= ol;
      const len = R.len * s0 * (0.75 + 0.4 * A.bass + 0.5 * surge);
      b3[0] = a3[0] + ox * len + Math.sin(t * 0.9 + R.seed) * 0.16 * len; b3[1] = a3[1] + oy * len + Math.cos(t * 0.7 + R.seed * 1.3) * 0.16 * len; b3[2] = a3[2] + Math.sin(t * 0.5 + R.seed * 2.1) * 0.25 * len;
      const n = 14, li = K * wk * envl * (0.34 + 0.5 * A.high + 0.9 * surge + 0.3 * heat), w0 = 0.011 * s0;
      jag(a3, b3, n, 0.085, R.seed, tick + r, R.z || (R.z = {}));
      for (let i = 0; i < n; i++) { const u = i / (n - 1); PW[i] = w0 * (1 - 0.65 * u); PL[i] = li * Math.pow(1 - u, 0.8) * Math.min(1, i * 0.7); }
      ribbon(S, n, r % 3 ? cw : cb, cam);
      // two forks
      for (let f = 0; f < 2; f++) {
        const k = Math.round(R.fork[f] * (n - 1)), fa = [PX[k * 3], PX[k * 3 + 1], PX[k * 3 + 2]], sgn = f ? 1 : -1, fl = len * (0.42 - 0.12 * f);
        const fb = [fa[0] + (ox * 0.55 - oy * 0.83 * sgn) * fl, fa[1] + (oy * 0.55 + ox * 0.83 * sgn) * fl, fa[2] + (hash(R.seed, f + 3) - 0.5) * fl];
        KEEP.set(PX.subarray(0, n * 3));
        jag(fa, fb, 8, 0.12, R.seed + 31 * (f + 1), tick + r, f ? R.z2 || (R.z2 = {}) : R.z1 || (R.z1 = {}));
        for (let i = 0; i < 8; i++) { const u = i / 7; PW[i] = w0 * 0.7 * (1 - 0.7 * u); PL[i] = li * 0.7 * (1 - u) * Math.pow(1 - R.fork[f], 0.8); }
        ribbon(S, 8, cw, cam); PX.set(KEEP.subarray(0, n * 3));
      }
    }
    // ---- 3. the arcs: lightning that jumps from cable to cable, (the highs, a kick, a surge, the hype)
    S.arcAcc += dt * (1.5 + 4 * A.high + 12 * surge + 3 * heat + 5 * fire + 4 * cosmic) * e;      // (each one swells and fades within about a second)
    if (S.arcAcc > 8) S.arcAcc = 8;
    while (S.arcAcc >= 1) { S.arcAcc -= 1; if (S.arcs.length >= MAXARC) break; const c0 = Math.floor(rnd() * rig.count), hop = 1 + Math.floor(rnd() * 3), c1 = (c0 + (rnd() < 0.5 ? hop : rig.count - hop)) % rig.count; S.arcs.push({ c0, c1, i0: 1 + Math.floor(rnd() * (N - 2)), i1: 1 + Math.floor(rnd() * (N - 2)), t0: t, life: 0.55 + 0.6 * rnd(), seed: rnd() * 99, k: 0.55 + 0.6 * rnd() }); }
    for (let q = S.arcs.length - 1; q >= 0; q--) {
      const a = S.arcs[q], age = (t - a.t0) / a.life; if (!(age >= 0 && age < 1)) { S.arcs.splice(q, 1); continue; }
      if (a.i0 > reach || a.i1 > reach) continue;
      node(a.c0, a.i0, a3); node(a.c1, a.i1, b3);
      const len = Math.hypot(b3[0] - a3[0], b3[1] - a3[1], b3[2] - a3[2]); if (len > 3.4 * s0) continue;        // (never a line right across the face)
      const n = 12, li = K * wk * a.k * Math.sin(Math.PI * age) * (0.75 + 0.5 * A.high);
      jag(a3, b3, n, 0.11, a.seed, t * 2.4, a.z || (a.z = {}));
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
    if (S.m) {
      if (!S.pRb) makeRb(S, G, gl);
      S.pRb.use().u('uViewProj', vp).u('uGain', 1);
      gl.bindVertexArray(S.rb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, S.rb.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, S.data.subarray(0, S.n * 8)); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, S.idx.subarray(0, S.m)); gl.drawElements(gl.TRIANGLES, S.m, gl.UNSIGNED_SHORT, 0);
    }
  }

  /** the energy's ribbon program and its buffer (once per Mask) */
  function makeRb(S, G, gl) {
    S.pRb = G.program(RB_VS, RB_FS);
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, MAXV * 32, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, MAXV * 2, gl.DYNAMIC_DRAW); S.rb = { vao, buf };
    gl.bindVertexArray(null);
  }
  // ---- the diadem: a white-gold band that lies where his live forehead ends (it follows his own points, so it fits every
  // face), with a row of small gold leaves that stands on it, tall beside the crest, low at the temples (the mantle's feathers again). It stands in for the shared gear's brow band,
  // which sinks into most foreheads until only odd blue boxes are left of it (BROW: that band's place in the gear's list)
  const BROW = { gold: 79932, from: 14712, to: 16740 };
  const TOPLINE = [127, 162, 21, 54, 103, 67, 109, 10, 338, 297, 332, 284, 251, 389, 356], NB = 113, RAYS = 14, ROWS = 9, SEC = [[-0.080, -0.03], [-0.082, 0.040], [-0.066, 0.058], [-0.046, 0.036], [0.046, 0.040], [0.066, 0.062], [0.082, 0.044], [0.080, -0.03]], NS = SEC.length;
  const DV = new Float32Array((NB * NS + RAYS * ROWS * 10) * 6), DP = new Float32Array(NB * 12);
  const LEAFW = Array.from({ length: ROWS }, (_, m) => 0.03 + 0.97 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(0.10 + 0.90 * m / (ROWS - 1), 0.80))), 0.85));      // how wide a leaf is on its way up
  function diademIndex() {
    const idx = []; for (let i = 0; i + 1 < NB; i++) for (let k = 0; k + 1 < NS; k++) { const a = i * NS + k, b = a + NS; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    for (let r = 0; r < RAYS; r++) for (let m = 0; m < ROWS - 1; m++) for (let k = 0; k < 10; k += 2) { const a = NB * NS + (r * ROWS + m) * 10 + k, b = a + 10; idx.push(a, a + 1, b + 1, a, b + 1, b); }
    return idx;
  }
  function makeDiadem(S, G, gl, P) {
    const idx = diademIndex();
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const buf = G.buffer(DV, true); G.attrib(P.solid, 'aPos', buf, 3, { stride: 24, offset: 0 }); G.attrib(P.solid, 'aNrm', buf, 3, { stride: 24, offset: 12 }); G.attrib(P.solid, 'aMat', G.buffer(diademKind()), 2);
    const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
    S.dia = { vao, buf, n: idx.length }; return S.dia;
  }
  /** what each point of the diadem is: 0 the band, 1 a leaf; and how far up it is (the band's lower edge 0 .. upper edge 1, a leaf's root 0 .. tip 1). It never changes */
  function diademKind() {
    const K = new Float32Array((NB * NS + RAYS * ROWS * 10) * 2); let o = 0; for (let i = 0; i < NB; i++) for (let k = 0; k < NS; k++) { K[o++] = 0; K[o++] = clamp01((SEC[k][0] + 0.082) / 0.164); }
    for (let r = 0; r < RAYS; r++) for (let m = 0; m < ROWS; m++) for (let k = 0; k < 10; k++) { K[o++] = 1; K[o++] = m / (ROWS - 1); } return K;
  }
  /** the band's and the rays' points from his forehead (head space), into DV */
  const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z), CUT = [0, 0.40, 0, -0.40];
  function diademShape(co, SK) {
    const n = TOPLINE.length - 1, at = (i, k) => co[TOPLINE[Math.max(0, Math.min(n, i))] * 3 + k];
    for (let i = 0; i < NB; i++) {
      const f = i / (NB - 1) * n, j = Math.min(n - 1, Math.floor(f)), u = f - j, q = i * 12;
      for (let k = 0; k < 3; k++) { const a = at(j - 1, k), b = at(j, k), c = at(j + 1, k), d = at(j + 2, k); DP[q + k] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); }
      let ox = (DP[q] - SK.c[0]) / (SK.r[0] * SK.r[0]), oy = (DP[q + 1] - SK.c[1]) / (SK.r[1] * SK.r[1]), oz = (DP[q + 2] - SK.c[2]) / (SK.r[2] * SK.r[2]); const l = len3(ox, oy, oz) || 1; DP[q + 3] = ox / l; DP[q + 4] = oy / l; DP[q + 5] = oz / l;
    }
    for (let i = 0; i < NB; i++) {
      const q = i * 12, a = Math.max(0, i - 1) * 12, b = Math.min(NB - 1, i + 1) * 12; let tx = DP[b] - DP[a], ty = DP[b + 1] - DP[a + 1], tz = DP[b + 2] - DP[a + 2]; const l = len3(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      let ox = DP[q + 3], oy = DP[q + 4], oz = DP[q + 5]; const on = ox * tx + oy * ty + oz * tz; ox -= tx * on; oy -= ty * on; oz -= tz * on; const ol = len3(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol; DP[q + 3] = ox; DP[q + 4] = oy; DP[q + 5] = oz;      // (square to the band)
      let ux = oy * tz - oz * ty, uy = oz * tx - ox * tz, uz = ox * ty - oy * tx; const m = (len3(ux, uy, uz) || 1) * (uy < 0 ? -1 : 1); ux /= m; uy /= m; uz /= m;
      DP[q + 6] = ux; DP[q + 7] = uy; DP[q + 8] = uz; DP[q + 9] = tx; DP[q + 10] = ty; DP[q + 11] = tz;
      const w = 0.62 + 0.38 * Math.sin(Math.PI * i / (NB - 1));                         // (it narrows toward the temples)
      for (let k = 0; k < NS; k++) {
        const s = SEC[k], s0 = SEC[Math.max(0, k - 1)], s1 = SEC[Math.min(NS - 1, k + 1)], o = (i * NS + k) * 6; let nu = -(s1[1] - s0[1]), no = s1[0] - s0[0]; const e = Math.sqrt(nu * nu + no * no) || 1; nu /= e; no /= e;
        DV[o] = DP[q] + ux * s[0] * w + ox * s[1]; DV[o + 1] = DP[q + 1] + uy * s[0] * w + oy * s[1]; DV[o + 2] = DP[q + 2] + uz * s[0] * w + oz * s[1];
        const c = k === 3 || k === 4 ? CUT[(i + (k === 4 ? 1 : 0)) % 4] : 0, g = 1 / Math.sqrt(1 + c * c);      // (between its two edges it is cut like a cord)
        DV[o + 3] = (ux * nu + ox * no + tx * c) * g; DV[o + 4] = (uy * nu + oy * no + ty * c) * g; DV[o + 5] = (uz * nu + oz * no + tz * c) * g;
      }
    }
    let o = NB * NS * 6, q = 0;
    // one point of a leaf: where it is (up, out and along the band from its root) and the way it faces
    const put = (up, out, side, a, b, c) => {
      const nx = DP[q + 3] * c + DP[q + 9] * a + DP[q + 6] * b, ny = DP[q + 4] * c + DP[q + 10] * a + DP[q + 7] * b, nz = DP[q + 5] * c + DP[q + 11] * a + DP[q + 8] * b, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      DV[o] = DP[q] + DP[q + 6] * up + DP[q + 3] * out + DP[q + 9] * side; DV[o + 1] = DP[q + 1] + DP[q + 7] * up + DP[q + 4] * out + DP[q + 10] * side; DV[o + 2] = DP[q + 2] + DP[q + 8] * up + DP[q + 5] * out + DP[q + 11] * side;
      DV[o + 3] = nx / l; DV[o + 4] = ny / l; DV[o + 5] = nz / l; o += 6;
    };
    for (let r = 0; r < RAYS; r++) {
      const half = r % (RAYS / 2), right = r >= RAYS / 2, f = 0.386 - 0.0485 * half, i = Math.round((right ? 1 - f : f) * (NB - 1)), L = 0.36 - 0.026 * half, lean = (right ? 1 : -1) * 0.075, hw = 0.080 - 0.0040 * half, TH = 0.026; q = i * 12;
      // a real leaf, cast in gold: it rises from behind the band, swells and closes to a point; a ridge down its middle, each half
      // rounded away from the ridge, an edge you can see and a back
      for (let m = 0; m < ROWS; m++) {
        const t = m / (ROWS - 1), wd = LEAFW[m], w = hw * wd, up = 0.02 + (L + 0.02) * t, out = -0.004 + 0.016 * Math.min(1, t * 3) + 0.10 * t * t * L + 0.020 * Math.sin(Math.PI * t), side = lean * t * t, b = 0.30 * (t - 0.35);
        const mo = out + 0.042 * wd * Math.min(1, 0.15 + 2.6 * t), s0 = side - w, s1 = side + w, bo = out - TH;
        put(up, out, s0, -0.80, b, 1); put(up, mo, side, -0.34, b, 1); put(up, mo, side, 0.34, b, 1); put(up, out, s1, 0.80, b, 1);      // the two halves
        put(up, bo, s0, -1, b, 0); put(up, out, s0, -1, b, 0); put(up, out, s1, 1, b, 0); put(up, bo, s1, 1, b, 0);                       // its edges
        put(up, bo, s1, 0, 0, -1); put(up, bo, s0, 0, 0, -1);                                                                             // its back
      }
    }
    return DV;
  }
  function diadem(S, X) {
    const { gl, P, gpu, look } = X, D = S.dia || makeDiadem(S, X.G, gl, P), SK = root.VTCableRig.SKULL; diademShape(X.core.coarse, SK);
    X.solid(goldOf(S, X.G)).u('uMetal', look.crown).u('uWag', [0, 0, 0, 0]);
    gl.bindVertexArray(D.vao); gl.bindBuffer(gl.ARRAY_BUFFER, D.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, DV); gl.drawElements(gl.TRIANGLES, D.n, gl.UNSIGNED_SHORT, 0);
  }
  /** its worn gold (once per Mask) */
  const goldOf = (S, G) => S.pGold || (S.pGold = G.program(MC.SRC.SOLID_VS, MC.SRC.ownFS(GOLD_MAIN)));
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
      if (!S.pRb && !S.off.glow) { try { makeRb(S, W.G, gl); } catch (e) { trouble(S, 'glow', e); } }
      if (!S.glow && W.P && W.P.glow) { try { makeGlow(S, W.G, gl, W.P.glow); } catch (e) { trouble(S, 'rings', e); } }
      if (!S.dia && !S.off.diadem && W.P && W.P.solid) { try { goldOf(S, W.G); makeDiadem(S, W.G, gl, W.P); } catch (e) { trouble(S, 'diadem', e); } }
      const EB = root.VTEtherealBind; if (EB && EB.warm) { try { EB.warm(W.G); } catch (e) { /* its stream says so itself, in its own frame */ } }
      return true;
    },
    /** the gear, in place of the shared one (the solid program is in use, its uniforms set; the shared gear's VAO stays bound) */
    gear(X) {
      const gl = X.gl, R = X.gpu.ranges || {}, headN = (R.bust || [0, 0])[0], S = stateOf(X.G), m = X.look.metal, Q = X.Q ? X.Q.gear : X.P.solid;
      const g0 = R.gold, p0 = R.pipe, mEnd = g0 && p0 && g0[0] === 0 && p0[0] === g0[1] ? p0[0] + p0[1] : 0;
      if (!S.off.gear && mEnd > 0 && mEnd <= headN) {
        try {
          Q.u('uGain', X.gain * dimOf(X) * CREST).u('uMetal', m);
          const cut = g0[1] === BROW.gold && !S.off.diadem;                    // (the shared brow band is left out: the diadem below is in its place)
          gl.drawElements(gl.TRIANGLES, cut ? BROW.from : mEnd, gl.UNSIGNED_INT, 0);
          if (cut) gl.drawElements(gl.TRIANGLES, mEnd - BROW.to, gl.UNSIGNED_INT, BROW.to * 4);
          Q.u('uGain', X.gain * dimOf(X)).u('uMetal', m);
          if (headN > mEnd) gl.drawElements(gl.TRIANGLES, headN - mEnd, gl.UNSIGNED_INT, mEnd * 4);
          if (cut) { try { diadem(S, X); } catch (e) { trouble(S, 'diadem', e); } Q.use(); gl.bindVertexArray(X.gpu.gearVao); }
          return;
        } catch (e) { trouble(S, 'gear', e); Q.use().u('uGain', X.gain * dimOf(X)).u('uMetal', m); }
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
    a: [0.34, 0.40, 1.80], b: [0.92, 0.74, 1.78], eye: [0.30, 0.56, 2.50], eyeCore: [1.35, 1.35, 1.45], gem: [0.22, 0.58, 2.70],
    speck: [0.74, 0.84, 1.0],                     // (a dark blue chrome: his crest is a dark plate that holds a glowing crystal, not a silver shield)
    tone: { shade: [0.0004, 0.0003, 0.0020], shade2: [0.0007, 0.0005, 0.0030], key: [0.74, 0.76, 1.0], accent: [0.86, 0.80, 1.0] },
    // round 8: the lit head of Quantum Flow in this look's own colours (js/v9/mask-cables.js, sculpt): dark glassy blue-violet skin, cool plum lips, an iris full of light. body 4 = it brings its own surfaces (OWN)
    sculpt: { skin: [0.0086, 0.0070, 0.0212], eye: [0.20, 0.46, 2.10], inlay: [0.62, 0.40, 0.15], lip: [0.150, 0.036, 0.135], tooth: [0.52, 0.51, 0.58], tongue: [0.085, 0.020, 0.075], white: [0.155, 0.180, 0.320], flesh: [0.095, 0.035, 0.120], irisK: 0.95, body: 4, drop: 1, raiseBrow: 1.35, restSmile: 0.22, smileBrow: 0.55, own: OWN },
    ring: [0.40, 0.42, 1.10], metal: [0.100, 0.095, 0.140], eyeY: 1.40, lidTop: 0.80, eyeTilt: 0.05, dust: true, speckK: 2.0, crown: [0.62, 0.40, 0.15],
    bloom: 0.19,
    hooks,
  };
  if (Array.isArray(V9.STYLES) && !V9.STYLES.includes(NAME)) V9.STYLES.push(NAME);
  const API = root.VTMaskEthereal = { NAME, GOLD_MAIN, OWN, diademShape, diademKind, diademIndex, LEAVES: RAYS, BROW, offBody, preload, give, gear: GEAR, RB_FS, stats: (G) => { const S = STATE.get(G); return S ? { verts: S.n, arcs: S.nArc, roots: S.roots.length, off: { ...S.off }, failed: S.failed } : null; } };
})(typeof globalThis !== 'undefined' ? globalThis : self);
