// DEC 11 FACE CAM, ON HIS CAMERA: hangs the face gestures (js/v9/face-cam.js) and their light (js/v9/fx-face-cam.js) on camera
// mode's see-through layer (mask/mask-cam.js), as js/v9/hand-ar-cam.js hangs Camera Hands there. Plain camera, no Mask.
//   const fc = VTFaceCamCam.create({ audio: () => ({ level, bass, beat, kick, lastKick }) | null })
//   fc.attach(cam) / fc.detach()             cam = mask.camera() (its hooks list; the hook draws after the effects)
//   fc.set(faceCam)                          the wire (VTFaceCam.cleanWire): { on, map, preset?, hands?, test? }
//   fc.face(lm, bs, mat, w, h, t)            each face frame from the tracker (the phone: 478 points, 52 scores, the head matrix)
//   fc.hands(list, aspect, t)                the hand model's raw result ([{ handed, score, lm }]), as Camera Hands gets it
//   fc.stats()                               { on, hands: the route, events: the last fired, ms, err }
// The tracked picture is mapped onto the page by camera mode's own mapper (anchor.to: its crop / flip / nudge), so whatever
// camera mode's Align fixed fixes Face Cam too.
// HANDS, THE ONE SWITCH POINT (handsRoute): 'powers' = the hand powers on their own see-through canvas over the camera
// (VTHandPowersFx.mountTransparent, branch hands-v3) when this page has them; else 'camhands' = Camera Hands' fire + trails
// (js/v9/hand-ar-cam.js) on this same layer; faceCam.hands 'powers' | 'camhands' | 'off' forces one (not there = auto).
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceCamCam = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  function create(opts) {
    const o = opts || {}, FC = o.engine || root.VTFaceCam, FX = o.renderer || root.VTFaceCamFx;
    if (!FC || !FX) return null;
    const st = { cam: null, on: false, pulse: true, want: 'auto', route: 'off', eng: FC.create({ map: o.map }), fx: FX.create(o.fx), lm: null, w: 1, h: 1, mat: null, faceAt: -9, ms: 0, events: [], err: null, kickAt: null, testN: null, hp: null, hpCv: null, hpFail: null, ha: null };
    const call = (f) => { try { return typeof f === 'function' ? f() : null; } catch (e) { return null; } };
    const HPX = () => root.VTHandPowersFx && typeof root.VTHandPowersFx.mountTransparent === 'function' ? root.VTHandPowersFx : null;

    /** THE ONE SWITCH POINT: which hand effects Face Cam uses */
    function handsRoute() {
      if (st.want === 'off') return 'off';
      const powersOk = !!HPX() && !st.hpFail && !!(root.document && root.document.createElement);
      if (st.want !== 'camhands' && powersOk) return 'powers';
      return root.VTHandARCam ? 'camhands' : 'off';
    }
    function dropPowers() { if (st.hp) { try { st.hp.destroy(); } catch (e) { /* gone */ } } if (st.hpCv && st.hpCv.parentNode) st.hpCv.parentNode.removeChild(st.hpCv); st.hp = st.hpCv = null; }
    function dropCamHands() { if (st.ha) { try { st.ha.set({}); st.ha.detach(); } catch (e) { /* gone */ } } st.ha = null; }
    /** the hands' parts made / dropped to match the route (powers need the page's layer canvas: made at the first draw) */
    function syncHands() {
      const r = st.on ? handsRoute() : 'off';
      if (r !== 'powers' && st.on) dropPowers();      // FREEZE-QA fix-a: Face Cam off keeps the powers' renderer (hidden by hook()); made again at every Face Cam it cost ~3 s of long frames each time
      if (!st.on && st.hpCv) st.hpCv.style.display = 'none';      // (kept = never left on screen)
      if (r !== 'camhands') dropCamHands();
      if (r === 'camhands' && !st.ha && st.cam) {
        try { st.ha = root.VTHandARCam.create({ audio: o.audio }); if (st.ha) { st.ha.attach(st.cam); st.ha.set({ fire: true, trails: true }); } } catch (e) { st.ha = null; st.err = 'camhands: ' + (e && e.message || e); }
      }
      st.route = r;
    }
    /** the powers' own canvas, laid exactly over camera mode's layer, sized like it; mirror and zoom read off camera mode's mapper */
    function mountPowers(layer, A) {
      if (st.hp || st.hpFail || !layer || !layer.parentNode) return;
      try {
        const cv = root.document.createElement('canvas');
        cv.width = layer.width; cv.height = layer.height; cv.id = 'facecam-powers';
        cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:' + ((root.getComputedStyle && root.getComputedStyle(layer).zIndex) || 4);
        layer.parentNode.insertBefore(cv, layer.nextSibling);
        const a0 = A.to(0, 0.5), a1 = A.to(1, 0.5), b0 = A.to(0.5, 0), b1 = A.to(0.5, 1);
        const mirror = a0[0] > a1[0], zoom = Math.max(0.5, Math.min(3, Math.abs(b1[1] - b0[1]) / (A.H || cv.height)));
        st.hpCv = cv;
        st.hp = HPX().mountTransparent(cv, { tier: 'med', mirror, zoom, bloom: 0.7, cover: 0.55, gauntlet: false });
      } catch (e) { st.hpFail = String(e && e.message || e).slice(0, 200); dropPowers(); syncHands(); }      // no powers on this page: Camera Hands instead
    }

    function face(lm, bs, mat, w, h, t) {
      if (!st.on) return;
      try {
        const a = st.eng.step(t, { bs: lm ? bs : null, mat, lm, w, h });
        for (const e of a.events) { st.fx.event(e); if (e.phase === 'fire') { st.events.push(e.gesture + '>' + e.fx); if (st.events.length > 20) st.events.shift(); } }
        st.fx.levels(a.levels, a.talking);
        st.lm = lm || null; st.w = w || 1; st.h = h || 1; st.mat = mat || null; st.faceAt = t;
        if (st.hp && lm) st.hp.face(lm, { width: w || 1, height: h || 1 });
      } catch (e) { st.err = String(e && e.message || e).slice(0, 200); }
    }
    function hands(list, aspect, t) {
      if (!st.on) return;
      try {
        if (st.route === 'powers' && st.hp) st.hp.input(list || [], { aspect, face: st.lm ? [st.lm[3], st.lm[4]] : null });
        else if (st.route === 'camhands' && st.ha) st.ha.hands(list || [], aspect, t);
      } catch (e) { st.err = 'hands: ' + String(e && e.message || e).slice(0, 180); }
    }
    function hook(ctx, A, t, k) {
      if (!st.on || !A || k <= 0.01) { if (st.hpCv) st.hpCv.style.display = 'none'; return; }
      const t0 = root.performance ? root.performance.now() : 0;
      try {
        const W = A.W || ctx.canvas.width, H = A.H || ctx.canvas.height;
        if (st.lm && t - st.faceAt < 0.5) st.fx.face(st.lm, A.to || null, W, H, st.mat); else if (t - st.faceAt >= 0.5) st.fx.face(null);      // lost him: the effects stop where they are
        const au = call(o.audio); let audio = null;
        if (au) { const lk = au.lastKick, fresh = lk && lk[0] !== st.kickAt && t - lk[0] < 0.25; if (lk) st.kickAt = lk[0]; audio = { level: au.level || 0, bass: au.bass || 0, beat: au.beat || 0, kick: fresh ? lk[1] : (au.kick || 0) }; }
        ctx.save(); ctx.globalAlpha = Math.min(1, k); st.fx.draw(ctx, t, audio, { pulse: st.pulse });      // the beat at the picture's edges only, never round his face ctx.restore();
        if (st.route === 'powers' && A.to) {
          if (!st.hp) mountPowers(ctx.canvas, A);
          if (st.hp) { st.hpCv.style.display = ''; st.hpCv.style.opacity = String(Math.min(1, k)); if (audio) st.hp.audio(audio); st.hp.frame(); }
        }
      } catch (e) { st.err = String(e && e.message || e).slice(0, 200); }
      st.ms += ((root.performance ? root.performance.now() : 0) - t0 - st.ms) * 0.1;
    }
    const fc = {
      attach(cam) { if (!cam || !Array.isArray(cam.hooks)) return false; if (st.cam && st.cam !== cam) fc.detach(); if (!cam.hooks.includes(hook)) cam.hooks.push(hook); st.cam = cam; syncHands(); return true; },
      detach() { dropPowers(); dropCamHands(); if (st.cam) { const i = st.cam.hooks.indexOf(hook); if (i >= 0) st.cam.hooks.splice(i, 1); } st.cam = null; },
      set(v) {
        const q = (FC.cleanWire ? FC.cleanWire(v) : v) || { on: false };
        st.on = q.on === true; st.pulse = q.pulse !== false; st.want = q.hands || 'auto';
        st.eng.resetMap(); st.eng.setMap(FC.wireMap ? FC.wireMap(q) : (q.map || {}));
        // the card's Test button: { fx, n, at }: a new n, sent in the last 5 s, fires that effect on his face now
        const ts = q.test; if (ts && typeof ts.fx === 'string' && ts.n !== st.testN) { st.testN = ts.n; if (Math.abs(Date.now() - (+ts.at || 0)) < 5000) st.fx.event({ gesture: 'test', fx: ts.fx, phase: 'fire', t: 0, k: 1 }); }
        syncHands();
        return { on: st.on, pulse: st.pulse, hands: st.route };
      },
      face, hands, hook, handsRoute,
      engine: () => st.eng, fx: () => st.fx,
      stats: () => ({ on: st.on, hands: st.route, powersError: st.hpFail, ms: st.ms, events: st.events.slice(-12), err: st.err }),
    };
    return fc;
  }
  return { create };
});
