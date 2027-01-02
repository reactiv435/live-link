// Face Cam. Cosmetic expressions use measured landmark lighting in
// rv28-camera.js. Only an intentional power creates a particle pass.
//   const fx = VTFaceCamFx.create({ tint });                   // tint: { hot, body, edge } [r, g, b] 0..255 (default crimson / chrome)
//   fx.face(lm, to, W, H, mat)      each face frame: lm = 478 x 3 (0..1 of the tracked picture), to(u, v) -> [x, y] page px (camera
//                                   mode's mapper: its crop, flip, nudge), the page's size, the head matrix (only for how far he turns)
//   fx.event(e)                     an event of face-cam.js step(): { gesture, fx, phase, t, k }
//   fx.levels(levels, talking)      face-cam.js step()'s levels: a held gesture keeps its effect on; a charge shows
//   fx.draw(ctx,t,au,{pulse})        pulse follows a visible power only
//   fx.clear()                       release all effects on loss or route change
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceCamFx = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), clamp01 = (v) => clamp(v, 0, 1);
  const ss = (a, b, v) => { const x = clamp01((v - a) / (b - a)); return x * x * (3 - 2 * x); };
  const SECS={fireBreath:1.4,laserEyes:1.6,smileLight:1.35,sparkleTears:2.65,halo:2.4,wow:1.4};
  const HOLDS={fireBreath:'roar',smileLight:'smile',sparkleTears:'sad',halo:'browsUp',wow:'wideEyes'};
  const DEF_TINT = { hot: [255, 246, 236], body: [255, 34, 30], deep: [150, 6, 10], chrome: [222, 220, 216], ember: [255, 128, 40] };

  let MAKE = null;      // tests: a fake canvas maker (create({ canvas }))
  function canvas(w, h) {
    if (MAKE) return MAKE(w, h);
    if (root.OffscreenCanvas) return new root.OffscreenCanvas(w, h);
    if (root.document) { const c = root.document.createElement('canvas'); c.width = w; c.height = h; return c; }
    return null;
  }
  /** a soft round light sprite: white core -> colour -> nothing (made once per colour) */
  function sprite(rgb, core) {
    const c = canvas(64, 64); if (!c) return null; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    const [r, gg, b] = rgb, k = core === undefined ? 0.55 : core;
    gr.addColorStop(0, `rgba(255,${Math.round(240 + 15 * k)},${Math.round(225 + 30 * k)},1)`);
    gr.addColorStop(0.16 * (1 + k), `rgba(${r},${gg},${b},0.85)`);
    gr.addColorStop(0.55, `rgba(${r},${gg},${b},0.22)`);
    gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
  }
  function flameFrames() {
    const out = [];
    for (let i = 0; i < 8; i++) {
      const c = canvas(64, 96); if (!c) return null; const g = c.getContext('2d'); g.globalCompositeOperation = 'lighter';
      const ph = i / 8 * TAU, wob = Math.sin(ph) * 7, wob2 = Math.sin(ph * 2 + 1) * 4;
      const tear = (cx, base, tipX, tipY, r, stops) => {
        const gr = g.createRadialGradient(cx, base - r * 0.4, 0, cx, base - r * 0.6, (base - tipY) * 0.95);
        for (const [o2, col] of stops) gr.addColorStop(o2, col);
        g.fillStyle = gr; g.beginPath(); g.moveTo(cx - r, base - r * 0.2);
        g.bezierCurveTo(cx - r * 1.05, base - r * 1.6, tipX - r * 0.35, tipY + (base - tipY) * 0.35, tipX, tipY);
        g.bezierCurveTo(tipX + r * 0.35, tipY + (base - tipY) * 0.35, cx + r * 1.05, base - r * 1.6, cx + r, base - r * 0.2);
        g.arc(cx, base - r * 0.2, r, 0, Math.PI); g.closePath(); g.fill();
      };
      const body = [[0, 'rgba(255,250,235,1)'], [0.22, 'rgba(255,190,90,0.95)'], [0.5, 'rgba(255,50,24,0.75)'], [0.8, 'rgba(160,8,10,0.35)'], [1, 'rgba(90,0,0,0)']];
      tear(32, 84, 32 + wob, 6 + Math.abs(wob2), 17, body);
      tear(20, 80, 12 + wob2, 30 + 6 * Math.sin(ph + 2), 8, body);      // the side tongues
      tear(44, 80, 52 - wob2, 28 + 6 * Math.cos(ph + 1), 8, body);
      tear(32, 84, 32 + wob * 0.5, 40, 8, [[0, 'rgba(255,255,250,1)'], [0.6, 'rgba(255,230,190,0.6)'], [1, 'rgba(255,200,150,0)']]);      // the hot core
      out.push(c);
    }
    return out;
  }
  /** a spark shard: a thin hot streak (drawn stretched along its flight) */
  function shard() {
    const c = canvas(64, 12); if (!c) return null; const g = c.getContext('2d');
    const gr = g.createRadialGradient(40, 6, 0, 40, 6, 30); gr.addColorStop(0, 'rgba(255,255,250,1)'); gr.addColorStop(0.3, 'rgba(255,150,90,0.9)'); gr.addColorStop(1, 'rgba(255,30,24,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(36, 6, 30, 5, 0, 0, TAU); g.fill(); return c;
  }
  function create(opts) {
    const o = opts || {}, T = Object.assign({}, DEF_TINT, o.tint || {});
    if (o.canvas) MAKE = o.canvas;
    const SP = {};      // sprites, made on first draw (a page with no canvas has none: the tests run the logic only)
    const S = { A: null, live: [], parts: [], held: {}, charge: 0, talking: false, fxc: null, bl: null, n: 0, lastT: null, rnd: 1234567 };
    const rnd = () => { S.rnd = (S.rnd * 1664525 + 1013904223) >>> 0; return S.rnd / 4294967296; };

    // ---------------------------------------------------------------- where everything sits on his face
    function face(lm, to, W, H, mat) {
      if (!lm || lm.length < 468 * 3) { clear(); return null; }
      const map = typeof to === 'function' ? to : (u, v) => [u * W, v * H];
      const P = (i) => map(lm[i * 3], lm[i * 3 + 1]);
      const avg = (ids) => { let x = 0, y = 0; for (const i of ids) { const p = P(i); x += p[0]; y += p[1]; } return [x / ids.length, y / ids.length]; };
      const iris = lm.length >= 474 * 3;
      // eyeBlinkLeft is the eye on the 263 side (iris 473), eyeBlinkRight the 33 side (iris 468): measured on his recording
      const eyeL = iris ? P(473) : avg([362, 263, 386, 374]), eyeR = iris ? P(468) : avg([33, 133, 159, 145]);
      const cL = P(263), cR = P(33), unit = Math.max(6, Math.hypot(cL[0] - cR[0], cL[1] - cR[1]));
      const chin = P(152), brow = P(10);
      let ux = brow[0] - chin[0], uy = brow[1] - chin[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;      // "up" on his face, on the page
      const rx = -uy, ry = ux;                                       // "his right-hand side on the page" (perpendicular)
      const mouth = avg([13, 14]), nose = P(1), mid = avg([234, 454]);
      const fwd = [(nose[0] - mid[0]) / unit, (nose[1] - mid[1]) / unit];      // the nose's lead over the cheeks: where his face points
      let yaw = 0, pitch = 0;
      if (mat && mat.length >= 16) { yaw = Math.atan2(mat[8], mat[10]); pitch = Math.asin(clamp(-mat[9], -1, 1)); }
      const top = [brow[0] + ux * unit * 0.55, brow[1] + uy * unit * 0.55];
      const p0 = P(13), p1 = P(14), open = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) / unit;
      S.A = { lm, to:map,
        eyeL, eyeR, unit, up: [ux, uy], side: [rx, ry], mouth, open, mouthW: Math.hypot(P(61)[0] - P(291)[0], P(61)[1] - P(291)[1]),
        lidL: P(374), lidR: P(145), cheekL: P(425), cheekR: P(205), hornL: P(332), hornR: P(103), brow, top, chin, fwd, yaw, pitch,
        roll: Math.atan2(ry, rx), W: W || 1080, H: H || 1920,
      };
      return S.A;
    }

    // ---------------------------------------------------------------- what fires
    function clear(){
      S.live.length=S.parts.length=0;S.held={};S.charge=0;S.lastT=null;S.A=null;S.talking=false;
    }
    function event(e) {
      if(!e || !Object.prototype.hasOwnProperty.call(SECS,e.fx))return;
      if(e.phase==='end'){
        for(const q of S.live)if(q.gesture===e.gesture&&q.heldAt!==undefined)q.release=true;
        return;
      }
      if (e.phase === 'start' && e.fx === 'laserEyes') { S.charge = 0.01; return; }
      if (e.phase === 'cancel') { if (e.fx === 'laserEyes') S.charge = 0; return; }
      if (e.phase !== 'fire') return;
      if (e.fx === 'laserEyes') S.charge = 0;
      const side = e.gesture === 'winkLeft' ? 'L' : e.gesture === 'winkRight' ? 'R' : '';
      S.live.push({ fx: e.fx, gesture: e.gesture, side, t0: null, secs: SECS[e.fx] || 1.2, seed: rnd() * 1000 });
      if (S.live.length > 24) S.live.splice(0, S.live.length - 24);
    }
    function levels(lv, talking) { S.held = lv || {}; S.talking = !!talking; if (lv && lv.longBlink > 0 && S.charge > 0) S.charge = lv.longBlink; }

    // ---------------------------------------------------------------- particles (moved in page px, sized in his units)
    function emit(x, y, vx, vy, life, size, kind, drag, lift) {
      if (S.parts.length > 900) return;
      S.parts.push({ x, y, vx, vy, life, age: 0, size, kind, drag: drag || 0, lift: lift || 0, spin: rnd() * TAU });
    }
    function stepParts(dt) {
      let n = 0;
      for (const p of S.parts) {
        p.age += dt; if (p.age >= p.life) continue;
        const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.lift * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        S.parts[n++] = p;
      }
      S.parts.length = n;
    }

    // ---------------------------------------------------------------- drawing helpers (g: the effects canvas, additive)
    function blob(g, img, x, y, r, a) { if (!img || !(a > 0.004) || !(r > 0.3)) return; g.globalAlpha = Math.min(1, a); g.drawImage(img, x - r, y - r, 2 * r, 2 * r); }
    function fireCol(k) {      // particle age 0..1 -> the fire's sprite (white-hot -> orange -> crimson -> deep)
      return k < 0.12 ? SP.hot : k < 0.35 ? SP.ember : k < 0.7 ? SP.body : SP.deep;
    }
    const DRAW = {
      fireBreath(g, A, e, age, k, dt) {
        // An intentional breath has forward motion from the lips only.
        const u = A.unit, open = clamp((A.open - 0.05) / 0.3, 0.35, 1.2), m = A.mouth;
        let dx = -A.up[0] * 0.75 + A.fwd[0] * 2.2, dy = -A.up[1] * 0.75 + A.fwd[1] * 2.2; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        const rate = 120 * k * open;
        for (let i = 0, n = Math.floor(rate * dt + rnd()); i < n; i++) {
          const a = (rnd() - 0.5) * 0.6, sp = u * (5 + 4 * rnd()), c = Math.cos(a), sn = Math.sin(a);
          emit(m[0] + (rnd() - 0.5) * u * 0.25, m[1] + (rnd() - 0.5) * u * 0.12, (dx * c - dy * sn) * sp, (dx * sn + dy * c) * sp, 0.5 + 0.3 * rnd(), u * (0.28 + 0.18 * rnd()), 0, 1.6, u * 9);
          if (rnd() < 0.35) emit(m[0], m[1], (dx * c - dy * sn) * sp * 1.4, (dx * sn + dy * c) * sp * 1.4, 0.4, u * 0.08, 1, 1, u * 4);
        }
        blob(g, SP.hot, m[0], m[1], u * (0.5 + 0.25 * open) * (0.96 + .04 * Math.sin(age * 7.1)), 0.95 * k);
        blob(g, SP.body, m[0], m[1], u * 1.7, 0.55 * k);
        return 3;
      },
      laserEyes(g, A, e, age, k) {
        // A deliberate eye power fans along the measured head direction.
        const u=A.unit,flick=.96+.04*Math.sin(age*5.7),grow=ss(0,.14,age);
        const lat = A.fwd[0] * A.side[0] + A.fwd[1] * A.side[1];
        let n = 0;
        for (const [eye, sgn] of [[A.eyeL, 1], [A.eyeR, -1]]) {
          const sx = lat * 2.5 + sgn * 0.35;
          let dx = A.side[0] * sx + A.up[0] * 0.08, dy = A.side[1] * sx + A.up[1] * 0.08; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
          const nx = -dy, ny = dx, len = u * 9 * grow, w0 = u * 0.12, w1 = u * 2.6 * grow;
          const P = (d, w) => [eye[0] + dx * d + nx * w, eye[1] + dy * d + ny * w];
          // the cone (two layers: a wide crimson body, a hot inner core), fading toward us
          for (const [wm, stops] of [[1, [[0, 'rgba(255,200,180,0.9)'], [0.35, 'rgba(255,40,30,0.55)'], [1, 'rgba(255,20,24,0)']]], [0.3, [[0, 'rgba(255,255,250,1)'], [0.5, 'rgba(255,150,120,0.7)'], [1, 'rgba(255,60,40,0)']]]]) {
            const a0 = P(0, w0 * wm), b0 = P(0, -w0 * wm), a1 = P(len, w1 * wm), b1 = P(len, -w1 * wm);
            const gr = g.createLinearGradient(eye[0], eye[1], eye[0] + dx * len, eye[1] + dy * len); for (const [o2, c] of stops) gr.addColorStop(o2, c);
            g.globalAlpha = k * flick; g.fillStyle = gr; g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); g.lineTo(b0[0], b0[1]); g.closePath(); g.fill();
          }
          blob(g,SP.body,eye[0],eye[1],u*.68,.72*k);
          blob(g,SP.hot,eye[0],eye[1],u*.18,k);
          n += 3;
        }
        return n;
      },
    };
    function drawParts(g) {
      for (const p of S.parts) {
        const k = p.age / p.life;
        if (p.kind === 0) {      // fire: a flipbook flame, its tip along its flight, played through as it ages; a soft colour body under it
          const a = (1 - k) * (k < 0.1 ? k * 10 : 1);
          blob(g, fireCol(k), p.x, p.y, p.size * (1.1 + 2 * k), a * 0.55);
          if (SP.flame && k < 0.8) { const fr = SP.flame[Math.floor(k * 8 + p.spin) & 7], sz = p.size * (1.6 + 2.4 * k); g.globalAlpha = a * 0.9; g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 2); g.drawImage(fr, -sz * 0.5, -sz * 0.9, sz, sz * 1.5); g.restore(); }
        } else if (p.kind === 1) {      // a spark: a shard stretched along its flight
          const v = Math.hypot(p.vx, p.vy), l = Math.max(p.size * 2, Math.min(p.size * 14, v * 0.035));
          if (SP.shard) { g.globalAlpha = 1 - k; g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(p.vy, p.vx)); g.drawImage(SP.shard, -l * 0.6, -p.size * 0.5, l, p.size); g.restore(); }
          else blob(g, SP.hot, p.x, p.y, p.size * (1 - 0.5 * k), 1 - k);
        }
      }
    }
    // Beat sync is confined to deliberate powers and their own envelope.
    const PULSE={alpha:.13,depth:.015,grow:.018};
    function edgePulse(g,W,H,au,gain){
      if (!au) return 0;
      const beat = clamp01(0.2 * (au.level || 0) + 0.8 * (au.kick || 0) + 0.2 * (au.beat || 0));
      if (beat < 0.05) return 0;
      const d = Math.min(W, H) * (PULSE.depth + PULSE.grow * beat), a = PULSE.alpha * beat * gain;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
      for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 0, d, 0, 0, W, d], [0, H, 0, H - d, 0, H - d, W, d], [0, 0, d, 0, 0, 0, d, H], [W, 0, W - d, 0, W - d, 0, d, H]]) {
        const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(255,24,28,${a.toFixed(3)})`); gr.addColorStop(1, 'rgba(255,24,28,0)');
        g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(rx, ry, rw, rh);
      }
      g.restore();
      return 1;
    }

    // Natural expressions use the same measured geometry as the Reactions
    // switch. No particle system, overlay texture or bloom buffer at rest.
    const lightKey={smileLight:'joy',wow:'wow',sparkleTears:'sad',halo:'rim'};
    function draw(ctx,t,au,opt) {
      const A=S.A,dt=S.lastT==null?1/60:clamp(t-S.lastT,0,.1);S.lastT=t;
      if(!A||!ctx){clear();return 0;}
      if(!S.live.length&&!S.parts.length&&!S.charge)return 0;
      const power=[],lights={joy:0,wow:0,sad:0,rim:0};
      let ageLight=0,keep=0,n=0,sideGain=0;
      const {reaction,boost}=root.RVRealCamera?.status?.()||{};
      for(const e of S.live){
        if(e.t0===null)e.t0=t;
        const age=Math.max(0,t-e.t0);
        const key=lightKey[e.fx];
        const canHold=HOLDS[e.fx]&&e.gesture!=='test'&&S.held[e.gesture]>=1;
        if(e.release!==undefined&&e.releaseAt===undefined)e.releaseAt=t;
        if(canHold&&e.releaseAt===undefined)e.heldAt=t;
        const tail=key==='sad' ? .52 : key ? .32 : .36;
        const end=e.releaseAt!==undefined?e.releaseAt+tail:
          e.heldAt!==undefined?e.heldAt+tail:e.t0+e.secs;
        if(t>=end)continue;
        S.live[keep++]=e;
        const gain=ss(0,key ? .17 : .09,age)*ss(0,tail,end-t);
        if(key){
          // Reactions already owns these same three expressions. A direct
          // preview or a host's deliberate alternate mapping is still allowed.
          if(reaction&&((e.gesture==='smile'&&key==='joy')||(e.gesture==='wideEyes'&&key==='wow')||
                        (e.gesture==='sad'&&key==='sad')))continue;
          if(gain>lights[key]){
            if(key==='sad'||!lights.sad)ageLight=age;
            lights[key]=gain;
          }
        }else if(DRAW[e.fx]){power.push([e,age,gain]);sideGain=Math.max(sideGain,gain);}
      }
      S.live.length=keep;
      if(Math.max(lights.joy,lights.wow,lights.sad,lights.rim)>.008)
        n+=root.RVRealCamera?.drawAccents?.(ctx,A,lights,ageLight,boost)?1:0;
      if(!power.length&&!S.parts.length&&!S.charge)return n;
      stepParts(dt);
      const W=ctx.canvas.width,H=ctx.canvas.height,opacity=ctx.globalAlpha;
      if(!SP.hot){
        SP.hot=sprite([255,236,220],1);SP.body=sprite(T.body);SP.deep=sprite(T.deep,0);
        SP.ember=sprite(T.ember);SP.flame=flameFrames();SP.shard=shard();
      }
      if(!S.fxc||S.fxc.width!==W||S.fxc.height!==H){
        S.fxc=canvas(W,H);S.bl=canvas(Math.max(1,W>>2),Math.max(1,H>>2));
      }
      if(!S.fxc||!S.bl)return n;
      const g=S.fxc.getContext('2d');
      g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';
      g.clearRect(0,0,W,H);g.globalCompositeOperation='lighter';
      if(S.charge>0){
        const q=clamp01(S.charge);
        for(const p of [A.eyeL,A.eyeR]){
          blob(g,SP.body,p[0],p[1],A.unit*(.10+.21*q),.58*q);
          blob(g,SP.hot,p[0],p[1],A.unit*.07*q,.8*q);
        }
        n++;
      }
      for(const [e,age,gain] of power){
        g.save();n+=DRAW[e.fx](g,A,e,age,gain,dt,au)||0;g.restore();
      }
      drawParts(g);n+=S.parts.length;
      if(opt?.pulse&&sideGain>.01)edgePulse(ctx,W,H,au,sideGain*opacity);
      if(!n)return 0;
      const b=S.bl.getContext('2d');b.setTransform(1,0,0,1,0,0);
      b.globalCompositeOperation='source-over';b.clearRect(0,0,S.bl.width,S.bl.height);
      b.filter='blur('+Math.max(2,Math.round(W/180))+'px)';
      b.drawImage(S.fxc,0,0,S.bl.width,S.bl.height);b.filter='none';
      ctx.save();root.RVRealCamera?.spareEyes?.(ctx,{lm:A.lm,to:A.to});      // Eye color off: the light starts at his lids
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.76*opacity;
      ctx.drawImage(S.bl,0,0,W,H);ctx.globalAlpha=opacity;ctx.drawImage(S.fxc,0,0);ctx.restore();
      S.n=n;return n;
    }
    return { clear, face, event, levels, draw, busy: () => S.live.length > 0 || S.parts.length > 0 || S.charge > 0, anchors: () => S.A, live: () => S.live.map((e) => e.fx), parts: () => S.parts.length };
  }
  return { create, SECS, HOLDS };
});
