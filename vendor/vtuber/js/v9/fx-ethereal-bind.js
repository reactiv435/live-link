// V9 ETHEREAL BIND, its hand effect: SPIRIT ENERGY round and between his hands (tile 6 of his cables sheet).
// The energy pass (round 10): TWO balls of light, one in each palm (a white-hot heart, a soft glow round the ball only, a
// clear round edge, the Blender ball of tangled lightning inside), dark space between them when the hands are apart, joined
// only by a few thin arcs that whip from palm to palm (one ball at the chest when the hands come together). All lightning is
// soft FILAMENT: curved paths displaced by three octaves of scrolling noise, many points, tapered, a hot white thread inside a
// wide smoky halo, forks that branch off and fade, flicker; no long straight rays. The balls light the EDGES of his claws
// lavender-white (a rim light in the hand shader), so the dark claws read cut out of the light. Wisps climb each forearm to
// the elbow, up to the shoulder and round his neck, with sparks that stream UP them (into the palm on the forearm). No wide
// blue fog plates under the energy. Nothing runs down from the hands and none of it is drawn over his face. His hands, in
// this look only, are drawn larger and with the fingers curled round the light (a claw); the tracking and the gestures see
// his hands as they are.
// The same numbers as Quantum Flow decide WHAT
// it does (js/v9/quantum-stream.js: apart = arcs across a wide knot, together = a ball, a fist = the orb, a palm push / a
// drop / a big gift = one burst (a flash of the ball and a spray of bolts), hands down = it drains into the cables, no
// hands = a small knot at the chest). The modelled hand is the shared one (mask/v9/cables-hand.bin, js/v9/hand-skin.js).
// Everything it draws with is made when the effect is made (when the look is picked), not on its first hands frame.
// This file began as a copy of js/v9/fx-quantum-stream.js (b80b2bd) so that Quantum Flow's own file stays untouched.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const DEF = { a: [0.34, 0.40, 1.80], b: [0.92, 0.74, 1.78] };
  const SRC = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src : '';
  const HERE = SRC ? SRC.replace(/js\/v9\/[^/]*$/, 'mask/v9/') : 'mask/v9/';                      // (the shared hand model)
  const OWN = SRC ? SRC.replace(/js\/v9\/[^/]*$/, 'assets/v9/ethereal/') : 'assets/v9/ethereal/';      // (this look's own bake)
  const VS_RB = `#version 300 es
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform vec2 uS; out vec4 vC; out vec2 vU;
  void main() { gl_Position = vec4(aP.x * uS.x, aP.y, 0.0, 1.0); vC = aC; vU = aP.zw; }`;
  // a ribbon of liquid light: a soft body, a hot thread down its middle, a bright edge (a tube of liquid), uneven along its length
  const FS_RB = `#version 300 es
  precision highp float; in vec4 vC; in vec2 vU; out vec4 o; uniform float uTime;
  void main() {
    float u = abs(vU.x);
    if (vU.y > 50.0) {                                                            // lightning as FILAMENT: a hot white thread inside a wide halo that smokes along it
      float s = vU.y - 100.0, sm = 0.55 + 0.45 * sin(s * 7.0 + uTime * 2.6) * sin(s * 2.9 - uTime * 1.1 + 1.3);
      float core = exp(-u * u * 240.0), l = 0.30 * exp(-u * u * 5.5) * sm + 0.50 * exp(-u * u * 40.0), fade = 1.0 - smoothstep(0.80, 1.0, u);
      o = vec4((vC.rgb * l + mix(vC.rgb, vec3(1.0, 0.97, 1.0), 0.65) * (2.1 * core)) * (vC.a * fade), 1.0); return;
    }
    float w = 0.70 + 0.30 * sin(vU.y * 23.0 - uTime * 5.0) * sin(vU.y * 7.3 + uTime * 1.7);
    float dr = (u - 0.66 * w) / 0.09, a = exp(-u * u * 5.0) * 0.42 * w + 1.30 * exp(-u * u * 90.0) + 0.42 * exp(-dr * dr);
    a *= 1.0 - smoothstep(0.82, 1.0, u);
    o = vec4(vC.rgb * (vC.a * a), 1.0);
  }`;
  const VS_PT = `#version 300 es
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform vec2 uS; out vec4 vC; out float vK;
  void main() { gl_Position = vec4(aP.x * uS.x, aP.y, 0.0, 1.0); gl_PointSize = clamp(aP.z * uS.y, 1.0, 900.0); vC = aC; vK = aP.w; }`;
  const FS_PT = `#version 300 es
  precision highp float; in vec4 vC; in float vK; out vec4 o;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p); if (r2 > 1.0) discard; float r = sqrt(r2), a, hot = 0.0;
    if (vK < 0.5) a = exp(-r2 * 4.5) * (1.0 - r2);                                           // a soft dot
    else if (vK < 1.5) a = exp(-r2 * 26.0) * 1.4 + 0.75 * (exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 4.0) + exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 4.0)) * (1.0 - r2);      // a star
    else if (vK < 2.5) { float d = 1.0 - r; a = d * d * d; }                                 // a wide glow
    else if (vK < 3.5) { float dd = (r - 0.80) / 0.085; a = 1.5 * exp(-dd * dd) * (0.55 + 0.45 * p.y) + 0.10 * (1.0 - smoothstep(0.7, 0.85, r)) + 1.6 * exp(-dot(p - vec2(-0.32, -0.36), p - vec2(-0.32, -0.36)) * 40.0); }      // a droplet: a bright rim, a glint
    else { float R = 0.50, q = min(r / R, 1.0), e = (r - R) / 0.035;      // a ball of light: its body thickest in the middle, a thin round edge, a white-hot heart, a glow round the ball only
      a = 0.55 * sqrt(max(1.0 - q * q, 0.0)) + 0.45 * exp(-e * e) + (r > R ? 0.22 * exp(-(r - R) * 10.0) : 0.22); hot = 2.4 * exp(-r2 * 22.0) + 0.6 * exp(-r2 * 6.0); }
    o = vec4(vC.rgb * (vC.a * a) + vec3(1.0, 0.97, 1.0) * (vC.a * hot), 1.0);
  }`;
  // ---------------------------------------------------------------- the baked loops: one picture of a sheet, tinted, added
  const VS_SP = `#version 300 es
  layout(location=0) in vec4 aP; uniform vec2 uS; out vec2 vU;
  void main() { gl_Position = vec4(aP.x * uS.x, aP.y, 0.0, 1.0); vU = aP.zw; }`;
  const FS_SP = `#version 300 es
  precision highp float; in vec2 vU; out vec4 o;
  uniform sampler2D uTex; uniform vec2 uGrid, uInset, uUR; uniform vec3 uF, uColA, uColB, uGain; uniform vec4 uWave[3]; uniform float uK, uEnds, uFlip, uCurve, uHot;
  vec3 tile(float f, vec2 q) { float c = mod(f, uGrid.x), r = floor(f / uGrid.x + 1e-3); return texture(uTex, (vec2(c, r) + clamp(q, uInset, 1.0 - uInset)) / uGrid).rgb; }
  void main() {
    vec2 q = vec2(mix(uUR.x, uUR.y, vU.x), 0.5 - 0.5 * vU.y * uFlip);
    vec3 s = mix(tile(uF.x, q), tile(uF.y, q), uF.z);
    s = pow(s, vec3(uCurve));                                                     // (harder: the dim haze between the filaments goes, the filaments stay)
    float ends = mix(1.0, smoothstep(0.0, 0.20, vU.x) * (1.0 - smoothstep(0.80, 1.0, vU.x)) * (1.0 - smoothstep(0.70, 0.97, abs(vU.y))), uEnds), wv = 0.0;      // (the river runs out softly: no edge of its picture is ever seen)
    for (int i = 0; i < 3; i++) { float d = (vU.x - uWave[i].x) / 0.085; wv += uWave[i].y * exp(-d * d); }      // a kick: a bright wave runs along it
    wv *= uEnds;
    vec3 c = uColA * (s.r * uGain.x) + uColB * (s.g * uGain.y) + vec3(1.0, 0.94, 1.0) * (s.b * uGain.z);
    c += vec3(0.80, 0.84, 1.0) * (s.r * s.r * uGain.x * 0.9) + vec3(0.55, 0.70, 1.0) * (s.g * s.g * uGain.y * 0.5);      // where the liquid is dense it runs hot: magenta-white, pale gold
    c *= 1.0 + 1.3 * wv; c += vec3(1.0, 0.93, 1.0) * ((s.b * 1.8 + (s.r + s.g) * 0.40) * wv);
    c += vec3(1.0, 0.95, 1.0) * (s.r + s.g + s.b) * uHot * 0.5;                    // the orb: white-hot
    o = vec4(c * (ends * uK), 1.0);
  }`;
  // ---------------------------------------------------------------- the modelled hand: skinned on the graphics card, black gloss
  const VS_HM = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aBone; layout(location=3) in vec4 aW;
  uniform mat4 uB[21]; uniform float uSide, uZk; uniform vec2 uS; out vec3 vP, vN, vR; out float vAo;
  void main() {
    vec3 p = vec3(aPos.x * uSide, aPos.yz), n = vec3(aNrm.x * uSide, aNrm.yz);
    mat4 M = uB[int(aBone.x + 0.5)] * aW.x + uB[int(aBone.y + 0.5)] * aW.y + uB[int(aBone.z + 0.5)] * aW.z;
    vec4 w = M * vec4(p, 1.0); vP = w.xyz; vN = mat3(M) * n; vR = aPos; vAo = aBone.w / 255.0;
    gl_Position = vec4(w.x * uS.x, w.y, clamp(-w.z * uZk, -0.98, 0.98), 1.0);
  }`;
  const FS_HM = `#version 300 es
  precision highp float; in vec3 vP, vN, vR; in float vAo; out vec4 o;
  uniform vec3 uColA, uColB, uStream; uniform float uK, uL, uTime, uHot; uniform vec4 uOrb[2];
  void main() {
    vec3 N = normalize(vN); if (N.z < 0.0) N = normalize(vec3(N.xy, -N.z * 0.35));      // (a normal that the stretch turned away: it still faces us)
    vec3 V = vec3(0.0, 0.0, 1.0), R = reflect(-V, N);
    float nv = clamp(N.z, 0.0, 1.0), ao = 0.35 + 0.65 * vAo;
    // the room it mirrors: a long soft light above (the streak down the back of every finger), the look's first
    // colour from the picture's left, its second from the right, and the stream itself
    float top = smoothstep(0.50, 0.86, R.y) * smoothstep(-0.25, 0.45, R.z);
    float la = max(dot(R, normalize(vec3(-0.84, 0.18, 0.40))), 0.0), lb = max(dot(R, normalize(vec3(0.84, 0.22, 0.40))), 0.0);
    vec3 toS = vec3(uStream.xy - vP.xy, 0.30 * uL); float ds = length(toS.xy) / max(uL, 1e-4); vec3 Ls = normalize(toS);
    float hs = max(dot(N, normalize(Ls + V)), 0.0), dif = max(dot(N, Ls), 0.0), att = 1.0 / (1.0 + 0.22 * ds * ds), en = uStream.z;
    vec3 sc = mix(uColA, uColB, 0.5 + 0.5 * sin(uTime * 0.7 + vP.x * 3.0));
    vec3 c = vec3(0.0008, 0.0006, 0.0012);
    c += vec3(0.80, 0.84, 1.0) * top * 0.022;
    c += uColA * (pow(la, 40.0) * 0.16) + uColB * (pow(lb, 40.0) * 0.14);
    c += vec3(1.0, 0.96, 1.0) * (pow(la, 70.0) + pow(lb, 70.0) + pow(max(dot(R, normalize(vec3(0.10, 0.62, 0.78))), 0.0), 90.0)) * 1.15;      // sharp white glints
    c += mix(sc, vec3(1.0), 0.25) * (pow(hs, 60.0) * 0.8 + 0.004 * dif) * att * en * (0.6 + 0.6 * uHot);                                    // the stream lights what faces it
    c += mix(uColA, uColB, smoothstep(-0.35, 0.35, N.x)) * pow(1.0 - nv, 5.0) * (0.55 + 0.75 * en * att);      // a THIN bright rim: the silhouette is drawn by the light behind it                                 // the rim
    c *= ao;
    // the balls of light held behind the claws light their EDGES lavender-white (the claw reads dark, cut out of the light)
    vec3 rimO = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec4 B = uOrb[i]; vec2 d = B.xy - vP.xy; float q = length(d) / max(B.z, 1e-4), fall = max(B.w, 0.0) / (1.0 + 0.35 * q * q);
      vec3 Lo = normalize(vec3(d, -0.25 * max(uL, 1e-4)));
      rimO += fall * (pow(max(1.0 - nv, 0.0), 3.0) * 1.6 + max(dot(N, Lo) + 0.35, 0.0) * (1.0 - nv) * 0.30);
    }
    c += vec3(0.80, 0.76, 1.0) * rimO;
    float arm = smoothstep(-0.58, -0.04, vR.y);                                   // the forearm runs out into the dark
    o = vec4(c * (arm * uK), arm * uK);
  }`;
  // The drawn hand of round 6 (stands in until the model has come): the hands layer's 21 points as a solid, round, glossy thing.
  // (fix round 1, review I-3: drawn by this effect itself with its own program, made at the PICK with the rest of its parts; it
  //  no longer hands the hands layer a `handFS` to compile in the first frame the look shows. VS_HD = the hands layer's own.)
  const VS_HD = `#version 300 es
  layout(location=0) in vec2 aQ; uniform vec4 uBox; uniform vec2 uS; out vec2 vP;
  void main() { vP = mix(uBox.xy, uBox.zw, aQ); gl_Position = vec4(vP.x * uS.x, vP.y, 0.0, 1.0); }`;
  const FS_HD = `#version 300 es
  precision highp float; in vec2 vP; out vec4 o;
  uniform vec2 uPt[21]; uniform float uL, uK, uTime, uHot; uniform vec3 uRim, uGlow, uFill;
  float seg(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0.0, 1.0); return length(pa - ba * h) - mix(ra, rb, h); }
  float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float sd(vec2 p) {
    float L = max(uL, 1e-4), d = 1e3, k = 0.022 * L;
    for (int f = 0; f < 5; f++) {
      int b = 1 + f * 4;
      float r0 = (f == 0 ? 0.105 : f == 4 ? 0.074 : 0.086) * L, r1 = r0 * 0.88, r2 = r0 * 0.76, r3 = r0 * 0.58;
      float df = min(min(seg(p, uPt[b], uPt[b + 1], r0, r1), seg(p, uPt[b + 1], uPt[b + 2], r1, r2)), seg(p, uPt[b + 2], uPt[b + 3], r2, r3));
      d = smin(d, df, k);
    }
    float pr = 0.180 * L;
    float dp = min(min(seg(p, uPt[0], uPt[5], pr * 0.95, pr * 0.72), seg(p, uPt[0], uPt[9], pr, pr * 0.72)), min(seg(p, uPt[0], uPt[13], pr, pr * 0.70), seg(p, uPt[0], uPt[17], pr * 0.95, pr * 0.62)));
    dp = min(dp, min(seg(p, uPt[5], uPt[17], pr * 0.62, pr * 0.55), seg(p, uPt[1], uPt[5], pr * 0.8, pr * 0.6)));
    return smin(d, dp, k * 2.2);
  }
  void main() {
    float L = max(uL, 1e-4), e = 0.012 * L, d = sd(vP), q = d / L;
    if (q > 0.02) discard;
    vec2 g = vec2(sd(vP + vec2(e, 0.0)) - d, sd(vP + vec2(0.0, e)) - d) / e;
    float t = clamp(-q / 0.090, 0.0, 1.0), z = sqrt(t * (2.0 - t));
    vec3 N = normalize(vec3(g * (1.0 - t) * 1.25, z + 0.10)), V = vec3(0.0, 0.0, 1.0);
    float ha = max(dot(N, normalize(normalize(vec3(-0.75, 0.35, 0.55)) + V)), 0.0), hb = max(dot(N, normalize(normalize(vec3(0.75, 0.30, 0.55)) + V)), 0.0), fr = pow(max(1.0 - N.z, 0.0), 2.4);
    vec3 c = vec3(1.0, 0.97, 1.0) * (pow(ha, 110.0) + pow(hb, 110.0)) + uRim * pow(ha, 36.0) * 0.16 + uGlow * pow(hb, 36.0) * 0.10 + mix(uRim, uGlow, 0.35 * smoothstep(-0.4, 0.4, g.x)) * fr * 0.14;
    float inside = 1.0 - smoothstep(-0.012, 0.006, q);
    o = vec4(c * 0.85 * inside * uK, inside * 0.985 * uK);
  }`;

  // ---- what Blender made: the ball of lightning (its sheet) and the hand. Fetched once per page, when this file loads (the
  // page's load: VTEtherealBindAssets.preload(), a promise).
  const FILES = { asked: null, meta: null, images: {}, hand: null, failed: '' };
  function preload() {
    if (FILES.asked) return FILES.asked;
    if (typeof fetch !== 'function' || typeof Image === 'undefined') return (FILES.asked = Promise.resolve(FILES));      // (no page: the drawn stand-ins)
    const fail = (e) => { FILES.failed = String(e && e.message ? e.message : e); };
    const picture = (name, m) => new Promise((res) => { const im = new Image(); im.onload = () => { FILES.images[name] = im; res(); }; im.onerror = () => { fail(new Error(m.file + ' missing')); res(); }; im.src = OWN + m.file; });
    const a = fetch(OWN + 'ethereal-stream.json').then((r) => { if (!r.ok) throw new Error('ethereal-stream.json ' + r.status); return r.json(); })
      .then((meta) => { FILES.meta = meta; return Promise.all(['sphere'].filter((n) => meta[n]).map((n) => picture(n, meta[n]))); }).catch(fail);
    const b = Promise.all([fetch(HERE + 'cables-hand.json').then((r) => { if (!r.ok) throw new Error('cables-hand.json ' + r.status); return r.json(); }), fetch(HERE + 'cables-hand.bin').then((r) => { if (!r.ok) throw new Error('cables-hand.bin ' + r.status); return r.arrayBuffer(); })])
      .then(([meta, buf]) => { FILES.hand = { meta, buf }; }).catch(fail);
    return (FILES.asked = Promise.all([a, b]).then(() => FILES));
  }
  root.VTEtherealBindAssets = { preload, files: FILES };
  preload();                                                                     // (I5: when the page loads, not on the first frame)

  const WARNED = {};
  // (fix round 1, review I-4: its COST. The energy's filaments and sparks are capped by one quality number, 0..1: the rays out
  //  of each ball, the arcs that whip between them, the crackles round them, the orbit rings, the forearm wisps and their
  //  sparks, the neck wisps, the forks and the points along each bolt, a burst's bolts. The balls of light, their glow, the
  //  Blender ball and the hands are never cut. DEFQ = the default, measured so its p95 at 1080 x 1920 is about Quantum Flow's.
  //  VTEtherealBind.quality(q) sets it for the page (1 = everything, as round 10 drew it); quality() reads it.)
  const DEFQ = 0.3;
  let QUAL = DEFQ;
  const quality = (q) => { if (q !== undefined && Number.isFinite(Number(q))) QUAL = clamp(Number(q), 0, 1); return QUAL; };
  // (the cold switch, R25 / R27 as Matrix Link: its programs, buffers, pictures and hand model are kept per Mask (G), not per
  //  effect, so they are made ONCE, at the pick when its look warms it (VTEtherealBind.warm(G) from mask-ethereal.js hooks.warm),
  //  and the effect the hands layer makes later, in the frame the look changes, only uses them)
  const GPU = new WeakMap();
  const gpuOf = (G) => { let c = GPU.get(G); if (!c) { c = { gpu: null, sheets: {}, mesh: undefined, warm: false }; GPU.set(G, c); } return c; };
  function make({ rnd, A, G }) {
    const gl = G.gl, QS = root.VTQuantumStream, SPR = root.VTStreamSprite, SKIN = root.VTHandSkin;
    if (!QS) throw new Error('fx-ethereal-bind: js/v9/quantum-stream.js must be loaded first');
    const qs = QS.create(), sp = SPR ? SPR.create() : null;
    const MAXV = 60000, MAXP = 6000, SN = SPR ? Math.max(SPR.N, 64) : 64, C = gpuOf(G);
    // (review I-3: its 3.9 MB of scratch is kept per Mask with its programs, made when the look is picked, never in a frame)
    const rb = C.rb || (C.rb = [new Float32Array(MAXV * 8), new Float32Array(MAXV * 8)]), pt = C.pt || (C.pt = [new Float32Array(MAXP * 8), new Float32Array(MAXP * 8)]), nv = [0, 0], np = [0, 0];
    const sv = new Float32Array((SN * 2 + 6) * 4), waveU = new Float32Array(12);
    let gpu = null, o = null, lay = null, tNow = 0, dtNow = 1 / 30; const orbs = [];
    const palette = { rim: DEF.a.slice(), glow: DEF.b.slice(), fill: [0, 0, 0] };
    const cur = { ca: DEF.a, cb: DEF.b, K: 0, bright: 0, held: 0, mx: 0, my: 0, en: 0, hot: 0, hotL: 0 };
    // ---- this Mask's own copies on the graphics card (made when the files have come; nothing waits for them)
    const AS = { sheets: C.sheets, hand: null, get failed() { return FILES.failed; } };
    function ask() {
      preload();
      for (const name in FILES.images) {
        if (AS.sheets[name]) continue;
        const im = FILES.images[name], m = FILES.meta[name];
        try {
          const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 2.0);
          AS.sheets[name] = { tex, cols: m.cols, rows: m.rows, frames: m.frames, loop: m.loop !== false, inset: [1.5 / m.w, 1.5 / m.h] };
        } catch (e) { FILES.failed = String(e && e.message ? e.message : e); AS.sheets[name] = null; delete FILES.images[name]; }
      }
      if (!AS.hand && FILES.hand && SKIN) { try { AS.hand = { meta: FILES.hand.meta, buf: FILES.hand.buf, skin: SKIN.create(FILES.hand.meta), mesh: undefined, tr: new Map() }; } catch (e) { FILES.failed = String(e && e.message ? e.message : e); FILES.hand = null; } }
    }
    const WARN = (what, e) => { const m = String(e && e.message ? e.message : e); FILES.failed = what + ': ' + m; if (!WARNED[what]) { WARNED[what] = true; if (typeof console !== 'undefined' && console.warn) console.warn('Ethereal Bind: ' + what + ' failed (' + m + '); that part is not drawn'); } };
    /** its programs and buffers, made once (false = they could not be made: it draws nothing of its own, the hands layer goes on) */
    function init() {
      if (gpu !== null) return gpu;
      if (C.gpu === null) { try { C.gpu = build(); } catch (e) { C.gpu = false; WARN('its programs', e); } }
      gpu = C.gpu; return gpu;
    }
    function build() {
      const pRb = G.program(VS_RB, FS_RB), pPt = G.program(VS_PT, FS_PT), pSp = G.program(VS_SP, FS_SP);
      const mk = (bytes) => { const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); return { vao, buf }; };
      const svao = gl.createVertexArray(), sbuf = gl.createBuffer(); gl.bindVertexArray(svao); gl.bindBuffer(gl.ARRAY_BUFFER, sbuf); gl.bufferData(gl.ARRAY_BUFFER, sv.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
      let hd = null;
      try {
        const p = G.program(VS_HD, FS_HD), vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        hd = { p, vao, uPt: gl.getUniformLocation(p.p, 'uPt'), box: new Float32Array(4) };
      } catch (e) { hd = null; WARN('its drawn hand', e); }
      const g = { pRb, pPt, pSp, rb: mk(MAXV * 32), pt: mk(MAXP * 32), svao, sbuf, pHm: null, hd }; gl.bindVertexArray(null);
      return g;
    }
    const point = (layer, x, y, size, c, a, kind) => { if (np[layer] >= MAXP || !(a > 0.002)) return; const q = np[layer]++ * 8, p = pt[layer]; p[q] = x; p[q + 1] = y; p[q + 2] = size; p[q + 3] = kind || 0; p[q + 4] = c[0]; p[q + 5] = c[1]; p[q + 6] = c[2]; p[q + 7] = a; };
    const PX = new Float32Array(160), PY = new Float32Array(160), LW = new Float32Array(160), LL = new Float32Array(160);
    /** a ribbon through n points PX / PY with widths LW and lights LL */
    function ribbon(layer, n, c, lt) {
      const R = rb[layer], V0 = lt ? 100 : 0; let pnx = 0, pny = 0, pl = 0;
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); let dx = PX[i1] - PX[i0], dy = PY[i1] - PY[i0]; const l = Math.hypot(dx, dy) || 1e-6; dx /= l; dy /= l;
        const w = LW[i], nx = -dy * w, ny = dx * w, li = LL[i];
        if (i > 0 && (li > 0.003 || pl > 0.003)) {
          if (nv[layer] + 6 > MAXV) return;
          const j = i - 1, ax = PX[j], ay = PY[j], bx = PX[i], by = PY[i], vj = V0 + j / (n - 1) * 6, vi = V0 + i / (n - 1) * 6;
          const put = (x, y, u, v, a) => { const q = nv[layer]++ * 8; R[q] = x; R[q + 1] = y; R[q + 2] = u; R[q + 3] = v; R[q + 4] = c[0]; R[q + 5] = c[1]; R[q + 6] = c[2]; R[q + 7] = a; };
          put(ax + pnx, ay + pny, 1, vj, pl); put(ax - pnx, ay - pny, -1, vj, pl); put(bx + nx, by + ny, 1, vi, li);
          put(ax - pnx, ay - pny, -1, vj, pl); put(bx - nx, by - ny, -1, vi, li); put(bx + nx, by + ny, 1, vi, li);
        }
        pnx = nx; pny = ny; pl = li;
      }
    }
    const fill = (n, w, l) => { for (let i = 0; i < n; i++) { LW[i] = typeof w === 'function' ? w(i) : w; LL[i] = typeof l === 'function' ? l(i) : l; } };
    const hs = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    const VIO = [0.58, 0.32, 1.85], IND = [0.30, 0.16, 0.95], BLU = [0.30, 0.52, 2.0];
    const keyOf = (h) => (h.id !== undefined ? h.id : h);
    // ---- HIS HANDS, this look's way (tile 6: big dark claws that hold a ball of light): drawn larger (x 1.3 from the wrist)
    // and with the fingers curled round the light in the palm. Only what THIS effect draws changes (its own modelled hands and
    // its own energy read the changed points); the tracking, the gestures and every other look see his hands as they are.
    // A finger curls by how straight it is now: an open hand all the way, a fist not at all.
    const SCALE = 1.1, CURL = [0.42, 1.02, 1.55], TCURL = [0.36, 0.82];
    const claws = new Map(), bufs = new Map(), E3 = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let clawAt = NaN;
    function claw(h, ox, oy) {
      let B = bufs.get(keyOf(h)); if (!B) { if (bufs.size > 8) bufs.clear(); B = { Q: new Float32Array(42), R: new Float32Array(21) }; bufs.set(keyOf(h), B); }      // (M5: no new arrays per frame)
      const P = h.pts, Z = h.z, z0 = Z && Number.isFinite(Z[0]) ? Z[0] : 0, wx = P[0], wy = P[1], Q = B.Q, R = B.R;
      for (let j = 0; j < 21; j++) { Q[j * 2] = wx + (P[j * 2] - wx) * SCALE; Q[j * 2 + 1] = wy + (P[j * 2 + 1] - wy) * SCALE; R[j] = (Z && Number.isFinite(Z[j]) ? Z[j] - z0 : 0) * SCALE; }
      const x = (Q[0] + Q[10] + Q[18] + Q[34]) / 4, y = (Q[1] + Q[11] + Q[19] + Q[35]) / 4, L = Math.max(1e-4, Math.hypot(Q[18] - Q[0], Q[19] - Q[1]));
      let dx = ox - x, dy = oy - y; const dl = Math.hypot(dx, dy); if (dl > 1e-6) { dx /= dl; dy /= dl; } else { dx = 0; dy = 1; }
      // each finger bends toward the ball it holds (in front of the palm, toward the other hand): IN THE PICTURE, so its tip
      // hooks round the light and the hand reads as a claw (only a little toward us)
      const bx = x + dx * L * 0.60, by = y + dy * L * 0.60;
      for (let f = 0; f < 5; f++) {
        const m = f === 0 ? 2 : 1 + f * 4, segs = f === 0 ? 2 : 3, A = f === 0 ? TCURL : CURL;
        let vx = bx - Q[m * 2], vy = by - Q[m * 2 + 1]; const vl = Math.hypot(vx, vy) || 1e-6; vx /= vl; vy /= vl; const vz = 0.30;
        let sum = 0;
        for (let q = 0; q < segs; q++) { const a = m + q, b = a + 1, e = E3[q]; e[0] = Q[b * 2] - Q[a * 2]; e[1] = Q[b * 2 + 1] - Q[a * 2 + 1]; e[2] = R[b] - R[a]; sum += Math.hypot(e[0], e[1], e[2]); }
        const chord = Math.hypot(Q[(m + segs) * 2] - Q[m * 2], Q[(m + segs) * 2 + 1] - Q[m * 2 + 1], R[m + segs] - R[m]);
        const c = clamp((chord / Math.max(sum, 1e-6) - 0.62) / 0.30, 0, 1) * 0.9;
        if (!(c > 0.01)) continue;
        const e0 = E3[0]; let kx = e0[1] * vz - e0[2] * vy, ky = e0[2] * vx - e0[0] * vz, kz = e0[0] * vy - e0[1] * vx; const kl = Math.hypot(kx, ky, kz);
        if (!(kl > 1e-7)) continue;
        kx /= kl; ky /= kl; kz /= kl;
        let px = Q[m * 2], py = Q[m * 2 + 1], pz = R[m];
        for (let q = 0; q < segs; q++) {
          const e = E3[q], th = A[q] * c, cs = Math.cos(th), sn = Math.sin(th), kd = kx * e[0] + ky * e[1] + kz * e[2];
          px += e[0] * cs + (ky * e[2] - kz * e[1]) * sn + kx * kd * (1 - cs); py += e[1] * cs + (kz * e[0] - kx * e[2]) * sn + ky * kd * (1 - cs); pz += e[2] * cs + (kx * e[1] - ky * e[0]) * sn + kz * kd * (1 - cs);
          const b = m + q + 1; Q[b * 2] = px; Q[b * 2 + 1] = py; R[b] = pz;
        }
      }
      for (let i = 0; i < 42; i++) if (!Number.isFinite(Q[i])) return null;
      // the light it holds: in front of the palm, toward the other hand (the curled fingers close round it)
      return { pts: Q, z: R, x, y, L, ox: x + dx * L * 0.60, oy: y + dy * L * 0.60 };
    }
    /** the claws of these hands at time t (worked out once per frame; each curls toward the other, one alone toward his middle) */
    function clawsFor(list, t) {
      if (t !== clawAt) { claws.clear(); clawAt = t; }
      const fc = qs.state.face;
      for (const h of list) {
        if (!h.pts || claws.has(keyOf(h))) continue;
        let ox = 0, oy = 0, n = 0;
        for (const g of list) if (g !== h && g.pts && g.k > 0.02) { ox += g.x; oy += g.y; n++; }
        if (n) { ox /= n; oy /= n; } else { ox = fc.x; oy = h.y + 0.10 * fc.w; }
        claws.set(keyOf(h), claw(h, ox, oy));
      }
      return claws;
    }
    // ---- SPIRIT ENERGY (the energy pass). Two balls of light, one held in each palm: a white-hot heart, a soft glow round the
    // ball only (no fog), a round edge, the Blender ball of tangled lightning inside; drawn BEHIND his curled fingers, so the
    // claws are cut dark out of the light (their edges lit lavender-white by the ball, FS_HM). Dark between the hands while
    // they are apart, crossed only by a few thin arcs that whip from palm to palm; together, the two balls become one between
    // them, ringed. The lightning is soft FILAMENT: curved, bent by writhing noise, many points, tapered, a hot thread inside
    // a wide smoky halo, forks that branch off and fade, flicker. Wisps climb each forearm to the shoulder and round his neck,
    // sparks stream UP them. Never downward from the hands, never over his face.
    const mkPool = (n) => { const a = []; for (let i = 0; i < n; i++) a.push({ t0: -9, life: 1, seed: 0, an: 0, len: 0, bow: 0, v: 0, layer: 0, col: 0 }); return a; };
    const WH = mkPool(7), RY = [mkPool(10), mkPool(10)], CR = [mkPool(7), mkPool(7)], FB = [new Float32Array(12), new Float32Array(12), new Float32Array(12)];
    const ARM = [0, 1].map(() => ({ x: new Float32Array(49), y: new Float32Array(49), s: new Float32Array(49), r: new Float32Array(49) })), CP = new Float32Array(12);
    const orbU = new Float32Array(8), CF = mkPool(9); let nPool = 0;
    /** a bolt's life: renewed when it has run out; its age (0..1) */
    function live(B, t, l0, l1) {
      let age = (t - B.t0) / B.life;
      if (!(age >= 0 && age < 1)) {
        B.t0 = t - (age > 1 && age < 2 ? 0 : rnd() * l0); B.life = l0 + (l1 - l0) * rnd(); B.seed = rnd() * 997; B.an = rnd(); B.len = rnd(); B.bow = rnd() - 0.5; B.v = rnd(); B.layer = rnd() < 0.72 ? 0 : 1; B.col = rnd();
        age = (t - B.t0) / B.life;
      }
      return age;
    }
    /** smooth noise along a line, -0.5..0.5 */
    const vn = (x, s) => { const i = Math.floor(x), f = x - i, a = hs(s, i), b = hs(s, i + 1); return a + (b - a) * f * f * (3 - 2 * f) - 0.5; };
    /** a FILAMENT from (x0, y0) to (x1, y1) into PX / PY: n points bent by noise that writhes (`amp` of its length), bowed `bow`
     *  of its length to its left; free = only its root is pinned (a ray, a fork) */
    function fil(x0, y0, x1, y1, n, amp, seed, t, bow, free) {
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1e-6, px = -dy / len, py = dx / len, bw = (bow || 0) * len * 4;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), env = free ? Math.pow(u, 0.8) : Math.sin(Math.PI * u);
        const d = vn(u * 2.4 + seed + t * 0.9, seed) + 0.48 * vn(u * 6.3 - t * 2.1, seed + 7) + 0.17 * vn(u * 16.0 + t * 9.0, seed + 13);
        const lat = d * env * len * amp + bw * u * (1 - u);
        PX[i] = x0 + dx * u + px * lat; PY[i] = y0 + dy * u + py * lat;
      }
      return len;
    }
    /** one bolt of filament with its forks (they branch off and fade): `li` its light at the root; `both` = pinned at both ends */
    function bolt(layer, x0, y0, x1, y1, n0, w0, li, c, seed, t, depth, bow, both) {
      if (!(li > 0.004)) return;
      const n = Math.max(6, Math.round(n0 * (0.6 + 0.4 * QUAL)));
      const len = fil(x0, y0, x1, y1, n, both ? 0.15 : 0.26, seed, t, bow, !both);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        if (both) { const e = Math.abs(2 * u - 1); LW[i] = w0 * (0.55 + 0.45 * e); LL[i] = li * (0.50 + 0.50 * e * e) * Math.min(1, 0.35 + Math.min(u, 1 - u) * 14); }
        else { LW[i] = w0 * (1 - 0.78 * u); LL[i] = li * Math.min(1, 0.35 + u * 9) * (1 - u) * (1 - 0.3 * u); }      // it tapers and fades out at its tip
      }
      const fk = depth > 0 ? (depth > 1 ? 3 : 2) : 0, fb = FB[Math.min(depth, 2)];      // (M5: a scratch per depth, no arrays per bolt)
      for (let f = 0; f < fk; f++) {
        const k = Math.max(1, Math.min(n - 2, Math.round((0.16 + 0.62 * hs(seed, f + 21)) * (n - 1))));
        fb[f * 4] = PX[k]; fb[f * 4 + 1] = PY[k]; fb[f * 4 + 2] = k / (n - 1); fb[f * 4 + 3] = Math.atan2(PY[k + 1] - PY[k - 1], PX[k + 1] - PX[k - 1]);
      }
      ribbon(layer, n, c, true);
      for (let f = 0; f < fk; f++) {
        const fu = fb[f * 4 + 2]; let a2 = fb[f * 4 + 3] + (hs(seed, f + 31) < 0.5 ? -1 : 1) * (0.35 + 0.55 * hs(seed, f + 41)); if (Math.sin(a2) < -0.45) a2 = -a2;      // (a fork never drips)
        const l2 = len * (0.20 + 0.26 * hs(seed, f + 51)) * (1 - 0.45 * fu), lr = both ? li * 0.55 : li * 0.70 * (1 - fu);
        bolt(layer, fb[f * 4], fb[f * 4 + 1], fb[f * 4] + Math.cos(a2) * l2, fb[f * 4 + 1] + Math.sin(a2) * l2, Math.max(6, Math.round(n * 0.5)), w0 * 0.65, lr, c, seed * 1.37 + 11 * (f + 1), t, depth - 1, 0, false);
      }
    }
    /** a ball at (x, y) of radius r, fitted under his chin (never over his face): [its radius, how much of it is seen] */
    function faceFit(x, y, r, w) {
      const fc = qs.state.face, chin = fc.y - 0.80 * w; if (Math.abs(x - fc.x) > 0.9 * w + r) return [r, 1];
      const room = chin - y; return [Math.min(r, Math.max(0.06 * w, room)), clamp((room + 0.05 * w) / (0.15 * w), 0, 1)];
    }
    /** crackling filament arcs that hug a ball of light (`front` of them in front of the fingers, the rest behind) */
    function crackle(P, x, y, r, li, cols, t, wv, front) {
      if (!(li > 0.004)) return;
      const nq = Math.round(P.length * QUAL);
      for (let q = 0; q < P.length; q++) {
        const B = P[q], age = live(B, t, 0.10, 0.32); if (q >= nq) continue;
        const sd = B.seed, a0 = B.an * TAU, span = 0.9 + 1.5 * B.len, rr = r * (0.92 + 0.40 * B.v), M = 16, k = Math.pow(Math.sin(Math.PI * age), 0.6) * (hs(sd, Math.floor(t * 15)) > 0.22 ? 1 : 0.35);
        for (let i = 0; i < M; i++) { const u = i / (M - 1), a = a0 + span * u, j = vn(u * 5 + sd + t * 3, sd) * r * 0.30; PX[i] = x + Math.cos(a) * (rr + j); PY[i] = y + Math.sin(a) * (rr + j); LW[i] = wv * (0.6 + 0.4 * Math.sin(Math.PI * u)); LL[i] = li * k * Math.sin(Math.PI * u); }
        ribbon(q < front ? 1 : 0, M, cols[q % cols.length], true);
      }
    }
    /** the hand shader's balls of light (it lights the edges of the claws with them) */
    function setOrb(q, x, y, r, k) { if (q > 1) return; orbU[q * 4] = x; orbU[q * 4 + 1] = y; orbU[q * 4 + 2] = r; orbU[q * 4 + 3] = k; }
    /** a point of the arm's line (Catmull-Rom through CP: the wrist, the elbow, the shoulder, the neck) */
    function armLine(A) {
      let n = 0;
      for (let sgi = 0; sgi < 3; sgi++) {
        const i0 = Math.max(0, sgi - 1), i1 = sgi, i2 = sgi + 1, i3 = Math.min(3, sgi + 2);
        for (let j = 0; j < 16 + (sgi === 2 ? 1 : 0); j++) {
          const u = j / 16, u2 = u * u, u3 = u2 * u;
          const f0 = -0.5 * u3 + u2 - 0.5 * u, f1 = 1.5 * u3 - 2.5 * u2 + 1, f2 = -1.5 * u3 + 2 * u2 + 0.5 * u, f3 = 0.5 * u3 - 0.5 * u2;
          A.x[n] = CP[i0 * 2] * f0 + CP[i1 * 2] * f1 + CP[i2 * 2] * f2 + CP[i3 * 2] * f3; A.y[n] = CP[i0 * 2 + 1] * f0 + CP[i1 * 2 + 1] * f1 + CP[i2 * 2 + 1] * f2 + CP[i3 * 2 + 1] * f3; n++;
        }
      }
      A.s[0] = 0; for (let i = 1; i < n; i++) A.s[i] = A.s[i - 1] + Math.hypot(A.x[i] - A.x[i - 1], A.y[i] - A.y[i - 1]);
      const tot = A.s[n - 1] || 1e-6; for (let i = 0; i < n; i++) A.s[i] /= tot;
      return n;
    }
    function spirit(F, K, ca, cb, cw, t, au, w, hyp) {
      const CL = clawsFor(F.hands, t), HP = [];
      for (const h of F.hands) { const c = h.pts ? CL.get(keyOf(h)) : null; if (c && h.k > 0.02) HP.push({ c, k: h.k }); }
      const fc = qs.state.face, chin = fc.y - 0.80 * w;
      const lift = clamp(0.35 + 0.65 * o.held + 0.15 * au.high + 0.25 * o.pulse + 0.06 * hyp, 0, 1.2), glow = 0.80 + 0.40 * au.bass + 0.55 * o.pulse + 0.10 * hyp;
      const zap = K * (0.62 + 0.30 * au.high + 0.45 * o.pulse + 0.18 * au.bass + 0.08 * hyp + 0.25 * o.coil);      // how hard it crackles
      const two = HP.length >= 2, OC = [0.55, 0.52, 1.85];
      orbU.fill(0);
      // where each ball sits: in the curl of the fingers, in front of the palm (the fingers close round it)
      for (let q = 0; q < HP.length; q++) { const C = HP[q].c; HP[q].x = C.ox; HP[q].y = C.oy; }
      // how near the hands are (together: their two balls become one between them)
      let tog = 0, cx, cy;
      if (two) { const A = HP[0], B = HP[1], Lm = (A.c.L + B.c.L) / 2; tog = clamp((1.7 - Math.hypot(B.c.x - A.c.x, B.c.y - A.c.y) / Lm) / 0.8, 0, 1); cx = (A.x + B.x) / 2; cy = (A.y + B.y) / 2; }
      else if (HP.length === 1) { cx = HP[0].x; cy = HP[0].y; }
      else { cx = cur.mx; cy = cur.my; }
      // ---- the ball in each palm
      for (let q = 0; q < HP.length; q++) {
        const C = HP[q].c, L = C.L, X0 = HP[q].x, Y0 = HP[q].y, ff = faceFit(X0, Y0, L * (0.30 + 0.04 * au.bass + 0.07 * o.pulse), w), R = ff[0], k = K * HP[q].k * glow * (1 - 0.65 * tog) * ff[1];
        const hot = clamp(0.30 + 0.35 * o.pulse + 0.25 * au.high, 0, 0.9);
        HP[q].R = R;
        point(0, X0, Y0, R * 3.4, OC, 0.60 * k, 4);
        orbs.push({ x: X0, y: Y0, r: R * 1.45, k: 0.95 * k, layer: 0, f: t * 22 + q * 19, hot, rot: q * 2.1 + t * 0.35 * (q ? -1 : 1) });
        setOrb(q, X0, Y0, R, k);
        crackle(CR[q], X0, Y0, R, zap * HP[q].k * ff[1] * (1 - 0.5 * tog) * 0.9, [cw, cb, BLU], t, w * 0.030, 2);
      }
      // ---- together: one ball between the hands, ringed by three orbits of lightning (near halves in front, far behind)
      if (two && tog > 0.01) {
        const Lm = (HP[0].c.L + HP[1].c.L) / 2, ff = faceFit(cx, cy, Lm * (0.32 + 0.18 * tog), w), Rk = ff[0], kk = K * lift * tog * ff[1] * glow;
        point(0, cx, cy, Rk * 3.4, OC, 0.65 * kk, 4);
        orbs.push({ x: cx, y: cy, r: Rk * 1.45, k: 0.95 * kk, layer: 0, f: t * 14 + 7, hot: 0.30 + 0.30 * o.pulse, rot: -t * 0.25 });
        const li = zap * tog * ff[1] * 0.85;
        const nRing = QUAL >= 0.8 ? 3 : QUAL > 0 ? 2 : 0;
        if (li > 0.004) for (let r = 0; r < nRing; r++) {
          const a = t * (0.55 + 0.21 * r) + r * 2.09, b = 0.55 + 0.45 * Math.sin(t * 0.37 + r * 1.7);
          const ux = Math.cos(a), uy = Math.sin(a), vx = -Math.sin(a) * Math.cos(b), vy = Math.cos(a) * Math.cos(b), vz = Math.sin(b);
          const rr = Rk * (1.05 + 0.18 * r), M = Math.round(36 * (0.6 + 0.4 * QUAL)), sp = t * (2.2 + 0.7 * r) * (r % 2 ? -1 : 1);
          for (let layer = 0; layer < 2; layer++) {
            for (let i = 0; i < M; i++) {
              const th = i / (M - 1) * TAU, j = 1 + vn(i * 0.45 + t * 4 + r * 9, r + 3) * 0.16, cth = Math.cos(th) * rr * j, sth = Math.sin(th) * rr * j, z = Math.sin(th) * vz;
              PX[i] = cx + cth * ux + sth * vx; PY[i] = cy + cth * uy + sth * vy;
              const front = z > 0 ? 1 : 0, run = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.cos(th - sp), 3);
              LW[i] = w * 0.034; LL[i] = layer ? li * front * (0.45 + 0.55 * z) * run : li * (1 - front) * 0.38 * run;
            }
            ribbon(layer, M, r === 0 ? cw : r === 1 ? BLU : VIO, true);
          }
        }
      }
      // ---- the arcs that whip from palm to palm (a few, thin, quick; up or down a little; behind the claws mostly)
      if (two) {
        const A = HP[0], B = HP[1], n = QUAL > 0 ? Math.round((2 + 2 * clamp(lift, 0, 1)) * Math.min(1, 0.75 + 0.25 * QUAL)) : 0, Ra = A.R * 0.8, Rb = B.R * 0.8;
        for (let q = 0; q < WH.length; q++) {
          const W1 = WH[q], age = live(W1, t, 0.10, 0.30); if (q >= n) continue;
          const fl = hs(W1.seed, Math.floor(t * 16)) > 0.2 ? 1 : 0.3, li = zap * fl * Math.pow(Math.sin(Math.PI * age), 0.5) * (1.05 - 0.55 * tog) * Math.min(HP[0].k, HP[1].k);
          const a1 = (W1.an - 0.5) * 1.6, a2 = (W1.v - 0.5) * 1.6, an = Math.atan2(B.y - A.y, B.x - A.x);
          const x0 = A.x + Math.cos(an + a1) * Ra, y0 = A.y + Math.sin(an + a1) * Ra, x1 = B.x - Math.cos(an - a2) * Rb, y1 = B.y - Math.sin(an - a2) * Rb;
          const c = W1.col < 0.35 ? cw : W1.col < 0.65 ? cb : W1.col < 0.85 ? VIO : ca;
          bolt(W1.layer, x0, y0, x1, y1, 34, w * 0.032, li, c, W1.seed, t, 1, (W1.bow + 0.15) * 0.55, true);
        }
      }
      // ---- rays out of each ball: short, curved, forked, fading (none longer than the hand, none down, none over his face)
      for (let q = 0; q < HP.length; q++) {
        const C = HP[q].c, L = C.L, n = Math.round(7 * clamp(lift, 0, 1) * (1 - 0.4 * tog) * QUAL), P = RY[q], fork = QUAL >= 0.7 ? 1 : 0;
        for (let i = 0; i < P.length; i++) {
          const B = P[i], age = live(B, t, 0.12, 0.40); if (i >= n) continue;
          let an = B.an * TAU; if (Math.sin(an) < -0.30) an = -an;
          const fl = hs(B.seed, Math.floor(t * 15)) > 0.2 ? 1 : 0.3, li = zap * HP[q].k * fl * Math.pow(Math.sin(Math.PI * age), 0.5) * 0.95;
          const r0 = HP[q].R * 0.85, ln = L * (0.28 + 0.42 * B.len), x0 = HP[q].x + Math.cos(an) * r0, y0 = HP[q].y + Math.sin(an) * r0; let x1 = x0 + Math.cos(an) * ln, y1 = y0 + Math.sin(an) * ln;
          if (Math.abs(x0 - fc.x) < 0.75 * w && y0 > chin) continue;
          if (Math.abs(x1 - fc.x) < 0.75 * w && y1 > chin) y1 = chin;
          const c = B.col < 0.40 ? cw : B.col < 0.70 ? cb : B.col < 0.88 ? VIO : ca;
          bolt(B.layer, x0, y0, x1, y1, 18, w * 0.036, li, c, B.seed, t, fork, B.bow * 0.3, false);
        }
      }
      // ---- each arm: wisps that climb from the wrist down the forearm to the elbow and up to the shoulder and round his neck,
      //      sparks that stream UP them (into the palm on the forearm, up to the shoulder on the upper arm). No body is tracked:
      //      the elbow is down the forearm, the shoulder and the neck are found from his face.
      for (let q = 0; q < HP.length && q < 2; q++) {
        const C = HP[q].c, P = C.pts, L = C.L, k = HP[q].k, wx = P[0], wy = P[1], side = wx < fc.x ? -1 : 1, A = ARM[q];
        let dx = wx - P[18], dy = wy - P[19]; const dl = Math.hypot(dx, dy) || 1e-6; dx /= dl; dy /= dl;
        CP[0] = wx; CP[1] = wy; CP[2] = wx + dx * L * 1.6; CP[3] = wy + dy * L * 1.6; CP[4] = fc.x + side * Math.min(1.15 * w, Math.max(0.5 * w, 0.9 * F.A - side * fc.x)); CP[5] = chin - 0.32 * w; CP[6] = fc.x + side * 0.30 * w; CP[7] = chin - 0.07 * w;
        const n = armLine(A);
        for (let i = 0; i < n; i++) { const s = A.s[i]; A.r[i] = L * (s < 0.38 ? 0.30 + 0.30 * s / 0.38 : s < 0.80 ? 0.42 - 0.10 * (s - 0.38) / 0.42 : 0.32 - 0.22 * (s - 0.80) / 0.20); if (Math.abs(A.x[i] - fc.x) < 0.75 * w && A.y[i] > chin - 0.04 * w) A.y[i] = chin - 0.04 * w; }
        const NSTR = QUAL > 0 ? Math.max(2, Math.round(4 * QUAL)) : 0, li0 = zap * k * 1.25;
        for (let j = 0; j < NSTR; j++) {
          const sd = 17 * j + 91 * q, ph = hs(sd, 1) * TAU, turns = (2.2 + 1.6 * hs(sd, 2)) * (j % 2 ? 1 : -1), spd = 1.1 + 0.9 * hs(sd, 3), fl = hs(sd, Math.floor(t * 12)) > 0.15 ? 1 : 0.35;
          for (let i = 0; i < n; i++) {
            const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); let tx = A.x[i1] - A.x[i0], ty = A.y[i1] - A.y[i0]; const tl = Math.hypot(tx, ty) || 1e-6; tx /= tl; ty /= tl;
            const s = A.s[i], an = ph + s * turns * TAU + t * spd, lat = Math.sin(an) * A.r[i] * (1 + 0.35 * vn(s * 7 + t * 1.5, sd)) + vn(s * 13 - t * 3, sd + 5) * A.r[i] * 0.35;
            PX[i] = A.x[i] - ty * lat; PY[i] = A.y[i] + tx * lat;
            const up = Math.pow(0.5 + 0.5 * Math.cos((PY[i] / w) * 5.0 - t * 4.2 + j * 1.7), 3), depth = 0.22 + 0.78 * Math.max(0, Math.cos(an));
            LW[i] = w * 0.036 * (1 - 0.40 * s); LL[i] = li0 * fl * depth * (0.45 + 0.90 * up) * (1 - 0.35 * s) * Math.min(1, 0.25 + s * 10);
          }
          ribbon(0, n, j === 0 ? cw : j === 1 ? cb : j === 2 ? VIO : BLU, true);
        }
        // the sparks: on the forearm they stream from the elbow up into the palm, on the upper arm from the elbow up to the shoulder
        const se = 16 / (n - 1), NS = Math.round(22 * QUAL);
        for (let i = 0; i < NS; i++) {
          const sd = i * 7.13 + q * 31.7, fore = i % 5 < 2, v = (hs(sd, 1) + t * (0.35 + 0.30 * hs(sd, 2))) % 1;
          const pos = fore ? se * (1 - v) : se + (1 - se) * 0.92 * v, f = pos * (n - 1), i0 = Math.min(n - 2, Math.floor(f)), fr = f - i0;
          const bx = A.x[i0] + (A.x[i0 + 1] - A.x[i0]) * fr, by = A.y[i0] + (A.y[i0 + 1] - A.y[i0]) * fr, rr = A.r[i0] * (0.2 + 0.9 * hs(sd, 5)), an2 = hs(sd, 3) * TAU + t * 3 * (i % 2 ? 1 : -1);
          const x = bx + Math.cos(an2) * rr * 0.9, y = by + Math.sin(an2) * rr * 0.25 + L * 0.04 * Math.sin(t * 5 + sd);
          const a = zap * k * (0.55 + 0.45 * au.high) * Math.min(1, v * 6) * Math.min(1, (1 - v) * 5) * (0.45 + 0.75 * hs(sd, 6)), cc = i % 3 === 0 ? cw : i % 3 === 1 ? BLU : cb;
          // (a short tail BELOW its head: it rises, it does not drip)
          const tl = L * (0.10 + 0.10 * hs(sd, 8)); PX[0] = x; PY[0] = y - tl; PX[1] = x; PY[1] = y - tl * 0.45; PX[2] = x; PY[2] = y;
          LW[0] = w * 0.006; LW[1] = w * 0.012; LW[2] = w * 0.016; LL[0] = 0; LL[1] = a * 0.45; LL[2] = a * 1.1;
          ribbon(0, 3, cc, true);
          point(0, x, y, w * (0.020 + 0.020 * hs(sd, 7)), cc, a * 0.9, i % 6 === 0 ? 1 : 0);
        }
      }
      // ---- round his neck: a wisp from one side to the other, under his chin
      if (HP.length) {
        const k = zap * 0.85, M = 30, x0 = fc.x - 0.30 * w, x1 = fc.x + 0.30 * w, y0 = chin - 0.10 * w, nNeck = QUAL >= 0.6 ? 2 : QUAL > 0 ? 1 : 0;
        for (let j = 0; j < nNeck; j++) {
          for (let i = 0; i < M; i++) { const u = i / (M - 1), sg = Math.sin(Math.PI * u), x = x0 + (x1 - x0) * u, y = y0 - sg * 0.16 * w + vn(u * 6 + t * 1.3 + j * 4, 41 + j) * 0.05 * w; PX[i] = x; PY[i] = Math.min(y, chin - 0.04 * w); LW[i] = w * 0.028; LL[i] = k * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.cos(u * 9 - t * 3 + j * 2), 3)) * (0.4 + 0.6 * sg); }
          ribbon(0, M, j ? cb : cw, true);
        }
      }
      nPool = WH.length + RY[0].length * HP.length;
      return [cx, cy, tog];
    }

    function frame(F) {
      ask(); cur.hotL = clamp(0.3 * ((F.au && F.au.high) || 0) + 0.7 * ((F.au && F.au.kick) || 0) + ((F.c && F.c.heat) || 0), 0, 1);
      const link = root.VTCableLink || null, live = link && Number.isFinite(link.t) && Math.abs(link.t - F.t) < 0.5;
      F.link = live ? link : null;
      o = qs.step(F); tNow = F.t; dtNow = F.dt || 1 / 30;
      if (live) for (const e of o.events) if (e === 'drain') link.inbox.push('drain');
      const hyp = live ? Math.max(0, (link.hype === undefined ? -1 : link.hype) + 1) : 0, gold = live ? link.gold || 0 : 0;
      const look = live && link.look ? link.look : DEF, cb = look.b, ca = [look.a[0] + (cb[0] - look.a[0]) * 0.8 * gold, look.a[1] + (cb[1] - look.a[1]) * 0.8 * gold, look.a[2] + (cb[2] - look.a[2]) * 0.8 * gold], cw = [1.5, 1.4, 1.6];
      const on = live ? clamp(link.on, 0, 1) * (0.15 + 0.85 * clamp(link.charge === undefined ? 1 : link.charge, 0, 1)) : clamp(F.k * 3, 0, 1);
      palette.rim = ca; palette.glow = cb;
      nv[0] = nv[1] = np[0] = np[1] = 0; orbs.length = 0;
      const K = o.k * on; cur.K = K; cur.ca = ca; cur.cb = cb;
      if (!(K > 0.004)) { palette.fill = [0, 0, 0]; lay = null; cur.en = 0; return palette; }
      const t = F.t, dt = F.dt || 1 / 30, au = F.au, w = qs.state.face.w, ax = o.a[0], ay = o.a[1], bx = o.b[0], by = o.b[1], mx = (ax + bx) / 2, my = (ay + by) / 2;
      let dx = bx - ax, dy = by - ay; const len = Math.hypot(dx, dy) || 1e-6; dx /= len; dy /= len; const nx = -dy, ny = dx;
      // (without hands it is a small calm knot at the chest, not a fire)
      const SZ = (0.50 + 0.50 * o.held) * (1 + 0.10 * hyp), fl = o.flow * (1 + 0.12 * hyp), sc = o.scatter, th = o.thick * SZ, ball = o.ball * SZ, coil = o.coil;
      const bright = K * (0.62 + 0.36 * au.level + 0.55 * o.pulse) * (1 - 0.45 * sc) * (1 + 0.06 * hyp);
      // the river runs through his FINGERS, not under his palms: with two hands up its ends sit between palm and middle finger
      const ea = [o.a[0], o.a[1]], eb = [o.b[0], o.b[1]];
      if (F.hands.length >= 2) { const hs = F.hands.slice(0, 2).sort((p, q) => p.x - q.x); for (const [e, h] of [[ea, hs[0]], [eb, hs[1]]]) if (h.pts) { e[0] += (h.pts[20] - h.x) * 0.50 * o.held; e[1] += (h.pts[21] - h.y) * 0.50 * o.held; } }
      lay = sp ? sp.step({ k: 1, a: ea, b: eb, coil, pulse: o.pulse, orb: o.orb, scatter: sc, held: o.held, ball, thick: th, flow: fl, events: o.events }, { t, dt, au, w, hands: F.hands }) : null;
      cur.bright = bright; cur.held = o.held; cur.mx = mx; cur.my = my; cur.hot = clamp(0.3 * au.high + 0.7 * o.pulse, 0, 1);
      cur.en = clamp(K * (0.6 + 0.8 * o.pulse + 0.5 * au.bass), 0, 1.6);
      palette.fill = [mx, my, cur.en];
      const sheets = AS.sheets;
      // ---- the spirit energy (its own: the shared stream's river and its rings are not drawn in this look), the star at its heart
      const KN = spirit(F, K, ca, cb, cw, t, au, w, hyp);
      if (KN[2] > 0.01) point(1, KN[0], KN[1], w * (0.30 + 0.20 * o.pulse), [1.6, 1.3, 1.8], bright * KN[2] * (0.6 + 0.7 * o.pulse) * (1 - coil * 0.4), 1);
      if (o.orb > 0.02) {
        // the orb a fist charges: the ball of lightning, white-hot, a white heart, crackling arcs round it, a wide bloom
        const ff = faceFit(mx, my, w * (0.10 + 0.20 * o.orb), w), r = ff[0], kO = K * ff[1];
        point(0, mx, my, r * 3.4, [0.55, 0.52, 1.85], 0.75 * o.orb * kO, 4);
        orbs.push({ x: mx, y: my, r: r * 1.45, k: 1.05 * o.orb * kO, layer: 0, f: t * 26, hot: 0.30 + 0.45 * o.orb, rot: t * 0.6 });
        crackle(CF, mx, my, r, 1.1 * o.orb * kO, [cb, cw, VIO], t, w * 0.036, 3);
      }
      // ---- a burst (a palm push, a drop, a big gift): the ball flashes out and bolts spray from it, up and out (never down)
      if (lay) for (const b of lay.bursts) {
        const age = clamp(b.age, 0, 1), ff = faceFit(b.x, b.y, b.r * (0.45 + 0.75 * age), w), k = K * b.k * Math.pow(1 - age, 1.4) * ff[1]; if (!(k > 0.004)) continue;
        const fc = qs.state.face, chin = fc.y - 0.80 * w;
        orbs.push({ x: b.x, y: b.y, r: ff[0], k: 1.7 * k, layer: 1, f: t * 34, hot: 0.55 * (1 - age), rot: b.x * 9 + age });
        point(1, b.x, b.y, ff[0] * 2.6, [0.55, 0.52, 1.85], 0.75 * k, 4);
        const sd = Math.floor(b.x * 997 + b.y * 131);
        const nB = Math.round(12 * (0.4 + 0.6 * QUAL));
        for (let q = 0; q < nB; q++) {
          let an = (q / 12) * TAU + hs(sd, q) * 0.5; if (Math.sin(an) < -0.35) an = Math.PI - an + (Math.sin(an) < 0 ? Math.PI : 0); if (Math.sin(an) < -0.35) an = -an;
          const r0 = b.r * 0.20, r1 = b.r * (0.55 + 0.65 * hs(sd, q + 40)) * (0.45 + 0.75 * age), x0 = b.x + Math.cos(an) * r0, y0 = b.y + Math.sin(an) * r0, x1 = b.x + Math.cos(an) * r1;
          let y1 = b.y + Math.sin(an) * r1; if (Math.abs(x0 - fc.x) < 0.75 * w && y0 > chin) continue; if (Math.abs(x1 - fc.x) < 0.75 * w && y1 > chin) y1 = chin;
          bolt(1, x0, y0, x1, y1, 20, w * 0.044, k * (0.9 + 0.6 * hs(sd, q + 7)), q % 3 ? cw : cb, sd + q * 17.3, t + q * 0.37, 1, (hs(sd, q + 9) - 0.5) * 0.4, false);
        }
      }
      // ---- the strand a pinch pulls out
      if (o.strand.k > 0.02) {
        const M4 = 36, sx = o.strand.x, sy = o.strand.y, ddx = sx - mx, ddy = sy - my, dl = Math.hypot(ddx, ddy) || 1e-6;
        for (let q = 0; q < 5; q++) {
          for (let i = 0; i < M4; i++) { const u = i / (M4 - 1), wv = th * (0.5 + 0.35 * q) * Math.sin(Math.PI * u) * Math.sin(u * (8 + 2 * q) - fl * (5 + q) + q); PX[i] = mx + ddx * u - ddy / dl * wv; PY[i] = my + ddy * u + ddx / dl * wv; }
          fill(M4, (i) => th * (q ? 0.10 : 0.55) * (1 - 0.6 * i / (M4 - 1)), (q ? 0.55 : 0.75) * o.strand.k * K); ribbon(1, M4, q === 0 ? ca : q % 2 ? cw : cb);
        }
        point(1, sx, sy, w * 0.20, cw, 1.2 * o.strand.k * K, 1);
      }
      // ---- the droplets and the sparks
      const D = QS.DROP;
      for (let i = 0; i < o.nDrops; i++) {
        const d = i * D, life = 1 - o.drops[d + 4] / o.drops[d + 5], a = K * Math.min(1, life * 3) * Math.min(1, o.drops[d + 4] * 12), kind = o.drops[d + 7], sz = o.drops[d + 6];
        if (kind === 2) point(1, o.drops[d], o.drops[d + 1], sz * 1.6, i % 3 ? cw : cb, a * 1.3, i % 5 ? 0 : 1);
        else point(1, o.drops[d], o.drops[d + 1], sz * (i % 4 ? 1.1 : 2.4), i % 3 === 0 ? ca : i % 3 === 1 ? cb : cw, a * (kind === 1 ? 1.5 : 1.0) * (i % 4 ? 0.9 : 1.2), i % 4 ? 0 : 1);
      }
      return palette;
    }

    // ---- one picture of a sheet on a shape
    function sheetUse(g, S, f, X, k, gain, o2) {
      const f0 = Math.floor(f) % S.frames, f1 = S.loop ? (f0 + 1) % S.frames : Math.min(S.frames - 1, f0 + 1), q = o2 || {};
      g.pSp.use().u('uS', X.sU).ui('uTex', 0).u('uGrid', [S.cols, S.rows]).u('uInset', S.inset).u('uF', [f0, f1, f - Math.floor(f)]).u('uColA', cur.ca).u('uColB', cur.cb).u('uGain', gain).u('uK', k)
        .u('uEnds', q.ends ? 1 : 0).u('uUR', q.ur || [0, 1]).u('uFlip', q.flip || 1).u('uCurve', q.curve || 1.25).u('uHot', q.hot || 0).uv('uWave', 4, waveU);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.tex);
    }
    function quad(g, x, y, r, rot) {
      const c = Math.cos(rot || 0) * r, s = Math.sin(rot || 0) * r, P = [[-1, -1], [1, -1], [-1, 1], [1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < 6; i++) { const px = P[i][0], py = P[i][1]; sv[i * 4] = x + px * c - py * s; sv[i * 4 + 1] = y + px * s + py * c; sv[i * 4 + 2] = px * 0.5 + 0.5; sv[i * 4 + 3] = py; }
      gl.bindBuffer(gl.ARRAY_BUFFER, g.sbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sv.subarray(0, 24)); gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    function drawSheets(layer, X) {
      if (!(cur.K > 0.004) || !orbs.length) return;
      const S = AS.sheets.sphere; if (!S) return;
      const g = init(); if (!g) return;
      let on = false;
      for (const b of orbs) {
        if (b.layer !== layer || !(b.k > 0.004)) continue;
        if (!on) { gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(g.svao); waveU.fill(0); on = true; }
        sheetUse(g, S, b.f % S.frames, X, b.k, b.gain || [1.35, 1.25, 1.55], { curve: b.curve || 1.1, hot: b.hot || 0 }); quad(g, b.x, b.y, b.r, b.rot || 0);
      }
    }
    function drawLayer(layer, X) {
      drawSheets(layer, X);
      if (!nv[layer] && !np[layer]) return;
      const g = init(); if (!g) return; gl.blendFunc(gl.ONE, gl.ONE);
      if (nv[layer]) { g.pRb.use().u('uS', X.sU).u('uTime', tNow); gl.bindVertexArray(g.rb.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.rb.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, rb[layer].subarray(0, nv[layer] * 8)); gl.drawArrays(gl.TRIANGLES, 0, nv[layer]); }
      if (np[layer]) { g.pPt.use().u('uS', X.sU); gl.bindVertexArray(g.pt.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.pt.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pt[layer].subarray(0, np[layer] * 8)); gl.drawArrays(gl.POINTS, 0, np[layer]); }
    }
    /** the modelled hands; until the model has come (or when it failed) its own drawn hand (round 6) stands in. false = neither
     *  can be drawn (its programs failed): the hands layer draws its stock hand */
    function drawHands(X, H) {
      const g = init(); if (!g) return false;
      const hd = AS.hand;
      if (hd && !hd.mesh) handMesh(g, hd);
      if (hd && hd.mesh) {
        for (const id of hd.tr.keys()) if (!H.some((h) => h.id === id)) hd.tr.delete(id);
        if (!H.length) return true;
        return handsDraw(X, H, g, hd);
      }
      return drawnHands(X, H, g);
    }
    /** the drawn stand-in: the hands layer's 21 points as a solid, round, glossy hand (FS_HD), as the layer drew it for this effect */
    function drawnHands(X, H, g) {
      const d = g.hd; if (!d) return false;
      if (!H.length) return true;
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      d.p.use().u('uS', X.sU).u('uTime', X.t === undefined ? tNow : X.t).u('uRim', palette.rim).u('uGlow', palette.glow).u('uFill', palette.fill).u('uHot', cur.hotL);
      gl.bindVertexArray(d.vao);
      for (const h of H) {
        if (!(h.k > 0.01) || !h.pts) continue;
        let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let j = 0; j < 21; j++) { x0 = Math.min(x0, h.pts[j * 2]); x1 = Math.max(x1, h.pts[j * 2]); y0 = Math.min(y0, h.pts[j * 2 + 1]); y1 = Math.max(y1, h.pts[j * 2 + 1]); }
        const m = h.L * 1.1, B = d.box; B[0] = x0 - m; B[1] = y0 - m; B[2] = x1 + m; B[3] = y1 + m;
        d.p.u('uBox', B).u('uL', h.L).u('uK', h.k); gl.uniform2fv(d.uPt, h.pts);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      gl.bindVertexArray(null);
      return true;
    }
    /** the hand model on the graphics card (once; null when it could not be made, and then the drawn hand stands in) */
    function handMesh(g, hd) {
      if (hd.mesh !== null && hd.mesh !== undefined) return;
      if (C.mesh !== undefined) { hd.mesh = C.mesh; return; }      // (made once per Mask)
      try {
        const m = SKIN.parse(hd.meta, hd.buf); g.pHm = G.program(VS_HM, FS_HM);
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        const fb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fb); gl.bufferData(gl.ARRAY_BUFFER, m.f32, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        const bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, m.u8, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 8, 0); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 8, 4);
        const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        hd.mesh = { vao, n: m.idx.length, uB: gl.getUniformLocation(g.pHm.p, 'uB') };
      } catch (e) { hd.mesh = false; WARN('its hand model', e); }
      C.mesh = hd.mesh;
    }
    function handsDraw(X, H, g, hd) {
      const CL = clawsFor(H, tNow);
      // the hands hide each other and themselves by their own depth (they are always in front of the Mask)
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      g.pHm.use().u('uS', X.sU).u('uZk', 0.45).u('uColA', cur.ca).u('uColB', cur.cb).u('uTime', tNow).u('uHot', cur.hot).u('uStream', [cur.mx, cur.my, cur.en]).uv('uOrb', 4, orbU);
      gl.bindVertexArray(hd.mesh.vao);
      for (const h of H) {
        if (!(h.k > 0.01) || !h.pts) continue;
        let tr = hd.tr.get(h.id); if (!tr) { tr = hd.skin.tracker(h.side >= 0 ? 1 : -1); hd.tr.set(h.id, tr); }
        const cl = CL.get(keyOf(h));
        tr.update(cl ? cl.pts : h.pts, cl ? cl.z : h.z, X.dt === undefined ? dtNow : X.dt);
        if (!tr.ok) continue;
        g.pHm.u('uSide', tr.side).u('uK', h.k).u('uL', tr.L); gl.uniformMatrix4fv(hd.mesh.uB, false, tr.mats);
        gl.drawElements(gl.TRIANGLES, hd.mesh.n, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      return true;
    }
    /** I5: everything it draws with, made NOW (when the look is picked: its programs, its buffers, its sheet, the hand model),
     *  not in the frame his hands first come up */
    function warm() { const g = init(); ask(); if (g && AS.hand && !AS.hand.mesh) handMesh(g, AS.hand); }
    warm();
    return {
      palette, frame, drawHands, warm,
      /** it is there without hands too (it floats in front of the chest) for as long as its cable look is on */
      always: () => { const l = root.VTCableLink; return !!(l && l.on > 0.01); },
      drawBehind: (X) => drawLayer(0, X), draw: (X) => drawLayer(1, X),
      stats: () => (o ? { k: o.k, held: o.held, coil: o.coil, orb: o.orb, drain: o.drain, scatter: o.scatter, drops: o.nDrops, strand: o.strand.k, verts: nv[0] + nv[1], points: np[0] + np[1], knot: nPool,
        baked: Object.keys(AS.sheets).filter((k) => AS.sheets[k]).length, hand: AS.hand ? (AS.hand.mesh ? 'model' : AS.hand.mesh === false ? 'drawn (its model failed)' : 'model (not drawn yet)') : 'drawn', gpu: gpu ? 'made' : gpu === false ? 'failed' : 'not yet', orbs: orbs.length, failed: AS.failed, bursts: lay ? lay.bursts.length : 0 } : null),
    };
  }
  if (root.VTMaskHands) root.VTMaskHands.register('ethereal-bind', make);
  /** made at the PICK (mask-ethereal.js hooks.warm): everything the stream draws with on this Mask's G, once (the page fetched
   *  its files when it loaded; a file that comes later still is made in the stream's own frame, as before) */
  function warm(G) {
    const c = gpuOf(G);
    if (!c.warm) { c.warm = true; preload(); make({ rnd: () => 0.5, A: {}, G }); }      // (an effect made only to make its parts; it is let go)
    return true;
  }
  root.VTEtherealBind = { warm, quality, DEFQ, SRC: { VS_RB, FS_RB, VS_PT, FS_PT, VS_SP, FS_SP, VS_HM, FS_HM, VS_HD, FS_HD } };      // (its shader texts: the tests make one fail on purpose)
})(typeof globalThis !== 'undefined' ? globalThis : self);
