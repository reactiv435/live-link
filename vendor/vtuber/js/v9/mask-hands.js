// V9 HANDS: the hand-effects layer of the Mask. His hands (as glowing silhouettes) and a live visual between them, drawn
// into the Mask's own HDR scene IN FRONT of the face, so it blooms with it. Loaded after mask-looks.js; when it is not
// loaded, or the layer is off, the Mask makes exactly the graphics calls it made before (tests/v9-hands.test.js).
//
//   const hx = VTMaskHands.create(G);            // G = mask-gl.js
//   hx.setOn(true | false);  hx.setEffect('particle-play');
//   hx.input(hands, { aspect, face }, t);        // the hand model's hands, at the tracker's rate (js/v9/hand-gestures.js reads them)
//   hx.face(lm);                                 // his face in the camera picture (so a hand in front of his face is in front of the Mask's)
//   const o = hx.pre(t, dt, { audio, kicks, hits });   // each drawn frame: o = null (nothing to draw) | { render(X), room }
//   hx.state();                                  // for OTHER modules (gift missiles a hand can swat ...): hands with place, speed, pose; the events
//
// THE FRAMEWORK IS EFFECT-AGNOSTIC. An effect is registered by name and gets, each frame, one object F:
//   F.t, F.dt, F.A (frame half-width; the frame is x -A..A, y -1..1, y up), F.k (how much of it shows)
//   F.c      the thing between his hands: { x, y, r (frame units), mode, charge, heat, grab, flying, vx, vy, magnet, dir, beam, blast }
//   F.hands  [{ side, k, x, y, size, pose, facing, vx, vy, pts: Float32Array(42) frame units, z: Float32Array(21) depths, tip, dir }]
//   F.face   the Mask's own face in the frame: { x, y, w }
//   F.au     { level, bass, high, kick (0..1, decays), kickNow, hit, hitNow }
//   F.ev     what happened since the last frame: [{ type: 'blast' | 'magnet' | 'reverse' | 'grab' | 'throw' | 'catch' | ... }]
//   F.point(x, y, size, r, g, b, a, kind)       kind 0 = soft dot, 1 = star flare, 2 = wide glow
//   F.ribbon(n, at, width, colour)               a glowing line through n points: at(i, out2), width(i), colour(i, out4)
//   F.spark(x, y, vx, vy, life, size, r, g, b, kind, drag, lift)    a short-lived free particle the framework moves and draws
// and gives back { palette: { rim, glow, fill }, frame(F) }. The framework draws the hands and owns the buffers.
// An effect may also give: always() (true = it is there without hands too), handFS (its own hand: a fragment program
// with FS_HD's inputs), drawHands(X, hands) (it draws the hands itself: a modelled hand), drawBehind(X) / draw(X) (its own
// drawing behind / in front of the hands).
// An effect that draws on the graphics card itself (js/v9/fx-galaxy.js) may also give:
//   drawAfterHands(gl, sU, F)    (V9 INTEGRATION: was `draw`, which the cables' effects use as above) called after the hands and before the ribbons and points, in the Mask's scene, blending on.
//                      sU = [1 / A, half the frame's height in pixels]. It leaves blending on and the scene bound.
//   alive(galaxy)      true = it shows with no hand up (the galaxy floats where he left it)
//   stats()            its own numbers (stats().fx)
// and its palette may carry, for the hands: style [edge line, flame, drawn bones, inner glow] (each 1 = as drawn for
// Particle Play) and light [x, y, reach, strength] + lightC (a light in the frame that falls on the hands).
// For such an effect F also has: F.galaxy (pre()'s env.galaxy, from the host: { state, ctl, music, palette, extras }),
// F.snap (the gesture reader's step with this frame's events), F.ctl (control()'s step), and
// F.map = { x(pictureX * asp), y(pictureY), s, asp }: where a place in his camera picture is in the frame.
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = (v, to, dt, r) => v + (to - v) * (1 - Math.exp(-dt * r));
  const EFFECTS = {}, ONES = [1, 1, 1, 1], ZEROS = [0, 0, 0, 0];

  const VS_PT = `#version 300 es
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aC;
  uniform vec2 uS; out vec4 vC; out float vK;
  void main() { gl_Position = vec4(aP.x * uS.x, aP.y, 0.0, 1.0); gl_PointSize = clamp(aP.z * uS.y, 1.0, 1000.0); vC = aC; vK = aP.w; }`;
  const FS_PT = `#version 300 es
  precision highp float; in vec4 vC; in float vK; out vec4 o;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p); if (r2 > 1.0) discard;
    float a;
    if (vK < 0.5) a = exp(-r2 * 4.5) * (1.0 - r2);
    else if (vK < 1.5) a = exp(-r2 * 26.0) * 1.4 + 0.75 * (exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 4.0) + exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 4.0)) * (1.0 - r2);
    else { float d = 1.0 - sqrt(r2); a = d * d * d; }
    o = vec4(vC.rgb * (vC.a * a), 1.0);
  }`;
  const VS_RB = `#version 300 es
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aC;
  uniform vec2 uS; out vec4 vC; out vec2 vU;
  void main() { gl_Position = vec4(aP.x * uS.x, aP.y, 0.0, 1.0); vC = aC; vU = aP.zw; }`;
  const FS_RB = `#version 300 es
  precision highp float; in vec4 vC; in vec2 vU; out vec4 o;
  void main() { float u = abs(vU.x), a = exp(-u * u * 9.0) * 0.85 + 2.2 * exp(-u * u * 160.0); a *= 1.0 - smoothstep(0.8, 1.0, u); o = vec4(vC.rgb * (vC.a * a), 1.0); }`;
  // a hand: the distance to its 21-point skeleton (fingers = tapered capsules, the palm = fat capsules, melted together).
  // Inside = dark (it hides the face behind it), the edge = a hot line, outside = a glow that licks like flame.
  const VS_HD = `#version 300 es
  layout(location=0) in vec2 aQ; uniform vec4 uBox; uniform vec2 uS; out vec2 vP;
  void main() { vP = mix(uBox.xy, uBox.zw, aQ); gl_Position = vec4(vP.x * uS.x, vP.y, 0.0, 1.0); }`;
  const FS_HD = `#version 300 es
  precision highp float; in vec2 vP; out vec4 o;
  uniform vec2 uPt[21]; uniform float uL, uK, uTime, uHot; uniform vec3 uRim, uGlow, uFill, uLightC; uniform vec4 uStyle, uLight;
  float seg(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0.0, 1.0); return length(pa - ba * h) - mix(ra, rb, h); }
  float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    float L = uL, d = 1e3, k = 0.022 * L, bone = 1e3, crease = 0.0;
    for (int f = 0; f < 5; f++) {
      int b = 1 + f * 4; float r0 = (f == 0 ? 0.100 : f == 4 ? 0.072 : 0.084) * L, r1 = r0 * 0.78;
      float df = min(min(seg(vP, uPt[b], uPt[b + 1], r0 * 1.08, r0), seg(vP, uPt[b + 1], uPt[b + 2], r0, r0 * 0.92)), seg(vP, uPt[b + 2], uPt[b + 3], r0 * 0.92, r1));
      d = smin(d, df, k);
      // the drawn detail inside the hand: a line down each finger and a short crease across each joint
      bone = min(bone, min(min(seg(vP, uPt[b], uPt[b + 1], 0.0, 0.0), seg(vP, uPt[b + 1], uPt[b + 2], 0.0, 0.0)), seg(vP, uPt[b + 2], uPt[b + 3], 0.0, 0.0)));
      for (int j = 0; j < 3; j++) { vec2 J = uPt[b + j], dir = normalize(uPt[b + j + 1] - J + 1e-6); vec2 r = vP - J; float al = dot(r, dir), pe = abs(r.x * dir.y - r.y * dir.x); crease += exp(-abs(al) / L * 120.0) * (1.0 - smoothstep(r0 * 0.55, r0 * 0.95, pe)); }
    }
    float pr = 0.185 * L;
    float dp = min(min(seg(vP, uPt[0], uPt[5], pr * 0.95, pr * 0.72), seg(vP, uPt[0], uPt[9], pr, pr * 0.72)), min(seg(vP, uPt[0], uPt[13], pr, pr * 0.70), seg(vP, uPt[0], uPt[17], pr * 0.95, pr * 0.62)));
    dp = min(dp, min(seg(vP, uPt[5], uPt[17], pr * 0.62, pr * 0.55), seg(vP, uPt[1], uPt[5], pr * 0.8, pr * 0.6)));
    d = smin(d, dp, k * 2.2);
    bone = min(bone, min(min(seg(vP, uPt[0], uPt[5], 0.0, 0.0), seg(vP, uPt[0], uPt[9], 0.0, 0.0)), min(seg(vP, uPt[0], uPt[13], 0.0, 0.0), seg(vP, uPt[0], uPt[17], 0.0, 0.0))));
    float q = d / L;                                   // in palm lengths: < 0 inside
    float n = vn(vP / L * 5.0 + vec2(0.0, -uTime * 1.7)) * 0.6 + vn(vP / L * 11.0 + vec2(uTime * 0.6, -uTime * 2.6)) * 0.4;
    float line = exp(-abs(q) * 85.0) * 2.3 + exp(-abs(q) * 26.0) * 0.50;
    float lick = (0.10 + 1.7 * n * n * n) * exp(-max(q, 0.0) * (11.0 - 4.0 * uHot)) * step(0.0, q);
    float inner = (exp(q * 22.0) * 0.55 + exp(q * 5.0) * 0.10) * (0.4 + n) * step(q, 0.0);
    float detail = (exp(-bone / L * 95.0) * 0.30 + min(crease, 1.0) * 0.55) * step(q, -0.012) * (0.6 + 0.6 * n);
    vec3 c = uRim * line * (0.75 + 0.6 * n) * uStyle.x + uGlow * lick * (0.45 + 0.7 * uHot) * uStyle.y + uFill * inner * uStyle.w + mix(uGlow, uRim, 0.5) * detail * uStyle.z;
    if (uLight.w > 0.0) {
      // a light in the frame (the galaxy) on a dark, glossy hand: the side of the hand that faces it is lit (its edge
      // hot, the light running a little way in), the far side stays dark
      vec2 hc = (uPt[0] + uPt[9]) * 0.5, toL = uLight.xy - hc; float dl = length(uLight.xy - vP);
      float face = smoothstep(-0.35, 0.9, dot(normalize(vP - hc + 1e-6), normalize(toL + 1e-6))), fall = 1.0 / (1.0 + pow(dl / uLight.z, 2.0) * 5.0);
      float inside = step(q, 0.0), sheen = 0.35 + 1.3 * n * n;
      float qi = min(q, 0.0), body = exp(qi * 13.0) * face * sheen * 0.34 + exp(qi * 46.0) * face * 1.7 + exp(qi * 3.0) * 0.03;      // (qi: far outside, exp(q) would overflow)
      float spec = smoothstep(0.50, 0.78, n) * (0.25 + 0.75 * face) * exp(qi * 4.0);                       // glints, as on polished stone
      c += uLightC * min(uLight.w, 1.5) * (fall * (inside * (body + spec * 0.16) + face * exp(-max(q, 0.0) * 34.0) * step(0.0, q) * 0.6) + inside * 0.014);
    }
    float fill = (1.0 - smoothstep(-0.015, 0.008, q)) * (uLight.w > 0.0 ? 1.0 : 0.95);
    o = vec4(c * uK, fill * uK);
  }`;

  function create(G) {
    const gl = G.gl, A = G.W / G.H;
    const MAXP = 16000, MAXV = 30000, MAXS = 3000;
    const pt = new Float32Array(MAXP * 8), rb = new Float32Array(MAXV * 8);
    let np = 0, nv = 0;
    let progs = null;
    function gpu() {
      if (progs) return progs;
      const pPt = G.program(VS_PT, FS_PT), pRb = G.program(VS_RB, FS_RB), pHd = G.program(VS_HD, FS_HD);
      const mk = (data) => { const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); return { vao, buf }; };
      const a = mk(pt), b = mk(rb);
      const qv = gl.createVertexArray(), qb = gl.createBuffer(); gl.bindVertexArray(qv); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      progs = { pPt, pRb, pHd, a, b, qv };
      return progs;
    }

    // ------------------------------------------------------------------ what the effects draw with
    function point(x, y, size, r, g, b, a, kind) {
      if (np >= MAXP || !(a > 0.002)) return;
      const o = np++ * 8; pt[o] = x; pt[o + 1] = y; pt[o + 2] = size; pt[o + 3] = kind || 0; pt[o + 4] = r; pt[o + 5] = g; pt[o + 6] = b; pt[o + 7] = a;
    }
    const P2 = new Float32Array(2 * 256), W1 = new Float32Array(256), C4 = new Float32Array(4 * 256), t2 = [0, 0], t4 = [0, 0, 0, 0];
    function ribbon(n, at, width, colour) {
      n = Math.min(n, 256); if (n < 2) return;
      for (let i = 0; i < n; i++) { at(i, t2); P2[i * 2] = t2[0]; P2[i * 2 + 1] = t2[1]; W1[i] = width(i); colour(i, t4); C4[i * 4] = t4[0]; C4[i * 4 + 1] = t4[1]; C4[i * 4 + 2] = t4[2]; C4[i * 4 + 3] = t4[3]; }
      let pnx = 0, pny = 0;
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); let dx = P2[i1 * 2] - P2[i0 * 2], dy = P2[i1 * 2 + 1] - P2[i0 * 2 + 1]; const l = Math.hypot(dx, dy) || 1e-6; dx /= l; dy /= l;
        const nx = -dy * W1[i], ny = dx * W1[i];
        if (i > 0) {
          if (nv + 6 > MAXV) return;
          const j = i - 1, ax = P2[j * 2], ay = P2[j * 2 + 1], bx = P2[i * 2], by = P2[i * 2 + 1];
          const put = (x, y, u, c) => { const o = nv++ * 8; rb[o] = x; rb[o + 1] = y; rb[o + 2] = u; rb[o + 3] = 0; rb[o + 4] = C4[c * 4]; rb[o + 5] = C4[c * 4 + 1]; rb[o + 6] = C4[c * 4 + 2]; rb[o + 7] = C4[c * 4 + 3]; };
          put(ax + pnx, ay + pny, 1, j); put(ax - pnx, ay - pny, -1, j); put(bx + nx, by + ny, 1, i);
          put(ax - pnx, ay - pny, -1, j); put(bx - nx, by - ny, -1, i); put(bx + nx, by + ny, 1, i);
        }
        pnx = nx; pny = ny;
      }
    }
    // free sparks
    const SP = new Float32Array(MAXS * 14); let ns = 0;
    function spark(x, y, vx, vy, life, size, r, g, b, kind, drag, lift) {
      if (ns >= MAXS) return;
      const o = ns++ * 14; SP[o] = x; SP[o + 1] = y; SP[o + 2] = vx; SP[o + 3] = vy; SP[o + 4] = 0; SP[o + 5] = life; SP[o + 6] = size; SP[o + 7] = r; SP[o + 8] = g; SP[o + 9] = b; SP[o + 10] = kind || 0; SP[o + 11] = drag === undefined ? 1.5 : drag; SP[o + 12] = lift || 0; SP[o + 13] = 0;
    }
    function sparks(dt, k) {
      for (let i = ns - 1; i >= 0; i--) {
        const o = i * 14; SP[o + 4] += dt;
        if (SP[o + 4] >= SP[o + 5]) { ns--; if (i !== ns) SP.copyWithin(o, ns * 14, ns * 14 + 14); continue; }
        const dr = Math.exp(-dt * SP[o + 11]); SP[o + 2] *= dr; SP[o + 3] = SP[o + 3] * dr + SP[o + 12] * dt; SP[o] += SP[o + 2] * dt; SP[o + 1] += SP[o + 3] * dt;
        const u = 1 - SP[o + 4] / SP[o + 5];
        point(SP[o], SP[o + 1], SP[o + 6] * (0.5 + 0.5 * u), SP[o + 7], SP[o + 8], SP[o + 9], k * Math.min(1, u * 2.2), SP[o + 10]);
      }
    }

    // ------------------------------------------------------------------ state
    const Gest = root.VTHandGestures;
    if (!Gest) throw new Error('mask-hands: js/v9/hand-gestures.js must be loaded first');
    const gest = Gest.create();
    let ctl = Gest.control(), suspended=false, revision;
    const S = { on: false, name: 'particle-play', fx: null, fxName: '', last: null, lastAt: -9, stepAt: -9, evQ: [], gain: 0.80, room: 0, roomOn: true, face: null, faceGiven: null, k: 0, drawMs: 0, kickSeen: 0, hitSeen: 0, kick: 0, hit: 0, out: null, mapped: [], seed: 0x51f15e };
    function rnd() { S.seed |= 0; S.seed = (S.seed + 0x6d2b79f5) | 0; let t = Math.imul(S.seed ^ (S.seed >>> 15), 1 | S.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    const hs = new Map();          // a hand's points in the frame, by the reader's id

    // ------------------------------------------------------------------ THE GUARD (galaxy fix 1, C1): nothing an effect or the galaxy's host throws
    // may stop the Mask's frame. Every call into an effect (its making, frame, alive / always, its own hand, its drawing)
    // and into the host runs under pre() / render() / warm() below, which catch. Whoever threw is SWITCHED OFF and said
    // once: the galaxy (its host is told, js/v9/galaxy.js fail(): his key does nothing until he switches the Galaxy card
    // off and on), or the layer's own effect (the plain drawn hand stays, PLAIN). render() also puts the graphics state back.
    const PLAIN_PAL = { rim: [0.95, 0.88, 0.82], glow: [0.55, 0.07, 0.05], fill: [0.03, 0.02, 0.015] };
    const PLAIN = { palette: PLAIN_PAL, frame: () => PLAIN_PAL };
    const dead = new Map(), warned = new Set();      // effect name -> why it was switched off; who has been said
    function trip(who, e) {
      const why = String((e && e.message) || e).slice(0, 200);
      if (who === 'galaxy' || who === 'host') {
        const H = S.host; S.gxErr = who + ': ' + why; S.gfx = null; S.galaxy = null;
        let told = false; try { if (H && typeof H.fail === 'function') { H.fail(S.gxErr); told = true; } } catch (e2) { told = false; }
        if (!told) S.host = null;                    // (a host that cannot be told is taken off)
        if (S.on && S.name === 'galaxy') { dead.set('galaxy', why); S.base = PLAIN; S.fxName = S.name; }
      } else if (who === 'layer') { S.on = false; S.host = null; S.off = why; }      // (the framework's own code: the whole layer is off, the Mask as it was)
      else { dead.set(who, why); if (S.name === who) { S.base = PLAIN; S.fxName = who; } }
      S.fx = null; S.err = who + ': ' + why;
      if (!warned.has(who)) { warned.add(who); if (root.console && root.console.warn) root.console.warn('V9 HANDS: ' + (who === 'galaxy' || who === 'host' ? 'the galaxy' : who === 'layer' ? 'the hands layer' : 'the hand effect "' + who + '"') + ' threw and is switched off (the Mask draws on): ' + why); }
    }
    /** who is drawing now, for the guard */
    const whoIs = (fx) => (fx && fx === S.gfx ? 'galaxy' : fx === PLAIN || !fx ? 'layer' : S.fxName || 'layer');
    const makeFx = (name) => (dead.has(name) ? PLAIN : EFFECTS[name]({ rnd, A, G }));
    /** the graphics state as the Mask's frame needs it after this layer (only after a throw: a draw cut short may have left anything) */
    function heal() {
      try {
        if (gl.isContextLost && gl.isContextLost()) return;
        if (gl.getParameter(gl.TRANSFORM_FEEDBACK_ACTIVE) === true) gl.endTransformFeedback();
        gl.disable(gl.RASTERIZER_DISCARD); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
        gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
        if (typeof G.bindScene === 'function') G.bindScene();      // (back in the Mask's own scene, whatever target the effect had bound)
      } catch (e) { /* the context has gone: the Mask's own loss path takes it from here */ }
    }
    const hostWants = () => { const H = S.host; if (!H) return false; try { return !!H.wants(); } catch (e) { trip('host', e); return false; } };

    function resetInteraction(park=false) {
      gest.reset();ctl=Gest.control();hs.clear();S.evQ.length=0;
      S.last=S.sEv=S.snap=S.out=S.core=S.clk=null;S.mapped=[];
      S.lastAt=S.stepAt=-9;S.k=0;
      if(park){S.faceGiven=S.face=S.faceNow=null;ns=0;}
      if(S.fxName==='hand-powers')S.base?.resetTracking?.(park);
    }
    function pauseInteraction(){
      const nextRev=root.RVStageHands?.revision?.();
      if(revision!==nextRev){
        if(revision!==undefined&&S.name==='hand-powers')resetInteraction(true);
        revision=nextRev;
      }
      const next=S.name==='hand-powers'&&!!root.RVStageHands?.exclusive?.();
      if(suspended!==next){suspended=next;if(next)resetInteraction();}
      return suspended;
    }
    function setOn(on) {
      if(!on&&S.on&&S.name==='hand-powers')resetInteraction(true);
      S.on = !!on; if (S.on) S.off = null; if (!S.on) { gest.reset(); S.last = null; }
    }
    /** V9 GALAXY: the galaxy's host (js/v9/galaxy.js) or null. While the host wants his hands they are read even with this
     *  layer's own effect off; while its galaxy is out (or fading) the galaxy is what is drawn, over the layer's own effect. */
    function setHost(h) { S.host = h && typeof h.frame === 'function' && typeof h.wants === 'function' ? h : null; warned.delete('galaxy'); warned.delete('host'); S.gxErr = null; return !!S.host; }
    function setEffect(name) {
      if(!EFFECTS[name])return false;
      if(S.name!==name&&S.name==='hand-powers')resetInteraction(true);
      S.name=name;return true;
    }
    function setRoom(on) { S.roomOn = !!on; }
    /** his face in the camera picture: lm = the face model's points (x, y, z per point); size = the picture */
    function face(lm, size) {
      if (!lm || lm.length < 468 * 3) return;
      const asp = size && size.width && size.height ? size.width / size.height : 0.5625;
      // cheek to cheek (234, 454), brow middle to chin (10, 152)
      const x = (lm[234 * 3] + lm[454 * 3]) / 2, y = (lm[10 * 3 + 1] + lm[152 * 3 + 1]) / 2, w = Math.hypot((lm[454 * 3] - lm[234 * 3]) * asp, lm[454 * 3 + 1] - lm[234 * 3 + 1]);
      if (!(w > 0.01)||!Number.isFinite(x+y+w)) return;
      // Stable face-relative scale for a mask, immediate protection for real eyes.
      const height=Math.abs(lm[10*3+1]-lm[152*3+1]);
      S.faceNow={x,y,w,asp,height:Number.isFinite(height)?height:0};
      if (!S.face) S.face = { x, y, w, asp }; else { const f = S.face, a = 0.06; f.x += (x - f.x) * a; f.y += (y - f.y) * a; f.w += (w - f.w) * a; f.asp = asp; }
    }
    function input(hands, o, t) {
      if (!S.on && !hostWants()) return;
      if(pauseInteraction())return;
      const opt = o || {};
      if(Number.isFinite(opt.face?.x)&&Number.isFinite(opt.face?.y)&&opt.face.w>0)S.faceGiven=opt.face;
      // DEC 9 (tracking c): the sample's own time (opt.at = when its picture was taken, the tracker's clock) instead of the time
      // its message arrived; never before a step this layer already made (the reader's clock never runs backwards)
      if (opt.at !== undefined && Gest.captureClock) { if (!S.clk) S.clk = Gest.captureClock(); t = Math.max(S.clk.at(Number(opt.at), t), (S.stepAt || -1e9) + 1e-4); }
      try { S.last = gest.step(t, hands, { aspect: opt.aspect || 0.5625 }); } catch (e) { trip('layer', e); gest.reset(); S.last = null; return; }
      // Attach only after gesture recognition. The next empty fill frame
      // automatically drops it and the control snapshot never contains it.
      if(opt.flowPose)S.last.flowPose=opt.flowPose;
      S.lastAt = t; S.stepAt = t; S.quiet = S.last.quiet;
      // At 5 Hz the cadence estimate needs three real gaps to settle. A
      // synthetic loss every 120 ms used to erase nearly the whole first
      // second. Only delay the loss simulation for a not-yet-visible hand.
      // Never keep an active hand, grip or power alive using this allowance.
      if(S.name==='hand-powers'&&hands?.length&&!S.last.hands.length)
        S.quiet=Math.max(S.quiet||0,.255);
      for (const e of S.last.events) S.evQ.push(e);
    }

    // where a picture point is in the frame: a hand keeps its place RELATIVE TO HIS FACE (so a hand held in front of his
    // face is in front of the Mask's face, wherever he sits in the camera picture), scaled by `gain`
    let MAP = { fx: 0.5, fy: 0.4, fw: 0.2, asp: 0.5625, mx: 0, my: 0.2, mw: 0.5, s: 1 };
    const mapX = (xTrue) => MAP.mx + (xTrue - MAP.fx * MAP.asp) * MAP.s * (MAP.sx??1), mapY = (y) => MAP.my - (y - MAP.fy) * MAP.s;

    function pre(t, dt, env) {
      S.who = 'layer';
      try { return pre0(t, dt, env); } catch (e) { trip(S.who, e); S.k = 0; S.room = 0; return null; }      // (this frame: the Mask as it is; from the next: without what threw)
    }
    function pre0(t, dt, env) {
      const hw = hostWants(), H = S.host;
      if (!S.on && !hw) { S.k = 0; S.room = 0; return null; }
      pauseInteraction();
      // (from one cable look to another: the old look's effect stays until that look has gone, then the next look's comes; the cables say which: VTCableLink.next)
      const LK = root.VTCableLink, picked = S.name, hold = !!(S.on && S.base && S.fxName !== S.name && LK && LK.on > 0.001 && LK.next === S.name && LK.look && LK.look.effect === S.fxName); if (hold) S.name = S.fxName;
      // (an effect is made once per name and used again when it is picked again: its programs and pictures are not made twice)
      if (S.on && S.fxName !== S.name && !dead.has(S.name) && (S.fxs || (S.fxs = {}))[S.name]) { S.base = S.fxs[S.name]; S.fxName = S.name; }      // (V9 PACK, Dec 3: matrix's lines on galaxy's pre0, S.base; a switched-off effect is never served again)
      if (S.on && S.fxName !== S.name) { S.who = S.name; S.base = makeFx(S.name); S.fxName = S.name; S.who = 'layer'; }
      if (S.fxs && S.base !== PLAIN && S.fxs[S.fxName] !== S.base) S.fxs[S.fxName] = S.base;      // (never the stand-in PLAIN)
      if (hold) S.name = picked;
      const au = (env && env.audio) || {}, kicks = (env && env.kicks) || [], hits = (env && env.hits) || [];
      // the music: a kick is a pulse that decays; "now" = it began since the last frame
      let kick = 0, kickNow = 0, hit = 0, hitNow = 0;
      for (const q of kicks) { kick = Math.max(kick, q[1] * Math.exp(-q[0] * 7)); if (q[0] < dt + 1e-4) kickNow = Math.max(kickNow, q[1]); }
      for (const q of hits) { hit = Math.max(hit, q[1] * Math.exp(-q[0] * 2.2)); if (q[0] < dt + 1e-4) hitNow = Math.max(hitNow, q[1]); }
      const AU = { level: au.level || 0, bass: au.bass || 0, high: au.high || 0, mid: au.mid || 0, kick, kickNow, hit, hitNow };
      // the reader's newest answer; when the tracker has gone quiet the hands are gone
      // the tracker has sent nothing for a moment (it does that): the reader is stepped with "no hands", so a hand is HELD
      // where it was and only fades when it has really gone
      // DEC 9 (tracking a): "a moment" was a fixed 0.12 s; at 8 hand samples a second that is shorter than the gap between two
      // real samples, so the hand was read as lost and found again all the time. The reader now says how long quiet is (2.5 sample gaps).
      if (S.last && t - S.lastAt > (Number.isFinite(S.quiet) ? S.quiet : 0.12) && t - S.stepAt > 0.03) { const s2 = gest.step(t, [], { aspect: S.last.aspect, fill: true }); for (const e of s2.events) S.evQ.push(e); S.last = s2; S.stepAt = t; }
      const snap = S.last || { aspect: 0.5625, hands: [], events: [] };
      const evs = S.evQ.splice(0);
      const u = ctl.step(t, dt, { aspect: snap.aspect, hands: snap.hands, events: evs }, AU);
      S.k = u.k; S.out = u; S.snap = snap; S.au = AU;
      const anyK = Math.max(u.k, ...snap.hands.map((h) => h.k), 0);
      S.sEv = { t: snap.t, aspect: snap.aspect, hands: snap.hands, events: evs };
      S.who = 'host';
      S.galaxy = hw ? H.frame(t, dt, S.sEv, u, AU) : (env && env.galaxy) || null;
      // V9 GALAXY: the host's galaxy is out (or still fading): the galaxy is drawn (the layer's own galaxy when that is its effect)
      S.who = 'galaxy';
      const gOut = hw && !!((S.galaxy.state && S.galaxy.state.form !== 'none') || (S.gfx && S.fx === S.gfx && S.gfx.alive(S.galaxy)));
      S.fx = gOut && !(S.on && S.name === 'galaxy') ? S.gfx || (S.gfx = EFFECTS.galaxy({ rnd, A, G })) : S.on ? S.base : null;
      S.room = ease(S.room, S.roomOn && S.fx && anyK > 0.02 ? 1 : 0, dt, 2.2);
      S.who = 'host';
      const fk = H && hw ? H.faceK() : undefined, faceAway = fk !== undefined && fk < 0.999;
      S.who = whoIs(S.fx);
      if (!S.fx) return S.room < 0.003 && !faceAway ? null : { render: none, room: S.room, faceK: fk };      // (the galaxy has gone: the Mask comes back to its place and its face)
      if (anyK < 0.003 && S.room < 0.003 && !ns && !(S.fx.alive && S.fx.alive(S.galaxy)) && !(S.fx.always && S.fx.always())) return faceAway ? { render: none, room: S.room, faceK: fk } : null;      // (an effect may be there without hands: `alive` / `always`)
      S.t = t; S.dt = dt;
      return { render, room: S.room, faceK: fk, lights: S.fx.lights ? lightsOf : null };
    }
    /** (DEC 9 HANDS v2) the effect's hottest lights for the Mask's face points (mask-looks.js uHL): last frame's, guarded */
    function lightsOf() { try { return S.fx && S.fx.lights ? S.fx.lights() : null; } catch (e) { return null; } }
    function none() {}
    /** an effect's own hand program (handFS), made once per source */
    function ownHand(g, src) { const m = g.owns || (g.owns = new Map()); let o = m.get(src); if (!o) { o = { p: G.program(VS_HD, src), uPt: null }; m.set(src, o); } return o; }
    /** (galaxy fix 1, I4) AHEAD OF HIS GALAXY KEY: while his Galaxy card is on, everything his key needs is made on the graphics
     *  card in small steps, one per call, BETWEEN frames (the page calls this while idle), so the frame of his key press
     *  compiles nothing and makes no buffer. Card off, or no host: nothing is made. -> true = done (or nothing to do) */
    // Keep the warmed instance in the same cache pre0() uses on a mode
    // change. No effect is selected, no camera input requested and no gesture
    // state is advanced in standby.
    function preparePowers(){
      const name='hand-powers';
      if(!EFFECTS[name]||dead.has(name)||G.alpha||gl.isContextLost?.())return true;
      try {
        const cache=S.fxs||(S.fxs={});
        if(!cache[name]){
          cache[name]=makeFx(name);
          return false;
        }
        return cache[name].prepare?.()!==false;
      }catch(e){trip(name,e);return true;}
      finally {heal();}
    }
    function warm() {
      try {
        // (V9 SPECTRAL SCARECROW, fix round 1) its hand effect is picked: the layer's own programs and buffers are made now, between
        // frames, and used once unseen, so his first hand frame compiles nothing. Only on the Scarecrow path.
        if (S.name === 'scarecrow-smoke' && !progs && !(gl.isContextLost && gl.isContextLost())) {
          const g = gpu(), cm = gl.getParameter(gl.COLOR_WRITEMASK), dm = gl.getParameter(gl.DEPTH_WRITEMASK), bl = gl.isEnabled(gl.BLEND), bf = [gl.BLEND_SRC_RGB, gl.BLEND_DST_RGB, gl.BLEND_SRC_ALPHA, gl.BLEND_DST_ALPHA].map((q) => gl.getParameter(q));
          gl.colorMask(false, false, false, false); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
          for (const [p, o, data, mode, n] of [[g.pPt, g.a, pt, gl.POINTS, 64], [g.pRb, g.b, rb, gl.TRIANGLES, 96], [g.pHd, { vao: g.qv }, null, gl.TRIANGLES, 6]]) {
            p.use(); gl.bindVertexArray(o.vao); if (data) { gl.bindBuffer(gl.ARRAY_BUFFER, o.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); } gl.drawArrays(mode, 0, n);
          }
          gl.bindVertexArray(null); gl.colorMask(cm[0], cm[1], cm[2], cm[3]); gl.depthMask(dm); gl.blendFuncSeparate(bf[0], bf[1], bf[2], bf[3]); if (!bl) gl.disable(gl.BLEND);
          return false;
        }
        if (!hostWants()) return true;
        if (gl.isContextLost && gl.isContextLost()) return false;
        if (!progs) { gpu(); return false; }
        const g = progs;
        if (!S.gfx) { S.gfx = EFFECTS.galaxy({ rnd, A, G }); return false; }
        if (typeof S.gfx.warm !== 'function') return true;
        const hfs = S.gfx.handFS; if (hfs && !(g.owns && g.owns.has(hfs))) { ownHand(g, hfs); return false; }
        const extra = [{ p: g.pPt, vao: g.a.vao, mode: gl.POINTS, n: 1 }, { p: g.pRb, vao: g.b.vao, mode: gl.TRIANGLES, n: 3 }, { p: g.pHd, vao: g.qv, mode: gl.TRIANGLES, n: 6 }];
        if (hfs) extra.push({ p: ownHand(g, hfs).p, vao: g.qv, mode: gl.TRIANGLES, n: 6 });
        return S.gfx.warm({ extra }) !== false;
      } catch (e) { trip('galaxy', e); return true; }
    }
    /** the shot widens a little while the hands are up (the same place message the V7 controls use): roomPlace below */
    function place(p) {
      const q = roomPlace(p, S.room);
      // (DEC 9 HANDS) an effect may shake the shot for a moment (the drop, a shockwave): `shake()` -> { x, y, zoom } | null
      let sh = null; try { sh = S.fx && typeof S.fx.shake === 'function' ? S.fx.shake() : null; } catch (e) { sh = null; }
      if (!sh) return q;
      const b = q || { zoom: 1, x: 0, y: 0 };
      return { zoom: b.zoom * (Number.isFinite(sh.zoom) ? sh.zoom : 1), x: b.x + (Number.isFinite(sh.x) ? sh.x : 0), y: b.y + (Number.isFinite(sh.y) ? sh.y : 0) };
    }

    function render(X) {
      let bad = false;
      try { if (S.fx) render0(X); } catch (e) { bad = true; trip(whoIs(S.fx), e); } finally { if (bad) heal(); }
    }
    function render0(X) {
      const b0 = performance.now(), u = S.out, snap = S.snap, t = S.t, dt = S.dt;
      // a lost graphics context: nothing is drawn (the effect is still asked, so it knows), and everything is made anew when it is back
      if (gl.isContextLost && gl.isContextLost()) { progs = null; if (S.fx.drawAfterHands) S.fx.drawAfterHands(gl, [1 / A, G.H * 0.5], { t, dt, hands: [], lost: true }); return; }
      // ---- the Mask's own face in the frame (through its camera and its place)
      const f = (X.direct&&S.faceNow) || S.faceGiven || S.face || { x: 0.5, y: 0.38, w: 0.2, asp: snap.aspect };
      if (X.direct) {
        // Pose recognition and the mouth stay in the same raw camera space.
        // Apply the current Align transform once, at projection time.
        const d=X.direct,s=2*(d.zoom>0?d.zoom:1);
        const sx=d.spanX?d.spanX/(s*snap.aspect):d.mirror?-1:1;
        MAP={fx:.5,fy:.5,fw:f.w,asp:snap.aspect,mx:d.x||0,my:d.y||0,mw:f.w*s*Math.abs(sx),s,sx};
      } else {
        const vp = X.vp, sc = X.sc, prj = (x, y, z) => { const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; return [(vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w * A, (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w]; };
        const c0 = prj(X.hx, X.hy - 0.42 * sc, 0.2 * sc), c1 = prj(X.hx + 0.98 * sc, X.hy - 0.42 * sc, 0.2 * sc);
        MAP = { fx: f.x, fy: f.y, fw: f.w, asp: snap.aspect, mx: c0[0], my: c0[1], mw: 2 * Math.abs(c1[0] - c0[0]), s: 2 * Math.abs(c1[0] - c0[0]) / f.w * S.gain };
      }
      const asp = snap.aspect, sL = MAP.s, sx=MAP.sx??1;
      // Reuse calibrated head-to-world scale for the same wrist's pinch.
      if(!X.direct && globalThis.RVStageHands && (globalThis.RVMochiLive?.active?.()||globalThis.RVHandSpells?.enabled?.()))
        globalThis.RVStageHands.projection?.(MAP,A);
      // ---- his hands in the frame
      const H = [];
      for (const id of hs.keys()) if (!snap.hands.some((h) => h.id === id)) hs.delete(id);
      snap.hands.forEach((h) => {
        if (!h.pts) return;
        let slot = hs.get(h.id); if (!slot) { slot = { pts: new Float32Array(42), z: new Float32Array(21), has: false }; hs.set(h.id, slot); }
        const P = slot.pts, kf = slot.has ? 1 - Math.exp(-dt / 0.035) : 1;
        for (let j = 0; j < 21; j++) { const x = mapX(h.pts[j * 2]), y = mapY(h.pts[j * 2 + 1]); P[j * 2] += (x - P[j * 2]) * kf; P[j * 2 + 1] += (y - P[j * 2 + 1]) * kf; }
        // (round 7) each point's DEPTH comes through too, in frame units, + = toward the viewer, the wrist's own = 0 (an effect with a modelled hand needs it)
        if (h.z) for (let j = 0; j < 21; j++) { const zf = -h.z[j] * sL; if (Number.isFinite(zf)) slot.z[j] += (zf - slot.z[j]) * kf; }
        slot.has = true;
        const dl = Math.hypot(P[16] - P[10], P[17] - P[11]) || 1e-6;
        H.push({ id: h.id, wrist: h.wrist && [mapX(h.wrist[0]),mapY(h.wrist[1])], side: h.side, k: h.k, on: h.on, held: !!h.held, moving: !!h.moving, x: (P[0] + P[10] + P[18] + P[34]) / 4, y: (P[1] + P[11] + P[19] + P[35]) / 4, size: h.size * sL, L: Math.hypot(P[18] - P[0], P[19] - P[1]), pose: h.pose, poseFor: h.poseFor, facing: h.facing, vx: h.vx * asp * sL * sx, vy: -h.vy * sL, pts: P, z: slot.z, tip: [P[16], P[17]], dir: [(P[16] - P[10]) / dl, (P[17] - P[11]) / dl] });
      });
      const Hon = H.filter((h) => h.on);
      const C = { x: mapX(u.x * asp), y: mapY(u.y), r: u.r * sL, mode: u.mode, charge: u.charge, charging: u.charging, heat: u.heat, grab: u.grab, grabbing: u.grabbing, flying: u.flying, vx: u.vx * asp * sL * sx, vy: -u.vy * sL, magnet: u.magnet, dir: u.dir, beam: u.beam.on ? Hon.find((h) => h.id === u.beam.id) || null : null, beamK: u.beamK, blast: u.blast, blastAge: u.blastAge };
      S.mapped = H; S.core = C;
      np = 0; nv = 0;
      const F = { directCamera:!!X.direct, t, dt, A, k: u.k, c: C, hands: Hon, allHands: H, au: S.au, ev: u.events, point, ribbon, spark, rnd, face: { x: X.direct?mapX(f.x*asp):MAP.mx, y: X.direct?mapY(f.y):MAP.my, w: MAP.mw }, galaxy: S.galaxy, snap: S.sEv, ctl: u, map: { x: mapX, y: mapY, s: sL, asp, sign:Math.sign(sx) } };
      if(snap.flowPose)F.flowPose=snap.flowPose;
      if(X.direct&&f.height>0)F.face.height=f.height*sL;
      const pal = S.fx.frame(F) || S.fx.palette;
      sparks(dt, 1);
      // ---- draw: the hands (dark, with their hot edge), then everything that glows on top
      const g = gpu(), sU = [1 / A, G.H * 0.5];
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND);
      if (S.fx.drawBehind) S.fx.drawBehind({ gl, G, sU, A, t });                      // an effect's own drawing BEHIND the hands
      // (an effect may bring its own hand: `handFS`, a fragment program with the same inputs)
      const hfs = S.fx.handFS, ow = hfs ? ownHand(g, hfs) : null, pHd = ow ? ow.p : g.pHd, own = !!ow;      // (fix 1, I4: kept per source, so the galaxy coming over a look's own hand compiles nothing)
      // (round 7) an effect may draw the hands itself (a modelled, skinned hand); when it cannot (its model has not come yet) it says so and the drawn hand stands in
      if (!(S.fx.drawHands && S.fx.drawHands({ gl, G, sU, A, t, dt }, H)) && H.length) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); pHd.use().u('uS', sU).u('uTime', t).u('uRim', pal.rim).u('uGlow', pal.glow).u('uFill', pal.fill).u('uHot', clamp(0.3 * S.au.high + 0.7 * S.au.kick + u.heat, 0, 1)).u('uStyle', pal.style || ONES).u('uLight', pal.light || ZEROS).u('uLightC', pal.lightC || pal.rim);
        gl.bindVertexArray(g.qv);
        for (const h of H) {
          if (!(h.k > 0.01)) continue;
          let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let j = 0; j < 21; j++) { x0 = Math.min(x0, h.pts[j * 2]); x1 = Math.max(x1, h.pts[j * 2]); y0 = Math.min(y0, h.pts[j * 2 + 1]); y1 = Math.max(y1, h.pts[j * 2 + 1]); }
          const m = h.L * 1.1;
          pHd.u('uBox', [x0 - m, y0 - m, x1 + m, y1 + m]).u('uL', h.L).u('uK', h.k); gl.uniform2fv(own ? ow.uPt || (ow.uPt = gl.getUniformLocation(pHd.p, 'uPt')) : g.uPt || (g.uPt = gl.getUniformLocation(g.pHd.p, 'uPt')), h.pts);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
      }
      if (S.fx.drawAfterHands) S.fx.drawAfterHands(gl, sU, F);                     // (the galaxy's own drawing, after the hands and before the ribbons and points)
      gl.blendFunc(gl.ONE, gl.ONE);
      if (nv) { g.pRb.use().u('uS', sU); gl.bindVertexArray(g.b.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.b.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, rb.subarray(0, nv * 8)); gl.drawArrays(gl.TRIANGLES, 0, nv); }
      if (np) { g.pPt.use().u('uS', sU); gl.bindVertexArray(g.a.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.a.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pt.subarray(0, np * 8)); gl.drawArrays(gl.POINTS, 0, np); }
      if (S.fx.draw) S.fx.draw({ gl, G, sU, A, t });                                  // an effect's own drawing in FRONT of the hands
      gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST);
      S.drawMs += (performance.now() - b0 - S.drawMs) * 0.05;
    }

    /** for other modules: his hands as the layer has them. Frame units (x -A..A, y -1..1, y up), speeds in frame units a second. */
    function state() {
      return {
        on: S.on, effect: S.name, k: S.k, aspect: A,
        hands: S.mapped.filter((h) => !h.moving).map((h) => ({ id: h.id, side: h.side, on: h.on, held: h.held, k: h.k, x: h.x, y: h.y, vx: h.vx, vy: h.vy, size: h.size, pose: h.pose, poseFor: h.poseFor, facing: h.facing, tip: h.tip.slice(), dir: h.dir.slice(), pts: h.pts, z: h.z })),
        picture: S.last ? S.last.hands.map((h) => ({ id: h.id, side: h.side, on: h.on, x: h.x, y: h.y, vx: h.vx, vy: h.vy, size: h.size, pose: h.pose })) : [],
        core: S.core ? { ...S.core, beam: !!S.core.beam } : null, control: S.out ? { mode: S.out.mode, charge: S.out.charge, charging: S.out.charging, dir: S.out.dir, magnet: S.out.magnet, grabbing: S.out.grabbing, flying: S.out.flying } : null,
      };
    }
    function fxStats() { try { return S.fx && S.fx.stats ? S.fx.stats() : null; } catch (e) { return null; } }
    return {
      setOn, setEffect, setRoom, input, face, pre, place, state, setHost, warm, preparePowers, resetInteraction,
      setGain: (g) => { S.gain = clamp(Number(g) || 0.8, 0.3, 2); },
      stats: () => ({ fx: fxStats(), err: S.err || null, galaxyErr: S.gxErr || null, dead: Array.from(dead.keys()), on: S.on, effect: S.name, host: !!S.host, k: S.k, room: S.room, points: np, ribbonVerts: nv, sparks: ns, drawMs: S.drawMs, mode: S.out ? S.out.mode : 'none', charge: S.out ? S.out.charge : 0, dir: S.out ? S.out.dir : 1, poses: S.last ? S.last.hands.map((h) => h.pose) : [] }),
      effects: () => Object.keys(EFFECTS),
    };
  }
  /** SHOW FIX 7 (Dec 4, the owner: "when it sees my hands it pushes the mask face all the way up ... out of view"): the Mask
   *  used to step back 44 % and go 0.19 of the picture HIGHER while a hand was seen, on top of his own Zoom / Position and of
   *  what the show moves. The face is the star: it stays where it sits; the shot widens 10 % at most. room 0..1. */
  const ROOM_ZOOM = 0.10;
  function roomPlace(p, room) {
    if (!(room > 0.003)) return p;
    const b = p || { zoom: 1, x: 0, y: 0 }, k = Math.min(1, room), r = k * k * (3 - 2 * k);
    return { zoom: b.zoom * (1 - ROOM_ZOOM * r), x: b.x, y: b.y };
  }
  root.VTMaskHands = { create, roomPlace, register: (name, make) => { EFFECTS[name] = make; }, effects: () => Object.keys(EFFECTS) };
})(typeof globalThis !== 'undefined' ? globalThis : self);
