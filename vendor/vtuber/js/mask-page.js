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
  let ownSoundUntil = 0, heroSound = null;
  function ownSound(now) {
    let v = 0;
    try {
      // A scheduled sound can outlast the picture by a fraction of a second.
      v = S.mask?.soundLevel?.() ?? (active() && S.mask ? Number(S.mask.stats().sfxLevel) || 0 : 0);
    } catch (e) { v = 0; }
    if (MS.scene) { try { v = Math.max(v, Number(MS.scene.level()) || 0); } catch (e) { /* no missile sound then */ } }      // V9 GIFT MISSILES: its launches and booms are this page's own sounds too
    // This page handles each meter packet before the hero renderer. Mask
    // and hero music must therefore agree about scheduled, audible effects
    // even if the host switches character in the middle of a cue.
    if (v > 0.01 || heroSound?.() || window.RVStage?.impactPlaying?.() ||
        window.VTBoardSfx?.player?.voices?.() > 0) ownSoundUntil = now + 280;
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
  // The always-on greeting is separate from timed attendance. Only counters
  // go to the host. Names stay inside the short-lived overlay model.
  function newGreetingStats(){
    return { comments:0, seen:0, disabled:0, errors:0, recovered:0, input:null };
  }
  let greetings=newGreetingStats();
  function welcomeViewer(e,recovered=false) {
    greetings.seen++;
    if (recovered) greetings.recovered++;
    if (RC.off || !S.a?.on) { greetings.disabled++; return; }
    // Direct comments have separate fields. A recovered HERE uses @ only for a handle.
    const raw=String(e.name||'').normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g,'').trim();
    const nick=raw.replace(/^@+/,'').trim();
    const name=nick&&nick!=='Someone'?nick:e.handle;
    const display=!!name&&name!==e.handle&&!(recovered&&raw.startsWith('@'));
    if (!name) { greetings.errors++; return; }
    try {
      const b=RC.get();
      if (!b) { greetings.errors++; return; }
      b.event({type:'here',name,display,uid:e.uid,handle:e.uid?'':e.handle},{cam:CAM.on,off:RC.off});
    } catch { greetings.errors++; }
  }
  function greetingStatus() {
    const {comments,seen,recovered,disabled,errors,input}=greetings;
    return {comments,seen,recovered,disabled,errors,off:RC.off,linkVisible:!!window.VTRollcall?.linkVisible?.(),
      ...(input||{}),...RC.layer?.welcomeStatus?.()};
  }
  function receiveAudience(e){
    try{window.RVSongHype?.audience?.(e)}catch{ /* the crowd is independent */ }
    if(e.reset){
      window.RVReviewMoments?.disconnect?.();
      greetings=newGreetingStats();
      window.VTRollcall?.linking?.(false);
      stopProgram();
      window.RVHostExtras?.reset?.();
      RC.layer?.resetWelcomes?.();
    }else{
      if(e.overGift&&S.a?.on)window.RVHostExtras?.gift?.(e.overGift);
      greetings.input={fromLink:e.comments,hereFromLink:e.seen,beyond:e.beyond,lookup:e.lookup};
      for (const item of e.welcomes||[]) welcomeViewer(item,true);
    }
    window.RVMochiLive?.receive?.(e);
  }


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
    if (window.RVPrivateSongArt) {
      // The fitting's ordinary picture proxy stays disabled. Use a cached,
      // verified public cover for the current site selection only.
      window.RVPrivateSongArt(id).then(data => {
        if (V8.covers.get(id) !== C) return;
        if (typeof data === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(data)) im.src = data;
        else if (location.host === '127.0.0.1:8797') im.src = '/api/pic?u=' + encodeURIComponent(url);
        else im.onerror();
      }).catch(() => im.onerror());
    } else im.src = '/api/pic?u=' + encodeURIComponent(url);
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
  const BMS = { p: null, until: 0, why:'no-fight', live: false, liveAt: 0, doc: true, obsVis: true, obsAct: true };
  const pageShown = () => BMS.doc && BMS.obsVis && BMS.obsAct;
  // Dec 24 evening (Ryan's item 103): the theme plays in every fight on every look. A 3D host's fight is js/host28/host-boss.js.
  /** the desk's last word: a song on air now (true / false), or null when it says nothing. A song that was live when the desk
   *  went quiet may still be playing: for as long as a song lasts, that is not "no song". */
  function deskSong(){
    const w=V8.lastShow,now=Date.now();
    if(w?.s&&now-w.rx<15000){BMS.live=!!w.s.onAir;BMS.liveAt=now;return BMS.live;}
    if(BMS.live&&now-BMS.liveAt>300000)BMS.live=false;
    return null;
  }
  function hostStatus(desk){
    const st=window.RVHostBoss?.status?.(),at=window.RVHostBoss?._state?.stepAt;
    if(!st?.fight||!(performance.now()-at<2000))return null;
    const heard=desk===null&&program.playing&&programLive(performance.now());
    return {fight:st.fight,song:desk===true||heard,songSrc:desk===null?(heard?'ear':'none'):'link'};
  }
  function bossMusicTick(retry=false) {
    if (!BM) return;
    try {
      const desk=deskSong(),host=S.a?.on&&!active(),paused=desk===true&&reviewPaused(),lost=BMS.live;
      const w = host ? BM.wants({ on: S.a.hostV8?.bossMusic, visible: pageShown(), status: hostStatus(desk), paused, lost, music: !!(SP && SP.musicOwns && SP.musicOwns()) }) :
        BM.wants({ on: S.a && S.a.v8 ? S.a.v8.bossMusic : undefined, mask: active(), visible: pageShown(), status: V8.status, paused, lost, music: !!(SP && SP.musicOwns && SP.musicOwns()) });      // (music: his countdown song plays from this page: it gives way)
      BMS.why=w.why;
      if (!BMS.p) { if (!w.want) return; BMS.p = BM.create(); }      // (nothing loads, no sound card is opened, until a fight wants it)
      BMS.p.set(w.want, w.why);
      if(retry===true && w.want) BMS.p.retry?.();
      if (BMS.p.audible()) BMS.until = performance.now() + 500;
    } catch (e) { /* silent: never an error out of the music */ }
  }
  function musicState(){
    const p=BMS.p?.status?.();
    return {state:p?.blocked?'blocked':p?.state || 'off',why:BMS.why,audible:!!BMS.p?.audible?.()};
  }
  window.RVBossTheme = { state: musicState };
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
  const PHONEBG = { el: null, t: 0, ask: 0, on: false, ready: false, loading: false, last: 0, live: false, input: '', ticket: 0 };
  const privatePhonePicture = ['127.0.0.1:18791','127.0.0.1:8797'].includes(location.host)&&location.pathname==='/avatar.html';
  const phoneCandidate = () => PHONEBG.on && (PHONEBG.input === 'phone' || PHONEBG.input === 'legacy');
  const phoneWanted = () => phoneCandidate() && PHONEBG.ready;
  // This lives below the host's existing sign. Never expose a new camera or
  // change the show sign preference. Avatar mode retains its native idle pose.
  function faceStandby(p, live) {
    if (location.host !== '127.0.0.1:8797' || !privatePhonePicture) return;
    // Tracking landmarks and camera pixels can stop independently. Once
    // the phone owns the picture there is no OBS camera to reveal below it.
    const phoneBase = p.input === 'phone' || (p.input === 'legacy' && p.hadPhone) || p.direct === true;
    const missing = p.on && !live && (phoneBase || window.RVRealCamera?.status?.()?.source !== 'obs');
    if (window.RVStageHold?.camera?.(missing)) return;      // the audience keeps the last camera picture, then the gear and atom
    const t = performance.now();
    if (!missing) {
      p.missingSince = null;
      if (p.standby) p.standby.hidden = true;
      return;
    }
    if (p.missingSince == null) p.missingSince=t;
    if (!phoneBase && t - p.missingSince < 450) return;
    if (!p.standby) {
      const el = document.createElement('div');
      el.id='rvCameraStandby';
      el.setAttribute('aria-hidden','true');
      document.body.appendChild(el);
      p.standby=el;
    }
    if (p.standby.hidden || !p.waiting) p.room?.(p);
    p.standby.hidden=false;
  }
  // The check above runs on a timer, and before this view is on it says "nothing missing". On a busy computer the cover could
  // open in between, on an empty page. So until the cover is open, every drawn frame says itself whether a picture is really
  // on show: the phone's or this PC's camera, visible, or OBS's own camera below this see-through page.
  function coverCheck() {
    const hold = window.RVStageHold, p = PHONEBG;
    if (location.host !== '127.0.0.1:8797' || !privatePhonePicture || !hold?.camera || hold.status?.().mode === 'clear') return;
    // A picture that is there now is shown now, not at the next look of the timer.
    if (!p.live && !p.direct && p.el && phoneWanted() && window.__phoneCam?.picture?.()?.live) { p.live = p.hadPhone = true; p.el.style.opacity = '1'; }
    const shown = p.live && window.__phoneBg?.()?.live === true;
    const own = p.input === 'phone' || (p.input === 'legacy' && p.hadPhone) || p.direct === true;
    hold.camera(!shown && (own || window.RVRealCamera?.status?.()?.source !== 'obs'));
  }
  // The waiting screen glows with the last picture, blurred until nothing in it can be read, instead of going dark.
  function lastRoom(p) {
    try {
      const last = window.RVCameraView?.last?.(); if (!last) return;
      if (!p.waiting) { p.waiting = document.createElement('canvas'); p.waiting.width = last.width; p.waiting.height = last.height; p.waiting.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:.72;z-index:-1'; p.standby.appendChild(p.waiting); p.standby.style.isolation = 'isolate'; }
      p.waiting.getContext('2d').drawImage(last, 0, 0);
    } catch (e) { /* the plain waiting screen */ }
  }
  function phonePictureLost() {
    const p=PHONEBG;
    faceStandby(p,false);
    if (p.el) p.el.style.opacity='0';
    p.live=false; p.last=0;
  }
  function phoneBgTick() {
    const P = PHONEBG, picture = phoneWanted() && window.__phoneCam?.picture?.();
    P.last = picture?.drawn || 0;
    const live = !!picture?.live;
    if (P.direct) { deskCamTick(); return; }
    if(live||!phoneWanted()){P.stalledAt=null;if(live)P.retried=false;}
    else if(P.stalledAt==null)P.stalledAt=performance.now();
    if (live) P.hadPhone=true;
    faceStandby(P,live);
    if (live !== P.live) { P.live = live; if (P.el) P.el.style.opacity = live ? '1' : '0'; }
  }
  // A camera plugged into this PC (js/v9/camera-source.js) draws on the same canvas as the phone would, so the lens, the
  // vanish spell, the desk's monitor and the waiting screen need no second path. The phone wins while it is the input.
  let deskCam = null;
  PHONEBG.room = lastRoom;
  const cameraPlugged = () => !!(deskCam && PHONEBG.on && PHONEBG.input !== 'phone' && window.RVCameraSource);
  function deskCamTick() {
    const P = PHONEBG, picture = window.RVCameraSource.picture(), live = picture.live;
    window.RVCameraSource.tick(); P.last = picture.drawn; P.stalledAt = null; P.hadPhone = false;
    if (live !== P.live) { P.live = live; P.el.style.opacity = live ? '1' : '0'; }
    faceStandby(P, live);
  }
  function deskCamera(o) {
    const src = window.RVCameraSource; if (!src) return;
    deskCam = o || null; PHONEBG.direct = cameraPlugged();
    if (!PHONEBG.direct) { if (src.on()) { src.want(null); phonePictureLost(); faceStandby(PHONEBG, !PHONEBG.on); } return; }
    if (!src.on()) {
      if (PHONEBG.ready) { PHONEBG.ready = false; phoneDecoder(false); }
      const canvas = phoneCanvas();
      window.__phoneCamHost = { canvas, active: cameraPlugged, beforeClear: phonePictureLost };
      src.attach({ canvas, lost: phonePictureLost });
    }
    src.want(deskCam);
  }
  function phoneCanvas() {
    const P = PHONEBG;
    if (!P.el) { const c = document.createElement('canvas'); c.id = 'phonebg'; c.width = 1080; c.height = 1920; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;opacity:0'; document.body.insertBefore(c, document.body.firstChild); P.el = c; }
    return P.el;
  }
  // (the page's own copy of phone-cam.js draws on a canvas here: avatar.html's policy allows no frame of this server). It is
  // started only while the VTuber app's relay says the phone video is ready (/api/vt/phone, same origin); no app = never.
  function phoneDecoder(go) {
    const P = PHONEBG;
    if (go) {
      phoneCanvas();
      if (window.__phoneCam && window.__phoneCam.start) window.__phoneCam.start();
      else if (!P.loading) {
        P.loading = true; window.__phoneCamHost = { canvas:P.el, active:phoneWanted, beforeClear:phonePictureLost };
        const s = document.createElement('script'); s.src = 'js/phone-cam.js';
        s.onload = () => { P.loading = false; if (!phoneWanted()) window.__phoneCam?.stop?.(); };
        s.onerror = () => { P.loading = false; P.ready = false; s.remove(); };
        document.body.appendChild(s);
      }
    } else {
      phonePictureLost();

      window.__phoneCam?.stop?.();
    }
  }
  function phoneCancel(){
    const p=PHONEBG;
    ++p.ticket;
    if(p.query){clearTimeout(p.query.timer); p.query.abort?.abort(); p.query=null;}
  }
  function phoneAsk() {
    const P = PHONEBG; if (!phoneCandidate() || P.direct || !window.fetch || P.query) return;
    // Polling faster than a busy renderer can resolve fetch used to throw
    // away every reply. One outstanding query, cancelled on source changes.
    const ticket = ++P.ticket;
    const q=P.query={abort:typeof AbortController==='function'?new AbortController():null};
    q.timer=setTimeout(()=>{if(P.query===q)phoneCancel();},2400);
    window.fetch(privatePhonePicture?'/api/vt/phone?portrait=1':'/api/vt/phone', { cache: 'no-store',signal:q.abort?.signal }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!P.on || ticket !== P.ticket) return;
      const r = j?.relay;
      const ready = !!(r?.videoReady && r.hello && r.fresh);
      if (ready !== P.ready) { P.ready = ready; phoneDecoder(ready); }
      // A relay can be healthy while its video decoder has stalled.
      // Reopen once per outage to receive config and a fresh keyframe.
      else if(privatePhonePicture && ready && !P.loading && !P.live && !P.retried &&
        window.__phoneCam?.start && window.__phoneCam.stop && !window.__phoneCam.picture?.()?.live &&
        P.stalledAt!=null && performance.now()-P.stalledAt>2500){
        P.retried=true;
        window.__phoneCam.stop();window.__phoneCam.start();
      }
    }).catch(() => { /* the next ask */ })
      .finally(()=>{if(P.query===q){clearTimeout(q.timer);P.query=null;}});
  }
  // Source byte 21 is present even when the user turns away. A webcam
  // immediately drops phone video. With older untagged packets we require
  // fresh phone tracking AND fresh video and never allow a pixel warp.
  function phoneInput(source) {
    const P = PHONEBG;
    if (!P.on || P.input === source) return;
    P.input = source; P.hadPhone = false; if (deskCam) deskCamera(deskCam); phoneCancel(); P.stalledAt=null; P.retried=false; P.ready = false;
    phoneDecoder(false);
    if (phoneCandidate() && !P.direct) phoneAsk();
  }
  function phoneBg(on) {
    try {
      const P = PHONEBG;
      if (on && !P.on && document.body && document.createElement) { P.on = true; P.ready = false; P.input = ''; P.hadPhone = false; P.ask = setInterval(phoneAsk, privatePhonePicture?680:2000); P.t = setInterval(phoneBgTick, privatePhonePicture?90:200); }
      else if (!on && P.on) { P.on = false; faceStandby(P,false); phoneCancel(); P.stalledAt=null; P.retried=false; clearInterval(P.ask); clearInterval(P.t); P.input = ''; P.ready = false; phoneDecoder(false); }
    } catch (e) { /* no phone picture: the page stays see-through */ }
  }
  window.__phoneBg = () => {
    if (cameraPlugged()) { const c = window.RVCameraSource.picture(); return { on: PHONEBG.on, live: c.live && PHONEBG.live, drawn: c.drawn, aspect: c.aspect, direct: true }; }
    const p = PHONEBG.live && window.__phoneCam?.picture?.();
    return { on: PHONEBG.on, live: !!p?.live, drawn: PHONEBG.last, aspect:p?.aspect || 0 };
  };
  function camApply(a, m) {
    const want = !!(a.on && a.mask && a.camMode === true);
    window.RVCameraView?.configure(a.camFrame || (a.deskCam ? null : { follow: false }), a.groupCam === true);      // a phone picture stays as it is until he asks for something else
    phoneBg(want);      // (DEC 12 OWNER: the phone's own picture under camera mode / Face Cam)
    deskCamera(want ? a.deskCam : null);
    m.nobody?.(want && a.groupCam === true ? window.RVGroupStage?.place : null);      // GROUP CAMERA: nothing waits for a face (js/v9/group-stage.js)
    // GROUP CAMERA: no face arrives to say which camera it is
    if (want && a.groupCam) phoneInput(a.deskCam ? 'webcam' : 'phone');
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
      if (window.VTGalaxyCam) { try { CAM.gc = window.VTGalaxyCam.create({ host: () => (GX.gx && GX.of === S.mask ? GX.gx : null), hands: cameraParticles }); CAM.gc.attach(c); } catch (e) { CAM.gc = null; } }
    }
    const camRefresh=()=>{if(S.a&&S.mask){camHandsApply(S.a,S.mask);faceCamApply(S.a);}};
    window.RVRealCamera?.configure(a,CAM.c,camRefresh);
    camRefresh();
    const c = CAM.c, ak = JSON.stringify(a.camAlign || null);
    if (CAM.ak !== ak) { CAM.ak = ak; c.align(a.camAlign || null); }
    // (camera mode already on when the page comes up: the Mask is never shown first, so there is nothing to fade from)
    // (V9 INTEGRATION, the pair v9-cam x v9-sign, review I2: camera mode switching holds what the Mask's 2D layer shows right now (a vote, the fight, an eat), so the sign does not stay aside for it; off counts them all again)
    if (want && !CAM.on && SP && SP.rest) { try { SP.rest(canvas); } catch (e) { /* no show layer */ } }      // V9 FREEZE (fix round 2): camera mode comes on: a change of background still waiting is simply made, a burn still up is put away (never a still Mask over his camera)
    if (want !== CAM.on) { CAM.on = want; c.set(want, m.clock() - (want && !S.drawnOnce ? 5 : 0)); if (want && SP && SP.musicStop) SP.musicStop(); if (window.VTSignLayer && window.VTSignLayer.clearTriggers) window.VTSignLayer.clearTriggers(want); }      // (V9 INTEGRATION, the pair v9-cam x countdown music: camera mode on mid-countdown, the Mask and its card fade, so its song fades too, 0.5 s, as when the Mask is switched off)
    const sh = a.camShow || 0;
    if (sh !== CAM.show) { CAM.show = sh; if (want && sh) c.showAlign(m.clock(), 8); } // private preview only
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
    if (c && namesEl.firstChild) { CAM.lane = true; if(!window.RVStage)namesEl.style.top = (c.fy * 100).toFixed(2) + '%'; namesEl.style.transform = window.RVStage?'':'translateX(' + ((c.fx - 0.5) * 100).toFixed(2) + '%)'; namesEl.firstChild.style.opacity = String(c.a); }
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
  function lookHandLayer(style) {
    return window.VTHostMasks?.LOOKS?.[style]||window.VTMaskScarecrow?.LOOKS?.[style]||window.VTMaskCables?.LOOKS?.[style]||null;
  }
  function handFxApply(a, m) {
    if (typeof m.handsFx !== 'function') return;
    window.rv27Trace?.scene(!a.handFx ? 'off' : a.handFxKind==='particle' ? 'particle' : a.handPowers?.mode==='fire' && !a.handPowers.performance ? 'custom' : a.handPowers?.mode || 'off', a.maskBg);
    handPowersApply(a);
    // The three signature hand effects give way to an explicit Particle
    // or Powers selection. Off restores the mask's own effect. Cable and
    // scarecrow looks keep their existing Particle behavior.
    const HL = lookHandLayer(a.maskStyle);
    const override = !!(HL && a.handFx === true && (a.handFxKind === 'particle'
      ? window.VTHostMasks?.LOOKS?.[a.maskStyle]?.effect : window.VTHandPowersFx));
    if (S.cableLook && !override) { if (HF.over && HL && HL.effect) { try { m.handsFx(true, { effect: HL.effect }); } catch (e) { /* no hands layer */ } } HF.over = false; HF.on = false; HF.of = m; return; }
    if (override) HF.over = true;
    const want = a.handFx === true, kind = a.handFxKind === 'particle' || !window.VTHandPowersFx ? 'particle-play' : 'hand-powers';
    if (HF.of === m && HF.on === want && (!want || HF.kind === kind)) return;
    if (want || HF.of === m) { try { m.handsFx(want, want ? { effect: kind } : undefined); } catch (e) { /* no hands layer on this page */ } }
    HF.on = want; HF.of = m; HF.kind = kind;
  }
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
  const FM = () => (fmLive || (fmLive = window.VTFaceMovesLive ? window.VTFaceMovesLive.attach({ canvas, mask: () => S.mask, restore: () => S.mask?.setNeutral(S.neutral||null), mirror: () => !!(S.a && S.a.mirror) }) : null));
  function handPowersApply(a) {
    const HC = window.VTHandsCard; if (!HC || !window.VTHandPowersFx) return;
    if (!a.handPowers && HF.mapKey) { HF.mapKey = ''; HC.apply({type:HC.LINE,map:{mode:'off'}}); }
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
    const options=window.RVRealCamera;
    const raw=options ? options.options(a.camHands) : a.camHands;
    const v=raw&&typeof raw==='object'?raw:null, anyOn=!!v && ['album','viz','hole','trails','fire'].some(key=>v[key]===true);
    if (!CAM.ha) {
      if (!anyOn || !CAM.c || !window.VTHandARCam) return;
      try {
        // Use the same public cover as the show. Reuse an exact cache hit
        // or ask the existing local image endpoint, never the storage host.
        let lastSong=null, card=null;
        const song=()=>{
          const ls=V8.lastShow;
          const s=ls?.s?.onAir===true && Date.now()-ls.rx<15000 ? ls.s.song : null;
          if (s!==lastSong) {
            lastSong=s;
            const cover=s?.cover && W.picUrl(s.cover,W.COVER_HOSTS);
            card=s?{...s, cover:cover?'/api/pic?u='+encodeURIComponent(cover):null}:null;
          }
          return card;
        };
        CAM.ha = window.VTHandARCam.create({
          audio: () => (S.mask && typeof S.mask.audioNow === 'function' ? S.mask.audioNow() : null),
          song, cover: () => {
            const c=card?.cover && V8.covers.get(card.id);
            return c?.state==='ok' && c.url===lastSong.cover ? c.img : null;
          },
          quiet: () => !!(V8.show && V8.show.boss && V8.show.boss.phase === 'fight'), share: true,
        });
        if (CAM.ha) CAM.ha.attach(CAM.c);
      } catch (e) { CAM.ha = null; }
    }
    if (CAM.ha) CAM.ha.set(v || {});
  }
  function camDrop() { deskCamera(null); phoneBg(false); window.RVRealCamera?.configure(null,null,null); if (CAM.fc) { try { CAM.fc.detach(); } catch (e) { /* gone */ } } CAM.fc = null; if (CAM.ha) { try { CAM.ha.detach(); } catch (e) { /* gone */ } } CAM.ha = null; if (CAM.bc) { try { CAM.bc.detach(); } catch (e) { /* gone */ } } if (CAM.gc) { try { CAM.gc.detach(); } catch (e) { /* gone */ } } CAM.c = null; CAM.bc = CAM.bh = CAM.g = CAM.hr = CAM.gc = null; CAM.on = false; CAM.op = ''; if (camEl) camEl.style.display = 'none'; if (hudEl) hudEl.style.opacity = ''; }
  // DEC 11 FACE CAM (js/v9/face-cam*.js, docs/FACECAM-HOOK.patch): `faceCam: { on, glow, map, preset?, hands?, test? }` in the avatar
  // message (kept by js/logic.js): his face gestures fire effects on his real face, on camera mode's layer, and his hands get the
  // hand powers (their see-through host, when this page loads them) or Camera Hands' fire + trails. No field = nothing of it is made.
  function faceCamApply(a) {
    const wanted=!!(a.on&&a.camMode&&a.handFx&&['fire','flow','space'].includes(a.handPowers?.mode));
    const staged=!!window.RVStageHands && window.RVStageHands.modeFor?.(a)!=='off' && a.handFxKind!=='particle';
    const manual=a.on&&a.mask&&a.camMode&&a.faceCam?.on===true?a.faceCam:null;
    const include=wanted&&!window.RVRealCamera?.exclusive?.();
    const v=manual?{...manual,hands:include?(staged?'powers':manual.hands):'off'}:include?{on:true,hands:'powers',pulse:false,powersOnly:true}:null;
    if (!CAM.fc) {
      if (!v || !CAM.c || !window.VTFaceCamCam) return;
      try { CAM.fc = window.VTFaceCamCam.create({ audio: () => (S.mask && typeof S.mask.audioNow === 'function' ? S.mask.audioNow() : null) }); if (CAM.fc) CAM.fc.attach(CAM.c); } catch (e) { CAM.fc = null; }
    }
    if (CAM.fc) { try { CAM.fc.set(v || { on: false }); } catch (e) { /* the next message */ } }
  }
  /** camera mode, a fight: the hand model's result -> the gesture reader (branch v9-hands) -> the fight's adapter -> the director */
  // Galaxy's older hand pass used any enabled Mask hand engine, even after
  // leaving that Mask. Give Particle Play its own short-lived camera sample
  // and only while this explicit tool is selected. No held or predicted hand.
  let particlePose=null;
  const particlesOn=()=>!!(CAM.on && S.a?.on && S.a.handFx && S.a.handFxKind==='particle' &&
    !window.RVStageHands?.exclusive?.() && !window.RVStageHands?.owns?.() &&
    window.RVRealCamera?.tracking?.()!==false);
  function cameraParticles(){
    if(!particlesOn() || !particlePose || !S.mask){particlePose=null;return null;}
    const age=S.mask.clock()-particlePose.at;
    if(age<0||age>.20){particlePose=null;return null;}
    return {on:true,effect:'particle-play',picture:particlePose.picture,gain:Math.min(1,(.20-age)/.11)};
  }
  function movingParticles(list,aspect,t){
    if(!particlesOn()||!Array.isArray(list)||!list.length){particlePose=null;return;}
    const dt=t-(particlePose?.at??-1),picture=[];
    for(const [i,h] of list.slice(0,2).entries()){
      if(!h?.lm||h.lm.length<63||h.score<.53)continue;
      const pts=[];
      for(let j=0;j<63;j+=3)pts.push(h.lm[j]*aspect,h.lm[j+1]);
      const x=(pts[0]+pts[10]+pts[18]+pts[34])*.25,y=(pts[1]+pts[11]+pts[19]+pts[35])*.25;
      const size=Math.hypot(pts[18]-pts[0],pts[19]-pts[1]);
      if(!(x>=0&&x<=aspect&&y>=0&&y<=1&&size>.018&&size<.53))continue;
      const id=h.handed||i,prev=particlePose?.picture.find(p=>p.id===id);
      const hand={id,x,y,size,pts,k:0,side:h.handed==='Left'?'left':'right'};
      if(prev&&dt>.003&&dt<.155&&Math.abs(aspect-particlePose.aspect)<.015){
        const dx=x-prev.x,dy=y-prev.y,d=Math.hypot(dx,dy);
        if(d<.17&&d<.024+dt*2.9){
          const speed=d/dt,goal=Math.min(1,Math.max(0,(speed-.095)/.43));
          hand.k=prev.k+(goal-prev.k)*(1-Math.exp(-dt/(goal>prev.k ? .056 : .09)));
          hand.vx=dx/dt;hand.vy=dy/dt;
        }
      }
      picture.push(hand);
    }
    particlePose={at:t,aspect,picture};
  }
  function camHands(list, aspect, t, measured, flowPose) {
    if(CAM.on&&S.a?.handFxKind==='particle')movingParticles(measured,aspect,t);
    else particlePose=null;
    // Both camera readers provide their own hand-loss fade. Show Pack's
    // retained display pose must not finish a pinch or trigger a Fire action.
    if (CAM.on && CAM.ha) { try { CAM.ha.hands(measured, aspect, t); } catch (e) { /* the next one */ } }
    if (CAM.on && CAM.fc) { try {
      const owned=window.RVStageHands?.exclusive?.();
      CAM.fc.hands(owned?[]:measured,aspect,t,owned?null:flowPose);
    } catch (e) { /* the next one */ } }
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
  // The page dispatches each event to both renderers. Share the existing
  // scene and remember only events it has actually taken, never play twice.
  const giftTaken=new WeakSet();
  function giftLayers(){
    const layers=[];
    for(const c of [window.RVHostExtras?.canvas,window.RVWristSilk?.canvas,window.RVHeroFire?.canvas,mslEl,mslTagsEl,window.RVStage?.canvas]){
      if(c?.style?.display==='block' && c.width && c.height)layers.push({canvas:c,mirror:false});
    }
    return layers;
  }
  function feedViewerMouth(f) {
    if(!window.RVMochiLive?.active?.())return;
    let mouth=null;
    if(f?.lm && f.bs){
      const open=Number(f.bs[W.BS_NAMES.indexOf('jawOpen')])||0;
      if(CAM.on){
        const a=window.RVRealCamera?.anchor();
        if(a?.mouth&&a.W&&a.H&&a.to){
          // Use this capture's lips with the calibrated picture transform.
          // The previous projected mouth can lag a fast turn by one draw.
          const lips=a.to((f.lm[39]+f.lm[42])*.5,(f.lm[40]+f.lm[43])*.5);
          const [x,y]=window.RVStageHands.screen(lips[0]/a.W,lips[1]/a.H);
          const sample=Number.isFinite(f.at)&&f.at>0?f.at:performance.now();
          mouth={x,y,open,sample,unit:a.unit/a.H*innerHeight/Math.min(innerWidth/360,innerHeight/640)};
        }
      }else{
        // Raw landmarks can only pair with a raw head, even during a
        // handover from the displayed compact pose.
        const h=active()?S.mask?.headState?.({mirror:!!S.a.mirror}):null;
        if(h?.ok&&h.scale>0&&maskVisibleNow()){
          const w=canvas.clientWidth||innerWidth,b=canvas.clientHeight||innerHeight;
          const unit=h.scale/Math.min(w/360,b/640);
          const lips=S.mask.mouthPoint?.(!!S.a.mirror);
          if(lips){
            const [x,y]=window.RVStageHands.screen(lips[0],lips[1]);
            mouth={x,y,open,unit};
          }
        }
      }
    }
    window.RVMochiLive.face(f,W.BS_NAMES,mouth);
  }
  // LIVE Link sends the submission being judged, including during pauses. Only real
  // PC / OBS energy can start a dance. The separate boss policy still sees the queue.
  const program={src:'',at:-Infinity,heard:-Infinity,rise:0,playing:false,muted:false};
  const deskAudio=typeof location!=='undefined' && location.host==='127.0.0.1:8797';
  function reviewPaused(){
    if(!deskAudio)return false;
    const latest=V8.lastShow,p=latest?.s?.song?.playback,now=Date.now();
    // Only an explicit player observation for this on-air song can pause
    // music. Missing player metadata must not silence an external set.
    return !!(latest?.s?.onAir && latest.s.song?.id && p?.playing===false &&
      now-latest.rx>=-1500 && now-latest.rx<15000 &&
      Number.isSafeInteger(p.at) && now-p.at>=-1500 && now-p.at<15000);
  }
  const programLive=now=>program.playing&&now>=program.at&&now-program.at<=450&&!reviewPaused();
  let meterActive=false;
  function releaseMeter(){
    if(!deskAudio)return;
    if(meterActive){
      const idle={bass:0,mid:0,high:0,beat:0,kick:0,hit:0,level:0,bright:0};
      meterActive=false;
      S.target=null;S.kick=0;
      Object.assign(S.cur,idle);Object.assign(S.held,idle);
      try{S.mask?.audio?.(idle);}catch{}
      try{window.RVHostWorld?.audio?.(idle);}catch{}
    }
    if(program.src||program.playing)stopProgram();
  }
  // A quantized reveal is optional. Only an actual fresh PC / OBS song can
  // hold it for the next counted beat. Never use speech, the boss or gifts.
  const roomBeat={clock:null,locked:-Infinity,pulse:-Infinity};
  function resetRoomBeat(){
    roomBeat.clock=null;roomBeat.locked=roomBeat.pulse=-Infinity;
  }
  function waitForRoomBeat(){
    const now=performance.now();
    return active()&&!CAM.on&&S.a?.sceneBeat!==false&&programLive(now)&&
      !program.muted&&now-program.heard<450&&now-roomBeat.locked<=250&&
      now-roomBeat.pulse>55&&now-roomBeat.pulse<1100;
  }
  function roomOptions(){
    return {style:S.a?.sceneChange||'prism',
      reduced:covered()||!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,      // (nobody sees it behind the emblem: the short change)
      waitBeat:S.a?.sceneBeat===false?null:waitForRoomBeat};
  }
  function stopProgram(){
    resetRoomBeat();
    window.VTWorld3D?.host?.venueAudio?.(null);
    if(program.playing){
      window.RVHostExtras?.song?.(false);
      window.RVMochiLive?.audio?.({playing:false});
    }
    program.src='';program.at=program.heard=-Infinity;
    program.playing=program.muted=false;program.rise=0;
  }
  function hearProgram(f,now,muted,quiet){
    const p=program,ls=V8.lastShow;
    if(p.src!==S.src||now-p.at>450)stopProgram();
    // Short attacks when there is a review target. In a free set, require a
    // longer stretch of sound so a notification won't wake the whole room.
    const linked=!!(ls?.s?.onAir&&ls.s.song?.id&&Date.now()-ls.rx<15000);
    const dt=p.src?Math.min(100,Math.max(0,now-p.at)):0;
    p.src=S.src;p.at=now;p.muted=muted;
    const threshold=p.playing ? .058 : linked ? .095 : .13;
    const loud=!quiet&&!muted&&Number.isFinite(f.level)&&f.level>=threshold;
    if(loud)p.heard=now;
    if(!p.playing){
      p.rise=Math.max(0,p.rise+dt*(loud?1:-1.65));
      p.playing=loud&&p.rise>=(linked?340:940);
    }else if(now-p.heard>(muted&&linked&&ls.s.song.playback?.playing===true ? 2450:850)){
      // Keep a previously measured tempo through a short local effect.
      // A longer carry needs a current player report for this exact song.
      stopProgram();
      return;
    }
    if(S.a.mask&&!S.a.camMode&&S.a.sceneBeat!==false&&!muted&&Beat?.createClock){
      try{
        const k=(roomBeat.clock??=Beat.createClock()).push(f,now/1000);
        if(k?.locked&&!k.silent){roomBeat.locked=now;if(k.beat)roomBeat.pulse=now;}
        else roomBeat.locked=roomBeat.pulse=-Infinity;
      }catch(e){resetRoomBeat();}
    }else if(roomBeat.clock)resetRoomBeat();
    if(!S.a.mask&&p.playing){
      // Preserve the established tempo through short gift sounds without
      // treating a launch or impact as a new music peak.
      const sample=muted?{...f,beat:0,kick:0,hit:0}:f;
      window.RVMochiLive?.audio?.({...sample,playing:true});
      window.RVHostExtras?.music?.(sample,true);
    } else if (!S.a.mask) window.RVMochiLive?.audio?.({playing:false});
  }
  function viewerAudio(m) {
    // The Mochis hand the music on to the spells. With nobody on stage the
    // spells still have to hear it, so then it goes to them straight.
    const crowd=window.RVMochiLive?.active?.(),magic=window.RVSpellStage?.audio;
    if(!crowd&&!magic)return;
    const playing=programLive(performance.now());
    const a=playing&&m?.audioNow?.()||{};
    const heard={level:a.level||0,bass:a.bass||0,
      beat:program.muted?0:a.beat||0,bpm:Number(a.bpm)||undefined,playing};
    if(crowd)window.RVMochiLive.audio(heard);
    else magic(heard,performance.now()/1000);
  }
  function visibleHead(){
    // GROUP CAMERA: a gift shot goes for the show's own gear, never for one of the people (js/v9/group-stage.js)
    const g=S.a?.mask&&S.a.camMode&&S.a.groupCam&&window.RVGroupStage?.place(innerWidth,innerHeight);
    if(g)return {x:g.x,y:g.y,scale:g.unit*1.7,R:[1,0,0,0,1,0,0,0,1],ok:true};
    if(active()&&!CAM.on){
      const mirror=!!S.a.mirror;
      return (S.mask?.displayedHead?S.mask.displayedHead({mirror}):S.mask?.headState?.({mirror}))||null;
    }
    const a=window.RVStage?.focus?.();
    if(!a)return null;
    const u=Math.min(innerWidth/720,innerHeight/1280);
    return {x:innerWidth*.5+(a.x-360)*u,y:innerHeight*.5+(a.eye-640)*u,
      scale:a.faceW*u/1.15,R:[1,0,0,0,1,0,0,0,1],ok:true};
  }
  let steadier;
  const steadyFace=q=>(steadier||=window.RVSpellAnchor?.steady?.())?steadier(q||null,performance.now()/1000):q;
  function cameraFocus(){
    if((window.RVHandSpells?.owns?.()||window.RVSpellRite?.wants?.())){
      const measured=window.RVRealCamera?.anchor?.();
      window.RVSpellStage?.anchor?.(steadyFace(window.RVSpellAnchor?.camera(measured,camEl)));
    }
    const h=CAM.c?.anchor?.();
    if(!h?.iris?.length||!camEl?.width||!camEl?.height)return;
    const w=camEl.clientWidth||camEl.width,b=camEl.clientHeight||camEl.height,u=Math.min(w/720,b/1280);
    if(!u)return;
    const k=w/camEl.width/u,j=b/camEl.height/u;
    const eye=(h.iris[0][1]+h.iris[1][1])*.5;
    window.RVStage?.target?.(360+(h.x-camEl.width*.5)*k,640+(eye-camEl.height*.5)*j,
      h.rx*k,h.ry*j,640+(h.top-camEl.height*.5)*j);
  }
  const mslErr = (e) => { MS.err = String(e && e.message ? e.message : e).slice(0, 160); };
  const mslReady = () => { try { return !!(MS.on && MS.logic && MS.scene && MS.scene.ready() && S.a?.on && (active()?S.drawnOnce:!!window.RVStage)); } catch (e) { mslErr(e); return false; } };
  // A transient load failure used to leave the gift layer unavailable until
  // an OBS refresh. Keep the original scene, retire only failed instances
  // and retain its pending gift queue across one short cold-start retry.
  const fxLoad={retry:null,used:false,started:0,errors:0,missed:0,drawn:0,token:0,why:''};
  function giftStatus(){
    const g=MS.scene;
    return { on:MS.on,vol:Math.round(MS.vol*100)/100,sounds:MS.sounds,
      ready:!!g?.ready?.(),loading:MS.making,retrying:fxLoad.retry!==null,blocked:MS.kill,
      seconds:MS.making?Math.round((performance.now()-fxLoad.started)/1000):0,
      failed:MS.kill?'disabled':MS.failed, reason:fxLoad.why,
      flying:MS.logic?.live?.()?.length||0,gifts:MS.gifts,rendered:fxLoad.drawn,
      fallback:fxLoad.missed,ms:Math.round(MS.ms*100)/100 };
  }
  function giftLoaded(sc,ticket){
    if(ticket!==fxLoad.token){try{sc.destroy()}catch{}return}
    MS.scene=sc;MS.making=false;MS.failed='';MS.at=0;
    fxLoad.errors=0;fxLoad.why='';
    try{sc.setVolume(MS.vol);sc.setSounds(MS.sounds)}catch(er){mslErr(er)}
    window.rv27Trace?.add('gift-fx','cannon','ready');
  }
  function recoverGift(sc,why,ticket){
    if(ticket!==fxLoad.token)return;
    fxLoad.token++;
    MS.making=false;MS.scene=null;
    try{sc?.clear?.()}catch{}
    try{sc?.destroy?.()}catch{}
    fxLoad.why=why;MS.failed=why;
    window.rv27Trace?.add('gift-fx','cannon',why);
    if(!fxLoad.used && !MS.kill && MS.on && S.a?.on){
      fxLoad.used=true;
      fxLoad.retry=setTimeout(()=>{
        fxLoad.retry=null;
        if(MS.on && S.a?.on && !MS.kill){MS.failed='';mslMake()}
        else {MS.logic=null;MS.failed='';}
      },2300);
    }else{
      // Do not replay stale gifts when the host repairs the layer later.
      MS.logic=null;
    }
  }
  function mslMake(opts) {
    if(MS.scene || MS.making || MS.failed || MS.kill || !MS.on || fxLoad.retry!==null)return;
    const ticket=++fxLoad.token;
    if(!mslEl || !window.VTMissiles || !window.VTMissileScene || !window.BABYLON){
      recoverGift(null,'missing',ticket);return;
    }
    MS.making=true;fxLoad.started=performance.now();
    MS.sounds=(S.a?.mask?S.a.maskSounds:S.a?.sounds)!==false;
    let sc=null;
    try {
      const VS=window.VTShow;
      if (!MS.logic) MS.logic = window.VTMissiles.createMissiles(Object.assign({ maxFlying: 24, maxWaiting: 120, hitRate: 0.8, nameOf: VS && typeof VS.viewerOf === 'function' ? VS.viewerOf : undefined }, opts || {}));
      sc = window.VTMissileScene.create(mslEl, { tags: mslTagsEl, base: 'assets/v9/missiles/', volume: MS.vol, sounds: MS.sounds, pic: (v) => { try { pictureOf(v, v.url); return V8.pics.get(v.id) || null; } catch (e) { return null; } } });
      sc.load().then(ok=>{
        if(ok)giftLoaded(sc,ticket);
        else recoverGift(sc,'load',ticket);
      }).catch(()=>recoverGift(sc,'load',ticket));
    }catch{recoverGift(sc,'load',ticket)}
  }
  function retryGift(){
    if (MS.kill || !MS.on || !S.a?.on || MS.making || MS.scene || fxLoad.retry!==null) return;
    // A manual request gets one attempt. A faulty GPU must not loop.
    fxLoad.used=true;MS.failed='';mslMake();
  }
  // FIRST-GIFT FIX (Dec 18): on a host (cat07, hatter15, Ryo...) the turret scene was only made by the FIRST gift (its engine,
  // the turret + missile GLBs, the studio, the shaders, the sounds): that gift flew 1.5 - 8 s late. It is made ahead now, once
  // the host is on screen, after it settles, on an idle moment. load() itself draws it once on its hidden canvas and plays
  // nothing; the scene is the page's (one for every host), so a switch of host keeps it. The Mask makes its own at its first draw.
  /*gift-prewarm*/function giftPrewarm(o){
    let timer=null,waits=0,asked=0;
    function tick(){
      timer=null;
      const w=o.want();
      if(w==='wait'){if(++waits<240)timer=o.later(tick,500);return;}
      if(w!=='go')return;
      if(waits){waits=0;timer=o.later(tick,o.settle);return;}  // the host only just showed: let it settle first
      o.idle(()=>{if(o.want()==='go'){asked++;o.make();}});
    }
    return {poke(){if(timer===null&&o.want()!=='no'){waits=0;timer=o.later(tick,o.settle);}},get asked(){return asked;}};
  }/*gift-prewarm-end*/
  const GPW=giftPrewarm({settle:1500,make:()=>mslMake(),
    later:(f,ms)=>setTimeout(f,ms),
    idle:f=>window.requestIdleCallback?requestIdleCallback(f,{timeout:3000}):setTimeout(f,0),
    want(){
      if(Boot.MANUAL||MS.logic||MS.scene||MS.making||MS.kill||!MS.on||MS.failed||fxLoad.retry!==null)return 'no';
      const a=S.a;if(!a?.on||a.mask)return 'no';
      if(!window.RVStage)return 'wait';
      const vt=window.__vt;if(vt?.hostShown&&!vt.hostShown(a.character))return 'wait';
      return 'go';
    }});
  if(mslEl?.addEventListener){
    mslEl.addEventListener('webglcontextlost',e=>{
      e.preventDefault();
      if(MS.scene)recoverGift(MS.scene,'graphics',fxLoad.token);
    });
    mslEl.addEventListener('webglcontextrestored',()=>{
      if(fxLoad.why==='graphics' && MS.failed)retryGift();
    });
  }
  /** a gift to the turret when it can take one (true); false = the Mask's own gift effect */
  function mslGift(e) {
    if(!e||e.type!=='gift')return false;
    if(giftTaken.has(e))return true;
    if(window.VTShowAny?.holds?.()){giftTaken.add(e);return true;}      // the countdown has it: a rose must not burst on the host asleep in its ring
    if(!MS.on||MS.kill||(MS.failed&&fxLoad.retry===null)){fxLoad.missed++;return false}
    if(!MS.logic&&window.RVStage)mslMake();
    // During the first load the original scene's queue can already accept
    // events. Nothing is stepped until its assets and the avatar are ready.
    if(!mslReady()&&!(window.RVStage && MS.logic && S.a?.on))return false;
    let n = 0;
    try { n = MS.logic.gift(e); } catch (er) { mslErr(er); return false; }      // (the Mask's own effect then)
    if (!(n > 0)) return false;
    giftTaken.add(e);
    MS.gifts++; MS.units += n;
    window.rv27Trace?.add('gift-fx','cannon','accepted',0,0,n);
    if(!window.RVStage)try { mslCredit(e); } catch (er) { mslErr(er); }      // (its own try: the turret has the gift, a gold line that fails never plays it twice)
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
      const h = visibleHead(), mz = MS.scene.env().muzzle, c = (v) => Math.min(4.6, Math.max(-4.6, v));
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
    if(c.action==='retry-gift-layer'){ retryGift();return true; }
    if (c.action === 'missiles') {
      if (typeof c.on === 'boolean') MS.on = c.on;
      if (c.on === false && MS.logic) { try { MS.logic.clearQueue(); } catch (e) { mslErr(e); } }      // (off mid-show: what waits is dropped at once, not one more goes up; what is in the air flies on and lands; the next gifts are the Mask's own again)
      const v = Number(c.vol); if (c.vol !== undefined && Number.isFinite(v)) { MS.vol = Math.min(1, Math.max(0, v)); if (MS.scene) { try { MS.scene.setVolume(MS.vol); } catch (e) { mslErr(e); } } }
      return true;
    }
    if (c.action === 'missile-defend') { if (S.mask && active()) mslDefend(String(c.kind || '')); return true; }
    return false;
  }
  const mslEat = () => { if(!active()||CAM.on)return false; let ok = false; try { ok = !!S.mask && S.mask.puppet('eat', { text: ' ' }) !== false; } catch (e) { ok = false; } if (ok) MS.eats++; return ok; };      // false (a move still cooling, no puppet stage) = the scene swats it away instead
  const mslHit = (r) => {
    MS.hits++;
    // Only the cannon's explosion callback reaches here. A launch, miss,
    // swat or catch cannot trigger the portrait's recoil.
    if(S.a?.on&&!S.a.mask){window.RVStage?.cannonContact?.(S.a.character,r.tier);return;}
    if(!active()||CAM.on)return;
    try { S.mask.missileHit({ tier: r.tier, n: r.n, face: r.face }); } catch (e) { /* the Mask's flinch is a bonus */ }
  };
  /** once per picture, after the Mask has drawn: his head -> the logic -> the drawing. Nothing in the air = nothing done at all. */
  function mslFrame(now) {
    const L = MS.logic, sc = MS.scene;
    const dt = MS.at ? Math.min(100, Math.max(0, now - MS.at)) : 0; MS.at = now;
    // SHOW FIX 4: the boss fight's mouth missiles are drawn by this layer (the turret missile's lit body, exhaust, smoke and blast)
    // whenever it can draw; when it cannot (Gift missiles off, camera mode, not made) the Mask draws its own, as before
    let mv = null;
    try { if (active() && S.mask && typeof S.mask.volleyExt === 'function') { const ok = !!(L && sc && !MS.freeze && !CAM.on && mslReady()); S.mask.volleyExt(ok); if (ok) mv = S.mask.mouthShots({ mirror: !!(S.a && S.a.mirror) }); } } catch (e) { mslErr(e); mv = null; }
    if (!L || !sc || MS.freeze) return;
    if(!S.a?.on)return;
    let busy = false; try { busy = L.active() || sc.active() || !!(mv && mv.length); } catch (e) { mslErr(e); }
    if (!busy) return;
    const b = performance.now();
    let h = null; try { h = visibleHead(); } catch (e) { h = null; }
    try {
      // Aim below the eyes on both close-up masks and fitted portraits.
      // Only the missile gets this target. Mouth and boss actions keep
      // their original head, including the true projected lip position.
      if(S.a.mask && !CAM.on && h?.ok && Number.isFinite(h.x+h.y+h.scale) && h.scale>1){
        const s=h.scale, tilt=Math.atan2(h.R?.[3]||0,Math.abs(h.R?.[0]||1));
        const eyes={x:h.x,y:h.y,scale:s,tilt};
        h={...h,eyes,scale:s*.82,
          x:Math.max(.15*innerWidth,Math.min(.85*innerWidth,h.x-.78*s)),
          y:Math.min(.81*innerHeight,h.y+Math.min(.23*innerHeight,1.45*s))};
      }else if(!S.a.mask && h?.ok && Number.isFinite(h.x+h.y+h.scale) && h.scale>1){
        const a=window.RVStage?.focus?.(), tilt=Number.isFinite(a?.tilt)?a.tilt:0;
        const s=h.scale,z=Math.min(.22*innerHeight,Math.max(.084*innerHeight,(a?.rig ? 1.65 : 1.24)*s));
        const eyes={x:h.x,y:h.y,scale:s,tilt};
        const margin=.15*innerWidth;
        h={...h,eyes,scale:s*.88,
          x:Math.max(margin,Math.min(innerWidth-margin,h.x-(a?.rig ? .84 : .60)*s-.4*z*Math.sin(tilt))),
          y:Math.min(.81*innerHeight,h.y+z)};
      }
      const res=L.step(dt,h,sc.env());
      if(mv?.length) sc.mouth(mv);
      sc.draw(dt,res,{logic:L,head:h,eat:mslEat,hit:mslHit});
      fxLoad.drawn+=res.launch?.length||0;fxLoad.errors=0;
    } catch(e) {
      mslErr(e);
      if(++fxLoad.errors>=3)recoverGift(sc,'draw',fxLoad.token);
    }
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
  // THE FIRST PICTURE IS THE LOOK HE CHOSE (js/host28/whole-look.js; not loaded = the emblem opens on the first pictures, as before)
  const WHOLE = window.RVWholeLook?.create?.() || null;
  const covered = () => { const h = window.RVStageHold?.status?.(); return !!h && h.mode !== 'clear' && !h.queued; };      // (queued: the old look still moves under a closing cover)
  const wholeLook = (m) => !WHOLE || WHOLE.ask(m, { style: S.applied.style, covered: covered(), room: () => !!BGW.want || !!m.backgroundBusy?.(),
    skip: S.lookHeld || showBusy(), hosts: window.VTHostMasks?.NAMES, now: performance.now() });
  const lateLook = () => { const late = window.RVStageHold?.status?.()?.late; return late ? { late } : null; };      // a stand-in is up: the desk says so
  const getJson = (url) => fetch(url, { cache: 'no-store', ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(5000) } : null) }).then((r) => (r.ok ? r.json() : null), () => null);

  // Whose scan, and which version of it: each person on this computer has their own (js/host28/host-scans.js)
  const restKey = (a) => (a?.maskRest || 0) + '/' + (a?.fitHost || 1);
  const askRest = (a) => getJson('/api/vt/mask-rest?host='+(a?.fitHost || 1));
  async function make() {
    if (S.mask || S.making || performance.now() < S.retryAt) return;
    S.making = true;
    try {
      // his resting face and the gift list first (a server without them, the v2 one, answers nothing: defaults)
      const who = S.a?.fitHost || 1, askedFor = (S.a?.maskRest || 0) + '/' + who;      // the same as restKey and askRest above, spelled out: this part runs on its own in the checks
      const [n, g] = await Promise.all([getJson('/api/vt/mask-rest?host='+who), getJson('/api/vt/gifts')]);
      // The saved Mask comes while the page still loads, before js/host28/mask-ready.js (it stands after this file) is there
      while (!window.RVMaskReady && document.readyState === 'loading') await new Promise((r) => setTimeout(r, 4));
      await window.RVMaskReady?.before?.(canvas);      // a Mask picked before its programs are ready waits with the picture moving
      // A host can change looks while the private settings arrive. Do not
      // start a hidden world after its previous owner has retired.
      const a = S.a;
      if (!a?.mask) { S.making = false; return; }
      S.neutral = n && Array.isArray(n.lm) ? n : null; S.restRev = askedFor;
      S.rows = g && Array.isArray(g.rows) ? g.rows : null; S.giftsRev = a.maskGifts || 0;
      if (!window.VTMaskLive) throw new Error('mask: its files did not load');
      const sz = size();
      V8.on = wantV8(a);
      S.mask = window.VTMaskLive.create(canvas, { neutral: S.neutral, bsNames: W.BS_NAMES, width: sz.width, height: sz.height, giftMap: S.rows || undefined, giftSounds: a.maskSounds !== false, background: a.maskBg || 'black', eyeLock: a.eyes !== false, v8: V8.on });
      BGW.want=BGW.failed=null;
      // Begin a saved scene now, including on a newly restored canvas.
      if(!S.mask.switchBackground&&S.mask.bgState?.(a.maskBg || 'black')==='fail')BGW.failed=a.maskBg;
      if (window.VTMaskCables) window.VTMaskCables.attach(S.mask);      // V9 cables: the show's hype rank (mask.setHype, mask.hypePlus) reaches the cable looks
      mslNames(S.mask); MS.credits.length = 0;      // V9 GIFT MISSILES: the gold line for the gifts the turret takes (review I2)
      S.applied = { mode: 'face', bg: a.maskBg || 'black', sounds: a.maskSounds !== false, viz: '', eyes: a.eyes !== false };
      // V8: the show's brain and the 2D layer over the Mask (bars, pictures, the vote: everything that is read)
      V8.show = null; V8.hud = null; V8.status = null; V8.key = '';
      if (V8.on && hudEl) {
        hudEl.width = sz.width; hudEl.height = sz.height;
        V8.hud = window.VTMaskHud.create(hudEl, { layout: 'stack' });
        V8.show = window.VTShow.create({ mask: S.mask, engines: { VTBoss: window.VTBoss, VTFaceTriggers: window.VTFaceTriggers, VTVotes: window.VTVotes, VTHandPuppets: window.VTHandPuppets, VTVotePool: window.VTVotePool, VTSongNext: window.VTSongNext }, bsNames: W.BS_NAMES, seed: (Date.now() & 0x7fffffff) || 1, pictureOf, bossParams: window.__v8BossParams || window.VTBoss?.SHOW || null, voteSeconds: Number(window.__v8VoteSecs) || 0 });      // (the two window.__v8... values: proof tools only, e.g. a shorter fight for a clip; never set by the product)
        if (V8.lastShow && Date.now() - V8.lastShow.rx < 15000)
          V8.show.setShow(V8.lastShow.s, S.mask.clock()-Math.max(0,Date.now()-V8.lastShow.rx)/1000);
      } else if (hudEl) { try { hudEl.getContext('2d').clearRect(0, 0, hudEl.width, hudEl.height); } catch (e) { /* nothing drawn */ } }
      S.error = ''; S.drawnOnce = false;
      { const made = S.mask; setTimeout(() => { if (S.mask === made) S.tries = 0; }, 60000); }      // a minute of good pictures: old losses no longer count
      apply();
    } catch (e) {
      S.mask = null;
      S.error = String(e && e.message ? e.message : e).slice(0, 160);
      // again in a while (the graphics card may be busy for a moment), on a fresh canvas; a PC that cannot draw it at all
      // is asked ever more rarely
      S.fails++; S.retryAt = performance.now() + Math.min(30000, 2000 * S.fails);
      try { replaceMaskCanvas(); } catch (e2) { /* keep the old one */ }
      setTimeout(() => { if (S.a && S.a.mask && !S.mask) apply(); }, S.retryAt - performance.now() + 50);
    }
    S.making = false;
    if (S.error) apply(); else S.fails = 0;
  }
  function drop() {
    clearMaskPose();
    const m = S.mask; S.mask = null; camDrop();
    if (SP && SP.rest) { try { SP.rest(canvas); } catch (e) { /* no show layer */ } }      // V9 FREEZE (a guard): a burn left up goes with the old canvas (before its style is copied)
    V8.show = null; V8.hud = null; V8.status = null; V8.over = null; if (hudEl) hudEl.style.display = 'none';
    if (m) { try { m.destroy(); } catch (e) { /* gone */ } }
    // a canvas that had a graphics context cannot get a new one: a fresh canvas takes its place
    replaceMaskCanvas();
  }
  function replaceMaskCanvas() {
    // cloneNode copies the old Face Cam fade, even when the new renderer
    // has no camera. Start hidden until first draw. Only reset the clone,
    // leaving any live transition on the outgoing canvas untouched.
    const c = canvas.cloneNode(false);
    c.style.display = 'none';
    c.style.opacity = '';
    S.drawnOnce = false;
    canvas.replaceWith(c); canvas = c; watchContext();
  }
  function watchContext() {
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (!S.mask) return;
      if (active()) window.RVStageHold?.gone?.(S.a.camMode ? 'cam' : 'mask:' + (S.a.maskStyle || 'classic'));      // the last picture stays up, never a dark page under the hands
      S.error = 'the graphics card dropped the picture';
      drop();
      setTimeout(() => { if (S.a && S.a.mask) make(); }, S.tries++ < 5 ? 1500 : 20000);      // a card that keeps failing is asked rarely, never given up on
    });
  }
  watchContext();

  // The same places as the film's (js/host28/watch-party.js) and the roll call's (js/v9/rollcall-board.js) corner moves, for a mirrored Mask.
  const MIRROR_CSS = 'body.rv-watch #maskc.rvFlip{transform:translate(1.6vw,37vh) translate(-30%,-30%) scale(-.4,.4)!important}'
    + 'html.rc-aside #maskc.rvFlip{transform:translate(var(--rc-tx),var(--rc-ty)) translate(calc(-50% * (1 - var(--rc-s))),calc(-50% * (1 - var(--rc-s)))) scale(calc(-1 * var(--rc-s)),var(--rc-s))!important}';
  try { const css = document.createElement('style'); css.id = 'rvMirrorCss'; css.textContent = MIRROR_CSS; (document.head || document.documentElement).appendChild(css); } catch (e) { /* the Mask still shows, full size */ }
  /** the `avatar` message's mask fields onto the mask (each only when it changed) */
  const standby=!Boot.MANUAL&&window.RVStandby?window.RVStandby({
    view(){
      const a=S.a||{},v=S.mask;
      return {live:a.on,mask:a.mask,camera:a.camMode,instance:v,face:S.faces>0,
        key:[a.maskBg,a.maskStyle,a.maskMode,a.maskRest,a.fitHost,canvas.width,canvas.height].join('|')};
    },
    gifts(){if(MS.on&&!MS.logic)mslMake();},
    transitions(){TF?.prepareOffAir?.();},
    opening(){SP?.prepareOffAir?.(canvas);},
    hands(m){
      if(!active() && !CAM.on && m.prepareHandPowers?.()===false)return false;
      if(!GX.gx||GX.of!==m||!m.handsWarm)return true;
      const ready=m.handsWarm()!==false;
      if(ready){GW.done=m;GW.at=performance.now();}
      return ready;
    },
    hiddenFrame(m){
      if(!S.a?.mask||active()||S.mask!==m||canvas.style.display!=='none'||CAM.on)return false;
      if(BGW.want&&!S.lookHeld)bgGo(BGW.want,false);
      return m.draw()!==false;
    },
    loaded:()=>!BGW.want&&!MS.making&&!S.mask?.backgroundBusy?.()&&!S.mask?.backgroundStatus?.()?.failed
  }):null;
  // The selected Mask deliberately warms while Off. Once another look
  // owns the picture the Mask no longer ticks, so its 3D engine needs a
  // cancellable wall-clock retirement rather than more draw calls.
  let worldSelected = false, releaseWorldsTimer = null;
  function maskWorldOwner(selected) {
    if (selected === worldSelected) return;
    worldSelected = selected;
    if (releaseWorldsTimer !== null) { clearTimeout(releaseWorldsTimer); releaseWorldsTimer = null; }
    if (selected) return;
    const grace = window.VTWorld3D?.CONFIG?.leaveAfter ?? 1.5;
    releaseWorldsTimer = setTimeout(() => {
      releaseWorldsTimer = null;
      if (worldSelected || S.a?.mask || window.RVHostWorld?.owns?.()) return;      // (HOST WORLDS: a world behind a 3D host holds the 3D engine now)
      PW3 = null;
      try { S.mask?.parkLiveWorlds?.(); } catch (e) { /* already gone */ }
      try { window.VTWorld3D?.host?.releaseMask?.(); } catch (e) { /* no engine */ }
    }, grace * 1000);
  }
  // Only commit accepted styles. A grant or renderer can arrive after the board state.
  function applyStyle(m, ap, requested) {
    if (ap.pendingStyle !== requested) {
      ap.pendingStyle = requested;
      ap.styleAttempts = 0;
    }
    let selected = requested;
    try {
      if (!m.setStyle(requested)) selected = 'classic';
    } catch { selected = 'classic'; }
    if (selected !== requested) {
      if (++ap.styleAttempts <= 3) {
        const attempt = ap.styleAttempts;
        setTimeout(() => {
          if (S.mask === m && S.applied === ap && ap.pendingStyle === requested &&
              ap.styleAttempts === attempt && S.a?.mask && !S.lookHeld) apply();
        }, 250 * attempt);
      }
      if (ap.style === 'classic') return null;
      try { if (!m.setStyle('classic')) return null; } catch { return null; }
    } else ap.styleAttempts = 0;
    ap.style = selected;
    return selected;
  }
  function apply() {
    const a = S.a, m = S.mask;
    if (!active() || a.camMode || (maskCapture && maskCapture.style !== (a.maskStyle || 'classic')) ||
        (poseSignal.style && poseSignal.style !== (a.maskStyle || 'classic'))) clearMaskPose();
    maskWorldOwner(!!a?.mask);
    if (!active() || a.camMode) WHOLE?.away();
    window.RVStageHands?.configure?.(a);
    window.RVHostGuests?.configure?.(a);
    standby?.changed();
    // nothing covers his camera until the mask has drawn its first real picture (and never when it cannot be drawn)
    canvas.style.display = active() && S.mask && S.drawnOnce ? 'block' : 'none';
    // The film and the roll call move the Mask from its top left corner: the flip keeps its own middle, or it lands off the picture (MIRROR_CSS).
    canvas.style.transform = a && a.mirror ? 'scaleX(-1)' : ''; canvas.style.transformOrigin = a && a.mirror ? '50% 50%' : ''; canvas.classList?.toggle('rvFlip', !!(a && a.mirror));
    if (namesEl) namesEl.style.display = active() ? 'block' : 'none';
    if (camEl && !active()) camEl.style.display = 'none';      // V9 camera mode: its canvas goes with the Mask
    // V8: the 2D layer shows with the Mask and is NEVER flipped (its words must read right; Mirror flips the Mask only)
    if (hudEl) hudEl.style.display = active() && S.mask && S.drawnOnce && V8.on ? 'block' : 'none';
    // (COUNTDOWN MUSIC: the Mask turned OFF mid-countdown, its song fades out too, 0.5 s, as when switched away; only on
    // that edge of the avatar message, never on a rebuild: drop() / make() leave S.a as it is)
    if (S.wasActive && !active() && SP && SP.rest) { try { SP.rest(canvas); } catch (e) { /* no show layer */ } }      // V9 FREEZE (a guard): switched off mid-burn, nothing of the Mask stays over his camera
    const act = active();
    if (!act && (CAM.on || PHONEBG.on || CAM.fc || CAM.ha)) {
      phoneBg(false);
      window.RVRealCamera?.configure(null, null, null);
      CAM.fc?.set({on:false});
      CAM.ha?.set({});
      // A parked camera may otherwise keep the previous tracking and lens state.
      if (CAM.on) { CAM.c?.set(false, m?.clock?.() || 0); CAM.on=false; }
      if (hudEl) hudEl.style.opacity='';
    }
    if (S.wasActive && !act && SP && SP.musicStop) SP.musicStop(); S.wasActive = act;
    if(!a?.on)mslHide();
    else if(!act&&window.RVStage){
      mslSounds(a.sounds!==false);
      window.RVStage.status(null,false,null);
    }
    if(a?.on&&!act)GPW.poke();                             // FIRST-GIFT FIX: the turret made ahead for a host (above)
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
    const wantBg = ovr && ovr.bg ? ovr.bg : a.maskBg || 'black';
    // DEC 11 (owner): the Hatter opening holds the look (js/v9-show-page.js holdsLook): plain black, no world, galaxy or hand layer, from
    // the press through the void. 'release' = his own pick after the void (or Stop): everything he picked is applied again.
    if (a.camMode === true && !CAM.on && SP && typeof SP.status === 'function' && SP.status().state === 'card') { try { SP.stop(m, canvas); } catch (e) { /* the countdown then ends by itself */ } }      // FREEZE-QA #5: camera mode pressed mid-countdown = a Stop (no countdown layer over his camera; his look comes back)
    let hold = false; try { hold = SP && typeof SP.holdsLook === 'function' ? SP.holdsLook(a) : false; } catch (e) { hold = false; }
    if (hold === 'release') { ap.bg = undefined; ap.style = '-'; HF.on = false; HF.of = null; GX.key = ''; }
    S.lookHeld = hold === true; if (S.lookHeld) {BGW.want=null;m.cancelBackground?.();}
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
    if (V8.over?.style && !L.maskStylesOffered().includes(V8.over.style)) V8.over.style = '';
    const wantedStyle = V8.over?.style || a.maskStyle || 'classic';
    const stl = !S.lookHeld && (ap.style || 'classic') !== wantedStyle && typeof m.setStyle === 'function'
      ? applyStyle(m, ap, wantedStyle) : null;
    if (stl) {
      // V9 cables: a cable look brings the stream between his hands (the hands layer's effect; it floats at the chest when no hand is up)
      // (V9 SPECTRAL SCARECROW: its smoke between his hands is a hands-layer effect too, js/v9/fx-scarecrow.js)
      if (window.VTHostMasks && !window.VTHostMasks.mask) window.VTHostMasks.mask = m;      // (V9 HOST MASKS: its setLook() picks through this Mask)
      const cab0 = lookHandLayer(stl), cab = cab0 && cab0.effect ? cab0 : null;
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
    if (a.maskRest && restKey(a) !== S.restRev) {
      const mine = restKey(a), same = mine.split('/')[1] === String(S.restRev).split('/')[1];
      S.restRev = mine;
      // Someone without a scan gets the plain resting face, never the last person's
      askRest(a).then((n) => { if (S.mask && S.restRev === mine && (n || !same)) { S.neutral = n && Array.isArray(n.lm) ? n : null; S.mask.setNeutral(S.neutral); } });
    }
  }

  // ---------------------------------------------------------------- the face
  // The four bone masks take the camera's native measurements. The page
  // mirrors their finished picture once. Keep the source from the capture
  // even if the idle return or Mochi supplies a replacement expression.
  let maskCapture = null, maskRun = 0, maskClockCandidate = null;
  // The hub sends perf first, then any raw mesh for that exposure.
  // Queue just the newest measurement. Match on capture time (perf is
  // rounded to tenths of a millisecond), never on two unrelated counters.
  const poseSignal = { at: -Infinity, pending: null, using: false, waitForMesh: false, count: 0 };
  function releaseMaskPose() {
    poseSignal.jaw=null;
    if(poseSignal.using)window.RVMochiLive?.compactMouth?.(null);
    if (poseSignal.using) {
      S.mask?.compactFace?.(null);
      poseSignal.waitForMesh = true;
    }
    poseSignal.pending = null;
    poseSignal.using = false;
    poseSignal.moves = null;
    fmLive?.clearCompact?.();
  }
  function clearMaskPose() {
    releaseMaskPose();
    poseSignal.style = poseSignal.raw = poseSignal.reference = null;
    maskCapture = maskClockCandidate = null;
  }
  function supportsMaskPose(style) {
    // A fallback while a protected style is denied/loading has no accepted
    // rig yet. A manual selection of Classic remains independently tracked.
    if (style === 'classic' && window.VTHostMasks?.NAMES?.includes(S.applied?.pendingStyle)) return false;
    if (window.VTHostMasks?.NAMES?.includes(style)) return !!window.RVCast?.allows(style);
    return style === 'classic' || window.VTMaskV9?.STYLES?.includes(style);
  }
  function rigSelected() {
    const style = S.mask?.currentStyle?.() || S.applied?.style;
    return active() && !CAM.on && !S.a.camMode && !S.lookHeld && !SP?.holdsFace?.() &&
      supportsMaskPose(style) ? style : null;
  }
  function queueMaskPose(m) {
    const style = rigSelected(), age = epoch() - m.at;
    if (!style || !Number.isFinite(m.at) || age < -1 || age >= 340 || m.at <= poseSignal.at) return;
    if (poseSignal.raw && m.at <= poseSignal.raw.at + .1) return;
    const f = m.face;
    const pose = W.maskPose(f, S.a.mirror);
    poseSignal.at = m.at;
    if (!pose) { releaseMaskPose(); return; }
    const run = ['perf', style, f.viewKind, f.viewRun, pose.mirror, S.a.fitHost, S.a.maskRest].join('/');
    poseSignal.style = style;
    // Keep the measured channels, not zeros padded by the render adapter.
    // Score-only phone frames have no raw mesh or camera mouth.
    const jaw=f.bs?.jawOpen,close=f.bs?.mouthClose;
    poseSignal.jaw=pose.scoreOnly&&f.hasRotation===true&&pose.rot&&f.viewKind==='phone'&&
      Number.isSafeInteger(f.viewRun)&&f.viewRun>=0&&typeof f.mirror==='boolean'&&
      !f.skipRest&&!f.idle&&!f.blend&&!f.chewing&&!f.frozen&&!f.lm?.length&&
      Number.isFinite(jaw)&&Number.isFinite(close)?
      {style,run,view:f.viewRun,sample:m.at,jaw,close,reflected:!!f.reflected}:null;
    poseSignal.pending = { ...pose, run, style, at: m.at, received: performance.now() - age };
    // Partial scores can animate a skin. Only a complete, selected Android
    // measurement may arm Face Moves. Paired raw packets keep their own path.
    if (S.a.faceMoves === true && pose.scoreOnly && pose.rot && f.viewKind === 'phone' &&
        Number.isSafeInteger(f.viewRun) && f.viewRun > 0 && typeof f.mirror === 'boolean' &&
        style === S.a.maskStyle && window.VTHostMasks?.NAMES?.includes(style) && W.BS_NAMES.every((n,i) => !i || Number.isFinite(f.bs?.[n])))
      poseSignal.pending.moveOwner = moveOwner();
  }
  function moveOwner() {
    return [S.a.maskStyle, S.a.fitHost, S.a.maskRest, S.a.faceRestAt, !!S.a.mirror].join('/');
  }
  function drawMaskPose(now) {
    if (!poseSignal.pending && !poseSignal.using) return false;
    const p = poseSignal.pending, style = rigSelected();
    if (!style || poseSignal.style !== style) { clearMaskPose(); return false; }
    if (p && now - p.received < 340) {
      const raw = poseSignal.raw;
      // Preserve the high-detail route at 15 Hz, even when a draw lands
      // between the two messages. A phone's compact mode has no second
      // message, so it can go straight to the skin on the next draw.
      if (!p.scoreOnly && !p.frozen && raw && now - raw.received < 135) return false;
      poseSignal.pending = null;
      if (S.mask.compactFace?.(p)) {
        poseSignal.using = true;
        poseSignal.until = p.received + 340;
        poseSignal.count++;
        poseSignal.moves = p.moveOwner && !p.frozen ? p : null;
        // Show Pack remembers only its last raw mesh. Once a newer pose
        // replaces it, that older face cannot seed idle or a return blend.
        // A paired rotation still uses this exposure's real expressions.
        if (!p.frozen) { poseSignal.waitForMesh = true; S.faceN++; }
        S.newFaceAt = p.at;
      }
    } else if (p) poseSignal.pending = null;
    if (poseSignal.using && now >= poseSignal.until) releaseMaskPose();
    return poseSignal.using;
  }
  // A score by itself cannot place a bite. Use only the current fitted
  // skin's lips after the model and its measured jaw reached this draw.
  function feedCompactMouth(model,drew){
    const room=window.RVMochiLive,q=poseSignal.jaw,a=S.a;
    if(!room?.compactMouth)return;
    if(!room.holding?.()){
      // Do not let the first compact frame retain a previous raw Bite.
      // A later grip must wait for the next capture.
      if(q&&!q.sent){q.sent=true;room.compactMouth(null);}
      return;
    }
    const mirror=!!a.mirror;
    const reject=()=>{poseSignal.jaw=null;room.compactMouth(null);};
    if(!drew||!q||Boot.MANUAL||document.hidden||canvas.hidden||!maskVisibleNow()||
       canvas.style.display==='none'||canvas.style.visibility==='hidden'||canvas.style.opacity==='0'||
       document.getElementById('rvRelayStandby')?.hidden===false||
       a.mochiPickup!==true||a.fitHands||a.fitWrists||a.fitFloor||a.fitExpressions||
       S.lookHeld||SP?.holdsFace?.()||window.RVStageHands?.blocked?.()||
       V8.show?.boss?.phase==='fight'||V8.show?.state?.bs?.phase==='fight'||
       !window.VTHostMasks?.NAMES?.includes(q.style)||rigSelected()!==q.style||
       a.maskStyle!==q.style||q.run!==['perf',q.style,'phone',q.view,mirror,a.fitHost,a.maskRest].join('/'))return reject();
    if(q.sent)return;
    const motion=model.skinMotion?.();
    if(!motion?.continuous||motion.style!==q.style||motion.run!==q.run||
       !Number.isFinite(motion.at)||Math.abs(performance.timeOrigin+motion.at-q.sample)>.1||
       !Number.isFinite(motion.speechJaw)||Math.abs(motion.speechJaw-q.jaw)>1e-6)return reject();
    const h=model.displayedHead?.({mirror}),lips=model.mouthPoint?.(mirror,true);
    if(!h?.ok||!lips)return reject();
    const w=canvas.clientWidth||innerWidth,b=canvas.clientHeight||innerHeight;
    const unit=h.scale/Math.min(w/360,b/640);
    const [x,y]=window.RVStageHands.screen(lips[0],lips[1]);
    q.sent=true;
    room.compactMouth({x,y,unit,sample:q.sample,run:q.run+'/'+q.reflected,
      style:q.style,open:motion.speechJaw*(1-q.close)});
  }
  const rigPoints = [1, 10, 33, 133, 263, 362, 234, 454].flatMap(i => [i*3, i*3+1, i*3+2]);
  function maskFrame(f, capture) {
    const a = S.a, size = { width: f.w || 1, height: f.h || 1 };
    const style = S.mask.currentStyle?.() || S.applied?.style;
    const activeRig = !CAM.on && !a.camMode && supportsMaskPose(style);
    if (activeRig && f.lm) {
      const idle = !capture;
      if (idle && poseSignal.waitForMesh) return false;
      const source = idle ? maskCapture?.source : capture.source;
      const slot = a.fitHost || 1, stamp = a.maskRest || 0;
      const ratio = size.width / size.height;
      const family = source === 'phone' || source === 'webcam' ? source : 'legacy';
      // The same phone can reconnect with an earlier capture clock. A rejected
      // packet must not keep the old clock alive or consume a sensor cut.
      const received = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const previous = poseSignal.raw;
      if (!idle && previous && previous.source === family && (maskCapture?.idle || poseSignal.waitForMesh) && f.at === previous.at) return false;
      if (!idle && f.at > 1e12 && Number.isFinite(performance.timeOrigin)) {
        const age = performance.timeOrigin + received - f.at;
        if (age < -1 || age >= 340 || ((poseSignal.using || poseSignal.waitForMesh) && f.at < poseSignal.at - .1)) return false;
      }
      const rewound = !idle && maskCapture && !maskCapture.idle &&
        received - maskCapture.received > 620 && f.at < maskCapture.at - 340;
      const restarted = rewound && maskClockCandidate && maskClockCandidate.source === family &&
        f.at > maskClockCandidate.at && f.at - maskClockCandidate.at < 340 &&
        received - maskClockCandidate.received < 340;
      maskClockCandidate = rewound ? {source: family, at:f.at, received} : null;
      const cut = poseSignal.waitForMesh || !!restarted || !maskCapture || maskCapture.style !== style || maskCapture.source !== family || maskCapture.slot !== slot ||
        maskCapture.stamp !== stamp || Math.abs(ratio / maskCapture.ratio - 1) > .025;
      const skipBlend = (cut || maskCapture?.skipBlend) && !!f.blend;
      if (skipBlend && capture) f = capture; // never blend two different sensor aspects
      if (family === 'phone') window.RVHostRest?.read?.(stamp);
      if (cut) maskRun++;
      size.rig = { received, at:f.at, style, source: family, slot, stamp, ratio, cut, idle, skipBlend, run: maskRun,
        chewing: !!capture && !f.blend && f.bs !== capture.bs,
        sensitivity: a.faceMoves ? a.faceMovesSens || 1 : 1, blend: f.blend || 0 };
    } else if (!activeRig) maskCapture = maskClockCandidate = null;
    const accepted = S.mask.frame(f.lm, f.bs, f.mat, size, capture ? f.at : Date.now());
    if (size.rig && accepted !== false) {
      maskCapture = size.rig;
      maskClockCandidate = null;
      if (capture) {
        const p = poseSignal.pending, ref = poseSignal.reference;
        const paired = p && Math.abs(p.at - f.at) <= .1;
        // A phone can repeat the landmark block while its head matrix
        // continues to move. Only use a measured, paired rotation when
        // the rigid points repeat exactly and the head actually turned.
        if (paired && p.rot && !f.blend) {
          const lm = capture.lm;
          const fixed = !size.rig.cut && ref?.run === p.run &&
            ref.points.every((value, i) => value === lm[rigPoints[i]]);
          if (!fixed) poseSignal.reference = { run:p.run, rot:p.rot, points:rigPoints.map(i => lm[i]) };
          else if (p.rot.some((v, i) => Math.abs(v - ref.rot[i]) > 1)) p.frozen = true;
        } else poseSignal.reference = null;
        if (p && !p.frozen && p.at <= f.at + .1) poseSignal.pending = null;
        poseSignal.raw = size.rig;
        poseSignal.waitForMesh = false;
        poseSignal.jaw=null;
        poseSignal.using = false;
        poseSignal.moves = null;
      }
    }
    return accepted;
  }
  // Step the card only after the camera accepts a new capture. Stage can
  // then yield to a deliberate custom hold on this very same sample.
  function feedCameraCard(f,checkHolds){
    if(!CAM.fc)return;
    CAM.fc.face(f.lm,f.bs,f.mat,f.w||1,f.h||1,S.mask.clock(),f.source||'legacy');
    if(checkHolds)return CAM.fc.engine?.().phases?.();
  }
  Boot.onBinary = (buf) => {
    const f = W.unpackFace(buf);
    if (!f) return;
    if (S.a?.groupCam) return;      // GROUP CAMERA: a face still on its way is for nobody
    S.frames++;
    if (!f.lm && f.at >= poseSignal.at - .1 && Math.abs(epoch() - f.at) < 340) releaseMaskPose();
    if(S.a?.on&&!S.a.mask&&['cat07','hatter15'].includes(S.a.character))window.RVFaceitHosts?.face?.(f);
    if(S.a?.on&&!S.a.mask){try{window.RVHostBoss?.face?.(f);}catch(e){/* the next face */}}      // HOST BOSS: the fight's face moves with a host on stage
    if (!S.mask || !S.a || !S.a.mask) return;
    let ok = false;
    const held = !!(SP && SP.holdsFace && SP.holdsFace());  // countdown 2.0: while the Mask sleeps it wears the sleeping face (js/v9-show-page.js)
    const pk = PK(), g = pk && !CAM.on && !held ? pk.face(f) || f : f;      // DEC 9 SHOW PACK: his own frame; on the way back from the idle face it is blended (no snap)
    // A single freshness decision drives both real-camera expression readers.
    // null means a repeated capture. false is explicit loss, true is fresh.
    let cameraSample=null;
    if(CAM.on){
      phoneInput(f.source || 'legacy');
      // The tracker may be trying another way up on a camera lying on its side: a face from that try is not on this picture.
      if (f.lm && window.RVCameraView?.stranger(f)) return;
      window.RVCameraView?.face(f);
      cameraSample=window.RVRealCamera?window.RVRealCamera.face(f,W.BS_NAMES,feedCameraCard):!!f.lm;
    }
    if(!CAM.on&&f.lm&&f.w>0&&f.h>0)try{window.RVStageHands?.faceSeen?.(f.lm,f.w/f.h);}catch(_){}
    try{
      if(!CAM.on||cameraSample)feedViewerMouth(f);
      else if(cameraSample===false)feedViewerMouth(null);
    }catch(_){/* a repeated capture or absent anchor cannot take a bite */}
    let rendered=g;
    if(!held&&!CAM.on)try{rendered=window.RVMochiLive?.animateFace?.(g,W.BS_NAMES)||g;}catch(_){}
    if (!held) { try { ok = maskFrame(rendered, f); } catch (e) { ok = false; } }
    if(window.VTHandPowersFx?.mouth){
      const fire=!window.RVStageHands?.exclusive?.()&&!held&&S.a.on&&S.a.handFx&&S.a.handPowers?.mode==='fire'&&S.a.handPowers.performance;
      window.VTHandPowersFx.mouth(fire?f:null,W.BS_NAMES);
    }
    if (W3D) W3D.face(f.lm ? f.bs : null, f.lm ? f.mat : null);      // 3D WORLDS: his head turn, mouth and blink for the world that is on
    if (SP) SP.face(f.lm, f.w, f.h, f.bs, f.mat);           // V9 show opening: where his real face is (only kept while it is needed)
    if (CAM.on && CAM.c && cameraSample) { try { CAM.c.face(f.lm, f.w || 1, f.h || 1); } catch (e) { /* wait for the next measured face */ } }
    if(CAM.on && CAM.fc && cameraSample!=null && (!cameraSample||!window.RVRealCamera)){
      try {CAM.fc.face(cameraSample?f.lm:null, f.bs, f.mat, f.w||1,f.h||1,S.mask.clock(),f.source||'legacy');}
      catch(e){ /* wait for the next measured face */ }
    }
    if (ok) { S.faces++; S.faceN++; S.newFaceAt = f.at; if (S.log && S.log.faces.length < 20000) S.log.faces.push([f.at, epoch(), f.lm[3], f.lm[4]]); }
    // V8: his REAL face is the boss's controller (mouth wide = eat, a head turn = dodge, a pucker = the shield ...)
    if (fmLive && !held) { try { fmLive.face(f); } catch (e) { /* the next frame */ } }      // SHOW TAB: the face moves read his face (only while switched on)
    if (V8.show) { try { V8.nose = f.lm ? [f.lm[3], f.lm[4]] : null; V8.show.face(f.lm ? { bs: f.bs, mat: f.mat, lm: f.lm } : null, S.mask.clock()); } catch (e) { /* the next frame */ } }
  };

  // ---------------------------------------------------------------- the music
  const fromList = (f) => ({ bass: f[0], mid: f[1], high: f[2], beat: f[3], kick: f[4], hit: f[5], level: f[6], bright: f[7] });
  /** the gift sounds must not move the mask: while one sounds, the music is held at what it was just before */
  function guard(f, now, held=ownSound(now)) {
    const H = S.held;
    if (!held) {
      const k = 0.03;
      H.bass += (f.bass - H.bass) * k; H.mid += (f.mid - H.mid) * k; H.high += (f.high - H.high) * k; H.level += (f.level - H.level) * k;
      return f;
    }
    S.guarded++;
    return { bass: Math.min(f.bass, H.bass), mid: Math.min(f.mid, H.mid), high: Math.min(f.high, H.high), beat: Math.min(f.beat, 0.15), kick: 0, hit: 0, level: Math.min(f.level, H.level), bright: f.bright };
  }
  function onAudio(m) {
    const now = performance.now();
    if (!m.own && SP && SP.musicOwns && SP.musicOwns()) {stopProgram();return;}  // Countdown takes the music.
    S.src = m.s === 'pc' || m.s === 'obs' ? m.s : 'voice'; S.srcAt = now;
    if(deskAudio&&!m.own&&(reviewPaused()||S.src==='voice'||!Array.isArray(m.f)||m.f.length!==8||!m.f.every(Number.isFinite))){
      releaseMeter();return false;
    }
    if(!S.a?.on||!Array.isArray(m.f)||m.f.length<8){stopProgram();return;}
    if(deskAudio&&!m.own)meterActive=true;
    const held=ownSound(now),f=guard(fromList(m.f),now,held);
    if(m.own||S.src==='voice'||bossHeard(now))stopProgram();
    else hearProgram(f,now,held,S.src==='obs'&&m.meterQuiet===true);
    if (TH && S.a && S.a.on && !S.a.mask && Array.isArray(m.f) && m.f.length >= 8) TH.audio(f, now, S.src, 'hero');      // V9 COLOURS: a hero's face gets the strobe too (a page layer)
    if (!S.a.mask) { try { window.RVHostWorld?.audio?.(f); window.RVHostBoss?.audio?.(m, f); } catch (e) { /* the next one */ } }      // HOST WORLDS: the world behind a 3D host hears the same guarded music
    if (!S.mask || !active()) return;
    WB.beat = Math.max(WB.beat, Math.min(1, Math.max(Number(m.f[3]) || 0, Number(m.f[4]) || 0)));      // DEC 10: the music's pulse for the hyper beam in the Mask's world
    // V8: the Mask's own ear for "is a song playing?" (only used while LIVE Link says nothing): the PC's sound level,
    // never while one of the Mask's own sounds is playing, nor while its boss music is (V9)
    if (V8.show && !held && !bossHeard(now)) V8.show.ear(Number(m.f[6]) || 0, S.src, S.mask.clock());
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
        // Keep a chosen venue on stage while the director shuffles colours and visualizers.
        bgs: L.VENUES.includes(a.maskBg) ? null : shuffleBgs(), vizs: vizNames() || L.MASK_VISUALIZERS, colours: a.maskColour || Stage.KILL.colour || typeof m.setColour !== 'function' ? null : Beat.AUTO_COLOURS, themeLock: !!(TH && TH.locked()),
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
    if(deskAudio)return; // Mic can drive a shout, never the music bed on the linked desk.
    if (now - S.srcAt > 2500) S.src = 'voice';             // nothing from the app about the music (an older server): his voice
    if (S.src !== 'voice' || !active()) return;
    const f = guard(follower.push(Number(m.level) || 0, now / 1000), now);
    S.target = f; if (f.kick) S.kick = Math.max(S.kick, f.kick);
  }

  // Check here too. A queued request can arrive after ON, a camera switch
  // or a change of background. Do not warm a second 3D world on top of it.
  const spareAllowed = () => S.a?.on === false && S.a.mask && !S.a.camMode && !/3d$/.test(S.a.maskBg || '');
  let PW3 = null;
  function prewarm() {
    if (!PW3 && window.VTWorldPrewarm && window.VTWorld3D?.host) {
      const job = window.VTWorldPrewarm.create(window.VTWorld3D.host,
        () => [canvas.width || 1080, canvas.height || 1920], () => S.a?.maskBg || '',
        { allowed: () => job === PW3 && spareAllowed() });
      PW3 = job;
    }
    return PW3;
  }
  Boot.restrictedOverride = lost => {
    const hidden = lost.includes(V8.over?.style) || lost.includes(S.applied?.style) ||
      SP?.hasReservedLook?.(lost) === true;
    if (lost.includes(V8.over?.style)) V8.over.style = '';
    if (!S.a?.mask || S.a?.camMode || !(hidden || lost.includes(S.a.maskStyle))) return false;
    try { SP?.stop?.(S.mask,canvas); } catch {}
    try { S.mask?.setStyle('classic'); S.mask?.styleSnap?.(); } catch {}
    S.drawnOnce = false;
    if (S.applied) S.applied.style = '-';
    canvas.style.display = 'none';
    return true;
  };
  const selectedPicture=()=>!S.a?.on?'off':!S.a.mask?S.a.character:S.a.camMode?'camera':'mask:'+(S.a.maskStyle||'classic');
  const onThisPicture=m=>S.a?.on&&m.target===selectedPicture()&&
    Number.isSafeInteger(m.at)&&Math.abs(Date.now()-m.at)<1000;
  Boot.onAny = (m) => {
    if (m && m.t === 'show-prewarm' && Array.isArray(m.worlds)) { try { const p = spareAllowed() && prewarm(); if (p) p.ask(m.worlds.slice(0, 8)); } catch (e) { /* the world warms when picked, as before */ } return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'perf') { queueMaskPose(m); return; }
    if(m.t==='v8-cmd'&&m.action==='review-card'){window.RVReviewMoments?.command(m);return}
    if(m.t==='v8-cmd'&&m.action==='look-retry'){window.RVStageHold?.retry?.();return}
    if(m.t==='v8-cmd' && m.action==='fitting-prop'){
      if(Number.isSafeInteger(m.at)&&Math.abs(Date.now()-m.at)<2300&&typeof m.on==='boolean'){
        const id=S.a?.camMode?'camera':'mask';
        if(active()&&m.character!==id)return;
        window.RVMochiLive?.fittedMochi?.(m.character,m.on);
        // The local fitting board needs the new switch state before the
        // next one-second heartbeat. Never acknowledge an off-screen look.
        if(active()&&window.RVMochiLive?.fittedMochi)ack();
      }
      return;
    }
    // Show 3.1 test Mochis: local practice props (js/mochi/live.js decides; it refuses while the room is live).
    if(m.t==='v8-cmd' && m.action==='test-mochi'){
      if(m.op==='live'||(Number.isSafeInteger(m.at)&&Math.abs(Date.now()-m.at)<2300)){
        window.RVMochiLive?.testMochi?.({op:m.op,kind:m.kind,live:m.live});
        if(active()&&window.RVMochiLive?.testMochi)ack();
      }
      return;
    }
    if(m.t==='v8-cmd'&&m.action==='mochi-bite'){
      if(onThisPicture(m))window.RVMochiLive?.quickBite?.();
      if(active())ack();
      return;
    }
    // Keep the older untargeted camera controls compatible. The new face
    // pads require an exact destination and never queue across a look change.
    if(m.t==='v8-cmd'&&(['camera-peek','camera-glee','camera-laugh','camera-shock'].includes(m.action)||
      (m.target!=null&&typeof m.action==='string'&&m.action.startsWith('camera-')))){
      if(onThisPicture(m)&&selectedPicture()==='camera')window.RVRealCamera?.command?.(m.action,!!m.on);
      if(active())ack();
      return;
    }
    if(m.t==='v8-cmd' && m.action==='mochi-pop'){window.RVMochiLive?.arm?.(!!m.on);return;}
    if(m.t==='v8-cmd' && m.action==='viewer-link-qr'){
      if(S.a?.on)window.VTRollcall?.linking?.(!window.VTRollcall.linkVisible());
      return;
    }
    if(m.t==='avatar'&&m.on!==true)window.VTRollcall?.linking?.(false);
    if(m.t==='v8-cmd' && window.RVRealCamera?.command?.(m.action,!!m.on))return;
    // LIVE Link authorizes the play and the existing wire cleans individual
    // comments. Do not derive a second tap counter from the Mochi roster.
    if(m.t==='mask-event'&&m.e?.type==='comment'){try{window.RVMochiLive?.heard?.(m.e.uid);}catch{ /* a name tag is only a courtesy */ }}
    if(m.t==='mask-event'&&m.e&&['like','comment','gift'].includes(m.e.type)){
      try{if(window.RVSongHype?.event(m.e)&&m.e.type==='comment')return;}catch{ /* preserve the regular show */ }
    }
    if (m.t === 'mask-event' && m.e?.type === 'audience') { receiveAudience(m.e); return; }
    if (m.t === 'mask-event' && m.e?.type === 'comment') {
      greetings.comments++;
      try{window.RVMochiLive?.emoji?.(m.e.text,m.e.uid);}catch{ /* a launched emoji is only a toy */ }
      const line=String(m.e.text || '').normalize('NFKC').replace(/[\u200b-\u200f\u2060-\u206f\ufeff]/g,'').trim();
      if (!m.e.greetBatched&&/^(?:i['’]?m\s+)?here\b/i.test(line)) welcomeViewer(m.e);
    }
    if (m.t==='mask-event' && m.e?.type==='gift' && S.a?.on) {
      window.RVHostExtras?.gift?.(m.e.giftUnits||m.e.count||1);
      const opening=!!(active() && SP?.ownsEvents?.());
      window.RVStage?.status(active()?V8.show?.state?.bs:null,opening,V8.show?.boss);
      const handled=window.RVStage?.gift(m.e);
      if(!active() && window.RVStage){
        // This branch returns before the host event dispatcher below. Feed
        // the boss once as well as playing the sender's original gift effect.
        try { window.RVHostBoss?.message?.(m); } catch { /* preserve the gift */ }
        window.RVStage.status(null,false,null);
        if(!handled)mslGift(m.e);
        else giftTaken.add(m.e);
        window.rv27Trace?.add('gift','live','received',0,0,window.RV27Review?.count(m.e.count)||1);
        return;
      }
      const edge=!!(handled&&window.RVStage?.quiet());
      window.rv27Trace?.add('gift',opening?'countdown':edge?'edge':'live','received',0,0,window.RV27Review?.count(m.e.count)||1);
      if(handled){
        giftTaken.add(m.e);
        S.events++;S.lastEventAt=performance.now();
        // Named reactions replace the legacy move. The battle still credits the same sender once.
        if(active() && V8.show?.boss?.phase==='fight' && S.mask)V8.show.event(m.e,S.mask.clock());
        if(!edge && W3D && active())try{ W3D.message(m,performance.now()); }catch{}
        return;
      }
    }
    if(m.t==='mask-event' && m.e?.type==='comment' && window.RVStage?.step()==='grade' && /^(10|[1-9])$/.test(String(m.e.text).trim()))return;
    if ((m.t === 'mask-event' || m.t === 'v8-hands') && S.a?.on && !S.a.mask) { try { window.RVHostBoss?.message?.(m); } catch (e) { /* one message lost */ } }      // HOST BOSS: chat's gifts and his hands in a host's fight
    if (W3D && (m.t === 'mask-event' || m.t === 'v8-hands') && S.mask && active()) { try { W3D.message(m,performance.now()); } catch (e) { /* one message lost */ } }

    if (m.t === 'avatar') { RC.off = m.rollcall === false; if (RC.layer) RC.layer.off(RC.off); }   // V9 ROLL CALL: the deck's switch (off = no board, no toast)
    if (m.t === 'avatar') { const a = L.readAvatarMessage(m); if (a) {
      window.RVStage?.avatar(m);
      if(!a.on||a.mask!==S.a?.mask||a.character!==S.a?.character)stopProgram();
      const was = active(); S.a = a; window.RVHostExtras?.configure?.(a); apply(); if (active() && !was) loop(); } }
    else if (m.t === 'mask-audio') {
      if(onAudio(m)===false)return;
      if (!S.a?.mask) { try { window.RVHostWorld?.message?.(m); } catch (e) { /* one message lost */ } }      // HOST WORLDS: the 3D worlds' bus, while a world plays behind a 3D host
      if(W3D&&S.mask&&active())try{
        // Decide after onAudio, including when a countdown or our own cue
        // reached the desktop meter. Never feed that spectrum to the venue.
        const accepted=window.VTWorld3D?.host?.venueAudio?.(m);
        if(accepted!==false||!L.VENUES.includes(S.a.maskBg))W3D.message(m,performance.now());
      }catch(e){ /* one message lost */ }
    }
    else if (m.t === 'mic') onMic(m);
    // V9 ROLL CALL: LIVE Link's board events go to the board (a layer over the whole page: the Mask, Ryo or Melanie steps
    // into its corner; in camera mode the board is glass), never to the Mask's effects or the puppet show
    else if (m.t === 'mask-event' && m.e && (m.e.type === 'rollcall' || m.e.type === 'linked')) { if (S.a && S.a.on) { try { const b = RC.get(); if (b) b.event(m.e, { cam: CAM.on, off: RC.off }); } catch (e) { /* the board's next event */ } } }
    else if (m.t === 'mask-event' && m.e && m.e.type === 'songnext') { if (V8.show && S.mask && active()) { try { V8.show.songNext(m.e, S.mask.clock()); } catch (e) { /* the vote's next answer */ } } }      // DEC 9: LIVE Link's answers for "Whose song is up next?"
    else if (m.t === 'v9-theme') { if (TH) { TH.msg(m, performance.now()); look.colour = 'auto'; } }      // V9 COLOURS: the deck's theme / strobe / intensity
    else if (m.t === 'mask-event') {
      if(!S.mask && active() && m.e?.type==='gift' && window.RVStage)mslGift(m.e);
      if (!S.mask || !active() || !m.e || typeof m.e !== 'object') return;
      S.events++; S.lastEventAt = performance.now();
      // V8: the show takes it first (a tap = a missile in a fight, a comment = a vote or a chat word, a gift = a weapon
      // or a move); `v4` says whether the Mask's older gift effect plays as well (not in a fight)
      let v4 = true;
      if (SP) SP.event(m.e);                               // V9 show opening: taps and gifts charge the countdown card's meter
      if (SP && SP.ownsEvents && SP.ownsEvents()){
        if(window.RVStage&&m.e.type==='gift'&&['rose','missile'].includes(window.RV27Review?.cue(m.e.gift)))mslGift(m.e);
        return;
      }
      if (GX.gx && GX.of === S.mask) { try { GX.gx.event(m.e, S.mask.clock()); } catch (e) { /* one event lost */ } }      // V9 GALAXY: chat plays with his galaxy (only while it is out and the card lets chat)
      if (V8.show && m.e.type === 'gift' && typeof V8.show.giftMoves === 'function') { try { V8.show.giftMoves(!mslReady()); } catch (e) { /* its gift moves as before */ } }      // V9 FIX, Dec 4 (final review I-2): a gift the turret will take is the missile's alone, no puppet move as well; Gift missiles off (or not up): as before
      if (V8.show) { try { v4 = V8.show.event(m.e, S.mask.clock()).v4 !== false; } catch (e) { v4 = true; } }      // (V9 camera mode: outside a fight the effect plays as ever; in a fight a tap is a missile at his real face)
      if (!(window.RVStage&&m.e.type==='gift'&&MS.on)&&giftCapped(m.e)) { return; }      // SHOW TAB SAFE MODE: too many effects on screen already: this one counts (meters, votes, the fight) but is not drawn
      if (m.e.type === 'gift' && mslFight(m.e)) v4=false;              // DEC 9, item 6: in a boss fight the gatling turret rises and shoots for the gift too
      // A show action and a Rose can coincide. Let the original gift scene
      // run even when the show has consumed the older, generic spark move.
      if (m.e.type==='gift' && !giftTaken.has(m.e) && (v4 || window.RVStage) && mslGift(m.e)) v4=false;
      if (v4 && !window.VTShowAny?.holds?.()) { try { S.mask.fire(m.e); } catch (e) { /* an event the mask does not know */ } }
    }
    // V8: a button / key on the VTuber window, or one of LIVE Link's global keys. (Release A: EAT IT comes this way too and
    // works with the Puppet show switched off: the show's brain is there whenever the Mask is, and takes 'eat' first.)
    // V9 GIFT MISSILES: its switch / volume / the defence hook come this way; EAT IT with a missile in the air eats the missile (the album's eat waits for the next press)
    // V9 MELT: the deck's "Melt 30 s" pad (one tap = the 30-second melt; a tap while melted = the early reform). A look that cannot melt: nothing happens.
    else if(m.t==='v8-cmd' && m.action==='music-retry'){
      bossMusicTick(true);
    }
    else if (m.t === 'v8-cmd' && S.a?.on && !S.a.mask && window.RVHostBoss?.message?.(m)) { /* HOST BOSS: the fight and its moves on the host that is on stage (js/host28/host-boss.js) */ }
    else if (m.t === 'v8-cmd' && m.action === 'melt30') { if (S.mask && active() && typeof S.mask.melt === 'function') { try { S.mask.melt('toggle', 'pad'); } catch (e) { /* one press lost */ } } }
    else if (m.t === 'v8-cmd' && (mslCmd(m) || (m.action === 'eat' && S.mask && active() && mslDefend('eat') > 0))) { /* taken by the gift missiles */ }
    else if (m.t === 'v8-cmd') { if (V8.show && S.mask && active()) { try { V8.show.cmd(m, S.mask.clock()); } catch (e) { /* one press lost */ } } else if (m.action === 'tap' && window.VTShow && window.VTShow.GALAXY_MOVES.includes(m.name)) galaxyKey(m.name); }      // (V9 GALAXY: without the show's brain his galaxy key still comes here)      // (in V9 camera mode the director itself lets the fight and its hand moves through and rests the others)
    // V8: LIVE Link's show state (song on air, its cover, the hype rank, his score). Older than 15 s = not believed.
    else if (m.t === 'v8-show') {
      try{window.RVReviewMoments?.observe(m.s,m.rx)}catch{window.RVReviewMoments?.disconnect()}
      try{window.RVSongHype?.observe(m.s,m.rx)}catch{window.RVSongHype?.flush?.()}
      if (m.s && typeof m.s === 'object' && Number.isFinite(m.rx) && m.rx<=Date.now()+1500 && Date.now()-m.rx<15000) {
        const previous=V8.lastShow?.s;
        window.RVRealCamera?.showContext?.(m.s.context);
        if(m.s.context && m.s.context.state!=='ready'){
          // Unknown is never permission for the boss theme. Local PC/OBS
          // audio can still animate a free set while the website reconnects.
          if(previous?.onAir)stopProgram();
          V8.lastShow=null;
          if(V8.show&&S.mask)V8.show.setShow(null,S.mask.clock());
          return;
        }
        if(previous?.onAir&&(!m.s.onAir||previous.song?.id!==m.s.song?.id||
            previous.context?.serial!==m.s.context?.serial))stopProgram();
        V8.lastShow={s:m.s,rx:m.rx};
        if(reviewPaused())releaseMeter();
        if(SP)SP.show(m.s);
        if(V8.show&&S.mask)V8.show.setShow(m.s,S.mask.clock()-Math.max(0,Date.now()-m.rx)/1000);
      }
    }
    // V9 SHOW OPENING (js/v9-show-page.js): the countdown card, the transform between his real face and the Mask
    else if (m.t === 'show-cmd') { if (SP && S.mask && active() && L.v9Shows('countdown') && !CAM.on) {      // (V9 INTEGRATION: not in camera mode: the card and the transform need the Mask's own picture, which camera mode does not draw)
      try { SP.cmd(m, S.mask, canvas, { neutral: S.neutral, bsNames: W.BS_NAMES }); } catch (e) { /* one press lost */ }
      if ((m.do === 'countdown' || m.do === 'stop') && S.a) { try { apply(); } catch (e) { /* the next message */ } } } }      // DEC 11 (owner): the opening's look hold starts / ends now, not at his next message
    // V8: the hand model's raw result, for the angel / devil puppets (the tracker sends it only while the switch is on)
    else if(m.t==='v8-hands'&&S.mask&&active()&&Array.isArray(m.hands)){
      const aspect=m.w&&m.h?m.w/m.h:.5625,t=S.mask.clock();
      const busy=!!(S.lookHeld||SP?.holdsFace?.()||V8.show?.boss?.phase==='fight'||V8.show?.state?.bs?.phase==='fight');
      let raw=m.hands.slice(0,2);
      if(CAM.on)try{window.RVCameraView?.hands(raw,m.w,m.h);}catch(_){}      // the shot never zooms in so far that a hand is cut
      try{raw=window.RVStageHands?.route?.(raw,aspect,busy,m.at,m.captureClock)??raw;}catch(_){window.RVStageHands?.failed?.();raw=[];}
      const focus=window.RVStageHands?.owns?.();
      // Only the silk renderer receives these joints. Never append a Pose
      // point to the hands passed to gestures, menus, gifts or guests.
      const pose=m.flowPose;
      const flowPose=!busy&&!focus&&S.a?.handFx&&S.a.handPowers?.mode==='flow'&&
        pose?.source==='pose'&&Number.isFinite(m.at)&&Number.isFinite(pose.at)&&
        m.at>=pose.at&&m.at-pose.at<=120&&Array.isArray(pose.wrists)?
        {source:'pose',at:pose.at,handAt:m.at,wrists:pose.wrists.slice(0,2)}:null;
      if(!CAM.on&&(S.cableLook||(HF.on&&HF.of===S.mask)||(GX.gx&&GX.of===S.mask&&GX.gx.wants()))&&typeof S.mask.handsInput==='function'){
        try{S.mask.handsInput(raw,{aspect,at:m.at,flowPose});}catch(_){}
      }
      let list=raw;
      try{if(!focus&&PK())list=PK().hands(raw).slice(0,2);}catch(_){}
      try{V8.show?.hands(list,{aspect,face:V8.nose},t);}catch(_){}
      try{camHands(list,aspect,t,raw,flowPose);}catch(_){}
    }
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
    if (window.RVStage && list?.length) {
      const row=window.RVStage.nameRow();
      list=row===null?null:list.filter(x=>x.kind!=='gift').slice(-1);
      if(list?.length){
        const top='calc(50% - min('+((.5-row)*100).toFixed(3)+'vh, '+((.5-row)*177.77778).toFixed(3)+'vw))';
        if(namesEl.style.top!==top)namesEl.style.top=top;
      }
    }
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
    if(deskAudio && meterActive && (now-S.srcAt>450||now<S.srcAt||reviewPaused()))releaseMeter();
    if (S.src !== 'pc' && S.target) {                      // a level-only source: ease to it, a kick goes in once
      const c = S.cur, t = S.target, k = 0.45;
      c.bass += (t.bass - c.bass) * k; c.mid += (t.mid - c.mid) * k; c.high += (t.high - c.high) * k; c.level += (t.level - c.level) * k; c.beat = t.beat; c.bright = t.bright;
      try { m.audio({ ...c, kick: S.kick, hit: 0 }); } catch (e) { /* the next one */ }
      S.kick = 0;
    }
    window.RVStage?.status(V8.show?.state?.bs,SP?.ownsEvents?.(),V8.show?.boss);
    v8Step(now);                                           // V8: the show steps and feeds the Mask before it draws (V9 camera mode: only its boss fight runs)
    bossMusicTick();                                       // V9: the boss music follows the fight (and his song) at once
    if (CAM.bc) {                                          // V9: the fight on his real face is drawn by camera mode's layer; under a song its sounds are turned down
      try { const bs = CAM.on && V8.show ? V8.show.state.bs : null; CAM.bc.state(bs); CAM.bc.setBars(S.a && S.a.v8 ? S.a.v8.bars || 0 : 0); CAM.bc.hands(CAM.hr && m.clock() - CAM.hrAt < 0.5 ? CAM.hr : null); } catch (e) { /* the next frame */ }
    }
    try { const st = V8.status; if (typeof m.setDuck === 'function') m.setDuck(st && st.song && st.fight ? FIGHT_DUCK : 1); } catch (e) { /* an older mask */ }
    if (S.applied.cam && S.cam && S.cam.on) camCountdown(now);      // V9 SMART CAMERA: straight on while a countdown runs
    let drew = false;
    const compact = drawMaskPose(now);
    { const pk = PK(); if (!compact && pk && !CAM.on && !(SP && SP.holdsFace && SP.holdsFace())) { try { const i = pk.idle(now); if (i) maskFrame(i, null); } catch (e) { /* the Mask holds its last face, as before */ } } }      // DEC 9 SHOW PACK: the tracker lost him for over 0.5 s: the breathing idle face, eased in and out
    if (SP && SP.beforeDraw) { try { SP.beforeDraw(m); } catch (e) { /* his own face then */ } }      // countdown 2.0: the sleeping face goes in (nothing unless it sleeps)
    try {      // V9 FIX, Dec 4 (final review M-1): a theme step that throws is skipped this frame; the Mask still draws
    if (TH) TH.frame(m, now);                              // V9 COLOURS: a theme's 300 ms crossfade steps (nothing when still)
    } catch (e) { /* the theme's next step */ }
    try { drew = m.draw() !== false; S.drawRun = 0; S.remakeRun = 0; } catch (e) { if (drawFailed(e)) return; }      // V9 FREEZE (fix round 2): a throw skips this frame only (it was S.error, and the Mask stayed frozen until it was made again)
    if (drew && SP) { try { SP.afterDraw(m, canvas, { mirror: !!(S.a && S.a.mirror) }); } catch (e) { /* the Mask goes on without the show layer */ } }      // V9 show opening (does nothing until a show-cmd came)
    if (drew && TF) { try { TF.afterMask(m, canvas); } catch (e) { /* a change of face then cuts */ } }      // V9 transforms: the finished picture, while one runs (nothing otherwise)
    if(compact)try{feedCompactMouth(m,drew);}catch(_){
      poseSignal.jaw=null;
      window.RVMochiLive?.compactMouth?.(null);
    }
    if (BGW.want && drew && !S.lookHeld) bgGo(BGW.want, BGW.burn);      // V9 BACKGROUNDS: a background still getting ready comes in once it can draw
    try {      // V9 FIX, Dec 4 (final review M-1): Face's World asking or coming in that throws is skipped this frame; the rest of the frame goes on
    if (drew && !CAM.on && !showBusy() && now - (S.worldAsk || 0) > 3000 && m.worldDue?.()) {
      S.worldAsk=now;
      if(m.switchBackground)m.worldTake(roomOptions());
      else{
        const go=()=>{S.worldAsk=0;if(m===S.mask)m.worldTake();};
        if(SP&&BURN&&S.drawnOnce)SP.swap(go);else go();
      }
    }
    } catch (e) { /* asked again next time */ }
    if (drew) {
      S.draws++; S.fpsN++;
      const privateMask = S.a?.pv && !CAM.on && !S.a.camMode && Boot.ONECLICK &&
        location.origin === 'http://127.0.0.1:8797' && location.pathname === '/avatar.html' &&
        /^[a-f0-9]{64}$/.test(Boot.RUN) && location.search === '?oneclick=1&run=' + Boot.RUN && rigSelected();
      const selectedMask=privateMask&&privateMask===(S.a.maskStyle||'classic');
      standby?.frame(performance.now(), selectedMask ? m.skinMotion?.() : null);
      if(window.RVStage&&CAM.on)cameraFocus();
      try{viewerAudio(m);}catch(_){/* crowd falls back to its idle pose */}
      // Hand effects off: keep the hand lined up with the drawn head, or no Mochi can be reached on a mask.
      if(!CAM.on&&m.headState&&window.RVStageHands?.wantsProjection?.())try{
        window.RVStageHands.plainProjection(m.headState({mirror:false}),canvas.clientWidth||canvas.width,canvas.clientHeight||canvas.height);
      }catch(_){}
      if(!CAM.on && m.headState && (window.RVStage?.target||(window.RVHandSpells?.owns?.()||window.RVSpellRite?.wants?.()))){
        const mirror=!!S.a.mirror;
        const q=m.displayedHead?m.displayedHead({mirror}):m.headState({mirror});
        const seen=q?.ok&&maskVisibleNow()&&!S.lookHeld&&!SP?.holdsFace?.();
        if((window.RVHandSpells?.owns?.()||window.RVSpellRite?.wants?.())){
          window.RVSpellStage?.anchor?.(seen?window.RVSpellAnchor?.mask(q,canvas):null);
        }
        if(seen&&window.RVStage?.target){
          const w=canvas.clientWidth||canvas.width,h=canvas.clientHeight||canvas.height,unit=Math.min(w/720,h/1280);
          if(unit>0){
            const x=360+(q.x-w/2)/unit,y=640+(q.y-h/2)/unit,r=q.scale/unit;
            window.RVStage.target(x,y,1.15*r,1.26*r,y-(S.a.maskStyle==='hatter'?2.25:1.5)*r);
          }
        }
      }
      if (!S.drawnOnce) { S.drawnOnce = true; S.firstDrawAt = performance.now(); canvas.style.display = active() ? 'block' : 'none'; if (hudEl) hudEl.style.display = active() && V8.on ? 'block' : 'none'; }
      S.halfMade = active() && !CAM.on && !wholeLook(m);      // (behind the emblem only)
      if (active()) CAM.on && coverCheck(), S.halfMade || window.RVStageHold?.drew?.(CAM.on ? 'cam' : 'mask:' + (S.a?.maskStyle || 'classic'), () => CAM.on ? [PHONEBG.el && { canvas: PHONEBG.el }, { canvas: camEl }] : [{ canvas, mirror: !!S.a.mirror }]);
      if (active() && !CAM.on && maskVisibleNow()) window.VTShowAny?.host?.('mask:' + (S.a?.maskStyle || 'classic'), canvas, !!S.a?.mirror);      // the opening countdown's ring (never the camera)
      // V8: the 2D layer (never flipped; with Mirror on, what rides on the Mask's picture has its x flipped to follow)
      if (V8.hud) { try { const b = performance.now(),baseHud=m.hud();
        // One rank graphic even when the host wears a Mask. The material
        // on the Mask continues to use its own saved Hype look.
        const hud=baseHud?.hype&&window.RVSongHype?.native()?{...baseHud,hype:null}:baseHud;
        const story=!!(hud?.vote||hud?.score||hud?.verdict||hud?.eating||hud?.chewing);
        window.RVStage?.occupy?.('hud',V8.on&&!CAM.on&&(story||hud?.hype?.upAge<2.8||hud?.hype?.plusAge<1.6),!story);
        V8.hud.draw(hud, { mirror: !!(S.a && S.a.mirror), barsY: S.a && S.a.v8 ? S.a.v8.bars || 0 : 0 }); V8.hudMs = (V8.hudMs || 0) + (performance.now() - b - (V8.hudMs || 0)) * 0.05; } catch (e) { /* the next frame */ } }
      // V7: the small picture for the VTuber window (only while it asks for it)
      const presentation=standby?.status();
      if (S.a && S.a.pv && S.drawnOnce && active() &&
          (!standby||presentation.moving||(selectedMask&&presentation.presenting&&standby.freshCapture?.()))) {
        const ref=S.mask,selection=S.a,valid=d=>{
          if(!active()||S.mask!==ref||S.a!==selection||!S.a.pv)return;
          Boot.send({t:'avatar-ack',ready:true,on:true,character:S.a.character,mask:window.VTMaskPage.status(),fps:S.fps,w:canvas.width,h:canvas.height,at:Date.now(),pv:d});
        };
        const layers=CAM.on?[{bg:'transparent'},{canvas:camEl}]:[{canvas,mirror:!!S.a.mirror}];
        if(CAM.on){const power=CAM.fc?.powersCanvas?.();if(power)layers.push({canvas:power,mirror:false});}
        if(!CAM.on&&V8.hud&&hudEl)layers.push({canvas:hudEl,mirror:false});
        layers.push(...giftLayers());
        // Each provider checks its private renderer and excludes real guests.
        // The transparent monitor layer never includes raw phone pixels.
        const performer=CAM.on?'camera':'mask';
        const prop=window.RVMochiLive?.fittedPicture?.(performer)||window.RVMochiLive?.testPicture?.(performer);
        if(prop)layers.push({canvas:prop,mirror:false});
        // Registration marks belong to this host-only still. Never draw on
        // camEl or include raw camera pixels in the picture sent to Show.
        if(CAM.on) {
          const plate = CAM.c?.alignPlate?.(m.clock(),Stage.PV?.w,Stage.PV?.h);
          if(plate)layers.push({canvas:plate,mirror:false});
        }
        // STAGE (Dec 18): the desk monitor (local port only) also gets his phone camera under the effects while this
        // page is really drawing it; `layers` (the relay's small picture) stays without camera pixels.
        const opening=window.VTShowAny?.layer?.();if(opening)layers.push(opening);
        const d=Stage.picture(layers,now,valid,window.RVPortraitMonitor?{id:CAM.on?'camera':'mask',layers:CAM.on&&PHONEBG.live&&PHONEBG.el&&Stage.privateLayers?Stage.privateLayers(layers,PHONEBG.el):null}:null);if(d)valid(d);
      }
      if (S.newFaceAt) { const d = epoch() - S.newFaceAt; S.lat.push(d); if (S.lat.length > 600) S.lat.splice(0, 300); if (S.log && S.log.draws.length < 20000) S.log.draws.push([S.newFaceAt, epoch()]); S.newFaceAt = 0; }
    }
    if (drew) galaxyWarm(m, now);                          // (galaxy fix 1, I4: between frames, never in one)
    if (CAM.bc) { try { const cu = CAM.bc.takeCues(); if (cu.length) m.cues(cu); } catch (e) { /* silent */ } }      // V9: the sounds of the fight on his face
    window.RVGroupStage?.fight(CAM.on && S.a?.groupCam === true && !!V8.show?.state?.bs?.phase && V8.show.state.bs.phase !== 'idle');
    camFade(m);                                            // V9 camera mode: the Mask's canvas fades out / in with the change
    try { worldBeam(m, drew); } catch (e) { /* the Mask goes on without the beam */ }
    if (fmLive) { try {
      const p = compact && poseSignal.moves;
      fmLive.frame(drew && !CAM.on, p && p.moveOwner === moveOwner() && maskVisibleNow() ? p : null);
    } catch (e) { /* the Mask goes on without its face moves */ } }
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
  // new one can draw. The original worlds use their five-second fallback.
  // A venue keeps the previous picture until the whole stage is ready.
  const BGW = { want: null, burn: false, at: 0, warned: false, failed: null, serial:0 };
  function maskVenue(st) {
    const id=S.a?.maskBg;
    if(!active()||S.a.camMode||!L.VENUES.includes(id))return null;
    const status=window.VTWorld3D?.host?.venueStatus?.(id);
    const change=S.mask?.backgroundStatus?.();
    if(S.error||!status||BGW.failed===id||change?.failed===id||status.state==='failed')return {id,state:'failed',listening:false};
    if(S.lookHeld||BGW.want===id||change?.pending===id||change?.from||st?.background!==id)return {id,state:'loading',listening:false};
    return status;
  }
  function bgGo(to, burn) {
    const serial=++BGW.serial;
    const m = S.mask; if (!m) return;
    if(typeof m.switchBackground==='function'){
      BGW.want=BGW.failed=null;
      try{if(!m.switchBackground(to,roomOptions()))BGW.failed=to;}
      catch(e){BGW.failed=to;}
      return;
    }
    // Older masks keep their show-pack artwork, with no late callback
    // allowed to override a more recent room choice.
    const apply=()=>{if(serial===BGW.serial&&m===S.mask&&!S.lookHeld)m.setBackground(to);};
    let st = 'ready';
    try { if (typeof m.bgState === 'function') st = m.bgState(to); } catch (e) { st = 'fail'; }
    BGW.failed=null;
    if (st === 'fail') { BGW.failed=to; BGW.want = null; if (!BGW.warned) { BGW.warned = true; console.warn('mask: the background', to, 'cannot show; the one that is on stays'); } return; }
    if (st === 'wait') {
      if (BGW.want !== to) { BGW.want = to; BGW.burn = burn; BGW.at = performance.now(); }
      // A missing poster or half-built scene can never replace the picture.
      if(performance.now()-BGW.at<(/3d$/.test(to)?45000:15000))return;
      BGW.failed=to;BGW.want=null;return;
    }
    BGW.want = null;
    try {      // V9 FIX, Dec 4 (final review M-1): a background that throws as it is set is skipped; the one that is on stays
    const pk = typeof PK === 'function' ? PK() : null;
    if (pk && !CAM.on && burn && S.drawnOnce && pk.swap(apply, null, to)) { /* DEC 9 SHOW PACK: behind an iris / shatter / streak, on the beat (never a cut) */ }
    else if (SP && BURN && !CAM.on && burn && S.drawnOnce) SP.swap(apply); else apply();      // never over his camera (camera mode: V9 FREEZE fix round 1's rule)
    } catch (e) { /* the background that is on stays */ }
  }
  /** the show layer is busy (a countdown, the card or a face-to-face transform): Face's World waits */
  function showBusy() { try { const s = SP && SP.status ? SP.status() : null; return !!(s && (s.state !== 'off' || s.running)); } catch (e) { return false; } }
  /** what the beat shuffle may change the background to: the original seven only, the newer ones are his own picks (Ruling R30) */
  function shuffleBgs() { const all = L.MASK_BACKGROUNDS.concat(L.MASK_WORLDS || []), own = bgNames(); return (own ? own.filter((n) => all.includes(n)) : all).filter((n) => !['black', 'face-world', 'helix3d', 'subway3d', 'fractal3d', 'drive3d', 'foundry3d', 'willow3d', 'echo3d'].includes(n)); }      // DEC 11 owner (repetitive shuffle): every background and world the Mask offers, but black, face-world and the 3D worlds (a rebuild on each visit: pick-only)
  /** the backgrounds this mask offers, from its own list (stats().backgrounds); null = an older mask that does not say */
  function bgNames() {
    let list = null;
    try { const st = S.mask ? S.mask.stats() : null; list = st && st.backgrounds; } catch (e) { list = null; }
    return Array.isArray(list) && list.length ? list.filter((n) => typeof n === 'string' && /^[a-z0-9-]{1,24}$/.test(n)).slice(0, 40) : null;      // (V9 BACKGROUNDS: 15 now; SCENE BACKGROUNDS: 22; DEC 9 INT: 27 with the four Dec 9 worlds, so up to 40 (it was 24: Leviathan Sea, Helix Tunnel and Code Hallway fell off the list the window is told, and off its pickers))
  }
  const q = (list, p) => { if (!list.length) return null; const s = list.slice().sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] * 10) / 10; };
  window.VTMaskPage = {
    isMirrored:()=>!!S.a?.mirror,
    flipped:()=>active()&&!S.a.camMode&&!!S.a.mirror,
    // (flipped: this canvas is turned by CSS, so what draws letters into it turns them back)
    lostShowFeed(){
      V8.lastShow=null;
      if(V8.show&&S.mask)V8.show.setShow(null,S.mask.clock());
      stopProgram();
    },
    roomQuestionBusy:()=>!!(active()&&V8.on&&(V8.show?.votes?.active||V8.show?.state?.sn?.ask||
      V8.show?.state?.sn?.move?.state==='pending'||SP?.ownsEvents?.())),
    watchHeroSound(fn) { heroSound = typeof fn === 'function' ? fn : null; },
    heroAudioHeld() {
      const now = performance.now();
      return now < ownSoundUntil || bossHeard(now) || !!SP?.musicOwns?.() || reviewPaused();
    },
    // Also available with the Mask renderer parked. Both native and Mask
    // venues consume the same PC / OBS decision for this particular source.
    venueProgram:src=>program.src===src&&!program.muted&&programLive(performance.now()),
    venueHold:()=>program.muted&&programLive(performance.now()),
    showPack: { mask: () => (S.mask && active() ? S.mask : null), cam: () => CAM.on, world: () => (S.a && S.a.maskBg) || '' },      // DEC 9 SHOW PACK: what js/showpack/page.js needs of this page
    /** is the Mask still being made, or made and not drawn yet? */
    busy: () => !!(S.making || S.mask && !S.drawnOnce && !S.error || active() && WHOLE?.waiting(performance.now())),
    /** a look that would not come up is made from nothing, on a new canvas (js/host28/stage-hold.js, Try again on the desk) */
    again() { S.tries = 0; S.retryAt = 0; if (S.making) return; drop(); if (S.a?.mask) make(); },
    /** what the avatar page tells the app about the Mask once a second (inside its avatar-ack) */
    status() {
      let st = null;
      const guard = (f) => { try { return f(); } catch (e) { return null; } };      // V9 FIX, Dec 4 (final review M-3): one part of the answer that throws is left out, never the whole answer
      try { st = S.mask ? S.mask.stats() : null; } catch (e) { st = null; }
      const venue=guard(()=>maskVenue(st));
      const cardStatus=window.RVReviewMoments?.status();
      return {
        ...(venue?{venue}:{}),...(cardStatus?{reviewMoment:cardStatus}:{}),
        ...(standby?{prepare:standby.status()}:{}),
        ...guard(()=>window.RVStageHands?.feedback?.()),
        ...(window.rv27Trace ? {rv27:window.rv27Trace.packet()} : {}),
        ...lateLook(),
        stageLook:selectedPicture(),ok: !!S.mask && !S.error, error: S.error || (S.mask ? '' : S.making ? 'loading' : ''), drawn: S.drawnOnce, faceHz: S.faceHz, sound: S.src, faceMoves: fmLive ? fmLive.stats() : null, crowd: 0, prewarm: PW3 ? PW3.status() : null, giftCapped: GC.capped, styleStats: guard(() => (S.mask && typeof S.mask.styleStats === 'function' ? S.mask.styleStats() : null)), framesIn: S.frames, facesOk: S.faces, compactFaces: poseSignal.count,
        ...(S.drawErrs || S.frameErrs ? { drawErr: S.drawErr || '', drawErrs: S.drawErrs || 0, remakes: S.remakes || 0, frameErrs: S.frameErrs || 0, ...((S.remakeRun || 0) >= 3 ? { ok: false, error: 'the Mask keeps failing to draw: ' + String(S.drawErr).slice(0, 120) } : null) } : null),      // V9 FREEZE (fix round 2): throws inside a frame, counted; three remakes that did not help = the Mask cannot draw
        mode: st ? st.mode : '', bg: st ? st.background : '', rest: st ? st.neutral : 'none', drawMs: st ? Math.round(st.drawMs * 100) / 100 : 0, coreMs: st ? Math.round(st.coreMs * 100) / 100 : 0,
        w: canvas.width, h: canvas.height, lagMs: q(S.lat, 0.5), events: S.events,
        viz: vizNames(), bgs: bgNames(),
        // V7: what shows right now (shuffle may have changed it), and the shuffle's own state
        theme: TH ? TH.status() : null,                    // V9 COLOURS: the theme that is on, the strobe and how many flashes it made
        hype: S.mask && typeof S.mask.hypeStyle === 'function' ? S.mask.hypeStyle() : 'classic',      // V9 HYPE: the look that is really drawing (classic when the asked one could not start)
        vizNow: st ? st.visualizer : '', colour: st ? st.colour || '' : '', place: st && st.place ? [st.place.zoom, st.place.x, st.place.y] : null,
        ...(SP ? { show: SP.status() } : null),
        ...(window.VTShowAny ? { showAny: window.VTShowAny.status() } : null),      // Dec 18: the countdown for every host (js/v9-show-any.js), also when it took the Mask's over
        // V9 GIFT MISSILES: the switch and the volume as this page has them (the window sends them again when they differ), and what it is doing
        missiles: guard(giftStatus),
        ...guard(() => ({      // V9 FIX, Dec 4 (final review M-3): the melt's state
        ...(S.mask && typeof S.mask.meltState === 'function' ? { melt: S.mask.meltState() } : null),      // V9 MELT: is one on, the seconds left, can this look melt (the deck lights or greys its pad)
        })),
        ...(SG && SG.status && SG.status() ? { sign: SG.status() } : null),      // V9 show sign + live overlay: what the layer is doing (not there while both are off)
        ...guard(() => ({      // V9 FIX, Dec 4 (final review M-3): the roll call's state
          hereFeedback:greetingStatus(),mochi:window.RVMochiLive?.status?.(),cameraFx:window.RVRealCamera?.status?.(),
          ...(CAM.on ? { shot: { ...window.RVCameraView?.status?.(), drawn: window.__phoneBg?.()?.drawn || 0, ...(deskCam ? { camera: window.RVCameraSource?.status?.() } : null) } } : null),
        ...(RC.layer && RC.layer.status() ? { rollcall: RC.layer.status() } : null),      // V9 roll call: the board is up (the deck greys its button)
        })),
        ...(SH.sh ? { shuffle: SH.amount, look: { ...look }, changes: SH.changes, bpm: SH.sh.beat && SH.sh.beat.locked ? Math.round(SH.sh.beat.bpm) : 0 } : null),
        // V8: what the puppet show is doing (cooldowns, the fight, the vote, why a button is grey), for the VTuber window
        ...(GX.gx && GX.of === S.mask ? { galaxy: GX.gx.state() } : null),      // V9 GALAXY: its form, where it is, whether he holds it
        ...(CAM.c ? { cam: { on: CAM.on, ...(st && st.camera ? { k: Math.round(st.camera.k * 100) / 100, ms: Math.round(st.camera.ms * 100) / 100, align: st.camera.align } : null) } } : null),      // V9 camera mode
        ...(V8.show && V8.status ? { v8: { ...V8.status, theme:musicState(), counts: undefined, ms: Math.round(((V8.costMs || 0) + (V8.hudMs || 0)) * 100) / 100, pics: [V8.picsOk || 0, V8.picsBad || 0] } } : null),
      };
    },
    roomSignals:()=>({...lateLook(),...(window.RVReviewMoments?.status()?{reviewMoment:window.RVReviewMoments.status()}:{}),hostGuests:window.RVHostGuests?.status?.(),costume:window.RVHostExtras?.status?.(),
      rollcall:RC.layer?.status?.()||null,hereFeedback:greetingStatus(),missiles:giftStatus(),
      cameraFx:window.RVRealCamera?.status?.(),mochi:window.RVMochiLive?.status?.()}),
    fps: () => S.fps,
    /** V9 GIFT MISSILES: the boss fight's taps defend against the gift missiles ('swat' | 'blast' | 'laser' | 'eat'); how many it took */
    missileDefend: (kind) => (S.mask && active() ? mslDefend(String(kind || '')) : 0),
    /** V9 show sign: what the 2D layer is about to draw (the vote, the fight, the eat, the rank banner), so the sign can step aside; null without the puppet show's stage */
    hud: () => { try { return S.mask && V8.on ? S.mask.hud() : null; } catch (e) { return null; } },
    /** V9 GIFT MISSILES, for the proof tools only (tools/v9-missiles-check.mjs): its state, and making / stepping it by hand */
    giftTaken:e=>giftTaken.has(e),giftLayers,
    heroGifts(){if(S.a?.on&&!S.a.mask&&MS.logic&&window.RVStage)try{mslFrame(performance.now());}catch(e){mslErr(e);}},
    mslDebug: { MS, make: (o) => mslMake(o), frame: (now) => mslFrame(now), hide: () => mslHide() },
    /** for the proof tools only */
    debug: { S, q, SH, look, V8, CAM, BMS, startLog() { S.log = { faces: [], draws: [], shuffles: [] }; }, takeLog() { const l = S.log; S.log = null; return l; }, get mask() { return S.mask; }, get canvas() { return canvas; } },
  };
  // the Mask answers the app by itself once a second (it does not wait for the heroes' big 3D files)
  let normalAck=0;
  setInterval(() => {
    const a = S.a;
    if (!a || !a.mask || Boot.MANUAL) return;
    // 5 Hz only during a short fit. The regular show heartbeat stays at 1 Hz.
    const fast=!!a.faceRestAt&&Date.now()-a.faceRestAt<4100;
    if(!fast&&performance.now()-normalAck<965)return;
    normalAck=performance.now();
    Boot.send({ t: 'avatar-ack', ready: true, on: a.on, character: a.character, mask: window.VTMaskPage.status(), fps: S.fps, w: canvas.width, h: canvas.height, at: Date.now() });
  }, 200);
  S.a = Boot.shown || Boot.initial;
  window.RVHostExtras?.configure?.(S.a);
  if(Boot.latest?.('avatar'))window.RVStage?.avatar(Boot.latest('avatar'));
  // 19 Dec sweep 2 (E7a): the kept avatar message also carries the deck's roll-call switch. Honour an Off roll call on a
  // reload exactly as the live handler does (onAny 'avatar'), so no board or toast comes back before the next message.
  { const k=Boot.latest?.('avatar'); if(k){ RC.off=k.rollcall===false; if(RC.layer)RC.layer.off(RC.off); } }
  const latestPlay=Boot.latest?.('v8-show');
  if(latestPlay)try{window.RVSongHype?.observe(latestPlay.s,latestPlay.rx)}catch{};
  apply();
  if (active()) loop();
})();
