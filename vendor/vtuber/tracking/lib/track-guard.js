// TRACK GUARD (Show 3.1, Dec 18): "the actor inspires, the avatar performs".
// One place for the rules that keep a tracked host smooth and alive when tracking is imperfect:
//   IN   OutlierGate    a sample that teleports is held back until the next sample confirms it (clean motion: no delay)
//   LOSS Channel        TRACK -> COAST (carry the last velocity, decaying, about 0.2 s) -> IDLE (critically damped ease into a
//                       living idle target) -> REACQUIRE (ease back from wherever the idle is, 0.25-0.4 s). Never a held frame.
//   OUT  PoseGuard      every guarded joint may turn only as fast, and change speed only as hard, as a person can. Inside those
//                       limits it is an exact pass-through (zero added delay); a pop from ANY source becomes a quick ease.
//   FACE softAmplify / EmotionReader   small real expressions lifted, large ones saturate; a sustained clear expression is named.
//   Health              what is live right now: { face, hands, body, feed } for the desk's "tracking is reconnecting" note.
// Pure maths (no DOM) so node tests can run it: tests/show31-track-guard.test.js. The page wiring is at the bottom
// (window.RVSmooth, window.RVTrackHealth + the 'rv-track-health' event, window.RVFaceEmotion + 'rv-face-emotion').
// Callers: js/avatar.js (one line before the frame limit), js/body.js (arm loss / reacquire / wrist gate), js/host28/faceit.js.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) { root.RVTrackGuard = api; if (root.document) api.install(root); }
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : null, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), RAD = Math.PI / 180;
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  // ------------------------------------------------------------------ the one table of numbers
  const TUNE = {
    coastMs: 220,            // after a loss the channel keeps moving along its last velocity for this long...
    coastTau: 0.085,         // ...while that velocity dies away with this time constant (seconds)
    idleHalfLifeMs: 170,     // then a critically damped ease into the idle target (no overshoot, no stop-and-start)
    reacquireMs: [260, 400], // easing back in: short for a small correction, long when the limb has far to travel
    arm: { holdCoastMs: 220, fadeOutMs: 520, fadeInMs: [360, 700], calm: 0.34, calmMs: 900 },   // read by js/body.js (was hold 200 frozen, out 400, in 140-350)
    wrist: { jump: 0.5, speed: 9, confirm: 0.4, maxHoldMs: 90 },         // shoulder widths, widths per second
    // painted hosts: a hand that is already moving fast (an excited wave, a throw) may go `swift` times that fast
    wristPaint: { jump: 0.5, speed: 12.5, confirm: 0.4, maxHoldMs: 90, swift: 1.8, swiftMs: 300 },
    // joint limits: degrees per second, degrees per second squared (a fast human, with room to spare)
    joints: {
      head: [420, 7000], torso: [240, 4000], shoulder: [500, 7000], arm: [1000, 10000], hand: [1300, 13000], finger: [1800, 12000],
    },
    health: { okMs: 400, lostMs: 1200, feedLostMs: 1500 },
    emotion: {
      on: 0.5, off: 0.32,
      holdMs: { calm: 900, lively: 600, wild: 380 },        // how long it must stay clear before it counts (Magic sensitivity)
      againMs: { calm: 14000, lively: 9000, wild: 6000 },   // the same emotion not again before this
      anyMs: { calm: 20000, lively: 12000, wild: 7000 },    // and nothing at all this soon after another one (smart, not spam)
      // what a held emotion asks the stage for when Magic: Auto is on (RVMagic.fire kinds); the rest only raise 'rv-face-reaction'
      flourish: { surprised: ['burst', 0.9], happy: ['wave', 0.7], angry: ['fireball', 1.0] },
    },
    // GRADED STRENGTH (Dec 18 late): the composite's strength is a soft knee of the un-accented score (small / medium / large
    // reach about 0.46 / 0.74 / 0.97), with a floor of fitFloor x the accented one so a weak real phone score still reads.
    grade: { gain: 1.6, fitFloor: 0.3, small: 0.62 },
    // BIG REACTIONS (Magic: Auto on, a clear expression held; the reader's cooldowns apply, one at a time, never while
    // talking). Body offsets in degrees [head pitch (+ chin down), yaw, roll, chest pitch, yaw, roll, shoulders up] as a
    // function of age a (s) and envelope e (0..1), ON TOP of the held mood's own BODY pose (so kept to an accent); face = weights pushed up (max 1.08) under the same envelope.
    big: {
      surprised: { ms: 1150, rise: 0.09, body: (a, e) => [-12 * e, 0, 0, -5 * e, 0, 0, 10 * e],
        face: { eyeWideLeft: 1.08, eyeWideRight: 1.08, browInnerUp: 1.08, browOuterUpLeft: 1.08, browOuterUpRight: 1.08, jawOpen: 0.3, mouthFunnel: 0.25 } },
      happy: { ms: 1400, rise: 0.08, body: (a, e) => { const b = Math.sin(a * 2 * Math.PI * 3.1); return [-4 * e + 5 * b * e, 0, 7 * e * Math.sin(a * 2 * Math.PI * 1.55), -2 * e, 0, 3 * b * e, 7 * Math.abs(b) * e]; },
        face: { cheekSquintLeft: 1.08, cheekSquintRight: 1.08, eyeSquintLeft: 0.95, eyeSquintRight: 0.95, mouthSmileLeft: 1.05, mouthSmileRight: 1.05, mouthDimpleLeft: 0.6, mouthDimpleRight: 0.6, browOuterUpLeft: 0.5, browOuterUpRight: 0.5 } },
      angry: { ms: 1050, rise: 0.06, body: (a, e) => [-2 * e, 6 * e * Math.sin(a * 2 * Math.PI * 6.5), 0, 0, 2 * e * Math.sin(a * 2 * Math.PI * 6.5), 0, 6 * e],      // chin NOT further down: the mood already lowers it (a brim hides the eyes)
        face: { browDownLeft: 1.08, browDownRight: 1.08, eyeSquintLeft: 0.8, eyeSquintRight: 0.8, mouthPressLeft: 0.9, mouthPressRight: 0.9, jawForward: 0.6 } },
      sad: { ms: 1900, rise: 0.35, body: (a, e) => [6 * e, 0, 4 * e, 3 * e, 0, 1 * e, -5 * e],
        face: { browInnerUp: 1.08, mouthFrownLeft: 1.0, mouthFrownRight: 1.0, eyeBlinkLeft: 0.38, eyeBlinkRight: 0.38, mouthShrugLower: 0.6 } },
      smug: { ms: 1700, rise: 0.45, body: (a, e) => [-4 * e, 8 * e, -4 * e, -1 * e, 2 * e, -1 * e, 0], side: true,
        face: { mouthSmile: 1.0, mouthDimple: 0.8, eyeSquint: 0.8, cheekSquint: 0.7, browOuterUp: 0.9 } },
      disgust: { ms: 1100, rise: 0.08, body: (a, e) => [-6 * e, -9 * e, -3 * e, -4 * e, -3 * e, 0, 5 * e],
        face: { noseSneerLeft: 1.08, noseSneerRight: 1.08, mouthUpperUpLeft: 0.75, mouthUpperUpRight: 0.55, eyeSquintLeft: 0.85, eyeSquintRight: 0.85, cheekSquintLeft: 0.8, cheekSquintRight: 0.8 } },
      skeptical: { ms: 1500, rise: 0.3, body: (a, e) => [2 * e, 5 * e, 6 * e, 0, 2 * e, 3 * e, 0],
        face: {} },
    },
    bodySign: [-1, 1, 1, -1],   // which way pitch / yaw / roll / shoulder-lift turn on this stage (set from the axis check)
    // READABLE LIFT (after the Stage mapping, before the rig's own caps): numbers per host, tuned on the ladder sheets
    lift: {
      cat07:    { smile: 0.34, smileTop: 1.0, cheek: 0.55, brow: 1.08, cock: 1.0, sneer: 0.7 },
      hatter15: { smile: 0.30, smileTop: 1.0, cheek: 0.50, brow: 1.08, cock: 1.0, sneer: 0.7 },
    },
  };

  // ------------------------------------------------------------------ IN: outlier gate
  /** Vector samples in; the accepted vector out. A jump too far and too fast is held for ONE sample unless confirmed. */
  class OutlierGate {
    constructor(o) { this.o = Object.assign({ jump: 0.5, speed: 9, confirm: 0.4, maxHoldMs: 90 }, o); this.reset(); }
    reset() { this.last = null; this.t = null; this.pending = null; this.rejected = 0; this.fast = 0; this.fastAt = 0; }
    push(v, tMs) {
      const o = this.o;
      if (!this.last || !(tMs - this.t < 400)) { this.last = v.slice(); this.t = tMs; this.pending = null; return v; }
      const d = Math.hypot(...v.map((x, i) => x - this.last[i])), dt = Math.max(1, tMs - this.t) / 1000;
      const limit = o.swift && tMs - this.fastAt < o.swiftMs ? Math.max(o.speed, o.swift * this.fast) : o.speed;
      if (d <= o.jump || d / dt <= limit) {
        if (o.swift && (d / dt >= this.fast || tMs - this.fastAt >= o.swiftMs)) { this.fast = Math.min(d / dt, o.speed); this.fastAt = tMs; }
        this.last = v.slice(); this.t = tMs; this.pending = null; return v;
      }
      // suspicious: accept only when the sample before it said the same, or we have waited long enough
      if (this.pending && (Math.hypot(...v.map((x, i) => x - this.pending.v[i])) <= o.confirm || tMs - this.pending.t >= o.maxHoldMs)) {
        this.last = v.slice(); this.t = tMs; this.pending = null; return v;
      }
      if (!this.pending) this.pending = { v: v.slice(), t: tMs };
      this.rejected++;
      return this.last;
    }
  }

  // ------------------------------------------------------------------ LOSS: the channel state machine
  /** how far a channel travels in total when it coasts from velocity v (per second) for ageMs after the loss */
  const coastTravel = (ageMs, o = TUNE) => { const a = Math.min(Math.max(0, ageMs), o.coastMs) / 1000; return o.coastTau * (1 - Math.exp(-a / o.coastTau)); };
  /** how long a returning limb takes to ease in; share = distance to travel / its reach (0..1+) */
  const reacquireMs = (share, range = TUNE.reacquireMs) => range[0] + (range[1] - range[0]) * clamp(share, 0, 1);

  /**
   * One tracked value (n numbers). update(sample|null, confidence 0..1, tMs, idle[]) once per drawn frame -> the value to show.
   * sample === null means "nothing measured for this frame's time". idle = where the living idle wants this value now.
   */
  class Channel {
    constructor(n, o) {
      this.n = n; this.o = Object.assign({ vmax: Infinity, amax: Infinity, minCutoff: 4, beta: 0.6 }, TUNE, o);
      this.reset();
    }
    reset() { this.x = null; this.v = new Array(this.n).fill(0); this.state = 'idle'; this.t = null; this.lostAt = null; this.backAt = null; this.backFrom = null; this.iv = new Array(this.n).fill(0); this.f = null; this.backMs = 0; }
    update(sample, conf, tMs, idle) {
      const o = this.o, n = this.n;
      if (this.x === null) { this.x = (sample || idle).slice(); this.f = this.x.slice(); this.t = tMs; this.state = sample ? 'track' : 'idle'; return this.x; }
      const dt = clamp((tMs - this.t) / 1000, 0.001, 0.1); this.t = tMs;
      const prev = this.x.slice();
      if (sample && conf > 0.02) {
        if (this.state !== 'track' && this.state !== 'reacquire') {
          // back: ease in from wherever the idle (or the coast) has taken us
          const far = Math.hypot(...sample.map((s, i) => s - this.x[i])) / (o.reach || 1);
          this.backAt = tMs; this.backMs = reacquireMs(far, o.reacquireMs); this.state = 'reacquire'; this.f = sample.slice();
        }
        // adaptive (One Euro style) smoothing of the measurement: heavy when slow or unsure, light when fast and confident
        const out = new Array(n);
        for (let i = 0; i < n; i++) {
          const speed = Math.abs(sample[i] - this.f[i]) / dt;
          const cutoff = (o.minCutoff + o.beta * speed) * (0.35 + 0.65 * conf);
          const a = 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
          this.f[i] += a * (sample[i] - this.f[i]); out[i] = this.f[i];
        }
        if (this.state === 'reacquire') {
          const u = (tMs - this.backAt) / this.backMs;
          if (u >= 1) this.state = 'track';
          else {
            // close a share of the remaining gap each frame so that the gap follows 1 - smooth(u): the target may keep moving
            const w0 = 1 - smooth(u - dt * 1000 / this.backMs), w1 = 1 - smooth(u), k = w0 > 1e-6 ? 1 - w1 / w0 : 1;
            for (let i = 0; i < n; i++) out[i] = this.x[i] + (out[i] - this.x[i]) * clamp(k, 0, 1);
          }
        }
        this._limit(prev, out, dt); this.lostAt = null;
      } else {
        if (this.state === 'track' || this.state === 'reacquire') { this.state = 'coast'; this.lostAt = tMs; this.iv = this.v.slice(); }
        const age = tMs - this.lostAt, out = new Array(n);
        if (this.state === 'coast' && age < o.coastMs) {
          const k = Math.exp(-dt / o.coastTau);
          for (let i = 0; i < n; i++) { this.iv[i] *= k; out[i] = this.x[i] + this.iv[i] * dt; }
        } else {
          this.state = 'idle';
          // critically damped spring toward the idle target, starting from the present value AND the present velocity
          const w = 2 * Math.LN2 / (o.idleHalfLifeMs / 1000);
          for (let i = 0; i < n; i++) {
            const j = this.x[i] - idle[i], kk = (this.iv[i] + j * w) * dt, e = Math.exp(-w * dt);
            out[i] = idle[i] + (j + kk) * e; this.iv[i] = (this.iv[i] - kk * w) * e;
          }
        }
        this._limit(prev, out, dt, true);
        this.f = this.x.slice();
      }
      return this.x;
    }
    _limit(prev, out, dt, keepIv) {
      const o = this.o, n = this.n;
      let d = out.map((x, i) => x - prev[i]), L = Math.hypot(...d);
      if (L > o.vmax * dt) { d = d.map((x) => x * o.vmax * dt / L); L = o.vmax * dt; }
      const dv = d.map((x, i) => x / dt - this.v[i]), A = Math.hypot(...dv);
      if (A > o.amax * dt) d = d.map((x, i) => (this.v[i] + dv[i] * o.amax * dt / A) * dt);
      for (let i = 0; i < n; i++) { this.v[i] = d[i] / dt; this.x[i] = prev[i] + d[i]; }
      if (!keepIv) this.iv = this.v.slice();
    }
  }

  // ------------------------------------------------------------------ OUT: the pose guard (quaternions [x, y, z, w])
  function createPoseGuard(limits = TUNE.joints) {
    const S = new Map();
    let limited = 0;
    /** q: the joint's wanted local rotation this frame (array, mutated in place to the allowed one). cls: a key of `limits`. */
    function step(key, q, dt, cls, scale) {
      let lim = limits[cls], s = S.get(key);
      if (lim && scale < 1) lim = [lim[0] * scale, lim[1] * scale];      // a returning limb: calmer limits for a moment
      if (!s || !lim) { S.set(key, { q: q.slice(), p: [0, 0, 0] }); return q; }
      const o = s.q;
      // delta = conj(o) * q, as a rotation vector
      let dx = o[3] * q[0] - o[0] * q[3] - o[1] * q[2] + o[2] * q[1], dy = o[3] * q[1] + o[0] * q[2] - o[1] * q[3] - o[2] * q[0],
        dz = o[3] * q[2] - o[0] * q[1] + o[1] * q[0] - o[2] * q[3], dw = o[3] * q[3] + o[0] * q[0] + o[1] * q[1] + o[2] * q[2];
      if (dw < 0) { dx = -dx; dy = -dy; dz = -dz; dw = -dw; }
      const sh = Math.hypot(dx, dy, dz), ang = 2 * Math.atan2(sh, dw), k = sh > 1e-9 ? ang / sh : 2;
      const d = [dx * k, dy * k, dz * k], L = ang, p = s.p;
      const vStep = lim[0] * RAD * dt, aStep = lim[1] * RAD * dt * dt;
      const dp = Math.hypot(d[0] - p[0], d[1] - p[1], d[2] - p[2]);
      if (L <= vStep && dp <= aStep) { s.p = d; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = q[3]; return q; }   // inside human limits: untouched
      limited++;
      // head for the target as fast as allowed while still able to stop on it
      // (braking is planned at 45 % of the limit, so a target that is still moving never forces an overshoot or a stutter)
      const want = Math.min(L, vStep, Math.sqrt(0.9 * lim[1] * RAD * L) * dt), g = L > 1e-9 ? want / L : 0;
      let sx = d[0] * g - p[0], sy = d[1] * g - p[1], sz = d[2] * g - p[2];
      const A = Math.hypot(sx, sy, sz);
      if (A > aStep) { const r = aStep / A; sx *= r; sy *= r; sz *= r; }
      let st = [p[0] + sx, p[1] + sy, p[2] + sz], SL = Math.hypot(st[0], st[1], st[2]);
      if (SL > vStep) { st = st.map((x) => x * vStep / SL); SL = vStep; }
      s.p = st;
      const h = SL / 2, sn = SL > 1e-9 ? Math.sin(h) / SL : 0.5, ex = st[0] * sn, ey = st[1] * sn, ez = st[2] * sn, ew = Math.cos(h);
      // o = o * exp(st)
      const nx = o[3] * ex + o[0] * ew + o[1] * ez - o[2] * ey, ny = o[3] * ey - o[0] * ez + o[1] * ew + o[2] * ex,
        nz = o[3] * ez + o[0] * ey - o[1] * ex + o[2] * ew, nw = o[3] * ew - o[0] * ex - o[1] * ey - o[2] * ez;
      const nn = Math.hypot(nx, ny, nz, nw) || 1;
      o[0] = q[0] = nx / nn; o[1] = q[1] = ny / nn; o[2] = q[2] = nz / nn; o[3] = q[3] = nw / nn;
      return q;
    }
    return { step, reset() { S.clear(); }, get limited() { return limited; }, size: () => S.size };
  }

  // ------------------------------------------------------------------ FACE
  /** GRADED STRENGTH: a soft knee, slope g at 0, 1 at 1, monotone; small / medium / large stay visibly apart */
  const gradeKnee = (x, g) => (x <= 0 ? 0 : Math.min(1, x * g / (1 + (g - 1) * x)));
  /** BIG REACTIONS: the envelope of a flourish at age a seconds (quick rise, a hold, a smooth fall); 0 outside */
  function bigEnvelope(name, a) {
    const B = TUNE.big[name]; if (!B || !(a >= 0)) return 0; const len = B.ms / 1000; if (a >= len) return 0;
    return smooth(a / B.rise) * (1 - smooth((a - 0.45 * len) / (0.55 * len)));
  }
  /** the body offsets of a flourish (7 numbers, degrees) */
  function bigBody(name, a, side = 1) { const B = TUNE.big[name], e = bigEnvelope(name, a); if (!B || e <= 0) return null; const o = B.body(a, e); if (B.side && side < 0) { o[1] = -o[1]; o[2] = -o[2]; o[4] = -o[4]; o[5] = -o[5]; } return o; }
  /** the face of a flourish pushed onto the weights v (bounded at 1.08; a side-less name in `face` means the leading side) */
  function bigFace(v, I, name, a, side = 1) {
    const B = TUNE.big[name], e = bigEnvelope(name, a); if (!B || e <= 0.01) return v;
    for (const nm in B.face) {
      const ids = I[nm] != null ? [I[nm]] : [I[nm + (side < 0 ? 'Right' : 'Left')]];
      for (const i of ids) if (i != null) { const x = v[i] + (Math.min(1.08, B.face[nm]) - v[i]) * e; if (x > v[i]) v[i] = x; }
    }
    if (name === 'skeptical') { const U = side < 0 ? 'Right' : 'Left', D = side < 0 ? 'Left' : 'Right'; const up = (k, x) => { const i = I[k]; if (i != null && v[i] < x) v[i] = v[i] + (x - v[i]) * e; };
      up('browOuterUp' + U, 1.08); up('eyeWide' + U, 0.8); up('browDown' + D, 1.0); up('eyeSquint' + D, 0.85); }
    return v;
  }
  /** small values lifted (slope `gain` at 0), large ones bend gently into `cap`; below `floor` nothing is added (sensor noise) */
  function softAmplify(x, gain = 1.6, cap = 1, floor = 0.04) {
    if (!(x > 0)) return 0;
    const lifted = cap * (1 - Math.exp(-gain * x / cap)), w = smooth((x - floor) / (2 * floor));
    return Math.min(cap, x + (Math.max(x, lifted) - x) * w);
  }
  /**
   * READABLE LIFT. v = the 52 target weights after the Stage mapping, I = name -> index. Changes v in place, bounded:
   *   small real smile   a closed, two-sided smile in the 0.2-0.9 band is lifted (most near 0.45, nothing at either end, monotone)
   *                      with a little cheek and lid, so a slight smile shows at phone size without making a medium one a grin
   *   one raised brow    the raised side opens (brow + eye), the other side drops and narrows, the mouth sets: reads as "really?"
   *   disgust            a nose wrinkle brings the upper lip and cheeks with it, and eases the brow press, so it is not "angry"
   * Speech (open jaw, funnel, pucker) fades all of it out. Nothing is raised above the caps in TUNE.lift.
   */
  function expressionLift(v, I, host) {
    const P = TUNE.lift[host]; if (!P) return v;
    const up = (k, x) => { if (x > v[k]) v[k] = x; }, n = (k) => v[k] || 0;
    const talk = Math.max(smooth((n(I.jawOpen) - n(I.mouthClose) - 0.10) / 0.22), smooth((Math.max(n(I.mouthFunnel), n(I.mouthPucker)) - 0.15) / 0.4)), quiet = 1 - talk;
    // --- one raised brow (checked first: it tempers the smile lift)
    const dL = n(I.browOuterUpLeft) - n(I.browOuterUpRight), cock = clamp((Math.abs(dL) - 0.12) / 0.85, 0, 1) ** 0.7 * P.cock * (1 - 0.7 * smooth((Math.min(n(I.mouthSmileLeft), n(I.mouthSmileRight)) - 0.35) / 0.4));
    if (cock > 0.01) {
      const U = dL > 0 ? 'Left' : 'Right', D = dL > 0 ? 'Right' : 'Left';
      up(I['browOuterUp' + U], Math.min(P.brow, 0.45 + 0.65 * cock)); up(I['eyeWide' + U], 0.55 * cock);
      v[I['browOuterUp' + D]] *= 1 - 0.85 * cock; up(I['browDown' + D], 0.9 * cock); up(I['eyeSquint' + D], 0.6 * cock); up(I['cheekSquint' + D], 0.3 * cock);
      v[I.browInnerUp] *= 1 - 0.6 * cock;
      up(I.mouthPressLeft, 0.3 * cock * quiet); up(I.mouthPressRight, 0.3 * cock * quiet); up(I['mouth' + D], 0.22 * cock * quiet); up(I['mouthDimple' + D], 0.35 * cock * quiet);
    }
    // --- small real smile
    const sL = n(I.mouthSmileLeft), sR = n(I.mouthSmileRight), lo = Math.min(sL, sR), even = 1 - smooth((Math.abs(sL - sR) - 0.08) / 0.2);
    const bump = P.smile * smooth((lo - 0.16) / 0.3) * (1 - smooth((lo - 0.5) / 0.56)) * even * quiet * (1 - cock);
    if (bump > 0.004) {
      v[I.mouthSmileLeft] = Math.min(Math.max(sL, P.smileTop), sL + bump); v[I.mouthSmileRight] = Math.min(Math.max(sR, P.smileTop), sR + bump);
      const c = P.cheek * bump / P.smile; up(I.cheekSquintLeft, c); up(I.cheekSquintRight, c); up(I.eyeSquintLeft, 0.6 * c); up(I.eyeSquintRight, 0.6 * c);
    }
    // --- a one-sided smile (smug): the raised corner, its dimple and its eye, while the other corner stays put
    const lop = sL - sR, hi = Math.max(sL, sR), smirk = smooth((Math.abs(lop) - 0.1) / 0.25) * smooth((hi - 0.14) / 0.3) * quiet * (1 - cock);
    if (smirk > 0.01) {
      const S = lop > 0 ? 'Left' : 'Right', add = P.smile * smirk * (1 - smooth((hi - 0.5) / 0.56));
      v[I['mouthSmile' + S]] = Math.min(Math.max(hi, P.smileTop), hi + add); up(I['mouthDimple' + S], 0.6 * smirk); up(I['eyeSquint' + S], 0.5 * smirk); up(I['cheekSquint' + S], 0.45 * smirk);
      up(I['browDown' + (lop > 0 ? 'Right' : 'Left')], 0.3 * smirk);
    }
    // --- disgust is not anger
    const sneer = (n(I.noseSneerLeft) + n(I.noseSneerRight)) / 2, press = (n(I.mouthPressLeft) + n(I.mouthPressRight)) / 2,
      dis = smooth((sneer - 0.3) / 0.4) * P.sneer * quiet * (1 - smooth((lo - 0.3) / 0.3)) * (1 - smooth((press - 0.08) / 0.2)) * (1 - cock);
    if (dis > 0.01) {
      up(I.mouthUpperUpLeft, 0.7 * dis); up(I.mouthUpperUpRight, 0.5 * dis); up(I.cheekSquintLeft, 0.6 * dis); up(I.cheekSquintRight, 0.6 * dis);
      up(I.noseSneerLeft, Math.min(1, sneer + 0.25 * dis)); up(I.noseSneerRight, Math.min(1, sneer + 0.25 * dis));
      up(I.mouthFrownLeft, 0.35 * dis); up(I.mouthFrownRight, 0.35 * dis); up(I.mouthShrugUpper, 0.3 * dis);
    }
    return v;
  }
  /**
   * THE WHOLE EXPRESSION. raw = the calibrated scores before the Stage mapping (how hard the actor is really doing it),
   * v = the Stage targets. Names the leading emotion, and drives its full composite (brows + lids + cheeks + mouth) to a
   * size that reads on a phone, graded by strength. Returns { name, k } (k 0..1) for the body-language layer.
   * Speech fades the mouth parts; lids, brows and cheeks stay. Nothing is raised above 1.08.
   */
  function composite(v, I, raw, host, pre) {
    if (!TUNE.lift[host] || !raw) return null;
    const sc = emotions((nm) => raw[I[nm]] || 0); let name = null, top = 0, second = 0;
    for (const k in sc) { if (sc[k] > top) { second = top; top = sc[k]; name = k; } else if (sc[k] > second) second = sc[k]; }
    if (!name || top < 0.1) return null;
    // strength: how hard the actor is doing it before the range fit (which is already near full for a small one), with a floor from the fitted score
    const G = TUNE.grade, fit = clamp(top / 0.75, 0, 1) ** 0.75, own = pre ? gradeKnee(clamp(emotions((nm) => pre[I[nm]] || 0)[name], 0, 1), G.gain) : fit;
    const k = Math.max(own, G.fitFloor * fit) * smooth((top - second) / (0.25 * top + 0.02));
    if (k < 0.03) return null;
    // GRADED: a small one pushes its whole composite to about 0.8 of a large one's targets (never a different face, just less)
    const gs = G.small + (1 - G.small) * smooth(k / 0.8);
    const n = (i) => v[i] || 0, up = (i, x) => { x = Math.min(1.08, x * gs); if (x > v[i]) v[i] = x; }, cap = (i, x) => { if (v[i] > x) v[i] = x; };
    const both = (a, x) => { up(I[a + 'Left'], x); up(I[a + 'Right'], x); };
    const talk = Math.max(smooth((raw[I.jawOpen] - (raw[I.mouthClose] || 0) - 0.14) / 0.25), smooth((Math.max(raw[I.mouthFunnel] || 0, raw[I.mouthPucker] || 0) - 0.2) / 0.4)), q = 1 - talk;
    if (name === 'happy') {
      both('cheekSquint', 0.35 + 0.7 * k); both('eyeSquint', 0.25 + 0.7 * k); both('mouthSmile', (0.5 + 0.55 * k) * (0.5 + 0.5 * q)); both('mouthDimple', 0.4 * k * q);
      both('browOuterUp', 0.3 * k); up(I.browInnerUp, 0.25 * k);
      const open = smooth((k - 0.55) / 0.3) * q; up(I.jawOpen, 0.13 * open); both('mouthUpperUp', 0.1 * open);
    } else if (name === 'surprised') {
      // graded: the Stage mapping is already at full stare for a small one
      const kk = k * k; cap(I.eyeWideLeft, 0.25 + 0.85 * kk); cap(I.eyeWideRight, 0.25 + 0.85 * kk); cap(I.browOuterUpLeft, 0.35 + 0.8 * kk); cap(I.browOuterUpRight, 0.35 + 0.8 * kk); cap(I.browInnerUp, 0.35 + 0.8 * kk);
      up(I.jawOpen, (0.1 + 0.5 * k * k) * (0.6 + 0.4 * q)); up(I.mouthFunnel, 0.3 * k * q);
    } else if (name === 'angry') {
      // glare, set jaw, pressed lips. No nose wrinkle and no upper-lip raise: those read as disgust.
      both('browDown', 0.7 + 0.38 * k); both('eyeSquint', 0.3 + 0.35 * k); both('eyeWide', 0.25 * k);
      both('mouthPress', (0.45 + 0.5 * k) * q); both('mouthFrown', (0.3 + 0.4 * k) * q); up(I.mouthShrugLower, 0.5 * k * q); up(I.jawForward, 0.6 * k);
      both('mouthStretch', 0.25 * k * q);
      for (const nm of ['noseSneerLeft', 'noseSneerRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'cheekSquintLeft', 'cheekSquintRight']) v[I[nm]] *= 1 - 0.85 * k;
      v[I.browInnerUp] *= 1 - 0.8 * k; v[I.browOuterUpLeft] *= 1 - 0.8 * k; v[I.browOuterUpRight] *= 1 - 0.8 * k;
    } else if (name === 'sad') {
      cap(I.browInnerUp, 0.45 + 0.85 * k); cap(I.mouthFrownLeft, 0.4 + 0.9 * k); cap(I.mouthFrownRight, 0.4 + 0.9 * k);   // graded: the Stage mapping is at full for a small one
      up(I.browInnerUp, 0.4 + 0.68 * k); v[I.browOuterUpLeft] *= 1 - 0.6 * k; v[I.browOuterUpRight] *= 1 - 0.6 * k;
      both('eyeBlink', 0.3 * k); both('eyeSquint', 0.25 * k); both('mouthFrown', (0.45 + 0.6 * k) * q); up(I.mouthShrugLower, 0.55 * k * q); up(I.mouthPucker, 0.18 * k * q);
    } else if (name === 'smug') {
      const S = (raw[I.mouthSmileLeft] || 0) >= (raw[I.mouthSmileRight] || 0) ? 'Left' : 'Right', O = S === 'Left' ? 'Right' : 'Left';
      up(I['mouthSmile' + S], (0.5 + 0.55 * k) * q); up(I['mouthDimple' + S], 0.65 * k * q); up(I['cheekSquint' + S], 0.6 * k);
      both('eyeBlink', 0.22 * k); up(I['eyeSquint' + S], 0.65 * k); up(I['browOuterUp' + S], 0.7 * k); up(I['browDown' + O], 0.45 * k); up(I['mouthPress' + O], 0.3 * k * q);
    } else if (name === 'disgust') {
      both('noseSneer', 0.5 + 0.55 * k); both('eyeSquint', 0.7 * k); both('cheekSquint', 0.7 * k); both('browDown', 0.65 * k);
      up(I.mouthUpperUpLeft, 0.75 * k * q); up(I.mouthUpperUpRight, 0.5 * k * q); both('mouthFrown', 0.4 * k * q); up(I.mouthShrugUpper, 0.3 * k * q);
    } else if (name === 'skeptical') {
      const U = (raw[I.browOuterUpLeft] || 0) >= (raw[I.browOuterUpRight] || 0) ? 'Left' : 'Right', D = U === 'Left' ? 'Right' : 'Left';
      up(I['browOuterUp' + U], 0.5 + 0.58 * k); up(I['eyeWide' + U], 0.6 * k); up(I['browDown' + D], 0.95 * k); up(I['eyeSquint' + D], 0.75 * k); up(I['cheekSquint' + D], 0.4 * k);
      v[I['browOuterUp' + D]] *= 1 - 0.9 * k; both('mouthPress', 0.4 * k * q); up(I['mouth' + D], 0.7 * k * q); up(I['mouthDimple' + D], 0.7 * k * q); up(I['mouthSmile' + D], 0.3 * k * q);
      up(I['eyeBlink' + D], 0.35 * k);
    }
    return { name, k, fit, own };
  }
  /**
   * STEADY BROWS (Dec 25, the Scientist: brows "spazzing out"). composite() names an emotion afresh every frame and lifts
   * its brows to about half at once, so a calm face whose scores tremble around the first threshold flipped its brows up
   * and down. Here that push starts at nothing and grows with the evidence: full for a real expression, no delay added.
   * was = the brows before composite(), m = what composite() returned.
   */
  const STEADY_BROW = { hatter15: { from: 0.1, over: 0.2, k: 0.25 } };
  const BROWS = ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight'];
  function steadyBrows(v, I, m, was, host) {
    const S = STEADY_BROW[host]; if (!S || !m) return false;
    const top = 0.75 * Math.pow(m.fit, 4 / 3), w = smooth((top - S.from) / S.over) * smooth(m.k / S.k);
    if (w >= 1) return false;
    for (let i = 0; i < BROWS.length; i++) { const k = I[BROWS[i]]; v[k] = was[i] + (v[k] - was[i]) * w; }
    return true;
  }
  /** body language per emotion, degrees at full strength: head [pitch (+ chin down), yaw, roll], chest [pitch, yaw, roll], shoulders up, bounce */
  const BODY = {
    happy:     { head: [-5, 0, 7],   chest: [-2, 0, 2],  sh: 2,  inMs: 300, bounce: 1.6 },
    surprised: { head: [-10, 0, 0],  chest: [-5, 0, 0],  sh: 9,  inMs: 200 },
    angry:     { head: [12, 0, 0],   chest: [8, 0, 0],   sh: 8,  inMs: 300 },
    sad:       { head: [8, 0, 7],    chest: [4, 0, 2],   sh: -3, inMs: 480 },
    smug:      { head: [-8, 9, -7],  chest: [-2, 3, -2], sh: 0,  inMs: 420 },
    disgust:   { head: [-5, -12, -4], chest: [-4, -5, 0], sh: 4, inMs: 300 },
    skeptical: { head: [3, 7, 12],   chest: [0, 3, 7],   sh: 0,  inMs: 480 },
  };
  /** PAINTED hosts (Ryo, Melanie): big heads on short necks. The table above tipped the chin down 20 degrees for anger and
   *  hid the mouth behind the collar: here the head stays up, the chest leans and the shoulders do the acting. */
  const CLASSIC_BODY = {
    happy:     { head: [-6, 0, 8],   chest: [-3, 0, 3],  sh: 3,  inMs: 260, bounce: 1.8 },
    surprised: { head: [-7, 0, 0],   chest: [-5, 0, 0],  sh: 11, inMs: 170 },
    angry:     { head: [-1, 0, 0],   chest: [5, 0, 0],   sh: 8,  inMs: 240 },
    sad:       { head: [1, 0, 9],    chest: [3, 0, 3],   sh: -7, inMs: 400 },
    smug:      { head: [-7, 8, -7],  chest: [-2, 3, -2], sh: 2,  inMs: 340 },
    skeptical: { head: [-2, 6, 11],  chest: [0, 3, 5],   sh: 2,  inMs: 320 },
  };
  /** v(name) -> 0..1 ARKit-style score (Left/Right names). Returns the seven readable emotions, each 0..1. */
  function emotions(v) {
    const m = (a) => (v(a + 'Left') + v(a + 'Right')) / 2, c = (x) => clamp(x, 0, 1);
    const smileL = v('mouthSmileLeft'), smileR = v('mouthSmileRight'), smile = (smileL + smileR) / 2, frown = m('mouthFrown');
    const browUp = Math.max(v('browInnerUp'), m('browOuterUp')), browDown = m('browDown'), wide = m('eyeWide'), jaw = v('jawOpen');
    const sneer = m('noseSneer'), press = Math.max(m('mouthPress'), v('mouthClose') * 0.6), squint = Math.max(m('eyeSquint'), m('cheekSquint'));
    const lipUp = smooth(m('mouthUpperUp') / 0.25);   // a wrinkled nose without a raised upper lip is a scowl, not disgust
    const lopsided = Math.abs(smileL - smileR), oneBrow = Math.abs(v('browOuterUpLeft') - v('browOuterUpRight')) + 0.5 * Math.abs(v('browDownLeft') - v('browDownRight'));
    return {
      happy: c(1.15 * smile * (0.75 + 0.5 * squint) - 0.6 * lopsided - 0.5 * browDown),
      surprised: c(0.55 * browUp + 0.5 * wide + 0.35 * jaw - 0.8 * smile - 0.6 * frown),
      angry: c(0.9 * browDown + 0.3 * press + 0.2 * squint - 0.9 * Math.max(0, sneer - 0.6 * browDown) - 0.8 * m('mouthUpperUp') - 0.6 * smile),
      sad: c(0.75 * frown + 0.45 * v('browInnerUp') + 0.2 * v('mouthShrugLower') - 0.5 * wide - 0.5 * browDown),
      smug: c(1.5 * lopsided * (0.6 + 0.4 * Math.max(smileL, smileR)) + 0.2 * m('mouthDimple') - 0.4 * jaw),
      disgust: c(1.4 * Math.max(0, sneer - 0.45 * browDown) + 0.5 * m('mouthUpperUp') * (0.5 + 0.5 * lipUp) - 0.5 * smile - 0.4 * press),
      skeptical: c(1.1 * oneBrow - 0.5 * smile - 0.3 * jaw),
    };
  }
  /** Names the expression once it has been clear for long enough. step(scores, tMs, level) -> null | { emotion, strength } */
  class EmotionReader {
    constructor(o) { this.o = Object.assign({}, TUNE.emotion, o); this.reset(); }
    reset() { this.cand = null; this.since = 0; this.firedAt = {}; this.lastAny = -1e9; this.now = null; this.armed = true; }
    step(sc, tMs, level = 'wild') {
      const o = this.o; let best = null, top = 0;
      for (const k in sc) if (sc[k] > top) { top = sc[k]; best = k; }
      this.now = top >= o.off ? { emotion: best, strength: top } : null;
      if (top < o.off) { this.cand = null; this.armed = true; return null; }
      if (top < o.on) return null;
      if (best !== this.cand) { this.cand = best; this.since = tMs; this.armed = true; return null; }
      if (!this.armed || tMs - this.since < (o.holdMs[level] || o.holdMs.wild)) return null;
      if (tMs - this.lastAny < (o.anyMs[level] || o.anyMs.wild) || tMs - (this.firedAt[best] ?? -1e9) < (o.againMs[level] || o.againMs.wild)) return null;
      this.armed = false; this.firedAt[best] = this.lastAny = tMs;      // once per held expression: relax it to arm the next
      return { emotion: best, strength: top };
    }
  }

  /** CLASSIC hosts: js/expr.js snap name -> [emotion, strength] */
  const CLASSIC_MOOD = { smile: ['happy', 0.6], grin: ['happy', 0.85], laugh: ['happy', 1], wink: ['happy', 0.5], tongue: ['happy', 0.6],
    surprise: ['surprised', 0.8], shocked: ['surprised', 1], angry: ['angry', 0.9], sad: ['sad', 0.9], smirk: ['smug', 0.85], squint: ['skeptical', 0.6], brow: ['skeptical', 0.9] };

  // ------------------------------------------------------------------ health
  /** ages in ms since each stream last carried a real measurement (Infinity = never) -> 'ok' | 'coast' | 'lost' each */
  function healthOf(age, o = TUNE.health) {
    const s = (a) => (a <= o.okMs ? 'ok' : a <= o.lostMs ? 'coast' : 'lost');
    const feed = age.feed <= o.okMs ? 'ok' : age.feed <= o.feedLostMs ? 'coast' : 'lost';
    return { face: s(age.face), hands: s(age.hands), body: s(age.body), feed };
  }

  // ------------------------------------------------------------------ the page (avatar.html)
  function install(win) {
    const guard = createPoseGuard(), reader = new EmotionReader();
    const CLS = [[/^(Head|Neck)$/, 'head'], [/^(Spine|Chest)$/, 'torso'], [/^(Left|Right)Shoulder$/, 'shoulder'], [/^(Left|Right)(Arm|ForeArm)$/, 'arm'],
      [/^(Left|Right)Hand$/, 'hand'], [/^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d$/, 'finger']];
    const lists = new WeakMap(), q = [0, 0, 0, 1];
    let heroNow = null, lastT = -1e9, off = false;
    const calm = { Left: null, Right: null };
    // body language: eased offsets on head / chest / shoulders that follow the named emotion (off with ?smooth=0, and in Natural range)
    let preNow = null, preAt = -1, rawNow = null, rawAt = -1, mood = null, moodAt = -1e9, moodSince = 0, moodName = null;
    let blLast = null, big = null;      // BIG REACTIONS: { name, at, side, k } while one plays
    const bigAge = (tMs) => (big ? (tMs - big.at) / 1000 : -1);
    const blSeal = () => { if (!blLast) return; for (const k in blLast) { const n = blLast[k], K = n && blKeep.get(n); if (K && K.on) { const r = n.rotationQuaternion; K.o = [r.x, r.y, r.z, r.w]; } } };
    const bl = { x: new Float64Array(8), v: new Float64Array(8) }, blNodes = new WeakMap();
    const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    const euler = (px, py, pz) => { const h = RAD / 2, a = [Math.sin(px * h), 0, 0, Math.cos(px * h)], b = [0, Math.sin(py * h), 0, Math.cos(py * h)], c = [0, 0, Math.sin(pz * h), Math.cos(pz * h)]; return qmul(qmul(b, a), c); };
    /** turn a bone by a rotation given in the stage's own axes (so it works whatever the bone's local axes are) */
    // A bone nobody rewrites each frame (shoulders, chest on some clips) would keep last frame's offset and wind up:
    // remember what it was before the offset and what it ended the frame as, and put it back first.
    const blKeep = new WeakMap();
    function turn(n, px, py, pz) {
      if (!n || !n.rotationQuaternion) return;
      const r0 = n.rotationQuaternion; let K = blKeep.get(n);
      if (K && K.on && Math.abs(r0.x * K.o[0] + r0.y * K.o[1] + r0.z * K.o[2] + r0.w * K.o[3]) > 0.9999995) r0.set(K.b[0], K.b[1], K.b[2], K.b[3]);
      if (K) K.on = false;
      if (Math.abs(px) + Math.abs(py) + Math.abs(pz) < 0.02) return;
      if (!K) blKeep.set(n, K = { b: [0, 0, 0, 1], o: [0, 0, 0, 1], on: false });
      K.b = [r0.x, r0.y, r0.z, r0.w]; K.on = true;
      n.computeWorldMatrix(true); const A0 = n.absoluteRotationQuaternion; if (!A0) return;
      const A = [A0.x, A0.y, A0.z, A0.w], d = qmul(qmul([-A[0], -A[1], -A[2], A[3]], euler(px, py, pz)), A), r = n.rotationQuaternion, o = qmul([r.x, r.y, r.z, r.w], d), L = Math.hypot(o[0], o[1], o[2], o[3]) || 1;
      r.set(o[0] / L, o[1] / L, o[2] / L, o[3] / L);
    }
    let room = 1;      // how much of the neck the real head turn leaves free (js/avatar.js neckLimit)
    function bodyLanguage(hero, tMs, dt, nodes) {
      const test = win.__blTest, live = mood && tMs - moodAt < 120, B = test ? null : live ? (nodes && CLASSIC_BODY[mood.name]) || BODY[mood.name] : null, k = live ? Math.pow(mood.k, 0.6) : 0;
      if (live && mood.name !== moodName) { moodName = mood.name; moodSince = tMs; } else if (!live) moodName = null;
      const goal = test ? [test.pitch || 0, test.yaw || 0, test.roll || 0, test.cpitch || 0, test.cyaw || 0, test.croll || 0, test.sh || 0, 0]
        : B ? [B.head[0] * k, B.head[1] * k, B.head[2] * k, B.chest[0] * k, B.chest[1] * k, B.chest[2] * k, B.sh * k, 0] : [0, 0, 0, 0, 0, 0, 0, 0];
      if (B && B.bounce) { const a = (tMs - moodSince) / 1000; goal[0] += B.bounce * k * Math.sin(a * 13) * Math.exp(-a * 2.2); }
      // critically damped: quick in (the emotion's own time), slower out
      const w = 4.6 / ((B ? B.inMs : 750) / 1000); let any = 0;
      for (let i = 0; i < 7; i++) { const j = bl.x[i] - goal[i], z = (bl.v[i] + w * j) * dt, e = Math.exp(-w * dt); bl.x[i] = goal[i] + (j + z) * e; bl.v[i] = (bl.v[i] - w * z) * e; any += Math.abs(bl.x[i]); }
      let N = nodes || blNodes.get(hero);
      if (!N) { const f = (nm) => hero.transformNodes.find((n) => n.name === nm) || null; N = { head: f('Head'), neck: f('Neck'), chest: f('Chest') || f('Spine'), l: f('LeftShoulder'), r: f('RightShoulder') }; blNodes.set(hero, N); }
      const S = TUNE.bodySign; let x = any < 0.03 ? [0, 0, 0, 0, 0, 0, 0] : Array.from(bl.x).slice(0, 7); blLast = N;
      // BIG REACTIONS: the flourish rides on top of the eased mood (its own quick envelope, then gone)
      const fb = big ? bigBody(big.name, bigAge(tMs), big.side) : null;
      if (fb) { for (let i = 0; i < 7; i++) x[i] += fb[i] * (0.75 + 0.25 * big.k); } else if (big && bigAge(tMs) > 0) big = null;
      for (let i = 0; i < 3; i++) x[i] *= room;
      if (nodes) {      // painted hosts: a flourish may not push the chin down over the mouth either
        const down = x[0] + x[3]; if (down > 5) { const over = down - 5 - 1.5 * (1 - Math.exp(-(down - 5) / 1.5)); x[0] -= over; }
        x[6] = -clamp(x[6], -7, 14) * clamp(nodes.free ?? 1, 0, 1);      // their shoulder bones turn the other way (measured); a droop stops before the arms meet the hips
      }
      turn(N.chest, S[0] * x[3], S[1] * x[4], S[2] * x[5]);
      turn(N.l, 0, 0, S[3] * x[6]); turn(N.r, 0, 0, -S[3] * x[6]);
      turn(N.neck, S[0] * x[0] * 0.4, S[1] * x[1] * 0.4, S[2] * x[2] * 0.4); turn(N.head, S[0] * x[0] * 0.6, S[1] * x[1] * 0.6, S[2] * x[2] * 0.6);
    }
    const seen = { face: -Infinity, hands: -Infinity, body: -Infinity, feed: -Infinity, packet: null };
    let health = { face: 'lost', hands: 'lost', body: 'lost', feed: 'lost', reconnecting: false, at: 0 };
    win.RVTrackHealth = health;
    const fire = (name, detail) => { try { win.dispatchEvent(new win.CustomEvent(name, { detail })); } catch (e) { /* no listeners */ } };
    try { off = new URLSearchParams(win.location.search).get('smooth') === '0'; } catch (e) { /* default on */ }
    win.RVSmooth = {
      TUNE, guard, get on() { return !off; }, set on(v) { off = !v; guard.reset(); },
      /** js/avatar.js, once per drawn frame after every module has posed the joints: the joints' last word */
      /** js/host28/faceit.js, right after the Stage mapping: the readable lift on the weights it is about to ease toward */
      /** js/host28/faceit.js, before the Stage mapping: the calibrated scores as the actor made them */
      get mood() { return mood; }, get rawNow() { return rawNow; },
      pre(v) { if (!preNow) preNow = new Float32Array(52); preNow.set(v.length > 52 ? v.subarray(0, 52) : v); preAt = lastT; },
      raw(v) { if (!rawNow) rawNow = new Float32Array(52); rawNow.set(v.length > 52 ? v.subarray(0, 52) : v); rawAt = lastT; },
      lift(v, I, heroId) {
        if (off) return v;
        const was = STEADY_BROW[heroId] ? BROWS.map((nm) => v[I[nm]]) : null;
        const m = rawNow && rawAt === lastT ? composite(v, I, rawNow, heroId, preNow && preAt === lastT ? preNow : null) : null;
        mood = m; moodAt = lastT;
        // STEADY BROWS: the lift reads the brows too, so it runs once on the steadied ones (for the brows) and once as before (for the rest)
        let own = null;
        if (was && m) { own = Float32Array.from(v); if (steadyBrows(own, I, m, was, heroId)) expressionLift(own, I, heroId); else own = null; }
        expressionLift(v, I, heroId);
        if (own) for (const nm of BROWS) v[I[nm]] = own[I[nm]];
        if (big) bigFace(v, I, big.name, bigAge(lastT), big.side);      // BIG REACTIONS: the face of the flourish
        return v;
      },
      get big() { return big; },
      /** tools: forget the reader's cooldowns and any playing flourish (a fresh show) */
      resetReactions() { reader.reset(); big = null; },
      /** js/avatar.js, CLASSIC hosts (Ryo, Melanie) once per frame after the head chain is posed: expr = the snapped
       *  expression of js/expr.js (or null). Gives them the same body language, held-emotion reader and big reactions. */
      classic(hero, nodes, expr, tMs, dtMs, live, talking) {
        if (off || !hero || !nodes) return;
        const map = CLASSIC_MOOD[expr] || null;
        if (map && live) { mood = { name: map[0], k: map[1] }; moodAt = tMs; } else mood = null;
        const sc = { happy: 0, surprised: 0, angry: 0, sad: 0, smug: 0, disgust: 0, skeptical: 0 }; if (map && live) sc[map[0]] = map[1];
        try { this.face(null, tMs, hero.id, live, talking, sc); } catch (e) { /* no reader this frame */ }
        lastT = tMs;
        try { bodyLanguage(hero, tMs, clamp((dtMs || 16) / 1000, 1 / 240, 1 / 20), nodes); } catch (e) { /* the pose as it was */ }
      },
      /** js/body.js: this arm ('Left' | 'Right' bone side) is coming back from idle: carry it in calmly for ms */
      calm(side, tMs, ms) { calm[side] = { from: tMs, until: tMs + ms }; },
      pose(hero, tMs, dtMs, free = 1) {
        room = clamp(Number(free) || 0, 0, 1);
        if (off || !hero || !hero.transformNodes) return;
        if (hero !== heroNow || !(tMs - lastT < 120) || !(dtMs > 0)) { guard.reset(); heroNow = hero; }
        lastT = tMs;
        let list = lists.get(hero);
        if (!list) { list = []; for (const n of hero.transformNodes) { const c = CLS.find((c) => c[0].test(n.name)); if (c && n.rotationQuaternion) list.push([n, c[1]]); } lists.set(hero, list); }
        const dt = clamp(dtMs / 1000, 1 / 240, 1 / 20);
        const cs = (side) => { const c = calm[side]; if (!c || tMs >= c.until || tMs < c.from) return 1; const u = (tMs - c.from) / (c.until - c.from); return TUNE.arm.calm + (1 - TUNE.arm.calm) * smooth((u - 0.55) / 0.45); };
        const cL = cs('Left'), cR = cs('Right');
        try { bodyLanguage(hero, tMs, dt); } catch (e) { /* the pose as it was */ }
        for (const [n, cls] of list) {
          const r = n.rotationQuaternion; q[0] = r.x; q[1] = r.y; q[2] = r.z; q[3] = r.w;
          guard.step(n, q, dt, cls, cls === 'head' || cls === 'torso' ? 1 : n.name.charCodeAt(0) === 76 ? cL : cR);
          if (q[0] !== r.x || q[1] !== r.y || q[2] !== r.z || q[3] !== r.w) r.set(q[0], q[1], q[2], q[3]);
        }
        blSeal();
      },
      /** js/avatar.js, same call site: the newest tracker packet and when it arrived (page clock) */
      note(perf, perfAt, tMs, legsLive) {
        if (perf && perf !== seen.packet) {
          seen.packet = perf; seen.feed = perfAt;
          if (perf.face) seen.face = perfAt;
          if (perf.hands && (perf.hands.l || perf.hands.r)) seen.hands = perfAt;
          if (perf.body && (perf.body.arms && (perf.body.arms.l || perf.body.arms.r) || perf.lower || perf.body.legs)) seen.body = perfAt;
        }
        if (legsLive) seen.body = tMs;
        const h = healthOf({ face: tMs - seen.face, hands: tMs - seen.hands, body: tMs - seen.body, feed: tMs - seen.feed });
        const everLive = seen.feed > -Infinity;
        h.reconnecting = everLive && h.feed !== 'ok';
        if (h.face !== health.face || h.hands !== health.hands || h.body !== health.body || h.feed !== health.feed || h.reconnecting !== health.reconnecting) {
          h.at = Date.now(); health = win.RVTrackHealth = h; fire('rv-track-health', h);
        }
      },
      /** js/host28/faceit.js, once per drawn frame with the scores it is about to show: names a sustained clear expression */
      face(read, tMs, heroId, live, talking, scores) {
        if (off || !live) { reader.cand = null; win.RVFaceEmotion = null; return null; }
        if (talking) reader.cand = null;      // never while he is simply talking: the hold starts again when he stops
        const magic = win.RVMagic, level = magic && magic.sensitivity || 'wild';
        const hit = reader.step(scores || emotions(read), tMs, level);
        win.RVFaceEmotion = reader.now;
        if (!hit) return null;
        const auto = !!(magic && magic.auto === true), detail = { emotion: hit.emotion, strength: +hit.strength.toFixed(2), hero: heroId, auto };
        fire('rv-face-emotion', detail);
        // Magic: Auto on = the matching flourish. The page's own effect bus draws it; nothing is asked for when Auto is off.
        if (auto && !(big && bigAge(tMs) < TUNE.big[big.name].ms / 1000)) {      // BIG REACTIONS: one at a time
          const L = (a) => (read ? read(a + 'Left') : 0), R = (a) => (read ? read(a + 'Right') : 0);
          const side = hit.emotion === 'skeptical' ? (L('browOuterUp') >= R('browOuterUp') ? 1 : -1) : (L('mouthSmile') >= R('mouthSmile') ? 1 : -1);
          big = { name: hit.emotion, at: tMs, side, k: clamp(hit.strength, 0, 1) }; detail.big = hit.emotion;
        }
        if (auto) { fire('rv-face-reaction', detail); try { const fl = TUNE.emotion.flourish[hit.emotion]; if (fl && (level !== 'calm' || hit.emotion === 'surprised')) detail.fired = magic.fire(fl[0], { power: fl[1] * (0.6 + 0.4 * hit.strength) }) ? fl[0] : null; } catch (e) { /* no Fire on this page */ } }
        return detail;
      },
    };
  }

  return { gradeKnee, bigEnvelope, bigBody, bigFace, CLASSIC_MOOD, TUNE, OutlierGate, Channel, coastTravel, reacquireMs, createPoseGuard, softAmplify, expressionLift, composite, steadyBrows, BODY, CLASSIC_BODY, emotions, EmotionReader, healthOf, install };
});
