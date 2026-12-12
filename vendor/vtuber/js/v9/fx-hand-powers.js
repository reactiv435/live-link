// DEC 9 HANDS, V2 (Dec 11): THE POWERS, re-rendered. A hand effect of the hands layer (js/v9/mask-hands.js), name
// 'hand-powers'. What fires is decided by js/v9/hand-powers.js (the gesture -> action map, the host's; unchanged);
// this file is the light. Direction: RAVE culture (LED gloving, poi, fire bending, lasers) at a pro real-time VFX bar.
// The techniques and their sources: docs/HANDS-VFX-V2.md.
//
// HOW IT IS MADE (v2):
//   FLUID   a 2D stable-fluids solver on the graphics card (Stam 1999 / Harris, GPU Gems ch. 38; the WebGL layout of
//           Dobryakov's solver): velocity advection, BUOYANCY from temperature, VORTICITY CONFINEMENT (the curls that make
//           fire lick), a Jacobi pressure solve. Fire is TEMPERATURE in that fluid, coloured by a blackbody-style ramp
//           (crimson -> orange -> white-hot, HDR); cooled fire leaves SOOT that darkens what is behind it.
//   PARTICLES  a GPGPU particle system (state in float textures, ping-pong, MRT): up to 131k particles at the high
//           tier. Embers ride the fluid's own velocity, sparks fall, charge motes spiral into the fist, shrapnel streaks,
//           chrome glitter flakes glint, galaxy stars orbit. Each is a velocity-stretched streak (motion blur), its
//           brightness conserved over the streak.
//   RIBBONS LED gloves and poi write Catmull-Rom ribbons with a width taper, a white-hot core in a coloured sheath, and
//           strobe gaps on the kick.
//   FLARES  every hot light gets a core, a glow and an ANAMORPHIC streak (the horizontal flare of a cinema lens).
//   DISTORT the Mask's scene is resolved and redrawn displaced: heat haze over fire, the shockwave's refracting front
//           (with a chromatic split), the charge bending space toward the fist.
//   LIGHT   the hottest lights (palm flame, charge core, blasts, poi heads, the orb) are handed to the Mask's face
//           points (lights()): the face is LIT by his hands.
// Everything is on the music: F.au.kick widens and strobes the lights, F.au.hitNow (the drop) bursts from the hands.
// Tiers: VTHandPowersFx.setTier('high' | 'med') before the effect is made (the board / the render tool's --tier).
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const PW = root.VTHandPowers;
  const HERE = (() => { try { const s = root.document && root.document.currentScript && root.document.currentScript.src; return s ? s.replace(/js\/v9\/[^/]*$/, 'mask/v9/') : 'mask/v9/'; } catch (e) { return 'mask/v9/'; } })();
  const listeners = [], shared = { map: null, mapV: 0, queue: [], qn: 0, glove: null, gloveV: 0, tier: 'high', transparent: null };      // (v3: versioned, so the Mask's effect and a camera-mode one BOTH hear a change)
  const TIERS = {
    high: { pw: 512, ph: 256, fluid: 3, jacobi: 18, fx: 1, sprites: 4096, rate: 1.0, swirl: 1.0 },        // 131 072 particles, fluid at a third (360 x 640), the light buffer at full size; v3: 4096 authored sprites
    med: { pw: 256, ph: 192, fluid: 4, jacobi: 12, fx: 2, sprites: 1600, rate: 0.6, swirl: 0.6 },         //  49 152 particles, fluid at a quarter, the light buffer at half size; v3: 1600 sprites, 60 % of the emission
  };

  // ---------------------------------------------------------------- programs
  const NOISE = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 3.7); a *= 0.5; } return s; }
  float fbm2(vec2 p) { return vn(p) * 0.65 + vn(p * 2.03 + vec2(17.1, 3.7)) * 0.35; }
  vec2 curl(vec2 p) { float e = 0.07; return vec2(fbm2(p + vec2(0.0, e)) - fbm2(p - vec2(0.0, e)), fbm2(p - vec2(e, 0.0)) - fbm2(p + vec2(e, 0.0))) / (2.0 * e); }`;
  // fire: temperature -> light (HDR, linear). Deep crimson at the cool edge, orange body, a white-hot heart (the house colours)
  const RAMP = `
  vec3 fireRamp(float t) {
    vec3 c = vec3(0.55, 0.012, 0.006) * smoothstep(0.03, 0.26, t);
    c = mix(c, vec3(1.9, 0.10, 0.025), smoothstep(0.22, 0.55, t));
    c = mix(c, vec3(3.4, 0.95, 0.16), smoothstep(0.50, 0.95, t));
    c = mix(c, vec3(7.0, 5.2, 3.4), smoothstep(0.92, 1.65, t));
    return c;
  }`;

  // ---- the fluid (all full-screen triangles on the fluid grid; velocity in texels / s, as Dobryakov's solver)
  const FL_ADV = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o;
  uniform sampler2D uVel, uSrc, uTemp; uniform vec2 uTx; uniform float uDt, uDiss, uBuoy, uMode, uT, uA, uCool;
  ${NOISE}
  void main() {
    vec2 v = texture(uVel, vUv).xy, c = vUv - uDt * v * uTx;
    vec4 s = texture(uSrc, c);
    if (uMode < 0.5) {                                   // velocity: it fades a little, and heat rises
      vec2 w = s.xy / (1.0 + uDiss * uDt); float T = texture(uTemp, vUv).r;
      w.y += uBuoy * T * uDt;
      o = vec4(w, 0.0, 1.0);
    } else {                                              // temperature (r) cools unevenly, the unevenness travelling with it; soot (g) is what cooled fire leaves
      vec2 p = (vUv * 2.0 - 1.0) * vec2(uA, 1.0);
      float cool = uCool * (0.20 + 1.6 * vn(p * 4.5 + vec2(0.0, -uT * 2.2)) + 0.9 * vn(p * 11.0 + vec2(uT * 0.7, -uT * 5.0)));
      float T = max(0.0, s.r * exp(-uDt * 0.9) - uDt * cool);
      float soot = s.g * exp(-uDt * 0.9) + (s.r - T) * 0.35;
      o = vec4(T, min(soot, 2.0), 0.0, 1.0);
    }
  }`;
  const FL_CURL = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uVel; uniform vec2 uTx;
  void main() { float L = texture(uVel, vUv - vec2(uTx.x, 0.0)).y, R = texture(uVel, vUv + vec2(uTx.x, 0.0)).y, T = texture(uVel, vUv + vec2(0.0, uTx.y)).x, B = texture(uVel, vUv - vec2(0.0, uTx.y)).x; o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0); }`;
  const FL_VORT = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uVel, uCurl; uniform vec2 uTx; uniform float uDt, uK;
  void main() {
    float L = texture(uCurl, vUv - vec2(uTx.x, 0.0)).x, R = texture(uCurl, vUv + vec2(uTx.x, 0.0)).x, T = texture(uCurl, vUv + vec2(0.0, uTx.y)).x, B = texture(uCurl, vUv - vec2(0.0, uTx.y)).x, C = texture(uCurl, vUv).x;
    vec2 f = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); f /= length(f) + 1e-4; f *= uK * C; f.y = -f.y;
    o = vec4(clamp(texture(uVel, vUv).xy + f * uDt, -1500.0, 1500.0), 0.0, 1.0);
  }`;
  const FL_DIV = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uVel; uniform vec2 uTx;
  void main() {
    vec2 C = texture(uVel, vUv).xy; float L = texture(uVel, vUv - vec2(uTx.x, 0.0)).x, R = texture(uVel, vUv + vec2(uTx.x, 0.0)).x, T = texture(uVel, vUv + vec2(0.0, uTx.y)).y, B = texture(uVel, vUv - vec2(0.0, uTx.y)).y;
    if (vUv.x - uTx.x < 0.0) L = -C.x; if (vUv.x + uTx.x > 1.0) R = -C.x; if (vUv.y + uTx.y > 1.0) T = -C.y; if (vUv.y - uTx.y < 0.0) B = -C.y;
    o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
  }`;
  const FL_PRES = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uP, uDiv; uniform vec2 uTx; uniform float uKeep;
  void main() {
    if (uKeep > 0.0) { o = vec4(texture(uP, vUv).x * uKeep, 0.0, 0.0, 1.0); return; }
    float L = texture(uP, vUv - vec2(uTx.x, 0.0)).x, R = texture(uP, vUv + vec2(uTx.x, 0.0)).x, T = texture(uP, vUv + vec2(0.0, uTx.y)).x, B = texture(uP, vUv - vec2(0.0, uTx.y)).x;
    o = vec4((L + R + B + T - texture(uDiv, vUv).x) * 0.25, 0.0, 0.0, 1.0);
  }`;
  const FL_GRAD = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uP, uVel; uniform vec2 uTx;
  void main() { float L = texture(uP, vUv - vec2(uTx.x, 0.0)).x, R = texture(uP, vUv + vec2(uTx.x, 0.0)).x, T = texture(uP, vUv + vec2(0.0, uTx.y)).x, B = texture(uP, vUv - vec2(0.0, uTx.y)).x; o = vec4(texture(uVel, vUv).xy - vec2(R - L, T - B), 0.0, 1.0); }`;
  // a splat: a soft capsule from a to b (frame units) that adds velocity (mode 0) or raises temperature / soot (mode 1, MAX blend)
  const VS_SPL = `#version 300 es
  layout(location=0) in vec4 aAB; layout(location=1) in vec4 aR; layout(location=2) in vec4 aV;
  uniform float uA; out vec2 vP; out vec4 vAB, vV; out float vR;
  void main() {
    vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)), lo = min(aAB.xy, aAB.zw) - aR.x * 2.2, hi = max(aAB.xy, aAB.zw) + aR.x * 2.2;
    vP = mix(lo, hi, q); vAB = aAB; vV = aV; vR = aR.x;
    gl_Position = vec4(vP.x / uA, vP.y, 0.0, 1.0);
  }`;
  const FS_SPL = `#version 300 es
  precision highp float; in vec2 vP; in vec4 vAB, vV; in float vR; out vec4 o; uniform float uMode;
  void main() {
    vec2 pa = vP - vAB.xy, ba = vAB.zw - vAB.xy; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0.0, 1.0), d = length(pa - ba * h) / vR;
    float w = exp(-d * d * 2.2);
    o = uMode < 0.5 ? vec4(vV.xy * w, 0.0, 0.0) : vec4(vV.z * w, vV.w * w, 0.0, 0.0);
  }`;

  // ---- the particles: state A = (x, y, vx, vy) frame units; B = (age, life, type + size / 10, param)
  const PT_UPD = `#version 300 es
  precision highp float; precision highp sampler2D; in vec2 vUv;
  layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;
  uniform sampler2D uPA, uPB, uVel; uniform int uW, uNE; uniform float uDt, uT, uHead, uN, uSeed, uA, uFluidK;
  uniform vec4 uE0[24], uE1[24], uE2[24], uE3[24]; uniform float uEC[25];
  uniform vec4 uAttr[2], uRing[4], uWind[2];
  ${NOISE}
  float hh(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    ivec2 ij = ivec2(gl_FragCoord.xy); float idx = float(ij.y * uW + ij.x);
    vec4 A = texelFetch(uPA, ij, 0), B = texelFetch(uPB, ij, 0);
    float rel = mod(idx - uHead + uN, uN);
    if (uNE > 0 && rel < uEC[uNE]) {
      int e = 0; for (int i = 0; i < 24; i++) { if (i >= uNE) break; if (rel >= uEC[i] && rel < uEC[i + 1]) { e = i; break; } }
      vec4 e0 = uE0[e], e1 = uE1[e], e2 = uE2[e], e3 = uE3[e];
      float s = idx * 0.6180339 + uSeed, r1 = hh(s * 1.37 + 0.11), r2 = hh(s * 7.13 + 3.7), r3 = hh(s * 3.11 + 9.1), r4 = hh(s * 5.71 + 1.9), r5 = hh(s * 2.37 + 7.7);
      float base = length(e1.xy), an = (base > 1e-5 ? atan(e1.y, e1.x) : r2 * 6.2831853) + (r1 - 0.5) * e1.w;
      float sp = base * (0.75 + 0.5 * r3) + e1.z * r4;
      vec2 p = mix(e0.xy, e0.zw, r5); float ja = r3 * 6.2831853; p += vec2(cos(ja), sin(ja)) * e3.x * sqrt(r2);
      vec2 v = vec2(cos(an), sin(an)) * sp + e3.zw * (p - mix(e0.xy, e0.zw, r5));      // (e3.zw: an extra push away from the spawn line, by the jitter: a radial burst from a disc)
      oA = vec4(p, v); oB = vec4(0.0, mix(e2.x, e2.y, r1 * r4 + (1.0 - r1) * r2), e2.z + clamp(e3.y, 0.0, 9.9) * 0.1, e2.w);
      return;
    }
    if (B.x >= B.y) { oA = A; oB = B; return; }
    int ty = int(B.z); vec2 p = A.xy, v = A.zw; float age = B.x + uDt;
    vec2 fv = texture(uVel, vec2(p.x / (2.0 * uA) + 0.5, p.y * 0.5 + 0.5)).xy * uFluidK;
    vec2 cn = curl(p * 2.6 + vec2(0.0, -uT * 0.35) );
    float drag = 1.0, grav = 0.0, follow = 0.0, turb = 0.0;
    if (ty == 0) { drag = 0.9; grav = 0.35; follow = 3.0; turb = 2.4; }                  // ember: it rides the fire
    else if (ty == 1) { drag = 1.3; grav = -2.3; follow = 0.5; turb = 0.2; }             // spark: thrown, it falls
    else if (ty == 2) { drag = 1.6; turb = 0.3; }                                         // charge mote
    else if (ty == 3) { drag = 1.5; turb = 0.55; follow = 0.6; }                          // dust of light, drifting
    else if (ty == 4) { drag = 2.2; grav = -1.1; follow = 0.3; turb = 0.1; }             // shrapnel
    else if (ty == 5) { drag = 2.4; grav = -0.75; turb = 1.3; follow = 0.4; }            // a glitter flake: it flutters down
    else if (ty == 6) { drag = 2.8; grav = -0.25; turb = 0.5; follow = 0.3; }            // LED dust
    else if (ty == 7) { drag = 0.0; }                                                     // a star of the galaxy
    v += (fv - v) * (1.0 - exp(-uDt * follow));
    v += cn * turb * uDt; v.y += grav * uDt; v *= exp(-uDt * drag);
    if (ty == 2) {                                                                        // pulled into the fist on a tightening spiral
      vec2 d = uAttr[0].xy - p; float r = length(d) + 1e-4; vec2 n = d / r, tg = vec2(-n.y, n.x);
      v += (n * uAttr[0].z * (1.0 + 0.6 / (r + 0.05)) + tg * uAttr[0].z * 0.55 / (r + 0.15)) * uDt;
      if (r < 0.022 || uAttr[0].w < 0.5) age = max(age, B.y - (uAttr[0].w < 0.5 ? 0.25 : 0.0));
    } else if (ty == 7) {                                                                 // orbits the galaxy's heart, on a tilted disc (the nearer, the faster)
      vec2 d = p - uAttr[1].xy; vec2 dd = vec2(d.x, d.y / 0.58); float r = length(dd) + 1e-4, R = uAttr[1].z;
      vec2 tg = vec2(-dd.y, dd.x) / r; tg.y *= 0.58;
      vec2 want = tg * (1.25 * R / (0.18 * R + r)) * (0.6 + 0.4 * uAttr[1].w) - d * 0.12;
      v += (want - v) * (1.0 - exp(-uDt * 6.0));
      if (uAttr[1].w < 0.01) age = max(age, B.y - 0.3);
    } else if (ty == 5 || ty == 3) v += cn * 0.4 * uDt;
    for (int i = 0; i < 4; i++) {                                                         // a shockwave's front throws everything it passes
      if (uRing[i].w <= 0.0) continue;
      vec2 d = p - uRing[i].xy; float r = length(d) + 1e-4, e = (r - uRing[i].z) / 0.07;
      v += d / r * uRing[i].w * exp(-e * e) * 9.0 * uDt;
    }
    for (int i = 0; i < 2; i++) { vec2 d = p - uWind[i].xy; v += uWind[i].zw * exp(-dot(d, d) / 0.012) * 3.0 * uDt; }      // his hands push the air
    p += v * uDt;
    if (abs(p.x) > uA + 0.3 || abs(p.y) > 1.3) age = B.y;
    oA = vec4(p, v); oB = vec4(age, B.y, B.z, B.w);
  }`;
  const PT_VS = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform sampler2D uPA, uPB; uniform int uW; uniform float uA, uT, uRave, uStretch, uPx; uniform vec3 uPal[6];
  out vec2 vQ; out vec3 vC; out vec3 vK;
  vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
  ${RAMP}
  void main() {
    int id = gl_InstanceID; ivec2 ij = ivec2(id % uW, id / uW);
    vec4 B = texelFetch(uPB, ij, 0);
    if (B.x >= B.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec4 A = texelFetch(uPA, ij, 0);
    float u = clamp(B.x / B.y, 0.0, 1.0); int ty = int(B.z); float sk = fract(B.z) * 10.0, pr = B.w, h = fract(sin(float(id) * 12.9898) * 43758.5453);
    vec3 pal = uPal[int(clamp(pr, 0.0, 5.0))];
    if (uRave > 0.0 && ty != 0 && ty != 4) pal = mix(pal, hue(fract(uT * 0.3 + h)) * 1.2, uRave);
    float w = 0.0018, st = 1.0, shape = 0.0; vec3 c = vec3(0.0); float fin = smoothstep(0.0, 0.04, u);
    if (ty == 0) { float T = pr * pow(1.0 - u, 1.2) * (0.75 + 0.5 * h); c = fireRamp(T) * 0.38 * (0.6 + 0.8 * step(0.82, h)); w = 0.0020; st = 0.45; }
    else if (ty == 1) { c = mix(vec3(6.0, 4.8, 3.6), mix(vec3(3.2, 0.95, 0.16), vec3(1.4, 0.05, 0.02), smoothstep(0.35, 1.0, u)), smoothstep(0.0, 0.35, u)) * (1.0 - u * u) * mix(0.12, 1.0, smoothstep(0.0, 0.22, u)); if (pr > 0.5) c = mix(c, pal * 3.0 * (1.0 - u), 0.6); w = 0.0016; st = 1.6; }
    else if (ty == 2) { c = pal * (0.55 + 2.2 * u * u) * fin; w = 0.0024; st = 0.5; }
    else if (ty == 3) { c = pal * (0.35 + 1.6 * pow(0.5 + 0.5 * sin(uT * (3.0 + 7.0 * h) + h * 60.0), 6.0)) * sin(3.14159 * u); w = 0.0020; st = 0.6; }
    else if (ty == 4) { c = mix(vec3(5.0, 3.6, 2.4), mix(vec3(2.6, 0.55, 0.10), vec3(1.4, 0.04, 0.02), smoothstep(0.2, 0.8, u)), smoothstep(0.0, 0.15, u)) * (1.0 - u); w = 0.0022; st = 2.2; }
    else if (ty == 5) { float gl = pow(abs(sin(uT * (5.0 + 9.0 * h) + h * 40.0)), 22.0); c = pal * (0.16 + 9.0 * gl) * (1.0 - smoothstep(0.75, 1.0, u)); w = 0.0042; st = 0.15; shape = 1.0; }
    else if (ty == 6) { c = pal * 2.4 * (1.0 - u) * (1.0 - u) * mix(0.15, 1.0, smoothstep(0.0, 0.2, u)); w = 0.0015; st = 1.0; }
    else { c = pal * (0.8 + 2.2 * h * h) * fin * (1.0 - smoothstep(0.85, 1.0, u)) * (0.75 + 0.25 * sin(uT * (4.0 + 6.0 * h) + h * 30.0)); w = 0.0012 + 0.0024 * h * h * h; st = 0.8; }
    w *= sk * (0.7 + 0.6 * h);
    vec2 v = A.zw; float sp = length(v); vec2 dir = sp > 1e-5 ? v / sp : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
    if (shape > 0.5) { float a = uT * (3.0 + 8.0 * h) + h * 20.0; dir = vec2(cos(a), sin(a)); nrm = vec2(-dir.y, dir.x * (0.2 + 0.8 * abs(cos(a * 1.3)))); }
    float wpx = max(w, uPx * 0.7), hl = 0.5 * sp * uStretch * st;
    c *= (w * w) / (wpx * wpx);                                            // a light smaller than a pixel keeps its energy
    c *= mix(1.0, wpx / (wpx + hl), 0.65);                                 // a streak spreads its light (motion blur, not more light)
    vec2 q = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 2.0 - 1.0);
    vec2 ctr = A.xy - dir * hl, P = ctr + dir * q.x * (hl + wpx * 2.0) + nrm * q.y * wpx * 2.0;
    vQ = vec2(q.x * (hl + wpx * 2.0), q.y * wpx * 2.0) / wpx; vK = vec3(hl / wpx, shape, 0.0); vC = c;
    gl_Position = vec4(P.x / uA, P.y, 0.0, 1.0);
  }`;
  const PT_FS = `#version 300 es
  precision highp float; in vec2 vQ; in vec3 vC; in vec3 vK; out vec4 o;
  void main() {
    float d;
    if (vK.y > 0.5) d = (abs(vQ.x) + abs(vQ.y)) * 0.9; else d = length(vec2(max(abs(vQ.x) - vK.x, 0.0), vQ.y));
    float a = exp(-d * d * 1.6) * (1.0 - smoothstep(1.4, 2.0, d)) + 0.8 * exp(-d * d * 9.0);
    o = vec4(vC * a, 1.0);
  }`;

  // ---- ribbons (LED trails, the whip, lightning, tethers): x, y, across, along | r, g, b, a
  const RB_VS = `#version 300 es
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform float uA; out vec4 vC; out vec2 vU;
  void main() { gl_Position = vec4(aP.x / uA, aP.y, 0.0, 1.0); vC = aC; vU = aP.zw; }`;
  const RB_FS = `#version 300 es
  precision highp float; in vec4 vC; in vec2 vU; out vec4 o;
  void main() { float u = abs(vU.x); float a = exp(-u * u * 4.0) * 0.75 + 0.6 * exp(-u * u * 22.0); vec3 core = vec3(1.0, 0.93, 0.85) * exp(-u * u * 70.0) * 2.4 * vU.y; a *= 1.0 - smoothstep(0.85, 1.0, u); o = vec4((vC.rgb * a + core) * vC.a, 1.0); }`;
  // ---- flares: core + glow + an anamorphic streak (instanced quads; x, y, size, kind | r, g, b, k)
  const FL_VS = `#version 300 es
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform float uA; out vec2 vQ; out vec4 vC; out float vK;
  void main() { vec2 q = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 2.0 - 1.0) * vec2(9.0, 3.2); vQ = q; vC = aC; vK = aP.w; vec2 P = aP.xy + q * aP.z; gl_Position = vec4(P.x / uA, P.y, 0.0, 1.0); }`;
  const FL_FS = `#version 300 es
  precision highp float; in vec2 vQ; in vec4 vC; in float vK; out vec4 o;
  void main() {
    float r = length(vQ);
    float core = exp(-r * r * 3.0) * 2.6, glow = exp(-r * 1.25) * 0.35, streak = exp(-abs(vQ.y) * 10.0) * exp(-abs(vQ.x) * 0.42) * 0.9 * (1.0 - vK * 0.7);
    float ring = exp(-pow((r - 2.6) * 3.5, 2.0)) * 0.05 * (1.0 - vK);
    vec3 c = vC.rgb * (glow + streak + ring) + mix(vC.rgb, vec3(1.0, 0.95, 0.9), 0.75) * core;
    o = vec4(c * vC.a, 1.0);
  }`;
  // ---- the distortion: the scene drawn again, displaced (heat haze, the shockwave's front, the charge's pull), soot darkens it
  const FS_DIST = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uCopy, uTemp; uniform float uA, uT, uHaze; uniform vec2 uFTx;
  uniform vec4 uRing[4], uCore, uImp; uniform float uEdge;
  ${NOISE}
  void main() {
    vec2 p = (vUv * 2.0 - 1.0) * vec2(uA, 1.0), off = vec2(0.0); float chroma = 0.0;
    vec4 tc = texture(uTemp, vUv); float T = tc.r;
    if (uHaze > 0.0) {
      float Tl = texture(uTemp, vUv - vec2(uFTx.x * 2.0, 0.0)).r, Tr = texture(uTemp, vUv + vec2(uFTx.x * 2.0, 0.0)).r, Tb = texture(uTemp, vUv - vec2(0.0, uFTx.y * 2.0)).r, Tt = texture(uTemp, vUv + vec2(0.0, uFTx.y * 2.0)).r;
      vec2 n = vec2(fbm2(p * 18.0 + vec2(0.0, -uT * 6.0)), fbm2(p * 18.0 + vec2(5.2, -uT * 6.0 + 1.3))) - 0.5;
      off += (vec2(Tr - Tl, Tt - Tb) * 0.010 + n * 0.012 * min(T, 1.5)) * uHaze;
    }
    for (int i = 0; i < 4; i++) {
      if (uRing[i].w <= 0.0) continue;
      vec2 d = p - uRing[i].xy; float r = length(d) + 1e-4, e = (r - uRing[i].z) / 0.045;
      float k = exp(-e * e) * uRing[i].w; off += d / r * k * 0.045 * (e < 0.0 ? 1.0 : -0.35); chroma += k;
    }
    if (uCore.w > 0.0) { vec2 d = p - uCore.xy; float r2 = dot(d, d), R = uCore.z * 3.2; off += d * uCore.w * 0.55 * exp(-r2 / (R * R)); }
    vec2 duv = off / vec2(2.0 * uA, 2.0);
    vec3 c;
    if (chroma > 0.02) { float s = min(chroma, 1.5) * 0.004; c = vec3(texture(uCopy, vUv + duv * (1.0 + s * 90.0)).r, texture(uCopy, vUv + duv).g, texture(uCopy, vUv + duv * (1.0 - s * 90.0)).b); }
    else c = texture(uCopy, vUv + duv).rgb;
    c *= 1.0 - clamp(tc.g * 0.42, 0.0, 0.7);                                   // soot: the smoke of the fire hides what is behind it
    if (uImp.z > 0.0) {                                                        // V3: the IMPACT FRAME (anime): the picture goes to stark bands, speed lines rush to the hit
      vec2 d = p - uImp.xy; float l = dot(c, vec3(0.3, 0.6, 0.1)), an = atan(d.y, d.x);
      vec3 post = l > 0.22 ? vec3(4.2, 3.7, 3.2) : (l > 0.05 ? vec3(1.5, 0.03, 0.03) : vec3(0.0));
      float lines = step(0.70, vn(vec2(an * 40.0, 1.7))) * smoothstep(0.18, 0.9, length(d));
      post = mix(post, vec3(0.0), lines * 0.9);
      c = mix(c, post, uImp.z);
    }
    c *= 1.0 - 0.65 * uImp.w;
    if (uEdge > 0.0) { vec2 e = vUv * 2.0 - 1.0; c += vec3(0.9, 0.02, 0.018) * uEdge * smoothstep(0.82, 1.02, max(abs(e.x), abs(e.y)));      // (camera mode, capped flash: the hit pulses the frame's EDGE, never his face)
    }                                                  // V3: the drop's breath in (anticipation): the picture dims
    c = (c.r == c.r && c.g == c.g && c.b == c.b) ? min(max(c, vec3(0.0)), vec3(512.0)) : texture(uCopy, vUv).rgb;      // (a half-float Inf/NaN from the scene's hottest lines must not turn black here)
    o = vec4(c, 1.0);
  }`;
  // ---- onto the scene, added: the light buffer, the fire (temperature -> ramp), the shapes of light (rings, beams, orb, the charge's core)
  const FS_COMP = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFx, uTemp; uniform vec2 uFTx;
  uniform float uA, uT, uFlash, uRave, uKick, uFireK; uniform vec3 uFa, uFb, uFc; uniform vec4 uOrb, uCore, uGal;
  uniform vec4 uRing[4]; uniform vec4 uBeam[2]; uniform vec2 uBeamK[2];
  ${NOISE}
  ${RAMP}
  vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
  void main() {
    vec2 p = (vUv * 2.0 - 1.0) * vec2(uA, 1.0);
    vec3 c = texture(uFx, vUv).rgb;
    if (uFireK > 0.0) {
      // the fire: the fluid's temperature, cut into TONGUES. A curl-warped noise stretched upright climbs with the flame;
      // where it is low the flame is torn open (dark gaps between licking tongues), the tongues thin and part as they rise
      // and cool. The colour is a blackbody ramp: deep crimson edges -> orange -> yellow, white only at the hottest root.
      vec2 cw = curl(p * 3.0 + vec2(0.0, -uT * 1.1)) * 0.05;
      vec2 wq = p * 7.0 + vec2(0.0, -uT * 3.2); vec2 warp = (vec2(fbm2(wq), fbm2(wq + vec2(5.2, 1.3))) - 0.5) * 0.018 + cw / vec2(2.0 * uA, 2.0);
      vec2 bt = uFTx * 1.6; vec2 q0 = vUv + warp;
      float T = 0.4 * texture(uTemp, q0).r + 0.15 * (texture(uTemp, q0 + vec2(bt.x, 0.0)).r + texture(uTemp, q0 - vec2(bt.x, 0.0)).r + texture(uTemp, q0 + vec2(0.0, bt.y)).r + texture(uTemp, q0 - vec2(0.0, bt.y)).r);
      vec2 tq = vec2((p.x + cw.x * 3.0) * 11.0, p.y * 2.6 - uT * 4.2);
      float r1 = 1.0 - abs(fbm(tq) * 2.0 - 1.0), r2 = 1.0 - abs(vn(tq * vec2(2.1, 2.6) + vec2(3.1, -uT * 2.6)) * 2.0 - 1.0);
      float tongue = r1 * r1 * 0.7 + r2 * r2 * 0.3;                      // RIDGED: thin bright crests (the licks) with dark between them
      float open = smoothstep(0.22, 0.58, tongue + (T - 0.75) * 0.6);
      float Tt = T * open;
      vec3 f = vec3(0.55, 0.008, 0.005) * smoothstep(0.04, 0.20, Tt);
      f = mix(f, vec3(1.7, 0.06, 0.02), smoothstep(0.16, 0.50, Tt));
      f = mix(f, vec3(2.3, 0.45, 0.05), smoothstep(0.48, 0.90, Tt));
      f = mix(f, vec3(2.9, 1.25, 0.18), smoothstep(0.90, 1.30, Tt));
      f = mix(f, vec3(5.0, 3.8, 2.4), smoothstep(1.45, 1.90, Tt));
      if (uRave > 0.0) f = mix(f, hue(fract(uT * 0.15 + p.y * 0.25)) * dot(f, vec3(0.4, 0.4, 0.2)) * 1.4, uRave * 0.8);
      c += (uFireK < 0.5 ? vec3(dot(f, vec3(0.5, 0.35, 0.15))) * vec3(0.9, 0.05, 0.04) : f) * uFireK;      // (v3 polish: as an underglow it is a faint crimson heat shimmer under the authored fire)
    }
    for (int i = 0; i < 4; i++) {                                         // the shockwave: a white front split into its colours at the edge, a hot body behind
      float k = uRing[i].w; if (k <= 0.0) continue;
      vec2 d = p - uRing[i].xy; float r = length(d), an = atan(d.y, d.x), rr = uRing[i].z * (1.0 + 0.035 * (vn(vec2(an * 6.0, uT * 4.0 + float(i))) - 0.5));
      vec3 e = vec3(r - rr - 0.006, r - rr, r - rr + 0.006);
      vec3 front = exp(-e * e * 9000.0) * 3.6 + exp(-e * e * 600.0) * 0.8;
      float wave = exp(-e.y * e.y * 90.0) * 0.9;
      c += uFa * wave * k * 1.4;
      float body = smoothstep(-0.26, 0.0, e.y) * step(e.y, 0.0) * 0.30 * (0.35 + vn(vec2(an * 11.0, r * 9.0 - uT * 5.0)));
      c += (front * mix(vec3(1.0, 0.92, 0.86), uFb, 0.25) + uFa * body) * k;
    }
    for (int i = 0; i < 2; i++) {                                         // the laser: a white core in a crimson sheath, two strands winding, a haze
      float k = uBeamK[i].x; if (k <= 0.0) continue;
      vec2 d = p - uBeam[i].xy, dir = uBeam[i].zw; float al = dot(d, dir), sd = d.x * dir.y - d.y * dir.x, pe = abs(sd);
      if (al < 0.0) continue;
      float w = 0.030 * (1.0 + 0.6 * uBeamK[i].y), st = 0.6 + 0.8 * vn(vec2(al * 16.0 - uT * 30.0, float(i) * 7.0));
      float wob = (vn(vec2(al * 7.0 - uT * 14.0, 3.0 + float(i))) - 0.5) * w * 1.4, pw = abs(sd - wob);
      float core = exp(-pe * pe / (w * w * 0.06)), sheath = exp(-pw * pw / (w * w * 1.8)), haze = exp(-pe / 0.16) * 0.22;
      float hx = sin(al * 21.0 - uT * 34.0) * w * 2.2, strand = exp(-pow((sd - hx) / (w * 0.35), 2.0)) + exp(-pow((sd + hx) / (w * 0.35), 2.0));
      c += (uFc * core * 7.0 + uFa * sheath * 3.0 * st + uFb * strand * 0.8 * st + uFa * haze) * k * smoothstep(0.0, 0.02, al);
    }
    if (uGal.w > 0.0) {                                                   // the galaxy: a filled spiral disc (two log-spiral arms, dust lanes, a white-hot bulge), tilted
      vec2 d = (p - uGal.xy) / uGal.z; d.y /= 0.58; float r = length(d) + 1e-4, an = atan(d.y, d.x), sw = an + log(r) * 2.4 - uT * 0.9;
      float arm = pow(0.5 + 0.5 * cos(2.0 * sw), 3.0), lane = pow(0.5 + 0.5 * cos(2.0 * sw + 1.1), 10.0);
      vec2 q = vec2(cos(an - uT * 0.5), sin(an - uT * 0.5)) * r * 5.0; float n = fbm(q + vec2(3.7, 1.2)), mottle = 0.6 + 0.8 * n;
      float disc = exp(-r * 2.3) * smoothstep(1.15, 0.6, r), dens = disc * (0.25 + 1.6 * arm * mottle) * (1.0 - 0.85 * lane * smoothstep(0.08, 0.3, r));
      vec3 armC = mix(uFc * 1.4, mix(uFb, uFa, smoothstep(0.2, 0.7, r)), smoothstep(0.05, 0.45, r));
      c += (armC * dens * 1.6 + uFc * (exp(-r * r * 60.0) * 5.0 + exp(-r * r * 9.0) * 1.1)) * uGal.w;
    }
    if (uOrb.w > 0.0) {                                                   // the orb: plasma in a crimson corona, filaments turning in it
      vec2 d = (p - uOrb.xy) / uOrb.z; float r = length(d), an = atan(d.y, d.x);
      float fil = pow(1.0 - abs(fbm(vec2(an * 2.0 + uT * 1.7, r * 3.0 - uT * 2.0)) * 2.0 - 1.0), 8.0) * smoothstep(1.05, 0.3, r);
      c += (uFc * (exp(-r * r * 6.0) * 3.0 + fil * 2.2) + uFa * (exp(-r * 1.6) * 1.2 + exp(-pow((r - 1.0) / 0.09, 2.0)) * 1.2)) * uOrb.w;
    }
    if (uCore.w > 0.0) {                                                  // the charge: a sun forming in the fist (plasma, arcs crawling over it)
      vec2 d = (p - uCore.xy) / uCore.z; float r = length(d), an = atan(d.y, d.x);
      float fil = pow(1.0 - abs(fbm(vec2(an * 3.0 - uT * 3.0, r * 2.5 - uT * 4.0)) * 2.0 - 1.0), 10.0) * smoothstep(1.3, 0.2, r);
      float corona = exp(-r * 1.1) * (0.8 + 0.4 * fbm(vec2(an * 4.0, uT * 2.0)));
      c += (uFc * (exp(-r * r * 4.0) * 2.4 * uCore.w + fil * 2.2) + uFa * corona * 0.9 + uFb * exp(-r * r * 1.2) * 0.5) * uCore.w;
    }
    c += mix(uFb, uFc, 0.6) * uFlash;
    o = vec4(c, 1.0);
  }`;
  // ================================================================ V3: AUTHORED, STYLIZED VFX (Dec 11)
  // The pro practice (Unity Shuriken / VFX Graph, Niagara, the Real Time VFX stylized school): an effect is a STACK of authored
  // emitters (textured flipbook flames, mesh-swirl ribbons with panning eroding textures, stretched spark shards, smoke
  // puffs, rings, an impact star), each with its own timing curve (anticipation -> impact -> dissipation), shaded in STEPS
  // (toon bands: white-hot core, yellow, orange, crimson, a dark-red rim) so it reads in a single frame.
  //   THE ATLAS  painted ONCE on the graphics card at start (no files, no image model): 2048 x 2048, 8 x 8 cells of 256 px.
  //              rows 0-3: a 32-frame looping FLAME flipbook (teardrop body, licking tip, forked tongues; noise crossfaded
  //              so the loop is seamless); rows 4-5: 16 SMOKE puffs; row 6: 8 frames of a narrow LICK. Channels:
  //              r = depth inside the shape (0 at the silhouette: what ALPHA EROSION eats), g = heat, b = erosion noise.
  //   SPRITES    CPU-simulated, instanced, drawn straight into the scene with PREMULTIPLIED blending, so one pass holds
  //              additive light (alpha 0) and covering shapes (smoke, the dark rims of the fire): their alpha covers.
  //   SWIRLS     ribbons (helices round a flame, a spiral trail, the whip's rope) with a texture panning along them and
  //              eroding by their age, toon-banded with the same dark rim.
  const FS_BAKE = `#version 300 es
  precision highp float; in vec2 vUv; out vec4 o;
  ${NOISE}
  float loopN(vec2 p, float ph, float L) { return mix(fbm(p - vec2(0.0, ph * L)), fbm(p - vec2(0.0, (ph - 1.0) * L)), ph); }
  vec4 flame(vec2 q, float ph, float thin, float seed) {
    float s = clamp((q.y + 0.8) / 1.7, 0.0, 1.0);
    float sway = (loopN(vec2(q.y * 0.9 + seed, seed * 3.1), ph, 1.4) - 0.5) * 0.75 * s * s;
    vec2 p = vec2(q.x - sway, q.y);
    float yb = -0.40, rb = 0.42 * thin, w;
    if (p.y < yb) w = rb * sqrt(max(0.0, 1.0 - pow((p.y - yb) / 0.40, 2.0)));
    else w = rb * pow(max(0.0, 1.0 - (p.y - yb) / 1.30), 1.2);
    float n = loopN(p * vec2(3.0, 2.0) + seed * 7.0, ph, 2.4);
    float d = w - abs(p.x) + (n - 0.5) * 0.24 * (0.3 + s);
    float fork = loopN(vec2(p.x * 4.5 / thin + seed, p.y * 1.3) + 3.3, ph, 1.9);
    d -= smoothstep(0.30, 0.85, s) * max(0.0, 0.56 - fork) * 0.42;
    float R = d > 0.0 ? clamp(d * 3.2 + 0.06, 0.0, 1.0) : 0.0;
    float heat = d > 0.0 ? clamp(clamp(d * 3.0, 0.0, 1.0) * (1.08 - 0.72 * s) + 0.22 * (1.0 - s), 0.0, 1.0) : 0.0;
    return vec4(R, heat, fbm(q * 4.2 + seed * 11.0), 1.0);
  }
  vec4 smoke(vec2 q, float seed) {
    float d = -1.0;
    for (int i = 0; i < 5; i++) { float fi = float(i); vec2 c = (vec2(h21(vec2(seed, fi + 0.5)), h21(vec2(fi + 0.3, seed + 3.0))) - 0.5) * 0.75; float r = 0.26 + 0.16 * h21(vec2(seed + fi, 9.0)); d = max(d, r - length(q - c)); }
    d += (fbm(q * 3.0 + seed * 5.0) - 0.5) * 0.28;
    float R = d > 0.0 ? clamp(d * 3.0 + 0.06, 0.0, 1.0) : 0.0;
    float lit = clamp(0.5 - q.y * 0.55 + (fbm(q * 5.0 + seed) - 0.5) * 0.45, 0.0, 1.0);
    return vec4(R, lit, fbm(q * 6.0 + seed * 2.0), 1.0);
  }
  void main() {
    vec2 cell = floor(vUv * 8.0), q = (fract(vUv * 8.0) * 2.0 - 1.0) * 1.06;
    float idx = cell.y * 8.0 + cell.x;
    if (cell.y < 4.0) o = flame(q, idx / 32.0, 1.0, 0.0);
    else if (cell.y < 6.0) o = smoke(q, idx - 31.0);
    else if (cell.y < 7.0) o = flame(q, (idx - 48.0) / 8.0, 0.5, 5.0);
    else o = vec4(0.0, 0.0, fbm(q * 3.0 + idx), 1.0);
    if (max(abs(q.x), abs(q.y)) > 1.0) o.rg = vec2(0.0);
  }`;
  // the toon ramp of the fire: stepped bands (crisp, anime), HDR
  const TOON = `
  vec3 toon(float h) {
    vec3 c = vec3(0.30, 0.006, 0.008);
    c = mix(c, vec3(1.7, 0.035, 0.03), smoothstep(0.10, 0.13, h));
    c = mix(c, vec3(3.0, 0.42, 0.03), smoothstep(0.30, 0.33, h));
    c = mix(c, vec3(4.4, 1.9, 0.25), smoothstep(0.52, 0.55, h));
    c = mix(c, vec3(6.0, 5.0, 3.3), smoothstep(0.76, 0.79, h));
    return c;
  }
  const vec3 RIM = vec3(0.20, 0.004, 0.006);
  vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }`;
  // sprites: a0 = x, y, size, rot (local +y = the sprite's up / its head) | a1 = stretch, u (age 0..1), kind, frame | a2 = r, g, b, k
  const VS_SP = `#version 300 es
  layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2;
  uniform float uA; out vec2 vL; out vec4 vD; out vec4 vC; out vec2 vT;
  void main() {
    vec2 q = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 2.0 - 1.0);
    float kk0 = mod(a1.z, 10.0); vec2 qt = q; if ((kk0 < 0.5 || (kk0 > 6.5 && kk0 < 7.5)) && a2.g < 0.0) qt.x = -qt.x;      // (v3 polish: a flame may be mirrored: no two alike)
    vec2 up = vec2(sin(a0.w), cos(a0.w)), rt = vec2(up.y, -up.x);
    vec2 P = a0.xy + rt * q.x * a0.z + up * q.y * a0.z * (1.0 + a1.x);
    vL = q; vD = a1; vC = a2;
    float k = mod(a1.z, 10.0), lick = step(6.5, k) * step(k, 7.5);
    float base = k < 0.5 ? 0.0 : (lick > 0.5 ? 48.0 : 32.0), cnt = k < 0.5 ? 32.0 : (lick > 0.5 ? 8.0 : 16.0);
    float f = base + mod(floor(a1.w), cnt); vec2 cell = vec2(mod(f, 8.0), floor(f / 8.0));
    vT = (cell + (qt / 1.06) * 0.5 + 0.5) / 8.0;
    gl_Position = vec4(P.x / uA, P.y, 0.0, 1.0);
  }`;
  const FS_SP = `#version 300 es
  precision highp float; in vec2 vL; in vec4 vD, vC; in vec2 vT; out vec4 o;
  uniform sampler2D uAtlas; uniform float uT, uKick, uRave;
  ${NOISE}
  ${TOON}
  void main() {
    float kind = vD.z, tinted = step(9.5, kind), k = mod(kind, 10.0), u = vD.y, r = length(vL);
    vec2 l = vL; vec3 c = vec3(0.0); float a = 0.0, cov = 0.0, I = vC.a * (1.0 + 0.45 * uKick);
    if (k < 0.5 || (k > 6.5 && k < 7.5)) {                 // FLAME / LICK: the painted flipbook, alpha-eroded, toon-banded, a dark-red rim
      vec4 s = texture(uAtlas, vT);
      float ero = smoothstep(0.30, 1.0, u) * 0.85 + 0.03, e = s.r - s.b * ero * 0.5;
      a = smoothstep(ero, ero + 0.035, e);
      float rim = 1.0 - smoothstep(ero + 0.03, ero + 0.13, e);
      float heat = s.g * (1.0 - 0.6 * u) * vC.r * 0.74 + 0.08 * uKick * s.g;      // (v3 QA: lower, so the toon bands show; only the heart goes white)
      c = mix(toon(heat), RIM, rim * 0.85);
      if (uRave > 0.0) c = mix(c, hue(fract(uT * 0.15 + vD.w * 0.013)) * dot(c, vec3(0.4, 0.4, 0.2)) * 1.3, uRave * 0.8);
      cov = a * 0.88; I *= 0.62;      // (v3 QA: near-opaque toon shapes: overlaps stay their colour instead of summing to white)
    } else if (k < 1.5) {                                  // SMOKE: dark and warm, it covers; lit from below by the fire (vC.r)
      vec4 s = texture(uAtlas, vT);
      float ero = smoothstep(0.15, 1.0, u) * 0.9 + 0.04;
      a = smoothstep(ero, ero + 0.40, s.r - s.b * ero * 0.4) * (1.0 - smoothstep(0.55, 1.0, u)) * smoothstep(0.0, 0.12, u);      // (v3 QA: soft-edged, fades in, so it never reads as a hard disc)
      a *= 0.55 * (0.6 + 0.4 * s.b);
      c = mix(vec3(0.05, 0.004, 0.006), vec3(0.32, 0.012, 0.016) * vC.r, (1.0 - s.g) * 0.8 * (1.0 - u));      // (v3 polish: dark-crimson wisps, never brown discs)
      cov = a * 0.10 * vC.a; I = vC.a;
    } else if (k < 2.5) {                                  // SHARD: a stretched diamond, white-hot at its heart
      float d = 1.0 - (abs(l.x) + abs(l.y));
      a = smoothstep(0.0, 0.12, d) * smoothstep(-1.0, 0.3, l.y) * (1.0 - u * u);
      c = tinted > 0.5 ? mix(vC.rgb * 2.6, vec3(5.5, 5.2, 5.0), smoothstep(0.5, 0.75, d)) : toon(clamp(d * 1.6 * (1.0 - u * 0.6) + 0.12, 0.0, 1.0));
    } else if (k < 3.5) {                                  // ORB: a crisp LED: a hard hot core in a coloured halo (vD.w = how white the core)
      float coreA = 1.0 - smoothstep(0.15, 0.19, r);
      float halo = exp(-r * r * 7.0) * 0.85 + exp(-r * 3.2) * 0.22;
      float glint = (exp(-abs(l.y) * 40.0) * exp(-abs(l.x) * 2.5) + exp(-abs(l.x) * 40.0) * exp(-abs(l.y) * 2.5)) * 0.7 * uKick;
      c = mix(vC.rgb, vec3(1.0), vD.w) * coreA * 7.0 + vC.rgb * (halo * 2.4 + glint * 2.0);
      a = 1.0; cov = coreA * 0.9;
    } else if (k < 4.5) {                                  // RING: broken by noise, eroding as it grows
      float an = atan(l.y, l.x), n = vn(vec2(an * 4.0 + vD.w, r * 3.0 - u * 2.0)), w = mix(0.11, 0.025, u);
      float d = w * (0.55 + 0.9 * n) - abs(r - 0.80);
      a = smoothstep(0.0, 0.02, d) * step(u * 0.85, n + 0.15) * (1.0 - u);
      float h = clamp(d / w, 0.0, 1.0);
      c = tinted > 0.5 ? mix(vC.rgb * 2.2, vec3(5.0), smoothstep(0.75, 0.95, h)) : toon(h * 0.62 * (1.0 - 0.6 * u) + 0.12) * 0.7;      // (v3 sheet QA: crimson/orange bands, a thin white crest only)
    } else if (k < 5.5) {                                  // FLASH: the impact star
      float an = atan(l.y, l.x), sp = pow(abs(cos(an * 6.0 + vD.w)), 14.0) * (0.55 + 0.45 * vn(vec2(an * 3.0, vD.w))) + pow(abs(cos(an * 4.0 + vD.w * 1.7)), 30.0) * 0.6;
      float d = 1.0 - r / (0.16 + 0.84 * sp * (0.6 + 0.4 * (1.0 - u)));
      float body = exp(-r * r * 4.0) * (1.0 - u);
      a = max(smoothstep(0.0, 0.03, d) * (1.0 - u), body);
      c = mix(toon(0.45 + d), vec3(7.0, 6.5, 5.5), smoothstep(0.45, 0.7, d)) * step(0.0, d) + vec3(2.6, 0.30, 0.08) * body;
      if (tinted > 0.5) c = mix(c, vC.rgb * dot(c, vec3(0.3, 0.5, 0.2)) * 1.4, 0.5);
    } else if (k < 6.5) {                                  // FIREBALL: a spinning toon sun, tongues torn off its rim
      float an = atan(l.y, l.x), R0 = 0.58;
      float n = fbm(vec2((an + r * 4.0 - uT * 5.0 - vD.w) * 1.6, r * 4.0 - uT * 3.0));
      float tong = 1.0 - abs(fbm(vec2(an * 2.0 - uT * 2.5, r * 2.0 - uT * 4.0 + vD.w)) * 2.0 - 1.0);
      float d = R0 + 0.30 * tong * tong - r;
      a = smoothstep(0.0, 0.03, d);
      float heat = r < R0 ? clamp((1.0 - r / R0) * 1.15 + (n - 0.5) * 0.7, 0.05, 1.0) : 0.24 * clamp(d / 0.1, 0.0, 1.0);
      float rim = 1.0 - smoothstep(0.0, 0.07, d);
      c = mix(toon(heat * vC.r), RIM, rim * 0.9);
      cov = a * 0.8;
    }
    o = vec4(c * a * I, cov);
  }`;
  // swirl ribbons: x, y, u (along, frame units), v (-1..1 across) | erosion, heat, k, kind (0 fire, 1 crimson energy)
  const VS_SW = `#version 300 es
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; uniform float uA; out vec4 vP; out vec4 vQ;
  void main() { gl_Position = vec4(aP.x / uA, aP.y, 0.0, 1.0); vP = aP; vQ = aQ; }`;
  const FS_SW = `#version 300 es
  precision highp float; in vec4 vP; in vec4 vQ; out vec4 o; uniform float uT, uKick;
  ${NOISE}
  ${TOON}
  void main() {
    float v = vP.w, u = vP.z, d = 1.0 - abs(v);
    float n = fbm(vec2(u * 3.0 - uT * 2.6, v * 1.3 + vQ.w * 3.0));
    float streak = 1.0 - abs(vn(vec2(u * 7.0 - uT * 5.0, v * 2.5)) * 2.0 - 1.0);
    float m = d * (0.45 + 0.55 * n) + 0.25 * streak * d - vQ.x;
    float a = smoothstep(0.0, 0.05, m), rim = 1.0 - smoothstep(0.05, 0.16, m);
    vec3 c;
    if (vQ.w < 0.5) c = mix(toon(vQ.y * (0.35 + 0.9 * m)), RIM, rim * 0.8);
    else c = mix(mix(vec3(1.8, 0.05, 0.03), vec3(5.0, 4.4, 3.9), smoothstep(0.45, 0.8, m)), RIM, rim * 0.6);
    float k = vQ.z * (1.0 + 0.4 * uKick);
    o = vec4(c * a * k, a * 0.35 * min(vQ.z, 1.0));
  }`;
  const FS_CLR = `#version 300 es
  precision highp float; out vec4 o; void main() { o = vec4(0.0, 0.0, 0.0, 1.0); }`;

  // the gauntlet (the Blender hand, skinned on the graphics card as in fx-quantum-stream.js; its own material)
  const VS_GA = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aBone; layout(location=3) in vec4 aW;
  uniform mat4 uB[21]; uniform vec4 uBA[21]; uniform vec3 uBD[21]; uniform float uSide, uZk; uniform vec2 uS;
  out vec3 vP, vN, vR, vNr; out float vAo, vSeam, vBone;
  void main() {
    vec3 p = vec3(aPos.x * uSide, aPos.yz), n = vec3(aNrm.x * uSide, aNrm.yz);
    int b0 = int(aBone.x + 0.5);
    mat4 M = uB[b0] * aW.x + uB[int(aBone.y + 0.5)] * aW.y + uB[int(aBone.z + 0.5)] * aW.z;
    vec4 w = M * vec4(p, 1.0); vP = w.xyz; vN = mat3(M) * n; vR = aPos; vNr = aNrm; vAo = aBone.w / 255.0; vBone = float(b0);
    float al = dot(aPos - uBA[b0].xyz, uBD[b0]);                       // how far along its own bone (rest hand units)
    vSeam = min(al, uBA[b0].w - al);                                   // the distance to the nearer joint
    gl_Position = vec4(w.x * uS.x, w.y, clamp(-w.z * uZk, -0.98, 0.98), 1.0);
  }`;
  const FS_GA = `#version 300 es
  precision highp float; in vec3 vP, vN, vR, vNr; in float vAo, vSeam, vBone; out vec4 o;
  uniform vec3 uCa, uCb, uCw; uniform float uK, uL, uTime, uCharge, uBeat, uHeat; uniform vec4 uLight;
  ${NOISE}
  float sq(float x) { return x * x; }
  void main() {
    vec3 N = normalize(vN); if (N.z < 0.0) N = normalize(vec3(N.xy, -N.z * 0.35));
    vec3 V = vec3(0.0, 0.0, 1.0), R = reflect(-V, N); float nv = clamp(N.z, 0.0, 1.0), ao = 0.30 + 0.70 * vAo;
    // armour: plates along each finger (a seam at every joint, a second fine seam mid-plate), a ridge down the back
    float seam = exp(-vSeam * vSeam / 0.0011), fine = exp(-sq(abs(vSeam - 0.115)) / 0.00012) * step(vBone, 19.5);
    float back = smoothstep(0.15, -0.35, vNr.z);                                                  // 1 on the back of the hand
    float chip = vn(vR.xy * 34.0) * 0.5 + vn(vR.xy * 90.0) * 0.5;                                 // the stone's own grain (it breaks the mirror)
    // what the black gloss mirrors: a long soft light above, crimson from one side, chrome-white from the other
    float top = smoothstep(0.42, 0.86, R.y) * smoothstep(-0.25, 0.45, R.z);
    float la = max(dot(R, normalize(vec3(-0.84, 0.18, 0.40))), 0.0), lb = max(dot(R, normalize(vec3(0.84, 0.22, 0.40))), 0.0);
    vec3 c = vec3(0.0030, 0.0018, 0.0016);
    c += uCw * top * (0.050 + 0.03 * chip);
    c += uCa * (pow(la, 26.0) * 0.55) + uCw * (pow(lb, 30.0) * 0.30);
    c += uCw * (pow(la, 90.0) + pow(lb, 90.0) + pow(max(dot(R, normalize(vec3(0.10, 0.62, 0.78))), 0.0), 120.0)) * (1.2 + 0.8 * chip);
    // the fire and the lights near it fall on it
    vec3 toL = vec3(uLight.xy - vP.xy, 0.25 * uL); float dl = length(toL.xy) / max(uL, 1e-4); vec3 Ld = normalize(toL);
    c += mix(uCa, uCb, 0.5) * (pow(max(dot(N, normalize(Ld + V)), 0.0), 34.0) * 1.1 + 0.02 * max(dot(N, Ld), 0.0)) * min(uLight.w, 1.0) / (1.0 + 0.3 * dl * dl);
    // the rim: the silhouette is drawn by light, crimson going white where the charge is high
    float rim = pow(1.0 - nv, 3.2);
    c += mix(uCa * 0.55, uCw, 0.35 + 0.5 * uCharge) * rim * (0.16 + 0.8 * uCharge + 0.08 * uBeat);      // a thin chrome-crimson edge: the hand stays black
    c *= ao * (1.0 - 0.55 * seam);
    // light in the seams: it breathes, a pulse runs from the wrist to the fingertips, the charge and the beat fill it
    float run = 0.5 + 0.5 * sin(vR.y * 5.0 - uTime * (3.0 + 9.0 * uCharge));
    float glow = seam * (0.50 + 0.7 * run * (0.4 + uCharge) + 1.3 * uCharge + 0.35 * uBeat) + fine * (0.08 + 0.4 * uCharge);
    // the knuckles (four lit studs on the back) and the core in the palm
    float kn = 0.0; kn += exp(-dot(vR.xy - vec2(0.28, 0.93), vR.xy - vec2(0.28, 0.93)) / 0.0032); kn += exp(-dot(vR.xy - vec2(0.03, 1.0), vR.xy - vec2(0.03, 1.0)) / 0.0036);
    kn += exp(-dot(vR.xy - vec2(-0.21, 0.94), vR.xy - vec2(-0.21, 0.94)) / 0.0032); kn += exp(-dot(vR.xy - vec2(-0.42, 0.81), vR.xy - vec2(-0.42, 0.81)) / 0.0026);
    glow += kn * back * (1.0 + 2.0 * uCharge + 0.5 * uBeat);
    vec2 pc = vR.xy - vec2(0.02, 0.52); float pr = length(pc), palm = smoothstep(-0.15, 0.35, vNr.z);
    float coreK = exp(-pr * pr / 0.012) * (0.25 + 3.2 * uCharge + 1.4 * uHeat) + exp(-sq(pr - 0.185) / 0.0003) * (0.55 + 1.2 * uCharge + 0.5 * uBeat) + exp(-sq(pr - 0.26) / 0.00012) * 0.25 * step(0.0, sin(atan(pc.y, pc.x) * 6.0 + uTime * 1.5));
    glow += coreK * palm;
    // the bracer: three lit bands on the forearm
    float band = (exp(-sq(vR.y + 0.20) / 0.0005) + exp(-sq(vR.y + 0.36) / 0.0005) * step(0.33, uCharge + 0.34) + exp(-sq(vR.y + 0.52) / 0.0005) * step(0.66, uCharge + 0.34)) * step(vR.y, -0.1);
    glow += band * (0.8 + 1.5 * uCharge);
    c += mix(uCa, uCb, clamp(uCharge + 0.25 * run, 0.0, 1.0)) * glow * 1.25 + uCw * glow * glow * (0.10 + 0.5 * uCharge);
    float arm = smoothstep(-0.95, -0.42, vR.y);
    o = vec4(c * (arm * uK), arm * uK);
  }`;

  // ---------------------------------------------------------------- the model's files (fetched once per page)
  // ---------------------------------------------------------------- the model's files (fetched once per page)
  const FILES = { asked: false, hand: null, failed: '' };
  function ask() {
    if (FILES.asked || typeof root.fetch !== 'function') return; FILES.asked = true;
    Promise.all([root.fetch(HERE + 'cables-hand.json').then((r) => { if (!r.ok) throw new Error('cables-hand.json ' + r.status); return r.json(); }), root.fetch(HERE + 'cables-hand.bin').then((r) => { if (!r.ok) throw new Error('cables-hand.bin ' + r.status); return r.arrayBuffer(); })])
      .then(([meta, buf]) => { FILES.hand = { meta, buf }; }).catch((e) => { FILES.failed = String(e && e.message ? e.message : e); });
  }

  // colours: [r, g, b] in the scene's linear HDR. The five fingers of a glove set, thumb first.
  const CRIMSON = [1.0, 0.045, 0.03], EMBER = [1.0, 0.33, 0.05], WHITE = [1.0, 0.86, 0.72], CHROME = [0.80, 0.86, 0.95], GOLD = [1.0, 0.62, 0.16], HOT = [1.0, 0.95, 0.9];
  const PAL = [CRIMSON, WHITE, CHROME, EMBER, GOLD, HOT], P_CRIMSON = 0, P_WHITE = 1, P_CHROME = 2, P_EMBER = 3, P_GOLD = 4, P_HOT = 5;
  const FINGERS = [EMBER, CRIMSON, GOLD, CRIMSON, [1.0, 0.10, 0.22]];      // saturated neon: crimson, ember, gold, a hot pink-red (never grey)
  const hueRGB = (h, out) => { for (let i = 0; i < 3; i++) { const k = (h * 6 + [0, 4, 2][i]) % 6; out[i] = clamp(Math.abs(k - 3) - 1, 0, 1); } return out; };
  // particle types (PT_UPD / PT_VS)
  const FIRE_UNDER = 0.10;
  // V3 PREWARM: what each power draws with. The effect's first frame after it is made (during load, before any hand is up)
  // compiles + links every program, bakes the atlas and draws each of these once at zero size and zero light, so the first
  // fireball on stream never hitches. The test holds this table to every action of js/v9/hand-powers.js.
  const WARM_PLAN = (() => {
    const F = ['fluid', 'comp', 'dist'], P = ['particles'], S = (...k) => ['sprites', ...k.map((x) => 'kind:' + x)], W = ['swirl'];
    return {
      trails: [...P, 'ribbon', 'flare', ...S('orb', 'shard-tint')], poi: [...F, ...P, 'ribbon', 'flare'], flame: [...F, ...P, 'flare', ...S('flame', 'lick', 'shard', 'smoke'), ...W],
      fireball: [...F, ...P, 'flare', ...S('ball', 'flame', 'shard', 'smoke', 'ring', 'flash'), ...W], whip: [...F, ...P, 'ribbon', ...S('flame', 'flash', 'ring', 'shard', 'smoke'), ...W],
      charge: [...P, 'flare', 'dist', ...S('orb', 'ring-tint', 'shard-tint')], shockwave: [...F, ...P, ...S('flash', 'ring', 'flame', 'shard', 'smoke')], magnet: [...F, ...P, ...S('shard-tint', 'flash', 'ring'), ...W],
      orb: [...P, 'comp', 'flare', ...S('orb', 'ring-tint', 'shard-tint')], laser: [...P, 'comp', ...S('orb', 'flame', 'shard', 'ring')], summon: [...P, 'comp', ...S('orb', 'ring-tint', 'flash-tint')],
      drop: [...F, ...P, ...S('ring', 'shard', 'flash', 'flame', 'smoke')], confetti: [...P], hype: [...P, ...S('flash-tint', 'ring-tint', 'shard-tint')],
      inferno: [...F, ...P, ...S('flame', 'lick', 'shard', 'smoke'), ...W], rave: [...P, ...S('flame')], glove: [...S('orb'), 'ribbon', 'glove-modes'],
    };
  })();      // (v3 polish: a faint heat shimmer, not an orange haze)      // V3: the fluid's own fire is now an UNDERGLOW (heat, haze, embers ride it); the authored flipbook fire is the flame
  const EMBERP = 0, SPARK = 1, SEEK = 2, DUST = 3, SHRAP = 4, GLITTER = 5, LED = 6, STAR = 7;

  function make({ rnd, A, G }) {
    const gl = G.gl, SKIN = root.VTHandSkin;
    if (!PW) throw new Error('fx-hand-powers: js/v9/hand-powers.js must be loaded first');
    ask();
    const pw = PW.create({ map: shared.map });
    const TIER = TIERS[shared.tier] || TIERS.high, tierName = TIERS[shared.tier] ? shared.tier : 'high';
    const PWD = TIER.pw, PHT = TIER.ph, NP = PWD * PHT;
    const FW = Math.max(32, Math.round(G.W / TIER.fluid)), FH = Math.max(32, Math.round(G.H / TIER.fluid));
    const XW = Math.max(64, Math.round(G.W / TIER.fx)), XH = Math.max(64, Math.round(G.H / TIER.fx));
    let g = null;
    function tex(w, h, f32, nearest) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, f32 ? gl.RGBA32F : gl.RGBA16F, w, h);
      const fl = nearest ? gl.NEAREST : gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fl); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, fl);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    function fboOf(texs) {
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
      if (texs.length > 1) gl.drawBuffers(texs.map((t, i) => gl.COLOR_ATTACHMENT0 + i));
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      return f;
    }
    function init() {
      if (g) return g;
      const f32 = !!gl.getExtension('EXT_color_buffer_float');
      const o = {
        pAdv: G.program(G.FS_TRI, FL_ADV), pCurl: G.program(G.FS_TRI, FL_CURL), pVort: G.program(G.FS_TRI, FL_VORT), pDiv: G.program(G.FS_TRI, FL_DIV), pPres: G.program(G.FS_TRI, FL_PRES), pGrad: G.program(G.FS_TRI, FL_GRAD),
        pSpl: G.program(VS_SPL, FS_SPL), pUpd: G.program(G.FS_TRI, PT_UPD), pPt: G.program(PT_VS, PT_FS), pRb: G.program(RB_VS, RB_FS), pFl: G.program(FL_VS, FL_FS),
        pDist: G.program(G.FS_TRI, FS_DIST), pComp: G.program(G.FS_TRI, FS_COMP), pClr: G.program(G.FS_TRI, FS_CLR),
        pBake: G.program(G.FS_TRI, FS_BAKE), pSp: G.program(VS_SP, FS_SP), pSw: G.program(VS_SW, FS_SW),
      };
      // V3: the atlas, painted once (flame flipbook, smoke puffs, licks), mipmapped
      { const N = 2048, lv = 12; o.atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.atlas); gl.texStorage2D(gl.TEXTURE_2D, lv, gl.RGBA8, N, N);
        const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.atlas, 0);
        gl.viewport(0, 0, N, N); gl.disable(gl.BLEND); o.pBake.use(); const tv = gl.createVertexArray(); gl.bindVertexArray(tv); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
        gl.bindTexture(gl.TEXTURE_2D, o.atlas); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.deleteFramebuffer(fb); }
      o.vel = [G.target(FW, FH), G.target(FW, FH)]; o.temp = [G.target(FW, FH), G.target(FW, FH)]; o.pres = [G.target(FW, FH), G.target(FW, FH)]; o.div = G.target(FW, FH); o.curl = G.target(FW, FH);
      for (const t of [...o.vel, ...o.temp, ...o.pres, o.div, o.curl]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      o.pa = [tex(PWD, PHT, f32, true), tex(PWD, PHT, f32, true)]; o.pb = [tex(PWD, PHT, f32, true), tex(PWD, PHT, f32, true)];
      o.pf = [fboOf([o.pa[0], o.pb[0]]), fboOf([o.pa[1], o.pb[1]])];
      o.fx = G.target(XW, XH); o.copy = G.target(G.W, G.H);
      const vaoOf = (data, stride, layout, inst) => { const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); layout.forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride, off); if (inst) gl.vertexAttribDivisor(loc, 1); }); return { vao, buf }; };
      o.spl = vaoOf(SPL, 48, [[0, 4, 0], [1, 4, 16], [2, 4, 32]], true);
      o.rb = vaoOf(RB, 32, [[0, 4, 0], [1, 4, 16]], false);
      o.fl = vaoOf(FLR, 32, [[0, 4, 0], [1, 4, 16]], true);
      o.sp = vaoOf(INS, 48, [[0, 4, 0], [1, 4, 16], [2, 4, 32]], true);
      o.sw = vaoOf(SWB, 32, [[0, 4, 0], [1, 4, 16]], false);
      gl.bindVertexArray(null); o.tri = gl.createVertexArray();
      G.bindScene(); g = o; return g;
    }

    // ---- what a frame asks for (filled by frame(), drawn by drawBehind() / draw())
    const MAXSPL = 400, SPL = new Float32Array(MAXSPL * 12); let nspl = 0;
    const MAXRB = 60000, RB = new Float32Array(MAXRB * 8); let nrb = 0;
    const MAXFL = 400, FLR = new Float32Array(MAXFL * 8); let nfl = 0;
    const NE = 24, E0 = new Float32Array(NE * 4), E1 = new Float32Array(NE * 4), E2 = new Float32Array(NE * 4), E3 = new Float32Array(NE * 4), EC = new Float32Array(NE + 1); let ne = 0, emitted = 0, emittedTotal = 0, head = 0;
    const lamps = [];
    /** fluid: a soft capsule a -> b of radius r that pushes (vx, vy, frame units / s) and heats (T, soot) */
    function splat(ax, ay, bx, by, r, vx, vy, T, soot) {
      if (nspl >= MAXSPL || !(r > 0)) return;
      const k = FH / 2, o = nspl++ * 12;
      SPL[o] = ax; SPL[o + 1] = ay; SPL[o + 2] = bx; SPL[o + 3] = by; SPL[o + 4] = r; SPL[o + 8] = vx * k; SPL[o + 9] = vy * k; SPL[o + 10] = T || 0; SPL[o + 11] = soot || 0;
    }
    /** particles: n of them, born on the segment a -> b (+ a disc of radius jit), heading (vx, vy) with a cone, + spd at random */
    function emit(n, ax, ay, bx, by, vx, vy, spd, cone, life0, life1, type, param, jit, size, radial) {
      n = Math.floor(n + rnd()); if (n <= 0 || ne >= NE) return;
      n = Math.min(n, (NP >> 1) - emitted); if (n <= 0) return;
      const i = ne++;
      E0[i * 4] = ax; E0[i * 4 + 1] = ay; E0[i * 4 + 2] = bx; E0[i * 4 + 3] = by;
      E1[i * 4] = vx; E1[i * 4 + 1] = vy; E1[i * 4 + 2] = spd; E1[i * 4 + 3] = cone;
      E2[i * 4] = life0; E2[i * 4 + 1] = life1; E2[i * 4 + 2] = type; E2[i * 4 + 3] = param;
      E3[i * 4] = jit || 0; E3[i * 4 + 1] = size === undefined ? 1 : size; E3[i * 4 + 2] = radial || 0; E3[i * 4 + 3] = radial || 0;
      EC[i] = emitted; emitted += n; EC[i + 1] = emitted; emittedTotal += n;
    }
    function flare(x, y, size, c, k, kind) {
      if (nfl >= MAXFL || !(k > 0.002)) return;
      const o = nfl++ * 8; FLR[o] = x; FLR[o + 1] = y; FLR[o + 2] = size; FLR[o + 3] = kind || 0; FLR[o + 4] = c[0]; FLR[o + 5] = c[1]; FLR[o + 6] = c[2]; FLR[o + 7] = k;
    }
    function lamp(x, y, r, c, k) { if (k > 0.01) lamps.push([x, y, r, k, c[0], c[1], c[2]]); }
    /** a ribbon through n points: at(i, out2), width(i), colour(i, out4 [r, g, b, a]), core(i) 0..1 the white-hot heart */
    const P2 = new Float32Array(2 * 1024), WD = new Float32Array(1024), C4 = new Float32Array(4 * 1024), CR = new Float32Array(1024), t2 = [0, 0], t4 = [0, 0, 0, 0];
    function ribbon(n, at, width, colour, core) {
      n = Math.min(n, 1024); if (n < 2) return;
      for (let i = 0; i < n; i++) { at(i, t2); P2[i * 2] = t2[0]; P2[i * 2 + 1] = t2[1]; WD[i] = width(i); colour(i, t4); C4[i * 4] = t4[0]; C4[i * 4 + 1] = t4[1]; C4[i * 4 + 2] = t4[2]; C4[i * 4 + 3] = t4[3]; CR[i] = core ? core(i) : 1; }
      let pnx = 0, pny = 0;
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); let dx = P2[i1 * 2] - P2[i0 * 2], dy = P2[i1 * 2 + 1] - P2[i0 * 2 + 1]; const l = Math.hypot(dx, dy) || 1e-6; dx /= l; dy /= l;
        const nx = -dy * WD[i], ny = dx * WD[i];
        if (i > 0) {
          if (nrb + 6 > MAXRB) return;
          const j = i - 1, ax = P2[j * 2], ay = P2[j * 2 + 1], bx = P2[i * 2], by = P2[i * 2 + 1];
          const put = (x, y, u, c) => { const o = nrb++ * 8; RB[o] = x; RB[o + 1] = y; RB[o + 2] = u; RB[o + 3] = CR[c]; RB[o + 4] = C4[c * 4]; RB[o + 5] = C4[c * 4 + 1]; RB[o + 6] = C4[c * 4 + 2]; RB[o + 7] = C4[c * 4 + 3]; };
          put(ax + pnx, ay + pny, 1, j); put(ax - pnx, ay - pny, -1, j); put(bx + nx, by + ny, 1, i);
          put(ax - pnx, ay - pny, -1, j); put(bx - nx, by - ny, -1, i); put(bx + nx, by + ny, 1, i);
        }
        pnx = nx; pny = ny;
      }
    }
    // ---- light trails: a history per light, drawn as a Catmull-Rom ribbon (4 steps between samples)
    const tracks = new Map();
    function track(key, x, y, gate, o) {
      let tr = tracks.get(key); if (!tr) { tr = { pts: [], o }; tracks.set(key, tr); }
      tr.o = o; tr.seen = tNow; const c = o.pc || o.c; tr.pts.push([x, y, tNow, gate, c[0], c[1], c[2], o.pw === undefined ? o.w : o.pw]);
    }
    /** a colour turned round the hue wheel by `d` (0..1), brightness kept */
    function hueShift(r, g, b, d, out) {
      const mx = Math.max(r, g, b, 1e-6), mn = Math.min(r, g, b), c = mx - mn; let h = 0;
      if (c > 1e-6) h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
      h = ((h / 6 + d) % 1 + 1) % 1; const sat = c / mx;
      for (let k = 0; k < 3; k++) { const n6 = (([0, 4, 2][k] + h * 6) % 6), f = clamp(Math.abs(n6 - 3) - 1, 0, 1); out[k] = mx * (1 - sat + sat * f); }
      return out;
    }
    const FLOWMAX = 1024, FLOW = new Float32Array(FLOWMAX * 9);      // the flow trails' resampled path (x, y, t, gate, r, g, b, w)
    function drawTracks() {
      for (const [key, tr] of tracks) {
        const life = tr.o.life; while (tr.pts.length && tNow - tr.pts[0][2] > life) tr.pts.shift();
        if (tNow - tr.seen > life || tr.pts.length < 2) { if (tNow - tr.seen > life) tracks.delete(key); continue; }
        const P = tr.pts, m = P.length, S = 4, n = (m - 1) * S + 1, k0 = tr.o.k;
        const at = (i, out) => { const s = Math.min(m - 1, Math.floor(i / S)), f = i / S - s; const p0 = P[Math.max(0, s - 1)], p1 = P[s], p2 = P[Math.min(m - 1, s + 1)], p3 = P[Math.min(m - 1, s + 2)]; const f2 = f * f, f3 = f2 * f;
          for (let d = 0; d < 2; d++) out[d] = 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * f + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * f2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * f3); };
        const ageOf = (i) => { const s = Math.min(m - 1, Math.floor(i / S)), f = i / S - s, p1 = P[s], p2 = P[Math.min(m - 1, s + 1)]; return (tNow - mix(p1[2], p2[2], f)) / life; };
        const gateOf = (i) => P[Math.min(m - 1, Math.round(i / S))][3];
        const pOf = (i) => P[Math.min(m - 1, Math.round(i / S))];
        if (tr.o.grad) {      // V3 FLOW TRAILS: a light with a long TAPERING TAIL whose colour runs along it (poi / gloving long exposure)
          // the history is resampled by ARC LENGTH along a Catmull-Rom spline (about one sample per 0.0035 of the picture), so a
          // fast circle or figure-8 stays a smooth arc instead of a polygon of 30 fps chords
          let nn = 0; const STEP = 0.0035;
          for (let sg = 0; sg < m - 1 && nn < FLOWMAX - 1; sg++) {
            const p0 = P[Math.max(0, sg - 1)], p1 = P[sg], p2 = P[sg + 1], p3 = P[Math.min(m - 1, sg + 2)];
            const steps = Math.max(1, Math.min(24, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / STEP)));
            for (let q = 0; q < steps && nn < FLOWMAX - 1; q++, nn++) {
              const f = q / steps, f2 = f * f, f3 = f2 * f, o = nn * 9;
              for (let d = 0; d < 2; d++) FLOW[o + d] = 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * f + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * f2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * f3);
              for (let d = 2; d < 8; d++) FLOW[o + d] = p1[d] + (p2[d] - p1[d]) * f;
            }
          }
          { const o = nn * 9, q = P[m - 1]; for (let d = 0; d < 8; d++) FLOW[o + d] = q[d]; nn++; }
          if (nn < 2) continue;
          const g = tr.o.grad, wv = tr.o.wave || 0, tAge = (tNow - FLOW[2]) || 1e-6;
          const sOf = (i) => clamp((tNow - FLOW[i * 9 + 2]) / Math.max(life * 0.98, 1e-3), 0, 1);      // s: 0 at the light (head), 1 at the oldest history = the tip; by TIME, so a slow stretch is short and a fast sweep is long
          ribbon(nn, (i, out) => { out[0] = FLOW[i * 9]; out[1] = FLOW[i * 9 + 1]; },
            (i) => { const s = sOf(i); return FLOW[i * 9 + 7] * (0.05 + 1.55 * Math.pow(1 - s, 1.25)) * (1 + wv * (1 - s) * Math.sin(s * 30 - tNow * 12)); },
            (i, o4) => { const s = sOf(i), o = i * 9, r = FLOW[o + 4], gg = FLOW[o + 5], b = FLOW[o + 6];
              if (g === 'fire') {      // crimson (the glove's own colour) at the light -> hot orange -> GOLD over the last third
                const a = clamp((s - 0.08) / 0.30, 0, 1), c = clamp((s - 0.38) / 0.32, 0, 1);
                o4[0] = r + (1.0 - r) * a; o4[1] = gg + (0.36 - gg) * a + (0.86 - 0.36) * c; o4[2] = b + (0.04 - b) * a + (0.22 - 0.04) * c;
                const lift = 1 + 0.35 * c; o4[0] *= lift; o4[1] *= lift; o4[2] *= lift;
              } else { hueShift(r, gg, b, g === 'rave' ? s * 0.85 + tNow * 0.2 : s * 0.33, t4); o4[0] = t4[0]; o4[1] = t4[1]; o4[2] = t4[2]; }
              o4[3] = k0 * FLOW[o + 3] * Math.pow(1 - s, 0.4); },
            (i) => tr.o.core * Math.pow(1 - sOf(i), 5));
          continue;
        }
        ribbon(n, at, (i) => { const u = clamp(ageOf(i), 0, 1); return pOf(i)[7] * (0.25 + 0.75 * Math.pow(1 - u, 0.8)); },
          (i, o4) => { const u = clamp(ageOf(i), 0, 1), q = pOf(i); o4[0] = q[4]; o4[1] = q[5]; o4[2] = q[6]; o4[3] = k0 * gateOf(i) * Math.pow(1 - u, tr.o.fall || 1.6); },
          (i) => tr.o.core * Math.pow(1 - clamp(ageOf(i), 0, 1), 3));
      }
    }
    /** lightning: a jagged line from a to b (midpoint displacement), white core in a crimson sheath, with a branch */
    function bolt(ax, ay, bx, by, k, w) {
      const pts = [[ax, ay], [bx, by]];
      for (let lvl = 0, amp = Math.hypot(bx - ax, by - ay) * 0.28; lvl < 5; lvl++, amp *= 0.55) {
        for (let i = pts.length - 1; i > 0; i--) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-6, o = (rnd() - 0.5) * amp; pts.splice(i, 0, [(a[0] + b[0]) / 2 - dy / l * o, (a[1] + b[1]) / 2 + dx / l * o]); }
      }
      ribbon(pts.length, (i, o) => { o[0] = pts[i][0]; o[1] = pts[i][1]; }, (i) => w * (1 - 0.6 * i / pts.length), (i, o) => { o[0] = 1.0; o[1] = 0.08; o[2] = 0.05; o[3] = k * 1.6; }, () => 1.2);
      if (rnd() < 0.7) { const j = 4 + (rnd() * (pts.length - 8) | 0), s = pts[j], an = Math.atan2(by - ay, bx - ax) + (rnd() - 0.5) * 2.2, L = Math.hypot(bx - ax, by - ay) * (0.25 + 0.3 * rnd()); const br = [s, [s[0] + Math.cos(an) * L * 0.5 + (rnd() - 0.5) * L * 0.2, s[1] + Math.sin(an) * L * 0.5 + (rnd() - 0.5) * L * 0.2], [s[0] + Math.cos(an) * L, s[1] + Math.sin(an) * L]];
        ribbon(3, (i, o) => { o[0] = br[i][0]; o[1] = br[i][1]; }, (i) => w * 0.5 * (1 - i / 3), (i, o) => { o[0] = 1.0; o[1] = 0.1; o[2] = 0.06; o[3] = k; }, () => 0.8); }
    }

    // ================================================================ V3: the authored sprites (CPU), the swirls
    const NSP = TIER.sprites, SST = 21, SPD = new Float32Array(NSP * SST), INS = new Float32Array(NSP * 12); let nsp = 0, nins = 0, nSmoke = 0;
    const FLAME = 0, SMOKE = 1, SHARD = 2, ORB = 3, RINGK = 4, FLASHK = 5, BALL = 6, LICK = 7, TINTK = 10;
    const RATE = TIER.rate;
    /** a sprite: kind, place, speed, size from s0 to s1 over its life, life (s; a negative `delay` holds it back), colour / heat
     *  (r = heat for fire), k = brightness, drag, buoy (+ = rises), align (1 = its head follows its speed), stretch (by speed) */
    function sp(kind, x, y, vx, vy, s0, s1, life, r, g, b, k, drag, buoy, align, stK, rot, vrot, delay) {
      if (nsp >= NSP || !(life > 0)) return -1;
      const o = nsp++ * SST;
      SPD[o] = x; SPD[o + 1] = y; SPD[o + 2] = vx; SPD[o + 3] = vy; SPD[o + 4] = s0; SPD[o + 5] = s1; SPD[o + 6] = rot || 0; SPD[o + 7] = vrot || 0;
      SPD[o + 8] = -(delay || 0); SPD[o + 9] = life; SPD[o + 10] = kind; SPD[o + 11] = (rnd() * 32) | 0; SPD[o + 12] = kind === FLAME || kind === LICK ? 22 + 8 * rnd() : 0;
      SPD[o + 13] = r; SPD[o + 14] = g; SPD[o + 15] = b; SPD[o + 16] = k; SPD[o + 17] = drag || 0; SPD[o + 18] = buoy || 0; SPD[o + 19] = align || 0; SPD[o + 20] = stK || 0;
      return o;
    }
    const cnt = (rate) => { const n = rate * dtNow * RATE; return Math.floor(n + rnd()); };
    const flame = (x, y, vx, vy, s0, s1, life, heat, k, kind) => sp(kind === undefined ? FLAME : kind, x, y, vx, vy, s0, s1, life, heat, 1, 1, k, 1.5, 0.85, 1, 0, 0, 0);
    const shard = (x, y, vx, vy, size, life, k, tint, buoy) => sp(tint ? SHARD + TINTK : SHARD, x, y, vx, vy, size, size * 0.6, life, tint ? tint[0] : 1, tint ? tint[1] : 1, tint ? tint[2] : 1, k, 2.0, buoy === undefined ? -0.9 : buoy, 1, 0.10, 0, 0);
    const smoke = (x, y, vx, vy, s0, s1, life, lit, k) => sp(SMOKE, x, y, vx, vy, s0, s1, life, lit, 0, 0, k, 1.2, 0.16, 0, 0, rnd() * TAU, (rnd() - 0.5) * 0.9);
    function stepSprites(dt, t) {
      let w = 0;
      for (let i = 0; i < nsp; i++) {
        const o = i * SST; let age = SPD[o + 8] + dt;
        if (age >= SPD[o + 9]) continue;
        SPD[o + 8] = age;
        if (age > 0) {
          const dr = Math.exp(-dt * SPD[o + 17]); let vx = SPD[o + 2], vy = SPD[o + 3] + SPD[o + 18] * dt;
          const kd = SPD[o + 10];
          if (kd === FLAME || kd === LICK || kd === SMOKE) { const y = SPD[o + 1], x = SPD[o]; vx += (Math.sin(y * 7.0 + t * 2.7 + x * 3.1) + 0.6 * Math.sin(y * 13.0 - t * 4.1)) * 0.55 * dt; }
          vx *= dr; vy *= dr; SPD[o + 2] = vx; SPD[o + 3] = vy; SPD[o] += vx * dt; SPD[o + 1] += vy * dt; SPD[o + 6] += SPD[o + 7] * dt;
        }
        if (w !== i) SPD.copyWithin(w * SST, o, o + SST);
        w++;
      }
      nsp = w;
    }
    /** this frame's sprites -> instances (smoke first: it sits behind the fire) */
    function packSprites() {
      nins = 0; nSmoke = 0;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < nsp; i++) {
          const o = i * SST, kd = SPD[o + 10]; if ((kd === SMOKE) !== (pass === 0)) continue;
          const age = SPD[o + 8]; if (age < 0) continue;
          const life = SPD[o + 9], u = Math.min(1, age / life), e = 1 - (1 - u) * (1 - u);
          const size = SPD[o + 4] + (SPD[o + 5] - SPD[o + 4]) * e, al = SPD[o + 19], stK = SPD[o + 20];
          const vx = SPD[o + 2], vy = SPD[o + 3], v = Math.hypot(vx, vy);
          let rot = SPD[o + 6], st = 0;
          if (al >= 1 && v > 0.02) rot = Math.atan2(vx, vy + (kd === FLAME || kd === LICK ? 0.35 : 0)) + SPD[o + 6];      // (v3 polish: its own lean kept on top of the heading)
          if (stK > 0 && size > 1e-5) st = Math.min(16, stK * v / size);
          const q = nins++ * 12;
          INS[q] = SPD[o]; INS[q + 1] = SPD[o + 1]; INS[q + 2] = size; INS[q + 3] = rot;
          INS[q + 4] = st; INS[q + 5] = u; INS[q + 6] = kd; INS[q + 7] = kd === ORB ? SPD[o + 11] / 32 : SPD[o + 11] + age * SPD[o + 12];
          INS[q + 8] = SPD[o + 13]; INS[q + 9] = SPD[o + 14]; INS[q + 10] = SPD[o + 15]; INS[q + 11] = SPD[o + 16];
        }
        if (pass === 0) nSmoke = nins;
      }
    }
    /** an LED orb this frame only (core = how white its heart is, 0..1) */
    function orbNow(x, y, size, c, k, core) { const o = sp(ORB, x, y, 0, 0, size, size, 1e-4, c[0], c[1], c[2], k, 0, 0, 0, 0, 0, 0); if (o >= 0) SPD[o + 11] = Math.round(clamp(core, 0, 1) * 32); }
    // ---- swirl ribbons (8 floats a vertex)
    const MAXSW = 30000, SWB = new Float32Array(MAXSW * 8); let nsw = 0;
    const SP2 = new Float32Array(2 * 512), SWD = new Float32Array(512), SA3 = new Float32Array(3 * 512), SU = new Float32Array(512);
    /** a ribbon with its length as u (a texture pans along it): at(i, out2), width(i), attr(i, out3 [erosion, heat, k]); kind 0 fire, 1 crimson energy */
    function swirl(n, at, width, attr, kind) {
      n = Math.min(n, 512); if (n < 2) return;
      for (let i = 0; i < n; i++) { at(i, t2); SP2[i * 2] = t2[0]; SP2[i * 2 + 1] = t2[1]; SWD[i] = width(i); attr(i, t4); SA3[i * 3] = t4[0]; SA3[i * 3 + 1] = t4[1]; SA3[i * 3 + 2] = t4[2]; SU[i] = i ? SU[i - 1] + Math.hypot(SP2[i * 2] - SP2[i * 2 - 2], SP2[i * 2 + 1] - SP2[i * 2 - 1]) : 0; }
      let pnx = 0, pny = 0;
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); let dx = SP2[i1 * 2] - SP2[i0 * 2], dy = SP2[i1 * 2 + 1] - SP2[i0 * 2 + 1]; const l = Math.hypot(dx, dy) || 1e-6; dx /= l; dy /= l;
        const nx = -dy * SWD[i], ny = dx * SWD[i];
        if (i > 0) {
          if (nsw + 6 > MAXSW) return;
          const j = i - 1, ax = SP2[j * 2], ay = SP2[j * 2 + 1], bx = SP2[i * 2], by = SP2[i * 2 + 1];
          const put = (x, y, v, c) => { const o = nsw++ * 8; SWB[o] = x; SWB[o + 1] = y; SWB[o + 2] = SU[c]; SWB[o + 3] = v; SWB[o + 4] = SA3[c * 3]; SWB[o + 5] = SA3[c * 3 + 1]; SWB[o + 6] = SA3[c * 3 + 2]; SWB[o + 7] = kind || 0; };
          put(ax + pnx, ay + pny, 1, j); put(ax - pnx, ay - pny, -1, j); put(bx + nx, by + ny, 1, i);
          put(ax - pnx, ay - pny, -1, j); put(bx - nx, by - ny, -1, i); put(bx + nx, by + ny, 1, i);
        }
        pnx = nx; pny = ny;
      }
    }
    /** a 2.5D helix: two strands winding round an axis (base bx, by; unit axis ax, ay; length L), radius R0 -> R1; the back
     *  half of each turn is dimmer and thinner, so it reads as a swirl round the thing, not a wave across it */
    function helix(bx, by, ax, ay, L, R0, R1, phase, turns, width, k, heat, ero, kind) {
      const segs = Math.max(8, Math.round(40 * TIER.swirl)), px = -ay, py = ax;
      for (let sN = 0; sN < 2; sN++) {
        const s0 = sN * Math.PI;
        swirl(segs + 1, (i, o) => { const f = i / segs, an = phase + s0 + f * turns * TAU, R = R0 + (R1 - R0) * f; o[0] = bx + ax * f * L + px * R * Math.sin(an); o[1] = by + ay * f * L + py * R * Math.sin(an); },
          (i) => { const f = i / segs, an = phase + s0 + f * turns * TAU; return width * (0.45 + 0.55 * (0.5 + 0.5 * Math.cos(an))) * Math.min(1, f * 6) * (1 - 0.6 * f); },
          (i, o) => { const f = i / segs, an = phase + s0 + f * turns * TAU; o[0] = ero + 0.35 * f * f; o[1] = heat * (1 - 0.35 * f); o[2] = k * (0.35 + 0.65 * (0.5 + 0.5 * Math.cos(an))); }, kind);
      }
    }
    /** the same helix wound round a path (newest point first): the fireball's spiral trail */
    function helixPath(pts, R0, phase, turns, width, k, heat, ero) {
      const n = pts.length; if (n < 3) return;
      for (let sN = 0; sN < 2; sN++) {
        const s0 = sN * Math.PI;
        const at = (i, o) => { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); let dx = pts[i1][0] - pts[i0][0], dy = pts[i1][1] - pts[i0][1]; const l = Math.hypot(dx, dy) || 1e-6; const f = i / (n - 1), an = phase + s0 + f * turns * TAU, R = R0 * (1 - 0.75 * f); o[0] = pts[i][0] - dy / l * R * Math.sin(an); o[1] = pts[i][1] + dx / l * R * Math.sin(an); };
        swirl(n, at, (i) => { const f = i / (n - 1), an = phase + s0 + f * turns * TAU; return width * (1 - f) * (0.45 + 0.55 * (0.5 + 0.5 * Math.cos(an))); },
          (i, o) => { const f = i / (n - 1), an = phase + s0 + f * turns * TAU; o[0] = ero + 0.5 * f; o[1] = heat * (1 - 0.4 * f); o[2] = k * (0.4 + 0.6 * (0.5 + 0.5 * Math.cos(an))); }, 0);
      }
    }
    // ---- the IMPACT STACK: an anime hit in layers. anticipation is the caller's; here: the impact star, an impact frame,
    // a sharp ring then a thick eroding one, a radial burst of flipbook fire, stretched shards, smoke that lingers
    let impT = 0, impX = 0, impY = 0, dimK = 0;
    const capped = () => !!G.alpha && !(shared.transparent && shared.transparent.flash === 'full');      // (camera mode: his face stays readable)
    let edgeK = 0;
    function impact(x, y, p, big, o2) {
      const op = o2 || {};
      if (capped()) { edgeK = Math.max(edgeK, 0.55 + 0.45 * big); big = Math.min(big, 0.2); p = Math.min(p, 0.55); }
      const B = 1 + big;
      const fsz = capped() ? 0.35 : 1;
      sp(FLASHK + (op.tint ? TINTK : 0), x, y, 0, 0, 0.10 * p * B * fsz, 0.50 * p * (1 + 0.6 * big) * fsz, 0.22 + 0.06 * big, op.tint ? op.tint[0] : 1, op.tint ? op.tint[1] : 1, op.tint ? op.tint[2] : 1, 1.25, 0, 0, 0, 0, rnd() * TAU, 0);
      if (op.frame !== false && !capped()) { impT = Math.max(impT, big > 0.5 ? 3 : 2); impX = x; impY = y; }
      sp(RINGK, x, y, 0, 0, 0.05, 0.80 * p * (1 + 0.5 * big), 0.40, 1, 1, 1, 1.3, 0, 0, 0, 0, rnd() * TAU, 0);
      sp(RINGK, x, y, 0, 0, 0.06, 0.56 * p * (1 + 0.4 * big), 0.75, 1, 1, 1, 1.0, 0, 0, 0, 0, rnd() * TAU, 0, 0.05);
      const nf = Math.round((20 + 18 * big) * RATE);
      for (let i = 0; i < nf; i++) { const an = i / nf * TAU + rnd() * 0.3, v = (1.0 + 1.3 * rnd()) * p * (1 + 0.5 * big); sp(FLAME, x + Math.cos(an) * 0.03, y + Math.sin(an) * 0.03, Math.cos(an) * v, Math.sin(an) * v, 0.06 * p, (0.18 + 0.10 * rnd()) * p * (1 + 0.4 * big), 0.45 + 0.35 * rnd(), 1.25, 1, 1, 1, 3.4, 0.55, 1, 0, 0, 0); }
      const ns = Math.round((46 + 40 * big) * RATE);
      for (let i = 0; i < ns; i++) { const an = rnd() * TAU, v = (2.0 + 2.6 * rnd()) * p * (1 + 0.4 * big); shard(x, y, Math.cos(an) * v, Math.sin(an) * v, 0.007 + 0.004 * rnd(), 0.25 + 0.35 * rnd(), 1.4, op.tint, -1.2); }
      const nk = Math.round((7 + 6 * big) * RATE);
      for (let i = 0; i < nk; i++) { const an = rnd() * TAU, v = 0.25 + 0.25 * rnd(); smoke(x + Math.cos(an) * 0.05 * p, y + Math.sin(an) * 0.05 * p, Math.cos(an) * v, Math.sin(an) * v + 0.12, 0.08 * p, (0.24 + 0.14 * rnd()) * p * (1 + 0.5 * big), 1.3 + 0.9 * rnd(), 1.0, 0.85); }
    }

    /** V3 PREWARM: one of everything, at zero size and zero light, on the effect's first frame (see WARM_PLAN) */
    function warmSpawn() {
      warmed = true;
      const kinds = [[FLAME, 'flame'], [SMOKE, 'smoke'], [SHARD, 'shard'], [ORB, 'orb'], [RINGK, 'ring'], [FLASHK, 'flash'], [BALL, 'ball'], [LICK, 'lick'], [SHARD + TINTK, 'shard-tint'], [RINGK + TINTK, 'ring-tint'], [FLASHK + TINTK, 'flash-tint']];
      for (const [kd, name] of kinds) if (sp(kd, 0, 0, 0, 0, 0, 0, 1e-4, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0) >= 0) warmedSet.add('kind:' + name);
      swirl(2, (i, o2) => { o2[0] = 0; o2[1] = i * 1e-4; }, () => 0, (i, o2) => { o2[0] = 1; o2[1] = 0; o2[2] = 0; }, 0);
      swirl(2, (i, o2) => { o2[0] = 0; o2[1] = i * 1e-4; }, () => 0, (i, o2) => { o2[0] = 1; o2[1] = 0; o2[2] = 0; }, 1);
      ribbon(2, (i, o2) => { o2[0] = 0; o2[1] = i * 1e-4; }, () => 0, (i, o4) => { o4[0] = 0; o4[1] = 0; o4[2] = 0; o4[3] = 0; }, () => 0);
      flare(0, 0, 0, [0, 0, 0], 0, 0);
      splat(0, 0, 0, 0, 1e-4, 0, 0, 0, 0);
      fireUntil = Math.max(fireUntil, tNow + 0.03); ptUntil = Math.max(ptUntil, tNow + 0.03); edgeK = Math.max(edgeK, 0.011);
      if (glv) { const m0 = glv.mode(); for (const g of PW.GLOVE_MODES || []) { glv.set(g.id); for (let f = 0; f < 5; f++) { glv.finger(f, 1, gc); glv.finger(f, -1, gc); } } glv.set(m0); warmedSet.add('glove-modes'); }
      for (const k of ['sprites', 'swirl', 'ribbon', 'flare', 'fluid', 'comp', 'dist', 'particles']) warmedSet.add(k);
    }

    // ---- state
    const hand = new Map();        // per hand id: last tips, poi, the flame's wrist angle ...
    const balls = [], whips = [], rings = [];
    const infAt = []; let mag = null;
    let orb = null, galaxy = null, inferno = 0, infK = 0, flash = 0, shake = 0, shakeX = 0, shakeY = 0, strobe = 0, rave = 0, raveOn = false, charge = 0, lastStats = {}, beatK = 0, tNow = 0, dtNow = 0;
    const lightAt = [0, 0, 0, 0], core = [0, 0, 0.05, 0], attr = new Float32Array(8), wind = new Float32Array(8);
    let fireUntil = -9, ptUntil = -9, distK = 0;
    // V3 GLOVING: the glove's colour modes (js/v9/hand-powers.js glove()), from the map; a 'glove' action steps them
    const glv = PW.glove ? PW.glove('crimson') : null, gc = [0, 0, 0, 0, 0];
    const mySeen = { map: -1, glove: -1, q: shared.qn };      // (a test fired before this effect was made is not replayed)
    let dropQ = null, impK = 0, warmed = false; const warmedSet = new Set();
    const col = [0, 0, 0], tmp = [0, 0, 0];
    /** a colour of the set: in the rave cycle every light runs round the wheel, each with its own lead */
    function tint(base, lead, out) { if (rave > 0.01) { hueRGB((tNow * 0.35 + lead) % 1, tmp); out[0] = mix(base[0], tmp[0], rave); out[1] = mix(base[1], tmp[1], rave); out[2] = mix(base[2], tmp[2], rave); } else { out[0] = base[0]; out[1] = base[1]; out[2] = base[2]; } return out; }
    function ring(x, y, power, o) { const q = Object.assign({ x, y, age: 0, life: 0.9, speed: 1.9, power, delay: 0 }, o); if (capped()) { q.power *= 0.35; q.speed *= 0.45; q.life *= 0.6; }      // (camera mode: the ring stays round his hands)
      rings.push(q); if (rings.length > 4) rings.shift(); }
    /** an explosion: a ball of fire thrown out by a radial gust (the fluid rolls it into a torus), shrapnel, sparks, light */
    function blast(x, y, p, big) {
      if (capped()) { p *= 0.45; big = 0; }
      const n = 10;
      for (let i = 0; i < n; i++) { const an = i / n * TAU + rnd() * 0.3, r0 = 0.03 * p, r1 = (0.10 + 0.05 * big) * p; splat(x + Math.cos(an) * r0, y + Math.sin(an) * r0, x + Math.cos(an) * r1, y + Math.sin(an) * r1, 0.05 * p, Math.cos(an) * (2.2 + 1.6 * big) * p, Math.sin(an) * (2.2 + 1.6 * big) * p, 0, 0); }
      splat(x, y, x, y + 0.02, (0.09 + 0.05 * big) * p, 0, 0.6, 1.45, 0.35);
      emit((1400 + 1000 * big) * p, x, y, x, y, 0, 0, 3.2 + 1.8 * big, TAU, 0.3, 0.9, SHRAP, 0, 0.06 + 0.06 * big, 0.8, 0);
      emit((900 + 700 * big) * p, x, y, x, y, 0, 0.6, 2.2 + big, TAU, 0.5, 1.4, SPARK, 0, 0.06 + 0.05 * big, 0.9, 0);
      emit(500 * p, x, y, x, y, 0, 0.5, 1.2, TAU, 0.8, 1.8, EMBERP, 1.4, 0.06, 1.3, 0);
      flash = Math.max(flash, (0.25 + 0.3 * big) * p); shake = Math.max(shake, (0.5 + 0.5 * big) * p);
      lamps.push([x, y, 0.9, 3.5 * p, 1.0, 0.75, 0.55]); blastLamp = { x, y, k: 3.0 * p * (1 + big) };
      fireUntil = Math.max(fireUntil, tNow + 5);
    }
    let blastLamp = null;

    const SNAP_C = [1, 0.82, 0.45];
    const GDEBUG = /[?&]gdebug=1/.test(String(root.location && root.location.search || '')) ? { el: null } : null;
    function fire(f, F) {
      let x = F.map.x(f.x * F.map.asp), y = F.map.y(f.y); const h = F.hands.find((q) => q.id === f.id) || null, p = clamp(f.power || 1, 0.4, 1.6);
      if (f.action === 'snap') {      // DEC 12 OWNER: a pinch SNAPS: a hot spark burst between thumb and index, at once
        const sx = h && h.pts ? (h.pts[8] + h.pts[16]) / 2 : x, sy = h && h.pts ? (h.pts[9] + h.pts[17]) / 2 : y, Ls = h && h.L ? h.L / 0.18 : 1;
        flare(sx, sy, 0.06 * Ls, SNAP_C, 1.3, 0);
        for (let i = 0; i < 28; i++) { const a = rnd() * Math.PI * 2, v = 0.4 + rnd() * 0.9; shard(sx, sy, Math.cos(a) * v, Math.sin(a) * v, 0.005, 0.25 + 0.3 * rnd(), 1.4, SNAP_C, 0); }
        return;
      }
      for (const fn of listeners) { try { fn({ action: f.action, gesture: f.gesture, x: f.x, y: f.y, power: p, t: F.t }); } catch (e) { /* a listener's own trouble */ } }
      if (f.action === 'glove') { if (glv) glv.next(); return; }
      if (f.action === 'fireball') {      // V3: a WIND-UP in the palm (0.18 s: it gathers, shards rush in), then the spinning sun flies
        { const sg = x < 0 ? -1 : 1, tx = sg * 0.54, ty = 0.86; balls.push({ x, y, vx: (tx - x) / 1.2, vy: (ty - y) / 1.2, age: -0.18, life: 1.1, r: 0.06, p, path: [], spin: rnd() * TAU }); }
        for (let i = 0; i < 26; i++) { const an = rnd() * TAU, R = 0.22 + 0.1 * rnd(); shard(x + Math.cos(an) * R, y + Math.sin(an) * R, -Math.cos(an) * R / 0.16, -Math.sin(an) * R / 0.16, 0.006, 0.16, 1.2, null, 0); }
        sp(RINGK, x, y, 0, 0, 0.34, 0.06, 0.18, 1, 1, 1, 1.1, 0, 0, 0, 0, 0, 0);
      }
      else if (f.action === 'whip') { whips.push({ id: f.id, x, y, age: 0, life: 1.35, a0: Math.atan2(0.35, x > 0 ? -1 : 1), p, cracked: false, pts: null }); }
      else if (f.action === 'shockwave') { for (let i = 0; i < 3; i++) ring(x, y, p * (1 - 0.25 * i), { delay: i * 0.10, speed: 2.2 - 0.35 * i, life: 1.0 }); blast(x, y, p, 0); impact(x, y, 1.1 * p, 0.6); for (let i = 1; i < 3; i++) sp(RINGK, x, y, 0, 0, 0.05, (0.9 + 0.3 * i) * p, 0.55, 1, 1, 1, 1.1 - 0.25 * i, 0, 0, 0, 0, rnd() * TAU, 0, 0.09 * i); }
      else if (f.action === 'magnet') { mag = { id: f.id, x, y, t: 0, dur: 0.85, glow: 0, done: false }; }
      else if (f.action === 'summon') {
        { const up = F.hands.filter((q) => q.k > 0.3 && q.y > -0.55); if (up.length) { const ux = up.reduce((s2, q) => s2 + q.x, 0) / up.length, uy = up.reduce((s2, q) => s2 + q.y, 0) / up.length; x = clamp(ux, -A + 0.3, A - 0.3); y = uy; } }      // born on the raised hand(s), in frame
        galaxy = { x, y, age: 0, life: 3.8, r: clamp((f.spread || 0.3) * F.map.s * 0.55, 0.18, 0.42) };
        const R = galaxy.r;
        // (the arms are the shader's disc now; particle arm-stars settled into a bright ring, which read wrong)
        emit(600, x, y, x, y, 0, 0, 0.01, TAU, 3.2, 3.8, STAR, P_WHITE, R * 0.45, 0.35);
        flash = Math.max(flash, 0.12); ring(x, y, 0.6, { speed: 1.0 }); ptUntil = Math.max(ptUntil, tNow + 4.5);
      }
      else if (f.action === 'drop') {      // V3: a BREATH IN first (0.15 s: the picture dims, a ring and shards rush to his hands), then the hit
        dropQ = { x, y, p, at: tNow + 0.15 }; const cz = capped() ? 0.45 : 1;
        sp(RINGK, x, y, 0, 0, 0.95 * cz, 0.04, 0.15, 1, 1, 1, 1.3 * cz, 0, 0, 0, 0, 0, 0);
        for (let i = 0; i < 40; i++) { const an = rnd() * TAU, R = (0.45 + 0.3 * rnd()) * cz; shard(x + Math.cos(an) * R, y + Math.sin(an) * R, -Math.cos(an) * R / 0.15, -Math.sin(an) * R / 0.15, 0.007, 0.15, 1.3, null, 0); }
      }
      else if (f.action === 'confetti') {
        for (const [pp, n] of [[P_CRIMSON, 2200], [P_CHROME, 2000], [P_WHITE, 1400], [P_GOLD, 600]]) emit(n, x, y, x, y, 0, 2.6, 2.4, 1.6, 2.8, 4.2, GLITTER, pp, 0.03, 1);
        emit(500, x, y, x, y, 0, 2.0, 2.5, 1.4, 0.4, 0.9, SPARK, 0, 0.02); flash = Math.max(flash, 0.10); lamps.push([x, y, 0.5, 1.2, 0.9, 0.9, 0.95]); ptUntil = Math.max(ptUntil, tNow + 5);
        sp(FLASHK + TINTK, x, y, 0, 0, 0.08, 0.36, 0.2, 1, 0.9, 0.9, 1.0, 0, 0, 0, 0, rnd() * TAU, 0); sp(RINGK + TINTK, x, y, 0, 0, 0.05, 0.6, 0.5, 0.9, 0.92, 1.0, 1.0, 0, 0, 0, 0, 0, 0);
        for (let i = 0; i < 70 * RATE; i++) { const an = Math.PI / 2 + (rnd() - 0.5) * 2.2, v = 1.4 + 1.8 * rnd(); shard(x, y, Math.cos(an) * v, Math.sin(an) * v, 0.007, 0.5 + 0.4 * rnd(), 1.2, [CRIMSON, CHROME, WHITE, GOLD][i & 3], -1.6); }
      }
      else if (f.action === 'hype') { for (const sx of [-0.12, 0, 0.12]) emit(150, x + sx, y, x + sx, y, sx * 6, 2.6, 1.8, 0.7, 0.7, 1.5, SPARK, 0, 0.11); emit(260, x - 0.2, y, x + 0.2, y, 0, 0.9, 1.7, 2.2, 1.0, 1.8, LED, P_GOLD, 0.06); emit(200, x - 0.2, y, x + 0.2, y, 0, 0.7, 1.5, 2.4, 1.0, 1.8, LED, P_CRIMSON, 0.06); for (let q = 0; q < 5; q++) { const jx = x + (q - 2) * 0.06; splat(jx, y + 0.05, jx, y + 0.12, 0.03, (q - 2) * 0.4, 3.0, 1.2, 0.05); } ring(x, y, 0.75, { speed: 1.3 }); flash = Math.max(flash, 0.12);
        // V3: each jet is a column of flipbook fire and shards, with a hit at the root
        for (const sx of [-0.12, 0, 0.12]) { for (let i = 0; i < 14 * RATE; i++) sp(FLAME, x + sx + (rnd() - 0.5) * 0.03, y + 0.02, sx * 5 + (rnd() - 0.5) * 0.4, 1.6 + 1.4 * rnd(), 0.04, 0.12 + 0.06 * rnd(), 0.45 + 0.3 * rnd(), 1.2, 1, 1, 1, 1.6, 0.4, 1, 0, 0, 0, i * 0.02); for (let i = 0; i < 26 * RATE; i++) shard(x + sx, y, sx * 6 + (rnd() - 0.5) * 0.9, 2.0 + 1.8 * rnd(), 0.006, 0.4 + 0.4 * rnd(), 1.3, null, -2.0); }
        impact(x, y + 0.03, 0.55, 0, { frame: false }); }
      else if (f.action === 'inferno') { inferno = 2.6; shake = Math.max(shake, 0.35); fireUntil = Math.max(fireUntil, tNow + 7); }
    }

    function frame(F) {
      const t = F.t, dt = Math.min(F.dt, 0.05), au = F.au, s = F.snap || { aspect: 0.5625, hands: [], events: [] };
      tNow = t; dtNow = dt;
      if (shared.map && mySeen.map !== shared.mapV) { mySeen.map = shared.mapV; const m = pw.setMap(shared.map); if (glv && m) { glv.set(m.glove || 'crimson'); glv.setDrop(m.gloveDrop !== false); } }
      if (glv && shared.glove && mySeen.glove !== shared.gloveV) { mySeen.glove = shared.gloveV; glv.set(shared.glove); }
      if (glv) glv.step(t, dt, au);
      stepSprites(dt, t); nsw = 0; if (!warmed) warmSpawn(); if (impT > 0) impT--; dimK = Math.max(0, dimK - dt * 3); edgeK = Math.max(0, edgeK - dt * 4);
      for (const q of shared.queue) if (q.n > mySeen.q) { mySeen.q = q.n; pw.fire(q.action, q.more); }
      const r = pw.step(t, dt, s, { level: au.level, kickNow: au.kickNow, hitNow: au.hitNow });
      if (GDEBUG && pw.debug && root.document) {      // DEC 12: ?gdebug=1 shows each hand's gesture, confidence and its one power
        if (!GDEBUG.el) { const d = root.document.createElement('div'); d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;font:600 14px monospace;color:#ffd27a;background:#000a;padding:6px 8px;white-space:pre;pointer-events:none'; root.document.body.appendChild(d); GDEBUG.el = d; }
        GDEBUG.el.textContent = pw.debug(s).map((q) => 'hand ' + q.id + ': ' + q.pose + ' ' + q.conf + ' (' + q.for + ' s) -> ' + q.power).join('\n') + (r.fired.length ? '\nfired: ' + r.fired.map((f) => f.action).join(', ') : '');
      }
      raveOn = r.rave; rave += ((raveOn ? 1 : 0) - rave) * (1 - Math.exp(-dt * 3)); charge = r.charge;
      beatK = clamp(au.kick, 0, 1); strobe = Math.max(strobe - dt, au.kickNow > 0.55 ? 0.16 : 0);
      const gate = strobe > 0 ? (Math.floor(t * 22) & 1 ? 1.6 : 0.0) : 1;      // the LEDs strobe on the kick: dashed trails
      const pulse = 1 + 0.9 * beatK + 0.5 * au.bass;
      nspl = 0; nrb = 0; nfl = 0; ne = 0; emitted = 0; lamps.length = 0; blastLamp = null;
      attr[3] = 0; attr[7] = 0; wind.fill(0); core[3] = 0;
      for (const f of r.fired) fire(f, F);
      // the music's own drop: a burst from his hands
      if (au.hitNow > 0.5 && F.hands.length) { for (const h of F.hands) { ring(h.x, h.y, 0.55, { speed: 1.7 }); emit(700, h.x, h.y, h.x, h.y, 0, 0, 2.2, TAU, 0.4, 1.0, SPARK, 0, 0.02); splat(h.x, h.y, h.x, h.y + 0.03, 0.05, 0, 1, 1.3, 0); impact(h.x, h.y, 0.55, 0, { frame: false }); } if (capped()) edgeK = 1; else impT = Math.max(impT, 2); impX = F.hands[0].x; impY = F.hands[0].y; flash = Math.max(flash, 0.22); shake = Math.max(shake, 0.4); strobe = 0.6; fireUntil = Math.max(fireUntil, t + 4); }
      // the drop's hit, after its breath in
      if (dropQ) { const q = dropQ; if (!capped()) dimK = Math.max(dimK, 0.9); if (t >= q.at) { dropQ = null; dimK = 0; shake = Math.max(shake, 1.0 * q.p); ring(q.x, q.y, 1.25, { speed: 2.7, life: 1.1 }); ring(q.x, q.y, 0.8, { speed: 1.6, delay: 0.08 }); blast(q.x, q.y, q.p, 1); impact(q.x, q.y, 1.2 * q.p, 1); strobe = 1.2; flash = Math.max(flash, 0.35); } }
      const gst = glv ? glv.state() : { bass: au.bass, kick: beatK, mode: 'crimson' };
      const heldOf = (a, id) => { const l = r.held[a]; if (!l) return 0; let k = 0; for (const q of l) if (q.id === id) k = Math.max(k, q.k); return k; };
      for (const id of hand.keys()) if (!F.hands.some((h) => h.id === id)) hand.delete(id);
      let lx = 0, ly = 0, lw = 0, wi = 0;
      for (const h of F.hands) {
        let st = hand.get(h.id); if (!st) { st = { ang: null, w: 0, poi: null, px: h.x, py: h.y }; hand.set(h.id, st); }
        const camT = !!G.alpha, mapNow = pw.map ? pw.map() : null, trailsOK = !camT || !!(mapNow && mapNow.camTrails);      // (camera mode: trails off unless the card's 'Trails on camera' is on)
        const busy = Object.keys(r.held).some((a) => heldOf(a, h.id) > 0.01), idleK = busy ? 0.6 : 0.12;      // DEC 12 OWNER: no power on = the fingertips barely glow (no idle spray)
        const P = h.pts, L = h.L, hsp = Math.hypot(h.vx, h.vy), fast = camT ? ss(0.45, 1.1, hsp) : 0.2 + 0.8 * ss(0.2, 0.8, hsp), kT = trailsOK ? heldOf('trails', h.id) : 0, Ls = L / 0.18;
        if (wi < 2) { wind[wi * 4] = h.x; wind[wi * 4 + 1] = h.y; wind[wi * 4 + 2] = clamp(h.vx, -4, 4); wind[wi * 4 + 3] = clamp(h.vy, -4, 4); wi++; }
        // ---- the glove set: ten LED fingertips, always lit (a small flare each); with TRAILS on they write ribbons and shed LED dust
        // V3 GLOVING: each fingertip is an LED ORB (a crisp hot core in a coloured halo, sized by the bass, glinting on the kick)
        // in the glove's colour mode; with TRAILS on, each writes a long-exposure TRACER that keeps the colour (and the bass-driven
        // width) of every moment, so a mode that changes leaves multi-coloured streaks, and a strobe leaves dashes
        for (let f = 0; f < 5; f++) {
          const j = 4 + f * 4, x = P[j * 2], y = P[j * 2 + 1];
          if (glv) { glv.finger(f, h.side, gc); if (gst.mode === 'crimson' && rave > 0.01) { tint(CRIMSON, f * 0.17 + (h.side > 0 ? 0 : 0.5), col); gc[0] = col[0]; gc[1] = col[1]; gc[2] = col[2]; } }
          else { tint(FINGERS[f], f * 0.17, col); gc[0] = col[0]; gc[1] = col[1]; gc[2] = col[2]; gc[3] = 1; gc[4] = 0.5; }
          const kickGate = gst.mode === 'crimson' ? (gate > 0 ? 1 : 0.25) : 1, lit = gc[3] * kickGate;
          const osz = 0.013 * Ls * (0.85 + 0.55 * gst.bass + 0.25 * beatK) * (kT > 0.01 ? 1.25 : 1);
          if (!camT || kT > 0.01) orbNow(x, y, osz * (busy ? 1 : 0.6), gc, h.k * lit * (kT > 0.01 ? 1.0 : idleK) * (camT ? fast : 1), gc[4]);      // (camera mode: no fingertip lights on his real hands unless the trails are on and he moves)
          if (kT > 0.01) {
            const k = h.k * kT * pulse * (0.55 + 0.8 * ss(0.15, 1.6, hsp));
            track(h.id + ':' + f, x, y, fast * lit * (gst.mode === 'crimson' ? 1 + 1.2 * Math.min(1, strobe / 0.16) : 1.4), { life: 0.65, w: 0.012 * Ls, pw: 0.012 * Ls * (0.7 + 0.8 * gst.bass + 0.4 * gst.kick), c: gc.slice(0, 3), k: k * 2.8, core: 0.9, fall: 1.0, grad: rave > 0.01 ? 'rave' : gst.mode === 'crimson' ? 'fire' : 'hue', wave: 0.18 + 0.4 * gst.bass });
            flare(x, y, 0.034 * Ls * (0.9 + 0.5 * gst.bass), gc, 0.75 * h.k * kT * lit * fast, 0);      // the LIGHT: a big soft glow round the hot orb, like an LED glove on a long exposure
            const nd = cnt(kT * h.k * (14 + 90 * ss(0.2, 2.0, hsp)));
            for (let q = 0; q < nd; q++) shard(x, y, h.vx * 0.2 + (rnd() - 0.5) * 0.5, h.vy * 0.2 + (rnd() - 0.5) * 0.5, 0.004, 0.25 + 0.35 * rnd(), 1.1 * lit, gc, -0.4);
            ptUntil = Math.max(ptUntil, t + 1.2);
          }
        }
        // ---- the wrist's turn (the flame swirls with it) and the palm's place
        const ang = Math.atan2(P[19] - P[1], P[18] - P[0]); let w = 0;
        if (st.ang !== null && dt > 0) { let d = ang - st.ang; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; w = clamp(d / dt, -9, 9); }
        st.ang = ang; st.w += (w - st.w) * (1 - Math.exp(-dt / 0.08));
        const cx = (P[0] + P[10] + P[18] + P[34]) / 4, cy = (P[1] + P[11] + P[19] + P[35]) / 4;
        // ---- PALM FLAME: fire bending. Heat and an updraft are poured into the fluid at the palm; his hand's motion and the
        // turn of his wrist are poured in as velocity (the flame follows and curls); embers ride it up.
        const kF = heldOf('flame', h.id);
        st.flame = kF;
        if (kF > 0.01) {
          const pk = h.k * kF * (0.85 + 0.35 * au.bass + 0.6 * beatK), Lf = Math.max(L, 0.19);
          const y0 = cy + 0.20 * Lf, jx = (rnd() - 0.5) * 0.25 * Lf;
          for (let q = -1; q <= 1; q++) { const qx = cx + q * 0.13 + (rnd() - 0.5) * 0.08; splat(qx, y0, qx + h.vx * dt + (rnd() - 0.5) * 0.08, y0 + 0.14, 0.13 + 0.03 * rnd(), h.vx * 0.55 + (rnd() - 0.5) * 1.2 - q * 0.25, 1.05 + 0.5 * rnd() + h.vy * 0.4, (1.3 - 0.15 * Math.abs(q)) * (0.8 + 0.4 * rnd()) * pk, 0.16); }
          splat(cx, cy + 0.04, cx, cy + 0.08, 0.045, 0, 0.6, 1.85 * pk, 0);
          for (let q = 0; q < 4; q++) { const lx0 = cx + (rnd() - 0.5) * 0.30, ly0 = y0 + 0.05 + rnd() * 0.12; splat(lx0, ly0, lx0 + (rnd() - 0.5) * 0.03, ly0 + 0.06, 0.022 + 0.012 * rnd(), (rnd() - 0.5) * 1.6, 2.6 + 1.4 * rnd(), 1.25 * pk, 0.05); }      // fine licks: thin hot jets that tear upward
          if (Math.abs(st.w) > 0.5) for (const sd of [-1, 1]) splat(cx + sd * 0.35 * Lf, y0 + 0.25 * Lf, cx + sd * 0.35 * Lf, y0 + 0.35 * Lf, 0.16 * Lf, 0, -sd * st.w * 0.12, 0, 0);      // the wrist's turn: a shear either side (the flame twists with it)
          emit(dt * 110 * pk, cx - 0.3 * Lf, cy + 0.2 * Lf, cx + 0.3 * Lf, cy + 0.25 * Lf, h.vx * 0.3, 0.9, 0.7, 1.2, 0.8, 2.0, EMBERP, 1.25, 0.02, 1.2);
          flare(cx, cy + 0.14 * Lf, 0.012 * Ls, EMBER, 0.9 * pk, 0);
          // V3 (the Katon stack): flipbook flame BODY sprites, a hotter CORE, narrow LICKS tearing up, SHARD sparks, SMOKE off the
          // top, and two eroding SWIRL ribbons winding round the column (the wrist's turn winds them faster)
          { const Lc = Lf / 0.19, bx = cx, by = y0 - 0.03 * Lc, sz = (0.85 + 0.3 * gst.bass);
            st.wind = (st.wind || 0) + dt * (6.5 + st.w * 1.2);
            for (let q = cnt(58 * pk); q > 0; q--) flame(bx + (rnd() - 0.5) * 0.11 * Lc, by + rnd() * 0.03, h.vx * 0.45 + (rnd() - 0.5) * 0.25, 0.42 + 0.35 * rnd() + Math.max(0, h.vy) * 0.3, 0.07 * Lc * sz, (0.19 + 0.08 * rnd()) * Lc * sz, 0.55 + 0.30 * rnd(), 1.1, 1);
            for (let q = cnt(30 * pk); q > 0; q--) flame(bx + (rnd() - 0.5) * 0.05 * Lc, by + 0.01, h.vx * 0.4, 0.32 + 0.2 * rnd(), 0.05 * Lc * sz, (0.10 + 0.03 * rnd()) * Lc * sz, 0.30 + 0.12 * rnd(), 1.4, 1.1);
            for (let q = cnt(16 * pk); q > 0; q--) flame(bx + (rnd() - 0.5) * 0.18 * Lc, by + 0.04 * Lc, h.vx * 0.3 + (rnd() - 0.5) * 0.3, 0.9 + 0.45 * rnd(), 0.05 * Lc, 0.13 * Lc * sz, 0.35 + 0.15 * rnd(), 1.0, 1, LICK);
            for (let q = cnt(16 * pk); q > 0; q--) shard(bx + (rnd() - 0.5) * 0.1 * Lc, by + 0.08 * Lc, h.vx * 0.3 + (rnd() - 0.5) * 0.9, 0.9 + 0.8 * rnd(), 0.005, 0.5 + 0.4 * rnd(), 1.2, null, -0.7);
            for (let q = cnt(5 * pk); q > 0; q--) smoke(bx + (rnd() - 0.5) * 0.08 * Lc, by + 0.40 * Lc, (rnd() - 0.5) * 0.1, 0.22 + 0.1 * rnd(), 0.07 * Lc, 0.24 * Lc, 1.3 + 0.6 * rnd(), 0.8, 0.7);
            helix(bx, by, 0, 1, 0.52 * Lc, 0.10 * Lc, 0.035 * Lc, st.wind, 1.5, 0.020 * Lc, 0.95 * pk, 0.95, 0.10 + 0.12 * (1 - beatK), 0); }
          lamp(cx + 0.05, cy + 0.38, 1.0, EMBER, 4.5 * pk * (0.8 + 0.4 * rnd())); lamp(cx, cy + 0.08, 0.5, [1.0, 0.5, 0.15], 1.6 * pk);
          lx += cx * kF; ly += (cy + 0.3 * L) * kF; lw += kF; fireUntil = Math.max(fireUntil, t + 4); ptUntil = Math.max(ptUntil, t + 2.5);
        }
        // ---- POI: a weight on a tether; gravity, a fixed length, and his hand. An LED head writes a long ribbon (the
        // flower of a poi spin); out of the rave it is a FIRE poi: the head drags fire through the fluid
        const kP = heldOf('poi', h.id);
        if (kP > 0.01) {
          const Lt = 0.34 * Math.min(1, kP * 1.5), sgn = r.spin[h.id] || 0;
          if (!st.poi) st.poi = { x: cx, y: cy - 0.02, ox: cx, oy: cy - 0.02, lx: cx, ly: cy - 0.02 };
          const p = st.poi, N = 4, sd = dt / N; p.lx = p.x; p.ly = p.y;
          for (let k = 0; k < N; k++) {
            const ax = st.px + (cx - st.px) * ((k + 1) / N), ay = st.py + (cy - st.py) * ((k + 1) / N);
            let vx = (p.x - p.ox) * 0.9992, vy = (p.y - p.oy) * 0.9992; p.ox = p.x; p.oy = p.y;
            const rx = p.x - ax, ry = p.y - ay, rl = Math.hypot(rx, ry) || 1e-6; vx += -ry / rl * sgn * 7.5 * sd * sd; vy += rx / rl * sgn * 7.5 * sd * sd;
            p.x += vx; p.y += vy - 4.2 * sd * sd;
            const dx = p.x - ax, dy = p.y - ay, d = Math.hypot(dx, dy) || 1e-6; if (d > Lt || k === N - 1) { const q = Math.max(d, 1e-6), want = d > Lt ? Lt : d; p.x = ax + dx / q * want; p.y = ay + dy / q * want; }
          }
          const a = h.k * kP * pulse, pvx = (p.x - p.lx) / Math.max(dt, 1e-3), pvy = (p.y - p.ly) / Math.max(dt, 1e-3);
          ribbon(8, (i, o) => { const u = i / 7; o[0] = cx + (p.x - cx) * u; o[1] = cy + (p.y - cy) * u - Math.sin(u * Math.PI) * 0.012; }, () => 0.0022, (i, o) => { o[0] = CHROME[0]; o[1] = CHROME[1]; o[2] = CHROME[2]; o[3] = 0.25 * a; }, () => 0.2);
          tint(h.side > 0 ? CRIMSON : WHITE, h.side > 0 ? 0 : 0.5, col);
          track(h.id + ':poi', p.x, p.y, rave > 0.5 ? (gate > 0 ? 1 : 0) : 1, { life: 0.7, w: 0.013 * (0.9 + 0.4 * beatK), c: col.slice(), k: a * 1.5, core: 1.0, grad: rave > 0.5 ? 'rave' : 'fire', wave: 0.15 });
          if (rave < 0.5) { splat(p.lx, p.ly, p.x, p.y, 0.030, pvx * 0.25, pvy * 0.25 + 0.3, 1.45 * a, 0.15); emit(dt * 140 * a, p.lx, p.ly, p.x, p.y, pvx * 0.3, pvy * 0.3, 0.6, TAU, 0.5, 1.4, EMBERP, 1.4, 0.01, 1.2); fireUntil = Math.max(fireUntil, t + 4); }
          emit(dt * 90 * a, p.lx, p.ly, p.x, p.y, pvx * 0.15, pvy * 0.15, 0.9, TAU, 0.25, 0.7, SPARK, 0, 0.004, 0.9);
          flare(p.x, p.y, 0.010, col, 1.1 * a, 0); lamp(p.x, p.y, 0.35, rave < 0.5 ? EMBER : col, 1.1 * a);
          lx += p.x * kP * 0.6; ly += p.y * kP * 0.6; lw += kP * 0.6; ptUntil = Math.max(ptUntil, t + 1.5);
        } else st.poi = null;
        // ---- CHARGE: a sun forms in the fist. The light of the whole picture spirals into it, space bends toward it,
        // arcs crawl off it; heat shimmers round it
        const kC = heldOf('charge', h.id);
        if (kC > 0.01) {
          const n = (700 + 3000 * charge) * dt * kC;
          emit(n * 0.5, cx, cy, cx, cy, 0, 0, 0.4, TAU, 1.4, 2.2, SEEK, charge > 0.5 ? P_GOLD : P_EMBER, 0.85, 1, -0.6);
          emit(n * 0.5, cx, cy, cx, cy, 0, 0, 0.4, TAU, 1.4, 2.2, SEEK, P_CRIMSON, 0.45, 0.8, -1.2);
          attr[0] = cx; attr[1] = cy; attr[2] = 3.0 + 9.0 * charge; attr[3] = 1;
          core[0] = cx; core[1] = cy; core[2] = (0.05 + 0.19 * charge * charge) * (1 + 0.12 * beatK); core[3] = kC * (0.35 + 0.9 * charge);
          splat(cx, cy, cx, cy + 0.01, 0.05 * (0.5 + charge), 0, 0.3, 0.6 * charge * kC, 0);
          if (charge > 0.3 && rnd() < 0.55) { const nb = 1 + (charge * 3.5 | 0); for (let b = 0; b < nb; b++) { const an = rnd() * TAU, R = (0.10 + 0.22 * rnd()) * (0.6 + charge); bolt(cx, cy, cx + Math.cos(an) * R, cy + Math.sin(an) * R, kC * charge * (0.6 + 0.6 * rnd()), 0.004 + 0.003 * charge); } }
          flare(cx, cy, 0.02 + 0.035 * charge, charge > 0.6 ? HOT : CRIMSON, kC * (0.5 + 1.5 * charge), 0);
          lamp(cx, cy, 0.5 + 0.4 * charge, charge > 0.6 ? WHITE : CRIMSON, kC * (0.6 + 2.6 * charge));
          if (charge > 0.6) shake = Math.max(shake, 0.12 * charge);
          for (let q = cnt(50 * kC * (0.4 + charge)); q > 0; q--) { const an = rnd() * TAU, R = 0.25 + 0.2 * rnd(); shard(cx + Math.cos(an) * R, cy + Math.sin(an) * R, -Math.cos(an) * R / 0.3, -Math.sin(an) * R / 0.3, 0.005, 0.3, 1.0 + charge, charge > 0.6 ? GOLD : CRIMSON, 0); }
          if (au.kickNow > 0.55) sp(RINGK + TINTK, cx, cy, 0, 0, 0.30 + 0.2 * charge, 0.04, 0.22, 1.0, 0.1 + 0.6 * charge, 0.05 + 0.3 * charge, 1.0 + charge, 0, 0, 0, 0, 0, 0);
          orbNow(cx, cy, 0.03 + 0.05 * charge, CRIMSON, kC * (0.5 + charge), 0.3 + 0.7 * charge);
          lx += cx * kC * charge; ly += cy * kC * charge; lw += kC * charge; ptUntil = Math.max(ptUntil, t + 2.5); fireUntil = Math.max(fireUntil, t + 3);
        }
        // ---- LASER: from the fingertip, the way the finger points
        const kL = heldOf('laser', h.id);
        st.beam = kL > 0.01 ? { x: P[16], y: P[17], dx: h.dir[0], dy: h.dir[1], k: kL * h.k } : null;
        if (st.beam) {
          let far = 9; const bm = st.beam; if (bm.dx > 1e-4) far = Math.min(far, (A - bm.x) / bm.dx); if (bm.dx < -1e-4) far = Math.min(far, (-A - bm.x) / bm.dx); if (bm.dy > 1e-4) far = Math.min(far, (1 - bm.y) / bm.dy); if (bm.dy < -1e-4) far = Math.min(far, (-1 - bm.y) / bm.dy);
          const ex = bm.x + bm.dx * (far - 0.02), ey = bm.y + bm.dy * (far - 0.02), fk = bm.k * (0.8 + 0.5 * beatK + 0.3 * rnd());
          flare(ex, ey, 0.035, HOT, 1.6 * fk, 0); flare(bm.x, bm.y, 0.022, HOT, 1.2 * fk, 0);
          splat(ex, ey, ex - bm.dx * 0.06, ey - bm.dy * 0.06, 0.05, -bm.dx * 0.8, -bm.dy * 0.8 + 0.4, 1.5 * fk, 0.2);
          emit(dt * 900 * bm.k, ex, ey, ex, ey, -bm.dx * 1.6, -bm.dy * 1.6, 1.4, 2.6, 0.25, 0.8, SPARK, 0, 0.01);
          lamp(bm.x + bm.dx * 0.15, bm.y + bm.dy * 0.15, 0.45, CRIMSON, 1.8 * fk);
          orbNow(bm.x, bm.y, 0.035 * (1 + 0.4 * beatK), CRIMSON, 1.2 * bm.k, 0.85);
          for (let q = cnt(45 * bm.k); q > 0; q--) flame(ex + (rnd() - 0.5) * 0.04, ey + (rnd() - 0.5) * 0.04, -bm.dx * (0.6 + 0.6 * rnd()) + (rnd() - 0.5) * 0.5, -bm.dy * (0.6 + 0.6 * rnd()) + 0.3, 0.03, 0.10 + 0.05 * rnd(), 0.25 + 0.15 * rnd(), 1.3, 1);
          for (let q = cnt(70 * bm.k); q > 0; q--) { const an = Math.atan2(-bm.dy, -bm.dx) + (rnd() - 0.5) * 2.4, v = 1.2 + 1.8 * rnd(); shard(ex, ey, Math.cos(an) * v, Math.sin(an) * v, 0.005, 0.25 + 0.3 * rnd(), 1.3, null, -1.5); }
          if (au.kickNow > 0.55) sp(RINGK, ex, ey, 0, 0, 0.04, 0.26, 0.3, 1, 1, 1, 1.2, 0, 0, 0, 0, rnd() * TAU, 0);
          fireUntil = Math.max(fireUntil, t + 3); ptUntil = Math.max(ptUntil, t + 1.5);
        }
        // ---- THE ORB: held in the pinch; dragging it paints with light
        const kO = heldOf('orb', h.id);
        if (kO > 0.01) {
          const ox = (P[8] + P[16]) / 2, oy = (P[9] + P[17]) / 2;
          if (!orb || orb.id !== h.id) orb = { id: h.id, x: ox, y: oy, lx: ox, ly: oy, k: 0 };
          orb.lx = orb.x; orb.ly = orb.y; orb.x += (ox - orb.x) * (1 - Math.exp(-dt * 22)); orb.y += (oy - orb.y) * (1 - Math.exp(-dt * 22)); orb.k = kO * h.k; orb.live = true;
        }
        st.px = cx; st.py = cy;
      }
      // the orb
      if (orb) {
        if (!orb.live) orb.k -= dt * 3; orb.live = false;
        if (orb.k <= 0) orb = null;
        else {
          const pk = orb.k * (0.85 + 0.35 * beatK), R = 0.27 * (1 + 0.15 * beatK);
          for (let i = 0; i < 3; i++) { const tl = i * 1.047 + 0.4, ct = Math.cos(tl), sn = Math.sin(tl), a0 = tNow * (7 + i * 1.3) + i * 2.1, at = (a) => [orb.x + Math.cos(a) * R * ct - Math.sin(a) * R * 0.62 * sn, orb.y + Math.cos(a) * R * sn + Math.sin(a) * R * 0.62 * ct];
            ribbon(14, (j, o) => { const q = at(a0 - j * 0.16); o[0] = q[0]; o[1] = q[1]; }, (j) => 0.004 * (1 - j / 15), (j, o) => { o[0] = 1; o[1] = i === 1 ? 0.35 : 0.06; o[2] = i === 1 ? 0.12 : 0.04; o[3] = pk * 1.4 * (1 - j / 14); }, (j) => 1 - j / 14);
            const q = at(a0); flare(q[0], q[1], 0.006, HOT, pk, 0); }
          const drag = ss(0.15, 0.6, Math.hypot(orb.x - orb.lx, orb.y - orb.ly) / Math.max(dt, 1e-3));
          tint(CRIMSON, 0.3, col); track('orb', orb.x, orb.y, 1, { life: 0.9, w: 0.018 * drag + 0.002, c: col.slice(), k: orb.k * 1.3 * drag, core: 0.9 });
          emit(dt * 500 * orb.k, orb.x, orb.y, orb.x, orb.y, 0, 0, 0.9, TAU, 0.3, 0.9, LED, P_WHITE, 0.12, 1); emit(dt * 300 * orb.k, orb.x, orb.y, orb.x, orb.y, 0, 0, 0.7, TAU, 0.3, 0.9, LED, P_CRIMSON, 0.16, 1);
          flare(orb.x, orb.y, 0.05, HOT, orb.k * 1.4, 0); lamp(orb.x, orb.y, 0.8, WHITE, 3.0 * orb.k);
          orbNow(orb.x, orb.y, 0.07 * (1 + 0.25 * gst.bass), CRIMSON, orb.k * 1.1, 0.8);
          if (au.kickNow > 0.55) { sp(RINGK + TINTK, orb.x, orb.y, 0, 0, 0.12, 0.48, 0.4, 1.0, 0.25, 0.2, 1.2 * orb.k, 0, 0, 0, 0, rnd() * TAU, 0); for (let q = 0; q < 24 * RATE; q++) { const an = rnd() * TAU, v = 0.9 + 0.8 * rnd(); shard(orb.x + Math.cos(an) * 0.1, orb.y + Math.sin(an) * 0.1, Math.cos(an) * v, Math.sin(an) * v, 0.005, 0.3, 1.2 * orb.k, WHITE, 0); } }
          if (rnd() < 0.5 * orb.k) { const an = rnd() * TAU, rr = R * (1.1 + 0.6 * rnd()); bolt(orb.x, orb.y, orb.x + Math.cos(an) * rr, orb.y + Math.sin(an) * rr, orb.k, 0.005); }
          ptUntil = Math.max(ptUntil, t + 1.5);
        }
      }
      // ---- fireballs: a ball of fire that comes at the glass, rolling, leaving a wake of fire; it bursts at the end
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        if (b.age < 0) {      // V3: the wind-up in the palm: the sun gathers (anticipation)
          b.age += dt; const w = clamp(1 + b.age / 0.18, 0, 1);
          sp(BALL, b.x, b.y, 0, 0, 0.17 * b.p * w * w, 0.17 * b.p * w * w, 1e-4, 1.2, 1, 1, 1.2, 0, 0, 0, 0, b.spin, 0);
          flare(b.x, b.y, 0.03 * w, HOT, 1.2 * w, 0); lamp(b.x, b.y, 0.5, EMBER, 2.5 * w); fireUntil = Math.max(fireUntil, t + 5); ptUntil = Math.max(ptUntil, t + 3);
          continue;
        }
        const ox = b.x, oy = b.y; b.age += dt; b.x += b.vx * dt; b.y += b.vy * dt; const u = b.age / b.life; b.r = (0.19 + 0.19 * u) * b.p;
        // V3: a big stylized spinning sun (toon bands, a dark-red rim, tongues torn off it) with a SPIRAL TRAIL of eroding swirl
        // ribbons wound round its path, flipbook fire streaming off its back, shards and smoke in its wake
        { b.path.unshift([b.x, b.y]); if (b.path.length > 22) b.path.pop(); b.spin += dt * 7;
          const spd = Math.hypot(b.vx, b.vy) || 1, dx = b.vx / spd, dy = b.vy / spd;
          sp(BALL, b.x, b.y, 0, 0, b.r * 1.05, b.r * 1.05, 1e-4, 1.25, 1, 1, 1.25, 0, 0, 0, 0, b.spin, 0);
          for (let q = cnt(120); q > 0; q--) { const sd = (rnd() - 0.5) * 1.3 * b.r; flame(b.x - dx * b.r * 0.5 - dy * sd, b.y - dy * b.r * 0.5 + dx * sd, -dx * spd * (0.15 + 0.2 * rnd()), -dy * spd * (0.15 + 0.2 * rnd()) + 0.15, 0.35 * b.r, (0.75 + 0.35 * rnd()) * b.r, 0.30 + 0.22 * rnd(), 1.15, 1); }
          for (let q = cnt(50); q > 0; q--) { const an = Math.atan2(-dy, -dx) + (rnd() - 0.5) * 1.6, v = 0.6 + 1.2 * rnd(); shard(b.x - dx * b.r * 0.4, b.y - dy * b.r * 0.4, Math.cos(an) * v, Math.sin(an) * v, 0.006, 0.35 + 0.3 * rnd(), 1.3, null, -0.8); }
          for (let q = cnt(9); q > 0; q--) smoke(b.x - dx * b.r, b.y - dy * b.r, (rnd() - 0.5) * 0.2, 0.15, 0.4 * b.r, 0.9 * b.r, 1.0 + 0.5 * rnd(), 1.0, 0.75);
          helixPath(b.path, b.r * 0.95, -b.spin * 1.2, 1.6, b.r * 0.32, 1.1, 1.0, 0.06); }
        splat(ox - b.vx * dt * 2, oy - b.vy * dt * 2, ox, oy, b.r * 0.45, -b.vx * 0.45, -b.vy * 0.45 + 0.3, 1.2, 0.3); track('fb' + i, b.x, b.y, 1, { life: 0.7, w: b.r * 0.35, c: EMBER, k: 1.6, core: 0.7 });      // the trail: fire left behind it
        for (let q = 0; q < 5; q++) { const an = rnd() * TAU; splat(b.x + Math.cos(an) * b.r * 0.85, b.y + Math.sin(an) * b.r * 0.85, b.x + Math.cos(an) * b.r * 1.15, b.y + Math.sin(an) * b.r * 1.15, b.r * 0.12, Math.cos(an) * 1.2, Math.sin(an) * 1.2 + 0.4, 0.55, 0.2); }      // a dark-red boiling rim      // the ball's surface boils: licks thrown off it
        emit(dt * 700, ox, oy, b.x, b.y, -b.vx * 0.3, -b.vy * 0.3, 1.0, TAU, 0.4, 1.2, EMBERP, 1.6, b.r * 0.6, 1.3);
        flare(b.x, b.y, b.r * 0.25, HOT, 1.2, 0); lamp(b.x, b.y, 0.4 + b.r * 2, EMBER, 3.0 + 3 * u);
        if (core[3] < 0.05) { core[0] = b.x; core[1] = b.y; core[2] = b.r * 0.75; core[3] = 0.25 * (1 - ss(0.85, 1, u)); }      // (v3: only the space-bend; the BALL sprite is the ball)      // the ball itself: the plasma sun (boiling filaments, crimson corona)
        lx += b.x * 1.5; ly += b.y * 1.5; lw += 1.5; fireUntil = Math.max(fireUntil, t + 5); ptUntil = Math.max(ptUntil, t + 3);
        if (u >= 1 || Math.abs(b.x) > A + 0.1 || b.y > 1.1) { const bx = clamp(b.x, -A, A), by = clamp(b.y, -1, 1); ring(bx, by, 0.9 * b.p, { speed: 1.6 }); blast(bx, by, 0.8 * b.p, 0); impact(bx, by, 0.95 * b.p, 0.4); balls.splice(i, 1); }
      }
      // ---- the flame whip: a tapered rope of fire that uncoils from the hand and cracks at the tip; it drags fire through the air
      for (let i = whips.length - 1; i >= 0; i--) {
        const w = whips[i]; w.age += dt; const u = w.age / w.life, h = F.hands.find((q) => q.id === w.id); if (h) { w.x = h.x; w.y = h.y; }
        if (u >= 1) { whips.splice(i, 1); continue; }
        const N = 34, turn = w.x > 0 ? -1 : 1, seg1 = 1.45 * w.p / N, fade = 1 - ss(0.80, 1, u), grow = ss(0, 0.07, u);
        const pts = []; let x = w.x, y = w.y; pts.push([x, y, 0]);
        for (let k = 1; k <= N; k++) {
          const sK = k / N, ph = clamp(u * 3.4 - sK * 1.05, 0, 1), e = ph * ph * (3 - 2 * ph);
          const an = w.a0 + turn * (2.5 * (1 - e) - 0.25 * Math.sin(e * Math.PI)) + turn * 0.5 * Math.sin(sK * 5 - u * 9) * (1 - e) * sK;
          x += Math.cos(an) * seg1 * grow; y += Math.sin(an) * seg1 * grow; pts.push([x, y, Math.exp(-Math.pow((ph - 0.55) / 0.35, 2))]);
        }
        if (w.pts) { const b = pts[N], a = w.pts[N]; splat(a[0], a[1], b[0], b[1], 0.035, (b[0] - a[0]) / dt * 0.1, 0.6, 1.2 * fade, 0.05); for (let k = 4; k <= N; k += 6) emit(dt * 160 * fade, w.pts[k][0], w.pts[k][1], pts[k][0], pts[k][1], 0, 0.5, 0.5, TAU, 0.3, 0.9, EMBERP, 1.3, 0.01, 1.2); }      // the rope sheds embers and its tip drags fire (no swept sheet: that read as stripes)
        ribbon(N + 1, (k, o) => { o[0] = pts[k][0]; o[1] = pts[k][1]; }, (k) => 0.05 + 0.10 * Math.pow(1 - k / N, 1.2), (k, o) => { o[0] = 1.0; o[1] = 0.05; o[2] = 0.02; o[3] = (0.5 + 0.5 * pts[k][2]) * fade; }, () => 0.0);      // the rope's crimson glow (a sheath under the authored rope)
        // V3: the rope is an eroding swirl ribbon (a flame texture panning down it, toon bands, a dark rim), a hot core rope in it,
        // flipbook fire shed along it
        swirl(N + 1, (k, o) => { o[0] = pts[k][0]; o[1] = pts[k][1]; }, (k) => (0.016 + 0.07 * Math.pow(1 - k / N, 1.2)) * (0.6 + 0.4 * grow), (k, o) => { o[0] = 0.04 + 0.5 * (1 - fade) + 0.25 * Math.pow(k / N, 3); o[1] = 0.75 + 0.45 * pts[k][2]; o[2] = 1.1 * fade; }, 0);
        swirl(N + 1, (k, o) => { o[0] = pts[k][0]; o[1] = pts[k][1]; }, (k) => (0.006 + 0.022 * Math.pow(1 - k / N, 1.3)), (k, o) => { o[0] = 0.08 + 0.5 * (1 - fade); o[1] = 1.0 + 0.3 * pts[k][2]; o[2] = 1.2 * fade; }, 0);
        if (w.pts) for (let q = cnt(80 * fade); q > 0; q--) { const k = 2 + (rnd() * (N - 2) | 0), a = w.pts[k], b2 = pts[k]; flame(b2[0], b2[1], (b2[0] - a[0]) / dt * 0.12, (b2[1] - a[1]) / dt * 0.12 + 0.35, 0.03, (0.07 + 0.05 * (1 - k / N)) * (0.8 + 0.4 * rnd()), 0.25 + 0.15 * rnd(), 1.15, 1); }
        const tip = pts[N]; w.tx = tip[0]; w.ty = tip[1]; w.pts = pts;
        if (grow > 0.5) track('whip' + i, tip[0], tip[1], 1, { life: 0.35, w: 0.010, c: EMBER, k: 1.2 * fade, core: 1 });
        if (!w.cracked && u * 3.4 - 1.05 >= 0.9) { w.cracked = true; emit(900, w.tx, w.ty, w.tx, w.ty, 0, 0, 3.6, TAU, 0.2, 0.6, SPARK, 0, 0.005); ring(w.tx, w.ty, 0.7, { speed: 1.6, life: 0.45 }); impact(w.tx, w.ty, 0.6, 0); splat(w.tx, w.ty, w.tx, w.ty, 0.05, 0, 0.5, 2.0, 0.2); flash = Math.max(flash, 0.22); shake = Math.max(shake, 0.4); w.snap = 0.12; lamps.push([w.tx, w.ty, 0.6, 3.0, 1, 0.8, 0.6]); }
        if (w.snap > 0) { w.snap -= dt; flare(w.tx, w.ty, 0.05, HOT, 2.0 * w.snap / 0.12, 0); }
        lamp(w.tx, w.ty, 0.4, EMBER, 1.2 * fade);
        lx += w.tx * 0.8; ly += w.ty * 0.8; lw += 0.8; fireUntil = Math.max(fireUntil, t + 4); ptUntil = Math.max(ptUntil, t + 2);
      }
      // ---- flame pillars (the horns): the fluid is fed from the bottom of the picture and from his hands: walls of fire
      if (inferno > 0) {
        inferno -= dt; infK = Math.min(1, inferno / 0.6, (2.6 - inferno) / 0.25);
        infAt.length = 0;
        for (const h of F.hands) if (infAt.length < 2) infAt.push([h.x, h.y - 0.1 * h.L, Math.max(0.08, 0.45 * Math.max(h.L, 0.15))]);
        for (const sx of [-A * 0.72, A * 0.72]) infAt.push([sx, -1.02, 0.13]);
        for (const q of infAt) {
          const k = infK * (0.9 + 0.5 * beatK);
          for (let j = 0; j < 3; j++) { const jx = (rnd() - 0.5) * q[2] * 1.4; splat(q[0] + jx, q[1], q[0] + jx * 0.6, q[1] + q[2] * 1.0, q[2] * (0.38 + 0.2 * rnd()), (rnd() - 0.5) * 0.9, 2.2 * k, 1.15 * k * (0.8 + 0.4 * rnd()), 0.25); }
          for (let j = 0; j < 3; j++) { const jx = (rnd() - 0.5) * q[2] * 1.8; splat(q[0] + jx, q[1] + q[2] * 0.3, q[0] + jx, q[1] + q[2] * 0.6, 0.02 + 0.012 * rnd(), (rnd() - 0.5) * 1.6, 3.2 + 1.5 * rnd(), 1.3 * k, 0.05); }      // licks
          emit(dt * 260 * infK, q[0] - q[2], q[1], q[0] + q[2], q[1] + 0.05, 0, 1.8, 1.0, 0.8, 0.8, 2.2, EMBERP, 1.6, 0.02, 1.4);
          // V3: a pillar of flipbook fire (body, licks), shards, smoke off its crown, two swirls winding up it
          { const Q = q[2] / 0.13, kk = k, up = 0.6 + 0.4 * Q, fl = (kind, x, y, vx, vy, s0, s1, life, heat, k2) => { const o3 = sp(kind, x, y, vx, vy, s0, s1, life, heat, rnd() < 0.5 ? -1 : 1, 1, k2, 1.5, 0.85, 1, 0, (rnd() - 0.5) * 0.45, 0, 0); return o3; };
            // (v3 polish) ONE continuous column: overlapping bodies of varied size / lean / mirror / frame, a white-hot core
            // running up the middle, taller licking tips torn off the crown
            for (let j = cnt(52 * infK); j > 0; j--) { const sz = 0.8 + 0.9 * rnd(); fl(FLAME, q[0] + (rnd() - 0.5) * q[2] * 0.75, q[1] + rnd() * q[2] * 0.4, (rnd() - 0.5) * 0.18, (0.9 + 0.7 * rnd()) * up, 0.5 * q[2] * sz, (1.15 + 0.5 * rnd()) * q[2] * sz, 0.6 + 0.35 * rnd(), 1.05, kk); }
            for (let j = cnt(24 * infK); j > 0; j--) fl(FLAME, q[0] + (rnd() - 0.5) * q[2] * 0.22, q[1] + rnd() * q[2] * 0.3, (rnd() - 0.5) * 0.08, (1.3 + 0.5 * rnd()) * up, 0.3 * q[2], 0.6 * q[2], 0.5 + 0.25 * rnd(), 1.6, kk * 1.1);
            for (let j = cnt(18 * infK); j > 0; j--) fl(LICK, q[0] + (rnd() - 0.5) * q[2] * 0.9, q[1] + q[2] * (3.0 + 2.5 * rnd()), (rnd() - 0.5) * 0.35, (1.5 + 0.8 * rnd()) * up, 0.5 * q[2], (1.4 + 0.8 * rnd()) * q[2], 0.35 + 0.25 * rnd(), 0.95, kk);
            swirl(24, (i, o2) => { const f = i / 23; o2[0] = q[0] + Math.sin(f * 9 + tNow * 5 + q[0] * 7) * q[2] * 0.08; o2[1] = q[1] + f * q[2] * 6.0; }, (i) => q[2] * 0.20 * (1 - 0.7 * i / 23), (i, o2) => { o2[0] = 0.10 + 0.4 * Math.pow(i / 23, 2); o2[1] = 1.15; o2[2] = 0.9 * infK; }, 0);
            for (let j = cnt(26 * infK); j > 0; j--) shard(q[0] + (rnd() - 0.5) * q[2], q[1] + q[2], (rnd() - 0.5) * 1.0, 1.4 + 1.4 * rnd(), 0.006, 0.5 + 0.4 * rnd(), 1.3, null, -1.0);
            for (let j = cnt(5 * infK); j > 0; j--) smoke(q[0] + (rnd() - 0.5) * q[2], q[1] + q[2] * 6.0, (rnd() - 0.5) * 0.15, 0.3, 0.7 * q[2], 2.2 * q[2], 1.2 + 0.6 * rnd(), 0.9, 0.7);
            helix(q[0], q[1], 0, 1, q[2] * 6.5, q[2] * 1.0, q[2] * 0.35, tNow * 6 + q[0] * 9, 2.2, q[2] * 0.22, 1.0 * infK, 1.0, 0.10, 0); }
          lamp(q[0], q[1] + 0.35, 0.7, EMBER, 2.2 * infK); lx += q[0] * infK; ly += (q[1] + 0.3) * infK; lw += infK;
        }
        fireUntil = Math.max(fireUntil, t + 5); ptUntil = Math.max(ptUntil, t + 3);
      } else infK = 0;
      // ---- the summoned galaxy: twenty thousand stars on a tilted disc, turning between his hands (the nearer the heart, the faster)
      if (galaxy) {
        galaxy.age += dt;
        { const up = F.hands.filter((q) => q.k > 0.3 && q.y > -0.55); let gx = null, gy = null;      // on the hands: between them when both are up, else on the one that is up (a lowered hand must not drag it under his chin)
          if (up.length >= 2) { gx = (up[0].x + up[1].x) / 2; gy = (up[0].y + up[1].y) / 2; } else if (up.length === 1) { gx = up[0].x; gy = up[0].y; }
          if (gx !== null) { gx = clamp(gx, -A + 0.3, A - 0.3); galaxy.x += (gx - galaxy.x) * (1 - Math.exp(-dt * 5)); galaxy.y += (gy - galaxy.y) * (1 - Math.exp(-dt * 5)); } }
        const gk = Math.min(1, galaxy.age / 0.4) * (1 - ss(galaxy.life - 0.8, galaxy.life, galaxy.age));
        attr[4] = galaxy.x; attr[5] = galaxy.y; attr[6] = galaxy.r; attr[7] = Math.max(0.02, gk) * (1 + 0.6 * beatK);
        flare(galaxy.x, galaxy.y, 0.03 + 0.02 * beatK, HOT, gk * 1.6, 0); lamp(galaxy.x, galaxy.y, 0.6, WHITE, 1.6 * gk);
        if (!galaxy.opened) { galaxy.opened = true; sp(RINGK + TINTK, galaxy.x, galaxy.y, 0, 0, 0.05, galaxy.r * 2.4, 0.6, 1, 0.85, 0.8, 1.2, 0, 0, 0, 0, 0, 0); sp(FLASHK + TINTK, galaxy.x, galaxy.y, 0, 0, 0.05, 0.3, 0.2, 1, 0.9, 0.85, 1.0, 0, 0, 0, 0, rnd() * TAU, 0); }
        for (let q = 0; q < 14; q++) { const an = q * 2.399 + galaxy.age * (0.9 - q * 0.03), rr = galaxy.r * (0.25 + 0.06 * q), tw = Math.max(0, Math.sin(galaxy.age * 3 + q * 1.7)); orbNow(galaxy.x + Math.cos(an) * rr, galaxy.y + Math.sin(an) * rr * 0.58, 0.012 * (1 + 0.8 * gst.kick), q & 1 ? WHITE : CRIMSON, gk * (0.3 + 0.9 * tw * tw + 0.6 * gst.kick), 0.8); }
        if (galaxy.age > galaxy.life) { galaxy = null; attr[7] = 0; }
      }
      // ---- THE MAGNET: thousands of lights stream INTO the palm from the edges of the picture, faster as they arrive
      if (mag) {
        const hh = hand.get(mag.id); if (hh) { mag.x = hh.px; mag.y = hh.py; } mag.t += dt;
        if (mag.t < mag.dur) {
          const n = dt * 9000;
          for (let q = 0; q < 2; q++) if (rnd() < 0.7) { const sx = rnd() < 0.5 ? (rnd() < 0.5 ? -A : A) : (rnd() * 2 - 1) * A, sy = Math.abs(sx) >= A ? rnd() * 2 - 1 : (rnd() < 0.5 ? -1 : 1); bolt(sx, sy, mag.x, mag.y, 0.9, 0.006); }      // arcs ripped in from the frame edges
          emit(n * 0.25, -A - 0.05, -1, -A - 0.05, 1, 0.6, 0, 0.6, 1.2, 1.3, 1.8, SEEK, P_CRIMSON, 0.02, 1); emit(n * 0.25, A + 0.05, -1, A + 0.05, 1, -0.6, 0, 0.6, 1.2, 1.3, 1.8, SEEK, P_EMBER, 0.02, 1);
          emit(n * 0.25, -A, 1.05, A, 1.05, 0, -0.6, 0.6, 1.2, 1.3, 1.8, SEEK, P_GOLD, 0.02, 1); emit(n * 0.25, -A, -1.05, A, -1.05, 0, 0.6, 0.6, 1.2, 1.3, 1.8, SEEK, P_CRIMSON, 0.02, 1);
          // V3: shards stream in from the frame's edges, two energy arms spiral into the palm
          for (let q = cnt(160); q > 0; q--) { const e = rnd(), sx = e < 0.5 ? (rnd() < 0.5 ? -A : A) : (rnd() * 2 - 1) * A, sy = e < 0.5 ? rnd() * 2 - 1 : (rnd() < 0.5 ? -1 : 1), dx = mag.x - sx, dy = mag.y - sy, l = Math.hypot(dx, dy) || 1, v = l / 0.55; shard(sx, sy, dx / l * v, dy / l * v, 0.006, 0.5, 1.2, [CRIMSON, GOLD, WHITE][q % 3], 0); }
          for (let a2 = 0; a2 < 2; a2++) swirl(30, (i, o) => { const f = i / 29, r2 = 0.03 + 0.55 * f, an = a2 * Math.PI + mag.t * 5 - f * 5.5; o[0] = mag.x + Math.cos(an) * r2; o[1] = mag.y + Math.sin(an) * r2; }, (i) => 0.035 * (1 - i / 29) + 0.006, (i, o) => { o[0] = 0.08 + 0.4 * (i / 29); o[1] = 0.9; o[2] = 1.1; }, 1);
        }
        if (mag.t < mag.dur + 0.6) { attr[0] = mag.x; attr[1] = mag.y; attr[2] = 9; attr[3] = 1; }
        mag.glow = Math.max(0, mag.glow - dt * 4); if (mag.t > 0.3 && mag.t < mag.dur + 0.5) mag.glow = Math.min(1.6, mag.glow + dt * 3);
        const gk = Math.min(1.6, mag.glow); flare(mag.x, mag.y, 0.02 + 0.02 * gk, HOT, gk, 0); lamp(mag.x, mag.y, 0.5, WHITE, 1.5 * gk);
        if (!mag.done && mag.t > mag.dur + 0.55) { mag.done = true; flash = Math.max(flash, 0.2); ring(mag.x, mag.y, 0.6, { speed: 1.2, life: 0.4 }); emit(800, mag.x, mag.y, mag.x, mag.y, 0, 0, 1.8, TAU, 0.3, 0.8, SPARK, 0, 0.02); impact(mag.x, mag.y, 0.6, 0); mag.glow = 1.6; }
        if (mag.t > mag.dur + 1.2) mag = null;
        ptUntil = Math.max(ptUntil, t + 2.5);
      }
      // ---- what the drawing needs
      for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i]; q.age += dt; if (q.age - q.delay > q.life) rings.splice(i, 1); }
      if (rings.length) { fireUntil = Math.max(fireUntil, t + 0.5); ptUntil = Math.max(ptUntil, t + 2); }
      if (emittedTotal && ne) ptUntil = Math.max(ptUntil, t + 4.5);
      flash = Math.max(0, flash - dt * (1.6 + 4 * flash)); shake = Math.max(0, shake - dt * 2.4);
      const sh = shake * shake; shakeX = sh * 0.016 * Math.sin(t * 71); shakeY = sh * 0.016 * Math.sin(t * 57 + 1.3);
      if (lw > 0) { lightAt[0] += (lx / lw - lightAt[0]) * 0.3; lightAt[1] += (ly / lw - lightAt[1]) * 0.3; } lightAt[3] += (Math.min(1.6, lw) - lightAt[3]) * (1 - Math.exp(-dt * 8));
      if (flash > 0.05 && blastLamp) lamps.push([blastLamp.x, blastLamp.y, 1.2, blastLamp.k, 1, 0.85, 0.7]);
      drawTracks();
      shared.light = lightAt[3];      // SHOW BUILD (Dec 11): how much power light is on screen now (0..1.6, smoothed); the 3D world dims under it (js/v9/world3d-host.js)
      if (nsp || nsw) ptUntil = Math.max(ptUntil, t + 0.1);
      lastStats = { tier: tierName, fired: r.fired.map((f) => f.action), held: Object.keys(r.held), charge: r.charge, rave: raveOn, emitted, emittedTotal, splats: nspl, ribbonVerts: nrb, flares: nfl, tracks: tracks.size, lamps: lamps.length,
        rings: rings.length, balls: balls.length, whips: whips.length, sprites: nsp, swirlVerts: nsw, glove: glv ? glv.state().mode : 'crimson', impact: impT, warmed: Array.from(warmedSet), inferno: infK, orb: orb ? [orb.x, orb.y, orb.k] : null, galaxy: !!galaxy, magnet: mag ? mag.t : -1, core: core[3], fire: t < fireUntil, particles: t < ptUntil, model: !!(HM && HM.mesh), failed: FILES.failed };
      return palette;
    }
    const palette = { rim: [1.0, 0.16, 0.10], glow: [0.5, 0.03, 0.02], fill: [0.012, 0.008, 0.008], style: [0.55, 0.3, 0.9, 0.5] };
    /** the hottest lights, for the Mask's face (mask-looks.js uHL / uHLc): up to 4 of [x, y, reach, strength] + their colours */
    const HL = new Float32Array(16), HLC = new Float32Array(12), LOUT = { pos: HL, col: HLC, n: 0 };
    function lights() {
      HL.fill(0); HLC.fill(0);
      const L = lamps.slice().sort((a, b) => b[3] - a[3]); let n = 0;
      for (const q of L) { if (n >= 4) break; HL[n * 4] = q[0]; HL[n * 4 + 1] = q[1]; HL[n * 4 + 2] = q[2]; HL[n * 4 + 3] = q[3]; HLC[n * 3] = q[4]; HLC[n * 3 + 1] = q[5]; HLC[n * 3 + 2] = q[6]; n++; }
      LOUT.n = n; return LOUT;
    }

    // ---------------------------------------------------------------- drawing
    let fv = 0, ft = 0, fp = 0, pf = 0, simT = 0;
    const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    function stepFluid(o, X) {
      const tx = [1 / FW, 1 / FH], dt = dtNow; simT += dt;
      gl.viewport(0, 0, FW, FH); gl.bindVertexArray(o.tri);
      // the splats: velocity added, heat as the hottest
      if (nspl) {
        gl.enable(gl.BLEND); gl.bindVertexArray(o.spl.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.spl.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, SPL.subarray(0, nspl * 12));
        o.pSpl.use().u('uA', A);
        gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, o.vel[fv].fbo); o.pSpl.u('uMode', 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nspl);
        gl.blendEquation(gl.MAX); gl.bindFramebuffer(gl.FRAMEBUFFER, o.temp[ft].fbo); o.pSpl.u('uMode', 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nspl); gl.blendEquation(gl.FUNC_ADD);
        gl.disable(gl.BLEND); gl.bindVertexArray(o.tri);
      }
      const T0 = o.temp[ft].tex;
      // velocity: advected (and heat rises in it), curl, vorticity confinement, divergence, pressure, projection
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.vel[1 - fv].fbo); o.pAdv.use().ui('uVel', 0).ui('uSrc', 0).ui('uTemp', 1).u('uTx', tx).u('uDt', dt).u('uDiss', 0.35).u('uBuoy', 1.6 * FH / 2).u('uMode', 0).u('uT', simT).u('uA', A).u('uCool', 0);
      G.bindTex(0, o.vel[fv].tex); G.bindTex(1, T0); tri(); fv = 1 - fv;
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.curl.fbo); o.pCurl.use().ui('uVel', 0).u('uTx', tx); G.bindTex(0, o.vel[fv].tex); tri();
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.vel[1 - fv].fbo); o.pVort.use().ui('uVel', 0).ui('uCurl', 1).u('uTx', tx).u('uDt', dt).u('uK', 20.0); G.bindTex(0, o.vel[fv].tex); G.bindTex(1, o.curl.tex); tri(); fv = 1 - fv;
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.div.fbo); o.pDiv.use().ui('uVel', 0).u('uTx', tx); G.bindTex(0, o.vel[fv].tex); tri();
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.pres[1 - fp].fbo); o.pPres.use().ui('uP', 0).ui('uDiv', 1).u('uTx', tx).u('uKeep', 0.8); G.bindTex(0, o.pres[fp].tex); G.bindTex(1, o.div.tex); tri(); fp = 1 - fp;
      o.pPres.u('uKeep', 0);
      for (let i = 0; i < TIER.jacobi; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, o.pres[1 - fp].fbo); G.bindTex(0, o.pres[fp].tex); tri(); fp = 1 - fp; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.vel[1 - fv].fbo); o.pGrad.use().ui('uP', 0).ui('uVel', 1).u('uTx', tx); G.bindTex(0, o.pres[fp].tex); G.bindTex(1, o.vel[fv].tex); tri(); fv = 1 - fv;
      // temperature and soot, carried by the new velocity
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.temp[1 - ft].fbo); o.pAdv.use().ui('uVel', 0).ui('uSrc', 1).ui('uTemp', 1).u('uMode', 1).u('uCool', 0.72).u('uDiss', 0).u('uBuoy', 0); G.bindTex(0, o.vel[fv].tex); G.bindTex(1, o.temp[ft].tex); tri(); ft = 1 - ft;
    }
    function stepParticles(o) {
      gl.viewport(0, 0, PWD, PHT); gl.bindFramebuffer(gl.FRAMEBUFFER, o.pf[1 - pf]); gl.bindVertexArray(o.tri); gl.disable(gl.BLEND);
      const ru = new Float32Array(16); rings.forEach((q, i) => { const age = q.age - q.delay; if (i > 3 || age < 0) return; const u = age / q.life; ru[i * 4] = q.x; ru[i * 4 + 1] = q.y; ru[i * 4 + 2] = 0.03 + q.speed * (1 - Math.pow(1 - u, 2.4)) * q.life * 0.75; ru[i * 4 + 3] = q.power * (1 - u) * (1 - u); });
      o.pUpd.use().ui('uPA', 0).ui('uPB', 1).ui('uVel', 2).ui('uW', PWD).ui('uNE', ne).u('uDt', dtNow).u('uT', tNow).u('uHead', head).u('uN', NP).u('uSeed', (rnd() * 1000) | 0).u('uA', A).u('uFluidK', tNow < fireUntil ? 2 / FH : 0)
        .uv('uE0', 4, E0).uv('uE1', 4, E1).uv('uE2', 4, E2).uv('uE3', 4, E3).uv('uEC', 1, EC).uv('uAttr', 4, attr).uv('uRing', 4, ru).uv('uWind', 4, wind);
      G.bindTex(0, o.pa[pf]); G.bindTex(1, o.pb[pf]); G.bindTex(2, o.vel[fv].tex); tri();
      pf = 1 - pf; head = (head + emitted) % NP;
    }
    function ringU() { const rg = new Float32Array(16); rings.forEach((q, i) => { const age = q.age - q.delay; if (i > 3 || age < 0) return; const u = age / q.life; rg[i * 4] = q.x; rg[i * 4 + 1] = q.y; rg[i * 4 + 2] = 0.03 + q.speed * (1 - Math.pow(1 - u, 2.4)) * q.life * 0.75; rg[i * 4 + 3] = q.power * (1 - u) * (1 - u); }); return rg; }
    /** BEHIND the hands: the simulations step, and the scene (the face) is redrawn displaced */
    function drawBehind(X) {
      const fireOn = tNow < fireUntil, ptOn = tNow < ptUntil || ne > 0;
      if (!fireOn && !ptOn && !nrb && !nfl && !rings.length && !g && !nsp) return;
      const o = init();
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
      if (fireOn) stepFluid(o, X);
      if (ptOn) stepParticles(o);
      const ru = ringU(), anyRing = ru[3] + ru[7] + ru[11] + ru[15] > 0.01;
      distK = fireOn || anyRing || core[3] > 0.01 || impT > 0 || dimK > 0.01 || edgeK > 0.01 ? 1 : 0;
      if (distK) {
        G.bindScene(); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, o.copy.fbo); gl.blitFramebuffer(0, 0, G.W, G.H, 0, 0, G.W, G.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        G.bindScene(); if (G.alpha) gl.colorMask(true, true, true, false); gl.disable(gl.BLEND); gl.bindVertexArray(o.tri);
        o.pDist.use().ui('uCopy', 0).ui('uTemp', 1).u('uA', A).u('uT', tNow).u('uHaze', fireOn ? 1 : 0).u('uFTx', [1 / FW, 1 / FH]).uv('uRing', 4, ru).u('uCore', [core[0], core[1], core[2], core[3]]).u('uImp', [impX, impY, impT > 0 ? 1 : 0, dimK]).u('uEdge', edgeK);
        G.bindTex(0, o.copy.tex); G.bindTex(1, o.temp[ft].tex); tri();
      }
      G.bindScene(); if (G.alpha) gl.colorMask(true, true, true, false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(null);
    }
    /** IN FRONT of the hands: the light buffer (ribbons, particles, flares), then onto the scene with the fire and the shapes of light */
    function draw(X) {
      if (!g) { if (nsp) init(); else return; }
      const o = g, fireOn = tNow < fireUntil, ptOn = tNow < ptUntil;
      if (G.alpha) gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, o.fx.fbo); gl.viewport(0, 0, XW, XH); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      if (nrb) { o.pRb.use().u('uA', A); gl.bindVertexArray(o.rb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.rb.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, RB.subarray(0, nrb * 8)); gl.drawArrays(gl.TRIANGLES, 0, nrb); }
      if (ptOn) {
        const pal = new Float32Array(18); for (let i = 0; i < 6; i++) { pal[i * 3] = PAL[i][0]; pal[i * 3 + 1] = PAL[i][1]; pal[i * 3 + 2] = PAL[i][2]; }
        o.pPt.use().ui('uPA', 0).ui('uPB', 1).ui('uW', PWD).u('uA', A).u('uT', tNow).u('uRave', rave).u('uStretch', 1 / 30 * 1.6).u('uPx', 2 / XH).uv('uPal', 3, pal);
        G.bindTex(0, o.pa[pf]); G.bindTex(1, o.pb[pf]); gl.bindVertexArray(o.tri); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NP);
      }
      if (nfl) { o.pFl.use().u('uA', A); gl.bindVertexArray(o.fl.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.fl.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, FLR.subarray(0, nfl * 8)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nfl); }
      // onto the scene (camera mode: light only, the layer's alpha is the sprites')
      G.bindScene(); if (G.alpha) gl.colorMask(true, true, true, false); gl.bindVertexArray(o.tri); gl.blendFunc(gl.ONE, gl.ONE);
      const bm = new Float32Array(8), bk = new Float32Array(4); let nb = 0;
      for (const [, st] of hand) if (st.beam && nb < 2) { bm[nb * 4] = st.beam.x; bm[nb * 4 + 1] = st.beam.y; bm[nb * 4 + 2] = st.beam.dx; bm[nb * 4 + 3] = st.beam.dy; bk[nb * 2] = st.beam.k * (0.8 + 0.4 * Math.sin(X.t * 47)); bk[nb * 2 + 1] = beatK; nb++; }
      const fa = [1.0, 0.035, 0.02], fb = [1.0, 0.36, 0.05];
      o.pComp.use().ui('uFx', 0).ui('uTemp', 1).u('uFTx', [1 / FW, 1 / FH]).u('uA', A).u('uT', X.t).u('uKick', beatK).u('uFlash', 0.0).u('uRave', rave).u('uFireK', fireOn ? FIRE_UNDER : 0).u('uFa', fa).u('uFb', fb).u('uFc', [1.0, 0.9, 0.78])
        .u('uOrb', orb ? [orb.x, orb.y, 0.195 * (1 + 0.15 * beatK), Math.min(1, orb.k)] : [0, 0, 1, 0]).u('uCore', [core[0], core[1], Math.max(core[2], 0.01), core[3]]).u('uGal', galaxy ? [galaxy.x, galaxy.y, galaxy.r * 1.15, Math.max(0, attr[7] / (1 + 0.6 * beatK)) * (1 + 0.3 * beatK)] : [0, 0, 1, 0]).uv('uRing', 4, ringU()).uv('uBeam', 4, bm).uv('uBeamK', 2, bk);
      G.bindTex(0, o.fx.tex); G.bindTex(1, o.temp[ft].tex); tri();
      // V3: the authored layer, straight into the scene, PREMULTIPLIED (additive light and covering shapes in one blend):
      // smoke behind, then the swirl ribbons, then the fire, shards, rings, orbs, the impact star
      packSprites();
      if (nins || nsw) {
        if (G.alpha) gl.colorMask(true, true, true, true);
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const kick = clamp(beatK, 0, 1);
        if (nins) { gl.bindBuffer(gl.ARRAY_BUFFER, o.sp.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, INS.subarray(0, nins * 12)); }
        o.pSp.use().u('uA', A).u('uT', X.t).u('uKick', kick).u('uRave', rave).ui('uAtlas', 0); G.bindTex(0, o.atlas); gl.bindVertexArray(o.sp.vao);
        if (nSmoke) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nSmoke);
        if (nsw) { o.pSw.use().u('uA', A).u('uT', X.t).u('uKick', kick); gl.bindVertexArray(o.sw.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.sw.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, SWB.subarray(0, nsw * 8)); gl.drawArrays(gl.TRIANGLES, 0, nsw); }
        if (nins > nSmoke) {
          o.pSp.use(); gl.bindVertexArray(o.sp.vao);
          for (const L of [0, 1, 2]) gl.vertexAttribDivisor(L, 1);
          // (instances after the smoke: an offset into the same buffer)
          gl.bindBuffer(gl.ARRAY_BUFFER, o.sp.buf); [[0, 0], [1, 16], [2, 32]].forEach(([L, off]) => gl.vertexAttribPointer(L, 4, gl.FLOAT, false, 48, off + nSmoke * 48));
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nins - nSmoke);
          [[0, 0], [1, 16], [2, 32]].forEach(([L, off]) => gl.vertexAttribPointer(L, 4, gl.FLOAT, false, 48, off));
        }
        gl.blendFunc(gl.ONE, gl.ONE);
      }
      if (G.alpha) gl.colorMask(true, true, true, true);
      gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
    }

    // ---- the gauntlet
    let HM = null;
    function drawHands(X, H) {
      if (G.alpha && !(shared.transparent && shared.transparent.gauntlet)) return true;      // (camera mode: his real hands are in the picture; no gauntlet over them)
      if (!HM) { if (!FILES.hand || !SKIN) return false; HM = { skin: SKIN.create(FILES.hand.meta), meta: FILES.hand.meta, buf: FILES.hand.buf, mesh: null, tr: new Map() }; }
      for (const h of H) { const st = hand.get(h.id); if (st) { st.vx = h.vx; st.vy = h.vy; } }
      if (!HM.mesh) {
        const m = SKIN.parse(HM.meta, HM.buf), p = G.program(VS_GA, FS_GA);
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        const fbf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fbf); gl.bufferData(gl.ARRAY_BUFFER, m.f32, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        const bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, m.u8, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 8, 0); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 8, 4);
        const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        // every bone of the rest hand: where it starts, how long it is, its direction (the seams sit at the joints)
        const J = HM.meta.joints, bones = HM.meta.bones, fo = HM.meta.forearm || [0, -1.15, 0], BA = new Float32Array(84), BD = new Float32Array(63);
        for (let b = 0; b < 21; b++) { const a = b < 20 ? bones[b][0] : 0, ax = J[a * 3], ay = J[a * 3 + 1], az = J[a * 3 + 2]; let dx, dy, dz; if (b < 20) { const e = bones[b][1]; dx = J[e * 3] - ax; dy = J[e * 3 + 1] - ay; dz = J[e * 3 + 2] - az; } else { dx = fo[0]; dy = fo[1]; dz = fo[2]; } const l = Math.hypot(dx, dy, dz) || 1; BA[b * 4] = ax; BA[b * 4 + 1] = ay; BA[b * 4 + 2] = az; BA[b * 4 + 3] = b % 4 === 0 || b === 20 ? 9 : l; BD[b * 3] = dx / l; BD[b * 3 + 1] = dy / l; BD[b * 3 + 2] = dz / l; }
        // (a palm bone and the forearm have no seam at their far end: only the knuckle end counts, so their length is "far")
        for (let b = 0; b < 20; b += 4) { const e = bones[b][1], a = bones[b][0]; BA[b * 4 + 3] = Math.hypot(J[e * 3] - J[a * 3], J[e * 3 + 1] - J[a * 3 + 1], J[e * 3 + 2] - J[a * 3 + 2]); }
        HM.mesh = { vao, n: m.idx.length, p, uB: gl.getUniformLocation(p.p, 'uB'), uBA: gl.getUniformLocation(p.p, 'uBA'), uBD: gl.getUniformLocation(p.p, 'uBD'), BA, BD };
      }
      for (const id of HM.tr.keys()) if (!H.some((h) => h.id === id)) HM.tr.delete(id);
      if (!H.length) return true;
      const M = HM.mesh;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const ca = tint(CRIMSON, 0, [0, 0, 0]), cb = tint(EMBER, 0.2, [0, 0, 0]);
      M.p.use().u('uS', X.sU).u('uZk', 0.45).u('uCa', ca).u('uCb', cb).u('uCw', [0.92, 0.94, 1.0]).u('uTime', X.t).u('uBeat', beatK).u('uLight', lightAt);
      gl.uniform4fv(M.uBA, M.BA); gl.uniform3fv(M.uBD, M.BD);
      gl.bindVertexArray(M.vao);
      for (const h of H) {
        if (!(h.k > 0.01) || !h.pts) continue;
        let tr = HM.tr.get(h.id); if (!tr) { tr = HM.skin.tracker(h.side >= 0 ? 1 : -1); HM.tr.set(h.id, tr); }
        tr.update(h.pts, h.z, X.dt === undefined ? dtNow : X.dt);
        if (!tr.ok) continue;
        const st = hand.get(h.id), ch = st && (st.flame > 0 || st.beam) ? 0.35 : 0;
        M.p.u('uSide', tr.side).u('uK', h.k).u('uL', tr.L).u('uCharge', clamp(Math.max(charge, ch), 0, 1)).u('uHeat', st ? st.flame || 0 : 0); gl.uniformMatrix4fv(M.uB, false, tr.mats);
        gl.drawElements(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      return true;
    }
    return {
      palette, frame, draw, drawBehind, drawHands, lights,
      always: () => !warmed || rings.length > 0 || balls.length > 0 || tNow < ptUntil || tNow < fireUntil || tracks.size > 0,      // what he threw lives on after his hands have gone down
      shake: () => (shake > 0.01 ? { x: shakeX * 2.2, y: shakeY * 2.2, zoom: 1 + shake * shake * 0.02 } : null),
      stats: () => lastStats, powers: pw,
    };
  }
  if (root.VTMaskHands) root.VTMaskHands.register('hand-powers', make);
  root.VTHandPowersFx = {
    onFire(fn) { if (typeof fn === 'function') listeners.push(fn); },
    /** SHOW BUILD (Dec 11): 0..1, how much of his hand powers' light is on screen this frame (0 = none / no powers) */
    activity: () => Math.max(0, Math.min(1, (shared.light || 0) / 1.6)),
    setMap(m) { shared.map = PW ? PW.normalize(m) : m; shared.mapV++; },
    fire(action, more) { shared.queue.push({ n: ++shared.qn, action, more }); if (shared.queue.length > 16) shared.queue.splice(0, shared.queue.length - 16); },
    /** 'high' (131k particles, fluid at 1/3, full-size light buffer) | 'med' (49k, 1/4, half size): read when the effect is made */
    setTier(t) { if (TIERS[t]) shared.tier = t; return shared.tier; },
    tiers: () => Object.keys(TIERS),
    /** the hand model handed in directly (a page that has it already; the tests) instead of fetched */
    model(meta, buf) { FILES.hand = { meta, buf }; FILES.asked = true; },
    NAME: 'hand-powers',
    /** V3 GLOVING: the glove's colour mode now ('crimson' | 'fingers' | 'chase' | 'strobe' | 'ladder' | 'rainbow'); the map's
     *  `glove` field (the Hands card) sets it too. -> the mode asked for, or null when it is not one */
    /** V3 PREWARM: what each power draws with (the first frame warms all of it) */
    warmPlan: () => JSON.parse(JSON.stringify(WARM_PLAN)),
    setGlove(mode) { const ok = PW && PW.GLOVE_MODES && PW.GLOVE_MODES.some((m) => m.id === mode); if (ok) { shared.glove = mode; shared.gloveV++; } return ok ? mode : null; },
    gloveModes: () => (PW && PW.GLOVE_MODES ? PW.GLOVE_MODES.map((m) => ({ ...m })) : []),
    mountTransparent,
  };
  /** V3 CAMERA MODE: the hand powers on a TRANSPARENT canvas of their own, to lay over the camera page (his real face).
   *  Needs mask/mask-gl.js, js/v9/hand-gestures.js, js/v9/mask-hands.js, js/v9/hand-powers.js (+ js/v9/hand-skin.js) loaded.
   *    const hp = VTHandPowersFx.mountTransparent(canvas, { tier: 'med', mirror: false, zoom: 1, bloom: 0.7, cover: 0.55, flash: 'capped' });
   *    flash: 'capped' (default) = the big hits pulse the frame's edge and stay small, no impact frame / dim over his face; 'full' = as in the Mask
   *    hp.input(hands, { aspect, face })   the hand model's hands, as mask.handsInput gets them (picture units)
   *    hp.audio(f)                         a VTMaskAudio result { bass, mid, high, beat, kick, hit, level } (as mask.audio)
   *    hp.frame()                          draw one frame (from requestAnimationFrame); -> true when something is on it
   *    hp.stats(), hp.destroy()
   *  The canvas's WebGL context is premultiplied-alpha: light is ADDITIVE over the camera (bloom included: rgb may exceed
   *  alpha), smoke and the solid bodies of the stylized fire COVER it. The camera picture fills the canvas's height, centred:
   *  give the canvas the camera picture's aspect (or set `zoom`). No gauntlet over his real hands (o.gauntlet = true for it).
   *  The powers' map / tests / glove go through VTHandPowersFx.setMap / fire / setGlove as before. */
  function mountTransparent(canvas, o) {
    const opt = o || {}, GLm = root.VTMaskGL, MH = root.VTMaskHands;
    if (!GLm || !MH) throw new Error('hand powers, camera mode: load mask/mask-gl.js and js/v9/mask-hands.js first');
    if (opt.tier && TIERS[opt.tier]) shared.tier = opt.tier;
    shared.transparent = { gauntlet: opt.gauntlet === true, flash: opt.flash === 'full' ? 'full' : 'capped' };
    const G = GLm.create(canvas, { alpha: true, msaa: opt.msaa || 4 });
    const hx = MH.create(G); hx.setEffect('hand-powers'); hx.setRoom(false); hx.setOn(true);
    const now = typeof opt.clock === 'function' ? opt.clock : () => root.performance.now() / 1000;
    let last = null, au = { bass: 0, mid: 0, high: 0, beat: 0, level: 0, bright: 0.8 }, dead = false, drawn = false;
    const kicks = [], X = { direct: { zoom: Number.isFinite(opt.zoom) ? opt.zoom : 1 } };
    const mirror = (hands) => (hands || []).map((h) => { if (!h || !h.lm) return h; const lm = Float32Array.from(h.lm); for (let k = 0; k < lm.length; k += 3) lm[k] = 1 - lm[k]; return Object.assign({}, h, { lm }); });
    return {
      canvas, G,
      input(hands, io) { if (dead) return; const a = io && io.aspect ? io.aspect : canvas.width / canvas.height; hx.input(opt.mirror ? mirror(hands) : hands, { aspect: a, face: io && io.face }, now()); },
      face(lm, size) { if (!dead) hx.face(lm, size); },
      audio(f) { if (dead || !f) return; const t = now(); au = { bass: f.bass || 0, mid: f.mid || 0, high: f.high || 0, beat: f.beat || 0, level: f.level || 0, bright: f.bright === undefined ? 0.8 : f.bright }; if (f.kick) { kicks.push([t, f.kick, f.hit || 0]); if (kicks.length > 64) kicks.splice(0, 32); } },
      frame() {
        if (dead) return false;
        const t = now(), dt = last === null ? 1 / 60 : clamp(t - last, 0, 0.1); last = t;
        const ks = [], hs = [];
        for (let k = kicks.length - 1; k >= 0 && ks.length < 8; k--) ks.push([t - kicks[k][0], kicks[k][1]]);
        for (let k = kicks.length - 1; k >= 0 && hs.length < 4; k--) if (kicks[k][2]) hs.push([t - kicks[k][0], kicks[k][2]]);
        G.beginScene();
        const r = hx.pre(t, dt, { audio: au, kicks: ks, hits: hs });
        if (r && r.render) r.render(X);
        G.gl.colorMask(true, true, true, true);
        G.endScene({ bloom: opt.bloom === undefined ? 0.7 : opt.bloom, exposure: opt.exposure || 1, cover: opt.cover });
        drawn = !!r; return drawn;
      },
      stats: () => hx.stats(),
      destroy() { dead = true; shared.transparent = null; try { const ext = G.gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (e) { /* gone already */ } },
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
