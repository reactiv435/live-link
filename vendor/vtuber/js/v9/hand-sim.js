// V9 HANDS: SIMULATED hands, for the demo and for measuring the gesture reader. Pure UMD.
// A jointed hand (21 points, the hand model's own order) is posed by a few numbers (finger curls, the thumb, turn, size,
// place) and written the way the tracker sends a hand: { handed, score, lm: 63 picture numbers, world: 63 metres }.
// A SCRIPT is a list of keys per hand; between keys every number eases (no straight lines, no constant speeds) and a
// small sway is laid on top, so it moves like a hand and not like a robot. NOT his real hands: nothing here has seen a camera.
//
//   VTHandSim.hand({ side: 1 | -1, x, y, scale, curl: [i, m, r, p], thumb: [open, fist, pinch], roll, yaw, pitch }, aspect)
//   VTHandSim.play(script, t, { face: { x, y, w }, aspect, rnd, noise })  -> [hand, hand]
//   VTHandSim.DEMO = { seconds, keys, labels }      // the 25 s demo: every gesture in turn
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHandSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const D = Math.PI / 180, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  // a right hand, palm to the camera, fingers up; x = picture right, y = up, z = towards the camera; unit = wrist to middle knuckle
  const FINGERS = [
    { base: [0.28, 0.93, 0], len: [0.42, 0.26, 0.20], fan: 11 }, { base: [0.03, 1.0, 0], len: [0.47, 0.30, 0.21], fan: 1 },
    { base: [-0.21, 0.94, 0], len: [0.43, 0.28, 0.20], fan: -9 }, { base: [-0.42, 0.81, 0], len: [0.33, 0.20, 0.18], fan: -22 },
  ];
  const THUMB = {
    open: [[0.28, 0.20, 0.06], [0.56, 0.36, 0.10], [0.78, 0.52, 0.12], [0.93, 0.68, 0.12]],
    fist: [[0.26, 0.22, 0.10], [0.44, 0.48, 0.30], [0.28, 0.70, 0.42], [0.06, 0.78, 0.42]],
  };
  const PALM_M = 0.095;

  function local(curl, thumb) {
    const P = new Array(21); P[0] = [0, 0, 0];
    FINGERS.forEach((f, k) => {
      const c = clamp(curl[k], 0, 1.1), a = [c * 85 * D, c * 185 * D, c * 250 * D], sf = Math.sin(f.fan * D), cf = Math.cos(f.fan * D);
      let p = f.base.slice(); P[5 + k * 4] = p;
      for (let j = 0; j < 3; j++) { const ca = Math.cos(a[j]), sa = Math.sin(a[j]); p = [p[0] + f.len[j] * sf * ca, p[1] + f.len[j] * cf * ca, p[2] + f.len[j] * sa]; P[6 + k * 4 + j] = p; }
    });
    const tip = P[8], pin = [[0.27, 0.22, 0.08], [0.46, 0.46, 0.22], null, [tip[0] + 0.035, tip[1] - 0.03, tip[2] + 0.02]];
    pin[2] = [(pin[1][0] + pin[3][0]) / 2 + 0.06, (pin[1][1] + pin[3][1]) / 2 - 0.02, (pin[1][2] + pin[3][2]) / 2 + 0.04];
    const w = thumb || [1, 0, 0], sum = (w[0] + w[1] + w[2]) || 1;
    for (let j = 0; j < 4; j++) { const o = [0, 0, 0]; for (let q = 0; q < 3; q++) { o[q] = (THUMB.open[j][q] * w[0] + THUMB.fist[j][q] * w[1] + pin[j][q] * w[2]) / sum; } P[1 + j] = o; }
    return P;
  }

  /** one posed hand as the tracker would send it */
  function hand(h, aspect) {
    const P = local(h.curl || [0, 0, 0, 0], h.thumb), sd = h.side >= 0 ? 1 : -1;
    const cr = Math.cos(h.roll || 0), sr = Math.sin(h.roll || 0), cy = Math.cos(h.yaw || 0), sy = Math.sin(h.yaw || 0), cp = Math.cos(h.pitch || 0), sp = Math.sin(h.pitch || 0);
    const lm = new Array(63), world = new Array(63), s = h.scale;
    let wz = 0;
    for (let i = 0; i < 21; i++) {
      let x = P[i][0] * sd, y = P[i][1] - 0.55, z = P[i][2];
      let t = y * cp - z * sp; z = y * sp + z * cp; y = t;                 // pitch: about x
      t = x * cy + z * sy; z = -x * sy + z * cy; x = t;                     // yaw: about the forearm (this is the twist)
      t = x * cr - y * sr; y = x * sr + y * cr; x = t;                      // roll: in the picture
      if (i === 0) wz = z;
      lm[i * 3] = h.x + s * x / aspect; lm[i * 3 + 1] = h.y - s * y; lm[i * 3 + 2] = -s * (z - wz) / aspect;
      world[i * 3] = x * PALM_M; world[i * 3 + 1] = -y * PALM_M; world[i * 3 + 2] = -z * PALM_M;
    }
    return { handed: sd > 0 ? 'Right' : 'Left', score: h.score === undefined ? 0.9 : h.score, lm, world };
  }

  const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  const NUM = ['u', 'v', 's', 'roll', 'yaw', 'pitch', 'on', 'orb'];
  const REST = { u: 0, v: 3.2, s: 0.42, c: [0.35, 0.4, 0.45, 0.5], th: [1, 0, 0], roll: 0, yaw: 0, pitch: 0, on: 0, orb: 0, orf: 1 };
  /** the value of one hand's keys at time t: each key = { t, ...numbers } and holds what it does not name from the key before */
  function at(keys, t) {
    let a = null, b = null; const full = [];
    let cur = Object.assign({}, REST, { c: REST.c.slice(), th: REST.th.slice() });
    for (const k of keys) { cur = Object.assign({}, cur, k, { c: (k.c || cur.c).slice(), th: (k.th || cur.th).slice() }); full.push(cur); }
    for (let i = 0; i < full.length; i++) { if (full[i].t <= t) a = full[i]; else { b = full[i]; break; } }
    if (!a) return full[0]; if (!b) return a;
    const f = smoother(clamp((t - a.t) / Math.max(1e-6, b.t - a.t), 0, 1)), o = { c: [], th: [] };
    for (const n of NUM) o[n] = a[n] + (b[n] - a[n]) * f;
    o.orf = a.orf; o.orm = a.orm || 0;                                           // (DEC 9: a circle the hand draws: `orb` face widths wide, `orf` turns a second)
    for (let i = 0; i < 4; i++) o.c[i] = a.c[i] + (b.c[i] - a.c[i]) * f;
    for (let i = 0; i < 3; i++) o.th[i] = a.th[i] + (b.th[i] - a.th[i]) * f;
    return o;
  }

  /** the two hands of a script at time t. face = where his face is in the picture ({ x, y, w } in picture units, w = its width as a part of the picture HEIGHT) */
  function play(script, t, o) {
    const face = o.face, asp = o.aspect, out = [], rnd = o.rnd || Math.random, noise = o.noise || 0, sway = o.sway === undefined ? 1 : o.sway;
    const gauss = () => { let a = 0; for (let i = 0; i < 4; i++) a += rnd(); return (a - 2) * 1.73; };
    for (const [key, sd] of [['R', 1], ['L', -1]]) {
      const k = at(script.keys[key], t); if (!(k.on > 0.5)) continue;
      if (k.orb) { const th = 2 * Math.PI * (k.orf || 1) * t * sd; if (k.orm === 8) { k.u += k.orb * 1.25 * Math.sin(th); k.v += k.orb * 0.6 * Math.sin(2 * th); } else { k.u += k.orb * Math.cos(th); k.v += k.orb * Math.sin(th); } }      // (orm 8: a figure-8)
      const ph = sd > 0 ? 0 : 1.9;
      const h = hand({
        side: sd,
        x: face.x + (k.u + sway * 0.035 * Math.sin(t * 1.3 + ph) + sway * 0.02 * Math.sin(t * 2.9 + ph * 2)) * face.w / asp,
        y: face.y + (k.v + sway * 0.04 * Math.sin(t * 1.1 + 1 + ph) + sway * 0.015 * Math.sin(t * 3.3 + ph)) * face.w,
        scale: k.s * face.w * (1 + sway * 0.012 * Math.sin(t * 0.9 + ph)),
        curl: k.c.map((c, i) => c + sway * 0.03 * Math.sin(t * 1.7 + i + ph)), thumb: k.th,
        roll: k.roll + sway * 0.05 * Math.sin(t * 0.8 + ph), yaw: k.yaw + sway * 0.06 * Math.sin(t * 1.05 + ph), pitch: k.pitch + sway * 0.05 * Math.sin(t * 0.7 + 2 + ph),
      }, asp);
      if (noise) { for (let i = 0; i < 63; i++) { h.lm[i] += gauss() * noise * (i % 3 === 2 ? 2.5 : 1) / (i % 3 === 0 ? asp : 1); h.world[i] += gauss() * noise * 0.6; } h.score = clamp(0.9 + gauss() * 0.04, 0.5, 1); }
      out.push(h);
    }
    return out;
  }

  // ---------------------------------------------------------------- pose shorthands (the numbers a key can carry)
  const OPEN = { c: [0.04, 0.03, 0.05, 0.08], th: [1, 0, 0] }, RELAX = { c: [0.30, 0.34, 0.38, 0.42], th: [1, 0, 0] }, CLAW = { c: [0.30, 0.33, 0.35, 0.36], th: [1, 0, 0] };
  const FIST = { c: [1, 1, 1, 1], th: [0, 1, 0] }, PINCH = { c: [0.52, 0.12, 0.10, 0.12], th: [0, 0, 1] }, POINT = { c: [0.02, 0.98, 1, 1], th: [0.25, 0.75, 0] };
  // places are in FACE WIDTHS from the middle of his face: u = to the picture's right, v = down. His right hand is on the picture's left.
  const K = (t, pose, more) => Object.assign({ t }, pose, more);

  /** the demo: 25 s, each gesture in turn (the labels name them) */
  const DEMO = {
    seconds: 25,
    labels: [
      [1.3, 3.7, 'TWO HANDS UP', 'the galaxy appears between them'], [3.7, 6.5, 'SPREAD YOUR HANDS', 'it grows and shrinks'],
      [6.5, 10.1, 'PINCH', 'catch it, drag it, throw it'], [10.1, 12.7, 'FIST', 'charge it (the music adds charge)'],
      [12.7, 14.3, 'PALM PUSH', 'blast the particles out'], [14.3, 16.7, 'PALM PULL', 'magnetize them back to your hands'],
      [16.7, 19.1, 'POINT', 'a stream from your fingertip'], [19.1, 21.3, 'TWIST', 'reverse the spin'],
      [21.3, 23.2, 'ONE HAND', 'it orbits your hand'], [23.2, 24.8, 'THE DROP', 'the music fires a burst'],
    ],
    keys: {
      R: [
        K(0, RELAX, { u: -1.0, v: 3.0, s: 0.54, on: 0, roll: 0.25, yaw: 0.2, pitch: 0.1 }),
        K(0.5, RELAX, { on: 1, v: 2.6 }), K(1.5, CLAW, { u: -0.92, v: 1.35, roll: 0.5, yaw: 0.35 }), K(3.7, CLAW, { u: -0.90, v: 1.30 }),
        K(4.6, OPEN, { u: -1.22, v: 1.05, roll: 0.35 }), K(5.5, CLAW, { u: -0.52, v: 1.25, roll: 0.6 }), K(6.4, CLAW, { u: -0.88, v: 1.25, roll: 0.5 }),
        // pinch: catch (in the middle), drag up across the face and round, then a quick flick up-right = the throw
        K(6.9, RELAX, { u: -0.30, v: 1.22, roll: 0.25, yaw: 0.15 }), K(7.25, PINCH, { u: -0.20, v: 1.22 }), K(8.0, PINCH, { u: -0.55, v: 0.25 }), K(8.7, PINCH, { u: 0.10, v: 0.75 }),
        K(8.95, PINCH, { u: -0.18, v: 1.05 }), K(9.17, OPEN, { u: 0.34, v: 0.42 }), K(9.4, OPEN, { u: 0.40, v: 0.38 }), K(10.0, CLAW, { u: -0.86, v: 1.28, roll: 0.5, yaw: 0.35 }),
        // fist: charge
        K(10.4, FIST, { u: -0.80, v: 1.25, roll: 0.3 }), K(12.45, FIST, { u: -0.74, v: 1.22 }),
        // open palms, then the push at the camera (the hand grows), and back
        K(12.75, OPEN, { u: -0.82, v: 1.2, roll: 0.15, yaw: 0, pitch: 0, s: 0.54 }), K(13.1, OPEN, { s: 0.54 }), K(13.36, OPEN, { s: 0.84, u: -0.86, v: 1.12 }), K(14.2, OPEN, { s: 0.58, u: -0.84, v: 1.2 }),
        // the pull (the hand gets smaller), and back
        K(14.75, OPEN, { s: 0.58 }), K(15.03, OPEN, { s: 0.38, u: -0.76, v: 1.3 }), K(16.5, CLAW, { s: 0.54, u: -0.86, v: 1.28, roll: 0.45, yaw: 0.3 }),
        // point: the index out, sweeping
        K(17.0, POINT, { u: -0.78, v: 1.35, roll: 1.05, yaw: 0.1 }), K(17.9, POINT, { roll: 0.55, u: -0.80, v: 1.3 }), K(18.8, POINT, { roll: 1.25, u: -0.76, v: 1.38 }),
        // twist: flat hands turn over (the back of the hand to the camera), and back
        K(19.25, OPEN, { u: -0.86, v: 1.25, roll: 0.2, yaw: 0 }), K(19.6, OPEN, { yaw: 0 }), K(19.95, OPEN, { yaw: 3.0 }), K(20.5, OPEN, { yaw: 3.0 }), K(20.85, OPEN, { yaw: 0 }), K(21.3, CLAW, { u: -0.86, v: 1.25, roll: 0.45, yaw: 0.3 }),
        // one hand: this one stays, held a little higher
        K(22.0, CLAW, { u: -0.62, v: 1.05, roll: 0.3 }), K(23.3, CLAW, { u: -0.60, v: 1.08 }), K(23.9, RELAX, { u: -0.85, v: 1.6 }), K(24.5, RELAX, { u: -1.0, v: 3.5, on: 1 }), K(24.6, RELAX, { on: 0 }),
      ],
      L: [
        K(0, RELAX, { u: 1.0, v: 3.0, s: 0.54, on: 0, roll: -0.25, yaw: -0.2, pitch: 0.1 }),
        K(0.62, RELAX, { on: 1, v: 2.6 }), K(1.62, CLAW, { u: 0.92, v: 1.38, roll: -0.5, yaw: -0.35 }), K(3.7, CLAW, { u: 0.90, v: 1.32 }),
        K(4.66, OPEN, { u: 1.22, v: 1.08, roll: -0.35 }), K(5.56, CLAW, { u: 0.52, v: 1.27, roll: -0.6 }), K(6.45, CLAW, { u: 0.88, v: 1.27, roll: -0.5 }),
        K(10.0, CLAW, { u: 0.90, v: 1.30 }), K(10.45, FIST, { u: 0.80, v: 1.27, roll: -0.3 }), K(12.5, FIST, { u: 0.74, v: 1.24 }),
        K(12.8, OPEN, { u: 0.82, v: 1.22, roll: -0.15, yaw: 0, pitch: 0, s: 0.54 }), K(13.12, OPEN, { s: 0.54 }), K(13.38, OPEN, { s: 0.84, u: 0.86, v: 1.14 }), K(14.2, OPEN, { s: 0.58, u: 0.84, v: 1.22 }),
        K(14.77, OPEN, { s: 0.58 }), K(15.05, OPEN, { s: 0.38, u: 0.76, v: 1.32 }), K(16.5, CLAW, { s: 0.54, u: 0.88, v: 1.3, roll: -0.45, yaw: -0.3 }),
        K(19.0, CLAW, { u: 0.90, v: 1.3 }), K(19.3, OPEN, { u: 0.86, v: 1.27, roll: -0.2, yaw: 0 }), K(19.64, OPEN, { yaw: 0 }), K(19.99, OPEN, { yaw: -3.0 }), K(20.54, OPEN, { yaw: -3.0 }), K(20.89, OPEN, { yaw: 0 }), K(21.3, CLAW, { u: 0.88, v: 1.27, roll: -0.45, yaw: -0.3 }),
        K(21.9, RELAX, { u: 1.0, v: 2.4 }), K(22.2, RELAX, { u: 1.05, v: 3.5, on: 1 }), K(22.25, RELAX, { on: 0 }),
      ],
    },
  };

  // ---------------------------------------------------------------- DEC 9 HANDS: the three signs, the palm held up, and the powers demo
  const PEACE = { c: [0.03, 0.03, 1, 1], th: [0, 1, 0] }, HORNS = { c: [0.03, 1, 1, 0.05], th: [0, 1, 0] }, THUMBUP = { c: [1, 1, 1, 1], th: [1, 0, 0] };
  const R0 = { roll: 0.2, yaw: 0, pitch: 0, s: 0.54, orb: 0 }, L0 = { roll: -0.2, yaw: 0, pitch: 0, s: 0.54, orb: 0 };
  /** 30 s: every gesture of the powers map in turn (js/v9/hand-powers.js), named on screen */
  const POWERS = {
    seconds: 30,
    labels: [
      [1.0, 3.6, 'OPEN HANDS MOVING', 'LIGHT TRAILS', 'move'], [3.6, 7.4, 'WRIST CIRCLES', 'POI', 'spin'], [7.4, 10.0, 'PALM UP', 'FIRE BENDING', 'palmup'],
      [10.0, 11.5, 'PALM PUSH', 'FIREBALL', 'push'], [11.5, 13.1, 'TWIST', 'FREE TURN', 'twist'], [13.1, 16.2, 'FIST, THEN OPEN', 'CHARGE + SHOCKWAVE', 'fist'],
      [16.2, 17.5, 'PALM PULL', 'MAGNET', 'pull'], [17.5, 19.3, 'POINT', 'FINGERTIP LASER', 'point'], [19.3, 20.9, 'PINCH', 'GRAB THE ORB', 'pinch'],
      [20.9, 22.6, 'HANDS APART', 'SUMMON THE GALAXY', 'apart'], [22.6, 24.3, 'CLAP', 'THE DROP', 'clap'], [24.3, 25.9, 'PEACE SIGN', 'CONFETTI', 'peace'],
      [25.9, 27.5, 'THUMBS UP', 'HYPE BURST', 'thumb'], [27.5, 29.6, 'ROCK HORNS', 'FLAME PILLARS', 'horns'],
    ],
    keys: {
      R: [
        K(0, RELAX, Object.assign({ u: -1.0, v: 3.0, on: 0 }, R0)), K(0.3, RELAX, { on: 1, v: 2.4 }), K(1.0, OPEN, { u: -0.9, v: 1.5 }),
        // trails: big sweeps of the open hand
        K(1.5, OPEN, { u: -0.35, v: 0.55, roll: -0.3 }), K(2.0, OPEN, { u: -1.0, v: 1.6, roll: 0.5 }), K(2.5, OPEN, { u: -0.4, v: 2.0, roll: 0.1 }), K(3.0, OPEN, { u: -1.0, v: 0.7, roll: 0.5 }), K(3.5, CLAW, { u: -0.72, v: 1.25, roll: 0.3 }),
        // poi: circles
        K(3.9, CLAW, { orb: 0.42, orf: 1.25 }), K(6.9, CLAW, { orb: 0.42, u: -0.70, v: 1.2 }), K(7.3, OPEN, { orb: 0, u: -0.75, v: 1.5, roll: 0.1 }),
        // palm up: the flame; the wrist turns and the hand drifts
        K(7.75, OPEN, { pitch: -1.2, u: -0.70, v: 1.55, roll: 0.0 }), K(8.5, OPEN, { roll: 0.45, u: -0.55, v: 1.45 }), K(9.2, OPEN, { roll: -0.35, u: -0.85, v: 1.5 }), K(9.8, OPEN, { roll: 0.1, pitch: -1.2, u: -0.75, v: 1.5 }),
        // push: the fireball
        K(10.15, OPEN, { pitch: 0, u: -0.78, v: 1.2, roll: 0.15, s: 0.54 }), K(10.95, OPEN, { s: 0.54 }), K(11.2, OPEN, { s: 0.86, u: -0.80, v: 1.12 }), K(11.6, OPEN, { s: 0.56, u: -0.80, v: 1.22, yaw: 0 }),
        // Twist remains available for custom bindings.
        K(12.1, OPEN, { yaw: 0 }), K(12.45, OPEN, { yaw: 3.0 }), K(12.85, OPEN, { yaw: 3.0 }), K(13.15, OPEN, { yaw: 0 }),
        // fist: charge, then open
        K(13.5, FIST, { u: -0.55, v: 1.25, roll: 0.3 }), K(15.5, FIST, { u: -0.50, v: 1.2 }), K(15.8, OPEN, { u: -0.75, v: 1.1, roll: 0.2, s: 0.56 }),
        // pull
        K(16.75, OPEN, { s: 0.58 }), K(17.02, OPEN, { s: 0.38, u: -0.72, v: 1.2 }), K(17.5, CLAW, { s: 0.54, u: -0.80, v: 1.25 }),
        // point: sweeping
        K(17.85, POINT, { u: -0.80, v: 1.35, roll: 0.9 }), K(18.5, POINT, { roll: 0.3 }), K(19.2, POINT, { roll: 1.1 }),
        // pinch: drag the orb
        K(19.55, PINCH, { u: -0.50, v: 1.2, roll: 0.25 }), K(20.2, PINCH, { u: -0.9, v: 0.6 }), K(20.75, PINCH, { u: -0.4, v: 1.3 }),
        // together, then apart
        K(21.3, OPEN, { u: -0.28, v: 1.3, roll: 0.15 }), K(21.55, OPEN, { u: -0.28 }), K(21.95, OPEN, { u: -1.0, v: 1.15 }), K(22.6, OPEN, { u: -0.95, v: 1.25 }),
        // clap
        K(23.0, OPEN, { u: -0.92, v: 1.3 }), K(23.22, OPEN, { u: -0.27, v: 1.3 }), K(23.5, OPEN, { u: -0.30 }), K(24.2, RELAX, { u: -0.85, v: 1.1 }),
        // the signs
        K(24.55, PEACE, { u: -0.85, v: 0.95, roll: 0.1 }), K(25.6, PEACE, {}), K(26.15, THUMBUP, { roll: 0.86, u: -0.85, v: 1.0 }), K(27.2, THUMBUP, {}),
        K(27.75, HORNS, { roll: 0.1, u: -0.85, v: 0.9 }), K(29.2, HORNS, {}), K(29.6, RELAX, { v: 2.2 }), K(29.9, RELAX, { v: 3.4, on: 1 }), K(29.95, RELAX, { on: 0 }),
      ],
      L: [
        K(0, RELAX, Object.assign({ u: 1.0, v: 3.0, on: 0 }, L0)), K(0.4, RELAX, { on: 1, v: 2.4 }), K(1.05, OPEN, { u: 0.9, v: 1.5 }),
        K(1.6, OPEN, { u: 1.0, v: 0.7, roll: -0.5 }), K(2.1, OPEN, { u: 0.4, v: 1.9, roll: -0.1 }), K(2.6, OPEN, { u: 1.0, v: 1.5, roll: -0.5 }), K(3.1, OPEN, { u: 0.35, v: 0.6, roll: 0.3 }), K(3.55, CLAW, { u: 0.72, v: 1.25, roll: -0.3 }),
        K(4.3, CLAW, { orb: 0.42, orf: 1.25 }), K(6.9, CLAW, { orb: 0.42, u: 0.70, v: 1.2 }), K(7.3, RELAX, { orb: 0, u: 0.95, v: 2.0 }),
        K(10.0, RELAX, { u: 0.95, v: 2.0 }), K(13.2, RELAX, { u: 0.95, v: 2.0 }), K(13.55, FIST, { u: 0.55, v: 1.27, roll: -0.3 }), K(15.5, FIST, { u: 0.50, v: 1.22 }), K(15.85, OPEN, { u: 0.75, v: 1.1, roll: -0.2 }),
        K(16.6, RELAX, { u: 0.95, v: 2.0 }), K(20.2, RELAX, { u: 0.95, v: 2.0 }),
        K(21.3, OPEN, { u: 0.28, v: 1.3, roll: -0.15 }), K(21.57, OPEN, { u: 0.28 }), K(21.97, OPEN, { u: 1.0, v: 1.15 }), K(22.6, OPEN, { u: 0.95, v: 1.25 }),
        K(23.0, OPEN, { u: 0.92, v: 1.3 }), K(23.22, OPEN, { u: 0.27, v: 1.3 }), K(23.5, OPEN, { u: 0.30 }), K(24.2, RELAX, { u: 0.95, v: 2.0 }),
        K(27.4, RELAX, { u: 0.95, v: 2.0 }), K(27.8, HORNS, { roll: -0.1, u: 0.85, v: 0.9 }), K(29.2, HORNS, {}), K(29.6, RELAX, { v: 2.2 }), K(29.9, RELAX, { v: 3.4, on: 1 }), K(29.95, RELAX, { on: 0 }),
      ],
    },
  };

  /** (DEC 11, v2 heroes) the same 30 s and the same gestures, PERFORMED the way he does it on the show: the hands raised in
   *  front of his chest and face (not low at the corners), a little nearer the camera, bigger poi circles at shoulder height */
  const PERFORMER = (() => {
    const lift = (k) => { const o = Object.assign({}, k); if (o.v !== undefined) o.v = o.v >= 2.0 ? Math.min(o.v, 2.6) : 0.25 + (o.v - 0.6) * 0.55; if (o.u !== undefined) o.u = o.u * 0.85; if (o.s !== undefined) o.s = o.s * 1.25; if (o.orb) o.orb = o.orb * 1.35; return o; };
    // the palm-up flame is held in front of his chest, beside his jaw (not out at the frame edge, not over his face), so the fire climbs up the side of his face
    const R = POWERS.keys.R.map(lift).map((k) => (k.t >= 7.4 && k.t <= 10.0 && k.u !== undefined ? Object.assign({}, k, { u: k.u * 0.76, v: k.v + 0.15 }) : k))
      .map((k) => (k.t >= 16.7 && k.t <= 17.6 ? Object.assign({}, k, { t: k.t + 0.3 }, k.s !== undefined && k.s < 0.5 ? { s: k.s * 0.8 } : {}) : k));      // the pull waits out the shockwave's rest (a push 1.3 s before blocks it), and goes further away
    return { seconds: POWERS.seconds, labels: POWERS.labels, keys: { R, L: POWERS.keys.L.map(lift) } };
  })();

  /** (DEC 11) 8 s of flow-art for the trails proof: open hands in front of him draw big circles, then figure-8s */
  const FLOW = {
    seconds: 8,
    labels: [[0.6, 4.0, 'CIRCLES', 'FLOW TRAILS', 'move'], [4.0, 7.6, 'FIGURE-8s', 'FLOW TRAILS', 'move']],
    keys: {
      R: [K(0, OPEN, { u: -0.75, v: 1.0, on: 1, roll: 0.2, s: 0.62, orb: 0 }), K(0.5, OPEN, { orb: 0.55, orf: 0.9 }), K(3.9, OPEN, { orb: 0.55, orf: 0.9 }), K(4.1, OPEN, { orb: 0.6, orf: 0.75, orm: 8, u: -0.65 }), K(7.8, OPEN, { orb: 0.6 })],
      L: [K(0, OPEN, { u: 0.75, v: 1.0, on: 1, roll: -0.2, s: 0.62, orb: 0 }), K(0.5, OPEN, { orb: 0.55, orf: 0.9 }), K(3.9, OPEN, { orb: 0.55, orf: 0.9 }), K(4.1, OPEN, { orb: 0.6, orf: 0.75, orm: 8, u: 0.65 }), K(7.8, OPEN, { orb: 0.6 })],
    },
  };

  return { hand, play, at, local, DEMO, POWERS, PERFORMER, FLOW, POSES: { OPEN, RELAX, CLAW, FIST, PINCH, POINT, PEACE, HORNS, THUMBUP }, K, REST };
});
