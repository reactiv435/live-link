'use strict';
// V8 (the puppet show): the "show state" for the VTuber on this computer. The Mask changes with the hype rank of the
// song on air, "eats" the song's cover, spits the host's grade out as fire or goo, and may start a boss fight only
// between songs. Contract: the VTuber repo's V8-PHASE2.md, C3:
//   { v: 2, type: 'show', onAir, song: { id, title, cover, artist?, genre?, playback? } | null, hype: { taps, rank, label, mythic }, score, at }
//   2.9: context = {state, serial, checkedAt, playState?, playSerial?}. Both
//   serials are process-local. No paired host, account or hype_plays IDs leave
//   this feed. The play revision is independent of the review/finish serial.
//   Optional 2.9 moments are public, one-shot notices alongside this state.
//   They never supply a song, review target, completion, grade or hype value.
//   2.3.1 adds two fields (ADDED only: v stays 2, a 2.3.0 VTuber drops what it does not know):
//     grade:  'fire' | 'gem' | 'solid' | 'promising' | null   the host's verdict WORD behind `score`
//     finish: { id, kind: 'played' | 'radio', at, grade } | null   the song was finished (DONE / ADD TO AI RADIO); said
//             for 20 s. finish.grade = THAT song's verdict word (or null), as known when the finish is seen and filled in
//             on later messages while the finish is kept, also when the next song is already on air.
//   A new song's FIRST message carries its title and cover: it is held until the song's submissions_public read has
//   answered or failed once (the Mask must have the cover before it can eat it).
//   sent on every change and at least every 5 s, to a VTuber that speaks v2 (2.3.1: with or without a TikTok LIVE).
//
// Where each part comes from:
//  * The song on air (2.3.1): the site's public table active_projects for THIS host (the hype-target row, else the
//    newest), as the site's /live/now overlay finds it; read every 2.5 s while a v2 VTuber listens. So the Mask knows
//    the song whether or not TikTok is connected. A paired host's target wakes
//    that read and can supply its title. It cannot keep stale site data alive.
//  * Hype: two public tables, read with the site's publishable key (the same key the site's own pages use; RLS lets
//    anyone read them): project_hype.hype_bar (the song's bar) and the song's newest hype_plays row (start_bar,
//    ended_at). This play's taps = max(0, hype_bar - start_bar), as the site's src/hooks/useProjectHype.ts does it.
//  * The rank shown: the site's /live/now overlay lets its bar climb about one rank per 15 s (RANKS_PER_SECOND). The
//    same limit is applied here, and this file only learns of taps 0-3 s after the overlay does, so the Mask's rank
//    never runs ahead of the bar on the stream.
//  * The cover: submissions_public.album_artwork_url, else the first picture in attachment_urls: the overlay's own
//    rule (src/pages/NowLivePopout.tsx). Only a cover on the site's storage host is passed on; a YouTube or Suno
//    thumbnail (the overlay's last resort) is not, so that song has no cover here (null: the Mask keeps its colours).
//  * The grade: ranking_board.host_grade, the verdict the host gives in the live studio's review panel: one of
//    fire / gem / solid / promising (not a letter). Only a verdict given DURING this play counts (reviewed_at at or
//    after the play began): an old verdict from an earlier review must not come out of the Mask's mouth at the
//    song's start. GRADE_SCORE below maps it to 0-100 for mask.score(n).
//  * The finish (2.3.1; the Mask eats the song THEN, not at its start):
//      'radio'  = the host pressed ADD TO AI RADIO for the song on air: its radio_tracks row appears, or stops being
//                 preview-only. Read every 2nd round while the song is on air; the first answer is only the starting
//                 point (a song that was already in the radio before this airing does not finish by it).
//      'played' = the host pressed DONE: the song leaves the air and submissions_public.status becomes 'played'
//                 (played_at not older than this airing). Looked at up to three times as the song leaves. A song
//                 CLEARED without DONE keeps its status: no finish.
//      Also 'radio': a row with preview_only false whose added_at is not before this airing began (ADD TO AI RADIO
//      pressed in the song's first seconds, before the starting point was read).
//    One finish per song (both buttons = one). After a finish its verdict is looked for at 1.5 / 4 / 7 / 10 / 14 /
//    18 s. With the NEXT song already on air only a verdict given BEFORE that song went on air counts (it fills
//    finish.grade; never a word that was given during another artist's song).
//  * "During this airing" for a verdict: from active_projects.activated_at when the table said it, else from the
//    song's open hype_plays row (2.3.0's rule). A song nobody opened a play for still gets its verdict.
//  * stream_status.is_live === false for this host = nothing on air. Its player
//    is distinct from the review target. Only recent, matching samples count.
//  * Pace: every 2.5 s with a song on air (and for 2 minutes after one went off air), every 5 s otherwise; nothing is read while a character other than the
//    Mask is chosen and no show is plausible (`plausible`: a song on air, up to 30 minutes after one, or TikTok live).
//
// Gentle on the site: one small read round every 2.5 s while a VTuber that speaks v2 is listening (GET only);
// nothing otherwise. Any failed read doubles the wait (5 s, 10 s, 20 s, 30 s at most; a 429's Retry-After is honoured);
// the first good read puts it back. Electron-free.
const { cleanPictureUrl } = require('./pictures');
const { ShowNames, SAFE_NAMES } = require('./show-names');

// ---------------------------------------------------------------- the site's hype ranks
// Copied from the site: src/lib/hypeTiers.ts (HYPE_TIERS, MYTHIC_MIN, MYTHIC_STEP, FILL_STOPS, rankPosition,
// tapsAtRankPosition, RANKS_PER_SECOND), read Nov 20, 2026. If the site changes its numbers, change them here.
const MYTHIC_MIN = 8000;
const MYTHIC_STEP = 8000;
const HYPE_TIERS = Object.freeze([
  { min: 0, label: 'Tap to hype it up' },
  { min: 1, label: 'Warming Up' },
  { min: 300, label: 'Heating Up' },
  { min: 900, label: 'ON FIRE' },
  { min: 1800, label: 'WILDFIRE' },
  { min: 3600, label: 'LEGENDARY' },
  { min: MYTHIC_MIN, label: 'MYTHIC' },
]);
const RANK_STOPS = [0, 300, 900, 1800, 3600, MYTHIC_MIN];   // the taps at rank positions 0, 1, 2, 3, 4, 5
const RANKS_PER_SECOND = 1 / 15;

/** 0 = Tap to hype .. 6 = MYTHIC */
function tierIndex(taps) { let i = 0; for (let k = 0; k < HYPE_TIERS.length; k++) if (taps >= HYPE_TIERS[k].min) i = k; return i; }
/** the site's getMythicMultiplier: 0 below MYTHIC; 1 at 8,000; 2 at 16,000; 3 at 24,000 ... */
function mythicMultiplier(taps) { return taps < MYTHIC_MIN ? 0 : 1 + Math.floor((taps - MYTHIC_MIN) / MYTHIC_STEP); }
/** the site's rankPosition: 0 at 0 taps, 1 at Heating Up, 2 at ON FIRE ... 5 at MYTHIC, +1 per further 8,000 */
function rankPosition(taps) {
  if (!(taps > 0)) return 0;
  if (taps >= MYTHIC_MIN) return 5 + (taps - MYTHIC_MIN) / MYTHIC_STEP;
  for (let i = 1; i < RANK_STOPS.length; i++) if (taps < RANK_STOPS[i]) return i - 1 + (taps - RANK_STOPS[i - 1]) / (RANK_STOPS[i] - RANK_STOPS[i - 1]);
  return 5;
}
/** the inverse of rankPosition */
function tapsAtRankPosition(pos) {
  if (!(pos > 0)) return 0;
  if (pos >= 5) return MYTHIC_MIN + (pos - 5) * MYTHIC_STEP;
  const i = Math.floor(pos);
  return RANK_STOPS[i] + (pos - i) * (RANK_STOPS[i + 1] - RANK_STOPS[i]);
}
const CLIMB_STEP_S = 0.1;      // the site's own step (its setInterval of 100 ms)
/** one step of the site's "visible climb" (useProjectHype.ts), with its arithmetic: whole taps, rounded down */
function climbStep(shown, real, dt) {
  if (shown >= real) return real;
  const target = rankPosition(real);
  const next = Math.min(target, rankPosition(shown) + RANKS_PER_SECOND * dt);
  if (next >= target) return real;
  return Math.min(real, Math.max(shown, Math.floor(tapsAtRankPosition(next))));
}
/**
 * The site's "visible climb": the shown taps rise toward the real taps by at most RANKS_PER_SECOND rank positions a
 * second; a lower real value is taken at once. Walked in the site's own 100 ms steps, so the rounding (which makes the
 * overlay a little slower than 15 s a rank) comes out the same here and the Mask is never ahead of the overlay.
 */
function climb(shown, real, dtSeconds) {
  shown = Math.max(0, Math.floor(Number(shown) || 0)); real = Math.max(0, Math.floor(Number(real) || 0));
  if (shown >= real) return real;
  let left = Math.min(600, Math.max(0, Number(dtSeconds) || 0));
  while (left > 1e-9 && shown < real) { const dt = Math.min(CLIMB_STEP_S, left); shown = climbStep(shown, real, dt); left -= dt; }
  return shown;
}
/** the contract's hype block for a number of (shown) taps. mythic = how many "+1 MYTHIC" past the first MYTHIC. */
function hypeOf(taps) {
  taps = Math.max(0, Math.floor(Number(taps) || 0));
  const rank = tierIndex(taps), mult = mythicMultiplier(taps);
  return { taps, rank, label: mult >= 2 ? `MYTHIC x${mult}` : HYPE_TIERS[rank].label, mythic: Math.max(0, mult - 1) };
}

// ---------------------------------------------------------------- the host's grade -> 0..100
// The site's verdicts, best first (src/components/HostVerdictBadge.tsx; its own weights elsewhere are fire 50, gem 35,
// solid 20, promising 10). The Mask breathes fire at 70 and above, goo at 40 and below, a small puff in between
// (the VTuber's mask-v8.js). So: Fire and Hidden Gem = fire, Solid = the puff, Promising (the lowest verdict) = goo.
const GRADE_SCORE = Object.freeze({ fire: 95, gem: 82, solid: 60, promising: 38 });
// content_scores.grade letters (the site's own computed grade; NOT used for the Mask today, kept for a later switch)
const LETTER_SCORE = Object.freeze({ S: 98, A: 88, B: 72, C: 55, D: 40, F: 20 });
function gradeToScore(g) {
  const k = String(g || '').trim();
  if (Object.prototype.hasOwnProperty.call(GRADE_SCORE, k.toLowerCase())) return GRADE_SCORE[k.toLowerCase()];
  if (Object.prototype.hasOwnProperty.call(LETTER_SCORE, k.toUpperCase())) return LETTER_SCORE[k.toUpperCase()];
  return null;
}

// ---------------------------------------------------------------- the cover
/** the overlay's rule (NowLivePopout.tsx), limited to the allowed hosts: album art, else the first picture attached */
function coverOf(sub, hosts) {
  if (!sub || typeof sub !== 'object') return null;
  const list = [sub.album_artwork_url];
  if (Array.isArray(sub.attachment_urls)) list.push(sub.attachment_urls.find((u) => typeof u === 'string' && /\.(png|jpe?g|gif|webp)$/i.test(u)));
  for (const u of list) {
    const ok = cleanPictureUrl(u, hosts);
    if (!ok) continue;
    // This URL is replayed to local pages. Never forward a signed storage
    // address, a download token, image transformation query or fragment.
    const cover = new URL(ok);
    if (/\/storage\/v1\/(?:object|render\/image)\/(?:sign|authenticated)\//i.test(cover.pathname)) continue;
    return cover.origin + cover.pathname;
  }
  return null;
}

const text = (v, max) => Array.from(String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('');
const okId = (v) => typeof v === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(v);
const ms = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? t : NaN; };

const POLL_MS = 2500;
const POLL_MAX_MS = 30000;
const TICK_MS = 500;
const KEEP_MS = 5000;             // the contract: at least every 5 s
const READ_TIMEOUT_MS = 6000;
const SITE_FRESH_MS = 15000;
const publicLabel = (v, max) => {
  if (typeof v !== 'string') return '';
  const label = text(v.normalize('NFKC'), max);
  return /(?:https?:\/\/|www\.|\S+@\S+\.\S+)/i.test(label) ? '' : label;
};
// The website stamps the player row with the clock of the host's own computer. A clock a few seconds fast made every
// reading of a playing song look like it came from the future, and a slow one made it look old: the song never showed
// (Dec 26, a host whose PC ran 4.4 s fast). So the stamp is read against the moment it was first seen here: a changed row
// was written between the reading before and this one. The smallest correction that fits is kept, for this host only.
// One odd stamp proves nothing (a late write, another window): two different ones in a row must agree. Only the very first
// reading may be corrected at once, and only when it lies in the future, which no true clock can do.
function createStampClock() {
  let skew = 0, seen = null, readAt = NaN, host = null, doubt = null;
  return {
    reset() { skew = 0; seen = null; readAt = NaN; host = null; doubt = null; },
    /** the row with its stamp on the website's clock; site = now on that clock, id = the host */
    read(row, site, id = null) {
      const stamp = ms(row?.updated_at);
      if (id !== host) { this.reset(); host = id; }
      if (!Number.isFinite(stamp) || !Number.isFinite(site)) return row;
      if (stamp !== seen) {
        const before = readAt, first = seen === null;
        const need = stamp - skew > site + 250 ? stamp - site                                            // written in the future: that clock is fast
          : !first && site - before < 30000 && stamp - skew < before - 1500 ? stamp - before : null;     // new, yet old: that clock is slow
        if (need === null) doubt = null;
        else if (first || (doubt !== null && Math.abs(need - doubt) < 6000)) { skew = need; doubt = null; }
        else doubt = need;
      }
      seen = stamp; readAt = site;
      return Math.abs(skew) < 250 ? row : { ...row, updated_at:new Date(stamp - skew).toISOString() };
    },
  };
}
// Hosts start a song before they press Go live, to test or to line it up. Until Dec 26 that song was treated as a leftover
// of the last show and never reached the app. It counts while its player was used in this very turn, in the last half hour.
// endedAt = when this app last saw the show live: a song that was on stage then belongs to the show that ended.
const REHEARSE_MS = 30 * 60 * 1000;
function rehearsing(rows, live, site, endedAt = NaN) {
  if (live?.is_live !== false || !live.active_submission_id || !Array.isArray(rows)) return false;
  const row = rows.find((r) => r.submission_id === live.active_submission_id);
  const from = ms(row?.activated_at), stamp = ms(live.updated_at);
  return Number.isFinite(from) && stamp >= from && site - stamp < REHEARSE_MS && site - stamp > -1500 && !(from <= endedAt);
}
// The public view exposes position and duration as a pair. Do not assume
// seconds, infer progress from activation time or simulate a player clock.
function playbackOf(row, id, now, offset, activatedAt) {
  if (!row || row.is_live !== true || row.active_submission_id !== id ||
      typeof row.is_playing !== 'boolean') return null;
  // Replaying an ID can leave the old playhead fresh for several polls.
  // Both timestamps come from the site. Compare before adjusting for PC skew.
  const stamp = ms(row.updated_at);
  if (Number.isFinite(activatedAt) && stamp < activatedAt) return null;
  const age = now + offset - stamp;
  if (!Number.isFinite(age) || age < -1500 || age >= SITE_FRESH_MS) return null;
  const p = row.playback_position, d = row.playback_duration;
  const progress = Number.isFinite(p) && Number.isFinite(d) && d > 0 && p >= 0 && p <= d
    ? Math.round(1000 * (p / d)) / 1000 : null;
  return { playing: row.is_playing, progress, at: Math.floor(now - Math.max(0, age)) };
}
// The paired desk and portrait must never pick different songs from a
// multi-project stage. A verified player identifies playback, but does not
// grant permission to finish, replace or grade an ambiguous active row.
function stageSelection(rows, live, now, offset) {
  const hype = rows.filter(row => row.is_hype_target === true);
  const chosen = hype[0] || rows[0] || null;
  const repeated = new Set(rows.map(row => row.submission_id)).size !== rows.length;
  const playerId = live?.active_submission_id;
  const player = rows.find(row => row.submission_id === playerId);
  const match = chosen && playerId && playbackOf(live,playerId,now,offset,ms(player?.activated_at || chosen.activated_at));
  const mismatch = match && playerId !== chosen.submission_id;
  if (repeated || (rows.length > 1 && hype.length !== 1) || mismatch) {
    return {conflict:true, row:!repeated && match && player || null};
  }
  return {conflict:false, row:chosen};
}
const PLAY_EVERY = 4;             // an open play is looked at again every 4th read (10 s); the bar every read
const GRADE_EVERY = 2;            // the grade every 2nd read (5 s)
const LATE_GRADE_MS = [1500, 5000];   // the song just went off air ungraded: two more looks for a grade
const LATE_SCORE_SHOW_MS = 10000;     // a grade found then stays in the show state this long (with the song, off air)
// 2.3.1: the song's finish
const RADIO_EVERY = 2;                // the AI radio's row for the song on air: every 2nd read (5 s)
const FINISH_TRY_MS = [0, 1500, 4000];   // the song left the air: three looks at its status (DONE writes it a moment later)
const FINISH_GRADE_MS = [1500, 4000, 7000, 10000, 14000, 18000];   // after a finish: looks for its verdict (the Mask waits 20 s for the word)
const IDLE_POLL_MS = 5000;            // nothing on air: the song on air is asked for this often (2.5 s with a song)
const AFTER_SHOW_MS = 30 * 60000;     // a show is still "plausible" this long after the last song went off air
const BETWEEN_SONGS_MS = 2 * 60000;   // just after a song went off air the next one is looked for at the on-air pace (2.5 s)
const FINISH_SHOW_MS = 20000;         // a finish stays in the show state this long
const PLACED_CARDS = true;       // false = no card when a song was placed in AI Radio or AIflix
const PLACED_TRY_MS = [12000, 17000];   // off the stage: two looks at the public list, after the ten seconds of the site's Undo
const SITE_LINE = true;          // false = nothing is said about the website link, and the desk shows its older words
const SITE_WAIT_MS = 8000;       // an answer may take this long before the line says that none comes
const STAGE_NAME_MS = 2000;           // the song on stage waits this long for its artist name, then its title goes out alone
const FINISH_ONCE_MS = 10 * 60000;    // the same song is not finished twice within this (both buttons, a flicker off and on air)
const PLAYED_SLACK_MS = 60000;        // played_at may be this much before the airing's own start time and still be this DONE
const GRADE_WORDS = Object.freeze(['fire', 'gem', 'solid', 'promising']);
/** the verdict as the Mask says it: one of the four words (lower case), or null (a letter grade has no word) */
function gradeWord(g) { const k = typeof g === 'string' ? g.trim().toLowerCase() : ''; return GRADE_WORDS.includes(k) ? k : null; }

class ShowFeed {
  /**
   * opts: restBase ('https://<site>/rest/v1/'), apiKey (the site's publishable key), fetch, coverHosts (the site's
   *       storage host), send(msg) -> bool (vtuber-link sendShow), wanted() -> bool (a v2 VTuber is listening),
   *       hostId() -> string | null (the host this computer is paired to: the site's live-link-config host_id),
   *       mask() -> bool (the Mask is the chosen character, or it is not known), onPlausible() (`plausible` changed),
   *       moments:true + momentSession() -> stable verified LIVE session or null (both required)
   *       log, now, mono, setTimeout, clearTimeout, pollMs, idlePollMs, tickMs
   */
  constructor(opts = {}) {
    this.restBase = String(opts.restBase || '');
    this.apiKey = opts.apiKey || null;
    this.fetch = opts.fetch || globalThis.fetch;
    this.coverHosts = Array.isArray(opts.coverHosts) ? opts.coverHosts : [];
    this.send = opts.send || (() => false);
    this.wanted = opts.wanted || (() => true);
    this.hostId = typeof opts.hostId === 'function' ? opts.hostId : () => null;
    this.siteOffset = typeof opts.siteOffset === 'function' ? opts.siteOffset : () => 0;
    this.playbackPending = typeof opts.playbackPending==='function' ? opts.playbackPending : null;
    this.siteLink = SITE_LINE && typeof opts.siteLink === 'function' ? opts.siteLink : null;   // the private desk's line (_siteLine)
    this.stampClock = createStampClock(); this.liveSeenAt = NaN;
    this.siteLive = null; this.line = { why: '', at: -Infinity, key: '', sent: -Infinity };
    this.available = true; this.owner = null; this.scope = 0; this.serial = 0;
    this.checkedAt = 0; this.checkedMono = -Infinity; this.awaiting = 'waiting';
    this.player = null;
    this.basicOnly = new Set();
    this.mask = typeof opts.mask === 'function' ? opts.mask : () => true;
    this.onPlausible = typeof opts.onPlausible === 'function' ? opts.onPlausible : null;
    this.log = opts.log || (() => {});
    this.now = opts.now || (() => Date.now());
    this.mono = opts.mono || (() => performance.now());
    this.setTimeout = opts.setTimeout || setTimeout;
    this.clearTimeout = opts.clearTimeout || clearTimeout;
    this.pollMs = opts.pollMs || POLL_MS;
    this.idlePollMs = opts.idlePollMs || (opts.pollMs ? opts.pollMs * 2 : IDLE_POLL_MS);
    this.afterShowMs = opts.afterShowMs || AFTER_SHOW_MS;
    this.betweenSongsMs = opts.betweenSongsMs || BETWEEN_SONGS_MS;
    this.holdMaxMs = opts.holdMaxMs || (opts.readTimeoutMs || READ_TIMEOUT_MS) + 1000;   // a new song's first message is never held longer
    this.pollMaxMs = opts.pollMaxMs || POLL_MAX_MS;
    this.tickMs = opts.tickMs || TICK_MS;
    this.keepMs = opts.keepMs || KEEP_MS;
    this.readTimeoutMs = opts.readTimeoutMs || READ_TIMEOUT_MS;
    this.lateGradeMs = opts.lateGradeMs || LATE_GRADE_MS;
    this.lateScoreShowMs = opts.lateScoreShowMs || LATE_SCORE_SHOW_MS;
    this.finishTryMs = opts.finishTryMs || FINISH_TRY_MS;
    this.finishGradeMs = opts.finishGradeMs || FINISH_GRADE_MS;
    this.finishShowMs = opts.finishShowMs || FINISH_SHOW_MS;
    this.finishOnceMs = opts.finishOnceMs || FINISH_ONCE_MS;
    this.connected = false;         // a TikTok LIVE is connected (it gates nothing here since 2.3.1; it makes a show "plausible")
    this.lastAirAt = null;          // when the last song went off air
    this.wasPlausible = false;
    this.started = false;           // the controller has said something: the clock runs
    this.ctl = { id: null, title: '', hold: null };   // the controller's word: its target and why taps are on hold
    this.ctlRev = 0;                // counts its changes (an answer of the table that is older than the last one is dropped)
    this.air = undefined;           // the site's own word (active_projects): { id, activatedAt } | null; undefined = not answered yet
    this.wasWant = false;           // a v2 VTuber was listening at the last tick
    this.onCard = opts.onCard || null;          // a verdict card reached the picture: { kind, song } (for the recorder)
    this.onAirSong = opts.onAirSong || null;    // the song on air changed: its id, null = none, '?' = the website is unclear
    this.song = null;               // { id, title, cover, coverTried, since, radio, finished, ready, at } the song on air
    this.play = null;               // { key, startBar, startedAt, hostId, open } the song's newest play
    this.playSerial = 0; this.playSample = null; this.playHeld = false;
    this.shownKey = null;           // the play `shown` belongs to
    this.bar = null;                // project_hype.hype_bar, last read
    this.real = 0;                  // this play's taps (as the site counts them)
    this.shown = 0;                 // the climb-limited value (what the overlay shows)
    this.score = null; this.grade = null;   // the host's verdict: 0-100, and its word
    this.late = null;               // { song, score, grade, until } a grade found just after the song went off air
    this.finish = null;             // { id, kind, at, until, song, score, grade, from } the last finish, while it is said
    this.airings = new Map(); // host-scoped activation history, including A -> B -> A
    this.finishedAt = new Map();    // song id -> when it was finished (one finish per song)
    this.lastOff = null;            // { was, gen } the song that last went off air
    this.finishTimers = [];
    this.fails = 0; this.retryAfterMs = 0;
    this.reads = 0;                 // good read rounds for this song
    this.pollTimer = null; this.tickTimer = null; this.lateTimers = [];
    this.polling = false; this.gen = 0;
    this.lastTickAt = null; this.lastSentAt = -Infinity; this.lastSentKey = '';
    this.said = new Set();
    this.stats = { reads: 0, failed: 0, sent: 0 };
    this.stopped = false;
    // The artist names for the picture. Never the account name: it can be a person's real full name (show-names.js).
    this.names = new ShowNames({ get: (q) => this._get(q), mono: this.mono, later: this.setTimeout, clear: this.clearTimeout });
    if (opts.moments === true && typeof opts.momentSession === 'function') {
      const { ShowMoments } = require('./show-moments');
      this.moments = new ShowMoments(this, () => this.momentAccess ? opts.momentSession() : null, {
        label: publicLabel, word: gradeWord,
        cover: url => coverOf({album_artwork_url:url}, this.coverHosts),
      });
    }
  }

  // A revoked pairing, a new owner or an expired site observation invalidates
  // all in-flight answers, including a previous song's delayed DONE lookups.
  // Dropping context must never manufacture a finish or a silent intermission.
  _forget(reason) {
    // 'stale' is a pause in the same room: the website was silent or its stage was unclear. Waiting cards are kept, and
    // each still has its own age limit. Anything else is another host or no host at all.
    if (reason !== 'stale') this.moments?.reset();
    if (reason !== 'stale') { this.stampClock.reset(); this.liveSeenAt = NaN; }
    this.scope++; this.serial++; this.ctlRev++;
    this._offAir(false);
    for (const timer of this.finishTimers.splice(0)) this.clearTimeout(timer);
    this.finish = null; this.air = undefined; this.player = null;
    if (reason !== 'stale') { this.finishedAt.clear(); this.airings.clear(); }
    this.lastAirAt = null; this.checkedAt = 0; this.checkedMono = -Infinity;
    this.awaiting = reason; this.lastSentKey = ''; this.lastSentAt = -Infinity;
  }
  _expire() {
    if (this.owner && this.awaiting === 'ready' && this.mono() - this.checkedMono >= SITE_FRESH_MS) {
      this._forget('stale');
    }
  }

  // A TikTok reconnect does not change the paired website host. For a paired
  // host a target update wakes a read, never substitutes for a fresh read.
  update(s) {
    if (this.stopped) return;
    s = s && typeof s === 'object' ? s : {};
    const configured = this._hostId();
    const available = s.available === undefined || (s.available === true && !!configured);
    const owner = available ? configured : null;
    const switched = this.owner !== owner || available !== this.available;
    if (switched) {
      this.available = available; this.owner = owner;
      this._forget(available ? 'waiting' : 'unavailable');
      this.clearTimeout(this.pollTimer); this.pollTimer = null;
      this.ctl = { id: null, title: '', hold: null };
      this.fails = 0; this.retryAfterMs = 0;
    }
    this.connected = available && !!s.connected;
    const t = available && s.target && typeof s.target === 'object' ? s.target : null;
    const hold = s.hold === 'show' || s.hold === 'song' ? s.hold : null;
    this.playHeld = !!hold || s.hold === 'test';
    this.testMode = s.hold === 'test'; this.starting = s.starting === true;
    const id = !hold && t && okId(t.submission_id) ? t.submission_id : null;
    const changed = id !== this.ctl.id || hold !== this.ctl.hold;
    this.ctl = { id, title: id ? text(t.title, 80) : '', hold };
    if (changed) this.ctlRev++;
    const first = !this.started;
    if (first) { this.started = true; this.wasWant = this._want(); this._startTick(); }
    if (this.moments) {
      this.momentAccess = s.available === true && s.connected === true && s.hold !== 'test';
      this.moments.sync();
    }
    if (available && !owner) this._resolve(); // older callers without a host provider
    if (first || switched) this._emit(false);
    if ((switched || changed) && owner && this._want() && !this.retryAfterMs) this._pollSoon(0);
    this._checkPlausible();
    this._siteLine();
  }

  // ---------------------------------------------------------------- where the website link stands, for the private desk
  /** What is missing before the website's cards can play, as a short code; '' = no answer yet. The desk adds its own two. */
  _linkState() {
    const m = this.moments;
    if (!this.available || !this.owner) return this.starting ? '' : 'pair';
    if (!this.connected) return 'tiktok';
    if (this.testMode) return 'test';
    if (!m.room) return 'tiktok';                                    // connected, but its LIVE is not known yet
    if (m.failures > 1) return 'down';
    if (this.awaiting !== 'ready') return '';
    return this.siteLive === false ? 'site-off' : m.heard ? 'ready' : '';
  }
  /** Said on a change and every 5 s. Only a code, the kind of the last card and its time: no name, title, number or address. */
  _siteLine() {
    if (!this.siteLink || !this.moments || !this.started || this.stopped) return;
    const l = this.line, now = this.mono(), state = this._linkState();
    if (state || l.at === -Infinity) l.at = now;
    l.why = state || (now - l.at < SITE_WAIT_MS ? l.why : 'down');
    if (!l.why) return;
    const last = this.moments.last?.owner === this.owner ? this.moments.last : null;
    const said = { why: l.why, kind: last?.kind || '', at: last?.at || 0 }, key = JSON.stringify(said);
    if (key === l.key && now - l.sent < this.keepMs) return;
    l.key = key; l.sent = now;
    try { this.siteLink(said); } catch { /* the desk is closing */ }
  }

  /**
   * Is a show plausible right now? A song is on air, or one went off air in the last 30 minutes, or a TikTok LIVE is
   * connected. The keys that work in any window are held only then (main.js), and with another character than the
   * Mask chosen nothing is read from the site outside it.
   */
  get plausible() { return !!this.song || this.connected || (this.lastAirAt !== null && this.mono() - this.lastAirAt < this.afterShowMs); }
  _checkPlausible() {
    const p = !this.stopped && this.plausible;
    if (p === this.wasPlausible) return;
    this.wasPlausible = p;
    if (this.onPlausible) { try { this.onPlausible(p); } catch {} }
  }
  _maskOn() { try { return this.mask() !== false; } catch { return true; } }

  /** the host this computer is paired to, or null (then the controller's target is all there is) */
  _hostId() { try { const h = this.hostId(); return okId(h) ? h : null; } catch { return null; } }

  /** Which song is on air right now, from the two words above; says it when it changed. */
  _resolve() {
    if (this.stopped) return;
    let id = null;
    if (this.owner) id = this.air?.id || null;
    else if (!this.ctl.hold) id = this.ctl.id;
    const title = id && id === this.ctl.id ? this.ctl.title : '';
    const since = id && this.air?.id === id ? this.air.activatedAt : NaN;
    const prior = this.airings.get(id);
    const replay = !!prior && Number.isFinite(since) && prior.since !== since;
    if ((this.song && this.song.id) !== id || replay) {
      if (this.song) this._offAir(!replay || this.song.id !== id);
      if (id) {
        // Preserve the FIRST next-song cutoff through later clears or switches.
        // Both times come from the website. An unknown cutoff cannot prove
        // that a delayed grade still belongs to the earlier performance.
        for (const prior of [this.lastOff?.was, this.finish]) {
          if (prior && prior.id !== id && prior.gradeUntil === undefined) prior.gradeUntil = since;
        }
      }
      if (replay) {
        this.serial++; this.finishedAt.delete(id);
        if (this.finish?.id === id) this.finish = null;
      }
      if (id) {
        this.gen++;
        this._clearLate();
        // since = when this airing began by the SITE's clock (active_projects.activated_at), if the table said so
        // ready = its title and cover have been asked for once: its first message waits for that (see _emit)
        this.song = { id, title, artist: '', genre: '', credit: '', cover: null, coverTried: 0, since,
          playerOnly: this.air?.playerOnly === true, playerPaused: this.player?.playing === false,
          radio: undefined, finished: false,
          ready: false, at: this.mono() };
        this.play = null; this.bar = null; this.real = 0; this.shown = 0; this.score = null; this.grade = null; this.reads = 0; this.shownKey = null;
        this.fails = 0; this.retryAfterMs = 0;
        this._pollSoon(0);
      }
      this._emit(true);
      this._checkPlausible();
    } else if (this.song) {
      // A stream update can arrive either side of the corresponding project
      // update. Once verified, keep the review identity through its final
      // seconds of playback so DONE still checks the actual website status.
      if (!this.air?.playerOnly) this.song.playerOnly = false;
      if (!Number.isFinite(this.song.since) && Number.isFinite(since)) this.song.since = since;
      if (title && !this.song.title) { this.song.title = title; this._emit(true); }
    }
    if (id && Number.isFinite(since) && (!prior || replay)) {
      this.airings.delete(id);
      this.airings.set(id, { since, replay, previousPlay: prior?.play || prior?.previousPlay });
      if (this.airings.size > 50) this.airings.delete(this.airings.keys().next().value);
    }
  }

  /** A VTuber just started listening: the state is sent again now, not at the next 5 s beat. */
  nudge() { if (this.stopped || !this.started) return; this.lastSentKey = ''; this.lastSentAt = -Infinity; this._emit(true); }

  stop() {
    this.moments?.reset();
    this.stopped = true; this.connected = false; this._offAir(false); this._stopTick(); this.clearTimeout(this.pollTimer); this.pollTimer = null;
    for (const t of this.finishTimers.splice(0)) this.clearTimeout(t);
    this.finish = null;
    this._checkPlausible();
  }

  // ---------------------------------------------------------------- the message
  // Only expose a revision alongside a usable bar. A successful song lookup
  // can precede the hype reads, or keep succeeding while those reads fail.
  _playState(card) {
    if (this.awaiting === 'unavailable') return 'suspended';
    if (this.awaiting !== 'ready') return this.awaiting;
    if (!this.song) return 'none';
    const sample = this.playSample;
    if (this.mono() - (sample ? sample.at : this.song.at) >= SITE_FRESH_MS) return 'stale';
    // The play lookup may finish before the matching bar has been accepted.
    if (!sample || sample.play?.key !== this.play?.key || sample.play?.open !== this.play?.open) return 'waiting';
    if (!sample.play) return 'none';
    if (!sample.play.open) return 'closed';
    if (this.playHeld || this.song.playerPaused || card?.playback?.playing === false) return 'suspended';
    return 'open';
  }

  _publicSong(song) {
    const data = { id: song.id, title: publicLabel(song.title, 80), cover: song.cover || null };
    const artist = song.credit || (SAFE_NAMES ? '' : song.artist);
    if (artist) data.artist = artist;
    if (song.genre) data.genre = song.genre;
    if (song.playerOnly) data.playerOnly = true;
    return data;
  }
  message() {
    this._expire();
    const late = this.late && this.mono() < this.late.until ? this.late : null;
    const fin = this.finish && this.mono() < this.finish.until ? this.finish : null;
    // off air: the song a late verdict or a finish belongs to stays in the message (the Mask needs its cover to eat it)
    const song = this.song || (late && late.song) || (fin && fin.song) || null;
    const said = this.song ? this : late || fin || { score: null, grade: null };
    // the finished song's own verdict: what was found for it, or (still on air after ADD TO AI RADIO) what it has now
    const finGrade = fin ? (fin.score !== null ? fin.grade : this.song && this.song.id === fin.id && this.score !== null ? this.grade : null) : null;
    const card = song ? this._publicSong(song) : null;
    if (card && this.song && this.player && this.now() - this.player.at < SITE_FRESH_MS) {
      card.playback = this.player;
    }
    const playState = this._playState(card);
    const show = {
      v: 2, type: 'show', onAir: !!this.song,
      song: card,
      ...((this.owner || !this.available) ? { context: {
        state: this.awaiting, serial: this.serial, checkedAt: this.checkedAt,
        playState, playSerial: playState === 'open' ? this.playSerial : 0,
      } } : {}),
      hype: hypeOf(this.song ? this.shown : 0),
      score: said.score,
      grade: said.score === null ? null : said.grade || null,
      finish: fin ? { id: fin.id, kind: fin.kind, at: fin.at, grade: finGrade || null } : null,
      at: this.now(),
    };
    return this.moments ? this.moments.attach(show) : show;
  }

  _emit(force) {
    if (!this.started || this.stopped) return;
    this._expire();
    if (this.onAirSong) {
      const on = this.song ? this.song.id : this.awaiting === 'ready' ? null : '?';
      try { this.onAirSong(on); } catch {}
    }
    // A new song's first message carries its title and cover: nothing is sent until they have been asked for once
    // (answered or failed; a fraction of a second), so the VTuber never learns of a song without its cover.
    const s = this.song;
    if (s && !s.ready) { if (this.mono() - s.at < this.holdMaxMs) return; s.ready = true; }
    const m = this.message();
    const key = JSON.stringify({ ...m, at: 0, moments: undefined });
    const due = this.mono() - this.lastSentAt >= this.keepMs;
    if (!m.moments && key === this.lastSentKey && !due && force !== 'again') return;
    let took = false;
    try { took = this.send(m) === true; } catch { took = false; }
    // not taken (no VTuber, or it is busy): the same state is offered again on the next tick
    if (took) { this.moments?.accepted(m.moments); this.lastSentKey = key; this.lastSentAt = this.mono(); this.stats.sent++; }
  }

  // ---------------------------------------------------------------- the clock: the climb + "at least every 5 s"
  _later(fn, wait) { const t = this.setTimeout(fn, wait); if (t && typeof t.unref === 'function') t.unref(); return t; }
  _startTick() { this._stopTick(); this.lastTickAt = this.mono(); this.tickTimer = this._later(() => this._tick(), this.tickMs); }
  _stopTick() { this.clearTimeout(this.tickTimer); this.tickTimer = null; }
  _tick() {
    this.tickTimer = null;
    if (!this.started || this.stopped) return;
    const now = this.mono(), dt = Math.max(0, (now - (this.lastTickAt === null ? now : this.lastTickAt)) / 1000);
    this.lastTickAt = now;
    this._expire();
    if (this.song) this.shown = climb(this.shown, this.real, dt);
    if (this.late && now >= this.late.until) this.late = null;
    if (this.finish && now >= this.finish.until) this.finish = null;
    const want = this._want();
    if (want && !this.wasWant) {
      // Reuse only a recent site observation. An old controller target cannot
      // bring back an earlier review while the new read is in flight.
      if (!this.owner && this.available) this._resolve();
      this.lastSentKey = ''; this.lastSentAt = -Infinity;
    }
    this.wasWant = want;
    this._checkPlausible();
    // a VTuber is listening: read (the song on air for this host; the bar of the song on air)
    if (want && this._reading() && !this.pollTimer && !this.polling) this._pollSoon(0);
    this.moments?.poll();
    this._emit(false);
    this._siteLine();
    this.tickTimer = this._later(() => this._tick(), this.tickMs);
  }

  // ---------------------------------------------------------------- the song went off air
  /** From when a verdict counts for the song on air ("during this airing"), and whose: { since (site ms) | NaN, hostId | null } */
  _gradeFrom(offAir) {
    const s = this.song, p = this.play;
    if (!s || s.playerOnly) return { since: NaN, hostId: null };
    const since = Number.isFinite(s.since) ? s.since : p && (p.open || offAir) && Number.isFinite(p.startedAt) ? p.startedAt : NaN;
    return { since, hostId: this.owner || (p && p.hostId) || null };
  }

  _offAir(lookForGrade) {
    const was = this.song, hadScore = this.score !== null;
    this.gen++;
    if (was) {
      was.score = this.score; was.grade = this.grade;                 // the verdict it left the air with (for its finish)
      was.from = this._gradeFrom(true);
      if (this.finish && this.finish.id === was.id && this.finish.score === null) { this.finish.score = this.score; this.finish.grade = this.grade; }
      this.lastAirAt = this.mono();
    }
    this.song = null; this.play = null; this.bar = null; this.real = 0; this.shown = 0; this.score = null; this.grade = null;
    this.playSample = null;
    this._clearLate();
    this.lastOff = null;
    if (!lookForGrade || !was || was.playerOnly || this.stopped) return;
    this.lastOff = { was, gen: this.gen };
    // 2.3.1: did the host press DONE? (a song already finished by the AI radio button is not finished again)
    if (!was.finished) this._lookPlayed(was, was.from.since);
    if (PLACED_CARDS && this.moments) this._lookPlaced(was);
    if (hadScore || was.finished || !Number.isFinite(was.from.since)) return;   // (a finished song has its own looks: _finishLooks)
    // The host often gives the verdict as the song ends: look twice more for one given during that airing.
    const gen = this.gen;
    for (const wait of this.lateGradeMs) {
      this.lateTimers.push(this._later(async () => {
        if (gen !== this.gen || this.late || this.stopped || !this._want()) return;
        const g = await this._grade(was.id, was.from).catch(() => null);
        if (gen !== this.gen || this.late || !g || this.stopped) return;
        this.late = { song: this._publicSong(was), score: g.score, grade: g.word, until: this.mono() + this.lateScoreShowMs };
        if (this.finish && this.finish.id === was.id && this.finish.score === null) { this.finish.score = g.score; this.finish.grade = g.word; }
        this._emit(true);
      }, wait));
    }
  }

  // ---------------------------------------------------------------- 2.3.1: the song was finished
  /** One finish per song: said now, kept in the message for 20 s. False when this song was finished a moment ago already. */
  _finish(song, kind) {
    const now = this.mono(), last = this.finishedAt.get(song.id);
    song.finished = true;
    if (last !== undefined && now - last < this.finishOnceMs) return false;
    this.finishedAt.delete(song.id); this.finishedAt.set(song.id, now);
    if (this.finishedAt.size > 50) this.finishedAt.delete(this.finishedAt.keys().next().value);
    // the verdict known so far: the song's own while on air, else what it left the air with or a late look found
    const onAir = this.song === song;
    const late = this.late && this.late.song.id === song.id ? this.late : null;
    const said = onAir ? this : late || { score: song.score === undefined ? null : song.score, grade: song.grade || null };
    this.finish = { id: song.id, kind, gradeUntil: song.gradeUntil, at: Math.floor(this.now()), until: now + this.finishShowMs, song: this._publicSong(song),
      score: said.score, grade: said.grade || null, from: onAir ? this._gradeFrom(false) : song.from || { since: NaN, hostId: null } };
    // off air: the two early looks are replaced by the finish's own (the same question, asked once)
    if (!onAir && this.lastOff && this.lastOff.was === song && this.lastOff.gen === this.gen) for (const t of this.lateTimers.splice(0)) this.clearTimeout(t);
    if (this.finish.score === null) this._finishLooks(this.finish);
    this._emit(true);
    return true;
  }
  /**
   * The finished song's verdict, looked for at 1.5 / 4 / 7 / 10 / 14 / 18 s after the finish (the Mask chews for 20 s).
   * The next song going on air does not stop the looks, but then only a verdict given BEFORE that song went on air
   * counts: the host gave it for the song he just finished, LIVE Link had merely not read it yet.
   */
  _finishLooks(fin) {
    for (const wait of this.finishGradeMs) {
      const t = this._later(async () => {
        this.finishTimers = this.finishTimers.filter((x) => x !== t);
        if (this.finish !== fin || fin.score !== null || this.stopped || !this._want()) return;
        const same = this.song && this.song.id === fin.id ? this.song : null;                 // still on air (ADD TO AI RADIO)
        if (same && this.score !== null) { fin.score = this.score; fin.grade = this.grade; this._emit(true); return; }
        const from = same ? this._gradeFrom(false) : fin.from;
        if (fin.gradeUntil !== undefined && !Number.isFinite(fin.gradeUntil)) return;
        const g = await this._grade(fin.id, { ...from, until: fin.gradeUntil }).catch(() => null);
        if (this.finish !== fin || fin.score !== null || !g || this.stopped) return;
        // The next song can begin while the grade read is in flight.
        if (fin.gradeUntil !== undefined && !(g.at <= fin.gradeUntil)) return;
        fin.score = g.score; fin.grade = g.word;
        if (this.song && this.song.id === fin.id && this.score === null) { this.score = g.score; this.grade = g.word; }
        this._emit(true);
      }, wait);
      this.finishTimers.push(t);
    }
  }
  /** The song left the air: up to three looks at its status. 'played' (by this airing's DONE) = a finish. */
  _lookPlayed(was, since) {
    const scope = this.scope, airing = this.airings.get(was.id);
    const obsolete = () => scope !== this.scope || this.airings.get(was.id) !== airing;
    for (const wait of this.finishTryMs) {
      const t = this._later(async () => {
        this.finishTimers = this.finishTimers.filter((x) => x !== t);
        if (obsolete() || was.finished || this.stopped || !this._want()) return;
        let rows;
        try { rows = await this._get(`submissions_public?select=id,status,played_at&id=eq.${encodeURIComponent(was.id)}&limit=1`); } catch { return; }
        const r = rows[0];
        if (obsolete() || was.finished || this.stopped || !r || r.status !== 'played') return;
        const at = ms(r.played_at);
        // A new activation must prove its own DONE, not inherit a still-
        // visible status from the preceding play under the old clock grace.
        if (airing?.replay && !(at >= airing.since)) return;
        if (Number.isFinite(at) && Number.isFinite(since) && at < since - PLAYED_SLACK_MS) return;
        this._finish(was, 'played');
      }, wait);
      this.finishTimers.push(t);
    }
  }
  /**
   * The song left the stage: is it really in AI Radio or AIflix now? Only the public list itself counts, asked after the
   * ten seconds in which the host can press Undo there (Undo does not put a song back on stage). No card for a song that
   * was public before its turn, for one the same artist placed before, or when the site gives no clear answer.
   */
  _lookPlaced(was) {
    if (was.placedBefore === true) return;
    const scope = this.scope, id = encodeURIComponent(was.id);
    let done = false;
    for (const wait of PLACED_TRY_MS) {
      const t = this._later(async () => {
        this.finishTimers = this.finishTimers.filter((x) => x !== t);
        const over = () => done || scope !== this.scope || this.stopped || !this._want();
        if (over()) return;
        try {
          const row = (await this._get(`radio_tracks?select=submission_id,preview_only,added_at,media_type&submission_id=eq.${id}&limit=2`))
            .find((r) => r.submission_id === was.id && r.preview_only !== true);
          const film = row && { audio: false, video: true }[row.media_type];
          if (typeof film !== 'boolean' || (was.placedBefore !== false && !(ms(row.added_at) >= was.from.since))) return;
          if (!over()) done = await this.moments.placed(was, film);
        } catch { /* no answer is no card */ }
      }, wait);
      this.finishTimers.push(t);
    }
  }
  _clearLate() { for (const t of this.lateTimers.splice(0)) this.clearTimeout(t); this.late = null; }

  // ---------------------------------------------------------------- reading the site
  _want() { try { return this.wanted() !== false; } catch { return false; } }
  /**
   * the wait before the next read: 2.5 s with a song on air (and for 2 minutes after one went off air: the next song
   * of the show must be seen quickly, for its cover and so that a verdict is never taken for the wrong song), 5 s
   * otherwise; doubled per failed round up to 30 s; never sooner than a 429 asked for
   */
  nextWaitMs() {
    const fast = !!this.song || (this.lastAirAt !== null && this.mono() - this.lastAirAt < this.betweenSongsMs);
    return Math.max(Math.min(this.pollMaxMs, (fast ? this.pollMs : this.idlePollMs) * 2 ** Math.min(this.fails, 8)), this.retryAfterMs || 0);
  }
  /** is there anything to read? a song on air, or a host whose song to look for (not for another character than the Mask outside a show) */
  _reading() { return this.available && (!!this.song || (!!this.owner && (this._maskOn() || this.plausible || !!this.ctl.id))); }
  _pollSoon(wait) {
    this.clearTimeout(this.pollTimer);
    this.pollTimer = this._later(() => { this.pollTimer = null; this._poll(); }, wait);
  }

  async _get(query) {
    if (!this.restBase || !this.fetch) throw new Error('no site');
    const ctl = new AbortController();
    const timer = this.setTimeout(() => ctl.abort(), this.readTimeoutMs);
    if (timer && typeof timer.unref === 'function') timer.unref();
    try {
      const headers = { accept: 'application/json' };
      if (this.apiKey) { headers.apikey = this.apiKey; headers.authorization = `Bearer ${this.apiKey}`; }
      const res = await this.fetch(this.restBase + query, { method: 'GET', headers, signal: ctl.signal });
      if (!res.ok) {
        const e = new Error(`HTTP ${res.status}`);
        e.status = res.status;
        const ra = Number(res.headers && res.headers.get && res.headers.get('retry-after'));
        if (ra > 0) e.retryAfterMs = Math.min(120000, ra * 1000);
        try { await res.text(); } catch {}
        throw e;
      }
      const rows = await res.json();
      if (!Array.isArray(rows)) throw new Error('not rows');
      return rows;
    } finally { this.clearTimeout(timer); }
  }

  // An older public projection may not offer one of the added fields. Keep
  // its existing cover/status path, without retrying a 429 or changing auth.
  async _publicRow(table, fields, extra, filters) {
    const base = table + '?select=' + fields;
    if (!this.basicOnly.has(table)) {
      try { return await this._get(base + ',' + extra + filters); }
      catch (e) {
        if (e.status !== 400) throw e;
        this.basicOnly.add(table);
      }
    }
    return this._get(base + filters);
  }

  /**
   * the host's verdict given during this airing: { score: 0..100, word: 'fire' | 'gem' | 'solid' | 'promising' | null }, or null.
   * from = { since, hostId, until? } (_gradeFrom): since = when the airing began; until = given no later than this.
   */
  async _grade(id, from) {
    const since = from && Number.isFinite(from.since) ? from.since : NaN;
    if (!Number.isFinite(since)) return null;
    const host = from.hostId ? '&host_id=eq.' + encodeURIComponent(from.hostId) : '';
    const rows = await this._get(`ranking_board?select=host_id,host_grade,reviewed_at&submission_id=eq.${encodeURIComponent(id)}${host}&host_grade=not.is.null&order=reviewed_at.desc.nullslast&limit=5`);
    for (const r of rows) {
      if (!r || (from.hostId && r.host_id !== from.hostId)) continue;
      const at = ms(r.reviewed_at);
      if (!(at >= since)) continue;                                                   // an old verdict (or undated)
      if (from.until !== undefined && !(at <= from.until)) continue;                  // given after the next song went on air
      const n = gradeToScore(r.host_grade);
      if (n !== null) return { score: n, word: gradeWord(r.host_grade), at };
    }
    return null;
  }

  /** The song goes out with its artist name. Without a credited name it waits two seconds at most for the profile's. */
  _stageName(song, gen, person) {
    const go = () => { if (gen !== this.gen) return; song.ready = true; this._emit(true); };
    if (song.credit || !SAFE_NAMES || !okId(person)) return go();
    const timer = this._later(go, STAGE_NAME_MS);
    this.names.person(person).then((name) => { this.clearTimeout(timer); if (gen === this.gen && !song.credit) song.credit = name || ''; go(); });
  }

  /** Read enough rows to detect competing projects before accepting a target. */
  async _onAir(hostId) {
    const rows = await this._get(`active_projects?select=submission_id,activated_at,is_hype_target&host_id=eq.${encodeURIComponent(hostId)}&order=is_hype_target.desc,activated_at.desc&limit=100`);
    return rows.filter((r) => r && okId(r.submission_id));
  }
  /** The public player is useful only for the exact active submission. */
  async _live(hostId) {
    const rows = await this._publicRow('stream_status','is_live,active_submission_id',
      'is_playing,playback_position,playback_duration,updated_at',
      `&host_id=eq.${encodeURIComponent(hostId)}&limit=1`);
    return rows[0] || null;
  }

  async _poll() {
    if (this.polling || !this.started || this.stopped) return;
    if (!this._want()) return;                       // no v2 VTuber listening: nothing is read (the tick asks again)
    const hostId = this.owner, scope = this.scope;
    if (!this._reading()) return;                    // no song on air and no host to ask about (or Ryo / Melanie outside a show): nothing to read
    this.polling = true;
    let ok = true, retryAfter = 0, gen = this.gen;
    const fail = (e) => { ok = false; if (e && e.retryAfterMs) retryAfter = Math.max(retryAfter, e.retryAfterMs); };
    try {
      if (hostId) {
        // 2.3.1: which song is on air, from the site's own table (TikTok or not)
        const rev = this.ctlRev;
        const [air, live] = await Promise.allSettled([this._onAir(hostId), this._live(hostId)]);
        if (this.stopped || scope !== this.scope || hostId !== this._hostId()) return;
        if (air.status === 'rejected') fail(air.reason);
        if (live.status === 'rejected') fail(live.reason);
        // Never refresh a cached song from a timer, an unrelated successful
        // metadata request or one half of a failed live/active pair.
        if (rev !== this.ctlRev || live.status !== 'fulfilled') return;
        const siteNow = this.now() + (Number(this.siteOffset()) || 0);
        const said = this.stampClock.read(live.value, siteNow, hostId);
        if (said?.is_live === true) this.liveSeenAt = siteNow;
        const rehearsal = air.status === 'fulfilled' && rehearsing(air.value, said, siteNow, this.liveSeenAt);
        const player = rehearsal ? { ...said, is_live:true } : said;   // for the picture only: siteLive below stays the website's word
        const offline = player?.is_live === false;
        if (!offline && air.status !== 'fulfilled') return;
        const stage = stageSelection(offline ? [] : air.value, player, this.now(), Number(this.siteOffset()) || 0);
        if (stage.conflict) {
          // Suppress a spurious Done / late grade for the superseded song.
          if (this.awaiting !== 'stale') { this._forget('stale'); this._emit(true); }
          return;
        }
        this.air = stage.row ? {id:stage.row.submission_id,activatedAt:ms(stage.row.activated_at)} : null;
        this.checkedAt = Math.floor(this.now()); this.checkedMono = this.mono();
        this.awaiting = 'ready';
        this.siteLive = live.value?.is_live === true;
        this.moments?.observe(this.siteLive);
        const selected = this.air?.id || player?.active_submission_id;
        this.player = okId(selected) && !offline ? playbackOf(player, selected, this.checkedAt,
          Number(this.siteOffset()) || 0, this.air?.activatedAt) : null;
        // A website play event may still be buffering on the paired desk.
        // Retain the confirmed artist and hold only that appearance's clock.
        if(this.player?.playing&&this.air&&this.playbackPending?.(hostId,selected,this.air.activatedAt)===true)
          this.player={...this.player,playing:false,progress:null};
        // A freshly reported player can lead the active-project update.
        // Never infer an activation time or grade from its progress.
        if (!this.air && this.player?.playing) this.air = {id:selected, activatedAt:NaN, playerOnly:true};
        if (!this.air) this.player = null;
        // A paused player may stop updating its row. Losing the fresh
        // position later is not a resume. Only the matched submission can
        // change this latch, which lives with the current airing.
        if (this.song && this.player && this.song.id === selected)
          this.song.playerPaused = !this.player.playing;
        this._resolve();
      }
      gen = this.gen;
      const song = this.song;
      if (!song) { this.stats.reads++; if (!ok) this.stats.failed++; return; }
      const id = encodeURIComponent(song.id);
      const needPlay = !this.play || !this.play.open || this.reads % PLAY_EVERY === 0;
      const jobs = [this._get(`project_hype?select=hype_bar&submission_id=eq.${id}&limit=1`).then((rows) => { if (gen === this.gen) this.bar = rows[0] ? Math.max(0, Math.floor(Number(rows[0].hype_bar) || 0)) : 0; }, fail)];
      if (needPlay) {
        const host = hostId ? '&host_id=eq.' + encodeURIComponent(hostId) : '';
        jobs.push(this._get(`hype_plays?select=id,host_id,start_bar,end_bar,started_at,ended_at&submission_id=eq.${id}${host}&order=started_at.desc&limit=1`).then((rows) => {
          if (gen !== this.gen) return;
          const p = rows[0] && (!hostId || rows[0].host_id === hostId) ? rows[0] : null;
          const airing = this.airings.get(song.id);
          // Older shows can activate an already-running play. Keep that
          // initial case, but a verified replay cannot inherit an old bar.
          if (p && airing?.replay && (p.id === airing.previousPlay || !(ms(p.started_at) >= airing.since))) {
            this.play = null;
            return;
          }
          if (p && airing) airing.play = p.id;
          this.play = p ? { key: `${p.id}:${p.start_bar}`, startBar: Math.max(0, Math.floor(Number(p.start_bar) || 0)), startedAt: ms(p.started_at), hostId: p.host_id || null,
            open: !p.ended_at } : null;
        }, fail));
      }
      if (!song.cover && song.coverTried < 3) {
        jobs.push(this._publicRow('submissions_public','id,title,album_artwork_url,attachment_urls',
          'artist_name_override,user_id',`&id=eq.${id}&limit=1`).then((rows) => {
          if (gen !== this.gen) return;
          song.coverTried = 3;                                     // answered: a song without a usable cover stays without
          const row = rows[0]?.id === song.id ? rows[0] : null;
          song.cover = coverOf(row, this.coverHosts);
          song.credit = publicLabel(row?.artist_name_override, 36);
          song.title = text(row?.title, 80) || song.title;
          this._stageName(song, gen, row?.user_id);                // its first message, with the title and the cover
        }, (e) => { song.coverTried++; fail(e); if (gen === this.gen) { song.ready = true; this._emit(true); } }));
      }
      if (!song.finished && this.reads % RADIO_EVERY === 0) {
        // 2.3.1: ADD TO AI RADIO for the song on air = its row appears, or stops being preview-only
        jobs.push(this._publicRow('radio_tracks','submission_id,preview_only,added_at',
          SAFE_NAMES ? 'genre' : 'artist_name,genre',`&submission_id=eq.${id}&limit=1`).then((rows) => {
          if (gen !== this.gen || song.finished) return;
          if (rows[0]?.submission_id === song.id && rows[0].preview_only === false) {
            song.artist = publicLabel(rows[0].artist_name, 36);
            song.genre = publicLabel(rows[0].genre, 40);
          }
          const inRadio = rows[0]?.submission_id === song.id && rows[0].preview_only !== true;
          // added during THIS airing (the button pressed in the song's first seconds, before the starting point was read)
          const addedNow = inRadio && Number.isFinite(song.since) && ms(rows[0].added_at) >= song.since;
          const before = song.radio;
          song.radio = inRadio;
          if (song.placedBefore === undefined) song.placedBefore = inRadio && !addedNow;   // was it public before this turn? (_lookPlaced)
          if (!song.playerOnly && inRadio && (before === false || (before === undefined && addedNow))) this._finish(song, 'radio');
        }, fail));
      }
      await Promise.all(jobs);
      if (gen !== this.gen) return;
      const from = this._gradeFrom(false);
      if (Number.isFinite(from.since) && this.reads % GRADE_EVERY === 0) {
        try {
          const g = await this._grade(song.id, from);
          if (gen === this.gen) { this.score = g?.score ?? null; this.grade = g?.word || null; }
        } catch (e) { fail(e); }
        if (gen !== this.gen) return;
      }
      this.stats.reads++;
      if (ok) this._took(); else this.stats.failed++;
    } catch (e) { fail(e); this.stats.failed++; }
    finally {
      this.polling = false;
      if (!this.stopped && scope !== this.scope) {
        if (this._reading() && !this.pollTimer) this._pollSoon(this.retryAfterMs || 0);
      } else if (!this.stopped) {
        if (ok) { this.fails = 0; this.retryAfterMs = 0; if (gen === this.gen && this.song) this.reads++; this._say('ok'); }
        else { this.fails++; this.retryAfterMs = retryAfter; this._say('fail'); }
        // the song changed while its reads were out: read the new one now; else at the usual pace
        if (this._reading()) this._pollSoon(gen !== this.gen && this.song && ok ? 0 : this.nextWaitMs());
        this._emit(false);
      }
    }
  }

  // a good read: this play's taps, as the site counts them
  _took() {
    const p = this.play;
    // A host can open another play of the same on-air submission without
    // reactivating the review. Only a completed read can start a new revision.
    const previous = this.playSample?.play;
    if (p?.open && (!previous?.open || previous.key !== p.key)) {
      this.playSerial++;
      // A new play of the same submission never inherits an old, expired
      // pause. A fresh paired player reading still takes precedence.
      if (previous && this.song) this.song.playerPaused = this.player?.playing === false;
    }
    this.playSample = { play: p, at: this.mono() };
    // No open play for this song yet (it only just went on air and the site has not opened its play, or the newest
    // play is an earlier, finished one): the bar is empty. The site's overlay shows a finished play's last value while
    // off air; the Mask must not wear an old play's rank.
    if (!p || !p.open || this.bar === null) { this.real = 0; this.shown = 0; return; }
    const real = Math.max(0, this.bar - p.startBar);
    if (this.shownKey !== p.key) {
      // A play this file has not shown yet. The overlay began at 0 when the play began and may have climbed one rank
      // per 15 s since: never start above that (a play that began long ago starts at its real value, as a freshly
      // opened overlay does).
      const elapsed = Number.isFinite(p.startedAt) ? Math.max(0, (this.now() + (Number(this.siteOffset()) || 0) - p.startedAt) / 1000) : 0;
      this.shown = Math.min(real, Math.floor(tapsAtRankPosition(elapsed * RANKS_PER_SECOND)));
      this.shownKey = p.key;
      this.lastTickAt = this.mono();                 // the climb counts on from this moment, not from the tick before it
    }
    this.real = real;
    if (this.shown > real) this.shown = real;
  }

  _say(what) {
    if (what === 'fail' && !this.said.has('fail')) { this.said.add('fail'); this.said.delete('ok'); this.log('warn', 'show feed: the site did not answer a read of the hype bar: trying again more slowly'); }
    else if (what === 'ok' && this.said.has('fail')) { this.said.delete('fail'); this.log('info', 'show feed: the site answers again'); }
  }
}

module.exports = { ShowFeed, HYPE_TIERS, MYTHIC_MIN, MYTHIC_STEP, RANKS_PER_SECOND, tierIndex, mythicMultiplier, rankPosition, tapsAtRankPosition, climb, hypeOf,
  GRADE_SCORE, LETTER_SCORE, GRADE_WORDS, gradeToScore, gradeWord, coverOf, playbackOf, stageSelection, createStampClock, rehearsing, POLL_MS, POLL_MAX_MS, KEEP_MS, LATE_GRADE_MS, FINISH_TRY_MS, FINISH_GRADE_MS, FINISH_SHOW_MS, IDLE_POLL_MS, AFTER_SHOW_MS, BETWEEN_SONGS_MS };
