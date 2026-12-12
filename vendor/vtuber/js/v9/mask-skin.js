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
  const NB = 21, B = { head: 0, jaw: 1, goggles: 2, cornerR: 3, cornerL: 4, upLip: 5, loLip: 6, padR: 7, padL: 8, nose: 9, cheekR: 10, cheekL: 11, earR: 12, earL: 13, browR: 14, browL: 15, earTipR: 16, earTipL: 17, dangleR: 18, dangleC: 19, dangleL: 20 };   // M5d: floppy ear tips, swinging brass (the chain loops, the pendant)

  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUV;
  layout(location=3) in vec4 aB; layout(location=4) in vec4 aW; layout(location=5) in vec4 aF;
  uniform mat4 uModel, uViewProj, uFit, uBone[${NB}];
  out vec3 vW, vN, vM, vDbg; out vec2 vUV; out float vLens, vGate, vCur, vD, vLow, vBrow, vTeeth, vIn;
  vec3 hue(float i) { return 0.5 + 0.5 * cos(6.2832 * (i / 7.0 + vec3(0.0, 0.33, 0.67))); }
  void main() {
    mat4 S = uBone[int(aB.x)] * aW.x + uBone[int(aB.y)] * aW.y + uBone[int(aB.z)] * aW.z + uBone[int(aB.w)] * aW.w;
    vec3 p = (S * vec4(aPos, 1.0)).xyz, n = mat3(S) * aNrm;
    vec4 w = uModel * (uFit * vec4(p, 1.0)); vW = w.xyz; vN = mat3(uModel) * mat3(uFit) * n; vM = aPos; vUV = vec2(aUV.x, 1.0 - aUV.y);
    float fl = floor(aF.x * 255.0 + 0.5); vLens = mod(fl, 4.0); vGate = (mod(floor(fl / 8.0), 2.0) > 0.5 || vLens > 0.5 || abs(aB.x - 9.0) < 0.5 || max(max(aB.x, aB.y), max(aB.z, aB.w)) > 17.5) ? 0.0 : 1.0;   // M5e vCur = mod(floor(fl / 32.0), 2.0); vLow = mod(floor(fl / 4.0), 2.0); vD = aF.y; vBrow = mod(floor(fl / 64.0), 2.0); vTeeth = mod(floor(fl / 16.0), 2.0); vIn = aF.z;
    vDbg = mod(floor(fl / 64.0), 2.0) > 0.5 ? vec3(1.0, 0.9, 0.0) : mod(floor(fl / 32.0), 2.0) > 0.5 ? vec3(0.0, 1.0, 1.0) : mod(floor(fl / 8.0), 2.0) > 0.5 ? vec3(1.0) : (aB.x < 0.5 ? vec3(0.12) : hue(aB.x) * (0.4 + 0.6 * aW.x));
    gl_Position = uViewProj * w;
  }`;
  const LIGHT = `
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
  in vec3 vW, vN, vM, vDbg; in float vCur, vD, vLow, vBrow, vTeeth, vIn; uniform float uCov, uMzOn; uniform vec4 uAp, uMz0, uMz1, uMz2, uMz3; in vec2 vUV; in float vLens, vGate; out vec4 o; uniform float uDebug;
  uniform sampler2D uBase, uOrm, uNrm; uniform vec3 uCam, uRight, uUp, uFwd;
  uniform float uGain, uForm, uTime, uBass, uBeat, uLevel, uGlowK, uTopY, uBotY;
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
    if (uMzOn > 0.5 && vM.y < -0.372) { vec2 ag = (vM.xy - uMz3.xy) / uMz3.zw; if (dot(ag, ag) < 1.0 && vM.z > -0.3) discard; }   /* M5g deeper: no inner shards */   // M5e the mouth gap: nothing painted (or Meshy's teeth) in it
    if (uMzOn > 0.5 && vGate > 0.5 && vM.z > 0.12 && vM.y < -0.372) {   // M5e the painted muzzle under the modeled one is cut out
      vec2 a0 = (vM.xy - uMz0.xy) / uMz0.zw, a1 = (vM.xy - uMz1.xy) / uMz1.zw, a2 = (vM.xy - uMz2.xy) / uMz2.zw, a3 = (vM.xy - uMz3.xy) / uMz3.zw;
      if (min(min(dot(a0, a0), dot(a1, a1)), dot(a2, a2)) < 0.5 || dot(a3, a3) < 1.0) discard;   // M5f only the cores: the pads' feathered rims lie over the face
    }
    if (vCur < 0.5 && (vTeeth > 0.5 || vIn > 0.3)) discard;   // M5: the painted mouth under the lips is cut out (vIn = how deep under the lip curtain): modeled teeth + the cavity behind
    if (vCur > 0.5) {
      if (vD < 1.0 - uCov - 0.001) discard;
      vec2 qa = (vM.xy - uAp.xy) / max(uAp.zw, vec2(1e-4)); float ra = dot(qa, qa);
      if (uAp.z > 0.001 && ra < 1.0) discard;
      lipLine = max(1.0 - smoothstep(0.0, 0.14, vD - (1.0 - uCov)), uAp.z > 0.001 ? 1.0 - smoothstep(1.0, 1.18, ra) : 0.0);
      rimO = uAp.z > 0.001 ? smoothstep(1.08, 1.3, ra) * (1.0 - smoothstep(1.6, 2.4, ra)) : 0.0;   // M4: the rolled lip around the O, lit
    }
    vec4 b = texture(uBase, vUV), m = texture(uOrm, vUV);
    vec3 base = b.rgb; float glow = m.r, rough = clamp(m.g, 0.08, 1.0), metal = m.b, cloth = m.a;
    float sat = (max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b))) / max(max(base.r, max(base.g, base.b)), 1e-3);
    if (vBrow > 0.5) {   // the brow pads: deep wine velvet with a darker crush
      float g0 = dot(base, vec3(0.33)); base = vec3(0.10, 0.007, 0.014) * (0.8 + 0.4 * g0);   // M5: near-black wine (was 0.22 crimson: lost on the red lens) cloth = 1.0; metal = 0.0; rough = 0.9; glow = 0.0;
    }
    if (vCur > 0.5) {   // the lip curtain is velvet (the stretched lip texture only gives it a little grain)
      float g0 = dot(texture(uBase, vUV, 2.5).rgb, vec3(0.33)); float mound = smoothstep(0.0, 0.45, vD) * (1.0 - 0.35 * smoothstep(0.75, 1.0, vD));
      base = vec3(0.21, 0.016, 0.032) * (0.55 + 0.6 * mound) * (0.85 + 0.3 * g0); cloth = 1.0; metal = 0.0; rough = 0.8; glow = 0.0;
    }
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
    if (uMzOn > 0.5 && vGate > 0.5 && vM.z > 0.1) { vec2 q = (vM.xy - vec2(uMz3.x, -0.51)) / vec2(0.36, 0.25);   // M5g the whole mouth surround, corners included
      mzZ = (1.0 - smoothstep(0.55, 1.0, dot(q, q))) * smoothstep(-0.345, -0.39, vM.y);
      { vec3 cb = texture(uBase, mzUV(vM.xy)).rgb; cb = mix(cb, cb * cb * vec3(1.55, 0.74, 0.98), 0.9); base = mix(base, cb, mzZ); }   // M5f the cloned velvet, not a flat fill
      { vec2 e0 = (vM.xy - uMz0.xy) / (uMz0.zw * 1.5), e1 = (vM.xy - uMz1.xy) / (uMz1.zw * 1.5); float rg = 1.0 - smoothstep(0.35, 1.0, min(dot(e0, e0), dot(e1, e1)));
        base = mix(base, base * vec3(1.3, 1.9, 1.7), rg * 0.45 * mzZ);
        vec2 f0 = (vM.xy - uMz0.xy - vec2(0.0, -0.012)) / (uMz0.zw * 1.25), f1 = (vM.xy - uMz1.xy - vec2(0.0, -0.012)) / (uMz1.zw * 1.25); float fr = min(dot(f0, f0), dot(f1, f1));
        base *= 1.0 - 0.6 * mzZ * smoothstep(0.55, 0.95, fr) * (1.0 - smoothstep(1.1, 2.2, fr)); }   // M5f a soft contact shadow round the pads: they sit ON the face   // M5f the muzzle's rose, feathered out
      metal *= 1.0 - mzZ; rough = mix(rough, 0.82, mzZ); cloth = mix(cloth, 1.0, mzZ); glow *= 1.0 - mzZ; }
    vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(uCam - vW);
    { vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUV), du2 = dFdy(vUV);
      vec3 dp2p = cross(dp2, N), dp1p = cross(N, dp1), T = dp2p * du1.x + dp1p * du2.x, B = dp2p * du1.y + dp1p * du2.y;
      float im = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-12);
      vec3 tn = mix(texture(uNrm, vUV).xyz, texture(uNrm, mzUV(vM.xy)).xyz, mzZ) * 2.0 - 1.0; tn.y = -tn.y; tn.xy *= 1.15;
      vec3 Nm = normalize(mat3(T * im, B * im, N) * tn); if (!any(isnan(Nm))) N = Nm; }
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
      vec4 L = vLens < 1.5 ? uLensR : uLensB; vec2 gz = vLens < 1.5 ? uGaze.xy : uGaze.zw;
      vec2 d = vM.xy - L.xy; float r = length(d) / L.z;
      vec3 hue = vLens < 1.5 ? vec3(1.6, 0.08, 0.05) : vec3(0.10, 0.45, 1.7);
      float glass = 1.0 - smoothstep(0.92, 1.0, r);
      vec2 pc = L.xy + gz * L.z * 0.42; float rc = length(vM.xy - pc) / L.z;
      // a PUPIL he can see track: a dark core with a hot iris ring round it, riding his gaze
      float core = exp(-pow((rc - 0.30) / 0.07, 2.0)) * 2.2 + exp(-pow((rc - 0.52) / 0.04, 2.0)) * 0.6 + exp(-rc * rc * 3.0) * 0.25;
      float pupil = (1.0 - smoothstep(0.17, 0.23, rc)) * glass;
      float open = 1.0 - L.w;
      col += base * glow * uGlowK * open * (1.0 + 0.4 * uBass + 0.5 * uBeat);
      col += hue * glass * core * 2.2 * open * (0.85 + 0.3 * uLevel);
      col = mix(col, hue * 0.02, pupil * open * 0.93);
      if (uWk.z > 0.001) {   // HATTER COUNTDOWN: at the zero the eyes open on a hypnotic spiral (a log spiral, the two lenses turning opposite ways)
        float rr = max(length(d) / L.z, 0.015), an = atan(d.y, d.x), dir = vLens < 1.5 ? 1.0 : -1.0;
        float arm = sin(an * 2.0 * dir - log(rr) * 6.5 + uTime * 8.0), sp = smoothstep(-0.25, 0.45, arm);
        vec3 sc = hue * (0.06 + 2.8 * sp) * (0.75 + 0.5 * smoothstep(1.0, 0.2, rr)) + vec3(2.0, 1.7, 1.5) * exp(-rr * rr * 60.0) * 1.6;
        col = mix(col, sc, uWk.z * glass * open);
      }
      // the lid: from the top of the glass down to (1 - 2 closed) of its radius
      float edge = 1.0 - 2.0 * L.w, yy = d.y / L.z;
      float lid = glass * smoothstep(edge - 0.04, edge + 0.04, yy) * step(0.02, L.w);
      vec3 velvet = vec3(0.30, 0.025, 0.035);
      float ll = 0.35 + 0.65 * clamp(dot(N, Lk), 0.0, 1.0);
      vec3 lidc = velvet * ll * (0.9 + 0.5 * yy) + vec3(1.0, 0.75, 0.4) * exp(-pow((yy - edge) / 0.035, 2.0)) * 0.8 * step(0.02, L.w);   // a brass rim on the lid's edge
      col = mix(col, lidc, lid);
    } else {
      col += base * glow * uGlowK * 0.5;
    }
    if (vBrow > 0.5) { float fr = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 1.1); col = col * 0.6 + vec3(1.0, 0.72, 0.36) * fr * 2.1; }   // M4: a brass piping edge so a brow pad reads over the red lens too
    col *= 1.0 + 0.6 * rimO;
    col = mix(col, vec3(0.018, 0.0015, 0.003), lipLine * 0.92 * (1.0 - mzZ));   // the lips meet: a dark, soft line
    col = mix(col, vec3(0.16, 0.02, 0.03), max(smoothstep(0.05, 0.5, vTeeth), smoothstep(0.1, 0.3, vIn)) * (1.0 - vCur) * (1.0 - mzZ));   // M5: round the cut, the inside of the lip
    if (vCur < 0.5 && uAp.z > 0.001) {   // inside the O: whatever is behind the curtain (teeth, gums) is the dark of the throat
      vec2 qo = (vM.xy - uAp.xy) / uAp.zw; float ro = dot(qo, qo);
      col = mix(col, vec3(0.12, 0.018, 0.026) * (0.5 + 0.5 * ro), (1.0 - smoothstep(0.85, 1.15, ro)) * step(-0.62, vM.y) * step(vM.y, -0.36));
    }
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
    float edge = mix(uTopY + 0.1, uBotY - 0.1, uForm), seen = smoothstep(edge - 0.03, edge + 0.03, vM.y), lt = exp(-pow((vM.y - edge) / 0.035, 2.0));
    if (seen < 0.01 && lt < 0.02) discard;
    o = vec4((col * seen + vec3(1.6, 0.25, 0.1) * lt * 2.0) * uGain, 1.0);
    if (uDebug > 0.5) o = vec4(vDbg * (0.35 + 0.65 * max(dot(N, Lk), 0.0)) * seen, 1.0);
  }`;
  // ---- the mouth: a throat (the inside of a bag, seen through the opening) and a tongue on the jaw
  const MVS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aLow;
  uniform mat4 uModel, uViewProj, uFit, uJawM; uniform vec3 uOff; uniform float uKind;
  out vec3 vW, vN, vM; out float vLow;
  void main() { vec3 p = mix(aPos, (uJawM * vec4(aPos, 1.0)).xyz, uKind > 3.5 ? 0.0 : aLow) + uOff; vec4 w = uModel * (uFit * vec4(p, 1.0)); vW = w.xyz; vN = mat3(uModel) * mat3(uFit) * aNrm; vM = aPos; vLow = aLow; gl_Position = uViewProj * w; }`;
  const MFS = `#version 300 es
  precision highp float;
  in vec3 vW, vN, vM; in float vLow; out vec4 o; uniform vec3 uCam, uRight, uUp, uFwd, uC; uniform float uGain, uKind, uDepth; uniform vec3 uP0, uR0, uP1, uR1, uP2, uR2, uB0, uB1, uBR; uniform sampler2D uBase, uNrm; float al = 1.0;
  ` + LIGHT + `
  void main() {
    vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(uCam - vW);
    if (uKind > 0.5 && dot(N, V) < 0.0) N = -N;   // M5: the tongue and the teeth are closed shapes: light the side we see
    vec3 Lk = normalize(-uRight * 0.65 + uUp * 0.62 - uFwd * 0.75);
    vec3 col;
    float nv = max(dot(N, V), 0.0);
    if (uKind < 0.5) {   // M5d the mouth bag: wine-red by the lips, darker going back (never black), the roof's ridges, a soft occlusion
      float deep = smoothstep(uC.z + 0.22, uC.z - 0.16, vM.z), roof = smoothstep(uC.y - 0.01, uC.y + 0.09, vM.y);
      vec3 base = mix(vec3(0.32, 0.04, 0.055), vec3(0.075, 0.016, 0.02), deep);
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
      vec3 wine = vec3(0.24, 0.026, 0.026), base = wine; float edge = 1.0, dots = 0.0, ao = 0.0, top = 0.0, rim = 0.0;
      if (uKind > 5.5) al = 1.0 - smoothstep(0.62, 1.0, min(length(((vM - uB0) / uBR).xy), length(((vM - uB1) / uBR).xy)));   // M5f the backing too melts into the skin
      if (uKind < 5.5) {
        vec3 q0 = (vM - uP0) / uR0, q1 = (vM - uP1) / uR1; float r0 = length(q0.xy), r1 = length(q1.xy);
        vec3 q = r0 < r1 ? q0 : q1; float sx = r0 < r1 ? -1.0 : 1.0, rr = min(r0, r1);
        float rc = length(((vM - uP2) / uR2).xy);
        edge = smoothstep(0.3, 1.0, rr);
        al = 1.0 - smoothstep(0.72, 1.0, min(rr, rc));   // M5f the pads are drawn OVER the face: their rim fades into its own skin, no outline
        if (rc < rr) { edge = 1.0; dots = -1.0; }   // (the chin: plain velvet, no whiskers)

        vec2 D[6] = vec2[6](vec2(0.32, 0.10), vec2(0.58, -0.02), vec2(0.30, -0.22), vec2(0.56, -0.32), vec2(0.78, -0.12), vec2(0.12, -0.05));
        if (dots > -0.5) for (int k = 0; k < 6; k++) { vec2 d = q.xy - vec2(D[k].x * sx, D[k].y); dots = max(dots, 1.0 - smoothstep(0.05, 0.095, length(d))); }
        dots = max(dots, 0.0) * smoothstep(0.0, 0.3, q.z);
        if (rr < rc) {   // M5h dials: a crease between and under the pads, a satin top, a catch-light on the upper rim
          float inner = -q.x * sx; ao = smoothstep(0.35, 0.95, max(inner, -q.y * 1.1)) * 0.5;
          top = smoothstep(-0.1, 0.6, q.y) * (1.0 - smoothstep(0.85, 1.0, rr));
          rim = smoothstep(0.7, 0.9, rr) * (1.0 - smoothstep(0.93, 1.0, rr)) * smoothstep(0.25, 0.7, q.y / max(rr, 1e-3)); }
        N = normalize(mix(N, V, smoothstep(0.82, 1.0, rr) * 0.4));   // only the rim lies down into the face: the pads keep their round form
      }
      { vec2 cu = mzUV(vM.xy); vec3 cb = texture(uBase, cu).rgb; base = mix(cb, cb * cb * vec3(1.55, 0.74, 0.98), 0.9);
        base = mix(base, base * vec3(1.5, 2.0, 1.9), (1.0 - edge) * 0.6);   // the warm rose of the muzzle, from the middle of the pads
        vec3 tn = texture(uNrm, cu).xyz * 2.0 - 1.0; N = normalize(N + (uRight * tn.x - uUp * tn.y) * 0.85); }
      vec3 Lr = normalize(-uRight * 0.85 + uUp * 0.30 + uFwd * 0.95), Lc = normalize(uRight * 0.9 + uUp * 0.2 + uFwd * 0.85), Lf = normalize(uRight * 0.75 - uFwd * 0.65 - uUp * 0.05), Lt = normalize(uUp * 0.9 - uFwd * 0.25);
      float nv2 = max(dot(N, V), 1e-3);   // the face's own lights and cloth: matte velvet, the same as the skin round it
      col = lobe(N, V, Lk, vec3(1.0, 0.88, 0.80) * 2.5, base, 0.82, 0.0, 1.0, 0.45) + lobe(N, V, Lr, vec3(1.0, 0.10, 0.14) * 5.0, base, 0.82, 0.0, 1.0, 0.45)
          + lobe(N, V, Lc, vec3(0.75, 0.82, 0.92) * 2.2, base, 0.82, 0.0, 1.0, 0.45) + lobe(N, V, Lf, vec3(0.95, 0.75, 0.62) * 0.55, base, 0.82, 0.0, 1.0, 0.45)
          + lobe(N, V, Lt, vec3(1.0, 0.90, 0.80) * 0.9, base, 0.82, 0.0, 1.0, 0.45);
      col += base * vec3(0.045, 0.028, 0.024) + base * vec3(1.0, 0.22, 0.34) * pow(1.0 - nv2, 3.0) * 0.9;
      col *= 1.0 + 0.15 * top;   // +15 % value on the tops
      col += base * vec3(1.0, 0.4, 0.38) * pow(max(dot(N, normalize(Lt + V)), 0.0), 6.0) * 0.55 * top;   // satin velvet sheen, still crimson
      col += vec3(1.0, 0.42, 0.38) * 0.035 * rim;   // faint catch-light along the upper edge
      col *= 1.0 - ao;
      col *= mix(0.8, 1.0, smoothstep(0.0, 0.45, vLow));
      col = mix(col, col * 0.12, dots);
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
      vec3 base = vec3(0.62, 0.56, 0.44);
      float root = vLow > 0.5 ? smoothstep(uC.y - 0.006, uC.y - 0.05, vM.y) : smoothstep(uC.y + 0.006, uC.y + 0.06, vM.y);
      col = base * (0.18 + 0.7 * clamp(dot(N, Lk) * 0.6 + 0.4, 0.0, 1.0)) * mix(0.55, 1.0, nv) + vec3(1.0, 0.9, 0.78) * pow(max(dot(N, normalize(Lk + V)), 0.0), 50.0) * 0.5;
      col *= mix(vec3(1.0), vec3(1.0, 0.86, 0.66), root);   // ivory, yellower to the root
      col = mix(col, vec3(0.30, 0.05, 0.05), smoothstep(0.55, 1.0, root) * 0.55);   // a soft occlusion at the gum line
      col += vec3(0.10, 0.08, 0.06) * (1.0 - root) * pow(1.0 - nv, 2.0);   // a little light through the tips
      col *= 0.6 + 0.4 * smoothstep(uC.z - 0.10, uC.z, vM.z);   // the back teeth sit deeper
    }
    o = vec4(col * uGain, al);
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
      const tip = Math.sqrt(Math.max(0, 1 - Math.pow(s, 7))), w = W * (0.78 + 0.22 * Math.sin(Math.PI * Math.min(1, s * 1.4))) * Math.max(tip, 0.02), h = H * (1 - 0.45 * s) * Math.max(tip, 0.02);
      for (let i = 0; i < TR; i++) {
        const a = i / TR * 2 * Math.PI, cu = Math.cos(a), sv = Math.sin(a);
        const yy = sv > 0 ? sv * (1 - 0.55 * Math.exp(-Math.pow(cu / 0.3, 2))) : sv * 0.7;   // a groove down its middle on top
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

  function create(G, { base = 'mask/v9/', name = 'hatter' } = {}) {
    const gl = G.gl;
    const st = { state: 'loading', meta: null, prog: null, mprog: null, vao: null, n: 0, tex: {}, fit: null, t0: null, bones: new Float32Array(16 * NB),
      blink: [{ base: 0.35, c: 0 }, { base: 0.35, c: 0 }], ear: { L: [0, 0], R: [0, 0], vL: [0, 0], vR: [0, 0], prevF: null, tL: [0, 0], tR: [0, 0], tvL: [0, 0], tvR: [0, 0], dg: [[0, 0], [0, 0], [0, 0]], dv: [[0, 0], [0, 0], [0, 0]], pw: [0, 0] }, dbg: {}, tongue: 0, held: 0,
      f: {}, c: {} };
    for (const n of ARKIT) st.f[n] = OneEuro(/^brow/.test(n) ? 3.0 : 2.0, n === 'jawOpen' ? 4.0 : 2.5);
    st.w = {}; st.P = new Float32Array(PRM.length);
    const tq = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), q: [], avg: null };
    const url = (f) => base + f;
    const img = (f) => fetch(url(f)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(f + ' ' + r.status)))).then((bl) => createImageBitmap(bl, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    fetch(url(`hostmask-${name}-rig.json`)).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no rig json'))))
      .then((meta) => Promise.all([meta, fetch(url(`hostmask-${name}-rig.bin`)).then((r) => r.arrayBuffer()), img(meta.textures.base), img(meta.textures.orm), img(meta.textures.nrm)]))
      .then(([meta, bin, iB, iO, iN]) => { setup(meta, bin, iB, iO, iN); st.state = 'ready'; })
      .catch((e) => { st.state = 'failed: ' + String(e && e.message || e); });

    function setup(meta, bin, iB, iO, iN) {
      st.meta = meta; const nV = meta.points;
      st.prog = G.program(VS, FS); st.mprog = G.program(MVS, MFS);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      let off = 0;
      const vb = (bytes, setupFn) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bin, off, bytes), gl.STATIC_DRAW); setupFn(); off += bytes; };
      st.p0 = new Float32Array(bin, 0, nV * 8).slice(); st.pvb = null;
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
      const mvao = (m) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
        const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.ix, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao: a, n: m.ix.length }; };
      st.throat = mvao(th); st.tongueM = mvao(to); st.throatC = throatC; st.tongueC = tongueC;
      st.tongueB = gl.getParameter(gl.ARRAY_BUFFER_BINDING); st.tongueV = to.v;   // (mvao leaves its vertex buffer bound)
      // M5d the modeled lips: the lip curtain's cut edge per column (rest verts by their depth vD, slit to rim), skinned on the CPU each frame
      { const BU = new Uint8Array(bin, nV * 32, nV * 4), WU = new Uint8Array(bin, nV * 36, nV * 4), FU = new Uint8Array(bin, nV * 40, nV * 4), p0 = st.p0;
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
      st.bite = mc[1] - 0.008; st.teeth = mvao(teethRows(mc, hw, st.bite)); st.gums = mvao(gumRows(mc, st.bite)); st.teethC = [mc[0], st.bite, 0.452];
      if (MUZZLE) {   // M5e the authored hare muzzle replaces the painted mouth; the teeth are a bunny's
        st.us = unitSphere(); const nU = st.us.v.length / 3, ix = [];
        for (let q = 0; q < 5; q++) st.us.ix.forEach((k) => ix.push(k + q * nU));   // M5f pads, chin + the two backings
        const mzm = { v: new Float32Array(nU * 5 * 7), ix: new Uint16Array(ix) }; st.mzM = mvao(mzm); st.mzB = gl.getParameter(gl.ARRAY_BUFFER_BINDING); st.mzV = mzm.v;
        st.mzTop = -0.482; st.teeth = mvao(bunnyTeeth(mc[0], st.mzTop, 0.505)); st.bite = st.mzTop - 0.05; st.teethC = [mc[0], st.bite, 0.505]; }
    }

    /** tracker -> the 52 scores; puff / sneer / tongue (always 0 on his phone) are measured on his points and fill in only a 0 */
    function scores(core, dt) {
      const bs = core.bs || [], co = core.coarse, N = core.neutral || core.coarse, out = {};
      // by NAME when the tracker gave its names (the phone app / MediaPipe lists may differ in order), else MediaPipe's own order
      const nm = core.bsNames && core.bsNames.length ? core.bsNames : null;
      if (nm && (st.nmLen !== nm.length || st.nm0 !== nm[0])) { st.idx = ARKIT.map((n) => nm.indexOf(n)); st.nmLen = nm.length; st.nm0 = nm[0]; }
      for (let i = 1; i < ARKIT.length; i++) { const j = nm ? st.idx[i] : i; out[ARKIT[i]] = j >= 0 ? +bs[j] || 0 : 0; }
      const y = (j) => co[j * 3 + 1], x = (j) => co[j * 3], ny = (j) => N[j * 3 + 1], nx = (j) => N[j * 3];
      const gap = (y(13) - y(14)) - (ny(13) - ny(14)), lipsShut = 1 - sstep(0.03, 0.08, gap);
      const wid = (x(454) - x(234)) - (nx(454) - nx(234));
      const wingL = (y(327) - y(0)) - (ny(327) - ny(0)), wingR = (y(98) - y(0)) - (ny(98) - ny(0));
      // M5 tongueOut from his points: the lips apart with the jaw barely open (the tongue holds them apart) AND the lower lip rolled out over it.
      // Measured on take 2 (12-11): the tongue's onset = gap 0.2-0.45 at jawOpen <= 0.1-0.4, lip 17 forward of 14 by 0.01 over his neutral;
      // the phone then LOSES his face for ~1.5 s (a tongue out breaks its face model), so a tongue rising when the face is lost is held out.
      const z = (j) => co[j * 3 + 2], nz = (j) => N[j * 3 + 2], fresh = core.bsN === undefined || core.bsN !== st.bsN; st.bsN = core.bsN;
      const evert = (z(17) - z(14)) - (nz(17) - nz(14));
      const raw = sstep(0.12, 0.22, gap - 0.45 * out.jawOpen) * sstep(0.004, 0.010, evert);
      if (fresh) { st.lost = 0; st.tqRecent = Math.max(raw, (st.tqRecent || 0) - dt * 2); st.tqLatch = 0; }
      else { st.lost = (st.lost || 0) + dt; if (st.lost > 0.12 && !st.tqLatch) st.tqLatch = (st.tqRecent || 0) > 0.3 ? 1 : -1; }
      st.held = raw > 0.5 ? st.held + dt : Math.max(0, st.held - dt * 2);
      let tongue = raw * sstep(0.06, 0.18, st.held);
      if (st.tqLatch === 1) tongue = st.lost < 6 ? 1 : 0;
      if (out.cheekPuff < 0.02) out.cheekPuff = sstep(0.015, 0.06, wid) * lipsShut;
      if (out.noseSneerLeft < 0.02) out.noseSneerLeft = sstep(0.012, 0.045, -wingL);
      if (out.noseSneerRight < 0.02) out.noseSneerRight = sstep(0.012, 0.045, -wingR);
      if (out.tongueOut < 0.02) out.tongueOut = tongue;
      // blink: HIS rolling baseline (his eyeBlink sits high while he talks) re-maps the two blink scores
      const lid = lids([out.eyeBlinkRight, out.eyeBlinkLeft], [out.eyeSquintRight, out.eyeSquintLeft], dt); out.eyeBlinkRight = lid[0]; out.eyeBlinkLeft = lid[1];
      return out;
    }
    /** the 52 weights -> pose parameters (clamped) -> bone matrices */
    function pose(w, rest) {
      const P = st.P; P.fill(0);
      for (const n in SHAPE_V) { const k = w[n] || 0; if (k > 0.001) { const v = SHAPE_V[n]; for (let i = 0; i < v.length; i++) P[i] += v[i] * k; } }
      for (const k in REST) P[PI_[k]] += REST[k] * rest;
      for (let i = 0; i < PRM.length; i++) P[i] = Math.max(PRM[i][1], Math.min(PRM[i][2], P[i]));
      const g = (k) => P[PI_[k]], A = st.meta.anchors, M = st.bones, set = (b, m) => M.set(m, b * 16);
      const jaw = mul(T(g('jawX'), g('jawY'), g('jawZ')), rotAbout(A.jawPivot, 'x', MUZZLE ? (st.jawO = Math.min(0.15, Math.max(0.33 * g('jawAng'), 0.1 * g('tongue')))) : Math.max(g('jawAng'), 0.24 * g('tongue'))));   // M5e a small cute mouth: the jaw opens modestly   // M5: the mouth always opens enough for the tongue
      set(B.head, I4()); set(B.jaw, jaw);
      const gc = [(A.lensR[0] + A.lensB[0]) / 2, (A.lensR[1] + A.lensB[1]) / 2, 0.45];
      set(B.goggles, mul(T(0, g('gogY'), g('gogZ')), rotAbout(gc, 'z', g('gogRoll'))));
      set(B.cornerR, T(g('cRx'), g('cRy'), g('cRz'))); set(B.cornerL, T(g('cLx'), g('cLy'), g('cLz')));
      set(B.upLip, T(g('upX'), g('upY'), g('upZ'))); set(B.loLip, mul(jaw, T(g('loX'), g('loY'), g('loZ'))));
      set(B.padR, T(Math.max(-0.07, Math.min(0.07, g('pRx') + g('kRx'))), Math.min(0.032, g('pRy') + g('kRy')), Math.min(0.06, g('pRz') + g('kRz')))); set(B.padL, T(Math.max(-0.07, Math.min(0.07, g('pLx') + g('kLx'))), Math.min(0.032, g('pLy') + g('kLy')), Math.min(0.06, g('pLz') + g('kLz'))));   // whisker pad = cheek (one smooth field, the whiskers ride it whole)
      set(B.nose, T(0, g('noseY'), 0)); 
      set(B.cheekR, T(Math.max(-0.05, Math.min(0.05, g('kRx'))), Math.min(0.04, g('kRy')), Math.min(0.035, g('kRz')))); set(B.cheekL, T(Math.max(-0.05, Math.min(0.05, g('kLx'))), Math.min(0.04, g('kLy')), Math.min(0.035, g('kLz'))));   // M5: capped (the cheeks tore at the hardware seam)
      const gog = M.subarray(B.goggles * 16, B.goggles * 16 + 16).slice(), bc = st.meta.browC || { R: [A.lensR[0], 0, 0.4], L: [A.lensB[0], 0, 0.4] };
      set(B.browR, mul(gog, mul(T(0, g('bRy'), 0), rotAbout(bc.R, 'z', g('bRr')))));
      set(B.browL, mul(gog, mul(T(0, g('bLy'), 0), rotAbout(bc.L, 'z', g('bLr')))));
      // the ears follow the brows: perk up and in on brows-up, fold back flat on brows-down
      const bu = Math.max(0, (g('bRy') + g('bLy')) / 0.084), bd = Math.max(0, -(g('bRy') + g('bLy')) / 0.064);
      const ez = -0.10 * bu + 0.28 * bd, ex = 0.12 * bu - 0.5 * bd;
      const er = st.meta.earRoot;
      set(B.earR, mul(rotAbout(er[0], 'z', st.ear.R[0] + ez), rotAbout(er[0], 'x', st.ear.R[1] + ex)));
      set(B.earL, mul(rotAbout(er[1], 'z', st.ear.L[0] - ez), rotAbout(er[1], 'x', st.ear.L[1] + ex)));
      // M5d the ear tips: their own looser spring on top of the ear (lag, overshoot, settle); hardware on them moves as one piece
      const tp = st.meta.earTip || er, dp = st.meta.danglePivot;
      // M5d the hanging brass swings on the jaw (each piece weighted by how far it hangs: the top links barely move, the pendant most)
      if (dp) [B.dangleR, B.dangleC, B.dangleL].forEach((b, q) => set(b, mul(M.subarray(B.jaw * 16, B.jaw * 16 + 16), mul(rotAbout(dp[q], 'z', st.ear.dg[q][0]), rotAbout(dp[q], 'x', st.ear.dg[q][1])))));
      set(B.earTipR, mul(M.subarray(B.earR * 16, B.earR * 16 + 16), mul(rotAbout(tp[0], 'z', st.ear.tR[0]), rotAbout(tp[0], 'x', st.ear.tR[1]))));
      set(B.earTipL, mul(M.subarray(B.earL * 16, B.earL * 16 + 16), mul(rotAbout(tp[1], 'z', st.ear.tL[0]), rotAbout(tp[1], 'x', st.ear.tL[1]))));
      return P;
    }
    /** blink per eye with HIS rolling baseline */
    function lids(bl, sq, dt) {
      const out = [];
      for (let e = 0; e < 2; e++) {
        const L = st.blink[e], b = bl[e] || 0, s = sq[e] || 0;
        L.base += (b - L.base) * (b < L.base ? Math.min(1, dt / 0.8) : Math.min(1, dt / 5.0));
        const lo = Math.min(0.86, L.base + 0.13), hi = Math.min(0.97, L.base + 0.30);
        const c = Math.max(sstep(lo, hi, b), 0.38 * sstep(0.25, 0.75, s - 0.15));
        L.c += (c - L.c) * (c > L.c ? Math.min(1, dt / 0.03) : Math.min(1, dt / 0.07));
        out.push(L.c);
      }
      return out;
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

    function draw(ctx) {
      if (st.state !== 'ready') return false;
      const { vp, model, cam, core, e, t } = ctx, A = ctx.audio || {}, M = st.meta, an = M.anchors;
      const dt = st.t0 === null ? 1 / 30 : Math.max(1e-3, Math.min(0.1, t - st.t0)); st.t0 = t;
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
      else { const sc = scores(core, dt); for (const n of ARKIT) w[n] = curve(st.f[n](sc[n], dt), CURVE(n)); w.eyeBlinkLeft = sc.eyeBlinkLeft; w.eyeBlinkRight = sc.eyeBlinkRight; }
      const lv = ctx.levels || {};
      if (!ov) w.tongueOut = Math.max(w.tongueOut, Math.min(1, lv.tongue || 0));
      const rest = ov && ov.__rest === 0 ? 0 : (1 - sstep(0.1, 0.6, Math.max(w.mouthSmileLeft, w.mouthSmileRight))) * (1 - 0.5 * w.jawOpen) * (1 - Math.max(w.mouthPucker, w.mouthFunnel));
      springs(model, dt, A); const Pz = pose(w, rest), g = (k) => Pz[PI_[k]];
      const lidC = [Math.min(1, g('lidR') + g('sqR')), Math.min(1, g('lidL') + g('sqL'))];   // squints cap at 0.42: a smile narrows the eyes, only a blink shuts them
      const WK = root.VTSkinMask.wake && typeof root.VTSkinMask.wake === 'object' ? root.VTSkinMask.wake : null;   // HATTER COUNTDOWN: the countdown's hold on the eyes and the colour (null = the mask as built)
      if (WK && Number.isFinite(WK.lid)) { const k = Math.max(0, Math.min(1, WK.lid)); lidC[0] = Math.max(lidC[0] * (1 - k), k); lidC[1] = Math.max(lidC[1] * (1 - k), k); }
      // the eyes: the phone's eyeLook scores (in the pose) refined by his iris points, so he SEES them track
      const live = core.eyes.map((E) => (E.live || [0, 0]).map((v) => Math.max(-1, Math.min(1, v / 0.45))));
      const gz = [[g('eyeRx'), g('eyeRy')], [g('eyeLx'), g('eyeLy')]].map((v, e) => ov ? v : [0.5 * v[0] + 0.5 * live[e][0], 0.5 * v[1] + 0.5 * live[e][1]]);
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
      const jawM = st.bones.subarray(B.jaw * 16, B.jaw * 16 + 16);
      const mzCut = (x, c) => c ? [x + 0.55 * (c[0] - x), -0.445 + 0.55 * (c[1] + 0.445), 0.105, 0.07] : [x, -0.445, 0.105, 0.07];   // M5f the face's core cut follows the pads half-way (the face skin follows the rest)
      const mp = st.mprog.use().u('uModel', model).u('uViewProj', vp).u('uFit', st.fit).u('uCam', cam).u('uRight', right).u('uUp', up).u('uFwd', fwd).u('uGain', gain).u('uJawM', jawM);
      if (e > 0.97) {   // the mouth only once the reveal has passed it
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);   // (the fit mirrors: the bag's inside is its FRONT-culled side)
      mp.u('uKind', 0).u('uC', st.throatC).u('uOff', [0, 0, 0]); gl.bindVertexArray(st.throat.vao); gl.drawElements(gl.TRIANGLES, st.throat.n, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.CULL_FACE); if (!MUZZLE) { mp.u('uKind', 3).u('uC', st.teethC); gl.bindVertexArray(st.gums.vao); gl.drawElements(gl.TRIANGLES, st.gums.n, gl.UNSIGNED_SHORT, 0); }
      mp.u('uKind', 2).u('uC', st.teethC); gl.bindVertexArray(st.teeth.vao); gl.drawElements(gl.TRIANGLES, st.teeth.n, gl.UNSIGNED_SHORT, 0);
      // M5 the tongue: out = the tongue score; the wag and the curl follow mouthLeft / Right; a slow idle when it rests
      const to = st.tongue, wag = Math.max(-0.6, Math.min(0.6, ((w.mouthLeft || 0) - (w.mouthRight || 0)) * 0.9)) + to * 0.12 * Math.sin(t * 3.1) + 0.03 * Math.sin(t * 0.7);
      const idle = 0.05 * Math.sin(t * 0.9), mix5 = (a, b) => a.map((x, i) => x + (b[i] - x) * to);
      if (MUZZLE) tongueMesh(st.tongueV, { root: [st.tongueC[0], -0.528 - 0.012 * to, 0.395 + 0.05 * to], len: 0.03 + 0.072 * to, W: 0.072, H: 0.026,   // M5e a round pink blep
        pitch0: -0.1 - 0.42 * to, bp: [0, 0, -0.04, -0.08, -0.1].map((k) => k * to), by: [0.1, 0.2, 0.3, 0.4, 0.5].map((k) => k * wag * 0.5),
        roll: ((w.mouthLeft || 0) - (w.mouthRight || 0)) * 0.3 + to * 0.06 * Math.sin(t * 2.3) });
      else tongueMesh(st.tongueV, { root: [st.tongueC[0], an.mouthC[1] - 0.058 + 0.025 * to, 0.15 + 0.06 * to], len: 0.25 + 0.27 * to, W: 0.1, H: 0.042,
        pitch0: 0.04 + 0.36 * to, bp: mix5([0, 0, 0.04, 0.08 + idle, 0.1 + idle], [-0.04, -0.22, -0.28, -0.2, 0.32]), by: [0.1, 0.2, 0.3, 0.4, 0.5].map((k) => k * wag),
        roll: ((w.mouthLeft || 0) - (w.mouthRight || 0)) * 0.5 + to * 0.1 * Math.sin(t * 2.3) });
      gl.bindBuffer(gl.ARRAY_BUFFER, st.tongueB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, st.tongueV);
      gl.disable(gl.CULL_FACE); mp.u('uKind', 1).u('uC', st.tongueC).u('uOff', [0, 0, 0]); gl.bindVertexArray(st.tongueM.vao); gl.drawElements(gl.TRIANGLES, st.tongueM.n, gl.UNSIGNED_SHORT, 0);
      if (MUZZLE && st.mzM) {   // M5e the pads follow the corners/pads (smile lifts them, a puff fills them), the chin rides the lower lip
        const tr = (b) => [st.bones[b * 16 + 12], st.bones[b * 16 + 13], st.bones[b * 16 + 14]], cR = tr(B.cornerR), cL = tr(B.cornerL), pR = tr(B.padR), pL = tr(B.padL);
        const cx = an.mouthC[0], pf = 1 + 0.22 * Math.min(1, w.cheekPuff || 0), lo = st.bones.subarray(B.loLip * 16, B.loLip * 16 + 16), C0 = [cx, -0.585, 0.42];
        const ch = [lo[0] * C0[0] + lo[4] * C0[1] + lo[8] * C0[2] + lo[12], lo[1] * C0[0] + lo[5] * C0[1] + lo[9] * C0[2] + lo[13], lo[2] * C0[0] + lo[6] * C0[1] + lo[10] * C0[2] + lo[14]];
        const occP = (n) => Math.min(1, Math.max(0, n[2] * 1.5 + 0.1)) * (1 - 0.45 * Math.max(0, -n[1] - 0.3)), occC = (n) => Math.min(1, Math.max(0, n[2] * 1.5 + 0.1)) * (1 - 0.7 * Math.max(0, n[1]));
        const PR = [0.118 * pf, 0.08 * pf, 0.07 * pf], c0 = [cx - 0.09 + 0.2 * (cR[0] + pR[0]), -0.445 + 0.4 * (cR[1] + pR[1]), 0.50 + 0.3 * (cR[2] + pR[2])], c1 = [cx + 0.09 + 0.2 * (cL[0] + pL[0]), -0.445 + 0.4 * (cL[1] + pL[1]), 0.50 + 0.3 * (cL[2] + pL[2])];   // M5g M5e's plush size back
        const BR = [0.125, 0.088, 0.055], flat = () => 1;   // M5f smile lifts and widens the pads; the backing stays where they rest so the cut never shows
        muzzleMesh(st.mzV, st.us.v, [{ c: c0, r: PR, occ: occP }, { c: c1, r: PR, occ: occP }, { c: ch, r: [0.105, 0.065, 0.062], occ: occC },
          { c: [cx - 0.09, -0.445, 0.49], r: BR, occ: flat }, { c: [cx + 0.09, -0.445, 0.49], r: BR, occ: flat }]);
        gl.bindBuffer(gl.ARRAY_BUFFER, st.mzB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, st.mzV);
        const np = st.us.ix.length;
        mp.u('uC', st.teethC).u('uOff', [0, 0, 0]).u('uP0', c0).u('uR0', PR).u('uP1', c1).u('uR1', PR).u('uP2', ch).u('uR2', [0.105, 0.065, 0.062]).u('uB0', [cx - 0.09, -0.445, 0.49]).u('uB1', [cx + 0.09, -0.445, 0.49]).u('uBR', BR); gl.bindVertexArray(st.mzM.vao);
        st.mzPads = np; st.mzC = [c0, c1];   // (the pads themselves go on after the face: see below)
      } else if (st.lipM) { lipMesh(st, 1 - st.cov, st.ap || [0, 0, 0, 0]); gl.bindBuffer(gl.ARRAY_BUFFER, st.lipB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, st.lipV);   // M5d the modeled lips
        mp.u('uKind', 4).u('uC', st.teethC); gl.bindVertexArray(st.lipM.vao); gl.drawElements(gl.TRIANGLES, st.lipM.n, gl.UNSIGNED_SHORT, 0); } }
      gl.disable(gl.CULL_FACE);
      G.bindTex(0, st.tex.base); G.bindTex(1, st.tex.orm); G.bindTex(2, st.tex.nrm);
      const P = st.prog.use();
      gl.uniformMatrix4fv(gl.getUniformLocation(P.p, 'uBone[0]'), false, st.bones);
      P.u('uModel', model).u('uViewProj', vp).u('uFit', st.fit).u('uCam', cam).u('uRight', right).u('uUp', up).u('uFwd', fwd)
        .ui('uBase', 0).ui('uOrm', 1).ui('uNrm', 2).u('uGain', gain).u('uForm', sstep(0.05, 1.0, e)).u('uTime', t).u('uDebug', dbgOn)
        .u('uBass', A.bass || 0).u('uBeat', A.beat || 0).u('uLevel', A.level || 0).u('uGlowK', ctx.glowK || 9.0)
        .u('uTopY', M.bbox.hi[1]).u('uBotY', M.bbox.lo[1])
        .u('uLensR', [an.lensR[0], an.lensR[1], an.lensRad * 0.80, lidC[0]]).u('uLensB', [an.lensB[0], an.lensB[1], an.lensRad * 0.80, lidC[1]])
        .u('uGaze', [gz[0][0], gz[0][1], gz[1][0], gz[1][1]])
        .u('uWk', WK ? [1, Math.max(0, Math.min(1, +WK.life || 0)), Math.max(0, Math.min(1, +WK.spiral || 0)), Math.max(0, Math.min(2, WK.gain === undefined ? 1 : +WK.gain || 0))] : [0, 1, 0, 1])
        .u('uCov', st.cov).u('uAp', st.ap).u('uMzOn', MUZZLE ? 1 : 0)
        .u('uMz0', mzCut(an.mouthC[0] - 0.09, st.mzC && st.mzC[0])).u('uMz1', mzCut(an.mouthC[0] + 0.09, st.mzC && st.mzC[1])).u('uMz2', [an.mouthC[0], -0.585, 0.093, 0.056]).u('uMz3', [an.mouthC[0], -0.53, 0.15 + 0.55 * (st.jawO || 0), 0.072 + 0.1 * (st.jawO || 0)])   /* M5g the corners open with the jaw: no stretched skin shards */;
      // (dev, comparison sheets only: VTSkinMask.morph = Float32Array(points * 3) of bind-space offsets, e.g. another rig's baked shape; null = the mask as built)
      const mo = root.VTSkinMask.morph || null;
      if (mo !== st.moRef) { st.moRef = mo; const a = st.p0.slice(); if (mo) for (let i = 0, n = a.length / 8; i < n; i++) { a[i * 8] += mo[i * 3]; a[i * 8 + 1] += mo[i * 3 + 1]; a[i * 8 + 2] += mo[i * 3 + 2]; } gl.bindBuffer(gl.ARRAY_BUFFER, st.pvb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a); }
      if (WK) { const sk = st.sockU || (st.sockU = new Float32Array(24)); sk.fill(0); const L = Array.isArray(WK.socks) ? WK.socks : []; for (let i = 0; i < 6 && i < L.length; i++) { const q = L[i]; if (q && q.length >= 3) { sk[i * 4] = +q[0] || 0; sk[i * 4 + 1] = +q[1] || 0; sk[i * 4 + 2] = +q[2] || 0; sk[i * 4 + 3] = Math.max(0, Math.min(3, +q[3] || 0)); } else sk[i * 4 + 1] = 99; } gl.uniform4fv(gl.getUniformLocation(P.p, 'uSock[0]'), sk); }
      root.VTSkinMask.last = { vp: Float32Array.from(vp), model: Float32Array.from(model), fit: Float32Array.from(st.fit), at: t, box: M.bbox };   // HATTER COUNTDOWN: where the mask is (the tubes plug into it)
      gl.bindVertexArray(st.vao); gl.drawElements(gl.TRIANGLES, st.n, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
      if (st.mzPads) {   // M5f the pads over the face: depth-tested (the whiskers stay in front), their rims blended into the skin
        const mq = st.mprog.use().ui('uBase', 0).ui('uNrm', 2); gl.bindVertexArray(st.mzM.vao);
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
        mq.u('uKind', 6); gl.drawElements(gl.TRIANGLES, st.mzPads * 2, gl.UNSIGNED_SHORT, st.mzPads * 3 * 2);   // the backing under the pads: fills the cut when they lift
        gl.depthMask(true); mq.u('uKind', 5); gl.drawElements(gl.TRIANGLES, st.mzPads * 3, gl.UNSIGNED_SHORT, 0);   // (depth on: the pads' far side never paints over their front)
        gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null); st.mzPads = 0;
      }
      if (qy) { gl.endQuery(tq.ext.TIME_ELAPSED_EXT); tq.q.push(qy); }
      if (tq.ext && tq.q.length) { const q0 = tq.q[0]; if (gl.getQueryParameter(q0, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q0, gl.QUERY_RESULT) / 1e6; tq.samples = (tq.samples || []).concat(ms).slice(-600); tq.avg = tq.avg === null ? ms : tq.avg * 0.95 + ms * 0.05; } gl.deleteQuery(q0); tq.q.shift(); } }
      st.dbg = { lid: lidC.map((x) => +x.toFixed(2)), base: st.blink.map((L) => +L.base.toFixed(2)), top: Object.entries(w).filter(([, v]) => v > 0.25).map(([k, v]) => k + ' ' + v.toFixed(2)).slice(0, 8), tongue: +st.tongue.toFixed(2) };
      return true;
    }
    const pct = (a, p) => { if (!a || !a.length) return null; const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
    return { draw, scores: (core, dt) => scores(core, dt), state: () => st.state, stats: () => ({ state: st.state, tris: st.n / 3, gpuMs: tq.avg === null ? (tq.ext ? 'pending' : 'no timer ext') : +tq.avg.toFixed(3), gpuP50: pct(tq.samples, 0.5), gpuP95: pct(tq.samples, 0.95), fit: st.fitS, ...st.dbg }) };
  }
  root.VTSkinMask = { create, ARKIT, SHAPES };   // .levels (trigger levels), .override (pose the rig), .debug (bone colours) may be set by the page
})(typeof globalThis !== 'undefined' ? globalThis : self);
