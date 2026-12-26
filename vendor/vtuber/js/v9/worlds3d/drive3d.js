// 3D WORLD "NIGHT DRIVE" (drive3d): an endless night drive down a rain-wet megacity highway. Black, crimson, chrome.
//   - the road is laid out STRAIGHT (z = distance) and bent in the vertex shader along a fixed path (curves, hills), so the
//     city sweeps left and right ahead while the wet-road mirror (one half-size mirror pass) still lines up;
//   - the towers (a Blender kit, thin instances; a field of thousands of light ones behind) read a 32-band spectrum texture
//     in the vertex shader: lit window height, crown, height. Never a random wobble;
//   - bass runs down the road, mids lift the windows, highs glint in the rain, a kick travels down the gantries.
//   - a drop lights the horizon. The lens, roll and camera position never take direct beat impulses.
//   - every 8 bars a new section is planned beyond the visible road. The chat's vote picks the side.
//   - a gift flies over the city with the viewer's name. The road stays clear without an approved car model.
// Asset: mask/v9/worlds3d/drive3d/kit.glb from tools/world3d-kit-drive3d.py.
window.VTWorld3D = window.VTWorld3D || { worlds: {}, register(w) { this.worlds[w.id] = w; } };
(function () {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const ease = (cur, to, dt, rate) => cur + (to - cur) * (1 - Math.exp(-dt * rate));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const SLAB = 20, NEAR = 560, FAR = 1500, LANES = [-10.5, -6.3, -2.1, 2.1, 6.3, 10.5];
  // the path the road follows: x(s) and y(s) as sums of sines (amplitude m, wavelength m)
  const PX = [[40, 1700], [10, 700]], PY = [[3.5, 1100], [1.0, 420]];

  // ================================================================= shaders
  const BEND = `
uniform vec4 uCam;      // camera x, y, z, time
uniform vec4 uBend;     // the path's phases at the camera: x1, x2, y1, y2
uniform float uMir;     // -1 in the wet-road mirror pass
vec3 bendPos(vec3 p) {
  float d = p.z - uCam.z;
  float w1 = ${(TAU / PX[0][1]).toFixed(7)}, w2 = ${(TAU / PX[1][1]).toFixed(7)}, v1 = ${(TAU / PY[0][1]).toFixed(7)}, v2 = ${(TAU / PY[1][1]).toFixed(7)};
  float x = ${PX[0][0].toFixed(1)} * (sin(uBend.x + w1 * d) - sin(uBend.x) - w1 * d * cos(uBend.x)) + ${PX[1][0].toFixed(1)} * (sin(uBend.y + w2 * d) - sin(uBend.y) - w2 * d * cos(uBend.y));
  float y = ${PY[0][0].toFixed(1)} * (sin(uBend.z + v1 * d) - sin(uBend.z) - v1 * d * cos(uBend.z)) + ${PY[1][0].toFixed(1)} * (sin(uBend.w + v2 * d) - sin(uBend.w) - v2 * d * cos(uBend.w));
  p.x += x; p.y += y * uMir; return p;
}`;
  const COMMON_F = `
precision highp float;
uniform vec4 uCam; uniform vec4 uAud;   // kick, bass, mids, highs
uniform vec4 uSt;                       // energy, lights (0 = blackout .. 1), hyper, beat sync
uniform vec4 uFx;                       // kick wave: distance, strength; shockwave: radius, strength
uniform vec4 uIgn;                      // ignite front distance, on, signals crimson, _
uniform vec4 uFog;                      // rgb, density
uniform float uMir;
const vec3 CRIM = vec3(1.0, 0.026, 0.018); const vec3 WHT = vec3(1.0, 0.85, 0.69); const vec3 GOLD = vec3(1.0, 0.39, 0.105);
float h11(float n) { return fract(sin(n * 127.1 + 31.7) * 43758.5453); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float lightsAt(float dist) { float on = uSt.y; if (uIgn.y > 0.5) on = max(on, smoothstep(uIgn.x - 40.0, uIgn.x, dist)); return on; }
float igniteBand(float dist) { return uIgn.y * exp(-abs(dist - uIgn.x) / 45.0); }
vec3 fogged(vec3 col, vec3 emis, float dist) {
  float f = 1.0 - exp(-dist * uFog.w); float fe = 1.0 - exp(-dist * uFog.w * 0.86);
  return mix(col, uFog.rgb, f) + emis * (1.0 - fe);
}`;

  const KIT_V = `
precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3; attribute vec4 inst;
#endif
uniform mat4 world; uniform mat4 viewProjection; uniform vec4 uInst; uniform vec4 uGift;   // gift flare: z, strength
uniform sampler2D uFft;
${BEND}
varying vec3 vWP; varying vec3 vN; varying vec2 vUV; varying vec4 vCol; varying vec4 vI; varying vec3 vL;   // vL: band level, height 0..1, unbent y
void main() {
#ifdef INSTANCES
  mat4 fw = mat4(world0, world1, world2, world3); vec4 I = inst;
#ifdef THIN_INSTANCES
  fw = world * fw;
#endif
#else
  mat4 fw = world; vec4 I = uInst;
#endif
  vec3 p = position; float level = 0.0;
#ifdef EQ
  level = texture2D(uFft, vec2((I.y + 0.5) / 32.0, 0.5)).r;
  p.y *= 1.0 + min(I.w, 0.035) * level * 0.3;                                  // the tower stands taller with its band
#endif
  vec4 wp = fw * vec4(p, 1.0);
#ifdef EQ
  level = max(level, uGift.y * smoothstep(300.0, 60.0, abs(wp.z - uGift.x)));
#endif
  vL = vec3(level, wp.y / max(I.z, 1.0), wp.y);
  vN = normalize((fw * vec4(normal, 0.0)).xyz);
#ifdef NOBEND
  vWP = wp.xyz;
#else
  vWP = bendPos(wp.xyz);
#endif
  vUV = vec2(uv.x, 1.0 - uv.y); vCol = color; vI = I;
  gl_Position = viewProjection * vec4(vWP, 1.0);
}`;
  const KIT_F = `
${COMMON_F}
uniform samplerCube uEnv; uniform sampler2D uFft; uniform sampler2D uTex; uniform vec4 uHood; uniform vec4 uAtom;   // uAtom: shown, pulse, _, _
varying vec3 vWP; varying vec3 vN; varying vec2 vUV; varying vec4 vCol; varying vec4 vI; varying vec3 vL;
vec3 envAt(vec3 r, float bias) { vec4 e = textureCube(uEnv, r, bias); return e.rgb * (1.0 + 5.0 * e.a); }
vec3 screenFx(vec2 uv, float seed) {
  float m = floor(fract(seed * 7.31) * 3.0), t = uCam.w; vec3 c = vec3(0.0);
  if (m < 0.5) {                                              // a spectrum analyser
    float n = 20.0, i = floor(uv.x * n), lv = texture2D(uFft, vec2((i + 0.5) / n * 0.92, 0.5)).r, cellY = fract(uv.y * 26.0);
    float bar = step(uv.y, lv * 0.92 + 0.04) * step(0.16, fract(uv.x * n)) * step(0.2, cellY);
    c = mix(CRIM, WHT, step(lv * 0.92 - 0.05, uv.y)) * bar;
  } else if (m < 1.5) {                                       // the atom mark, pulsing
    vec2 p = (uv - 0.5) * vec2(1.0, 1.6); float r = 0.0;
    for (int k = 0; k < 3; k++) { float a = float(k) * 1.0472, cs = cos(a), sn = sin(a); vec2 q = vec2(cs * p.x + sn * p.y, -sn * p.x + cs * p.y); float e = length(q * vec2(1.0, 2.7)); r += smoothstep(0.03, 0.0, abs(e - 0.36)); }
    c = CRIM * r + WHT * smoothstep(0.075 + 0.03 * uAud.y, 0.04, length(p));
  } else {                                                    // falling strokes and a sweeping bar
    float col = floor(uv.x * 14.0), sp = 0.3 + h11(col + seed) * 0.9, y = fract(uv.y * 1.0 + t * sp * 0.25 + h11(col * 3.1));
    c = CRIM * step(0.2, fract(uv.x * 14.0)) * smoothstep(0.5, 0.0, y) * step(0.3, h11(col + floor(t * sp) + seed));
    c += WHT * smoothstep(0.03, 0.0, abs(fract(uv.y - t * 0.2) - 0.5)) * 0.8;
  }
  return c * (0.45 + 0.35 * uAud.z);
}
void main() {
  if (uMir < 0.0 && vL.z < 0.02) discard;                     // the mirror pass: nothing from under the road
  vec3 N = normalize(vN); vec3 V = normalize(uCam.xyz - vWP); if (dot(N, V) < 0.0) N = -N;
  float dist = length(vWP.xz - uCam.xz), F = pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N);
  float glass = vCol.r * (1.0 - vCol.g), neon = vCol.g * (1.0 - vCol.r) * (1.0 - vCol.b), white = vCol.b * (1.0 - vCol.g), scr = vCol.r * vCol.g, sig = vCol.g * vCol.b, chrome = vCol.a;
  float on = lightsAt(dist), kf = uFx.y * exp(-abs(dist - uFx.x) / 42.0), sync = mix(0.85, 1.04, uSt.w);
  vec3 col = vec3(0.0), emis = vec3(0.0);
#ifdef ATOM
  float ring = vCol.r, t = uCam.w, pulse = fract(vUV.x * 3.0 - t * (0.22 + ring * 0.09) + ring * 0.37);
  float scan = 0.82 + 0.18 * sin(vUV.x * 12.57 + t * 1.4);
#ifdef CORE
  float mott = vnoise(N.xy * 7.0 + N.z * 3.0) * 0.6 + vnoise(N.yz * 17.0) * 0.4;
  emis = (mix(CRIM, GOLD, mott) * (0.8 + 1.6 * uAtom.y) * (0.4 + 1.4 * mott) + WHT * 1.7 * F) * uAtom.x;
#else
  emis = (CRIM * (1.14 + 0.85 * uAtom.y) + GOLD * 3.5 * exp(-abs(pulse - 0.5) * 13.0) + WHT * 1.5 * F) * scan * uAtom.x;
#endif
  gl_FragColor = vec4(emis * exp(-dist * uFog.w * 0.12), 1.0); return;
#endif
#ifdef HOOD
  vec3 e = envAt(R, 0.5); float v = vUV.y, s = fract(uHood.x), lamp = exp(-abs((1.0 - v) - s) * 9.0) + 0.6 * exp(-abs((1.0 - v) - fract(s + 0.5)) * 22.0);
  float drops = step(0.985, h21(floor(vUV * vec2(150.0, 220.0)))) * (0.4 + 0.6 * h21(floor(vUV * 90.0)));
  col = e * (0.10 + 0.9 * F) * 0.45 + WHT * lamp * 0.16 * on * uHood.y + CRIM * (0.012 + 0.04 * uAud.x * uHood.z + 0.4 * uHood.w) * (0.25 + 0.75 * smoothstep(0.0, 1.0, v)) * on;
  col += WHT * drops * 0.22 * on + CRIM * neon * (1.5 + 2.0 * uAud.y) * on;
  col *= smoothstep(-0.05, 0.3, v) * (0.35 + 0.65 * on) + 0.004;
  gl_FragColor = vec4(col, 1.0); return;
#endif
  // black wet concrete and chrome: an environment of crimson softboxes and white strips, a street glow near the ground
  vec3 env = envAt(R, mix(3.0, 0.0, chrome));
  vec3 street = (CRIM * (0.008 + 0.02 * uAud.z) + WHT * 0.004) * exp(-max(vL.z, 0.0) / 30.0) * on;
  col = mix(vec3(0.004) + env * (0.012 + 0.3 * F) * 0.5 + street, env * (0.5 + 0.5 * F) * 0.9 + street * 2.0, chrome) * (0.25 + 0.75 * on);
#ifdef CAR
  vec4 tx = texture2D(uTex, vec2(vUV.x, 1.0 - vUV.y)); float red = smoothstep(0.35, 0.6, tx.r - max(tx.g, tx.b) * 1.25);
  col = tx.rgb * (0.05 + street * 6.0) + env * (0.10 + 0.7 * F) * 0.8; emis = CRIM * red * 5.0 * (0.7 + 0.6 * uAud.x) * max(on, 0.35);
  emis += WHT * step(0.5, N.z) * smoothstep(0.75, 0.9, min(tx.r, min(tx.g, tx.b))) * 0.8 * on;
#else
  if (glass > 0.5) {                                          // the equaliser: windows lit up to the band's level
    vec2 wuv = vUV * 2.0, cell = floor(wuv), f = fract(wuv); float win = step(0.1, f.x) * step(f.x, 0.9) * step(0.16, f.y) * step(f.y, 0.86);
    float h = h21(cell + vI.x * 17.0), colm = h11(cell.x + vI.x * 5.0), lvl = vL.x, hy = vL.y;
    float lit = 1.0 - smoothstep(lvl - 0.08, lvl + 0.08, hy), cap = exp(-abs(hy - lvl) * 22.0);
    float amt = (0.12 + 0.88 * lit) * smoothstep(0.36, 0.68, h) * (0.08 + 0.92 * h * h) + cap * 0.48;
    vec3 wc = mix(CRIM, mix(GOLD, WHT, h), smoothstep(0.45, 0.91, colm));
    wc = mix(wc, GOLD, cap * 0.82);
    vec2 footprint = fwidth(wuv);
    float cover = smoothstep(0.35, 1.35, max(footprint.x, footprint.y));
    win = mix(win, 0.46, cover); amt = mix(amt, (0.04 + lit * 0.16 + cap * 0.32), cover);
    emis = wc * amt * win * (1.02 + 0.86 * uAud.z) * sync * on;
    col = mix(col, env * (0.08 + 0.9 * F), 0.8);
  }
  if (scr > 0.5) {
#ifdef BARGE
    vec4 tx = texture2D(uTex, vec2(vUV.x, 1.0 - vUV.y)); float fl = smoothstep(0.0, 0.7, vI.y);
    emis = tx.rgb * 1.8 * fl * vI.y;
#else
    emis = screenFx(vec2(vUV.x, 1.0 - vUV.y), vI.x + floor(vWP.y / 22.0) * 0.37) * 1.18 * sync * on;
#endif
    col *= 0.3;
  }
  float roadWash = exp(-abs(vL.z) * 0.053);
  vec3 neonHue = mix(CRIM, GOLD, (0.19 + 0.45 * smoothstep(0.6, 0.95, vI.x)) * roadWash * (0.45 + 0.55 * kf));
  emis += neonHue * neon * (0.75 + 0.61 * uAud.z + 1.46 * kf * vI.w) * on;
  emis += mix(WHT, GOLD, 0.32 + 0.2 * uSt.z) * white * (1.18 + 0.50 * uAud.w + 1.72 * kf * vI.w) * on;
  if (sig > 0.5) {
#ifdef JUNCTION
    float mine = step(0.5, abs(vUV.x - (vI.y > 0.0 ? 1.0 : 0.0))) ; float blink = 0.73 + 0.27 * sin(uCam.w * 4.2 - vWP.x * 0.13 * vI.y);
    emis = mix(CRIM * 2.0 * blink, WHT * 0.12, mine) * on;
#else
    emis = mix(GOLD * 1.3, CRIM * 2.0, uIgn.z) * on;
#endif
  }
#endif
  emis += (GOLD * 0.7 + CRIM) * igniteBand(dist) * (0.085 * glass + neon + white) * 0.84;
  col += GOLD * uFx.w * exp(-abs(dist - uFx.z) / 22.0) * 0.26;
  gl_FragColor = vec4(fogged(col, emis, dist), 1.0);
}`;

  const GROUND_V = `
precision highp float;
attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection;
${BEND}
varying vec3 vWP; varying vec3 vP0;
void main() { vec4 wp = world * vec4(position, 1.0); vP0 = wp.xyz; vWP = bendPos(wp.xyz); gl_Position = viewProjection * vec4(vWP, 1.0); }`;
  const GROUND_F = `
${COMMON_F}
uniform sampler2D uMirror; uniform vec4 uRes;   // 1/w, 1/h, z offset of the pattern, quality (taps)
uniform vec4 uHole;                             // open water beside the road between z0..z1 (two bridges at most)
uniform vec4 uTun;                              // tunnel between z0..z1 (no rain on the road there)
varying vec3 vWP; varying vec3 vP0;
#ifdef WATER
void main() {
  vec3 V = normalize(uCam.xyz - vWP); float dist = length(vWP.xz - uCam.xz), F = 0.03 + 0.97 * pow(1.0 - max(V.y, 0.0), 4.0);
  vec2 suv = gl_FragCoord.xy * uRes.xy, z = vec2(vP0.x, vP0.z + uRes.z);
  float w = vnoise(z * 0.08 + uCam.w * 0.3) + 0.5 * vnoise(z * 0.31 - uCam.w * 0.5);
  vec3 refl = texture2D(uMirror, suv + vec2((w - 0.75) * 0.03, (w - 0.75) * 0.05)).rgb + texture2D(uMirror, suv + vec2((w - 0.75) * 0.05, 0.03 + w * 0.04)).rgb * 0.6;
  float on = lightsAt(dist), glit = pow(vnoise(vec2(z.x * 0.045, z.y * 0.7 + uCam.w * 1.3)), 3.0) + 0.6 * pow(vnoise(vec2(z.x * 0.11 + 7.0, z.y * 1.9 - uCam.w * 2.0)), 4.0);
  vec3 col = vec3(0.004, 0.002, 0.003) + refl * F * 0.75 + (CRIM * (0.05 + 0.5 * glit * (0.5 + uAud.y)) + WHT * 0.25 * pow(glit, 3.0)) * F * on;
  gl_FragColor = vec4(fogged(col, vec3(0.0), dist), 1.0);
}
#else
void main() {
  float ax = abs(vP0.x), zz = vP0.z + uRes.z, dist = length(vWP.xz - uCam.xz);
  bool hole = (vP0.z > uHole.x && vP0.z < uHole.y) || (vP0.z > uHole.z && vP0.z < uHole.w);
  if (hole && ax > 20.9) discard;
  vec3 V = normalize(uCam.xyz - vWP); float on = lightsAt(dist), road = step(ax, 17.6);
  // wet asphalt: puddles hold a sharp mirror, the rest a long smeared one
  vec2 q = vec2(vP0.x, zz); float pud = smoothstep(0.42, 0.62, vnoise(q * 0.11) * 0.65 + vnoise(q * 0.37) * 0.35), grain = mix(vnoise(q * vec2(3.5, 1.9)), 0.5, smoothstep(8.0, 26.0, dist));
  float gloss = mix(0.24, 0.79, pud) * mix(0.75, 1.0, road), F = 0.05 + 0.95 * pow(1.0 - max(V.y, 0.0), 3.0);
  vec2 suv = gl_FragCoord.xy * uRes.xy; float wob = (grain - 0.5) * 0.017 * (1.0 - pud * 0.8), sm = mix(0.041, 0.009, pud) * (0.64 + grain * 0.74) / (1.0 + dist * 0.018);
  vec3 refl = texture2D(uMirror, suv + vec2(wob, 0.0)).rgb * 0.34;
  refl += texture2D(uMirror, suv + vec2(wob * 1.5, sm)).rgb * 0.24 + texture2D(uMirror, suv + vec2(-wob, -sm)).rgb * 0.16;
  if (uRes.w > 0.5) refl += texture2D(uMirror, suv + vec2(wob * 0.6, sm * 2.4)).rgb * 0.16 + texture2D(uMirror, suv + vec2(-wob * 1.4, sm * 4.2)).rgb * 0.10; else refl *= 1.35;
  vec3 base = mix(vec3(0.012, 0.011, 0.011), vec3(0.006), road) * (0.6 + 0.8 * grain);
  if (road < 0.5) { vec2 g = abs(fract(q / 3.0) - 0.5); base *= 0.55 + 0.45 * smoothstep(0.47, 0.5, 0.5 - min(0.5 - g.x, 0.5 - g.y) + 0.47) ; base += vec3(0.02) * smoothstep(0.35, 0.0, abs(ax - 18.0)); }
  // A pool of warm light on the wet surface underneath each gantry.
  // Match the 120 m spacing of the street kit. Long reflections break up with the asphalt grain.
  float gantry = pow(0.5 + 0.5 * cos(zz * 0.05235988), 18.0);
  float lamp = pow(0.5 + 0.5 * cos((zz - 10.0) * 0.15707963), 3.0);
  vec3 wet = (GOLD * (0.043 * lamp + 0.072 * gantry) + CRIM * (0.05 + uAud.y * 0.034)) *
             (0.12 + 0.48 * pud + 0.32 * grain) * (0.5 + 0.5 * F) * on;
  vec3 col = base + refl * F * gloss * 1.20 + wet, emis = vec3(0.0);
  // the light lines: lane studs, the crimson spine, the edge lines; the bass runs down them
  float kf = uFx.y * exp(-abs(dist - uFx.x) / 40.0), fade = 1.0 / (1.0 + dist * 0.014);
  float aa = max(0.012, fwidth(vP0.x) * 0.56);
  float run = pow(0.5 + 0.5 * cos(zz * 0.05712 - uCam.w * 3.8), 5.0);
  float bassK = 0.4 + 1.28 * uAud.y * (0.25 + run) + 0.54 * kf;
  float lx = abs(fract(vP0.x / 4.2 + 0.5) - 0.5) * 4.2;
  float dash = 1.0 - smoothstep(0.155, 0.185 + min(0.10, fwidth(zz) / 12.0), abs(fract(zz / 12.0) - 0.5));
  float lane = (1.0 - smoothstep(0.062 - aa, 0.062 + aa, lx)) * dash * step(ax, 9.5) * step(1.0, ax);
  float spine = 1.0 - smoothstep(0.050 - aa, 0.050 + aa, abs(ax - 0.16));
  float edge = 1.0 - smoothstep(0.075 - aa, 0.075 + aa, abs(ax - 12.6));
  float rim = 1.0 - smoothstep(0.05 - aa, 0.05 + aa, abs(ax - 17.2));
  float spread = exp(-abs(ax - 0.16) * 2.75) * (0.14 + 0.86 * pud);
  emis += WHT * lane * 0.37 * (0.5 + 0.35 * bassK) * fade;
  emis += mix(CRIM, GOLD, 0.14 * kf) * (spine * 0.95 + 0.24 * spread) * bassK * fade;
  emis += GOLD * edge * 0.48 * (0.6 + bassK * 0.4) * fade + CRIM * rim * 1.2 * (0.4 + bassK * 0.6) * fade;
  emis *= on;
  bool tun = vP0.z > uTun.x && vP0.z < uTun.y;
  if (!tun) emis += WHT * smoothstep(0.82, 1.0, grain) * (0.015 + 0.042 * uAud.w) * on;
  emis += GOLD * uFx.w * exp(-abs(dist - uFx.z) / 8.0) * 0.25 + (GOLD + CRIM) * igniteBand(dist) * 0.18;
  gl_FragColor = vec4(fogged(col, emis, dist), 1.0);
}
#endif`;

  const SKY_V = `
precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vD;
void main() { vD = position; vec4 p = viewProjection * world * vec4(position, 1.0); gl_Position = p.xyww; }`;
  const SKY_F = `
${COMMON_F}
uniform vec4 uSky;     // heading, atom azimuth x (dir), atom elevation (dir y), atom shown
varying vec3 vD;
void main() {
  vec3 d = normalize(vD); float cs = cos(uSky.x), sn = sin(uSky.x); vec2 rxz = vec2(cs * d.x - sn * d.z, sn * d.x + cs * d.z);
  float h = max(d.y, 0.0), on = uSt.y;
  vec3 hz = (CRIM * (0.075 + 0.08 * uSt.x + 0.04 * uAud.x * uSt.w) + vec3(0.012, 0.008, 0.008)) * (0.15 + 0.85 * on);      // lookfix: a city glow on the horizon
  vec3 col = mix(hz + GOLD * 0.078 * on, CRIM * 0.012 * (0.3 + 0.7 * on) + vec3(0.003, 0.002, 0.001), pow(h, 0.64));
  vec2 cp = rxz / (d.y + 0.22) * 1.3; float cl = vnoise(cp + uCam.w * 0.012) * 0.6 + vnoise(cp * 2.3 - uCam.w * 0.02) * 0.3 + vnoise(cp * 5.1) * 0.1;
  col += CRIM * smoothstep(0.42, 0.85, cl) * (0.035 + 0.05 * uAud.z + 0.08 * uSky.w) * exp(-h * 2.2) * (0.2 + 0.8 * on);
  vec2 ad = vec2(d.x - uSky.y, (d.y - uSky.z) * 1.0); float ar = length(ad);
  col += (GOLD * 0.52 * exp(-ar * 7.5) + CRIM * 0.1 * exp(-abs(ad.x) * 15.0) * step(d.y, uSky.z) * smoothstep(-0.05, 0.1, d.y)) * uSky.w * (0.7 + 0.5 * uAud.x);
  if (d.y < 0.0) col = mix(col, uFog.rgb, smoothstep(0.0, -0.05, d.y));
  gl_FragColor = vec4(col, 1.0);
}`;

  const RAIN_V = `
precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 viewProjection;
uniform vec4 uCam; uniform vec4 uRain;   // camera speed, fall speed, amount, brightness
uniform vec4 uRoff;                      // box offsets x, y, z; roll
varying vec3 vC;
void main() {
  vec3 box = vec3(34.0, 18.0, 64.0); vec3 p = fract(position + uRoff.xyz); p = (p - vec3(0.5, 0.12, 0.1)) * box;
  vec3 c = uCam.xyz + p, vel = vec3(1.2, -uRain.y, -uRain.x), dir = normalize(vel);
  float keep = step(fract(position.x * 91.7 + position.z * 37.3), uRain.z), ember = step(0.93, fract(position.y * 57.3));
  float len = length(vel) * mix(0.018, 0.035, ember), wd = (0.007 + 0.0009 * length(p)) * mix(1.0, 2.2, ember);
  vec3 side = normalize(cross(dir, p));
  vec3 w = c + dir * len * (uv.y - 0.5) + side * wd * uv.x;
  vC = vec3(uv, ember); gl_Position = viewProjection * vec4(w, 1.0); if (keep < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
  const RAIN_F = `
precision highp float; uniform vec4 uRain; varying vec3 vC;
void main() { float a = (1.0 - abs(vC.x)) * sin(3.14159 * vC.y); vec3 col = mix(vec3(0.55, 0.52, 0.52), vec3(1.0, 0.44, 0.12) * 1.7, vC.z); gl_FragColor = vec4(col * a * uRain.w, 1.0); }`;

  const RIB_V = `
precision highp float; attribute vec3 position; attribute vec2 uv;
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
uniform mat4 world; uniform mat4 viewProjection;
${BEND}
varying vec2 vUV; varying float vD;
void main() { mat4 fw = world * mat4(world0, world1, world2, world3); vec3 wp = bendPos((fw * vec4(position, 1.0)).xyz); vUV = uv; vD = length(wp.xz - uCam.xz); gl_Position = viewProjection * vec4(wp, 1.0); }`;
  const RIB_F = `
${COMMON_F}
varying vec2 vUV; varying float vD;
void main() { float c = exp(-pow((abs(vUV.x - 0.5) - 0.34) * 11.0, 2.0)) + 0.25 * exp(-pow((vUV.x - 0.5) * 3.2, 2.0)); float a = c * pow(1.0 - vUV.y, 1.6);
  gl_FragColor = vec4(vec3(1.0, 0.03, 0.06) * a * 1.7 * smoothstep(4.0, 22.0, vD) * max(lightsAt(vD), 0.3) * exp(-vD * uFog.w * 0.45), 1.0); }`;

  // ================================================================= the world
  let S = null;

  function makeEnv(B, scene) {                                // chrome needs something to mirror: a night of crimson softboxes and white strips
    const n = 64, faces = [], dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const fdir = (f, u, v) => f === 0 ? [1, -v, -u] : f === 1 ? [-1, -v, u] : f === 2 ? [u, 1, v] : f === 3 ? [u, -1, -v] : f === 4 ? [u, -v, 1] : [-u, -v, -1];
    for (let f = 0; f < 6; f++) {
      const d = new Uint8Array(n * n * 4);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        let [x, y, z] = fdir(f, (i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1); const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
        const az = Math.atan2(x, z), el = Math.asin(y); let r = 0.012, g = 0.008, b = 0.009, hot = 0;
        const hzn = Math.exp(-Math.pow(el / 0.16, 2)); r += 0.5 * hzn; g += 0.03 * hzn; b += 0.05 * hzn;                       // the city's crimson horizon
        for (const sx of [-1, 1]) {                           // crimson softboxes left and right, white strip lights overhead
          const da = Math.abs(az - sx * 1.25), box = smooth(0.42, 0.3, da) * smooth(0.2, 0.26, el) * smooth(0.75, 0.62, el);
          r += 1.0 * box; g += 0.04 * box; b += 0.08 * box; hot = Math.max(hot, box * 0.5);
          const strip = smooth(0.035, 0.015, Math.abs(x - sx * 0.3)) * smooth(0.55, 0.75, y); r += strip; g += 0.92 * strip; b += 0.88 * strip; hot = Math.max(hot, strip * 0.8);
        }
        const ahead = smooth(0.2, 0.08, Math.abs(az)) * smooth(0.05, 0.09, el) * smooth(0.2, 0.14, el); r += ahead; g += 0.9 * ahead; b += 0.86 * ahead; hot = Math.max(hot, ahead * 0.6);
        const lamps = Math.pow(Math.max(0, Math.sin(az * 9) * Math.sin(el * 14 + 1)), 24) * smooth(-0.1, 0.1, el); r += lamps; g += 0.5 * lamps; b += 0.5 * lamps;
        const o = (j * n + i) * 4; d[o] = clamp(r, 0, 1) * 255; d[o + 1] = clamp(g, 0, 1) * 255; d[o + 2] = clamp(b, 0, 1) * 255; d[o + 3] = clamp(hot, 0, 1) * 255;
      }
      faces.push(d);
    }
    return new B.RawCubeTexture(scene, faces, n, B.Engine.TEXTUREFORMAT_RGBA, B.Engine.TEXTURETYPE_UNSIGNED_BYTE, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
  }

  /** a mesh of the kit as plain arrays in Babylon's axes (x across, y up, z ahead) */
  function takeGeometry(B, m, flip) {
    const pos = m.getVerticesData(B.VertexBuffer.PositionKind), nor = m.getVerticesData(B.VertexBuffer.NormalKind), uv = m.getVerticesData(B.VertexBuffer.UVKind), col = m.getVerticesData(B.VertexBuffer.ColorKind), idx = m.getIndices();
    const n = pos.length / 3, P = new Float32Array(pos.length), N = new Float32Array(pos.length), U = new Float32Array(n * 2), C = new Float32Array(n * 4), I = new Uint32Array(idx.length);
    const cs = col ? col.length / n : 0;
    for (let i = 0; i < n; i++) {
      P[i * 3] = pos[i * 3]; P[i * 3 + 1] = pos[i * 3 + 1]; P[i * 3 + 2] = -pos[i * 3 + 2];
      if (nor) { N[i * 3] = nor[i * 3]; N[i * 3 + 1] = nor[i * 3 + 1]; N[i * 3 + 2] = -nor[i * 3 + 2]; }
      if (uv) { U[i * 2] = uv[i * 2]; U[i * 2 + 1] = uv[i * 2 + 1]; }
      if (cs) { C[i * 4] = col[i * cs]; C[i * 4 + 1] = col[i * cs + 1]; C[i * 4 + 2] = col[i * cs + 2]; C[i * 4 + 3] = cs > 3 ? col[i * cs + 3] : 0; }
    }
    for (let i = 0; i < idx.length; i += 3) { I[i] = idx[i]; I[i + 1] = flip ? idx[i + 1] : idx[i + 2]; I[i + 2] = flip ? idx[i + 2] : idx[i + 1]; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, P[i * 3]); x1 = Math.max(x1, P[i * 3]); y0 = Math.min(y0, P[i * 3 + 1]); y1 = Math.max(y1, P[i * 3 + 1]); z0 = Math.min(z0, P[i * 3 + 2]); z1 = Math.max(z1, P[i * 3 + 2]); }
    return { P, N, U, C, I, box: { x0, x1, y0, y1, z0, z1 } };
  }
  function meshFrom(B, scene, name, g) {
    const m = new B.Mesh('d3-' + name, scene), vd = new B.VertexData(); vd.positions = g.P; vd.normals = g.N; vd.uvs = g.U; vd.colors = g.C; vd.indices = g.I; vd.applyToMesh(m, false);
    m.hasVertexAlpha = false; m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true; m.isPickable = false; m.box = g.box; return m;
  }

  /** a ring of thin instances: the newest overwrites the oldest (which is behind the camera by then) */
  function Pool(mesh, cap) {
    const mats = new Float32Array(cap * 16), inst = new Float32Array(cap * 4), zs = new Float64Array(cap).fill(-1e12);
    // Keep the allocation ring on the CPU. Submitting its unused slots would run the
    // full tower shader in both passes for hundreds of invisible buildings.
    const drawMats = new Float32Array(mats.length), drawInst = new Float32Array(inst.length);
    mesh.thinInstanceSetBuffer('matrix', drawMats, 16, false); mesh.thinInstanceSetBuffer('inst', drawInst, 4, false);
    let lastSlab = -Infinity, enabled = true;
    const P = { mesh, cap, mats, inst, zs, next: 0, dirty: true,
      add(x, y, z, yaw, sx, sy, sz, i0, i1, i2, i3) {
        const k = P.next; P.next = (k + 1) % cap; const o = k * 16, c = Math.cos(yaw), s = Math.sin(yaw);
        mats[o] = sx * c; mats[o + 1] = 0; mats[o + 2] = -sx * s; mats[o + 3] = 0; mats[o + 4] = 0; mats[o + 5] = sy; mats[o + 6] = 0; mats[o + 7] = 0;
        mats[o + 8] = sz * s; mats[o + 9] = 0; mats[o + 10] = sz * c; mats[o + 11] = 0; mats[o + 12] = x; mats[o + 13] = y; mats[o + 14] = z; mats[o + 15] = 1;
        inst[k * 4] = i0; inst[k * 4 + 1] = i1; inst[k * 4 + 2] = i2; inst[k * 4 + 3] = i3; zs[k] = z; P.dirty = true; return k;
      },
      shift(dz) { for (let k = 0; k < cap; k++) if (zs[k] > -1e11) { mats[k * 16 + 14] -= dz; zs[k] -= dz; } P.dirty = true; },
      flush(cameraZ) {
        const slab = Math.floor(cameraZ / SLAB) * SLAB;
        if (!P.dirty && slab === lastSlab) return;
        lastSlab = slab;
        let n = 0;
        for (let k = 0; k < cap; k++) {
          const d = zs[k] - slab, off = k * 16;
          // Conservative for the road's bend, oblique bridges and the mirror.
          if (d < -80 || Math.abs(mats[off + 12]) > 145 + Math.max(0, d) * 0.94) continue;
          for (let j = 0; j < 16; j++) drawMats[n * 16 + j] = mats[off + j];
          for (let j = 0; j < 4; j++) drawInst[n * 4 + j] = inst[k * 4 + j];
          n++;
        }
        // A zero thinInstanceCount makes Babylon draw one uninstanced copy at (0,0,0).
        if (enabled !== (n > 0)) { enabled = n > 0; mesh.setEnabled(enabled); }
        if (n) {
          mesh.thinInstanceCount = n;
          mesh.thinInstanceBufferUpdated('matrix'); mesh.thinInstanceBufferUpdated('inst');
        }
        P.dirty = false;
      },
    };
    return P;
  }

  // ---- the kit built in code: what the world stands on when kit.glb is not there (same pieces, same names, same vertex colours; plainer)
  function fallbackKit() {
    const MATTE = [0, 0, 0, 0], CHROME = [0, 0, 0, 1], DARK = [0, 0, 0, 0.55], GLASS = [1, 0, 0, 0.35], NEON = [0, 1, 0, 0], WHITE = [0, 0, 1, 0], SCREEN = [1, 1, 0, 0], SIGNAL = [0, 1, 1, 0];
    function G() {
      const P = [], N = [], U = [], C = [], I = [];
      const g = {
        quad(a, b, c, d, col, uv) {                              // uv: [[u, v] x 4], v up (stored as the exporter stores it: 1 - v)
          const i0 = P.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          [a, b, c, d].forEach((p, k) => { P.push(p[0], p[1], p[2]); N.push(nx, ny, nz); const t = uv ? uv[k] : [0, 0]; U.push(t[0], 1 - t[1]); C.push(col[0], col[1], col[2], col[3]); });
          I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); return g;
        },
        /** a box by its centre and size (y up); glass: the sides to glaze from 'xXzZ'; windows are 3 m x 3.5 m cells */
        box(cx, cy, cz, sx, sy, sz, col, glass, top) {
          const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
          const sides = { x: [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], X: [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], z: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], Z: [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]] };
          let n = 0;
          for (const k in sides) {
            const run = k === 'x' || k === 'X' ? sz : sx, gl = glass && glass.indexOf(k) >= 0, u0 = (n++) * 9;
            g.quad(sides[k][0], sides[k][1], sides[k][2], sides[k][3], gl ? GLASS : col, gl ? [[u0, y0 / 3.5], [u0 + run / 3, y0 / 3.5], [u0 + run / 3, y1 / 3.5], [u0, y1 / 3.5]] : null);
          }
          g.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], top || col); g.quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], col); return g;
        },
        done() {
          const p = new Float32Array(P); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
          for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
          return { P: p, N: new Float32Array(N), U: new Float32Array(U), C: new Float32Array(C), I: new Uint32Array(I), box: { x0, x1, y0, y1, z0, z1 } };
        },
      };
      return g;
    }
    const UV01 = [[0, 0], [1, 0], [1, 1], [0, 1]], kit = {};
    const tower = (seed, w, d, h) => {
      const g = G(), R = rng(seed), n = 2 + Math.floor(R() * 3); let y = 0, cw = w, cd = d;
      g.box(0, 3, 0, w + 2, 6, d + 2, DARK); y = 6;                                         // a podium, then tiers that step in
      for (let t = 0; t < n; t++) {
        const th = (h - 6) * (t === n - 1 ? 1 - (n - 1) * 0.3 : 0.3) - 1.2;
        g.box(0, y + th / 2, 0, cw, th, cd, MATTE, 'xXzZ'); y += th;
        g.box(0, y + 0.6, 0, cw + 1.2, 1.2, cd + 1.2, CHROME); g.box(-cw / 2 - 0.7, y + 0.6, 0, 0.2, 0.5, cd, NEON); y += 1.2;
        for (let k = 0; k < 4; k++) g.box(-cw / 2 - 0.25, y - th / 2 - 1.2, -cd / 2 + cd * (k + 0.5) / 4, 0.5, th, 0.35, CHROME);      // fins on the street face
        if (t === 0) g.box(-cw / 2 - 1.3, 14 + R() * 20, (R() - 0.5) * cd * 0.5, 0.5, 16 + R() * 14, 3.2, R() < 0.6 ? NEON : WHITE);      // a blade sign
        cw *= 0.78; cd *= 0.8;
      }
      for (let k = 0; k < 5; k++) g.box((R() - 0.5) * cw, y + 1 + R(), (R() - 0.5) * cd, 2 + R() * 4, 2 + R() * 2, 2 + R() * 4, DARK);
      g.box(0, y + 9, 0, 0.4, 18, 0.4, CHROME); g.box(0, y + 18.3, 0, 0.8, 0.8, 0.8, NEON); g.box(0, y + 0.3, -cd / 2 / 0.8 + 0.3, cw / 0.78, 0.4, 0.3, WHITE);
      return g.done();
    };
    [[11, 30, 34, 150], [22, 38, 36, 118], [33, 40, 30, 205], [44, 32, 32, 172], [55, 46, 40, 84], [66, 26, 30, 240]].forEach((a, i) => { kit['tower_' + i] = tower(a[0], a[1], a[2], a[3]); });
    [[26, 26, 120], [34, 30, 190], [22, 24, 260]].forEach((a, i) => { kit['far_' + i] = G().box(0, a[2] * 0.42, 0, a[0], a[2] * 0.84, a[1], MATTE, 'xXzZ').box(0, a[2] * 0.92, 0, a[0] * 0.6, a[2] * 0.16, a[1] * 0.6, MATTE, 'xXzZ', CHROME).box(0, a[2] + 0.4, 0, a[0] * 0.62, 0.8, a[1] * 0.62, NEON).done(); });
    // lookfix: neon signs for the avenue: a tall blade sign, a wide rooftop board, a low shop-front strip (crimson and white only)
    kit.sign_v = G().box(0, 10, 0, 0.5, 20, 3.2, DARK).box(-0.35, 10, 0, 0.18, 19, 0.5, NEON).box(-0.35, 10, 1.3, 0.18, 19, 0.2, WHITE).box(-0.35, 10, -1.3, 0.18, 19, 0.2, NEON).box(-0.35, 20.2, 0, 0.3, 0.3, 3.6, WHITE).box(-0.35, 0.1, 0, 0.3, 0.3, 3.6, NEON)
      .box(-0.35, 6, 0, 0.16, 0.5, 2.4, WHITE).box(-0.35, 11, 0, 0.16, 0.5, 2.4, NEON).box(-0.35, 15.5, 0, 0.16, 0.5, 2.4, WHITE).done();
    kit.sign_h = G().box(0, 3, 0, 0.6, 6, 22, DARK).box(-0.4, 3, 0, 0.16, 0.55, 20, NEON).box(-0.4, 1.2, 0, 0.16, 0.35, 20, WHITE).box(-0.4, 4.8, 0, 0.16, 0.35, 20, WHITE).box(-0.4, 3, -10.4, 0.2, 5.6, 0.25, NEON).box(-0.4, 3, 10.4, 0.2, 5.6, 0.25, NEON)
      .box(-0.4, 3, -5, 0.14, 2.6, 0.5, WHITE).box(-0.4, 3, 0, 0.14, 2.6, 0.5, NEON).box(-0.4, 3, 5, 0.14, 2.6, 0.5, WHITE).done();
    kit.shopfront = G().box(0, 2.5, 0, 0.8, 5, 18, DARK).box(-0.45, 4.9, 0, 0.2, 0.3, 18, NEON).box(-0.45, 0.2, 0, 0.2, 0.25, 18, WHITE).box(-0.45, 2.6, -4, 0.12, 2.8, 0.3, WHITE).box(-0.45, 2.6, 4, 0.12, 2.8, 0.3, NEON).box(-0.45, 2.6, 0, 0.12, 2.8, 0.3, WHITE).done();
    {   // lookfix: a lit span across the avenue, high up (cables hung with neon bars): fills the sky over the road
      const g = G(); g.box(0, 0, 0, 62, 0.5, 0.5, CHROME).box(0, -0.9, 0, 62, 0.14, 0.14, NEON);
      for (let k = -5; k <= 5; k++) { g.box(k * 5.6, -1.6, 0, 0.14, 2.6, 0.14, CHROME); g.box(k * 5.6, -3.2, 0, 0.5, 0.5, 0.5, k % 2 ? WHITE : NEON); }
      g.box(0, 1.2, 0, 40, 1.8, 0.3, DARK).box(0, 1.2, -0.25, 38, 0.35, 0.12, WHITE).box(-9, 1.2, -0.25, 12, 0.9, 0.12, NEON).box(11, 1.2, -0.25, 9, 0.9, 0.12, NEON); kit.span = g.done();
    }
    kit.barrier = G().box(0, 0.55, 10, 0.6, 1.1, 20, DARK).box(0, 1.15, 10, 0.25, 0.12, 20, NEON).done();
    kit.lamp = G().box(0, 5.5, 0, 0.3, 11, 0.3, CHROME).box(-2, 10.8, 0, 4, 0.2, 0.3, CHROME).box(-3.6, 10.6, 0, 1.4, 0.15, 0.5, WHITE).done();
    {
      const g = G(); for (const sx of [-17, 17]) g.box(sx, 4.8, 0, 0.9, 9.6, 0.9, DARK).box(sx, 5, -0.5, 0.15, 8, 0.15, NEON);
      g.box(0, 9.6, 0, 35, 1.3, 1.3, CHROME).box(0, 8.75, -0.2, 11, 0.32, 0.32, WHITE).box(-11.5, 8.75, -0.2, 9, 0.32, 0.32, NEON).box(11.5, 8.75, -0.2, 9, 0.32, 0.32, NEON).box(0, 10.5, 0, 35, 0.2, 0.2, NEON);
      for (let k = 0; k < 6; k++) g.box(LANES[k], 8.1, -0.3, 0.7, 0.7, 0.3, SIGNAL);
      kit.gantry = g.done();
    }
    {
      const g = G(); for (const sx of [-19, 19]) g.box(sx, 9.5, 0, 1.6, 19, 2.2, DARK).box(sx * 0.955, 9.5, -1.15, 0.3, 19, 0.3, NEON);
      kit.arch = g.box(0, 19.8, 0, 39.6, 1.6, 2.2, CHROME).box(0, 18.85, -0.6, 36, 0.3, 0.3, NEON).box(0, 18.85, 0.6, 14, 0.3, 0.3, WHITE).done();
    }
    kit.overpass = G().box(0, 8.2, 0, 64, 2.4, 14, MATTE).box(0, 7.1, -7.05, 64, 0.25, 0.2, NEON).box(0, 9.6, -7.05, 64, 0.3, 0.2, WHITE).box(-20, 3.5, 0, 2.5, 7, 9, DARK).box(20, 3.5, 0, 2.5, 7, 9, DARK).box(0, 6.95, 0, 30, 0.12, 0.5, WHITE).done();
    kit.skybridge = G().box(0, 32, 0, 64, 4.5, 6, MATTE, 'zZ').box(0, 34.5, 0, 64, 0.5, 6.6, CHROME).box(0, 29.6, -3.05, 64, 0.25, 0.2, NEON).done();
    kit.tunnel = G().box(-18.6, 6.5, 10, 1.2, 13, 20, DARK).box(18.6, 6.5, 10, 1.2, 13, 20, DARK).box(0, 13.6, 10, 38.4, 1.2, 20, DARK)
      .box(-17.9, 4, 10, 0.15, 0.35, 20, NEON).box(17.9, 4, 10, 0.15, 0.35, 20, NEON).box(-6.3, 12.9, 10, 0.5, 0.15, 13, WHITE).box(6.3, 12.9, 10, 0.5, 0.15, 13, WHITE)
      .box(-17.9, 8, 4, 0.2, 5, 0.6, CHROME).box(17.9, 8, 4, 0.2, 5, 0.6, CHROME).box(0, 12.7, 19.6, 36, 0.5, 0.5, CHROME)
      .box(-17.8, 7, 10, 0.12, 0.3, 20, WHITE).box(17.8, 7, 10, 0.12, 0.3, 20, WHITE).box(0, 12.6, 2, 34, 0.14, 0.4, NEON).box(0, 12.6, 8, 34, 0.14, 0.4, WHITE).box(0, 12.6, 14, 34, 0.14, 0.4, NEON)
      .box(-17.8, 4.5, 3, 0.12, 4, 0.4, NEON).box(17.8, 4.5, 3, 0.12, 4, 0.4, NEON).box(-17.8, 4.5, 9, 0.12, 4, 0.4, WHITE).box(17.8, 4.5, 9, 0.12, 4, 0.4, WHITE).box(-17.8, 4.5, 15, 0.12, 4, 0.4, NEON).box(17.8, 4.5, 15, 0.12, 4, 0.4, NEON).done();
    kit.portal = G().box(0, 24, -1, 130, 20, 2, MATTE).box(-41.6, 7, -1, 46.8, 14, 2, MATTE).box(41.6, 7, -1, 46.8, 14, 2, MATTE)
      .box(0, 14.3, -2.1, 37, 0.4, 0.3, NEON).box(-18.4, 7, -2.1, 0.4, 14, 0.3, NEON).box(18.4, 7, -2.1, 0.4, 14, 0.3, NEON).box(0, 17, -2.1, 22, 0.25, 0.2, WHITE).done();
    {
      const g = G(); for (const sx of [-21, 21]) g.box(sx, 50, 0, 4, 160, 5, DARK).box(sx, 50, -2.6, 0.5, 160, 0.3, NEON).box(sx, 130.6, 0, 1.2, 1.2, 1.2, WHITE);
      kit.pylon = g.box(0, 40, 0, 42, 4, 4, CHROME).box(0, 120, 0, 42, 3, 4, CHROME).box(0, 38, -2.1, 38, 0.3, 0.2, WHITE).done();
    }
    kit.deck = G().box(-20.3, 0.7, 10, 0.5, 1.4, 20, CHROME).box(20.3, 0.7, 10, 0.5, 1.4, 20, CHROME).box(-20.3, 1.5, 10, 0.2, 0.12, 20, NEON).box(20.3, 1.5, 10, 0.2, 0.12, 20, NEON).box(0, -2, 10, 41.8, 3.4, 20, MATTE).box(-20.3, 3, 0, 0.25, 6, 0.25, CHROME).box(20.3, 3, 0, 0.25, 6, 0.25, CHROME).done();
    kit.screenwall = G().box(3.2, 39, 20, 6, 78, 40, MATTE, 'X').quad([-0.4, 8, 38], [-0.4, 8, 2], [-0.4, 74, 2], [-0.4, 74, 38], SCREEN, UV01)
      .box(-0.2, 7.4, 20, 0.5, 0.5, 37, CHROME).box(-0.2, 74.6, 20, 0.5, 0.5, 37, CHROME).box(-0.3, 4, 20, 0.2, 0.3, 40, NEON).box(-0.3, 76.6, 20, 0.2, 0.3, 40, WHITE).box(0, 39, 0.4, 0.8, 78, 0.8, CHROME).done();
    {
      const g = G().box(1.2, 0, 0, 2.4, 20, 46, MATTE).quad([-0.3, -9.2, 22.2], [-0.3, -9.2, -22.2], [-0.3, 9.2, -22.2], [-0.3, 9.2, 22.2], SCREEN, UV01);
      g.box(-0.1, -9.65, 0, 0.5, 0.5, 46.6, CHROME).box(-0.1, 9.65, 0, 0.5, 0.5, 46.6, CHROME).box(0.4, -10.8, 0, 0.14, 0.34, 46, NEON).box(0.4, 10.6, 0, 0.14, 0.2, 46, NEON);
      for (const sz of [-1, 1]) g.box(1.4, 1, sz * 27.5, 4.4, 7.5, 4.4, DARK).box(1.4, -3, sz * 27.5, 3.4, 0.3, 3.4, NEON).box(1.4, 8, sz * 27.5, 0.3, 4, 0.3, CHROME).box(1.4, 10.3, sz * 27.5, 0.6, 0.6, 0.6, NEON).box(-1, 11, sz * 12, 3, 0.3, 1, WHITE);
      kit.adbarge = g.box(3, -2, 0, 1.2, 5, 37, DARK).done();
    }
    {
      const g = G(); for (const sx of [-17, 17]) g.box(sx, 6, 0, 0.9, 12, 0.9, DARK);
      g.box(0, 10, 0, 35, 1, 1, CHROME);
      for (const sd of [0, 1]) {
        const cx = sd ? 8.5 : -8.5; g.box(cx, 13.5, 0.2, 13, 6, 0.4, MATTE).box(cx, 10.4, -0.1, 13, 0.2, 0.2, CHROME);
        for (let k = 0; k < 4; k++) {                           // chevrons pointing to that side
          const x = cx + (k - 1.5) * 2.8, dx = sd ? 1.1 : -1.1, uv = [[sd, 0], [sd, 0], [sd, 1], [sd, 1]];
          g.quad([x, 13.5, -0.25], [x + 0.7, 13.5, -0.25], [x + 0.7 - dx, 15.6, -0.25], [x - dx, 15.6, -0.25], SIGNAL, uv).quad([x - dx, 11.4, -0.25], [x + 0.7 - dx, 11.4, -0.25], [x + 0.7, 13.5, -0.25], [x, 13.5, -0.25], SIGNAL, uv);
        }
      }
      kit.junction = g.done();
    }
    {
      const g = G(), n = 10, f = (t) => [22 * t * t, 15 * t * t * (3 - 2 * t), 160 * t];
      for (let k = 0; k < n; k++) {
        const a = f(k / n), b = f((k + 1) / n);
        g.quad([a[0] - 8.5, a[1], a[2]], [a[0] + 8.5, a[1], a[2]], [b[0] + 8.5, b[1], b[2]], [b[0] - 8.5, b[1], b[2]], DARK).quad([a[0] - 8.5, a[1] + 1.1, a[2]], [a[0] - 8.5, a[1] - 1.5, a[2]], [b[0] - 8.5, b[1] - 1.5, b[2]], [b[0] - 8.5, b[1] + 1.1, b[2]], MATTE)
          .quad([a[0] - 8.6, a[1] + 1.2, a[2]], [a[0] - 8.6, a[1] + 0.95, a[2]], [b[0] - 8.6, b[1] + 0.95, b[2]], [b[0] - 8.6, b[1] + 1.2, b[2]], NEON).quad([a[0] + 8.5, a[1] + 1.1, a[2]], [a[0] + 8.5, a[1] - 1.5, a[2]], [b[0] + 8.5, b[1] - 1.5, b[2]], [b[0] + 8.5, b[1] + 1.1, b[2]], MATTE);
        if (k % 3 === 2) g.box(b[0], b[1] / 2 - 1, b[2], 3, Math.max(b[1] - 1.5, 0.1), 3, DARK);
      }
      kit.ramp = g.done();
    }
    kit.steam = G().box(0, 1.3, 0, 1.5, 2.6, 1.5, DARK).box(0, 2.85, 0, 1.9, 0.5, 1.9, CHROME).box(0, 1.4, -0.8, 1.9, 0.2, 0.2, NEON).done();
    {
      const g = G(), nx = 16, ny = 10, Pt = (i, j) => { const u = i / nx * 2 - 1, v = j / ny, w = 1.02 - 0.22 * v * v; return [u * w, -0.58 - 0.34 * v * v - 0.1 * v - 0.16 * Math.pow(Math.abs(u), 2.6) + 0.045 * Math.exp(-Math.pow(u / 0.34, 2)) * (1 - 0.4 * v), 0.55 + v * 1.75]; };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g.quad(Pt(i, j), Pt(i + 1, j), Pt(i + 1, j + 1), Pt(i, j + 1), CHROME, [[i / nx, j / ny], [(i + 1) / nx, j / ny], [(i + 1) / nx, (j + 1) / ny], [i / nx, (j + 1) / ny]]);
      for (const i0 of [3, 13]) for (let j = 0; j < ny; j++) { const a = Pt(i0, j), c = Pt(i0, j + 1); g.quad([a[0] - 0.006, a[1] + 0.004, a[2]], [a[0] + 0.006, a[1] + 0.004, a[2]], [c[0] + 0.006, c[1] + 0.004, c[2]], [c[0] - 0.006, c[1] + 0.004, c[2]], NEON); }
      const o = g.done();                                       // smooth normals from the surface itself
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < 4; k++) {
        const ii = i + (k === 1 || k === 2 ? 1 : 0), jj = j + (k > 1 ? 1 : 0), a = Pt(Math.max(ii - 1, 0), jj), b = Pt(Math.min(ii + 1, nx), jj), c = Pt(ii, Math.max(jj - 1, 0)), d = Pt(ii, Math.min(jj + 1, ny));
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2]; let nx2 = vy * uz - vz * uy, ny2 = vz * ux - vx * uz, nz2 = vx * uy - vy * ux; const l = Math.hypot(nx2, ny2, nz2) || 1, q = ((j * nx + i) * 4 + k) * 3;
        o.N[q] = nx2 / l; o.N[q + 1] = ny2 / l; o.N[q + 2] = nz2 / l;
      }
      kit.hood = o;
    }
    {
      const g = G(), n = 96, e = 0.36;
      [0, Math.PI / 3, -Math.PI / 3].forEach((tilt, ri) => {
        const col = [ri / 2, 0, 0, 1], cs = Math.cos(tilt), sn = Math.sin(tilt), pt = (i, rr, dz) => { const a = TAU * i / n, x = Math.cos(a) * rr, y = Math.sin(a) * rr * e; return [cs * x - sn * y, sn * x + cs * y, dz]; };
        for (const [rr, tr] of [[1.0, 0.014], [0.95, 0.007]]) for (let i = 0; i < n; i++) {
          const u = [[i / n, 0], [(i + 1) / n, 0], [(i + 1) / n, 1], [i / n, 1]];
          g.quad(pt(i, rr - tr, 0), pt(i + 1, rr - tr, 0), pt(i + 1, rr + tr, 0), pt(i, rr + tr, 0), col, u).quad(pt(i, rr, -tr), pt(i + 1, rr, -tr), pt(i + 1, rr, tr), pt(i, rr, tr), col, u);
        }
        for (let i = 0; i < n; i += 4) g.quad(pt(i - 0.12, 0.95, 0), pt(i + 0.12, 0.95, 0), pt(i + 0.12, 1, 0), pt(i - 0.12, 1, 0), col, [[i / n, 0.5], [i / n, 0.5], [i / n, 0.5], [i / n, 0.5]]);
      });
      kit.atom_rings = g.done();
    }
    {
      const g = G(), nu = 16, nv = 10, r = 0.115, pt = (i, j) => { const a = TAU * i / nu, b = Math.PI * j / nv; return [Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r, Math.sin(b) * Math.sin(a) * r]; };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) g.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), CHROME);
      const o = g.done(); for (let i = 0; i < o.P.length; i++) o.N[i] = o.P[i] / r; kit.atom_core = o;
    }
    return kit;
  }

  VTWorld3D.register({
    id: 'drive3d', name: 'Night Drive',
    async create(ctx) {
      const B = ctx.BABYLON, scene = ctx.scene, cam = ctx.camera, med = ctx.quality === 'med', base = ctx.assetBase;
      S = { ctx, B, scene, cam, med, mats: [], kitNames: [], pools: {}, t: 0, s: 0, zBase: 0, speed: 17, laneX: 2.1, roll: 0, yaw: 0, pitch: 0, fov: 1.12, rainPhase: 0, music: { kick: 0, bass: 0.3, mids: 0.3, highs: 0.2, energy: 0.4 }, step: 0, build: 0, mirror: false,
        bargeTilt: 0.4, kickEnv: 0, kickWave: 9999, kickAmp: 0, lastKick: 0, shockR: 9999, shockAmp: 0, mouthWas: 0, sigCrim: 0, sigUntil: -1, lights: 1, blackout: false, ignite: 9999, igniteOn: 0, hyper: 0, dropT: -99, sync: 0,
        atomShown: 0, atomRise: 0, plan: [{ z: -1e9, type: 'city' }], zFront: -40, zFar: -40, lastPhrase: -1, votes: [0, 0], routeN: 0, junctionSide: 1, holes: [], tuns: [], gifts: [], barge: null, flareZ: 0, flare: 0, fft: new Float32Array(32), fftBytes: new Uint8Array(32 * 4), phase: 'intro', cars: [], seed: 1337, own: [] };
      const V4 = (x, y, z, w) => new B.Vector4(x || 0, y || 0, z || 0, w || 0);
      const U = S.U = { uCam: V4(), uBend: V4(), uAud: V4(), uSt: V4(0.4, 1, 0, 0), uFx: V4(9999, 0, 9999, 0), uIgn: V4(9999, 0, 0, 0), uFog: V4(0.03, 0.004, 0.007, 0.0024), uGift: V4(0, 0), uHood: V4(0, 1, 1, 0), uAtom: V4(0, 0), uInst: V4(1, 0, 100, 0.3),
        uRes: V4(1, 1, 0, med ? 0 : 1), uHole: V4(1e9, 1e9, 1e9, 1e9), uTun: V4(1e9, 1e9), uSky: V4(0, 0, 0.5, 0), uRain: V4(17, 15, 1, 1), uRoff: V4() };
      scene.clearColor = new B.Color4(0, 0, 0, 1); scene.autoClear = true; scene.fogMode = B.Scene.FOGMODE_NONE;
      cam.minZ = 0.25; cam.maxZ = 6000; cam.rotationQuaternion = null;

      // ---- textures: the spectrum, the chrome's environment, the wet road's mirror
      S.fftTex = new B.RawTexture(S.fftBytes, 32, 1, B.Engine.TEXTUREFORMAT_RGBA, scene, false, false, B.Texture.BILINEAR_SAMPLINGMODE, B.Engine.TEXTURETYPE_UNSIGNED_BYTE);
      S.fftTex.wrapU = S.fftTex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
      S.env = makeEnv(B, scene);
      const mirror = S.mirrorTex = new B.MirrorTexture('d3-mirror', { ratio: med ? 0.34 : 0.5 }, scene, false, B.Engine.TEXTURETYPE_HALF_FLOAT, B.Texture.BILINEAR_SAMPLINGMODE, true);
      mirror.mirrorPlane = new B.Plane(0, -1, 0, 0); mirror.clearColor = new B.Color4(0, 0, 0, 1); mirror.renderList = [];
      mirror.wrapU = mirror.wrapV = B.Texture.CLAMP_ADDRESSMODE;
      mirror.onBeforeRenderObservable.add(() => { scene.clipPlane = null; S.mirror = true; }); mirror.onAfterRenderObservable.add(() => { S.mirror = false; });
      scene.customRenderTargets.push(mirror);

      // ---- materials: one shader, a define per kind
      const UN = ['world', 'viewProjection', 'uCam', 'uBend', 'uMir', 'uAud', 'uSt', 'uFx', 'uIgn', 'uFog', 'uGift', 'uHood', 'uAtom', 'uInst', 'uRes', 'uHole', 'uTun', 'uSky', 'uRain', 'uRoff'];
      const bare = (src) => src.replace(/\/\/[^\n]*/g, '');      // Babylon's shader reader trips on a ';' inside a comment
      const mk = (name, vs, fs, defines, opt) => {
        const m = new B.ShaderMaterial('d3-' + name, scene, { vertexSource: bare(vs), fragmentSource: bare(fs) }, Object.assign({ attributes: ['position', 'normal', 'uv', 'color', 'inst'], uniforms: UN, samplers: ['uFft', 'uEnv', 'uTex', 'uMirror'], defines: (defines || []).map((d) => '#define ' + d) }, opt || {}));
        for (const k in U) m.setVector4(k, U[k]);
        m.setTexture('uFft', S.fftTex); m.setTexture('uEnv', S.env);
        m.onBindObservable.add(() => { const e = m.getEffect(); if (e) e.setFloat('uMir', S.mirror ? -1 : 1); });
        m.backFaceCulling = true; S.mats.push(m); return m;
      };
      const M = S.M = {
        eq: mk('eq', KIT_V, KIT_F, ['EQ']), prop: mk('prop', KIT_V, KIT_F, []), junction: mk('junction', KIT_V, KIT_F, ['JUNCTION']), barge: mk('barge', KIT_V, KIT_F, ['BARGE']),
        car: mk('car', KIT_V, KIT_F, ['CAR']), hood: mk('hood', KIT_V, KIT_F, ['HOOD', 'NOBEND']), atom: mk('atom', KIT_V, KIT_F, ['ATOM', 'NOBEND']), core: mk('core', KIT_V, KIT_F, ['ATOM', 'CORE', 'NOBEND']),
        ground: mk('ground', GROUND_V, GROUND_F, [], { attributes: ['position'] }), water: mk('water', GROUND_V, GROUND_F, ['WATER'], { attributes: ['position'] }),
        sky: mk('sky', SKY_V, SKY_F, [], { attributes: ['position'] }),
        rain: mk('rain', RAIN_V, RAIN_F, [], { attributes: ['position', 'uv'], needAlphaBlending: true }), rib: mk('rib', RIB_V, RIB_F, [], { attributes: ['position', 'uv'], needAlphaBlending: true }),
      };
      M.eq.backFaceCulling = false; M.prop.backFaceCulling = false; M.junction.backFaceCulling = false; M.barge.backFaceCulling = false; M.sky.backFaceCulling = false; M.rain.backFaceCulling = false; M.rib.backFaceCulling = false; M.hood.backFaceCulling = false; M.atom.backFaceCulling = false;
      M.ground.setTexture('uMirror', mirror); M.water.setTexture('uMirror', mirror);
      for (const m of [M.rain, M.rib]) { m.alphaMode = B.Engine.ALPHA_ADD; m.disableDepthWrite = true; }
      M.sky.disableDepthWrite = true;

      // A slow GLB or warm-up can outlive its original graphics context.
      const cancelled = () => S?.ctx !== ctx || ctx.retired?.() || scene.isDisposed === true;
      // ---- the kit
      const loadGlb = async (file) => (B.ImportMeshAsync ? B.ImportMeshAsync(base + file, scene) : B.SceneLoader.ImportMeshAsync('', base, file, scene));
      let kit = {};
      try {
        const kitRes = await loadGlb('kit.glb');
        if (cancelled()) return;
        for (const m of kitRes.meshes) if (m.getTotalVertices && m.getTotalVertices() > 0) kit[m.name.replace(/_primitive\d+$/, '')] = takeGeometry(B, m, false);
        for (const m of kitRes.meshes) m.dispose(false, true);
        for (const n of kitRes.transformNodes || []) n.dispose();
        if (!kit.tower_0 || !kit.gantry) throw new Error('kit.glb has no towers');
      } catch (e) { if (cancelled()) return; console.warn('drive3d: no kit.glb (' + (e && e.message ? e.message : e) + '): the city is built in code'); kit = fallbackKit(); S.codeKit = true; }
      S.kitNames = Object.keys(kit);
      const inMirror = (m) => mirror.renderList.push(m);
      const pool = (name, mat, cap, refl) => { if (!kit[name]) return null; const m = meshFrom(B, scene, name, kit[name]); m.material = mat; if (refl !== false) inMirror(m); const p = Pool(m, cap); p.box = kit[name].box; S.pools[name] = p; return p; };
      const towers = []; for (let i = 0; i < 6; i++) { const p = pool('tower_' + i, M.eq, med ? 48 : 64); if (p) towers.push(p); }
      const fars = []; for (let i = 0; i < 3; i++) { const p = pool('far_' + i, M.eq, med ? 215 : 610, false); if (p) fars.push(p); }
      S.towers = towers; S.fars = fars;
      pool('barrier', M.prop, 80); pool('lamp', M.prop, 40); pool('gantry', M.prop, 12); pool('arch', M.prop, 8); pool('overpass', M.prop, 4); pool('skybridge', M.prop, 6); pool('wires', M.prop, 16);
      pool('span', M.prop, med ? 14 : 24, false); pool('sign_v', M.prop, med ? 60 : 110, false); pool('sign_h', M.prop, med ? 40 : 70, false); pool('shopfront', M.prop, med ? 40 : 80, false); pool('tunnel', M.prop, 40); pool('portal', M.prop, 4); pool('pylon', M.prop, 4); pool('deck', M.prop, 40); pool('screenwall', M.prop, 36); pool('steam', M.prop, 12);
      pool('junction', M.junction, 2); pool('ramp', M.prop, 2);
      // the gift barge (the kit's billboard, flown), the hood, the atom
      if (kit.adbarge || kit.billboard) { const m = S.bargeMesh = meshFrom(B, scene, 'barge', kit.adbarge || kit.billboard); m.material = M.barge; m.setEnabled(false); m.rotationQuaternion = null; inMirror(m); }
      if (ctx.carAsset === true && kit.hood) { const m = S.hood = meshFrom(B, scene, 'hood', kit.hood); m.material = M.hood; m.parent = cam; m.position.y = -0.14; m.renderingGroupId = 0; }
      S.atomNode = new B.TransformNode('d3-atom', scene);
      if (kit.atom_rings) { const m = meshFrom(B, scene, 'atom-rings', kit.atom_rings); m.material = M.atom; m.parent = S.atomNode; inMirror(m); S.atomRings = m; }
      if (kit.atom_core) { const m = meshFrom(B, scene, 'atom-core', kit.atom_core); m.material = M.core; m.parent = S.atomNode; inMirror(m); S.atomCore = m; }
      S.atomNode.setEnabled(false);
      const cv = S.giftCanvas = document.createElement('canvas'); cv.width = 1024; cv.height = 448;
      S.giftTex = new B.DynamicTexture('d3-gift', cv, scene, true); M.barge.setTexture('uTex', S.giftTex); S.own.push(S.giftTex); drawGift('NIGHT DRIVE', '');

      // A missing model must not leave glowing tyre tracks or steer the camera around invisible traffic.
      if (ctx.carAsset === true) try {
        const res = await loadGlb('car.glb');
        if (cancelled()) return;
        const cm = res.meshes.find((m) => m.getTotalVertices && m.getTotalVertices() > 0);
        const g = takeGeometry(B, cm, false), bx = g.box, lx = bx.x1 - bx.x0, lz = bx.z1 - bx.z0, n = g.P.length / 3;
        const tex = cm.material && (cm.material.albedoTexture || cm.material.diffuseTexture);
        const turn = lx > lz, len = Math.max(lx, lz), k = 4.7 / len, cx = (bx.x0 + bx.x1) / 2, cz = (bx.z0 + bx.z1) / 2, sgn = S.carFlip ? -1 : 1;
        for (let i = 0; i < n; i++) {                           // nose to +z, 4.7 m long, wheels on the road
          const x = (g.P[i * 3] - cx) * k, y = (g.P[i * 3 + 1] - bx.y0) * k, z = (g.P[i * 3 + 2] - cz) * k, nx = g.N[i * 3], nz = g.N[i * 3 + 2];
          if (turn) { g.P[i * 3] = -z * sgn; g.P[i * 3 + 2] = x * sgn; g.N[i * 3] = -nz * sgn; g.N[i * 3 + 2] = nx * sgn; } else { g.P[i * 3] = x * sgn; g.P[i * 3 + 2] = z * sgn; g.N[i * 3] = nx * sgn; g.N[i * 3 + 2] = nz * sgn; }
          g.P[i * 3 + 1] = y;
        }
        const m = meshFrom(B, scene, 'car', g); m.material = M.car; M.car.backFaceCulling = false; if (tex) { M.car.setTexture('uTex', tex); S.own.push(tex); } inMirror(m);
        S.carPool = Pool(m, med ? 18 : 30);
        for (const x of res.meshes) x.dispose(false, false);
        for (const x of res.transformNodes || []) x.dispose();
      } catch (e) { if (cancelled()) return; console.warn('drive3d: no car model (' + (e && e.message ? e.message : e) + '): keeping the road clear'); }
      if (S.carPool) {
        const seg = 10, P = [], Uv = [], I = [];
        for (let j = 0; j <= seg; j++) for (let i = 0; i < 2; i++) { P.push(i - 0.5, 0, -j / seg); Uv.push(i, j / seg); }
        for (let j = 0; j < seg; j++) { const a = j * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const m = new B.Mesh('d3-rib', scene), vd = new B.VertexData(); vd.positions = P; vd.uvs = Uv; vd.indices = I; vd.applyToMesh(m);
        m.material = M.rib; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; inMirror(m);
        const cap = med ? 18 : 30, mats = new Float32Array(cap * 16); m.thinInstanceSetBuffer('matrix', mats, 16, false); S.rib = { mesh: m, mats, cap };
      }
      const R0 = rng(77);
      for (let i = 0; S.carPool && i < S.carPool.cap; i++) S.cars.push({ lane: Math.floor(R0() * 6), z: -30 + R0() * 560, v: 27 + R0() * 16, seed: R0() });

      // ---- the ground (road + pavements; one grid that rides with the camera), the bay's water, the sky, the rain
      {
        const xs = [-1400, -700, -340, -160, -70, -30, -21, -17.6, -12.6, -6.3, 0, 6.3, 12.6, 17.6, 21, 30, 70, 160, 340, 700, 1400], zs = [];
        for (let z = -48; z < 420; z += 8) zs.push(z); for (let z = 420; z <= 1700; z += 40) zs.push(z);
        const P = [], I = [];
        for (const z of zs) for (const x of xs) P.push(x, 0, z);
        for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1; I.push(a, c, b, b, c, d); }
        const mkG = (name, mat, y) => { const m = new B.Mesh('d3-' + name, scene), vd = new B.VertexData(); vd.positions = P; vd.indices = I; vd.applyToMesh(m); m.material = mat; m.position.y = y; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; return m; };
        S.ground = mkG('ground', M.ground, 0); S.water = mkG('water', M.water, -34); M.ground.backFaceCulling = false; M.water.backFaceCulling = false;
      }
      S.sky = B.MeshBuilder.CreateBox('d3-sky', { size: 100 }, scene); S.sky.material = M.sky; S.sky.alwaysSelectAsActiveMesh = true; S.sky.isPickable = false; S.sky.infiniteDistance = false; inMirror(S.sky);
      S.sky.renderingGroupId = 0;
      {
        const n = med ? 800 : 1700, P = new Float32Array(n * 12), Uv = new Float32Array(n * 8), I = new Uint32Array(n * 6), R = rng(5);
        for (let i = 0; i < n; i++) {
          const x = R(), y = R(), z = R();
          for (let k = 0; k < 4; k++) { P[i * 12 + k * 3] = x; P[i * 12 + k * 3 + 1] = y; P[i * 12 + k * 3 + 2] = z; Uv[i * 8 + k * 2] = k % 2 ? 1 : -1; Uv[i * 8 + k * 2 + 1] = k < 2 ? 0 : 1; }
          I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
        }
        const m = S.rain = new B.Mesh('d3-rain', scene), vd = new B.VertexData(); vd.positions = P; vd.uvs = Uv; vd.indices = I; vd.applyToMesh(m); m.material = M.rain; m.alwaysSelectAsActiveMesh = true; m.isPickable = false;
      }

      // ---- the picture: the host's chain when there is one (its knobs), our own otherwise
      S.post = ctx.post || null;
      if (!S.post) {
        try {
          const p = S.ownPipe = new B.DefaultRenderingPipeline('d3-post', true, scene, [cam]);
          p.bloomEnabled = true; p.bloomThreshold = 0.72; p.bloomWeight = 0.55; p.bloomKernel = med ? 40 : 64; p.bloomScale = med ? 0.4 : 0.5; p.fxaaEnabled = !med;
          p.imageProcessingEnabled = true; const ip = p.imageProcessing; ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1; ip.contrast = 1.12;
          ip.vignetteEnabled = true; ip.vignetteWeight = 2.2; ip.vignetteStretch = 0.3; ip.vignetteColor = new B.Color4(0, 0, 0, 0);
          S.post = { pipeline: p, set(o) { if (typeof o.bloom === 'number') p.bloomWeight = o.bloom; if (typeof o.exposure === 'number') ip.exposure = o.exposure; if (typeof o.contrast === 'number') ip.contrast = o.contrast; if (typeof o.threshold === 'number') p.bloomThreshold = o.threshold; return this; } };
        } catch (e) { S.post = { set() { return this; } }; }
      }
      S.post.set({ vignette: 2.4, contrast: 1.25, threshold: 0.8 });

      // ---- lay the first stretch, then warm every shader (so nothing compiles on the drop)
      for (let i = 0; i < 32; i++) S.fft[i] = 0.35;
      advance(0.016, { t: 0, kick: 0, bass: 0.3, mids: 0.3, highs: 0.2, energy: 0.4, beat: 0, bar: 0, drop: false, bpm: 128 });
      // City kit meshes share the same vertex layout and shader. Force
      // each instancing variant once. The host still checks every mesh and
      // post-process on complete warm frames before allowing a transition.
      const warm = [], variants = new Map();
      const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 16));
      for (const m of scene.meshes) if (m.material && m.material.forceCompilationAsync) {
        const instanced = !!m.hasThinInstances, flag = instanced ? 2 : 1;
        const seen = variants.get(m.material) || 0;
        if (seen & flag) continue;
        variants.set(m.material, seen | flag);
        if (warm.length % 3 === 0) {
          await yieldFrame();
          if (cancelled()) return;
        }
        warm.push(m.material.forceCompilationAsync(m, { useInstances: instanced }).catch(() => {}));
      }
      let deadline;
      try {
        await Promise.race([Promise.all(warm), new Promise(r => { deadline = setTimeout(r, 6000); })]);
      } finally { clearTimeout(deadline); }
      if (cancelled()) return;
      S.atomNode.setEnabled(true); if (S.bargeMesh) S.bargeMesh.setEnabled(true);
      scene.render();
      await yieldFrame();
      if (cancelled()) return;
      scene.render();
      if (S.bargeMesh) S.bargeMesh.setEnabled(false);
    },
    update(dt, a) { if (S) advance(dt, a); },
    quality(q) { if (S) { S.med = q === 'med'; S.U.uRes.w = S.med ? 0 : 1; } },
    debug() { return S ? { s: Math.round(S.s), speed: Math.round(S.speed), phase: S.phase, sect: sectionAt(S.s).type, lights: +S.lights.toFixed(2), hyper: +S.hyper.toFixed(2), atom: +S.atomShown.toFixed(2), kit: S.kitNames.length, codeKit: !!S.codeKit } : null; },
    dispose() {
      if (!S) return; const sc = S.scene;
      try { const i = sc.customRenderTargets.indexOf(S.mirrorTex); if (i >= 0) sc.customRenderTargets.splice(i, 1); S.mirrorTex.dispose(); } catch (e) { /* gone */ }
      try { if (S.ownPipe) S.ownPipe.dispose(); } catch (e) { /* gone */ }
      for (const m of sc.meshes.slice()) if (m.name.indexOf('d3-') === 0) m.dispose(false, false);
      for (const m of S.mats) m.dispose(true, false);
      for (const t of [S.fftTex, S.env].concat(S.own)) { try { t.dispose(); } catch (e) { /* gone */ } }
      try { S.atomNode.dispose(); } catch (e) { /* gone */ }
      S = null;
    },
  });

  // ================================================================= the route
  function sectionAt(zAbs) { const p = S.plan; for (let i = p.length - 1; i >= 0; i--) if (zAbs >= p[i].z) return p[i]; return p[0]; }
  function hashK(k, salt) { return rng((k * 2654435761 + salt * 97 + S.seed) >>> 0); }

  /** one 20 m slab of the near world at absolute distance k * SLAB */
  function spawnSlab(k) {
    const zAbs = k * SLAB, z = zAbs - S.zBase, sec = sectionAt(zAbs), type = sec.type, P = S.pools, R = hashK(k, 1), first = sectionAt(zAbs - SLAB) !== sec;
    const add = (name, x, y, zz, yaw, s, i1, kick, sx) => { const p = P[name]; if (p) p.add(x, y, zz, yaw || 0, (sx || 1) * (s || 1), s || 1, s || 1, R(), i1 || 0, 100, kick === undefined ? 0.3 : kick); };
    if (type === 'tunnel') {
      add('tunnel', 0, 0, z, 0, 1, 0, 1.0);
      if (first) { add('portal', 0, 0, z, 0, 1, 0, 0.6); S.tuns.push([zAbs, 1e12]); }
      return;
    }
    if (first && sectionAt(zAbs - SLAB).type === 'tunnel') { add('portal', 0, 0, z, Math.PI, 1, 0, 0.6); const t = S.tuns[S.tuns.length - 1]; if (t) t[1] = zAbs; }
    add('barrier', -17.9, 0, z, 0, 1, 0, 0.5); add('barrier', 17.9, 0, z, 0, 1, 0, 0.5);
    if (k % 2 === 0) { const side = (k / 2) % 2 ? 1 : -1; add('lamp', side * 19.3, 0, z + 10, side > 0 ? 0 : Math.PI, 1, 0, 0.5); }
    if (type === 'bridge') {
      add('deck', 0, 0, z, 0, 1, 0, 0.5);
      if (first) S.holes.push([zAbs, 1e12]);
      if ((k - sec.k0) % 16 === 4) add('pylon', 0, 0, z, 0, 1, 0, 0.8);
      if (k % 8 === 0) add('gantry', 0, 0, z, 0, 1, 0, 1.0);
      return;
    }
    if (first && sectionAt(zAbs - SLAB).type === 'bridge') { const h = S.holes[S.holes.length - 1]; if (h) h[1] = zAbs; }
    if (type === 'canyon') {
      if (k % 2 === 0) { add('screenwall', 21.5, 0, z, 0, 1, 0, 0.6); add('screenwall', -21.5, 0, z + 40, Math.PI, 1, 0, 0.6); }
      if (k % 4 === 0) add('gantry', 0, 0, z, 0, 1, 0, 1.0);
      if (k % 8 === 4) add('arch', 0, 0, z, 0, 1.06, 0, 1.2);
      return;
    }
    // the city avenue
    if (k % 6 === 0) add('gantry', 0, 0, z, 0, 1, 0, 1.0);
    if (k % 8 === 3) add('arch', 0, 0, z, 0, 1, 0, 1.2);
    if (k % 8 === 2) add('wires', 0, 0, z, 0, 1, 0, 0.5);
    if (k % 9 === 1) add('span', 0, 22 + R() * 34, z + R() * 10, 0, 1, 0, 0.7);      // lookfix: lit spans over the avenue
    if (k % 15 === 7) add('skybridge', 0, R() * 14, z, 0, 1.25, 0, 0.6);
    if (k % 20 === 10) { add('overpass', 0, 0, z, 0, 1, 0, 0.8); }
    if (k % 7 === 3) add('steam', (R() < 0.5 ? -1 : 1) * 20.5, 0, z + R() * 10, 0, 1, 0, 0.3);
    // lookfix: signs on both sides of the avenue (blade signs on the street face, boards over the shops, lit strips at street level)
    for (const side of [-1, 1]) {
      const yawS = side > 0 ? 0 : Math.PI;
      if ((k + (side > 0 ? 0 : 1)) % 2 === 0) add('sign_v', side * 24.6, 3 + R() * 24, z + R() * SLAB, yawS, 0.8 + R() * 0.6, 0, 0.6);
      if ((k + (side > 0 ? 1 : 0)) % 5 === 0) add('sign_h', side * 25.2, 14 + R() * 30, z + 2, yawS, 1.0 + R() * 0.5, 0, 0.7);
      if ((k + (side > 0 ? 0 : 2)) % 3 === 0) add('shopfront', side * 24.9, 0, z + 1, yawS, 1, 0, 0.5);
    }
    if (S.towers.length) {
      for (const side of [-1, 1]) {
        if (k % 2 === 1) {                                         // the in-between slab: a lower mid-row tower that fills the gap
          const p = S.towers[Math.floor(R() * S.towers.length)], bx = p.box, w = bx.x1 - bx.x0, h = bx.y1, sc = 0.9 + R() * 0.5;
          p.add(side * (52 + w * sc / 2 + R() * 16), 0, z + R() * 10, side > 0 ? 0 : Math.PI, sc, sc, sc, R(), (k * 3 + (side > 0 ? 7 : 11)) % 32, h * sc, 0.04);
          continue;
        }
        const band = ((k >> 1) * 3 + (side > 0 ? 0 : 1)) % 32;
        let p = S.towers[Math.floor(R() * S.towers.length)], bx = p.box, w = bx.x1 - bx.x0, h = bx.y1;
        p.add(side * (26 + w / 2 + R() * 7), 0, z + 20, side > 0 ? 0 : Math.PI, 1, 1, 1, R(), band, h, 0.035);
        p = S.towers[Math.floor(R() * S.towers.length)]; bx = p.box; w = bx.x1 - bx.x0; h = bx.y1; const sc = 1.35 + R() * 0.5;
        p.add(side * (112 + R() * 30), 0, z + R() * 20, side > 0 ? 0 : Math.PI, sc, sc, sc, R(), (band + 5) % 32, h * sc, 0.05);
      }
    }
  }
  /** one slab of the far field: thousands of light towers, low bands by the road, high bands at the edge of the city */
  function spawnFar(k) {
    const zAbs = k * SLAB, z = zAbs - S.zBase, type = sectionAt(zAbs).type, R = hashK(k, 9), rows = 9, even = k % 2 === 0;
    if (S.med && !even) return;
    for (const side of [-1, 1]) for (let r = 0; r < rows; r += S.med ? 2 : 1) {
      const x = 185 + r * 58 + R() * 34; if (type === 'bridge' && x < 520) { R(); R(); R(); continue; }
      const p = S.fars[Math.floor(R() * S.fars.length)]; if (!p) return; const sc = 0.75 + R() * 0.9 + r * 0.035, h = p.box.y1 * sc * 0.6;
      p.add(side * x, -2, z + R() * SLAB, R() < 0.5 ? 0 : Math.PI / 2, sc, sc * 0.6, sc, R(), clamp(Math.round(r / (rows - 1) * 31 + (R() - 0.5) * 2.5), 0, 31), h, 0.85);
    }
  }
  /** Only plan at the next unbuilt slab. A drop must never replace the visible city. */
  function reroute(zAbs, type) {
    const P = S.plan;
    if (zAbs < S.zFront || P[P.length - 1].type === type) return;
    S.holes = S.holes.filter(h => h[1] >= S.s - 80);
    S.tuns = S.tuns.filter(h => h[1] >= S.s - 80);
    // Keep the section we are actually in even at unusually fast tempos.
    while (P.length > 1 && P[1].z < S.s - 80) P.shift();
    P.push({ z: zAbs, type, k0: zAbs / SLAB });
  }
  function drawGift(name, kind) {
    const cv = S.giftCanvas, g = cv.getContext('2d'), W = cv.width, H = cv.height;
    // The mask is mirrored by CSS after compositing. Counter-flip only
    // the lettering on the airborne billboard, leaving the road alone.
    S.giftMirrored = !!window.VTMaskPage?.isMirrored?.();
    g.save();
    if (S.giftMirrored) { g.translate(W, 0); g.scale(-1, 1); }
    g.fillStyle = '#050303'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#ff1030'; g.lineWidth = 8; g.strokeRect(18, 18, W - 36, H - 36); g.lineWidth = 3; g.strokeStyle = '#ffe9e2'; g.strokeRect(34, 34, W - 68, H - 68);
    g.fillStyle = '#ff1030'; for (let i = 0; i < 26; i++) { const x = 60 + i * 35; g.fillRect(x, 58, 18 + (i * 7 % 3) * 5, 10); g.fillRect(x, H - 68, 12 + (i * 5 % 4) * 5, 10); }
    const txt = String(name || 'A VIEWER').replace(/[\u0000-\u001f]/g, '').slice(0, 22).toUpperCase(); let size = 190;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    do { g.font = '700 ' + size + 'px "Chakra Petch", "Oxanium", "Arial Black", sans-serif'; size -= 8; } while (g.measureText(txt).width > W - 130 && size > 40);
    g.shadowColor = '#ff1030'; g.shadowBlur = 34; g.fillStyle = '#ff2040'; g.fillText(txt, W / 2, H * 0.47); g.shadowBlur = 0; g.fillStyle = '#fff4f0'; g.fillText(txt, W / 2, H * 0.47);
    if (kind) { g.font = '700 44px "Chakra Petch", "Oxanium", sans-serif'; g.fillStyle = '#ff2040'; g.fillText(String(kind).slice(0, 28).toUpperCase(), W / 2, H * 0.80); }
    g.restore();
    S.giftTex.update(false);
  }

  // ================================================================= every frame
  // Integrate a local drive clock. The music clock may seek, repeat or return after a hidden tab.
  // Smooth scheduling jitter without repaying missed distance as a camera jump.
  function driveStep(state, seconds) {
    if (!(seconds > 0) || !Number.isFinite(seconds)) return 0;
    if (seconds > 0.125) return state.step || 1 / 60;
    const step = Math.min(seconds, 1 / 15);
    state.step = state.step ? lerp(state.step, step, 0.28) : step;
    return state.step;
  }
  function travel(state, dt, phase, energy) {
    const slow = phase === 'silence' || phase === 'breakdown' || phase === 'outro';
    const target = slow ? 15 : 17 + 9 * clamp(energy, 0, 1) + 3 * state.hyper;
    const before = state.speed;
    state.speed = clamp(ease(before, target, dt, 0.65), before - dt * 3, before + dt * 3);
    state.s += 0.5 * (before + state.speed) * dt;
  }
  function advance(elapsed, a) {
    const dt = driveStep(S, elapsed);
    const U = S.U, cam = S.cam, t = S.t += dt;
    const audio = S.music;
    for (const band in audio) {
      const raw = Number.isFinite(a[band]) ? clamp(a[band], 0, 1) : 0;
      audio[band] = ease(audio[band], raw, dt, band === 'kick' ? 10 : band === 'energy' ? 2 : 5.5);
    }
    const { kick, bass, mids, highs, energy } = audio;
    const phase = a.phase || 'intro', face = a.face && a.face.on !== false ? a.face : null, bpm = a.bpm > 40 ? a.bpm : 128;
    // ---- the spectrum: the host's 32 bands, or the same shape built from the four bands it always gives
    for (let i = 0; i < 32; i++) {
      let v;
      if (a.fft && a.fft.length >= 32 && Number.isFinite(a.fft[i])) v = clamp(a.fft[i], 0, 1);
      else { const x = i / 31, g = (c, w) => Math.exp(-Math.pow((x - c) / w, 2)); v = clamp(0.95 * kick * g(0.0, 0.07) + bass * g(0.09, 0.12) + mids * g(0.45, 0.2) + highs * g(0.86, 0.17), 0, 1); }
      S.fft[i] = ease(S.fft[i], v, dt, v > S.fft[i] ? 6.5 : 3.5);
      const b = Math.round(clamp(0.06 + S.fft[i] * 0.94, 0, 1) * 255), o = i * 4; S.fftBytes[o] = b; S.fftBytes[o + 1] = b; S.fftBytes[o + 2] = b; S.fftBytes[o + 3] = 255;
    }
    S.fftTex.update(S.fftBytes);

    // The drop is an event. A held flag cannot restart the sequence on every frame.
    S.phase = phase;
    S.blackout = phase === 'silence';
    if (a.drop && !S.dropHeld && t - S.dropT > 2) {
      S.dropT = t; S.ignite = 560; S.igniteOn = 1; S.wantAtom = true;
    }
    S.dropHeld = !!a.drop;
    const dropAge = t - S.dropT;
    if (S.igniteOn) { S.ignite -= dt * 330; if (S.ignite < -220) { S.igniteOn = 0; S.ignite = 9999; } }
    if (phase === 'breakdown' || phase === 'outro' || (phase === 'build' && dropAge > 4) || dropAge > 45) S.wantAtom = false;
    S.hyper = ease(S.hyper, S.wantAtom && (phase === 'drop' || dropAge < 10) ? (dropAge < 9 ? 1 : 0.45) : 0, dt, 0.95);
    const lightsTo = S.blackout ? 0.56 : phase === 'breakdown' ? 0.68 : phase === 'outro' ? 0.64 : phase === 'intro' ? 0.85 : 1;
    S.lights = ease(S.lights, lightsTo, dt, 1.7);
    S.sync = ease(S.sync, S.hyper, dt, 2.4);
    S.atomShown = ease(S.atomShown, S.wantAtom ? 1 : 0, dt, S.wantAtom ? 1.6 : 0.5);
    S.atomRise = ease(S.atomRise, S.wantAtom ? 1 : 0, dt, S.wantAtom ? 1.25 : 0.4);

    // Slow, local washes of colour. No whole-picture kick, mouth trigger or camera impulse.
    if (a.kick > 0.5 && S.kickEnv < 0.35 && t - S.lastKick >= 0.35) {
      S.lastKick = t; S.kickWave = 180; S.kickAmp = 0.4 + 0.6 * clamp(a.kick, 0, 1);
    }
    S.kickEnv = a.kick || 0; S.kickWave -= dt * 330;
    if (S.kickWave < -160) S.kickAmp = 0;
    S.yaw = ease(S.yaw, face ? clamp((face.yaw || 0) * 0.11, -0.06, 0.06) : 0, dt, 1.8);
    S.pitch = ease(S.pitch, face ? clamp((face.pitch || 0) * -0.06, -0.022, 0.022) : 0, dt, 1.8);
    if (S.shockAmp > 0) { S.shockR += dt * 160; S.shockAmp = clamp(1 - S.shockR / 500, 0, 1); }
    S.sigCrim = ease(S.sigCrim, t < S.sigUntil ? 1 : S.hyper, dt, 1.6);

    // ---- gifts, votes, commands
    for (const ev of a.events || []) {
      if (!ev) continue;
      if (ev.type === 'gift') { if (S.gifts.length < 6) S.gifts.push({ name: ev.name, kind: ev.kind }); }
      else if (ev.type === 'vote') S.votes[/^(left|l|a|1)$/i.test(String(ev.choice).trim()) ? 0 : 1]++;
      else if (ev.type === 'cmd' && /^(shock|pulse)$/i.test(String(ev.cmd))) { S.shockR = 2; S.shockAmp = 1; S.sigUntil = t + 9; }
    }

    travel(S, dt, phase, energy);
    if (S.s - S.zBase > 4096) { const dz = 4096; S.zBase += dz; for (const n in S.pools) S.pools[n].shift(dz); }
    const zc = S.s - S.zBase;

    // ---- the route: every 8 bars a junction; the chat's vote picks the side (left: under the city; right: over the bay / the screens)
    const bar = typeof a.bar === 'number' ? a.bar : Math.floor(t * bpm / 240), phr = Math.floor(bar / 8);
    if (S.lastPhrase < 0) S.lastPhrase = phr;
    if (phr !== S.lastPhrase && !S.blackout) {
      S.lastPhrase = phr; const cur = sectionAt(S.zFront).type; let next;
      if (cur !== 'city') next = 'city';
      else { const left = S.votes[0] > S.votes[1] ? true : S.votes[1] > S.votes[0] ? false : S.routeN % 2 === 0; S.junctionSide = left ? -1 : 1; next = left ? 'tunnel' : (S.routeN % 4 < 2 ? 'bridge' : 'canyon'); S.routeN++; S.votes = [0, 0]; }
      const at = S.zFront; reroute(at, next);
      if (next !== 'city') {                                    // the fork: its chevrons light the chosen side, the road not taken peels away
        const zj = Math.ceil(at / SLAB) * SLAB - S.zBase, P = S.pools, sd = S.junctionSide;
        if (P.junction) P.junction.add(0, 0, zj - 170, 0, 1, 1, 1, 0.5, sd, 100, 1);
        if (P.ramp) P.ramp.add(-sd * 27, 0, zj - 150, 0, sd, 1, 1, 0.5, 0, 100, 0.6);
        S.nextTurn = { at: at - 150, side: sd };
      }
    }
    while (S.zFront < S.s + NEAR) { spawnSlab(Math.round(S.zFront / SLAB)); S.zFront += SLAB; }
    while (S.zFar < S.s + FAR) { spawnFar(Math.round(S.zFar / SLAB)); S.zFar += SLAB; }

    // Curve with the existing physical road. A vote leans gently towards the exit as it approaches.
    const sec = sectionAt(S.s).type, turn = S.nextTurn;
    const exit = turn ? turn.side * Math.exp(-Math.pow((turn.at - S.s) / 85, 2)) : 0;
    S.laneX = 2.1 + 0.36 * Math.sin(S.s / 61) + 0.6 * exit;
    const ph = [TAU * (S.s % PX[0][1]) / PX[0][1], TAU * (S.s % PX[1][1]) / PX[1][1], TAU * (S.s % PY[0][1]) / PY[0][1], TAU * (S.s % PY[1][1]) / PY[1][1]];
    const curve = -(PX[0][0] * Math.pow(TAU / PX[0][1], 2) * Math.sin(ph[0]) + PX[1][0] * Math.pow(TAU / PX[1][1], 2) * Math.sin(ph[1]));
    const head = Math.atan(PX[0][0] * TAU / PX[0][1] * Math.cos(ph[0]) + PX[1][0] * TAU / PX[1][1] * Math.cos(ph[1]));
    S.roll = ease(S.roll, clamp(-curve * S.speed * S.speed * 0.016, -0.013, 0.013), dt, 2.1);
    cam.position.set(S.laneX, 1.64, zc);
    cam.rotation.set(-0.075 + S.pitch, S.yaw + curve * 26, S.roll);
    cam.fov = S.fov;
    const punch = smooth(0, 0.4, dropAge) * (1 - smooth(0.4, 2.8, dropAge));

    // ---- traffic: cars keep their lanes; each trails its tail lights (longer with the bass, far longer at hyperspeed)
    if (S.carPool || S.rib) {
      const rib = S.rib, L = 9 + 12 * bass + 38 * S.hyper;
      for (let i = 0; i < S.cars.length; i++) {
        const c = S.cars[i]; c.z += c.v * dt; let d = c.z - S.s;
        const csec = sectionAt(c.z).type;
        if (d < -40 || d > NEAR + 30) { c.z = S.s + (d < 0 ? NEAR - 60 + c.seed * 80 : -30 - c.seed * 8); c.lane = Math.floor((c.seed * 977 + S.s) % 6); c.v = 27 + ((c.seed * 131 + S.s * 0.01) % 1) * 16; d = c.z - S.s; }
        const x = LANES[c.lane], z = c.z - S.zBase, o = i * 16;
        if (S.carPool) { const m = S.carPool.mats; m[o] = 1; m[o + 5] = 1; m[o + 10] = 1; m[o + 15] = 1; m[o + 12] = x; m[o + 13] = 0; m[o + 14] = z; S.carPool.inst[i * 4] = c.seed; S.carPool.inst[i * 4 + 2] = 100; S.carPool.zs[i] = z; S.carPool.dirty = true; }
        if (rib && i < rib.cap) { const m = rib.mats; m[o] = 1.7; m[o + 5] = 1; m[o + 10] = L * (0.7 + 0.6 * c.seed); m[o + 15] = 1; m[o + 12] = x; m[o + 13] = 0.72; m[o + 14] = z - 2.2; }
      }
      if (S.carPool) S.carPool.flush(zc); if (rib) rib.mesh.thinInstanceBufferUpdated('matrix');
    }

    // ---- a gift: an advertising barge drifts in overhead with the gifter's name; the district under it lights to the top
    if (a.artistCard) {
      S.gifts.length=0;
      if(S.barge){ S.barge=null; S.bargeMesh.setEnabled(false); }
    }
    const roofAhead = sectionAt(S.s).type === 'tunnel' || sectionAt(S.s + 300).type === 'tunnel' || sectionAt(S.s + 700).type === 'tunnel';      // a gift waits for open sky
    if (!S.barge && S.gifts.length && S.bargeMesh && !S.blackout && !roofAhead) { const g = S.gifts.shift(); drawGift(g.name, g.kind); S.barge = { z: S.s + 380, age: 0, gift: g }; S.bargeMesh.setEnabled(true); }
    if (S.barge) {
      const b = S.barge, d = b.z - S.s; b.age += dt;
      if (S.giftMirrored !== !!window.VTMaskPage?.isMirrored?.()) drawGift(b.gift.name, b.gift.kind);
      const rel = d > 105 ? -75 : b.age < 9 ? -5 : -55; b.z += (S.speed + rel) * dt;
      const m = S.bargeMesh; const by = clamp(1.3 + Math.max(d, 60) * Math.tan(0.085 + Math.atan(0.80 * Math.tan(cam.fov / 2))), 30, 110);      // it rides above the Mask's head, whatever the lens
      m.position.set(S.laneX * 0.5, by + 1.5 * Math.sin(t * 0.7), b.z - S.zBase); m.rotation.set(0, -Math.PI / 2, S.bargeTilt + 0.02 * Math.sin(t * 0.9)); m.scaling.setAll(1.0);
      U.uInst.set(0.5, clamp(b.age * 1.5, 0, 1), 100, 0.4); S.flareZ = b.z - S.zBase; S.flare = ease(S.flare, d > -20 && d < 300 ? 1 : 0, dt, 2);
      if (d < -60) { S.barge = null; m.setEnabled(false); }
    } else S.flare = ease(S.flare, 0, dt, 1.2);

    // ---- the atom: it rises over the skyline on the drop, a halo above the Mask
    const an = S.atomNode, show = S.atomShown > 0.01; an.setEnabled(show);
    if (show) {
      const dist = 1250, el = lerp(-0.10, 0.50, smooth(0, 1, S.atomRise)) + 0.012 * Math.sin(t * 0.8), sc = 240 * (0.98 + 0.06 * bass + 0.12 * punch);
      an.position.set(cam.position.x, cam.position.y + dist * Math.tan(el), zc + dist); an.scaling.setAll(sc); an.rotation.set(-0.28 + 0.06 * Math.sin(t * 0.5), 0.25 * Math.sin(t * 0.31), 0.08 * Math.sin(t * 0.43));
      if (S.atomCore) S.atomCore.rotation.y = t * 0.4;
      U.uSky.set(head, 0, Math.sin(el), S.atomShown); U.uAtom.set(S.atomShown, bass * 0.55 + kick * 0.15, 0, 0);
    } else { U.uSky.set(head, 0, 0.5, 0); U.uAtom.set(0, 0, 0, 0); }

    // ---- what rides with the camera: the ground grid, the water, the sky, the rain box
    const snap = Math.floor(zc / 8) * 8; S.ground.position.z = snap; S.water.position.z = snap; S.sky.position.copyFrom(cam.position);
    const eng = S.scene.getEngine(), inTun = sec === 'tunnel' && sectionAt(S.s + 25).type === 'tunnel';
    U.uRes.set(1 / eng.getRenderWidth(), 1 / eng.getRenderHeight(), S.zBase % 9240, S.med ? 0 : 1);
    const hole = (i) => { const h = S.holes[S.holes.length - 1 - i]; return h && h[1] > S.s - 60 ? [h[0] - S.zBase, h[1] - S.zBase] : [1e9, 1e9]; }, h0 = hole(0), h1 = hole(1);
    U.uHole.set(h0[0], h0[1], h1[0], h1[1]);
    const tn = S.tuns[S.tuns.length - 1], tn2 = S.tuns[S.tuns.length - 2], tu = tn && tn[1] > S.s - 60 && tn[0] < S.s + 200 ? tn : tn2 && tn2[1] > S.s - 60 ? tn2 : null;
    U.uTun.set(tu ? tu[0] - S.zBase : 1e9, tu ? tu[1] - S.zBase : 1e9, 0, 0);
    S.rain.setEnabled(!inTun);
    const fall = 13 + 3 * highs;
    S.rainPhase = (S.rainPhase + dt * fall / 18) % 1;
    U.uRain.set(S.speed, fall, 0.68, (0.11 + 0.30 * highs) * (0.35 + 0.65 * S.lights));
    U.uRoff.set(-S.laneX / 34, 1 - S.rainPhase, 1 - (S.s % 64) / 64, 0);

    // ---- the shared numbers
    U.uCam.set(cam.position.x, cam.position.y, zc, t % 3600); U.uBend.set(ph[0], ph[1], ph[2], ph[3]); U.uAud.set(kick, bass, mids, highs);
    U.uSt.set(energy, S.lights, S.hyper, S.sync); U.uFx.set(S.kickWave, S.kickAmp, S.shockR, S.shockAmp); U.uIgn.set(S.ignite, S.igniteOn, S.sigCrim, 0);
    S.build = ease(S.build, phase === 'build' ? clamp(a.riser === undefined ? 0.6 : a.riser, 0, 1) : 0, dt, 2.5);
    const fl = 0.25 + 0.75 * S.lights;
    U.uFog.set((0.055 + 0.038 * mids + 0.041 * S.build + 0.088 * punch) * fl, (0.023 + 0.026 * punch) * fl, (0.009 + 0.012 * punch) * fl, 0.005 + 0.0012 * S.build);
    U.uGift.set(S.flareZ, S.flare, 0, 0);
    U.uHood.set(S.s / 40, inTun ? 1.4 : 1, 1, S.shockAmp > 0 && S.shockR < 60 ? 1 : 0);
    for (const n in S.pools) S.pools[n].flush(zc);
    if (S.post && S.post.set) S.post.set({ bloom: 0.46 + 0.1 * S.hyper, threshold: 0.40, exposure: 1.1 });
  }
})();
