'use strict';
// TikTok LIVE connection for one host, built on tiktok-live-connector 2.4.4 (the same library and the same
// reconnect rules as the T.O.S CREW show program, which has read real LIVE taps with it since 2026-09-19).
//
// Emits:
//   'state' { status, roomId, viewers, error, errorKind, retryAt, wrongOwner }
//            errorKind: timeout | error | rate-limit | blocked | not_found | wrong_room | offline
//            status: idle | connecting | live | offline | reconnecting | error
//   'like'  { count, total, at }   count = taps in this batch, total = the room's running like total (or NaN)
//   'gift'  { key, count, units, coins, giftId, name, imageUrl, userHandle, userName, at }
//            key = one combo (or one single gift); count = that combo's running total; units = new since the last frame
//   'roomChanged' roomId
//   Local only (2.1.2, for a VTuber on this PC, see vtuber-link.js; never sent to the site):
//   'giftEnd' { key, count, coins, giftId, name, userHandle, userName, at }
//            a combo finished (its end frame; count = the combo's final total) or a single gift arrived
//   'comment' { name, handle, userId, text, at }      'follow' / 'share' { name, handle, userId, at }
//   V8: every local event also carries `avatar` (the viewer's picture: an allowed https address or null, pictures.js);
//   'like', 'gift' and 'giftEnd' carry `userId` (TikTok's id as digits, or null); 'gift' and 'giftEnd' carry `handle`
//   (the real @id or null; `userHandle` falls back to the display name for the site). None of it goes to the site.
//
// Why these numbers (ported from tos crew live/server.js):
//   * a LIVE room that dropped: retry after 10 s;
//   * the room is not LIVE yet: check every offlinePollMs (30 s while the host's show is on, slower otherwise);
//   * other failures: back off 10 -> 20 -> 40 -> 80 -> 120 s, reset after a minute connected or once TikTok says
//     "not live" (a room that connects and drops at once keeps backing off, up to 40 s);
//   * a rate-limit answer is honoured: never retry before its retry-after (at least 60 s, at most 30 min);
//   * a connect that hangs is abandoned after 90 s (the sign server gets 20 s, TikTok's own calls one retry each);
//     an open socket with no data for 120 s is reconnected once, then left alone for 5 min so a quiet room can't
//     spin into a reconnect loop;
//   * TikTok keeps handing out a LIVE's room for a while after it ended: reconnecting to that same room within 15 min
//     only counts as LIVE once real LIVE data arrives; otherwise it is "not live", checked less and less often.
const EventEmitter = require('events');
const crypto = require('crypto');
const { isPreviewSignal } = require('./mochi-attendance');
const { usableTotal } = require('./batcher');
const { pickAvatar, cleanUid, TIKTOK_PICTURE_HOSTS, PictureStats } = require('./pictures');

const validId = (v) => v !== undefined && v !== null && String(v) !== '' && String(v) !== '0';
// TikTok identifiers routinely exceed Number.MAX_SAFE_INTEGER. Prefer the
// original decimal string. Never turn a rounded number or display name into
// a website identity or a second room's attendance key.
const roomFields = s => [s?.roomIdStr, s?.room_id_str, s?.roomId, s?.room_id];
const exactRoom = s => roomFields(s).map(cleanUid).find(Boolean) || null;
// The socket is scoped to one room. A missing protobuf field is normal, a
// conflicting ID is not. A rounded number cannot establish that scope.
const agreesWithRoom = (s, id) => {
  const fields = roomFields(s);
  // Some decoders expose both a rounded numeric alias and the original
  // string. Only a matching string on this record can disambiguate it.
  return fields.every(value => !validId(value) || cleanUid(value) === id ||
    (Number.isInteger(value) && !Number.isSafeInteger(value) && fields.includes(id)));
};
const ownerHandle = u => String(u?.unique_id || u?.uniqueId || u?.display_id || u?.displayId || '')
  .trim().replace(/^@/, '').toLowerCase();
const actorId = v => typeof v === 'string' && cleanUid(v) === v ? v : null;
const actorFields = u => [u?.userIdStr,u?.user_id_str,u?.idStr,u?.id_str,u?.userId,u?.user_id,u?.id];
function viewerId(u) {
  // A nickname, user handle or rounded JS number is never a candidate.
  // Skip ambiguous envelopes rather than crediting either of two people.
  const ids = actorFields(u).map(actorId).filter(Boolean);
  return ids.length && ids.every(id => id === ids[0]) ? ids[0] : null;
}
const sha = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 24);
// Cut a string to at most n UTF-16 units WITHOUT splitting an emoji: a lone surrogate makes the site's database
// reject the whole push. Control characters are dropped too.
function clip(str, n) {
  const chars = Array.from(String(str || '').replace(/[\u0000-\u001f\u007f]/g, '').trim());
  let out = '';
  for (const c of chars) {
    if (c.length === 1 && c >= '\uD800' && c <= '\uDFFF') continue;   // a lone surrogate straight from TikTok
    if (out.length + c.length > n) break;
    out += c;
  }
  return out;
}

const RETRY_BACKOFF_MS = [10000, 20000, 40000, 80000, 120000];
const RATE_LIMIT_MIN_MS = 60000;
const RATE_LIMIT_MAX_MS = 30 * 60000;
const CONNECTING_TIMEOUT_MS = 90000;
const SILENT_SOCKET_MS = 120000;
const FORCED_RECONNECT_GAP_MS = 300000;
const WATCHDOG_EVERY_MS = 5000;
const QUICK_BACK_MS = 3000, QUICK_GAP_MS = 5 * 60000;   // Dec 25: a LIVE that was healthy for a minute and drops: one try after 3 s, at most once in 5 min; then as ever
const STABLE_MS = 60000;               // connected this long = healthy: the error backoff starts over
const UNSTABLE_DROP_MAX_MS = 40000;    // a room that keeps dropping right after connecting: back off, but not for long
const ENDED_ROOM_MS = 15 * 60000;      // how long TikTok may still offer a LIVE's room after it ended
const PROBATION_MS = 20000;            // an ended room has this long to show real LIVE data
const OFFLINE_POLL_MAX_MS = 300000;
// Finding the LIVE's room ID ("lookup") is what TikTok blocks or rate-limits per network. When it refuses, back off
// 30 s -> 1 -> 2 -> 5 min (with jitter, so many PCs don't retry in step), and remember the failure across restarts:
// restarting the app must not retry at once (restarts and fast retries are what get a network blocked).
const BLOCKED_BACKOFF_MS = [30000, 60000, 120000, 300000];
const NOT_FOUND_RETRY_MS = 300000;     // TikTok says the account doesn't exist: check rarely
const RESTART_HOLD_MS = 120000;        // no lookup within 2 min of the last refused one, even after a restart
const ROOM_CACHE_MS = 12 * 3600000;    // a LIVE's room ID is reused (no lookup) for reconnects during that LIVE
const LOOKUP_KEY = 'tiktokLookupFail', CACHE_KEY = 'tiktokRoomCache', MANUAL_KEY = 'tiktokManualRoom';

// Why "Failed to retrieve Room ID from all sources" happened. The connector tries the LIVE page, TikTok's API and the
// Euler sign server, and attaches each source's error:
//   not_found = TikTok's API says the account doesn't exist (wrong or changed username, banned account);
//   offline   = the account exists but has no LIVE room right now (it simply isn't LIVE);
//   blocked   = captcha / blocked page / HTTP 403-429 / timeouts: TikTok is refusing lookups from this network.
// No internet on this computer: every source failed before it reached a server. That is not TikTok refusing.
const NO_NET = /ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH|EADDRNOTAVAIL/i;
const NO_NET_RETRY_MS = 10000;
function noInternet(e) {
  const subs = (e && e.config && Array.isArray(e.config.requestErrs)) ? e.config.requestErrs : [];
  return (subs.length ? subs : [e]).every((x) => NO_NET.test(`${(x && x.code) || ''} ${(x && x.message) || x}`));
}
function classifyLookup(e) {
  const subs = (e && e.config && Array.isArray(e.config.requestErrs)) ? e.config.requestErrs : [];
  const msg = String((e && e.message) || e);
  if (!subs.length && !/Room ID from all sources/i.test(msg)) return null;
  const text = subs.map((x) => String((x && x.message) || x)).join(' | ') || msg;
  if (/user_not_found|19881007/i.test(text)) return 'not_found';
  if (/Failed to extract Room ID from (HTML|API)/i.test(text)) return 'offline';
  return 'blocked';
}

// A pasted LIVE link or room ID -> { roomId } | { shortLink } | { error }. `handle` is the @name in a full link, if any.
function parseRoomInput(text) {
  const s = String(text || '').trim();
  if (!s) return { error: 'empty' };
  if (/^\d{15,22}$/.test(s)) return { roomId: s };
  let url;
  try { url = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return { error: 'not_a_link' }; }
  if (!/(^|\.)tiktok\.com$/i.test(url.hostname)) return { error: 'not_tiktok' };
  const handle = (url.pathname.match(/\/@([A-Za-z0-9._]{2,24})/) || [])[1] || null;
  const room = url.searchParams.get('room_id') || url.searchParams.get('roomId') || (url.pathname.match(/\/live\/(\d{15,22})/) || [])[1];
  if (room && /^\d{15,22}$/.test(room)) return { roomId: room, handle: handle && handle.toLowerCase() };
  if (/^(vm|vt)\.tiktok\.com$/i.test(url.hostname) || /^\/t\//.test(url.pathname)) return { shortLink: url.toString() };
  return { error: 'no_room_id', handle: handle && handle.toLowerCase() };
}

// A TikTok LIVE page -> its room data ({ user, liveRoom }), or throws why not. TikTok answers networks it distrusts with
// a short bot-check page ("Please wait...", _wafchallengeid) instead of the LIVE page: that is 'waf', not a layout change.
function roomFromPageHtml(html) {
  const text = String(html || '');
  const fail = (code, message) => { const e = new Error(message); e.code = code; throw e; };
  const scripts = [];
  for (const id of ['SIGI_STATE', '__UNIVERSAL_DATA_FOR_REHYDRATION__']) {
    const m = text.match(new RegExp(`<script id="${id}"[^>]*>([\\s\\S]*?)</script>`));
    if (m) scripts.push(m[1]);
  }
  if (!scripts.length) {
    if (/_wafchallengeid|waf-aiso|Please wait\.\.\./i.test(text)) fail('waf', `TikTok sent its bot check instead of the LIVE page (${text.length} bytes)`);
    if (/captcha|verify to continue/i.test(text)) fail('waf', 'TikTok sent a captcha instead of the LIVE page');
    fail('no_room_data', `the LIVE page has no room data (${text.length} bytes, layout changed?)`);
  }
  for (const raw of scripts) {
    let json;
    try { json = JSON.parse(raw); } catch { continue; }
    const found = findRoomData(json, 0);
    if (found) return found;
  }
  return fail('no_room_data', 'the LIVE page has no LiveRoom data (layout changed?)');
}

// SIGI_STATE.LiveRoom.liveRoomUserInfo today; anywhere else a { liveRoom } or { liveRoomUserInfo } object sits if the
// layout moves (depth-limited).
function findRoomData(o, depth) {
  if (!o || typeof o !== 'object' || depth > 6) return null;
  if (o.LiveRoom && o.LiveRoom.liveRoomUserInfo) return o.LiveRoom.liveRoomUserInfo;
  if (o.liveRoomUserInfo && typeof o.liveRoomUserInfo === 'object') return o.liveRoomUserInfo;
  if (o.liveRoom && typeof o.liveRoom === 'object' && (o.liveRoom.streamData || o.user)) return o;
  for (const v of Object.values(o)) { const f = findRoomData(v, depth + 1); if (f) return f; }
  return null;
}

function loadConnector() {
  // Lazy so tests can inject a fake without loading the real library.
  // Not a bare require: Electron's main process ignores NODE_PATH (see core/modules.js).
  const L = require('./modules').thirdParty('tiktok-live-connector');
  // The sign-server call has no timeout of its own: a stuck one used to hold the whole connect until our cutoff.
  // Set before the first connection creates (and caches) its client.
  try { if (L.SignConfig && L.SignConfig.baseOptions && !L.SignConfig.cachedInstance) L.SignConfig.baseOptions.timeout = 20000; } catch {}
  return L;
}

class TikTokLink extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.lib = opts.lib || null;                 // { TikTokLiveConnection, WebcastEvent, ControlEvent, UserOfflineError, SignatureRateLimitError }
    this.log = opts.log || (() => {});
    this.now = opts.now || (() => Date.now());                       // wall clock: only for retryAt display
    this.mono = opts.mono || opts.now || (() => performance.now());  // steady clock for every interval check
    this.setTimeout = opts.setTimeout || setTimeout;
    this.clearTimeout = opts.clearTimeout || clearTimeout;
    this.setInterval = opts.setInterval || setInterval;
    this.clearInterval = opts.clearInterval || clearInterval;
    this.signApiKey = opts.signApiKey || null;
    // Small key/value store that survives restarts (the app's settings file): refused lookups, the room cache and
    // a pasted room. Tests pass a plain object.
    // A settings file that can't be written for a moment (Windows lock, full disk) never stops the connection.
    const saved = opts.persist || { get: () => undefined, set: () => {} };
    this.persist = { get: (k) => saved.get(k), set: (k, v) => { try { saved.set(k, v); } catch (e) { this.log('warn', `the settings could not be saved: ${(e && e.message) || e}`); } } };
    this.random = opts.random || Math.random;
    this.lookupStep = 0;                     // position in BLOCKED_BACKOFF_MS
    this.roomSource = null;                  // 'manual' | 'cache' | null: where the current attempt's room ID came from
    this.username = null;
    this.offlinePollMs = 30000;
    this.conn = null;
    this.generation = 0;
    this.retryStep = 0;
    this.reconnectTimer = null;
    this.connectStartedAt = 0;
    this.lastFrameAt = 0;
    this.lastForcedReconnectAt = -Infinity;   // the steady clock starts near 0: 0 would block the first 5 minutes
    this.upSince = 0;                         // when the current connection came up (steady clock)
    this.endedRoom = null;                    // { id, at } the LIVE TikTok last said ended
    this.endedHits = 0;                       // times in a row TikTok handed that ended room out again
    this.probation = null;                    // { roomId, until } connected to that room, waiting for LIVE data
    this.watchdog = null;
    this.state = { status: 'idle', roomId: null, viewers: 0, error: null, errorKind: null, retryAt: null, wrongOwner: null };
    this.pictures = new PictureStats();   // V8: which picture-server families this LIVE's viewers use (family names only)
    this.giftStreaks = new Map();   // combo base key -> { seq, last, ended, at }
    this.viewerFrames = new Map();
    this.likeTotal = 0;             // largest room like total passed on in this room
    this.giftMsgs = new Map();      // msgId of single gifts already seen -> at
    this.skips = {};                // "kind: why" -> how many real frames intake refused (see _skipped)
  }

  get running() { return !!this.username; }

  setOfflinePoll(ms) { this.offlinePollMs = Math.max(10000, Number(ms) || 30000); }

  start(username) {
    const u = String(username || '').trim().replace(/^@/, '').toLowerCase();
    if (!u) return this.stop();
    if (u === this.username && this.state.status !== 'idle') return;   // already on it
    this.stop();
    this.username = u;
    this.retryStep = 0;
    if (!this.watchdog) this.watchdog = this.setInterval(() => this._tick(), WATCHDOG_EVERY_MS);
    // A lookup TikTok refused shortly before (this run or before a restart): wait out the hold instead of asking again.
    const f = this.persist.get(LOOKUP_KEY);
    if (f && f.username === u && Number(f.at) > 0) {
      const age = this.now() - Number(f.at);
      if (age < 30 * 60000) this.lookupStep = Math.min(Number(f.step) || 0, BLOCKED_BACKOFF_MS.length - 1);
      const holdUntil = Math.max(Number(f.at) + RESTART_HOLD_MS, Number(f.retryAt) || 0);
      if (['blocked', 'not_found', 'rate-limit'].includes(f.kind) && holdUntil > this.now()) {
        const ms = holdUntil - this.now();
        this.reconnectTimer = this.setTimeout(() => this._connect(), ms);
        this._setState({ status: 'error', roomId: null, viewers: 0, error: this._kindText(f.kind), errorKind: f.kind, retryAt: holdUntil });
        this.log('info', `last TikTok lookup was refused ${Math.round(age / 1000)} s ago (${f.kind}): waiting ${Math.round(ms / 1000)} s before asking again`);
        return;
      }
    }
    this._connect();
  }

  // Short status text for the site's dashboard (last_error); the window words these itself.
  _kindText(kind) {
    if (kind === 'blocked') return 'TikTok is blocking LIVE lookups from this network (room_id_blocked)';
    if (kind === 'not_found') return `TikTok can't find @${this.username} (tiktok_user_not_found)`;
    if (kind === 'rate-limit') return 'TikTok asked LIVE Link to slow down (rate_limited)';
    if (kind === 'wrong_room') return 'TikTok did not confirm this LIVE belongs to the verified host (manual_room_rejected)';
    return null;
  }

  // ---------------------------------------------------------------- room cache + a pasted room
  _cachedRoom() {
    const c = this.persist.get(CACHE_KEY);
    const id = exactRoom(c);
    return id && c.username === this.username && id.length >= 6 && this.now() - Number(c.at) < ROOM_CACHE_MS ? id : null;
  }
  _clearCache(roomId) {
    const c = this.persist.get(CACHE_KEY);
    if (c && (!roomId || String(c.roomId) === String(roomId))) this.persist.set(CACHE_KEY, null);
  }
  manualRoom() {
    const m = this.persist.get(MANUAL_KEY);
    const id = exactRoom(m);
    return id && m.username === this.username && id.length >= 6 ? id : null;
  }
  // The host pasted their LIVE (room ID): skip the lookup with it until that LIVE ends. null clears it.
  setManualRoom(roomId) {
    this.persist.set(MANUAL_KEY, roomId && this.username ? { username: this.username, roomId: String(roomId), at: this.now() } : null);
    if (roomId && this.username) {
      this.lookupStep = 0;
      this.persist.set(LOOKUP_KEY, null);
      const st = this.state.status;
      if (st !== 'live') this._connect();                          // a waiting or failing link tries it right away
    }
  }

  // Ends the link with NO auto-reconnect. Bumping the generation mutes every callback of the old connection,
  // including its DISCONNECTED handler and a connect() still in flight.
  stop() {
    this.viewerFrames.clear();
    this.likeTotal = 0;
    this.generation++;
    this.username = null;
    this.connectStartedAt = 0;
    this.upSince = 0;
    this.probation = null;
    this.clearTimeout(this.reconnectTimer); this.reconnectTimer = null;
    if (this.watchdog) { this.clearInterval(this.watchdog); this.watchdog = null; }
    this._dropConnection();
    this._setState({ status: 'idle', roomId: null, viewers: 0, error: null, errorKind: null, retryAt: null, wrongOwner: null });
  }

  // Try now (the UI's "Reconnect" button). Never tears down a healthy or in-progress connection, and never
  // jumps a rate-limit wait (each attempt costs a request on the free sign server).
  retryNow() {
    if (!this.username) return;
    const st = this.state.status;
    if (st === 'live' || st === 'connecting' || st === 'reconnecting') return;
    if (this._holding()) return;
    this._connect();
  }

  // A rate-limit or a refused lookup is being waited out (each extra attempt makes TikTok's block last longer).
  _holding() {
    return ['rate-limit', 'blocked'].includes(this.state.errorKind) && this.state.retryAt > this.now();
  }

  // The computer woke from sleep (or was unlocked). A socket that slept through it is usually dead, and the next
  // scheduled check can be minutes away, so look now. After an unlock (no sleep) a LIVE socket that still gets data is
  // left alone. A rate-limit wait is still honoured.
  wake(fromSleep = true) {
    if (!this.username) return;
    if (this._holding()) return;
    const st = this.state.status;
    if (st === 'live' && !fromSleep && this.mono() - this.lastFrameAt < 30000) return;
    this.log('info', `${fromSleep ? 'woke from sleep' : 'screen unlocked'}: checking TikTok now (was ${st})`);
    this._connect();
  }

  _dropConnection() {
    if (!this.conn) return;
    const old = this.conn; this.conn = null;
    try { old.removeAllListeners(); } catch {}
    try { old.on && old.on('error', () => {}); } catch {}
    try { const p = old.disconnect(); if (p && typeof p.catch === 'function') p.catch(() => {}); } catch {}
  }

  // One TikTok gift frame -> what to credit. Learned from the T.O.S show program's live gift handling:
  //  * combo gifts (type 1, or combo:true even with type 0) arrive as running frames x1, x2, x3... and one end frame;
  //    each frame credits only what's new, and the site keeps the highest count per combo, so retries, repeats and
  //    app restarts can never count a combo twice;
  //  * a lower count after an end (or after a quiet gap) is a NEW combo that reused the group id;
  //  * gifts sent to another host (multi-guest, battles) and gifts with no coin price are skipped.
  _gift(d) {
    if (!d) return null;
    const gift = d.gift || d.giftDetails || {};
    const name = clip(gift.name || gift.giftName || d.giftName, 60) || 'Gift';
    const coins = Math.floor(Number(gift.diamondCount || d.diamondCount || 0));
    if (!(coins > 0)) { this.log('info', `skipped gift "${name}" with no coin price`); return null; }
    const toName = ownerHandle(d.toUser);
    if (toName && this.username && toName !== this.username) { this.log('info', `skipped a gift to @${toName} (not this LIVE's host)`); return null; }
    const u = d.user || {};
    // The site refuses an empty handle, so fall back to the nickname, then a neutral word.
    const rawHandle = clip(String(u.displayId || u.uniqueId || '').replace(/^@/, ''), 60);
    const userName = clip(u.nickname || rawHandle, 80) || 'Someone';
    const userHandle = rawHandle || clip(userName, 60) || 'viewer';
    const userId = String(u.userId || u.id || userHandle);
    // Pictures stay on this PC. The room check-in adapter can send an exact
    // viewer ID separately from the ordinary gift push.
    const who = this._safePicture(u);
    const rawGiftId = validId(d.giftId) ? String(d.giftId) : String(gift.id || '');
    const giftId = /^\d{1,24}$/.test(rawGiftId) ? rawGiftId : '0';
    const count = Math.max(1, Math.floor(Number(d.repeatCount) || 1));
    // The site refuses out-of-range values (and the whole batch with them): skip, don't send.
    if (coins > 50000 || count > 100000) { this.log('warn', `skipped an out-of-range gift "${name}" (${coins} coins x${count})`); return null; }
    const img = gift.image || gift.icon || {};
    const imageUrl = Array.isArray(img.urlList) ? (img.urlList.find((x) => /^https:\/\//.test(x) && x.length <= 500) || null) : null;
    const now = this.mono();
    this._pruneGifts(now);
    let key, units;
    if (Number(gift.type) === 1 || gift.combo === true) {
      const hasGroup = validId(d.groupId);
      const base = sha([this.state.roomId || '', userId, rawGiftId, hasGroup ? String(d.groupId) : '']);
      const s = this.giftStreaks.get(base) || { seq: 0, last: 0, ended: false, at: now };
      const endFrame = Number(d.repeatEnd) === 1;
      // 2.1.2 (local only): note the combo's end with its final total, for the 'giftEnd' event. Crediting is unchanged.
      const noteEnd = () => { this._giftEnd = { key: `c:${base}:${s.seq}`, count: s.last, coins, giftId, name, userHandle, userName, handle: rawHandle || null, userId: who.uid, avatar: who.avatar, at: this.now() }; };
      if (hasGroup) {
        // Real groupIds are unique per combo (millisecond stamps; 0 reuses in 124 real frames): a count at or below
        // what we have is a stale or repeated frame, never a new combo. The end frame usually repeats the last count.
        if (count <= s.last) { if (endFrame) { if (!s.ended) noteEnd(); s.ended = true; s.at = now; this.giftStreaks.set(base, s); } return null; }
      } else if (s.ended) {
        if (count === s.last) return null;                          // the same end frame again
        if (count < s.last) { s.seq += 1; s.last = 0; }             // no group id: a lower count after an end = new combo
        s.ended = false;
      } else if (count <= s.last) {
        if (count === s.last && endFrame) { noteEnd(); s.ended = true; s.at = now; this.giftStreaks.set(base, s); return null; }
        if (count < s.last && now - s.at > 3000) { s.seq += 1; s.last = 0; }   // no group id and the end never came
        else return null;                                           // a stale or repeated frame
      }
      units = count - s.last;
      s.last = count; s.ended = Number(d.repeatEnd) === 1; s.at = now;
      this.giftStreaks.set(base, s);
      key = `c:${base}:${s.seq}`;
      if (s.ended) noteEnd();
    } else {
      const msgId = String((d.common && d.common.msgId) || d.logId || d.orderId || '');
      if (validId(msgId) && /^[A-Za-z0-9_.-]{1,100}$/.test(msgId)) {
        if (this.giftMsgs.has(msgId)) return null;                  // the same message delivered twice
        this.giftMsgs.set(msgId, now);
        key = msgId.length >= 6 ? `m:${msgId}` : `m:${sha(['msg', this.state.roomId || '', msgId])}`;   // keys are 8+ chars
      } else {
        key = `m:${sha([this.state.roomId || '', userId, rawGiftId, this.now(), Math.random()])}`;
      }
      units = count;
      this._giftEnd = { key, count, coins, giftId, name, userHandle, userName, handle: rawHandle || null, userId: who.uid, avatar: who.avatar, at: this.now() };   // a single gift is its own end
    }
    return { key, count, units, coins, giftId, name, imageUrl, userHandle, userName, handle: rawHandle || null, userId: who.uid, avatar: who.avatar, at: this.now() };
  }

  // Who sent the comment, follow or share. The appearance and attendance
  // adapters take only the exact actor ID from this envelope.
  _viewer(d) {
    const u = (d && d.user) || {};
    const handle = clip(String(u.displayId || u.uniqueId || '').replace(/^@/, ''), 60) || null;
    const name = clip(u.nickname || '', 80) || handle || 'Someone';
    // A display handle, even a numeric one, is never proof of an account link.
    const userId = viewerId(u);
    return { name, handle, userId, avatar: this._safePicture(u).avatar };
  }

  // V8, local only: a viewer's TikTok id (digits, or null) and profile picture (an allowed https address, or null; see
  // pictures.js). Never throws: a strange user object gives nulls.
  _safePicture(u) {
    const uid=viewerId(u);
    try { return { uid, avatar: pickAvatar(u, TIKTOK_PICTURE_HOSTS, this.pictures) }; }
    catch { return { uid, avatar: null }; }
  }

  // A local-only event (for vtuber-link.js). A listener that throws must never break the TikTok feed, the gifts or the
  // likes: it is caught here and logged without the event's contents.
  _emitLocal(event, data) {
    try { this.emit(event, data); } catch (e) { this.log('warn', `local ${event} listener failed (${(e && e.name) || 'error'})`); }
  }

  // Runs a local-only handler. A malformed TikTok payload that makes it throw is skipped; the log says so once per kind,
  // with the error's type only (never the payload, a name or a comment).
  _safeLocal(kind, fn) {
    try { fn(); } catch (e) {
      if (!this._localSkipped) this._localSkipped = new Set();
      if (!this._localSkipped.has(kind)) { this._localSkipped.add(kind); this.log('warn', `skipped a malformed TikTok ${kind} message (${(e && e.name) || 'error'})`); }
    }
  }

  // Intake refused a frame for a reason the host cannot see (a test flag, another room, two ids that disagree, no
  // exact id). Count it and say so at the 1st, 10th, 100th... so a show where viewers go unrecognised explains itself.
  // Only the reason and a count are kept or logged: never an id, a name or a comment. Always returns false.
  _skipped(kind, why) {
    const key = `${kind}: ${why}`, n = this.skips[key] = (this.skips[key] || 0) + 1;
    if (/^10*$/.test(String(n))) this.log('info', `skipped a TikTok ${kind}: ${why} (${n} so far)`);
    return false;
  }

  // Keep only exact message IDs. Chat text, tap totals and names are never
  // identity keys. A socket reconnect in this same room keeps the window.
  _replayed(kind,d) {
    const msg=actorId(d?.common?.msgId),uid=viewerId(d?.user);
    if(!msg||!uid)return false;
    const key=kind+':'+uid+':'+msg,now=this.mono();
    if(now-this.viewerFrames.get(key)<120000)return true;
    this.viewerFrames.delete(key);this.viewerFrames.set(key,now);
    if(this.viewerFrames.size>8192)this.viewerFrames.delete(this.viewerFrames.keys().next().value);
    return false;
  }

  _pruneGifts(now) {
    if (this.giftStreaks.size > 3000) for (const [k, v] of this.giftStreaks) if (now - v.at > 600000) this.giftStreaks.delete(k);
    if (this.giftMsgs.size > 3000) for (const [k, at] of this.giftMsgs) if (now - at > 600000) this.giftMsgs.delete(k);
  }

  _setState(patch) {
    this.state = { ...this.state, ...patch };
    // Only a genuinely different room counts as a new session (a reconnect to the same room keeps its totals).
    if (this.state.roomId && this.state.roomId !== this.lastRoomId) {
      this.viewerFrames.clear();
      this.likeTotal = 0;
      this.lastRoomId = this.state.roomId;
      this.presentSeen = null;
      this.emit('roomChanged', this.state.roomId);
    }
    this.emit('state', { ...this.state });
  }

  _nextBackoff() { return RETRY_BACKOFF_MS[Math.min(this.retryStep++, RETRY_BACKOFF_MS.length - 1)]; }

  _schedule(ms) {
    this.clearTimeout(this.reconnectTimer);
    const at = this.now() + ms;
    this.reconnectTimer = this.setTimeout(() => this._connect(), ms);
    return at;
  }

  // Why a connect attempt failed, and how long to wait before the next one.
  _classify(e) {
    const L = this.lib || {};
    const msg = String((e && e.message) || e);
    if (e && e.timeout) return { kind: 'timeout', ms: this._nextBackoff() };
    if ((L.UserOfflineError && e instanceof L.UserOfflineError) || /isn'?t online|is not online|user is offline/i.test(msg)) {
      this.retryStep = 0;
      return { kind: 'offline', ms: this.offlinePollMs };
    }
    // tiktok-live-connector 2.4.4 builds SignatureRateLimitError from the 429 response BODY, so reading its
    // retry-after header can itself throw a TypeError that mentions 'retry-after'. Both mean "slow down".
    if ((L.SignatureRateLimitError && e instanceof L.SignatureRateLimitError) || (e && e.reason === 'Rate Limited') || /rate.?limit|too many connections|retry-after|\b429\b/i.test(msg)) {
      let wait = Number(e && e.retryAfter) > 0 ? Number(e.retryAfter) : 0;
      const reset = Number(e && e.resetTime);
      if (reset > this.now()) wait = Math.max(wait, reset - this.now());
      return { kind: 'rate-limit', ms: Math.min(RATE_LIMIT_MAX_MS, Math.max(wait, RATE_LIMIT_MIN_MS, this._nextBackoff())) };
    }
    return { kind: 'error', ms: this._nextBackoff() };
  }

  _jitter(ms) { return Math.round(ms * (0.8 + 0.4 * this.random())); }   // +-20%

  _failed(e, source = null) {
    let msg = String((e && e.message) || e).slice(0, 500);   // sign-server errors can carry a whole HTML page
    const noNet = noInternet(e);
    const lookup = noNet ? null : classifyLookup(e);
    if (lookup) {
      const subs = (e.config && e.config.requestErrs || []).map((x) => String((x && x.message) || x).slice(0, 160)).join(' | ');
      if (subs) msg = `${msg} [${subs}]`.slice(0, 500);
    }
    // A remembered room ID that no longer works (that LIVE ended, or TikTok won't open it): forget it and look the room
    // up again right away. A pasted room whose LIVE ended is dropped too.
    if (source === 'cache' && !noNet) { this._clearCache(); this.log('info', `the remembered room no longer works (${msg.slice(0, 120)}); looking it up again`); this._schedule(1000); return; }
    let f;
    if (lookup === 'offline') { this.retryStep = 0; this.lookupStep = 0; f = { kind: 'offline', ms: this.offlinePollMs }; }
    else if (lookup === 'blocked') {
      f = { kind: 'blocked', ms: this._jitter(BLOCKED_BACKOFF_MS[Math.min(this.lookupStep, BLOCKED_BACKOFF_MS.length - 1)]) };
      this.lookupStep++;
    } else if (lookup === 'not_found') f = { kind: 'not_found', ms: this._jitter(NOT_FOUND_RETRY_MS) };
    else if (noNet && (source === 'cache' || e.config)) f = { kind: 'error', ms: NO_NET_RETRY_MS };
    else f = this._classify(e);
    if (f.kind === 'offline' && source === 'manual') { this.persist.set(MANUAL_KEY, null); this.log('info', 'the pasted LIVE has ended; it is cleared'); }
    this.connectStartedAt = 0;
    const retryAt = this._schedule(f.ms);
    const human = this._kindText(f.kind);
    if (['blocked', 'not_found', 'rate-limit'].includes(f.kind)) {
      this.persist.set(LOOKUP_KEY, { username: this.username, at: this.now(), kind: f.kind, step: this.lookupStep, retryAt });
    } else if (f.kind === 'offline' && this.persist.get(LOOKUP_KEY)) this.persist.set(LOOKUP_KEY, null);   // no settings write every poll
    // A failed discovery retry is not proof that the preceding LIVE ended.
    // Keep its ID only as a paused scope. No events or submissions are
    // accepted again until the socket confirms the actual room.
    const retained = ['timeout','rate-limit','blocked','error'].includes(f.kind) ? this.state.roomId : null;
    this._setState({ status: f.kind === 'offline' ? 'offline' : 'error', roomId: retained, viewers: 0, error: f.kind === 'offline' ? null : (human || msg), errorKind: f.kind, retryAt });
    this.log(f.kind === 'offline' ? 'info' : 'warn', `TikTok connect: ${f.kind}${f.kind === 'offline' ? '' : ' - ' + msg}; next try in ${Math.round(f.ms / 1000)} s`);
  }

  async _connect() {
    if (!this.username) return;
    if (!this.lib) this.lib = loadConnector();
    const L = this.lib;
    const generation = ++this.generation;
    this.streamEnded = false;
    this.probation = null;
    this.upSince = 0;
    this.clearTimeout(this.reconnectTimer); this.reconnectTimer = null;
    this._dropConnection();
    this.lastFrameAt = this.mono();
    this.connectStartedAt = this.mono();
    // Skip the lookup TikTok rate-limits when the room is already known: a pasted room, or this LIVE's room from the
    // last connection (a reconnect after a drop then needs no lookup at all).
    const manual = this.manualRoom(), cached = manual ? null : this._cachedRoom();
    let requested = manual || cached || undefined;
    let source = manual ? 'manual' : cached ? 'cache' : null;   // 'euler' = a room the sign server found (not checked live)
    this.roomSource = source;
    this._setState({ status: this.state.status === 'live' ? 'reconnecting' : 'connecting', error: null, errorKind: null, retryAt: null, wrongOwner: null });

    const conn = new L.TikTokLiveConnection(this.username, {
      // Never replay the backlog TikTok hands over on connect: those likes happened before we were listening.
      processInitialData: false,
      enableExtendedGiftInfo: false,
      fetchRoomInfoOnConnect: true,
      // got retries each TikTok call twice by default (10 s each): one retry keeps a connect inside our cutoff.
      webClientOptions: { retry: { limit: 1 } },
      ...(this.signApiKey ? { signApiKey: this.signApiKey } : {}),
    });
    this.conn = conn;
    const on = (event, cb) => { if (event) conn.on(event, (...a) => { if (generation === this.generation) cb(...a); }); };
    const C = L.ControlEvent || {}, W = L.WebcastEvent || {};
    // Live socket messages can clear room probation. processInitialData is
    // off, so none of these callbacks can replay the signer's chat history.
    const confirm = () => { if (this.probation) this._confirmRoom(); };
    const matchesRoom = d => {
      // Normalization removes source flags. Reject marked test frames before actor or gift extraction.
      if (isPreviewSignal(d) || isPreviewSignal(d?.common)) return this._skipped('frame','marked as a test');
      const expected=this.probation?.roomId || this.state.roomId;
      if (!expected || this.streamEnded || !(this.probation || this.state.status==='live')) return false;
      return (agreesWithRoom(d?.common,expected) && agreesWithRoom(d,expected)) || this._skipped('frame','another room id');
    };

    on(C.WEBSOCKET_DATA, () => { this.lastFrameAt = this.mono(); });
    on(C.CONNECTED, (s) => {
      this.lastFrameAt = this.mono();
      this.connectStartedAt = 0;
      const info = [conn.roomInfo,s?.roomInfo].filter(Boolean);
      const records = info.flatMap(ri => [ri.data,ri]).filter(Boolean);
      const roomId = exactRoom(s) || exactRoom(conn) || records.map(ri=>cleanUid(ri.id_str)).find(Boolean);
      if (!roomId) {
        this.generation++;
        this._dropConnection();
        this._failed(new Error('TikTok did not provide an exact LIVE room ID'), source);
        return;
      }
      const owners = records.map(ri=>ownerHandle(ri.owner)).filter(Boolean);
      const foreign = owners.find(name=>name!==this.username);
      const conflict = (requested && requested!==roomId) || !agreesWithRoom(s,roomId) || !agreesWithRoom(conn,roomId) ||
        records.some(ri=>(validId(ri.id_str) && cleanUid(ri.id_str)!==roomId) || !agreesWithRoom(ri,roomId));
      // Pasted rooms require a positive match. A conflicting owner is unsafe
      // even on a remembered or automatically discovered room.
      if (conflict || foreign || (source === 'manual' && !owners.length)) {
        if (source === 'cache') this._clearCache();
        this._rejectRoom(foreign);
        return;
      }
      if (source === 'cache' || source === 'euler') {
        // A room nobody confirmed is LIVE right now: a remembered one (its LIVE may have ended while LIVE Link wasn't
        // watching) or one only the sign server knew. TikTok opens dead and even made-up room IDs without an error,
        // so it counts as LIVE only once real LIVE data arrives. A dead remembered room is forgotten and looked up
        // fresh; a dead sign-server room means "not LIVE".
        this.probation = { roomId, until: this.mono() + PROBATION_MS, fromCache: source === 'cache' };
        this.log('info', `opened ${source === 'cache' ? 'the remembered' : "the sign server's"} room ${roomId}; waiting for LIVE data`);
        return;
      }
      const E = this.endedRoom;
      if (roomId && E && E.id === roomId && this.mono() - E.at < ENDED_ROOM_MS) {
        // The LIVE that just ended, handed out again: stay "connecting" until real LIVE data shows it is back.
        this.probation = { roomId, until: this.mono() + PROBATION_MS };
        this.log('info', `TikTok offered @${this.username}'s ended LIVE again (room ${roomId}); waiting for LIVE data`);
        return;
      }
      this._goLive(roomId);
    });
    on(C.DISCONNECTED, () => {
      const wasProbation = !!this.probation;
      if (wasProbation && this.probation.fromCache && !this.streamEnded) { this._cacheFailed('it closed before any LIVE data'); return; }
      if (this.streamEnded || wasProbation) {
        this.streamEnded = false;
        this._notLive(wasProbation ? 'the ended LIVE closed again' : null);
        return;
      }
      const stable = this.upSince && this.mono() - this.upSince >= STABLE_MS;
      // A dropped live socket must not announce itself again while its
      // replacement is waiting to connect. Preserve opening errors for the
      // connect() catch below when the attempt never made it to LIVE.
      if (this.state.status === 'live') {
        this.generation++;
        this._dropConnection();
      }
      this.upSince = 0;
      let ms;
      const quick = stable && !(this.mono() - this.quickAt < QUICK_GAP_MS);
      if (quick) { this.quickAt = this.mono(); this.retryStep = 0; ms = QUICK_BACK_MS; }   // its room is known, so this is one connect and no lookup
      else if (stable) { this.retryStep = 1; ms = RETRY_BACKOFF_MS[0]; }   // a real drop of a LIVE room: 10 s, then the normal backoff
      else ms = Math.min(UNSTABLE_DROP_MAX_MS, this._nextBackoff());  // it keeps dropping right after connecting
      const retryAt = this._schedule(ms);
      this._setState({ status: 'reconnecting', retryAt });
      this.log('info', `Disconnected from @${this.username}; retrying in ${Math.round(ms / 1000)} s`);
    });
    on(C.ERROR, (e) => this.log('warn', `${(e && e.info) || 'connector'}: ${(e && e.exception && e.exception.message) || (e && e.message) || String(e)}`));
    // TikTok says the LIVE ended (or was suspended); the connector disconnects right after. Report 'offline' at
    // once instead of a reconnect attempt, so the app neither cries "lost" nor dates the end 10-20 s late.
    on(W.STREAM_END, (d) => {
      if (!matchesRoom(d)) return;
      this.streamEnded = true;
      const id = this.probation?.roomId || this.state.roomId;
      if (id) {
        this.endedRoom = { id: String(id), at: this.mono() };
        this._clearCache(id);                                         // a finished LIVE's room is never reused
        if (this.manualRoom() === String(id)) this.persist.set(MANUAL_KEY, null);
      }
      this.log('info', 'TikTok says the LIVE ended');
      // STREAM_END may arrive well before DISCONNECTED. End this generation
      // now, before any late chats, queued awards or lookup responses arrive.
      this._notLive();
    });
    on(W.ROOM_USER, (d) => {
      if (!d || !matchesRoom(d)) return;
      confirm();
      // A missing proto count is often the string "0". Use the alternate
      // total only for display, never for linked attendance or gifts.
      const v = [d.viewerCount,d.total,d.totalUser].map(Number).find(n=>Number.isSafeInteger(n)&&n>0)||0;
      if (v !== this.state.viewers) this._setState({ viewers: v });
      // The same message names some of the people who are watching right now, also those who came before this link did.
      // Not a join: nothing but their own Mochi comes from it. Each one at most once a minute.
      this._safeLocal('present', () => {
        const t=this.mono(),seen=this.presentSeen||(this.presentSeen=new Map());
        for(const row of [d.ranksList,d.topViewers,d.ranks].find(Array.isArray)?.slice(0,30)||[]){
          const who=this._viewer(row);
          if(!who.userId||t-seen.get(who.userId)<60000)continue;
          seen.delete(who.userId);seen.set(who.userId,t);if(seen.size>2000)seen.delete(seen.keys().next().value);
          this._emitLocal('present',{userId:who.userId,name:who.name,handle:who.handle,at:this.now()});
        }
      });
    });
    on(W.MEMBER, d => this._safeLocal('join', () => {
      if (!d || !matchesRoom(d) || d.isSetToAdmin || validId(d.operatorId) || actorFields(d.operator).some(validId)) return;
      // v3 MemberMessageAction JOINED = 1. Earlier shapes may omit the
      // action. Never treat a moderator, subscriber target or rank as a join.
      const action = d.action;
      const entryText=[d.common?.displayText?.key,d.actionDescription,d.common?.displayText?.defaultPattern].join(' ');
      if (!(action==null || action===1 || action==='1' || action==='MEMBER_MESSAGE_ACTION_JOINED' ||
          ((action===0 || action==='0') && (d.enterType>0 || /(?:^|[^a-z])(?:join(?:ed|s)?|enter(?:ed|s)?)(?:$|[^a-z])/i.test(entryText))))) return;
      const who=this._viewer(d);
      // Only documented actor fields can stand in for an omitted user.
      // The envelope's generic id belongs to the message, never the person.
      const direct=[d.userIdStr,d.user_id_str,d.userId,d.user_id].map(actorId).filter(Boolean);
      const id=direct[0];
      if(direct.some(value=>value!==id) || (id && who.userId && id!==who.userId)) return void this._skipped('join','two different viewer ids');
      if (!who.userId && !actorFields(d.user).some(validId)) who.userId=id;
      if (!who.userId) return void this._skipped('join','no exact viewer id');
      confirm();
      if(this._replayed('join',d))return;
      this._emitLocal('member',{userId:who.userId,name:who.name,handle:who.handle,at:this.now()});
    }));
    on(W.GIFT, (d) => {
      if(!d||!matchesRoom(d))return;
      confirm();
      this._giftEnd = null;
      const g = this._gift(d);
      if (g) this.emit('gift', g);
      // Credit and sighting are independent. Recover the sender if this
      // frame has no new units or price. Do not replay a paid gift.
      else this._safeLocal('gift sender',()=>{
        const target=ownerHandle(d?.toUser);
        if(target&&target!==this.username)return;
        const u=d?.user;
        if(!u)return;
        this._emitLocal('giftActor',{userId:viewerId(u),name:clip(u.nickname,80),handle:clip(u.displayId||u.uniqueId,60)});
      });
      // 2.1.2, local only (after the credit, never instead); can't throw into the feed
      this._safeLocal('giftEnd', () => { const end = this._giftEnd; this._giftEnd = null; if (end) this._emitLocal('giftEnd', end); });
    });
    on(W.LIKE, (d) => {
      if(!d||!matchesRoom(d))return;
      confirm();
      // tiktok-live-proto v3 (what 2.4.4 decodes): count = taps in this batch, total = room total as a STRING.
      // Older/other shapes use likeCount / totalLikeCount; read both.
      // v3 DEFAULTS total to "0" when the wire omits it: a total of 0 (or below this batch) means "no total".
      const taps = [d.count,d.likeCount].map(Number).find(n=>Number.isSafeInteger(n)&&n>0) || 0;
      const t = usableTotal(d.total,taps) ?? usableTotal(d.totalLikeCount,taps);
      // A repeated message adds no taps. The site credits the room total, so a newer total is still passed on.
      const again = taps>0&&this._replayed('like',d);
      if(again&&!(t>this.likeTotal))return;
      if(t>this.likeTotal)this.likeTotal=t;
      const count = again ? 0 : taps;
      const total = t === null ? NaN : t;
      // Who tapped: the overlay's ticker names them ("@handle +12"). Display only; crediting uses the room total.
      const u = (d && d.user) || {};
      const handle = clip(String(u.displayId || u.uniqueId || '').replace(/^@/, ''), 60) || null;
      const name = clip(u.nickname || '', 80) || null;
      // An actor ID qualifies only with a positive tap count. Pictures stay local.
      const who = count > 0 ? this._safePicture(u) : { uid: null, avatar: null };
      if (count > 0 || t !== null) this.emit('like', { count, total, at: this.now(), handle, name, userId: who.uid, avatar: who.avatar });
    });
    // Comment text stays out of the automatic check-in adapters and log.
    // tiktok-live-connector 2.4.4: 'chat' = WebcastChatMessage (the comment is `content`; older shapes `comment`);
    // 'follow' / 'share' = a WebcastSocialMessage whose displayText key says follow / share (anything else is 'social',
    // not used). A real actor message can be the first live packet on a reconnect.
    // Each body is wrapped: no payload, however malformed, can throw into the connector (whose error log would carry it).
    on(W.CHAT, (d) => this._safeLocal('comment', () => {
      if(!matchesRoom(d))return;
      const raw = typeof d?.content === 'string' && d.content.trim() ? d.content : d?.comment;
      // A sticker (a viewer's emote) can come with no words at all: it is a hello like any emoji.
      const sticker = Array.isArray(d?.emotes) && d.emotes.some((e) => e && typeof e === 'object' && e.emote) ? '[sticker]' : '';
      const text = clip((typeof raw === 'string' ? raw : '').replace(/\s+/g, ' '), 500) || sticker;
      if (text) {confirm();if(this._replayed('chat',d))return;this._emitLocal('comment', { ...this._viewer(d), text, at: this.now() });}
    }));
    // 2.4.4 'emote' = WebcastEmoteChatMessage: a subscriber's sticker on its own.
    if (W.EMOTE) on(W.EMOTE, (d) => this._safeLocal('comment', () => {
      if(!matchesRoom(d)||!d?.user||!(d.emote||d.emoteList?.length))return;
      confirm();if(this._replayed('chat',d))return;this._emitLocal('comment', { ...this._viewer(d), text:'[sticker]', at: this.now() });
    }));
    const social=(kind,d)=>{
      if(!matchesRoom(d)||!d?.user)return;
      const action=[d.action,d.common?.displayText?.key,d.displayType,d.common?.displayText?.defaultPattern].join(' ');
      if(/(?:un[ _-]?follow|cancel[ _-]?follow|follow[ _-]?cancel|un[ _-]?share)/i.test(action))return;
      confirm();this._emitLocal(kind, { ...this._viewer(d), at: this.now() });
    };
    on(W.FOLLOW, (d) => this._safeLocal('follow', () => social('follow',d)));
    on(W.SHARE, (d) => this._safeLocal('share', () => social('share',d)));
    // 2.4.4 tells follow / share apart by common.displayText.key alone; if TikTok moves the word elsewhere (displayType,
    // the text pattern) the message arrives as 'social': read it there too. A message 2.4.4 already sorted never comes here.
    on(W.SOCIAL, (d) => this._safeLocal('social', () => {
      const dt = (d && d.common && d.common.displayText) || {};
      const what = `${dt.key || ''} ${(d && d.displayType) || ''} ${dt.defaultPattern || ''}`;
      const kind = /(?:^|[^a-z])follow(?:ed|s)?(?:$|[^a-z])/i.test(what) ? 'follow' :
        /(?:^|[^a-z])share(?:d|s)?(?:$|[^a-z])/i.test(what) ? 'share' : null;
      if (kind) social(kind,d);
    }));

    try {
      if (!requested && L.fetchRoomInfoFromHtmlRoute) {
        const look = await this._lookup(conn, L);
        if (generation !== this.generation) return;
        if (look.wrongOwner) { this._rejectRoom(look.wrongOwner); return; }
        if (look.live === false) throw new (L.UserOfflineError || Error)("The requested user isn't online :(");
        requested = look.roomId;
        if (look.live === null) { source = 'euler'; this.roomSource = 'euler'; }
      }
      await conn.connect(requested);
      if (generation !== this.generation) { try { conn.disconnect(); } catch {} }
    } catch (e) {
      if (generation !== this.generation) return;
      this.generation++;
      this._dropConnection();
      this._failed(e, source);
    }
  }

  // For the recorder, when room info carried no stream links: the LIVE page's room data (it lists them too). Reads the
  // page itself so TikTok's bot check ("Please wait...", a WAF page with no data) is told apart from a page whose layout
  // moved: the room data is looked for in SIGI_STATE and in __UNIVERSAL_DATA_FOR_REHYDRATION__. Throws why it failed
  // (e.code = 'waf' | 'no_room_data'); the caller records it.
  async liveRoomFromPage() {
    const conn = this.conn;
    if (!conn || !this.username) return null;
    const wc = conn.webClient;
    if (!wc || typeof wc.getHtmlFromTikTokWebsite !== 'function') {
      const L = this.lib || loadConnector();
      return L.fetchRoomInfoFromHtmlRoute ? L.fetchRoomInfoFromHtmlRoute({ webClient: wc, uniqueId: this.username }) : null;
    }
    return roomFromPageHtml(await wc.getHtmlFromTikTokWebsite(`@${this.username}/live`));
  }

  // For the recorder: TikTok's api-live answer for the account (data.liveRoom.streamData lists the video links).
  async liveRoomFromApi() {
    const conn = this.conn;
    const L = this.lib || loadConnector();
    if (!conn || !L.fetchRoomInfoFromApiLiveRoute || !this.username) return null;
    return L.fetchRoomInfoFromApiLiveRoute({ webClient: conn.webClient, uniqueId: this.username });
  }

  // For the recorder (2.0.8): the LIVE's room info as the Euler sign server sees it, fetched from ITS network (not this
  // computer's), with plain flv/hls links when the LIVE is on. A last resort and a tell-tale: when this one has links
  // while every request from this network is refused or answered 4003110, the network is the problem, not the LIVE.
  // Throws when the sign server says no (its code and message, no links).
  async liveRoomFromEuler() {
    const conn = this.conn;
    const L = this.lib || loadConnector();
    if (!conn || !L.fetchRoomInfoFromEulerRoute || !this.username) return null;
    const r = await L.fetchRoomInfoFromEulerRoute({ apiClient: conn.apiClient, webClient: conn.webClient, uniqueId: this.username });
    if (!r) return null;
    if (r.ok === false) { const e = new Error(`[euler] ${r.message || `code ${r.code}`}`); e.code = 'euler'; e.statusCode = Number(r.code) || undefined; throw e; }
    return r;
  }

  // Finds the LIVE's room AND whether it is live, before any connection: TikTok's LIVE page (one request, what the
  // connector itself asks first), then TikTok's API. The connector's own check can't be trusted: for an ended room
  // TikTok's room-info call now answers an error with no status (4003110), so the connector "connects" to a LIVE that
  // is over. Last resort when both are refused: the Euler sign server (it runs elsewhere, so a network TikTok blocks
  // doesn't matter), which knows the room but not whether it's live -> { live: null }, confirmed by LIVE data.
  // Returns { roomId, live: true | false | null }; throws a lookup error (see classifyLookup) when every source fails.
  async _lookup(conn, L) {
    const errs = [];
    const read = (r) => {
      const d = (r && r.data) || r || {};
      const u = d.user || {}, room = d.liveRoom || {};
      const status = Number(room.status !== undefined ? room.status : u.status);
      const wrongOwner = [ownerHandle(u),ownerHandle(room.owner)].find(name=>name && name!==this.username);
      return { roomId: exactRoom(u) || exactRoom(room) || cleanUid(room.id_str), status, wrongOwner };
    };
    for (const route of [L.fetchRoomInfoFromHtmlRoute, L.fetchRoomInfoFromApiLiveRoute]) {
      if (!route) continue;
      try {
        const s = read(await route({ webClient: conn.webClient, uniqueId: this.username }));
        if (s.wrongOwner) return { wrongOwner:s.wrongOwner };
        // 4 = the LIVE is over; no room ID = the account has no LIVE room (never went LIVE).
        return { roomId: s.roomId, live: !!s.roomId && s.status !== 4 };
      } catch (e) {
        errs.push(e);
        if (/user_not_found|19881007/i.test(String(e && e.message))) break;   // the account doesn't exist: stop here
      }
    }
    if (L.fetchRoomIdFromEulerRoute && !errs.some((e) => /user_not_found|19881007/i.test(String(e && e.message)))) {
      try {
        const r = await L.fetchRoomIdFromEulerRoute({ webClient: conn.webClient, apiClient: conn.apiClient, uniqueId: this.username });
        if (r?.ok && exactRoom(r)) return { roomId: exactRoom(r), live: null };
        errs.push(new Error(`[euler] ${(r && r.message) || 'no room id'}`));
      } catch (e) { errs.push(e); }
    }
    const e = new Error('Failed to retrieve Room ID from all sources.');
    e.config = { routeId: 'liveLinkLookup', requestErrs: errs };
    throw e;
  }

  // Reject a conflicting account or room, and a pasted room with no owner.
  _rejectRoom(owner) {
    this.generation++;
    this._dropConnection();
    this.connectStartedAt = 0;
    this.persist.set(MANUAL_KEY, null);
    const retryAt = this._schedule(this.roomSource === 'manual' ? 5000 : Math.max(30000,this._nextBackoff()));
    this._setState({ status: 'error', roomId: null, viewers: 0, error: this._kindText('wrong_room'), errorKind: 'wrong_room', wrongOwner: owner || null, retryAt });
    this.log('warn', 'TikTok room or account mismatch. Ignored this connection and will look up the verified host again.');
  }

  _goLive(roomId) {
    this.probation = null;
    this.upSince = this.mono();
    if (roomId && (!this.endedRoom || this.endedRoom.id !== roomId)) { this.endedRoom = null; this.endedHits = 0; }
    // Remember this LIVE's room (reconnects skip the lookup) and forget any refused lookup.
    if (roomId) {
      const c = this.persist.get(CACHE_KEY);
      if (!c || c.roomId !== roomId || c.username !== this.username) this.persist.set(CACHE_KEY, { username: this.username, roomId, at: this.now() });
    }
    this.lookupStep = 0;
    if (this.persist.get(LOOKUP_KEY)) this.persist.set(LOOKUP_KEY, null);
    this._setState({ status: 'live', roomId, error: null, errorKind: null, retryAt: null });
    this.log('info', `Connected to @${this.username} room ${this.state.roomId}`);
  }

  // The room on probation showed real LIVE data: it is LIVE again after all.
  _confirmRoom() {
    const id = this.probation.roomId;
    this.endedRoom = null; this.endedHits = 0;
    this.log('info', `room ${id} is LIVE again`);
    this._goLive(id);
  }

  // The remembered room turned out dead: forget it and look the room up fresh in a second (stays "connecting").
  _cacheFailed(why) {
    this.generation++;                            // mute the dead connection
    this._dropConnection();
    this.connectStartedAt = 0; this.upSince = 0; this.probation = null;
    this._clearCache();
    this.log('info', `the remembered room is not LIVE (${why}); looking the room up again`);
    this._schedule(1000);
  }

  // The LIVE is over: report 'offline' and check again later. `again` = TikTok handed out the ended room again, so
  // each repeat waits twice as long (capped at 5 min) instead of looping every check.
  _notLive(again) {
    this.generation++;                            // mute the old connection (its disconnect would call back here)
    this._dropConnection();
    this.connectStartedAt = 0; this.upSince = 0; this.probation = null;
    this.retryStep = 0;
    let ms = this.offlinePollMs;
    if (again) { this.endedHits++; ms = Math.min(OFFLINE_POLL_MAX_MS, this.offlinePollMs * 2 ** this.endedHits); }
    const retryAt = this._schedule(ms);
    this._setState({ status: 'offline', roomId: null, viewers: 0, error: null, errorKind: 'offline', retryAt });
    this.log('info', again ? `@${this.username} is not LIVE (${again}); checking again in ${Math.round(ms / 1000)} s`
      : `@${this.username}'s LIVE ended; checking again in ${Math.round(ms / 1000)} s`);
  }

  _tick() {
    const now = this.mono();
    if (!this.username) return;
    if (this.probation && now > this.probation.until) {
      if (this.probation.fromCache) this._cacheFailed('no LIVE data from it');
      else this._notLive('no LIVE data from the ended room');
      return;
    }
    if (this.state.status === 'live' && this.upSince && this.retryStep && now - this.upSince >= STABLE_MS) this.retryStep = 0;
    if (this.state.status === 'live' && this.lastFrameAt && now - this.lastFrameAt > SILENT_SOCKET_MS && now - this.lastForcedReconnectAt > FORCED_RECONNECT_GAP_MS) {
      this.lastForcedReconnectAt = now;
      this.log('warn', `No data from TikTok for ${Math.round((now - this.lastFrameAt) / 1000)} s - reconnecting once`);
      this._connect();
      return;
    }
    if ((this.state.status === 'connecting' || this.state.status === 'reconnecting') && this.connectStartedAt && now - this.connectStartedAt > CONNECTING_TIMEOUT_MS) {
      const secs = Math.round((now - this.connectStartedAt) / 1000);
      this.generation++;                           // mute the hung attempt
      this._dropConnection();
      this._failed({ timeout: true, message: `TikTok did not answer for ${secs} s` });
    }
  }
}

module.exports = { TikTokLink, clip, classifyLookup, parseRoomInput, roomFromPageHtml, RETRY_BACKOFF_MS, RATE_LIMIT_MIN_MS, CONNECTING_TIMEOUT_MS, SILENT_SOCKET_MS, BLOCKED_BACKOFF_MS, NOT_FOUND_RETRY_MS, RESTART_HOLD_MS };
