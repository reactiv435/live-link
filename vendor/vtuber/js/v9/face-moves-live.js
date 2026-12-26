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
    let ff = D.Fid.create(), fm = D.Moves.create();
    const ids = Object.keys(fm.getMap());
    let pending = null, calibration = 'idle', started = 0, lastValid = -1, request = 0;
    // Hold a candidate separately. Only a continuous, relaxed sample replaces the active baseline.
    let capture=[],hint='',progress=0,guide=null,lastSample=-1,slot=0;
    function resetSample(why) {
      if(lastValid>=0&&pending)pending.captureRest({holdMs:1500});
      capture=[];lastValid=-1;progress=0;hint=why;calibration='waiting';
    }
    function cancel(stamp){
      if(pending && stamp===request){resetSample('');guide=null;pending=null;calibration='idle';}
    }
    function host(id){
      if(!id||id===slot)return;
      if(slot){
        cancel(request);ff=D.Fid.create();fm=D.Moves.create();fm.setMap(sensMap(S.sens,ids));
        S.levels={};request=0;guide=null;progress=0;calibration='idle';
        D.restore?.();
      }
      slot=id;
    }
    function rest(t,stamp) {
      request=stamp;started=t;lastValid=-1;lastSample=-1;guide=null;
      pending=D.Fid.create();pending.captureRest({holdMs:1500});
      resetSample('center');
    }
    function expire(t) {
      if(pending && t-started>=6) {resetSample(hint||'center');guide=null;pending=null;calibration='retry';}
      else if(pending && lastValid>=0 && t-lastValid>0.25){resetSample('lost');guide=null;}
      return !!pending;
    }
    function quality(f){
      if(!f?.bs||f.bs.length!==52||!f.bs.every(Number.isFinite)||!f.mat||f.mat.length!==16||!f.mat.every(Number.isFinite))return 'lost';
      const b=f.bs,m=f.mat,l=f.lm;
      if(D.neutral&&(!l||l.length<1434||!l.every(Number.isFinite)||!(f.w>0&&f.h>0)))return 'lost';
      if(l?.length>=1434){
        const x=l[3],y=l[4],width=Math.abs(l[99]-l[789]);
        guide=[Math.round(100*x),Math.round(100*y),Math.round(100*width),Math.round(100*f.w/f.h)];
        if(x<0.15||x>0.85||y<0.15||y>0.86||width>0.58)return 'center';
        if(width<0.045)return 'closer';
        if((guide[3]||0)<15||guide[3]>500||Math.hypot(l[99]-l[789],l[100]-l[790])<0.02)return 'lost';
        if(capture.length && (capture[0].w!==f.w||capture[0].h!==f.h||
           Math.hypot(x-capture[0].lm[3],y-capture[0].lm[4])>Math.max(.035,.42*width)))return 'steady';
      }
      if(Math.abs(Math.atan2(m[8],m[10]))>0.4||Math.abs(m[9])>0.37||Math.abs(m[1])>0.32)return 'straight';
      if(b[25]>.20||b[44]+b[45]>1.1||b[38]>.6)return 'relax';
      if(Math.max(b[9],b[10])>.7)return 'eyes';
      return '';
    }
    const makeFX = () => D.Morph && typeof D.Morph.fx === 'function' ? D.Morph.fx({ sound: D.sound }) : null;
    let FX = makeFX();
    function resetMoves(lostAt) {
      // Preserve cooldowns across a dropout. The recognizer may report a
      // cheek release on loss, so drop ALL transitions from this step.
      if (Number.isFinite(lostAt)) fm.step(lostAt, null);
      else { fm = D.Moves.create(); fm.setMap(sensMap(S.sens, ids)); }
      FX = makeFX(); S.levels = {};
    }
    const S = { sens: 1, fired: 0, last: '', lastAt: -1e9, levels: {}, frames: 0, live: 0 };
    function setSens(s) { const v = Math.min(SENS_MAX, Math.max(SENS_MIN, Number(s) || 1)); if (v !== S.sens) { S.sens = v; fm.setMap(sensMap(v, ids)); } }
    if (o && o.sens) setSens(o.sens);
    /** f = an unpacked wire frame ({ bs: 52 MediaPipe scores (_neutral first), mat: 16, w, h }) or null (no face) */
    function step(t, f) {
      S.frames++;
      expire(t);
      if (pending) {
        if(t<=lastSample || (Number.isFinite(f?.at)&&capture.length&&f.at<=capture.at(-1).at))return [];
        lastSample=t;guide=null;
        const why=quality(f);
        if(why){
          // A normal blink can skip a few samples without restarting the hold.
          if(why!=='eyes'||lastValid<0||t-lastValid>0.20)resetSample(why);
          return [];
        }
        lastValid=t;calibration='measuring';hint='hold';
        capture.push(f);
        pending.feed('phone',t,{scores:f.bs,mat:f.mat,mesh:null,w:f.w||1,h:f.h||1,found:true});
        progress=Math.min(99,Math.round(100*pending.captureStatus().k));
        if(pending.captureStatus().state==='done'){
          try {
            if(capture.length<8)throw Error('Not enough samples');
            const candidate=D.Fid.create();candidate.setCalibration(pending.getCalibration());
            D.neutral?.(capture);
            ff=candidate;fm=D.Moves.create();fm.setMap(sensMap(S.sens,ids));
            calibration='ready';hint='done';progress=100;S.levels={};
          }catch{calibration='retry';hint='lost';progress=0;}
          guide=null;pending=null;capture=[];
        }
        return [];
      }
      if (!f || !f.bs || f.bs.length!==52) return [];
      const r = ff.feed('phone', t, { scores: f.bs, mat: f.mat, mesh: null, w: f.w || 1, h: f.h || 1, found: true });
      if (!r) return [];
      return accept(t, fm.step(t, { bs: r.bs, head: r.head }));
    }
    // Already calibrated by the phone worker. Drop _neutral and use names
    // directly. No tongue channel, raw fidelity input or fitting samples.
    function scores(t, p, names, mirror) {
      if (pending) return;
      const bs = Object.create(null);
      for (let i = 1; i < names.length; i++) bs[names[i]] = p.bs[i];
      S.frames++;
      const a = fm.step(p.received / 1000, { bs, head: { yaw: p.rot[0], pitch: p.rot[1] } });
      // Use exposure time for dwell, draw time for art. The lens labels
      // describe screen sides, while the motion names remain anatomical.
      for (const e of a.events) {
        e.t = t;
        if (mirror && e.fx === 'lensFlashL') e.fx = 'lensFlashR';
        else if (mirror && e.fx === 'lensFlashR') e.fx = 'lensFlashL';
      }
      return accept(t, a);
    }
    function accept(t, a) {
      S.levels = a.levels; S.live = t;
      for (const e of a.events) { if (FX) { try { FX.on(e); } catch (x) { /* the next one */ } } if (e.phase === 'fire') { S.fired++; S.last = e.move; S.lastAt = t; } }
      return a.events;
    }
    function draw(ctx, t, dt, A) { if (FX && A) { A.levels = S.levels; FX.draw(ctx, t, dt, A); } }
    return { step, scores, resetMoves, draw, rest, cancel, host, expire, setSens, levels: () => S.levels, stats: () => ({ calibration,request,progress,hint,guide,sens: S.sens, fired: S.fired, last: S.last, lastAt: S.lastAt, frames: S.frames }), moves: () => fm.describe() };
  }

  /** the page part (js/mask-page.js calls it): hooks = { canvas (the Mask's), mask() (the Mask or null), mirror() } */
  function attach(hooks) {
    const G = typeof window !== 'undefined' ? window : null; if (!G) return null;
    const H = hooks || {};
    let L = null, el = null, ctx = null, on = false, tPrev = 0, err = '';
    function make() {
      if (L) return true;
      try { L = create({ Fid: G.VTFaceFidelity, Moves: G.VTFaceMoves, Morph: G.VTFaceMorph, sound: H.sound,restore:H.restore,
        neutral: frames=>{
          const mask=H.mask?.();
          if(!mask?.setNeutral||!G.VTMaskCore?.calibrate||!G.VTMaskWire?.BS_NAMES)throw Error('No active mask');
          const neutral=G.VTMaskCore.calibrate(frames,G.VTMaskWire.BS_NAMES,{width:frames[0].w,height:frames[0].h});
          if(!neutral?.lm?.every(Number.isFinite))throw Error('Invalid neutral');
          mask.setNeutral(neutral);
        } }); } catch (e) { err = String(e && e.message || e).slice(0, 160); return false; }
      const cv = H.canvas; el = G.document.createElement('canvas'); el.id = 'maskfacefx';
      el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;z-index:3;pointer-events:none';
      if (cv && cv.parentNode) cv.parentNode.insertBefore(el, cv.nextSibling); else G.document.body.appendChild(el);
      ctx = el.getContext('2d'); return true;
    }
    let compact = null, run = null, lastAt = -Infinity;
    function clearCompact(cut = false) {
      if (cut && run) { run = null; L.resetMoves(); }
      else if (compact) L.resetMoves(compact.received / 1000);
      else return;
      compact = null;
      ctx.clearRect(0, 0, el.width, el.height);
    }
    function apply(a) {
      const f = readFields(a);
      const stamp=a?.faceRestAt, fresh=Number.isSafeInteger(stamp) && Date.now()>=stamp && Date.now()-stamp<4000;
      if ((f.on || fresh) && !make()) return;
      if (!f.on || fresh || a?.camMode || a?.on === false) clearCompact(true);
      L?.host(a?.fitHost);
      if (fresh && L && L.stats().request!==stamp && a.faceCancelAt!==stamp)L.rest(performance.now()/1000,stamp);
      if (a?.faceCancelAt)L?.cancel(a.faceCancelAt);
      if (L) L.setSens(f.sens);
      if (on !== f.on) { on = f.on; if (el) { el.style.display = on ? 'block' : 'none'; if (!on) ctx.clearRect(0, 0, el.width, el.height); } if (!on && G.VTSkinMask) G.VTSkinMask.levels = null; }
    }
    function face(f) { if (!L) return; if (f?.lm) clearCompact(true); const t = performance.now() / 1000; if (!on && !L.expire(t)) return; L.step(t, f && f.lm ? f : null); if (on && G.VTSkinMask) G.VTSkinMask.levels = skinLevels(L.levels()); }
    function frame(drew, p) {
      const fitting = L?.expire(performance.now()/1000);
      if (!on || !L || !el || !drew) { clearCompact(); return; }
      const cv = H.canvas, m = H.mask && H.mask(); if (!cv || !m) { clearCompact(); return; }
      if (!p) clearCompact();
      if (el.width !== cv.width || el.height !== cv.height) { el.width = cv.width; el.height = cv.height; }
      const t = performance.now() / 1000, dt = Math.min(0.1, Math.max(0, t - (tPrev || t))); tPrev = t;
      const mirror = !!H.mirror?.();
      let h = null; try { h = p ? m.displayedHead?.({ mirror }) : m.headState?.({ mirror }); } catch (e) { h = null; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, el.width, el.height);
      const A = h && h.ok !== false ? anchors(h, el.width / Math.max(1, cv.clientWidth || el.width), el.width, el.height) : null;
      if (p) {
        if (!A || !h.ok || fitting || p.chewing || p.style !== m.currentStyle?.()) {
          clearCompact(); return;
        }
        // Redraw existing artwork at display rate, advance holds only on a
        // newly drawn exposure. Never bridge a cut or stale measurement.
        if (p.at > lastAt) {
          const owner = p.run + '/' + p.moveOwner;
          if (owner !== run) {
            run = owner; L.resetMoves();
            if (G.VTSkinMask) G.VTSkinMask.levels = null;
          } else if (compact && p.at - lastAt > 210) clearCompact();
          compact = p; lastAt = p.at;
          L.scores(t, p, G.VTMaskWire.BS_NAMES, mirror);
        }
        if (p !== compact) return;
      }
      if (A) { try { L.draw(ctx, t, dt, A); } catch (e) { err = String(e && e.message || e).slice(0, 160); } }
    }
    return { apply, face, frame, clearCompact, stats: () => (L ? Object.assign(L.stats(), { on, err }) : { on, err }) };
  }
  /** face-moves levels -> what the Hatter skin reads (VTSkinMask.levels: `tongue` pushes its tongue out) */
  function skinLevels(lv) { const v = lv || {}; return Object.assign({}, v, { tongue: Math.max(0, Math.min(1, v.tongueOut || 0)) }); }
  return { readFields, sensMap, anchors, create, attach, skinLevels, PTS, SENS_MIN, SENS_MAX };
});
