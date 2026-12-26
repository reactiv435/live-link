// face-signal.js: MediaPipe's raw face result -> the `face` part of the `perf` message (protocol v2).
// Pure UMD module: no DOM, safe in a worker, in a page (<script>) and in Node tests.
//   browser / worker:  self.VTFaceSignal      Node: require(...) or globalThis.VTFaceSignal
//
//   const fs = VTFaceSignal.create({ mirror: false });
//   const face = fs.process(faceResult, tMs, { width, height });   // faceResult = FaceLandmarker.detectForVideo(...)
//   fs.setMirror(bool); fs.getCalibration(); fs.setCalibration(obj); fs.reset();
//   fs.captureNeutral({ holdMs, timeoutMs }); fs.captureStatus(); fs.calibrationInfo();     (the guided neutral capture)
//
// What it returns (null when there is no face):
//   rot:  [yaw, pitch, roll]  degrees, minus his rest pose; +yaw toward picture right, +pitch up, +roll clockwise on screen
//   pos:  [x, y, s]           head centre against the rest position, in head widths (+x picture right, +y up); s = size ratio
//   bs:   { 52 ARKit names }  0..1, CALIBRATED: his neutral face reads 0, his strong version reads about 1.
//                             eyeBlinkLeft / eyeBlinkRight are the corrected eyelid closure (see `blink`).
//                             Channels MediaPipe does not produce are rebuilt from the landmarks (eyeWide*, mouthFrown*,
//                             cheekSquint*) or stay 0 (cheekPuff, tongueOut, noseSneer*, jawForward).
//   gaze: [x, y]              -1..1, +x picture right, +y up; from the iris landmarks (steadier than eyeLook* with low lids)
//   blink: [l, r]             0..1 eyelid closure, FAST and unfiltered; looking down and smiling do not read as a blink
//   lipGap: optional current inner-lip gap / mouth width (0..1), from landmarks only
//   lipSeal: optional true on a three-point closure from this exposure, independent of the filtered lip gap
//   lm:   { ... }             channels measured on the landmarks in the HEAD's own frame (so a turned head does not fake
//                             an expression), each against his neutral and scaled by his range. See LM_CHANNELS below.
// "Left" / "Right" everywhere mean the LEFT / RIGHT SIDE OF THE PICTURE the viewer sees after `mirror`:
//   mirror off: the picture is the camera picture, so picture-left = the person's right (MediaPipe's "...Right");
//   mirror on:  the picture is flipped, picture-left = the person's left. x directions flip the same way.
// The input itself is never flipped: feed the unmirrored camera frame's result.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceSignal = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const remap01 = (v, lo, hi) => clamp01((v - lo) / (hi - lo));
  const DEG = 180 / Math.PI;

  /** MediaPipe's blendshape order (index 0 is the unused '_neutral'). */
  const MP_NAMES = ['_neutral', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff',
    'cheekSquintLeft', 'cheekSquintRight', 'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft',
    'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight',
    'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight',
    'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft',
    'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
    'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight',
    'noseSneerLeft', 'noseSneerRight'];
  const BS_NAMES = MP_NAMES.slice(1).concat(['tongueOut']);            // the 52 ARKit names
  const swapName = (n) => (/Left$/.test(n) ? n.replace(/Left$/, 'Right') : /Right$/.test(n) ? n.replace(/Right$/, 'Left') : n);
  const MP_INDEX = Object.fromEntries(MP_NAMES.map((n, i) => [n, i]));

  // ------------------------------------------------------------------ landmark channels (`lm`)
  // Everything is measured after the landmarks have been turned back into the head's own frame with the face matrix,
  // in units of the distance between the two eye centres (IOD), then: (value - his neutral) / his range.
  // "about +-1" = his strong version; values are clamped to the range given.
  const LM_CHANNELS = {
    browL: 'brow height, picture-left brow: -1 pulled down .. 0 neutral .. +1 raised                 [-1.3, 1.3]',
    browR: 'same, picture-right brow',
    browTiltL: 'brow angle: -1 inner end down (angry) .. +1 inner end up (worried)                       [-1.3, 1.3]',
    browTiltR: 'same, picture-right brow',
    browPinch: 'brows drawn together (a frown): 0 .. 1                                                  [0, 1.3]',
    eyeOpenL: 'eyelid opening held for a moment (blinks removed): 0 shut .. 1 his normal .. ~1.5 wide   [0, 1.6]',
    eyeOpenR: 'same, picture-right eye',
    squintL: 'lower lid pushed up (smile, wince): 0 .. 1                                                [0, 1.3]',
    squintR: 'same, picture-right eye',
    mouthOpen: 'gap between the lips: 0 closed .. 1 his widest                                          [0, 1.3]',
    mouthWide: 'mouth width: -1 pucker .. 0 neutral .. +1 stretched wide                                [-1.3, 1.3]',
    cornerL: 'lip corner height against the lips, picture-left corner: -1 down (frown) .. +1 up (smile) [-1.3, 1.3]',
    cornerR: 'same, picture-right corner',
    lipPress: 'lips pressed or rolled in (they get thinner): 0 .. 1                                     [0, 1.3]',
    jaw: 'chin dropped (the jaw, whatever the lips do): 0 .. 1                                          [0, 1.3]',
    mouthX: 'mouth pushed sideways: -1 picture left .. +1 picture right                                 [-1.3, 1.3]',
    upperLip: 'upper lip pulled up toward the nose (sneer, disgust): 0 .. 1                             [0, 1.3]',
  };

  // Landmark numbers of the 478-point mesh. 'r' = the PERSON's right side (picture-left in an unmirrored picture).
  const P = {
    r: { out: 33, inn: 133, up: [159, 158, 160], lo: [145, 153, 144], brow: [70, 63, 105, 66, 107], iris: 468, corner: 61 },
    l: { out: 263, inn: 362, up: [386, 385, 387], lo: [374, 380, 373], brow: [300, 293, 334, 296, 336], iris: 473, corner: 291 },
    lipTop: 0, lipBot: 17, inUp: 13, inLo: 14, noseBase: 2, chin: 152, edgeR: 234, edgeL: 454, bridge: 168,
  };
  const BROW_W = [0.5, 1, 1, 1, 1];                                     // the outermost brow point is the least reliable

  // ------------------------------------------------------------------ calibration defaults
  // rest = neutral value, up / dn = distance from rest to the strong version. For blendshapes dn is unused.
  // These are GENERIC starting values; his own numbers replace them (captureNeutral, the slow adaptation, or a saved
  // calibration from setCalibration). Geometric channels are in IOD units.
  const D = (rest, up, dn) => ({ rest, up, dn: dn == null ? up : dn });
  const GEO_DEFAULT = {
    browHr: D(0.36, 0.085, 0.045), browHl: D(0.36, 0.085, 0.045),
    browTr: D(0.02, 0.05, 0.05), browTl: D(0.02, 0.05, 0.05),
    browGap: D(0.36, 0.03, 0.05),
    gapR: D(0.30, 0.10, 0.30), gapL: D(0.30, 0.10, 0.30),               // lid gap / eye width
    lowR: D(-0.13, 0.06, 0.05), lowL: D(-0.13, 0.06, 0.05),             // lower lid against the corner line / eye width
    irisXr: D(0, 0.13, 0.13), irisXl: D(0, 0.13, 0.13), irisY: D(0, 0.07, 0.07),
    mouthW: D(0.80, 0.22, 0.20), mouthO: D(0.0, 0.45, 0.02),
    cornR: D(0.0, 0.09, 0.07), cornL: D(0.0, 0.09, 0.07),
    lipT: D(0.30, 0.08, 0.13), jawD: D(1.05, 0.30, 0.05),
    mouthX: D(0, 0.07, 0.07), upLip: D(0.30, 0.05, 0.06),
  };
  const BS_DEFAULT_UP = {                                                // typical strong values of the usable blendshapes
    browDownLeft: 0.6, browDownRight: 0.6, browInnerUp: 0.6, browOuterUpLeft: 0.6, browOuterUpRight: 0.6,
    eyeBlinkLeft: 0.6, eyeBlinkRight: 0.6, eyeLookDownLeft: 0.6, eyeLookDownRight: 0.6, eyeLookInLeft: 0.6, eyeLookInRight: 0.6,
    eyeLookOutLeft: 0.6, eyeLookOutRight: 0.6, eyeLookUpLeft: 0.3, eyeLookUpRight: 0.3, eyeSquintLeft: 0.3, eyeSquintRight: 0.3,
    jawLeft: 0.2, jawRight: 0.2, jawOpen: 0.5, mouthClose: 0.2, mouthDimpleLeft: 0.3, mouthDimpleRight: 0.3,
    mouthFunnel: 0.25, mouthLeft: 0.3, mouthRight: 0.3, mouthLowerDownLeft: 0.5, mouthLowerDownRight: 0.5, mouthPressLeft: 0.3,
    mouthPressRight: 0.3, mouthPucker: 0.6, mouthRollLower: 0.3, mouthRollUpper: 0.25, mouthShrugLower: 0.5, mouthShrugUpper: 0.3,
    mouthSmileLeft: 0.8, mouthSmileRight: 0.8, mouthStretchLeft: 0.4, mouthStretchRight: 0.4, mouthUpperUpLeft: 0.7, mouthUpperUpRight: 0.7,
  };
  /**
   * Head-pose correction. Even in the head's own frame the measurements drift when the head nods or turns (the mesh's
   * depth is only an estimate): a nod of 10 degrees reads like a third of a brow raise. Per channel: change of the raw
   * measurement per 10 degrees of [pitch, yaw] away from the rest pose, fitted on the owner's recorded footage
   * (6600 frames, tmp/face/dump_geo.mjs). Only channels with a clear geometric drift are corrected; gaze and the mouth
   * opening are left alone (there the head really does move with the expression).
   */
  const POSE = {
    browHr: [0.0284, -0.0172], browHl: [0.0259, -0.0197], browTr: [-0.0331, 0], browTl: [-0.0056, 0],
    lowR: [-0.0322, 0], lowL: [-0.0335, -0.0096], cornR: [0.017, -0.0108], cornL: [0.017, -0.0085],
    jawD: [0.0717, -0.0147], mouthX: [0, -0.034],
  };
  /** Dead or near-dead in MediaPipe's model (measured on his footage too): rebuilt from the landmarks, or left at 0. */
  const DEAD = ['cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'mouthFrownLeft',
    'mouthFrownRight', 'noseSneerLeft', 'noseSneerRight'];
  const BS_DEAD = 0.025;                                                 // calibrated blendshapes: movement under this is noise

  // ------------------------------------------------------------------ filters
  /** One Euro filter (Casiez et al.): cutoff = minCutoff + beta * |speed|. */
  class OneEuro {
    constructor(minCutoff, beta, dCutoff) { this.mc = minCutoff; this.beta = beta; this.dc = dCutoff == null ? 1 : dCutoff; this.x = null; this.dx = 0; this.t = null; }
    reset() { this.x = null; this.dx = 0; this.t = null; }
    filter(v, tMs) {
      if (this.x === null || this.t === null) { this.x = v; this.dx = 0; this.t = tMs; return v; }
      let dt = (tMs - this.t) / 1000;
      if (!(dt > 0)) return this.x;
      if (dt > 0.5) dt = 0.5;
      this.t = tMs;
      const alpha = (fc) => 1 / (1 + 1 / (2 * Math.PI * fc * dt));
      this.dx += alpha(this.dc) * ((v - this.x) / dt - this.dx);
      this.x += alpha(this.mc + this.beta * Math.abs(this.dx)) * (v - this.x);
      return this.x;
    }
  }
  /** Filter settings [minCutoff Hz, beta, derivative cutoff Hz], tuned on his footage (tools/face-signal-check.mjs). */
  const FILTER = {
    channel: [2.0, 2.5, 6],     // calibrated expression channels (units per second)
    lid: [3.0, 4.0, 8],         // the held eyelid opening
    gaze: [2.5, 2.0, 6],
    rot: [1.5, 0.12, 4],        // degrees
    pos: [1.2, 3.0, 4],         // head widths
  };

  /** Lowest value of the last `ms` (a blink is too short to move it) / highest value (a blink dip does not pull it down). */
  class Window {
    constructor(ms, max) { this.ms = ms; this.max = !!max; this.q = []; }
    reset() { this.q.length = 0; }
    push(v, t) {
      const q = this.q;
      q.push(t, v);
      while (q.length > 2 && t - q[0] > this.ms) q.splice(0, 2);
      let m = v;
      for (let i = 1; i < q.length; i += 2) if (this.max ? q[i] > m : q[i] < m) m = q[i];
      return m;
    }
  }

  // ------------------------------------------------------------------ what "neutral" and "strong" are, per channel
  /**
   * Which value of everything seen counts as "his neutral", per channel, as a quantile. NEVER the most common value:
   * while he talks or laughs the most common lip gap / smile / brow height IS the talking, laughing, raised one, and a
   * neutral learned from it swallows exactly those expressions (the day-one failure of the first v2).
   *   one-sided channels (the expression only ever adds: lip gap, jaw drop, smile, brow raise, squint): a LOW quantile;
   *   channels whose expression takes away (brows drawn together, lips pressed thin, upper lip pulled up): a HIGH one;
   *   the lid gap: a little above the middle (blinks, looking down and smiling all pull it down, wide eyes are rare);
   *   two-sided channels (brow angle, gaze, mouth sideways, the mouth's width and corners): about the middle.
   * Only a steady, neutral face contributes, and only during startup.
   */
  const REST_Q = { browHr: 0.22, browHl: 0.22, browTr: 0.5, browTl: 0.5, browGap: 0.8, gapR: 0.65, gapL: 0.65, lowR: 0.25, lowL: 0.25,
    irisXr: 0.5, irisXl: 0.5, irisY: 0.5, mouthW: 0.4, mouthO: 0.12, cornR: 0.4, cornL: 0.4, lipT: 0.75, jawD: 0.2, mouthX: 0.5, upLip: 0.7 };
  /** The learned neutral of these can never be more than this, whatever he does for however long (IOD units). */
  const REST_CAP = { mouthO: 0.07 };
  /** Blendshapes are all one-sided. The learned neutral never passes the cap: a laugh held for a minute stays a laugh. */
  const BS_REST_Q = 0.15, BS_REST_Q_EYE = 0.3;
  const BS_REST_CAP = { mouthSmileLeft: 0.12, mouthSmileRight: 0.12, jawOpen: 0.06, mouthFunnel: 0.08, browInnerUp: 0.15, browOuterUpLeft: 0.12, browOuterUpRight: 0.12,
    browDownLeft: 0.12, browDownRight: 0.12, eyeSquintLeft: 0.5, eyeSquintRight: 0.5, eyeBlinkLeft: 0.35, eyeBlinkRight: 0.35, eyeLookDownLeft: 0.4, eyeLookDownRight: 0.4,
    eyeLookInLeft: 0.3, eyeLookInRight: 0.3, eyeLookOutLeft: 0.3, eyeLookOutRight: 0.3, eyeLookUpLeft: 0.2, eyeLookUpRight: 0.2, mouthShrugLower: 0.35, mouthShrugUpper: 0.35,
    mouthPressLeft: 0.25, mouthPressRight: 0.25, mouthRollLower: 0.25, mouthRollUpper: 0.25, mouthPucker: 0.2, mouthUpperUpLeft: 0.12, mouthUpperUpRight: 0.12,
    mouthLowerDownLeft: 0.12, mouthLowerDownRight: 0.12 };
  const BS_REST_CAP_DEFAULT = 0.15;
  /**
   * Weights in seconds for uncalibrated startup. A guided neutral and its
   * expression ranges stay fixed until replaced. Looking at another screen
   * never counts as evidence that the host has a different resting gaze.
   */
  const TRUST = { fresh: 2, loaded: 60, captured: Infinity }, SLOW = { irisXr: 10, irisXl: 10, irisY: 10 };
  const MEMORY_S = 600;                                                  // what was seen is forgotten over about ten minutes

  /** One channel's statistics: a slowly forgetting histogram of everything seen (weights in seconds) and an anchor. */
  class Stat {
    constructor(def, lo, hi, q, cap, slow) {
      this.lo = lo; this.hi = hi; this.n = 48; this.q = q; this.cap = cap == null ? Infinity : cap; this.slow = slow || 1;
      this.h = new Float32Array(this.n); this.total = 0;
      this.rest = def.rest; this.up = def.up; this.dn = def.dn;
      this.anchor = { rest: def.rest, up: def.up, dn: def.dn }; this.trust = TRUST.fresh; this.captured = false;
    }
    add(v, w) {
      const k = clamp(Math.floor((v - this.lo) / (this.hi - this.lo) * this.n), 0, this.n - 1);
      this.h[k] += w; this.total += w;
    }
    decay(f) { for (let i = 0; i < this.n; i++) this.h[i] *= f; this.total *= f; }
    forget() { this.h.fill(0); this.total = 0; }
    _pct(q) {
      let acc = 0;
      const want = q * this.total;
      for (let i = 0; i < this.n; i++) {
        if (acc + this.h[i] >= want) return this.lo + (i + (this.h[i] > 0 ? (want - acc) / this.h[i] : 0.5)) * (this.hi - this.lo) / this.n;
        acc += this.h[i];
      }
      return this.hi;
    }
    /** A new anchor: `kind` = 'loaded' | 'captured'. What the session showed before a capture is forgotten. */
    setAnchor(rest, up, dn, kind) {
      this.rest = rest; this.anchor.rest = rest;
      if (up != null) { this.up = up; this.anchor.up = up; }
      if (dn != null) { this.dn = dn; this.anchor.dn = dn; }
      this.captured = kind === 'captured'; this.trust = TRUST[kind] || TRUST.loaded;
      this.forget();
    }
    /** Re-estimate (called about twice a second). `ease` 0..1 = how far to move toward the new estimate. */
    refresh(ease) {
      if (this.captured || this.total < 1) return;
      const A = this.anchor, w0 = this.trust * this.slow, est = Math.min(this._pct(this.q), this.cap);
      const target = (w0 * A.rest + this.total * est) / (w0 + this.total);
      this.rest += (target - this.rest) * ease;
      // A histogram of quiet frames says nothing about expressive range.
      // Preserve the seed's full range, even over successive saved sessions.
    }
    /** value -> about -1..1 (0 = neutral, +-1 = strong), with a small dead zone. */
    norm(v, dead) {
      const d = v - this.rest;
      const r = d >= 0 ? this.up : this.dn, z = dead || 0;
      const a = Math.abs(d) / Math.max(1e-6, r);
      return a <= z ? 0 : Math.sign(d) * (a - z) / (1 - z);
    }
  }

  // ------------------------------------------------------------------ the guided neutral capture
  /**
   * A frame may only go into a captured neutral when it passes these checks. They use ABSOLUTE numbers (MediaPipe's raw
   * blendshape scores, lip gap and lid gap in eye-distance units), so they work on day one with no calibration at all.
   * Measured on the owner's clips: talking opens the lips to 0.11-0.14 (closed: 0.00-0.02) and the jaw score to 0.03-0.24;
   * a smile scores 0.3-0.9 (talking: under 0.1); a blink scores over 0.6 with a lid gap under 0.1 (open: 0.20-0.32).
   */
  const CAPTURE = { holdMs: 2000, timeoutMs: 5000, lipGap: 0.06, jawOpen: 0.12, smileAvg: 0.2, smileOne: 0.35, blink: 0.55, lidGap: 0.13,
    stillDeg: 6, stillPos: 0.1, settleMs: 400, minFrames: 12 };
  const median = (arr) => { const a = Float64Array.from(arr).sort(); const n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : NaN; };

  // ------------------------------------------------------------------ input in either shape
  /** MediaPipe's FaceLandmarkerResult, or one `face` record of tmp/raw/<clip>.json ({ bs, lm, mat }) -> { bs, lm, mat, flat }. */
  function readInput(res) {
    if (!res) return null;
    if (res.lm && res.bs && res.mat) return { bs: res.bs, lm: res.lm, mat: res.mat, flat: true, names: null };
    const lm = res.faceLandmarks && res.faceLandmarks[0], bsr = res.faceBlendshapes && res.faceBlendshapes[0];
    const mat = res.facialTransformationMatrixes && res.facialTransformationMatrixes[0];
    if (!lm || !lm.length || !bsr || !bsr.categories || !mat) return null;
    return { bs: bsr.categories, lm, mat: mat.data || mat, flat: false, names: true };
  }
  /** One record of tmp/raw/<clip>.json -> the object FaceLandmarker.detectForVideo returns (for tools that want that shape). */
  function resultFromRaw(rec, bsNames) {
    if (!rec) return { faceLandmarks: [], faceBlendshapes: [], facialTransformationMatrixes: [] };
    const names = bsNames || MP_NAMES, lm = [];
    for (let i = 0; i < rec.lm.length; i += 3) lm.push({ x: rec.lm[i], y: rec.lm[i + 1], z: rec.lm[i + 2] });
    return {
      faceLandmarks: [lm],
      faceBlendshapes: [{ categories: rec.bs.map((score, index) => ({ index, score, categoryName: names[index] })) }],
      facialTransformationMatrixes: [{ rows: 4, columns: 4, data: rec.mat }],
    };
  }

  // ------------------------------------------------------------------ the signal
  function create(options) {
    let mirror = !!(options && options.mirror);
    const stats = {}, bsStats = {};
    for (const k in GEO_DEFAULT) { const d = GEO_DEFAULT[k]; stats[k] = new Stat(d, d.rest - 4 * d.dn - 0.05, d.rest + 4 * d.up + 0.05, REST_Q[k], REST_CAP[k], SLOW[k]); }
    for (const n of MP_NAMES.slice(1)) {
      const eye = /^eye/.test(n);
      bsStats[n] = new Stat(D(0.03, BS_DEFAULT_UP[n] || 0.5, 0.5), 0, 1, eye ? BS_REST_Q_EYE : BS_REST_Q, BS_REST_CAP[n] == null ? BS_REST_CAP_DEFAULT : BS_REST_CAP[n], /^eyeLook/.test(n) ? 10 : 1);
    }
    // Only an accepted, source-matched capture restores a head centre. An
    // uncalibrated stream has a short window of eligible quiet time to learn it.
    const freshHead = () => ({ yaw: 0, pitch: 0, roll: 0, cx: null, cy: null, hw: null, n: 0 });
    const head = freshHead();
    let lidSpace=0;
    const STARTUP_S = 30, HOLD_MS = 2500, SETTLE_MS = 165, MAX_GAP_MS = 260;
    let steady = null, hold = null, learnedS = 0, lastInput = null, captureMark = null;
    const filt = {}, raw = new Float32Array(52), geo = {};
    const fil = (key, kind) => filt[key] || (filt[key] = new OneEuro(...FILTER[kind]));
    const lid = { r: mkLid(), l: mkLid() };
    let lastT = null, sinceStats = 0, frames = 0, bsIndex = null;
    let capture = null, captured = false, capturedAtMs = null;
    const capStatus = { state: 'idle', progress: 0, reason: null, seq: 0, why: null };
    const shut = { r: false, l: false };
    let bothShutT = -1e9;

    function mkLid() { return { dn: new Window(250, false), sq: new Window(250, false), open: new Window(380, true) }; }   // 380 ms: his blink plus the slow reopening after it
    function resetFilters() {
      for (const k in filt) filt[k].reset();
      for (const s of ['r', 'l']) { lid[s].dn.reset(); lid[s].sq.reset(); lid[s].open.reset(); shut[s] = false; }
      bothShutT = -1e9;
      steady = null;
    }

    /** The measurements of one frame, in the head's own frame, IOD units (person sides 'r' / 'l'). */
    function measure(inp, W, H) {
      const L = inp.lm, m = inp.mat;
      // head axes in camera space (x image right, y up, z toward the camera); the matrix also carries a scale
      const nx = Math.hypot(m[0], m[1], m[2]) || 1, ny = Math.hypot(m[4], m[5], m[6]) || 1, nz = Math.hypot(m[8], m[9], m[10]) || 1;
      const ax = [m[0] / nx, m[1] / nx, m[2] / nx], ay = [m[4] / ny, m[5] / ny, m[6] / ny], az = [m[8] / nz, m[9] / nz, m[10] / nz];
      const pt = inp.flat
        ? (i) => { const x = L[i * 3] * W, y = -L[i * 3 + 1] * H, z = -L[i * 3 + 2] * W; return [x * ax[0] + y * ax[1] + z * ax[2], x * ay[0] + y * ay[1] + z * ay[2], x * az[0] + y * az[1] + z * az[2]]; }
        : (i) => { const p = L[i], x = p.x * W, y = -p.y * H, z = -p.z * W; return [x * ax[0] + y * ax[1] + z * ax[2], x * ay[0] + y * ay[1] + z * ay[2], x * az[0] + y * az[1] + z * az[2]]; };
      const img = inp.flat ? (i) => [L[i * 3] * W, L[i * 3 + 1] * H, L[i * 3 + 2] * W] : (i) => [L[i].x * W, L[i].y * H, L[i].z * W];
      const eye = {};
      for (const s of ['r', 'l']) {
        const q = P[s], o = pt(q.out), n = pt(q.inn);
        const c = [(o[0] + n[0]) / 2, (o[1] + n[1]) / 2, (o[2] + n[2]) / 2], w = Math.hypot(o[0] - n[0], o[1] - n[1]) || 1;
        let gap = 0, lowY = 0;
        for (let k = 0; k < 3; k++) { const u = pt(q.up[k]), d = pt(q.lo[k]); gap += u[1] - d[1]; if (k === 0) lowY = d[1]; }
        let by = 0, bw = 0;
        const bp = q.brow.map(pt);
        for (let k = 0; k < 5; k++) { by += bp[k][1] * BROW_W[k]; bw += BROW_W[k]; }
        const ir = pt(q.iris);
        eye[s] = { c, w, gap: Math.max(0, gap / 3) / w, low: (lowY - c[1]) / w, browY: by / bw - c[1],
          tilt: (bp[4][1] + 0.5 * bp[3][1]) / 1.5 - (bp[0][1] + 0.5 * bp[1][1]) / 1.5, browIn: bp[4], ix: (ir[0] - c[0]) / w, iy: (ir[1] - c[1]) / w };
      }
      const iod = Math.hypot(eye.r.c[0] - eye.l.c[0], eye.r.c[1] - eye.l.c[1], eye.r.c[2] - eye.l.c[2]) || 1;
      const cr = pt(P.r.corner), cl = pt(P.l.corner), top = pt(P.lipTop), bot = pt(P.lipBot), iu = pt(P.inUp), il = pt(P.inLo), nb = pt(P.noseBase), ch = pt(P.chin);
      const open = Math.max(0, iu[1] - il[1]);
      // the lip line the corners are measured against: the upper lip, lowered by part of the opening (a dropped jaw
      // takes the corners down with it; that is not a frown)
      const ref = iu[1] - 0.42 * open;
      const g = geo;
      g.browHr = eye.r.browY / iod; g.browHl = eye.l.browY / iod; g.browTr = eye.r.tilt / iod; g.browTl = eye.l.tilt / iod;
      g.browGap = Math.abs(eye.l.browIn[0] - eye.r.browIn[0]) / iod;
      g.gapR = eye.r.gap; g.gapL = eye.l.gap; g.lowR = eye.r.low; g.lowL = eye.l.low;
      g.irisXr = eye.r.ix; g.irisXl = eye.l.ix; g.irisY = (eye.r.iy + eye.l.iy) / 2;
      g.mouthW = Math.hypot(cr[0] - cl[0], cr[1] - cl[1]) / iod; g.mouthO = open / iod;
      // A filtered gap can hang open for a syllable. Allow the 3D mouth
      // to seal only when all three inner-lip pairs agree on this exposure.
      const span = g.mouthW * iod;
      g._seal = span >= 12 && Math.abs(iu[1] - il[1]) < span * .012 &&
        Math.abs(pt(82)[1] - pt(87)[1]) < span * .017 &&
        Math.abs(pt(312)[1] - pt(317)[1]) < span * .017;
      // The named camera stream must still carry a soft syllable if a
      // larger landmark packet drops. Use the same local mouth axes as
      // the detailed face reader, including tilted and mirrored cameras.
      // Keep this separate from the smoothed, calibrated mouthOpen control.
      g._lipGap = null;
      const left = img(61), right = img(291);
      const lipX = right[0] - left[0], lipY = right[1] - left[1], width2 = lipX * lipX + lipY * lipY;
      if (width2 >= 144 && Number.isFinite(width2)) {
        const vertical = (u, v) => {
          const a = img(u), b = img(v);
          return ((b[1] - a[1]) * lipX - (b[0] - a[0]) * lipY) / width2;
        };
        const axis = vertical(2, 152);
        const gap = (u, v) => Math.max(0, Math.sign(axis) * vertical(u, v));
        const centre = gap(13, 14), sides = .5 * (gap(82, 87) + gap(312, 317));
        if (Number.isFinite(axis) && Math.abs(axis) > .04 && centre <= 1 && sides <= 1)
          g._lipGap = centre + .36 * clamp(sides - centre, -.023, .023);
      }
      g.cornR = (cr[1] - ref) / iod; g.cornL = (cl[1] - ref) / iod;
      g.lipT = Math.max(0, (top[1] - iu[1]) + (il[1] - bot[1])) / iod; g.jawD = (nb[1] - ch[1]) / iod;
      g.mouthX = ((cr[0] + cl[0]) / 2 - nb[0]) / iod; g.upLip = (nb[1] - top[1]) / iod;
      // head: where it is in the picture and how big
      const a = img(P.edgeR), b = img(P.edgeL), br = img(P.bridge);
      g._cx = br[0]; g._cy = br[1]; g._hw = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
      // head angles (as v1): column-major 4x4, face-model axes in camera space
      g._yaw = Math.atan2(az[0], az[2]) * DEG; g._pitch = Math.asin(clamp(az[1], -1, 1)) * DEG; g._roll = -Math.atan2(ax[1], ax[0]) * DEG;
      // take the head-pose drift out (against the rest pose, limited to +-25 degrees)
      const dp = clamp(g._pitch - head.pitch, -25, 25) / 10, dy = clamp(g._yaw - head.yaw, -25, 25) / 10;
      for (const k in POSE) g[k] -= POSE[k][0] * dp + POSE[k][1] * dy;
    }

    // Compare positions in head widths, not absolute picture coordinates divided
    // by apparent size (a small change in depth otherwise looks like sideways motion).
    function closePose(a, b, degrees, shift, scale) {
      return Math.abs(a[0] - b[0]) <= degrees && Math.abs(a[1] - b[1]) <= degrees &&
        Math.abs(a[2] - b[2]) <= degrees && Math.hypot(a[3] - b[3], a[4] - b[4]) <= shift * b[5] &&
        Math.abs(a[5] / b[5] - 1) <= scale;
    }
    function restReason(g, auto) {
      const C = CAPTURE;
      // A phone is often below a desktop display. Let a steady resting
      // pose define its own small offset. Keep the expression and motion checks.
      const phoneFit=!auto&&capture?.phoneFit;
      const smL = raw[MP_INDEX.mouthSmileLeft], smR = raw[MP_INDEX.mouthSmileRight];
      if (g.mouthO > (auto ? .036 : C.lipGap) || raw[MP_INDEX.jawOpen] > (auto ? .085 : C.jawOpen) ||
          raw[MP_INDEX.mouthPucker] > .4 || raw[MP_INDEX.mouthFunnel] > .26) return 'mouth-open';
      if ((smL + smR) / 2 > C.smileAvg || Math.max(smL, smR) > C.smileOne) return 'smiling';
      if (Math.max(raw[MP_INDEX.eyeBlinkLeft], raw[MP_INDEX.eyeBlinkRight]) > C.blink ||
          Math.min(g.gapR, g.gapL) < C.lidGap) return 'eyes-closed';
      if (phoneFit && Math.abs(g._roll)>21) return 'tilt';
      if (Math.abs(g._yaw) > (auto ? 9 : phoneFit ? 22 : 16) || Math.abs(g._pitch) > (auto || phoneFit ? 32 : 23) ||
          Math.abs(g._roll) > (auto ? 9 : phoneFit ? 21 : 15)) return phoneFit?'pose':'off-angle';
      if (Math.max(raw[MP_INDEX.eyeLookInLeft], raw[MP_INDEX.eyeLookInRight], raw[MP_INDEX.eyeLookOutLeft],
            raw[MP_INDEX.eyeLookOutRight], raw[MP_INDEX.eyeLookUpLeft], raw[MP_INDEX.eyeLookUpRight],
            raw[MP_INDEX.eyeLookDownLeft], raw[MP_INDEX.eyeLookDownRight]) > (auto ? .58 : phoneFit ? .91 : .76)) return phoneFit?'gaze':'off-angle';
      if (Math.max(raw[MP_INDEX.browInnerUp], raw[MP_INDEX.browOuterUpLeft], raw[MP_INDEX.browOuterUpRight],
          raw[MP_INDEX.browDownLeft], raw[MP_INDEX.browDownRight], raw[MP_INDEX.mouthFrownLeft],
          raw[MP_INDEX.mouthFrownRight], raw[MP_INDEX.mouthPressLeft], raw[MP_INDEX.mouthPressRight]) > (auto ? .37 : .55)) return 'expression';
      return null;
    }
    function quiet(g, t, W, H, auto) {
      const pose = [g._yaw, g._pitch, g._roll, g._cx, g._cy, g._hw];
      // Also compare with a short reference, so a slow sweep cannot pass on
      // the strength of consecutive tiny per-frame changes.
      if (!steady || steady.w !== W || steady.h !== H || t - steady.at > MAX_GAP_MS ||
          !closePose(pose, steady.ref, 2.6, .044, .047) ||
          !closePose(pose, steady.prev, 1.65 + .01 * (t - steady.at), .026 + .00014 * (t - steady.at), .04)) {
        steady = { w: W, h: H, ref: pose, prev: pose, at: t, since: t, relaxed: null };
      }
      steady.at = t; steady.prev = pose;
      const reason = restReason(g, auto);
      if (reason) {
        // Tolerate an ordinary blink inside the hold. A word or sustained
        // expression needs a fresh stretch of quiet before counting again.
        if (reason !== 'eyes-closed') steady.relaxed = null;
        return reason;
      }
      if (steady.relaxed === null) steady.relaxed = t;
      if (t - steady.relaxed < SETTLE_MS || t - steady.since < SETTLE_MS) return 'moving';
      if (t - steady.since > 350) { steady.ref = pose; steady.since = t - SETTLE_MS; }
      return null;
    }
    // A phone that stands low or high sees a calm host at a steep angle. That
    // angle counts as rest only once the host has held it for a while, so a
    // glance at the desk does not. During startup a longer hold somewhere else
    // also replaces the first guess.
    function held(pose, t) {
      const h = hold, near = h && t - h.at <= MAX_GAP_MS && Math.abs(pose[0] - h.ref[0]) <= 4 &&
        Math.abs(pose[1] - h.ref[1]) <= 4 && Math.abs(pose[2] - h.ref[2]) <= 4;
      if (!near) hold = { ref: pose.slice(0, 3), since: t, at: t };
      hold.at = t;
      return t - hold.since >= HOLD_MS;
    }
    function learn(g, t, dt, W, H) {
      if (learnedS >= STARTUP_S) return;
      const long = held([g._yaw, g._pitch, g._roll], t);
      if (quiet(g, t, W, H, true)) return;
      if (!head.n && Math.abs(g._pitch) > 15 && !long) return;
      if (head.n && !closePose([g._yaw, g._pitch, g._roll, g._cx, g._cy, g._hw],
        [head.yaw, head.pitch, head.roll, head.cx * W, head.cy * H, head.hw * W], 4, .078, .077)) {
        const turned = Math.max(Math.abs(g._yaw - head.yaw), Math.abs(g._pitch - head.pitch), Math.abs(g._roll - head.roll)) > 4;
        if (!long || !turned) return;
        Object.assign(head, freshHead()); learnedS = sinceStats = 0;
        for (const set of [stats, bsStats]) for (const k in set) { set[k].forget(); set[k].rest = set[k].anchor.rest; }
      }
      const w = Math.min(dt, MAX_GAP_MS / 1000), initial = learnedS < 1.5;
      const ap = !head.n ? 1 : 1 - Math.exp(-w / (initial ? .48 : 40));
      const ar = !head.n ? 1 : 1 - Math.exp(-w / (initial ? .48 : 90));
      head.yaw += (g._yaw - head.yaw) * ar; head.pitch += (g._pitch - head.pitch) * ar; head.roll += (g._roll - head.roll) * ar;
      if (!head.n) { head.cx = g._cx / W; head.cy = g._cy / H; head.hw = g._hw / W; }
      else { head.cx += (g._cx / W - head.cx) * ap; head.cy += (g._cy / H - head.cy) * ap; head.hw += (g._hw / W - head.hw) * ap; }
      head.n++; learnedS += w;
      for (const k in stats) stats[k].add(g[k], w);
      for (let i = 1; i < 52; i++) bsStats[MP_NAMES[i]].add(raw[i], w);
      sinceStats += w;
      if (sinceStats >= .5) {
        const f = Math.exp(-sinceStats / MEMORY_S), ease = 1 - Math.exp(-sinceStats / (learnedS < 4 ? .72 : 3));
        for (const k in stats) { stats[k].decay(f); stats[k].refresh(ease); }
        for (const n in bsStats) { bsStats[n].decay(f); bsStats[n].refresh(ease); }
        sinceStats = 0;
      }
    }
    // Simple phone data has no landmarks, so only the head's rest angle is
    // learned from it. Everything else keeps the generic neutral.
    function learnAngle(yaw, pitch, roll, t) {
      if (captured || head.n || learnedS >= STARTUP_S || Math.abs(yaw) > 9 || Math.abs(roll) > 9 || Math.abs(pitch) > 32) { hold = null; return; }
      const dt = hold ? Math.min(MAX_GAP_MS, Math.max(0, t - hold.at)) / 1000 : 0;
      if (!held([yaw, pitch, roll], t)) return;
      if (Math.max(Math.abs(yaw - head.yaw), Math.abs(pitch - head.pitch), Math.abs(roll - head.roll)) > 4) {
        head.yaw = yaw; head.pitch = pitch; head.roll = roll; learnedS = 0;
      } else learnedS += dt;
    }
    function missing(t) {
      steady = null;
      if (lastT !== null && t - lastT > MAX_GAP_MS) { resetFilters(); lastT = null; }
      if (capture && t >= capture.notBefore) captureFrame(null, t, 1, 1);
      return null;
    }
    // A v1 neutral stores the forward direction and the *projected* right-axis
    // angle. Recover that orthogonal frame before measuring the current turn.
    // Subtracting three camera angles makes a level turn lean on a tilted phone.
    function relativeRotation(mat) {
      const yaw = head.yaw / DEG, pitch = head.pitch / DEG, roll = head.roll / DEG;
      const fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
      // Right projects along (cos roll, -sin roll) and is perpendicular to forward.
      const x = Math.cos(roll) * fz, y = -Math.sin(roll) * fz, z = -Math.cos(roll) * fx + Math.sin(roll) * fy;
      const n = Math.hypot(x, y, z), rx = x / n, ry = y / n, rz = z / n;
      const ux = fy * rz - fz * ry, uy = fz * rx - fx * rz, uz = fx * ry - fy * rx;
      const nx = Math.hypot(mat[0], mat[1], mat[2]), nz = Math.hypot(mat[8], mat[9], mat[10]);
      const dot = (a, b, c, i) => a * mat[i] + b * mat[i+1] + c * mat[i+2];
      if (!(nx >= .1 && nz >= .1 && Math.abs(dot(mat[0], mat[1], mat[2], 8)) <= .1 * nx * nz)) return null;
      return [
        Math.atan2(dot(rx, ry, rz, 8), dot(fx, fy, fz, 8)) * DEG,
        Math.asin(clamp(dot(ux, uy, uz, 8) / nz, -1, 1)) * DEG,
        -Math.atan2(dot(ux, uy, uz, 0), dot(rx, ry, rz, 0)) * DEG
      ];
    }
    let relativeFrame = false;
    function filteredRotation(mat, t, phoneHost, yaw, pitch, roll) {
      const relative = phoneHost === true && captured && (head.yaw || head.pitch || head.roll)
        ? relativeRotation(mat) : null;
      if (!!relative !== relativeFrame) {
        // The same camera can switch to a mask and back between samples.
        for (const k of ['yaw', 'pitch', 'roll']) filt[k]?.reset();
        relativeFrame = !!relative;
      }
      const sx = mirror ? -1 : 1;
      const [y, p, r] = relative || [yaw - head.yaw, pitch - head.pitch, roll - head.roll];
      return [r2(fil('yaw', 'rot').filter(sx * y, t)), r2(fil('pitch', 'rot').filter(p, t)), r2(fil('roll', 'rot').filter(sx * r, t))];
    }
    // The Android tracker can deliberately send blendshapes and a head
    // matrix without landmarks. Only opt-in masks and actors use it. Do not
    // train the rest pose, synthesize landmarks or advance a calibration.
    function scoreFrame(res, t, phoneHost) {
      const items = res?.faceBlendshapes?.[0]?.categories;
      const mat = res?.facialTransformationMatrixes?.[0]?.data;
      if (items?.length !== 52 || res.faceLandmarks?.length) return missing(t);
      // Android's binary wire always uses the MediaPipe name order.
      // Reject a malformed or incomplete frame before touching the filters.
      for (let i = 0; i < items.length; i++) {
        const c = items[i];
        if (c?.categoryName !== MP_NAMES[i] || !Number.isFinite(c.score) || c.score < 0 || c.score > 1)
          return missing(t);
      }
      if (mat && (mat.length !== 16 || !mat.every(Number.isFinite) ||
          Math.hypot(mat[8], mat[9], mat[10]) < .1 || Math.hypot(mat[0], mat[1], mat[2]) < .1)) return missing(t);
      if (lastT !== null && t - lastT > MAX_GAP_MS) resetFilters();
      lastT = t; steady = null;
      const bs = {};
      for (let i = 1; i < items.length; i++) {
        const n = MP_NAMES[i], st = bsStats[n], x = items[i].score;
        // The generic rest value plus the usual dead band would remove
        // quiet vowels in the absence of a measured lip gap.
        const v = n === 'jawOpen' || n === 'mouthClose'
          ? (x - (captured ? st.rest : .013)) / .50 : st.norm(x, BS_DEAD);
        const lid = n === 'eyeBlinkLeft' || n === 'eyeBlinkRight';
        bs[mirror ? n : swapName(n)] = r3(clamp01(fil('score.' + n, lid ? 'lid' : 'channel').filter(clamp01(v), t)));
      }
      bs.tongueOut = 0;
      let rot = [0, 0, 0];
      if (mat) {
        const z = Math.hypot(mat[8], mat[9], mat[10]);
        const yaw = Math.atan2(mat[8], mat[10]) * DEG, pitch = Math.asin(clamp(mat[9] / z, -1, 1)) * DEG;
        const roll = -Math.atan2(mat[1], mat[0]) * DEG;
        learnAngle(yaw, pitch, roll, t);
        rot = filteredRotation(mat, t, phoneHost, yaw, pitch, roll);
      }
      const gx = .5 * (bs.eyeLookInLeft + bs.eyeLookOutRight - bs.eyeLookOutLeft - bs.eyeLookInRight);
      const gy = .5 * (bs.eyeLookUpLeft + bs.eyeLookUpRight - bs.eyeLookDownLeft - bs.eyeLookDownRight);
      return { scoreOnly: true, hasRotation: !!mat, rot, pos: [0, 0, 1], bs, gaze: [r3(gx), r3(gy)],
        blink: [bs.eyeBlinkLeft, bs.eyeBlinkRight], lm: {} };
    }
    function process(faceResult, tMs, size) {
      captureMark = null;
      const t = Number(tMs);
      if (!Number.isFinite(t) || (lastInput !== null && t <= lastInput)) return null;
      lastInput = t;
      if (capture && capture.t0 === null) capture.t0 = t;
      if (size?.scoreOnly === true && !capture) return scoreFrame(faceResult, t, size.phoneHost);
      const inp = readInput(faceResult);
      const W = size?.width ?? 1, H = size?.height ?? 1;
      if (!inp || !Number.isFinite(W) || !Number.isFinite(H) || W <= 0 || H <= 0 ||
          inp.lm.length < (inp.flat ? 1434 : 478) || inp.bs.length !== 52 || inp.mat.length < 16 ||
          Math.hypot(inp.mat[8], inp.mat[9], inp.mat[10]) < .1) return missing(t);
      measure(inp, W, H);
      const g = geo;
      if (!(g._hw > W * .025 && g._hw < W * 1.9) || !Number.isFinite(g._cx) || !Number.isFinite(g._cy) ||
          !Number.isFinite(g._yaw) || !Number.isFinite(g._pitch) || !Number.isFinite(g._roll)) return missing(t);
      for (const k in stats) if (!Number.isFinite(g[k])) return missing(t);
      // A missing mouth / lid score is not evidence for a calm face.
      if (inp.names && (!bsIndex || bsIndex.length !== inp.bs.length ||
          inp.bs.some((c, i) => MP_INDEX[c.categoryName] !== bsIndex[i]))) {
        bsIndex = inp.bs.map(c => MP_INDEX[c.categoryName]);
        if (bsIndex.some(i => !Number.isInteger(i)) || new Set(bsIndex).size !== 52) {
          bsIndex = null; return missing(t);
        }
      }
      for (let i = 0; i < 52; i++) {
        const v = inp.names ? inp.bs[i].score : inp.bs[i];
        if (!Number.isFinite(v) || v < 0 || v > 1) return missing(t);
        raw[inp.names ? bsIndex[i] : i] = v;
      }
      if (lastT !== null && t - lastT > MAX_GAP_MS) { resetFilters(); lastT = null; }
      const dt = lastT === null ? 1 / 30 : clamp((t - lastT) / 1000, .001, .5);
      lastT = t; frames++;
      if (capture) {
        // Frames already in flight at a redo can still animate the host.
        // Only exposures made after the request are eligible for the hold.
        if (t >= capture.notBefore) captureFrame(g, t, W, H);
        if (captureMark && !capture) measure(inp, W, H); // recompute this frame against the new head
      } else if (!captured) learn(g, t, dt, W, H);

      // --- sides: s = which person side is the picture's left / right, sx = sign of picture-right
      const pl = mirror ? 'l' : 'r', pr = mirror ? 'r' : 'l', sx = mirror ? -1 : 1;
      const S = (person) => (person === 'r' ? 'R' : 'L');               // suffix of the geo keys / MediaPipe names
      const out = { rot: null, pos: null, bs: {}, gaze: null, blink: null, lm: {} };

      // --- eyelids: fast closure (as v1's EyeLid: sustained look-down and squint taken out, lid gap as the "really shut" proof)
      const closure = {}, held = {};
      for (const p of ['r', 'l']) {
        const sfx = p === 'r' ? 'Right' : 'Left', gk = p === 'r' ? 'gapR' : 'gapL';
        const bl = Math.max(0, raw[MP_INDEX['eyeBlink' + sfx]] - Math.max(0, bsStats['eyeBlink' + sfx].rest - 0.12));
        const sustained = 0.5 * lid[p].dn.push(raw[MP_INDEX['eyeLookDown' + sfx]], t) + 0.2 * lid[p].sq.push(raw[MP_INDEX['eyeSquint' + sfx]], t);
        const ratio = g[gk] / Math.max(1e-4, stats[gk].rest);
        closure[p] = Math.max(remap01(bl - sustained, 0.16, 0.36), remap01(1 - ratio, 0.68, 0.8));
        // a HELD closure (eyes squeezed shut for a second) stays shut for as long as the lid gap itself is still closed:
        // the look-down / squint scores that climb during it are part of the squeeze, not a reason to reopen half way
        if (shut[p] && ratio < 0.45) closure[p] = 1;
        // the eyelid opening held over a blink's length: a blink does not pull it down, a wide eye shows at once
        held[p] = lid[p].open.push(ratio, t);
      }
      // a wink must not half-close the other eye: when one eye is clearly shut and the other's own lid gap is open, release it
      // (in his real blinks both lid gaps fall under half within a frame; in a wink the open eye's gap stays near 1)
      const ratioOf = (p) => geo[p === 'r' ? 'gapR' : 'gapL'] / Math.max(1e-4, stats[p === 'r' ? 'gapR' : 'gapL'].rest);
      // Physical clearance from this exposure. Unlike the held open-eye
      // range it drops immediately on a real blink or an asymmetric wink.
      const lesser=Math.min(ratioOf('r'),ratioOf('l')),greater=Math.max(ratioOf('r'),ratioOf('l'));
      lidSpace=r3(clamp01((lesser-.238)/.178)*clamp01((lesser/Math.max(.01,greater)-.46)/.26));
      const before = { r: closure.r, l: closure.l };
      for (const [a, b] of [['r', 'l'], ['l', 'r']]) {
        const gb = ratioOf(b);
        if (before[a] > 0.8 && ratioOf(a) < 0.5 && gb > 0.7) closure[b] = before[b] * remap01(1 - gb, 0, 0.3);
      }
      // both lids CLOSE together as well: one eye reads shut and the other's own lid gap is already well on its way
      // down (under 60 % of his normal; in a wink the open eye stays near 100 %)
      for (const [a, b] of [['r', 'l'], ['l', 'r']]) if (closure[a] > 0.8 && closure[b] < closure[a] && ratioOf(b) < 0.6) closure[b] = closure[a];
      shut.r = closure.r > 0.8; shut.l = closure.l > 0.8;
      // both lids OPEN together after a blink: for a fifth of a second after both were shut the slower eye follows the
      // faster one (one eye's score lags by 1-3 frames and showed as a wink flash). A real wink is never "both shut".
      if (closure.r > 0.6 && closure.l > 0.6) bothShutT = t;
      else if (t - bothShutT < 200) closure.r = closure.l = Math.min(closure.r, closure.l);
      out.blink = [r3(closure[pl]), r3(closure[pr])];

      // --- landmark channels
      const N = (k, dead) => stats[k].norm(g[k], dead);
      const lmv = {
        browL: N('browH' + pl, 0.12), browR: N('browH' + pr, 0.12),
        browTiltL: N('browT' + pl, 0.15), browTiltR: N('browT' + pr, 0.15),
        browPinch: Math.max(0, -N('browGap', 0.1)),
        squintL: Math.max(0, N('low' + S(pl), 0.1)), squintR: Math.max(0, N('low' + S(pr), 0.1)),
        mouthOpen: Math.max(0, N('mouthO', 0.05)),
        mouthWide: N('mouthW', 0.06),
        cornerL: N('corn' + S(pl), 0.12), cornerR: N('corn' + S(pr), 0.12),
        lipPress: Math.max(0, -N('lipT', 0.12)),
        jaw: Math.max(0, N('jawD', 0.06)),
        mouthX: sx * N('mouthX', 0.1),
        upperLip: Math.max(0, -N('upLip', 0.12)),
      };
      for (const k in lmv) out.lm[k] = r3(clamp(fil('lm.' + k, 'channel').filter(lmv[k], t), -1.3, 1.3));
      // A rolled phone can leave the pose basis one update behind. The
      // camera-space aperture must agree before we override a live vowel.
      if (g._seal && (g._lipGap === null || g._lipGap <= .014)) out.lipSeal = true;
      if (g._lipGap !== null) out.lipGap = Math.round(g._lipGap * 10000) / 10000;
      // held eyelid opening: 0 shut .. 1 normal .. ~1.5 wide (above normal it is scaled by his "wide" range)
      for (const [k, p] of [['eyeOpenL', pl], ['eyeOpenR', pr]]) {
        const gk = p === 'r' ? 'gapR' : 'gapL', st = stats[gk];
        const v = held[p] <= 1 ? held[p] : 1 + 0.5 * clamp((held[p] - 1) * st.rest / Math.max(1e-4, st.up), 0, 1.2);
        out.lm[k] = r3(clamp(fil('lm.' + k, 'lid').filter(v, t), 0, 1.6));
      }

      // --- blendshapes: calibrated, sides swapped to the picture
      const bs = out.bs;
      for (let i = 1; i < 52; i++) {
        const n = MP_NAMES[i];
        if (DEAD.indexOf(n) >= 0) continue;
        const st = bsStats[n];
        const v = clamp01(Math.max(0, st.norm(raw[i], BS_DEAD)));
        bs[mirror ? n : swapName(n)] = r3(clamp01(fil('bs.' + n, 'channel').filter(v, t)));
      }
      // rebuilt from the landmarks (MediaPipe's own are dead), and the corrected lids
      bs.eyeBlinkLeft = out.blink[0]; bs.eyeBlinkRight = out.blink[1];
      bs.eyeWideLeft = r3(clamp01((out.lm.eyeOpenL - 1) / 0.5)); bs.eyeWideRight = r3(clamp01((out.lm.eyeOpenR - 1) / 0.5));
      bs.mouthFrownLeft = r3(clamp01(-out.lm.cornerL)); bs.mouthFrownRight = r3(clamp01(-out.lm.cornerR));
      bs.cheekSquintLeft = r3(clamp01(out.lm.squintL)); bs.cheekSquintRight = r3(clamp01(out.lm.squintR));
      bs.cheekPuff = 0; bs.jawForward = 0; bs.noseSneerLeft = r3(clamp01(out.lm.upperLip)); bs.noseSneerRight = bs.noseSneerLeft; bs.tongueOut = 0;

      // --- gaze from the iris: the more open eye counts more (a lowered lid hides the iris)
      const wr = clamp01(held.r), wl = clamp01(held.l), ws = wr + wl || 1;
      const gx = (N('irisXr', 0.06) * wr + N('irisXl', 0.06) * wl) / ws;
      const up = (bsStats.eyeLookUpLeft.norm(raw[MP_INDEX.eyeLookUpLeft], BS_DEAD) + bsStats.eyeLookUpRight.norm(raw[MP_INDEX.eyeLookUpRight], BS_DEAD)) / 2;
      const down = (bsStats.eyeLookDownLeft.norm(raw[MP_INDEX.eyeLookDownLeft], BS_DEAD) + bsStats.eyeLookDownRight.norm(raw[MP_INDEX.eyeLookDownRight], BS_DEAD)) / 2;
      const gy = 0.5 * N('irisY', 0.08) + 0.5 * (Math.max(0, up) - Math.max(0, down));
      out.gaze = [r3(clamp(fil('gx', 'gaze').filter(sx * gx, t), -1, 1)), r3(clamp(fil('gy', 'gaze').filter(gy, t), -1, 1))];

      // --- head
      out.rot = filteredRotation(inp.mat, t, size?.phoneHost, g._yaw, g._pitch, g._roll);
      const hwPx = head.n ? head.hw * W : g._hw;
      out.pos = head.n ? [r4(fil('px', 'pos').filter(sx * (g._cx - head.cx * W) / hwPx, t)), r4(fil('py', 'pos').filter(-(g._cy - head.cy * H) / hwPx, t)), r4(fil('ps', 'pos').filter(g._hw / hwPx, t))] : [0, 0, 1];
      return out;
    }

    // ---------------------------------------------------------------- guided capture
    function restartSet(c) {
      c.group++; c.good = c.n = 0; c.lastGood = c.contiguous = c.ref = null;
      for (const k in c.geo) c.geo[k].length = 0;
      for (const a of c.bs) a.length = 0;
      for (const a of c.head) a.length = 0;
    }
    /** Only an uninterrupted, accepted set may become a saved neutral.
     * A blink can pause the hold, but the time spent blinking never counts. */
    function captureFrame(g, t, W, H) {
      const c = capture, C = CAPTURE;
      if (t - c.t0 > c.timeoutMs || Date.now() - c.wall > c.timeoutMs + 1500) {
        endCapture('rejected', 'timeout'); return;
      }
      if (c.lastGood !== null && (t - c.lastGood > C.settleMs ||
          (g && (c.w !== W || c.h !== H)))) restartSet(c);
      const reason = g ? quiet(g, t, W, H, false) : 'no-face';
      if (reason) {
        c.why[reason] = (c.why[reason] || 0) + 1;
        c.contiguous = null;
      } else {
        const pose = [g._yaw, g._pitch, g._roll, g._cx, g._cy, g._hw];
        if (c.ref && !closePose(pose, c.ref, C.stillDeg, C.stillPos, .085)) restartSet(c);
        if (!c.ref) { c.ref = pose; c.w = W; c.h = H; }
        if (c.contiguous !== null) c.good += Math.min(MAX_GAP_MS, t - c.contiguous);
        c.lastGoodWall = Date.now();
        c.lastGood = c.contiguous = t;
        c.n++;
        captureMark = { at: t, group: c.group, n: c.n };
        // Store uncompensated geometry. A redo can move the head baseline,
        // so subtracting the old baseline here would imprint a false expression.
        const dp = clamp(g._pitch - head.pitch, -25, 25) / 10, dy = clamp(g._yaw - head.yaw, -25, 25) / 10;
        for (const k in stats) {
          const p = POSE[k];
          c.geo[k].push(g[k] + (p ? p[0] * dp + p[1] * dy : 0));
        }
        for (let i = 1; i < 52; i++) c.bs[i].push(raw[i]);
        const hv = [g._yaw, g._pitch, g._roll, g._cx / W, g._cy / H, g._hw / W];
        for (let i = 0; i < 6; i++) c.head[i].push(hv[i]);
      }
      capStatus.state = 'collecting'; capStatus.reason = reason; capStatus.progress = clamp01(c.good / c.holdMs);
      if (c.good >= c.holdMs && c.n >= C.minFrames) finishCapture();
      else if (t - c.t0 >= c.timeoutMs) endCapture('rejected', 'timeout');
    }
    function endCapture(state, reason) {
      const c = capture;
      capture = null;
      let why = null, most = 0;
      if (c && state === 'rejected') for (const k in c.why) if (c.why[k] > most) { most = c.why[k]; why = k; }
      capStatus.state = state; capStatus.reason = reason; capStatus.why = why; capStatus.seq++;
      if (state === 'done') capStatus.progress = 1;
      else captureMark = null;
      steady = null;
    }
    /** The median of the accepted frames becomes his neutral, and the head's rest pose and place. */
    function finishCapture() {
      const c = capture, h = c.head.map(median);
      for (const k in stats) {
        const p = POSE[k];
        if (p) for (let i = 0; i < c.n; i++) {
          const dp = clamp(c.head[1][i] - h[1], -25, 25) / 10, dy = clamp(c.head[0][i] - h[0], -25, 25) / 10;
          c.geo[k][i] -= p[0] * dp + p[1] * dy;
        }
        stats[k].setAnchor(median(c.geo[k]), null, null, 'captured');
      }
      for (let i = 1; i < 52; i++) bsStats[MP_NAMES[i]].setAnchor(median(c.bs[i]), null, null, 'captured');
      head.yaw = h[0]; head.pitch = h[1]; head.roll = h[2]; head.cx = h[3]; head.cy = h[4]; head.hw = h[5]; head.n = c.n;
      captured = true; capturedAtMs = Date.now();
      resetFilters();
      endCapture('done', null);
    }

    const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, r4 = (v) => Math.round(v * 10000) / 10000;

    return {
      process,
      lidClearance:()=>lidSpace,
      setMirror(on) {
        const next = !!on;
        if (next === mirror) return;
        mirror = next;
        // Only these filters ingest screen-space signs or side assignments.
        // A reflected goal looks like a very fast turn to a velocity filter.
        // Preserve the camera-space neutral, per-eye windows, confidence and
        // physical blendshape filters (those switch sides AFTER filtering).
        for (const k of ['yaw', 'roll', 'gx', 'px', 'lm.mouthX',
          'lm.browL', 'lm.browR', 'lm.browTiltL', 'lm.browTiltR',
          'lm.squintL', 'lm.squintR', 'lm.cornerL', 'lm.cornerR',
          'lm.eyeOpenL', 'lm.eyeOpenR']) filt[k]?.reset();
      },
      /**
       * Starts a GUIDED capture of "his neutral face, looking straight, sitting where he sits" (calling it again restarts
       * it). Only frames that pass the checks count (a face is there, mouth closed, no smile, eyes open, head roughly
       * still); when `holdMs` of them are in, their MEDIAN becomes the neutral and captureStatus() says 'done'. Without
       * enough good frames inside `timeoutMs` it ends 'rejected' and NOTHING in the calibration changes.
       * (A bare number is taken as holdMs, as the first version of this call took one.)
       */
      captureNeutral(opts) {
        const o = typeof opts === 'number' ? { holdMs: opts } : (opts || {});
        const holdMs = Number(o.holdMs) > 0 ? Number(o.holdMs) : CAPTURE.holdMs, timeoutMs = Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : CAPTURE.timeoutMs;
        const geoS = {}; for (const k in stats) geoS[k] = [];
        const notBefore = Number.isFinite(o.notBefore) ? o.notBefore : -Infinity;
        steady = captureMark = null;
        capture = { holdMs, timeoutMs: Math.max(timeoutMs, holdMs), notBefore, phoneFit:o.phoneFit===true,
          t0: Number.isFinite(notBefore) ? notBefore : null, wall: Date.now(), good: 0, n: 0, group: 0,
          lastGood:null, lastGoodWall:null, contiguous:null, ref:null, why:{}, geo:geoS,
          bs: Array.from({ length: 52 }, () => []), head: Array.from({ length: 6 }, () => []) };
        capStatus.state = 'collecting'; capStatus.progress = 0; capStatus.reason = null; capStatus.why = null;
      },
      /**
       * { state: 'idle' | 'collecting' | 'done' | 'rejected', progress: 0..1 (share of holdMs of GOOD frames so far),
       *   reason: why the last frame was not accepted (collecting): 'no-face' | 'mouth-open' | 'smiling' | 'eyes-closed' |
       *           'moving' | 'off-angle' | 'expression' | null, or why it ended (rejected): 'timeout',
       *   seq: goes up by one every time a capture ends, why: (rejected only) the check that failed most often }
       */
      acceptedFrame() { return captureMark; },
      cancelCapture() {
        steady = captureMark = null;
        if (capture) { capture = null; capStatus.state = 'idle'; capStatus.progress = 0; capStatus.reason = null; capStatus.why = null; capStatus.seq++; }
      },
      captureStatus() {
        // Keep the progress display honest even when a disconnected device
        // stops delivering entirely. The next frame starts a fresh set.
        if (capture && capture.lastGood !== null && Date.now() - capture.lastGoodWall > CAPTURE.settleMs) {
          restartSet(capture); captureMark = steady = null;
          capStatus.progress = 0; capStatus.reason ||= 'no-face';
        }
        // No frames at all are arriving (process is not being called): the capture still ends.
        if (capture && Date.now() - capture.wall > capture.timeoutMs + 1500) { capture.why['no-face'] = (capture.why['no-face'] || 0) + 1e6; endCapture('rejected', 'timeout'); }
        return { state: capStatus.state, progress: r3(capStatus.progress), reason: capStatus.reason, seq: capStatus.seq, why: capStatus.why };
      },
      /** captured: a guided capture is in use (made now or loaded); capturedAtMs: when (clock time) or null; samples: frames seen this session. */
      calibrationInfo() { return { captured, capturedAtMs: captured ? capturedAtMs : null, adaptive: !captured && learnedS < STARTUP_S, samples: frames }; },
      get capturing() { return !!capture; },
      /** A plain object (JSON-safe) with everything learned: neutral and range per channel ([rest, up, dn, captured 0 / 1]). */
      getCalibration() {
        const pack = (set) => { const o = {}; for (const k in set) o[k] = [r4(set[k].rest), r4(set[k].up), r4(set[k].dn), set[k].captured ? 1 : 0]; return o; };
        return { v: 1, frames, captured, capturedAtMs: captured ? capturedAtMs : null, geo: pack(stats), bs: pack(bsStats),
          head: { yaw: r2(head.yaw), pitch: r2(head.pitch), roll: r2(head.roll), cx: head.cx, cy: head.cy, hw: head.hw } };
      },
      /** A saved, guided rest belongs to its camera. The worker routes it
       * before calling this method. An unlabelled legacy seed supplies only
       * channel priors, never its old camera framing. */
      setCalibration(obj) {
        if (!obj || obj.v !== 1 || !obj.geo || !obj.bs) return false;
        const complete = (set, src) => Object.keys(set).every(k => {
          const v = src[k];
          return Array.isArray(v) && v.length >= 3 && Number.isFinite(v[0]) &&
            Number.isFinite(v[1]) && Number.isFinite(v[2]) && v[1] > 0 && v[2] > 0;
        });
        const h = obj.head, was = obj.captured === true && !!h && complete(stats, obj.geo) && complete(bsStats, obj.bs) &&
          [h.yaw, h.pitch, h.roll, h.cx, h.cy, h.hw].every(Number.isFinite) &&
          Math.abs(h.yaw) <= 25 && Math.abs(h.pitch) <= 35 && Math.abs(h.roll) <= 25 &&
          h.cx >= 0 && h.cx <= 1 && h.cy >= 0 && h.cy <= 1 && h.hw > .025 && h.hw < 1.9;
        const unpack = (set, src) => {
          for (const k in set) {
            const v = src[k];
            if (!Array.isArray(v) || v.length < 3 || !Number.isFinite(v[0]) || !Number.isFinite(v[1]) || !Number.isFinite(v[2])) continue;
            set[k].setAnchor(v[0], Math.max(1e-3, v[1]), Math.max(1e-3, v[2]), was ? 'captured' : 'loaded');
          }
        };
        unpack(stats, obj.geo); unpack(bsStats, obj.bs);
        captured = was; capturedAtMs = was && Number.isFinite(obj.capturedAtMs) ? obj.capturedAtMs : null;
        Object.assign(head, was ? { yaw:h.yaw, pitch:h.pitch, roll:h.roll, cx:h.cx, cy:h.cy, hw:h.hw, n:1 } : freshHead());
        this.reset();
        return true;
      },
      /** Clear transient state after a cut. A parked, deliberately captured
       * profile keeps its frame of reference when the same camera returns. */
      reset() {
        this.cancelCapture();
        resetFilters(); hold = null; lastT = lastInput = bsIndex = null; sinceStats = learnedS = 0;
        if (!captured) Object.assign(head, freshHead());
      },
      /** For tools: the last frame's raw measurements (head frame, IOD units), raw blendshapes, the neutral in use. */
      debug() { return { geo: Object.assign({}, geo), raw: Array.from(raw), rest: Object.fromEntries(Object.keys(stats).map((k) => [k, stats[k].rest])), head: Object.assign({}, head) }; },
    };
  }

  return { create, resultFromRaw, OneEuro, MP_NAMES, BS_NAMES, LM_CHANNELS, FILTER, DEAD, POSE, CAPTURE, TRUST, REST_Q, version: 3 };
});
