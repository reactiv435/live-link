// V9 HOST MASK SKINS (Dec 11, host-skin): the Perfect-Sync face rig of the Hatter (js/v9/mask-skin.js) made general, for the other
// host masks (The Conjure Man, Neon Kitty, Toxic Glitch Cat...). tools/skin/build_host_mask.py builds each rig from the Meshy head:
//   REAL EYES: an eyeball per eye on its own bone, turned by his gaze (eyeLook scores + his iris points); an upper and a lower LID
//     (shells round the eyeball) on their own bones: his blink closes them, a squint narrows them, eyeWide opens them. The face's
//     painted eye is cut away in the skin shader, so the eyeball shows.
//   A CUT MOUTH: the jaw (a hinge) opens a real mouth onto a throat volume, modelled upper teeth (on the head) and lower teeth (on the jaw),
//     and a TONGUE on a 4-bone chain that slides out over the lower teeth and curls on tongueOut.
//   The tracker never moves vertices: every frame the 52 scores pose ~24 bones through authored, CLAMPED ranges (nothing can tear),
//   one-euro smoothed, the GPU skins with <= 4 influences. Hardware (hat, teeth, eyeballs) is 100% on one bone.
//   const S = VTHostSkin.create(G, { base: 'mask/v9/', name: 'conjure' });   S.state() -> 'loading' | 'ready' | 'failed: ...'
//   S.draw({ vp, model, cam, core, e, t, audio, gain, levels })
//   Dev: VTHostSkin.override (or VTSkinMask.override) = { jawOpen: 1, ... } poses it; VTHostSkin.debug = 1 paints the bones.
(function (root) {
  'use strict';
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const NB = 48, B = { head: 0, jaw: 1, cornerR: 2, cornerL: 3, upLip: 4, loLip: 5, cheekR: 6, cheekL: 7, nose: 8, browR: 9, browL: 10,
    eyeR: 11, eyeL: 12, lidUR: 13, lidUL: 14, lidLR: 15, lidLL: 16, t0: 17, t1: 18, t2: 19, t3: 20, earR: 21, earL: 22, hat: 23, dangR: 24, dangL: 25, whR: 26, whL: 27 };   // (M2: whisker springs; 28..47 = spring-chain bones c0..c19, meta.chains)   // (Neon: dangles = spring bones)

  /** the outermost points of a head, one per direction from its middle: enough for its outline from every side (picked once, while it loads) */
  function rimOf(p, n, step) {
    const c = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += p[i * step + k] / n;
    const far = new Map();
    for (let i = 0; i < n; i++) { const x = p[i * step] - c[0], y = p[i * step + 1] - c[1], z = p[i * step + 2] - c[2], r = Math.hypot(x, y, z); if (!(r > 0)) continue; const key = Math.round(Math.acos(y / r) / Math.PI * 18) * 64 + Math.round((Math.atan2(z, x) / 6.2831853 + 0.5) * 36), q = far.get(key); if (!q || r > q[0]) far.set(key, [r, i]); }
    const out = new Float32Array(far.size * 3); let o = 0; for (const [, i] of far.values()) { out.set([p[i * step], p[i * step + 1], p[i * step + 2]], o); o += 3; } return out;
  }

  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUV;
  layout(location=3) in vec4 aB; layout(location=4) in vec4 aW; layout(location=5) in vec4 aF;
  uniform mat4 uModel, uViewProj, uFit, uBone[${NB}];
  out vec3 vW, vN, vM, vP, vDbg; out vec2 vUV; flat out float vPart, vSide; out float vAux, vAux2;
  uniform vec4 uWk, uSock[6]; out vec4 vWk;   // DEC 11 THE OPENING: the colour front from the tubes' sockets (mask units, + flash), per vertex
  float wkH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float wkN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(wkH(i), wkH(i + vec3(1, 0, 0)), f.x), mix(wkH(i + vec3(0, 1, 0)), wkH(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(wkH(i + vec3(0, 0, 1)), wkH(i + vec3(1, 0, 1)), f.x), mix(wkH(i + vec3(0, 1, 1)), wkH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  vec3 hue(float i) { return 0.5 + 0.5 * cos(6.2832 * (i / 9.0 + vec3(0.0, 0.33, 0.67))); }
  void main() {
    mat4 S = uBone[int(aB.x)] * aW.x + uBone[int(aB.y)] * aW.y + uBone[int(aB.z)] * aW.z + uBone[int(aB.w)] * aW.w;
    vec3 p = (S * vec4(aPos, 1.0)).xyz, n = mat3(S) * aNrm;
    vec4 w = uModel * (uFit * vec4(p, 1.0)); vW = w.xyz; vN = mat3(uModel) * mat3(uFit) * n; vM = aPos; vP = p; vUV = vec2(aUV.x, 1.0 - aUV.y);
    vPart = floor(aF.x * 255.0 + 0.5); vSide = floor(aF.y * 255.0 + 0.5); vAux = aF.z; vAux2 = aF.w;
    vDbg = vPart > 0.5 ? vec3(1.0) : (aB.x < 0.5 ? vec3(0.12) : hue(aB.x) * (0.4 + 0.6 * aW.x));
    vWk = vec4(-9.0, 0.5, 0.0, 0.0);
    if (uWk.x > 0.5) { float n14 = wkN(aPos * 14.0 + 7.0), wob = (wkN(aPos * 5.5) - 0.5) * 0.5 + (n14 - 0.5) * 0.18, reach = -9.0, hot = 0.0;
      for (int i = 0; i < 6; i++) { vec4 sk = uSock[i]; float dd = length(aPos - sk.xyz); reach = max(reach, (0.04 + 2.4 * uWk.y) - dd * (1.0 + wob)); hot += sk.w * exp(-dd * dd / 0.010); }
      vWk = vec4(reach, n14, hot, 0.0); }
    gl_Position = uViewProj * w;
  }`;
  const LIGHT = `
  const float PI = 3.14159265;
  float D_GGX(float nh, float r) { float a = r * r, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d + 1e-5); }
  float V_SG(float nl, float nv, float r) { float k = (r + 1.0) * (r + 1.0) / 8.0; return 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) + 1e-5); }
  vec3 lobe(vec3 N, vec3 V, vec3 L, vec3 C, vec3 base, float rough, float metal, float wrap) {
    vec3 H = normalize(L + V); float nlr = dot(N, L), nl = max(nlr, 0.0), nv = max(dot(N, V), 1e-3), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
    vec3 f0 = mix(vec3(0.04), base, metal), F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
    vec3 spec = D_GGX(nh, rough) * V_SG(nl, nv, rough) * F * nl;
    float wl = max((nlr + wrap) / (1.0 + wrap), 0.0);
    return ((1.0 - metal) * base * wl + spec) * C;
  }`;
  const GLASS = `// Dec 24 evening (84, 85): cut-glass fibres, light that turns inside the iris with the music, a dark edge round it
      { float an = atan(d.y, d.x), fb = 0.5 + 0.5 * sin(an * 26.0 + 4.0 * sin(r * 6.0)), tn = pow(0.5 + 0.5 * sin(an * 3.0 + r * 7.0 - uTime * 2.2), 7.0) + 0.6 * pow(0.5 + 0.5 * sin(an * 5.0 - r * 5.0 + uTime * 1.6), 10.0);
        irisC = irisC * (0.72 + 0.62 * fb) + mix(uIris, vec3(1.0), 0.35) * tn * (0.30 + 0.55 * uBeat); irisC *= 1.0 - 0.72 * smoothstep(0.80, 0.97, r); }`;
  const FS = `#version 300 es
  precision highp float; precision highp sampler2D;
  in vec3 vW, vN, vM, vP, vDbg; in vec2 vUV; flat in float vPart, vSide; in float vAux, vAux2; out vec4 o;
  uniform sampler2D uBase, uOrm, uNrm; uniform vec3 uCam, uRight, uUp, uFwd;
  uniform float uGain, uForm, uTime, uBass, uBeat, uLevel, uGlowK, uTopY, uBotY, uDebug, uBox, uSat, uVal;
  uniform vec4 uEyeR, uEyeL;            // eye opening centre xy + half size xy (mask units)
  uniform vec4 uBallR, uBallL;          // eyeball centre xyz + radius
  uniform vec3 uIris, uIris2, uPupil, uSclera, uLidC, uTeeth, uTongue, uThroat, uKey, uRim1, uRim2, uSweep, uEdge;
  uniform float uEdgeP, uGlitter;
  uniform vec4 uWk;                     // DEC 11 THE OPENING (js/v9-show-page.js): as js/v9/mask-skin.js: x on, y life (colour reach), z spiral eyes, w gain
  in vec4 vWk;                          // (its reach, vein noise and socket glow, made per vertex: this shader is the costly one)
  uniform vec4 uTox; uniform vec3 uVein, uCube, uPurp, uNose; uniform vec4 uEarP, uWeb; uniform float uHigh, uBolt, uClear;   // (TOXIC look: uTox = on, veinK, dark, cubeK)
  uniform vec4 uTox2;   // (TOXIC pass 4, look.tox.fx: [texture-vein weight, glitch bands, X paint glow, crack rim boost])
  uniform float uIrisR, uPupilR, uPupilK, uEyeGlow, uPupilKind, uEyeOpenR, uEyeOpenL, uEmber, uEmberLight;
  ` + LIGHT + `
  // (TOXIC: a 3D voronoi crack web in head space (no uv seams): F2 - F1 is ~0 on a cell wall)
  // (TOXIC: a voronoi crack web over the face front, in head-space xy (2D: 9 taps, the 3D version cost 3 ms); F2 - F1 ~ 0 on a cell wall)
  vec2 hash2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  float crack(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); float d = length(g + hash2(i + g) - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return d2 - d1; }
  float eyeD(vec2 p, vec4 E) { vec2 d = abs(p - E.xy) / E.zw; return uBox > 0.5 ? max(d.x, d.y) : length(d); }
  vec3 env(vec3 R, float rough) {
    float up = dot(R, uUp);
    return mix(vec3(0.02, 0.015, 0.012), vec3(0.16, 0.13, 0.11), smoothstep(-0.4, 0.9, up)) * (1.0 + 2.0 * pow(max(dot(R, normalize(-uRight * 0.6 + uUp * 0.6 - uFwd * 0.6)), 0.0), mix(60.0, 3.0, rough)));
  }
  vec3 envTox(vec3 R) {   // (TOXIC pass 4: what the wet black plates reflect)
    float up = dot(R, uUp);
    vec3 c = mix(uVein * 0.16, vec3(0.006, 0.008, 0.006), smoothstep(-0.7, 0.1, up)) + uPurp * 0.13 * smoothstep(0.2, 0.9, up);
    c += vec3(1.0, 0.98, 0.95) * 1.6 * pow(max(dot(R, normalize(-uRight * 0.55 + uUp * 0.7 - uFwd * 0.45)), 0.0), 90.0);
    c += uVein * 0.9 * pow(max(dot(R, normalize(uRight * 0.75 - uUp * 0.35 - uFwd * 0.55)), 0.0), 40.0);
    return c;
  }
  void main() {
    vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(uCam - vW);
    vec3 Lk = normalize(-uRight * 0.65 + uUp * 0.62 - uFwd * 0.75), Lr = normalize(-uRight * 0.85 + uUp * 0.30 + uFwd * 0.95),
         Lc = normalize(uRight * 0.9 + uUp * 0.2 + uFwd * 0.85), Lf = normalize(uRight * 0.75 - uFwd * 0.65 - uUp * 0.05);
    vec3 col; float a = 1.0;
    float edge = mix(uTopY + 0.1, uBotY - 0.1, uForm), seen = smoothstep(edge - 0.03, edge + 0.03, vM.y), lt = exp(-pow((vM.y - edge) / 0.035, 2.0));
    if (vPart < 0.5) {
      // ---- SKIN: the Meshy surface; its painted eyes are cut away (the eyeballs behind show through)
      float dR = eyeD(vM.xy, uEyeR), dL = eyeD(vM.xy, uEyeL);
      if (min(dR, dL) < 1.0 && vM.z > min(uBallR.z, uBallL.z)) discard;
      vec4 b = texture(uBase, vUV), m = texture(uOrm, vUV);
      vec3 base = b.rgb; float rough = clamp(m.g, 0.12, 1.0), metal = m.b, glow = m.a;
      float l0 = dot(base, vec3(0.3, 0.6, 0.1)); base = mix(vec3(l0), base, uSat) * uVal;
      // TOXIC (look.tox): the concept is a BLACK face with lime veins. The veins (lime-saturated texels) are kept and made emissive later;
      // everything else is pressed to near-black dark green, so the head stops reading as one translucent green glass
      float vm = 0.0, pm = 0.0, pe = 0.0, pg = 0.0, wh = 0.0;
      if (uTox.x > 0.5) {
        // (the base texture is sampled LINEAR (sRGB-decoded): the veins are g > ~0.1, the dark fur below ~0.02)
        float gd = base.g - max(base.r, base.b); wh = smoothstep(0.12, 0.3, l0) * (1.0 - smoothstep(0.05, 0.15, gd));   // wh: white / pale hardware (the X, spikes) is kept
        vm = smoothstep(0.025, 0.09, gd) * smoothstep(0.04, 0.14, base.g);
        vm = max(vm * uTox2.x, m.a); vm = min(vm * vm * 1.8, 1.0);   // (pass 4: squared, so the baked halo's low floor stays black and the lines stay hot)   // (pass 3: the BAKED crack mask, ORM alpha, tools/skin/toxic_cracks.py: fine branching cracks crowding the feature lines)
        float nz = 1.0 - smoothstep(uNose.z * 0.55, uNose.z, length(vM.xy - uNose.xy));                         // the nose
        // the crack web (look.tox.web [scale, width, scale2, width2]) over the face front only: brow, cheeks, muzzle; never the ears, cubes, nose
        if (uWeb.x > 0.0) { float reg = smoothstep(0.05, 0.2, vM.z) * (1.0 - smoothstep(0.55, 0.64, abs(vM.x))) * (1.0 - smoothstep(0.5, 0.6, vM.y)) * smoothstep(-0.8, -0.7, vM.y) * (1.0 - nz) * (1.0 - wh);
          if (reg > 0.01) { float c1 = 1.0 - smoothstep(0.0, uWeb.y, crack(vM.xy * uWeb.x)), c2 = 1.0 - smoothstep(0.0, uWeb.w, crack(vM.xy * uWeb.z + 3.7));
            vm = max(vm, max(c1 * 0.85, c2 * 0.4) * reg); } }
        { float ax = abs(vM.x), ty = clamp((vM.y - uEarP.z) / (uEarP.w - uEarP.z), 0.0, 1.0), mid = 0.5 * (uEarP.x + uEarP.y), hw = 0.5 * (uEarP.y - uEarP.x) * (1.0 - 0.85 * ty);
          pe = (1.0 - smoothstep(hw * 0.2, hw * 1.05, abs(ax - mid))) * smoothstep(0.0, 0.15, ty) * (1.0 - smoothstep(0.75, 1.0, ty)) * (1.0 - vm) * step(0.0, vM.z);
          pg = pe * pow(1.0 - ty, 1.3) * (0.8 + 0.2 * sin(vM.x * 140.0 + 4.0 * sin(vM.y * 31.0 + vM.x * 17.0))); }   // inner ears (look.tox.ears): purple at the root fading to black at the tip, over the ear's own texture
        vec3 dk = vec3(0.004, 0.007, 0.005) + vec3(l0) * uTox.z * vec3(0.8, 1.0, 0.85);   // glossy black: neutral, a whisper of green
        base = mix(dk, mix(base, uVein * 0.35, 0.5), max(vm * 0.8, 0.0));
        base = mix(base, texture(uBase, vUV).rgb, wh);
        base = mix(base, mix(base * 0.4, uPurp * 0.32, pg / max(pe, 1e-3)), pe * 0.9);
        base = mix(base, uPurp * 0.2, nz * 0.85);
        pm = nz * 0.5;
      }
      { vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUV), du2 = dFdy(vUV);
        vec3 dp2p = cross(dp2, N), dp1p = cross(N, dp1), T = dp2p * du1.x + dp1p * du2.x, Bt = dp2p * du1.y + dp1p * du2.y;
        float im = inversesqrt(max(dot(T, T), dot(Bt, Bt)) + 1e-12);
        vec3 tn = texture(uNrm, vUV).xyz * 2.0 - 1.0; tn.y = -tn.y;
        vec3 Nm = normalize(mat3(T * im, Bt * im, N) * tn); if (!any(isnan(Nm))) N = Nm; }
      col = lobe(N, V, Lk, uKey * 2.4, base, rough, metal, 0.35) + lobe(N, V, Lr, uRim1 * 3.2, base, rough, metal, 0.2)
          + lobe(N, V, Lc, uRim2 * 2.6, base, rough, metal, 0.2) + lobe(N, V, Lf, vec3(0.5), base, rough, metal, 0.4);
      float nv = max(dot(N, V), 1e-3); vec3 f0 = mix(vec3(0.04), base, metal);
      col += (uTox.x > 0.5 ? envTox(reflect(-V, N)) : env(reflect(-V, N), rough)) * (f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0)) * mix(0.6, 1.4, metal);
      col += base * vec3(0.05, 0.045, 0.045);
      if (uTox.x > 0.5) col *= mix(vec3(0.55, 0.95, 0.62), vec3(1.0), wh);   // (p4c) black-green tinted glass: every reflection off the plates goes green
      col += base * glow * uGlowK * (1.0 + 0.45 * uBass + 0.5 * uBeat);
      // NEON EDGE (Neon Kitty): the silhouette lit in the mask's own neon (look.edge; off when unset), it breathes with the bass
      if (uEdge.r + uEdge.g + uEdge.b > 0.0) {
        float fr = pow(1.0 - (uTox.x > 0.5 ? abs(dot(normalize(vN), V)) : max(dot(normalize(vN), V), 0.0)), uEdgeP), pulse = 1.0 + 0.4 * uBass + 0.35 * uBeat;
        // GLITTER (look.glitter > 0): the rim breaks into dotted sparkle (cells fixed on the head, each twinkling on its own clock),
        // and the dark fur gets tiny glints: like the gate's glitter-dust outline, never a smooth tube light
        if (uGlitter > 0.0) {
          vec3 gc = floor(vM * 90.0); float h1 = fract(sin(dot(gc, vec3(12.9898, 78.233, 37.719))) * 43758.5453), h2 = fract(h1 * 17.31 + 0.37);
          vec3 gf = fract(vM * 90.0) - 0.5; float dot_ = 1.0 - smoothstep(0.12, 0.42, length(gf));
          float tw = 0.5 + 0.5 * sin(uTime * (2.0 + 5.0 * h2) + h1 * 6.283);
          float rimSp = mix(0.35, 1.0, step(0.45, h1) * dot_) * mix(0.6, 1.4, tw);
          col += uEdge * fr * rimSp * pulse;
          float l0 = dot(base, vec3(0.3, 0.6, 0.1));
          col += uEdge * 0.55 * uGlitter * step(0.93, h1) * dot_ * pow(tw, 3.0) * (1.0 - smoothstep(0.06, 0.2, l0)) * (0.4 + 0.6 * max(dot(N, V), 0.0));
        } else col += uEdge * fr * pulse;
      }
      if (uTox.x > 0.5) {
        col *= mix(1.0, m.r, 0.85);   // (baked cavity AO, ORM red: the creases round the brow, socket and muzzle go dark, the plates stay lit)
        float pulse = 1.0 + 0.9 * uBass + 0.6 * uBeat;
        float frv = pow(1.0 - abs(dot(normalize(vN), V)), 2.0), ring = exp(-pow((length(vM.xy - uNose.xy) - (1.0 - uBeat) * 1.1) / 0.14, 2.0)) * uBeat;
        col += uVein * vm * uTox.y * pulse * (1.0 + uTox2.w * frv + 1.6 * ring);   // the veins: emissive lime, breathing with the bass; a ring runs out from the nose on each kick
        col += uPurp * (pm * 0.2 + pg * 0.45) * (1.0 + 0.5 * uBass);           // purple nose + the inner-ear sheen
        // CLEAR COAT: wet cracked black glass. The head shape reads through sharp highlights, not colour; the forehead plates glint purple
        if (uClear > 0.0) { vec3 tint = mix(vec3(0.62, 1.0, 0.68), uPurp * 1.7, smoothstep(0.2, 0.45, vM.y) * (1.0 - pe) * 0.85);
          float sp = pow(max(dot(N, normalize(Lk + V)), 0.0), 140.0) * 2.6 + pow(max(dot(N, normalize(Lr + V)), 0.0), 70.0) * 1.1 + pow(max(dot(N, normalize(Lc + V)), 0.0), 70.0) * 1.0;
          col += (tint * sp + envTox(reflect(-V, N)) * (0.04 + 0.96 * pow(1.0 - nv, 5.0)) * 2.2) * uClear * (1.0 - wh * 0.7);
          // (p4b) FORM: a rim on the dome and broad catch-lights from above and the sides, so the head reads as a sculpted 3D form
          float upN = max(dot(N, uUp), 0.0), rimT = pow(1.0 - nv, 2.5);
          col += (uVein * 0.3 + uPurp * 0.25) * rimT * smoothstep(0.15, 0.7, upN) * uClear;
          float ct = max(dot(N, normalize(uUp * 0.85 - uFwd * 0.5 + V)), 0.0); ct *= ct; ct *= ct;
          col += vec3(0.72, 1.0, 0.76) * ct * ct * ct * 0.6 * uClear * (1.0 - wh); }
        // the X (the stitched eye): bold white paint that reads at stream size, a faint self-light
        if (uTox2.z > 0.0) { float xr = (1.0 - smoothstep(0.85, 1.0, length((vM.xy - uEyeR.xy) / vec2(0.27, 0.25)))) * step(0.05, vM.z) * wh;
          col = mix(col, vec3(0.9, 0.93, 0.88) * (0.6 + 0.4 * max(dot(N, Lk), 0.0)) * mix(1.0, m.r, 0.3), xr * 0.85) + vec3(0.7, 1.0, 0.75) * xr * uTox2.z * 0.12 * (1.0 + 0.5 * uBass); }
        // GLITCH (music): on the hats a few horizontal bands of the face jump to lime / purple for a frame (colour only: the mesh never tears)
        if (uTox2.y > 0.0 && uHigh > 0.3) { float tq = floor(uTime * 15.0), bd = floor(vM.y * 26.0 + fract(tq * 0.618) * 7.0);
          float on = step(1.0 - 0.05 * uHigh, fract(sin(bd * 91.7 + tq * 13.1) * 43758.5)), sd = fract(sin(bd * 7.3 + tq) * 917.1);
          col += mix(uCube, uPurp, step(0.6, sd)) * on * uTox2.y * (0.06 + 1.5 * vm) * (1.0 - wh) * smoothstep(0.0, 0.2, vM.z); }
        // the glitch cubes either side: brighter lime, each cube cell flickering on the hi-hats (uHigh), its own random clock
        float cm = smoothstep(0.6, 0.68, abs(vM.x)) * (1.0 - smoothstep(0.2, 0.35, vM.z));
        if (cm > 0.0) { vec3 cc = floor(vM * 22.0); float hc = fract(sin(dot(cc, vec3(41.3, 289.1, 113.7))) * 24634.63);
          float fl = step(1.0 - clamp(uHigh * 1.3, 0.0, 1.0), fract(hc * 7.13 + floor(uTime * 14.0) * 0.618));
          col += uCube * cm * uTox.w * smoothstep(0.03, 0.15, dot(base, vec3(0.3, 0.6, 0.1)) + vm * 0.2) * (0.45 + 1.4 * fl); }
        // purple lightning: thin forked lines crawling along the rim, only on the beat
        if (uBolt > 0.0 && uBeat > 0.05) { float fr2 = smoothstep(0.35, 0.8, 1.0 - abs(dot(normalize(vN), V))), seed = floor(uTime * 9.0);
          float w1 = vM.y * 7.0 + 1.6 * sin(vM.x * 13.0 + seed * 1.7) + 0.5 * sin(vM.z * 37.0 + vM.y * 29.0 + seed * 3.1);
          float bl = smoothstep(0.82, 0.94, abs(fract(w1) - 0.5) * 2.0);   // (thin lines at the cell walls)
          col += uPurp * 6.0 * uBolt * fr2 * bl * uBeat * step(0.35, fract(sin(seed * 12.9898 + floor(vM.y * 4.0)) * 43758.5)); }
      }
      // EMBER LIGHT (M2, Conjure): the glowing eyes light the face round them (a soft falloff, dimmed as the lids close)
      if (uEmberLight > 0.0) { float lR = exp(-pow(eyeD(vM.xy, uEyeR) / 2.1, 2.0)) * uEyeOpenR, lL = exp(-pow(eyeD(vM.xy, uEyeL) / 2.1, 2.0)) * uEyeOpenL;
        col += uIris2 * (lR + lL) * uEmberLight * (base * 2.2 + 0.05) * (1.0 + 0.3 * uBass); }
      // the inside of the lip cut: the shell's rim reads as a dark lip line, never as paper
      if (!gl_FrontFacing) col *= 0.18;
    } else if (vPart < 1.5) {
      // ---- EYEBALL: the iris / pupil are painted in the ball's own (unrotated) frame: z forward
      vec4 Bl = vSide < 0.5 ? uBallR : uBallL; vec4 Eo = vSide < 0.5 ? uEyeR : uEyeL;
      if (eyeD(vP.xy, Eo) > 1.04) discard;
      vec3 d = normalize(vM - Bl.xyz); float r = length(d.xy) / max(1e-3, uIrisR);   // 0 at the pupil, 1 at the iris edge (on the sphere's front)
      float front = step(0.0, d.z);
      float pk;
      if (uPupilKind < 0.5) pk = length(d.xy) / uPupilR;                                         // round
      else if (uPupilKind < 1.5) pk = length(vec2(d.x / (uPupilR * 0.28), d.y / (uPupilR * 1.25)));  // a cat's slit
      else if (uPupilKind < 2.5) pk = max(abs(d.x), abs(d.y)) / uPupilR;                          // a voxel square
      else { vec2 q = abs(vec2(d.x + d.y, d.x - d.y)) * 0.7071; pk = min(q.x, q.y) / (uPupilR * 0.22) + step(uPupilR * 1.6, max(abs(d.x), abs(d.y))) * 9.0; }   // an X
      pk *= uPupilK;
      float iris = (1.0 - smoothstep(0.92, 1.0, r)) * front, pupil = (1.0 - smoothstep(0.85, 1.0, pk)) * front;
      vec3 irisC = mix(uIris2, uIris, smoothstep(0.0, 0.9, 1.0 - r)) * (0.75 + 0.5 * exp(-pow((r - 0.62) / 0.12, 2.0)));
      ` + GLASS + `
      if (uEmber > 0.5) {   // EMBER EYES (M2, Conjure): a white-hot core that follows the gaze inside an orange glow; no pupil, no wet highlight
        float h = exp(-pow(length(d.xy) / 0.42, 2.0)) * front; vec3 c = mix(uIris2, uIris, smoothstep(0.0, 0.7, h)); c = mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.55, 1.0, h));
        float openK = vSide < 0.5 ? uEyeOpenR : uEyeOpenL;
        col = c * uEyeGlow * (0.55 + 0.45 * h) * (1.0 + 0.35 * uBass + 0.4 * uBeat) * mix(0.15, 1.0, openK);
      } else {
      vec3 baseC = mix(uSclera, irisC, iris); baseC = mix(baseC, uPupil, pupil);
      col = lobe(N, V, Lk, uKey * 2.0, baseC, 0.25, 0.0, 0.3) + baseC * 0.18;
      col += mix(uSclera, irisC, iris) * (1.0 - pupil) * uEyeGlow * (1.0 + 0.35 * uBass + 0.4 * uBeat);
      // a wet highlight (the key light's reflection) and a limbal ring
      vec3 H = normalize(Lk + V); col += vec3(1.0, 0.95, 0.9) * pow(max(dot(N, H), 0.0), 220.0) * 3.0;
      col *= 1.0 - 0.55 * smoothstep(0.95, 1.05, r) * (1.0 - smoothstep(1.05, 1.25, r)) * front;
      float openK = vSide < 0.5 ? uEyeOpenR : uEyeOpenL; col *= mix(0.25, 1.0, openK);   // occlusion as the lids close
      }
      if (uWk.z > 0.001) {   // DEC 11 THE OPENING: at the zero the eyes open on a hypnotic spiral in the look's own iris colours (the two eyes turning opposite ways)
        float rr = max(length(d.xy) / max(1e-3, uIrisR * 1.15), 0.015), an = atan(d.y, d.x), dir = vSide < 0.5 ? 1.0 : -1.0;
        float arm = sin(an * 2.0 * dir - log(rr) * 6.5 + uTime * 8.0), sp = smoothstep(-0.25, 0.45, arm);
        vec3 hc = mix(uIris2, uIris, 0.65), sc = hc * (0.06 + 2.8 * sp) * (0.75 + 0.5 * smoothstep(1.0, 0.2, rr)) + vec3(2.0, 1.7, 1.5) * exp(-rr * rr * 60.0) * 1.6;
        col = mix(col, sc, uWk.z * front * (vSide < 0.5 ? uEyeOpenR : uEyeOpenL));
      }
    } else if (vPart < 3.5) {
      // ---- LIDS: the skin round the eye (its texture), a darker lash line at the edge
      vec4 Eo = vSide < 0.5 ? uEyeR : uEyeL;
      if (eyeD(vP.xy, Eo) > 1.06) discard;
      vec3 base = texture(uBase, vUV, 1.5).rgb; float l0 = dot(base, vec3(0.3, 0.6, 0.1)); base = mix(vec3(l0), base, uSat) * uVal;
      float lidK = step(0.001, dot(uLidC, vec3(1.0))); base = mix(base, uLidC, lidK * 0.9);   // a set lid colour wins (Conjure M3: warm bronze, never the texture's painted-eye blue)
      col = lobe(N, V, Lk, uKey * 2.4, base, 0.6, 0.0, 0.4) + lobe(N, V, Lc, uRim2 * mix(1.5, 0.4, lidK), base, 0.6, 0.0, 0.2) + base * 0.06;
      col *= mix(0.15, 1.0, smoothstep(0.0, 0.35, vAux));                    // the lash line
      col += base * texture(uOrm, vUV, 1.5).a * uGlowK * 0.6;
    } else if (vPart < 4.5) {
      // ---- TEETH: enamel, darker toward the gum
      vec3 base = uTeeth * mix(1.0, 0.62, vAux);
      col = lobe(N, V, Lk, uKey * 2.2, base, 0.3, 0.0, 0.25) + lobe(N, V, Lc, uRim2 * 1.2, base, 0.3, 0.0, 0.2) + base * 0.10;
    } else if (vPart < 5.5) {
      // ---- TONGUE: wet, a groove down its middle, darker at the root
      vec3 base = uTongue * (0.78 + 0.22 * smoothstep(0.0, 0.25, vAux)) * mix(0.55, 1.0, smoothstep(0.0, 0.45, vAux2));
      col = lobe(N, V, Lk, uKey * 2.2, base, 0.22, 0.0, 0.5) + lobe(N, V, Lr, uRim1 * 1.4, base, 0.3, 0.0, 0.3) + base * 0.12;
    } else {
      // ---- THROAT: an inward bag (only its far side shows) and the gums
      if (vAux < 0.5 && dot(normalize(vN), V) < 0.0) discard;
      col = uThroat * (vAux > 0.5 ? 1.6 : 1.0) * (0.35 + 0.65 * clamp(dot(N, Lk) * 0.5 + 0.5, 0.0, 1.0));
    }
    if (uWk.x > 0.5) {   // DEC 11 THE OPENING: dormant = grey and dim; the colour sprawls out from the tubes' sockets as it wakes (a ragged, veined front in the look's own sweep colour)
      float n14 = vWk.y, life = uWk.y, reach = vWk.x;
      vec3 sw = uSweep / max(0.4, max(uSweep.r, max(uSweep.g, uSweep.b))) * 1.8, hot = sw * vWk.z;
      float ck = max(smoothstep(-0.03, 0.12, reach), smoothstep(0.80, 0.98, life));
      float front = exp(-pow(reach / 0.04, 2.0)) * (1.0 - smoothstep(0.80, 0.97, life)) * step(0.015, life);
      float vein = (1.0 - smoothstep(0.0, 0.06, abs(n14 - 0.5))) * smoothstep(-0.30, -0.02, reach) * (1.0 - ck);
      float gr = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(vec3(gr) * vec3(0.80, 0.78, 0.77), col, ck) * uWk.w;
      col += sw * front * 1.1 + sw * 0.8 * vein * (0.25 + 0.6 * life) + hot;
    }
    if (seen < 0.01 && lt < 0.02) discard;
    o = vec4((col * seen + uSweep * lt * 2.0) * uGain, a);   // (the arrival edge in the mask's own palette: look.sweep)
    if (uDebug > 0.5) o = vec4(vDbg * (0.35 + 0.65 * max(dot(N, Lk), 0.0)) * seen, 1.0);
  }`;

  const I4 = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
  const T = (x, y, z) => { const m = I4(); m[12] = x; m[13] = y; m[14] = z; return m; };
  function rotAbout(c, ax, ang) {
    const m = I4(), cs = Math.cos(ang), sn = Math.sin(ang);
    if (ax === 'x') { m[5] = cs; m[6] = sn; m[9] = -sn; m[10] = cs; } else if (ax === 'z') { m[0] = cs; m[1] = sn; m[4] = -sn; m[5] = cs; } else { m[0] = cs; m[2] = -sn; m[8] = sn; m[10] = cs; }
    return mul(T(c[0], c[1], c[2]), mul(m, T(-c[0], -c[1], -c[2])));
  }
  function OneEuro(minCut = 2.0, beta = 2.5, dCut = 1.0) {
    let x = null, dx = 0;
    const al = (cut, dt) => { const r = 2 * Math.PI * cut * dt; return r / (r + 1); };
    return (v, dt) => { if (x === null) { x = v; return v; } const d = (v - x) / dt; dx += (d - dx) * al(dCut, dt); const cut = minCut + beta * Math.abs(dx); x += (v - x) * al(cut, dt); return x; };
  }
  const ARKIT = ['_neutral', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
    'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft',
    'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose',
    'mouthDimpleLeft', 'mouthDimpleRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight',
    'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthSmileLeft',
    'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight', 'tongueOut'];
  // pose parameters [name, lo, hi]; translations are in HATTER units (a grin half-width of 0.245) and scaled by the mask's own (meta.scale)
  const PRM = [['jawAng', 0, 0.42], ['jawX', -0.04, 0.04], ['jawZ', -0.01, 0.035],
    ['cRx', -0.1, 0.1], ['cRy', -0.08, 0.08], ['cRz', -0.03, 0.04], ['cLx', -0.1, 0.1], ['cLy', -0.08, 0.08], ['cLz', -0.03, 0.04],
    ['upX', -0.045, 0.045], ['upY', -0.03, 0.05], ['upZ', -0.03, 0.06], ['loX', -0.045, 0.045], ['loY', -0.05, 0.04], ['loZ', -0.03, 0.06],
    ['kRx', -0.07, 0.07], ['kRy', -0.02, 0.06], ['kRz', -0.01, 0.06], ['kLx', -0.07, 0.07], ['kLy', -0.02, 0.06], ['kLz', -0.01, 0.06],
    ['noseY', -0.01, 0.04], ['bRy', -0.035, 0.05], ['bRr', -0.3, 0.3], ['bLy', -0.035, 0.05], ['bLr', -0.3, 0.3], ['bRz', -0.01, 0.02], ['bLz', -0.01, 0.02],
    ['lidR', 0, 1], ['lidL', 0, 1], ['sqR', 0, 0.45], ['sqL', 0, 0.45], ['wideR', 0, 1], ['wideL', 0, 1],
    ['eyeRx', -1, 1], ['eyeRy', -1, 1], ['eyeLx', -1, 1], ['eyeLy', -1, 1], ['tongue', 0, 1]];
  const PI_ = Object.fromEntries(PRM.map((p, i) => [p[0], i]));
  const SHAPES = {
    browDownLeft: { bLy: -0.03, bLr: 0.2, bLz: 0.01 }, browDownRight: { bRy: -0.03, bRr: -0.2, bRz: 0.01 },
    browInnerUp: { bRy: 0.032, bLy: 0.032, bRr: 0.16, bLr: -0.16 },
    browOuterUpLeft: { bLy: 0.03, bLr: -0.14 }, browOuterUpRight: { bRy: 0.03, bRr: 0.14 },
    cheekPuff: { kRx: -0.06, kRz: 0.05, kLx: 0.06, kLz: 0.05, cRx: -0.02, cLx: 0.02 },
    cheekSquintLeft: { kLy: 0.04, kLz: 0.012, sqL: 0.3 }, cheekSquintRight: { kRy: 0.04, kRz: 0.012, sqR: 0.3 },
    eyeBlinkLeft: { lidL: 1 }, eyeBlinkRight: { lidR: 1 },
    eyeLookDownLeft: { eyeLy: -1 }, eyeLookDownRight: { eyeRy: -1 }, eyeLookUpLeft: { eyeLy: 1 }, eyeLookUpRight: { eyeRy: 1 },
    eyeLookInLeft: { eyeLx: -1 }, eyeLookOutLeft: { eyeLx: 1 }, eyeLookInRight: { eyeRx: 1 }, eyeLookOutRight: { eyeRx: -1 },
    eyeSquintLeft: { sqL: 0.4, kLy: 0.025 }, eyeSquintRight: { sqR: 0.4, kRy: 0.025 }, eyeWideLeft: { wideL: 1, bLy: 0.012 }, eyeWideRight: { wideR: 1, bRy: 0.012 },
    jawForward: { jawZ: 0.035 }, jawLeft: { jawX: 0.04 }, jawRight: { jawX: -0.04 }, jawOpen: { jawAng: 0.42 },
    mouthClose: { loY: 0.03, upY: -0.015 },
    mouthDimpleLeft: { cLx: 0.018, cLz: -0.012 }, mouthDimpleRight: { cRx: -0.018, cRz: -0.012 },
    mouthFrownLeft: { cLy: -0.06 }, mouthFrownRight: { cRy: -0.06 },
    mouthFunnel: { cRx: 0.08, cLx: -0.08, cRy: 0.01, cLy: 0.01, upZ: 0.06, loZ: 0.06, cRz: 0.03, cLz: 0.03, upY: 0.03, loY: -0.035, jawAng: 0.06 },
    mouthLeft: { cRx: 0.04, cLx: 0.04, upX: 0.04, loX: 0.04 }, mouthRight: { cRx: -0.04, cLx: -0.04, upX: -0.04, loX: -0.04 },
    mouthLowerDownLeft: { loY: -0.025, loX: 0.006 }, mouthLowerDownRight: { loY: -0.025, loX: -0.006 },
    mouthPressLeft: { cLy: -0.006, upY: -0.008, loY: 0.008 }, mouthPressRight: { cRy: -0.006, upY: -0.008, loY: 0.008 },
    mouthPucker: { cRx: 0.095, cLx: -0.095, cRy: 0.012, cLy: 0.012, upZ: 0.06, loZ: 0.06, cRz: 0.04, cLz: 0.04, upY: 0.018, loY: -0.022, jawAng: 0.03 },
    mouthRollLower: { loZ: -0.025, loY: 0.015 }, mouthRollUpper: { upZ: -0.025, upY: -0.012 },
    mouthShrugLower: { loY: 0.02, loZ: 0.015 }, mouthShrugUpper: { upY: 0.018 },
    // a smile pulls the corners up and out, lifts the cheeks, narrows the eyes and parts the lips: the teeth show
    mouthSmileLeft: { cLx: 0.05, cLy: 0.062, kLy: 0.05, kLz: 0.02, noseY: 0.005, sqL: 0.32, upY: 0.016, loY: -0.018 },
    mouthSmileRight: { cRx: -0.05, cRy: 0.062, kRy: 0.05, kRz: 0.02, noseY: 0.005, sqR: 0.32, upY: 0.016, loY: -0.018 },
    mouthStretchLeft: { cLx: 0.045, cLy: -0.016, loY: -0.01 }, mouthStretchRight: { cRx: -0.045, cRy: -0.016, loY: -0.01 },
    mouthUpperUpLeft: { upY: 0.02, kLy: 0.01 }, mouthUpperUpRight: { upY: 0.02, kRy: 0.01 },
    noseSneerLeft: { noseY: 0.024, kLy: 0.03, upY: 0.012 }, noseSneerRight: { noseY: 0.024, kRy: 0.03, upY: 0.012 },
    tongueOut: { tongue: 1, jawAng: 0.24, loY: -0.016 },
  };
  const SCALED = new Set(['jawX', 'jawZ', 'cRx', 'cRy', 'cRz', 'cLx', 'cLy', 'cLz', 'upX', 'upY', 'upZ', 'loX', 'loY', 'loZ', 'kRx', 'kRy', 'kRz', 'kLx', 'kLy', 'kLz', 'noseY', 'bRy', 'bLy', 'bRz', 'bLz']);
  const CURVE = (n) => /^brow/.test(n) ? [1.8, 0.7, 0.03] : /^eyeLook/.test(n) ? [1.6, 1, 0.02] : /^eyeBlink/.test(n) ? [1, 1, 0] : /^(mouthSmile|mouthFrown|cheekSquint|eyeSquint)/.test(n) ? [1.35, 0.75, 0.05]
    : /^(mouthPucker|mouthFunnel)/.test(n) ? [1.4, 0.8, 0.08] : n === 'jawOpen' ? [1.25, 0.85, 0.04] : /^(noseSneer|cheekPuff)/.test(n) ? [1.5, 0.8, 0.03] : n === 'tongueOut' ? [1.2, 1, 0.02] : [1.3, 0.85, 0.04];
  const curve = (v, [gain, gamma, dead]) => Math.min(1, Math.pow(clamp01((v - dead) / (1 - dead)), gamma) * gain);
  const SHAPE_V = Object.fromEntries(Object.entries(SHAPES).map(([n, o]) => { const v = new Float32Array(PRM.length); for (const k in o) v[PI_[k]] = o[k]; return [n, v]; }));
  const PUPIL = { round: 0, slit: 1, square: 2, x: 3 };

  /** the program. If a card refuses the new eyes, the look keeps the ones it had */
  function program(G) {
    try { return G.program(VS, FS); } catch (e) { if (typeof console !== 'undefined') console.warn('host mask: the eyes as they were (' + String(e && e.message || e).slice(0, 120) + ')'); return G.program(VS, FS.split(GLASS).join('')); }
  }
  function create(G, { base = 'mask/v9/', name = 'conjure' } = {}) {
    const gl = G.gl;
    const st = { state: 'loading', meta: null, prog: null, vao: null, n: 0, tex: {}, fit: null, t0: null, bones: new Float32Array(16 * NB),
      blink: [{ base: 0.35, c: 0 }, { base: 0.35, c: 0 }], ear: { L: [0, 0], R: [0, 0], vL: [0, 0], vR: [0, 0], prevF: null }, dang: { L: [0, 0], R: [0, 0], vL: [0, 0], vR: [0, 0] }, whs: { R: { a: [0, 0], v: [0, 0] }, L: { a: [0, 0], v: [0, 0] } }, chs: null, dbg: {}, tongue: 0, held: 0, f: {}, w: {} };
    for (const n of ARKIT) st.f[n] = OneEuro(/^brow/.test(n) ? 3.0 : 2.0, n === 'jawOpen' ? 4.0 : 2.5);
    st.P = new Float32Array(PRM.length); st.talk = name === 'conjure' || name === 'toxiccat' ? { peak: .17, low: 0, near: 0, move: 0, out: 0 } : null; st.feel = name === 'toxiccat';   // speak(), feel()
    const tq = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), q: [], avg: null };
    const url = (f) => base + f, slow = () => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : undefined);      // a file that never answers = the plain look, never 'loading' for ever
    const img = (f) => fetch(url(f), slow()).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(f + ' ' + r.status)))).then((bl) => createImageBitmap(bl, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    fetch(url(`hostmask-${name}-rig.json`), slow()).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no rig json'))))
      .then((meta) => { if (meta.v !== 3) throw new Error('rig v' + meta.v + ' (host skins need v3)'); return Promise.all([meta, fetch(url(`hostmask-${name}-rig.bin`), slow()).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('no rig bin')))), img(meta.textures.base), img(meta.textures.orm), meta.textures.nrm ? img(meta.textures.nrm) : null]); })
      .then(([meta, bin, iB, iO, iN]) => { setup(meta, bin, iB, iO, iN); st.state = 'ready'; })
      .catch((e) => { st.state = 'failed: ' + String(e && e.message || e); });

    function setup(meta, bin, iB, iO, iN) {
      st.meta = meta; const nV = meta.points; st.S = meta.scale || 1;
      st.prog = program(G);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      let off = 0;
      const vb = (bytes, setupFn) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bin, off, bytes), gl.STATIC_DRAW); setupFn(); off += bytes; };
      st.p0 = new Float32Array(bin.slice(0, nV * 32)); st.moRef = null; st.rim = rimOf(st.p0, nV, 8);
      st.vb0 = new Uint8Array(bin.slice(nV * 32, nV * 36)); st.vw0 = new Uint8Array(bin.slice(nV * 36, nV * 40)); st.vf0 = new Uint8Array(bin.slice(nV * 40, nV * 44));   // (DEC 11: for snap(): the tubes' sockets onto the head's own skin)
      vb(nV * 32, () => { st.pvb = gl.getParameter(gl.ARRAY_BUFFER_BINDING); for (const [loc, n, o] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 32, o); } });
      vb(nV * 4, () => { gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, 4, 0); });
      vb(nV * 4, () => { gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 4, 0); });
      vb(nV * 4, () => { gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, 4, 0); });
      const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(bin, off, meta.indices), gl.STATIC_DRAW);
      gl.bindVertexArray(null); st.vao = vao; st.n = meta.indices;
      const tex = (im, srgb) => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        if (im) gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]));
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        if (im && im.close) im.close(); return t;
      };
      st.tex = { base: tex(iB, true), orm: tex(iO, false), nrm: tex(iN, false) };
    }

    /** tracker -> the 52 scores; puff / sneer / tongue (0 on his phone) are measured on his points and fill in only a 0 */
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
    // DEC 23: THE CONJURE MAN SPEAKS. The tracker reports ordinary talk as a jaw of only .05 to .3, the same scale on which a
    // shout is .9, and the general smoothing took a third of that away again: behind his beard nothing seemed to move. Here
    // the mouth is read from the jaw and the lips together, sized to how far THIS host opens when he talks, and moved with a
    // quick attack. The rig's own limit on the jaw still holds, so a shout cannot tear the face.
    function speak(w, sc, dt) {
      const Q = st.talk, smile = Math.min(sc.mouthSmileLeft, sc.mouthSmileRight);
      const lips = (sc.mouthLowerDownLeft + sc.mouthLowerDownRight) * .5 * (1 - .85 * smile) * (1 - .8 * sc.mouthClose);
      const jaw = sc.jawOpen * (1 - .72 * sc.mouthClose), open = Math.max(jaw, Math.min(jaw * 1.35 + .02, lips * .8));
      // where his mouth rests between words: some people never quite close it, and a mouth that stands still is not talking
      Q.near += (open - Q.near) * (1 - Math.exp(-dt / .25)); Q.move += (Math.abs(open - Q.near) - Q.move) * (1 - Math.exp(-dt / .4));
      Q.low += (open - Q.low) * (1 - Math.exp(-dt / (open < Q.low ? .10 : Q.move < .013 ? 1.1 : 9)));
      const lo = Math.max(.022, Math.min(.20, Q.low + .010));
      // the size of his own talk: learned in about a second, forgotten over a quarter minute, never from a closed mouth.
      // A very quiet talker opens to .07 at most, so the size may go down to that.
      Q.peak += (Math.max(.08, lo + .05, Math.min(.5, open)) - Q.peak) * (1 - Math.exp(-dt / (open > Q.peak ? .30 : open > lo + .010 ? 2 : 14)));
      const x = clamp01((open - lo) / (Q.peak * 1.02 - lo)), want = Math.max(open * 1.05, Math.pow(x, .9) * (.80 + .20 * sstep(.35, .8, open))) * sstep(lo, lo + .024, open);
      Q.out += (want - Q.out) * (1 - Math.exp(-dt / (want > Q.out ? .020 : .030)));
      const o = clamp01(Q.out), lip = o * (1 - .7 * Math.max(w.mouthPucker, w.mouthFunnel));
      w.jawOpen = o;
      for (const sd of ['Left', 'Right']) { w['mouthLowerDown' + sd] = Math.max(w['mouthLowerDown' + sd], .62 * lip); w['mouthUpperUp' + sd] = Math.max(w['mouthUpperUp' + sd], .42 * lip * (1 - .6 * smile)); }
    }
    /** DEC 24 evening (84, 98): the Toxic Cat shows what their person feels. Smile, frown, brows and wide eyes are read stronger,
     *  and a word lifts the brows a little; a wide-open mouth stays what the rig allows. */
    function feel(w) {
      const up = (n, k) => { for (const sd of ['Left', 'Right']) w[n + sd] = clamp01((w[n + sd] || 0) * k); }, o = w.jawOpen || 0;
      up('mouthSmile', 1.35); up('mouthFrown', 1.5); up('browDown', 1.4); up('browOuterUp', 1.4); up('eyeWide', 1.4); up('noseSneer', 1.3); up('mouthStretch', 1.3);
      w.browInnerUp = clamp01((w.browInnerUp || 0) * 1.4 + .14 * o); w.mouthPucker = clamp01((w.mouthPucker || 0) * 1.2); w.mouthFunnel = clamp01((w.mouthFunnel || 0) * 1.2);
    }
    /** the 52 weights -> clamped pose parameters -> bone matrices */
    function pose(w) {
      const P = st.P, M = st.meta, Sx = st.S, TU = M.tune || {}; P.fill(0);
      for (const n in SHAPE_V) { const k = w[n] || 0; if (k > 0.001) { const v = SHAPE_V[n]; for (let i = 0; i < v.length; i++) P[i] += v[i] * k; } }
      for (let i = 0; i < PRM.length; i++) P[i] = Math.max(PRM[i][1], Math.min(PRM[i][2], P[i]));
      const g = (k) => P[PI_[k]] * (SCALED.has(k) ? Sx : 1), Bm = st.bones, set = (b, m) => Bm.set(m, b * 16);
      const jawMax = TU.jawMax || 1;
      const jaw = mul(T(g('jawX'), 0, g('jawZ')), rotAbout(M.jawPivot, 'x', g('jawAng') * jawMax + (TU.jawRest || 0))   /* (jawRest < 0: a head modelled open (Neon's snarl) closes to his closed mouth) */);
      set(B.head, I4()); set(B.hat, I4()); set(B.jaw, jaw);
      set(B.cornerR, T(g('cRx'), g('cRy'), g('cRz'))); set(B.cornerL, T(g('cLx'), g('cLy'), g('cLz')));
      set(B.upLip, T(g('upX'), g('upY'), g('upZ'))); set(B.loLip, mul(jaw, T(g('loX'), g('loY'), g('loZ'))));
      set(B.cheekR, T(g('kRx'), g('kRy'), g('kRz'))); set(B.cheekL, T(g('kLx'), g('kLy'), g('kLz')));
      set(B.nose, T(0, g('noseY'), 0));
      const bk = TU.browK || 1;
      set(B.browR, mul(T(0, g('bRy') * bk, g('bRz')), rotAbout(M.brows.R.concat([M.eyes.R.surfZ]), 'z', P[PI_.bRr] * 0.5)));
      set(B.browL, mul(T(0, g('bLy') * bk, g('bLz')), rotAbout(M.brows.L.concat([M.eyes.L.surfZ]), 'z', P[PI_.bLr] * 0.5)));
      // eyes: yaw / pitch about each ball's centre (max ~22 deg / 16 deg)
      const gy = TU.gazeYaw || 0.38, gp = TU.gazePitch || 0.28;
      for (const [s, bx, by] of [['R', 'eyeRx', 'eyeRy'], ['L', 'eyeLx', 'eyeLy']]) {
        const c = M.eyes[s].c, gz = st.gz ? st.gz[s === 'R' ? 0 : 1] : [P[PI_[bx]], P[PI_[by]]];
        set(B['eye' + s], mul(rotAbout(c, 'y', gz[0] * gy), rotAbout(c, 'x', -gz[1] * gp)));
      }
      // lids: closed = the upper edge comes down to just under the middle (-6 deg), the lower one rises to meet it; squint narrows,
      // wide lifts the upper lid; both follow his gaze up / down a little (real lids do)
      for (const [s, si] of [['R', 0], ['L', 1]]) {
        const E = M.eyes[s], c = E.c, e0 = E.open[0], el = E.open[1], cl = Math.min(1, st.lidC[si]), wide = P[PI_['wide' + s]];
        const look = st.gz ? st.gz[si][1] : 0, meet = -0.10;
        const up = (e0 - meet) * cl - 0.22 * wide * (1 - cl) - 0.12 * look * (1 - cl);
        const lo = (el + meet) * 0.55 * Math.min(1, cl * 1.15) + 0.06 * look * (1 - cl);
        const rl = E.roll || 0, rz = (m) => (rl ? mul(rotAbout(c, 'z', rl), mul(m, rotAbout(c, 'z', -rl))) : m);   // (a slanted eye: about the rolled axis)
        set(B['lidU' + s], rz(rotAbout(c, 'x', up))); set(B['lidL' + s], rz(rotAbout(c, 'x', -lo)));
      }
      // the tongue: slides forward and down out of the mouth, its segments curl the tip down; it rides the jaw
      const tg = st.tongue, TG = M.tongue, ext = TG.len * (TU.tongueExt || 1.25) * sstep(0.1, 0.85, tg), curl = (TU.tongueCurl || 0.38) * sstep(0.4, 1, tg);
      let tm = mul(jaw, T(0, (TG.lift || 0.03) * sstep(0, 0.45, tg) - 0.01 * Sx * sstep(0.5, 1, tg), ext));   // up over the lower teeth, then out
      for (let k = 0; k < 4; k++) {
        if (k > 0) tm = mul(tm, rotAbout(TG.pivots[k], 'x', curl * (k / 3)));
        set(B['t' + k], tm);
      }
      // ears (cats): follow the brows + a spring on head turns
      if (M.ears) {
        const bu = Math.max(0, (P[PI_.bRy] + P[PI_.bLy]) / 0.1), bd = Math.max(0, -(P[PI_.bRy] + P[PI_.bLy]) / 0.07);
        const ez = -0.10 * bu + 0.25 * bd, ex = 0.10 * bu - 0.4 * bd;
        const er = [M.ears.R, M.ears.L];
        set(B.earR, mul(rotAbout(er[0], 'z', st.ear.R[0] + ez), rotAbout(er[0], 'x', st.ear.R[1] + ex)));
        set(B.earL, mul(rotAbout(er[1], 'z', st.ear.L[0] - ez), rotAbout(er[1], 'x', st.ear.L[1] + ex)));
      } else { set(B.earR, I4()); set(B.earL, I4()); }
      // dangles (Neon's side hair): a softer, longer spring than the ears, swinging about each strand bunch's root (side tilt + front/back)
      if (M.dangles && M.dangles.R) {
        const D = st.dang, dr = M.dangles;
        set(B.dangR, mul(rotAbout(dr.R, 'z', D.R[0]), rotAbout(dr.R, 'x', D.R[1]))); set(B.dangL, mul(rotAbout(dr.L, 'z', D.L[0]), rotAbout(dr.L, 'x', D.L[1])));
      } else { set(B.dangR, I4()); set(B.dangL, I4()); }
      for (let b = 26; b < NB; b++) set(b, I4());
      // WHISKERS (M2): built ON the cheek bones (they ride the pads), then swung about their root by their own spring
      if (M.whiskerRoots) for (const sd of ['R', 'L']) { const r0 = M.whiskerRoots[sd], W_ = st.whs[sd]; if (!r0) continue;
        const ch = Bm.slice(B['cheek' + sd] * 16, B['cheek' + sd] * 16 + 16);
        set(B['wh' + sd], mul(ch, mul(rotAbout(r0, 'z', W_.a[0]), rotAbout(r0, 'y', W_.a[1])))); }
      // SPRING CHAINS (M2): FK down each lock (bone k = bone k-1 x its own swing about its pivot)
      if (M.chains) M.chains.forEach((C, ci) => { let m = I4(); C.bones.forEach((bn, k) => { const a = st.chs[ci][k].a;
        m = mul(m, mul(rotAbout(bn.pivot, 'z', a[0]), rotAbout(bn.pivot, 'x', a[1]))); set(bn.b, m); }); });
      st.lastW = w;
      return P;
    }
    function springs(model, dt, A, tNow) {
      const F = [model[8], model[9], model[10]], E = st.ear;
      let wy = 0, wx = 0;
      if (E.prevF && dt > 0) { wy = (F[0] - E.prevF[0]) / dt; wx = (F[1] - E.prevF[1]) / dt; }
      E.prevF = F;
      const k = 70, c = 9, bob = 0.05 * (A.bass || 0);
      for (const [a, v] of [[E.L, E.vL], [E.R, E.vR]]) {
        const tz = Math.max(-0.3, Math.min(0.3, -wy * 0.05)), tx = Math.max(-0.3, Math.min(0.3, wx * 0.06)) + bob;
        v[0] += ((tz - a[0]) * k - v[0] * c) * dt; v[1] += ((tx - a[1]) * k - v[1] * c) * dt; a[0] += v[0] * dt; a[1] += v[1] * dt;
      }
      const D = st.dang, kd = 34, cd = 5.5;   // the hair: lags the head more and settles slower (clamped: never through the face)
      for (const [a, v, sg] of [[D.L, D.vL, 1], [D.R, D.vR, -1]]) {
        const tz = Math.max(-0.22, Math.min(0.22, -wy * 0.07)), tx = Math.max(-0.18, Math.min(0.18, wx * 0.08)) + 0.6 * bob;
        v[0] += ((tz - a[0]) * kd - v[0] * cd) * dt; v[1] += ((tx - a[1]) * kd - v[1] * cd) * dt; a[0] += v[0] * dt; a[1] += v[1] * dt;
        a[0] = Math.max(-0.3, Math.min(0.3, a[0])); a[1] = Math.max(-0.25, Math.min(0.25, a[1])); void sg;
      }
      const M = st.meta, t = tNow || 0, cl = (v, m) => Math.max(-m, Math.min(m, v));
      // spring chains: each bone lags the head turn (more toward the tip), overshoots, settles; a slow idle sway keeps the hair alive
      if (M && M.chains) { if (!st.chs) st.chs = M.chains.map((C) => C.bones.map(() => ({ a: [0, 0], v: [0, 0] })));
        M.chains.forEach((C, ci) => C.bones.forEach((bn, k) => { const S = st.chs[ci][k], f = 1 + 0.6 * k, kk = C.k * (1 - 0.18 * k), cc = C.c * (1 - 0.1 * k);
          const ph = ci * 1.7 + k * 0.9, idle = C.idle[0] * f * Math.sin(t * C.idle[1] * 6.283 + ph);
          const tz = cl(-wy * 0.06 * C.gain[0] * f + idle, C.max[0]), tx = cl(wx * 0.07 * C.gain[1] * f + 0.5 * idle + 0.4 * bob, C.max[1]);
          S.v[0] += ((tz - S.a[0]) * kk - S.v[0] * cc) * dt; S.v[1] += ((tx - S.a[1]) * kk - S.v[1] * cc) * dt;
          S.a[0] = cl(S.a[0] + S.v[0] * dt, C.max[0] * 1.3); S.a[1] = cl(S.a[1] + S.v[1] * dt, C.max[1] * 1.3); })); }
      // whiskers: trail the turn (about y), flap on nods (about z), lift with a smile, twitch with the mouth
      if (M && M.whiskerRoots) { const w = st.lastW || {}, sm = Math.max(w.mouthSmileLeft || 0, w.mouthSmileRight || 0), jw = w.jawOpen || 0;
        for (const [sd, sg] of [['R', -1], ['L', 1]]) { const S = st.whs[sd];
          const tz = cl(sg * (0.16 * sm + 0.05 * jw * Math.sin(t * 23)) + wx * 0.05 + 0.015 * Math.sin(t * 1.3 + (sg > 0 ? 1 : 0)), 0.3), ty = cl(-wy * 0.08, 0.3);
          S.v[0] += ((tz - S.a[0]) * 120 - S.v[0] * 7) * dt; S.v[1] += ((ty - S.a[1]) * 90 - S.v[1] * 6) * dt; S.a[0] += S.v[0] * dt; S.a[1] += S.v[1] * dt; } }
    }
    const v3 = (a, d) => (a && a.length === 3 ? a : d);

    function draw(ctx) {
      if (st.state !== 'ready') return false;
      const { vp, model, cam, core, e, t } = ctx, A = root.VTHostSkin.audioOver ? Object.assign({}, ctx.audio, root.VTHostSkin.audioOver) : (ctx.audio || {}), M = st.meta, LK = M.look || {};
      const dt = st.t0 === null ? 1 / 30 : Math.max(1e-3, Math.min(0.1, t - st.t0)); st.t0 = t;
      root.VTHostMasks?.rigStart?.(st, core, ARKIT, OneEuro, t);
      if (!st.fit) {   // the two eyeballs onto his two (neutral) eyes, fixed: the expression is in the rig, never in the fit
        const N = core.neutral || core.coarse, eye = (a, b) => [(N[a * 3] + N[b * 3]) / 2, (N[a * 3 + 1] + N[b * 3 + 1]) / 2, (N[a * 3 + 2] + N[b * 3 + 2]) / 2];
        const eL = eye(33, 133), eR = eye(263, 362), lL = [M.eyes.at.R[0], M.eyes.at.R[1], M.eyes.R.surfZ], lR = [M.eyes.at.L[0], M.eyes.at.L[1], M.eyes.L.surfZ];
        const s = Math.hypot(eR[0] - eL[0], eR[1] - eL[1]) / Math.hypot(lR[0] - lL[0], lR[1] - lL[1]) * (ctx.scale || 1) * ((M.tune || {}).fitK || 1);
        const mid = [(eL[0] + eR[0]) / 2, (eL[1] + eR[1]) / 2, (eL[2] + eR[2]) / 2], lm = [(lL[0] + lR[0]) / 2, (lL[1] + lR[1]) / 2, (lL[2] + lR[2]) / 2];
        st.fit = new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, mid[0] - lm[0] * s, mid[1] - lm[1] * s + (ctx.lift || 0), mid[2] - lm[2] * s + (ctx.push || 0), 1]);
        st.fitS = s;
      }
      const ov = root.VTHostSkin.override || (root.VTSkinMask && root.VTSkinMask.override) || null, w = st.w;
      if (ov) { for (const n of ARKIT) w[n] = Math.max(0, Math.min(1, ov[n] || 0)); }
      else {
        const sc = scores(core, dt);
        for (const n of ARKIT) w[n] = curve(st.f[n](sc[n], dt), CURVE(n));
        w.eyeBlinkLeft = sc.eyeBlinkLeft; w.eyeBlinkRight = sc.eyeBlinkRight;
        if (st.feel) feel(w);
        root.VTHostMasks?.restrain?.(w);
        if (st.talk) speak(w, sc, dt);
      }
      const WK = root.VTHostSkin.wake && typeof root.VTHostSkin.wake === 'object' ? root.VTHostSkin.wake : null;   // DEC 11 THE OPENING: the countdown's hold on the lids and the colour (null = the mask as built)
      if (WK && Number.isFinite(WK.lid)) { const k = Math.max(0, Math.min(1, WK.lid)); w.eyeBlinkLeft = Math.max(w.eyeBlinkLeft * (1 - k), k); w.eyeBlinkRight = Math.max(w.eyeBlinkRight * (1 - k), k); }
      const lv = ctx.levels || {};
      // Face Moves can amplify a deliberate pose. Its last score cannot
      // resurrect a stale pose after the tracker has lost the mouth.
      if (!ov && (!core.rig || (st.held > .07 && st.stale < .12)))
        w.tongueOut = Math.max(w.tongueOut, Math.min(1, lv.tongue || 0));
      springs(model, dt, A, t);
      // pre-pose (the lid closure and gaze need the clamped parameters first)
      st.gz = null; st.lidC = [0, 0];
      let Pz = pose(w); const g = (k) => Pz[PI_[k]];
      st.lidC = [Math.min(1, g('lidR') + g('sqR')), Math.min(1, g('lidL') + g('sqL'))];
      const gaze = [[g('eyeRx'), g('eyeRy')], [g('eyeLx'), g('eyeLy')]];
      st.gz = ov ? gaze : root.VTHostMasks?.rigGaze?.(st, core, gaze, st.lidC, dt) || gaze;
      st.tongue += (g('tongue') - st.tongue) * Math.min(1, dt / 0.1);
      Pz = pose(w);
      const rl = Math.hypot(vp[0], vp[4], vp[8]) || 1, ul = Math.hypot(vp[1], vp[5], vp[9]) || 1, fl = Math.hypot(vp[2], vp[6], vp[10]) || 1;
      const right = [vp[0] / rl, vp[4] / rl, vp[8] / rl], up = [vp[1] / ul, vp[5] / ul, vp[9] / ul], fwd = [vp[2] / fl, vp[6] / fl, vp[10] / fl];
      const gain = ctx.gain === undefined ? 1 : ctx.gain, dbgOn = root.VTHostSkin.debug ? 1 : 0;
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      let qy = null; if (tq.ext && tq.q.length < 3) { qy = gl.createQuery(); gl.beginQuery(tq.ext.TIME_ELAPSED_EXT, qy); }
      G.bindTex(0, st.tex.base); G.bindTex(1, st.tex.orm); G.bindTex(2, st.tex.nrm);
      const P = st.prog.use(), Ey = M.eyes;
      gl.uniformMatrix4fv(gl.getUniformLocation(P.p, 'uBone[0]'), false, st.bones);
      const ball = (s) => [Ey[s].c[0], Ey[s].c[1], Ey[s].c[2], Ey[s].r];
      P.u('uModel', model).u('uViewProj', vp).u('uFit', st.fit).u('uCam', cam).u('uRight', right).u('uUp', up).u('uFwd', fwd)
        .ui('uBase', 0).ui('uOrm', 1).ui('uNrm', 2).u('uGain', gain).u('uForm', sstep(0.05, 1.0, e)).u('uTime', t).u('uDebug', dbgOn)
        .u('uBass', A.bass || 0).u('uBeat', A.beat || 0).u('uLevel', A.level || 0).u('uGlowK', (LK.glowK || 3.0) * (ctx.glowMul || 1))
        .u('uTopY', M.bbox.hi[1]).u('uBotY', M.bbox.lo[1]).u('uBox', Ey.shape === 'box' ? 1 : 0).u('uSat', LK.sat || 1).u('uVal', LK.val || 1)
        .u('uEyeR', [Ey.at.R[0], Ey.at.R[1], Ey.R.off ? 1e-4 : Ey.rx, Ey.R.off ? 1e-4 : Ey.ry]).u('uEyeL', [Ey.at.L[0], Ey.at.L[1], Ey.L.off ? 1e-4 : Ey.rx, Ey.L.off ? 1e-4 : Ey.ry])   /* (an 'off' eye: no opening) */.u('uBallR', ball('R')).u('uBallL', ball('L'))
        .u('uIris', v3(LK.iris, [1.0, 0.55, 0.1])).u('uIris2', v3(LK.iris2, [0.5, 0.12, 0.02])).u('uPupil', v3(LK.pupil, [0.01, 0.005, 0.004])).u('uSclera', v3(LK.sclera, [0.85, 0.82, 0.78]))
        .u('uLidC', v3(LK.lid, [0, 0, 0])).u('uTeeth', v3(LK.teeth, [0.86, 0.82, 0.74])).u('uTongue', v3(LK.tongue, [0.62, 0.12, 0.16])).u('uThroat', v3(LK.throat, [0.05, 0.008, 0.01]))
        .u('uKey', v3(LK.key, [1.0, 0.9, 0.82])).u('uRim1', v3(LK.rim1, [1.0, 0.2, 0.15])).u('uRim2', v3(LK.rim2, [0.6, 0.75, 1.0])).u('uSweep', v3(LK.sweep, [1.6, 0.25, 0.1])).u('uEdge', v3(LK.edge, [0, 0, 0])).u('uEdgeP', LK.edgeP || 3.0).u('uGlitter', LK.glitter || 0)
        .u('uTox', LK.tox ? [1, LK.tox.veinK || 1, LK.tox.dark || 0.2, LK.tox.cubeK || 1] : [0, 0, 0, 0]).u('uVein', v3(LK.tox && LK.tox.vein, [0.4, 1.0, 0.1])).u('uCube', v3(LK.tox && LK.tox.cube, [0.5, 1.0, 0.15])).u('uPurp', v3(LK.tox && LK.tox.purple, [0.6, 0.15, 1.0])).u('uNose', (LK.tox && LK.tox.nose) || [0, -9, 0.001]).u('uHigh', A.high || 0).u('uBolt', (LK.tox && LK.tox.bolt) || 0).u('uEarP', (LK.tox && LK.tox.ears) || [9, 9, 9, 9]).u('uWeb', (LK.tox && LK.tox.web) || [0, 0, 0, 0]).u('uClear', (LK.tox && LK.tox.clear) || 0).u('uTox2', (LK.tox && LK.tox.fx) || [0.6, 0, 0, 0])
        .u('uIrisR', LK.irisR || 0.62).u('uPupilR', LK.pupilR || 0.3).u('uPupilK', 1 / (1 + 0.25 * (A.beat || 0))).u('uEyeGlow', LK.eyeGlow === undefined ? 1.2 : LK.eyeGlow)
        .u('uPupilKind', PUPIL[LK.pupilKind || 'round'] || 0).u('uEmber', LK.ember ? 1 : 0).u('uEmberLight', LK.emberLight || 0).u('uEyeOpenR', 1 - st.lidC[0]).u('uEyeOpenL', 1 - st.lidC[1]);
      // (dev, Faceit-vs-hand sheets only: VTHostSkin.morph = Float32Array(points * 3) of bind-space offsets, another rig's baked shape)
      P.u('uWk', WK ? [1, Math.max(0, Math.min(1, +WK.life || 0)), Math.max(0, Math.min(1, +WK.spiral || 0)), Math.max(0, Math.min(2, WK.gain === undefined ? 1 : +WK.gain || 0))] : [0, 1, 0, 1]);
      if (WK) { const sk = st.sockU || (st.sockU = new Float32Array(24)); sk.fill(0); const L = Array.isArray(WK.socks) ? WK.socks : []; for (let i = 0; i < 6; i++) { const q = L[i]; if (q && q.length >= 3) { sk[i * 4] = +q[0] || 0; sk[i * 4 + 1] = +q[1] || 0; sk[i * 4 + 2] = +q[2] || 0; sk[i * 4 + 3] = Math.max(0, Math.min(3, +q[3] || 0)); } else sk[i * 4 + 1] = 99; } gl.uniform4fv(gl.getUniformLocation(P.p, 'uSock[0]'), sk); }
      // The guest follows the two animated lip bones, including jaw motion.
      // Retain the views once for this rig. Only the mask portrait reads them.
      if(!st.lips)st.lips={at:[M.mouth.c[0], M.mouth.c[1], M.mouth.z],
        upper:st.bones.subarray(B.upLip*16,B.upLip*16+16),lower:st.bones.subarray(B.loLip*16,B.loLip*16+16)};
      root.VTHostSkin.last = { name, vp: Float32Array.from(vp), model: Float32Array.from(model), fit: Float32Array.from(st.fit), lips:st.lips, rim: st.rim, at: t, snap, box: M.bbox };   // DEC 11 THE OPENING: where the mask is (the tubes plug into it)
      const mo = root.VTHostSkin.morph || null;
      if (mo !== st.moRef) { st.moRef = mo; const a = st.p0.slice(); if (mo) for (let i = 0, n = a.length / 8; i < n; i++) { a[i * 8] += mo[i * 3]; a[i * 8 + 1] += mo[i * 3 + 1]; a[i * 8 + 2] += mo[i * 3 + 2]; } gl.bindBuffer(gl.ARRAY_BUFFER, st.pvb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a); }
      gl.bindVertexArray(st.vao); gl.drawElements(gl.TRIANGLES, st.n, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
      if (qy) { gl.endQuery(tq.ext.TIME_ELAPSED_EXT); tq.q.push(qy); }
      if (tq.ext && tq.q.length) { const q0 = tq.q[0]; if (gl.getQueryParameter(q0, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(tq.ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q0, gl.QUERY_RESULT) / 1e6; tq.samples = (tq.samples || []).concat(ms).slice(-600); tq.avg = tq.avg === null ? ms : tq.avg * 0.95 + ms * 0.05; } gl.deleteQuery(q0); tq.q.shift(); } }
      st.dbg = { lid: st.lidC.map((x) => +x.toFixed(2)), base: st.blink.map((L) => +L.base.toFixed(2)), gaze: st.gz.map((v) => v.map((x) => +x.toFixed(2))), gap: st.dbgGap, top: Object.entries(w).filter(([, v]) => v > 0.25).map(([k, v]) => k + ' ' + v.toFixed(2)).slice(0, 8), tongue: +st.tongue.toFixed(2), jaw: +g('jawAng').toFixed(3) };
      return true;
    }
    /** DEC 11 THE OPENING: each point (mask units) -> the nearest point of the head's own skin (part 0, all on the head bone), pushed out a hair along its normal */
    function snap(pts) {
      if (!st.p0 || !st.vf0 || !Array.isArray(pts)) return null;
      const P0 = st.p0, nV = P0.length / 8;
      return pts.map((q) => { let bi = -1, bd = Infinity; for (let i = 0; i < nV; i++) { if (st.vf0[i * 4] !== 0 || st.vb0[i * 4] !== 0 || st.vw0[i * 4] < 250) continue; const dx = P0[i * 8] - q[0], dy = P0[i * 8 + 1] - q[1], dz = P0[i * 8 + 2] - q[2], d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = i; } }
        if (bi < 0) return q.slice(0, 3); const o = 0.01; return [P0[bi * 8] + P0[bi * 8 + 3] * o, P0[bi * 8 + 1] + P0[bi * 8 + 4] * o, P0[bi * 8 + 2] + P0[bi * 8 + 5] * o]; });
    }
    const pct = (a, p) => { if (!a || !a.length) return null; const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3); };
    return { draw, snap, state: () => st.state, stats: () => ({ state: st.state, name, tris: st.n / 3, gpuMs: tq.avg === null ? (tq.ext ? 'pending' : 'no timer ext') : +tq.avg.toFixed(3), gpuP50: pct(tq.samples, 0.5), gpuP95: pct(tq.samples, 0.95), fit: st.fitS, ...st.dbg }) };
  }
  root.VTHostSkin = { create, program, rimOf, ARKIT, SHAPES, NAMES: ['conjure', 'neoncat', 'toxiccat'] };   // .override (pose by ARKit name), .debug (bone colours)
})(typeof globalThis !== 'undefined' ? globalThis : self);
