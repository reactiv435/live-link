// V9 HOST MASK FACE RIG (Dec 11, replaces the thin-plate-spline skin): the tracker never moves vertices. It drives 14 BONES
// (tools/skin/build_rig.py weights them), each control CLAMPED to an authored range and one-euro smoothed, so nothing can tear:
//   jaw (a hinge: the lower teeth, lower lip and chin ride it), goggles (lenses + bridge + monocle as ONE rigid piece, his brows
//   lift / drop / tilt it), lip corners L R, upper lip, lower lip (on the jaw), whisker pads L R (the whiskers ride them rigidly),
//   nose, cheeks L R, ears L R (a spring). Teeth, goggles, whiskers, hat: 100% one bone, so hardware NEVER bends.
// Rest = a closed, sly grin (corners in); a smile releases the full toothy grin; pucker / funnel narrows it to an O; the jaw
// opens onto a dark throat with a tongue on its floor. Puff, sneer and tongue (always 0 on his phone) come from his points.
// Lids: a velvet lid over each lens (per-person rolling blink baseline); the lens' hot core follows his iris.
//   const S = VTSkinMask.create(G, { base: 'mask/v9/', name: 'hatter' });   S.state() -> 'loading' | 'ready' | 'failed: ...'
//   S.draw({ vp, model, cam, core, e, t, audio, gain, levels })          VTSkinMask.override = { jaw: 1, ... } poses it (range-of-motion sheets)
//   VTSkinMask.debug = 1 paints the dominant bone per vertex (rigid hardware white)
(function (root) {
  'use strict';
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const NB = 22, B = { head: 0, jaw: 1, goggles: 2, cornerR: 3, cornerL: 4, upLip: 5, loLip: 6, padR: 7, padL: 8, nose: 9, cheekR: 10, cheekL: 11, earR: 12, earL: 13, browR: 14, browL: 15, earTipR: 16, earTipL: 17, dangleR: 18, dangleC: 19, dangleL: 20, chain: 21 };   // M5d: floppy ear tips, swinging brass (the chain loops, the pendant)

  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUV;
  layout(location=3) in vec4 aB; layout(location=4) in vec4 aW; layout(location=5) in vec4 aF;
  uniform mat4 uModel, uViewProj, uFit, uBone[${NB}]; uniform vec3 uCam;
  out vec3 vW, vN, vM, vDbg; out vec2 vUV; out float vLens, vGate, vCur, vD, vLow, vBrow, vTeeth, vIn;
  vec3 hue(float i) { return 0.5 + 0.5 * cos(6.2832 * (i / 7.0 + vec3(0.0, 0.33, 0.67))); }
  void main() {
    mat4 S = uBone[int(aB.x)] * aW.x + uBone[int(aB.y)] * aW.y + uBone[int(aB.z)] * aW.z + uBone[int(aB.w)] * aW.w;
    vec3 p = (S * vec4(aPos, 1.0)).xyz, n = mat3(S) * aNrm;
    vec4 w = uModel * (uFit * vec4(p, 1.0)); vW = w.xyz; vN = mat3(uModel) * mat3(uFit) * n; vM = aPos; vUV = vec2(aUV.x, 1.0 - aUV.y);
    float fl = floor(aF.x * 255.0 + 0.5); vLens = mod(fl, 4.0); vGate = (mod(floor(fl / 8.0), 2.0) > 0.5 || vLens > 0.5 || abs(aB.x - 9.0) < 0.5 || max(max(aB.x, aB.y), max(aB.z, aB.w)) > 17.5) ? 0.0 : 1.0;
    vCur = mod(floor(fl / 32.0), 2.0); vLow = mod(floor(fl / 4.0), 2.0); vD = aF.y;
    vBrow = mod(floor(fl / 64.0), 2.0); vTeeth = mod(floor(fl / 16.0), 2.0); vIn = aF.z;
    vDbg = mod(floor(fl / 64.0), 2.0) > 0.5 ? vec3(1.0, 0.9, 0.0) : mod(floor(fl / 32.0), 2.0) > 0.5 ? vec3(0.0, 1.0, 1.0) : mod(floor(fl / 8.0), 2.0) > 0.5 ? vec3(1.0) : (aB.x < 0.5 ? vec3(0.12) : hue(aB.x) * (0.4 + 0.6 * aW.x));
    gl_Position = uViewProj * w;
    if (vBrow > 0.5) { vec4 q = uViewProj * vec4(w.xyz + normalize(uCam - w.xyz) * 0.085 * length(uFit[0].xyz), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }   // the brows are never cut by the brim: they show over it, as in a drawing
  }`;
  // The painted mouth is cut out of the skin. Reveal its replacement
  // on the same vertical line so the cheek stays covered during a turn.
  const LIGHT = `
  uniform float uRevealY;
  vec3 reveal(vec3 col, float y, out float seen) {
    float dy = y - uRevealY, band = dy / 0.035, lt = exp(-band * band);
    seen = smoothstep(-0.03, 0.03, dy);
    if (seen < 0.01 && lt < 0.02) discard;
    return col * seen + vec3(1.6, 0.25, 0.1) * lt * 2.0;
  }
  // M5f the muzzle wears the face's own velvet: a clean crimson velvet patch of the Meshy atlas, mirror-tiled at the cheeks' texel density (0.276 uv / unit)
  vec2 mzUV(vec2 p) { vec2 q = (p - vec2(0.0, -0.45)) * (0.276 / 0.0135); q = abs(mod(q + 1.0, 4.0) - 2.0) - 1.0; return vec2(0.0449, 0.5557) + q * 0.0135; }
  const float PI = 3.14159265;
  float D_GGX(float nh, float r) { float a = r * r, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d + 1e-5); }
  float V_SG(float nl, float nv, float r) { float k = (r + 1.0) * (r + 1.0) / 8.0; return 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) + 1e-5); }
  // Charlie sheen (velvet) distribution + its visibility
  float D_Ch(float nh, float r) { float ir = 1.0 / max(r, 0.05), s2 = 1.0 - nh * nh; return (2.0 + ir) * pow(max(s2, 1e-4), ir * 0.5) / (2.0 * PI); }
  vec3 lobe(vec3 N, vec3 V, vec3 L, vec3 C, vec3 base, float rough, float metal, float cloth, float wrap) {
    vec3 H = normalize(L + V); float nlr = dot(N, L), nl = max(nlr, 0.0), nv = max(dot(N, V), 1e-3), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
    vec3 f0 = mix(vec3(0.04), base, metal), F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
    vec3 spec = D_GGX(nh, rough) * V_SG(nl, nv, rough) * F * nl;
    // diffuse with a wrap (light bleeds round the terminator, warmer: the skin-like read of the cloth)
    float wl = max((nlr + wrap) / (1.0 + wrap), 0.0);
    vec3 dif = (1.0 - metal) * base / PI * mix(vec3(nl), vec3(wl) * vec3(1.0, 0.78, 0.72) + vec3(nl) * 0.0, cloth * 0.85);
    vec3 sh = cloth * mix(base, vec3(1.0, 0.55, 0.55) * dot(base, vec3(0.6)) * 2.2, 0.35) * D_Ch(nh, 0.35) * nl / (4.0 * (nl + nv - nl * nv) + 1e-3);
    return (dif * PI + spec * (1.0 - 0.75 * cloth) + sh * 2.4) * C;
  }`;
  const FS = `#version 300 es
  precision highp float; precision highp sampler2D;
  #define MZ 1
  // MZ 1 = MUZZLE (below) is on
  in vec3 vW, vN, vM, vDbg; in float vCur, vD, vLow, vBrow, vTeeth, vIn; uniform float uCov, uMzOn; uniform vec4 uAp, uMz0, uMz1, uMzE, uMzF, uEaR, uEaL, uEbR, uEbL; uniform vec3 uViewM; in vec2 vUV; in float vLens, vGate; out vec4 o; uniform float uDebug;
  uniform sampler2D uBase, uOrm, uNrm; uniform vec3 uCam, uRight, uUp, uFwd;
  uniform float uGain, uTime, uBass, uBeat, uLevel, uGlowK;
  uniform vec4 uLensR, uLensB;          // centre xy (mask units), glass radius, how CLOSED that lens' lid is (0..1)
  uniform vec4 uGaze;                   // where he looks: red lens xy, blue lens xy (-1..1)
  uniform vec4 uWk, uSock[6];           // HATTER COUNTDOWN (js/v9/hatter-countdown.js): x on, y life (colour reach), z spiral eyes, w gain; the tubes' sockets (mask units) + their flash
  float wkH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float wkN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(wkH(i), wkH(i + vec3(1, 0, 0)), f.x), mix(wkH(i + vec3(0, 1, 0)), wkH(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(wkH(i + vec3(0, 0, 1)), wkH(i + vec3(1, 0, 1)), f.x), mix(wkH(i + vec3(0, 1, 1)), wkH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  ` + LIGHT + `
  // the stage the chrome and brass reflect: a warm soft box up-left, a crimson strip back-left, a steel strip back-right, a dim floor
  vec3 env(vec3 R, float rough, vec3 Lk, vec3 Lr, vec3 Lc) {
    float e = mix(140.0, 2.5, rough), k = 1.0 + e * 0.05;
    vec3 c = vec3(1.0, 0.82, 0.62) * 3.2 * pow(max(dot(R, Lk), 0.0), e) * k
           + vec3(1.0, 0.12, 0.08) * 2.6 * pow(max(dot(R, Lr), 0.0), e * 0.7) * k
           + vec3(0.62, 0.70, 0.80) * 1.5 * pow(max(dot(R, Lc), 0.0), e * 0.7) * k;
    float up = dot(R, uUp);
    c += mix(vec3(0.030, 0.012, 0.010), vec3(0.10, 0.06, 0.04), smoothstep(-0.5, 0.9, up)) * (0.6 + 0.4 * rough);
    c += vec3(0.35, 0.06, 0.04) * pow(max(-dot(R, uFwd) * 0.5 + 0.5, 0.0), 6.0) * 0.4;   // the crimson haze behind the camera
    return c;
  }
  void main() {
    // the lip curtain: covers the teeth from the lip edges in (uCov 1 = a closed mouth), an aperture (the O) cut out of it
    float lipLine = 0.0, rimO = 0.0;
    vec2 mE = (vM.xy - uMzE.xy) / vec2(vM.x > uMzE.x ? uMzF.x : uMzE.z, vM.y > uMzE.y ? uMzE.w : uMzF.y); float er = dot(mE, mE);   // 1 = the muzzle's own rim
    if (uMzOn > 0.5 && vM.y < uMzE.y && er < 0.77) discard;   // nothing of the old jaw may show behind the open mouth
    if (uMzOn > 0.5 && vM.z > -0.3 && ((vGate > 0.5 && er < (vM.y > -0.46 ? 0.40 : 0.55)) || vCur > 0.5)) discard;   // the skin under the muzzle: the muzzle is one closed surface that lies over this edge
    if (vCur < 0.5 && (vTeeth > 0.5 || (uMzOn < 0.5 && vIn > 0.3))) discard;   // M5: the painted mouth under the lips is cut out (vIn = how deep under the lip curtain): modeled teeth + the cavity behind
#if MZ == 0
    if (vCur > 0.5 && uMzOn < 0.5) {
      if (vD < 1.0 - uCov - 0.001) discard;
      vec2 qa = (vM.xy - uAp.xy) / max(uAp.zw, vec2(1e-4)); float ra = dot(qa, qa);
      if (uAp.z > 0.001 && ra < 1.0) discard;
      lipLine = max(1.0 - smoothstep(0.0, 0.14, vD - (1.0 - uCov)), uAp.z > 0.001 ? 1.0 - smoothstep(1.0, 1.18, ra) : 0.0);
      rimO = uAp.z > 0.001 ? smoothstep(1.08, 1.3, ra) * (1.0 - smoothstep(1.6, 2.4, ra)) : 0.0;   // M4: the rolled lip around the O, lit
    }
#endif
    vec4 b = texture(uBase, vUV), m = texture(uOrm, vUV);
    vec3 base = b.rgb; float glow = m.r, rough = clamp(m.g, 0.08, 1.0), metal = m.b, cloth = m.a;
    float sat = (max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b))) / max(max(base.r, max(base.g, base.b)), 1e-3);
    if (vBrow > 0.5) {   // the brow pads: deep wine velvet with a darker crush
      float g0 = dot(base, vec3(0.33)); base = vec3(0.60, 0.40, 0.17) * (0.8 + 0.4 * g0);
      cloth = 0.0; metal = 0.9; rough = 0.55; glow = 0.0;
    }
#if MZ == 0
    if (vCur > 0.5) {   // the lip curtain is velvet (the stretched lip texture only gives it a little grain)
      float g0 = dot(texture(uBase, vUV, 2.5).rgb, vec3(0.33)); float mound = smoothstep(0.0, 0.45, vD) * (1.0 - 0.35 * smoothstep(0.75, 1.0, vD));
      base = vec3(0.21, 0.016, 0.032) * (0.55 + 0.6 * mound) * (0.85 + 0.3 * g0); cloth = 1.0; metal = 0.0; rough = 0.8; glow = 0.0;
    }
#endif
    float lum = dot(base, vec3(0.3, 0.6, 0.1));
    float teeth = (1.0 - smoothstep(0.15, 0.30, sat)) * smoothstep(0.25, 0.45, lum) * step(vM.y, -0.38) * step(-0.62, vM.y);
    // the cloth is cloth (dielectric, matte with a sheen), teeth are enamel; Meshy painted the whole head metal
    metal = metal * (1.0 - cloth) * (1.0 - teeth); rough = mix(rough, 0.82, cloth); rough = mix(rough, 0.35, teeth);
    base = mix(base, base * vec3(1.05, 0.98, 0.9), teeth);
    float paintT = teeth * (1.0 - vCur) * (1.0 - smoothstep(0.17, 0.24, abs(vM.x + 0.05))) * step(vM.y, -0.40);   // M5: no painted teeth beside the modeled ones
    base = mix(base, vec3(0.03, 0.002, 0.005), paintT); metal *= 1.0 - paintT; rough = mix(rough, 0.9, paintT);
    // the gate's crushed wine velvet: the cloth's crimson goes deeper and cooler-dark (AgX would do this offline)
    base = mix(base, base * base * vec3(1.55, 0.74, 0.98), cloth * 0.9);   // M4: deeper wine (the gate's), never purple: R > G, R > B
    float mzZ = 0.0;   // M5e round the authored muzzle the painted mouth (lip bands, painted teeth, brass) melts into the plain velvet the pads are made of
    vec2 zx = dFdx(vM.xy) * 0.276, zy = dFdy(vM.xy) * 0.276;   // the velvet weave's own step on screen, so it is read only where velvet shows
    if (uMzOn > 0.5 && (vGate > 0.5 || vLow > 0.5) && vM.z > 0.02) {   // round the muzzle the painted grin melts into the face's own velvet
      { vec2 zq = (vM.xy - uMzE.xy) / vec2(0.37 + 0.03 * smoothstep(-0.46, -0.60, vM.y), vM.y > uMzE.y ? 0.150 + 0.050 * smoothstep(0.095, 0.145, abs(vM.x - uMzE.x)) : 0.310); float zr = dot(zq, zq); mzZ = vM.y > uMzE.y ? 1.0 - smoothstep(0.42, 1.0, zr + 0.05 * sin(vM.x * 97.0) * sin(vM.y * 113.0 + vM.x * 31.0)) : mix(1.0 - smoothstep(0.62, 1.0, zr), 1.0 - smoothstep(0.93, 0.97, zr), smoothstep(-0.52, -0.60, vM.y)); }
      { vec3 cb = textureGrad(uBase, mzUV(vM.xy), zx, zy).rgb; cb = mix(cb, cb * cb * vec3(1.55, 0.74, 0.98), 0.9); base = mix(base, cb, mzZ); }
      base *= 1.0 - 0.26 * exp(-max(er - 1.0, 0.0) * 3.0); base *= 1.0 - 0.60 * exp(-max(er - 1.0, 0.0) * 5.0) * smoothstep(-0.54, -0.62, vM.y);   // the muzzle sits ON the face: a soft shadow round it
      metal *= 1.0 - mzZ; rough = mix(rough, 0.82, mzZ); cloth = mix(cloth, 1.0, mzZ); glow *= 1.0 - mzZ; }
    vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(uCam - vW);
    { vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUV), du2 = dFdy(vUV);
      vec3 dp2p = cross(dp2, N), dp1p = cross(N, dp1), T = dp2p * du1.x + dp1p * du2.x, B = dp2p * du1.y + dp1p * du2.y;
      float im = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-12);
      vec3 tn = texture(uNrm, vUV).xyz; if (mzZ > 0.004) tn = mix(tn, textureGrad(uNrm, mzUV(vM.xy), zx, zy).xyz, mzZ); tn = tn * 2.0 - 1.0; tn.y = -tn.y; tn.xy *= 1.15;
      vec3 Nm = normalize(mat3(T * im, B * im, N) * tn); if (!any(isnan(Nm))) N = Nm; }
    float browH = 1.0, browR = 1.0;
    { vec3 sx = dFdx(vW), sy = dFdy(vW), mx = dFdx(vM), my = dFdy(vM);   // (screen differences stay outside the branch, so every other pixel skips the rest)
      if (vBrow > 0.5) {
      float sd = vM.x < -0.05 ? -1.0 : 1.0; vec2 bq = sd < 0.0 ? vec2(-(vM.x + 0.250), vM.y + 0.060) : vec2(vM.x - 0.153, vM.y + 0.075); bq.x /= 0.112; bq.y = bq.y / 0.034 + 1.15 * bq.x * bq.x - 0.45;   // along the brow (+ = its outer end), across it
      float sw = bq.x * 3.4 - bq.y * 1.70 + 0.12 * sin(bq.x * 7.0), fr = fract(sw) - 0.5, s1 = abs(fr) * 2.0;
      vec2 dx = vec2(mx.x, my.x) * sd / 0.112, dy = vec2(mx.y, my.y) / 0.034 + 2.3 * bq.x * dx, dw = (3.4 + 0.84 * cos(bq.x * 7.0)) * dx - 1.70 * dy;
      float far = smoothstep(0.35, 0.8, abs(dw.x) + abs(dw.y)), h = mix(1.0 - s1 * s1 * s1, 0.75, far); vec2 dh = dw * (-6.0 * s1 * s1 * sign(fr) * (1.0 - far));
      vec3 r1 = cross(sy, N), r2 = cross(N, sx); float dt = dot(sx, r1), wide = length(sx) / max(length(mx), 1e-6);
      browH = smoothstep(0.05, 0.75, h); N = normalize(abs(dt) * N - 0.0042 * wide * sign(dt) * (dh.x * r1 + dh.y * r2)); base *= mix(vec3(0.55, 0.22, 0.12), vec3(1.0), browH) * (0.80 + 0.30 * sin(sw * 25.1) * (1.0 - far)); rough = mix(0.85, 0.55, browH); browR = smoothstep(-1.10, -0.15, bq.y + 0.35 * sin(sw * 12.6)) * smoothstep(1.0, 0.55, bq.x); } }
    // the lights, in the camera's frame: key warm up-left in front, crimson rim back-left, steel rim back-right, a soft fill, a top light
    vec3 Lk = normalize(-uRight * 0.65 + uUp * 0.62 - uFwd * 0.75), Lr = normalize(-uRight * 0.85 + uUp * 0.30 + uFwd * 0.95),
         Lc = normalize(uRight * 0.9 + uUp * 0.2 + uFwd * 0.85), Lf = normalize(uRight * 0.75 - uFwd * 0.65 - uUp * 0.05), Lt = normalize(uUp * 0.9 - uFwd * 0.25);
    float wrap = 0.45;
    vec3 col = lobe(N, V, Lk, vec3(1.0, 0.88, 0.80) * 2.5, base, rough, metal, cloth, wrap)
             + lobe(N, V, Lr, vec3(1.0, 0.10, 0.14) * 5.0, base, rough, metal, cloth, wrap)
             + lobe(N, V, Lc, vec3(0.75, 0.82, 0.92) * 2.2, base, rough, metal, cloth, wrap)
             + lobe(N, V, Lf, vec3(0.95, 0.75, 0.62) * 0.55, base, rough, metal, cloth, wrap)
             + lobe(N, V, Lt, vec3(1.0, 0.90, 0.80) * 0.9, base, rough, metal, cloth, wrap);
    float nv = max(dot(N, V), 1e-3); vec3 f0 = mix(vec3(0.04), base, metal);
    vec3 Fa = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
    col += env(reflect(-V, N), rough, Lk, Lr, Lc) * Fa * mix(0.45, 1.25, metal) * (1.0 - 0.6 * cloth);
    col += base * (1.0 - metal) * vec3(0.045, 0.028, 0.024);                                   // the haze's ambient
    col += cloth * base * vec3(1.0, 0.22, 0.34) * pow(1.0 - nv, 3.0) * 0.9;                      // velvet catching the light at the edges
    // ---- the lenses: glass glows, a hot core follows his iris, a velvet lid comes down with his blink
    if (vLens > 0.5) {
      bool rl = vLens < 1.5; vec4 L = rl ? uLensR : uLensB, EA = rl ? uEaR : uEaL, EB = rl ? uEbR : uEbL; vec2 gz = rl ? uGaze.xy : uGaze.zw;
      vec2 e = (vM.xy - L.xy) / L.z; vec2 ex = zx / (0.276 * L.z), ey = zy / (0.276 * L.z); float rr = length(e), aa = (abs(dot(e, ex)) + abs(dot(e, ey))) / max(rr, 1e-3) * 1.2 + 0.004, glass = 1.0 - smoothstep(1.0 - aa, 1.0, rr * 0.985);
      vec3 hue = rl ? vec3(1.0, 0.012, 0.010) : vec3(0.012, 0.15, 1.0), hot = rl ? vec3(1.05, 0.040, 0.022) : vec3(0.10, 0.52, 1.35);
      vec3 dome = normalize(N + (uRight * e.x + uUp * e.y) * 0.75);
      vec2 par = -uViewM.xy / max(uViewM.z, 0.35);
      // the lids: velvet over the ball. u = how far down, slant, low = how far up; a blink brings both to one line, a smile bends that line up
      float xin = rl ? e.x : -e.x, happy = EB.x, bl = max(L.w, smoothstep(0.98, 1.08, EA.x + EA.z)), xx = min(e.x * e.x, 1.0);
      float yU = 1.0 - 2.0 * EA.x - EA.y * xin * 1.05 + 0.10 * (1.0 - xx) * (1.0 - EA.x), yL = -1.0 + 2.0 * EA.z * (1.0 - 0.55 * xx), meet = mix(-0.10 - 0.26 * (1.0 - xx), -0.34 + 0.52 * (1.0 - xx), happy);
      yU = mix(yU, meet, bl); yL = mix(yL, meet, bl); float shutK = smoothstep(0.10, -0.02, yU - yL); if (yU < yL) { yU = yL = mix(0.5 * (yU + yL), meet, 0.6); }
      float fy = (abs(ex.y) + abs(ey.y)) * 1.2 + 0.004, up = smoothstep(yU - fy, yU + fy, e.y), lo = 1.0 - smoothstep(yL - fy, yL + fy, e.y), lidM = max(up, lo);
      vec3 ballc = vec3(0.0), wet = vec3(0.0), lidc = vec3(0.0);
      if (lidM < 1.0) {   // (only where the ball can be seen)
      // the ball behind the glass: a lit field, a gear-cut gold ring round the iris, a deep pupil: each a little further in (it moves behind the rim as he turns)
      vec2 pc = gz * 0.40 + par * 0.16, d = e - pc; float rc = length(d), an = atan(d.y, d.x), dir = rl ? 1.0 : -1.0;
      vec3 field = mix(hot * 0.95, hue * 0.34, smoothstep(0.15, 1.0, length(e - par * 0.1 - vec2(0.0, -0.12)))) * (0.92 + 0.22 * uLevel + 0.2 * uBeat);
      float gearR = 0.585 + 0.035 * smoothstep(-0.25, 0.25, sin(an * 14.0 + uTime * 0.35 * dir)), ring = smoothstep(gearR + aa, gearR - aa, rc) * smoothstep(0.475 - aa, 0.475 + aa, rc);
      float fib = 0.72 + 0.28 * sin(an * 23.0 + 3.0 * sin(an * 5.0)), iris = 1.0 - smoothstep(0.48 - aa, 0.48 + aa, rc);
      ballc = mix(field, hue * (0.20 + 0.75 * smoothstep(0.48, 0.20, rc)) * fib + hot * 0.35 * exp(-pow((rc - 0.44) / 0.05, 2.0)), iris);
      vec3 gold = vec3(1.0, 0.70, 0.30) * (0.45 + 1.5 * pow(0.5 + 0.5 * sin(an - 2.2), 2.0)) * (0.7 + 0.3 * smoothstep(0.50, 0.54, rc));
      ballc = mix(ballc, gold, ring);
      float pr = 0.310 * EA.w, pup = 1.0 - smoothstep(pr - aa, pr + aa, rc);
      if (EB.y > 0.01) { vec2 h = d / (0.40 * EA.w); h.y += 0.10; h.x = abs(h.x); float hd = h.y + h.x > 1.0 ? length(h - vec2(0.25, 0.75)) - 0.3536 : min(length(h - vec2(0.0, 1.0)), length(h - 0.5 * max(h.x + h.y, 0.0))) * sign(h.x - h.y);
        vec2 h2 = d / (0.80 * EA.w); h2 += vec2(0.0, 0.52); h2.x = abs(h2.x); hd = h2.y + h2.x > 1.0 ? length(h2 - vec2(0.25, 0.75)) - 0.3536 : min(length(h2 - vec2(0.0, 1.0)), length(h2 - 0.5 * max(h2.x + h2.y, 0.0))) * sign(h2.x - h2.y);
        float hp = (1.0 - smoothstep(-0.02, 0.03, hd)) * min(EB.y, 1.0), hr = exp(-pow(hd / 0.05, 2.0)) * min(EB.y, 1.0);
        ballc = mix(ballc, field * 1.1, min(EB.y, 1.0) * (1.0 - smoothstep(0.6, 0.66, rc))); ballc = mix(ballc, rl ? vec3(0.30, 0.0, 0.03) : vec3(0.75, 0.02, 0.10), hp); ballc = mix(ballc, vec3(1.0, 0.75, 0.40), hr * 0.9); pup *= 1.0 - min(EB.y, 1.0); }
      if (EB.z > 0.01) { float sp = smoothstep(-0.15, 0.25, sin(an * 2.0 * dir - log(max(rc, 0.03)) * 5.0 + uTime * 5.0)); ballc = mix(ballc, mix(hue * 0.10, hot * 1.05, sp), EB.z * iris * (1.0 - pup) * 0.9); }   // mad glee: the iris spins
      ballc = mix(ballc, vec3(0.006, 0.003, 0.006), pup);
      if (uWk.z > 0.001) {   // HATTER COUNTDOWN: at the zero the eyes open on a hypnotic spiral (a log spiral, the two lenses turning opposite ways)
        float r2 = max(rr, 0.015), a2 = atan(e.y, e.x), arm = sin(a2 * 2.0 * dir - log(r2) * 6.5 + uTime * 8.0), sp = smoothstep(-0.25, 0.45, arm);
        ballc = mix(ballc, hue * (0.06 + 2.8 * sp) * (0.75 + 0.5 * smoothstep(1.0, 0.2, r2)) + vec3(2.0, 1.7, 1.5) * exp(-r2 * r2 * 60.0) * 1.6, uWk.z); }
      ballc *= 1.0 - 0.72 * smoothstep(0.70, 1.0, rr);   // the well of the goggle
      ballc *= 1.0 - 0.60 * exp(-max(yU - e.y, 0.0) / 0.13) * step(0.03, EA.x + bl);                                         // the lid's shadow on the ball
      ballc += (hot * 0.6 + 0.4) * EB.w * exp(-pow((e.y - yL - 0.10) / 0.07, 2.0)) * (0.75 + 0.35 * sin(e.x * 13.0 + uTime * 2.2)) * 1.1;   // brimming: a wet line that trembles
      // the glass over it all: a window's light, a small second light, a bright rim low down
      vec2 c1 = e - vec2(-0.33, 0.36) - par * 0.10, c2 = e - vec2(0.30, -0.36) - par * 0.10; c1 = mat2(0.94, 0.34, -0.34, 0.94) * c1;
      float cat = (1.0 - smoothstep(0.13, 0.17, max(abs(c1.x), abs(c1.y) * 0.8))) * (0.55 + 0.45 * smoothstep(-0.012, 0.012, min(abs(c1.x), abs(c1.y)) - 0.008));
      wet = vec3(1.0, 0.97, 0.92) * (cat * 1.9 + (1.0 - smoothstep(0.045, 0.075, length(c2))) * 0.9) + hot * 0.55 * smoothstep(0.80, 0.93, rr) * smoothstep(0.1, -0.8, e.y);
      }
      if (lidM > 0.0) {   // (only where a lid is)
      float onU = step(yL + 0.5 * (yU - yL), e.y), dd = onU > 0.5 ? e.y - yU : yL - e.y;
      vec3 vb = textureGrad(uBase, mzUV(vM.xy * 1.6), zx * 1.6, zy * 1.6).rgb; vb = mix(vb, vb * vb * vec3(1.55, 0.74, 0.98), 0.7) * 1.5;
      float ray = 0.5 + 0.5 * sin(atan(e.x, e.y + 1.9) * 95.0), eng = smoothstep(0.80, 0.97, ray) * smoothstep(0.11, 0.17, dd) * (1.0 - smoothstep(0.42, 0.62, dd));
      lidc = vb * (vec3(1.0, 0.88, 0.80) * 2.0 * clamp((dot(dome, Lk) + 0.45) / 1.45, 0.0, 1.0) + vec3(1.0, 0.9, 0.8) * 1.0 * clamp((dot(dome, Lt) + 0.45) / 1.45, 0.0, 1.0) + 0.30 + vec3(1.6, 0.42, 0.50) * pow(1.0 - clamp(dot(dome, V), 0.0, 1.0), 3.0));   // velvet, in one short step
      lidc *= 1.0 - 0.55 * exp(-pow((dd - 0.30) / 0.045, 2.0)) * onU * smoothstep(0.35, 0.6, 1.0 - yU);                          // the fold above the edge
      lidc *= 0.45 + 0.85 * smoothstep(-0.75, 0.75, e.y * 0.8 - e.x * 0.35); lidc = mix(lidc, vec3(1.0, 0.66, 0.28) * (0.25 + 0.6 * pow(clamp(dot(dome, normalize(Lk + V)), 0.0, 1.0), 6.0)), eng * 0.8);   // round in the light; fine gold rays engraved along the edge
      lidc *= 0.65 + 0.35 * smoothstep(1.0, 0.72, rr);
      float cord = exp(-pow((dd - 0.055) / 0.042, 2.0)); lidc = mix(lidc, vec3(1.0, 0.68, 0.30) * (0.35 + 1.1 * pow(clamp(dot(dome, normalize(Lk + V)), 0.0, 1.0), 14.0) + 0.25 * onU), cord);   // the brass cord on the lid's edge
      lidc = mix(lidc, vec3(0.015, 0.003, 0.005), exp(-pow((e.y - yU) / 0.035, 2.0)) * shutK * 0.95);                           // shut: the dark line where they meet
      }
      vec3 eyec = mix(ballc + wet * (1.0 - lidM), lidc, lidM);
      col = mix(col, eyec, glass);
    } else {
      col += base * glow * uGlowK * 0.5;
    }
    if (vBrow > 0.5) { col = mix(col, vec3(1.42, 0.90, 0.36) * dot(col, vec3(0.30, 0.55, 0.15)), 0.85);   // (gold under a red lamp is still gold)
      col = (col * vec3(1.10, 0.92, 0.62) + vec3(0.27, 0.145, 0.042) * (0.35 + 0.65 * clamp(dot(N, normalize(uUp * 0.8 - uFwd)), 0.0, 1.0))) * mix(0.20, 1.10, browH) * mix(vec3(0.42, 0.05, 0.05), vec3(1.0), browR); }   // the brows: gold hair, chased strand by strand; the grooves between lie in the dark
    col *= 1.0 + 0.6 * rimO;
#if MZ == 0
    col = mix(col, vec3(0.018, 0.0015, 0.003), lipLine * 0.92 * (1.0 - mzZ));   // the lips meet: a dark, soft line
    col = mix(col, vec3(0.16, 0.02, 0.03), max(smoothstep(0.05, 0.5, vTeeth), smoothstep(0.1, 0.3, vIn)) * (1.0 - vCur) * (1.0 - mzZ) * (1.0 - uMzOn));   // M5: round the cut, the inside of the lip
    if (vCur < 0.5 && uAp.z > 0.001) {   // inside the O: whatever is behind the curtain (teeth, gums) is the dark of the throat
      vec2 qo = (vM.xy - uAp.xy) / uAp.zw; float ro = dot(qo, qo);
      col = mix(col, vec3(0.12, 0.018, 0.026) * (0.5 + 0.5 * ro), (1.0 - smoothstep(0.85, 1.15, ro)) * step(-0.62, vM.y) * step(vM.y, -0.36));
    }
#endif
    if (uWk.x > 0.5) {   // HATTER COUNTDOWN: dormant = grey and dim; the colour sprawls out from the tubes' sockets as it wakes (a ragged, veined front)
      float n14 = wkN(vM * 14.0 + 7.0), life = uWk.y, wob = (wkN(vM * 5.5) - 0.5) * 0.5 + (n14 - 0.5) * 0.18, reach = -9.0;   // (two noises a fragment, shared)
      vec3 hot = vec3(0.0);
      for (int i = 0; i < 6; i++) { vec4 sk = uSock[i]; float dd = length(vM - sk.xyz); reach = max(reach, (0.04 + 2.4 * life) - dd * (1.0 + wob)); hot += vec3(1.9, 0.42, 0.08) * sk.w * exp(-dd * dd / 0.010); }
      float ck = max(smoothstep(-0.03, 0.12, reach), smoothstep(0.80, 0.98, life));
      float front = exp(-pow(reach / 0.04, 2.0)) * (1.0 - smoothstep(0.80, 0.97, life)) * step(0.015, life);
      float vein = (1.0 - smoothstep(0.0, 0.06, abs(n14 - 0.5))) * smoothstep(-0.30, -0.02, reach) * (1.0 - ck);
      float gr = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(vec3(gr) * vec3(0.80, 0.78, 0.77), col, ck) * uWk.w;
      col += vec3(1.8, 0.32, 0.10) * front * 1.1 + vec3(1.5, 0.22, 0.08) * vein * (0.25 + 0.6 * life) + hot;
    }
    float seen;
    o = vec4(reveal(col, vM.y, seen) * uGain, 1.0);
    if (uDebug > 0.5) o = vec4(vDbg * (0.35 + 0.65 * max(dot(N, Lk), 0.0)) * seen, 1.0);
  }`;
  // ---- the mouth: a throat (the inside of a bag, seen through the opening) and a tongue on the jaw
  const MVS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aLow; layout(location=3) in vec2 aX;
  uniform mat4 uModel, uViewProj, uFit, uJawM; uniform vec3 uOff; uniform float uKind; uniform vec4 uTw; uniform float uPush, uLipY; uniform vec3 uFwd;   // uTw: the teeth follow the smile (curve, upper row up, lower row up, centre x)
  out vec3 vW, vN, vM; out float vLow; out vec2 vX;
  void main() { vX = aX; vec3 a = aPos; if (uKind > 1.5 && uKind < 2.5) { float tx = a.x - uTw.w; a.y += uTw.x * tx * tx + mix(uTw.y, uTw.z, aLow); }
    vec3 p = mix(a, (uJawM * vec4(a, 1.0)).xyz, uKind > 3.5 ? 0.0 : aLow) + uOff; vec4 w = uModel * (uFit * vec4(p, 1.0)); vW = w.xyz; vN = mat3(uModel) * mat3(uFit) * aNrm; vM = aPos; vLow = aLow; gl_Position = uViewProj * w;
    if (uKind > 4.5) { float k = 0.035 * smoothstep(0.35, 0.9, aLow); vec4 q = uViewProj * vec4(w.xyz - uFwd * k * length(uFit[0].xyz), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }   // its rim lies over the skin, never in it
    else if (uPush > 0.0) { float k = uKind > 1.5 ? mix(1.0, mix(-0.24, 1.0, smoothstep(uLipY - 0.012, uLipY, aPos.y - 0.019 * exp(-(aPos.x - uTw.w) * (aPos.x - uTw.w) / 0.0009))), aX.y) : 1.0; vec4 q = uViewProj * vec4(w.xyz + uFwd * uPush * k, 1.0); gl_Position.z = q.z / q.w * gl_Position.w; } }`;   // what is inside the mouth sorts behind the muzzle: it can only show through the opening
  const MFS = `#version 300 es
  precision highp float;
  in vec3 vW, vN, vM; in float vLow; in vec2 vX; out vec4 o; uniform vec3 uCam, uRight, uUp, uFwd, uC; uniform vec4 uMo, uSleep; uniform float uGain, uKind, uDepth; uniform vec3 uP0, uR0, uP1, uR1, uP2, uR2, uB0, uB1, uBR; uniform sampler2D uBase, uNrm; float al = 1.0;
  ` + LIGHT + `
  void main() {
    vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(uCam - vW);
    if (uKind > 0.5 && dot(N, V) < 0.0) N = -N;   // M5: the tongue and the teeth are closed shapes: light the side we see
    vec3 Lk = normalize(-uRight * 0.65 + uUp * 0.62 - uFwd * 0.75);
    vec3 col;
    float nv = max(dot(N, V), 0.0);
    if (uKind < 0.5) {   // M5d the mouth bag: wine-red by the lips, darker going back (never black), the roof's ridges, a soft occlusion
      float deep = smoothstep(uC.z + 0.10, uC.z - 0.12, vM.z), roof = smoothstep(uC.y - 0.01, uC.y + 0.09, vM.y);
      vec3 base = mix(vec3(0.50, 0.022, 0.045), vec3(0.070, 0.002, 0.008), deep);
      base *= 1.0 + 0.22 * roof * (1.0 - deep) * smoothstep(-0.2, 0.9, sin(vM.z * 110.0));   // the palate's ridges
      col = base * (0.5 + 0.5 * clamp(dot(N, Lk) * 0.5 + 0.5, 0.0, 1.0)) + vec3(1.0, 0.75, 0.72) * pow(max(dot(N, normalize(Lk + V)), 0.0), 30.0) * 0.1 * (1.0 - deep);
    } else if (uKind < 1.5) {   // M5 the tongue: velvet pink-red, wet on top, its sheen at the edges
      vec3 base = vec3(0.62, 0.055, 0.085);   // a strong pink-red
      vec3 Lt = normalize(uUp * 0.9 - uFwd * 0.3);
      col = base * (0.12 + 0.95 * clamp(dot(N, Lk), 0.0, 1.0) + 0.35 * clamp(dot(N, Lt), 0.0, 1.0)) * mix(0.55, 1.0, smoothstep(0.05, 0.5, nv));
      col += vec3(1.0, 0.85, 0.8) * pow(max(dot(N, normalize(Lt + V)), 0.0), 60.0) * 0.55 + vec3(1.0, 0.8, 0.75) * pow(max(dot(N, normalize(Lk + V)), 0.0), 40.0) * 0.4;   // wet
      col += base * vec3(1.0, 0.4, 0.45) * pow(1.0 - nv, 3.0) * 0.6;   // velvet at the edges
      col *= 0.30 + 0.70 * smoothstep(uC.z - 0.02, uC.z + 0.30, vM.z);   // darker at its root, in the mouth
    } else if (uKind > 4.5) {   // M5f the muzzle: MATTE velvet (no gloss); the pads warm rose in the middle, feathered into the cheeks' wine at the edge, whisker dots; 6 = the backing under them
      // the muzzle's cloth and its lips. s = 0 at the lips .. 1 at the skin, d = the distance from the lip's edge, 6 = the plain cloth under its soft rim
      float s = vLow, d = vX.x; vec2 cu = mzUV(vM.xy); vec3 cb = texture(uBase, cu).rgb, base = mix(cb, cb * cb * vec3(1.55, 0.74, 0.98), 0.9);
      vec2 q0 = (vM.xy - uP0.xy) / uR0.xy, q1 = (vM.xy - uP1.xy) / uR1.xy; float r0 = length(q0), r1 = length(q1), rr = min(r0, r1), padK = (1.0 - smoothstep(0.35, 1.05, rr)), ao = mix(1.0, 0.42, smoothstep(0.72, 1.0, rr) * (1.0 - smoothstep(1.02, 1.55, rr)));
      vec2 q = r0 < r1 ? q0 : q1; float sx = r0 < r1 ? -1.0 : 1.0, dots = 0.0, bead = 0.0;
      if (uKind > 5.5) al = 1.0 - smoothstep(0.90, 1.0, s);
      vec2 cc = vec2(vM.x + 0.035, 0.676 - 0.5 * vX.y); cc.y -= 0.010 * exp(-cc.x * cc.x * 1300.0) + 1.1 * cc.x * cc.x; vec2 cn = cc / vec2(0.146, 0.074); float cl = length(cn), chinE = vX.y > 0.9 && uKind < 5.5 ? 1.0 - cl : -1.0, chinP = smoothstep(0.0, 0.035, chinE);   // the chin cup
      float topK = smoothstep(-0.50, -0.42, vM.y) * (1.0 - min(vX.y, 1.0)), wear = topK * ((texture(uBase, cu * 3.1).g - 0.10) * 2.2 + 0.5 * sin(vM.x * 97.0 + 3.0 * sin(vM.y * 61.0)) * sin(vM.y * 113.0 + vM.x * 31.0));   // the upper edge is worn, not cut
      if (uKind < 5.5) al = 1.0 - mix(smoothstep(0.74 - 0.10 * topK, 0.985, s + 0.075 * clamp(wear, -1.0, 1.0) * smoothstep(0.55, 0.75, s)), smoothstep(0.955, 0.995, s), chinP);
      if (al < 0.02) discard;
      base = mix(base, base * vec3(1.75, 2.6, 2.5) + vec3(0.030, 0.006, 0.008), padK * 0.8);   // warm rose on the pads
      vec2 D[6] = vec2[6](vec2(0.22, 0.22), vec2(0.52, 0.18), vec2(0.16, -0.14), vec2(0.46, -0.20), vec2(0.76, -0.02), vec2(0.72, -0.36));
      if (d > 0.022 && uKind < 5.5) for (int k = 0; k < 6; k++) { vec2 dv = q - vec2(D[k].x * sx, D[k].y); float l = length(dv); dots = max(dots, 1.0 - smoothstep(0.075, 0.105, l)); bead = max(bead, 1.0 - smoothstep(0.045, 0.065, l)); }
      vec3 tn = texture(uNrm, cu).xyz * 2.0 - 1.0, Nc = normalize(N + (uRight * tn.x - uUp * tn.y) * 0.6);
      float lip = 1.0 - smoothstep(0.0115, 0.0135, d), pipe = smoothstep(0.0115, 0.0130, d) * (1.0 - smoothstep(0.0170, 0.0190, d));
      vec3 Lr = normalize(-uRight * 0.85 + uUp * 0.30 + uFwd * 0.95), Lc = normalize(uRight * 0.9 + uUp * 0.2 + uFwd * 0.85), Lf = normalize(uRight * 0.75 - uFwd * 0.65 - uUp * 0.05), Lt = normalize(uUp * 0.9 - uFwd * 0.25);
      col = lobe(Nc, V, Lk, vec3(1.0, 0.88, 0.80) * 2.6, base, 0.82, 0.0, 1.0, 0.45) + lobe(Nc, V, Lr, vec3(1.0, 0.10, 0.14) * 5.0, base, 0.82, 0.0, 1.0, 0.45)
          + lobe(Nc, V, Lc, vec3(0.75, 0.82, 0.92) * 2.2, base, 0.82, 0.0, 1.0, 0.45) + lobe(Nc, V, Lf, vec3(0.95, 0.75, 0.62) * 0.55, base, 0.82, 0.0, 1.0, 0.45)
          + lobe(Nc, V, Lt, vec3(1.0, 0.90, 0.80) * 0.9, base, 0.82, 0.0, 1.0, 0.45);
      col += base * vec3(0.045, 0.028, 0.024) + base * vec3(1.0, 0.22, 0.34) * pow(1.0 - nv, 3.0) * 0.9;
      col *= mix(ao, 1.0, 0.75 * topK * smoothstep(0.35, 0.75, s)) * (1.0 - 0.50 * smoothstep(-0.63, -0.735, vM.y)) * (1.0 + 0.45 * exp(-dot((vM.xy + vec2(0.05, 0.628)) * vec2(11.0, 19.0), (vM.xy + vec2(0.05, 0.628)) * vec2(11.0, 19.0))));   // the chin turns under
      col *= 1.0 - 0.34 * smoothstep(0.50, 0.92, s) * smoothstep(0.13, 0.24, abs(vM.x + 0.035)) * smoothstep(-0.62, -0.52, vM.y) * (1.0 - 0.8 * topK);   // toward the cheek it falls into the face's own shade
      col *= 1.0 - 0.55 * exp(-max(-chinE, 0.0) * 14.0) * step(-0.99, chinE);
      if (vX.y > 0.9 && chinP < 0.5 && uKind < 5.5) {   // the jaw is sewn to the cheeks: a row of gold stitches in a soft groove, from the cup up to the corners
        vec2 jd = vec2(vM.x + 0.035, 0.46 - 0.5 * vX.y); float ja = atan(jd.y, jd.x) * 11.0, jf = abs(fract(ja) - 0.5), jl = (s - 0.70 + (fract(ja) - 0.5) * 0.035) / 0.016, je = smoothstep(0.98, 1.06, vX.y) * (1.0 - chinP), js = (1.0 - smoothstep(0.7, 1.0, abs(jl))) * (1.0 - smoothstep(0.27, 0.33, jf)) * je;
        col *= 1.0 - 0.45 * exp(-pow((s - 0.70) / 0.035, 2.0)) * je;
        col = mix(col, vec3(1.0, 0.60, 0.20) * (0.16 + 0.55 * clamp(dot(N, Lk) * 0.6 + 0.4, 0.0, 1.0)) * (1.0 - 0.45 * jl * jl), js); }
      if (chinP > 0.01) {   // an engraved brass cup sits on the chin: a raised rim with rivets, two chased lines, a ruby heart
        float an = atan(cn.y, cn.x), rim = smoothstep(0.0, 0.05, chinE) * (1.0 - smoothstep(0.17, 0.22, chinE)), ba = (smoothstep(0.07, 0.0, chinE) - smoothstep(0.16, 0.19, chinE) * (1.0 - smoothstep(0.21, 0.25, chinE)));
        vec2 dn = cn / max(cl, 0.05); float ra = fract(an * 3.5) - 0.5, rv = length(vec2(ra * 0.27, chinE - 0.11) * vec2(1.0, 0.8)), rb = 1.0 - smoothstep(0.036, 0.048, rv);
        float ln = exp(-pow((chinE - 0.285) / 0.012, 2.0)) + 0.8 * exp(-pow((chinE - 0.33) / 0.010, 2.0)), fl = (0.5 + 0.5 * sin(an * 34.0)) * smoothstep(0.35, 0.40, chinE) * (1.0 - smoothstep(0.50, 0.56, chinE));
        vec2 hp = vec2(cc.x, cc.y - 0.014 + 1.1 * cc.x * cc.x) / 0.0165; float hq = dot(hp, hp) - 1.0, hh = hq * hq * hq - hp.x * hp.x * hp.y * hp.y * hp.y, he = 1.0 - smoothstep(-0.05, 0.05, hh), hr = (1.0 - smoothstep(0.3, 1.3, hh)) * (1.0 - he);
        vec3 Np = normalize(N + (uRight * dn.x + uUp * dn.y) * ba * 1.3 + (uRight * ra * 4.0 + uUp * (chinE - 0.11) * -16.0) * rb + (uRight * hp.x + uUp * hp.y) * 0.45 * (he + hr) + (uRight * cn.x + uUp * (cn.y + 0.25)) * 0.75 * smoothstep(0.20, 0.30, chinE)), Rp = reflect(-V, Np), Hp = normalize(Lk + V);
        float up = dot(Rp, uUp), sky = 0.10 + 1.05 * smoothstep(-0.05, 0.62, up) + 0.34 * smoothstep(0.14, 0.02, abs(up + 0.28)); vec3 gd = vec3(1.12, 0.60, 0.235);
        vec3 pc = gd * (sky * 0.50 + 0.26 * clamp(dot(Np, Lk) * 0.8 + 0.2, 0.0, 1.0)) + vec3(1.0, 0.82, 0.60) * 1.9 * pow(max(dot(Np, Hp), 0.0), 26.0) + vec3(0.9, 0.10, 0.08) * pow(clamp(dot(Rp, Lr), 0.0, 1.0), 4.0) * 0.8;
        pc *= (1.0 - 0.70 * clamp(ln, 0.0, 1.0)) * (1.0 - 0.28 * fl) * (0.88 + 0.24 * cb.r) * (1.0 - 0.45 * smoothstep(-0.685, -0.745, vM.y));
        pc = mix(pc, vec3(0.42, 0.010, 0.022) * (0.35 + 0.9 * clamp(dot(Np, Lk), 0.0, 1.0)) + vec3(1.0, 0.8, 0.76) * pow(max(dot(Np, Hp), 0.0), 50.0), he); pc *= 1.0 - 0.55 * hr;
        col = mix(col, pc, chinP); }
      if (uKind < 5.5) {
        float cleft = exp(-pow((vM.x - uMo.x) / 0.010, 2.0)) * smoothstep(0.014, 0.022, d) * (1.0 - min(vX.y, 1.0)) * (1.0 - smoothstep(0.35, 0.75, s)); col *= 1.0 - 0.72 * cleft;   // the hare's cleft
        col = mix(col, vec3(0.020, 0.004, 0.005), dots * 0.85); vec3 Hk = normalize(Lk + V);
        col = mix(col, vec3(1.0, 0.68, 0.28) * (0.30 + 1.6 * pow(max(dot(N, Hk), 0.0), 12.0)), bead);   // each whisker sits in a small gold bead
        vec3 lb = vec3(0.30, 0.016, 0.028), lc = lb * (0.20 + 0.95 * clamp(dot(N, Lk) * 0.6 + 0.4, 0.0, 1.0)) + lb * vec3(1.4, 0.7, 0.8) * pow(1.0 - nv, 2.5) * 0.5 + vec3(1.0, 0.86, 0.82) * (pow(max(dot(N, Hk), 0.0), 60.0) * 0.8 + pow(max(dot(N, normalize(Lt + V)), 0.0), 26.0) * 0.16);   // satin ruby lips, wet
        lc *= mix(0.25, 1.0, smoothstep(-0.004, 0.005, d)); col = mix(col, lc, lip);
        vec3 gb = vec3(1.0, 0.68, 0.29); float cordN = 0.75 + 0.25 * sin((vM.x + vM.y * 0.6) * 520.0);
        col = mix(col, (gb * (0.22 + 0.55 * clamp(dot(N, Lk) * 0.5 + 0.5, 0.0, 1.0)) + gb * pow(max(dot(N, Hk), 0.0), 18.0) * 1.7) * cordN, pipe);   // the gold cord round the lips
        col = mix(col, vec3(0.085, 0.010, 0.016) * (0.5 + 0.8 * clamp(dot(N, Lk), 0.0, 1.0)), 1.0 - smoothstep(-0.012, -0.002, d));   // inside the lips
      }
    } else if (uKind > 3.5) {   // M5d the modeled lips: wine velvet, a sheen at the rim, a soft wet highlight
      float s = vLow, crest = smoothstep(0.25, 0.55, s) * (1.0 - smoothstep(0.75, 0.95, s));   // M5e s: 0 = sunk into the face .. 1 = tucked into the mouth
      vec3 base = mix(vec3(0.44, 0.035, 0.05), vec3(0.36, 0.024, 0.042), smoothstep(0.3, 0.7, s));
      col = base * (0.22 + 0.85 * clamp(dot(N, Lk) * 0.6 + 0.4, 0.0, 1.0)) + base * vec3(1.5, 0.7, 0.75) * pow(1.0 - nv, 2.5) * 0.35 * crest
          + vec3(1.0, 0.8, 0.78) * pow(max(dot(N, normalize(Lk + V)), 0.0), 32.0) * 0.14 * crest;
      col *= mix(0.5, 1.0, smoothstep(0.0, 0.2, s)) * mix(1.0, 0.3, smoothstep(0.78, 1.0, s));   // the seam's occlusion; the edge tucked into the mouth
    } else if (uKind > 2.5) {   // M5d the gums: smooth wet wine-pink, a soft specular
      vec3 base = vec3(0.40, 0.055, 0.075);
      col = base * (0.3 + 0.7 * clamp(dot(N, Lk) * 0.5 + 0.5, 0.0, 1.0)) * mix(0.6, 1.0, nv) + vec3(1.0, 0.82, 0.8) * pow(max(dot(N, normalize(Lk + V)), 0.0), 36.0) * 0.3;
      col *= 0.55 + 0.45 * smoothstep(uC.z - 0.12, uC.z - 0.02, vM.z);
    } else {             // M5 the teeth: ivory enamel, a warm gum shadow at the root
      float gumK = step(1.5, vX.x), au = step(0.5, vX.x) * (1.0 - gumK); vec3 Hk = normalize(Lk + V), Lt = normalize(uUp * 0.9 - uFwd * 0.3), base = mix(vec3(0.80, 0.73, 0.58), vec3(0.95, 0.62, 0.22), au);
      float root = vLow > 0.5 ? (1.0 - smoothstep(uC.y - 0.052, uC.y - 0.030, vM.y)) : smoothstep(uC.y + 0.010, uC.y + 0.034, vM.y);
      col = base * (0.24 + 0.80 * clamp(dot(N, Lk) * 0.6 + 0.4, 0.0, 1.0)) * mix(0.55, 1.0, nv) + mix(vec3(1.0, 0.95, 0.88), vec3(1.0, 0.75, 0.35), au) * (pow(max(dot(N, Hk), 0.0), 70.0) * 0.9 + 0.8 * au * pow(max(dot(N, Hk), 0.0), 8.0));
      col *= mix(vec3(1.0), vec3(0.95, 0.72, 0.52), root * 0.8 * (1.0 - au));
      if (gumK > 0.5) { base = vec3(0.46, 0.050, 0.070); col = base * (0.25 + 0.7 * clamp(dot(N, Lk) * 0.5 + 0.5, 0.0, 1.0)) * mix(0.6, 1.0, nv) + vec3(1.0, 0.82, 0.8) * (pow(max(dot(N, Hk), 0.0), 40.0) * 0.4 + pow(max(dot(N, Lt + V), 0.0), 40.0) * 0.0); }
      col *= 0.62 + 0.38 * smoothstep(uC.z - 0.16, uC.z - 0.03, vM.z);   // the back teeth sit deeper
    }
    float seen;
    col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.80, 0.78, 0.77), uSleep.x) * (1.0 - uSleep.y); o = vec4(reveal(col, vM.y, seen) * uGain, al);
  }`;

  function ellipsoid(c, r, nu, nv, lowY, inward) {
    const v = [], ix = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = j / nv * Math.PI, b = i / nu * 2 * Math.PI, sx = Math.sin(a) * Math.cos(b), sy = Math.cos(a), sz = Math.sin(a) * Math.sin(b);
      const p = [c[0] + r[0] * sx, c[1] + r[1] * sy, c[2] + r[2] * sz];
      let n = [sx / r[0], sy / r[1], sz / r[2]]; const l = Math.hypot(...n); n = n.map((x) => (inward ? -1 : 1) * x / l);
      const low = lowY === null ? 1 : sstep(lowY + 0.03, lowY - 0.05, p[1]);
      v.push(p[0], p[1], p[2], n[0], n[1], n[2], low);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; if (inward) ix.push(a, a + 1, b, b, a + 1, b + 1); else ix.push(a, b, a + 1, b, b + 1, a + 1); }
    return { v: new Float32Array(v), ix: new Uint16Array(ix) };
  }
  // M5: a rounded-box tooth (superellipsoid, exponent e: 1 = an ellipsoid, small = a box); low = 1 rides the jaw
  function tooth(v, ix, c, r, e, low) {
    const nu = 14, nv = 10, b0 = v.length / 7, sp = (x, k) => Math.sign(x) * Math.pow(Math.abs(x), k);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = j / nv * Math.PI - Math.PI / 2, b = i / nu * 2 * Math.PI - Math.PI;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const p = [c[0] + r[0] * sp(ca, e) * sp(sb, e), c[1] + r[1] * sp(sa, e), c[2] + r[2] * sp(ca, e) * sp(cb, e)];
      let n = [sp(ca, 2 - e) * sp(sb, 2 - e) / r[0], sp(sa, 2 - e) / r[1], sp(ca, 2 - e) * sp(cb, 2 - e) / r[2]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
      v.push(p[0], p[1], p[2], n[0], n[1], n[2], low);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  // M5: the two rows: a hare's two big front incisors over a smaller arch, the lower row behind them (an overbite)
  function teethRows(mc, hw, bite) {
    const v = [], ix = [], cx = mc[0] - 0.01;
    // the muzzle's front (the lip curtain) is z 0.50 at cx and falls away as 0.50 - k u^2 (k 4 to the picture-left, 7 to the right): the rows sit 0.04 behind it
    const zAt = (x) => { const u = x - cx; return 0.50 - (u < 0 ? 4 : 7) * u * u - 0.04; }, yAt = (x) => bite + 0.9 * (x - cx) * (x - cx);
    // upper: 8, the middle two the hare's incisors (long, square, a hair apart)
    const up = [[-0.135, 0.03, 0.026], [-0.103, 0.032, 0.03], [-0.07, 0.034, 0.034], [-0.025, 0.046, 0.05], [0.025, 0.046, 0.05], [0.066, 0.034, 0.034], [0.096, 0.03, 0.03], [0.122, 0.026, 0.026]];
    up.forEach(([dx, wd, h], q) => { const x = cx + dx + 0.0015 * Math.sin(q * 7.3), inc = h > 0.04, hj = h * (1 + 0.06 * Math.sin(q * 12.9)); tooth(v, ix, [x, yAt(x) + hj - (inc ? 0.014 : 0.0) + 0.002 * Math.sin(q * 5.1), zAt(x) + 0.002 * Math.cos(q * 3.7)], [wd * 0.47, hj, 0.02], inc ? 0.6 : 0.72, 0); });   // M5d rounder, a little irregular
    const lo = [[-0.105, 0.026], [-0.07, 0.03], [-0.025, 0.036], [0.025, 0.036], [0.066, 0.03], [0.096, 0.026]];
    lo.forEach(([dx, wd], q) => { const x = cx + dx + 0.0012 * Math.sin(q * 4.1), h = 0.028 * (1 + 0.07 * Math.sin(q * 9.7)); tooth(v, ix, [x, yAt(x) - h + 0.002, zAt(x) - 0.022], [wd * 0.46, h, 0.016], 0.72, 1); });
    return { v: new Float32Array(v), ix: new Uint16Array(ix) };
  }
  function gumRows(mc, bite) {   // M5: the gums the teeth grow from: soft lobes along each arch (upper on the head, lower on the jaw)
    const v = [], ix = [], cx = mc[0] - 0.01, zAt = (x) => { const u = x - cx; return 0.50 - (u < 0 ? 4 : 7) * u * u - 0.04; }, yAt = (x) => bite + 0.9 * (x - cx) * (x - cx);
    for (let x = cx - 0.15; x <= cx + 0.135; x += 0.01) { tooth(v, ix, [x, yAt(x) + 0.068, zAt(x) - 0.016], [0.032, 0.022, 0.028], 1, 0); tooth(v, ix, [x * 0.92 + cx * 0.08, yAt(x) - 0.052, zAt(x) - 0.034], [0.03, 0.02, 0.024], 1, 1); }   // M5d smooth, overlapping
    return { v: new Float32Array(v), ix: new Uint16Array(ix) };
  }
  // M5: the tongue, a 5-bone chain (pitch / yaw per bone, a roll) skinned on the CPU each frame into a small tube
  const TS = 28, TR = 16;
  function tongueIdx() { const ix = []; for (let j = 0; j < TS - 1; j++) for (let i = 0; i < TR; i++) { const a = j * TR + i, b = j * TR + (i + 1) % TR, c = a + TR, d = b + TR; ix.push(a, c, b, b, c, d); } return new Uint16Array(ix); }
  // M5e the authored hare muzzle (rest units): two round whisker pads under the nose (the upper lip, a notch between them where the
  // incisors peek out) and a small round chin on the jaw; the mouth is the gap that opens between them: small, round, capped
  const MZ = { nu: 30, nv: 20 }, MUZZLE = true;
  function unitSphere() { const v = [], ix = [], { nu, nv } = MZ;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = j / nv * Math.PI, b = i / nu * 2 * Math.PI; v.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
    return { v: new Float32Array(v), ix }; }
  function muzzleMesh(out, us, parts) {   // parts: [{ c, r, occ(n) }] -> out (7 floats a vertex: pos, nrm, open-ness)
    const n1 = us.length / 3; let o = 0;
    for (const P of parts) for (let k = 0; k < n1; k++) {
      const sx = us[k * 3], sy = us[k * 3 + 1], sz = us[k * 3 + 2];
      let n = [sx / P.r[0], sy / P.r[1], sz / P.r[2]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
      out[o++] = P.c[0] + P.r[0] * sx; out[o++] = P.c[1] + P.r[1] * sy; out[o++] = P.c[2] + P.r[2] * sz; out[o++] = n[0]; out[o++] = n[1]; out[o++] = n[2]; out[o++] = P.occ(n); }
    return out; }
  function bunnyTeeth(cx, top, z) {   // two front incisors on the head, a small lower row on the jaw
    const v = [], ix = [];
    tooth(v, ix, [cx - 0.0165, top - 0.024, z], [0.0155, 0.026, 0.009], 0.62, 0); tooth(v, ix, [cx + 0.0165, top - 0.024, z], [0.0155, 0.026, 0.009], 0.62, 0);
    [-0.03, -0.01, 0.01, 0.03].forEach((dx, q) => tooth(v, ix, [cx + dx, top - 0.066 + 0.002 * Math.sin(q * 2.3), z - 0.06], [0.0085, 0.009, 0.006], 0.7, 1));
    return { v: new Float32Array(v), ix: new Uint16Array(ix) }; }
  function tongueMesh(out, P) {
    const { root, len, W, H, pitch0, bp, by, roll } = P, pts = [], fr = [];
    let p = root.slice(), pit = pitch0, yaw = 0;
    for (let j = 0; j < TS; j++) {
      const s = j / (TS - 1), k = Math.min(4, Math.floor(s * 5 - 1e-6));
      if (j > 0) { pit += bp[k] / ((TS - 1) / 5); yaw += by[k] / ((TS - 1) / 5); }
      const d = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)];
      if (j > 0) { const st = len / (TS - 1); p = [p[0] + d[0] * st, p[1] + d[1] * st, p[2] + d[2] * st]; }
      let S = [d[2], 0, -d[0]]; const sl = Math.hypot(...S) || 1; S = S.map((x) => x / sl);
      let U = [d[1] * S[2] - d[2] * S[1], d[2] * S[0] - d[0] * S[2], d[0] * S[1] - d[1] * S[0]];
      const rr = roll * s, cr = Math.cos(rr), sr = Math.sin(rr); const S2 = S.map((x, q) => x * cr + U[q] * sr), U2 = U.map((x, q) => x * cr - S[q] * sr);
      const tip = Math.sqrt(Math.max(0, 1 - Math.pow(s, 7))), w = W * (0.78 + 0.22 * Math.sin(Math.PI * Math.min(1, s * 1.4))) * Math.max(tip, 0.02), h = H * (1 - 0.45 * s) * Math.max(tip, 0.02) * (P.soft ? 0.12 + 0.88 * sstep(0, 0.3, s) : 1);
      for (let i = 0; i < TR; i++) {
        const a = i / TR * 2 * Math.PI, cu = Math.cos(a), sv = Math.sin(a);
        const yy = sv > 0 ? sv * (1 - (P.soft ? 0.55 * sstep(0.15, 0.5, s) : 0.55) * Math.exp(-Math.pow(cu / 0.3, 2))) : sv * 0.7;   // a groove down its middle on top
        const x = w * cu, y = h * yy;
        pts.push(p[0] + S2[0] * x + U2[0] * y, p[1] + S2[1] * x + U2[1] * y, p[2] + S2[2] * x + U2[2] * y);
      }
    }
    const at = (j, i) => (j * TR + ((i + TR) % TR)) * 3;
    for (let j = 0; j < TS; j++) for (let i = 0; i < TR; i++) {
      const jn = Math.min(TS - 1, j + 1), jp = Math.max(0, j - 1), a = at(j, i + 1), b = at(j, i - 1), c = at(jn, i), e = at(jp, i);
      const du = [pts[a] - pts[b], pts[a + 1] - pts[b + 1], pts[a + 2] - pts[b + 2]], dv = [pts[c] - pts[e], pts[c + 1] - pts[e + 1], pts[c + 2] - pts[e + 2]];
      let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]; const l = Math.hypot(...n) || 1;
      const o = (j * TR + i) * 7, q = at(j, i); out[o] = pts[q]; out[o + 1] = pts[q + 1]; out[o + 2] = pts[q + 2]; out[o + 3] = n[0] / l; out[o + 4] = n[1] / l; out[o + 5] = n[2] / l; out[o + 6] = 1;
    }
    return out;
  }
  // M5d the lips: a closed loop round the mouth's opening (the upper edge, then the lower back), smoothed, swept with a soft round
  // profile, thinner to the corners; each edge point = the lip curtain's cut (depth t, the O) on its column, skinned like the face
  function lipMesh(st, t, ap) {
    const B = st.bones, p0 = st.p0, BU = st.lipBU, WU = st.lipWU;
    const sk = (i) => { let x = 0, y = 0, z = 0; const px = p0[i * 8], py = p0[i * 8 + 1], pz = p0[i * 8 + 2];
      for (let k = 0; k < 4; k++) { const w = WU[i * 4 + k] / 255; if (w <= 0) continue; const m = BU[i * 4 + k] * 16;
        x += w * (B[m] * px + B[m + 4] * py + B[m + 8] * pz + B[m + 12]); y += w * (B[m + 1] * px + B[m + 5] * py + B[m + 9] * pz + B[m + 13]); z += w * (B[m + 2] * px + B[m + 6] * py + B[m + 10] * pz + B[m + 14]); }
      return [x, y, z]; };
    const inO = (i) => ap[2] > 0.001 && Math.pow((p0[i * 8] - ap[0]) / ap[2], 2) + Math.pow((p0[i * 8 + 1] - ap[1]) / ap[3], 2) < 1;
    const edge = (ch) => { let k = ch.findIndex((c) => c.d >= t - 1e-3 && !inO(c.i)); if (k < 0) k = ch.length - 1;
      const a = sk(ch[k].i); if (k === 0) return a; const b = sk(ch[k - 1].i), f = ch[k].d > ch[k - 1].d ? Math.min(1, Math.max(0, (ch[k].d - t) / (ch[k].d - ch[k - 1].d))) : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
    const U = st.lipU.map(edge), L = st.lipL.map(edge).reverse(), raw = U.concat(L), up = raw.map((_, i) => i < U.length), n = raw.length;
    let q = raw; for (let it = 0; it < 5; it++) q = q.map((p, i) => { const a = q[(i - 1 + n) % n], c = q[(i + 1) % n]; return [0.25 * a[0] + 0.5 * p[0] + 0.25 * c[0], 0.25 * a[1] + 0.5 * p[1] + 0.25 * c[1], 0.25 * a[2] + 0.5 * p[2] + 0.25 * c[2]]; });
    { let cx = 0, cy = 0, mnx = 9, mxx = -9, mny = 9, mxy = -9; q.forEach((p) => { cx += p[0] / n; cy += p[1] / n; mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); });
      const hx = Math.max(1e-3, (mxx - mnx) / 2), hy = Math.max(1e-3, (mxy - mny) / 2), mx = (mnx + mxx) / 2, my = (mny + mxy) / 2;
      q = q.map((p) => { const ph = Math.atan2(p[1] - my, p[0] - mx), c = Math.cos(ph), sn = Math.sin(ph), R = Math.pow(Math.pow(Math.abs(c / hx), 2.6) + Math.pow(Math.abs(sn / hy), 2.6), -1 / 2.6);
        return [p[0] + (mx + R * c - p[0]) * 0.4, p[1] + (my + R * sn - p[1]) * 0.4, p[2]]; }); }   // M5e rounder, not boxy
    const pts = [], isUp = [], uu = [];
    for (let i = 0; i < n; i++) { const P0 = q[(i - 1 + n) % n], P1 = q[i], P2 = q[(i + 1) % n], P3 = q[(i + 2) % n];
      for (let s = 0; s < 2; s++) { const h = s / 2, h2 = h * h, h3 = h2 * h; pts.push([0, 1, 2].map((c) => 0.5 * (2 * P1[c] + (-P0[c] + P2[c]) * h + (2 * P0[c] - 5 * P1[c] + 4 * P2[c] - P3[c]) * h2 + (-P0[c] + 3 * P1[c] - 3 * P2[c] + P3[c]) * h3)));
        isUp.push(up[i]); uu.push(up[i] ? (i + h) / Math.max(1, U.length - 1) : (i - U.length + h) / Math.max(1, L.length - 1)); } }
    const NL = pts.length, TL = st.lipTL, out = st.lipV;
    for (let j = 0; j < NL; j++) {
      const a = pts[(j - 1 + NL) % NL], c = pts[(j + 1) % NL], p = pts[j]; let T3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const tl = Math.hypot(...T3) || 1; T3 = T3.map((x) => x / tl);
      let N2 = [-T3[1], T3[0], 0]; if ((isUp[j] && N2[1] < 0) || (!isUp[j] && N2[1] > 0)) N2 = N2.map((x) => -x);
      const dt = N2[0] * T3[0] + N2[1] * T3[1] + N2[2] * T3[2]; N2 = N2.map((x, k) => x - dt * T3[k]); const nl = Math.hypot(...N2) || 1; N2 = N2.map((x) => x / nl);
      const Bv = [T3[1] * N2[2] - T3[2] * N2[1], T3[2] * N2[0] - T3[0] * N2[2], T3[0] * N2[1] - T3[1] * N2[0]];
      const u = Math.min(1, Math.max(0, uu[j])), r = (isUp[j] ? 0.015 : 0.023) * (0.2 + 0.8 * Math.sqrt(Math.sin(Math.PI * u)));
      // M5e the lip sinks into the face: F = forward off the face; the outer slope is long and shallow and ends under the surface, the inner edge rolls under
      let F = [-T3[0] * T3[2], -T3[1] * T3[2], 1 - T3[2] * T3[2]]; const fl = Math.hypot(...F) || 1; F = F.map((x) => x / fl);
      const cc = [p[0] + N2[0] * r * 0.15 - F[0] * r * 0.45, p[1] + N2[1] * r * 0.15 - F[1] * r * 0.45, p[2] + N2[2] * r * 0.15 - F[2] * r * 0.45];
      for (let i = 0; i < TL; i++) { const s = i / (TL - 1), th = -0.32 * Math.PI + s * 1.62 * Math.PI, ca = Math.cos(th), sa = Math.sin(th), o = (j * TL + i) * 7;
        const ax = ca > 0 ? 2.1 : 0.9;   // the outer slope is long and shallow, the inner side round
        let nn = [ca / ax * N2[0] + sa * F[0], ca / ax * N2[1] + sa * F[1], ca / ax * N2[2] + sa * F[2]]; const k = ca > 0 ? Math.max(0, 1 - sa) * 0.5 : 0;
        nn = [nn[0] + F[0] * k, nn[1] + F[1] * k, nn[2] + F[2] * k]; const nl2 = Math.hypot(...nn) || 1;   // the outer slope's normal leans to the face's
        out[o] = cc[0] + (ca * ax * N2[0] + sa * F[0]) * r; out[o + 1] = cc[1] + (ca * ax * N2[1] + sa * F[1]) * r; out[o + 2] = cc[2] + (ca * ax * N2[2] + sa * F[2]) * r;
        out[o + 3] = nn[0] / nl2; out[o + 4] = nn[1] / nl2; out[o + 5] = nn[2] / nl2; out[o + 6] = s; }
    }
    return out;
  }
  // ---- small column-major matrix helpers (mask units)
  const I4 = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
  const T = (x, y, z) => { const m = I4(); m[12] = x; m[13] = y; m[14] = z; return m; };
  function rotAbout(c, ax, ang) {   // rotation about axis 'x' | 'z' through point c
    const m = I4(), cs = Math.cos(ang), sn = Math.sin(ang);
    if (ax === 'x') { m[5] = cs; m[6] = sn; m[9] = -sn; m[10] = cs; } else if (ax === 'z') { m[0] = cs; m[1] = sn; m[4] = -sn; m[5] = cs; } else { m[0] = cs; m[2] = -sn; m[8] = sn; m[10] = cs; }
    return mul(T(c[0], c[1], c[2]), mul(m, T(-c[0], -c[1], -c[2])));
  }
  // ---- one-euro filter (per control): steady when still, quick when it moves (the brows no longer lag)
  function OneEuro(minCut = 2.0, beta = 2.5, dCut = 1.0) {
    let x = null, dx = 0;
    const al = (cut, dt) => { const r = 2 * Math.PI * cut * dt; return r / (r + 1); };
    return (v, dt) => { if (x === null) { x = v; return v; } const d = (v - x) / dt; dx += (d - dx) * al(dCut, dt); const cut = minCut + beta * Math.abs(dx); x += (v - x) * al(cut, dt); return x; };
  }
  // ---- PERFECT SYNC: the 52 ARKit / MediaPipe blendshapes, each AUTHORED as a pose of the rig (mask units; the grin is ~0.5
  // wide). A frame's pose = sum of (score through its response curve) x (that shape's pose), then every parameter is clamped
  // to its authored range: bounded by construction. Person's LEFT = picture right = x > 0 = the 'L' bones.
  const ARKIT = ['_neutral', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
    'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft',
    'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose',
    'mouthDimpleLeft', 'mouthDimpleRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight',
    'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthSmileLeft',
    'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight', 'tongueOut'];
  // pose parameters: [name, lo, hi]
  const PRM = [['jawAng', 0, 0.5], ['jawX', -0.04, 0.04], ['jawY', -0.02, 0.02], ['jawZ', -0.01, 0.035], ['gogY', -0.04, 0.034], ['gogZ', -0.01, 0.02], ['gogRoll', -0.09, 0.09],
    ['cRx', -0.1, 0.1], ['cRy', -0.08, 0.08], ['cRz', -0.03, 0.04], ['cLx', -0.1, 0.1], ['cLy', -0.08, 0.08], ['cLz', -0.03, 0.04],
    ['upX', -0.045, 0.045], ['upY', -0.04, 0.05], ['upZ', -0.03, 0.075], ['loX', -0.045, 0.045], ['loY', -0.05, 0.05], ['loZ', -0.03, 0.075],
    ['pRx', -0.06, 0.06], ['pRy', -0.02, 0.06], ['pRz', -0.01, 0.04], ['pLx', -0.06, 0.06], ['pLy', -0.02, 0.06], ['pLz', -0.01, 0.04],
    ['noseY', -0.01, 0.05], ['kRx', -0.08, 0.08], ['kRy', -0.02, 0.07], ['kRz', -0.01, 0.06], ['kLx', -0.08, 0.08], ['kLy', -0.02, 0.07], ['kLz', -0.01, 0.06],
    ['lidR', 0, 1], ['lidL', 0, 1], ['eyeRx', -1, 1], ['eyeRy', -1, 1], ['eyeLx', -1, 1], ['eyeLy', -1, 1], ['tongue', 0, 1], ['wideR', 0, 1], ['wideL', 0, 1],
    ['bRy', -0.032, 0.042], ['bRr', -0.34, 0.34], ['bLy', -0.032, 0.042], ['bLr', -0.34, 0.34], ['O', 0, 1], ['show', 0, 1], ['sqR', 0, 0.42], ['sqL', 0, 0.42]];
  const PI_ = Object.fromEntries(PRM.map((p, i) => [p[0], i]));
  const both = (side, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace('#', side), v]));
  const SHAPES = {
    browDownLeft: { gogY: -0.02, gogRoll: -0.04, bLy: -0.022, bLr: 0.26 }, browDownRight: { gogY: -0.02, gogRoll: 0.04, bRy: -0.022, bRr: -0.26 },
    browInnerUp: { gogY: 0.026, gogZ: 0.01, bRy: 0.022, bLy: 0.022, bRr: 0.22, bLr: -0.22 },
    browOuterUpLeft: { gogY: 0.01, gogRoll: 0.05, bLy: 0.02, bLr: 0.2 }, browOuterUpRight: { gogY: 0.01, gogRoll: -0.05, bRy: 0.02, bRr: -0.2 },
    cheekPuff: { kRx: -0.045, kRz: 0.04, kLx: 0.045, kLz: 0.04, pRx: -0.03, pRz: 0.025, pLx: 0.03, pLz: 0.025, cRx: -0.02, cLx: 0.02 },
    cheekSquintLeft: { kLy: 0.03, kLz: 0.015, sqL: 0.36, gogY: 0.006 }, cheekSquintRight: { kRy: 0.03, kRz: 0.015, sqR: 0.36, gogY: 0.006 },
    eyeBlinkLeft: { lidL: 1 }, eyeBlinkRight: { lidR: 1 },
    eyeLookDownLeft: { eyeLy: -1 }, eyeLookDownRight: { eyeRy: -1 }, eyeLookUpLeft: { eyeLy: 1 }, eyeLookUpRight: { eyeRy: 1 },
    eyeLookInLeft: { eyeLx: -1 }, eyeLookOutLeft: { eyeLx: 1 }, eyeLookInRight: { eyeRx: 1 }, eyeLookOutRight: { eyeRx: -1 },
    eyeSquintLeft: { sqL: 0.4, kLy: 0.03 }, eyeSquintRight: { sqR: 0.4, kRy: 0.03 }, eyeWideLeft: { wideL: 1, gogY: 0.006 }, eyeWideRight: { wideR: 1, gogY: 0.006 },
    jawForward: { jawZ: 0.035 }, jawLeft: { jawX: 0.04 }, jawRight: { jawX: -0.04 }, jawOpen: { jawAng: 0.46 },
    mouthClose: { loY: 0.045, upY: -0.02 },
    mouthDimpleLeft: { cLx: 0.018, cLz: -0.012 }, mouthDimpleRight: { cRx: -0.018, cRz: -0.012 },
    mouthFrownLeft: { cLy: -0.062, pLy: -0.01 }, mouthFrownRight: { cRy: -0.062, pRy: -0.01 },
    mouthFunnel: { cRx: 0.085, cLx: -0.085, cRy: 0.01, cLy: 0.01, upZ: 0.075, loZ: 0.075, cRz: 0.03, cLz: 0.03, upY: 0.018, loY: -0.022, O: 1 },
    mouthLeft: { cRx: 0.04, cLx: 0.04, upX: 0.04, loX: 0.04 }, mouthRight: { cRx: -0.04, cLx: -0.04, upX: -0.04, loX: -0.04 },
    mouthLowerDownLeft: { loY: -0.022, loX: 0.006 }, mouthLowerDownRight: { loY: -0.022, loX: -0.006 },
    mouthPressLeft: { cLy: -0.006, upY: -0.008, loY: 0.008 }, mouthPressRight: { cRy: -0.006, upY: -0.008, loY: 0.008 },
    mouthPucker: { cRx: 0.1, cLx: -0.1, cRy: 0.012, cLy: 0.012, upZ: 0.075, loZ: 0.075, cRz: 0.04, cLz: 0.04, upY: 0.008, loY: -0.008, O: 0.7 },
    mouthRollLower: { loZ: -0.025, loY: 0.015 }, mouthRollUpper: { upZ: -0.025, upY: -0.012 },
    mouthShrugLower: { loY: 0.026, loZ: 0.015 }, mouthShrugUpper: { upY: 0.022 },
    mouthSmileLeft: { cLx: 0.05, cLy: 0.066, pLx: 0.012, pLy: 0.03, kLy: 0.04, kLz: 0.02, noseY: 0.006, sqL: 0.4, gogY: 0.008, show: 1 }, mouthSmileRight: { cRx: -0.05, cRy: 0.066, pRx: -0.012, pRy: 0.03, kRy: 0.04, kRz: 0.02, noseY: 0.006, sqR: 0.4, gogY: 0.008, show: 1 },
    mouthStretchLeft: { cLx: 0.045, cLy: -0.016, show: 0.6 }, mouthStretchRight: { cRx: -0.045, cRy: -0.016, show: 0.6 },
    mouthUpperUpLeft: { upY: 0.017, pLy: 0.012, show: 0.5 }, mouthUpperUpRight: { upY: 0.017, pRy: 0.012, show: 0.5 },
    noseSneerLeft: { noseY: 0.021, pLy: 0.042, upY: 0.009, show: 0.45 }, noseSneerRight: { noseY: 0.021, pRy: 0.042, upY: 0.009, show: 0.45 },
    tongueOut: { tongue: 1, jawAng: 0.2, show: 0.9 },   // M5: the jaw drops for it, the lips bare the teeth
  };
  // the rest pose: a closed, sly grin (corners in). A smile releases it; the jaw opening halves it
  const REST = { cRx: 0.05, cLx: -0.05, cRy: -0.008, cLy: -0.008 };
  // response curves: [gain, gamma, dead zone]. Brows / lids / sneer are pushed (small real moves must READ on a rabbit)
  const CURVE = (n) => /^brow/.test(n) ? [1.8, 0.7, 0.03] : /^eyeLook/.test(n) ? [1.6, 1, 0.02] : /^eyeBlink/.test(n) ? [1, 1, 0] : /^(mouthSmile|mouthFrown|cheekSquint|eyeSquint)/.test(n) ? [1.35, 0.75, 0.05]
    : /^(mouthPucker|mouthFunnel)/.test(n) ? [1.4, 0.8, 0.08] : n === 'jawOpen' ? [1.25, 0.85, 0.04] : /^(noseSneer|cheekPuff)/.test(n) ? [1.5, 0.8, 0.03] : [1.3, 0.85, 0.04];
  const curve = (v, [gain, gamma, dead]) => Math.min(1, Math.pow(clamp01((v - dead) / (1 - dead)), gamma) * gain);
  const SHAPE_V = Object.fromEntries(Object.entries(SHAPES).map(([n, o]) => { const v = new Float32Array(PRM.length); for (const k in o) v[PI_[k]] = o[k]; return [n, v]; }));

  // ======== HATTER PERFORMANCE (Dec 25): the 52 scores -> an ACTED face. Pure numbers: no page, no GL, so tests drive it directly.
  //   scores -> steady evidence (own resting level, own range) -> one leading emotion (with hysteresis) + a direct layer for the
  //   small moves + speech (its own fast layer) -> springs (each part its own speed and bounce) -> A.x[], read by name with A.g(name).
  // Sides are anatomical like the bones: R = the picture's left. ears / brows / corners: + = up, out, forward.
  const ACT = [   // name, rest, spring Hz, damping, lo, hi
    ['bRy', 0, 5.4, 0.52, -0.05, 0.050], ['bLy', 0, 5.0, 0.50, -0.05, 0.050], ['bRr', 0, 5.6, 0.55, -0.62, 0.62], ['bLr', 0, 5.2, 0.52, -0.62, 0.62],   // r: + = the inner end up (worry), - = down (cross)
    ['uR', 0.17, 8.5, 0.72, 0, 1], ['uL', 0.17, 8.5, 0.72, 0, 1], ['sR', 0, 6.5, 0.62, -0.7, 0.7], ['sL', 0, 6.5, 0.62, -0.7, 0.7],                      // upper lid: how far down; slant, + = inner end down
    ['lR', 0.05, 6.8, 0.68, 0, 0.6], ['lL', 0.05, 6.8, 0.68, 0, 0.6], ['pR', 1, 5.0, 0.55, 0.3, 1.5], ['pL', 1, 4.8, 0.52, 0.3, 1.5],                      // lower lid; pupil size
    ['heart', 0, 5.0, 0.55, 0, 1.15], ['swirl', 0, 3.0, 0.9, 0, 1], ['wet', 0, 2.0, 1.0, 0, 1],
    ['gy', 0, 5.0, 0.5, -0.03, 0.03], ['gz', 0, 4.5, 0.45, -0.02, 0.05], ['gr', 0, 4.5, 0.55, -0.09, 0.09], ['gs', 1.03, 4.6, 0.42, 0.95, 1.16],
    ['eR', 0, 2.7, 0.36, -0.42, 0.56], ['eL', 0, 2.5, 0.34, -0.42, 0.56], ['xR', 0, 2.9, 0.40, -0.70, 0.45], ['xL', 0, 2.7, 0.38, -0.70, 0.45],            // ears: out, forward
    ['tR', 0, 2.1, 0.32, -0.75, 1.7], ['tL', 0, 1.9, 0.30, -0.75, 1.7],                                                                                 // ear tips: + = they flop out
    ['mw', 0.125, 7.5, 0.62, 0.045, 0.205], ['cR', 0.005, 6.0, 0.52, -0.075, 0.095], ['cL', 0.005, 5.7, 0.50, -0.075, 0.095], ['mx', 0, 5.5, 0.6, -0.05, 0.05],
    ['upR', 0, 6.5, 0.6, 0, 1], ['upL', 0, 6.2, 0.6, 0, 1], ['low', 0, 6.5, 0.7, 0, 1], ['pout', 0, 5.0, 0.55, 0, 1], ['wob', 0, 4.0, 0.7, -1, 1],
    ['puR', 0, 4.6, 0.42, 0, 1], ['puL', 0, 4.4, 0.40, 0, 1], ['ton', 0, 4.2, 0.55, 0, 1], ['tonx', 0, 3.0, 0.5, -1, 1],
    ['sq', 0, 4.2, 0.36, -0.09, 0.12], ['roll', 0, 2.4, 0.5, -0.13, 0.13], ['pitch', 0, 2.6, 0.45, -0.12, 0.12], ['hop', 0, 3.4, 0.35, -0.04, 0.06],
    ['wR', 0, 3.6, 0.34, -0.4, 0.34], ['wL', 0, 3.4, 0.33, -0.4, 0.34], ['ny', 0, 7.0, 0.5, -0.008, 0.03], ['gxR', 0, 6, 0.8, -0.5, 0.5], ['gxL', 0, 6, 0.8, -0.5, 0.5], ['gyE', 0, 6, 0.8, -0.5, 0.5],
    ['jaw', 0, 13, 0.95, 0, 1], ['rnd', 0, 10, 0.85, 0, 1], ['seal', 0, 16, 1, 0, 1], ['fv', 0, 13, 0.95, 0, 1], ['shiver', 0, 5, 0.9, 0, 1]];
  const AI = Object.fromEntries(ACT.map((a, i) => [a[0], i]));
  // the emotions, as poses of the whole face. `#`/`~` = the leading side / the other one (a wink, a sly corner, one brow)
  const FEEL = {
    joy: { 'bRy bLy': 0.022, 'bRr bLr': 0.06, 'uR uL': 0.08, 'lR lL': 0.36, 'cR cL': 0.068, mw: 0.172, 'upR upL': 0.45, 'eR eL': -0.16, 'xR xL': 0.16, 'tR tL': -0.16, sq: 0.018, 'wR wL': 0.24, 'pR pL': 1.12, hop: 0.012, 'gs': 1.05 },
    laugh: { 'bRy bLy': 0.045, 'bRr bLr': 0.16, uR: 0.58, uL: 0.54, 'lR lL': 0.56, 'cR cL': 0.080, mw: 0.178, 'upR upL': 0.6, jaw: 0.62, eR: 0.33, eL: 0.31, 'xR xL': -0.34, 'tR tL': 0.34, sq: 0.03, pitch: -0.085, 'wR wL': 0.32, 'puR puL': 0.25, hop: 0.02 },
    sly: { 'b#y': 0.052, 'b#r': -0.04, 'b~y': -0.022, 'b~r': -0.30, 'u#': 0.30, 'u~': 0.50, 's#': 0.10, 's~': 0.26, 'lR lL': 0.24, 'c#': 0.088, 'c~': -0.006, mw: 0.142, mx: 0.022, 'up#': 0.75, 'up~': 0, 'e#': -0.22, 'e~': 0.36, 'x~': -0.15, 't~': 0.35, gx: 0.42, roll: 0.055, 'w#': 0.30, 'w~': -0.05, 'pR pL': 0.86 },
    smug: { 'bRy bLy': 0.056, 'bRr bLr': -0.14, 'uR uL': 0.46, 'sR sL': 0.10, 'lR lL': 0.34, cR: 0.092, cL: 0.040, mw: 0.105, mx: -0.020, 'puR puL': 0.70, 'eR eL': -0.24, 'xR xL': -0.55, 'tR tL': -0.40, pitch: -0.115, roll: -0.045, 'wR wL': 0.12, gyE: -0.22, 'pR pL': 0.85, 'seal': 0.9 },
    surprise: { 'bRy bLy': 0.028, 'bRr bLr': 0.05, 'uR uL': 0, 'lR lL': 0, 'pR pL': 0.66, gz: 0.03, gs: 1.09, 'eR eL': -0.34, 'xR xL': 0.10, 'tR tL': -0.20, 'cR cL': 0.004, mw: 0.075, jaw: 0.34, rnd: 0.85, sq: 0.06, hop: 0.02, ny: 0.01, 'wR wL': 0.10 },
    shock: { 'bRy bLy': 0.062, 'bRr bLr': 0.16, 'uR uL': 0, 'lR lL': 0, pR: 0.36, pL: 0.40, gz: 0.045, gs: 1.15, 'eR eL': 0.38, 'xR xL': 0.05, 'tR tL': -0.55, 'cR cL': -0.020, mw: 0.095, jaw: 0.9, rnd: 0.7, sq: 0.11, hop: 0.045, 'wR wL': 0.33, shiver: 0.35, 'low': 0.3 },
    anger: { 'bRy bLy': -0.046, 'bRr bLr': -0.56, 'uR uL': 0.30, 'sR sL': 0.50, 'lR lL': 0.20, 'pR pL': 0.72, 'cR cL': -0.040, mw: 0.150, 'upR upL': 0.55, low: 0.85, jaw: 0.10, 'puR puL': 0.70, 'eR eL': 0.42, 'xR xL': -0.45, 'tR tL': -0.10, sq: -0.055, pitch: 0.05, 'wR wL': -0.12, ny: 0.018, shiver: 0.30 },
    disgust: { 'b#y': -0.030, 'b#r': -0.34, 'b~y': 0.012, 'b~r': -0.05, 'u#': 0.46, 'u~': 0.32, 's#': 0.18, 'l#': 0.32, 'l~': 0.30, 'c#': 0.022, 'c~': -0.058, mw: 0.118, mx: -0.012, 'up#': 0.9, 'up~': 0.1, jaw: 0.20, ton: 0.80, tonx: -0.2, 'e#': 0.38, 'e~': 0.33, 'xR xL': -0.50, 'tR tL': 0.25, roll: -0.055, pitch: -0.05, ny: 0.03, 'wR wL': -0.18, sq: -0.02, gx: -0.3 },
    sad: { 'bRy bLy': 0.016, 'bRr bLr': 0.52, 'uR uL': 0.30, 'sR sL': -0.52, 'lR lL': 0.10, pR: 1.32, pL: 1.28, wet: 1, 'cR cL': -0.064, mw: 0.112, pout: 1, wob: 0.25, eR: 0.26, eL: 0.24, 'xR xL': 0.12, 'tR tL': 1.55, sq: -0.03, pitch: 0.075, 'wR wL': -0.36, gyE: 0.10, hop: -0.02 },
    fear: { 'bRy bLy': 0.046, 'bRr bLr': 0.40, 'uR uL': 0, 'lR lL': 0.16, pR: 0.42, pL: 0.46, gs: 1.07, 'cR cL': -0.030, mw: 0.168, 'upR upL': 0.35, low: 0.75, jaw: 0.10, wob: 0.8, eR: 0.10, eL: 0.02, 'xR xL': -0.80, 'tR tL': 0.55, sq: -0.06, shiver: 1, pitch: 0.02, 'wR wL': -0.22, hop: -0.02 },
    doubt: { 'b#y': 0.056, 'b#r': 0.0, 'b~y': -0.044, 'b~r': -0.42, 'u#': 0.40, 'u~': 0.44, 's~': 0.14, 's#': 0.05, 'l#': 0.24, 'l~': 0.22, 'c#': -0.010, 'c~': -0.030, mw: 0.074, mx: -0.046, pout: 0.35, seal: 0.7, 'e#': -0.30, 'e~': 0.41, 't~': 0.40, 'x~': -0.2, roll: -0.075, gx: -0.50, 'p#': 0.72, 'p~': 0.72, 'w~': -0.2 },
    puzzle: { 'b#y': 0.056, 'b#r': 0.36, 'b~y': 0.004, 'b~r': 0.40, 'u#': 0.02, 'u~': 0.24, 's~': -0.2, 'p#': 0.72, 'p~': 1.2, 'c#': 0.034, 'c~': -0.044, mw: 0.128, wob: -1, 'e#': -0.12, 'e~': 0.20, 't~': 1.45, 't#': 0.1, roll: 0.125, gyE: 0.36, gx: 0.18, 'w#': 0.12, 'w~': -0.16 },
    bored: { bRy: -0.026, bLy: 0.034, bRr: -0.10, bLr: 0.0, 'uR uL': 0.46, 'sR sL': 0, 'lR lL': 0.04, 'cR': -0.026, cL: -0.010, mw: 0.088, mx: 0.050, puR: 0, puL: 1, seal: 0.8, eR: 0.42, eL: -0.10, xR: 0.2, xL: -0.1, tR: 1.60, tL: 0.0, sq: -0.035, roll: 0.125, 'wR wL': -0.22, gx: 0.50, gyE: 0.12, 'pR pL': 0.72 },
    love: { 'bRy bLy': 0.034, 'bRr bLr': 0.34, 'uR uL': 0.02, 'lR lL': 0.20, heart: 1, 'pR pL': 1.25, 'cR cL': 0.062, mw: 0.128, 'upR upL': 0.1, 'puR puL': 0.35, 'eR eL': 0.12, 'xR xL': 0.2, 'tR tL': -0.75, sq: 0.03, roll: 0.045, pitch: -0.02, 'wR wL': 0.2 },
    wink: { 'b#y': -0.026, 'b#r': -0.10, 'b~y': 0.056, 'b~r': 0.05, 'u#': 0.62, 'l#': 0.60, 's#': 0, 'u~': 0.02, 'l~': 0.16, 'c#': 0.090, 'c~': 0.030, mw: 0.150, mx: 0.018, 'up#': 0.8, 'up~': 0.2, 'e#': 0.35, 'e~': -0.24, 't#': 0.3, roll: 0.07, 'pu#': 0.4, 'w#': 0.3, 'p~': 1.1 },
    sleepy: { 'bRy bLy': 0.030, 'bRr bLr': 0.40, 'uR uL': 0.77, 'sR sL': -0.10, 'lR lL': 0.06, 'cR cL': -0.012, mw: 0.075, jaw: 0.36, rnd: 0.80, ton: 0.10, 'eR eL': 0.42, 'xR xL': 0.30, 'tR tL': 1.65, sq: -0.06, pitch: 0.12, roll: -0.03, 'wR wL': -0.32, hop: -0.035, gyE: -0.25, 'pR pL': 1.1 },
    glee: { bRy: 0.062, bRr: -0.10, bLy: 0.030, bLr: -0.34, 'uR uL': 0, 'lR lL': 0.10, pR: 0.42, pL: 0.98, swirl: 1, gs: 1.10, 'cR cL': 0.090, mw: 0.200, 'upR upL': 1, low: 1, jaw: 0.10, eR: -0.30, eL: 0.28, xL: -0.2, tL: 1.1, tR: -0.3, sq: 0.05, roll: -0.05, 'wR wL': 0.34, shiver: 0.22, 'puR puL': 0.3 },
  };
  const FEELS = Object.keys(FEEL);
  function feelPose(name, side) {   // side: 1 = L leads, -1 = R leads -> [[index, value]...]
    const lead = side > 0 ? 'L' : 'R', off = side > 0 ? 'R' : 'L', out = [];
    for (const [ks, v] of Object.entries(FEEL[name])) for (const k0 of ks.split(' ')) {
      const k = k0.replace('#', lead).replace('~', off);
      if (k === 'gx') { out.push([AI.gxR, v * side], [AI.gxL, v * side]); continue; }
      out.push([AI[k], (k === 'mx' || k === 'roll' || k === 'tonx') && /[#~]/.test(Object.keys(FEEL[name]).join('')) ? v * side : v]);
    }
    return out;
  }
  const POSES = Object.fromEntries(FEELS.map((n) => [n, { '1': feelPose(n, 1), '-1': feelPose(n, -1) }]));

  // how far a pair of lids is drawn shut when the host HOLDS it at a level: one rising curve, a quarter down is heavy, half down is shut
  const HOLDS = [[0.13, 0.17], [0.22, 0.52], [0.30, 0.60], [0.36, 0.68], [0.40, 0.80], [0.45, 1], [2, 1]];
  const holdAt = (q) => { if (q <= HOLDS[0][0]) return HOLDS[0][1]; let i = 1; while (q > HOLDS[i][0]) i++; const a = HOLDS[i - 1], b = HOLDS[i]; return a[1] + (b[1] - a[1]) * (q - a[0]) / (b[0] - a[0]); };

  function HatterAct() {
    const n = ACT.length, x = Float32Array.from(ACT, (a) => a[1]), v = new Float32Array(n), goal = new Float32Array(n);
    const base = {}, peak = {}, slow = {}, E = Object.fromEntries(FEELS.map((k) => [k, 0])), W = Object.fromEntries(FEELS.map((k) => [k, 0]));
    const S = { x, E, W, lead: null, side: 1, sideR: 0, t: 0, trust: 1, talk: 0, talkL: 0, tip: 0, jawHold: [0, 0], heavy: 0, heavyFor: 0, winkFor: 0, winkSide: 0, last: null, nextFlick: 3, flick: 0, flickSide: 1, nextNose: 2, nose: 0, nextBlink: 2.5, blink: 1, quiet: 0, look: [0, 0], nextLook: 1.5, laughT: 0, pull: 0, onset: 0, seed: 7, prev: {}, jit: 0, pit0: null, down: 0, exp: 0, mood: 0, on: Object.fromEntries(FEELS.map((k) => [k, 0])), acc: 0, accKind: 0, accAmp: 1, nextAcc: 0.6, glance: [0, 0], glanceTo: 0, nextGlance: 1.2, own: false, gasp: 0, busy: 0, busyI: 0, sung: 0, dir: [0, 0, 0, 0], turnAt: -9, rate: 0, amp: 0.05, mq: [0, 0, 0, 0], mm: [0, 0, 0, 0], calm: 9, live: 0, off: 0, chal: null, chalT: 0, laughAt: -9, lsm: 0, lsq: 0, fsm: 0, sav: 0, fsq: 0, done: 0, over: false, fup: 0, lup: 0, fell: 0, past: false, glower: 0, hvK: 0, lidA: 0, plat: 0, slot: 0, nextBeat: 2.2, beatN: 0, beat: 0, beatK: 0, beatS: 1, beatD: 1, upHold: 0, lidS: 0, lidRest: 0, froze: false }, M = {}, lo = {}, mean = {}, still = {};
    const rnd = () => { S.seed = (S.seed * 16807) % 2147483647; return S.seed / 2147483647; };
    S.g = (k) => x[AI[k]];
    // one channel: minus its own resting level, times its own range -> 0..1, steep at first (0.2 already reads), never past 1
    const FEELING = ['browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekSquintLeft', 'cheekSquintRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight',
      'mouthFrownLeft', 'mouthFrownRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthShrugLower', 'mouthPressLeft', 'mouthPressRight',
      'mouthLeft', 'mouthRight', 'noseSneerLeft', 'noseSneerRight', 'mouthPucker', 'mouthFunnel', 'cheekPuff'];
    for (const k of FEELING) { base[k] = 0; peak[k] = 0.5; slow[k] = 0; mean[k] = 0; still[k] = 0; M[k] = 0; lo[k] = [0, 0, 0]; }
    const shape = (u) => (u <= 0 ? 0 : 1 - Math.exp(-3.3 * u)), flat = (g) => -Math.log(1 - Math.min(0.97, Math.max(0, g))) / 3.3;   // flat: back to plain strength, so two scores can be compared (a feeling is a MIXTURE: its proportions say which, its size says how much)
    // ROUND 3: two tracks. The FAST one (lips, lids, gaze, small brow moves) follows the host at once. The STEADY one (M, below) is all a feeling is ever judged by:
    // it is slow to believe the mouth while the mouth is busy speaking or singing, and it stands still while something is in front of the face.
    // HOLD: how long a feeling must be there before it may lead (a clear, big one needs about half of it, a busy mouth makes it longer)
    const HOLD = { joy: 0.24, laugh: 0.28, sly: 0.42, smug: 0.34, surprise: 0.34, shock: 0.22, anger: 0.42, disgust: 0.36, sad: 0.42, fear: 0.32, doubt: 0.48, puzzle: 0.48, bored: 0.66, love: 0.60, wink: 0.12, sleepy: 0.50, glee: 0.28 };
    const SUNG = [6.3, 7.8];
    const MOUTHY = /^(mouth(?!Left|Right)|cheekPuff)/;   // (a mouth pulled to one side is no speech sound)
    /** sc: the scores (0..1), raw: { blinkR, blinkL } before the lid's own curve, o: { rot: [yaw, pitch, roll] degrees, stale: s since a real sample, level } */
    const mxx = Math.max;
    S.step = (sc, raw, dt, o = {}) => {
      dt = Math.max(1e-3, Math.min(0.1, dt)); S.t += dt;
      const t = S.t, G = {}, stale = o.stale || 0, lost = stale > 0.3, ease = (tau) => 1 - Math.exp(-dt / tau);
      // a hand over the face: many feelings jump about at once, or pull against each other. Believe less, and only slowly again
      let jolt = 0; for (const k of FEELING) { const a = sc[k] || 0, b = S.prev[k] === undefined ? a : S.prev[k]; jolt += Math.abs(a - b); S.prev[k] = a; }
      const m2 = (a) => ((sc[a + 'Left'] || 0) + (sc[a + 'Right'] || 0)) / 2;
      const fight = Math.min(m2('mouthSmile'), m2('mouthFrown')) + Math.min(m2('browDown'), m2('browOuterUp')) + Math.min(m2('mouthStretch'), Math.max(sc.mouthPucker || 0, sc.mouthFunnel || 0)) + Math.min(m2('eyeWide'), m2('eyeSquint'));
      S.jit += (Math.min(40, jolt / dt / 10) - S.jit) * ease(0.18);
      // both halves of a face move nearly together: many sides far apart at once is something in front of it, not a feeling
      let odd = 0; for (const k of ['browDown', 'browOuterUp', 'cheekSquint', 'eyeSquint', 'eyeWide', 'mouthFrown', 'mouthSmile', 'mouthStretch', 'mouthUpperUp', 'mouthPress', 'noseSneer']) odd += mxx(0, Math.abs((sc[k + 'Left'] || 0) - base[k + 'Left'] - (sc[k + 'Right'] || 0) + base[k + 'Right']) - 0.05);
      const believe = lost ? 0 : 1 - sstep(0.35, 0.85, fight) * 0.9 - sstep(1.9, 3.3, S.jit) * 0.9 - sstep(0.80, 1.25, odd) * 0.9;
      S.trust += (Math.max(0, believe) - S.trust) * ease(believe < S.trust ? 0.05 : 0.45);
      const upset = lost || believe < 0.62; S.calm = upset ? 0 : S.calm + dt; S.froze = S.calm < 0.45;   // (frozen: the feeling stays what it was until the face has been steady again for a moment)
      if (!upset) S.live += dt;
      // is the mouth busy? any of its shapes keeps moving, quick as in speech or slow as in a song
      { const q = [sc.jawOpen || 0, mxx(sc.mouthPucker || 0, sc.mouthFunnel || 0), mxx(sc.mouthClose || 0, m2('mouthPress')), m2('mouthStretch')]; let d = 0;
        let mv = 0; for (let i = 0; i < 4; i++) { const m0 = S.mq[i]; S.mq[i] += (q[i] - S.mq[i]) * ease(0.04); mv = mxx(mv, Math.abs(S.mq[i] - m0) / dt); S.mm[i] += (S.mq[i] - S.mm[i]) * ease(0.45); const u = S.mq[i] - S.mm[i]; d = mxx(d, Math.abs(u)); if (Math.abs(u) > 0.03 && Math.sign(u) !== S.dir[i]) { if (S.dir[i]) S.turnAt = t; S.dir[i] = Math.sign(u); } }
        const on = sstep(0.03, 0.075, d) * (t - S.turnAt < 2.0 ? 1 : 0);   // (one opening is a face; opening AND closing is talk)
        S.busyI += (on - S.busyI) * ease(on > S.busyI ? 0.7 : 1.5); S.busy = sstep(0.24, 0.55, S.busyI);
        if (on > 0) { S.rate += (mv - S.rate) * ease(1.1); S.amp += (d - S.amp) * ease(1.1); } S.sung = S.busy * (1 - sstep(SUNG[0], SUNG[1], S.rate / (S.amp + 0.02))); }   // (a song keeps its sounds longer than speech does)
      const busy = S.busy, feeling = !!S.lead && W[S.lead] > 0.42;
      const live = !lost && S.trust > 0.5;
      // reading the chat: the eyes (or the head) look down and the lids follow them. That part of the lids is not a feeling
      const pit = (o.rot && o.rot[1]) || 0; if (S.pit0 === null) S.pit0 = pit; if (live) S.pit0 += (pit - S.pit0) * ease(pit > S.pit0 ? 3 : 60);
      const lkd = m2('eyeLookDown'), nod = Math.max(0, S.pit0 - pit - 2), dn = lost ? 0 : Math.max(sstep(0.10, 0.45, lkd), sstep(5, 15, nod)), ex = lost ? 0 : Math.min(0.66, 0.9 * lkd + 0.028 * nod);
      S.down += (dn - S.down) * ease(dn > S.down ? 0.07 : 0.16); S.exp += (ex - S.exp) * ease(ex > S.exp ? 0.03 : 0.20);
      // what the face KEEPS through the syllables: the least of the last third of a second. A sound comes and goes in it, a smile or a frown stays
      S.slot += dt; const turn = S.slot > 0.095; if (turn) S.slot = 0;
      for (const k of FEELING) {
        const a = sc[k] || 0, l3 = lo[k]; if (turn) { l3[0] = l3[1]; l3[1] = l3[2]; l3[2] = a; } else if (a < l3[2]) l3[2] = a; const kept = Math.min(l3[0], l3[1], l3[2]);
        if (Math.abs(a - mean[k]) > 0.05) still[k] = 0; else still[k] += dt; mean[k] += (a - mean[k]) * ease(0.35);
        if (live) {
          // his own resting face, learned by itself for each side: it settles at the level a score keeps coming back to. Never during a feeling, nor with a hand in front
          const browy = /^(brow|eyeSquint|cheekSquint)/.test(k), top = browy ? 0.30 : 0.15;
          if (a < base[k]) base[k] += (a - base[k]) * ease(S.live < 0.45 ? 0.15 : 1.1);
          else if (!feeling && !S.froze && a < top && (!browy || S.live < 0.45 || still[k] > 0.8) && !(S.heavy > 0.12 && !browy)) base[k] += (Math.min(top - 0.02, a) - base[k]) * ease(S.live < 0.45 ? 0.15 : still[k] > 4.5 ? 2.6 : S.live < 8 ? 6 : 9);
          else if (!feeling && !S.froze && still[k] > 3.5 && a < 0.27 && /^mouth(Frown|Press|Shrug)/.test(k)) base[k] += (a - base[k]) * ease(2.2);
          if (a - base[k] > peak[k]) peak[k] += (a - base[k] - peak[k]) * ease(0.4); else if (a - base[k] > 0.09) peak[k] += (Math.max(0.26, a - base[k]) - peak[k]) * ease(26);
        }
        const r = shape((a - base[k] - 0.045) * Math.max(0.85, Math.min(1.6, 0.5 / peak[k]))) * S.trust;
        // feelings come fast and leave slowly, so a smile lives through a sentence; a lost face lets go softly
        slow[k] += (r - slow[k]) * ease(r > slow[k] ? 0.055 : lost ? 0.55 : /^mouth(Smile|Frown)/.test(k) ? 0.24 : 0.13); G[k] = slow[k];
        // the steady track. A busy mouth is believed only for what it keeps through the syllables
        if (!S.froze || S.t < 0.5) { const gain = Math.max(0.85, Math.min(1.15, 0.5 / peak[k])), q = shape((a - base[k] - 0.045) * gain), qk = shape((kept - base[k] - 0.02) * gain), m = MOUTHY.test(k), sm = /^mouthSmile/.test(k), up = 0.08 + (sm ? 0.3 : 0.6) * S.sung, dn = m ? 0.12 + (sm ? 0.22 : 0.06) * busy : 0.14 + 0.12 * busy;
          const hi = q + (Math.min(q, qk) - q) * busy * (1 - sstep(0.62, 0.80, q)); if (hi > M[k]) M[k] += (hi - M[k]) * ease(up); else if (q < M[k]) M[k] += (q - M[k]) * ease(dn); }
        else if (lost && stale > 0.9) M[k] += -M[k] * ease(0.5);
      }
      const L = (k) => G[k + 'Left'], R = (k) => G[k + 'Right'], av = (k) => (L(k) + R(k)) / 2, mx = Math.max;
      // ---- speech: the mouth's own fast layer
      const jr = clamp01(((sc.jawOpen || 0) - 0.045) / 0.62), close = sc.mouthClose || 0, press = mx(av('mouthPress'), 0.9 * mx(sc.mouthRollLower || 0, sc.mouthRollUpper || 0)), round = mx(sc.mouthPucker || 0, sc.mouthFunnel || 0);
      const shut = lost ? 0 : clamp01(mx(sstep(0.10, 0.34, close), sstep(0.24, 0.6, press)) * (1 - sstep(0.30, 0.6, jr)));
      const jaw = Math.pow(jr, 0.78) * (1 - shut) * (S.trust * 0.85 + 0.15), rounded = shape((round - 0.09) * 1.15) * S.trust * (1 - 0.6 * av('mouthSmile'));
      const wideM = S.trust * shape((mx((sc.mouthStretchLeft || 0), (sc.mouthStretchRight || 0)) - 0.08) * 0.9) * (1 - rounded);
      const fv = clamp01(sstep(0.12, 0.4, mx(sc.mouthRollLower || 0, 0) + 0.5 * m2('mouthUpperUp')) * (1 - sstep(0.12, 0.35, jr)) * (1 - shut) * sstep(0.015, 0.05, sc.jawOpen || 0) * (1 - rounded) * (1 - av('mouthSmile')));
      S.tip += ((1 - sstep(0.04, 0.22, wideM)) * (1 - sstep(0.05, 0.3, rounded)) * (1 - av('mouthSmile')) - S.tip) * ease(0.05);   // (the tongue's tip lifts for l, th, d; not for eh)
      S.talk += ((Math.abs(jaw - S.jawHold[1]) > 0.05 ? 1 : 0) - S.talk) * ease(S.jawHold[1] === jaw ? 0.6 : 0.25); S.jawHold[1] += (jaw - S.jawHold[1]) * ease(0.05);
      S.jawHold[0] += (jr - S.jawHold[0]) * ease(jr < S.jawHold[0] ? 0.045 : 0.34);                       // an open mouth that STAYS open (a laugh, a gasp), not a syllable
      const openLong = S.jawHold[0], stN = av('mouthStretch'); S.pull += (stN - S.pull) * ease(stN < S.pull ? 0.05 : 0.38);   // (an 'ee' stretches the lips for a moment; fear keeps them there)
      // ---- eyes: a blink is quick; a lid that stays half-way is heavy (sly, bored, sleepy)
      const net = (q) => mx(0, (q - S.exp) / (1 - S.exp)), bR = net(raw ? raw.blinkR : sc.eyeBlinkRight || 0), bL = net(raw ? raw.blinkL : sc.eyeBlinkLeft || 0), both = Math.min(bR, bL);
      S.heavyFor = both > 0.13 && Math.abs(bR - bL) < 0.28 ? S.heavyFor + dt : mx(0, S.heavyFor - dt * 4);
      S.heavy += ((S.heavyFor > 0.24 ? Math.min(0.9, both) : 0) - S.heavy) * ease(both > S.heavy ? 0.14 : 0.10);
      const one = bR - bL, pair = 1 - sstep(0.17, 0.30, Math.abs(one)), c0 = Math.min(sc.eyeBlinkRight || 0, S.exp > 0.03 ? sstep(0.2, 0.5, bR) : 1), c1 = Math.min(sc.eyeBlinkLeft || 0, S.exp > 0.03 ? sstep(0.2, 0.5, bL) : 1);
      const cR = c0 + (Math.min(c0, c1) - c0) * pair, cL = c1 + (Math.min(c0, c1) - c1) * pair;   // (two lids that say nearly the same are ONE pair of eyes: the app's steep lid curve must not make a wink of a small difference)
      if (!S.froze) S.lidS += (both - S.lidS) * ease(both > S.lidS ? 0.12 : 0.18);
      // lids that STOP half-way (a blink never stops there): from then on they droop, at a level that follows his
      S.lidA += (both - S.lidA) * ease(0.06); S.plat = both > 0.13 && both < 0.66 && pair > 0.5 && !S.froze ? (Math.abs(both - S.lidA) < 0.065 ? S.plat + dt : mx(0, S.plat - dt)) : 0;
      const hv = S.plat > 0.05 && S.heavyFor > 0.10 ? 1 : 0; S.hvK += (hv - S.hvK) * ease(hv ? 0.07 : 0.10);
      const wk = sstep(0.24, 0.52, Math.abs(one)) * (1 - sstep(0.40, 0.55, both)); S.winkFor = S.froze ? 0 : wk > 0.25 ? S.winkFor + dt * (0.4 + 0.6 * wk) : mx(0, S.winkFor - dt * 3); const winks = S.winkFor > 0.10 && !S.froze && S.trust > 0.85; if (winks && wk > 0.25) S.winkSide = one > 0 ? -1 : 1; else if (wk <= 0.25) S.winkFor = Math.min(S.winkFor, 0.16);
      // ---- the evidence for each feeling
      const s = av('mouthSmile'), sM = mx(L('mouthSmile'), R('mouthSmile')), tilt = sM > 0.2 ? Math.abs(L('mouthSmile') - R('mouthSmile')) / (sM + 0.05) : 0, sad = mx(av('mouthFrown'), 0.8 * G.mouthShrugLower);
      const D = av('browDown'), I = G.browInnerUp, O = av('browOuterUp'), wd = av('eyeWide'), sqz = mx(av('eyeSquint'), av('cheekSquint')), snarl = mx(av('mouthUpperUp') * (1 - 0.6 * S.talk), av('noseSneer')), pr = mx(av('mouthPress') * 0.8, 0), st = Math.min(av('mouthStretch'), S.pull);
      const brL = L('browOuterUp') - L('browDown'), brR = R('browOuterUp') - R('browDown'), uneven = Math.abs(brL - brR), cock = Math.abs(((o.rot && o.rot[2]) || 0)) / 14, side = Math.abs(G.mouthLeft - G.mouthRight), hvy = sstep(0.08, 0.20, S.heavy);
      const no = (a, k = 1) => 1 - k * clamp01(a), pu = mx(G.mouthPucker, G.mouthFunnel), held = sstep(0.14, 0.36, openLong), up = Math.min(1, 0.55 * I + 0.65 * O);
      S.talkL += (S.talk - S.talkL) * ease(S.talk > S.talkL ? 0.12 : 1.3); const talk = S.talkL;   // (the short pause between two phrases is still talking)
      // heavy lids: a mouth that sags or presses is bored, soft brows and a loose jaw are sleepy; deep lids are sleep whatever the mouth does
      const dull = av('mouthFrown') * 0.30 + av('mouthPress') * 0.12 + 0.12 * side, soft = 0.30 * I + 0.32 * clamp01(jr) * (1 - talk);
      S.mood += ((S.heavyFor > 0.1 ? Math.max(0, mean.mouthFrownLeft + mean.mouthFrownRight - 0.03) * 0.5 + dull - 0.7 * mean.browInnerUp - (0.5 * Math.min(0.12, sc.jawOpen || 0) + 0.3 * soft) * (1 - sstep(0.05, 0.3, talk)) : 0) - S.mood) * ease(0.35);
      const deep = mx(0.26, Math.min(0.46, 0.33 + 1.9 * S.mood)) + (S.lead === 'bored' ? 0.045 : S.lead === 'sleepy' ? -0.045 : 0), asleep = sstep(deep - 0.035, deep + 0.035, S.heavy);
      const talk1 = talk; const { e, eL: bmL, eR: bmR, lr } = ((G) => {   // ---- from here on only the steady track speaks (the names are the same, the values are not)
      const L = (k) => G[k + 'Left'], R = (k) => G[k + 'Right'], av = (k) => (L(k) + R(k)) / 2, chat = mx(busy, talk1), talk = busy, calmM = 1 - busy;
      const s = av('mouthSmile'), sM = mx(L('mouthSmile'), R('mouthSmile')), tilt = sM > 0.2 ? Math.abs(L('mouthSmile') - R('mouthSmile')) / (sM + 0.05) : 0, sad = mx(av('mouthFrown'), 0.8 * G.mouthShrugLower);
      const D = av('browDown'), I = G.browInnerUp, O = av('browOuterUp'), wd = av('eyeWide'), sqz = mx(av('eyeSquint'), av('cheekSquint')), duch = (av('eyeSquint') + av('cheekSquint')) / 2, snarl = mx(av('mouthUpperUp'), av('noseSneer'), 0.7 * busy * sstep(0.30, 0.52, av('cheekSquint')) * no(3 * s)), pr = av('mouthPress') * 0.8, st = Math.min(av('mouthStretch'), S.pull);
      const brL = L('browOuterUp') - L('browDown'), brR = R('browOuterUp') - R('browDown'), uneven = Math.abs(brL - brR), side = Math.min(1, 1.35 * Math.abs(G.mouthLeft - G.mouthRight)), pu = mx(G.mouthPucker, G.mouthFunnel), held = sstep(0.14, 0.36, openLong) * calmM, up = Math.min(1, 0.55 * I + 0.65 * O);
      S.sav += (Math.max(0, m2('mouthSmile') - (base.mouthSmileLeft + base.mouthSmileRight) / 2 - 0.045) - S.sav) * ease(0.45);   // (a rounded word hides a smile for a moment: love asks how much smile there is on the whole)
      const uS = mx(flat(s), S.sav * busy), uI = flat(I), uO = flat(O), uW = flat(wd), uB = 0.5 * (uI + uO), aghast = sstep(0.62, 0.95, uW / (uB + 0.05)), wide = sstep(0.10, 0.28, wd);
      S.upHold = mx(Math.min(up, 0.34), S.upHold - dt * 0.10); const song = no(sstep(0.10, 0.28, S.upHold) * busy) * no(sstep(0.62, 0.8, S.lidS) * busy);   // (a singer lifts the brows and shuts the eyes: neither bored nor asleep)
      const full = 0.45 * chat * sstep(0.11, 0.15, flat(av('cheekSquint'))) * (1 - sstep(0.29, 0.38, uI)), tender = sstep(0.78 + full, 0.96 - 0.04 * chat + full, uI / (uS + 0.02) + (S.lead === 'love' ? 0.30 : 0)) * sstep(0.10, 0.17, uI) * sstep(0.06, 0.13, uS) * (1 - sstep(0.22, 0.42, uO / (uI + 0.02))), tall = sstep(0.30 + 0.48 * chat, 0.52 + 0.42 * chat, up + (0.55 + 0.9 * chat) * wd + 0.10 * held) * (1 - busy * (1 - wide));
      { const f1 = m2('mouthSmile'), f2 = (m2('eyeSquint') + m2('cheekSquint')) / 2; S.fsm += (f1 - S.fsm) * ease(0.08); S.fsq += (f2 - S.fsq) * ease(0.08); if (S.lead === 'laugh' && !S.froze) { S.lsm = mx(S.fsm, S.lsm - 0.03 * dt); S.lsq = mx(S.fsq, S.lsq - 0.03 * dt); S.done = S.fsm < 0.66 * S.lsm || S.fsq < 0.62 * S.lsq - 0.01 ? S.done + dt : 0; if (S.done > 0.10 && !S.over) { S.over = true; S.busyI = 0; S.turnAt = -9; for (let i = 0; i < 4; i++) { S.dir[i] = 0; S.mm[i] = S.mq[i]; } } } else if (S.lead !== 'laugh') { S.lsm = S.fsm; S.lsq = S.fsq; S.done = 0; S.over = false; } }   // the smile or the eyes have clearly let go of what the laugh had: it is over
      { const f = 0.35 * (sc.browInnerUp || 0) + 0.35 * m2('browOuterUp') + 0.30 * m2('eyeWide') - 0.35 * base.browInnerUp - 0.175 * (base.browOuterUpLeft + base.browOuterUpRight); S.fup += (f - S.fup) * ease(0.06);   // the same for a surprise: the brows and the eyes have come down
        if (S.lead === 'surprise' || S.lead === 'shock') { if (!S.froze) { S.lup = mx(S.fup, S.lup - 0.03 * dt); S.fell = S.fup < 0.50 * S.lup ? S.fell + dt : 0; if (S.fell > 0.10) S.past = true; } } else { S.lup = S.fup; S.fell = 0; S.past = false; } }
      const cheeky = sstep(0.16, 0.30, av('cheekSquint')), merry = sstep(0.28 + 0.06 * busy, 0.52 + 0.08 * busy, s) * mx(held, sstep(0.28 + 0.08 * busy, 0.40 + 0.08 * busy, duch) * mx(busy, sstep(0.10, 0.30, openLong))) * no(wd, 0.7); if (merry > 0.45 && !S.froze) S.laughAt = t; const beats = S.lead === 'laugh' && !S.over && t - S.laughAt < 1.7;   // (a laugh lives through its beats and its words)
      const glower = busy * sstep(0.10, 0.19, sqz) * sstep(0.07, 0.15, mx(pr, sad, snarl)) * no(3 * s); S.glower = glower;   // (brows down AND eyes narrowed AND a hard mouth, all kept through the words: a small anger is one too)
      const e = {
        joy: Math.min(1, s * (1 + 0.30 * talk)) * no(tilt * tilt, 0.9) * no(D, 0.6) * no(wd, 0.8) * no(tender, 0.7) * no(hvy, 0.75) * no(sad, 0.6) * no(merry, 0.5 + 0.2 * calmM) * (beats ? 0.3 : 1) * (1 - busy * (1 - sstep(0.39 - 0.13 * cheeky, 0.55 - 0.11 * cheeky, s))),
        laugh: (S.over ? 0.25 : 1) * Math.min(1, 1.3 * s) * (beats ? 1 : merry) * no(wd, 0.7),
        sly: sM * 1.15 * (1 - busy * (1 - sstep(0.30, 0.46, sM))) * sstep(0.34, 0.66, tilt) * no(wk * 1.6),
        smug: Math.min(1, 1.75 * s + 0.9 * up * sstep(0.05, 0.13, s)) * hvy * no(tilt, 0.8) * no(held) * (0.8 + 0.3 * up) * no(sstep(0.36, 0.48, S.lidS) * busy) * no(S.sung, S.lead === 'smug' ? 0.3 : 0.9),
        surprise: (S.past ? 0.25 : 1) * Math.min(1, up * (0.62 + 0.42 * mx(wd, held)) * 1.12) * tall * no(aghast * mx(held, busy * sstep(0.5, 0.75, wd)), 0.8) * no(s, 0.85) * no(st, 0.6) * no(uneven, 0.9) * no(sad, 0.7) * (O > 0.5 * I ? 1 : 0.4) * no(hvy, 0.8),
        shock: (S.past ? 0.25 : 1) * Math.min(1, 1.3 * wd) * mx(sstep(0.16, 0.36, openLong), busy) * aghast * sstep(0.35, 0.6, wd) * no(s) * (0.62 + 0.45 * up) * no(sstep(0.12, 0.40, st), 0.6) * 1.3,
        anger: Math.min(1, (1.15 + 0.30 * glower) * D) * sstep(0.34 + 0.07 * busy - 0.13 * glower, 0.50 + 0.07 * busy - 0.13 * glower, D) * no(s, 0.9) * no(I, 0.5) * no(uneven, 0.75) * (0.60 + 0.46 * mx(sad, pr, snarl, st, 0.8 * sqz)) * no(snarl * sqz, 0.75) * (1 - 0.8 * busy * (1 - sstep(0.04, 0.16, mx(sad, pr, snarl, sqz)))),
        disgust: Math.min(1, 1.5 * snarl) * (0.2 + 0.9 * mx(sqz, D)) * no(s, 0.9) * no(wd, 0.8) * no(up, 0.6) * sstep(0.06, 0.24, mx(sqz, D)) * (1.25 - 0.1 * busy) * no(3 * mx(0, S.fsm - 0.5 * (base.mouthSmileLeft + base.mouthSmileRight) - 0.10)),
        sad: Math.min(1, mx(Math.sqrt(I * sad) * 1.2, 0.60 * av('mouthFrown'))) * no(s, 0.9) * no(D, 0.55) * no(wd, 0.6) * no(O, 0.35) * no(uneven, 0.5),
        fear: Math.min(1, 1.25 * Math.min(1, 0.6 * I + 0.55 * wd)) * sstep(0.14, 0.42, st) * wide * no(s, 0.85) * no(D, 0.4) * 1.1,
        doubt: Math.min(1, 1.1 * uneven) * sstep(0.36 + 0.10 * busy, 0.64 + 0.10 * busy, uneven) * no(s, 0.7) * no(1.25 * mx(side, 0.75 * pu), 0.8) * (0.72 + 0.35 * sqz),
        puzzle: Math.min(1, 1.2 * mx(uneven, 0.7 * I)) * sstep(0.16 + 0.06 * busy, 0.38 + 0.08 * busy, mx(uneven, 0.8 * I)) * mx(side, 0.75 * pu, 0.45 * sstep(0.6, 1.1, cock) * calmM) * no(s, 0.7) * no(wd, 0.4) * 1.5,
        bored: sstep(0.10, 0.24, S.heavy) * no(3 * s) * no(asleep) * no(sqz, 0.5) * 1.15 * no(D, 0.8) * no(Math.min(1, 0.6 * up + 1.6 * up * sstep(0.04, 0.10, s))) * (0.62 + 1.1 * S.heavy) * no(talk, 0.2) * song,
        love: Math.min(1, 1.6 * mx(s, 0.8 * pu * sqz)) * tender * no(wd, 0.7) * no(D, 0.6) * no(tilt, 0.6) * no(sad, 0.8) * 1.2 * no(S.sung, S.lead === 'love' ? 0.3 : 0.9),
        wink: winks ? (0.45 + 0.55 * sstep(0.3, 0.6, Math.abs(one))) * (0.9 + 0.15 * s) : 0,
        sleepy: hvy * asleep * no(s, 0.9) * no(D, 0.8) * no(up, 0.3) * (0.50 + 0.9 * S.heavy) * song,
        glee: Math.min(1, 1.45 * s) * Math.min(1, 1.45 * wd) * no(tilt, 0.4) * 1.1,
      }; return { e, eL: brL, eR: brR, lr: L('mouthSmile') - R('mouthSmile') }; })(M);
      // ---- one steady decision
      if (!S.froze || (lost && stale > 0.9)) for (const k of FEELS) E[k] += (Math.min(1, lost ? 0 : e[k]) - E[k]) * ease(e[k] > E[k] ? (k === 'wink' ? 0.02 : 0.05) : lost ? 0.5 : k === 'wink' ? 0.10 : (k === 'laugh' && S.over) || (S.past && (k === 'surprise' || k === 'shock')) ? 0.05 : 0.20 + 0.25 * busy);
      const big = (k) => sstep(0.42, 0.75, E[k]), need = (k) => { const dozy = k === 'sleepy' || k === 'bored', q = big(k); return HOLD[k] * (k === 'wink' ? 1 : (1 + (dozy ? 0.9 + 3.6 * S.sung : k === 'anger' && q < 0.5 ? -0.42 - 0.13 * S.glower : (k === 'love' ? 0.5 : 0.9 * (1 - 0.6 * q)) * S.sung - (dozy ? 0 : 0.55) * (1 - S.sung)) * busy) * (1 - 0.65 * q * (dozy ? 1 - S.sung : k === 'love' ? 0.3 : 1))); };   // (shut eyes in a long note are no sleep)
      for (const k of FEELS) S.on[k] = S.froze ? 0 : E[k] > 0.24 ? S.on[k] + dt : mx(0, S.on[k] - 3 * dt);
      let best = S.lead, bv = 0, cand = null; for (const k of FEELS) if (k !== S.lead && S.on[k] >= need(k) && E[k] > 0.27 + (k === 'joy' || k === 'surprise' || k === 'anger' ? 0.06 : 0) * busy && E[k] > bv) { bv = E[k]; cand = k; }
      if (!S.froze) {
        if (best) { const low = E[best] < (best === 'wink' ? 0.3 : 0.17) || (best === 'sleepy' && busy > 0.5 && S.lidS < 0.08); S.off = low ? S.off + dt : 0; if (S.off > (S.over || S.past ? 0.03 : best === 'wink' ? 0.05 + 0.10 * busy : 0.22 + 0.45 * busy)) best = null; }
        // another feeling takes over only when it is clearly the stronger one, and stays so
        if (cand && S.lead) { const grows = (S.lead === 'joy' && (cand === 'laugh' || cand === 'glee')) || (S.lead === 'surprise' && cand === 'shock'), more = cand === 'wink' || bv > E[S.lead] + (grows ? 0.02 : 0.10);   // (the same feeling, bigger: at once)
          S.chalT = more && S.chal === cand ? S.chalT + dt : 0; S.chal = cand; if (more && S.chalT >= (cand === 'wink' || S.over ? 0 : grows ? 0.06 + 0.06 * busy : 0.14 + 0.30 * busy)) best = cand; else if (!best) best = E[cand] > 0.3 ? cand : null; }
        else { S.chal = null; S.chalT = 0; if (cand) best = cand; }
      } else if (lost && stale > 1.1) best = null;
      if (best !== S.lead) { S.lead = best; S.off = 0; S.chal = null; S.chalT = 0; S.onset = best ? 1 : 0; if (best) { v[AI.sq] -= 0.9; v[AI.hop] -= 0.35; } }     // anticipation: a small dip the other way first
      const sd = best === 'wink' ? S.winkSide : best === 'sly' ? lr : best === 'doubt' || best === 'puzzle' ? bmL - bmR : best === 'disgust' ? L('noseSneer') + L('mouthUpperUp') - R('noseSneer') - R('mouthUpperUp') : 0;
      S.sideR += (sd - S.sideR) * ease(0.06); if (S.onset === 1 && best && Math.abs(sd) > 0.02) S.side = sd > 0 ? 1 : -1; else if (Math.abs(S.sideR) > 0.22) S.side = S.sideR > 0 ? 1 : -1;
      S.onset *= Math.exp(-dt * 6);
      let sum = 0; for (const k of FEELS) { const w = k === best ? mx(k === 'bored' || k === 'smug' || k === 'sleepy' ? 0.72 * sstep(0.17, 0.28, E[k]) * no(1 - mx(sstep(0.02, 0.07, S.heavy), sstep(0.05, 0.12, both))) : 0, clamp01(0.20 + 1.30 * (E[k] - 0.15))) : S.on[k] > 0.30 ? (best ? 0.08 : 0.22) * sstep(0.12, 0.6, E[k]) : 0;   // (grows with the feeling; heavy lids are a mood: there or not there; an unclear mixture shows a little of each)
         W[k] += (w - W[k]) * ease(w > W[k] ? 0.06 : lost ? 0.4 : 0.14); if (W[k] < 1e-3) W[k] = 0; sum += W[k]; }
      const norm = sum > 1 ? 1 / sum : 1, tot = Math.min(1, sum);

      // ---- the direct layer: every small move shows at once, whatever the feeling
      for (let i = 0; i < n; i++) goal[i] = ACT[i][1];
      const add = (k, q) => { goal[AI[k]] += q; };
      add('bRy', 0.030 * I + 0.040 * R('browOuterUp') - 0.036 * R('browDown')); add('bLy', 0.030 * I + 0.040 * L('browOuterUp') - 0.036 * L('browDown'));
      add('bRr', 0.30 * I - 0.40 * R('browDown') - 0.05 * R('browOuterUp')); add('bLr', 0.30 * I - 0.40 * L('browDown') - 0.05 * L('browOuterUp'));
      for (const [q, F] of [['R', R], ['L', L]]) {
        add('u' + q, -0.17 * mx(F('eyeWide'), 0.6 * up) + 0.16 * F('eyeSquint') + 0.10 * F('browDown')); add('s' + q, 0.30 * F('browDown') - 0.24 * I * no(O)); add('l' + q, 0.26 * mx(F('eyeSquint'), F('cheekSquint'), 0.8 * F('mouthSmile')));
        add('p' + q, -0.28 * F('eyeWide')); add('c' + q, 0.058 * F('mouthSmile') - 0.058 * F('mouthFrown')); add('up' + q, 0.55 * mx(F('mouthUpperUp') * 0.8, F('noseSneer')) + 0.25 * F('mouthSmile')); add('w' + q, 0.20 * F('mouthSmile') - 0.2 * F('mouthFrown'));
        add('e' + q, -0.14 * up + 0.36 * D + 0.25 * sad); add('x' + q, 0.14 * up - 0.30 * D); add('t' + q, 0.30 * sad); add('pu' + q, G.cheekPuff);
      }
      add('mw', 0.036 * s + 0.010 * tilt); add('mx', 0.034 * (G.mouthLeft - G.mouthRight)); add('gz', 0.014 * wd); add('gs', 0.04 * wd - 0.02 * D); add('pout', 0.5 * G.mouthShrugLower); add('ny', 0.016 * av('noseSneer') + 0.008 * snarl);
      add('sq', 0.03 * wd + 0.012 * up - 0.02 * D); add('hop', 0.01 * up);
      if (S.heavy > 0.02) { const q = Math.min(0.92, S.heavy * 1.45); goal[AI.uR] = mx(goal[AI.uR], q); goal[AI.uL] = mx(goal[AI.uL], q); }
      if (S.down > 0.02) { add('uR', 0.15 * S.down); add('uL', 0.15 * S.down); }
      // ---- the feeling, over it
      for (const k of FEELS) if (W[k] > 0) for (const [i, q] of POSES[k][S.side]) goal[i] += (q - ACT[i][1] - (goal[i] - ACT[i][1]) * 0.72) * W[k] * norm;
      add('gyE', -0.48 * S.down * no(tot, 0.4));   // the eyes go to the chat with him
      // a gape is round from its first moment (it never opens through a laughing mouth)
      const raw1 = (k) => shape((m2(k) - 0.5 * (base[k + 'Left'] + base[k + 'Right'])) - 0.045) * S.trust, wq = mx(wd, raw1('eyeWide')), uq = mx(up, 0.55 * shape((sc.browInnerUp || 0) - base.browInnerUp - 0.045) * S.trust + 0.65 * raw1('browOuterUp'));
      const gasp = mx(sstep(0.22, 0.5, wq) * sstep(0.35, 0.7, uq + 0.5 * wq), sstep(0.60, 0.76, uq)) * no(s * 1.6) * no(1.6 * st) * no(D) * sstep(0.02, 0.16, jr); S.gasp += (gasp - S.gasp) * ease(gasp > S.gasp ? 0.012 : 0.12);
      if (S.gasp > 0.02) { goal[AI.rnd] = mx(goal[AI.rnd], 0.8 * S.gasp); goal[AI.mw] += (0.085 - goal[AI.mw]) * S.gasp * 0.8; for (const k of ['cR', 'cL']) goal[AI[k]] += (0 - goal[AI[k]]) * S.gasp * 0.8; }
      // what speech needs, it takes: the mouth opens, rounds, widens and closes; the feeling keeps the corners
      const J = mx(jaw, goal[AI.jaw] * (1 - 0.55 * S.talk)); goal[AI.jaw] = J * (1 - shut) * (1 - S.gasp * (1 - sstep(0.15, 0.5, x[AI.rnd])));
      goal[AI.rnd] = mx(goal[AI.rnd] * (1 - 0.35 * S.talk), rounded); goal[AI.mw] += (0.055 - goal[AI.mw]) * rounded * 0.9 + 0.036 * wideM * (1 - rounded) - 0.012 * jaw * (1 - s);
      goal[AI.upR] += 0.40 * wideM + 0.16 * jaw; goal[AI.upL] += 0.40 * wideM + 0.16 * jaw; goal[AI.low] += 0.45 * wideM * (1 - jaw) + 0.15 * jaw;
      goal[AI.pout] += 0.5 * rounded * (1 - goal[AI.pout]);
      const calm = 1 - Math.max(shut, 0); goal[AI.upR] *= calm; goal[AI.upL] *= calm; goal[AI.low] *= calm; goal[AI.seal] = mx(shut, goal[AI.seal] * (1 - jaw)); goal[AI.fv] = fv; add('upR', 0.5 * fv); add('upL', 0.5 * fv);
      goal[AI.ton] = mx(goal[AI.ton] * (1 - 0.7 * S.talk), sc.tongueOut || 0);
      // speech rocks the whole head a little: syllables land in the ears, the brows and the hat
      add('eR', 0.10 * jaw); add('eL', 0.12 * jaw); add('sq', 0.018 * jaw); add('bRy', 0.006 * jaw); add('bLy', 0.008 * jaw); add('wR', -0.05 * jaw); add('wL', -0.05 * jaw);

      // ---- small life: breath, a nose that twitches, an ear that flicks, eyes that wander when nobody drives them
      const br = Math.sin(t * 1.55), idle = no(tot, 0.65); add('hop', 0.0035 * br); add('eR', 0.022 * br * idle); add('eL', 0.022 * Math.sin(t * 1.55 - 0.5) * idle); add('sq', 0.004 * br);
      add('roll', 0.008 * Math.sin(t * 0.61) * idle); add('cR', 0.003 * Math.sin(t * 0.83)); add('cL', 0.003 * Math.sin(t * 0.71 + 1));
      if (t > S.nextFlick) { S.nextFlick = t + 3.2 + 4.5 * rnd(); S.flick = 1; S.flickSide = rnd() < 0.5 ? 0 : 1; }
      if (S.flick > 0) { const q = Math.sin((1 - S.flick) * Math.PI * 2) * S.flick; add(S.flickSide ? 'eL' : 'eR', 0.30 * q); add(S.flickSide ? 'tL' : 'tR', 0.35 * q); S.flick = mx(0, S.flick - dt / 0.32); }
      if (t > S.nextNose) { S.nextNose = t + 2.6 + 3.6 * rnd(); S.nose = 1; } if (S.nose > 0) { const q = Math.abs(Math.sin(S.nose * 15)) * S.nose; add('ny', 0.012 * q); add('upR', 0.05 * q); add('upL', 0.05 * q); add('wR', 0.06 * q); add('wL', 0.06 * q); S.nose = mx(0, S.nose - dt / 0.75); }
      // every two or three seconds one small thing of his own, never the same twice in a row: he listens to one side, tips the head, wonders with one brow, ripples the whiskers, or lets out a breath
      const hz = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
      if (t > S.nextBeat) { const n = ++S.beatN; S.nextBeat = t + 2.0 + 0.75 * hz(n); S.beat = 1; S.beatK = (S.beatK + 1 + Math.floor(3.999 * hz(n + 0.3))) % 5; S.beatS = hz(n + 0.6) < 0.5 ? 1 : -1; S.beatD = 0.95 + 0.45 * hz(n + 0.8); }
      if (S.beat > 0) { const u = 1 - S.beat, q = sstep(0, 0.26, u) * (1 - sstep(0.62, 1, u)) * no(tot, 0.75) * (0.55 + 0.45 * (1 - S.talk)), r1 = S.beatS > 0, K = S.beatK, eA = r1 ? 'eR' : 'eL', eB = r1 ? 'eL' : 'eR', g1 = r1 ? -1 : 1;
        if (K === 0) { add(eA, 0.17 * q); add(r1 ? 'xR' : 'xL', -0.34 * q); add(r1 ? 'tR' : 'tL', -0.25 * q); add(eB, -0.05 * q); add('gxR', 0.17 * g1 * q); add('gxL', 0.17 * g1 * q); add('roll', -0.044 * g1 * q); add('pitch', 0.012 * q); }
        else if (K === 1) { add('roll', 0.054 * g1 * q); add('pitch', 0.014 * q); add(eB, 0.10 * q); add('gyE', 0.06 * q); }
        else if (K === 2) { add(r1 ? 'bRy' : 'bLy', 0.0070 * q); add(r1 ? 'bRr' : 'bLr', 0.09 * q); add(eA, -0.13 * q); add('gyE', 0.10 * q); add('gxR', 0.08 * g1 * q); add('gxL', 0.08 * g1 * q); add('roll', 0.040 * g1 * q); add('pitch', -0.024 * q); }
        else if (K === 3) { const w = q * Math.sin(u * 25); add('roll', -0.038 * g1 * q); add('pitch', -0.030 * q); add('wR', 0.13 * w); add('wL', 0.13 * Math.sin(u * 25 - 0.9) * q); add('ny', 0.010 * Math.abs(w)); add(eA, 0.08 * w); add(r1 ? 'tR' : 'tL', 0.24 * w); }
        else { const o = sstep(0, 0.4, u) * (1 - sstep(0.4, 0.62, u)), d = sstep(0.45, 0.7, u) * (1 - sstep(0.75, 1, u)); add('hop', (0.018 * o - 0.012 * d) * no(tot)); add('roll', 0.030 * g1 * q); add('pitch', (-0.044 * o + 0.034 * d) * no(tot, 0.75)); add('eR', (-0.10 * o + 0.13 * d) * no(tot, 0.75)); add('eL', (-0.10 * o + 0.12 * d) * no(tot, 0.75)); add('tR', 0.20 * d * no(tot, 0.75)); add('tL', 0.20 * d * no(tot, 0.75)); }
        S.beat = mx(0, S.beat - dt / S.beatD); }
      // stressed sounds land in the brows, the head and the ears; now and then only one brow, or a frown of effort
      if (!lost && jaw > 0.26 && jaw - S.jawHold[1] > 0.035 && t > S.nextAcc && S.talk > 0.15) { S.nextAcc = t + 0.55 + 1.25 * rnd(); S.acc = 1; S.accKind = rnd(); S.accAmp = 0.7 + 0.6 * rnd(); }
      if (S.acc > 0) { const q = Math.sin(Math.pow(1 - S.acc, 0.65) * Math.PI) * S.accAmp * no(tot, 0.35), K = S.accKind, a = K < 0.55 ? 1 : K < 0.70 ? 1 : K < 0.85 ? 0.25 : 0.8, b = K < 0.55 ? 1 : K < 0.70 ? 0.25 : K < 0.85 ? 1 : 0.8;
        add('bRy', 0.026 * q * a); add('bLy', 0.026 * q * b); add('bRr', 0.06 * q * a); add('bLr', 0.06 * q * b); add('uR', -0.08 * q); add('uL', -0.08 * q); add('pitch', (K > 0.85 ? 0.035 : -0.028) * q); add('roll', 0.030 * q * (a - b)); add('eR', -0.12 * q * a); add('eL', -0.12 * q * b); add('hop', 0.006 * q); S.acc = mx(0, S.acc - dt / 0.42); }
      // small glances: away for a moment, mostly between two phrases, and back to you
      if (t > S.nextGlance && !lost) { S.nextGlance = t + 1.6 + 3.4 * rnd(); S.glanceTo = t + 0.30 + 0.55 * rnd(); const a = rnd() * 6.283; S.glance = [0.30 * Math.cos(a), 0.05 + 0.16 * Math.sin(a)]; }
      if (t < S.glanceTo && !lost) { const q = no(tot, 0.6) * no(S.down); add('gxR', S.glance[0] * q); add('gxL', S.glance[0] * q); add('gyE', S.glance[1] * q); }
      const alone = clamp01((stale - 0.5) / 0.8);
      if (alone > 0) { if (t > S.nextLook) { S.nextLook = t + 1.1 + 2.2 * rnd(); S.look = [(rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.35]; } for (const k of ['gxR', 'gxL']) add(k, S.look[0] * alone); add('gyE', S.look[1] * alone); }
      // he blinks by himself when the host's own blinks do not come through: uneven, sometimes twice
      if (both > 0.13 && S.heavyFor < 0.9) S.nextBlink = mx(S.nextBlink, t + 0.9);   // (no blink of his own while the lids are just coming down)
      if (t > S.nextBlink) { if (W.shock + W.wink + W.glee + W.fear > 0.35 && stale < 0.5) S.nextBlink = t + 0.6; else { S.nextBlink = t + (rnd() < 0.14 ? 0.34 : 1.9 + 4.6 * rnd()); S.blink = 0; } } S.blink = Math.min(1, S.blink + dt / 0.21);
      if (!lost && Math.min(cR, cL) > 0.6 && both > 0.5) { S.nextBlink = t + 4.2 + 3.2 * rnd(); }
      if (W.laugh > 0.05) { S.laughT += dt; const q = Math.sin(S.laughT * 31) * W.laugh; add('hop', 0.014 * q); add('jaw', 0.10 * q); add('eR', 0.12 * q); add('eL', -0.10 * q); add('pitch', 0.012 * q); } else S.laughT = 0;
      if (W.love > 0.05) { const q = Math.pow(mx(0, Math.sin(t * 7.2)), 3) * W.love; add('pR', 0.16 * q); add('pL', 0.16 * q); add('sq', 0.012 * q); }
      if (W.sleepy > 0.05) { const q = Math.sin(t * 1.1) * W.sleepy, y = Math.pow(mx(0, Math.sin(t * 0.55 + 0.9)), 6) * W.sleepy * (1 - talk); add('pitch', 0.022 * q - 0.05 * y); add('uR', 0.045 * q); add('uL', 0.045 * q); add('jaw', 0.42 * y); add('rnd', 0.25 * y); }   // (he nods, and yawns)
      if (W.bored > 0.05) add('gyE', 0.10 * Math.sin(t * 0.9) * W.bored);
      if (W.glee > 0.05) { add('eL', 0.22 * Math.sin(t * 12) * mx(0, Math.sin(t * 1.9)) * W.glee); add('roll', 0.022 * Math.sin(t * 2.6) * W.glee); }

      // equal lids in, equal lids out: while the host holds both lids down, no brow, squint or pose may pull them apart (a sly look keeps its two different eyes only while his are open)
      { const odd1 = S.lead === 'sly' || S.lead === 'doubt' || S.lead === 'puzzle' || S.lead === 'disgust', ev = S.lead === 'wink' ? 0 : pair * (odd1 ? sstep(0.17, 0.25, S.lidS) : sstep(0.06, 0.14, S.lidS));
        if (ev > 0) for (const [a, b] of [[AI.uR, AI.uL], [AI.lR, AI.lL], [AI.sR, AI.sL]]) { const d = 0.5 * ev * (goal[b] - goal[a]); goal[a] += d; goal[b] -= d; } }
      const held1 = holdAt(S.lidA), droop = Math.min(0.80, held1); if (S.hvK > 0.02) for (const i of [AI.uR, AI.uL]) goal[i] = mx(goal[i], goal[i] + (droop - goal[i]) * S.hvK * pair);   // (the lids he holds, whatever the feeling)
      // ---- the springs: fast in, a small overshoot, each part in its own time
      for (let i = 0; i < n; i++) {
        const [k, , hz, z, lo, hi] = ACT[i], tg = Math.max(lo, Math.min(hi, Number.isFinite(goal[i]) ? goal[i] : ACT[i][1]));
        const soft = lost ? 0.42 : S.gasp > 0.2 && (i === AI.rnd || i === AI.mw || i === AI.cR || i === AI.cL) ? 1.7 : 1, w = 6.2832 * hz * soft, m = Math.max(1, Math.ceil(dt * w / 0.45)), h = dt / m;
        for (let q = 0; q < m; q++) { v[i] += ((tg - x[i]) * w * w - 2 * (lost ? Math.max(z, 0.85) : z) * w * v[i]) * h; x[i] += v[i] * h; }
        if (!Number.isFinite(x[i]) || !Number.isFinite(v[i])) { x[i] = ACT[i][1]; v[i] = 0; }
        if (x[i] < lo) { x[i] = lo; v[i] = Math.max(0, v[i]); } else if (x[i] > hi) { x[i] = hi; v[i] = Math.min(0, v[i]); }
      }
      if (shut > 0.6) { const q = ease(0.012) * sstep(0.6, 0.9, shut); x[AI.jaw] *= 1 - q; }                 // m, b, p: the lips really meet, whatever the springs are doing
      if (hv && S.hvK < 0.97) for (const i of [AI.uR, AI.uL]) if (x[i] < droop) x[i] += Math.min(0.20, (droop - x[i]) * ease(0.020)) * pair;   // (the upper lid gets to its place while the closing one still covers the eye)
      // blinks go past the springs: a blink is quicker than any of them
      const idleB = S.blink < 1 ? Math.min(1, 1.25 * Math.sin(S.blink * Math.PI)) : 0; const shutTo = (c, u, more) => { const soft = 0.72 + 0.28 * sstep(0.32, 0.46, both), full = c * (soft + ((more ? 1 : 0.86 + 0.14 * sstep(0.34, 0.46, both)) - soft) * no(pair)), to = held1; return clamp01(1 - (1 - (full + (to - full) * S.hvK)) / mx(0.05, 1 - u * S.hvK)); };   // (held down they droop, held shut they are shut. What the upper lid already covers is not covered twice, so the two together come down once and stay)
      S.lid = [mx(shutTo(cR, x[AI.uR], one > 0) * no(W.wink * (S.winkSide > 0 ? 1 : 0)), idleB), mx(shutTo(cL, x[AI.uL], one < 0) * no(W.wink * (S.winkSide < 0 ? 1 : 0)), idleB)];
      if (both >= 0.60) S.lid = [mx(S.lid[0], cR), mx(S.lid[1], cL)];
      { const q = sstep(0.35, 0.75, S.trust); S.lid[0] *= q; S.lid[1] *= q; }   // (a hand over the eyes is not a flutter of blinks)
      return S;
    };
    return S;
  }

  // ======== THE MUZZLE (Dec 25): ONE closed surface from inside the lips, over the lips, the two whisker pads and the lower lip, out to
  // the face's own skin. Its last ring rides the same bones as the skin it lies on, so nothing can open between them; the mouth is
  // the hole in its middle. (Before: five loose ellipsoids over a hole cut in the skin.)
  const MR = { th: 64, cx: -0.035, cy: -0.46, aL: 0.262, aR: 0.292, bU: 0.110, bD: 0.272, my: -0.500 },
    PK = [0, 0.40, 0.75], MD = [-0.075, -0.040, -0.014, 0, 0.0025, 0.005, 0.008, 0.011, 0.014, 0.018, 0.026], MO = 10, MP = PK.length, MRINGS = MP + MD.length + MO;   // PK: the pocket behind the lips (one surface with them: no gap can open into it)
  // the face's own form under it: a smooth surface fitted (least squares) to the sculpted lower face
  const MZP = [0.52104, 0.1586, 0.04769, -0.10004, -0.07508, -0.04335, 0.03037, -0.09903, -0.03061, 0.0336, -0.42248, 0.17486, -0.15265, -0.17967, -0.10544, -0.01177, 0.23154, 0.13009, -0.11683, 0.17468];
  const faceZ = (x, y) => { const u = Math.max(-1, Math.min(0.95, (x + 0.035) / 0.3)), w = Math.max(-1.15, Math.min(0.8, (y + 0.46) / 0.15)), c = MZP, w2 = w * w, w3 = w2 * w, w4 = w3 * w;
    return c[0] + c[1] * w + c[2] * w2 + c[3] * w3 + c[4] * w4 + u * (c[5] + c[6] * w + c[7] * w2 + c[8] * w3 + c[9] * w4 + u * (c[10] + c[11] * w + c[12] * w2 + c[13] * w3 + u * (c[14] + c[15] * w + c[16] * w2 + u * (c[17] + c[18] * w + u * c[19])))); };
  // small repairs of the sculpt's weights: the ears bend at the hat's own edge (they dragged the crown and the spoon), the chains hang on their own softer jaw
  function tidyWeights(p, BU, WU, nV) {
    const isEar = (b) => b === B.earR || b === B.earL || b === B.earTipR || b === B.earTipL;
    for (let i = 0; i < nV; i++) { const o = i * 4, x = p[i * 8], y = p[i * 8 + 1]; let ear = 0, dg = 0;
      for (let q = 0; q < 4; q++) { const b = BU[o + q]; if (isEar(b)) ear += WU[o + q]; if (b >= B.dangleR && b <= B.dangleL) dg += WU[o + q]; }
      if (ear > 0 && y > 0.12) { const edge = x < 0 ? 0.315 + 0.09 * (y - 0.3) : 0.335 + 0.22 * Math.max(0, y - 0.35), k = sstep(edge - 0.012, edge + 0.045, Math.abs(x));
        if (k < 1) { let cut = 0, h = -1, low = 0; for (let q = 0; q < 4; q++) { const b = BU[o + q]; if (isEar(b)) { const w = Math.round(WU[o + q] * k); cut += WU[o + q] - w; WU[o + q] = w; } else if (b === B.head) h = q; }
          if (h < 0) { for (let q = 1; q < 4; q++) if (WU[o + q] < WU[o + low]) low = q; h = low; cut += WU[o + h]; WU[o + h] = 0; BU[o + h] = B.head; } WU[o + h] += cut; } }
      if (dg > 0 || x > 0.27) for (let q = 0; q < 4; q++) if (BU[o + q] === B.jaw) BU[o + q] = B.chain; } }
  // the brows (40 rings of 14 points, from the nose outwards) become tufts of hair: full at the nose, thin and tucked into the fur at the outer end, locks along the upper edge
  function tidyBrows(p, BU, nV) {
    for (let v0 = nV - 1120; v0 < nV; v0 += 560) { if (BU[v0 * 4] !== B.browR && BU[v0 * 4] !== B.browL) continue; const sd = BU[v0 * 4] === B.browR ? -1 : 1;
      for (let r = 0; r < 40; r++) { const o0 = (v0 + r * 14) * 8, u = r / 39; let cx = 0, cy = 0, cz = 9; for (let j = 0; j < 14; j++) { cx += p[o0 + j * 8] / 14; cy += p[o0 + j * 8 + 1] / 14; cz = Math.min(cz, p[o0 + j * 8 + 2]); }
        const a = Math.min(1, u / 0.20), b = Math.min(1, Math.max(0, (u - 0.36) / 0.54)), k = 1.10 * Math.sqrt(1 - (1 - a) * (1 - a)) * (1 - Math.pow(b, 1.6)), top = p[o0 + 1] + p[o0] * sd * 0.5 > p[o0 + 13 * 8 + 1] + p[o0 + 13 * 8] * sd * 0.5 ? 0 : 13;
        for (let j = 0; j < 14; j++) { const o = o0 + j * 8, e = Math.max(0, 1 - Math.abs(j - top) / 5), x = sd < 0 ? -(p[o] + 0.25) / 0.112 : (p[o] - 0.153) / 0.112, y = (p[o + 1] + (sd < 0 ? 0.060 : 0.075)) / 0.034 + 1.15 * x * x - 0.45, sw = x * 3.4 - y * 1.7 + 0.12 * Math.sin(x * 7), f = sw - Math.floor(sw), g = k * (1 - 0.34 * e * f * f);
          p[o] = cx + (p[o] - cx) * g; p[o + 1] = cy + (p[o + 1] - cy) * g - 0.006 * b * b; p[o + 2] = cz + (p[o + 2] - cz) * g * 0.85 - 0.010 * (b * b + (1 - a) * (1 - a)); } } } }
  function muzzleIdx() { const ix = [], n = MR.th; for (let j = 0; j < MRINGS - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); } return new Uint16Array(ix); }
  // once: the outer ring on the real skin (position + the bones it hangs on, averaged over the skin round each point)
  function muzzleRim(p0, BU, WU, FU, nV) {
    const n = MR.th, W = new Float32Array(n * NB), z = new Float32Array(n), zs = new Float32Array(n), ex = new Float32Array(n), ey = new Float32Array(n), cn = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); const v = s < 0 ? (Math.abs(c) - 0.76) / 0.20 : 9, h = (a - 2.72) / 0.24, r = 1 - (cn[i] = 0.11 * Math.exp(-v * v)) + 0.20 * Math.exp(-h * h); ex[i] = MR.cx + c * r * (c > 0 ? MR.aR : MR.aL); ey[i] = MR.cy + s * r * (s > 0 ? MR.bU : MR.bD); }   // (r: the corners of the jaw are rounded off, so a turned head shows one line from the cheek to the chin; h: it reaches up over the old grin's fold in the right cheek)
    for (let k = 0; k < nV; k++) { const o = k * 8, x = p0[o], y = p0[o + 1];
      if (x < -0.33 || x > 0.27 || y < -0.66 || y > -0.32 || p0[o + 2] < 0.12 || p0[o + 5] < 0.05 || (FU[k * 4] & 27)) continue;
      for (let i = 0; i < n; i++) { const dx = x - ex[i], dy = y - ey[i], d2 = dx * dx + dy * dy; if (d2 > 0.0012) continue;
        const w = Math.exp(-d2 / 0.0003); z[i] += w; zs[i] += w * p0[o + 2]; for (let q = 0; q < 4; q++) W[i * NB + BU[k * 4 + q]] += w * WU[k * 4 + q] / 255; } }
    for (let i = 0; i < n; i++) { const s = z[i]; if (s > 1e-4) { zs[i] /= s; let t = 0; for (let b = 0; b < NB; b++) t += W[i * NB + b]; for (let b = 0; b < NB; b++) W[i * NB + b] /= t || 1; } else { zs[i] = faceZ(ex[i], ey[i]); W[i * NB + (ey[i] < -0.47 ? B.jaw : B.head)] = 1; } }
    for (let r = 0; r < 3; r++) { const a = zs.slice(), w = W.slice(); for (let i = 0; i < n; i++) { const l = (i + n - 1) % n, q = (i + 1) % n; zs[i] = 0.25 * a[l] + 0.5 * a[i] + 0.25 * a[q]; for (let b = 0; b < NB; b++) W[i * NB + b] = 0.25 * w[l * NB + b] + 0.5 * w[i * NB + b] + 0.25 * w[q * NB + b]; } }
    const use = []; for (let i = 0; i < n; i++) { const l = []; for (let b = 0; b < NB; b++) if (W[i * NB + b] > 0.01) l.push([b, W[i * NB + b]]); use.push(l); }
    return { ex, ey, ez: zs, use, cn };
  }
  // the rings' own numbers: s (0 lips .. 1 skin), distance from the lip, how much of the relief is left; the pocket's cosine and sine
  const RS = Float64Array.from({ length: MRINGS }, (_, j) => Math.max(0, (j - MP - MD.length + 1) / MO)), RD = Float64Array.from({ length: MRINGS }, (_, j) => j < MP ? MD[0] : MD[j - MP] || 0),
    RW = RS.map((s) => (s <= 0.5 ? 1 : 1 - (s - 0.5) * (s - 0.5) * 4 * (3 - 4 * (s - 0.5)))), PC = Float64Array.from(PK, (f) => Math.cos((1 - f) * Math.PI / 2)), PS = Float64Array.from(PK, (f) => Math.sin((1 - f) * Math.PI / 2));
  // each frame: A = the acted pose -> 9 floats a vertex: position, normal, s (0 the lips .. 1 the skin), distance from the lip's edge, below the lips twice the resting depth (about 1 .. 1.46), 0 above
  function muzzleShape(out, rim, M, A, t) {
    const n = MR.th, g = A.g, mw = g('mw'), rnd = g('rnd'), jaw = g('jaw'), cL = g('cL'), cR = g('cR'), mx = MR.cx + g('mx'), my = MR.my, upR = g('upR'), upL = g('upL'), low = g('low'), pout = g('pout'), seal = g('seal'), fv = g('fv'), wob = g('wob'), jm = B.jaw * 16;
    const lift = 0.5 * (upR + upL), pcy = MR.my + 0.056, mid = (cL + cR) * 0.5;
    const pads = [[-1, cR, upR, g('puR')], [1, cL, upL, g('puL')]].map(([s, c, u, pf]) => ({ x: mx * 0.75 + MR.cx * 0.25 + s * (0.082 + 0.16 * Math.max(0, mw - 0.125) + 0.02 * pf - 0.026 * rnd), y: pcy + 0.52 * c + 0.012 * u - 0.004 * pf + 0.004, rx: 0.106 + 0.10 * Math.max(0, mw - 0.125) + 0.016 * pf - 0.012 * rnd, ry: 0.074 + 0.012 * pf + 0.05 * Math.max(0, c), h: 0.060 + 0.022 * Math.max(0, c) / 0.09 + 0.020 * pf + 0.012 * rnd, bx: MR.cx + s * 0.178, pf }));
    const p0 = pads[0], p1 = pads[1], ax0 = p0.x, ay0 = p0.y, arx0 = 1 / p0.rx, ary0 = 1 / p0.ry, ah0 = p0.h, pf0 = p0.pf, ax1 = p1.x, ay1 = p1.y, arx1 = 1 / p1.rx, ary1 = 1 / p1.ry, ah1 = p1.h, pf1 = p1.pf;
    const crx = 1 / (0.085 + 0.3 * Math.max(0, mw - 0.125)), cy0 = my - 0.052, ch = 0.020 + 0.030 * pout + 0.012 * rnd, dL = MD[MD.length - 1];
    const OM = (1 - 0.75 * jaw) * (1 - rnd) * Math.min(1.3, mw / 0.125); let o = 0;   // the hare's mouth: a soft w under the two pads
    const P = muzzleShape.p || (muzzleShape.p = new Float32Array(n * MRINGS * 3));
    const T = muzzleShape.t || (muzzleShape.t = Array.from({ length: n }, (_, i) => { const u = Math.cos(i / n * 2 * Math.PI), au = Math.abs(u); return [Math.pow(au, 1.55), Math.pow(Math.sin(Math.PI * Math.min(1, au * 1.05)), 2), Math.sqrt(Math.max(0, 1 - au * au))]; }));
    const j0m = M[jm], j1m = M[jm + 1], j2m = M[jm + 2], j4m = M[jm + 4], j5m = M[jm + 5], j6m = M[jm + 6], j8m = M[jm + 8], j9m = M[jm + 9], jam = M[jm + 10], jcm = M[jm + 12], jdm = M[jm + 13], jem = M[jm + 14];
    const opn = sstep(0.12, 0.45, jaw);   // (an open jaw stretches its corners out again, over the old jaw's edge)
    let a1x = 0; for (let i = 0; i < n; i++) {
      const a = i / n * 2 * Math.PI, u = Math.cos(a), sn = Math.sin(a), top = sn > 0, au = Math.abs(u), c = u > 0 ? cL : cR, side = u > 0 ? upL : upR;
      // the lip line at rest: the corners bend it, the lip's own bow (a hare's cleft in the middle), a wobble when he is unsure
      const arch = T[i][0], line = c * (1 - 0.85 * rnd) * arch - 0.10 * mid * (1 - arch) + OM * (0.015 * Math.exp(-u * u * mw * mw / 0.0009) - 0.010 * T[i][1]) + wob * 0.011 * (wob > 0 ? Math.sin(u * 9 + t * 9) : -Math.sin(u * 4.6) * 1.5) * (1 - au * au), cap = T[i][2];
      const cleft = Math.exp(-u * u * mw * mw / 0.0011), round = 1 - Math.pow(au, 2 + 2.0 * rnd);
      let x = mx + u * mw * (1 - 0.10 * jaw * (1 - rnd)), y = my + line;
      if (top) y += cap * (0.034 * side + 0.010 * jaw + 0.054 * rnd * (0.70 + 0.45 * jaw)) + 0.006 * cleft * (1 - 0.6 * seal) - 0.002 * seal; else y -= cap * (0.030 * low + 0.012 * pout + 0.034 * rnd * (0.7 + 0.3 * jaw)) + 0.016 * fv * cap;
      const kj = top ? 0 : Math.pow(Math.max(0, 1 - Math.pow(au, 2.6 - 0.6 * rnd)), 0.75 - 0.25 * rnd);   // how much this point of the lip rides the jaw
      // the outer ring: the skin's own point, on its bones
      const sd = sn > -0.5 ? 0.8 * sstep(0.80, 0.97, au) : 0;   // (at the two upper corners the cloth goes over to the skin sooner: a turned head showed a small bump there)
      let rx = 0, ry = 0, rz = 0; const op = 1 + 1.12 * rim.cn[i] * opn; { const X = MR.cx + (rim.ex[i] - MR.cx) * op, Y = MR.cy + (rim.ey[i] - MR.cy) * op, Z = rim.ez[i]; for (const [b, w] of rim.use[i]) { const m = b * 16; rx += w * (M[m] * X + M[m + 4] * Y + M[m + 8] * Z + M[m + 12]); ry += w * (M[m + 1] * X + M[m + 5] * Y + M[m + 9] * Z + M[m + 13]); rz += w * (M[m + 2] * X + M[m + 6] * Y + M[m + 10] * Z + M[m + 14]); } }
      const ex = MR.cx + (rim.ex[i] - MR.cx) * op, ey = MR.cy + (rim.ey[i] - MR.cy) * op, el = Math.sqrt((ex - x) * (ex - x) + (ey - y) * (ey - y)) || 1, dx = (ex - x) / el, dy = (ey - y) / el, lipH = (0.011 + 0.007 * pout * (top ? 0 : 1) + 0.010 * rnd) * (1 - 0.55 * seal) * (0.35 + 0.65 * cap), fwd = 0.030 * rnd + (top ? 0 : 0.022 * pout) - (top ? 0 : 0.012 * fv);
      for (let j = 0; j < MRINGS; j++) {   // (written out flat: this runs 1,500 times a frame)
        const s = RS[j], w0 = RW[j], e = s * s * (s + (1 - s) * sd), dist = j < MP + MD.length ? RD[j] : dL + (el - dL) * (s * (0.55 + 0.45 * s)), out1 = dist > 0 ? dist : 0, inner = dist < 0 ? -dist : 0;
        let X = x + dx * (out1 + inner * 0.35), Y = y + dy * (out1 + inner * 0.55), near = 1 - out1 / 0.034; if (near < 0) near = 0; const n2 = near * near;
        let u1 = (X + 0.035) / 0.3, w1 = (Y + 0.46) / 0.15; u1 = u1 < -1 ? -1 : u1 > 0.95 ? 0.95 : u1; w1 = w1 < -1.15 ? -1.15 : w1 > 0.8 ? 0.8 : w1;   // faceZ, written out
        let Z = 0.52104 + w1 * (0.1586 + w1 * (0.04769 + w1 * (-0.10004 - 0.07508 * w1))) + u1 * (-0.04335 + w1 * (0.03037 + w1 * (-0.09903 + w1 * (-0.03061 + 0.0336 * w1))) + u1 * (-0.42248 + w1 * (0.17486 + w1 * (-0.15265 - 0.17967 * w1)) + u1 * (-0.10544 + w1 * (-0.01177 + 0.23154 * w1) + u1 * (0.13009 - 0.11683 * w1 + 0.17468 * u1))));
        if (j > MP + 2 && w0 > 0.001) {   // the two pads, a puffed cheek, the lower lip's cushion
          let z = 0, a1 = (X - ax0) * arx0, b1 = (Y - ay0) * ary0, g1 = a1 * a1 + b1 * b1; if (g1 < 1) z = ah0 * Math.sqrt(1 - g1);
          a1 = (X - ax1) * arx1; b1 = (Y - ay1) * ary1; g1 = a1 * a1 + b1 * b1; if (g1 < 1) { const v = ah1 * Math.sqrt(1 - g1); if (v > z) z = v; }
          if (pf0 > 0.02) { a1 = (X - MR.cx + 0.178) / 0.092; b1 = (Y + 0.485) / 0.085; g1 = a1 * a1 + b1 * b1; if (g1 < 1) { const v = 0.075 * pf0 * (1 - g1 * g1); if (v > z) z = v; } }
          if (pf1 > 0.02) { a1 = (X - MR.cx - 0.178) / 0.092; b1 = (Y + 0.485) / 0.085; g1 = a1 * a1 + b1 * b1; if (g1 < 1) { const v = 0.075 * pf1 * (1 - g1 * g1); if (v > z) z = v; } }
          a1 = (X - mx) * crx; b1 = (Y - cy0) * 25; g1 = a1 * a1 + b1 * b1; if (g1 < 1) { const v = (top ? 0.3 : 1) * ch * (1 - g1); if (v > z) z = v; }
          Z += w0 * z * (1 - 0.72 * n2); // (the jaw itself: below)
        }
        const jk = top ? (sn < 0.42 ? 1 - sn * sn * (3 - 2 * sn / 0.42) / 0.1764 : 0) : 1;   // (above the corner the jaw's form dies out over a few points: a low corner of a sad mouth had one bright facet there)
        if (jk > 0 && j > MP + 2 && Y < -0.44) {   // the jaw: one round form, across and under (a turned head shows a chin, not a sack), with a small ball in front
          a1x = (X - MR.cx) * 4.08; let k = 1 - a1x * a1x, b = Y < -0.555 ? (-0.555 - Y) * 4.75 : 0; if (k < 0.05) k = 0.05; b = b > 0.93 ? 0.93 : b;
          let J = 0.150 + 0.352 * Math.sqrt(k * (1 - b * b)), a1 = a1x * 1.9, b1 = (Y + 0.640) * 14, g1 = a1 * a1 + b1 * b1; if (g1 < 1) J += 0.024 * (1 - g1) * (1 - g1);
          b1 = (Y + 0.578) * 45; J -= 0.010 * Math.exp(-b1 * b1) * k; b = (-0.535 - Y) * 16; b = b < 0 ? 0 : b > 1 ? 1 : b; b1 = (-0.44 - Y) * 14; b1 = b1 > 1 ? 1 : b1; a1 = ((a1x < 0 ? -a1x : a1x) - 0.42) * 3; a1 = a1 < 0 ? 0 : a1 > 1 ? 1 : a1; b1 *= a1 * a1 * (3 - 2 * a1); b *= b * (3 - 2 * b); if (b1 > b) b = b1; Z += (J - Z) * b * (1 - n2) * jk;   // (at the sides it leans back to the cheek, so no edge of cloth stands off the face)
        }
        if (dist >= 0 && dist < 0.016) Z += lipH * Math.sin(Math.PI * (dist * 57.5 + 0.08));
        Z += fwd * n2 * (3 - 2 * near); if (dist < 0.002) Z -= 0.010 + inner * 1.25;
        if (j < MP) { X = mx + (X - mx) * PC[j]; Y = my - 0.006 + (Y - my + 0.006) * PC[j]; Z -= 0.26 * PS[j]; }   // the pocket
        // the jaw takes the lower part; toward the rim every point goes over to the skin
        let px = X + (j0m * X + j4m * Y + j8m * Z + jcm - X) * kj, py = Y + (j1m * X + j5m * Y + j9m * Z + jdm - Y) * kj, pz = Z + (j2m * X + j6m * Y + jam * Z + jem - Z) * kj;
        px += (rx - px) * e; py += (ry - py) * e; pz += (rz + 0.007 - 0.006 * sd - pz) * (s * (s + (1 - s) * sd));
        const q = (j * n + i) * 3; P[q] = px; P[q + 1] = py; P[q + 2] = pz; o = q * 3; out[o + 6] = s; out[o + 7] = dist; out[o + 8] = top ? 0 : -2 * Y;
      }
    }
    const n3 = n * 3;
    for (let j = 0; j < MRINGS; j++) { const row = j * n3, dn = j ? -n3 : 0, up = j < MRINGS - 1 ? n3 : 0;
      for (let i = 0; i < n; i++) { const q = row + i * 3, l = i ? q - 3 : q + n3 - 3, r = i < n - 1 ? q + 3 : row, d = q + dn, u = q + up;
        const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2];
        const nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax, nl = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); o = q * 3;
        out[o] = P[q]; out[o + 1] = P[q + 1]; out[o + 2] = P[q + 2]; out[o + 3] = nx * nl; out[o + 4] = ny * nl; out[o + 5] = nz * nl;
      } }
    return pads;
  }
  // the teeth: a hare's two big front ones, a smaller arch beside them (one is gold), a lower row on the jaw, soft gums. low: 0 head, 1 jaw; kind (2nd extra): 0 ivory, 1 gold, 2 gum
  function hareTeeth(cx, y0) {
    const v = [], ix = [], e = [], put = (k, f, big = 0) => { const a = v.length / 7; f(); for (let i = a; i < v.length / 7; i++) e.push([k, big]); }, zA = (dx) => Math.min(0.482 - 3.0 * dx * dx, faceZ(cx + dx, y0) - 0.03);
    for (const s of [-1, 1]) {
      put(0, () => tooth(v, ix, [cx + s * 0.0185, y0 + 0.004, 0.512], [0.0172, 0.034, 0.011], 0.55, 0), 1);
      [[0.050, 0.0132, 0.022], [0.0765, 0.0122, 0.020], [0.101, 0.0116, 0.019], [0.124, 0.0108, 0.017], [0.145, 0.0098, 0.015]].forEach(([dx, w, h], q) => put(s < 0 && q === 1 ? 1 : 0, () => tooth(v, ix, [cx + s * dx, y0 + 0.018 - 0.0015 * q + 0.0012 * Math.sin(q * 5 + s), zA(dx)], [w, h, 0.010], 0.62, 0)));
      [[0.011, 0.0104], [0.033, 0.0106], [0.055, 0.0104], [0.077, 0.0102], [0.098, 0.0096], [0.118, 0.0090]].forEach(([dx, w], q) => put(0, () => tooth(v, ix, [cx + s * dx, y0 - 0.024 + 0.0012 * Math.sin(q * 7 + s), zA(dx) - 0.018], [w, 0.019, 0.008], 0.62, 1)));
    }
    for (let dx = -0.15; dx <= 0.151; dx += 0.0215) { put(2, () => tooth(v, ix, [cx + dx, y0 + 0.044, zA(dx) - 0.010], [0.019, 0.017, 0.016], 1, 0)); if (Math.abs(dx) < 0.13) put(2, () => tooth(v, ix, [cx + dx, y0 - 0.050, zA(dx) - 0.026], [0.018, 0.016, 0.014], 1, 1)); }
    const n = e.length, w = new Float32Array(n * 9); for (let i = 0; i < n; i++) { for (let k = 0; k < 7; k++) w[i * 9 + k] = v[i * 7 + k]; w[i * 9 + 7] = e[i][0]; w[i * 9 + 8] = e[i][1]; }
    return { v: w, ix: new Uint16Array(ix) };
  }

  function create(G, { base = 'mask/v9/', name = 'hatter' } = {}) {
    const gl = G.gl;
    const st = { state: 'loading', meta: null, prog: null, mprog: null, vao: null, n: 0, tex: {}, fit: null, t0: null, bones: new Float32Array(16 * NB),
      blink: [{ base: 0.35, c: 0 }, { base: 0.35, c: 0 }], ear: { L: [0, 0], R: [0, 0], vL: [0, 0], vR: [0, 0], prevF: null, tL: [0, 0], tR: [0, 0], tvL: [0, 0], tvR: [0, 0], dg: [[0, 0], [0, 0], [0, 0]], dv: [[0, 0], [0, 0], [0, 0]], pw: [0, 0] }, dbg: {}, tongue: 0, held: 0,
      f: {}, c: {} };
    for (const n of ARKIT) st.f[n] = OneEuro(/^brow/.test(n) ? 3.0 : 2.0, n === 'jawOpen' ? 4.0 : 2.5);
    st.w = {}; st.P = new Float32Array(PRM.length);
    const tq = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), q: [], avg: null };
    const url = (f) => base + f;
    const slow = () => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : undefined);      // a file that never answers = the plain look, never 'loading' for ever
    const img = (f) => fetch(url(f), slow()).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(f + ' ' + r.status)))).then((bl) => createImageBitmap(bl, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    fetch(url(`hostmask-${name}-rig.json`), slow()).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no rig json'))))
      .then((meta) => Promise.all([meta, fetch(url(`hostmask-${name}-rig.bin`), slow()).then((r) => r.arrayBuffer()), img(meta.textures.base), img(meta.textures.orm), img(meta.textures.nrm)]))
      .then(([meta, bin, iB, iO, iN]) => { setup(meta, bin, iB, iO, iN); st.state = 'ready'; })
      .catch((e) => { st.state = 'failed: ' + String(e && e.message || e); });

    function setup(meta, bin, iB, iO, iN) {
      st.meta = meta; const nV = meta.points;
      st.prog = G.program(VS, FS); st.mprog = G.program(MVS, MFS);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      let off = 0;
      tidyWeights(new Float32Array(bin, 0, nV * 8), new Uint8Array(bin, nV * 32, nV * 4), new Uint8Array(bin, nV * 36, nV * 4), nV); tidyBrows(new Float32Array(bin, 0, nV * 8), new Uint8Array(bin, nV * 32, nV * 4), nV);
      const vb = (bytes, setupFn) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bin, off, bytes), gl.STATIC_DRAW); setupFn(); off += bytes; };
      st.p0 = new Float32Array(bin, 0, nV * 8).slice(); st.pvb = null; st.rim = root.VTHostSkin?.rimOf?.(st.p0, nV, 8) || null;
      vb(nV * 32, () => { st.pvb = gl.getParameter(gl.ARRAY_BUFFER_BINDING); for (const [loc, n, o] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 32, o); } });
      vb(nV * 4, () => { gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, 4, 0); });
      vb(nV * 4, () => { gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 4, 0); });
      vb(nV * 4, () => { gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, 4, 0); });
      const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(bin, off, meta.indices), gl.STATIC_DRAW);
      gl.bindVertexArray(null); st.vao = vao; st.n = meta.indices;
      const tex = (im, srgb) => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        if (im.close) im.close(); return t;
      };
      st.tex = { base: tex(iB, true), orm: tex(iO, false), nrm: tex(iN, false) };
      // the mouth: a throat bag behind the grin (its floor rides the jaw), a tongue on that floor
      const A = meta.anchors, mc = A.mouthC, hw = (A.cornerL[0] - A.cornerR[0]) / 2;
      const throatC = [mc[0] + 0.03, mc[1] + 0.045, 0.24], tongueC = [mc[0], mc[1] - 0.04, 0.2];   // M5: the cavity spans the whole cut-out (the painted teeth's place)
      const th = ellipsoid(throatC, [hw * 1.4, 0.165, 0.29], 48, 28, mc[1], true), to = { v: new Float32Array(TS * TR * 7), ix: tongueIdx() };
      const mvao = (m, S = 28) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, S, 24);
        if (S > 28) { gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, S, 28); }
        const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.ix, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao: a, n: m.ix.length }; };
      st.throat = mvao(th); st.tongueM = mvao(to); st.throatC = throatC; st.tongueC = tongueC;
      st.tongueB = gl.getParameter(gl.ARRAY_BUFFER_BINDING); st.tongueV = to.v;   // (mvao leaves its vertex buffer bound)
      // M5d the modeled lips: the lip curtain's cut edge per column (rest verts by their depth vD, slit to rim), skinned on the CPU each frame
      if (!MUZZLE) { const BU = new Uint8Array(bin, nV * 32, nV * 4), WU = new Uint8Array(bin, nV * 36, nV * 4), FU = new Uint8Array(bin, nV * 40, nV * 4), p0 = st.p0;
        const isC = (i, lower) => (FU[i * 4] & 32) && !!(FU[i * 4] & 4) === lower;
        const cols = (lower, K) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < nV; i++) if (isC(i, lower)) { lo = Math.min(lo, p0[i * 8]); hi = Math.max(hi, p0[i * 8]); }
          const out = [];
          for (let k = 0; k < K; k++) { const xk = lo + 0.01 + (hi - lo - 0.02) * k / (K - 1), bins = new Array(12).fill(null);
            for (let i = 0; i < nV; i++) if (isC(i, lower)) { const dx = Math.abs(p0[i * 8] - xk); if (dx < 0.012) { const d = FU[i * 4 + 1] / 255, b = Math.min(11, Math.floor(d * 12)); if (!bins[b] || dx < bins[b].dx) bins[b] = { dx, i, d }; } }
            const ch = bins.filter(Boolean); if (ch.length >= 2) out.push(ch); }
          return out; };
        st.lipU = cols(false, 20); st.lipL = cols(true, 14); st.lipBU = BU; st.lipWU = WU;
        const NL = (st.lipU.length + st.lipL.length) * 2, TL = 12, ix = [];
        for (let j = 0; j < NL; j++) for (let i = 0; i < TL - 1; i++) { const a = j * TL + i, b = j * TL + (i + 1) % TL, c = ((j + 1) % NL) * TL + i, d = ((j + 1) % NL) * TL + (i + 1) % TL; ix.push(a, c, b, b, c, d); }
        st.lipNL = NL; st.lipTL = TL; const lm = { v: new Float32Array(NL * TL * 7), ix: new Uint16Array(ix) }; st.lipM = mvao(lm); st.lipB = gl.getParameter(gl.ARRAY_BUFFER_BINDING); st.lipV = lm.v; }
      if (!MUZZLE) { st.bite = mc[1] - 0.008; st.teeth = mvao(teethRows(mc, hw, st.bite)); st.gums = mvao(gumRows(mc, st.bite)); st.teethC = [mc[0], st.bite, 0.452]; }
      if (MUZZLE) {   // M5e the authored hare muzzle replaces the painted mouth; the teeth are a bunny's
        st.rimM = muzzleRim(st.p0, new Uint8Array(bin, nV * 32, nV * 4), new Uint8Array(bin, nV * 36, nV * 4), new Uint8Array(bin, nV * 40, nV * 4), nV);
        const mzm = { v: new Float32Array(MR.th * MRINGS * 9), ix: muzzleIdx() }; st.mzM = mvao(mzm, 36); st.mzB = gl.getParameter(gl.ARRAY_BUFFER_BINDING); st.mzV = mzm.v;
        st.teeth = mvao(hareTeeth(MR.cx, MR.my), 36); st.bite = MR.my; st.teethC = [MR.cx, MR.my, 0.50];
 }
    }

    /** tracker -> the 52 scores; puff / sneer / tongue (always 0 on his phone) are measured on his points and fill in only a 0 */
    function scores(core, dt) {
      const api = root.VTHostMasks;
      if (api?.rigScores) {
        if (st.boundCore !== core) api.rigStart(st, core, ARKIT, OneEuro, st.t0 || 0);
        return api.rigScores(st, core, ARKIT, dt);
      }
      // Direct artwork calls may load a single rig outside the show.
      const raw = {};
      ARKIT.forEach((name, i) => {
        const k = core.bsNames?.length ? core.bsNames.indexOf(name) : i;
        raw[name] = clamp01(+core.bs?.[k] || 0);
      });
      return raw;
    }
    /** the 52 weights -> pose parameters (clamped) -> bone matrices */
    function pose(w, rest) {
      const P = st.P; P.fill(0);
      for (const n in SHAPE_V) { const k = w[n] || 0; if (k > 0.001) { const v = SHAPE_V[n]; for (let i = 0; i < v.length; i++) P[i] += v[i] * k; } }
      for (const k in REST) P[PI_[k]] += REST[k] * rest;
      for (let i = 0; i < PRM.length; i++) P[i] = Math.max(PRM[i][1], Math.min(PRM[i][2], P[i]));
      const g = (k) => P[PI_[k]], A = st.meta.anchors, M = st.bones, set = (b, m) => M.set(m, b * 16);
      const act = st.act, q = act.g;
      const jaw = mul(T(g('jawX') * 0.6, 0, g('jawZ')), rotAbout(A.jawPivot, 'x', 0.29 * q('jaw')));
      set(B.head, I4()); set(B.jaw, jaw);
      set(B.chain, rotAbout(A.jawPivot, 'x', 0.12 * q('jaw')));   // the hanging chains follow the jaw only a little: they are fixed to the cheek at the other end
      const gc = [(A.lensR[0] + A.lensB[0]) / 2, (A.lensR[1] + A.lensB[1]) / 2, 0.45];
      set(B.goggles, mul(T(0, q('gy'), q('gz')), mul(rotAbout(gc, 'z', q('gr')), sizeAbout(gc, q('gs'), q('gs'), 1))));
      const cr = q('cR'), cl = q('cL'), wide = q('mw') - 0.125, lift = (c) => Math.max(-0.02, Math.min(0.012, 0.15 * c));
      set(B.cornerR, T(-0.1 * wide, 0.15 * cr, 0)); set(B.cornerL, T(0.1 * wide, 0.15 * cl, 0));
      set(B.upLip, T(q('mx') * 0.5, 0.012 * (q('upR') + q('upL')), 0.03 * q('rnd'))); set(B.loLip, mul(jaw, T(q('mx') * 0.5, -0.010 * q('low'), 0.03 * q('rnd') + 0.02 * q('pout'))));
      // the whisker pads: the whiskers perk up with a smile and hang with a sorrow
      set(B.padR, mul(T(-0.012 * q('puR'), lift(cr), 0.012 * q('puR')), rotAbout([-0.17, -0.42, 0.42], 'z', -0.22 * q('wR')))); set(B.padL, mul(T(0.012 * q('puL'), lift(cl), 0.012 * q('puL')), rotAbout([0.13, -0.42, 0.38], 'z', 0.22 * q('wL'))));
      set(B.nose, T(0, q('ny'), 0));
      set(B.cheekR, T(-0.02 * q('puR'), lift(cr), 0.015 * q('puR'))); set(B.cheekL, T(0.02 * q('puL'), lift(cl), 0.015 * q('puL')));
      const gog = M.subarray(B.goggles * 16, B.goggles * 16 + 16).slice(), bc = st.meta.browC || { R: [A.lensR[0], 0, 0.4], L: [A.lensB[0], 0, 0.4] };
      set(B.browR, mul(gog, mul(T(0, q('bRy'), 0.012), mul(rotAbout(bc.R, 'z', q('bRr')), sizeAbout(bc.R, 1.04, 1.16, 1.15)))));
      set(B.browL, mul(gog, mul(T(0, q('bLy'), 0.012), mul(rotAbout(bc.L, 'z', -q('bLr')), sizeAbout(bc.L, 1.04, 1.16, 1.15)))));
      // the ears act (out / in, forward / back, floppy tips) on top of their spring
      const er = st.meta.earRoot, fold = (e) => 1 - 0.30 * sstep(0.02, 0.40, e), fR = fold(st.ear.R[0] + q('eR')), fL = fold(q('eL') - st.ear.L[0]);   // (an ear that swings out folds a little, so it stays inside the picture)
      set(B.earR, mul(rotAbout(er[0], 'z', st.ear.R[0] + q('eR')), mul(rotAbout(er[0], 'x', st.ear.R[1] + q('xR')), sizeAbout(er[0], fR, fR, fR))));
      set(B.earL, mul(rotAbout(er[1], 'z', st.ear.L[0] - q('eL')), mul(rotAbout(er[1], 'x', st.ear.L[1] + q('xL')), sizeAbout(er[1], fL, fL, fL))));
      // M5d the ear tips: their own looser spring on top of the ear (lag, overshoot, settle); hardware on them moves as one piece
      const tp = st.meta.earTip || er, dp = st.meta.danglePivot;
      // M5d the hanging brass swings on the jaw (each piece weighted by how far it hangs: the top links barely move, the pendant most)
      if (dp) [B.dangleR, B.dangleC, B.dangleL].forEach((b, q) => set(b, mul(M.subarray(B.chain * 16, B.chain * 16 + 16), mul(rotAbout(dp[q], 'z', st.ear.dg[q][0]), rotAbout(dp[q], 'x', st.ear.dg[q][1])))));
      set(B.earTipR, mul(M.subarray(B.earR * 16, B.earR * 16 + 16), mul(rotAbout(tp[0], 'z', st.ear.tR[0] + q('tR')), rotAbout(tp[0], 'x', st.ear.tR[1]))));
      set(B.earTipL, mul(M.subarray(B.earL * 16, B.earL * 16 + 16), mul(rotAbout(tp[1], 'z', st.ear.tL[0] - q('tL')), rotAbout(tp[1], 'x', st.ear.tL[1]))));
      return P;
    }
    function springs(model, dt, A) {
      const F = [model[8], model[9], model[10]], E = st.ear;
      let wy = 0, wx = 0;
      if (E.prevF && dt > 0) { wy = (F[0] - E.prevF[0]) / dt; wx = (F[1] - E.prevF[1]) / dt; }
      E.prevF = F;
      const k = 70, c = 9, bob = 0.05 * (A.bass || 0);
      for (const [a, v] of [[E.L, E.vL], [E.R, E.vR]]) {
        const tz = Math.max(-0.3, Math.min(0.3, -wy * 0.05)), tx = Math.max(-0.3, Math.min(0.3, wx * 0.06)) + bob;
        v[0] += ((tz - a[0]) * k - v[0] * c) * dt; v[1] += ((tx - a[1]) * k - v[1] * c) * dt; a[0] += v[0] * dt; a[1] += v[1] * dt;
      }
      // M5d the hanging brass: a lively spring kicked by the head's turn and its change (a jangle), settling back to hang
      const aw = [(wy - E.pw[0]) / Math.max(dt, 1e-3), (wx - E.pw[1]) / Math.max(dt, 1e-3)]; E.pw = [wy, wx];
      E.dg.forEach((a, q) => { const v = E.dv[q], kk = [34, 22, 40][q], cc = [2.0, 1.6, 2.4][q];
        const tz = Math.max(-0.6, Math.min(0.6, wy * 0.16 + aw[0] * 0.004)), tx = Math.max(-0.5, Math.min(0.5, -wx * 0.14 - aw[1] * 0.003));
        v[0] += ((tz - a[0]) * kk - v[0] * cc) * dt; v[1] += ((tx - a[1]) * kk - v[1] * cc) * dt; a[0] = Math.max(-0.7, Math.min(0.7, a[0] + v[0] * dt)); a[1] = Math.max(-0.6, Math.min(0.6, a[1] + v[1] * dt)); });
      // M5d the tips: softer and less damped, driven by the head's turn AND the ear base's own swing (a second, later wave)
      for (const [a, v, b, bv] of [[E.tL, E.tvL, E.L, E.vL], [E.tR, E.tvR, E.R, E.vR]]) {
        const tz = Math.max(-0.45, Math.min(0.45, -wy * 0.09 - bv[0] * 0.05)), tx = Math.max(-0.4, Math.min(0.4, wx * 0.1 - bv[1] * 0.05)) + bob * 1.5;
        v[0] += ((tz - a[0]) * 26 - v[0] * 3.2) * dt; v[1] += ((tx - a[1]) * 26 - v[1] * 3.2) * dt; a[0] += v[0] * dt; a[1] += v[1] * dt;
      }
    }

    // the lids before their own curve (a half-shut eye is a feeling: heavy, sly, sleepy)
    const br = { blinkR: 0, blinkL: 0 };
    function blinkRaw(core) {
      const c = core.compact && !core.compact.frozen ? core.compact : null, S = c ? c.bs : core.bs, p = !c && st.calibration; if (!S || !st.indices) return null;
      const one = (i) => { const v = clamp01(+S[st.indices[i]] || 0), r = p ? Math.min(0.64, p.rest[i - 1] || 0) : c ? 0 : Math.min(0.64, st.blink[i === 10 ? 0 : 1].base || 0); return clamp01((v - r) / (1 - r)); };
      br.blinkL = one(9); br.blinkR = one(10); return br;
    }
    const turned = (core) => (core.compact && core.compact.rot) || (core.pose && core.pose.R && core.pose.R.length > 3 ? [0, 0, Math.atan2(core.pose.R[1], core.pose.R[0]) * 57.3] : null);
    function sizeAbout(c, x, y, z) { const m = I4(); m[0] = x; m[5] = y; m[10] = z; m[12] = c[0] * (1 - x); m[13] = c[1] * (1 - y); m[14] = c[2] * (1 - z); return m; }
    // the whole head acts too: it stretches and squashes about the eyes (they stay on his eyes), leans, nods, hops
    const EYES_AT = [-0.045, -0.158, 0.2], NECK_AT = [-0.04, -0.5, -0.05];
    function acted(fit, q) { const s = q('sq'); return mul(fit, mul(T(0, q('hop') * 0.6, 0), mul(rotAbout(NECK_AT, 'z', q('roll')), mul(rotAbout(NECK_AT, 'x', q('pitch')), sizeAbout(EYES_AT, 1 - 0.45 * s, 1 + s, 1 - 0.3 * s))))); }
    const vm = [0, 0, 1];
    function eyeView(m, cam) { const x = cam[0] - m[12], y = cam[1] - m[13], z = cam[2] - m[14], a = m[0] * x + m[1] * y + m[2] * z, b = m[4] * x + m[5] * y + m[6] * z, c = m[8] * x + m[9] * y + m[10] * z, l = Math.hypot(a, b, c) || 1; vm[0] = a / l; vm[1] = b / l; vm[2] = c / l; return vm; }
  // the countdown's hold on the mouth: [how grey, how much darker]; the same reach as the face's own colour front, taken at the mouth
  function sleepOf(WK) {
    if (!WK) return [0, 0, 0, 0];
    const life = Math.max(0, Math.min(1, +WK.life || 0)), L = Array.isArray(WK.socks) ? WK.socks : []; let d = 9;
    for (let i = 0; i < 6; i++) { const k = L[i] && L[i].length >= 3 ? L[i] : [0, 0, 0]; d = Math.min(d, Math.hypot(MR.cx - k[0], MR.my - k[1], 0.48 - k[2])); }
    const c = Math.max(sstep(-0.03, 0.12, 0.04 + 2.4 * life - d), sstep(0.80, 0.98, life)); return [1 - c, 1 - Math.max(0, Math.min(1, WK.gain === undefined ? 1 : +WK.gain || 0)), 0, 0];
  }
    function draw(ctx) {
      if (st.state !== 'ready') return false;
      const { vp, model, cam, core, e, t } = ctx, A = ctx.audio || {}, M = st.meta, an = M.anchors;
      const dt = st.t0 === null ? 1 / 30 : Math.max(1e-3, Math.min(0.1, t - st.t0)); st.t0 = t;
      root.VTHostMasks?.rigStart?.(st, core, ARKIT, OneEuro, t);
      if (!st.fit) {   // the two lenses onto his two (neutral) eyes, fixed: the expression is in the rig, never in the fit
        const N = core.neutral || core.coarse, eye = (a, b) => [(N[a * 3] + N[b * 3]) / 2, (N[a * 3 + 1] + N[b * 3 + 1]) / 2, (N[a * 3 + 2] + N[b * 3 + 2]) / 2];
        const eL = eye(33, 133), eR = eye(263, 362), lL = [an.lensR[0], an.lensR[1], M.lensZ[0]], lR = [an.lensB[0], an.lensB[1], M.lensZ[1]];
        const s = Math.hypot(eR[0] - eL[0], eR[1] - eL[1]) / Math.hypot(lR[0] - lL[0], lR[1] - lL[1]) * (ctx.scale || 1);
        const mid = [(eL[0] + eR[0]) / 2, (eL[1] + eR[1]) / 2, (eL[2] + eR[2]) / 2], lm = [(lL[0] + lR[0]) / 2, (lL[1] + lR[1]) / 2, (lL[2] + lR[2]) / 2];
        st.fit = new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, mid[0] - lm[0] * s, mid[1] - lm[1] * s + (ctx.lift || 0), mid[2] - lm[2] * s + (ctx.push || 0), 1]);
        st.fitS = s;
      }
      // the 52 scores: measured -> one-euro -> response curve (clamped to 1); an override (by ARKit name) poses it by hand
      const ov = root.VTSkinMask.override, w = st.w;
      if (ov) { for (const n of ARKIT) w[n] = Math.max(0, Math.min(1, ov[n] || 0)); }
      else {
        const sc = scores(core, dt);
        for (const n of ARKIT) w[n] = curve(st.f[n](sc[n], dt), CURVE(n));
        st.sc = sc; w.eyeBlinkLeft = sc.eyeBlinkLeft; w.eyeBlinkRight = sc.eyeBlinkRight;
        root.VTHostMasks?.restrain?.(w);
      }
      const lv = ctx.levels || {};
      // Face Moves can amplify a deliberate pose. Its last score cannot
      // resurrect a stale pose after the tracker has lost the mouth.
      if (!ov && (!core.rig || (st.held > .07 && st.stale < .12)))
        w.tongueOut = Math.max(w.tongueOut, Math.min(1, lv.tongue || 0));
      const rest = ov && ov.__rest === 0 ? 0 : (1 - sstep(0.1, 0.6, Math.max(w.mouthSmileLeft, w.mouthSmileRight))) * (1 - 0.5 * w.jawOpen) * (1 - Math.max(w.mouthPucker, w.mouthFunnel));
      { const act = st.act || (st.act = HatterAct()), s0 = ov ? w : Object.assign(st.sa || (st.sa = {}), st.sc); if (!ov && w.tongueOut) s0.tongueOut = w.tongueOut;
        act.step(s0, ov ? null : blinkRaw(core), dt, { rot: ov ? null : turned(core), stale: ov ? 0 : st.stale || 0 }); }
      springs(model, dt, A); const Pz = pose(w, rest), g = (k) => Pz[PI_[k]];
      const act = st.act, q = act.g, lidC = [Math.min(1, act.lid[0]), Math.min(1, act.lid[1])];   // squints cap at 0.42: a smile narrows the eyes, only a blink shuts them
      const WK = root.VTSkinMask.wake && typeof root.VTSkinMask.wake === 'object' ? root.VTSkinMask.wake : null;   // HATTER COUNTDOWN: the countdown's hold on the eyes and the colour (null = the mask as built)
      if (WK && Number.isFinite(WK.lid)) { const k = Math.max(0, Math.min(1, WK.lid)); lidC[0] = Math.max(lidC[0] * (1 - k), k); lidC[1] = Math.max(lidC[1] * (1 - k), k); }
      const gaze = [[g('eyeRx'), g('eyeRy')], [g('eyeLx'), g('eyeLy')]];
      const gz0 = ov ? gaze : root.VTHostMasks?.rigGaze?.(st, core, gaze, lidC, dt) || gaze, gz = [[gz0[0][0] + q('gxR'), gz0[0][1] + q('gyE')], [gz0[1][0] + q('gxL'), gz0[1][1] + q('gyE')]].map((p) => { const l = Math.hypot(p[0], p[1]); return l > 1 ? [p[0] / l, p[1] / l] : p; });
      const c = { tongue: g('tongue') };
      // the lip curtain: closed at rest; a smile / snarl pulls it back off the teeth; the O cuts a round opening in it
      const cov = ov && ov.__rest === 0 ? 0 : 1 - Math.max(sstep(0.15, 0.75, g('show')), sstep(0.05, 0.18, Math.max(g('jawAng'), 0.24 * g('tongue')))), O = g('O'), hw = (an.cornerL[0] - an.cornerR[0]) / 2;
      st.cov = MUZZLE ? 1 : st.cov === undefined ? cov : st.cov + (cov - st.cov) * Math.min(1, dt / 0.06);
      st.ap = O > 0.05 && !MUZZLE ? [an.mouthC[0], an.mouthC[1] + 0.004, hw * (0.12 + 0.14 * O), 0.026 + 0.05 * O * (0.6 + w.jawOpen)] : [0, 0, 0, 0];   // M4: the O is rounder (was 2.4 : 1)
      const rl = Math.hypot(vp[0], vp[4], vp[8]) || 1, ul = Math.hypot(vp[1], vp[5], vp[9]) || 1, fl = Math.hypot(vp[2], vp[6], vp[10]) || 1;
      const right = [vp[0] / rl, vp[4] / rl, vp[8] / rl], up = [vp[1] / ul, vp[5] / ul, vp[9] / ul], fwd = [vp[2] / fl, vp[6] / fl, vp[10] / fl];
      const gain = ctx.gain === undefined ? 1 : ctx.gain, dbgOn = root.VTSkinMask.debug ? 1 : 0;
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      let qy = null; if (tq.ext && tq.q.length < 3) { qy = gl.createQuery(); gl.beginQuery(tq.ext.TIME_ELAPSED_EXT, qy); }
      st.tongue += (c.tongue - st.tongue) * Math.min(1, dt / 0.1);
      const jawM = st.bones.subarray(B.jaw * 16, B.jaw * 16 + 16), fitE = acted(st.fit, q);
      const top = M.bbox.hi[1] + 0.1, bottom = M.bbox.lo[1] - 0.1;
      const revealY = top + (bottom - top) * sstep(0.05, 1.0, e);
      const mp = st.mprog.use().u('uRevealY', revealY).u('uModel', model).u('uViewProj', vp).u('uFit', fitE).u('uCam', cam).u('uRight', right).u('uUp', up).u('uFwd', fwd).u('uGain', gain).u('uJawM', jawM).u('uSleep', sleepOf(WK));
      if (revealY < 0.1) {   // skip the mouth while the sweep is still above the eyes
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);   // (the fit mirrors: the bag's inside is its FRONT-culled side)
      if (!MUZZLE) { mp.u('uKind', 0).u('uC', st.throatC).u('uOff', [0, 0, 0]); gl.bindVertexArray(st.throat.vao); gl.drawElements(gl.TRIANGLES, st.throat.n, gl.UNSIGNED_SHORT, 0); }
      mp.u('uPush', 0.30 * st.fitS / 2.455).u('uOff', [0, 0, 0]);
      gl.disable(gl.CULL_FACE); if (!MUZZLE) { mp.u('uKind', 3).u('uC', st.teethC); gl.bindVertexArray(st.gums.vao); gl.drawElements(gl.TRIANGLES, st.gums.n, gl.UNSIGNED_SHORT, 0); }
      mp.u('uKind', 2).u('uC', st.teethC).u('uTw', [(q('cL') + q('cR')) * 0.5 * 9, 0.004 * (q('upR') + q('upL')) + 0.010 * q('seal') + 0.046 * sstep(0.62, 0.92, q('seal')) + 0.034 * q('rnd'), 0.022 * q('low'), MR.cx + q('mx') * 0.6]).u('uLipY', MR.my - 0.046 * sstep(0.62, 0.92, q('seal')) + 0.017 * (q('upR') + q('upL')) + 0.010 * q('jaw') + 0.03 * q('rnd') + 0.16 * Math.max(0, -(q('cL') + q('cR')) * 0.5)); gl.bindVertexArray(st.teeth.vao); gl.drawElements(gl.TRIANGLES, st.teeth.n, gl.UNSIGNED_SHORT, 0);
      // M5 the tongue: out = the tongue score; the wag and the curl follow mouthLeft / Right; a slow idle when it rests
      const to = st.tongue, wag = Math.max(-0.6, Math.min(0.6, ((w.mouthLeft || 0) - (w.mouthRight || 0)) * 0.9)) + to * 0.12 * Math.sin(t * 3.1) + 0.03 * Math.sin(t * 0.7);
      const idle = 0.05 * Math.sin(t * 0.9), mix5 = (a, b) => a.map((x, i) => x + (b[i] - x) * to);
      if (MUZZLE) { const up = (0.08 + 0.75 * act.tip) * Math.max(0, Math.sin(Math.PI * Math.min(1, q('jaw') * 1.5))), o1 = Math.max(st.tongue, q('ton')), tx = wag * 0.5 + q('tonx') * o1;   // it lies on the jaw's floor, its tip lifts through the half-open sounds (l, th, d), and hangs out over the lip
        tongueMesh(st.tongueV, { root: [MR.cx + q('mx') * 0.5, -0.514 + 0.012 * o1, 0.325 + 0.025 * o1], len: 0.135 + 0.155 * o1, W: 0.062, H: 0.031,
          pitch0: 0.06 + 0.10 * o1, bp: [0, 0.04 - 0.1 * o1, 0.16 * up - 0.62 * o1, 0.42 * up - 0.80 * o1, 0.55 * up - 0.25 * o1], by: [0.1, 0.2, 0.3, 0.4, 0.5].map((k) => k * tx),
          soft: 1, roll: tx * 0.4 + o1 * 0.06 * Math.sin(t * 2.3) }); }
      else tongueMesh(st.tongueV, { root: [st.tongueC[0], an.mouthC[1] - 0.058 + 0.025 * to, 0.15 + 0.06 * to], len: 0.25 + 0.27 * to, W: 0.1, H: 0.042,
        pitch0: 0.04 + 0.36 * to, bp: mix5([0, 0, 0.04, 0.08 + idle, 0.1 + idle], [-0.04, -0.22, -0.28, -0.2, 0.32]), by: [0.1, 0.2, 0.3, 0.4, 0.5].map((k) => k * wag),
        roll: ((w.mouthLeft || 0) - (w.mouthRight || 0)) * 0.5 + to * 0.1 * Math.sin(t * 2.3) });
      gl.bindBuffer(gl.ARRAY_BUFFER, st.tongueB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, st.tongueV);
      gl.disable(gl.CULL_FACE); mp.u('uPush', 0.30 * st.fitS / 2.455 * (1 - sstep(0.2, 0.6, Math.max(st.tongue, q('ton'))))).u('uKind', 1).u('uC', st.tongueC).u('uOff', [0, 0, 0]); gl.bindVertexArray(st.tongueM.vao); gl.drawElements(gl.TRIANGLES, st.tongueM.n, gl.UNSIGNED_SHORT, 0);
      if (MUZZLE && st.mzM) {   // the muzzle: one closed surface, shaped by the acted mouth
        const pd = muzzleShape(st.mzV, st.rimM, st.bones, act, t); gl.bindBuffer(gl.ARRAY_BUFFER, st.mzB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, st.mzV);
        mp.u('uC', st.teethC).u('uOff', [0, 0, 0]).u('uMo', [MR.cx + q('mx'), MR.my, 0, 0]).u('uP0', [pd[0].x, pd[0].y, 0]).u('uR0', [pd[0].rx, pd[0].ry, 1]).u('uP1', [pd[1].x, pd[1].y, 0]).u('uR1', [pd[1].rx, pd[1].ry, 1]);
        gl.bindVertexArray(st.mzM.vao); gl.disable(gl.CULL_FACE); mp.u('uPush', 0.36 * st.fitS / 2.455).u('uKind', 0).u('uC', [MR.cx, MR.my, 0.40]); gl.drawElements(gl.TRIANGLES, (MP + 2) * MR.th * 6, gl.UNSIGNED_SHORT, 0);   // the inside of the mouth
        st.mzPads = st.mzM.n - (MP + 1) * MR.th * 6; st.mzFrom = (MP + 1) * MR.th * 12;   // (it goes on after the face: see below)
      } else if (st.lipM) { lipMesh(st, 1 - st.cov, st.ap || [0, 0, 0, 0]); gl.bindBuffer(gl.ARRAY_BUFFER, st.lipB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, st.lipV);   // M5d the modeled lips
        mp.u('uKind', 4).u('uC', st.teethC); gl.bindVertexArray(st.lipM.vao); gl.drawElements(gl.TRIANGLES, st.lipM.n, gl.UNSIGNED_SHORT, 0); } }
      gl.disable(gl.CULL_FACE);
      G.bindTex(0, st.tex.base); G.bindTex(1, st.tex.orm); G.bindTex(2, st.tex.nrm);
      const P = st.prog.use();
      gl.uniformMatrix4fv(st.uBone || (st.uBone = gl.getUniformLocation(P.p, 'uBone[0]')), false, st.bones);
      P.u('uModel', model).u('uViewProj', vp).u('uFit', fitE).u('uCam', cam).u('uRight', right).u('uUp', up).u('uFwd', fwd)
        .ui('uBase', 0).ui('uOrm', 1).ui('uNrm', 2).u('uGain', gain).u('uRevealY', revealY).u('uTime', t).u('uDebug', dbgOn)
        .u('uBass', A.bass || 0).u('uBeat', A.beat || 0).u('uLevel', A.level || 0).u('uGlowK', ctx.glowK || 9.0)
        .u('uLensR', [an.lensR[0], an.lensR[1], an.lensRad * 0.80, lidC[0]]).u('uLensB', [an.lensB[0], an.lensB[1], an.lensRad * 0.80, lidC[1]])
        .u('uGaze', [gz[0][0], gz[0][1], gz[1][0], gz[1][1]])
        .u('uWk', WK ? [1, Math.max(0, Math.min(1, +WK.life || 0)), Math.max(0, Math.min(1, +WK.spiral || 0)), Math.max(0, Math.min(2, WK.gain === undefined ? 1 : +WK.gain || 0))] : [0, 1, 0, 1])
        .u('uCov', st.cov).u('uAp', st.ap).u('uMzOn', MUZZLE ? 1 : 0)
        .u('uMzE', [MR.cx, MR.cy, MR.aL, MR.bU]).u('uMzF', [MR.aR, MR.bD, 0, 0]).u('uViewM', eyeView(model, cam))
        .u('uEaR', [q('uR'), q('sR'), q('lR'), q('pR')]).u('uEaL', [q('uL'), q('sL'), q('lL'), q('pL')])
        .u('uEbR', [clamp01((q('cR') - 0.03) * 25), q('heart'), q('swirl'), q('wet')]).u('uEbL', [clamp01((q('cL') - 0.03) * 25), q('heart'), q('swirl'), q('wet')]);
      // (dev, comparison sheets only: VTSkinMask.morph = Float32Array(points * 3) of bind-space offsets, e.g. another rig's baked shape; null = the mask as built)
      const mo = root.VTSkinMask.morph || null;
      if (mo !== st.moRef) { st.moRef = mo; const a = st.p0.slice(); if (mo) for (let i = 0, n = a.length / 8; i < n; i++) { a[i * 8] += mo[i * 3]; a[i * 8 + 1] += mo[i * 3 + 1]; a[i * 8 + 2] += mo[i * 3 + 2]; } gl.bindBuffer(gl.ARRAY_BUFFER, st.pvb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a); }
      if (WK) { const sk = st.sockU || (st.sockU = new Float32Array(24)); sk.fill(0); const L = Array.isArray(WK.socks) ? WK.socks : []; for (let i = 0; i < 6 && i < L.length; i++) { const q = L[i]; if (q && q.length >= 3) { sk[i * 4] = +q[0] || 0; sk[i * 4 + 1] = +q[1] || 0; sk[i * 4 + 2] = +q[2] || 0; sk[i * 4 + 3] = Math.max(0, Math.min(3, +q[3] || 0)); } else sk[i * 4 + 1] = 99; } gl.uniform4fv(gl.getUniformLocation(P.p, 'uSock[0]'), sk); }
      // The guest follows the two animated lip bones, including jaw motion.
      // Retain the views once for this rig. Only the mask portrait reads them.
      if(!st.lips)st.lips={at:[an.mouthC[0], MUZZLE ? -0.53 : an.mouthC[1], 0.47],
        upper:st.bones.subarray(B.upLip*16,B.upLip*16+16),lower:st.bones.subarray(B.loLip*16,B.loLip*16+16)};
      root.VTSkinMask.last = { vp: Float32Array.from(vp), model: Float32Array.from(model), fit: Float32Array.from(fitE), lips:st.lips, rim: st.rim, at: t, box: M.bbox };   // HATTER COUNTDOWN: where the mask is (the tubes plug into it)
      gl.bindVertexArray(st.vao); gl.drawElements(gl.TRIANGLES, st.n, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
      if (st.mzPads) {   // M5f the pads over the face: depth-tested (the whiskers stay in front), their rims blended into the skin
        const mq = st.mprog.use().u('uPush', 0).ui('uBase', 0).ui('uNrm', 2); gl.bindVertexArray(st.mzM.vao);
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        mq.u('uKind', 6); gl.drawElements(gl.TRIANGLES, st.mzPads, gl.UNSIGNED_SHORT, st.mzFrom);   // the backing under the pads: fills the cut when they lift
        gl.depthMask(true); mq.u('uKind', 5); gl.drawElements(gl.TRIANGLES, st.mzPads, gl.UNSIGNED_SHORT, st.mzFrom);   // (depth on: the pads' far side never paints over their front)
        gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null); st.mzPads = 0;
      }
      if (qy) { gl.endQuery(tq.ext.TIME_ELAPSED_EXT); tq.q.push(qy); }
      if (tq.ext && tq.q.length) { const q0 = tq.q[0]; if (gl.getQueryParameter(q0, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q0, gl.QUERY_RESULT) / 1e6; tq.samples = (tq.samples || []).concat(ms).slice(-600); tq.avg = tq.avg === null ? ms : tq.avg * 0.95 + ms * 0.05; } gl.deleteQuery(q0); tq.q.shift(); } }
      st.dbg = { lid: lidC.map((x) => +x.toFixed(2)), base: st.blink.map((L) => +L.base.toFixed(2)), top: Object.entries(w).filter(([, v]) => v > 0.25).map(([k, v]) => k + ' ' + v.toFixed(2)).slice(0, 8), tongue: +st.tongue.toFixed(2), feel: act.lead };
      return true;
    }
    const pct = (a, p) => { if (!a || !a.length) return null; const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
    return { draw, scores: (core, dt) => scores(core, dt), state: () => st.state, stats: () => ({ state: st.state, tris: st.n / 3, gpuMs: tq.avg === null ? (tq.ext ? 'pending' : 'no timer ext') : +tq.avg.toFixed(3), gpuP50: pct(tq.samples, 0.5), gpuP95: pct(tq.samples, 0.95), fit: st.fitS, ...st.dbg }) };
  }
  root.VTSkinMask = { create, ARKIT, SHAPES, Act: HatterAct, ACT, FEELS };   // .levels (trigger levels), .override (pose the rig), .debug (bone colours) may be set by the page
})(typeof globalThis !== 'undefined' ? globalThis : self);
