// HOST BOSS (Show 3.1 playtest fix, 18 Dec): the boss fight and its attacks on a 3D or classic host.
//
// Until now the fight existed for the Mask (drawn by mask/mask-v8.js on the Mask's own face) and for Face Cam (drawn by
// js/v9/boss-cam.js on his real face). With Melanie, the Scientist or Ryo on stage there was no fight at all.
//
// Nothing of the fight is rewritten here. This file runs the SAME director (js/v8-show.js) and the SAME engine
// (js/v8/boss-engine.js) in its camera-mode setting, and draws the SAME layer as Face Cam (js/v9/boss-cam.js: bars,
// missiles with the viewers' pictures, cracks round the head, swat, palm blast, face laser, mouth missiles, the hyper
// beam, intro and ending) on a see-through canvas of its own, #hostboss, over the host's picture. What changes is the
// ANCHOR: instead of his tracked real face, every frame the host's own joints are projected through the host's camera
// (RV_Eyes / RV_Crown / RV_Chin / RV_Mouth, the eye joints, the hand joints; the classic hosts: the measured face of
// js/avatar.js). So the laser leaves the host's eyes, the missiles and the beam leave the host's mouth, the bars sit
// over the host's hat or ears, and his tracked hands are mapped onto the host's hands.
//
// Layers, back to front: #hostworld (world) -> #stage (host) -> hand fire -> #hostboss (this) -> gifts, HUD, names.
// Nothing here opens a camera, reads landmarks of its own or asks for a gift. Nothing is made until a fight or a move.
(function (root) {
  'use strict';
  const doc = root.document;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const t0 = root.performance.now(), clock = () => (root.performance.now() - t0) / 1000;
  const HAND_MOVES = ['swat', 'blast', 'laser'], MOUTH_MOVES = ['mouth', 'hyper'];
  const HOLD = 3.6;      // seconds a free hyper beam and its afterglow stay drawn (boss-cam's own time, with a little over)

  /** pure: a host is on stage and the puppet show is not switched off for it */
  function wanted(a) {
    if (!a || a.on !== true || a.mask === true) return null;
    const v = a.hostV8;
    if (!v || typeof v !== 'object' || v.on === false) return null;
    return v;
  }
  /**
   * pure: the layer's anchor (what js/v9/boss-cam.js draws round) from projected points of the host, page pixels:
   * eye (middle of the eye line), crown, chin; optional mouth, top (hat / ears), eyes [[x, y], [x, y]].
   * Head units: x to the host's left of picture, y up the head, as boss-cam's `proj` wants them.
   */
  function anchorFrom(p, W, H) {
    if (!p || !p.eye || !p.crown || !p.chin) return null;
    const ax = p.crown[0] - p.chin[0], ay = p.crown[1] - p.chin[1], len = Math.hypot(ax, ay);
    if (!(len >= 12) || !(len < 4 * Math.max(W, H))) return null;
    const ux = ax / len, uy = ay / len, rx = -uy, ry = ux;      // up the head, and to its right on the page
    const U = len / 3.1, X = p.eye[0] + ux * -0.1 * U, Y = p.eye[1] + uy * -0.1 * U;
    const proj = (q) => [X + U * (rx * q[0] + ux * q[1]), Y + U * (ry * q[0] + uy * q[1])];
    const mouth = p.mouth || proj([0, -0.62, 0.5]);
    const iris = p.eyes && p.eyes[0] && p.eyes[1] ? [p.eyes[0], p.eyes[1]] : [proj([-0.4, 0.1, 0.5]), proj([0.4, 0.1, 0.5])];
    const top = Math.min(p.top ? p.top[1] : 1e9, p.crown[1]) - 0.35 * U;
    return { x: X, y: Y, unit: U, R: [rx, ux, 0, -ry, -uy, 0, 0, 0, 1], rx: U * 1.2, ry: U * 1.55, top, proj, HC: [0, 0, 0], W, H, sx: 1, mouth, iris, zones: [], clearK: () => 1, safe: (q) => q };
  }
  /** pure: his tracked hand (picture space, 0..1) onto the page, relative to his tracked face and scaled to the host's head */
  function handMap(face, A, W, H) {
    if (face && A && face.w > 0.02) {
      const k = (A.rx * 2) / face.w;      // host face width over tracked face width (page px per picture unit)
      return { to: (u, v) => [A.x + (u - face.x) * k, A.y + (v - face.y) * k * face.aspect], ph: k * face.aspect };
    }
    return { to: (u, v) => [u * W, v * H], ph: H };
  }

  const S = {
    want: null, show: null, bc: null, bh: null, g: null, el: null, ctx: null, on: false, A: null, lastA: 0,
    face: null, hr: null, hrAt: -9, status: null, beat: 0, actx: null, out: null, sounds: true, cfgKey: '', error: '', draws: 0, ms: 0, pics: new Map(),
  };
  // the Mask the director thinks it talks to: there is none here (camera-mode setting), every call is a quiet no
  const SHIM = new Proxy({ clock, v8: () => null, hud: () => null }, { get: (o, k) => (k in o ? o[k] : () => false) });

  function prepareCamera(){
    if(!S.bc)S.bc=root.VTBossCam.create({avatarOf:()=>null,parallelOnly:true});
    return S.bc;
  }
  let warming=false,warmed=false,warmSteps=0;
  function scheduleWarm(){
    if(warming||warmed||warmSteps>=150||S.show||!S.want||!root.requestIdleCallback||!root.VTBossCam||!root.VTHyperFx)return;
    warming=true;
    root.requestIdleCallback(()=>{
      warming=false;
      if(!S.want||S.show)return;
      try{warmSteps++;warmed=prepareCamera().warmPlasma();}
      catch{warmed=true;}
      if(!warmed)scheduleWarm();
    });
  }
  function make() {
    if (S.show || !root.VTShow || !root.VTBoss || !root.VTBossCam || !doc) return !!S.show;
    try {
      const W = root.VTMaskWire;
      S.show = root.VTShow.create({ mask: SHIM, engines: { VTBoss: root.VTBoss, VTFaceTriggers: root.VTFaceTriggers, VTVotes: root.VTVotes, VTHandPuppets: root.VTHandPuppets, VTVotePool: root.VTVotePool, VTSongNext: root.VTSongNext },
        bsNames: (W && W.BS_NAMES) || [], seed: (Date.now() & 0x7fffffff) || 1, pictureOf: null, bossParams: root.__v8BossParams || root.VTBoss.SHOW || null });
      prepareCamera();
      S.bh = root.VTBossHands ? root.VTBossHands.create() : null;
      S.g = root.VTHandGestures ? root.VTHandGestures.create() : null;
      const el = doc.createElement('canvas');
      el.id = 'hostboss'; el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;z-index:3';
      doc.body.appendChild(el);
      S.el = el; S.ctx = el.getContext('2d'); S.cfgKey = '';
      settings();
    } catch (e) { S.error = String(e && e.message ? e.message : e).slice(0, 160); S.show = null; }
    return !!S.show;
  }
  function settings() {
    const v = S.want; if (!S.show || !v) return;
    const key = JSON.stringify(v);
    if (key === S.cfgKey) return;
    S.cfgKey = key;
    // camera-mode setting: the fight is drawn by boss-cam, the Mask's puppet moves, votes and chat moves rest
    S.show.settings({ on: true, chat: false, hands: false, rand: false, swap: false, orbit: false, fightSong: v.fightSong !== false, handMoves: v.handMoves !== false, cam: true, viz: false });
    try { S.bc.setBars(v.bars || 0); } catch (e) { /* its own place */ }
  }
  function size() {
    const dpr = root.devicePixelRatio || 1;
    const w = Math.max(2, Math.round((root.innerWidth || 1080) * dpr)), h = Math.max(2, Math.round((root.innerHeight || 1920) * dpr));
    const k = Math.min(1, 720 / Math.min(w, h), 1280 / Math.max(w, h));
    return [Math.max(2, Math.round(w * k / 2) * 2), Math.max(2, Math.round(h * k / 2) * 2)];
  }
  /** pure: his mouth as a point of the head joint, from the measured face picture (face-data.json). It lies on the skin, so it stays
   *  on his lips when the head turns; the point under the eye line inside the head slid onto his cheek. null: not measured */
  function mouthLocal(d) {
    const z = d && d.mouthZones && (d.mouthZones.shout || d.mouthZones.talk || Object.values(d.mouthZones)[0]), A = d && d.faceAxesInHead, c = d && d.centreHead, r = d && d.depthRange;
    if (!z || !A || !A.x || !A.y || !A.z || !c || !r || !(d.side > 0)) return null;
    const u = (z[0] / 1024 - 0.5) * d.side, v = (0.5 - z[1] / 1024) * d.side, w = r[1] * 0.7, q = [0, 1, 2].map((i) => c[i] + A.x[i] * u + A.y[i] * v + A.z[i] * w);
    return q.every(Number.isFinite) ? q : null;
  }
  /** the host's joints on the layer (page pixels of the layer's own size) */
  function points(hero, scene, B, W, H) {
    const tm = scene.getTransformMatrix(), vp = scene.activeCamera.viewport.toGlobal(W, H), I = B.Matrix.IdentityReadOnly || B.Matrix.Identity();
    const at = (v) => { const q = B.Vector3.Project(v, I, tm, vp); return Number.isFinite(q.x + q.y + q.z) && q.z >= 0 && q.z <= 1 ? [q.x, q.y] : null; };
    const node = (name) => { const n = hero.node(name); if (!n) return null; n.computeWorldMatrix(true); return at(n.getAbsolutePosition()); };
    let p;
    if (hero.node('RV_Eyes') && hero.node('RV_Crown') && hero.node('RV_Chin')) {
      p = { eye: node('RV_Eyes'), crown: node('RV_Crown'), chin: node('RV_Chin'), mouth: node('RV_Mouth'), top: node('RV_Top') };
      const l = node('LeftEye'), r = node('RightEye'); if (l && r) p.eyes = l[0] < r[0] ? [l, r] : [r, l];
    } else if (hero.anchor && hero.faceLocal && hero.nodes && hero.nodes.length) {
      // the classic hosts: the measured face (js/avatar.js measureFace) rides on the head joint
      const head = hero.nodes[hero.nodes.length - 1], m = head.computeWorldMatrix(true), a = hero.anchor;
      const eye = B.Vector3.TransformCoordinates(hero.faceLocal, m);
      const inv = S.inv || (S.inv = new B.Matrix()); hero.root.computeWorldMatrix(true);
      // the measured face is in scene units of the moment the host was loaded: only a LATER change of the model's size scales it
      const now = Math.abs(hero.root.absoluteScaling ? hero.root.absoluteScaling.y : 1) || 1;
      if (!(hero.__bossScale0 > 0)) hero.__bossScale0 = now;
      const s = now / hero.__bossScale0;
      const up = B.Vector3.TransformNormal(new B.Vector3(0, 1, 0), m); up.normalize();
      // the head joint's own "up" is not always the model's: take whichever of its axes points up the page most
      const axes = [new B.Vector3(1, 0, 0), new B.Vector3(0, 1, 0), new B.Vector3(0, 0, 1)].map((v) => B.Vector3.TransformNormal(v, m).normalize());
      let best = axes[1], by = -1; for (const v of axes) for (const sgn of [1, -1]) { const y = v.y * sgn; if (y > by) { by = y; best = sgn > 0 ? v : v.scale(-1); } }
      const off = (d) => at(eye.add(best.scale(d * s)));
      p = { eye: at(eye), crown: off(a.crown - a.eye), chin: off(a.chin - a.eye), mouth: (() => { const q = mouthLocal(hero.face && hero.face.data); return q && at(B.Vector3.TransformCoordinates(new B.Vector3(q[0], q[1], q[2]), m)); })() || off((a.chin - a.eye) * 0.76) };      // (0.6 sat under the nose: the beam came out of it)
      void inv; void up;
    } else return null;
    const hands = {};
    for (const side of ['l', 'r']) { const n = hero.body && hero.body.hands && hero.body.hands[side] && hero.body.hands[side].node; if (n) { n.computeWorldMatrix(true); hands[side] = at(n.getAbsolutePosition()); } }
    p.hands = hands;
    return p;
  }
  function sound(cues, t) {
    if (!cues.length || !S.sounds || !root.VTMaskSfx || root.VTBoot?.MANUAL) return;
    try {
      if (!S.actx) { S.actx = new (root.AudioContext || root.webkitAudioContext)(); S.out = S.actx.createGain(); S.out.gain.value = 0.9; S.out.connect(S.actx.destination); }
      if (S.actx.state === 'suspended') S.actx.resume();
      root.VTMaskSfx.schedule(S.actx, S.out, cues.map((c) => ({ ...c, t: c.t - t })), S.actx.currentTime + 0.02);
    } catch (e) { /* the fight goes on silently */ }
  }
  function hide() { if (S.on) { S.on = false; if (S.el) S.el.style.display = 'none'; } }

  const api = {
    wanted, anchorFrom, handMap, mouthLocal,
    /** the bars' plate on the page, 720 x 1280, or null: what falls out of the sky passes behind it */
    plate() { const b = S.on && S.bc && S.bc.plate && S.bc.plate(); if (!b || !S.el) return null; const x = 720 / S.el.width, y = 1280 / S.el.height; return { x: b.x * x, y: b.y * y, w: b.w * x, h: b.h * y }; },
    /** js/avatar.js apply(): every avatar message */
    configure(a) {
      if (root.VTShow?.FIGHT) root.VTShow.FIGHT.carry = true;      // a fight goes on when the look changes (js/v8-show.js)
      const was = S.want; S.want = wanted(a); S.sounds = !a || a.sounds !== false;
      if (!S.want) { if (was && S.show) { try { if (a && a.on === true && a.mask !== true) S.show.cmd({ action: 'stop' }, clock()); S.cfgKey = ''; } catch (e) { /* idle */ } } hide(); return; }
      if (S.show) settings(); else scheduleWarm();
    },
    /** js/mask-page.js Boot.onAny: the window's commands, the viewers' events and his hands, while a host is on stage */
    message(m) {
      if (!S.want || !m) return false;
      if (m.t === 'v8-cmd') {
        const fightish = m.action === 'fight' || m.action === 'stop' || HAND_MOVES.includes(m.name) || MOUTH_MOVES.includes(m.name) || HAND_MOVES.includes(m.action) || MOUTH_MOVES.includes(m.action);
        if (!fightish || !make()) return false;
        try { return !!S.show.cmd(m, clock()); } catch (e) { return false; }
      }
      if (!S.show) return false;
      const t = clock();
      if (m.t === 'mask-event' && m.e && ['gift', 'like', 'comment', 'follow', 'share'].includes(m.e.type) && S.show.boss && S.show.boss.phase === 'fight') { try { S.show.event(m.e, t); } catch (e) { /* one event lost */ } return true; }
      if (m.t === 'v8-hands' && Array.isArray(m.hands) && S.bh && S.g && S.A) {
        const aspect = m.w && m.h ? m.w / m.h : 0.5625, bs = S.show.state.bs, map = handMap(S.face, S.A, S.el.width, S.el.height);
        try {
          const g = S.g.step(t, m.hands.slice(0, 2), { aspect });
          const r = S.bh.step(t, g, { fight: S.show.boss && S.show.boss.phase === 'fight' && S.want.handMoves !== false, aspect, map: map.to, ph: map.ph, missiles: S.bc.missiles(), canBlast: bs ? bs.moves.special.ready.blast : true, canLaser: bs ? bs.moves.special.ready.laser : true });
          for (const x of r.acts) S.show.cmd(x.action === 'swat' ? { action: 'swat', id: x.id, dir: [x.dir[0], -x.dir[1]], back: x.back } : x, t);
          S.hr = r; S.hrAt = t;
        } catch (e) { /* the next hands */ }
      }
      return false;
    },
    /** js/mask-page.js Boot.onBinary: the tracker's raw face (the fight's face moves; where his face is in his picture) */
    face(f) {
      if (!S.show || !S.want) return;
      try { S.show.face(f, clock()); } catch (e) { /* the next face */ }
      const lm = f && f.lm;
      if (lm && lm.length >= 455 * 3) { const w = Math.abs(lm[454 * 3] - lm[234 * 3]); S.face = { x: lm[168 * 3], y: lm[168 * 3 + 1], w, aspect: (f.h || 1280) / (f.w || 720) }; } else if (f && !f.lm) S.face = null;
    },
    /** js/mask-page.js onAudio: the music's pulse for the beam */
    audio(m) { if (m && Array.isArray(m.f)) S.beat = Math.max(S.beat, clamp(Math.max(Number(m.f[3]) || 0, Number(m.f[4]) || 0), 0, 1)); },
    /** js/avatar.js tick(): after the host has been posed and drawn */
    frame(hero, scene, B) {
      if (S.want && !S.show && root.VTShow?.fightWaiting?.()) make();      // a fight that began on the Mask
      if (!S.want || !S.show || !hero || !scene || !scene.activeCamera) { hide(); return false; }
      const b = root.performance.now(), t = clock();
      let st = null;
      try { st = S.show.step(t); S.show.takeActs(); } catch (e) { S.error = String(e && e.message ? e.message : e).slice(0, 160); }
      S.status = st; S.beat *= 0.86; S.stepAt = b;          // REVIEW-R2 R2-1: the stage treats a fight not stepped for 2 s as over
      const bs = S.show.state.bs, hy = bs && bs.v9 && bs.v9.hyper ? bs.v9.hyper : null;
      const live = !!(bs && (bs.phase !== 'idle' || (hy && (hy.charging || (hy.firedAge >= 0 && hy.firedAge < HOLD)))));
      if (!live && !S.on && S.bc.warmed()) return false;      // nothing to draw and nothing left to warm: nothing is paid
      const el = S.el, [W, H] = size();
      if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
      let A = null; try { A = anchorFrom(points(hero, scene, B, W, H), W, H); } catch (e) { A = null; }
      if (A) { S.A = A; S.lastA = t; } else if (t - S.lastA > 1.5) S.A = null;      // the head out of the picture for a moment: where it was
      if (!S.A) { hide(); return false; }
      const hr = S.hr && t - S.hrAt < 0.5 ? S.hr : null;
      if (hr && A && A.hands) { /* (the anchor carries no hands; see below) */ }
      S.bc.state(live ? bs : null); S.bc.beat(S.beat > 0.02 ? S.beat : null); S.bc.hands(hr);
      if (live !== S.on) { S.on = live; el.style.display = live ? 'block' : 'none'; }
      const c = S.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
      try { S.bc.draw(c, S.A, t, 1); S.draws++; } catch (e) { S.error = String(e && e.message ? e.message : e).slice(0, 160); }
      const cues = S.bc.takeCues(); if (live) sound(cues, t);
      S.ms += (root.performance.now() - b - S.ms) * 0.05;
      return live;
    },
    /** the small picture's layer (js/avatar.js), or null */
    layer: () => (S.on && S.el ? { canvas: S.el, mirror: false } : null),
    /** what the window shows on its buttons: the same shape as the Mask's `v8` report */
    status() { return S.want && S.status ? { ...S.status, theme: root.RVBossTheme?.state?.(), host: true, error: S.error || undefined } : null; },
    _state: S, _clock: clock,
  };
  root.RVHostBoss = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
