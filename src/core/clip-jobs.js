'use strict';
// After a LIVE ends: asks the site which reviews played during the recording, cuts each one on this computer
// (clipper.js), uploads the files with one-time links from the site, and tells the site they're ready. The site
// attaches them to the submissions and lets the artists know. Nothing here needs the host: it runs by itself, and the
// window's "Make & send clips" button runs it again for a recording (only what isn't sent yet).
//
// Status per review lives in the recording's session.json under `clips[play_id]`:
//   { status: 'sent' | 'failed' | 'not_recorded' | 'working', at, error?, files? }

const EventEmitter = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const C = require('./clipper');
const { artistCanvas, recordedHighlight, gapMs } = require('./artist-media');
const { finalizeArgs } = require('./capture');

// Host archives can include an existing MP4 of matching length. Duration alone
// cannot identify the source of an artist's song. Prefer intact recorder parts,
// including old sessions. Otherwise require a locally produced archive that
// has not changed since the join. Never replace a host's existing archive.
function artistTimeline(dir, session, delayMs, range) {
  if (!session.show31Direct || !session.joined) return C.timeline(session, delayMs);
  // A separate connection later in the night may have lost a segment.
  // Verify every run touched by this cut. Never drop a damaged run in a cut.
  const mappedTimeline = C.timeline(session, delayMs);
  const required = new Set(mappedTimeline.filter(p => p.wallStart < range.to && p.wallEnd > range.from)
    .map(p => p.run.index));
  const partsFor = run => required.has(run.index) ? C.readParts(dir, run.index, run) : [];
  const originals = (session.runs || []).map(run => ({...run, parts:partsFor(run)}));
  const regular = (file, same = () => true) => {
    if (!file || path.basename(file) !== file) return false;
    try {
      const info = fs.lstatSync(path.join(dir, file));
      return info.isFile() && info.size > 0 && same(info);
    } catch { return false; }
  };
  const intact = originals.every((run,i) => {
    if (!required.has(run.index)) return true;
    const mapped = session.runs[i].parts || [];
    return Number.isInteger(run.index) && run.parts.length === mapped.length &&
      new Set(run.parts.map(p => p.file)).size === mapped.length &&
      run.parts.every((part,n) => part.file.startsWith('part-' + run.index + '-') &&
        part.start === mapped[n].start && part.end === mapped[n].end &&
        part.end > part.start && regular(part.file));
  });
  if (intact) return C.timeline({...session,runs:originals}, delayMs);
  const receipts = session.joined.directSources;
  const files = session.joined.files;
  if (Array.isArray(receipts) && files?.length && files.length === receipts.length &&
      files.every(({file},i) => receipts[i]?.file === file &&
        regular(file, info => info.size === receipts[i].bytes && info.mtimeMs === receipts[i].modified)))
    return C.timeline(session, delayMs);
  throw Object.assign(new Error('Keep this folder. The original recording pieces or an unchanged LIVE Link archive are required.'), {code:'ARTIST_SOURCE'});
}

const CONTENT_TYPE = { full: 'video/mp4', highlight: 'video/mp4', vertical: 'video/mp4', poster: 'image/jpeg' };
const clipAccessDenied = e => e?.status === 401 || e?.status === 403;
const MIN_COVERAGE = 0.6;   // a review the recording covers less than this is skipped (recording started late, gap)
const MAX_ATTEMPTS = 3;     // a review that failed this often waits for the host's "Make & send clips"
const MIN_ROOM_BYTES = 1024 ** 3;   // a clip is not started with less free space than this
// The website or the line was down. That says nothing about the clip, so it costs no try: the clip waits on this PC.
const outage = (e) => {
  if (!e) return false;
  if (e.network === true || e.status === 0) return true;
  const s = Number(e.status || e.httpStatus);
  return s >= 500 || s === 408 || s === 429;
};
const clockStamp = (ms) => { const d = new Date(Number(ms)); return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('.'); };

// What is sent with a clip as its recipe (the site keeps it as it is). 2.2.0: app_version = the LIVE Link version that
// BUILT the clip (highlight and full review are cut in the same job, and the full review is sent later with this same
// saved recipe), so a clip's builder version can always be told afterwards. Nothing else in the recipe changed.
function buildRecipe(plan, opts, appVersion) {
  const recipe = { hot: plan.hot ? { from: new Date(plan.hot.from).toISOString(), weight: plan.hotWeight } : null, delay_ms: opts.delayMs };
  if (appVersion) recipe.app_version = String(appVersion);
  return recipe;
}

const KINDS = ['highlight', 'poster', 'vertical'];
const clipFile = (job, kind) => path.join(job, kind === 'poster' ? 'poster.jpg' : `${kind}.mp4`);
const fullWindowOf = (plan) => ({ from: plan.full.from, to: plan.full.to });

// Bind each artist before rendering the first clip, including open rows.
// A title, an artist name or a shared timestamp cannot prove a submission.
function observeSubmission(row, prior, requirePair) {
  const uuid = id => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
  const valid = id => requirePair ? uuid(id) : typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);
  const supplied = row.submission_id;
  const bound = prior?.playSubmission ?? prior?.fullWindow?.submission;
  const invalid = (requirePair && !uuid(row.play_id)) || ((supplied != null || requirePair) && !valid(supplied));
  if (bound != null) {
    const conflict = prior.fullWindow?.submission != null && prior.fullWindow.submission !== bound;
    return { bound, mismatch:invalid || conflict || !valid(bound) || supplied !== bound };
  }
  // A historical completed row has nothing to transfer. Preserve its
  // original receipts without attaching it to a newly observed submission.
  if (prior?.status === 'sent' && !prior.submissionHold) return { mismatch:false };
  // Only our explicit, never-attempted first observation can be corrected.
  // Do not retroactively assign historical files lacking submission evidence.
  const clean = !prior || (prior.awaitingSubmission === true && prior.status === 'pending' &&
    Number.isFinite(prior.playStart) && prior.playStart === Date.parse(row.started_at) &&
    (prior.playEnd == null || prior.playEnd === Date.parse(row.ended_at)) &&
    !prior.attempts && !prior.files && !prior.job && !prior.fullWindow &&
    !prior.highlightReceipt && !prior.fullReceipt && !prior.error);
  if (invalid) return { mismatch:true, awaiting:clean };
  if (supplied == null) return { mismatch:!!prior?.submissionHold }; // legacy adapter only
  return clean ? { bound:supplied, mismatch:false } : { mismatch:true };
}

// A historical state label alone is not a site receipt. Keep these local
// for reconciliation without re-sending a possibly delivered artist clip.
function deliveryState(id, clip, strict) {
  const state = clip?.status;
  if (!strict || (state !== 'sent' && state !== 'highlight_sent')) return state;
  const exact = r => r?.ok === true && !r.error && r.url === 'https://reactivvibeai.com/review/' + id;
  if ((clip.job && clip.job !== id) || !exact(clip.highlightReceipt) ||
      (state === 'sent' && !exact(clip.fullReceipt))) return 'unverified';
  return state;
}

// Local camera loss is separate from the service acknowledging both files.
// Neither the count nor the missing time is part of the artist upload recipe.
function countSentWithGaps(clips) {
  let count = 0;
  for (const [id, c] of Object.entries(clips || {})) {
    const ms = c?.fullWindow?.media?.gapMs;
    if (Number.isSafeInteger(ms) && ms > 0 && deliveryState(id, c, true) === 'sent') count++;
  }
  return count;
}

function noteMissing(media, tl, window) {
  const missing = gapMs(tl, window);
  if (missing) media.gapMs = missing;
}

const HANG_MS = 10 * 60000;   // an ffmpeg that writes nothing for this long is ended, or the clips behind it wait forever

class ClipJobs extends EventEmitter {
  constructor({ api, ffmpegPath, fontFile, log = () => {}, spawn = require('child_process').spawn, fetch = globalThis.fetch, getOptions = () => ({}), now = Date.now, appVersion = null, hangMs = HANG_MS }) {
    super();
    this.hangMs = hangMs;
    this.receiptWaitMs = [250, 1000, 3000];
    this.owedReceipts = new Map();     // delivered, but the receipt could not be written to session.json yet
    this.appVersion = appVersion ? String(appVersion) : null;   // 2.2.0: stamped into every clip's recipe
    this.api = api;
    this.ffmpegPath = ffmpegPath;
    this.fontFile = fontFile;
    this.log = log;
    this.spawn = spawn;
    this.fetch = fetch;
    this.getOptions = getOptions;     // { delayMs, padStartMs, ... } from the site's config (or the defaults)
    this.now = now;
    this.queue = [];
    this.transfers = new Map();
    this.running = null;               // dir being processed
    this.runningLocalOnly = false;
  }

  // Queue a recording folder. force: also redo reviews that failed or were skipped. reviews: false = only the host's
  // "Clip that" moments (review clips aren't switched on for this channel). Moments are always made, after the reviews.
  enqueue(dir, { force = false, reviews = true } = {}) {
    // A slow local archive join can overlap the delayed review lookup.
    // Keep exactly one authorized non-forced pass. The next job checks
    // consent, the recording owner and clip permissions again before I/O.
    if (this.running === dir &&
        !(this.runningLocalOnly && !force && reviews && this.reviewAllowed?.(dir))) return;
    const q = this.queue.find((x) => x.dir === dir);
    if (q) { q.force = q.force || force; q.reviews = q.reviews || reviews; return; }
    this.queue.push({ dir, force, reviews });
    this._next();
  }

  async _next() {
    if (this.running || !this.queue.length) return;
    const { dir, force, reviews } = this.queue.shift();
    this.running = dir;
    this.runningLocalOnly = !reviews;
    try {
      // A back-up recording (the stream window, 2.0.8) is cut into the usual pieces first, so everything below reads it.
      try { await this.processCaptures(dir); }
      catch (e) { this.log('error', `capture: ${path.basename(dir)}: ${e && e.message}`); }
      // Another job or a capture conversion can take minutes. Recheck permission before sending.
      let result;
      try { if (reviews && (!this.reviewAllowed || this.reviewAllowed(dir))) result = await this.processSession(dir, { force }); }
      catch (e) { this.log('error', `clips: ${path.basename(dir)}: ${e && e.message}`);
        const issue = clipAccessDenied(e) ? 'access' : 'pending';
        if (this.reviewAllowed?.(dir)) {
          try { this._markSession(dir, { clipCheckIssue:issue }); } catch { /* preserve the original failure */ }
        }
        this.emit('progress', { dir, phase: 'error', error: e && e.message, ...(this.reviewAllowed ? {issue} : {}), ...(outage(e) ? {outage:true} : {}) });
      }
      try { await this.processMoments(dir); }
      catch (e) { this.log('error', `moments: ${path.basename(dir)}: ${e && e.message}`); this.emit('progress', { dir, phase: 'moments_done', made: 0, failed: 1, total: 0 }); }
      // Wait for the manager's scheduled recheck before joining this local
      // archive. Joining early keeps two copies because raw segments are
      // reclaimable only after every artist receipt has been verified.
      if (result?.recheckAt && this.waitForRecheck?.(dir)) return;
      try { await this.processFullShow(dir); }
      catch (e) { this.log('error', `full show: ${path.basename(dir)}: ${e && e.message}`); this.emit('progress', { dir, phase: 'fullshow_done', ok: false, error: e && e.message }); }
    } finally {
      this.running = null;
      this.runningLocalOnly = false;
      if (!this.queue.length) this.emit('idle', { dir });   // nothing left to do on this computer: safe to close
      this._next();
    }
  }

  // The 10-minute pieces become one "<recording> - full show.mp4" (no re-encoding). The pieces are removed only after
  // the joined file is checked (its length matches the pieces), and session.json maps the pieces into it, so clips can
  // still be made from the recording later. A file of that name already there (joined by hand) is adopted if it checks out.
  async processFullShow(dir) {
    const session = C.readSession(dir);
    if (!session.endedAt || session.joined) return { ok: true, skipped: true };
    const probes = {};
    for (const run of session.runs || []) {
      const first = (run.parts || [])[0];
      if (first && fs.existsSync(path.join(dir, first.file))) probes[first.file] = C.parseProbe(await this._probe(path.join(dir, first.file)));
    }
    const plan = C.fullShowPlan(session, probes, path.basename(dir));
    const missing = plan.flatMap((f) => f.parts).filter((p) => !fs.existsSync(path.join(dir, p.source)));
    if (!plan.length || missing.length) return { ok: false, reason: missing.length ? 'pieces_missing' : 'nothing_recorded' };
    const pieceBytes = plan.flatMap((f) => f.parts).reduce((n, p) => n + fs.statSync(path.join(dir, p.source)).size, 0);
    if (this.freeBytes(dir) < pieceBytes + 2 * 1024 ** 3) { this.log('warn', 'full show: not enough free space to join the pieces yet'); return { ok: false, reason: 'disk_space' }; }
    this.emit('progress', { dir, phase: 'fullshow' });
    let adopted = false;
    for (const f of plan) {
      const out = path.join(dir, f.file);
      const ok = file => {
        const p = C.parseProbe(String(file));
        if (this.reviewAllowed && (!p.codec || !p.width || !p.height || !f.duration ||
            f.parts.some(part => probes[part.source]?.hasAudio && !p.hasAudio))) return false;
        return p.duration && Math.abs(p.duration - f.duration) <= Math.max(3, f.duration * 0.002);
      };
      if (fs.existsSync(out)) {
        if (ok(await this._probe(out))) {
          adopted = true;
          this.log('info', `full show: using ${f.file} that is already there`);
          continue;
        }
        if (this.reviewAllowed) throw new Error('Existing full show could not be verified. Kept both it and the recording pieces.');
      }
      const list = path.join(dir, '.join.txt');
      fs.writeFileSync(list, 'ffconcat version 1.0\n' + f.parts.map((p) => `file '${p.source.replace(/'/g, "'\\''")}'\n`).join(''));
      try { await this._ff(C.joinArgs('.join.txt', `${f.file}.part.mp4`), dir); }
      finally { try { fs.unlinkSync(list); } catch {} }
      fs.renameSync(path.join(dir, `${f.file}.part.mp4`), out);
      if (!ok(await this._probe(out))) { try { fs.unlinkSync(out); } catch {} throw new Error(`${f.file} came out the wrong length; the pieces are kept`); }
    }
    // Map the pieces into the joined file(s), then remove them.
    const joined = { at: new Date(this.now()).toISOString(), files: plan.map((f) => ({ file: f.file, duration: f.duration, parts: f.parts.map(({ run, start, end, offset }) => ({ run, start, end, offset })) })) };
    if (this.reviewAllowed && session.show31Direct === true && !adopted) {
      joined.directSources = plan.map(({file}) => {
        const info = fs.statSync(path.join(dir,file));
        return {file,bytes:info.size,modified:info.mtimeMs};
      });
    }
    this._markSession(dir, { joined });
    let reclaim = true;
    if (this.reviewAllowed) {
      // Duration alone cannot establish the identity of an existing file.
      // Retain the originals when processing or clip receipts are uncertain.
      const saved = C.readSession(dir);
      const clips = Object.entries(saved.clips || {});
      reclaim = !adopted && this.reviewAllowed(dir) && !!saved.clipsDoneAt && !saved.clipsNotRecorded &&
        clips.length > 0 && clips.every(([id,c]) => deliveryState(id,c,true) === 'sent') &&
        JSON.stringify(joined) === JSON.stringify(saved.joined) &&
        plan.every(f => fs.statSync(path.join(dir,f.file)).size > 0);
    }
    if (reclaim) for (const p of plan.flatMap((f) => f.parts)) { try { fs.unlinkSync(path.join(dir, p.source)); } catch {} }
    this.log('info', `full show: ${plan.map((f) => f.file).join(', ')}`);
    this.emit('progress', { dir, phase: 'fullshow_done', ok: true, files: plan.map((f) => f.file) });
    return { ok: true, files: plan.map((f) => f.file) };
  }

  freeBytes(dir) { try { const s = fs.statfsSync(dir); return Number(s.bavail) * Number(s.bsize); } catch { return Infinity; } }

  // The back-up recording's file(s) (capture-<run>.webm|mp4, the stream window) -> the same part-<run>-NNN.mp4 pieces and
  // parts-<run>.csv the stream recorder writes (H.264 copied when the browser recorder gave H.264, else encoded; AAC
  // audio). The file goes once its pieces are there; a file that can't be cut is kept and said so. Runs again after a
  // crash (a run with `capture` and its file but no pieces), so nothing is lost.
  async processCaptures(dir) {
    const session = C.readSession(dir);
    let done = 0;
    for (const run of session.runs || []) {
      if (!run.capture || !run.file || (run.parts || []).length) continue;
      const file = path.join(dir, String(run.file));
      let size = 0;
      try { size = fs.statSync(file).size; } catch { continue; }
      if (!size) { this.log('warn', `capture: run ${run.index} (${run.source || 'window'}) wrote nothing`); continue; }
      this.emit('progress', { dir, phase: 'capture', index: run.index });
      try {
        await this._ff(finalizeArgs(String(run.file), run.index, run.mime), dir);
        const parts = C.readParts(dir, run.index, run);
        if (!parts.length) throw new Error('no pieces came out of it');
        try { fs.unlinkSync(file); } catch {}
        done++;
        this.log('info', `capture: run ${run.index} ("${run.source || 'window'}", ${(size / 1024 ** 2).toFixed(0)} MB) cut into ${parts.length} piece${parts.length === 1 ? '' : 's'}`);
      } catch (e) {
        this.log('error', `capture: run ${run.index} could not be cut into pieces (${e && e.message}); ${run.file} is kept`);
      }
    }
    if (done) this.emit('progress', { dir, phase: 'capture_done', done });
    return done;
  }

  // The host's "Clip that" marks become ~45 s phone clips in <recording>/moments/, kept on this computer for the host to
  // post. Status per moment lives in session.json under `momentClips[key]` = the file's name.
  async processMoments(dir) {
    const session = C.readSession(dir);
    const plan = C.planMoments(session.moments, { ...C.DEFAULTS, ...(this.getOptions() || {}) });
    if (!session.endedAt || !plan.length) return { made: 0, failed: 0, total: 0 };
    const done = { ...(session.momentClips || {}) };
    const tl = C.timeline(session, ({ ...C.DEFAULTS, ...(this.getOptions() || {}) }).delayMs);
    const outDir = path.join(dir, 'moments');
    fs.mkdirSync(outDir, { recursive: true });
    let made = 0, failed = 0;
    for (const m of plan) {
      if (done[m.key] && fs.existsSync(path.join(outDir, done[m.key]))) continue;
      this.emit('progress', { dir, phase: 'moment', index: m.index + 1, total: plan.length });
      try {
        const name = await this._oneMoment(dir, session, tl, m, outDir);
        if (!name) { this.log('info', `moments: #${m.index + 1} wasn't recorded (the stream dropped there)`); continue; }
        done[m.key] = name; made++;
        this._markSession(dir, { momentClips: done });
      } catch (e) { failed++; this.log('warn', `moments: #${m.index + 1} failed (${e && e.message})`); }
    }
    this.emit('progress', { dir, phase: 'moments_done', made, failed, total: plan.length, outDir });
    return { made, failed, total: plan.length };
  }

  async _oneMoment(dir, session, tl, m, outDir) {
    const cuts = C.cutsFor(tl, m.from, m.to);
    if (C.coveredMs(cuts) < (m.to - m.from) * 0.5) return null;
    const job = path.join(outDir, `.work-${m.index + 1}`);
    fs.mkdirSync(job, { recursive: true });
    const write = (name, text) => fs.writeFileSync(path.join(job, name), text);
    try {
      if (this.fontFile) fs.copyFileSync(this.fontFile, path.join(job, 'font.ttf'));
      write('src.txt', C.concatList(cuts.map((c) => ({ ...c, file: path.relative(job, path.join(dir, c.file)).replace(/\\/g, '/') }))));
      await this._ff(C.copyArgs('src.txt', 'src.mp4'), job);
      const sp = C.parseProbe(await this._probe(path.join(job, 'src.mp4')));
      const size = C.targetSize(sp.width, sp.height);
      size.topBar = C.topBarFrom(await this._probe(null, C.cropdetectArgs(path.join(job, 'src.mp4'))), sp, size);
      const texts = C.momentTexts(size, { handle: session.handle, at: m.at });
      for (const [name, text] of Object.entries(texts)) write(name, text);
      const dur = (await this._pieceLength(path.join(job, 'src.mp4'), sp)) || (m.to - m.from) / 1000;
      const out = size.portrait ? 'clip.mp4' : 'wide.mp4';
      await this._ff(C.highlightArgs({ hotFile: null, verdictFile: 'src.mp4', outFile: out, size, font: 'font.ttf', hotDur: 0, verdictDur: dur,
        hasAudio: [sp.hasAudio, sp.hasAudio], texts, introSec: 3, endSec: 1.8 }), job);
      if (!size.portrait) await this._ff(C.verticalArgs('wide.mp4', 'clip.mp4'), job);
      const name = `moment-${String(m.index + 1).padStart(2, '0')}-${clockStamp(m.at)}.mp4`;
      fs.renameSync(path.join(job, 'clip.mp4'), path.join(outDir, name));
      return name;
    } finally { try { fs.rmSync(job, { recursive: true, force: true }); } catch {} }
  }

  // Two passes so artists hear fast: pass 1 makes every review's files and sends the highlight + poster (the artist is
  // told as soon as the highlight lands); pass 2 sends the big full reviews. Status per review:
  //   highlight_sent -> pass 2 still owes the full review; sent = everything is up; failed (attempts counted).
  async processSession(dir, { force = false } = {}) {
    this._payReceipts(dir);
    const session = C.readSession(dir);
    if (!session.endedAt) throw new Error('the recording is still running');
    const until = session.endedAt + 60000, since = session.startedAt - 60000;
    this.emit('progress', { dir, phase: 'reviews' });
    const lookupAt = this.now();
    const firstCheckAt = this.firstReviewAt?.(session, lookupAt) ?? -Infinity;
    const res = await this._retry(() => {
      this._requireAccess(dir);
      return this.api.reviews(new Date(since).toISOString(), new Date(until).toISOString());
    }, 'reviews');
    this._requireAccess(dir);
    const strict = !!this.reviewAllowed;
    let reviews = res?.reviews;
    const ids = new Set();
    if (res?.error || res?.ok === false || !Array.isArray(reviews)) throw new Error('Review list not confirmed');
    for (const review of reviews) {
      const id = review?.play_id;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id) || id in Object.prototype || ids.has(id))
        throw new Error('Invalid or duplicate review identity');
      ids.add(id);
    }
    // The endpoint returns OVERLAPS, including open plays from a previous
    // show and new plays in the +60s lookahead. A device token identifies the
    // host, not this recording. Do not claim those plays for this show.
    if (strict) {
      reviews = reviews.filter(row => {
        const start = Date.parse(row.started_at);
        if (!Number.isFinite(start)) return true; // artistPlan rejects malformed cuts
        if (start >= session.startedAt && start < session.endedAt) return true;
        ids.delete(row.play_id);
        return false;
      });
    }
    // Retain the source contract across restarts, including a later downgrade.
    const requirePair = strict && (session.reviewIdentifiers === 'uuid-pair' ||
      session.show31Direct === true && this.api.reviewIdentifiers === 'uuid-pair');
    if (requirePair && session.reviewIdentifiers !== 'uuid-pair') this._markSession(dir, {reviewIdentifiers:'uuid-pair'});
    // Snapshot ALL confirmed play IDs before rendering the first artist. If the
    // app exits while processing, a shorter site reply must not erase the rest.
    if (this.reviewAllowed && ids.size) {
      const tracked = { ...session.clips };
      let added = false;
      for (const r of reviews) {
        const id = r.play_id, start = Date.parse(r.started_at), end = Date.parse(r.ended_at);
        const prior = tracked[id];
        if (!prior) { tracked[id] = { status: 'pending' }; added = true; }
        const old = tracked[id] = { ...tracked[id] };
        if (requirePair || r.submission_id != null || prior?.playSubmission != null ||
            prior?.fullWindow?.submission != null || prior?.submissionHold) {
          const { bound, mismatch, awaiting } = observeSubmission(r, prior, requirePair);
          if (!!old.awaitingSubmission !== !!awaiting) {
            if (awaiting) old.awaitingSubmission = true;
            else delete old.awaitingSubmission;
            added = true;
          }
          if (bound != null && old.playSubmission !== bound) { old.playSubmission = bound; added = true; }
          if (!!old.submissionHold !== mismatch) {
            if (mismatch) old.submissionHold = true;
            else delete old.submissionHold;
            added = true;
          }
          // Keep a confirmed highlight and its original timing intact.
          if (mismatch && old.status === 'highlight_sent' && !old.retryHold) {
            old.retryHold = 'identity'; added = true;
          }
        }
        // A later list is evidence about neighbours, not about how a file
        // already on disk was cut. Keep the original times next to the receipts.
        if (old.status === 'highlight_sent' || old.status === 'sent') {
          if (old.status === 'sent' && Number.isFinite(old.playStart) && Number.isFinite(start) && old.playStart !== start)
            throw new Error('Review start changed for an existing play');
          const earlier = old.minStart ?? old.playStart, later = old.maxEnd ?? old.playEnd;
          const open = !(end > start);
          if (start < earlier || (end > start && end > later) || !!old.endUncertain !== open) {
            tracked[id] = { ...old, endUncertain:open, ...(start < earlier ? { minStart:start } : {}),
              ...(end > start && end > later ? { maxEnd:end } : {}) };
            added = true;
          }
          continue;
        }
        if (!Number.isFinite(start)) continue;
        if (Number.isFinite(old.playStart) && old.playStart !== start)
          throw new Error('Review start changed for an existing play');
        // Preserve numeric boundaries when a later page omits this artist.
        // Never render a missing row from this cache.
        if (old.playStart !== start || (end > start && old.playEnd !== end)) {
          tracked[id] = { ...old, playStart:start, ...(end > start ? {playEnd:end} : {}) };
          added = true;
        }
      }
      if (added) this._markSession(dir, { clips: tracked, clipsDoneAt: null });
    }
    let taps = {};
    try { taps = JSON.parse(fs.readFileSync(path.join(dir, 'taps.json'), 'utf8')); } catch {}
    const opts = { ...C.DEFAULTS, ...(this.getOptions() || {}) };
    if (strict && reviews.length) {
      // Every artist in one recording shares the same delay, including a
      // review the website adds after restart. Older folders store it in recipes.
      let delayMs = session.artistDelayMs;
      if (!Number.isFinite(delayMs)) {
        const known = new Set(Object.values(session.clips || {})
          .filter(c => c?.status === 'sent' || c?.status === 'highlight_sent')
          .map(c => c.recipe?.delay_ms).filter(Number.isFinite));
        if (known.size > 1) throw new Error('Review timing conflict. Keep the recording and check the original delay.');
        delayMs = known.size ? [...known][0] : opts.delayMs;
        if (!Number.isFinite(delayMs)) throw new Error('Recording delay not confirmed');
        this._markSession(dir,{artistDelayMs:delayMs});
      }
      opts.delayMs = delayMs;
      if (session.show31Direct === true) {
        // The reviews endpoint returns overlapping plays, not a final playlist.
        // Silence between returned rows may actually be a missing artist. Never
        // give an artist footage outside their own review. Preserve inward trims.
        opts.padStartMs = Math.min(0,opts.padStartMs);
        opts.padEndMs = Math.min(0,opts.padEndMs);
      }
    }
    const tl = C.timeline(session, opts.delayMs);
    const clips = () => (C.readSession(dir).clips || {});
    let sent = 0, skipped = 0, failed = 0;
    // Nothing of the LIVE on disk (TikTok never sent the video): say so, instead of quietly marking every review
    // "not recorded" (2.0.6 did that and the host never knew why there were no clips).
    let notRecorded = !(session.runs || []).some((r) => (r.parts || []).length);
    if (notRecorded && reviews.length) {
      const f = (session.diag && session.diag.failure) || null;
      this.log('error', `clips: nothing of ${path.basename(dir)} was recorded${f ? ` (${f.reason}: ${f.detail || f.text || ''})` : ''}; its ${reviews.length} review${reviews.length === 1 ? '' : 's'} can't be clipped`);
    }
    // Use the most conservative observed boundaries even if a later response
    // is partial. Extra observations of the same play are ignored by artistPlan
    // when planning that play itself. Do not cut or upload rows from this cache.
    const boundaries = strict ? reviews.concat(Object.entries(clips())
      .filter(([id,c]) => Number.isFinite(c?.playStart) && (!ids.has(id) || c.status === 'sent' || c.status === 'highlight_sent'))
      .map(([play_id,c]) => ({ play_id, started_at:new Date(c.minStart ?? c.playStart).toISOString(),
        ended_at:!c.endUncertain && Number.isFinite(c.maxEnd ?? c.playEnd) ? new Date(c.maxEnd ?? c.playEnd).toISOString() : null }))) : reviews;
    // The end of each clip follows that song's own verdict cards, seen by this PC. Same answer on every later pass.
    const { verdictTail } = require('./artist-media');
    const optsFor = r => strict && session.show31Direct === true ? { ...opts, verdictTailMs: verdictTail(session, r, boundaries, session.endedAt) } : opts;
    let diskLow = false;
    // pass 1: files + highlight
    for (let i = 0; i < reviews.length; i++) {
      const r = reviews[i];
      const key = String(r.play_id);
      const prev = clips()[key];
      if (strict && prev?.submissionHold) continue;
      if (this.owedReceipts.has(dir + '|' + key)) continue;      // the artist has it: never send it again
      if (prev && (prev.status === 'sent' || prev.status === 'highlight_sent')) continue;
      if (prev && !force && (prev.status === 'not_recorded' || (prev.status === 'failed' && (prev.attempts || 0) >= MAX_ATTEMPTS))) { skipped++; continue; }
      // An open website review isn't a failed encoding or an invitation to
      // guess its end from the next track. ShowManager bounds follow-up reads.
      if (strict && Number.isFinite(Date.parse(r.started_at)) && r.ended_at == null) {
        if (prev?.status !== 'waiting_end') this._mark(dir, key, {status:'waiting_end'});
        continue;
      }
      // The website may mark the host's own song. Nothing of it is cut or sent.
      if (r.own_song === true) { this._mark(dir, key, { status: 'own_song' }); skipped++; continue; }
      if (strict && !prev?.ready && this.freeBytes(dir) < MIN_ROOM_BYTES) { diskLow = true; continue; }
      this.emit('progress', { dir, phase: 'clip', index: i + 1, total: reviews.length, title: r.title || '' });
      try {
        const out = await this._oneReview(dir, session, tl, taps, r, optsFor(r), boundaries);
        this._requireAccess(dir);
        if (out === 'not_recorded') { this._mark(dir, key, { status: 'not_recorded' }); skipped++; continue; }
        await this._receipt(dir, key, { status: 'highlight_sent', highlightReceipt: out.highlightReceipt, files: out.files, job: out.job, recipe: out.recipe,
          ...(strict ? { fullWindow:out.fullWindow, retryHold:null, clipAccess:false, ready:undefined } : {}) });
      } catch (e) {
        this._requireAccess(dir);
        // Made and kept on this PC (`ready`), but the website did not answer: it waits, and no try is used up.
        if (strict && e?.sending && outage(e)) {
          this.log('warn', `clips: review ${key} is saved on this PC and waits to be sent: ${e.message}`);
          this._mark(dir, key, { status: 'pending', waitingSend: true, clipAccess: false, retryHold: null });
          continue;
        }
        failed++;
        this.log('error', `clips: review ${key} failed: ${e && e.message}`);
        this._mark(dir, key, { status: 'failed', ...(strict ? {clipAccess:clipAccessDenied(e), retryHold:e?.code==='ARTIST_SOURCE'?'source':null} : {}),
          attempts: ((prev && prev.attempts) || 0) + 1, error: String((e && e.message) || e).slice(0, 300) });
      }
    }
    // pass 2: the full reviews
    const saved = clips();
    const owed = reviews.filter(r => !(strict && saved[r.play_id]?.submissionHold) &&
      deliveryState(r.play_id, saved[r.play_id], strict) === 'highlight_sent');
    for (let i = 0; i < owed.length; i++) {
      const r = owed[i], key = String(r.play_id), st = clips()[key];
      this.emit('progress', { dir, phase: 'full', index: i + 1, total: owed.length, title: r.title || '' });
      if (this.owedReceipts.has(dir + '|' + key)) continue;
      try {
        if (deliveryState(key, st, strict) !== 'highlight_sent') continue;
        if (st.job && st.job !== key) throw new Error('Saved clip belongs to a different review');
        let retryFolder = '';
        let verified = null;
        if (strict && session.clips?.[key]?.status === 'highlight_sent') {
          const { retryReview } = require('./artist-media');
          const check = retryReview(r, st, boundaries, session.endedAt, optsFor(r));
          if (!check.reason) {
            let valid = false;
            try {
              const file = path.join(dir,'clips',key,st.retryFolder||'','full.mp4');
              const size = fs.statSync(file);
              valid = size.isFile() && size.size > 0 && (st.fullWindow.bytes == null || st.fullWindow.bytes === size.size);
            } catch {}
            // Old direct jobs only saved the byte count. Verify streams again
            // before a retry. A newer job also pins the exact approved file.
            if (valid && session.show31Direct === true) {
              const file = path.join(dir,'clips',key,st.retryFolder||'','full.mp4');
              try {
                if (st.fullWindow.media != null) {
                  verified = st.fullWindow.media;
                  valid = await this._matchesApproved(dir, file, verified);
                } else {
                  const {from,to,delayMs} = st.fullWindow;
                  const timeline = C.timeline(session,delayMs);
                  const cuts = C.cutsFor(timeline,from,to);
                  if (!cuts.length || C.coveredMs(cuts) < (to-from)*MIN_COVERAGE) valid = false;
                  else {
                    verified = await this._verifyDirectFull(dir,file,null,cuts);
                    noteMissing(verified, timeline, st.fullWindow);
                    this._mark(dir,key,{fullWindow:{...st.fullWindow,media:verified}});
                  }
                }
              } catch (e) {
                this._requireAccess(dir);
                valid = false;
              }
            }
            if (!valid) check.reason = 'missing';
          }
          if (check.reason) {
            // Don't promise a rebuild on the next background check after
            // finding that the original recording itself is unavailable.
            if (st.retryHold === 'source' && check.rebuild && !force) continue;
            if (st.retryHold !== check.reason) {
              this._mark(dir, key, {retryHold:check.reason});
              this.log('warn', 'clips: retaining a full review until timing is verified (' + check.reason + ')');
            }
            // Only Make & send may rebuild a stale or legacy cut. A changed
            // play, different submission or missing evidence cannot be forced.
            if (!force || !check.rebuild) continue;
            retryFolder = await this._rebuildFull(dir, r, session, check.rebuild);
            if (session.show31Direct === true) verified = clips()[key]?.fullWindow?.media;
          } else {
            if (st.retryHold) this._mark(dir, key, { retryHold:null });
            retryFolder = st.retryFolder || '';
          }
        }
        const file = path.join(dir, 'clips', st.job || key.replace(/[^\w-]/g, ''), retryFolder, 'full.mp4');
        if (strict && session.show31Direct === true) {
          // Newly rendered or rebuilt full reviews must already carry approval.
          if (!verified) verified = st.fullWindow?.media;
          if (!verified) throw this._mediaChanged();
        }
        const f = await this._upload(dir, r, 'full', file, verified);
        const fullReceipt = await this._complete(dir, r.play_id, [f], st.recipe || {});
        this._requireAccess(dir);
        await this._receipt(dir, key, { status: 'sent', waitingSend: undefined, fullReceipt, ...(strict ? {clipAccess:false} : {}), files: [...(st.files || []), { kind: 'full', bytes: f.bytes }] });
        // Only a confirmed site receipt AND a successful local status write release the copy.
        if (!strict || deliveryState(key, clips()[key], true) === 'sent') {
          try { fs.unlinkSync(file); } catch {}
          sent++;
        }
      } catch (e) {
        this._requireAccess(dir);
        this.log('warn', `clips: full review ${key} not sent yet: ${e && e.message}`);
        this._mark(dir, key, { ...(strict ? {clipAccess:clipAccessDenied(e), waitingSend:outage(e) || undefined} : {}), ...(strict && e?.code==='ARTIST_SOURCE'?{retryHold:'source'}:{}), ...(strict && e?.code==='ARTIST_MEDIA'?{retryHold:'missing'}:{}), error: String((e && e.message) || e).slice(0, 300) });   // stays highlight_sent: retried next time
      }
    }
    const final = clips();
    // The website can omit an earlier review. Preserve outstanding work and
    // terminal failures across that omission. No retry of unverified receipts.
    const known = new Set([...ids, ...Object.keys(final)]);
    let unverified = 0, waitingEnd = 0, held = 0, sourceBlocked = 0, retryable = false;
    sent = failed = 0;
    let submissionHolds = 0;
    for (const key of known) {
      const clip = final[key], status = deliveryState(key, clip, strict);
      if (strict && clip?.submissionHold) {
        submissionHolds++;
        retryable = true;
        if (status === 'sent') sent++;  // existing receipts still belong to the original play
        else if (status === 'unverified') unverified++;
        else { held++; failed++; }
        continue;
      }
      if (strict && clip?.retryHold === 'source' && (status === 'failed' || status === 'highlight_sent')) sourceBlocked++;
      if (status === 'sent') sent++;
      else if (status === 'own_song') continue;
      else if (status === 'failed') {
        failed++;
        if ((clip.attempts || 0) < MAX_ATTEMPTS) retryable = true;
      } else if (status === 'not_recorded') notRecorded = true;
      else if (status === 'unverified') unverified++;
      else if (strict && status === 'highlight_sent' && clip.retryHold) {
        if (clip.retryHold === 'waiting') waitingEnd++;
        else { held++; failed++; }
        retryable = true;
      } else if (strict && status === 'waiting_end') { waitingEnd++; retryable = true; }
      else retryable = true;
    }
    // Direct LIVE: an empty first response can mean the site is still
    // finishing its review records. Never turn zero receipts into a success.
    // The manager bounds retries per launch and resumes only recent sessions.
    if (strict && !ids.size && (!notRecorded || sent > 0)) retryable = true;
    // live-link-reviews returns a time window, not a final playlist token.
    // One additional fetch catches the last grade arriving after a nonempty
    // response. Compare REQUEST time, not render completion, to the deadline.
    // Persist only when otherwise settled. Existing failures keep their own retries.
    // An older early manual pass may already have saved a premature deadline.
    // Keep later deadlines intact. No closed recording is reopened here.
    const savedDue = Number(session.clipRecheckAt) || 0;
    const previousDue = savedDue && Math.max(savedDue, firstCheckAt + 60000);
    const recheckAt = strict && sent > 0 && !retryable && !unverified && !session.clipReconciledAt &&
      (!previousDue || lookupAt < previousDue) ? (previousDue || Math.max(lookupAt, firstCheckAt) + 60000) : 0;
    const pending = retryable || unverified > 0 || !!recheckAt;
    const stamp = new Date(this.now()).toISOString();
    const check = strict ? { ...(session.clipCheckIssue ? {clipCheckIssue:null} : {}), clipRecheckAt: recheckAt || (!ids.size && previousDue) || null, clipReconciledAt:
      session.clipReconciledAt || (ids.size && previousDue && lookupAt >= previousDue ? stamp : null) } : {};
    this._markSession(dir, { clipsCheckedAt: stamp, clipsDoneAt: pending ? null : stamp, clipsNotRecorded: notRecorded, ...check });
    const result = { sent, skipped, failed, total: known.size, pending, notRecorded, retryable, unverified };
    if (strict && Object.values(final).some(c => c?.clipAccess && ['failed','highlight_sent'].includes(c.status))) result.clipAccess = true;
    const withGaps = strict && session.show31Direct === true && countSentWithGaps(final);
    if (withGaps) result.withGaps = withGaps;
    if (submissionHolds) result.submissionHolds = submissionHolds;
    if (waitingEnd) result.waitingEnd = waitingEnd;
    const waitingSend = strict ? Object.entries(final).filter(([id, c]) => c?.waitingSend === true && !c.submissionHold && !c.retryHold &&
      ['pending', 'highlight_sent'].includes(deliveryState(id, c, true))).length : 0;
    if (waitingSend) result.waitingSend = waitingSend;
    if (diskLow) result.diskLow = true;
    if (held) result.held = held;
    if (sourceBlocked) result.sourceBlocked = sourceBlocked;
    if (recheckAt) result.recheckAt = recheckAt;
    if (strict) result.newSent = Object.entries(final).filter(([id,c]) =>
      deliveryState(id,c,true) === 'sent' && deliveryState(id,session.clips?.[id],true) !== 'sent').length;
    this.emit('progress', { dir, phase: 'done', ...result });
    return result;
  }

  // A site call or an upload that hits a network blip or a server error gets two more tries (5 s, then 20 s).
  async _retry(fn, what) {
    let last;
    for (let i = 0; i < 3; i++) {
      try { return await fn(); }
      catch (e) {
        last = e;
        const s = Number(e && e.status);
        if (s >= 400 && s < 500 && s !== 408 && s !== 429) break;     // refused for a reason: retrying won't help
        if (i < 2) { this.log('info', `clips: ${what} failed (${e && e.message}), trying again`); await new Promise((r) => setTimeout(r, [5000, 20000][i])); }
      }
    }
    throw last;
  }

  checkTransfers() {
    if (!this.reviewAllowed) return;
    for (const [control, dir] of this.transfers) {
      if (!this.reviewAllowed(dir)) control.abort();
    }
  }

  _requireAccess(dir) {
    if (this.reviewAllowed && !this.reviewAllowed(dir))
      throw Object.assign(new Error('Clip permission or host changed'), { status: 403 });
  }

  async _complete(dir, play_id, files, recipe) {
    const receipt = await this._retry(() => {
      this._requireAccess(dir);
      return this.api.clipComplete({ play_id, files, recipe });
    }, 'complete');
    this._requireAccess(dir);
    const expected = 'https://reactivvibeai.com/review/' + play_id;
    if (receipt?.ok !== true || receipt.error || ((this.reviewAllowed || receipt.url != null) && receipt.url !== expected))
      throw new Error('Clip receipt missing or for another review');
    return { ok: true, url: receipt.url || null, at: new Date(this.now()).toISOString() };
  }

  async _upload(dir, r, kind, file, verified = null) {
    const bytes = fs.statSync(file).size;
    const probe = kind === 'poster' ? {} : C.parseProbe(await this._probe(file));
    const meta = { play_id: r.play_id, kind, bytes, content_type: CONTENT_TYPE[kind], duration_ms: probe.duration ? Math.round(probe.duration * 1000) : null, width: probe.width || null, height: probe.height || null };
    return this._retry(async () => {
      this._requireAccess(dir);
      const stamp = verified ? fs.lstatSync(file) : null;
      if (verified && (stamp.size !== bytes || !(await this._matchesApproved(dir, file, verified)))) throw this._mediaChanged();
      const up = await this.api.clipUpload(meta);
      this._requireAccess(dir);
      if (!up?.upload_url || !up.path || up.error || up.ok === false) throw new Error('Upload link not confirmed');
      if (this.reviewAllowed) {
        const name = kind + (kind === 'poster' ? '.jpg' : '.mp4');
        const [host, play, leaf, ...extra] = String(up.path).split('/');
        // Site clipPath(host_id, play_id, kind) and its private review-clips object
        // must both identify the same target. Never log the signed URL.
        let target;
        try { target = new URL(up.upload_url); } catch {}
        if (!host || host !== this.reviewHost?.() || play !== r.play_id || leaf !== name || extra.length ||
            target?.protocol !== 'https:' || !target.pathname.endsWith('/review-clips/' + up.path))
          throw Object.assign(new Error('Upload destination does not match this review'), { status: 409 });
      }
      if (stamp) this._unchanged(file, stamp);
      const control = new AbortController();
      this.transfers.set(control, dir);
      try {
        await this._put(up.upload_url, file, CONTENT_TYPE[kind], bytes, control.signal);
        if (control.signal.aborted) throw new Error('Clip transfer canceled');
        if (stamp) this._unchanged(file, stamp);
        this._requireAccess(dir);
      } catch (e) {
        if (control.signal.aborted) throw Object.assign(new Error('Clip transfer canceled'), { status: 403 });
        throw e;
      } finally { this.transfers.delete(control); }
      return { ...meta, path: up.path };
    }, `${kind} upload`);
  }

  _markSession(dir, patch) {
    const file = path.join(dir, 'session.json');
    try {
      const s = JSON.parse(fs.readFileSync(file, 'utf8'));
      Object.assign(s, patch);
      fs.writeFileSync(file + '.tmp', JSON.stringify(s, null, 1));
      fs.renameSync(file + '.tmp', file);
    } catch (e) { this.log('warn', `clips: can't save status (${e.message})`); throw e; }
  }

  // A successful encode and container duration can hide a missing stream
  // or an early audio/video end. Never notify an artist on that evidence.
  _mediaChanged() {
    return Object.assign(new Error('The approved review changed. Check Recordings before rebuilding it.'), {code:'ARTIST_MEDIA',status:409});
  }

  _unchanged(file, before) {
    const after = fs.lstatSync(file);
    if (!after.isFile() || ['size','dev','ino','mtimeMs','ctimeMs'].some(k => after[k] !== before[k]))
      throw this._mediaChanged();
  }

  // Local approval only. No file fingerprints go to the site or into the recipe.
  async _fileIdentity(dir, file) {
    this._requireAccess(dir);
    const before = fs.lstatSync(file);
    if (!before.isFile() || !before.size) throw this._mediaChanged();
    const hash = require('node:crypto').createHash('sha256');
    // _requireAccess reads the recording index from disk. Bound that work
    // while scanning, with unconditional checks before and after every file.
    let nextCheck = Date.now() + 1000;
    for await (const block of fs.createReadStream(file, {highWaterMark:512*1024})) {
      if (Date.now() >= nextCheck) {
        this._requireAccess(dir);
        nextCheck = Date.now() + 1000;
      }
      hash.update(block);
    }
    this._requireAccess(dir);
    this._unchanged(file, before);
    return hash.digest('hex');
  }

  async _matchesApproved(dir, file, media) {
    return Number.isFinite(media?.ms) && media.ms > 0 && typeof media.sha256 === 'string' &&
      media.sha256 === await this._fileIdentity(dir,file);
  }

  async _verifyDirectFull(dir, file, src, cuts) {
    this._requireAccess(dir);
    const expected = C.coveredMs(cuts);
    const matches = s => Number.isFinite(s) && s > 0 && Math.abs(s * 1000 - expected) <= 350;
    if (src !== null && (!src.codec || !src.width || !src.height || !src.hasAudio))
      throw new Error('Recording needs both picture and audio. Check the source in Recordings.');
    const stamp = fs.lstatSync(file);
    if (!stamp.isFile() || !stamp.size) throw this._mediaChanged();
    const out = C.parseProbe(await this._probe(file));
    if (!out.codec || !out.width || !out.height || !out.hasAudio || !matches(out.duration))
      throw new Error('Incomplete review. Check picture and sound in Recordings before retrying.');
    for (const kind of ['v', 'a']) {
      this._requireAccess(dir);
      const end = C.parseStreamEnd(await this._probe(null, C.streamEndArgs(file, kind)));
      if (!matches(end))
        throw new Error('Review ' + (kind === 'v' ? 'picture' : 'audio') + ' length could not be confirmed. Check Recordings.');
    }
    this._requireAccess(dir);
    const sha256 = await this._fileIdentity(dir,file);
    this._unchanged(file,stamp);
    return {ms:expected,sha256};
  }

  async _directCanvas(dir, cuts, firstProbe) {
    // A restart can bring back sound alone or picture alone. Diagnose the
    // affected input before asking FFmpeg to concatenate several streams.
    const names = new Set(cuts.map(c => c.file));
    for (const file of names) {
      this._requireAccess(dir);
      const probe = file === cuts[0].file ? firstProbe : await this._probe(path.join(dir,file));
      const src = C.parseProbe(probe);
      if (!src.codec || !src.width || !src.height || !src.hasAudio)
        throw new Error('Recording needs both picture and audio. Check the source in Recordings.');
    }
    return artistCanvas(firstProbe);
  }

  async _rebuildFull(dir, r, session, window) {
    // Never reuse or overwrite an uncertified file. Rebuild only the full
    // review, using this play's saved delay and the latest safe boundaries.
    this._requireAccess(dir);
    const { artistArgs } = require('./artist-media');
    const tl = artistTimeline(dir, session, window.delayMs, window);
    const cuts = C.cutsFor(tl, window.from, window.to);
    const duration = window.to - window.from;
    if (!cuts.length || C.coveredMs(cuts) < duration * MIN_COVERAGE ||
        (session.show31Direct === true && duration - gapMs(tl, window) < duration * MIN_COVERAGE))
      throw new Error('Not enough recording for a new full review');
    const parent = path.join(dir,'clips',r.play_id);
    fs.mkdirSync(parent,{recursive:true});
    const folder = fs.mkdtempSync(path.join(parent,'retry-'));
    const sourceInfo = await this._probe(path.join(dir,cuts[0].file));
    const src = C.parseProbe(sourceInfo);
    const canvas = this.reviewAllowed && session.show31Direct === true ? await this._directCanvas(dir,cuts,sourceInfo) : null;
    if (!src.codec || !src.width || !src.height) throw new Error('Could not verify source footage');
    this._requireAccess(dir);
    await this._ff(artistArgs(cuts.map(c=>({...c,file:path.relative(folder,path.join(dir,c.file))})), 'full.mp4', src.hasAudio, canvas),folder);
    this._requireAccess(dir);
    let media;
    if (this.reviewAllowed && session.show31Direct === true) {
      media = await this._verifyDirectFull(dir, path.join(folder,'full.mp4'), src, cuts);
      noteMissing(media, tl, window);
    } else {
      const probe = C.parseProbe(await this._probe(path.join(folder,'full.mp4')));
      if (!probe.codec || !probe.width || !probe.height || !probe.duration ||
          (src.hasAudio && !probe.hasAudio) || Math.abs(probe.duration * 1000 - C.coveredMs(cuts)) > 350)
        throw new Error('New full review did not pass media checks');
    }
    this._requireAccess(dir);
    const retryFolder = path.basename(folder);
    const bytes = fs.statSync(path.join(folder,'full.mp4')).size;
    if (!bytes) throw new Error('Empty full review');
    this._mark(dir,r.play_id,{retryFolder,fullWindow:{...window,bytes,...(media ? {media} : {})},retryHold:null});
    return retryFolder;
  }

  async _oneReview(dir, session, tl, taps, r, opts, reviews = [r]) {
    const { artistPlan, artistArgs } = require('./artist-media');

    let plan = artistPlan(r, reviews, taps, session.endedAt, opts, !!this.reviewAllowed);
    if (!plan) return 'not_recorded';
    const planned = plan;
    if (this.reviewAllowed && session.joined) tl = artistTimeline(dir, session, opts.delayMs, plan.full);
    // Made on an earlier pass and only waiting for the website: send exactly those files.
    const kept = this.reviewAllowed && session.show31Direct === true && await this._readyFiles(dir, r, plan, opts);
    if (kept) return this._sendReview(dir, r, kept);
    const fullCuts = C.cutsFor(tl, plan.full.from, plan.full.to);
    if (C.coveredMs(fullCuts) < (plan.full.to - plan.full.from) * MIN_COVERAGE) return 'not_recorded';
    const direct = !!this.reviewAllowed && session.show31Direct === true;
    const separateEnding = !!plan.hot;
    if (direct) {
      const duration = plan.full.to - plan.full.from;
      if (duration - gapMs(tl, plan.full) < duration * MIN_COVERAGE) return 'not_recorded';
      plan = recordedHighlight(plan, tl, taps, opts);
    }
    const job = path.join(dir, 'clips', String(r.play_id).replace(/[^\w-]/g, ''));
    fs.mkdirSync(job, { recursive: true });
    const write = (name, text) => fs.writeFileSync(path.join(job, name), text);
    if (this.fontFile) fs.copyFileSync(this.fontFile, path.join(job, 'font.ttf'));

    // 1) accurate artist boundaries, even between keyframes in fragmented recordings.
    const firstPart = path.join(dir, fullCuts[0].file);
    const sourceInfo = await this._probe(firstPart);
    const src = C.parseProbe(sourceInfo);
    const canvas = direct ? await this._directCanvas(dir,fullCuts,sourceInfo) : null;
    await this._ff(artistArgs(fullCuts.map(c=>({...c, file:path.relative(job,path.join(dir,c.file))})), 'full.mp4', src.hasAudio, canvas), job);

    let media;
    if (direct) {
      media = await this._verifyDirectFull(dir, path.join(job,'full.mp4'), src, fullCuts);
      noteMissing(media, tl, plan.full);
    }

    // 2) the highlight: hottest moment + verdict
    const size = C.targetSize(src.width, src.height);
    if (direct && (fullCuts.length > 1 || canvas.n !== canvas.d)) size.fitDisplay = true;
    let hotDur = 0, hasAudio = [src.hasAudio, src.hasAudio];
    if (plan.hot) {
      const hotCuts = C.cutsFor(tl, plan.hot.from, plan.hot.to);
      await this._ff(artistArgs(hotCuts.map(c=>({...c, file:path.relative(job,path.join(dir,c.file))})), 'hot.mp4', src.hasAudio, canvas), job);
      const hp = C.parseProbe(await this._probe(path.join(job, 'hot.mp4')));
      hotDur = (await this._pieceLength(path.join(job, 'hot.mp4'), hp)) || (plan.hot.to - plan.hot.from) / 1000;
      hasAudio[0] = hp.hasAudio;
    }
    const verdictCuts = C.cutsFor(tl, plan.verdict.from, plan.verdict.to);
    if (separateEnding) await this._ff(artistArgs(verdictCuts.map(c=>({...c, file:path.relative(job,path.join(dir,c.file))})), 'verdict.mp4', src.hasAudio, canvas), job);
    const artistVerdict = separateEnding ? 'verdict.mp4' : 'full.mp4';
    const vp = C.parseProbe(await this._probe(path.join(job, artistVerdict)));
    hasAudio[1] = vp.hasAudio;
    const verdictDur = (await this._pieceLength(path.join(job, artistVerdict), vp)) || (plan.verdict.to - plan.verdict.from) / 1000;
    // A black bar the stream already has at the top (TikTok's multi-guest layout) takes the title band.
    size.topBar = C.topBarFrom(await this._probe(null, C.cropdetectArgs(path.join(job, artistVerdict))), src, size);
    // Words for the title band and end card, fitted to the frame (files, so quotes/colons/emoji need no escaping).
    const host = String(r.host_name || session.handle || '').slice(0, 60);
    // r.artist can be an account name, which can be a real full name, and anyone can watch a clip. Only the artist name
    // from the safe lookup (core/show-names.js) goes on it. Nothing found or no answer: the show brand stands there.
    let artist = r.artist;
    if (direct) { try { artist = (await this.artistName?.(r.submission_id)) || null; } catch { artist = null; } }
    const texts = C.brandTexts(size, { artist, title: r.title, host });
    for (const [name, text] of Object.entries(texts)) write(name, text);
    await this._ff(C.highlightArgs({ hotFile: plan.hot ? 'hot.mp4' : null, verdictFile: artistVerdict, outFile: 'highlight.mp4', size, font: 'font.ttf', hotDur, verdictDur, hasAudio, texts }), job);

    // 3) the short phone cut for TikTok / Reels / Shorts (~25 s); landscape streams get it centred on a blurred copy
    const sp = C.socialPlan({ hotDur, verdictDur, hasHot: !!plan.hot }, opts);
    const socialOut = size.portrait ? 'vertical.mp4' : 'social.mp4';
    await this._ff(C.highlightArgs({ hotFile: plan.hot ? 'hot.mp4' : null, verdictFile: artistVerdict, outFile: socialOut, size, font: 'font.ttf',
      hotDur: sp.hotLen, verdictDur: sp.verdictLen, hotSeek: sp.hotSeek, verdictSeek: sp.verdictSeek, hasAudio, texts, introSec: 3.5, endSec: 1.8 }), job);
    if (!size.portrait) await this._ff(C.verticalArgs('social.mp4', 'vertical.mp4'), job);
    // 4) the poster, from the hottest moment
    await this._ff(C.posterArgs(plan.hot ? 'hot.mp4' : artistVerdict, plan.hot ? hotDur / 2 : Math.min(3, verdictDur / 2), 'poster.jpg'), job);
    for (const f of ['hot.mp4', 'verdict.mp4', 'social.mp4', 'full.txt', 'hot.txt', 'verdict.txt', 'font.ttf', ...Object.keys(texts)]) { try { fs.unlinkSync(path.join(job, f)); } catch {} }

    // Save the cut identity before the first upload. A file disappearing
    // after acceptance must not erase a successful highlight receipt.
    const fullWindow = this.reviewAllowed
      ? { ...plan.full, delayMs:opts.delayMs, submission:r.submission_id ?? null, ...(media ? {media} : {}), bytes:fs.statSync(path.join(job,'full.mp4')).size }
      : undefined;
    if (fullWindow && !fullWindow.bytes) throw new Error('Empty full review');
    // 5) send the highlight first (the artist is told when it lands); the full review goes in pass 2
    const recipe = buildRecipe(plan, opts, this.appVersion);
    const made = { job: path.basename(job), recipe, fullWindow };
    if (direct) {
      // Saved on this PC. A later pass or a restart sends these files instead of making them again.
      const files = {};
      for (const kind of KINDS) files[kind] = await this._fileIdentity(dir, clipFile(job, kind));
      this._mark(dir, String(r.play_id), { status: 'pending', ready: { ...made, play: { start: r.started_at, end: r.ended_at }, window: fullWindowOf(planned), files } });
    }
    return this._sendReview(dir, r, made);
  }

  async _sendReview(dir, r, { job, recipe, fullWindow }) {
    this.emit('progress', { dir, phase: 'send', title: r.title || '' });
    try {
      const files = [];
      for (const kind of KINDS) files.push(await this._upload(dir, r, kind, clipFile(path.join(dir, 'clips', job), kind)));
      const highlightReceipt = await this._complete(dir, r.play_id, files, recipe);
      return { fullWindow, highlightReceipt, files: files.map((f) => ({ kind: f.kind, bytes: f.bytes })), job, recipe };
    } catch (e) { if (e && typeof e === 'object') e.sending = true; throw e; }
  }

  // The kept files of this review, or null. Same play, submission, times, delay and cut, and the very same bytes.
  async _readyFiles(dir, r, plan, opts) {
    let saved;
    try { saved = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')).clips?.[String(r.play_id)]?.ready; } catch { return null; }
    const w = saved?.fullWindow, folder = String(r.play_id).replace(/[^\w-]/g, '');
    if (!w || saved.job !== folder || saved.play?.start !== r.started_at || saved.play?.end !== r.ended_at ||
        w.submission !== (r.submission_id ?? null) || w.delayMs !== opts.delayMs ||
        saved.window?.from !== plan.full.from || saved.window?.to !== plan.full.to) return null;
    const job = path.join(dir, 'clips', folder);
    try {
      for (const kind of KINDS) if (!saved.files?.[kind] || saved.files[kind] !== await this._fileIdentity(dir, clipFile(job, kind))) return null;
      if (!(await this._matchesApproved(dir, path.join(job, 'full.mp4'), w.media))) return null;
    } catch { this._requireAccess(dir); return null; }
    return saved;
  }

  // The website confirmed a clip. A session.json that is locked for a moment (virus scan, backup) must not turn that
  // into a failed clip: it would go to the artist a second time. Try again, then keep it for the next pass.
  async _receipt(dir, key, patch) {
    for (const wait of [...this.receiptWaitMs, null]) {
      try { this._mark(dir, key, patch); return; }
      catch { if (wait != null) await new Promise((r) => setTimeout(r, wait)); }
    }
    this.owedReceipts.set(dir + '|' + key, { dir, key, patch });
    this.log('error', `clips: review ${key} was delivered, but its receipt can't be saved yet; it will not be sent again`);
  }

  _payReceipts(dir) {
    for (const [id, o] of this.owedReceipts) {
      if (o.dir !== dir) continue;
      try { this._mark(dir, o.key, o.patch); this.owedReceipts.delete(id); } catch { /* still locked: the next pass */ }
    }
  }

  _mark(dir, key, patch) {
    const file = path.join(dir, 'session.json');
    try {
      const s = JSON.parse(fs.readFileSync(file, 'utf8'));
      s.clips = s.clips || {};
      s.clips[key] = { ...(s.clips[key] || {}), ...patch, at: new Date(this.now()).toISOString() };
      if (patch.status && patch.status !== 'failed' && !('error' in patch)) delete s.clips[key].error;
      fs.writeFileSync(file + '.tmp', JSON.stringify(s, null, 1));
      fs.renameSync(file + '.tmp', file);
    } catch (e) { this.log('warn', `clips: can't save status (${e.message})`); throw e; }
  }

  // A request that got no answer at all is the line, not the clip.
  async _line(fn) {
    try { return await fn(); }
    catch (e) { throw Object.assign(new Error('The upload lost its connection (' + ((e && e.message) || e) + ')'), { network: true, name: (e && e.name) || 'Error' }); }
  }

  async _put(url, file, contentType, bytes, signal) {
    if (!/^https:\/\/(bxiejoktoknybpraxebm\.supabase\.co|(?:[a-z0-9-]+\.)*reactivvibeai\.com)\//.test(String(url || '')) && !/^http:\/\/127\.0\.0\.1:\d+\//.test(String(url || ''))) {
      throw new Error('the site sent an upload link for an unexpected address');
    }
    const res = await this._line(() => this.fetch(url, { method: 'PUT', signal, redirect: 'error', headers: { 'content-type': contentType, 'content-length': String(bytes), 'x-upsert': 'true' }, body: Readable.toWeb(fs.createReadStream(file)), duplex: 'half' }));
    if (!res.ok) throw Object.assign(new Error(`upload refused (${res.status})`), { httpStatus: res.status });
  }

  // ffmpeg prints a file's details on stderr when given only an input.
  // One length for a copied piece: where its picture or its sound ends, whichever comes first (see clipper.brandFilter).
  async _pieceLength(file, probe) {
    const videoEnd = C.parseStreamEnd(await this._probe(null, C.streamEndArgs(file, 'v')));
    const audioEnd = probe && probe.hasAudio ? C.parseStreamEnd(await this._probe(null, C.streamEndArgs(file, 'a'))) : null;
    return C.pieceLength(probe && probe.duration, videoEnd, audioEnd);
  }

  // Ends an ffmpeg whose output has not changed for hangMs. Counted in checks, not in clock time: a computer that slept
  // is not a hang. Returns what stops the watch.
  _watch(p, args, cwd, ended) {
    const out = args[args.length - 1];
    const sign = () => {
      try {
        if (out === '-') return '';
        if (out.includes('%')) return fs.readdirSync(cwd || '.').reduce((n, f) => { try { return n + fs.statSync(path.join(cwd || '.', f)).size; } catch { return n; } }, 0);
        const s = fs.statSync(path.resolve(cwd || '.', out)); return s.size + '|' + s.mtimeMs;
      } catch { return ''; }
    };
    let last = sign(), quiet = 0;
    const timer = setInterval(() => {
      const now = sign();
      if (now !== last) { last = now; quiet = 0; return; }
      if (++quiet < 10) return;
      clearInterval(timer);
      this.log('error', 'clips: ffmpeg made no progress and was stopped');
      try { p.kill('SIGKILL'); } catch {}
      ended();
    }, Math.max(1, this.hangMs / 10));
    return () => clearInterval(timer);
  }

  _probe(file, args = ['-hide_banner', '-i', file]) {
    return new Promise((resolve) => {
      let text = '';
      const p = this.spawn(this.ffmpegPath, args, { windowsHide: true });
      const calm = this._watch(p, ['-'], null, () => resolve(text));
      p.stderr.on('data', (d) => { text = (text + d).slice(-8000); });
      p.on('error', () => { calm(); resolve(text); });
      p.on('close', () => { calm(); resolve(text); });
    });
  }

  _ff(args, cwd) {
    return new Promise((resolve, reject) => {
      let err = '';
      const p = this.spawn(this.ffmpegPath, args, { cwd, windowsHide: true });
      try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}   // the host may still be using the PC
      p.stderr.on('data', (d) => { err = (err + d).slice(-800); });
      const calm = this._watch(p, args, cwd, () => reject(new Error('ffmpeg made no progress and was stopped')));
      p.on('error', (e) => { calm(); reject(e); });
      p.on('close', (code) => { calm(); return code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}: ${err.trim().split('\n').slice(-2).join(' | ')}`)); });
    });
  }
}

module.exports = { outage, buildRecipe, ClipJobs, deliveryState, countSentWithGaps };
