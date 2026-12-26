// V9 JOURNEY on the avatar page (task J, Dec 4 2026): the Journey button and the three visuals' own buttons.
//
// WHO DECIDES WHAT: the VTuber window only says what he pressed (`journey: { mode: 'off' | 'journey' | 'visual', name, n }`
// in its `avatar` message; n goes up with every press). THIS page runs the Journey (js/v9/journey-engine.js), because the
// music is heard here (the PC's sound, OBS's, or his voice: the `mask-audio` messages) and a change must land on the drop
// in the very frame it is heard. What it is doing goes back to the window inside the Mask's answer (`journey` in
// VTMaskPage.status(), so in every avatar-ack): the deck lights its pads from that.
//
// HOW A CHANGE IS SHOWN: a visual in the face's place is, to the page, a face of its own (js/v9/face-tf-engine.js
// faceKey: 'mask:core+wormhole'). So a change is made the way every change of face is made: an `avatar` message goes in
// at the front door (VTBoot.route) carrying `maskVisual` and the transform that visual opens with (`faceTf`: the tear =
// portal, the burst = embers, ...); js/v9/face-tf-page.js holds it, plays the face-to-face transform, and lets it through
// at the swap point; here, right after it is delivered, the Mask is told which visual to draw (mask.visual, mask-live.js).
// No second transition system. With transforms off (?tf=0) every change is a cut, as every change of face is.
//
// This file sits in front of the transforms' gate (it loads after js/v9/face-tf-page.js and js/mask-page.js): every
// `avatar` message from the window passes here first and leaves with the visual that is on written into it, so a
// message about something else (a colour, a sign) never takes the visual away; a message that CHANGES THE FACE (another
// look, a hero, camera mode, off) ends the Journey and goes on without a visual = back to a face through its transform.
// The boss fight ends it too (asked five times a second). Kill switch: avatar.html?journey=0.
(function (root) {
  'use strict';
  const Boot = root.VTBoot, L = root.VTLogic, Eng = root.VTJourneyEngine, TF = root.VTFaceTf, JV = root.VTMaskJourney;
  const params = new URLSearchParams(root.location ? root.location.search : '');
  if (!Boot || !L || !Eng || !TF || !JV || typeof document === 'undefined' || params.get('journey') === '0') { root.VTJourneyPage = null; return; }
  const now = () => performance.now() / 1000;
  const WARM_AFTER = 4;    // s after the Mask is first up before the visuals are made in the background (one at a time, mask/v9/journey.js); ONLY once he has pressed Journey or a visual's pad in this page session (fix round 2: a page he never presses them on compiles nothing of the Journey's)
  const J = Eng.create({ order: JV.list() });
  const S = { first: true, cmd: '', raw: null, base: 'off', cur: null, own: null, kindOnce: '', want: null, hold: null, holdAt: 0, changes: 0, why: '', error: '', lastKind: '', ackAt: 0, fights: 0, pressed: false };
  const page = () => root.VTMaskPage || null;
  const maskOf = () => { const P = page(); try { return P && P.debug ? P.debug.mask : null; } catch (e) { return null; } };
  const stateOf = (n) => { const m = maskOf(); try { return m && typeof m.visualState === 'function' ? m.visualState(n) : 'fail'; } catch (e) { return 'fail'; } };
  // (fix round 1, I-1) 'wait' = still being made: the engine makes no change now, the face (or the visual that is on) stays
  const can = (n) => { const s = stateOf(n); return s === 'fail' ? false : s === 'wait' ? 'wait' : true; };
  const maskUp = (a) => !!(a && a.on && a.mask && !a.camMode);
  const fail = (where, e) => { S.error = where + ': ' + String(e && e.message ? e.message : e).slice(0, 140); };

  // a reload in the middle of a visual: the page starts from his face (the Journey itself is not kept over a reload)
  try {
    const i = Boot.initial; if (i && i.maskVisual) { delete i.maskVisual; const FT = root.VTFaceTfPage; if (FT && FT.debug && FT.debug.D) FT.debug.D.setCurrent(Boot.shown || i); }
  } catch (e) { fail('start', e); }

  // ---------------------------------------------------------------- what he pressed
  function command(c, ok, t) {
    const mode = c && typeof c.mode === 'string' ? c.mode : 'off', name = c && typeof c.name === 'string' ? c.name : '';
    ok = ok && !fightOn();      // the boss fight keeps his face
    if (mode === 'journey' || mode === 'visual') S.pressed = true;      // (fix round 2) from his first press on, the visuals may be made ahead
    if (mode === 'journey' && ok) {
      stateOf(JV.list()[0]);      // only the first is asked for now (never three at once); the next is made while this one is on
      J.start(t, JV.list()); S.why = 'journey';
    } else if (mode === 'visual' && ok && JV.has(name)) { stateOf(name); J.show(name, t); S.why = 'button'; }
    else { const a = J.stop('button'); if (a && !a.same) { S.kindOnce = JV.tfOf(S.cur); S.cur = null; S.changes++; } S.hold = null; S.why = 'off'; }
  }
  /** an `avatar` message on its way in: his command read, the visual that is on written into it */
  function stamp(m) {
    const t = now();
    let ok = false;
    if (!S.own) {
      const clean = { ...m }; delete clean.maskVisual;      // only this page says which visual is on
      S.raw = clean;
      const a = L.readAvatarMessage(clean), base = TF.faceKey(a), c = clean.journey && typeof clean.journey === 'object' ? clean.journey : null;
      const key = c ? [c.mode, c.name || '', Number(c.n) || 0].join('|') : '';
      ok = maskUp(a);
      if (S.first) { S.first = false; S.cmd = key; S.base = base; }      // the state the relay replays on a (re)load is not a press
      else {
        if (base !== S.base) {      // a face look pressed (another style, a hero, camera mode, off): the Journey ends, this message brings the face
          S.base = base;
          if (J.state(t).mode !== 'off') { J.stop('look'); S.cur = null; S.hold = null; S.why = 'look'; S.changes++; }
        }
        if (key !== S.cmd) { S.cmd = key; command(c, ok, t); }
      }
    } else ok = maskUp(L.readAvatarMessage(m));
    const out = { ...m }; delete out.maskVisual;
    if (S.cur && ok) out.maskVisual = S.cur;
    const kind = S.own ? S.own.kind : S.kindOnce;
    if (kind) { out.faceTf = kind; delete out.faceTfBeat; S.lastKind = kind; }      // the change is on the drop already: at once, not on the next bar
    S.kindOnce = '';
    return out;
  }
  /** a change of the engine's, made the way the window makes one: a message at the front door */
  function emit(a) {
    const from = S.cur, to = a.to || null;
    if (to === from) return;
    S.cur = to; S.changes++; S.why = a.why || '';
    if (!S.raw) return;
    S.own = { kind: JV.tfOf(to || from) };
    try { Boot.route({ ...S.raw }); } catch (e) { fail('change', e); } finally { S.own = null; }
    ackSoon();
  }
  function handle(a, t) {
    if (!a) return;
    if (a.same) { ackSoon(); return; }
    if (a.to && stateOf(a.to) === 'wait') { S.hold = a; S.holdAt = t; return; }      // still compiling: a moment
    emit(a);
  }
  /** one look at the engine (every music frame, and five times a second without music) */
  function pump(t) {
    try {
      if (S.hold) {
        const st = stateOf(S.hold.to);
        if (st === 'wait') return;      // his face stays until it is made: no time limit, nothing stalls
        const a = S.hold; S.hold = null;
        if (st === 'fail') { stopNow('fail'); return; }
        if (J.state(t).on === a.to) emit(a);      // (not if he pressed something else meanwhile)
        return;
      }
      handle(J.tick(t, can), t);
    } catch (e) { fail('tick', e); }
  }
  function stopNow(why) {
    const a = J.stop(why); S.hold = null;
    if (a && !a.same) emit({ to: null, why }); else if (a) ackSoon();
  }

  // ---------------------------------------------------------------- the music, the fight, the Mask
  function hear(m) {
    if (!Array.isArray(m.f) || m.f.length < 8) return;
    const t = now(), f = m.f;
    J.feed(t, { bass: +f[0] || 0, kick: +f[4] || 0, hit: +f[5] || 0, level: +f[6] || 0 });
    pump(t);
  }
  function fightOn() {
    try { const P = page(), st = P && P.debug && P.debug.V8 ? P.debug.V8.status : null, f = st ? st.fight : null; return !!(f && f.phase && f.phase !== 'idle'); } catch (e) { return false; }
  }
  /** the Mask draws what the last delivered message says (also after the Mask was made again) */
  function reconcile() {
    const m = maskOf(); if (!m || typeof m.visual !== 'function') return;
    try { const st = m.visualStats(); if ((st.visual || null) !== (S.want || null)) m.visual(S.want || null); } catch (e) { fail('mask', e); }
  }
  function delivered(x) {
    if (!x || x.t !== 'avatar') return;
    try { const a = L.readAvatarMessage(x); S.want = maskUp(a) ? a.maskVisual || null : null; reconcile(); } catch (e) { fail('deliver', e); }
  }
  /** (fix round 1, I-1) the visuals are made ahead, ONE at a time and never at the press: in a Journey the next one while
   *  this one is on; otherwise, once the Mask has been up a few seconds and nothing else is going on, the first not made yet */
  function warm(t) {
    const m = maskOf(); if (!m || typeof m.visualState !== 'function') { S.upAt = 0; return; }
    if (!S.upAt) S.upAt = t;
    const s = J.state(t), list = JV.list();
    if (s.mode === 'journey') { const n = list[s.step + 1]; if (n) stateOf(n); return; }
    if (!S.pressed || t - S.upAt < WARM_AFTER || fightOn()) return;      // (fix round 2) never before his first press
    try { const FT = root.VTFaceTfPage; if (FT && FT.status().running) return; } catch (e) { /* ask next time */ }
    for (const n of list) { const st = stateOf(n); if (st === 'wait') return; }      // (asking starts it; one at a time)
  }
  function tick() {
    const t = now();
    if (J.state(t).mode !== 'off' && fightOn()) { S.fights++; stopNow('fight'); }
    pump(t); reconcile();
    try { warm(t); } catch (e) { fail('warm', e); }
  }

  // ---------------------------------------------------------------- in front of the transforms' gate
  const g0 = typeof Boot.gate === 'function' ? Boot.gate : null;
  Boot.gate = function (m, deliver) {
    let mm = m;
    try {
      if (m && m.t === 'mask-audio') hear(m);
      else if (m && m.t === 'avatar') mm = stamp(m);
    } catch (e) { fail('gate', e); mm = m; }
    const d2 = (x) => { deliver(x); delivered(x); };
    if (g0) { let took = false; try { took = g0(mm, d2); } catch (e) { took = false; } if (took) return true; }
    d2(mm); return true;
  };

  // ---------------------------------------------------------------- what the window is told
  function status() {
    const t = now(), s = J.state(t);
    return { mode: s.mode, on: S.cur, next: s.mode === 'journey' ? (s.step + 1 < s.of ? JV.list()[s.step + 1] || null : null) : null, step: s.step, of: s.of, left: Math.round(s.left), music: s.music,
      visuals: JV.list(), changes: S.changes, why: S.why, ...(S.error ? { error: S.error } : null) };
  }
  function ackSoon() {
    const t = now(); if (Boot.MANUAL || t - S.ackAt < 0.15) return; S.ackAt = t;
    try {
      const P = page(), a = Boot.shown; if (!P || !a || !a.mask) return;
      const c = P.debug && P.debug.canvas;
      Boot.send({ t: 'avatar-ack', ready: true, on: a.on, character: a.character, mask: P.status(), fps: typeof P.fps === 'function' ? P.fps() : 0, w: c ? c.width : 0, h: c ? c.height : 0, at: Date.now() });
    } catch (e) { /* the once-a-second answer says it */ }
  }
  // the Mask's answer carries the Journey's state (js/mask-page.js is not touched: its status() is wrapped here)
  try {
    const P = page();
    if (P && typeof P.status === 'function' && !P.status.journey) {
      const s0 = P.status.bind(P);
      const s1 = function () { const r = s0(); try { if (r && typeof r === 'object') r.journey = status(); } catch (e) { /* the answer without it */ } return r; };
      s1.journey = true; P.status = s1;
    }
  } catch (e) { fail('status', e); }
  if (!Boot.MANUAL) setInterval(() => { try { tick(); } catch (e) { fail('timer', e); } }, 200);

  root.VTJourneyPage = { status, /** tools (a stepped clock drives the page): one look at the engine, the fight and the Mask */ tick, debug: { S, J } };
})(typeof globalThis !== 'undefined' ? globalThis : self);
