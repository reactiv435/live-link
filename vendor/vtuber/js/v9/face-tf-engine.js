// V9 TRANSFORMS, the brain: WHEN a change of face plays a transform and how far it has got. Pure UMD, no DOM, no clock
// of its own (the page, the tests and the render tool pass the time in seconds).
//
// A FACE is what the avatar page shows: Ryo, Melanie, or the Mask in one of its styles (Classic, Reactiv Core,
// Quantum Flow ...). faceKey(a) names it: 'hero:ryo', 'hero:melanie', 'mask:classic', 'mask:core', 'mask:quantum';
// 'off' (the page shows nothing) and 'cam' (camera mode: his real face) are not faces a transform plays between.
//
//   const d = VTFaceTf.createDirector();
//   d.setCurrent(a)                         the face the page shows now (an `avatar` state as js/logic.js reads it)
//   d.offer(msg, a, now, env) -> actions    every message before it is delivered. env = { kind, canRun, beat, onBeat }
//   d.tick(now, env) -> { sample, actions } once a frame.  env = { ready (the new face has drawn), canRun }
//   d.pause(now)                            a frame the page cannot draw yet (its layer is being made, the old picture
//                                           is not there): the run does not move on (no jump when it can draw again)
//   actions: { do: 'deliver', msg } | { do: 'swap', msg } (keep the old picture NOW, then deliver) | { do: 'end' }
//   sample:  { kind, u 0..1, dir, swapped, hold, held (s of hold so far), t (s since it began), seed } | null (nothing runs: nothing is drawn)
//
// THE RULES (V9-TRANSFORMS-NOTES.md)
//   - Only a change between two faces plays one. OFF, ON, camera mode (in or out) and every other message go through at
//     once, exactly as before. OFF and camera mode also stop a running transform on the spot.
//   - The old face stays live until the SWAP point (its own picture, drawn by its own renderer); there the page keeps
//     its last picture and the message goes through; from then on the new face is live. The transform HOLDS at its
//     cover point until the new face has drawn (at most HOLD_MAX s), so a face that is still loading never pops in.
//   - A second change while one runs: before the swap the new target simply replaces the old one (back to where it
//     came from = it runs backwards and ends where it started); after the swap the latest change waits and plays as
//     soon as this one is done. Many presses = one more transform, to the last of them.
//   - "Land on the beat": the moment of each transform (its LAND point) is put on the next bar line in reach, else the
//     next beat (the show opening's own rule, js/v9-show-engine.js); no beat = at once.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceTf = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const Open = (typeof module === 'object' && module && module.exports && typeof require === 'function') ? require('../v9-show-engine.js') : root.VTShowOpen;

  const KINDS = ['scan', 'embers', 'shatter', 'portal'];
  // dur: seconds from start to done (without a hold). swap: where the old face's picture is kept and the message goes
  // through. hold: where it waits for the new face. land: the moment that goes on the beat.
  const TIMES = {
    scan: { dur: 1.2, swap: 0, hold: 0, land: 0.5 },
    embers: { dur: 1.35, swap: 0.12, hold: 0.14, land: 0.55 },
    shatter: { dur: 1.25, swap: 0.1, hold: 0.11, land: 0.82 },
    portal: { dur: 1.1, swap: 0, hold: 0, land: 0.55 },
  };
  const HOLD_MAX = 2.5, REVERSE_SPEED = 1.6;
  // V9 SHOW BOARD, FINE CONTROLS (js/v9/fx-tune.js): a transform's speed (1 = today's times exactly; not loaded = 1)
  const timesOf = (k) => { const F = root && root.VTFxTune, sp = F && typeof F.get === 'function' ? F.get(k).speed : 1; return sp === 1 || !(sp > 0) ? TIMES[k] : Object.assign({}, TIMES[k], { dur: TIMES[k].dur / sp }); };
  const pick = (k, offered) => (KINDS.includes(k) && (!offered || offered.includes(k)) ? k : 'scan');

  function faceKey(a) {
    if (!a || !a.on) return 'off';
    if (a.mask) return a.camMode ? 'cam' : 'mask:' + (a.maskStyle || 'classic') + (a.maskVisual ? '+' + a.maskVisual : '');      // >>> V9 JOURNEY: a visual in the face's place is a face of its own ('mask:core+wormhole'), so going to it and back is a transform <<<
    return 'hero:' + (a.character || 'ryo');
  }
  const isFace = (k) => k !== 'off' && k !== 'cam';

  /** when the transform starts so that its land point falls on the beat (t when there is no beat, or not asked) */
  function startFor(kind, t, beat, onBeat) {
    const T = timesOf(kind);
    if (!onBeat || !beat || !Open || typeof Open.landing !== 'function') return { at: t, on: 'now' };
    const lead = T.land * T.dur, L = Open.landing(t, lead, beat);
    return { at: Math.max(t, L.at - lead), on: L.on, land: L.at };
  }

  // RULING R25: a cable look with hooks (look.hooks {gear, cable, backdrop, glow}: Matrix Link, Ethereal Bind) under a
  // face transform. The look being left fades its extras out, the look arriving fades them in; the two weights cross at
  // the midpoint (both 0.5 at u = 0.5) and always add up to 1, so two looks' hooks are never drawn in full at once.
  //   hookMix(u)            -> { out, in }  (u = how far the transform has got, 0..1; nothing given = done)
  //   hookWeight(run, look) -> 0..1, the weight for the hook extras of the Mask style `look` while `run` (director.run)
  //                            runs; 1 when nothing runs, and for a look that is neither being left nor arriving
  const smooth01 = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  function hookMix(u) {
    const w = smooth01(u == null ? 1 : Number.isFinite(+u) ? +u : 0);
    return { out: 1 - w, in: w };
  }
  function hookWeight(run, look) {
    if (!run || !look) return 1;
    const k = 'mask:' + look, m = hookMix(run.u);
    if (run.from === k && (run.to !== k || run.dir < 0)) return m.out;     // the look being left (also on the way back)
    if (run.to === k && run.from !== k) return m.in;                       // the look arriving
    return 1;
  }

  function createDirector() {
    let cur = 'off', R = null, queued = null, seed = 0;
    const deliver = (msg, a) => { if (a) cur = faceKey(a); return { do: 'deliver', msg }; };
    function begin(kind, msg, a, now, beat, onBeat) {
      const k = pick(kind), s = startFor(k, now, beat, onBeat);
      R = { kind: k, T: timesOf(k), from: cur, to: faceKey(a), msg, a, t0: s.at, on: s.on, phase: now >= s.at ? 'run' : 'lead', u: 0, dir: 1, swapped: false, held: 0, last: now, began: now, seed: ++seed };
      return R;
    }
    function offer(msg, a, now, env = {}) {
      if (!msg || msg.t !== 'avatar' || !a) return [{ do: 'deliver', msg }];
      const key = faceKey(a);
      // OFF, camera mode (in or out), a page that was OFF: at once, and nothing keeps running
      if (!isFace(key) || !isFace(cur) || (R && !isFace(R.from))) {
        const out = R && !R.swapped && R.msg ? [deliver(R.msg, R.a)] : [];      // what waited goes through first (nothing is lost)
        R = null; queued = null; out.push(deliver(msg, a)); return out;
      }
      if (!R) {
        if (key === cur || !env.canRun) return [deliver(msg, a)];
        begin(env.kind, msg, a, now, env.beat, env.onBeat);
        return [];
      }
      if (!R.swapped) {
        if (key === R.from) {               // back to where it came from, before anything was swapped
          if (R.phase === 'lead' || R.u <= 0) { R = null; return [deliver(msg, a)]; }
          R.dir = -1; R.msg = null; R.a = null; R.to = key;
          return [deliver(msg, a)];
        }
        R.to = key; R.msg = msg; R.a = a; R.dir = 1;      // a newer target (or the same one, newer): it replaces the waiting one
        return [];
      }
      if (key === cur) { queued = null; return [deliver(msg, a)]; }   // the face it is changing to: nothing more to wait for
      queued = { msg, a, kind: env.kind, beat: env.beat || null, onBeat: !!env.onBeat };     // its own kind and beat (fix round 1, I1)
      return [];
    }
    function tick(now, env = {}) {
      const out = [];
      if (!R) return { sample: null, actions: out };
      const dt = clamp(now - R.last, 0, 0.1); R.last = now;
      if (R.phase === 'lead') { if (now < R.t0) return { sample: null, actions: out }; R.phase = 'run'; }
      const T = R.T;
      if (R.dir > 0) {
        let u = R.u + dt / T.dur;
        if (!R.swapped && u >= T.swap) { u = Math.max(u, T.swap); R.swapped = true; R.held = 0; out.push({ do: 'swap', msg: R.msg }); cur = R.to; R.msg = null; }
        if (R.swapped && u >= T.hold && !env.ready && R.held < HOLD_MAX) {
          if (R.u >= T.hold) R.held += dt;
          u = Math.max(R.u, Math.min(u, T.hold));
        }
        R.u = Math.min(1, u);
      } else R.u = Math.max(0, R.u - dt * REVERSE_SPEED / T.dur);
      // the run is also given up when it has taken far too long (a page that stopped drawing): what waits goes through
      const tooLong = now - R.began > T.dur + HOLD_MAX + 2 + (R.t0 - R.began);
      const sample = { kind: R.kind, u: R.u, dir: R.dir, swapped: R.swapped, hold: R.swapped && R.u >= T.hold - 1e-9 && R.u <= T.hold + 1e-9 && !env.ready, held: R.held, t: now - R.t0, seed: R.seed, on: R.on };
      if ((R.dir > 0 && R.u >= 1) || (R.dir < 0 && R.u <= 0) || tooLong) {
        if (!R.swapped && R.msg) out.push(deliver(R.msg, R.a));
        R = null; out.push({ do: 'end' });
        const q = queued; queued = null;
        if (q) {
          if (faceKey(q.a) !== cur && env.canRun !== false) { begin(q.kind, q.msg, q.a, now, q.beat, q.onBeat); }
          else out.push(deliver(q.msg, q.a));
        }
      }
      return { sample, actions: out };
    }
    return {
      offer, tick,
      setCurrent(a) { cur = faceKey(a); },
      /** stop everything at once (the page went away, a kill switch): what waits is handed back to be delivered */
      /** the page cannot draw this frame yet: the run's clock stands still (a lead that waits for the beat goes on) */
      pause(now) {
        if (!R) return;
        const from = R.phase === 'lead' ? Math.max(R.last, R.t0) : R.last, d = Math.max(0, now - from);
        R.last = now; R.t0 += d; R.began += d;
      },
      abort() { const left = []; if (R && !R.swapped && R.msg) left.push(deliver(R.msg, R.a)); if (queued) left.push(deliver(queued.msg, queued.a)); R = null; queued = null; return left; },
      get running() { return !!R; },
      get current() { return cur; },
      get run() { return R ? { kind: R.kind, from: R.from, to: R.to, u: R.u, dir: R.dir, swapped: R.swapped, phase: R.phase, on: R.on, t0: R.t0, held: R.held, seed: R.seed } : null; },
      /** Ruling R25: the weight for the hook extras of the Mask style `look` now (hookWeight above) */
      hookWeight(look) { return hookWeight(R ? { from: R.from, to: R.to, u: R.u, dir: R.dir } : null, look); },
      get queued() { return queued ? faceKey(queued.a) : null; },
      /** the state it is changing to (as js/logic.js reads it) */
      get target() { return R ? R.a || null : null; },
    };
  }

  return { KINDS, TIMES, HOLD_MAX, pick, faceKey, isFace, startFor, hookMix, hookWeight, createDirector };
});
