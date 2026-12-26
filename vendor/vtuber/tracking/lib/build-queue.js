// Dec 25: which of the tracker's readers (F = face, P = body and hands, H = hands alone) may be prepared now. The first time on
// a PC the graphics card needs many seconds for each, and everything drawn by it stands still meanwhile. So: one after the
// other, on the start screen or while nothing is on, never under a song or a countdown. What the host turned on goes at once.
(function (root) {
  'use strict';
  const FACE = 1500, BODY = 3000, LIVE = 40000, HUNG = 60000;
  function create(order = ['F', 'P']) {
    const begun = {};                       // who -> when it was let go
    let calmAt = null, lastDone = null;
    /** a build nobody asked for has to wait now */
    const busy = (f) => !!(f.song || f.countdown || f.mask || (f.on && f.phone));
    /** f: { asked: {F,P,H}, settled: {F,P,H} (ready, or failed), song, countdown, mask (one is being made), on, phone } */
    function next(f, now) {
      if (busy(f)) calmAt = null; else if (calmAt === null) calmAt = now;
      for (const who of order) if (who in begun && !f.settled[who] && now - begun[who] < HUNG) { lastDone = now; return null; }
      const left = order.filter((who) => !(who in begun)), asked = left.find((who) => f.asked[who]);
      let who = asked;
      if (!who && left.length && calmAt !== null) {
        // live with a host the Masks' programs are prepared first (js/host28/mask-ready.js): behind them
        const need = f.on ? LIVE : left[0] === order[0] ? FACE : BODY;
        if (now - Math.max(calmAt, f.on || lastDone === null ? 0 : lastDone) >= need) who = left[0];
      }
      if (!who) return null;
      begun[who] = now; lastDone = now;
      return who;
    }
    return { next, busy, begun: (who) => who in begun };
  }
  root.VTBuildQueue = { create };
})(typeof globalThis !== 'undefined' ? globalThis : self);
