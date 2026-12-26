'use strict';

// One real website session per paired control window. No account import,
// page scripting API, API token or OBS/portrait surface.
const { randomBytes, createHash } = require('node:crypto');
const { createSiteSignIn } = require('./site-signin');
const SITE = 'https://reactivvibeai.com';
// Off switch: false = the song's own player is never asked, and the desk knows only the website's older note.
const ASK_PLAYER = true;
const TABS = new Set(['live', 'queue']);
const SPOTLIGHT = 'spotlight-crate';
const address = (tab,crate=false) => TABS.has(tab) ? SITE + '/admin?tab=' + tab + '&subtab=' + tab +
  (crate && tab==='live' ? '#spotlight-crate' : '') : null;
const signIn = (tab,crate=false) => SITE + '/login?redirect=' + encodeURIComponent(address(tab,crate).slice(SITE.length));

// The site lays its host console out in three columns from this width. The pane zooms out to fit it.
const FIT_WIDTH = 1300, FIT_FLOOR = 0.5;
const fitZoom = width => Number.isFinite(width) && width > 0
  ? Math.round(Math.max(FIT_FLOOR, Math.min(1, width / FIT_WIDTH)) * 1000) / 1000 : 1;

// A host signs in once: the website's own sign-in is kept on this PC, one place per host account, until the PC is
// unpaired (forgetSite). Without a host there is no such place, and everything is thrown away when the board closes.
const partitionFor = host => typeof host === 'string' && host
  ? 'persist:review-' + createHash('sha256').update('rv-review-site-v1:' + host.toLowerCase()).digest('hex').slice(0,32) : null;
async function forgetSite(session, host) {
  const name = partitionFor(host);
  if (!name) return;
  const kept = session.fromPartition(name, {cache:false});
  await kept.closeAllConnections().catch(() => {});
  await kept.clearStorageData().catch(() => {});
}
// Google's sign-in, as the website starts it. It cannot run in here: site-signin.js takes it to the normal browser.
const GOOGLE = new Set(['accounts.google.com', 'oauth.lovable.app']);
function googleURL(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
      (GOOGLE.has(u.hostname) || u.origin === SITE && /^\/~oauth(?:\/|$)/.test(u.pathname));
  } catch { return false; }
}
const SIGN_IN_PAGE = '/live-link/sign-in';
const SIGN_IN_NOTE = 'Press Continue with Google. Your browser opens for that step, then you come back here. Or use your host email and password.';
const BROWSER_NOTE = 'Your browser is opening (it can take a moment). Finish signing in there, then come back here.';

// Links the site opens in a new window go to the host's own browser, never an in-app window.
// The site's own origin, plus the exact hosts a submitted track normally lives on. Nothing else.
const OUTSIDE = new Set(['suno.com', 'www.suno.com', 'soundcloud.com', 'www.soundcloud.com', 'on.soundcloud.com',
  'youtube.com', 'www.youtube.com', 'music.youtube.com', 'youtu.be', 'open.spotify.com', 'music.apple.com', 'bandcamp.com']);
function outsideURL(value) {
  try {
    if (typeof value !== 'string' || value.length > 2048) return null;
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
    return u.origin === SITE || OUTSIDE.has(u.hostname) ? u : null;
  } catch { return null; }
}
// Where the site itself plays a song in a second window (the game preview).
const playsSong = u => u.origin === SITE && /^\/(?:game|play)(?:\/|$)/.test(u.pathname);
// The host console itself (and its sign-in) always opens inside the pane, never in the default browser.
const boardURL = u => u.origin === SITE && /^\/(?:admin|login)(?:\/|$)/.test(u.pathname);
const ALLOWED = new Set(['clipboard-sanitized-write', 'fullscreen']);
const where = value => { try { const u = new URL(value); return u.protocol + '//' + u.hostname; } catch { return 'unreadable'; } };

function siteURL(value) {
  try {
    const u = new URL(value);
    return u.origin === SITE && !u.username && !u.password && u.protocol === 'https:' ? u : null;
  } catch { return null; }
}

// Admin and host layouts can report different query keys. An explicit
// destination only matches if every supplied selector agrees on that tab.
function onTab(url, selected) {
  if (!url || !/^\/admin\/?$/.test(url.pathname)) return false;
  const tabs = [...url.searchParams.getAll('tab'), ...url.searchParams.getAll('subtab')];
  return tabs.length > 0 && tabs.every(value => value === selected);
}

// Keep requests out of the private control, phone and OBS endpoints. Permit
// embedded HTTPS media and the site's normal cross-origin Supabase requests.
function allowRequest({url, resourceType}) {
  if (resourceType === 'mainFrame') return !!siteURL(url);
  try {
    const u = new URL(url);
    if (u.protocol === 'blob:') return u.origin === SITE;
    if (u.protocol === 'data:') return resourceType !== 'subFrame';
    if (!['https:', 'wss:'].includes(u.protocol) || u.port || u.username || u.password) return false;
    const host = u.hostname.replace(/\.+$/, '');
    return host.includes('.') && !/(?:^|\.)(?:localhost|internal|local|lan|home|arpa)$/.test(host) &&
      !/^\d+\.\d+\.\d+\.\d+$/.test(host);
  } catch { return false; }
}

function paneBounds(rect, window) {
  if (!rect || ![rect.x,rect.y,rect.width,rect.height].every(Number.isFinite) ||
      rect.x < -1 || rect.y < 43 || rect.width < 240 || rect.height < 140) return null;
  const {width, height} = window.getContentBounds();
  const scale = window.webContents.getZoomFactor();
  if (![width, height, scale].every(Number.isFinite) || scale <= 0) return null;
  const x = Math.max(0, Math.ceil(rect.x * scale));
  const y = Math.max(44, Math.ceil(Math.max(44,rect.y) * scale));
  const right = Math.floor((rect.x + rect.width) * scale);
  const bottom = Math.floor((rect.y + rect.height) * scale);
  if (right > width + 2 || bottom > height + 2 || right - x < 160 || bottom - y < 90) return null;
  return {x, y, width:Math.min(width,right)-x, height:Math.min(height,bottom)-y};
}

const unavailable = () => ({ok:false, state:'unavailable', visible:false, tab:'live', note:'The review board needs LIVE Link paired and ready on this PC. Check the pairing card in the LIVE Link window (pairing takes about 2 minutes).'});

// WATCH PARTY VIDEO frame from the pane's preload: (seq, w, h, jpeg, timeMs, paused). Numbers, one byte array and one
// boolean; anything else (a string, a URL, an object) is refused. w=h=0 + jpeg=null = "this picture cannot be read".
const FEED_FPS = 24, FRAME_MAX_BYTES = 400 * 1024;
function frameOK(args) {
  if (!Array.isArray(args) || args.length !== 6) return null;
  const [seq, w, h, jpeg, t, paused] = args;
  if (!Number.isSafeInteger(seq) || seq < 1 || !Number.isSafeInteger(t) || t < 0 || t > 864e5 || typeof paused !== 'boolean') return null;
  if (jpeg === null) return w === 0 && h === 0 ? {seq, w:0, h:0, jpeg:null, t:0, paused:false} : null;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 2 || h < 2 || w > 1280 || h > 720) return null;
  if (!(jpeg instanceof Uint8Array) || jpeg.length < 64 || jpeg.length > FRAME_MAX_BYTES ||
      jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff) return null;   // a JPEG, nothing else
  return {seq, w, h, jpeg:Uint8Array.from(jpeg), t, paused};
}

function createReviewPane({window, WebContentsView, session, shell, mediaEnd, watchFrames = null, log = () => {}, profile = null, signIn: browser = createSiteSignIn({shell})}) {
  let view, partition, rect, state = 'closed', tab = 'live', note = '', visible = false;
  let media = false, loadNumber = 0, disposed = false, lastOutside = -Infinity, full = false;
  // 19 Dec WATCH PARTY: one boolean from this view's own preload (private-media-edge.js): a real picture (a sized,
  // audible <video>) is playing on the site page now. No URL, element, time or track data. The desk only makes room on
  // the stage with it (js/host28/watch-party.js). Audio-only tracks never set it.
  let video = false;
  // Frames are asked for while a watch video plays, and for 6 s after (a pause or a buffering gap keeps the picture).
  let feeding = 0, frameAt = 0, stopFeed = null;
  // 19 Dec "Show video on stream" (the host's desk switch, DEFAULT OFF: some hosts may not show videos on stream).
  // OFF = the preload is never armed, so no frame is captured or sent at all; switching it off mid-video stops the
  // feed now (no 6 s hold). The desk re-asserts its setting every 0.5 s (status().onStream shows what the pane holds).
  let onStream = false;
  function stream(on) {
    if (!active()) return status();
    onStream = on === true;
    arm();
    return status();
  }
  function stopNow(wc) {
    if (stopFeed) { clearTimeout(stopFeed); stopFeed = null; }
    if (!feeding) return;
    feeding = 0;
    try { if (wc && !wc.isDestroyed()) wc.send('rv-review-frames', 0); } catch {}
    try { watchFrames?.(null); } catch {}
  }
  function arm() {
    const wc = view?.webContents;
    if (!watchFrames || !wc || wc.isDestroyed() || typeof wc.send !== 'function') return;
    if (!onStream) { stopNow(wc); return; }
    if (video && state === 'ready') {
      if (stopFeed) { clearTimeout(stopFeed); stopFeed = null; }
      if (feeding !== FEED_FPS) { feeding = FEED_FPS; wc.send('rv-review-frames', FEED_FPS); }
    } else if (feeding && !stopFeed) {
      stopFeed = setTimeout(() => {
        stopFeed = null;
        if (video && state === 'ready' && onStream) return;
        feeding = 0;
        try { if (!wc.isDestroyed()) wc.send('rv-review-frames', 0); } catch {}
        try { watchFrames(null); } catch {}
      }, 6000);
    }
  }
  function unfeed() {
    if (stopFeed) { clearTimeout(stopFeed); stopFeed = null; }
    if (feeding) { feeding = 0; try { watchFrames?.(null); } catch {} }
  }
  const active = () => !disposed && !window.isDestroyed();
  const status = () => active()
    ? {ok:!['offline','blocked'].includes(state), state, visible, tab, note, video:video && state === 'ready', full, onStream}
    : unavailable();
  function remove() {
    if (visible && view && !window.isDestroyed()) {
      view.setVisible(false);
      window.contentView.removeChildView(view);
    }
    visible = false;
  }
  // A named destination is local to one visible console. No URLs, identities
  // or row selectors arrive from the desk. A newer action cancels the old one.
  let jump = null;
  function cancelJump() {
    const old=jump;
    jump=null;
    if(old?.sent)try { view?.webContents?.send('rv-review-crate',false); } catch {}
  }
  function resumeJump() {
    if(!jump || jump.sent || !visible || !rect || state!=='ready' || !active())return;
    const wc=view?.webContents;
    if(!wc || wc.isDestroyed() || Date.now()>jump.until)return cancelJump();
    let page;
    try {
      page=siteURL(wc.mainFrame?.url);
      if(!page || !/^\/admin\/?$/.test(page.pathname))return cancelJump();
      if(wc.isLoadingMainFrame?.()===true)return;
      if(media || video || full || transportPending || wc.isCurrentlyAudible()!==false){
        cancelJump();
        note='Check the website and pause the player before changing sections.';
        return;
      }
    } catch { return cancelJump(); }
    const {target,afterLogin}=jump;
    const dest=target===SPOTLIGHT?'live':'queue';
    if(!onTab(page,dest)){
      cancelJump();
      // At most one protected retry of the explicit request after sign-in.
      const plain=[...page.searchParams].every(([k,v])=>(k==='tab'||k==='subtab') && TABS.has(v));
      if(afterLogin && plain && (!page.hash || page.hash==='#spotlight-crate'))show(rect,target);
      return;
    }
    if(target===SPOTLIGHT){
      jump.sent=true;
      try { wc.send('rv-review-crate',true); } catch {}
    } else jump=null;
  }
  function hide() {
    cancelJump();
    rect = null;
    remove();
    return status();
  }
  let requestId=0, transportPending=null;
  const resultNotes=new Map(Object.entries({
    playing:'The song is playing.',paused:'The song is paused.',seeked:'Moved in the song.',volume:'Volume changed.',
    others:'Song paused. Another sound still plays.',
    missing:'No player for this song. Open the website.',
    select:'Press Play on the website first.',ambiguous:'Another player is open. Check the website.',
    limit:'That is the start or the end.',busy:'One moment. The player is still busy.',
    blocked:'The website did not allow it. Try there.',
    changed:'The song changed. Look at the website.',
    timeout:'No answer. Look before you press again.'
  }));
  function finishTransport(result,player){
    const job=transportPending;
    if(!job)return;
    clearTimeout(job.timer);transportPending=null;
    const ok=['playing','paused','seeked','volume'].includes(result);
    job.resolve({...status(),ok,confirmed:ok,result,note:resultNotes.get(result),
      ...(ok && job.value!==undefined ? {value:job.value} : {}), ...(player ? {player} : {})});
  }
  // What is the song's own player doing? One question with each desk reading. The desk waits a moment at most, and only
  // for a page that answered the last time: a page that is loading, stuck or without this helper holds up nothing.
  let looks=0, answered=0, responds=false, seen=null;
  const lookedFor=new Map(), waiting=new Set();
  const plain=v=>v===null || !!v && typeof v==='object' && ['paused','ended','moving'].every(k=>typeof v[k]==='boolean') &&
    ['at','of','volume'].every(k=>Number.isFinite(v[k]) && v[k]>=0) && v.of>0 && v.volume<=1;
  const keep=(id,v)=>seen=v && id ? {id,when:Date.now(),paused:v.paused,ended:v.ended,moving:v.moving,at:v.at,of:v.of,volume:v.volume} : null;
  function heard(n,facts) {
    keep(lookedFor.get(n),facts);
    for (const key of lookedFor.keys()) if (key<=n) lookedFor.delete(key);
    answered=n; responds=true;
    for (const w of [...waiting]) if (w.n<=n) w.done();
  }
  function forget() {
    lookedFor.clear(); seen=null; responds=false;
    for (const w of [...waiting]) w.done();
  }
  async function look(id,file) {
    const wc=view?.webContents;
    if (!ASK_PLAYER || !active() || typeof id!=='string' || !wc || wc.isDestroyed() || state!=='ready' || siteURL(wc.mainFrame?.url)?.pathname!=='/admin' ||
        !mediaEnd || !wc.ipc || wc.session!==partition || typeof wc.send!=='function') return null;
    const n=++looks;
    lookedFor.set(n,id);
    if (lookedFor.size>20) lookedFor.delete(lookedFor.keys().next().value);
    try { wc.send('rv-review-look',n,id,...(typeof file==='string'?[file]:[])); } catch { return null; }
    if (responds) await new Promise(resolve=>{
      const w={n,done:()=>{clearTimeout(timer);waiting.delete(w);resolve();}};
      const timer=setTimeout(()=>{responds=false;w.done();},400);
      waiting.add(w);
    });
    // One missed answer is not a stop: the last one still counts for a few seconds.
    return seen?.id===id && Date.now()-seen.when<6000 ? seen : null;
  }
  // Continue with Google was pressed in here: the browser does that one step and hands its answer to this board.
  let asked = 0, pressed = -Infinity;
  function google() {
    if (!active() || !view || Date.now() - pressed < 6000) return;      // a double press is one press
    pressed = Date.now();
    const mine = ++asked, here = view;
    note = BROWSER_NOTE;
    const still = () => mine === asked && active() && view === here && !here.webContents.isDestroyed();
    Promise.resolve().then(() => browser.start(token => {
      if (!still()) return;
      asked++;
      load(SITE + SIGN_IN_PAGE + '#r=' + token);
      state = 'signin';
      note = 'Finishing sign-in…';
      // Refused or stuck: that page has no button, so the board opens again (signed in, or at its sign-in page).
      const step = asked;
      setTimeout(() => {
        if (step !== asked || !active() || view !== here || here.webContents.isDestroyed()) return;
        if (siteURL(here.webContents.mainFrame?.url)?.pathname === SIGN_IN_PAGE) load(address('live'));
      }, 45000).unref?.();
      try { if (window.isMinimized?.()) window.restore(); window.focus?.(); } catch { /* the window is closing */ }
    }, () => { if (still()) note = 'The sign-in took too long. Press Continue with Google again.'; }))
      .then(ok => { if (!ok && still()) note = 'Could not open the browser. Try Continue with Google again.'; })
      .catch(() => { if (still()) note = 'Could not open the browser. Try Continue with Google again.'; });
  }
  function close() {
    asked++; browser.stop();
    finishTransport('changed');forget();stagePending?.done('changed');
    mediaEnd?.attach(null);
    hide();
    full = false;
    video = false;
    unfeed();
    loadNumber++;
    const old = view, storage = partition;
    view = partition = null;
    media = false;
    state = 'closed';
    note = '';
    if (old?.webContents && !old.webContents.isDestroyed()) old.webContents.close({waitForBeforeUnload:false});
    if (storage) {
      storage.closeAllConnections().catch(() => {});
      if (profile) storage.flushStorageData?.();
      else storage.clearStorageData().catch(() => {});
    }
    return status();
  }
  function issue(code, message) {
    finishTransport('changed');forget();
    mediaEnd?.attach(null);
    video = false;
    unfeed();
    state = code;
    note = message;
    hide();
  }
  function layout() {
    const bounds = rect && active() && paneBounds(rect,window);
    if (!bounds || !view?.webContents || view.webContents.isDestroyed()) {
      remove();
      return {...status(), ok:false, state:'size', note:'Make this window larger to show the review board.'};
    }
    // A full-screen site video takes the whole control window (Esc returns). Never the audience picture.
    const whole = full ? window.getContentBounds() : null;
    view.setBounds(whole ? {x:0, y:0, width:whole.width, height:whole.height} : bounds);
    // Fit the three-column host layout: the page is laid out at 1300 CSS px or more, then scaled to the pane.
    // Re-applied on every placement, window resize, Portrait dock change and navigation.
    const wc = view.webContents, zoom = fitZoom(bounds.width);
    if (typeof wc.setZoomFactor === 'function' &&
        !(Math.abs((typeof wc.getZoomFactor === 'function' ? wc.getZoomFactor() : 0) - zoom) < 0.004)) wc.setZoomFactor(zoom);
    if (!visible) {
      window.contentView.addChildView(view);
      view.setVisible(true);
      visible = true;
    }
    return status();
  }
  function load(url) {
    const number = ++loadNumber;
    state = 'loading';
    note = 'Opening the review board…';
    view.webContents.loadURL(url).catch(() => {
      if (number === loadNumber && state === 'loading') issue('offline', 'Could not load the site. Check the internet, then press Open review board.');
    });
  }
  function create() {
    partition = session.fromPartition(profile || 'review-' + randomBytes(16).toString('hex'), {cache:false});
    // Site origin, top frame, this view only: sanitized clipboard WRITE (the Copy OBS URL buttons) and full screen
    // (the video player). Camera, microphone, screen, location, notifications, clipboard READ, MIDI, USB and every
    // other permission stay denied, for every origin.
    const granted = (wc, name, origin, frame) => ALLOWED.has(name) && !!view && wc === view.webContents &&
      !!siteURL(origin) && frame !== false && !!siteURL(wc.mainFrame?.url);
    partition.setPermissionRequestHandler((wc, name, reply, details) =>
      reply(granted(wc, name, details?.requestingUrl, details?.isMainFrame)));
    partition.setPermissionCheckHandler((wc, name, origin, details) =>
      granted(wc, name, origin, details?.isMainFrame));
    partition.setDisplayMediaRequestHandler((_request, reply) => reply({}));
    partition.removeAllListeners?.('will-download');     // a kept session comes back with its old listener
    partition.on('will-download', event => event.preventDefault());
    partition.webRequest.onBeforeRequest((details, reply) => reply({cancel:!allowRequest(details)}));
    view = new WebContentsView({webPreferences:{
      ...(mediaEnd?{preload:require('node:path').resolve(__dirname,'../private-media-edge.js')}:{}),
      session:partition, nodeIntegration:false, nodeIntegrationInSubFrames:false, webviewTag:false,
      sandbox:true, contextIsolation:true, webSecurity:true, allowRunningInsecureContent:false,
      // The page's own confirm and alert boxes are ON (End Event, Archive all, mark funded...). A silent cancel
      // hid real controls. Only the host answers them: nothing in this app listens for or replies to a dialog.
      devTools:false, spellcheck:false, navigateOnDragDrop:false, disableDialogs:false,
      // Chromium may suspend the active player's clock when the host changes
      // to Effects/Mochi or hides the pane for a modal.
      backgroundThrottling:false, autoplayPolicy:'document-user-activation-required'
    }});
    const wc = view.webContents;
    const current = () => active() && view?.webContents === wc;
    // The one-way event receiver belongs only to this native view. No global
    // renderer API or cross-window IPC for controlling the desk is installed.
    let watching=false;
    const edgeAllowed=()=>watching && current() && state==='ready' && !wc.isDestroyed() &&
      wc.session===partition && siteURL(wc.mainFrame?.url)?.pathname==='/admin';
    if (mediaEnd && wc.ipc) {
      wc.ipc.on('rv-review-result',(event,id,result,facts,...extra)=>{
        const job=transportPending;
        if(!job || job.wc!==wc || job.id!==id || extra.length || facts!==undefined&&!plain(facts) || !resultNotes.has(result) ||
            event.sender!==wc || event.senderFrame!==wc.mainFrame || !edgeAllowed())return;
        if((result==='seeked' && !['seek','back10','fwd10'].includes(job.command)) ||
           (result==='volume' && job.command!=='volume') ||
           (result==='playing' && job.command!=='toggle' && job.command!=='play') ||
           (['paused','others'].includes(result) && job.command!=='toggle' && job.command!=='pause'))return;
        finishTransport(result,facts===undefined?null:keep(job.song,facts));
      });
      wc.ipc.on('rv-review-seen',(event,n,facts,...extra)=>{
        if (extra.length || event.sender!==wc || event.senderFrame!==wc.mainFrame || !edgeAllowed() || !Number.isSafeInteger(n) || n<=answered || !lookedFor.has(n) ||
            !plain(facts)) return;
        heard(n,facts);
      });
      wc.ipc.on('rv-review-staged',(event,n,word,...extra)=>{
        const job=stagePending;
        if (!job || job.wc!==wc || job.n!==n || extra.length || !STAGED.has(word) || event.sender!==wc || event.senderFrame!==wc.mainFrame || !edgeAllowed()) return;
        job.done(word);
      });
      wc.ipc.on('rv-review-edge',(event,...args)=>{
        if (args.length!==4 || event.sender!==wc || event.senderFrame!==wc.mainFrame || !edgeAllowed())return;
        mediaEnd.edge(...args);
      });
      wc.on('did-start-navigation',(event,_url,_same,main)=>{
        if (current() && main!==false && event.isMainFrame!==false) {
          finishTransport('changed');forget();mediaEnd.attach(null);watching=false;video=false;arm();
        }
      });
      // WATCH PARTY: top frame of this view, on the site's own origin, a plain boolean. Anything else is ignored.
      wc.ipc.on('rv-review-video',(event,...args)=>{
        if (args.length!==1 || typeof args[0]!=='boolean' || event.sender!==wc || event.senderFrame!==wc.mainFrame ||
            !current() || wc.isDestroyed() || wc.session!==partition || !siteURL(wc.mainFrame?.url)) return;
        video=args[0];
        arm();
      });
      // WATCH PARTY VIDEO: the playing video's own picture (JPEG frames from the preload, frameOK below) goes to the
      // stage picture through watchFrames only. Same sender rules as above; typed numbers + bytes only, never a string.
      wc.ipc.on('rv-review-frame',(event,...args)=>{
        if (!watchFrames || event.sender!==wc || event.senderFrame!==wc.mainFrame || !current() || wc.isDestroyed() ||
            wc.session!==partition || !siteURL(wc.mainFrame?.url) || !feeding) return;
        const f=frameOK(args), t=Date.now();
        if (!f || (f.jpeg && t-frameAt<1000/31)) return;
        if (f.jpeg) frameAt=t;
        try { watchFrames(f); } catch { /* the stage picture is closing */ }
      });
    }
    // Pop-outs never open an in-app window. An https link on the site's own origin, or on the short list above,
    // is handed to the host's default browser. Every other scheme or host is denied and logged (place only).
    wc.setWindowOpenHandler(details => {
      if (!current()) return {action:'deny'};
      if (googleURL(details?.url)) { google(); return {action:'deny'}; }
      const target = outsideURL(details?.url), t = Date.now();
      if (!target) {
        note = 'That link cannot open from here.';
        log('warn', 'Review: a pop-up was blocked (' + where(details?.url) + ').');
      } else if (boardURL(target)) {
        if (media || wc.isCurrentlyAudible()) note = 'Music is playing. Pause it before changing site pages.';
        else { note = 'Opened here.'; Promise.resolve().then(() => { if (current()) load(target.href); }); }
      } else if (playsSong(target) && (media || wc.isCurrentlyAudible())) {
        note = 'Pause the site player before opening a second player in your browser.';
      } else if (t - lastOutside < 1000) {
        note = 'The browser is already opening.';
      } else {
        lastOutside = t;
        note = 'Opened in your browser.';
        Promise.resolve().then(() => shell.openExternal(target.href)).catch(() => {
          if (current()) note = 'Could not open the browser.';
        });
      }
      return {action:'deny'};
    });
    wc.on('enter-html-full-screen', () => { if (current()) { full = true; if (rect) layout(); } });
    wc.on('leave-html-full-screen', () => { if (current()) { full = false; if (rect) layout(); } });
    const check = (event, url) => {
      const to = typeof url === 'string' ? url : event.url;
      if (current() && googleURL(to)) { event.preventDefault(); google(); return; }
      if (!current() || !siteURL(to)) {
        event.preventDefault();
        if (current()) note = 'That page cannot open inside the review board.';
      }
    };
    wc.on('will-navigate', check);
    wc.on('will-redirect', (event, url, _same, main) => {
      if (main !== false && event.isMainFrame !== false) check(event, url);
    });
    wc.on('will-attach-webview', e => e.preventDefault());
    wc.on('media-started-playing', () => { if (current()) media = true; });
    wc.on('media-paused', () => { if (current()) media = false; });
    wc.on('render-process-gone', () => { if (current()) {
      close();
      issue('offline', 'The site stopped responding. Reopen the review board.');
    } });
    const navigated = (_event, url, main = true) => {
      if (!current() || main === false) return;
      finishTransport('changed');forget();mediaEnd?.attach(null);watching=false;
      const u = siteURL(url);
      if (!u) {
        close();
        issue('blocked','Only the ReactivVibeAI site can open in this panel.');
      } else if (u.pathname === '/login') {
        // ProtectedAdminRoute redirects unsigned hosts to plain /login. Supply
        // the site's own same-origin redirect so non-admin hosts reach the deck.
        if(jump && Date.now()<=jump.until && (!jump.sent || jump.firstOpen)){
          jump.sent=false;
          jump.firstOpen=false;
          jump.afterLogin=true;
        }else cancelJump();
        if (!u.searchParams.has('redirect')) { load(signIn(jump ? (jump.target===SPOTLIGHT?'live':'queue') : tab,jump?.target===SPOTLIGHT)); return; }
        state = 'signin';
        note = SIGN_IN_NOTE;
      } else if (u.pathname === SIGN_IN_PAGE) {
        state = 'signin';
        note = 'Finishing sign-in…';
      } else if (u.pathname === '/admin' || u.pathname === '/admin/') {
        const selected = u.searchParams.get('tab') || u.searchParams.get('subtab');
        if (TABS.has(selected)) tab = selected;
        asked++; browser.stop();                       // signed in: a door that is still open is not needed
        state = 'ready';
        note = 'Live website. Actions here affect the actual show.';
        if (mediaEnd && wc.ipc && u.pathname==='/admin') {
          watching=true;
          mediaEnd.attach(ticket=>{
            if (!edgeAllowed()) throw new Error('Review player is unavailable');
            wc.send('rv-review-watch',ticket);
          });
        }
      } else {
        // 3.1: every page of the site's own origin opens here (Tools, studio, earnings, incident log...). The
        // song-end watcher above stays on /admin only. Another origin never reaches this branch.
        state = 'ready';
        note = 'Live website. Actions here affect the actual show.';
      }
      if (visible && rect) layout();   // zoom is kept per page: fit it again
      if(jump?.sent && !onTab(u,'live'))cancelJump();
      resumeJump();
    };
    wc.on('did-navigate', (event, url) => navigated(event, url));
    wc.on('did-navigate-in-page', navigated);
    wc.on('did-stop-loading',()=>{if(current())resumeJump();});
    wc.on('did-fail-load', (_e, code, _message, _url, main) => {
      if (current() && main && code !== -3) issue('offline','The site did not load. Check the internet, then press Open review board.');
    });
  }
  function show(bounds, requested) {
    const crate=requested===SPOTLIGHT;
    const selected = crate?'live':requested === undefined ? tab : requested;
    if (!active() || !TABS.has(selected)) return unavailable();
    rect = bounds;
    if (!paneBounds(bounds,window)) {
      hide();
      return {...status(),ok:false,state:'size',note:'Make this window larger to show the review board.'};
    }
    if (!view?.webContents || view.webContents.isDestroyed()) {
      if (view) close();
      rect = bounds;
      create();
    }
    // A normal reopen resumes the exact page. An explicit Crate → Live
    // request must check the current page, even if Live was the last tab
    // remembered before visiting Tools, earnings or another site page.
    const wc = view.webContents;
    if(requested!==undefined){
      cancelJump();
      if(crate||selected==='queue')jump={target:requested,until:Date.now()+120000,
        firstOpen:state==='closed',afterLogin:state==='signin'||state==='loading',sent:false};
    }
    const explicit = requested !== undefined && state === 'ready';
    let page = null;
    if (explicit) {
      try { page = siteURL(wc.mainFrame?.url); } catch {}
    }
    if (['closed','offline','blocked'].includes(state) || (explicit ? !onTab(page,selected) : selected !== tab)) {
      let audible, loading = false;
      try {
        audible = wc.isCurrentlyAudible();
        loading = wc.isLoadingMainFrame?.() === true;
      } catch { loading = true; }
      if (media || video || audible === true) {
        cancelJump();
        note = 'Music is playing. Pause it before changing site tabs. The queue strip stays available.';
      } else if (state === 'signin' || (page && /^\/login(?:\/|$)/.test(page.pathname))) {
        note = 'Finish signing in before changing site tabs.';
      } else if (full) {
        cancelJump();
        note = 'Exit full screen before changing site tabs.';
      } else if (state === 'loading' || transportPending || (explicit && (!page || loading || audible !== false))) {
        if(state!=='loading')cancelJump();
        note = 'Check the website and its player before changing tabs. Try again when the page is ready.';
      } else {
        tab = selected;
        load(address(tab,crate));
      }
    }
    const placed=layout();
    if(!placed.visible)return placed;
    resumeJump();
    return status();
  }
  function place(bounds) {
    if (!active() || !rect || !view) return status();
    rect = bounds;
    return layout();
  }
  async function open(selected = 'live') {
    if (!active() || !TABS.has(selected)) return unavailable();
    // 18 Dec playtest fix: the review board NEVER leaves the app. This used to hand /admin to the default browser.
    return {...status(),ok:false,inApp:true,note:'The review board opens here, inside LIVE Link.'};
  }
  // Native transport for the desk's WEBSITE PLAYER strip. It reaches only the site's own player element in this
  // pane (the page then saves its own play state exactly as when the host presses its button). No site call is made
  // from here, and nothing is sent unless the host's console is open, signed in and on the host page.
  const TRANSPORT = new Set(['toggle','play','pause','back10','fwd10','seek','volume']);
  function transport(command,expectedId,value,file) {
    const scalar=command==='seek'||command==='volume';
    if((command==='pause'||command==='play') && (typeof expectedId!=='string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(expectedId)))
      return {...status(),ok:false,result:'changed',note:resultNotes.get('changed')};
    const valid=scalar ? typeof expectedId==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(expectedId) &&
      Number.isFinite(value) && value>=0 && value<=1 : value===undefined;
    if (!active() || !valid || !TRANSPORT.has(command)) return {...status(),ok:false,note:'That player control is not available.'};
    const wc = view?.webContents;
    // A navigating board may still be playing. Only the absence of a pane
    // permits Done to fall back to the desk's explicit paused state.
    if (!wc || wc.isDestroyed() || state !== 'ready' || siteURL(wc.mainFrame?.url)?.pathname !== '/admin' ||
        !mediaEnd || !wc.ipc || wc.session!==partition || typeof wc.send !== 'function')
      return {...status(),ok:false,...(command==='pause'?{result:!wc && !media && !transportPending?'unavailable':'changed'}:{}),note:state === 'signin' ? 'Sign in to the website first.' : 'Open the website and pick a song first.'};
    if(transportPending)return {...status(),ok:false,note:resultNotes.get('busy')};
    const id=++requestId;
    return new Promise(resolve=>{
      const timer=setTimeout(()=>{if(transportPending?.id===id)finishTransport('timeout');},5000);
      transportPending={id,command,wc,timer,resolve,value,song:expectedId};
      try{wc.send('rv-review-transport',command,id,...(typeof file==='string'?[expectedId,value,file]:scalar?[expectedId,value]:expectedId?[expectedId]:[]));}catch{finishTransport('changed');}
    });
  }
  // The Golden Buzzer over a song (core/private-picture-audio.js): the panel's own player goes down for a moment and comes
  // back by itself. Two numbers go in, nothing comes back, and the website is not told.
  function duck(level,ms) {
    const wc=view?.webContents;
    if(!active()||!wc||wc.isDestroyed()||siteURL(wc.mainFrame?.url)?.pathname!=='/admin'||typeof wc.send!=='function')return false;
    try{wc.send('rv-review-duck',level,ms);return true;}catch{return false;}
  }
  // 19 Dec playtest "pick a song and play it": until the site's play_now endpoint is live, Bring live hands the host to
  // the console with that song's own Play key found and lit (the preload outlines it and scrolls it into view). The host
  // presses it: the site's own click, own checks, own write. One plain title string goes in; nothing is clicked from here.
  function spot(title) {
    const text = typeof title === 'string' ? title.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 140) : '';
    if (!active() || !text) return {...status(), ok:false, note:'Pick a song first.'};
    const wc = view?.webContents;
    if (!wc || wc.isDestroyed() || state !== 'ready' || siteURL(wc.mainFrame?.url)?.pathname !== '/admin' || typeof wc.send !== 'function')
      return {...status(), ok:false, note:state === 'signin' ? 'Sign in to the Site console first.' : 'Open the Site console first.'};
    const id=arguments[1];
    if(typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))wc.send('rv-review-spot',text,undefined,id);
    else wc.send('rv-review-spot', text);
    return {...status(), ok:true, note:'Press Play on "' + text + '" in the Site console.'};
  }
  // Bring it live (Dec 26): the host's own press on the desk, passed on to the site's own Play key of that exact song.
  // One request at a time and never a second press by itself: no answer is reported as no answer.
  let stagePending=null, stageId=0;
  const STAGED=new Set(['pressed','absent','many','busy','window','changed']);
  function stage(id) {
    const wc=view?.webContents;
    if (!active() || typeof id!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return {...status(), ok:false, result:'changed'};
    if (!wc || wc.isDestroyed() || state!=='ready' || !mediaEnd || !wc.ipc || wc.session!==partition || typeof wc.send!=='function' ||
        siteURL(wc.mainFrame?.url)?.pathname!=='/admin' || !onLive(wc))
      return {...status(), ok:false, result:state==='signin'?'signin':state==='loading'||state==='closed'?'opening':'elsewhere'};
    if (stagePending || transportPending) return {...status(), ok:false, result:'waiting'};
    const n=++stageId;
    return new Promise(resolve=>{
      const done=result=>{ if (stagePending?.n!==n) return; clearTimeout(stagePending.timer); stagePending=null;
        resolve({...status(), ok:result==='pressed', result}); };
      stagePending={n,wc,done,timer:setTimeout(()=>done('silent'),8000)};
      try { wc.send('rv-review-stage',n,id); } catch { done('changed'); }
    });
  }
  const onLive=wc=>{const u=siteURL(wc.mainFrame?.url);return !!u && (!u.searchParams.has('tab') && !u.searchParams.has('subtab') || onTab(u,'live'));};
  const resize = () => { if (rect && view && active()) layout(); };
  window.on('resize',resize);
  function dispose() {
    disposed = true;
    window.removeListener('resize',resize);
    close();
  }
  // The grading desk gets one state word, never a page address or credentials.
  function playerState(){
    const wc=view?.webContents;
    if(!active()||!wc||wc.isDestroyed())return 'closed';
    if(state!=='ready')return ['signin','loading','offline','blocked'].includes(state)?state:'closed';
    const page=siteURL(wc.mainFrame?.url);
    if(!page||page.pathname!=='/admin'||!mediaEnd||!wc.ipc||wc.session!==partition||
       typeof wc.send!=='function')return 'other';
    return tab==='live'&&(!page.searchParams.has('tab')&&!page.searchParams.has('subtab')||onTab(page,'live'))?'ready':'other';
  }
  return {show,place,hide,status,open,close,dispose,transport,look,duck,stream,spot,stage,playerState};
}

module.exports = {partitionFor, forgetSite, createReviewPane, frameOK, FEED_FPS, paneBounds, allowRequest, siteURL, unavailable, fitZoom, outsideURL, boardURL, FIT_WIDTH};
