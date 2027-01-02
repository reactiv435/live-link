// V9 TRANSFORMS on the avatar page (V9-TRANSFORMS-NOTES.md): a change of face (Ryo, Melanie, the Mask in each of its
// styles) plays a transform instead of a cut. The brain is js/v9/face-tf-engine.js, the drawing js/v9/face-tf-gl.js.
//
// HOW THE PAGE SWITCHES FACES (and so how this works): one page holds both renderers. The heroes are Babylon on #stage
// (see-through; their background is the #bg element under it), the Mask is its own opaque WebGL canvas #maskc above it.
// An `avatar` message decides which one draws (js/avatar.js and js/mask-page.js both read it). So this file sits where
// the messages come in (js/avatar-boot.js asks VTBoot.gate first): a message that changes the face is held while the
// transform starts; its own canvas (#facetf, above both, under the HUD and the names) shows the old face's picture
// (live from its renderer: they hand over each finished frame, mask-page.js and Babylon's after-render), the message
// goes through at the swap point, and from then on the new face's renderer feeds it. Both renderers' canvases are
// hidden while it shows (it draws their pictures itself); at the end it shows exactly the new face, then gets out of
// the way. Nothing of it runs, and no message waits, unless the face changes between two faces while both are shown.
//
// The heroes' background is never copied: a hero is see-through in the layer, so what is behind it is what the page
// itself draws (#bg). When the background changes with the face, #bg2 (the page's own "old background on top" element,
// as js/v7-stage.js uses it) takes the old one's look (its class and picture: the page's own CSS draws it) and fades as
// the transform goes, or stays until the Mask covers everything. Any background the page can draw works.
//
// The layer looks after itself (fix round 1): a lost WebGL context ends a running transform as a cut at once and the
// next change makes a fresh canvas (after LOST_MAX losses changes of face cut, as before); between runs its big
// pictures go down to 1 x 1; after IDLE_DROP s of nothing it is dropped altogether and made again, its programs compiled
// without waiting, when the next change comes. A new face that does not come within the hold ends as a clean cut.
//
// Kill switch: avatar.html?tf=0 (every change cuts, as before). Camera mode: never (it keeps its own fade, and the
// avatar page still ignores show commands while it is on). The show opening (countdown card, its transform): while it
// runs, a change of face cuts as before (the two never draw over each other).
(function (root) {
  'use strict';
  const Boot = root.VTBoot, Eng = root.VTFaceTf, GLm = root.VTFaceTfGL, L = root.VTLogic;
  const params = new URLSearchParams(root.location ? root.location.search : '');
  // VTFaceTfRunning: true while a transform runs (from the change it holds until its layer has got out of the way),
  // false otherwise, false when transforms are off (?tf=0). The backgrounds' "Face's World" burn must not fire while it
  // is true (V9-TRANSFORMS-NOTES.md).
  root.VTFaceTfRunning = false;
  if (!Boot || !Eng || !GLm || params.get('tf') === '0' || typeof document === 'undefined') { root.VTFaceTfPage = null; return; }
  const MAX_SHORT = 720, MAX_LONG = 1280;      // the Mask's own size rule (js/mask-page.js): the layer costs what the Mask does
  const IDLE_DROP = 60, PREP_MAX = 0.8, LOST_MAX = 3, STALL = 3;      // s of nothing before the layer goes; s a run waits for it to be made again; losses
  const now = () => performance.now() / 1000;
  const smooth01 = (x) => { const k = x < 0 ? 0 : x > 1 ? 1 : x; return k * k * (3 - 2 * k); };
  const D = Eng.createDirector();
  const S = {
    gl: null, el: null, failed: '', shown: false, oldN: 0, newN: 0, runSince: 0, a: Boot.shown || Boot.initial || null, lastT: 0,
    beat: null, clock: null, au: null, hidden: [], count: 0, ends: 0, cut: 0, last: null, ms: 0, up: 0, warmAt: 0, warm: false, loop: false,
    side: null, co: [0.5, 0.45, 0.22], cn: [0.5, 0.45, 0.22], newKey: '', oldBg: '', scene: null, sceneTried: 0, error: '',
    prep: null, made: 0, losses: 0, drops: 0, why: '', idleSince: 0, snapM: null, sinceSnap: 0, bgx: null,
    gen: 0, frameAt: 0, stalls: 0, showCut: 0,
  };
  D.setCurrent(S.a);

  // ---------------------------------------------------------------- the layer
  function size() {
    const dpr = root.devicePixelRatio || 1, w = Math.max(2, Math.round(root.innerWidth * dpr)), h = Math.max(2, Math.round(root.innerHeight * dpr));
    const k = Math.min(1, MAX_SHORT / Math.min(w, h), MAX_LONG / Math.max(w, h));
    return { width: Math.max(2, Math.round(w * k / 2) * 2), height: Math.max(2, Math.round(h * k / 2) * 2) };
  }
  function newCanvas() {
    const el = document.createElement('canvas'); el.id = 'facetf';
    el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;z-index:2;pointer-events:none';
    const mk = document.getElementById('maskc');
    if (mk && mk.parentNode) mk.parentNode.insertBefore(el, document.getElementById('maskhud') || mk.nextSibling); else document.body.appendChild(el);
    return el;
  }
  function removeCanvas(el) { try { if (el && el.parentNode && el.parentNode.removeChild) el.parentNode.removeChild(el); } catch (e) { /* gone already */ } }
  /** the layer, made now (the first one: the warm-up, unseen, or a change of face before it) */
  function layer() {
    if (S.gl || S.failed) return S.gl;
    let el = null;
    try { el = newCanvas(); S.gl = GLm.create(el, { ...size(), onLost: lostSoon }); S.el = el; S.made++; S.idleSince = now(); }
    catch (e) { S.failed = String(e && e.message || e).slice(0, 160); S.gl = null; S.el = null; removeCanvas(el); }
    return S.gl;
  }
  /** a layer for a transform: there, or being made again without waiting (its programs compile meanwhile) */
  function ensureLayer() {
    if (S.gl && S.gl.lost) lostNow();
    if (S.failed) return false;
    if (S.prep && S.prep.warm && !D.running) S.prep.at = now();      // (the warm-up began it earlier: this change gets its own wait)
    if (S.gl || S.prep) return true;
    if (S.made > 0 && typeof GLm.precompile === 'function') {
      let el = null;
      try { el = newCanvas(); S.prep = { el, sz: size(), h: GLm.precompile(el), at: now() }; return true; }
      catch (e) { S.failed = 'prepare: ' + String(e && e.message || e).slice(0, 140); removeCanvas(el); S.prep = null; return false; }
    }
    return !!layer();
  }
  /** the layer being made again: is it there now? */
  function prepStep() {
    const p = S.prep; if (!p) return !!S.gl;
    if (p.h.lost) { S.prep = null; removeCanvas(p.el); lostCount(); return false; }
    if (!p.h.done()) return false;
    S.prep = null;
    try { S.gl = GLm.create(p.el, { ...p.sz, onLost: lostSoon }); S.el = p.el; S.made++; }
    catch (e) { S.failed = String(e && e.message || e).slice(0, 160); S.gl = null; S.el = null; removeCanvas(p.el); return false; }
    return true;
  }
  /** away with the layer, its context and its canvas ('idle': nothing for a while; 'lost': its context was lost) */
  function dropLayer(why) {
    if (S.shown) show(false);
    const g = S.gl, el = S.el;
    S.gl = null; S.el = null; S.warm = false;
    if (S.prep) { removeCanvas(S.prep.el); S.prep = null; }
    try { if (g && g.destroy) g.destroy(); } catch (e) { /* gone anyway */ }
    removeCanvas(el);
    if (why === 'idle') S.drops++;
    S.why = why;
  }
  function lostCount() { S.losses++; if (S.losses >= LOST_MAX) S.failed = 'WebGL context lost ' + S.losses + ' times: changes of face cut'; }
  /** its context was lost: a running transform ends as a cut at once (the faces are back this very moment), the next
   * change makes a fresh canvas (fix round 1, C1) */
  function lostNow() {
    if (!S.gl) return;
    if (D.running) { run(D.abort()); S.cut++; }
    show(false); bgEnd();
    dropLayer('lost'); lostCount();
  }
  const lostSoon = () => { try { lostNow(); } catch (e) { S.error = 'lost: ' + String(e && e.message || e).slice(0, 120); } };
  const maskPage = () => root.VTMaskPage || null;
  const maskCanvas = () => { const P = maskPage(); return P && P.debug ? P.debug.canvas : document.getElementById('maskc'); };
  const theMask = () => { const P = maskPage(); return P && P.debug ? P.debug.mask : null; };
  const vt = () => root.__vt || null;
  function hide(on) {
    if (on) {
      const list = [document.getElementById('stage'), maskCanvas()].filter(Boolean);
      for (const c of list) if (!S.hidden.includes(c)) { S.hidden.push(c); c.style.opacity = '0'; }
    } else {
      const now2 = maskCanvas(); if (now2 && !S.hidden.includes(now2) && now2.style.opacity === '0') S.hidden.push(now2);
      for (const c of S.hidden.splice(0)) c.style.opacity = '';
    }
  }
  function show(on) {
    if (!S.el) { if (!on) hide(false); return; }
    if (on === S.shown) { if (on) hide(true); return; }
    S.shown = on; S.el.style.display = on ? 'block' : 'none'; hide(on);
  }

  // ---------------------------------------------------------------- the heroes' background: what the page draws (#bg), never a copy of its CSS (fix round 1, I6)
  const bgShown = (el) => !!(el && el.style.display && el.style.display !== 'none');
  function bgStart(oldHero, newHero, sameBg) {
    bgEnd();
    if (!oldHero || sameBg) return;
    const bg = document.getElementById('bg'), b2 = document.getElementById('bg2');
    const x = { b2: null, cls: '', img: '', fade: newHero, inEl: null };
    if (bg && b2 && bgShown(bg)) {
      // the old background on top, as the page draws it (the same classes, the same picture), before the message
      // paints the new one under it at the swap
      x.cls = bg.className || ''; x.img = bg.style.backgroundImage || '';
      b2.className = x.cls; b2.style.backgroundImage = x.img; b2.style.transition = 'none'; b2.style.opacity = '1'; b2.style.display = 'block';
      x.b2 = b2;
    }
    S.bgx = x;
  }
  const ours = (x) => !!(x && x.b2 && x.b2.className === x.cls && (x.b2.style.backgroundImage || '') === x.img);
  /** at the swap #bg became the new face's: the old one had none, so the new one comes in with the transform */
  function bgSwap() {
    const x = S.bgx; if (!x || !x.fade || x.b2) return;
    const bg = document.getElementById('bg');
    if (bgShown(bg)) { bg.style.opacity = '0'; x.inEl = bg; }
  }
  /** how far the new background has come in (it goes with each kind's own sweep) */
  const bgMix = (kind, u) => (kind === 'scan' ? smooth01(u / 0.84) : smooth01((u - (kind === 'shatter' ? 0.1 : 0.15)) / 0.65));
  function bgStep(s) {
    const x = S.bgx; if (!x || !s) return;
    const k = bgMix(s.kind, s.u);
    if (x.fade && ours(x)) x.b2.style.opacity = (1 - k).toFixed(3);      // (to a Mask it stays: the Mask covers all at the end)
    if (x.inEl) x.inEl.style.opacity = k.toFixed(3);
  }
  function bgEnd() {
    const x = S.bgx; S.bgx = null; if (!x) return;
    if (ours(x)) { const b = x.b2; b.style.display = 'none'; b.style.opacity = ''; b.style.transition = ''; b.className = ''; b.style.backgroundImage = ''; }
    if (x.inEl) x.inEl.style.opacity = '';
  }

  // ---------------------------------------------------------------- where each face sits (for the effects' centre)
  function placeOf(a) {
    if (!a || !a.on) return [0.5, 0.45, 0.22];
    if (a.mask) {
      let p = null; try { const m = theMask(); p = m && m.stats ? m.stats().place : null; } catch (e) { p = null; }
      p = p || { zoom: a.zoom || 1, x: a.offsetX || 0, y: a.offsetY || 0 };
      return [0.5 + (a.mirror ? -1 : 1) * (p.x || 0), 0.5 - (p.y || 0) - 0.025 * (p.zoom || 1), 0.235 * (p.zoom || 1)];
    }
    const z = a.zoom || 1, y = a.offsetY || 0, x = a.offsetX || 0;
    return [0.5 - x * 0.5, 0.42 - y, 0.2 * z];
  }
  const isMaskKey = (k) => /^mask:/.test(k), isHeroKey = (k) => /^hero:/.test(k);

  // ---------------------------------------------------------------- may a transform run now?
  function showBusy() { try { const P = root.VTShowPage, st = P && typeof P.status === 'function' ? P.status() : null; return !!(st && (st.state !== 'off' || st.running || st.queued)); } catch (e) { return false; } }
  function oldDrawn(key) {
    if (isMaskKey(key)) { const P = maskPage(); let st = null; try { st = P ? P.status() : null; } catch (e) { st = null; } const c = maskCanvas(); return !!(st && st.drawn && c && c.style.display !== 'none'); }
    if (isHeroKey(key)) { const v = vt(); return !!(v && v.debug && v.debug.ready && !Boot.covered); }
    return false;
  }
  function canRun() {
    if (S.failed || (root.document && document.hidden && !Boot.MANUAL)) return false;
    if (showBusy()) return false;
    if (!oldDrawn(D.current)) return false;
    if (!ensureLayer()) return false;
    hookHeroes();
    return true;
  }
  /** the face a change goes to can show at once: a hero needs the heroes loaded (VTuber debug.ready), else the hold would
   * keep a still Mask up to 2.5 s; the Mask and its styles are waited for by newReady() as before (hardening, Dec 3) */
  function targetReady(key) { if (!isHeroKey(key)) return true; const v = vt(); return !!(v && v.debug && v.debug.ready); }
  function kindOf(a) { const list = L && L.faceTfOffered ? L.faceTfOffered() : Eng.KINDS; return Eng.pick(a && a.faceTf, list); }

  // ---------------------------------------------------------------- the beat ("land on the beat"): our own clock, fed with the music the page hears
  function music(m) {
    if (!Array.isArray(m.f) || m.f.length < 8) return;
    const f = m.f, t = now();
    // what the transform hears while it runs (its seams pulse on the beat, the impact hits harder on a kick / a big hit)
    S.au = { beat: +f[3] || 0, bass: +f[0] || 0, level: +f[6] || 0, hitAt: +f[5] > 0 ? t : S.au ? S.au.hitAt : null, at: t };
    if (!root.VTBeat) return;
    if (!S.a || !S.a.faceTfBeat) { S.clock = null; S.beat = null; return; }
    if (!S.clock) S.clock = root.VTBeat.createClock();
    let k = null; try { k = S.clock.push({ bass: f[0], mid: f[1], high: f[2], beat: f[3], kick: f[4], hit: f[5], level: f[6], bright: f[7] }, t); } catch (e) { k = null; }
    if (!k || !k.locked) { S.beat = null; return; }
    if (k.beat) S.beat = { locked: true, period: 60 / k.bpm, last: t, inBar: k.inBar };
  }

  // ---------------------------------------------------------------- the messages
  let deliverFn = null;
  function run(actions) {
    for (const x of actions) {
      if (x.do === 'deliver' || x.do === 'swap') {
        if (x.do === 'swap') swapped();
        if (x.msg) { const a = L.readAvatarMessage(x.msg); if (a) S.a = a; deliverFn(x.msg); }
        if (x.do === 'swap') afterSwap();
      } else if (x.do === 'end') ended();
    }
  }
  /** VTBoot.gate: every message, before the pages hear it. true = taken (it is delivered here, now or later) */
  // STAGE (Dec 18 playtest): a change to a 3D host whose model is not in memory yet is HELD here while it loads
  // (js/avatar.js prepareHost): the old look stays on screen and keeps moving, and the change (with its transform)
  // happens when the new host can draw. Only the newest message for that face is kept; a change to any other face,
  // or HOLD_LOAD_MAX s without the model, lets it through as before (the page's own loading cover).
  const HOLD_LOAD_MAX = 12;
  let held = null;
  function holdFor(m, a, to) {
    if (D.running || to === D.current || !isHeroKey(to) || D.current === 'off') return false;
    if (S.heldDone && S.heldDone.key === to && now() - S.heldDone.at < 20) return false;      // one wait per pick: a model that could not be made goes on to the page's own loading and failure path
    const v = vt(); let wait = null;
    try { wait = v && typeof v.prepareHost === 'function' ? v.prepareHost(a) : null; } catch (e) { wait = null; }
    if (!wait || typeof wait.then !== 'function') return false;
    const h = held = { key: to, msg: m, at: now(), timer: 0 };
    const go = () => { if (held !== h) return; held = null; clearTimeout(h.timer); S.heldDone = { key: h.key, at: now() }; S.holds = (S.holds || 0) + 1; try { Boot.route(h.msg); } catch (e) { S.error = 'hold: ' + String(e && e.message || e).slice(0, 120); } };
    h.timer = setTimeout(go, HOLD_LOAD_MAX * 1000);
    const busy = v.hostMemory?.warming || v.hostMemory?.loading;
    if (busy && busy !== a.character) {
      wait.then(() => {
        if (held !== h) return;
        // The single decoder was busy with a different host. Retain the
        // same deadline and only prepare the still-current selection.
        try {
          const next = v.prepareHost(a);
          if (next?.then) { next.then(go, go); return; }
        } catch (_) { /* the foreground loader handles the failure */ }
        go();
      }, go);
    } else wait.then(go, go);
    return true;
  }
  function gate(m, deliver) {
    deliverFn = deliver;
    if (!m || typeof m !== 'object') return false;
    if (m.t === 'mask-audio') { try { music(m); } catch (e) { /* only the beat */ } return false; }
    if (m.t !== 'avatar') return false;
    const a = L.readAvatarMessage(m); if (!a) return false;
    const t = now();
    try {
      const to0 = Eng.faceKey(a);
      if (S.heldDone && S.heldDone.key !== to0) S.heldDone = null;
      if (held) {
        if (held.key === to0) { held.msg = m; return true; }      // the same change, newer settings: still waiting for its model
        clearTimeout(held.timer); held = null;                    // he picked something else: the wait is over
      }
      if (holdFor(m, a, to0)) return true;
    } catch (e) { held = null; }
    let acts;
    try {
      const was = D.running, to = Eng.faceKey(a), ok = !D.running && to !== D.current && Eng.isFace(to) && Eng.isFace(D.current) ? targetReady(to) && canRun() : true;
      acts = D.offer(m, a, t, { kind: kindOf(a), canRun: ok, beat: a.faceTfBeat ? S.beat : null, onBeat: !!a.faceTfBeat });
      if (!was && D.running) started(a);
      if (was && !D.running) { ended(); }
    } catch (e) { S.error = String(e && e.message || e).slice(0, 160); return false; }
    run(acts);
    if (!D.running && S.shown) ended();
    return true;
  }

  // ---------------------------------------------------------------- one transform
  const bgName = (x) => (x && typeof x.bg === 'string' ? x.bg : 'transparent');
  function started(a) {
    S.oldN = 0; S.newN = 0; S.runSince = now(); S.count++; S.lastT = now(); S.snapM = null; S.sinceSnap = 0;
    const from = D.current, to = Eng.faceKey(a);
    const oldHero = isHeroKey(from), newHero = isHeroKey(to);
    // a hero is see-through in the layer (the page's own background is behind it); the same background on both sides:
    // only the figures transform, the background stays as it is
    S.oldBg = bgName(S.a);
    const sameBg = oldHero && newHero && S.oldBg === bgName(a);
    S.side = { oldFlip: isMaskKey(from) && !!(S.a && S.a.mirror), newFlip: isMaskKey(to) && !!a.mirror, sameBg, oldOpq: !oldHero, newOpq: !newHero };
    S.co = placeOf(S.a); S.cn = placeOf(a);
    S.newKey = Eng.faceKey(a);
    bgStart(oldHero, newHero, sameBg);
    // the last run's pictures are gone (never shown again: fix round 1, I3); the big pictures are made now, not in a frame
    if (S.gl) { try { S.gl.reset(); S.gl.grow(); } catch (e) { S.error = 'reset: ' + String(e && e.message || e).slice(0, 120); } }
    const r = D.run;
    if (r && r.kind === 'shatter' && GLm.prepareShards) { try { const z = S.gl || size(); GLm.prepareShards(z.width / z.height, S.cn, r.seed | 0); } catch (e) { /* made in its first frame then */ } }
    loop();
  }
  function swapped() { /* the old face's last picture stays in the layer: from now on only the new face is read */ }
  function afterSwap() {
    const a = S.a, key = Eng.faceKey(a), newHero = isHeroKey(key), r = D.run, oldHero = !!(r && isHeroKey(r.from));
    S.newKey = key; S.newN = 0; S.snapM = null; S.sinceSnap = 0;
    S.side.newFlip = isMaskKey(key) && !!a.mirror;
    S.side.newOpq = !newHero;
    S.side.sameBg = oldHero && newHero && S.oldBg === bgName(a);
    S.cn = placeOf(a);
    bgSwap();
    styleSnapStep();      // (only once the style says it is made: a snap before that would hold it at nothing)
  }
  function ended() {
    show(false);
    bgEnd();
    // between runs the layer holds next to nothing: its big pictures go down to 1 x 1 (fix round 1, I5)
    if (S.gl) { try { S.gl.clear(); if (!D.running) S.gl.shrink(); } catch (e) { /* the next run */ } }
    S.ends++; S.idleSince = now();
  }
  /** the new style shows whole at once (the layer is its transform; the style's own slow change would play twice) */
  function snapStyle() {
    if (!isMaskKey(S.newKey)) return;
    const m = theMask(); if (m && typeof m.styleSnap === 'function') { try { m.styleSnap(); } catch (e) { /* its own change then */ } }
  }
  /** a Mask style: snapped whole the moment its own ready signal says it is made; one picture later it is shown (I2) */
  function styleSnapStep() {
    const m = theMask(); if (!m) return;
    if (S.snapM === m) { S.sinceSnap++; return; }
    const want = S.newKey.slice(5).split('+')[0]; let ss = null;      // (V9 JOURNEY: 'mask:core+wormhole' = the style core)
    try { ss = m.styleStats ? m.styleStats() : null; } catch (e) { ss = null; }
    if (!ss || want === 'classic') return;
    if (typeof ss.ready !== 'boolean') { if (!(ss.shown >= 0.97)) snapStyle(); return; }      // (a Mask without the signal: as before)
    if (ss.style === want && ss.ready) { snapStyle(); S.snapM = m; S.sinceSnap = 0; }
  }
  function newReady() {
    if (S.newN < 2) return false;
    const key = S.newKey;
    if (isMaskKey(key)) {
      const P = maskPage(), m = theMask(); let st = null, ss = null;
      try { st = P ? P.status() : null; ss = m && m.styleStats ? m.styleStats() : null; } catch (e) { st = null; ss = null; }
      if (!st || !st.drawn) return false;
      const want = key.slice(5).split('+')[0];      // (V9 JOURNEY)
      if (!ss) return want === 'classic';
      if (want === 'classic') return !(ss.shown > 0.002);
      if (ss.failed) return true;                         // the style cannot be made: the Mask shows without it, nothing to wait for
      if (ss.style !== want) return false;
      if (typeof ss.ready !== 'boolean') return ss.shown >= 0.97;
      // its own ready signal, not how much of it shows (the Visualizer and the V8 effects hold that below 1 for good)
      return ss.ready && S.snapM === m && S.sinceSnap >= 1;
    }
    if (isHeroKey(key)) { const v = vt(); return !!(v && v.debug && v.debug.ready && (typeof v.hostShown !== 'function' || v.hostShown(key.slice(5)))); }
    return true;
  }

  // ---------------------------------------------------------------- the renderers hand over each finished picture (same task: their buffers are not kept)
  function take(fromMask, canvas) {
    if (!D.running || !S.gl || S.gl.lost) return;
    const r = D.run; if (!r) return;
    const which = r.swapped ? 'new' : 'old', key = r.swapped ? S.newKey : r.from;
    if (fromMask !== isMaskKey(key)) return;
    const b = performance.now();
    try { S.gl.upload(which, canvas); if (which === 'old') S.oldN++; else S.newN++; } catch (e) { S.error = 'upload: ' + String(e && e.message || e).slice(0, 120); }
    const d = performance.now() - b; S.ms += d; S.up += d;
    if (which === 'new' && fromMask) styleSnapStep();
  }
  function afterMask(m, canvas) { if (D.running) take(true, canvas); }
  function hookHeroes() {
    if (S.scene || S.sceneTried > 20) return;
    S.sceneTried++;
    try {
      const B = root.BABYLON, stage = document.getElementById('stage');
      const list = B ? (B.EngineStore && B.EngineStore.Instances) || (B.Engine && B.Engine.Instances) || [] : [];
      const eng = list.find((e) => e && e.getRenderingCanvas && e.getRenderingCanvas() === stage);
      const scene = eng && eng.scenes && eng.scenes[0];
      if (!scene) return;
      S.scene = scene;
      scene.onAfterRenderObservable.add(() => { if (D.running) take(false, stage); });
    } catch (e) { /* the heroes then cut as before */ }
  }

  // ---------------------------------------------------------------- the frame
  function cutNow() { run(D.abort()); ended(); S.cut++; S.loop = false; }
  function frame() {
    S.frameAt = now();
    if (S.gl && S.gl.lost) lostNow();
    if (!D.running) { if (S.shown) ended(); idleWork(); S.loop = false; return false; }
    // the show opening came up mid-run (fix round 2, minor 1): a cut this frame, so the two never draw over each other
    if (showBusy()) { S.showCut++; cutNow(); return false; }
    const t = now(), r = D.run;
    // the layer is being made again (it was dropped while idle, or its context was lost): the run waits for it, its
    // clock standing still; too long = a cut (what compiles goes on: the next change takes it)
    if (S.prep || !S.gl) {
      if (!prepStep()) {
        if (S.failed || !S.prep || t - S.prep.at > PREP_MAX) { cutNow(); return false; }
        D.pause(t); return true;
      }
      S.runSince = t;
    }
    if (r && r.phase !== 'lead' && !r.swapped && S.oldN < 1) {
      // the old face has not handed over a picture yet (it is about to): wait for it, a moment at most
      if (t - S.runSince > 0.4) { cutNow(); return false; }
      D.pause(t); return true;
    }
    const ready = newReady();
    // the new face did not come within the hold: a clean cut, never a stale or a half-made picture (fix round 1, I3)
    if (r && r.swapped && !ready && r.held >= Eng.HOLD_MAX - 1e-6) { cutNow(); return false; }
    const b = performance.now();
    const out = D.tick(t, { ready, canRun: canRun() });
    const over = out.actions.some((x) => x.do === 'end');
    run(out.actions);
    if (over && D.running && D.target) started(D.target);        // the change that waited plays now
    if (out.sample && S.gl && !over) {
      try {
        S.gl.draw({ s: out.sample, t, dt: t - S.lastT, side: S.side, have: [S.oldN > 0, S.newN > 0], co: S.co, cn: S.cn, au: S.au && t - S.au.at < 0.5 ? S.au : null });
        show(true); bgStep(out.sample);
        S.last = { kind: out.sample.kind, u: out.sample.u, hold: out.sample.hold, swapped: out.sample.swapped };
      } catch (e) { S.error = 'draw: ' + String(e && e.message || e).slice(0, 120); cutNow(); }
    }
    S.ms += performance.now() - b; S.lastT = t;
    if (!D.running) { if (S.shown) ended(); S.loop = false; return false; }
    return true;
  }
  function loop() {
    if (S.loop || Boot.MANUAL) return;
    S.loop = true; S.frameAt = now();
    const gen = ++S.gen;
    const step = () => {
      if (gen !== S.gen) return;
      let more = false;
      try { more = frame(); } catch (e) {
        // a throw anywhere in the frame (a page the message went to, the engine): a cut now, the faces back (hardening, Dec 3)
        S.error = 'frame: ' + String(e && e.message || e).slice(0, 120);
        try { cutNow(); } catch (e2) { try { ended(); } catch (e3) { /* the faces are shown again by ended() */ } }
        S.loop = false; return;
      }
      if (more) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** while nothing runs: the layer goes after IDLE_DROP s (I5); the shatter's pieces are made ahead, one at a time (I4) */
  function idleWork() {
    if (D.running || S.shown) return;
    if ((S.gl || S.prep) && now() - S.idleSince > IDLE_DROP) dropLayer('idle');
    prepIdle();
  }
  function prepIdle() {
    if (typeof GLm.prepareShards !== 'function' || !S.a || !S.a.on) return;
    try {
      const z = S.gl || size(), asp = z.width / z.height;
      for (const f of [placeOf({ ...S.a, mask: true }), placeOf({ ...S.a, mask: false })]) for (let k = 0; k < 4; k++) if (GLm.prepareShards(asp, f, k)) return;
    } catch (e) { /* made when they are needed then */ }
  }

  // ---------------------------------------------------------------- warm-up: the layer's programs once, unseen, a while after the first face is drawn
  // (Dec 31) its programs are compiled beside the picture, then it is made, then it is drawn once: three moments. All of it
  // in one was a second or more without a picture, just after the first Mask had come out from behind the emblem.
  function warmStep() {
    setTimeout(() => {
      if (S.warm || S.failed) return;
      if (D.running || S.shown || !(S.gl || S.prep)) { S.warmAt = 0; return; }      // the page's 1 s timer asks again after it
      try {
        if (S.gl) { S.gl.warm(); S.warm = true; S.idleSince = now(); hookHeroes(); prepIdle(); return; }
        if (prepStep()) S.idleSince = now();
      } catch (e) { S.failed = S.failed || 'warm: ' + String(e && e.message || e).slice(0, 120); return; }
      warmStep();
    }, 50);
  }
  /** the first Mask is being made and the emblem is up. The first drawing of this layer stops the whole picture for a second
   *  or more (the card compiles the big program again, for two pictures at once): here nobody sees it, 1.5 s later everybody */
  function behindEmblem() {
    try { return root.VTMaskPage.debug.S.making === true && ['wait', 'idle', 'cover'].includes(root.RVStageHold.status().mode); } catch (e) { return false; }
  }
  function warmSoon(wait = 1500) {
    if (S.warm || S.warmAt || (S.prep && !S.prep.warm)) return;
    S.warmAt = Date.now();
    if (S.prep) { warmStep(); return; }
    setTimeout(() => {
      if(S.warm)return;
      if (D.running || S.shown || S.prep) { S.warmAt = 0; return; }      // mid-run: not now (the page's 1 s timer asks again after it; hardening, Dec 3)
      if (!S.gl && !S.failed && typeof GLm.precompile === 'function') {
        let el = null;
        try { el = newCanvas(); S.prep = { el, sz: size(), h: GLm.precompile(el), at: now(), warm: true }; S.idleSince = now(); warmStep(); }
        catch (e) { S.prep = null; removeCanvas(el); S.failed = 'warm: ' + String(e && e.message || e).slice(0, 120); }
        return;
      }
      try { if (layer()) { S.gl.warm(); S.warm = true; S.idleSince = now(); } hookHeroes(); prepIdle(); } catch (e) { S.failed = S.failed || 'warm: ' + String(e && e.message || e).slice(0, 120); }
    }, wait);
  }
  /** the frames stopped mid-run (OBS stops a hidden source's frames, its timers go on): a cut from the timer, so the
   * faces are never left hidden under the layer's still picture (fix round 2, minor 7; the v9-freeze lesson) */
  function stallCheck() {
    if (!D.running || now() - S.frameAt < STALL) return;
    S.stalls++; S.gen++; cutNow();
  }
  if (!Boot.MANUAL) setInterval(() => { stallCheck(); if (!S.warm && S.a && S.a.on) { if (behindEmblem()) warmSoon(0); else if (oldDrawn(D.current)) warmSoon(); } if (!S.scene && root.BABYLON) hookHeroes(); idleWork(); }, 1000);

  Boot.cancelCast = lost => {
    const hit = key => lost.includes(String(key || '').split(':')[1]);
    if (![D.current,D.run?.from,D.run?.to,D.queued].some(hit)) return false;
    if (D.running) D.abort(); // Do not deliver the queued, revoked selection.
    ended();
    S.loop = false;
    return true;
  };
  Boot.resetCast = next => { S.a = L.readAvatarMessage(next); D.setCurrent(S.a); };
  Boot.gate = gate;
  const busy = () => !!(D.running || S.shown);
  try { Object.defineProperty(root, 'VTFaceTfRunning', { get: busy, configurable: true, enumerable: true }); } catch (e) { /* stays false */ }
  root.VTFaceTfPage = {
    afterMask,
    prepareOffAir(){
      if(S.warm||S.prep||S.failed||S.made||S.a?.on||D.running||S.shown)return;
      S.warmAt=Date.now();
      if(layer()){S.gl.warm();S.warm=true;S.idleSince=now();}
      hookHeroes();
    },
    /** true while a transform runs (the same as window.VTFaceTfRunning) */
    busy,
    /** Ruling R25: multiply the hook extras (gear, cable, backdrop, glow) of the Mask style `look` by this, every frame */
    hookWeight(look) { return D.hookWeight(look); },
    /** tools: one frame of the layer (a stepped clock drives the page), and its programs once */
    frame, warm() { if (layer()) { S.gl.warm(); S.warm = true; S.idleSince = now(); } hookHeroes(); return S.warm; },
    status() {
      const r = D.run;
      return { running: D.running, current: D.current, run: r, queued: D.queued, shown: S.shown, count: S.count, ends: S.ends, cut: S.cut, warm: S.warm, failed: S.failed, error: S.error, last: S.last,
        gl: S.gl ? S.gl.stats() : null, beat: !!S.beat, layer: S.gl ? 'made' : S.prep ? 'making' : 'none', made: S.made, losses: S.losses, drops: S.drops, why: S.why, stalls: S.stalls, showCut: S.showCut };
    },
    debug: {
      S, D, finish() { if (S.gl) { const g = S.el.getContext('webgl2'); g.finish(); } }, takeMs() { const v = S.ms; S.ms = 0; return v; }, takeUp() { const v = S.up; S.up = 0; return v; },
      /** tools: lose the layer's context (as a GPU reset does), or let the layer think it has been idle for `s` seconds */
      lose() { const g = S.el && S.el.getContext('webgl2'), x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return !!x; },
      idle(s) { S.idleSince -= s; return S.idleSince; },
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
