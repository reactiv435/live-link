// PAINTED HOSTS (Ryo, Melanie): a phone that sends only the 52 scores gives no measured points, and the painted face reads
// brow height, brow tilt, pinch, lids and lip corners from those points. Half the face stood still and a sad face never
// showed. fill() works those values out from the scores. A face that has measured points is returned untouched.
// Pure logic, no page needed. Used by js/avatar.js after the phone grading; tests/swarm-vt-face-act.test.cjs.
(function (root) {
  'use strict';
  const c = (x, a, b) => (x < a ? a : x > b ? b : x), n = (v) => (Number.isFinite(v) ? v : 0);
  const s = (a, b, x) => { const t = c((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lm = {}, out = {};
  /** face = a graded perf.face of a phone -> the same face with estimated points (one reused object: read it at once) */
  function fill(face) {
    if (!face || face.viewKind !== 'phone' || !face.bs || Number.isFinite(face.lm && face.lm.mouthOpen)) return face;
    const b = (k) => n(face.bs[k]), inner = b('browInnerUp'), jaw = c(b('jawOpen') - 0.5 * b('mouthClose'), 0, 1);
    const pucker = Math.max(b('mouthPucker'), b('mouthFunnel')), press = (b('mouthPressLeft') + b('mouthPressRight')) / 2;
    const outer = (b('browOuterUpLeft') + b('browOuterUpRight')) / 2, down = (b('browDownLeft') + b('browDownRight')) / 2;
    // lifted inner brows over a pushed-up lower lip is how this tracker shows a sad mouth: its own frown score hardly moves
    const pout = 0.75 * b('mouthShrugLower') * s(0.3, 0.6, inner - 0.7 * outer) * (1 - s(0.15, 0.35, jaw));
    for (const S of ['L', 'R']) {
      const side = S === 'L' ? 'Left' : 'Right', up = 0.85 * b('browOuterUp' + side) + 0.15 * inner, dn = b('browDown' + side), smile = b('mouthSmile' + side);
      lm['brow' + S] = c(up - 0.8 * dn, -1, 1.2);
      lm['browTilt' + S] = c(inner - 0.9 * outer - dn, -1, 1);
      lm['corner' + S] = c(0.85 * smile - (1.1 * b('mouthFrown' + side) + pout) * (1 - s(0.1, 0.3, smile)), -1, 1);
      lm['eyeOpen' + S] = c(1 + 1.35 * b('eyeWide' + side) - 0.14 * b('eyeSquint' + side), 0, 1.5);
      lm['squint' + S] = 0.35 * b('eyeSquint' + side);
    }
    lm.browPinch = c(0.55 * down + 0.45 * press, 0, 1) * s(0.3, 0.55, down);
    lm.mouthOpen = jaw * 0.6; lm.jaw = jaw * 0.7; lm.lipPress = 0.4 * press; lm.mouthX = 0;
    lm.mouthWide = c(0.5 * (b('mouthSmileLeft') + b('mouthSmileRight')) / 2 + 0.3 * (b('mouthStretchLeft') + b('mouthStretchRight')) / 2 - 0.6 * pucker, -1, 1);
    for (const k in out) if (!(k in face)) delete out[k];
    Object.assign(out, face); out.lm = lm; out.estimated = true;
    return out;
  }
  const api = { fill };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.RVClassicFace = api;
})(typeof window !== 'undefined' ? window : globalThis);
