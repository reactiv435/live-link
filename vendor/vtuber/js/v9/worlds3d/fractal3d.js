// 3D WORLD "FRACTAL CATHEDRAL" (id fractal3d) - the owner's idea: "an interactive fractal background, a hypnotize wheel".
// A raymarched fractal you fly INTO, drawn by one fragment shader at HALF resolution and sharpened on the way up.
// No assets, no meshes but one screen-filling plane: everything is in the shaders below.
//
//   passes, once a frame (scene.onBeforeRenderObservable):
//     A  the fractal, raymarched (<= 64 steps, 5-7 folds, early-out on the pixel's own size)   -> half-res, half-float, a = distance
//     B  its bright parts, blurred twice at an eighth                                           -> the glow
//     C  a plane at the far end of the scene's own picture: A sharpened + B + the hypnotic wheel + the gifter's name
//        + the portal + the drop's colour split / zoom / flash, tone-mapped (or left linear for a host HDR pipeline), dithered
//
//   THE WORLD   three species, one act each, each ends in a white-hot core the camera punches through:
//                 0 MANDELBOX NAVE (scale -1.5 .. -2.2)   1 MENGER RELIQUARY   2 KLEINIAN CORE
//   CAMERA      an endless dive down the nave. It drifts to the open side (the distance field's own slope, read in
//               JS with the same fold maths), never leaves the bore that is cut round its line, rolls slowly and
//               whips a quarter turn every 4 bars. The middle of the picture is held open and dark: the Mask's "eye".
//   MUSIC       bass = the fractal's scale breathes; kick = a ripple of the fold offset runs outward; mids = the
//               kaleidoscope's wedges (6 / 8 / 12, changed on a kick); highs = sparks on the edges; energy = speed.
//   PHASES      intro: slow, the wheel shows. build: faster, tighter twist, the core brightens. silence: it stops and
//               goes dark but for the core. drop: one frame turned inside out, an inhale, then 12 wedges and through
//               the core into the next species. breakdown: the world exhales and the wheel is the picture.
//   HIS FACE    head turn = the camera looks that way; open mouth = the eye opens into a portal of light round the Mask;
//               a blink = a flash-cut to another symmetry.
//   HIS HANDS   right hand x / y = the fold's offset and its turn; left hand open..fist = the scale; a pinch stops time.
//   THE CHAT    a gift = a "seed bomb": another species and palette for 30 s, the gifter's name circling in the folds
//               (in-world type, hidden where the fractal is in front of it); "!spin" = one more ring on the wheel.
//
// Interface: js/v9/worlds3d/README.md (VTWorld3D.register). Extra, for the tools: world.debug(), world.tune(obj).
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  root.VTWorld3D = root.VTWorld3D || { worlds: {}, register(w) { this.worlds[w.id] = w; } };
  const SELF = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, k) => a + (b - a) * k;
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const ease = (v, to, dt, tau) => v + (to - v) * (tau > 0 ? 1 - Math.exp(-dt / tau) : 1);

  // ---------------------------------------------------------------------------------------------------- the species
  // a0..a1: the shape number at no bass .. full bass (the Mandelbox's scale, -1.6 .. -2.2: its faces open up). b: the
  // Mandelbox's spacing (the boxes stand 2 b apart: the naves between them are flown), the Menger's turn. off / rot: where
  // the dive's line lies in the fractal (found by a search in Node: open all the way, walls about one unit out). fs: fractal units per world unit. period: the fractal's own
  // period along the dive (fractal units; the camera's z is kept inside it, so the numbers never grow).
  const SPECIES = [
    { name: 'MANDELBOX NAVE', a0: -1.95, a1: -2.45, b: 2.6, fs: 1.6, period: 10.4, off: [1.44, 0.50], rot: 0.30, sway: 0.22, bore: 0.30, speed: 0.62, fog: 0.36, twist: 0.10, vein: 3.5 },
    { name: 'MENGER RELIQUARY', a0: 2.92, a1: 3.10, b: 0.07, fs: 0.62, period: 4, off: [0.0, 0.24], rot: 0.26, sway: 0.12, bore: 0.32, speed: 0.95, fog: 0.30, twist: 0.16, vein: 6.0 },
    { name: 'KLEINIAN CORE', a0: 1.16, a1: 1.33, b: 0, fs: 0.75, period: 2, off: [0.80, 0.80], rot: 0.22, sway: 0.14, bore: 0.30, speed: 0.80, fog: 0.32, twist: 0.07, vein: 3.5 },
  ];
  // cosine palettes a + b * cos(2 pi (c t + d)): the hue never leaves its family (no rainbow). 0 = the brand.
  const PALETTES = [
    { name: 'CRIMSON', a: [0.50, 0.035, 0.070], b: [0.50, 0.035, 0.070], c: [1, 1, 1], d: [0.00, 0.04, 0.08], main: [0.86, 0.045, 0.11], hot: [1.0, 0.80, 0.78] },
    { name: 'SCARLET', a: [0.56, 0.06, 0.05], b: [0.44, 0.06, 0.05], c: [1, 1, 1], d: [0.00, 0.04, 0.07], main: [1.0, 0.10, 0.07], hot: [1.0, 0.80, 0.74] },
    { name: 'WINE', a: [0.36, 0.015, 0.07], b: [0.34, 0.015, 0.07], c: [1, 1, 1], d: [0.00, 0.03, 0.10], main: [0.62, 0.02, 0.12], hot: [1.0, 0.66, 0.70] },
    { name: 'ROSE CHROME', a: [0.50, 0.20, 0.22], b: [0.46, 0.20, 0.22], c: [1, 1, 1], d: [0.00, 0.03, 0.05], main: [0.92, 0.16, 0.22], hot: [1.0, 0.86, 0.86] },
  ];

  // ------------------------------------------------------------------------------- the same fold maths, in JS (steer)
  const tri = (x, h) => h - Math.abs((((x + h) % (4 * h)) + 4 * h) % (4 * h) - 2 * h);
  function deBox(x, y, z, s, T) {
    x = tri(x, T); y = tri(y, T); z = tri(z, T);
    const as = Math.abs(s), mr2 = 0.25, x0 = x, y0 = y, z0 = z; let w = 1;
    for (let i = 0; i < 7; i++) {
      x = clamp(x, -1, 1) * 2 - x; y = clamp(y, -1, 1) * 2 - y; z = clamp(z, -1, 1) * 2 - z;
      const r2 = x * x + y * y + z * z, k = clamp(Math.max(mr2 / r2, mr2), 0, 1) / mr2;
      x = x * k * s + x0; y = y * k * s + y0; z = z * k * s + z0; w = w * k * as + 1;
    }
    return (Math.hypot(x, y, z) - Math.abs(s - 1)) / w - Math.pow(as, -6);
  }
  function deMenger(x, y, z, S, b) {
    x = tri(x, 1); y = tri(y, 1); z = tri(z, 1);
    let sc = 1; const cb = Math.cos(b), sb = Math.sin(b);
    for (let i = 0; i < 5; i++) {
      x = Math.abs(x); y = Math.abs(y); z = Math.abs(z); let t;
      if (x < y) { t = x; x = y; y = t; } if (x < z) { t = x; x = z; z = t; } if (y < z) { t = y; y = z; z = t; }
      x = x * S - (S - 1); y = y * S - (S - 1); z = z * S - (S - 1); if (z < -0.5 * (S - 1)) z += S - 1;
      t = cb * x - sb * y; y = sb * x + cb * y; x = t; sc *= S;
    }
    const dx = Math.abs(x) - 1, dy = Math.abs(y) - 1, dz = Math.abs(z) - 1;
    return (Math.min(Math.max(dx, dy, dz), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0))) / sc;
  }
  function deKlein(x, y, z, s) {
    let sc = 1; const fr = (v) => v - Math.floor(v);
    for (let i = 0; i < 7; i++) {
      x = -1 + 2 * fr(0.5 * x + 0.5); y = -1 + 2 * fr(0.5 * y + 0.5); z = -1 + 2 * fr(0.5 * z + 0.5);
      const k = s / Math.max(1e-6, x * x + y * y + z * z); x *= k; y *= k; z *= k; sc *= k;
    }
    return 0.25 * Math.abs(y) / sc;
  }
  /** the fractal's distance at a point given relative to the camera's z (world units): no bore, no ripple */
  function field(S, px, py, pz) {
    const rr = Math.hypot(px, py), seg = TAU / S.wedge;
    let an = Math.atan2(py, px) + S.twist * pz + S.rollAcc;
    an = Math.abs((((an + 0.5 * seg) % seg) + seg) % seg - 0.5 * seg) + S.foldRot;
    const qx = rr * Math.cos(an) - S.offX, qy = rr * Math.sin(an) - S.offY, fs = S.fs;
    const fx = qx * fs, fy = qy * fs, fz = pz * fs + S.zPhase;
    const d = S.species === 0 ? deBox(fx, fy, fz, S.shapeA, S.shapeB) : S.species === 1 ? deMenger(fx, fy, fz, S.shapeA, S.shapeB) : deKlein(fx, fy, fz, S.shapeA);
    return d / fs;
  }

  // ------------------------------------------------------------------------------------------------------- shaders
  const GLSL_A = `
precision highp float;
varying vec2 vUV;
uniform vec2 uRes;
uniform vec3 uCam, uCR, uCU, uCF;
uniform vec4 uLens;   // tan(half the vertical view), width / height, near, far
uniform vec4 uSpec;   // species, shape A, shape B, fractal units per world unit
uniform vec4 uFold;   // offset x, y, the fold's turn, twist per unit of depth
uniform vec4 uSym;    // wedges, the roll so far, the z phase (fractal units), the bore's radius
uniform vec3 uKF, uKA; // the three newest kicks: how far out their ripple is, how strong
uniform vec4 uAud;    // bass, mids, highs, kick
uniform vec4 uLook;   // veins, fog, core, haze
uniform vec4 uFx;     // inside-out (0 / 1), steps, time, vein sharpness
uniform vec4 uEye;    // the eye's radius, its soft edge, the portal, the whole world's light
uniform vec3 uPalA, uPalB, uPalC, uPalD, uMain, uHot;
uniform vec4 uMul;    // the look's four faders (the tools): veins, haze, reflections, lamp
float gShock, gLine;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smax(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) + k * h * (1.0 - h); }
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 pal(float t) { return max(uPalA + uPalB * cos(6.28318 * (uPalC * t + uPalD)), 0.0); }

float deBox(vec3 p, out vec4 tr) {
  float T = uSpec.z;                       // the boxes stand 2 T apart, mirrored: naves between their faces
  p = T - abs(mod(p + T, 4.0 * T) - 2.0 * T);
  float s = uSpec.y, as = abs(s);
  vec4 z = vec4(p, 1.0), z0 = z, sc = vec4(s, s, s, as) * 4.0;
  tr = vec4(1e3);
  for (int i = 0; i < 7; i++) {
    z.xyz = clamp(z.xyz, -1.0, 1.0) * 2.0 - z.xyz;
    float r2 = dot(z.xyz, z.xyz);
    tr = min(tr, vec4(abs(z.xyz), r2));
    z *= clamp(max(0.25 / r2, 0.25), 0.0, 1.0);
    z = z * sc + z0;
  }
  return (length(z.xyz) - abs(s - 1.0)) / z.w - pow(as, -6.0);
}
float deMenger(vec3 p, out vec4 tr) {
  p = 1.0 - abs(mod(p + 1.0, 4.0) - 2.0);
  float S = uSpec.y, sc = 1.0; mat2 rm = rot(uSpec.z);
  tr = vec4(1e3);
  for (int i = 0; i < 5; i++) {
    p = abs(p);
    if (p.x < p.y) p.xy = p.yx; if (p.x < p.z) p.xz = p.zx; if (p.y < p.z) p.yz = p.zy;
    p = p * S - (S - 1.0); if (p.z < -0.5 * (S - 1.0)) p.z += S - 1.0;
    p.xy = rm * p.xy; sc *= S;
    tr = min(tr, vec4(abs(p) * 0.35, dot(p, p) * 0.12));
  }
  vec3 d = abs(p) - 1.0;
  return (min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0))) / sc;
}
float deKlein(vec3 p, out vec4 tr) {
  float sc = 1.0; tr = vec4(1e3);
  for (int i = 0; i < 7; i++) {
    p = -1.0 + 2.0 * fract(0.5 * p + 0.5);
    float r2 = max(dot(p, p), 1e-6);
    tr = min(tr, vec4(abs(p), r2));
    float k = uSpec.y / r2; p *= k; sc *= k;
  }
  return 0.25 * abs(p.y) / sc;
}
float map(vec3 p, out vec4 tr) {
  float inv = 1.0;
  if (uFx.x > 0.5) {                         // the drop's one frame: space turned inside out round a point ahead
    vec3 c = uCam + uCF * (0.55 + 1.9 * (uFx.x - 1.0)), v = p - c; float r2 = max(dot(v, v), 0.02);
    inv = r2 / 0.81; p = c + v * (0.81 / r2);
  }
  float rr = length(p.xy);
  float seg = 6.28318 / uSym.x;
  float an = atan(p.y, p.x) + uFold.w * p.z + uSym.y;
  an = abs(mod(an + 0.5 * seg, seg) - 0.5 * seg) + uFold.z;
  float gd = length(p - uCam);
  vec3 g = (gd - uKF) * 2.2;
  gShock = dot(uKA, exp(-g * g));            // the kick's ripple: a wide soft push of the fold offset ...
  gLine = dot(uKA, exp(-g * g * 60.0)) * smoothstep(0.45, 1.6, gd);      // ... and a thin line of light on its crest (not on the walls beside the camera: there it would fill the picture)
  vec2 q = rr * vec2(cos(an), sin(an)) - uFold.xy * (1.0 + 0.07 * gShock);
  vec3 f = vec3(q, p.z) * uSpec.w; f.z += uSym.z;
  float d;
  if (uSpec.x < 0.5) d = deBox(f, tr); else if (uSpec.x < 1.5) d = deMenger(f, tr); else d = deKlein(f, tr);
  d = smax(d / uSpec.w, uSym.w - rr, 0.07);
  // the tracery: chrome hoops round the nave, a pointed arch in every wedge between them, a roundel over each point
  float R = uSym.w * 0.90, dr = rr - R;
  if (gd < 3.4 && (abs(dr) - 0.014) * 0.8 < d) {
  float per = (uSpec.x < 0.5 ? 10.4 : (uSpec.x < 1.5 ? 4.0 : 2.0)) / uSpec.w, P = per / floor(per / 0.5 + 0.5);
  float zl = abs(mod(p.z + uSym.z / uSpec.w, P) - 0.5 * P);
  float ua = (an - uFold.z) * R, um = 0.5 * seg * R, apex = um * 1.483;
  float rib = length(vec2(zl, dr)) - 0.0050;
  rib = min(rib, length(vec2(length(vec2(ua + 0.6 * um, zl)) - 1.6 * um, dr)) - 0.0040);
  rib = min(rib, length(vec2(length(vec2(ua + 0.25 * um, zl)) - 0.95 * um, dr)) - 0.0026);
  rib = min(rib, length(vec2(abs(length(vec2(ua, zl - apex - 0.045)) - 0.030), dr)) - 0.0024);
  rib = min(rib, length(vec2(ua - um, dr)) - 0.0030);                    // a spoke down every wedge's edge
  rib *= 0.8;
  if (rib < d) { d = rib; tr = vec4(-1.0, 0.0, 0.0, 1.0); }
  }
  return d * min(inv, 2.0);
}
// the studio the chrome reflects: black, a cool white strip overhead, crimson softboxes left and below, the core ahead
vec3 envmap(vec3 d) {
  vec3 c = vec3(0.010, 0.010, 0.014);
  c += vec3(0.90, 0.93, 1.00) * 1.5 * smoothstep(0.50, 0.92, d.y);
  c += uMain * 2.4 * smoothstep(0.55, 0.92, -d.x) * smoothstep(-0.7, 0.3, d.y);
  c += (uMain * 0.8 + 0.22) * smoothstep(0.70, 0.96, d.x);
  c += uMain * 0.45 * smoothstep(0.55, 0.95, -d.y);
  c += vec3(0.55) * smoothstep(0.05, 0.0, abs(d.y + 0.12));
  c += (uMain * 1.2 + uHot * 0.4) * pow(max(d.z, 0.0), 60.0) * uLook.z;
  return c;
}
void main() {
  vec2 uv = vUV * 2.0 - 1.0, c = vec2(uv.x * uLens.y, uv.y);
  vec3 rd = normalize(uCF + (c.x * uCR + c.y * uCU) * uLens.x);
  float er = length(c), em = length(vec2(c.x / 0.37, (c.y - 0.03) / 0.46)) / uEye.x, eye = smoothstep(1.0, 1.0 + uEye.y, em);   // the Mask's oval (85% wide, y 0.19 to 0.78), a little inside its edge: nothing is marched behind it
  float cf = max(dot(rd, uCF), 0.0);
  vec3 bg = uMain * pow(cf, 30.0) * uLook.z * 0.30 + (uHot * 0.4 + uMain) * pow(cf, 900.0) * uLook.z * 0.6;
  float px = uLens.x * 2.0 / uRes.y, far = uLens.w;
  float t = uLens.z * (0.7 + 0.6 * ign(gl_FragCoord.xy)), steps = 0.0, glow = 0.0, shockSeen = 0.0, d = 1.0, cap = 1.0;
  vec4 tr = vec4(1.0);
  if (eye > 0.002) {
    // fewer steps toward the middle (long rays down the nave, mostly behind the Mask), all of them at the frame's edge
    cap = uFx.y * (0.62 + 0.38 * clamp((em - 1.0) * 1.2, 0.0, 1.0));
    for (int i = 0; i < /*N*/64/*N*/; i++) {
      if (float(i) >= cap) break;
      d = map(uCam + rd * t, tr);
      glow += exp(-d * 16.0) * 0.02;
      shockSeen = gLine;
      if (d < px * t * 1.25) break;
      t += d * 0.90; steps += 1.0;
      if (t > far) break;
    }
  } else t = far + 1.0;
  vec3 col = bg;
  if (t < far) {
    vec3 p = uCam + rd * t; vec4 t2;
    vec2 e = vec2(1.0, -1.0) * max(px * t * 0.8, 0.0007);
    vec3 n = vec3(0.0);
    for (int i = 0; i < 4; i++) { vec3 k = i == 0 ? e.xyy : (i == 1 ? e.yyx : (i == 2 ? e.yxy : e.xxx)); n += k * map(p + k, t2); }
    n = normalize(n);
    float ao = 1.0 - steps / cap; ao = ao * ao * (0.35 + 0.65 * smoothstep(0.0, 0.5, sqrt(tr.w)));
    float ndv = max(dot(n, -rd), 0.0), fre = pow(1.0 - ndv, 3.0);
    vec3 r = reflect(rd, n);
    vec3 s = envmap(vec3(dot(r, uCR), dot(r, uCU), dot(r, uCF))) * (0.32 + 0.68 * fre) * uMul.z;     // black chrome
    s += vec3(0.80, 0.84, 0.92) * pow(ndv, 48.0) * 1.3 / (1.0 + t * t * 0.7) * uMul.w;                // the camera's own lamp
    s += vec3(0.075, 0.072, 0.075) * ndv / (1.0 + t);
    float tw = dot(n, uCF) * 0.5 + 0.5;
    s += uMain * tw * tw * tw * uLook.z * 0.10;                                                    // the core's light down the nave
    // the veins: the fold planes glow, coloured by how far in the orbit came
    float m = sqrt(tr.w);
    float mk = m * uFx.w, fw = fwidth(mk);                                                // etched contour lines of the orbit trap, a pixel or two wide wherever they run
    float line = (1.0 - smoothstep(0.0, min(fw * 1.3, 0.05) + 0.004, abs(fract(mk + 0.5) - 0.5))) * smoothstep(0.22, 0.05, fw);
    float isRib = step(tr.x, -0.5);
    // the filigree: quatrefoils and rings drawn in the fold's own coordinates, so they repeat at every scale the fractal does
    vec3 tq = tr.xyz * uFx.w * 1.7; float fq = fwidth(tq.x) + fwidth(tq.y) + fwidth(tq.z);
    vec2 cq = fract(tq.xy + tq.z * 0.5) - 0.5;
    float fd = min(abs(length(cq) - 0.40), abs(length(abs(cq) - 0.20) - 0.17));
    fd = min(fd, abs(fract(tq.z * 2.0) - 0.5) * 0.5);
    float fil = (1.0 - smoothstep(0.0, min(fq, 0.06) + 0.006, fd)) * smoothstep(0.30, 0.06, fq) * (1.0 - isRib);
    line *= 1.0 - isRib;
    s *= 1.0 - 0.45 * fil;                                                                    // engraved ...
    s = mix(s, s * 0.45 + vec3(0.95, 0.93, 0.90) * (pow(ndv, 10.0) * 0.30 + pow(fre, 2.0) * 0.22), isRib);   // the ribs: darker metal, a hard white glint       // the ribs: brighter chrome
    vec3 em = (pal(m * 0.55 + 0.12) * 0.5 + uMain * 0.7 + uHot * 0.25) * (line + 0.55 * fil) + uMain * fre * 0.12 * isRib;
    s += em * uLook.x * (0.55 + 0.45 * ao) * uMul.x;
    s += (uHot * 0.35 + uMain * 1.2) * shockSeen * 0.7;                                              // the kick's ripple, as light
    float sp = step(0.9975, hash3(floor(p * 55.0) + floor(uFx.z * 12.0)));
    s += vec3(1.0, 0.90, 0.88) * sp * uAud.z * (0.2 + 2.4 * fre) * 6.0;                       // sparks on the edges (highs)
    s *= ao;
    col = mix(bg + uMain * 0.012, s, exp(-t * uLook.y));
  }
  col += uMain * glow * uLook.w * 0.016 * uMul.y;
  col = mix(bg, col, eye) * uEye.w;
  gl_FragColor = vec4(max(col, 0.0), min(t, far));
}`;

  const GLSL_B = `
precision highp float;
varying vec2 vUV;
uniform sampler2D tSrc;
uniform vec4 uDir;    // the step in the source (uv), the floor that is taken off
uniform vec4 uSubS;   // the used part of the source, its last safe uv
void main() {
  vec3 s = vec3(0.0); float ws = 0.0;
  for (int i = -4; i <= 4; i++) {
    float w = exp(-float(i * i) / 7.0);
    vec2 u = min(clamp(vUV + uDir.xy * float(i), 0.0, 1.0) * uSubS.xy, uSubS.zw);
    s += max(min(texture2D(tSrc, u).rgb, vec3(6.0)) - uDir.z, 0.0) * w; ws += w;
  }
  gl_FragColor = vec4(s / ws, 1.0);
}`;

  const GLSL_C_VS = `
precision highp float;
attribute vec3 position;
varying vec2 vUV;
void main() { vUV = position.xy + 0.5; gl_Position = vec4(position.xy * 2.0, 1.0, 1.0); }`;

  const GLSL_C = `
precision highp float;
varying vec2 vUV;
uniform sampler2D tA, tB, tName;
uniform vec4 uSub;     // the used part of A (xy), its last safe uv (zw)
uniform vec4 uTexel;   // one texel of A (xy), the used part of B (zw)
uniform vec4 uLens;    // tan(half the vertical view), width / height, far, time
uniform vec4 uPost;    // zoom kick, colour split, flash, negative
uniform vec4 uPost2;   // glow, sharpen, linear out (a host HDR pipeline tone-maps), time stopped
uniform vec4 uWheel;   // how much, the zoom's phase, the spin, rings per e-fold
uniform vec4 uWheel2;  // spiral arms, the new ring's flash, featured (0 = only in the far part, 1 = the picture), its own light
uniform vec4 uBandA, uBandB;
uniform vec4 uName;    // how much, the orbit's phase, the ring's radius (tangent), the ring's distance
uniform vec4 uName2;   // u per turn, the letters' height (tangent), repeats, -
uniform vec4 uPortal;  // the mouth, the core, the eye's radius, -
uniform vec3 uMain, uHot;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float band(float i) { return i < 4.0 ? (i < 1.0 ? uBandA.x : i < 2.0 ? uBandA.y : i < 3.0 ? uBandA.z : uBandA.w) : (i < 5.0 ? uBandB.x : i < 6.0 ? uBandB.y : i < 7.0 ? uBandB.z : uBandB.w); }
vec4 smp(vec2 u) { return texture2D(tA, min(clamp(u, 0.0, 1.0) * uSub.xy, uSub.zw)); }
// the hypnotic wheel: a rose window of chrome rings on a log spiral that never stops zooming; one ring = one band
vec4 wheel(vec2 c) {
  float r = length(c) + 1e-4, th = atan(c.y, c.x);
  float u = log(r) * uWheel.w - uWheel.y + th / 6.28318 * uWheel2.x;
  float id = floor(u), f = fract(u), b = band(mod(id, 8.0));
  float wd = 0.27 + 0.16 * b, x = (f - 0.5) / wd, body = smoothstep(1.0, 0.86, abs(x));
  float n = 6.0 * exp2(mod(id, 3.0));
  float sp = th + uWheel.z * (mod(id, 2.0) < 0.5 ? 1.0 : -1.0) * (0.4 + 0.8 * hash1(id));
  float cell = fract(sp * n / 6.28318) - 0.5;
  float hole = length(vec2(cell * (6.28318 / n) / (wd / uWheel.w) * 0.92, x));
  float glass = smoothstep(0.66, 0.60, hole), lead = smoothstep(0.60, 0.66, hole) * smoothstep(0.80, 0.70, hole);
  float xs = x + 0.10 * sin(sp * 3.0 + id * 1.7);
  vec3 chrome = vec3(0.016, 0.016, 0.020)
    + vec3(0.92, 0.95, 1.0) * (smoothstep(0.10, 0.0, abs(xs + 0.50)) * 1.4 + smoothstep(0.03, 0.0, abs(xs - 0.05)) * 0.35)
    + uMain * smoothstep(0.30, 0.0, abs(xs - 0.45)) * 0.9;
  chrome *= 1.0 - 0.75 * smoothstep(0.80, 1.0, abs(x));
  chrome += (uHot * 0.5 + uMain) * lead * 0.9;
  vec3 pane = (uMain * (0.05 + 1.5 * b * b) + uHot * pow(b, 4.0) * 0.6) * (0.35 + 0.65 * smoothstep(0.66, 0.1, hole));
  vec3 col = mix(chrome, pane, glass);
  float al = body * mix(1.0, 0.55 + 0.45 * b, glass);
  float first = step(-0.5, id) * step(id, 0.5);
  col += (uHot + uMain) * uWheel2.y * body * first * 2.0;
  al *= smoothstep(0.012, 0.05, r);
  return vec4(col * uWheel2.w, al);
}
void main() {
  vec2 cuv = vUV - 0.5;
  vec2 c = vec2(cuv.x * 2.0 * uLens.y, cuv.y * 2.0);
  float r = length(c);
  float z = 1.0 - uPost.x * (0.35 + 0.65 * smoothstep(0.0, 1.1, r));
  vec2 uv = 0.5 + cuv * z;
  vec4 a = smp(uv);
  vec3 nb = smp(uv + vec2(uTexel.x, 0.0)).rgb + smp(uv - vec2(uTexel.x, 0.0)).rgb + smp(uv + vec2(0.0, uTexel.y)).rgb + smp(uv - vec2(0.0, uTexel.y)).rgb;
  vec3 col = max(a.rgb + (a.rgb - nb * 0.25) * uPost2.y, 0.0);
  if (uPost.y > 0.002) {
    vec2 o = cuv * z * uPost.y * (0.4 + r);
    col.r = smp(uv + o).r; col.b = smp(uv - o).b;
    col.g = mix(col.g, 0.5 * (col.g + smp(uv + o * 0.5).g), 0.5);
  }
  col += texture2D(tB, min(clamp(uv, 0.0, 1.0) * uTexel.zw, uTexel.zw - 0.004)).rgb * uPost2.x;
  col.g = min(col.g, col.r); col.b = min(col.b, col.g);      // the brand lock: warm or neutral only (R >= G >= B), so a split fringe can never read green, blue or purple
  float depth = a.a;
  // the wheel
  if (uWheel.x > 0.004) {
    vec4 w = wheel(c);
    float gate = mix(smoothstep(uLens.z * 0.45, uLens.z * 0.85, depth), 1.0, uWheel2.z);
    col = mix(col, w.rgb, clamp(w.a * uWheel.x * gate, 0.0, 1.0));
  }
  // the portal (his open mouth) and the core: light out of the eye, rays past the Mask's edge
  float th = atan(c.y, c.x);
  float rays = 0.55 + 0.45 * sin(th * 9.0 + uLens.w * 0.7) * sin(th * 23.0 - uLens.w * 1.3);
  float pr = uPortal.z;
  float halo = exp(-r * r / (pr * pr * 0.8)) + 0.22 * rays * exp(-r / (pr * 1.2));
  float rim = smoothstep(0.035, 0.0, abs(r - pr)) * (0.7 + 0.3 * rays);
  col += (uMain * (0.5 * halo + 0.5 * pow(halo, 3.0) + 1.3 * rim) + uHot * 0.5 * rim) * uPortal.x;
  // the iris: fibres of light round the dark eye, long enough to show past the Mask's edge
  float re = length(vec2(c.x / 0.37, (c.y - 0.03) / 0.46)) * 0.41, ir = mix(0.215, 0.455, uName2.w) + 0.03 * uPortal.x, fib = pow(abs(sin(th * 36.0 + 0.6 * sin(th * 7.0))), 5.0) * 0.75 + pow(abs(sin(th * 91.0)), 9.0) * 0.5;
  float io = max(re - ir, 0.0), ii = max(ir - re, 0.0);
  float iris = exp(-io / 0.13) * (0.03 + fib * fib) * 0.55 * exp(-ii / 0.012) + 0.55 * exp(-(re - ir) * (re - ir) / 0.00005);
  col += (uMain * 1.5 + uHot * 0.6 * exp(-io / 0.05)) * iris * (0.22 + 0.40 * uPortal.y + 0.7 * uPortal.w);
  // the gifter's name: a ring of type standing in the nave, hidden where the fractal is nearer
  if (uName.x > 0.004) {
    float tr = r * uLens.x, v = (tr - uName.z) / uName2.y;
    if (v > -0.35 && v < 1.35) {
      float ang = atan(c.x, c.y) / 6.28318 + 0.5;
      float u = fract(ang * uName2.z - uName.y) * uName2.x;
      float vis = smoothstep(-0.25, 0.05, depth - uName.w * sqrt(1.0 + tr * tr));
      float sharp = (u < 1.0 && v > 0.0 && v < 1.0) ? texture2D(tName, vec2(u, 0.5 + 0.5 * (1.0 - v))).r : 0.0;
      float soft = u < 1.0 ? texture2D(tName, vec2(u, 0.5 * (1.0 - clamp((v + 0.35) / 1.7, 0.0, 1.0)))).r : 0.0;
      col += (uHot * 2.6 * sharp + uMain * 1.6 * soft) * uName.x * (0.25 + 0.75 * vis);
    }
  }
  col = mix(col, vec3(dot(col, vec3(0.3, 0.6, 0.1))) * vec3(0.92, 0.97, 1.08), uPost2.w * 0.65);    // time stopped: the colour drains
  // the flash: a crimson-hot ring that swells out of the core and falls back (never a white fill: the Mask stands there)
  float fr = uPost.z * 1.5, fring = exp(-(r - fr) * (r - fr) / 0.008) + 0.35 * exp(-(r - fr) * (r - fr) / 0.06);
  // lookfix: the flash GAINS the structure that is already lit (blacks stay black) instead of mixing the frame toward a flat crimson
  col *= 1.0 + 0.85 * uPost.z * smoothstep(fr, fr - 0.6, r);
  col += (uMain * 1.5 + uHot * 0.9) * fring * uPost.z;
  col *= 1.0 - 0.30 * smoothstep(0.75, 1.25, r);
  if (uPost2.z < 0.5) {
    // tone map: mostly on the brightest channel, so a bright crimson stays crimson (per channel it would go pink)
    float mx = max(col.r, max(col.g, col.b)) + 1e-4;
    vec4 x = vec4(col, mx);
    x = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    col = mix(x.rgb, col * (x.a / mx), 0.72);
    // lookfix: the inside-out frame keeps its blacks: the negative only shows where the picture was lit, never a flat pink field
    float lum0 = max(col.r, max(col.g, col.b));
    col = mix(col, pow(max(1.0 - sqrt(col), 0.0), vec3(2.2)) * (uMain * 1.1 + 0.10) * smoothstep(0.02, 0.35, lum0), uPost.w * 0.8);
    col = pow(col, vec3(0.4545));
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.6);      // lookfix: an S curve, deep blacks and hot highlights
    col += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  } else {
    col = mix(col, max(1.0 - col, 0.0) * (uMain * 0.9 + 0.12), uPost.w);
    col *= 1.7;
    float mx = max(col.r, max(col.g, col.b));
    col *= 1.15 / (1.0 + mx * 0.95);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

  // ------------------------------------------------------------------------------------------------------ the world
  let W = null;      // everything of one create(): disposed as one

  function makeState() {
    const sp = SPECIES[0];
    return {
      t: 0, wt: 0, species: 0, act: 0, actAt: 0, palette: 0, shapeA: sp.a0, shapeB: sp.b, fs: sp.fs, zPhase: 1.3, rollAcc: 0,
      wedge: 6, wedgeAt: -9, wedgeLock: -9, offX: sp.off[0], offY: sp.off[1], foldRot: sp.rot, twist: sp.twist, bore: sp.bore,
      camX: 0, camY: 0, vX: 0, vY: 0, yaw: 0, pitch: 0, roll: 0, rollTo: 0, rollBar: -1, aimX: 0, aimY: 0, clear: 0,
      speed: 0.4, bass: 0.3, mids: 0.3, highs: 0.2, energy: 0.3, kickPrev: 0, kicks: [{ at: -99, s: 0 }, { at: -99, s: 0 }, { at: -99, s: 0 }], kickN: 0,
      dropAt: -99, swapDone: true, nextSpecies: 1, softAt: -99, softDone: true, softTo: 1, softPal: -1,
      seedAt: -99, seedUntil: -99, seedFrom: 0, seedPal: 0, seedN: 0, name: '', nameK: 0, nameAt: -99, orbit: 0,
      wheelZoom: 0, wheelSpin: 0, wheelVel: 0.25, rings: 2.2, ringsTo: 2.2, ringFlash: 0, wheelMix: 0.2, wheelFeat: 0,
      mouth: 0, blinkPrev: 0, blinkAt: -99, symN: 0, freeze: 0, handK: 0, handX: 0, handY: 0, handS: 0, phase: 'intro', dim: 1, core: 0.5,
      scale: 0.5, gpuMs: 0, frameMs: 16.7, scaleAt: 0, lastNow: 0, palK: [0, 0, 0, 0],
    };
  }

  function drawName(tex, text) {
    const ctx = tex.getContext(), w = tex.getSize().width, h = tex.getSize().height, row = h / 2;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    const s = '✦ ' + String(text).toUpperCase().slice(0, 22) + ' ';
    let px = Math.round(row * 0.80); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const font = (p) => '700 ' + p + 'px "Chakra Petch", "Oxanium", "Segoe UI", Arial, sans-serif';
    ctx.font = font(px); let tw = ctx.measureText(s).width;
    if (tw > w - 16) { px = Math.floor(px * (w - 16) / tw); ctx.font = font(px); tw = ctx.measureText(s).width; }
    ctx.save(); if (window.VTMaskPage?.flipped?.()) { ctx.translate(tw + 16, 0); ctx.scale(-1, 1); }      // a mirrored Mask: the name is turned back
    ctx.fillStyle = '#fff'; ctx.fillText(s, 8, row * 1.5 + 2);                    // the lower row: the letters
    ctx.save(); ctx.filter = 'blur(' + Math.round(row * 0.10) + 'px)'; ctx.fillText(s, 8, row * 0.5); ctx.restore(); ctx.restore();   // the upper row: their glow
    tex.update(false);
    return { used: (tw + 16) / w, aspect: (tw + 16) / row };
  }

  async function create(ctx) {
    if (W) dispose();
    const B = ctx.BABYLON, engine = ctx.engine, scene = ctx.scene, camera = ctx.camera, med = ctx.quality === 'med';
    const caps = engine.getCaps();
    const half = !!(caps.textureHalfFloatRender && caps.textureHalfFloatLinearFiltering);
    const type = half ? B.Constants.TEXTURETYPE_HALF_FLOAT : B.Constants.TEXTURETYPE_UNSIGNED_BYTE;
    const w = { B, engine, scene, camera, med, S: makeState(), tier: med ? 0.36 : 0.5, steps: med ? 44 : 60, obs: [], rts: [], half };
    w.S.scale = w.tier;
    const er = w.er = new B.EffectRenderer(engine);
    const wrap = (name, frag, uniforms, samplers) => new B.EffectWrapper({ engine, name, fragmentShader: frag, uniformNames: uniforms, samplerNames: samplers, useShaderStore: false });
    w.fxA = wrap('fractal3dMarch', engine.webGLVersion > 1 ? GLSL_A.replace('/*N*/64/*N*/', 'int(cap) + 1') : GLSL_A, ['uRes', 'uCam', 'uCR', 'uCU', 'uCF', 'uLens', 'uSpec', 'uFold', 'uSym', 'uKF', 'uKA', 'uAud', 'uLook', 'uFx', 'uEye', 'uPalA', 'uPalB', 'uPalC', 'uPalD', 'uMain', 'uHot', 'uMul'], []);
    w.fxB = wrap('fractal3dGlow', GLSL_B, ['uDir', 'uSubS'], ['tSrc']);
    const rt = (rw, rh, ty) => {
      const r = engine.createRenderTargetTexture({ width: rw, height: rh }, { generateMipMaps: false, type: ty, format: B.Constants.TEXTUREFORMAT_RGBA, samplingMode: B.Constants.TEXTURE_BILINEAR_SAMPLINGMODE, generateDepthBuffer: false, generateStencilBuffer: false });
      const t = new B.BaseTexture(scene, r.texture); t.wrapU = t.wrapV = B.Constants.TEXTURE_CLAMP_ADDRESSMODE;
      w.rts.push(r, t); return { r, t, w: rw, h: rh };
    };
    function sizeTargets() {
      for (const x of w.rts) x.dispose(); w.rts.length = 0;
      const rw = engine.getRenderWidth(), rh = engine.getRenderHeight();
      w.outW = rw; w.outH = rh;
      w.A = rt(Math.max(8, Math.ceil(rw * w.tier)), Math.max(8, Math.ceil(rh * w.tier)), type);
      w.B1 = rt(Math.max(4, Math.ceil(rw / 8)), Math.max(4, Math.ceil(rh / 8)), type);
      w.B2 = rt(w.B1.w, w.B1.h, type);
      if (w.mat) { w.mat.setTexture('tA', w.A.t); w.mat.setTexture('tB', w.B2.t); }
    }
    w.sizeTargets = sizeTargets; sizeTargets();
    // the gifter's name: a canvas the shader reads (two rows: the letters, their glow)
    w.nameTex = new B.DynamicTexture('fractal3d-name', { width: 1024, height: 192 }, scene, false, B.Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
    w.nameTex.wrapU = w.nameTex.wrapV = B.Constants.TEXTURE_CLAMP_ADDRESSMODE;
    w.nameInfo = drawName(w.nameTex, ' ');
    try {      // the page's own type (vendor/fonts), when the page has not loaded it yet
      if (typeof FontFace !== 'undefined' && SELF && !document.fonts.check('700 20px "Chakra Petch"')) {
        const f = new FontFace('Chakra Petch', 'url(' + new URL('../../../vendor/fonts/ChakraPetch-Bold.woff2', SELF).href + ')', { weight: '700' });
        f.load().then((ff) => { document.fonts.add(ff); if (W === w && w.S.name) w.nameInfo = drawName(w.nameTex, w.S.name); }, () => {});
      }
    } catch (e) { /* the system's type */ }
    // pass C: a plane at the far end of the scene's picture
    B.Effect.ShadersStore.fractal3dCompVertexShader = GLSL_C_VS; B.Effect.ShadersStore.fractal3dCompFragmentShader = GLSL_C;
    const mat = w.mat = new B.ShaderMaterial('fractal3d-comp', scene, { vertex: 'fractal3dComp', fragment: 'fractal3dComp' }, {
      attributes: ['position'], samplers: ['tA', 'tB', 'tName'],
      uniforms: ['uSub', 'uTexel', 'uLens', 'uPost', 'uPost2', 'uWheel', 'uWheel2', 'uBandA', 'uBandB', 'uName', 'uName2', 'uPortal', 'uMain', 'uHot'],
    });
    mat.backFaceCulling = false; mat.disableDepthWrite = true;
    mat.setTexture('tA', w.A.t); mat.setTexture('tB', w.B2.t); mat.setTexture('tName', w.nameTex);
    const plane = w.plane = B.MeshBuilder.CreatePlane('fractal3d-plane', { size: 1 }, scene);
    plane.material = mat; plane.alwaysSelectAsActiveMesh = true; plane.isPickable = false; plane.renderingGroupId = 0; plane.doNotSyncBoundingInfo = true;
    // GPU time, when the browser tells (the auto-scaler's first choice)
    try { w.ins = new B.EngineInstrumentation(engine); w.ins.captureGPUFrameTime = true; } catch (e) { w.ins = null; }
    w.obs.push(scene.onBeforeRenderObservable.add(() => { if (W === w) draw(w); }));
    W = w;
    setUniforms(w, { kick: 0, bass: 0.3, mids: 0.3, highs: 0.2, energy: 0.3 });
    // pre-warm: every program is compiled and has drawn once before create() returns (one program does all three species)
    const ready = (fx) => new Promise((res) => { const e = fx.effect; if (e.isReady()) res(); else { e.onCompileObservable.addOnce(() => res()); e.onErrorObservable.addOnce(() => res()); } });
    await Promise.all([ready(w.fxA), ready(w.fxB)]);
    try { await mat.forceCompilationAsync(plane); } catch (e) { /* the first frame compiles it */ }
    for (let s = 0; s < 3; s++) { w.S.species = s; applySpecies(w.S, s, 1); setUniforms(w, { kick: 0, bass: 0.3, mids: 0.3, highs: 0.2, energy: 0.3 }); draw(w); }
    w.S = Object.assign(makeState(), { scale: w.tier });
    return w;
  }

  function applySpecies(S, s, k) {
    const sp = SPECIES[s];
    S.species = s; S.fs = sp.fs; S.shapeB = sp.b; S.zPhase = (S.zPhase % sp.period + sp.period) % sp.period;
    if (k >= 1) { S.offX = sp.off[0]; S.offY = sp.off[1]; S.foldRot = sp.rot; S.twist = sp.twist; S.bore = sp.bore; S.shapeA = mix(sp.a0, sp.a1, S.bass); }
  }

  // -------------------------------------------------------------------------------------------------------- update
  function update(dt, a) {
    const w = W; if (!w) return;
    const S = w.S; a = a || {};
    dt = clamp(num(dt, 1 / 60), 0, 0.1);
    const t = num(a.t, S.t + dt); S.t = t;
    const kick = clamp(num(a.kick, 0), 0, 1), bass = clamp(num(a.bass, 0.3), 0, 1), mids = clamp(num(a.mids, 0.3), 0, 1), highs = clamp(num(a.highs, 0.2), 0, 1), energy = clamp(num(a.energy, 0.3), 0, 1);
    const bpm = clamp(num(a.bpm, 120), 60, 200), beat = 60 / bpm, bar = Math.floor(num(a.bar, 0));
    const phase = typeof a.phase === 'string' ? a.phase : (energy > 0.75 ? 'drop' : energy > 0.5 ? 'build' : 'intro');
    S.phase = phase;
    const face = a.face || {}, hands = a.hands || {}, events = Array.isArray(a.events) ? a.events : [];

    // ---- his hands: right x / y = the fold's offset and turn; left open..fist = the scale; a pinch stops time
    let pinch = false, hx = 0, hy = 0, hs = 0, hk = 0, anyR = false, anyL = false;
    const list = Array.isArray(hands.list) ? hands.list : Array.isArray(hands) ? hands : [];
    for (const h of list) {
      if (!h) continue;
      const k = clamp(num(h.k, 1), 0, 1), right = h.side === 1 || h.side === 'right' || h.side === 'R';
      if (h.pose === 'pinch' || h.pinch === true || num(h.pinch, 0) > 0.6) pinch = true;
      if (right && !anyR) { anyR = true; hx = clamp((num(h.x, 0.5) - 0.5) * 2, -1, 1); hy = clamp((0.5 - num(h.y, 0.5)) * 2, -1, 1); hk = Math.max(hk, k); }
      else if (!anyL) { anyL = true; const open = typeof h.open === 'number' ? clamp(h.open, 0, 1) : h.pose === 'open' ? 1 : h.pose === 'fist' ? 0 : 0.5; hs = (open - 0.5) * 2 * k; }
    }
    S.handK = ease(S.handK, anyR ? hk : 0, dt, 0.25); S.handX = ease(S.handX, anyR ? hx : 0, dt, 0.12); S.handY = ease(S.handY, anyR ? hy : 0, dt, 0.12);
    S.handS = ease(S.handS, anyL ? hs : 0, dt, 0.18);
    S.freeze = ease(S.freeze, pinch ? 1 : 0, dt, pinch ? 0.05 : 0.18);
    const wdt = dt * (1 - S.freeze); S.wt += wdt;      // the world's own clock: a pinch holds it

    // ---- the music, eased
    S.bass = ease(S.bass, bass, wdt, bass > S.bass ? 0.05 : 0.22); S.mids = ease(S.mids, mids, dt, 0.3); S.highs = ease(S.highs, highs, dt, 0.06); S.energy = ease(S.energy, energy, dt, 0.5);
    const kickNow = kick > 0.42 && S.kickPrev <= 0.42 && kick > S.kickPrev; S.kickPrev = kick;
    if (kickNow) { S.kicks[S.kickN % 3] = { at: t, s: clamp(0.5 + kick * 0.6, 0, 1) }; S.kickN++; }

    // ---- the chat
    for (const ev of events) {
      if (!ev || typeof ev.type !== 'string') continue;
      if (ev.type === 'gift') seedBomb(S, t, ev.name);
      else if (ev.type === 'cmd' && (ev.cmd === 'spin' || ev.cmd === 'wheel')) { S.ringsTo = Math.min(S.ringsTo + 0.55, 6.0); S.ringFlash = 1; S.wheelVel += 2.2; }
    }
    if (S.seedUntil > 0 && t > S.seedUntil && S.softDone && t - S.dropAt > 2) { S.seedUntil = -99; softSwap(S, t, S.seedFrom, 0); }
    if (W.nameDirty) { W.nameDirty = false; w.nameInfo = drawName(w.nameTex, S.name); }
    if (a.artistCard) { S.name=''; S.nameK=0; }
    const nameOn = S.name && t - S.nameAt < 30;
    S.nameK = ease(S.nameK, nameOn ? 1 : 0, dt, nameOn ? 0.35 : 1.2); S.orbit += dt * (0.045 + 0.05 * S.energy);

    // ---- the drop: inside out, inhale, 12 wedges, through the core into the next species
    if (a.drop === true && t - S.dropAt > 2.5) { S.dropAt = t; S.swapDone = false; S.nextSpecies = (S.species + 1) % 3; S.wedgeLock = t + beat * 16; }
    const da = t - S.dropAt;
    if (!S.swapDone && da >= 0.80) { S.swapDone = true; applySpecies(S, S.nextSpecies, 1); S.act++; S.actAt = t; S.wedge = 12; if (S.seedUntil > 0) S.seedFrom = S.nextSpecies; }
    // an act never lasts over ~50 s: with no drop, the nave ends in the core anyway (on a bar line)
    if (S.softDone && S.swapDone && t - S.actAt > 48 && phase !== 'silence' && S.seedUntil < 0 && bar !== S.softBar && bar % 4 === 0) softSwap(S, t, (S.species + 1) % 3, -1);
    S.softBar = bar;
    const sa = t - S.softAt;
    if (!S.softDone && sa >= 0.55) { S.softDone = true; applySpecies(S, S.softTo, 1); if (S.softPal >= 0) S.palette = S.softPal; S.act++; S.actAt = t; }

    // ---- mids = wedges (6 / 8 / 12), changed on a kick; a blink = a flash-cut to another symmetry
    const blink = clamp(num(face.blink, 0), 0, 1), blinkNow = blink > 0.6 && S.blinkPrev <= 0.6; S.blinkPrev = blink;
    if (blinkNow && t - S.blinkAt > 0.35) { S.blinkAt = t; S.symN++; S.wedge = [5, 10, 7, 9, 3, 14][S.symN % 6]; S.wedgeAt = t; S.wedgeLock = Math.max(S.wedgeLock, t + beat * 8); S.rollAcc += 0.9; }
    if (t > S.wedgeLock && kickNow && t - S.wedgeAt > beat * 3.5) {
      const want = S.mids < 0.40 ? 6 : S.mids < 0.62 ? 8 : 12;
      if (want !== S.wedge) { S.wedge = want; S.wedgeAt = t; }
    }
    if (da >= 0.40 && da < 0.80) S.wedge = 12;

    // ---- the shape: bass breathes the scale, his left hand leans on it, his right hand moves the fold
    const sp = SPECIES[S.species];
    const inhale = da >= 0.07 && da < 0.40 ? sm(0.07, 0.40, da) : 0;
    const breath = clamp(S.bass + 0.5 * S.handS + 0.6 * inhale, 0, 1.25);
    S.shapeA = ease(S.shapeA, mix(sp.a0, sp.a1, breath), wdt, 0.05);
    S.offX = ease(S.offX, sp.off[0] + sp.sway * (0.9 * S.handX * S.handK + 0.25 * Math.sin(S.wt * 0.11)), dt, 0.12);
    S.offY = ease(S.offY, sp.off[1] + sp.sway * 0.5 * Math.sin(S.wt * 0.07 + 1.0), dt, 0.25);
    S.foldRot = ease(S.foldRot, sp.rot + 0.12 * Math.sin(S.wt * 0.05) + 0.85 * S.handY * S.handK, dt, 0.12);
    const build = phase === 'build' ? clamp(num(a.riser, 0.6), 0.3, 1) : 0;
    S.twist = ease(S.twist, sp.twist * (1 + 1.6 * build) * (phase === 'breakdown' ? 0.4 : 1), wdt, 0.8);
    const mouth = clamp(num(face.mouth, 0), 0, 1); S.mouth = ease(S.mouth, mouth, dt, 0.09);
    // the Mask's oval is only left unmarched while the Mask is in front (a.maskVisible, true when the host does not say): eased over about 0.3 s, never a pop
    S.ovalK = ease(num(S.ovalK, 1), (a.maskVisible === false || (W && W.oval === false)) ? 0 : 1, dt, 0.1);
    S.bore = ease(S.bore, sp.bore * (1 + 0.35 * S.mouth + (phase === 'breakdown' ? 0.5 : 0)), dt, 0.2);

    // ---- the dive: energy = speed; the phases; the drop's punch
    let v = sp.speed * (0.30 + 1.55 * S.energy + 0.35 * kick);
    if (phase === 'silence') v *= 0.03; else if (phase === 'breakdown') v *= 0.42; else if (phase === 'intro' || phase === 'outro') v *= 0.6;
    if (da >= 0 && da < 0.40) v = sp.speed * (da < 0.07 ? 0 : -0.5);
    else if (da < 2.4) v += sp.speed * 7.0 * Math.exp(-(da - 0.40) * 2.4);
    if (!S.softDone) v += sp.speed * 5.0 * sm(0, 0.55, sa);
    S.speed = ease(S.speed, v, dt, phase === 'silence' ? 0.07 : 0.22);
    const dz = S.speed * wdt;
    S.zPhase = ((S.zPhase + dz * S.fs) % sp.period + sp.period) % sp.period;
    S.rollAcc = (S.rollAcc + S.twist * dz) % TAU;

    // ---- the camera: it leans to the open side (the field's slope where it is about to be), inside the bore
    const e = 0.04, ah = 0.35;
    const d0 = field(S, S.camX, S.camY, ah);
    const gx = (field(S, S.camX + e, S.camY, ah) - field(S, S.camX - e, S.camY, ah)) / (2 * e), gy = (field(S, S.camX, S.camY + e, ah) - field(S, S.camX, S.camY - e, ah)) / (2 * e);
    const gl = Math.hypot(gx, gy) || 1, push = clamp((0.30 - d0) / 0.30, 0, 1.5), lim = S.bore * 0.45;
    const tx = clamp(gx / gl * push * lim, -lim, lim), ty = clamp(gy / gl * push * lim, -lim, lim);
    S.vX = ease(S.vX, (tx - S.camX) * 2.2, wdt, 0.35); S.vY = ease(S.vY, (ty - S.camY) * 2.2, wdt, 0.35);
    S.camX += S.vX * wdt; S.camY += S.vY * wdt;
    const cr = Math.hypot(S.camX, S.camY); if (cr > lim) { S.camX *= lim / cr; S.camY *= lim / cr; }
    S.clear = d0;
    S.aimX = ease(S.aimX, S.vX * 0.6, dt, 0.5); S.aimY = ease(S.aimY, S.vY * 0.6, dt, 0.5);
    // his head turns the camera; a slow roll; a quarter turn every 4 bars
    S.yaw = ease(S.yaw, clamp(num(face.yaw, 0), -1, 1) * 0.50, dt, 0.16); S.pitch = ease(S.pitch, clamp(num(face.pitch, 0), -1, 1) * 0.28, dt, 0.16);
    if (bar !== S.rollBar) { if (S.rollBar >= 0 && bar % 4 === 0 && phase !== 'silence') S.rollTo += Math.PI / 2; S.rollBar = bar; }
    S.rollTo += wdt * 0.035 * (0.4 + S.energy);
    S.roll = ease(S.roll, S.rollTo, wdt, beat * 0.28);

    // ---- the wheel: a layer always, the picture in a breakdown and the intro
    const feat = phase === 'breakdown' ? 1 : phase === 'intro' || phase === 'outro' ? 0.30 : 0;
    S.wheelFeat = ease(S.wheelFeat, feat, dt, feat > S.wheelFeat ? 0.9 : 0.35);
    S.wheelMix = ease(S.wheelMix, phase === 'silence' ? 0.05 : 0.20 + 0.75 * S.wheelFeat + 0.10 * kick, dt, 0.12);
    S.wheelVel = ease(S.wheelVel, 0.18 + 0.5 * S.energy, dt, 1.2);
    S.wheelSpin += S.wheelVel * wdt; S.wheelZoom += wdt * (0.22 + 0.9 * S.energy + 0.5 * kick) * (phase === 'silence' ? 0.05 : 1);
    S.rings = ease(S.rings, S.ringsTo, dt, 0.5); S.ringFlash = ease(S.ringFlash, 0, dt, 0.6);
    if (S.ringsTo > 2.2) S.ringsTo = Math.max(2.2, S.ringsTo - dt * 0.012);      // an added ring wears off over ~45 s

    // ---- the light
    const dimTo = phase === 'silence' ? 0.10 : phase === 'breakdown' ? 0.42 : phase === 'intro' || phase === 'outro' ? 0.75 : 1;
    S.dim = ease(S.dim, da >= 0 && da < 0.4 ? 1.2 : dimTo, dt, phase === 'silence' ? 0.10 : 0.4);
    const actK = clamp((t - S.actAt) / 45, 0, 1);      // the destination: the core grows over the act
    S.core = ease(S.core, 0.35 + 0.55 * actK + 0.9 * build + 0.8 * S.mouth + (phase === 'silence' ? 1.6 : 0) + 0.25 * kick, dt, 0.18);
    setUniforms(w, { kick, bass, mids, highs, energy, fft: a.fft });
    autoScale(w, dt);
    // the scene's own camera rides along (nothing of the scene depends on it; a host effect that reads it sees the dive)
    try { w.camera.position.set(S.camX, S.camY, 0); w.camera.rotation.set(-S.pitch, S.yaw, S.roll); } catch (err) { /* any camera */ }
  }

  function seedBomb(S, t, name) {
    S.seedN++; S.seedAt = t; if (S.seedUntil < 0) S.seedFrom = S.species;
    S.seedUntil = t + 30;
    softSwap(S, t, (S.species + 1 + (S.seedN % 2)) % 3, 1 + (S.seedN - 1) % 3);
    S.name = String(name || 'A FRIEND').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 22) || 'A FRIEND'; S.nameAt = t;
    if (W) W.nameDirty = true;
  }
  function softSwap(S, t, to, pal) { S.softAt = t; S.softDone = false; S.softTo = to; S.softPal = pal; }

  function setUniforms(w, au) {
    const S = w.S, t = S.t, da = t - S.dropAt, sa = t - S.softAt;
    const aspect = w.outW / w.outH;
    // the lens: wide; the inhale narrows it, the punch throws it wide
    let lens = 1.12;
    if (da >= 0.07 && da < 0.40) lens *= 1 + 0.6 * sm(0.07, 0.40, da);      // the inhale: the world is drawn in to the middle
    else if (da >= 0.40 && da < 3) lens *= 1 + 0.6 * Math.exp(-(da - 0.40) * 2.6);
    lens *= 1 + 0.05 * au.kick;
    const cy = Math.cos(S.yaw + S.aimX), sy = Math.sin(S.yaw + S.aimX), cp = Math.cos(S.pitch + S.aimY), spp = Math.sin(S.pitch + S.aimY);
    const F = [sy * cp, spp, cy * cp], R0 = [cy, 0, -sy], U0 = [-sy * spp, cp, -cy * spp], cr = Math.cos(S.roll), sr = Math.sin(S.roll);
    const R = [R0[0] * cr + U0[0] * sr, R0[1] * cr + U0[1] * sr, R0[2] * cr + U0[2] * sr], U = [U0[0] * cr - R0[0] * sr, U0[1] * cr - R0[1] * sr, U0[2] * cr - R0[2] * sr];
    const sp = SPECIES[S.species], far = 9.0;
    const kf = [0, 0, 0], ka = [0, 0, 0];
    for (let i = 0; i < 3; i++) { const age = t - S.kicks[i].at; kf[i] = 0.25 + age * 5.5; ka[i] = age < 0 || age > 2 ? 0 : S.kicks[i].s * Math.exp(-age * 1.7); }
    // the palette: eased between the families (never through another hue's rainbow: the numbers are mixed, not the hue)
    const P = PALETTES[S.palette] || PALETTES[0];
    if (!w.pal) w.pal = { a: P.a.slice(), b: P.b.slice(), c: P.c.slice(), d: P.d.slice(), main: P.main.slice(), hot: P.hot.slice() };
    for (const k of ['a', 'b', 'c', 'd', 'main', 'hot']) for (let i = 0; i < 3; i++) w.pal[k][i] += (P[k][i] - w.pal[k][i]) * 0.12;
    const invert = da >= 0 && da < 0.14 ? 1 + da / 0.14 : 0;
    let flash = 0;
    if (da >= 0.40 && da < 1.9) flash = da < 0.80 ? sm(0.48, 0.80, da) : Math.exp(-(da - 0.80) * 4.2);
    if (sa >= 0 && sa < 1.3) flash = Math.max(flash, sa < 0.55 ? sm(0.15, 0.55, sa) * 0.92 : 0.92 * Math.exp(-(sa - 0.55) * 4.0));
    const ba = t - S.blinkAt; if (ba >= 0 && ba < 0.2) flash = Math.max(flash, 0.5 * (1 - ba / 0.2));
    let ca = 0.004 + 0.012 * au.kick * S.energy + 0.02 * S.freeze;
    if (da >= 0 && da < 3) ca += da < 0.40 ? 0.012 + 0.02 * sm(0.07, 0.4, da) : 0.03 * Math.exp(-(da - 0.40) * 1.8);
    let zoom = 0.035 * au.kick * (0.4 + S.energy);
    if (da >= 0.40 && da < 2) zoom += 0.16 * Math.exp(-(da - 0.40) * 3.0);
    const ok = num(S.ovalK, 1), eyeR = (0.45 + 0.55 * ok) * (1 + 0.10 * S.mouth + 0.10 * S.wheelFeat), f = clamp(S.scale / w.tier, 0.3, 1);
    const subW = Math.max(8, Math.round(w.A.w * f)), subH = Math.max(8, Math.round(w.A.h * f));
    w.sub = { f, w: subW, h: subH, fx: subW / w.A.w, fy: subH / w.A.h };
    w.u = {
      res: [subW, subH], cam: [S.camX, S.camY, 0], R, U, F, lens: [lens, aspect, 0.03, far],
      spec: [S.species, S.shapeA, S.shapeB, S.fs], fold: [S.offX, S.offY, S.foldRot, S.twist], sym: [S.wedge, S.rollAcc, S.zPhase, S.bore],
      kf, ka, aud: [S.bass, S.mids, S.highs, au.kick],
      look: [(0.30 + 1.0 * S.mids + 0.5 * au.kick), sp.fog * (S.phase === 'breakdown' ? 1.35 : 1), S.core, 0.7 + 0.8 * S.mids + 1.2 * au.kick],
      fx: [invert, w.steps, S.wt, sp.vein], eye: [eyeR, 0.22, S.mouth, S.dim],
      post: [zoom, ca, clamp(flash, 0, 1), invert ? 0.85 : 0], post2: [0.55 + 0.25 * au.kick, 0.55, 0, S.freeze],
      wheel: [clamp(S.wheelMix, 0, 1), S.wheelZoom, S.wheelSpin, S.rings], wheel2: [3, S.ringFlash, S.wheelFeat, 0.55 + 0.65 * S.wheelFeat],
      name: [S.nameK, S.orbit, 0.60, 1.25], portal: [S.mouth * 1.25 + 0.02 * S.core, S.core, 0.22 + 0.36 * S.mouth, au.kick],
    };
    // the wheel's 8 bands: the app's spectrum when the host has it, else drawn from the three bands
    const b = w.bands || (w.bands = new Float32Array(8)), fft = au.fft;
    for (let i = 0; i < 8; i++) {
      let v;
      if (fft && fft.length >= 32) v = (num(fft[i * 4], 0) + num(fft[i * 4 + 1], 0) + num(fft[i * 4 + 2], 0) + num(fft[i * 4 + 3], 0)) / 4;
      else { const x = i / 7; v = au.bass * clamp(1 - x / 0.35, 0, 1) * (0.6 + 0.6 * au.kick) + au.mids * clamp(1 - Math.abs(x - 0.5) / 0.35, 0, 1) + au.highs * clamp((x - 0.6) / 0.4, 0, 1); }
      b[i] = clamp(v, 0, 1);
    }
    // the name's ring: as many repeats as fit round it
    const ni = w.nameInfo || { used: 1, aspect: 8 }, hgt = 0.085, arc = TAU * (0.60 + hgt * 0.5), per = ni.aspect * hgt, reps = Math.max(1, Math.floor(arc / (per * 1.12)));
    w.u.name2 = [arc / reps / per / (1 / ni.used), hgt, reps, 0];
  }

  // ---------------------------------------------------------------------------------------------------------- draw
  function draw(w) {
    const B = w.B, engine = w.engine, er = w.er, u = w.u; if (!u) return;
    if (engine.getRenderWidth() !== w.outW || engine.getRenderHeight() !== w.outH) { w.sizeTargets(); setUniforms(w, { kick: 0, bass: w.S.bass, mids: w.S.mids, highs: w.S.highs, energy: w.S.energy }); }
    if (!w.fxA.effect.isReady() || !w.fxB.effect.isReady()) return;
    const sub = w.sub, pass = (fx, target, vw, vh, set) => {
      er.saveStates(); er.setViewport(new B.Viewport(0, 0, vw / target.w, vh / target.h));
      engine.bindFramebuffer(target.r); er.applyEffectWrapper(fx); set(fx.effect); er.draw(); engine.unBindFramebuffer(target.r); er.restoreStates();
    };
    pass(w.fxA, w.A, sub.w, sub.h, (e) => {
      e.setFloat2('uRes', u.res[0], u.res[1]); e.setFloat3('uCam', u.cam[0], u.cam[1], u.cam[2]);
      e.setFloat3('uCR', u.R[0], u.R[1], u.R[2]); e.setFloat3('uCU', u.U[0], u.U[1], u.U[2]); e.setFloat3('uCF', u.F[0], u.F[1], u.F[2]);
      e.setFloat4('uLens', u.lens[0], u.lens[1], u.lens[2], u.lens[3]); e.setFloat4('uSpec', u.spec[0], u.spec[1], u.spec[2], u.spec[3]);
      e.setFloat4('uFold', u.fold[0], u.fold[1], u.fold[2], u.fold[3]); e.setFloat4('uSym', u.sym[0], u.sym[1], u.sym[2], u.sym[3]);
      e.setFloat3('uKF', u.kf[0], u.kf[1], u.kf[2]); e.setFloat3('uKA', u.ka[0], u.ka[1], u.ka[2]);
      e.setFloat4('uAud', u.aud[0], u.aud[1], u.aud[2], u.aud[3]); e.setFloat4('uLook', u.look[0], u.look[1], u.look[2], u.look[3]);
      e.setFloat4('uFx', u.fx[0], u.fx[1], u.fx[2], u.fx[3]); e.setFloat4('uEye', u.eye[0], u.eye[1], u.eye[2], u.eye[3]);
      const p = w.pal; e.setFloat3('uPalA', p.a[0], p.a[1], p.a[2]); e.setFloat3('uPalB', p.b[0], p.b[1], p.b[2]); e.setFloat3('uPalC', p.c[0], p.c[1], p.c[2]); e.setFloat3('uPalD', p.d[0], p.d[1], p.d[2]);
      e.setFloat3('uMain', p.main[0], p.main[1], p.main[2]); e.setFloat3('uHot', p.hot[0], p.hot[1], p.hot[2]);
      const mu = w.mul || [1, 1, 1, 1]; e.setFloat4('uMul', mu[0], mu[1], mu[2], mu[3]);
    });
    const bw = Math.max(4, Math.round(w.B1.w * sub.f)), bh = Math.max(4, Math.round(w.B1.h * sub.f));
    pass(w.fxB, w.B1, bw, bh, (e) => { e.setTexture('tSrc', w.A.t); e.setFloat4('uDir', 1.6 / bw, 0, 0.55, 0); e.setFloat4('uSubS', sub.fx, sub.fy, sub.fx - 0.5 / w.A.w, sub.fy - 0.5 / w.A.h); });
    const bfx = bw / w.B1.w, bfy = bh / w.B1.h;
    pass(w.fxB, w.B2, bw, bh, (e) => { e.setTexture('tSrc', w.B1.t); e.setFloat4('uDir', 0, 1.6 / bh, 0, 0); e.setFloat4('uSubS', bfx, bfy, bfx - 0.5 / w.B1.w, bfy - 0.5 / w.B1.h); });
    const m = w.mat, ip = w.scene.imageProcessingConfiguration, linear = ip && ip.applyByPostProcess ? 1 : 0, p = w.pal;
    m.setVector4('uSub', new B.Vector4(sub.fx, sub.fy, sub.fx - 0.5 / w.A.w, sub.fy - 0.5 / w.A.h));
    m.setVector4('uTexel', new B.Vector4(1 / sub.w, 1 / sub.h, bfx, bfy));
    m.setVector4('uLens', new B.Vector4(u.lens[0], u.lens[1], u.lens[3], w.S.wt));
    m.setVector4('uPost', new B.Vector4(u.post[0], u.post[1], u.post[2], u.post[3])); m.setVector4('uPost2', new B.Vector4(u.post2[0] * (linear ? 0.45 : 1), u.post2[1], linear, u.post2[3]));
    m.setVector4('uWheel', new B.Vector4(u.wheel[0], u.wheel[1], u.wheel[2], u.wheel[3])); m.setVector4('uWheel2', new B.Vector4(u.wheel2[0], u.wheel2[1], u.wheel2[2], u.wheel2[3]));
    m.setVector4('uBandA', new B.Vector4(w.bands[0], w.bands[1], w.bands[2], w.bands[3])); m.setVector4('uBandB', new B.Vector4(w.bands[4], w.bands[5], w.bands[6], w.bands[7]));
    m.setVector4('uName', new B.Vector4(u.name[0], u.name[1], u.name[2], u.name[3])); m.setVector4('uName2', new B.Vector4(u.name2[0], u.name2[1], u.name2[2], num(w.S.ovalK, 1)));
    m.setVector4('uPortal', new B.Vector4(u.portal[0], u.portal[1], u.portal[2], u.portal[3]));
    m.setVector3('uMain', new B.Vector3(p.main[0], p.main[1], p.main[2])); m.setVector3('uHot', new B.Vector3(p.hot[0], p.hot[1], p.hot[2]));
  }

  // the auto-scaler: the fractal is drawn into a PART of its target (no new textures, no hitch). GPU time when the
  // browser gives it (budget 6 ms, 3 ms for 'med' is the host's to ask by the tier); otherwise the frames' own pace.
  function autoScale(w, dt) {
    const S = w.S, now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (w.fixedScale) { S.scale = clamp(w.fixedScale, 0.15, w.tier); return; }
    const real = S.lastNow ? now - S.lastNow : 16.7; S.lastNow = now;
    if (real > 0 && real < 200) S.frameMs += (real - S.frameMs) * 0.05;
    let g = 0; try { g = w.ins && w.ins.gpuFrameTimeCounter ? w.ins.gpuFrameTimeCounter.lastSecAverage / 1e6 : 0; } catch (e) { g = 0; }
    S.gpuMs = g > 0 && g < 500 ? g : 0;
    if (Math.abs(real - dt * 1000) > 12) return;      // a stepped clock (a render tool): leave the scale alone
    if (now - S.scaleAt < 1000) return;
    const lo = w.tier * 0.6, budget = w.med ? 3.5 : 6.5;
    if (S.gpuMs > 0) {
      if (S.gpuMs > budget) { S.scale = Math.max(lo, S.scale * 0.92); S.scaleAt = now; }
      else if (S.gpuMs < budget * 0.7 && S.scale < w.tier) { S.scale = Math.min(w.tier, S.scale * 1.05); S.scaleAt = now; }
    } else if (S.frameMs > 19.5) { S.scale = Math.max(lo, S.scale * 0.92); S.scaleAt = now; }
    else if (S.frameMs < 17.2 && S.scale < w.tier && now - S.scaleAt > 8000) { S.scale = Math.min(w.tier, S.scale * 1.05); S.scaleAt = now; }
  }

  function dispose() {
    const w = W; W = null; if (!w) return;
    for (const o of w.obs) w.scene.onBeforeRenderObservable.remove(o);
    try { if (w.ins) { w.ins.captureGPUFrameTime = false; w.ins.dispose(); } } catch (e) { /* gone */ }
    for (const x of [w.plane, w.mat, w.nameTex, ...w.rts, w.fxA, w.fxB, w.er]) { try { x && x.dispose && x.dispose(); } catch (e) { /* gone */ } }
  }

  root.VTWorld3D.register({
    id: 'fractal3d', name: 'Fractal Cathedral',
    create, update, dispose,
    /** for the tools: what the world is doing */
    /** the host dropped to 'med' (or went back to 'high') while the world runs */
    quality(q) { if (!W) return; const med = q === 'med'; W.med = med; W.tier = med ? 0.36 : 0.5; W.steps = med ? 44 : 60; W.S.scale = W.tier; W.sizeTargets(); },
    debug() { const S = W && W.S; return S ? { species: SPECIES[S.species].name, palette: PALETTES[S.palette].name, act: S.act, wedge: S.wedge, shape: +S.shapeA.toFixed(3), speed: +S.speed.toFixed(2), clear: +S.clear.toFixed(3), cam: [+S.camX.toFixed(3), +S.camY.toFixed(3)], phase: S.phase, scale: +S.scale.toFixed(3), gpuMs: +S.gpuMs.toFixed(2), freeze: +S.freeze.toFixed(2), name: S.name, half: W.half } : null; },
    /** for the tools: set state numbers (species, palette, wedge ...), SPECIES numbers ({ sp: { off: [..] } }) or a fixed scale ({ fixedScale }) */
    tune(o) { if (!W || !o) return; if (o.sp) Object.assign(SPECIES[W.S.species], o.sp); if (o.fixedScale !== undefined) W.fixedScale = o.fixedScale; if (o.steps) W.steps = o.steps; if (o.oval !== undefined) W.oval = !!o.oval; if (o.mul) W.mul = o.mul; for (const k in o) if (k in W.S) W.S[k] = o[k]; if (o.species !== undefined) { applySpecies(W.S, o.species, 1); W.S.actAt = W.S.t; } },
    _maths: { field, deBox, deMenger, deKlein, SPECIES, PALETTES },
  });
})();
