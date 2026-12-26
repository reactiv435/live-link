// CROWD POWERS (Dec 11, branch show-ui; a SHOW tab extra): his viewers fire his hand powers. A gift or a burst of likes from
// TikTok (the `mask-event`s LIVE Link already sends to the avatar page) sets off one of the hand powers he already has, on the
// Mask, as if his own hand had made the move. Nothing new is fetched or sent: it only listens to the events that already come.
//   small gift (under 100 coins) -> confetti · 100+ coins -> hype burst · 1000+ coins -> flame pillars
//   a like storm (40+ likes inside 8 s) -> hype burst
// One power at a time: a 4 s rest between any two (a big gift may cut a small one's rest short), so a gift train never turns
// into a strobe. On only while the hand powers are the hand effect AND the SHOW tab's "Crowd powers" switch is on
// (`crowdPowers: true` in the avatar message; not there = off, the avatar page as before). Pure: Node tests it.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTCrowdPowers = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const RULES = Object.freeze({ small: 'confetti', mid: 'hype', big: 'inferno', likes: 'hype', midCoins: 100, bigCoins: 1000, likeN: 40, likeSecs: 8, rest: 4 });
  const RANK = { confetti: 1, hype: 2, inferno: 3 };
  /** -> { event(e, tSec) -> action | '', state() } */
  function create(o) {
    const R = Object.assign({}, RULES, o || {});
    let last = -1e9, lastRank = 0, likes = [], fired = 0;
    // a combo comes in parts: its last part counts for the whole combo, the others for themselves
    const coinsOf = (e) => Math.max(0, Number(e.coins) || 0) * Math.max(1, Math.min(99, Math.max(Number(e.count) || 1, e.combo && e.combo.end === true ? Number(e.combo.total) || 1 : 1)));
    function event(e, t) {
      if (!e || typeof e !== 'object' || !Number.isFinite(t)) return '';
      let want = '';
      if (e.type === 'gift') { const c = coinsOf(e); want = c >= R.bigCoins ? R.big : c >= R.midCoins ? R.mid : R.small; }
      else if (e.type === 'like') {
        const n = Math.max(1, Math.min(500, Number(e.count) || 1));
        likes.push([t, n]); while (likes.length && likes[0][0] < t - R.likeSecs) likes.shift();
        if (likes.reduce((a, b) => a + b[1], 0) >= R.likeN) { want = R.likes; likes = []; }
      }
      if (!want) return '';
      const rank = RANK[want] || 1;
      if (t - last < R.rest && rank <= lastRank) return '';      // resting; only a bigger power may cut the rest short
      last = t; lastRank = rank; fired++;
      return want;
    }
    return { event, state: () => ({ fired, last, likes: likes.reduce((a, b) => a + b[1], 0) }) };
  }
  return { RULES, create };
});
