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
    sculpt: { skin: [0.0011, 0.0076, 0.0062], eye: [0.05, 1.75, 0.34], inlay: [0.04, 0.24, 0.17], lip: [0.016, 0.220, 0.232], tooth: [0.58, 0.62, 0.46], tongue: [0.125, 0.070, 0.066], white: [0.060, 0.170, 0.120], flesh: [0.020, 0.130, 0.110], irisK: 0.30, glow: 0.015, smileBrow: 1.15, talkBrow: 1.35, rim: [0.42, 1.15, 1.02, 0.70], body: 3 },      // (Dec 31: the lit head and body of the shared look, in dark emerald)
    eyeX: 1.42, eyeY: 1.24, lidTop: 0.84, eyeTilt: 0.02,                  // (round 10: calm, level eyes; raised corners in dark sockets looked sinister)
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
    vec3 base = mix(mix(uColA, uColB, hue), vec3(1.45, 0.74, 0.10), amber), deep = mix(base, base * base / max(max(base.r, max(base.g, base.b)), 1e-3), 0.55), hot = mix(base, vec3(0.92, 1.0, 0.94), 0.26);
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
      col += vec3(0.86, 1.0, 0.92) * (sp1 * 0.55 + sp2 * 0.40) * (0.35 + 0.35 * glow) * mix(0.25, 1.0, smoothstep(0.03, 0.14, vS)) * wakeK();
      // the slit of light down its middle, and the bits in it
      col += hot * slit * (0.10 + 1.9 * bit + 0.7 * bit2) * (0.20 + glow) * uDim;
      // glass: the look's colour, deep, brighter in the middle, a bright wall
      col += glass * (deep * (0.03 + 0.24 * mid) * (0.30 + glow) * (0.55 + 0.45 * bit) + deep * wall * 0.9 * (0.3 + glow) + hot * pow(nv, 40.0) * 0.9 * glow) * uDim;
      // what travels: a kick's packet, a surge
      col += hot * (pk / (1.0 + 0.45 * pk)) * (0.05 + 1.1 * mid * mid) * (0.35 + 0.65 * bit) + deep * (surge / (1.0 + 0.9 * surge)) * (0.03 + 0.38 * mid * mid);
      float mx = max(col.r, max(col.g, col.b)); col *= 1.0 / (1.0 + 1.10 * max(mx - 0.34, 0.0));      // (bright light stays green)
      // blips: single cells that light for an instant (the highs)
      float bl = smoothstep(0.05, 0.16, vS) * step(0.988 - 0.02 * uHigh - 0.03 * uHype.x, hash1(vec3(floor(vS * 90.0), c, floor(uTime * 9.0))));
      col += vec3(0.85, 1.0, 0.90) * bl * mid * 1.6 * (0.3 + glow) * wakeK();
    } else {
      float a = pow(nv, 1.5);
      col = deep * a * a * (0.022 * glow * (0.30 + glass + 0.8 * bit) * uDim + 0.20 * pk + 0.12 * surge);
      // the edge of the glass: a thin bright line
      // (round 6: no line beside the wire: it read as a second, floating wire)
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
    vec2 bq = (px - uNeck * uRes) / uHead.z; float dn = -bq.y, bw = 0.56 + 2.28 * smoothstep(0.75, 1.9, dn);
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
    vec2 m = (q - vec2(uHead.x, uHead.y - 0.06)) / vec2(0.48, 0.52); c *= (0.26 + 0.74 * smoothstep(0.08, 0.95, dot(m, m))) * (1.0 - 0.88 * body);
    vec2 hq = (px - uHead.xy * uRes) / uHead.z; c *= mix(0.15, 1.0, smoothstep(1.5, 4.6, length(hq * vec2(1.0, 0.85))));      // (round 14: the code right behind his head is far away and dim: at phone size he has to stand in front of it)
    // a green haze behind his head that breathes with the music, a teal mist low down
    vec2 hd = (px - uHead.xy * uRes) / uHead.z;
    c += mix(uColA, uColB, 0.30) * (0.020 + 0.040 * uBass + 0.040 * uBeat + 0.10 * uSurge) * mix(0.40, 1.0, smoothstep(0.9, 4.2, length(hd))) * exp(-dot(hd, hd) * 0.11) * (0.85 + 0.15 * sin(uT * 1.3));
    c += uColB * 0.022 * (1.0 + uBass) * (1.0 - smoothstep(0.0, 0.42, q.y)) * (1.0 - 0.7 * body);
    // data motes drifting up through it (each one blinks)
    vec2 mq = (px - par * uRes * 0.05) / (uRes.x / 22.0) - vec2(0.0, uT * 0.55), mc = floor(mq), mf = fract(mq) - 0.5;
    float hm = h1(mc + 0.37);
    if (hm > 0.80) {
      vec2 mo = (vec2(h1(mc + 1.7), h1(mc + 4.1)) - 0.5) * 0.55 + vec2(0.10 * sin(uT * 0.9 + hm * 40.0), 0.0), dm = mf - mo;
      float sq = max(abs(dm.x), abs(dm.y)), tw = 0.5 + 0.5 * sin(uT * (1.5 + 3.0 * hm) + hm * 60.0);
      c += mix(uColB, vec3(0.8, 1.0, 0.9), step(0.95, hm)) * ((1.0 - smoothstep(0.020, 0.045, sq)) * (0.6 + 2.2 * tw) + exp(-dot(dm, dm) * 70.0) * 0.18) * (0.5 + 0.8 * uBass) * (1.0 - 0.9 * body);
    }
    o = vec4(c * uK * 0.52, 1.0);      // (Dec 31: the rain is the room, he stands in front of it)
  }`;

  // ---------------------------------------------------------------- his shoulders: circuit traces on the bust, light running up them into his neck
  const bendSrc = () => (root.VTMaskCables && root.VTMaskCables.SRC && root.VTMaskCables.SRC.BEND) || 'vec4 bentAt(vec3 p) { return uModel * vec4(p, 1.0); } vec3 bentN(vec3 p, vec3 n) { return mat3(uModel) * n; }';
  const BUST_VS = (HEAD) => HEAD + bendSrc() + `
  in vec3 aPos, aNrm; in vec2 aUv; out vec3 vW, vN, vL; out vec2 vUv;
  void main() { vec4 w = bentAt(aPos); vW = w.xyz; vL = aPos; vUv = aUv; vN = bentN(aPos, aNrm); gl_Position = uViewProj * w; }`;
  const src2 = () => (root.VTMaskCables && root.VTMaskCables.SRC && root.VTMaskCables.SRC.FORM) || 'float seam(vec2 p, out float id) { id = 1.0; return 9.0; }';
  const BUST_FS = (HEAD) => HEAD + `
  float mxSq(float x) { return x * x; }
  in vec3 vW, vN, vL; in vec2 vUv; out vec4 o; uniform vec4 uKickA, uKickB; uniform float uRun; uniform sampler2D uGlyph; uniform float uFlip, uHasTex; uniform vec2 uGrid;
  ${src2(HEAD)}
  // a bundle of circuits: n lines on each side of a middle one, side by side, that run down, bend outward at 45 degrees and run on. q = x from the middle of the body, y;
  // b = where it starts (x, y), where it bends (y), how far out it goes; e = its end (y), the space between two lines, n, a number of its own
  // answers: how far to the nearest line, how far to its end's pad, which line, 1 inside the bundle
  vec4 bundle(vec2 q, vec4 b, vec4 e) {
    float w = abs(b.w), sg = sign(b.w), t0 = b.z - q.y, k0 = floor((q.x - b.x - sg * clamp(t0, 0.0, w)) * mix(1.0, 0.7071, step(0.0, t0) * step(t0, w)) / e.y + 0.5); vec4 best = vec4(9.0, 9.0, 0.0, 0.0);
    // (each line bends a little sooner or later than its neighbour, so the space between them stays the same round the corner)
    for (int i = -1; i <= 1; i++) {
      float k = k0 + float(i); if (abs(k) > e.z + 0.1) continue;
      float h = hash1(vec3(k + 20.0, e.w, 3.0)), t = t0 + sg * 0.4142 * k * e.y, x = b.x + k * e.y + sg * clamp(t, 0.0, w), yEnd = e.x + 0.30 * h, d = abs(q.x - x) * mix(1.0, 0.7071, step(0.0, t) * step(t, w)) + 9.0 * max(step(b.y - 0.05 * mod(k + 9.0, 2.0), q.y), step(q.y, yEnd));
      float pd = length(q - vec2(b.x + k * e.y + sg * clamp(b.z - yEnd, 0.0, w), yEnd - 0.012)); if (min(d, pd) < min(best.x, best.y)) best = vec4(d, pd, k + 40.0 * e.w, q.x > x ? 2.0 : 1.0);
    }
    return best;
  }
  void main() {
    float dn = vUv.y - 0.65; vec2 q = vec2(abs(vL.x), vL.y), p = vec2(0.0, vUv.y / 0.125);
    vec4 B = bundle(q, vec4(0.86, -3.06, -3.42, 0.26), vec4(-4.35, 0.098, 1.0, 1.0)), B2 = bundle(q, vec4(0.70, -2.46, -2.66, 0.12), vec4(-2.98, 0.082, 1.0, 2.0)), B3 = bundle(q, vec4(1.98, -2.60, -3.05, -0.16), vec4(-4.10, 0.094, 1.0, 3.0));
    if (B2.w > 0.5 && q.y > boneY(q.x) - 0.20) B = B2; else if (q.x > 1.55) B = B3;
    float aw = fwidth(vL.y) + 1e-5, d1 = B.w > 0.5 ? B.x : 9.0, pd = B.w > 0.5 ? B.y : 9.0, hw = 0.0150 + 0.0120 * hash1(vec3(B.z, 5.0, 2.0)) + 0.0050 * vn(q.y * 9.0 + B.z), on = step(0.42, hash1(vec3(B.z, 8.0, 3.0))), cw = hw * (0.16 + 0.14 * vn(q.y * 13.0 + B.z * 3.0)), tr = exp(-mxSq(min(d1, max(pd - 0.004, 0.0)) / max(cw, 0.55 * aw))) * min(1.0, cw / (0.55 * aw)), pad = 1.0 - smoothstep(0.012, 0.012 + 1.4 * aw, pd);
    // light running up the traces into his neck, faster with the music
    float ph = fract(-p.y * 0.11 - uRun + hash1(vec3(B.z, 2.0, 1.0)) * 7.0), pulse = pow(ph, 14.0) + 0.6 * pow(ph, 60.0);
    // a kick: a ring of light down his chest from the neck
    float kick = 0.0;
    kick += uKickA.y * exp(-mxSq((dn - uKickA.x * 5.0) / 0.30)) * exp(-uKickA.x * 1.2);
    kick += uKickB.y * exp(-mxSq((dn - uKickB.x * 5.0) / 0.30)) * exp(-uKickB.x * 1.2);
    vec3 nn = normalize(vN); float nv = min(abs(dot(nn, normalize(uCam - vW))), 1.0), rim = pow(1.0 - nv, 3.0);
    vec3 hot = vec3(0.85, 1.0, 0.88);
    // round 6: the circuits are RECESSED into the panels: a dark channel, its far wall catching the light, a fine line of light at the bottom. Whole panels stay plain
    float idp, sd = seam(vL.xy, idp), inP = smoothstep(0.022, 0.034, sd) * smoothstep(0.05, 0.45, nn.z) * smoothstep(0.42, 1.20, length((vL.xy - vec2(0.16, -1.72)) / 0.98));
    // round 10: cut deep enough to be seen as cut: a dark floor, the wall that faces the lamp lit, the other in shadow, a worn edge, the glass darker beside it; the light sits at the bottom and comes and goes along the line
    float dd = min(d1, pd - 0.014), sideL = (B.w > 1.5 ? 1.0 : -1.0) * sign(vL.x), grv = (1.0 - smoothstep(hw - 0.6 * aw, hw + 0.8 * aw, dd)) * inP, wl = smoothstep(hw * 0.42, hw * 0.80, dd) * (1.0 - smoothstep(hw - 0.4 * aw, hw + 0.9 * aw, dd)) * inP, near = exp(-max(dd - hw, 0.0) / 0.020) * inP; tr *= inP; pad *= inP * on;
    float ebb = 0.30 + 0.70 * vn(q.y * 4.2 + B.z * 2.0 - uTime * 0.35);
    vec3 cl = uColA * tr * on * ebb * (0.060 + 0.05 * uBass + 0.05 * uBeat + 0.8 * kick + 0.35 * uSurge) + mix(uColA, hot, 0.35 + 0.65 * pow(ph, 40.0)) * tr * on * pulse * (0.45 + 0.7 * uLevel);
    cl += vec3(0.55, 1.0, 0.86) * wl * (sideL > 0.0 ? 0.060 : 0.007) * (0.6 + 0.6 * vn(q.y * 21.0)) + uColA * grv * on * ebb * 0.010 * (1.0 + 3.0 * pulse) + uColB * pad * (0.10 + 0.35 * uBeat + 1.6 * kick) + mix(uColA, uColB, 0.6) * rim * (0.012 + 0.03 * uBass + 0.5 * kick) * smoothstep(0.2, 1.0, dn);
    // the seams between the panels let a breath of light out; and deep in the plain panels, the code: small signs that come and go
    cl += uColA * exp(-sd * 120.0) * (0.004 + 0.02 * uBeat + 0.4 * kick) * step(0.5, idp) * smoothstep(0.05, 0.45, nn.z);
    vec2 gq = vec2(vL.x * 17.0, -vL.y * 11.5), gc = floor(gq); float gi = floor(hash1(vec3(gc, floor(uTime * 0.7 + hash1(vec3(gc, 6.0)) * 9.0))) * uGrid.x * uGrid.y), rowk = fract(-gq.y * 0.055 + uTime * 0.10 + hash1(vec3(gc.x, 1.0, 8.0)) * 3.0);
    float sg = texture(uGlyph, (vec2(mod(gi, uGrid.x), floor(gi / uGrid.x)) + vec2(mix(fract(gq.x), 1.0 - fract(gq.x), uFlip), fract(gq.y)) * 0.92 + 0.04) / uGrid).r * uHasTex * step(0.45, hash1(vec3(gc.x, 3.0, 2.0))) * smoothstep(0.05, 0.09, sd) * (idp == 4.0 ? 1.0 : 0.0) * (1.0 - smoothstep(0.0, 0.02, 0.20 - min(d1, 0.20)));
    cl += uColA * sg * (0.010 + 0.085 * pow(1.0 - rowk, 5.0)) * smoothstep(0.35, 0.75, nn.z);
    float k = smoothstep(-0.1, 0.5, dn) * smoothstep(0.55, 1.0, uForm); cl *= k * (0.60 + 0.40 * (1.0 - smoothstep(1.2, 5.0, dn))) * (0.12 + 0.88 * uCharge);
    o = vec4(cl * uGain, max(0.86 * grv, 0.34 * near) * k);
  }`;

  // ---------------------------------------------------------------- the lines on his face (his live face mesh again, a hair in front of the obsidian)
  const FACE_VS = (HEAD) => HEAD + `
  in vec3 aPos, aNrm; in vec2 aUv; out vec3 vW, vN; out vec2 vUv; uniform vec2 uSmile;
  void main() { vec4 w = uModel * vec4(aPos + aNrm * 0.006, 1.0); vW = w.xyz; vN = mat3(uModel) * aNrm; vUv = aUv; gl_Position = uViewProj * w;
    float lift = max(0.14 * (aPos.x < 0.0 ? uSmile.x : uSmile.y) * (1.0 - smoothstep(0.55, 1.0, length((vec2(abs(aPos.x), aPos.y) - vec2(0.52, -0.82)) / vec2(0.46, 0.48)))), 0.11 * smoothstep(0.40, 0.62, abs(aPos.x)) * smoothstep(-0.30, -0.46, aPos.y) * smoothstep(-1.62, -1.45, aPos.y));      // (moved toward the camera in depth exactly as the skin is there, SOLID_VS)
    if (lift > 0.0) { vec4 c = uViewProj * vec4(w.xyz + normalize(uCam - w.xyz) * lift * length(uModel[0].xyz), 1.0); gl_Position.z = c.z / c.w * gl_Position.w; } }`;
  // (round 6: three thin channels on each side, cut into the glass: over the brow, along the cheek bone, down the jaw. x = from the middle of the face, y = down, in its map; in order: from, to)
  const FACE_CUTS = [[0.150, 0.118, 0.182, 0.176], [0.182, 0.176, 0.262, 0.216], [0.262, 0.216, 0.318, 0.272], [0.372, 0.452, 0.292, 0.520], [0.292, 0.520, 0.214, 0.556], [0.292, 0.520, 0.270, 0.628], [0.270, 0.628, 0.176, 0.768], [0.176, 0.768, 0.112, 0.812]];
  const FACE_FS = (HEAD) => HEAD + `
  in vec3 vW, vN; in vec2 vUv; out vec4 o;
  // round 10: nothing crosses his face any more (no mesh, no code). What is left are the channels at its sides, cut INTO it: x = how far to the nearest, y = how far along, z = half its width, w = which side of it (toward the lamp or away)
  float h1(float x) { return hash1(vec3(x, 3.0, 7.0)); } float vn(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  void sg1(inout vec4 b, vec2 p, vec4 s, float at, float w, vec2 T) { vec2 a = p - s.xy, d = s.zw - s.xy; float l = length(d), k = clamp(dot(a, d) / (l * l), 0.0, 1.0); vec2 e = a - d * k; float r = length(e); if (r < b.x) b = vec4(r, at + k * l, w, -dot(e / max(r, 1e-5), T)); }
  vec4 cuts(vec2 p, vec2 T) { vec4 d = vec4(9.0); ${(() => { let at = 0; return FACE_CUTS.map((c, i) => { if (i === 3) at = 1; if (i === 5) at = 1.105; const l = Math.hypot(c[2] - c[0], c[3] - c[1]), r = 'sg1(d, p, vec4(' + c.map((v) => v.toFixed(4)).join(', ') + '), ' + at.toFixed(4) + ', ' + [0.0048, 0.0070, 0.0086, 0.0104, 0.0056, 0.0088, 0.0074, 0.0052][i].toFixed(4) + ', T);'; at += l; return r; }).join(' '); })()} return d; }
  void main() {
    float nv = clamp(dot(normalize(vN), normalize(uCam - vW)), 0.0, 1.0), sx = vUv.x < 0.5 ? -1.0 : 1.0, aw = fwidth(vUv.y) + 1e-5; vec2 fp = vec2(abs(vUv.x - 0.5), vUv.y);
    vec4 c = cuts(fp, normalize(vec2(-0.55 * sx, -0.75))); float hw = c.z * (0.72 + 0.56 * vn(c.y * 46.0)), pd = min(min(length(fp - vec2(0.150, 0.118)), length(fp - vec2(0.214, 0.556))), length(fp - vec2(0.112, 0.812))), dd = min(c.x, pd + hw - 0.0092);
    float grv = 1.0 - smoothstep(hw - 0.6 * aw, hw + 0.8 * aw, dd), wl = smoothstep(hw * 0.40, hw * 0.80, dd) * (1.0 - smoothstep(hw - 0.4 * aw, hw + 0.9 * aw, dd)), near = exp(-max(dd - hw, 0.0) / 0.0075), lampK = smoothstep(-0.2, 0.8, c.w);
    float cw = hw * (0.10 + 0.24 * vn(c.y * 31.0 + 5.0)), core2 = exp(-c.x * c.x / max(cw * cw, 0.30 * aw * aw)) * min(1.0, cw / (0.55 * aw)) * smoothstep(0.0040, 0.0075, pd), ebb = 0.04 + 0.96 * smoothstep(0.42, 0.80, vn(c.y * 17.0 - uTime * 0.30)), travel = pow(0.5 + 0.5 * sin(c.y * 15.0 - uTime * 1.9), 10.0);
    vec3 hot = vec3(0.86, 1.0, 0.90);
    vec3 col = mix(uColA, hot, 0.10 + 0.40 * travel) * core2 * (0.20 * ebb + 0.50 * travel + 0.14 * uBeat * ebb + 0.10 * uBass + 0.8 * uSurge) + uColA * grv * (0.010 * ebb + 0.05 * travel);
    col += vec3(0.55, 1.0, 0.86) * wl * (0.004 + 0.110 * lampK) * (0.55 + 0.7 * vn(c.y * 90.0)) + mix(uColA, hot, 0.3) * exp(-pd * pd / (0.0028 * 0.0028 + aw * aw * 0.3)) * (0.16 + 0.25 * uBeat);      // (the ends: small round sockets with a dot of light in them)
    float vis = smoothstep(0.05, 0.40, nv) * smoothstep(0.55, 1.0, uForm); col *= vis * (0.12 + 0.88 * uCharge);
    o = vec4(col * uGain, max(0.90 * grv, 0.36 * near) * vis);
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

  // ---------------------------------------------------------------- a point of his head or his body as seen (0..1). His body's pose is the shared one (mask-cables.js, bodyPose: X.pose)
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
  /** his shoulders: the shared body's skin again, for the light in its circuits */
  function makeBust(G, src) {
    const s = state(G), gl = G.gl, MC = root.VTMaskCables;
    if (s.bust !== null || !MC || !MC.bodyMesh) return s.bust;
    try {
      const p = G.program(BUST_VS(src.HEAD), BUST_FS(src.HEAD)), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const m = MC.bodyMesh(), b = G.buffer(m.v), eb = gl.createBuffer();
      G.attrib(p, 'aPos', b, 3, { stride: 32, offset: 0 }); G.attrib(p, 'aNrm', b, 3, { stride: 32, offset: 12 }); G.attrib(p, 'aUv', b, 2, { stride: 32, offset: 24 });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); s.bustN = m.i.length;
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
      for (const k of ['glyphs', 'cube']) texture(G, k);
      if (root.VTMatrixFx && root.VTMatrixFx.warm) { try { root.VTMatrixFx.warm(G); } catch (e) { trouble('hand effect', e); } }
      if (!W.set || !W.core) return false;                   // (his face set comes with the shared look's files: the face mesh then)
      makeFace(G, W.src, W.set, W.core.mesh);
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
      // where he is in the picture: his head, the top of his body (the gap in the rain has the shape of his shoulders), how big
      const MH = X.ctx.model, BP = X.pose || { neck: MH, chest: MH, chin: [0, 0] }, Mb = BP.chest, W = G.W, H = G.H, hc = seen(X.ctx.vp, MH, 0, 0, 0), nk = seen(X.ctx.vp, Mb, 0, -1.2, -0.98), sd = seen(X.ctx.vp, Mb, 1, 0, 0), s1 = seen(X.ctx.vp, Mb, 0, 0, 0);
      const now = [hc[0], hc[1], Math.max(20, Math.hypot((sd[0] - s1[0]) * W, (sd[1] - s1[1]) * H)), nk[0], nk[1]];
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
      const bust = makeBust(G, X.src);
      if (bust) {
        try {
          X.com(bust, Mb).u('uNeck', BP.neck).u('uBend', 1).u('uKickA', [k0[0], k0[1], 0, 0]).u('uKickB', [k1[0], k1[1], 0, 0]).u('uRun', s.run).ui('uGlyph', 1).u('uGrid', gr).u('uHasTex', glyph ? 1 : 0).u('uFlip', root.VTMaskPage?.flipped?.() ? 1 : 0); G.bindTex(1, glyph); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);      // (a channel takes the panel's light away before it gives its own)
          gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -4);
          gl.bindVertexArray(s.bustVao); gl.drawElements(gl.TRIANGLES, s.bustN, gl.UNSIGNED_INT, 0); s.drawn.bust++;
        } catch (err) { trouble('bust draw', err); }
        gl.disable(gl.POLYGON_OFFSET_FILL); gl.blendFunc(gl.ONE, gl.ONE);
      }
      // ---- the lines on his face
      const S = X.set, M = X.core.mesh;
      if (S && M && makeFace(G, X.src, S, M)) {
        try {
          X.com(s.face).u('uSmile', X.smile || [0, 0]);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(s.faceVao); gl.drawElements(gl.TRIANGLES, s.faceN, gl.UNSIGNED_INT, 0); s.drawn.face++;
        } catch (err) { trouble('face lines draw', err); }
        gl.blendFunc(gl.ONE, gl.ONE);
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
