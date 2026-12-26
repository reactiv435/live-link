'use strict';
// Show helpers that ride along with the tap link:
//  - records the host's TikTok LIVE while LIVE Link watches it (recorder.js),
//  - after the LIVE ends, makes and sends the review clips (clip-jobs.js) when the site has clips switched on,
//  - reminds the host now and then to clear old recordings (never deletes anything by itself),
//  - nudges the host when nobody has tapped for 2 minutes during a song ("remind chat: taps fill the bar"),
//  - "Clip that": the host marks moments while recording; each becomes a phone clip after the LIVE (kept on this PC).
// 2.0.8: the video address is also asked for with the host's TikTok sign-in (tiktok-signin.js) when there is one, and
//  the back-up recording of the stream window (capture.js) is switched on/off and started from here.
// Electron-free: main.js passes paths, and shows the notifications this emits.

const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const { Recorder, FAILURE_TEXT, cleanErr, CAPTURE_FILE, MIN_FREE_BYTES } = require('./recorder');
const { ClipJobs, deliveryState, countSentWithGaps } = require('./clip-jobs');

// Only inspect the records that can supply the direct picture. TikTok's
// older room-scoped responses may contain links with no owner metadata.
// Never use a contradictory result, even from a cached or signed-in lookup.
function streamMatches(answer, room, handle) {
  const d = answer?.data, page = answer?.liveRoomUserInfo;
  const normalize = v => String(v || '').trim().replace(/^@/, '').toLowerCase();
  const userMatches = u => {
    const name = normalize(u?.unique_id || u?.uniqueId || u?.display_id || u?.displayId);
    return !name || name === normalize(handle);
  };
  if (![page?.user, d?.user, answer?.user].every(userMatches)) return false;
  const records = [answer, d, page?.liveRoom, answer?.liveRoom, d?.liveRoom, d?.room_info, answer?.room_info];
  return records.every(r => {
    if (!r) return true;
    if (!userMatches(r.owner)) return false;
    if (!room) return true;
    const ids = [r.roomIdStr, r.room_id_str, r.roomId, r.room_id];
    // id_str on a user object identifies the user, not the performance.
    if (r.stream_url || r.multi_stream_url || r.streamData || r.flv_pull_url || r.hls_pull_url || r.owner)
      ids.push(r.id_str);
    return ids.every(id => id == null || id === '' || String(id) === '0' || String(id) === room ||
      (Number.isInteger(id) && !Number.isSafeInteger(id) && ids.includes(room)));
  });
}
const { streamCandidates, whyNoStream, roomFlags } = require('./stream-url');

const NUDGE_QUIET_MS = 120000;              // no taps for 2 min during a song...
const NUDGE_GAP_MS = 10 * 60000;            // ...at most one nudge per 10 min
const CLIP_DELAY_MS = 90000;                // after a LIVE ends, give the site time to close its last review
const REMIND_TOTAL_BYTES = 50 * 1024 ** 3;  // remind when recordings use more than 50 GB...
const REMIND_FREE_BYTES = 30 * 1024 ** 3;   // ...or the disk has less than 30 GB free
const REMIND_EVERY_MS = 14 * 24 * 3600000;  // and not more than every 2 weeks
const RETRY_LATER_MS = 30 * 60000;          // clips still owed after a run: try again in 30 min (3 times per app run)
const RESUME_WINDOW_MS = 7 * 24 * 3600000;  // unfinished clips of recordings up to a week old are picked up after a restart
const WAF_COOLDOWN_MS = 10 * 60000;         // TikTok sent its bot check instead of the LIVE page: leave the page alone 10 min
const REFUSED_COOLDOWN_MS = 5 * 60000;      // a source answered 403/429: leave it alone 5 min (asking more extends a block)
const ERROR_COOLDOWN_MS = 15000;            // any other failed request: not again for 15 s
// The fewest ms between two asks of a source. Room info (webcast room/info) is the main one and may follow the recorder's
// pace (every 4 s at the start of a LIVE); api-live and the LIVE page are TikTok's lookup pages, which it rate-limits per
// network (the tap link needs them too), so they are asked at most every 30 s. In between, their last answer counts.
// The signed-in copies (2.0.8) follow the same pace.
const MIN_EVERY_MS = { room: 0, api: 30000, page: 30000, kept: 0, room_auth: 0, api_auth: 30000, page_auth: 30000, euler: 60000 };
// Sources that don't go through this computer's network (so they say nothing about it being blocked).
const OFF_NETWORK_SOURCES = new Set(['kept room info', 'tiktok', 'sign server']);
// Answers that mean "TikTok is refusing this network", not "there is no video".
const BLOCK_CODES = new Set(['waf', 'http_403', 'http_429', 'timeout', 'network']);
// Answers that say who may watch the LIVE (and list no video for anyone else).
const GATED_CODES = new Set(['sub_only', 'paid', 'gated']);
// Why this computer isn't recording the LIVE, as status reason codes for the site (^[a-z_]{1,40}$).
const ISSUE_TEXT = {
  ...FAILURE_TEXT,
  recording_disk_full: 'Not recording: less than 2 GB free on the recordings drive',
  recorder_missing: 'Not recording: this copy of LIVE Link is missing its recorder (ffmpeg)',
  recording_folder: "Not recording: LIVE Link can't write to the recordings folder",
  // Not a failure: the back-up is recording the host's stream window because TikTok sent no video.
  recording_window_capture: "Recording the host's stream window instead of TikTok's video (back-up recording)",
};
// Reasons the host can fix by signing in to TikTok inside LIVE Link (the red card offers the button for these).
const SIGNIN_REASONS = new Set(['tiktok_signin_needed', 'stream_restricted', 'stream_blocked']);

// A failed TikTok request -> { code, http, message } for the log and session.json. got (the connector's HTTP client)
// puts the status in response.statusCode; the connector may wrap the original error.
function errInfo(e) {
  const inner = (e && (e.exception || e.cause)) || null;
  const http = Number((e && e.response && e.response.statusCode) || (inner && inner.response && inner.response.statusCode) || (e && e.statusCode) || 0) || null;
  const message = cleanErr((e && e.message) || e) + (inner && inner.message && inner.message !== (e && e.message) ? ` (${cleanErr(inner.message, 120)})` : '');
  const raw = String((e && e.code) || (inner && inner.code) || '');
  let code = 'error';
  if (raw === 'waf' || raw === 'no_room_data') code = raw;
  else if (raw === 'euler') return { code: 'euler', http: null, message: message.slice(0, 200) };   // the sign server's own no (its code is not an HTTP status)
  else if (http) code = `http_${http}`;
  else if (/ETIMEDOUT|ESOCKETTIMEDOUT|timed? ?out/i.test(raw + ' ' + message)) code = 'timeout';
  else if (/ENOTFOUND|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENETUNREACH|socket hang up/i.test(raw + ' ' + message)) code = 'network';
  else if (/blocked|captcha|SIGI_STATE/i.test(message)) code = 'waf';
  return { code, http, message: message.slice(0, 200) };
}

// How one source's answer reads in the window and the status (short, no links).
function tryText(t) {
  const what = t.code === 'restricted' ? 'status 4003110 (restricted)'
    : t.code === 'waf' ? "TikTok's bot check (WAF page)"
    : t.code === 'ended' ? 'says the LIVE ended'
    : t.code === 'no_stream_data' ? 'no video links'
    : t.code === 'sub_only' ? 'subscribers only' : t.code === 'paid' ? 'paid event' : t.code === 'gated' ? 'gated LIVE'
    : t.code === 'cooling_down' ? 'resting after a refusal'
    : t.http ? `HTTP ${t.http}` : t.code === 'tiktok_error' ? cleanErr(t.error, 60) : t.code;
  return `${t.source}: ${what}`;
}

// Bytes of the LIVE itself in a recording folder: the pieces, a back-up capture not yet cut into pieces, or the full-show
// file(s) they were joined into.
function mediaBytes(dir, s) {
  let n = 0;
  const joined = new Set(((s && s.joined && s.joined.files) || []).map((f) => f && f.file).filter(Boolean));
  try {
    for (const f of fs.readdirSync(dir)) {
      if (/^part-\d+-\d+\.mp4$/.test(f) || CAPTURE_FILE.test(f) || joined.has(f)) { try { n += fs.statSync(path.join(dir, f)).size; } catch {} }
    }
  } catch {}
  return n;
}

// Why a recording has nothing in it: what the recorder wrote down (2.0.7+), or worked out from an older session.json
// (2.0.6 saved no reason: no runs = TikTok never gave the video address).
function recordingFailure(s) {
  const d = (s && s.diag) || {};
  const last = d.failure || (Array.isArray(d.failures) && d.failures[d.failures.length - 1]) || null;
  if (last && last.reason) return { reason: last.reason, text: ISSUE_TEXT[last.reason] || last.text || last.reason, detail: last.detail || null };
  const runs = Array.isArray(s && s.runs) ? s.runs : [];
  if (!runs.length) return { reason: 'stream_unavailable', text: 'TikTok never gave LIVE Link the video for this LIVE (no video address)', detail: null };
  return { reason: 'recording_failed', text: 'LIVE Link got a video address from TikTok, but no video arrived', detail: (runs.find((r) => r && r.error) || {}).error || null };
}

function dirBytes(dir) {
  let n = 0;
  try { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); n += f.isDirectory() ? dirBytes(p) : fs.statSync(p).size; } } catch {}
  return n;
}

// The same media failure can be visible on the desk while the chat feed is reconnecting.
function activeRecordingIssue(r) {
  if (r.error === 'folder' || r.error === 'disk_full') {
    const reason = r.error === 'folder' ? 'recording_folder' : 'recording_disk_full';
    return { reason, text: ISSUE_TEXT[reason], detail: null, level: 'problem' };
  }
  if (r.failure) return { reason: r.failure.reason, text: ISSUE_TEXT[r.failure.reason] || r.failure.text, detail: r.failure.detail || null, since: r.failure.since, level: 'problem' };
  if (r.capture) return { reason: 'recording_window_capture', text: ISSUE_TEXT.recording_window_capture, detail: r.capture.source ? `window: ${r.capture.source}` : null, since: r.capture.since, level: 'info' };
  return null;
}

class ShowManager extends EventEmitter {
  // signIn: the host's TikTok sign-in for the recorder (tiktok-signin.js), or null. capture: the back-up screen recorder
  // (main.js; see recorder.js), or null when this app has none.
  constructor({ ctl, link, api, store, recordingAllowed, log = () => {}, ffmpegPath, fontFile, defaultRoot, spawn, fetch, now = Date.now, setTimeout: st = setTimeout, clearTimeout: ct = clearTimeout, clipDelayMs = CLIP_DELAY_MS, signIn = null, capture = null, captureAudio = 'system' }) {
    super();
    this.ctl = ctl; this.link = link; this.api = api; this.store = store; this.log = log;
    this.now = now; this.setTimeout = st; this.clearTimeout = ct;
    // Show 3.1 scopes recording and automatic clip work to the current launch.
    // Legacy clients with no override retain their independent clip policy.
    this.sessionPolicy = recordingAllowed !== undefined;
    this.recordingAllowed = !this.sessionPolicy || recordingAllowed === true;
    if (this.sessionPolicy) capture = null; // TikTok stream only, even with legacy backup settings.
    this.defaultRoot = defaultRoot;
    this.clipDelayMs = clipDelayMs;
    this.signIn = signIn;
    this.captureAudio = captureAudio;   // 'system' (Windows) | 'microphone' (a Mac can't capture its own audio this way)
    this.signedInNow = false;       // the last answer of signIn.signedIn() (kept for the sync parts: the verdict, the card)
    this.captureDriver = capture;
    this.serverNow = () => this.now() + (this.ctl.clockOffset || 0);
    // The recorder's view of the back-up: the host's chosen window (or the automatic pick) is resolved at start time.
    const rec = capture ? {
      pick: () => capture.pick(this.captureSource()),
      start: (o) => capture.start(o),
      stop: () => capture.stop(),
    } : null;
    this.ffmpegOk = !!ffmpegPath && fs.existsSync(ffmpegPath);
    this.recorder = new Recorder({ ...(this.sessionPolicy ? { directOnly:true, failAfterMs:15000, healthEveryMs:1000 } : {}), ffmpegPath, clock: this.serverNow, log, capture: rec, ...(spawn ? { spawn } : {}) });
    this.recorder.captureEnabled = this.captureEnabled();
    this.jobs = new ClipJobs({ api, ffmpegPath, fontFile, log, now: this.now, ...(spawn ? { spawn } : {}), ...(fetch ? { fetch } : {}), getOptions: () => this._clipOptions(), appVersion: (ctl && ctl.appVersion) || null });
    if (this.sessionPolicy) {
      this.jobs.reviewAllowed = dir => this.clipsOn() && this._directRecording(dir);
      this.jobs.reviewHost = () => this._pairedHost();
      this.jobs.waitForRecheck = dir => this.waiting.has(dir);
      // The recording ends on the server clock. A manual pass can start
      // sooner, but must not bring the final website check forward.
      this.jobs.firstReviewAt = (s, at) => Math.min(at, s.endedAt - (this.ctl.clockOffset || 0)) + this.clipDelayMs;
    }
    this.starting = false;
    this.room = null;
    this.clipState = null;          // { dir, phase, index, total, title, sent, failed }
    this.storage = { totalBytes: 0, freeBytes: null, remind: false };
    this.lastTapAt = 0; this.songSince = 0; this.lastTarget = null; this.lastNudgeAt = -Infinity;
    this.clipTimers = new Set();
    this.deferredReviews = new Set();

    this._wireRecorder(this.recorder);
    this.cooldown = new Map();      // stream source -> do not ask before (ms)
    this.lastAnswer = new Map();    // stream source -> { at, entry }: its last answer (for paced sources)
    this._directWarning = null;
    this._recoveries = 0;
    this._lastRecovery = 0;         // Distinguish events even if two rooms each recovered once.
    this._issueKey = '';             // the recording issue last told to the controller ('' = none)
    this.retries = new Map();       // dir -> automatic re-runs this app session (uploads that didn't finish)
    this.waiting = new Set();       // recordings waiting out the short pause before their clips start
    this.deliveryAttention = new Set(); // current host only, clear on receipt or owner change
    this.openReviewEnds = new Map(); // current host only, no review IDs or titles
    this.lastClips = null;          // { dir, sent, failed, total, pending, at }: the last finished clip run, for "safe to close"
    this.jobs.on('progress', (p) => {
      if (this.sessionPolicy && !this._directRecording(p.dir)) {
        this.clipState = null;
        this._emit();
        return;
      }
      if (this.sessionPolicy && (p.phase === 'error' || p.phase === 'done')) {
        if (p.phase === 'error' || p.failed || p.notRecorded || (p.pending && !p.recheckAt))
          this.deliveryAttention.add(p.dir);
        else this.deliveryAttention.delete(p.dir);
      }
      this.clipState = ['done', 'error', 'moments_done', 'fullshow_done', 'capture_done'].includes(p.phase) ? null : p;
      if (p.phase === 'error') this.lastClips = { dir: p.dir, ...(this.sessionPolicy && p.issue === 'access' ? {clipAccess:true} : {}), sent: 0, failed: 0, total: 0, pending: true, notRecorded: false, at: this.now() };
      if (p.phase === 'done') {
        const waitingEnd = this.sessionPolicy && Number.isSafeInteger(p.waitingEnd) && p.waitingEnd>0 ? p.waitingEnd : 0;
        if (waitingEnd) this.openReviewEnds.set(p.dir, waitingEnd);
        else this.openReviewEnds.delete(p.dir);
        this.lastClips = { dir: p.dir, sent: p.sent, failed: p.failed, total: p.total,
          ...(this.sessionPolicy && Number.isSafeInteger(p.withGaps) && p.withGaps>0 && p.withGaps<=p.sent ? {withGaps:p.withGaps} : {}),
          ...(this.sessionPolicy && p.clipAccess ? {clipAccess:true} : {}),
          ...(this.sessionPolicy && p.held>0 ? {held:p.held} : {}),
          ...(this.sessionPolicy && Number.isSafeInteger(p.submissionHolds) && p.submissionHolds > 0 && p.submissionHolds <= p.total
            ? {submissionHolds:p.submissionHolds} : {}),
          ...(this.sessionPolicy && p.sourceBlocked>0 ? {sourceBlocked:p.sourceBlocked} : {}),
          ...(this.sessionPolicy && p.waitingSend > 0 ? {waitingSend:p.waitingSend} : {}),
          ...(this.sessionPolicy && p.diskLow ? {diskLow:true} : {}),
          ...(waitingEnd ? { waitingEnd } : {}), pending: !!p.pending || !!waitingEnd,
          notRecorded: !!p.notRecorded, at: this.now() };
      }
      if (p.phase === 'fullshow_done' && p.ok && p.files) { this.lastFullShow = { dir: p.dir, files: p.files, at: this.now() }; this.emit('fullShowReady', { dir: p.dir, files: p.files }); }
      if (p.phase === 'moments_done' && p.made > 0) this.emit('momentsMade', { dir: p.dir, made: p.made, outDir: p.outDir });
      if (p.phase === 'done' && (p.newSent ?? p.sent) > 0) this.emit('clipsSent', { dir: p.dir, sent: p.newSent ?? p.sent, failed: p.failed });
      if (this.sessionPolicy && p.phase === 'done' && p.recheckAt)
        this._queueAfterDelay(p.dir, true, Math.max(0, p.recheckAt - this.now()), true);
      if (p.phase === 'done' && p.failed > 0) this.emit('clipsFailed', { dir: p.dir, failed: p.failed });
      // Something still owed (an upload that kept failing, a full review not sent): try again in 30 min, up to 3 times.
      // While the website or the line is down, or the drive is full, those three are not used up: it goes on for a week.
      if ((p.phase === 'done' && p.pending && p.retryable !== false) || p.phase === 'error')
        this._retryLater(p.dir, !!this.sessionPolicy && !!(p.outage || p.waitingSend || p.diskLow));
      this._emit();
    });
    // All clip work done (nothing running, queued or about to start): tell the host it's safe to close.
    this.jobs.on('idle', ({ dir }) => {
      this._drainReviews();
      if (this.waiting.size || this.jobs.running || this.jobs.queue.length || this.shuttingDown || this.liveNow || this.starting ||
          this.recorder.active || this.restartAfterStop || (this.sessionPolicy && !this._directRecording(dir))) {
        this._emit();
        return;
      }
      this.doneAt = this.now();
      this.emit('safeToClose', { dir, ...this._otherClips(dir), clips: this.lastClips && this.lastClips.dir === dir ? this.lastClips : null, fullShow: this.lastFullShow && this.lastFullShow.dir === dir ? this.lastFullShow : null });
      this._emit();
    });
    ctl.on('state', (s) => this._onState(s));
    link.on('like', (l) => {
      const c = Math.max(0, Number(l.count) || 0);
      if (c > 0) { this.lastTapAt = this.now(); this.recorder.noteActivity(c, this.serverNow()); }
    });
    // A gift is worth 10 taps per coin on the bar; it counts the same toward a song's hottest moment.
    link.on('gift', (g) => { if (g && g.coins > 0) this.recorder.noteActivity(g.coins * 10, this.serverNow()); });
    this.nudgeTimer = setInterval(() => { this._checkNudge(); }, 15000);
    if (this.nudgeTimer.unref) this.nudgeTimer.unref();
    this._checkStorage(false);
    this.refreshSignIn();
  }

  _wireRecorder(rec) {
    rec.on('state', () => { this._syncIssue(); this._emit(); });
    if (!this.sessionPolicy) rec.on('failure', (f) => this.emit('recordingFailed', { ...f, text: ISSUE_TEXT[f.reason] || f.text }));
    rec.on('finished', ({ dir }) => this._recordingFinished(dir));
  }

  root() { return this.store.get('recordRoot') || this.defaultRoot; }
  enabled() { return this.recordingAllowed && this.store.get(this.sessionPolicy ? 'show31DirectRecording' : 'recordEnabled') !== false; }   // on unless the host switched it off
  // A cached handle and a stale clip flag are not authority after revocation,
  // reassignment or suspension. The controller owns the verified host binding.
  _pairedHost() {
    const c = this.ctl.cfg, s = this.lastS || this.ctl.getState?.();
    if (this.shuttingDown || this.ctl.stopped || !c || !s || s.phase !== 'ready' ||
        !s.verified || !s.enabled || s.dryRun || !c.tiktok_verified || c.live_link_enabled === false ||
        !c.tiktok_username || s.tiktokUsername !== c.tiktok_username) return '';
    return typeof c.host_id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(c.host_id)
      ? c.host_id.toLowerCase() : '';
  }
  clipsOn() {
    return (!this.sessionPolicy || (this.enabled() && !!this._pairedHost())) && this.ctl.cfg?.clips?.enabled === true;
  }
  // The back-up recording (2.0.8): on unless the host switched it off (the owner's call: a LIVE must never go unrecorded);
  // `captureSource` = the window title the host chose
  // in Settings (null = automatic: TikTok LIVE Studio, OBS...).
  captureAvailable() { return !!this.captureDriver && this.ffmpegOk; }
  captureEnabled() { return this.captureAvailable() && this.store.get('captureEnabled') !== false; }
  captureSource() { if (this.sessionPolicy) return null; const s = this.store.get('captureSource'); return typeof s === 'string' && s.trim() ? s.trim().slice(0, 120) : null; }

  _clipOptions() {
    const c = (this.ctl.cfg && this.ctl.cfg.clips) || {};
    const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : undefined);
    const o = { delayMs: num(c.delay_ms), padStartMs: num(c.pad_start_ms), padEndMs: num(c.pad_end_ms), hotSec: num(c.hot_sec), verdictSec: num(c.verdict_sec) };
    for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
    return o;
  }

  _otherClips(dir) {
    if (!this.sessionPolicy || !this.deliveryAttention?.size || !this._pairedHost()) return {};
    for (const key of this.deliveryAttention) if (key !== dir) return {otherClipsPending:true};
    return {};
  }

  getState() {
    const recording = this.recorder.getState();
    // A completed earlier job must not show as this room's delivery.
    let lastClips = this.lastClips;
    if (this.sessionPolicy && lastClips && this.latestClipDir !== undefined && lastClips.dir !== this.latestClipDir) {
      lastClips = lastClips.failed || lastClips.pending || lastClips.notRecorded ? { ...lastClips, sent:0 } : null;
      if (lastClips) delete lastClips.withGaps;
    }
    if (this.sessionPolicy && recording.recording && this.recorder.active &&
        this.activeOwner && this.activeOwner === this._pairedHost() && this.activeHandle === this.lastS?.tiktokUsername) {
      if (this._directWarning) recording.awaitingGrowth = true;
      else if (this._recoveries) recording.recoveries = this._recoveries;
    }
    // A fresh idle path check can resolve a prior disk warning, never a live failure.
    // Keep the original recorder state intact for history and recordingIssue().
    if (this.sessionPolicy && !this.liveNow && !recording.recording && recording.error &&
        recording.error === this.recheckedStorageError && this.storage?.destination === 'ok') {
      recording.previousStorageError = recording.error;
      recording.error = null;
    }
    return {
      ffmpegOk: this.ffmpegOk,
      directOnly: this.sessionPolicy,
      recordingAllowed: this.recordingAllowed,
      enabled: this.enabled(),
      root: this.root(),
      clipsOn: this.clipsOn(),
      recording,
      live: !!(this.lastS && this.lastS.connected && this.lastS.tiktok && this.lastS.tiktok.status === 'live'),
      hostStopped: !!(this.unknownStop || this.hostStoppedRoom) && !this.recorder.active,
      clips: this.clipState,
      ...this._otherClips(this.lastClips?.dir),
      ...(this.sessionPolicy && this.openReviewEnds?.size && this._pairedHost()
        ? {waitingEnd:[...this.openReviewEnds.values()].reduce((n,x)=>n+x,0)} : {}),
      // Clip work still to do on this computer (closing LIVE Link now would leave it for next time).
      busy: !!(this.jobs.running || this.jobs.queue.length || this.waiting.size),
      lastClips,
      lastFullShow: this.lastFullShow || null,
      doneAt: this.doneAt || null,
      storage: { ...this.storage },
      // 2.0.8: the TikTok sign-in for the recorder, and the back-up recording.
      signedIn: !!this.signedInNow,
      signInAvailable: !!this.signIn,
      captureAvailable: this.captureAvailable(),
      captureEnabled: this.captureEnabled(),
      captureSource: this.captureSource(),
      captureAudio: this.captureAudio,
    };
  }
  _emit() { this.emit('state', this.getState()); }

  // ---------------------------------------------------------------- recording follows the TikTok LIVE
  _onState(s) {
    const live = s.phase === 'ready' && s.connected && s.tiktok && s.tiktok.status === 'live';
    const roomId = s.tiktok && s.tiktok.roomId ? String(s.tiktok.roomId) : null;
    // Recorder.start begins its first lookup synchronously. Give it this event's identity.
    if (this.shuttingDown) return;
    this.lastS = s;
    const owner = this.sessionPolicy ? this._pairedHost() : '';
    const blocked = this.sessionPolicy && (!owner || !this.enabled());
    const sameHost = this.activeOwner === owner && this.activeHandle === s.tiktokUsername;
    if (this.sessionPolicy) {
      if (owner !== this.resumeOwner) {
        this.resumedReviews = this.resumedMoments = false;
        this.resumeOwner = owner;
        this.openReviewEnds.clear();
        this.deliveryAttention.clear();
        this.latestClipDir = undefined;
        this.deferredReviews.clear();
        this.lastClips = this.lastFullShow = this.clipState = this.doneAt = null;
      }
      if (live && !this.prevLive && !this.recorder.active) this.latestClipDir = null;
      // A temporary site flag outage must not make a later re-enable skip
      // the backlog just because it was scanned earlier in this launch.
      if (!this.clipsOn()) this.resumedReviews = false;
      this.jobs.checkTransfers();
      // Some older connectors send the first LIVE before its room number.
      // Bind that session once. A second ID is a new performance.
      if (live && !blocked && roomId && this.recorder.active && !this.recorder.isStopping &&
          sameHost && !this.room) {
        this.room = roomId;
        if (this.recorder.session) this.recorder.session.roomId = roomId;
      }
      if (this.hostStoppedRoom && roomId && this.hostStoppedRoom !== roomId && live) this.hostStoppedRoom = null;
      if (this.unknownStop && ['offline', 'idle'].includes(s.tiktok?.status)) this.unknownStop = false;
      if (this.unknownStop && roomId && live) { this.hostStoppedRoom = roomId; this.unknownStop = false; }
    }
    this.liveNow = live;
    if (this.sessionPolicy && this.recorder.active && (blocked || !sameHost || (roomId && this.room && roomId !== this.room))) {
      // A replacement LIVE may announce itself exactly once. Finish the old
      // child before starting the newest confirmed room, even on a slow exit.
      // Pairing may recover while the recorder drains. Replay the latest
      // controller event, which rechecks the current pairing and opt-outs.
      this.restartAfterStop = true;
      this.stopRecording(blocked ? 'direct recording unavailable' : 'a new LIVE began')
        .then(() => this._resumeRoom()).catch(() => this.log('warn', 'Could not close the prior recording'));
    } else if (this.recorder.active && (!live && ['offline', 'idle'].includes(s.tiktok && s.tiktok.status) || s.phase !== 'ready')) {
      // An offline signal may be followed by the same LIVE while the old
      // encoder is still closing. Replay the newest verified state once.
      if (this.sessionPolicy) this.restartAfterStop = true;
      this.stopRecording('the LIVE ended').then(() => this._resumeRoom())
        .catch(() => this.log('warn', 'Could not close the ended recording'));
    }
    else if (this.recorder.active && roomId && this.room && roomId !== this.room) this.stopRecording('a new LIVE began');
    else if (live && !blocked && !this.recorder.active && !this.starting && this.enabled() && this.ffmpegOk &&
      !this.unknownStop && !(this.hostStoppedRoom && (!roomId || roomId === this.hostStoppedRoom))) this._start(s, roomId);
    // a new song resets the quiet timer for the nudge
    const target = s.target ? JSON.stringify(s.target) : null;
    if (target !== this.lastTarget) { this.lastTarget = target; this.songSince = this.now(); }
    this._syncIssue();
    if (live !== this.prevLive) { this.prevLive = live; this._emit(); }
    // Once the app is connected (and the site has clips on), pick up any clips a restart interrupted. Not mid-LIVE.
    if (!blocked && s.phase === 'ready' && !live && !this.recorder.active) {
      this._resumePending();
      this._drainReviews();
    }
  }

  _resumeRoom() {
    if (!this.restartAfterStop || this.shuttingDown || this.starting || this.recorder.active || this.recorder.isStopping) return;
    this.restartAfterStop = false;
    if (this.liveNow && this.lastS) this._onState(this.lastS);
  }

  async _start(s, roomId) {
    this.starting = true;
    try {
      this.room = roomId;
      this._recoveries = 0;
      this.restartAfterStop = false;
      if (this.sessionPolicy) this.latestClipDir = null;
      this.activeOwner = this.sessionPolicy ? this._pairedHost() : '';
      this.activeHandle = s.tiktokUsername;
      this.doneAt = null;
      this.cooldown.clear(); this.lastAnswer.clear();
      this.recorder.captureEnabled = this.captureEnabled();
      if (this.sessionPolicy) {
        this.lastRecordingRoot = this.root();
        this.checkDestination();
      }
      const dir = await this.recorder.start({ root: this.root(), handle: s.tiktokUsername, hostId: this.activeOwner, roomId, app: this.ctl.appVersion || null, getStream: (fresh) => this._stream(fresh) });
      if (dir) this.log('info', `recording the LIVE to ${dir}`);
    } catch (e) {
      this.log('error', `recording: ${e && e.message}`);
      if (this.sessionPolicy && this.recorder.active && !this.recorder.child && !this.recorder.isStopping) {
        this.recorder.checkHealth(true);
      }
    }
    finally { this.starting = false; this._emit(); this._resumeRoom(); }
  }

  // Is the host signed in to TikTok inside LIVE Link (for the recorder)? Refreshed before each ask for the video and
  // after sign-in / sign-out (main.js calls it).
  async refreshSignIn() {
    const was = this.signedInNow;
    let now = false;
    try { now = !!(this.signIn && await this.signIn.signedIn()); } catch { now = false; }
    this.signedInNow = now;
    if (now !== was) { this.log('info', now ? 'TikTok sign-in: signed in (the recorder asks TikTok as a signed-in viewer)' : 'TikTok sign-in: signed out'); this.cooldown.clear(); this.lastAnswer.clear(); this._syncIssue(); this._emit(); }
    return now;
  }

  // The stream link. Every try asks every place TikTok lists the video (a fresh try asks TikTok first, the kept copy
  // last): a fresh room info, TikTok's api-live answer, the LIVE page, and the room info kept since connecting; with
  // the host signed in to TikTok (2.0.8), the same three places asked as that signed-in viewer come first. The first
  // with links wins (all of its links go along, so the recorder can fall back to another quality or format). When none
  // has one, what each answered (HTTP status, TikTok's status code, bot check...) goes to session.json and the log, and
  // the verdict (sign-in needed / restricted / subscribers only / blocked / unavailable) is what the host and the site
  // are told if it lasts.
  async _stream(fresh) {
    const generation = this.recorder.session;
    const valid = () => !this.sessionPolicy || (generation && this.recorder.session === generation && this.recorder.active &&
      !this.recorder.isStopping && this.enabled() && generation.hostId && generation.hostId === this._pairedHost());
    if (!valid()) return null;
    const conn = this.link.conn;
    const roomId = this.room || (this.lastS && this.lastS.tiktok && this.lastS.tiktok.roomId ? String(this.lastS.tiktok.roomId) : null);
    const handle = this.lastS && this.lastS.tiktokUsername;
    const signedIn = await this.refreshSignIn();
    if (!valid()) return null;
    if (!conn && !signedIn) { this.recorder.noteStreamErrors([{ source: 'tiktok', code: 'not_connected', error: 'not connected to the LIVE right now' }], { reason: 'stream_unavailable', detail: 'not connected to the LIVE right now' }); return null; }
    const S = signedIn ? this.signIn : null;
    const sources = {
      room_auth: ['room info (signed in)', S && roomId ? () => S.roomInfo(roomId) : null],
      api_auth: ['api-live (signed in)', S && handle ? () => S.apiLive(handle) : null],
      page_auth: ['LIVE page (signed in)', S && handle ? () => S.livePage(handle) : null],
      room: ['room info', conn && typeof conn.fetchRoomInfo === 'function' ? () => conn.fetchRoomInfo() : null],
      api: ['api-live', conn && typeof this.link.liveRoomFromApi === 'function' ? () => this.link.liveRoomFromApi() : null],
      page: ['LIVE page', conn && typeof this.link.liveRoomFromPage === 'function' ? () => this.link.liveRoomFromPage() : null],
      kept: ['kept room info', conn && conn.roomInfo ? async () => conn.roomInfo : null],
      // The sign server's room info, fetched from ITS network (2.0.8): last, at most once a minute (a shared free service).
      euler: ['sign server', conn && typeof this.link.liveRoomFromEuler === 'function' ? () => this.link.liveRoomFromEuler() : null],
    };
    const auth = ['room_auth', 'api_auth', 'page_auth'];
    const order = fresh ? [...auth, 'room', 'api', 'page', 'kept', 'euler'] : ['kept', ...auth, 'room', 'api', 'page', 'euler'];
    const tries = [];        // what was asked this time (-> session.json)
    const view = [];         // plus the last answer of a source not asked this time (-> the verdict)
    const note = (key, entry) => { tries.push(entry); view.push(entry); this.lastAnswer.set(key, { at: this.now(), entry }); };
    for (const key of order) {
      const [source, get] = sources[key];
      if (!get) continue;
      const prev = this.lastAnswer.get(key);
      if ((this.cooldown.get(key) || 0) > this.now()) { view.push(prev ? prev.entry : { source, code: 'cooling_down', error: 'refused recently: not asked this time' }); continue; }
      if (prev && this.now() - prev.at < MIN_EVERY_MS[key]) { view.push(prev.entry); continue; }
      try {
        const answer = await get();
        if (!valid()) return null;
        if (!answer) { note(key, { source, code: 'empty', error: 'no answer' }); continue; }
        if (this.sessionPolicy && !streamMatches(answer, this.room || roomId, handle)) {
          note(key, { source, code: 'wrong_room', error: 'different LIVE or account' });
          continue;
        }
        if (typeof this.recorder.noteRoomFlags === 'function') this.recorder.noteRoomFlags(roomFlags(answer), source);
        const all = streamCandidates(answer);
        if (all.length) {
          const s = { ...all[0], from: source, alternates: all.slice(1) };
          if (this._lastStreamLog !== `${source}|${s.quality}|${s.kind}`) {
            this._lastStreamLog = `${source}|${s.quality}|${s.kind}`;
            this.log('info', `recording: stream ${s.quality} ${s.kind}${s.codec ? ` ${s.codec}` : ''}${s.width ? ` ${s.width}x${s.height}` : ''} (from the ${source}; ${all.length} link${all.length === 1 ? '' : 's'})`);
          }
          this.lastAnswer.delete(key);
          if (tries.length) this.recorder.noteStreamErrors(tries);
          return s;
        }
        const why = whyNoStream(answer);
        note(key, { source, code: why.code, http: null, status: why.status || null, error: why.text });
      } catch (e) {
        if (!valid()) return null;
        const info = errInfo(e);
        note(key, { source, code: info.code, http: info.http, error: info.message });
        this.cooldown.set(key, this.now() + (info.code === 'waf' ? WAF_COOLDOWN_MS : (info.http === 403 || info.http === 429) ? REFUSED_COOLDOWN_MS : ERROR_COOLDOWN_MS));
      }
    }
    const verdict = this._verdict(view);
    this.recorder.noteStreamErrors(tries, verdict);
    const summary = view.map(tryText).join(' · ') || 'no source to ask';
    if (summary !== this._lastNoStreamLog || this.now() - (this._lastNoStreamLogAt || 0) > 600000) {
      this._lastNoStreamLog = summary; this._lastNoStreamLogAt = this.now();
      this.log('warn', `recording: no video link from TikTok (${verdict.reason}): ${summary}`);
    }
    this._lastStreamLog = null;
    return null;
  }

  // Why no source had a link. An answer that says who may watch (subscribers, a ticket) = subscribers only. Room info
  // answering 4003110 while TikTok's LIVE data says the LIVE is on = a LIVE TikTok won't show a signed-out viewer: the
  // host can sign in to TikTok in LIVE Link (tiktok_signin_needed); if that doesn't help either = stream_restricted.
  // Every request refused (403/429, bot check, timeouts) = this network is blocked.
  _verdict(tries) {
    const detail = cleanErr(tries.map(tryText).join(' · '), 300) || 'no source to ask';
    const asked = tries.filter((t) => !OFF_NETWORK_SOURCES.has(t.source) && t.code !== 'cooling_down' && t.code !== 'empty');
    const refusedAll = asked.length > 0 && asked.every((t) => BLOCK_CODES.has(t.code) || /^http_(4|5)\d\d$/.test(t.code));
    let reason = 'stream_unavailable';
    if (tries.some((t) => GATED_CODES.has(t.code))) reason = 'stream_sub_only';
    else if (tries.some((t) => t.code === 'restricted') && this.liveNow !== false) reason = this.signedInNow || !this.signIn ? 'stream_restricted' : 'tiktok_signin_needed';
    else if (refusedAll) reason = 'stream_blocked';
    return { reason, detail };
  }

  // Ask TikTok for the video right away (the card's "Try again" and "Check TikTok now").
  retryStream() {
    this.cooldown.clear(); this.lastAnswer.clear();
    this.refreshSignIn();
    return this.recorder.retryNow();
  }

  // ---------------------------------------------------------------- the back-up recording (2.0.8)
  // Settings > back-up recording on/off (kept across restarts).
  setCaptureEnabled(on) {
    if (this.sessionPolicy) return false;
    this.store.set('captureEnabled', on ? true : false);
    this.recorder.setCaptureEnabled(this.captureEnabled());
    this.log('info', `back-up recording ${on ? 'on' : 'off'}`);
    this._emit();
    return this.captureEnabled();
  }
  // Settings > the stream window to record (its title; null = automatic).
  setCaptureSource(name) {
    if (this.sessionPolicy) return null;
    const v = typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : null;
    this.store.set('captureSource', v);
    this._emit();
    return v;
  }
  // The windows the back-up could record right now (for the Settings picker): [{ id, name, kind }].
  async captureSources() {
    if (!this.captureDriver || typeof this.captureDriver.sources !== 'function') return [];
    try { return (await this.captureDriver.sources()).map((s) => ({ id: String(s.id), name: String(s.name || '').slice(0, 120), kind: s.kind === 'screen' ? 'screen' : 'window' })); }
    catch (e) { this.log('warn', `capture: can't list the windows (${cleanErr(e && e.message)})`); return []; }
  }
  // The red card's "Record my stream window instead": switches the back-up on and starts it now.
  captureNow() {
    if (!this.captureAvailable()) return { ok: false, error: 'unavailable' };
    if (!this.recorder.active) return { ok: false, error: 'not_recording' };
    if (!this.captureEnabled()) this.setCaptureEnabled(true);
    const ok = this.recorder.captureNow();
    this._emit();
    return { ok };
  }

  // What the host and the site are told about recording while the TikTok LIVE is on (null = recording fine, or the
  // host chose not to record this one). A back-up recording in progress is reported too (level 'info': not a failure).
  recordingIssue(r = this.recorder.getState()) {
    if (!this.liveNow) return null;
    if (r.recording) return activeRecordingIssue(r);
    const room = this.lastS && this.lastS.tiktok && this.lastS.tiktok.roomId ? String(this.lastS.tiktok.roomId) : null;
    if (!this.enabled() || this.unknownStop || (this.hostStoppedRoom && (!room || room === this.hostStoppedRoom))) return null;   // the host chose not to record
    if (!this.ffmpegOk) return { reason: 'recorder_missing', text: ISSUE_TEXT.recorder_missing, detail: null, level: 'problem' };
    if (r.error === 'disk_full') return { reason: 'recording_disk_full', text: ISSUE_TEXT.recording_disk_full, detail: null, level: 'problem' };
    if (r.error === 'folder') return { reason: 'recording_folder', text: ISSUE_TEXT.recording_folder, detail: null, level: 'problem' };
    if (r.error === 'ffmpeg_missing') return { reason: 'recorder_missing', text: ISSUE_TEXT.recorder_missing, detail: null, level: 'problem' };
    return null;
  }

  // A chat outage does not stop the direct recorder. Report a confirmed
  // interruption privately once, even if chat is reconnecting. Never announce
  // an old session's late write errors to a new host or a replacement room.
  _checkDirectWarning(r, issue) {
    const s = this.lastS, owner = this._pairedHost();
    const active = this.recorder.active && r.recording;
    const room = s?.tiktok?.roomId ? String(s.tiktok.roomId) : null;
    const currentRoom = room || (active ? this.room : null);
    const changed = active && (
      (this.activeOwner && this.activeOwner !== owner) ||
      (this.activeHandle && this.activeHandle !== s?.tiktokUsername) ||
      (this.room && room && this.room !== room));
    if (!s || !owner || !this.enabled() || this.unknownStop || this.hostStoppedRoom ||
        this.restartAfterStop || changed || ['offline','idle'].includes(s.tiktok?.status)) {
      this._directWarning = null;
      this._recoveries = 0;
      return null;
    }
    const prev = this._directWarning;
    if (prev && (prev.owner !== owner || prev.handle !== s.tiktokUsername ||
        (prev.room && currentRoom && prev.room !== currentRoom))) this._directWarning = null;
    if (this.recorder.isStopping || (active && this.recorder.stopping)) return this._directWarning ? issue : null;
    if (!this.liveNow && (!active || this.activeOwner !== owner || this.activeHandle !== s.tiktokUsername)) return null;
    if (issue?.level === 'problem') {
      if (!this._directWarning) {
        this._directWarning = { owner, handle:s.tiktokUsername, room:currentRoom, writes:this.recorder.directWrites };
        this.emit('recordingFailed', { reason:issue.reason, text:issue.text });
      } else if (currentRoom && !this._directWarning.room) this._directWarning.room = currentRoom;
    } else if (this._directWarning && active && !r.error && !r.failure && r.video && this.recorder.child &&
               this.recorder.directWrites > this._directWarning.writes) {
      // A reconnect or a scheduled retry is not evidence that media returned.
      this._directWarning = null;
      this._recoveries = ++this._lastRecovery;
    }
    return issue;
  }

  _syncIssue() {
    const r = this.recorder.getState();
    const observed = this.liveNow ? this.recordingIssue(r)
      : (this.sessionPolicy && this.recorder.active && r.recording ? activeRecordingIssue(r) : null);
    const current = this.sessionPolicy ? this._checkDirectWarning(r, observed) : observed;
    const issue = this.liveNow ? current : null;
    const key = issue ? `${issue.reason}|${issue.level || ''}|${issue.detail || ''}` : '';
    if (key === this._issueKey) return;
    this._issueKey = key;
    if (typeof this.ctl.setRecordingIssue === 'function') this.ctl.setRecordingIssue(issue);
  }

  async stopRecording(why) {
    this.jobs.checkTransfers();
    if (!this.recorder.active) return null;
    // (already stopping: ffmpeg is closing its last piece. The state changes several times in the moment a LIVE ends;
    // it is stopped, and said, once.)
    if (this.recorder.isStopping) return this.recorder.stop();
    this.log('info', `recording stopped (${why})`);
    return this.recorder.stop();
  }

  // The host's Stop button: no automatic restart for the rest of this LIVE (a new LIVE records again).
  async stopByHost() {
    this.hostStoppedRoom = this.room || (this.lastS && this.lastS.tiktok && this.lastS.tiktok.roomId ? String(this.lastS.tiktok.roomId) : null);
    if (this.sessionPolicy) this.unknownStop = !this.hostStoppedRoom;
    await this.stopRecording('stopped by the host');
    this._emit();
  }
  // The host's Record button during a LIVE they stopped (or with recording switched off for this one LIVE).
  resumeByHost() {
    this.hostStoppedRoom = null; this.unknownStop = false;
    if (this.lastS) this._onState(this.lastS);
    this._emit();
  }

  // "Clip that": mark this moment of the recording (the host presses it just after something happened).
  markMoment(by = 'button') {
    if (!this.recorder.active) return { ok: false, error: 'not_recording' };
    const m = this.recorder.markMoment(this.serverNow(), by);
    this.log('info', `moment marked (${by})`);
    return { ok: !!m, count: (this.recorder.session && this.recorder.session.moments || []).length };
  }

  // From the show feed: the song on air and the verdict cards the audience saw. Kept with the recording only.
  noteOnAir(song) { this.airSong = song; if (this.sessionPolicy) this.recorder.noteOnAir(song, this.serverNow()); }
  noteCard(card) { if (this.sessionPolicy) this.recorder.noteCard(card, this.serverNow()); }

  _recordingFinished(dir) {
    this.room = null;
    this._checkStorage(true);
    this._emit();
    // Every recording gets its full-show file; review clips when the site has them on; moments when the host marked some.
    if (!dir || this.shuttingDown || (this.sessionPolicy && !this.enabled())) return;
    if (this.sessionPolicy && this._directRecording(dir)) this.latestClipDir = dir;
    this._queueAfterDelay(dir, this.clipsOn(), this.clipDelayMs);
    this._drainReviews();
  }

  // Only follow-up work waits for an idle show. The first artist pass
  // must still start even if another LIVE has already begun.
  _drainReviews() {
    if (!this.sessionPolicy || !this.deferredReviews.size || this.shuttingDown ||
        this.liveNow || this.recorder.active || this.starting || !this.clipsOn()) return;
    for (const dir of this.deferredReviews) {
      if (this.jobs.running === dir) continue;
      this.deferredReviews.delete(dir);
      if (this.waiting.has(dir) || !this.jobs.reviewAllowed(dir)) continue;
      try {
        const s = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8'));
        if (s.clipsDoneAt || !s.endedAt || this.serverNow() - s.endedAt > RESUME_WINDOW_MS) continue;
        this.jobs.enqueue(dir, { reviews: true });
      } catch { /* a missing recording cannot be delivered */ }
    }
  }

  _queueAfterDelay(dir, reviews, delayMs, reconcile = false) {
    if (this.waiting.has(dir)) return;
    this.waiting.add(dir);
    const t = this.setTimeout(() => {
      this.clipTimers.delete(t);
      this.waiting.delete(dir);
      if (reconcile) {
        if (this.shuttingDown || !this.enabled() || !this._directRecording(dir)) return;
        if (this.liveNow || this.recorder.active || this.starting) {
          this.deferredReviews.add(dir);
          return;
        }
        // A manual retry may have finished while this timer was waiting.
        try {
          if (JSON.parse(fs.readFileSync(path.join(dir,'session.json'),'utf8')).clipsDoneAt) return;
        } catch { return; }
        // Rendering local moments can outlast the timer. Enqueue would otherwise
        // discard this task as a duplicate of the job still holding the directory.
        if (this.jobs.running === dir) return this._queueAfterDelay(dir, true, 5000, true);
      }
      // The host may regain clip permission during the last-grade delay.
      // Re-evaluate at dispatch: resume scans skip this waiting directory.
      if (!this.shuttingDown && (!this.sessionPolicy || (this.enabled() && this._directRecording(dir)))) {
        // A manual request made before this timer can still be in flight.
        // If it returns empty, preserve this pass until the queue is idle.
        // _drainReviews rechecks access, completed work and existing timers.
        if (this.sessionPolicy && this.jobs.running === dir && !this.jobs.runningLocalOnly && this.clipsOn())
          this.deferredReviews.add(dir);
        else this.jobs.enqueue(dir, { reviews: this.sessionPolicy ? this.clipsOn() : reviews });
      }
      this._emit();
    }, delayMs);
    this.clipTimers.add(t);
    this._emit();
  }

  _retryLater(dir, free = false) {
    const n = this.retries.get(dir) || 0;
    if (this.shuttingDown || !dir || (n >= 3 && !free) || !this.clipsOn()) return;
    if (!free) this.retries.set(dir, n + 1);
    const t = this.setTimeout(() => {
      this.clipTimers.delete(t);
      if (this.shuttingDown) return;
      if (!this.sessionPolicy) return this.jobs.enqueue(dir);
      if (!this.jobs.reviewAllowed(dir)) return;
      this.deferredReviews.add(dir);
      this._drainReviews();
    }, RETRY_LATER_MS);
    this.clipTimers.add(t);
  }

  // After a restart (the app was closed or the PC shut down before the clips were done), and when clips get switched on:
  // recordings from the last 7 days whose clips aren't all sent are picked up again. A recording cut off by a crash
  // gets its end time from what was recorded. A back-up capture not yet cut into pieces counts as owed work too.
  // "Clip that" moments are made whether or not the site has review clips on (they stay on this computer).
  _directRecording(dir, session) {
    try {
      const s = session || JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8'));
      const owner = String(this.ctl.cfg?.tiktok_username || this.lastS?.tiktokUsername || '').trim().replace(/^@/, '').toLowerCase();
      const paired = this._pairedHost();
      return !!paired && s.hostId === paired && !!owner && owner === String(s.handle || '').trim().replace(/^@/, '').toLowerCase() &&
        s.show31Direct === true && Array.isArray(s.runs) && s.runs.every(run => run && !run.capture);
    } catch { return false; }
  }

  _resumePending() {
    if (this.sessionPolicy && (!this.enabled() || !this._pairedHost())) return; // Leave the backlog untouched for a permitted session.
    const doReviews = !this.resumedReviews && this.clipsOn();
    const doMoments = !this.resumedMoments;
    if (!doReviews && !doMoments) return;
    if (doReviews) this.resumedReviews = true;
    this.resumedMoments = true;
    const now = this.now();
    // The direct recorder stamps the recording and its samples in server
    // time. ClipJobs writes its later clipRecheckAt deadline in local time.
    const recordingNow = this.sessionPolicy ? this.serverNow() : now;
    for (const x of this.listRecordings()) {
      if (x.recording || this.waiting.has(x.dir) || this.deferredReviews.has(x.dir)) continue;
      if (x.working) {
        if (this.sessionPolicy && doReviews && this.jobs.reviewAllowed(x.dir)) this.deferredReviews.add(x.dir);
        continue;
      }
      const file = path.join(x.dir, 'session.json');
      let s;
      try { s = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
      if (this.sessionPolicy && !this._directRecording(x.dir, s)) continue;
      let files = [];
      try { files = fs.readdirSync(x.dir); } catch { continue; }
      const reviews = doReviews && !s.clipsDoneAt;
      const momentsOwed = doMoments && (s.moments || []).length > Object.keys(s.momentClips || {}).length;
      const fullShowOwed = doMoments && !s.joined && files.some((f) => /^part-\d+-\d+\.mp4$/.test(f));
      const captureOwed = doMoments && (s.runs || []).some((r) => r && r.capture && r.file && files.includes(r.file) && !files.some((f) => new RegExp(`^part-${r.index}-\\d+\\.mp4$`).test(f)));
      if (!reviews && !momentsOwed && !fullShowOwed && !captureOwed) continue;
      if (!s.endedAt) {
        let end = s.startedAt || 0;
        for (const r of s.runs || []) {
          end = Math.max(end, r.endedAt || 0);
          const last = (r.samples || [])[Math.max(0, (r.samples || []).length - 1)];
          if (last) end = Math.max(end, last[1] + Math.max(0, (r.lastMediaMs || 0) - last[0]));
        }
        if (!(end > (s.startedAt || 0))) continue;
        s.endedAt = end;
        try { fs.writeFileSync(file + '.tmp', JSON.stringify(s, null, 1)); fs.renameSync(file + '.tmp', file); } catch { continue; }
      }
      const elapsed = recordingNow - s.endedAt;
      if (elapsed > RESUME_WINDOW_MS) continue;
      // Use only the owner's existing recent-session scan. Never infer delivery from a local archive.
      if (this.sessionPolicy && reviews && (s.clipCheckIssue || Object.values(s.clips || {}).some(c =>
          ['failed','highlight_sent','waiting_end','pending'].includes(c?.status)))) this.deliveryAttention.add(x.dir);
      this.log('info', `clips: picking up ${path.basename(x.dir)} again`);
      // A relaunch must not ask the site for its final play list before the last grade can arrive.
      const remaining = Math.max(this.clipDelayMs - Math.max(0, elapsed),
        this.sessionPolicy && reviews && s.clipRecheckAt ? Math.min(60000, s.clipRecheckAt - now) : 0);
      if (this.sessionPolicy && reviews && remaining > 0) this._queueAfterDelay(x.dir, true, remaining, !!s.clipRecheckAt);
      else this.jobs.enqueue(x.dir, { reviews });
    }
  }

  // ---------------------------------------------------------------- the recordings list (the window's manager)
  listRecordings() {
    const root = this.root();
    let names = [];
    try { names = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
    const out = [];
    for (const name of names) {
      const dir = path.join(root, name);
      let s;
      try { s = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')); } catch { continue; }
      const clips = Object.entries(s.clips || {}).map(([id,c]) => deliveryState(id,c,this.sessionPolicy));
      const held = this.sessionPolicy ? Object.entries(s.clips || {}).filter(([id,c]) =>
        deliveryState(id,c,true)==='highlight_sent' && !!c.retryHold && !c.submissionHold) : [];
      // Reuse the existing session read. Never surface raw service messages in Recordings.
      const owned = this.sessionPolicy && this._directRecording(dir, s);
      const withGaps = owned ? countSentWithGaps(s.clips || {}) : 0;
      const submissionHolds = owned ? Object.values(s.clips || {}).filter(c => c?.submissionHold === true).length : 0;
      const waitingEnd = owned ? Object.values(s.clips || {}).filter(c => !c?.submissionHold && c?.status === 'waiting_end').length : 0;
      const pendingFull = owned ? Object.entries(s.clips || {}).filter(([id,c]) =>
        deliveryState(id,c,true)==='highlight_sent' && !c.retryHold).length : 0;
      const clipAccess = owned && (s.clipCheckIssue === 'access' ||
        Object.values(s.clips || {}).some(c => c?.clipAccess && ['failed','highlight_sent'].includes(c.status)));
      const sourceBlocked = this.sessionPolicy ? Object.entries(s.clips || {}).filter(([id,c]) =>
        c?.retryHold==='source' && ['failed','highlight_sent'].includes(deliveryState(id,c,true))).length : 0;
      const rebuildable = held.filter(([,c]) => ['legacy','range','missing'].includes(c.retryHold)).length;
      const recording = this.recorder.active && this.recorder.dir === dir;
      const recordedBytes = mediaBytes(dir, s);
      out.push({
        dir, name, handle: s.handle, startedAt: s.startedAt, endedAt: s.endedAt,
        recording,
        bytes: dirBytes(dir),
        recordedBytes,
        captured: (s.runs || []).some((r) => r && r.capture),   // some or all of it is a back-up recording of the stream window
        // Nothing of the LIVE on disk is never shown as a normal recording: "Recording failed" with the reason.
        failed: recording ? (this.recorder.getState().failure ? { reason: this.recorder.getState().failure.reason, text: ISSUE_TEXT[this.recorder.getState().failure.reason] } : null)
          : (recordedBytes > 0 ? null : recordingFailure(s)),
        clips: { ...(submissionHolds ? {submissionHolds} : {}), ...(waitingEnd ? {waitingEnd} : {}),
          ...(withGaps ? {withGaps} : {}), ...(pendingFull ? {pendingFull} : {}), ...(clipAccess ? {clipAccess:true} : {}),
          ...(owned && s.clipCheckIssue==='pending' ? {checkPending:true} : {}), ...(sourceBlocked ? {sourceBlocked} : {}), ...(held.length ? {held:held.length,rebuildable} : {}), sent: clips.filter(c => c === 'sent').length, failed: clips.filter(c => c === 'failed').length, skipped: clips.filter(c => c === 'not_recorded').length, unverified: clips.filter(c => c === 'unverified').length },
        moments: { marked: (s.moments || []).length, made: Object.keys(s.momentClips || {}).length },
        fullShow: s.joined && Array.isArray(s.joined.files) ? s.joined.files.map((f) => f.file) : null,
        working: !!(this.clipState && this.clipState.dir === dir) || this.jobs.running === dir,
      });
    }
    return out.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  }

  _inRoot(dir) {
    const rel = path.relative(this.root(), String(dir || ''));
    return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel) && !rel.includes(path.sep);
  }

  makeClips(dir) {
    if (!this._inRoot(dir)) return { ok: false, error: 'not_a_recording' };
    if (this.recorder.active && this.recorder.dir === dir) return { ok: false, error: 'still_recording' };
    if (this.sessionPolicy && !this._directRecording(dir)) return { ok:false, error:'clips_off' };
    if (!this.clipsOn() && !this._momentsIn(dir)) return { ok: false, error: 'clips_off' };
    this.jobs.enqueue(dir, { force: true, reviews: this.clipsOn() });
    this._emit();
    return { ok: true };
  }

  _momentsIn(dir) {
    try { return (JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')).moments || []).length; } catch { return 0; }
  }

  // The recording's "Clip that" clips folder (inside the recordings folder only).
  momentsDir(dir) { return this._inRoot(dir) ? path.join(dir, 'moments') : null; }

  // The recording's full-show file (the first one, if a dropped stream made several), for "Open full show".
  fullShowFile(dir) {
    if (!this._inRoot(dir)) return null;
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8'));
      const f = s.joined && s.joined.files && s.joined.files[0];
      return f ? path.join(dir, f.file) : null;
    } catch { return null; }
  }

  // "Make full show" for a recording that has none yet (older than a week, or joining was put off for disk space).
  makeFullShow(dir) {
    if (!this._inRoot(dir)) return { ok: false, error: 'not_a_recording' };
    if (this.recorder.active && this.recorder.dir === dir) return { ok: false, error: 'still_recording' };
    this.jobs.enqueue(dir, { reviews: false });
    this._emit();
    return { ok: true };
  }

  deleteRecording(dir) {
    if (!this._inRoot(dir)) return { ok: false, error: 'not_a_recording' };
    if (this.recorder.active && this.recorder.dir === dir) return { ok: false, error: 'still_recording' };
    if (this.jobs.running === dir || this.waiting.has(dir) || this.jobs.queue.some(q => q.dir === dir)) return { ok: false, error: 'busy' };
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { return { ok: false, error: e.message }; }
    this.openReviewEnds.delete(dir);
    this.deliveryAttention.delete(dir);
    if (this.lastClips?.dir === dir) this.lastClips = null;
    this._checkStorage(false);
    this._emit();
    return { ok: true };
  }

  previewPath() {
    const st = this.recorder.getState();
    return st.recording && st.dir ? path.join(st.dir, 'preview.jpg') : null;
  }

  // ---------------------------------------------------------------- reminders
  // Cheap destination check only. No probe files, directory scans or path changes.
  // An accessible parent is provisional. Recorder.start owns the actual write checks.
  checkDestination() {
    if (!this.sessionPolicy) return;
    let dir = this.root(), destination = 'folder', freeBytes = null;
    try {
      for (;;) {
        try {
          if (!fs.statSync(dir).isDirectory()) throw Error('Not a directory');
          break;
        } catch (e) {
          const parent = path.dirname(dir);
          if (e.code !== 'ENOENT' || parent === dir) throw e;
          dir = parent;
        }
      }
      fs.accessSync(dir, fs.constants.W_OK);
      const bytes = Recorder.freeBytes(dir);
      if (Number.isFinite(bytes) && bytes >= 0) {
        freeBytes = bytes;
        destination = bytes < MIN_FREE_BYTES ? 'low' : 'ok';
      } else destination = 'unknown';
    } catch { /* unavailable, including a missing drive */ }
    this.storage = { ...this.storage, destination, freeBytes };
    const prior = this.recorder.getState().error;
    this.recheckedStorageError = !this.liveNow && !this.starting && !this.recorder.active &&
      // An access probe alone cannot disprove a failed write on the same folder.
      (prior === 'disk_full' || (prior === 'folder' && this.lastRecordingRoot !== this.root())) ? prior : null;
  }

  _checkStorage(mayRemind) {
    const root = this.root();
    const totalBytes = dirBytes(root);
    if (this.sessionPolicy) this.checkDestination();
    const freeBytes = this.sessionPolicy ? this.storage.freeBytes : Recorder.freeBytes(fs.existsSync(root) ? root : path.dirname(root));
    const heavy = totalBytes > REMIND_TOTAL_BYTES || (Number.isFinite(freeBytes) && freeBytes < REMIND_FREE_BYTES && totalBytes > 5 * 1024 ** 3);
    this.storage = { ...this.storage, totalBytes, freeBytes: Number.isFinite(freeBytes) ? freeBytes : null, remind: heavy };
    const last = Number(this.store.get('storageRemindedAt')) || 0;
    if (mayRemind && heavy && this.now() - last > REMIND_EVERY_MS) {
      this.store.set('storageRemindedAt', this.now());
      this.emit('storageReminder', { totalBytes, freeBytes: this.storage.freeBytes });
    }
  }

  _checkNudge() {
    const s = this.lastS;
    if (!s || s.phase !== 'ready' || !s.connected || !s.siteLive || !s.target || s.paused || s.dryRun) return;
    const quietSince = Math.max(this.lastTapAt, this.songSince);
    if (this.now() - quietSince < NUDGE_QUIET_MS || this.now() - this.lastNudgeAt < NUDGE_GAP_MS) return;
    this.lastNudgeAt = this.now();
    this.emit('nudge');
  }

  // Quitting: close the recording properly (ffmpeg finishes its last piece), at most ~8 s.
  async shutdown() {
    this.shuttingDown = true;
    this.jobs.checkTransfers();
    clearInterval(this.nudgeTimer);
    for (const t of this.clipTimers) this.clearTimeout(t);
    this.clipTimers.clear();
    this.deferredReviews.clear();
    if (this.recorder.active) await this.recorder.stop();
  }
}

module.exports = { ShowManager, NUDGE_QUIET_MS, CLIP_DELAY_MS, ISSUE_TEXT, SIGNIN_REASONS, errInfo, recordingFailure };
