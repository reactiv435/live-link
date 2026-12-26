'use strict';
// DEC 9 VOTES: "Whose song is up next?" (the VTuber repo's js/v8/song-next.js and review/votes-report.md; the site's side:
// the liveroom job J24-song-next-vote.md). The VTuber's show asks through its window ({ t: 'request', req, arg },
// core/vtuber-host.js) and this file talks to the site with the device token:
//   candidates  POST live-link-song-next-candidates { chatters: [{ tiktok_user_id }] }
//                 -> { candidates: [{ submission_id, title, artist }], present_count }
//               The site decides who is PRESENT (checked in to this host's roll calls in the last 4 h, or a linked TikTok
//               account among the chatters) and returns only FREE waiting songs of present artists (never paid, boosted,
//               priority or playing ones).
//   move        POST live-link-song-next-move { vote_id, submission_id, chatters }
//                 -> { moved: true, old_position, new_position, already }      (already = this vote id was done before)
//               The site checks it all again (the row is this host's, waiting, free, not on air, its artist present),
//               moves it to the first free slot, and logs it once per vote id.
// The answers go back to the VTuber (send(fields), core/vtuber-link.js sendSongNext):
//   { phase: 'candidates', ask, candidates: [{ id, title, artist }], present, error }
//   { phase: 'moved' | 'refused', vote, status }       status / error = a short code the VTuber turns into plain words
// Rules: one call of each kind in flight; a move is asked ONCE per vote id (a repeat gets the first answer again); offline
// or 5xx = ONE retry after 2 s; not live on TikTok = no call at all ('not_live'). comment() never throws. No names or
// comments are kept or logged: only the TikTok user ids of the last CHATTER_MS of chat (at most CHATTER_MAX).
const CHATTER_MS = 30 * 60 * 1000;
const CHATTER_MAX = 300;
const RETRY_MS = 2000;
const UID_RE = /^[0-9]{1,32}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ASK_RE = /^[a-z0-9-]{1,24}$/;
const CODE_RE = /^[a-z_]{1,30}$/;
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** the site's answer as one short code for the VTuber ('offline', 'rate_limited', 'not_present', ...) */
function codeOf(http, body) {
  if (http === 0) return 'offline';
  if (http === 429) return 'rate_limited';
  const c = body && typeof body.error === 'string' && CODE_RE.test(body.error) ? body.error : '';
  if (http === 401) return 'device_revoked';
  return c || (http >= 500 ? 'offline' : 'refused');
}

/**
 * opts: api(fn, body) -> Promise<{ http, body }> (core/api.js device(): never rejects), send(fields) -> bool,
 *       live() -> bool (a TikTok LIVE is on), log(level, line), now() -> ms, wait(ms) -> Promise (tests)
 */
function createSongNext(opts = {}) {
  const api = opts.api, send = opts.send || (() => false), live = opts.live || (() => false);
  const log = opts.log || (() => {}), now = opts.now || (() => Date.now()), wait = opts.wait || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const chatters = new Map();                 // tiktok user id -> last seen (ms)
  const moves = new Map();                    // vote id -> { phase, status } (the first answer, given again to a repeat)
  let asking = false, moving = null, stopped = false;

  const recent = () => {
    const cut = now() - CHATTER_MS, out = [];
    for (const [id, at] of chatters) { if (at < cut) chatters.delete(id); else out.push({ tiktok_user_id: id }); }
    return out.slice(-CHATTER_MAX);
  };
  async function call(fn, body) {
    const once = async () => { try { const r = await api(fn, body); return r && typeof r === 'object' ? { http: Number(r.http) || 0, body: r.body && typeof r.body === 'object' ? r.body : {} } : { http: 0, body: {} }; } catch { return { http: 0, body: {} }; } };
    let r = await once();
    if ((r.http === 0 || r.http >= 500) && !(r.body && r.body.error === 'not_configured') && !stopped) { await wait(RETRY_MS); r = await once(); }
    return r;
  }
  const out = (fields) => { try { return !stopped && send(fields); } catch { return false; } };

  return {
    /** a TikTok comment (link.on('comment')): only its user id is kept, for "who is in the LIVE" */
    comment(c) {
      try {
        const id = c && c.userId != null ? String(c.userId) : '';
        if (!UID_RE.test(id)) return;
        chatters.delete(id); chatters.set(id, now());
        if (chatters.size > CHATTER_MAX * 2) chatters.delete(chatters.keys().next().value);
      } catch { /* never throws */ }
    },
    /** the VTuber asks for the candidates of one vote (arg.ask = its nonce) */
    async candidates(arg) {
      const ask = arg && typeof arg.ask === 'string' && ASK_RE.test(arg.ask) ? arg.ask : null;
      if (!ask || stopped) return false;
      if (!live()) { out({ phase: 'candidates', ask, candidates: [], present: 0, error: 'not_live' }); return false; }
      if (asking) return false;
      asking = true;
      try {
        const r = await call('live-link-song-next-candidates', { chatters: recent() });
        if (r.http < 200 || r.http >= 300) { const code = codeOf(r.http, r.body); log('warn', `Song vote: the site did not give the songs (${r.http} ${code})`); out({ phase: 'candidates', ask, candidates: [], present: 0, error: code }); return false; }
        const list = [];
        for (const c of Array.isArray(r.body.candidates) ? r.body.candidates.slice(0, 60) : []) {
          if (!c || typeof c !== 'object' || !UUID_RE.test(String(c.submission_id))) continue;
          const title = clip(c.title, 60), artist = clip(c.artist, 40);
          if (title && artist) list.push({ id: String(c.submission_id).toLowerCase(), title, artist });
        }
        const present = Number.isFinite(Number(r.body.present_count)) ? Math.max(0, Math.min(100000, Math.floor(Number(r.body.present_count)))) : 0;
        log('info', `Song vote: ${list.length} free songs from ${present} artists in the LIVE`);
        // safe names, and one song for each account (core/show-names.js)
        out({ phase: 'candidates', ask, candidates: opts.names ? await opts.names(list) : list, present, error: null });
        return true;
      } finally { asking = false; }
    },
    /** the vote's winner: move that free song to the next free slot (arg = { vote, song }, both uuids). Once per vote id. */
    async move(arg) {
      const vote = arg && UUID_RE.test(String(arg.vote)) ? String(arg.vote).toLowerCase() : null, song = arg && UUID_RE.test(String(arg.song)) ? String(arg.song).toLowerCase() : null;
      if (!vote || !song || stopped) return false;
      if (moves.has(vote)) { out({ vote, ...moves.get(vote) }); return false; }
      if (moving === vote) return false;
      if (!live()) { out({ phase: 'refused', vote, status: 'not_live' }); return false; }
      moving = vote;
      try {
        const r = await call('live-link-song-next-move', { vote_id: vote, submission_id: song, chatters: recent() });
        const ok = r.http >= 200 && r.http < 300 && r.body.moved === true;
        const res = ok ? { phase: 'moved', status: r.body.already ? 'already' : 'ok' } : { phase: 'refused', status: ok ? 'ok' : r.http >= 200 && r.http < 300 ? codeOf(409, r.body) : codeOf(r.http, r.body) };
        if (r.http !== 0 && r.http < 500 && r.http !== 429) { moves.set(vote, res); if (moves.size > 200) moves.delete(moves.keys().next().value); }      // (offline / busy: a later ask may try again)
        log(ok ? 'info' : 'warn', ok ? `Song vote: chat's pick moved up (${r.body.old_position ?? '?'} -> ${r.body.new_position ?? '?'})` : `Song vote: the move was refused (${r.http} ${res.status})`);
        out({ vote, ...res });
        return ok;
      } finally { moving = null; }
    },
    stop() { stopped = true; chatters.clear(); },
    _chatters: () => recent().length,
  };
}

module.exports = { createSongNext, codeOf, CHATTER_MS, CHATTER_MAX, RETRY_MS };
