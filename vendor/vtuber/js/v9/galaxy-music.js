// V9 GALAXY: WHAT THE MUSIC DOES to the galaxy. Pure UMD, no DOM, no drawing, no clock of its own (every call is given
// the time), no sound of its own (every call is given the sound the hand layer already measured).
//
//   const gm = VTGalaxyMusic.create();
//   const m = gm.step(tSeconds, dt, au);   // au: F.au = { level, bass, high, kick, kickNow, hit, hitNow } (mask-hands.js)
//   m = { flash, breathe, sparkle, spin, wind, build, drop, bright }
//
// Every value is 0..1, except `spin`, which multiplies its turning speed (0.6 .. 2.2). For the renderer:
//   flash    a kick: up at the kick (stronger kick, more flash), gone 0.25 s later.
//   breathe  the bass: its radius is r x (1 + 0.12 x breathe). With no music it still breathes a little, slowly.
//   sparkle  the highs.
//   bright   how full the music is, against this song's own last 20 s or so: how bright it is.
//   spin     0.9 (the song's thin parts) .. 1.5 (its full parts); up to 2.2 in a build and at the drop; 0.6 when quiet.
//   build    0 = no build, 1 = a full one (see below).
//   wind     how tight the arms are wound: it follows `build`, and lets go in a quarter of a second at the drop.
//   drop     the music coming back: 1 at that moment, gone 1.5 s later.
//
// How it reads the music. Nothing is measured against fixed loudness: a real song's level stays in a narrow band, so
// everything is against the song's own recent FULL and THIN (the highest and lowest of its energy, both forgotten in
// about 20 s). The energy is the smart camera's: 0.40 level + 0.35 bass + 0.25 high (smart-camera.js, branch v9-smartcam).
//   - a BREAK: the energy under 70 % of the song's full (the bass gone, the drums gone); a moment over it (under
//     1.5 s) does not end it. After 0.8 s of it the build goes up; a break longer than 6 s is a calm part, not a
//     build, and the build goes down again.
//   - a RISE: the energy higher in each of the last four 1.25 s than in the one before (one jump is not a rise).
//     That is a build too.
//   - the DROP: the energy comes back to 85 % of the song's full, 15 % of it over what it just was, after a break
//     of 1.2 s in which the bass was gone (under 12 % of its own full) or of 1.7 s whatever the bass did, or after a
//     rise (it stays armed 1.5 s). Not in a song's first 6 s; no more than one in 8 s and three in a minute.
//     This is the camera's "the bass was away and comes back" drop, read without its beat clock. The galaxy's drop
//     is at the moment the music comes back; the camera's cut waits for its bar line and lands 0 to 4 s after it.
//   - quiet (a level under 0.05 for 2 s): spin 0.6, it breathes by itself, and nothing is armed (a song starting out
//     of silence is not a drop).
//   - a frame longer than 1 s (the tab was asleep) is not music: it forgets the build and nothing fires.
// A missing sound, or a number that is not a number, is silence. No output is ever NaN or out of its range.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTGalaxyMusic = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (x) => x * x * (3 - 2 * x);
  const lerp = (a, b, k) => a + (b - a) * k;
  /** a sound value: 0..1, and 0 for anything that is not a real number */
  const unit = (v) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : 0);
  /** how far x gets towards its goal in dt, with a time constant (s); a time constant of 0 = all the way */
  const part = (dt, tau) => (tau > 0 ? 1 - Math.exp(-dt / tau) : dt > 0 ? 1 : 0);
  /** x moved towards `to` over dt, with a time constant (s) for going up and one for coming down */
  const ease = (x, to, dt, up, down) => x + (to - x) * part(dt, to > x ? up : down);
  /** x less what dt takes off something that is gone in `over` s (0 s = gone at once, but not in a frame of no time) */
  const fade = (x, dt, over) => (over > 0 ? Math.max(0, x - dt / over) : dt > 0 ? 0 : x);
  /** x moved towards `to` by `step` at most; it arrives exactly */
  const toward = (x, to, step) => (Math.abs(to - x) <= step ? to : x + Math.sign(to - x) * step);

  const DEFAULTS = {
    flashDecay: 0.25,                               // s: a kick's flash is gone this long after it
    flashFloor: 0.6,                                // the flash of the weakest kick (the strongest is 1)
    breathe: { up: 0.06, down: 0.3 },               // s: how fast it follows the bass, up and down
    sparkle: { up: 0.04, down: 0.2 },               // s: the same for the highs
    levelTau: 0.15,                                 // s: the smoothing of the level
    // the energy: its mix (the smart camera's), its smoothing (fast and slow, s), how long the song's full and thin
    // (and of its bass) are remembered (s), and the smoothing of the bass (s)
    energy: { level: 0.40, bass: 0.35, high: 0.25, fast: 0.15, slow: 0.5, memory: 20, bassTau: 0.25 },
    // spin: `soft`..`loud` from the song's thin to its full, `max` in a full build and at the drop, `idle` when
    // quiet; `up` / `down` = change per second
    spin: { idle: 0.6, soft: 0.9, loud: 1.5, max: 2.2, up: 1.5, down: 0.6 },
    // range: the song's full less its thin, as a part of its full; under `min` it has no range to speak of and
    // brightness and spin go by the level itself, at `full` and over they go by the place in the range alone
    range: { min: 0.1, full: 0.4 },
    quiet: { level: 0.05, after: 2.0 },             // under this level for this long = quiet
    idle: { amp: 0.3, period: 4.0 },                // when quiet it breathes this much, once every `period` s
    // a break: the energy under `under` x the song's full, for `after` s; over it for `grace` s ends it; the build is
    // full `ramp` s after that; a break of `long` s is a calm part and the build is gone `fade` s later
    brk: { under: 0.7, after: 0.8, grace: 1.5, ramp: 0.5, long: 6, fade: 2 },
    // a rise: `blocks` stretches of `block` s, each higher than the one before by `share` of the whole rise (half
    // of that share or less = not steady: one jump is not a rise); a rise of `riseFull` x the full in all = a full
    // build. `up` / `down`: how fast the build follows (s)
    build: { block: 1.25, blocks: 4, every: 0.125, share: 0.2, riseFull: 0.25, up: 0.2, down: 0.3 },
    wind: { up: 0.3, down: 0.25 },                  // s: how fast the arms wind up, and let go
    // drop: armed by a break, or by a build of `arm` or more and `hold` s after it; it fires when the energy is back
    // at `back` x the full and `jump` x the full over the slow energy; then `decay` s; never two within `gap` s, nor
    // more than `most` in `window` s; `spin` = how much of the way to the fastest spin the drop throws it
    drop: { brk: 1.2, bassGone: 0.12, longBrk: 1.7, heard: 6, arm: 0.5, hold: 1.5, back: 0.85, jump: 0.15, decay: 1.5,
      gap: 8, most: 3, window: 60, spin: 1 },
    gap: 1.0,                                       // s: a frame longer than this is a sleep, not music
  };

  /** the defaults with `params` over them, one level deep */
  function merge(params) {
    const P = {};
    for (const k of Object.keys(DEFAULTS)) {
      const d = DEFAULTS[k], v = params ? params[k] : undefined;
      if (d && typeof d === 'object') P[k] = Object.assign({}, d, v && typeof v === 'object' ? v : null);
      else P[k] = v === undefined ? d : v;
    }
    return P;
  }

  function create({ params = null } = {}) {
    const P = merge(params);
    let st, hist, drops;

    function reset() {
      st = { t: 0, lv: 0, fast: 0, slow: 0, hi: 0, lo: 0, heardFor: 0, bass: 0, bassHi: 0, bassMin: 1, breathe: 0, sparkle: 0, flash: 0,
        spin: P.spin.soft, build: 0, wind: 0, drop: 0, quietFor: 0, thinFor: 0, fullFor: 0, armedUntil: -1e9 };
      hist = [];                                    // [{ t, v }]: the fast energy, oldest first (for the rise)
      drops = [];                                   // when the last drops were
    }
    reset();

    /** forget the build: the rise, the break, the build itself, and the armed drop */
    function forget() { hist = []; st.build = 0; st.thinFor = 0; st.fullFor = 0; st.bassMin = 1; st.armedUntil = -1e9; }

    /** the mean of the remembered energy from `a` s ago to `b` s ago (null when it does not remember that far) */
    function mean(t, a, b) {
      if (!hist.length || hist[0].t > t - a + P.build.every) return null;
      let s = 0, n = 0;
      for (const h of hist) if (h.t > t - a && h.t <= t - b + 1e-6) { s += h.v; n++; }
      return n ? s / n : null;
    }

    /** 0..1: how much of a rise the last few seconds were */
    function riseNow(t) {
      const B = P.build;
      const m = [];
      for (let i = 0; i < B.blocks; i++) {
        const v = mean(t, (i + 1) * B.block, i * B.block);
        if (v === null) return 0;
        m.push(v);                                  // (newest first)
      }
      const all = m[0] - m[B.blocks - 1];
      if (!(all > 1e-6) || !(B.share > 0)) return 0;
      let steady = 1;
      for (let i = 1; i < B.blocks; i++) steady = Math.min(steady, clamp(2 * (m[i - 1] - m[i]) / (all * B.share) - 1, 0, 1));
      return steady * clamp(all / Math.max(B.riseFull * st.hi, 1e-6), 0, 1);
    }

    /** 0..1: how much of a build the break it is in is */
    function breakNow() {
      const K = P.brk, into = st.thinFor - K.after;
      if (into < 0) return 0;
      const up = clamp(K.ramp > 0 ? into / K.ramp : 1, 0, 1);
      return up * (1 - clamp((st.thinFor - K.long) / Math.max(K.fade, 1e-6), 0, 1));
    }

    /** may a drop fire now: not two close together, not more than a few a minute */
    function allowed(t) {
      const D = P.drop;
      while (drops.length && (drops[0] <= t - D.window || drops[0] > t)) drops.shift();
      return drops.length < D.most && (!drops.length || t - drops[drops.length - 1] >= D.gap);
    }

    function step(t, dt, au) {
      dt = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? dt : 0;
      t = typeof t === 'number' && Number.isFinite(t) ? t : st.t + dt;
      const a = au && typeof au === 'object' ? au : {};
      const level = unit(a.level), bass = unit(a.bass), high = unit(a.high), kick = unit(a.kickNow);
      const G = P.energy, E = G.level * level + G.bass * bass + G.high * high;

      // a sleep (or the time going back): what it remembered is not this music any more
      const slept = dt > P.gap || t < st.t - 1e-6;
      if (slept) { forget(); st.flash = 0; st.drop = 0; st.lv = level; st.heardFor = 0; }
      st.t = t;

      // quiet: nothing is armed out of silence
      st.quietFor = level < P.quiet.level ? st.quietFor + dt : 0;
      const quiet = st.quietFor >= P.quiet.after;
      if (quiet) { forget(); st.heardFor = 0; }

      // the kick
      st.flash = fade(st.flash, dt, P.flashDecay);
      if (kick > 0) st.flash = Math.max(st.flash, clamp(lerp(P.flashFloor, 1, kick), 0, 1));

      // the drop: the music is back (against the song's full, and over what it just was), after a break or a build
      // (the first frame of a song: its energy is where it starts, not a rise from nothing)
      const first = st.heardFor <= 0 && !quiet && dt > 0;
      if (first) { st.fast = E; st.slow = E; st.hi = E; st.lo = E; st.bass = bass; st.bassHi = bass; }
      if (!quiet) st.heardFor += dt;
      const D = P.drop, was = st.slow, full = st.hi;
      st.fast = ease(st.fast, E, dt, G.fast, G.fast);
      st.slow = ease(st.slow, E, dt, G.slow, G.slow);
      st.drop = fade(st.drop, dt, D.decay);
      // a break counts when the bass was gone in it, or when it was a long one
      const broke = st.thinFor >= D.brk && (st.bassMin <= D.bassGone || st.thinFor >= D.longBrk);
      const primed = (broke && st.heardFor >= D.heard) || t <= st.armedUntil;
      const back = full > 0 && E >= D.back * full && E - was >= D.jump * full;
      const dropped = !slept && !quiet && !first && dt > 0 && primed && back && allowed(t);
      if (dropped) { st.drop = 1; drops.push(t); forget(); }

      // the song's full and thin (both let go in `memory` s), and where the energy is between them
      const k = part(dt, G.memory);
      st.hi = Math.max(st.hi + (st.slow - st.hi) * k, st.slow);
      st.bass = ease(st.bass, bass, dt, G.bassTau, G.bassTau);
      st.bassHi = Math.max(st.bassHi + (st.bass - st.bassHi) * k, st.bass);
      st.lo = Math.min(st.lo + (st.slow - st.lo) * k, st.slow);
      st.lv = ease(st.lv, level, dt, P.levelTau, P.levelTau);
      const span = st.hi - st.lo, place = span > 1e-6 ? clamp((st.slow - st.lo) / span, 0, 1) : 0;
      const sure = clamp((span / Math.max(st.hi, 1e-6) - P.range.min) / Math.max(P.range.full - P.range.min, 1e-6), 0, 1);
      const how = clamp(lerp(st.lv, place, sure), 0, 1);

      // a break: the energy under the song's full for a while (a moment over it does not end it)
      if (!dropped && !quiet && dt > 0) {
        if (st.fast < P.brk.under * st.hi) {
          st.thinFor += dt; st.fullFor = 0;
          st.bassMin = Math.min(st.bassMin, st.bassHi > 1e-6 ? st.bass / st.bassHi : 1);
        } else { st.fullFor += dt; if (st.fullFor >= P.brk.grace) { st.thinFor = 0; st.bassMin = 1; } }
      }

      // what it remembers for the rise
      if (dt > 0 && !quiet && (!hist.length || t - hist[hist.length - 1].t >= P.build.every - 1e-6)) {
        hist.push({ t, v: st.fast });
        const keep = P.build.block * P.build.blocks + 2 * P.build.every;
        while (hist.length && hist[0].t < t - keep) hist.shift();
      }

      // the build (0 in the frame of the drop, and when quiet)
      const rise = dropped || quiet ? 0 : riseNow(t), want = dropped || quiet ? 0 : Math.max(rise, breakNow());
      st.build = clamp(ease(st.build, want, dt, P.build.up, P.build.down), 0, 1);
      if (rise >= D.arm) st.armedUntil = t + D.hold;      // (a rise arms the drop; a break has its own rule above)
      st.wind = clamp(ease(st.wind, smooth(st.build), dt, P.wind.up, P.wind.down), 0, 1);

      // bass and highs; when it is quiet it breathes by itself
      const idleT = st.quietFor - P.quiet.after;
      const own = quiet ? P.idle.amp * (0.5 - 0.5 * Math.cos((2 * Math.PI * idleT) / P.idle.period)) : 0;
      st.breathe = clamp(ease(st.breathe, Math.max(bass, own), dt, P.breathe.up, P.breathe.down), 0, 1);
      st.sparkle = clamp(ease(st.sparkle, high, dt, P.sparkle.up, P.sparkle.down), 0, 1);

      // spin: by where the music is in the song's range; faster in a build; thrown to the top by the drop
      const S = P.spin, throwK = clamp(D.spin, 0, 1);
      const playing = lerp(lerp(S.soft, S.loud, how), S.max, Math.max(st.build, throwK * st.drop));
      const goal = quiet ? S.idle : playing;
      st.spin = clamp(toward(st.spin, goal, dt * (goal > st.spin ? S.up : S.down)), S.idle, S.max);
      if (dropped) st.spin = clamp(lerp(st.spin, Math.max(st.spin, S.max), throwK), S.idle, S.max);

      return { flash: st.flash, breathe: st.breathe, sparkle: st.sparkle, spin: st.spin, wind: st.wind,
        build: st.build, drop: st.drop, bright: quiet ? 0 : how };
    }

    return { step, reset, params: P };
  }

  return { create, DEFAULTS };
});
