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
//  * 429: wait (retry_after_ms) and send the same comments later; nothing on stream. Offline / 5xx: one plain line on
//    the board ("not answering"), the comments are kept, the line goes when the site answers. The end gets ONE retry.
//  * Refused (401 / 403 / 404 / 503): one plain line, no more calls; the board still runs its 90 s and ends cleanly.
//  * Not live on TikTok: no call of any kind. A press then still shows the board, with a line saying why.
//  * Link codes: once a minute per viewer and code, 30 a minute in all (the site's own limit); a refusal shows nothing.
//  * comment() never throws (it runs inside the TikTok feed's listener). Names and comments are never logged or kept.
const DURATION_MS = 90000;
const TICK_MS = 2000;
const END_LAG_MS = 2000;            // TikTok's chat runs a little late: comments made right at zero still count (the site takes them up to 5 s after)
const MAX_BATCH = 200;
const MAX_TEXT = 500;
const MAX_PRESENT = 300;            // what the VTuber keeps (js/mask-wire.js cleanRollcall)
const LINK_PER_MIN = 30;
const LINK_REPEAT_MS = 60000;
const BACKOFF_MS = [1000, 30000];   // a 429's wait, kept in these bounds
const CODE_RE = /(?:^|[^A-Za-z0-9-])(RV-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6})(?![A-Za-z0-9])/i;

const LINES = {
  notLive: 'Go LIVE on TikTok first: roll call reads your LIVE chat.',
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
  not_configured: 'Roll call is not switched on at ReactivVibe yet.',
  rollcall_not_found: 'ReactivVibe lost this roll call. Press Roll call again.',
};

/** the link code in a comment ("RV-" and six of 23456789ABCDEFGHJKMNPQRSTUVWXYZ, a whole word), upper-case; else null */
function matchLinkCode(text) {
  if (typeof text !== 'string' || text.length < 9) return null;
  const m = CODE_RE.exec(text);
  return m ? m[1].toUpperCase() : null;
}

const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const msOf = (v) => (typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN);
/** a refusal in plain words: 401 is always "Reconnect", the rest by the site's code */
function lineFor(http, body) {
  if (http === 401) return LINES.device_revoked;
  const code = body && typeof body.error === 'string' ? body.error : '';
  return Object.prototype.hasOwnProperty.call(LINES, code) && code.includes('_') ? LINES[code] : LINES.refused;
}
/** offline or the site's own trouble: worth another try (a 503 `not_configured` is a refusal: roll call is off there) */
const passing = (http, body) => (http === 0 || http >= 500) && !(body && body.error === 'not_configured');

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
  function say(r, status) { if (r.shown !== status) { r.shown = status; out('rollcall', { phase: 'error', status }); } }
  function refuse(r, http, body, fn) {
    r.dead = lineFor(http, body);
    log('warn', `Roll call: ${fn} refused (${http}${body && body.error ? ' ' + String(body.error).slice(0, 40) : ''})`);
    say(r, r.dead);
  }
  function finish(r) {
    if (run !== r) return;
    drop(r.tickT); drop(r.zeroT); drop(r.endT);
    run = null;
  }
  function setEnds(r, endsAt) {
    r.endsAt = endsAt;
    drop(r.zeroT); r.zeroT = later(() => atZero(r), Math.max(0, endsAt - now()));
  }

  // ---------------------------------------------------------------- the start
  async function startCall(r) {
    r.busy = true;
    const res = await call('live-link-rollcall-start', {});
    r.busy = false;
    if (run !== r || stopped) return;
    const b = res.body;
    if (res.http >= 200 && res.http < 300 && b.rollcall_id) {
      r.id = String(b.rollcall_id);
      const diff = msOf(b.ends_at) - msOf(b.server_time), t = now();
      const ends = t + diff;
      if (Number.isFinite(diff) && ends >= t + 1000 && ends <= r.startAt + DURATION_MS + 1500) setEnds(r, ends);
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
      // the site closed it (its clock ran out first): LIVE Link ends it now (the end is the same either way)
      if (typeof b.present_count === 'number') r.count = b.present_count;
      r.ending = true;
    } else if (res.http === 400) {
      log('warn', 'Roll call: a batch of comments was refused (400)');   // one bad batch never ends the roll call
    } else refuse(r, res.http, b, 'checkin');
    drive(r);
  }

  // ---------------------------------------------------------------- zero, and the end
  function atZero(r) {
    if (run !== r || stopped) return;
    if (r.dead) { out('rollcall', { phase: 'error', status: r.dead }); finish(r); return; }   // the board finishes on this
    if (!r.id) { out('rollcall', { phase: 'error', status: LINES.noStart }); finish(r); return; }
    if (r.ending) return;                                // the site closed it early (a 410): its end is already on the way
    r.endT = later(() => { if (run === r && !stopped) { r.ending = true; drive(r); } }, END_LAG_MS);
  }
  /** while ending: the comments still waiting go in, then the end (never two calls at once) */
  function drive(r) {
    if (run !== r || stopped || !r.ending || r.busy || r.endCalled) return;
    if (r.dead) { out('rollcall', { phase: 'error', status: r.dead }); finish(r); return; }
    if (r.buf.length && now() < r.backoffUntil + 1) { r.endT = later(() => drive(r), Math.max(0, r.backoffUntil - now()) + 1); return; }
    if (r.buf.length) { checkin(r); return; }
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
      out('rollcall', { phase: 'error', status });
      finish(r);
    }
  }

  // ---------------------------------------------------------------- linking: a code in chat, at any time during a LIVE
  function linkCode(code, uid, handle) {
    if (!uid || !handle) return;
    const t = now(), key = handle.toLowerCase() + ' ' + code;
    for (const [k, at] of links.seen) if (t - at >= LINK_REPEAT_MS) links.seen.delete(k);
    while (links.times.length && t - links.times[0] >= 60000) links.times.shift();
    if (links.seen.has(key) || links.times.length >= LINK_PER_MIN) return;
    links.seen.set(key, t); links.times.push(t);
    call('live-link-viewer-link', { code, tiktok_user_id: uid, tiktok_handle: handle }).then((res) => {
      if (stopped || !res || res.http < 200 || res.http >= 300 || !res.body || res.body.linked !== true) return;
      out('linked', { name: handle, text: clip(res.body.username, 40) });
    }).catch(() => {});
  }

  return {
    /** the host pressed "Roll call": true when one starts now, false when one already runs */
    start() {
      if (stopped || run) return false;
      const t = now();
      const r = run = { id: null, startAt: t, endsAt: t + DURATION_MS, buf: [], busy: false, dead: '', shown: '', backoffUntil: 0, ending: false, endCalled: false, endTries: 0, count: 0, tickT: null, zeroT: null, endT: null };
      setEnds(r, r.endsAt);
      if (!live()) {
        r.dead = LINES.notLive; r.shown = r.dead;
        out('rollcall', { phase: 'start', endsAt: r.endsAt, present: [], count: 0, status: r.dead });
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
        const handle = clip(c.handle, 40), uid = c.userId == null ? '' : clip(String(c.userId), 64);
        const code = matchLinkCode(text);
        if (code) { linkCode(code, uid, handle); return; }
        const r = run;
        if (!r || r.dead || r.endCalled || !handle || !uid || now() > r.endsAt + 5000) return;
        r.buf.push({ tiktok_user_id: uid, tiktok_handle: handle, text: text.slice(0, MAX_TEXT) });
        if (r.buf.length > MAX_BATCH) r.buf.splice(0, r.buf.length - MAX_BATCH);
      } catch { /* the TikTok feed goes on */ }
    },
    /** LIVE Link is closing: every timer goes, nothing more is sent or asked */
    stop() { stopped = true; if (run) finish(run); },
    status() { return { running: !!run, id: run ? run.id : null, endsAt: run ? run.endsAt : null, refused: run ? !!run.dead : false }; },
  };
}

module.exports = { matchLinkCode, createRollCall, DURATION_MS, TICK_MS, END_LAG_MS, MAX_BATCH, MAX_TEXT, LINES };
