// V9 HOST MASKS (Dec 9 evolution week): three Mask looks for the owner's other TikTok LIVE hosts, from their own refs
// (.superpowers/sdd/2026-12-09-evolution-week/host-mask-refs). These looks keep THE HOSTS' colours (pink, toxic green +
// purple, the Conjure Man's 16 colours): the black / crimson brand rule is for our own UI only (owner, Dec 9).
//   'neoncat'   NEON KITTY: a black GLITTER cat face, hot-pink neon outline, glowing pink slit eyes, fangs, whiskers, tall
//               cat ears (Blender), pink binary rain, snowflakes and paw prints behind; the crystal ball between the hands.
//   'toxiccat'  TOXIC GLITCH: a black cat face of neon-green WIREFRAME GRID, a white painted X over one eye, one glowing
//               green slit eye, fangs, a spiked collar with an O-ring (Meshy 7.5 + Blender), purple lightning on the kick,
//               glitch code blocks and HUD rings behind; the radioactive orb between the hands.
//   'conjure'   THE CONJURE MAN: a pixel / LED-matrix face (dot cells), glowing eyes, a long pixel beard, the wide feathered
//               hat with its bead band (Meshy 7.5 + Blender), code rain behind; 16 VARIATIONS (a colour + an element
//               between the hands) switched by hand gesture or by the board (VTHostMasks.setVariation).
// FACE FOLLOWING: every look is painted ON his live face mesh (mask-core.js: the same smooth mesh, positions and normals
// every frame), so the mouth opens, the jaw, brows and cheeks move, a blink closes the lit eye, the irises look where he
// looks. The accessories ride the head's own matrix. The fangs ride the live lip points and grow as the jaw opens.
// MUSIC: the level, bass, highs and kicks drive the neon, the glitter, the grid glitch, the lightning, the pixel rain.
// HOW IT IS SWITCHED: loaded AFTER js/v9/mask-scarecrow.js, it takes window.VTMaskV9's place with three more styles.
// Every other style goes through untouched; nothing here is made until one of the three is picked. A throw while it
// draws skips its part of that frame; three throws in a row and the look steps aside until it is picked again (said once).
//   VTHostMasks.setLook(name)         the board: pick one of the three ('neoncat' | 'toxiccat' | 'conjure'), or 'classic'
//   VTHostMasks.setVariation(n|name)  the Conjure Man's variation (0..15 or its name); .next(+1|-1); .variation()
(function (root) {
  'use strict';
  const Prev = root.VTMaskV9;
  if (!Prev || typeof Prev.create !== 'function') return;
  const NAMES = ['neoncat', 'toxiccat', 'conjure', 'hatter'], LOOK_ID = { neoncat: 0, toxiccat: 1, conjure: 2, hatter: 3 };
  // mask-core exposes the accepted capture and unamplified local measurements.
  const HERE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/js\/v9\/[^/]*$/, 'mask/v9/') : 'mask/v9/';
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const PINK = [1.6, 0.10, 0.62], LIME = [0.62, 1.55, 0.06], VIOLET = [0.78, 0.16, 1.55];
  // the Conjure Man's sheet, in order: name, main colour (linear, hot), second colour, the element between his hands
  const VARIATIONS = [
    ['Root Circle', [1.55, 0.55, 0.06], [1.6, 1.05, 0.35], 'circle'], ['River Spirit', [0.12, 0.55, 1.75], [0.55, 0.95, 1.7], 'river'],
    ['Spirit Breath', [0.85, 0.22, 1.65], [1.25, 0.75, 1.7], 'breath'], ['Greenbone Path', [0.28, 1.45, 0.12], [0.85, 1.6, 0.35], 'leaves'],
    ['Crystal Bind', [0.30, 0.72, 1.75], [0.85, 1.25, 1.8], 'crystal'], ['Fire Judge', [1.70, 0.22, 0.03], [1.7, 0.85, 0.12], 'fire'],
    ['Orbital Manifest', [1.45, 0.85, 0.12], [1.7, 1.35, 0.6], 'orbit'], ['Living Swarm', [0.85, 0.32, 1.65], [1.35, 0.6, 1.75], 'swarm'],
    ['Liquid Veil', [0.18, 0.62, 1.70], [0.7, 1.15, 1.8], 'liquid'], ['Spirit Static', [1.20, 0.22, 1.35], [0.25, 1.25, 1.5], 'static'],
    ['Hollow Pull', [0.72, 0.18, 1.60], [1.2, 0.55, 1.75], 'vortex'], ['Gatewalker', [0.30, 0.85, 1.75], [0.85, 1.3, 1.8], 'gate'],
    ["Deadman's Company", [0.40, 0.80, 1.70], [0.95, 1.25, 1.75], 'skulls'], ['Conjure HUD', [1.55, 0.92, 0.15], [1.7, 1.4, 0.55], 'hud'],
    ['Blooming Root', [1.15, 0.30, 1.50], [1.6, 0.75, 1.6], 'lotus'], ['Resurrection Brand', [1.75, 0.42, 0.04], [1.75, 1.05, 0.2], 'phoenix'],
  ];
  const LOOKS = {
    neoncat: { label: 'Neon Kitty', effect: 'hostmask-crystal', host: 'pink neon cat', a: PINK, b: [1.7, 0.75, 1.25] },
    toxiccat: { label: 'Toxic Glitch Cat', effect: 'hostmask-toxic', host: 'toxic X-eye cat', a: LIME, b: VIOLET },
    conjure: { label: 'The Conjure Man', effect: 'hostmask-conjure', host: 'The Conjure Man', a: VARIATIONS[0][1], b: VARIATIONS[0][2] },
    // the owner's own show mask (Dec 10): the Meshy 7.5 + Blender model itself, drawn real-time with its PBR maps (no hands effect of its own)
    hatter: { label: 'Mad Hatter', effect: null, host: 'the owner', a: [1.6, 0.10, 0.06], b: [1.55, 0.95, 0.35] },
  };
  // the variation, shared by the face and the hands (the board and the gestures both write it)
  const VAR = { i: 0, from: 0, at: -9, asked: 0, by: 'start' };
  function setVariation(v, by) {
    let i = typeof v === 'string' ? VARIATIONS.findIndex((x) => x[0].toLowerCase() === v.toLowerCase() || x[3] === v) : Math.round(Number(v));
    if (!(i >= 0 && i < VARIATIONS.length)) return false;
    if (i !== VAR.i) { VAR.from = VAR.i; VAR.i = i; VAR.asked++; VAR.by = by || 'board'; }
    return true;
  }
  // the Hatter's fit and feel: size against his eyes, lift / push in head units, the jaw (radians per head unit of mouth opening), glow
  const HATTER = { scale: 1.0, lift: 0.0, push: 0.0, jawK: 2.2, jawMax: 0.42, glow: 22.0, sheen: 1.0, brass: 1.08 };
  const varColour = (k) => { const a = VARIATIONS[VAR.from], b = VARIATIONS[VAR.i]; return [lerp3(a[1], b[1], k), lerp3(a[2], b[2], k)]; };

  // ================================================================ shaders
  const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform mat4 uModel, uViewProj; uniform vec3 uCam;
  uniform float uTime, uLevel, uBass, uHigh, uBeat, uKickE, uGain, uForm, uGlitch, uSwap; uniform int uLook, uOpt;
  uniform vec3 uColA, uColB; uniform float uCell;
  float hash1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;
  // the skin of each look, at a place of the head (head space, rest position q, live position p), its normal and view.
  // part: 0 the face, 1 the cranium, 2 the gear (alb = its own colour from Meshy's texture), feat = (lid, lip, brow, nose pad)
  const SKIN = `
  float gridLine(vec3 gs, float w) { vec3 gd = abs(fract(gs) - 0.5), fw = fwidth(gs) * w + 0.01; return max(max(1.0 - smoothstep(0.0, fw.x * 1.5, gd.x), 1.0 - smoothstep(0.0, fw.y * 1.5, gd.y)), (1.0 - smoothstep(0.0, fw.z * 1.5, gd.z)) * 0.6); }
  // a hex cell: distance to the nearest edge (0 at an edge, 0.5 in the middle)
  float hexEdge(vec2 p) { p *= vec2(1.0, 1.1547); vec2 a = mod(p, vec2(1.0, 1.732)) - vec2(0.5, 0.866), b = mod(p - vec2(0.5, 0.866), vec2(1.0, 1.732)) - vec2(0.5, 0.866); vec2 g = dot(a, a) < dot(b, b) ? a : b; g = abs(g); return 0.5 - max(dot(g, vec2(0.5, 0.866)), g.x); }
  // the skin of each look, at a place of the head (head space, rest position q, live position p), its normal and view.
  // part: 0 the face, 1 the cranium, 2 the gear (alb = its own colour), feat = (lid, lip, brow, nose pad), edge = the face's outline
  vec3 skin(vec3 q, vec3 p, vec3 N, vec3 V, vec3 W, float part, vec3 alb, vec4 feat, float edge) {
    float nv = clamp(dot(N, V), 0.0, 1.0), rim = pow(1.0 - nv, 2.2), t = uTime;
    vec3 L = normalize(vec3(-0.35, 0.62, 0.70)); float dif = clamp(dot(N, L), 0.0, 1.0);
    float a = dot(alb, vec3(0.33)), inner = part > 1.5 ? smoothstep(0.55, 0.85, a) : 0.0;
    vec3 col;
    if (uLook == 0) {
      // NEON KITTY: a black cat's head, a hot-pink neon outline, pink glitter (the highs make it twinkle)
      vec3 g = floor(q * (uOpt == 2 ? 140.0 : 95.0)); float h = hash1(g), h2 = hash1(g + 7.0);
      float tw = pow(0.5 + 0.5 * sin(t * (2.0 + 6.0 * h2) + h * 60.0), 6.0);
      float dens = uOpt == 2 ? 0.70 : uOpt == 1 ? 0.97 : 0.88;
      float glit = step(dens - 0.05 * uHigh, h) * tw * (0.35 + 1.6 * uHigh + 0.6 * uBeat);
      float ang = atan(q.y + 0.55, q.x), rad = length(q.xy - vec2(0.0, -0.55));
      float fur = pow(0.5 + 0.5 * sin(ang * 70.0 + 3.0 * vnoise(q * 3.0)), 14.0) * pow(0.5 + 0.5 * sin(rad * 90.0 - t * 1.5), 3.0) * smoothstep(0.6, 1.6, rad);
      vec3 sparkle = mix(vec3(1.0, 0.55, 0.85), uColA, 0.5);
      col = vec3(0.010, 0.006, 0.009) * (0.4 + dif) + sparkle * glit * (uOpt == 2 ? 1.3 : 0.9);
      if (uOpt == 0) col += uColA * fur * (0.10 + 0.25 * uLevel) * (part < 1.5 ? 1.0 : 0.4);
      // the outline: the silhouette and the face's own edge (option 1: a thick flat neon line, like the sticker)
      float line = uOpt == 1 ? smoothstep(0.55, 0.75, 1.0 - nv) + edge : rim * rim + 0.6 * edge;
      col += uColA * line * (1.15 + 1.6 * uBeat + 0.9 * uBass) * (uOpt == 1 ? 1.6 : 1.0) + uColA * pow(rim, 8.0) * 2.0;
      if (uOpt == 3) { float wire = gridLine(q * vec3(5.0, 5.0, 5.0), 1.0); col = vec3(0.02, 0.005, 0.015) + sparkle * glit * 0.6 + mix(uColA, vec3(0.45, 0.9, 1.6), 0.5 + 0.5 * sin(q.y * 3.0 + t)) * wire * (0.45 + 0.4 * uBass) + uColA * line * 1.2; }
      if (uOpt == 2) col += uColA * 0.10 * smoothstep(0.2, 0.9, vnoise(q * 4.0 + t * 0.2));
      if (part < 0.5) {
        // the cat's own marks: the tabby M on the brow, the whisker pads, the lids and brows in neon
        float mm = (uOpt == 1 || uOpt == 0) ? smoothstep(0.035, 0.0, abs(q.y - (0.75 + 0.18 * abs(sin(q.x * 6.0)))) ) * step(abs(q.x), 0.45) : 0.0;
        vec2 pd = vec2(abs(q.x) - 0.32, q.y + 1.15); float pads = smoothstep(0.30, 0.22, length(pd * vec2(1.0, 1.3)));
        col += uColA * (feat.x * 0.9 + feat.z * 0.55 + mm * 0.9) * (0.8 + 0.6 * uBeat);
        col += uColA * pads * (uOpt == 1 ? 0.0 : 0.08) + uColA * smoothstep(0.03, 0.0, abs(length(pd * vec2(1.0, 1.3)) - 0.26)) * (uOpt == 1 ? 0.9 : 0.35);
        col += mix(uColA, vec3(1.6, 0.8, 1.2), 0.5) * feat.w * (0.9 + 0.5 * uBass);
        col += uColA * feat.y * 0.75;
      }
      if (part > 1.5) { col = mix(col, mix(vec3(1.3, 0.85, 1.1), uColA, uOpt == 2 ? 0.6 : 0.2) * (0.25 + 0.6 * glit + 0.4 * dif), inner * 0.8); col += uColA * pow(rim, 1.5) * 0.6; }
    } else if (uLook == 1) {
      // TOXIC GLITCH: a black cat's head; the skin is one of four: wireframe grid / radioactive veins / datamosh / hazard hex plates
      vec3 gq = q; float band = floor(gq.y * 7.0 + 0.5);
      gq.x += uGlitch * 0.18 * (hash1(vec3(band, floor(t * 12.0), 3.0)) - 0.5) * step(0.55, hash1(vec3(band, floor(t * 9.0), 1.0)));
      float scan = 0.75 + 0.25 * sin(W.y * 40.0 - t * 6.0), drive = 0.75 + 0.7 * uBass + 0.5 * uBeat;
      col = vec3(0.006, 0.014, 0.004) * (0.5 + dif);
      if (uOpt == 0) {
        vec3 gs = gq * 7.0; float fine = max(1.0 - smoothstep(0.0, fwidth(gs.x) * 3.0 + 0.01, abs(fract(gs.x * 3.0) - 0.5)), 1.0 - smoothstep(0.0, fwidth(gs.y) * 3.0 + 0.01, abs(fract(gs.y * 3.0) - 0.5))) * 0.18;
        col += uColA * (gridLine(gs, 1.2) * (0.55 + 0.45 * dif) + fine) * scan * drive;
      } else if (uOpt == 1) {
        float n = vnoise(q * 3.0 + vec3(0.0, -t * 0.15, 0.0)) + 0.5 * vnoise(q * 7.0);
        float vein = smoothstep(0.06, 0.0, abs(fract(n * 2.0) - 0.5) - 0.0) ; vein = pow(1.0 - abs(fract(n * 2.2) - 0.5) * 2.0, 10.0);
        float pulse = 0.5 + 0.5 * sin(n * 12.0 - t * (3.0 + 6.0 * uLevel));
        col += uColA * vein * (0.5 + 1.2 * pulse * drive) + uColA * 0.04 * smoothstep(0.6, 1.2, n);
      } else if (uOpt == 2) {
        float rows = floor(W.y * 60.0 + floor(t * 8.0)), sh = (hash1(vec3(rows, floor(t * 15.0), 2.0)) - 0.5) * (0.04 + 0.25 * uGlitch);
        float stripe = step(0.5, fract((q.x + sh) * 9.0 + hash1(vec3(rows, 1.0, 1.0)) * 3.0));
        float blk = step(0.82 - 0.3 * uGlitch, hash1(vec3(floor(q.xy * vec2(6.0, 9.0)), floor(t * 6.0))));
        col += mix(uColA, uColB, stripe) * (0.10 + 0.5 * blk) * scan * drive + uColA * gridLine(gq * 7.0, 1.0) * 0.25;
      } else {
        float e = hexEdge(q.xy * 4.2 + vec2(q.z * 2.0, 0.0)), seam = smoothstep(0.06, 0.0, e);
        float plate = hash1(vec3(floor(q.xy * 4.2), 3.0));
        col = vec3(0.012, 0.016, 0.012) * (0.3 + dif * (0.8 + 0.4 * plate)) + vec3(0.25, 0.3, 0.25) * pow(max(dot(reflect(-V, N), L), 0.0), 30.0) * 0.6;
        col += uColA * seam * (0.6 + 0.9 * drive * (0.5 + 0.5 * sin(plate * 20.0 + t * 4.0)));
      }
      col += uColB * pow(rim, 1.6) * (0.55 + 1.2 * uKickE) + uColA * pow(rim, 6.0) * 1.4 + uColA * edge * 0.9;
      col += uColB * smoothstep(0.55, 0.95, vnoise(q * 2.2 + vec3(0.0, t * 0.3, 0.0))) * 0.12;
      if (part < 0.5) { vec2 pd = vec2(abs(q.x) - 0.32, q.y + 1.15); col += uColA * (feat.x * 0.7 + feat.z * 0.6 + feat.y * 0.5) + uColB * feat.w * 0.6 + uColA * smoothstep(0.03, 0.0, abs(length(pd * vec2(1.0, 1.3)) - 0.26)) * 0.5; }
      if (part > 1.5) {
        float metal = smoothstep(0.30, 0.6, a);
        vec3 R = reflect(-V, N); float env = 0.25 + 0.75 * pow(clamp(R.y * 0.5 + 0.5, 0.0, 1.0), 2.0) + pow(max(dot(R, normalize(vec3(0.4, 0.6, 0.7))), 0.0), 40.0) * 3.0;
        col = mix(col, mix(vec3(0.75, 0.82, 0.70) * env * (0.6 + 0.8 * uBeat), uColB * 0.8 * (0.4 + 0.8 * uBass), inner) + uColA * pow(rim, 3.0) * 0.7, max(metal, inner));
      }
    } else {
      // THE CONJURE MAN: neon pixels in the variation's colour; four ways to draw the pixel
      float cs = uOpt == 1 ? uCell * 1.6 : uOpt == 3 ? uCell * 2.2 : uCell;
      vec2 cell = floor(gl_FragCoord.xy / cs), lc = fract(gl_FragCoord.xy / cs) - 0.5;
      float lum = 0.10 + 0.55 * dif + 0.80 * rim + 0.9 * edge + (part < 0.5 ? 1.1 * feat.z + 0.8 * feat.x + 0.6 * feat.y : 0.0);
      if (part > 1.5) lum = 0.12 + 0.45 * dif + 0.9 * rim + 0.9 * smoothstep(0.45, 0.8, a);
      float hc = hash1(vec3(cell.x, 0.0, 9.0)), sp = 0.6 + 1.6 * hc, run = fract(cell.y * 0.045 + t * sp * (0.25 + 0.5 * uLevel) + hc * 7.0);
      float rain = pow(run, 14.0) * (0.6 + 1.2 * uHigh) * step(0.45, hc);
      lum = floor(clamp(lum * (0.85 + 0.35 * uBeat), 0.0, 1.6) * 3.2 + 0.5) / 3.2 + rain;
      float flick = 0.88 + 0.12 * hash1(vec3(cell, floor(t * 10.0)));
      float led;
      if (uOpt == 0) led = 1.0 - smoothstep(0.26, 0.42, length(lc));                                   // LED dots
      else if (uOpt == 1) led = step(max(abs(lc.x), abs(lc.y)), 0.42);                                   // 8-bit blocks
      else if (uOpt == 2) { led = (1.0 - smoothstep(0.0, 0.12, abs(fract(gl_FragCoord.y / (uCell * 0.75)) - 0.5) - 0.18)); lum = smoothstep(0.55, 1.1, lum) * 1.6 + rain + 0.12; }   // neon scanline wire
      else { led = (1.0 - smoothstep(0.30, 0.46, max(abs(lc.x), abs(lc.y)))) * (0.6 + 0.6 * (1.0 - length(lc))); lum += 0.25 * hash1(vec3(cell, floor(t * 3.0))) * uLevel; }   // spirit voxels
      col = mix(uColA, uColB, smoothstep(0.9, 1.5, lum)) * lum * led * flick + uColA * (uOpt == 3 ? 0.06 : 0.025) * (1.0 - led);
    }
    return col;
  }`;
  // ---------------------------------------------------------------- the face (his live mesh) and the cranium / gear (fixed in head space)
  const FACE_VS = HEAD + `
  in vec3 aPos, aNrm, aRest; in vec4 aMsk;
  out vec3 vQ, vP, vN, vW; out vec4 vMsk;
  void main() { vec4 w = uModel * vec4(aPos, 1.0); vQ = aRest; vP = aPos; vN = mat3(uModel) * aNrm; vW = w.xyz; vMsk = aMsk; gl_Position = uViewProj * w; }`;
  const FACE_FS = HEAD + SKIN + `
  in vec3 vQ, vP, vN, vW; in vec4 vMsk; out vec4 o; uniform vec3 uNose;
  void main() {
    vec3 N = normalize(vN), V = normalize(uCam - vW); if (!gl_FrontFacing) N = -N;
    // the cat's nose pad: a soft triangle on the tip of his nose (it follows his nose)
    vec2 dn = (vP.xy - uNose.xy) * vec2(1.0, 1.4); float pad = uLook < 2 ? (1.0 - smoothstep(0.10, 0.16, length(dn) + 0.5 * max(dn.y, 0.0))) * step(0.0, vP.z - uNose.z + 0.25) : 0.0;
    vec4 feat = vec4(smoothstep(0.25, 0.85, vMsk.x), smoothstep(0.25, 0.85, vMsk.y), smoothstep(0.25, 0.85, vMsk.z), pad);
    vec3 col = skin(vQ, vP, N, V, vW, 0.0, vec3(0.0), feat, smoothstep(0.3, 0.9, vMsk.w));
    // the look arrives as a sweep from the crown down (a lit edge runs over the face)
    float edge = mix(3.0, -3.2, uForm), seen = smoothstep(edge - 0.05, edge + 0.05, vQ.y), lit = exp(-pow((vQ.y - edge) / 0.06, 2.0));
    o = vec4((col * seen + uColA * lit * 2.0) * uGain, seen);
  }`;
  const SHELL_VS = HEAD + `
  in vec3 aPos, aNrm, aCol; out vec3 vQ, vN, vW, vC;
  void main() { vec4 w = uModel * vec4(aPos, 1.0); vQ = aPos; vN = mat3(uModel) * aNrm; vW = w.xyz; vC = aCol; gl_Position = uViewProj * w; }`;
  const SHELL_FS = HEAD + SKIN + `
  in vec3 vQ, vN, vW, vC; out vec4 o; uniform float uPart;
  void main() {
    vec3 N = normalize(vN), V = normalize(uCam - vW); if (!gl_FrontFacing) N = -N;
    vec3 col = skin(vQ, vQ, N, V, vW, uPart, vC, vec4(0.0), 0.0);
    float edge = mix(3.0, -3.2, uForm), seen = smoothstep(edge - 0.05, edge + 0.05, vQ.y), lit = exp(-pow((vQ.y - edge) / 0.06, 2.0));
    if (seen < 0.02 && lit < 0.02) discard;
    o = vec4((col * seen + uColA * lit * 2.0) * uGain, 1.0);
  }`;
  // ---------------------------------------------------------------- the eyes: the lid opening (it closes with a blink), lit from inside
  const EYE_VS = HEAD + `
  in vec4 aEye; out vec3 vP; out float vIn;
  void main() { vP = aEye.xyz; vIn = aEye.w; gl_Position = uViewProj * (uModel * vec4(aEye.xyz, 1.0)); }`;
  const EYE_FS = HEAD + `
  in vec3 vP; in float vIn; out vec4 o; uniform vec3 uIris; uniform float uOpen, uDead;
  void main() {
    vec2 d = vP.xy - uIris.xy; float lid = smoothstep(0.0, 0.32, vIn);
    vec3 col;
    if (uLook < 2) {
      // a cat's eye: the whole opening glows, a hot ring round a black SLIT pupil (it widens on the bass), a white glint
      float r = length(d / vec2(1.0, 0.85)), slit = 1.0 - smoothstep(0.024 + 0.022 * uBass, 0.040 + 0.022 * uBass, abs(d.x) + 0.10 * max(abs(d.y) - 0.05, 0.0));
      vec3 c = uLook == 0 ? mix(vec3(1.7, 0.75, 1.3), uColA, smoothstep(0.02, 0.20, r)) : mix(vec3(1.4, 1.75, 0.4), uColA, smoothstep(0.02, 0.18, r));
      col = c * (1.3 + 1.4 * exp(-r * r * 30.0)) * (1.0 - 0.94 * slit) + vec3(2.2) * exp(-dot(d - vec2(-0.05, 0.05), d - vec2(-0.05, 0.05)) * 900.0);
      col = col * lid + uColA * exp(-pow(vIn / 0.08, 2.0)) * 2.2;
      col = mix(col, uColA * 0.10 * lid, uDead);                         // the X eye: dark under the X
    } else {
      // the Conjure Man: two burning coals in the variation's colour
      float r = length(d);
      col = (mix(vec3(1.9), uColB, smoothstep(0.0, 0.10, r)) * 2.2 * exp(-r * r * 40.0) + uColA * 0.9) * lid + uColA * exp(-pow(vIn / 0.07, 2.0)) * 1.6;
    }
    o = vec4(col * uOpen * (0.9 + 0.35 * uBeat) * uGain, 1.0);
  }`;
  // ---------------------------------------------------------------- ribbons of light (whiskers, fangs, the X, lightning, the beard)
  const RB_VS = `#version 300 es
  precision highp float; layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform mat4 uViewProj; out vec4 vC; out float vU;
  void main() { gl_Position = uViewProj * vec4(aP.xyz, 1.0); vC = aC; vU = aP.w; }`;
  const RB_FS = `#version 300 es
  precision highp float; in vec4 vC; in float vU; out vec4 o; uniform float uGain;
  void main() { float u = vU * vU, a = 1.3 * exp(-u * 9.0) + 0.25 * exp(-u * 2.0); a *= 1.0 - smoothstep(0.85, 1.0, abs(vU)); o = vec4(vC.rgb * (vC.a * a * uGain), 1.0); }`;
  // a solid sheet (the mouth's dark inside, depth written)
  const SOL_VS = `#version 300 es
  precision highp float; in vec3 aPos; uniform mat4 uModel, uViewProj; void main() { gl_Position = uViewProj * (uModel * vec4(aPos, 1.0)); }`;
  const SOL_FS = `#version 300 es
  precision highp float; out vec4 o; uniform vec3 uC; void main() { o = vec4(uC, 1.0); }`;
  // ---------------------------------------------------------------- the field behind the head (head units round the head)
  const BG_VS = HEAD + `
  in vec2 aQ; uniform vec3 uRight, uUp, uCentre; uniform vec4 uBox; uniform float uSc; out vec2 vH;
  void main() { vH = mix(uBox.xy, uBox.zw, aQ); vec3 w = uCentre + (uRight * vH.x + uUp * vH.y) * uSc; gl_Position = uViewProj * vec4(w, 1.0); }`;
  const BG_FS = HEAD + `
  in vec2 vH; out vec4 o;
  float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  float paw(vec2 p) { float d = length((p - vec2(0.0, -0.10)) / vec2(1.25, 1.0)) - 0.16; d = min(d, length(p - vec2(-0.19, 0.10)) - 0.065); d = min(d, length(p - vec2(-0.07, 0.19)) - 0.065); d = min(d, length(p - vec2(0.07, 0.19)) - 0.065); return min(d, length(p - vec2(0.19, 0.10)) - 0.065); }
  float flake(vec2 p) { float a = atan(p.y, p.x), r = length(p); float arm = abs(sin(a * 3.0)); float d = abs(r * sin(mod(a + 0.5236, 1.0472) - 0.5236)) - 0.012; d = max(d, r - 0.22); float br = abs(fract(r * 9.0) - 0.5) * 0.11 + abs(r * sin(mod(a + 0.5236, 1.0472) - 0.5236) - 0.04 * fract(r * 9.0)) - 0.01; return min(d, max(br, r - 0.2)); }
  void main() {
    vec2 h = vH; float t = uTime;
    float fall = smoothstep(0.0, 1.0, (length(h / vec2(4.0, 5.2)) - 0.25) / 0.75);
    float fade = (1.0 - smoothstep(0.80, 1.0, abs(h.x) / 4.3)) * (1.0 - smoothstep(0.80, 1.0, abs(h.y - 0.0) / 6.0));
    vec3 col = vec3(0.0);
    if (uLook == 0) {
      // pink BINARY RAIN (0s and 1s fall in columns, brightest at the head of a run), snowflakes and paw prints drift
      vec2 g = vec2(h.x * 4.2, h.y * 2.6); vec2 c = floor(g), f = fract(g) - 0.5;
      float hc = hash1(vec3(c.x, 1.0, 2.0)), run = fract(-c.y * 0.06 + t * (0.25 + 0.35 * hc) * (0.7 + 0.8 * uLevel) + hc * 5.0);
      float bit = step(0.5, hash1(vec3(c, floor(t * 3.0 + hc * 9.0))));
      float glyph = bit > 0.5 ? 1.0 - smoothstep(0.04, 0.09, box(f, vec2(0.05, 0.30))) : 1.0 - smoothstep(0.03, 0.07, abs(length(f / vec2(0.55, 1.0)) - 0.20));
      col += uColA * glyph * (pow(run, 6.0) * 1.3 + 0.10) * step(0.35, hc) * 0.55;
      for (int i = 0; i < 9; i++) {
        float fi = float(i), hx = hash1(vec3(fi, 5.0, 1.0)), hy = hash1(vec3(fi, 9.0, 4.0));
        vec2 at = vec2((hx * 2.0 - 1.0) * 3.6, 5.5 - mod(t * (0.20 + 0.15 * hy) + hy * 11.0, 11.0)); at.x += 0.3 * sin(t * 0.5 + fi);
        vec2 p = (h - at) / (0.55 + 0.3 * hy);
        if (i < 4) { float s = 1.0 + 0.25 * uBeat; float d = paw(p / s); col += uColA * ((1.0 - smoothstep(0.0, 0.02, d)) * 0.35 + exp(-max(d, 0.0) * 30.0) * 0.55) * (0.6 + 0.8 * uBeat); }
        else { float d = flake(p * 1.4); col += vec3(1.3, 1.1, 1.25) * (1.0 - smoothstep(0.0, 0.02, d)) * 0.55; }
      }
    } else if (uLook == 1) {
      // HUD rings round the head, glitch code blocks in green and purple, a scan
      float r = length(h * vec2(1.0, 0.82)), a = atan(h.y, h.x);
      for (int i = 0; i < 4; i++) { float fi = float(i), rr = 2.0 + fi * 0.55, seg = step(0.35, fract(a * (1.5 + fi) / 6.283 + t * (0.05 + 0.04 * fi) * (mod(fi, 2.0) * 2.0 - 1.0))); col += uColA * (1.0 - smoothstep(0.0, 0.03 + 0.03 * fi, abs(r - rr))) * seg * (0.30 + 0.5 * uBass); }
      vec2 g = h * vec2(3.0, 5.0); vec2 c = floor(g); float k = floor(t * (4.0 + 10.0 * uGlitch));
      float on = step(0.86 - 0.12 * uGlitch, hash1(vec3(c, k)));
      vec2 f = fract(g); float blk = step(0.08, f.x) * step(0.15, f.y) * step(f.x, 0.92) * step(f.y, 0.85);
      col += mix(uColA, uColB, step(0.6, hash1(vec3(c, k + 3.0)))) * on * blk * 0.55 * step(1.8, r);
      col += uColA * 0.10 * pow(0.5 + 0.5 * sin(h.y * 3.0 - t * 4.0), 30.0);
    } else {
      // pixel CODE RAIN in the variation's colour (dot cells)
      vec2 cell = floor(gl_FragCoord.xy / uCell), lc = fract(gl_FragCoord.xy / uCell) - 0.5;
      float hc = hash1(vec3(cell.x, 4.0, 1.0)), run = fract(cell.y * 0.025 + t * (0.3 + 0.6 * hc) * (0.6 + 0.9 * uLevel) + hc * 9.0);
      float led = 1.0 - smoothstep(0.22, 0.40, length(lc));
      col += mix(uColA, uColB, pow(run, 20.0)) * led * (pow(run, 8.0) * 1.0 + 0.04) * step(0.25, hc) * 0.6;
    }
    o = vec4(col * fall * fade * uForm * uGain, 0.0);
  }`;


  // ---------------------------------------------------------------- REAL-TIME MODEL (the Hatter): Meshy's mesh + PBR maps, on his head
  // the model is fitted to his face (its two lens rings onto his two eyes), turns with his head (uModel), its lower jaw swings
  // open with his (uJaw about uHinge, weighted per point), each lens ring glows with that eye open (a blink dims it).
  const RT_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUV; layout(location=3) in float aJaw;
  uniform mat4 uModel, uViewProj, uFit; uniform vec3 uHinge; uniform float uJaw, uForm;
  out vec3 vW, vN, vM; out vec2 vUV;
  void main() {
    float a = uJaw * aJaw, c = cos(a), s = sin(a);
    vec3 d = aPos - uHinge, p = uHinge + vec3(d.x, d.y * c - d.z * s, d.y * s + d.z * c), n = vec3(aNrm.x, aNrm.y * c - aNrm.z * s, aNrm.y * s + aNrm.z * c);
    vec4 w = uModel * (uFit * vec4(p, 1.0)); vW = w.xyz; vN = mat3(uModel) * mat3(uFit) * n; vM = aPos; vUV = vec2(aUV.x, 1.0 - aUV.y);
    gl_Position = uViewProj * w;
  }`;
  const RT_FS = `#version 300 es
  precision highp float;
  in vec3 vW, vN, vM; in vec2 vUV; out vec4 o;
  uniform sampler2D uBase, uOrm, uNrm; uniform int uHasN; uniform vec3 uCam, uRight, uUp, uFwd; uniform float uGain, uForm, uOpenL, uOpenR, uBass, uBeat, uLevel, uTime, uGlowK, uSheenK, uBrassK, uTopY, uBotY;
  const float PI = 3.14159265;
  float D_GGX(float nh, float r) { float a = r * r, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d + 1e-5); }
  float V_SG(float nl, float nv, float r) { float k = (r + 1.0) * (r + 1.0) / 8.0; return 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) + 1e-5); }
  vec3 F_S(float vh, vec3 f0) { return f0 + (1.0 - f0) * pow(1.0 - vh, 5.0); }
  // the stage: a warm key up-left in front, a crimson rim back-left, a cool rim back-right, a dim fill (the Cycles hero's rig)
  vec3 lit(vec3 N, vec3 V, vec3 base, float rough, float metal, float sheen, vec3 L, vec3 C) {
    vec3 H = normalize(L + V); float nl = max(dot(N, L), 0.0), nv = max(dot(N, V), 1e-3), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
    vec3 f0 = mix(vec3(0.04), base, metal), F = F_S(vh, f0);
    vec3 spec = D_GGX(nh, rough) * V_SG(nl, nv, rough) * F, dif = (1.0 - F) * (1.0 - metal) * base / PI;
    // velvet: light caught on the nap at grazing angles (a sheen lobe), and the pile soaks the direct light a little
    float fz = pow(1.0 - nv, 2.5) * (0.35 + 0.65 * nl) + 0.6 * pow(1.0 - nh, 4.0) * nl;
    vec3 sh = sheen * uSheenK * base * 2.4 * fz;
    return (dif * mix(1.0, 0.8, sheen) + spec * mix(1.0, 0.35, sheen)) * C * nl * PI + sh * C;
  }
  // the reflections a polished part sees: the key's soft box, the two rims, a warm floor bounce
  vec3 env(vec3 R, float rough, vec3 Lk, vec3 Lr, vec3 Lc) {
    float e = mix(90.0, 3.0, rough), k = 1.0 + e * 0.06;
    return vec3(1.0, 0.84, 0.66) * 2.6 * pow(max(dot(R, Lk), 0.0), e) * k + vec3(1.0, 0.35, 0.15) * 1.6 * pow(max(dot(R, Lr), 0.0), e) * k + vec3(0.35, 0.55, 1.0) * 1.3 * pow(max(dot(R, Lc), 0.0), e) * k
         + mix(vec3(0.05, 0.03, 0.02), vec3(0.12, 0.08, 0.05), smoothstep(-0.6, 0.8, dot(R, uUp)));
  }
  void main() {
    vec4 b = texture(uBase, vUV), m = texture(uOrm, vUV);
    vec3 base = b.rgb; float sheen = b.a, rough = clamp(m.g, 0.06, 1.0), metal = m.b, glow = m.a;
    vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(uCam - vW);
    if (uHasN == 1) {
      vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUV), du2 = dFdy(vUV);
      vec3 dp2p = cross(dp2, N), dp1p = cross(N, dp1), T = dp2p * du1.x + dp1p * du2.x, B = dp2p * du1.y + dp1p * du2.y;
      float im = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-12);
      vec3 tn = texture(uNrm, vUV).xyz * 2.0 - 1.0; tn.y = -tn.y;      // (the UVs were flipped in v)
      vec3 Nm = normalize(mat3(T * im, B * im, N) * tn); if (!any(isnan(Nm))) N = Nm;
    }
    // brass reads a touch lighter and warmer (the owner's note)
    base = mix(base, base * vec3(1.12, 1.06, 0.92) * uBrassK, metal);
    vec3 Lk = normalize(-uRight * 0.55 + uUp * 0.55 - uFwd * 0.85), Lr = normalize(-uRight * 0.9 + uUp * 0.25 + uFwd * 0.9), Lc = normalize(uRight * 0.9 + uUp * 0.15 + uFwd * 0.8), Lf = normalize(uRight * 0.7 - uFwd * 0.6 - uUp * 0.1);
    vec3 col = lit(N, V, base, rough, metal, sheen, Lk, vec3(1.0, 0.84, 0.66) * 2.5)
             + lit(N, V, base, rough, metal, sheen, Lr, vec3(1.0, 0.35, 0.15) * 2.6)
             + lit(N, V, base, rough, metal, sheen, Lc, vec3(0.35, 0.55, 1.0) * 2.0)
             + lit(N, V, base, rough, metal, sheen, Lf, vec3(0.9, 0.75, 0.6) * 0.25);
    float nv = max(dot(N, V), 1e-3); vec3 f0 = mix(vec3(0.04), base, metal);
    vec3 Fa = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
    col += env(reflect(-V, N), rough, Lk, Lr, Lc) * Fa * mix(0.35, 1.0, metal);
    col += base * (1.0 - metal) * vec3(0.05, 0.035, 0.03);                 // (the haze's ambient)
    // the lens rings: glowing in their own colour, brighter on the beat, dimmed by a blink of that eye
    float open = vM.x < 0.0 ? uOpenL : uOpenR;
    col += base * glow * uGlowK * (0.25 + 0.75 * open) * (1.0 + 0.35 * uBass + 0.45 * uBeat);
    // the inside of the mouth (the back faces seen as the jaw opens): a dark crimson throat
    if (!gl_FrontFacing) col = vec3(0.05, 0.004, 0.006) + col * 0.05;
    // the look arrives as a sweep from the crown down (a lit edge runs over it)
    float edge = mix(uTopY + 0.1, uBotY - 0.1, uForm), seen = smoothstep(edge - 0.03, edge + 0.03, vM.y), lt = exp(-pow((vM.y - edge) / 0.035, 2.0));
    if (seen < 0.01 && lt < 0.02) discard;
    o = vec4((col * seen + vec3(1.6, 0.25, 0.1) * lt * 2.0) * uGain, 1.0);
  }`;

  // ================================================================ geometry
  const EYE_RING = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]];
  // the cranium: an egg behind the face (a cat's is wider at the cheeks), lat-long, with its normals
  function shell(look) {
    const c = [0, 0.10, -0.90], r = look === 'conjure' ? [1.08, 1.40, 1.22] : [1.24, 1.38, 1.24], S = 48, RG = 28, v = [], ix = [];
    for (let j = 0; j <= RG; j++) for (let i = 0; i <= S; i++) {
      const a = j / RG * Math.PI, b = i / S * 2 * Math.PI, sx = Math.sin(a) * Math.cos(b), sy = Math.cos(a), sz = Math.sin(a) * Math.sin(b);
      // cats: the cheeks puff out low on the sides
      const puff = look === 'conjure' ? 1 : 1 + 0.16 * Math.exp(-Math.pow((sy + 0.45) / 0.30, 2)) * Math.abs(sx);
      const p = [c[0] + r[0] * sx * puff, c[1] + r[1] * sy, c[2] + r[2] * sz];
      let n = [sx / r[0], sy / r[1], sz / r[2]]; const l = Math.hypot(n[0], n[1], n[2]); n = n.map((x) => x / l);
      v.push(p[0] * 0.97, p[1] * 0.97 + 0.003, p[2] * 0.97 - 0.02, n[0], n[1], n[2], 0, 0, 0);
    }
    for (let j = 0; j < RG; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    return { v: new Float32Array(v), ix: new Uint32Array(ix) };
  }
  const mulberry = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

  // ================================================================ the head's own parts, made here (until the owner picks a treatment;
  // then the picked parts come from Meshy 7.5 + Blender as mask/v9/hostmask-<look>.json/.bin and take their place)
  // A part = a surface f(u, v) -> [x, y, z] in head space and its colour (alb: 0 dark .. 1 bright = inner fur / metal / beads).
  function surf(out, nu, nv, f, alb, wrapU) {
    const base = out.v.length / 9, P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
    const at = (i, j) => P[Math.min(nv, Math.max(0, j)) * (nu + 1) + (wrapU ? ((i % nu) + nu) % nu : Math.min(nu, Math.max(0, i)))];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = at(i, j), a = at(i + 1, j), b = at(i - 1, j), c = at(i, j + 1), d = at(i, j - 1);
      const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]; const l = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map((x) => x / l);
      const al = alb(i / nu, j / nv); out.v.push(p[0], p[1], p[2], n[0], n[1], n[2], al, al, al);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i; out.ix.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); }
  }
  /** a cat ear: a curved shell, its front cupped (the inner fur bright), standing on the cranium. shape: height, width, tip round, notch */
  function ear(out, side, { h = 1.25, w = 0.95, round = 0.0, notch = 0, lean = 0.22, tuft = 0 } = {}) {
    const bx = side * 0.80, by = 1.20, bz = -0.55;
    const edge = (u) => { const s = u * 2 - 1, x = s * w / 2, prof = 1 - Math.abs(s); let y = h * Math.pow(prof, 1.0 - 0.55 * round); if (notch && side > 0 && s > 0.15 && s < 0.45) y -= 0.18 * Math.sin((s - 0.15) / 0.3 * Math.PI); return [x, y]; };
    for (const face of [1, -1]) surf(out, 16, 10, (u, v) => {
      const [x, y] = edge(u), yy = y * v, cup = face * (0.10 + 0.08 * Math.sin(Math.PI * u)) * Math.sin(Math.PI * Math.min(1, v * 1.2)) * (face > 0 ? -1 : 1);
      const xx = x * (1 - 0.35 * v * v), out_ = side * lean * yy; return [bx + side * xx * 0.15 + xx + out_, by + yy, bz + cup + 0.05 * face - 0.12 * yy];
    }, (u, v) => (face > 0 ? (Math.abs(u - 0.5) < 0.32 - 0.25 * v && v < 0.85 ? 0.8 + (tuft ? 0.2 : 0) : 0.15) : 0.08));
  }
  function collar(out) {
    const cy = -2.45, cz = -0.80, rx = 1.10, rz = 0.92, tilt = 0.18;
    const ring = (a, r0, dy) => [Math.cos(a) * rx * r0, cy + dy + Math.sin(a) * tilt * 0.4, cz + Math.sin(a) * rz * r0];
    surf(out, 48, 6, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2; const r = 1 + 0.05 * Math.cos(b); return ring(a, r, 0.13 * Math.sin(b)); }, () => 0.12, true);
    for (let k = 0; k < 14; k++) {
      const a = (k + 0.5) / 14 * Math.PI * 2; if (Math.sin(a) > 0.6) continue;      // (the back of the neck: none)
      const c = ring(a, 1.05, 0), d = [Math.cos(a), 0, Math.sin(a) * rz / rx], l = Math.hypot(d[0], d[2]); d[0] /= l; d[2] /= l;
      surf(out, 10, 4, (u, v) => { const b = u * Math.PI * 2, r = 0.075 * (1 - v), t2 = [-d[2], 0, d[0]]; return [c[0] + d[0] * v * 0.42 + (t2[0] * Math.cos(b)) * r, c[1] + Math.sin(b) * r, c[2] + d[2] * v * 0.42 + (t2[2] * Math.cos(b)) * r]; }, () => 0.75, true);
    }
    const fr = ring(Math.PI * 1.5 + Math.PI, 1.06, 0);      // (the front: a = PI / 2 is +z)
    const f2 = ring(Math.PI / 2, 1.08, -0.05);
    surf(out, 24, 8, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2, R = 0.26 + 0.035 * Math.cos(b); return [f2[0] + Math.cos(a) * R, f2[1] - 0.30 + Math.sin(a) * R, f2[2] + 0.04 + 0.035 * Math.sin(b)]; }, () => 0.8, true);
    void fr;
  }
  /** the Conjure Man's wide hat: a tall rounded crown with a pinch, a wide brim that rolls, a band of beads (bright) */
  function hat(out) {
    const cy = 1.05, cz = -0.80;
    surf(out, 40, 10, (u, v) => { const a = u * Math.PI * 2, r = 1.30 * (1 - 0.18 * v) * (1 - 0.6 * Math.pow(Math.max(0, v - 0.82) / 0.18, 2)), y = cy + v * 1.55 - 0.08 * Math.cos(a * 2) * v; return [Math.cos(a) * r * (1 - 0.05 * Math.cos(2 * a)), y, cz + Math.sin(a) * r * 0.92]; }, (u, v) => (v < 0.16 ? 0.9 * (0.5 + 0.5 * Math.cos(u * 140)) : 0.25), true);
    surf(out, 48, 6, (u, v) => { const a = u * Math.PI * 2, r = 1.30 + v * 1.65, droop = -0.35 * v * v * (0.6 + 0.4 * Math.sin(a)) + 0.25 * v * v * Math.pow(Math.cos(a), 2); return [Math.cos(a) * r, cy + 0.02 + droop, cz + Math.sin(a) * r * 0.92]; }, (u, v) => (v > 0.9 ? 0.6 : 0.2), true);
  }
  const GEAR_OPT = {
    neoncat: [{ ears: { round: 0.75, h: 1.05, w: 1.05 } }, { ears: { h: 1.35, w: 0.92 } }, { ears: { h: 1.45, w: 0.95, tuft: 1 } }, { ears: { h: 1.55, w: 0.85, lean: 0.32 } }],
    toxiccat: [{ ears: { h: 1.35, w: 0.95, notch: 1 }, collar: 1 }, { ears: { h: 1.30, w: 1.0, notch: 1 }, collar: 1 }, { ears: { h: 1.45, w: 0.9 }, collar: 1 }, { ears: { h: 1.25, w: 1.05, notch: 1, lean: 0.3 }, collar: 1 }],
    conjure: [{ hat: 1 }, { hat: 1 }, { hat: 1 }, { hat: 1 }],
    hatter: [{}],
  };
  function procGear(look, opt) {
    const o = GEAR_OPT[look][opt] || GEAR_OPT[look][0], out = { v: [], ix: [] };
    if (o.ears) { ear(out, -1, o.ears); ear(out, 1, o.ears); }
    if (o.collar) collar(out);
    if (o.hat) hat(out);
    return { v: new Float32Array(out.v), ix: new Uint32Array(out.ix) };
  }
  const OPTIONS = {
    neoncat: ['Glitter Plush', 'Neon Line Art', 'Sparkle Couture', 'Holo Wire'],
    toxiccat: ['Wireframe Grid', 'Radioactive Veins', 'Datamosh Glitch', 'Hazard Hex Plates'],
    conjure: ['LED Dots', '8-Bit Blocks', 'Neon Scanline Wire', 'Spirit Voxels'],
    hatter: ['Velvet & Brass'],
  };
  const OPT = { neoncat: 0, toxiccat: 0, conjure: 0, hatter: 0 };

  // ================================================================ the look
  function createHost(G, { base = HERE } = {}) {
    const gl = G.gl;
    const st = { want: 'classic', look: null, k: 0, e: 0, need: 0, prog: null, gear: {}, gearAsk: {}, shell: {}, throws: 0, broken: false, failed: '', drew: 0, lastT: null, kickE: 0, glitch: 0, iris: [null, null], swapK: 1, varSeen: 0, arcs: [], rnd: mulberry(0x40c47), meshSet: null, core: null };
    const MAXV = 24000, rbData = new Float32Array(MAXV * 8); let rbN = 0;
    const eyeData = new Float32Array(2 * 16 * 3 * 4), mouthData = new Float32Array(20 * 3 * 3);
    const PX = new Float32Array(96 * 3), PW = new Float32Array(96), PL = new Float32Array(96);

    function programs() {
      if (st.prog) return st.prog;
      const P = st.prog = { face: G.program(FACE_VS, FACE_FS), shell: G.program(SHELL_VS, SHELL_FS), eye: G.program(EYE_VS, EYE_FS), rb: G.program(RB_VS, RB_FS), sol: G.program(SOL_VS, SOL_FS), bg: G.program(BG_VS, BG_FS) };
      P.quadVao = gl.createVertexArray(); gl.bindVertexArray(P.quadVao); G.attrib(P.bg, 'aQ', G.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1])), 2);
      P.eyeBuf = G.buffer(eyeData, true); P.eyeVao = gl.createVertexArray(); gl.bindVertexArray(P.eyeVao); G.attrib(P.eye, 'aEye', P.eyeBuf, 4);
      P.mouthBuf = G.buffer(mouthData, true); P.mouthVao = gl.createVertexArray(); gl.bindVertexArray(P.mouthVao); G.attrib(P.sol, 'aPos', P.mouthBuf, 3);
      P.rbVao = gl.createVertexArray(); P.rbBuf = gl.createBuffer(); gl.bindVertexArray(P.rbVao); gl.bindBuffer(gl.ARRAY_BUFFER, P.rbBuf); gl.bufferData(gl.ARRAY_BUFFER, MAXV * 32, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
      gl.bindVertexArray(null);
      return P;
    }
    /** a mesh with pos, nrm, col (9 floats a point) + its indices -> a VAO for the shell program */
    function meshVao(v, ix) {
      const P = programs(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = G.buffer(v);
      G.attrib(P.shell, 'aPos', b, 3, { stride: 36, offset: 0 }); G.attrib(P.shell, 'aNrm', b, 3, { stride: 36, offset: 12 }); G.attrib(P.shell, 'aCol', b, 3, { stride: 36, offset: 24 });
      const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
      gl.bindVertexArray(null); return { vao, n: ix.length };
    }
    function procOf(look, o) { const k = look + o; if (!st.proc) st.proc = {}; if (!st.proc[k]) { const g = procGear(look, o); st.proc[k] = meshVao(g.v, g.ix); } return st.proc[k]; }
    function shellOf(look) { if (!st.shell[look]) { const s = shell(look); st.shell[look] = meshVao(s.v, s.ix); } return st.shell[look]; }
    /** the look's accessories (Blender's export: mask/v9/hostmask-<look>.json + .bin; parts each with its own range) */
    function gearOf(look) {
      if (st.gear[look] !== undefined) return st.gear[look];
      if (st.gearAsk[look] || typeof fetch !== 'function') return null;
      st.gearAsk[look] = Promise.all([fetch(base + 'hostmask-' + look + '.json').then((r) => (r.ok ? r.json() : null)), fetch(base + 'hostmask-' + look + '.bin').then((r) => (r.ok ? r.arrayBuffer() : null))])
        .then(([meta, bin]) => {
          if (!meta || !bin) { st.gear[look] = null; return; }
          const v = new Float32Array(bin, 0, meta.points * 9), ix = new Uint32Array(bin, meta.points * 36, meta.indices), m = meshVao(v, ix);
          st.gear[look] = { ...m, parts: meta.parts || [] };
        }, () => { st.gear[look] = null; });
      return null;
    }

    /** the real-time model (Blender's export: mask/v9/hostmask-<look>-rt.json/.bin + its 3 maps) */
    function rtOf(look) {
      if (!st.rt) st.rt = {};
      if (st.rt[look] !== undefined) return st.rt[look];
      if (!st.rtAsk) st.rtAsk = {};
      if (st.rtAsk[look] || typeof fetch !== 'function') return null;
      const url = (f) => base + f;
      // a map as straight (not premultiplied) pixels: the base's alpha is the velvet mask and must not darken its colour
      const viaImg = (bl) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('image decode')); im.src = URL.createObjectURL(bl); });
      const img = (f) => fetch(url(f)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(f + ' ' + r.status))))
        .then((bl) => (typeof createImageBitmap === 'function' ? createImageBitmap(bl, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => viaImg(bl)) : viaImg(bl)))
        .then((im) => { st.rtStage = (st.rtStage || 0) + 1; return im; });
      st.rtStage = 0;
      st.rtAsk[look] = fetch(url('hostmask-' + look + '-rt.json')).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no rt json'))))
        .then((meta) => Promise.all([meta, fetch(url('hostmask-' + look + '-rt.bin')).then((r) => r.arrayBuffer()), img(meta.textures.base), img(meta.textures.orm), meta.textures.nrm ? img(meta.textures.nrm) : null]))
        .then(([meta, bin, iB, iO, iN]) => {
          if (!meta.anchors || !meta.anchors.lensRed || !meta.anchors.lensBlue) throw new Error('the export found no lens anchors');
          const prog = G.program(RT_VS, RT_FS), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
          const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(bin, 0, meta.points * 9), gl.STATIC_DRAW);
          for (const [loc, n, off] of [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 1, 32]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 36, off); }
          const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(bin, meta.points * 36, meta.indices), gl.STATIC_DRAW);
          gl.bindVertexArray(null);
          const tex = (im, srgb) => {
            if (!im) return null; const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
            gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
            if (im.close) im.close(); return t;
          };
          st.rt[look] = { prog, vao, n: meta.indices, meta, base: tex(iB, true), orm: tex(iO, false), nrm: tex(iN, false), fit: null, jaw: 0 };
        })
        .catch((e) => { st.rt[look] = null; st.failed = 'real-time model: ' + String(e && e.message || e); });
      return null;
    }
    /** the GPU time of the model's draw (EXT_disjoint_timer_query_webgl2, when the card has it) */
    const TQ = gl.getExtension('EXT_disjoint_timer_query_webgl2'); const tq = { q: [], ms: null, avg: null, n: 0 };
    function rtDraw(ctx, e, t, A) {
      const R = rtOf(st.look); if (!R) return false;
      const { vp, model, cam } = ctx, core = st.core, co = core.coarse, M = R.meta, an = M.anchors;
      const dt = st.lastT === null ? 1 / 30 : Math.max(0, Math.min(0.1, t - st.lastT)); st.lastT = t;
      // the fit: the two lens rings onto his two eyes (scale + place), slow so a squint never shakes the hat
      const eye = (ei) => { let x = 0, y = 0, z = 0; for (const v of EYE_RING[ei]) { x += co[v * 3] / 16; y += co[v * 3 + 1] / 16; z += co[v * 3 + 2] / 16; } return [x, y, z]; };
      const eL = eye(0), eR = eye(1), lL = an.lensRed, lR = an.lensBlue;
      const want = Math.hypot(eR[0] - eL[0], eR[1] - eL[1]) / Math.max(1e-3, Math.hypot(lR[0] - lL[0], lR[1] - lL[1])) * HATTER.scale;
      const mid = [(eL[0] + eR[0]) / 2, (eL[1] + eR[1]) / 2, (eL[2] + eR[2]) / 2], lm = [(lL[0] + lR[0]) / 2, (lL[1] + lR[1]) / 2, (lL[2] + lR[2]) / 2];
      const tgt = [want, mid[0] - lm[0] * want, mid[1] - lm[1] * want + HATTER.lift, mid[2] - lm[2] * want + HATTER.push];
      if (!R.fit) R.fit = tgt.slice(); else { const k = 1 - Math.exp(-dt / 1.2); for (let i = 0; i < 4; i++) R.fit[i] += (tgt[i] - R.fit[i]) * k; }
      const f = R.fit, fit = new Float32Array([f[0], 0, 0, 0, 0, f[0], 0, 0, 0, 0, f[0], 0, f[1], f[2], f[3], 1]);
      // the jaw: his mouth's opening (the lip points 13 / 14, in head units) -> the model's lower jaw, eased
      const open = Math.max(0, Math.hypot(co[13 * 3] - co[14 * 3], co[13 * 3 + 1] - co[14 * 3 + 1]) - 0.03);
      R.jaw += (Math.min(HATTER.jawMax, open * HATTER.jawK) - R.jaw) * (1 - Math.exp(-dt / 0.05));
      const E0 = core.eyes[0], E1 = core.eyes[1], oL = sstep(0.10, 0.38, E0.open), oR = sstep(0.10, 0.38, E1.open);
      const rl = Math.hypot(vp[0], vp[4], vp[8]) || 1, ul = Math.hypot(vp[1], vp[5], vp[9]) || 1, fl = Math.hypot(vp[2], vp[6], vp[10]) || 1;
      const gain = ctx.palette && ctx.palette.gain !== undefined ? ctx.palette.gain : 1;
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS);
      gl.clear(gl.DEPTH_BUFFER_BIT);   // the model owns the head: the page's own face depth must not cut its velvet face away
      const fence = (st.drew % 30) === 5; let f0 = 0; if (fence) { gl.finish(); f0 = performance.now(); }
      let qy = null; if (TQ && tq.q.length < 3) { qy = gl.createQuery(); gl.beginQuery(TQ.TIME_ELAPSED_EXT, qy); }
      G.bindTex(0, R.base); G.bindTex(1, R.orm); if (R.nrm) G.bindTex(2, R.nrm);
      R.prog.use().u('uModel', model).u('uViewProj', vp).u('uFit', fit).u('uHinge', an.hinge).u('uJaw', R.jaw).u('uForm', sstep(0.05, 1.0, e)).u('uCam', cam)
        .u('uRight', [vp[0] / rl, vp[4] / rl, vp[8] / rl]).u('uUp', [vp[1] / ul, vp[5] / ul, vp[9] / ul]).u('uFwd', [vp[2] / fl, vp[6] / fl, vp[10] / fl])
        .ui('uBase', 0).ui('uOrm', 1).ui('uNrm', 2).ui('uHasN', R.nrm ? 1 : 0).u('uGain', gain).u('uOpenL', oL).u('uOpenR', oR)
        .u('uBass', A.bass || 0).u('uBeat', A.beat || 0).u('uLevel', A.level || 0).u('uTime', t).u('uGlowK', HATTER.glow).u('uSheenK', HATTER.sheen).u('uBrassK', HATTER.brass)
        .u('uTopY', M.bbox.hi[1]).u('uBotY', M.bbox.lo[1]);
      gl.bindVertexArray(R.vao); gl.drawElements(gl.TRIANGLES, R.n, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
      if (qy) { gl.endQuery(TQ.TIME_ELAPSED_EXT); tq.q.push(qy); }
      if (fence) { gl.finish(); const ms = performance.now() - f0; tq.fms = tq.fms === undefined ? ms : tq.fms * 0.7 + ms * 0.3; }
      if (TQ && tq.q.length) { const q0 = tq.q[0]; if (gl.getQueryParameter(q0, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(TQ.GPU_DISJOINT_EXT)) { tq.ms = gl.getQueryParameter(q0, gl.QUERY_RESULT) / 1e6; tq.n++; tq.avg = tq.avg === null ? tq.ms : tq.avg * 0.95 + tq.ms * 0.05; } gl.deleteQuery(q0); tq.q.shift(); } }
      st.rtDbg = { tris: M.faces, scale: +f[0].toFixed(3), jaw: +R.jaw.toFixed(3), open: [+oL.toFixed(2), +oR.toFixed(2)], gpuMs: tq.avg === null ? (TQ ? 'pending' : 'no timer ext') : +tq.avg.toFixed(3), fenceMs: tq.fms === undefined ? null : +tq.fms.toFixed(3) };
      st.drew++;
      return true;
    }
    function face() {
      if (st.meshSet && st.meshSet.core === st.core) return st.meshSet;
      const M = st.core.mesh, nF = M.nFine, P = programs(), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const bPos = G.buffer(new Float32Array(nF * 3), true), bNrm = G.buffer(new Float32Array(nF * 3), true), msk = new Float32Array(nF * 4);
      for (let i = 0; i < nF; i++) { msk[i * 4] = M.mask.lid[i]; msk[i * 4 + 1] = M.mask.lip[i]; msk[i * 4 + 2] = M.mask.brow[i]; msk[i * 4 + 3] = M.mask.rim[i]; }
      G.attrib(P.face, 'aPos', bPos, 3); G.attrib(P.face, 'aNrm', bNrm, 3); G.attrib(P.face, 'aRest', G.buffer(M.rest), 3); G.attrib(P.face, 'aMsk', G.buffer(msk), 4);
      const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, M.index, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return (st.meshSet = { core: st.core, vao, bPos, bNrm, n: M.index.length, nF });
    }
    function setCore(core) {
      st.core = core; st.iris = [null, null];
      // Capture state changes only after a valid fit, in mask-core.js.
    }
    function setStyle(name) {
      if (name !== 'classic' && (!NAMES.includes(name) || !root.RVCast?.allows(name))) return false;
      // Dec 25: picked again after stepping aside = tried again. It used to stay out for the whole evening, for all four looks.
      if (st.broken && name !== st.want && NAMES.includes(name)) { st.broken = false; st.run = 0; st.failed = ''; }
      st.want = name; if (NAMES.includes(name)) { st.look = st.look && st.k > 0 ? st.look : name; if (!st.broken) { try { programs(); if (name === 'hatter') { if (root.VTSkinMask && !st.skin && !root.__noSkin) st.skin = root.VTSkinMask.create(G, { base, name: 'hatter' }); if (!st.skin || /^failed/.test(st.skin.state())) rtOf(name); } else { gearOf(name); if (root.VTHostSkin && root.VTHostSkin.NAMES.includes(name) && !root.__noSkin) { st.skins = st.skins || {}; if (!st.skins[name]) st.skins[name] = root.VTHostSkin.create(G, { base, name }); } } } catch (e) { st.failed = String(e && e.message || e); } } }
      return true;
    }

    // ---------------------------------------------------------------- ribbons (world space, facing the camera)
    function ribbon(n, c, cam) {
      const D = rbData; let pax = 0, pay = 0, paz = 0, pl = 0;
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), x = PX[i * 3], y = PX[i * 3 + 1], z = PX[i * 3 + 2];
        const tx = PX[i1 * 3] - PX[i0 * 3], ty = PX[i1 * 3 + 1] - PX[i0 * 3 + 1], tz = PX[i1 * 3 + 2] - PX[i0 * 3 + 2], vx = cam[0] - x, vy = cam[1] - y, vz = cam[2] - z;
        let ax = ty * vz - tz * vy, ay = tz * vx - tx * vz, az = tx * vy - ty * vx; const l = Math.hypot(ax, ay, az) || 1e-9, w = PW[i] / l; ax *= w; ay *= w; az *= w;
        if (i > 0 && (PL[i] > 0.003 || pl > 0.003)) {
          if (rbN + 6 > MAXV) return;
          const j = (i - 1) * 3, bx = PX[j], by = PX[j + 1], bz = PX[j + 2];
          const put = (px, py, pz, u, a) => { const q = rbN++ * 8; D[q] = px; D[q + 1] = py; D[q + 2] = pz; D[q + 3] = u; D[q + 4] = c[0]; D[q + 5] = c[1]; D[q + 6] = c[2]; D[q + 7] = a; };
          put(bx + pax, by + pay, bz + paz, 1, pl); put(bx - pax, by - pay, bz - paz, -1, pl); put(x + ax, y + ay, z + az, 1, PL[i]);
          put(bx - pax, by - pay, bz - paz, -1, pl); put(x - ax, y - ay, z - az, -1, PL[i]); put(x + ax, y + ay, z + az, 1, PL[i]);
        }
        pax = ax; pay = ay; paz = az; pl = PL[i];
      }
    }
    function jag(a, b, n, amp, seed, tick) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-6; let ux = -dy, uy = dx; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
      for (let i = 0; i < n; i++) { const u = i / (n - 1), env = Math.sin(Math.PI * Math.min(1, u * 1.1)) * len * amp, j1 = (hash(seed + i * 7.31, tick) - 0.5) * 2 + (hash(seed * 1.7 + (i >> 1) * 3.1, tick + 5) - 0.5) * 1.4; PX[i * 3] = a[0] + dx * u + ux * j1 * env; PX[i * 3 + 1] = a[1] + dy * u + uy * j1 * env; PX[i * 3 + 2] = a[2] + dz * u + (hash(seed * 2.3 + i, tick + 11) - 0.5) * env * 0.8; }
    }

    /** once per frame. null = none of the three is on (and none on its way out). */
    // Only take the procedural classic Mask off screen once the skinned
    // Hatter or his rigid backup can actually draw. A null backup failed.
    // A readiness check must never start a fetch on its own.
    function hatterReady() {
      return st.skin?.state() === 'ready' || !!st.rt?.hatter;
    }
    function waitForHatter() {
      if (st.want !== 'hatter' || st.broken || hatterReady()) return false;
      if (!st.rtAsk?.hatter && st.rt?.hatter !== null &&
          (!st.skin || /^failed/.test(st.skin.state()))) rtOf('hatter');
      // snap() or a returning look might already have set full opacity.
      if (st.look === 'hatter') { st.k = st.e = 0; st.lastT = null; }
      return true;
    }
    function pre(t, dt, { palette, fx, v8u, audio }) {
      st.preN = (st.preN || 0) + 1;
      // An outgoing procedural look can still be resident after the pack
      // is no longer served. Do not let a crossfade reuse it on the GPU.
      if (NAMES.includes(st.want) && !root.RVCast?.allows(st.want)) st.want = 'classic';
      if (st.look && !root.RVCast?.allows(st.look)) { st.k = st.e = 0; st.look = null; }
      // After the permission checks. Preserve the requested look as the
      // outgoing one fades, without changing the host's saved selection.
      const waiting = waitForHatter();
      const target = !waiting && NAMES.includes(st.want) && !st.broken && st.core ? 1 : 0;
      // a pick from one host look to another: the old one goes out first, then the new one comes in
      if (target && st.look !== st.want) { if (st.k <= 0.02) { st.look = st.want; st.k = 0; } }
      const goal = target && st.look === st.want ? 1 : 0;
      if (goal === 0 && st.k <= 0) { st.e = 0; st.lastT = null; if (!target) st.look = null; return null; }
      st.k = clamp01(st.k + Math.max(-dt / 0.9, Math.min(dt / 1.4, goal - st.k)));
      const v8need = v8u && (v8u.gone || v8u.nDmg > 0 || v8u.v8[0] > 0.02) ? 1 : 0;      // (DEC 11 rehearsal: MYTHIC, v8[1], keeps this look on; its star ring draws round it)
      st.need = clamp01(st.need + Math.max(-dt / 1.1, Math.min(dt / 0.6, v8need - st.need)));
      const need = Math.max(sstep(0, 1, st.need), fx ? sstep(0.0, 0.35, fx.viz) : 0), e = sstep(0, 1, st.k) * (1 - need);
      st.e = e;
      // the Conjure Man's variation change: a crossfade of its colours (0.6 s) with a pixel burst
      if (VAR.asked !== st.varSeen) { st.varSeen = VAR.asked; st.swapK = 0; }
      st.swapK = Math.min(1, st.swapK + dt / 0.6);
      const look = LOOKS[st.look] || LOOKS.neoncat;
      const tone = { shade: [0.004, 0.002, 0.003], shade2: [0.006, 0.003, 0.005], key: look.a.map((x) => Math.min(1, x * 0.6)), accent: look.b.map((x) => Math.min(1, x * 0.6)) };
      const pal = palette ? { ...palette, shade: lerp3(palette.shade, tone.shade, e), shade2: lerp3(palette.shade2, tone.shade2, e), key: lerp3(palette.key, tone.key, e), accent: lerp3(palette.accent, tone.accent, e) } : { ...tone, gain: 1 };
      const bump = 4 * e * (1 - e), fx2 = fx ? { ...fx, shatter: Math.max(fx.shatter, 0.45 * bump) } : fx;
      const hook = { fade: 1 - sstep(0.0, 0.5, e), dust: 1 - sstep(0.0, 0.5, e) > 0.02, solo: e >= 0.999, seeThrough: e, back: 1 + 0.5 * sstep(0, 1, st.k), post: { bloom: 0.55 + (0.42 - 0.55) * e }, render: (ctx) => guarded(ctx, e, t) };
      return { palette: pal, fx: fx2, hook };
    }
    function guarded(ctx, e, t) {
      st.gN = (st.gN || 0) + 1;
      const before = st.drew;
      try {
        render(ctx, e, t);
        // A requested look may be loading, absent or stepping aside.
        // Count only its completed draw, including the alternate model.
        st.run = 0;
        if (st.drew > before) { st.paintedLook = st.look; st.paintedAt = t; }
      }
      catch (err) {
        st.throws++; st.run = (st.run || 0) + 1; st.err = String((err && err.message) || err).slice(0, 200);
        try { gl.bindVertexArray(null); gl.colorMask(true, true, true, true); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.POLYGON_OFFSET_FILL); if (typeof G.bindScene === 'function') G.bindScene(); } catch (e2) { /* a lost context */ }
        if (st.run >= 3 && !st.broken) { st.broken = true; st.failed = 'drawing threw: ' + st.err; if (root.console) console.warn('V9 HOST MASKS: drawing threw three times, the look steps aside (the classic Mask shows): ' + st.err); }
        else if (st.throws === 1 && root.console) console.warn('V9 HOST MASKS: drawing threw (that frame is drawn without it): ' + st.err);
      }
    }

    function render(ctx, e, t) {
      const core = st.core; if (!core || e <= 0 || !st.look) return;
      // A level left over from a previous face cannot trigger a tongue
      // when the phone has supplied only the compact expression stream.
      const levels = core.displayOnly || core.compact && !core.compact.frozen || core.rig?.expired
        ? {} : root.VTSkinMask?.levels || {};
      if (st.look === 'hatter') {
        // DEC 11: the Hatter's Perfect-Sync rig (js/v9/mask-skin.js): the 52 face scores pose his bones; the rigid model is the fallback
        if (st.skin && st.skin.state() === 'ready') { st.skin.draw({ vp: ctx.vp, model: ctx.model, cam: ctx.cam, core: st.core, e, t, audio: ctx.audio || {}, gain: ctx.palette && ctx.palette.gain !== undefined ? ctx.palette.gain : 1, levels }); st.drew++; return; }
        // Loading the skinned rig is normal. Only request the older file if the rig fails.
        if (!st.skin || /^failed/.test(st.skin.state())) rtDraw(ctx, e, t, ctx.audio || {});
        return;
      }
      // DEC 11 host-skin: the host masks' Perfect-Sync rigs (js/v9/mask-hostskin.js: real eyes + lids, a cut mouth, teeth, a tongue); the procedural look is the fallback
      { const sk = st.skins && st.skins[st.look]; if (sk && sk.state() === 'ready') { sk.draw({ vp: ctx.vp, model: ctx.model, cam: ctx.cam, core: st.core, e, t, audio: ctx.audio || {}, gain: ctx.palette && ctx.palette.gain !== undefined ? ctx.palette.gain : 1, levels }); st.drew++; return; } }
      const P = programs(), F = face(), { vp, model, cam, sc, audio: A, fx: FX, palette: PAL } = ctx, LK = st.look, lid = LOOK_ID[LK];
      const dt = st.lastT === null ? 1 / 30 : Math.max(0, Math.min(0.1, t - st.lastT)); st.lastT = t;
      const gain = (PAL && PAL.gain !== undefined ? PAL.gain : 1) * (FX ? 1 - 0.42 * FX.brace : 1), form = sstep(0.05, 1.0, e);
      let kickE = 0; for (const k of ctx.kicks || []) if (k && k[0] >= 0) kickE = Math.max(kickE, k[1] * Math.exp(-k[0] * 5.0)); st.kickE = kickE;
      st.glitch = Math.max(st.glitch * Math.exp(-dt * 6), kickE);
      let cA = LOOKS[LK].a, cB = LOOKS[LK].b;
      if (LK === 'conjure') { const s = sstep(0, 1, st.swapK); [cA, cB] = varColour(s); LOOKS.conjure.a = VARIATIONS[VAR.i][1]; LOOKS.conjure.b = VARIATIONS[VAR.i][2]; }
      const cell = Math.max(5, Math.round(G.H / 230));
      const mw = (p) => [model[0] * p[0] + model[4] * p[1] + model[8] * p[2] + model[12], model[1] * p[0] + model[5] * p[1] + model[9] * p[2] + model[13], model[2] * p[0] + model[6] * p[1] + model[10] * p[2] + model[14]];
      const com = (p) => p.use().u('uModel', model).u('uViewProj', vp).u('uCam', cam).u('uTime', t).u('uLevel', A.level || 0).u('uBass', A.bass || 0).u('uHigh', A.high || 0).u('uBeat', A.beat || 0).u('uKickE', kickE).u('uGain', gain).u('uForm', form).u('uGlitch', st.glitch).u('uSwap', st.swapK).ui('uLook', lid).ui('uOpt', OPT[LK] || 0).u('uColA', cA).u('uColB', cB).u('uCell', cell);
      const co = core.coarse, cp = (i) => [co[i * 3], co[i * 3 + 1], co[i * 3 + 2]];
      // 1. the field behind the head (added; the head covers it)
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const rl = Math.hypot(vp[0], vp[4], vp[8]) || 1, ul = Math.hypot(vp[1], vp[5], vp[9]) || 1;
      com(P.bg).u('uRight', [vp[0] / rl, vp[4] / rl, vp[8] / rl]).u('uUp', [vp[1] / ul, vp[5] / ul, vp[9] / ul]).u('uCentre', mw([0, -0.3, -1.6])).u('uBox', [-4.4, -6.2, 4.4, 6.2]).u('uSc', sc);
      gl.bindVertexArray(P.quadVao); gl.drawArrays(gl.TRIANGLES, 0, 6);
      // 2. the mouth's dark inside (solid, so the cranium behind it never shows through an open mouth)
      gl.disable(gl.BLEND); gl.depthMask(true);
      { const ring = core.mouth.ring, NR = ring.length / 3; let mx = 0, my = 0, mz = 0;
        for (let k = 0; k < NR; k++) { mx += ring[k * 3] / NR; my += ring[k * 3 + 1] / NR; mz += ring[k * 3 + 2] / NR; }
        for (let k = 0; k < NR; k++) { const k1 = (k + 1) % NR; mouthData.set([mx, my, mz - 0.06, ring[k * 3], ring[k * 3 + 1], ring[k * 3 + 2] - 0.012, ring[k1 * 3], ring[k1 * 3 + 1], ring[k1 * 3 + 2] - 0.012], k * 9); }
        gl.bindBuffer(gl.ARRAY_BUFFER, P.mouthBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mouthData);
        const inside = lid === 0 ? [0.10, 0.004, 0.035] : lid === 1 ? [0.012, 0.03, 0.004] : [cA[0] * 0.02, cA[1] * 0.02, cA[2] * 0.02];
        P.sol.use().u('uModel', model).u('uViewProj', vp).u('uC', inside.map((x) => x * gain)); gl.bindVertexArray(P.mouthVao); gl.drawArrays(gl.TRIANGLES, 0, NR * 3); }
      // 3. the cranium (and the cat's cheeks), then 4. his face over it, then 5. the gear
      const SH = shellOf(LK); com(P.shell).u('uPart', 1); gl.bindVertexArray(SH.vao); gl.drawElements(gl.TRIANGLES, SH.n, gl.UNSIGNED_INT, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, F.bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, core.pos.subarray(0, F.nF * 3));
      gl.bindBuffer(gl.ARRAY_BUFFER, F.bNrm); gl.bufferSubData(gl.ARRAY_BUFFER, 0, core.nrm.subarray(0, F.nF * 3));
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2); gl.depthFunc(gl.LEQUAL);
      com(P.face).u('uNose', cp(4)); gl.bindVertexArray(F.vao); gl.drawElements(gl.TRIANGLES, F.n, gl.UNSIGNED_INT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthFunc(gl.LESS);
      const GR = gearOf(LK) || procOf(LK, OPT[LK]); if (GR) { com(P.shell).u('uPart', 2); gl.bindVertexArray(GR.vao); gl.drawElements(gl.TRIANGLES, GR.n, gl.UNSIGNED_INT, 0); }
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      // 6. the eyes: the opening between his lids, as it is now (a blink closes it), the iris where he looks
      const lit = [];
      for (let ei = 0; ei < 2; ei++) {
        const ring = EYE_RING[ei], E = core.eyes[ei]; let cx = 0, cy = 0, cz = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
        for (const v of ring) { const x = co[v * 3], y = co[v * 3 + 1]; cx += x / 16; cy += y / 16; cz += co[v * 3 + 2] / 16; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const z = cz + 0.025, o = ei * 16 * 12, ak = sstep(0.13, 0.40, E.open), AX = lid < 2 ? 1.42 : 1.15, AY = 1 + (lid < 2 ? 0.55 : 0.3) * ak, slant = lid < 2 ? 0.16 : 0;
        const sgn = (ei === 0 ? -1 : 1) * Math.sign(x0 + x1 || 1) * Math.sign(x0 + x1 || 1);
        const ax = (v) => cx + (co[v * 3] - cx) * AX, ay = (v) => cy + (co[v * 3 + 1] - cy) * AY + slant * (co[v * 3] - cx) * Math.sign(cx);
        for (let k = 0; k < 16; k++) { const a = ring[k], b = ring[(k + 1) % 16]; eyeData.set([cx, cy, z, 1, ax(a), ay(a), co[a * 3 + 2] + 0.025, 0, ax(b), ay(b), co[b * 3 + 2] + 0.025, 0], o + k * 12); }
        const hw = Math.max(0, (x1 - x0) / 2 - 0.12), tx = Math.min(cx + hw, Math.max(cx - hw, E.c[0] + E.gaze[0] * 0.20)), ty = cy + Math.max(-0.03, Math.min(0.03, E.gaze[1] * 0.2));
        let ir = st.iris[ei]; if (!ir) ir = st.iris[ei] = [tx, ty]; else { ir[0] += (tx - ir[0]) * 0.3; ir[1] += (ty - ir[1]) * 0.3; }
        lit.push({ x: ir[0], y: ir[1], z, open: sstep(0.10, 0.38, E.open) * sstep(0.45, 1.0, e), c: [cx, cy, cz], w: x1 - x0, sgn });
      }
      st.eyeDbg = lit.map((L) => ({ x: +L.x.toFixed(3), y: +L.y.toFixed(3), open: +L.open.toFixed(2) }));
      gl.bindBuffer(gl.ARRAY_BUFFER, P.eyeBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, eyeData);
      com(P.eye); gl.bindVertexArray(P.eyeVao); gl.disable(gl.DEPTH_TEST);
      lit.forEach((L, ei) => { if (L.open <= 0.005) return; P.eye.u('uIris', [L.x, L.y, L.z]).u('uOpen', L.open).u('uDead', lid === 1 && ei === 0 ? 1 : 0); gl.drawArrays(gl.TRIANGLES, ei * 48, 48); });
      gl.enable(gl.DEPTH_TEST);
      // 7. ribbons: whiskers, fangs, the X, lightning, the beard
      rbN = 0;
      const lvl = A.level || 0, bass = A.bass || 0, hi = A.high || 0, jawOpen = Math.max(0, Math.hypot(co[13 * 3] - co[14 * 3], co[13 * 3 + 1] - co[14 * 3 + 1]) - 0.02);
      const rbForm = sstep(0.5, 1.0, e);
      if (lid < 2 && rbForm > 0) {
        // WHISKERS: three a side off the muzzle, swaying with the bass
        const wc = lid === 0 ? [1.5, 0.75, 1.15] : [0.9, 1.6, 0.35];
        for (const [root0, sx] of [[205, -1], [425, 1]]) {
          const r0 = cp(root0);
          for (let w = 0; w < 3; w++) {
            const ang = (w - 1) * 0.20 + 0.05, len = 1.55 + 0.25 * (w === 1), n = 14, sway = 0.06 * Math.sin(t * 1.7 + w + sx) + 0.10 * bass * Math.sin(t * 9 + w * 2);
            for (let i = 0; i < n; i++) { const u = i / (n - 1), x = r0[0] + sx * (0.08 + u * len), y = r0[1] + (w - 1) * 0.07 + Math.sin(ang) * u * len * (w - 1 ? 1 : 0.3) - 0.10 * u * u + sway * u * u, z = r0[2] - 0.05 - 0.35 * u * u; const W = mw([x, y, z]); PX.set(W, i * 3); PW[i] = 0.007 * sc * (1 - 0.7 * u); PL[i] = rbForm * (0.55 + 0.5 * hi + 0.4 * A.beat) * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.05)); }
            ribbon(n, wc, cam);
          }
        }
        // FANGS: two upper (longer as the jaw opens) and two small lower, riding his lips
        const fang = (a, dir, len) => { const p = cp(a); for (let i = 0; i < 6; i++) { const u = i / 5; PX.set(mw([p[0], p[1] + dir * len * u, p[2] + 0.015]), i * 3); PW[i] = 0.034 * sc * (1 - u) + 0.003 * sc; PL[i] = rbForm * 1.3; } ribbon(6, lid === 0 ? [1.6, 1.35, 1.5] : [1.3, 1.45, 1.1], cam); };
        const fl = 0.07 + 0.55 * Math.min(1, jawOpen * 3.2);
        fang(80, -1, fl); fang(310, -1, fl); if (jawOpen > 0.06) { fang(88, 1, fl * 0.45); fang(318, 1, fl * 0.45); }
      }
      if (lid === 1 && rbForm > 0) {
        // the X: two rough white brush strokes over his right eye (it rides the eye and the brow)
        const c0 = lit[0].c, s = 0.40;
        for (const [a, b, sd] of [[[-1, 1], [1, -1], 3.1], [[1, 1], [-1, -1], 7.7]]) {
          for (let k = 0; k < 3; k++) {
            const n = 12; for (let i = 0; i < n; i++) { const u = i / (n - 1), jx = (hash(sd + k, i) - 0.5) * 0.03; PX.set(mw([c0[0] + (a[0] + (b[0] - a[0]) * u) * s + jx, c0[1] + 0.02 + (a[1] + (b[1] - a[1]) * u) * s * 0.92 + (k - 1) * 0.025, c0[2] + 0.12]), i * 3); PW[i] = (0.05 - 0.012 * k) * sc * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.08))); PL[i] = rbForm * (k === 0 ? 0.85 : 0.45); }
            ribbon(n, [1.5, 1.55, 1.45], cam);
          }
        }
        // purple LIGHTNING off the head and the collar on the kick (and now and then on the highs)
        if (st.rnd() < dt * (1.5 + 14 * kickE + 6 * hi)) st.arcs.push({ t0: t, life: 0.10 + 0.14 * st.rnd(), a: st.rnd() * 6.283, seed: st.rnd() * 99, low: st.rnd() < 0.5 });
        for (let q = st.arcs.length - 1; q >= 0; q--) {
          const R = st.arcs[q], age = (t - R.t0) / R.life; if (age >= 1) { st.arcs.splice(q, 1); continue; }
          const from = R.low ? [Math.cos(R.a) * 0.9, -1.95, 0.1] : [Math.cos(R.a) * 1.15, 0.2 + Math.sin(R.a) * 1.2, -0.4], to = [from[0] * 2.3, from[1] + (R.low ? -0.6 : 0.5) * Math.sign(Math.sin(R.a) + 0.01), from[2] - 0.3];
          jag(mw(from), mw(to), 14, 0.18, R.seed, Math.floor(t * 24)); for (let i = 0; i < 14; i++) { PW[i] = 0.016 * sc; PL[i] = rbForm * (1 - age) * 1.2 * Math.sin(Math.PI * (0.05 + 0.9 * i / 13)); }
          ribbon(14, VIOLET, cam);
        }
      }
      if (lid === 2 && rbForm > 0) {
        // the BEARD: long strands of pixel light off his jaw and chin, hanging to a point, swaying; a moustache
        const JAW = [172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397];
        for (let s = 0; s < JAW.length * 3; s++) {
          const a = cp(JAW[s % JAW.length]), k = Math.floor(s / JAW.length), xr = a[0], len = (1.3 + 0.9 * (1 - Math.abs(xr) / 1.1) + 0.3 * k) * (0.9 + 0.2 * hash(s, 1)), n = 18;
          for (let i = 0; i < n; i++) { const u = i / (n - 1), x = xr * (1 - 0.75 * u) + (k - 1) * 0.06 * (1 - u) + 0.08 * Math.sin(t * 1.1 + s + u * 3) * u, y = a[1] - 0.05 - len * u, z = a[2] + 0.05 - 0.25 * u; PX.set(mw([x, y, z]), i * 3); PW[i] = 0.018 * sc * (1 - 0.6 * u); const step = Math.floor(u * 9) / 9; PL[i] = rbForm * (0.35 + 0.45 * lvl + 0.5 * (hash(s, Math.floor(t * 8 + u * 9)) > 0.8 ? 1 : 0)) * (1 - step * 0.7); }
          ribbon(n, s % 4 === 0 ? cB : cA, cam);
        }
        for (const [m0, sx] of [[92, -1], [322, 1]]) { const a = cp(m0); for (let k = 0; k < 4; k++) { const n = 12; for (let i = 0; i < n; i++) { const u = i / (n - 1); PX.set(mw([a[0] + sx * (0.05 + 0.25 * u), a[1] + 0.02 - 0.75 * u * u - k * 0.04, a[2] + 0.04 - 0.2 * u]), i * 3); PW[i] = 0.02 * sc * (1 - 0.6 * u); PL[i] = rbForm * 0.6; } ribbon(n, cA, cam); } }
        // the hat's FEATHERS (three, off the band on his right, sweeping up and back; the vanes of light flutter with the highs) and its BEADS
        for (let f = 0; f < 3; f++) {
          const n = 16, r0 = [-1.18 + 0.06 * f, 1.18, -0.35 - 0.12 * f], len = 1.9 - 0.25 * f, sw = 0.5 + 0.15 * f;
          for (const side of [-1, 1]) for (let b = 0; b < 2; b++) {
            for (let i = 0; i < n; i++) { const u = i / (n - 1), fl = 0.05 * Math.sin(t * 6 + f + u * 5) * (0.3 + hi), x = r0[0] - sw * u * u * 0.8 + side * (0.05 + 0.10 * Math.sin(Math.PI * u)) * (b ? 0.5 : 1), y = r0[1] + len * u, z = r0[2] - 0.6 * u * u + fl; PX.set(mw([x, y, z]), i * 3); PW[i] = 0.018 * sc * (1 - 0.6 * u); PL[i] = rbForm * (b ? 0.9 : 0.45) * Math.sin(Math.PI * Math.min(1, u * 1.05 + 0.04)); }
            ribbon(n, b ? cB : cA, cam);
          }
          { const n = 16; for (let i = 0; i < n; i++) { const u = i / (n - 1); PX.set(mw([r0[0] - sw * u * u * 0.8, r0[1] + len * u, r0[2] - 0.6 * u * u]), i * 3); PW[i] = 0.008 * sc; PL[i] = rbForm * 1.2; } ribbon(n, [1.6, 1.5, 1.4], cam); }
        }
        for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2; if (Math.sin(a) < -0.2) continue; const x = Math.cos(a) * 1.33, z = -0.80 + Math.sin(a) * 1.22, y = 1.17 + 0.03 * Math.sin(k * 2.3); for (let i = 0; i < 2; i++) PX.set(mw([x + (i ? 0.02 : -0.02), y, z]), i * 3); PW[0] = PW[1] = 0.055 * sc; PL[0] = PL[1] = rbForm * (0.6 + 0.6 * (k % 3 === 0 ? A.beat || 0 : 0)); ribbon(2, k % 2 ? cB : cA, cam); }
        // a variation change: a burst of pixel sparks off the hat brim
        if (st.swapK < 1) for (let s = 0; s < 40; s++) { const a = s / 40 * 6.283, r0 = 1.5 + 2.2 * st.swapK, n = 4; for (let i = 0; i < n; i++) { const u = i / (n - 1), r = r0 + 0.25 * u; PX.set(mw([Math.cos(a) * r, 1.0 + Math.sin(a) * r * 0.35, -0.6 + Math.sin(a) * r * 0.5]), i * 3); PW[i] = 0.03 * sc; PL[i] = (1 - st.swapK) * 1.5; } ribbon(n, cB, cam); }
      }
      if (rbN) { P.rb.use().u('uViewProj', vp).u('uGain', gain); gl.bindVertexArray(P.rbVao); gl.bindBuffer(gl.ARRAY_BUFFER, P.rbBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, rbData.subarray(0, rbN * 8)); gl.drawArrays(gl.TRIANGLES, 0, rbN); }
      gl.bindVertexArray(null);
      st.drew++;
    }
    function snap() { const to = NAMES.includes(st.want) && !st.broken && (st.want !== 'hatter' || hatterReady()) ? 1 : 0; if (to) st.look = st.want; st.k = to; }
    return { setCore, setStyle, pre, snap, load: () => Promise.resolve(), has: (n) => NAMES.includes(n),
      painted: (name, t) => st.paintedLook === name && st.paintedAt === t,
      stats: () => ({ style: st.want, look: st.look, shown: st.e || 0, ready: !!st.core && !st.broken && !(st.skins && st.skins[st.want] && st.skins[st.want].state() === 'loading') && (st.want !== 'hatter' || hatterReady()), busy: !!(st.skins && st.skins[st.want] && st.skins[st.want].state() === 'loading' || st.want === 'hatter' && st.skin && st.skin.state() === 'loading'), skin: st.look && st.skins && st.skins[st.look] ? st.skins[st.look].stats() : st.skin ? st.skin.stats() : null, failed: st.failed, drew: st.drew, throws: st.throws, gear: st.look ? (st.gear[st.look] ? st.gear[st.look].n / 3 : st.gear[st.look] === null ? 'none' : 'loading') : null, eyes: st.eyeDbg || null, variation: VAR.i, variationName: VARIATIONS[VAR.i][0], option: st.look ? OPT[st.look] : null, optionName: st.look ? OPTIONS[st.look][OPT[st.look]] : null, effect: st.look ? LOOKS[st.look].effect : null, arcs: st.arcs.length, calls: [st.preN || 0, st.gN || 0], rt: st.rtDbg || (st.rt && st.look in st.rt ? (st.rt[st.look] ? 'ready' : 'none') : st.rtAsk && st.rtAsk[st.look] ? 'loading ' + (st.rtStage || 0) + '/3' : null) }) };
  }

  // The four older bone rigs share one signal path. Keep each rig's
  // authored curves, neutral pose, accessories and pose limits separate.
  const bounded = x => Number.isFinite(x) ? clamp01(x) : 0;
  const signed = x => Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0;
  // One bad number (a broken face sample) stays in a spring for good and takes ears or whiskers off the picture.
  function heal(o) {
    for (const k in o || {}) {
      const v = o[k];
      if (Array.isArray(v) || ArrayBuffer.isView(v)) { if (typeof v[0] === 'object') heal(v); else if (!v.every(Number.isFinite)) v.fill(0); }
      else if (v && typeof v === 'object') heal(v);
    }
  }
  function rigStart(st, core, names, filter, t) {
    const packet = core.compact && !core.compact.frozen ? core.compact : core.rig;
    const record = packet?.source === 'phone' && packet.stamp
      ? root.RVHostRest?.get?.(packet.slot, 'phone') : null;
    const profile = record && (!record.family || record.family === 'phone') ? record : null;
    const reset = st.boundCore !== core || st.calibration !== profile ||
      st.names !== core.bsNames || packet?.run !== st.run || t - st.lastDraw > .35;
    st.lastDraw = t;
    st.run = packet?.run;
    if (!reset) return;
    st.boundCore = core;
    st.calibration = profile;
    st.fit = null;
    st.ear.prevF = null;
    for (const o of [st.ear, st.dang, st.whs, st.chs]) heal(o);
    st.held = st.tongue = st.stale = 0;
    st.lastCapture = st.evidenceAt = st.tongueRise = null;
    st.aim = null;
    st.names = core.bsNames;
    st.indices = names.map((name, i) => st.names?.length ? st.names.indexOf(name) : i);
    st.neutralMetrics = profile?.mesh || root.VTFaceFidelity?.meshMetrics?.(core.neutral, 1, 1);
    st.blink = [10, 9].map(i => ({ base: packet === core.compact && packet ? 0 : Math.min(.64, profile?.rest[i-1] ?? .35), c: 0 }));
    for (const n of names) st.f[n] = filter(/^brow/.test(n) ? 3 : 2, n === 'jawOpen' ? 4 : 2.5);
  }

  function rigScores(st, core, names, dt) {
    // Named scores already passed face-signal calibration. Never subtract
    // a raw neutral again, or infer a tongue or a wink from an old mesh.
    const compact = core.compact?.frozen ? null : core.compact, packet = compact || core.rig;
    const out = {}, B = compact?.bs || core.bs || [], p = st.calibration;
    const capture = compact?.at ?? core.bsN;
    const fresh = capture == null || capture !== st.lastCapture;
    st.lastCapture = capture;
    // rigStart resets filters after a long draw gap. The previous capture
    // still has its original local arrival time, even if the renderer stalled.
    // Use the same clock as maskFrame, never the camera's remote timestamp.
    const age = Number.isFinite(packet?.received) && typeof performance !== 'undefined'
      ? (performance.now() - packet.received) / 1000 : 0;
    st.stale = packet?.expired ? 1 : Math.max(age, fresh ? 0 : st.stale + dt);
    // The breathing idle starts after half a second. Relax any last
    // grimace into it, including if the show pack is absent.
    const confidence = 1 - sstep(.19, compact ? .34 : .52, st.stale);
    const live = !compact && !packet?.idle && !(packet?.blend > 0) && !packet?.chewing;
    const sens = Math.max(.5, Math.min(2, packet?.sensitivity || 1));
    out._neutral = 0;
    let sensorJaw;
    for (let i = 1; i < names.length; i++) {
      const name = names[i], v = bounded(B[st.indices[i]]);
      if (name === 'jawOpen') sensorJaw = B[st.indices[i]];
      if (i === 9 || i === 10) { out[name] = v * confidence; continue; }
      // RV Tracker reports _neutral at zero, saved channel 0 is browDownLeft.
      // Soft noise knee removes resting tension without changing the maximum.
      let n = v;
      if (p && live) {
        const rest = Math.min(.66, p.rest[i - 1]), d = Math.max(0, v - rest);
        const floor = Math.min(.065, p.sigma[i - 1] * 1.5);
        n = d * d * d / ((d * d + floor * floor) * (1 - rest));
      }
      if (live && !name.startsWith('eyeLook')) n += n * (1 - n) * (sens - 1) * .42;
      out[name] = bounded(n) * confidence;
    }

    // The host masks have their own response curves. Measuring on the
    // already amplified particle mesh made a small turn inflate the muzzle.
    const Q = core.measured, N = core.neutral, base = st.neutralMetrics;
    const facing = sstep(.67, .91, core.pose?.R?.[8] ?? 1);
    if (Q && N && live && facing > 0 && confidence > 0) {
      const mesh = base && root.VTFaceFidelity?.meshMetrics?.(Q, 1, 1);
      const strength = facing * confidence;
      const separation = Q[40] - Q[43], gap = separation - (N[40] - N[43]);
      st.dbgGap = +gap.toFixed(3);
      const seal = 1 - sstep(.022, .10, separation);
      const round = Math.max(out.mouthFunnel, out.mouthPucker);
      if (mesh) {
        const cheeks = sstep(.018, .14, mesh.puff - base.puff);
        const closed = seal * (1 - sstep(.04, .19, out.jawOpen));
        const smile = Math.max(out.mouthSmileLeft, out.mouthSmileRight);
        out.cheekPuff = Math.max(out.cheekPuff, strength * cheeks * closed * (1 - .86 * smile));
        const nose = strength * (1 - .7 * round);
        out.noseSneerLeft = Math.max(out.noseSneerLeft, nose * sstep(.015, .09, base.sneerL - mesh.sneerL));
        out.noseSneerRight = Math.max(out.noseSneerRight, nose * sstep(.015, .09, base.sneerR - mesh.sneerR));
      }
      // The phone has no tongue channel. Require multiple actual samples
      // with lips parted, lower lip rolled forward and a shallow jaw.
      // Never turn a transport pause or a held packet into a tongue pose.
      const evert = (Q[53] - Q[44]) - (N[53] - N[44]);
      const cue = facing > .72 && gap > .135 && evert > .011 &&
        out.jawOpen < .42 * gap && round < .14 && out.mouthClose < .19;
      if (fresh) {
        const ms = st.evidenceAt == null ? 0 : core.at - st.evidenceAt;
        const adjacent = ms > 0 && ms <= 115;
        if (!adjacent) st.tongueRise = null;
        st.held = cue && adjacent ? Math.min(.20, st.held + Math.min(.055, ms / 1000)) : 0;
        st.evidenceAt = core.at;

        // A quick protrusion rolls the lip forward BEFORE the jaw opens.
        // Compare the measured aperture to the raw jaw, independent of the
        // host's sensitivity. A vowel or a fixed grin alone isn't evidence.
        const clear = facing > .8 && round < .14 && out.mouthClose < .12 &&
          Number.isFinite(sensorJaw) && sensorJaw >= 0;
        const lead = clear && gap > .085 && evert > .012 && sensorJaw < .72 * gap;
        const spread = clear && gap - .45 * sensorJaw > .175 && evert > .006 &&
          out.mouthLowerDownLeft + out.mouthLowerDownRight > .40 &&
          out.mouthUpperUpLeft + out.mouthUpperUpRight > .65;
        let rise = st.tongueRise;
        if (rise && (core.at - rise.start > 210 || gap < rise.last - .015)) rise = null;
        // Count at least two shallow-jaw samples and a third, wider one.
        // Later frames may follow the jaw for the rest of this brief rise.
        if (rise && rise.count >= 2 && spread && core.at - rise.start >= 58 &&
            gap - rise.first > .075) st.held = .155;
        else if (!lead) rise = null;
        if (lead) {
          if (!rise) rise = { start: core.at, first: gap, count: 0 };
          rise.count++;
        }
        if (rise) rise.last = gap;
        st.tongueRise = rise;
      }
      if (st.stale > .115) { st.held = 0; st.tongueRise = null; }
      out.tongueOut = Math.max(out.tongueOut, strength * sstep(.07, .155, st.held));
    } else { st.held = 0; st.evidenceAt = st.tongueRise = null; }

    // Hold a wink for as long as the eye is closed. Closed samples must
    // never teach the resting baseline that shut is the new open.
    for (const [i, side] of [[0, 'Right'], [1, 'Left']]) {
      const lid = st.blink[i], key = 'eyeBlink' + side, b = out[key];
      if (!p && fresh && live && b < lid.base + .12)
        lid.base += (b - lid.base) * (1 - Math.exp(-dt / (b < lid.base ? .8 : 5)));
      const start = Math.min(.8, lid.base + .13), end = Math.min(.96, lid.base + .32);
      const x = sstep(start, end, b);
      lid.c += (x - lid.c) * (1 - Math.exp(-dt / (x > lid.c ? .016 : .039)));
      out[key] = lid.c;
    }
    return out;
  }

  function rigGaze(st, core, pose, blink, dt) {
    const eyes = core.eyes;
    if (!eyes?.length) return pose;
    // Right and left are anatomical. Only the finished canvas is flipped.
    // A single iris temporarily hidden by a lid cannot pull both eyes apart.
    const aim = st.aim || (st.aim = [[0, 0], [0, 0]]);
    for (let j = 0; j < 2; j++) {
      const amount = 1 - Math.exp(-dt * 32), locked = core.eyeLock && (!!core.compact || !core.rig?.idle);
      const target = i => {
        if (core.compact) {
          if (locked && core.compact.rot)
            return signed(-core.compact.rot[j] / (j ? 19 : 25));
          return signed(core.compact.gaze?.[j] ?? pose[i][j]);
        }
        const e = eyes[i], q = e?.gaze;
        if (locked && q?.[2] > 0) return signed(q[j] / q[2] / (j ? .34 : .45));
        const fromScore = signed(pose[i][j]);
        if (core.rig?.idle || !e?.live) return fromScore;
        return .55 * fromScore + .45 * signed(e.live[j] / .45);
      };
      const right = target(0), left = target(1);
      const rw = 1 - sstep(.28, .76, blink[0]), lw = 1 - sstep(.28, .76, blink[1]);
      const centre = rw + lw > .08 ? (rw * right + lw * left) / (rw + lw) : 0;
      const split = Math.max(-.055, Math.min(.055, (right - left) * .5)) * rw * lw;
      const trust = (1 - sstep(.20, .52, st.stale)) * (locked ? 1 : Math.min(1, rw + lw));
      for (let i = 0; i < 2; i++) {
        const value = signed(centre + (i ? -split : split)) * trust;
        aim[i][j] += (value - aim[i][j]) * amount;
      }
    }
    return aim;
  }

  function restrain(w) {
    // Prevent opposed muscle groups from fighting over the same vertices
    // during speech. A lone expression keeps its full original travel.
    const pair = (x, y) => {
      const a = w[x], b = w[y];
      w[x] = a * (1 - b * .8);
      w[y] = b * (1 - a * .8);
    };
    pair('mouthLeft', 'mouthRight');
    pair('jawLeft', 'jawRight');
    for (const s of ['Left', 'Right']) {
      pair('mouthSmile' + s, 'mouthFrown' + s);
      pair('browOuterUp' + s, 'browDown' + s);
      w['mouthStretch' + s] *= 1 - .65 * Math.max(w.mouthPucker, w.mouthFunnel);
      w['eyeWide' + s] *= 1 - w['eyeBlink' + s];
    }
    const total = w.mouthPucker + w.mouthFunnel;
    if (total > 1) { w.mouthPucker /= total; w.mouthFunnel /= total; }
    w.jawOpen *= 1 - .72 * w.mouthClose;
  }

  const INST = [];
  /** the Mask's styles with the three host looks added: every other style goes through to what was there, untouched */
  function create(G, o) {
    const inner = Prev.create(G, o), hm = createHost(G, o || {});
    let mine = false;
    const api = Object.assign({}, inner, {
      setCore(c) { inner.setCore(c); hm.setCore(c); },
      setStyle(name) {
        if (NAMES.includes(name)) { if (!root.RVCast?.allows(name)) return false; inner.setStyle('classic'); mine = true; return hm.setStyle(name); }
        const ok = inner.setStyle(name); if (ok) { hm.setStyle('classic'); mine = false; } return ok;
      },
      pre(t, dt, env) {
        if (mine) { const b = inner.pre(t, dt, env); if (b) return b; return hm.pre(t, dt, env); }
        const c = hm.pre(t, dt, env); if (c) return c; return inner.pre(t, dt, env);
      },
      load: () => (mine ? hm.load() : inner.load()),
      snap() { inner.snap(); hm.snap(); },
      stats: () => { if (mine) return hm.stats(); const c = hm.stats(); return c.shown > 0 ? { ...c, style: inner.stats().style } : inner.stats(); },
      hostmasks: hm, STYLES: STYLES.slice(),
    });
    INST.push(api); if (INST.length > 4) INST.shift();
    return api;
  }
  const STYLES = Prev.STYLES.concat(NAMES);
  root.VTMaskV9 = Object.assign({}, Prev, { create, STYLES, prev: Prev });
  root.VTHostMasks = {
    rigStart, rigScores, rigGaze, restrain,
    NAMES, LOOKS, HATTER, VARIATIONS: VARIATIONS.map((v, i) => ({ i, name: v[0], element: v[3] })),
    /** the board: one of the three looks (or 'classic'); the Mask's own setStyle when a page has one (VTHostMasks.mask = it) */
    setLook(name) { const m = root.VTHostMasks.mask; if (m && typeof m.setStyle === 'function') { m.setStyle(name); if (typeof m.handsFx === 'function' && LOOKS[name] && LOOKS[name].effect) m.handsFx(true, { effect: LOOKS[name].effect }); return true; } let ok = false; for (const s of INST) ok = s.setStyle(name) || ok; return ok; },
    OPTIONS, option: (look) => OPT[look],
    /** the head treatment of a look (the owner's pick from the options sheet): 0..3 or its name */
    setOption(look, n) { if (!OPTIONS[look]) return false; const i = typeof n === 'string' ? OPTIONS[look].findIndex((x) => x.toLowerCase() === n.toLowerCase()) : Math.round(Number(n)); if (!(i >= 0 && i < 4)) return false; OPT[look] = i; return true; },
    setVariation: (v, by) => setVariation(v, by), next: (d = 1, by) => setVariation((VAR.i + (d < 0 ? VARIATIONS.length - 1 : 1)) % VARIATIONS.length, by || 'board'),
    variation: () => ({ i: VAR.i, name: VARIATIONS[VAR.i][0], element: VARIATIONS[VAR.i][3], colour: VARIATIONS[VAR.i][1], colour2: VARIATIONS[VAR.i][2], by: VAR.by, changes: VAR.asked }),
    varState: VAR, createHost, SKIN, BG_FS, FACE_FS, EYE_FS, SHELL_FS,
  };
  if (typeof module === 'object' && module && module.exports) module.exports = root.VTHostMasks;
})(typeof globalThis !== 'undefined' ? globalThis : self);
