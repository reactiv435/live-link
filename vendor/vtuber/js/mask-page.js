// avatar.html, the Mask (V4-MASK.md, Phase 2): the third choice next to Ryo and Melanie, shown by the SAME page in the
// same OBS source. It only loads mask/* (the designer's modules) and feeds mask/mask-live.js:
//   - the tracker's raw face results (binary relay messages, js/mask-wire.js) -> mask.frame()
//   - the music ({ t: 'mask-audio' } from the app: what the PC plays, or OBS's level; his voice from the `mic` messages) -> mask.audio()
//   - viewer events ({ t: 'mask-event' }: LIVE Link's, and the "Try the effects" buttons) -> mask.fire()
//   - the `avatar` message's mask fields: Visualizer / Face, background, gift sounds, the gift list, his resting face
// The mask's own canvas sits above the 3D canvas and is opaque black: while the Mask is ON it replaces the camera.
// Viewer names are drawn by this page (an element over the canvas), never into the canvas, and nothing else is ever
// shown as text. Gift sounds are played by mask/* through this page; while one plays (mask/* says so) the music numbers
// are held, so the mask can never react to its own bangs, wherever OBS sends them.
// The mask's canvas is only shown once it has drawn a real picture: until then the page is see-through and his camera
// shows (never a black screen on stream while the mask is being built, or when it cannot be built).
(function () {
  'use strict';
  const Boot = window.VTBoot, W = window.VTMaskWire, L = window.VTLogic;
  const namesEl = document.getElementById('maskNames');
  let canvas = document.getElementById('maskc');
  if (!Boot || !W || !canvas) return;
  const epoch = () => performance.timeOrigin + performance.now();
  const MAX_SHORT = 720, MAX_LONG = 1280;

  // ---------------------------------------------------------------- is a gift sound playing right now?
  // mask/* says how loud its gift sounds are (stats().sfxLevel, from what it scheduled). While one sounds, and a moment
  // after (the way out of the speakers and back in), the music numbers are held (guard() below).
  let ownSoundUntil = 0;
  function ownSound(now) {
    let v = 0;
    try { v = S.mask ? Number(S.mask.stats().sfxLevel) || 0 : 0; } catch (e) { v = 0; }
    if (MS.scene) { try { v = Math.max(v, Number(MS.scene.level()) || 0); } catch (e) { /* no missile sound then */ } }      // V9 GIFT MISSILES: its launches and booms are this page's own sounds too
    if (v > 0.01) ownSoundUntil = now + 280;
    return now < ownSoundUntil;
  }

  // ---------------------------------------------------------------- state
  const S = {
    a: Boot.initial, mask: null, making: false, error: '', tries: 0, unchosenAt: 0, retryAt: 0, fails: 0,
    neutral: null, restRev: -1, rows: null, giftsRev: -1, applied: {},
    src: 'voice', srcAt: -1e9, target: null, cur: { bass: 0.25, mid: 0.3, high: 0.2, beat: 0, level: 0.3, bright: 0.8 }, kick: 0,
    held: { bass: 0.3, mid: 0.3, high: 0.2, level: 0.3 }, guarded: 0,
    faces: 0, frames: 0, draws: 0, fps: 0, fpsAt: 0, fpsN: 0, faceHz: 0, faceN: 0,
    newFaceAt: 0, lat: [], log: null, events: 0, lastEventAt: 0, drawnOnce: false,
  };
  const follower = W.levelFollower();
  // V7: the kill switches (?place=0, ?colour=0, ?shuffle=0, ?pv=0) and shuffle to the beat. `look` = what the Mask shows
  // right now (his own picks, or what the shuffle changed them to); sh = the clock + director while shuffle is on.
  const Stage = window.VTStage || { KILL: {}, picture: () => null }, Beat = window.VTBeat || null;
  const W3D = window.VTWorld3D && window.VTWorld3D.bus ? window.VTWorld3D.bus : null;      // 3D WORLDS: the input bus (null on a page without the host)
  const look = { mode: 'face', bg: 'black', viz: 'orb', colour: 'auto' };
  const SH = { sh: null, amount: '', pick: 0, changes: 0, last: null };
  const active = () => !!(S.a && S.a.on && S.a.mask);
  const BURN = !!(L && L.v9Shows && L.v9Shows('bgburn'));   // V9 INTEGRATION: a change of background burns in behind a scan line while js/logic.js V9_SHOW names 'bgburn'
  const SP = window.VTShowPage || null;                    // V9 show opening (js/v9-show-page.js; not loaded or ?showopen=0 = none of it)
  const PK = () => window.VTShowPackPage || null;         // DEC 9 SHOW PACK (js/showpack/page.js, loaded after this file; not loaded or ?showpack=0 = none of it): transitions, the idle face, the held hand
  const TF = window.VTFaceTfPage || null;                  // V9 transforms between faces (js/v9/face-tf-page.js; not loaded or ?tf=0 = none of it)
  // COUNTDOWN MUSIC (js/v9-countdown-music.js): while his countdown song plays, the Mask hears it from this page (WebAudio), not the loopback
  if (SP && SP.onMusic) SP.onMusic((f) => onAudio({ s: 'pc', own: true, f: [f.bass, f.mid, f.high, f.beat, f.kick, f.hit, f.level, f.bright] }));
  const TH = window.VTThemePage || null;                   // V9 COLOURS: the colour theme + the beat strobe (js/v9-theme-page.js; not loaded or ?theme=0 = none of it)
  const SG = { status: () => (window.VTSignLayer && window.VTSignLayer.status ? window.VTSignLayer.status() : null) };      // V9 show sign + live overlay (js/v9-sign-layer.js, loaded after this file)
  // V9 ROLL CALL (js/v9/rollcall-board.js): the board's layer, made on the first roll call event (null until then: nothing on the page)
  const RC = { layer: null, off: false, get: () => RC.layer || (RC.layer = window.VTRollcall && window.VTRollcall.layer ? window.VTRollcall.layer() : null) };

  // ---------------------------------------------------------------- V8: the puppet show (V8-PHASE2.md section A)
  // The show's brain (js/v8-show.js) runs HERE, next to the Mask: this page gets the tracker's raw face, the mic level,
  // the hand points, viewer events and LIVE Link's show state. The VTuber window only sends the switches (`v8` in the
  // `avatar` message) and commands ({ t: 'v8-cmd' }), and reads what this page reports back (`v8` in its answers).
  // Kill switches: ?v8=0 on this page, or a window that sends no `v8` field (an older page, or vtuber.html?v8=0): the
  // Mask is then made without its V8 stage at all (the V7 Mask, untouched).
  const hudEl = document.getElementById('maskhud');
  const V8 = { show: null, hud: null, on: false, status: null, key: '', ackAt: 0, over: null, lastShow: null, pics: new Map(), covers: new Map(), airId: '', nose: null, costMs: 0 };
  const wantV8 = (a) => !Stage.KILL.v8 && !!(a && a.mask && a.v8) && !!window.VTShow && !!window.VTMaskV8 && !!window.VTMaskHud;
  const tNow = () => (S.mask && S.mask.clock ? S.mask.clock() : performance.now() / 1000);
  /** a viewer's picture as something the 2D layer can draw at once: a small canvas with the placeholder on it; the real
   *  picture (through this server's own door, /api/pic: never from TikTok directly) is drawn over it when it has loaded */
  function pictureOf(viewer, url) {
    let p = V8.pics.get(viewer.id);
    if (!p) {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      p = { c, url: '', state: '' };
      try { const ph = window.VTMaskHud.placeholder(viewer.name); if (ph) c.getContext('2d').drawImage(ph, 0, 0, 96, 96); } catch (e) { /* a plain disc */ }
      V8.pics.set(viewer.id, p);
      if (V8.pics.size > 220) V8.pics.delete(V8.pics.keys().next().value);
    } else { V8.pics.delete(viewer.id); V8.pics.set(viewer.id, p); }
    if (url && url !== p.url && p.state !== 'loading') {
      p.url = url; p.state = 'loading';
      const im = new Image();
      im.onload = () => { try { const x = p.c.getContext('2d'), s = Math.min(im.naturalWidth, im.naturalHeight); x.clearRect(0, 0, 96, 96); x.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, 96, 96); p.state = 'ok'; V8.picsOk = (V8.picsOk || 0) + 1; } catch (e) { p.state = 'bad'; } };
      im.onerror = () => { p.state = 'bad'; V8.picsBad = (V8.picsBad || 0) + 1; };      // the placeholder stays
      im.src = '/api/pic?u=' + encodeURIComponent(url);
    }
    return p.c;
  }
  /**
   * RELEASE A: a song's cover, loaded through this server's own door (/api/pic), kept PER SONG ID (fix round V-1: eating
   * song A after B went on air must not drop B's cover or its colour; the cover of a song may arrive on a later message
   * than the song itself). `then(C)` runs once when the picture is there, cannot be loaded, or is not given.
   * C.eat = a bite waiting for this picture (2.5 s at most: the Mask then eats a record, never nothing).
   */
  function loadCover(id, url, title, then) {
    const old = V8.covers.get(id);
    if (old && old.url === (url || '') && old.state !== 'none') { old.title = title || old.title; if (old.state === 'ok') then(old); else old.then = then; return old; }
    const C = { id, url: url || '', img: null, cols: [], state: url ? 'loading' : 'none', title: title || '', eat: old ? old.eat : null, then };
    V8.covers.delete(id); V8.covers.set(id, C); if (V8.covers.size > 6) V8.covers.delete(V8.covers.keys().next().value);
    const done = () => { const f = C.then; C.then = null; if (f && V8.covers.get(id) === C) f(C); if (C.eat) { const e = C.eat; C.eat = null; e(); } };
    if (!url) { const e = C.eat; C.eat = null; const f = C.then; C.then = null; if (f) f(C); if (e) e(); return C; }
    const im = new Image();
    im.onload = () => { if (C.state !== 'loading') return; C.img = im; try { C.cols = window.VTMaskV8.coverColours(im); } catch (e) { C.cols = []; } C.state = 'ok'; done(); };
    im.onerror = () => { if (C.state !== 'loading') return; C.state = 'none'; done(); };
    im.src = '/api/pic?u=' + encodeURIComponent(url);
    setTimeout(() => { if (C.state === 'loading' && C.eat) { const e = C.eat; C.eat = null; e(); } }, 2500);
    return C;
  }
  /** what only the page can do for the show: the song's cover (its colour at the start, eaten at the end), a size / colour for a while, a flare */
  function v8Acts(acts, m) {
    for (const x of acts) {
      if (x.do === 'cover') {
        // the song on air (or its cover, which LIVE Link may send a moment after the song): its colour only. Nothing is eaten here.
        V8.airId = x.id;
        loadCover(x.id, x.cover, x.title, (C) => { if (!S.mask || V8.airId !== C.id) return; try { S.mask.cover({ colours: C.cols, title: C.title }); } catch (e) { /* the next song */ } });
      } else if (x.do === 'eat') {
        // DONE / ADD TO AI RADIO / EAT IT: the Mask eats the cover of THAT song (a picture it could not get = a glowing record)
        const bite = (C) => { if (!S.mask) return; try { S.mask.eat({ image: C && C.state === 'ok' ? C.img : null, colours: C && C.state === 'ok' ? C.cols : [], title: x.title, grade: x.grade || null, wait: x.wait !== false }); } catch (e) { /* this one is not eaten */ } };
        let C = x.id ? V8.covers.get(x.id) || null : null;
        if (x.id && x.cover && (!C || (C.url !== x.cover && C.state !== 'ok'))) C = loadCover(x.id, x.cover, x.title, () => {});      // not seen on air by this page, or its cover only came now
        if (C && C.state === 'loading') C.eat = () => bite(C);                      // still on its way: when it is there (2.5 s at most)
        else bite(C);
      } else if (x.do === 'songOff') { V8.airId = ''; try { m.songOff(); } catch (e) { /* nothing on */ } }
      else if (x.do === 'over') { const a0 = S.a || {}; V8.over = { zoom: x.zoom || 0, colour: x.colour || '', bg: x.bg || '', bk: a0.maskBg || '', style: x.style || '', sk: a0.maskStyle || 'classic', until: performance.now() + (x.secs || 20) * 1000, ck: S.applied.colourOwn || '' }; S.applied.place = S.applied.colour = undefined; apply(); }      // (DEC 9: chat's world / look for 90 s; his own pick wins at once)
      else if (x.do === 'power') { try { const h = window.VTVoteHooks; if (h && typeof h.power === 'function') h.power(x.name); } catch (e) { /* a power this page does not have */ } }      // DEC 9: a hand power from the design lane (window.VTVoteHooks)
      else if (x.do === 'flare') { try { m.flare(); } catch (e) { /* no stage */ } }
      else if (x.do === 'galaxy') galaxyKey(x.name);      // V9 GALAXY: his key (the window's O / D / N, LIVE Link's Ctrl+Alt+9)
    }
  }
  /** once per drawn frame, before the Mask draws: the show steps, the Mask is fed; what changed is told to the window */
  function v8Step(now) {
    const m = S.mask, show = V8.show; if (!m || !show) return;
    const b = performance.now();
    if (V8.over && now > V8.over.until) { V8.over = null; S.applied.place = S.applied.colour = undefined; apply(); }
    let st = null;
    try { show.settings({ viz: look.mode === 'visualizer' });      // (V9: no mouth missiles / hyper beam while the Visualizer hides the face)
      st = show.step(m.clock()); const acts = show.takeActs(); if (acts.length) v8Acts(acts, m); } catch (e) { S.error = 'the puppet show: ' + String(e && e.message ? e.message : e).slice(0, 120); }
    V8.costMs += (performance.now() - b - V8.costMs) * 0.05;
    if (!st) return;
    V8.status = st;
    if (!(now - (V8.picksAt || -1e9) < 5000)) { V8.picksAt = now; try { show.setPicks(votePicks()); } catch (e) { /* the lists next time */ } }      // DEC 9: what chat may pick
    // told at once when something he can see on his buttons changed (a move, the fight, a vote, the song), at most 5 a second
    const key = [st.eat ? st.eat.state + (st.eat.busy ? 'b' : '') + (st.eat.eaten ? 'e' : '') : '', st.on, st.song, st.songSrc, st.attack, st.fight ? st.fight.phase + (st.fight.winner || '') : '', st.vote ? st.vote.active + st.vote.id + st.vote.kind : '', st.songNext ? st.songNext.ask + (st.songNext.move ? st.songNext.move.vote : '') : '', st.predict ? 'p' : '', st.note, MOVES8.map((k) => (st.moves[k].on ? 'o' : st.moves[k].cool > 0 ? 'c' : '-') + st.moves[k].why).join('')].join('|');
    if (key !== V8.key && now - V8.ackAt > 200) { V8.key = key; V8.ackAt = now; ack(); }
  }
  const MOVES8 = ['goo', 'fire', 'melt', 'crack', 'eat'];
  /** DEC 9: the lists a "pick" vote offers chat: the worlds this Mask has, the looks this build offers, the hand powers */
  const titleOf = (n) => String(n).split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').slice(0, 22);
  const LOOK_NAMES = { classic: 'Classic Mask', core: 'Core', quantum: 'Quantum Flow', matrix: 'Matrix Cables' };
  const POWER_NAMES = { galaxy: 'Galaxy', blackhole: 'Black Hole', supernova: 'Supernova', goo: 'Goo', fire: 'Fire Head', melt: 'Melt', crack: 'Crack Open' };
  function votePicks() {
    const a = S.a || {}, bgs = (bgNames() || L.MASK_BACKGROUNDS || []).filter((n) => n !== a.maskBg);
    const looks = (typeof L.maskStylesOffered === 'function' ? L.maskStylesOffered() : ['classic']).filter((n) => n !== (a.maskStyle || 'classic'));
    let powers = Object.keys(POWER_NAMES).map((n) => ({ label: POWER_NAMES[n], ref: n }));
    try { const h = window.VTVoteHooks; if (h && Array.isArray(h.powers)) powers = powers.concat(h.powers.filter((p) => p && p.label && p.ref)); } catch (e) { /* the built-in ones */ }
    return { world: bgs.map((n) => ({ label: titleOf(n), ref: n })), look: looks.map((n) => ({ label: LOOK_NAMES[n] || titleOf(n), ref: n })), power: powers };
  }
  const FIGHT_DUCK = 0.55;      // V9: how loud the fight's own sounds are while a song plays (1 = as tuned between songs): under the music, never louder
  function ack() { const a = S.a; if (!a || !a.mask || Boot.MANUAL) return; Boot.send({ t: 'avatar-ack', ready: true, on: a.on, character: a.character, mask: window.VTMaskPage.status(), fps: S.fps, w: canvas.width, h: canvas.height, at: Date.now() }); }

  // ---------------------------------------------------------------- V9 BOSS MUSIC (js/v9/boss-music.js, the "Boss music" switch)
  // His "Mortis Rex" under a boss fight while NO song is on air (the director's status: a fight in its intro or on, song
  // false, and that "no song" from LIVE Link itself, fresh: songSrc 'link'. Stale or unknown = silent, review fix I2: while it
  // plays the ear below is deaf, so only LIVE Link can say his song started; it also gives way to this page's countdown song). Asked on every frame (draw) and on a timer (bossMusicTick): the draw loop stops while the Mask is off or the page
  // is hidden, and it must still fade out then. Hidden = the page itself (visibilitychange) or OBS hiding / taking the
  // source off air (obsSourceVisibleChanged / obsSourceActiveChanged, OBS's browser-source events). While it can be heard,
  // and half a second after, the Mask's ear gets nothing (bossHeard): it must never take its own music for his song (that
  // would make it give way to itself, and with "Fights during music" off it would end the fight).
  const BM = window.VTBossMusic || null;
  const BMS = { p: null, until: 0, doc: true, obsVis: true, obsAct: true };
  const pageShown = () => BMS.doc && BMS.obsVis && BMS.obsAct;
  function bossMusicTick() {
    if (!BM) return;
    try {
      const w = BM.wants({ on: S.a && S.a.v8 ? S.a.v8.bossMusic : undefined, mask: active(), visible: pageShown(), status: V8.status, music: !!(SP && SP.musicOwns && SP.musicOwns()) });      // (music: his countdown song plays from this page: it gives way)
      if (!BMS.p) { if (!w.want) return; BMS.p = BM.create(); }      // (nothing loads, no sound card is opened, until a fight wants it)
      BMS.p.set(w.want, w.why);
      if (BMS.p.audible()) BMS.until = performance.now() + 500;
    } catch (e) { /* silent: never an error out of the music */ }
  }
  const bossHeard = (now) => now < BMS.until;
  if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', () => { BMS.doc = document.visibilityState !== 'hidden'; bossMusicTick(); });      // (a page always has it; the other tracks' tests load this file with a bare document)
  window.addEventListener('obsSourceVisibleChanged', (e) => { BMS.obsVis = !(e && e.detail && e.detail.visible === false); bossMusicTick(); });
  window.addEventListener('obsSourceActiveChanged', (e) => { BMS.obsAct = !(e && e.detail && e.detail.active === false); bossMusicTick(); });
  window.addEventListener('pagehide', () => { try { if (BMS.p) BMS.p.stopNow(); } catch (e) { /* going away */ } });
  setInterval(bossMusicTick, 250);

  // ---------------------------------------------------------------- V9 CAMERA MODE (mask/mask-cam.js, V9-PHASE2-SHOW.md item 1)
  // `camMode` in the avatar message (V9 INTEGRATION: it was `maskCam: true`; `maskCam` is the smart camera's field): his real camera is the picture. The Mask's canvas fades out (this page is see-through
  // under it, so his camera shows), and only the effects are drawn, on a see-through canvas of their own that is NEVER
  // mirrored (it must sit on the camera picture viewers see). Nothing here runs until the message asks for it.
  // While it is on, the puppet show's moves and votes rest (the Mask is not drawn); its BOSS FIGHT runs, on his real face
  // (V9-BOSS-FACE.md): js/v9/boss-cam.js draws it on the effects layer, js/v9/boss-hands.js turns his hands into the swat,
  // the palm blast and the face laser (it needs the gesture reader of branch v9-hands on the page: window.VTHandGestures).
  const camEl = document.getElementById('maskcam');
  const CAM = { c: null, on: false, op: '', show: 0, ak: '', bc: null, bh: null, g: null, hr: null, hrAt: -1e9, gc: null };
  // DEC 12 OWNER: with the PHONE as the camera, OBS's DroidCam window is black (RV Tracker holds the phone camera), so camera
  // mode and Face Cam showed black. While camera mode is on, the phone's own picture (phone-cam.html: the relay's /phone-video,
  // as his OBS phone page shows it) is laid under the effects whenever it is really drawing; no phone picture = the page stays
  // see-through, so the OBS camera source shows as before.
  const PHONEBG = { el: null, t: 0, ask: 0, on: false, ready: false, loading: false, last: -1, at: 0, live: false };
  function phoneBgTick() {
    const P = PHONEBG; let drawn = -1;
    try { const s = window.__phoneCam && window.__phoneCam.state ? window.__phoneCam.state() : null; drawn = s ? s.drawn : -1; } catch (e) { drawn = -1; }
    const now = Date.now(); if (drawn > P.last && drawn > 0) P.at = now; P.last = drawn;
    const live = now - P.at < 2500;
    if (live !== P.live) { P.live = live; if (P.el) P.el.style.opacity = live ? '1' : '0'; }
  }
  // (the page's own copy of phone-cam.js draws on a canvas here: avatar.html's policy allows no frame of this server). It is
  // started only while the VTuber app's relay says the phone video is ready (/api/vt/phone, same origin); no app = never.
  function phoneDecoder(go) {
    const P = PHONEBG;
    if (go) {
      if (!P.el) { const c = document.createElement('canvas'); c.id = 'phonebg'; c.width = 1080; c.height = 1920; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;opacity:0'; document.body.insertBefore(c, document.body.firstChild); P.el = c; }
      if (window.__phoneCam && window.__phoneCam.start) window.__phoneCam.start();
      else if (!P.loading) { P.loading = true; window.__phoneCamHost = { canvas: P.el }; const s = document.createElement('script'); s.src = 'js/phone-cam.js'; document.body.appendChild(s); }
    } else if (window.__phoneCam && window.__phoneCam.stop) window.__phoneCam.stop();
  }
  function phoneAsk() {
    const P = PHONEBG; if (!P.on || !window.fetch) return;
    window.fetch('/api/vt/phone', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!P.on) return;
      if (!j) { clearInterval(P.ask); P.ask = 0; return; }      // (no VTuber app here: the OBS camera source, as before)
      const ready = !!(j.relay && j.relay.videoReady);
      if (ready !== P.ready) { P.ready = ready; phoneDecoder(ready); }
    }).catch(() => { /* the next ask */ });
  }
  function phoneBg(on) {
    try {
      const P = PHONEBG;
      if (on && !P.on && document.body && document.createElement) { P.on = true; P.ready = false; P.last = -1; P.at = 0; phoneAsk(); P.ask = setInterval(phoneAsk, 2000); P.t = setInterval(phoneBgTick, 500); }
      else if (!on && P.on) { P.on = false; clearInterval(P.ask); clearInterval(P.t); P.ready = false; phoneDecoder(false); if (P.el) P.el.style.opacity = '0'; P.live = false; }
    } catch (e) { /* no phone picture: the page stays see-through */ }
  }
  window.__phoneBg = () => ({ on: !!PHONEBG.on, live: PHONEBG.live, drawn: PHONEBG.last });
  function camApply(a, m) {
    const want = a.camMode === true;
    phoneBg(want);      // (DEC 12 OWNER: the phone's own picture under camera mode / Face Cam)
    if (!CAM.c) {
      if (!want || !camEl || typeof m.camera !== 'function') return;
      const c = m.camera(); if (!c) return;
      camEl.width = canvas.width; camEl.height = canvas.height;
      if (!c.layer(camEl)) return;
      CAM.c = c; CAM.on = false; CAM.ak = ''; CAM.show = a.camShow || 0;
      // the fight on his real face: its layer hangs on camera mode's; a viewer's picture is used once it has really loaded
      if (window.VTBossCam) { try { CAM.bc = window.VTBossCam.create({ avatarOf: (v) => { const p = V8.pics.get(v.id); return p && p.state === 'ok' ? p.c : null; } }); CAM.bc.attach(c); } catch (e) { CAM.bc = null; } }
      CAM.bh = window.VTBossHands ? window.VTBossHands.create() : null; CAM.g = window.VTHandGestures ? window.VTHandGestures.create() : null;
      // V9 GALAXY: his galaxy and the deck's Hand effect on his real camera (js/v9/galaxy-cam.js): it hangs on camera mode's layer too
      CAM.ha = null;      // DEC 9 CAMERA HANDS: made by camHandsApply the first time one of its switches is on
      if (window.VTGalaxyCam) { try { CAM.gc = window.VTGalaxyCam.create({ host: () => (GX.gx && GX.of === S.mask ? GX.gx : null), hands: () => (S.mask && typeof S.mask.handsState === 'function' ? S.mask.handsState() : null) }); CAM.gc.attach(c); } catch (e) { CAM.gc = null; } }
    }
    camHandsApply(a, m);
    faceCamApply(a);      // DEC 11 FACE CAM (js/v9/face-cam-cam.js)
    const c = CAM.c, ak = JSON.stringify(a.camAlign || null);
    if (CAM.ak !== ak) { CAM.ak = ak; c.align(a.camAlign || null); }
    // (camera mode already on when the page comes up: the Mask is never shown first, so there is nothing to fade from)
    // (V9 INTEGRATION, the pair v9-cam x v9-sign, review I2: camera mode switching holds what the Mask's 2D layer shows right now (a vote, the fight, an eat), so the sign does not stay aside for it; off counts them all again)
    if (want && !CAM.on && SP && SP.rest) { try { SP.rest(canvas); } catch (e) { /* no show layer */ } }      // V9 FREEZE (fix round 2): camera mode comes on: a change of background still waiting is simply made, a burn still up is put away (never a still Mask over his camera)
    if (want !== CAM.on) { CAM.on = want; c.set(want, m.clock() - (want && !S.drawnOnce ? 5 : 0)); if (want && SP && SP.musicStop) SP.musicStop(); if (window.VTSignLayer && window.VTSignLayer.clearTriggers) window.VTSignLayer.clearTriggers(want); }      // (V9 INTEGRATION, the pair v9-cam x countdown music: camera mode on mid-countdown, the Mask and its card fade, so its song fades too, 0.5 s, as when the Mask is switched off)
    const sh = a.camShow || 0;
    if (sh !== CAM.show) { CAM.show = sh; if (want) c.showAlign(m.clock(), 8); }      // the Align button: a thin outline on his tracked face for 8 s
  }
  // ---------------------------------------------------------------- DEC 10, THE HYPER BEAM IN THE MASK'S WORLD
  // Outside a fight the hyper beam is his in the Mask's world too (js/v8-show.js: bs.v9.hyper.world). It is drawn by the same
  // layer as camera mode's (js/v9/boss-cam.js + js/v9/hyper-fx.js), from the Mask's own mouth, on a canvas of its own over the
  // Mask's. The Mask's finished picture is handed to it, so the heat really bends the world, the recoil shakes it, the colours
  // split and the Mask and the room are lit by it. The canvas is on the page only while a beam is: nothing is paid otherwise
  // but the making of the plasma, a little per idle frame. OFF until asked for: ?worldbeam=1 on the page, or worldBeam: true in the show's settings (the Mask's beam was a fight move only: his call). A fight's own beam is the Mask's, as before.
  // WB_UNIT / WB_MOUTH: the Mask's head in the layer's units (its mouth, in head units: x right, y up, z at the viewer).
  const WB_UNIT = 0.8, WB_MOUTH = [0, -0.62, 0.5], WB_HOLD = 3.4;      // (WB_HOLD: boss-cam's HYPER_FX + 0.7 s of afterglow, with a little over)
  const WB = { el: null, ctx: null, bc: null, on: false, beat: 0, a: null, want: /[?&]worldbeam=1/.test(String(window.location && window.location.search || '')) };
  function worldBeam(m, drew) {
    WB.beat *= 0.86;
    if (!window.VTBossCam || !window.VTHyperFx || !(WB.want || (S.a && S.a.v8 && S.a.v8.worldBeam === true))) { if (WB.on) { WB.on = false; WB.el.style.display = 'none'; } return; }
    const bs = !CAM.on && V8.show ? V8.show.state.bs : null, hy = bs && bs.phase === 'idle' && bs.v9 && bs.v9.hyper && bs.v9.hyper.world === true && bs.v9.hyper.free === true ? bs.v9.hyper : null;
    const live = !!(hy && S.drawnOnce && active() && (hy.charging || (hy.firedAge >= 0 && hy.firedAge < WB_HOLD)));
    if (!WB.bc) {
      if (!S.drawnOnce) return;
      const el = document.createElement('canvas'); el.id = 'maskbeam'; el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;z-index:3;pointer-events:none';
      canvas.parentNode.insertBefore(el, canvas.nextSibling);      // (over the Mask, under its 2D layer and the names)
      WB.el = el; WB.ctx = el.getContext('2d'); WB.bc = window.VTBossCam.create({});
    }
    if (!live && !WB.on && WB.bc.warmed()) return;      // (nothing to draw and nothing left to warm: nothing is done)
    const el = WB.el, c = WB.ctx, mir = !!(S.a && S.a.mirror);
    if (el.width !== canvas.width || el.height !== canvas.height) { el.width = canvas.width; el.height = canvas.height; }
    let h = null; try { h = m.headState({ mirror: mir }); } catch (e) { h = null; }
    if (h && (h.ok || !WB.a)) {      // (his head lost for a moment: where it was)
      const s = el.width / Math.max(1, canvas.clientWidth || el.width), U = Math.max(8, h.scale * s * WB_UNIT), X = h.x * s, Y = h.y * s, R = h.R;
      const proj = (p) => [X + U * (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]), Y - U * (R[3] * p[0] + R[4] * p[1] + R[5] * p[2])];
      WB.a = { x: X, y: Y, unit: U, rx: U * 1.2, ry: U * 1.55, top: Y - U * 1.7, proj, HC: [0, 0, 0], W: el.width, H: el.height, sx: 1, mouth: proj(WB_MOUTH), clearK: () => 1, safe: (p) => p, zones: [], iris: [proj([-0.4, 0.1, 0.5]), proj([0.4, 0.1, 0.5])] };
    }
    if (!WB.a) return;
    WB.bc.state(live ? bs : null); WB.bc.beat(WB.beat > 0.02 ? WB.beat : S.src === 'pc' || S.src === 'obs' ? 0 : null); WB.bc.backdrop(drew ? canvas : null, mir);
    if (live !== WB.on) { WB.on = live; el.style.display = live ? 'block' : 'none'; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height);
    WB.bc.draw(c, WB.a, m.clock(), 1);      // (no beam: the plasma is made and every kind of its drawing is warmed, unseen, a little per frame)
    const cu = WB.bc.takeCues(); if (live && cu.length) m.cues(cu);      // the same sounds as camera mode's
  }
  /** after each drawn frame: the Mask's own canvas (and the show's 2D layer) fade with the change, the effects canvas shows */
  function camFade(m) {
    if (!CAM.c) return;
    const k = CAM.c.k(m.clock()), op = k <= 0 ? '' : String(Math.round((1 - k) * 1000) / 1000);
    if (op !== CAM.op || (op !== '' && canvas.style.opacity !== op)) { CAM.op = op; canvas.style.opacity = op; if (hudEl) hudEl.style.opacity = op; }
    const vis = active() && S.drawnOnce ? 'block' : 'none';
    if (camEl.style.display !== vis) camEl.style.display = vis;
  }
  /** camera mode: the viewer names are shown one at a time in one lane just under his chin (mask-cam.js callout), never stacked at the top where his show banner is */
  function camNames(c) {
    if (!namesEl) return;
    names(c ? [{ text: c.text, kind: c.kind, age: 1 }] : null);
    if (c) { CAM.lane = true; namesEl.style.top = (c.fy * 100).toFixed(2) + '%'; namesEl.style.transform = 'translateX(' + ((c.fx - 0.5) * 100).toFixed(2) + '%)'; namesEl.firstChild.style.opacity = String(c.a); }
  }
  // V9 GALAXY (js/v9/galaxy.js): the host of his galaxy, one per Mask, on its hands layer. The Galaxy card's switches come in the
  // avatar message (`galaxy`); his keys come as v8-cmd taps (the show's brain hands them on as acts, or straight here without it).
  const GX = { gx: null, of: null, key: '' };
  function galaxyApply(a, m) {
    const g = a.galaxy || null;
    if (!g || !window.VTGalaxy || typeof m.handsHost !== 'function') { if (GX.gx && g === null && GX.of === m) GX.gx.setOptions({ on: false }); return; }
    if (GX.of !== m) { GX.gx = null; GX.key = ''; try { GX.gx = window.VTGalaxy.create({}); GX.of = m; if (!m.handsHost(GX.gx)) GX.gx = null; } catch (e) { GX.gx = null; } }
    const k = [g.on, g.palette, g.chat, g.face].join('|'); if (GX.gx && GX.key !== k) { GX.key = k; GX.gx.setOptions(g); }
  }
  // V9 HANDS IN THE SHOW: the deck's Hand effect (`handFx` in the avatar message) = Particle Play between his hands, on the Mask's
  // hands layer. A cable look (Quantum Flow) brings its own stream on that layer and has it while it is picked; ours comes back after.
  // While his galaxy is out the layer draws the galaxy instead (js/v9/mask-hands.js), so the two never draw at once.
  // DEC 9 HANDS v2 (show build, Dec 11): the effect is the HAND POWERS (js/v9/fx-hand-powers.js: gestures fire powers) by default;
  // `handFxKind: 'particle'` in the message = Particle Play as before (the fallback). `handPowers` = the Hands card's map
  // (js/v9/hands-card.js), `handTest` = { action, n }: a Test press on the card (fired once per new n).
  const HF = { on: false, of: null, kind: '', mapKey: '', testN: -1 };
  function handFxApply(a, m) {
    if (typeof m.handsFx !== 'function') return;
    handPowersApply(a);
    // DEC 12 OWNER: gestures + hand powers on EVERY host mask: with the deck's Hand effect on (hand powers), a host look's own
    // hand effect (crystal / toxic / conjure) gives way to the powers; Hand effect off = the look's own again
    const HL = window.VTHostMasks && window.VTHostMasks.LOOKS ? window.VTHostMasks.LOOKS[a.maskStyle] : null, hostPowers = !!(HL && a.handFx === true && a.handFxKind !== 'particle' && window.VTHandPowersFx);
    if (S.cableLook && !hostPowers) { if (HF.over && HL && HL.effect) { try { m.handsFx(true, { effect: HL.effect }); } catch (e) { /* no hands layer */ } } HF.over = false; HF.on = false; HF.of = m; return; }
    if (hostPowers) HF.over = true;
    const want = a.handFx === true, kind = a.handFxKind === 'particle' || !window.VTHandPowersFx ? 'particle-play' : 'hand-powers';
    if (HF.of === m && HF.on === want && (!want || HF.kind === kind)) return;
    if (want || HF.of === m) { try { m.handsFx(want, want ? { effect: kind } : undefined); } catch (e) { /* no hands layer on this page */ } }
    HF.on = want; HF.of = m; HF.kind = kind;
  }
  // SHOW TAB extra, CROWD POWERS (js/v9/crowd-powers.js): `crowdPowers: true` in the avatar message + the hand powers on = a gift
  // or a like storm fires a hand power (confetti / hype / flame pillars), one at a time, never in a boss fight (his hands are the fight's)
  const CP = { cp: null, n: 0 };
  // SHOW TAB SAFE MODE, GIFT CAP (`giftCap` 1..8 in the avatar message): a gift / like effect lasts about 3 s; with `giftCap` of them
  // still on screen the next one is not drawn (the show's meters, votes and the fight still get it). No field = no cap, as before.
  const GC = { at: [], capped: 0 };
  function giftCapped(e) {
    const cap = S.a && S.a.giftCap; if (!cap || !e || (e.type !== 'gift' && e.type !== 'like')) return false;
    const t = performance.now(); while (GC.at.length && t - GC.at[0] > 3000) GC.at.shift();
    if (GC.at.length >= cap) { GC.capped++; return true; }
    GC.at.push(t); return false;
  }
  // SHOW TAB, FACE MOVES LIVE (js/v9/face-moves-live.js): made on first use; drawn on its own see-through canvas over the Mask
  let fmLive = null;
  const FM = () => (fmLive || (fmLive = window.VTFaceMovesLive ? window.VTFaceMovesLive.attach({ canvas, mask: () => S.mask, mirror: () => !!(S.a && S.a.mirror) }) : null));
  function crowdPower(e) {
    const a = S.a; if (!a || a.crowdPowers !== true || !HF.on || HF.kind !== 'hand-powers' || HF.of !== S.mask || !window.VTCrowdPowers || !window.VTHandPowersFx) return;
    if (V8.show && V8.show.boss && V8.show.boss.phase === 'fight') return;
    if (!CP.cp) CP.cp = window.VTCrowdPowers.create();
    const act = CP.cp.event(e, performance.now() / 1000);
    if (act) { CP.n++; try { window.VTHandPowersFx.fire(act); } catch (x) { /* the next one */ } }
  }
  function handPowersApply(a) {
    const HC = window.VTHandsCard; if (!HC || !window.VTHandPowersFx) return;
    if (a.handPowers && typeof a.handPowers === 'object') { const k = JSON.stringify(a.handPowers); if (k !== HF.mapKey) { HF.mapKey = k; try { HC.apply({ type: HC.LINE, map: a.handPowers }); } catch (e) { /* a bad map: the last good one stays */ } } }
    const t = a.handTest; if (t && typeof t.action === 'string' && Number.isFinite(t.n) && t.n !== HF.testN) { const first = HF.testN < 0; HF.testN = t.n; if (!first) { try { HC.apply({ type: HC.LINE, test: t.action }); } catch (e) { /* not fired */ } } }
  }
  // (galaxy fix 1, I4) his galaxy is made on the graphics card AHEAD of his key: after a drawn frame, while the page is idle, one
  // small step at a time (mask-live handsWarm). Done = looked at again every 2 s (a Mask made anew is a new Mask here; a graphics
  // context that was lost and came back is found by the look). Galaxy card off = nothing is made.
  const GW = { busy: false, done: null, at: 0 };
  function galaxyWarm(m, now) {
    if (GW.busy || !GX.gx || GX.of !== m || typeof m.handsWarm !== 'function') return;
    if (GW.done === m && now - GW.at < 2000) return;
    GW.busy = true;
    const step = () => { GW.busy = false; if (S.mask !== m) return; let ok = true; try { ok = m.handsWarm() !== false; } catch (e) { ok = true; } GW.at = performance.now(); GW.done = ok ? m : null; };
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(step, { timeout: 250 }); else setTimeout(step, 0);
  }
  function galaxyKey(name) { if (GX.gx && S.mask && GX.of === S.mask && active()) { try { GX.gx.key(name, S.mask.clock()); } catch (e) { /* one press lost */ } } }
  // DEC 9 CAMERA HANDS (js/v9/hand-ar*.js): `camHands: { album, viz, hole, trails, fire }` in the avatar message: the album card,
  // the visualizer, the black hole, fire and fingertip light trails that his real hands make on his real camera. No field, or all
  // five off = nothing of it is made. It rests during a boss fight (the fight owns his hands then).
  function camHandsApply(a, m) {
    const v = a.camHands && typeof a.camHands === 'object' ? a.camHands : null, anyOn = !!v && ['album', 'viz', 'hole', 'trails', 'fire'].some((k) => v[k] === true);
    if (!CAM.ha) {
      if (!anyOn || !CAM.c || !window.VTHandARCam) return;
      try {
        CAM.ha = window.VTHandARCam.create({
          audio: () => (S.mask && typeof S.mask.audioNow === 'function' ? S.mask.audioNow() : null),
          song: () => { const ls = V8.lastShow; return ls && ls.s && ls.s.song && ls.s.onAir !== false && Date.now() - ls.rx < 30000 ? ls.s.song : null; },
          quiet: () => !!(V8.show && V8.show.boss && V8.show.boss.phase === 'fight'), share: true,
        });
        if (CAM.ha) CAM.ha.attach(CAM.c);
      } catch (e) { CAM.ha = null; }
    }
    if (CAM.ha) CAM.ha.set(v || {});
  }
  function camDrop() { if (CAM.fc) { try { CAM.fc.detach(); } catch (e) { /* gone */ } } CAM.fc = null; if (CAM.ha) { try { CAM.ha.detach(); } catch (e) { /* gone */ } } CAM.ha = null; if (CAM.bc) { try { CAM.bc.detach(); } catch (e) { /* gone */ } } if (CAM.gc) { try { CAM.gc.detach(); } catch (e) { /* gone */ } } CAM.c = null; CAM.bc = CAM.bh = CAM.g = CAM.hr = CAM.gc = null; CAM.on = false; CAM.op = ''; if (camEl) camEl.style.display = 'none'; if (hudEl) hudEl.style.opacity = ''; }
  // DEC 11 FACE CAM (js/v9/face-cam*.js, docs/FACECAM-HOOK.patch): `faceCam: { on, glow, map, preset?, hands?, test? }` in the avatar
  // message (kept by js/logic.js): his face gestures fire effects on his real face, on camera mode's layer, and his hands get the
  // hand powers (their see-through host, when this page loads them) or Camera Hands' fire + trails. No field = nothing of it is made.
  function faceCamApply(a) {
    const v = a.faceCam && a.faceCam.on === true ? a.faceCam : null;
    if (!CAM.fc) {
      if (!v || !CAM.c || !window.VTFaceCamCam) return;
      try { CAM.fc = window.VTFaceCamCam.create({ audio: () => (S.mask && typeof S.mask.audioNow === 'function' ? S.mask.audioNow() : null) }); if (CAM.fc) CAM.fc.attach(CAM.c); } catch (e) { CAM.fc = null; }
    }
    if (CAM.fc) { try { CAM.fc.set(v || { on: false }); } catch (e) { /* the next message */ } }
  }
  /** camera mode, a fight: the hand model's result -> the gesture reader (branch v9-hands) -> the fight's adapter -> the director */
  function camHands(list, aspect, t) {
    if (CAM.on && CAM.ha) { try { CAM.ha.hands(list, aspect, t); } catch (e) { /* the next one */ } }      // DEC 9 CAMERA HANDS
    if (CAM.on && CAM.fc) { try { CAM.fc.hands(list, aspect, t); } catch (e) { /* the next one */ } }      // DEC 11 FACE CAM: the hand powers (or Camera Hands)
    if (!CAM.on || !CAM.c || !CAM.bh || !CAM.g || !V8.show || !CAM.bc) return;
    const an = CAM.c.anchor(), bs = V8.show.state.bs; if (!an || !an.to) return;
    const g = CAM.g.step(t, list, { aspect });
    const r = CAM.bh.step(t, g, { fight: V8.show.boss && V8.show.boss.phase === 'fight' && !(S.a && S.a.v8 && S.a.v8.handMoves === false), aspect, map: an.to, ph: an.ph, missiles: CAM.bc.missiles(), canBlast: bs ? bs.moves.special.ready.blast : true, canLaser: bs ? bs.moves.special.ready.laser : true });
    for (const x of r.acts) V8.show.cmd(x.action === 'swat' ? { action: 'swat', id: x.id, dir: [x.dir[0] * an.sx, -x.dir[1]], back: x.back } : x, t);
    CAM.hr = r; CAM.hrAt = t;
  }
  // ---------------------------------------------------------------- V9 GIFT MISSILES (js/v9/missiles.js + js/v9/missile-scene.js, Saturday Show Pack task 3)
  // Each gift launches missiles from a turret that rises at the bottom-left: they circle his head (behind it too) and hit
  // it, or the Mask eats / swats one away (about 1 in 5). Made the first time the Mask has drawn, on a page that has the
  // files (?missiles=0 = never: gifts go to the Mask's own gift effect, as before). "Gift missiles" off, a fight (the
  // show's `v4` is false), camera mode, or a scene that could not be made: the Mask's own gift effect, unchanged.
  // The VTuber window sends the switch and the volume as v8-cmd actions ('missiles' {on, vol}); 'missile-defend' {kind}
  // and VTMaskPage.missileDefend(kind) are the one hook for the boss fight's taps (swat / blast / laser).
  const mslEl = document.getElementById('maskmsl'), mslTagsEl = document.getElementById('maskmslTags');
  const MS = { on: true, vol: 0.8, logic: null, scene: null, making: false, failed: '', at: 0, gifts: 0, units: 0, defends: 0, eats: 0, hits: 0, ms: 0, freeze: false, err: '', credits: [], sounds: true,
    kill: (() => { try { return new URLSearchParams(location.search).get('missiles') === '0'; } catch (e) { return false; } })() };
  const mslErr = (e) => { MS.err = String(e && e.message ? e.message : e).slice(0, 160); };
  const mslReady = () => { try { return !!(MS.on && MS.logic && MS.scene && MS.scene.ready() && !CAM.on && S.drawnOnce); } catch (e) { mslErr(e); return false; } };
  function mslMake(opts) {
    if (MS.logic || MS.making || MS.failed || MS.kill || !mslEl || !window.VTMissiles || !window.VTMissileScene || !window.BABYLON) return;
    MS.making = true;
    MS.sounds = !(S.a && S.a.maskSounds === false);      // the deck's "Gift sounds" switch: the missiles are made with it (review M6)
    try {
      const VS = window.VTShow;
      MS.logic = window.VTMissiles.createMissiles(Object.assign({ maxFlying: 24, maxWaiting: 120, hitRate: 0.8, nameOf: VS && typeof VS.viewerOf === 'function' ? VS.viewerOf : undefined }, opts || {}));
      const sc = window.VTMissileScene.create(mslEl, { tags: mslTagsEl, base: 'assets/v9/missiles/', volume: MS.vol, sounds: MS.sounds, pic: (v) => { try { pictureOf(v, v.url); return V8.pics.get(v.id) || null; } catch (e) { return null; } } });
      sc.load().then((ok) => { MS.making = false; if (ok) { MS.scene = sc; try { sc.setSounds(MS.sounds); } catch (e) { mslErr(e); } } else { MS.failed = String(sc.stats().failed || 'the scene could not be made').slice(0, 160); MS.logic = null; } },
        (e) => { MS.making = false; MS.logic = null; MS.failed = String(e && e.message ? e.message : e).slice(0, 160); });
    } catch (e) { MS.making = false; MS.logic = null; MS.failed = String(e && e.message ? e.message : e).slice(0, 160); }
  }
  /** a gift to the turret when it can take one (true); false = the Mask's own gift effect */
  function mslGift(e) {
    if (!e || e.type !== 'gift' || !mslReady()) return false;
    let n = 0;
    try { n = MS.logic.gift(e); } catch (er) { mslErr(er); return false; }      // (the Mask's own effect then)
    if (!(n > 0)) return false;
    MS.gifts++; MS.units += n;
    try { mslCredit(e); } catch (er) { mslErr(er); }      // (its own try: the turret has the gift, a gold line that fails never plays it twice)
    return true;
  }
  // DEC 9, item 6: a gift DURING A BOSS FIGHT. It was the fight's alone: a weapon from a random side of the picture, the
  // turret never shown. Now the gatling turret rises out of its rift, locks on and shoots for it too (one missile per gift,
  // all of them land: eating and swatting are his fight moves), and the fight's own gift weapon leaves the turret's muzzle
  // once it is up. The fight's bars, damage and credit are the fight's, unchanged. Turret not usable (Gift missiles off,
  // camera mode, not made): the fight as it was.
  function mslFight(e) {
    const boss = V8.show && V8.show.boss;
    if (!e || e.type !== 'gift' || !boss || boss.phase !== 'fight' || typeof boss.giftFrom !== 'function') { try { if (MS.logic) MS.logic.sure(false); } catch (er) { mslErr(er); } return false; }
    if (!mslReady()) { try { boss.giftFrom(null); } catch (er) { mslErr(er); } return false; }
    let o = [-2.4, -3.2, 2.4], arm = 2.4;
    try {
      const h = S.mask.headState({ mirror: !!(S.a && S.a.mirror) }), mz = MS.scene.env().muzzle, c = (v) => Math.min(4.6, Math.max(-4.6, v));
      if (h && h.ok && h.scale > 1 && mz && Number.isFinite(mz.x) && Number.isFinite(mz.y)) o = [c((mz.x - h.x) / h.scale), c(-(mz.y - h.y) / h.scale), 2.4];
      const st = MS.logic.turret().state; if (st === 'firing' || st === 'hold') arm = 0.25;
      boss.giftFrom(o, arm); MS.logic.sure(true);
    } catch (er) { mslErr(er); }
    const ok = mslGift(e);
    if (ok) MS.fightGifts = (MS.fightGifts || 0) + 1;
    return ok;
  }
  // The gold "<name> sent <gift>" line is the Mask's, pushed by its own gift effect, which a gift the turret takes skips: the
  // page keeps the line for those (review I2), by the Mask's own rule: the row of its gift list (the gift's name first, else
  // its coins), mid gifts and up (never a "chip" row: a rose), 2.5 s, the newest two with the Mask's own names.
  const mslClean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
  function mslCredit(e) {
    const map = S.rows || (window.VTMaskFx && window.VTMaskFx.DEFAULT_GIFT_MAP) || [];
    const gn = mslClean(e.gift, 40).toLowerCase(), v = Number(e.coins != null ? e.coins : e.value) || 1;
    const row = (gn && map.find((r) => r && r.gift && String(r.gift).toLowerCase() === gn)) || map.find((r) => r && !r.gift && v <= (r.upTo == null ? Infinity : r.upTo)) || map.filter((r) => r && !r.gift).pop() || null;
    const nm = mslClean(e.name, 18), gf = mslClean(e.gift, 20);
    if (!row || row.effect === 'chip' || !nm || !S.mask) return;
    let t = 0; try { t = Number(S.mask.clock()) || 0; } catch (er) { t = 0; }
    MS.credits.push({ t0: t, text: gf ? nm + ' sent ' + gf : nm });
    if (MS.credits.length > 8) MS.credits.splice(0, MS.credits.length - 8);
  }
  /** the Mask's names() with the turret's gold lines in (made once per Mask: the page reads names() in one place, the draw) */
  const mslWrapped = new WeakSet();
  function mslNames(mk) {
    if (!mk || typeof mk.names !== 'function' || mslWrapped.has(mk)) return;
    const own = mk.names;
    mslWrapped.add(mk);
    mk.names = function () {
      const list = own.apply(mk, arguments);
      if (!MS.credits.length) return list;
      let t = 0; try { t = Number(mk.clock()) || 0; } catch (e) { return list; }
      while (MS.credits.length && t - MS.credits[0].t0 >= 2.5) MS.credits.shift();
      const add = MS.credits.filter((c) => t - c.t0 >= 0).map((c) => ({ text: c.text, kind: 'gift', age: t - c.t0 }));
      if (!add.length) return list;
      const all = (Array.isArray(list) ? list.slice() : []).concat(add).sort((a, b) => b.age - a.age);      // (oldest first, as the Mask's own)
      return all.length > 2 ? all.slice(-2) : all;
    };
  }
  /** his defence: 'eat' (EAT IT) and the boss fight's taps 'swat' | 'blast' | 'laser'. How many missiles it took (0 = none in the air) */
  function mslDefend(kind) {
    if (!MS.logic || !MS.scene || CAM.on) return 0;
    let got = [];
    try { got = MS.logic.defend(kind); } catch (e) { got = []; }
    MS.defends += got.length;
    return got.length;
  }
  /** the deck's "Gift sounds" switch (the avatar message's maskSounds) for the missile sounds too: OFF = silent missiles;
   *  the Missile volume slider applies while it is ON (review M6) */
  function mslSounds(on) {
    on = on !== false;
    if (on === MS.sounds) return;
    MS.sounds = on;
    if (MS.scene) { try { MS.scene.setSounds(on); } catch (e) { mslErr(e); } }
  }
  /** the window's switch and volume, and the defence hook (true = it was one of these) */
  function mslCmd(c) {
    if (c.action === 'missiles') {
      if (typeof c.on === 'boolean') MS.on = c.on;
      if (c.on === false && MS.logic) { try { MS.logic.clearQueue(); } catch (e) { mslErr(e); } }      // (off mid-show: what waits is dropped at once, not one more goes up; what is in the air flies on and lands; the next gifts are the Mask's own again)
      const v = Number(c.vol); if (c.vol !== undefined && Number.isFinite(v)) { MS.vol = Math.min(1, Math.max(0, v)); if (MS.scene) { try { MS.scene.setVolume(MS.vol); } catch (e) { mslErr(e); } } }
      return true;
    }
    if (c.action === 'missile-defend') { if (S.mask && active()) mslDefend(String(c.kind || '')); return true; }
    return false;
  }
  const mslEat = () => { let ok = false; try { ok = !!S.mask && S.mask.puppet('eat', { text: ' ' }) !== false; } catch (e) { ok = false; } if (ok) MS.eats++; return ok; };      // false (a move still cooling, no puppet stage) = the scene swats it away instead
  const mslHit = (r) => { MS.hits++; try { S.mask.missileHit({ tier: r.tier, n: r.n, face: r.face }); } catch (e) { /* the Mask's flinch is a bonus */ } };
  /** once per picture, after the Mask has drawn: his head -> the logic -> the drawing. Nothing in the air = nothing done at all. */
  function mslFrame(now) {
    const L = MS.logic, sc = MS.scene;
    const dt = MS.at ? Math.min(100, Math.max(0, now - MS.at)) : 0; MS.at = now;
    // SHOW FIX 4: the boss fight's mouth missiles are drawn by this layer (the turret missile's lit body, exhaust, smoke and blast)
    // whenever it can draw; when it cannot (Gift missiles off, camera mode, not made) the Mask draws its own, as before
    let mv = null;
    try { if (S.mask && typeof S.mask.volleyExt === 'function') { const ok = !!(L && sc && !MS.freeze && mslReady()); S.mask.volleyExt(ok); if (ok) mv = S.mask.mouthShots({ mirror: !!(S.a && S.a.mirror) }); } } catch (e) { mslErr(e); mv = null; }
    if (!L || !sc || MS.freeze) return;
    if (CAM.on && L.active()) { L.reset(); try { sc.clear(); } catch (e) { mslErr(e); } }      // camera mode: the Mask's head is not drawn, so nothing circles it
    let busy = false; try { busy = L.active() || sc.active() || !!(mv && mv.length); } catch (e) { mslErr(e); }
    if (!busy) return;
    const b = performance.now();
    let h = null; try { h = S.mask.headState({ mirror: !!(S.a && S.a.mirror) }); } catch (e) { h = null; }
    try { const res = L.step(dt, h, sc.env()); if (mv && mv.length) sc.mouth(mv); sc.draw(dt, res, { logic: L, head: h, eat: mslEat, hit: mslHit }); } catch (e) { mslErr(e); }
    MS.ms += (performance.now() - b - MS.ms) * 0.05;
  }
  /** the Mask switched off: the missiles go with it. A missile scene that throws (a lost graphics context) never stops the Mask (review M2) */
  function mslHide() { MS.credits.length = 0; try { if (MS.logic) MS.logic.reset(); } catch (e) { mslErr(e); } try { if (MS.scene) MS.scene.clear(); } catch (e) { mslErr(e); } }

  function size() {
    const dpr = window.devicePixelRatio || 1;
    let w = Math.max(2, Math.round(window.innerWidth * dpr)), h = Math.max(2, Math.round(window.innerHeight * dpr));
    const k = Math.min(1, MAX_SHORT / Math.min(w, h), MAX_LONG / Math.max(w, h));
    return { width: Math.max(2, Math.round(w * k / 2) * 2), height: Math.max(2, Math.round(h * k / 2) * 2) };
  }
  const getJson = (url) => fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null), () => null);

  async function make() {
    if (S.mask || S.making || performance.now() < S.retryAt) return;
    S.making = true;
    try {
      // his resting face and the gift list first (a server without them, the v2 one, answers nothing: defaults)
      const a = S.a;
      const [n, g] = await Promise.all([getJson('/api/vt/mask-rest'), getJson('/api/vt/gifts')]);
      S.neutral = n && Array.isArray(n.lm) ? n : null; S.restRev = a.maskRest || 0;
      S.rows = g && Array.isArray(g.rows) ? g.rows : null; S.giftsRev = a.maskGifts || 0;
      if (!window.VTMaskLive) throw new Error('mask: its files did not load');
      const sz = size();
      V8.on = wantV8(a);
      S.mask = window.VTMaskLive.create(canvas, { neutral: S.neutral, bsNames: W.BS_NAMES, width: sz.width, height: sz.height, giftMap: S.rows || undefined, giftSounds: a.maskSounds !== false, background: a.maskBg || 'black', eyeLock: a.eyes !== false, v8: V8.on });
      if (typeof S.mask.bgState === 'function') S.mask.bgState(a.maskBg || 'black');      // SCENE BACKGROUNDS: a saved scene starts warming now (programs, pictures), not in the first frame
      if (window.VTMaskCables) window.VTMaskCables.attach(S.mask);      // V9 cables: the show's hype rank (mask.setHype, mask.hypePlus) reaches the cable looks
      mslNames(S.mask); MS.credits.length = 0;      // V9 GIFT MISSILES: the gold line for the gifts the turret takes (review I2)
      S.applied = { mode: 'face', bg: a.maskBg || 'black', sounds: a.maskSounds !== false, viz: '', eyes: a.eyes !== false };
      // V8: the show's brain and the 2D layer over the Mask (bars, pictures, the vote: everything that is read)
      V8.show = null; V8.hud = null; V8.status = null; V8.key = '';
      if (V8.on && hudEl) {
        hudEl.width = sz.width; hudEl.height = sz.height;
        V8.hud = window.VTMaskHud.create(hudEl, { layout: 'stack' });
        V8.show = window.VTShow.create({ mask: S.mask, engines: { VTBoss: window.VTBoss, VTFaceTriggers: window.VTFaceTriggers, VTVotes: window.VTVotes, VTHandPuppets: window.VTHandPuppets, VTVotePool: window.VTVotePool, VTSongNext: window.VTSongNext }, bsNames: W.BS_NAMES, seed: (Date.now() & 0x7fffffff) || 1, pictureOf, bossParams: window.__v8BossParams || null, voteSeconds: Number(window.__v8VoteSecs) || 0 });      // (the two window.__v8... values: proof tools only, e.g. a shorter fight for a clip; never set by the product)
        if (V8.lastShow && Date.now() - V8.lastShow.rx < 15000) V8.show.setShow(V8.lastShow.s, S.mask.clock());
      } else if (hudEl) { try { hudEl.getContext('2d').clearRect(0, 0, hudEl.width, hudEl.height); } catch (e) { /* nothing drawn */ } }
      S.error = ''; S.drawnOnce = false;
      apply();
    } catch (e) {
      S.mask = null;
      S.error = String(e && e.message ? e.message : e).slice(0, 160);
      // again in a while (the graphics card may be busy for a moment), on a fresh canvas; a PC that cannot draw it at all
      // is asked ever more rarely
      S.fails++; S.retryAt = performance.now() + Math.min(30000, 2000 * S.fails);
      try { const c = canvas.cloneNode(false); c.style.display = 'none'; canvas.replaceWith(c); canvas = c; watchContext(); } catch (e2) { /* keep the old one */ }
      setTimeout(() => { if (S.a && S.a.mask && !S.mask) apply(); }, S.retryAt - performance.now() + 50);
    }
    S.making = false;
    if (S.error) apply(); else S.fails = 0;
  }
  function drop() {
    const m = S.mask; S.mask = null; camDrop();
    if (SP && SP.rest) { try { SP.rest(canvas); } catch (e) { /* no show layer */ } }      // V9 FREEZE (a guard): a burn left up goes with the old canvas (before its style is copied)
    V8.show = null; V8.hud = null; V8.status = null; V8.over = null; if (hudEl) hudEl.style.display = 'none';
    if (m) { try { m.destroy(); } catch (e) { /* gone */ } }
    // a canvas that had a graphics context cannot get a new one: a fresh canvas takes its place
    const c = canvas.cloneNode(false);
    c.style.display = 'none'; S.drawnOnce = false;
    canvas.replaceWith(c); canvas = c; watchContext();
  }
  function watchContext() {
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (!S.mask) return;
      S.error = 'the graphics card dropped the picture';
      drop();
      if (S.tries++ < 5) setTimeout(() => { if (S.a && S.a.mask) make(); }, 1500);
    });
  }
  watchContext();

  /** the `avatar` message's mask fields onto the mask (each only when it changed) */
  function apply() {
    const a = S.a, m = S.mask;
    // nothing covers his camera until the mask has drawn its first real picture (and never when it cannot be drawn)
    canvas.style.display = active() && S.mask && S.drawnOnce ? 'block' : 'none';
    canvas.style.transform = a && a.mirror ? 'scaleX(-1)' : '';
    if (namesEl) namesEl.style.display = active() ? 'block' : 'none';
    if (camEl && !active()) camEl.style.display = 'none';      // V9 camera mode: its canvas goes with the Mask
    // V8: the 2D layer shows with the Mask and is NEVER flipped (its words must read right; Mirror flips the Mask only)
    if (hudEl) hudEl.style.display = active() && S.mask && S.drawnOnce && V8.on ? 'block' : 'none';
    // (COUNTDOWN MUSIC: the Mask turned OFF mid-countdown, its song fades out too, 0.5 s, as when switched away; only on
    // that edge of the avatar message, never on a rebuild: drop() / make() leave S.a as it is)
    if (S.wasActive && !active() && SP && SP.rest) { try { SP.rest(canvas); } catch (e) { /* no show layer */ } }      // V9 FREEZE (a guard): switched off mid-burn, nothing of the Mask stays over his camera
    const act = active(); if (S.wasActive && !act && SP && SP.musicStop) SP.musicStop(); S.wasActive = act;
    if (!act) mslHide();                                   // V9 GIFT MISSILES: the Mask switched off, the missiles go with it
    // (COUNTDOWN MUSIC: switched away from the Mask, its countdown song fades out with it, 0.5 s)
    if (!a || !a.mask) { if (!S.unchosenAt) { S.unchosenAt = performance.now(); if (SP && SP.musicStop) SP.musicStop(); } return; }
    S.unchosenAt = 0;
    if (!m) { make(); return; }
    // the puppet show was switched in or out as a whole (?v8=0, or a window that knows nothing of it): the Mask is made again
    if (wantV8(a) !== V8.on && !S.making) { drop(); make(); return; }
    const ap = S.applied;
    if (V8.show) {
      const v = a.v8 || {}, vk = [v.on, v.chat, v.hands, v.rand, v.bars, v.swap, v.orbit, !!a.mirror, v.fightSong, v.handMoves, a.camMode === true].join('|');
      if (ap.v8 !== vk) { ap.v8 = vk; V8.show.settings({ ...v, cam: a.camMode === true }); if (WB.want) V8.show.settings({ worldBeam: true });      // (V9: camera mode = the fight is on his real face, the puppet moves and votes rest)
        try { m.setBars(v.bars || 0); m.setMirror(!!a.mirror); } catch (e) { /* an older mask */ } }
    }
    // V7: he picked something himself while shuffle runs (`pick` went up), or shuffle was switched on / off: everything
    // the message says is shown again (his picks), and shuffle goes on from there
    const wantSh = !Stage.KILL.shuffle && Beat && a.on && a.shuffle ? a.shuffle : '';
    if ((a.pick || 0) !== SH.pick || wantSh !== SH.amount) {
      if (wantSh !== SH.amount) { SH.sh = wantSh ? Beat.createShuffle({ amount: wantSh, seed: (Date.now() & 0xffff) || 1 }) : null; SH.amount = wantSh; }
      SH.pick = a.pick || 0;
      ap.mode = ap.bg = ap.viz = ap.colour = undefined;
    }
    if (ap.mode !== a.maskMode) { ap.mode = a.maskMode; m.setMode(a.maskMode); look.mode = a.maskMode; }
    const ovr = V8.over; if (ovr && ovr.bg && a.maskBg !== ovr.bk) ovr.bg = ''; if (ovr && ovr.style && (a.maskStyle || 'classic') !== ovr.sk) ovr.style = '';      // DEC 9: he picked his own: chat's pick is dropped
    const wantBg = ovr && ovr.bg ? ovr.bg : a.maskBg;
    // DEC 11 (owner): the Hatter opening holds the look (js/v9-show-page.js holdsLook): plain black, no world, galaxy or hand layer, from
    // the press through the void. 'release' = his own pick after the void (or Stop): everything he picked is applied again.
    if (a.camMode === true && !CAM.on && SP && typeof SP.status === 'function' && SP.status().state === 'card') { try { SP.stop(m, canvas); } catch (e) { /* the countdown then ends by itself */ } }      // FREEZE-QA #5: camera mode pressed mid-countdown = a Stop (no countdown layer over his camera; his look comes back)
    let hold = false; try { hold = SP && typeof SP.holdsLook === 'function' ? SP.holdsLook(a) : false; } catch (e) { hold = false; }
    if (hold === 'release') { ap.bg = undefined; ap.style = '-'; HF.on = false; HF.of = null; GX.key = ''; }
    S.lookHeld = hold === true; if (S.lookHeld) BGW.want = null;
    if (!S.lookHeld && ap.bg !== wantBg) { const first = ap.bg === undefined, to = wantBg; ap.bg = to; bgGo(to, !first); look.bg = to; }      // (V9 show opening: a change of background burns in behind a scan line, never a cut)
    // V7: where the face sits and how big (the canvas is flipped as a whole when Mirror is on, so left-right is flipped back)
    // V8: a vote's winner may change his size ("shrink him to an inch", "make him HUGE") or his colour for a while (V8.over)
    const ov = V8.over, oz = ov && ov.zoom ? ov.zoom : 0;
    const pz = Stage.KILL.place ? 1 : a.zoom, px = Stage.KILL.place ? 0 : (a.mirror ? -1 : 1) * (a.offsetX || 0), py = Stage.KILL.place ? 0 : Math.min(a.offsetY, L.placeUp ? L.placeUp('mask') : 0.45), pk = pz + '|' + px + '|' + py + '|' + oz;
    if (ap.place !== pk && typeof m.setPlace === 'function') { ap.place = pk; m.setPlace(oz ? { zoom: oz < 1 ? oz : Math.min(2, Math.max(pz, 1) * oz), x: oz < 1 ? px : px * 0.4, y: oz < 1 ? py : py * 0.4 } : { zoom: pz, x: px, y: py }); }
    // V7: a colour he picked (not there = Auto) and whether the music still moves it
    const own = Stage.KILL.colour ? '' : (a.maskColour || '');
    // (a colour he picks himself on the card while a voted colour shows wins at once: the voted one is dropped)
    if (ov && ov.colour && own !== ov.ck) { ov.colour = ''; }
    ap.colourOwn = own;
    const col = ov && ov.colour ? ov.colour : own, ck = col + '|' + (a.maskColourMusic !== false);
    if (ap.colour !== ck && typeof m.setColour === 'function') { ap.colour = ck; if (TH) TH.paint(m, col, a.maskColourMusic !== false, !!(ov && ov.colour)); else m.setColour(col || null, a.maskColourMusic !== false); look.colour = 'auto'; }      // (V9 COLOURS: a picked theme's colour goes over his own; Crimson = his own)
    if (ap.eyes !== (a.eyes !== false) && typeof m.setEyeLock === 'function') { ap.eyes = a.eyes !== false; m.setEyeLock(ap.eyes); }      // eyes on camera (round 5)
    if (ap.sounds !== a.maskSounds) { ap.sounds = a.maskSounds; m.setGiftSounds(a.maskSounds); }
    mslSounds(a.maskSounds !== false);                     // V9 GIFT MISSILES: "Gift sounds" OFF silences the missiles too (review M6)
    // V9: a style on top of the Mask (no field = classic). Only asked of a mask that has styles; the mask transforms, never cuts.
    // V9 HYPE: the look of the hype-bar ranks (no field = Aura to Nebula, the show's own; 'classic' = the old ladder)
    const hys = a.hypeStyle || 'nebula';
    if (ap.hype !== hys && typeof m.setHypeStyle === 'function') { ap.hype = hys; try { m.setHypeStyle(hys); } catch (e) { /* a mask without the hype looks */ } }      // (what really draws is told back: status().hype)
    const stl = V8.over && V8.over.style ? V8.over.style : a.maskStyle || 'classic';
    if (!S.lookHeld && (ap.style || 'classic') !== stl && typeof m.setStyle === 'function') { ap.style = stl; try { m.setStyle(stl); } catch (e) { /* a style this mask does not have */ }
      // V9 cables: a cable look brings the stream between his hands (the hands layer's effect; it floats at the chest when no hand is up)
      // (V9 SPECTRAL SCARECROW: its smoke between his hands is a hands-layer effect too, js/v9/fx-scarecrow.js)
      if (window.VTHostMasks && !window.VTHostMasks.mask) window.VTHostMasks.mask = m;      // (V9 HOST MASKS: its setLook() picks through this Mask)
      const cab0 = window.VTHostMasks && window.VTHostMasks.LOOKS[stl] ? window.VTHostMasks.LOOKS[stl] : window.VTMaskScarecrow && window.VTMaskScarecrow.LOOKS[stl] ? window.VTMaskScarecrow.LOOKS[stl] : window.VTMaskCables && window.VTMaskCables.LOOKS[stl] ? window.VTMaskCables.LOOKS[stl] : null, cab = cab0 && cab0.effect ? cab0 : null;      // DEC 11 (owner): a look with no hand effect of its own (the Hatter, effect null) is not a cable look: the deck's Hand effect (handFx) drives his hands
      if (typeof m.handsFx === 'function' && (cab || S.cableLook)) { try { m.handsFx(!!cab, cab ? { effect: cab.effect } : undefined); } catch (e) { /* no hands layer on this page */ } }
      if (cab && cab.effect === 'scarecrow-smoke' && typeof m.handsWarm === 'function') { try { m.handsWarm(); } catch (e) { /* its first hand frame makes them then */ } }      // (V9 SPECTRAL SCARECROW, fix round 1: the hands layer is made ready at the pick)
      S.cableLook = !!cab; HF.on = false; HF.over = false;      // (DEC 12: a new look = the hand effect is set again for it)
    }
    // V9 SMART CAMERA: the virtual camera that cuts with the music (no field = off = the Mask's own camera, untouched)
    const camOn = a.maskCam === 'smart';
    if (!!ap.cam !== camOn && typeof m.smartCam === 'function') { ap.cam = camOn; try { S.cam = m.smartCam(camOn); } catch (e) { S.cam = null; /* a mask without the camera */ } }
    camApply(a, m);                                        // V9 CAMERA MODE (no `camMode` field ever = nothing of it is made)
    if (S.lookHeld) {      // DEC 11 (owner): the opening holds: no galaxy, no hand layer (given back with his next pick)
      if (GX.gx && GX.of === m) { try { GX.gx.setOptions({ on: false }); } catch (e) { /* as it is */ } GX.key = ''; }
      try { if (typeof m.handsStats === 'function' && m.handsStats().on) m.handsFx(false); } catch (e) { /* no hands layer */ }
      HF.on = false; HF.of = m;
    } else {
    galaxyApply(a, m);                                     // V9 GALAXY (no `galaxy` field ever = nothing of it is made)
    handFxApply(a, m);                                     // V9 HANDS IN THE SHOW (no `handFx` field ever = the hands layer as before)
    }
    if (FM()) { try { FM().apply(a); } catch (e) { /* the Mask goes on without its face moves */ } }      // SHOW TAB: the face moves (no `faceMoves` field = nothing made)
    // the Visualizer's style (a newer hook of mask/*, used when it is there). The mask alone is shown: no head round it (his pick).
    if (a.maskViz && ap.viz !== a.maskViz && typeof m.setVisualizer === 'function') { ap.viz = a.maskViz; try { m.setVisualizer(a.maskViz); look.viz = a.maskViz; } catch (e) { /* a name this mask does not have */ } }
    if (a.maskGifts && a.maskGifts !== S.giftsRev) {
      S.giftsRev = a.maskGifts;
      getJson('/api/vt/gifts').then((g) => { if (g && Array.isArray(g.rows) && S.mask) { S.rows = g.rows; S.mask.setGiftMap(g.rows); } });
    }
    if (a.maskRest && a.maskRest !== S.restRev) {
      S.restRev = a.maskRest;
      getJson('/api/vt/mask-rest').then((n) => { if (n && Array.isArray(n.lm) && S.mask) { S.neutral = n; S.mask.setNeutral(n); } });
    }
  }

  // ---------------------------------------------------------------- the face
  Boot.onBinary = (buf) => {
    const f = W.unpackFace(buf);
    if (!f) return;
    S.frames++;
    if (!S.mask || !S.a || !S.a.mask) return;
    let ok = false;
    const held = !!(SP && SP.holdsFace && SP.holdsFace());  // countdown 2.0: while the Mask sleeps it wears the sleeping face (js/v9-show-page.js)
    const pk = PK(), g = pk && !CAM.on && !held ? pk.face(f) || f : f;      // DEC 9 SHOW PACK: his own frame; on the way back from the idle face it is blended (no snap)
    if (!held) { try { ok = ((f) => S.mask.frame(f.lm, f.bs, f.mat, { width: f.w || 1, height: f.h || 1 }, f.at))(g); } catch (e) { ok = false; } }
    if (W3D) W3D.face(f.lm ? f.bs : null, f.lm ? f.mat : null);      // 3D WORLDS: his head turn, mouth and blink for the world that is on
    if (SP) SP.face(f.lm, f.w, f.h, f.bs, f.mat);           // V9 show opening: where his real face is (only kept while it is needed)
    if (CAM.on && CAM.c && f.lm) { try { CAM.c.face(f.lm, f.w || 1, f.h || 1); } catch (e) { /* the outline only */ } }      // V9 camera mode: the raw points, for the Align outline
    if (CAM.on && CAM.fc) { try { CAM.fc.face(f.lm, f.bs, f.mat, f.w || 1, f.h || 1, S.mask.clock()); } catch (e) { /* the next frame */ } }      // DEC 11 FACE CAM: his face gestures
    if (ok) { S.faces++; S.faceN++; S.newFaceAt = f.at; if (S.log && S.log.faces.length < 20000) S.log.faces.push([f.at, epoch(), f.lm[3], f.lm[4]]); }
    // V8: his REAL face is the boss's controller (mouth wide = eat, a head turn = dodge, a pucker = the shield ...)
    if (fmLive && !held) { try { fmLive.face(f); } catch (e) { /* the next frame */ } }      // SHOW TAB: the face moves read his face (only while switched on)
    if (V8.show) { try { V8.nose = f.lm ? [f.lm[3], f.lm[4]] : null; V8.show.face(f.lm ? { bs: f.bs, mat: f.mat, lm: f.lm } : null, S.mask.clock()); } catch (e) { /* the next frame */ } }
  };

  // ---------------------------------------------------------------- the music
  const fromList = (f) => ({ bass: f[0], mid: f[1], high: f[2], beat: f[3], kick: f[4], hit: f[5], level: f[6], bright: f[7] });
  /** the gift sounds must not move the mask: while one sounds, the music is held at what it was just before */
  function guard(f, now) {
    const H = S.held;
    if (!ownSound(now)) {
      const k = 0.03;
      H.bass += (f.bass - H.bass) * k; H.mid += (f.mid - H.mid) * k; H.high += (f.high - H.high) * k; H.level += (f.level - H.level) * k;
      return f;
    }
    S.guarded++;
    return { bass: Math.min(f.bass, H.bass), mid: Math.min(f.mid, H.mid), high: Math.min(f.high, H.high), beat: Math.min(f.beat, 0.15), kick: 0, hit: 0, level: Math.min(f.level, H.level), bright: f.bright };
  }
  function onAudio(m) {
    const now = performance.now();
    if (!m.own && SP && SP.musicOwns && SP.musicOwns()) return;      // COUNTDOWN MUSIC: the song is heard from this page meanwhile
    S.src = m.s === 'pc' || m.s === 'obs' ? m.s : 'voice'; S.srcAt = now;
    if (TH && S.a && S.a.on && !S.a.mask && Array.isArray(m.f) && m.f.length >= 8) TH.audio(fromList(m.f), now, S.src, 'hero');      // V9 COLOURS: a hero's face gets the strobe too (a page layer)
    if (!Array.isArray(m.f) || m.f.length < 8 || !S.mask || !active()) return;
    WB.beat = Math.max(WB.beat, Math.min(1, Math.max(Number(m.f[3]) || 0, Number(m.f[4]) || 0)));      // DEC 10: the music's pulse for the hyper beam in the Mask's world
    // V8: the Mask's own ear for "is a song playing?" (only used while LIVE Link says nothing): the PC's sound level,
    // never while one of the Mask's own sounds is playing, nor while its boss music is (V9)
    if (V8.show && !ownSound(now) && !bossHeard(now)) V8.show.ear(Number(m.f[6]) || 0, S.src, S.mask.clock());
    const f = guard(fromList(m.f), now);
    shuffleStep(f, now);
    if (TH) TH.audio(f, now, S.src);                       // V9 COLOURS: a kick = one strobe flash (3 a second at most; real music only)
    if (SP) SP.audio(f, S.mask.clock());                   // V9 show opening: the beat its zero and its impact land on
    if (S.src === 'pc') { try { S.mask.audio(f); } catch (e) { /* the next one */ } }
    else { S.target = f; if (f.kick) S.kick = Math.max(S.kick, f.kick); }       // a level 20 times a second: eased in draw()
  }
  /**
   * V7 SHUFFLE TO THE BEAT: the music numbers go through the beat clock; on a phrase line (or a drop) the director
   * changes the look. Only from real music (what the PC plays, or the level OBS hears): never from his voice, never
   * while a gift is playing (mask.busy()), never while the music is silent. A colour he picked is never changed.
   */
  function shuffleStep(f, now) {
    const a = S.a, m = S.mask;
    if (!SH.sh || !m || !a) return;
    let acts = null;
    try {
      acts = SH.sh.push(f, now / 1000, {
        kind: 'mask', keepMode: true, busy: !!S.lookHeld || showBusy() || (typeof m.busy === 'function' ? m.busy() : false), mode: look.mode, home: a.maskMode, viz: look.viz, bg: look.bg, colour: look.colour,
        bgs: shuffleBgs(), vizs: vizNames() || L.MASK_VISUALIZERS, colours: a.maskColour || Stage.KILL.colour || typeof m.setColour !== 'function' ? null : Beat.AUTO_COLOURS, themeLock: !!(TH && TH.locked()),
      });
    } catch (e) { acts = null; }
    if (!acts) return;
    for (const x of acts) {
      try {
        if (x.set === 'mode') m.setMode(x.value); else if (x.set === 'bg') bgGo(x.value, true); else if (x.set === 'viz') m.setVisualizer(x.value);
        else if (x.set === 'colour') { if (!(TH && TH.locked())) m.setColour(x.value === 'auto' ? null : x.value, true); else continue; }
        look[x.set] = x.value;
      } catch (e) { /* a look this mask does not have */ }
    }
    SH.changes++; SH.last = { at: Date.now(), why: acts.why, acts: acts.map((x) => x.set + '=' + x.value) };
    if (S.log && S.log.shuffles) S.log.shuffles.push([epoch(), acts.why, SH.last.acts.join(' ')]);
  }
  function onMic(m) {
    const now = performance.now();
    if (V8.show && S.mask) V8.show.mic(Number(m.level) || 0, S.mask.clock());      // V8: a real yell = the scream (with a wide jaw)
    if (now - S.srcAt > 2500) S.src = 'voice';             // nothing from the app about the music (an older server): his voice
    if (S.src !== 'voice' || !active()) return;
    const f = guard(follower.push(Number(m.level) || 0, now / 1000), now);
    S.target = f; if (f.kick) S.kick = Math.max(S.kick, f.kick);
  }

  // SHOW TAB, WORLD PREWARM (js/v9/world-prewarm.js): `show-prewarm` = make these 3D worlds now, off screen, so the first switch on air is instant
  let PW3 = null;
  const prewarm = () => (PW3 || (PW3 = window.VTWorldPrewarm && window.VTWorld3D && window.VTWorld3D.host ? window.VTWorldPrewarm.create(window.VTWorld3D.host, () => [canvas.width || 1080, canvas.height || 1920], () => (S.a && S.a.maskBg) || '') : null));
  Boot.onAny = (m) => {
    if (m && m.t === 'show-prewarm' && Array.isArray(m.worlds)) { try { const p = prewarm(); if (p) p.ask(m.worlds.slice(0, 8)); } catch (e) { /* the world warms when picked, as before */ } return; }
    if (!m || typeof m !== 'object') return;
    if (W3D && (m.t === 'mask-event' || m.t === 'v8-hands' || m.t === 'mask-audio') && S.mask && active()) { try { W3D.message(m); } catch (e) { /* one message lost */ } }      // 3D WORLDS: gifts, votes, chat commands, his hands and the spectrum reach the world that is on (js/v9/world3d-bus.js)
    if (m.t === 'mask-event' && m.e && m.e.type === 'comment' && /^\s*(i'?m\s+)?here\b/i.test(String(m.e.text || '')) && !RC.off && S.a && S.a.on) { try { const b = RC.get(); if (b) b.event({ type: 'here', name: m.e.handle || m.e.name }, { cam: CAM.on, off: RC.off }); } catch (e) { /* the next one */ } }      // DEC 12 OWNER: roll call always on: chat HERE = name on screen + a chime
    if (m.t === 'avatar') { RC.off = m.rollcall === false; if (RC.layer) RC.layer.off(RC.off); }   // V9 ROLL CALL: the deck's switch (off = no board, no toast)
    if (m.t === 'avatar') { const a = L.readAvatarMessage(m); if (a) { const was = active(); S.a = a; apply(); if (active() && !was) loop(); } }
    else if (m.t === 'mask-audio') onAudio(m);
    else if (m.t === 'mic') onMic(m);
    // V9 ROLL CALL: LIVE Link's board events go to the board (a layer over the whole page: the Mask, Ryo or Melanie steps
    // into its corner; in camera mode the board is glass), never to the Mask's effects or the puppet show
    else if (m.t === 'mask-event' && m.e && (m.e.type === 'rollcall' || m.e.type === 'linked')) { if (S.a && S.a.on) { try { const b = RC.get(); if (b) b.event(m.e, { cam: CAM.on, off: RC.off }); } catch (e) { /* the board's next event */ } } }
    else if (m.t === 'mask-event' && m.e && m.e.type === 'songnext') { if (V8.show && S.mask && active()) { try { V8.show.songNext(m.e, S.mask.clock()); } catch (e) { /* the vote's next answer */ } } }      // DEC 9: LIVE Link's answers for "Whose song is up next?"
    else if (m.t === 'v9-theme') { if (TH) { TH.msg(m, performance.now()); look.colour = 'auto'; } }      // V9 COLOURS: the deck's theme / strobe / intensity
    else if (m.t === 'mask-event') {
      if (!S.mask || !active() || !m.e || typeof m.e !== 'object') return;
      S.events++; S.lastEventAt = performance.now();
      // V8: the show takes it first (a tap = a missile in a fight, a comment = a vote or a chat word, a gift = a weapon
      // or a move); `v4` says whether the Mask's older gift effect plays as well (not in a fight)
      let v4 = true;
      if (SP) SP.event(m.e);                               // V9 show opening: taps and gifts charge the countdown card's meter
      if (SP && SP.ownsEvents && SP.ownsEvents()) return;  // HATTER COUNTDOWN: while it runs, the room's taps, gifts and names go into its tubes only (no missiles, banners or gift boxes over the opening)
      if (GX.gx && GX.of === S.mask) { try { GX.gx.event(m.e, S.mask.clock()); } catch (e) { /* one event lost */ } }      // V9 GALAXY: chat plays with his galaxy (only while it is out and the card lets chat)
      if (V8.show && m.e.type === 'gift' && typeof V8.show.giftMoves === 'function') { try { V8.show.giftMoves(!mslReady()); } catch (e) { /* its gift moves as before */ } }      // V9 FIX, Dec 4 (final review I-2): a gift the turret will take is the missile's alone, no puppet move as well; Gift missiles off (or not up): as before
      if (V8.show) { try { v4 = V8.show.event(m.e, S.mask.clock()).v4 !== false; } catch (e) { v4 = true; } }      // (V9 camera mode: outside a fight the effect plays as ever; in a fight a tap is a missile at his real face)
      if (giftCapped(m.e)) { crowdPower(m.e); return; }      // SHOW TAB SAFE MODE: too many effects on screen already: this one counts (meters, votes, the fight) but is not drawn
      if (m.e.type === 'gift') mslFight(m.e);              // DEC 9, item 6: in a boss fight the gatling turret rises and shoots for the gift too
      if (v4 && mslGift(m.e)) v4 = false;                 // V9 GIFT MISSILES: a gift goes to the turret when it can take it (then not to the Mask's own gift effect)
      if (v4) { try { S.mask.fire(m.e); } catch (e) { /* an event the mask does not know */ } }
      crowdPower(m.e);                                     // SHOW TAB extra: a gift / a like storm fires one of his hand powers (only with its switch on)
    }
    // V8: a button / key on the VTuber window, or one of LIVE Link's global keys. (Release A: EAT IT comes this way too and
    // works with the Puppet show switched off: the show's brain is there whenever the Mask is, and takes 'eat' first.)
    // V9 GIFT MISSILES: its switch / volume / the defence hook come this way; EAT IT with a missile in the air eats the missile (the album's eat waits for the next press)
    // V9 MELT: the deck's "Melt 30 s" pad (one tap = the 30-second melt; a tap while melted = the early reform). A look that cannot melt: nothing happens.
    else if (m.t === 'v8-cmd' && m.action === 'melt30') { if (S.mask && active() && typeof S.mask.melt === 'function') { try { S.mask.melt('toggle', 'pad'); } catch (e) { /* one press lost */ } } }
    else if (m.t === 'v8-cmd' && (mslCmd(m) || (m.action === 'eat' && S.mask && active() && mslDefend('eat') > 0))) { /* taken by the gift missiles */ }
    else if (m.t === 'v8-cmd') { if (V8.show && S.mask && active()) { try { V8.show.cmd(m, S.mask.clock()); } catch (e) { /* one press lost */ } } else if (m.action === 'tap' && window.VTShow && window.VTShow.GALAXY_MOVES.includes(m.name)) galaxyKey(m.name); }      // (V9 GALAXY: without the show's brain his galaxy key still comes here)      // (in V9 camera mode the director itself lets the fight and its hand moves through and rests the others)
    // V8: LIVE Link's show state (song on air, its cover, the hype rank, his score). Older than 15 s = not believed.
    else if (m.t === 'v8-show') { if (m.s && typeof m.s === 'object' && typeof m.rx === 'number' && Date.now() - m.rx < 15000) { V8.lastShow = { s: m.s, rx: m.rx }; if (SP) SP.show(m.s); if (V8.show && S.mask) V8.show.setShow(m.s, S.mask.clock()); } }
    // V9 SHOW OPENING (js/v9-show-page.js): the countdown card, the transform between his real face and the Mask
    else if (m.t === 'show-cmd') { if (SP && S.mask && active() && L.v9Shows('countdown') && !CAM.on) {      // (V9 INTEGRATION: not in camera mode: the card and the transform need the Mask's own picture, which camera mode does not draw)
      try { SP.cmd(m, S.mask, canvas, { neutral: S.neutral, bsNames: W.BS_NAMES }); } catch (e) { /* one press lost */ }
      if ((m.do === 'countdown' || m.do === 'stop') && S.a) { try { apply(); } catch (e) { /* the next message */ } } } }      // DEC 11 (owner): the opening's look hold starts / ends now, not at his next message
    // V8: the hand model's raw result, for the angel / devil puppets (the tracker sends it only while the switch is on)
    else if (m.t === 'v8-hands') { if ((S.cableLook || (HF.on && HF.of === S.mask) || (GX.gx && GX.of === S.mask && GX.gx.wants())) && S.mask && active() && Array.isArray(m.hands) && typeof S.mask.handsInput === 'function') { try { S.mask.handsInput(m.hands.slice(0, 2), { aspect: m.w && m.h ? m.w / m.h : 0.5625, at: m.at }); } catch (e) { /* the next one */ } }      // V9 cables: his hands drive the stream
      if (V8.show && S.mask && active() && Array.isArray(m.hands)) { try { if (PK()) m.hands = PK().hands(m.hands); /* DEC 9 SHOW PACK: a hand lost for a moment is held and fades */ V8.show.hands(m.hands.slice(0, 2), { aspect: m.w && m.h ? m.w / m.h : 0.5625, face: V8.nose }, S.mask.clock()); camHands(m.hands.slice(0, 2), m.w && m.h ? m.w / m.h : 0.5625, S.mask.clock()); } catch (e) { /* the next one */ } } }
    // COUNTDOWN MUSIC: the Mask is OFF (V9 INTEGRATION: or in camera mode, which drops the other show commands): Stop, "Fade music out" and the music switch still reach its song (and never start it)
    if (m.t === 'show-cmd' && SP && (!(S.mask && active()) || CAM.on) && (m.do === 'stop' || m.do === 'music' || m.do === 'musicFade')) { try { if (S.mask) SP.cmd(m, S.mask, canvas, { neutral: S.neutral, bsNames: W.BS_NAMES, maskOff: true }); else if (SP.musicStop && !(m.do === 'music' && m.on === true)) SP.musicStop(); } catch (e) { /* one press lost */ } }
    // V9 PACK, Dec 3: the boss fight's hand-move keys (J swat, P palm blast, L face laser) knock live gift missiles away too; the press goes on to the show as before
    if (m.t === 'v8-cmd' && m.action === 'tap' && ['swat', 'blast', 'laser'].includes(m.name) && S.mask && active()) mslDefend(m.name);
  };

  // ---------------------------------------------------------------- drawing
  let looping = false;
  function names(list) {
    if (!namesEl) return;
    try { const h = S.mask && typeof S.mask.hud === 'function' ? S.mask.hud() : null; if (h && h.boss) list = null; } catch (e) { /* the lines as before */ }      // (DEC 11 rehearsal: no gift lines over the boss bars; the fight's HUD credits them itself)
    const n = list ? list.length : 0;
    while (namesEl.children.length > n) namesEl.lastChild.remove();
    while (namesEl.children.length < n) namesEl.appendChild(document.createElement('div'));
    for (let i = 0; i < n; i++) {
      const el = namesEl.children[i], it = list[i], age = Number(it.age) || 0;
      if (el.textContent !== it.text) el.textContent = String(it.text || '').slice(0, 60);
      el.className = it.kind === 'gift' ? 'gift' : 'join';
      el.style.opacity = String(Math.max(0, Math.min(1, age / 0.2, (2.5 - age) / 0.35)));
    }
  }
  // V9 SMART CAMERA: the camera stands straight on while a countdown runs: the show opening's countdown card, its transform,
  // the Mask asleep before it wakes (js/v9-show-page.js, when the page has it). Looked at ten times a second.
  const CD = { at: -1e9, on: false, cam: null };
  function camCountdown(now) {
    if (now - CD.at < 100 && CD.cam === S.cam) return;
    CD.at = now;
    let on = false;
    try { const P = window.VTShowPage, st = P && typeof P.status === 'function' ? P.status() : null; on = !!(st && (st.state === 'card' || st.running || (st.c2 && st.c2.hold))); } catch (e) { on = false; }
    if (on !== CD.on || CD.cam !== S.cam) { CD.on = on; CD.cam = S.cam; try { S.cam.aside('countdown', on); } catch (e) { /* an older camera */ } }
  }
  function draw() {
    const now = performance.now(), m = S.mask;
    if (!m) return;
    if (S.src !== 'pc' && S.target) {                      // a level-only source: ease to it, a kick goes in once
      const c = S.cur, t = S.target, k = 0.45;
      c.bass += (t.bass - c.bass) * k; c.mid += (t.mid - c.mid) * k; c.high += (t.high - c.high) * k; c.level += (t.level - c.level) * k; c.beat = t.beat; c.bright = t.bright;
      try { m.audio({ ...c, kick: S.kick, hit: 0 }); } catch (e) { /* the next one */ }
      S.kick = 0;
    }
    v8Step(now);                                           // V8: the show steps and feeds the Mask before it draws (V9 camera mode: only its boss fight runs)
    bossMusicTick();                                       // V9: the boss music follows the fight (and his song) at once
    if (CAM.bc) {                                          // V9: the fight on his real face is drawn by camera mode's layer; under a song its sounds are turned down
      try { const bs = CAM.on && V8.show ? V8.show.state.bs : null; CAM.bc.state(bs); CAM.bc.setBars(S.a && S.a.v8 ? S.a.v8.bars || 0 : 0); CAM.bc.hands(CAM.hr && m.clock() - CAM.hrAt < 0.5 ? CAM.hr : null); } catch (e) { /* the next frame */ }
    }
    try { const st = V8.status; if (typeof m.setDuck === 'function') m.setDuck(st && st.song && st.fight ? FIGHT_DUCK : 1); } catch (e) { /* an older mask */ }
    if (S.applied.cam && S.cam && S.cam.on) camCountdown(now);      // V9 SMART CAMERA: straight on while a countdown runs
    let drew = false;
    { const pk = PK(); if (pk && !CAM.on && !(SP && SP.holdsFace && SP.holdsFace())) { try { const i = pk.idle(now); if (i) m.frame(i.lm, i.bs, i.mat, { width: i.w || 1, height: i.h || 1 }, Date.now()); } catch (e) { /* the Mask holds its last face, as before */ } } }      // DEC 9 SHOW PACK: the tracker lost him for over 0.5 s: the breathing idle face, eased in and out
    if (SP && SP.beforeDraw) { try { SP.beforeDraw(m); } catch (e) { /* his own face then */ } }      // countdown 2.0: the sleeping face goes in (nothing unless it sleeps)
    try {      // V9 FIX, Dec 4 (final review M-1): a theme step that throws is skipped this frame; the Mask still draws
    if (TH) TH.frame(m, now);                              // V9 COLOURS: a theme's 300 ms crossfade steps (nothing when still)
    } catch (e) { /* the theme's next step */ }
    try { drew = m.draw() !== false; S.drawRun = 0; S.remakeRun = 0; } catch (e) { if (drawFailed(e)) return; }      // V9 FREEZE (fix round 2): a throw skips this frame only (it was S.error, and the Mask stayed frozen until it was made again)
    if (drew && SP) { try { SP.afterDraw(m, canvas, { mirror: !!(S.a && S.a.mirror) }); } catch (e) { /* the Mask goes on without the show layer */ } }      // V9 show opening (does nothing until a show-cmd came)
    if (drew && TF) { try { TF.afterMask(m, canvas); } catch (e) { /* a change of face then cuts */ } }      // V9 transforms: the finished picture, while one runs (nothing otherwise)
    if (BGW.want && drew && !S.lookHeld) bgGo(BGW.want, BGW.burn);      // V9 BACKGROUNDS: a background still getting ready comes in once it can draw
    try {      // V9 FIX, Dec 4 (final review M-1): Face's World asking or coming in that throws is skipped this frame; the rest of the frame goes on
    if (drew && !CAM.on && !showBusy() && now - (S.worldAsk || 0) > 3000 && typeof m.worldDue === 'function' && m.worldDue()) { S.worldAsk = now; const go = () => { S.worldAsk = 0; m.worldTake(); }; if (SP && BURN && S.drawnOnce) SP.swap(go); else go(); }      // V9 BACKGROUNDS: Face's World follows a new style in, behind the same burn
    } catch (e) { /* asked again next time */ }
    if (drew) {
      S.draws++; S.fpsN++;
      if (!S.drawnOnce) { S.drawnOnce = true; S.firstDrawAt = performance.now(); canvas.style.display = active() ? 'block' : 'none'; if (hudEl) hudEl.style.display = active() && V8.on ? 'block' : 'none'; }
      // V8: the 2D layer (never flipped; with Mirror on, what rides on the Mask's picture has its x flipped to follow)
      if (V8.hud) { try { const b = performance.now(); V8.hud.draw(m.hud(), { mirror: !!(S.a && S.a.mirror), barsY: S.a && S.a.v8 ? S.a.v8.bars || 0 : 0 }); V8.hudMs = (V8.hudMs || 0) + (performance.now() - b - (V8.hudMs || 0)) * 0.05; } catch (e) { /* the next frame */ } }
      // V7: the small picture for the VTuber window (only while it asks for it)
      if (S.a && S.a.pv && S.drawnOnce && active()) { const d = Stage.picture(V8.hud && hudEl ? [{ canvas, mirror: !!S.a.mirror }, { canvas: hudEl, mirror: false }] : [{ canvas, mirror: !!S.a.mirror }], now); if (d) Boot.send({ t: 'avatar-ack', ready: true, on: S.a.on, character: S.a.character, mask: window.VTMaskPage.status(), fps: S.fps, w: canvas.width, h: canvas.height, at: Date.now(), pv: d }); }
      if (S.newFaceAt) { const d = epoch() - S.newFaceAt; S.lat.push(d); if (S.lat.length > 600) S.lat.splice(0, 300); if (S.log && S.log.draws.length < 20000) S.log.draws.push([S.newFaceAt, epoch()]); S.newFaceAt = 0; }
    }
    if (drew) galaxyWarm(m, now);                          // (galaxy fix 1, I4: between frames, never in one)
    if (CAM.bc) { try { const cu = CAM.bc.takeCues(); if (cu.length) m.cues(cu); } catch (e) { /* silent */ } }      // V9: the sounds of the fight on his face
    camFade(m);                                            // V9 camera mode: the Mask's canvas fades out / in with the change
    try { worldBeam(m, drew); } catch (e) { /* the Mask goes on without the beam */ }
    if (fmLive) { try { fmLive.frame(drew && !CAM.on); } catch (e) { /* the Mask goes on without its face moves */ } }      // SHOW TAB: the face moves' drawings, at the Mask's head      // DEC 10: the hyper beam in the Mask's world (right after the Mask's own draw: its picture is still there to read)
    if (S.drawnOnce) { try { if (!MS.logic) mslMake(); mslFrame(now); } catch (e) { mslErr(e); } }      // V9 GIFT MISSILES (made once the Mask is on screen; nothing in the air = nothing done; never stops the Mask's loop)
    try { if (CAM.on && CAM.c) camNames(CAM.c.callout(m.names(), m.clock())); else { if (CAM.lane) { CAM.lane = false; namesEl.style.top = ''; namesEl.style.transform = ''; } names(m.names()); } } catch (e) { names(null); }      // (V9 camera mode: one name at a time, under his chin)
    if (now - S.fpsAt >= 1000) { const s = (now - S.fpsAt) / 1000; S.fps = Math.round(S.fpsN / s); S.faceHz = Math.round(S.faceN / s); S.fpsN = 0; S.faceN = 0; S.fpsAt = now; }
  }
  // V9 FREEZE (fix round 2): the Mask threw inside its own draw. That frame is skipped and the next one tries again (said once in the log). Three in a row: the Mask is made again, as when the puppet show is switched (drop + make), at most every 2, 4, 8, 16, 30 s (never a storm of graphics contexts); still throwing after three of those: status() says it cannot draw. A good frame resets it all.
  function drawFailed(e) {      // (V9 FREEZE, fix round 2) true = the Mask was let go and is being made again
    const msg = String(e && e.message ? e.message : e).slice(0, 160), now = performance.now(); S.drawErr = msg; S.drawErrs = (S.drawErrs || 0) + 1; S.drawRun = (S.drawRun || 0) + 1;      // (V9 FREEZE, fix round 2)
    if (S.drawErrs === 1) console.warn('VTuber Mask: the Mask threw while drawing (that frame is skipped, the next one tries again): ' + msg);      // (V9 FREEZE, fix round 2)
    if (S.drawRun < 3 || now - (S.remakeAt || -1e9) < Math.min(30000, 2000 * 2 ** (S.remakeRun || 0))) return false;      // (V9 FREEZE, fix round 2)
    S.drawRun = 0; S.remakeRun = (S.remakeRun || 0) + 1; S.remakes = (S.remakes || 0) + 1; S.remakeAt = now; if (S.remakes === 1) console.warn('VTuber Mask: the Mask kept throwing while drawing, it is made again: ' + msg); drop(); if (S.a && S.a.mask) make(); return true; }      // (V9 FREEZE, fix round 2)
  /** DEC 9 INT r2, 3D WORLDS a.maskVisible: false while the Mask is not in front of the world: the face button on HIDDEN (galaxy), the Visualizer (no face), the show pack's opener before the Mask stands there, and the outro's black */
  function maskVisibleNow() {
    if (look.mode === 'visualizer') return false;
    if (GX.gx && GX.of === S.mask && typeof GX.gx.faceK === 'function' && GX.gx.faceK() < 0.1) return false;
    const sp = window.VTShowPackPage; if (sp && typeof sp.maskVisible === 'function' && sp.maskVisible() === false) return false;
    return true;
  }
  function loop() {
    if (looping) return;
    looping = true; S.fpsAt = performance.now(); S.fpsN = 0; S.faceN = 0;
    const step = () => {
      if (!active()) { looping = false; names(null); return; }
      // V9 FREEZE (a guard): an error in one frame must not end the drawing (the next frame was never asked for, and
      // `looping` stayed true, so nothing but a reload could start it again)
      if (W3D && typeof W3D.maskVisible === 'function') { try { W3D.maskVisible(maskVisibleNow()); } catch (e) { /* the world keeps its last answer */ } }      // 3D WORLDS (DEC 9 INT r2): a.maskVisible
      try { draw(); } catch (e) { S.frameErr = String(e && e.message ? e.message : e).slice(0, 160); if (!(S.frameErrs = (S.frameErrs || 0) + 1, S.frameErrs > 1)) console.warn('VTuber Mask: an error inside a drawn frame (the drawing goes on): ' + S.frameErr); }      // (its own place, never S.error: that one tells his window the Mask cannot be drawn)
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // not chosen for a minute: the mask gives its graphics memory back (the encoder next to it may want it)
  setInterval(() => { if (S.mask && S.unchosenAt && performance.now() - S.unchosenAt > 60000) { drop(); S.unchosenAt = 0; } }, 5000);
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (!S.mask) return; const sz = size(); if (sz.width === canvas.width && sz.height === canvas.height) return; drop(); if (S.a && S.a.mask) make(); }, 400);
  });

  /** the Visualizer styles this mask offers (null = it has only the one): asked from mask/*, never guessed beyond its own list */
  function vizNames() {
    const m = S.mask;
    if (!m || typeof m.setVisualizer !== 'function') return null;
    let list = null;
    try { const st = m.stats(); list = (st && st.visualizers) || (window.VTMaskFx && window.VTMaskFx.VISUALIZERS) || null; } catch (e) { list = null; }
    if (!Array.isArray(list) || !list.length) list = ['orb', 'tunnel', 'yinyang'];
    return list.filter((n) => typeof n === 'string' && /^[a-z0-9-]{1,24}$/.test(n)).slice(0, 8);
  }
  // V9 BACKGROUNDS: a change of background, burned in (when the show layer runs and the Mask has drawn) and only once the
  // new one can draw: one still compiling or decoding its pictures is waited for (draw() asks again each frame, 5 s at
  // most, then it comes anyway); one that cannot show at all keeps the background that is on (and says so once).
  const BGW = { want: null, burn: false, at: 0, warned: false };
  function bgGo(to, burn) {
    const m = S.mask; if (!m) return;
    let st = 'ready';
    try { if (typeof m.bgState === 'function') st = m.bgState(to); } catch (e) { st = 'ready'; }
    if (st === 'fail') { BGW.want = null; if (!BGW.warned) { BGW.warned = true; console.warn('mask: the background', to, 'cannot show; the one that is on stays'); } return; }
    if (st === 'wait') { if (BGW.want !== to) { BGW.want = to; BGW.burn = burn; BGW.at = performance.now(); } if (performance.now() - BGW.at < 5000) return; }
    BGW.want = null;
    try {      // V9 FIX, Dec 4 (final review M-1): a background that throws as it is set is skipped; the one that is on stays
    const pk = typeof PK === 'function' ? PK() : null;
    if (pk && !CAM.on && burn && S.drawnOnce && pk.swap(() => m.setBackground(to), null, to)) { /* DEC 9 SHOW PACK: behind an iris / shatter / streak, on the beat (never a cut) */ }
    else if (SP && BURN && !CAM.on && burn && S.drawnOnce) SP.swap(() => m.setBackground(to)); else m.setBackground(to);      // never over his camera (camera mode: V9 FREEZE fix round 1's rule)
    } catch (e) { /* the background that is on stays */ }
  }
  /** the show layer is busy (a countdown, the card or a face-to-face transform): Face's World waits */
  function showBusy() { try { const s = SP && SP.status ? SP.status() : null; return !!(s && (s.state !== 'off' || s.running)); } catch (e) { return false; } }
  /** what the beat shuffle may change the background to: the original seven only, the newer ones are his own picks (Ruling R30) */
  function shuffleBgs() { const all = L.MASK_BACKGROUNDS.concat(L.MASK_WORLDS || []), own = bgNames(); return (own ? own.filter((n) => all.includes(n)) : all).filter((n) => !['black', 'face-world', 'helix3d', 'subway3d', 'fractal3d', 'drive3d'].includes(n)); }      // DEC 11 owner (repetitive shuffle): every background and world the Mask offers, but black, face-world and the 3D worlds (a rebuild on each visit: pick-only)
  /** the backgrounds this mask offers, from its own list (stats().backgrounds); null = an older mask that does not say */
  function bgNames() {
    let list = null;
    try { const st = S.mask ? S.mask.stats() : null; list = st && st.backgrounds; } catch (e) { list = null; }
    return Array.isArray(list) && list.length ? list.filter((n) => typeof n === 'string' && /^[a-z0-9-]{1,24}$/.test(n)).slice(0, 40) : null;      // (V9 BACKGROUNDS: 15 now; SCENE BACKGROUNDS: 22; DEC 9 INT: 27 with the four Dec 9 worlds, so up to 40 (it was 24: Leviathan Sea, Helix Tunnel and Code Hallway fell off the list the window is told, and off its pickers))
  }
  const q = (list, p) => { if (!list.length) return null; const s = list.slice().sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] * 10) / 10; };
  window.VTMaskPage = {
    showPack: { mask: () => (S.mask && active() ? S.mask : null), cam: () => CAM.on, world: () => (S.a && S.a.maskBg) || '' },      // DEC 9 SHOW PACK: what js/showpack/page.js needs of this page
    /** what the avatar page tells the app about the Mask once a second (inside its avatar-ack) */
    status() {
      let st = null;
      const guard = (f) => { try { return f(); } catch (e) { return null; } };      // V9 FIX, Dec 4 (final review M-3): one part of the answer that throws is left out, never the whole answer
      try { st = S.mask ? S.mask.stats() : null; } catch (e) { st = null; }
      return {
        ok: !!S.mask && !S.error, error: S.error || (S.mask ? '' : S.making ? 'loading' : ''), drawn: S.drawnOnce, faceHz: S.faceHz, sound: S.src, faceMoves: fmLive ? fmLive.stats() : null, crowd: CP.n, prewarm: PW3 ? PW3.status() : null, giftCapped: GC.capped, styleStats: guard(() => (S.mask && typeof S.mask.styleStats === 'function' ? S.mask.styleStats() : null)), framesIn: S.frames, facesOk: S.faces,
        ...(S.drawErrs || S.frameErrs ? { drawErr: S.drawErr || '', drawErrs: S.drawErrs || 0, remakes: S.remakes || 0, frameErrs: S.frameErrs || 0, ...((S.remakeRun || 0) >= 3 ? { ok: false, error: 'the Mask keeps failing to draw: ' + String(S.drawErr).slice(0, 120) } : null) } : null),      // V9 FREEZE (fix round 2): throws inside a frame, counted; three remakes that did not help = the Mask cannot draw
        mode: st ? st.mode : '', bg: st ? st.background : '', rest: st ? st.neutral : 'none', drawMs: st ? Math.round(st.drawMs * 100) / 100 : 0, coreMs: st ? Math.round(st.coreMs * 100) / 100 : 0,
        w: canvas.width, h: canvas.height, lagMs: q(S.lat, 0.5), events: S.events,
        viz: vizNames(), bgs: bgNames(),
        // V7: what shows right now (shuffle may have changed it), and the shuffle's own state
        theme: TH ? TH.status() : null,                    // V9 COLOURS: the theme that is on, the strobe and how many flashes it made
        hype: S.mask && typeof S.mask.hypeStyle === 'function' ? S.mask.hypeStyle() : 'classic',      // V9 HYPE: the look that is really drawing (classic when the asked one could not start)
        vizNow: st ? st.visualizer : '', colour: st ? st.colour || '' : '', place: st && st.place ? [st.place.zoom, st.place.x, st.place.y] : null,
        ...(SP ? { show: SP.status() } : null),
        // V9 GIFT MISSILES: the switch and the volume as this page has them (the window sends them again when they differ), and what it is doing
        missiles: { on: MS.on, vol: Math.round(MS.vol * 100) / 100, sounds: MS.sounds, ready: !!(MS.scene && MS.scene.ready()), failed: MS.kill ? 'off on this page (?missiles=0)' : MS.failed, flying: MS.logic ? MS.logic.live().length : 0, gifts: MS.gifts, ms: Math.round(MS.ms * 100) / 100 },
        ...guard(() => ({      // V9 FIX, Dec 4 (final review M-3): the melt's state
        ...(S.mask && typeof S.mask.meltState === 'function' ? { melt: S.mask.meltState() } : null),      // V9 MELT: is one on, the seconds left, can this look melt (the deck lights or greys its pad)
        })),
        ...(SG && SG.status && SG.status() ? { sign: SG.status() } : null),      // V9 show sign + live overlay: what the layer is doing (not there while both are off)
        ...guard(() => ({      // V9 FIX, Dec 4 (final review M-3): the roll call's state
        ...(RC.layer && RC.layer.status() ? { rollcall: RC.layer.status() } : null),      // V9 roll call: the board is up (the deck greys its button)
        })),
        ...(SH.sh ? { shuffle: SH.amount, look: { ...look }, changes: SH.changes, bpm: SH.sh.beat && SH.sh.beat.locked ? Math.round(SH.sh.beat.bpm) : 0 } : null),
        // V8: what the puppet show is doing (cooldowns, the fight, the vote, why a button is grey), for the VTuber window
        ...(GX.gx && GX.of === S.mask ? { galaxy: GX.gx.state() } : null),      // V9 GALAXY: its form, where it is, whether he holds it
        ...(CAM.c ? { cam: { on: CAM.on, ...(st && st.camera ? { k: Math.round(st.camera.k * 100) / 100, ms: Math.round(st.camera.ms * 100) / 100, align: st.camera.align } : null) } } : null),      // V9 camera mode
        ...(V8.show && V8.status ? { v8: { ...V8.status, counts: undefined, ms: Math.round(((V8.costMs || 0) + (V8.hudMs || 0)) * 100) / 100, pics: [V8.picsOk || 0, V8.picsBad || 0] } } : null),
      };
    },
    fps: () => S.fps,
    /** V9 GIFT MISSILES: the boss fight's taps defend against the gift missiles ('swat' | 'blast' | 'laser' | 'eat'); how many it took */
    missileDefend: (kind) => (S.mask && active() ? mslDefend(String(kind || '')) : 0),
    /** V9 show sign: what the 2D layer is about to draw (the vote, the fight, the eat, the rank banner), so the sign can step aside; null without the puppet show's stage */
    hud: () => { try { return S.mask && V8.on ? S.mask.hud() : null; } catch (e) { return null; } },
    /** V9 GIFT MISSILES, for the proof tools only (tools/v9-missiles-check.mjs): its state, and making / stepping it by hand */
    mslDebug: { MS, make: (o) => mslMake(o), frame: (now) => mslFrame(now), hide: () => mslHide() },
    /** for the proof tools only */
    debug: { S, q, SH, look, V8, CAM, BMS, startLog() { S.log = { faces: [], draws: [], shuffles: [] }; }, takeLog() { const l = S.log; S.log = null; return l; }, get mask() { return S.mask; }, get canvas() { return canvas; } },
  };
  // the Mask answers the app by itself once a second (it does not wait for the heroes' big 3D files)
  setInterval(() => {
    const a = S.a;
    if (!a || !a.mask || Boot.MANUAL) return;
    Boot.send({ t: 'avatar-ack', ready: true, on: a.on, character: a.character, mask: window.VTMaskPage.status(), fps: S.fps, w: canvas.width, h: canvas.height, at: Date.now() });
  }, 1000);
  S.a = Boot.shown || Boot.initial;
  apply();
  if (active()) loop();
})();
