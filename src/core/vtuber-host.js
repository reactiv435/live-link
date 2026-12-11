'use strict';
// 2.2.0: the VTuber inside LIVE Link. This file starts and watches the VTuber's own process (vendor/vtuber/
// livelink-host.js, an Electron utility process: its own Node, no window) and turns what it says into the VTuber card.
// Electron-free: main.js passes `spawn` (utilityProcess.fork wrapped), the folders and the log.
//
// Why a separate process: the VTuber cuts a sound spectrum 60 times a second and talks to OBS all the time. Whatever
// happens in there (a bug, a busy loop, a crash) must never reach the TikTok feed, the tap crediting, the recorder or
// the clips. A crash only means: the avatar page in OBS hides itself within 2 s and the card offers "Open VTuber" again.
//
// Messages (the VTuber repo's livelink-host.js documents them): we send { t: 'event', ev } and { t: 'stop' }; it sends
// ready / state / camera-window / front / request / log / failed / stopped. Viewer names and comment text pass through
// `event` only: they are never logged and never kept here.
// V9 ROLL CALL: `request` = the host pressed a button in the VTuber window that LIVE Link answers (REQUESTS below;
// 'rollcall-start': core/rollcall.js). It is emitted as 'request' with the name; any other name is dropped unread.
// V8: `event` also carries the show state and a pressed key (contract v2: { type: 'show' } / { type: 'control' }, see
// vtuber-link.js). `wire` says which contract the VTuber in this install speaks: 2 when its files know the v2 messages
// (js/mask-wire.js has cleanShow) or its "ready" says so ({ wire: 2 }); 1 otherwise (it then gets the 2.2.0 events only).
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');

const STOP_WAIT_MS = 9000;       // the VTuber switches the avatar off in OBS (under 3 s) and closes its camera window first
// How long the VTuber's process gets to say "ready". It says so the moment its local server listens (before any OBS
// work, which is reported on its own), so this only covers the process starting and loading its files; 90 s leaves
// room for a weak or virus-scanned PC. A slow OBS, or a slow window list, can no longer run into this wait.
const START_WAIT_MS = 90000;
const NAMES = { ryo: 'Ryo', melanie: 'Melanie', mask: 'the Mask' };
// V9 ROLL CALL: what the VTuber window may ask of LIVE Link ({ t: 'request', req }), by name; anything else is dropped
// unread (the VTuber repo's one-click.js HOST_REQUESTS is the same list). main.js answers 'rollcall-start' (core/rollcall.js).
const REQUESTS = ['rollcall-start', 'songnext-candidates', 'songnext-move'];      // DEC 9: the song-next vote's two (with one checked argument)
// OBS CONTROL (Dec 10): may the VTuber's show board switch the host's OBS scenes? The host's own switch (Settings,
// "OBS control"), OFF until he turns it on. LIVE Link keeps the choice and writes it to ONE small file in the VTuber's
// data folder; the VTuber (its obs-control.js) only ever READS that file, each time its board asks, so a flip here
// counts at once, with the VTuber open or closed, and nothing in the VTuber's window can switch it on. LIVE Link itself
// never connects to OBS: the VTuber's process uses the OBS link it already has (obs-link.js), and only for this when on.
const OBS_CONTROL_FILE = 'obs-control.json';
// 2.6.0 PHONE LINK: LIVE Link holds the phone (core/phone-link.js) and hands its messages to the VTuber's process. So:
//  * the VTuber's own phone link (one-click.js 'PHONE ON ITS OWN', for the desktop-shortcut VTuber) is switched off in
//    the process LIVE Link starts (VTUBER_PHONE=0): one PC end per phone, never two taking turns throwing each other off;
//  * its places are 8791 - 8794, never 8795: 8795 / 8796 are where adb forwards the phone's two ports on this PC.
const REAL_PORTS = [8791, 8792, 8793, 8794];
const CHILD_ENV = { VTUBER_PHONE: '0' };
// DEC 9: ... and 'rollcall-start-<seconds>' (30 .. 900): the roll call's length is the host's (core/rollcall.js lengthOf)
const requestOk = (req) => typeof req === 'string' && (REQUESTS.includes(req) || require('./rollcall').lengthOf(req) !== null);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** a request's argument, checked again here (the VTuber checked it too): null = the request is dropped */
function requestArg(req, arg) {
  if (req === 'rollcall-start' || (typeof req === 'string' && require('./rollcall').lengthOf(req) !== null)) return {};
  if (!arg || typeof arg !== 'object') return null;
  if (req === 'songnext-candidates') return typeof arg.ask === 'string' && /^[a-z0-9-]{1,24}$/.test(arg.ask) ? { ask: arg.ask } : null;
  if (req === 'songnext-move') return UUID_RE.test(String(arg.vote)) && UUID_RE.test(String(arg.song)) ? { vote: String(arg.vote).toLowerCase(), song: String(arg.song).toLowerCase() } : null;
  return null;
}

/**
 * The card on the main screen, in plain words: { show, tone: 'off' | 'wait' | 'ok' | 'on' | 'fix', title, text, button }.
 * `h` = VtuberHost.getState(); enabled = the site has not switched the card off (a missing switch means ON).
 */
function vtuberCard(h, { enabled = true, platform = process.platform } = {}) {
  const open = 'Open VTuber';
  const card = (tone, text, button = open) => ({ show: true, tone, title: 'VTuber', text, button });
  if (!h) return { show: false };
  if (!enabled && h.status !== 'running' && h.status !== 'starting') return { show: false };
  if (!h.installed) return card('fix', 'VTuber is missing from this install. Download LIVE Link again from reactivvibeai.com and install it.', null);
  if (h.status === 'starting') return card('wait', 'Starting VTuber...', null);
  if (h.status === 'stopping') return card('wait', 'Closing VTuber...', null);
  if (h.status !== 'running') {
    if (h.problem === 'STANDALONE') return card('fix', 'VTuber is already open from your desktop shortcut. Close that window, then press Open VTuber.');
    if (h.problem === 'NO_PORT') return card('fix', 'Another program is using VTuber\'s place on this computer. Restart the computer, then press Open VTuber.');
    if (h.problem === 'TEST') return card('fix', 'This is a test copy of LIVE Link without a test OBS, so VTuber stays off.', null);
    if (h.problem) return card('fix', 'VTuber stopped. Press Open VTuber.');
    return card('off', 'Be Ryo, Melanie or the Mask on your stream. It follows your face through your camera in OBS. You need OBS open.');
  }
  const s = h.vt || {};
  const show = 'Show VTuber';
  if (s.obs === 'closed') return card('fix', 'VTuber needs OBS. Open OBS: it puts the character on top of your camera there.', show);
  if (s.obs === 'off') return card('fix', 'OBS has its remote control switched off. In OBS click Tools, then WebSocket Server Settings, tick "Enable WebSocket server" and click OK.', show);
  if (s.obs === 'password') return card('fix', 'OBS asks for its password. Paste it in the VTuber window: in OBS click Tools, WebSocket Server Settings, Show Connect Info, and copy the password.', show);
  if (s.obs === 'ok' && !s.camera && s.cameraAsk) return card('fix', 'OBS has more than one camera. In the VTuber window, click the picture that shows you.', show);
  if (s.obs === 'ok' && !s.camera) return card('fix', 'VTuber could not find a camera it knows in OBS. It works with DroidCam and Video Capture Device sources.', show);
  const av = s.avatar || {};
  if (av.problem === 'name-taken') return card('fix', 'OBS already has something else called "VTuber Avatar". Rename or delete it in OBS, then press Open VTuber.', show);
  if (av.problem === 'not-visible') return card('fix', 'Your camera is hidden in every OBS scene. Show your camera in the scene you stream, and the character goes on top of it.', show);
  if (av.problem === 'failed') return card('fix', 'VTuber could not add the character to OBS. Close the VTuber window and press Open VTuber again.', show);
  if (av.removed) return card('fix', 'VTuber was taken out of OBS. In the VTuber window open More and press "Add VTuber to OBS".', show);
  if (s.on && av.silent) return card('fix', 'OBS is not showing the character. In OBS right-click "VTuber Avatar" and click Refresh.', show);
  if (s.on) return card('on', `VTuber is ON: your viewers see ${NAMES[s.character] || 'your character'} instead of your camera. Press OFF in the VTuber window, or close it, to show your camera again.`, show);
  if (!s.pageEver) return card('wait', 'Opening the VTuber window...', show);
  return card('ok', 'VTuber is ready. In the VTuber window pick Ryo, Melanie or the Mask and press ON.', show);
}

/** the site's switch for the card: a missing switch means ON; only an explicit vtuber.enabled === false turns it off */
function vtuberEnabled(cfg) { return !(cfg && cfg.vtuber && cfg.vtuber.enabled === false); }

/**
 * Of the windows Electron can capture, the ONE the VTuber named: the source whose id carries that exact window number
 * ('window:<number>:<n>'). No match by title, no closest pick: no match = null (the page reads the camera the slower way).
 */
function pickCameraSource(list, want) {
  const hwnd = want && Number(want.hwnd);
  if (!Number.isInteger(hwnd) || hwnd <= 0 || !Array.isArray(list)) return null;
  return list.find((s) => s && typeof s.id === 'string' && s.id.startsWith('window:' + hwnd + ':')) || null;
}

class VtuberHost extends EventEmitter {
  /**
   * opts: spawn(entry, env) -> { post(msg), onMessage(fn), onExit(fn), kill() }   (main.js: an Electron utility process)
   *       dir (the VTuber's files: resources/vtuber, or vendor/vtuber in development), dataDir (userData/vtuber),
   *       log(level, text), platform, test (a test run: it must name a pretend OBS, see config()),
   *       testConfig: { obsUrl, obsConfig, ports, soundCmd, windowCapture } for test runs only
   */
  constructor(opts = {}) {
    super();
    this.spawn = opts.spawn;
    this.dir = opts.dir;
    this.dataDir = opts.dataDir;
    this.log = opts.log || (() => {});
    this.platform = opts.platform || process.platform;
    this.test = !!opts.test;
    this.testConfig = opts.testConfig || null;
    this.setTimeout = opts.setTimeout || setTimeout;
    this.clearTimeout = opts.clearTimeout || clearTimeout;
    this.startWaitMs = opts.startWaitMs || START_WAIT_MS;
    this.stopWaitMs = opts.stopWaitMs || STOP_WAIT_MS;
    this.child = null;
    this.status = 'idle';            // idle | starting | running | stopping
    this.problem = null;             // why the last start or run ended badly: STANDALONE | NO_PORT | ERROR | CRASH | TEST
    this.port = 0;
    this.vt = null;                  // the VTuber's own state (plain codes)
    this.cameraWindow = null;        // { hwnd, title } the VTuber page may capture, or null
    this.stats = { events: 0, starts: 0, crashes: 0 };
    this._stopWaiters = [];
    this._wire = null;               // the contract the VTuber's files speak (read once), raised by its "ready"
  }

  /** 1 = the 2.2.0 events only; 2 = also who the viewer is, `show` and `control` (V8) */
  get wire() {
    if (this._wire === null) {
      let v = 1;
      try { if (/\bcleanShow\b/.test(fs.readFileSync(path.join(this.dir || '', 'js', 'mask-wire.js'), 'utf8'))) v = 2; } catch { v = 1; }
      this._wire = v;
    }
    return this._wire;
  }

  get entry() { return path.join(this.dir || '', 'livelink-host.js'); }

  /** where the host's "OBS control" choice is kept for the VTuber to read ('' without a data folder) */
  get obsControlFile() { return this.dataDir ? path.join(this.dataDir, OBS_CONTROL_FILE) : ''; }
  /** what the VTuber reads right now: true only for a readable { "on": true } */
  obsControl() {
    try { const j = JSON.parse(fs.readFileSync(this.obsControlFile, 'utf8')); return !!j && typeof j === 'object' && j.on === true; } catch { return false; }
  }
  /**
   * Keeps the host's choice for the VTuber (written whole, then swapped in). Anything but true = off. Returns what the
   * VTuber now reads. When an "off" cannot be written, the file is removed instead (no file = off).
   */
  setObsControl(on) {
    const file = this.obsControlFile;
    if (!file) return false;
    const want = on === true;
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify({ on: want }));
      fs.renameSync(file + '.tmp', file);
    } catch (e) {
      this.log('warn', `VTuber: the OBS control choice could not be kept (${(e && e.code) || 'error'})`);
      if (!want) { try { fs.unlinkSync(file); } catch {} }
    }
    return this.obsControl();
  }
  get installed() { try { return fs.statSync(this.entry).isFile(); } catch { return false; } }
  get running() { return this.status === 'running' && !!this.child; }
  /** ON right now: the character covers the host's camera in OBS (an update must not restart LIVE Link then) */
  get isOn() { return this.running && !!(this.vt && this.vt.on); }

  getState() {
    return { installed: this.installed, status: this.status, problem: this.problem, port: this.port, vt: this.vt, cameraWindow: this.cameraWindow ? { ...this.cameraWindow } : null, wire: this.wire };
  }
  _emit() { this.emit('state', this.getState()); }

  /** the settings handed to the VTuber's process; null when a test run names no pretend OBS (it must never reach a real one) */
  config() {
    const cfg = { dataDir: this.dataDir };
    // First version on a Mac: the camera is read through OBS's own pictures, so macOS never asks for Screen Recording.
    cfg.windowCapture = this.platform === 'win32';
    cfg.ports = REAL_PORTS.slice();                      // (2.6.0: never 8795, the phone's; a test names its own below)
    if (this.test) {
      const t = this.testConfig || {};
      let u = null;
      try { u = new URL(t.obsUrl); } catch { u = null; }
      if (!u || !u.port || u.port === '4455' || !t.obsConfig || !Array.isArray(t.ports) || !t.ports.length || t.ports.some((p) => Number(p) === 8791 || Number(p) === 4455)) return null;
      cfg.obsUrl = t.obsUrl; cfg.obsConfig = t.obsConfig; cfg.ports = t.ports.map(Number); cfg.test = true;
      if (Array.isArray(t.soundCmd)) cfg.soundCmd = t.soundCmd;
      if (t.windowCapture !== undefined) cfg.windowCapture = !!t.windowCapture;
    }
    return cfg;
  }

  /** Starts the VTuber's process. Resolves when it listens ({ ok: true, port }) or says why not ({ ok: false, problem }). */
  start() {
    if (this.status === 'running') return Promise.resolve({ ok: true, port: this.port });
    if (this._starting) return this._starting;
    if (this.status === 'stopping') return Promise.resolve({ ok: false, problem: 'BUSY' });
    const fail = (problem) => { this.problem = problem; this.status = 'idle'; this._emit(); return Promise.resolve({ ok: false, problem }); };
    if (!this.installed) return fail('ERROR');
    const cfg = this.config();
    if (!cfg) { this.log('warn', 'VTuber: a test run without a pretend OBS: not started'); return fail('TEST'); }
    try { fs.mkdirSync(this.dataDir, { recursive: true }); } catch {}
    let child;
    try { child = this.spawn(this.entry, { ...CHILD_ENV, VTUBER_HOST_CONFIG: JSON.stringify(cfg) }); }
    catch (e) { this.log('warn', `VTuber: could not start its process (${e && e.message})`); return fail('ERROR'); }
    this.child = child;
    this.status = 'starting'; this.problem = null; this.port = 0; this.vt = null; this.cameraWindow = null;
    this.stats.starts++;
    this._emit();
    this._starting = new Promise((resolve) => {
      let settled = false;
      const settle = (r) => { if (settled) return; settled = true; this.clearTimeout(timer); this._starting = null; resolve(r); };
      const timer = this.setTimeout(() => {
        if (settled || this.child !== child) return;
        this.log('warn', 'VTuber: no answer from its process: stopped');
        this.problem = 'ERROR';
        try { child.kill(); } catch {}
        settle({ ok: false, problem: 'ERROR' });
      }, this.startWaitMs);
      if (timer && typeof timer.unref === 'function') timer.unref();
      child.onMessage((m) => {
        if (this.child !== child || !m || typeof m !== 'object') return;
        try { this._message(m, settle); } catch (e) { this.log('warn', `VTuber: a message was skipped (${(e && e.name) || 'error'})`); }
      });
      child.onExit((code) => {
        if (this.child !== child) return;
        const was = this.status;
        this.child = null;
        if (was === 'running') { this.problem = 'CRASH'; this.stats.crashes++; this.log('warn', `VTuber: its process ended by itself (code ${code})`); }
        else if (was === 'starting' && !this.problem) this.problem = 'ERROR';
        this.status = 'idle'; this.port = 0; this.vt = null; this.cameraWindow = null;
        this._emit();
        settle({ ok: false, problem: this.problem || 'ERROR' });
        for (const w of this._stopWaiters.splice(0)) w();
        this.emit('exit', { code, problem: this.problem });
      });
    });
    return this._starting;
  }

  _message(m, settle) {
    if (m.t === 'ready') {
      this.status = 'running'; this.port = Number(m.port) || 0; this.problem = null;
      if (Number(m.wire) >= 2) this._wire = 2;
      this.log('info', `VTuber: running on this computer (place ${this.port})`);
      this._emit();
      settle({ ok: true, port: this.port });
    } else if (m.t === 'state') {
      const { t, ...rest } = m;
      this.vt = rest;
      this._emit();
    } else if (m.t === 'camera-window') {
      this.cameraWindow = m.none || !m.hwnd ? null : { hwnd: Number(m.hwnd), title: String(m.title || '') };
      this.emit('camera-window', this.cameraWindow);
    } else if (m.t === 'front') this.emit('front');
    else if (m.t === 'phone-ask') { if (m.what === 'keyframe') this.emit('phone-ask', 'keyframe'); }   // PHONE LINK: a camera page joined, or could not decode
    else if (m.t === 'request') { if (requestOk(m.req)) { const arg = requestArg(m.req, m.arg); if (arg) this.emit('request', m.req, arg); } }   // V9 roll call (DEC 9: its length, and the song-next vote with its argument)
    else if (m.t === 'log') this.log('info', `VTuber: ${String(m.line || '').slice(0, 400)}`);
    else if (m.t === 'failed') {
      this.problem = m.code === 'STANDALONE' || m.code === 'NO_PORT' ? m.code : 'ERROR';
      this.log('warn', `VTuber: did not start (${this.problem}${m.detail ? `: ${String(m.detail).slice(0, 200)}` : ''})`);
      settle({ ok: false, problem: this.problem });
    } else if (m.t === 'stopped') {
      if (this.status === 'running') this.status = 'stopping';   // it stopped in an orderly way: not a crash
      this._emit();
    }
  }

  /** One viewer event, handed over inside the app (no HTTP). False when no VTuber runs here. */
  event(ev) {
    if (!this.running) return false;
    try { this.child.post({ t: 'event', ev }); this.stats.events++; return true; } catch { return false; }
  }

  /**
   * PHONE LINK (core/phone-link.js): one message from the host's phone, in the relay form, for the tracker page ('t')
   * or the camera page in OBS ('v'). False when no VTuber runs here. Never logged, never kept.
   */
  phone(ch, buf) {
    if (!this.running || (ch !== 't' && ch !== 'v')) return false;
    try { this.child.post({ t: 'phone', ch, buf }); return true; } catch { return false; }
  }

  /** Asks the VTuber to stop (avatar OFF in OBS first) and waits for its process to end; ends it after 9 s regardless. */
  stop() {
    const child = this.child;
    if (!child) return Promise.resolve();
    if (this.status !== 'stopping') { this.status = 'stopping'; this._emit(); }
    try { child.post({ t: 'stop' }); } catch {}
    return new Promise((resolve) => {
      const timer = this.setTimeout(() => { if (this.child === child) { this.log('warn', 'VTuber: its process did not end in time: ended now'); try { child.kill(); } catch {} } }, this.stopWaitMs);
      if (timer && typeof timer.unref === 'function') timer.unref();
      this._stopWaiters.push(() => { this.clearTimeout(timer); resolve(); });
    });
  }

  /** LIVE Link is going away right now: no waiting */
  kill() { const c = this.child; if (c) { try { c.post({ t: 'stop' }); } catch {} try { c.kill(); } catch {} } }
}

module.exports = { VtuberHost, vtuberCard, vtuberEnabled, pickCameraSource, NAMES, REQUESTS, requestOk, requestArg, OBS_CONTROL_FILE, REAL_PORTS, CHILD_ENV };
