// "Smooth hands" (the switch in the tracker's options, OFF unless he turns it on): the hand model's raw result made
// steadier before it goes to the avatar page as `v8-hands`. Pure UMD (no DOM, no clock of its own): used by the hub
// worker and by the Node tests.
//
//   const hs = VTHandsSmooth.create();
//   hs.setOn(true | false);            // a live flip: the result cross-fades between raw and smooth over ~200 ms
//   hs.active();                       // false = switched off and faded out: the hub then never calls step()
//   const list = hs.step(hands, tMs, w, h);
//       hands: what tracking/lib/raw-pack.js packHands() made, [{ lm, world, handed, score, index }] ([] = no hand,
//       null = the model was not run), tMs: the capture time of that picture, w / h: its size.
//       Returns hands in the same shape (lm / world as Float32Array), at most two.
//
// What it does while it is on:
//   1. TRACKS. Every detection is tied to the hand it was a moment ago (nearest palm, within a reach that grows with
//      the time the hand was lost). A hand keeps its place in the list and its Left / Right label: the label is a slow
//      vote over the model's own labels and cannot flip on one bad frame, and two hands never carry the same label.
//      Two detections on one hand (the model does that) count as one.
//   2. STEADY. The palm's centre and every point's place around that centre are run through One Euro filters whose
//      speeds are measured in PALM LENGTHS per second, so one tuning fits a near hand and a far one. A still hand is
//      held still; a moving hand opens the filter. The palm centre is also carried forward by the lag the filter has
//      at that moment (a few ms, only while it is really moving), so a sweep does not trail behind.
//   3. SHORT GAPS. A hand the model loses for a frame or two is carried on (coasting to a stop) for up to `bridgeMs`,
//      and found again from where it was. A new hand with a low score must be seen twice before it counts.
//      Longer than that the hand is reported gone, exactly as before: the 2 s hold and the glide back are the
//      gesture reader's (js/v9/hand-gestures.js), untouched.
// Nothing here reads a clock, a camera or a file.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VTHandsSmooth = api;
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const PALM = [0, 5, 9, 13, 17];
  const TIPS = [4, 8, 12, 16, 20];
  const WORLD_PALM = 0.09;                          // metres: the palm length the world points are judged against
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);

  const DEFAULTS = {
    fadeMs: 200,                                    // the cross-fade of a live flip
    // One Euro: minCut (Hz) = how hard a still hand is held, beta = how fast the filter opens per palm length / second,
    // dCut (Hz) = how fast the speed itself is believed
    centre: { minCut: 1.1, beta: 1.1, dCut: 3.0 },  // the palm's centre in the picture
    shape: { minCut: 1.3, beta: 1.6, dCut: 2.5 },   // each point around the centre (wrist, knuckles, finger joints)
    tip: { minCut: 1.6, beta: 2.2, dCut: 3.0 },     // the five fingertips: they move the fastest
    depth: { minCut: 0.9, beta: 1.0, dCut: 2.0 },   // each point's depth (the model's noisiest number)
    world: { minCut: 1.3, beta: 1.8, dCut: 2.5 },   // the metric points (what the poses are read from)
    size: { minCut: 0.8, beta: 0.6, dCut: 1.5 },    // the palm length that the speeds are measured in
    lead: { maxMs: 40, lo: 1.5, hi: 5.0 },          // carry the centre forward by the filter's own lag, between lo and hi palm lengths / s
    bridgeMs: 170,                                  // a lost hand is carried on this long ...
    coastMs: 70,                                    // ... coasting to a stop with this time constant
    minSeen: 3,                                     // only a hand seen this often is carried on
    memoryMs: 1200,                                 // how long a lost hand's place and label are remembered
    confirm: { score: 0.5, frames: 2 },             // a new hand under this score must be seen this often
    twin: 0.5,                                      // two detections closer than this (palm lengths) are one hand
    reach: { base: 1.8, perSec: 14, max: 7 },       // how far (palm lengths) a hand may be from where it was
    vote: { tauMs: 400, flipMs: 450, margin: 0.3 }, // the Left / Right label
  };

  const alpha = (cut, dt) => { const r = TAU * cut * dt; return r / (r + 1); };

  /** One Euro on a small vector (one cut-off for the whole vector, from its speed). `scale` = the unit the speed is measured in. */
  function vecEuro(n, p) {
    const x = new Float64Array(n), dx = new Float64Array(n), raw = new Float64Array(n);
    let has = false;
    const f = {
      x, dx, a: 1, speed: 0, inst: 0,      // inst = the speed of the last step alone (shaky, only ever used as a brake)
      reset() { has = false; f.a = 1; f.speed = f.inst = 0; dx.fill(0); },
      has: () => has,
      step(v, dt, scale) {
        if (!has || !(dt > 0)) { for (let i = 0; i < n; i++) x[i] = raw[i] = v[i]; if (!has) dx.fill(0); has = true; f.a = 1; f.inst = 0; return x; }
        const ad = alpha(p.dCut, dt);
        let s2 = 0, r2 = 0;
        for (let i = 0; i < n; i++) { dx[i] += ad * ((v[i] - x[i]) / dt / scale - dx[i]); s2 += dx[i] * dx[i]; const r = (v[i] - raw[i]) / dt / scale; r2 += r * r; raw[i] = v[i]; }
        f.inst = Math.sqrt(r2);
        f.speed = Math.sqrt(s2);
        const a = alpha(p.minCut + p.beta * f.speed, dt);
        for (let i = 0; i < n; i++) x[i] += a * (v[i] - x[i]);
        f.a = a;
        return x;
      },
    };
    return f;
  }

  function create(options) {
    const P = { ...DEFAULTS, ...(options || {}) };
    for (const k of ['centre', 'shape', 'tip', 'depth', 'world', 'size', 'lead', 'confirm', 'reach', 'vote']) P[k] = { ...DEFAULTS[k], ...((options && options[k]) || {}) };
    let want = false, mix = 0, lastT = null, nextId = 1;
    const slots = [null, null];
    const st = { steps: 0, bridged: 0, twins: 0, labelHeld: 0, unconfirmed: 0, reset: 0, tracks: 0 };
    let lastOut = [];

    function mkTrack(d, t, slot) {
      const tr = {
        id: nextId++, slot, born: t, seenAt: t, stepAt: t, seen: 0, run: 0, lost: false, shown: false,
        c: vecEuro(2, P.centre), sz: vecEuro(1, P.size), off: [], z: [], wd: [],
        size: d.s, vote: 0, label: d.label, against: 0, score: d.score, index: d.index, hasWorld: false,
        px: d.c[0], py: d.c[1],
      };
      for (let i = 0; i < 21; i++) { const g = TIPS.includes(i) ? P.tip : P.shape; tr.off.push(vecEuro(2, g)); tr.z.push(vecEuro(1, P.depth)); tr.wd.push(vecEuro(3, P.world)); }
      return tr;
    }

    /** one detection, in picture heights (x times the aspect), or null when it is not a usable hand */
    function parse(h, aspect) {
      if (!h || !h.lm || h.lm.length < 63) return null;
      const lm = h.lm;
      let cx = 0, cy = 0;
      for (const i of PALM) { cx += lm[i * 3] * aspect; cy += lm[i * 3 + 1]; }
      cx /= PALM.length; cy /= PALM.length;
      const s = Math.hypot((lm[27] - lm[0]) * aspect, lm[28] - lm[1]);
      if (!fin(cx) || !fin(cy) || !fin(s)) return null;
      for (let i = 0; i < 63; i++) if (!fin(lm[i])) return null;
      const world = h.world && h.world.length >= 63 ? h.world : null;
      if (world) for (let i = 0; i < 63; i++) if (!fin(world[i])) return null;
      const score = fin(h.score) ? h.score : 0;
      return { h, lm, world, c: [cx, cy], s: Math.max(s, 0.012), score, label: h.handed === 'Right' ? 1 : h.handed === 'Left' ? -1 : 0, index: h.index, tr: null };
    }

    function feed(tr, d, t, aspect) {
      const fresh = tr.seen === 0 || t - tr.seenAt > P.bridgeMs;      // a new hand, or one found again after a real gap: start where it is
      if (fresh) { tr.c.reset(); tr.sz.reset(); for (let i = 0; i < 21; i++) { tr.off[i].reset(); tr.z[i].reset(); tr.wd[i].reset(); } if (tr.seen) st.reset++; tr.run = 0; tr.shown = false; }      // (found again: a weak sighting has to prove itself anew)
      const dt = fresh ? 0 : clamp((t - tr.stepAt) / 1000, 0.001, 0.1);
      tr.size = Math.exp(tr.sz.step([Math.log(d.s)], dt, 1)[0]);
      const s = tr.size;
      tr.c.step(d.c, dt, s);
      const v = [0, 0], z1 = [0], w3 = [0, 0, 0];
      for (let i = 0; i < 21; i++) {
        v[0] = d.lm[i * 3] * aspect - d.c[0]; v[1] = d.lm[i * 3 + 1] - d.c[1];
        tr.off[i].step(v, dt, s);
        z1[0] = d.lm[i * 3 + 2];
        tr.z[i].step(z1, dt, s / aspect);
        if (d.world) { w3[0] = d.world[i * 3]; w3[1] = d.world[i * 3 + 1]; w3[2] = d.world[i * 3 + 2]; tr.wd[i].step(w3, dt, WORLD_PALM); }
      }
      if (d.world && !tr.hasWorld) tr.hasWorld = true;
      else if (!d.world && tr.hasWorld) { tr.hasWorld = false; for (let i = 0; i < 21; i++) tr.wd[i].reset(); }
      // the Left / Right label: a slow vote; it moves only after the vote has been against it for a while
      if (d.label) {
        const dtv = tr.seen === 0 ? 0 : Math.max(0, t - tr.seenAt), k = Math.exp(-dtv / P.vote.tauMs);
        tr.vote = tr.seen === 0 ? d.label * d.score : tr.vote * k + d.label * d.score * (1 - k);
        if (!tr.label) tr.label = d.label;
        if (d.label !== tr.label) st.labelHeld++;
        if (tr.vote * tr.label < -P.vote.margin) { tr.against += dtv; if (tr.against >= P.vote.flipMs) { tr.label = -tr.label; tr.against = 0; } } else tr.against = 0;
      }
      tr.score = d.score; tr.index = d.index;
      tr.seenAt = t; tr.stepAt = t; tr.seen++; tr.run++; tr.lost = false;
      tr.px = tr.c.x[0]; tr.py = tr.c.x[1];
    }

    /** a hand the model did not give this time: coast to a stop where it was going */
    function coast(tr, t) {
      const dt = clamp((t - tr.stepAt) / 1000, 0, 0.1);
      if (dt > 0) {
        tr.c.x[0] += tr.c.dx[0] * tr.size * dt; tr.c.x[1] += tr.c.dx[1] * tr.size * dt;
        const k = Math.exp(-dt * 1000 / P.coastMs);
        tr.c.dx[0] *= k; tr.c.dx[1] *= k;
        tr.stepAt = t;
        tr.px = tr.c.x[0]; tr.py = tr.c.x[1];
      }
      tr.lost = true; tr.run = 0;
    }

    /** where the hand is, carried forward by the lag its filter has right now */
    function build(tr, aspect, dtS, held) {
      const lm = new Float32Array(63), c = tr.c;
      let cx = c.x[0], cy = c.x[1];
      if (!held && dtS > 0 && c.a < 1) {
        // ... but never while the hand is braking: the believed speed is late there, and a lead would carry it past its stop
        const brake = c.speed > 1e-6 ? Math.min(1, c.inst / c.speed) : 0;
        const lag = Math.min(P.lead.maxMs / 1000, (1 - c.a) / c.a * dtS) * sstep(P.lead.lo, P.lead.hi, c.speed) * brake * brake;
        cx += c.dx[0] * tr.size * lag; cy += c.dx[1] * tr.size * lag;
      }
      for (let i = 0; i < 21; i++) { const o = tr.off[i].x; lm[i * 3] = (cx + o[0]) / aspect; lm[i * 3 + 1] = cy + o[1]; lm[i * 3 + 2] = tr.z[i].x[0]; }
      let world = null;
      if (tr.hasWorld) { world = new Float32Array(63); for (let i = 0; i < 21; i++) { const w = tr.wd[i].x; world[i * 3] = w[0]; world[i * 3 + 1] = w[1]; world[i * 3 + 2] = w[2]; } }
      const result = { lm, world, handed: tr.label > 0 ? 'Right' : tr.label < 0 ? 'Left' : null, score: held ? tr.score * 0.9 : tr.score, index: tr.index };
      // Internal only. A coasting drawing must not count as a new measured
      // hand when Flow has an independently observed wrist available.
      if (held) result.coasting = true;
      return result;
    }

    function forget() { slots[0] = slots[1] = null; lastT = null; lastOut = []; }

    function step(hands, tMs, w, h) {
      if (!fin(tMs)) return lastOut;
      if (lastT !== null && tMs <= lastT) { if (tMs < lastT - 1000) forget(); else return lastOut; }      // an older picture than the last one: nothing new (a restarted source starts afresh)
      const dtMs = lastT === null ? 0 : Math.min(tMs - lastT, 250);
      lastT = tMs;
      // the cross-fade of a live flip
      if (want) mix = mix >= 1 ? 1 : Math.min(1, mix + (P.fadeMs > 0 ? dtMs / P.fadeMs : 1));
      else mix = Math.max(0, mix - (P.fadeMs > 0 ? dtMs / P.fadeMs : 1));
      const aspect = w > 0 && h > 0 ? w / h : 0.5625;
      st.steps++;

      // 1. the detections, best first, two on one hand counted once
      let dets = [];
      for (const hd of hands || []) { const d = parse(hd, aspect); if (d) { d.order = dets.length; dets.push(d); } }
      dets.sort((a, b) => b.score - a.score);
      const kept = [];
      for (const d of dets) {
        if (kept.some((k) => Math.hypot(k.c[0] - d.c[0], k.c[1] - d.c[1]) < P.twin * Math.max(k.s, d.s))) { st.twins++; d.twin = true; continue; }
        if (kept.length < 2) kept.push(d);
      }
      // 2. which hand is which: the nearest hand it can have been (both pairings tried when there are two of each)
      for (let k = 0; k < 2; k++) if (slots[k] && tMs - slots[k].seenAt > P.memoryMs) slots[k] = null;
      const cost = (tr, d) => {
        const lostS = Math.max(0, (tMs - tr.seenAt) / 1000 - 0.04);
        const reach = Math.min(P.reach.max, P.reach.base + P.reach.perSec * lostS);
        const dist = Math.hypot(d.c[0] - tr.px, d.c[1] - tr.py) / Math.max(tr.size, d.s);
        return dist <= reach ? dist : Infinity;
      };
      const live = slots.filter(Boolean);
      let best = null;
      const tryPair = (pairs) => { let sum = 0; for (const [tr, d] of pairs) { const c = cost(tr, d); if (c === Infinity) return; sum += c; } if (!best || pairs.length > best.pairs.length || (pairs.length === best.pairs.length && sum < best.sum)) best = { pairs, sum }; };
      for (const tr of live) for (const d of kept) tryPair([[tr, d]]);
      if (live.length === 2 && kept.length === 2) { tryPair([[live[0], kept[0]], [live[1], kept[1]]]); tryPair([[live[0], kept[1]], [live[1], kept[0]]]); }
      if (best) for (const [tr, d] of best.pairs) d.tr = tr;
      // 3. hands that are new: a free place, or the place of the hand that has been gone the longest
      for (const d of kept) {
        if (d.tr) continue;
        let k = slots[0] ? (slots[1] ? -1 : 1) : 0;
        if (k < 0) {
          const gone = [0, 1].filter((i) => !kept.some((x) => x.tr === slots[i]) && tMs - slots[i].seenAt > P.bridgeMs).sort((a, b) => slots[a].seenAt - slots[b].seenAt);
          if (!gone.length) continue;
          k = gone[0];
        }
        slots[k] = d.tr = mkTrack(d, tMs, k); st.tracks++;
      }
      // 4. feed the filters; carry on the hands that were not given this time
      for (const d of kept) if (d.tr) feed(d.tr, d, tMs, aspect);      // (no place free yet: both hands were seen a moment ago; it waits its turn)
      for (const tr of slots) if (tr && tr.seenAt !== tMs) coast(tr, tMs);
      // two hands never carry the same label: the one whose vote is weaker takes the other side
      if (slots[0] && slots[1] && !slots[0].lost && !slots[1].lost && slots[0].label && slots[0].label === slots[1].label) {
        const weak = Math.abs(slots[0].vote) * (slots[0].seen > 2 ? 1 : 0.5) < Math.abs(slots[1].vote) * (slots[1].seen > 2 ? 1 : 0.5) ? slots[0] : slots[1];
        weak.label = -weak.label; weak.against = 0;
      }

      // 5. what goes out
      const out = [], dtS = dtMs / 1000;
      const shows = (tr) => {
        if (!tr.lost) { if (!tr.shown && (tr.score >= P.confirm.score || tr.run >= P.confirm.frames)) tr.shown = true; if (!tr.shown) st.unconfirmed++; return tr.shown; }
        return tr.shown && tr.seen >= P.minSeen && tMs - tr.seenAt <= P.bridgeMs;
      };
      if (mix >= 1) {
        for (const tr of slots) { if (!tr || !shows(tr)) continue; if (tr.lost) st.bridged++; out.push(build(tr, aspect, dtS, tr.lost)); }
      } else {
        // fading in or out: every hand the model gave, moved part of the way to its steady place (no hand appears or goes because of the flip)
        for (const d of dets.slice().sort((a, b) => a.order - b.order)) {      // in the order the model gave them, as with the switch off
          if (d.twin && mix >= 0.5) continue;
          if (!d.tr) { out.push(d.h); continue; }
          const sm = build(d.tr, aspect, dtS, false), lm = new Float32Array(63);
          for (let i = 0; i < 63; i++) lm[i] = d.lm[i] + (sm.lm[i] - d.lm[i]) * mix;
          let world = null;
          if (d.world) { world = new Float32Array(63); for (let i = 0; i < 63; i++) world[i] = sm.world ? d.world[i] + (sm.world[i] - d.world[i]) * mix : d.world[i]; }
          out.push({ lm, world, handed: mix >= 0.5 ? sm.handed : d.h.handed, score: d.h.score, index: d.h.index });
        }
        if (!want && mix <= 0) forget();
      }
      lastOut = out;
      return out;
    }

    return {
      step,
      /** a live flip (the result cross-fades); `now` = true: at once, no fade */
      setOn(on, now) { want = !!on; if (now) { mix = want ? 1 : 0; if (!want) forget(); } },
      on: () => want,
      active: () => want || mix > 0,
      mix: () => mix,
      reset() { forget(); },
      /** counts since the start (for the page's numbers and the tests) */
      stats: () => ({ ...st, on: want, mix, hands: lastOut.length }),
      /** the tracked hands right now (tests) */
      tracks: () => slots.map((tr) => (tr ? { id: tr.id, slot: tr.slot, label: tr.label, vote: tr.vote, lost: tr.lost, shown: tr.shown, seen: tr.seen, size: tr.size, x: tr.px, y: tr.py, speed: tr.c.speed } : null)),
    };
  }

  return { create, DEFAULTS };
});
