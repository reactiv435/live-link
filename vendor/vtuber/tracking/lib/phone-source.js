// PHONE LINK: the host's phone (the RV Tracker app) already ran the face and hand models. This turns its messages, as
// the relay hands them on (phone-relay.js: u8 type, f64 capture time on this PC's wall clock, then the phone's payload:
// rv-phone-tracker docs/PROTOCOL.md v1), back into the SHAPES the tracker is written against, so face-signal.js,
// body-signal.js, hands-smooth.js and the Mask run unchanged on the phone's numbers.
// Pure UMD (no DOM): used by worker-hub.js / phone-hub.js, worker-face.js and the Node tests.
//   VTPhoneSource.head(u8)        -> { type, at, seq, w, h } | null       (FACE / HANDS only; cheap: no points are read)
//   VTPhoneSource.decodeFace(u8)  -> { seq, at, w, h, found, inferMs, latencyMs, res }   res = FaceLandmarker's result shape:
//        { faceLandmarks: [[{x,y,z} x478]], faceBlendshapes: [{ categories: [{ index, score, categoryName } x52] }],
//          facialTransformationMatrixes: [{ rows: 4, columns: 4, data: Float32Array(16) }] }      (each list empty when its block is absent)
//   VTPhoneSource.decodeHands(u8) -> { seq, at, w, h, inferMs, latencyMs, mirrored, hands }   hands = lib/raw-pack.js packHands' form:
//        [{ lm: Float32Array(63), world: Float32Array(63) | null, handed: 'Left' | 'Right', score, index }]
//   VTPhoneSource.json(u8)        -> the JSON of a HELLO / STATUS / BYE message, or null
// Left / Right: `handed` is MediaPipe's own label for the picture the phone's model saw, exactly what the PC's hand model
// says for the same un-mirrored camera picture, so everything after it (body-signal's mirror rule, the hand reader)
// behaves as with the PC model. Only a phone that mirrored the picture before its model (flags bit 2; the app never does
// with the rear camera) is turned back here: x -> 1 - x and the label swapped.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.VTPhoneSource = api;
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const T = { HELLO: 0x01, STATUS: 0x05, FACE: 0x10, HANDS: 0x11, VIDEO_CONFIG: 0x20, VIDEO_CSD: 0x21, VIDEO_FRAME: 0x22, BYE: 0x7f };
  const HEAD = 9;                                    // the relay's: u8 type + f64 at
  const NB = 52, NP = 478, HP = 21;
  const Q_NORM = 1 / 16384, Q_WORLD = 1 / 65536, Q_SCORE = 1 / 65535;
  // MediaPipe's blendshape names in its own category order (the same list as js/mask-wire.js BS_NAMES and face-signal.js MP_NAMES)
  const BS_NAMES = ['_neutral', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
    'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight',
    'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight',
    'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight',
    'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft',
    'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight'];

  const view = (u8) => new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const bytes = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b));

  /** the head every FACE / HANDS message starts with (after the relay's own): no points are touched */
  function head(b) {
    const u8 = bytes(b);
    if (u8.length < HEAD + 20) return null;
    const type = u8[0];
    if (type !== T.FACE && type !== T.HANDS) return null;
    const d = view(u8);
    return { type, at: d.getFloat64(1, true), seq: d.getUint32(HEAD, true), w: d.getUint16(HEAD + 12, true), h: d.getUint16(HEAD + 14, true) };
  }

  function decodeFace(b) {
    const u8 = bytes(b);
    if (u8.length < HEAD + 20 || u8[0] !== T.FACE) return null;
    const d = view(u8), p = HEAD;
    const flags = u8[p + 16];
    const blocks = (flags & 8 ? NB * 2 : 0) + (flags & 2 ? 64 : 0) + (flags & 4 ? NP * 6 : 0);
    // the head is 22 bytes (seq, captureNs, w, h, flags, reserved, inferMs, latencyMs); a 20-byte head (no latency) is read too
    const H = u8.length - p - blocks;
    if (H !== 22 && H !== 20) return null;
    const out = {
      seq: d.getUint32(p, true), at: d.getFloat64(1, true), w: d.getUint16(p + 12, true), h: d.getUint16(p + 14, true), found: (flags & 1) === 1,
      inferMs: d.getUint16(p + 18, true) / 10, latencyMs: H === 22 ? d.getUint16(p + 20, true) / 10 : 0,
      res: { faceLandmarks: [], faceBlendshapes: [], facialTransformationMatrixes: [] },
    };
    let o = p + H;
    if (flags & 8) {
      const categories = new Array(NB);
      for (let i = 0; i < NB; i++) categories[i] = { index: i, score: d.getUint16(o + i * 2, true) * Q_SCORE, categoryName: BS_NAMES[i], displayName: '' };
      out.res.faceBlendshapes.push({ categories, headIndex: -1, headName: '' });
      o += NB * 2;
    }
    if (flags & 2) {
      const data = new Float32Array(16);
      for (let i = 0; i < 16; i++) data[i] = d.getFloat32(o + i * 4, true);
      out.res.facialTransformationMatrixes.push({ rows: 4, columns: 4, data });
      o += 64;
    }
    if (flags & 4) {
      const lm = new Array(NP);
      for (let i = 0; i < NP; i++) { const k = o + i * 6; lm[i] = { x: d.getInt16(k, true) * Q_NORM, y: d.getInt16(k + 2, true) * Q_NORM, z: d.getInt16(k + 4, true) * Q_NORM }; }
      out.res.faceLandmarks.push(lm);
    }
    // a face without its mesh (the phone was told `mesh: false`) cannot go through face-signal.js, which measures on the points
    if (!out.res.faceLandmarks.length) out.found = false;
    return out;
  }

  function decodeHands(b) {
    const u8 = bytes(b);
    if (u8.length < HEAD + 22 || u8[0] !== T.HANDS) return null;
    const d = view(u8), p = HEAD;
    const count = Math.min(2, u8[p + 16]), flags = u8[p + 17], world = (flags & 1) === 1, mirrored = (flags & 2) === 2;
    const per = 4 + HP * 6 + (world ? HP * 6 : 0);
    if (u8.length < p + 22 + count * per) return null;
    const out = { seq: d.getUint32(p, true), at: d.getFloat64(1, true), w: d.getUint16(p + 12, true), h: d.getUint16(p + 14, true), inferMs: d.getUint16(p + 18, true) / 10, latencyMs: d.getUint16(p + 20, true) / 10, mirrored, hands: [] };
    let o = p + 22;
    for (let n = 0; n < count; n++) {
      let right = u8[o] === 1;
      const score = d.getUint16(o + 2, true) * Q_SCORE;
      o += 4;
      const lm = new Float32Array(HP * 3);
      for (let i = 0; i < HP * 3; i++) lm[i] = d.getInt16(o + i * 2, true) * Q_NORM;
      o += HP * 6;
      let w3 = null;
      if (world) { w3 = new Float32Array(HP * 3); for (let i = 0; i < HP * 3; i++) w3[i] = d.getInt16(o + i * 2, true) * Q_WORLD; o += HP * 6; }
      if (mirrored) { right = !right; for (let i = 0; i < HP; i++) { lm[i * 3] = 1 - lm[i * 3]; if (w3) w3[i * 3] = -w3[i * 3]; } }
      out.hands.push({ lm, world: w3, handed: right ? 'Right' : 'Left', score, index: right ? 1 : 0 });
    }
    return out;
  }

  function json(b) {
    const u8 = bytes(b);
    if (u8.length <= HEAD) return null;
    try {
      const text = typeof TextDecoder === 'function' ? new TextDecoder().decode(u8.subarray(HEAD)) : Buffer.from(u8.subarray(HEAD)).toString('utf8');
      const o = JSON.parse(text);
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }

  return { T, HEAD, BS_NAMES, head, decodeFace, decodeHands, json };
});
