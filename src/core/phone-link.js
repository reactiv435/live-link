'use strict';
// PHONE LINK (Dec 9 2026): the host's phone as the show's camera AND its face + hand tracker, in place of DroidCam.
// The RV Tracker app on the phone (repo rv-phone-tracker, docs/PROTOCOL.md version 1) is the server; this file is the
// PC end. Electron-free like vtuber-link.js: main.js hands it the adb path, the log and where the messages go.
//
// What it does, and all it does:
//  * USB (the show-safe way): every 2 s while it is switched on and not connected it asks adb which phones are plugged
//    in; with exactly one authorised phone it runs `adb forward tcp:8795 tcp:8795` and `tcp:8796 tcp:8796` (harmless to
//    repeat), then opens the two TCP connections to 127.0.0.1. Nothing listens on this PC; nothing leaves it.
//    (opts.adb === false: no adb at all, connect straight to opts.host: a phone on Wi-Fi with its token, or a test.)
//  * Keeps both connections: a connection that closes, or goes quiet for 3 s, is opened again (0.5 s, then up to 10 s
//    apart). A phone that speaks another protocol version is not used.
//  * Clock: PING twice a second; the PONG with the shortest round trip in the last 10 s gives "phone clock -> this PC's
//    clock" (PROTOCOL.md, Time). Every FACE / HANDS / VIDEO_FRAME is stamped with its capture time on this PC's wall
//    clock (ms epoch, Date.now()'s clock, which every program on this PC shares).
//  * Decodes NOTHING. It hands every message on as it came, in the relay form below, to opts.sink(channel, bytes):
//    channel 't' (HELLO, STATUS, FACE, HANDS) and channel 'v' (VIDEO_CONFIG, VIDEO_CSD, VIDEO_FRAME). main.js gives
//    them to the VTuber's process (core/vtuber-host.js phone()), which serves them to the tracker page and to the
//    camera page in OBS (the VTuber repo's phone-relay.js).
//  * One card (phoneCard): connected or not, the rates, the phone's heat, one button; and the OBS helper (phoneObs):
//    the exact address of the camera page (the VTuber's phone-cam.html) for an OBS Browser Source, to copy and paste.
//    That is all it does for OBS: it shows an address. It never connects to OBS and never reads or writes OBS's files;
//    the host adds the source himself, once.
//  * Logs the rates once a minute. Never a landmark, never a picture.
//
// The relay form (one message = one buffer):
//     u8  type        the phone's own message type (PROTOCOL.md)
//     f64 at          the capture time on this PC, ms epoch (wall clock); 0 = this message has none (HELLO, STATUS, ...)
//     ... payload     exactly the phone's payload
const { EventEmitter } = require('events');
const net = require('net');
const { execFile } = require('child_process');

const T = { HELLO: 0x01, AUTH: 0x02, AUTH_OK: 0x03, CONFIG: 0x04, STATUS: 0x05, PING: 0x06, PONG: 0x07, FACE: 0x10, HANDS: 0x11, VIDEO_CONFIG: 0x20, VIDEO_CSD: 0x21, VIDEO_FRAME: 0x22, KEYFRAME_REQ: 0x23, BYE: 0x7f };
const PROTO = 1;
const TRACK_PORT = 8795, VIDEO_PORT = 8796;
const DEFAULT_ADB = 'D:/dev/android/sdk/platform-tools/adb.exe';
const NEVER_PORTS = new Set([8791, 4455]);            // the host's live VTuber and OBS: never ours
const MAX_MESSAGE = 4 * 1024 * 1024;
const ADB_EVERY_MS = 2000, ADB_TIMEOUT_MS = 5000;
// Every new program is virus-scanned by Windows, so looking for a phone must not start one each time: the phone tool's
// own server is asked over its local port (opts.ask), and the tool is started only when that server gives no answer,
// every 2 s for the first 30 s of a search, then every 10 s (30 s when this PC has no phone tool).
const ADB_FAST_MS = 30000, ADB_SLOW_MS = 10000;
const PING_EVERY_MS = 500, CLOCK_WINDOW_MS = 10000;
const QUIET_MS = 3000;                                // a connection with nothing on it for this long is opened again
const HELLO_WAIT_MS = 3000;
const BACKOFF_MS = [500, 1000, 2000, 3000, 6000, 10000];
const STABLE_MS = 10000;
const RELAY_HEAD = 9;

function frame(type, payload) {
  const p = payload || Buffer.alloc(0);
  const b = Buffer.allocUnsafe(5 + p.length);
  b.writeUInt32LE(1 + p.length, 0); b.writeUInt8(type, 4); p.copy(b, 5);
  return b;
}
const json = (type, o) => frame(type, Buffer.from(JSON.stringify(o), 'utf8'));
/** whole messages out of a TCP stream: push(chunk) calls onMsg(type, payload); a broken length calls onBad() */
function makeReader(onMsg, onBad) {
  let parts = [], have = 0;
  return (chunk) => {
    parts.push(chunk); have += chunk.length;
    for (;;) {
      if (have < 5) return;
      if (parts.length > 1 && parts[0].length < 5) { parts = [Buffer.concat(parts)]; }
      const len = parts[0].readUInt32LE(0);
      if (len < 1 || len > MAX_MESSAGE) { parts = []; have = 0; onBad(); return; }
      if (have < 4 + len) return;
      const all = parts.length > 1 ? Buffer.concat(parts) : parts[0];
      onMsg(all.readUInt8(4), all.subarray(5, 4 + len));
      const rest = all.subarray(4 + len);
      parts = rest.length ? [rest] : []; have = rest.length;
    }
  };
}
/** the relay form of one message */
function relay(type, at, payload) {
  const b = Buffer.allocUnsafe(RELAY_HEAD + payload.length);
  b.writeUInt8(type, 0); b.writeDoubleLE(at, 1); payload.copy(b, RELAY_HEAD);
  return b;
}

/**
 * ask(question) -> the answer's text, or null (no server, no sense, or too slow). One short connection to the adb server
 * that is already running on this PC; it never starts one. The questions: 'host:devices', 'host:list-forward'.
 */
function createAdbAsk({ port = 5037, wait = 1000 } = {}) {
  return (question) => new Promise((resolve) => {
    let got = Buffer.alloc(0), over = false;
    const sock = net.connect({ port, host: '127.0.0.1' });
    const end = (v) => { if (over) return; over = true; clearTimeout(timer); sock.destroy(); resolve(v); };
    const timer = setTimeout(() => end(null), wait);
    sock.on('connect', () => sock.write(question.length.toString(16).padStart(4, '0') + question));
    sock.on('data', (d) => {
      got = Buffer.concat([got, d]);
      if (got.length < 8) return;
      const size = got.toString('latin1', 4, 8);
      if (got.toString('latin1', 0, 4) !== 'OKAY' || !/^[0-9a-f]{4}$/i.test(size)) return end(null);
      if (got.length >= 8 + parseInt(size, 16)) end(got.toString('utf8', 8, 8 + parseInt(size, 16)));
    });
    sock.on('error', () => end(null)); sock.on('close', () => end(null));
  });
}

/** `adb devices` output -> [{ serial, state }] (state: device | unauthorized | offline | ...) */
function parseDevices(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^(\S+)\t(\S+)/.exec(line.trim() ? line : '');
    if (m && m[1] !== 'List') out.push({ serial: m[1], state: m[2] });
  }
  return out;
}

/**
 * The clock map: phone clock (ns) -> this PC's monotonic epoch (ms), from PING / PONG.
 * add(t0, t3, phoneNs): a PONG; at(phoneNs): PC ms, or null before the first PONG.
 */
class PhoneClock {
  constructor(windowMs = CLOCK_WINDOW_MS) { this.windowMs = windowMs; this.samples = []; this.offset = null; this.rtt = null; }
  reset() { this.samples = []; this.offset = null; this.rtt = null; }
  add(t0, t3, phoneNs) {
    const rtt = t3 - t0;
    if (!(rtt >= 0) || rtt > 2000) return;
    this.samples.push({ t: t3, rtt, offset: t0 + rtt / 2 - Number(phoneNs) / 1e6 });
    while (this.samples.length && this.samples[0].t < t3 - this.windowMs) this.samples.shift();
    let best = this.samples[0];
    for (const s of this.samples) if (s.rtt < best.rtt) best = s;
    this.offset = best.offset; this.rtt = best.rtt;
  }
  at(phoneNs) { return this.offset === null ? null : Number(phoneNs) / 1e6 + this.offset; }
}

/**
 * The OBS helper: where the phone's camera picture is served on this PC, for the host to paste into OBS as a Browser
 * Source. port = the place the VTuber inside LIVE Link listens on (0 = it is not open).
 * -> { url, width, height, text }   (url '' while the VTuber is closed)
 */
const OBS_PAGE = 'phone-cam.html', OBS_W = 1080, OBS_H = 1920, SHOW_PORT = 8791;
function phoneObs(port) {
  const p = Number(port);
  if (!Number.isInteger(p) || p < 1024 || p > 65535) return { url: '', width: OBS_W, height: OBS_H, text: 'Press Open VTuber first: the camera\'s address for OBS shows here.' };
  const url = 'http://127.0.0.1:' + p + '/' + OBS_PAGE;
  let text = 'In OBS, once: Sources, +, Browser. Paste this as the URL, width ' + OBS_W + ', height ' + OBS_H + '.';
  if (p !== SHOW_PORT) text += ' The VTuber is on another place than usual this time: if the picture stays empty next show, paste the address again.';
  return { url, width: OBS_W, height: OBS_H, text };
}

const CLOCK_SANE_MS = 5000;          // a capture time further than this from now is on the wrong clock
const THERMAL = ['cool', 'warm', 'getting hot', 'hot', 'too hot', 'too hot', 'too hot'];

/**
 * The card, in plain words: { show, tone: 'off' | 'wait' | 'ok' | 'on' | 'fix', title, text, button, on, stats }.
 * s = PhoneLink.getState(). One line, one button.
 */
function phoneCard(s) {
  // (the OBS helper shows while the phone is switched on: that is when the host sets the picture up)
  const card = (tone, text, button) => ({ show: true, tone, title: 'Phone camera', text, button, on: !!(s && s.on), stats: s && s.live ? statsOf(s) : null, obs: s && s.on ? phoneObs(s.obsPort) : null });
  if (!s) return { show: false };
  if (!s.on) return card('off', 'Use your phone as the show\'s camera and tracker: plug it in with its cable and open RV Tracker on it.', 'Use phone');
  const stop = 'Stop phone';
  if (s.adb === 'missing') return card('fix', 'The phone tool (adb) is not on this computer. Ask us to set it up.', stop);
  if (s.adb === 'no-device') return card('fix', 'No phone found. Plug the phone into this computer with its cable.', stop);
  if (s.adb === 'unauthorized') return card('fix', 'Tap Allow on the phone ("Allow USB debugging?", and tick "Always allow from this computer").', stop);
  if (s.adb === 'many') return card('fix', 'More than one phone is plugged in. Leave only the show phone connected.', stop);
  if (s.adb === 'offline') return card('wait', 'The phone is waking up. Unlock it.', stop);
  if (s.problem === 'proto') return card('fix', 'The RV Tracker app on the phone is a newer kind than this LIVE Link understands. Update LIVE Link.', stop);
  if (s.problem === 'auth') return card('fix', 'The phone did not accept this computer. Pair again with the code on the phone.', stop);
  if (!s.live) return card('wait', s.adb === 'ok' && s.tries >= 2 ? 'Open RV Tracker on the phone (it starts sending by itself).' : 'Looking for the phone...', stop);
  const st = statsOf(s), warn = [];
  if (st.stale) warn.push('Phone readings have stopped updating.');
  if (st.battery !== null && st.battery <= 20) warn.push(st.battery <= 10 ? 'Battery very low.' : 'Battery low.');
  if (st.plugged === false) warn.push('The phone is not charging.');
  else if (st.plugged && !st.full && st.charging === false) warn.push('Power connected. Charging paused.');
  if (st.thermal >= 2) warn.push('The phone is ' + THERMAL[Math.min(6, st.thermal)] + ': give it air.');
  // A saver or heat guard can change the requested rate after the startup handshake.
  const askedFps = s.phone && Number(s.phone.fps) > 0 ? Number(s.phone.fps) : 30;
  const wantFps = st.workLevel || s.status?.warm === true ? Math.min(30, askedFps) : askedFps;
  if (st.camFps !== null && st.camFps < wantFps * 0.8) warn.push('The phone camera runs at ' + Math.round(st.camFps) + ' a second.');
  if (st.error) warn.push('The phone says: ' + String(st.error).slice(0, 80));
  const parts = ['camera ' + (st.camFps === null ? '?' : Math.round(st.camFps)) + ' a second', 'face ' + Math.round(st.face), 'hands ' + Math.round(st.hands)];
  if (st.videoStandby) parts.push('video paused');
  else if (st.video > 0) parts.push('video ' + Math.round(st.video));
  if (st.delayMs !== null) parts.push('delay ' + Math.round(st.delayMs) + ' ms');
  if (st.tempC !== null) parts.push(st.tempC.toFixed(0) + ' C');
  if (s.slow?.text) warn.push(s.slow.text);
  const summary = 'Phone connected: ' + parts.join(', ') + '.';
  const line = warn.length ? warn.join(' ') : st.heatLevel ? 'Quality returns in steps as the phone cools.'
    : st.saver ? 'Battery saver is on in the RV Tracker app. Your usual camera settings are saved.'
    : !s.status ? 'Waiting for phone readings.' : '';
  // Keep frequent changes in the readouts. Announce only a changed warning to a screen reader.
  return { ...card(warn.length > (s.slow?.text ? 1 : 0) || s.slow?.text && !st.workLevel ? 'fix' : 'on', line ? summary + ' ' + line : summary, stop), notice: line };
}
function statsOf(s) {
  const stale = s.statusStale === true;
  const p = stale ? {} : (s.status || {});
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const bounded = (v, hi) => Number.isInteger(v) && v >= 0 && v <= hi ? v : null;
  const plugged = typeof p.plugged === 'boolean' ? p.plugged : null;
  const charging = typeof p.charging === 'boolean' ? p.charging : null;
  const full = p.full === true && plugged === true;
  const power = plugged === null ? 'Power unknown' : !plugged ? 'Unplugged' : full ? 'Full'
    : charging === true ? 'Charging' : charging === false ? 'Charge paused' : 'Plugged in';
  const saver = p.batterySaver === true, heatLevel = bounded(p.heatLevel, 2) || 0;
  const workLevel = Math.max(heatLevel, saver ? 1 : 0, bounded(p.workLevel, 2) || 0);
  const profile = heatLevel === 2 ? 'Heat guard · 10/s'
    : heatLevel === 1 ? (p.thermal >= 2 ? 'Heat guard · 15/s' : 'Reduced rate · 15/s')
    : saver ? 'Saver · 15/s' : p.warm === true ? 'Warm profile · up to 30/s' : '';
  return {
    camFps: num(p.camFps), face: s.rates.face, hands: s.rates.hands, video: s.rates.video, mbps: s.rates.mbps, delayMs: num(s.delayMs), rttMs: num(s.rttMs),
    tempC: num(p.batteryC), thermal: bounded(p.thermal, 6), battery: bounded(p.battery, 100), plugged, charging, full, power,
    saver, heatLevel, workLevel, profile, stale, handsIdle: saver && p.handsActive === false,
    videoStandby: p.videoLease === true && p.videoStandby === true,
    trackerVersion: typeof s.phone?.version === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s.phone.version) ? s.phone.version : '',
    delegate: typeof p.delegate === 'string' ? p.delegate.slice(0, 12) : '', error: typeof p.error === 'string' ? p.error : '',
  };
}

class PhoneLink extends EventEmitter {
  /**
   * opts: sink(channel 't' | 'v', Buffer)  where the messages go (relay form); may be set later with setSink
   *       adbPath, adb (false = never run adb), host ('127.0.0.1'), trackPort, videoPort, auth: { token } | { code }
   *       log(level, text), onChange()   (the card changed)
   *       for tests: exec(file, args, cb(err, stdout)), connect(port, host) -> socket, wall() (Date.now), mono()
   *       ask(question) -> text | null: createAdbAsk(); without it the phone tool is started for every look
   */
  constructor(opts = {}) {
    super();
    this.sink = typeof opts.sink === 'function' ? opts.sink : null;
    this.adbPath = opts.adbPath || DEFAULT_ADB;
    this.useAdb = opts.adb !== false;
    this.host = opts.host || '127.0.0.1';
    this.trackPort = Number(opts.trackPort) || TRACK_PORT;
    this.videoPort = Number(opts.videoPort) || VIDEO_PORT;
    if (NEVER_PORTS.has(this.trackPort) || NEVER_PORTS.has(this.videoPort)) throw new Error('phone-link: that port belongs to the show');
    this.auth = opts.auth || null;
    this.log = opts.log || (() => {});
    this.onChange = typeof opts.onChange === 'function' ? opts.onChange : null;
    this.exec = opts.exec || ((file, args, cb) => execFile(file, args, { timeout: ADB_TIMEOUT_MS, windowsHide: true }, (err, stdout) => cb(err, String(stdout || ''))));
    this.ask = typeof opts.ask === 'function' ? opts.ask : null;
    this._fastUntil = this._nextProgramAt = -Infinity;
    this.connect = opts.connect || ((port, host) => net.connect({ port, host }));
    this.wall = opts.wall || (() => Date.now());
    this.mono = opts.mono || (() => performance.timeOrigin + performance.now());
    this.handsNeeded = true; this.lastNeedAt = -Infinity; this.lastNeed = null;
    this.videoNeeded = null; this.lastVideoNeed = null; this.videoNeedAt = -Infinity; this.videoWakeAt = -Infinity;
    this.videoWakePending = false;
    this.on_ = false;
    this.obsPort = 0;                                 // the VTuber's place on this PC (for the OBS helper's address only)
    this.adb = this.useAdb ? 'idle' : 'direct';      // idle | missing | no-device | unauthorized | offline | many | ok | direct
    this.serial = '';
    this.forwarded = '';
    this.problem = null;                              // proto | auth
    this.hello = null; this.status = null; this.statusAt = null; this.lastNeed = null; this.handWakePending = false; this.videoConfig = null;
    this.clock = new PhoneClock();
    // the phone's OTHER clock (PONG carries both: boot time and monotonic). A stream stamped on the clock HELLO does
    // not name (seen on the first real phone: the video encoder's stamps) lands hours off; it is then read on this one.
    this.clockAlt = new PhoneClock();
    this.altClock = { t: false, v: false };
    this.wallDelta = null;                            // wall clock - mono clock, ms (the largest seen in the window: Date.now() rounds down)
    this._wallSamples = [];
    this.c = { t: this._newConn('t'), v: this._newConn('v') };
    this.n = { face: 0, hands: 0, video: 0, vbytes: 0, delaySum: 0, delayN: 0 };
    this.rates = { face: 0, hands: 0, video: 0, mbps: 0 };
    this.delayMs = null;
    this.total = { face: 0, hands: 0, video: 0, reconnects: 0, noClock: 0, sinkErrors: 0 };
    this.tries = 0;
    this._timers = {}; this._run = 0;
    this._pingId = 0; this._pings = new Map();
    this._minute = { face: 0, hands: 0, video: 0, n: 0, delay: 0, delayN: 0 };
    this._cardKey = '';
    this.slow = null; this._slowWatch = typeof opts.slowWatch === 'function' ? opts.slowWatch : null;      // why tracking runs under 30 a second: phone-rate.js watch()
    this._sticky = { hello: null, vcfg: null, csd: null };      // the newest of each, for a VTuber that starts later (replay)
  }
  _newConn(ch) { return { ch, sock: null, state: 'off', lastAt: 0, fails: 0, timer: null, gotHello: false, authed: false }; }
  setSink(fn) { this.sink = typeof fn === 'function' ? fn : null; }
  /** where the VTuber listens now (0 = closed): only ever shown as the OBS address on the card */
  setObsPort(port) { const p = Number(port) || 0; if (p === this.obsPort) return; this.obsPort = p; this._changed(); }
  get live() { return this.c.t.state === 'open' && this.c.t.gotHello && this.clock.offset !== null; }
  getState() {
    return {
      on: this.on_, obsPort: this.obsPort, adb: this.adb, serial: this.serial ? this.serial.slice(0, 4) + '...' : '', problem: this.problem, live: this.live, tries: this.tries,
      track: this.c.t.state, video: this.c.v.state, rates: { ...this.rates }, delayMs: this.delayMs, rttMs: this.clock.rtt, altClock: { ...this.altClock },
      status: this.status ? { ...this.status } : null,
      statusStale: this.live && this.mono() - (this.statusAt ?? this.c.t.openedAt) > 5000,
      phone: this.hello ? { device: String(this.hello.device || '').slice(0, 40), version: String(this.hello.version || '').slice(0, 20), fps: this.hello.camera && this.hello.camera.fps, clock: this.hello.clock } : null,
      slow: this.live ? this.slow : null,
      videoConfig: this.videoConfig ? { ...this.videoConfig } : null, total: { ...this.total },
    };
  }
  card() { return phoneCard(this.getState()); }
  _changed() {
    const key = JSON.stringify(this.card());
    if (key === this._cardKey) return;
    this._cardKey = key;
    this.emit('state', this.getState());
    if (this.onChange) { try { this.onChange(); } catch { /* the listener's problem */ } }
  }

  // ---------------------------------------------------------------- on / off
  start() {
    if (this.on_) return;
    this._run++; this.on_ = true; this.problem = null; this.tries = 0;
    this.log('info', 'Phone: switched on (' + (this.useAdb ? 'USB' : this.host) + ')');
    this._timers.sec = setInterval(() => this._second(), 1000);
    this._timers.ping = setInterval(() => this._ping(), PING_EVERY_MS);
    for (const k of ['sec', 'ping']) if (this._timers[k].unref) this._timers[k].unref();
    if (this.useAdb) { this._fastUntil = this.mono() + ADB_FAST_MS; this._timers.adb = setInterval(() => this._adbStep(true), ADB_EVERY_MS); if (this._timers.adb.unref) this._timers.adb.unref(); this._adbStep(); }
    else this._open();
    this._changed();
  }
  stop() {
    if (!this.on_) return;
    this.lastVideoNeed = null; this.videoWakeAt = -Infinity; this.videoWakePending = false;
    this.on_ = false;
    this._scoresOnly=null;
    for (const k of Object.keys(this._timers)) { clearInterval(this._timers[k]); delete this._timers[k]; }
    for (const c of [this.c.t, this.c.v]) {
      clearTimeout(c.timer); c.timer = null;
      const sock = c.sock;
      c.sock = null; c.state = 'off'; c.fails = 0; c.gotHello = false;
      if (sock) { try { sock.destroy(); } catch { /* gone */ } }
    }
    this._sticky.hello = this._sticky.vcfg = this._sticky.csd = null;
    this.n = { face: 0, hands: 0, video: 0, vbytes: 0, delaySum: 0, delayN: 0 };
    this._minute = { face: 0, hands: 0, video: 0, n: 0, delay: 0, delayN: 0 };
    this.adb = this.useAdb ? 'idle' : 'direct'; this.forwarded = ''; this.hello = null; this.status = null; this.statusAt = null; this.lastNeed = null; this.handWakePending = false; this.videoConfig = null;
    this.clock.reset(); this.clockAlt.reset(); this._pings.clear(); this.rates = { face: 0, hands: 0, video: 0, mbps: 0 }; this.delayMs = null;
    this._send('t', relay(T.BYE, 0, Buffer.from('{"reason":"off"}')));      // the tracker goes back to the PC camera at once
    this.log('info', 'Phone: switched off');
    this._changed();
  }

  // ---------------------------------------------------------------- adb
  _adb(args) { return new Promise((resolve) => { try { this.exec(this.adbPath, args, (err, out) => resolve({ err: err || null, out: out || '' })); } catch (e) { resolve({ err: e, out: '' }); } }); }
  /** a program may be started again: 2 s after the last one while the search is new, then 10 s */
  _ranProgram() { const now = this.mono(); this._nextProgramAt = now + (now < this._fastUntil ? ADB_EVERY_MS : this.adb === 'missing' ? ADB_SLOW_MS * 3 : ADB_SLOW_MS) - 100; }
  /** still there? (the routes to the phone; no answer = not known = false) */
  async _routesThere() {
    const rows = this.ask ? await this.ask('host:list-forward') : null;
    const have = String(rows || '').split(/\r?\n/).map((r) => r.trim());
    return [[this.trackPort, TRACK_PORT], [this.videoPort, VIDEO_PORT]].every(([a, b]) => have.includes(this.serial + ' tcp:' + a + ' tcp:' + b));
  }
  async _adbStep(byTimer = false) {
    if (!this.on_ || this._adbBusy) return;
    if (this.c.t.state === 'open' && this.c.v.state !== 'off' && this.adb === 'ok') return;     // connected: adb is left alone
    const run = this._run;
    this._adbBusy = true;
    try {
      const told = this.ask ? await this.ask('host:devices') : null;
      if (!this.on_ || run !== this._run) return;
      const early = byTimer && this.mono() < this._nextProgramAt;
      if (told === null) { if (early) return; this._ranProgram(); }
      const r = told !== null ? { err: null, out: told } : await this._adb(['devices']);
      if (!this.on_ || run !== this._run) return;
      let state;
      if (r.err && (r.err.code === 'ENOENT' || /ENOENT|not found|cannot find/i.test(String(r.err.message || '')))) state = 'missing';
      else {
        const list = parseDevices(r.out), ok = list.filter((d) => d.state === 'device');
        if (ok.length === 1) { state = 'ok'; this.serial = ok[0].serial; }
        else if (ok.length > 1) state = 'many';
        else if (list.some((d) => d.state === 'unauthorized')) state = 'unauthorized';
        else if (list.length) state = 'offline';
        else state = 'no-device';
      }
      if (state !== 'ok') { if (this.adb === 'ok') this._fastUntil = this.mono() + ADB_FAST_MS; this.forwarded = ''; if (state !== this.adb) { this.adb = state; this.log('info', 'Phone: ' + state); this._changed(); } return; }
      if (this.forwarded === this.serial && this._renewForward && await this._routesThere()) this._renewForward = false;
      if (!this.on_ || run !== this._run) return;
      if (this.forwarded !== this.serial || this._renewForward) {
        if (told !== null) { if (early && this._forwardFailed) return; this._ranProgram(); }
        this._renewForward = false;
        // (again after a failed connection: a phone that was unplugged and plugged back in has lost its forwards)
        const a = await this._adb(['-s', this.serial, 'forward', 'tcp:' + this.trackPort, 'tcp:' + TRACK_PORT]);
        if (!this.on_ || run !== this._run) return;
        const b = await this._adb(['-s', this.serial, 'forward', 'tcp:' + this.videoPort, 'tcp:' + VIDEO_PORT]);
        if (!this.on_ || run !== this._run) return;
        this._forwardFailed = !!(a.err || b.err);
        if (this._forwardFailed) { this.forwarded = ''; this.log('warn', 'Phone: adb forward failed'); return; }
        if (this.forwarded !== this.serial) this.log('info', 'Phone: found, ports forwarded');
        this.forwarded = this.serial;
      }
      if (this.adb !== 'ok') { this.adb = 'ok'; this._changed(); }
      this._open();
    } finally { this._adbBusy = false; }
  }

  // ---------------------------------------------------------------- the two connections
  _open() { for (const c of [this.c.t, this.c.v]) if (c.state === 'off' && !c.timer) this._dial(c); }
  _dial(c) {
    if (!this.on_ || c.sock) return;
    c.goodSince = null; c.goodAt = null;
    c.state = 'connecting'; c.gotHello = false; c.authed = false;
    let sock;
    try { sock = this.connect(c.ch === 't' ? this.trackPort : this.videoPort, this.host); }
    catch { this._closed(c, null); return; }
    c.sock = sock;
    const read = makeReader((type, p) => { if (c.sock === sock) this._message(c, type, p); }, () => { try { sock.destroy(); } catch { /* gone */ } });
    sock.on('connect', () => {
      if (c.sock !== sock) return;
      try { sock.setNoDelay(true); } catch { /* not a TCP socket (tests) */ }
      c.state = 'open'; c.lastAt = this.mono(); c.openedAt = c.lastAt;
      if (this.auth) sock.write(json(T.AUTH, this.auth));
      if (c.ch === 't') { this.clock.reset(); this.clockAlt.reset(); this._pings.clear(); this._ping(); }
      else { c.gotHello = true; }
      this._changed();
    });
    sock.on('data', (chunk) => { if (c.sock === sock) { c.lastAt = this.mono(); read(chunk); } });
    sock.on('error', () => {});
    sock.on('close', () => this._closed(c, sock));
  }
  _closed(c, sock) {
    if (sock && c.sock !== sock) return;
    const wasLive = c.state === 'open' && c.gotHello && c.ch === 't';
    c.sock = null; c.state = 'off';
    if (c.ch === 't') { this._scoresOnly=null; this.hello = null; this.status = null; this.statusAt = null; this.lastNeed = null; this.handWakePending = false; this.clock.reset(); this.clockAlt.reset(); if (wasLive) { this.total.reconnects++; this.log('info', 'Phone: connection lost, trying again'); this._send('t', relay(T.BYE, 0, Buffer.from('{"reason":"lost"}'))); } }
    else { this.videoConfig = null; this._sticky.vcfg = this._sticky.csd = null; }
    if (c.ch === 't') { this._sticky.hello = null; this.lastVideoNeed = null; this.videoWakeAt = -Infinity; this.videoWakePending = false; }
    if (!this.on_) return;
    // Recheck forwards once per failed socket, not on every USB poll
    // while waiting out a long backoff.
    if (this.useAdb) this._renewForward = true;
    this.tries++;
    const wait = BACKOFF_MS[Math.min(c.fails, BACKOFF_MS.length - 1)];
    c.fails = Math.min(c.fails + 1, BACKOFF_MS.length - 1);
    if (c.fails === 3) this.log('warn', 'Phone: ' + (c.ch === 't' ? 'tracking' : 'video') + ' keeps dropping, spacing retries up to 10 seconds');
    clearTimeout(c.timer);
    c.timer = setTimeout(() => { c.timer = null; if (!this.on_) return; if (this.useAdb && this.adb !== 'ok') return; this._dial(c); }, wait);
    if (c.timer.unref) c.timer.unref();
    // UI card changes may be coalesced. Ownership detection needs every loss.
    if (wasLive) this.emit('tracking-loss');
    this._changed();
  }
  _drop(c) { if (c.sock) { try { c.sock.destroy(); } catch { /* gone */ } } }
  _send(ch, buf) { if (!this.sink) return; try { this.sink(ch, buf); } catch { this.total.sinkErrors++; } }

  /** capture time in the phone clock -> this PC's wall clock (ms epoch), or null before the clocks are matched */
  atOf(captureNs, ch = 't') {
    const m = this.clock.at(captureNs);
    if (m === null || this.wallDelta === null) return null;
    const at = m + this.wallDelta, now = this.wall();
    if (Math.abs(now - at) <= CLOCK_SANE_MS) return at;
    const a = this.clockAlt.at(captureNs);
    if (a !== null && Math.abs(now - (a + this.wallDelta)) <= CLOCK_SANE_MS) {
      if (!this.altClock[ch]) { this.altClock[ch] = true; this.log('warn', 'Phone: the ' + (ch === 'v' ? 'video' : 'tracking') + ' stamps are on the phone\'s other clock; read on that one'); }
      return a + this.wallDelta;
    }
    return at;
  }
  // A HELLO can arrive before every disconnect. Only sustained traffic on
  // this socket earns back the fast retry. A headless/idle tracker may
  // report STATUS without visible landmarks. A single video frame is not enough.
  _traffic(c) {
    if (!c.fails || !c.gotHello) return;
    const now = c.lastAt;
    if (c.goodSince === null || now < c.goodAt || now - c.goodAt > QUIET_MS) c.goodSince = now;
    c.goodAt = now;
    if (now - c.goodSince >= STABLE_MS) c.fails = 0;
  }
  _message(c, type, p) {
    if (c.ch === 't') {
      if (type === T.FACE || type === T.HANDS) {
        if(type===T.FACE)this._scoresOnly=null;
        if (!c.gotHello || p.length < 20) return;
        this._traffic(c);
        const at = this.atOf(p.readBigInt64LE(4));
        if (at === null) { this.total.noClock++; return; }
        if (type === T.FACE) {
          this.n.face++; this.total.face++;
          // Keep only eligibility for the host's explicit repair, never a copy
          // of the points, scores or camera image. A new peer cannot reuse it.
          const flags=p[16], header=p.length-104-((flags&2)?64:0);
          this._scoresOnly=this.hello?.settings?.mesh===false&&(flags===9||flags===11)&&(header===20||header===22)&&
            p.readUInt16LE(12)>0&&p.readUInt16LE(14)>0
            ? {hello:this.hello,socket:c.sock,at:at-this.wallDelta} : null;
          // The relay needs wall time, but a duration must use one clock.
          // Undo the wall offset after atOf has selected the phone clock.
          // The midpoint estimate is uncertain by up to half a round trip.
          const age = this.mono() - (at - this.wallDelta);
          const uncertainty = (this.clock.rtt || 0) / 2 + 1;
          if (age >= -uncertainty && age <= CLOCK_SANE_MS) {
            this.n.delaySum += Math.max(0, age); this.n.delayN++;
          }
        }
        else { this.n.hands++; this.total.hands++; }
        this._send('t', relay(type, at, p));
      } else if (type === T.PONG) {
        if (p.length < 28) return;
        const id = p.readUInt32LE(0), t0 = this._pings.get(id);
        if (t0 === undefined) return;
        this._pings.delete(id);
        const mono = !!(this.hello && this.hello.clock === 'monotonic'), t3 = this.mono();
        const was = this.clock.offset === null;
        this.clock.add(t0, t3, mono ? p.readBigInt64LE(20) : p.readBigInt64LE(12));
        this.clockAlt.add(t0, t3, mono ? p.readBigInt64LE(12) : p.readBigInt64LE(20));
        if (was && this.clock.offset !== null) this._changed();
      } else if (type === T.HELLO) {
        let h = null; try { h = JSON.parse(p.toString('utf8')); } catch { h = null; }
        if (!h || h.proto !== PROTO) { this.problem = 'proto'; this.log('warn', 'Phone: a protocol this LIVE Link does not speak'); this._drop(c); this._changed(); return; }
        if (h.auth === 'required' && !this.auth) { this.problem = 'auth'; this._drop(c); this._changed(); return; }
        this._scoresOnly=null;
        this.problem = null; this.hello = h; c.gotHello = true; this.tries = 0;
        this.log('info', 'Phone: connected (' + String(h.device || 'phone').slice(0, 40) + ', app ' + String(h.version || '?').slice(0, 20) + ', camera ' + (h.camera && h.camera.fps) + ' a second)');
        this._sticky.hello = relay(T.HELLO, 0, p);
        this._send('t', this._sticky.hello);
        this._changed();
      } else if (type === T.STATUS) {
        let s = null; try { s = JSON.parse(p.toString('utf8')); } catch { s = null; }
        if (s && typeof s === 'object') { this._traffic(c); this.status = s; this.statusAt = this.mono(); this._syncHands(); this._syncVideo(); this._send('t', relay(T.STATUS, 0, p)); }
      } else if (type === T.AUTH_OK) {
        let a = null; try { a = JSON.parse(p.toString('utf8')); } catch { a = null; }
        if (a && a.ok) { c.authed = true; if (a.token) this.emit('token', String(a.token)); }
        else { this.problem = 'auth'; this._drop(c); this._changed(); }
      }
      return;
    }
    // the video connection
    if (type === T.VIDEO_FRAME) {
      if (p.length < 9) return;
      const at = this.atOf(p.readBigInt64LE(0), 'v');
      this.n.video++; this.n.vbytes += p.length - 9; this.total.video++;
      if (p.length > 9) this._traffic(c);
      this._send('v', relay(type, at === null ? 0 : at, p));
    } else if (type === T.VIDEO_CONFIG) {
      let v = null; try { v = JSON.parse(p.toString('utf8')); } catch { v = null; }
      if (v && v.codec === 'h264') { this.videoConfig = { w: Number(v.w) || 0, h: Number(v.h) || 0, rotation: Number(v.rotation) || 0, fps: Number(v.fps) || 0 }; this._sticky.vcfg = relay(type, 0, p); this._send('v', this._sticky.vcfg); this._changed(); }
    } else if (type === T.VIDEO_CSD) { this._sticky.csd = relay(type, 0, p); this._send('v', this._sticky.csd); }
  }

  /** the VTuber (re)started: it gets the phone's HELLO and the video's settings again, and the phone is asked for a key frame */
  replay(trackingOnly = false) {
    if (!this.live) return false;
    if (trackingOnly === true && !this._sticky.hello) return false;
    if (this._sticky.hello) this._send('t', this._sticky.hello);
    if (trackingOnly === true) return true;
    this.replayVideoHeaders();
    return true;
  }
  replayVideoHeaders() {
    if (!this.live || this.c.v.state !== 'open' || !this._sticky.vcfg || !this._sticky.csd) return false;
    this._send('v', this._sticky.vcfg);
    this._send('v', this._sticky.csd);
    this.keyframe();
    return true;
  }

  // ---------------------------------------------------------------- PC -> phone
  /** ask the phone for a key frame now (a page that just joined, or a decode error) */
  keyframe() { const s = this.c.v.sock; if (s && this.c.v.state === 'open') { try { s.write(frame(T.KEYFRAME_REQ)); return true; } catch { /* closing */ } } return false; }
  // Only the paired private board uses these hints. Keep the second socket
  // open and retain decoder headers. Never change the host's saved settings.
  setVideoNeeded(needed) {
    this.videoNeeded = needed !== false;
    this._syncVideo();
  }
  _syncVideo() {
    if (!this.live || this.videoNeeded === null || this.status?.videoLease !== true ||
        typeof this.status.videoStandby !== 'boolean' || this.statusAt === null || this.mono() - this.statusAt > 3500) {
      this.lastVideoNeed = null;
      this.videoWakePending = false;
      return;
    }
    const need = this.videoNeeded, now = this.mono();
    if (need && this.lastVideoNeed) {
      // One extra wake only when a NEW Android report still says asleep.
      // Use existing STATUS ticks. Never extend the silent-video timeout,
      // open a socket, retry after preview closes or change phone settings.
      const age = now - this.videoNeedAt;
      if (!this.videoWakePending || this.statusAt <= this.videoNeedAt) return;
      if (!this.status.videoStandby || age >= QUIET_MS) { this.videoWakePending = false; return; }
      if (this.statusAt - this.videoNeedAt < 800) return;
      this.videoWakePending = false;
      this.config({videoNeeded:true});
      return;
    }
    if (!need && this.lastVideoNeed === false && now - this.videoNeedAt < 2500) return;
    if (this.config({ videoNeeded: need })) {
      if (need && (this.lastVideoNeed === false || this.status.videoStandby)) this.videoWakeAt = now;
      this.videoWakePending = need;
      this.lastVideoNeed = need;
      this.videoNeedAt = now;
    }
  }
  // Only the new tracker's explicit saver status enables this hint. It is sent
  // immediately on a mode change, then renewed every 3 s while hands are idle.
  setHandsNeeded(needed) {
    this.handsNeeded = needed !== false;
    this._syncHands();
  }
  _syncHands() {
    if (!this.live || this.status?.batterySaver !== true || typeof this.status?.handsActive !== 'boolean') {
      this.lastNeed = null;
      this.handWakePending = false;
      return;
    }
    const need = this.handsNeeded, now = this.mono();
    if (need && this.lastNeed) {
      // One missed wake could leave fingers asleep until the 7 s saver
      // lease expires. Only retry on a newer status that still says idle.
      // No timers, extra connections, or work after acknowledgment.
      if (!this.handWakePending || this.statusAt <= this.lastNeedAt) return;
      if (this.status.handsActive || now - this.lastNeedAt >= QUIET_MS) {
        this.handWakePending = false;
        return;
      }
      if (this.statusAt - this.lastNeedAt < 800) return;
      this.handWakePending = false;
      this.config({ handsNeeded: true });
      return;
    }
    if (!need && this.lastNeed === false && now - this.lastNeedAt < 3000) return;
    if (this.config({ handsNeeded: need })) {
      this.handWakePending = need;
      this.lastNeed = need;
      this.lastNeedAt = now;
    }
  }
  // One supported CONFIG field for a paired host at the desk. A socket
  // write only requests the change. The stage still waits for real points.
  _canEnableFacePoints() {
    const h=this.hello,c=this.c.t,q=this._scoresOnly,now=this.mono();
    if(!this.on_||!this.useAdb||this.host!=='127.0.0.1'||this.adb!=='ok'||
       !this.serial||this.forwarded!==this.serial||this.problem||!this.live||
       !c.sock||c.sock.destroyed||c.sock.writable===false||!q||q.hello!==h||q.socket!==c.sock||
       h?.app!=='rv-phone-tracker'||h.proto!==PROTO||
       !(h.auth==='none'||(h.auth==='required'&&c.authed))||
       h.settings?.mesh!==false||h.features?.mesh!==false||
       !Number.isFinite(now-q.at)||now-q.at<-(1+(this.clock.rtt||0)/2)||now-q.at>650)return false;
    return true;
  }
  async enableFacePoints(authorize) {
    // A forwarded ADB port alone can point to a wireless device or
    // emulator. Verify the current USB target on this one explicit press.
    if(this._pointsPending||typeof authorize!=='function'||!this._canEnableFacePoints()||
       this.mono()-(this._lastPointsRequest??-Infinity)<5000)return false;
    const run=this._run,socket=this.c.t.sock,h=this.hello,serial=this.serial;
    this._pointsPending=true;
    try {
      if(!authorize())return false;
      this._lastPointsRequest=this.mono();
      const {err,out}=await this._adb(['-d','get-serialno']);
      if(err||String(out).trim()!==serial||serial==='unknown'||this.serial!==serial||
         this._run!==run||this.c.t.sock!==socket||this.hello!==h||!authorize()||
         !this._canEnableFacePoints())return false;
      this._scoresOnly=null;
      return this.config({mesh:true});
    }catch{return false;}
    finally{this._pointsPending=false;}
  }
  /** settings for the phone (PROTOCOL.md CONFIG keys); unknown keys are dropped here */
  config(patch) {
    const KEYS = ['fps', 'bitrate', 'exposure', 'shutterUs', 'iso', 'portrait', 'mesh', 'analysisLong', 'cameraId', 'videoHeight', 'delegate'], out = {};
    for (const k of KEYS) if (patch && patch[k] !== undefined) out[k] = patch[k];
    if (typeof patch?.handsNeeded === 'boolean') out.handsNeeded = patch.handsNeeded;
    if (typeof patch?.videoNeeded === 'boolean' && this.status?.videoLease === true) out.videoNeeded = patch.videoNeeded;
    const s = this.c.t.sock;
    if (!Object.keys(out).length || !s || this.c.t.state !== 'open') return false;
    try { s.write(json(T.CONFIG, out)); return true; } catch { return false; }
  }
  _ping() {
    const mono = this.mono(), d = this.wall() - mono;
    this._wallSamples.push({ t: mono, d });
    while (this._wallSamples.length && this._wallSamples[0].t < mono - CLOCK_WINDOW_MS) this._wallSamples.shift();
    let best = -Infinity; for (const s of this._wallSamples) if (s.d > best) best = s.d;
    this.wallDelta = best;
    const c = this.c.t;
    if (c.state !== 'open' || !c.sock) return;
    const id = (++this._pingId) >>> 0, b = Buffer.alloc(12);
    b.writeUInt32LE(id, 0); b.writeDoubleLE(mono, 4);
    this._pings.set(id, mono);
    if (this._pings.size > 40) this._pings.delete(this._pings.keys().next().value);
    try { c.sock.write(frame(T.PING, b)); } catch { /* closing */ }
  }
  // The phone's own numbers about its speed: figures and yes / no only.
  _phoneSays() {
    const s = this.status || {}, n = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : '?');
    return `camera ${n(s.camFps)}/s, phone read face ${n(s.faceFps)}/s ${n(s.faceMs)} ms hands ${n(s.handFps)}/s ${n(s.handMs)} ms, saver ${s.batterySaver === true ? 'on' : s.batterySaver === false ? 'off' : '?'} heat level ${n(s.heatLevel)} work level ${n(s.workLevel)}, ` +
      `reason ${this.slow ? this.slow.code : 'none'}`;
  }
  _why(now) {
    if (!this._slowWatch) return;
    const s = this.status || {}, before = this.slow?.code || '';
    this.slow = this._slowWatch(now, this.live ? { face: this.rates.face, hands: this.rates.hands, camFps: s.camFps, ownFace: s.faceFps, ownHands: s.handFps,
      faceMs: s.faceMs, handMs: s.handMs, saver: s.batterySaver === true, heatLevel: s.heatLevel, workLevel: s.workLevel, thermal: s.thermal,
      stale: !this.status || now - this.statusAt > 5000 } : null);
    const code = this.slow?.code || '';
    if (code === before) return;
    if (code) this.log('warn', `Phone: tracking is slow (${code}). ${this.slow.text} ${this._phoneSays()}`);
    else if (this.live) this.log('info', 'Phone: tracking is back to full speed');
  }
  _second() {
    const now = this.mono(), n = this.n;
    this.rates = { face: n.face, hands: n.hands, video: n.video, mbps: Math.round(n.vbytes * 8 / 1e5) / 10 };
    this.delayMs = n.delayN ? n.delaySum / n.delayN : null;
    const m = this._minute;
    m.face += n.face; m.hands += n.hands; m.video += n.video; m.n++; if (n.delayN) { m.delay += n.delaySum / n.delayN; m.delayN++; }
    this.n = { face: 0, hands: 0, video: 0, vbytes: 0, delaySum: 0, delayN: 0 };
    this._why(now);
    // a connection with nothing on it: the phone app froze, the cable is half out. Open it again.
    const t = this.c.t, v = this.c.v;
    if (t.state === 'open' && (t.gotHello ? now - t.lastAt > QUIET_MS : now - t.openedAt > HELLO_WAIT_MS)) this._drop(t);
    // Intentional silence is valid only while a fresh tracker STATUS confirms
    // it. On wake, allow one normal reconnect window for the first key frame.
    const standby = this.live && this.videoNeeded === false && this.lastVideoNeed === false &&
      this.status?.videoLease === true && this.status.videoStandby === true &&
      this.statusAt !== null && now - this.statusAt <= 3500;
    if (v.state === 'open' && this.videoConfig && !standby && now - Math.max(v.lastAt, this.videoWakeAt) > QUIET_MS) this._drop(v);
    if (v.state === 'open' && !this.videoConfig && !standby && now - this.videoWakeAt > QUIET_MS && now - v.openedAt > 15000 && now - v.lastAt > 15000) this._drop(v);      // (a phone that sends no video keeps the connection: asked again every 15 s)
    if (m.n >= 60) {
      if (this.live) {
        const s = this.status || {};
        this.log('info', `Phone: rates face ${(m.face / m.n).toFixed(0)}/s hands ${(m.hands / m.n).toFixed(0)}/s video ${(m.video / m.n).toFixed(0)}/s delay ${m.delayN ? (m.delay / m.delayN).toFixed(0) : '?'} ms rtt ${this.clock.rtt === null ? '?' : this.clock.rtt.toFixed(1)} ms, phone ${s.batteryC === undefined ? '?' : s.batteryC} C thermal ${s.thermal === undefined ? '?' : s.thermal}, ${this._phoneSays()}`);
      }
      this._minute = { face: 0, hands: 0, video: 0, n: 0, delay: 0, delayN: 0 };
    }
    this._changed();
  }
}

module.exports = { PhoneLink, PhoneClock, phoneCard, phoneObs, parseDevices, createAdbAsk, makeReader, relay, frame, T, PROTO, TRACK_PORT, VIDEO_PORT, DEFAULT_ADB, RELAY_HEAD };
