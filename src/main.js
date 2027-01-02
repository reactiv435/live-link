'use strict';
// ReactivVibe LIVE Link: Electron main process. Owns the TikTok link, the site client, the tray and one window.
const { app, BrowserWindow, Tray, Menu, ipcMain, shell, safeStorage, nativeImage, Notification, powerMonitor, powerSaveBlocker, dialog, globalShortcut, session, desktopCapturer, utilityProcess, screen, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { TikTokLink } = require('./core/tiktok-link');
const { LiveLinkApi } = require('./core/api');
const { Controller } = require('./core/controller');
const { AvatarAccess } = require('./core/avatar-access');
const { Store } = require('./core/store');
const { ShowManager } = require('./core/show-manager');
const { Updater, shouldAutoInstall } = require('./core/updater');
const { TikTokSignIn, USER_AGENT: CHROME_UA, LOGIN_URL, SESSION_COOKIES, SIGNIN_HOSTS } = require('./core/tiktok-signin');
const { pickCaptureSource, extFor, CHUNK_MS } = require('./core/capture');
const { VtuberLink } = require('./core/vtuber-link');
const { mochiLookup } = require('./core/mochi-lookup');
const { VtuberHost, vtuberCard, vtuberEnabled } = require('./core/vtuber-host');
const { PhoneLink, createAdbAsk } = require('./core/phone-link');
const { findAdb } = require('./core/adb-path');
const { createPhoneHeal } = require('./core/phone-heal');
const { execFile, execFileSync } = require('child_process');
const { randomBytes, createHmac } = require('node:crypto');
const { setupVtuberSession } = require('./core/vtuber-session');
const { vtuberWindowSize, fitVtuberWindow } = require('./core/vtuber-window');
const { ShowFeed } = require('./core/show-feed');
const { PuppetKeys, puppetWanted, eatWanted, setKey: setPuppetKey, DEFAULT_KEYS: PUPPET_DEFAULT_KEYS, STREAM_DECK_KEYS } = require('./core/puppet-keys');
const { coverHosts } = require('./core/pictures');
const { createRollCall, lengthOf: rollcallLength, matchLinkCode } = require('./core/rollcall');
const { createSongNext } = require('./core/song-next');
const { stayAwake } = require('./core/stay-awake');
const { EventEmitter } = require('events');
const SITE = require('./site-config.json');

// The bundled ffmpeg (records the LIVE, cuts the review clips) and the clip font. Packaged: resources/ffmpeg/<os>-<cpu>/
// and resources/fonts/. Development: the ffmpeg-static package, or FFMPEG=<path>.
let hostBoost = null;             // the connected host's own boost video (vendor/vtuber/host-boost-video.js)
function ffmpegPath() {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  if (app.isPackaged) return path.join(process.resourcesPath, 'ffmpeg', `${process.platform}-${process.arch}`, exe);
  if (!app.isPackaged) return path.join(__dirname,'..','vendor','ffmpeg','win32-x64',exe);
  try { return require('ffmpeg-static'); } catch { return null; }
}
function fontPath() {
  return app.isPackaged ? path.join(process.resourcesPath, 'fonts', 'ChakraPetch-Bold.ttf') : path.join(__dirname, '..', 'assets', 'fonts', 'ChakraPetch-Bold.ttf');
}

// The installed app sets the launcher's switches itself (core/installed.js), before anything below reads one.
const INSTALLED = app.isPackaged;
if (INSTALLED) require('./core/installed').applyInstalled(process.env);
const APP_ID = INSTALLED ? 'ai.reactivvibe.livelink' : 'ai.reactivvibe.livelink.show31';
const VERSION = app.getVersion();
const IS_MAC = process.platform === 'darwin';
// Windows passes --hidden from the login item; a Mac login item can't carry args, so macOS is asked once the app is
// ready (getLoginItemSettings isn't reliable before that).
let START_HIDDEN = process.argv.includes('--hidden');
// A laptop with two graphics cards starts new programs on the weak one. Chromium reads this only before the app is ready.
app.commandLine.appendSwitch('force_high_performance_gpu');
// STABILITY (Dec 25). The Picture page can open about 18 drawing surfaces in one evening (host, Mask, world, spells, hype, signs).
// Past 16 Chromium throws the least used one away for good, and that can be the host waiting behind a Mask.
app.commandLine.appendSwitch('max-active-webgl-contexts', '32');
// After the graphics driver restarts, Chromium refuses pages new drawing surfaces for a while, and gives up on the graphics
// card after a few restarts. The show must get its picture back each time.
app.commandLine.appendSwitch('disable-domain-blocking-for-3d-apis');
app.commandLine.appendSwitch('disable-gpu-process-crash-limit');
// The browser's own files (web and compiled-shader cache, all in the profile on D:) may never pile up.
for (const [k, v] of [['disk-cache-size', 64 * 1024 * 1024], ['media-cache-size', 32 * 1024 * 1024], ['gpu-disk-cache-size-kb', 65536]]) app.commandLine.appendSwitch(k, String(v));
const API_BASE = process.env.LIVE_LINK_API || SITE.apiBase;      // LIVE_LINK_API = the local mock for testing

// Tests and development only: LIVE_LINK_USER_DATA=<folder> gives this run its OWN data folder (settings, sign-in token,
// logs, the VTuber's files). It is set before the single-instance lock, which is tied to the data folder: such a run
// never wakes, replaces or logs out the LIVE Link the host really uses. A run like that is a TEST RUN: it only starts
// against a local stand-in for the site (LIVE_LINK_API on 127.0.0.1), it never connects to TikTok, and its VTuber only
// talks to a pretend OBS it is given (LIVE_LINK_VTUBER_TEST), never to the real OBS on this computer.
const TEST_RUN = !!process.env.LIVE_LINK_USER_DATA;
// This profile is only for the deliberately launched, unpackaged Windows
// checkout. Never accept a profile path, copy sign-ins or silently substitute
// the pinned release. The existing mock and installed paths stay independent.
// SHOW 3.1. One explicit mode: LIVE_LINK_SHOW_31=1 from "Open Show 3.1". It is NOT the Private 2.9 fitting
// (LIVE_LINK_PRIVATE_29 is refused, port 18791 is never used) and NOT the Connected 2.9 candidate (own app id,
// own data folder, own ports). In this copy:
//   PRIVATE_29 = "the desk, the paired board/picture windows, phone-only tracking and the OBS picture link are on"
//   OFFLINE_29 = "the Private 2.9 audience cuts apply" and is always false here: the TikTok link, the Controller,
//                Mochi attendance/looks, cast grants and the show feed run exactly as in Connected 2.9.
const SHOW_31 = !TEST_RUN && process.env.LIVE_LINK_SHOW_31 === '1';
const PRIVATE_29 = SHOW_31;
// PREVIEW (screenshots only): the Private-style reduced window with a made-up local account. No site, TikTok, OBS,
// camera, microphone, phone or recorder is ever constructed or contacted. Sample data only, watermarked.
const PREVIEW_31 = SHOW_31 && process.env.LIVE_LINK_SHOW_31_PREVIEW === '1';
// Same real device and grant checks. No LIVE graph, preview identity or review writes.
const HARDWARE_31 = SHOW_31 && process.env.LIVE_LINK_SHOW_31_HARDWARE === '1';
const PREVIEW_MARK = 'PREVIEW - sample data';
// Preview-only diagnostics: stages, page loads, console errors, captures. Never used by the show.
function plog(msg) {
  if (!PREVIEW_31) return;
  try {
    const dir = 'D:/claude-cache/RV31-Recovery/preview/RV31-Show/data-preview/Logs';
    require('node:fs').mkdirSync(dir, { recursive:true });
    require('node:fs').appendFileSync(dir + '/preview.log', new Date().toISOString() + ' ' + String(msg).replace(/\b[0-9a-f]{64}\b/gi, '[key]').slice(0, 600) + '\n');
  } catch {}
}
if (PREVIEW_31) {
  plog('--- preview start, pid ' + process.pid);
  process.on('uncaughtException', e => plog('UNCAUGHT ' + (e && e.stack || e)));
  process.on('unhandledRejection', e => plog('UNHANDLED ' + (e && e.stack || e)));
}
function pwatch(w, name) {
  if (SHOW_31 && w && !w.isDestroyed()) memory.attach(w.webContents, { board: 'desk', main: 'window', picture: 'page' }[name] || name);
  if (SHOW_31 && w && !w.isDestroyed()) { actions.attach(w.webContents); drawings.attach(w.webContents); actions.window(w, { board: 'desk', main: 'app', picture: 'picture' }[name] || 'other'); }
  if (SHOW_31 && !PREVIEW_31) swatch(w, name);
  if (!PREVIEW_31 || !w || w.isDestroyed()) return;
  const wc = w.webContents;
  plog(name + ': window created');
  wc.on('did-finish-load', () => plog(name + ': did-finish-load'));
  wc.on('did-fail-load', (_e, code, text, _url, main) => plog(name + ': did-fail-load ' + code + ' ' + text + (main ? ' (main frame)' : '')));
  wc.on('render-process-gone', (_e, d) => plog(name + ': renderer gone ' + (d && d.reason)));
  wc.on('console-message', (e, level, message) => { const lv = typeof level === 'number' ? level : (e && e.level); const text = typeof message === 'string' ? message : (e && e.message);
    if (lv === 3 || lv === 'error' || lv === 2 || lv === 'warning') plog(name + ': console ' + lv + ' ' + text); });
  w.on('closed', () => plog(name + ': closed'));
}
const PREVIEW_SHOT = PREVIEW_31 && typeof process.env.LIVE_LINK_SHOW_31_SHOT === 'string' ? process.env.LIVE_LINK_SHOW_31_SHOT : '';
const OFFLINE_29 = false;
const PRIVATE_TITLE = HARDWARE_31 ? 'LIVE Link · Private hardware check' : 'LIVE Link · Show 3.1' + (process.env.LIVE_LINK_SHOW_31_PREVIEW === '1' ? ' · PREVIEW - sample data' : '');
const PICTURE_TITLE = 'Show 3.1 · Picture';       // obs-picture.js captures exactly this window
const PREVIEW_PORT = 8797;
const SHOW_PHONE_PORTS = { trackPort: 8798, videoPort: 8799 };
// The two Mochi site switches are explicit in Show 3.1 (never "on because unpackaged"). The launcher sets both.
const SHOW_FLAGS = { mochiXP: process.env.LIVE_LINK_SHOW_31_ATTENDANCE, mochiLooks: process.env.LIVE_LINK_SHOW_31_LOOKS };
const SHOW_ENV = /^LIVE_LINK_SHOW_31(?:_ATTENDANCE|_LOOKS|_RECORD|_MELANIE3D|_HARDWARE|_PREVIEW|_SHOT|_SIZE)?$/i;
// D-drive-only show build. Production, fitting, connected and mock profiles stay separate.
// The installed app keeps the normal per-person folder, so pairing and settings from an older LIVE Link carry over.
const connectedRoot = INSTALLED ? app.getPath('userData') : PREVIEW_31 ? 'D:/claude-cache/RV31-Recovery/preview/RV31-Show/data-preview' : 'D:/claude-cache/RV31-Show/data';
if (!TEST_RUN && !INSTALLED) {
  if (!SHOW_31 || process.platform !== 'win32' ||
      Object.keys(process.env).some(k=>/^(LIVE_LINK_|VTUBER_)/i.test(k) && !SHOW_ENV.test(k)) ||
      !['0','1'].includes(SHOW_FLAGS.mochiXP) || !['0','1'].includes(SHOW_FLAGS.mochiLooks) ||
      !['0','1'].includes(process.env.LIVE_LINK_SHOW_31_RECORD) ||
      (process.env.LIVE_LINK_SHOW_31_HARDWARE !== undefined && (!HARDWARE_31 || PREVIEW_31)) ||
      ((PREVIEW_31 || HARDWARE_31) && (SHOW_FLAGS.mochiXP !== '0' || SHOW_FLAGS.mochiLooks !== '0' || process.env.LIVE_LINK_SHOW_31_RECORD !== '0')) ||
      (process.env.LIVE_LINK_SHOW_31_PREVIEW !== undefined && !PREVIEW_31) || (process.env.LIVE_LINK_SHOW_31_SHOT !== undefined && !PREVIEW_31) ||
      process.argv.some(a=>/^--(?:hidden|user-data-dir|disk-cache-dir|media-cache-dir)(?:$|=)/i.test(a))) {
    throw new Error('Use the Show 3.1 launcher (Open Show 3.1.cmd).');
  }
  for (const [key,folder] of [['userData','Profile'],['sessionData','Browser'],['crashDumps','Crashpad'],['logs','Logs']]) {
    const dir = path.join(connectedRoot,folder);
    fs.mkdirSync(dir,{recursive:true});
    if (path.relative(dir,fs.realpathSync.native(dir))!=='') throw new Error('Unexpected profile location');
    app.setPath(key,dir);
  }
  app.setName(PREVIEW_31 ? 'LIVE Link Show 3.1 Preview' : 'LIVE Link Show 3.1');
}
let previewKeys = null, portrait = null, portraitSession = null;
if (OFFLINE_29) {
  try {
    if (process.platform !== 'win32' || process.env.LIVE_LINK_LOCAL_VTUBER !== '1' ||
        Object.keys(process.env).some(k => /^(?:VTUBER_|LIVE_LINK_)/i.test(k) &&
          !/^(?:LIVE_LINK_LOCAL_VTUBER|LIVE_LINK_PRIVATE_29)$/i.test(k)) ||
        process.argv.some(a => /^--(?:hidden|user-data-dir|disk-cache-dir|media-cache-dir)(?:$|=)/i.test(a))) {
      throw new Error('Incompatible launch settings');
    }
    vtuberDir(true); // fail before creating any profile for an incomplete checkout
    function folder(parent, name) {
      const dir = path.join(parent, name);
      fs.mkdirSync(dir, { recursive: true });
      if (!fs.lstatSync(dir).isDirectory() || path.relative(dir, fs.realpathSync.native(dir)) !== '')
        throw new Error('Redirected private folder');
      return dir;
    }
    const home = folder(fs.realpathSync.native(app.getPath('appData')), 'ReactivVibe LIVE Link Private 29');
    // Reject a redirected profile or settings file before Store reads it.
    for (const name of ['settings.json', 'settings.json.tmp']) {
      try {
        const st = fs.lstatSync(path.join(home, name));
        if (!st.isFile() || st.nlink !== 1) throw new Error('Redirected private settings');
      } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    folder(home, 'vtuber');
    app.setPath('userData', home);
    app.setPath('sessionData', folder(home, 'Browser'));
    app.setPath('crashDumps', folder(home, 'Crashpad'));
    app.setAppLogsPath(folder(home, 'logs'));
  } catch {
    dialog.showErrorBox(PRIVATE_TITLE, 'The private profile or its adjacent VTuber files are unavailable. Open the private launcher from this computer again after the files are restored.');
    app.exit(2); return;
  }
}
if (TEST_RUN) {
  app.setPath('userData', path.resolve(process.env.LIVE_LINK_USER_DATA));
  if (!/^http:\/\/127\.0\.0\.1:\d+\//.test(API_BASE)) { process.stderr.write('A run with LIVE_LINK_USER_DATA is a test run: it needs LIVE_LINK_API on http://127.0.0.1:<port>/ (the local stand-in for the site).\n'); app.exit(2); return; }
}
let TEST_VTUBER = null;
if (TEST_RUN) { try { TEST_VTUBER = JSON.parse(process.env.LIVE_LINK_VTUBER_TEST || 'null'); } catch { TEST_VTUBER = null; } }

// A second copy must stop HERE: if it ran on, its startup token refresh would rotate the device token and
// knock the running copy offline mid-show. app.quit() is asynchronous, so exit and return.
if (!app.requestSingleInstanceLock()) { app.exit(0); return; }
app.setAppUserModelId(OFFLINE_29 ? APP_ID + '.private29' : APP_ID);

// ---------------------------------------------------------------- logging (userData/logs/live-link.log, ~1 MB)
// Written in the background (core/log-file.js): the slow show drive can never hold the app up. Serious errors go out at once.
const { createLogFile } = require('./core/log-file');
const { createFreezeWatch } = require('./core/freeze-watch');
const logFolder = () => path.join(app.getPath('userData'), 'logs');
const logFile = createLogFile({ folder: logFolder });
const freezes = createFreezeWatch({ folder: logFolder });      // logs/freezes.log: when, how long, what kind of thing
// logs/memory.log: once a minute, the memory of each part of the app and what kind of thing changed (core/memory-watch.js)
const memory = require('./core/memory-watch').createMemoryWatch({ folder: logFolder, metrics: () => app.getAppMetrics(), state: () => {
  const p = phone?.on_ ? phone.getState() : null;
  return { recorder: show?.recorder?.getState?.().recording ? 'on' : 'off', phone: !p ? 'off' : !p.live ? 'waiting' : p.video === 'open' ? 'video' : 'on' };
} });
// logs/actions.log: one line for every switch, how long it took and the picture's rate just after (core/action-log.js)
// A missing or failing log is no log: it never stops the app, a window or a reconnect.
const actions = (() => {
  let log = null;
  try { log = require('./core/action-log').createActionLog({ folder: logFolder, metrics: () => app.getAppMetrics() }); } catch (e) { console.warn('no action log:', e && e.message); }
  return Object.fromEntries(['attach', 'window', 'pictures', 'flushNow'].map((k) => [k, (...a) => { try { log[k](...a); } catch { /* the show goes on */ } }]));
})();
// logs/drawings.log: the last 20 spell drawings as numbers, no picture, on this PC only (core/draw-log.js)
const drawings = (() => { try { return require('./core/draw-log').createDrawLog({ folder: logFolder }); } catch (e) { console.warn('no drawing log:', e && e.message); return { attach() {} }; } })();
process.on('exit', () => { logFile.flushNow(); freezes.flushNow(); memory.flushNow(); actions.flushNow(); });
const { maskLog } = require('./core/log-mask');
function log(level, msg) {
  msg = maskLog(msg, PRIVATE_29);   // keys, tokens, Bearer and key=/token= values: always masked (core/log-mask.js)
  const line = `${new Date().toISOString()} ${level.toUpperCase()} ${msg}\n`;
  if (!app.isPackaged) process.stdout.write(line);
  logFile.write(line, level === 'error');
}
// SHOW 3.1 (perf2, Dec 19 playtest "several crashes"): the show build logged nothing when a window hung, its GPU process
// died or its page threw, so a crash left no trace. Now each is one line in this log (addresses and keys masked by
// log(); page errors: the first 8 of each kind per window, then one line per 50). Nothing is sent anywhere.
function swatch(w, name) {
  if (!w || w.isDestroyed()) return;
  const wc = w.webContents, seen = new Map();
  freezes.attach(wc, { board: 'desk', main: 'app window' }[name] || name);
  let hungAt = 0;
  w.on('unresponsive', () => { hungAt = Date.now(); log('warn', `${name}: window not responding`); });
  w.on('responsive', () => { if (hungAt) log('info', `${name}: responding again after ${Math.round((Date.now() - hungAt) / 100) / 10} s`); hungAt = 0; });
  wc.on('render-process-gone', (_e, d) => log('warn', `${name}: page process ended (${d && d.reason}, code ${d && d.exitCode})`));
  wc.on('preload-error', (_e, _p, err) => log('warn', `${name}: preload error ${String(err && err.message || err).slice(0, 200)}`));
  wc.on('console-message', (e, level, message) => {
    const lv = typeof level === 'number' ? level : (e && e.level);
    if (!(lv === 3 || lv === 'error')) return;
    const text = String(typeof message === 'string' ? message : (e && e.message) || '').replace(/\s+/g, ' ').replace(/\?[^\s'"]*/g, '?…').slice(0, 300);
    if (!/Uncaught|Error|failed|lost/i.test(text)) return;
    const key = text.slice(0, 90), n = (seen.get(key) || 0) + 1;
    if (seen.size > 200 && !seen.has(key)) return;
    seen.set(key, n);
    if (n <= 8 || n % 50 === 0) log('warn', `${name}: page error${n > 8 ? ' (x' + n + ')' : ''}: ${text}`);
  });
}
if (SHOW_31 && !PREVIEW_31) app.on('child-process-gone', (_e, d) => { if (d && d.reason !== 'clean-exit') log('warn', `app: ${d.type} process ended (${d.reason}, code ${d.exitCode})${d.type === 'GPU' ? ': windows may flash or go blank while it restarts' : ''}`); });
if (SHOW_31 && !PREVIEW_31) app.whenReady().then(() => freezes.start());
if (SHOW_31) app.whenReady().then(() => memory.start());
process.on('uncaughtException', (e) => log('error', `uncaught: ${e && e.stack || e}`));
process.on('unhandledRejection', (e) => log('error', `unhandled: ${e && e.stack || e}`));

let win = null, tray = null, ctl = null, store = null, show = null, vtuber = null;
let vtHost = null, vtWin = null, vtSession = null, vtOpening = null;
let privateReview = null;
let siteApi = null;                       // the one LiveLinkApi (device credential inside); the review desk bridge reads it
let privateStageAudio = null;
let privateMochiAudio = null, privateOpening = null, privateSong = null;
let privatePopAudio = null;
let privatePictureAudio = null;
let privateVoice = null;
let privateCamera = null;
let showFeed = null, puppetKeys = null;   // V8: the show state for the Mask, and the keys for its puppet moves
let phoneAdbUsed = false;                 // 2.6.0: adb ran this session (the phone was switched on): its server is ended at quit
let phoneHeal = null;                     // 2.6.0: the phone's start messages for a VTuber that was still starting (core/phone-heal.js)
let songNext = null;                      // DEC 9: "Whose song is up next?" (core/song-next.js)
let rollcall = null;                      // V9: the roll call the host starts from the VTuber window (core/rollcall.js)
let trayKind = '';

// Pop-ups: connected to the LIVE, lost it for more than 20 s, and the end-of-LIVE summary.
function notify(title, body, onClick) {
  if (!store || store.get('notify') === false || !Notification.isSupported()) return;
  // silent: a hosting PC is usually capturing its own audio into the stream
  try { const n = new Notification({ title, body, icon: iconPath('icon.png'), silent: true }); if (onClick) n.on('click', onClick); n.show(); } catch {}
}

// 2.1.0: something broke during a LIVE (lost the LIVE, not recording). On top of the pop-up: the taskbar flashes and the
// window plays a short alert sound (Settings > Alert sound; it is on by default, and a stream that captures this
// computer's audio may carry it, which is why it is short and the pop-ups themselves stay silent).
function alertHost(kind, text) {
  if (!win || win.isDestroyed()) return;
  try { win.webContents.send('alert', { kind, text: text || null, sound: SHOW_31 && kind === 'recording' ? false : store ? store.get('alertSound') !== false : true }); } catch {}
  try { win.flashFrame(true); setTimeout(() => { if (win && !win.isDestroyed()) win.flashFrame(false); }, 6000); } catch {}
}

// "Clip that" hotkey: held only while a recording runs, so the key isn't taken from other apps the rest of the time.
// No pop-up or sound when pressed (the PC may be capturing its screen and audio into the stream): the taskbar flashes.
const MOMENT_KEYS = { F8: 'F8', F9: 'F9', F10: 'F10', 'Ctrl+Shift+M': 'CommandOrControl+Shift+M', off: null };
let momentKeyHeld = null, momentKeyOk = true;
function momentKey() { const k = store && store.get('momentKey'); return Object.prototype.hasOwnProperty.call(MOMENT_KEYS, k) ? k : 'F8'; }
function syncMomentKey(recording) {
  const want = recording && !TEST_RUN ? MOMENT_KEYS[momentKey()] : null;
  if (momentKeyHeld === want) return;
  if (momentKeyHeld) { try { globalShortcut.unregister(momentKeyHeld); } catch {} momentKeyHeld = null; }
  momentKeyOk = true;
  if (!want) return;
  try { momentKeyOk = globalShortcut.register(want, () => markMoment('hotkey')); } catch { momentKeyOk = false; }
  if (momentKeyOk) momentKeyHeld = want;
  else log('warn', `"Clip that" hotkey ${momentKey()} is taken by another app`);
}
function markMoment(by) {
  const r = show ? show.markMoment(by) : { ok: false };
  if (r.ok && win && !win.isDestroyed()) {
    win.flashFrame(true);
    setTimeout(() => { if (win && !win.isDestroyed()) win.flashFrame(false); }, 1500);
  }
  return r;
}
const showState = () => ({ ...show.getState(), momentKey: momentKey(), momentKeyOk });
const fmtDur = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
let prevConnected = false, dropTimer = null, dropNotified = false, lastLostAt = -Infinity;
// A real drop: TikTok is being re-tried. Stopping on purpose (idle) or the LIVE ending (offline) is not a drop.
const DROP_STATES = ['reconnecting', 'connecting', 'error'];
// A flaky connection must not bury the host in pop-ups: one "Lost your LIVE" per 5 minutes.
const LOST_POPUP_GAP_MS = 5 * 60000;
let pendingEnd = null;   // { timer, show } while an end-of-LIVE pop-up waits for its last pushes to land
function flushPendingEnd() { if (pendingEnd) { clearTimeout(pendingEnd.timer); const p = pendingEnd; pendingEnd = null; p.show(); } }
// Pop-ups follow the TikTok connection (s.connected), not the atom's colour: a gold "hold" atom is still connected.
function watchConnection(s) {
  const on = !!s.connected;
  if (on && !prevConnected) {
    flushPendingEnd();                                                      // the old LIVE's summary comes first
    if (dropTimer) { clearTimeout(dropTimer); dropTimer = null; }          // a quick blip: stay quiet
    else if (dropNotified === 'shown') notify('Reconnected to your LIVE', `LIVE Link is reading @${s.tiktokUsername}'s taps again.`);
    else if (!dropNotified) notify('Connected to your LIVE', `LIVE Link is reading @${s.tiktokUsername}'s taps${s.dryRun ? ' (test mode: nothing is added)' : ''}.`);
    // ('quiet': its "Lost" pop-up was skipped as too soon after the last one, so the return is quiet too)
    dropNotified = false;
  } else if (prevConnected && !on && !s.paused && DROP_STATES.includes(s.tiktok.status)) {
    clearTimeout(dropTimer);
    dropTimer = setTimeout(() => {
      dropTimer = null;
      const l = lastState || {};
      if (!l.connected && !l.paused && DROP_STATES.includes((l.tiktok || {}).status)) {
        if (Date.now() - lastLostAt >= LOST_POPUP_GAP_MS) {
          lastLostAt = Date.now();
          dropNotified = 'shown';
          notify('Lost your LIVE', 'LIVE Link lost the connection to TikTok and is reconnecting by itself.');
          alertHost('lost', 'Lost your LIVE. Reconnecting by itself...');
        } else dropNotified = 'quiet';
      }
    }, 20000);
  }
  if (s.tiktok.status === 'offline' || s.tiktok.status === 'idle') {
    if (dropTimer) { clearTimeout(dropTimer); dropTimer = null; }
    dropNotified = false;
  }
  prevConnected = on;
}
let quitting = false;
let lastState = null;
// 2.1.0: install a ready update when LIVE Link quits (once; never while Windows/macOS is shutting down or logging off,
// when an installer could be cut off halfway).
let sessionEnding = false, quitInstallTried = false;
let updater = null, forceQuit = false;

// Why an update can't download / install right now (null = it can). Downloads wait for the LIVE to end; installing
// (which restarts LIVE Link) also waits for the recording and the clips.
function updateBusy(kind) {
  const st = show ? show.getState() : {};
  if (st.recording && st.recording.recording) return 'recording';
  if (st.busy) return 'clips';
  // 2.2.0: VTuber is ON (the character covers the host's camera in OBS): no install, no restart, and no download
  // either (170 MB arriving while the host is on stream with the tracker and the avatar running)
  if (vtHost && vtHost.isOn) return 'vtuber';
  if (kind === 'download' && lastState && lastState.connected && lastState.tiktok && lastState.tiktok.status === 'live') return 'live';
  return null;
}

// "Keep LIVE Link open" text for the tray and the quit question.
function clipWork() {
  const st = show ? show.getState() : null;
  if (!st || !st.busy) return null;
  const c = st.clips;
  if (!c) return 'getting ready to make your clips';
  if (c.phase === 'clip') return `making review clips (${c.index} of ${c.total})`;
  if (c.phase === 'send') return 'sending a review clip to its artist';
  if (c.phase === 'full') return `uploading full reviews (${c.index} of ${c.total})`;
  if (c.phase === 'moment') return `making your "Clip that" moments (${c.index} of ${c.total})`;
  if (c.phase === 'fullshow') return 'saving your full show as one file';
  return 'finding the reviews from your LIVE';
}

function iconPath(name) { return path.join(__dirname, '..', 'build', name); }
// The menu bar wants ~18 pt icons (with an @2x twin next to it); the Windows tray uses the 32 px ones.
const trayIcon = (kind) => iconPath(IS_MAC ? `trayMac-${kind}.png` : `tray-${kind}.png`);

// ---------------------------------------------------------------- 2.0.8: TikTok sign-in for the recorder
// A separate, persistent browser session ("partition") on this computer holds the host's TikTok sign-in. The sign-in
// window shows TikTok's own login page in it; the recorder's lookups are made with its cookies (session.fetch). The app
// never reads the password or the cookie values: it only checks that a sign-in cookie EXISTS. Sign out clears it all.
const TT_PARTITION = 'persist:tiktok-signin';
let ttSession = null, signInWin = null, signInPoll = null;
function tiktokSession() {
  if (!ttSession) { ttSession = session.fromPartition(TT_PARTITION); ttSession.setUserAgent(CHROME_UA); }
  return ttSession;
}
async function hasTikTokSession() {
  try {
    const cookies = await tiktokSession().cookies.get({ domain: 'tiktok.com' });
    return cookies.some((c) => SESSION_COOKIES.includes(c.name) && c.value);
  } catch { return false; }
}
const signInNote = (text) => { if (win && !win.isDestroyed()) win.webContents.send('tiktok', { signedIn: !!(show && show.signedInNow), note: text || null }); };
function openTikTokSignIn() {
  if (signInWin && !signInWin.isDestroyed()) { signInWin.show(); signInWin.focus(); return true; }
  signInWin = new BrowserWindow({
    width: 520, height: 820, minWidth: 420, minHeight: 600, title: 'Sign in with the TikTok account you go LIVE on', parent: win || undefined, autoHideMenuBar: true,
    backgroundColor: '#0a0a0a', icon: iconPath(IS_MAC ? 'icon.png' : 'icon.ico'),
    webPreferences: { partition: TT_PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  const w = signInWin;
  if (!IS_MAC) w.removeMenu();
  w.webContents.setUserAgent(CHROME_UA);
  // Only TikTok (and its sign-in helpers) may load in this window; anything else goes to the normal browser.
  const okUrl = (u) => { try { return SIGNIN_HOSTS.test(new URL(u).hostname); } catch { return false; } };
  w.webContents.setWindowOpenHandler(({ url }) => (okUrl(url) ? { action: 'allow', overrideBrowserWindowOptions: { parent: w, autoHideMenuBar: true, webPreferences: { partition: TT_PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true } } } : (shell.openExternal(url), { action: 'deny' })));
  w.webContents.on('will-navigate', (e, url) => { if (!okUrl(url)) { e.preventDefault(); shell.openExternal(url); } });
  w.loadURL(LOGIN_URL);
  log('info', 'TikTok sign-in window opened');
  signInNote('Finish in the TikTok window: sign in with the account you go LIVE on (the QR code with your phone is easiest). It closes by itself when you are done.');
  clearInterval(signInPoll);
  signInPoll = setInterval(async () => {
    if (!signInWin || signInWin.isDestroyed()) { clearInterval(signInPoll); signInPoll = null; return; }
    if (await hasTikTokSession()) {
      clearInterval(signInPoll); signInPoll = null;
      log('info', 'TikTok sign-in: a session cookie is present');
      store.set('tiktokSignedInAt', Date.now());
      try { signInWin.close(); } catch {}
      signInWin = null;
      if (show) { await show.refreshSignIn(); show.retryStream(); }
      signInNote('Signed in. LIVE Link now asks TikTok for your LIVE video as a signed-in viewer.');
      notify('Signed in to TikTok', 'LIVE Link can now ask TikTok for your LIVE video as a signed-in viewer.');
    }
  }, 1500);
  w.on('closed', () => { if (signInWin === w) signInWin = null; clearInterval(signInPoll); signInPoll = null; if (show) show.refreshSignIn().then(() => signInNote(null)); });
  return true;
}
async function signOutTikTok() {
  if (signInWin && !signInWin.isDestroyed()) { try { signInWin.close(); } catch {} }
  try { await tiktokSession().clearStorageData(); } catch (e) { log('warn', `TikTok sign-out: ${e && e.message}`); }
  try { await tiktokSession().clearCache(); } catch {}
  store.set('tiktokSignedInAt', null);
  if (show) await show.refreshSignIn();
  log('info', 'TikTok sign-in: signed out (session cleared)');
  signInNote('Signed out of TikTok.');
  return true;
}

// ---------------------------------------------------------------- 2.0.8: the back-up recording (the stream window)
// A hidden window runs the browser's screen recorder (ui/capture.html). Its screen-share request is answered here with
// the window the host chose (or the best match: TikTok LIVE Studio, OBS...), plus the system's audio on Windows
// (on a Mac the page adds the microphone instead: the system's audio can't be captured this way). The pieces it hands
// over are appended to capture-<run>.<webm|mp4> in the recording folder; recorder.js owns the run.
const CAPTURE_PARTITION = 'capture-recorder';
function captureDriver() {
  let cwin = null, out = null, cur = null;
  const sources = async () => {
    const list = await desktopCapturer.getSources({ types: ['window', 'screen'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false });
    return list.map((s) => ({ id: s.id, name: s.name, kind: /^screen:/.test(s.id) ? 'screen' : 'window', _src: s }));
  };
  const closeWin = () => { if (cwin && !cwin.isDestroyed()) { try { cwin.destroy(); } catch {} } cwin = null; };
  const finishFile = () => new Promise((resolve) => { const o = out; out = null; if (!o) return resolve(); o.end(() => resolve()); });
  const endCurrent = async (info) => {
    const c = cur; if (!c) return;
    cur = null;
    clearTimeout(c.startTimer);
    // Late pieces can still arrive right after "ended" (they are handed over asynchronously): give them a moment.
    await new Promise((r) => setTimeout(r, 800));
    await finishFile();
    closeWin();
    try { c.onEnd(info || {}); } catch (e) { log('warn', `capture: onEnd failed (${e && e.message})`); }
  };
  ipcMain.on('capture:chunk', (_e, buf, meta) => {
    const b = Buffer.from(buf);
    // The last piece can land just after "ended" (it is handed over asynchronously): the file stays open for it.
    if (out) { try { out.write(b); } catch (e) { log('warn', `capture: write failed (${e && e.message})`); } }
    else if (cur) { cur.pending.push(b); return; }        // before the file exists (its name needs the recorder's format)
    else return;
    if (cur) { try { cur.onProgress({ mediaMs: meta && meta.mediaMs, bytes: meta && meta.bytes }); } catch {} }
  });
  ipcMain.on('capture:started', (_e, info) => { if (cur && cur.resolveStart) { const r = cur.resolveStart; cur.resolveStart = null; r(info || {}); } });
  ipcMain.on('capture:ended', (_e, info) => { if (!cur) return; if (cur.resolveStart) { const rj = cur.rejectStart; cur.resolveStart = null; cur.rejectStart = null; endCurrent(info); rj(new Error((info && info.error) || 'the screen recorder stopped before it started')); return; } endCurrent(info); });
  ipcMain.on('capture:log', (_e, text) => log('info', `capture: ${String(text || '').slice(0, 300)}`));
  return {
    sources: async () => (await sources()).map(({ id, name, kind }) => ({ id, name, kind })),
    pick: async (preferred) => { const s = pickCaptureSource(await sources(), preferred); return s ? { id: s.id, name: s.name, kind: s.kind, _src: s._src } : null; },
    start: async ({ dir, base, source, onProgress, onEnd }) => {
      if (cur) throw new Error('a capture is already running');
      if (!source || !source._src) throw new Error('no window to record');
      const ses = session.fromPartition(CAPTURE_PARTITION);
      ses.setDisplayMediaRequestHandler((_req, cb) => { cb({ video: source._src, ...(IS_MAC ? {} : { audio: 'loopback' }) }); }, { useSystemPicker: false });
      cwin = new BrowserWindow({ show: false, width: 320, height: 200, webPreferences: { partition: CAPTURE_PARTITION, preload: path.join(__dirname, 'capture-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false } });
      cwin.on('closed', () => { if (cur) endCurrent({ error: 'the recorder window closed' }); });
      const c = { onProgress, onEnd, resolveStart: null, rejectStart: null, startTimer: null, file: null, pending: [] };
      cur = c;
      const started = new Promise((resolve, reject) => { c.resolveStart = resolve; c.rejectStart = reject; c.startTimer = setTimeout(() => { if (c.resolveStart) { c.resolveStart = null; c.rejectStart = null; endCurrent({ error: 'timed out' }); reject(new Error('the screen recorder did not start within 25 s')); } }, 25000); });
      await cwin.loadFile(path.join(__dirname, 'ui', 'capture.html'));
      if (cur !== c) throw new Error('capture cancelled');
      cwin.webContents.send('capture:start', { timesliceMs: CHUNK_MS, audio: IS_MAC ? 'microphone' : 'system' });
      const info = await started;
      clearTimeout(c.startTimer);
      const file = path.join(dir, `${base}.${extFor(info.mime)}`);
      c.file = file;
      out = fs.createWriteStream(file, { flags: 'a' });
      out.on('error', (e) => log('warn', `capture: file error (${e && e.message})`));
      for (const b of c.pending.splice(0)) out.write(b);
      log('info', `capture: ${path.basename(file)} (${info.mime || 'browser format'}${info.width ? `, ${info.width}x${info.height}` : ''}, audio: ${info.audio || 'unknown'})`);
      return { file, mime: info.mime || null, width: info.width || null, height: info.height || null, audio: info.audio || null };
    },
    stop: async () => {
      if (!cur) return;
      if (cwin && !cwin.isDestroyed()) { try { cwin.webContents.send('capture:stop'); } catch {} }
      // endCurrent runs when the page says it ended (recorder.js waits a few seconds, then closes the run itself).
    },
  };
}

// ---------------------------------------------------------------- 2.2.0: VTuber (Ryo, Melanie, the Mask)
// The VTuber runs in its own process (core/vtuber-host.js) and serves its page on 127.0.0.1. That page opens in one
// LIVE Link window with its own browser session: no preload, no Node, locked to that one local address. The session
// says yes to exactly two things for that address: the microphone (the mouth follows the host's voice) and the ONE
// window the VTuber named (OBS's small window of the host's camera, by its exact window number: there is no share list
// and no other window or screen can be picked). Everything else is refused; a camera is never opened. The rules
// themselves are in core/vtuber-session.js.
const VT_PARTITION = 'persist:vtuber';
function vtuberDir(probe = false) {
  if (app.isPackaged) return path.join(process.resourcesPath, 'vtuber');
  const pinned = path.join(__dirname, '..', 'vendor', 'vtuber');
  if (TEST_RUN || process.env.LIVE_LINK_LOCAL_VTUBER !== '1') return pinned;
  // Explicit private developer opt-in. A supplied path, redirected sibling
  // or partial checkout cannot become the forked entry point.
  try {
    const root = fs.realpathSync(path.resolve(__dirname, '..'));
    const sibling = path.resolve(root, '..', 'vtuber');
    if (path.relative(sibling, fs.realpathSync(sibling)) !== '') throw new Error('Redirected checkout');
    for (const name of ['runtime-files.json','livelink-host.js','one-click.js','server.js',
      'vendor/ws/index.js','avatar.html','vtuber.html','js/mask-wire.js','js/mask-page.js',
      'js/mochi/live.js','js/v9/rollcall-board.js','js/v9/show-tab.js',
      'cast-pack.js','cast-session.js', 'js/host28/cast.js',
      ...(PRIVATE_29 ? ['.git','private-song.js','js/host28/live-desk.js','js/host28/live-desk.css','js/host28/faceit.js','js/host28/dances.js'] : [])]) {
      const file = path.join(sibling,name);
      if (path.relative(file,fs.realpathSync(file))!=='' || !fs.statSync(file).isFile())
        throw new Error('Incomplete checkout');
    }
    const wire = fs.readFileSync(path.join(sibling,'js','mask-wire.js'),'utf8');
    if (!/\bcleanAudience\b/.test(wire) || !/\bgreetBatched\b/.test(wire))
      throw new Error('Incompatible checkout');
    if (PRIVATE_29 && fs.existsSync(path.join(sibling,'VTUBER_PIN.json'))) throw new Error('Pinned copy');
    if (PRIVATE_29 && (!fs.readFileSync(path.join(sibling,'livelink-host.js'),'utf8').includes('privatePreview') ||
        !fs.readFileSync(path.join(sibling,'one-click.js'),'utf8').includes('function privateAccess(')))
      throw new Error('Read-only preview unavailable');
    if (!probe) log('info','Private development uses the adjacent VTuber source.');
    return sibling;
  } catch {
    if (PRIVATE_29) throw new Error('Private VTuber checkout unavailable');
    log('warn','Local VTuber source unavailable or incomplete. Using the pinned VTuber copy.');
    return pinned;
  }
}
function vtuberSession() {
  if (!vtSession) {
    const ses = PRIVATE_29 ? session.fromPartition('private-board-' + randomBytes(16).toString('hex'), {cache:false}) : session.fromPartition(VT_PARTITION);
    vtSession = setupVtuberSession(ses, { desktopCapturer,
      port: () => PRIVATE_29 ? (vtSession === ses && previewKeys && vtHost?.running && vtHost.port === PREVIEW_PORT ? PREVIEW_PORT : 0) : (vtHost ? vtHost.port : 0),
      cameraWindow: () => (!PRIVATE_29 && vtHost ? vtHost.cameraWindow : null), log, ownOnly: true });
    if (PRIVATE_29) {
      denyPrivateCapture(ses);
      if (!PREVIEW_31) {   // preview: the microphone and a camera can never be granted
        const sound = {};  // one session keeps one permission answer of each kind: the camera's passes sound on to the microphone's
        privateVoice?.install(ses, { setPermissionCheckHandler: f => { sound.check = f; }, setPermissionRequestHandler: f => { sound.ask = f; } }, '(self)');
        privateCamera?.install(ses, 'board', sound);   // a camera, only after Use a camera in Setup
      }
    }
  }
  return vtSession;
}
function denyPrivateCapture(ses) {
  // No capture by default. Only the setup window may later request a
  // single audio-only input through the explicit local lip-sync control.
  ses.setPermissionRequestHandler((_wc, _kind, answer) => answer(false));
  ses.setPermissionCheckHandler(() => false);
  // setupVtuberSession already refuses every screen-share request because
  // this profile never supplies a capture window.
  ses.on('will-download', e => e.preventDefault());
}
function boardUrl(port) {
  return 'http://127.0.0.1:' + port + '/vtuber.html' + (PRIVATE_29 ? '?private29=' + previewKeys.board : '');
}
function privateLayout() {
  const a = (win && !win.isDestroyed() ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay()).workArea;
  const width = Math.floor(Math.min(400, (a.height - 72) * 9/16, Math.max(192, a.width - 1040)));
  const height = Math.round(width * 16/9);
  return {
    board: { ...a, width: a.width - width - 32 },
    camera: { width, height, x: a.x + a.width - width - 16, y: a.y + Math.max(0, Math.floor((a.height - height - 42)/2)) },
  };
}
// Window state is independent of OBS capture and of the desk preview.
// Publish only an enum, to the paired top-level board, on transitions.
const hungPictures=new WeakSet();
function pictureCondition(picture) {
  try{
    if(!picture || picture.isDestroyed() || picture.webContents.isDestroyed() || picture.webContents.isCrashed())return 'closed';
    if(hungPictures.has(picture))return 'hung';
    if(picture.isMinimized())return 'minimized';
    if(picture.webContents.isLoadingMainFrame())return 'loading';
    return picture.isVisible()?'visible':'hidden';
  }catch{return 'unknown';}
}
function notifyPicture() {
  vtHost?.guard?.picture(portrait,!!previewKeys&&!quitting&&!!vtWin&&!vtWin.isDestroyed());
  try{
    if(!SHOW_31||PREVIEW_31||quitting||!previewKeys||!privateAllowed()||!vtWin||vtWin.isDestroyed())return;
    const page=vtWin.webContents;
    if(page.isDestroyed()||page.session!==vtSession||page.getURL().split('#')[0]!==boardUrl(PREVIEW_PORT))return;
    page.send('private-picture-condition',vtHost.guard?.holding()?'aside':pictureCondition(portrait));
    if(vtHost.guard)page.send('private-picture-rescue',vtHost.guard.view());
  }catch{}
}
function closePortrait() {
  const w = portrait;
  portrait = null;
  if (w && !w.isDestroyed()) w.destroy();
  notifyPicture();
}
// THE CAMERA UNDER THE SHOW (playtest item 93). core/picture-guard.js decides when the picture has stopped; this carries it
// out. Stepping aside is minimize(), never the other way of putting a window away: OBS keeps the last picture of a window that
// is only invisible, but draws nothing for a minimised one, so the host's own camera below it shows.
function watchPicture() {
  const { createPictureGuard, fromPicture, RULES } = require('./core/picture-guard.js');
  const picture = () => portrait && !portrait.isDestroyed() ? portrait : null;
  const desk = () => vtWin && !vtWin.isDestroyed() ? vtWin : null;
  const guard = vtHost.guard = createPictureGuard({ now: () => performance.now(), switches: () => store.get('pictureRescue'), act: {
    park: () => picture()?.minimize(),
    show() {
      const w = picture(), keys = desk()?.isFocused(); if (!w) return;
      if (w.isMinimized()) w.restore();
      w.showInactive();
      if (keys) vtWin.focus();                       // Windows gives a restored window the keyboard: the desk keeps it
    },
    aside: () => { const w = picture(); return !w || w.isMinimized() || !w.isVisible(); },
    close: closePortrait,
    open: () => { if (desk()) showPortrait(vtWin); },
    page: (on, cam) => picture()?.webContents.send('private-picture-backup', on, cam),
    // the plain address: the show the engine kept is taken over again, and no setup step runs
    desk() {
      const w = desk(); if (!w) return;
      w.loadURL(boardUrl(PREVIEW_PORT)).catch(() => { if (vtWin === w && !guard.deskGone()) destroyVtWin(w); });
    },
    engine: m => vtHost.event({ type: 'rescue', ...m }),
    changed: () => { notifyPicture(); sendVtuber(); },
    notify: (title, body) => notify(title, body, showVtuberWindow),
    log,
  } });
  const onDesk = e => {
    try {
      const page = desk()?.webContents, frame = e.senderFrame;
      return !!page && !!previewKeys && privateAllowed() && page.session === vtSession && e.sender === page &&
        !!frame && frame === page.mainFrame && frame.url.split('#')[0] === boardUrl(PREVIEW_PORT);
    } catch { return false; }
  };
  ipcMain.on('private-picture-beat', (e, beat) => {
    if (previewKeys && fromPicture(e, portrait, 'http://127.0.0.1:' + PREVIEW_PORT + '/avatar.html?oneclick=1&run=' + previewKeys.run)) { guard.beat(beat); actions.pictures(beat); }
  });
  ipcMain.on('private-picture-key', (e, key) => { if (onDesk(e)) guard.press(key); });
  ipcMain.handle('vtuber:picture', (e, key) => !!win && !win.isDestroyed() && e.sender === win.webContents && guard.press(key));
  vtHost.on('state', () => guard.engine(vtHost.running ? vtHost.vt : null));
  vtHost.on('exit', () => guard.engineGone());
  powerMonitor.on('resume', () => guard.woke());
  let stuck = false;                                 // the desk offers its Restart key as soon as the guard has given up waiting
  setInterval(() => { guard.tick(); const s = guard.stuck(); if (s === stuck) return; stuck = s; if (portrait) hungPictures[s ? 'add' : 'delete'](portrait); notifyPicture(); }, RULES.EVERY);
}
// Only the two top frames of this private fitting may share a preview.
// The port starts empty. No capture grants, IPC handlers or shared session.
const privateLensPages = new WeakSet();
function awaitPrivateLens(page) {
  page.on('did-start-navigation', (_event, _url, inPlace, top) => {
    if (top && !inPlace) privateLensPages.delete(page);
  });
  page.on('did-finish-load', () => {
    privateLensPages.add(page);
    pairPrivateLens();
  });
}
function pairPrivateLens() {
  if (!PRIVATE_29 || !privateAllowed() || !previewKeys || !vtHost?.running ||
      vtHost.port !== PREVIEW_PORT || quitting || !vtWin || vtWin.isDestroyed() ||
      !portrait || portrait.isDestroyed()) return;
  const a=vtWin.webContents, b=portrait.webContents;
  if (!privateLensPages.has(a) || !privateLensPages.has(b) ||
      a.getURL().split('#')[0] !== boardUrl(PREVIEW_PORT) ||
      b.getURL() !== 'http://127.0.0.1:' + PREVIEW_PORT + '/avatar.html?oneclick=1&run=' + previewKeys.run) return;
  const { MessageChannelMain } = require('electron');
  for (const channel of ['private-lens-port','private-monitor-port']) {
    let pair;
    try {
      pair=new MessageChannelMain();
      b.postMessage(channel,'picture',[pair.port2]);
      a.postMessage(channel,'board',[pair.port1]);
    } catch {
      try { pair?.port1.close(); } catch {}
      try { pair?.port2.close(); } catch {}
    }
  }
}
function showPortrait(board) {
  if (!PRIVATE_29 || !privateAllowed() || !previewKeys || board !== vtWin || board.isDestroyed() ||
      !vtHost?.running || vtHost.port !== PREVIEW_PORT || quitting) return;
  if (portrait && !portrait.isDestroyed()) {
    if (portrait.isMinimized()) portrait.restore();
    if (!PREVIEW_SHOT) portrait.showInactive();
    return;
  }
  // The picture cannot control the board. Its preload only receives the
  // private picture port. No cookie sharing, audio or capture grants.
  const keys = previewKeys;
  if (!portraitSession) {
    const ses = session.fromPartition('private-picture-' + randomBytes(16).toString('hex'), { cache: false });
    setupVtuberSession(ses, { desktopCapturer, ownOnly:true, cameraWindow:()=>null,
      port:()=>keys === previewKeys && vtHost?.running && vtHost.port === PREVIEW_PORT ? PREVIEW_PORT : 0 });
    denyPrivateCapture(ses);
    if (!PREVIEW_31) privateCamera?.install(ses, 'picture');
    portraitSession = ses;
  }
  const picture = new BrowserWindow({
    ...privateLayout().camera, useContentSize:true, show:false, autoHideMenuBar:true,
    backgroundColor:'#0a0a0a', title:PICTURE_TITLE, icon:iconPath(IS_MAC ? 'icon.png' : 'icon.ico'),
    webPreferences:{...(PREVIEW_SHOT ? {offscreen:true} : {}),session:portraitSession, contextIsolation:true, sandbox:true, nodeIntegration:false,
      preload:path.join(__dirname,'private-lens-port.js'),
      backgroundThrottling:false, spellcheck:false, devTools:false},
  });
  portrait = picture;
  if (!PREVIEW_31) stayAwake(picture, powerSaveBlocker);
  const report=()=>{if(portrait===picture)notifyPicture();};
  picture.on('unresponsive',()=>{hungPictures.add(picture);report();});
  picture.on('responsive',()=>{hungPictures.delete(picture);report();});
  for(const change of ['minimize','restore','show','hide'])picture.on(change,report);
  picture.webContents.on('did-finish-load',report);
  notifyPicture();
  awaitPrivateLens(picture.webContents);
  if (!IS_MAC) picture.removeMenu();
  // A Mac names a window by a number that is new each start: OBS is told this one (vendor/vtuber/obs-mac.js).
  if (IS_MAC) try { require(path.join(vtHost.dir, 'obs-mac.js')).saveWindow(vtHost.dataDir, picture.getMediaSourceId()); } catch { log('warn', 'The picture window could not be named for OBS.'); }
  // It may hold a camera, a sign video, the site's film and the opening song. It is never heard itself: it names a sound
  // and the main window plays it (core/private-picture-audio.js).
  picture.webContents.setAudioMuted(true);
  const heard=picture.webContents,quiet=()=>privatePictureAudio?.pictureGone(heard);
  for(const event of ['unresponsive','closed'])picture.on(event,quiet);
  heard.on('did-start-navigation',(e,_url,same,main)=>{if((e.isMainFrame??main)&&!(e.isSameDocument??same))quiet();});
  previewMark(picture); pwatch(picture, 'picture');
  picture.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  for (const event of ['will-navigate','will-redirect']) picture.webContents.on(event, e=>e.preventDefault());
  picture.on('page-title-updated', e=>e.preventDefault());
  picture.once('closed', () => { if (portrait === picture) { portrait = null; notifyPicture(); sendVtuber(); } });
  picture.once('ready-to-show', () => {
    if (keys === previewKeys && portrait === picture && board === vtWin && privateAllowed()) {
      if (!PREVIEW_SHOT && !vtHost.guard?.holding()) picture.showInactive();   // a repaired picture waits for the host's press
      sendVtuber();
    }
  });
  const failed = () => {
    if (portrait !== picture) return;
    log('warn','Private picture unavailable. Reopen the picture from LIVE Link.');
    closePortrait(); sendVtuber();
  };
  picture.webContents.once('render-process-gone', failed);
  picture.loadURL('http://127.0.0.1:' + PREVIEW_PORT + '/avatar.html?oneclick=1&run=' + keys.run).catch(failed);
}
const vtuberOn = () => !(ctl && vtuberEnabled(ctl.cfg) === false);
// V8: the card's "Puppet show keys" part: only when the VTuber in this install understands the keys (contract v2)
const puppetNow = () => (puppetKeys && vtHost && vtHost.wire >= 2 ? puppetKeys.getState() : null);
function vtuberCardNow() {
  const v=vtHost?.running ? vtHost.vt : null;
  const stage=['connect','ready','fitting','fitted','back','launched'].includes(v?.setup) ? v.setup : null;
  return { ...vtuberCard(vtHost ? vtHost.getState() : null, { enabled:vtuberOn(), platform:process.platform }),
    open:!!(vtWin && !vtWin.isDestroyed()), puppet:puppetNow(), stage,
    ...(PRIVATE_29 ? { private29:true, picture:!!portrait && !portrait.isDestroyed(), privateReady:privateAllowed(), rescue:vtHost?.guard?.view() || null } : {}),
    obs:['ok','closed','off','password'].includes(v?.obs) ? v.obs : null,
    camera:!!v?.camera, cameraAsk:!!v?.cameraAsk, phoneCamera:v?.cameraKind==='rv_phone',
    restoredFit:!!v?.restoredFit,active:!!v?.on,
    delivery:v?.delivery&&{...(PRIVATE_29 ? { privatePreview:v.delivery.privatePreview===true, phoneOnly:!!v.delivery.phoneOnly } : {}),idle:!!v.delivery.idle,active:!!v.delivery.active,sceneReady:!!v.delivery.sceneReady,waiting:!!v.delivery.waitingForIdle,signature:v.delivery.signature||'',pictureReady:!!v.delivery.pictureReady,virtual:v.delivery.virtual},
    page:!!v?.page, tracking:!!v?.tracking, fitted:!!v?.fitted };
}
// The keys are held only while a VTuber that understands them is listening (2.3.1: with or without a TikTok LIVE) AND
// the chosen character is the Mask (the puppet moves are the Mask's: with Ryo or Melanie the keys would do nothing and
// still be taken from every other program). core/puppet-keys.js puppetWanted has the rule.
// 2.3.1: "Eat it" (Ctrl+Alt+8) is held with the Mask chosen even when its Puppet show switch is off (eatWanted).
// All eleven (V9: the galaxy, show sign and live overlay keys follow EAT IT's rule) are held only while a show is plausible (a song on air, up to 30 minutes after one, or a TikTok LIVE
// connected: core/show-feed.js `plausible`), so the Ctrl+Alt digits are not taken from other programs all day.
function syncPuppetKeys() {
  if (!puppetKeys) return;
  const k = { canControl: !!(vtuber && vtuber.canControl), enabled: vtuberOn(), inApp: !!(vtHost && vtHost.running), vt: vtHost ? vtHost.vt : null, show: !!(showFeed && showFeed.plausible) };
  puppetKeys.setWanted(puppetWanted(k));
  puppetKeys.setEatWanted(eatWanted(k));
  sendVtuber();
}
// PHONE LINK: the host's phone as camera + tracker (core/phone-link.js). One card; its state goes to the window as it changes.
let phone = null;
let phoneOwnerNote = '';
function sendPhone() {
  if (!win || win.isDestroyed() || !phone) return;
  try { win.webContents.send('phone', phone.card()); } catch {}
}
// No pairing material, serial, camera URL, raw phone errors or Electron objects
// leave this boundary. Rates measure packets reaching LIVE Link, not the picture.
function privatePhoneStatus(s, message = '') {
  const on = s?.on === true, connected = on && s.live === true;
  const rate = n => connected && Number.isFinite(n) ? Math.max(0, Math.min(240, Math.round(n))) : 0;
  const faceHz = rate(s?.rates?.face), handsHz = rate(s?.rates?.hands), videoHz = rate(s?.rates?.video);
  const label = connected && typeof s.phone?.device === 'string' ? s.phone.device.trim() : '';
  const model = /^[a-z0-9][a-z0-9 ._()+-]{0,39}$/i.test(label) ? label : '';
  const version = connected && typeof s.phone?.version === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s.phone.version)
    ? s.phone.version : '';
  const fresh = connected && !s.statusStale;
  const videoStandby = fresh && s.status?.videoLease === true && s.status?.videoStandby === true;
  const issue = {
    missing:'Android USB tools are unavailable.',
    'no-device':'Connect the Android phone by USB.',
    unauthorized:'Allow USB debugging on the phone.',
    many:'Connect only the phone you want to use.',
    offline:'Unlock your Android phone.'
  };
  const note = message || (!on ? phoneOwnerNote || 'Android tracking is off.' :
    s.problem === 'proto' ? 'Check that RV Tracker and LIVE Link are compatible.' :
    s.problem === 'auth' ? 'Check the pairing in RV Tracker.' :
    !connected ? issue[s.adb] || (s.adb === 'ok' ? 'Open RV Tracker on your phone.' : 'Looking for your Android phone…') :
    s.statusStale ? 'Phone status is delayed. Check RV Tracker.' :
    !faceHz ? 'Connected. Waiting for face tracking.' : typeof s.slow?.text === 'string' ? s.slow.text : 'Android face tracking is connected.');
  return { on, connected, faceHz, videoHz, handsHz, note, model, version, videoStandby,
    ownerPaused: !!s && !on && !message && !!phoneOwnerNote };
}
// Host-only repair. Reuse the original window so the OBS capture stays attached.
function restoreAudiencePicture(event,action) {
  try {
    if (!SHOW_31 || !PRIVATE_29 || quitting || !previewKeys || !privateAllowed() ||
        !vtHost?.running || vtHost.port !== PREVIEW_PORT || !vtWin || vtWin.isDestroyed()) return;
    const page=vtWin.webContents, frame=event.senderFrame;
    if (!page || page.isDestroyed() || page.session!==vtSession || event.sender!==page ||
        !frame || frame!==page.mainFrame || frame.url.split('#')[0]!==boardUrl(PREVIEW_PORT) ||
        page.getURL().split('#')[0]!==boardUrl(PREVIEW_PORT)) return;
    if(vtHost.guard?.holding()){vtHost.guard.press('back');return;}   // his camera is on screen: this key means the same press
    if(action==='restart'){
      // A delayed press must never kill a recovered or replaced picture.
      if(pictureCondition(portrait)!=='hung')return;
      closePortrait();
    }else if(action!==undefined && action!=='restore')return;
    const original=portrait;
    showPortrait(vtWin);
    if (original && portrait===original && !original.isDestroyed()) {
      // The window can be healthy even when its old preview port is dead.
      // Just re-pair verified endpoints, keeping the window and OBS handle.
      original.webContents.invalidate();
      pairPrivateLens();
    }
    log('info','Audience picture restore requested from the desk.');
  } catch { log('warn','Audience picture restore unavailable.'); }
}
function privateBoardPhone(event, operation) {
  try {
    const page = vtWin && !vtWin.isDestroyed() && vtWin.webContents;
    const frame = event.senderFrame;
    if (PRIVATE_29 && !quitting && previewKeys && phone && phoneHeal && phone.useAdb &&
        page && !page.isDestroyed() && event.sender === page && page.session === vtSession &&
        frame && frame === page.mainFrame && frame.url.split('#')[0] === boardUrl(PREVIEW_PORT) &&
        page.getURL().split('#')[0] === boardUrl(PREVIEW_PORT) && vtHost?.running &&
        vtHost.port === PREVIEW_PORT && privateAllowed() &&
        ['status','connect','disconnect','enable-points'].includes(operation)) {
      if (operation === 'enable-points') {
        if(!SHOW_31||PREVIEW_31)return false;
        const active=phone,board=vtHost,keys=previewKeys;
        return active.enableFacePoints(()=>!quitting&&active===phone&&active.useAdb&&active.on_&&
          previewKeys===keys&&vtHost===board&&board.running&&board.port===PREVIEW_PORT&&
          vtWin&&!vtWin.isDestroyed()&&vtWin.webContents===page&&!page.isDestroyed()&&
          page.session===vtSession&&frame===page.mainFrame&&frame.url.split('#')[0]===boardUrl(PREVIEW_PORT)&&
          page.getURL().split('#')[0]===boardUrl(PREVIEW_PORT)&&privateAllowed());
      }
      if (PREVIEW_31) return privatePhoneStatus(phone.card(), 'Preview: the phone is never contacted.');
      if (operation === 'connect' && !phone.on_) {
        phoneOwnerNote = '';
        phone.start(); phoneHeal.start(); phoneAdbUsed = true;
      } else if (operation === 'disconnect' && phone.on_) {
        phoneHeal.stop(); phone.stop();
      }
      return privatePhoneStatus(phone.getState());
    }
  } catch { /* a closing window or lost pairing cannot expose the worker */ }
  return privatePhoneStatus(null,'Open the paired private controls to use Android tracking.');
}

function privateReviewContext() {
  if (PREVIEW_31) return null;   // no review browser, voices or site reads in the preview
  if (!PRIVATE_29 || !previewKeys || !vtHost?.running || vtHost.port !== PREVIEW_PORT) return null;
  const owner = privateIdentity();
  if (!owner) return null;
  return {owner, window:vtWin, session:vtSession, url:boardUrl(PREVIEW_PORT),
    hostId:ctl.cfg.host_id, hostName:ctl.cfg.host_display_name, hostHandle:ctl.cfg.tiktok_username,
    draftScope:lookScopeFor(lastState)&&lookSalt?
      createHmac('sha256', lookSalt).update('rv-review-v1:'+ctl.cfg.host_id.toLowerCase()).digest('hex'):null,
    siteOffset:ctl.clockOffset, picture:{
      window:portrait, session:portraitSession,
      url:'http://127.0.0.1:' + PREVIEW_PORT + '/avatar.html?oneclick=1&run=' + previewKeys.run,
    }};
}
let vtCardKey = '';
function sendVtuber() {
  if (!win || win.isDestroyed()) return;
  const card = vtuberCardNow(), key = JSON.stringify(card);
  if (key === vtCardKey) return;
  vtCardKey = key;
  try { win.webContents.send('vtuber', card); } catch {}
}
// A test run keeps its windows small and out of the way (bottom right), and never takes the keyboard from the owner.
function testBounds(w, h, slot) {
  const a = screen.getPrimaryDisplay().workArea;
  return { width: w, height: h, x: a.x + a.width - (w + 10) * (slot + 1), y: a.y + a.height - h - 10 };
}
// V9: each VTuber window's fit (core/vtuber-window.js fitVtuberWindow). It saves his size on 'close', and through
// destroyVtWin right before the window is destroyed: destroy() skips 'close' (LIVE Link quitting with the window
// open, the VTuber process ending, its page crashing or not loading). Never destroy the VTuber window any other way.
const vtFits = new WeakMap();
function destroyVtWin(vw) {
  if (!vw || vw.isDestroyed()) return;
  const fit = vtFits.get(vw);
  if (fit) fit.destroy(); else { try { vw.destroy(); } catch {} }   // (no fit: it never got that far)
}
function showVtuberWindow() {
  if (!vtWin || vtWin.isDestroyed()) return;
  if (PREVIEW_SHOT) return;
  if (TEST_RUN) { vtWin.showInactive(); return; }
  if (vtWin.isMinimized()) vtWin.restore();
  vtWin.show(); vtWin.focus();
}
// The tracking iframe and the host board must share their own process-local
// proof. A failure saving optional appearance preferences must never prevent it.
// Never put either proof in a URL, a renderer message or an error report.
async function prepareBoardSession(cookies, origin, port, lookProof) {
  if (!/^[0-9a-f]{64}$/.test(lookProof || '')) return false;
  const proof = createHmac('sha256', lookProof).update('cast-board-v1').digest('hex');
  const root = { url:origin + '/', path:'/', name:'vtboard_' + port,
    value:proof, httpOnly:true, sameSite:'strict' };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await cookies.set(root);
      const installed = await cookies.get({ url:root.url, name:root.name });
      if (!installed.some(c=>c.path === '/' && c.httpOnly && c.value === proof)) continue;
    } catch { continue; }
    try {
      await cookies.set({ url:origin + '/api/vt/', path:'/api/vt/',
        name:'vtlook_' + port, value:lookProof, httpOnly:true, sameSite:'strict' });
    } catch { /* This host can still use temporary appearance settings. */ }
    return true;
  }
  return false;
}
function openVtuber(intent) {
  // The private copy always starts through the paired show check. Opening
  // the guide alone cannot reapply an OBS layout from a previous session.
  if (PRIVATE_29) {
    if (!privateAllowed() || intent === 'returning' || intent === 'restore') return Promise.resolve(vtuberCardNow());
    if (!intent && !vtHost?.running) intent = 'setup';
  }
  const returning=intent==='returning';
  if(returning && (TEST_RUN||vtWin||vtOpening||vtHost?.running))return Promise.resolve(vtuberCardNow());
  const setup=intent==='setup'||intent==='fit'||returning;
  if(intent==='restore'&&(!vtHost?.vt?.restoredFit||!vtHost.vt.delivery?.idle||!vtHost.vt.delivery.sceneReady))return Promise.resolve(vtuberCardNow());
  const sourceReady=PRIVATE_29 ? vtHost?.vt?.delivery?.privatePreview===true&&vtHost.vt.delivery.sceneReady : vtHost?.vt?.obs==='ok'&&vtHost.vt.camera;
  if((intent==='launch'||intent==='restore') && (!vtHost?.vt?.fitted || !vtHost.vt.tracking || !sourceReady))return Promise.resolve(vtuberCardNow());
  if (vtWin && !vtWin.isDestroyed()) {
    // Fragment only. Keep the tracker, OBS session and camera alive across the handoff.
    if(setup||intent==='launch'||intent==='restore'){
      const base=boardUrl(vtHost?.port);
      const url=vtWin.webContents.getURL();
      if(url.split('#')[0]===base && url!==base+'#'+intent)
        vtWin.loadURL(base+'#'+intent).catch(()=>log('warn','VTuber setup could not be shown.'));
    }
    if (PRIVATE_29 && !vtHost.guard?.holding()) showPortrait(vtWin);
    showVtuberWindow();
    return Promise.resolve(vtuberCardNow());
  }
  if(intent==='launch'||intent==='restore')return Promise.resolve(vtuberCardNow());
  if (vtOpening) return vtOpening;
  if (!vtHost || !vtuberOn()) return Promise.resolve(vtuberCardNow());
  vtOpening = (async () => {
    const r = await vtHost.start({ returning, privateCheck: setup });
    if (!r.ok || quitting) return vtuberCardNow();
    if (PRIVATE_29 && (!privateAllowed() || r.port !== PREVIEW_PORT || !previewKeys)) {
      await vtHost.stop();
      return vtuberCardNow();
    }
    const origin = `http://127.0.0.1:${r.port}`;
    // V9: the control deck's PAGE size, 1366 x 768 (never below 1000 x 640), or the page size he chose last time;
    // page + frame always inside the primary display's work area as it is NOW (core/vtuber-window.js). The deck
    // measures its page, so the window is made at the page size (useContentSize) and fitted once its frame is known.
    const split = PRIVATE_29 ? privateLayout() : null;
    const vtOpts = { workArea: split?.board || screen.getPrimaryDisplay().workArea, saved: store ? store.get('vtuberSize') : null, store, testRun: TEST_RUN };
    const vt = vtuberWindowSize(vtOpts);
    const w = new BrowserWindow({
      ...(TEST_RUN ? { ...testBounds(360, 560, 0), minWidth: 340, minHeight: 480 } : { useContentSize: true, width: vt.width, height: vt.height, minWidth: vt.minWidth, minHeight: vt.minHeight }), title: PRIVATE_29 ? 'LIVE Link VTuber · Show 3.1 desk' : 'LIVE Link VTuber', autoHideMenuBar: true, show: false,
      backgroundColor: '#0a0a0a', icon: iconPath(IS_MAC ? 'icon.png' : 'icon.ico'),
      webPreferences: { ...(PREVIEW_SHOT ? {offscreen:true} : {}), session: vtuberSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', spellcheck: false, ...(PRIVATE_29 ? { devTools:false,preload:path.join(__dirname,'private-lens-port.js') } : {}) },
    });
    vtWin = w;
    w.webContents.on('did-finish-load',notifyPicture);
    w.webContents.on('did-finish-load',()=>{if(vtWin===w)vtHost.guard?.deskBack();});
    previewMark(w); pwatch(w, 'board');
    if (PRIVATE_29) {
      w.webContents.setAudioMuted(true);
      awaitPrivateLens(w.webContents);
      w.webContents.on('did-start-navigation', (e, _url, same, main) => {
        if ((e.isMainFrame ?? main) && !(e.isSameDocument ?? same)) {
          w.webContents.setAudioMuted(true);   // practice may have un-muted it
          privateReview?.reset(w);
          privateStageAudio?.reset(w);
          privateMochiAudio?.reset(w);
          privatePopAudio?.reset(w);
          privatePictureAudio?.reset(w);
          privateVoice?.reset(w);
          privateCamera?.reset(w);
        }
      });
      w.webContents.once('destroyed', () => { privateReview?.reset(w); privateStageAudio?.reset(w); privateMochiAudio?.reset(w); privatePopAudio?.reset(w); privatePictureAudio?.reset(w); privateVoice?.reset(w); privateCamera?.reset(w); });
    }
    vtFits.set(w, fitVtuberWindow(w, vtOpts));
    if (!IS_MAC) w.removeMenu();
    // its own title, whatever the page calls itself (the desktop-shortcut VTuber's window is called "VTuber")
    w.on('page-title-updated', (e) => e.preventDefault());
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e, url) => {
      if (PRIVATE_29 ? (!previewKeys || String(url).split('#')[0] !== boardUrl(r.port)) : !String(url).startsWith(origin + '/')) e.preventDefault();
    });
    if (PRIVATE_29) w.webContents.on('will-redirect', e => e.preventDefault());
    w.webContents.on('render-process-gone', (_e, d) => { log('warn', `VTuber: its window stopped (${d && d.reason})`); if (vtWin !== w || !vtHost.guard?.deskGone()) destroyVtWin(w); });
    w.once('ready-to-show', () => {
      if (vtWin !== w) return;
      if (PRIVATE_29) {
        w.setPosition(split.board.x, split.board.y);
        if (!vtHost.guard?.holding()) showPortrait(w);
      }
      showVtuberWindow();
    });
    w.on('close', e => closing?.deskClose(e, w));      // the X of the desk ends LIVE Link, with a question while a show is on
    w.on('closed', () => {
      closing?.deskGone();
      privateReview?.reset(w);
      privateStageAudio?.reset(w);
      privateMochiAudio?.reset(w);
      privatePopAudio?.reset(w);
      privatePictureAudio?.reset(w);
      privateVoice?.reset(w);
      privateCamera?.reset(w);
      if (vtWin === w) { vtWin = null; if (PRIVATE_29) closePortrait(); }
      // closing the window = OFF: the VTuber switches the avatar off in OBS (the host's camera shows) and ends
      if (vtHost) vtHost.stop().catch(() => {});
      sendVtuber();
    });
    if (vtHost.lookProof || SHOW_31) {
      const prepared = await prepareBoardSession(w.webContents.session.cookies, origin, r.port, vtHost.lookProof);
      if (quitting || vtWin !== w || w.isDestroyed() || !vtHost.running) return vtuberCardNow();
      if (!prepared && SHOW_31) {
        log('warn', 'Show tracking could not start in this window.');
        if (!PREVIEW_31 && !TEST_RUN) dialog.showErrorBox(PRIVATE_TITLE,
          'The tracker could not connect to the desk. Close LIVE Link completely and reopen it. Your camera and saved settings have not been changed.');
        throw new Error('Board session unavailable');
      }
    }
    log('info', 'VTuber: window opened');
    w.loadURL(boardUrl(r.port) + (setup ? '#' + intent : '')).catch((e) => { log('warn', PRIVATE_29 ? 'Private controls did not load.' : `VTuber: its page did not load (${e && e.message})`); destroyVtWin(w); });
    return vtuberCardNow();
  })().catch((e) => { if (PRIVATE_29) closeVtuber(); log('warn', PRIVATE_29 ? 'Private controls could not open.' : `VTuber: could not open (${e && e.message})`); return vtuberCardNow(); }).finally(() => { vtOpening = null; sendVtuber(); });
  return vtOpening;
}
function closeVtuber() {
  if (vtWin && !vtWin.isDestroyed()) { try { closing?.byApp(vtWin); vtWin.close(); } catch {} }
  else if (vtHost) vtHost.stop().catch(() => {});
  return true;
}
// Everything heavy: the desk (its camera and tracker with it), the picture, the VTuber process and the phone link.
function freeShow() {
  try { if (phone?.on_) { phoneHeal.stop(); phone.stop(); } } catch {}
  closeVtuber(); closePortrait();
}
const onAirNow = () => { const s = ctl?.getState(); return (s?.tiktok?.status === 'live' && !s.dryRun) || !!show?.recorder?.active || vtHost?.vt?.delivery?.active === true; };
const closing = !SHOW_31 || PREVIEW_31 ? null : require('./core/closing').createClosing({
  quit: () => setImmediate(() => app.quit()), ask: (parent, box) => dialog.showMessageBox(parent, box),
  main: () => win, desk: () => (vtWin && !vtWin.isDestroyed() ? vtWin : null), showMain: showWindow,
  live: onAirNow,
  work: clipWork, free: freeShow, quitting: () => quitting, forced: () => forceQuit, log,
});

function createWindow() {
  win = new BrowserWindow({
    width: 460, height: 780, resizable: true, minWidth: 420, minHeight: 600, maximizable: false, fullscreenable: false,
    backgroundColor: '#0a0a0a', title: PRIVATE_29 ? PRIVATE_TITLE : 'ReactivVibe LIVE Link', autoHideMenuBar: true, show: !START_HIDDEN && !TEST_RUN && !PREVIEW_SHOT,
    icon: iconPath(IS_MAC ? 'icon.png' : 'icon.ico'),
    webPreferences: { ...(PREVIEW_SHOT ? {offscreen:true,backgroundThrottling:false} : {}), preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
      ...(PRIVATE_29 ? {additionalArguments:['--rv-private-stage-audio'],autoplayPolicy:'no-user-gesture-required'} : {}) },
    ...(TEST_RUN ? { ...testBounds(420, 600, 1), title: 'LIVE Link (test run)' } : {}),
  });
  if (TEST_RUN) { win.on('page-title-updated', (e) => e.preventDefault()); if (!START_HIDDEN) win.once('ready-to-show', () => win.showInactive()); }
  if (PRIVATE_29) win.on('page-title-updated', e => e.preventDefault());
  if (!IS_MAC) win.removeMenu();   // a Mac app keeps its app menu (Quit, and Copy/Paste for the pair code)
  const page = () => win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  if (!PREVIEW_SHOT) require('./core/first-window.js').watchFirstWindow(win.webContents, page, { log });
  page();
  previewMark(win); pwatch(win, 'main');
  // Links never open inside the app.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  // 2.1.0: Windows is shutting down or logging off: quit without questions and without installing an update.
  win.on('session-end', () => { sessionEnding = true; forceQuit = true; vtHost?.pauseTimer(); });
  win.on('close', (e) => {
    if (closing) { closing.mainClose(e); return; }      // Show 3.1: the X on the last window ends LIVE Link (core/closing.js)
    if (quitting) return;
    e.preventDefault();
    if (OFFLINE_29 || HARDWARE_31) { setImmediate(() => app.quit()); return; }
    win.hide();
    if (!store.get('trayHintShown') && Notification.isSupported()) {
      const where = IS_MAC ? 'from the menu bar. Quit it from the menu-bar icon or with Cmd+Q.' : 'from the tray. Right-click the tray icon to quit.';
      new Notification({ title: 'LIVE Link is still running', body: `It keeps sending your TikTok taps ${where}`, icon: iconPath('icon.png'), silent: true }).show();
      store.set('trayHintShown', true);
    }
  });
}

function showWindow() { if (PREVIEW_SHOT) return; if (!win) createWindow(); if (TEST_RUN) { win.showInactive(); return; } win.show(); win.focus(); }

const HOLD_LABEL = { test: 'TEST MODE (nothing is added)', show: 'start your show on the site', song: 'no song on air' };
// withCount: the tooltip shows the running tap count; the menu doesn't (it would have to be rebuilt every push).
function trayLabel(s, withCount = true) {
  if (!s) return 'Starting...';
  if (s.phase !== 'ready') return s.message ? s.message.text.slice(0, 60) : s.phase;
  if (s.paused) return 'Paused (resumes when your next show starts)';
  if (s.connected) return `LIVE on @${s.tiktokUsername} · ${s.hold ? HOLD_LABEL[s.hold] : withCount ? `${s.taps.accepted.toLocaleString()} taps sent` : 'filling the hype bar'}`;
  return s.message ? s.message.text.slice(0, 60) : 'Ready';
}

// Tray icon: green = filling the bar, gold = connected but holding, grey = paused, red = not watching.
const trayKindOf = (s) => !s ? 'off' : s.paused && s.phase === 'ready' ? 'paused' : s.atom === 'live' ? 'live' : s.atom === 'hold' ? 'hold' : 'off';
let trayMenuKey = '';
function updateTray(s) {
  if (!tray) return;
  if (OFFLINE_29 || HARDWARE_31) {
    tray.setToolTip(PRIVATE_TITLE + ' · Local picture');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open private LIVE Link', click: showWindow },
      { label: 'Quit private LIVE Link', click: () => app.quit() },
    ]));
    return;
  }
  const work = clipWork();
  tray.setToolTip(`ReactivVibe LIVE Link\n${trayLabel(s)}${work ? `\nKeep open: ${work}` : ''}`);
  const label = work ? `Keep open: ${work}` : trayLabel(s, false);
  const want = trayKindOf(s);
  if (want !== trayKind) { trayKind = want; tray.setImage(nativeImage.createFromPath(trayIcon(want))); }
  // Rebuilding the menu on every state (several a second while taps flow) makes an open menu flicker on Windows.
  const paused = !!(s && s.paused), ready = !!(s && s.phase === 'ready');
  const key = `${label}|${paused}|${ready}`;
  if (key === trayMenuKey) return;
  trayMenuKey = key;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label, enabled: false },
    { type: 'separator' },
    { label: 'Open LIVE Link', click: showWindow },
    { label: paused ? 'Resume' : 'Pause', enabled: ready, click: () => ctl && ctl.setPaused(!(lastState && lastState.paused)) },
    { label: 'Check TikTok now', click: () => { if (ctl) ctl.retryNow(); if (show) show.retryStream(); } },
    { type: 'separator' },
    { label: 'Quit (stops sending taps)', click: () => app.quit() },
  ]));
}

function allowedUrl(which) {
  const s = lastState || {};
  const dash = s.dashboardUrl || SITE.dashboardUrl;
  switch (which) {
    case 'dashboard': return dash;
    case 'site': return SITE.siteUrl;
    case 'update': {
      if (PRIVATE_29 && !INSTALLED) return null;
      // Only signed links from our own Supabase project or the site itself.
      const u = s.update && s.update.url;
      return u && /^https:\/\/(bxiejoktoknybpraxebm\.supabase\.co|(www\.)?reactivvibeai\.com)\//.test(u) ? u : dash;
    }
    default: return null;
  }
}

// The isolated fitting has a real account and the normal approval, version
// and revocation checks. Only these three operations can reach the site.
// Never construct a TikTok transport, recorder, feed or uploader here.
function privateController(api) {
  const idle = () => {};
  const link = Object.assign(new EventEmitter(), { state:{status:'idle'}, running:false,
    start:idle, stop:idle, wake:idle, setOfflinePoll:idle, retryNow:idle });
  const account = Object.freeze({ pair:api.pair.bind(api), refresh:api.refresh.bind(api), config:api.config.bind(api) });
  class FittingAccount extends Controller {
    _pushSoon() {}
    _statusSoon() {}
    _viewersSoon() {}
    async sendFinalStatus() { return false; }
  }
  return new FittingAccount({ api:account, link, store, log, appVersion:VERSION, deviceName:store.get('deviceName') });
}
// A pair response alone can say 'ready'. Wait for the authenticated device
// config to be applied. Older configs without a host_id can still open the
// website but cannot read a song strip. Attendance stays disabled here.
function privateIdentity(s = ctl?.getState()) {
  if (PREVIEW_31) return quitting ? null : 'preview';   // a made-up local owner: no account exists in this profile
  const cfg = ctl?.cfg;
  if (!PRIVATE_29 || quitting || !cfg || ctl.stopped || !ctl.cfgSeen || s?.phase !== 'ready' ||
      (s.siteError && !SHOW_31) || !s.verified || cfg.tiktok_verified !== true || !vtuberOn() || !store.getToken()) return null;
  const handle = typeof cfg.tiktok_username === 'string' ? cfg.tiktok_username.trim().replace(/^@/, '').toLowerCase() : '';
  if (!handle || s.tiktokUsername !== cfg.tiktok_username) return null;
  // Used only in memory to retire a fitting after re-pair or reassignment.
  return JSON.stringify([s.deviceId || null, cfg.host_id || null, handle]);
}
const privateAllowed = s => privateIdentity(s) !== null;

// Local board preferences only. An authenticated config supplies the host UUID.
// Persist a random salt per local profile, never the UUID or a token-derived key.
let lookSalt;
function lookScopeFor(s) {
  const cfg = ctl?.cfg;
  if (TEST_RUN || quitting || !cfg || ctl.stopped || !ctl.cfgSeen || s?.phase !== 'ready' ||
      !s.verified || cfg.tiktok_verified !== true || !cfg.tiktok_username || s.tiktokUsername !== cfg.tiktok_username ||
      typeof cfg.host_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cfg.host_id) ||
      (PRIVATE_29 && !s.privateReady)) return '';
  try {
    if (!store.getToken()) return '';
    if (lookSalt === undefined) {
      let salt = store.get('visualPreferenceSalt');
      if (typeof salt !== 'string' || !/^[0-9a-f]{64}$/.test(salt)) {
        salt = randomBytes(32).toString('hex');
        store.set('visualPreferenceSalt', salt);
      }
      lookSalt = Buffer.from(salt, 'hex');
    }
    return lookSalt ? createHmac('sha256', lookSalt).update('rv-look-v1:' + cfg.host_id.toLowerCase()).digest('hex').slice(0,32) : '';
  } catch { lookSalt = null; return ''; }
}
// The two records share account verification only. The fitting browser stays
// temporary. A retiring account may flush only its own last confirmed timer
// snapshot, never a new command received after sign-out.
function saveBoardRecord(prefix, scope, record, retiring = false) {
  if (!scope) return false;
  if (retiring) {
    if (prefix !== 'streamTimer.v1.' || scope !== vtHost?.lookScope || record !== vtHost.savedTimer || record.end !== 0) return false;
  } else if (scope !== lookScopeFor(lastState)) return false;
  const key = prefix + scope, previous = store.get(key);
  try { store.set(key, record); return true; }
  catch {
    // Store.set changes the cache before saving. A later unrelated edit must
    // not silently commit something we just reported as unsaved.
    try { store.set(key, previous); } catch {}
    return false;
  }
}
// Decorate the desktop window's copy only, never controller or audience data.
const desktopState = s => ({ ...s, lookScope:vtHost.lookScope, lookTheme:vtHost.lookTheme });
function sendDesktopState() {
  if (lastState && !quitting && win && !win.isDestroyed()) win.webContents.send('state', desktopState(lastState));
}
// Unpairing also forgets the website sign-in kept for that host's review board (core/private-review-pane.js).
function unpairPC() {
  const host = ctl.cfg?.host_id;
  ctl.unpair();
  privateReview?.reset();
  if (host) require('./core/private-review-pane').forgetSite(session, host).catch(() => {});
}
// The whole voice/desk chain (review link, stage, Mochi and pop outputs, voice desk) with its sender checks and resets.
// showMode: the picture's show state comes from the Connected ShowFeed only, so the review link keeps its
// song id for covers but never posts a second 'private-song' state to the picture.
function privateServices(showMode) {
  privateReview = require('./core/private-review-link').createPrivateReviewLink({
    context:HARDWARE_31 ? () => null : privateReviewContext, site:SITE,
    mochiSession:()=>privateMochiAudio?.session() || null,
    observeMochi:cues=>privateMochiAudio?.observe(cues),
    decodeWaveform:require('./core/private-review-wave').decodeWaveform,
    platform:{WebContentsView:require('electron').WebContentsView, session, shell, log},
    publish:showMode ? () => {} : song => vtHost.child?.post({t:'private-song', song}),
  });
  if (showMode && SHOW_31 && !PREVIEW_31 && !HARDWARE_31 && !TEST_RUN && !OFFLINE_29) {
    privateOpening = require('./core/private-opening-audio').createOpening({
      ctl, trusted:event=>privateReview?.trusted(event), output:()=>win, directory:vtHost.dir,
      MessageChannelMain:require('electron').MessageChannelMain,
    });
    for(const event of ['suspend','lock-screen']) powerMonitor.on(event,()=>privateOpening?.retire());
  }
  // The host's own countdown song (core/opening-song.js): a file on this PC, played only by the host's press, never sent anywhere.
  privateSong = require('./core/opening-song').createOpeningSong({
    context:privateReviewContext, output:()=>win, file:path.join(app.getPath('userData'), 'opening-song.json'),
    builtin:path.join(vtHost.dir,'assets','music','countdown-music.mp3'),
    MessageChannelMain:require('electron').MessageChannelMain, started:()=>privateOpening?.reset(), live:onAirNow,
    choose:async w=>{
      const r=await dialog.showOpenDialog(w,{title:'Choose your countdown song',buttonLabel:'Use this song',properties:['openFile'],filters:[{name:'Music (mp3, wav, m4a)',extensions:['mp3','wav','m4a']}]});
      return r.canceled?null:r.filePaths?.[0]||null;
    },
  });
  ipcMain.handle('private-opening-song',(event,...args)=>privateSong.request(event,...args));
  for(const event of ['suspend','lock-screen']) powerMonitor.on(event,()=>privateSong?.reset());
  ipcMain.handle('private-opening-audio',(event,...args)=>{
    const r=privateOpening?.request(event,...args)||{eligible:false};
    if(args[0]==='start'&&r.active)privateSong?.reset();   // one countdown song at a time
    return r;
  });
  ipcMain.handle('private-board-review',async(event,op,...args)=>{
    if(privateOpening && ['open','transport','show','stream'].includes(op) && privateReview.trusted(event))privateOpening.reset();
    if(op==='transport' && args[0]!=='pause' && privateReview.trusted(event))privateSong?.reset();
    const reply=await privateReview.request(event,op,...args);
    if(op==='snapshot'){privateOpening?.site(event,reply);if(privateReview.trusted(event))privateSong?.site(reply);}
    return reply;
  });
  ipcMain.handle('private-song-cover',privateReview.cover);
  ipcMain.handle('private-practice-sound',require('./core/practice-sound').createPracticeSound({ allowed:()=>HARDWARE_31 && privateAllowed(), desk:()=>vtWin }).request);
  // "Try a viewer": made-up viewers by the real road (core/practice-room.js). The hardware check only, with the picture on
  // and no TikTok room; the paired desk's own page only.
  const practiceRoom = require('./core/practice-room').createPracticeRoom({
    room:() => HARDWARE_31 && !ctl?.viewerRoom?.(true) && vtHost?.isOn ? privateIdentity() : null,
    post:ev => vtHost.event(ev),
  });
  ipcMain.handle('private-practice-viewer',(event,kind)=>{
    const page = vtWin && !vtWin.isDestroyed() && vtWin.webContents;
    if (!page || event.sender !== page || !event.senderFrame || event.senderFrame !== page.mainFrame) return {ok:false,text:''};
    return practiceRoom.press(kind);
  });
  // Review desk -> the site's four live-link-review-* device functions (core/review-device-link.js). Board frame only,
  // allow-listed, the paired device's own credential (never sent to the page). Preview: no call at all.
  ipcMain.handle('private-board-review-device',require('./core/review-device-link').createReviewDeviceLink({
    trusted:event=>privateReview?.trusted(event) || null, offline:()=>PREVIEW_31 || HARDWARE_31, log,
    call:(method,path,body,timeoutMs)=>{
      if(path==='live-link-review-action'&&body?.action==='play_now'){privateOpening?.reset();privateSong?.reset();}
      return siteApi ? siteApi.deviceCall(method,path,body,timeoutMs) : {http:0,body:null};
    },
  }).request);
  privateStageAudio = require('./core/private-stage-audio').createStageAudio({
    context:privateReviewContext, output:()=>win, directory:vtHost.dir,
    MessageChannelMain:require('electron').MessageChannelMain,
  });
  ipcMain.handle('private-stage-audio',privateStageAudio.request);
  privateMochiAudio = require('./core/private-mochi-audio').createMochiAudio({
    context:privateReviewContext, output:()=>win, directory:vtHost.dir,
    MessageChannelMain:require('electron').MessageChannelMain,
  });
  ipcMain.handle('private-mochi-audio',privateMochiAudio.request);
  for (const event of ['suspend','lock-screen']) powerMonitor.on(event,()=>privateMochiAudio?.reset());
  privatePopAudio = require('./core/private-pop-audio').createPopAudio({
    context:privateReviewContext, output:()=>win, directory:vtHost.dir,
    MessageChannelMain:require('electron').MessageChannelMain,
  });
  ipcMain.handle('private-pop-audio',privatePopAudio.request);
  for (const event of ['suspend','lock-screen']) powerMonitor.on(event,()=>privatePopAudio?.reset());
  privatePictureAudio = require('./core/private-picture-audio').createPictureAudio({
    context:privateReviewContext, output:()=>win, directory:vtHost.dir, picture:()=>portrait,
    pictureURL:()=>previewKeys ? 'http://127.0.0.1:' + PREVIEW_PORT + '/avatar.html?oneclick=1&run=' + previewKeys.run : '',
    MessageChannelMain:require('electron').MessageChannelMain,
    boostSound:()=>{const r=hostBoost?.info(),file=hostBoost?.soundFile();return r&&file?{key:r.key,secs:r.secs,file}:null;},
    duck:(level,ms)=>privateReview?.duck?.(level,ms), mochiVoices:()=>!!privateMochiAudio?.session?.(),
  });
  ipcMain.handle('private-picture-audio',privatePictureAudio.request);
  ipcMain.on('private-picture-sound',(event,cue)=>{privatePictureAudio.cue(event,cue);});
  for (const event of ['suspend','lock-screen']) powerMonitor.on(event,()=>privatePictureAudio?.reset());
  privateVoice = require('./core/private-voice').createPrivateVoice({
    context:privateReviewContext,
    mediaAccess:()=>require('electron').systemPreferences.getMediaAccessStatus('microphone'),
  });
  ipcMain.handle('private-board-voice',privateVoice.request);
  privateCamera = require('./core/private-camera').createPrivateCamera({
    context:privateReviewContext, closed:PREVIEW_31 ? 'This is the sample preview. Cameras open in the show and in the hardware check.' : '',
    mediaAccess:()=>require('electron').systemPreferences.getMediaAccessStatus('camera'),
  });
  ipcMain.handle('private-board-camera',privateCamera.request);
  for (const event of ['suspend','lock-screen']) powerMonitor.on(event,()=>privateVoice?.reset());
}
// Everything a desk owner had is retired when the account, device or host changes, or the check stops passing.
function retirePrivateDesk() {
  privateSong?.reset();
  privateOpening?.reset();
  privateReview?.reset();
  privateStageAudio?.reset();
  privateMochiAudio?.reset();
  privatePopAudio?.reset();
  privatePictureAudio?.reset();
  privateVoice?.reset();
  privateCamera?.reset();
  vtHost.setLookScope('');
  if (phone?.on_) { phoneHeal.stop(); phone.stop(); }
  closePortrait();
  if (vtWin) destroyVtWin(vtWin);
  if (vtHost.child) vtHost.stop().catch(() => {});
  // Do not reuse an old board's cookies or local storage for a new host.
  const previous = vtSession;
  vtSession = null;
  previous?.closeAllConnections().catch(() => {});
}
// Show 3.1: the desktop window's copy of the state. Controller and audience data are not changed.
let showOwner = null, showRetired = true;
const showFlags = () => ({ attendance: SHOW_FLAGS.mochiXP === '1', looks: SHOW_FLAGS.mochiLooks === '1' });
const showDecor = s => ({ ...s, private29:true, show31:true, installed:INSTALLED, privateReady:privateAllowed(s), vtuberEnabled:vtuberOn(), showFlags:showFlags() });
function showState31(s) {
  s = showDecor(s);
  const nextOwner = privateIdentity(s);
  // Retire once per loss (not on every state tick) and always on a change of owner.
  if ((!nextOwner && !showRetired) || (showOwner && nextOwner && showOwner !== nextOwner)) retirePrivateDesk();
  showRetired = !nextOwner;
  if (nextOwner) showOwner = nextOwner;
  return s;
}
function startPrivateWindow() {
  let owner = null;
  privateServices(false);
  const state = () => {
    const s = ctl.getState();
    if (PREVIEW_31) return { ...s, phase:'ready', verified:true, enabled:false, paused:false, siteError:null, pushRejected:null,
      tiktokUsername:'sample_host', hostName:PREVIEW_MARK, deviceId:null, steps:[], message:{level:'info', text:PREVIEW_MARK},
      tiktok:{status:'idle'}, private29:true, show31:true, preview31:true, privateReady:true, vtuberEnabled:true,
      connected:false, dryRun:false, siteLive:false, target:null, update:null, nextShowAt:null };
    return { ...s, private29:true, hardware31:HARDWARE_31, show31:SHOW_31, installed:INSTALLED, privateReady:privateAllowed(s), vtuberEnabled:vtuberOn(),
      connected:false, dryRun:false, siteLive:false, target:null, update:null, nextShowAt:null };
  };
  const refresh = () => {
    const s = state();
    lastState = s;
    const nextOwner = privateIdentity(s);
    if (!nextOwner || (owner && owner !== nextOwner)) {
      privateReview?.reset();
      privateStageAudio?.reset();
      privateMochiAudio?.reset();
      privatePopAudio?.reset();
      privatePictureAudio?.reset();
      privateVoice?.reset();
      privateCamera?.reset();
      vtHost.setLookScope('');
      if (phone?.on_) { phoneHeal.stop(); phone.stop(); }
      closePortrait();
      if (vtWin) destroyVtWin(vtWin);
      if (vtHost.child) vtHost.stop().catch(() => {});
      // Do not reuse an old board's cookies or local storage for a new host.
      const previous = vtSession;
      vtSession = null;
      previous?.closeAllConnections().catch(() => {});
    }
    owner = nextOwner;
    vtHost.setLookScope(lookScopeFor(s));
    sendDesktopState();
    sendVtuber();
  };
  ctl.on('state', refresh);
  ipcMain.handle('getState', () => desktopState(state()));
  ipcMain.handle('getSettings', () => ({private29:true, preview31:PREVIEW_31, version:VERSION, platform:process.platform,
    startWithWindows:false, autoUpdate:false, recordEnabled:false, recordAvailable:false}));
  ipcMain.handle('updater:get', () => ({status:'idle'}));
  ipcMain.handle('show:get', () => ({private29:true, enabled:false, signInAvailable:false, recording:{recording:false}}));
  let pairing = false;
  ipcMain.handle('pair', async (_e, code) => {
    if (HARDWARE_31) return {ok:false,message:'Use normal LIVE Link to pair before a hardware check.'};
    if (pairing || !['unpaired','revoked'].includes(ctl.getState().phase))
      return {ok:false, code:'pair_busy', message:'Check the current pairing before connecting again.'};
    pairing = true;
    try { await ctl.pair(String(code || '')); return {ok:true}; }
    catch (e) { return {ok:false, code:e.code || 'error', message:e.message}; }
    finally { pairing = false; }
  });
  ipcMain.handle('unpair', () => { if(HARDWARE_31)return false; unpairPC(); return true; });
  ipcMain.handle('retry', () => { ctl.retryNow(); return true; });
  ipcMain.handle('open', (_e, which) => {
    if (which !== 'dashboard' && which !== 'site') return false;
    const url = allowedUrl(which);
    if (!url || !url.startsWith('https://')) return false;
    shell.openExternal(url);
    return true;
  });
  powerMonitor.on('resume', () => ctl.wake(true));
  powerMonitor.on('unlock-screen', () => ctl.wake(false));
  createWindow();
  tray = new Tray(nativeImage.createFromPath(trayIcon('off')));
  tray.on('click', showWindow);
  updateTray(null);
  if (PREVIEW_31) { previewRun(refresh); return; }   // the controller is never started: nothing to pair, nothing to call
  return ctl.start();
}
// ---------------------------------------------------------------- Show 3.1 preview
function previewGuard(ses) {
  // Loopback to this run's own server, local files and in-memory URLs only. Everything else is cancelled.
  try {
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel:
      !/^(?:file|devtools|data|blob|chrome|about):/i.test(d.url) && !new RegExp('^(?:http|ws)://127\\.0\\.0\\.1:' + PREVIEW_PORT + '(?:/|$)').test(d.url) }));
  } catch {}
}
function previewMark(w) {
  if (!PREVIEW_31 || !w || w.isDestroyed()) return;
  const stamp = () => w.webContents.executeJavaScript(`(()=>{if(window.__rv31mark)return;window.__rv31mark=1;const css='position:fixed;left:0;right:0;top:0;z-index:2147483647;pointer-events:none;text-align:center;font:700 13px/22px Segoe UI,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#fff;background:rgba(190,18,48,.92);border-bottom:1px solid #d9d9d9';const put=()=>{for(const host of [document.body||document.documentElement,...document.querySelectorAll('dialog[open]')]){if(!host||host.querySelector(':scope > .rv31-preview'))continue;const d=document.createElement('div');d.className='rv31-preview';d.textContent=${JSON.stringify(PREVIEW_MARK)};d.style.cssText=css;host.appendChild(d);}};put();setInterval(put,500);})()`).catch(() => {});
  w.webContents.on('did-finish-load', stamp);
  stamp();
}
// ---- PREVIEW EXTRA (desk craft pass): --size WxH or --size states. Preview and --shot only; never runs in the show. ----
const PREVIEW_EXTRA = PREVIEW_SHOT && typeof process.env.LIVE_LINK_SHOW_31_SIZE === 'string' ? process.env.LIVE_LINK_SHOW_31_SIZE : '';
async function previewExtra(js, shoot, saved, wait) {
  const wc = vtWin.webContents; try { wc.setAudioMuted(true); } catch {}
  const take = async n => { await wait(900); if (await shoot(vtWin, n)) saved.push(n); };
  const tab = async p => { for (let i = 0; i < 3; i++) { await js(`document.querySelector('#rdLive nav button[data-do="${p}"]')?.click()`); await wait(1300); if (await js(`document.getElementById('rdLive')?.dataset.page`) === p) break; } };
  const FIT = `(()=>{const r=document.getElementById('rdLive');const out=[];const d=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(' ').filter(Boolean).join('.'):'')+(e.dataset.do?'[do='+e.dataset.do+']':'');
for(const e of r.querySelectorAll('*')){if(!e.offsetParent)continue;const b=e.getBoundingClientRect();if(!b.width||!b.height)continue;const cs=getComputedStyle(e);
if(b.right>innerWidth+1||b.bottom>innerHeight+1)out.push('OFF '+d(e)+' '+Math.round(b.right)+','+Math.round(b.bottom));
else if((e.scrollWidth>e.clientWidth+2&&cs.overflowX==='hidden')||(e.scrollHeight>e.clientHeight+2&&cs.overflowY==='hidden'))out.push('CLIP '+d(e)+' @'+d(e.parentElement)+' '+(e.getAttribute('data-bank')||e.getAttribute('data-lamp')||e.textContent.trim().slice(0,18))+' '+e.scrollWidth+'/'+e.clientWidth+' '+e.scrollHeight+'/'+e.clientHeight);
else if(e.tagName==='BUTTON'&&!e.disabled&&(b.height<24||b.width<24))out.push('SMALL '+d(e)+' '+d(e.parentElement)+' '+(e.dataset.do||e.dataset.pp||String(e.textContent).trim().slice(0,22))+' '+Math.round(b.width)+'x'+Math.round(b.height));}
return {w:innerWidth,h:innerHeight,n:out.length,list:out.slice(0,30)}})()`;

  const m = /^(\d{3,4})x(\d{3,4})$/.exec(PREVIEW_EXTRA);
  if (m) {
    const W = +m[1], H = +m[2]; const [cw, ch] = vtWin.getContentSize(); const scale = Math.min(cw / W, ch / H);
    wc.enableDeviceEmulation({ screenPosition:'desktop', screenSize:{ width:W, height:H }, viewPosition:{ x:0, y:0 }, deviceScaleFactor:0, viewSize:{ width:W, height:H }, scale });
    await wait(2500);
    for (const p of ['perform', 'review', 'setup', 'repair', 'settings']) { await tab(p); plog('fit ' + W + ' ' + p + ': ' + JSON.stringify(await js(FIT))); await take(W + '-' + p);
      if(p==='repair'){
        await js("document.querySelector('#rdLive')?.dispatchEvent(new CustomEvent('rv-gesture-guide'))");
        await wait(450);
        plog('gesture controls '+JSON.stringify(await js("(()=>{const e=document.querySelector('#rdLive .mx-moves'),b=e?.getBoundingClientRect(),box=e?.closest('.mx-care');return {moves:e?.children.length,shown:e?.offsetHeight>0,bottom:b?.bottom,max:box?.getBoundingClientRect().bottom,button:document.querySelector('[data-care=problem-magic]')?.getAttribute('aria-pressed')}})()")));
        await take(W+'-gestures');
      }
      if(p==='review'){
        // Measure controls inside the board's shadow root too. The outer desk
        // can fit while hidden rows overlap under the artist feedback fields.
        const result=await js(`(()=>{
          const sh=document.querySelector('#rvBoard3')?.shadowRoot;
          if(!sh)return {error:'no review board'};
          const selectors=['#tags .tag','#matrix button','#showRun>button','.send button','#cueTools button','#soundpads button'];
          const visible=e=>{const b=e.getBoundingClientRect();
            return b.width>0&&b.height>0&&e.contains(sh.elementFromPoint(b.left+b.width/2,b.top+b.height/2));};
          const rect=id=>{const r=sh.querySelector(id)?.getBoundingClientRect();return r&&[r.x,r.y,r.width,r.height].map(Math.round)};
          const issues=[];
          for(const sel of selectors)for(const e of sh.querySelectorAll(sel)){
            if(!e.getClientRects().length||e.disabled)continue;
            if(!visible(e))issues.push([sel,e.dataset.tag||e.id||e.dataset.action||'-']);
          }
          const tags=[...sh.querySelectorAll('#tags .tag')], pop=sh.getElementById('openCards');
          const report={visibleTags:tags.filter(visible).length,totalTags:tags.length,issues,
            grading:rect('.grading'),tags:rect('.tags'),send:rect('.send'),deck:rect('.deck')};
          pop?.click();return report;
        })()`);
        plog('review controls '+JSON.stringify(result));
        await take(W+'-cards');
        await js(`document.querySelector('#rvBoard3')?.shadowRoot?.getElementById('audienceOptions')?.hidePopover()`);
        await js(`document.querySelector('#rvBoard3')?.shadowRoot?.querySelector('[data-action="story"]')?.click()`);
        await take(W+'-artist-live');
        await js(`document.querySelector('#rvBoard3')?.shadowRoot?.getElementById('modal')?.close()`);
        await js(`document.querySelector('#rvBoard3')?.shadowRoot?.getElementById('audienceOptions')?.hidePopover()`);
        // PREVIEW_SHOT is isolated and offline. Inspect a queue selection
        // without accepting a confirmation or starting a player.
        const step=await js(`(()=>{
          const sh=document.querySelector('#rvBoard3')?.shadowRoot;if(!sh||sh.getElementById('sampleTag')?.hidden!==false)return 'skip';
          sh.querySelector('#pinned button[data-row="s2"]')?.click();
          const el=id=>sh.getElementById(id), keys=['title','simLabel','srcNote','take','cue'];
          const text=Object.fromEntries(keys.map(k=>[k,el(k)?.textContent.trim().slice(0,85)]));
          const clipped=['take','cue','route','tagHint','feed','showStartKey','saveKey'].filter(k=>el(k)&&el(k).scrollWidth>el(k).clientWidth+2);
          return {text,blocked:el('saveKey')?.disabled&&el('doneKey')?.disabled,clipped};
        })()`);
        plog('queue walkthrough '+JSON.stringify(step));
        if(step!=='skip'){
          await take(W+'-selected');
          await js(`document.querySelector('#rvBoard3')?.shadowRoot?.querySelector('[data-action="story"]')?.click()`);
          await take(W+'-artist');
          await js(`document.querySelector('#rvBoard3')?.shadowRoot?.getElementById('modal')?.close()`);
          await js(`document.querySelector('#rvBoard3')?.shadowRoot?.getElementById('take')?.click()`);
          await take(W+'-stage');
          await js(`(()=>{const sh=document.querySelector('#rvBoard3')?.shadowRoot;sh?.getElementById('modal')?.close();sh?.getElementById('cue')?.click();})()`);
        }
        await js(`document.getElementById('rdAir')?.click()`);
        await wait(600);
        await take(W+'-output');
      }
      if (p === 'perform') {   // 18 Dec polish: the cast-paused strip, forced on for this one picture and put back (preview --shot only)
        await js(`(()=>{const was=window.RVCastPause,say=d=>{window.RVCastPause=d;window.dispatchEvent(new CustomEvent('rv-cast-pause',{detail:d}))};say(Object.freeze({paused:true,wanted:'cat07'}));setTimeout(()=>say(was&&was.paused?was:Object.freeze({paused:false,wanted:null})),1600)})()`);
        plog('fit ' + W + ' standin: ' + JSON.stringify(await js(FIT))); await take(W + '-perform-standin'); await wait(900); }
      if (p === 'perform') for (const bank of ['crowd', 'look']) {   // 18 Dec UX pass: the Crowd and Reactions banks at this size
        await js(`document.querySelector('#rdLive [data-bank="${bank}"]')?.click()`); await wait(500);
        plog('fit ' + W + ' bank ' + bank + ': ' + JSON.stringify(await js(FIT))); await take(W + '-bank-' + bank); } }
    await tab('perform'); await js(`document.querySelector('#rdLive [data-do="advanced"]')?.click()`); await wait(1500); await take(W + '-board');
    await js(`(()=>{const b=document.getElementById('rdBack');if(b&&!b.hidden)b.click()})()`);
    return;
  }
  const rect = sel => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return {x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)}})()`);
  await tab('perform');
  for (const bank of ['dance', 'crowd', 'look']) { plog('bank ' + bank + ': ' + await js(`(()=>{const b=document.querySelector('#rdLive [data-bank="${bank}"]');if(!b)return 'missing';b.click();return 'ok'})()`)); if (bank !== 'look') await take('st-bank-' + bank); }
  let at = await rect('#rdLive .mx-classic-tools button');
  if (at) { wc.sendInputEvent({ type:'mouseMove', x:at.x, y:at.y }); await take('st-hover-button'); }
  at = await rect('#rdLive .rd-fast .mx-sound, #rdLive .mx-fast .mx-sound');
  if (at) { wc.sendInputEvent({ type:'mouseMove', x:at.x, y:at.y }); wc.sendInputEvent({ type:'mouseDown', x:at.x, y:at.y, button:'left', clickCount:1 }); await take('st-pad-pressed');
    wc.sendInputEvent({ type:'mouseMove', x:5, y:300 }); wc.sendInputEvent({ type:'mouseUp', x:5, y:300, button:'left', clickCount:1 }); }
  wc.sendInputEvent({ type:'keyDown', keyCode:'Tab' }); wc.sendInputEvent({ type:'keyUp', keyCode:'Tab' }); await wait(300);
  await js(`document.querySelector('#rdLive nav button[data-do="review"]')?.focus()`); await take('st-focus-tab');
  await js(`document.querySelector('#rdLive .mx-fast .mx-sound')?.focus()`); await take('st-focus-pad');
  await js(`document.activeElement?.blur()`);
  plog('all controls: ' + await js(`(()=>{const b=document.querySelector('#rdLive [data-do="advanced"]');if(!b)return 'missing';b.click();return 'clicked'})()`));
  await wait(1500);
  plog('board warm: ' + JSON.stringify(await js(`(()=>{const m={};for(const e of document.querySelectorAll('body *')){if(e.closest('#rdLive')||!e.getClientRects().length)continue;const b=e.getBoundingClientRect();if(b.width<30||b.height<12)continue;const cs=getComputedStyle(e);
for(const [k,v] of [['bg',cs.backgroundColor],['bd',cs.borderTopColor]]){const q=v.match(/[0-9.]+/g);const c=q&&q.length>2?[0,q[0],q[1],q[2],q[3]]:null;if(!c||c[4]==='0'||(k==='bd'&&!parseFloat(cs.borderTopWidth)))continue;if(+c[1]-+c[3]<7)continue;
const key=k+' '+e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(' ').filter(Boolean).slice(0,3).join('.'):'')+' '+v;m[key]=(m[key]||0)+1;}
if(cs.backgroundImage!=='none'){const key='img '+e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(' ').filter(Boolean).slice(0,3).join('.'):'')+' '+cs.backgroundImage.slice(0,90);m[key]=(m[key]||0)+1;}}
return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,160).map(x=>x[1]+' '+x[0])})()`)));
  await take('st-board-top');
  await js(`(()=>{const s=[...document.querySelectorAll('body *')].filter(e=>!e.closest('#rdLive')&&e.scrollHeight>e.clientHeight+200&&/auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a,b)=>b.clientHeight-a.clientHeight)[0]||document.scrollingElement;s.scrollTop=s.clientHeight*0.9})()`);
  await take('st-board-2');
  await js(`(()=>{const b=document.getElementById('rdBack');if(b&&!b.hidden)b.click()})()`);
}
// ---- end PREVIEW EXTRA ----
// ROLLCALL-MOCHI 12-18 (preview shots only, RV_SIM_ROLLCALL=1): the crowd fills seat by seat and a roll call board runs,
// all made-up guests on the in-app VTuber only; nothing is counted or sent anywhere.
let previewSimCrowd = false;
async function previewSimRollcall(shoot, saved, wait, js) {
  if (process.env.RV_SIM_ROLLCALL !== '1' || !vtHost?.running || !portrait) return;
  previewSimCrowd = true;
  const host = /^(cat07|hatter15)$/.test(process.env.RV_SIM_HOST || '') ? process.env.RV_SIM_HOST : 'cat07', tag = 'rc-' + host + '-';
  const coats = ['moon','rose','frost','lilac','pulse','velvet','pinto','wild'], heads = ['none','cyber','crown','orbit','stetson','horns','ramen','decks'];
  const names = ['Ⓜ️ochi 🐰 lover','Zoë Ångström','李小龍','<img src=x>','x'.repeat(60),'\u202Eevil name','mochi_fan_7','DJ Tap Tap'];
  // (sim 2, 12-18: ids are built as strings; 69000…+i*7 as a Number rounded many guests onto the same id)
  const guest = (i) => ({ uid:'69' + String(100 + i * 7).padStart(17, '0'), name:(names[i % names.length] + (i >= names.length ? ' ' + i : '')), visible:true, linked:true,
    look:{ species:'rabbit', coat:coats[i % 8], eyes:['cocoa','ocean','amber','laser'][i % 4], mark:'none', head:heads[i % 8], neck:'none', wrists:'none', prop:'none', mask:'none' } });
  const crowd = (n, x) => vtHost.event({ v:2, type:'audience', lookup:true, roster:true, stale:false, comments:n, seen:n, beyond:0, overGift:0, welcomes:[], taps:[], viewers:Array.from({ length:n }, (_x, i) => guest(i)), ...x });
  const pj = (code) => portrait && !portrait.isDestroyed() ? portrait.webContents.executeJavaScript(code).catch(e => ({ error:String(e && e.message) })) : null;
  const st = () => pj('(()=>{const s=globalThis.RVMochiLive?.status?.();return s&&{n:s.n,visible:s.visibleCount,stale:s.stale,lookup:s.lookup,error:s.error}})()');
  const fps = (ms) => pj('new Promise(r=>{const d=[];let p=performance.now();const t0=p;const f=()=>{const t=performance.now();d.push(t-p);p=t;if(t-t0<' + ms + ')requestAnimationFrame(f);else{d.shift();d.sort((a,b)=>a-b);const avg=d.reduce((a,b)=>a+b,0)/d.length;r({frames:d.length,fps:+(1000/avg).toFixed(1),avgMs:+avg.toFixed(2),p95Ms:+d[Math.floor(d.length*.95)].toFixed(2),worstMs:+d[d.length-1].toFixed(2),hidden:document.hidden,mochi:globalThis.RVMochiLive?.status?.()?.n})}};requestAnimationFrame(f)})');
  const snap = async (n) => { if (await shoot(portrait, tag + n)) saved.push(tag + n); };
  const meas = { host };
  if (!PREVIEW_SHOT) try { portrait.showInactive(); } catch {}
  // (sim 3, 12-18) What a host does on the desk, in order: pick the host (the Hosts bank's own select: hand FX off, then
  // setCharacter), then press the desk's own "Start portrait" (data-do="resume" -> v.setOn(true)). Without the press the
  // board never turns the picture on and every stage frame was black. cat07 / hatter15 need the site's cast lease
  // (core/avatar-access.js); a preview has no account, so RVCast.allows() is false and setCharacter() is a no-op ->
  // the desk stayed on Ryo. The sim then uses Melanie (a free 3D host) and says so in the json; it never fakes a grant.
  meas.pick = await js(`(()=>{const v=window.__vt;if(!v)return {error:'no __vt'};const want=${JSON.stringify(host)};const granted=window.RVCast?.allows?.(want)===true;
const id=granted?want:'melanie';try{v.chooseHandMode?.('off');v.setCharacter(id);}catch(e){return {error:e.message}}return {wanted:want,granted,picked:id,now:v.settings.character}})()`);
  meas.start = await js(`(()=>{const v=window.__vt;if(v?.live?.on)return 'already on';const b=document.querySelector('#rdLive button[data-do="resume"]');if(b&&b.offsetParent){b.click();return 'pressed Start portrait'}v?.setOn?.(true);return 'setOn(true) (button not visible)'})()`);
  // wait for the stage to report the host actually drawn (the same ack the desk's monitor waits for)
  const drawn = `(()=>{const v=window.__vt,s=v?.settings,a=v?.st?.heroAck,fresh=performance.now()-(v?.st?.heroAckAt||-1e9)<3000;return {on:!!v?.live?.on,character:s?.character,ack:fresh&&a?{character:a.character,hostModel:a.hostModel,ready:a.ready,on:a.on}:null}})()`;
  const t0 = Date.now();
  for (;;) { const d = await js(drawn); meas.drawn = d;
    if (d?.on && d.ack && d.ack.character === d.character && (d.ack.hostModel === 'ready' || d.ack.ready)) break;
    if (Date.now() - t0 > 40000) { meas.drawnTimeout = true; break; } await wait(1000); }
  meas.drawnAfterMs = Date.now() - t0;
  // (sim 3) A private preview has no camera and no phone, so the stage server refuses ON (vendor/vtuber/one-click.js:612,
  // privateRoute().sceneReady false -> declineStart() answers on:false) and drops room events while OFF (fireEvent).
  // Then nothing can be filmed: say so in the json instead of saving black frames and an FPS of an empty canvas.
  if (meas.drawnTimeout && !meas.drawn?.on) {
    meas.blocked = 'portrait refused ON by the stage server: no tracking source (camera/phone) in a private preview';
    await snap('00-blocked'); meas.status = await st();
    try { fs.writeFileSync(path.join(path.resolve(PREVIEW_SHOT), tag + 'fps.json'), JSON.stringify(meas, null, 1)); } catch {}
    plog('rollcall-mochi sim: ' + JSON.stringify(meas)); return;
  }
  crowd(0); await wait(4000);
  meas.character = await js('window.__vt?.settings?.character');
  await snap('00-empty'); meas.empty = await fps(10000); meas.emptyStatus = await st();
  for (let n = 1; n <= 5; n++) { crowd(n); await wait(n === 5 ? 1300 : 650); }
  await snap('01-first5'); meas.first5 = await st();
  crowd(30); await wait(4000);
  await snap('02-crowd30'); meas.crowd30 = await st();
  meas.full = await fps(10000);
  const endsAt = Date.now() + 120000;
  vtHost.event({ v:2, type:'rollcall', phase:'start', endsAt, present:[], count:0, moved:null, status:'' });
  await wait(1200);
  vtHost.event({ v:2, type:'rollcall', phase:'update', endsAt, present:Array.from({ length:18 }, (_x, i) => ({ username:guest(i).name.slice(0, 20), handle:'fan_' + i })), count:18, moved:null, status:'' });
  vtHost.event({ v:2, type:'linked', name:'mochi_fan_7', text:'Mochi Fan Seven' });
  await wait(1300);
  await snap('03-board-linked');
  meas.desk = await js(`(()=>{const r=document.getElementById('rdLive');r?.querySelector('nav button[data-do="perform"]')?.click();r?.querySelector('[data-bank="crowd"]')?.click();const k=document.getElementById('dkRollcall');const a=window.__vt?.rollcallAck?.();return {bank:!!r?.querySelector('[data-bank="crowd"]'),key:k?{text:k.textContent.trim().slice(0,60),on:k.classList.contains('on'),disabled:k.disabled,auto:k.dataset.automatic}:null,ack:a}})()`);
  await wait(1400);
  if (await shoot(vtWin, tag + '04-desk-rollcall')) saved.push(tag + '04-desk-rollcall');
  // the LIVE drops: exactly what core/audience.js suspend() posts
  vtHost.event({ v:2, type:'audience', hold:true, lookup:true, stale:true, roster:false, viewers:[], taps:[], welcomes:[] });
  await wait(3000); await snap('05-dropped'); meas.dropped = await st();
  await wait(9000); await snap('06-dropped-12s'); meas.dropped12 = await st();
  crowd(30); await wait(2500);
  await snap('07-reconnected'); meas.reconnected = await st();
  vtHost.event({ v:2, type:'rollcall', phase:'end', endsAt:null, present:null, count:18, moved:3, status:null });
  await wait(1500); await snap('08-board-end');
  try { fs.writeFileSync(path.join(path.resolve(PREVIEW_SHOT), tag + 'fps.json'), JSON.stringify(meas, null, 1)); } catch {}
  plog('rollcall-mochi sim: ' + JSON.stringify(meas));
}
// Offscreen fixtures only. Do not declare a slow or uniform capture to be a working UI.
function previewFramePainted(img) {
  if (!img || img.isEmpty()) return false;
  const bitmap = img.toBitmap();
  const stride = Math.max(1, Math.floor(bitmap.length / (4 * 4096))) * 4;
  let visible = 0;
  for (let i = 0; i + 3 < bitmap.length; i += stride) {
    if (Math.max(Math.abs(bitmap[i] - bitmap[0]), Math.abs(bitmap[i+1] - bitmap[1]), Math.abs(bitmap[i+2] - bitmap[2])) > 12 && ++visible >= 8) return true;
  }
  return false;
}
async function previewReadyFrame(w, wait, ready, attempts) {
  for (let i = 0; i < attempts; i++) {
    if (!w || w.isDestroyed() || w.webContents.isDestroyed?.()) return null;
    if (!w.webContents.isLoading() && (!ready || await ready())) {
      const frame = await w.webContents.capturePage();
      if (previewFramePainted(frame)) return frame;
    }
    if (i + 1 < attempts) await wait(500);
  }
  return null;
}
function previewRun(refresh) {
  plog('previewRun, shot=' + (PREVIEW_SHOT ? 'yes' : 'no'));
  refresh();
  const sample = () => {
    if (!vtHost?.running || previewSimCrowd) return;   // (ROLLCALL-MOCHI 12-18: the sim sequence below owns the crowd)
    // Fixture guests for this unpaired preview profile only. Made-up numbers, no account, nothing is counted or sent.
    const coats = ['moon'];
    vtHost.event({ v:2, type:'audience', lookup:true, roster:true, comments:0, seen:12, beyond:0, overGift:0, welcomes:[], taps:[],
      viewers: Array.from({ length:12 }, (_x, i) => ({ uid:String(900000001 + i), name:'Sample guest ' + (i + 1), visible:true, linked:true,
        look:{ coat:coats[0], head:'none', neck:'none', eyes:'cocoa', wrists:'none', prop:'none', mark:'none' } })) });
  };
  setInterval(() => { refresh(); sample(); }, 2000).unref?.();
  if (!PREVIEW_SHOT) {   // looking around by hand: open the board and go straight to the desk (no camera can finish the guide here)
    (async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      plog('opening the board'); await openVtuber('setup');
      for (let i = 0; i < 40 && !(vtWin && !vtWin.isDestroyed() && !vtWin.webContents.isLoading()); i++) await wait(500);
      await wait(4000);
      if (vtWin && !vtWin.isDestroyed()) plog('desk: ' + await vtWin.webContents.executeJavaScript(`(()=>{const b=document.getElementById('rvPreSkip');if(!b)return 'no guide button';b.click();return 'guide left'})()`).catch(e => 'failed ' + e.message));
    })();
    return;
  }
  const dir = path.resolve(PREVIEW_SHOT);
  // Recovery captures never write into the original show or another run.
  if (!/^D:\\claude-cache\\RV31-Recovery\\preview\\shots\\[a-z0-9_-]+\\$/i.test(dir + path.sep) || !fs.existsSync(dir) || path.relative(dir,fs.realpathSync.native(dir))!=="") { log('warn', 'Preview: screenshot folder refused.'); setTimeout(() => app.quit(), 500); return; }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const failures = [];
  const shoot = async (w, name, ready = null) => {
    try {
      const img = await previewReadyFrame(w, wait, ready, ready ? 240 : name === '01-main-window' ? 120 : 12);
      if (!img) throw new Error('window did not paint in time');
      const png = img.toPNG();
      fs.writeFileSync(path.join(dir, name + '.png'), png);
      plog('capture ' + name + ': ' + png.length + ' bytes');
      return true;
    } catch (e) {
      failures.push(name);
      plog('capture ' + name + ': FAILED ' + (e && e.message));
      return false;
    }
  };
  const leave = why => { plog('leaving: ' + why); try { if (vtHost?.child) vtHost.stop().catch(() => {}); } catch {} setTimeout(() => app.exit(0), 1500); };
  setTimeout(() => leave('preview timeout'), (PREVIEW_EXTRA ? 300000 : 240000) + (process.env.RV_SIM_ROLLCALL === '1' ? 180000 : 0));   // always ends by itself (sim 3: the board alone took ~90 s to load; 63 s cut the sim at frame 05)
  (async () => {
    const saved = [];
    try {
      fs.mkdirSync(dir, { recursive:true });
      const js = (code) => vtWin && !vtWin.isDestroyed() ? vtWin.webContents.executeJavaScript(code).catch(e => { plog('page script failed: ' + (e && e.message)); return null; }) : Promise.resolve(null);
      plog('opening the board'); const opened = await openVtuber('setup'); plog('openVtuber returned ' + JSON.stringify(opened || null).slice(0, 200));
      for (let i = 0; i < 40 && !(vtWin && !vtWin.isDestroyed() && !vtWin.webContents.isLoading()); i++) await wait(500);
      await wait(5000);
      const guideReady = () => js("document.readyState==='complete' && !!document.getElementById('rvPreSkip')?.getClientRects().length");
      if (!await shoot(vtWin, '02-setup-guide', guideReady)) throw new Error('setup guide unavailable');
      saved.push('02-setup-guide');
      // the main LIVE Link window, once it has painted
      for (let i = 0; i < 20 && win && !win.isDestroyed() && win.webContents.isLoading(); i++) await wait(500);
      // Preview shots are offscreen even while another application has focus.
      await wait(1200);
      if (await shoot(win, '01-main-window')) saved.push('01-main-window');
      // leave the guide for the desk (the guide's own button), then every desk tab
      plog('guide button: ' + await js(`(()=>{const b=document.getElementById('rvPreSkip');if(!b)return 'missing';b.click();return 'clicked'})()`));
      await wait(2000);
      plog('show tab: ' + await js(`(()=>{const r=document.getElementById('rdLive');if(r&&!r.hidden)return 'desk already shown';const b=document.getElementById('shBtn');if(!b)return 'no SHOW button';b.click();return 'clicked SHOW'})()`));
      await wait(2500);
      plog('desk: ' + JSON.stringify(await js(`(()=>{const r=document.getElementById('rdLive');return r?{hidden:r.hidden,page:r.dataset.page,cls:r.className,tabs:[...r.querySelectorAll('nav button')].map(b=>b.dataset.do)}:null})()`)));
      let n = 3;
      await wait(3000);   // fonts and the first settle
      if (PREVIEW_EXTRA) { await previewExtra(js, shoot, saved, wait); throw new Error('extra shots done (' + PREVIEW_EXTRA + ')'); }
      if (process.env.RV_SIM_ROLLCALL === '1') { await previewSimRollcall(shoot, saved, wait, js); throw new Error('rollcall-mochi sim done'); }   // (sim 2: the crowd run only)
      for (const page of ['review', 'perform', 'repair', 'settings', 'setup']) {
        plog('tab ' + page + ': ' + await js(`(()=>{const b=document.querySelector('#rdLive nav button[data-do="${page}"]');if(!b)return 'missing';b.click();return document.getElementById('rdLive').dataset.page})()`));
        await wait(1500);
        for (let i = 0; i < 3; i++) {   // the desk can settle back to Performance once after the guide closes
          const now = await js(`document.getElementById('rdLive')?.dataset.page`);
          if (now === page) break;
          plog('tab ' + page + ': page is ' + now + ', pressing again');
          await js(`document.querySelector('#rdLive nav button[data-do="${page}"]')?.click()`); await wait(1500);
        }
        const name = ({ setup:'03', review:'04', perform:'05', repair:'06', settings:'07' })[page] + '-desk-' + page; n++;
        if (await shoot(vtWin, name)) saved.push(name);
      }
      plog('all controls: ' + await js(`(()=>{const r=document.getElementById('rdLive');r?.querySelector('nav button[data-do="perform"]')?.click();const b=r?.querySelector('[data-do="advanced"]');if(!b)return 'missing';b.click();return 'clicked'})()`));
      await wait(1800);
      if (await shoot(vtWin, '08-pads-all-controls')) saved.push('08-pads-all-controls');
      plog('back: ' + await js(`(()=>{const b=document.getElementById('rdBack');if(b&&!b.hidden){b.click();return 'rdBack'}const a=document.querySelector('#rdLive [data-do="advanced"]');a?.click();return 'advanced again'})()`));
      await wait(1200);
      // Section colours, before and after, on the Performance page (the class is the only difference).
      for (const [name, on] of [['30-colours-before-old-palette', false], ['31-colours-after-section-palette', true]]) {
        await vtWin.webContents.executeJavaScript(`(()=>{const r=document.getElementById('rdLive');if(!r)return;r.querySelector('nav button[data-do="perform"]')?.click();r.classList.toggle('rd-sections',${on});})()`).catch(() => {});
        await wait(1200);
        if (await shoot(vtWin, name)) saved.push(name);
      }
      // Review tab layout fit: a LOCAL stand-in page (no site call) the same 1300 px width as the site's host
      // console, placed in the Review area with the same zoom rule the real pane uses.
      try {
        const { fitZoom, FIT_WIDTH, paneBounds } = require('./core/private-review-pane');
        await vtWin.webContents.executeJavaScript(`document.querySelector('[data-page] nav button[data-do="review"]')?.click()`).catch(() => {});
        await wait(1500);
        const r = await vtWin.webContents.executeJavaScript(
          `(()=>{const b=document.getElementById('rdViewport')?.getBoundingClientRect();return b?{x:Math.ceil(b.left),y:Math.ceil(b.top),width:Math.floor(Math.min(innerWidth,b.right)-Math.ceil(b.left)),height:Math.floor(Math.min(innerHeight,b.bottom)-Math.ceil(b.top))}:null})()`).catch(() => null);
        const at = r && paneBounds(r, vtWin);
        plog('review fit: viewport ' + JSON.stringify(r) + ' pane ' + JSON.stringify(at || null));
        if (at) {
          // Drawn off screen at the pane's own size and zoom: a view inside a covered window has no surface to capture.
          const standWin = new BrowserWindow({ show:false, width:at.width, height:at.height, useContentSize:true, frame:false, webPreferences:{ offscreen:true, sandbox:true, contextIsolation:true, nodeIntegration:false, javascript:false,
            partition:'preview-standin-' + randomBytes(8).toString('hex') } });
          const stand = standWin;
          const col = (t, n) => '<section><h3>' + t + '</h3>' + Array.from({ length:n }, (_x, i) => '<p>Sample control ' + (i + 1) + '</p>').join('') + '</section>';
          const html = '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#0a0a0a;color:#e8e8e8;font:14px Segoe UI,Arial,sans-serif}' +
            'header{background:#be1230;color:#fff;padding:10px 16px;font-weight:700;letter-spacing:.12em}' +
            'main{display:grid;grid-template-columns:1fr 1.4fr 1fr;gap:12px;padding:12px;min-width:' + (FIT_WIDTH - 24) + 'px}' +
            '@media (max-width:' + (FIT_WIDTH - 1) + 'px){main{grid-template-columns:1fr;min-width:0}header:after{content:" - STACKED (too narrow)"}}' +
            'section{border:1px solid #6a6a6a;border-radius:8px;padding:10px;background:#141210}h3{margin:0 0 8px;color:#d9d9d9}p{margin:6px 0;padding:8px;background:#1d1a18;border-radius:6px}</style>' +
            '<header>' + PREVIEW_MARK + ' - stand-in for the website host console (' + FIT_WIDTH + ' px, three columns)</header><main>' +
            col('Queue', 9) + col('Now live / song report card', 9) + col('Overlays and tools', 9) + '</main>';
          await stand.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
          stand.webContents.setZoomFactor(fitZoom(at.width));
          await wait(1200);
          for (let i = 0; i < 4; i++) {
            try { const png = (await stand.webContents.capturePage()).toPNG(); if (png.length < 2000) throw Error('empty picture');
              fs.writeFileSync(path.join(dir, '15-review-site-fit.png'), png); saved.push('15-review-site-fit'); plog('capture 15-review-site-fit: ' + png.length + ' bytes, zoom ' + fitZoom(at.width)); break; }
            catch (e) { plog('capture 15-review-site-fit try ' + (i + 1) + ': FAILED ' + (e && e.message)); await wait(1200); }
          }
          try { fs.writeFileSync(path.join(dir, '15-review-site-fit.json'), JSON.stringify({ pane:at, zoom:fitZoom(at.width), cssWidth:Math.round(at.width / fitZoom(at.width)) })); } catch {}
          standWin.destroy();
        }
      } catch (e) { plog('review fit skipped: ' + (e && e.stack || e)); }
      await wait(1500);
      if (await shoot(portrait, '20-audience-picture')) saved.push('20-audience-picture');
      await previewSimRollcall(shoot, saved, wait, js).catch(e => plog('rollcall-mochi sim stopped: ' + (e && e.message)));
    } catch (e) {
      if (e?.message === 'extra shots done (' + PREVIEW_EXTRA + ')' || e?.message === 'rollcall-mochi sim done') plog(e.message);
      else { failures.push('capture sequence'); plog('shots stopped early: ' + (e && e.stack || e)); }
    }
    try { fs.writeFileSync(path.join(dir, 'shots.json'), JSON.stringify({ mark:PREVIEW_MARK, saved, failures, at:new Date().toISOString() }, null, 1)); } catch (e) { plog('shots.json: ' + e.message); }
    leave('shots done (' + saved.length + ')');
  })();
}

if (PREVIEW_31) app.on('session-created', previewGuard);
app.whenReady().then(async () => {
  plog('app ready');
  // Startup self-check: every third-party module is looked up once (nothing is loaded or contacted). A missing one is
  // said once, in plain words, instead of failing silently on every TikTok try.
  try {
    const mods = require('./core/modules');
    const missing = mods.missingModules();
    if (missing.length) {
      log('error', 'modules: MISSING ' + missing.join(', ') + ' (NODE_PATH ' + (process.env.NODE_PATH ? 'set' : 'not set') + ')');
      plog('modules: MISSING ' + missing.join(', '));
      if (!PREVIEW_31 && !TEST_RUN) dialog.showMessageBox({ type: 'error', title: PRIVATE_TITLE, message: mods.missingLine(missing), buttons: ['OK'] }).catch(() => {});
    } else log('info', 'modules: ok (' + mods.THIRD_PARTY.join(', ') + ')');
  } catch (e) { log('error', 'modules: check failed: ' + (e && e.message || e)); }
  if (PREVIEW_31) previewGuard(session.defaultSession);
  if (IS_MAC) {
    try { if (app.getLoginItemSettings().wasOpenedAtLogin) START_HIDDEN = true; } catch {}
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { role: 'appMenu' },
      { role: 'editMenu' },
      { role: 'windowMenu' },
    ]));
  }
  store = new Store({
    dir: app.getPath('userData'),
    allowPlain: TEST_RUN,
    cipher: {
      available: () => safeStorage.isEncryptionAvailable(),
      encrypt: (s) => safeStorage.encryptString(s),
      decrypt: (b) => safeStorage.decryptString(b),
    },
  });
  if (INSTALLED) { if (!store.get('deviceName')) store.set('deviceName', os.hostname().slice(0, 40)); require('./core/installed').keepOldChoices(store); }
  if (!store.get('deviceName') && !TEST_RUN) store.set('deviceName',os.hostname().slice(0,23)+' · Connected 2.9');
  if (!store.get('deviceName')) store.set('deviceName', PRIVATE_29 ? os.hostname().slice(0, 26) + ' · Show 3.1' : os.hostname().slice(0, 40));

  // The link keeps refused lookups, this LIVE's room and a pasted room in the settings file (they must survive a restart).
  // A launch restriction never writes over the host's saved recording preference.
  const recordingAllowed = SHOW_31 ? process.env.LIVE_LINK_SHOW_31_RECORD === '1' : undefined;
  const link = OFFLINE_29 || PREVIEW_31 || HARDWARE_31 ? null : new TikTokLink({ log, persist: { get: (k) => store.get(k), set: (k, v) => store.set(k, v) } });
  if (TEST_RUN && link) link.start = () => { log('info', 'test run: the TikTok link stays off'); };   // a test run never connects to TikTok
  const api = new LiveLinkApi({ baseUrl: API_BASE, apiKey: SITE.publishableKey, getToken: () => store.getToken(), userAgent: `ReactivVibe-LIVE-Link/${VERSION}`,
    fetch:(url, init) => {
      if (PREVIEW_31) return Promise.reject(new Error('preview: no network'));
      // The credentialed config may now carry a lease. Never honor a
      // redirected or cached config. Keep the other request policies intact.
      if (url.split('?')[0].endsWith('/live-link-config'))
        return globalThis.fetch(url, {...init, redirect:'error', cache:'no-store'});
      return globalThis.fetch(url, OFFLINE_29 ? {...init, redirect:'error'} : init);
    } });
  siteApi = api;
  if (OFFLINE_29 || PREVIEW_31 || HARDWARE_31) ctl = privateController(api);
  else {
    ctl = new Controller({ api, link, store, log, appVersion: VERSION, deviceName: store.get('deviceName') });
    // Recording + review clips + the "remind chat" nudge. 2.0.8: the recorder's lookups can use the host's TikTok sign-in
    // (a separate browser session on this PC), and the back-up recording can capture the stream window.
    const signIn = new TikTokSignIn({ fetch: (url, init) => tiktokSession().fetch(url, init), hasSession: hasTikTokSession, log });
    show = new ShowManager({ ctl, link, api, store, recordingAllowed, log, ffmpegPath: ffmpegPath(), fontFile: fontPath(), defaultRoot: INSTALLED ? path.join(app.getPath('videos'), 'LIVE Link Recordings') : path.join(connectedRoot,'Recordings'), signIn, capture: SHOW_31 ? null : captureDriver(), captureAudio: IS_MAC ? 'microphone' : 'system' });
    if (!show.ffmpegOk) log('warn', `recording unavailable: ffmpeg not found (${ffmpegPath()})`);
  }
  // 2.1.2: the LIVE's gifts, likes, comments, follows and shares also go to a VTuber on this computer when one is
  // listening on 127.0.0.1 (core/vtuber-link.js; nothing new for the host to set up). Attached after the controller and
  // the recorder, so their handling of every event runs first and can't be slowed or broken by it.
  // 2.2.0: the VTuber can run inside LIVE Link (the VTuber card). It has its own process; while it runs, the events
  // are handed to it inside the app, and the HTTP way stays for the desktop-shortcut VTuber.
  // Both profiles use their own authenticated account. No offline reissue
  // on wake. The controller's existing fresh config request restores access.
  const avatarAccess = new AvatarAccess(ctl, () =>
    !TEST_RUN && API_BASE === SITE.apiBase && !quitting && vtuberOn() && !!store.getToken());
  powerMonitor.on('suspend', () => avatarAccess.clear());
  powerMonitor.on('resume', () => avatarAccess.clear());
  vtHost = new VtuberHost({
    avatarAccess,
    restHosts: SHOW_31 && process.env.LIVE_LINK_SHOW_31_MELANIE3D !== '1' ? ['cat07'] : [],
    dir: vtuberDir(), dataDir: path.join(app.getPath('userData'), 'vtuber'), log: OFFLINE_29 ? () => {} : log, test: TEST_RUN, testConfig: TEST_VTUBER,
    readLook: scope => store.get('visualPreferences.v1.' + scope),
    writeLook: (scope, record) => saveBoardRecord('visualPreferences.v1.', scope, record),
    readTimer: scope => store.get('streamTimer.v1.' + scope),
    writeTimer: (scope, record, retiring) => saveBoardRecord('streamTimer.v1.', scope, record, retiring),
    spawn: (entry, env) => {
      if (PRIVATE_29) {
        if (!privateAllowed()) throw new Error('Account check required');
        closePortrait();
        portraitSession = null;
        previewKeys = {board:randomBytes(32).toString('hex'), run:randomBytes(32).toString('hex')};
        env = {VTUBER_PHONE:'0', VTUBER_HOST_CONFIG:JSON.stringify({
          dataDir:path.join(app.getPath('userData'), 'vtuber'), privatePreview:previewKeys, ports:[PREVIEW_PORT],
          test:false, windowCapture:false, privateCheck:true, returning:false, show31:SHOW_31, preview31:PREVIEW_31,
        })};
      }
      const child = utilityProcess.fork(entry, [], { env: { ...process.env, ...env }, stdio: 'ignore', serviceName: 'LIVE Link VTuber' });
      return { post: (m) => child.postMessage(m), onMessage: (fn) => child.on('message', fn), onExit: (fn) => child.on('exit', fn), kill: () => child.kill() };
    },
  });
  if (SHOW_31 && !PREVIEW_31) watchPicture();       // playtest item 93: before the listeners below, so they already see its answer
  // OBS CONTROL (Dec 10): the host's switch (Settings), off unless he turned it on. Written for the VTuber to read on
  // every start of LIVE Link, so the file always says what Settings shows (core/vtuber-host.js).
  if (!PRIVATE_29) vtHost.setObsControl(store.get('obsControl') === true);
  vtHost.on('state', () => { syncPuppetKeys(); sendVtuber(); if (updater) updater.poke(); });
  vtHost.on('front', showVtuberWindow);
  vtHost.on('look-theme', sendDesktopState);
  powerMonitor.on('suspend', () => vtHost.pauseTimer());
  let backToLink=false;
  vtHost.on('state', () => {
    const back=vtHost.running && vtHost.vt?.setup==='back';
    if(back&&!backToLink&&!quitting&&win&&!win.isDestroyed()){
      if(!TEST_RUN && win.isMinimized())win.restore();
      showWindow();
    }
    backToLink=back;
  });
  // its process ended (closed, or crashed): the window goes too, and the card offers "Open VTuber" again
  vtHost.on('exit', () => {
    if (PRIVATE_29) {
      previewKeys = null;
      closePortrait();
      portraitSession?.closeAllConnections().catch(() => {});
      portraitSession = null;
    }
    if (vtWin && !vtWin.isDestroyed()) destroyVtWin(vtWin);
    sendVtuber();
  });
  // PHONE LINK: the phone's messages go to the VTuber's process as they come (never decoded, logged or kept here). A
  // test run never runs adb: it connects only to a pretend phone it names (LIVE_LINK_PHONE_PORTS = "track,video").
  {
    const testPorts = TEST_RUN ? String(process.env.LIVE_LINK_PHONE_PORTS || '').split(',').map(Number).filter((n) => n > 1024 && n !== 8791 && n !== 4455) : [];
    // 2.6.0: the adb LIVE Link carries (Windows), else the usual places (core/adb-path.js); a saved adbPath still wins.
    // Only a path is worked out here: adb itself runs only while the host has "Use phone" switched on.
    const found = findAdb({ packaged: app.isPackaged, resourcesPath: process.resourcesPath, devRoot: path.join(__dirname, '..'), home: app.getPath('home'), localAppData: process.env.LOCALAPPDATA });
    const adbPath = !PRIVATE_29 && typeof store.get('adbPath') === 'string' && store.get('adbPath') ? store.get('adbPath') : found.path;
    phone = new PhoneLink({
      log, adbPath, sink: (ch, buf) => { if (vtHost) vtHost.phone(ch, buf); }, onChange: sendPhone,
      slowWatch: require('./core/phone-rate').watch(),
      ...(PRIVATE_29 ? { ...SHOW_PHONE_PORTS, exec: privatePhoneExec, ask: createAdbAsk() } : {}),
      ...(TEST_RUN ? { adb: false, ...(testPorts.length === 2 ? { trackPort: testPorts[0], videoPort: testPorts[1] } : {}) } : {}),
    });
    // 2.6.0: the phone's start messages reach a VTuber that was still starting (core/phone-heal.js); runs only while
    // the phone is switched on, and asks the VTuber only while the phone is connected
    phoneHeal = createPhoneHeal({ phone, host: vtHost, log,
      ...(PRIVATE_29 ? { privateRelay: port => port === PREVIEW_PORT && privateAllowed() &&
        vtHost.vt?.delivery?.privatePreview === true ? { hello:vtHost.vt.privatePhoneHello,
          needsVideo:vtHost.vt.privatePhoneNeedsVideo } : null } : {}) });
    if (SHOW_31 && !PREVIEW_31 && !TEST_RUN && process.platform === 'win32' && phone.useAdb) {
      require('./core/phone-owner').watchPhoneOwner({
        phone, appData: app.getPath('appData'),
        pause() {
          if (quitting || !phone.on_) return;
          phoneOwnerNote = 'Phone paused. Turn off Phone Link in the other LIVE Link, then choose Reconnect phone in Troubleshoot.';
          phoneHeal.stop();
          phone.stop();
          log('warn', 'Phone paused: three drops coincided with connections from the installed LIVE Link.');
          notify('Two LIVE Link apps are using the phone', phoneOwnerNote);
        },
      });
    }
    let vtWasRunning = false;
    phone.setObsPort(!PRIVATE_29 && vtHost.running ? vtHost.port : 0);
    vtHost.on('state', () => {
      const r = vtHost.running;
      if (PRIVATE_29) {
        const trusted = r && vtHost.port === PREVIEW_PORT && privateAllowed() &&
          vtHost.vt?.delivery?.privatePreview === true;
        // Unknown / older host state must always leave the existing stream available.
        phone.setVideoNeeded(!trusted || vtHost.vt.privatePhonePicture !== false);
      }
      if (r && !vtWasRunning) { try { phone.replay(); } catch {} }
      vtWasRunning = r;
      phone.setObsPort(!PRIVATE_29 && r ? vtHost.port : 0);
    });
    vtHost.on('exit', () => { if (PRIVATE_29) phone.setVideoNeeded(true); phone.setHandsNeeded(true); phone.setObsPort(0); });
    vtHost.on('phone-hands', needed => phone.setHandsNeeded(needed));
    // the OBS helper's Copy button: the camera page's address onto the clipboard. (That is all: OBS itself is never touched.)
    ipcMain.handle('phone:copy-obs', () => {
      if (PRIVATE_29) return false;
      const obs = phone.card().obs;
      if (!obs || !obs.url) return false;
      try { clipboard.writeText(obs.url); return true; } catch { return false; }
    });
    vtHost.on('phone-ask', () => { try { phone.keyframe(); } catch {} });
    ipcMain.handle('phone:get', () => phone.card());
    // Host-only display diagnostics. Keep distinct from recorder/attendance.
    // Neither a missing response nor an explicitly private look is an opt-in.
    if (SHOW_31) ipcMain.handle('private-board-guests',event=>{
      try {
        if(TEST_RUN||PREVIEW_31||HARDWARE_31||quitting||!privateReview?.trusted(event))return null;
        if(!ctl?.viewerRoom?.())return {state:'idle'};
        const raw=vtuber?.audience?.snapshot?.();
        if(!raw)return {state:'disabled'};
        const count=n=>Number.isSafeInteger(n)&&n>=0&&n<1000000?n:0;
        // Walk-ins (anything said or done) need no website, so the stage is open even with the lookup off.
        const walk=raw.walkIns===undefined?{}:{walkIns:count(raw.walkIns)};
        if(!raw.enabled)return raw.walkIns===undefined?{state:'disabled'}:{state:raw.paused?'paused':'walk',...walk,capacity:count(raw.capacity),...(raw.line===undefined?{}:{line:count(raw.line)})};
        const batch=raw.lastBatch;
        const issue=['rate limited','waiting for LIVE heartbeat','endpoint unavailable','account refused','unexpected response','unreachable'].includes(raw.issue)?raw.issue:'';
        return {state:raw.paused?'paused':'room',issue,seated:count(raw.seated),...walk,waiting:count(raw.waiting),...(raw.line===undefined?{}:{line:count(raw.line)}),
          capacity:count(raw.capacity),refreshing:count(raw.refreshing),wait:count(Math.ceil(raw.retryInMs/1000)),
          last:batch?{requested:count(batch.requested),eligible:count(batch.eligible),unavailable:count(batch.unavailable),
            invalid:count(batch.invalid),ambiguous:count(batch.ambiguous)}:null};
      } catch {return null;}
    });
    // Host desk only. "Check my show", the PC line: only when the host presses the key. Local Windows counters and program
    // names; the website, OBS and the show are not touched (core/pc-check.js).
    if (SHOW_31 && !PREVIEW_31) {
      const pcCheck = require('./core/pc-check').createPcCheck({ mine: () => app.getAppMetrics().map(m => m.pid) });
      const fromDesk = event => {
        const page = vtWin && !vtWin.isDestroyed() && vtWin.webContents;
        return !quitting && !!page && !page.isDestroyed() && event.sender === page && !!event.senderFrame && event.senderFrame === page.mainFrame &&
          (HARDWARE_31 || privateReview?.trusted(event) === true);
      };
      ipcMain.on('private-board-app', event => { try { if (fromDesk(event)) showWindow(); } catch {} });      // its key "Open LIVE Link"
      ipcMain.handle('private-board-pc', async event => {
        try {
          if (!fromDesk(event)) return null;
          const s = show?.getState() || {};
          const room = s.storage?.freeBytes >= 0 && Number.isFinite(s.storage?.freeBytes) ? Math.floor(s.storage.freeBytes / 1024 ** 3) : null;
          return { pc: await pcCheck(), freezes: freezes.recent(), freeGb: room };      // whole GB on the recording drive, never its path
        } catch { return null; }
      });
    }
    // Host desk only. Never return show state, paths, capture details or clip titles.
    if (SHOW_31) ipcMain.handle('private-board-recorder', event => {
      try {
        if (quitting) return null;
        // Preview has no review context. Apply the same top-frame check before returning a constant.
        if (PREVIEW_31 || HARDWARE_31) {
          const page = vtWin && !vtWin.isDestroyed() && vtWin.webContents;
          if (!page || !previewKeys || page.isDestroyed() || event.sender !== page ||
              page.session !== vtSession || !event.senderFrame || event.senderFrame !== page.mainFrame ||
              event.senderFrame.url.split('#')[0] !== boardUrl(PREVIEW_PORT) ||
              page.getURL().split('#')[0] !== boardUrl(PREVIEW_PORT)) return null;
        } else if (!privateReview?.trusted(event)) return null;
        if (HARDWARE_31) return {state:'hardware',clips:'off'};
        if (PREVIEW_31) return { state:'preview', clips:'off' };
        if (!show) return null;
        const s = show.getState(), r = s.recording || {};
        const age = Date.now() - r.lastWriteAt;
        // Match the actual direct recorder and listener, without sending any
        // account or room fields across the board boundary. A normal offline
        // result means we're watching. Idle/error does not.
        const c = s.directOnly ? show.ctl.getState() : null;
        const connection = !s.directOnly ? null : c?.dryRun ? 'test' :
          c?.paused ? 'paused' : c?.enabled === false ? 'disabled' :
          !show._pairedHost() ? 'account' : !show.link.running ? 'disconnected' :
          c.tiktok?.status === 'connecting' ? 'connecting' :
          c.tiktok?.status === 'reconnecting' ? 'reconnecting' :
          !['offline','live'].includes(c.tiktok?.status) ? 'disconnected' : null;
        // Direct video can keep arriving through a temporary chat reconnect.
        const drive = ({ low:'spaceLow', folder:'spaceFolder', unknown:'spaceUnknown' })[s.storage?.destination];
        const state = s.recordingAllowed === false ? 'blocked' : !s.enabled ? 'off' :
          s.hostStopped ? 'stopped' : !s.ffmpegOk || r.failure || r.error ? 'failed' :
          show.recorder?.isStopping ? 'closing' :
          r.awaitingGrowth ? 'stalled' : r.recording ? !(r.bytes > 0) ? 'empty' :
            !r.video || !(age >= 0 && age <= 15000) ? 'stalled' : 'writing' :
          connection || (s.live ? 'waiting' : drive || 'armed');
        const clips = !s.clipsOn ? 'off' : s.clips?.phase === 'send' || s.clips?.phase === 'full' ? 'saved' :
          ['clip','reviews'].includes(s.clips?.phase) ? 'processing' :
          s.lastClips?.clipAccess ? 'access' : s.lastClips?.diskLow ? 'disk' :
          s.lastClips?.waitingSend > 0 && !s.lastClips.failed && !s.lastClips.submissionHolds ? 'waitingSend' : (s.lastClips?.submissionHolds || s.lastClips?.failed > 0) ? 'failed' : s.lastClips?.notRecorded ? 'missed' :
          s.otherClipsPending || s.waitingEnd > 0 ? 'pending' : s.lastClips?.pending && s.lastClips.sent > 0 && s.lastClips.sent === s.lastClips.total ? 'checking' :
          s.lastClips?.pending ? 'pending' : s.busy ? 'busy' :
          s.lastClips?.sent > 0 ? 'sent' : 'armed';
        // Counts only; no artist names, room or recording identifiers.
        const gaps = s.directOnly && s.clipsOn && clips !== 'processing' && s.lastClips?.withGaps;
        return { state, clips, ...(state === 'failed' && r.error === 'disk_full' ? {reason:'disk'} : {}), ...(Number.isSafeInteger(gaps) && gaps > 0 && gaps <= s.lastClips.sent ? {withGaps:gaps} : {}),
          ...(state === 'writing' && Number.isSafeInteger(r.recoveries) && r.recoveries > 0
          ? {recoveries:r.recoveries} : {}), ...(s.clipsOn && Number.isSafeInteger(s.waitingEnd) && s.waitingEnd>0
          ? {waitingEnd:s.waitingEnd} : {}) };
      } catch { return null; }
    });
    if (PRIVATE_29) ipcMain.handle('private-board-phone', privateBoardPhone);
    if (SHOW_31 && PRIVATE_29) ipcMain.on('restore-audience-picture', restoreAudiencePicture);
    ipcMain.handle('phone:toggle', () => {
      if (PREVIEW_31 || (PRIVATE_29 && !phone.on_ && !privateAllowed())) return phone.card();   // preview: no ADB, no phone
      phoneOwnerNote = ''; // An explicit tray choice supersedes any earlier contention pause.
      if (phone.on_) { phone.stop(); phoneHeal.stop(); store.set('phoneOn', false); }
      else if (!TEST_RUN || testPorts.length === 2) { phone.start(); phoneHeal.start(); phoneAdbUsed = phoneAdbUsed || !TEST_RUN; store.set('phoneOn', true); }
      return phone.card();
    });
    if (!PRIVATE_29 && store.get('phoneOn') === true && (!TEST_RUN || testPorts.length === 2)) { phone.start(); phoneHeal.start(); phoneAdbUsed = !TEST_RUN; }
  }
  ipcMain.handle('vtuber:get', () => vtuberCardNow());
  ipcMain.handle('vtuber:open', () => openVtuber());
  ipcMain.handle('vtuber:setup', (_event, op) =>
    ['setup','fit','launch','returning','restore'].includes(op) ? openVtuber(op) : vtuberCardNow());
  ipcMain.handle('vtuber:close', () => closeVtuber());
  // Keep the entire LIVE graph and its IPC routes out of this profile, including
  // resume-on-pair, delayed clip recovery and automatic room attendance.
  plog('graph built: opening the reduced window');
  if (OFFLINE_29 || PREVIEW_31 || HARDWARE_31) return startPrivateWindow();
  // Show 3.1: the desk's own services, then the whole Connected LIVE graph below (nothing is skipped).
  if (SHOW_31) privateServices(true);
  const testHttpPort = TEST_RUN ? Number(process.env.LIVE_LINK_VTUBER_HTTP_PORT) || 0 : 0;
  // V8: the VTuber in the app takes every message the same way; `v` says which contract its files speak
  const vtDirect = (ev) => vtHost.event(ev);
  Object.defineProperty(vtDirect, 'v', { get: () => (vtHost ? vtHost.wire : 1) });
  Object.defineProperty(vtDirect, 'audience', { get: () => !!vtHost?.audienceWire });
  vtDirect.combo = true;   // this picture draws a gift combo while it grows
  const {mochiAttendance}=require('./core/mochi-attendance');
  const viewerRoom = () => TEST_RUN ? null : ctl.viewerRoom();
  const retainedRoom=()=>TEST_RUN?null:ctl.viewerRoom(true);
  // This private developer checkout defaults to the new website adapters.
  // Packaging still requires explicit site flags. Test mode cannot submit.
  const creatorFlag=key=>!TEST_RUN&&(SHOW_31?SHOW_FLAGS[key]==='1'&&SITE.features?.[key]!==false:
    (SITE.features?.[key]===true||(!app.isPackaged&&SITE.features?.[key]!==false)));
  if(SHOW_31)log('info','Show 3.1 switches: Mochi attendance '+(creatorFlag('mochiXP')?'ON (real XP)':'off')+', Mochi looks '+(creatorFlag('mochiLooks')?'ON':'off')+'.');
  const automatic=creatorFlag('mochiXP');
  const mochiXP=mochiAttendance(api,automatic,viewerRoom,{
    created:(id,uid)=>{
      if(SHOW_31&&id===viewerRoom()&&creatorFlag('mochiLooks'))vtuber?.audience?.wardrobeReady(id,uid);
    },
    arrival:(id,uid,songs)=>{
      if(!SHOW_31||id!==viewerRoom())return;
      // An accepted movement is only a hint to reread the queue. Never
      // apply titles, viewer IDs or ranks from an overlay to desk rows.
      if(Array.isArray(songs)&&songs.some(s=>Number.isSafeInteger(s?.from)&&Number.isSafeInteger(s.to)&&
        s.to>0&&s.from>s.to&&s.from<=1000000))privateReview?.queueChanged?.();
      if(creatorFlag('mochiLooks'))vtuber?.audience?.queueArrival(id,uid,songs);
    },
    retainedRoom,log,
    post:summary=>{
      // This travels only to the two private host windows. The OBS browser
      // source and its websocket never see a linked count or list.
      if(vtHost.running)vtHost.event({v:2,type:'attendance',...summary});
      if(lastState){
        lastState={...lastState,attendance:summary};
        sendDesktopState();
      }
    }
  });
  let tallyHost=false;
  vtHost.on('state',()=>{
    if(vtHost.running&&!tallyHost)mochiXP?.publish();
    tallyHost=vtHost.running;
  });
  vtHost.on('exit',()=>{tallyHost=false;});
  vtuber = new VtuberLink({
    attendance:mochiXP,viewerRoom,retainedRoom,
    // Distinguish a temporarily silent picture from an intentionally closed
    // show. The process object stays local and never enters an event.
    giftOwner:()=>vtHost.isOn?vtHost.child:null,
    overlayReady:()=>vtHost.isOn&&!vtHost.vt?.avatar?.silent,
    lookupViewers: mochiLookup(api,creatorFlag('mochiLooks'),viewerRoom),
    walkIn: true,   // the first thing anybody does here seats a starter Mochi. Local only: the website is not asked. false = off
    log, direct: () => (vtHost && vtHost.running ? vtDirect : null), onChange: () => { syncPuppetKeys(); if (showFeed && vtuber && vtuber.canControl) showFeed.nudge(); },
    // a test run never asks the real VTuber's place (8791) on this computer: HTTP only to a place the test names
    ...(TEST_RUN ? (testHttpPort && testHttpPort !== 8791 ? { port: testHttpPort } : { http: false }) : {}),
  });
  // V9 compatibility only. Automatic attendance ignores start requests.
  // Older VTuber windows can ask ({ t: 'request', req: 'rollcall-start' }) ->
  // core/rollcall.js runs it with the site (device token) and the board's events go back to the VTuber (sendRoll). The
  // TikTok chat feeds it (check-ins, and link codes at any time during a LIVE). A test run's site is its local stand-in.
  // Scope changes invalidate pending replies even when the host exits Test
  // mode in the very same room. Keep pending check-ins during a reconnect
  // only while the original host, device and room are still selected.
  let viewerSession = null, testing = !!store.get('dryRun');
  function syncViewerSession(s) {
    if (TEST_RUN) return;
    const room = ctl.viewerRoom(true);
    const host = ctl.cfg?.host_id || null;
    const changedMode = testing !== !!s.dryRun;
    testing = !!s.dryRun;
    const same = viewerSession && viewerSession.room === room && viewerSession.host === host &&
      viewerSession.device === s.deviceId && viewerSession.username === s.tiktokUsername;
    if (!changedMode && (same || (!room && !viewerSession))) return;
    const switchedInPlace = viewerSession && viewerSession.room === link.state.roomId;
    viewerSession = room ? { room, host, device: s.deviceId, username: s.tiktokUsername } : null;
    rollcall?.syncRoom();
    // A candidate request or delayed retry must never carry another room's
    // commenters, including people seen while the host was in Test mode.
    songNext?.stop();
    songNext = voteForRoom(viewerSession);
    // VtuberLink already handles disconnect and roomChanged. Test mode or
    // device ownership can change without a single new TikTok event.
    if (changedMode || switchedInPlace || (!room && vtuber.audience.paused)) {
      vtuber.resetViewerSession();
    }
    if (viewerRoom()) mochiXP?.state(link.state);
  }
  rollcall = createRollCall({
    api: (fn, body) => api.device(fn, body), send: (kind, fields) => vtuber.sendRoll(kind, fields),
    roomKey: () => viewerSession,
    testing: () => testing,automatic,everyone: true,   // walk-ins without an account are on the board too
    seated: () => vtuber.audience.who(), self: handle => !!handle && String(handle).replace(/^@/, '').toLowerCase() === link.username,
    verified: uid => { if (retainedRoom()) { mochiXP?.linked(uid); vtuber.audience.verify(uid); } },
    // SHOW FIX 6 kept (ROLLCALL-MOCHI 12-18): the paired, approved, non-Test room of THIS host, held through a reconnect
    // blip (retainedRoom = ctl.viewerRoom(true)): a blip at zero no longer ends the roll call "did not finish", a press
    // during one no longer says "go LIVE"; Test mode / another host / an ended LIVE still give null (no site call).
    live: () => !!retainedRoom(), log,
  });
  // (freeze class: a throw here is logged and dropped; it never reaches the VTuber host's message handler or the app)
  // DEC 9 VOTES: the song-next vote asks for the free songs of the artists in the LIVE, then moves chat's pick (core/song-next.js)
  function voteForRoom(session) {
    const live = () => !!session && session === viewerSession && !!viewerRoom();
    return createSongNext({
      api: (fn, body) => live() ? api.device(fn, body) : { http: 409, body: { error: 'not_live' } },
      send: fields => vtuber.sendSongNext(fields), live, log,
      names: list => showFeed ? showFeed.names.choices(list) : list.map(c => ({ ...c, artist: 'An artist' })),
    });
  }
  songNext = voteForRoom(viewerSession);
  // (ROLLCALL-MOCHI 12-18: one line again, so test/rollcall.test.js can run it; with automatic attendance the
  //  board runs on this computer, no site call; a throw is logged with its reason and dropped, the next press is heard)
  vtHost.on('request', (req) => { try { if (req === 'rollcall-start') rollcall.start(); else if (typeof req === 'string' && req.startsWith('rollcall-start-')) { const secs = rollcallLength(req); if (secs !== null) rollcall.start({ seconds: secs }); } } catch (e) { log('warn', `Roll call: the VTuber's request failed (${e && e.message || e})`); } });
  // The host's list on the desk: one viewer's Mochi off for the rest of this LIVE, or back. Local only.
  vtHost.on('request', (req, arg) => { try { if (req === 'viewer-hide') vtuber.audience.hide(arg?.uid); else if (req === 'viewer-show') vtuber.audience.unhide(arg?.uid); } catch {} });
  // A fight or music retry asks only for the current local show snapshot.
  // No queue operation or extra site polling.
  let lastShowRefresh=-Infinity;
  vtHost.on('request', req=>{
    if(req!=='show-refresh' || !showFeed || Date.now()-lastShowRefresh<500)return;
    lastShowRefresh=Date.now(); showFeed.nudge();
  });
  vtHost.on('request', (req, arg) => { try { if (req === 'songnext-candidates') songNext.candidates(arg).catch(() => {}); else if (req === 'songnext-move') songNext.move(arg).catch(() => {}); } catch (e) { log('warn', `Song vote: the VTuber's request failed (${e && e.message || e})`); } });
  link.on('comment', (c) => { try { rollcall.comment({ handle: c && c.handle, userId: c && c.userId, name: c && c.name, text: c && c.text }); } catch {} });
  link.on('comment', (c) => { try { if (viewerRoom() && !matchLinkCode(c?.text)) songNext.comment({ userId: c?.userId }); } catch {} });
  // V8: the show state for the Mask (the song on air, its cover, the hype rank, the host's grade). It reads the site's
  // public tables with the publishable key, and only while a VTuber that wants it is listening.
  // 2.3.1: the song on air is read from the site's own table for the host this computer is paired to (host_id in the
  // site's live-link-config answer), with or without a TikTok LIVE. A controller change requests a fresh read.
  // A test run reads its local stand-in for the site (LIVE_LINK_API on 127.0.0.1), never the real one.
  let restBase = '';
  try { restBase = new URL(API_BASE).origin + '/rest/v1/'; } catch { restBase = ''; }
  showFeed = new ShowFeed({ restBase, apiKey: SITE.publishableKey, coverHosts: coverHosts(SITE.apiBase), log,
    send: (m) => vtuber.sendShow(m), wanted: () => vtuber.canControl, hostId: () => (ctl && ctl.cfg && ctl.cfg.host_id) || null,
    siteOffset: () => ctl?.clockOffset || 0,
    playbackPending:(host,id,at)=>privateReview?.playbackPending?.(host,id,at)===true,
    // A local host must opt in. Direct, authenticated room only. The
    // disconnected private fitting returns before this code is reached.
    // Where the website link stands, for the two private host windows only: a short code, a card kind and a time.
    siteLink: line => { if (vtHost?.running) vtHost.event({ v:2, type:'site-link', ...line }); },
    // The recorder: an artist's clip ends after the verdict cards of their own song.
    onCard: c => show?.noteCard(c), onAirSong: id => show?.noteOnAir(id),
    moments:true, momentSession:()=>vtHost?.running&&vtHost.vt?.on&&
      vtHost.vt.audienceCards===true&&viewerSession?.room===viewerRoom()?viewerSession:null,
    // The native hosts also use the Show board before TikTok connects.
    mask: () => !vtHost?.running || ['mask','cat07','hatter15'].includes(vtHost.vt?.character),
    onPlausible: () => syncPuppetKeys() });
  // The host's own boost video from the website: a ready copy on this computer, looked for once a host is connected.
  if (restBase && vtHost?.dataDir) try {
    hostBoost = require(path.join(vtuberDir(), 'host-boost-video.js')).createHostBoostVideo({ dir: path.join(vtHost.dataDir, 'boost'), ffmpeg: ffmpegPath,
      get: q => showFeed._get(q), hostId: () => ctl?.cfg?.host_id || null, siteHost: () => coverHosts(SITE.apiBase)[0] || '', log });
    setInterval(() => { if (vtHost?.running) hostBoost.poke(); }, 5000).unref();
    app.once('will-quit', () => hostBoost.stop());
  } catch { log('warn', 'Your boost video could not be prepared.'); }
  // The name on an artist's clip: the same safe lookup as the cards, never the account name.
  if (show) show.jobs.artistName = async (song) => (await showFeed.names.look({ songs: [song] })).song(song)?.artist || '';
  // V8: the puppet keys. A test run never takes a real key from this computer.
  puppetKeys = new PuppetKeys({
    keys: store.get('puppetKeys'), enabled: store.get('puppetKeysOn') !== false, log, onChange: () => sendVtuber(),
    send: (action, name) => vtuber.sendControl(action, name),
    register: TEST_RUN ? () => true : (acc, fn) => globalShortcut.register(acc, fn),
    unregister: TEST_RUN ? () => {} : (acc) => globalShortcut.unregister(acc),
  });
  ipcMain.handle('puppet:setKey', (_e, id, key) => {
    const r = setPuppetKey(puppetKeys.keys, String(id), String(key));
    if (r.ok) { store.set('puppetKeys', r.keys); puppetKeys.setKeys(r.keys); vtCardKey = ''; sendVtuber(); }
    return { ...r, puppet: puppetNow() };
  });
  ipcMain.handle('puppet:preset', (_e, which) => {
    const keys = which === 'streamdeck' ? { ...STREAM_DECK_KEYS } : { ...PUPPET_DEFAULT_KEYS };
    store.set('puppetKeys', keys); puppetKeys.setKeys(keys); sendVtuber();
    return { ok: true, puppet: puppetNow() };
  });
  ipcMain.handle('puppet:setEnabled', (_e, on) => {
    store.set('puppetKeysOn', !!on); puppetKeys.setEnabled(!!on); sendVtuber();
    return { ok: true, puppet: puppetNow() };
  });
  const testFeed = TEST_RUN && Number(process.env.LIVE_LINK_TEST_FEED) > 0;
  if (!testFeed) vtuber.attach(link);
  // Test runs only: a pretend TikTok LIVE for the VTuber (made-up viewers; the real TikTok link, the site's taps and
  // gifts, and the recorder never see it). LIVE_LINK_TEST_FEED = gifts a second.
  // (the pretend LIVE takes the place of the real link, whose 'not live' would switch it off again)
  if (testFeed) {
    const feed = new EventEmitter(), perSec = Math.min(40, Number(process.env.LIVE_LINK_TEST_FEED));
    feed.state = { status: 'idle' };
    vtuber.attach(feed);
    let n = 0;
    setTimeout(() => {
      feed.emit('state', { status: 'live' });
      setInterval(() => {
        const at = Date.now();
        for (let i = 0; i < perSec; i++) { n++; feed.emit('giftEnd', { key: 's:' + n, name: n % 9 === 0 ? 'Galaxy' : 'Rose', coins: n % 9 === 0 ? 1000 : 1, count: 1 + (n % 3), userName: 'Viewer ' + (n % 50), at }); }
        feed.emit('like', { count: 15, name: 'Viewer ' + (n % 50) });
        if (n % 2 === 0) feed.emit('comment', { name: 'Viewer ' + (n % 50), text: 'test comment ' + n, at });
        if (n % 5 === 0) feed.emit('follow', { name: 'Viewer ' + n, userId: 'u' + n, at });
        if (n % 7 === 0) feed.emit('share', { name: 'Viewer ' + (n % 50), at });
      }, 1000).unref();
      setInterval(() => log('info', `test feed: ${JSON.stringify(vtuber.stats)}`), 30000).unref();
    }, 3000).unref();
  }
  show.refreshSignIn().then((on) => { if (on) log('info', 'TikTok sign-in: a saved sign-in is present'); });
  ipcMain.handle('tiktok:signin', () => openTikTokSignIn());
  ipcMain.handle('tiktok:signout', () => signOutTikTok());
  ipcMain.handle('tiktok:get', async () => ({ signedIn: await show.refreshSignIn(), available: true }));
  ipcMain.handle('capture:sources', () => show.captureSources());
  ipcMain.handle('show:captureNow', () => show.captureNow());
  show.on('state', (st) => {
    ctl.setSignedIn(st.signInAvailable ? !!st.signedIn : null);   // 2.1.0
    syncMomentKey(!!(st.recording && st.recording.recording));
    if (win && !win.isDestroyed()) win.webContents.send('show', { ...st, momentKey: momentKey(), momentKeyOk });
  });
  show.on('momentsMade', (x) => notify('Moment clips ready', `${x.made} "Clip that" moment${x.made === 1 ? ' is' : 's are'} ready to post. Click to open the folder.`, () => { if (x.outDir) shell.openPath(x.outDir); }));
  // In direct mode the first confirmed failure alerts immediately. No focus change.
  show.on('recordingFailed', (f) => {
    if (SHOW_31) {
      alertHost('recording', f.reason === 'recording_disk_full' ? 'Not recording: less than 2 GB free on the recordings drive. Free some space or pick another folder.'
        : 'TikTok LIVE is not saving. Check Recording in LIVE Link.');
      return;
    }
    notify('Not recording your LIVE', `${f.text}. LIVE Link keeps trying; open it for details.`, showWindow);
    alertHost('recording', f.text);
  });
  show.on('nudge', () => notify('Remind chat to tap', 'Nobody has tapped for 2 minutes. Tell chat: tapping the screen fills the hype bar.'));
  // One pop-up when everything after the LIVE is done: the clips, the moments, the full-show file.
  show.on('safeToClose', (x) => {
    const c = x.clips;
    const parts = [];
    if (c && c.sent) parts.push(`${c.sent} review clip${c.sent === 1 ? '' : 's'} sent`);
    if (c?.withGaps) parts.push(c.withGaps+' sent with missing footage. Check Recordings.');
    if (c?.submissionHolds) parts.push('Check the original song in Recordings. Retrying cannot override a submission mismatch.');
    else if (c && c.failed) parts.push(`${c.failed} didn't send (Recordings > Make & send clips)`);
    if (c?.waitingEnd) parts.push('Finish '+c.waitingEnd+' open review'+(c.waitingEnd===1?'':'s')+' on the website. If needed, retry in Recordings > Make & send clips.');
    else if (c?.diskLow) parts.push('Not enough free disk space to make the clips. Free some space on the recordings drive.');
    else if (c?.waitingSend) parts.push('Waiting to send: '+c.waitingSend+' clip'+(c.waitingSend===1?' is':'s are')+' saved on this PC. LIVE Link tries again by itself while it is open.');
    else if (c && c.pending) parts.push('Clip delivery still pending. Check Recordings.');
    if (c && c.notRecorded) parts.push('Missing footage for some reviews. Check Recordings.');
    if (x.fullShow) parts.push('full show saved');
    if (c?.clipAccess) parts.push('Check pairing and artist clip access before retrying.');
    if (x.otherClipsPending) parts.push('Other recordings need attention. Check Recordings.');
    const reviewNeeded = x.otherClipsPending || !c || !!(c.failed || c.pending || c.notRecorded || c.withGaps);
    if (!c) parts.push('Delivery status unavailable. Open Recordings to check.');
    notify(reviewNeeded ? 'Review clips need attention' : 'Clip processing complete',
      parts.join(' · ') + (reviewNeeded ? '' : (parts.length ? '. ' : '') + 'You can close LIVE Link.'),
      x.fullShow ? () => shell.openPath(x.dir) : undefined);
  });
  show.on('state', () => { if (updater) updater.poke(); updateTray(lastState); });

  // In-app updates: downloaded in the background when no LIVE/recording/clips are running, installed on "Restart to update".
  updater = new Updater({ dir: path.join(app.getPath('userData'), 'updates'), appVersion: VERSION, appPath: process.execPath, log, busy: updateBusy });
  if (!INSTALLED) {   // a copy started from a folder never replaces itself
    updater.offer = () => {};
    updater.tryDownload = async () => false;
    updater.install = async () => ({ok:false,error:'Local candidate'});
  }
  updater.on('state', (u) => { if (win && !win.isDestroyed()) win.webContents.send('updater', u); });
  // 2.0.8: one pop-up per new version (ever, not per app run), on top of the big banner in the window.
  updater.on('newVersion', ({ version }) => {
    if (store.get('updateNotifiedVersion') === version) return;
    store.set('updateNotifiedVersion', version);
    log('info', `update ${version} is out`);
    notify(`Update LIVE Link: ${version} is ready`, 'Open LIVE Link and click "Restart to update". It never installs during a LIVE, a recording or while clips are made.', showWindow);
  });
  ipcMain.handle('updater:get', () => updater.getState());
  ipcMain.handle('updater:check', async () => { const u = await ctl.checkForUpdate(); updater.offer(u); if (updater.state.status === 'error') updater.tryDownload(); return { update: u, updater: updater.getState() }; });
  ipcMain.handle('updater:retry', () => { updater.tryDownload(); return updater.getState(); });
  ipcMain.handle('updater:install', async () => {
    const r = await updater.install();
    if (r.ok) { log('info', `installing update ${updater.state.version}`); forceQuit = true; setTimeout(() => app.quit(), 300); }
    return r;
  });
  // 2.1.0: quiet auto-update on an idle computer (see shouldAutoInstall): installs and opens LIVE Link again.
  setInterval(async () => {
    if (quitting || !updater) return;
    const st = lastState || {};
    const tk = st.tiktok || {};
    let idleSeconds = 0;
    try { idleSeconds = powerMonitor.getSystemIdleTime(); } catch {}
    const d = shouldAutoInstall({
      enabled: INSTALLED && store.get('autoUpdate') !== false, status: updater.state.status, readyAt: updater.state.readyAt,
      busy: updateBusy('install'), live: !!st.connected || tk.status === 'live',
      lastLiveEndedAt: st.lastSession && st.lastSession.endedAt, nextShowAt: st.nextShowAt, idleSeconds,
    });
    if (!d.ok) return;
    log('info', `auto-update: installing ${updater.state.version} (idle ${Math.round(idleSeconds / 60)} min, nothing running)`);
    const r = await updater.install({ relaunch: true });
    if (r.ok) { forceQuit = true; setTimeout(() => app.quit(), 300); }
    else log('warn', `auto-update: install did not start (${r.error})`);
  }, 2 * 60000).unref();

  // Pre-show reminder. nextShowAt is corrected for a moving PC clock offset.
  // Use it for the local countdown, but use the original scheduled time for identity.
  const preShowMinute = at => Math.round(at / 60000);
  const preShowBusy = st => !!(link?.state?.status === 'live' || ctl.session ||
    st.tiktok?.status === 'live' || st.connected || st.lost || st.siteLive);
  const preShowSlot = at => {
    const scheduled = Date.parse(ctl.cfg?.next_show_at || '');
    return preShowMinute(Number.isFinite(scheduled) ? scheduled : at);
  };
  setInterval(() => {
    const st = lastState || {};
    const at = st.nextShowAt;
    if (!Number.isFinite(at) || st.phase !== 'ready' || quitting) return;
    const now = Date.now();
    if (now < at - 10 * 60000 || now > at + 5 * 60000) return;
    const slot = preShowSlot(at);
    const previous = store.get('preshowFor');
    // Older builds stored local milliseconds. Respect an already displayed reminder.
    if (previous === slot || (Number.isFinite(previous) && Math.abs(previous - at) < 30000)) return;
    // Consume a live slot too, so a drop or reconnect cannot resurrect the alert.
    store.set('preshowFor', slot);
    if (preShowBusy(st)) {
      log('info', 'pre-show check suppressed: LIVE or reconnect in progress');
      return;
    }
    log('info', `pre-show check: scheduled window reached offline, show at ${new Date(at).toISOString()}`);
    showWindow();
    if (win && !win.isDestroyed()) win.webContents.send('preshow', { at });
    const mins = Math.max(0, Math.round((at - now) / 60000));
    notify(mins ? `Your show starts in ${mins} min` : 'Your show is starting', 'LIVE Link has a quick 3-step check for you: TikTok sign-in, recording, update.', () => {
      const current = lastState;
      if (quitting || current?.phase !== 'ready' || preShowBusy(current) ||
          !Number.isFinite(current.nextShowAt) || preShowSlot(current.nextShowAt) !== slot ||
          Date.now() > current.nextShowAt + 5 * 60000) return;
      showWindow();
    });
  }, 30000).unref();
  ipcMain.handle('show:makeFullShow', (_e, dir) => show.makeFullShow(String(dir || '')));
  ipcMain.handle('show:openFullShow', (_e, dir) => {
    const f = show.fullShowFile(String(dir || ''));
    if (f && fs.existsSync(f)) { shell.showItemInFolder(f); return true; }
    return false;
  });
  show.on('storageReminder', (x) => notify('Time to clear old recordings', `Your LIVE recordings use ${(x.totalBytes / 1024 ** 3).toFixed(0)} GB. Open LIVE Link > Recordings to delete the ones you don't need.`));

  ctl.on('sessionEnded', (x) => {
    dropNotified = false;
    if (dropTimer) { clearTimeout(dropTimer); dropTimer = null; }   // the next LIVE gets its "Connected" pop-up
    if (quitting) return;
    flushPendingEnd();
    const show = () => {
      if (quitting) return;
      const st = ctl.getState();
      // The last pushes (and any backlog) land after the session closes: use the kept summary's count when it's this one.
      const kept = st.lastSession && st.lastSession.startedAt === x.startedAt ? st.lastSession : x;
      const title = x.reason === 'disconnected' ? 'LIVE Link paused' : x.reason === 'stopped' ? 'LIVE Link stopped watching' : 'Your LIVE ended';
      const why = x.reason === 'stopped' && st.message && st.message.level !== 'ok' && st.message.level !== 'info' ? `${st.message.text}\n` : '';
      notify(title, `${why}${fmtDur(x.endedAt - x.startedAt)} · ${x.taps.toLocaleString()} taps · ${kept.accepted.toLocaleString()} sent to the bar · peak ${x.peakViewers.toLocaleString()} watching${x.dryRun ? ' (test mode)' : ''}`);
    };
    // A stop shows at once (after the controller settles, so it can say why); an end waits ~3 s for its last pushes.
    pendingEnd = { show, timer: setTimeout(() => { pendingEnd = null; show(); }, x.reason === 'stopped' ? 0 : 3000) };
  });
  ctl.on('autoResumed', () => notify('LIVE Link resumed', 'Your show started on reactivvibeai.com, so LIVE Link is watching your TikTok again.'));
  // A sleeping computer drops its sockets and timers: look again as soon as it wakes or is unlocked.
  powerMonitor.on('resume', () => { log('info', 'system resumed from sleep'); ctl.wake(true); });
  powerMonitor.on('shutdown', () => { forceQuit = true; sessionEnding = true; });   // the computer is shutting down: don't hold it up with a question
  powerMonitor.on('unlock-screen', () => ctl.wake(false));
  // Show 3.1: counts only. Never a name, a handle, an id or a comment.
  const seenEvents = { like:0, gift:0, other:0, rooms:0 };
  if (SHOW_31 && link) {
    const emit = link.emit.bind(link);
    link.emit = (name, ...rest) => {
      if (name === 'like' || name === 'gift') seenEvents[name]++;
      else if (name === 'roomChanged') { if (++seenEvents.rooms > 1) { privateOpening?.reset();privateMochiAudio?.reset(); } else privateMochiAudio?.verify(); }   // first connection keeps the same board's opt-in; never carry it into another room
      else if (name !== 'state') seenEvents.other++;
      return emit(name, ...rest);
    };
    // The picture's own "Try the effects" (simulated gifts and chat) is refused while the real room is live.
    setInterval(() => { try { vtHost?.child?.post({ t:'room-live', live: link.state?.status === 'live' }); } catch {} }, 3000).unref?.();
    let lastLine = '';
    setInterval(() => {
      const v = vtuber?.stats || {};
      const line = `likes ${seenEvents.like}, gifts ${seenEvents.gift}, other ${seenEvents.other}, rooms ${seenEvents.rooms}; to picture: sent ${v.sent||0}, failed ${v.failed||0}, dropped ${v.dropped||0}, roll ${v.roll||0}, show ${v.show||0}`;
      if (line !== lastLine && link.state?.status === 'live') { lastLine = line; log('info', 'Show 3.1 event counts: ' + line); }
    }, 60000).unref?.();
  }
  ctl.on('state', (s) => {
    syncViewerSession(s);
    if(mochiXP)s={...s,attendance:mochiXP.snapshot()};
    if (SHOW_31) s = showState31(s);
    vtHost.setLookScope(lookScopeFor(s));
    lastState = s;
    watchConnection(s);
    if (updater) { updater.offer(s.update); updater.poke(); }
    updateTray(s);
    sendDesktopState();
    if (showFeed) showFeed.update({ connected: s.connected, target: s.target, hold: s.hold, starting: s.phase === 'starting',
      // Revocation or suspension can leave a previous config in memory.
      available: s.phase === 'ready' && !!ctl.cfg?.host_id && vtuberOn() });
    syncPuppetKeys();
    sendVtuber();   // the site can switch the VTuber card off for a host (live-link-config: vtuber.enabled false)
  });

  ipcMain.handle('getState', () => desktopState(lastState || (SHOW_31 ? showDecor(ctl.getState()) : ctl.getState())));
  ipcMain.handle('getSettings', () => ({
    ...(SHOW_31 ? { private29:true, show31:true, installed:INSTALLED, showFlags:showFlags() } : {}),
    startWithWindows: INSTALLED && app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin,
    dryRun: !!store.get('dryRun'),
    notify: store.get('notify') !== false,
    deviceName: store.get('deviceName'),
    version: VERSION,
    platform: process.platform,
    testServer: API_BASE !== SITE.apiBase ? API_BASE : null,
    recordEnabled: show ? show.enabled() : true,
    recordRoot: show ? show.root() : null,
    recordingAllowed: !!show?.recordingAllowed,
    recordAvailable: !!(show?.recordingAllowed && show.ffmpegOk),
    momentKey: momentKey(),
    momentKeyOk,
    // 2.0.8
    tiktokSignedIn: !!(show && show.signedInNow),
    captureAvailable: !!(show && show.captureAvailable()),
    captureEnabled: !!(show && show.captureEnabled()),
    captureSource: show ? show.captureSource() : null,
    captureAudio: IS_MAC ? 'microphone' : 'system',
    // 2.1.0
    alertSound: store.get('alertSound') !== false,
    autoUpdate: INSTALLED && store.get('autoUpdate') !== false,
    // OBS CONTROL (Dec 10): what the VTuber reads right now (off by default)
    obsControl: !!(vtHost && vtHost.obsControl()),
  }));
  ipcMain.handle('show:get', () => {
    // Initial view and explicit refresh. The polling desk reads the cached state only.
    if (SHOW_31 && show && !show.recorder.active && !show.starting) show.checkDestination();
    return showState();
  });
  ipcMain.handle('show:mark', () => markMoment('button'));
  ipcMain.handle('show:openMoments', (_e, dir) => {
    const d = show.momentsDir(String(dir || ''));
    if (!d) return false;
    try { fs.mkdirSync(d, { recursive: true }); } catch {}
    shell.openPath(d);
    return true;
  });
  ipcMain.handle('show:list', () => show.listRecordings());
  ipcMain.handle('show:preview', () => {
    const p = show.previewPath();
    try { return p ? `data:image/jpeg;base64,${fs.readFileSync(p).toString('base64')}` : null; } catch { return null; }
  });
  ipcMain.handle('show:open', (_e, dir) => {
    const target = dir && show._inRoot(dir) ? dir : show.root();
    try { fs.mkdirSync(target, { recursive: true }); } catch {}
    shell.openPath(target);
    return true;
  });
  ipcMain.handle('show:delete', (_e, dir) => show.deleteRecording(dir));
  ipcMain.handle('show:makeClips', (_e, dir) => show.makeClips(dir));
  ipcMain.handle('show:stop', async () => { await show.stopByHost(); return true; });
  ipcMain.handle('show:start', () => { if (!show.enabled()) return false; show.resumeByHost(); return true; });
  ipcMain.handle('show:retryStream', () => show.retryStream());
  ipcMain.handle('show:chooseFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Where should LIVE Link save your LIVE recordings?', defaultPath: show.root(), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths || !r.filePaths[0]) return null;
    if (show.recorder.active) return { error: 'recording' };
    store.set('recordRoot', r.filePaths[0]);
    show._checkStorage(false);
    show._emit();
    return { root: r.filePaths[0] };
  });
  ipcMain.handle('pair', async (_e, code) => {
    try { await ctl.pair(String(code || '')); return { ok: true }; }
    catch (e) { return { ok: false, code: e.code || 'error', message: e.message }; }
  });
  ipcMain.handle('unpair', () => { if(HARDWARE_31)return false; unpairPC(); return true; });
  ipcMain.handle('retry', () => { ctl.retryNow(); if (show) show.retryStream(); return true; });
  ipcMain.handle('setManualRoom', async (_e, text) => {
    try { return await ctl.setManualRoom(String(text || '').slice(0, 500)); }
    catch (e) { log('warn', `pasted LIVE link: ${e && e.message}`); return { ok: false, error: 'error' }; }
  });
  ipcMain.handle('setSetting', (_e, key, value) => {
    if (!INSTALLED && (key === 'startWithWindows' || key === 'autoUpdate')) return false;
    else if (key === 'startWithWindows') app.setLoginItemSettings({ openAtLogin: !!value, args: ['--hidden'] });
    else if (key === 'dryRun') ctl.setDryRun(!!value);
    else if (key === 'paused') ctl.setPaused(!!value);
    else if (key === 'notify') store.set('notify', !!value);
    else if (key === 'alertSound') store.set('alertSound', !!value);
    else if (key === 'autoUpdate') store.set('autoUpdate', !!value);
    else if (key === 'recordEnabled') {
      if (!show.recordingAllowed || typeof value !== 'boolean') return false;
      store.set(SHOW_31 ? 'show31DirectRecording' : 'recordEnabled', value);
      if (!value) show.stopRecording('recording switched off in Settings');
      else show.resumeByHost();
      show._emit();
    }
    else if (key === 'momentKey') {
      if (!Object.prototype.hasOwnProperty.call(MOMENT_KEYS, value)) return false;
      store.set('momentKey', value);
      syncMomentKey(show.recorder.active);
      show._emit();
      return { ok: momentKeyOk };
    }
    else if (key === 'obsControl') {
      // the host's own click in Settings: kept, and written for the VTuber's board (it reads it at once)
      const on = vtHost ? vtHost.setObsControl(value === true) : false;
      store.set('obsControl', on);
      log('info', `OBS control: ${on ? 'on (the VTuber show board may switch OBS scenes)' : 'off'}`);
      return { ok: true, enabled: on };
    }
    else if (SHOW_31 && (key === 'captureEnabled' || key === 'captureSource')) return { ok:false, error:'direct_only' };
    else if (key === 'captureEnabled') return { ok: true, enabled: show.setCaptureEnabled(!!value) };
    else if (key === 'captureSource') return { ok: true, source: show.setCaptureSource(value == null ? null : String(value)) };
    else return false;
    return true;
  });
  ipcMain.handle('open', (_e, which) => {
    // The written guides travel with the picture's files; Windows opens them in Notepad.
    if (which === 'hostguide' || which === 'aiguide') { shell.openPath(path.join(vtuberDir(), 'guides', which === 'aiguide' ? 'AI-GUIDE.txt' : 'HOST-GUIDE.txt')); return true; }
    // The short text a host pastes into Skydive once.
    if (which === 'skydive') { try { clipboard.writeText(fs.readFileSync(path.join(vtuberDir(), 'guides', 'SKYDIVE-START.txt'), 'utf8')); return true; } catch { return false; } }
    if (which === 'logs') { shell.openPath(path.join(app.getPath('userData'), 'logs')); return true; }
    if (which === 'source') { shell.showItemInFolder(path.join(process.resourcesPath || '', 'source', 'SOURCE.md')); return true; }
    if (which === 'license') { shell.openPath(path.join(process.resourcesPath || '', 'LICENSE.txt')); return true; }
    const url = allowedUrl(which);
    if (url && /^https:\/\//.test(url)) { shell.openExternal(url); return true; }
    return false;
  });

  createWindow();
  tray = new Tray(nativeImage.createFromPath(trayIcon('off')));
  trayKind = 'off';
  tray.on('click', showWindow);
  updateTray(null);

  log('info', `LIVE Link ${VERSION} starting (api ${API_BASE})`);
  await ctl.start();

  // Development smoke test only (scripts/smoke.js): pair against the local mock, report, quit.
  if (!app.isPackaged && process.env.LIVE_LINK_SMOKE && API_BASE !== SITE.apiBase) {
    if (ctl.getState().phase === 'unpaired') { try { await ctl.pair(process.env.LIVE_LINK_SMOKE); } catch (e) { log('error', `SMOKE pair failed: ${e.code} ${e.message}`); } }
    setTimeout(() => {
      const s = ctl.getState();
      log('info', `SMOKE phase=${s.phase} tiktok=${s.tiktok.status} user=${s.tiktokUsername} encrypted=${safeStorage.isEncryptionAvailable()} msg="${s.message && s.message.text}"`);
      quitting = true; app.exit(0);
    }, 6000);
  }

  // Update info arrives inside live-link-config (`latest` with a short-lived signed link): see Controller.
});

// 2.1.0: the last step of a quit: a downloaded, checked update installs now, quietly (LIVE Link stays closed; the next
// start is the new version). Returns true when it took over the quit.
function installOnQuit(e) {
  if (quitInstallTried || sessionEnding || !updater || store.get('autoUpdate') === false) return false;
  if (updater.state.status !== 'ready' || updateBusy('install')) return false;
  quitInstallTried = true;
  e.preventDefault();
  log('info', `auto-update: installing ${updater.state.version} as LIVE Link quits`);
  updater.install({ relaunch: false })
    .then((r) => { if (!r.ok) log('warn', `auto-update on quit: ${r.error}`); })
    .catch(() => {})
    .finally(() => setTimeout(() => app.quit(), 300));
  setTimeout(() => app.exit(0), 8000).unref();
  return true;
}

app.on('second-instance', showWindow);
// Mac: clicking the Dock icon brings the window back. The launch itself also fires 'activate'; a quiet start at
// login must not pop the window, so the first one is skipped then.
let skipActivate = true;
app.on('activate', () => { if (skipActivate && START_HIDDEN) { skipActivate = false; return; } skipActivate = false; showWindow(); });
app.on('window-all-closed', (e) => { /* stay in the tray */ });
// 2.6.0: adb leaves a server process running after its first command. One that LIVE Link's own adb started would keep
// resources/adb/win32-x64/adb.exe open, so the next update or an uninstall could not replace it. So at quit, and only
// when the phone was switched on this session, that adb is asked to end its server (at most 3 s; never in a test run).
// Only an explicitly enabled private phone uses these local forwards. Never
// replace an existing route or stop another program's ADB server on exit.
const privateRoutes = new Set();
// adb's own server outlives every command. Asked once, before our first command: was one already running? Only a server
// that this app started is ended with it, and only when nobody else has routes on it.
let adbOurs = null;
function adbBefore(next) {
  const s = require('node:net').connect(5037, '127.0.0.1');
  const end = (there) => { if (adbOurs === null) adbOurs = !there; s.destroy(); next(); };
  s.once('connect', () => end(true)); s.once('error', (e) => end(e.code !== 'ECONNREFUSED')); s.setTimeout(3000, () => end(true));
}
function privatePhoneExec(exe, args, done) {
  if (adbOurs === null) { adbBefore(() => privatePhoneExec(exe, args, done)); return; }
  const run = (argv, cb) => execFile(exe, argv, { timeout: 5000, windowsHide: true }, cb);
  if (args[2] !== 'forward') return run(args, done);
  const [, serial, , local, remote] = args;
  const route = [serial, local, remote].join(' ');
  run(['-s',serial,'forward','--no-rebind',local,remote], (err, out) => {
    if (!err) { privateRoutes.add(route); return done(null, out); }
    // The phone worker retries after a dropped socket, and adb keeps its routes when this app ends without its quit
    // step. Reuse a route only when it is exactly ours: same device, same port here, same port there.
    run(['forward','--list'], (failed, list) => {
      const matches = !failed && String(list).split(/\r?\n/).some(row => row.trim() === route);
      if (matches) privateRoutes.add(route); else privateRoutes.delete(route);
      done(matches ? null : err);
    });
  });
}
function endAdbServer() {
  if (!phoneAdbUsed || TEST_RUN || !phone || !phone.adbPath) return;
  phoneAdbUsed = false;
  if (PRIVATE_29) {
    if (!privateRoutes.size && !adbOurs) return;
    const run = args => execFileSync(phone.adbPath, args, { encoding:'utf8', timeout:1200, windowsHide:true });
    try {
      const rows = run(['forward','--list']).split(/\r?\n/).filter(row => row.trim());
      for (const row of rows) {
        if (!privateRoutes.has(row.trim())) continue;
        const [serial, local] = row.trim().split(' ');
        try { run(['-s',serial,'forward','--remove',local]); } catch { /* device disconnected */ }
      }
      if (adbOurs && rows.every(row => privateRoutes.has(row.trim()))) run(['kill-server']);
    } catch { /* server unavailable */ }
    return;
  }
  try { execFileSync(phone.adbPath, ['kill-server'], { timeout: 3000, windowsHide: true, stdio: 'ignore' }); } catch { /* not running, or already gone */ }
}
// Before quitting: up to 3 s for queued gifts (quitting right after a gift must not lose it), then up to 1.5 s to
// tell the site this computer stopped watching (the dashboard shows it at once), then quit.
let quitFlushed = false;
app.on('will-quit', () => { try { if (puppetKeys) puppetKeys.release(); } catch {} try { if (showFeed) showFeed.stop(); } catch {} try { globalShortcut.unregisterAll(); } catch {} try { if (vtuber) vtuber.stop(); } catch {} try { if (rollcall) rollcall.stop(); } catch {} try { if (songNext) songNext.stop(); } catch {} try { if (phoneHeal) phoneHeal.stop(); } catch {} try { if (phone) phone.stop(); } catch {} try { endAdbServer(); } catch {} try { if (vtHost) vtHost.kill(); } catch {} });
// Quitting while clips are still being made: ask first (they'd finish next time, but the host should know).
let quitAsking = false;
app.on('before-quit', (e) => {
  if (closing?.hold(e, quitFlushed)) return;      // Show 3.1: a question first while a show is on or clips are being made
  const work = !closing && !forceQuit && !quitFlushed && clipWork();
  if (work) {
    e.preventDefault();
    if (quitAsking) return;
    quitAsking = true;
    showWindow();
    dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Keep LIVE Link running', 'Quit anyway'], defaultId: 0, cancelId: 0, noLink: true,
      title: 'LIVE Link is still working', message: `LIVE Link is still ${work}.`,
      detail: 'Leave it running and you get an "All done: safe to close" pop-up when it finishes. If you quit now, it picks up where it left off the next time you open LIVE Link.',
    }).then(({ response }) => { quitAsking = false; if (response === 1) { forceQuit = true; app.quit(); } }).catch(() => { quitAsking = false; });
    return;
  }
  quitting = true;
  if (quitFlushed || !ctl) { if (ctl) ctl.stop(); if (installOnQuit(e)) return; return; }
  quitFlushed = true;
  const needGifts = !OFFLINE_29 && ctl.hasPendingGifts(), needStatus = !OFFLINE_29 && ctl.getState().phase === 'ready', needRec = !!(show && show.recorder.active);
  // 2.2.0: a running VTuber is stopped first, so the avatar is OFF in OBS (the host's camera shows) before LIVE Link is gone
  const needVt = !!(vtHost && vtHost.child);
  if (!needGifts && !needStatus && !needRec && !needVt) { ctl.stop(); installOnQuit(e); return; }          // nothing to send or close: quit right away
  e.preventDefault();
  const vtDone = needVt ? Promise.race([vtHost.stop(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {}) : Promise.resolve();
  // A recording is closed properly first (ffmpeg finishes its last piece), in parallel with the gift flush.
  const rec = needRec ? show.shutdown().catch(() => {}) : Promise.resolve();
  const gifts = needGifts ? ctl.flushBeforeQuit(3000).catch(() => {}) : Promise.resolve();
  // Quit again from a FRESH task. Called from this handler's own promise callbacks it can run nested inside the first
  // quit, whose "prevented" result then cancels it: on macOS the app never exited (Cmd+Q / SIGTERM did nothing).
  Promise.all([gifts, rec, vtDone]).then(() => OFFLINE_29 ? undefined : ctl.sendFinalStatus(1500)).catch(() => {}).finally(() => setTimeout(() => app.quit(), 0));
  setTimeout(() => { log('warn', 'quit did not finish in 11 s: exiting'); app.exit(0); }, needRec ? 11000 : 6000).unref();
});

