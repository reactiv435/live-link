// V9 GALAXY: the galaxy's FORMS (none, galaxy, black hole, supernova) and the changes between them. Pure UMD, no DOM,
// no drawing, no clock of its own (every call is given the time).
//
//   const gs = VTGalaxyState.create();
//   gs.request({ form: 'galaxy' | 'blackhole' | 'supernova' | 'dismiss', src: 'key' | 'hand' | 'chat' | 'gift' | 'vote' | 'fight' }, tSeconds)  -> true if it was taken
//   const o = gs.step(tSeconds, dt, s, au);      // s: the gesture reader's step() result (hand-gestures.js); au (optional): { kickNow }
//   o = { form: 'none' | 'galaxy' | 'blackhole' | 'supernova', k, phase: 'none' | 'in' | 'hold' | 'out', p, from, events }
//   o.events = [{ type: 'spawn' | 'form' | 'hit' | 'reform' | 'dismiss', form, src }]
//
// The rules:
//   - Only HIS KEY calls it up and sends it away (src 'key'). No hand, chat or gift ever does.
//   - While it is out: both fists held 0.5 s crush it into a BLACK HOLE; both hands bursting open from fists, or a palm
//     push while BOTH hands are open and seen by the camera, is a SUPERNOVA (from the galaxy or the black hole), which
//     re-forms into the galaxy by itself in 2.5 s.
//   - While anything is changing ('in' / 'out') every ask is refused: a mashed key does nothing twice.
//   - Two form changes are at least 3 s apart (the cooldown), whoever asks. His key's spawn and dismiss are never held back
//     by it, and neither is his hands' supernova out of the black hole (crush, then burst).
//   - A form change is a build-up, the HIT, then a settle (a fixed length, measured from the hit). With no music given
//     (no `au`) the hit is at the end of the build-up. With music it lands on the first kick between lockMin and kickLock
//     (0.1 .. 0.4 s) after the start (a kick before lockMin lands at lockMin); with no kick it lands at kickLock.
//   - phase 'in': `form` is the form it is turning into, `from` the one it was; p runs 0..1 over the whole change and the
//     hit is at p = build / (build + settle) (p waits there for a kick). 'hold': p = 1. 'out': p runs 0..1 while it
//     collapses. k = how much of it is there.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTGalaxyState = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (x) => x * x * (3 - 2 * x);

  const DEFAULTS = {
    spawn: 1.0,                                     // s: the bloom when his key calls it up
    dismiss: 0.6,                                   // s: it collapses to a point and fades
    fistHold: 0.5,                                  // s both fists must be held = black hole
    // a burst open from fists: both hands were fists for at least `fist` s, and both are open no later than `within` s after that
    // a burst that cannot be taken (the cooldown, a change going on) lapses `lapse` s after it was made; not while it is the black hole (crush, then burst)
    burst: { fist: 0.15, within: 0.25, lapse: 0.5 },
    reform: 2.5,                                    // s from the supernova's start until it is the galaxy again
    cooldown: 3.0,                                  // s between two form changes
    build: { blackhole: 0.4, supernova: 0.25, galaxy: 0.4 },   // s of build-up before the hit (never longer than kickLock)
    settle: { blackhole: 0.8, galaxy: 0.8 },        // s after the hit (the supernova's is the rest of `reform`)
    kickLock: 0.4,                                  // s: with music, the hit waits this long (from the start of the change) for a kick
    lockMin: 0.1,                                   // s of build-up there always is: an earlier kick lands here
  };
  const FORMS = ['galaxy', 'blackhole', 'supernova'];
  const SRCS = ['key', 'hand', 'chat', 'gift', 'vote', 'fight'];

  function create({ params = null } = {}) {
    const P = Object.assign({}, DEFAULTS, params);
    const st = { form: 'none', phase: 'none', from: 'none', src: 'key', t0: 0, build: 0, settle: 0, hitT: null, kickT: null, changedAt: -1e9, fistsAt: -1e9, burst: false, burstAt: 0 };
    let queue = [];

    function begin(form, src, t, build, settle) {
      st.from = st.form; st.form = form; st.src = src; st.phase = 'in'; st.t0 = t; st.build = build; st.settle = settle; st.hitT = build > 0 ? null : t; st.kickT = null;
    }

    function request(q, t) {
      if (!q || !SRCS.includes(q.src) || !Number.isFinite(t)) return false;
      if (st.phase === 'in' || st.phase === 'out') return false;                  // one change at a time
      if (q.form === 'dismiss') {
        if (st.form === 'none' || q.src !== 'key') return false;
        st.phase = 'out'; st.src = q.src; st.t0 = t;
        queue.push({ type: 'dismiss', form: st.form, src: q.src });
        return true;
      }
      if (!FORMS.includes(q.form) || q.form === st.form) return false;
      if (st.form === 'none') {
        if (q.form !== 'galaxy' || q.src !== 'key') return false;                 // only his key calls it up, and as a galaxy
        begin('galaxy', q.src, t, 0, P.spawn);
        queue.push({ type: 'spawn', form: 'galaxy', src: q.src });
        return true;
      }
      // (crush, then burst: his hands' supernova out of the black hole does not wait for the cooldown)
      const crushBurst = q.src === 'hand' && q.form === 'supernova' && st.form === 'blackhole';
      if (!crushBurst && t - st.changedAt < P.cooldown) return false;
      const build = Math.min(P.build[q.form], P.kickLock);
      begin(q.form, q.src, t, build, q.form === 'supernova' ? Math.max(0, P.reform - build) : P.settle[q.form]);
      st.changedAt = t;
      queue.push({ type: 'form', form: q.form, src: q.src });
      return true;
    }

    /** what his hands ask for (only while it is out and settled) */
    function hands(t, s) {
      const hs = (s && s.hands ? s.hands : []).filter((h) => h.on).slice(0, 2);
      const both = (pose) => hs.length === 2 && hs[0].pose === pose && hs[1].pose === pose;
      const fistFor = both('fist') ? Math.min(hs[0].poseFor, hs[1].poseFor) : 0;
      // a burst open from fists stays asked for while both hands stay open, until it is taken; it is dropped when a hand
      // is neither a fist nor open, when there is no galaxy, and after `lapse` s (but it waits for a black hole to form)
      if (fistFor >= P.burst.fist) { st.fistsAt = t; st.burst = false; }
      else if (both('open')) { if (t - st.fistsAt <= P.burst.within && !st.burst) { st.burst = true; st.burstAt = t; } }
      else if (!(hs.length === 2 && hs.every((h) => h.pose === 'fist' || h.pose === 'open'))) st.burst = false;      // (fistsAt stays: a frame or two of a loose hand on the way open is still a burst)
      if (st.form === 'none' || (st.form !== 'blackhole' && t - st.burstAt > P.burst.lapse)) st.burst = false;
      if (st.phase !== 'hold') return;
      // a push counts only while BOTH hands are open and seen (a one-hand push, or one beside a hand the reader only
      // holds through a dropout, was a false supernova on his talking clips)
      const seen2 = both('open') && hs.every((h) => h.seen !== false);
      const push = seen2 && ((s && s.events) || []).some((e) => e.type === 'push');
      if (st.burst || push) { if (request({ form: 'supernova', src: 'hand' }, t)) { st.burst = false; st.fistsAt = -1e9; } }
      else if (fistFor >= P.fistHold) request({ form: 'blackhole', src: 'hand' }, t);
    }

    function step(t, dt, s, au) {
      hands(t, s);
      const ev = queue; queue = [];
      let p = st.phase === 'hold' ? 1 : 0, k = st.form === 'none' ? 0 : 1;
      if (st.phase === 'in') {
        const total = st.build + st.settle, hitP = total > 0 ? st.build / total : 0;
        if (st.hitT === null) {
          // no music: at the end of the build-up. Music: on the first kick from lockMin on, at the latest at kickLock
          const last = st.t0 + (au ? Math.max(st.build, P.kickLock) : st.build);
          if (au && au.kickNow > 0 && st.kickT === null) st.kickT = Math.max(t, st.t0 + P.lockMin);
          const at = st.kickT !== null && st.kickT < last ? st.kickT : last;
          if (t >= at) { st.hitT = at; ev.push({ type: 'hit', form: st.form, src: st.src }); }
        }
        p = st.hitT === null ? hitP * clamp((t - st.t0) / st.build, 0, 1) : st.settle > 0 ? hitP + (1 - hitP) * clamp((t - st.hitT) / st.settle, 0, 1) : 1;
        if (p >= 1) {
          p = 1; st.phase = 'hold';
          if (st.form === 'supernova') { st.from = 'supernova'; st.form = 'galaxy'; ev.push({ type: 'reform', form: 'galaxy', src: st.src }); }
        } else if (st.from === 'none') k = smooth(p);
      } else if (st.phase === 'out') {
        p = P.dismiss > 0 ? clamp((t - st.t0) / P.dismiss, 0, 1) : 1;
        if (p >= 1) { st.from = st.form; st.form = 'none'; st.phase = 'none'; p = 0; k = 0; } else k = 1 - smooth(p);
      }
      return { form: st.form, k, phase: st.phase, p, from: st.from, events: ev };
    }

    return { request, step, params: P, reset() { Object.assign(st, { form: 'none', phase: 'none', from: 'none', hitT: null, changedAt: -1e9, fistsAt: -1e9 }); queue = []; } };
  }

  return { create, DEFAULTS };
});
