// V9 JOURNEY, the sequencer (task J, Dec 4 2026): pure, no page, no clock of its own (tests/v9-journey.test.js).
// One Journey = his Mask face -> each visual in turn -> his Mask face again. Every change lands on a musical moment
// (a DROP: the music's own big hit, a surge of energy after a build, or a big kick after quiet); a visual stays at least
// MIN s and at most MAX s (then it moves on anyway); with no music every stop is QUIET s.
//
//   const J = VTJourneyEngine.create({ order: ['wormhole', 'ember', 'chrome'] })
//   J.start(t, order?)        the Journey button: from the face, the first change after a short lead-in (LEAD_MIN .. LEAD_MAX s,
//                             on a drop; no music: LEAD_QUIET s)
//   J.show(name, t)           one visual's own button: that visual now, and it stays until told otherwise (no sequence)
//   J.stop(why)               back to the face now (a face look pressed, the boss fight, the button again) -> an action or null
//   J.feed(t, f)              the music as the page hears it, about 60 a second: f = { level, bass, kick, hit }
//   J.tick(t, can?)           -> null, or ONE action { to: name | null, why, step, done }: change to that visual (null = his face)
//                             now. `can(name)` (optional) -> false = that visual cannot be drawn: it is skipped;
//                             'wait' = it is not made yet: NO change now (what is on stays on, nothing stalls); it comes
//                             on the next drop once it is made (past the stop's limit: the moment it is made); not made
//                             within WAIT_MAX s = skipped
//   J.state(t)                { mode: 'off' | 'journey' | 'visual', on: name | null, step, of, since (s), music, left (s to the latest change), drops }
// The times are the page's (seconds, any origin); a clock that jumps backwards or far forwards restarts the stop's count
// rather than firing a burst of changes.
(function (root) {
  'use strict';
  const MIN = 8, MAX = 25, QUIET = 15, LEAD_MIN = 1.2, LEAD_MAX = 10, LEAD_QUIET = 2;
  const WAIT_MAX = 12;              // s a change waits for a visual that is still being made
  const MUSIC_GAP = 1.5;            // s without a feed = no music
  const SURGE = 0.16, SURGE_KICK = 0.3, REFRACT = 1.0, QUIET_KICK = 2.0, BIG_KICK = 0.7, FLOOR = 0.06;
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /** the drop detector alone (also used by tests): feed(t, f) -> '' | 'hit' | 'surge' | 'kick' */
  function createEar() {
    const E = { t: -1e9, fast: 0, slow: 0, kickAt: -1e9, prevKickAt: -1e9, dropAt: -1e9, heard: -1e9, loudAt: -1e9, n: 0, armed: true };
    return {
      feed(t, f) {
        t = num(t, 0); if (!f) return '';
        let dt = t - E.t, fresh = false; if (!(dt > 0) || dt > 1) { dt = 1 / 60; if (t < E.t || t - E.t > 5) { fresh = true; E.kickAt = -1e9; E.prevKickAt = -1e9; E.n = 0; } }
        E.t = t; E.heard = t; E.n++;
        const level = clamp(num(f.level, 0), 0, 1.5), bass = clamp(num(f.bass, 0), 0, 1.5), kick = clamp(num(f.kick, 0), 0, 1.5), hit = clamp(num(f.hit, 0), 0, 1.5);
        const e = level * 0.7 + bass * 0.3;
        // the quiet BEFORE this frame is what a surge is measured against, so the slow one is read first
        if (fresh) { E.fast = e; E.slow = e; E.armed = false; }      // the first thing heard is where it starts from, not a surge
        const slowWas = E.slow;
        E.fast += (e - E.fast) * Math.min(1, dt / 0.25);
        E.slow += (e - E.slow) * Math.min(1, dt / 4.0);
        if (level > FLOOR || kick > 0) E.loudAt = t;
        let why = '';
        if (kick > 0) { E.prevKickAt = E.kickAt; E.kickAt = t; }
        if (E.fast - slowWas < SURGE * 0.5) E.armed = true;      // one surge per build: it must settle before the next
        if (t - E.dropAt >= REFRACT) {
          if (hit > 0) why = 'hit';
          else if (E.armed && E.fast - slowWas > SURGE && t - E.kickAt <= SURGE_KICK) why = 'surge';
          else if (kick >= BIG_KICK && t - E.prevKickAt > QUIET_KICK && E.n > 30) why = 'kick';
        }
        if (why) { E.dropAt = t; E.armed = false; }
        return why;
      },
      /** music is arriving and is more than a flat line */
      music(t) { return t - E.heard <= MUSIC_GAP && t - E.loudAt <= 4; },
      get dropAt() { return E.dropAt; },
      E,
    };
  }

  function create(o) {
    const base = (o && Array.isArray(o.order) ? o.order : ['wormhole', 'ember', 'chrome']).filter((n) => typeof n === 'string' && n);
    const ear = createEar();
    const S = { mode: 'off', order: base.slice(), step: -1, on: null, since: 0, last: -1e9, drop: -1e9, dropWhy: '', drops: 0, runs: 0, pending: null, waitAt: -1, waits: 0 };
    const off = () => { S.mode = 'off'; S.step = -1; S.on = null; S.pending = null; S.waitAt = -1; };
    function start(t, order) {
      t = num(t, 0);
      S.order = (Array.isArray(order) && order.length ? order : base).filter((n) => typeof n === 'string' && n);
      if (!S.order.length) return false;
      const was = S.on;
      S.mode = 'journey'; S.step = -1; S.since = t; S.last = t; S.drop = -1e9; S.runs++; S.waitAt = -1;
      // a visual was up (its own button): the Journey starts from his face, so that goes first
      S.on = null; S.pending = was ? { to: null, why: 'start', step: -1, done: false } : null;
      return true;
    }
    function show(name, t) {
      if (typeof name !== 'string' || !name) return false;
      t = num(t, 0);
      S.mode = 'visual'; S.step = -1; S.since = t; S.last = t; S.drop = -1e9;
      if (S.on !== name) { S.on = name; S.pending = { to: name, why: 'button', step: -1, done: false }; } else S.pending = null;
      return true;
    }
    function stop(why) {
      if (S.mode === 'off') return null;
      const was = S.on; off();
      return was ? { to: null, why: why || 'stop', step: -1, done: true } : { to: null, why: why || 'stop', step: -1, done: true, same: true };
    }
    function feed(t, f) {
      const why = ear.feed(t, f);
      if (why && S.mode === 'journey') { S.drop = num(t, 0); S.dropWhy = why; S.drops++; }
      return why;
    }
    function tick(t, can) {
      t = num(t, 0);
      if (S.pending) { const p = S.pending; S.pending = null; return p; }
      if (S.mode !== 'journey') return null;
      // a clock that jumped: this stop's count starts again (never a burst of changes)
      if (t < S.last || t - S.last > 30) { S.since = t; S.drop = -1e9; }
      S.last = t;
      const dwell = t - S.since, music = ear.music(t), lead = S.step < 0;
      const min = lead ? LEAD_MIN : MIN, max = lead ? LEAD_MAX : MAX, quiet = lead ? LEAD_QUIET : QUIET;
      let why = '';
      if (music) {
        if (dwell >= max) why = 'max';
        else if (dwell >= min && S.drop >= S.since + min && t - S.drop <= 0.5) why = S.dropWhy || 'drop';
      } else if (dwell >= quiet) why = 'quiet';
      if (!why) return null;
      let k = S.step + 1;
      while (k < S.order.length && typeof can === 'function' && can(S.order[k]) === false) k++;
      if (k < S.order.length && typeof can === 'function' && can(S.order[k]) === 'wait') {
        if (S.waitAt < 0 || t < S.waitAt) S.waitAt = t;
        if (t - S.waitAt <= WAIT_MAX) { S.drop = -1e9; S.waits++; return null; }      // what is on stays on; asked again at the next drop (or the next look, past the limit)
        while (k < S.order.length && can(S.order[k]) !== true && can(S.order[k]) !== undefined) k++;      // it never came: on to the next one that is made
      }
      S.waitAt = -1;
      S.since = t; S.drop = -1e9;
      if (k >= S.order.length) { const had = S.on; off(); return { to: null, why, step: k, done: true, ...(had ? null : { same: true }) }; }
      S.step = k; S.on = S.order[k];
      return { to: S.on, why, step: k, done: false };
    }
    function state(t) {
      t = num(t, S.last);
      const lead = S.step < 0, music = ear.music(t), dwell = Math.max(0, t - S.since);
      return { mode: S.mode, on: S.on, step: S.step, of: S.order.length, since: S.mode === 'off' ? 0 : dwell, music, drops: S.drops, runs: S.runs, waiting: S.waitAt >= 0,
        left: S.mode === 'journey' ? Math.max(0, (music ? (lead ? LEAD_MAX : MAX) : (lead ? LEAD_QUIET : QUIET)) - dwell) : 0 };
    }
    return { start, show, stop, feed, tick, state, ear };
  }

  const api = { create, createEar, MIN, MAX, QUIET, LEAD_MIN, LEAD_MAX, LEAD_QUIET, MUSIC_GAP, WAIT_MAX };
  root.VTJourneyEngine = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
