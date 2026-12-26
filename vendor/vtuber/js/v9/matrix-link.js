// V9 MATRIX LINK: the second cable look of the Mask (tile 3 of his cables sheet: "Data Wires - Code Streams"; emerald
// green with teal, as shown on his sheet). It is the SHARED cable look (js/v9/mask-cables.js: the obsidian head, the
// specks, the eyes, the cable rig with its music and chat, the transform, the hype ranks) with its own parts, all in
// this file and js/v9/fx-matrix-link.js:
//   THE CODE RAIN behind him: columns of falling signs in four depths, from big blurred signs far off to sharp near
//     ones, each shifted by how far he moves (parallax); white-hot heads the bloom takes, a glow down every lit trail,
//     a green haze behind his head that breathes with the music, data motes drifting up (the head, the gear and the
//     wires hide it: it is drawn in the Mask's own scene, far behind). The level drives how fast it falls, the bass how
//     bright it is, every kick sends a bright line down through all of it and makes bands of it jump sideways, a drop
//     lights every sign.
//   HIS SHOULDERS: circuit traces on the bust, light running up them into his neck, a green rim, a kick a ring of light.
//   DATA WIRES instead of liquid cables: dark glossy wires with a slit of light down the middle in which bits run, lit
//     glass in places, a few all glass. Kicks, surges, taps and gifts travel on them exactly as on the other look (the rig).
//   THE GEAR is its own Blender model (tools/v9/blender_build_matrix_gear.py -> mask/v9/cables-matrix-gear.bin): a chrome
//     connector with a sleeve of lit glass on every socket, a ribbed tube from the crown, a spine with small lights, ear
//     ports. No crest, no headphones.
//   LINES ON HIS FACE (tools/v9/blender_bake_matrix.py face -> cables-matrix-face.png, canonical UV space, laid on his
//     live face): drawn contours that are always there, the wireframe of the face that shows where a scan line passes
//     and on a kick, circuit traces along which light runs, and signs of the code inside the scan line.
// HOW IT IS ADDED: one entry in VTMaskCables.LOOKS with `hooks` (the shared file calls them where a look may bring its
// own parts; a look without hooks, Quantum Flow, draws exactly as before: tests/v9-matrix.test.js). Loaded after
// js/v9/mask-cables.js. Without that file this one does nothing.
//   its files are fetched when this file loads on a page (VTMatrixLink.preload(), a promise); mask.setStyle('matrix') then
//   makes every program, picture and mesh at once (hooks.warm), and the look only comes in once that is done.
(function (root) {
  'use strict';
  const HERE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/js\/v9\/[^/]*$/, 'mask/v9/') : 'mask/v9/';
  const NAME = 'matrix';
  const LOOK = {
    label: 'Matrix Link', effect: 'matrix-link',
    a: [0.05, 1.55, 0.28], b: [0.08, 1.30, 0.92], eye: [0.22, 1.75, 0.46], eyeCore: [0.90, 1.0, 0.90], gem: [0.16, 1.60, 0.50], ring: [0.08, 1.45, 0.40],
    metal: [0.60, 0.74, 0.69], speck: [0.66, 1.0, 0.76],
    eyeX: 1.50, eyeY: 1.02, eyeTilt: 0.30,                  // (narrow slits, the outer corners raised: the stern look of his tile)
    tone: { shade: [0.0002, 0.0011, 0.0004], shade2: [0.0003, 0.0017, 0.0007], key: [0.62, 1.0, 0.74], accent: [0.55, 1.0, 0.90] },
    swatch: 'radial-gradient(circle at 50% 42%, #eafff0 0%, #2dff7a 18%, #0a5a2a 46%, #0bb89a 78%, #020805 100%)',
  };

  // ---------------------------------------------------------------- the wires (the shared tube mesh and its vertex program; this is how they are lit)
  // (countdown 2.0's sleep: the shared HEAD carries uDim and wakeK() where the countdown is merged (v9-int); where it is not,
  // the look declares them itself and sets uDim from X.dim, which is 1 there. Read exactly as Quantum Flow's tubes read them.)
  const DIM = (HEAD) => (/uniform float uDim;/.test(HEAD) ? HEAD : HEAD + `
  uniform float uDim;
  float wakeK() { return uDim * smoothstep(0.40, 0.85, uDim); }`);
  const CAB_FS = (HEAD) => DIM(HEAD) + `
  float mxSq(float x) { return x * x; }
  in vec3 vW, vN; in float vS; in vec4 vPar; in float vPk; in vec2 vA; out vec4 o; uniform int uPass;
  void main() {
    if (vS > uForm) discard;
    vec3 Nn = normalize(vN), Vv = normalize(uCam - vW), Rr = reflect(-Vv, Nn);
    float nv = clamp(dot(Nn, Vv), 0.0, 1.0), hue = vPar.x, sheath = step(1.5, hue); hue -= 2.0 * sheath;
    float c = vA.y, amber = 0.0;     // every tube is Matrix green (Dec 24 evening rule: the orange ones looked like a mistake)
    vec3 base = mix(mix(uColA, uColB, hue), vec3(1.45, 0.74, 0.10), amber), deep = mix(base, base * base / max(max(base.r, max(base.g, base.b)), 1e-3), 0.55), hot = mix(base, vec3(0.92, 1.0, 0.94), 0.50);
    float glow = vPar.y * (0.2 + 0.8 * uCharge) * (1.0 + 0.9 * uHype.y), surge = vPar.w, pk = min(vPk, 2.0);
    // where the wire is GLASS (lit from inside): a few pieces along it; a sheathed one is glass all the way
    float gl1 = smoothstep(0.80, 0.95, sin(vS * (7.0 + 3.0 * hash1(vec3(c, 1.0, 2.0))) + c * 2.4)), glass = max(sheath * 0.30, gl1 * 0.9);
    // the BITS that run in it: cells along the wire, each on or off, moving out from the head; a slower row the other way
    float run = vS * 150.0 - uFlowT * 9.0, cell = floor(run), fr = fract(run);
    float bit = step(0.46, hash1(vec3(cell, c, 3.0))) * smoothstep(0.06, 0.16, fr) * (1.0 - smoothstep(0.80, 0.92, fr));
    float run2 = vS * 60.0 + uFlowT * 3.0, bit2 = step(0.62, hash1(vec3(floor(run2), c, 5.0))) * step(0.2, fract(run2)) * step(fract(run2), 0.8);
    vec3 col;
    if (uPass == 0) {
      float mid = pow(nv, 2.6), slit = pow(nv, 26.0), wall = pow(1.0 - nv, 4.0);
      // a dark glossy wire: nothing but its edge light and two long streaks
      // (countdown 2.0, as on Quantum Flow: the wire's own light dims with uDim while the Mask sleeps, what travels on it does
      // not; the streaks and the blips are gone while it sleeps (wakeK). Without a countdown uDim = wakeK = 1.)
      col = (vec3(0.0025, 0.0045, 0.0035) + deep * wall * (0.02 + 0.20 * glow)) * uDim;     // (an unlit wire is a dark wire)
      float sp1 = pow(max(dot(Rr, normalize(vec3(-0.45, 0.70, 0.55))), 0.0), 60.0), sp2 = pow(max(dot(Rr, normalize(vec3(0.55, 0.45, 0.70))), 0.0), 80.0);
      col += vec3(0.86, 1.0, 0.92) * (sp1 * 0.55 + sp2 * 0.40) * (0.35 + 0.35 * glow) * wakeK();
      // the slit of light down its middle, and the bits in it
      col += hot * slit * (0.10 + 1.9 * bit + 0.7 * bit2) * (0.20 + glow) * uDim;
      // glass: the look's colour, deep, brighter in the middle, a bright wall
      col += glass * (deep * (0.04 + 0.48 * mid) * (0.30 + glow) * (0.55 + 0.45 * bit) + deep * wall * 0.9 * (0.3 + glow) + hot * pow(nv, 40.0) * 0.9 * glow) * uDim;
      // what travels: a kick's packet, a surge
      col += hot * (pk * (0.4 + 1.9 * mid) + surge * (0.22 + 1.15 * mid));
      // blips: single cells that light for an instant (the highs)
      float bl = step(0.988 - 0.02 * uHigh - 0.03 * uHype.x, hash1(vec3(floor(vS * 90.0), c, floor(uTime * 9.0))));
      col += vec3(0.85, 1.0, 0.90) * bl * mid * 1.6 * (0.3 + glow) * wakeK();
    } else {
      float a = pow(nv, 1.5);
      col = deep * a * a * (0.022 * glow * (0.30 + glass + 0.8 * bit) * uDim + 0.20 * pk + 0.12 * surge);
      // the edge of the glass: a thin bright line
      col += glass * mix(base, vec3(1.0), 0.4) * (exp(-mxSq((nv - 0.42) / 0.10)) * 0.10 * (0.4 + glow)) * uDim;
    }
    o = vec4(col * uGain, 1.0);
  }`;

  /** the shared tube program's vertex part, made a WIRE: thinner, and even along its length (the liquid cables are lumpy). The shared text is not changed; if it no longer has these numbers it is used as it is. */
  const wireVS = (src) => { const a = 'float r = par.z * 0.85 * taper * lump', b = 'float lump = 1.0 + 0.30 * sin('; return src.includes(a) && src.includes(b) ? src.replace(a, 'float r = par.z * mix(0.44, 0.74, smoothstep(0.036, 0.056, par.z)) * taper * lump').replace(b, 'float lump = 1.0 + 0.03 * sin(') : src; };

  // ---------------------------------------------------------------- the code rain (one triangle over the picture, far behind everything)
  const RAIN_VS = `#version 300 es
  precision highp float; out vec2 vQ;
  void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vQ = p; gl_Position = vec4(p * 2.0 - 1.0, 0.9995, 1.0); }`;
  const RAIN_FS = `#version 300 es
  precision highp float; in vec2 vQ; out vec4 o;
  uniform sampler2D uGlyph; uniform float uFlip; uniform vec2 uGrid, uRes, uNeck; uniform vec3 uColA, uColB; uniform vec4 uKickA, uKickB, uHead;
  uniform float uT, uFall, uK, uBass, uBeat, uSurge, uHasTex, uGold, uRun;
  float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float mxSq(float x) { return x * x; }
  // one depth of the rain: cols columns across the picture; a sign is 2 wide : 3 high. soft = 1: out of focus (far, big, blurred)
  vec3 layer(vec2 q, float cols, float seed, float dens, float speed, float tail, float ka, float soft) {
    float rows = cols * (uRes.y / uRes.x) / 1.45, cx = floor(q.x * cols), y = (1.0 - q.y) * rows, r = floor(y);
    float ha = h1(vec2(cx, seed)), hb = h1(vec2(cx, seed + 7.0)), hc = h1(vec2(cx, seed + 13.0));
    if (ha > dens) return vec3(0.0);
    // the head of the column: it falls a whole sign at a time, and starts again above the picture
    float span = rows + tail + 6.0 + 30.0 * hc, head = floor(mod(uFall * speed * (0.45 + 0.9 * hb) + hc * 97.0, span)) - 3.0, d = head - r;
    float tl = tail * (0.5 + hb), dc = head + 0.5 - y;
    if (dc < -2.0 || dc > tl + 1.0) return vec3(0.0);
    vec2 lc = fract(vec2(q.x * cols, y));
    float lit = exp(-max(d, 0.0) / (tl * 0.38)), first = step(abs(d), 0.5), on = step(0.0, d) * step(d, tl);
    // which sign: it changes now and then (faster near the head)
    float gi = floor(h1(vec2(cx * 3.1 + seed, r * 1.7 + floor(uT * (0.6 + 2.6 * h1(vec2(r, cx))) + ha * 9.0))) * uGrid.x * uGrid.y);
    vec2 uv = (vec2(mod(gi, uGrid.x), floor(gi / uGrid.x)) + vec2(mix(lc.x, 1.0 - lc.x, uFlip), lc.y) * 0.92 + 0.04) / uGrid;
    float g = mix(step(0.2, lc.x) * step(lc.x, 0.8) * step(0.15, lc.y) * step(lc.y, 0.85), mix(texture(uGlyph, uv).r, textureLod(uGlyph, uv, 2.0).r * 1.6, soft), uHasTex) * on;
    // the glow round it: a soft streak down the lit trail, a halo round the head (it spills a little below it)
    float hx = lc.x - 0.5, prof = exp(-hx * hx * (soft > 0.5 ? 5.0 : 11.0));
    float halo = prof * (0.50 * exp(-dc * dc * 0.8) + 0.12 * exp(-max(dc, 0.0) / (tl * 0.30)) * step(-0.5, dc));
    // (ka: a kick's bright line running down through the whole rain; a drop: every sign lights)
    vec3 c = mix(uColA, uColB, step(0.70 - 0.5 * abs(q.x - 0.5), h1(vec2(cx, seed + 3.0))));     // (more teal toward the sides, as on his tile)
    c = mix(c, vec3(1.6, 0.95, 0.30), uGold * step(0.5, hb));
    vec3 sg = mix(c * (0.30 + 0.70 * lit), vec3(0.85, 1.0, 0.88) * 2.5, first * 0.9);         // (the head is white hot: the bloom takes it)
    return (sg * g * (lit + 1.6 * ka + 0.9 * uSurge) + c * halo * (0.30 + 0.9 * ka)) * (0.55 + 0.75 * uBass);
  }
  // his body below the bust (its lathe ends 4.6 below his neck; he goes on down out of the picture): dark, the same circuit
  // traces as on his shoulders with light running up them, a rim of light down his sides, a kick's ring
  vec3 bodyLit(vec2 bq, float dn, float bw) {
    vec2 p = vec2(bq.x, dn) / 0.125, c = floor(p), f = fract(p);
    float col = step(0.42, h1(vec2(c.x, 5.0))), run = step(0.20, h1(vec2(c.x, floor(c.y / 3.0) + 71.0)));
    float wv = 1.0 - smoothstep(0.04, 0.11, abs(f.x - 0.5)), wh = 1.0 - smoothstep(0.04, 0.11, abs(f.y - 0.5));
    float tr = max(col * run * wv, wh * (step(0.5, f.x) * step(0.78, h1(c + 11.3)) + step(f.x, 0.5) * step(0.78, h1(c - vec2(1.0, 0.0) + 11.3))));
    float rc = length(f - 0.5), pad = col * step(0.80, h1(c + 13.7)) * ((1.0 - smoothstep(0.19, 0.27, rc)) - 0.7 * (1.0 - smoothstep(0.07, 0.13, rc)));
    float ph = fract(-p.y * 0.11 - uRun + h1(vec2(c.x, 2.0)) * 7.0), pulse = pow(ph, 14.0) + 0.6 * pow(ph, 60.0);
    float kick = uKickA.y * exp(-mxSq((dn - uKickA.x * 5.0) / 0.30)) * exp(-uKickA.x * 1.2) + uKickB.y * exp(-mxSq((dn - uKickB.x * 5.0) / 0.30)) * exp(-uKickB.x * 1.2);
    float edge = 1.0 - smoothstep(0.0, 0.16, bw - abs(bq.x));
    vec3 hot = vec3(0.85, 1.0, 0.88);
    vec3 cl = uColA * tr * (0.06 + 0.16 * uBass + 0.12 * uBeat + 1.4 * kick + 0.5 * uSurge) + hot * tr * pulse * (0.9 + 1.2 * uBass) * col * run;
    cl += uColB * pad * (0.16 + 0.55 * uBeat + 1.6 * kick) + mix(uColA, uColB, 0.5) * edge * (0.12 + 0.22 * uBass + 0.6 * kick);
    return (cl + vec3(0.0004, 0.0010, 0.0006)) * 0.60 * (1.0 - 0.78 * smoothstep(4.6, 8.0, dn));      // (at the bust's edge as bright as its traces there, then into the dark: the eye stays on his face and hands)
  }
  void main() {
    vec2 q = vQ, px = q * uRes;
    // his body (it follows him): the bust as it is seen, a lathe from his neck down; the rain is darker round it
    vec2 bq = (px - uNeck * uRes) / uHead.z; float dn = -bq.y, bw = 0.62 + 2.4 * smoothstep(0.9, 2.2, dn);
    float body = (1.0 - smoothstep(-0.05, 0.40, abs(bq.x) - bw)) * smoothstep(-0.3, 0.2, dn);
    if (abs(bq.x) < bw && dn > 4.45) { o = vec4(bodyLit(bq, dn, bw) * uK, 1.0); return; }        // (below the bust: his body goes on)
    if (abs(bq.x) < bw - 0.45 && dn > 0.5) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }          // (inside the bust: hidden anyway)
    float yy = 1.0 - q.y, ka = uKickA.y * exp(-mxSq((yy - uKickA.x * 1.5) / 0.055)) * exp(-uKickA.x * 1.6) + uKickB.y * exp(-mxSq((yy - uKickB.x * 1.5) / 0.055)) * exp(-uKickB.x * 1.6);
    // a kick: bands of the rain jump sideways for an instant (a glitch)
    float kk = max(uKickA.y * exp(-uKickA.x * 8.0), uKickB.y * exp(-uKickB.x * 8.0)), bn = floor(q.y * 38.0), ft = floor(uT * 24.0);
    vec2 gq = q + vec2((h1(vec2(bn, ft + 5.0)) - 0.5) * 0.06 * kk * step(0.78, h1(vec2(bn, ft))), 0.0);
    // four depths, each shifted by how far he has moved (parallax: the nearer, the more)
    vec2 par = uHead.xy - vec2(0.5, 0.62);
    vec3 c = layer(gq - par * 0.006 + vec2(0.21, 0.0), 13.0, 91.0, 0.55, 5.0, 9.0, ka, 1.0) * 0.26
           + layer(gq - par * 0.014, 104.0, 61.0, 0.90, 7.0, 54.0, ka, 0.0) * 0.32
           + layer(gq - par * 0.032 + vec2(0.011, 0.0), 68.0, 31.0, 0.86, 14.0, 44.0, ka, 0.0) * 0.66
           + layer(gq - par * 0.065, 44.0, 1.0, 0.76, 10.0, 30.0, ka, 0.0);
    // (it is a backdrop: darker toward the middle, where he is, and round his body)
    vec2 m = (q - vec2(uHead.x, uHead.y - 0.06)) / vec2(0.48, 0.52); c *= (0.70 + 0.30 * smoothstep(0.10, 0.9, dot(m, m))) * (1.0 - 0.88 * body);
    // a green haze behind his head that breathes with the music, a teal mist low down
    vec2 hd = (px - uHead.xy * uRes) / uHead.z;
    c += mix(uColA, uColB, 0.30) * (0.020 + 0.040 * uBass + 0.040 * uBeat + 0.10 * uSurge) * exp(-dot(hd, hd) * 0.11) * (0.85 + 0.15 * sin(uT * 1.3));
    c += uColB * 0.022 * (1.0 + uBass) * (1.0 - smoothstep(0.0, 0.42, q.y)) * (1.0 - 0.7 * body);
    // data motes drifting up through it (each one blinks)
    vec2 mq = (px - par * uRes * 0.05) / (uRes.x / 22.0) - vec2(0.0, uT * 0.55), mc = floor(mq), mf = fract(mq) - 0.5;
    float hm = h1(mc + 0.37);
    if (hm > 0.80) {
      vec2 mo = (vec2(h1(mc + 1.7), h1(mc + 4.1)) - 0.5) * 0.55 + vec2(0.10 * sin(uT * 0.9 + hm * 40.0), 0.0), dm = mf - mo;
      float sq = max(abs(dm.x), abs(dm.y)), tw = 0.5 + 0.5 * sin(uT * (1.5 + 3.0 * hm) + hm * 60.0);
      c += mix(uColB, vec3(0.8, 1.0, 0.9), step(0.95, hm)) * ((1.0 - smoothstep(0.020, 0.045, sq)) * (0.6 + 2.2 * tw) + exp(-dot(dm, dm) * 70.0) * 0.18) * (0.5 + 0.8 * uBass) * (1.0 - 0.9 * body);
    }
    o = vec4(c * uK, 1.0);
  }`;

  // ---------------------------------------------------------------- his shoulders: circuit traces on the bust, light running up them into his neck
  const BUST_VS = (HEAD) => HEAD + `
  in vec3 aPos, aNrm; out vec3 vW, vN, vL;
  void main() { vec4 w = uModel * vec4(aPos, 1.0); vW = w.xyz; vL = aPos; vN = mat3(uModel) * aNrm; gl_Position = uViewProj * w; }`;
  const BUST_FS = (HEAD) => HEAD + `
  float mxSq(float x) { return x * x; }
  in vec3 vW, vN, vL; out vec4 o; uniform vec4 uKickA, uKickB; uniform float uRun;
  float on(vec2 c, float s, float k) { return step(k, hash1(vec3(c, s))); }
  void main() {
    // its own map on the bust (a lathe round x = 0, z = -0.98, from his neck at y = -1.2 down): round it and down it
    float dn = -1.2 - vL.y, rad = length(vec2(vL.x, vL.z + 0.98)), an = atan(vL.x, vL.z + 0.98);
    vec2 p = vec2(an * max(rad, 0.6), dn) / 0.125, c = floor(p), f = fract(p);
    // traces: runs down columns (broken now and then), joined sideways here and there; pads where a run ends
    float col = on(vec2(c.x, 0.0), 5.0, 0.42), run = on(vec2(c.x, floor(c.y / 3.0)), 7.0, 0.20);
    float wv = (1.0 - smoothstep(0.04, 0.11, abs(f.x - 0.5))), wh = (1.0 - smoothstep(0.04, 0.11, abs(f.y - 0.5)));
    float tr = col * run * wv;
    tr = max(tr, wh * (step(0.5, f.x) * on(c, 11.0, 0.78) + step(f.x, 0.5) * on(c - vec2(1.0, 0.0), 11.0, 0.78)));
    float rc = length(f - 0.5), pad = col * on(c, 13.0, 0.80) * ((1.0 - smoothstep(0.19, 0.27, rc)) - 0.7 * (1.0 - smoothstep(0.07, 0.13, rc)));
    // light running up the traces into his neck, faster with the music
    float ph = fract(-p.y * 0.11 - uRun + hash1(vec3(c.x, 2.0, 1.0)) * 7.0), pulse = pow(ph, 14.0) + 0.6 * pow(ph, 60.0);
    // a kick: a ring of light down his chest from the neck
    float kick = 0.0;
    kick += uKickA.y * exp(-mxSq((dn - uKickA.x * 5.0) / 0.30)) * exp(-uKickA.x * 1.2);
    kick += uKickB.y * exp(-mxSq((dn - uKickB.x * 5.0) / 0.30)) * exp(-uKickB.x * 1.2);
    vec3 nn = normalize(vN); float nv = min(abs(dot(nn, normalize(uCam - vW))), 1.0), rim = pow(1.0 - nv, 3.0);
    vec3 hot = vec3(0.85, 1.0, 0.88);
    vec3 cl = uColA * tr * (0.06 + 0.16 * uBass + 0.12 * uBeat + 1.4 * kick + 0.5 * uSurge) + hot * tr * pulse * (0.9 + 1.6 * uLevel) * col * run;
    cl += uColB * pad * (0.16 + 0.55 * uBeat + 1.6 * kick) + mix(uColA, uColB, 0.5) * rim * (0.20 + 0.30 * uBass + 0.6 * kick) * smoothstep(0.2, 1.0, dn);
    cl *= smoothstep(-0.1, 0.5, dn) * (0.60 + 0.40 * (1.0 - smoothstep(1.2, 5.0, dn))) * smoothstep(0.55, 1.0, uForm) * (0.12 + 0.88 * uCharge);
    o = vec4(cl * uGain, 1.0);
  }`;

  // ---------------------------------------------------------------- the lines on his face (his live face mesh again, a hair in front of the obsidian)
  const FACE_VS = (HEAD) => HEAD + `
  in vec3 aPos, aNrm; in vec2 aUv; out vec3 vW, vN; out vec2 vUv;
  void main() { vec4 w = uModel * vec4(aPos + aNrm * 0.006, 1.0); vW = w.xyz; vN = mat3(uModel) * aNrm; vUv = aUv; gl_Position = uViewProj * w; }`;
  const FACE_FS = (HEAD) => HEAD + `
  in vec3 vW, vN; in vec2 vUv; out vec4 o; uniform sampler2D uFaceTex, uGlyph; uniform float uFlip; uniform vec2 uGrid; uniform float uHasTex, uScanT; uniform vec2 uKick[4];
  void main() {
    vec3 m = texture(uFaceTex, vUv).rgb;                                    // r = the drawn contours, g = the wireframe, b = circuit traces
    float nv = clamp(dot(normalize(vN), normalize(uCam - vW)), 0.0, 1.0);
    // the scan line: it passes down his face every few seconds; behind it the wireframe shows and fades
    float ph = fract(uScanT), sy = ph * 1.5 - 0.15, d = vUv.y - sy, scan = exp(-d * d * 900.0), wake = step(d, 0.0) * exp(d * 7.0);
    // a kick: a ring of wireframe that spreads from between the eyes
    float ring = 0.0, r = length((vUv - vec2(0.5, 0.42)) * vec2(1.0, 0.85));
    for (int i = 0; i < 4; i++) { float x = (r - uKick[i].x * 1.1) / 0.06; ring += uKick[i].y * exp(-x * x) * exp(-uKick[i].x * 3.0); }
    // light that runs along the traces
    float run = pow(0.5 + 0.5 * sin((vUv.y * 5.0 + abs(vUv.x - 0.5) * 3.0) * 21.0 - uTime * 3.4), 10.0);
    // signs of the code inside the scan line (the code is ON him for an instant)
    vec2 gq = vUv * vec2(34.0, 23.0), gc = floor(gq); float gi = floor(hash1(vec3(gc, floor(uTime * 6.0))) * uGrid.x * uGrid.y);
    float sg = texture(uGlyph, (vec2(mod(gi, uGrid.x), floor(gi / uGrid.x)) + vec2(mix(fract(gq.x), 1.0 - fract(gq.x), uFlip), fract(gq.y)) * 0.92 + 0.04) / uGrid).r * uHasTex * step(0.55, hash1(vec3(gc, 4.0)));
    vec3 hot = vec3(0.86, 1.0, 0.90);
    vec3 col = uColA * m.r * (0.13 + 0.22 * uBeat + 0.12 * uBass + 0.8 * uSurge + 0.8 * scan);
    col += mix(uColA, uColB, 0.45) * m.g * (0.003 + 0.20 * wake + 0.9 * scan + 0.40 * ring + 0.30 * uSurge + 0.10 * uHype.x);
    col += uColB * m.b * (0.025 + 0.55 * run + 0.5 * ring + 0.2 * uHigh) + hot * m.b * run * 0.25;
    col += hot * sg * (0.9 * scan + 0.22 * wake * wake + 0.5 * uSurge);
    col *= smoothstep(0.05, 0.40, nv) * smoothstep(0.55, 1.0, uForm) * (0.12 + 0.88 * uCharge);
    o = vec4(col * uGain, 1.0);
  }`;

  // ---------------------------------------------------------------- the files (fetched once per page; a test may give them)
  const FILES = { asked: null, done: false, meta: null, gear: null, glyphs: null, face: null, cube: null, hand: null, failed: '' };
  function preload() {
    if (FILES.asked) return FILES.asked;
    if (typeof fetch !== 'function' || typeof Image === 'undefined') { FILES.done = true; return (FILES.asked = Promise.resolve(FILES)); }      // (no page: what a test gave)
    const fail = (e) => { FILES.failed = String(e && e.message ? e.message : e); };
    const json = (f) => fetch(HERE + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
    const picture = (key, f) => new Promise((res) => { const im = new Image(); im.onload = () => { FILES[key] = im; res(); }; im.onerror = () => { fail(new Error(f + ' missing')); res(); }; im.src = HERE + f; });
    const a = json('cables-matrix.json').then((meta) => { FILES.meta = meta; return Promise.all(['glyphs', 'face', 'cube'].filter((k) => meta[k]).map((k) => picture(k, meta[k].file))); }).catch(fail);
    const b = Promise.all([json('cables-matrix-gear.json'), fetch(HERE + 'cables-matrix-gear.bin').then((r) => { if (!r.ok) throw new Error('cables-matrix-gear.bin ' + r.status); return r.arrayBuffer(); })])
      .then(([meta, buf]) => { FILES.gear = { meta, buf }; }).catch(fail);
    // (the hands are the shared modelled hand: mask/v9/cables-hand.bin)
    const c = Promise.all([json('cables-hand.json'), fetch(HERE + 'cables-hand.bin').then((r) => { if (!r.ok) throw new Error('cables-hand.bin ' + r.status); return r.arrayBuffer(); })]).then(([meta, buf]) => { FILES.hand = { meta, buf }; }).catch(fail);
    return (FILES.asked = Promise.all([a, b, c]).then(() => { FILES.done = true; return FILES; }));
  }
  /** a test (or a page that already has them) gives the files: { meta, gear: { meta, buf }, glyphs / face / cube: { w, h, d } } */
  function give(o) { Object.assign(FILES, o || {}); FILES.done = true; if (!FILES.asked) FILES.asked = Promise.resolve(FILES); return FILES; }

  // ---------------------------------------------------------------- what one Mask (one graphics context) holds of it
  const STATE = new WeakMap();
  function state(G) {
    let s = STATE.get(G);
    if (!s) { s = { tex: {}, gear: null, cab: undefined, rain: null, face: null, faceFor: null, empty: null, scan: 0, lastT: null, drawn: { gear: 0, rain: 0, face: 0, bust: 0 }, bust: null, bustVao: null, run: 0, hd: null }; STATE.set(G, s); }
    return s;
  }
  /** a picture of FILES as a texture of this Mask (null until it has come). Shared with the hand effect. */
  function texture(G, key) {
    const s = state(G), gl = G.gl, src = FILES[key];
    if (s.tex[key] !== undefined || !src) return s.tex[key] || null;
    try {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (src.d) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, src.w, src.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(src.d.buffer, src.d.byteOffset, src.d.byteLength));
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, key === 'face' ? 1.0 : 2.0);
      s.tex[key] = t;
    } catch (e) { FILES.failed = String(e && e.message ? e.message : e); s.tex[key] = null; }
    return s.tex[key];
  }
  const grid = () => (FILES.meta && FILES.meta.glyphs ? [FILES.meta.glyphs.cols, FILES.meta.glyphs.rows] : [8, 6]);

  // ---------------------------------------------------------------- where he is: the bust's transform (as mask-cables.js draws it: calmed), a point as seen (0..1)
  function calmed(model) {
    const M4 = root.VTMaskGL && root.VTMaskGL.M4, s0 = Math.hypot(model[0], model[1], model[2]) || 1, R = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[r * 3 + c] = (r === c ? 0.68 : 0) + 0.32 * model[c * 4 + r] / s0;
    let l = Math.hypot(R[0], R[3], R[6]) || 1; R[0] /= l; R[3] /= l; R[6] /= l; const d = R[0] * R[1] + R[3] * R[4] + R[6] * R[7]; R[1] -= d * R[0]; R[4] -= d * R[3]; R[7] -= d * R[6];
    l = Math.hypot(R[1], R[4], R[7]) || 1; R[1] /= l; R[4] /= l; R[7] /= l; R[2] = R[3] * R[7] - R[6] * R[4]; R[5] = R[6] * R[1] - R[0] * R[7]; R[8] = R[0] * R[4] - R[3] * R[1];
    const t = [model[12], model[13], model[14]];
    return M4 ? M4.trs(R, s0, t) : new Float32Array([R[0] * s0, R[3] * s0, R[6] * s0, 0, R[1] * s0, R[4] * s0, R[7] * s0, 0, R[2] * s0, R[5] * s0, R[8] * s0, 0, t[0], t[1], t[2], 1]);
  }
  function seen(vp, m, x, y, z) {
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const w = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15] || 1;
    return [(vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12]) / w * 0.5 + 0.5, (vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13]) / w * 0.5 + 0.5];
  }

  // ---------------------------------------------------------------- its parts, each made once (warm makes them all at the pick)
  // Each part is made in a try: one that fails is tried ONCE, warned once, and from then on that part alone is left out (its
  // field is false); the stock part stands in where there is one (the shared gear, the shared wires, the drawn hand).
  const WARNED = {};
  function trouble(part, e) {
    const m = String(e && e.message ? e.message : e).slice(0, 300); FILES.failed = m;
    if (!WARNED[part]) { WARNED[part] = true; if (typeof console !== 'undefined' && console.warn) console.warn('Matrix Link: its ' + part + ' failed, it is left out (' + m + ')'); }
  }
  /** its own Blender gear (its VAO keeps the shared solid program's attributes). false = failed; null = its file has not come */
  function makeGear(G, P) {
    const s = state(G), gl = G.gl, MC = root.VTMaskCables;
    if (s.gear !== null || !FILES.gear) return s.gear;
    try {
      const g = MC.parseGear(FILES.gear.meta, FILES.gear.buf), n = g.meta.points, gv = new Float32Array(n * 8), Ps = P.solid;
      for (let i = 0; i < n; i++) { const o = i * 8; gv[o] = g.v16[o] / g.meta.posScale; gv[o + 1] = g.v16[o + 1] / g.meta.posScale; gv[o + 2] = g.v16[o + 2] / g.meta.posScale; gv[o + 3] = g.v16[o + 3] / 32767; gv[o + 4] = g.v16[o + 4] / 32767; gv[o + 5] = g.v16[o + 5] / 32767; gv[o + 6] = g.v16[o + 7]; gv[o + 7] = g.v16[o + 6] / 32767; }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const gb = G.buffer(gv); G.attrib(Ps, 'aPos', gb, 3, { stride: 32, offset: 0 }); G.attrib(Ps, 'aNrm', gb, 3, { stride: 32, offset: 12 }); G.attrib(Ps, 'aMat', gb, 2, { stride: 32, offset: 24 });
      const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i32, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      s.gear = { vao, headN: (g.meta.ranges.bust || [g.i32.length])[0], bustR: g.meta.ranges.bust || null, buf: gb, ebuf: eb, meta: g.meta };
    } catch (e) { s.gear = false; trouble('gear', e); }
    return s.gear;
  }
  /** the wires' own program (the shared tube mesh: its one attribute must sit where the shared program has it). null = the shared wires */
  function makeCab(G, P, src) {
    const s = state(G);
    if (s.cab !== undefined) return s.cab;
    try { const p = G.program(wireVS(src.CAB_VS), CAB_FS(src.HEAD)); s.cab = p.a('aCab') === P.cab.a('aCab') ? p : null; if (!s.cab) G.gl.deleteProgram(p.p); } catch (e) { s.cab = null; trouble('wires', e); }      // (m-2: one that does not fit is let go)
    return s.cab;
  }
  function makeRain(G) {
    const s = state(G);
    if (s.rain === null) { try { s.rain = G.program(RAIN_VS, RAIN_FS); s.empty = G.gl.createVertexArray(); } catch (e) { s.rain = false; trouble('rain', e); } }
    return s.rain;
  }
  /** his shoulders: the bust again from its own gear's buffers (needs the gear) */
  function makeBust(G, src) {
    const s = state(G), gl = G.gl;
    if (s.bust !== null || !s.gear || !s.gear.bustR || !s.gear.bustR[1]) return s.bust;
    try {
      const p = G.program(BUST_VS(src.HEAD), BUST_FS(src.HEAD)), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      G.attrib(p, 'aPos', s.gear.buf, 3, { stride: 32, offset: 0 }); G.attrib(p, 'aNrm', s.gear.buf, 3, { stride: 32, offset: 12 }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.gear.ebuf);
      gl.bindVertexArray(null);
      s.bust = p; s.bustVao = vao;
    } catch (e) { s.bust = false; trouble('bust', e); }
    return s.bust;
  }
  /** the lines on his face: the program once, the mesh again for every new face set (setCore) */
  function makeFace(G, src, S, M) {
    const s = state(G), gl = G.gl;
    if (s.face === null) { try { s.face = G.program(FACE_VS(src.HEAD), FACE_FS(src.HEAD)); } catch (e) { s.face = false; trouble('face lines', e); } }
    if (!s.face || !S || !M || s.faceFor === S) return s.face && s.faceFor === S;
    try {
      if (s.faceVao) { gl.deleteVertexArray(s.faceVao); gl.deleteBuffer(s.faceUv); gl.deleteBuffer(s.faceEb); s.faceVao = s.faceUv = s.faceEb = null; }      // (m-1: the old face set's mesh is let go; its position / normal buffers are the face set's own)
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const uv = G.buffer(root.VTMaskV9.fineUV(M, root.VTFaceCanonical.UV));
      G.attrib(s.face, 'aPos', S.bPos, 3); G.attrib(s.face, 'aNrm', S.bNrm, 3); G.attrib(s.face, 'aUv', uv, 2);
      const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(M.index), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      s.faceVao = vao; s.faceUv = uv; s.faceEb = eb; s.faceN = M.index.length; s.faceFor = S;
    } catch (e) { s.face = false; trouble('face lines', e); }
    return !!s.face;
  }

  // ---------------------------------------------------------------- the hooks the shared look calls
  const hooks = {
    backdrop: true,                                          // (the rain is this look's backdrop: no droplets out of focus)
    /** at the pick, before it shows (W = { gl, G, P, src, look, set, core }): its files asked for, then every program, picture
     *  and mesh made. true = ready (asked again each frame until then; the shared look holds it back meanwhile) */
    warm(W) {
      preload();
      if (!FILES.done) return false;
      const G = W.G;
      makeGear(G, W.P); makeCab(G, W.P, W.src); makeRain(G); makeBust(G, W.src);
      for (const k of ['glyphs', 'face', 'cube']) texture(G, k);
      if (root.VTMatrixFx && root.VTMatrixFx.warm) { try { root.VTMatrixFx.warm(G); } catch (e) { trouble('hand effect', e); } }
      if (!W.set || !W.core) return false;                   // (his face set comes with the shared look's files: the face mesh then)
      if (FILES.face) makeFace(G, W.src, W.set, W.core.mesh);
      return true;
    },
    /** the gear, in place of the shared one (the solid program is in use, its uniforms set; the shared gear's VAO stays bound).
     *  false = it has none to draw (its file has not come, or it failed): the shared gear is drawn instead */
    gear(X) {
      const s = state(X.G), gl = X.gl;
      preload();
      const g = makeGear(X.G, X.P);
      if (!g) return false;
      gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.headN, gl.UNSIGNED_INT, 0); s.drawn.gear++;
      gl.bindVertexArray(X.gpu.gearVao);
      return true;
    },
    /** the wires' own program (null = the shared one) */
    cable(X) {
      const p = makeCab(X.G, X.P, X.src);
      if (p) p.use().u('uDim', X.dim === undefined ? 1 : X.dim);      // (countdown 2.0's sleep; the shared code sets it too where it has it)
      return p;
    },
    /** last, added on top (depth is tested, nothing writes it): the rain far behind, the circuits on his shoulders, the lines on his face.
     *  Each part on its own: one that failed is left out, the others are drawn. */
    glow(X) {
      const s = state(X.G), gl = X.gl, G = X.G, A = X.ctx.audio, e = X.e, K = X.ctx.kicks || [], dim = X.dim === undefined ? 1 : X.dim;      // (dim: countdown 2.0's sleep: the rain goes dark with the Mask)
      preload();
      const dt = s.lastT === null ? 1 / 30 : Math.max(0, Math.min(0.1, X.t - s.lastT)); s.lastT = X.t;
      s.fall = (s.fall || 0) + dt * (0.55 + 1.5 * A.level + 0.5 * A.bass) * (1 + 0.5 * X.hype[1] + 0.4 * X.hype[3]);
      s.scan = (s.scan + dt * (0.22 + 0.25 * A.level)) % 256; s.run = (s.run + dt * (0.35 + 1.1 * A.level + 0.6 * A.bass)) % 256;      // (m-6: they only feed fract(): whole turns off are invisible. uFall feeds mod() of a span that is not whole, so it runs on: float32 holds it for days)
      // where he is in the picture: his head, his neck (the bust is drawn calmed, as the shared look draws it), how big
      const Mb = calmed(X.ctx.model), W = G.W, H = G.H, hc = seen(X.ctx.vp, Mb, 0, 0, 0), nk = seen(X.ctx.vp, Mb, 0, -1.2, -0.98), sd = seen(X.ctx.vp, Mb, 1, 0, 0);
      const now = [hc[0], hc[1], Math.max(20, Math.hypot((sd[0] - hc[0]) * W, (sd[1] - hc[1]) * H)), nk[0], nk[1]];
      if (!s.hd || !now.every(Number.isFinite)) s.hd = now.every(Number.isFinite) ? now : [0.5, 0.62, W * 0.13, 0.5, 0.42];
      else { const k = Math.min(1, dt * 6); for (let i = 0; i < 5; i++) s.hd[i] += (now[i] - s.hd[i]) * k; }
      let surge = 0; for (let c = 0; c < X.rig.count; c++) surge = Math.max(surge, X.rig.surge(c, X.t)); surge = Math.min(1.2, surge);
      const glyph = texture(G, 'glyphs'), gr = grid(), k0 = K[0] || [99, 0], k1 = K[1] || [99, 0];
      // ---- the rain
      const rain = makeRain(G);
      if (rain) {
        try {
          rain.use().u('uFlip', root.VTMaskPage?.flipped?.() ? 1 : 0).ui('uGlyph', 0).u('uGrid', gr).u('uRes', [G.W, G.H]).u('uColA', X.look.a).u('uColB', X.look.b).u('uKickA', [k0[0], k0[1], 0, 0]).u('uKickB', [k1[0], k1[1], 0, 0])
            .u('uT', X.t).u('uFall', s.fall).u('uK', e * e * X.gain * dim * (0.15 + 0.85 * X.charge) * (1 + 0.35 * X.hype[0])).u('uBass', A.bass).u('uSurge', surge).u('uHasTex', glyph ? 1 : 0).u('uGold', X.hype[2])
            .u('uBeat', A.beat).u('uHead', [s.hd[0], s.hd[1], s.hd[2], 0]).u('uNeck', [s.hd[3], s.hd[4]]).u('uRun', s.run);
          G.bindTex(0, glyph); gl.bindVertexArray(s.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); s.drawn.rain++;
        } catch (err) { trouble('rain draw', err); }
      }
      // ---- his shoulders: the bust again (its own gear's bust is the shared one, the same lathe), a hair in front: circuit traces
      const bR = s.gear && s.gear.bustR, bust = bR && bR[1] ? makeBust(G, X.src) : null;
      if (bust) {
        try {
          X.com(bust, Mb).u('uKickA', [k0[0], k0[1], 0, 0]).u('uKickB', [k1[0], k1[1], 0, 0]).u('uRun', s.run);
          gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -4);
          gl.bindVertexArray(s.bustVao); gl.drawElements(gl.TRIANGLES, bR[1], gl.UNSIGNED_INT, bR[0] * 4); s.drawn.bust++;
        } catch (err) { trouble('bust draw', err); }
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      // ---- the lines on his face
      const faceTex = texture(G, 'face'), S = X.set, M = X.core.mesh;
      if (faceTex && S && M && makeFace(G, X.src, S, M)) {
        try {
          const ku = s.ku || (s.ku = new Float32Array(8)); for (let i = 0; i < 4; i++) { const k = K[i] || [99, 0]; ku[i * 2] = k[0]; ku[i * 2 + 1] = k[1]; }
          X.com(s.face).u('uFlip', root.VTMaskPage?.flipped?.() ? 1 : 0).ui('uFaceTex', 0).ui('uGlyph', 1).u('uGrid', gr).u('uHasTex', glyph ? 1 : 0).u('uScanT', s.scan).uv('uKick', 2, ku);
          G.bindTex(0, faceTex); G.bindTex(1, glyph);
          gl.bindVertexArray(s.faceVao); gl.drawElements(gl.TRIANGLES, s.faceN, gl.UNSIGNED_INT, 0); s.drawn.face++;
        } catch (err) { trouble('face lines draw', err); }
      }
    },
  };
  LOOK.hooks = hooks;

  /** add the look to the shared cable looks (once; nothing happens without them) */
  function register() {
    const MC = root.VTMaskCables;
    if (!MC || !MC.LOOKS) return false;
    if (!MC.LOOKS[NAME]) MC.LOOKS[NAME] = LOOK;
    if (MC.STYLES && !MC.STYLES.includes(NAME)) MC.STYLES.push(NAME);
    return true;
  }
  const api = { NAME, LOOK, register, preload, give, files: FILES, texture, grid, stats: (G) => { const s = STATE.get(G); return s ? { ...s.drawn, gear: s.gear ? s.gear.meta.points : 0, wires: s.cab ? 'own' : s.cab === null ? 'shared' : 'not yet', failed: FILES.failed } : null; }, CAB_FS, RAIN_VS, RAIN_FS, BUST_FS, FACE_FS, registered: register() };
  root.VTMatrixLink = api;
  if (typeof document !== 'undefined' && typeof fetch === 'function') preload();      // (on a page: its files are here before it is picked)
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
