// V9 GALAXY: HOW IT MOVES under his hands (where the galaxy is, how big, how it leans and spins, what his hands are
// doing to it). Pure UMD, no DOM, no drawing, no clock of its own (every call is given the time).
//
//   const gc = VTGalaxyControl.create();
//   const o = gc.step(tSeconds, dt, s, u, form);
//     s: the gesture reader's step() result (hand-gestures.js); u: its control()'s result (may be null);
//     form: the galaxy's form from galaxy-state.js ('none' = it is not out)
//   o = { x, y, r, tilt: [rx, ry], spin, dir, grab, flying, back, touches: [{ id, x, y, k }], stretch, charge, held, events }
//   o.events = [{ type: 'grab' | 'release' | 'throw' | 'catch' | 'touch' | 'back', ... }]
//
// x, y are picture units (0..1 across and down the picture); r and every distance are picture heights.
// The rules:
//   - Not out ('none'): it waits where it will bloom: at his most open hand if a hand is up, else in front of his chest.
//   - Both hands up and MEANT (each an open palm, a fist or a pinch): it sits between them. Loose, talking hands, one
//     hand or none: it FLOATS where it is. It follows through a critically damped spring, so shaky tracking does not
//     shake it.
//   - A PINCH grabs it (any pinch; it comes to the pinch). Letting go fast THROWS it: it flies out, slows, curves round
//     and is back at the throwing hand's place within 2.5 s (a boomerang). An open palm it passes catches it early, and
//     so does a new pinch.
//   - TWO PINCHES stretch it: its size follows how far apart they are, from the size it has. Two OPEN hands apart /
//     together do the same (so opening his fingers after a stretch does not undo it).
//   - While it floats, a fingertip inside it (a pointing finger, or an open hand's index finger) is a TOUCH.
//   - The spin's direction (the twist) and the charge are control()'s: they are passed on.
//   - LOST TRACKING: the gesture reader already holds a lost hand in its place and pose for 2 s (it is still `on`, but
//     not `seen`), so a grab holds through a dropout by itself. Added here: a flight never needs a hand (it comes back
//     to the last place the throwing hand was), and hands that are only held do not catch it, touch it or pull it between them.
//   - held = he has it (a grab, or both meant hands round it): chat may not move or resize it then. Loose hands never hold it.
//   - tilt: two small angles (radians) for the drawing to add to the disc's own tilt. ry banks it with the line between
//     his two hands (his picture-right hand higher = positive); rx follows how high it is held (below the middle of
//     the picture = positive: seen more from above).
//   - spin: how fast and which way it turns, 1 = its own speed (faster with a charge and in flight; the sign is dir).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTGalaxyControl = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = (v, to, dt, rate) => v + (to - v) * (1 - Math.exp(-dt * rate));

  const DEFAULTS = {
    rest: [0.5, 0.62],                              // where it blooms with no hand up: in front of his chest
    // its radius: at rest; floor .. ceil = the smallest and biggest his hands can make it (a 0.56 diameter fits the
    // 9:16 picture)
    r: { rest: 0.11, floor: 0.03, ceil: 0.28, rate: 7 },
    // (fix 1, B: his hands "didn't feel up to par") was 9 / 6: a third of a second behind his pinch. 18 / 18: about 0.09 s
    // behind, still critically damped (no overshoot). Proved by tools/v9-galaxy-gestures.mjs feel (review/V9-GALAXY-NOTES.md)
    spring: { free: 18, grab: 18 },                 // 1/s: how stiffly it follows (critically damped)
    pinchFor: 0.05,                                 // s a pinch must be held before it grabs (was 0.14)
    // two pinches, or two open hands: the size times (their distance now / at the start), that ratio held to min .. max
    stretch: { min: 0.4, max: 2.5 },
    // a throw: the hand's speed averaged over `over` s (the fastest such stretch of the last `lookback` s: the reader
    // sees the fingers open a moment after the flick's fastest point) must be above `speed` picture heights a second
    // a frame the camera drops is skipped; after `gap` s unseen (the reader's glideAfter) the speed starts afresh.
    // blur: the let-go may come up to this long after the pinching hand was last seen and still throw (a fast flick
    // blurs, and the tracker loses the hand right at the end of it)
    // lost / glide: found again after a loss longer than `lost` s, the reader GLIDES the hand back from where it held it
    // for `glide` s (its own `glide`), squeezing the way the hand went while it was lost into that moment: not his
    // hand's speed (a let-go just after it threw the galaxy away by itself), so those frames are skipped
    throw: { speed: 0.55, over: 0.1, lookback: 0.3, gap: 0.10, blur: 0.25, lost: 0.2, glide: 0.15 },
    // the flight lasts base + perSpeed * speed seconds (at most max), reaches at most `reach` and stays `edge` inside
    // the picture; curve = how far it swings sideways, as a part of how far it goes; home = the fastest (picture
    // heights a second) the place it comes back to follows the hand, so a hand found again elsewhere is no jump
    fly: { base: 1.2, perSpeed: 0.5, max: 2.3, reach: 0.36, curve: 0.4, edge: 0.08, home: 0.5 },
    // an open palm within r of it catches it, from `after` s into the flight; the hand that threw it only once `own`
    // of the flight is over (on the way back)
    palm: { r: 0.12, after: 0.15, own: 0.4 },
    touch: { out: 1.12, rest: 0.3 },                // a touch ends outside r * out; s between two touch events of a hand
    tilt: { bank: 0.8, lift: 0.8, max: 0.6, rate: 6 },
    spin: { charge: 0.8, fly: 1.5, rate: 4 },
  };
  const B_TOP = 27 / 256, B_AT = 0.25;              // the flight's out-and-back curve t(1-t)^3: its top, and where it is

  /** params over DEFAULTS, one level deep (so { fly: { reach: 0.3 } } keeps the rest of fly) */
  function merged(params) {
    const P = {};
    for (const k of Object.keys(DEFAULTS)) {
      const d = DEFAULTS[k], p = params ? params[k] : undefined;
      if (Array.isArray(d)) P[k] = (Array.isArray(p) ? p : d).slice();
      else if (typeof d === 'object') P[k] = Object.assign({}, d, p && typeof p === 'object' ? p : null);
      else P[k] = p === undefined ? d : p;
    }
    return P;
  }

  function create({ params = null } = {}) {
    const P = merged(params);
    // X, Y: where it is, in picture heights (X = x * aspect), with its speed; aX, aY: where it floats
    const st = {
      out: false, X: 0, Y: 0, vX: 0, vY: 0, aX: 0, aY: 0, r: P.r.rest, size: P.r.rest, grab: 0, grabIds: [],
      d0: 0, size0: 0, sizing: '', hist: [], glideEnd: -1e9, fly: null, touch: {}, tilt: [0, 0], spin: 1,
    };

    /** not out: it waits where it will bloom */
    function wait(hs, asp, dir) {
      let best = null, most = -1;
      for (const h of hs) {
        const open = (h.pose === 'open' ? 2 : 0) + (h.f && h.f.straight ? Math.min.apply(null, h.f.straight) : 0);
        if (open > most) { most = open; best = h; }
      }
      st.X = (best ? best.x : P.rest[0]) * asp; st.Y = best ? best.y : P.rest[1];
      Object.assign(st, {
        out: false, vX: 0, vY: 0, aX: st.X, aY: st.Y, r: P.r.rest, size: P.r.rest, grab: 0, grabIds: [],
        sizing: '', hist: [], fly: null, touch: {}, tilt: [0, 0], spin: dir,
      });
    }

    /** the hand's speed when he let go: the fastest stretch of `over` s in the last `lookback` s of the grab */
    function letGoSpeed() {
      const h = st.hist, T = P.throw;
      let best = { sp: 0, vX: 0, vY: 0 };
      for (let j = h.length - 1, i = h.length - 1; j > 0 && h[h.length - 1].t - h[j].t <= T.lookback; j--) {
        while (i > 0 && h[j].t - h[i].t < T.over - 1e-6) i--;
        const span = h[j].t - h[i].t;
        if (span < T.over * 0.6) break;                                  // the grab was shorter than that
        const vX = (h[j].X - h[i].X) / span, vY = (h[j].Y - h[i].Y) / span, sp = Math.hypot(vX, vY);
        if (sp > best.sp) best = { sp, vX, vY };
      }
      return best;
    }

    /** thrown: the flight is laid out here, once; it needs no hand after this */
    function launch(t, hand, v, asp) {
      const F = P.fly, T = clamp(F.base + F.perSpeed * v.sp, F.base, F.max);
      const f = { t0: t, T, X0: st.X, Y0: st.Y, id: hand.id, side: hand.side, hX: hand.x * asp, hY: hand.y, back: false };
      // it swings to the side that has more room (towards the middle of the picture)
      let nX = -v.vY / v.sp, nY = v.vX / v.sp;
      if (nX * (0.5 * asp - st.X) + nY * (0.5 - st.Y) < 0) { nX = -nX; nY = -nY; }
      // the way out and round at his hand's full speed: d(q) = v T b(q) + n c(q); it is flown k times that (k <= 1)
      const top = v.sp * T * B_TOP, way = (q) => {
        const b = q * (1 - q) * (1 - q) * (1 - q), c = 16 * q * q * (1 - q) * (1 - q) * top * F.curve;
        return [v.vX * T * b + nX * c, v.vY * T * b + nY * c];
      };
      // k: not further than `reach`, and no point of the path nearer than `edge` to the picture's edge
      let k = Math.min(1, F.reach / top);
      const lim = [[F.edge * asp, (1 - F.edge) * asp], [F.edge, 1 - F.edge]];
      for (let i = 1; i < 16; i++) {
        const q = i / 16, a = (1 - q) * (1 - q) * (1 + 2 * q), d = way(q);
        const base = [f.X0 * a + f.hX * (1 - a), f.Y0 * a + f.hY * (1 - a)];
        for (let ax = 0; ax < 2; ax++) {
          const to = d[ax] > 0 ? lim[ax][1] : lim[ax][0];
          if (d[ax] !== 0 && (base[ax] + k * d[ax] - to) * d[ax] > 0) k = clamp((to - base[ax]) / d[ax], 0, k);
        }
      }
      f.vX = v.vX * k; f.vY = v.vY * k; f.nX = nX * top * F.curve * k; f.nY = nY * top * F.curve * k;
      st.fly = f;
    }

    /** one step of the flight; returns the event that ended it, or null */
    function flight(t, dt, hs, asp) {
      const f = st.fly, q = clamp((t - f.t0) / f.T, 0, 1), m = 1 - q;
      // home: the hand that threw it while it is there, else the last place it was. Home follows the hand no faster
      // than `fly.home`, so a hand that is found again somewhere else draws it there instead of jumping it there
      const home = hs.find((h) => h.id === f.id) || hs.find((h) => h.side === f.side);
      if (home) {
        const dX = home.x * asp - f.hX, dY = home.y - f.hY, d = Math.hypot(dX, dY);
        const k = d > 0 ? Math.min(1, P.fly.home * dt / d) : 0;
        f.hX += dX * k; f.hY += dY * k;
      }
      const a = m * m * (1 + 2 * q), b = q * m * m * m, c = 16 * q * q * m * m;
      const X = f.X0 * a + f.hX * (1 - a) + f.vX * f.T * b + f.nX * c;
      const Y = f.Y0 * a + f.hY * (1 - a) + f.vY * f.T * b + f.nY * c;
      if (dt > 0) { st.vX = (X - st.X) / dt; st.vY = (Y - st.Y) / dt; }
      st.X = X; st.Y = Y; f.back = q > B_AT;
      if (q >= 1) { st.fly = null; st.aX = f.hX; st.aY = f.hY; st.vX = 0; st.vY = 0; return { type: 'back' }; }
      // an open palm it passes catches it (a hand the reader only HOLDS through a dropout does not)
      for (const h of hs) {
        if (h.pose !== 'open' || h.seen === false || t - f.t0 < P.palm.after) continue;
        if (h.id === f.id && q < P.palm.own) continue;
        if (Math.hypot(h.x * asp - X, h.y - Y) > P.palm.r) continue;
        st.fly = null; st.aX = h.x * asp; st.aY = h.y;
        return { type: 'catch', id: h.id };
      }
      return null;
    }

    /** one axis of the critically damped spring towards `to` (exact for any dt) */
    function spring(p, v, to, w, dt) {
      const d = p - to, e = Math.exp(-w * dt), q = (v + w * d) * dt;
      return [to + (d + q) * e, (v - w * q) * e];
    }

    /** where a hand pinches (its palm when the reader gives no pinch point) */
    const pinchOf = (h) => (h.pinchAt && h.pinchAt.length >= 2 ? h.pinchAt : [h.x, h.y]);
    /** how far apart two places are, in picture heights */
    const gap = (a, b, asp) => Math.hypot((a[0] - b[0]) * asp, a[1] - b[1]);
    /** his hands size it: from the size it has when `how` starts, times (their distance now / then) */
    function sizeBy(how, d) {
      if (st.sizing !== how) { st.sizing = how; st.d0 = Math.max(1e-6, d); st.size0 = st.size; }
      const ratio = clamp(d / st.d0, P.stretch.min, P.stretch.max);
      st.size = clamp(st.size0 * ratio, P.r.floor, P.r.ceil);
      return ratio;
    }

    function step(t, dtIn, s, u, form) {
      const asp = s && s.aspect > 0 ? s.aspect : 0.5625, dt = clamp(dtIn || 0, 0, 0.25), ev = [];
      const hs = (s && s.hands ? s.hands : []).filter((h) => h.on).slice(0, 2);
      const dir = u && u.dir === -1 ? -1 : 1, charge = u && Number.isFinite(u.charge) ? clamp(u.charge, 0, 1) : 0;
      if (!form || form === 'none') {
        wait(hs, asp, dir);
        return {
          x: st.X / asp, y: st.Y, r: st.r, tilt: [0, 0], spin: dir, dir, grab: 0, flying: false, back: false,
          touches: [], stretch: 1, charge, held: false, events: ev,
        };
      }
      if (!st.out) wait(hs, asp, dir);                                      // called up with no step before it: the same place
      st.out = true;

      // ---- pinches: one grabs it, two stretch it; letting go fast throws it
      const pins = hs.filter((h) => h.pose === 'pinch' && h.poseFor >= P.pinchFor);
      const ids = pins.map((h) => h.id), was = st.grabIds;
      let stretch = 1;
      if (pins.length) {
        if (!was.length) { ev.push({ type: st.fly ? 'catch' : 'grab', id: ids[0] }); st.fly = null; }
        if (ids.length !== was.length || ids.some((id, i) => id !== was[i])) st.hist = [];
        if (pins.length === 2) stretch = sizeBy('pinch', gap(pinchOf(pins[0]), pinchOf(pins[1]), asp));
        else if (pins[0].seen !== false) {
          // (a frame the camera dropped is skipped: the reader holds the hand still for it. Found again after a loss
          // longer than `lost`, the reader's glide back is skipped too)
          const lastT = st.hist.length ? st.hist[st.hist.length - 1].t : null;
          if (lastT !== null && t - lastT > P.throw.gap) { st.hist = []; if (t - lastT > P.throw.lost) st.glideEnd = t + P.throw.glide; }
          if (t >= st.glideEnd - 1e-9) {
            st.hist.push({ t, X: pins[0].x * asp, Y: pins[0].y });
            while (t - st.hist[0].t > P.throw.lookback + P.throw.over + 0.05) st.hist.shift();
          }
        }
      } else if (was.length) {
        // (unseen for longer than `blur`, as at the end of a dropout: there is no speed to throw with)
        const fresh = st.hist.length && t - st.hist[st.hist.length - 1].t <= P.throw.blur;
        const v = was.length === 1 && fresh ? letGoSpeed() : { sp: 0 };
        const hand = hs.find((h) => h.id === was[0]);
        if (v.sp > P.throw.speed && hand) {
          launch(t, hand, v, asp);
          ev.push({ type: 'throw', id: hand.id, speed: v.sp, vx: v.vX / asp, vy: v.vY });
        } else ev.push({ type: 'release' });
        st.hist = [];
      }
      st.grabIds = ids;
      st.grab = ease(st.grab, pins.length ? 1 : 0, dt, pins.length ? 14 : 4);

      // ---- where it is: in flight on its own path; else through the spring to the pinch, to between his hands, or
      // to where it floats
      if (st.fly) {
        const e = flight(t, dt, hs, asp);
        if (e) ev.push(e);
      }
      const flying = !!st.fly;
      // both hands round it: each one meant (an open palm, a fist, a pinch; loose talking hands never move or hold
      // it), and not both only held by the reader through a dropout (those do not pull it between them)
      const meant = (h) => h.pose === 'open' || h.pose === 'fist' || h.pose === 'pinch';
      const round = !flying && !pins.length && hs.length === 2 && hs.every(meant) && hs.some((h) => h.seen !== false);
      if (!flying) {
        if (pins.length) {
          st.aX = pins.reduce((a, h) => a + pinchOf(h)[0], 0) / pins.length * asp;
          st.aY = pins.reduce((a, h) => a + pinchOf(h)[1], 0) / pins.length;
        } else if (round) { st.aX = (hs[0].x + hs[1].x) / 2 * asp; st.aY = (hs[0].y + hs[1].y) / 2; }
        const w = P.spring.free + (P.spring.grab - P.spring.free) * st.grab;
        [st.X, st.vX] = spring(st.X, st.vX, st.aX, w, dt);
        [st.Y, st.vY] = spring(st.Y, st.vY, st.aY, w, dt);
      }

      // ---- how big: two open hands apart / together (two pinches sized it above)
      const open2 = round && hs[0].pose === 'open' && hs[1].pose === 'open';
      if (open2) sizeBy('open', gap([hs[0].x, hs[0].y], [hs[1].x, hs[1].y], asp));
      else if (pins.length !== 2) st.sizing = '';
      st.r = ease(st.r, st.size, dt, P.r.rate);

      // ---- touches: while it floats, a pointing finger inside it, or the index fingertip of an open hand reaching
      // into it (an open hand whose palm is in it is carrying it, not touching it)
      // (a hand the reader only HOLDS through a dropout is not there: it never starts a touch, as it never catches it;
      // a touch it was already making goes on through the dropped frames, so a dropped frame is never a second touch)
      const held = pins.length > 0 || round, touches = [], touch = {};
      for (const h of hs) {
        const old = st.touch[h.id] || { in: false, at: -9 };
        const reach = h.pose === 'point' || (h.pose === 'open' && Math.hypot(h.x * asp - st.X, h.y - st.Y) > st.r);
        const can = !flying && !held && reach && h.tip && (h.seen !== false || old.in);
        const d = can ? Math.hypot(h.tip[0] * asp - st.X, h.tip[1] - st.Y) : Infinity;
        const inside = d < st.r * (old.in ? P.touch.out : 1);
        touch[h.id] = { in: inside, at: old.at };
        if (!inside) continue;
        const at = { id: h.id, x: h.tip[0], y: h.tip[1] };
        touches.push(Object.assign({ k: clamp(2 * (1 - d / st.r), 0, 1) * (h.k === undefined ? 1 : h.k) }, at));
        if (!old.in && t - old.at > P.touch.rest) { touch[h.id].at = t; ev.push(Object.assign({ type: 'touch' }, at)); }
      }
      st.touch = touch;

      // ---- how it leans and spins
      let bank = 0;
      if (round) {
        const [l, rt] = hs[0].x <= hs[1].x ? [hs[0], hs[1]] : [hs[1], hs[0]];
        const slope = Math.atan2(l.y - rt.y, Math.max(1e-6, (rt.x - l.x) * asp));
        bank = clamp(P.tilt.bank * slope, -P.tilt.max, P.tilt.max);
      }
      st.tilt[0] = ease(st.tilt[0], clamp(P.tilt.lift * (st.Y - 0.5), -P.tilt.max, P.tilt.max), dt, P.tilt.rate);
      st.tilt[1] = ease(st.tilt[1], bank, dt, P.tilt.rate);
      st.spin = ease(st.spin, dir * (1 + P.spin.charge * charge + (flying ? P.spin.fly : 0)), dt, P.spin.rate);

      return {
        x: st.X / asp, y: st.Y, r: st.r, tilt: st.tilt.slice(), spin: st.spin, dir, grab: st.grab, flying,
        back: flying && st.fly.back, touches, stretch, charge, held, events: ev,
      };
    }

    return { step, params: P, reset() { st.out = false; } };          // (the next step starts it afresh)
  }

  return { create, DEFAULTS };
});
