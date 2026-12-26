// DEC 9 FACE, FIDELITY: all 52 blendshapes + the 478-point mesh, at the source's full rate, calibrated to HIS face.
// Pure UMD, no DOM, no clock of its own, no camera: it is handed numbers. Needs js/face/one-euro.js (VTOneEuro).
//
//   const ff = VTFaceFidelity.create();
//   const out = ff.feed('phone', tSec, { scores, mat, mesh, w, h });   // scores: 52 numbers in MediaPipe order (0 = _neutral), 0..1
//   const out = ff.feed('webcam', tSec, VTFaceFidelity.fromResult(faceLandmarkerResult, w, h));   // the fallback source
//   const frame = VTFaceFidelity.decodeFace(bytes, offset);   // the phone's FACE payload (rv-phone-tracker docs/PROTOCOL.md) -> { scores, mat, mesh, w, h, seq, captureNs, found }
//
// THE SOURCE: the phone wins whenever it has spoken in the last 0.5 s; the webcam is used only while the phone is
// quiet (its frames are otherwise dropped: feed() gives null). Each source has its own filter tuning (60 fps clean
// phone scores take a faster filter than a 30 fps webcam).
//
// What comes out (null: this source is not the one in use, or no face):
//   out.bs      Float32Array(52), ARKit order (VTFaceFidelity.NAMES), 0..1: CALIBRATED (his rest face reads 0, his own
//               strongest version reads 1) and FILTERED (One-Euro per channel: steady at rest, near-zero lag on a twitch)
//   out.raw     Float32Array(52), the same channels before calibration and filtering (cheekPuff / noseSneer / tongueOut
//               already fused with what the mesh shows)
//   out.head    { yaw, pitch, roll } degrees, filtered (+yaw toward picture right, +pitch up)
//   out.mesh    the mesh as it came (never filtered here, never stored): the wrap uses every point at full rate
//   out.source  'phone' | 'webcam';  out.t;  out.hz (measured rate of the source in use)
//
// CALIBRATION (the board's "rest face" button):
//   ff.captureRest({ holdMs: 1500 })   start; keep feeding; ff.captureStatus() -> { state: 'idle'|'rest'|'range'|'done', k }
//   ff.captureRange({ holdMs: 6000 })  optional second step: "pull your biggest faces": his own per-channel ceiling
//   ff.getCalibration() / ff.setCalibration(obj)    a small JSON (numbers only, no picture, no landmarks) for the board to keep
//   ff.setGain('browInnerUp', 1.4); ff.setSensitivity(1.2)    per channel, and all at once
// Per channel: v = knee(raw - rest, noise) / (peak - rest) * gain. The knee is SOFT (d^3 / (d^2 + (1.5 sigma)^2)): what
// is no bigger than the resting noise fades out, anything about 3 sigma up passes whole. No dead zone eats a twitch.
(function (root, factory) {
  const OE = (typeof module === 'object' && module && module.exports) ? require('./one-euro.js') : root.VTOneEuro;
  const api = factory(OE);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceFidelity = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (OneEuro) {
  'use strict';
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const DEG = 180 / Math.PI;
  const MP_NAMES = ['_neutral', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff',
    'cheekSquintLeft', 'cheekSquintRight', 'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft',
    'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight',
    'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight',
    'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft',
    'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
    'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight',
    'noseSneerLeft', 'noseSneerRight'];
  const NAMES = MP_NAMES.slice(1).concat(['tongueOut']);            // the 52 ARKit names, the order of out.bs
  const N = NAMES.length;
  const IDX = Object.fromEntries(NAMES.map((n, i) => [n, i]));

  // ---------------------------------------------------------------- per-channel filter tuning (the phone, 60 fps)
  // [minCutoff Hz, beta, dCutoff Hz]. Chosen with tools/face-morphs/measure.mjs (rest jitter, step lag, 1-frame twitch).
  const GROUPS = {
    blink: [7.0, 6.0, 12], look: [2.2, 2.5, 10], lid: [1.8, 4.0, 10], brow: [1.5, 4.0, 10],
    jaw: [2.4, 4.0, 10], mouth: [1.9, 4.0, 10], small: [1.1, 5.0, 10],
  };
  const groupOf = (n) => (/^eyeBlink/.test(n) ? 'blink' : /^eyeLook/.test(n) ? 'look' : /^eye/.test(n) ? 'lid' : /^brow/.test(n) ? 'brow'
    : /^jaw/.test(n) ? 'jaw' : /^(cheek|nose|tongue)/.test(n) || /Dimple|Shrug|Roll/.test(n) ? 'small' : 'mouth');
  const SOURCE = { phone: { cut: 1, beta: 1 }, webcam: { cut: 0.6, beta: 0.55 } };   // a 30 fps noisier source: slower at rest, opens later
  // Where a score usually tops out when he has not done the range capture (MediaPipe rarely reaches 1 on these).
  const DEFAULT_PEAK = { browDownLeft: 0.6, browDownRight: 0.6, browInnerUp: 0.8, browOuterUpLeft: 0.75, browOuterUpRight: 0.75, cheekPuff: 0.6,
    cheekSquintLeft: 0.5, cheekSquintRight: 0.5, eyeSquintLeft: 0.75, eyeSquintRight: 0.75, eyeWideLeft: 0.6, eyeWideRight: 0.6, jawForward: 0.5,
    jawLeft: 0.5, jawRight: 0.5, jawOpen: 0.8, mouthClose: 0.5, mouthDimpleLeft: 0.5, mouthDimpleRight: 0.5, mouthFrownLeft: 0.5, mouthFrownRight: 0.5,
    mouthLeft: 0.6, mouthRight: 0.6, mouthRollLower: 0.6, mouthRollUpper: 0.5, mouthShrugLower: 0.6, mouthShrugUpper: 0.6, mouthStretchLeft: 0.6,
    mouthStretchRight: 0.6, mouthUpperUpLeft: 0.6, mouthUpperUpRight: 0.6, noseSneerLeft: 0.5, noseSneerRight: 0.5, tongueOut: 0.7 };
  const peakDefault = (i) => DEFAULT_PEAK[NAMES[i]] || 0.85;
  const MIN_SPAN = 0.12;                                             // a channel's rest -> peak span is never taken smaller than this

  // ---------------------------------------------------------------- the mesh: three things the scores miss
  // MediaPipe's cheekPuff score is dead on him (0.00 on every clip, V8 notes), noseSneer is weak, and there is no tongue
  // score at all. So they are ALSO measured on the 478 points, as 3D distances (a turned head does not change a
  // distance), in units of the distance between the outer eye corners, against his own rest face:
  //   puff    the cheeks' width (points 205 <-> 425) and how far they stand out in front of the mouth corners
  //   sneerR  the person's-right nostril wing (129) rising toward the inner eye corner (133); sneerL: 358 -> 362
  //   tongue  NOT measurable from the face mesh (the model has no tongue). tongueOut is a GUESS from the mouth's shape:
  //           jaw part open, lower lip pulled down, no funnel, no pucker. Unproven on him: check on Friday; a source that
  //           does have a tongue score can hand it in as frame.tongueOut and it is used as it is.
  const P = { eyeR: 33, eyeL: 263, inR: 133, inL: 362, alaR: 129, alaL: 358, cheekR: 205, cheekL: 425, mouthR: 61, mouthL: 291, chin: 152, brow: 9 };
  function meshMetrics(mesh, w, h) {
    if (!mesh) return null;
    const k = mesh instanceof Int16Array ? 1 / 16384 : 1, W = w || 1, H = h || 1;
    let get;
    if (mesh.length >= 478 * 3 && typeof mesh[0] === 'number') get = (i) => [mesh[i * 3] * k * W, mesh[i * 3 + 1] * k * H, mesh[i * 3 + 2] * k * W];
    else if (mesh.length >= 478 && mesh[0] && typeof mesh[0].x === 'number') get = (i) => [mesh[i].x * W, mesh[i].y * H, (mesh[i].z || 0) * W];
    else return null;
    const d = (a, b) => { const p = get(a), q = get(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
    const unit = d(P.eyeR, P.eyeL);
    if (!(unit > 1e-6)) return null;
    return { puff: (d(P.cheekR, P.cheekL) + 0.5 * (d(P.cheekR, P.chin) + d(P.cheekL, P.chin))) / unit, sneerR: d(P.alaR, P.inR) / unit, sneerL: d(P.alaL, P.inL) / unit };
  }
  const MESH_GAIN = { puff: 9, sneer: 14 };                           // metric change (in eye-corner units) -> a 0..1 score

  function headAngles(m) {
    if (!m || m.length < 16) return null;
    const yaw = Math.atan2(m[8], m[10]) * DEG, pitch = Math.asin(Math.max(-1, Math.min(1, m[9]))) * DEG, roll = Math.atan2(m[1], m[5]) * DEG;
    return { yaw, pitch, roll };
  }

  /** the phone's FACE payload -> a frame for feed(). `off` = where the payload starts (9 after LIVE Link's relay head). */
  function decodeFace(bytes, off) {
    const o = off || 0, dv = new DataView(bytes.buffer, bytes.byteOffset + o, bytes.byteLength - o);
    if (dv.byteLength < 22) return null;
    const flags = dv.getUint8(16);
    const f = { seq: dv.getUint32(0, true), captureNs: Number(dv.getBigInt64(4, true)), w: dv.getUint16(12, true), h: dv.getUint16(14, true), found: !!(flags & 1),
      inferMs: dv.getUint16(18, true) / 10, latencyMs: dv.getUint16(20, true) / 10, scores: null, mat: null, mesh: null };
    let p = 22;
    if (flags & 8) { if (dv.byteLength < p + 104) return null; const s = new Float32Array(52); for (let i = 0; i < 52; i++) s[i] = dv.getUint16(p + i * 2, true) / 65535; f.scores = s; p += 104; }
    if (flags & 2) { if (dv.byteLength < p + 64) return null; const m = new Float32Array(16); for (let i = 0; i < 16; i++) m[i] = dv.getFloat32(p + i * 4, true); f.mat = m; p += 64; }
    if (flags & 4) { if (dv.byteLength < p + 2868) return null; const q = new Int16Array(1434); for (let i = 0; i < 1434; i++) q[i] = dv.getInt16(p + i * 2, true); f.mesh = q; }
    return f;
  }
  /** MediaPipe's own FaceLandmarker result (the PC webcam tracker) -> a frame for feed() */
  function fromResult(res, w, h) {
    const c = res && res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories;
    if (!c || !c.length) return { found: false };
    const s = new Float32Array(52); for (let i = 0; i < c.length && i < 52; i++) s[c[i].index == null ? i : c[i].index] = c[i].score;
    const m = res.facialTransformationMatrixes && res.facialTransformationMatrixes[0];
    return { found: true, scores: s, mat: m ? (m.data || m) : null, mesh: res.faceLandmarks && res.faceLandmarks[0] || null, w, h };
  }

  const median = (a) => { const b = Array.from(a).sort((x, y) => x - y), n = b.length; return n ? (n & 1 ? b[n >> 1] : 0.5 * (b[n / 2 - 1] + b[n / 2])) : 0; };
  const pct = (a, q) => { const b = Array.from(a).sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : 0; };

  function blankCal() {
    return { v: 1, rest: new Array(N).fill(0), sigma: new Array(N).fill(0.008), peak: null, gain: {}, sensitivity: 1, mesh: null, at: 0, ranged: 0 };
  }

  function create(opts) {
    const O = { phoneHoldS: 0.5, ...(opts || {}) };
    let cal = blankCal();
    const filt = {}, headF = {}, last = { phone: -1e9, webcam: -1e9 }, rate = { phone: 0, webcam: 0 };
    const mk = (src) => {
      const s = SOURCE[src];
      filt[src] = NAMES.map((n) => { const g = GROUPS[groupOf(n)]; return OneEuro.create({ minCutoff: g[0] * s.cut, beta: g[1] * s.beta, dCutoff: g[2] }); });
      headF[src] = ['yaw', 'pitch', 'roll'].map(() => OneEuro.create({ minCutoff: 1.6 * s.cut, beta: 0.05 * s.beta, dCutoff: 4 }));
    };
    mk('phone'); mk('webcam');
    const raw = new Float32Array(N), bs = new Float32Array(N);
    let cap = null, active = null;
    const span = new Float32Array(N), knee = new Float32Array(N), gain = new Float32Array(N);
    function bake() {
      for (let i = 0; i < N; i++) {
        const pk = cal.peak && cal.peak[i] != null ? cal.peak[i] : Math.max(peakDefault(i), cal.rest[i] + 0.25);
        span[i] = Math.max(MIN_SPAN, pk - cal.rest[i]);
        knee[i] = 1.5 * (cal.sigma[i] || 0.008);
        gain[i] = (cal.gain[NAMES[i]] == null ? 1 : cal.gain[NAMES[i]]) * (cal.sensitivity || 1);
      }
    }
    bake();

    function rawOf(fr) {
      const s = fr.scores;
      for (let i = 0; i < 51; i++) raw[i] = s[i + 1] || 0;
      const mm = meshMetrics(fr.mesh, fr.w, fr.h);
      let tongue = fr.tongueOut;
      if (tongue == null) {                                           // the guess (see the note above)
        const jaw = raw[IDX.jawOpen], low = 0.5 * (raw[IDX.mouthLowerDownLeft] + raw[IDX.mouthLowerDownRight]);
        tongue = clamp01((Math.min(jaw, 0.55) - 0.2) / 0.25) * clamp01((low - 0.25) / 0.35) * (1 - clamp01(raw[IDX.mouthFunnel] / 0.35)) * (1 - clamp01(raw[IDX.mouthPucker] / 0.35));
      }
      raw[IDX.tongueOut] = tongue;
      if (mm && cal.mesh) {                                           // fuse: the larger of the score and what the mesh shows
        const puff = clamp01((mm.puff - cal.mesh.puff) * MESH_GAIN.puff), lips = 1 - clamp01(raw[IDX.jawOpen] / 0.2);
        raw[IDX.cheekPuff] = Math.max(raw[IDX.cheekPuff], puff * lips);
        raw[IDX.noseSneerRight] = Math.max(raw[IDX.noseSneerRight], clamp01((cal.mesh.sneerR - mm.sneerR) * MESH_GAIN.sneer));
        raw[IDX.noseSneerLeft] = Math.max(raw[IDX.noseSneerLeft], clamp01((cal.mesh.sneerL - mm.sneerL) * MESH_GAIN.sneer));
      }
      return mm;
    }

    function capStep(t, mm) {
      if (!cap) return;
      if (cap.t0 == null) cap.t0 = t;
      for (let i = 0; i < N; i++) cap.rows[i].push(cap.kind === 'rest' ? cap.src[i] : raw[i]);
      if (mm && cap.kind === 'rest') { cap.mm.puff.push(mm.puff); cap.mm.sneerR.push(mm.sneerR); cap.mm.sneerL.push(mm.sneerL); }
      cap.k = Math.min(1, (t - cap.t0) / (cap.holdMs / 1000));
      if (cap.k < 1 || cap.rows[0].length < 8) return;
      if (cap.kind === 'rest') {
        cal.rest = cap.rows.map((r) => median(r));
        cal.sigma = cap.rows.map((r, i) => { const m = cal.rest[i]; return Math.max(0.003, Math.min(0.06, 1.4826 * median(r.map((x) => Math.abs(x - m))))); });
        cal.mesh = cap.mm.puff.length ? { puff: median(cap.mm.puff), sneerR: median(cap.mm.sneerR), sneerL: median(cap.mm.sneerL) } : null;
        cal.at = cap.now || 0;
      } else {
        cal.peak = cap.rows.map((r, i) => { const p = pct(r, 0.97); return p - cal.rest[i] > 4 * cal.sigma[i] + 0.05 ? p : null; });   // null = he did not move this one: the default stays
        cal.ranged = cap.now || 0;
      }
      bake(); cap = { kind: 'done', k: 1, was: cap.kind };
    }
    // the rest capture must see the scores BEFORE the mesh fusion (the fusion needs a rest of its own)
    const restSrc = new Float32Array(N);

    function feed(source, t, fr) {
      if (source !== 'phone' && source !== 'webcam') return null;
      if (source === 'phone') { if (fr && fr.found !== false) { const dt = t - last.phone; if (dt > 0 && dt < 0.5) rate.phone += 0.1 * (1 / dt - rate.phone); last.phone = t; } }
      else { const dt = t - last.webcam; if (dt > 0 && dt < 0.5) rate.webcam += 0.1 * (1 / dt - rate.webcam); last.webcam = t; if (t - last.phone < O.phoneHoldS) return null; }
      if (!fr || fr.found === false || !fr.scores) return null;
      if (active !== source) { active = source; for (const f of filt[source]) f.reset(); for (const f of headF[source]) f.reset(); }
      for (let i = 0; i < 51; i++) restSrc[i] = fr.scores[i + 1] || 0;
      const mm = rawOf(fr);
      restSrc[IDX.tongueOut] = raw[IDX.tongueOut];
      if (cap && cap.kind !== 'done') { cap.src = restSrc; capStep(t, mm); }
      const F = filt[source];
      for (let i = 0; i < N; i++) {
        let d = raw[i] - cal.rest[i]; if (d < 0) d = 0;
        const kn = knee[i]; d = d * d * d / (d * d + kn * kn);
        bs[i] = clamp01(F[i].filter(d / span[i] * gain[i], t));
      }
      const a = headAngles(fr.mat), H = headF[source];
      const head = a ? { yaw: H[0].filter(a.yaw, t), pitch: H[1].filter(a.pitch, t), roll: H[2].filter(a.roll, t) } : null;
      return { bs, raw, head, mesh: fr.mesh || null, source, t, hz: rate[source] };
    }

    return {
      feed,
      source: () => active,
      captureRest(o) { cap = { kind: 'rest', holdMs: (o && o.holdMs) || 1500, rows: NAMES.map(() => []), mm: { puff: [], sneerR: [], sneerL: [] }, k: 0, t0: null, now: o && o.now }; },
      captureRange(o) { cap = { kind: 'range', holdMs: (o && o.holdMs) || 6000, rows: NAMES.map(() => []), mm: null, k: 0, t0: null, now: o && o.now }; },
      cancelCapture() { cap = null; },
      captureStatus: () => (cap ? { state: cap.kind, k: cap.k, was: cap.was || null } : { state: 'idle', k: 0 }),
      getCalibration: () => JSON.parse(JSON.stringify(cal)),
      setCalibration(c) {
        if (!c || c.v !== 1 || !Array.isArray(c.rest) || c.rest.length !== N) return false;
        cal = { ...blankCal(), ...JSON.parse(JSON.stringify(c)) }; bake(); return true;
      },
      resetCalibration() { cal = blankCal(); bake(); },
      setGain(name, g) { if (!(name in IDX) || !(g >= 0 && g <= 5)) return false; cal.gain[name] = g; bake(); return true; },
      setSensitivity(s) { if (!(s >= 0.2 && s <= 5)) return false; cal.sensitivity = s; bake(); return true; },
      get: (name) => bs[IDX[name]],
      rates: () => ({ ...rate }),
    };
  }
  return { create, decodeFace, fromResult, headAngles, meshMetrics, NAMES, MP_NAMES, IDX, GROUPS, groupOf };
});
