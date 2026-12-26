// DEC 9 VOTES: "Whose song is up next?" Pure UMD (no DOM, no network, no clock).
// The flow (review/votes-report.md; the site's side: D:/claude-cache/liveroom/jobs/J24-song-next-vote.md):
//   1. the show wants one (a board button, or the random rotation at most once every 15 min) -> the VTuber window asks
//      LIVE Link (host-req 'songnext-candidates'); LIVE Link asks the site for the FREE waiting songs whose artists are
//      in the LIVE right now (checked in by roll call, or linked TikTok accounts that chatted lately) and sends them back:
//        { type: 'songnext', phase: 'candidates', ask, candidates: [{ id, title, artist }], present }
//   2. this file picks 2-4 of them at random (one song per artist), the vote runs (viewers type the number)
//   3. a winner -> the window asks LIVE Link (host-req 'songnext-move' { vote, song }); the site moves THAT free song to
//      the next free slot (paid / boosted / priority songs keep their places), once per vote id, and logs it.
//        { type: 'songnext', phase: 'moved' | 'refused', vote, status }
//      A tie: the seeded dice among the tied; no votes: nothing is asked, the queue stays as it is.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTSongNext = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const QUESTION = 'Whose song is up next?';
  const SECONDS = 40;
  const ASK_WAIT = 20;          // s an ask waits for LIVE Link's candidates before it is given up
  const tidy = (s, n) => String(s == null ? '' : s).normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

  /** the candidates LIVE Link sent, checked: a song id (uuid), a title and an artist; one entry per song id */
  function clean(list) {
    const out = [], seen = new Set();
    for (const c of Array.isArray(list) ? list.slice(0, 60) : []) {
      if (!c || typeof c !== 'object') continue;
      const id = typeof c.id === 'string' && UUID.test(c.id) ? c.id.toLowerCase() : '';
      const title = tidy(c.title, 60), artist = tidy(c.artist, 40);
      if (!id || !title || !artist || seen.has(id)) continue;
      seen.add(id); out.push({ id, title, artist });
    }
    return out;
  }
  /** 2-4 of them at random, never two songs of one artist (a fair vote between ARTISTS). null when fewer than 2 artists. */
  function pick(cands, rnd = Math.random, max = 4) {
    const byArtist = new Map();
    for (const c of clean(cands)) { const k = c.artist === 'An artist' ? c.id : c.artist.toLowerCase(); if (!byArtist.has(k)) byArtist.set(k, []); byArtist.get(k).push(c); }
    const artists = [...byArtist.values()];
    if (artists.length < 2) return null;
    for (let i = artists.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [artists[i], artists[j]] = [artists[j], artists[i]]; }
    return artists.slice(0, Math.max(2, Math.min(4, max))).map((songs) => songs[Math.floor(rnd() * songs.length)]);
  }
  /** a vote id the site keeps the move under (once per vote): a v4 uuid */
  function voteId(rnd = Math.random) {
    try { if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* below */ }
    const h = []; for (let i = 0; i < 32; i++) h.push(Math.floor(rnd() * 16).toString(16));
    h[12] = '4'; h[16] = ((parseInt(h[16], 16) & 3) | 8).toString(16);
    const s = h.join(''); return s.slice(0, 8) + '-' + s.slice(8, 12) + '-' + s.slice(12, 16) + '-' + s.slice(16, 20) + '-' + s.slice(20);
  }
  /** the vote (js/v8/votes.js start()): options = song titles with the artist under; viewers vote by NUMBER (no words: a
   *  title like "Yes" must not vote by accident) */
  function voteDef(picks, id, seconds = SECONDS) {
    if (!Array.isArray(picks) || picks.length < 2 || !UUID.test(String(id))) return null;
    return { id: 'song-next', kind: 'song-next', ref: id, question: QUESTION, seconds, options: picks.slice(0, 4).map((p) => ({ label: p.title, sub: p.artist, ref: p.id, words: [], action: { song: p.id } })) };
  }
  /** what the window asks LIVE Link to do with a finished vote, or null (no winner = nothing moves) */
  function moveOf(end) {
    if (!end || end.kind !== 'song-next' || !(end.winner >= 0) || !UUID.test(String(end.ref)) || !UUID.test(String(end.optRef))) return null;
    return { vote: String(end.ref).toLowerCase(), song: String(end.optRef).toLowerCase() };
  }
  /** LIVE Link's / the site's refusal in plain words for the card (never a code) */
  const LINES = {
    not_present: 'That artist just left: the queue stays as it is',
    not_free: 'That song is paid or playing now: the queue stays as it is',
    not_waiting: 'That song is not waiting any more',
    not_found: 'That song is not in the queue any more',
    rate_limited: 'Too many moves: try again in a minute',
    not_configured: 'Song votes are not switched on for this show yet',
    offline: 'ReactivVibe did not answer: the queue stays as it is',
    not_live: 'Song votes work while your TikTok LIVE is on',
  };
  const lineFor = (code) => LINES[code] || 'The queue could not move this time';
  return { clean, pick, voteId, voteDef, moveOf, lineFor, LINES, QUESTION, SECONDS, ASK_WAIT, UUID };
});
