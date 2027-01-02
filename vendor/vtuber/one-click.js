// VTuber, one click (V3-ONE-CLICK.md). Started by VTuber.bat. It does by itself everything v2 asked the owner to do:
//   - connects to OBS (password read from OBS's own settings file; tries again every 2 s while OBS is closed),
//   - finds the camera that is him and how it is turned in the scene on air,
//   - adds the avatar to OBS directly above that camera wherever the camera is visible (hidden while OFF),
//   - opens OBS's small window of that camera and sends it behind the other windows,
//   - opens the ONE page (vtuber.html) in its own Chrome window, which picks that small window up without asking,
//   - switches the avatar off in OBS within 3 s when the page closes or crashes, closes the small window it opened,
//     and stops when the page is gone.
// It never touches anything else in OBS, and only ever sizes / closes the windows it opened itself.
// The earlier VTuber's server (start-vtuber.bat) holding the place is closed by itself; nothing else is ever closed.
// Tests only: VTUBER_PORT, VTUBER_OBS_URL, VTUBER_OBS_CONFIG, VTUBER_RECORD, VTUBER_PROFILE, VTUBER_CHROME_ARGS (a JSON
// list of extra Chrome switches), VTUBER_NO_CHROME=1 (open no window), VTUBER_STAY=1 (do not stop when the page is gone),
// opts.chromeCmd (tests: a pretend Chrome, [exe, ...args], started instead of the real one),
// VTUBER_SOUND_CMD (a JSON list: a pretend PC-sound helper; a test run never listens to the real PC without it),
// VTUBER_SOUND=off (never listen to the PC's sound: OBS's level or his voice instead),
// VTUBER_OLD_BAT (a pretend start-vtuber.bat under tmp/), VTUBER_TEST_NO_AUTOSELECT=1 (Chrome shows its share list).
//
// V6: the same app can run INSIDE LIVE Link (livelink-host.js starts it with opts.embedded). Then there is no Chrome: the
// page is a LIVE Link window, LIVE Link hands that page the camera's window by its exact window number (no share list),
// the files it keeps live in opts.dataDir, viewer events come in through event(), and what the card shows is told to
// the parent through opts.onHost. It never ends by itself when the page is gone (the parent decides), and it never
// closes, sizes or looks for any Chrome window. VTuber.bat (not embedded) behaves exactly as before.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { WebSocketServer } = require('./vendor/ws');
const serverJs = require('./server.js');
const { createPhoneRelay } = require('./phone-relay.js');
const { PhoneLink, T:PHONE_TYPE, RELAY_HEAD } = require('./phone-link.js');
const { ObsLink } = require('./obs-link.js');
const scene = require('./obs-scene.js');
const obsControl = require('./obs-control.js');
const win = require('./win-windows.js');
const Wire = require('./js/mask-wire.js');
const HostRest = require('./js/host28/rest.js');
const HostScans = require('./js/host28/host-scans.js');
const { VENUES, wantsMaskHands, isGroupCam } = require('./js/logic.js');
const { createSound } = require('./sound.js');
const { createPracticeSong } = require('./practice-song.js');

const ROOT = __dirname;
const PAGE_TITLE = 'VTuber';
const GENERIC_NEEDLE = 'Projector - Source:';        // how OBS 32 (English) starts the title of a source's window
const PAGE_GONE_MS = 2000;                            // no sign of the page for this long = the avatar goes off in OBS
const DESK_GONE_MS = 30000;                           // Show 3.1: a desk that is only frozen (a first look loading on a busy PC) never costs the picture; closing it says so itself
const SHOT_REQUESTS = new Set(['GetVersion', 'GetInputList', 'GetSourceScreenshot', 'GetCurrentProgramScene', 'GetSceneItemId', 'GetSceneItemTransform']);
const AVATAR_SENDS = new Set(['avatar-ack', 'avatar-hello', 'v9-showpack-ack', 'camera-menu']);   // all an avatar page in OBS may say on the relay
// V9 ROLL CALL: what the VTuber window may ask of LIVE Link (the parent), by name. { t: 'host-req', req } on the relay
// becomes { t: 'request', req } for the parent: only these names, only from the window itself, nothing else it wrote.
// DEC 9 VOTES: "Whose song is up next?" asks LIVE Link for the candidates and, after the vote, for the move. Their one
// argument is checked here too (an ask nonce; a vote id and a song id, both uuids): nothing else the window wrote goes on.
const HOST_REQUESTS = ['show-refresh', 'rollcall-start', 'songnext-candidates', 'songnext-move', 'clip-that', 'viewer-hide', 'viewer-show'];      // (DEC 9 SHOW PACK: 'clip-that' = the board's CLIP pad; LIVE Link marks the moment, and this app appends the time to <data>/clip-markers.jsonl)
const CLIP_MARKS = 'clip-markers.jsonl';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// DEC 9: the roll call's length is the host's (5 minutes as standard): 'rollcall-start-<seconds>', 30 .. 900, nothing else
const HOST_REQ_RE = /^rollcall-start-([1-9][0-9]{1,2})$/;
const hostReqOk = (req) => { if (HOST_REQUESTS.includes(req)) return true; const m = HOST_REQ_RE.exec(req); return !!m && Number(m[1]) >= 30 && Number(m[1]) <= 900; };
/** the parent message for a relayed `host-req`, or null (not a request, not from the window, a name not on the list, a bad argument) */
function hostRequest(msg, who) {
  if (!msg || msg.t !== 'host-req' || !who || who.kind !== 'page' || typeof msg.req !== 'string' || !hostReqOk(msg.req)) return null;      // (DEC 9 INT: both lanes' rules: the roll call's length (dec9-fixes) and the song-next pair (dec9-votes))
  if (msg.req === 'songnext-candidates') {
    const ask = msg.arg && typeof msg.arg.ask === 'string' && /^[a-z0-9-]{1,24}$/.test(msg.arg.ask) ? msg.arg.ask : null;
    return ask ? { t: 'request', req: msg.req, arg: { ask } } : null;
  }
  if (msg.req === 'viewer-hide' || msg.req === 'viewer-show') {      // the host takes one viewer's Mochi off the picture for this LIVE, or undoes it
    const uid = msg.arg && typeof msg.arg.uid === 'string' && /^[1-9]\d{0,31}$/.test(msg.arg.uid) ? msg.arg.uid : null;
    return uid ? { t: 'request', req: msg.req, arg: { uid } } : null;
  }
  if (msg.req === 'songnext-move') {
    const a = msg.arg;
    if (!a || typeof a !== 'object' || !UUID_RE.test(String(a.vote)) || !UUID_RE.test(String(a.song))) return null;
    return { t: 'request', req: msg.req, arg: { vote: String(a.vote).toLowerCase(), song: String(a.song).toLowerCase() } };
  }
  return { t: 'request', req: msg.req };
}
// the avatar page in OBS shown but silent: press its "Refresh" after 4 s, give it a new address after 6 s more, then say so
const WATCH_MS = [4000, 6000, 8000];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EMBED_PORTS = [8791, 8792, 8793, 8794, 8795];   // inside LIVE Link: the show's own place first, then the next free one
// a system with no window helper (macOS, Linux): no window is ever listed, sized or closed; the camera is read the slower way
const NO_WINDOWS = { listWindows: async () => [], placeWindow: async () => false, closeWindow: async () => false, frontWindow: async () => false, hideWindow: async () => false };

function findChrome() {
  const pf = process.env.ProgramFiles || 'C:\\Program Files', pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', local = process.env.LOCALAPPDATA || '';
  const list = [
    process.env.CHROME_PATH, path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    local && path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ];
  return list.find((p) => p && fs.existsSync(p)) || null;
}
/** Chrome's main version, from the version folder beside chrome.exe (no program has to run for it) */
function chromeMajor(exe) {
  try {
    const v = fs.readdirSync(path.dirname(exe)).filter((n) => /^\d+\.\d+\.\d+\.\d+$/.test(n)).map((n) => n.split('.').map(Number))
      .sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2] || b[3] - a[3])[0];
    return v ? String(v[0]) : '';
  } catch { return ''; }
}
const uaMajor = (ua) => { const m = /(?:Chrome|Edg)\/(\d+)/.exec(String(ua || '')); return m ? m[1] : ''; };

// The phone owns face AND hands until this host explicitly adds a body
// camera. Keep the OBS picker intact. Never turn a brief USB dropout into
// permission to start using a different camera. No preference crosses profiles.
function privateFittingSources() {
  let held=false, body=null;
  function track(bytes,relay) {
    if (!held && bytes?.[0]===PHONE_TYPE.FACE && relay.faceReady()) held=true;
    if (bytes?.[0]!==PHONE_TYPE.BYE || bytes.length>RELAY_HEAD+128) return;
    // PhoneLink emits a different reason on cable loss than on Disconnect.
    try {
      if (JSON.parse(Buffer.from(bytes.subarray(RELAY_HEAD)).toString('utf8')).reason==='off') {
        held=false; body=null;
      }
    } catch { /* Keep the chosen route until a valid disconnect. */ }
  }
  const eligible=c=>!!(c?.name && c.kind && c.kind!=='rv_phone');
  function select(paired,c,id) {
    body=paired ? (eligible(c) ? {name:c.name,kind:c.kind,id} : {}) : null;
  }
  // direct: the host pressed Use this camera in Setup, so the Picture draws a camera of this PC itself. The phone wins.
  function state(ready,visible,c,id,direct=false) {
    const phoneSelected=held||ready;
    if(direct&&!phoneSelected)return {phoneSelected:false,bodyRequested:false,phoneOnly:true,desktop:false,sceneReady:true,direct:true};
    const paired=!!(body&&eligible(c)&&body.name===c.name&&body.kind===c.kind&&(!body.id||body.id===id));
    const desktop=!!(visible&&(!phoneSelected||ready&&paired));
    const phoneOnly=!!(ready&&!desktop);
    return {phoneSelected,bodyRequested:!!body,phoneOnly,desktop,sceneReady:desktop||phoneOnly};
  }
  return {track,state,select,yield(){held=false;body=null;},requested:()=>!!body};
}

/**
 * startOneClick(opts) -> { port, state(), stop(), done (resolves when it stopped by itself) }
 * opts (all optional; the env overrides above are the defaults): port, obsUrl, obsConfig, recordFile, profileDir,
 * chromeArgs, noChrome, stay, logFile, windows (a stand-in for win-windows.js in tests).
 */
async function startOneClick(opts = {}) {
  const port = Number(opts.port || process.env.VTUBER_PORT) || 8791;
  const obsUrl = opts.obsUrl || process.env.VTUBER_OBS_URL || '';
  const obsConfig = opts.obsConfig || process.env.VTUBER_OBS_CONFIG || '';
  // A run on any port but the show's own is a test: it must name its pretend OBS and a fixture settings file, so it can
  // never reach the real OBS (port 4455) or read the real OBS settings (under %APPDATA%\obs-studio).
  const embedded = !!opts.embedded;
  const privatePreview = opts.privatePreview;
  // This port belongs only to the two windows of an unpackaged private
  // launch. A bad option must not fall back to a normal OBS-writing run.
  // Show 3.1: the same two paired windows and restricted server on its OWN port, with the audience connected.
  // Never port 18791, never LIVE_LINK_PRIVATE_29, pinned files only, its own D: profile.
  const show31 = opts.show31 === true, preview31 = opts.preview31 === true;
  if (show31 || preview31 || port === 8797 || process.env.LIVE_LINK_SHOW_31 !== undefined) {
    const key = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
    const profile = typeof opts.dataDir === 'string' && path.resolve(opts.dataDir);
    const home = profile && path.dirname(path.dirname(profile));
    // The installed app: these files sit in its own resources folder, and the profile is that person's normal LIVE Link folder.
    const installed = !preview31 && typeof process.resourcesPath === 'string' && path.relative(path.join(process.resourcesPath, 'vtuber'), ROOT) === '';
    if (!show31 || port !== 8797 || !Array.isArray(opts.ports) || opts.ports.length !== 1 || opts.ports[0] !== port ||
        !embedded || !process.parentPort || (process.platform !== 'win32' && !(process.platform === 'darwin' && installed)) || process.env.LIVE_LINK_SHOW_31 !== '1' ||
        process.env.LIVE_LINK_PRIVATE_29 !== undefined || process.env.LIVE_LINK_LOCAL_VTUBER !== undefined ||
        process.env.VTUBER_PHONE !== '0' || preview31 !== (process.env.LIVE_LINK_SHOW_31_PREVIEW === '1') ||
        Object.keys(process.env).some(k => /^VTUBER_/i.test(k) && !/^VTUBER_(?:PHONE|HOST_CONFIG)$/i.test(k)) ||
        opts.test !== false || opts.windowCapture !== false || opts.returning || opts.privateCheck !== true ||
        obsUrl || obsConfig || opts.soundCmd || opts.recordFile || opts.obsControlFile || opts.phoneLink ||
        !key(privatePreview?.board) || !key(privatePreview?.run) || privatePreview.board === privatePreview.run ||
        !profile || path.basename(profile) !== 'vtuber' ||
        (!installed && (path.basename(path.dirname(profile)) !== 'Profile' ||
        path.basename(home) !== (preview31 ? 'data-preview' : 'data') || path.basename(path.dirname(home)) !== 'RV31-Show')) ||
        !fs.lstatSync(profile).isDirectory() || path.relative(profile, fs.realpathSync.native(profile)) !== '' ||
        !fs.existsSync(path.join(ROOT, 'VTUBER_PIN.json'))) {
      throw new Error('Show 3.1 requires its dedicated LIVE Link launch');
    }
  } else if (port === 18791 || privatePreview !== undefined || process.env.LIVE_LINK_PRIVATE_29 === '1') {
    const key = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
    const profile = typeof opts.dataDir === 'string' && path.resolve(opts.dataDir);
    if (port !== 18791 || !Array.isArray(opts.ports) || opts.ports.length !== 1 || opts.ports[0] !== port ||
        !embedded || !process.parentPort || process.platform !== 'win32' || process.env.LIVE_LINK_PRIVATE_29 !== '1' ||
        process.env.LIVE_LINK_LOCAL_VTUBER !== '1' || process.env.VTUBER_PHONE !== '0' ||
        Object.keys(process.env).some(k => /^VTUBER_/i.test(k) && !/^VTUBER_(?:PHONE|HOST_CONFIG)$/i.test(k)) ||
        opts.test !== false || opts.windowCapture !== false || opts.returning || opts.privateCheck !== true ||
        obsUrl || obsConfig || opts.soundCmd || opts.recordFile || opts.obsControlFile || opts.phoneLink ||
        !key(privatePreview?.board) || !key(privatePreview?.run) || privatePreview.board === privatePreview.run ||
        !profile || path.basename(profile) !== 'vtuber' || path.basename(path.dirname(profile)) !== 'ReactivVibe LIVE Link Private 29' ||
        !fs.lstatSync(profile).isDirectory() || path.relative(profile, fs.realpathSync.native(profile)) !== '' ||
        !fs.existsSync(path.join(ROOT, '.git')) || fs.existsSync(path.join(ROOT, 'VTUBER_PIN.json'))) {
      throw new Error('A private fitting requires its dedicated LIVE Link launch');
    }
  }
  // (inside LIVE Link the next free place 8792 - 8795 is a real run too: only then may the caller say "not a test")
  const test = opts.test === false && embedded && (privatePreview || EMBED_PORTS.includes(port)) ? false : opts.test === true ? true : port !== 8791;
  // can the page be handed the camera's window? Chrome: yes. Inside LIVE Link: on Windows (by its window number).
  const windowCapture = !embedded ? true : opts.windowCapture !== undefined ? !!opts.windowCapture : process.platform === 'win32';
  const host = (m) => { if (opts.onHost) { try { opts.onHost(m); } catch { /* the parent's problem */ } } };
  const dataDir = opts.dataDir ? path.resolve(opts.dataDir) : null;
  const kept = (name, fallback) => (dataDir ? path.join(dataDir, name) : fallback);
  if (test) {
    if (!obsUrl) throw new Error('a test run (port ' + port + ') needs VTUBER_OBS_URL: it must never reach the real OBS');
    if (!obsConfig) throw new Error('a test run (port ' + port + ') needs VTUBER_OBS_CONFIG (a fixture file): it must never read the real OBS settings');
    let u = null;
    try { u = new URL(obsUrl); } catch { /* checked below */ }
    if (!u || !u.port || u.port === '4455') throw new Error('a test run must name a pretend OBS on its own port (never 4455): ' + obsUrl);
    const real = process.env.APPDATA ? path.resolve(process.env.APPDATA, 'obs-studio').toLowerCase() : null;
    if (real && path.resolve(obsConfig).toLowerCase().startsWith(real)) throw new Error('a test run must never read the real OBS settings');
  }
  const testDir = path.join(ROOT, 'tmp', 'v3', 'run-' + port);
  const recordFile = opts.recordFile || process.env.VTUBER_RECORD || kept('vtuber-obs.json', test ? path.join(testDir, 'vtuber-obs.json') : path.join(ROOT, 'vtuber-obs.json'));
  // OBS SCENES FROM THE BOARD (obs-control.js): the host's own switch, kept by LIVE Link in the data folder. Read each
  // time it is asked; no data folder (the desktop-shortcut VTuber) = no file = OFF. opts.obsControlFile: tests.
  const obsControlFile = opts.obsControlFile || (dataDir ? path.join(dataDir, obsControl.FILE) : '');
  const profileDir = opts.profileDir || process.env.VTUBER_PROFILE || (test ? path.join(testDir, 'chrome') : path.join(ROOT, 'tracking', 'chrome-vtuber'));
  let chromeArgs = opts.chromeArgs || [];
  if (!opts.chromeArgs && process.env.VTUBER_CHROME_ARGS) { try { chromeArgs = JSON.parse(process.env.VTUBER_CHROME_ARGS); } catch { chromeArgs = []; } }
  const noChrome = embedded ? true : opts.noChrome !== undefined ? opts.noChrome : process.env.VTUBER_NO_CHROME === '1';
  // the primary screen's work area, for the VTuber window's size: read once while the rest starts (opts.workArea: tests)
  const workArea = opts.workArea !== undefined ? Promise.resolve(opts.workArea) : noChrome || opts.chromeCmd ? Promise.resolve(null) : primaryWorkArea();
  const stay = embedded ? true : opts.stay !== undefined ? opts.stay : process.env.VTUBER_STAY === '1';
  const W = privatePreview ? NO_WINDOWS : opts.windows || (process.platform === 'win32' ? win : NO_WINDOWS);
  const logFile = opts.logFile !== undefined ? opts.logFile : kept('vtuber.log', test ? path.join(testDir, 'vtuber.log') : path.join(ROOT, 'tmp', 'vtuber.log'));
  let logLines = 0;
  const log = (text) => {
    if (privatePreview) return; // keep private camera names and URLs out of logs
    host({ t: 'log', line: String(text) });              // (never names, comments or the password: see the callers)
    if (!logFile) return;
    try {
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      // inside LIVE Link the log is never cleared by hand: kept to about 1 MB (looked at every 200 lines)
      if (embedded && logLines++ % 200 === 0) { try { if (fs.statSync(logFile).size > 1000000) fs.renameSync(logFile, logFile + '.old'); } catch { /* no log yet */ } }
      fs.appendFileSync(logFile, new Date().toISOString() + ' ' + text + '\n');
    } catch { /* no log */ }
  };
  // the Mask's files: the gift list (git-tracked defaults; his own copy wins and is git-ignored) and his resting face
  const giftsDefault = path.join(ROOT, 'mask', 'gifts.json');
  const giftsOwner = opts.giftsFile || kept('gifts-owner.json', test ? path.join(testDir, 'gifts-owner.json') : path.join(ROOT, 'gifts-owner.json'));
  const restFile = opts.restFile || kept('mask-rest.json', test ? path.join(testDir, 'mask-rest.json') : path.join(ROOT, 'tracking', 'mask-rest.json'));
  // V9: the host's own show signs (uploaded in the VTuber window). Inside LIVE Link: its data folder (never the app's own
  // files, which are read-only once packaged); the desktop-shortcut VTuber: a git-ignored folder next to it; a test: its own.
  const signDir = opts.signDir || kept('signs', test ? path.join(testDir, 'signs') : path.join(ROOT, 'signs-owner'));
  let soundCmd = opts.soundCmd || null;
  if (!soundCmd && process.env.VTUBER_SOUND_CMD) { try { const c = JSON.parse(process.env.VTUBER_SOUND_CMD); if (Array.isArray(c) && c.length) soundCmd = c.map(String); } catch { soundCmd = null; } }
  const base = 'http://127.0.0.1:' + port;
  // ?oneclick=1: the avatar page hides the avatar by itself when this app is gone (a crash must never leave him covered).
  // &run=: a new stamp on every start, so OBS loads the page again (a page OBS tried before this app ran never retries).
  const stamps = new Set();
  let avatarUrl = '';
  const newStamp = () => { const st = privatePreview?.run || crypto.randomBytes(24).toString('hex'); stamps.add(st); avatarUrl = base + '/avatar.html?oneclick=1&run=' + st; return st; };
  let stamp = newStamp();
  // the relay takes messages only from this run's own pages: the page window (a cookie its Chrome got with vtuber.html)
  // and the avatar page in OBS (its address carries the stamp). Pages of the earlier VTuber (v2 control / tracker pages,
  // which reconnect by themselves) still get the messages, but nothing they send is taken: no second face, no ON / OFF.
  const COOKIE = 'vt3_' + port, TOKEN = crypto.randomBytes(16).toString('hex');
  const ownPage = (req) => String((req && req.headers.cookie) || '').split(/;\s*/).includes(COOKIE + '=' + TOKEN);
  // LIVE Link seeds this extra HttpOnly cookie in the board partition via
  // private IPC. It is never issued by the HTTP server or included in a URL.
  const lookProof = embedded && !test && typeof opts.getLookScope === 'function' ? crypto.randomBytes(32).toString('hex') : '';
  const lookBoard = req => !!lookProof && ownPage(req) && req.headers.host === '127.0.0.1:' + port &&
    String(req.headers.cookie || '').split(/;\s*/).includes('vtlook_' + port + '=' + lookProof);
  const lookThemes = new Set(['crimson','blue','pink','violet','gold','mint','granite','aurora',
    'ember','orchid','pine','lime','copper','broadcast','crown','field','sepia','sunset','frost','voltage']);
  const currentLookScope = () => {
    const scope = opts.getLookScope?.();
    return typeof scope === 'string' && /^[0-9a-f]{32}$/.test(scope) ? scope : '';
  };
  // Rehearsals must isolate artwork by the same authenticated host as Show.
  // An older PC-wide sign cannot be assigned to an account by its filename.
  // Hosts can import their own original file from the system picker.
  const boardSigns=show31&&!preview31&&embedded&&!test&&dataDir
    ?require('./sign-preferences.js').scopedSigns(dataDir,null,currentLookScope):null;
  const castAccess = lookProof && embedded && !test ? opts.castAccess : null;
  const boardCookie = 'vtboard_' + port + '=' + crypto.createHmac('sha256', lookProof).update('cast-board-v1').digest('hex');
  const hasCookie = (req,cookie) => String(req.headers.cookie || '').split(/;\s*/).includes(cookie);
  // The appearance proof is scoped to /api/vt/. Artwork operations on
  // /api/signs instead need the board's existing process-local root proof.
  const signLocation=boardSigns?req=>{
    const admin=req.method==='PUT'||req.method==='DELETE'||/^\/api\/signs\/?(?:\?|$)/.test(req.url);
    if(admin&&(!lookProof||!ownPage(req)||!hasCookie(req,boardCookie)))return null;
    return boardSigns.directory(req);
  }:signDir;
  const castBoard = req => !!castAccess && req.headers.host === '127.0.0.1:' + port &&
    ownPage(req) && hasCookie(req,boardCookie);
  // A worker in the Show board partition needs both process-local cookies
  // and the same origin. Only the exact tracking endpoint gets this role.
  const trackerRequest = req => !!privatePreview && show31 && req.url === '/ws?tracker=1' &&
    req.headers.origin === base && castBoard(req);
  let ignored = 0;
  function accept(req) {
    const q = new URLSearchParams((req.url || '').split('?')[1] || '');
    if (show31 && q.has('tracker')) return trackerRequest(req) ? { kind:'tracker' } : null;
    const avatar = q.get('oneclick') === '1' && stamps.has(q.get('run') || '');
    if (avatar) return { kind:'avatar', only:AVATAR_SENDS, menuSource:true,
      castViewer:!!castAccess && req.headers.origin === base && req.headers.host === '127.0.0.1:' + port &&
        q.get('run') === stamp && hasCookie(req,castCookie) };
    if (ownPage(req)) {
      const hostBoard = q.get('hostBoard') === '1';
      return { kind:'page', hostBoard, menuSource:false,
        castBoard:hostBoard && req.headers.origin === base && castBoard(req) };
    }
    if (ignored++ < 5) log('a page of an earlier VTuber (or of an earlier start) joined the relay: nothing it sends is taken');
    return null;
  }
  // The OBS page gets a distinct read-only cookie. It cannot become the
  // Show window or authorize any control, camera or WebSocket operation.
  let castCookie = 'vtcast_' + port + '=' + crypto.randomBytes(16).toString('hex');
  const stamped = q => q.get('oneclick') === '1' && stamps.has(q.get('run') || '');
  // The two temporary partitions receive distinct, process-local cookies
  // only after presenting their own boot key. Never rely on port or origin
  // alone. The portrait may read approved assets but cannot act as Show.
  function privateFaceCam() {
    return !!(privatePreview && S.on && !S.stopping && S.lastAvatar?.on && S.lastAvatar?.mask &&
      S.lastAvatar?.camMode && S.setup === 'launched' && (Date.now() - S.pageSeenAt < DESK_GONE_MS || Date.now() < S.restartUntil));   // restartUntil: a desk that crashed is on its way back
  }
  function privateAccess(req, socket) {
    const h = req.headers, url = req.url || '', [route, query] = url.split('?');
    if (!privatePreview || h.host !== '127.0.0.1:' + port || ![18791, 8797].includes(port) || (h.origin && h.origin !== base) ||
        (!socket && h['sec-fetch-site'] && !['none', 'same-origin'].includes(h['sec-fetch-site']))) return false;
    const board = ownPage(req);
    const portrait = String(h.cookie || '').split(/;\s*/).includes(castCookie);
    if (socket) {
      if (h.origin !== base || board === portrait) return false;
      if (show31 && route === '/ws' && new URLSearchParams(query).has('tracker')) return trackerRequest(req);
      return board ? (['/', '/ws', '/phone'].includes(route) || url === '/phone-video?fit=1') :
        (route === '/ws' && stamped(new URLSearchParams(query))) ||
        (url === '/phone-video?portrait=1' && privateFaceCam());
    }
    if (route === '/vtuber.html') return !portrait && req.method === 'GET' && url === '/vtuber.html?private29=' + privatePreview.board;
    if (route === '/avatar.html') return !board && req.method === 'GET' && url === '/avatar.html?oneclick=1&run=' + privatePreview.run;
    if (board === portrait || route === '/' || h['sec-fetch-dest'] === 'document' ||
        (route === '/api/pic' && !(show31 && !preview31 && req.method === 'GET')) || route === '/api/tiktok-event') return false;
    if (route === '/tracking/tracker.html') return board && req.method === 'GET' &&
      url === '/tracking/tracker.html?embed=1' && (!h['sec-fetch-dest'] || h['sec-fetch-dest'] === 'iframe');
    // Never seed this fitting from an owner-specific checkout calibration.
    const decoded = decodeURIComponent(route);
    if (/\.html(?:[. \/\\:]|$)|(?:calib-owner|calib-saved|mask-rest[^/\\]*)\.json/i.test(decoded)) return false;
    if (board) return true;
    if (url === '/api/vt/phone?portrait=1') return req.method==='GET' && privateFaceCam();
    return ['GET','HEAD'].includes(req.method) && (!route.startsWith('/api/') ||
      ['/api/vt/gifts', '/api/vt/mask-rest', '/api/vt/boost-video', '/api/vt/boost-video-file', ...(show31 && !preview31 ? ['/api/pic'] : [])].includes(route) || route.startsWith('/api/signs/'));
  }
  const headers = req => {
    const [page,query] = (req.url || '').split('?');
    if (page === '/vtuber.html') return { 'Set-Cookie': COOKIE + '=' + TOKEN + '; Path=/; HttpOnly; SameSite=Strict' };
    if (!test && page === '/avatar.html' && stamped(new URLSearchParams(query)) && new URLSearchParams(query).get('run') === stamp) {
      return { 'Set-Cookie': castCookie + '; Path=/; HttpOnly; SameSite=Strict' };
    }
    return null;
  };
  const cast = test ? null : {
    dataDir: embedded ? dataDir : null, log, access:castAccess,
    authorize(req,from,model) {
      if (!castAccess || req.headers.host !== '127.0.0.1:' + port) return false;
      if (!model && castBoard(req)) return !from || from.pathname === '/vtuber.html';
      if (!hasCookie(req,castCookie)) return false;
      return !from || (from.pathname === '/avatar.html' && stamped(from.searchParams) && from.searchParams.get('run') === stamp);
    },
    onFallback(next) {
      // Do not run an OBS command on a permission change. Stop any
      // obsolete private portrait or high-rate hand request immediately.
      S.lastAvatar = next;
      pictureAt = 0;
      if (privatePreview) phoneRelay.stopPortrait();
      const needed = needsPhoneHands(next);
      if (S.needed !== needed) {
        S.needed = needed;
        if (ownPhone) ownPhone.setHandsNeeded(needed);
        if (opts.onHost) host({ t:'phone-hands', needed });
      }
      syncMusic();
    },
  };
  try { fs.mkdirSync(path.dirname(recordFile), { recursive: true }); } catch { /* saved later or not at all */ }

  // ---------------------------------------------------------------- what was added to OBS (kept on this PC, git-ignored)
  let record = { items: [], input: null, camera: null, projector: null, lastTitle: null };
  try { const r = JSON.parse(fs.readFileSync(recordFile, 'utf8')); if (r && typeof r === 'object') record = { ...record, ...r, items: Array.isArray(r.items) ? r.items : [] }; } catch { /* first run */ }
  if (privatePreview) record = { items:[], input:null, camera:record.camera, cameraWhy:record.cameraWhy, projector:null, lastTitle:null, cameraFrames:record.cameraFrames, deskCamera:record.deskCamera };
  const deskCamera = require('./js/v9/camera-desk-state.js').createDeskCamera({ record, save:()=>saveRecord() });
  // B2 (fix round): `pickerSeen` / `noWindowFor` written before rule 2 came from a 7 s timeout alone (a slow start was
  // taken for Chrome's share list, and two of them put every later start on the slower way). They prove nothing: dropped
  // here, in code, the first time this version reads the record. From rule 2 on only a share list that was really seen
  // as a window counts, and a good start clears the count.
  const PICKER_RULE = 2;
  let recordMigrated = '';
  if (record.pickerRule !== PICKER_RULE) {
    if (record.pickerSeen || record.noWindowFor) recordMigrated = 'earlier share-list counts dropped (pickerSeen ' + (record.pickerSeen || 0) + ', noWindowFor ' + (record.noWindowFor || 'none') + '): they came from the old 7 s rule';
    delete record.pickerSeen; delete record.noWindowFor;
    record.pickerRule = PICKER_RULE;
  }
  const saveRecord = () => { try { fs.writeFileSync(recordFile + '.tmp', JSON.stringify(record, null, 1)); fs.renameSync(recordFile + '.tmp', recordFile); } catch (e) { log('could not save the record: ' + e.message); } };

  const S = {
    obs: 'closed', camera: null, cameraWhy: '', cameras: [], view: { turn: 0, flip: 'none' }, program: '',
    avatar: { placed: 0, scenes: [], problem: null, removed: false },
    projector: { state: 'none', title: '', hwnd: 0, ours: false },
    on: false, lastAvatar: null, startedAt: Date.now(),
    pageSeenAt: 0, pageEver: false, chrome: null, chromeNeedle: '', chromeStartedAt: 0, chromeExitedAt: 0, noChild: !!noChrome,
    restartUntil: 0, restartAt: 0, stopping: false, onAirOther: null,
    lifeAt: 0, watch: { stage: 0, from: 0 }, avatarSilent: false,       // the avatar page in OBS: its last word, the watchdog
    projectorShown: false, projectorAllowed: false,                     // the camera window opens once a run (or on a camera pick)
    chromeMajor: '', noWindowRun: false, pageMajor: '',                 // Chrome showed its share list: the slower way
    noWindowUntil: 0, windowTimeouts: 0, wasSlower: false,              // the window came too late: the slower way for a minute, then one more try
    rates: null, ratesAt: 0, ratesWarnAt: 0, ratesShed: 0,              // B3: what the page measured, for one log line a minute
    music: false, giftsRev: 0, restRev: 0, events: 0, eventsSeenAt: 0,
  };
  let stopCalled = false;
  const stampOf = (file) => { try { return Math.round(fs.statSync(file).mtimeMs); } catch { return 0; } };
  /** the gift list in use: his copy when there is a readable one, else the defaults */
  function readGifts() {
    for (const [file, mine] of [[giftsOwner, true], [giftsDefault, false]]) {
      try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); const rows = Wire.cleanGiftRows(Array.isArray(j) ? j : j && j.rows); if (rows && rows.length > 1) return { rows, mine }; } catch { /* the next one */ }
    }
    return { rows: Wire.cleanGiftRows([{ upTo: 9, effect: 'chip' }, { upTo: 199, effect: 'barrage' }, { upTo: 999, effect: 'grow' }, { effect: 'shatter' }]), mine: false };
  }
  S.giftsRev = stampOf(giftsOwner) || 1; S.restRev = stampOf(restFile);
  // Everybody's own scan is in a second file: an older LIVE Link writes the first one whole (js/host28/host-scans.js).
  const restPeople = restFile.replace(/(?:\.json)?$/i, '-people.json');
  const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
  const readRest = () => HostScans.join(readJson(restFile), readJson(restPeople));
  const facesOf = (rest) => ({ ...HostScans.stamps(rest, S.restRev), old: HostScans.guessed(rest) });
  // A file that cannot be read is copied aside before it is written over: it may still be somebody's only scan.
  const keepDamaged = (file, good) => {
    let text; try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
    let n = null; try { n = JSON.parse(text); } catch { /* damaged */ }
    if (!good(n)) fs.copyFileSync(file, file.replace(/(?:\.json)?$/i, '.damaged-' + stampOf(file) + '.json'));
  };
  S.faces = facesOf(readRest());      // whose face scans this computer has (times only)
  const link = new ObsLink({ url: obsUrl || undefined, configFile: obsConfig || undefined });
  const OBS_31 = {scene:'LIVE Link · Show 3.1', input:'LIVE Link · Picture 3.1', window:'Show 3.1 · Picture:Chrome_WidgetWin_1:electron.exe'};
  const sceneNames = show31 ? [OBS_31.scene, OBS_31.input] : ['LIVE Link · Private 2.9', 'LIVE Link · Picture 2.9'];
  let privateScene=null, sceneJob=null, sceneOwner='', savedScene=false, triedScene=false;
  let privateBackup=null, heldCamera=false;       // the camera and card under the picture (obs-backup.js, playtest item 93)
  let lastPictureHealth='', pictureLoggedAt=0;
  // Status only. Keep output metadata here and never feed this into lens or scene permission.
  function deskOutputCheck(call) {
    let epoch, replayOn=false, pending=false, next=0, expires=0, value='unknown', rev=0;
    return {
      replay(data,id=epoch) {
        epoch=id; replayOn=data?.outputActive===true;
        ++rev; next=Date.now()+5000; expires=next;
        value=replayOn?'active':'unknown';
      },
      stopped() {
        // A recently stopped stream may be the sole active item in the old list.
        // Preserve explicit replay evidence, otherwise wait for another list.
        ++rev;
        if(!replayOn)expires=0;
      },
      sample(id) {
        const now=Date.now();
        if(epoch!==id){epoch=id; replayOn=false; ++rev; next=expires=0;}
        if(!pending&&now>=next){
          pending=true; next=now+5000;
          const request=rev;
          Promise.resolve().then(call).then(r=>{
            if(request!==rev)return;
            const list=r?.outputs;
            value=!Array.isArray(list)||!list.length?'unknown':
              list.some(x=>x?.outputActive===true||x?.outputPaused===true||x?.outputReconnecting===true)?'active':
              list.every(x=>x?.outputActive===false&&!x.outputPaused&&!x.outputReconnecting)?'clear':'unknown';
            if(value!=='active')replayOn=false;
            expires=now+7000;
          }).catch(()=>{if(request===rev)expires=0;}).finally(()=>{pending=false;});
        }
        return now<expires?value:'unknown';
      }
    };
  }
  let deskOutputs=null;
  let inspectPortrait=null, sceneResult=null, privateFrameAt=0, sceneGeneration=0;
  if (privatePreview) {
    // This one capability is held by the exact-window scene helper only.
    // The web page, tracker and every other relay remain strictly read-only.
    const direct = link.call.bind(link);
    const read = show31 && process.platform === 'darwin' ? require('./obs-mac.js').createMacCall(direct, {dir:dataDir, names:OBS_31}) : direct;
    if(show31) deskOutputs=deskOutputCheck(()=>read('GetOutputList',{},1400));
    if(show31) privateBackup=require('./obs-backup.js').createBackup?.({call:read,dir:dataDir,names:OBS_31,permitted:()=>backupPermitted()});
    if(show31) inspectPortrait=require('./portrait-health.js').createMonitor((k,d)=>read(k,d,1400),OBS_31,Date.now,privateBackup);
    privateScene = require('./obs-picture.js').createPictureLink({call:read, dir:dataDir, permitted:scenePermitted,
      ...(show31 ? {names:OBS_31,below:privateBackup} : {})});
    const permitted = new Set([...SHOT_REQUESTS, 'GetInputSettings', 'GetVideoSettings', 'GetSceneList',
      'GetSceneItemList', 'GetGroupSceneItemList', 'GetStreamStatus', 'GetRecordStatus', 'GetVirtualCamStatus']);
    link.call = (kind, ...args) => permitted.has(kind) ? read(kind, ...args) : Promise.reject(new Error('Read-only preview'));
  }
  // ---------------------------------------------------------------- the Mask: its music, its viewer events
  // a test run never listens to the real PC: only to a pretend helper it names itself
  const meteredShow = show31 && !preview31 && !test && !!privatePreview;
  let musicMode='desktop', musicInputs=0, musicPulse=0, musicLevel=0, musicList='idle';
  function eligibleMusic(inputs){
    return inputs.filter(i=>{
      if(!i||typeof i.inputName!=='string'||!i.inputName.trim())return false;
      const kind=i.unversionedInputKind||i.inputKind;
      return METER_KINDS.includes(kind)&&(!meteredShow ||
        (musicMode==='app'?kind==='wasapi_process_output_capture':
        musicMode==='desktop'&&kind!=='wasapi_process_output_capture'));
    }).map(i=>i.inputName);
  }
  function musicState(){
    const age=Date.now()-musicPulse;
    const recent=S.music&&musicMode!=='off'&&link.state==='ok'&&musicList==='ready'&&musicInputs>0&&musicPulse>0&&age>=0&&age<450;
    return {mode:musicMode,level:recent?musicLevel:0,
      status:musicMode==='off'?'off':!S.music?'paused':link.state!=='ok'?'disconnected':
        musicList==='error'?'error':musicList!=='ready'?'waiting':!musicInputs?'missing':!recent?'waiting':musicLevel>0?'signal':'quiet'};
  }
  const sound = createSound({
    log: (t) => log(t), cmd: soundCmd, allowReal: !privatePreview && !test && String(process.env.VTUBER_SOUND || '').toLowerCase() !== 'off',
    // Connected shows consume only the whitelisted OBS output peaks.
    // Keep the host meter independent of the smoothed animation envelope.
    metersOnly:meteredShow,
    onMeter:(peak,at,level)=>{
      if(!meteredShow||!S.on||!S.music||!musicInputs||link.state!=='ok')return;
      musicPulse=at;
      musicLevel=level===0 ? 0 : Math.min(100,peak<.005 ? Math.round(peak*1000)/10 : Math.round(peak*100));
    },
    onAudio: (m) => {
      if(!app||!S.on||!S.music)return;
      if(meteredShow){
        if(m.s!=='obs'||!musicInputs||link.state!=='ok')return;
        // The meter can include other desktop sounds. It never proves a song is playing.
        // A practice song sends its own level. Two at once would fight.
        if(typeof practiceSong==='object'&&practiceSong?.playing())return;
      }
      app.broadcast(m);
    },
  });
  link.on('event', (type, data) => { if (type === 'InputVolumeMeters') sound.meters(data); });
  const METER_KINDS = ['wasapi_output_capture', 'wasapi_process_output_capture', 'pulse_output_capture', 'coreaudio_output_capture'];
  const METERS = 1 << 16;
  let meterRequest = 0, meterRetry = null;
  async function meterInputs(retry = true) {
    const request = ++meterRequest;
    clearTimeout(meterRetry); meterRetry = null;
    musicPulse=musicLevel=musicInputs=0;musicList='loading';
    sound.meterInputs(null);
    if (!S.music || link.state !== 'ok') return;
    try {
      const r = await link.call('GetInputList', {});
      // Off, a new show or a reconnect invalidates the prior input list.
      if (request !== meterRequest || !S.music || link.state !== 'ok') return;
      if(!Array.isArray(r?.inputs))throw new Error('OBS input list unavailable');
      const names=eligibleMusic(r.inputs);
      musicList='ready';
      musicInputs=names.length;
      sound.meterInputs(names);
    } catch {
      if(request===meterRequest)musicList='error';
      // A slow first reply should not permanently strand an OBS-only host.
      // Retry once while this same show and this same connection still own it.
      if (retry && request === meterRequest && S.music && link.state === 'ok') {
        meterRetry = setTimeout(() => {
          if (request === meterRequest && S.music && link.state === 'ok') meterInputs(false);
        }, 1200);
        meterRetry.unref?.();
      }
    }
  }
  function setMusic(on) {
    if (privatePreview && !meteredShow) return;
    if (meteredShow && musicMode==='off') on=false;
    if (on === S.music) return;
    S.music = on;
    log(on ? 'Music analysis on for the current show' : 'the music is no longer listened to');
    sound.want(on);
    const subscriptions = link.subs || 0;
    link.subscribe(on ? subscriptions | METERS : subscriptions & ~METERS);
    meterInputs();
  }
  // The board keeps its Mask and Shuffle preferences while Off. Only an
  // accepted On and the latest live choice together may own the listener.
  function syncMusic() {
    const a = S.lastAvatar;
    // Plain classic portraits also consume meter accents in their enabled
    // hand effects. Pickup alone never needs the output meter.
    const classicHands = meteredShow && a?.guestHands === true &&
      (a.character === 'ryo' || a.character === 'melanie') &&
      ['fire', 'flow', 'space'].includes(a.hostHandMode);
    setMusic(!stopCalled && !S.stopping && S.on && a?.on === true &&
      (a.mask === true || classicHands || (typeof a.shuffle === 'string' && a.shuffle !== '') ||
       S.strobe === true || a.faceTfBeat === true || a.character === 'cat07' ||
       a.character === 'hatter15' || (meteredShow && typeof a.hostWorld==='string' && a.hostWorld!=='') || VENUES.includes(a.bg)));
  }
  /** a viewer event (from LIVE Link, or a "Try the effects" button): on to the avatar page, while the avatar is on air
   *  (the Mask, or Ryo / Melanie: round 5, their gift missiles) */
  function fireEvent(ev) {
    if (!app || !S.on) return false;
    if (ev.type !== 'audience' || !ev.voteAt) S.events++;
    app.broadcast({ t: 'mask-event', e: ev });
    return true;
  }
  // In-app answers have a separate allowance. Only the last room
  // generation and source clock are retained here, never the answers.
  const rateOk = createRate();
  let voteRoom = 0, votePulseAt = 0;
  /**
   * One viewer event, whichever door it came through (the HTTP door below, or LIVE Link handing it over inside the app):
   * every field checked and clipped, the same caps. -> 'bad' | 'rate' | 'ok' (on to the avatar page) | 'off' (taken, the
   * avatar is not on air). Names and comment text are never written to disk (not to the log either).
   */
  // 3.1: a real room is live, by LIVE Link's own word (sent every 3 s from the TikTok link's state).
  let liveRoom = false;
  const roomIsLive = () => show31 && !preview31 && liveRoom;
  // Test Mochis are local practice props. The desk may add, cue or clear them; nothing may add or cue one while the room is live.
  const tellTestMochis = () => { try { app?.broadcast({ t:'v8-cmd', action:'test-mochi', op:'live', live:roomIsLive() }); } catch { /* no page yet */ } };
  const testMochi = (msg, who) => {
    if (!show31 || who?.kind === 'avatar' || !['add','clear','cue'].includes(msg.op)) return false;
    if (msg.op !== 'clear' && roomIsLive()) { tellTestMochis(); return false; }
    return true;
  };
  // The practice song that plays on the desk, on the picture: hype bar, background, Mochis. The same three limits.
  const mayPractice = () => show31 && !preview31 && process.env.LIVE_LINK_SHOW_31_HARDWARE === '1' && !roomIsLive();
  const practiceSong = createPracticeSong({ allowed: () => mayPractice() && !S.stopping, music: () => S.on && S.music, broadcast: (m) => app?.broadcast(m) });
  const practiceSongFrom = (msg, who) => who?.kind === 'page' && who.hostBoard === true && practiceSong.take(msg);
  // Sample cards on the picture. Only in practice (the website is off), only for the paired desk, never while a room is live.
  const PRACTICE_CARDS = true;
  const practiceCard = (msg, who) => PRACTICE_CARDS && show31 && !preview31 && process.env.LIVE_LINK_SHOW_31_HARDWARE === '1' &&
    who?.kind === 'page' && who.hostBoard === true && !roomIsLive() &&
    ['arrive','intro','boost','award','badge','pass','gold','placed','gift-rose','gift-heart','gift-galaxy'].includes(msg.kind);
  function takeEvent(raw, embedded = false) {
    // Private IPC from LIVE Link only. Never broadcast the aggregate as a
    // viewer event, put it in a URL or retain it outside this process.
    if(raw?.type==='attendance'){
      if(!embedded||raw.v!==2||!['idle','checking','ready','reconnecting','heartbeat','limited','account','unavailable','contract','retrying'].includes(raw.state))return 'bad';
      const natural=n=>Number.isSafeInteger(n)&&n>=0?n:0;
      S.attendance={state:raw.state,count:raw.count==null?null:natural(raw.count),
        ...(Number.isSafeInteger(raw.identified)&&raw.identified>=0?{identified:raw.identified}:{}),
        pending:natural(raw.pending),overflow:natural(raw.overflow),missing:natural(raw.missing)};
      return 'ok';
    }
    // Where the website link stands. For the private host windows only, like the attendance above.
    if(raw?.type==='site-link'){
      if(!embedded||raw.v!==2||!['pair','tiktok','test','site-off','down','ready'].includes(raw.why))return 'bad';
      S.siteLink={why:raw.why,kind:['arrive','boost','award','badge','pass','gold','placed','film'].includes(raw.kind)?raw.kind:'',
        at:Number.isSafeInteger(raw.at)&&raw.at>0?raw.at:0};
      return 'ok';
    }
    // Only the desktop app can supply a verified local crowd. HTTP clients
    // can't add viewers, inject profile keys, or change the room counters.
    if (raw?.type === 'audience' && !embedded) return 'bad';
    // The watch over the picture (core/picture-guard.js). `hold`: the desk closed by itself and is loaded again; its silence is no OFF.
    if(raw?.type==='rescue'){
      if(!embedded)return 'bad';
      if(raw.hold===true){S.restartAt=Date.now();S.restartUntil=S.restartAt+45000;heldCamera=!!S.lastAvatar?.deskCam;}
      if(typeof raw.layers==='boolean')privateBackup?.allow({layers:raw.layers});
      return 'ok';
    }
    let ev = null;
    // V8 (V8-PHASE2.md C3 / C4): LIVE Link's show state (song on air, cover, hype rank, his grade) and its global keys
    // come through the same two doors. The show state goes to every page of this run (the avatar page draws it, the
    // window greys "Boss fight" while a song is on air) and is kept for a page that loads again; a key only while on air.
    // V9 ROLL CALL: the board's events (`rollcall`, `linked`) take the viewers' road to the avatar page, on a cap of
    // their own (a busy chat must never cost the roll call its `end`)
    if (raw && typeof raw === 'object' && (raw.type === 'rollcall' || raw.type === 'linked' || raw.type === 'songnext')) {      // (DEC 9: song-next answers take the same road and cap)
      try { ev = Wire.cleanEvent(raw); } catch { ev = null; }
      if (!ev) return 'bad';
      if (!rateOk(ev.type)) return 'rate';
      return fireEvent(ev) ? 'ok' : 'off';
    }
    if (raw && typeof raw === 'object' && (raw.type === 'show' || raw.type === 'control')) {
      try { ev = Wire.cleanAny(raw); } catch { ev = null; }
      if (!ev) return 'bad';
      if (!rateOk(ev.type)) return 'rate';
      if (ev.type === 'show') {
        const now = Date.now();
        // A keepalive or reconnect transmits an observation again. Its
        // original age must follow it through the local sticky relay.
        const rx = ev.context?.state === 'ready' ? ev.context.checkedAt :
          ev.context && ev.at ? Math.min(now, ev.at) : now;
        if (rx > now + 1500 || now - rx >= 15000 ||
            (embedded && ev.context && (ev.context.serial < (S.showSerial || 0) ||
              (ev.context.serial === S.showSerial && rx < S.showCheckedAt)))) return 'bad';
        if (embedded && ev.context) { S.showSerial = ev.context.serial; S.showCheckedAt = rx; }
        if (!S.showSeenAt) log('LIVE Link is sending the show state (song on air, hype)');
        S.showSeenAt = now;
        if(!embedded||S.lastAvatar?.audienceCards?.enabled!==true||!S.on)delete ev.moments;
        if (app) app.broadcast({ t:'v8-show', s:ev, rx });
        return 'ok';
      }
      // (a key also goes on while the avatar is OFF in OBS: the pages decide; the avatar page only acts while it is on air)
      // (release A: the control 'eat' = EAT IT goes on as action 'eat'; it is not the puppet move "eat a comment", which is 'tap' + name 'eat')
      if (!app) return 'off';
      // V9: the show sign's and the live overlay's keys go to the VTuber window (it owns the two switches and says so in its next `avatar` message)
      if (ev.action === 'sign' || ev.action === 'overlay') { app.broadcast({ t: 'v9-sign-cmd', what: ev.action, from: 'key' }); return S.on ? 'ok' : 'off'; }
      app.broadcast({ t: 'v8-cmd', action: ev.action === 'puppet' ? 'tap' : ev.action, name: ev.name, from: 'key' });
      return S.on ? 'ok' : 'off';
    }
    // Only trusted LIVE Link IPC may carry room state or answer stamps.
    // Ordinary HTTP comments and Try buttons keep their original path.
    try { ev = Wire.cleanEvent(raw, embedded && (!privatePreview || show31) && !test); } catch { ev = null; }
    if (!ev) return 'bad';
    // A running gift combo from LIVE Link: which one, how many so far, and whether this is its finish. `count` stays what is new.
    const cb = embedded && ev.type === 'gift' && raw.combo;
    if (cb && Number.isSafeInteger(cb.id) && cb.id > 0 && Number.isSafeInteger(cb.total) && cb.total > 0) ev.combo={id:cb.id,total:Math.min(cb.total,100000),end:cb.end===true};
    const now = Date.now();
    if (ev.type === 'audience') {
      if (embedded && Number.isSafeInteger(raw.line) && raw.line >= 0) S.stageLine = Math.min(raw.line, 9999);   // how many wait for a place: the host's own desk only
      else if (ev.reset) S.stageLine = 0;
      if (embedded) {      // who is up, for the host's own list only
        const up = S.stageUp = ev.reset || ev.roster ? new Map() : S.stageUp || new Map();
        for (const p of ev.viewers || []) { up.set(p.uid, p.name); if (up.size > 40) up.delete(up.keys().next().value); }
      }
      const fresh = ev.connected === true && now >= ev.voteAt && now - ev.voteAt < 10000;
      const next = fresh ? ev.voteRoom : 0;
      // A crowded second cannot swallow a reset or a room transition.
      if (!ev.reset && next === voteRoom && !rateOk('audience', now)) return 'rate';
      voteRoom = next;
      votePulseAt = fresh ? ev.voteAt : 0;
      if (ev.connected && !fresh) { ev.connected = false; ev.voteRoom = 0; }
      // A quiet-room pulse must not log a new viewer event or refresh
      // the host's "viewer events received" status.
      if (ev.voteAt) return fireEvent(ev) ? 'ok' : 'off';
    } else if (ev.type === 'comment' && ev.voteRoom) {
      if (voteRoom && ev.voteRoom !== voteRoom) return 'bad';
      if (now < ev.voteAt || now - ev.voteAt > 2000 ||
          !voteRoom || now < votePulseAt || now - votePulseAt >= 10000) {
        // A delayed message or a newly opened overlay without a heartbeat
        // can keep its ordinary chat event without entering a prompt.
        delete ev.voteRoom; delete ev.voteAt; delete ev.at; delete ev.v;
      }
      if (!rateOk('answer', now)) return 'rate';
    } else if (!rateOk(ev.type, now)) return 'rate';
    if (!S.eventsSeenAt) log('LIVE Link is sending viewer events');
    S.eventsSeenAt = Date.now();
    return fireEvent(ev) ? 'ok' : 'off';
  }
  const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
  /**
   * POST /api/tiktok-event (V4-MASK.md): only from this PC, never from a web page (no Origin), only with LIVE Link's
   * header; every field checked and clipped; 204. GET: { ok, v } so LIVE Link can see a VTuber is listening.
   * Names and comment text are never written to disk (not to the log either).
   */
  function tiktokApi(req, res) {
    const send = (code, obj, extra) => {
      const body = obj ? Buffer.from(JSON.stringify(obj)) : null;
      res.writeHead(code, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(body ? { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length } : {}), ...extra });
      res.end(body || undefined);
    };
    const refuse = (code, error, extra) => { req.resume(); send(code, { error }, extra); };
    if (!LOOPBACK.has(req.socket.remoteAddress || '')) return refuse(403, 'forbidden');
    if (req.headers.origin !== undefined || req.headers['sec-fetch-site'] !== undefined || req.headers['sec-fetch-mode'] !== undefined) return refuse(403, 'forbidden');   // a web page
    if (req.method === 'GET' || req.method === 'HEAD') { req.resume(); return send(200, { ok: true, v: 2 }, { 'X-VTuber-Events': '2' }); }   // (the header: this VTuber also takes v2 events, `show` and `control`)
    if (req.method !== 'POST') return refuse(405, 'method', { Allow: 'GET, POST' });
    if (req.headers['x-livelink-event'] !== '1') return refuse(403, 'forbidden');
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return refuse(415, 'send JSON');
    const MAX = 2048;
    if (Number(req.headers['content-length']) > MAX) return refuse(413, 'too big');
    const parts = []; let size = 0, over = false;
    req.on('data', (d) => { size += d.length; if (size > MAX) { over = true; if (size > 65536) req.destroy(); } else parts.push(d); });
    req.on('error', () => {});
    req.on('end', () => {
      if (over) return send(413, { error: 'too big' });
      let raw = null;
      try { raw = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { raw = null; }
      const took = takeEvent(raw);
      if (took === 'bad') return send(400, { error: 'not an event' });
      if (took === 'rate') return send(429, { error: 'slow down' }, { 'Retry-After': '1' });
      send(204, null);
    });
  }
  let app = null, col = null, camera = null;

  // ---------------------------------------------------------------- one job at a time
  let chain = Promise.resolve();
  const queue = (fn) => { const p = chain.then(fn, fn); chain = p.catch((e) => log('job failed: ' + (e && e.message))); return p; };

  // ---------------------------------------------------------------- the avatar: on / off
  function declineStart() {
    S.on = false; pictureAt = 0;
    syncMusic();
    if (S.lastAvatar?.on && app) {
      S.lastAvatar = { ...S.lastAvatar, on:false };
      app.broadcast(S.lastAvatar); // restore the controls' Off state too
    }
  }
  async function applyOn(on) {
    if (on && S.on) return;
    if (privatePreview) {
      // A busy PC can miss a beat of the chosen camera just as the host presses Start. It gets a few seconds; no camera at all is refused at once.
      for (const end = Date.now() + 8000; on && S.pageSeenAt && !S.stopping && !probing && S.lastAvatar?.on && deskCamera.near?.() && !outputState().sceneReady && Date.now() < end;) await sleep(150);
      if (on && (!S.pageSeenAt || S.stopping || probing || !outputState().sceneReady)) return declineStart();
      pictureAt = 0; S.on = !!on;
      return;
    }
    if (probing) {
      if (!on) return;
      const ticket = returnTicket;
      returnTicket = null;
      if (!ticket || ticket.until < Date.now() || ticket.signature !== signature || waitingForIdle ||
          !S.tracking || !S.fitted || !S.pageSeenAt || !await sameIdleScene(ticket.program)) return declineStart();
      // Only the selected scene may turn on during a private handoff.
      // The normal scene-change path follows any subsequent host switch.
      const shown = record.items.filter(x => x.scene === ticket.program);
      if (!S.lastAvatar?.on || S.stopping || !shown.length ||
          !await scene.setAvatarEnabled(link, shown, true)) return declineStart();
      if (!S.lastAvatar?.on || S.stopping) {
        await scene.setAvatarEnabled(link, shown, false);
        return declineStart();
      }
      probing = false; pictureAt = 0; S.on = true;
      syncMusic();
      return;
    }
    if (on && waitingForIdle) return declineStart();
    if (!!on !== S.on) pictureAt = 0;
    S.on = !!on;
    syncMusic();
    if (link.state === 'ok' && record.items.length) await scene.setAvatarEnabled(link, record.items, S.on);
  }
  /** The page is gone (closed, crashed) or the app stops: the avatar page is told OFF and the items are hidden in OBS. */
  function forceOff(why) {
    setMusic(false); // release immediately even when an OBS call is in the queue
    if (!S.on && !(S.lastAvatar && S.lastAvatar.on)) return Promise.resolve();
    log('avatar off: ' + why);
    if (S.lastAvatar && app) { S.lastAvatar = { ...S.lastAvatar, on: false }; app.broadcast(S.lastAvatar); }
    return queue(() => applyOn(false));
  }

  // ---------------------------------------------------------------- OBS: read, choose, add, open the camera's window
  // Output observation is read-only. LIVE Link never starts a stream,
  // recording or a virtual camera. A returning session must be confirmed
  // idle before any previously saved scene placement is restored.
  // A saved calibration is scoped to one visible source, device, transform
  // and program scene. Only a digest crosses into the setup guide.
  // Keep the device test local. A scene, display, capture card, browser,
  // virtual output or an unrecognised device cannot supply fitting pixels.
  let lensSource = null, lensRevision = 1, lensInputEpoch=0, lensDirty = false;
  const lensOutputs = new Set();
  const lensEvents = ['StreamStateChanged','RecordStateChanged','VirtualcamStateChanged'];
  let lensOutputKnown=false, lensCheckId=0;
  function revokeLens() { lensSource = null; lensDirty = true; ++lensRevision; ++lensInputEpoch; }
  function lensCandidate() {
    return privatePreview && S.on && S.lastAvatar?.camMode && S.lastAvatar.mask &&
      visibleCamera && link.state === 'ok' && !S.stopping && signature && lensSource?.digest === signature &&
      camera?.name === S.camera && camera.kind === lensSource.kind && privateInputId === lensSource.id ?
      lensRevision : 0;
  }
  const lensStamp = () => lensOutputKnown && !lensOutputs.size ? lensCandidate() : 0;
  // Linking the private portrait is an independent, optional action. Never
  // send a private OBS webcam sample or an empty Face Cam layer back to OBS.
  function sceneIssue(){
    if(!privateScene||S.stopping||!S.pageSeenAt||Date.now()-S.pageSeenAt>=4500||
      S.setup!=='launched'||!S.on||!S.lastAvatar?.on)return 'launch';
    if(!S.tracking&&!(S.lastAvatar?.groupCam===true&&privateFaceCam()))return 'tracking';      // GROUP CAMERA: nobody is scanned, its camera is checked below
    if(!pictureAt||!privateFrameAt||privateFrameAt>Date.now()||Date.now()-privateFrameAt>=2600)return privateFaceCam()?S.lastAvatar.deskCam?'camera':'phone':'picture';
    if(privateFaceCam()&&S.lastAvatar?.deskCam){if(!deskCamera.live())return 'camera';}
    else if(privateFaceCam()){
      const p=phoneRelay.stats();
      if(!p.hello||!p.videoReady||!p.fresh||!p.videoPages)return 'phone';
    }
    if(link.state!=='ok')return 'connection';
    if(lensOutputs.size)return 'active';
    return '';
  }
  // Selecting the portrait on Program would displace a body camera.
  // Once requested, keep that camera's Program slot even while it reconnects.
  function maySelectProgram(){
    return !fitSources.requested() && outputState().phoneOnly;
  }
  function scenePermitted(){
    return !!(sceneJob&&sceneJob.owner===currentLookScope()&&sceneJob.generation===sceneGeneration&&
      sceneJob.epoch===obsEpoch&&sceneJob.deadline>Date.now()&&!sceneIssue()&&
      (sceneJob.previewOnly||maySelectProgram())&&
      (!sceneJob.restore||S.fitted&&maySelectProgram()));
  }
  function clearScene(reason){
    ++sceneGeneration;
    if(sceneResult?.ok)sceneResult={ok:false,reason};
  }
  function sceneState(scope){
    if(sceneOwner!==scope){
      const switched=!!sceneOwner;
      ++sceneGeneration;sceneOwner=scope;sceneResult=null;
      savedScene=!!scope&&privateScene.saved(scope);
      triedScene=switched;
    }
    if(!scope)return {issue:'account'};
    const issue=sceneIssue(),busy=!!sceneJob;
    if(issue==='active')triedScene=true;
    const restore=!!(!issue&&!busy&&savedScene&&!triedScene&&S.fitted&&
      lensOutputKnown&&maySelectProgram());
    const capture=inspectPortrait?.(link.state==='ok'&&!S.stopping&&!busy?
      [scope,obsEpoch,sceneGeneration].join(':'):null);
    if(show31&&S.on&&!busy&&capture!=='checking'){
      const health=(capture||'disconnected')+' / '+(issue||'idle');
      if(health!==lastPictureHealth&&Date.now()-pictureLoggedAt>2000){
        lastPictureHealth=health;pictureLoggedAt=Date.now();
        // No free text or source metadata from OBS, even in diagnostics.
        if(/^(disconnected|hidden|missing|elsewhere|custom|layers|wrong|manual|signal|inactive|unknown|preview) \/ (launch|tracking|picture|phone|connection|active|idle)$/.test(health))
          host({t:'log',line:'Portrait: OBS capture / link condition = '+health});
      }
    }
    const outputs=deskOutputs&&link.state==='ok'&&!S.stopping&&!busy?deskOutputs.sample(obsEpoch):'unknown';
    return {issue,busy,restore,capture,...(deskOutputs?{outputs}:{}),saved:savedScene,linked:!!sceneResult?.ok,
      preview:!!sceneResult?.preview,reason:sceneResult?.reason||'',...(privateBackup?{backup:privateBackup.state(link.state==='ok'?capture:'missing')}:{})};
  }
  async function connectScene(scope,restore){
    const before=sceneState(scope);
    if(before.busy||before.issue||restore&&!before.restore)
      return {ok:false,reason:before.issue||(before.busy?'busy':'select')};
    triedScene=true;
    // OBS supplies hands and legs for a paired phone, too.
    const previewOnly=!maySelectProgram();
    const job=sceneJob={owner:scope,restore,previewOnly,epoch:obsEpoch,generation:sceneGeneration,deadline:Date.now()+14000};
    try{
      const result=await privateScene.connect({scope,restore,previewOnly});
      if(scope!==currentLookScope()||job.epoch!==obsEpoch||job.generation!==sceneGeneration)
        return {ok:false,reason:'changed'};
      sceneResult=result;
      if(result.ok)savedScene=true;
      return result;
    }finally{if(sceneJob===job)sceneJob=null;}
  }
  // The same care for the camera and card under the picture: this desk, this OBS connection, every output off, one job at a time.
  function backupPermitted(){
    if(!sceneJob?.backup||sceneJob.owner!==currentLookScope()||sceneJob.epoch!==obsEpoch||sceneJob.deadline<Date.now()||link.state!=='ok'||S.stopping)return 'changed';
    return lensOutputs.size?'active':sceneJob.generation===sceneGeneration||'changed';
  }
  async function backupScene(scope,action,choice){
    if(sceneJob)return {ok:false,reason:'busy'};
    if(link.state!=='ok')return {ok:false,reason:'connection'};
    const job=sceneJob={backup:true,owner:scope,epoch:obsEpoch,generation:sceneGeneration,deadline:Date.now()+45000};
    try{return await (action==='remove'?privateBackup.remove():privateBackup.apply(choice));}
    finally{if(sceneJob===job)sceneJob=null;}
  }
  // This status never gates tracking, calibration or the other fitting tools.
  // One snapshot per connection, and another at each requested preview.
  // A new request, state event or disconnect wins over any late snapshot.
  async function readLensOutputs() {
    if (!privatePreview || link.state !== 'ok' || S.stopping) return false;
    const epoch=obsEpoch, request=++lensCheckId;
    const rows=await Promise.allSettled(['GetStreamStatus','GetRecordStatus','GetVirtualCamStatus']
      .map(k=>link.call(k,{},1600)));
    if (epoch!==obsEpoch || request!==lensCheckId || link.state!=='ok' || S.stopping) return false;
    lensOutputKnown=rows.every(row=>row.status==='fulfilled'&&typeof row.value?.outputActive==='boolean');
    lensOutputs.clear();
    rows.forEach((row,i)=>{
      if (row.value?.outputActive===true || row.value?.outputPaused===true || row.value?.outputReconnecting===true)
        lensOutputs.add(lensEvents[i]);
    });
    if (!lensOutputKnown || lensOutputs.size) { ++lensRevision; return false; }
    return true;
  }
  if (privatePreview) {
    // An event can withdraw a picture but can never arm one.
    const config=1<<1, scenes=1<<2, inputs=1<<3, outputs=1<<6, items=1<<7, ui=1<<10, transforms=1<<19;
    link.subscribe(config|scenes|inputs|outputs|items|ui|transforms);
    link.on('event', (type, data) => {
      if(meteredShow && S.music && ['InputCreated','InputRemoved','InputNameChanged','CurrentSceneCollectionChanged'].includes(type)){
        meterInputs();
      }
      if(type==='ReplayBufferStateChanged')deskOutputs?.replay(data,obsEpoch);
      if (lensEvents.includes(type)) {
        ++sceneGeneration;triedScene=true;
        ++lensCheckId;
        if (data.outputActive === false && data.outputState === 'OBS_WEBSOCKET_OUTPUT_STOPPED') { lensOutputs.delete(type); deskOutputs?.stopped(); }
        else lensOutputs.add(type);
        ++lensRevision;
        return;
      }
      const selection=['CurrentProgramSceneChanged','CurrentPreviewSceneChanged'].includes(type);
      const affected=['InputNameChanged','InputSettingsChanged','InputRemoved','SceneNameChanged','SceneRemoved',
        'SceneItemCreated','SceneItemRemoved','SceneItemEnableStateChanged','SceneItemTransformChanged'].includes(type)&&!privateBackup?.item(data?.sceneItemId)&&
        [data?.sceneName,data?.oldSceneName,data?.inputName,data?.oldInputName].some(n=>
          sceneNames.includes(n));
      if(['CurrentSceneCollectionChanging','CurrentSceneCollectionChanged','CurrentProfileChanging','CurrentProfileChanged',
        'StudioModeStateChanged','VideoSettingsChanged'].includes(type)||
        !sceneJob&&(affected||selection&&data?.sceneName!==sceneNames[0])){
        clearScene('changed');triedScene=true;
      }
      if (['CurrentProgramSceneChanged','CurrentSceneCollectionChanging','CurrentSceneCollectionChanged',
        'CurrentProfileChanging','CurrentProfileChanged'].includes(type)) { revokeLens(); return; }
      if (!lensSource) return;
      if (['InputSettingsChanged','InputRemoved','InputNameChanged'].includes(type) &&
          (data.inputUuid === lensSource.id || data.inputName === S.camera || data.oldInputName === S.camera)) revokeLens();
      else if (['SceneItemRemoved','SceneItemTransformChanged','SceneItemEnableStateChanged'].includes(type) &&
          ((data.sceneName === lensSource.scene && data.sceneItemId === lensSource.anchor) ||
           (data.sceneName === lensSource.group && data.sceneItemId === lensSource.item))) revokeLens();
    });
  }
  function fittingDevice(kind, settings) {
    if (kind === 'droidcam_obs') return true;
    if (kind !== 'dshow_input' || typeof settings?.video_device_id !== 'string') return false;
    const id = settings.video_device_id;
    return /usb#vid_[a-f0-9]{4}&pid_[a-f0-9]{4}/i.test(id) &&
      /cam(?:era)?|brio|logitech c9\d\d/i.test(id) &&
      !/virtual|output|desktop|screen|monitor|capture|hdmi|cam\s*link|broadcast|\bobs\b/i.test(id);
  }
  async function sourceSignature(collection, pick, main, inputIds, sceneIds) {
    if (!embedded || !pick || !main?.visible || main.scene !== collection.program ||
        scene.onCanvas(main.box, collection.canvas) <= 0) return '';
    const epoch=lensInputEpoch;
    try {
      const { inputKind, inputSettings: settings } = await link.call('GetInputSettings', { inputName: pick.name });
      if (!settings || typeof settings !== 'object') return '';
      const device = ['video_device_id','device_id','device','device_name','uid','resolution','video_format',
        'res_type','flip_vertically','flip_horizontally','width','height'].map(key => settings[key] ?? null);
      const host = collection.scenes.find(sc => sc.name === main.scene);
      const at = host?.items.find(it => it.id === main.anchorId);
      const inner = main.inGroup && collection.groups[main.inGroup]?.find(it => it.id === main.itemId);
      const transform = item => ['positionX','positionY','rotation','scaleX','scaleY','sourceWidth','sourceHeight',
        'cropLeft','cropRight','cropTop','cropBottom','alignment','boundsType','boundsWidth','boundsHeight']
        .map(key => item?.transform?.[key] ?? null);
      const digest = crypto.createHash('sha256').update(JSON.stringify([
        pick.name, pick.kind, inputIds.get(pick.name), sceneIds.get(main.scene), device,
        collection.canvas, main.scene, main.itemId, main.anchorId,
        main.inGroup, transform(at), transform(inner)
      ])).digest('hex');
      if (privatePreview && epoch === lensInputEpoch) {
        const id = inputIds.get(pick.name);
        ++lensRevision;++lensInputEpoch;lensDirty=false;
        lensSource = id && inputKind === pick.kind && fittingDevice(pick.kind, settings) ?
          { id, digest, kind:pick.kind, scene:main.scene, anchor:main.anchorId, group:main.inGroup, item:main.itemId } : null;
      }
      return digest;
    } catch { return ''; } // Older sources can still be checked by hand.
  }
  const idleInfo = () => ({ at:0, idle:false, active:false, virtual:null });
  let probing = embedded && (opts.returning === true || opts.privateCheck === true), waitingForIdle = probing && !privatePreview;
  let checkingOutputs = null, outputs = idleInfo(), obsEpoch = 0, pictureAt = 0;
  let signature = '', visibleCamera = false, returnTicket = null;
  const fitSources=privatePreview ? privateFittingSources() : null;
  function privateRoute() {
    return fitSources.state(phoneRelay.faceReady(),
      link.state==='ok' && visibleCamera && !!S.camera,camera,privateInputId,deskCamera.live());
  }
  // The worker can keep its OBS socket open while the USB source is in use.
  // Recheck in-flight frames too, before any stale camera can become the face.
  function privateFrameAllowed(data,input) {
    return !!(S.camera && data?.sourceName===S.camera && data.sourceUuid==null &&
      input===privateInputId && privateRoute().desktop);
  }
  function outputState() {
    if (privatePreview) {
      const {desktop,...route}=privateRoute();
      // Idle here describes the private window. We never claim the actual
      // OBS outputs are off, and never start, stop or reconfigure them.
      return { privatePreview:true, ...route,
        signature:desktop ? signature : '', pending:probing, waitingForIdle:false,
        idle:true, active:false, virtual:null,
        // An effects-only mask ack can draw on the desk before the S26
        // decoder produces a portrait. Match the scene link freshness gate.
        pictureReady:!!(S.on && pictureAt && Date.now() - pictureAt < 3500 &&
          (!show31 || (privateFrameAt && privateFrameAt<=Date.now() && Date.now() - privateFrameAt < 2600))) };
    }
    const known = link.state === 'ok' && outputs.at > 0 && Date.now() - outputs.at < 7200;
    const sceneReady = !!(link.state === 'ok' && !waitingForIdle && visibleCamera && !S.avatar.removed &&
      !S.avatar.problem && (probing || S.avatar.scenes?.includes(S.program)));
    return { sceneReady, signature, pending: probing, waitingForIdle, idle: known && outputs.idle,
      active: known && outputs.active, virtual: known && typeof outputs.virtual === 'boolean' ? outputs.virtual : null,
      pictureReady: !!(S.on && sceneReady && pictureAt && Date.now() - pictureAt < 3500) };
  }
  function readOutputs() {
    if (privatePreview) return Promise.resolve();
    if (checkingOutputs) return checkingOutputs;
    if (link.state !== 'ok' || S.stopping) return Promise.resolve();
    const epoch = obsEpoch;
    const request = Promise.allSettled(['GetStreamStatus','GetRecordStatus','GetVirtualCamStatus'].map(k => link.call(k)))
      .then(result => {
        if (link.state !== 'ok' || S.stopping || epoch !== obsEpoch) return;
        const flags = result.map(e => e.status === 'fulfilled' ? e.value?.outputActive : undefined);
        outputs = { at: Date.now(), idle: flags.every(x => x === false), active: flags.some(x => x === true), virtual: flags[2] };
        if (probing && !outputs.idle) waitingForIdle = true;
      }).catch(() => { if (epoch === obsEpoch) outputs = idleInfo(); })
      .finally(() => { if (checkingOutputs === request) checkingOutputs = null; });
    checkingOutputs = request;
    return request;
  }
  async function sameIdleScene(expected) {
    if (!expected || S.stopping || link.state !== 'ok' || S.program !== expected) return false;
    const epoch = obsEpoch;
    try {
      const [r] = await Promise.all([link.call('GetCurrentProgramScene'), readOutputs()]);
      return epoch === obsEpoch && !S.stopping && outputState().idle &&
        (r.currentProgramSceneName || r.sceneName) === expected;
    } catch { return false; }
  }
  // Auto-return may reconnect our existing local browser source. Never
  // add, delete, move, reorder or switch a source or scene on this path.
  async function reconnectOverlay(expected) {
    if (privatePreview) return false;
    if (record.input !== scene.AVATAR_INPUT || !expected || signature !== expected) return false;
    if (!col.inputs.some(i => i.name === record.input && i.kind === 'browser_source')) return false;
    const items = [];
    for (const sc of col.scenes) {
      for (const it of sc.items) if (it.source === record.input) {
        if (!record.items.some(q => q.scene === sc.name && q.id === it.id)) return false;
        if (!camera.placements.some(p => p.visible && p.scene === sc.name)) return false;
        items.push({ scene: sc.name, id: it.id });
      }
    }
    if (!items.some(q => q.scene === S.program) || items.length !== record.items.length) return false;
    const { inputSettings: old } = await link.call('GetInputSettings', { inputName: record.input });
    if (!scene.isOwnAvatarUrl(old?.url) || old.is_local_file === true) return false;
    if (!await sameIdleScene(col.program) || !S.tracking || !S.fitted || !S.restoredFit || !S.pageSeenAt) return false;
    await link.call('SetInputSettings', { inputName:record.input, inputSettings:{ url:avatarUrl }, overlay:true });
    S.avatar = { placed:items.length, scenes:items.map(x => x.scene), problem:null, removed:false };
    return true;
  }
  let lastSetupScan = 0, setupScanQueued = false, privateInputId = null;
  const privateCheckOpen = () => privatePreview && S.pageSeenAt && !S.stopping && !S.on &&
    ['connect','ready','fitted'].includes(S.setup);
  const cameraChoices = list => list.map((c) => ({ name: c.name, kind: c.kind, visibleScenes: c.visibleScenes,
    scenes: [...new Set(c.placements.filter((p) => p.visible).map((p) => p.scene))] }));
  async function refresh(why, handoff = false) {
    if (link.state !== 'ok' || S.stopping) return;
    const epoch = obsEpoch;
    const checking = privatePreview && why === 'private camera check';
    const choice = record.camera;
    if (checking && !privateCheckOpen()) return;
    if (!privatePreview && (probing || waitingForIdle)) {
      await readOutputs();
      if (epoch !== obsEpoch || !outputState().idle) { waitingForIdle = true; return; }
      waitingForIdle = false;
    }
    // Use UUIDs when OBS supplies them, without another connection or
    // storing the input list in the host profile. Older OBS versions can
    // still match by camera settings, item and placement.
    const inputIds = new Map(), sceneIds = new Map();
    let incompleteGroup = false;
    const scan = { async call(kind, args) {
      let value;
      try { value = await link.call(kind, args); }
      catch (err) {
        // readCollection tolerates missing groups by returning empty lists.
        // A transient read failure is not evidence the camera was removed.
        if (checking && kind === 'GetGroupSceneItemList') incompleteGroup = true;
        throw err;
      }
      if (kind === 'GetInputList') for (const x of value.inputs || []) inputIds.set(x.inputName, x.inputUuid);
      if (kind === 'GetSceneList') for (const x of value.scenes || []) sceneIds.set(x.sceneName, x.sceneUuid);
      return value;
    }};
    const inputsAt = meterRequest;
    const scanned = await scene.readCollection(embedded ? scan : link, base+'/phone-cam.html');
    if (epoch !== obsEpoch || S.stopping) return;
    privateBackup?.scan(scanned);      // the camera under the picture is not a camera to track
    const list = scene.cameraList(scanned);
    if (privatePreview) lastSetupScan = Date.now();
    if (checking) {
      // This is only a picker refresh. Never save a choice, replace a phone
      // or follow a renamed input. A replacement with the same name needs
      // a new click too when OBS supplies its UUID.
      if (incompleteGroup || !privateCheckOpen() || record.camera !== choice || !scanned.program ||
          (S.program && scanned.program !== S.program)) return;
      // If the connection's initial scan failed, there is no program
      // baseline yet. Recover the picker without inheriting an old source.
      if (!S.program) { col = scanned; S.program = scanned.program; }
      const same = S.camera && camera && list.find(c => c.name === S.camera && c.kind === camera.kind &&
        (!privateInputId || privateInputId === inputIds.get(c.name)));
      const main = same && scene.mainPlacement(scanned, same);
      const visible = !!(main?.visible && main.scene === scanned.program && scene.onCanvas(main.box, scanned.canvas) > 0);
      S.cameras = cameraChoices(list);
      // A working camera keeps its exact view and calibration. If the only
      // change is a new alternative, leave the current connection alone.
      if (same && visible === visibleCamera && !(visible && lensDirty && !phoneRelay.faceReady())) return;
      // Visibility can recover while the phone is connected. Preserve this
      // exact camera in the picker. Only privateRoute can use it for tracking.
      if (!same) {
        camera = null; privateInputId = null; S.camera = null;
        S.cameraWhy = list.length ? 'ask' : 'none';
        S.view = { turn:0, flip:'none' }; S.onAirOther = null;
        visibleCamera = false; signature = '';
        return;
      }
      // Only the same camera changed visibility. Use the same visibility
      // and orientation rules as an explicit pick, without reselecting.
      const next = visible ? await sourceSignature(scanned, same, main, inputIds, sceneIds) : '';
      if (epoch !== obsEpoch || !privateCheckOpen() || record.camera !== choice) return;
      col = scanned; camera = same; visibleCamera = visible; signature = next;
      S.view = main?.view || { turn:0, flip:'none' };
      return;
    }
    col = scanned;
    // Reuse the scan already made for a scene change. Desktop capture may
    // have moved or been renamed. Never restore names from before Off.
    if (!meteredShow && S.music && inputsAt === meterRequest) {
      meterRequest++;
      clearTimeout(meterRetry); meterRetry = null;
      sound.meterInputs(col.inputs.filter(i => METER_KINDS.includes(i.kind)).map(i => i.name));
    }
    S.program = col.program;
    // under More each camera is named with the scenes it shows in, so he can tell his two phones apart
    S.cameras = cameraChoices(list);
    // The camera that is him is picked ONCE (the phone in the scene on air; none there: the phone with the biggest box
    // in any scene) and SAVED: kept from show to show, whatever is on air at the start, until he picks another under
    // More. Never switched mid-show.
    // (more than one camera and none of them a DroidCam: nothing is picked; the page asks him once, and that is saved)
    // A missing saved source must not silently select a capture card or
    // another person's phone, even if OBS now has just one alternative.
    const missing = (probing || privatePreview) && (record.camera || opts.returning || list.length > 1) &&
      !list.some(c => c.name === record.camera);
    const pick = missing ? (list.length ? { camera:null, why:'ask' } : null) : scene.chooseCamera(col, record.camera);
    if (pick && pick.why === 'ask' && S.cameraWhy !== 'ask') log('more than one camera in OBS and no DroidCam: the page asks which one is him (' + list.length + ' cameras)');
    if (pick && pick.camera && pick.why !== 'chosen' && pick.why !== 'not-visible') {
      record.camera = pick.camera.name; record.cameraWhy = pick.why;
      log('camera picked by itself and kept from now on: ' + pick.camera.name + ' (' + pick.why + ', on air: ' + col.program + ')');
      saveRecord();
    }
    camera = pick ? pick.camera || null : null;
    if (privatePreview) privateInputId = camera && inputIds.get(camera.name);
    S.camera = camera ? camera.name : null;
    S.cameraWhy = !pick ? 'none' : pick.why === 'chosen' ? (record.cameraWhy || 'chosen') : pick.why;
    // ON, and the scene on air shows only his OTHER phone: a hint on the page (he may have picked the wrong one)
    const onAir = list.filter((c) => scene.CAMERA_KINDS.includes(c.kind) && c.placements.some((p) => p.visible && p.scene === col.program)).map((c) => c.name);
    S.onAirOther = camera && onAir.length && !onAir.includes(camera.name) ? onAir[0] : null;
    const main = camera ? scene.mainPlacement(col, camera) : null;
    S.view = main ? main.view : { turn: 0, flip: 'none' };
    visibleCamera = !!(main?.visible && main.scene === S.program && scene.onCanvas(main.box, col.canvas) > 0);
    signature = embedded ? await sourceSignature(col, camera, main, inputIds, sceneIds) : '';
    if (epoch !== obsEpoch || S.stopping) return;
    if (privatePreview) return; // Only the separate, authorized exact-window link may place a portrait.
    if (probing) {
      // The private guide can check the tracking camera without changing
      // any scene item, including the saved overlay.
      if (camera && !handoff) S.avatar = { placed:0, scenes:[], problem:null, removed:S.avatar.removed };
      if (handoff || !visibleCamera || !outputState().idle) return;
    } else if (!camera) {
      S.avatar = { placed:0, scenes:[], problem:pick?.why === 'ask' ? 'pick-camera' : 'no-camera', removed:S.avatar.removed };
    } else await syncOverlay(why);
    await ensureProjector();
  }
  async function syncOverlay(why) {
    if (privatePreview) return;
    if (camera && !S.avatar.removed) {
      try {
        const r = await scene.syncAvatar(link, col, camera, { url: avatarUrl, on: S.on, ours: (!embedded || test) && !!record.input });
        record.items = r.items; record.input = r.input;
        S.avatar = { placed: r.items.length, scenes: r.items.map((i) => i.scene), problem: r.items.length ? null : 'not-visible', removed: false };
        if (r.added || r.removed) log('avatar in OBS: ' + r.items.length + ' placements (' + r.added + ' added, ' + r.removed + ' taken out) [' + why + ']');
      } catch (e) {
        S.avatar = { placed: 0, scenes: [], problem: e.code === 'name-taken' ? 'name-taken' : 'failed', removed: false };
        log('avatar sync failed: ' + e.message);
      }
      saveRecord();
    }
  }

  // his own, already open window of that camera (English OBS 32: "Projector - Source: <name>"); other languages are
  // found by the before / after comparison when this app asks OBS to open one
  // A test run on real windows never takes a window it did not open itself: the owner's real OBS camera window may be
  // open on this PC (tools/test-safety.cjs). Only the show's own run (port 8791), or a test's stand-in window list, adopts.
  const mayAdopt = !test || (!!opts.windows && opts.adoptOwn !== false);
  const projectorMatch = (title, name) => mayAdopt && title === 'Projector - Source: ' + name;
  const failProjector = (why) => { log(why); S.projector = { state: 'failed', title: '', hwnd: 0, ours: false }; };
  /**
   * The camera's small OBS window: the one this app opened before (still open), else his own, else OBS is asked to open
   * one; which window that is = the window that was not there before and carries the camera's name (no guessing at
   * OBS's wording). Only a window this app opened is sized and sent behind the others (`fix`: also when it was minimised).
   */
  async function ensureProjector(fix = false) {
    if (privatePreview) return;
    if (!S.camera || link.state !== 'ok') return;
    const name = S.camera;
    if (shotsOnly()) { if (S.projector.state !== 'skipped') log(embedded && !windowCapture ? 'the camera is read the slower way here (pictures from OBS): no camera window is opened' : 'Chrome here cannot take the camera window by itself: the slower way, no camera window'); S.projector = { state: 'skipped', title: '', hwnd: 0, ours: false }; return; }
    let list = await W.listWindows();
    const old = record.projector;
    if (old && old.camera !== name) { await W.closeWindow(old.hwnd, old.title); record.projector = null; list = await W.listWindows(); }
    let w = record.projector ? list.find((x) => x.hwnd === record.projector.hwnd && x.title === record.projector.title) : null;
    let ours = !!w, opened = false;
    if (!w) { record.projector = null; w = list.find((x) => projectorMatch(x.title, name)) || null; }
    if (!w && S.projectorShown && !S.projectorAllowed) {
      // it was open this run and is gone now (closed, or OBS was restarted): opening it again would pop it up over his
      // other windows (TikTok LIVE Studio) mid-show. The page reads the camera the slower way instead.
      if (S.projector.state !== 'gone') log('the camera window is gone: the slower way from now on (no window pops up mid-show)');
      S.projector = { state: 'gone', title: '', hwnd: 0, ours: false };
      return;
    }
    if (!w) {
      const before = new Set(list.map((x) => x.hwnd));
      try { await link.call('OpenSourceProjector', { sourceName: name, monitorIndex: -1 }); }
      catch (e) { failProjector('OBS did not open the camera window: ' + e.message); return; }
      for (let i = 0; i < 20 && !w; i++) { await sleep(300); list = await W.listWindows(); w = list.find((x) => !before.has(x.hwnd) && x.title.includes(name)) || null; }
      if (!w) { failProjector('the camera window did not appear'); return; }
      ours = opened = true;
      record.projector = { hwnd: w.hwnd, title: w.title, camera: name };
      log('camera window opened: "' + w.title + '"');
    }
    if (ours && (opened || fix || w.minimised)) {
      // inside: the picture about 540 real pixels high (what the page reads; on his 4K screen at 250 % that is about
      // 420 x 220 of what he sees) and a little wider than the picture (black bars left and right help the tracker)
      const main = camera ? scene.mainPlacement(col, camera) : null;
      const shape = main && main.src.w > 0 && main.src.h > 0 ? Math.min(2.4, Math.max(0.42, main.src.w / main.src.h)) : 16 / 9;
      const high = shape >= 1 ? 540 : 760;
      await W.placeWindow(w.hwnd, w.title, Math.round(high * shape) + 96, high);
    }
    S.projector = { state: 'open', title: w.title, hwnd: w.hwnd, ours };
    S.projectorShown = true; S.projectorAllowed = false;
    record.lastTitle = w.title;
    saveRecord();
    // Chrome picks the window whose title CONTAINS the name it was started with (the first one when several do): the
    // page's Chrome was started before this window's real name was known and that name does not single it out: again.
    const needle = S.chromeNeedle;
    const others = needle ? list.filter((x) => x.hwnd !== w.hwnd && x.title.includes(needle)).length : 0;
    if (!embedded && S.chrome && !S.noChild && needle !== w.title && (!w.title.includes(needle) || others)) {
      log('the camera window is named "' + w.title + '": the page restarts once to pick it up');
      await launchChrome(true);
    }
  }
  /**
   * While the page reads the camera's window, Chrome shows a small bar of its own ("http://127.0.0.1:<port> is sharing a
   * window." with Stop sharing / Hide): one more window he would have to deal with. It is hidden, as its own Hide button
   * does, and only that bar: a window of this app's own Chrome (the page window's process) naming this app's address.
   */
  let barRound = 0;
  async function hideSharingBar() {
    if (!W.hideWindow || embedded) return;               // inside LIVE Link there is no Chrome and no sharing bar
    const round = ++barRound;
    for (const wait of [700, 800, 1500, 3000, 6000, 18000]) {   // looks at about 0.7, 1.5, 3, 6, 12 and 30 s
      await sleep(wait);
      if (round !== barRound || S.stopping) return;
      const list = await W.listWindows();
      const pageWin = list.find((x) => x.title === PAGE_TITLE && (!S.chrome || x.pid === S.chrome.pid)) || list.find((x) => x.title === PAGE_TITLE);
      if (!pageWin) continue;
      for (const x of list) {                              // the list holds visible windows only: a hidden bar is not in it
        if (x.pid !== pageWin.pid || x.hwnd === pageWin.hwnd || !x.title.includes('127.0.0.1:' + port)) continue;
        if (await W.hideWindow(x.hwnd, x.title)) { log('hid the sharing bar of Chrome (' + x.hwnd + (x.hwnd === S.barHidden ? ', again' : '') + '): "' + x.title + '"'); S.barHidden = x.hwnd; }
      }
    }
  }
  /** Is the camera's window the one the page's Chrome will pick up? (Then the page may ask for it: never a picker.) */
  function windowReady() {
    const p = S.projector;
    if (embedded) return p.state === 'open' && windowCapture && Date.now() >= S.restartUntil;   // LIVE Link hands the page exactly this window
    return p.state === 'open' && !S.noChild && !!S.chrome && !!S.chromeNeedle && p.title.includes(S.chromeNeedle) && Date.now() >= S.restartUntil;
  }
  async function closeProjector() {
    if (privatePreview) return;
    const p = record.projector;
    if (!p) return;
    await W.closeWindow(p.hwnd, p.title);
    record.projector = null;
    S.projector = { state: 'none', title: '', hwnd: 0, ours: false };
    saveRecord();
  }

  // ---------------------------------------------------------------- the page's own Chrome window
  function seedProfile() {
    // the microphone is allowed for this page in this profile, so no question pops up (the profile is the app's own)
    const file = path.join(profileDir, 'Default', 'Preferences');
    let prefs = {};
    try { prefs = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { prefs = {}; }
    const p = (prefs.profile = prefs.profile || {}), cs = (p.content_settings = p.content_settings || {}), ex = (cs.exceptions = cs.exceptions || {});
    const mic = (ex.media_stream_mic = ex.media_stream_mic || {});
    const key = base + ',*';
    if (mic[key] && mic[key].setting === 1 && prefs.credentials_enable_service === false && p.password_manager_enabled === false) return;
    mic[key] = { setting: 1 };
    prefs.credentials_enable_service = false; p.password_manager_enabled = false;   // no "Save password?" after the paste box
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(prefs)); } catch (e) { log('could not prepare the profile: ' + e.message); }
  }
  /**
   * End the app's OWN Chrome now (the process this app started on its own profile, and what it started), without waiting
   * for it: its window is gone but the process lingers (seen: 5 - 30 s), and meanwhile the app would neither end nor open
   * a new window. Never any other Chrome.
   */
  async function endOwnChrome(why) {
    const c = S.chrome;
    if (!c || !c.pid) return false;
    S.chrome = null;
    log('ending the page\'s own Chrome (pid ' + c.pid + '): ' + why);
    await run('taskkill', ['/PID', String(c.pid), '/T', '/F'], 6000);
    try { c.kill(); } catch { /* gone */ }
    return true;
  }
  /** is the page's window still on screen? (a page that hangs for a moment is not a closed one) */
  async function pageWindowThere() {
    try { const list = await W.listWindows(); return list.some((x) => x.title === PAGE_TITLE); } catch { return false; }
  }
  async function launchChrome(again = false) {
    if (noChrome || S.stopping) return;
    if (S.chrome && again) {
      // the page comes back by itself in a few seconds and takes over the ON / OFF the server keeps: no OFF meanwhile
      S.restartUntil = Date.now() + 20000; S.restartAt = Date.now();
      const old = S.chrome; S.chrome = null;
      try { old.kill(); } catch { /* gone */ }
      await sleep(1200);
    }
    // the control deck's size: 1366 x 768, never bigger than the primary screen's work area, never under 1000 x 640
    const size = windowSizeFor(await Promise.race([workArea, sleep(3000).then(() => null)]));
    if (S.chrome) return;
    const pretend = opts.chromeCmd || null;              // tests only
    const exe = pretend ? pretend[0] : findChrome();
    const url = base + '/vtuber.html';
    if (!exe) {                                          // no Chrome or Edge: the default browser (it will ask for the microphone once)
      log('Chrome not found: opening the default browser');
      S.noChild = true;
      try { spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true, detached: true }).unref(); } catch { /* nothing to open it with */ }
      return;
    }
    seedProfile();
    // (a test run never starts its Chrome with the general name: that would pick ANY OBS camera window on this PC)
    const needle = S.projector.title || record.lastTitle || (test ? 'VTuber test: no camera window yet' : GENERIC_NEEDLE);
    const args = [
      '--user-data-dir=' + profileDir, '--app=' + url, '--window-size=' + size.w + ',' + size.h, '--no-first-run', '--no-default-browser-check',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
      '--disable-features=CalculateNativeWinOcclusion', '--autoplay-policy=no-user-gesture-required',
      '--disable-blink-features=GetDisplayMediaRequiresUserActivation', '--disable-background-networking', '--disable-component-update',
      ...(test && process.env.VTUBER_TEST_NO_AUTOSELECT === '1' ? [] : ['--auto-select-desktop-capture-source=' + needle]), ...chromeArgs,
    ];
    const proc = spawn(exe, pretend ? [...pretend.slice(1), ...args] : args, { stdio: 'ignore', windowsHide: false });
    S.chrome = proc; S.chromeNeedle = needle; S.chromeStartedAt = Date.now(); S.chromeExitedAt = 0;
    proc.on('error', () => { if (S.chrome === proc) { S.chrome = null; S.noChild = true; } });
    S.launches = (S.launches || 0) + 1;
    proc.on('exit', () => {
      if (S.chrome !== proc) return;
      S.chrome = null;
      // Chrome handed the page to a copy of itself that was already running with this profile: there is no child to watch
      if (Date.now() - S.chromeStartedAt < 5000) S.noChild = true; else S.chromeExitedAt = Date.now();
    });
    log('page window started');
  }
  async function bringToFront() {
    if (embedded) { host({ t: 'front' }); return true; }   // the page is LIVE Link's window: LIVE Link raises it
    const list = await W.listWindows();
    const w = list.find((x) => x.title === PAGE_TITLE && (!S.chrome || x.pid === S.chrome.pid)) || list.find((x) => x.title === PAGE_TITLE);
    if (w) { await W.frontWindow(w.hwnd, w.title); return true; }
    if (!S.chrome) { S.noChild = !!noChrome; await launchChrome(); return true; }
    // its window was just closed and its Chrome is still ending: that Chrome is ended now and a new window opens at once
    S.goneAt = 0; S.chromeExitedAt = 0;
    await endOwnChrome('a new window is wanted while the old one is still ending');
    await sleep(300);
    S.noChild = !!noChrome;
    await launchChrome();
    return true;
  }

  // ---------------------------------------------------------------- the page's requests
  /** Chrome showed its share list instead of taking the window by itself (this run, or before with this Chrome version) */
  function shotsOnly() { return (embedded && !windowCapture) || S.noWindowRun || Date.now() < S.noWindowUntil || (!!record.noWindowFor && record.noWindowFor === (S.pageMajor || S.chromeMajor)); }
  const WINDOW_RETRY_MS = opts.windowRetryMs || 60000;
  /** a window capture started well: whatever was counted against the window path is forgotten (B2) */
  function goodWindowStart() {
    S.windowTimeouts = 0;
    if (record.pickerSeen || record.noWindowFor) { delete record.pickerSeen; delete record.noWindowFor; saveRecord(); log('the camera window is read directly again: earlier share-list counts cleared'); }
  }
  // ---------------------------------------------------------------- B3: the numbers of a show, in the log
  // The page sends what its reader measured with every pulse (numbers only: no names, no picture, no face data):
  // updates a second, body checks a second, the share of body checks that saw a hand, OBS's answer time, the load step.
  const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
  function takeRates(text) {
    const p = String(text || '').split(',');
    if (p.length < 6) return;
    const r = { upd: num(p[0], 0, 240), body: num(p[1], 0, 240), hand: num(p[2], -1, 100), rpc: num(p[3], 0, 60000), shed: num(p[4], 0, 9), pic: num(p[5], 0, 240) };
    if (r.upd === null || r.body === null) return;
    if (!S.on) { S.rates = null; S.ratesAt = 0; S.ratesShed = r.shed || 0; return; }   // only a show is measured
    const now = Date.now(), R = S.rates || (S.rates = { n: 0, upd: 0, updMin: 1e9, body: 0, bodyMin: 1e9, handN: 0, hand: 0, rpc: 0, rpcN: 0, rpcMax: 0, pic: 0, shed: 0 });
    R.n++; R.upd += r.upd; R.updMin = Math.min(R.updMin, r.upd); R.body += r.body; R.bodyMin = Math.min(R.bodyMin, r.body); R.pic += r.pic || 0; R.shed = Math.max(R.shed, r.shed || 0);
    if (r.hand !== null && r.hand >= 0) { R.handN++; R.hand += r.hand; }
    if (r.rpc !== null && r.rpc > 0) { R.rpcN++; R.rpc += r.rpc; R.rpcMax = Math.max(R.rpcMax, r.rpc); }
    if (!S.ratesAt) S.ratesAt = now;
    // at once (at most every 20 s): the body checks fell under 10 a second, or the load ladder stepped
    const shed = r.shed || 0;
    if (S.on && r.pic >= 12 && ((r.body < 10 && now - S.ratesWarnAt > 20000) || shed !== S.ratesShed)) {
      S.ratesWarnAt = now;
      log('rates now: updates/s ' + r.upd.toFixed(1) + ', body checks/s ' + r.body.toFixed(1) + ', load step ' + shed + (shed !== S.ratesShed ? ' (was ' + S.ratesShed + ')' : '') + ', path ' + capPath());
    }
    S.ratesShed = shed;
  }
  const capPath = () => (String(S.capKey || '').startsWith('window|') ? 'window' : String(S.capKey || '').startsWith('shots|') ? 'slower' : 'none');
  function logRates(now) {
    const R = S.rates;
    if (!R || !R.n || now - S.ratesAt < (opts.ratesMs || 60000)) return;
    if (S.on) {
      log('rates (' + Math.round((now - S.ratesAt) / 1000) + ' s, ' + R.n + ' readings): updates/s ' + (R.upd / R.n).toFixed(1) + ' (lowest ' + R.updMin.toFixed(1) + '), body checks/s ' + (R.body / R.n).toFixed(1) +
        ' (lowest ' + R.bodyMin.toFixed(1) + '), hand seen ' + (R.handN ? Math.round(R.hand / R.handN) + ' % of body checks' : 'not measured') +
        ', OBS answer ' + (R.rpcN ? Math.round(R.rpc / R.rpcN) + ' ms (longest ' + Math.round(R.rpcMax) + ')' : 'not used') + ', pictures/s ' + (R.pic / R.n).toFixed(1) + ', load step ' + R.shed + ', path ' + capPath());
    }
    S.rates = null; S.ratesAt = now;
  }
  function publicState() {
    const p = S.projector.state;
    return {
      delivery:outputState(),
      ...(show31 ? { melanie3d:process.env.LIVE_LINK_SHOW_31_MELANIE3D === '1' } : {}),
      ...(privatePreview ? { deskCamera:deskCamera.state() } : {}),
      phoneScene:!privatePreview&&S.obs==='ok'&&!S.on&&S.program&&phoneReady() ? S.program : null,
      obs: S.obs, camera: S.camera, cameraWhy: S.cameraWhy, cameras: S.cameras, view: S.view, onAirOther: S.onAirOther,
      // window: the page may ask Chrome for the camera's window (it is there and Chrome will pick exactly it);
      // shots: the slower way (OBS could not open the window, or this page's Chrome is not one this app started);
      // none: wait (no camera yet, or the page's Chrome is about to restart with the window's real name)
      // the Mask: where its music comes from ('pc' | 'obs' | 'voice' | 'none'), the stamps of its gift list and of the
      // saved resting face (the page passes them on; a change = the avatar page reads the file again), LIVE Link seen
      mask: { sound: sound.state(), gifts: S.giftsRev, rest: S.restRev, faces: S.faces, liveLink: !!S.eventsSeenAt && Date.now() - S.eventsSeenAt < 120000 },
      capture: {
        mode: p === 'failed' || p === 'gone' || p === 'skipped' || shotsOnly() || (p === 'open' && S.noChild && !embedded) ? 'shots' : windowReady() ? 'window' : 'none',
        title: S.projector.title, hwnd: S.projector.hwnd,
      },
      avatar: { ...S.avatar, silent: S.avatarSilent }, on: S.on, shotsPort: port,
      ...(embedded ? { embedded: true } : {}),          // the page words three sentences for LIVE Link (no VTuber.bat there)
    };
  }
  function readBody(req, max = 16384) {
    return new Promise((resolve) => {
      const parts = []; let size = 0;
      req.on('data', (d) => { size += d.length; if (size <= max) parts.push(d); });
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch { resolve({}); } });
      req.on('error', () => resolve({}));
    });
  }
  function api(req, res) {
    const [pathname, query = ''] = (req.url || '').split('?');
    if (pathname === '/api/tiktok-event') { tiktokApi(req, res); return true; }
    if (!pathname.startsWith('/api/vt/')) return false;
    const what = pathname.slice(8);
    const send = (code, obj, type) => {
      const body = Buffer.isBuffer(obj) ? obj : Buffer.from(JSON.stringify(obj));
      res.writeHead(code, { 'Cache-Control': 'no-store', 'Content-Type': type || 'application/json; charset=utf-8', 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff' });
      res.end(body);
    };
    const site = req.headers['sec-fetch-site'];
    if (!serverJs.originAllowed(req.headers.origin) || (site && site !== 'same-origin' && site !== 'none')) { req.resume(); send(403, { error: 'forbidden' }); return true; }
    if (req.method === 'GET') {
      // The connected host's own boost video, from the copy LIVE Link keeps (host-boost-video.js).
      if (what === 'boost-video' || what === 'boost-video-file') {
        const dir = dataDir ? path.join(dataDir, 'boost') : '', r = dir ? require('./host-boost-video.js').readInfo(dir) : null;
        if (what === 'boost-video') { send(200, r ? { secs: r.secs, w: r.w, h: r.h, sound: r.sound === true } : null); return true; }
        if (!r) { send(404, { error: 'none' }); return true; }
        const file = path.join(dir, r.key + '.mp4');
        res.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'video/mp4', 'Content-Length': fs.statSync(file).size, 'X-Content-Type-Options': 'nosniff' });
        fs.createReadStream(file).on('error', () => res.destroy()).pipe(res); return true;
      }
      if (what === 'state') {
        if (privatePreview && query === 'privateLens=1') {
          const owner=lookBoard(req)&&currentLookScope(), revision=lensCandidate();
          if (!owner || !revision || lensOutputs.size) { send(200,{privateLens:0}); return true; }
          readLensOutputs().then(ok=>{
            if (!res.destroyed) send(200,{privateLens:ok && owner===currentLookScope() && revision===lensStamp() ? revision : 0});
          }).catch(()=>{ if (!res.destroyed&&!res.headersSent) send(200,{privateLens:0}); });
          return true;
        }
        if (/(^|&)hb=1(&|$)/.test(query)) { seen(); S.pageMajor = uaMajor(req.headers['user-agent']) || S.pageMajor; const cap = new URLSearchParams(query).get('cap'); const qs = new URLSearchParams(query);
          S.setup = ['connect','ready','fitting','fitted','back','launched'].includes(qs.get('setup')) ? qs.get('setup') : null;
          S.tracking = qs.get('tracking') === '1';
          S.fitted = qs.get('fitted') === '1';
          S.restoredFit = qs.get('restoreFit') === '1';
          if (cap !== null && cap !== S.capKey) { S.capKey = cap; S.goodKey = ''; if (cap.startsWith('window|')) hideSharingBar(); } if (qs.get('ok') === '1' && S.capKey && S.capKey.startsWith('window|') && S.goodKey !== S.capKey) { S.goodKey = S.capKey; goodWindowStart(); } const rates = qs.get('r'); if (rates) takeRates(rates); }
        const board=/(^|&)hb=1(&|$)/.test(query);
        const state = publicState();
        if (privatePreview && board && ownPage(req)) state.phoneUpright = phoneRelay.upright.state();
        if (board && S.attendance) state.attendance = S.attendance;
        if (board && S.stageUp?.size && ownPage(req)) state.stageUp = Array.from(S.stageUp, ([uid, name]) => ({ uid, name }));
        if (board && S.stageLine) state.stageLine = S.stageLine;
        if (board && lookBoard(req)) {
          state.lookScope = currentLookScope();
          if(boardSigns)state.hostSign=true;
          if (privatePreview) {
            state.siteLink = process.env.LIVE_LINK_SHOW_31_HARDWARE === '1' ? { why:'practice', kind:'', at:0 } : S.siteLink || null;
            state.privateLens = state.lookScope ? lensStamp() : 0;
            state.privateLensCandidate = state.lookScope ? lensCandidate() : 0;
            state.privateOutput = !!lensOutputs.size;
            state.privateOutputKnown = lensOutputKnown;
            state.roomLive = roomIsLive();   // 3.1 desk: Test a Mochi is refused while this is true
            state.privatePicture = sceneState(state.lookScope);
            if(meteredShow&&state.lookScope)state.venueMusic=musicState();
          }
          state.savedLook = state.lookScope && opts.getSavedLook?.() || null;
          // Passive boards can inspect a paused copy without keeping a run alive.
          const timerQuery = new URLSearchParams(query);
          state.savedTimer = state.lookScope && opts.timerPulse?.(false, timerQuery.get('timerRun'), Number(timerQuery.get('timerAt'))) || null;
        }
        send(200, state);
      } else if (what === 'front') {
        if (stopCalled) send(503, { stopping: true });     // ending: the next VTuber.bat waits for this one to finish
        else bringToFront().then((ok) => send(200, { ok }));
      }
      else if (what === 'phone' && privatePreview && !ownPage(req)) {
        const {fresh,hello,videoReady}=phoneRelay.stats();
        send(200,{relay:{fresh,hello,videoReady}});
      }
      else if (what === 'phone') send(200, phoneState());
      else if (what === 'shot') {
        const name = new URLSearchParams(query).get('name') || '';
        if (link.state !== 'ok' || !S.cameras.some((c) => c.name === name) && !privateBackup?.owns(name)) { send(404, { error: 'no picture' }); return true; }
        link.call('GetSourceScreenshot', { sourceName: name, imageFormat: 'jpg', imageWidth: /(^|&)large=1(&|$)/.test(query) ? 640 : 240, imageCompressionQuality: 60 }).then((r) => {
          send(200, Buffer.from(String(r.imageData || '').split(',')[1] || '', 'base64'), 'image/jpeg');
        }, () => send(404, { error: 'no picture' }));
      } else if (what === 'gifts') send(200, { ...readGifts(), effects: Wire.EFFECTS });
      else if (what === 'obs-scenes') {
        // OBS SCENES FROM THE BOARD: the scene list and the one on air, only while the host's switch is on (off = OBS is
        // not asked at all). where: 'livelink' = the switch is in LIVE Link's Settings; 'none' = this VTuber has none.
        const base = { control: !privatePreview && obsControl.controlOn(obsControlFile), where: !privatePreview && obsControlFile ? 'livelink' : 'none', obs: link.state, program: '', scenes: [] };
        if (!base.control || link.state !== 'ok') { send(200, base); return true; }
        obsControl.listScenes(link).then((r) => send(200, { ...base, ...r }), () => send(200, { ...base, obs: link.state === 'ok' ? 'busy' : link.state }));
      }
      else if (what === 'mask-rest') {
        const n = readRest(), ask = new URLSearchParams(query);
        if (ask.get('native') === '1') send(200, HostRest.merge(n?.nativeRest, null));
        else send(200, HostScans.pick(n, Number(ask.get('host'))));      // one person's face; without a name the newest, as before
      } else send(404, { error: 'unknown' });
      return true;
    }
    if (req.method !== 'POST') { req.resume(); send(405, { error: 'method' }); return true; }
    if(what==='sign-preference'&&boardSigns){
      if(!lookBoard(req)||req.headers.origin!==base||query||!/^application\/json\b/i.test(req.headers['content-type']||'')){
        req.resume();send(403,{error:'forbidden'});return true;
      }
      readBody(req,1024).then(async body=>{
        const scope=currentLookScope();
        if(!scope||body?.lookScope!==scope||S.stopping){send(409,{error:'inactive'});return;}
        const result=await boardSigns.update(body);
        if(res.destroyed)return;
        if(scope!==currentLookScope()||S.stopping){send(409,{error:'inactive'});return;}
        send(result.error?409:200,result);
      }).catch(()=>{if(!res.destroyed&&!res.headersSent)send(503,{error:'unsaved'});});
      return true;
    }
    if(what==='venue-meter'&&meteredShow){
      if(!lookBoard(req)||req.headers.origin!==base||query||!/^application\/json\b/i.test(req.headers['content-type']||'')){
        req.resume();send(403,{error:'forbidden'});return true;
      }
      readBody(req,512).then(body=>{
        const scope=currentLookScope();
        if(!scope||scope!==body?.lookScope||S.stopping){send(409,{error:'inactive'});return;}
        if(!['off','desktop','app'].includes(body.mode)||Object.keys(body).length!==2){send(400,{error:'mode'});return;}
        musicMode=body.mode;
        const was=S.music;syncMusic();
        if(was&&S.music)meterInputs();
        if(!res.destroyed)send(200,musicState());
      });
      return true;
    }
    if(what==='obs-picture'&&privatePreview){
      if(!lookBoard(req)||req.headers.origin!==base||query||
        !/^application\/json\b/i.test(req.headers['content-type']||'')){
        req.resume();send(403,{error:'forbidden'});return true;
      }
      readBody(req,512).then(async body=>{
        const scope=currentLookScope();
        if(!scope||body?.lookScope!==scope||S.stopping){send(409,{error:'inactive'});return;}
        if(!['link','restore'].includes(body.action)||Object.keys(body).length!==2){
          send(400,{error:'action'});return;
        }
        const result=await connectScene(scope,body.action==='restore');
        if(!res.destroyed)send(200,scope===currentLookScope()?result:{ok:false,reason:'account'});
      }).catch(()=>{if(!res.destroyed&&!res.headersSent)send(503,{error:'unavailable'});});
      return true;
    }
    if(what==='obs-backup'&&privateBackup){
      if(!lookBoard(req)||req.headers.origin!==base||query||!/^application\/json\b/i.test(req.headers['content-type']||'')){
        req.resume();send(403,{error:'forbidden'});return true;
      }
      readBody(req,1024).then(async({lookScope,action,...choice})=>{
        const scope=currentLookScope();
        if(!scope||lookScope!==scope||S.stopping){send(409,{error:'inactive'});return;}
        if(action==='add'?!privateBackup.valid(choice):action!=='remove'||Object.keys(choice).length){send(400,{error:'action'});return;}
        const result=await backupScene(scope,action,choice);
        if(!res.destroyed)send(200,scope===currentLookScope()?result:{ok:false,reason:'account'});
      }).catch(()=>{if(!res.destroyed&&!res.headersSent)send(503,{error:'unavailable'});});
      return true;
    }
    if (what === 'look-theme' || what === 'stream-timer') {
      if (!lookBoard(req) || req.headers.origin !== base || !/^application\/json\b/i.test(req.headers['content-type'] || '')) {
        req.resume(); send(403, { error:'forbidden' }); return true;
      }
      readBody(req, 1024).then(async body => {
        const scope = currentLookScope();
        if (!scope || scope !== body?.lookScope || S.stopping) { send(409, { error:'inactive' }); return; }
        const timer = what === 'stream-timer';
        if (!timer && !lookThemes.has(body.theme)) { send(400, { error:'theme' }); return; }
        // Only acknowledge after the parent validates the record and saves it.
        const status = timer ? await opts.saveTimer(scope, body.timer) : await opts.saveLook(scope, body.theme, body.look);
        if (S.stopping || scope !== currentLookScope()) { send(409, { error:'inactive' }); return; }
        if (status === 200) send(200, { ok:true });
        else send(status, { error:status === 400 ? (timer ? 'timer' : 'look') : 'unsaved' });
      }).catch(() => { if (!res.headersSent) send(503, { error:'unsaved' }); });
      return true;
    }
    // Show 3.1 adds only the two saved-on-this-PC board records. Every OBS-writing verb stays refused.
    if (privatePreview && !['try','gifts','mask-rest','bye','prepare-overlay','manual-controls','camera','phone-turn','phone-source','desk-camera','camera-frame',
        ...(show31 ? ['look-theme','stream-timer'] : [])].includes(what)) {
      req.resume(); send(403, { error:'private preview' }); return true;
    }
    readBody(req, what === 'mask-rest' ? 262144 : 16384).then(async (body) => {
      try {
        if (what === 'phone-source') {
          if (!privatePreview || !ownPage(req) || S.on || S.stopping || sceneJob ||
              S.setup==='fitting' || !outputState().phoneSelected) { send(403,{error:'setup'}); return; }
          if (!['phone','paired'].includes(body?.mode)) { send(400,{error:'mode'}); return; }
          if (body.mode==='paired' && body.camera!==(S.camera||'')) { send(409,{error:'camera changed'}); return; }
          fitSources.select(body.mode==='paired',camera,privateInputId);
          send(200,{ok:true,delivery:outputState()}); return;
        }
        if (what === 'desk-camera' || what === 'camera-frame') {     // js/host28/camera-desk.js: the camera it holds, and how he framed it
          if (!privatePreview || !show31 || !ownPage(req) || S.stopping) { send(403,{error:'setup'}); return; }
          if (what === 'camera-frame') { const ok=deskCamera.frame(body?.name,body?.frame); send(ok?200:400,ok?{ok}:{error:'frame'}); return; }
          if (!deskCamera.beat(body?.name)) { send(400,{error:'camera'}); return; }
          if (body.use===true && !phoneRelay.faceReady()) fitSources.yield();     // his press: a phone that is gone no longer holds the place
          send(200,{ok:true,delivery:outputState()}); return;
        }
        if (what === 'phone-turn') {
          if (!privatePreview || !ownPage(req) || S.on || S.stopping) { send(403,{error:'setup'}); return; }
          if (![0,90,180,270,'auto'].includes(body?.turn)) { send(400,{error:'turn'}); return; }
          phoneRelay.upright.set(body.turn);
          send(200, {ok:true, phoneUpright:phoneRelay.publishAngle()}); return;
        }
        if (what === 'try' && roomIsLive()) { send(409, { ok:false, error:'live room' }); return; }   // 3.1: no simulated gifts or chat on a real show
        if (what === 'try') {                              // "Try the effects": the same road a real viewer's event takes
          const ev = Wire.cleanEvent(Wire.TRY_EVENTS[body.kind]);
          send(200, { ok: !!ev && fireEvent(ev), on: S.on });
        } else if (what === 'gifts') {                     // his gift list: saved as his own copy (reset: back to the defaults)
          if (body.reset === true) { try { fs.unlinkSync(giftsOwner); } catch { /* there was none */ } }
          else {
            const rows = Wire.cleanGiftRows(body.rows);
            if (!rows) { send(400, { error: 'not a gift list' }); return; }
            fs.mkdirSync(path.dirname(giftsOwner), { recursive: true });
            fs.writeFileSync(giftsOwner + '.tmp', JSON.stringify({ rows }, null, 1)); fs.renameSync(giftsOwner + '.tmp', giftsOwner);
          }
          S.giftsRev = Math.max(S.giftsRev + 1, stampOf(giftsOwner) || Date.now());
          send(200, { ...readGifts(), rev: S.giftsRev });
        } else if (what === 'mask-rest') {                 // his resting face for the Mask (made by the page from the two calm seconds)
          const n = body && body.neutral;
          if (!n || typeof n !== 'object' || !Array.isArray(n.lm) || n.lm.length !== 1434 || !n.lm.every((v) => typeof v === 'number' && Number.isFinite(v))) { send(400, { error: 'not a resting face' }); return; }
          // Preserve other hosts and the inactive camera across classical Mask captures.
          fs.mkdirSync(path.dirname(restFile), { recursive: true });
          keepDamaged(restFile, HostScans.face); keepDamaged(restPeople, HostScans.list);
          const prior = readRest();
          const incoming = HostRest.merge(null, body.nativeFit);
          const host = [1, 2, 3].includes(body.host) ? body.host : Number(Object.keys(incoming)[0]?.[0]) || 0;
          const kept = HostScans.save(prior, stampOf(restFile), n, host, Date.now());      // everybody else keeps their own face
          kept.nativeRest = HostRest.merge(prior?.nativeRest, body.nativeFit);
          const two = HostScans.split(kept);
          for (const [file, data] of [[restPeople, two.book], [restFile, two.top]]) { fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); }
          S.restRev = Math.max(S.restRev + 1, stampOf(restFile) || Date.now());
          S.faces = facesOf(kept);
          if (privatePreview && body.nativeFit?.source === 'phone' && Object.keys(incoming).length === 1) phoneRelay.upright.lock();
          log("the Mask's resting face saved");
          send(200, { ok: true, rev: S.restRev, faces: S.faces, hostFitted: Object.keys(incoming).length === 1 });
        } else if (what === 'bye') {
          if (lookBoard(req)) opts.timerPulse?.(true);
          S.pageSeenAt = 0; S.goneAt = Date.now(); await forceOff('the page closed'); send(200, { ok: true });
        }
        else if (what === 'obs-scene') {
          // his click on the board (or a board Scene he saved): the scene goes on air. Never without the host's switch.
          if (!obsControl.controlOn(obsControlFile)) { send(403, { error: 'off' }); return; }
          if (link.state !== 'ok' || S.stopping) { send(409, { error: 'obs', obs: link.state }); return; }
          try {
            const r = await obsControl.switchScene(link, body.scene);
            if (r.changed) log('OBS scene switched from the board');
            send(200, { ok: true, ...r });
          } catch (e) {
            if (e instanceof obsControl.ControlError) send(e.code === 'no-scene' ? 404 : 400, { error: e.code });
            else { send(502, { error: 'obs-refused' }); log('OBS scene switch failed: ' + (e && e.message)); }
          }
        }
        else if (what === 'password') { link.setPassword(typeof body.password === 'string' ? body.password : ''); send(200, { ok: true }); }
        else if (what === 'prepare-overlay') {
          if (!embedded || !ownPage(req)) { send(403,{error:'setup'}); return; }
          const ready = await queue(async () => {
            const auto = body.auto === true;
            if (privatePreview) {
              const view = outputState();
              if (auto || !S.pageSeenAt || S.stopping || S.on || !view.sceneReady ||
                  body.camera !== S.camera || body.signature !== view.signature) return false;
              probing = false;
              return true;
            }
            if (!S.pageSeenAt || S.stopping || S.on || link.state !== 'ok') return false;
            if (auto && (!probing || !S.restoredFit || !S.fitted || !S.tracking || !body.signature)) return false;
            if (body.signature !== signature || body.camera !== S.camera || !S.camera) return false;
            const savedScene = S.program;
            if (!await sameIdleScene(savedScene)) return false;
            // Read the collection once more right at handoff. Changes during
            // the private check must not inherit the old camera's approval.
            if (probing) {
              await refresh('check saved scene', true);
              if (!visibleCamera || S.program !== savedScene || signature !== body.signature ||
                  S.camera !== body.camera || waitingForIdle) return false;
              if (auto) {
                if (!await reconnectOverlay(body.signature)) return false;
              } else {
                if (!await sameIdleScene(savedScene)) return false;
                await syncOverlay('host confirmed setup');
                if (S.avatar.problem || S.avatar.removed) return false;
              }
              returnTicket = { program: savedScene, signature, until:Date.now()+4500 };
            }
            return outputState().sceneReady && outputState().idle;
          });
          send(200, {ok: !!ready});
        }
        else if (what === 'manual-controls') {
          if (!embedded || !ownPage(req)) { send(403,{error:'setup'}); return; }
          if (privatePreview) { probing = false; send(200,{ok:true}); return; }
          if (probing) {
            probing = false; returnTicket = null; waitingForIdle = true;
            queue(() => refresh('host chose manual controls'));
          }
          send(200,{ok:true});
        }
        else if (what === 'add-phone') {
          if(!ownPage(req)||!['connect','ready'].includes(S.setup)){send(403,{error:'setup'});return;}
          const result=await queue(async()=>{
            const ready=()=>!S.stopping&&S.obs==='ok'&&!S.on&&S.program===body.scene&&phoneReady();
            const added=await scene.addPhone(link,body.scene,base+'/phone-cam.html',ready);
            if(added!=='added')return added;
            record.camera=scene.PHONE_INPUT;record.cameraWhy='chosen';S.projectorAllowed=true;saveRecord();
            await refresh('phone source added');
            return 'added';
          });
          send(200,{result});
        }
        else if (what === 'camera') {
          if (privatePreview && !S.cameras.some(c => c.name === body.name)) { send(400,{error:'camera'}); return; }
          record.camera = typeof body.name === 'string' && body.name ? body.name : null;
          record.cameraWhy = 'chosen';
          S.projectorAllowed = !privatePreview;            // the normal camera window may open only after a pick
          saveRecord();
          await queue(() => refresh('camera chosen'));
          if (fitSources?.requested() && S.camera===body.name) fitSources.select(true,camera,privateInputId);
          send(200, publicState());
        } else if (what === 'remove') {
          await forceOff('removed from OBS');
          await queue(async () => {
            if (link.state !== 'ok') throw new Error('OBS is not connected');
            await scene.removeAvatar(link, record.items);
            record.items = []; record.input = null; saveRecord();
            S.avatar = { placed: 0, scenes: [], problem: null, removed: true };
            log('avatar taken out of OBS');
          });
          send(200, publicState());
        } else if (what === 'add') {
          S.avatar.removed = false;
          await queue(() => refresh('put back'));
          send(200, publicState());
        } else if (what === 'picker') {
          // B2. The page asked for the camera window and it has not come. Two different things, told apart here:
          //  - Chrome's share list is really on screen (a window of the page's own Chrome that is neither the page nor
          //    the sharing bar): it is closed, the slower way for this run, and it COUNTS (seen on two starts with no
          //    good start between them = the slower way on the next starts too, while this Chrome version stays);
          //  - nothing of the kind is on screen: the PC was slow. That is never counted. { probe: true } (the page is
          //    still waiting, up to 15 s) changes nothing; the page giving up = the slower way for a minute, then the
          //    window is tried once more while the slower way keeps running; late again = the slower way for this run.
          const major = uaMajor(req.headers['user-agent']) || S.chromeMajor;
          let closed = 0;
          if (!embedded) try {                             // (inside LIVE Link no share list exists, and the page's process owns LIVE Link's own windows: nothing is ever closed)
            const wins = await W.listWindows();
            const pageWin = wins.find((x) => x.title === PAGE_TITLE && (!S.chrome || x.pid === S.chrome.pid));
            for (const x of wins) if (pageWin && x.pid === pageWin.pid && x.hwnd !== pageWin.hwnd && !x.title.includes(' is sharing ')) { await W.closeWindow(x.hwnd, x.title); closed++; }
          } catch { /* the page reloads anyway */ }
          if (closed) {
            S.noWindowRun = true; S.restartUntil = Date.now() + 15000; S.restartAt = Date.now();
            record.pickerSeen = (record.pickerSeen || 0) + 1;
            if (major && record.pickerSeen >= 2) record.noWindowFor = major;
            saveRecord();
            log('Chrome showed its share list (' + closed + ' window(s) closed): the slower way' + (record.noWindowFor === major ? ' from now on with Chrome ' + major : ' for this run') + ' [seen ' + record.pickerSeen + ' time(s)]');
          } else if (body.probe !== true) {
            S.restartUntil = Date.now() + 15000; S.restartAt = Date.now();
            S.windowTimeouts++;
            if (S.windowTimeouts >= 2 || body.retry === true) { S.noWindowRun = true; log('the camera window came too late again (no share list on screen): the slower way for this run. Nothing is counted for the next start.'); }
            else { S.noWindowUntil = Date.now() + WINDOW_RETRY_MS; log('the camera window came too late (no share list on screen): the slower way for now, the window is tried again in ' + Math.round(WINDOW_RETRY_MS / 1000) + ' s. Nothing is counted.'); }
          }
          send(200, { ...publicState(), closed });
        } else if (what === 'picture') {                  // the page says the camera window gives no picture: look after it
          await queue(() => ensureProjector(true));
          send(200, publicState());
        } else send(404, { error: 'unknown' });
      } catch (e) { send(500, { error: 'failed' }); log(what + ' failed: ' + (e && e.message)); }
    });
    return true;
  }
  /** a sign of life from the page (its pulse, or its tracker / microphone talking over the relay) */
  function seen() { const now = Date.now(); S.pageSeenAt = now; S.pageEver = true; if (now - S.restartAt > 1500) S.restartUntil = 0; }
  /** the avatar page in OBS said something (hello / ack): it is alive */
  function lifeSeen() {
    S.lifeAt = Date.now();
    if (S.watch.stage) log('the avatar page in OBS answers again');
    S.watch.stage = 0; S.avatarSilent = false;
  }
  // every relayed `avatar` message from this run's page window decides ON / OFF in OBS
  const hostReqAt = {};      // (DEC 9: 1 a second per request name)
  // Hardware rehearsal only. Record a bounded set of diagnostic labels,
  // never positions, sound, chat, viewer identifiers, payloads or camera data.
  // Only an acknowledged drawing of the selected portrait reaches this point.
  let lastHandReport=-Infinity;
  const handFlags=new Set();
  function reportPracticeHands(ack,isMask,isCamera,now){
    if(!show31||!privatePreview||preview31||process.env.LIVE_LINK_SHOW_31_HARDWARE!=='1'||!ack)return;
    const kind=isMask?(isCamera?'camera':'mask'):'avatar';
    const m=ack.mochi,reason=ack.handCheck;
    if(m?.pickupEnabled!==true&&reason==null&&!Number.isInteger(ack.trackedHands))return;
    const tag=['waiting','empty','invalid','hand','late','failed','face','busy','settling','weak','edge','closed','fist','menu'].includes(reason)?reason:'';
    const touch=['off','paused','waiting','show_hand','open','aim','ready','pinching','held','squeezed','hit','chewing','spit','perched'].includes(m?.touch)?m.touch:'';
    const count=[0,1,2].includes(ack.trackedHands)?ack.trackedHands:null;
    if(lastHandReport>now){lastHandReport=-Infinity;handFlags.clear();}
    if(count!==null)handFlags.add(kind+'='+count);
    if(tag)handFlags.add(kind+'/'+tag);
    if(touch)handFlags.add(kind+'-'+touch);
    reportPracticeSpells(ack.spellNews,now);
    // The older Fire hand effect also throws fire, with no eyes or costume.
    if(ack.fireState?.phase==='released')handFlags.add(kind+'-old-fire-thrown');
    if(!handFlags.size||now-lastHandReport<12000)return;
    lastHandReport=now;
    host({t:'log',line:'Private hands · observed checks '+[...handFlags].join(' ')});
    handFlags.clear();
  }
  // Every spell cast, miss and end, once, in fixed words. Several portraits
  // read the same hand, so the same event from a second one is not repeated.
  const spellSeen=new Map(),spellTold=new Map();
  function reportPracticeSpells(news,now){
    if(!Number.isSafeInteger(news?.from)||!Array.isArray(news.items))return;
    const words={what:['cast','miss','end'],kind:['fire','lightning','orbs','transform','robot','vanish','ribbons','space'],
      why:['triangle','flame','bolt','glass','star','shield','wings','button','time','stopped','replaced','off','small','open','shape','still','timeout',
        'long','lost','jump','hand','pinch','edge','view','covered','late','invalid',
        'face','busy','slow','curl','steady','lower','running','early']};
    let last=spellSeen.get(news.from)||0;
    for(const row of news.items.slice(-6)){
      if(!Array.isArray(row))continue;
      const [id,what,why,kind]=row;
      if(!Number.isSafeInteger(id)||id<=last||!words.what.includes(what)||!words.why.includes(why))continue;
      last=id;
      const text=what+(words.kind.includes(kind)?' '+kind:'')+' '+why,before=spellTold.get(text);
      if(before&&before.from!==news.from&&now-before.at>=0&&now-before.at<2500)continue;
      spellTold.set(text,{from:news.from,at:now});
      host({t:'log',line:'Private hands · spell '+text});
    }
    spellSeen.set(news.from,last);
    if(spellSeen.size>32)spellSeen.delete(spellSeen.keys().next().value);
  }
  function onRelay(msg, who) {
    if (who && who.kind === 'avatar') {
      let drawnAt=Date.now();
      if(privatePreview && show31 && msg.t==='avatar-ack'){
        // server.js strips the run before sending to the desk. Only tag a
        // frame after this run, selection and draw have actually qualified.
        msg.deskFrameAt=0;
        // Mask and camera report a fresh draw via prepare.moving. A host
        // separately stamps its last completed render. Never re-date a
        // queued preview/heartbeat when the event loop or PC wakes up.
        if(msg.run!==stamp || !Number.isFinite(msg.at) || msg.at>drawnAt || drawnAt-msg.at>=2600)return;
        if(S.pictureSince>drawnAt)S.pictureSince=0;  // local clock moved back
        if(privateFrameAt>drawnAt)privateFrameAt=0;
        if(msg.at<S.pictureSince || msg.at<privateFrameAt)return;
        drawnAt=msg.mask ? msg.at : msg.presentedAt;
        if(!Number.isFinite(drawnAt)||drawnAt<=0||drawnAt>msg.at||drawnAt<S.pictureSince||
            drawnAt<privateFrameAt)return;
      }
      lifeSeen();
      if(privatePreview&&msg.t==='avatar-ack'&&msg.run===stamp)privateFrameAt=0;
      if (msg.t === 'avatar-ack' && msg.run === stamp && msg.on && S.on && S.lastAvatar?.on) {
        const a=S.lastAvatar, native=['cat07','hatter15'].includes(a.character);
        const style=a.maskStyle||'classic',reported=msg.mask?.styleStats;
        // A pose from the previous mask can arrive during a dissolve.
        // The last hero ID does not identify the active mask.
        const specific=show31&&privatePreview&&a.mask&&!a.camMode&&['conjure','hatter','neoncat','toxiccat'].includes(style);
        const selected=a.mask ? !!msg.mask && !!msg.mask.cam?.on===!!a.camMode &&
          (!specific || reported?.style===style && reported.ready===true && reported.look===style) :
          !msg.mask && msg.character===a.character;
        if (!selected) return;
        // Only the private Picture can continue a proven mask at rest.
        // Match the selected style again after transitions, including stock looks.
        const presenting=show31&&privatePreview&&a.mask&&!a.camMode&&a.maskMode!=='visualizer'&&
          reported?.style===style&&msg.mask.stageLook==='mask:'+style&&msg.mask.prepare?.step==='live'&&msg.mask.prepare.presenting===true;
        const ready = a.mask ? msg.mask.ok!==false && msg.mask.drawn && (!msg.mask.prepare || msg.mask.prepare.moving || presenting)
          : native ? msg.ready===true && msg.hostModel==='ready' : msg.ready!==false;
        pictureAt = ready ? drawnAt : 0;
        if(privatePreview)privateFrameAt=ready&&msg.ready===true&&
          (!privateFaceCam()||msg.mask.cameraFx?.source===(a.deskCam?'camera':'phone'))?pictureAt:0;
        if(privatePreview && show31)msg.deskFrameAt=privateFrameAt;
        if(privatePreview&&show31&&ready&&privateFrameAt&&typeof reportPracticeHands==='function')
          reportPracticeHands(a.mask?msg.mask:msg,!!a.mask,!!a.camMode,Date.now());
      }
      return;
    }
    // V9 ROLL CALL: the window asks LIVE Link for something (one press = one request: a double click inside a second is one)
    if (msg.t === 'host-req') {
      if (privatePreview && !show31) return;
      const r = hostRequest(msg, who);
      if (r && (opts.onHost || (r.req === 'clip-that' && dataDir)) && Date.now() - (hostReqAt[r.req] || 0) >= 1000) {
        const now = hostReqAt[r.req] = Date.now(); if (opts.onHost) host(r);
        if (r.req === 'clip-that' && dataDir) { try { fs.appendFileSync(path.join(dataDir, CLIP_MARKS), JSON.stringify({ at: now, iso: new Date(now).toISOString(), by: 'vtuber-board' }) + '\n'); } catch { /* the mark in LIVE Link is the one that counts */ } }
      }
      return;
    }
    if (msg.t === 'perf' || msg.t === 'mic') { seen(); return; }
    if (msg.t === 'v9-theme') { S.strobe = msg.strobe === true && !(Number(msg.intensity) <= 0); syncMusic(); return; }
    if (msg.t !== 'avatar') return;
    const needed = needsPhoneHands(msg);
    if (S.needed !== needed) {
      S.needed = needed;
      if (ownPhone) ownPhone.setHandsNeeded(needed);
      if (opts.onHost) host({ t: 'phone-hands', needed });
    }
    if ((privatePreview&&show31&&S.lastAvatar?.on!==msg.on) || S.lastAvatar?.mask !== msg.mask || S.lastAvatar?.character !== msg.character || !!S.lastAvatar?.camMode !== !!msg.camMode || !!S.lastAvatar?.groupCam !== !!msg.groupCam ||
        (privatePreview&&show31&&msg.mask&&!msg.camMode&&(S.lastAvatar?.maskStyle||'classic')!==(msg.maskStyle||'classic'))) {
      pictureAt = privateFrameAt = 0;
      if(privatePreview&&show31)S.pictureSince=Date.now();
      if(privatePreview)++sceneGeneration;
    }
    S.lastAvatar = msg;
    if(privatePreview&&!privateFaceCam())phoneRelay.stopPortrait();
    syncMusic();
    const on = msg.on === true;
    if (on !== S.on) queue(() => {
      // A later button press wins even during a slow OBS operation.
      if (on !== (S.lastAvatar?.on === true) || (on && stopCalled)) return;
      return applyOn(on);
    });
  }

  // The fallback picture path: the tracker asks for camera pictures one by one. It talks to THIS server (no password);
  // the server passes on only the few read-only requests that path needs. The OBS password never reaches a page.
  const shotServer = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  shotServer.on('connection', (ws) => {
    ws.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.0.0', rpcVersion: 1 } }));
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      const d = msg.d || {};
      if (msg.op === 1) { ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } })); return; }
      if (msg.op !== 6) return;
      const privateShot = privatePreview && d.requestType === 'GetSourceScreenshot';
      const shotInput = privateShot ? privateInputId : null;
      const answer = (ok, data, code, comment) => {
        if (ws.readyState !== 1) return;
        if (ok && privateShot && !privateFrameAllowed(d.requestData,shotInput)) {
          ok=false; code=600; comment='Camera changed';
        }
        const out = { requestType: d.requestType, requestId: d.requestId, requestStatus: ok ? { result: true, code: 100 } : { result: false, code, comment } };
        if (ok) out.responseData = data;
        ws.send(JSON.stringify({ op: 7, d: out }));
      };
      if (!SHOT_REQUESTS.has(d.requestType)) { answer(false, null, 204, 'not passed on'); return; }
      if (privateShot && !privateFrameAllowed(d.requestData,shotInput)) {
        answer(false, null, 600, 'Select a camera visible in the current scene'); return;
      }
      if (privateShot && lensStamp()) {
        // Bind to this input rather than its reusable label. Loss of UUID
        // support falls back to plain tracking on the next ordinary frame.
        const revision=lensStamp(), request={...d.requestData,sourceUuid:privateInputId};
        delete request.sourceName;
        link.call(d.requestType, request).then(r=>{
          if (revision === lensStamp()) answer(true,{...r,privateLens:revision});
          else answer(false,null,600,'Camera changed');
        },e=>{
          if (revision === lensRevision) revokeLens();
          answer(false,null,typeof e.code === 'number' ? e.code : 207,e.message);
        });
        return;
      }
      link.call(d.requestType, d.requestData || {}).then((r) => answer(true, r), (e) => answer(false, null, typeof e.code === 'number' ? e.code : 207, e.message));
    });
    ws.on('error', () => {});
  });
  // PHONE LINK (phone-relay.js): the host's phone, handed over by LIVE Link. The face and hand points go only to this
  // run's own page window (the tracker in it); the camera picture goes to pages of this server (phone-cam.html in OBS:
  // server.js has already refused every other origin). Asked for a key frame -> the parent passes it to the phone.
  const phoneRelay = createPhoneRelay({ privatePreview:!!privatePreview, privateFaceCam, dataDir,
    allow: (kind, req) => (kind === 'track' ? ownPage(req) : !privatePreview ||
      ((req.url === '/phone-video?fit=1' || req.url === '/phone-video?portrait=1') && privateAccess(req,true))), onAsk: (what) => { if (ownPhone) ownPhone.keyframe(); else host({ t: 'phone-ask', what }); } });
  // PHONE ON ITS OWN (Dec 11 2026, for the Dec 12 show): the released LIVE Link (2.5.0) has no phone link, so this process
  // holds the phone itself (phone-link.js, LIVE Link's own file): adb forward 8795 / 8796 every 2 s while not connected,
  // the two connections, the clock, into the relay above. The real run only (a test run has opts.phoneLink or nothing);
  // VTUBER_PHONE=0 switches it off. The moment a LIVE Link that has its own phone link hands over a phone message
  // (vt.phone below), this one steps aside for good: two PCs on one phone would take turns throwing each other off.
  let ownPhone = null, parentPhone = false;
  const phoneOpts = opts.phoneLink !== undefined ? opts.phoneLink : test || process.env.VTUBER_PHONE === '0' ? null : {};
  if (phoneOpts) {
    try {
      ownPhone = new PhoneLink({ slowWatch: require('./js/host28/phone-rate.js').watch(), ...phoneOpts, sink: (ch, buf) => phoneRelay.feed(ch, buf), log: (level, text) => log('phone: ' + text) });
      ownPhone.obsPort = port;
      ownPhone.start();
    } catch (e) { ownPhone = null; log('phone: not started (' + (e && e.message) + ')'); }
  }
  const takeParentPhone = (ch, buf) => {
    if (!parentPhone) { parentPhone = true; if (ownPhone) { try { ownPhone.stop(); } catch { /* stopped */ } ownPhone = null; log('phone: LIVE Link holds the phone; this process stepped aside'); } }
    phoneRelay.feed(ch, buf);
    if (fitSources && ch==='t') fitSources.track(buf,phoneRelay);
  };
  /** what /api/vt/phone answers: the phone's card and numbers (never a landmark, never a picture) */
  function phoneReady() {
    const r=phoneRelay.stats();
    return r.videoReady&&r.hello&&r.fresh;
  }
  function phoneState() {
    const r = phoneRelay.stats();
    const out = { by: ownPhone ? 'vtuber' : parentPhone ? 'livelink' : 'none', relay: r };
    if (ownPhone) {
      const s = ownPhone.getState();
      out.card = ownPhone.card();
      out.link = { adb: s.adb, live: s.live, problem: s.problem, tries: s.tries, track: s.track, video: s.video, rates: s.rates, delayMs: s.delayMs, rttMs: s.rttMs, total: s.total, phone: s.phone || null, status: s.status, videoConfig: s.videoConfig };
    }
    return out;
  }
  const upgrade = (req, socket, head) => {
    if (phoneRelay.upgrade(req, socket, head)) return true;
    if ((req.url || '/').split('?')[0] !== '/') return false;
    if (!ownPage(req)) { socket.destroy(); return true; }   // camera pictures only for this run's own page window
    shotServer.handleUpgrade(req, socket, head, (ws) => shotServer.emit('connection', ws, req));
    return true;
  };

  app = await serverJs.start(port, { api, onRelay, testMochi, practiceCard, upgrade, practiceSong: practiceSongFrom, accept, headers, cast, ...(privatePreview ? { privateAccess } : {}), ...(test && typeof opts.picFetch === 'function' ? { picFetch: opts.picFetch } : {}), ...(dataDir ? { calibFile: path.join(dataDir, 'calib-saved.json') } : {}), signDir:signLocation, ...(embedded ? { ownOriginOnly: true, onMissing: (p) => log('a file the page asked for is not there: ' + p) } : {}) });
  if (!embedded) S.chromeMajor = chromeMajor(findChrome() || '');
  log('started on ' + base + (obsUrl ? ' (test OBS)' : ''));
  // Inside LIVE Link: the parent hears "ready" NOW, the moment the page can be served. What follows (finding OBS, adding
  // the avatar, opening the camera's window: on a slow PC the window listings alone can take minutes) is reported on its
  // own through `state` and `camera-window`, so a slow first start is never taken for a dead one and ended half way.
  if (embedded) host({ t: 'ready', port, test, wire: 2, ...(lookProof ? { lookProof } : {}) }); // private IPC only
  if (recordMigrated) { log(recordMigrated); saveRecord(); }

  link.on('state', (state) => {
    S.obs = state;
    obsEpoch++; checkingOutputs = null; outputs = idleInfo();
    if (!privatePreview) pictureAt = 0;
    signature = ''; visibleCamera = false; returnTicket = null;
    if (privatePreview) {
      clearScene('connection');
      revokeLens();
      ++lensCheckId;lensOutputKnown=false;lensOutputs.clear();
      if (state==='ok') readLensOutputs().catch(()=>{});
      S.camera = null; S.cameraWhy = ''; S.cameras = []; S.view = { turn:0, flip:'none' };
      S.program = ''; S.onAirOther = null;
    }
    if (probing && !privatePreview) waitingForIdle = true;
    log('OBS: ' + state);
    meterInputs();
    if (state === 'ok') { queue(() => refresh('connected')); }
    else { S.projector = { state: 'none', title: '', hwnd: 0, ours: false }; }
  });
  if (!preview31) link.start();   // 3.1 preview: no OBS connection attempt at all

  // ---------------------------------------------------------------- the clock: scene changes, the page's pulse, stopping
  let done;
  const finished = new Promise((r) => { done = r; });
  let lastProgramCheck = 0;
  const watchMs = opts.watchMs || WATCH_MS;
  /**
   * The avatar is ON and its scene is on air, but the avatar page in OBS says nothing (it never loaded, or it died): press
   * the source's own "Refresh" button, then give it a new address, then tell him in one sentence. Any word from it ends this.
   */
  function watchAvatar(now) {
    if (privatePreview) return; // never refresh or retarget the existing OBS source
    const w = S.watch;
    const shown = S.on && link.state === 'ok' && !!record.input && !S.avatar.removed && record.items.some((i) => i.scene === S.program);
    if (!shown) { w.from = 0; w.stage = 0; S.avatarSilent = false; return; }
    if (!w.from) w.from = now;
    if (w.stage >= 3 || now - Math.max(S.lifeAt, w.from) <= watchMs[w.stage]) return;
    const stage = w.stage++;
    w.from = now;
    if (stage === 0) {
      log('the avatar page in OBS gives no answer: pressing its Refresh');
      link.call('PressInputPropertiesButton', { inputName: record.input, propertyName: 'refreshnocache' }).catch((e) => log('Refresh failed: ' + e.message));
    } else if (stage === 1) {
      stamp = newStamp();
      castCookie = 'vtcast_' + port + '=' + crypto.randomBytes(16).toString('hex');
      app?.retireCastPicture?.();
      log('the avatar page in OBS still gives no answer: a new address for it');
      queue(() => refresh('the avatar page gave no answer'));
    } else { S.avatarSilent = true; log('the avatar page in OBS gives no answer: the page says so'); }
  }
  let toldWindow = '', toldState = '';
  /** the card's state inside LIVE Link: plain codes only (no names of viewers, no password, no picture) */
  function hostState() {
    const a = S.lastAvatar || {};
    const delivery = outputState();
    const relay = privatePreview ? phoneRelay.stats() : null;
    // Recalibration on a shared PC invalidates the previous host's consent.
    // Keep the camera-only stamp stable in the private guide during that fit.
    if (delivery.signature) delivery.signature = crypto.createHash('sha256')
      .update(delivery.signature + ':' + S.restRev).digest('hex');
    return {
      setup:S.setup || null, tracking:!!S.tracking, fitted:!!S.fitted,
      ...(a.audienceCards?.enabled===true?{audienceCards:true}:{}),
      // Two flags for the parent. Only a connected private monitor can
      // ask for missing decoder headers. Neither flag proves a fresh frame.
      ...(relay ? { privatePhoneHello:relay.hello,
        // The portrait checks freshness before opening its socket. Wake the
        // encoder on Face Cam intent too, without changing who may read it.
        privatePhonePicture:relay.videoPages>0 || !!(S.on && S.lastAvatar?.mask && S.lastAvatar?.camMode),
        privatePhoneNeedsVideo:(relay.videoPages>0 || privateFaceCam()) && !relay.videoReady } : {}),
      ...(privateBackup ? { rescue:privateBackup.rescue(!privateFaceCam()?'':a.deskCam||heldCamera&&!relay.hello?'camera':'phone',deskCamera.state().last) } : {}),
      delivery, restoredFit:!!S.restoredFit,
      on: S.on, obs: S.obs, camera: S.camera, cameraAsk: S.cameraWhy === 'ask', cameraKind: (S.cameras.find((c) => c.name === S.camera) || {}).kind || null,
      character: a.mask === true ? 'mask' : typeof a.character === 'string' ? a.character.slice(0, 24) : null,
      avatar: { placed: S.avatar.placed, problem: S.avatar.problem, removed: !!S.avatar.removed, silent: !!S.avatarSilent },
      capture: publicState().capture.mode, sound: sound.state().src, page: !!S.pageSeenAt, pageEver: S.pageEver,
      // V8: is the Puppet show switched on (the Mask picked, its master switch on)? LIVE Link gives its global keys back when it is not
      puppet: puppetOn(a),
    };
  }
  function tellHost() {
    if (!opts.onHost) return;
    const p = S.projector, w = p.state === 'open' && p.hwnd ? p.hwnd + '|' + p.title : '';
    if (w !== toldWindow) { toldWindow = w; host(w ? { t: 'camera-window', hwnd: p.hwnd, title: p.title } : { t: 'camera-window', none: true }); }
    const st = hostState(), key = JSON.stringify(st);
    if (key !== toldState) { toldState = key; host({ t: 'state', ...st }); }
  }
  const clock = setInterval(() => {
    const now = Date.now();
    if (S.stopping) return;
    tellHost();
    watchAvatar(now);
    logRates(now);
    // the minute on the slower way is over: the camera window is looked for again (the page then tries it once more)
    const slower = shotsOnly();
    if (S.wasSlower && !slower && link.state === 'ok') { log('trying the camera window again'); queue(() => ensureProjector()); }
    S.wasSlower = slower;
    if (S.pageEver && S.pageSeenAt && now - S.pageSeenAt > (privatePreview && show31 ? DESK_GONE_MS : PAGE_GONE_MS) && now >= S.restartUntil) { S.pageSeenAt = 0; forceOff('no sign of the page for ' + (privatePreview && show31 ? DESK_GONE_MS : PAGE_GONE_MS) + ' ms'); S.goneAt = now; }
    if (S.pageSeenAt) S.goneAt = 0;
    if (link.state === 'ok' && now - lastProgramCheck >= 2000) {
      lastProgramCheck = now;
      if (embedded && (waitingForIdle || probing || (!S.on && S.setup && S.setup !== 'launched') ||
          (S.on && (!outputs.virtual || now - outputs.at >= 5000)))) {
        readOutputs().then(() => {
          if (returnTicket && returnTicket.until < now) returnTicket = null;
          if (!outputState().idle || setupScanQueued || returnTicket) return;
          // No background scans in the portrait, calibration or handoff.
          // The existing clock also refreshes alternatives in the open picker.
          if (privatePreview) {
            if (!privateCheckOpen() || now - lastSetupScan < (visibleCamera ? 10000 : 4500)) return;
          } else {
            const blocked = !S.on && S.setup && S.setup !== 'launched' && !visibleCamera && !S.avatar.removed;
            if (!waitingForIdle && !(blocked && now - lastSetupScan >= 4500)) return;
          }
          setupScanQueued = true; lastSetupScan = now;
          // A foreground connection or manual choice may have completed
          // while this job waited behind it. Its newer list already wins.
          queue(() => {
            if (privatePreview && lastSetupScan > now) return;
            return refresh('private camera check');
          }).finally(() => { setupScanQueued = false; }).catch(() => {});
        });
      }
      link.call('GetCurrentProgramScene').then(r => {
        const n = r.currentProgramSceneName || r.sceneName;
        if (n && n !== S.program && col && !setupScanQueued) queue(() => refresh('scene on air changed'));
      }, () => {});
    }
    if (stay) return;
    // the page has been gone 4 s, its window is no longer on screen, but its Chrome has not ended: end it (its own, never
    // another), so the app ends now and the next double-click opens a window at once
    if (S.pageEver && !S.pageSeenAt && S.goneAt && now - S.goneAt > 4000 && now >= S.restartUntil && S.chrome && !S.noChild && !S.ending) {
      S.ending = true;
      pageWindowThere().then(async (there) => {
        if (!there && !S.pageSeenAt && S.chrome && !S.stopping) { await endOwnChrome('its window is closed and it did not end by itself'); S.chromeExitedAt = Date.now() - 1500; }
        else if (there) S.goneAt = Date.now();          // the window is there (a page that hangs): look again in 4 s
        S.ending = false;
      }, () => { S.ending = false; });
    }
    // the page is gone for good: its Chrome window was closed, or (no window of ours to watch) it stayed silent for 10 s
    const silent = S.pageSeenAt ? 0 : now - (S.goneAt || S.startedAt);
    const childGone = !S.noChild && !S.chrome && S.chromeExitedAt && now - S.chromeExitedAt > 1500;
    if (childGone && !S.pageSeenAt && S.reopen) { S.reopen = false; S.chromeExitedAt = 0; launchChrome(); return; }
    if ((childGone && !S.pageSeenAt) || (S.noChild && S.pageEver && !S.pageSeenAt && silent > 10000) || (!S.pageEver && now - S.startedAt > 120000)) stop('the page is gone');
  }, 500);

  async function stop(why) {
    if (stopCalled) return finished;
    stopCalled = true;
    log('stopping: ' + why);
    clearInterval(clock);
    const closing = Promise.race([closeProjector(), sleep(4000)]).catch(() => {});
    try { await Promise.race([forceOff('stopping'), sleep(3000)]); } catch { /* ignore */ }
    S.stopping = true;
    try { await Promise.race([chain, sleep(3000)]); } catch { /* ignore */ }
    await closing;
    link.stop(); sound.stop(); practiceSong.end();
    if (ownPhone) { try { ownPhone.stop(); } catch { /* stopped */ } ownPhone = null; }
    if (S.chrome) { const c = S.chrome; S.chrome = null; try { c.kill(); } catch { /* gone */ } }
    for (const c of app.wss.clients) { try { c.terminate(); } catch { /* gone */ } }
    for (const c of shotServer.clients) { try { c.terminate(); } catch { /* gone */ } }
    await new Promise((r) => { app.server.close(() => r()); if (app.server.closeAllConnections) app.server.closeAllConnections(); });
    done(why);
  }

  // OBS first when it answers at once (so the page's Chrome knows the camera window's exact name), then the page
  for (let i = 0; i < 12 && link.state !== 'ok'; i++) await sleep(250);
  if (link.state === 'ok') await chain;
  await launchChrome();
  tellHost();

  return {
    port, stop, done: finished, link, bringToFront, cookie: COOKIE + '=' + TOKEN, event: (raw) => takeEvent(raw,true), roomLive: v => { liveRoom = v === true; tellTestMochis(); }, phone: takeParentPhone, phoneStats: () => phoneRelay.stats(), phoneState, embedded, test, hostState, picStats: () => (app && app.pic ? app.pic.stats() : null),
    state: () => ({ ...publicState(), launches: S.launches || 0, chromePid: S.chrome ? S.chrome.pid : 0, projector: { ...S.projector }, record: JSON.parse(JSON.stringify(record)), stopping: S.stopping, stamp, avatarUrl, windowPath: { slower: shotsOnly(), run: S.noWindowRun, until: S.noWindowUntil, timeouts: S.windowTimeouts }, watch: { ...S.watch }, pageEver: S.pageEver }),
  };
}

// ---------------------------------------------------------------- the earlier VTuber's server holding the place
const run = (exe, args, ms) => new Promise((resolve) => {
  execFile(exe, args, { windowsHide: true, timeout: ms, encoding: 'utf8' }, (err, out) => resolve(err && !out ? '' : String(out || '')));
});

// ---------------------------------------------------------------- the VTuber window's size
/** the control deck's size (js/v9-deck-logic.js: its wide layout from 1000 px); LIVE Link opens its window by the same rule */
const VT_WINDOW = Object.freeze({ w: 1366, h: 768, minW: 1000, minH: 640 });
/**
 * the VTuber window: 1366 x 768, never bigger than the primary screen's work area (the screen without the taskbar), and
 * never smaller than 1000 x 640. `work` = { w, h } in Chrome's --window-size units, or null (unknown: 1366 x 768).
 */
function windowSizeFor(work) {
  const fit = (want, have, min) => (Number(have) > 0 ? Math.max(min, Math.min(want, Math.floor(Number(have)))) : want);
  return { w: fit(VT_WINDOW.w, work && work.w, VT_WINDOW.minW), h: fit(VT_WINDOW.h, work && work.h, VT_WINDOW.minH) };
}
/**
 * the primary screen's work area in device-independent pixels (what Chrome's --window-size counts, at any Windows
 * scaling: the pixels Windows reports, times 96 / the screen's dpi), or null. Read-only: it only asks Windows.
 */
async function primaryWorkArea() {
  if (process.platform !== 'win32') return null;
  const ps = 'Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; ' +
    '$g = [System.Drawing.Graphics]::FromHwnd([IntPtr]::Zero); $d = $g.DpiX; $g.Dispose(); if (-not $d) { $d = 96 }; ' +
    "'' + [int][Math]::Floor($a.Width * 96 / $d) + 'x' + [int][Math]::Floor($a.Height * 96 / $d)";
  const m = /(\d+)x(\d+)/.exec(await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], 10000));
  return m && Number(m[1]) > 0 && Number(m[2]) > 0 ? { w: Number(m[1]), h: Number(m[2]) } : null;
}
/** the process listening on 127.0.0.1:<port> (0 = none) */
async function listeningPid(port) {
  const out = await run('netstat', ['-ano', '-p', 'tcp'], 8000);
  for (const line of out.split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'TCP' && (p[1] === '127.0.0.1:' + port || p[1] === '0.0.0.0:' + port) && (p[3] === 'LISTENING' || p[2] === '0.0.0.0:0')) return Number(p[4]) || 0;
  }
  return 0;
}
/** a process and its parent: name, command line (read-only, through Windows' own process list) */
async function processInfo(pid) {
  const ps = "$p = Get-CimInstance Win32_Process -Filter 'ProcessId=" + Number(pid) + "'; if (-not $p) { 'null'; exit }; " +
    "$q = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $p.ParentProcessId); " +
    "[pscustomobject]@{ name = $p.Name; cmd = $p.CommandLine; ppid = $p.ParentProcessId; pname = $(if ($q) { $q.Name } else { '' }); pcmd = $(if ($q) { $q.CommandLine } else { '' }) } | ConvertTo-Json -Compress";
  try { return JSON.parse((await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], 15000)).trim() || 'null'); } catch { return null; }
}
const portFree = (port) => new Promise((res) => { const c = net.connect(port, '127.0.0.1'); c.once('connect', () => { c.destroy(); res(false); }); c.once('error', () => res(true)); });
/**
 * Is the place held by THIS folder's own earlier server (v2: start-vtuber.bat runs `node server.js` here)? Then close
 * it (its black window too) and say so in the log. Only that exact program is ever closed: node running this folder's
 * server.js, started by this folder's start-vtuber.bat (or by its full path). Returns true when the place is free now.
 */
async function closeOldServer(port, opts = {}, log = () => {}) {
  const test = port !== 8791;
  let bat = path.join(ROOT, 'start-vtuber.bat');
  const fake = opts.oldServerBat || process.env.VTUBER_OLD_BAT;
  if (test && fake) {                                  // a test's pretend start-vtuber.bat: only ever one under tmp/
    const f = path.resolve(fake);
    if (!f.toLowerCase().startsWith(path.join(ROOT, 'tmp').toLowerCase() + path.sep)) throw new Error('a pretend start-vtuber.bat must be under tmp/');
    bat = f;
  }
  const pid = await listeningPid(port);
  if (!pid) return portFree(port);
  const p = await processInfo(pid);
  if (!p || String(p.name).toLowerCase() !== 'node.exe') { log('the place ' + port + ' is held by another program (' + (p && p.name) + ', pid ' + pid + '): not touched'); return false; }
  const m = /^\s*(?:"[^"]*"|\S+)\s+(?:"([^"]+)"|(\S+))\s*$/.exec(String(p.cmd || ''));
  const script = m ? (m[1] || m[2]) : '';
  const lower = (x) => String(x || '').toLowerCase();
  const byBat = lower(p.pname) === 'cmd.exe' && lower(p.pcmd).replace(/"/g, '').includes(lower(bat));
  const ownScript = lower(script) === lower(path.join(ROOT, 'server.js')) || (lower(script) === 'server.js' && byBat);
  if (!ownScript) { log('the place ' + port + ' is held by node (pid ' + pid + ', not this folder\'s earlier server): not touched'); return false; }
  log('the earlier VTuber server (start-vtuber.bat, pid ' + pid + ') holds the place: closing it');
  if (byBat) await run('taskkill', ['/PID', String(p.ppid), '/T', '/F'], 8000);   // its black window and the server in it
  else await run('taskkill', ['/PID', String(pid), '/F'], 8000);
  for (let i = 0; i < 40; i++) { if (await portFree(port)) return true; await sleep(150); }
  return false;
}

/** Is a VTuber already running on this port? Then only bring its page to the front. */
function alreadyRunning(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/vt/front', timeout: 8000 }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on('error', () => resolve(0));
    req.on('timeout', () => { req.destroy(); resolve(0); });
  });
}

/**
 * Start the app; the place taken: a VTuber that runs = its window comes to the front (null); one that is just ending =
 * wait for it; this folder's earlier server (start-vtuber.bat) = closed by itself, then start. Anything else: EADDRINUSE.
 */
async function bootOneClick(opts = {}) {
  if (opts.privatePreview) throw new Error('Private fittings open inside LIVE Link only');
  const port = Number(opts.port || process.env.VTUBER_PORT) || 8791;
  let tookOver = false;
  for (let tries = 0; ; tries++) {
    try { return await startOneClick(opts); } catch (err) {
      if (!err || err.code !== 'EADDRINUSE') throw err;
      const code = await alreadyRunning(port);
      if (code === 200) return null;
      if ((code === 503 || code === 0) && tries < 24) { await sleep(500); continue; }
      if (!tookOver) {
        tookOver = true;
        const logFile = opts.logFile !== undefined ? opts.logFile : port !== 8791 ? path.join(ROOT, 'tmp', 'v3', 'run-' + port, 'vtuber.log') : path.join(ROOT, 'tmp', 'vtuber.log');
        const log = (t) => { try { const f = logFile; if (!f) return; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, new Date().toISOString() + ' ' + t + '\n'); } catch { /* no log */ } };
        if (await closeOldServer(port, opts, log)) continue;
      }
      throw err;
    }
  }
}

/** does a VTuber answer on this place? (asked the quiet way: nothing comes to the front, nothing is counted as its page) */
function vtuberAnswers(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/vt/state', timeout: 3000 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { if (body.length < 65536) body += d; });
      res.on('end', () => { let j = null; try { j = JSON.parse(body); } catch { j = null; } resolve(res.statusCode === 200 && !!j && typeof j.obs === 'string' && 'capture' in j); });
      res.on('error', () => resolve(false));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}
/**
 * Start the app inside LIVE Link (livelink-host.js). The place: 8791 first (the address OBS already knows); held by a
 * VTuber (the desktop shortcut's) = code 'STANDALONE', nothing is closed; held by another program = the next free one
 * of 8792 - 8795 (the avatar's address in OBS is rewritten on every start, so OBS follows); none free = code 'NO_PORT'.
 * opts.ports: tests name their own free places (never 8791).
 */
async function bootEmbedded(opts = {}) {
  const ports = Array.isArray(opts.ports) && opts.ports.length ? opts.ports.map(Number) : EMBED_PORTS;
  for (const port of ports) {
    try { return await startOneClick({ ...opts, embedded: true, port }); } catch (err) {
      if (!err || err.code !== 'EADDRINUSE') throw err;
      if (opts.privatePreview) break; // never probe another program or try a show port
      if (await vtuberAnswers(port)) { const e = new Error('a VTuber is already running on this PC (place ' + port + ')'); e.code = 'STANDALONE'; e.port = port; throw e; }
    }
  }
  const e = new Error('no free place for the VTuber (' + ports.join(', ') + ')'); e.code = 'NO_PORT'; throw e;
}

if (require.main === module) {
  let running = null;
  // Anything unexpected: the avatar goes OFF in OBS (his camera comes back) and the small window closes, then the app
  // ends; the next double-click starts it fresh. Without this a crash could leave the avatar covering his camera.
  const crash = (err) => {
    try { fs.mkdirSync(path.join(ROOT, 'tmp'), { recursive: true }); fs.appendFileSync(path.join(ROOT, 'tmp', 'vtuber.log'), new Date().toISOString() + ' crashed: ' + ((err && err.stack) || err) + '\n'); } catch { /* no log */ }
    const end = () => process.exit(1);
    if (!running) return end();
    Promise.race([running.stop('crashed').catch(() => {}), sleep(5000)]).then(end, end);
  };
  process.on('uncaughtException', crash);
  process.on('unhandledRejection', crash);
  bootOneClick().then((vt) => {
    if (!vt) process.exit(0);                            // it was running already: its window is in front now
    running = vt;
    const bye = (why) => vt.stop(why).then(() => process.exit(0));
    process.on('SIGINT', () => bye('stopped by hand')); process.on('SIGTERM', () => bye('stopped')); process.on('SIGHUP', () => bye('window closed'));
    vt.done.then(() => process.exit(0));
  }, async (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error('VTuber could not start: another program is using its place on this PC. Restart the PC, then double-click VTuber.bat again.');
      process.exit(2);
    }
    try { fs.mkdirSync(path.join(ROOT, 'tmp'), { recursive: true }); fs.appendFileSync(path.join(ROOT, 'tmp', 'vtuber.log'), new Date().toISOString() + ' could not start: ' + (err && err.message) + '\n'); } catch { /* no log */ }
    console.error('VTuber could not start. Close this window and double-click VTuber.bat again.');
    process.exit(1);
  });
}

/**
 * The caps of the door, per second (the contract with LIVE Link): 20 gifts, 10 other viewer events, and (V8 fix round S2)
 * 6 show-state / key messages in a bucket of their own, so a busy room can never push out a key press or the show state.
 * -> rateOk(type, nowMs = Date.now())
 */
/** the Puppet show is on: the Mask is the picked character and the window's `v8` switches are there with `on` not false */
// Honor the same consumers as worker-hub. Heroes can need arms. Never
// suppress hands while the fitter, camera overlay or hand puppets are active.
function needsPhoneHands(a) {
  if (!a || typeof a.on !== 'boolean') return true;
  if (isGroupCam(a)) return false;
  if (a.fitHands===true||a.fitWrists===true) return true;
  if (!a.on) return false;
  // With a live paired pose camera, its hand model is already providing
  // both hands. The phone's opt-in saver can rest its own duplicate model.
  if (!a.mask && ['cat07','hatter15'].includes(a.character) && a.desktopPose === true &&
      (a.fullBody === true || a.guestHands === true)) return false;
  return !a.mask || !!a.pv || wantsMaskHands(a);
}
function puppetOn(avatarMsg) { const a = avatarMsg || {}; return a.mask === true && !!a.v8 && typeof a.v8 === 'object' && a.v8.on !== false; }
function createRate() {
  const n = { sec: 0, gift: 0, other: 0, show: 0, roll: 0, audience: 0, answer: 0 };
  return (type, nowMs = Date.now()) => {
    const sec = Math.floor(nowMs / 1000);
    if (sec !== n.sec) { n.sec = sec; n.gift = 0; n.other = 0; n.show = 0; n.roll = 0; n.audience = 0; n.answer = 0; }
    if (type === 'answer') return ++n.answer <= 128;
    if (type === 'audience') return ++n.audience <= 6;
    if (type === 'gift') return ++n.gift <= 20;
    if (type === 'show' || type === 'control') return ++n.show <= 6;
    if (type === 'rollcall' || type === 'linked' || type === 'songnext') return ++n.roll <= 8;   // V9 roll call (DEC 9: and song-next): its own cap
    return ++n.other <= 10;
  };
}

module.exports = { needsPhoneHands, createRate, hostRequest, HOST_REQUESTS, CLIP_MARKS, puppetOn, startOneClick, bootOneClick, bootEmbedded, vtuberAnswers, closeOldServer, findChrome, chromeMajor, EMBED_PORTS, VT_WINDOW, windowSizeFor, primaryWorkArea };
