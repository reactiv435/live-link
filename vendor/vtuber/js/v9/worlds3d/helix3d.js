// 3D WORLD 'helix3d' — CHROME HELIX. A flight down an endless spiralling tunnel of polished chrome ribbons with molten
// ember-glass inner faces, towards a crimson core (the owner's helix key art, in real 3D).
//   - ONE ribbon mesh whose shape is computed in the vertex shader from a periodic spline: it never ends and never
//     pops, the bass twists and breathes it, the kick sends rings of light racing down it towards the camera.
//   - Chrome = an HDR studio cubemap (crimson softboxes, mask/v9/worlds3d/helix3d/studio.hdr, made in Blender) + fresnel
//     + a traced reflection of the tunnel itself (the ember bands, the kick rings, the core), no PBR, no probe passes.
//   - Every 8 bars the tunnel opens into a chamber round a giant gimbal gyroscope (gyro.glb, Blender).
//   - THE DROP: on the build the tunnel is pulled towards a pinpoint; in the beat of silence it IS a pinpoint; on the
//     drop the ribbons snap into a giant ATOM (three orbital planes round an igniting nucleus) behind the Mask; four
//     beats later it detonates into thousands of chrome shards that swirl round the camera as it punches through a
//     ring gate at 3x speed, and the shards land back as the tunnel on the beat.
//   - Breakdown: slows, widens, exhales. Acts: the look changes at a chamber every 30 s or more (Crimson Helix ->
//     The Forge -> Mirror Vault), the core grows act by act (the destination), then the flight arrives and starts over.
//   - His head steers the roll and bends the spline; an open mouth widens the aperture; a pinch bends the spline;
//     a gift spawns a gold strand that carries the gifter's name in chrome across the bottom of the frame.
// The camera stays at the origin: the world is drawn camera-relative (no precision loss on a long show).
// Interface: js/v9/worlds3d/README.md (host lane). Assets: mask/v9/worlds3d/helix3d/ (built by _build/helix3d_blender.py).
window.VTWorld3D = window.VTWorld3D || { worlds: {}, register(w) { this.worlds[w.id] = w; } };
(function () {
  'use strict';
  const LP = 2400, K0 = Math.PI * 2 / LP, FAR = 264, ROW0 = -8, TAU = Math.PI * 2;
  const SHELLS = [{ r: 5.6, n: 5, tw: 30, hw: 1.25, ht: 0.10 }, { r: 7.7, n: 6, tw: -22, hw: 1.5, ht: 0.11 }, { r: 10.6, n: 7, tw: 14, hw: 1.9, ht: 0.13 }];
  const ACTS = [   // w: band width, ember: glow gain, hue: 0 crimson .. 1 molten gold, chrome: studio gain, rad: tunnel radius, twist: twist gain, core: the destination's size
    { name: 'Crimson Helix', w: 1.0, ember: 1.0, hue: 0.0, chrome: 1.0, rad: 1.0, twist: 1.0, core: 0.7 },
    { name: 'The Forge', w: 1.28, ember: 1.55, hue: 0.7, chrome: 0.8, rad: 0.86, twist: 1.5, core: 1.1 },
    { name: 'Mirror Vault', w: 0.66, ember: 0.7, hue: 0.15, chrome: 1.7, rad: 1.22, twist: 0.7, core: 1.7 }];

  // ------------------------------------------------------------------------------------------------ shaders
  const COMMON = `
precision highp float;
uniform float uCamS; uniform float uTime; uniform float uFlow; uniform float uGlow; uniform float uFlash; uniform float uTone;
uniform vec4 uAud;       // kick, bass, mids, highs
uniform vec4 uTw;        // twist phase, twist gain per unit, breath, aperture (his mouth)
uniform vec4 uCham;      // chamber: centre ds, half length, extra radius, exhale multiplier
uniform vec4 uBend;      // bend x, bend y, collapse, atom
uniform vec4 uAct;       // band width, hue, chrome gain, fog density
uniform vec4 uShat;      // crack 0..1, shards on, fly 0..1, shard clock
uniform vec4 uCore;      // size, gain, pinpoint, nucleus ignite
uniform vec3 uCamOff; uniform vec3 uAtomPos; uniform vec3 uAX; uniform vec3 uAY; uniform vec3 uAZ; uniform vec3 uPin; uniform vec3 uCoreDir;
uniform float uRingD[6]; uniform float uRingI[6]; uniform vec4 uBr; uniform vec4 uGift;      // branch: fork ds, direction, on; gift strand: phase, from, to, gain
const float LP = 2400.0; const float K0 = 6.2831853 / 2400.0; const float TAU = 6.2831853;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoiseP(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
  return mix(mix(hash21(vec2(x0, i.y)), hash21(vec2(x1, i.y)), f.x), mix(hash21(vec2(x0, i.y + 1.0)), hash21(vec2(x1, i.y + 1.0)), f.x), f.y);
}
float fbmP(vec2 p, float per) { return 0.5 * vnoiseP(p, per) + 0.3 * vnoiseP(vec2(p.x * 2.0, p.y * 2.0 + 7.3), per * 2.0) + 0.2 * vnoiseP(vec2(p.x * 4.0, p.y * 4.0 + 13.1), per * 4.0); }
vec3 pathAbs(float s) { return vec3(14.0 * sin(K0 * 3.0 * s + 0.3) + 5.0 * sin(K0 * 7.0 * s + 1.7), 10.0 * sin(K0 * 4.0 * s + 2.1) + 4.0 * sin(K0 * 9.0 * s + 0.5), s); }
vec3 pathRel(float ds) { vec3 p = pathAbs(uCamS + ds) - pathAbs(uCamS); p.z = ds; p.xy += uBend.xy * ds * abs(ds) * 0.0011; return p - uCamOff; }
vec3 pathTan(float ds) { float s = uCamS + ds; return normalize(vec3(14.0 * K0 * 3.0 * cos(K0 * 3.0 * s + 0.3) + 5.0 * K0 * 7.0 * cos(K0 * 7.0 * s + 1.7) + uBend.x * abs(ds) * 0.0022,
  10.0 * K0 * 4.0 * cos(K0 * 4.0 * s + 2.1) + 4.0 * K0 * 9.0 * cos(K0 * 9.0 * s + 0.5) + uBend.y * abs(ds) * 0.0022, 1.0)); }
float radMul(float ds, float sA) {
  float m = 1.0 + 0.10 * sin(K0 * 40.0 * sA) + 0.06 * sin(K0 * 91.0 * sA + 1.3);
  m += uTw.z * (0.10 + 0.09 * sin(ds * 0.09 - uTime * 3.0));                       // the bass: a breath that runs down the tunnel
  m += uTw.w * 0.55 * exp(-max(ds, 0.0) * 0.012);                                    // his open mouth: the aperture widens
  m += uCham.z * smoothstep(1.0, 0.4, abs((ds - uCham.x) / uCham.y));               // the chamber
  return m * uCham.w;
}
vec3 collapse(vec3 p) {                                                              // everything is pulled into a point (and swirls in)
  vec3 d = p - uPin; float k = uBend.z, a = k * k * 3.2, c = cos(a), s = sin(a);
  d = uAX * (dot(d, uAX) * c - dot(d, uAY) * s) + uAY * (dot(d, uAX) * s + dot(d, uAY) * c) + uAZ * dot(d, uAZ);
  return uPin + d * (1.0 - k);
}
// a point of a ribbon. par = (shell radius, start angle, turns per path period); dim = (half width, half thickness);
// kind 0 = band (flat, round rails at its edges), 1 = wire; orb = (orbital 0..2, lane -1..1) for the atom
vec3 ribbon(float ds, float beta, vec3 par, vec2 dim, float kind, vec2 orb, out vec3 ctr, out vec3 T, out vec3 X, out float rm) {
  float sA = uCamS + ds, sg = par.z < 0.0 ? -1.0 : 1.0;
  ctr = pathRel(ds); T = pathTan(ds); X = normalize(cross(vec3(0.0, 1.0, 0.0), T)); vec3 Y = cross(T, X);
  rm = radMul(ds, sA);
#ifdef GIFT
  float th = uGift.x + par.z * ds; float rate = par.z; rm = uCham.w;
#else
  float rate = par.z * K0 + sg * uTw.y; float th = par.y + par.z * K0 * sA + sg * (uTw.x + uTw.y * ds);
#endif
#ifdef BRANCH
  float x = max(ds - uBr.x, 0.0); vec3 bd = cos(uBr.y) * X + sin(uBr.y) * Y;
  ctr += bd * (6.4 * rm + 1.6 + x * 0.46 + x * x * 0.0016); T = normalize(T + bd * (0.46 + x * 0.0032)); X = normalize(cross(vec3(0.0, 1.0, 0.0), T)); Y = cross(T, X);
  rm = 0.42 + 0.55 * (1.0 - exp(-x * 0.05));                              // it buds off the wall and widens as it leaves
#endif
  float rad = par.x * rm; vec3 er = cos(th) * X + sin(th) * Y, et = -sin(th) * X + cos(th) * Y;
  vec3 run = normalize(T + et * (rad * rate)), wd = normalize(cross(er, run));
  float cb = cos(beta), sb = sin(beta), hw = dim.x * (kind < 0.5 ? pow(rm, 0.85) * uAct.x : 1.0);
  float thick = kind < 0.5 ? dim.y * (1.0 + 1.9 * smoothstep(0.55, 0.92, abs(cb))) : dim.y;
  vec3 p = ctr + er * (rad + sb * thick) + wd * (cb * hw);
#ifndef GIFT
#ifndef BRANCH
  if (uBend.w > 0.001) {                                                             // the ATOM: this ribbon as a strand of an orbital
    float psi = orb.x * 1.0472, tilt = 1.27;
    vec3 u = cos(psi) * uAX + sin(psi) * uAY, v = sin(tilt) * uAZ + cos(tilt) * (-sin(psi) * uAX + cos(psi) * uAY), np = cross(u, v);
    float ph = sg * (ds * (TAU / 264.0) + uTw.x * 1.6) + par.y, a = 10.2 + orb.y * 0.5;
    vec3 e2 = cos(ph) * u + sin(ph) * v;
    vec3 p2 = uAtomPos + e2 * (a + sb * min(thick, 0.12) * 1.3) + np * (cb * min(hw, 0.6) * 0.8 + orb.y * 0.2);
    float k = uBend.w; p = mix(p, p2, k); ctr = mix(ctr, uAtomPos, k); T = normalize(mix(T, np, k)); X = normalize(mix(X, u, k));
  }
#endif
#endif
  if (uBend.z != 0.0) p = collapse(p);
  return p;
}
float rings(float ds) { float w = 2.0 + abs(ds) * 0.02, r = 0.0; for (int i = 0; i < 6; i++) { float d = (ds - uRingD[i]) / w; r += uRingI[i] * exp(-d * d); } return r * (0.3 + 0.7 * smoothstep(1.0, 22.0, ds)); }
`;
  const SHADE = `
uniform samplerCube uEnv; uniform vec3 uFogCol; uniform vec3 uCoreCol;
vec3 emberRamp(float x) {
  vec3 c = mix(vec3(0.006, 0.0, 0.0), vec3(0.34, 0.006, 0.004), smoothstep(0.0, 0.40, x));
  c = mix(c, vec3(1.15, 0.085, 0.012), smoothstep(0.36, 0.80, x)); c = mix(c, vec3(3.0, 0.95, 0.78), smoothstep(0.90, 1.55, x));      // lookfix: the hot end is white-hot pink, not orange
  c.g += uAct.y * 0.12 * c.r; return c;      // lookfix: the Forge warms toward hot crimson, not gold
}
vec3 studio(vec3 d, float rough) {                                                   // the HDR studio (crimson softboxes), turning slowly
  float a = uTime * 0.07, c = cos(a), s = sin(a); d = vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z);
#ifdef CUBE
  return textureCube(uEnv, d, rough * 6.0).rgb * 0.32 * uAct.z * (vec3(1.0) + vec3(1.6, 0.22, 0.10) * uFlash);
#else
  vec3 CR = vec3(1.0, 0.045, 0.03), HOT = vec3(1.0, 0.36, 0.08), WH = vec3(1.0, 0.86, 0.72); float e = 0.06 + rough * 0.5;
  vec3 col = CR * 6.0 * smoothstep(0.62 + e, 0.25, acos(clamp(dot(d, normalize(vec3(-9.0, 3.0, 2.5))), -1.0, 1.0)));
  col += CR * 5.0 * smoothstep(0.55 + e, 0.2, acos(clamp(dot(d, normalize(vec3(9.0, -2.0, -1.5))), -1.0, 1.0)));
  col += CR * 3.5 * smoothstep(0.5 + e, 0.2, acos(clamp(dot(d, normalize(vec3(1.0, 2.0, 10.0))), -1.0, 1.0)));
  col += HOT * 4.0 * smoothstep(0.5 + e, 0.15, acos(clamp(dot(d, normalize(vec3(-3.0, -10.0, 1.0))), -1.0, 1.0)));
  col += HOT * 3.0 * smoothstep(0.4 + e, 0.1, acos(clamp(dot(d, normalize(vec3(2.0, 11.0, -3.0))), -1.0, 1.0)));
  float az = atan(d.y, d.x);
  for (int i = 0; i < 4; i++) { float a0 = 0.5 + float(i) * 1.75; float da = abs(mod(az - a0 + 3.14159, TAU) - 3.14159); col += WH * 30.0 * smoothstep(0.035 + e * 0.3, 0.0, da) * smoothstep(0.75, 0.55, abs(d.z + 0.2 * sin(a0 * 3.0))) * (1.0 - rough); }
  col += vec3(0.7, 0.07, 0.02) * smoothstep(-0.5, -1.0, d.z);
  col += WH * 2.6 * smoothstep(1.0 + e, 0.25, acos(clamp(dot(d, normalize(vec3(0.35, 0.9, 0.25))), -1.0, 1.0)));      // a wide warm-white bank overhead: the silver in the chrome
  col += WH * 1.5 * smoothstep(0.7 + e, 0.2, acos(clamp(dot(d, normalize(vec3(-0.5, -0.8, -0.3))), -1.0, 1.0)));
  return col * 0.32 * uAct.z * (vec3(1.0) + vec3(1.6, 0.22, 0.10) * uFlash);
#endif
}
float bandMask(float phi, float s, float dsr, float n, float twN, float wf, out float q) {
  float sg = twN < 0.0 ? -1.0 : 1.0, th = phi - twN * K0 * s - sg * (uTw.x + uTw.y * dsr); q = fract(th / (TAU / n)); return smoothstep(wf, wf - 0.07, abs(q - 0.5));
}
// what a mirror at P sees along R: the tunnel's own ember bands, kick rings and core (a ray against the tunnel wall)
vec3 tunnelRefl(vec3 P, vec3 R, vec3 ctr, vec3 T, vec3 X, float ds, float sA, float rm) {
  vec3 Y = cross(T, X), rel = P - ctr; float dT = dot(R, T); vec3 Rp = R - T * dT, pp = rel - T * dot(rel, T);
  float Re = max(6.6 * rm, length(pp) + 0.6), a = dot(Rp, Rp) + 1e-4, b = dot(pp, Rp), c = dot(pp, pp) - Re * Re;
  float tau = max((-b + sqrt(max(b * b - a * c, 0.0))) / a, 0.0); vec3 h = pp + Rp * tau;
  float phi = atan(dot(h, Y), dot(h, X)), dz = dT * tau, sh = sA + dz, dsh = ds + dz, q, q1;
  float m0 = bandMask(phi, sh, dsh, 5.0, 30.0, 0.21, q), rg = rings(dsh);
  float n = vnoiseP(vec2(sh * 0.25 - uFlow, q * 3.0), 600.0);
  vec3 col = emberRamp((0.16 + 0.7 * n) * uGlow + rg * 1.1) * m0;
  float m1 = bandMask(phi, sh, dsh, 6.0, -22.0, 0.19, q1) * (1.0 - m0);
  col += emberRamp(0.34 * uGlow + rg) * m1 * 0.6;
  col *= exp(-tau * 0.022) * (1.0 - uBend.w) * (1.0 - uShat.x);
  float cd = max(dot(R, uCoreDir), 0.0); col += uCoreCol * (pow(cd, 48.0) * 3.0 + pow(cd, 6.0) * 0.25) * uCore.y * (1.0 - uBend.w);
  vec3 L = normalize(uAtomPos - P); float nd = max(dot(R, L), 0.0);                 // the nucleus lights the atom and the shards
  col += vec3(3.2, 0.5, 0.12) * (pow(nd, 24.0) * 4.0 + pow(nd, 3.0) * 0.5) * uCore.w;
  return col;
}
vec3 toneOut(vec3 c) {                                                               // only when the host has no HDR post chain
  if (uTone < 0.5) return c;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;
  const RIB_VS = COMMON + `
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec2 uv2; attribute vec4 color;
uniform mat4 viewProjection; uniform vec4 uRow;
varying vec3 vP; varying vec3 vN; varying vec3 vCtr; varying vec3 vT; varying vec3 vX; varying vec4 vA; varying vec4 vB;
void main() {
#ifdef BRANCH
  float ds = uBr.x + position.x * uRow.y;
#else
  float ds = uRow.x + position.x * uRow.y - uRow.z;                                  // rows locked to the world: the mesh never swims
#endif
  float beta = position.y; vec3 c, T, X, c2, T2, X2; float rm, rm2;
  vec3 p0 = ribbon(ds, beta, normal, uv, uv2.x, color.xy, c, T, X, rm);
  vec3 p1 = ribbon(ds + 0.35, beta, normal, uv, uv2.x, color.xy, c2, T2, X2, rm2);
  vec3 p2 = ribbon(ds, beta + 0.12, normal, uv, uv2.x, color.xy, c2, T2, X2, rm2);
  vP = p0; vN = -cross(p1 - p0, p2 - p0); vCtr = c; vT = T; vX = X; vA = vec4(ds, uCamS + ds, cos(beta), sin(beta)); vB = vec4(uv2.x, uv2.y, rm, color.x);
  gl_Position = viewProjection * vec4(p0, 1.0);
#ifdef BRANCH
  if (uBr.z < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#endif
}`;
  const RIB_FS = COMMON + SHADE + `
varying vec3 vP; varying vec3 vN; varying vec3 vCtr; varying vec3 vT; varying vec3 vX; varying vec4 vA; varying vec4 vB;
void main() {
  float ds = vA.x, sA = vA.y, cb = vA.z, sb = vA.w, kind = vB.x, seed = vB.y, rm = vB.z;
#ifdef GIFT
  if (ds < uGift.y || ds > uGift.z) discard;
#else
  if (uShat.x > 0.0) { if (hash21(floor(vec2(sA * 0.7, cb * 2.5 + seed * 13.0))) < uShat.x) discard; }
#endif
  vec3 V = normalize(-vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  vec3 R = reflect(-V, N); float nv = max(dot(N, V), 0.0), fr = pow(1.0 - nv, 5.0), rg = rings(ds);
  vec3 T = normalize(vT), X = normalize(vX);
  vec3 dyn = tunnelRefl(vP, R, vCtr, T, X, ds, sA, rm);
  vec3 chrome = (studio(R, 0.0) + dyn) * vec3(0.95, 0.93, 0.90) * (0.72 + 0.28 * fr) + vec3(1.6, 0.8, 0.3) * rg * 0.35;
  vec3 col;
#ifdef GIFT
  float pulse = 0.6 + 0.4 * sin(ds * 0.9 - uTime * 6.0);
  col = (studio(R, 0.05) + dyn * 0.6) * vec3(1.6, 1.0, 0.28) * (0.8 + 0.2 * fr) + vec3(0.9, 0.42, 0.04) * (0.10 + 0.4 * pulse * uAud.x + 0.25 * smoothstep(0.75, 1.0, abs(cb)));
  col *= uGift.w;
#else
  if (kind > 0.5) col = chrome;
  else {
    float rail = smoothstep(0.58, 0.68, abs(cb));
    if (sb < 0.0) {                                                                  // the inner face: molten ember under glass
      vec2 q = vec2(sA * 0.25 - uFlow, cb * 1.4 + seed * 9.0);
      float w = fbmP(q, 600.0), v = fbmP(vec2(q.x * 2.0, q.y * 2.0 + w * 2.6 + uTime * 0.12), 1200.0);
      float v2 = vnoiseP(vec2(q.x * 9.0 + v * 2.0, q.y * 7.0 - uTime * 0.2), 5400.0);
      float veins = pow(1.0 - abs(2.0 * v - 1.0), 6.0) + 0.5 * pow(1.0 - abs(2.0 * v2 - 1.0), 9.0), heat = (0.03 + 0.24 * w * w + 1.05 * veins * (0.25 + w)) * uGlow + rg * 1.25 + 0.22 * uAud.y * w;
      vec3 glass = emberRamp(heat) + (studio(R, 0.12) + dyn) * (0.05 + 0.9 * fr) * 0.8;
      col = mix(glass, chrome, rail);
    } else {                                                                         // the back: dark brushed metal, a leak of ember at the rails
      vec3 back = (studio(R, 0.45) + dyn * 0.5) * vec3(0.42, 0.38, 0.36) * (0.4 + 0.6 * fr) + emberRamp(0.5 * uGlow + rg) * 0.06;
      col = mix(back, chrome, rail);
    }
  }
  col += vec3(4.0, 2.2, 0.8) * uBend.z * uBend.z * (1.0 - uBend.w) * 0.6;
  if (uBend.w > 0.001) { vec3 Ln = normalize(uAtomPos - vP); float lit = max(dot(N, Ln), 0.0);                     // the orbitals: lit white by the nucleus inside, a crimson edge outside
    col += (vec3(2.6, 1.7, 1.1) * lit * lit * (0.25 + uCore.w) + vec3(1.5, 0.12, 0.04) * (0.35 + 0.65 * fr)) * uBend.w; }           // white-hot as it is crushed to the point
  float fog = (1.0 - exp(-length(vP) * uAct.w)) * (1.0 - uBend.w);
  col = mix(col, uFogCol, fog);
#endif
  gl_FragColor = vec4(toneOut(col), 1.0);
}`;
  const SKY_VS = `precision highp float; attribute vec3 position; uniform mat4 viewProjection; varying vec3 vD;
void main() { vD = position; vec4 p = viewProjection * vec4(position * 500.0, 1.0); gl_Position = p.xyww; }`;
  const SKY_FS = COMMON + SHADE + `
varying vec3 vD;
void main() {
  vec3 d = normalize(vD); float cd = max(dot(d, uCoreDir), 0.0), live = (1.0 - uBend.z) * (1.0 - uBend.w);
  vec2 q = d.xy / (1.35 + d.z) * 3.0; float n = fbmP(q + vec2(uTime * 0.01, 0.0), 4096.0), n2 = fbmP(q * 2.3 + n * 1.5, 4096.0);
  vec3 col = vec3(0.10, 0.006, 0.004) * pow(n2, 2.2) * (0.5 + uAud.z) * (0.35 + 0.65 * live);              // ember dust far outside the tunnel
  vec3 pr = normalize(d - uCoreDir * dot(d, uCoreDir) + 1e-4); float ang = atan(dot(pr, uAY), dot(pr, uAX));
  float rays = pow(vnoiseP(vec2(ang * 5.0 + uTime * 0.05, 1.5), 4096.0), 3.0) * 1.2 + pow(vnoiseP(vec2(ang * 13.0 - uTime * 0.08, 7.5), 4096.0), 4.0);
  float sz = uCore.x;
  col += uCoreCol * (pow(cd, 520.0 / sz) * 26.0 + pow(cd, 70.0 / sz) * 2.4 + pow(cd, 9.0 / sz) * 0.34 + rays * pow(cd, 26.0 / sz) * (0.6 + 1.6 * uAud.z)) * uCore.y * live;
  col += vec3(6.0, 4.0, 2.4) * pow(max(dot(d, normalize(uPin)), 0.0), 60000.0) * uCore.z;                    // the pinpoint, in the silence
  col += vec3(1.0, 0.22, 0.06) * uFlash * (0.10 + 0.5 * pow(max(dot(d, normalize(uAtomPos)), 0.0), 3.0));
  gl_FragColor = vec4(toneOut(col), 1.0);
}`;
  const SHARD_VS = COMMON + `
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec2 uv2; attribute vec4 color;
uniform mat4 viewProjection;
varying vec3 vP; varying vec3 vN; varying vec4 vB; varying vec3 vBar;
vec3 rot(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
void main() {
  float dsH = position.z, beta = color.z, seed = uv2.y; vec3 c, T, X; float rm;
  vec3 h0 = ribbon(dsH, beta, normal, uv, 0.0, color.xy, c, T, X, rm);
  vec3 h1 = ribbon(dsH + 0.4, beta, normal, uv, 0.0, color.xy, c, T, X, rm);
  vec3 h2 = ribbon(dsH, beta + 0.2, normal, uv, 0.0, color.xy, c, T, X, rm);
  vec3 e1 = normalize(h1 - h0), nn = normalize(cross(e1, h2 - h0)), e2 = cross(nn, e1);
  float hA = hash21(vec2(seed, 1.7)), hB = hash21(vec2(seed, 5.3)), hC = hash21(vec2(seed, 9.1)), hD = hash21(vec2(seed, 13.9)), hE = color.w;
  float e = clamp((uShat.z * 1.35 - hE * 0.35), 0.0, 1.0); e = e * e * (3.0 - 2.0 * e);
  float sgn = hB < 0.5 ? -1.0 : 1.0, ang = hA * TAU + uShat.w * (0.5 + hB) * sgn * 0.9, Rr = (3.2 + 13.0 * hC * hC) * (1.0 + 0.3 * uAud.x);
  float zc = mod(56.0 * hD - uShat.w * (14.0 + 30.0 * hA), 62.0) - 6.0;               // they stream past as the camera punches forward
  vec3 orb = uAX * (cos(ang) * Rr) + uAY * (sin(ang) * Rr) + uAZ * zc;
  vec3 ctr = mix(h0, orb, e) + normalize(h0 - uAtomPos + 1e-3) * sin(e * 3.14159) * 5.0;
  vec3 ax = normalize(vec3(hA - 0.5, hB - 0.5, hC - 0.5) + 1e-3); float ta = (uShat.w * (2.0 + 5.0 * hD) + hA * TAU) * e;
  vec3 l = rot(e1 * position.x + e2 * position.y, ax, ta) * (1.0 + 0.5 * e);
  vP = ctr + l; vN = rot(nn + (e1 * position.x + e2 * position.y) * 1.6, ax, ta); vB = vec4(hC, e, zc, hD);
  vBar = uv2.x < 0.5 ? vec3(1.0, 0.0, 0.0) : uv2.x < 1.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
  gl_Position = viewProjection * vec4(vP, 1.0);
}`;
  const SHARD_FS = COMMON + SHADE + `
varying vec3 vP; varying vec3 vN; varying vec4 vB; varying vec3 vBar;
void main() {
  vec3 V = normalize(-vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  vec3 R = reflect(-V, N); float fr = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float edge = 1.0 - smoothstep(0.0, 0.07, min(vBar.x, min(vBar.y, vBar.z)));
  vec3 L = normalize(uAtomPos - vP); float nd = max(dot(R, L), 0.0), cd = max(dot(R, uCoreDir), 0.0);
  vec3 col = studio(R, 0.0) * vec3(0.95, 0.93, 0.9) * (0.75 + 0.25 * fr);
  col += vec3(3.2, 0.5, 0.12) * (pow(nd, 24.0) * 4.0 + pow(nd, 3.0) * 0.5) * uCore.w + uCoreCol * (pow(cd, 40.0) * 3.0 + pow(cd, 5.0) * 0.3) * uCore.y;
  if (vB.x > 0.78) col = col * 0.25 + emberRamp(0.55 + 0.4 * uAud.x) * (0.6 + 0.4 * vB.w);
  col = col * (0.55 + 0.25 * vB.w) + vec3(1.5, 1.2, 0.95) * edge * (0.35 + 0.65 * fr);                    // one in five is a splinter of ember glass
  col *= vec3(1.0) + vec3(0.5, 0.06, 0.03) * uFlash; col = mix(col, uFogCol, (1.0 - exp(-length(vP) * 0.012)) * vB.y * 0.6);
  gl_FragColor = vec4(toneOut(col), 1.0);
}`;
  const SPARK_VS = COMMON + `
attribute vec3 position; attribute vec2 uv; uniform mat4 viewProjection; uniform vec4 uSpark;      // travel, length, gain, aspect
varying vec3 vS;
void main() {
  float L = 200.0, m = 0.5 + 0.5 * floor(position.y * 2.999), z = mod(position.x * L - uSpark.x * m, L) - 10.0;
  float h = hash21(position.xz * 91.7), a = position.z * TAU + z * 0.025 + uTw.x * 0.5, rad = (0.9 + 6.4 * h) * radMul(z, uCamS + z);
  vec3 T = pathTan(z), X = normalize(cross(vec3(0.0, 1.0, 0.0), T)), Y = cross(T, X);
  vec3 p0 = pathRel(z) + (cos(a) * X + sin(a) * Y) * rad, p1 = p0 + T * uSpark.y * (0.5 + m);
  if (uBend.z != 0.0) { p0 = collapse(p0); p1 = collapse(p1); }
  vec4 c0 = viewProjection * vec4(p0, 1.0), c1 = viewProjection * vec4(p1, 1.0);
  vec2 d = c1.xy / max(c1.w, 0.01) - c0.xy / max(c0.w, 0.01); d.x *= uSpark.w; d = normalize(d + 1e-5); vec2 pn = vec2(-d.y / uSpark.w, d.x);
  vec4 c = mix(c0, c1, uv.x); c.xy += pn * uv.y * (0.006 + 0.008 * h) * max(c.w, 0.2) * 0.2 * (1.0 + 2.0 / (1.0 + c.w * 0.2));
  if (c0.w < 0.05 || c1.w < 0.05) c = vec4(2.0, 2.0, 2.0, 1.0);
  vS = vec3(uv.x, uv.y, (0.25 + 0.75 * h) * smoothstep(190.0, 120.0, z) * smoothstep(-10.0, -2.0, z));
  gl_Position = c;
}`;
  const SPARK_FS = `precision highp float; varying vec3 vS; uniform vec4 uSpark; uniform float uTone;
void main() { float a = (1.0 - abs(vS.y)) * smoothstep(0.0, 0.25, vS.x) * vS.z * uSpark.z; a *= a + 0.35;
  vec3 c = mix(vec3(1.7, 0.035, 0.03), vec3(2.8, 2.3, 2.1), vS.x * vS.x) * a;      // lookfix: crimson tail, white-hot head (was orange to gold) if (uTone > 0.5) c = c / (1.0 + c);
  gl_FragColor = vec4(c, 1.0); }`;
  // the Blender models (gyroscope, gate), the nucleus: cubemap chrome + fresnel, no PBR
  const HARD_VS = COMMON + `
attribute vec3 position; attribute vec3 normal; uniform mat4 world; uniform mat4 viewProjection; uniform vec4 uHard;      // kind, glow, lumps, time
varying vec3 vP; varying vec3 vN; varying vec3 vO;
void main() {
  vec3 p = position, n = normal;
  if (uHard.z > 0.0) {                                                               // the nucleus: a lumpy cluster
    float l = sin(p.x * 9.0 + uHard.w) * sin(p.y * 8.0 - uHard.w * 0.7) * sin(p.z * 10.0 + 1.3);
    float cl = 0.5 + 0.5 * sin(p.x * 5.0) * sin(p.y * 5.0 + 2.0) * sin(p.z * 5.0 + 4.0);
    p *= 1.0 + uHard.z * (0.10 * l + 0.22 * smoothstep(0.35, 0.9, cl));
  }
  vec4 w = world * vec4(p, 1.0); vP = w.xyz; vN = mat3(world) * n; vO = position;
  gl_Position = viewProjection * w;
}`;
  const HARD_FS = COMMON + SHADE + `
uniform vec4 uHard; varying vec3 vP; varying vec3 vN; varying vec3 vO;
void main() {
  vec3 V = normalize(-vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  vec3 R = reflect(-V, N); float nv = max(dot(N, V), 0.0), fr = pow(1.0 - nv, 5.0), cd = max(dot(R, uCoreDir), 0.0);
  vec3 L = normalize(uAtomPos - vP); float nd = max(dot(R, L), 0.0);
  vec3 lit = uCoreCol * (pow(cd, 40.0) * 3.0 + pow(cd, 5.0) * 0.3) * uCore.y + vec3(3.2, 0.5, 0.12) * (pow(nd, 24.0) * 4.0 + pow(nd, 3.0) * 0.5) * uCore.w;
  vec3 col; float k = uHard.x;
  if (k < 0.5) col = (studio(R, 0.0) + lit) * vec3(0.95, 0.93, 0.9) * (0.72 + 0.28 * fr);                   // chrome
  else if (k < 1.5) col = (studio(R, 0.4) + lit * 0.5) * vec3(0.30, 0.27, 0.26) * (0.35 + 0.65 * fr);        // gunmetal
  else if (k < 2.5) col = emberRamp(0.62 + 0.45 * uAud.z + 0.5 * uAud.x) * uHard.y;                          // ember strips
  else if (k < 3.5) col = emberRamp(0.5 + 0.5 * nv + 0.4 * uAud.x) * uHard.y * 1.4 + studio(R, 0.1) * fr;    // the crystal
  else {                                                                             // the nucleus: black crust, molten seams, a white-hot rim
    vec2 q = vec2(atan(vO.z, vO.x) * 2.0, vO.y * 3.0); float w = fbmP(q * 2.0 + uHard.w * 0.05, 4096.0), v = fbmP(q * 4.0 + w * 3.0, 4096.0);
    float seams = pow(1.0 - abs(2.0 * v - 1.0), 3.0);
    col = emberRamp((0.25 + 0.9 * seams + 0.5 * w) * uHard.y + 0.5 * uAud.x * uHard.y) + vec3(4.0, 1.6, 0.5) * fr * fr * uHard.y + studio(R, 0.1) * 0.25 * fr;
    col = mix(col, vec3(7.0, 6.0, 4.8), clamp(uCore.w, 0.0, 1.0) * smoothstep(0.05, 0.75, nv)) + vec3(3.5, 0.35, 0.1) * pow(1.0 - nv, 2.0) * uCore.w;      // white-hot once it ignites, a crimson limb
  }
  col *= vec3(1.0) + vec3(0.8, 0.1, 0.05) * uFlash;
  gl_FragColor = vec4(toneOut(col), 1.0);
}`;
  const GLOW_VS = `precision highp float; attribute vec3 position; uniform mat4 viewProjection; uniform vec3 uGC; uniform vec4 uGS; uniform vec3 uAX; uniform vec3 uAY; varying vec2 vU;
void main() { vU = position.xy; gl_Position = viewProjection * vec4(uGC + (uAX * position.x + uAY * position.y) * uGS.x, 1.0); }`;
  const GLOW_FS = `precision highp float; varying vec2 vU; uniform vec4 uGS; uniform float uTime; uniform float uTone;      // size, gain, ring radius (0 = a halo), ring width
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() { float r = length(vU); if (r > 1.0) discard; float a;
  if (uGS.z > 0.0) { float d = (r - uGS.z) / uGS.w; a = exp(-d * d) * (1.0 - r); }
  else { float an = atan(vU.y, vU.x), ray = 0.6 + 0.4 * sin(an * 7.0 + uTime * 0.7) * sin(an * 13.0 - uTime * 0.4); a = (exp(-r * 9.0) * 3.0 + exp(-r * 3.2) * 0.55 * ray) * (1.0 - r); }
  vec3 c = mix(vec3(1.6, 0.10, 0.04), uGS.z > 0.0 ? vec3(2.6, 0.45, 0.14) : vec3(3.4, 1.9, 0.9), clamp(a * 0.6, 0.0, 1.0)) * a * uGS.y; if (uTone > 0.5) c = c / (1.0 + c);
  gl_FragColor = vec4(c, 1.0); }`;

  // ------------------------------------------------------------------------------------------------ the path, in JS (the same as the shader's)
  function pathAbs(s, o) { o[0] = 14 * Math.sin(K0 * 3 * s + 0.3) + 5 * Math.sin(K0 * 7 * s + 1.7); o[1] = 10 * Math.sin(K0 * 4 * s + 2.1) + 4 * Math.sin(K0 * 9 * s + 0.5); o[2] = s; return o; }
  const _a = [0, 0, 0], _b = [0, 0, 0];
  function pathRel(S, ds, o) { pathAbs(S.camS + ds, _a); pathAbs(S.camS, _b); const k = ds * Math.abs(ds) * 0.0011; o.x = _a[0] - _b[0] + S.bend[0] * k - S.camOff.x; o.y = _a[1] - _b[1] + S.bend[1] * k - S.camOff.y; o.z = ds - S.camOff.z; return o; }
  function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // ------------------------------------------------------------------------------------------------ geometry
  function ribbonDefs(med) {
    const R = rnd(912), defs = [];
    SHELLS.forEach((sh, si) => { for (let i = 0; i < sh.n; i++) defs.push({ r: sh.r, a0: (i + 0.31 * si) * TAU / sh.n, tw: sh.tw, hw: sh.hw, ht: sh.ht, kind: 0, seed: R() }); });
    const TW = [18, -26, 34, -44, 22, -16], nw = med ? 12 : 24;
    for (let i = 0; i < nw; i++) defs.push({ r: 4.5 + 7.2 * R(), a0: R() * TAU, tw: TW[i % 6], hw: 0.06 + 0.05 * R(), ht: 0, kind: 1, seed: R() });
    defs.push({ r: 3.0, a0: 0, tw: 60, hw: 0.17, ht: 0, kind: 1, seed: R() }, { r: 3.0, a0: Math.PI, tw: 60, hw: 0.17, ht: 0, kind: 1, seed: R() });   // the two strands of the helix itself, close by
    for (const d of defs) if (d.kind) d.ht = d.hw;
    const per = [0, 0, 0]; defs.forEach((d, i) => { d.orb = i % 3; d.k = per[d.orb]++; });
    for (const d of defs) d.lane = per[d.orb] > 1 ? d.k / (per[d.orb] - 1) * 2 - 1 : 0;
    return defs;
  }
  function ribbonMesh(B, scene, name, defs, rows, kBand, kWire) {
    const pos = [], nor = [], uv = [], uv2 = [], col = [], idx = [];
    for (const d of defs) {
      const K = d.kind ? kWire : kBand, base = pos.length / 3;
      for (let r = 0; r < rows; r++) for (let k = 0; k <= K; k++) {
        const t = k / K * TAU, beta = d.kind ? t : t - 0.32 * Math.sin(2 * t);          // a band's profile is denser at its round rails
        pos.push(r, beta, 0); nor.push(d.r, d.a0, d.tw); uv.push(d.hw, d.ht); uv2.push(d.kind, d.seed); col.push(d.orb, d.lane, 0, 0);
      }
      for (let r = 0; r < rows - 1; r++) for (let k = 0; k < K; k++) { const a = base + r * (K + 1) + k, b = a + K + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    return rawMesh(B, scene, name, pos, nor, uv, uv2, col, idx);
  }
  function rawMesh(B, scene, name, pos, nor, uv, uv2, col, idx) {
    const m = new B.Mesh(name, scene), vd = new B.VertexData();
    vd.positions = new Float32Array(pos); vd.indices = new Uint32Array(idx);
    if (nor) vd.normals = new Float32Array(nor); if (uv) vd.uvs = new Float32Array(uv); if (uv2) vd.uvs2 = new Float32Array(uv2); if (col) vd.colors = new Float32Array(col);
    vd.applyToMesh(m, false); m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true; m.isPickable = false; m.hasVertexAlpha = false;
    return m;
  }
  function shardMesh(B, scene, defs, count) {
    const R = rnd(77), bands = defs.filter((d) => !d.kind), pos = [], nor = [], uv = [], uv2 = [], col = [], idx = [];
    for (let i = 0; i < count; i++) {
      const d = bands[(R() * bands.length) | 0], ds = 2 + 150 * R() * R(), beta = R() * TAU, seed = R(), stag = R(), sz = 0.16 + 0.5 * R() * R(), a0 = R() * TAU, b = pos.length / 3;
      for (let k = 0; k < 3; k++) {
        const a = a0 + (k === 0 ? 0 : k === 1 ? 2.75 : 3.55) + (R() - 0.5) * 0.3, rr = sz * (k === 0 ? 2.6 + 2.2 * R() : 0.7 + 0.5 * R());
        pos.push(Math.cos(a) * rr, Math.sin(a) * rr, ds); nor.push(d.r, d.a0, d.tw); uv.push(d.hw, d.ht); uv2.push(k, seed); col.push(d.orb, d.lane, beta, stag);
      }
      idx.push(b, b + 1, b + 2);
    }
    return rawMesh(B, scene, 'helix3d-shards', pos, nor, uv, uv2, col, idx);
  }
  function sparkMesh(B, scene, count) {
    const R = rnd(31), pos = [], uv = [], idx = [];
    for (let i = 0; i < count; i++) { const x = R(), y = R(), z = R(), b = pos.length / 3; for (const [u, v] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { pos.push(x, y, z); uv.push(u, v); } idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    return rawMesh(B, scene, 'helix3d-sparks', pos, null, uv, null, null, idx);
  }
  function quadMesh(B, scene, name) { return rawMesh(B, scene, name, [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], null, null, null, null, [0, 1, 2, 2, 1, 3]); }

  // ------------------------------------------------------------------------------------------------ materials
  const UNI = ['viewProjection', 'world', 'uCamS', 'uTime', 'uFlow', 'uGlow', 'uFlash', 'uTone', 'uAud', 'uTw', 'uCham', 'uBend', 'uAct', 'uShat', 'uCore', 'uCamOff', 'uAtomPos', 'uAX', 'uAY', 'uAZ', 'uPin',
    'uCoreDir', 'uRingD', 'uRingI', 'uFogCol', 'uCoreCol', 'uRow', 'uBr', 'uGift', 'uSpark', 'uHard', 'uGC', 'uGS'];
  function shader(S, name, vs, fs, attrs, defines, add) {
    const B = S.B, NL = String.fromCharCode(10), bare = (x) => x.split(NL).map((l) => { const k = l.indexOf('//'); return k < 0 ? l : l.slice(0, k); }).join(NL);      // (Babylon's shader processor trips on ';' in a comment)
    B.Effect.ShadersStore['helix3d' + name + 'VertexShader'] = bare(vs); B.Effect.ShadersStore['helix3d' + name + 'FragmentShader'] = bare(fs);
    const defs = (defines || []).slice(); if (S.env) defs.push('#define CUBE');
    const m = new B.ShaderMaterial('helix3d-' + name + '-' + (S.mats.length), S.scene, { vertex: 'helix3d' + name, fragment: 'helix3d' + name },
      { attributes: attrs, uniforms: UNI, samplers: ['uEnv'], defines: defs, needAlphaBlending: !!add });
    m.backFaceCulling = false;
    if (add) { m.alphaMode = B.Engine.ALPHA_ADD; m.disableDepthWrite = true; }
    if (S.env) m.setTexture('uEnv', S.env);
    S.mats.push(m); return m;
  }
  const ATT = ['position', 'normal', 'uv', 'uv2', 'color'];

  // ------------------------------------------------------------------------------------------------ the world
  let S = null;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const damp = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

  async function loadEnv(ctx) {                                                        // the HDR studio; without the file the shader paints the same softboxes itself
    const B = ctx.BABYLON, url = ctx.assetBase + 'studio.hdr';
    try {
      const head = await fetch(url, { method: 'HEAD' }); if (!head.ok) return null;
      return await new Promise((res) => {
        let done = false; const fin = (t) => { if (!done) { done = true; res(t); } };
        const t = new B.HDRCubeTexture(url, ctx.scene, 256, false, false, false, false, () => fin(t), () => { try { t.dispose(); } catch (e) { /* gone */ } fin(null); });
        setTimeout(() => fin(null), 8000);
      });
    } catch (e) { return null; }
  }
  async function loadModels(ctx) {                                                     // gyro.glb: ringA..ringE + core (the gyroscope), gate
    const B = ctx.BABYLON, scene = ctx.scene;
    try {
      const head = await fetch(ctx.assetBase + 'gyro.glb', { method: 'HEAD' }); if (!head.ok) return null;
      const r = await B.SceneLoader.ImportMeshAsync('', ctx.assetBase, 'gyro.glb', scene);
      const KIND = { chrome: 0, gunmetal: 1, ember: 2, crystal: 3 }, old = new Set();
      for (const m of r.meshes) {
        if (!m.getTotalVertices || !m.getTotalVertices()) continue;
        const nm = m.material ? m.material.name : 'chrome', k = KIND[nm] !== undefined ? KIND[nm] : 0; if (m.material) old.add(m.material);
        m.material = S.hard[k]; m.alwaysSelectAsActiveMesh = true; m.isPickable = false;
      }
      for (const m of old) m.dispose();
      const all = r.meshes.concat(r.transformNodes), node = (n) => all.find((x) => x.name === n) || null;
      const gyro = new B.TransformNode('helix3d-gyro', scene), gate = new B.TransformNode('helix3d-gate', scene), rings = [];
      let parent = gyro;
      for (const n of ['ringA', 'ringB', 'ringC', 'ringD', 'ringE']) { const x = node(n); if (!x) continue; x.parent = parent; x.rotationQuaternion = null; x.rotation.set(0, 0, 0); x.position.set(0, 0, 0); x.scaling.set(1, 1, 1); rings.push(x); parent = x; }
      const core = node('core'); if (core) { core.parent = parent; core.rotationQuaternion = null; core.rotation.set(0, 0, 0); core.position.set(0, 0, 0); core.scaling.set(1, 1, 1); }
      const g = node('gate'); if (g) { g.parent = gate; g.rotationQuaternion = null; g.rotation.set(Math.PI / 2, 0, 0); g.position.set(0, 0, 0); g.scaling.set(1, 1, 1); }
      gyro.rotationQuaternion = new B.Quaternion(); gate.rotationQuaternion = new B.Quaternion(); gyro.setEnabled(false); gate.setEnabled(false);
      return { gyro, gate, rings, core, has: !!g };
    } catch (e) { console.warn('[helix3d] gyro.glb did not load: the chambers open without the gyroscope', e && e.message ? e.message : e); return null; }
  }
  // the same gyroscope and ring gate built here, for when gyro.glb is not on disk (rings in the XZ plane, unit outer radius)
  function builtModels(S) {
    const B = S.B, scene = S.scene, MB = B.MeshBuilder, fin = (list, k, name, parent) => { const m = B.Mesh.MergeMeshes(list, true, true); m.name = name; m.material = S.hard[k]; m.parent = parent; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; return m; };
    const tor = (R, w, h, tess) => { const t = MB.CreateTorus('t', { diameter: 2 * R, thickness: 2 * w, tessellation: tess }, scene); t.scaling.y = h / w; t.bakeCurrentTransformIntoVertices(); return t; };
    const around = (n, R, sx, sy, sz, y) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = MB.CreateBox('b', { width: sx, height: sy, depth: sz }, scene); b.rotation.y = -a; b.position.set(Math.cos(a) * R, y || 0, Math.sin(a) * R); b.bakeCurrentTransformIntoVertices(); out.push(b); } return out; };
    const gyro = new B.TransformNode('helix3d-gyro', scene), gate = new B.TransformNode('helix3d-gate', scene), rings = [];
    const SPEC = [[1.00, 0.040, 0.030, 20, 0, null], [0.845, 0.030, 0.046, 0, 96, 'x'], [0.700, 0.050, 0.017, 8, 0, 'z'], [0.560, 0.026, 0.028, 0, 60, 'x'], [0.430, 0.016, 0.014, 0, 0, 'z']];
    let parent = gyro, outer = 1.0;
    SPEC.forEach(([R, w, h, blocks, teeth, piv], i) => {
      const node = new B.TransformNode('ring' + 'ABCDE'[i], scene); node.parent = parent;
      const chrome = [tor(R, w, h, 128), tor(R + w * 0.9, w * 0.28, w * 0.28, 96), tor(R - w * 0.9, w * 0.28, w * 0.28, 96)];
      if (piv) for (const sg of [-1, 1]) { const len = outer - R, c = MB.CreateCylinder('c', { height: len, diameter: w * 1.5, tessellation: 12 }, scene); c.rotation[piv === 'x' ? 'z' : 'x'] = Math.PI / 2; c.position[piv] = sg * (R + len / 2); c.bakeCurrentTransformIntoVertices(); chrome.push(c);
        const cap = MB.CreateSphere('s', { diameter: w * 3.2, segments: 10 }, scene); cap.position[piv] = sg * R; cap.bakeCurrentTransformIntoVertices(); chrome.push(cap); }
      fin(chrome, i % 2 ? 1 : 0, 'helix3d-ring' + i, node);
      const dark = []; if (blocks) dark.push(...around(blocks, R, w * 2.9, h * 2.6, w * 1.5)); if (teeth) dark.push(...around(teeth, R + w * 1.05, w * 0.7, h * 1.5, w * 0.55));
      if (dark.length) fin(dark, i % 2 ? 0 : 1, 'helix3d-ringd' + i, node);
      fin([tor(R, w * 0.34, w * 0.2, 96)].map((t) => { t.position.y = h * 1.02; t.bakeCurrentTransformIntoVertices(); return t; }).concat([tor(R, w * 0.34, w * 0.2, 96)].map((t) => { t.position.y = -h * 1.02; t.bakeCurrentTransformIntoVertices(); return t; })), 2, 'helix3d-ringe' + i, node);
      rings.push(node); parent = node; outer = R;
    });
    const core = new B.TransformNode('core', scene); core.parent = parent;
    fin([MB.CreateIcoSphere('i', { radius: 0.17, subdivisions: 1, flat: true }, scene)], 3, 'helix3d-crystal', core);
    const cage = []; for (let k = 0; k < 3; k++) { const t = tor(0.27, 0.008, 0.008, 64); t.rotation.set(k * 1.05, 0, k * 0.9 + 0.4); t.bakeCurrentTransformIntoVertices(); cage.push(t); }
    const ax = MB.CreateCylinder('c', { height: 0.84, diameter: 0.014, tessellation: 8 }, scene); cage.push(ax); fin(cage, 1, 'helix3d-cage', core);
    const pl = []; for (let k = 0; k < 3; k++) { const a = k * TAU / 3, sp = MB.CreateSphere('s', { diameter: 0.05 + 0.012 * k, segments: 12 }, scene); sp.position.set(Math.cos(a) * (0.30 + 0.03 * k), 0.05 * (k - 1), Math.sin(a) * (0.30 + 0.03 * k)); sp.bakeCurrentTransformIntoVertices(); pl.push(sp); } fin(pl, 0, 'helix3d-planets', core);
    const g = new B.TransformNode('gate', scene); g.parent = gate; g.rotation.set(Math.PI / 2, 0, 0);
    fin([tor(1.0, 0.075, 0.055, 160), tor(1.09, 0.016, 0.016, 128), tor(0.905, 0.016, 0.016, 128)], 0, 'helix3d-gate-c', g);
    fin(around(24, 1.0, 0.2, 0.15, 0.09), 1, 'helix3d-gate-d', g);
    fin([tor(1.0, 0.03, 0.02, 128)].map((t) => { t.position.y = 0.06; t.bakeCurrentTransformIntoVertices(); return t; }).concat([tor(1.0, 0.03, 0.02, 128)].map((t) => { t.position.y = -0.06; t.bakeCurrentTransformIntoVertices(); return t; })), 2, 'helix3d-gate-e', g);
    gyro.rotationQuaternion = new B.Quaternion(); gate.rotationQuaternion = new B.Quaternion(); gyro.setEnabled(false); gate.setEnabled(false);
    return { gyro, gate, rings, core, has: true, built: true };
  }
  // DEC 11 rehearsal: the gifter's name is aimed at y = 0.71 of the picture (1363 of 1920), inside TikTok's safe bottom (1436);
  // it was -0.74 (y ~1670, under the comments)
  const NAME_NDC_Y = 0.42;
  function makeText(ctx, str) {                                                        // the gifter's name, in the world: the host's text helper, or a plain emissive plane
    if (typeof ctx.text === 'function') { try { const t = ctx.text(str, { size: 1.0, style: 'chrome', depth: 6, glow: 1.8 }); return { node: t.node, set: (s) => t.set(s), alpha: (a) => t.alpha(a), dispose: () => t.dispose(), w: () => t.width || 6 }; } catch (e) { /* fall through */ } }
    const B = ctx.BABYLON, scene = ctx.scene, tex = new B.DynamicTexture('helix3d-name', { width: 1024, height: 128 }, scene, true), node = new B.TransformNode('helix3d-name', scene);
    const pl = B.MeshBuilder.CreatePlane('helix3d-name-p', { width: 8, height: 1 }, scene); pl.parent = node; pl.isPickable = false;
    const m = new B.StandardMaterial('helix3d-name-m', scene); m.disableLighting = true; m.emissiveTexture = tex; m.opacityTexture = tex; m.emissiveColor = new B.Color3(2.4, 2.1, 1.7); m.backFaceCulling = false; pl.material = m; tex.hasAlpha = true;
    let w = 6;
    const set = (s) => { const c = tex.getContext(); c.clearRect(0, 0, 1024, 128); c.font = 'bold 92px "Chakra Petch", "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const g = c.createLinearGradient(0, 14, 0, 114); g.addColorStop(0, '#ffffff'); g.addColorStop(0.48, '#c9c2bb'); g.addColorStop(0.52, '#6b5d55'); g.addColorStop(1, '#f4e6d8'); c.fillStyle = g;
      const txt = String(s || '').slice(0, 22).toUpperCase(); c.save(); if (window.VTMaskPage?.flipped?.()) { c.translate(1024, 0); c.scale(-1, 1); } c.fillText(txt, 512, 66, 1000); c.restore(); w = Math.min(8, c.measureText(txt).width / 128); tex.update(); };
    set(str);
    return { node, set, alpha: (a) => { m.alpha = a; }, dispose: () => { tex.dispose(); m.dispose(); pl.dispose(); node.dispose(); }, w: () => w };
  }

  VTWorld3D.register({
    id: 'helix3d', name: 'Chrome Helix',
    async create(ctx) {
      const B = ctx.BABYLON, scene = ctx.scene, med = ctx.quality === 'med';
      S = { ctx, B, scene, med, mats: [], camS: 300, speed: 20, bend: [0, 0], camOff: new B.Vector3(0, -1.8, 0), t: 0, flow: 0, twist: 0, twGain: 0, breath: 0, aperture: 0, glow: 0.8, flash: 0,
        rings: [], ringD: [0, 0, 0, 0, 0, 0], ringI: [0, 0, 0, 0, 0, 0], kickPrev: 0, kickAt: -9, collapse: 0, atom: 0, seq: 'none', seqT: 0, beatDur: 0.47, crack: 0, fly: 0, shardT: 0, ignite: 0, shock: 0, shockOn: false,
        gateD: 60, gateOn: false, boost: 0, fovPunch: 0, exhale: 1, cham: { s: -1e9, half: 40, amt: 0, live: false, passed: true }, bar: -1, barAt: 0, act: 0, actMix: { ...ACTS[0] }, actAt: 0, arrive: 0, steer: 0, roll: 0,
        sparkS: 0, phase: '', buildT: 0, gift: { on: false, t: 99, queue: [], front: 60 }, br: [{ k: -1 }, { k: -1 }], core: 0.7, coreGain: 1, pin: 0, nucScale: 0, lastDropT: -99,
        v4: {}, v3: {}, f: {}, fwd: new B.Vector3(0, 0, 1), right: new B.Vector3(1, 0, 0), up: new B.Vector3(0, 1, 0), q: new B.Quaternion(), tmp: new B.Vector3(), tmp2: new B.Vector3(), camSave: null };
      const cam = ctx.camera; S.camSave = { fov: cam.fov, minZ: cam.minZ, maxZ: cam.maxZ };
      cam.position.set(0, 0, 0); cam.minZ = 0.1; cam.maxZ = 2000; cam.rotationQuaternion = new B.Quaternion();
      S.tone = ctx.post && ctx.post.pipeline ? 0 : 1;
      S.env = await loadEnv(ctx);
      // materials
      S.mRib = shader(S, 'Rib', RIB_VS, RIB_FS, ATT);
      S.mBr = [shader(S, 'Rib', RIB_VS, RIB_FS, ATT, ['#define BRANCH']), shader(S, 'Rib', RIB_VS, RIB_FS, ATT, ['#define BRANCH'])];
      S.mGift = shader(S, 'Rib', RIB_VS, RIB_FS, ATT, ['#define GIFT']);
      S.mSky = shader(S, 'Sky', SKY_VS, SKY_FS, ['position']); S.mSky.disableDepthWrite = true;
      S.mShard = shader(S, 'Shard', SHARD_VS, SHARD_FS, ATT);
      S.mSpark = shader(S, 'Spark', SPARK_VS, SPARK_FS, ['position', 'uv'], null, true);
      S.hard = [0, 1, 2, 3, 4].map((k) => { const m = shader(S, 'Hard', HARD_VS, HARD_FS, ['position', 'normal']); m._kind = k; return m; });
      S.mHalo = shader(S, 'Glow', GLOW_VS, GLOW_FS, ['position'], null, true); S.mShock = shader(S, 'Glow', GLOW_VS, GLOW_FS, ['position'], null, true);
      // meshes
      const defs = ribbonDefs(med); S.step = med ? 1.6 : 0.8; S.rows = Math.ceil((FAR - ROW0) / S.step) + 1;
      S.rib = ribbonMesh(B, scene, 'helix3d-ribbons', defs, S.rows, med ? 10 : 16, med ? 4 : 6); S.rib.material = S.mRib;
      const bdefs = SHELLS[0].n ? [0, 1, 2, 3, 4, 5].map((i) => ({ r: 4.2, a0: i * TAU / 6, tw: i % 2 ? -40 : 40, hw: 1.0, ht: 0.09, kind: 0, seed: i * 0.137 + 0.05, orb: 0, lane: 0 })) : [];
      S.brStep = med ? 2.4 : 1.2; S.brMesh = S.mBr.map((m, i) => { const x = ribbonMesh(B, scene, 'helix3d-branch' + i, bdefs, Math.ceil(150 / S.brStep), med ? 8 : 12, 4); x.material = m; return x; });
      S.giftMesh = ribbonMesh(B, scene, 'helix3d-gift', [{ r: 4.7, a0: 0, tw: TAU / 24, hw: 0.34, ht: 0.06, kind: 0, seed: 0.5, orb: 0, lane: 0 }], 150, 12, 4); S.giftMesh.material = S.mGift; S.giftMesh.setEnabled(false);
      S.sky = B.MeshBuilder.CreateSphere('helix3d-sky', { diameter: 2, segments: 12 }, scene); S.sky.material = S.mSky; S.sky.alwaysSelectAsActiveMesh = true; S.sky.isPickable = false; S.sky.infiniteDistance = false;
      S.shards = shardMesh(B, scene, defs, med ? 3000 : 6000); S.shards.material = S.mShard; S.shards.setEnabled(false);
      S.sparks = sparkMesh(B, scene, med ? 1100 : 2400); S.sparks.material = S.mSpark;
      S.nuc = B.MeshBuilder.CreateIcoSphere('helix3d-nucleus', { radius: 1, subdivisions: med ? 4 : 6, flat: false }, scene); S.nuc.material = S.hard[4]; S.nuc.alwaysSelectAsActiveMesh = true; S.nuc.isPickable = false; S.nuc.setEnabled(false);
      S.halo = quadMesh(B, scene, 'helix3d-halo'); S.halo.material = S.mHalo; S.halo.setEnabled(false);
      S.shockM = quadMesh(B, scene, 'helix3d-shock'); S.shockM.material = S.mShock; S.shockM.setEnabled(false);
      S.model = await loadModels(ctx); if (!S.model) { try { S.model = builtModels(S); } catch (e) { console.warn('[helix3d] the built gyroscope failed', e); S.model = null; } }
      S.name = makeText(ctx, ''); S.name.node.setEnabled(false);
      // uniform holders (made once, changed in place)
      for (const n of ['uAud', 'uTw', 'uCham', 'uBend', 'uAct', 'uShat', 'uCore', 'uRow', 'uGift', 'uSpark']) S.v4[n] = new B.Vector4(0, 0, 0, 0);
      for (const n of ['uCamOff', 'uAtomPos', 'uAX', 'uAY', 'uAZ', 'uPin', 'uCoreDir', 'uFogCol', 'uCoreCol']) S.v3[n] = new B.Vector3(0, 0, 1);
      S.brV = [new B.Vector4(0, 0, 0, 0), new B.Vector4(0, 0, 0, 0)]; S.hardV = S.hard.map((m) => new B.Vector4(m._kind, 1, 0, 0)); S.gs = [new B.Vector4(1, 0, 0, 0.1), new B.Vector4(1, 0, 0.5, 0.05)]; S.gc = new B.Vector3(0, 0, 30);
      if (ctx.post && ctx.post.set) ctx.post.set({ vignette: 1.6 });
      VTWorld3D.worlds.helix3d.update(1 / 60, CALM);
      await Promise.all(S.mats.map((m) => { const mesh = m === S.mRib ? S.rib : m === S.mSky ? S.sky : m === S.mShard ? S.shards : m === S.mSpark ? S.sparks : m === S.mGift ? S.giftMesh : S.mBr.includes(m) ? S.brMesh[S.mBr.indexOf(m)] : m === S.mHalo ? S.halo : m === S.mShock ? S.shockM : S.nuc;
        return Promise.race([m.forceCompilationAsync(mesh).catch(() => 0), new Promise((r) => setTimeout(r, 8000))]); }));
    },
    /** the rare things, shown once so nothing compiles in the show: the atom, the shards, the gate, the gold strand */
    async warm(ctx) {
      if (!S) return; const on = [S.shards, S.nuc, S.halo, S.shockM, S.giftMesh, S.name.node]; if (S.model) on.push(S.model.gyro, S.model.gate);
      for (const m of on) m.setEnabled(true); S.name.set('WARM');
      try { ctx.scene.render(); } catch (e) { /* the host draws it anyway */ }
      for (const m of on) m.setEnabled(false);
    },
    quality(q) { if (S) { S.med = q === 'med'; S.sparks.setEnabled(true); } },
    update(dt, a) {
      if (!S) return; a = a || CALM; const B = S.B, cam = S.ctx.camera;
      dt = clamp(dt || 0.016, 0.001, 0.1); S.t += dt;
      const kick = a.kick || 0, bass = a.bass || 0, mids = a.mids || 0, highs = a.highs || 0, energy = a.energy || 0, bpm = clamp(a.bpm || 128, 60, 200), face = a.face || {}, phase = a.phase || (energy > 0.2 ? 'drop' : 'intro');
      S.beatDur = 60 / bpm; const barDur = S.beatDur * 4;
      if (phase !== S.phase) { S.phase = phase; S.buildT = 0; } S.buildT += dt;
      const riser = a.riser !== undefined ? a.riser : clamp(S.buildT / 6, 0, 1);

      // ---- the drop sequence: pinpoint -> atom -> detonation -> the tunnel lands back
      const dropNow = !!a.drop && S.t - S.lastDropT > 2;
      if (dropNow && S.seq === 'none') { S.lastDropT = S.t; S.seq = 'atom'; S.seqT = 0; S.atom = 1; S.collapse = Math.max(S.collapse, 0.97); S.flash = 1.6; S.ignite = 0; S.nucScale = 0; S.gateOn = true; S.gateD = 62; S.shock = 0; S.shockOn = true; }
      let collapseTo = phase === 'silence' ? 1 : phase === 'build' ? 0.02 + 0.12 * riser * riser * riser : 0, collapseRate = phase === 'silence' ? 14 : 2.5;
      if (S.seq === 'atom') {
        S.seqT += dt; const x = S.seqT / 0.16; S.collapse = x < 1 ? 0.97 * (1 - ease(x)) : -0.10 * Math.exp(-(S.seqT - 0.16) * 7) * Math.cos((S.seqT - 0.16) * 16);       // snaps out of the point, overshoots, rings
        S.ignite = damp(S.ignite, 1.2 + 0.8 * kick, 9, dt); S.nucScale = damp(S.nucScale, 1.5 * (1 + 0.16 * kick + 0.1 * bass), 12, dt);
        S.shock = Math.min(1, S.shock + dt * 2.2);
        if (S.seqT >= 4 * S.beatDur) { S.seq = 'blast'; S.seqT = 0; S.flash = 2.2; S.fovPunch = 0.36; S.shock = 0; S.shockOn = true; S.shards.setEnabled(true); S.shardT = 0; S.collapse = 0; spawnRing(S, 1.6, 40); }
      } else if (S.seq === 'blast') {
        S.seqT += dt; const total = 4 * S.beatDur, land = total - 1.25 * S.beatDur;
        S.crack = S.seqT < land ? Math.min(1, S.seqT / 0.07) : clamp(1 - (S.seqT - (total - 0.14)) / 0.14, 0, 1);
        S.fly = S.seqT < land ? ease(S.seqT / 0.3) : 1 - ease((S.seqT - land) / (total - land - 0.02));
        S.atom = S.seqT < 0.3 ? 1 : Math.max(0, S.atom - dt * 5); S.shardT += dt;
        S.ignite = Math.max(0, S.ignite - dt * 5); S.nucScale = damp(S.nucScale, 0, 14, dt); S.shock = Math.min(1, S.shock + dt * 1.6);
        S.boost = S.seqT < total * 0.5 ? 2 : 2 * (1 - ease((S.seqT - total * 0.5) / (total * 0.5)));                 // 3x speed, easing back
        if (S.seqT >= total) { S.seq = 'none'; S.crack = 0; S.fly = 0; S.atom = 0; S.boost = 0; S.shards.setEnabled(false); S.flash = Math.max(S.flash, 0.7); spawnRing(S, 1.4, 30); spawnRing(S, 1.0, 90); }
      } else { S.collapse = damp(S.collapse, collapseTo, collapseRate, dt); if (Math.abs(S.collapse) < 0.002 && collapseTo === 0) S.collapse = 0; S.ignite = Math.max(0, S.ignite - dt * 3); }
      const atomOn = S.seq === 'atom' || (S.seq === 'blast' && S.seqT < 0.3);
      S.pin = damp(S.pin, phase === 'silence' && S.seq === 'none' ? 1 : 0, 12, dt);

      // ---- travel: energy is speed; a breakdown slows and exhales; the silence holds still
      const act = S.actMix;
      let v = phase === 'breakdown' ? 12 : phase === 'silence' ? 1 : phase === 'intro' || phase === 'outro' ? 13 : phase === 'build' ? 26 + 44 * riser : 20 + 52 * energy;
      if (S.seq === 'atom') v = 3; v *= 1 + S.boost;
      S.speed = damp(S.speed, v, S.seq !== 'none' ? 8 : phase === 'silence' ? 9 : 1.6, dt);
      S.camS += S.speed * dt; if (S.camS >= LP) { S.camS -= LP; S.cham.s -= LP; for (const b of S.br) b.k = -1; }
      S.exhale = damp(S.exhale, (phase === 'breakdown' ? 1.28 + 0.06 * Math.sin(S.t * 0.9) : 1) * act.rad, 0.9, dt);
      S.flow = (S.flow + dt * (0.5 + 1.2 * mids + (phase === 'breakdown' ? -0.3 : 0))) % 600;
      S.twist = (S.twist + dt * (0.10 + 1.5 * bass * bass + 0.5 * kick + 5 * Math.max(0, S.collapse) + (phase === 'build' ? 1.6 * riser * riser : 0)) * act.twist * (phase === 'breakdown' ? 0.35 : 1) + (atomOn ? dt * 1.2 : 0)) % (TAU * 1000);
      S.twGain = damp(S.twGain, (0.012 * bass + 0.02 * riser * (phase === 'build' ? 1 : 0)) * act.twist, 5, dt);
      S.breath = damp(S.breath, bass, bass > S.breath ? 14 : 4, dt);
      S.aperture = damp(S.aperture, face.on === false ? 0 : clamp(face.mouth || 0, 0, 1), 7, dt);
      S.glow = damp(S.glow, (0.42 + 1.0 * mids + 0.25 * S.aperture) * act.ember * (phase === 'breakdown' ? 0.62 : phase === 'silence' ? 0.1 : 1), 8, dt);
      S.flash = Math.max(0, S.flash - dt * (6 + S.flash * 6)); S.fovPunch = Math.max(0, S.fovPunch - dt * 0.5);

      // ---- his head steers the roll and bends the spline; a pinch drags the spline
      const yaw = face.on === false ? 0 : clamp(face.yaw || 0, -1, 1), pitch = face.on === false ? 0 : clamp(face.pitch || 0, -1, 1);
      let bx = yaw * 1.6, by = -pitch * 1.0;
      const hl = a.hands && a.hands.list ? a.hands.list : Array.isArray(a.hands) ? a.hands : null;
      if (hl) for (const h of hl) if (h && h.pose === 'pinch') { bx += clamp(((h.x || 0.28) - 0.28) * 9, -2.5, 2.5); by += clamp((0.5 - (h.y || 0.5)) * 5, -2.5, 2.5); }
      S.bend[0] = damp(S.bend[0], bx, 3, dt); S.bend[1] = damp(S.bend[1], by, 3, dt); S.steer = damp(S.steer, yaw, 4, dt);

      // ---- the kick: rings of light race down the ribbons to the camera (in the atom: electrons round the orbitals)
      if (kick > 0.5 && S.kickPrev <= 0.5 && S.t - S.kickAt > 0.16 && phase !== 'silence') { S.kickAt = S.t; spawnRing(S, 0.55 + 0.6 * kick, atomOn ? 264 : 210); if (atomOn) spawnRing(S, 0.9, 132); }
      S.kickPrev = kick;
      const rspd = atomOn ? 190 : 250 + S.speed;
      for (let i = S.rings.length - 1; i >= 0; i--) { const r = S.rings[i]; r.d -= rspd * dt; if (r.d < -12) S.rings.splice(i, 1); }
      for (let i = 0; i < 6; i++) { const r = S.rings[i]; S.ringD[i] = r ? r.d : -999; S.ringI[i] = r ? r.i * (atomOn ? 1 : clamp(1.15 - r.d / 260, 0.25, 1)) : 0; }

      // ---- every 8 bars: a chamber, with the gyroscope in it; at a chamber the act may change
      const bar = a.bar !== undefined ? a.bar | 0 : Math.floor(S.t / barDur);
      if (bar !== S.bar) {
        const first = S.bar < 0; S.bar = bar; S.barAt = S.t;
        if (!first && ((bar % 8) + 8) % 8 === 7 && S.seq === 'none' && S.cham.passed) {                               // the last bar of the phrase: it opens on the one
          const vv = Math.max(S.speed, 22), half = clamp(vv * barDur * 1.15, 34, 90);
          S.cham = { s: S.camS + vv * barDur + half * 0.8, half, amt: 0, live: true, passed: false };
        }
      }
      const ch = S.cham, chDs = ch.s - S.camS;
      if (ch.live) {
        ch.amt = damp(ch.amt, 3.1, 1.6, dt);
        if (!ch.passed && chDs < -ch.half * 0.2) { ch.passed = true; if (S.t - S.actAt > 30) { S.actAt = S.t; if (S.act === ACTS.length - 1) { S.arrive = 1; S.flash = 2.4; } S.act = (S.act + 1) % ACTS.length; } }
        if (chDs < -ch.half - 30) ch.live = false;
      }
      const target = ACTS[S.act]; for (const k of ['w', 'ember', 'hue', 'chrome', 'rad', 'twist', 'core']) act[k] = damp(act[k], target[k], 0.7, dt);
      S.arrive = Math.max(0, S.arrive - dt * 0.6);

      // ---- the camera: at the origin, looking down the path with the vanishing point high (above the Mask), banking
      pathRel(S, 0, S.tmp); const p0x = S.tmp.x, p0y = S.tmp.y; pathRel(S, 46, S.tmp);
      const f = S.fwd.set(S.tmp.x - p0x, S.tmp.y - p0y - 0.0, 46).normalize();
      pathRel(S, 14, S.tmp2); const curve = (S.tmp2.x - p0x) / 14 - f.x / Math.max(f.z, 0.2);
      S.roll = damp(S.roll, clamp(-curve * 5.5, -0.4, 0.4) - 0.34 * S.steer + 0.04 * Math.sin(S.t * 0.31), 2.5, dt);
      B.Vector3.CrossToRef(B.Axis.Y, f, S.right); S.right.normalize(); B.Vector3.CrossToRef(f, S.right, S.up);
      const cr = Math.cos(S.roll), sr = Math.sin(S.roll), rx = S.right.x * cr + S.up.x * sr, ry = S.right.y * cr + S.up.y * sr, rz = S.right.z * cr + S.up.z * sr;
      S.up.set(-S.right.x * sr + S.up.x * cr, -S.right.y * sr + S.up.y * cr, -S.right.z * sr + S.up.z * cr); S.right.set(rx, ry, rz);
      const fov = 1.22 + 0.10 * energy + 0.05 * kick + S.fovPunch - 0.08 * Math.max(0, S.collapse), pd = Math.atan(0.64 * Math.tan(fov / 2)), cp = Math.cos(pd), sp = Math.sin(pd);     // pitched down: the core sits at about 1/6 from the top
      const fx = f.x * cp - S.up.x * sp, fy = f.y * cp - S.up.y * sp, fz = f.z * cp - S.up.z * sp;
      S.up.set(f.x * sp + S.up.x * cp, f.y * sp + S.up.y * cp, f.z * sp + S.up.z * cp); f.set(fx, fy, fz);
      B.Quaternion.RotationQuaternionFromAxisToRef(S.right, S.up, f, S.q); cam.position.set(0, 0, 0);
      if (cam.rotationQuaternion) cam.rotationQuaternion.copyFrom(S.q); else cam.rotationQuaternion = S.q.clone();
      cam.fov = fov;

      // ---- uniforms
      const V4 = S.v4, V3 = S.v3;
      V4.uAud.set(kick, bass, mids, highs); V4.uTw.set(S.twist, S.twGain, S.breath, S.aperture);
      V4.uCham.set(ch.live ? chDs : -9999, ch.half, ch.live ? ch.amt : 0, S.exhale);
      V4.uBend.set(S.bend[0], S.bend[1], S.collapse, S.atom);
      V4.uAct.set(act.w, act.hue, act.chrome, 0.0085 * (phase === 'breakdown' ? 0.8 : 1));
      V4.uShat.set(S.crack, S.seq === 'blast' ? 1 : 0, S.fly, S.shardT);
      S.core = damp(S.core, act.core * (1 + 0.5 * S.aperture + 0.25 * bass) + 3 * S.arrive, 3, dt);
      V4.uCore.set(S.core, (0.75 + 0.6 * mids + 0.5 * kick + 3 * S.arrive) * (phase === 'silence' ? 0.02 : 1), S.pin, S.ignite);
      V4.uRow.set(ROW0, S.step, S.camS % S.step, 0);
      V3.uCamOff.copyFrom(S.camOff);
      V3.uAX.copyFrom(S.right); V3.uAY.copyFrom(S.up); V3.uAZ.copyFrom(f);
      V3.uAtomPos.set(f.x * 34 + S.up.x * 12.8, f.y * 34 + S.up.y * 12.8, f.z * 34 + S.up.z * 12.8);     // the nucleus crowns the Mask
      pathRel(S, 70, S.tmp); if (atomOn || S.seq === 'atom') V3.uPin.copyFrom(V3.uAtomPos); else V3.uPin.copyFrom(S.tmp);
      pathRel(S, FAR, S.tmp); V3.uCoreDir.copyFrom(S.tmp).normalize();
      const hue = act.hue; V3.uCoreCol.set(1.0, 0.16 + 0.22 * hue, 0.035 + 0.05 * hue); V3.uFogCol.set(0.10 * (0.6 + 0.5 * mids) * act.ember, (0.010 + 0.02 * hue) * (0.6 + 0.5 * mids) * act.ember, 0.003);
      // the branches: side tunnels that fork off the wall, one ahead on each slot
      for (let i = 0; i < 2; i++) {
        const per = 400, off = 100 + i * 200; let k = Math.floor((S.camS - off + 50) / per) + 1, fs = k * per + off - S.camS; if (fs > 310) { fs -= per; k--; }
        const kk = ((k % 6) + 6) % 6, an = ((kk * 2 + i) * 2.399 + (i ? 0.2 : 3.3)) % TAU; S.brV[i].set(fs, an, S.seq === 'none' && S.collapse < 0.05 && fs < 300 ? 1 : 0, 0);
      }
      // the gift strand
      const g = S.gift;
      if (a.artistCard && (g.on || g.queue.length)) {
        g.queue.length=0; g.on=false; S.giftMesh.setEnabled(false); S.name.node.setEnabled(false);
      }
      for (const ev of a.events || []) if (ev && ev.type === 'gift') g.queue.push(String(ev.name || 'A VIEWER'));
      if (g.queue.length && (!g.on || g.t > 3.5)) { S.name.set(g.queue.shift()); g.on = true; g.t = 0; g.front = 70; S.giftMesh.setEnabled(true); S.name.node.setEnabled(true); spawnRing(S, 1.2, 120); }
      if (g.on) {
        g.t += dt; const life = 7.5, inK = ease(g.t / 0.9), outK = ease((g.t - (life - 1.0)) / 1.0);
        // the name rides the strand: each frame the strand is turned about the tunnel (th) and a point along it (ds) is chosen so that
        // point sits centred under the Mask; the name is placed at that very point of the strand (lifted a little off it), turned to the camera
        const rad = 4.7 * S.exhale, tf = Math.tan(cam.fov / 2), asp = S.ctx.engine.getRenderWidth() / Math.max(1, S.ctx.engine.getRenderHeight());
        const qi = S.qInv || (S.qInv = new B.Quaternion()), pv = S.nameV || (S.nameV = new B.Vector3()); qi.copyFrom(S.q); qi.conjugateInPlace();
        const strand = (ds, th, lift, o) => { const c0 = pathRel(S, ds, S.tmp), cx = c0.x, cy = c0.y, cz = c0.z, c1 = pathRel(S, ds + 0.5, S.tmp);
          let tx = c1.x - cx, ty = c1.y - cy, tz = c1.z - cz; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
          let Xx = tz, Xz = -tx; const xl = Math.hypot(Xx, Xz) || 1; Xx /= xl; Xz /= xl;                                 // X = up x T, Y = T x X (the shader's frame)
          const Yx = ty * Xz, Yy = tz * Xx - tx * Xz, Yz = -ty * Xx, r = rad - lift, ct = Math.cos(th), st = Math.sin(th);
          o.set(cx + (ct * Xx + st * Yx) * r, cy + st * Yy * r, cz + (ct * Xz + st * Yz) * r); return o; };
        if (g.th === undefined || g.t <= dt) { g.th = -Math.PI / 2; g.ds = 2.6; }
        let best = 1e9, bth = g.th, bds = g.ds; const fresh = g.t <= dt * 1.5;
        for (let pass = 0; pass < (fresh ? 8 : 1); pass++) { if (pass) { g.th = bth; g.ds = bds; }
        for (let a = -3; a <= 3; a++) for (let d = 1.4; d <= 4.41; d += 0.5) { const th = g.th + a * 0.1; strand(d, th, 0.42, pv); pv.rotateByQuaternionToRef(qi, pv); if (pv.z < 0.5) continue;
          const ex = pv.x / (pv.z * tf * asp), ey = pv.y / (pv.z * tf) + NAME_NDC_Y, e = ex * ex + ey * ey; if (e < best) { best = e; bth = th; bds = d; } } }
        if (fresh) { g.th = bth; g.ds = bds; } else { g.th = damp(g.th, bth, 5, dt); g.ds = damp(g.ds, bds, 5, dt); }
        V4.uGift.set(g.th - (TAU / 24) * g.ds, mix(30, -8, inK), mix(30.5, 29, inK) - outK * 38, 0.9 + 0.5 * kick);
        strand(g.ds, g.th, 0.42, pv); S.name.node.position.copyFrom(pv); const nd = pv.length();
        if (!S.name.node.rotationQuaternion) S.name.node.rotationQuaternion = new B.Quaternion(); S.name.node.rotationQuaternion.copyFrom(S.q);
        const sc = 0.056 * nd * inK * (1 - outK) + 0.001; S.name.node.scaling.set(sc, sc, sc); S.name.alpha(inK * (1 - outK));
        if (g.t > life) { g.on = false; S.giftMesh.setEnabled(false); S.name.node.setEnabled(false); }
      }
      V4.uSpark.set(S.sparkS = (S.sparkS + (S.speed + 26 + 110 * highs) * dt) % 400, 0.2 + S.speed * 0.012 + 0.9 * highs, (0.12 + 1.2 * highs + 0.25 * kick) * (phase === 'silence' ? 0.15 : 1), 9 / 16);
      // the models
      S.nuc.setEnabled(S.atom > 0.02 && S.nucScale > 0.01 && S.nucScale < 30); S.halo.setEnabled(S.ignite > 0.02); S.shockM.setEnabled(S.shockOn && S.shock < 1);
      if (S.nuc.isEnabled()) { S.nuc.position.copyFrom(V3.uAtomPos); S.nuc.scaling.setAll(S.nucScale); S.nuc.rotation.y = S.t * 0.7; S.nuc.rotation.x = S.t * 0.4; }
      S.hardV[4].set(4, 0.5 + S.ignite * 1.2, 1, S.t); S.hardV[2].y = 1 + 0.6 * kick; S.hardV[3].y = 1 + 0.8 * kick;
      S.gs[0].set(22 * (0.6 + 0.4 * S.ignite), S.ignite * (1 + 0.5 * kick), 0, 0); S.gs[1].set(S.seq === 'blast' ? 70 : 30, (1 - S.shock) * 1.1, 0.08 + 0.9 * S.shock, 0.035 + 0.05 * S.shock); S.gc.copyFrom(V3.uAtomPos);
      const M = S.model;
      if (M) {
        const showG = ch.live && chDs < 230 && chDs > -30 && S.seq === 'none';
        M.gyro.setEnabled(showG);
        if (showG) {
          pathRel(S, chDs, S.tmp); const k = ease((230 - chDs) / 130), sc = 11.5 * (0.25 + 0.75 * k);
          M.gyro.position.set(S.tmp.x, S.tmp.y + 3.4, S.tmp.z); M.gyro.scaling.setAll(sc);
          B.Quaternion.RotationYawPitchRollToRef(0.25 * Math.sin(S.t * 0.2), Math.PI / 2 + 0.2 * Math.sin(S.t * 0.27), S.t * 0.08, M.gyro.rotationQuaternion);
          const spin = (0.25 + 1.3 * energy + 1.2 * kick) * dt * k, ax = ['z', 'x', 'z', 'x', 'z'];
          M.rings.forEach((r, i) => { r.rotation[ax[i]] += spin * (i % 2 ? -1 : 1) * (0.5 + 0.28 * i); }); if (M.core) M.core.rotation.y += spin * 2.2;
        }
        const showGate = M.has && S.gateOn; M.gate.setEnabled(showGate);
        if (S.gateOn) {
          if (S.seq === 'blast') S.gateD -= (S.speed * 1.15 + 20) * dt; else if (S.seq === 'atom') S.gateD = damp(S.gateD, 58, 3, dt);
          if (S.gateD < -6 || S.seq === 'none') { S.gateOn = false; if (S.seq !== 'none') { S.flash = Math.max(S.flash, 1.3); S.fovPunch = Math.max(S.fovPunch, 0.2); } }
          M.gate.position.set(V3.uAZ.x * S.gateD + S.up.x, V3.uAZ.y * S.gateD + S.up.y, V3.uAZ.z * S.gateD + S.up.z); M.gate.scaling.setAll(21);
          B.Quaternion.RotationAxisToRef(B.Axis.Z, S.t * 0.35, S.tmpQ || (S.tmpQ = new B.Quaternion())); S.q.multiplyToRef(S.tmpQ, M.gate.rotationQuaternion);
        }
      } else if (S.gateOn && S.seq === 'none') S.gateOn = false;
      if (S.ctx.post && S.ctx.post.set) S.ctx.post.set({ exposure: (phase === 'silence' ? 0.55 : 1) * (1 + 0.12 * S.flash), bloom: 0.5 + 0.25 * kick + 0.3 * S.flash });

      for (const m of S.mats) {
        for (const n in V4) m.setVector4(n, V4[n]); for (const n in V3) m.setVector3(n, V3[n]);
        m.setFloat('uCamS', S.camS); m.setFloat('uTime', S.t % 3600); m.setFloat('uFlow', S.flow); m.setFloat('uGlow', S.glow); m.setFloat('uFlash', S.flash); m.setFloat('uTone', S.tone);
        m.setFloats('uRingD', S.ringD); m.setFloats('uRingI', S.ringI);
      }
      S.mBr.forEach((m, i) => { m.setVector4('uBr', S.brV[i]); m.setVector4('uRow', S.rowBr || (S.rowBr = new B.Vector4(0, S.brStep, 0, 0))); });
      S.mGift.setVector4('uRow', S.rowG || (S.rowG = new B.Vector4(-8, 0.26, 0, 0)));
      S.hard.forEach((m, i) => m.setVector4('uHard', S.hardV[i]));
      S.mHalo.setVector4('uGS', S.gs[0]); S.mHalo.setVector3('uGC', S.gc); S.mShock.setVector4('uGS', S.gs[1]); S.mShock.setVector3('uGC', S.gc);
    },
    dispose() {
      if (!S) return; const cam = S.ctx.camera;
      try { if (S.camSave) { cam.fov = S.camSave.fov; cam.minZ = S.camSave.minZ; cam.maxZ = S.camSave.maxZ; } } catch (e) { /* the host's */ }
      try { S.name.dispose(); } catch (e) { /* gone */ }
      for (const m of [S.rib, S.sky, S.shards, S.sparks, S.nuc, S.halo, S.shockM, S.giftMesh].concat(S.brMesh)) { try { m.dispose(); } catch (e) { /* gone */ } }
      if (S.model) { try { S.model.gyro.dispose(false, true); S.model.gate.dispose(false, true); } catch (e) { /* gone */ } }
      for (const m of S.mats) { try { m.dispose(); } catch (e) { /* gone */ } }
      if (S.env) { try { S.env.dispose(); } catch (e) { /* gone */ } }
      S = null;
    },
  });
  function spawnRing(S, i, d) { S.rings.unshift({ d, i }); if (S.rings.length > 6) S.rings.length = 6; }
  const CALM = { t: 0, kick: 0, bass: 0.1, mids: 0.2, highs: 0.1, energy: 0.15, beat: 0, bar: 0, drop: false, bpm: 120, phase: 'intro', face: { on: false }, hands: { on: false, list: [] }, events: [] };
})();
