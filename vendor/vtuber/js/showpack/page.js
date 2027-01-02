// DEC 9 SHOW PACK: THE AVATAR PAGE'S GLUE. It hears the board's presses ({ t: 'v9-showpack', do } on the relay, the
// same road as the soundboard), runs the sequencer (js/showpack/seq.js) on the page's clock and draws its picture
// (js/showpack/layer.js) on one canvas over the Mask. What a beat needs of the page it does here:
//   a sound      the board's own player (js/v9-board-sfx.js, when that file is on the page; without it: silent)
//   a flash      asked of the page's ONE flash ledger (js/v9/flash-ledger.js: 3 starts a second, all sources together);
//                a refused flash is simply not drawn, the rest of the beat goes on
//   a shake      the Mask's canvases are nudged with the CSS `translate` / `scale` properties (they never touch a
//                `transform` another file set) and grown up to 4.5 % meanwhile (always more than they move), so no edge of the page ever shows what is under it
//   a world      through the Mask's page (mask-page.js hands its own setter over: attach / swap), so his pick, the
//                shuffle and this pack never disagree about the world that is on
// and it keeps the tracking fallback (the idle face) and the short hold of a lost hand for mask-page.js.
// Nothing is made until the first press: no canvas, no font, no frame loop. Kill switch: avatar.html?showpack=0.
// mask-page.js hooks (all guarded, all one-liners): attach(host), swap(fn, from, to), face(f), idle(now), hands(list).
'use strict';
(function (root) {
  const Seq = root.VTShowPackSeq, Layer = root.VTShowPackLayer, Boot = root.VTBoot;
  const doc = root.document;
  if (!Seq || !Layer || !doc) return;
  if (/[?&]showpack=0(?:&|$)/.test((root.location && root.location.search) || '')) return;
  const now = () => root.performance.now();
  const HERE = (() => { try { const s = doc.currentScript && doc.currentScript.src; return s ? s.replace(/js\/showpack\/[^/]*$/, '') : ''; } catch (e) { return ''; } })();

  const dir = Seq.createDirector({ seed: (Date.now() % 100000) + 1 });
  const idle = Seq.createIdle(), coast = Seq.createHandCoast(), gifters = Seq.createGifters();
  const clock = root.VTBeat && typeof root.VTBeat.createClock === 'function' ? root.VTBeat.createClock() : null;
  const S = { host: null, canvas: null, layer: null, raf: 0, vol: 0.8, beatAt: -1e9, bpm: 0, locked: false, pulse: 0, audioAt: -1e9, shake: 0, shakeAt: 0, shaken: false, swaps: new Map(), lastN: -1, ackAt: 0, ackKey: '', errors: 0, fired: 0, fontAsked: false, first: '' };

  // ---------------------------------------------------------------- the canvas, made on the first press
  function fonts() {
    if (S.fontAsked || typeof root.FontFace !== 'function' || !doc.fonts) return; S.fontAsked = true;
    // only Chakra Petch is vendored; Unbounded and Oxanium stay on the CSS fallback (asking for their absent files 404'd on every load). Add them back to this list once their woff2 files sit in vendor/fonts
    for (const [fam, file, weight] of [['Chakra Petch', 'ChakraPetch-Bold.woff2', '700']]) {
      try { const f = new root.FontFace(fam, 'url(' + HERE + 'vendor/fonts/' + file + ') format("woff2")', { weight }); f.load().then((x) => doc.fonts.add(x), () => {}); } catch (e) { /* the fallback */ }
    }
  }
  function ensure() {
    if (S.layer) return true;
    try {
      const c = doc.createElement('canvas'); c.id = 'showpack';
      c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;z-index:8;pointer-events:none;';
      doc.body.appendChild(c); S.canvas = c; size();
      S.layer = Layer.create(c, { seq: Seq, document: doc }); fonts();
      return true;
    } catch (e) { S.errors++; S.layer = null; return false; }
  }
  function size() {
    const c = S.canvas; if (!c) return;
    const w = Math.max(2, Math.min(1080, Math.round(root.innerWidth || 1080))), h = Math.max(2, Math.min(1920, Math.round(root.innerHeight || 1920)));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  }

  // ---------------------------------------------------------------- what the cues do
  const mask = () => { try { return S.host && S.host.mask ? S.host.mask() : null; } catch (e) { return null; } };
  const camOn = () => { try { return !!(S.host && S.host.cam && S.host.cam()); } catch (e) { return false; } };
  function sfx(id) { try { const p = root.VTBoardSfx && root.VTBoardSfx.player; if (p && typeof p.play === 'function') p.play(id, S.vol); } catch (e) { /* silent on stream */ } }
  function flash(big, k) {
    let ok = true;
    try { const L = root.VTFlashLedger && root.VTFlashLedger.page(); if (L) ok = L.ask('showpack', { big: !!big }); } catch (e) { ok = false; }
    if (ok && S.layer) S.layer.flash(now() / 1000, k);
    return ok;
  }
  function setWorld(to) {
    const m = mask(); if (!m || typeof m.setBackground !== 'function') return false;
    const fn = S.swaps.get(to); S.swaps.clear();
    try { if (fn) fn(); else m.setBackground(to); return true; } catch (e) { S.errors++; return false; }
  }
  /** the world the show opens into: his pick, or the default when his pick is the plain Black */
  function firstWorld() {
    let w = ''; try { w = S.host && S.host.world ? String(S.host.world() || '') : ''; } catch (e) { w = ''; }
    return w && w !== 'black' ? w : Seq.DEFAULT_WORLD;
  }
  function beatNow(t) {
    if (!S.locked || !(S.bpm > 0) || t - S.audioAt > 1.5) return null;
    const per = 60 / S.bpm, since = t - S.beatAt;
    return { locked: true, bpm: S.bpm, toNext: per - (((since % per) + per) % per) };
  }
  function onCue(c, t) {
    if (c.cue === 'sfx') sfx(c.id);
    else if (c.cue === 'flash') flash(c.big, c.big ? 1 : 0.6);
    else if (c.cue === 'shake') { if (!camOn()) { S.shake = Math.max(S.shake * Math.exp(-(t - S.shakeAt) * 6), c.k || 0.5); S.shakeAt = t; } }
    else if (c.cue === 'flare') { const m = mask(); try { if (m && typeof m.flare === 'function') m.flare(); } catch (e) { /* no stage */ } }
    else if (c.cue === 'worldDrop') {
      // 3D WORLDS (js/v9/world3d-bus.js, when the host is on the page): the world drops with the button. force('drop') fires the
      // bus's a.drop once and holds the phase; it is let go a moment later so the song's own phases carry on.
      try { const bus = root.VTWorld3D && root.VTWorld3D.bus; if (bus && typeof bus.force === 'function') { bus.force('drop'); S.dropN = (S.dropN || 0) + 1; const n = S.dropN; root.setTimeout(() => { try { if (S.dropN === n) bus.force(null); } catch (e) { /* the bus is gone */ } }, 450); } } catch (e) { /* no 3D world */ }
    }
    else if (c.cue === 'world') {
      if (c.cut) { S.first = firstWorld(); setWorld(c.to); }
      else { const to = c.to === 'first' ? (S.first || firstWorld()) : c.to; dir.fire('transition', { to, from: 'black', kind: c.kind }, t, beatNow(t)); }
    }
    else if (c.cue === 'swap') setWorld(c.to);
  }

  // ---------------------------------------------------------------- the shake (the Mask's own canvases; never in camera mode)
  const SHAKE_IDS = ['maskc', 'maskhud', 'maskmsl', 'maskmslTags', 'showpack'];
  function shakeStep(t) {
    const k = S.shake * Math.exp(-(t - S.shakeAt) * 6);
    if (k < 0.02) { if (S.shaken) { for (const id of SHAKE_IDS) { const e = doc.getElementById(id); if (e) { e.style.translate = ''; e.style.scale = ''; } } S.shaken = false; S.shake = 0; } return; }
    const dx = (Math.sin(t * 97) + Math.sin(t * 61.7)) * 0.5 * 15 * k, dy = (Math.cos(t * 83) + Math.sin(t * 57.3)) * 0.5 * 15 * k;
    for (const id of SHAKE_IDS) { const e = doc.getElementById(id); if (e) { e.style.translate = dx.toFixed(1) + 'px ' + dy.toFixed(1) + 'px'; e.style.scale = (1 + 0.045 * Math.min(1, k * 3)).toFixed(4); } }
    S.shaken = true;
  }

  // ---------------------------------------------------------------- the frame loop (only while something runs)
  function frame() {
    S.raf = 0;
    const t = now() / 1000;
    let st;
    try { st = dir.step(t); } catch (e) { S.errors++; return; }
    for (const c of st.cues) { try { onCue(c, t); } catch (e) { S.errors++; } }
    shakeStep(t);
    let drew = false;
    if (S.layer) { try { size(); drew = S.layer.draw(st.live, { t, face: faceAt(), gifters: gifters.top(3) }); } catch (e) { S.errors++; } }
    const on = drew || st.live.length > 0;
    if (S.canvas) { const d = on ? 'block' : 'none'; if (S.canvas.style.display !== d) S.canvas.style.display = d; }
    try { ackMaybe(t); } catch (e) { S.errors++; }
    if (dir.busy() || S.shaken || drew) S.raf = root.requestAnimationFrame(frame);
  }
  const kick = () => { if (!S.raf) S.raf = root.requestAnimationFrame(frame); };
  /** where the Mask's face is in the 1080 x 1920 picture: the Mask's page may say (host.face), else the middle */
  function faceAt() { try { const f = S.host && S.host.face ? S.host.face() : null; if (f && Number.isFinite(f.x) && Number.isFinite(f.y) && f.r > 20) return f; } catch (e) { /* the middle */ } return Layer.DEFAULT_FACE; }

  // ---------------------------------------------------------------- a press
  function cmd(m) {
    const c = Seq.cleanCmd(m); if (!c) return false;
    if (c.n && c.n === S.lastN) return false; S.lastN = c.n;           // the same press twice (two windows, a replay)
    if (Number.isFinite(Number(m.vol))) S.vol = Seq.clamp(Number(m.vol), 0, 1);
    const t = now() / 1000;
    if (c.do === 'clear') { dir.clear(); kick(); return true; }
    if (!ensure()) return false;
    const r = dir.fire(c.do, c, t, beatNow(t));
    if (r.ok) { S.fired++; kick(); }
    return r.ok;
  }
  /** what the board shows of this page: the idle face on air, the beat that runs. Sent when it changes (and once a second while the idle face is on or the Outro runs: a desk opened again in the black must learn of it) */
  function ackMaybe(t) {
    if (!Boot || typeof Boot.send !== 'function') return;
    const st = dir.status(), id = idle.status(now()), key = [st.main, st.held ? 1 : 0, st.world, id.idle ? 1 : 0].join('|');
    if (key === S.ackKey && !((id.idle || st.main === 'outro') && t - S.ackAt > 1)) return;
    S.ackKey = key; S.ackAt = t;
    try { Boot.send({ t: Seq.ACK, main: st.main, held: st.held, world: st.world, idle: id.idle, lost: id.lost, at: Date.now() }); } catch (e) { /* the next one */ }
  }

  // ---------------------------------------------------------------- the page's messages (after the Mask's page: it still gets each one first)
  // Dec 30: the outro's black used to stay over every mask and world picked after it (only Esc took it away), so the show looked
  // broken until a restart. The shuffle changes looks inside the Mask's page. A world that changed by itself says so (autoLook) and ends nothing.
  const LOOK = ['on', 'mask', 'maskStyle', 'maskBg', 'character', 'bg', 'hostWorld', 'hostViz', 'hostVisual', 'camMode'];
  const WHO = ['on', 'mask', 'maskStyle', 'character', 'camMode'];
  let lookKey = null, whoKey = null;
  function hostLook(m) {
    const at = (list) => JSON.stringify(list.map((k) => (m[k] === undefined ? null : m[k])));
    const key = at(LOOK), who = at(WHO), own = m.autoLook === true ? who !== whoKey : key !== lookKey;      // another mask or host is always their own pick
    if (lookKey !== null && own) {
      if (dir.lift()) kick();
      // and out of Transform, which hides the mask behind his camera (js/v9-show-page.js)
      const P = root.VTShowPage; if (m.mask && P && typeof P.pick === 'function') P.pick(m.maskStyle || 'classic');
    }
    lookKey = key; whoKey = who;
  }
  if (Boot) {
    const prev = Boot.onAny;
    Boot.onAny = (m) => {
      if (prev) prev(m);
      if (!m || typeof m !== 'object') return;
      if (m.t === 'avatar') { try { hostLook(m); } catch (e) { S.errors++; } }
      // Opening starts a new show: the last one's Outro is over. Its card only covers the black, which came back after the countdown.
      else if (m.t === 'show-cmd' && m.do === 'countdown') { if (dir.status().main === 'outro') { dir.clear(); kick(); } }
      else if (m.t === Seq.MSG) { try { cmd(m); } catch (e) { S.errors++; } }
      else if (m.t === 'mask-audio' && Array.isArray(m.f) && m.f.length >= 8) {
        const t = now() / 1000, f = { bass: m.f[0], mid: m.f[1], high: m.f[2], beat: m.f[3], kick: m.f[4], hit: m.f[5], level: m.f[6], bright: m.f[7] };
        S.audioAt = t;
        if (clock) { try { const k = clock.push(f, t); if (k) { S.locked = !!k.locked && !k.silent; S.bpm = Number(k.bpm) || 0; S.pulse = Number(k.pulse) || 0; if (k.beat) S.beatAt = t; } } catch (e) { S.locked = false; } }
        idle.audio(f, S.pulse);
      }
      else if (m.t === 'mask-event' && m.e && m.e.type === 'gift') gifters.add(m.e);
    };
  }
  if (typeof root.addEventListener === 'function') root.addEventListener('resize', size);

  let idleOn = false, idleTick = 0;
  root.VTShowPackPage = {
    /** mask-page.js: its Mask, its camera mode, his picked world, (optionally) where the face is drawn */
    attach(host) { S.host = host || null; },
    /**
     * mask-page.js bgGo(): a change of world. true = this pack runs it behind a transition (fn is called under the
     * cover); false = not now (the pack is off, camera mode, no canvas): the page changes it its own way.
     */
    swap(fn, from, to) {
      if (typeof fn !== 'function' || typeof to !== 'string' || camOn() || !ensure()) return false;
      if (dir.status().held) return false;                                         // under the outro's black: nothing to cover
      const t = now() / 1000; S.swaps.set(to, fn);
      const r = dir.fire('transition', { to, from: typeof from === 'string' ? from : (S.host && S.host.world ? String(S.host.world() || '') : '') }, t, beatNow(t));
      if (!r.ok) { S.swaps.delete(to); return false; }
      kick(); return true;
    },
    /** mask-page.js Boot.onBinary: one tracker result -> the frame for the Mask (his own; blended on the way back from the idle face) */
    face(f) { try { return idle.face(f, now()); } catch (e) { return f; } },
    /** mask-page.js loop(): -> the idle frame for the Mask while the tracker has lost him, else null */
    idle(tMs) {
      let r = null; try { r = idle.step(tMs); } catch (e) { r = null; }
      const on = !!r; if (on !== idleOn || (on && tMs - idleTick > 1000)) { idleOn = on; idleTick = tMs; ackMaybe(tMs / 1000); }
      return r;
    },
    /** mask-page.js: the tracker's hands -> the same list, a hand lost for a moment held (fading) instead of cut */
    hands(list) { try { return coast.push(list, now()); } catch (e) { return Array.isArray(list) ? list.slice(0, 2) : []; } },
    /** mask-page.js, for the 3D worlds' bus (a.maskVisible): false while the opener has not yet brought the Mask in (black, atom, points) and under the outro's black */
    maskVisible() { try { const s = dir.status(); if (s.held) return false; return !(s.main === 'opener' && s.mainAge >= 0 && s.mainAge < Seq.BEATS.opener.reveal); } catch (e) { return true; } },
    cmd, status: () => ({ ...dir.status(), idle: idle.status(now()), fired: S.fired, errors: S.errors, layer: S.layer ? S.layer.stats() : null, bpm: S.bpm, locked: S.locked, gifters: gifters.size() }),
    _dir: dir, _idle: idle,
  };
  if (root.VTMaskPage && root.VTMaskPage.showPack) S.host = root.VTMaskPage.showPack;      // (mask-page.js is on the page before this file)
})(typeof self !== 'undefined' ? self : this);
