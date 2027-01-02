// V9 SHOW OPENING on the avatar page (V9-SHOW-OPEN.md): the countdown card and the transform, next to the Mask.
// js/mask-page.js calls in here at five places (each one line, each only when this file is loaded):
//   VTShowPage.cmd(m, mask, canvas)      { t: 'show-cmd', do: 'countdown' (minutes | seconds) | 'transform' | 'toMask' | 'toReal' | 'stop' }
//   VTShowPage.event(e)                  a viewer event: taps and gifts charge the card's meter (while the card is up)
//   VTShowPage.audio(f, t)               the music numbers: the beat the zero and the impact land on
//   VTShowPage.face(lm, w, h)            the tracker's raw face points (where his REAL face is in the camera picture)
//   VTShowPage.show(s)                   LIVE Link's show state; a `queue` list in it ([{ title, artist, cover }]) fills the card's queue panel
//   VTShowPage.swap(fn)                  a change of background: the old picture burns into the new one behind a scan line
//   VTShowPage.afterDraw(mask, canvas, o)   right after the Mask drew: the show layer reads its picture and draws
// A hand gesture (v9-hands) fires the same thing as the button: VTShowPage.fire() (or window.VTShowFire()).
//
// Until a command (or a change of background) comes, nothing is drawn and neither the Mask nor its canvas is touched.
// The one thing done unasked: about a second after the Mask's first picture the show layer is made, hidden, and every
// shader in it is used once (so the first burn of a show never stalls).
// States: 'off' (the Mask as always) -> 'card' (the countdown) -> 'real' (his camera shows: the Mask's canvas is held
// invisible, the Mask keeps tracking under it) -> transform -> 'off'. And from 'off', the button goes back to 'real'.
// His camera never comes into this page: "real" is this page being see-through over the camera source in OBS.
// Kill switch: avatar.html?showopen=0.
//
// COUNTDOWN 2.0 (review/V9-COUNTDOWN-NOTES.md): when js/v9-countdown.js, js/v9-countdown-card.js and the cable look
// (with its wake hook) are loaded, the countdown card is the Quantum Flow Mask asleep that fills with light as the clock
// runs down (taps and gifts run in along its cables), and comes alive at the zero; then the same hand-over as before.
// Four more calls from js/mask-page.js (each guarded there): VTShowPage.holdsFace() (while the Mask sleeps, its face
// is the sleeping face this file makes, not his tracked one), VTShowPage.beforeDraw(mask) (that face goes in),
// face(lm, w, h, bs, mat) (where his real face sits, so the sleeping one sits there too) and cmd's 4th argument
// { neutral, bsNames } (his resting face). Without those files, or with avatar.html?countdown=classic: the old card.
//
// COUNTDOWN MUSIC (js/v9-countdown-music.js, review/V9-COUNTDOWN-NOTES.md "The music"): a countdown command with
// `music: { on: true, vol }` plays his countdown song under it, its drop heard exactly at the zero (then it plays out);
// { do: 'music', on, vol } switches it / sets its volume mid-run, { do: 'musicFade' } fades it out over 3 s, a stop fades
// it out over 0.5 s. While it plays for this countdown the zero is held on its own time (never moved onto a heard beat)
// and the Mask hears the song from this page: VTShowPage.onMusic(fn) gets its numbers, musicOwns() says when (two more
// calls from js/mask-page.js). No `music` in the command, or music off: nothing of it runs, exactly as before.
//
// THE HATTER COUNTDOWN (Dec 12, branch countdown; js/v9/hatter-countdown*.js): when those three files and the skin rig
// (js/v9/mask-skin.js) are loaded, the countdown is the Mad Hatter asleep, plugged into glass tubes of glowing fluid that
// the room pumps (taps, gifts, new viewers: their names ride the tubes in, WELCOME @name), waking up as the clock runs
// down; at the zero its eyes open on a spiral (the opening sting), the tubes are thrown off and the next scene is the
// live Hatter on his face, on a black void. avatar.html?countdown=2 = the 2.0 card instead; ?countdown=classic = the old.
// EVERY countdown now ends on the void (the Mask, live, on black): his real face is never revealed at the zero. The
// Transform button still goes to his camera, but only when he presses it.
(function (root) {
  'use strict';
  const Open = root.VTShowOpen, doc = root.document;
  if (!Open || !doc || /[?&]showopen=0(?:&|$)/.test(root.location ? root.location.search : '')) return;
  const CARD_PLACE = { zoom: 0.62, x: 0, y: 0.045 };
  // countdown 2.0: the Mask bigger (its cables leave the picture), the zero held this long before the hand-over
  const C2 = root.VTCountdown2, CLASSIC2 = /[?&]countdown=classic(?:&|$)/.test(root.location ? root.location.search : ''), CARD2_PLACE = { zoom: 0.78, x: 0, y: 0.005 }, ALIVE_HOLD = 1.5;
  const cables = () => { const c = root.VTMaskCables; return c && typeof c.wake === 'function' ? c : null; };
  const canMode2 = () => !!(C2 && cables() && root.VTCountdownCard && !CLASSIC2);
  // THE HATTER COUNTDOWN: the default when its files are here (?countdown=2 or ?countdown=classic: the older cards)
  const HCX = root.VTHatterCountdown, WANT2 = /[?&]countdown=2(?:&|$)/.test(root.location ? root.location.search : '');
  const canMode3 = () => !!(HCX && root.VTHatterTubes && root.VTHatterCard && root.VTSkinMask && !CLASSIC2 && !WANT2);
  const CARD3_PLACE = { zoom: 0.74, x: 0, y: 0.035 }, VOID_BG = 'black', VOID_STYLE = 'hatter';
  // where the six tubes plug into the Hatter (its own mesh units): high by the ears, the temples, the jaw, each side
  const SOCKETS = [[-0.52, 0.46, -0.08], [0.44, 0.48, 0.0], [-0.56, -0.12, 0.30], [0.52, -0.14, 0.32], [-0.36, -0.60, 0.34], [0.33, -0.61, 0.34]];
  // DEC 11 (owner): the opening wears the host look he has SELECTED when he presses Start (other hosts, other masks); classic or no host
  // look = the Hatter. Each host look's tubes plug in here (its own mesh units, same order: high left/right, temples, jaw), snapped onto
  // its head's skin (js/v9/mask-hostskin.js snap). WAKE_OK false = that look's own opening is not show quality yet: the Hatter runs the
  // countdown and the selected look takes over in the void.
  const HOST_LOOKS = ['neoncat', 'toxiccat', 'conjure'], WAKE_OK = { neoncat: true, toxiccat: true, conjure: true };
  const SOCK_TPL = {
    neoncat: [[-0.62, 0.30, 0.10], [0.62, 0.30, 0.10], [-0.45, -0.20, 0.35], [0.45, -0.20, 0.35], [-0.38, -0.55, 0.30], [0.38, -0.55, 0.30]],
    toxiccat: [[-0.55, 0.45, 0.20], [0.55, 0.45, 0.20], [-0.60, 0.05, 0.25], [0.60, 0.05, 0.25], [-0.45, -0.40, 0.30], [0.45, -0.40, 0.30]],
    conjure: [[-0.48, 0.12, 0.15], [0.48, 0.12, 0.15], [-0.50, -0.22, 0.20], [0.50, -0.22, 0.20], [-0.40, -0.50, 0.25], [0.40, -0.50, 0.25]],      // (below the hat's brim: the brim is on the head bone too)
  };
  /** which face plays the opening ('look') and which one is on in the void ('then'), from the style selected at the press */
  function openingLook() {
    const sel = S.style, HS = root.VTHostSkin, L = HS && HS.last;
    if (HOST_LOOKS.includes(sel)) return WAKE_OK[sel] && L && L.name === sel && typeof L.snap === 'function' ? { look: sel, then: sel } : { look: 'hatter', then: sel };
    return { look: 'hatter', then: 'hatter' };
  }
  const S = { state: 'off', cd: null, tf: Open.createTransform(), gl: null, card: null, showEl: null, cardEl: null, clock: null, beat: null, pulse: 0, face: null, queue: [], covers: new Map(), power: 0, style: 'classic', place: null, idle: 0, warmTried: false, queued: false, lastT: 0, error: '', fired: 0, cdFired: false, map: null, lastImpact: null, m2: null, card2: null, home: null, lastLive: null };

  const mkEl = (canvas, id, z) => { const c = doc.createElement('canvas'); c.id = id; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;z-index:' + z; (canvas.parentNode || doc.body).appendChild(c); return c; };
  /** SPEED (Dec 25): the warm-up starts the show layer's programs and lets the picture go on; true once the layer can be made without waiting */
  function prepared(canvas) {
    if (!S.prep) {
      let el = null;
      try { el = mkEl(canvas, 'showc', 4); S.prep = { el, h: root.VTMaskShow.precompile(el) }; }
      catch (e) { if (el) el.remove(); S.prep = null; return true; }      // (then the layer is made as before)
    }
    return S.prep.h.done();
  }
  function layers(canvas) {
    if (S.gl) return true;
    try {
      const mk = (id, z) => mkEl(canvas, id, z), prep = S.prep; S.prep = null;
      if (prep && prep.h.lost) prep.el.remove();
      S.showEl = prep && !prep.h.lost ? prep.el : mk('showc', 4); S.cardEl = mk('showcard', 5);
      S.gl = root.VTMaskShow.create(S.showEl, { width: canvas.width, height: canvas.height });
      S.card = root.VTShowCard.create(S.cardEl, { width: canvas.width, height: canvas.height });
      S.gl.warm(canvas);                                   // every shader is used once, unseen: no stall at the first burn of a show
      return true;
    } catch (e) { S.error = String(e && e.message ? e.message : e).slice(0, 160); S.gl = null; return false; }
  }
  const beatInfo = () => S.beat;
  // COUNTDOWN MUSIC: the engine is made the first time a countdown asks for the music (never before)
  const CM = root.VTCountdownMusic;
  Object.assign(S, { music: null, musicOpt: { on: false, vol: 0.6 }, musicSink: null, clockMask: null });
  const cleanMusic = (x) => ({ on: !!(x && typeof x === 'object' && x.on === true), vol: x && Number.isFinite(Number(x.vol)) ? Math.min(1, Math.max(0, Number(x.vol))) : 0.6 });
  function music(mask) {
    if (mask) S.clockMask = mask;
    if (!S.music && CM) { try { S.music = CM.create({ clock: () => (S.clockMask ? S.clockMask.clock() : 0), onFrame: (f) => { if (S.musicSink) S.musicSink(f); } }); } catch (e) { S.music = null; } }
    return S.music;
  }
  /** COUNTDOWN MUSIC: while his song plays for this countdown, the zero is its own time (the drop is heard there) */
  function beatFor(t) {
    const cd = S.cd, M = S.music, end = cd ? cd.endAt : null;
    if (M && cd && cd.state.ticks[0] === null && t >= end - 0.65 && M.aims(end)) return { locked: true, period: 1, last: end, inBar: 0 };
    return beatInfo();
  }
  function fire(kind, mask) {
    const t = mask.clock(); S.lastT = t;
    const r = S.tf.fire(kind, t, { beat: beatInfo(), power: S.power, lead: kind === 'cardToReal' ? 1.1 : null });
    if (r) { S.fired++; S.tfKind = kind; }
    return !!r;
  }
  /** the one button (and the hand gesture): his real face -> the Mask, or the Mask -> his real face */
  function toggle(mask, canvas) {
    if (!mask || !layers(canvas)) return false;
    if (S.state === 'card' && !S.cdFired) return false;        // the countdown ends at its own time
    // pressed while a transform runs: the press is kept and fires the moment this one has landed (a second press takes it back)
    if (S.tf.running || S.state === 'card') { S.queued = !S.queued; return true; }
    if (S.state === 'real') return fire('toMask', mask);
    try { S.style = mask.styleStats().style || 'classic'; } catch (e) { S.style = 'classic'; }
    return fire('toReal', mask);
  }
  /**
   * Dec 30: the host picked a mask or a world. While his camera shows (Transform) the mask is hidden, so the pick would never be
   * seen and a stream without a camera is black: the mask comes back wearing it. Kept until a mask draws (it may be made again,
   * or be parked behind a 3D host, when the pick is made).
   */
  function pick(style) { if (S.state === 'real' || (S.tf.running && S.tfKind === 'toReal')) S.picked = { style: typeof style === 'string' ? style : '' }; }
  function pickedStep(mask) {
    if (!S.picked || S.tf.running) return;
    const p = S.picked; S.picked = null;
    if (S.state !== 'real') return;
    if (p.style) S.style = p.style;
    S.queued = false; fire('toMask', mask);
  }
  function stop(mask, canvas) {
    S.picked = null;
    if (S.music) { try { S.music.stop(0.5); } catch (e) { /* silent */ } }      // COUNTDOWN MUSIC
    S.tf.cancel(); S.cd = null; S.cdFired = false; S.queued = false;
    release2();
    const was3 = release3();
    if (S.lookHold) { S.lookHold = null; S.lookRelease = true; }      // DEC 11 (owner): a Stop gives him back what he had (mask-page re-applies his picks)
    if (was3 && mask && S.prevBg) { try { mask.setBackground(S.prevBg); } catch (e) { /* as it is */ } }      // stopped mid-countdown: his own background back
    if (S.state === 'card' && mask) { try { mask.setPlace(S.place); } catch (e) { /* home */ } }
    if (S.state !== 'off' && mask) { try { mask.setStyle(S.style); } catch (e) { /* classic */ } }
    S.state = 'off';
    if (S.gl) S.gl.clear(); if (S.card) S.card.clear();
    if (S.showEl) S.showEl.style.display = 'none'; S.up = false; if (S.cardEl) { S.cardEl.style.display = 'none'; S.cardEl.style.clipPath = ''; }
    if (canvas) canvas.style.opacity = '';
  }
  /**
   * V9 FREEZE (a guard): the Mask page puts the show layer away when the Mask is switched off or made again. A change still
   * waiting is simply made; the rest only in state 'off' and only if something is up: a burn, its sparks, a kept press, a
   * Transform to his camera still on its way (the Mask then shows). The countdown and his camera once there: not touched.
   */
  function rest(canvas) {
    const fn = S.swap; S.swap = null;
    if (fn) { try { fn(); } catch (e) { /* a background this Mask does not have */ } }
    if (S.state !== 'off' || (!S.up && !S.tf.running)) return false;      // (nothing of a burn is up: nothing is touched, camera mode's see-through canvas least of all)
    S.tf.cancel(); S.queued = false;
    if (S.gl) { try { S.gl.clear(); } catch (e) { /* gone */ } }
    if (S.showEl) S.showEl.style.display = 'none'; S.up = false;
    if (canvas) canvas.style.opacity = '';
    return true;
  }
  // ---------------------------------------------------------------- countdown 2.0
  /** his resting face for the sleeping one: the saved one, else made from his last tracked frame (as the Mask itself does) */
  function neutralFor(o) {
    if (o && o.neutral && o.neutral.lm && o.neutral.lm.length >= 478 * 3) return o.neutral.lm;
    const Lv = S.lastLive, Core = root.VTMaskCore;
    if (Lv && Core && o && Array.isArray(o.bsNames)) { try { const f = { lm: Lv.lm, bs: Lv.bs, mat: Lv.mat }; return Core.calibrate([f, f, f, f, f, f, f, f], o.bsNames, { width: Lv.w, height: Lv.h }).lm; } catch (e) { /* no resting face */ } }
    return null;
  }
  function start2(m, mask, o, carry) {
    const K = cables(); let ok = false;
    // the 2.0 card first: if it cannot be made, the old card and the Mask as it is (never the old card over the 2.0 Mask)
    if (!S.card2) { try { S.card2 = root.VTCountdownCard.create(S.cardEl, { width: S.cardEl.width, height: S.cardEl.height }); } catch (e) { S.card2 = null; S.error = 'countdown card: ' + String(e && e.message ? e.message : e).slice(0, 120); return false; } }
    try { ok = mask.setStyle('quantum') !== false; } catch (e) { ok = false; }
    if (!ok) return false;                                  // this Mask has no cable look: the old card
    const names = o && Array.isArray(o.bsNames) ? o.bsNames : null, N = neutralFor(o);
    const lay = root.VTCableRig ? root.VTCableRig.layout() : null, count = lay ? lay.length : 36;
    const order = lay ? lay.map((L, i) => ({ i, z: L.socket[2] })).sort((a, b) => b.z - a.z || a.i - b.i).map((x) => x.i) : null;      // (one tap lands where he can see it)
    const c = carry || {};
    const cd = C2.create({ startAt: S.cd.state.startAt, endAt: S.cd.endAt, fillFrom: Math.max(Number(m.fillFrom) || 0, Number(c.fill) || 0), count, taps0: c.taps, gifts0: c.gifts, rich0: c.rich, order });
    const wake = { inbox: [], ownChat: true, fill: 0, rich: 0, life: 0.15, slack: 1, tight: 0, churn: 0, seam: 0, gem: 0, flash: 0, alive: 0, lum: 0.16, shut: 1, arr: [] };
    S.m2 = { cd, wake, N, names, bs: names ? new Array(names.length).fill(0) : null, iL: names ? names.indexOf('eyeBlinkLeft') : -1, iR: names ? names.indexOf('eyeBlinkRight') : -1, lm: null, charge0: K.charge(), w: cd.step(S.cd.state.startAt, null), tLast: 0, hold: !!(N && names) };
    K.wake(wake); K.charge(S.m2.w.charge);
    // his hands asleep too (the modelled hands and the stream between them): back the moment it wakes
    S.m2.mask = mask; S.m2.hands = false;
    if (typeof mask.learnNeutral === 'function' && !mask.__cdLearn) {
      const learn = mask.learnNeutral; mask.__cdLearn = true;
      mask.learnNeutral = (sec) => (!holdsFace() ? learn(sec) : new Promise((ok, no) => { const wait = () => { if (holdsFace()) setTimeout(wait, 250); else learn(sec).then(ok, no); }; setTimeout(wait, 250); }));
    }
    try { if (mask.handsStats && mask.handsStats().on) { S.m2.hands = true; mask.handsFx(false); } } catch (e) { /* no hands layer */ }
    S.card2.clear(carry ? { taps: S.cd.state.taps, keep: true } : undefined);
    return true;
  }
  function handsBack(m2) { if (m2 && m2.hands && m2.mask) { m2.hands = false; try { m2.mask.handsFx(true); } catch (e) { /* as it is */ } } }
  /** back to the Mask as it was: no wake, its charge as before, his own face again */
  function release2() {
    const m2 = S.m2; if (!m2) return; S.m2 = null;
    const K = cables(); if (K) { try { K.wake(null); K.charge(m2.charge0); } catch (e) { /* as it is */ } }
    handsBack(m2);
  }
  function holdsFace() { return !!((S.m2 && S.m2.hold) || (S.m3 && S.m3.hold)); }
  /** right before the Mask draws: while it sleeps, its face is the sleeping one (his resting face, bowed, eyes shut) */
  function beforeDraw(mask) {
    if (S.m3) return beforeDraw3(mask);
    const m2 = S.m2; if (!m2 || !m2.hold || !m2.w || !mask) return false;
    const home = S.home || { cx: 0, cy: 14, iod: 140, w: 1280, h: 720 };
    m2.lm = C2.sleepFace(m2.N, home, m2.w, m2.lm); if (!m2.lm) return false;
    if (m2.iL >= 0) m2.bs[m2.iL] = m2.w.blink; if (m2.iR >= 0) m2.bs[m2.iR] = m2.w.blink;
    let tMs = Date.now(); if (tMs <= m2.tLast) tMs = m2.tLast + 1; m2.tLast = tMs;
    try { return mask.frame(m2.lm, m2.bs, null, { width: home.w, height: home.h }, tMs) !== false; } catch (e) { return false; }
  }
  // ---------------------------------------------------------------- THE HATTER COUNTDOWN (mode 3)
  function start3(m, mask, o, carry) {
    let ok = false;
    const OL = openingLook(), waker = OL.look === 'hatter' ? root.VTSkinMask : root.VTHostSkin;
    if (!root.RVCast?.allows(OL.look) || !root.RVCast.allows(OL.then)) return false;
    try { ok = mask.setStyle(OL.look) !== false; } catch (e) { ok = false; }
    if (!ok) return false;                                  // this Mask has no Hatter: the older cards
    try {
      if (!S.tubeEl) { const c = doc.createElement('canvas'); c.id = 'hattertubes'; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;z-index:4'; (S.cardEl.parentNode || doc.body).insertBefore(c, S.cardEl); S.tubeEl = c; }
      if (!S.tubes || S.tubeSize !== S.cardEl.width + 'x' + S.cardEl.height) { S.tubes = root.VTHatterTubes.create(S.tubeEl, { width: S.cardEl.width, height: S.cardEl.height }); S.tubeSize = S.cardEl.width + 'x' + S.cardEl.height; }
      S.card3 = root.VTHatterCard.create(S.cardEl, { width: S.cardEl.width, height: S.cardEl.height });
    } catch (e) { S.error = 'hatter countdown: ' + String(e && e.message ? e.message : e).slice(0, 120); try { mask.setStyle(S.style); } catch (er) { /* as it was */ } return false; }
    try { mask.setBackground(VOID_BG); } catch (e) { /* a Mask without backgrounds */ }
    const names = o && Array.isArray(o.bsNames) ? o.bsNames : null, N = C2 ? neutralFor(o) : null;
    const hc = HCX.create({ startAt: S.cd.state.startAt, endAt: S.cd.endAt, carry: carry && carry.h3 ? carry.h3 : null, seed: (Date.now() & 0xffff) || 7 });
    S.m3 = { hc, f: null, N, names, bs: names ? new Array(names.length).fill(0) : null, idx: {}, lm: null, tLast: 0, hold: !!(N && names && C2), mask, hands: false, place: CARD3_PLACE, look: OL.look, then: OL.then, waker, sock: SOCKETS };
    if (OL.look !== 'hatter') { let sn = null; try { sn = root.VTHostSkin.last.snap(SOCK_TPL[OL.look]); } catch (e) { sn = null; } S.m3.sock = sn && sn.length === 6 ? sn : SOCK_TPL[OL.look]; }
    if (names) names.forEach((n, i) => { S.m3.idx[n] = i; });
    waker.wake = { lid: 1, life: 0, spiral: 0, gain: 0.3, socks: [] };
    try { if (mask.handsStats && mask.handsStats().on) { S.m3.hands = true; mask.handsFx(false); } } catch (e) { /* no hands layer */ }
    S.m3.f = hc.step(S.cd.state.startAt, null);
    return true;
  }
  /** the Hatter countdown let go: the skin as built, the layers hidden (what the Mask then wears is the caller's call) */
  function release3() {
    const m3 = S.m3; if (!m3) return false; S.m3 = null;
    if (root.VTSkinMask) root.VTSkinMask.wake = null;
    if (root.VTHostSkin) root.VTHostSkin.wake = null;
    if (m3.hands && m3.mask) { try { m3.mask.handsFx(true); } catch (e) { /* as it is */ } }
    if (S.tubes) { try { S.tubes.clear(); } catch (e) { /* gone */ } }
    if (S.tubeEl) S.tubeEl.style.display = 'none';
    if (S.card3) { try { S.card3.clear(); } catch (e) { /* gone */ } }
    return true;
  }
  /** while it sleeps the Hatter wears a sleeping face (his resting face bowed, breathing, twitching); after the zero it
   *  blends over onto his live face, then lets go (the page feeds his tracked face again) */
  function beforeDraw3(mask) {
    const m3 = S.m3, f = m3 && m3.f; if (!m3 || !m3.hold || !f || !mask) return false;
    const home = S.home || { cx: 0, cy: 14, iod: 140, w: 1280, h: 720 };
    m3.lm = C2.sleepFace(m3.N, home, f, m3.lm); if (!m3.lm) return false;
    const bs = m3.bs; bs.fill(0);
    for (const k of Object.keys(f.bs)) { const i = m3.idx[k]; if (i !== undefined) bs[i] = f.bs[k]; }
    const Lv = S.lastLive, k = f.faceK;
    if (k > 0 && Lv && Lv.lm && Lv.lm.length === m3.lm.length && Lv.w === home.w && Lv.h === home.h) {
      for (let i = 0; i < m3.lm.length; i++) m3.lm[i] += (Lv.lm[i] - m3.lm[i]) * k;
      if (Lv.bs && Lv.bs.length === bs.length) for (let i = 0; i < bs.length; i++) bs[i] += ((Lv.bs[i] || 0) - bs[i]) * k;
    }
    if (k >= 1) { m3.hold = false; return false; }      // his own face from the next frame on
    let tMs = Date.now(); if (tMs <= m3.tLast) tMs = m3.tLast + 1; m3.tLast = tMs;
    try { return mask.frame(m3.lm, bs, null, { width: home.w, height: home.h }, tMs) !== false; } catch (e) { return false; }
  }
  // column-major 4x4 times [x, y, z, w]
  const mv = (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * v[3], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * v[3], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * v[3], m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15] * v[3]];
  /** a point of the Hatter (its mesh units) -> the canvas's pixels, from where the skin drew it this frame */
  function project(p, W, H) {
    const m3 = S.m3, host = m3 && m3.look !== 'hatter', L = host ? root.VTHostSkin && root.VTHostSkin.last : root.VTSkinMask && root.VTSkinMask.last;
    if (!L || !L.vp || !L.model || !L.fit || (host && L.name !== m3.look)) return null;
    const c = mv(L.vp, mv(L.model, mv(L.fit, [p[0], p[1], p[2], 1])));
    if (!(c[3] > 1e-6)) return null;
    const x = (c[0] / c[3] * 0.5 + 0.5) * W, y = (0.5 - c[1] / c[3] * 0.5) * H;
    return Number.isFinite(x + y) ? [x, y] : null;
  }
  /** the tubes' sockets on the canvas, each tube to the socket on its own side (left tubes 0 2 4 top to bottom) */
  function sockets3(W, H) {
    const SK = (S.m3 && S.m3.sock) || SOCKETS, pr = SK.map((p, i) => ({ i, q: project(p, W, H) }));
    if (pr.some((x) => !x.q)) return null;
    const byX = pr.slice().sort((a, b) => a.q[0] - b.q[0]), left = byX.slice(0, 3).sort((a, b) => a.q[1] - b.q[1]), right = byX.slice(3).sort((a, b) => a.q[1] - b.q[1]);
    const out = new Array(6), src = new Array(6);
    for (let j = 0; j < 3; j++) { out[j * 2] = left[j].q; src[j * 2] = left[j].i; out[j * 2 + 1] = right[j].q; src[j * 2 + 1] = right[j].i; }
    const hd = project([0, -0.1, 0.2], W, H), ed = project([0.8, -0.1, 0.2], W, H);
    return { sockets: out, src, head: hd, r: hd && ed ? Math.hypot(ed[0] - hd[0], ed[1] - hd[1]) : W * 0.25 };
  }
  /** the opening has played: the live Hatter on his face, on black (THE VOID). Never his camera. */
  function toVoid(mask, canvas) {
    if (S.m3) S.m3.hands = false;      // (DEC 11 owner: the void is the Mask alone: no hands layer until his next pick)
    const requested = S.m3?.then || VOID_STYLE;
    const then = root.RVCast?.allows(requested) ? requested : 'classic';
    if (S.lookHold) S.lookHold.then = then;
    release2(); release3();
    S.cdFired = true; S.state = 'off'; S.opened = (S.opened || 0) + 1;      // (S.cd is kept: its zero stays readable; a new press or a stop replaces it)
    try { mask.setStyle(then); } catch (e) { /* the Mask as it is */ }
    try { mask.setBackground(VOID_BG); } catch (e) { /* the Mask as it is */ }
    try { mask.setPlace(S.place); } catch (e) { /* home */ }
    if (S.card) S.card.clear(); if (S.card3) S.card3.clear();
    if (S.cardEl) { S.cardEl.style.display = 'none'; S.cardEl.style.clipPath = ''; }
    if (canvas) canvas.style.opacity = '';
  }
  // DEC 11 owner: no words over the face or the hat at any frame, and the look stays the HERO of the countdown. While it runs
  // the Mask is fitted from its own bounding box (the 8 corners, so a hat, ears or a bowed head all count): the box's top just
  // under the words' lowest pixel, the box FIT3_H of the picture tall, its bottom no lower than FIT3_LOW (the tubes may run off
  // the frame's edges), and while a callout plate shows, no lower than the plate. `nT` / `nB` are the box's top and bottom in
  // the picture's -1..1 height before any place; the answer is a place (+ y = up, parts of the picture).
  const FIT3_GAP = 0.015, FIT3_H = 0.58, FIT3_LOW = 0.88, FIT3_GROW = 1.0;
  function fitFor(nT, nB, lim, base = CARD3_PLACE) {
    const top = lim.top + FIT3_GAP, bot = Math.min(FIT3_LOW, lim.bot - FIT3_GAP), h = nT - nB, span = Math.min(FIT3_H, bot - top);
    if (!(h > 0) || !(span > 0)) return { zoom: base.zoom, x: base.x, y: base.y };
    const zoom = Math.max(0.15, Math.min(2, (2 * span) / h));
    const y = 0.5 - (zoom * nT) / 2 - top;      // the box's top just under the words
    return { zoom, x: base.x, y: Math.max(-0.5, Math.min(0.5, y)) };
  }
  /** the fit for this frame from the picture the Mask just drew (made with m3.applied), or null while there is none */
  function fit3(W, H, pk) {
    const m3 = S.m3, host = m3.look !== 'hatter', L = host ? root.VTHostSkin && root.VTHostSkin.last : root.VTSkinMask && root.VTSkinMask.last;
    const at = L ? L.at : null, fresh = at !== null && at !== m3.seenAt; m3.seenAt = at;
    const A = m3.applied, b = L && L.box, B = root.VTHatterCard && root.VTHatterCard.BAND;
    m3.noFit = !!(L && L.vp && !b) || !B;      // (a Mask drawn with no box to fit: the words as before, at once)
    if (!fresh || !A || !b || !B || !(A.zoom > 0)) return null;
    let top = Infinity, bot = -Infinity, lx = Infinity, rx = -Infinity;
    for (const x of [b.lo[0], b.hi[0]]) for (const y of [b.lo[1], b.hi[1]]) for (const z of [b.lo[2], b.hi[2]]) {
      const q = project([x, y, z], W, H); if (!q) return null;
      top = Math.min(top, q[1] / H); bot = Math.max(bot, q[1] / H); lx = Math.min(lx, q[0] / W); rx = Math.max(rx, q[0] / W);
    }
    m3.face = { l: lx, r: rx, t: top, b: bot };      // (DEC 11 rehearsal: the head's box on the picture as drawn now; the WELCOME plates keep off it)
    const unp = (fr) => ((0.5 - fr - A.y) * 2) / A.zoom, px = W / 1080 / H;      // (the card is 1080 wide, drawn at the Mask's size)
    // Keep the avatar under the rotating instruction card. Once the last
    // ten start, gently enlarge it into the space that the card vacates.
    const c=Math.max(0,Math.min(1,+pk||0));
    const topEdge=(B.bottom+(B.plateBottom-B.bottom)*c)*px;
    return fitFor(unp(top),unp(bot),{top:topEdge,bot:.72});
  }
  const lerpPlace = (a, b, k) => { const A = a || { zoom: 1, x: 0, y: 0 }, B = b || { zoom: 1, x: 0, y: 0 }; return { zoom: A.zoom + (B.zoom - A.zoom) * k, x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k }; };
  function draw3(mask, canvas, o, t, view) {
    const m3 = S.m3, f = m3.f = m3.hc.step(t, view), W = canvas.width, H = canvas.height;
    const vk = f.voidK, home = S.place || { zoom: 1, x: 0, y: 0 };
    // (home only once WE ARE LIVE has gone: from the title's end to just before the void hands over, eased, so no pop at either end)
    const T3 = (HCX && HCX.ST) || { title: [0.08, 3.1], end: 4.0 }, a0 = T3.title[1], a1 = T3.end - 0.08, za = f.zeroAge > 0 ? f.zeroAge : 0;
    const hk = za > a0 ? Math.min(1, (za - a0) / (a1 - a0)) : 0, hk3 = hk * hk * (3 - 2 * hk);
    if (!(za > a0)) { const pT = f.phase === 'dormant' || f.phase === 'waking' ? 1 : 0, dt = Math.max(0, Math.min(0.1, t - (m3.tPk === undefined ? t : m3.tPk))); m3.tPk = t;
      m3.pk = m3.pk === undefined ? pT : m3.pk + Math.max(-dt / FIT3_GROW, Math.min(dt / FIT3_GROW, pT - m3.pk));      // (the grow to the hero: FIT3_GROW s, eased below)
      const ft = fit3(W, H, m3.pk * m3.pk * (3 - 2 * m3.pk)); if (ft) m3.fit = m3.fit ? lerpPlace(m3.fit, ft, 0.25) : ft; }      // (snaps on the first picture, then follows his breathing gently)
    const cd = m3.fit || CARD3_PLACE, pl = hk3 > 0 ? lerpPlace(cd, home, hk3) : cd;
    try { mask.setPlace(pl); m3.applied = pl; } catch (e) { /* home */ }
    // (DEC 11 owner: the hands stay off through the zero and the void; mask-page gives them back with his next pick, js/mask-page.js holdsLook)
    const geo = sockets3(W, H) || { sockets: null, src: [0, 1, 2, 3, 4, 5], head: [W / 2, H * 0.45], r: W * 0.3 };
    const WR = m3.waker || root.VTSkinMask, wk = WR.wake || (WR.wake = {}), SK = m3.sock || SOCKETS;
    wk.lid = f.lid; wk.life = f.colour; wk.spiral = f.spiral; wk.gain = f.gain;
    wk.socks = geo.src.map((si, tube) => [SK[si][0], SK[si][1], SK[si][2], f.flash[tube] || 0]);
    geo.t = t;
    canvas.style.opacity = '';                              // the Mask shows itself (the tubes and the words go over it)
    if (S.showEl) S.showEl.style.display = 'none'; S.up = false;
    if (S.tubeEl) { S.tubeEl.style.display = 'block'; S.tubeEl.style.transform = canvas.style.transform || ''; }
    S.cardEl.style.display = 'block'; S.cardEl.style.clipPath = '';
    try { S.tubes.draw(f, geo); } catch (e) { S.error = 'tubes: ' + String(e && e.message ? e.message : e).slice(0, 120); }
    try { if (m3.fit || m3.noFit || f.zeroAge > 0 || (m3.n3 = (m3.n3 || 0) + 1) > 30) S.card3.draw(f, { t, pointAt: S.tubes.pointAt, face: m3.face || null, mirror: /scaleX\(-1\)/.test(canvas.style.transform || '') }); else S.card3.clear(); } catch (e) { /* the next frame */ }      // (no words until the Mask is fitted under them; half a second at most, then the words as before)
    if (f.done) toVoid(mask, canvas);
    return true;
  }
  /** DEC 11 (owner): does the opening hold the Mask's look (plain black, no world, no galaxy, no hand layer)? Asked by js/mask-page.js
   *  with each avatar message a: true = keep the deck's background / style / galaxy / hand effect off the Mask; 'release' (once) = he
   *  picked a world or a look of his own after the void, or pressed Stop: re-apply all his picks; false = nothing held. */
  function holdsLook(a) {
    if (S.lookRelease) { S.lookRelease = false; return 'release'; }
    const H = S.lookHold; if (!H) return false;
    const bg = (a && a.maskBg) || '', style = (a && a.maskStyle) || 'classic';
    if (S.m3 || S.state !== 'off') { H.bg = bg; H.style = style; return true; }      // the countdown runs: a pick then is taken as the one he has
    if (bg !== H.bg || style !== H.style) { S.lookHold = null; return 'release'; }      // the void: his own new pick ends it
    return true;
  }
  function cmd(m, mask, canvas, o) {
    if (!m || !mask || !canvas) return false;
    if (m.do === 'stop') { stop(mask, canvas); return true; }
    if (m.do === 'countdown') {
      const secs = Number(m.seconds) > 0 ? Number(m.seconds) : (Number(m.minutes) || 10) * 60;
      if (!layers(canvas)) return false;
      if (S.state === 'off') { try { S.style = mask.styleStats().style || 'classic'; const st = mask.stats(); S.place = st.place || null; } catch (e) { S.style = 'classic'; S.place = null; }
        try { const P = root.VTMaskPage, ap = P && P.debug && P.debug.S ? P.debug.S.applied : null; S.prevBg = ap && typeof ap.bg === 'string' ? ap.bg : null; } catch (e) { S.prevBg = null; } }
      // DEC 11 (owner): the opening is on PLAIN BLACK whatever world he has: from the press, through the zero and in the void, the Mask's
      // background, style, galaxy and hand layer are the opening's (holdsLook); his world comes back when he picks one himself, or on Stop
      { let a0 = null; try { const P = root.VTMaskPage; a0 = P && P.debug && P.debug.S ? P.debug.S.a : null; } catch (e) { a0 = null; } S.lookHold = { bg: a0 && a0.maskBg || '', style: a0 && a0.maskStyle || 'classic' }; S.lookRelease = false; }
      const carry = carryOf();
      S.tf.cancel(); S.cdFired = false; S.power = 0;
      // taps never move the start: no `shave` is passed (the engine's option stays off)
      S.cd = Open.createCountdown({ seconds: Math.min(3600, Math.max(5, secs)), startAt: mask.clock(), queue: S.queue, carry });
      S.state = 'card';
      release2(); release3();
      if (!(canMode3() && start3(m, mask, o, carry)) && canMode2()) start2(m, mask, o, carry);
      // COUNTDOWN MUSIC: the drop on this zero (pressed again / a new time: it seeks there, never from the top)
      S.musicOpt = cleanMusic(m.music);
      const M = S.musicOpt.on ? music(mask) : S.music;
      if (M) { try { M.set(S.musicOpt); if (S.musicOpt.on) M.start(S.cd.endAt); } catch (e) { /* silent */ } }
      return true;
    }
    if (m.do === 'music' || m.do === 'musicFade') {      // COUNTDOWN MUSIC: on / off and the volume mid-run; the 3 s fade
      if (m.do === 'musicFade') { if (S.music) { try { S.music.fadeOut(3); } catch (e) { /* silent */ } } return !!S.music; }
      S.musicOpt = cleanMusic(m);
      const M = S.musicOpt.on ? music(mask) : S.music; if (!M) return false;
      try { M.set(S.musicOpt); if (S.musicOpt.on && !(o && o.maskOff) && S.state === 'card' && S.cd && !(S.view && S.view.done)) M.start(S.cd.endAt); } catch (e) { /* silent */ }      // (o.maskOff: the Mask is off, js/mask-page.js: the switch and the volume are kept, nothing starts)
      return true;
    }
    if (m.do === 'transform') return toggle(mask, canvas);
    if (m.do === 'toMask') return S.state === 'real' ? toggle(mask, canvas) : false;
    if (m.do === 'toReal') return S.state === 'off' ? toggle(mask, canvas) : false;
    return false;
  }
  /** a countdown that is running (not at its zero): what a new press or a new time carries on from it */
  function carryOf() {
    if (S.state !== 'card' || !S.cd || (S.view && S.view.done)) return null;
    const st = S.cd.state, w = S.m2 && S.m2.w && !S.m2.w.zero && !S.m2.w.done ? S.m2.w : null;
    return { taps: st.taps, gifts: st.gifts, points: st.points, fill: w ? w.fill : 0, rich: w ? w.rich : 0, h3: S.m3 && S.m3.f && !S.m3.f.zeroAge ? S.m3.hc.carry() : null };
  }
  function event(e) {
    if (S.state !== 'card' || !S.cd || !e) return;
    if (S.m3) { try { S.m3.hc.event(e, S.lastT); } catch (er) { /* one event lost */ } }      // (its names are cleaned there: canvas text only)
    if (e.type === 'like') { S.cd.tap(Number(e.count) || 1, S.lastT); if (S.m2) S.m2.cd.tap(Number(e.count) || 1, S.lastT); }
    else if (e.type === 'gift') { S.cd.gift(Number(e.coins) || 1, Number(e.count) || 1, S.lastT); if (S.m2) S.m2.cd.gift(Number(e.coins) || 1, Number(e.count) || 1, S.lastT); }
  }
  function audio(f, t) {
    if (S.state === 'off' && !S.tf.running && !S.gl) return;      // before the warm-up: nothing at all (after it the beat is counted, so the first press can land on one)
    if (!S.clock && root.VTBeat) S.clock = root.VTBeat.createClock();
    if (!S.clock) return;
    let k = null; try { k = S.clock.push(f, t); } catch (e) { k = null; }
    if (!k || !k.locked) { S.beat = null; S.pulse = 0; return; }
    if (k.beat) S.beat = { locked: true, period: 60 / k.bpm, last: t, inBar: k.inBar };
    S.pulse = k.pulse || 0;
  }
  function face(lm, w, h, bs, mat) {
    if (S.state === 'real' || S.tf.running) S.face = { lm, w: w || 1, h: h || 1 };
    if (C2 && !CLASSIC2 && lm) {      // (the Hatter countdown uses these too)
      // countdown 2.0: where his face usually sits (the slow average the Mask keeps too), and his last full frame
      const f = C2.faceHome(lm, w, h), H = S.home;
      if (f) { if (!H || H.w !== f.w || H.h !== f.h) S.home = f; else { const k = 0.004; H.cx += (f.cx - H.cx) * k; H.cy += (f.cy - H.cy) * k; H.iod += (f.iod - H.iod) * k; } }
      if (mat && bs) S.lastLive = { lm, bs, mat, w, h };
    }
  }
  function show(s) {
    if (!s || !Array.isArray(s.queue)) return;
    const W = root.VTMaskWire, list = [];
    for (const q of s.queue.slice(0, 4)) { if (!q || typeof q !== 'object') continue; const cover = W && W.picUrl ? W.picUrl(q.cover) : null; list.push({ title: q.title, artist: q.artist, cover }); }
    S.queue = Open.cleanQueue(list);
    for (const q of S.queue) if (q.cover && !S.covers.has(q.cover)) { const im = new root.Image(); S.covers.set(q.cover, im); im.src = '/api/pic?u=' + encodeURIComponent(q.cover); }
    if (S.cd) S.cd.setQueue(S.queue);
  }
  /** his face's points in page pixels: the camera picture fills the page (cover), flipped when Mirror is on. v9-cam's own mapping can be set with setCamMap. */
  function facePoints(W, H, mirror) {
    const F = S.face; if (!F || !F.lm) return null;
    const n = Math.floor(F.lm.length / 3), pts = new Float32Array(n * 2), k = Math.max(W / F.w, H / F.h), ox = (W - F.w * k) / 2, oy = (H - F.h * k) / 2;
    for (let i = 0; i < n; i++) {
      let x = F.lm[3 * i] * F.w * k + ox, y = F.lm[3 * i + 1] * F.h * k + oy;
      if (mirror) x = W - x;
      if (S.map) { const p = S.map(x, y, W, H); x = p[0]; y = p[1]; }
      pts[2 * i] = x; pts[2 * i + 1] = y;
    }
    return { pts, cols: null };
  }
  function rect(W, H, place) { const p = place || { zoom: 1, x: 0, y: 0 }; return { cx: W * (0.5 + p.x), cy: H * (0.5 - p.y) - 0.025 * H * p.zoom, h: H * 0.47 * p.zoom }; }

  /** a change of background: asked for now, done right after the Mask's next picture (which is kept and burns into the new one) */
  function swap(fn) { if (S.state !== 'off' || S.tf.running) { fn(); return false; } if (S.swap) { try { S.swap(); } catch (e) { /* the newer one counts */ } } S.swap = fn; return true; }
  function afterDraw(mask, canvas, o) {
    pickedStep(mask);
    const s0 = S.state;
    S.drawAt = performance.now();      // (Dec 18: js/v9-show-any.js takes a countdown over when the Mask stops drawing; this says it still draws)
    if (S.swap) {
      const fn = S.swap; S.swap = null;
      const ok = s0 === 'off' && !S.tf.running && layers(canvas) && S.gl.snapshot(canvas);
      try { fn(); } catch (e) { /* a background this Mask does not have */ }
      if (ok) fire('swap', mask);
    }
    // V9 FREEZE: 'nothing runs' only once the show layer is really gone. A burn ends with sparks still in the air, so the
    // layer stays up a moment longer: it must go on being drawn until they are out, and is then hidden (S.up). Returning
    // here while it was still shown left its last picture of the Mask over the live Mask: "the tracking froze".
    if (s0 === 'off' && !S.tf.running && !S.up) {                             // the Mask as always: nothing of this file runs
      // ... except once, a second or so after the Mask's first picture: the show layer is made and warmed, hidden
      if (!S.gl && !S.warmTried && ++S.idle > 45 && prepared(canvas)) { S.warmTried = true; layers(canvas); }
      return false;
    }
    const t = mask.clock(), dt = Math.min(0.1, Math.max(0, t - S.lastT)); S.lastT = t;
    const W = canvas.width, H = canvas.height;
    let view = null;
    let w2 = null;
    if (S.state === 'card' && S.cd) {
      view = S.view = S.cd.step(t, S.music ? beatFor(t) : beatInfo()); S.power = view.power;      // (COUNTDOWN MUSIC: beatFor)
      if (S.m3) return draw3(mask, canvas, o, t, view);      // THE HATTER COUNTDOWN draws itself (no show layer, no transform)
      if (S.m2) {
        // countdown 2.0: the brain tells the cables, the eyes and the light inside what to do; the Mask is the meter
        const w = w2 = S.m2.w = S.m2.cd.step(t, view), W2 = S.m2.wake;
        for (const x of w.send) W2.inbox.push(x); if (W2.inbox.length > 96) W2.inbox.splice(0, W2.inbox.length - 96);
        W2.fill = w.fill; W2.rich = w.rich; W2.life = w.life; W2.slack = w.slack; W2.tight = w.tight; W2.churn = w.churn; W2.seam = w.seam; W2.gem = w.gem; W2.flash = w.flash; W2.alive = w.alive; W2.lum = w.lum; W2.shut = w.blink; W2.arr = w.arrivals;
        try { cables().charge(w.charge); mask.setPlace(CARD2_PLACE); } catch (e) { /* home */ }
        // COUNTDOWN MUSIC: the drop is heard on this very frame, but the Mask was drawn before the brain saw the zero: it is
        // drawn once more, awake, so the hit is seen on the drop (not a frame later). Only while the song aims at this zero.
        if (w.zero && S.music && typeof mask.draw === 'function') { let aim = false; try { aim = S.music.aims(S.cd.endAt); } catch (e) { aim = false; } if (aim) { try { mask.draw(); } catch (e) { /* the next frame */ } } }
        // the zero: it comes alive, is seen alive a moment, then the same hand-over as before
        if (w.alive > 0.5) handsBack(S.m2);
        if (w.done && !S.cdFired && w.zeroAge >= ALIVE_HOLD) { toVoid(mask, canvas); return true; }      // (was: burned away to his real face; now the live Mask on the void)
      } else {
        try { mask.setPlace(CARD_PLACE); } catch (e) { /* home */ }
        if (view.done && !S.cdFired && view.doneAge >= 0.6) { toVoid(mask, canvas); return true; }      // (was: burned away to his real face; now the live Mask on the void)
      }
    }
    const s = S.tf.sample(t);
    if (s) for (const e of s.events) {
      if (e === 'style') { try { mask.setStyle(S.style); } catch (er) { /* classic */ } }
      if (e === 'impact') S.lastImpact = { kind: s.kind, on: s.on, at: Date.now() };
      if (e === 'done') {
        if (s.kind === 'cardToReal' || s.kind === 'toReal') { const was2 = !!S.m2; release2(); S.state = 'real'; S.cd = null; try { mask.setPlace(S.place); if (S.style !== 'classic' || was2) mask.setStyle('classic'); } catch (er) { /* home */ } }
        else if (s.kind === 'toMask') S.state = 'off';
      }
    }
    const running = !!s && !s.events.includes('done');
    if (S.queued && !S.tf.running && S.state !== 'card') { S.queued = false; toggle(mask, canvas); }      // the kept press
    const useShow = running || S.state === 'card' || (S.gl && S.gl.stats().embers > 0);
    // who shows: while this layer is up it carries the Mask's picture itself; in 'real' nothing covers his camera
    canvas.style.opacity = S.state === 'off' && !running ? '' : '0';
    S.showEl.style.display = useShow ? 'block' : 'none'; S.up = !!useShow;
    S.cardEl.style.display = S.state === 'card' ? 'block' : 'none';
    if (useShow) {
      const place = S.state === 'card' ? (S.m2 ? CARD2_PLACE : CARD_PLACE) : S.place;
      try {
        S.gl.draw({
          t, dt, steady: S.state === 'card' ? 'card' : S.state === 'off' ? 'mask' : null, tf: running ? s : null, mask: canvas, cam: null,
          card: view && w2 ? { look: 2, surge: 0.6 * w2.flash, beat: S.pulse, meter: w2.fill, rich: w2.rich, maskGain: 1, flash: 0.55 * w2.flash + (view.big && !view.done ? 0.10 * Math.exp(-view.tickAge / 0.15) : 0) }
            : view ? { surge: view.surge, beat: S.pulse, meter: view.meter, maskGain: 0.92 + 0.10 * S.pulse + 0.25 * Math.min(1, view.surge), flash: view.done ? Math.exp(-view.doneAge / 0.3) : view.big ? 0.25 * Math.exp(-view.tickAge / 0.15) : 0 } : {},
          face: running && s.kind === 'toMask' ? facePoints(W, H, !!(o && o.mirror)) : null, maskRect: rect(W, H, place),
        });
      } catch (e) { S.error = String(e && e.message ? e.message : e).slice(0, 160); stop(mask, canvas); return false; }
    }
    if (S.state === 'card') {
      try { if (S.m2) { if (S.card2) S.card2.draw(view, { t, w: S.m2.w, covers: S.covers }); } else S.card.draw(view, { t, beat: S.pulse, covers: S.covers }); } catch (e) { /* the next frame */ }
      // the card burns away with the line: what the line has passed is gone
      S.cardEl.style.clipPath = running && s.kind === 'cardToReal' ? 'inset(' + Math.max(0, Math.min(100, (s.front - 0.02) * 100)).toFixed(2) + '% 0 0 0)' : '';
    }
    return true;
  }
  root.VTShowPage = {
    prepareOffAir(canvas){
      if(S.gl||S.warmTried||S.state!=='off'||S.tf.running||S.up)return;
      S.warmTried=true;layers(canvas);
    },
    cmd, pick, event, audio, face, show, afterDraw, stop, rest, swap, holdsFace, beforeDraw, holdsLook,
    /** Dec 18 (js/v9-show-any.js): give a running countdown away (the Mask stopped drawing, or he switched host): the seconds
     *  left to the SAME zero and the taps / gifts so far; this page's card is put away, his look given back, its song plays on */
    handOff() {
      if (S.state !== 'card' || !S.cd || (S.view && S.view.done)) return null;
      const P = root.VTMaskPage, mask = P && P.debug ? P.debug.mask : null, canvas = P && P.debug ? P.debug.canvas : null;
      let t = null; try { t = mask ? mask.clock() : null; } catch (e) { t = null; }
      if (!Number.isFinite(t)) t = S.lastT;
      const remaining = S.cd.endAt - t, carry = carryOf() || { taps: S.cd.state.taps, gifts: S.cd.state.gifts, points: S.cd.state.points };
      const M = S.music; S.music = null;
      try { stop(mask, canvas); } finally { S.music = M; }
      return { remaining, carry };
    },
    /** THE HATTER COUNTDOWN: while it runs the room's events are its own (the tubes); the Mask's other gift / tap effects wait for the void */
    hasReservedLook: lost => !!(S.m3 && (lost.includes(S.m3.look) || lost.includes(S.m3.then))) ||
      !!(S.lookHold && lost.includes(S.lookHold.then)),
    ownsEvents: () => !!S.m3,
    // COUNTDOWN MUSIC: the Mask's ear while the song plays (js/mask-page.js), and a made engine for tools (an offline one)
    onMusic(fn) { S.musicSink = typeof fn === 'function' ? fn : null; },
    musicOwns() { try { return !!(S.music && S.music.feeding()); } catch (e) { return false; } },
    useMusic(engine) { S.music = engine || null; },
    musicStop() { if (S.music) { try { S.music.stop(0.5); } catch (e) { /* silent */ } } },      // the Mask is switched off: its song fades with it
    /** the hook for a hand gesture (v9-hands): the same as the Transform button */
    fire: () => { const P = root.VTMaskPage; const m = P && P.debug ? P.debug.mask : null, c = P && P.debug ? P.debug.canvas : null; return m && c ? toggle(m, c) : false; },
    /** camera mode's own picture -> page mapping (v9-cam), when it is there: (x, y, W, H) -> [x, y] */
    setCamMap(fn) { S.map = typeof fn === 'function' ? fn : null; },
    status() { const v = S.cd && S.state === 'card' ? S.view || null : null; return { state: S.state, running: S.tf.running, queued: !!S.queued, warm: !!S.gl, left: v ? Math.ceil(v.remaining) : 0, rest: v ? Math.round(v.remaining * 1000) / 1000 : 0, meter: v ? Math.round(v.meter * 100) / 100 : Math.round(S.power * 100) / 100, taps: v ? v.taps : 0, gifts: v ? v.gifts : 0, beat: !!S.beat, queue: S.queue.length, ms: S.gl ? Math.round(S.gl.stats().drawMs * 100) / 100 : 0, error: S.error, opened: S.opened || 0, h3: S.m3 && S.m3.f ? { phase: S.m3.f.phase, life: Math.round(S.m3.f.life * 1000) / 1000, lid: Math.round(S.m3.f.lid * 100) / 100, spiral: Math.round(S.m3.f.spiral * 100) / 100, riders: S.m3.f.riders.length, viewers: S.m3.f.viewers, hold: S.m3.hold, tubes: S.tubes ? S.tubes.stats() : null } : null, land: S.lastImpact ? S.lastImpact.on : '', music: S.music ? S.music.status() : null, c2: S.m2 && S.m2.w ? { fill: Math.round(S.m2.w.fill * 1000) / 1000, rich: Math.round(S.m2.w.rich * 100) / 100, pulses: S.m2.w.pulses, taps: S.m2.w.taps, hold: S.m2.hold, alive: S.m2.w.alive } : null }; },
    debug: S,
  };
  root.VTShowFire = root.VTShowPage.fire;
})(typeof globalThis !== 'undefined' ? globalThis : self);
