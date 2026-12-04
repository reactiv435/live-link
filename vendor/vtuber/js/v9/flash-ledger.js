// V9 FIX, Dec 4 (final review I-1): THE PAGE'S ONE FLASH LEDGER. Every full-frame flash on the avatar page asks here before
// it starts, and the answer counts them all TOGETHER (each source keeps its own gate as well):
//   * the beat strobe ............................ js/v9-theme-page.js audio()           'strobe'   routine
//   * a gift missile's blast (and the Mask's own hit flash that goes with it, mask/mask-live.js missileHit)
//                                                  js/v9/missile-scene.js boomTier()      'missile'  tier 4/5 big, tier 3 routine
//   * the puppet stage's flashes: the boss fight's stage changes and its explosion, a big gift's flare, EAT IT's
//                                                  mask/mask-v8.js flash()                'stage'    0.3 and up big, else routine
// (Not sources, not full-frame: the Mask's own gift flash (mask-fx.js) recolours the face's own lit particles, black stays
//  black; the boss's hyper beam flash is a glow round its own point (mask-v8.js FLASH_R); boss-cam / galaxy-cam never flash.)
//   * Storm Throne's strikes ..................... mask/v9/worlds.js STRIKE.step()        'strike'   routine
// THE RULE: at most 3 flash STARTS in any 1 s, all sources together (the stream's photosensitivity rule: mask-v8.js FLASH_GAP).
// THE PRIORITY (simple and deterministic, no clock of its own beyond the page's):
//   * a BIG flash needs the rule only: fewer than 3 started in the last 1 s;
//   * a ROUTINE flash also leaves one place free (it starts only while fewer than 2 started in the last 1 s) and never starts
//     within 334 ms of any start before it (it yields, as the strobe always yielded to its own last flash);
//   * THE SHARE: a routine source that already has a start in the last 1 s yields its next one to ANOTHER routine source refused
//     in that second (since its own last start), so two routine sources on the same beats (the strobe and Storm's strikes, both
//     on the kick) take turns instead of the first asker taking every place. One source alone is unchanged.
//   So the routine sources can never take the last place of a second: a big event is refused only when two others already
//   started in that second and at least one of them was big too. The strobe never starves a Universe or a fight flash.
// A REFUSED flash is not a lost event: every source keeps all but the full-frame jump in light (its particles, its shake, its
// colour, a strike's rolling light held under the flash level); see each file.
// Pure: no element, no timer, no frame loop. The clock is the page's (performance.now(), ms); create({ now }) for a check.
// The order the files load in does not matter: each source looks the ledger up when a flash is due (root.VTFlashLedger),
// and goes on with its own gate alone when it is not there (an older page, a check of that one file).
'use strict';
(function (root) {
  const RULE = Object.freeze({ max: 3, window: 1000, routineMax: 2, gap: 334 });
  const KEEP = 256;                                       // the granted starts kept for status() / a check (the rule needs the last second only)
  function create(o) {
    const P = Object.assign({}, RULE, o && o.rule ? o.rule : null);
    const clock = o && typeof o.now === 'function' ? o.now : () => (root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now());
    const live = [], hist = [], last = Object.create(null);
    let refused = 0, most = 0;
    const now = () => { const t = Number(clock()); return Number.isFinite(t) ? t : 0; };
    /** the starts inside the last window at time t (time going back, a new clock: starts fresh) */
    function prune(t) {
      if (live.length && t < live[live.length - 1].at) live.length = 0;
      while (live.length && t - live[0].at >= P.window) live.shift();
    }
    /** another routine source was refused in the last window, and has not started since (its last answer was the refusal) */
    function waiting(t, s) { for (const k in last) { const l = last[k]; if (k !== s && !l.ok && !l.big && l.at <= t && t - l.at < P.window) return true; } return false; }
    function verdict(t, big, s) {
      prune(t);
      const n = live.length;
      if (n >= P.max) return false;                       // THE RULE
      if (big) return true;
      if (n >= P.routineMax) return false;                // the place kept for a big event
      if (n && t - live[n - 1].at < P.gap) return false;  // the routine flash yields to the start before it
      return !(live.some((e) => e.src === s) && waiting(t, s));      // THE SHARE: the next routine place goes to a source still waiting
    }
    const isBig = (opts) => !!(opts && opts.big);
    return {
      RULE: P,
      now,
      /** would a flash start now? (nothing is written down) */
      allows(src, opts) { return verdict(now(), isBig(opts), String(src || 'flash').slice(0, 16)); },
      /** a flash wants to start now: true = it may (it is written down as a start), false = refused (draw it without the flash) */
      ask(src, opts) {
        const t = now(), big = isBig(opts), s = String(src || 'flash').slice(0, 16), ok = verdict(t, big, s);
        last[s] = { at: t, ok, big };
        if (!ok) { refused++; return false; }
        const e = { at: t, src: s, big };
        live.push(e); hist.push(e); if (hist.length > KEEP) hist.splice(0, hist.length - KEEP);
        most = Math.max(most, live.length);
        return true;
      },
      /** the last answer a source had: { at, ok, big } or null (a flash that rides on that start, e.g. the Mask's own hit flash) */
      last(src) { const l = last[String(src || 'flash').slice(0, 16)]; return l ? { at: l.at, ok: l.ok, big: l.big } : null; },
      /** the granted starts kept (oldest first): { at, src, big } */
      history() { return hist.map((e) => ({ at: e.at, src: e.src, big: e.big })); },
      stats() { const t = now(); prune(t); return { inSecond: live.length, most, starts: hist.length, refused, bySrc: hist.reduce((a, e) => { a[e.src] = (a[e.src] || 0) + 1; return a; }, {}) }; },
      clear() { live.length = 0; hist.length = 0; refused = 0; most = 0; for (const k of Object.keys(last)) delete last[k]; },
    };
  }
  let page = null;
  const api = {
    RULE,
    create,
    /** the page's one ledger (made on first use) */
    page() { if (!page) page = create(); return page; },
    /** a new page ledger (a check with its own clock: reset({ now })) */
    reset(o) { page = create(o); return page; },
    /** the most starts inside any `win` ms of a list of start times (a check's measure of THE RULE) */
    worstWindow(times, win) { const t = times.slice().sort((a, b) => a - b), w = win || RULE.window; let most = 0; for (let i = 0, j = 0; i < t.length; i++) { while (t[i] - t[j] >= w) j++; most = Math.max(most, i - j + 1); } return most; },
  };
  root.VTFlashLedger = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
