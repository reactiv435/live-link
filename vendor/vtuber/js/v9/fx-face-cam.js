// DEC 11 FACE CAM, THE LIGHT: the effects his face gestures fire (js/v9/face-cam.js decides WHAT fires), drawn ON his real
// face on camera mode's see-through layer. Plain 2D canvas, additive light: a white-hot core in a crimson / orange body, a
// soft wide bloom (a blurred copy added back), the house colours by default (black, crimson, chrome).
//
//   const fx = VTFaceCamFx.create({ tint });                   // tint: { hot, body, edge } [r, g, b] 0..255 (default crimson / chrome)
//   fx.face(lm, to, W, H, mat)      each face frame: lm = 478 x 3 (0..1 of the tracked picture), to(u, v) -> [x, y] page px (camera
//                                   mode's mapper: its crop, flip, nudge), the page's size, the head matrix (only for how far he turns)
//   fx.event(e)                     an event of face-cam.js step(): { gesture, fx, phase, t, k }
//   fx.levels(levels, talking)      face-cam.js step()'s levels: a held gesture keeps its effect on; a charge shows
//   fx.draw(ctx, t, au, { pulse })  draw (additive) onto ctx: au = { level, bass, beat, kick } or null; pulse = the beat at the
//                                   picture's EDGES (a vignette; NOTHING is ever traced round his face). -> the number of things drawn
//   fx.busy()                       true while anything is on screen
//   fx.anchors()                    where everything sits (tests, the render tool)
// EVERYTHING SITS ON HIS FACE: the points are the tracker's own (eyes = the irises, mouth = the inner lips, head top = the forehead
// pushed up by his own face's length), the sizes are in his eye-to-eye distance, the up / out directions come from the face itself
// (forehead minus chin), so a tilted, turned, near or far head carries every effect; the head matrix squashes the halo with his turn.
// V2 (Dec 11): authored sprites baked once at start (an 8-frame flame flipbook, spark shards, a shockwave ring), layered emitters,
// bloom; lasers come AT the camera, horns are shaded + ridged with flame at the tips, stickers pop in with squash / stretch, the roar
// throws a shockwave. The owner: no outline round his face, ever (the old beat rim is gone; the beat is a soft edge vignette).
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceCamFx = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), clamp01 = (v) => clamp(v, 0, 1);
  const ss = (a, b, v) => { const x = clamp01((v - a) / (b - a)); return x * x * (3 - 2 * x); };
  const SECS = { fireBreath: 1.4, laserEyes: 1.7, sparkleTears: 2.4, halo: 2.6, horns: 2.6, starWink: 0.9, bleh: 1.6, shockRing: 1.3, stampYes: 1.5, stampNope: 1.5, wow: 1.4 };
  const HOLDS = { fireBreath: 'roar', sparkleTears: 'smile', halo: 'browsUp', horns: 'browsDown', bleh: 'tongue' };
  const DEF_TINT = { hot: [255, 246, 236], body: [255, 34, 30], deep: [150, 6, 10], chrome: [222, 220, 216], ember: [255, 128, 40] };

  let MAKE = null;      // tests: a fake canvas maker (create({ canvas }))
  function canvas(w, h) {
    if (MAKE) return MAKE(w, h);
    if (root.OffscreenCanvas) return new root.OffscreenCanvas(w, h);
    if (root.document) { const c = root.document.createElement('canvas'); c.width = w; c.height = h; return c; }
    return null;
  }
  /** a soft round light sprite: white core -> colour -> nothing (made once per colour) */
  function sprite(rgb, core) {
    const c = canvas(64, 64); if (!c) return null; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    const [r, gg, b] = rgb, k = core === undefined ? 0.55 : core;
    gr.addColorStop(0, `rgba(255,${Math.round(240 + 15 * k)},${Math.round(225 + 30 * k)},1)`);
    gr.addColorStop(0.16 * (1 + k), `rgba(${r},${gg},${b},0.85)`);
    gr.addColorStop(0.55, `rgba(${r},${gg},${b},0.22)`);
    gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
  }
  /** a four-point star flare sprite (glints, winks, the laser's eye) */
  function star() {
    const c = canvas(128, 128); if (!c) return null; const g = c.getContext('2d');
    g.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[3, 1], [9, 0.35]]) {
      for (const rot of [0, Math.PI / 2]) {
        g.save(); g.translate(64, 64); g.rotate(rot);
        const gr = g.createLinearGradient(-64, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,250,245,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 64, w, 0, 0, TAU); g.fill(); g.restore();
      }
    }
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 22); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,60,50,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(64, 64, 22, 0, TAU); g.fill();
    return c;
  }

  /** V2 THE FLIPBOOK: 8 frames of a flame (64 x 96 each, the tip at the top): a teardrop body with two licking side tongues and a
   *  white-hot core, its shape walking through the frames (baked once; a particle plays them through as it ages) */
  function flameFrames() {
    const out = [];
    for (let i = 0; i < 8; i++) {
      const c = canvas(64, 96); if (!c) return null; const g = c.getContext('2d'); g.globalCompositeOperation = 'lighter';
      const ph = i / 8 * TAU, wob = Math.sin(ph) * 7, wob2 = Math.sin(ph * 2 + 1) * 4;
      const tear = (cx, base, tipX, tipY, r, stops) => {
        const gr = g.createRadialGradient(cx, base - r * 0.4, 0, cx, base - r * 0.6, (base - tipY) * 0.95);
        for (const [o2, col] of stops) gr.addColorStop(o2, col);
        g.fillStyle = gr; g.beginPath(); g.moveTo(cx - r, base - r * 0.2);
        g.bezierCurveTo(cx - r * 1.05, base - r * 1.6, tipX - r * 0.35, tipY + (base - tipY) * 0.35, tipX, tipY);
        g.bezierCurveTo(tipX + r * 0.35, tipY + (base - tipY) * 0.35, cx + r * 1.05, base - r * 1.6, cx + r, base - r * 0.2);
        g.arc(cx, base - r * 0.2, r, 0, Math.PI); g.closePath(); g.fill();
      };
      const body = [[0, 'rgba(255,250,235,1)'], [0.22, 'rgba(255,190,90,0.95)'], [0.5, 'rgba(255,50,24,0.75)'], [0.8, 'rgba(160,8,10,0.35)'], [1, 'rgba(90,0,0,0)']];
      tear(32, 84, 32 + wob, 6 + Math.abs(wob2), 17, body);
      tear(20, 80, 12 + wob2, 30 + 6 * Math.sin(ph + 2), 8, body);      // the side tongues
      tear(44, 80, 52 - wob2, 28 + 6 * Math.cos(ph + 1), 8, body);
      tear(32, 84, 32 + wob * 0.5, 40, 8, [[0, 'rgba(255,255,250,1)'], [0.6, 'rgba(255,230,190,0.6)'], [1, 'rgba(255,200,150,0)']]);      // the hot core
      out.push(c);
    }
    return out;
  }
  /** a spark shard: a thin hot streak (drawn stretched along its flight) */
  function shard() {
    const c = canvas(64, 12); if (!c) return null; const g = c.getContext('2d');
    const gr = g.createRadialGradient(40, 6, 0, 40, 6, 30); gr.addColorStop(0, 'rgba(255,255,250,1)'); gr.addColorStop(0.3, 'rgba(255,150,90,0.9)'); gr.addColorStop(1, 'rgba(255,30,24,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(36, 6, 30, 5, 0, 0, TAU); g.fill(); return c;
  }
  /** a shockwave ring: a sharp white edge, a crimson body inside it, soft both ways */
  function ringSprite() {
    const c = canvas(256, 256); if (!c) return null; const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,30,24,0)'); gr.addColorStop(0.62, 'rgba(255,30,24,0.05)'); gr.addColorStop(0.84, 'rgba(255,60,40,0.55)'); gr.addColorStop(0.9, 'rgba(255,250,240,1)'); gr.addColorStop(0.95, 'rgba(255,60,40,0.35)'); gr.addColorStop(1, 'rgba(255,30,24,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return c;
  }
  /** the sticker's pop: stretched in tall, squashed flat on landing, then a damped wobble -> [scaleX, scaleY] */
  function popScale(age) {
    if (age < 0.07) { const k = ss(0, 0.07, age); return [0.25 + 0.5 * k, 0.4 + 1.0 * k]; }
    if (age < 0.16) { const k = ss(0.07, 0.16, age); return [0.75 + 0.6 * k, 1.4 - 0.7 * k]; }
    const w = Math.exp(-(age - 0.16) * 7) * Math.cos((age - 0.16) * 30);
    return [1 + 0.35 * w, 1 - 0.3 * w];
  }

  /** V2.2 the authored sprites (js/v9/fx-face-cam-art.js), as images once they have decoded (none in Node: the drawn fallbacks) */
  let ART = null;
  function art() {
    if (ART) return ART.ok ? ART : null;
    const src = root.VTFaceCamArt, Img = root.Image;
    if (!src || typeof Img !== 'function') { ART = { ok: false }; return null; }
    ART = { ok: false, horn: [], yaws: src.horn.yaws, root: src.horn.root, tip: src.horn.tip || [0.5, 0.1], halo: null, left: src.horn.src.length + 1 };
    const done = () => { if (--ART.left === 0) ART.ok = true; };
    const load = (u) => { const im = new Img(); im.onload = done; im.onerror = () => {}; im.src = u; return im; };
    ART.horn = src.horn.src.map(load); ART.halo = load(src.halo.src);
    return null;
  }

  function create(opts) {
    const o = opts || {}, T = Object.assign({}, DEF_TINT, o.tint || {});
    if (o.canvas) MAKE = o.canvas;
    const SP = {};      // sprites, made on first draw (a page with no canvas has none: the tests run the logic only)
    const S = { A: null, live: [], parts: [], held: {}, charge: 0, talking: false, fxc: null, bl: null, n: 0, lastT: null, rnd: 1234567 };
    const rnd = () => { S.rnd = (S.rnd * 1664525 + 1013904223) >>> 0; return S.rnd / 4294967296; };

    // ---------------------------------------------------------------- where everything sits on his face
    function face(lm, to, W, H, mat) {
      if (!lm || lm.length < 468 * 3) { S.A = null; return null; }
      const map = typeof to === 'function' ? to : (u, v) => [u * W, v * H];
      const P = (i) => map(lm[i * 3], lm[i * 3 + 1]);
      const avg = (ids) => { let x = 0, y = 0; for (const i of ids) { const p = P(i); x += p[0]; y += p[1]; } return [x / ids.length, y / ids.length]; };
      const iris = lm.length >= 474 * 3;
      // eyeBlinkLeft is the eye on the 263 side (iris 473), eyeBlinkRight the 33 side (iris 468): measured on his recording
      const eyeL = iris ? P(473) : avg([362, 263, 386, 374]), eyeR = iris ? P(468) : avg([33, 133, 159, 145]);
      const cL = P(263), cR = P(33), unit = Math.max(6, Math.hypot(cL[0] - cR[0], cL[1] - cR[1]));
      const chin = P(152), brow = P(10);
      let ux = brow[0] - chin[0], uy = brow[1] - chin[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;      // "up" on his face, on the page
      const rx = -uy, ry = ux;                                       // "his right-hand side on the page" (perpendicular)
      const mouth = avg([13, 14]), nose = P(1), mid = avg([234, 454]);
      const fwd = [(nose[0] - mid[0]) / unit, (nose[1] - mid[1]) / unit];      // the nose's lead over the cheeks: where his face points
      let yaw = 0, pitch = 0;
      if (mat && mat.length >= 16) { yaw = Math.atan2(mat[8], mat[10]); pitch = Math.asin(clamp(-mat[9], -1, 1)); }
      const top = [brow[0] + ux * unit * 0.55, brow[1] + uy * unit * 0.55];
      const p0 = P(13), p1 = P(14), open = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) / unit;
      S.A = {
        eyeL, eyeR, unit, up: [ux, uy], side: [rx, ry], mouth, open, mouthW: Math.hypot(P(61)[0] - P(291)[0], P(61)[1] - P(291)[1]),
        lidL: P(374), lidR: P(145), cheekL: P(425), cheekR: P(205), hornL: P(332), hornR: P(103), brow, top, chin, fwd, yaw, pitch,
        roll: Math.atan2(ry, rx), W: W || 1080, H: H || 1920,
      };
      return S.A;
    }

    // ---------------------------------------------------------------- what fires
    function event(e) {
      if (!e || !e.fx || e.fx === 'none') return;
      if (e.phase === 'start' && e.fx === 'laserEyes') { S.charge = 0.01; return; }
      if (e.phase === 'cancel') { if (e.fx === 'laserEyes') S.charge = 0; return; }
      if (e.phase !== 'fire') return;
      if (e.fx === 'laserEyes') S.charge = 0;
      const side = e.gesture === 'winkLeft' ? 'L' : e.gesture === 'winkRight' ? 'R' : '';
      S.live.push({ fx: e.fx, gesture: e.gesture, side, t0: null, secs: SECS[e.fx] || 1.2, seed: rnd() * 1000 });
      if (S.live.length > 24) S.live.splice(0, S.live.length - 24);
    }
    function levels(lv, talking) { S.held = lv || {}; S.talking = !!talking; if (lv && lv.longBlink > 0 && S.charge > 0) S.charge = lv.longBlink; }

    // ---------------------------------------------------------------- particles (moved in page px, sized in his units)
    function emit(x, y, vx, vy, life, size, kind, drag, lift) {
      if (S.parts.length > 900) return;
      S.parts.push({ x, y, vx, vy, life, age: 0, size, kind, drag: drag || 0, lift: lift || 0, spin: rnd() * TAU });
    }
    function stepParts(dt) {
      let n = 0;
      for (const p of S.parts) {
        p.age += dt; if (p.age >= p.life) continue;
        const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.lift * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        S.parts[n++] = p;
      }
      S.parts.length = n;
    }

    // ---------------------------------------------------------------- drawing helpers (g: the effects canvas, additive)
    function blob(g, img, x, y, r, a) { if (!img || !(a > 0.004) || !(r > 0.3)) return; g.globalAlpha = Math.min(1, a); g.drawImage(img, x - r, y - r, 2 * r, 2 * r); }
    function fireCol(k) {      // particle age 0..1 -> the fire's sprite (white-hot -> orange -> crimson -> deep)
      return k < 0.12 ? SP.hot : k < 0.35 ? SP.ember : k < 0.7 ? SP.body : SP.deep;
    }
    function textBadge(g0, txt, x, y, s, rot, a, bg, fg, rim, pop) {
      const q = pop || [1, 1], g = S.out || g0;      // a solid sticker: straight onto the page (the additive layer would wash it out)
      g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; g.translate(x, y); g.rotate(rot); g.scale(s * q[0], s * q[1]);
      g.font = '900 64px "Oxanium", "Chakra Petch", "Arial Black", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(txt).width + 64, h = 98;
      g.shadowColor = 'rgba(255,30,30,0.9)'; g.shadowBlur = 30;
      g.fillStyle = bg; roundRect(g, -w / 2, -h / 2, w, h, 18); g.fill();
      g.shadowBlur = 0; g.lineWidth = 6; g.strokeStyle = rim; roundRect(g, -w / 2, -h / 2, w, h, 18); g.stroke();
      g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.55)'; roundRect(g, -w / 2 + 9, -h / 2 + 9, w - 18, h - 18, 11); g.stroke();
      g.fillStyle = fg; g.fillText(txt, 0, 4);
      g.restore();
    }
    function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

    // ---------------------------------------------------------------- the effects
    const DRAW = {
      fireBreath(g, A, e, age, k, dt) {
        // THE ROAR: a shockwave thrown off his mouth as it fires (two rings + a burst of shards), then the jet: flipbook flames
        // poured down and forward out of his mouth, sparks riding it, a white-hot throat; more while he holds the roar
        const u = A.unit, open = clamp((A.open - 0.05) / 0.3, 0.35, 1.2), m = A.mouth;
        let dx = -A.up[0] * 0.75 + A.fwd[0] * 2.2, dy = -A.up[1] * 0.75 + A.fwd[1] * 2.2; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        for (let i = 0; i < 2; i++) {
          const a = age - i * 0.1; if (a <= 0 || a > 0.7 || !SP.ring) continue;
          const r = u * (0.6 + 6.5 * ss(0, 0.7, a) ** 0.7), al = (1 - ss(0.15, 0.7, a)) * k * (i ? 0.6 : 1);
          g.globalAlpha = al; g.save(); g.translate(m[0], m[1]); g.rotate(A.roll); g.scale(1, 0.82); g.drawImage(SP.ring, -r, -r, 2 * r, 2 * r); g.restore();
        }
        if (age < 0.05 && !e.burst) { e.burst = 1; for (let i = 0; i < 26; i++) { const a = rnd() * TAU, sp = u * (8 + 8 * rnd()); emit(m[0], m[1], Math.cos(a) * sp, Math.sin(a) * sp * 0.85, 0.35 + 0.2 * rnd(), u * (0.1 + 0.08 * rnd()), 1, 4, 0); } }
        const rate = 120 * k * open;
        for (let i = 0, n = Math.round(rate * dt + rnd()); i < n; i++) {
          const a = (rnd() - 0.5) * 0.6, sp = u * (5 + 4 * rnd()), c = Math.cos(a), sn = Math.sin(a);
          emit(m[0] + (rnd() - 0.5) * u * 0.25, m[1] + (rnd() - 0.5) * u * 0.12, (dx * c - dy * sn) * sp, (dx * sn + dy * c) * sp, 0.5 + 0.3 * rnd(), u * (0.28 + 0.18 * rnd()), 0, 1.6, u * 9);
          if (rnd() < 0.35) emit(m[0], m[1], (dx * c - dy * sn) * sp * 1.4, (dx * sn + dy * c) * sp * 1.4, 0.4, u * 0.08, 1, 1, u * 4);
        }
        blob(g, SP.hot, m[0], m[1], u * (0.5 + 0.25 * open) * (0.9 + 0.2 * rnd()), 0.95 * k);
        blob(g, SP.body, m[0], m[1], u * 1.7, 0.55 * k);
        return 3;
      },
      laserEyes(g, A, e, age, k) {
        // LASER EYES, AT THE CAMERA: from each eye a beam that comes TOWARD the viewer (a cone that opens as it nears us: narrow
        // at the eye, wide at the end), rings rushing down it (the tunnel), a white-hot core, a flare on the eye, sparks thrown
        // off; it leans where he turns his head (the nose's sideways lead) and fans a little out of each eye
        const u = A.unit, flick = 0.86 + 0.14 * Math.sin(age * 90 + e.seed), grow = ss(0, 0.14, age);
        const lat = A.fwd[0] * A.side[0] + A.fwd[1] * A.side[1];
        let n = 0;
        for (const [eye, sgn] of [[A.eyeL, 1], [A.eyeR, -1]]) {
          const sx = lat * 2.5 + sgn * 0.35;
          let dx = A.side[0] * sx + A.up[0] * 0.08, dy = A.side[1] * sx + A.up[1] * 0.08; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
          const nx = -dy, ny = dx, len = u * 9 * grow, w0 = u * 0.12, w1 = u * 2.6 * grow;
          const P = (d, w) => [eye[0] + dx * d + nx * w, eye[1] + dy * d + ny * w];
          // the cone (two layers: a wide crimson body, a hot inner core), fading toward us
          for (const [wm, stops] of [[1, [[0, 'rgba(255,200,180,0.9)'], [0.35, 'rgba(255,40,30,0.55)'], [1, 'rgba(255,20,24,0)']]], [0.3, [[0, 'rgba(255,255,250,1)'], [0.5, 'rgba(255,150,120,0.7)'], [1, 'rgba(255,60,40,0)']]]]) {
            const a0 = P(0, w0 * wm), b0 = P(0, -w0 * wm), a1 = P(len, w1 * wm), b1 = P(len, -w1 * wm);
            const gr = g.createLinearGradient(eye[0], eye[1], eye[0] + dx * len, eye[1] + dy * len); for (const [o2, c] of stops) gr.addColorStop(o2, c);
            g.globalAlpha = k * flick; g.fillStyle = gr; g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); g.lineTo(b0[0], b0[1]); g.closePath(); g.fill();
          }
          // the tunnel: rings rushing down the beam toward us, growing with it
          if (SP.ring) for (let j = 0; j < 4; j++) {
            const f = (age * 2.4 + j / 4 + e.seed) % 1, d = len * f, wr = w0 + (w1 - w0) * f;
            g.globalAlpha = k * Math.sin(f * Math.PI) * 0.8; g.save(); g.translate(eye[0] + dx * d, eye[1] + dy * d); g.rotate(Math.atan2(dy, dx)); g.scale(0.32, 1); g.drawImage(SP.ring, -wr * 1.1, -wr * 1.1, wr * 2.2, wr * 2.2); g.restore();
          }
          blob(g, SP.body, eye[0], eye[1], u * 1.4, 0.85 * k); blob(g, SP.hot, eye[0], eye[1], u * 0.45, k);
          if (SP.star) { g.globalAlpha = k; g.save(); g.translate(eye[0], eye[1]); g.rotate(A.roll + age * 2.5 * sgn); const st = u * (1.2 + 0.5 * (age < 0.12 ? 1 - age / 0.12 : 0) * 3); g.drawImage(SP.star, -st, -st, 2 * st, 2 * st); g.restore(); }
          for (let i = 0; i < 2; i++) if (rnd() < 0.8) { const f = 0.15 + 0.85 * rnd(), side = (rnd() - 0.5) * 2, q = P(len * f, (w0 + (w1 - w0) * f) * side), sp = u * (3 + 5 * rnd()); emit(q[0], q[1], (dx * 0.6 + nx * side) * sp, (dy * 0.6 + ny * side) * sp, 0.3 + 0.2 * rnd(), u * (0.08 + 0.06 * f), 1, 3, -u * 2); }
          n += 3;
        }
        return n;
      },
      sparkleTears(g, A, e, age, k, dt) {
        const u = A.unit;
        for (const lid of [A.lidL, A.lidR]) {
          if (rnd() < 14 * dt * k) emit(lid[0] + (rnd() - 0.5) * u * 0.3, lid[1] + u * 0.05, -A.up[0] * u * 0.6, -A.up[1] * u * 0.6, 1.1, u * (0.1 + 0.06 * rnd()), 2, 0.5, -u * 2.4);
          if (rnd() < 10 * dt * k) emit(lid[0] + (rnd() - 0.5) * u * 1.2, lid[1] + (rnd() - 0.2) * u * 0.9, 0, -u * 0.2, 0.5, u * (0.18 + 0.18 * rnd()), 3, 1, 0);
          blob(g, SP.chrome, lid[0], lid[1] + u * 0.08, u * 0.55, 0.35 * k);
        }
        for (const ch of [A.cheekL, A.cheekR]) blob(g, SP.body, ch[0], ch[1], u * 0.9, 0.22 * k * (0.8 + 0.2 * Math.sin(age * 6)));
        return 4;
      },
      halo(g, A, e, age, k, dt, au) {
        const AR = art();
        if (AR && S.out) {      // V2.2: the authored chrome / crimson ring (Blender), dropping on, its glow and glints added over it
          const u = A.unit, c = A.top, drop = ss(0, 0.25, age), y0 = -u * 1.2 * (1 - drop), beat = au ? 0.25 * (au.kick || 0) : 0;
          const w = u * 2.9 * (0.75 + 0.25 * Math.cos(A.yaw)), h = w * 0.5 * (0.8 + 0.6 * Math.abs(Math.sin(A.pitch + 0.25)));
          const px = c[0] + A.up[0] * (u * 0.35 - y0), py = c[1] + A.up[1] * (u * 0.35 - y0);
          const o = S.out; o.save(); o.globalCompositeOperation = 'source-over'; o.globalAlpha = Math.min(1, k * 1.2); o.translate(px, py); o.rotate(A.roll); o.drawImage(AR.halo, -w / 2, -h / 2, w, h); o.restore();
          g.save(); g.translate(px, py); g.rotate(A.roll);
          for (let i = 0; i < 3; i++) { const a = age * 2.2 + i * TAU / 3, x = Math.cos(a) * w * 0.42, y = Math.sin(a) * h * 0.3; if (SP.star) { g.globalAlpha = k * (0.55 + 0.45 * Math.sin(a)); g.drawImage(SP.star, x - u * 0.5, y - u * 0.5, u, u); } }
          g.restore();
          blob(g, SP.body, px, py, w * 0.55, (0.22 + beat) * k);
          if (rnd() < 18 * dt * k) { const a = rnd() * TAU; emit(px + Math.cos(a) * w * 0.42, py + Math.sin(a) * h * 0.3, 0, u * 0.6, 0.9, u * 0.07, 1, 0.5, 0); }
          return 2;
        }
        const u = A.unit, c = A.top, rx = u * 1.25 * (0.75 + 0.25 * Math.cos(A.yaw)), ry = u * (0.22 + 0.25 * Math.abs(Math.sin(A.pitch + 0.25)));
        const drop = ss(0, 0.25, age), y0 = -u * 1.2 * (1 - drop), beat = au ? 0.2 * (au.kick || 0) : 0;
        g.save(); g.translate(c[0] + A.up[0] * (u * 0.35 - y0), c[1] + A.up[1] * (u * 0.35 - y0)); g.rotate(A.roll);
        for (const [w, col, a] of [[u * 0.5, '255,40,36', 0.22], [u * 0.22, '255,120,90', 0.45], [u * 0.08, '235,232,228', 0.95], [u * 0.03, '255,255,255', 1]]) {
          g.globalAlpha = 1; g.strokeStyle = `rgba(${col},${(a * k * (1 + beat)).toFixed(3)})`; g.lineWidth = w; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.stroke();
        }
        for (let i = 0; i < 3; i++) {      // glints running round the ring
          const a = age * 2.2 + i * TAU / 3, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
          if (SP.star) { g.globalAlpha = k * (0.55 + 0.45 * Math.sin(a)); g.drawImage(SP.star, x - u * 0.5, y - u * 0.5, u, u); }
        }
        g.restore();
        if (rnd() < 18 * dt * k) { const a = rnd() * TAU; emit(c[0] + A.up[0] * u * 0.35 + Math.cos(a) * rx, c[1] + A.up[1] * u * 0.35 + Math.sin(a) * ry, 0, u * 0.6, 0.9, u * 0.07, 1, 0.5, 0); }
        return 1;
      },
      horns(g, A, e, age, k, dt) {
        const AR = art();
        if (AR && S.out) {      // V2.2: the authored horn (Meshy -> Blender), the right one mirrored for the left, picked by his head turn
          const u = A.unit, grow = ss(0, 0.35, age) * k, deg = A.yaw * 180 / Math.PI;
          let n = 0;
          for (const [base, sgn] of [[A.hornL, 1], [A.hornR, -1]]) {
            const yaw = clamp(deg * sgn, -40, 40), idx = Math.round((yaw + 40) / 20), img = AR.horn[idx];
            const hgt = u * 2.9 * (0.35 + 0.65 * grow), wid = hgt * 0.8, rx = AR.root[0] * wid, ry = AR.root[1] * hgt;
            const o = S.out; o.save(); o.globalCompositeOperation = 'source-over'; o.globalAlpha = Math.min(1, grow * 1.3);
            o.translate(base[0] - A.up[0] * u * 0.08, base[1] - A.up[1] * u * 0.08); o.rotate(A.roll + sgn * 0.12); o.scale(sgn, 1);
            o.drawImage(img, -rx, -ry, wid, hgt); o.restore();
            // the tip, in the page (the art file says where it sits in the sprite)
            const tx = (AR.tip[0] - AR.root[0]) * wid * sgn, ty = (AR.tip[1] - AR.root[1]) * hgt, cr = Math.cos(A.roll + sgn * 0.12), sr = Math.sin(A.roll + sgn * 0.12);
            const tip = [base[0] - A.up[0] * u * 0.08 + tx * cr - ty * sr, base[1] - A.up[1] * u * 0.08 + tx * sr + ty * cr];
            blob(g, SP.body, tip[0], tip[1], u * 0.6, 0.8 * grow); blob(g, SP.hot, tip[0], tip[1], u * 0.16, grow);
            if (SP.flame) for (let j = 0; j < 2; j++) {
              const fr = SP.flame[Math.floor(age * 16 + j * 3 + e.seed) & 7], sz = u * (0.42 + 0.12 * j) * grow * (0.9 + 0.2 * Math.sin(age * 23 + j));
              g.globalAlpha = 0.95 * grow; g.save(); g.translate(tip[0], tip[1]); g.rotate(A.roll + (j - 0.5) * 0.25 + 0.1 * Math.sin(age * 9 + j)); g.drawImage(fr, -sz * 0.5, -sz * 1.4, sz, sz * 1.5); g.restore();
            }
            if (rnd() < 14 * dt * grow) emit(tip[0], tip[1], (rnd() - 0.5) * u, -u * 1.2, 0.8, u * 0.08, 1, 1, u * 1.5);
            n += 2;
          }
          return n;
        }
        // DEVIL HORNS: curved out of his forehead's sides, SHADED as a round horn (dark edges, a crimson body, a lit band on the
        // side the light comes from), ridged, a chrome rim on the lit edge, and flame licking off each tip (the flipbook)
        const u = A.unit, grow = ss(0, 0.35, age) * k;
        let n = 0;
        for (const [base, sgn] of [[A.hornL, 1], [A.hornR, -1]]) {
          const H = (a, b) => [base[0] + A.side[0] * sgn * a * u + A.up[0] * b * u, base[1] + A.side[1] * sgn * a * u + A.up[1] * b * u];
          const L = 1.25 * grow, root0 = H(-0.22, 0.05), root1 = H(0.24, 0.0), tip = H(0.34 + 0.1 * L, 0.2 + 1.05 * L), c0 = H(0.58, 0.45 * L), c1 = H(0.04, 0.55 * L);
          const q = (p0, c, p1, t) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]];
          const shape = () => { g.beginPath(); g.moveTo(root0[0], root0[1]); g.quadraticCurveTo(c1[0], c1[1], tip[0], tip[1]); g.quadraticCurveTo(c0[0], c0[1], root1[0], root1[1]); g.closePath(); };
          g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = Math.min(1, grow * 1.2);
          // round shading: across the horn's width (root0 -> root1), dark at both edges, crimson, a lit band toward the outer side
          const gr = g.createLinearGradient(root0[0], root0[1], root1[0], root1[1]);
          gr.addColorStop(0, 'rgb(20,3,4)'); gr.addColorStop(0.3, 'rgb(110,6,10)'); gr.addColorStop(0.62, 'rgb(230,40,34)'); gr.addColorStop(0.72, 'rgb(255,150,120)'); gr.addColorStop(0.85, 'rgb(150,10,14)'); gr.addColorStop(1, 'rgb(24,3,4)');
          g.fillStyle = gr; shape(); g.fill();
          // the length's light: dark at the root, hot at the tip (added on top)
          const gl = g.createLinearGradient((root0[0] + root1[0]) / 2, (root0[1] + root1[1]) / 2, tip[0], tip[1]); gl.addColorStop(0, 'rgba(0,0,0,0.55)'); gl.addColorStop(0.6, 'rgba(0,0,0,0)'); gl.addColorStop(1, 'rgba(255,120,80,0.6)');
          g.fillStyle = gl; shape(); g.fill();
          // ridges: rings round the horn, following its curve
          g.lineWidth = Math.max(1, u * 0.03); g.strokeStyle = 'rgba(20,2,3,0.7)';
          for (const t of [0.2, 0.38, 0.55, 0.7]) { const a = q(root0, c1, tip, t), b = q(root1, c0, tip, t), m2 = [(a[0] + b[0]) / 2 - A.up[0] * u * 0.04, (a[1] + b[1]) / 2 - A.up[1] * u * 0.04]; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(m2[0], m2[1], b[0], b[1]); g.stroke(); }
          // chrome on the lit edge only
          g.lineWidth = Math.max(1, u * 0.04); g.strokeStyle = 'rgba(236,232,228,0.85)'; g.beginPath(); g.moveTo(root1[0], root1[1]); g.quadraticCurveTo(c0[0], c0[1], tip[0], tip[1]); g.stroke();
          g.restore();
          // fire at the tip: flipbook flames flickering up off it, a hot point, embers
          blob(g, SP.body, tip[0], tip[1], u * 0.65, 0.85 * grow); blob(g, SP.hot, tip[0], tip[1], u * 0.18, grow);
          if (SP.flame) for (let j = 0; j < 2; j++) {
            const fr = SP.flame[Math.floor(age * 16 + j * 3 + e.seed) & 7], sz = u * (0.42 + 0.12 * j) * grow * (0.9 + 0.2 * Math.sin(age * 23 + j));
            g.globalAlpha = 0.95 * grow; g.save(); g.translate(tip[0], tip[1]); g.rotate(A.roll + (j - 0.5) * 0.25 + 0.1 * Math.sin(age * 9 + j)); g.drawImage(fr, -sz * 0.5, -sz * 1.4, sz, sz * 1.5); g.restore();
          }
          if (rnd() < 14 * dt * grow) emit(tip[0], tip[1], (rnd() - 0.5) * u, A.up[1] * -u * 1.2 - u * 0.4, 0.8, u * 0.08, 1, 1, u * 1.5);
          n += 2;
        }
        return n;
      },
      starWink(g, A, e, age, k) {
        const u = A.unit, eye = e.side === 'R' ? A.eyeR : A.eyeL, pop = ss(0, 0.08, age) * (1 - ss(0.45, 0.9, age));
        if (SP.star) { g.globalAlpha = pop; g.save(); g.translate(eye[0], eye[1]); g.rotate(A.roll + 0.4 + age); const s = u * (1.6 + 1.2 * ss(0, 0.2, age)); g.drawImage(SP.star, -s, -s, 2 * s, 2 * s); g.restore(); }
        g.globalAlpha = pop * 0.8; const sw = u * 4.5, sh = u * 0.09;
        g.save(); g.translate(eye[0], eye[1]); g.rotate(A.roll); const gr = g.createLinearGradient(-sw, 0, sw, 0);
        gr.addColorStop(0, 'rgba(255,40,30,0)'); gr.addColorStop(0.5, 'rgba(255,240,235,1)'); gr.addColorStop(1, 'rgba(255,40,30,0)'); g.fillStyle = gr; g.fillRect(-sw, -sh, 2 * sw, 2 * sh); g.restore();
        blob(g, SP.body, eye[0], eye[1], u * 1.1, pop * 0.7);
        if (age < 0.05) for (let i = 0; i < 10; i++) { const a = rnd() * TAU; emit(eye[0], eye[1], Math.cos(a) * u * 4, Math.sin(a) * u * 4, 0.45, u * 0.08, 1, 4, 0); }
        return 1;
      },
      bleh(g, A, e, age, k) {
        const u = A.unit, pop = popScale(age);
        const p = [A.mouth[0] + A.side[0] * u * 1.55 - A.up[0] * u * 0.5, A.mouth[1] + A.side[1] * u * 1.55 - A.up[1] * u * 0.5];
        textBadge(g, 'BLEH!', p[0], p[1], u / 120, A.roll - 0.2 + 0.08 * Math.sin(age * 9) * Math.exp(-age * 2), k, 'rgb(150,6,14)', '#fff', 'rgb(230,228,224)', pop);
        if (age < 0.05 && !e.burst) { e.burst = 1; for (let i = 0; i < 12; i++) { const a = rnd() * TAU; emit(p[0], p[1], Math.cos(a) * u * 5, Math.sin(a) * u * 5, 0.35, u * 0.07, 1, 5, 0); } }
        blob(g, SP.body, p[0], p[1], u * 1.2, 0.25 * k);
        return 1;
      },
      shockRing(g, A, e, age, k) {
        // MOUTH "O": three shockwave rings thrown off his mouth (the baked ring sprite: a white edge on a crimson body), a flash,
        // a ring of shards flung outward on the first frame
        const u = A.unit, m = A.mouth;
        if (SP.ring) for (let i = 0; i < 3; i++) {
          const a = age - i * 0.12; if (a <= 0) continue;
          const r = u * (0.5 + 4.6 * ss(0, 0.9, a) ** 0.75), al = (1 - ss(0.25, 1, a)) * k;
          g.globalAlpha = al; g.save(); g.translate(m[0], m[1]); g.rotate(A.roll); g.scale(1, 0.85); g.drawImage(SP.ring, -r, -r, 2 * r, 2 * r); g.restore();
        }
        if (age < 0.05 && !e.burst) { e.burst = 1; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + rnd() * 0.2, sp = u * (7 + 4 * rnd()); emit(m[0], m[1], Math.cos(a) * sp, Math.sin(a) * sp * 0.85, 0.4, u * 0.09, 1, 3.5, 0); } }
        blob(g, SP.hot, m[0], m[1], u * 0.6 * (1 - ss(0, 0.4, age)), k);
        return 3;
      },
      stampYes(g, A, e, age, k) { return stamp(g, A, age, k, 'YES!', 'rgb(16,14,14)', '#fff', 'rgb(255,40,36)', -1); },
      stampNope(g, A, e, age, k) { return stamp(g, A, age, k, 'NOPE', 'rgb(190,8,18)', '#fff', 'rgb(236,234,230)', 1); },
      wow(g, A, e, age, k) {
        const u = A.unit;
        textBadge(g, '!?', A.top[0] + A.up[0] * u * 0.9, A.top[1] + A.up[1] * u * 0.9, u / 110, A.roll, k, 'rgb(150,6,14)', '#fff', 'rgb(230,228,224)', popScale(age));
        return 1;
      },
    };
    function stamp(g, A, age, k, txt, bg, fg, rim, sgn) {
      const u = A.unit, sh = age < 0.3 ? Math.sin(age * 80) * u * 0.05 * (1 - age / 0.3) : 0, pop = popScale(age);
      const p = [A.top[0] + A.side[0] * sgn * u * 1.9 - A.up[0] * u * 0.4 + sh, A.top[1] + A.side[1] * sgn * u * 1.9 - A.up[1] * u * 0.4];
      textBadge(g, txt, p[0], p[1], u / 105, A.roll + sgn * 0.22, k * clamp01(age / 0.04), bg, fg, rim, pop);
      if (SP.ring && age < 0.4) { const r = u * (0.8 + 3 * ss(0.1, 0.4, age)); g.globalAlpha = (1 - ss(0.1, 0.4, age)) * k * 0.7; g.drawImage(SP.ring, p[0] - r, p[1] - r, 2 * r, 2 * r); }      // the landing's ring
      if (age < 0.06) for (let i = 0; i < 14; i++) { const a = rnd() * TAU; emit(p[0], p[1], Math.cos(a) * u * 6, Math.sin(a) * u * 6, 0.4, u * 0.07, 1, 5, 0); }
      return 1;
    }
    function drawParts(g) {
      for (const p of S.parts) {
        const k = p.age / p.life;
        if (p.kind === 0) {      // fire: a flipbook flame, its tip along its flight, played through as it ages; a soft colour body under it
          const a = (1 - k) * (k < 0.1 ? k * 10 : 1);
          blob(g, fireCol(k), p.x, p.y, p.size * (1.1 + 2 * k), a * 0.55);
          if (SP.flame && k < 0.8) { const fr = SP.flame[Math.floor(k * 8 + p.spin) & 7], sz = p.size * (1.6 + 2.4 * k); g.globalAlpha = a * 0.9; g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 2); g.drawImage(fr, -sz * 0.5, -sz * 0.9, sz, sz * 1.5); g.restore(); }
        } else if (p.kind === 1) {      // a spark: a shard stretched along its flight
          const v = Math.hypot(p.vx, p.vy), l = Math.max(p.size * 2, Math.min(p.size * 14, v * 0.035));
          if (SP.shard) { g.globalAlpha = 1 - k; g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(p.vy, p.vx)); g.drawImage(SP.shard, -l * 0.6, -p.size * 0.5, l, p.size); g.restore(); }
          else blob(g, SP.hot, p.x, p.y, p.size * (1 - 0.5 * k), 1 - k);
        }
        else if (p.kind === 2) { blob(g, SP.chrome, p.x, p.y, p.size * 1.6, (1 - k) * 0.8); blob(g, SP.hot, p.x, p.y, p.size * 0.6, 1 - k); }      // a tear drop
        else if (p.kind === 3 && SP.star) { g.globalAlpha = Math.sin(k * Math.PI); g.drawImage(SP.star, p.x - p.size, p.y - p.size, 2 * p.size, 2 * p.size); }      // a twinkle
      }
    }
    /** THE BEAT, AT THE EDGES: a soft crimson vignette breathing in from the picture's four sides with the kick. Never on or
     *  round his face (the owner: an outline round his face "would be stupid"). */
    //  Drawn straight onto the page AFTER the bloom (the bloom would double it): a thin band (<= 4 % of the short side) at a peak
    //  alpha of 0.3. The card has an on / off switch (default on).
    const PULSE = { alpha: 0.3, depth: 0.022, grow: 0.018 };
    function edgePulse(g, W, H, au) {
      if (!au) return 0;
      const beat = clamp01(0.2 * (au.level || 0) + 0.8 * (au.kick || 0) + 0.2 * (au.beat || 0));
      if (beat < 0.05) return 0;
      const d = Math.min(W, H) * (PULSE.depth + PULSE.grow * beat), a = PULSE.alpha * beat;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
      for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 0, d, 0, 0, W, d], [0, H, 0, H - d, 0, H - d, W, d], [0, 0, d, 0, 0, 0, d, H], [W, 0, W - d, 0, W - d, 0, d, H]]) {
        const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(255,24,28,${a.toFixed(3)})`); gr.addColorStop(1, 'rgba(255,24,28,0)');
        g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(rx, ry, rw, rh);
      }
      g.restore();
      return 1;
    }

    function draw(ctx, t, au, opt) {
      const A = S.A, dt = S.lastT === null ? 1 / 60 : clamp(t - S.lastT, 0, 0.1); S.lastT = t;
      stepParts(dt);
      const pulseOn = !opt || opt.pulse !== false;
      if (!A || !ctx) return 0;
      if (!S.live.length && !S.parts.length && !(S.charge > 0) && !(pulseOn && au)) return 0;
      const W = ctx.canvas.width, H = ctx.canvas.height;
      if (!SP.hot) { SP.hot = sprite([255, 236, 220], 1); SP.body = sprite(T.body); SP.deep = sprite(T.deep, 0); SP.ember = sprite(T.ember); SP.chrome = sprite(T.chrome, 0.8); SP.star = star(); SP.flame = flameFrames(); SP.shard = shard(); SP.ring = ringSprite(); }
      if (!S.fxc || S.fxc.width !== W || S.fxc.height !== H) { S.fxc = canvas(W, H); S.bl = canvas(Math.max(1, W >> 2), Math.max(1, H >> 2)); }
      if (!S.fxc) return 0;
      const g = S.fxc.getContext('2d'); S.out = ctx;      // solids (horns, halo, stickers) go straight on the page, under the light
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
      let n = 0;
      if (S.charge > 0) {      // the long blink, charging: light gathers in his eyes
        const c = clamp01(S.charge);
        for (const eye of [A.eyeL, A.eyeR]) { blob(g, SP.body, eye[0], eye[1], A.unit * (0.5 + 0.9 * c), 0.5 + 0.5 * c); blob(g, SP.hot, eye[0], eye[1], A.unit * 0.25 * c, c); if (rnd() < 0.5) { const a = rnd() * TAU, r = A.unit * 1.4; emit(eye[0] + Math.cos(a) * r, eye[1] + Math.sin(a) * r, -Math.cos(a) * r * 2.5, -Math.sin(a) * r * 2.5, 0.38, A.unit * 0.06, 1, 0, 0); } }
        n++;
      }
      let keep = 0;
      for (const e of S.live) {
        if (e.t0 === null) e.t0 = t;
        const hold = HOLDS[e.fx] && S.held[HOLDS[e.fx]] >= 1;
        if (hold) e.t0 = Math.max(e.t0, t - Math.min(e.secs * 0.6, t - e.t0));      // still held: it stays up (its age stops before its fade)
        const age = t - e.t0; if (age > e.secs) continue;
        const k = 1 - ss(e.secs - 0.35, e.secs, age);
        const f = DRAW[e.fx]; if (f) { g.save(); n += f(g, A, e, age, k, dt, au) || 0; g.restore(); g.globalCompositeOperation = 'lighter'; }
        S.live[keep++] = e;
      }
      S.live.length = keep;
      S.out = null; drawParts(g); n += S.parts.length;
      const pn = pulseOn ? edgePulse(ctx, W, H, au) : 0;      // straight onto the page, no bloom
      if (!n) return pn;
      // bloom: a quarter-size copy, blurred, added back wide; then the sharp light
      const b = S.bl.getContext('2d'); b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, S.bl.width, S.bl.height);
      b.filter = 'blur(' + Math.max(2, Math.round(W / 180)) + 'px)'; b.drawImage(S.fxc, 0, 0, S.bl.width, S.bl.height); b.filter = 'none';
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; ctx.drawImage(S.bl, 0, 0, W, H); ctx.globalAlpha = 1; ctx.drawImage(S.fxc, 0, 0); ctx.restore();
      S.n = n;
      return n;
    }

    return { face, event, levels, draw, busy: () => S.live.length > 0 || S.parts.length > 0 || S.charge > 0, anchors: () => S.A, live: () => S.live.map((e) => e.fx), parts: () => S.parts.length };
  }
  return { create, SECS, HOLDS };
});
