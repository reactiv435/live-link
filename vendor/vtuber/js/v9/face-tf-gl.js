// V9 TRANSFORMS, what is drawn (V9-TRANSFORMS-NOTES.md): one WebGL2 canvas of its own, ABOVE the faces' canvases,
// shown only while a transform runs. It never touches the renderers' own drawing: it reads their finished pictures as
// textures (OLD = the face that goes, NEW = the face that comes) and the page hides their canvases meanwhile.
//   SCAN LINE  the show opening's own: a crimson scan line sweeps down, what it has passed burns into what comes next
//   EMBERS     the face heats up, then burns away from its middle out into embers (they carry its colours); the new
//              face is under the burn; the embers swirl up, some fly onto the new face and flare there
//   SHATTER    the face cracks, breaks into shards that fly apart and fall; under them the new face's shards, a little
//              apart, slide in and lock together, their cracks cool
//   PORTAL     a ring of fire opens from the new face's place; the new face comes through it, the old one is pulled in
// Premultiplied output: a hero is see-through in the layer (the page's own background is under it: #bg, and #bg2 holding
// the old one while it changes, js/v9/face-tf-page.js); where both faces are see-through the layer is see-through too and
// the light it adds is additive in OBS. Colours of its own: crimson, gold, chrome, warm darks; never purple or blue, never a
// white frame (the hottest cores are a few pixels wide).
//
//   const tf = VTFaceTfGL.create(canvas, { width, height, onLost })   onLost(): its WebGL context was lost (tf.lost then)
//   tf.upload('old' | 'new', canvas)       right after that renderer drew (same task: its buffer is not kept)
//   tf.draw({ s, t, dt, side: { oldFlip, newFlip, sameBg, oldOpq, newOpq }, have: [old, new], co: [x, y, h], cn: [x, y, h] })
//        s = a sample of js/v9/face-tf-engine.js (s.hold: the hold is drawn alive, never a still frame); have = which
//        pictures this run has uploaded (one not there is drawn as nothing, never the last run's); co / cn = where the
//        old / new face sits: centre x, y (0..1 of the width / height from the top-left) and its half height
//   tf.reset()  a new run: no pictures, no colours     tf.shrink()  between runs: every big picture down to 1 x 1 (the
//   next draw makes them again, tf.grow() does it ahead)     tf.warm()  every program once, unseen (ends shrunk)
//   tf.stats() -> { drawMs, sparks, mem (bytes it holds now) }   tf.clear()   tf.destroy()   tf.lost
//   VTFaceTfGL.precompile(canvas) -> { done() }   compiles the programs on that canvas without waiting (the parallel
//        compile extension); create() on the same canvas then takes them      VTFaceTfGL.prepareShards(aspect, face, seed)
//        the shatter's pieces for a face, made ahead (kept here, a few dozen)
(function (root) {
  'use strict';
  const VS = `#version 300 es
in vec2 a; out vec2 v; void main() { v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;
  const COMMON = `
uniform sampler2D uOld, uNew, uNoise;
uniform vec4 uSide;              // old mirrored, new mirrored, the old / new picture is there this run (0: nothing of it is drawn)
uniform vec2 uRes;
uniform float uTime, uSameBg, uSeed;
uniform vec3 uOpq;               // the old / new face covers the page (its own background) 1 or 0, what is between them now
uniform vec3 uCo, uCn;           // old / new face: centre (x * aspect, y from the top) and half height, in page heights
uniform vec4 uAud;               // the music: the beat (0..1: jumps on a kick, gone in a fifth of a second), the bass, the loudness, the impact (0..1)
vec3 gE = vec3(0.);              // the light this fragment adds: it also goes into the glow picture (bloom)
float sq(float x) { return x * x; }      // (pow() of a negative number is undefined in GLSL)
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec4 side(sampler2D t, float flip, float have, vec2 uv) {
  if (have < .5) return vec4(0.);          // no picture of it yet this run: nothing (never what the last run left)
  vec4 f = texture(t, vec2(flip > .5 ? 1. - uv.x : uv.x, uv.y)); f.rgb *= f.a;
  return f;
}
vec4 OLDp(vec2 uv) { return side(uOld, uSide.x, uSide.z, uv); }
vec4 NEWp(vec2 uv) { return side(uNew, uSide.y, uSide.w, uv); }
// what is behind both faces: nothing when they share their background (a hero to a hero), else a warm dark
// (a = how much of it there is: a hero on "transparent" has none of its own, so the page stays see-through there)
vec4 VOIDp(vec2 uv, vec2 p, float a) {
  if (uSameBg > .5) return vec4(0.);          // the page's own background (#bg) shows through the layer
  vec3 c = vec3(.034, .014, .011) * (1. - .55 * length((p - vec2(.5, .45)) * vec2(1., .8)));
  return vec4(c * a, a);
}
vec4 over(vec4 a, vec4 b) { return a + b * (1. - a.a); }
vec4 light(vec4 c, vec3 L) { gE += L; c.rgb = c.rgb * (1. - .5 * min(1., (L.r + L.g + L.b) * .3)) + L; c.a = min(1., c.a + dot(L, vec3(.33))); return c; }
vec3 fireOf(float heat) {
  vec3 f = mix(vec3(.72, .025, .055), vec3(1., .40, .09), smoothstep(.15, .85, heat));
  return mix(f, vec3(1., .93, .82), smoothstep(.95, 1.8, heat));
}`;
  const FS = `#version 300 es
precision highp float;
in vec2 v; layout(location = 0) out vec4 o; layout(location = 1) out vec4 oE;      // the picture, the light it adds (for the glow)
${COMMON}
uniform float uEnd;              // the last tenth: everything settles into exactly the new face (no pop when the layer goes)
uniform int uKind;              // 0 scan, 1 embers, 2 shatter (what is behind the shards), 3 portal, 4 / 5 the old / new picture as it is
uniform vec4 uScan;              // the line (0 top .. 1 bottom), the landing ring's age (s, < 0 = not yet), its strength, -
uniform vec4 uEmb;               // the burn (old), the ignition (new), the gathering glow, -
uniform vec4 uPor;               // ring radius, ring half width (page heights), how much is still "charging", the new face's zoom
uniform float uTwist;            // portal: how far the new face still turns in (0 from u .8: exactly the new face at the end)
uniform vec4 uSh;                // shatter: how much of the old / new face lies behind the shards, the new one's brightness, -
float nz(vec2 q, float s, vec2 off) { return texture(uNoise, q * s + off).r; }
float fieldO(vec2 q) { float r = length((q - uCo.xy) / vec2(.9, 1.)) / 1.2; return mix(nz(q, 1.6, vec2(uSeed * .37, uSeed * .61)), clamp(r, 0., 1.), .55); }
vec2 uvOf(vec2 q) { return vec2(q.x * uRes.y / uRes.x, 1. - q.y); }
vec4 scan(vec2 uv, vec2 p, vec2 px, vec2 q) {
  float front = uScan.x, beat = 1. + .4 * uAud.x;
  float inFace = 1. - smoothstep(.7, 1.3, length((q - uCn.xy) / vec2(uCn.z * .8, uCn.z)));
  float n = fbm(q * vec2(6., 4.5) + vec2(0., uTime * .3)), n2 = fbm(q * 23. - vec2(0., uTime * 1.1));
  float d = (front - .03 - .07 * inFace - p.y) + (n - .5) * (.11 + .12 * inFace) + (n2 - .5) * .035;
  // the seam tears the old face: just under the line it breaks into blocks, rows of them jump sideways (the show
  // opening's digital scan), and it is pulled up into the line
  float blk = d < 0. ? exp(d * 34.) * smoothstep(-.06, -.01, front) : 0.;
  vec2 cell = floor(px / vec2(14., 7.));
  float jit = (h1(vec2(cell.y, floor(uTime * 14.) + uSeed)) - .5) * .05 * blk * step(.35, h1(cell.yy + 3.1));
  vec2 bq = (floor(px / 7.) + .5) * 7. / uRes;
  vec2 uvO = mix(uv, vec2(bq.x, 1. - bq.y), step(.55, blk)) + vec2(jit, -blk * .022);
  vec4 O = OLDp(uvO), N = NEWp(uv);
  float pres = uSameBg > .5 ? max(O.a, N.a) : 1.;
  vec4 A = over(O, VOIDp(uv, p, uOpq.x)), B = over(N, VOIDp(uv, p, uOpq.y));
  // ...and behind it the new face builds up row by row (never a clean wipe)
  float row = h1(vec2(floor(px.y / 3.), uSeed + 1.7));
  float k = max(smoothstep(.035, .07, d), step(row * .05, d) * smoothstep(0., .004, d));
  float edge = exp(-abs(d) * 85.), glow = d > 0. ? exp(-d * (14. - 4. * inFace)) : exp(d * 42.);
  float flame = fbm(q * vec2(15., 9.) - vec2(0., uTime * 2.4));
  float heat = (edge * 1.5 + glow * (.18 + 1.1 * flame * flame) * (.4 + .45 * inFace)) * pres * beat * uScan.w;
  float chr = smoothstep(-.06, 0., d) * (1. - k) * .9 * pres;
  A = vec4(A.rgb * (1. - chr), A.a + (1. - A.a) * chr);
  vec4 c = mix(A, B, k);
  c = light(c, fireOf(min(heat, 1.15)) * min(heat, 1.8) * .85);
  c = light(c, vec3(.95, .08, .12) * blk * step(.5, h1(cell + uSeed)) * .3 * pres * uScan.w);      // torn blocks glow crimson
  float dl = p.y - front, vis = step(-.08, front) * step(front, 1.1);
  float line = exp(-abs(dl) * uRes.y / 2.6) + .40 * exp(-abs(dl) * uRes.y / 26.) + .10 * exp(-abs(dl) * uRes.y / 120.);
  float trail = dl < 0. ? exp(dl * 15.) * (1. - k) : exp(-dl * 70.);
  float sl = .5 + .5 * sin(px.y * 3.14159 / 3.);
  vec3 sc = (vec3(1., .08, .15) * line * 1.2 + vec3(1., .90, .84) * exp(-abs(dl) * uRes.y / 1.1) * .55) * beat + vec3(.95, .05, .10) * trail * (sl * .30 + inFace * .22 * (.5 + .5 * sin(px.x * 3.14159 / 9.)));
  c.rgb += sc * vis; gE += sc * vis; c.a = min(1., c.a + (line * .8 + trail * .25) * vis);
  // the impact (on the beat with "land on the beat"): the new face flares from its middle, a crimson ring runs out
  float r = length(q - uCn.xy), R = uScan.y * .9 + uCn.z * .55;
  float ring = uScan.y >= 0. ? exp(-sq((r - R) * 40.)) * exp(-uScan.y * 4.5) * uScan.z : 0.;
  float core = exp(-sq(length((q - uCn.xy) / vec2(.8, 1.)) / max(uCn.z, .02)) * 1.3) * uAud.w;
  c = light(c, vec3(1., .3, .14) * core * .16 * pres);
  return light(c, vec3(1., .16, .14) * ring * .7);
}
vec4 embers(vec2 uv, vec2 p, vec2 q) {
  float d = uEmb.x - fieldO(q);                                       // > 0: burnt through, the new face shows
  // just burnt through, the new face is still forming out of the embers: it shimmers, speckled, lit from inside
  float form = d > 0. ? 1. - smoothstep(0., .16, d) : 0.;
  vec2 wob = (vec2(nz(q, 4., vec2(uTime * .23, 0.)), nz(q, 4., vec2(.5, -uTime * .19))) - .5) * .06 * form;
  vec4 O = OLDp(uv), N = NEWp(uvOf(q + wob));
  float pres = uSameBg > .5 ? max(O.a, N.a) : 1.;
  vec4 A = over(O, VOIDp(uv, p, uOpq.x)), B = over(N, VOIDp(uv, p, uOpq.y));
  float spk = smoothstep(.42, .7, fbm(q * 38. + vec2(uSeed * 3., -uTime * .8)));
  float lN = .3 * N.r + .59 * N.g + .11 * N.b;
  B.rgb *= mix(1., .4 + .6 * spk, form);
  float k = smoothstep(0., .02, d);
  float band = (1. - smoothstep(0., .09, -d)) * step(d, 0.);          // just ahead of the front: the old face chars
  float fl = fbm(q * 14. - vec2(0., uTime * 2.));
  A.rgb *= 1. - .75 * band * pres;
  vec4 c = mix(A, B, k);
  float live = step(-.03, uEmb.x) * step(uEmb.x, 1.04);
  float edge = exp(-abs(d) / max(fwidth(d), 1e-4) * .45);
  float heat = (exp(-abs(d) * 70.) * .5 + band * (.3 + .6 * fl) + (d > 0. ? exp(-d * 18.) * .3 * fl : 0.)) * pres * live * (1. + .35 * uAud.x);
  c = light(c, fireOf(min(heat, 1.)) * min(heat, 1.4) * .9 + vec3(1., .86, .72) * edge * .7 * pres * live);
  c = light(c, vec3(1., .42, .16) * (.2 + .6 * spk) * form * (.15 + .5 * lN) * .45 * pres * live);
  // before the burn: the old face heats up (hot spots, brighter where the face is bright)
  float lo = .3 * O.r + .59 * O.g + .11 * O.b;
  float hs = smoothstep(.5, .85, fbm(q * 5. + vec2(uSeed, -uTime * .4))) * uEmb.y * (1. - k) * (.35 + .65 * smoothstep(.08, .45, lo)) * pres;
  c = light(c, vec3(.9, .16, .08) * hs * .5);
  // the new face, lit while the embers land on it
  float r = length((q - uCn.xy) / vec2(1., 1.15));
  float g = exp(-r * r / max(.001, uCn.z * uCn.z * 1.6));
  c = light(c, vec3(.55, .05, .06) * g * uEmb.z * .3 * pres);
  // the impact: the new face ignites from its middle (on the beat with "land on the beat")
  return light(c, vec3(1., .34, .12) * g * g * uAud.w * .28 * pres);
}
vec4 shatterBack(vec2 uv, vec2 p) {
  vec4 c = VOIDp(uv, p, mix(mix(uOpq.z, uOpq.x, uSh.x), uOpq.y, uSh.y));
  vec4 n = over(NEWp(uv), VOIDp(uv, p, uOpq.y)); n.rgb *= uSh.z;      // behind the gaps: the new face, dim (it lights as it locks)
  c = over(n * uSh.y, c);
  return over(OLDp(uv) * uSh.x, c);
}
vec4 portal(vec2 uv, vec2 p, vec2 q) {
  float R = uPor.x, W = uPor.y, zoom = uPor.w;
  vec2 c0 = uCn.xy, dq = q - c0; float r = length(dq), ang = r > 1e-5 ? atan(dq.y, dq.x) : 0.;      // atan(0, 0) is undefined
  // inside: the new face, a little near and turning in, settling as the ring opens
  float tin = (1. - clamp(r / max(R, 1e-3), 0., 1.)) * uTwist;
  float ci = cos(tin), si = sin(tin);
  vec2 qi = c0 + vec2(ci * dq.x - si * dq.y, si * dq.x + ci * dq.y) / zoom;
  vec4 N = over(NEWp(uvOf(qi)), VOIDp(uv, p, uOpq.y));
  // outside: the old face is pulled round into the ring and darkens toward it
  float pull = exp(-max(r - R, 0.) * 3.2) * (1. - uPor.z);
  float to = pull * 1.1;
  float co = cos(to), so = sin(to);
  vec2 qo = c0 + vec2(co * dq.x - so * dq.y, so * dq.x + co * dq.y) * (1. - .22 * pull * smoothstep(0., .3, R));
  // the ring's heat bends what is just outside it (a lens), harder on the beat
  vec2 dv0 = dq / max(r, 1e-4);
  float xl = (r - R) / max(W, 1e-3);
  qo += dv0 * exp(-sq(xl - 1.2) * .35) * W * (.55 + .4 * uAud.x) * smoothstep(.004, .03, R);
  vec4 O = over(OLDp(uvOf(qo)), VOIDp(uv, p, uOpq.x));
  O.rgb *= 1. - .62 * pull * smoothstep(.02, .25, R);
  float inside = 1. - smoothstep(R - W * .55, R + W * .25, r);
  vec4 c = mix(O, N, inside);
  // the ring: crimson fire with a thin hot core, flame tongues outward, a chrome rim inside it
  float x = (r - R) / W;
  vec2 dv = dq / max(r, 1e-4);
  float fl = fbm(dv * 2.2 + vec2(r * 7. - uTime * 3.2, uTime * .7)), fl2 = fbm(dv * 6. + vec2(r * 19., -uTime * 2.1));
  float body = exp(-x * x * 1.8), tongue = x > 0. ? exp(-x / (.8 + 3.2 * fl * fl)) * (.55 + .6 * fl2) : 0.;
  float core = exp(-sq((r - R) * uRes.y / 2.2));
  float heat = (body * (.8 + .4 * fl) + tongue * .7) * (1. + .3 * uAud.x + .45 * uAud.w);
  float sz = smoothstep(.004, .03, R);
  vec3 L = fireOf(min(heat, 1.)) * min(heat, 1.5) * .85 * sz + vec3(1., .90, .82) * core * (.5 + .4 * uAud.w) * sz;
  float rim = exp(-sq((r - (R - W * .85)) * uRes.y / 3.5));
  float spec = pow(max(.5 + .5 * cos(ang * 2. - uTime * 4.), 0.), 10.);
  L += vec3(.78, .74, .71) * rim * (.22 + .55 * spec) * sz * (1. - uPor.z * .5);
  // charging: a small hot point spinning before it opens
  float ch = uPor.z * exp(-r * r / .0016) * (.6 + .4 * sin(uTime * 30.));
  L += vec3(1., .38, .12) * ch * .6;
  return light(c, L);
}
void main() {
  vec2 p = vec2(v.x, 1. - v.y), px = p * uRes, q = vec2(p.x * uRes.x / uRes.y, p.y);
  oE = vec4(0.);
  if (uKind == 4) { o = OLDp(v); return; }
  if (uKind == 5) { o = NEWp(v); return; }
  if (uKind == 0) o = scan(v, p, px, q);
  else if (uKind == 1) o = embers(v, p, q);
  else if (uKind == 2) o = shatterBack(v, p);
  else o = portal(v, p, q);
  o = mix(o, over(NEWp(v), VOIDp(v, p, uOpq.y)), uEnd);
  oE = vec4(gE * (1. - uEnd), 0.);
}`;
  // the shards: a Voronoi pattern over the page (smaller near the face), each piece moved / turned / scaled as a whole
  const SVS = `#version 300 es
in vec2 aPos; in vec2 aCen; in vec2 aSd;           // where the point rests (0..1, top-left), the piece's middle, (its seed, 1 at the middle .. 0 at its edge)
uniform vec2 uRes; uniform float uU, uIn; uniform vec3 uC; uniform vec4 uAud;
out vec2 vUv; out float vEdge, vA, vHeat, vGl;
void main() {
  float asp = uRes.x / uRes.y;
  vec2 q = vec2(aPos.x * asp, aPos.y), qc = vec2(aCen.x * asp, aCen.y), d = qc - uC.xy;
  float dist = length(d), sd = aSd.x, k = clamp(dist / 1.1, 0., 1.), ang, sc;
  vec2 dir = dist > 1e-4 ? d / dist : vec2(0., -1.), off;
  if (uIn < .5) {
    float s0 = .12 + .14 * k + .06 * sd, m = clamp((uU - s0) / .34, 0., 1.), e = m * m;
    off = dir * e * (1.05 + .7 * sd) + vec2(0., e * e * .45) + vec2(sin(sd * 40.), cos(sd * 31.)) * .05 * e;
    ang = (sd - .5) * 5.5 * e; sc = 1. + .5 * e;
    vA = 1. - smoothstep(.5, 1., m);
    vHeat = smoothstep(.015 + .09 * k, .05 + .09 * k, uU) * (1. - smoothstep(.35, .9, m)) * (1. + .5 * uAud.x);
    vGl = pow(abs(sin(ang * 2.3 + sd * 11.)), 14.) * smoothstep(0., .12, m) * vA;      // a turning piece catches the light
  } else {
    // the new face's pieces lie a little apart under the old ones and slide in (from its middle out), then lock: the
    // impact runs hot along every seam and cools
    float s0 = .12 + .12 * k + .05 * sd, m = clamp((uU - s0) / .5, 0., 1.), e = 1. - pow(max(1. - m, 0.), 3.);
    off = dir * (1. - e) * (.028 + .04 * sd) - vec2(0., (1. - e) * .012);
    ang = (sd - .5) * .55 * (1. - e); sc = 1. + .05 * (1. - e);
    vA = 1.;
    vHeat = ((1. - smoothstep(.55, .95, m)) * .75 + (1. - smoothstep(.7, .92, uU)) * .2) * (1. + .5 * uAud.x) + uAud.w * 1.1 * (1. - .6 * k);
    vGl = pow(abs(sin(ang * 6. + sd * 11.)), 14.) * (1. - e) * .7;
  }
  vec2 r = q - qc; float cs = cos(ang), sn = sin(ang);
  vec2 qq = qc + vec2(cs * r.x - sn * r.y, sn * r.x + cs * r.y) * sc + off;
  gl_Position = vec4(qq.x / asp * 2. - 1., 1. - qq.y * 2., 0., 1.);
  vUv = vec2(aPos.x, 1. - aPos.y); vEdge = aSd.y;
}`;
  const SFS = `#version 300 es
precision highp float;
in vec2 vUv; in float vEdge, vA, vHeat, vGl; layout(location = 0) out vec4 o; layout(location = 1) out vec4 oE;
${COMMON}
uniform float uIn;
void main() {
  vec4 c = uIn < .5 ? OLDp(vUv) : NEWp(vUv);
  float pres = uSameBg > .5 ? c.a : 1.;
  float va = uIn < .5 ? uOpq.x : uOpq.y;
  if (uSameBg < .5) c = over(c, vec4(vec3(.034, .014, .011) * va, va));
  float crack = exp(-vEdge * 38.), glow = exp(-vEdge * 9.) * .35;
  float heat = (crack * 1.4 + glow) * vHeat * max(pres, .25 * step(uSameBg, .5));
  c.rgb *= 1. - .35 * glow * min(vHeat, 1.);
  c = light(c, fireOf(heat) * heat * .8);
  // its broken edge is glass: chrome when it turns to the light
  float pr = max(pres, .3 * step(uSameBg, .5));
  c = light(c, (vec3(.86, .82, .78) * exp(-vEdge * 16.) * .9 + vec3(.5, .47, .44) * .1) * vGl * pr);
  o = c * vA;
  oE = vec4(gE * vA, o.a);       // (blended like the picture: a piece hides the glow behind it)
}`;
  const PVS = `#version 300 es
in vec2 aPos; in float aSize; in vec4 aCol; uniform vec2 uRes; out vec4 c;
void main() { c = aCol; gl_Position = vec4(aPos.x / uRes.x * 2. - 1., 1. - aPos.y / uRes.y * 2., 0., 1.); gl_PointSize = aSize; }`;
  const PFS = `#version 300 es
precision mediump float; in vec4 c; layout(location = 0) out vec4 o; layout(location = 1) out vec4 oE;
void main() { vec2 d = gl_PointCoord - .5; float r = length(d) * 2.; float a = exp(-r * r * 5.5) * .55 + (1. - smoothstep(0., .38, r)) * .75, k = a * c.a; o = vec4(c.rgb * k, k * max(c.r, max(c.g, c.b)) * .8); oE = vec4(c.rgb * k * 1.1, 0.); }`;      // (its alpha: the light also shows where the page is see-through; all of it glows)

  // ---------------------------------------------------------------- the glow (bloom) and the last pass
  // the light the transform adds is drawn into a picture of its own, made small (a quarter, an eighth), blurred and laid
  // back over the picture: the seams, the line, the ring, the sparks bloom; the faces themselves never do (no white-out)
  const DFS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uSrc; uniform vec2 uTx;
void main() { o = vec4((texture(uSrc, v + uTx * vec2(-1., -1.)).rgb + texture(uSrc, v + uTx * vec2(1., -1.)).rgb + texture(uSrc, v + uTx * vec2(-1., 1.)).rgb + texture(uSrc, v + uTx * vec2(1., 1.)).rgb) * .25, 1.); }`;
  const BFS = `#version 300 es
precision mediump float; in vec2 v; out vec4 o; uniform sampler2D uSrc; uniform vec2 uDir;
void main() {
  vec3 c = texture(uSrc, v).rgb * .227027;
  c += (texture(uSrc, v + uDir * 1.384615).rgb + texture(uSrc, v - uDir * 1.384615).rgb) * .316216;
  c += (texture(uSrc, v + uDir * 3.230769).rgb + texture(uSrc, v - uDir * 3.230769).rgb) * .070270;
  o = vec4(c, 1.);
}`;
  const CFS = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D uScene, uBA, uBB, uNoise; uniform vec2 uRes; uniform float uTime;
uniform vec4 uImp;     // the impact's shockwave: centre (uv), radius (page heights), strength
uniform vec3 uGain;    // the glow near, the glow far, the heat haze
uniform vec2 uShake;   // the whole picture's jolt (uv)
uniform vec4 uTint;    // V9 fine controls: the glow pulled toward this colour (rgb, its max 1) by a (0 = today's look)
void main() {
  vec2 asp = vec2(uRes.x / uRes.y, 1.);
  vec3 a = texture(uBA, v).rgb, b = texture(uBB, v).rgb;
  // the air shimmers where it is hot
  float hot = min(1., (a.r + a.g + a.b) * .6);
  vec2 hz = vec2(texture(uNoise, v * vec2(2.3, 4.1) + vec2(0., -uTime * .55)).r, texture(uNoise, v * vec2(2.3, 4.1) + vec2(.41, .17 - uTime * .55)).r) - .5;
  vec2 off = hz * hot * uGain.z + uShake;
  // the shockwave bends the picture as it passes
  vec2 dq = (v - uImp.xy) * asp; float r = length(dq), x = (r - uImp.z) / .05, w = exp(-x * x);
  off += (r > 1e-4 ? dq / r : vec2(0.)) / asp * w * x * uImp.w * .012;
  vec4 c = texture(uScene, v + off);
  vec3 B = a * uGain.x + b * uGain.y + vec3(1., .2, .12) * w * uImp.w * .2;
  B = mix(B, max(B.r, max(B.g, B.b)) * uTint.rgb, uTint.a);
  c.rgb += B * (1. - .45 * min(c.rgb, vec3(1.)));
  c.a = min(1., c.a + dot(B, vec3(.3333)));
  o = c;
}`;

  const NZ = 128, SMW = 48, SMH = 86, MAX = 9000, MESH_MAX = 24;
  const CTX = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  // V9 SHOW BOARD, FINE CONTROLS (js/v9/fx-tune.js): not loaded or never moved = FX0 = today's look exactly
  const FX0 = Object.freeze({ strength: 1, size: 1, speed: 1, colour: '', rgb: null, def: true });
  const fxT = (id) => (root.VTFxTune && typeof root.VTFxTune.get === 'function' ? root.VTFxTune.get(id) : FX0);
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  /** a tiling value-noise picture (made here; the shader reads the same bytes, so the burn and its embers agree) */
  function noiseBytes(seed) {
    let s = seed >>> 0 || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const out = new Uint8Array(NZ * NZ), acc = new Float32Array(NZ * NZ);
    for (const [cells, amp] of [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]]) {
      const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = rnd();
      for (let y = 0; y < NZ; y++) for (let x = 0; x < NZ; x++) {
        const fx = x / NZ * cells, fy = y / NZ * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), G = (a, b) => g[((b % cells) + cells) % cells * cells + ((a % cells) + cells) % cells];
        acc[y * NZ + x] += amp * ((G(ix, iy) * (1 - sx) + G(ix + 1, iy) * sx) * (1 - sy) + (G(ix, iy + 1) * (1 - sx) + G(ix + 1, iy + 1) * sx) * sy);
      }
    }
    let lo = 1e9, hi = -1e9; for (const a of acc) { if (a < lo) lo = a; if (a > hi) hi = a; }
    for (let i = 0; i < acc.length; i++) out[i] = Math.round((acc[i] - lo) / (hi - lo) * 255);
    return out;
  }
  /** the same lookup the shader makes (REPEAT, LINEAR) */
  function nzAt(bytes, x, y) {
    const fx = x * NZ - 0.5, fy = y * NZ - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const at = (a, b) => bytes[(((b % NZ) + NZ) % NZ) * NZ + (((a % NZ) + NZ) % NZ)] / 255;
    return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
  }
  let NBc = null;
  const noise = () => NBc || (NBc = noiseBytes(0x5eed));      // (made once a page: a layer made again does not pay for it)
  /** the shatter's pieces, made once for each place a face sits (rounded to a hundredth) and each of the 4 seeds */
  const MESHES = new Map();
  function meshFor(aspect, face, seed) {
    const a = Math.round(aspect * 1000) / 1000, f = [0, 1, 2].map((i) => Math.round((face && face[i] != null ? face[i] : 0.3) * 100) / 100), k = seed & 3;
    const key = a + '|' + f.join(',') + '|' + k;
    let m = MESHES.get(key);
    if (m) { MESHES.delete(key); MESHES.set(key, m); return { key, mesh: m, made: false }; }
    m = shardMesh(a, f, 1 + k * 977);
    MESHES.set(key, m); if (MESHES.size > MESH_MAX) MESHES.delete(MESHES.keys().next().value);
    return { key, mesh: m, made: true };
  }
  /** made ahead (the page does it while nothing runs): true = it had to be made now */
  const prepareShards = (aspect, face, seed) => meshFor(aspect, face, seed).made;
  /** Voronoi pieces over the page, as triangles: [x, y, cx, cy, seed, edge] per point (0..1 from the top-left) */
  function shardMesh(aspect, face, seed) {
    let s = seed >>> 0 || 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const pts = [], gx = 6, gy = Math.round(gx / aspect);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) pts.push([(i + 0.15 + 0.7 * rnd()) / gx, (j + 0.15 + 0.7 * rnd()) / gy]);
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * face[2] * 1.25; pts.push([face[0] + Math.cos(a) * r / aspect * 0.85, face[1] + Math.sin(a) * r]); }
    const P = pts.filter((p) => p[0] > 0.005 && p[0] < 0.995 && p[1] > 0.005 && p[1] < 0.995).map((p) => [p[0] * aspect, p[1]]);
    const out = [];
    for (let i = 0; i < P.length; i++) {
      let poly = [[0, 0], [aspect, 0], [aspect, 1], [0, 1]];
      const a = P[i];
      for (let j = 0; j < P.length && poly.length; j++) {
        if (j === i) continue;
        const b = P[j], nx = b[0] - a[0], ny = b[1] - a[1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const side = (p) => (p[0] - m[0]) * nx + (p[1] - m[1]) * ny;      // > 0: nearer b
        const next = [];
        for (let k = 0; k < poly.length; k++) {
          const p = poly[k], q = poly[(k + 1) % poly.length], sp = side(p), sq = side(q);
          if (sp <= 0) next.push(p);
          if ((sp <= 0) !== (sq <= 0)) { const t = sp / (sp - sq); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
        }
        poly = next;
      }
      if (poly.length < 3) continue;
      let cx = 0, cy = 0; for (const p of poly) { cx += p[0]; cy += p[1]; } cx /= poly.length; cy /= poly.length;
      const sd = rnd();
      for (let k = 0; k < poly.length; k++) {
        const p = poly[k], q = poly[(k + 1) % poly.length];
        out.push(cx / aspect, cy, cx / aspect, cy, sd, 1, p[0] / aspect, p[1], cx / aspect, cy, sd, 0, q[0] / aspect, q[1], cx / aspect, cy, sd, 0);
      }
    }
    return new Float32Array(out);
  }

  // ---------------------------------------------------------------- the programs: compiled once a context, without waiting when it can
  const PROGS = typeof WeakMap === 'function' ? new WeakMap() : null;
  const PAIRS = () => [[VS, FS], [SVS, SFS], [PVS, PFS], [VS, DFS], [VS, BFS], [VS, CFS]];
  function startProg(gl, vs, fs) {
    const p = gl.createProgram(), sh = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); gl.attachShader(p, x); sh.push(x); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    return { p, sh };
  }
  function cacheOf(gl) { if (!PROGS) return null; let c = PROGS.get(gl); if (!c) { c = new Map(); PROGS.set(gl, c); } return c; }
  /** the programs of a layer that is about to be made, compiled on the canvas it will use, without waiting for them */
  function precompile(canvas) {
    const gl = canvas.getContext('webgl2', CTX);
    if (!gl) throw new Error('no WebGL2 for the transforms');
    const K = gl.getExtension('KHR_parallel_shader_compile'), c = cacheOf(gl), list = [];
    for (const [vs, fs] of PAIRS()) { const key = vs + '\u0000' + fs; let e = c && c.get(key); if (!e) { e = startProg(gl, vs, fs); if (c) c.set(key, e); } list.push(e); }
    const lost = () => !!(gl.isContextLost && gl.isContextLost());
    return { parallel: !!K, get lost() { return lost(); }, done: () => lost() || !K || list.every((e) => gl.getProgramParameter(e.p, K.COMPLETION_STATUS_KHR)) };
  }

  function create(canvas, { width = 720, height = 1280, onLost = null } = {}) {
    canvas.width = width; canvas.height = height;
    const gl = canvas.getContext('webgl2', CTX);
    if (!gl) throw new Error('no WebGL2 for the transforms');
    // a lost context draws nothing (every call does nothing, no error): the page has to hear it at once (fix round 1, C1)
    let lostEv = false;
    const lostFn = (e) => { try { e.preventDefault(); } catch (x) { /* nothing to keep */ } lostEv = true; if (typeof onLost === 'function') { try { onLost(); } catch (x) { /* the page checks .lost too */ } } };
    try { canvas.addEventListener('webglcontextlost', lostFn); } catch (e) { /* .lost still reads the context */ }
    const cache = cacheOf(gl);
    const prog = (vs, fs) => {
      const key = vs + '\u0000' + fs; let e = cache && cache.get(key);
      if (!e) { e = startProg(gl, vs, fs); if (cache) cache.set(key, e); }
      if (!gl.getProgramParameter(e.p, gl.LINK_STATUS)) {
        const why = e.sh.map((x) => (gl.getShaderParameter(x, gl.COMPILE_STATUS) ? '' : gl.getShaderInfoLog(x))).join(' ').trim();
        if (cache) cache.delete(key);
        throw new Error(why ? 'transform shader: ' + why : 'transform program: ' + gl.getProgramInfoLog(e.p));
      }
      return e.p;
    };
    const P = prog(VS, FS), PS = prog(SVS, SFS), PP = prog(PVS, PFS);
    const uni = (p, names) => { const U = {}; for (const n of names) U[n] = gl.getUniformLocation(p, n); return U; };
    const COMMON_U = ['uOld', 'uNew', 'uNoise', 'uSide', 'uRes', 'uTime', 'uOpq', 'uSameBg', 'uSeed', 'uCo', 'uCn', 'uAud'];
    const U = uni(P, COMMON_U.concat(['uKind', 'uScan', 'uEmb', 'uPor', 'uSh', 'uTwist', 'uEnd']));
    const US = uni(PS, COMMON_U.concat(['uU', 'uIn', 'uC']));
    const quad = gl.createVertexArray(); gl.bindVertexArray(quad);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const qa = gl.getAttribLocation(P, 'a'); gl.enableVertexAttribArray(qa); gl.vertexAttribPointer(qa, 2, gl.FLOAT, false, 0, 0);
    const texOf = (repeat) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
      return t;
    };
    const T = { old: texOf(), new: texOf(), noise: texOf(true), small: texOf() };
    const Z4 = new Uint8Array(4), TS = { old: 4, new: 4 };          // (TS: the bytes each picture holds now)
    // the glow: the picture and its light are drawn into two pictures of their own (G.fs); the light goes small (a
    // quarter, an eighth of the size), is blurred, and the last pass lays it back. No framebuffer = no glow, as before.
    const G = { ok: false, wA: Math.max(1, Math.round(width / 4)), hA: Math.max(1, Math.round(height / 4)), wB: Math.max(1, Math.round(width / 8)), hB: Math.max(1, Math.round(height / 8)) };
    try {
      const tex = (w, h) => { const t = texOf(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return t; };
      const fb = (...ts) => {
        const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
        if (ts.length > 1) gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (!ok) throw new Error('glow framebuffer'); return f;
      };
      G.sc = tex(width, height); G.em = tex(width, height); G.fs = fb(G.sc, G.em);
      G.a1 = tex(G.wA, G.hA); G.a2 = tex(G.wA, G.hA); G.b1 = tex(G.wB, G.hB); G.b2 = tex(G.wB, G.hB);
      G.fa1 = fb(G.a1); G.fa2 = fb(G.a2); G.fb1 = fb(G.b1); G.fb2 = fb(G.b2);
      G.PD = prog(VS, DFS); G.PB = prog(VS, BFS); G.PC = prog(VS, CFS);
      G.UD = uni(G.PD, ['uSrc', 'uTx']); G.UB = uni(G.PB, ['uSrc', 'uDir']); G.UC = uni(G.PC, ['uScene', 'uBA', 'uBB', 'uNoise', 'uRes', 'uTime', 'uImp', 'uGain', 'uShake', 'uTint']);
      G.ok = true;
    } catch (e) { G.ok = false; G.err = String(e && e.message || e); }
    const NB = noise();
    gl.bindTexture(gl.TEXTURE_2D, T.noise); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NZ, NZ, 0, gl.RED, gl.UNSIGNED_BYTE, NB); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    function upload(which, src) {
      gl.bindTexture(gl.TEXTURE_2D, T[which]); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      TS[which] = Math.max(1, (src && src.width) | 0) * Math.max(1, (src && src.height) | 0) * 4;
    }
    /** the glow's pictures: big while a run draws, 1 x 1 between runs (fix round 1, I5) */
    function sizeG(big) {
      if (!G.ok) return;
      const spec = (t, w, h) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); };
      spec(G.sc, big ? width : 1, big ? height : 1); spec(G.em, big ? width : 1, big ? height : 1);
      for (const k of ['a1', 'a2']) spec(G[k], big ? G.wA : 1, big ? G.hA : 1);
      for (const k of ['b1', 'b2']) spec(G[k], big ? G.wB : 1, big ? G.hB : 1);
    }
    // the small picture of a face (its colours for the embers): drawn into a little framebuffer and read back once
    const fbo = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, T.small); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SMW, SMH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.small, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // the shards
    const SH = { vbo: gl.createBuffer(), vao: gl.createVertexArray(), n: 0, key: '' };
    gl.bindVertexArray(SH.vao); gl.bindBuffer(gl.ARRAY_BUFFER, SH.vbo);
    for (const [n, size, off] of [['aPos', 2, 0], ['aCen', 2, 8], ['aSd', 2, 16]]) { const l = gl.getAttribLocation(PS, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 24, off); }
    let mesh = null;
    function shards(face, seed) {
      const m = meshFor(width / height, face, seed);      // (made ahead while nothing runs: js/v9/face-tf-page.js; fix round 1, I4)
      if (SH.key === m.key) return;
      mesh = m.mesh;
      gl.bindVertexArray(SH.vao); gl.bindBuffer(gl.ARRAY_BUFFER, SH.vbo); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
      SH.n = mesh.length / 6; SH.key = m.key;
    }
    // sparks and embers: simulated here, drawn as points that only add light
    const E = { n: 0, x: new Float32Array(MAX), y: new Float32Array(MAX), vx: new Float32Array(MAX), vy: new Float32Array(MAX), age: new Float32Array(MAX), life: new Float32Array(MAX), size: new Float32Array(MAX), seed: new Float32Array(MAX),
      col: new Float32Array(MAX * 3), mode: new Uint8Array(MAX), tx: new Float32Array(MAX), ty: new Float32Array(MAX), ua: new Float32Array(MAX), sx: new Float32Array(MAX), sy: new Float32Array(MAX), us: new Float32Array(MAX), tc: new Float32Array(MAX * 3) };
    const buf = new Float32Array(MAX * 7), vbo = gl.createBuffer(), pva = gl.createVertexArray();
    gl.bindVertexArray(pva); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW);
    for (const [n, size, off] of [['aPos', 2, 0], ['aSize', 1, 8], ['aCol', 4, 12]]) { const l = gl.getAttribLocation(PP, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 28, off); }
    const uPRes = gl.getUniformLocation(PP, 'uRes');
    const S = { drawMs: 0, rnd: 4242, run: -1, lastU: 0, lastFront: null, side: null, homed: false, burst: {}, gathered: 0, aud: [0, 0, 0, 0], t: 0, cn: null, impRun: null, impT: 0, impStr: 1, brkT: null,
      holdK: 0, scanF: null, have: { old: true, new: true }, big: true };
    const rnd = () => { S.rnd = (S.rnd * 1664525 + 1013904223) >>> 0; return S.rnd / 4294967296; };
    const K = height / 1920;
    function spawn(o) {
      if (E.n >= MAX) return -1;
      const i = E.n++;
      E.x[i] = o.x; E.y[i] = o.y; E.vx[i] = o.vx || 0; E.vy[i] = o.vy || 0; E.age[i] = 0; E.life[i] = o.life; E.size[i] = o.size; E.seed[i] = rnd(); E.mode[i] = o.mode || 0; E.ua[i] = 9; E.us[i] = 0;
      E.col[i * 3] = o.r; E.col[i * 3 + 1] = o.g; E.col[i * 3 + 2] = o.b;
      return i;
    }

    // ---------------------------------------------------------------- the timings of each kind, from the sample's u
    // the impact goes on the engine's land point (TIMES[kind].land): with "land on the beat" it hits on the beat
    const ET = root.VTFaceTf && root.VTFaceTf.TIMES, LAND = {};
    for (const [k, v] of Object.entries({ scan: 0.5, embers: 0.55, shatter: 0.82, portal: 0.55 })) LAND[k] = ET && ET[k] && typeof ET[k].land === 'number' ? ET[k].land : v;
    const HOLDU = {};
    for (const [k, v] of Object.entries({ scan: 0, embers: 0.14, shatter: 0.11, portal: 0 })) HOLDU[k] = ET && ET[k] && typeof ET[k].hold === 'number' ? ET[k].hold : v;
    const scanFront = (u) => { const s = clamp(u / 0.84, 0, 1.25); return -0.06 + 1.2 * (s < 1 ? s * s * (3 - 2 * s) * 0.55 + s * 0.45 : 1 + (s - 1) * 0.6); };
    const burnOut = (u) => { const x = clamp((u - 0.13) / 0.7, 0, 1); return -0.03 + 0.85 * (0.6 * x + 0.4 * x * x * (3 - 2 * x)); };      // the burn (after the swap: the new face is under it), even over the field's range
    function portalR(u, co, cn) {
      const far = Math.max(...[[0, 0], [width / height, 0], [0, 1], [width / height, 1]].map(([x, y]) => Math.hypot(x - cn[0] * width / height, y - cn[1])));
      const ch = 1 - smooth(0.08, 0.2, u), open = smooth(0.12, 0.86, u) ** 1.35;
      return { R: 0.012 + 0.03 * smooth(0, 0.12, u) + (far + 0.12) * open, W: 0.022 + 0.035 * smooth(0.1, 0.5, u), ch, zoom: 1 + 0.28 * (1 - smooth(0.12, 0.82, u)) };
    }

    // ---------------------------------------------------------------- embers / sparks for each kind
    const fieldO = (qx, qy, co, sd) => { const r = Math.hypot((qx - co[0]) / 0.9, qy - co[1]) / 1.2; return nzAt(NB, qx * 1.6 + sd * 0.37, qy * 1.6 + sd * 0.61) * 0.45 + clamp(r, 0, 1) * 0.55; };
    // the small picture of a face (its colours for the embers): drawn into a little framebuffer, copied into a buffer of
    // its own on the GPU, and read a frame or two later when the GPU says it is done (never a wait in the frame)
    const RB = { old: { b: null, sync: null, px: null, asked: false }, new: { b: null, sync: null, px: null, asked: false } };
    function rbReset() { for (const k of ['old', 'new']) { const r = RB[k]; if (r.sync) { try { gl.deleteSync(r.sync); } catch (e) { /* gone with the context */ } } r.sync = null; r.px = null; r.asked = false; } }
    function ask(which) {
      const r = RB[which]; if (r.asked) return; r.asked = true;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SMW, SMH); gl.disable(gl.BLEND);
      gl.useProgram(P); bindCommon(U, S.side || {}, [0.5, 0.45, 0.2], [0.5, 0.45, 0.2], 0, 0);
      gl.uniform1i(U.uKind, which === 'old' ? 4 : 5); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!r.b) { r.b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.b); gl.bufferData(gl.PIXEL_PACK_BUFFER, SMW * SMH * 4, gl.STREAM_READ); }
      else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.b);
      gl.readPixels(0, 0, SMW, SMH, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      r.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    }
    /** the colours of the old / new face, or null while the GPU has not got there yet (the coloured bits wait for them) */
    function cols(which) {
      const r = RB[which]; if (r.px) return r.px; if (!r.sync) return null;
      if (gl.getSyncParameter(r.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return null;
      gl.deleteSync(r.sync); r.sync = null;
      const px = new Uint8Array(SMW * SMH * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      r.px = px; return px;
    }
    const colAt = (px, x, y) => { if (!px) return [0.9, 0.5, 0.3, 1]; const i = (Math.min(SMH - 1, Math.max(0, Math.floor((1 - y / height) * SMH))) * SMW + Math.min(SMW - 1, Math.max(0, Math.floor(x / width * SMW)))) * 4, a = px[i + 3] / 255; return a > 0.01 ? [px[i] / 255 / a, px[i + 1] / 255 / a, px[i + 2] / 255 / a, a] : [0, 0, 0, 0]; };
    function emitScan(s, co, cn) {
      const front = S.scanF != null ? S.scanF : scanFront(s.u), edge = (front - 0.03) * height;
      // the hold: the line has come down into the picture and crackles there (sparks off it), never a still frame
      if (S.holdK > 0.2) { const yl = front * height; for (let j = 0; j < 7; j++) spawn({ x: rnd() * width, y: yl + (rnd() - 0.5) * 8 * K, vx: (rnd() - 0.5) * 180 * K, vy: -(30 + rnd() * 200) * K, life: 0.3 + rnd() * 0.5, size: (1.3 + rnd() * 2.2) * K, r: 1, g: 0.4 + rnd() * 0.3, b: 0.12 }); }
      if (S.lastFront === null) S.lastFront = Math.min(edge, -0.02 * height);
      const y0 = S.lastFront, y1 = Math.max(y0, edge); S.lastFront = y1;
      if (y1 <= y0 || y0 > height * 1.05) return;
      const rows = Math.max(0, Math.min(y1, height) - Math.max(y0, 0)) / K, seeThrough = S.side && S.side.oldOpq === false;
      const n = Math.round(rows * 0.3);
      for (let j = 0; j < n; j++) spawn({ x: rnd() * width, y: y0 + rnd() * (y1 - y0) + (rnd() - 0.5) * 30 * K, vx: (rnd() - 0.5) * 220 * K, vy: -(40 + rnd() * 320) * K, life: 0.35 + rnd() * 0.7, size: (1.4 + rnd() * 2.6) * K, r: 1, g: 0.45 + rnd() * 0.3, b: 0.12 });
      // the old face breaks off at the seam: bits in its own colours, flung up through the line, burning out
      const po = cols('old');
      let want = po ? Math.round(rows * 1.1) : 0, made = 0;
      for (let k = 0; k < want * 4 && made < want; k++) {
        const x = rnd() * width, y = y0 + rnd() * (y1 - y0) + (4 + rnd() * 16) * K, c = colAt(po, x, y);
        if (c[3] < 0.2 && seeThrough) continue;
        const e = emberCol(c);
        spawn({ x, y, vx: (rnd() - 0.5) * 260 * K, vy: -(140 + rnd() * 420) * K, life: 0.4 + rnd() * 0.7, size: (1.8 + rnd() * 2.8) * K, mode: 1, r: e[0], g: e[1], b: e[2] });
        made++;
      }
      // ...and the new face forms out of bits that fly in and land on it just behind the line
      const pn = s.swapped && !s.hold ? cols('new') : null;
      if (pn) {
        want = Math.round(rows * 0.55); made = 0;
        for (let k = 0; k < want * 4 && made < want; k++) {
          const tx = rnd() * width, ty = y0 - (6 + rnd() * 50) * K; if (ty < 0) continue;
          const c = colAt(pn, tx, ty); if (c[3] * (0.25 + lumOf(c)) < 0.12) continue;
          const a = rnd() * 6.283, dist = (90 + rnd() * 230) * K;
          home(tx + Math.cos(a) * dist, ty - Math.abs(Math.sin(a)) * dist * 0.8 - 30 * K, tx, ty, s.u, Math.min(0.97, s.u + 0.05 + 0.07 * rnd()), [1, 0.45 + 0.3 * rnd(), 0.14], c, (1.4 + rnd() * 2) * K);
          made++;
        }
      }
      void co; void cn;
    }
    /** a bit that flies to (tx, ty) between u0 and u1, turning from its colour into the face's there (warmed), and flares as it lands */
    function home(x0, y0, tx, ty, u0, u1, col, c, size) {
      const i = spawn({ x: x0, y: y0, life: 30, size, mode: 2, r: col[0], g: col[1], b: col[2] }); if (i < 0) return;
      E.tx[i] = tx; E.ty[i] = ty; E.us[i] = u0; E.ua[i] = Math.max(u0 + 0.02, u1); E.sx[i] = x0; E.sy[i] = y0;
      E.tc[i * 3] = Math.min(1, c[0] * 0.55 + 0.5); E.tc[i * 3 + 1] = Math.min(1, c[1] * 0.55 + 0.22); E.tc[i * 3 + 2] = Math.min(1, c[2] * 0.5 + 0.06);
    }
    const lumOf = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    /** an ember's colour from a face's pixel: its own colour, heated (a dark pixel burns in the fire's colours) */
    const emberCol = (c) => { const hot = lumOf(c) < 0.18 ? 0.85 : 0.35; return [c[0] + (1 - c[0]) * hot, c[1] + (0.5 - c[1]) * hot, c[2] + (0.16 - c[2]) * hot]; };
    function emitEmbers(s, co, cn) {
      const sd = s.seed % 7, asp = width / height, seeThrough = S.side && S.side.oldOpq === false, po = cols('old');
      // the heat-up: a few embers rise off the face's bright parts (more while it holds: it seethes)
      if (s.u < 0.2 && po) {
        let n = 6 + Math.round(6 * S.holdK);
        for (let k = 0; k < n * 4 && n > 0; k++) {
          const x = (co[0] + (rnd() - 0.5) * 1.6 * co[2] / asp) * width, y = (co[1] + (rnd() - 0.5) * 2.2 * co[2]) * height, c = colAt(po, x, y);
          if (lumOf(c) < 0.25 || c[3] < 0.25) continue;
          const e = emberCol(c); spawn({ x, y, vx: (rnd() - 0.5) * 80 * K, vy: -(40 + rnd() * 120) * K, life: 1 + rnd(), size: (1.6 + rnd() * 2.2) * K, mode: 1, r: e[0], g: e[1], b: e[2] });
          n--;
        }
      }
      // the burn: embers come off the front, in the colours of what burns there
      const th0 = burnOut(S.lastU), th1 = burnOut(s.u);
      if (po && th1 > th0 && th1 > -0.02 && th0 < 1.1) {
        const want = Math.min(700, Math.round((th1 - th0) * 9000)); let made = 0;
        for (let k = 0; k < want * 8 && made < want; k++) {
          const x = rnd() * width, y = rnd() * height, b = fieldO(x / height, y / height, [co[0] * asp, co[1]], sd);
          if (b < th0 || b >= th1) continue;
          const c = colAt(po, x, y); if (seeThrough && c[3] < 0.25) continue;
          const e = emberCol(c);
          spawn({ x, y, vx: (rnd() - 0.5) * 140 * K, vy: -(70 + rnd() * 200) * K, life: 1.2 + rnd() * 1.6, size: (2 + rnd() * 3) * K, mode: 1, r: e[0], g: e[1], b: e[2] });
          made++;
        }
      }
      // gathering: from the middle of the burn on, embers fly onto the new face's bright parts and flare there
      const pn = s.u >= 0.42 && s.u < 0.88 && s.swapped && !s.hold ? cols('new') : null;
      if (pn) {
        for (let i = 0; i < E.n; i++) {
          if (E.mode[i] !== 1 || E.age[i] < 0.25 || rnd() > 0.04 || S.gathered >= 380) continue;
          let tx = 0, ty = 0, best = -1, c = null;
          for (let k = 0; k < 8; k++) {
            const x = (cn[0] + (rnd() - 0.5) * 1.5 * cn[2] / asp) * width, y = (cn[1] + (rnd() - 0.5) * 2.2 * cn[2]) * height;
            if (x < 0 || x >= width || y < 0 || y >= height) continue;
            const cc = colAt(pn, x, y), l = lumOf(cc) * cc[3]; if (l > best) { best = l; tx = x; ty = y; c = cc; }
          }
          if (!c || best < 0.12) continue;
          E.mode[i] = 2; E.tx[i] = tx; E.ty[i] = ty; E.us[i] = s.u; E.ua[i] = Math.min(0.97, s.u + 0.14 + 0.12 * rnd()); E.sx[i] = E.x[i]; E.sy[i] = E.y[i];
          E.life[i] = Math.max(E.life[i], E.age[i] + 2);
          E.tc[i * 3] = Math.min(1, c[0] * 0.55 + 0.5); E.tc[i * 3 + 1] = Math.min(1, c[1] * 0.55 + 0.22); E.tc[i * 3 + 2] = Math.min(1, c[2] * 0.5 + 0.06); S.gathered++;
        }
      }
    }
    /** sparks off the seams (vertices of the pieces' edges), away from (fx, fy) */
    function seamSparks(n, fx, fy, hot) {
      if (!mesh) return;
      for (let j = 0; j < n; j++) {
        const v = Math.floor(rnd() * (mesh.length / 6)) * 6, x = mesh[v] * width, y = mesh[v + 1] * height, dx = x - fx * width, dy = y - fy * height, l = Math.hypot(dx, dy) + 1;
        spawn({ x, y, vx: dx / l * (120 + rnd() * 520) * K + (rnd() - 0.5) * 160 * K, vy: dy / l * (80 + rnd() * 380) * K - rnd() * 200 * K, life: 0.3 + rnd() * 0.6, size: (1.4 + rnd() * 2.8) * K, r: 1, g: hot ? 0.5 + rnd() * 0.3 : 0.2 + rnd() * 0.25, b: hot ? 0.18 : 0.1 });
      }
    }
    /** a point on a seam (a corner of a piece), near the face (fx, fy, half height h) if it can */
    function seamPoint(fx, fy, h) {
      let best = null;
      for (let k = 0; k < 6; k++) {
        const v = Math.floor(rnd() * (mesh.length / 6)) * 6; if (mesh[v + 5] > 0.5) continue;
        const x = mesh[v], y = mesh[v + 1], d = Math.hypot((x - fx) * width / height, y - fy);
        if (!best || d < best[2]) best = [x * width, y * height, d];
        if (d < h * 1.2) break;
      }
      return best;
    }
    function emitShatter(s, co, cn) {
      if (!mesh) return;
      // the hold: the cracks spit sparks while the new face is being made
      if (S.holdK > 0.2 && rnd() < 0.6) seamSparks(3, co[0], co[1], true);
      // the break: sparks off the cracks, and glass dust in the old face's own colours that falls (as soon as they are read)
      if (!S.burst.break && s.u >= 0.12) { S.burst.break = true; S.brkT = S.t; seamSparks(500, co[0], co[1], true); }
      const po = S.burst.break && !S.burst.dust ? cols('old') : null;
      if (po) {
        S.burst.dust = true;
        const seeThrough = S.side && S.side.oldOpq === false;
        for (let j = 0, made = 0; j < 2400 && made < 700; j++) {
          const v = Math.floor(rnd() * (mesh.length / 6)) * 6, x = (mesh[v] + (rnd() - 0.5) * 0.03) * width, y = (mesh[v + 1] + (rnd() - 0.5) * 0.02) * height, c = colAt(po, x, y);
          if (seeThrough && c[3] < 0.25) continue;
          const dx = x - co[0] * width, dy = y - co[1] * height, l = Math.hypot(dx, dy) + 1, w = 0.85;
          spawn({ x, y, vx: dx / l * (60 + rnd() * 380) * K + (rnd() - 0.5) * 200 * K, vy: dy / l * (40 + rnd() * 260) * K - (60 + rnd() * 260) * K, life: 0.55 + rnd() * 0.7, size: (1.5 + rnd() * 2.6) * K, mode: 3, r: Math.min(1, c[0] * w + 0.14), g: Math.min(1, c[1] * w + 0.06), b: Math.min(1, c[2] * w + 0.03) });
          made++;
        }
      }
      // the new face gathers: bits stream into its seams and all arrive at the lock (the impact)
      const pn = s.swapped && !s.hold && s.u >= 0.4 && s.u < LAND.shatter - 0.06 ? cols('new') : null;
      if (pn) {
        for (let j = 0; j < 26; j++) {
          const sp = seamPoint(cn[0], cn[1], cn[2]); if (!sp) continue;
          const c = colAt(pn, sp[0], sp[1]), a = rnd() * 6.283, dist = (120 + rnd() * 260) * K;
          home(sp[0] + Math.cos(a) * dist, sp[1] + Math.sin(a) * dist, sp[0], sp[1], s.u, LAND.shatter - 0.025 * rnd(), [1, 0.42, 0.16], c, (1.3 + rnd() * 1.9) * K);
        }
      }
    }
    function emitPortal(s, cn) {
      const asp = width / height, P0 = portalR(s.u, null, cn), cx = cn[0] * width, cy = cn[1] * height, R = P0.R * height;
      if (P0.R > 1.6 || s.u > 0.95) return;
      // the old face is torn off just outside the ring, in its own colours, and sucked round into it
      const po = cols('old'), seeThrough = S.side && S.side.oldOpq === false;
      for (let j = 0, made = 0, want = po ? Math.min(150, Math.round(R * 0.3 / K * (1 - P0.ch))) : 0; j < want * 4 && made < want; j++) {
        const a = rnd() * 6.283, rr = R + (6 + rnd() * rnd() * 150) * K, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (x < 0 || x >= width || y < 0 || y >= height) continue;
        const c = colAt(po, x, y); if (seeThrough && c[3] < 0.25) continue;
        const e = emberCol(c), tv = (220 + rnd() * 420) * K, iv = (90 + rnd() * 260) * K;
        spawn({ x, y, vx: -Math.sin(a) * tv - Math.cos(a) * iv, vy: Math.cos(a) * tv - Math.sin(a) * iv, life: 0.22 + rnd() * 0.3, size: (1.6 + rnd() * 2.6) * K, mode: 1, r: e[0], g: e[1], b: e[2] });
        made++;
      }
      // ...and the new face forms out of the ring's fire: bits leave the ring and fly in to their place on it
      const pn = s.u < 0.8 && P0.R > 0.05 && s.swapped && !s.hold ? cols('new') : null;
      if (pn) {
        for (let j = 0, made = 0; j < 240 && made < 60; j++) {
          const a = rnd() * 6.283, rt = R * (0.35 + 0.6 * Math.sqrt(rnd())), tx = cx + Math.cos(a) * rt, ty = cy + Math.sin(a) * rt;
          if (tx < 0 || tx >= width || ty < 0 || ty >= height) continue;
          const c = colAt(pn, tx, ty); if (c[3] * (0.25 + lumOf(c)) < 0.12) continue;
          const b = a + (rnd() - 0.5) * 0.5;
          home(cx + Math.cos(b) * R, cy + Math.sin(b) * R, tx, ty, s.u, Math.min(0.95, s.u + 0.06 + 0.06 * rnd()), [1, 0.4 + 0.3 * rnd(), 0.14], c, (1.3 + rnd() * 1.8) * K);
          made++;
        }
      }
      const n = Math.min(180, Math.round(6 + R * 0.4 / K * (1 - 0.6 * P0.ch)));
      for (let j = 0; j < n; j++) {
        const a = rnd() * 6.283, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R; if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;
        const tv = (200 + rnd() * 500) * K, ov = (60 + rnd() * 260) * K;
        spawn({ x, y, vx: -Math.sin(a) * tv + Math.cos(a) * ov, vy: Math.cos(a) * tv + Math.sin(a) * ov, life: 0.25 + rnd() * 0.55, size: (1.3 + rnd() * 2.6) * K, r: 1, g: rnd() < 0.5 ? 0.12 + rnd() * 0.15 : 0.5 + rnd() * 0.35, b: 0.12 });
      }
      void asp;
    }
    function impactBurst(kind, co, cn, str) {
      const cx = cn[0] * width, cy = cn[1] * height, hh = cn[2] * height;
      if (kind === 'shatter') { seamSparks(Math.round(420 * str), cn[0], cn[1], false); return; }
      const n = Math.round(300 * str), R = kind === 'portal' ? portalR(S.lastU, co, cn).R * height : 0;
      for (let j = 0; j < n; j++) {
        const a = rnd() * 6.283, rr = kind === 'portal' ? R : Math.sqrt(rnd()) * hh * 0.85, x = cx + Math.cos(a) * rr * (kind === 'portal' ? 1 : 0.8), y = cy + Math.sin(a) * rr;
        if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;
        const v = (180 + rnd() * 620) * K;
        spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rnd() * 160 * K, life: 0.3 + rnd() * 0.5, size: (1.4 + rnd() * 2.4) * K, r: 1, g: 0.4 + rnd() * 0.4, b: 0.14 });
      }
    }
    function simulate(s, t, dt) {
      let w = 0, o = 0;
      const u = s ? s.u : 1, endF = 1 - smooth(0.88, 0.97, u);
      for (let i = 0; i < E.n; i++) {
        let age = E.age[i] + dt, life = E.life[i];
        if (age >= life) continue;
        const sd = E.seed[i], mode = E.mode[i];
        let x = E.x[i], y = E.y[i], vx = E.vx[i], vy = E.vy[i], r = E.col[i * 3], g = E.col[i * 3 + 1], b = E.col[i * 3 + 2], size = E.size[i] * 2.4, a = 1;
        if (mode === 2) {
          // flying home to its place on the new face; it flares there as the ignition reaches it, and goes out
          const span = Math.max(0.02, E.ua[i] - E.us[i]), k = clamp((u - E.us[i]) / span, 0, 1), e = k * k * (3 - 2 * k), wob = (1 - e) * 26 * K;
          x = E.sx[i] + (E.tx[i] - E.sx[i]) * e + Math.sin(t * 5 + sd * 60) * wob; y = E.sy[i] + (E.ty[i] - E.sy[i]) * e + Math.cos(t * 4 + sd * 40) * wob;
          const m = smooth(0.2, 1, k); r += (E.tc[i * 3] - r) * m; g += (E.tc[i * 3 + 1] - g) * m; b += (E.tc[i * 3 + 2] - b) * m;
          if (k >= 1) { life = Math.min(life, age + 0.08); size *= 1.6; }
          a = 0.75;
        } else if (mode === 3) {
          vy += 950 * K * dt; const drag = Math.exp(-dt * 1.1); vx *= drag; vy *= drag; x += vx * dt; y += vy * dt;
          a = Math.min(1, (1 - age / life) * 2.2) * (0.7 + 0.3 * Math.sin(t * 31 + sd * 70));
        } else {
          const calm = mode === 1 ? 0.55 : 1;
          vx += Math.sin(y * 0.011 / K + sd * 40 + t * 2.3) * 520 * K * dt * calm; vy += (Math.cos(x * 0.012 / K + sd * 31 + t * 1.9) * 300 - 230 - 160 * sd) * K * dt * calm * (mode === 1 ? 0.6 : 1);
          const drag = Math.exp(-dt * (mode === 1 ? 1.8 : 1.4)); vx *= drag; vy *= drag;
          x += vx * dt; y += vy * dt;
          const q = mode === 1 ? Math.min(1, age / 0.9) : age / life;
          if (mode === 1) { r = r + (1 - r) * 0.2 * (1 - q); g = g * (1 - 0.35 * q) + 0.25 * q * 0.5; b = b * (1 - 0.6 * q); a = Math.min(1, (life - age) / 0.25) * (0.85 + 0.15 * Math.sin(t * 22 + sd * 90)); }
          else { g *= 1 - 0.85 * q; b *= 1 - 0.7 * q; a = Math.min(1, (1 - q) * 2.2) * (0.75 + 0.25 * Math.sin(t * 22 + sd * 90)); }
        }
        E.x[w] = x; E.y[w] = y; E.vx[w] = vx; E.vy[w] = vy; E.age[w] = age; E.life[w] = life; E.size[w] = E.size[i]; E.seed[w] = sd; E.mode[w] = mode;
        E.tx[w] = E.tx[i]; E.ty[w] = E.ty[i]; E.ua[w] = E.ua[i]; E.sx[w] = E.sx[i]; E.sy[w] = E.sy[i]; E.us[w] = E.us[i];
        for (let c = 0; c < 3; c++) { E.col[w * 3 + c] = E.col[i * 3 + c]; E.tc[w * 3 + c] = E.tc[i * 3 + c]; }
        buf[o++] = x; buf[o++] = y; buf[o++] = size; buf[o++] = r; buf[o++] = g; buf[o++] = b; buf[o++] = a * endF;
        w++;
      }
      E.n = w;
      { const pT = s ? fxT(s.kind) : FX0; if (!pT.def) for (let k = 0; k < w; k++) { const q = k * 7, c = root.VTFxTune.light(pT, buf[q + 3], buf[q + 4], buf[q + 5]); buf[q + 2] *= pT.size; buf[q + 3] = c[0]; buf[q + 4] = c[1]; buf[q + 5] = c[2]; } }      // (fine controls: the sparks)
    }

    function bindCommon(Uq, side, co, cn, t, seed, hole = 1) {
      const asp = width / height;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.old); gl.uniform1i(Uq.uOld, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.new); gl.uniform1i(Uq.uNew, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T.noise); gl.uniform1i(Uq.uNoise, 2);
      gl.uniform4f(Uq.uSide, side.oldFlip ? 1 : 0, side.newFlip ? 1 : 0, S.have.old ? 1 : 0, S.have.new ? 1 : 0);
      gl.uniform2f(Uq.uRes, width, height); gl.uniform1f(Uq.uTime, t); gl.uniform3f(Uq.uOpq, side.oldOpq === false ? 0 : 1, side.newOpq === false ? 0 : 1, hole); gl.uniform1f(Uq.uSameBg, side.sameBg ? 1 : 0); gl.uniform1f(Uq.uSeed, seed % 7);
      gl.uniform3f(Uq.uCo, co[0] * asp, co[1], co[2]); gl.uniform3f(Uq.uCn, cn[0] * asp, cn[1], cn[2]);
      const A = S.aud; gl.uniform4f(Uq.uAud, A[0], A[1], A[2], A[3]);
    }

    function draw(F) {
      const b0 = performance.now(), s = F.s, t = F.t, dt = Math.min(0.1, Math.max(0, F.dt || 1 / 30)), side = F.side || {}, co = F.co || [0.5, 0.45, 0.22], cn = F.cn || co, au = F.au || null;
      S.side = side; S.t = t; S.cn = cn;
      if (!S.big) grow();
      S.have.old = !F.have || !!F.have[0]; S.have.new = !F.have || !!F.have[1];
      if (s && s.seed !== S.run) { S.run = s.seed; E.n = 0; S.lastU = 0; S.lastFront = null; rbReset(); S.homed = false; S.burst = {}; S.gathered = 0; S.impRun = null; S.brkT = null; S.holdK = 0; }
      // the hold (the new face is still being made): it eases in and out, and while it lasts the transform breathes (fix round 1, I2)
      S.holdK += ((s && s.hold ? 1 : 0) - S.holdK) * Math.min(1, dt / 0.15);
      // the music: the beat pulses the seams; the impact (at the land point) hits harder when the music is loud, on a kick, on a big hit
      const beat = au ? clamp(+au.beat || 0, 0, 1) : 0, bass = au ? clamp(+au.bass || 0, 0, 1) : 0, level = au ? clamp(+au.level || 0, 0, 1) : 0;
      let imp = 0;
      if (s) {
        const land = LAND[s.kind];
        if (land != null && s.dir !== -1 && S.impRun !== s.seed && S.lastU < land && s.u >= land) {
          S.impRun = s.seed; S.impT = t;
          S.impStr = clamp(0.8 + 0.3 * level + 0.3 * beat + (au && au.hitAt != null && t - au.hitAt < 0.25 ? 0.25 : 0), 0.8, 1.3);
          impactBurst(s.kind, co, cn, S.impStr);
        }
        if (S.impRun === s.seed) imp = S.impStr * Math.exp(-Math.max(0, t - S.impT) * 5) * (1 - smooth(0.9, 0.97, s.u));
      }
      S.aud[0] = s ? Math.max(beat, S.holdK * (0.4 + 0.35 * Math.sin(t * 6.3))) * (1 - smooth(0.88, 0.97, s.u)) : 0; S.aud[1] = bass; S.aud[2] = level; S.aud[3] = imp;
      S.scanF = s && s.kind === 'scan' ? scanFront(s.u) + S.holdK * (0.08 + 0.012 * Math.sin(t * 5.2)) : null;
      if (s) {
        if (s.kind === 'scan') emitScan(s, co, cn);
        else if (s.kind === 'embers') emitEmbers(s, co, cn);
        else if (s.kind === 'shatter') emitShatter(s, co, cn);
        else if (s.kind === 'portal') emitPortal(s, cn);
      }
      simulate(s, t, dt);
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.ok ? G.fs : null); gl.viewport(0, 0, width, height);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (s) {
        const kind = s.kind, u = s.u, seed = s.seed || 0;
        // what lies between the two faces (embers: the burnt holes, shatter: behind the shards) turns from the old face's
        // kind of page into the new one's (a hero on "transparent" to the opaque Mask: see-through -> warm dark, no pop)
        const o0 = side.oldOpq === false ? 0 : 1, n0 = side.newOpq === false ? 0 : 1;
        const hole = o0 + (n0 - o0) * (kind === 'embers' ? smooth(0.3, 0.75, u) : kind === 'shatter' ? smooth(0.1, 0.8, u) : 0.5);
        gl.useProgram(P); gl.bindVertexArray(quad); bindCommon(U, side, co, cn, t, seed, hole);
        gl.uniform1i(U.uKind, kind === 'scan' ? 0 : kind === 'embers' ? 1 : kind === 'shatter' ? 2 : 3);
        gl.uniform1f(U.uEnd, smooth(0.9, 1, u));
        if (kind === 'scan') { const post = u >= LAND.scan ? (u - LAND.scan) * 1.2 : -1; gl.uniform4f(U.uScan, S.scanF, post, 0.9 * (1 - smooth(0.85, 1, u)), 1 - smooth(0.88, 1, u)); }
        if (kind === 'embers') gl.uniform4f(U.uEmb, burnOut(u) + S.holdK * 0.012 * (0.5 + 0.5 * Math.sin(t * 4.1)), smooth(0, 0.12, u) * (1 - smooth(0.3, 0.6, u)), smooth(0.4, 0.7, u) * (1 - smooth(0.8, 1, u)), 0);
        if (kind === 'portal') { const R = portalR(u, co, cn); gl.uniform4f(U.uPor, R.R + S.holdK * 0.006 * (0.5 + 0.5 * Math.sin(t * 7.3)), R.W * (1 + 0.2 * S.aud[0]) * fxT('portal').size, R.ch, R.zoom); gl.uniform1f(U.uTwist, 0.9 * (1 - smooth(0.15, 0.8, u))); }
        if (kind === 'shatter') {
          shards(cn, seed);
          gl.uniform4f(U.uSh, 1 - smooth(0.1, 0.13, u), smooth(0.1, 0.13, u), 0.3 + 0.7 * smooth(0.75, 0.92, u), 0);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (kind === 'shatter' && SH.n) {
          gl.useProgram(PS); gl.bindVertexArray(SH.vao); bindCommon(US, side, co, cn, t, seed, hole);
          gl.uniform1f(US.uU, u + S.holdK * 0.0035 * Math.sin(t * 41)); gl.uniform3f(US.uC, cn[0] * width / height, cn[1], cn[2]);
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          if (s.swapped && u < 0.97) { gl.uniform1f(US.uIn, 1); gl.uniform3f(US.uC, cn[0] * width / height, cn[1], cn[2]); gl.drawArrays(gl.TRIANGLES, 0, SH.n); }
          if (u < 0.8) { gl.uniform1f(US.uIn, 0); gl.uniform3f(US.uC, co[0] * width / height, co[1], co[2]); gl.drawArrays(gl.TRIANGLES, 0, SH.n); }
          gl.disable(gl.BLEND);
        }
        S.lastU = u;
      }
      if (E.n) {
        gl.useProgram(PP); gl.bindVertexArray(pva); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, E.n * 7));
        gl.uniform2f(uPRes, width, height);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArrays(gl.POINTS, 0, E.n);
        gl.disable(gl.BLEND);
      }
      // the faces' colours (for the coloured bits): the old one at its first frame, the new one once it is whole (after
      // the hold), never both in one frame; read back a frame or two later
      if (s) {
        if (!RB.old.asked) { if (S.have.old) ask('old'); }
        else if (!RB.new.asked && s.swapped && !s.hold && S.have.new && s.u > (HOLDU[s.kind] || 0) + 1e-6) ask('new');
      }
      if (G.ok) post(s, t);
      S.drawMs += (performance.now() - b0 - S.drawMs) * 0.1;
    }
    /** every big picture down to 1 x 1 between runs (it holds a few hundred kB then, not tens of MB; fix round 1, I5) */
    function shrink() {
      if (!S.big) return; S.big = false;
      for (const k of ['old', 'new']) { gl.bindTexture(gl.TEXTURE_2D, T[k]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, Z4); TS[k] = 4; }
      sizeG(false); canvas.width = 1; canvas.height = 1; E.n = 0; rbReset();
    }
    function grow() { if (S.big) return; S.big = true; canvas.width = width; canvas.height = height; sizeG(true); }
    function mem() {
      const g = G.ok ? (S.big ? 2 * width * height + 2 * G.wA * G.hA + 2 * G.wB * G.hB : 6) * 4 : 0;
      return canvas.width * canvas.height * 4 * 2 + TS.old + TS.new + g + NZ * NZ + SMW * SMH * 4 * 3 + buf.byteLength + (mesh ? mesh.byteLength : 0);
    }
    /** the glow: the light made small and blurred (two sizes), then the last pass onto the page with the heat haze, the shockwave, the jolt */
    function post(s, t) {
      const u = s ? s.u : 1, endB = 1 - smooth(0.9, 0.98, u), imp = S.aud[3], beat = S.aud[0];
      gl.disable(gl.BLEND); gl.bindVertexArray(quad);
      const pass = (fbo, w, h, Pg, tex, set) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); gl.useProgram(Pg); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); set(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      pass(G.fa1, G.wA, G.hA, G.PD, G.em, () => { gl.uniform1i(G.UD.uSrc, 0); gl.uniform2f(G.UD.uTx, 1 / width, 1 / height); });
      pass(G.fa2, G.wA, G.hA, G.PB, G.a1, () => { gl.uniform1i(G.UB.uSrc, 0); gl.uniform2f(G.UB.uDir, 1.5 / G.wA, 0); });
      pass(G.fa1, G.wA, G.hA, G.PB, G.a2, () => { gl.uniform1i(G.UB.uSrc, 0); gl.uniform2f(G.UB.uDir, 0, 1.5 / G.hA); });
      pass(G.fb1, G.wB, G.hB, G.PD, G.a1, () => { gl.uniform1i(G.UD.uSrc, 0); gl.uniform2f(G.UD.uTx, 0.5 / G.wA, 0.5 / G.hA); });
      pass(G.fb2, G.wB, G.hB, G.PB, G.b1, () => { gl.uniform1i(G.UB.uSrc, 0); gl.uniform2f(G.UB.uDir, 2 / G.wB, 0); });
      pass(G.fb1, G.wB, G.hB, G.PB, G.b2, () => { gl.uniform1i(G.UB.uSrc, 0); gl.uniform2f(G.UB.uDir, 0, 2 / G.hB); });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height); gl.useProgram(G.PC);
      [G.sc, G.a1, G.b1, T.noise].forEach((tx, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx); });
      gl.uniform1i(G.UC.uScene, 0); gl.uniform1i(G.UC.uBA, 1); gl.uniform1i(G.UC.uBB, 2); gl.uniform1i(G.UC.uNoise, 3);
      gl.uniform2f(G.UC.uRes, width, height); gl.uniform1f(G.UC.uTime, t);
      const cn = S.cn || [0.5, 0.45, 0.2], age = s && S.impRun === s.seed ? Math.max(0, t - S.impT) : 9;
      gl.uniform4f(G.UC.uImp, cn[0], 1 - cn[1], 0.05 + age * 1.6, imp * 0.9);
      const fT = s ? fxT(s.kind) : FX0;      // (fine controls: the transform's glow x its strength, in its colour)
      gl.uniform3f(G.UC.uGain, (0.7 + 0.2 * beat) * (1 + 0.5 * imp) * endB * fT.strength, (0.5 + 0.15 * beat) * (1 + 0.6 * imp) * endB * fT.strength, 0.012 * endB);
      if (fT.rgb) { const m = Math.max(fT.rgb[0], fT.rgb[1], fT.rgb[2]) || 1; gl.uniform4f(G.UC.uTint, fT.rgb[0] / m, fT.rgb[1] / m, fT.rgb[2] / m, 0.75); } else gl.uniform4f(G.UC.uTint, 0, 0, 0, 0);
      // shatter: the picture jolts at the break and at the lock
      let sx = 0, sy = 0;
      if (s && s.kind === 'shatter') for (const at of [S.brkT, S.impRun === s.seed ? S.impT : null]) { if (at == null) continue; const a = t - at; if (a < 0 || a > 0.4) continue; const m = Math.exp(-a * 18) * 6 * endB; sx += Math.sin(a * 95) * m / width; sy += Math.cos(a * 77) * m * 0.7 / height; }
      gl.uniform2f(G.UC.uShake, sx, sy);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    return {
      canvas, width, height, upload, draw, shrink, grow,
      /** a new run: the last run's pictures and colours are gone (fix round 1, I3) */
      reset() {
        for (const k of ['old', 'new']) { gl.bindTexture(gl.TEXTURE_2D, T[k]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, Z4); TS[k] = 4; }
        rbReset(); E.n = 0; S.run = -1; S.holdK = 0;
      },
      /** every program and buffer once, unseen, so the first transform of a show costs what every later one does (ends shrunk) */
      warm() {
        try {
          grow();
          for (const kind of ['scan', 'embers', 'shatter', 'portal']) for (const u of [0.3, 0.6, 0.9]) draw({ s: { kind, u, seed: -2 - (u * 10 | 0), swapped: u > 0.5, hold: false }, t: u, dt: 1 / 30, side: {}, co: [0.5, 0.45, 0.22], cn: [0.5, 0.45, 0.22] });
          rbReset(); S.have.old = true; ask('old'); gl.finish(); cols('old');
        } catch (e) { /* a warm-up that fails changes nothing: the first transform then pays for it */ }
        E.n = 0; S.run = -1; S.drawMs = 0; SH.key = ''; rbReset();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        shrink();
        return true;
      },
      clear() { E.n = 0; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
      stats: () => ({ drawMs: S.drawMs, sparks: E.n, shards: SH.n / 3, glow: G.ok, glowErr: G.err || '', mem: mem(), big: S.big }),
      /** the context was lost (its event, or it says so): this layer draws nothing any more */
      get lost() { return lostEv || !!(gl.isContextLost && gl.isContextLost()); },
      destroy() {
        try { canvas.removeEventListener('webglcontextlost', lostFn); } catch (e) { /* no listener */ }
        rbReset(); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
      },
    };
  }
  root.VTFaceTfGL = { create, precompile, prepareShards, MAX_SPARKS: MAX, noiseBytes, nzAt, shardMesh, SOURCES: { VS, FS, SVS, SFS, PVS, PFS, DFS, BFS, CFS } };
})(typeof globalThis !== 'undefined' ? globalThis : self);
