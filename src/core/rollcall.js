'use strict';
// V9 ROLL CALL (the VTuber repo's review/V9-ROLLCALL-NOTES.md; the site's contract: the Lovable repo's
// docs/ROLL_CALL_V1_CONTRACT.md). The host presses "Roll call" in the VTuber window; the VTuber's process asks LIVE Link
// ({ t: 'request', req: 'rollcall-start' }, core/vtuber-host.js) and this file runs it with the site:
//   start   POST live-link-rollcall-start   {}                                  -> { rollcall_id, ends_at, server_time }
//   every 2 s, with what chat said since:
//           POST live-link-rollcall-checkin { rollcall_id, comments: [{ tiktok_user_id, tiktok_handle, text }] }
//                                                                                -> { present: [{ username, tiktok_handle, checked_in_at }], present_count }
//   at zero POST live-link-rollcall-end     { rollcall_id }                     -> { present_count, moved }
// and, at any time during a LIVE, a link code in chat ("RV-7K2Q9M", from reactivvibeai.com/link-tiktok):
//           POST live-link-viewer-link      { code, tiktok_user_id, tiktok_handle } -> { linked: true, username }
// What the VTuber draws is sent with send(kind, fields) (core/vtuber-link.js sendRoll):
//   send('rollcall', { phase: 'start' | 'update' | 'end' | 'error', endsAt, present: [{ username, handle }], count, moved, status })
//   send('linked',   { name: <the @handle>, text: <the site username> })
// Rules:
//  * The board goes up the moment he presses (90 s on this PC's clock); the site's own end replaces it when it answers
//    (only the DIFFERENCE ends_at - server_time is used: the site's clock may be off ours).
//  * One roll call at a time: a second press while one runs (or its start is on the way) does nothing.
//  * At most 200 comments a batch (a flood keeps the newest), each cut to 500. A link code never goes to the check-in.
//  * Only what the contract takes is sent: a TikTok user id of 1-32 digits (anything else: the comment is not sent at
//    all), the handle lower-case without its @ and only when it is a real TikTok @id (else the row goes without it).
//  * 429: wait (retry_after_ms) and send the same comments later; nothing on stream. Offline / 5xx: one plain line on
//    the board ("not answering"), the comments are kept, the line goes when the site answers. The end gets ONE retry.
//    A 400 on a check-in: the batch goes ONCE more, then it is dropped and logged (with the field the site named).
//  * Zero + 2 s (END_LAG_MS): check-in CLOSES (nothing more is kept), ONE last batch goes, then the end. From zero
//    until the end is in, the board hears from LIVE Link every 5 s (a bare update), so it waits for the site's end.
//  * Refused (401 / 403 / 404 / 503): one plain line for ~6 s, no more calls, then the board is told it is over (an
//    error whose endsAt is now: the board ends there). The same when not live on TikTok (no call of any kind).
//  * Link codes: once a minute per viewer and code, 30 a minute in all (the site's own limit); a refusal shows nothing.
//  * comment() never throws (it runs inside the TikTok feed's listener). Names and comments are never logged or kept.
const DURATION_MS = 90000;          // the plain request (an older VTuber window): 90 s, as before
// DEC 9 (the owner: "roll call is too short"): the VTuber window asks for a length ('rollcall-start-<seconds>': 5 minutes as
// standard, his own 30 s .. 15 min). The site is asked for it (`duration_seconds` in the start's body) and ITS answer is the
// length (never longer than asked). A site that refuses the field (400 / 422) gets the plain start once more.
const MIN_MS = 30000, MAX_MS = 900000;
const LEN_RE = /^rollcall-start-([1-9][0-9]{1,2})$/;
/** the length in a request's name, in seconds (30 .. 900), or null (the plain request, or not a request) */
function lengthOf(req) { const m = typeof req === 'string' ? LEN_RE.exec(req) : null, s = m ? Number(m[1]) : 0; return s >= MIN_MS / 1000 && s <= MAX_MS / 1000 ? s : null; }
const clockOf = (ms) => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const TICK_MS = 2000;
const END_LAG_MS = 2000;            // TikTok's chat runs a little late: comments made right at zero still count; then check-in closes
const SITE_GRACE_MS = 5000;         // the site takes check-ins up to 5 s after its zero (never worth waiting past that for a last batch)
const REFUSED_MS = 6000;            // a refusal's plain line is on stream this long, then the board ends (never 90 s of a host-facing line)
const ALIVE_MS = 5000;              // from zero until the end is in: a word to the board this often (a bare update)
const MAX_BATCH = 200;
const MAX_TEXT = 500;
const MAX_PRESENT = 300;            // what the VTuber keeps (js/mask-wire.js cleanRollcall)
const LINK_PER_MIN = 30;
const LINK_REPEAT_MS = 60000;
const BACKOFF_MS = [1000, 30000];   // a 429's wait, kept in these bounds
const CODE_RE = /(?:^|[^A-Za-z0-9-])(RV-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6})(?![A-Za-z0-9])/i;
const UID_RE = /^[0-9]{1,32}$/;            // the contract's tiktok_user_id (the site refuses a whole call for one other)
const HANDLE_RE = /^[a-z0-9._]{1,24}$/;    // the contract's tiktok_handle, as the site keeps it (lower-case, no @)

const LINES = {
  // SHOW FIX 6 (Dec 4): "cause: what to do" (the VTuber board makes the two halves its end plate; it used to end on "could not finish")
  notLive: 'Roll call works when your TikTok LIVE is on: go LIVE first.',
  notAnswering: 'ReactivVibe is not answering. Check-ins will catch up.',
  noStart: 'ReactivVibe did not answer: no roll call this time.',
  endFailed: 'ReactivVibe did not finish the roll call. Songs may move up a little later.',
  refused: 'ReactivVibe could not run the roll call.',
  // the site's refusals, in plain words (never its codes)
  device_revoked: 'Reconnect LIVE Link',
  pending_approval: 'LIVE Link is waiting for approval on ReactivVibe.',
  host_suspended: 'This host account is paused on ReactivVibe.',
  live_link_disabled: 'LIVE Link is switched off for this host on ReactivVibe.',
  tiktok_unverified: 'Verify your TikTok on ReactivVibe to run a roll call.',
  not_configured: "Roll call isn't switched on for your account. Message ReactivVibe.",
  rollcall_not_found: 'ReactivVibe lost this roll call. Press Roll call again.',
};

/** the link code in a comment ("RV-" and six of 23456789ABCDEFGHJKMNPQRSTUVWXYZ, a whole word), upper-case; else null */
function matchLinkCode(text) {
  if (typeof text !== 'string' || text.length < 9) return null;
  const m = CODE_RE.exec(text);
  return m ? m[1].toUpperCase() : null;
}

const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
/** a TikTok user id as the contract takes it (digits only), else '' */
const uidOf = (v) => { const s = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? String(v) : ''; return UID_RE.test(s) ? s : ''; };
/** a TikTok @id as the site keeps it (lower-case, the @ off), else '' (a display name, too long, other characters) */
const handleOf = (v) => { const s = typeof v === 'string' ? v.trim().replace(/^@/, '').toLowerCase() : ''; return HANDLE_RE.test(s) ? s : ''; };
/** a check-in row the contract takes (a row is checked again before it goes a second time) */
const rowOk = (m) => !!m && UID_RE.test(m.tiktok_user_id) && typeof m.text === 'string' && m.text.length <= MAX_TEXT && (m.tiktok_handle === undefined || HANDLE_RE.test(m.tiktok_handle));
const msOf = (v) => (typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN);
/** a refusal in plain words: 401 is always "Reconnect", the rest by the site's code */
function lineFor(http, body) {
  if (http === 401) return LINES.device_revoked;
  const code = body && typeof body.error === 'string' ? body.error : '';
  return Object.prototype.hasOwnProperty.call(LINES, code) && code.includes('_') ? LINES[code] : LINES.refused;
}
/** offline or the site's own trouble: worth another try (a 503 `not_configured` is a refusal: roll call is off there) */
const passing = (http, body) => (http === 0 || http >= 500) && !(body && body.error === 'not_configured');

/** is a TikTok LIVE connected, by core/tiktok-link.js's state? 'reconnecting' counts: it is only ever reached from 'live' (a blip
 *  mid-show), the site still runs the roll call and the check-ins flow again when the chat is back. SHOW FIX 6. */
const liveNow = (state) => !!state && (state.status === 'live' || state.status === 'reconnecting');

/**
 * opts: api(fn, body) -> Promise<{ http, body }> (never rejects in LIVE Link: core/api.js device(); a rejection here is
 *       taken as offline), send(kind, fields), live() -> a TikTok LIVE is connected, now, setTimeout, clearTimeout, log.
 */
function createRollCall(opts = {}) {
  const api = opts.api, send = opts.send || (() => false), live = opts.live || (() => false);
  const now = opts.now || (() => Date.now());
  const setT = opts.setTimeout || setTimeout, clearT = opts.clearTimeout || clearTimeout;
  const log = opts.log || (() => {});
  let run = null, stopped = false;
  const links = { seen: new Map(), times: [] };

  const out = (kind, fields) => { try { send(kind, fields); } catch { /* the VTuber's side: never ours to break */ } };
  const later = (fn, ms) => { const h = setT(() => { try { fn(); } catch { /* the next tick */ } }, ms); if (h && typeof h.unref === 'function') h.unref(); return h; };
  const drop = (h) => { if (h) { try { clearT(h); } catch { /* gone */ } } };
  async function call(fn, body) {
    try {
      const r = await api(fn, body);
      return r && typeof r === 'object' ? { http: Number(r.http) || 0, body: r.body && typeof r.body === 'object' ? r.body : {} } : { http: 0, body: {} };
    } catch { return { http: 0, body: {} }; }
  }
  /** a plain line on the board (an error that is NOT the end: its endsAt is still ahead). Not in the last second or
   *  after zero: the board is counting then, and a line there would read as the end */
  function say(r, status) {
    if (r.shown === status || now() > r.endsAt - 1000) return false;
    r.shown = status; out('rollcall', { phase: 'error', status, endsAt: r.endsAt });
    return true;
  }
  /** it is over without the site's end: the board is told so (endsAt = now) and ends there */
  function over(r, status) { out('rollcall', { phase: 'error', status, endsAt: now() }); finish(r); }
  function refuse(r, http, body, fn) {
    r.dead = lineFor(http, body);
    log('warn', `Roll call: ${fn} refused (${http}${body && body.error ? ' ' + String(body.error).slice(0, 40) : ''})`);
    const shown = say(r, r.dead);
    if (!r.ending) { drop(r.zeroT); r.zeroT = later(() => atZero(r), shown ? REFUSED_MS : 0); }   // the line ~6 s, then over
  }
  function finish(r) {
    if (run !== r) return;
    drop(r.tickT); drop(r.zeroT); drop(r.endT); drop(r.aliveT);
    run = null;
  }
  /** from zero until the end is in: "still here" to the board every 5 s (a bare update changes nothing on it) */
  function alive(r) { drop(r.aliveT); r.aliveT = later(() => { if (run === r && !stopped) { out('rollcall', { phase: 'update' }); alive(r); } }, ALIVE_MS); }
  function setEnds(r, endsAt) {
    r.endsAt = endsAt;
    drop(r.zeroT); r.zeroT = later(() => atZero(r), Math.max(0, endsAt - now()));
  }

  // ---------------------------------------------------------------- the start
  async function startCall(r) {
    r.busy = true;
    const withLen = r.asked && !r.plain;
    const res = await call('live-link-rollcall-start', withLen ? { duration_seconds: Math.round(r.lenMs / 1000) } : {});
    r.busy = false;
    if (run !== r || stopped) return;
    const b = res.body;
    if (withLen && (res.http === 400 || res.http === 422)) {
      // the site does not take a length (yet): the plain start, once; nothing on stream
      r.plain = true;
      log('warn', 'Roll call: ReactivVibe did not take a length (' + res.http + '); starting its standard roll call');
      return startCall(r);
    }
    if (res.http >= 200 && res.http < 300 && b.rollcall_id) {
      r.id = String(b.rollcall_id);
      const diff = msOf(b.ends_at) - msOf(b.server_time), t = now();
      const ends = t + diff;
      if (Number.isFinite(diff) && ends >= t + 1000 && ends <= r.startAt + r.lenMs + 1500) setEnds(r, ends);
      if (r.asked && r.endsAt < r.startAt + r.lenMs - 5000) log('info', 'Roll call: asked for ' + clockOf(r.lenMs) + ', ReactivVibe ran ' + clockOf(r.endsAt - r.startAt) + ' (the site sets the length)');
      r.shown = '';
      out('rollcall', { phase: 'update', endsAt: r.endsAt, status: '' });
      log('info', 'Roll call: running on ReactivVibe');
    } else if (res.http === 429) {
      r.backoffUntil = now() + Math.min(BACKOFF_MS[1], Math.max(BACKOFF_MS[0], Number(b.retry_after_ms) || TICK_MS));
    } else if (passing(res.http, b) || (res.http >= 200 && res.http < 300)) {
      say(r, LINES.notAnswering);                       // tried again on the next tick
    } else refuse(r, res.http, b, 'start');
    drive(r);
  }

  // ---------------------------------------------------------------- the check-ins (every 2 s, only with something to send)
  function tick(r) {
    if (run !== r || stopped) return;
    r.tickT = later(() => tick(r), TICK_MS);
    if (r.dead || r.busy || r.ending || now() < r.backoffUntil) return;
    if (!r.id) { startCall(r); return; }
    if (r.buf.length) checkin(r);
  }
  async function checkin(r) {
    const batch = r.buf.splice(0, r.buf.length);
    r.busy = true;
    const res = await call('live-link-rollcall-checkin', { rollcall_id: r.id, comments: batch });
    r.busy = false;
    if (run !== r || stopped) return;
    const b = res.body;
    const keep = () => { r.buf = batch.concat(r.buf).slice(-MAX_BATCH); };
    if (res.http >= 200 && res.http < 300 && (Array.isArray(b.present) || typeof b.present_count === 'number')) {
      const present = Array.isArray(b.present) ? b.present.slice(-MAX_PRESENT).filter((p) => p && typeof p === 'object').map((p) => ({ username: clip(p.username, 40), handle: clip(p.tiktok_handle, 40) })) : null;
      const count = typeof b.present_count === 'number' ? b.present_count : present ? present.length : r.count;
      r.count = count; r.shown = '';
      out('rollcall', { phase: 'update', ...(present ? { present } : null), count, status: '' });
    } else if (res.http === 429) {
      keep();
      r.backoffUntil = now() + Math.min(BACKOFF_MS[1], Math.max(BACKOFF_MS[0], Number(b.retry_after_ms) || TICK_MS));
    } else if (passing(res.http, b) || (res.http >= 200 && res.http < 300)) {
      keep(); say(r, LINES.notAnswering);
    } else if (res.http === 410) {
      // the site closed it (its clock ran out first): check-in closes, LIVE Link ends it now (the end is the same either way)
      if (typeof b.present_count === 'number') r.count = b.present_count;
      r.closed = true; r.ending = true; r.buf = [];
      alive(r);
    } else if (res.http === 400) {
      // the site would not take the batch: the rows the contract takes go ONCE more; a second refusal drops them (logged,
      // with the field the site named; never a name or a comment). One bad batch never ends the roll call.
      const field = b.details && typeof b.details === 'object' && typeof b.details.field === 'string' ? b.details.field.replace(/[^\w.]/g, '').slice(0, 40) : '';
      const again = batch.filter((m) => !r.retried.has(m) && rowOk(m));
      for (const m of again) r.retried.add(m);
      if (again.length) r.buf = again.concat(r.buf).slice(-MAX_BATCH);
      const lost = batch.length - again.length;
      log('warn', `Roll call: ReactivVibe refused ${batch.length} check-ins (400${field ? ' ' + field : ', no field named'}): ${[again.length ? again.length + ' go once more' : '', lost ? lost + ' dropped' : ''].filter(Boolean).join(', ')}`);
    } else refuse(r, res.http, b, 'checkin');
    drive(r);
  }

  // ---------------------------------------------------------------- zero, and the end
  function atZero(r) {
    if (run !== r || stopped) return;
    if (r.dead) { over(r, r.dead); return; }            // the board finishes on this
    if (!r.id) { over(r, LINES.noStart); return; }
    if (r.ending) return;                                // the site closed it early (a 410): its end is already on the way
    alive(r);
    r.endT = later(() => { if (run === r && !stopped) { r.closed = true; r.ending = true; drive(r); } }, END_LAG_MS);
  }
  /** once check-in has closed: ONE last batch (what came in up to the close), then the end (never two calls at once) */
  function drive(r) {
    if (run !== r || stopped || !r.ending || r.busy || r.endCalled) return;
    if (r.dead) { over(r, r.dead); return; }
    if (r.buf.length && !r.lastSent) {
      const wait = r.backoffUntil - now();
      if (wait <= 0) { r.lastSent = true; checkin(r); return; }
      if (now() + wait < r.endsAt + SITE_GRACE_MS) { drop(r.endT); r.endT = later(() => drive(r), wait + 1); return; }   // a 429's wait, inside the site's 5 s
    }
    r.buf = [];                                          // (a last batch the site would no longer take goes no further)
    endCall(r);
  }
  async function endCall(r) {
    r.endCalled = true; r.endTries++;
    drop(r.tickT); r.tickT = null;
    r.busy = true;
    const res = await call('live-link-rollcall-end', { rollcall_id: r.id });
    r.busy = false;
    if (run !== r || stopped) return;
    const b = res.body;
    if (res.http >= 200 && res.http < 300 && (typeof b.present_count === 'number' || typeof b.moved === 'number')) {
      const count = typeof b.present_count === 'number' ? b.present_count : r.count, moved = typeof b.moved === 'number' ? b.moved : 0;
      out('rollcall', { phase: 'end', count, moved });
      log('info', `Roll call: ended (${count} present, ${moved} moved up)`);
      finish(r);
    } else if ((passing(res.http, b) || res.http === 429 || (res.http >= 200 && res.http < 300)) && r.endTries < 2) {
      const wait = res.http === 429 ? Math.min(BACKOFF_MS[1], Math.max(BACKOFF_MS[0], Number(b.retry_after_ms) || TICK_MS)) : TICK_MS;
      r.endT = later(() => { if (run === r && !stopped) { r.endCalled = false; drive(r); } }, wait);
    } else {
      const status = passing(res.http, b) || res.http === 429 || (res.http >= 200 && res.http < 300) ? LINES.endFailed : lineFor(res.http, b);
      log('warn', `Roll call: the end was not taken (${res.http})`);
      over(r, status);
    }
  }

  // ---------------------------------------------------------------- linking: a code in chat, at any time during a LIVE
  function linkCode(code, uid, handle) {
    const t = now(), key = uid + ' ' + code;
    for (const [k, at] of links.seen) if (t - at >= LINK_REPEAT_MS) links.seen.delete(k);
    while (links.times.length && t - links.times[0] >= 60000) links.times.shift();
    if (links.seen.has(key) || links.times.length >= LINK_PER_MIN) return;
    links.seen.set(key, t); links.times.push(t);
    call('live-link-viewer-link', handle ? { code, tiktok_user_id: uid, tiktok_handle: handle } : { code, tiktok_user_id: uid }).then((res) => {
      if (stopped || !handle || !res || res.http < 200 || res.http >= 300 || !res.body || res.body.linked !== true) return;   // (no @id: nothing to show)
      out('linked', { name: handle, text: clip(res.body.username, 40) });
    }).catch(() => {});
  }

  return {
    /** the host pressed "Roll call": true when one starts now, false when one already runs */
    start(o) {
      if (stopped || run) return false;
      const t = now();
      const secs = o && typeof o.seconds === 'number' && Number.isFinite(o.seconds) ? o.seconds : null;
      const lenMs = secs === null ? DURATION_MS : Math.max(MIN_MS, Math.min(MAX_MS, Math.round(secs) * 1000));
      const r = run = { id: null, startAt: t, endsAt: t + lenMs, lenMs, asked: secs !== null, plain: false, buf: [], busy: false, dead: '', shown: '', backoffUntil: 0, closed: false, ending: false, lastSent: false, endCalled: false, endTries: 0, count: 0, retried: new WeakSet(), tickT: null, zeroT: null, endT: null, aliveT: null };
      setEnds(r, r.endsAt);
      if (!live()) {
        r.dead = LINES.notLive; r.shown = r.dead;
        out('rollcall', { phase: 'start', endsAt: r.endsAt, present: [], count: 0, status: r.dead });
        drop(r.zeroT); r.zeroT = later(() => atZero(r), REFUSED_MS);   // the line ~6 s, then over
        return true;
      }
      out('rollcall', { phase: 'start', endsAt: r.endsAt, present: [], count: 0, status: '' });
      r.tickT = later(() => tick(r), TICK_MS);
      startCall(r);
      return true;
    },
    /** one chat comment ({ handle, userId, text }, as core/tiktok-link.js emits it). Never throws. */
    comment(c) {
      try {
        if (stopped || !c || typeof c !== 'object' || typeof c.text !== 'string' || !live()) return;
        const text = c.text.trim();
        if (!text) return;
        const uid = uidOf(c.userId);
        if (!uid) return;                                // not a TikTok user id: the site would refuse the whole call
        const handle = handleOf(c.handle);
        const code = matchLinkCode(text);
        if (code) { linkCode(code, uid, handle); return; }
        const r = run;
        if (!r || r.dead || r.closed || r.endCalled || now() >= r.endsAt + END_LAG_MS) return;   // check-in has closed
        r.buf.push(handle ? { tiktok_user_id: uid, tiktok_handle: handle, text: text.slice(0, MAX_TEXT) } : { tiktok_user_id: uid, text: text.slice(0, MAX_TEXT) });
        if (r.buf.length > MAX_BATCH) r.buf.splice(0, r.buf.length - MAX_BATCH);
      } catch { /* the TikTok feed goes on */ }
    },
    /** LIVE Link is closing: every timer goes, nothing more is sent or asked */
    stop() { stopped = true; if (run) finish(run); },
    status() { return { running: !!run, id: run ? run.id : null, endsAt: run ? run.endsAt : null, refused: run ? !!run.dead : false }; },
  };
}

module.exports = { matchLinkCode, createRollCall, liveNow, lengthOf, MIN_MS, MAX_MS, DURATION_MS, TICK_MS, END_LAG_MS, REFUSED_MS, ALIVE_MS, MAX_BATCH, MAX_TEXT, LINES };
