// FACE MOVES LIVE (Dec 11, branch show-ui): the Mask's FACE MOVES on the LIVE avatar page. Until now js/face/* (wink = lens
// flash, brows up = ears + "!?", big smile = grin glow, cheek puff = confetti pop, tongue out = slime, sneer = steam, mouth "O" =
// hyper beam charge, head shake = NOPE stamp, nod = APPROVED stamp) ran only in the render tools (tools/dec9/show-render.html,
// tools/mocap/mocap-render.html): avatar.html never loaded them, so on the show none of it happened, and the Hatter skin's
// trigger levels (VTSkinMask.levels: the tongue) stayed empty.
//   The avatar message carries `faceMoves: true` (+ `faceMovesSens` 0.5..2, 1 = as made) only when the SHOW tab's switch is on;
//   no field = nothing of this is made (the page as before).
//   Each phone / camera face frame: js/face/face-fidelity.js (calibrated 52 channels + head angles) -> js/face/face-moves.js
//   (events) -> js/face/mask-face-morph.js fx (the drawings) on a see-through canvas over the Mask, placed with the Mask's own
//   head (m.headState: where the Mask's face IS on screen, not where his face is in the camera picture).
// Pure part (Node tests it): readFields, sensMap, anchors, create(deps).step.  The page part: attach(page hooks).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceMovesLive = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const SENS_MIN = 0.5, SENS_MAX = 2;
  /** the avatar message's two fields, cleaned: { on, sens } (off = no field) */
  function readFields(a) {
    const on = !!(a && a.faceMoves === true);
    let sens = Number(a && a.faceMovesSens);
    if (!(sens >= SENS_MIN && sens <= SENS_MAX)) sens = 1;
    return { on, sens: Math.round(sens * 100) / 100 };
  }
  /** one sensitivity for every move (face-moves.js's per-move `sens`) */
  function sensMap(sens, ids) { const out = {}; for (const id of ids) out[id] = { sens }; return out; }
  // where the Mask's face parts sit in its head's frame (x right, y up, z out; 1 unit = the Mask's head scale): the eyes, the
  // mouth (the hyper beam's mouth point in js/mask-page.js), the nose tip, the ears / brow corners, the top of the head
  const PTS = { eyeA: [0.4, 0.1, 0.5], eyeB: [-0.4, 0.1, 0.5], mouth: [0, -0.62, 0.5], nose: [0, -0.2, 0.7], earA: [0.75, 0.75, 0.1], earB: [-0.75, 0.75, 0.1], top: [0, 1.25, 0.2] };
  /** h = m.headState() ({ ok, x, y, scale, R[9] } in CSS px of the Mask's canvas), s = canvas px per CSS px, W/H the canvas.
   *  -> the anchors mask-face-morph.js draws at (show-render's names: lensL / lensR = the picture's right / left eye) */
  function anchors(h, s, W, H, unitK) {
    if (!h || !h.R || !(h.scale > 0)) return null;
    const U = Math.max(8, h.scale * s * (unitK || 0.8)), X = h.x * s, Y = h.y * s, R = h.R;
    const P = (p) => [X + U * (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]), Y - U * (R[3] * p[0] + R[4] * p[1] + R[5] * p[2])];
    const a = P(PTS.eyeA), b = P(PTS.eyeB);
    const [lensL, lensR] = a[0] >= b[0] ? [a, b] : [b, a];            // (lensL = the eye on the picture's right, as MediaPipe's 473 is)
    const ea = P(PTS.earA), eb = P(PTS.earB);
    return { W, H, unit: Math.hypot(lensL[0] - lensR[0], lensL[1] - lensR[1]), lensL, lensR, mouth: P(PTS.mouth), nose: P(PTS.nose), earL: ea[0] >= eb[0] ? eb : ea, earR: ea[0] >= eb[0] ? ea : eb, top: P(PTS.top), levels: {} };
  }
  /** deps = { Fid: VTFaceFidelity, Moves: VTFaceMoves, Morph: VTFaceMorph (optional: no drawings), sound(name) }
   *  -> { step(t, frame) -> events, draw(ctx, t, dt, anchors), setSens(s), levels(), stats() } */
  function create(deps, o) {
    const D = deps || {};
    if (!D.Fid || !D.Moves) throw new Error('face-moves-live: js/face/face-fidelity.js and js/face/face-moves.js must be loaded first');
    const ff = D.Fid.create(), fm = D.Moves.create(), ids = Object.keys(fm.getMap());
    const FX = D.Morph && typeof D.Morph.fx === 'function' ? D.Morph.fx({ sound: D.sound }) : null;
    const S = { sens: 1, fired: 0, last: '', lastAt: -1e9, levels: {}, frames: 0, live: 0 };
    function setSens(s) { const v = Math.min(SENS_MAX, Math.max(SENS_MIN, Number(s) || 1)); if (v !== S.sens) { S.sens = v; fm.setMap(sensMap(v, ids)); } }
    if (o && o.sens) setSens(o.sens);
    /** f = an unpacked wire frame ({ bs: 52 MediaPipe scores (_neutral first), mat: 16, w, h }) or null (no face) */
    function step(t, f) {
      S.frames++;
      if (!f || !f.bs) return [];
      const r = ff.feed('phone', t, { scores: f.bs, mat: f.mat, mesh: null, w: f.w || 1, h: f.h || 1, found: true });
      if (!r) return [];
      const a = fm.step(t, { bs: r.bs, head: r.head });
      S.levels = a.levels; S.live = t;
      for (const e of a.events) { if (FX) { try { FX.on(e); } catch (x) { /* the next one */ } } if (e.phase === 'fire') { S.fired++; S.last = e.move; S.lastAt = t; } }
      return a.events;
    }
    function draw(ctx, t, dt, A) { if (FX && A) { A.levels = S.levels; FX.draw(ctx, t, dt, A); } }
    return { step, draw, setSens, levels: () => S.levels, stats: () => ({ sens: S.sens, fired: S.fired, last: S.last, lastAt: S.lastAt, frames: S.frames }), moves: () => fm.describe() };
  }

  /** the page part (js/mask-page.js calls it): hooks = { canvas (the Mask's), mask() (the Mask or null), mirror() } */
  function attach(hooks) {
    const G = typeof window !== 'undefined' ? window : null; if (!G) return null;
    const H = hooks || {};
    let L = null, el = null, ctx = null, on = false, tPrev = 0, err = '';
    function make() {
      if (L) return true;
      try { L = create({ Fid: G.VTFaceFidelity, Moves: G.VTFaceMoves, Morph: G.VTFaceMorph, sound: H.sound }); } catch (e) { err = String(e && e.message || e).slice(0, 160); return false; }
      const cv = H.canvas; el = G.document.createElement('canvas'); el.id = 'maskfacefx';
      el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;z-index:3;pointer-events:none';
      if (cv && cv.parentNode) cv.parentNode.insertBefore(el, cv.nextSibling); else G.document.body.appendChild(el);
      ctx = el.getContext('2d'); return true;
    }
    function apply(a) {
      const f = readFields(a);
      if (f.on && !make()) return;
      if (L) L.setSens(f.sens);
      if (on !== f.on) { on = f.on; if (el) { el.style.display = on ? 'block' : 'none'; if (!on) ctx.clearRect(0, 0, el.width, el.height); } if (!on && G.VTSkinMask) G.VTSkinMask.levels = null; }
    }
    function face(f) { if (!on || !L) return; const t = performance.now() / 1000; L.step(t, f && f.lm ? f : null); if (G.VTSkinMask) G.VTSkinMask.levels = skinLevels(L.levels()); }
    function frame(drew) {
      if (!on || !L || !el || !drew) return;
      const cv = H.canvas, m = H.mask && H.mask(); if (!cv || !m) return;
      if (el.width !== cv.width || el.height !== cv.height) { el.width = cv.width; el.height = cv.height; }
      const t = performance.now() / 1000, dt = Math.min(0.1, Math.max(0, t - (tPrev || t))); tPrev = t;
      let h = null; try { h = typeof m.headState === 'function' ? m.headState({ mirror: !!(H.mirror && H.mirror()) }) : null; } catch (e) { h = null; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, el.width, el.height);
      const A = h && h.ok !== false ? anchors(h, el.width / Math.max(1, cv.clientWidth || el.width), el.width, el.height) : null;
      if (A) { try { L.draw(ctx, t, dt, A); } catch (e) { err = String(e && e.message || e).slice(0, 160); } }
    }
    return { apply, face, frame, stats: () => (L ? Object.assign(L.stats(), { on, err }) : { on, err }) };
  }
  /** face-moves levels -> what the Hatter skin reads (VTSkinMask.levels: `tongue` pushes its tongue out) */
  function skinLevels(lv) { const v = lv || {}; return Object.assign({}, v, { tongue: Math.max(0, Math.min(1, v.tongueOut || 0)) }); }
  return { readFields, sensMap, anchors, create, attach, skinLevels, PTS, SENS_MIN, SENS_MAX };
});
