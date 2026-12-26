// V9 SPECTRAL SCARECROW: a Mask look of its own (his board: "Spectral Scarecrow: smoke, particle, gesture system").
//   A face made of drifting white-grey SMOKE: thousands of fine wisps (thin ribbons that stream along one smooth,
//   domain-warped flow, so neighbours run side by side and read as silk sheets of smoke, not as dots), over a soft
//   smoke body shaded on his own tracked face; HOLLOW dark sockets under a scowling brow, a hollow nose and mouth;
//   wild hair and a long beard of smoke; a smoke body that trails away below; golden STRAW bristling from the head,
//   the beard and the body; orange EMBERS. No blue anywhere: the smoke is a warm neutral grey.
//   - his face drives it: every wisp is rooted on his live face mesh (the same position texture the particle looks
//     use), so the mouth opens, the jaw and the brows move, a blink fills a socket with smoke, and two small embers
//     deep in the sockets look where he looks.
//   - the music: the level thickens the smoke and speeds its flow, a kick throws embers, the highs rustle the straw.
//   - a big hit (the drop) = PHANTOM FORM: the face hollows into a screaming skull of smoke (sockets widen, the jaw
//     drops, the cheeks sink, the hair streams up) and comes back.
//   - on / off = ASH REASSEMBLY: the face bursts into embers and reforms out of them (its own change, about 1.6 s).
//   - no full-frame flash of any kind (nothing here touches the flash ledger because nothing here flashes).
// The smoke between his hands is the hands layer's effect 'scarecrow-smoke' (js/v9/fx-scarecrow.js).
//
// HOW IT IS SWITCHED: loaded AFTER js/v9/mask-cables.js (and the cable looks), it takes window.VTMaskV9's place with
// one more style in the list, 'scarecrow'. Every other style goes through untouched: with this look off the Mask
// makes exactly the graphics calls it made before, and nothing here is made, loaded or compiled until it is picked.
// FREEZE GUARD: a throw while it draws skips its part of that frame and puts the graphics state back; after three
// throws the look steps aside for the session (the classic Mask shows), said once in the console.
(function (root) {
  'use strict';
  const Prev = root.VTMaskV9;
  if (!Prev || typeof Prev.create !== 'function' || typeof Prev.buildCore !== 'function') return;      // without the Mask's styles there is nothing to add to
  const NAME = 'scarecrow', EFFECT = 'scarecrow-smoke';
  const HERE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/js\/v9\/[^/]*$/, 'mask/v9/') : 'mask/v9/';
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  // the look's light (linear). SMOKE is a warm neutral: red >= green >= blue, always.
  const SMOKE = [1.0, 0.965, 0.915], STRAW = [1.0, 0.56, 0.13], EMBER = [1.0, 0.26, 0.03];
  const TONE = { shade: [0.020, 0.017, 0.014], shade2: [0.030, 0.024, 0.018], key: [1.0, 0.95, 0.88], accent: [1.0, 0.62, 0.20] };
  const LOOK = { label: 'Spectral Scarecrow', effect: EFFECT, smoke: SMOKE, straw: STRAW, ember: EMBER, tone: TONE };
  const SEG = 20;                                           // segments along one wisp
  const COUNTS = { face: 5000, hair: 1950, beard: 1560, body: 1100, straw: 560, embers: 760 };
  const UP_IN = [191, 80, 81, 82, 13, 312, 311, 310, 415], UP_OUT = [185, 40, 39, 37, 0, 267, 269, 270, 409], LO_IN = [324, 318, 402, 317, 14, 87, 178, 88, 95], LO_OUT = [375, 321, 405, 314, 17, 84, 181, 91, 146];
  const mulberry = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform mat4 uModel, uViewProj; uniform vec3 uCam;
  uniform float uTime, uFlowT, uLevel, uBass, uHigh, uBeat, uGain, uForm, uPhantom, uDens, uKickE, uMouthY, uAsh;
  const vec3 SMOKE = vec3(1.0, 0.965, 0.915), STRAW = vec3(1.0, 0.56, 0.13), EMBER = vec3(1.0, 0.26, 0.03);
  float hash1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  vec3 hash3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453123); }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  // PHANTOM FORM: the jaw drops (jw = how much of the jaw a point is), the cheeks draw in, the skull grows long
  vec3 phantom(vec3 p, vec3 rest, float jw) {
    float ph = uPhantom;
    p.y -= ph * 0.62 * jw;
    p.x *= 1.0 - 0.13 * ph * smoothstep(-0.25, -1.25, rest.y) * (1.0 - 0.5 * jw);
    p.y += ph * 0.10 * smoothstep(0.2, 1.0, rest.y);
    return p;
  }`;
  // one smooth flow for every wisp (a sum of slow waves: cheap, and smooth in space, so neighbours stay side by side)
  const FLOW = `
  vec3 flow(vec3 q, float t) {
    return vec3(sin(q.y * 1.31 + t) + sin(q.z * 1.73 - t * 0.71 + q.x * 0.53) + 0.5 * sin(q.y * 2.9 - t * 1.3 + q.z),
                sin(q.z * 1.13 - t * 0.83) + sin(q.x * 1.91 + t * 0.61 + q.y * 0.41) + 0.5 * sin(q.x * 3.1 + t * 1.1),
                sin(q.x * 1.49 + t * 0.53) + sin(q.y * 2.11 - t * 0.89 + q.z * 0.63) + 0.5 * sin(q.z * 2.7 + t * 0.9 + q.x));
  }`;
  // ---------------------------------------------------------------- the wisps (and the straw): instanced ribbons
  // per corner: aS = (how far along 0..1, side -1 / +1). Per wisp: aA = (3 mesh points, 1 = rooted on his live face),
  // aB = (2 weights, 2 random), aC = (resting place, random), aD = (its way, kind), aE = (length, curl, width, light),
  // aF = (form light, feature line, how far it travels, its period), aG = (jaw, random, hollow, spare).
  // kind: 0 a wisp on the face, 1 hair, 2 beard, 3 the body below, 4 straw.
  const WISP_VS = HEAD + FLOW + `
  in vec2 aS; in vec4 aA, aB, aC, aD, aE, aF, aG;
  uniform sampler2D uPosTex, uNrmTex; uniform float uAsp, uPx, uRes, uRustle, uStream; uniform vec4 uEye[2]; uniform vec3 uNose;
  out vec4 vCol; out float vV;
  vec4 fetch(sampler2D t, float id) { int i = int(id + 0.5); return texelFetch(t, ivec2(i & 127, i >> 7), 0); }
  vec3 P0, N0, D0; float kind, amp, sway;
  vec3 path(float u) {
    vec3 p = P0 + D0 * u + N0 * (0.012 + 0.10 * u * (kind < 0.5 ? 1.0 : 0.25));
    if (kind > 2.5) p.x += sway * (sin(p.y * 0.85 + uTime * 0.33) * 0.55 + sin(p.y * 0.37 - uTime * 0.21 + 1.3) * 0.35) * smoothstep(-2.2, -4.4, p.y);      // the body winds away in a slow S
    float g = amp * (1.0 - exp(-u * 1.1)) * (kind < 0.5 ? 0.8 : 1.5);
    p += flow(p * 1.05 + aC.w * 0.22 + vec3(0.0, -uFlowT * 0.21, 0.0), uTime * 0.31) * g;
    p += flow(p * 2.25 + 7.3, uTime * 0.47 + 2.0) * (g * 0.34);
    return p;
  }
  void main() {
    kind = aD.w; float s = aS.x, t = uTime, rr = aB.z, r2 = aB.w, r3 = aG.y;
    float b0 = aB.x, b1 = aB.y, b2 = 1.0 - b0 - b1;
    if (aA.w > 0.5) {
      vec4 p0 = fetch(uPosTex, aA.x), p1 = fetch(uPosTex, aA.y), p2 = fetch(uPosTex, aA.z);
      P0 = p0.xyz * b0 + p1.xyz * b1 + p2.xyz * b2;
      N0 = normalize(fetch(uNrmTex, aA.x).xyz * b0 + fetch(uNrmTex, aA.y).xyz * b1 + fetch(uNrmTex, aA.z).xyz * b2);
    } else { P0 = aC.xyz; N0 = vec3(0.0, 0.0, 1.0); }
    P0 = phantom(P0, aC.xyz, aG.x);
    vec3 dir = aD.xyz;
    if (kind < 0.5) { dir = dir - N0 * dot(dir, N0); dir = normalize(dir + 1e-4); }
    // PHANTOM FORM: the hair streams straight up, the beard is dragged down long
    float ph = uPhantom;
    if (kind > 0.5 && kind < 1.5) dir = normalize(mix(dir, vec3(dir.x * 0.25, 1.0, 0.1), 0.65 * ph));
    D0 = dir; amp = aE.y * (1.0 + 0.5 * uLevel + 0.6 * ph); sway = kind > 2.5 ? 1.0 : 0.0;
    // the transform: each wisp has its own moment to arrive, out of a wide shell of embers round the head
    float arrive = uForm * 1.55 - r2 * 0.55, kf = smoothstep(0.0, 1.0, clamp(arrive, 0.0, 1.0)), seen = smoothstep(0.0, 0.20, arrive);
    float len = aE.x * (0.25 + 0.75 * kf) * (1.0 + (kind > 0.5 && kind < 2.5 ? 0.55 * ph : 0.0) + (kind > 0.5 && kind < 3.5 ? 0.35 * uStream : 0.0));
    float u, lifeA = 1.0, born = 0.0;
    if (kind > 3.5) {
      // STRAW: stiff, straight, a little bent; it rustles with the highs (a shiver that grows toward its tip); some are snapped
      u = s * len;
      vec3 side = normalize(cross(dir, vec3(0.31, 0.2, 0.93)) + 1e-4), side2 = cross(dir, side);
      float bend = (r3 - 0.5) * 0.30, rus = uRustle * (0.5 + r2) * sin(t * (17.0 + 23.0 * rr) + rr * 61.0) + 0.012 * sin(t * (1.3 + rr) + r2 * 40.0);
      float kink = step(0.62, rr) * smoothstep(0.50 + 0.3 * r3, 0.56 + 0.3 * r3, s) * (s - 0.5 - 0.3 * r3);
      vec3 p = P0 + dir * u + side * (bend * s * s + rus * s * s + kink * (r2 - 0.3) * 1.3) * len + side2 * (kink * (r3 - 0.5) * 0.9 + rus * 0.6 * s * s) * len;
      vec3 pb = P0 + dir * (u + 0.03 * len) + side * (bend + rus) * (s + 0.03) * (s + 0.03) * len;
      p = phantom(p, p, 0.0) ; pb = phantom(pb, pb, 0.0);
      vec4 w = uModel * vec4(p, 1.0), wb = uModel * vec4(pb, 1.0);
      vec3 centre = (uModel * vec4(0.0, -0.45, -0.3, 1.0)).xyz, farP = centre + normalize(hash3(aC.xyz * 17.3 + rr) - 0.5) * (2.4 + 2.6 * r2);
      float grow = smoothstep(0.35, 1.0, kf);
      w.xyz = mix(mix(farP, (uModel * vec4(P0, 1.0)).xyz, kf), w.xyz, grow); wb.xyz = mix(w.xyz + vec3(0.0, 0.01, 0.0), wb.xyz, grow);
      { vec3 bo = normalize(w.xyz - centre + (hash3(aC.xyz * 5.3) - 0.5)) * uAsh * (0.6 + 2.6 * r2); w.xyz += bo; wb.xyz += bo; }
      vec4 c0 = uViewProj * w, c1 = uViewProj * wb;
      vec2 tg = (c1.xy / c1.w - c0.xy / c0.w) * vec2(uAsp, 1.0); tg = normalize(tg + vec2(1e-6, 0.0));
      float px = max(uPx * aE.z / c0.w * (1.0 - 0.55 * s), 0.85);
      c0.xy += vec2(-tg.y / uAsp, tg.x) * aS.y * px * uPx2() * c0.w;
      gl_Position = c0; vV = aS.y;
      // dry straw: gold with a paler lit side and darker joints, an ember glow at a tip now and then on a kick
      float shade = 0.45 + 0.55 * rr, joint = 0.65 + 0.35 * step(0.12, fract(s * (3.0 + 4.0 * r2) + r3));
      vec3 col = mix(STRAW * vec3(0.55, 0.42, 0.30), mix(STRAW, vec3(1.0, 0.80, 0.40), 0.40 * r2), shade) * joint * (0.55 + 0.75 * s);
      col += EMBER * 2.2 * uKickE * step(0.86, r3) * smoothstep(0.75, 1.0, s);
      col = mix(EMBER * 1.6, col, smoothstep(0.55, 1.0, kf));
      vCol = vec4(col * aE.w * seen * (0.30 + 0.30 * uHigh) * uGain, 1.0);
      return;
    }
    // SMOKE: the wisp is a window that travels out along its own line of the flow, fades in at the root and thins away
    float period = aF.w, cyc = uFlowT / period + rr, life = fract(cyc);
    float on = step(hash1(vec3(floor(cyc), rr * 91.0, r2 * 37.0)), uDens + 0.25 * aF.y);
    u = aF.z * life + s * len;
    lifeA = smoothstep(0.0, 0.16, life) * (1.0 - smoothstep(0.62, 1.0, life));
    vec3 p = path(u), pb = path(u + 0.02 + 0.03 * len);
    vec4 w = uModel * vec4(p, 1.0), wb = uModel * vec4(pb, 1.0);
    vec3 centre = (uModel * vec4(0.0, -0.45, -0.3, 1.0)).xyz, farP = centre + normalize(hash3(aC.xyz * 17.3 + rr) - 0.5) * (2.2 + 3.0 * r2), fromC = w.xyz - centre;
    vec3 sw = vec3(-fromC.y, fromC.x, 0.3) * (0.7 * sin(3.14159 * kf));
    w.xyz = mix(farP, w.xyz, kf) + sw; wb.xyz = mix(farP + vec3(0.0, 0.02, 0.0), wb.xyz, kf) + sw;
    // ASH REASSEMBLY: it bursts outward in a turning cloud and comes back
    vec3 burst = (normalize(fromC + (hash3(aC.xyz * 9.1 + r2) - 0.5) * 1.4) * (0.5 + 2.4 * r2 * r2) + vec3(-fromC.y, fromC.x, 0.0) * 0.5) * uAsh * (0.35 + 0.65 * r3);
    w.xyz += burst; wb.xyz += burst * (1.0 + 0.10 * (r3 - 0.3));
    vec4 c0 = uViewProj * w, c1 = uViewProj * wb;
    vec2 tg = (c1.xy / c1.w - c0.xy / c0.w) * vec2(uAsp, 1.0); tg = normalize(tg + vec2(1e-6, 0.0));
    float wide = aE.z, px0 = uPx * wide / c0.w * (0.55 + 0.9 * sin(3.14159 * clamp(s, 0.0, 1.0))), px = max(px0, 0.85);
    c0.xy += vec2(-tg.y / uAsp, tg.x) * aS.y * px * uPx2() * c0.w;
    gl_Position = c0; vV = aS.y;
    // how bright: its place on the face (the baked form light and the feature lines), folds of light along it, the taper
    float taper = smoothstep(0.0, kind < 0.5 ? 0.10 : 0.10 + 0.34 * aC.w, s) * pow(1.0 - s, kind < 0.5 ? 0.6 : 1.1);   // roots fade in at different lengths: no line where the hair and beard start
    float fold = 0.55 + 0.45 * sin(u * (7.0 + 5.0 * r2) + rr * 40.0 - uFlowT * 0.9) + 0.35 * pow(0.5 + 0.5 * sin(u * 23.0 + r3 * 50.0 + t * 0.7), 6.0);
    float light = aE.w * taper * fold * lifeA * on * seen * (px0 / px);
    // HOLLOW: no smoke in the sockets, the nose hole and (PHANTOM) the cheeks; a blink lets it back in
    float hol = 1.0;
    if (kind < 0.5) {
      vec3 pl = P0 + D0 * u;
      for (int e = 0; e < 2; e++) {
        vec2 d = pl.xy - uEye[e].xy; float inner = -sign(uEye[e].x) * d.x, browY = 0.115 - 0.34 * inner + 0.10 * ph;
        float q = length(d / vec2(0.43 + 0.08 * ph, 0.31 + 0.13 * ph)), inside = 1.0 - smoothstep(0.72, 1.12, q), cut = mix(smoothstep(browY + 0.05, browY - 0.03, d.y), 1.0, ph);
        hol *= 1.0 - inside * cut * mix(0.88, 1.0, max(uEye[e].w, ph));
      }
      vec2 dn = pl.xy - (uNose.xy + vec2(0.0, -0.06 - 0.05 * ph)); dn.x = abs(dn.x) - 0.055;
      hol *= 1.0 - (1.0 - smoothstep(0.6, 1.15, length(dn / vec2(0.075 + 0.05 * ph, 0.10 + 0.13 * ph)))) * (0.80 + 0.2 * ph);
      vec2 dc = vec2(abs(pl.x) - 0.60, pl.y + 0.80); hol *= 1.0 - (0.55 + 0.3 * ph) * (1.0 - smoothstep(0.45, 1.1, length(dc / vec2(0.25, 0.46))));
      hol *= 1.0 - 0.85 * aG.z * (1.0 - 0.5 * ph);
    }
    vec3 col = mix(SMOKE, vec3(1.0, 0.90, 0.80), 0.25 * r3) * light * hol;
    col *= 1.0 + 0.9 * ph * (kind < 0.5 ? 1.0 : 0.5);
    // out of embers: orange while it is on its way, smoke when it is home
    vec3 emb = (r3 > 0.55 ? EMBER * (0.5 + 1.3 * r3) : SMOKE * 0.10) * taper * seen * lifeA * (px0 / px) * aE.w * 3.0;
    col = mix(emb, col, smoothstep(0.55, 1.0, kf));
    col = mix(col, r3 > 0.62 ? EMBER * (0.06 + 2.6 * r2 * r2 * r2) * taper * lifeA * (px0 / px) * aE.w * 3.5 : col * 0.35, uAsh);
    if (max(col.r, col.g) < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    vCol = vec4(col * uGain, 0.0);
  }`.replace(/uPx2\(\)/g, '(2.0 / uRes)');
  const WISP_FS = `#version 300 es
  precision highp float; in vec4 vCol; in float vV; out vec4 o;
  void main() { float a = mix(exp(-vV * vV * 3.2), 1.0 - smoothstep(0.55, 1.0, abs(vV)), vCol.a); o = vec4(vCol.rgb * a, 1.0); }`;
  // ---------------------------------------------------------------- the smoke body on his face (his own mesh, shaded as smoke)
  const FACE_VS = HEAD + `
  in vec3 aPos, aNrm, aRest; in vec4 aMsk; in float aJaw;
  out vec3 vHead, vRest, vN, vW; out vec4 vMsk;
  void main() {
    vec3 p = phantom(aPos, aRest, aJaw) + aNrm * 0.004;
    vec4 w = uModel * vec4(p, 1.0); vHead = p; vRest = aRest; vN = mat3(uModel) * aNrm; vW = w.xyz; vMsk = aMsk;
    gl_Position = uViewProj * w;
  }`;
  const FACE_FS = HEAD + `
  in vec3 vHead, vRest, vN, vW; in vec4 vMsk; out vec4 o;
  uniform vec4 uEye[2]; uniform vec3 uNose; uniform float uVeilOver;
  float fbm(vec3 p) { return vnoise(p) * 0.54 + vnoise(p * 2.13 + 3.1) * 0.29 + vnoise(p * 4.41 + 7.7) * 0.17; }
  void main() {
    vec3 N = normalize(vN), V = normalize(uCam - vW); if (!gl_FrontFacing) N = -N;
    float nv = clamp(dot(N, V), 0.0, 1.0), ph = uPhantom;
    // the smoke streams DOWN the face from the brow and UP from it (a shear, so it never tears)
    vec3 q = vRest * vec3(5.6, 1.45, 5.6); q.y -= uFlowT * 0.14;
    vec3 wq = q + 1.85 * vec3(vnoise(q * 0.55 + 1.7 + uTime * 0.05), vnoise(q * 0.55 + 9.2), vnoise(q * 0.55 + 5.1 - uTime * 0.04));
    float n = fbm(wq), fil = pow(1.0 - abs(2.0 * n - 1.0), 6.0), body = smoothstep(0.22, 0.80, n);
    vec3 L = normalize(vec3(-0.38, 0.58, 0.72));
    float dif = clamp(dot(N, L) * 0.62 + 0.38, 0.0, 1.0), rim = pow(1.0 - nv, 2.4);
    vec2 er = vRest.xy / vec2(1.12, 1.0); er.y = er.y > 0.0 ? er.y / 0.86 : (er.y + 0.1) / 1.62;
    float edge = (1.0 - smoothstep(0.05, 0.60, vMsk.w)) * (1.0 - smoothstep(0.50, 1.0, dot(er, er)));
    float dens = ((0.04 + 0.40 * dif * dif) * (0.26 * body + 1.35 * fil)) * 1.25;
    // THE FACE HAS NO OUTLINE: towards its boundary the lit face gives way (along a ragged, drifting line) to the same
    // soft warped smoke that lies around the head, so cheeks, jaw and brow dissolve into the field
    float er2 = dot(er, er), en = vnoise(vec3(vRest.xy * 3.1 + vec2(0.0, -uFlowT * 0.11), uTime * 0.10)), en2 = vnoise(vec3(vRest.xy * 7.3 + 4.0, uTime * 0.07 + 2.0));
    float ek = smoothstep(0.30, 0.86, er2 + (en - 0.5) * 0.62 + (en2 - 0.5) * 0.24 + rim * 0.45);
    float ns = fbm(vec3(vRest.xy * vec2(2.3, 1.15) + 1.7 * vec2(en, en2) - vec2(0.0, uFlowT * 0.17), 3.7));
    float es = 0.012 + 0.04 * smoothstep(0.3, 0.8, ns) + 0.42 * pow(1.0 - abs(2.0 * ns - 1.0), 4.0) * smoothstep(0.25, 0.7, ns);
    dens = mix(dens, es * 1.15, ek);
    float gone = 1.0 - smoothstep(0.18, 0.88, max(vMsk.w, er2 - 0.12) + (en - 0.5) * 0.60 + (en2 - 0.5) * 0.30);   // and at the mesh's own rim nothing is left of it: only the wisps that cross it
    float hol = 1.0, ridge = 0.0;
    for (int e = 0; e < 2; e++) {
      vec2 d = vHead.xy - uEye[e].xy; float inner = -sign(uEye[e].x) * d.x, browY = 0.115 - 0.34 * inner + 0.10 * ph;
      float qe = length(d / vec2(0.43 + 0.08 * ph, 0.31 + 0.13 * ph)), inside = 1.0 - smoothstep(0.70, 1.14, qe), cut = mix(smoothstep(browY + 0.05, browY - 0.03, d.y), 1.0, ph);
      hol *= 1.0 - inside * cut * mix(0.88, 1.0, max(uEye[e].w, ph));
      float rg = (d.y - browY - 0.075) / 0.060; ridge += exp(-rg * rg) * (1.0 - smoothstep(0.42, 0.72, abs(d.x))) * (1.0 - ph);
    }
    vec2 dn = vHead.xy - (uNose.xy + vec2(0.0, -0.06 - 0.05 * ph)); dn.x = abs(dn.x) - 0.055;
    hol *= 1.0 - (1.0 - smoothstep(0.6, 1.15, length(dn / vec2(0.075 + 0.05 * ph, 0.10 + 0.13 * ph)))) * (0.85 + 0.15 * ph);
    vec2 dc = vec2(abs(vHead.x) - 0.60, vHead.y + 0.80); float chk = 1.0 - smoothstep(0.45, 1.1, length(dc / vec2(0.25, 0.46))); hol *= 1.0 - (0.62 + 0.3 * ph) * chk;
    { float cb = (vHead.y + 0.30 - 0.25 * (abs(vHead.x) - 0.6)) / 0.085; dens += exp(-cb * cb) * smoothstep(0.30, 0.55, abs(vHead.x)) * (1.0 - smoothstep(0.85, 1.05, abs(vHead.x))) * (0.05 + 0.22 * fil) * (1.0 - ek); }   // the cheekbone over it
    { vec2 dt = vec2(abs(vHead.x) - 0.86, vHead.y - 0.42); hol *= 1.0 - 0.5 * (1.0 - smoothstep(0.5, 1.1, length(dt / vec2(0.16, 0.30)))); }                                                    // sunken temples
    hol *= 1.0 - 0.97 * smoothstep(0.25, 0.8, vMsk.y);                          // the lips: a dark line, so the mouth reads at any size
    dens += ridge * (0.07 + 0.30 * fil); dens *= gone;                                          // smoke piles up on the scowling brow
    float arrive = smoothstep(0.55, 1.0, uForm);
    vec3 col = SMOKE * dens * hol * (0.80 + 0.45 * uLevel + 0.9 * ph) * arrive * (1.0 - 0.9 * uAsh) + EMBER * fil * fil * hol * uAsh * 0.9 * arrive * mix(1.0, gone, uVeilOver);
    o = vec4(col * uGain, arrive * mix(1.0, gone, uVeilOver));      // it covers the classic Mask's skin under it (its lip line, its rim) as it arrives
  }`;
  // ---------------------------------------------------------------- the veil: the soft, layered smoke behind and below the head
  // one sheet that faces the camera, in head units round the middle of the head. It also DARKENS what is behind it,
  // so the smoke reads on a bright world (on black that part shows nothing).
  const VEIL_VS = HEAD + `
  in vec2 aQ; uniform vec3 uRight, uUp, uCentre; uniform vec4 uBox; uniform float uSc; out vec2 vH;
  void main() { vH = mix(uBox.xy, uBox.zw, aQ); vec3 w = uCentre + (uRight * vH.x + uUp * vH.y) * uSc; gl_Position = uViewProj * vec4(w, 1.0); }`;
  const VEIL_FS = HEAD + `
  in vec2 vH; out vec4 o; uniform float uDark, uStream, uVeilOver; uniform vec4 uEye[2];
  float n2(vec2 p) { return vnoise(vec3(p, 3.7)); }
  float fbm2(vec2 p) { return n2(p) * 0.52 + n2(p * 2.07 + 3.1) * 0.28 + n2(p * 4.3 + 7.7) * 0.14 + n2(p * 8.9 + 1.3) * 0.06; }
  float fw(vec2 p) { return n2(p) * 0.64 + n2(p * 2.07 + 3.1) * 0.36; }   // the warp fields need no fine grain (frame budget)
  void main() {
    vec2 h = vH; float t = uTime, ph = uPhantom;
    // where there is smoke: round the head, the hair above, the beard's cone, the body that winds away below
    float head = exp(-dot(h / vec2(1.35, 1.6), h / vec2(1.35, 1.6)) * 1.6);
    float hairW = 1.25 + 0.22 * sin(h.y * 1.7 + t * 0.4), hair = smoothstep(0.2, 1.0, h.y) * (1.0 - smoothstep(1.6 + 1.2 * ph, 3.6 + 1.6 * ph, h.y)) * exp(-pow(h.x / hairW, 2.0) * 1.6);
    float by = clamp((-h.y - 0.9) / 2.9, 0.0, 1.0), beard = step(h.y, -0.7) * (1.0 - smoothstep(0.75, 1.0, by)) * exp(-pow(h.x / mix(1.05, 0.16, by), 2.0) * 1.8);
    float cx = (sin(h.y * 0.85 + t * 0.33) * 0.55 + sin(h.y * 0.37 - t * 0.21 + 1.3) * 0.35) * smoothstep(-2.2, -4.4, h.y);
    float bw = 0.55 + 0.20 * clamp(-h.y - 2.5, 0.0, 6.0), body = smoothstep(-1.9, -3.4, h.y) * exp(-pow((h.x - cx) / bw, 2.0) * 1.5) * (1.0 - smoothstep(-8.5, -11.0, h.y));
    float shape = clamp(head * 1.15 + hair * 1.0 + beard * 1.1 + body * 1.0, 0.0, 1.0);
    if (shape < 0.02) discard;
    // layered, domain-warped smoke: it rises above the brow and falls below it
        vec2 q = (h - vec2(cx * 0.8, 0.0)) * vec2(1.25, 0.52); q.y -= uFlowT * 0.17;
    vec2 w1 = vec2(fw(q * 0.9 + vec2(0.0, t * 0.05)), fw(q * 0.9 + 5.2 - vec2(t * 0.04, 0.0)));
    vec2 w2 = vec2(fw(q * 1.7 + 2.6 * w1 + 1.7), fw(q * 1.7 + 2.6 * w1 + 8.3));
    float n = fbm2(q * 2.2 + 2.1 * w2), r = pow(1.0 - abs(2.0 * n - 1.0), 4.0), r2 = pow(1.0 - abs(2.0 * fw(q * 4.6 + 3.0 * w2 + 4.0) - 1.0), 7.0);
    float gate = smoothstep(0.30, 0.62, n2(q * 0.55 + 1.4 * w1 + 11.0));
    float smoke = (0.03 * smoothstep(0.3, 0.8, n) + 0.62 * r * r * smoothstep(0.25, 0.7, n) + 0.50 * r2) * (0.25 + 0.75 * gate) * shape * (0.35 + 0.65 * shape);
    float arrive = smoothstep(0.35, 1.0, uForm) * (1.0 - 0.7 * uAsh);
    float sock = 1.0;
    for (int e = 0; e < 2; e++) sock *= smoothstep(0.75, 1.5, length((h - (uEye[e].xy + vec2(0.0, 0.45))) / vec2(0.50, 0.38)));
    sock = mix(1.0, sock, uVeilOver);
    vec3 col = SMOKE * smoke * sock * (0.50 + 0.55 * uLevel + 0.25 * uBass + 0.8 * ph) * arrive;
    o = vec4(col * uGain, clamp(shape * uDark * arrive, 0.0, 0.92));
  }`;
  // ---------------------------------------------------------------- embers (and the two glows deep in the sockets)
  const EMB_VS = HEAD + FLOW + `
  in vec4 aP, aQ; uniform float uPx, uMinPx; uniform int uMode; out vec4 vCol;
  void main() {
    float t = uTime;
    if (uMode == 1) { vec4 c = uViewProj * vec4(aP.xyz, 1.0); gl_Position = c; gl_PointSize = max(uPx * aQ.x / c.w, 2.0); vCol = vec4(mix(EMBER, vec3(1.0, 0.62, 0.20), aQ.z) * aQ.y * uGain, aQ.w); return; }
    // an ember: born in the smoke, thrown up and out, carried by the flow, cooling from straw-gold to deep orange and gone
    float period = 1.6 + 3.2 * aQ.x, cyc = t / period + aQ.y, life = fract(cyc), age = life * period;
    vec3 r3 = hash3(vec3(aQ.zw * 37.0, floor(cyc)));
    float on = step(r3.x, 0.30 + 0.55 * clamp(uLevel + uKickE, 0.0, 1.0) + uPhantom + uAsh);
    vec3 p = aP.xyz + (r3 - 0.5) * 0.5;
    vec3 v = normalize(vec3(p.x * 0.7, 0.9, 0.3) + (r3 - 0.5) * 1.2) * (0.35 + 0.9 * r3.y * r3.y) * (1.0 + 1.6 * uKickE * aQ.w + 2.2 * uPhantom + 1.8 * uAsh);
    p += v * (1.0 - exp(-age * 1.1)) + vec3(0.0, 0.10 * age, 0.0);
    p += flow(p * 1.1 + aQ.z * 5.0, t * 0.6) * (0.06 * age);
    vec4 w = uModel * vec4(p, 1.0);
    float arrive = uForm * 1.4 - aQ.w * 0.4, seen = smoothstep(0.0, 0.3, arrive);
    vec4 c = uViewProj * w; gl_Position = c;
    float a = smoothstep(0.0, 0.06, life) * pow(1.0 - life, 1.6), tw = 0.6 + 0.4 * sin(t * (9.0 + 13.0 * aQ.x) + aQ.z * 50.0);
    float bright = a * tw * on * seen * (0.5 + 3.2 * r3.z * r3.z * r3.z) * (1.1 + 0.8 * uHigh + 2.0 * uKickE + 1.4 * uPhantom + 2.5 * uAsh);
    float base = uPx * (0.7 + 1.7 * r3.z * r3.z) / c.w, size = max(base, uMinPx);
    vec3 col = mix(vec3(1.0, 0.70, 0.26), EMBER, smoothstep(0.0, 0.55, life)) * bright * (base * base) / (size * size) * uGain;
    if (max(col.r, col.g) < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vCol = vec4(0.0); return; }
    gl_PointSize = size; vCol = vec4(col, 0.0);
  }`;
  const EMB_FS = `#version 300 es
  precision highp float; in vec4 vCol; out vec4 o;
  void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p); if (r2 > 1.0) discard; float a = mix(exp(-r2 * 5.5) * 1.5, pow(1.0 - sqrt(r2), 2.6), vCol.a); o = vec4(vCol.rgb * a, 1.0); }`;
  const OCC_VS = `#version 300 es
  precision highp float; in vec3 aPos; uniform mat4 uModel, uViewProj; void main() { gl_Position = uViewProj * (uModel * vec4(aPos, 1.0)); }`;
  const OCC_FS = `#version 300 es
  precision highp float; out vec4 o; void main() { o = vec4(0.0, 0.0, 0.0, 1.0); }`;

  function loadPixels(url) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); res({ w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }); } catch (e) { rej(e); } };
      im.onerror = () => rej(new Error('style picture missing: ' + url));
      im.src = url;
    });
  }

  /** how much of the jaw each point of the smooth mask is (0 the upper face and lip, 1 the lower lip and chin) */
  function jawWeights(M, mouthY) {
    const up = new Float32Array(M.nCoarse), lo = new Float32Array(M.nCoarse), out = new Float32Array(M.nFine), R = M.rest;
    for (const i of UP_IN.concat(UP_OUT)) up[i] = 1; for (const i of LO_IN.concat(LO_OUT)) lo[i] = 1;
    for (let i = 0; i < M.nFine; i++) {
      let u = 0, l = 0; for (let p = M.ptr[i]; p < M.ptr[i + 1]; p++) { u += up[M.col[p]] * M.wgt[p]; l += lo[M.col[p]] * M.wgt[p]; }
      const base = sstep(mouthY + 0.03, mouthY - 0.16, R[i * 3 + 1]);
      out[i] = clamp01((base + (1 - base) * l) * (1 - u));
    }
    return out;
  }
  /** the resting height of the line between the lips (head units) */
  function mouthLine(M) {
    const R = M.rest; let y = 0, n = 0;
    for (let i = 0; i < M.nFine; i++) { const w = M.mask.lipIn[i]; if (w > 0.6) { y += R[i * 3 + 1] * w; n += w; } }
    return n > 0 ? y / n : -1.02;
  }

  /** Every wisp, straw and ember as plain arrays (no graphics card: Node can make and test them).
   *  -> { n, inst: Float32Array(n * 28), counts: { face, hair, beard, body, straw }, embers: Float32Array(m * 8), nEmbers, mouthY, jaw } */
  const CORE_PARTS = 5;
  /** several buildCore results as one: the face roots first, then the cranium (the fields the Scarecrow reads) */
  function joinCore(parts) {
    let nFace = 0, nDome = 0; for (const p of parts) { nFace += p.nFace; nDome += p.nDome; }
    const n = nFace + nDome, tri = new Float32Array(n * 3), bary = new Float32Array(n * 3), rest = new Float32Array(n * 3), tx = new Float32Array(n * 4);
    let f = 0, d = nFace;
    for (const p of parts) {
      for (const [dst, src, w] of [[tri, p.tri, 3], [bary, p.bary, 3], [rest, p.rest, 3], [tx, p.tx, 4]]) {
        dst.set(src.subarray(0, p.nFace * w), f * w); dst.set(src.subarray(p.nFace * w, (p.nFace + p.nDome) * w), d * w);
      }
      f += p.nFace; d += p.nDome;
    }
    return { n, nFace, nDome, tri, bary, rest, tx };
  }
  function buildScarecrow(M, UV, form, lines, o) { const it = buildScarecrowSteps(M, UV, form, lines, o); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
  /** (fix round 1, M1) the same build in steps (a yield between its parts), so the page can spread a pick over several frames */
  function* buildScarecrowSteps(M, UV, form, lines, { counts = COUNTS, seed = 20261204 } = {}) {
    const rnd = mulberry(seed), mouthY = mouthLine(M), jaw = jawWeights(M, mouthY);
    // roots on his face, placed by the Blender bakes (where the form catches light and on the feature lines: definition)
    const want = counts.face + Math.round(counts.hair * 0.55) + Math.round(counts.beard * 0.7);
    // (fix round 1, M1) the root candidates come from the Mask's own sampler in CORE_PARTS smaller calls with a yield between them (one call was a ~150 ms stall at pick)
    const fAll = Math.round(want * 3.2), dAll = Math.round(counts.hair * 1.6), parts = [];
    for (let k = 0; k < CORE_PARTS; k++) {
      parts.push(Prev.buildCore(M, UV, form, lines, { face: Math.ceil(fAll / CORE_PARTS), dome: Math.ceil(dAll / CORE_PARTS), sparks: 0, seed: (seed ^ 0x5ca7ec) + k * 7919 }));
      yield;
    }
    const B = joinCore(parts);
    const total = Math.round(counts.face * 1.34) + counts.hair + counts.beard + counts.body + counts.straw + 8, inst = new Float32Array(total * 28);
    let n = 0;
    const put = (a, b, c, d, e, f, g) => { const o = n++ * 28; inst.set(a, o); inst.set(b, o + 4); inst.set(c, o + 8); inst.set(d, o + 12); inst.set(e, o + 16); inst.set(f, o + 20); inst.set(g, o + 24); };
    const jawAt = (i) => { const a = B.tri[i * 3], b = B.tri[i * 3 + 1], c = B.tri[i * 3 + 2], b0 = B.bary[i * 3], b1 = B.bary[i * 3 + 1]; return jaw[a] * b0 + jaw[b] * b1 + jaw[c] * (1 - b0 - b1); };
    const got = { face: 0, fringe: 0, hair: 0, beard: 0, body: 0, straw: 0 };
    yield;
    // 1. the face: short wisps that stream over the skin. Down the cheeks into the beard, up over the brow into the hair,
    //    out from the nose line; none rooted deep in a socket (the baked occlusion is dark there)
    for (let i = 0; i < B.nFace && got.face < counts.face; i++) {
      const x = B.rest[i * 3], y = B.rest[i * 3 + 1], z = B.rest[i * 3 + 2], ao = B.tx[i * 4], light = B.tx[i * 4 + 2], line = B.tx[i * 4 + 3], rim = B.bary[i * 3 + 2];
      if (rnd() > 0.30 + 0.70 * Math.max(light, line) + 0.5 * rim) continue;
      const upK = sstep(0.20, 0.36, y), out = Math.sign(x) * (0.10 + 0.30 * Math.abs(x) + 0.9 * rim), mouthK = Math.abs(y - mouthY) < 0.16 && Math.abs(x) < 0.6 ? 0.2 : 1;
      const dir = [out * (0.7 + 0.5 * rnd()) + (rnd() - 0.5) * 0.14, (upK * 2 - 1) * (0.8 + 0.5 * rnd()), 0.05], dl = Math.hypot(dir[0], dir[1], dir[2]) || 1; dir[0] /= dl; dir[1] /= dl; dir[2] /= dl;
      const wide = rnd() < 0.05, r = [rnd(), rnd(), rnd(), rnd()];
      const hollow = Math.max(0, 1 - ao * 1.35) * 0.6;
      // no drawn outline: the classic Mask's jaw / brow line is not lit, and the face thins out towards its boundary
      const ey = y > 0 ? y / 0.86 : (y + 0.1) / 1.62, eK = sstep(0.40, 0.92, (x / 1.12) * (x / 1.12) + ey * ey);
      put([B.tri[i * 3], B.tri[i * 3 + 1], B.tri[i * 3 + 2], 1], [B.bary[i * 3], B.bary[i * 3 + 1], r[0], r[1]], [x, y, z, r[2]], [dir[0], dir[1], dir[2], 0],
        [0.30 + 0.45 * rnd() + 0.45 * rim, 0.07 + 0.10 * rnd(), wide ? 7 + 6 * rnd() : 1.2 + 1.3 * rnd(), (wide ? 0.09 : 0.45) * (0.30 + 0.95 * light + 1.1 * line * (1 - eK)) * (1 - 0.55 * eK) * mouthK],
        [light, line, 0.10 + 0.22 * rnd(), 2.6 + 3.4 * rnd()], [jawAt(i), r[3], hollow, 0]);
      got.face++;
    }
    yield;
    // 2. the hair: long wisps off the brow, the temples and the crown, licking up and out like slow flames
    const hairFace = Math.round(counts.hair * 0.45), fringe = Math.round(counts.face * 0.34);
    let nf = 0;
    for (let i = 0; i < B.nFace && nf < fringe && got.face < counts.face + fringe; i++) {
      const x = B.rest[i * 3], y = B.rest[i * 3 + 1], z = B.rest[i * 3 + 2], rim = B.bary[i * 3 + 2];
      if (rim < 0.35 || rnd() > rim) continue;
      const r = [rnd(), rnd(), rnd(), rnd()], dx = x, dy = (y + 0.3) * 0.8 + (y > 0.3 ? 0.5 : y < -1.0 ? -0.6 : 0), l = Math.hypot(dx, dy, 0.1) || 1, wide = rnd() < 0.06;
      put([B.tri[i * 3], B.tri[i * 3 + 1], B.tri[i * 3 + 2], 1], [B.bary[i * 3], B.bary[i * 3 + 1], r[0], r[1]], [x, y, z, r[2]], [dx / l, dy / l, 0.1 / l, y > -0.2 ? 1 : 2],
        [0.35 + 0.65 * rnd(), 0.12 + 0.12 * rnd(), wide ? 8 + 7 * rnd() : 1.3 + 1.5 * rnd(), (wide ? 0.066 : 0.33) * (0.5 + 0.6 * rnd())], [0.5, 0, 0.12 + 0.3 * rnd(), 2.6 + 3.2 * rnd()], [jawAt(i), r[3], 0, 0]);
      nf++; got.fringe = nf;
    }
    for (let i = B.nFace - 1; i >= 0 && got.hair < hairFace; i--) {
      const x = B.rest[i * 3], y = B.rest[i * 3 + 1], z = B.rest[i * 3 + 2], rim = B.bary[i * 3 + 2];
      const top = sstep(0.35, 0.85, y), side = rim * sstep(-0.9, -0.1, y);
      if (rnd() > Math.max(top, side * 0.8)) continue;
      const r = [rnd(), rnd(), rnd(), rnd()], wide = rnd() < 0.08;
      const dir = [x * (0.40 + 0.45 * rnd()) + (rnd() - 0.5) * 0.3 + Math.sign(x) * side * 0.8, 0.75 + 0.75 * rnd() - side * 0.35, -0.10 + 0.25 * rnd()];
      const l = Math.hypot(dir[0], dir[1], dir[2]);
      put([B.tri[i * 3], B.tri[i * 3 + 1], B.tri[i * 3 + 2], 1], [B.bary[i * 3], B.bary[i * 3 + 1], r[0], r[1]], [x, y, z, r[2]], [dir[0] / l, dir[1] / l, dir[2] / l, 1],
        [0.55 + 1.05 * rnd() * rnd() + 0.3 * top, 0.22 + 0.22 * rnd(), wide ? 9 + 9 * rnd() : 1.3 + 1.7 * rnd(), (wide ? 0.06 : 0.3) * (0.55 + 0.6 * rnd())],
        [0.5, 0, 0.45 + 0.75 * rnd(), 3.2 + 4.2 * rnd()], [0, r[3], 0, 0]);
      got.hair++;
    }
    for (let k = 0; k < B.nDome && got.hair < counts.hair; k++) {
      const i = B.nFace + k, x = B.rest[i * 3], y = B.rest[i * 3 + 1], z = B.rest[i * 3 + 2], nx = B.tri[i * 3], ny = B.tri[i * 3 + 1], nz = B.tri[i * 3 + 2];
      if (y < 0.05 || z < -1.25 || rnd() > 0.35 + 0.65 * sstep(0.2, 1.2, y)) continue;
      const r = [rnd(), rnd(), rnd(), rnd()], wide = rnd() < 0.08;
      const dir = [nx * 0.55 + (rnd() - 0.5) * 0.35, 0.9 + ny * 0.5 + 0.4 * rnd(), nz * 0.25 + 0.1], l = Math.hypot(dir[0], dir[1], dir[2]);
      put([0, 0, 0, 0], [0, 0, r[0], r[1]], [x * 0.96, y * 0.96, z * 0.9, r[2]], [dir[0] / l, dir[1] / l, dir[2] / l, 1],
        [0.65 + 1.25 * rnd() * rnd(), 0.24 + 0.22 * rnd(), wide ? 9 + 9 * rnd() : 1.3 + 1.7 * rnd(), (wide ? 0.06 : 0.3) * (0.5 + 0.6 * rnd())],
        [0.5, 0, 0.5 + 0.8 * rnd(), 3.4 + 4.4 * rnd()], [0, r[3], 0, 0]);
      got.hair++;
    }
    yield;
    // 3. the beard: long wisps off the jaw, the chin and under the lip, drawn down to a point (they ride his jaw)
    const beardFace = Math.round(counts.beard * 0.8);
    for (let i = 0; i < B.nFace && got.beard < beardFace; i++) {
      const x = B.rest[i * 3], y = B.rest[i * 3 + 1], z = B.rest[i * 3 + 2], rim = B.bary[i * 3 + 2];
      const low = sstep(mouthY - 0.10, mouthY - 0.55, y) * (0.55 + 0.45 * rim) + 0.5 * rim * sstep(-0.55, -1.1, y);
      if (rnd() > low) continue;
      const r = [rnd(), rnd(), rnd(), rnd()], wide = rnd() < 0.08;
      const dir = [-x * (0.22 + 0.25 * rnd()) + (rnd() - 0.5) * 0.28, -1, 0.05 + 0.15 * rnd()], l = Math.hypot(dir[0], dir[1], dir[2]);
      put([B.tri[i * 3], B.tri[i * 3 + 1], B.tri[i * 3 + 2], 1], [B.bary[i * 3], B.bary[i * 3 + 1], r[0], r[1]], [x, y, z, r[2]], [dir[0] / l, dir[1] / l, dir[2] / l, 2],
        [0.70 + 1.25 * rnd() * (1 - 0.5 * Math.abs(x)), 0.13 + 0.15 * rnd(), wide ? 9 + 8 * rnd() : 1.3 + 1.6 * rnd(), (wide ? 0.06 : 0.3) * (0.5 + 0.6 * rnd())],
        [0.5, 0, 0.40 + 0.7 * rnd(), 3.0 + 4.0 * rnd()], [jawAt(i), r[3], 0, 0]);
      got.beard++;
    }
    while (got.beard < counts.beard) {                         // the neck below the chin: fills the beard's cone
      const y = mouthY - 0.75 - 1.0 * rnd(), wdt = 0.75 * (1 - (mouthY - 0.75 - y) / 1.25), x = (rnd() * 2 - 1) * wdt, r = [rnd(), rnd(), rnd(), rnd()], wide = rnd() < 0.1;
      const dir = [-x * 0.3 + (rnd() - 0.5) * 0.25, -1, 0.05], l = Math.hypot(dir[0], dir[1], dir[2]);
      put([0, 0, 0, 0], [0, 0, r[0], r[1]], [x, y, 0.10 + 0.25 * rnd(), r[2]], [dir[0] / l, dir[1] / l, dir[2] / l, 2],
        [0.7 + 1.0 * rnd(), 0.14 + 0.14 * rnd(), wide ? 9 + 8 * rnd() : 1.3 + 1.6 * rnd(), (wide ? 0.06 : 0.27) * (0.5 + 0.6 * rnd())],
        [0.5, 0, 0.5 + 0.7 * rnd(), 3.0 + 4.0 * rnd()], [0.9, r[3], 0, 0]);
      got.beard++;
    }
    yield;
    // 4. the body: a column of long wisps below the beard that winds away in a slow S (the vertex program sways it)
    while (got.body < counts.body) {
      const y = -2.6 - 6.4 * Math.pow(rnd(), 1.25), wdt = 0.40 + 0.16 * (-y - 2.6), x = (rnd() + rnd() - 1) * wdt, r = [rnd(), rnd(), rnd(), rnd()], wide = rnd() < 0.11;
      const dir = [(rnd() - 0.5) * 0.5, -1, (rnd() - 0.5) * 0.2], l = Math.hypot(dir[0], dir[1], dir[2]);
      put([0, 0, 0, 0], [0, 0, r[0], r[1]], [x, y, -0.2 + 0.5 * rnd(), r[2]], [dir[0] / l, dir[1] / l, dir[2] / l, 3],
        [0.9 + 1.5 * rnd(), 0.20 + 0.24 * rnd(), wide ? 11 + 11 * rnd() : 1.4 + 1.8 * rnd(), (wide ? 0.054 : 0.255) * (0.45 + 0.6 * rnd())],
        [0.5, 0, 0.6 + 0.9 * rnd(), 3.6 + 4.6 * rnd()], [0, r[3], 0, 0]);
      got.body++;
    }
    // 5. the straw: clumps that bristle out of the head (upper left and upper right, as on his board), the beard and the body
    const CL = [
      { c: [-0.78, 1.02, -0.30], d: [-0.62, 0.78, 0.05], r: 0.55, n: 0.22, len: [0.55, 1.35] }, { c: [0.82, 0.98, -0.30], d: [0.66, 0.74, 0.05], r: 0.55, n: 0.21, len: [0.55, 1.30] },
      { c: [0.05, 1.38, -0.45], d: [0.05, 1.0, 0.0], r: 0.28, n: 0.07, len: [0.35, 0.80] }, { c: [-1.02, -0.55, -0.35], d: [-0.92, -0.10, 0.0], r: 0.22, n: 0.06, len: [0.40, 0.85] },
      { c: [1.02, -0.75, -0.35], d: [0.90, -0.30, 0.0], r: 0.22, n: 0.06, len: [0.40, 0.90] }, { c: [0.22, -2.25, 0.15], d: [0.35, -0.92, 0.1], r: 0.30, n: 0.09, len: [0.45, 1.0] },
      { c: [-0.85, -4.3, 0.0], d: [-0.55, -0.80, 0.0], r: 0.45, n: 0.12, len: [0.6, 1.4] }, { c: [0.95, -3.4, 0.0], d: [0.75, -0.30, 0.0], r: 0.40, n: 0.10, len: [0.5, 1.2] },
    ];
    let acc = 0; const bound = CL.map((c) => (acc += c.n));
    while (got.straw < counts.straw) {
      const q = rnd() * acc, c = CL[Math.max(0, bound.findIndex((b) => q <= b))], r = [rnd(), rnd(), rnd(), rnd()];
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * c.r, p = [c.c[0] + Math.cos(a) * rr, c.c[1] + Math.sin(a) * rr * 0.7, c.c[2] + (rnd() - 0.5) * 0.3];
      const sp = 1.25, dir = [c.d[0] + (rnd() - 0.5) * sp, c.d[1] + (rnd() - 0.5) * sp, c.d[2] + (rnd() - 0.5) * 0.5], l = Math.hypot(dir[0], dir[1], dir[2]);
      put([0, 0, 0, 0], [0, 0, r[0], r[1]], [p[0], p[1], p[2], r[2]], [dir[0] / l, dir[1] / l, dir[2] / l, 4],
        [c.len[0] + (c.len[1] - c.len[0]) * rnd() * rnd(), 0, 1.8 + 1.6 * rnd(), 0.9 + 1.0 * rnd()], [0.5, 0, 0, 1], [0, r[3], 0, 0]);
      got.straw++;
    }
    yield;
    // embers: born in the hair, the beard and the body
    const ne = counts.embers, embers = new Float32Array(ne * 8);
    for (let k = 0; k < ne; k++) {
      const w = rnd(), p = w < 0.45 ? [(rnd() * 2 - 1) * 1.1, 0.2 + 1.2 * rnd(), -0.4 + 0.5 * rnd()] : w < 0.72 ? [(rnd() * 2 - 1) * 0.9, -1.2 - 1.6 * rnd(), 0.2 * rnd()] : [(rnd() * 2 - 1) * 1.3, -2.8 - 5.0 * rnd(), 0.2 * rnd()];
      embers.set([p[0], p[1], p[2], 0, rnd(), rnd(), rnd(), rnd()], k * 8);
    }
    return { n, inst: inst.subarray(0, n * 28), counts: got, embers, nEmbers: ne, mouthY, jaw };
  }

  function createScarecrow(G, { base = HERE, assets: given = null } = {}) {
    const gl = G.gl, M4 = root.VTMaskGL.M4;
    const st = { ms: {}, want: 'classic', k: 0, need: 0, e: 0, ready: false, failed: '', loading: null, core: null, set: null, lastT: null, flowT: 0, phantom: 0, phHold: 0, kickE: 0, seen: {}, throws: 0, broken: false, ashT: null, ash: 0, eye: [null, null], drew: 0, stream: 0 };
    let assets = given, prog = null;
    const eyeU = new Float32Array(8), glowData = new Float32Array(4 * 8), mouthData = new Float32Array(20 * 3 * 3);
    const link = () => root.VTScarecrowLink || (root.VTScarecrowLink = { on: 0, phantom: 0, flowT: 0, t: 0 });

    function load() {
      if (st.loading) return st.loading;
      if (assets) { st.loading = Promise.resolve(); try { build(); } catch (e) { st.failed = String(e && e.message ? e.message : e); } return st.loading; }
      st.loading = Promise.all([loadPixels(base + 'core-form.png'), loadPixels(base + 'core-lines.png')]).then(([form, lines]) => { assets = { form, lines }; build(); }).catch((e) => { st.failed = String(e && e.message ? e.message : e); });
      return st.loading;
    }
    function programs() {
      if (prog) return prog;
      prog = { wisp: G.program(WISP_VS, WISP_FS), face: G.program(FACE_VS, FACE_FS), veil: G.program(VEIL_VS, VEIL_FS), emb: G.program(EMB_VS, EMB_FS), occ: G.program(OCC_VS, OCC_FS) };
      // the veil's sheet
      prog.quadVao = gl.createVertexArray(); gl.bindVertexArray(prog.quadVao); G.attrib(prog.veil, 'aQ', G.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1])), 2);
      // the mouth's hollow (a sheet just behind the lips, new every frame) and the two glows in the sockets
      prog.mouthBuf = G.buffer(mouthData, true); prog.mouthVao = gl.createVertexArray(); gl.bindVertexArray(prog.mouthVao); G.attrib(prog.occ, 'aPos', prog.mouthBuf, 3);
      prog.glowBuf = G.buffer(glowData, true); prog.glowVao = gl.createVertexArray(); gl.bindVertexArray(prog.glowVao);
      G.attrib(prog.emb, 'aP', prog.glowBuf, 4, { stride: 32, offset: 0 }); G.attrib(prog.emb, 'aQ', prog.glowBuf, 4, { stride: 32, offset: 16 });
      gl.bindVertexArray(null);
      return prog;
    }
    function build() {
      if (!assets || !st.core || st.want !== NAME) return;      // (nothing is made while the look is not asked for)
      const clock = () => (root.VTMaskScarecrow && root.VTMaskScarecrow.clock ? root.VTMaskScarecrow.clock() : typeof performance !== 'undefined' ? performance.now() : Date.now());
      const it = buildGen(); st.building = it; st.ms = { steps: 0, maxStep: 0, total: 0, each: [] };
      const step = () => { const t0 = clock(), r = it.next(), d = clock() - t0; st.ms.steps++; st.ms.total += d; st.ms.each.push(Math.round(d)); if (d > st.ms.maxStep) st.ms.maxStep = d; return r.done; };
      // (fix round 1, M1) on a page the pick is spread over several tasks (frames go on between them); elsewhere it is made at once
      if (typeof document === 'undefined' || typeof setTimeout !== 'function' || (root.VTMaskScarecrow && root.VTMaskScarecrow.syncBuild)) { try { while (!step()) { /* at once */ } } finally { st.building = null; } return; }
      const tick = () => { if (st.building !== it) return; try { if (step()) st.building = null; else setTimeout(tick, 0); } catch (e) { st.building = null; st.failed = String(e && e.message ? e.message : e); } };
      tick();
    }
    function* buildGen() {
            const M = st.core.mesh, P = programs(); yield;
      const B = yield* buildScarecrowSteps(M, root.VTFaceCanonical.UV, assets.form, assets.lines); yield;
      // the wisps: one ribbon (2 x (SEG + 1) corners), drawn once per wisp
      const sv = new Float32Array((SEG + 1) * 4); for (let i = 0; i <= SEG; i++) sv.set([i / SEG, -1, i / SEG, 1], i * 4);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      G.attrib(P.wisp, 'aS', G.buffer(sv), 2);
      const ib = G.buffer(B.inst);
      ['aA', 'aB', 'aC', 'aD', 'aE', 'aF', 'aG'].forEach((nm, k) => { const l = P.wisp.a(nm); if (l < 0) return; G.attrib(P.wisp, nm, ib, 4, { stride: 112, offset: k * 16 }); gl.vertexAttribDivisor(l, 1); });
      // his face as a smoke body: its points and normals are new every frame, the rest is made once
      const nF = M.nFine, fvao = gl.createVertexArray(); gl.bindVertexArray(fvao);
      const bPos = G.buffer(new Float32Array(nF * 3), true), bNrm = G.buffer(new Float32Array(nF * 3), true), msk = new Float32Array(nF * 4);
      for (let i = 0; i < nF; i++) { msk[i * 4] = M.mask.lid[i]; msk[i * 4 + 1] = M.mask.lip[i]; msk[i * 4 + 2] = M.mask.brow[i]; msk[i * 4 + 3] = M.mask.rim[i]; }
      gl.bindVertexArray(null); yield;      // (nothing stays bound over a yield: frames are drawn between the steps)
      // how near each point is to the face's OUTER boundary (1 on it, 0 from 0.30 head units inside): the smoke body is gone there
      {
        const ix = M.index, R = M.rest, edges = new Map();
        for (let k = 0; k + 2 < ix.length; k += 3) for (let j = 0; j < 3; j++) { const a = ix[k + j], b = ix[k + (j + 1) % 3], key = a < b ? a * 65536 + b : b * 65536 + a; edges.set(key, (edges.get(key) || 0) + 1); }
        const nb = new Map(); edges.forEach((c, key) => { if (c !== 1) return; const a = Math.floor(key / 65536), b = key % 65536; (nb.get(a) || nb.set(a, []).get(a)).push(b); (nb.get(b) || nb.set(b, []).get(b)).push(a); });
        const seen = new Set(); let outer = [], best = -1;
        nb.forEach((_, v0) => { if (seen.has(v0)) return; const loop = [], q = [v0]; seen.add(v0); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
          while (q.length) { const v = q.pop(); loop.push(v); x0 = Math.min(x0, R[v * 3]); x1 = Math.max(x1, R[v * 3]); y0 = Math.min(y0, R[v * 3 + 1]); y1 = Math.max(y1, R[v * 3 + 1]); for (const w of nb.get(v)) if (!seen.has(w)) { seen.add(w); q.push(w); } }
          const size = (x1 - x0) * (y1 - y0); if (size > best) { best = size; outer = loop; } });
        for (let i = 0; i < nF; i++) { let d2 = 1e9; for (const v of outer) { const dx = R[i * 3] - R[v * 3], dy = R[i * 3 + 1] - R[v * 3 + 1], dz = R[i * 3 + 2] - R[v * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < d2) d2 = d; } msk[i * 4 + 3] = outer.length ? Math.max(0, 1 - Math.sqrt(d2) / 0.30) : 0; }
      }
      gl.bindVertexArray(fvao);
      G.attrib(P.face, 'aPos', bPos, 3); G.attrib(P.face, 'aNrm', bNrm, 3); G.attrib(P.face, 'aRest', G.buffer(M.rest), 3); G.attrib(P.face, 'aMsk', G.buffer(msk), 4); G.attrib(P.face, 'aJaw', G.buffer(B.jaw), 1);
      const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, M.index, gl.STATIC_DRAW);
      const evao = gl.createVertexArray(); gl.bindVertexArray(evao); const ebuf = G.buffer(B.embers);
      G.attrib(P.emb, 'aP', ebuf, 4, { stride: 32, offset: 0 }); G.attrib(P.emb, 'aQ', ebuf, 4, { stride: 32, offset: 16 });
      gl.bindVertexArray(null);
      const rows = Math.ceil(nF / 128);
      st.set = { vao, n: B.n, counts: B.counts, fvao, bPos, bNrm, nIdx: M.index.length, evao, nEmbers: B.nEmbers, mouthY: B.mouthY, posTex: G.dataTex(128, rows), nrmTex: G.dataTex(128, rows), posData: new Float32Array(128 * rows * 4), nrmData: new Float32Array(128 * rows * 4) };
      st.ready = true;
    }
    function setCore(core) { st.core = core; st.set = null; st.ready = false; st.building = null; st.eye = [null, null]; if (assets && st.want === NAME) { try { build(); } catch (e) { st.failed = String(e && e.message ? e.message : e); } } }
    function setStyle(name) {
      if (name !== 'classic' && name !== NAME) return false;
      st.want = name;
      if (name === NAME && !st.broken) { if (!st.loading) load(); else if (assets && !st.set && st.core && !st.building) { try { build(); } catch (e) { st.failed = String(e && e.message ? e.message : e); } } }
      return true;
    }

    /** once per frame. null = this look is not on (and not on its way out). */
    function pre(t, dt, { palette, fx, v8u, audio, hits }) {
      const target = st.want === NAME && st.ready && !st.broken ? 1 : 0;
      if (target === 0 && st.k <= 0) {
        // (fix round 1, M3) off: nothing of PHANTOM FORM or the ash is kept, so picking it again never replays the skull
        st.phHold = 0; st.phantom = 0; st.ashT = null; st.ash = 0; st.phAsk = PHANTOM_ASK; st.ashAsk = ASH_ASK; link().phantom = 0;
        st.lastT = null; st.e = 0; link().on = 0; return null;
      }
      st.k = clamp01(st.k + Math.max(-dt / 1.3, Math.min(dt / 1.7, target - st.k)));
      // what only the classic points can show (the Visualizer's formations, the boss's damage): the look steps aside with the face
      const v8need = v8u && (v8u.gone || v8u.nDmg > 0 || v8u.v8[0] > 0.02) ? 1 : 0;      // (DEC 11 rehearsal: MYTHIC, v8[1], keeps this look on; its star ring draws round it)
      st.need = clamp01(st.need + Math.max(-dt / 1.1, Math.min(dt / 0.6, v8need - st.need)));
      const need = Math.max(sstep(0, 1, st.need), fx ? sstep(0.0, 0.35, fx.viz) : 0);
      const e = sstep(0, 1, st.k) * (1 - need), tone = sstep(0.0, 0.6, st.k);
      st.e = e;
      // PHANTOM FORM: a big hit (the drop) hollows the face into a screaming skull for a moment
      const fresh = (key, age) => { const at = t - age, last = st.seen[key]; if (!(age >= 0 && age < 0.3) || (last !== undefined && at <= last + 1e-3)) return false; st.seen[key] = at; return true; };
      st.phRest = Math.max(0, (st.phRest || 0) - dt);
      for (const h of hits || []) if (h[1] > 0.72 && fresh('hit', h[0]) && st.phRest <= 0) { st.phHold = Math.max(st.phHold, 1.15 + 0.5 * Math.min(1, h[1])); st.phRest = 7; }
      if (PHANTOM_ASK > st.phAsk || st.phAsk === undefined) { if (st.phAsk !== undefined) st.phHold = Math.max(st.phHold, 1.6); st.phAsk = PHANTOM_ASK; }
      // ASH REASSEMBLY by hand: the face bursts to embers and reforms (0.4 s out, a breath, 1.3 s back)
      if (st.ashAsk === undefined) st.ashAsk = ASH_ASK; else if (ASH_ASK > st.ashAsk) { st.ashAsk = ASH_ASK; st.ashT = 0; }
      if (st.ashT !== null) { st.ashT += dt; if (st.ashT >= 1.9) st.ashT = null; }
      st.ash = st.ashT === null ? 0 : st.ashT < 0.4 ? sstep(0, 0.4, st.ashT) : st.ashT < 0.6 ? 1 : 1 - sstep(0.6, 1.9, st.ashT);
      st.phHold = Math.max(0, st.phHold - dt);
      st.phantom = clamp01(st.phantom + (st.phHold > 0 ? dt / 0.16 : -dt / 0.9));
      const A = audio || { level: 0, bass: 0, high: 0 };
      st.flowT += dt * (0.55 + 1.5 * (A.level || 0) + 0.5 * (A.bass || 0) + 2.2 * st.phantom);
      { const L = link(); L.on = e; L.t = t; L.phantom = st.phantom; L.flowT = st.flowT; L.look = LOOK; }
      const pal = palette ? { ...palette, shade: lerp3(palette.shade, TONE.shade, tone), shade2: lerp3(palette.shade2, TONE.shade2, tone), key: lerp3(palette.key, TONE.key, tone), accent: lerp3(palette.accent, TONE.accent, tone) } : { ...TONE, gain: 1 };
      const bump = 4 * e * (1 - e), fx2 = fx ? { ...fx, shatter: Math.max(fx.shatter, 0.55 * bump) } : fx;      // the classic points leave in a burst as the smoke arrives
      const hook = { fade: 1 - sstep(0.0, 0.55, e), dust: 1 - sstep(0.0, 0.5, e) > 0.02, solo: e >= 0.999, back: 1 + 0.62 * sstep(0, 1, st.k), post: { bloom: 0.55 + (0.30 - 0.55) * e }, render: (ctx) => guarded({ ...ctx, solo: e >= 0.999 }, e, t) };
      return { palette: pal, fx: fx2, hook };
    }

    /** FREEZE GUARD: a throw skips this look's part of the frame, never the frame */
    function guarded(ctx, e, t) {
      try { render(ctx, e, t); }
      catch (err) {
        st.throws++; st.err = String((err && err.message) || err).slice(0, 200);
        try { gl.bindVertexArray(null); gl.colorMask(true, true, true, true); gl.activeTexture(gl.TEXTURE0); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); if (typeof G.bindScene === 'function') G.bindScene(); } catch (e2) { /* a lost context: the Mask's own path takes it */ }
        if (st.throws >= 3 && !st.broken) { st.broken = true; st.failed = 'drawing threw: ' + st.err; if (root.console && root.console.warn) root.console.warn('V9 SCARECROW: its drawing threw three times and it steps aside (the classic Mask shows): ' + st.err); }
        else if (st.throws === 1 && root.console && root.console.warn) root.console.warn('V9 SCARECROW: its drawing threw (that frame is drawn without it): ' + st.err);
      }
    }

    function render(ctx, e, t) {
      const S = st.set, core = st.core; if (!S || !core || e <= 0) return;
      const P = programs(), { vp, model, cam, sc, ps, audio: A, fx: FX, palette: PAL } = ctx;
      const dt = st.lastT === null ? 1 / 30 : Math.max(0, Math.min(0.1, t - st.lastT)); st.lastT = t;
      const gain = (PAL && PAL.gain !== undefined ? PAL.gain : 1) * (FX ? 1 - 0.42 * FX.brace : 1), form = sstep(0.10, 1.0, e), M = core.mesh, nF = M.nFine, ph = sstep(0, 1, st.phantom);
      // the music: embers on the kick (an envelope of the newest kicks), the straw rustles on the highs
      let kickE = 0; for (const k of ctx.kicks || []) if (k && k[0] >= 0) kickE = Math.max(kickE, k[1] * Math.exp(-k[0] * 5.5));
      st.kickE = kickE; st.stream += (Math.min(1, (A.level || 0) * 1.2) - st.stream) * Math.min(1, dt * 2.5);
      const rustle = 0.006 + 0.075 * (A.high || 0) + 0.03 * kickE + 0.08 * ph, dens = 0.52 + 0.48 * Math.min(1, 0.25 + (A.level || 0) * 1.1 + 0.3 * (A.bass || 0)) + ph;
      // his eyes and nose, in head units (a socket follows the eye; a blink fills it with smoke)
      const co = core.coarse;
      for (let ei = 0; ei < 2; ei++) { const E = core.eyes[ei]; eyeU[ei * 4] = E.c[0]; eyeU[ei * 4 + 1] = E.c[1]; eyeU[ei * 4 + 2] = E.c[2]; eyeU[ei * 4 + 3] = sstep(0.10, 0.42, E.open); }
      const nose = [co[4 * 3], co[4 * 3 + 1], co[4 * 3 + 2]];
      const com = (p) => p.use().u('uModel', model).u('uViewProj', vp).u('uCam', cam).u('uTime', t).u('uFlowT', st.flowT).u('uLevel', A.level || 0).u('uBass', A.bass || 0).u('uHigh', A.high || 0).u('uBeat', A.beat || 0).u('uGain', gain).u('uForm', form).u('uPhantom', ph).u('uDens', dens).u('uKickE', kickE).u('uMouthY', S.mouthY).u('uAsh', st.ash);
      const mw = (p) => [model[0] * p[0] + model[4] * p[1] + model[8] * p[2] + model[12], model[1] * p[0] + model[5] * p[1] + model[9] * p[2] + model[13], model[2] * p[0] + model[6] * p[1] + model[10] * p[2] + model[14]];
      // 1. the veil: soft smoke behind and below the head; it darkens what is behind it (a bright world), on black it only adds
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const rl = Math.hypot(vp[0], vp[4], vp[8]) || 1, ul = Math.hypot(vp[1], vp[5], vp[9]) || 1;
      com(P.veil).u('uRight', [vp[0] / rl, vp[4] / rl, vp[8] / rl]).u('uUp', [vp[1] / ul, vp[5] / ul, vp[9] / ul]).u('uCentre', mw([0, -0.45, -0.55])).u('uBox', [-4.2, -11.5, 4.2, 7.5]).u('uSc', sc).u('uDark', 0.86 * e).u('uStream', st.stream);
      // once he IS the look, the veil also lies over the head (the classic skin under it is black): the face's boundary dissolves into it
      P.veil.u('uVeilOver', ctx.solo ? 1 : 0).uv('uEye', 4, eyeU); if (ctx.solo) gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(P.quadVao); gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.enable(gl.DEPTH_TEST);
      // 2. the mouth is a hollow: a black sheet just behind the lips (it drops with the jaw in PHANTOM FORM)
      if (ctx.solo) {
        const ring = core.mouth.ring, NR = ring.length / 3, LIP = root.VTMaskCore && root.VTMaskCore.LIP_IN ? root.VTMaskCore.LIP_IN : null; let mx = 0, my = 0, mz = 0;
        const ry = (k) => ring[k * 3 + 1] - (LIP ? (LO_IN.includes(LIP[k]) ? 0.62 : UP_IN.includes(LIP[k]) ? 0 : 0.31) * ph : 0);
        for (let k = 0; k < NR; k++) { mx += ring[k * 3] / NR; my += ry(k) / NR; mz += ring[k * 3 + 2] / NR; }
        for (let k = 0; k < NR; k++) { const k1 = (k + 1) % NR; mouthData.set([mx, my, mz - 0.05, ring[k * 3], ry(k), ring[k * 3 + 2] - 0.014, ring[k1 * 3], ry(k1), ring[k1 * 3 + 2] - 0.014], k * 9); }
        gl.disable(gl.BLEND); gl.depthMask(true);
        gl.bindBuffer(gl.ARRAY_BUFFER, P.mouthBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mouthData);
        P.occ.use().u('uModel', model).u('uViewProj', vp); gl.bindVertexArray(P.mouthVao); gl.drawArrays(gl.TRIANGLES, 0, NR * 3);
        gl.depthMask(false); gl.enable(gl.BLEND);
      }
      // 3. his face as a body of smoke (his own mesh), laid over the classic Mask's dark skin
      gl.bindBuffer(gl.ARRAY_BUFFER, S.bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, core.pos.subarray(0, nF * 3));
      gl.bindBuffer(gl.ARRAY_BUFFER, S.bNrm); gl.bufferSubData(gl.ARRAY_BUFFER, 0, core.nrm.subarray(0, nF * 3));
      com(P.face).uv('uEye', 4, eyeU).u('uNose', nose).u('uVeilOver', ctx.solo ? 1 : 0); gl.bindVertexArray(S.fvao); gl.drawElements(gl.TRIANGLES, S.nIdx, gl.UNSIGNED_INT, 0);
      gl.blendFunc(gl.ONE, gl.ONE);
      // 4. the wisps and the straw
      const pd = S.posData, nd = S.nrmData, Pp = core.pos, Nn = core.nrm, act = core.act;
      for (let i = 0; i < nF; i++) { pd[i * 4] = Pp[i * 3]; pd[i * 4 + 1] = Pp[i * 3 + 1]; pd[i * 4 + 2] = Pp[i * 3 + 2]; pd[i * 4 + 3] = act[i]; nd[i * 4] = Nn[i * 3]; nd[i * 4 + 1] = Nn[i * 3 + 1]; nd[i * 4 + 2] = Nn[i * 3 + 2]; }
      S.posTex.set(pd); S.nrmTex.set(nd);
      com(P.wisp); G.bindTex(0, S.posTex.tex); G.bindTex(1, S.nrmTex.tex);
      P.wisp.ui('uPosTex', 0).ui('uNrmTex', 1).u('uAsp', G.W / G.H).u('uRes', G.H).u('uPx', G.H * 0.0072 * ps).u('uGain', gain * 1.16).u('uRustle', rustle).u('uStream', st.stream).uv('uEye', 4, eyeU).u('uNose', nose);
      gl.bindVertexArray(S.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, S.n);
      // 5. the embers, and one small ember deep in each socket that looks where he looks (it flares on a kick)
      com(P.emb).ui('uMode', 0).u('uPx', G.H * 0.09 * ps).u('uMinPx', 2.0); gl.bindVertexArray(S.evao); gl.drawArrays(gl.POINTS, 0, S.nEmbers);
      let ng = 0;
      for (let ei = 0; ei < 2; ei++) {
        const E = core.eyes[ei], open = sstep(0.12, 0.40, E.open) * sstep(0.6, 1.0, e), tx = E.c[0] + E.gaze[0] * 0.13, ty = E.c[1] - 0.02 + E.gaze[1] * 0.10;
        let ir = st.eye[ei]; if (!ir) ir = st.eye[ei] = [tx, ty]; else { ir[0] += (tx - ir[0]) * 0.28; ir[1] += (ty - ir[1]) * 0.28; }
        if (open <= 0.01) continue;
        const w = mw([ir[0], ir[1] - 0.62 * 0 * ph, E.c[2] + 0.10]), lightE = open * (0.55 + 1.4 * kickE + 0.25 * (A.beat || 0) + 1.2 * ph);
        glowData.set([w[0], w[1], w[2], 0, 1.5, lightE * 1.8, 0.75, 0], ng * 8); ng++;
        glowData.set([w[0], w[1], w[2], 0, 6.0, lightE * 0.16, 0.0, 1], ng * 8); ng++;
      }
      if (ng > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, P.glowBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, glowData.subarray(0, ng * 8));
        P.emb.ui('uMode', 1).u('uPx', G.H * 0.09 * ps); gl.bindVertexArray(P.glowVao); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.POINTS, 0, ng); gl.enable(gl.DEPTH_TEST);
      }
      gl.bindVertexArray(null);
      st.drew++;
    }
    /** V9 TRANSFORMS (js/v9/face-tf-page.js): the asked-for style whole at once (the page's transform covers its own change) */
    function snap() { const to = st.want === NAME && st.ready && !st.broken ? 1 : 0; if (to === 1 && st.k < 0.5) st.ashT = 0.6; st.k = to; }      // (snapped in under a page transform: it still reforms out of its embers)
    return { setCore, setStyle, pre, load, snap, has: (n) => n === NAME,
      stats: () => ({ style: st.want, shown: st.e || 0, ready: st.ready, failed: st.failed, points: st.set ? st.set.n : 0, wisps: st.set ? st.set.counts : null, embers: st.set ? st.set.nEmbers : 0, phantom: st.phantom, ash: st.ash, flowT: st.flowT, kick: st.kickE, drew: st.drew, throws: st.throws, effect: EFFECT, ms: st.ms }) };
  }
  let PHANTOM_ASK = 0, ASH_ASK = 0;

  /** the Mask's styles with the Scarecrow added: every other style goes through to what was there, untouched */
  function create(G, o) {
    const inner = Prev.create(G, o), sc = createScarecrow(G, o || {});
    let mine = false;
    return Object.assign({}, inner, {
      setCore(c) { inner.setCore(c); sc.setCore(c); },
      setStyle(name) {
        if (name === NAME) { inner.setStyle('classic'); mine = true; return sc.setStyle(NAME); }
        const ok = inner.setStyle(name); if (ok) { sc.setStyle('classic'); mine = false; } return ok;
      },
      // one style at a time: the one that is leaving finishes its way out before the other starts its way in
      pre(t, dt, env) {
        if (mine) { const b = inner.pre(t, dt, env); if (b) return b; return sc.pre(t, dt, env); }
        const c = sc.pre(t, dt, env); if (c) return c; return inner.pre(t, dt, env);
      },
      load: () => (mine ? sc.load() : inner.load()),
      snap() { inner.snap(); sc.snap(); },
      stats: () => { if (mine) return sc.stats(); const c = sc.stats(); return c.shown > 0 ? { ...c, style: inner.stats().style } : inner.stats(); },
      scarecrow: sc, STYLES: STYLES.slice(),
    });
  }
  const STYLES = Prev.STYLES.concat([NAME]);
  const api = Object.assign({}, Prev, { create, STYLES, prev: Prev });
  root.VTMaskV9 = api;
  root.VTMaskScarecrow = { NAME, LOOK, LOOKS: { [NAME]: LOOK }, COUNTS, SEG, buildScarecrow, buildScarecrowSteps, jawWeights, mouthLine, createScarecrow, STYLES,
    /** PHANTOM FORM by hand (a key, a test): the next frame hollows the face for a moment */
    phantom: () => ++PHANTOM_ASK,
    /** ASH REASSEMBLY by hand: the face bursts to embers and reforms */
    ash: () => ++ASH_ASK };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
