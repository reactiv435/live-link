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
      return root.VTHandARCam && !st.powersOnly && st.want!=='powers' ? 'camhands' : 'off';
    }
    function dropPowers() { if (st.hp) { try { st.hp.destroy(); } catch (e) { /* gone */ } } if (st.hpCv && st.hpCv.parentNode) st.hpCv.parentNode.removeChild(st.hpCv); st.hp = st.hpCv = null; }
    function dropCamHands() { if (st.ha) { try { st.ha.set({}); st.ha.detach(); } catch (e) { /* gone */ } } st.ha = null; }
    function parkPowers(){
      if(st.hpCv)st.hpCv.style.display='none';
      st.hp?.park?.();
    }
    // Switching shelf tools or losing the host must not rebuild a WebGL
    // context. Detach releases it when the camera layer really goes away.
    function syncHands() {
      const r = st.on ? handsRoute() : 'off';
      if(r!=='powers')parkPowers();
      if(!st.on){st.lm=st.mat=null;st.faceAt=-9;st.kickAt=null;}
      if (r !== 'camhands') dropCamHands();
      if (r === 'camhands' && !st.ha && st.cam) {
        try { st.ha = root.VTHandARCam.create({ audio: o.audio }); if (st.ha) { st.ha.attach(st.cam); st.ha.set({ fire: true, trails: true }); } } catch (e) { st.ha = null; st.err = 'camhands: ' + (e && e.message || e); }
      }
      st.route = r;
    }
    /** The live mapper is supplied at each draw, after camera alignment. */
    // Retry only on a usable camera draw. No independent timer, hidden
    // renderer or repeated settings packet can spend another attempt.
    const backoff=[4000,8000,16000];
    let failures=0,retryAt=0;
    function resetFailure(){st.hpFail=null;failures=retryAt=0;}
    function mountPowers(layer,ms) {
      if (st.hp || ms<retryAt || !layer?.parentNode || !HPX()) return;
      try {
        const cv = root.document.createElement('canvas');
        cv.width = layer.width; cv.height = layer.height; cv.id = 'facecam-powers';
        cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:' + ((root.getComputedStyle && root.getComputedStyle(layer).zIndex) || 4);
        layer.parentNode.insertBefore(cv, layer.nextSibling);
        st.hpCv = cv;cv.style.display='none';
        st.hp = HPX().mountTransparent(cv, { tier: 'med', bloom: 0.7, cover: 0.55, gauntlet: false });
        if(!st.hp)throw Error('Missing hand renderer');
      } catch (e) {
        st.hpFail=String(e?.message||e||'Hand renderer unavailable').slice(0,200);
        retryAt=ms+(backoff[failures++]??Infinity);
        dropPowers();syncHands();return;
      }
      // Leave an existing Camera Hands fallback in place until success.
      if(st.hpFail){resetFailure();syncHands();}
    }

    function release(){
      st.lm=st.mat=null;st.faceAt=-9;st.kickAt=null;st.fx.clear?.();
      st.eng=FC.create({map:st.patch||o.map});parkPowers();
    }
    function face(lm, bs, mat, w, h, t, source) {
      if(!st.on)return;
      try {
        if(!lm || !bs){
          if(st.lm)release();
          else parkPowers();
          return;
        }
        if(st.lm&&(t-st.faceAt>.23||t<st.faceAt||st.source!==source||Math.abs(w/h-st.w/st.h)>.035))release();
        st.source=source;
        const a = st.powersOnly ? {events:[],levels:{},talking:false} : st.eng.step(t, { bs: lm ? bs : null, mat, lm, w, h });
        for (const e of a.events) { st.fx.event(e); if (e.phase === 'fire') { st.events.push(e.gesture + '>' + e.fx); if (st.events.length > 20) st.events.shift(); } }
        if(!st.powersOnly) st.fx.levels(a.levels, a.talking);
        st.lm = lm || null; st.w = w || 1; st.h = h || 1; st.mat = mat || null; st.faceAt = t;
      } catch (e) { st.err = String(e && e.message || e).slice(0, 200); }
    }
    function hands(list, aspect, t, flowPose) {
      if (!st.on) return;
      try {
        if (st.route === 'powers' && st.hp) st.hp.input(list || [], { aspect, flowPose });
        else if (st.route === 'camhands' && st.ha) st.ha.hands(list || [], aspect, t);
      } catch (e) { st.err = 'hands: ' + String(e && e.message || e).slice(0, 180); }
    }
    function hook(ctx, A, t, k) {
      if (!st.on || !A || k <= 0.01) { parkPowers();return; }
      const t0 = root.performance ? root.performance.now() : 0;
      try {
        const W = A.W || ctx.canvas.width, H = A.H || ctx.canvas.height;
        const tracked=!!st.lm&&t-st.faceAt<.23&&root.RVRealCamera?.tracking?.()!==false;
        if(!tracked){if(st.lm)release();else parkPowers();return;}
        if(!st.powersOnly)st.fx.face(tracked?st.lm:null,A.to||null,W,H,st.mat);
        const au = call(o.audio); let audio = null;
        if(au){
          const lk=au.lastKick,fresh=lk&&lk[0]!==st.kickAt&&t-lk[0]<.25;
          if(lk)st.kickAt=lk[0];
          audio={level:au.level||0,bass:au.bass||0,mid:au.mid||0,high:au.high||0,beat:au.beat||0,
            kick:fresh?lk[1]:au.kick||0,hit:fresh?lk[2]:au.hit||0};
        }
        if(!st.powersOnly){ctx.save();try {ctx.globalAlpha=Math.min(1,k);st.fx.draw(ctx,t,audio,{pulse:st.pulse});}finally{ctx.restore();}}
        const retry=st.hpFail&&t0>=retryAt&&(st.want==='auto'||st.want==='powers');
        if ((st.route==='powers'||retry) && A.to && tracked && !root.RVStageHands?.exclusive?.()) {
          if(!st.hp&&!root.document?.hidden)mountPowers(ctx.canvas,t0);
          if(st.route==='powers'&&st.hp&&st.hp.align(A)){
            // Align can clear its old calibration when a host changes crop.
            // Supply the same current face immediately, before its first draw.
            st.hp.face(st.lm,{width:st.w,height:st.h});
            st.hp.audio(audio||{});st.hp.frame();
            st.hpCv.style.opacity=String(Math.min(1,k));st.hpCv.style.display='';
          }else parkPowers();
        }else parkPowers();
      } catch (e) { parkPowers();st.err = String(e && e.message || e).slice(0, 200); }
      st.ms += ((root.performance ? root.performance.now() : 0) - t0 - st.ms) * 0.1;
    }
    const fc = {
      attach(cam) { if (!cam || !Array.isArray(cam.hooks)) return false; if (st.cam && st.cam !== cam) fc.detach(); if (!cam.hooks.includes(hook)) cam.hooks.push(hook); st.cam = cam; syncHands(); return true; },
      detach() { release();dropPowers(); dropCamHands(); if (st.cam) { const i = st.cam.hooks.indexOf(hook); if (i >= 0) st.cam.hooks.splice(i, 1); } st.cam = null; },
      set(v) {
        const q = (FC.cleanWire ? FC.cleanWire(v) : v) || { on: false };
        // A real Off -> On or hands re-selection after exhaustion may try
        // again. Identical heartbeats must never refresh the retry budget.
        if(retryAt===Infinity&&q.on&&(!st.on||st.want==='off'||st.want==='camhands')&&
           q.hands!=='off'&&q.hands!=='camhands')resetFailure();
        const patch=FC.wireMap?FC.wireMap(q):(q.map||{});
        const signature=JSON.stringify([!!v?.powersOnly,q.on===true,patch]);
        if(signature!==st.signature){
          st.patch=patch;st.signature=signature;release();
        }
        st.powersOnly=!!v?.powersOnly;st.on=q.on===true;st.pulse=q.pulse!==false;st.want=q.hands||'auto';
        // Only accept an immediate, distinct preview from the host's current
        // card. Reconnecting or restoring a saved mode cannot replay a click.
        const ts=q.test;
        if(ts&&ts.n!==st.testN){
          st.testN=ts.n;
          if(st.on&&!st.powersOnly&&st.lm&&Math.abs(Date.now()-(+ts.at||0))<1000)
            st.fx.event({gesture:'test',fx:ts.fx,phase:'fire',t:0,k:1});
        }
        syncHands();
        return { on: st.on, pulse: st.pulse, hands: st.route };
      },
      face, hands, hook, handsRoute,
      powersCanvas:()=>st.hpCv&&st.hpCv.style.display!=='none'?st.hpCv:null,
      engine: () => st.eng, fx: () => st.fx,
      stats: () => ({ on: st.on, hands: st.route, powersError: st.hpFail, ms: st.ms, events: st.events.slice(-12), err: st.err }),
    };
    return fc;
  }
  return { create };
});
