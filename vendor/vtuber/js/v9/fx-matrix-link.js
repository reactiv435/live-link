// V9 MATRIX LINK, the hand effect: DATA between his hands (tile 3 of his cables sheet), and his hands as black gloss
// with small lights. Drawn by the hands layer (js/v9/mask-hands.js) as its effect 'matrix-link', in front of the Mask.
//   THE DATA BLOCKS are one Blender-rendered glass cube turning (tools/v9/blender_bake_matrix.py cube ->
//     mask/v9/cables-matrix-cube.webp; red = its glass, green = its edges, blue = white-hot, tinted here by the look).
//   THE CODE is the Blender-rendered block alphabet (cables-matrix-glyphs.png): the lines on the panels, the ring of
//     digits a fist fills, the ring a push throws out, the sparks.
//   THE LINK is a thin line of light from hand to hand with bits running both ways and a bright node in its middle.
//   WHERE everything goes is js/v9/matrix-data.js (numbers, tested in Node). WHAT the thing between his hands does
//     (apart / together / fist / push / the drop / hands down / no hands / the music) is the SHARED
//     js/v9/quantum-stream.js, the same one Quantum Flow uses, so the hands behave the same on both looks.
//   THE HANDS are the shared modelled hand (mask/v9/cables-hand.bin, skinned by js/v9/hand-skin.js), lit here as black
//     gloss by green light, with a lit band at the wrist and small lights on the knuckles and the back of the hand.
// Until the pictures and the model have come (or where there is no page: the tests) plain shapes stand in, and the hands
// layer draws its own hand.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const DEF = { a: [0.05, 1.55, 0.28], b: [0.08, 1.30, 0.92] };
  const VS = `#version 300 es
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aQ; uniform vec2 uS; out vec2 vU; out vec4 vC, vQ;
  void main() { gl_Position = vec4(aP.x * uS.x, aP.y, 0.0, 1.0); vU = aP.zw; vC = aC; vQ = aQ; }`;
  // one program for everything that is a picture on a quad; vQ.w says what it is
  const FS = `#version 300 es
  precision highp float; in vec2 vU; in vec4 vC, vQ; out vec4 o;
  uniform sampler2D uCube, uGlyph; uniform vec2 uCubeGrid, uCubeInset, uGlyphGrid; uniform vec3 uColA, uColB; uniform float uTime, uHasCube, uHasGlyph; uniform float uFlip;
  float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float mxSq(float x) { return x * x; }
  vec3 tile(float f, vec2 q) { float c = mod(f, uCubeGrid.x), r = floor(f / uCubeGrid.x + 1e-3); return texture(uCube, (vec2(c, r) + clamp(q, uCubeInset, 1.0 - uCubeInset)) / uCubeGrid).rgb; }
  void main() {
    int kind = int(vQ.w + 0.5); vec3 col; vec3 hot = vec3(0.90, 1.0, 0.93);
    if (kind == 0) {
      // a data block: the baked glass cube (two pictures of its turn, blended). vC.rgb = how much glass / edge / white-hot
      vec2 tq = vec2(vU.x, 1.0 - vU.y); vec3 s = mix(tile(vQ.x, tq), tile(vQ.y, tq), vQ.z);
      if (uHasCube < 0.5) { vec2 q = abs(vU - 0.5) * 2.0; float m = max(q.x, q.y); s = vec3(0.25 * step(m, 0.7), smoothstep(0.62, 0.70, m) * step(m, 0.78), 0.0); }
      s = pow(s, vec3(1.15));
      vec3 deep = mix(uColA, uColA * uColA / max(max(uColA.r, max(uColA.g, uColA.b)), 1e-3), 0.5);
      col = deep * (s.r * vC.r * 1.9) + mix(uColA, hot, 0.45) * (s.g * vC.g * 2.2) + hot * (s.b * vC.b * 2.4) + uColB * (s.r * s.r * vC.r * 0.9);
    } else if (kind == 1) {
      // a sign of the code
      float g = texture(uGlyph, (vec2(mod(vQ.x, uGlyphGrid.x), floor(vQ.x / uGlyphGrid.x + 1e-3)) + vec2(mix(vU.x, 1.0 - vU.x, uFlip), 1.0 - vU.y) * 0.92 + 0.04) / uGlyphGrid).r;
      if (uHasGlyph < 0.5) { vec2 q = abs(vU - 0.5) * 2.0; g = step(max(q.x, q.y * 0.8), 0.6); }
      col = vC.rgb * g;
    } else if (kind == 2) {
      // a panel: a thin frame with bright corners, a header line, a faint fill with scan lines   (vQ.x = width / height)
      vec2 q = vU, e = min(q, 1.0 - q) * vec2(vQ.x, 1.0); float d = min(e.x, e.y), px = 0.012;
      float line = exp(-mxSq(d / px)), corner = step(max(e.x, e.y), 0.16) * exp(-mxSq(d / (px * 1.8)));
      float head = exp(-mxSq((q.y - 0.90) / 0.008)) * step(0.06, q.x) * step(q.x, 0.94);
      float fill = (0.035 + 0.025 * sin(q.y * 150.0 + uTime * 3.0)) * step(0.0, d);
      col = vC.rgb * (line * 0.75 + corner * 1.6 + head * 0.6 + fill);
    } else if (kind == 3) {
      vec2 q = vU * 2.0 - 1.0; float r2 = dot(q, q); if (r2 > 1.0) discard;
      col = vC.rgb * (exp(-r2 * 4.0) * (1.0 - r2) * 0.6 + exp(-r2 * 30.0) * vQ.x);                                   // a glow (vQ.x = how hot its heart is)
    } else if (kind == 4) {
      // the link: a thin hot line, a soft one round it, bits that run along it  (vU.x = 0..1 along, vU.y = -1..1 across; vQ.x = how far it has run, vQ.y = how many cells long it is)
      float v = vU.y, u = vU.x * vQ.y - vQ.x, c = floor(u), f = fract(u);
      float bit = step(0.50, h1(vec2(c, 3.0))) * smoothstep(0.08, 0.2, f) * (1.0 - smoothstep(0.75, 0.9, f));
      float u2 = vU.x * vQ.y * 0.45 + vQ.x * 0.6, bit2 = step(0.6, h1(vec2(floor(u2), 9.0))) * step(0.15, fract(u2)) * step(fract(u2), 0.85);
      float ends = smoothstep(0.0, 0.06, vU.x) * (1.0 - smoothstep(0.94, 1.0, vU.x));
      col = vC.rgb * (exp(-v * v * 260.0) * (0.9 + 1.6 * bit) + exp(-v * v * 9.0) * (0.06 + 0.22 * bit + 0.16 * bit2) + exp(-mxSq((abs(v) - 0.45) / 0.05)) * 0.30 * bit2) * ends * (1.0 + vQ.z);
    } else {
      // a chip: a small square, its edge bright
      vec2 q = abs(vU - 0.5) * 2.0; float m = max(q.x, q.y);
      col = vC.rgb * (smoothstep(0.66, 0.78, m) * step(m, 0.92) + 0.22 * step(m, 0.66));
    }
    o = vec4(col * vC.a, 1.0);
  }`;
  // ---------------------------------------------------------------- the modelled hand (the shared mesh and skin; this look's light)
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
  uniform vec3 uColA, uColB, uData; uniform float uK, uL, uTime, uHot;
  float mxSq(float x) { return x * x; }
  void main() {
    vec3 N = normalize(vN); if (N.z < 0.0) N = normalize(vec3(N.xy, -N.z * 0.35));
    vec3 V = vec3(0.0, 0.0, 1.0), R = reflect(-V, N);
    float nv = clamp(N.z, 0.0, 1.0), ao = 0.35 + 0.65 * vAo;
    float top = smoothstep(0.50, 0.86, R.y) * smoothstep(-0.25, 0.45, R.z);
    float la = max(dot(R, normalize(vec3(-0.84, 0.18, 0.40))), 0.0), lb = max(dot(R, normalize(vec3(0.84, 0.22, 0.40))), 0.0);
    // the data in front of the palm lights what faces it
    vec3 toS = vec3(uData.xy - vP.xy, max(0.30 * uL, 1e-3)); float ds = length(toS.xy) / max(uL, 1e-4); vec3 Ls = normalize(toS);
    float hs = max(dot(N, normalize(Ls + V)), 0.0), dif = max(dot(N, Ls), 0.0), att = 1.0 / (1.0 + 0.22 * ds * ds), en = uData.z;
    vec3 c = vec3(0.0006, 0.0012, 0.0008);
    c += vec3(0.78, 1.0, 0.86) * top * 0.020;
    c += uColA * (pow(la, 40.0) * 0.16) + uColB * (pow(lb, 40.0) * 0.14);
    c += vec3(0.92, 1.0, 0.95) * (pow(la, 70.0) + pow(lb, 70.0) + pow(max(dot(R, normalize(vec3(0.10, 0.62, 0.78))), 0.0), 90.0)) * 1.0;
    c += mix(uColA, vec3(1.0), 0.20) * (pow(hs, 50.0) * 0.9 + 0.010 * dif) * att * en * (0.6 + 0.6 * uHot);
    c += mix(uColA, uColB, smoothstep(-0.35, 0.35, N.x)) * pow(1.0 - nv, 4.6) * (0.60 + 0.85 * en * att);          // a thin bright rim: the hand is a silhouette
    c *= ao;
    // its lights (rest space: x toward the thumb, y toward the fingertips, +z out of the palm): a band at the wrist, a
    // thinner one below it, a diamond on the back of the hand, a dot on each knuckle
    float beat = 0.65 + 0.35 * sin(uTime * 2.2) + 0.9 * uHot;
    float band = exp(-mxSq((vR.y + 0.17) / 0.022)) + 0.55 * exp(-mxSq((vR.y + 0.36) / 0.012));
    float back = step(vR.z, 0.02), dm = abs(vR.x - 0.02) * 1.5 + abs(vR.y - 0.52), dia = back * exp(-mxSq(max(dm - 0.10, 0.0) / 0.012)) * (0.55 + 0.45 * step(dm, 0.10));
    float kn = 0.0; vec2 kp[4] = vec2[4](vec2(0.28, 0.90), vec2(0.03, 0.97), vec2(-0.21, 0.91), vec2(-0.42, 0.78));
    for (int i = 0; i < 4; i++) { vec2 d = vR.xy - kp[i]; kn += exp(-dot(d, d) / 0.0011); }
    c += uColB * (band * 1.10 + dia * 0.95 + back * kn * 1.3) * beat * (0.45 + 0.55 * nv);
    float arm = smoothstep(-0.58, -0.04, vR.y);
    o = vec4(c * (arm * uK), arm * uK);
  }`;

  // ---------------------------------------------------------------- its graphics objects: once per Mask (per G), whatever
  // the hands layer does with its instances; each made in a try: one that will not compile is tried once, warned once,
  // and from then on that part is left out (false): the quads are not drawn, the drawn hand stands in for the model
  const GPU = new WeakMap(), WARNED = {}, MAXQ = 1100, FL = 12;
  function trouble(part, e) {
    const m = String(e && e.message ? e.message : e).slice(0, 300), ML = root.VTMatrixLink; if (ML) ML.files.failed = m;
    if (!WARNED[part]) { WARNED[part] = true; if (typeof console !== 'undefined' && console.warn) console.warn('Matrix Link hand effect: its ' + part + ' failed, it is left out (' + m + ')'); }
  }
  function gpuOf(G) {
    let g = GPU.get(G); if (g === undefined) { g = { quads: null, hand: null }; GPU.set(G, g); }
    if (g.quads === null) {
      try {
        const gl = G.gl, p = G.program(VS, FS), vao = gl.createVertexArray(), b = gl.createBuffer();
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, MAXQ * 6 * FL * 4, gl.DYNAMIC_DRAW);
        for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FL * 4, i * 16); }
        gl.bindVertexArray(null);
        g.quads = { p, vao, b };
      } catch (e) { g.quads = false; trouble('program', e); }
    }
    return g;
  }
  /** the modelled hand's program and mesh (the shared hand file, mask/v9/cables-hand.bin). false = failed; null = its file has not come */
  function handOf(G) {
    const g = gpuOf(G), ML = root.VTMatrixLink, SKIN = root.VTHandSkin;
    if (g.hand !== null || !ML || !ML.files.hand || !SKIN) return g.hand;
    try {
      const gl = G.gl, hf = ML.files.hand, m = SKIN.parse(hf.meta, hf.buf), p = G.program(VS_HM, FS_HM);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const fb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fb); gl.bufferData(gl.ARRAY_BUFFER, m.f32, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      const bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, m.u8, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 8, 0); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 8, 4);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      g.hand = { p, vao, n: m.idx.length, uB: gl.getUniformLocation(p.p, 'uB') };
    } catch (e) { g.hand = false; trouble('hand model', e); }
    return g.hand;
  }
  /** made at the pick (matrix-link.js's warm calls it), so the first frames make nothing: its programs, its mesh, its pictures */
  function warm(G) { gpuOf(G); handOf(G); const ML = root.VTMatrixLink; if (ML) { ML.texture(G, 'cube'); ML.texture(G, 'glyphs'); } return true; }

  function make({ rnd, G }) {
    const gl = G.gl, QS = root.VTQuantumStream, MD = root.VTMatrixData, SKIN = root.VTHandSkin, ML = root.VTMatrixLink || null;
    if (!QS || !MD) throw new Error('fx-matrix-link: js/v9/quantum-stream.js and js/v9/matrix-data.js must be loaded first');
    const qs = QS.create(), md = MD.create();
    const MAXQ = 1100, FL = 12, buf = [new Float32Array(MAXQ * 6 * FL), new Float32Array(MAXQ * 6 * FL)], nq = [0, 0];
    const palette = { rim: DEF.a.slice(), glow: DEF.b.slice(), fill: [0, 0, 0] };
    const cur = { ca: DEF.a, cb: DEF.b, K: 0, mx: 0, my: 0, en: 0, hot: 0 };
    let o = null, L = null, tNow = 0, dtNow = 1 / 30, hand = null;
    const PH = []; for (let i = 0; i < 64; i++) PH.push(rnd());
    const hsh = (a, b, c) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };

    function init() { const g = gpuOf(G); return g.quads || null; }      // (null: its program failed; nothing of the quads is drawn)
    /** a picture on a quad: middle, half width / height, turn; what it is (kind) and its three numbers */
    function quad(layer, x, y, hw, hh, rot, kind, c, a, p0, p1, p2) {
      if (nq[layer] >= MAXQ || !(a > 0.003) || !Number.isFinite(x + y + hw + hh)) return;
      const B = buf[layer], cs = Math.cos(rot || 0), sn = Math.sin(rot || 0); let q = nq[layer]++ * 6 * FL;
      for (let i = 0; i < 6; i++) {
        const ux = i === 0 || i === 2 || i === 5 ? 0 : 1, uy = i === 0 || i === 1 || i === 3 ? 0 : 1, px = (ux * 2 - 1) * hw, py = (uy * 2 - 1) * hh;
        B[q] = x + px * cs - py * sn; B[q + 1] = y + px * sn + py * cs; B[q + 2] = ux; B[q + 3] = uy; B[q + 4] = c[0]; B[q + 5] = c[1]; B[q + 6] = c[2]; B[q + 7] = a; B[q + 8] = p0 || 0; B[q + 9] = p1 || 0; B[q + 10] = p2 || 0; B[q + 11] = kind; q += FL;
      }
    }
    /** a line of light from a to b (the link program: along 0..1, across -1..1) */
    function line(layer, ax, ay, bx, by, half, c, a, run, cells, extra) {
      if (nq[layer] >= MAXQ || !(a > 0.003)) return;
      let dx = bx - ax, dy = by - ay; const l = Math.hypot(dx, dy); if (!(l > 1e-5)) return; dx /= l; dy /= l;
      const nx = -dy * half, ny = dx * half, B = buf[layer]; let q = nq[layer]++ * 6 * FL;
      const V = [[ax + nx, ay + ny, 0, 1], [ax - nx, ay - ny, 0, -1], [bx + nx, by + ny, 1, 1], [ax - nx, ay - ny, 0, -1], [bx - nx, by - ny, 1, -1], [bx + nx, by + ny, 1, 1]];
      for (const v of V) { B[q] = v[0]; B[q + 1] = v[1]; B[q + 2] = v[2]; B[q + 3] = v[3]; B[q + 4] = c[0]; B[q + 5] = c[1]; B[q + 6] = c[2]; B[q + 7] = a; B[q + 8] = run; B[q + 9] = cells; B[q + 10] = extra || 0; B[q + 11] = 4; q += FL; }
    }
    const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

    function frame(F) {
      if (ML) ML.preload();
      const link = root.VTCableLink || null, live = link && Number.isFinite(link.t) && Math.abs(link.t - F.t) < 0.5;
      F.link = live ? link : null;
      o = qs.step(F); tNow = F.t; dtNow = F.dt || 1 / 30;
      if (live) for (const e of o.events) if (e === 'drain') link.inbox.push('drain');
      const hyp = live ? Math.max(0, (link.hype === undefined ? -1 : link.hype) + 1) : 0, gold = live ? link.gold || 0 : 0;
      const look = live && link.look ? link.look : DEF, cb = look.b, ca = mixc(look.a, [1.75, 0.95, 0.10], 0.8 * gold), WHITE = [0.90, 1.0, 0.93];
      const on = live ? clamp(link.on, 0, 1) * (0.15 + 0.85 * clamp(link.charge === undefined ? 1 : link.charge, 0, 1)) : clamp(F.k * 3, 0, 1);
      palette.rim = ca; palette.glow = cb; nq[0] = nq[1] = 0;
      const K = o.k * on; cur.K = K; cur.ca = ca; cur.cb = cb;
      if (!(K > 0.004)) { palette.fill = [0, 0, 0]; L = null; cur.en = 0; return palette; }
      const t = F.t, dt = F.dt || 1 / 30, au = F.au, w = qs.state.face.w;
      // the link runs through his FINGERS, not under his palms (as the stream does on the other look)
      const ea = [o.a[0], o.a[1]], eb = [o.b[0], o.b[1]];
      if (F.hands.length >= 2) { const hs = F.hands.slice(0, 2).sort((p, q) => p.x - q.x); for (const [e, h] of [[ea, hs[0]], [eb, hs[1]]]) if (h.pts) { e[0] += (h.pts[20] - h.x) * 0.45 * o.held; e[1] += (h.pts[21] - h.y) * 0.45 * o.held; } }
      L = md.step(o, { t, dt, w, a: ea, b: eb, bass: au.bass, level: au.level });
      const mx = L.mid[0], my = L.mid[1], bright = K * (0.72 + 0.30 * au.level + 0.45 * o.pulse) * (1 + 0.06 * hyp);
      cur.mx = mx; cur.my = my; cur.hot = clamp(0.3 * au.high + 0.7 * o.pulse, 0, 1); cur.en = clamp(K * (0.6 + 0.8 * o.pulse + 0.5 * au.bass), 0, 1.6);
      palette.fill = [mx, my, cur.en];
      // ---- the light the blocks throw (a soft glow at each cluster)
      const glowAt = (x, y, r, k) => quad(0, x, y, r, r, 0, 3, ca, 0.16 * bright * k, 0.0);
      glowAt(ea[0] + (mx - ea[0]) * (0.18 + 0.82 * L.core), ea[1] + (my - ea[1]) * (0.18 + 0.82 * L.core), w * (0.95 + 0.4 * o.pulse) * (0.6 + 0.4 * o.held), 1);
      glowAt(eb[0] + (mx - eb[0]) * (0.18 + 0.82 * L.core), eb[1] + (my - eb[1]) * (0.18 + 0.82 * L.core), w * (0.95 + 0.4 * o.pulse) * (0.6 + 0.4 * o.held), 1);
      // ---- the link, two fainter lines beside it, the node
      const lk = L.link;
      if (lk.k > 0.01) {
        const len = Math.hypot(lk.bx - lk.ax, lk.by - lk.ay), cells = Math.max(6, len / w * 16), nx = -(lk.by - lk.ay) / (len || 1), ny = (lk.bx - lk.ax) / (len || 1);
        line(0, lk.ax, lk.ay, lk.bx, lk.by, lk.half * 2.6, mixc(ca, WHITE, 0.45), bright * lk.k * 1.15, o.flow * 7, cells, 0.9 * o.pulse);
        for (const [off, kk, sp] of [[0.115, 0.42, -4.6], [-0.095, 0.34, 5.9], [0.215, 0.20, 3.1]]) line(0, lk.ax + nx * w * off, lk.ay + ny * w * off, lk.bx + nx * w * off, lk.by + ny * w * off, lk.half * 1.5, off > 0.2 ? cb : ca, bright * lk.k * kk, o.flow * sp + off * 40, cells * 0.7, 0);
        quad(0, L.node.x, L.node.y, L.node.r, L.node.r, 0, 3, WHITE, bright * L.node.k * 1.1, 1.6);
        quad(0, L.node.x, L.node.y, L.node.r * 3.4, L.node.r * 0.16, 0, 3, WHITE, bright * L.node.k * 0.9, 1.0);      // (a streak along the link)
      }
      // ---- the panels of code (teal-white), their lines typed out and wiped
      const pc = mixc(cb, WHITE, 0.45), flip = !!root.VTMaskPage?.flipped?.();      // (Mirror: the lines start on the reader's left, the signs are turned in the shader)
      L.panels.forEach((P, pi) => {
        const a = bright * P.k; if (!(a > 0.01)) return;
        quad(0, P.x, P.y, P.w, P.h, P.tilt, 2, pc, a * 0.95, P.w / P.h);
        const gw = (P.w * 2) / (P.cols + 1.3), gh = Math.min(gw * 1.5, (P.h * 1.72) / (P.rows + 0.25)), cs = Math.cos(P.tilt), sn = Math.sin(P.tilt);
        for (let r = 0; r < P.rows; r++) {
          const shown = Math.floor((((o.flow * 2.4 + r * 1.7 + pi * 3.1) % (P.cols + 5)) + P.cols + 5) % (P.cols + 5)), epoch = Math.floor((o.flow * 2.4 + r * 1.7 + pi * 3.1) / (P.cols + 5));
          for (let c = 0; c < P.cols && c <= shown; c++) {
            const lx = (flip ? -1 : 1) * (-P.w + gw * (c + 1.15)), ly = P.rows === 1 ? -P.h * 0.10 : P.h * 0.74 - gh * (r + 0.6), h = hsh(pi * 7 + r, c, epoch);
            const gi = c === 0 && P.rows > 1 ? 10 + ((r + epoch) % 2) : Math.floor(h * 48), cursor = c === shown ? 1 : 0;
            quad(0, P.x + lx * cs - ly * sn, P.y + lx * sn + ly * cs, gw * 0.46, gh * 0.46, P.tilt, 1, cursor ? WHITE : pc, a * (cursor ? 1.5 : 0.62 + 0.3 * h), gi);
          }
        }
      });
      // ---- the data blocks
      const C = L.cubes, CN = MD.CUBE, frames = ML && ML.files.meta && ML.files.meta.cube ? ML.files.meta.cube.frames : 36;
      for (let i = 0; i < L.n; i++) {
        const q = i * CN, f = C[q + 3] * frames, f0 = Math.floor(f) % frames, f1 = (f0 + 1) % frames, heat = C[q + 6];
        quad(C[q + 7] > 0.5 ? 1 : 0, C[q], C[q + 1], C[q + 2] * 1.45, C[q + 2] * 1.45, C[q + 4], 0, [1.0, 1.0 + 0.6 * heat, 0.55 + 1.4 * heat], bright * C[q + 5], f0, f1, f - Math.floor(f));
      }
      // ---- the block a fist charges: one bright block, a ring of digits that fills
      const ob = L.orb;
      if (ob.k > 0.02) {
        const f = (o.flow * 9) % frames, f0 = Math.floor(f), M = 26, rr = ob.r * 1.75;
        quad(1, ob.x, ob.y, ob.r * 1.45, ob.r * 1.45, 0.2 * Math.sin(t * 2), 0, [1.2, 1.8, 2.6 * ob.k], K * ob.k * 1.5, f0, (f0 + 1) % frames, f - f0);
        quad(0, ob.x, ob.y, ob.r * 3.0, ob.r * 3.0, 0, 3, ca, K * ob.k * 0.5, 0.6);
        for (let i = 0; i < M; i++) { if (i / M > ob.fill) break; const an = Math.PI / 2 - i / M * TAU; quad(1, ob.x + Math.cos(an) * rr, ob.y + Math.sin(an) * rr, w * 0.036, w * 0.054, an - Math.PI / 2, 1, i + 1 > ob.fill * M - 1 ? WHITE : cb, K * ob.k * 1.3, (i + Math.floor(o.flow * 5)) % 10); }
      }
      // ---- the strand a pinch pulls out: a line to his fingertips, a block on its end
      if (o.strand.k > 0.02) {
        line(1, mx, my, o.strand.x, o.strand.y, w * 0.05, mixc(ca, WHITE, 0.5), K * o.strand.k, o.flow * 9, 14, 0.5);
        quad(1, o.strand.x, o.strand.y, w * 0.13 * o.strand.k, w * 0.13 * o.strand.k, t * 0.8, 0, [1, 1.6, 1.4], K * o.strand.k * 1.3, Math.floor(o.flow * 6) % frames, (Math.floor(o.flow * 6) + 1) % frames, (o.flow * 6) % 1);
      }
      // ---- a push / a drop: a ring of signs flies out
      for (const b of L.bursts) {
        const M = 34, fade = (1 - b.age) * (1 - b.age);
        for (let i = 0; i < M; i++) { const an = i / M * TAU + PH[i] * 0.15, r = b.r * (0.9 + 0.2 * PH[i + 20]); quad(1, b.x + Math.cos(an) * r, b.y + Math.sin(an) * r * 0.9, w * 0.045, w * 0.068, 0, 1, i % 3 ? ca : WHITE, K * fade * 1.5, Math.floor(PH[i] * 48 + b.age * 12) % 48); }
        quad(0, b.x, b.y, b.r * 1.2, b.r * 1.2, 0, 3, ca, K * fade * 0.35, 0.2);
      }
      // ---- hands down: the code runs up into his head (the cables take it)
      if (o.drain > 0.04) {
        const f = qs.state.face, M = 18;
        for (let i = 0; i < M; i++) { const u = (((i / M + t * 0.9) % 1) + 1) % 1, sway = Math.sin(u * 7 + i) * w * 0.10 * (1 - u); quad(1, mx + (f.x - mx) * u + sway, my + (f.y - 0.25 * w - my) * u, w * 0.036, w * 0.054, 0, 1, u > 0.7 ? WHITE : ca, on * o.drain * Math.sin(Math.PI * u) * 1.2, Math.floor(PH[i] * 48 + t * 5) % 48); }
      }
      // ---- what flies off it (the shared droplets): chips, small blocks, digits
      const D = QS.DROP, nd = Math.min(o.nDrops, 300);
      for (let i = 0; i < nd; i++) {
        const d = i * D, life = 1 - o.drops[d + 4] / o.drops[d + 5], a = K * Math.min(1, life * 3) * Math.min(1, o.drops[d + 4] * 12), kind = o.drops[d + 7], sz = o.drops[d + 6];
        if (kind === 2) quad(1, o.drops[d], o.drops[d + 1], sz * 1.5, sz * 2.25, 0, 1, i % 3 ? ca : WHITE, a * 1.3, i % 2);
        else if (kind === 1) quad(1, o.drops[d], o.drops[d + 1], sz * 2.6, sz * 2.6, o.drops[d + 4] * 3, 0, [1, 1.5, 1.2], a * 1.4, (i * 5 + Math.floor(o.drops[d + 4] * 30)) % frames, (i * 5 + Math.floor(o.drops[d + 4] * 30) + 1) % frames, (o.drops[d + 4] * 30) % 1);
        else quad(1, o.drops[d], o.drops[d + 1], sz * 1.3, sz * 1.3, PH[i % 64] * 3 + o.drops[d + 4], 5, i % 4 === 0 ? cb : ca, a * 0.85);
      }
      return palette;
    }

    function drawLayer(layer, X) {
      if (!nq[layer]) return;
      const g = init(); if (!g) return;
      const cube = ML ? ML.texture(G, 'cube') : null, glyph = ML ? ML.texture(G, 'glyphs') : null, cm = ML && ML.files.meta && ML.files.meta.cube ? ML.files.meta.cube : { cols: 6, rows: 6, w: 256, h: 256 };
      gl.blendFunc(gl.ONE, gl.ONE);
      g.p.use().u('uS', X.sU).ui('uCube', 0).ui('uGlyph', 1).u('uCubeGrid', [cm.cols, cm.rows]).u('uCubeInset', [1.5 / cm.w, 1.5 / cm.h]).u('uGlyphGrid', ML ? ML.grid() : [8, 6]).u('uColA', cur.ca).u('uColB', cur.cb).u('uTime', tNow).u('uHasCube', cube ? 1 : 0).u('uHasGlyph', glyph ? 1 : 0).u('uFlip', root.VTMaskPage?.flipped?.() ? 1 : 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, glyph); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cube);
      gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf[layer].subarray(0, nq[layer] * 6 * FL)); gl.drawArrays(gl.TRIANGLES, 0, nq[layer] * 6);
      gl.bindVertexArray(null);
    }
    /** the modelled hands. false = the model has not come (the hands layer draws its own hand) */
    function drawHands(X, Hs) {
      if (!hand && ML && ML.files.hand && SKIN) { try { hand = { meta: ML.files.hand.meta, buf: ML.files.hand.buf, skin: SKIN.create(ML.files.hand.meta), mesh: null, tr: new Map() }; } catch (e) { ML.files.failed = String(e && e.message ? e.message : e); ML.files.hand = null; } }
      const hd = hand; if (!hd) return false;
      const hm = handOf(G); if (!hm) return false;      // (its model failed, or its file has not come: the hands layer draws its own hand)
      for (const id of hd.tr.keys()) if (!Hs.some((h) => h.id === id)) hd.tr.delete(id);
      if (!Hs.length) return true;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      hm.p.use().u('uS', X.sU).u('uZk', 0.45).u('uColA', cur.ca).u('uColB', cur.cb).u('uTime', tNow).u('uHot', cur.hot);
      gl.bindVertexArray(hm.vao);
      for (const h of Hs) {
        if (!(h.k > 0.01) || !h.pts) continue;
        let tr = hd.tr.get(h.id); if (!tr) { tr = hd.skin.tracker(h.side >= 0 ? 1 : -1); hd.tr.set(h.id, tr); }
        tr.update(h.pts, h.z, X.dt === undefined ? dtNow : X.dt);
        if (!tr.ok) continue;
        // (each hand is lit by the data nearest to it: its own palm's cluster, or the core when the hands are together)
        const cx = L ? h.x + (cur.mx - h.x) * (0.35 + 0.65 * L.core) : cur.mx, cy = L ? h.y + (cur.my - h.y) * (0.35 + 0.65 * L.core) : cur.my;
        hm.p.u('uSide', tr.side).u('uK', h.k).u('uL', tr.L).u('uData', [cx, cy, cur.en]); gl.uniformMatrix4fv(hm.uB, false, tr.mats);
        gl.drawElements(gl.TRIANGLES, hm.n, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      return true;
    }
    return {
      palette, frame, drawHands,
      /** it is there without hands too (a small core at the chest) for as long as its cable look is on */
      always: () => { const l = root.VTCableLink; return !!(l && l.on > 0.01); },
      drawBehind: (X) => drawLayer(0, X), draw: (X) => drawLayer(1, X),
      stats: () => (o ? { k: o.k, held: o.held, coil: o.coil, orb: o.orb, drain: o.drain, scatter: o.scatter, drops: o.nDrops, strand: o.strand.k, quads: nq[0] + nq[1], core: L ? L.core : 0, link: L ? L.link.k : 0, spread: L ? L.spread : 0, bursts: L ? L.bursts.length : 0,
        baked: ML ? ['cube', 'glyphs'].filter((k) => ML.files[k]).length : 0, hand: hand ? (GPU.get(G) && GPU.get(G).hand ? 'model' : GPU.get(G) && GPU.get(G).hand === false ? 'drawn (its model failed)' : 'model (not drawn yet)') : 'drawn', failed: ML ? ML.files.failed : '' } : null),
    };
  }
  if (root.VTMaskHands) root.VTMaskHands.register('matrix-link', make);
  root.VTMatrixFx = { warm, VS, FS, VS_HM, FS_HM };      // (matrix-link.js warms it at the pick; the shader texts for the failure tests)
})(typeof globalThis !== 'undefined' ? globalThis : self);
