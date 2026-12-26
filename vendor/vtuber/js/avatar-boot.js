// avatar.html, first script: runs BEFORE the 3D library and the models load, so the camera is covered at once.
//   1. Reads the state this page last showed (kept in this browser's own storage) and paints its background, or a
//      plain dark cover, straight away.
//   2. Opens the WebSocket at once; the server replays the newest `avatar` message and that overrules step 1.
// While the models are still loading and the avatar is ON, the background (or the dark cover, when the background is
// "transparent") hides the camera; js/avatar.js takes over the messages as soon as it runs, and drops the cover when
// the first avatar frame has been drawn.
(function () {
  'use strict';
  const L = window.VTLogic;
  const params = new URLSearchParams(location.search);
  const MANUAL = params.has('manual');
  // ?oneclick=1 (the source the one-click app adds to OBS): when the app is gone (closed or crashed) the avatar hides by
  // itself after a moment, so his camera shows again even if OBS still shows this source
  const ONECLICK = params.get('oneclick') === '1';
  // &run=<stamp>: new on every start of the app, so OBS loads this page again each time (a page OBS tried to load
  // before the app was running never retries by itself). The app only takes answers carrying the stamp of its own run.
  const RUN = ONECLICK ? (params.get('run') || '') : '';
  // Only the local Picture window owns the whole OBS image. The older
  // browser overlay must still turn transparent to expose the source below it.
  const localPicture = !MANUAL && ONECLICK && location.origin==='http://127.0.0.1:8797' &&
    location.pathname==='/avatar.html' && /^[a-f0-9]{64}$/.test(RUN);
  const standby=localPicture?document.getElementById('rvRelayStandby'):null;
  const modelCard=localPicture?document.getElementById('rvModelStandby'):null;
  // A camera or mask owns its own standby. Never wash out a legacy
  // transparent OBS source, or use a model card as evidence of live pixels.
  function modelCover(active, selection=shownFor) {
    if(!modelCard)return;
    const show=!!(active&&selection?.on&&!selection.mask&&!selection.camMode);
    if(modelCard.hidden===show)modelCard.hidden=!show;
  }
  let liveSelection=false;
  const GONE_MS = 2000;
  const bgEl = document.getElementById('bg');
  const STORE = 'vt-avatar-last';
  const HINT_MAX_AGE_MS = 6 * 3600 * 1000;   // a remembered ON only counts for the same show, not the next day
  const SILENT_SERVER_MS = 2500;             // connected, but the server has no state at all: a fresh start = OFF

  let cover = true;          // models not drawn yet
  let shownFor = null;       // the avatar state the background was painted for
  let lastSaved = '', lastSavedAt = 0;

  function paint(a) {
    shownFor = a;
    if(cover||!a?.on||a.mask||a.camMode)modelCover(cover);
    const on = !!(a && a.on), bg = a ? a.bg : 'transparent';
    bgEl.className = '';
    bgEl.style.backgroundImage = ''; bgEl.style.backgroundPosition = ''; bgEl.style.backgroundSize = '';
    if (!on) { bgEl.style.display = 'none'; return; }
    if (a.mask) { bgEl.style.display = 'none'; return; }   // the Mask: nothing but its own canvas, and that only once it has drawn (js/mask-page.js)
    if (bg === 'transparent') {
      // nothing behind the avatar by choice; until the avatar itself is on screen a dark cover stands in
      if (cover) { bgEl.style.display = 'block'; bgEl.classList.add('cover'); } else bgEl.style.display = 'none';
      return;
    }
    bgEl.style.display = 'block';
    if (bg === 'green') bgEl.classList.add('green');
    else if (bg === 'black') bgEl.classList.add('black');
    else if (window.VTLogic?.VENUES?.includes(bg)) { bgEl.classList.add('cover'); bgEl.style.backgroundImage='linear-gradient(#0e060a44,#0e060a44),url("assets/ui/thumbs/bg-'+bg+'.webp")'; bgEl.style.backgroundSize='cover'; bgEl.style.backgroundPosition='center'; }
    else if (bg.startsWith('preset:')) {
      bgEl.classList.add('preset');
      bgEl.style.backgroundImage = 'url("assets/bg/' + bg.slice(7) + '.webp")';
    }
  }
  function remember(a) {
    const text = JSON.stringify(a), now = Date.now();
    if (text === lastSaved && now - lastSavedAt < 30000) return;
    lastSaved = text; lastSavedAt = now;
    try { localStorage.setItem(STORE, JSON.stringify({ at: now, avatar: a })); } catch (e) { /* storage blocked: no memory, the server still answers */ }
  }

  // ---- 1. the starting state: the address (?on=1...) when given, else what this page last showed
  let initial = null, fromHint = false;
  if (params.has('on') || MANUAL) {
    initial = L.readAvatarMessage({
      t: 'avatar', on: params.get('on') === '1', character: params.get('character'), bg: params.get('bg') || 'transparent',
      face: params.get('face') || 'auto', faceHoldMs: 0, mirror: params.get('mirror') === '1', zoom: params.get('zoom'),
    });
  } else {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (saved && saved.avatar && Date.now() - saved.at < HINT_MAX_AGE_MS) { initial = L.readAvatarMessage(saved.avatar); fromHint = !!initial; }
    } catch (e) { /* no memory */ }
  }
  if (!initial) initial = L.readAvatarMessage({ t: 'avatar', on: false });
  if (initial.face !== 'auto' && fromHint) initial.face = 'auto';   // a picked face is not carried over a reload
  paint(initial);
  const paintedAt = performance.now();

  // ---- 2. the socket (not in ?manual=1, where a capture script feeds the page)
  const cast = window.RVCast;
  let keepCovered = false, coveredBg = 'black';   // coveredBg: the background the cast fallback was painted on (3.1: the venue stays)
  let socket = null, retry = null, handler = null, silentTimer = null, gotAvatar = false, goneTimer = null;
  function appGone() {
    goneTimer = null;
    const a = (localPicture && kept.avatar) || shownFor || initial;
    if(localPicture && liveSelection && a?.on){
      // Cast.drop has already removed leased art. A basic hero can safely
      // idle with the host sign. Camera and mask imagery must be cleared.
      if(!a.mask && !a.camMode && ['ryo','melanie'].includes(a.character))return;
      if(standby)standby.hidden=false;
      deliver({...a,t:'avatar',on:false,face:'auto',faceHoldMs:0});
      return;
    }
    if (!keepCovered && a && a.on) { const off = { ...a, on: false, face: 'auto', faceHoldMs: 0 }; route(off); }
  }
  /** the Mask's page hears every message first; whatever happens in there, the heroes' path below still runs */
  function tell(m) { if (boot.onAny) { try { boot.onAny(m); } catch (err) { /* the Mask's business */ } } }
  /** V9 TRANSFORMS (js/v9/face-tf-page.js): a change of face may wait for its transform; every other message goes on at once */
  function deliver(m) { m = cast?.safe(m) || m; window.RVStageHold?.heard?.(m); tell(m); onMessage(m); }
  // A change of look is covered first (js/host28/stage-hold.js), so nobody sees it load.
  function route(m) { m = cast?.safe(m) || m; if (!window.RVStageHold?.take?.(m, change)) change(m); }
  function change(m) { m = cast?.safe(m) || m; if (boot.gate) { try { if (boot.gate(m, deliver)) return; } catch (err) { /* delivered below */ } } deliver(m); }
  const waiting = [];
  // V9 COLOURS: the newest message of a kind a later file of this page reads; the relay replays it the moment the socket opens,
  // which can be before that file is in (js/v9-theme-page.js takes the colour theme from here on its first frame)
  const kept = Object.create(null), KEEP = new Set(['v9-theme','v8-show']);
  function onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (KEEP.has(msg.t)) kept[msg.t] = msg.t==='v8-show'&&msg.s?.moments?{...msg,s:{...msg.s,moments:undefined}}:msg;
    if (msg.t === 'avatar') {
      const a = L.readAvatarMessage(msg);
      if (!a) return;
      kept.avatar = msg;      // V9 PACK, Dec 3: the newest avatar message as it came (Boot.latest('avatar')): a later file reads it again (js/v9-sign-layer.js: the sign's fields need js/v9-sign.js)
      gotAvatar = true;
      if (!boot.firstStateAt) boot.firstStateAt = performance.now();
      if (!handler) paint(a);          // before avatar.js runs; afterwards it paints through VTBoot.paint itself
      remember(a);
    }
    if (handler) handler(msg);
    else if (msg.t === 'avatar') { waiting.length = 0; waiting.push(msg); }
  }
  function connect() {
    retry = null;
    // bin=1: this page also takes the tracker's raw face results (binary), for the Mask
    const where = '/ws?bin=1' + (ONECLICK ? '&oneclick=1&run=' + encodeURIComponent(RUN) : '');
    try { socket = new WebSocket('ws://' + location.host + where); } catch (e) { socket = null; cast?.drop(); retry = setTimeout(connect, 1500); return; }
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => {
      if(!localPicture){clearTimeout(goneTimer); goneTimer = null;}
      // the app hears at once that this page is alive (the first avatar-ack only comes once the models are drawn)
      if (ONECLICK) boot.send({ t: 'avatar-hello' });
      // The server replays its newest state in the first milliseconds. Nothing at all for a while = a freshly started
      // server that nobody has switched on yet: a remembered ON from before no longer holds.
      clearTimeout(silentTimer);
      silentTimer = setTimeout(() => { if (!gotAvatar && fromHint) { const off = { ...initial, t: 'avatar', on: false }; route(off); } }, SILENT_SERVER_MS);
    };
    socket.onmessage = e => {
      if (typeof e.data !== 'string') {
        if (boot.onBinary) { try { boot.onBinary(e.data); } catch { /* Mask */ } }
        return;
      }
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m?.t === 'cast-session') { cast?.accept(m); return; }
      if(localPicture && m?.t==='avatar' && typeof m.on==='boolean'){
        clearTimeout(goneTimer);goneTimer=null;liveSelection=m.on;
        if(standby)standby.hidden=true;
      }
      if (m?.t === 'avatar' && (!m.on || m.mask || m.character !== 'ryo' || m.bg !== coveredBg)) keepCovered = false;
      route(m);
    };
    socket.onclose = () => {
      socket = null; clearTimeout(silentTimer); cast?.drop();
      // A lost picture socket can miss room changes and opt-outs. Only a
      // fresh room roster can repopulate it. TikTok reconnects use their
      // own hold/recheck and do not close this local picture connection.
      if(localPicture)try{window.RVMochiLive?.receive?.({reset:true});}catch{}
      delete kept['v8-show'];
      // A stale layer must not strand the picture before its reconnect timer.
      if (!retry) retry = setTimeout(connect, 1000);
      try{window.RVTimerStage?.disconnected();}catch{}
      try{window.RVReviewMoments?.lost();}catch{}     // what an artist was given waits for the line
      try { window.RVHostExtras?.stopCostumePreview?.(); } catch { /* still reconnect */ }
      try{window.RVSongHype?.disconnect?.();window.VTMaskPage?.lostShowFeed?.()}catch{ /* reconnect regardless */ }
      const prior=kept.avatar||shownFor;
      if(localPicture && liveSelection && (prior?.mask||prior?.camMode)){
        clearTimeout(goneTimer);appGone();
      }else if (ONECLICK && !goneTimer) goneTimer = setTimeout(appGone, GONE_MS);
    };
    socket.onerror = () => { try { socket && socket.close(); } catch (e) { /* closing */ } };
  }

  const boot = window.VTBoot = {
    MANUAL, ONECLICK, RUN, initial, fromHint, paintedAt, firstStateAt: 0, coverGoneAt: 0,
    onBinary: null, onAny: null,   // js/mask-page.js: the raw face results, and every message (it runs before the 3D files are in)
    gate: null, route,             // V9 TRANSFORMS: gate(m, deliver) -> true = it delivers m itself (now or after its transform); route = a message as if it came from the socket (tools)
    paint, modelCover,
    /** V9 COLOURS: the newest message of a kept kind ('v9-theme'), or null */
    latest(t) { return kept[t] || null; },
    /** js/avatar.js: from now on every message goes to `fn` (the newest `avatar` that arrived meanwhile first). */
    take(fn) { handler = fn; for (const m of waiting.splice(0)) fn(m); },
    send(obj) {
      if (!socket||socket.readyState!==1)return;
      if(obj?.t==='avatar-ack'&&window.RVSongHype?.linkedRoom){
        obj={...obj,clockLinked:window.RVSongHype.linkedRoom()};
      }
      socket.send(JSON.stringify(ONECLICK ? { ...obj, run: RUN } : obj));
    },
    /** The avatar itself is on screen (or the page is OFF): the stand-in cover is no longer needed. */
    uncover() { if (!cover) return; cover = false; modelCover(false); boot.coverGoneAt = performance.now(); paint(shownFor); },
    get covered() { return cover; },
    /** the newest avatar state this page has painted for (js/mask-page.js starts from it) */
    get shown() { return shownFor; },
  };
  cast?.subscribe((files,lost) => {
    if (!lost.length) return;
    const prior = kept.avatar || shownFor || initial;
    const blocked = lost.includes(prior.mask ? prior.maskStyle : prior.character);
    // Discard captured transition images and queued looks before drawing
    // the fallback. A change in an unrelated permission leaves the host alone.
    let transient = false, override = false;
    try { transient = boot.cancelCast?.(lost) === true; } catch {}
    try { override = boot.restrictedOverride?.(lost) === true; } catch {}
    if (!blocked && !transient && !override) return;
    const next = cast.fallback(prior);
    keepCovered = next.on === true; coveredBg = next.bg;
    paint(next);
    try { boot.resetCast?.(next); } catch { /* still replace the picture */ }
    deliver(next);
  });
  if (!MANUAL) connect();
})();
