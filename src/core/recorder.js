'use strict';
// Records the host's TikTok LIVE on this computer while LIVE Link watches it.
//
// ffmpeg copies the stream as it arrives (no re-encoding, so it's light on the CPU) into 10-minute MP4 pieces written
// as fragments, so every piece stays playable even if the computer crashes mid-show. A second output saves a small
// preview picture every few seconds for the window. If the stream drops while the LIVE goes on, recording restarts
// with a fresh link from TikTok in the same folder ("runs").
//
// 2.0.8, the back-up recording: when TikTok hands out no video link for a while (or the link dies and stays dead) and
// the host has switched the back-up on, the host's own stream window (TikTok LIVE Studio, OBS...) is recorded instead,
// with the computer's audio, by the app's hidden screen recorder (capture.js + main.js). That is a run too
// (`capture: true`, one capture-<run> file), cut into the same MP4 pieces after the LIVE (clip-jobs.js), so clips and
// the full show come out of it like any other recording. Once the back-up runs it is kept for the LIVE (one
// continuous picture beats switching back and forth); TikTok is still asked for the video once a minute, so
// session.json shows what it answered.
//
// Times: everything stored is SERVER time (the clock the site's review timestamps use). Each run keeps samples of
// [media ms, server ms] so the clip maker can map a review's start/end onto the recording, even across drops.
//
// Folder: <root>/<YYYY-MM-DD HH.MM> @handle/
//   session.json   what was recorded (runs, samples, stream quality) + clip status per review
//   part-<run>-<n>.mp4, parts-<run>.csv   the recording pieces and ffmpeg's list of their start/end times
//   capture-<run>.webm|mp4   a back-up recording of the stream window, until it is cut into pieces after the LIVE
//   taps.json      taps + gift hype per second (server seconds), for finding each song's hottest moment
//   preview.jpg    the latest preview picture

const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const { CAPTURE_AFTER_MS, CAPTURE_RETRY_MS, videoIsH264, nameOf } = require('./capture');

const SEGMENT_SEC = 600;
const PREVIEW_EVERY_SEC = 3;
const RESTART_MS = [3000, 5000, 10000, 20000, 30000];
// No video link from TikTok: how often to ask again, by how long it has been missing. It never gives up while the LIVE
// is on (2.0.6 also kept asking, every 30 s, but nothing showed that every answer came back empty).
const NO_LINK_RETRY = [
  { untilMs: 3 * 60000, everyMs: 4000 },    // the first 3 minutes: every 4 s (the opening of the show matters)
  { untilMs: 10 * 60000, everyMs: 15000 },  // then every 15 s up to 10 minutes
  { untilMs: Infinity, everyMs: 60000 },    // then once a minute for the rest of the LIVE
];
const PROBE_EVERY_MS = 60000;          // while the back-up records: still ask TikTok this often (for session.json)
const FAIL_AFTER_MS = 60000;           // LIVE but nothing written to disk for this long = "Not recording" (host + site)
const HEALTH_EVERY_MS = 5000;
const BAD_LINK_MS = 10 * 60000;        // a link that gave no video is skipped for 10 min: the next quality/format is tried
const MAX_STREAM_ERRORS = 40;          // distinct "why no video" entries kept in session.json
const MAX_FAILURES = 20;
// What the host and the site are told while the LIVE isn't being recorded. The keys are the status reason codes the
// site receives (lowercase letters and underscores, at most 40: ^[a-z_]{1,40}$).
const FAILURE_TEXT = {
  stream_restricted: "TikTok won't share this LIVE's video with LIVE Link (it answers 'restricted', code 4003110), which usually means the LIVE is limited to adults (18+) or to signed-in viewers",
  tiktok_signin_needed: "TikTok only shows this LIVE's video to signed-in viewers (it answers 'restricted', code 4003110). Sign in to TikTok in LIVE Link so it can record",
  stream_sub_only: 'TikTok says this LIVE is for subscribers only (or a paid event), so it shares no video with LIVE Link',
  stream_blocked: "TikTok is refusing LIVE Link's requests for the video from this network",
  stream_unavailable: "TikTok hasn't given LIVE Link the video for this LIVE",
  recording_failed: 'TikTok gave LIVE Link a video address, but no video arrived',
  capture_no_window: 'Back-up recording is on, but no stream window was found: open TikTok LIVE Studio or OBS, or pick the window in Settings',
  capture_failed: 'The back-up recording of your stream window stopped writing',
};
const MIN_FREE_BYTES = 2 * 1024 ** 3;        // don't start (or keep) recording below 2 GB free
const SAMPLE_EVERY_MS = 15000;
const FLUSH_EVERY_MS = 30000;
const STOP_GRACE_MS = 8000;
const DIRECT_RUN = Symbol('direct recorder attempt');
const CALM_MS = 8000;                  // a recording that was fine and stops: this long without video before the host is told
const GOOD_RUN_MS = 10000;             // a run that recorded this long makes the next restart quick again
// ffmpeg's words when this computer's line is down (it says nothing about the link itself).
const LINE_DOWN = /failed to resolve hostname|network is unreachable|no route to host|Error number -(10050|10051|10065|11001|11002)\b/i;
// "Timed out" is either this line or one dead address: try the next address at once, but keep the short waits.
const SILENT = /Error number -(138|10060)\b|Connection timed out/i;
const LINE_DOWN_TRIES = 12;            // about 2 minutes of that: then the link is skipped like any other

// Error text for logs and session.json: no links (they can carry signatures), no line breaks.
function cleanErr(s, n = 200) {
  return String(s || '').replace(/https?:\/\/[^\s'"<>]+/gi, (u) => { try { return `<${new URL(u).host}>`; } catch { return '<link>'; } })
    .replace(/\s+/g, ' ').trim().slice(0, n);
}

function safeName(s) { return String(s || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'live'; }
function folderStamp(ms) {
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}`;
}
const CAPTURE_FILE = /^capture-\d+\.(webm|mp4|mkv)$/;

function recordArgs(url, run, { realtime = false, segmentSec = SEGMENT_SEC, directOnly = false } = {}) {
  const a = ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1'];
  if (/^https?:/i.test(url)) a.push('-rw_timeout', '15000000');
  // Only a playlist may reconnect inside ffmpeg. A reconnected FLV starts over in the middle of the file: ffmpeg then
  // loses 20 s and more, and the hole counts as recorded. A dropped FLV ends this run and the next one starts.
  if (/^https?:[^?#]*\.m3u8([?#]|$)/i.test(url)) a.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
  if (realtime) a.push('-re');                    // tests: play a file at stream speed
  // Only keyframes are decoded (for the preview picture); the recording itself is a straight copy.
  a.push('-skip_frame', 'nokey', '-i', url);
  a.push('-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy',
    '-f', 'segment', '-segment_time', String(segmentSec), '-segment_format', 'mp4',
    // The disk watchdog samples direct streams once per second. Low-data
    // scenes may otherwise buffer a healthy stream for more than 15 seconds.
    // Flush through the MP4 muxer while retaining the original keyframe cuts.
    '-segment_format_options', 'movflags=+frag_keyframe+empty_moov+default_base_moof' + (directOnly ? ':flush_packets=1' : ''),
    '-reset_timestamps', '1', '-segment_list', `parts-${run}.csv`, '-segment_list_type', 'csv',
    `part-${run}-%03d.mp4`);
  a.push('-map', '0:v:0', '-vf', `fps=1/${PREVIEW_EVERY_SEC},scale=360:-2`, '-update', '1', '-q:v', '7', '-y', 'preview.jpg');
  return a;
}

class Recorder extends EventEmitter {
  // ffmpegPath: the bundled ffmpeg. clock(): SERVER time in ms. spawn: child_process.spawn (injectable for tests).
  // now(): this computer's clock (waits and timeouts). failAfterMs: no recorded bytes this long while LIVE = a failure.
  // capture: the back-up screen recorder (main.js; null = none): { pick() -> source | null,
  //   start({ dir, base, source, onProgress({ mediaMs, bytes }), onEnd({ error }) }) -> { file, mime, width, height }, stop() }.
  constructor({ ffmpegPath, clock = Date.now, now = Date.now, log = () => {}, spawn = require('child_process').spawn, setTimeout: st = setTimeout, clearTimeout: ct = clearTimeout,
    setInterval: si = setInterval, clearInterval: ci = clearInterval, realtime = false, segmentSec = SEGMENT_SEC, failAfterMs = FAIL_AFTER_MS, healthEveryMs = HEALTH_EVERY_MS,
    directOnly = false, capture = null, captureAfterMs = CAPTURE_AFTER_MS, captureRetryMs = CAPTURE_RETRY_MS, probeEveryMs = PROBE_EVERY_MS } = {}) {
    super();
    this.segmentSec = segmentSec;
    this.ffmpegPath = ffmpegPath;
    this.clock = clock;
    this.now = now;
    this.log = log;
    this.spawn = spawn;
    this.setTimeout = st;
    this.clearTimeout = ct;
    this.setInterval = si;
    this.clearInterval = ci;
    this.failAfterMs = failAfterMs;
    this.healthEveryMs = healthEveryMs;
    this.realtime = realtime;
    this.directOnly = directOnly === true;
    this.directWrites = 0;  // Healthy media growth events across this recorder's lifetime, never serialized.
    this.capture = this.directOnly ? null : capture;                 // the back-up screen recorder, if this app has one
    this.captureAfterMs = captureAfterMs;
    this.captureRetryMs = captureRetryMs;
    this.probeEveryMs = probeEveryMs;
    this.captureEnabled = false;            // the host switched the back-up on (show-manager keeps it in the settings)
    this.captureWanted = false;             // the host pressed "Record my stream window instead": start it now
    this.capturing = null;                  // { run, source, bytes, best, lastSampleAt } while the back-up records
    this.captureIssue = null;               // 'capture_no_window' | 'capture_failed' while the back-up can't run
    this.lastCaptureTryAt = 0;
    this.probeTimer = null;
    this.healthTimer = null;
    this.badUrls = new Map();  // link -> skip until (it gave no video)
    this.verdict = null;       // why the last ask for a link came back empty: { reason, detail } (from show-manager)
    this.lastOutcome = null;   // 'no_link' | 'link' | 'capture': what the last try got
    this.lastRecError = null;  // ffmpeg's last words when a run wrote nothing
    this.lineDownTries = 0;
    this.hiccup = null;        // { since }: the video stopped moments ago; logged, not yet told to the host (CALM_MS)
    this.session = null;      // the recording in progress (session.json contents)
    this.dir = null;
    this.child = null;
    this.active = false;
    this.stopping = null;
    this.restartTimer = null;
    this.flushTimer = null;
    this.restartStep = 0;
    this.taps = new Map();    // server second -> weight
    // failure: { reason, text, detail, since } while the LIVE is on but nothing has been written for failAfterMs.
    // capture: { source, since, bytes, file } while the back-up records the stream window.
    this.state = { recording: false, dir: null, startedAt: null, bytes: 0, error: null, previewAt: null, moments: 0, momentAt: null, video: false, waitingSince: null,
      failure: null, tries: 0, nextTryAt: null, capture: null };
  }

  getState() {
    const r={...this.state};
    if(r.recording&&this.lastGrowAt>0)r.lastWriteAt=this.lastGrowAt;
    if(r.recording&&this.hiccup&&!r.failure){r.video=true;r.waitingSince=null;}   // a few seconds without video: calm
    return r;
  }
  _set(patch) { Object.assign(this.state, patch); this.emit('state', this.getState()); }

  static freeBytes(dir) {
    try { const s = fs.statfsSync(dir); return Number(s.bavail) * Number(s.bsize); } catch { return Infinity; }
  }

  // getStream(fresh) -> { url, kind, quality, codec, width?, height? } or null. Resolves the session folder.
  async start({ root, handle, hostId, roomId, getStream, app = null }) {
    if (this.active) return this.dir;
    if (!this.ffmpegPath || !fs.existsSync(this.ffmpegPath)) { this._set({ error: 'ffmpeg_missing' }); this.log('error', 'recording: ffmpeg is missing'); return null; }
    try { fs.mkdirSync(root, { recursive: true }); } catch (e) { this._set({ error: 'folder' }); this.log('error', `recording: can't create ${root}: ${e.message}`); return null; }
    if (Recorder.freeBytes(root) < MIN_FREE_BYTES) { this._set({ error: 'disk_full' }); this.log('warn', 'recording: less than 2 GB free, not recording'); return null; }
    const startedAt = this.clock();
    let dir = path.join(root, `${folderStamp(Date.now())} @${safeName(handle)}`);
    for (let i = 2; fs.existsSync(dir); i++) dir = path.join(root, `${folderStamp(Date.now())} @${safeName(handle)} (${i})`);
    try { fs.mkdirSync(dir, { recursive: true }); } catch { this._set({error:'folder'}); return null; }
    this.dir = dir;
    this.getStream = getStream;
    this.taps = new Map();
    // streamErrors: why TikTok's video couldn't be had (each distinct answer once, with a count); diag: tries, failures.
    this.session = { v: 1, ...(this.directOnly ? {show31Direct:true, hostId} : {}), app: app ? String(app) : null, handle: String(handle || ''), roomId: roomId ? String(roomId) : null, startedAt, endedAt: null, stream: null, runs: [], clips: {}, moments: [],
      streamErrors: [], diag: { tries: 0, lastTryAt: null, firstVideoAt: null, failure: null, failures: [], flags: null } };
    this.active = true;
    this.stopping = null;
    this.restartStep = 0;
    this.badUrls = new Map();
    this.verdict = null; this.lastOutcome = null; this.lastRecError = null;
    this.capturing = null; this.captureIssue = null; this.captureWanted = false; this.lastCaptureTryAt = 0; this._probeLinkLogged = false;
    this.liveSince = this.now(); this.lastGrowAt = 0; this.lastBytes = 0; this.hiccup = null;
    this.noLinkSince = null;
    this._set({ recording: true, dir, startedAt, bytes: 0, error: null, previewAt: null, moments: 0, video: false, waitingSince: this.now(), failure: null, tries: 0, nextTryAt: null, capture: null });
    const session = this.session;
    this._write();
    this.flushTimer = this.setInterval(() => {
      if (!this.active || this.session !== session) return;
      this._write(); this._writeTaps();
    }, FLUSH_EVERY_MS);
    if (this.flushTimer && this.flushTimer.unref) this.flushTimer.unref();
    this.healthTimer = this.setInterval(() => { if (this.session === session) this.checkHealth(); }, this.healthEveryMs);
    if (this.healthTimer && this.healthTimer.unref) this.healthTimer.unref();
    await this._run(false);
    return dir;
  }

  // Taps (1 each) and gift hype (10 per coin) at a SERVER time, for each song's hottest moment.
  noteActivity(weight, atMs) {
    if (!this.active || !(weight > 0)) return;
    const sec = Math.floor(Number(atMs) / 1000);
    this.taps.set(sec, (this.taps.get(sec) || 0) + weight);
  }

  // What the audience saw, at SERVER times: which song was on air (null = none, '?' = the website was unclear) and the
  // verdict cards of a song. The end of an artist's clip follows these (artist-media.js verdictTail).
  noteOnAir(song, atMs) {
    if (!this.active || !this.session) return;
    const list = this.session.onAir = this.session.onAir || [], id = song === null ? null : String(song).slice(0, 128);
    if (list.length ? list[list.length - 1].song === id : id === null) return;
    list.push({ at: Math.round(Number(atMs)), song: id });
    if (list.length > 2000) list.shift();
    this._write();
  }
  noteCard(card, atMs) {
    if (!this.active || !this.session || !card?.song || !['award', 'pass', 'gold', 'badge'].includes(card.kind)) return;
    const list = this.session.verdictCards = this.session.verdictCards || [];
    list.push({ at: Math.round(Number(atMs)), kind: card.kind, song: String(card.song).slice(0, 128) });
    if (list.length > 2000) list.shift();
    this._write();
  }

  // The host's "Clip that": a moment at a SERVER time (pressed just after it happened). Saved at once, so a crash keeps it.
  markMoment(atMs, by = 'button') {
    if (!this.active || !this.session) return null;
    const m = { at: Math.round(Number(atMs)), by: String(by) };
    (this.session.moments = this.session.moments || []).push(m);
    this._write();
    this._set({ moments: this.session.moments.length, momentAt: Date.now() });
    return m;
  }

  // What the room answers said about the LIVE (age-restricted, subscribers-only, LIVE Studio, multi-guest...): kept
  // per source (the last distinct set each) in session.json, so a 0 MB show can be explained afterwards: an answer
  // from this network next to one from the sign server's network tells a network problem from a LIVE/account one.
  noteRoomFlags(flags, source = 'room info') {
    if (!this.session || !flags || typeof flags !== 'object') return;
    const d = this._diag();
    const key = JSON.stringify(flags);
    const by = d.flagsBySource || (d.flagsBySource = {});
    const src = cleanErr(source, 40);
    if (by[src] && JSON.stringify(by[src]) === key && d.flags && JSON.stringify(d.flags) === key) return;
    by[src] = flags;
    d.flags = flags;
    this._write();
  }

  async _run(fresh) {
    if (!this.active || this.stopping || this.child) return;
    const attempt = this.attempt = Symbol();
    const current = () => this.active && !this.stopping && this.attempt === attempt && !this.child && !this.capturing;
    this.clearTimeout(this.restartTimer);
    this.restartTimer = null;
    if (this.capturing) return;                       // the back-up is recording: nothing to start
    if (this.captureWanted && await this._maybeCapture()) return;   // the host asked for the stream window: now
    if (!current()) return;
    const d = this._diag();
    d.tries = (d.tries || 0) + 1;
    d.lastTryAt = new Date(this.now()).toISOString();
    let stream = null;
    try { stream = await this.getStream(fresh); } catch (e) {
      if (!current()) return;
      this.log('warn', `recording: no stream link (${cleanErr(e && e.message)})`);
      this.noteStreamErrors([{ source: 'recorder', code: 'error', error: e && e.message }]);
    }
    if (!current() || this.session.diag !== d) return;
    stream = this._choose(stream);
    this._set({ tries: d.tries });
    if (!stream) {
      // TikTok can take a while to hand out the video link when a LIVE starts: keep asking every few seconds at first,
      // so the opening of the show (greetings, news) is not lost, then less often, for as long as the LIVE is on.
      this.lastOutcome = 'no_link';
      if (this.directOnly) this.checkHealth(true);
      if (this.noLinkSince == null) this.noLinkSince = this.now();
      if (await this._maybeCapture()) return;       // long enough without video: the back-up takes over (if it's on)
      if (current()) this._scheduleNoLink();
      return;
    }
    this.lastOutcome = 'link';
    this.noLinkSince = null;
    if (!this.session.stream) this.session.stream = { quality: stream.quality, codec: stream.codec || null, kind: stream.kind, width: stream.width || null, height: stream.height || null };
    const index = this.session.runs.length;
    const run = { index, startedAt: this.clock(), endedAt: null, samples: [], lastMediaMs: 0, quality: stream.quality || null, kind: stream.kind || null, from: stream.from || null };
    this.session.runs.push(run);
    this._write();
    if (!current()) return;
    let child;
    try {
      child = this.spawn(this.ffmpegPath, recordArgs(stream.url, index, { realtime: this.realtime, segmentSec: this.segmentSec, directOnly: this.directOnly }), { cwd: this.dir, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      run.endedAt = this.clock();
      run.error = this.lastRecError = cleanErr(e?.message || 'ffmpeg could not start');
      run.bytes = 0;
      this._write();
      this.log('error', `recording: ffmpeg failed to start (${run.error})`);
      if (this.directOnly) this.checkHealth(true);
      if (current()) this._scheduleRestart('ffmpeg could not start');
      return;
    }
    this.child = child;
    const began = this.now();
    if (this.directOnly) child[DIRECT_RUN] = { began, at:began, high:0, retry:false };
    let buf = '', errTail = '', lastSampleAt = 0, best = null;
    const ownsRun = () => this.active && !child.abandoned && this.child === child && this.attempt === attempt;
    child.stdout?.on('data', (chunk) => {
      if (!ownsRun()) return;
      buf += chunk.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        const eq = line.indexOf('=');
        if (eq < 0) continue;
        const k = line.slice(0, eq), v = line.slice(eq + 1);
        if (k === 'out_time_us' || k === 'out_time_ms') {
          const mediaMs = Math.floor(Number(v) / 1000);
          if (!(mediaMs > 0)) continue;
          const direct = child[DIRECT_RUN];
          if (direct && mediaMs > direct.high) { direct.high = mediaMs; direct.at = this.now(); }
          if (!this.state.video) {
            this.noLinkSince = null;
            if (!this._diag().firstVideoAt) this._diag().firstVideoAt = new Date(this.now()).toISOString();
            this._set({ video: true, waitingSince: null });
            this.log('info', 'recording: video is coming in');
          }
          const wall = this.clock() - mediaMs;               // server time when media time 0 would have arrived
          best = best === null ? wall : Math.min(best, wall);
          run.lastMediaMs = mediaMs;
          const now = this.now();
          if (!run.samples.length || now - lastSampleAt >= SAMPLE_EVERY_MS) {
            run.samples.push([mediaMs, best + mediaMs]);       // the earliest arrival seen = least network delay
            lastSampleAt = now; best = null;
            if (this.restartStep && now - began > GOOD_RUN_MS) this.restartStep = 0;
          }
        }
        // (total_size is "N/A" for a segmented recording: the size is read from the disk, see checkHealth)
      }
    });
    child.stderr?.on('data', (chunk) => { errTail = (errTail + chunk.toString()).slice(-600); });
    child.on('error', (e) => {
      if (!ownsRun() || this.stopping) return;
      this.lastRecError = cleanErr(e?.message);
      this.log('error', `recording: ffmpeg failed to start (${this.lastRecError})`);
      if (this.directOnly) this.checkHealth(true);
    });
    child.on('close', (code) => {
      if (!ownsRun()) return;
      run.endedAt = this.clock();
      this.child = null;
      run.bytes = this._mediaBytes(index);
      let lineDown = false, silent = false;
      if (!run.bytes) {
        // Nothing written: that link (or ffmpeg) didn't work. Skip it for a while so the next quality/format is tried.
        run.error = cleanErr(errTail.trim().split('\n').pop() || `ffmpeg exited with code ${code}`);
        this.lastRecError = run.error;
        lineDown = LINE_DOWN.test(errTail) && ++this.lineDownTries <= LINE_DOWN_TRIES;
        silent = !lineDown && SILENT.test(errTail);
        if (!lineDown) this.badUrls.set(stream.url, this.now() + BAD_LINK_MS);
        this.noteStreamErrors([{ source: 'ffmpeg', code: 'no_video', error: `${stream.quality || ''} ${stream.kind || ''}: ${run.error}` }]);
        this.log('warn', `recording: run ${index} (${stream.quality} ${stream.kind}${stream.from ? ` from the ${stream.from}` : ''}) wrote nothing: ${run.error}`);
      }
      if (!lineDown) this.lineDownTries = 0;
      if (this.state.video && !this.stopping) this._set({ video: false, waitingSince: this.now() });
      this._write();
      if (this.stopping) { this.stopping.resolve(); return; }
      if (!this.active) return;
      // (ffmpeg's message can quote the signed stream link: never logged as is)
      this.log('warn', `recording: ffmpeg stopped (code ${code})${errTail ? `: ${cleanErr(errTail.trim().split('\n').pop())}` : ''}`);
      if (Recorder.freeBytes(this.dir) < MIN_FREE_BYTES) { this._set({ error: 'disk_full' }); this._finish(); return; }
      if (this.directOnly) this.checkHealth(true);
      if (current() && child[DIRECT_RUN]?.retry) {
        // Keep prior pieces and the original recording. Only a closed
        // encoder may be replaced. Prefer another format, when available.
        this.badUrls.set(stream.url, this.now() + BAD_LINK_MS);
        this._armRestart(0);
      } else if (current()) this._scheduleRestart(`ffmpeg exited with code ${code}`, lineDown || silent ? 2 : Infinity);
    });
    this._previewWatch();
  }

  // ---------------------------------------------------------------- the back-up recording (the stream window)
  // Long enough without TikTok's video (or the host asked): record the stream window instead. True = it took over.
  async _maybeCapture() {
    if (!this.capture || !this.captureEnabled || this.capturing || this.stopping || !this.active || this.child) return false;
    const waited = this.noLinkSince != null ? this.now() - this.noLinkSince : 0;
    if (!this.captureWanted && (this.noLinkSince == null || waited < this.captureAfterMs)) return false;
    if (!this.captureWanted && this.lastCaptureTryAt && this.now() - this.lastCaptureTryAt < this.captureRetryMs) return false;
    const why = this.captureWanted ? 'the host asked for it' : `no video from TikTok for ${Math.round(waited / 1000)} s`;
    this.captureWanted = false;
    this.lastCaptureTryAt = this.now();
    return this._startCapture(why);
  }

  async _startCapture(why) {
    let source = null;
    try { source = await this.capture.pick(); } catch (e) { this.log('warn', `capture: can't list the windows (${cleanErr(e && e.message)})`); }
    if (!source) {
      this.captureIssue = 'capture_no_window';
      this.noteStreamErrors([{ source: 'capture', code: 'no_window', error: 'back-up recording: no stream window found' }]);
      this.log('warn', `capture: ${why}, but there is no stream window to record (open TikTok LIVE Studio or OBS, or pick the window in Settings)`);
      return false;
    }
    const index = this.session.runs.length;
    const run = { index, startedAt: this.clock(), endedAt: null, samples: [], lastMediaMs: 0, quality: 'window', kind: 'capture', from: 'window capture', capture: true, source: nameOf(source), file: null, mime: null };
    this.session.runs.push(run);
    this._write();
    const cap = { run, source, bytes: 0, best: null, lastSampleAt: 0, began: this.now() };
    this.capturing = cap;
    this.captureIssue = null;
    this.clearTimeout(this.restartTimer); this.restartTimer = null;
    try {
      const info = await this.capture.start({
        dir: this.dir, base: `capture-${index}`, source,
        onProgress: (p) => this._captureProgress(cap, p),
        onEnd: (r) => this._captureEnded(cap, r || {}),
      });
      if (this.capturing !== cap) return true;          // ended (or stopped) while starting: its onEnd took care of it
      run.file = info && info.file ? path.basename(String(info.file)) : `capture-${index}.webm`;
      run.mime = (info && info.mime) || null;
      if (info && info.width) { run.width = Number(info.width) || null; run.height = Number(info.height) || null; }
      if (!this.session.stream) this.session.stream = { quality: 'window', codec: videoIsH264(run.mime) ? 'h264' : null, kind: 'capture', width: run.width || null, height: run.height || null };
      this._write();
      this.lastOutcome = 'capture';
      this.noLinkSince = null;
      if (!this._diag().firstVideoAt) this._diag().firstVideoAt = new Date(this.now()).toISOString();
      this._set({ video: true, waitingSince: null, capture: { source: run.source, since: this.now(), bytes: 0, file: run.file } });
      this.log('info', `capture: recording the stream window "${run.source}" instead (${why}; ${run.mime || 'browser recorder'})`);
      this._scheduleProbe();
      return true;
    } catch (e) {
      if (this.capturing === cap) this.capturing = null;
      run.endedAt = this.clock();
      run.error = cleanErr((e && e.message) || e);
      run.bytes = 0;
      this._write();
      this.lastRecError = run.error;
      this.captureIssue = 'capture_failed';
      this.noteStreamErrors([{ source: 'capture', code: 'failed', error: run.error }]);
      this.log('warn', `capture: couldn't start recording "${run.source}" (${run.error})`);
      return false;
    }
  }

  // The screen recorder handed over a piece of the file: media time (ms since it started) and bytes written so far.
  _captureProgress(cap, { mediaMs, bytes } = {}) {
    if (this.capturing !== cap) return;
    const run = cap.run;
    const m = Math.floor(Number(mediaMs) || 0);
    if (Number.isFinite(Number(bytes))) cap.bytes = Math.max(cap.bytes, Number(bytes));
    if (!(m > 0)) return;
    const wall = this.clock() - m;
    cap.best = cap.best === null ? wall : Math.min(cap.best, wall);
    run.lastMediaMs = m;
    const now = this.now();
    if (!run.samples.length || now - cap.lastSampleAt >= SAMPLE_EVERY_MS) {
      run.samples.push([m, cap.best + m]);
      cap.lastSampleAt = now; cap.best = null;
    }
  }

  // The screen recorder stopped: the window closed, an error, or stop(). The run is closed; the file is cut into pieces
  // after the LIVE (clip-jobs). If the LIVE goes on, TikTok is asked for the video again and the back-up re-arms.
  _captureEnded(cap, { error } = {}) {
    if (this.capturing !== cap) return;
    this.capturing = null;
    this.clearTimeout(this.probeTimer); this.probeTimer = null;
    const run = cap.run;
    run.endedAt = this.clock();
    run.bytes = this._captureBytes(run) || cap.bytes || 0;
    if (error) run.error = cleanErr(error);
    this._write();
    if (this.stopping) { if (this.stopping.resolveCapture) this.stopping.resolveCapture(); return; }
    if (!this.active) return;
    if (!run.bytes) { this.lastRecError = run.error || 'the back-up recording wrote nothing'; this.captureIssue = 'capture_failed'; }
    this._set({ video: false, waitingSince: this.now(), capture: null });
    this.log('warn', `capture: the stream window recording ended${error ? ` (${cleanErr(error)})` : ''}; asking TikTok for the video again`);
    this.lastOutcome = 'no_link';
    this.noLinkSince = this.now();
    this.lastCaptureTryAt = this.now();
    this._scheduleNoLink();
  }

  // While the back-up records: TikTok is still asked once a minute, so session.json shows what it answered for the
  // whole LIVE. A link that turns up is noted, not used (one continuous picture for the LIVE).
  _scheduleProbe() {
    this.clearTimeout(this.probeTimer);
    this.probeTimer = this.setTimeout(async () => {
      this.probeTimer = null;
      if (!this.capturing || !this.active || this.stopping) return;
      const d = this._diag();
      d.tries = (d.tries || 0) + 1;
      d.lastTryAt = new Date(this.now()).toISOString();
      let s = null;
      try { s = await this.getStream(true); } catch (e) { this.noteStreamErrors([{ source: 'recorder', code: 'error', error: e && e.message }]); }
      if (s && !this._probeLinkLogged) { this._probeLinkLogged = true; this.log('info', 'capture: TikTok now lists a video link; keeping the back-up recording for the rest of this LIVE'); }
      if (this.capturing && this.active && !this.stopping) this._scheduleProbe();
    }, this.probeEveryMs);
  }

  // The host's "Record my stream window instead" (the red card): the back-up starts now, for this LIVE.
  captureNow() {
    if (!this.active || this.stopping || this.capturing || !this.capture) return false;
    this.captureEnabled = true;
    this.captureWanted = true;
    this.lastCaptureTryAt = 0;
    this.clearTimeout(this.restartTimer); this.restartTimer = null;
    this.log('info', 'capture: the host asked to record the stream window');
    if (this.child) { try { this.child.kill(); } catch {} return true; }   // its close handler runs the loop again -> capture
    this._run(true);
    return true;
  }

  // Settings > back-up recording. Switching it off while it records ends the capture (TikTok is asked again).
  setCaptureEnabled(on) {
    this.captureEnabled = !!on;
    if (!on) { this.captureWanted = false; this.captureIssue = null; }
    if (!on && this.capturing && this.capture) { try { const p = this.capture.stop(); if (p && p.catch) p.catch(() => {}); } catch {} }
  }

  _captureBytes(run = null) {
    let n = 0;
    try {
      for (const f of fs.readdirSync(this.dir)) {
        if (!CAPTURE_FILE.test(f)) continue;
        if (run && run.file && f !== run.file) continue;
        n += fs.statSync(path.join(this.dir, f)).size;
      }
    } catch {}
    return n;
  }

  // Bytes of the recording pieces on disk (one run's, or all of them).
  _mediaBytes(index = null) {
    let n = 0;
    try {
      for (const f of fs.readdirSync(this.dir)) {
        const m = /^part-(\d+)-\d+\.mp4$/.exec(f);
        if (m && (index === null || Number(m[1]) === index)) n += fs.statSync(path.join(this.dir, f)).size;
      }
    } catch {}
    return n;
  }

  // The best link not known to fail, with the source it came from. All of them failed: start over with the first.
  _choose(stream) {
    if (!stream || !stream.url) return null;
    const now = this.now();
    for (const [u, until] of this.badUrls) if (until <= now) this.badUrls.delete(u);
    const { alternates, ...first } = stream;
    const all = [first, ...(Array.isArray(alternates) ? alternates : [])].filter((c) => c && c.url).map((c) => ({ ...c, from: c.from || first.from || null }));
    const ok = all.find((c) => !this.badUrls.has(c.url));
    if (ok) return ok;
    this.badUrls.clear();
    return all[0];
  }

  _diag() {
    if (!this.session) return {};
    return this.session.diag || (this.session.diag = { tries: 0, lastTryAt: null, firstVideoAt: null, failure: null, failures: [], flags: null });
  }

  // What each try to get TikTok's video found (from show-manager): every distinct answer is kept once in session.json
  // (source, code, HTTP status, message, first/last time, count), so a host can send the file. `verdict` = why it came
  // back empty overall: { reason: 'stream_restricted' | 'stream_blocked' | 'stream_unavailable' | ..., detail }.
  noteStreamErrors(tries, verdict) {
    if (verdict !== undefined) this.verdict = verdict;
    if (!this.session || !Array.isArray(tries) || !tries.length) return;
    const list = this.session.streamErrors = this.session.streamErrors || [];
    const at = new Date(this.now()).toISOString();
    let added = false;
    for (const t of tries) {
      // http = the HTTP status of a refused request; status = TikTok's own status_code inside a 200 answer (4003110...).
      const e = { source: cleanErr(t.source, 40), code: cleanErr(t.code || 'error', 40), http: Number(t.http) || null, status: Number(t.status) || null, error: cleanErr(t.error) };
      const hit = list.find((x) => x.source === e.source && x.code === e.code && x.http === e.http && (x.status || null) === e.status && x.error === e.error);
      if (hit) { hit.last = at; hit.count = (hit.count || 0) + 1; continue; }
      list.push({ ...e, first: at, last: at, count: 1 });
      added = true;
    }
    while (list.length > MAX_STREAM_ERRORS) {
      let oldest = 0;
      for (let i = 1; i < list.length; i++) if (list[i].last < list[oldest].last) oldest = i;
      list.splice(oldest, 1);
    }
    if (added) this._write();
  }

  // Every few seconds while recording: how much is on disk, and whether the LIVE is actually being saved. Nothing new
  // written for failAfterMs (no video link, or a link that gives nothing) = a failure the host and the site are told.
  checkHealth(directFailure = false) {
    if (!this.active || this.stopping || !this.dir) return;
    if (this.directOnly && Recorder.freeBytes(this.dir) < MIN_FREE_BYTES) {
      this._set({ error: 'disk_full' });
      void this.stop();
      return;
    }
    const now = this.now();
    const capBytes = this.capturing ? Math.max(this._captureBytes(this.capturing.run), this.capturing.bytes) : 0;
    // Pieces on disk + capture files (the active one is still being written: its size is what the recorder handed over).
    const bytes = this._mediaBytes() + Math.max(this._captureBytes(), capBytes);
    const growing = bytes > this.lastBytes;
    if (growing) { this.lastBytes = bytes; this.lastGrowAt = now; }
    // Status metadata, encoder timestamps and final buffered writes cannot clear a host alert.
    if (this.directOnly && growing && !directFailure && this.state.video && this.child && !this.child[DIRECT_RUN]?.retry) ++this.directWrites;
    if (bytes !== this.state.bytes) this._set({ bytes });
    if (this.capturing && this.state.capture && this.state.capture.bytes !== capBytes) this._set({ capture: { ...this.state.capture, bytes: capBytes } });
    const okSince = Math.max(this.liveSince || 0, this.lastGrowAt || 0);
    if (this.hiccup && growing && !directFailure && this.state.video && this.child && !this.child[DIRECT_RUN]?.retry) {
      this.hiccup = null;
      if (!this.state.failure) this.log('info', 'recording: the LIVE is being saved again');
    }
    // The recording worked and stopped a moment ago: say so in the log now, tell the host only if it lasts.
    if (this.directOnly && this.lastGrowAt > 0 && !this.state.failure && !this.state.error) {
      if (directFailure && !this.hiccup) {
        this.hiccup = { since: now };
        this.log('error', `recording: NOT RECORDING right now (${this.lastRecError || 'ffmpeg stopped'}); starting again`);
      }
      if (this.hiccup) {
        if (now - this.hiccup.since < CALM_MS) return;
        directFailure = true;
      }
    }
    if (!directFailure && now - okSince < this.failAfterMs) {
      // A scheduled retry or the last buffered write before close does not prove recovery.
      if (this.state.failure && (!this.directOnly || (growing && this.state.video && this.child && !this.child[DIRECT_RUN]?.retry))) this._clearFailure();
      return;
    }
    let reason, detail;
    if (this.capturing) {
      reason = 'capture_failed';
      detail = `the stream window recording ("${this.capturing.run.source}") is not writing anything`;
    } else if (this.lastOutcome === 'link' || this.child) {
      reason = 'recording_failed';
      detail = this.child ? (this.lastRecError || 'ffmpeg is running but nothing is being written') : (this.lastRecError || 'ffmpeg stopped');
    } else if (this.captureIssue && this.captureEnabled) {
      // The back-up should have taken over but couldn't: that is what the host can act on (TikTok's answer rides along).
      reason = this.captureIssue;
      detail = `${reason === 'capture_no_window' ? 'no stream window found' : (this.lastRecError || 'the back-up recording failed')}${this.verdict && this.verdict.detail ? ` · TikTok: ${this.verdict.detail}` : ''}`;
    } else {
      reason = (this.verdict && FAILURE_TEXT[this.verdict.reason]) ? this.verdict.reason : 'stream_unavailable';
      detail = (this.verdict && this.verdict.detail) || 'no answer from TikTok had a video link';
    }
    this._setFailure(reason, cleanErr(detail, 300), okSince);
  }

  _setFailure(reason, detail, since) {
    const cur = this.state.failure;
    if (cur && cur.reason === reason && cur.detail === detail) return;
    const failure = { reason, text: FAILURE_TEXT[reason], detail, since: cur ? cur.since : since };
    const d = this._diag();
    const at = new Date(this.now()).toISOString();
    d.failure = { ...failure, since: new Date(failure.since).toISOString() };
    d.failures = d.failures || [];
    if (!cur || cur.reason !== reason) {
      const open = d.failures[d.failures.length - 1];
      if (open && !open.to) open.to = at;
      d.failures.push({ reason, from: cur ? at : new Date(failure.since).toISOString(), to: null, detail });
      if (d.failures.length > MAX_FAILURES) d.failures.splice(0, d.failures.length - MAX_FAILURES);
    } else d.failures[d.failures.length - 1].detail = detail;
    this.hiccup = null;
    this._set({ failure });
    this._write();
    this.log('error', `recording: NOT RECORDING (${reason}) for ${Math.round((this.now() - failure.since) / 1000)} s: ${detail}`);
    if (!cur) this.emit('failure', failure);
  }

  _clearFailure() {
    const d = this._diag();
    const open = (d.failures || [])[(d.failures || []).length - 1];
    if (open && !open.to) open.to = new Date(this.now()).toISOString();
    d.failure = null;
    this._set({ failure: null });
    this._write();
    this.log('info', 'recording: the LIVE is being saved again');
  }

  _askQuit(child) {
    const direct = child[DIRECT_RUN];
    if (direct?.quit) return;
    if (direct) direct.quit = true;
    // (an ffmpeg that is already gone answers the 'q' with an error on its input, later and outside this try: it is
    // taken here, or it would be an uncaught error of the whole app. Its 'close' ends the wait either way.)
    let said = false;
    const early = (e) => { if (said) return; said = true; this.log('info', `recording: ffmpeg input closed early: ${cleanErr((e && (e.code || e.message)) || 'unknown')}`); };
    try { if (child.stdin && typeof child.stdin.on === 'function') child.stdin.on('error', early); child.stdin.write('q'); child.stdin.end(); } catch {}
  }

  // A failed direct stream can remain open indefinitely. Only the host's
  // retry path may retire it. Give a moving clock one extra health period
  // for a delayed fragment. Timestamps alone never prove a disk write.
  _retryStalled(child) {
    const direct = child[DIRECT_RUN];
    if (!direct || direct.retry || this.state.failure?.reason !== 'recording_failed') return false;
    const stalled = () => {
      if (this.child !== child || !this.active || this.stopping || this.state.error) return false;
      this.checkHealth(); // Re-read disk growth and free space before acting.
      const now = this.now(), silent = now - Math.max(direct.began, this.lastGrowAt || 0);
      return this.child === child && this.active && !this.stopping && !this.state.error &&
        this.state.failure?.reason === 'recording_failed' &&
        silent >= this.failAfterMs && (now - direct.at >= this.failAfterMs || silent >= 2 * this.failAfterMs);
    };
    if (!stalled()) return false;
    direct.retry = true;
    const timer = this.setTimeout(() => {
      if (!stalled()) { direct.retry = false; return; }
      try { if (child.kill() === false) direct.retry = false; } catch { direct.retry = false; }
    }, STOP_GRACE_MS);
    child.once('close', () => this.clearTimeout(timer));
    this._askQuit(child);
    return true;
  }

  // The host pressed "Try again" (or "Check TikTok now"): ask TikTok for the video right away, every few seconds again.
  retryNow() {
    if (!this.active || this.stopping || this.capturing) return false;
    if (this.child) return this._retryStalled(this.child);
    this.clearTimeout(this.restartTimer); this.restartTimer = null;
    this.noLinkSince = this.now();
    this.badUrls.clear();
    this.lastCaptureTryAt = 0;
    this.log('info', 'recording: asking TikTok for the video now');
    this._run(true);
    return true;
  }

  _scheduleNoLink() {
    const waited = this.now() - this.noLinkSince;
    const step = NO_LINK_RETRY.find((s) => waited < s.untilMs) || NO_LINK_RETRY[NO_LINK_RETRY.length - 1];
    // One log line per change of pace (and every 10 min), not one every 4 s.
    if (this._noLinkPace !== step.everyMs || this.now() - (this._noLinkLoggedAt || 0) > 600000) {
      this._noLinkPace = step.everyMs; this._noLinkLoggedAt = this.now();
      this.log('warn', `recording: no video link from TikTok for ${Math.round(waited / 1000)} s${this.verdict ? ` (${this.verdict.reason}: ${cleanErr(this.verdict.detail, 200)})` : ''}; asking again every ${step.everyMs / 1000} s`);
    }
    this.clearTimeout(this.restartTimer);
    // The back-up (when on) takes over at captureAfterMs: the next ask must not wait past it.
    let ms = step.everyMs;
    if (this.capture && this.captureEnabled && !this.capturing) {
      const left = this.captureAfterMs - waited;
      if (left > 0 && left < ms) ms = Math.max(1000, left);
    }
    this._armRestart(ms);
    this._set({ nextTryAt: this.now() + ms });
  }

  _armRestart(ms) {
    const session = this.session, attempt = this.attempt;
    const timer = this.setTimeout(() => {
      if (this.restartTimer !== timer || this.session !== session || this.attempt !== attempt) return;
      this.restartTimer = null;
      this._run(true);
    }, ms);
    this.restartTimer = timer;
  }

  _previewWatch() {
    const child = this.child;
    const p = path.join(this.dir, 'preview.jpg');
    let last = 0;
    const tick = () => {
      if (!child || this.child !== child || !this.active) return;
      try { const m = fs.statSync(p).mtimeMs; if (m > last) { last = m; this._set({ previewAt: this.now() }); } } catch {}
      const t = this.setTimeout(tick, 2000); if (t && t.unref) t.unref();
    };
    tick();
  }

  // maxStep: with the line down, never wait past RESTART_MS[2] (10 s): the show is missing.
  _scheduleRestart(why, maxStep = Infinity) {
    const ms = RESTART_MS[Math.min(this.restartStep, RESTART_MS.length - 1, maxStep)];
    this.restartStep++;
    this.log('info', `recording: restarting in ${ms / 1000} s (${why})`);
    this.clearTimeout(this.restartTimer);
    this._armRestart(ms);
    this._set({ nextTryAt: this.now() + ms });
  }

  // Stops cleanly ('q' lets ffmpeg close the last piece properly; the screen recorder closes its file). Resolves the
  // session folder.
  // ONE stop at a time: while ffmpeg closes its last piece the recording still counts as running, and the show asks again
  // on every state change of those moments (the LIVE ended). A second run of the steps below wrote 'q' to an ffmpeg whose
  // input the first had just closed ("uncaught: write after end" in the log each time a LIVE ended) and took over the
  // first one's wait, which then never came back. Every ask now gets the answer of the one stop that runs.
  get isStopping() { return !!this._stopRun; }
  stop() {
    if (!this.active) return Promise.resolve(this.dir);
    if (!this._stopRun) this._stopRun = this._stop().finally(() => { this._stopRun = null; });
    return this._stopRun;
  }
  async _stop() {
    this.clearTimeout(this.restartTimer); this.restartTimer = null;
    this.clearTimeout(this.probeTimer); this.probeTimer = null;
    const child = this.child;
    if (child) {
      let resolve; const done = new Promise((r) => { resolve = r; });
      this.stopping = { resolve };
      this._askQuit(child);
      // (an ffmpeg that ignores the 'q' is ended by force; one that does not close even then is given up on after the
      // same wait again, or the recorder would count as recording for good and no later LIVE would be recorded)
      let gaveUp = null;
      const kill = this.setTimeout(() => {
        if (this.child !== child) return;
        try { child.kill(); } catch {}
        gaveUp = this.setTimeout(() => {
          if (this.child !== child) return;
          this.log('warn', 'recording: ffmpeg did not close after it was ended; marked as stopped (the next LIVE records as usual)');
          child.abandoned = true; if (this.child === child) this.child = null;
          resolve();
        }, STOP_GRACE_MS);
      }, STOP_GRACE_MS);
      await done;
      this.clearTimeout(kill); this.clearTimeout(gaveUp);
    }
    const cap = this.capturing;
    if (cap) {
      this.stopping = this.stopping || { resolve: () => {} };
      const ended = new Promise((r) => { this.stopping.resolveCapture = r; });
      try { await this.capture.stop(); } catch (e) { this.log('warn', `capture: stop failed (${cleanErr(e && e.message)})`); }
      let grace;
      await Promise.race([ended, new Promise((r) => { grace = this.setTimeout(r, STOP_GRACE_MS); })]);
      this.clearTimeout(grace);
      if (this.capturing === cap) this._captureEnded(cap, {});
    }
    this._finish();
    return this.dir;
  }

  _finish() {
    if (!this.active) return;
    this.active = false;
    this.hiccup = null;
    this.attempt = null;
    this.clearTimeout(this.restartTimer); this.restartTimer = null;
    this.clearTimeout(this.probeTimer); this.probeTimer = null;
    this.capturing = null;
    this.clearInterval(this.flushTimer); this.flushTimer = null;
    this.clearInterval(this.healthTimer); this.healthTimer = null;
    if (this.session) {
      this.session.endedAt = this.clock();
      // How it went, for the Recordings list: nothing on disk = "Recording failed" with the reason.
      const d = this._diag();
      const bytes = this._mediaBytes() + this._captureBytes();
      d.recordedBytes = bytes;
      const open = (d.failures || [])[(d.failures || []).length - 1];
      if (open && !open.to) open.to = new Date(this.now()).toISOString();
      if (!bytes && !d.failure) {
        const reason = this.lastOutcome === 'link' ? 'recording_failed' : (this.captureIssue && this.captureEnabled) ? this.captureIssue : (this.verdict && FAILURE_TEXT[this.verdict.reason] ? this.verdict.reason : 'stream_unavailable');
        const detail = cleanErr(reason === 'recording_failed' ? (this.lastRecError || 'no video arrived') : ((this.verdict && this.verdict.detail) || 'no answer from TikTok had a video link'), 300);
        d.failure = { reason, text: FAILURE_TEXT[reason], detail, since: new Date(this.liveSince || this.now()).toISOString() };
      }
      d.result = bytes ? ((d.failures || []).length ? 'partial' : 'ok') : 'failed';
      if ((this.session.runs || []).some((r) => r.capture)) d.captured = true;
      this._write(); this._writeTaps();
    }
    this._set({ recording: false, video: false, failure: null, nextTryAt: null, capture: null });
    this.emit('finished', { dir: this.dir, session: this.session });
  }

  _write() {
    if (!this.dir || !this.session) return;
    try {
      // Keep any clip status another part of the app wrote meanwhile.
      const file = path.join(this.dir, 'session.json');
      let clips = this.session.clips;
      try { const cur = JSON.parse(fs.readFileSync(file, 'utf8')); if (cur && cur.clips) clips = { ...cur.clips, ...clips }; } catch {}
      this.session.clips = clips;
      fs.writeFileSync(file + '.tmp', JSON.stringify(this.session, null, 1));
      fs.renameSync(file + '.tmp', file);
      if (this.directOnly && this.state.error === 'folder') this._set({ error: null });
    } catch (e) {
      this.log('warn', `recording: can't save session.json (${e.message})`);
      if (this.directOnly && !this.state.error) this._set({ error: e.code === 'ENOSPC' ? 'disk_full' : 'folder' });
    }
  }

  _writeTaps() {
    if (!this.dir) return;
    try { fs.writeFileSync(path.join(this.dir, 'taps.json'), JSON.stringify(Object.fromEntries(this.taps))); } catch {}
  }
}

module.exports = { Recorder, recordArgs, safeName, folderStamp, cleanErr, SEGMENT_SEC, MIN_FREE_BYTES, NO_LINK_RETRY, FAIL_AFTER_MS, FAILURE_TEXT, CAPTURE_FILE };
