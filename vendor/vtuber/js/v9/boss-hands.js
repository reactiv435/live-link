// V9 BOSS FIGHT ON HIS REAL FACE: THE HANDS ADAPTER (V9-BOSS-FACE.md item 3). Pure UMD, no DOM, no clock of its own.
// It takes what the hands work on branch v9-hands already makes (js/v9/hand-gestures.js: `VTHandGestures.create().step()`
// -> { hands, events }: tracked hands with place, speed, pose and a HOLD through tracking dropouts) and turns it into
// the three fight moves. It never reads a camera and never looks at landmarks itself: it is the ONE file that knows the
// shape of that module's output, so the fight does not fork the hands work.
//
//   const bh = VTBossHands.create();
//   const r = bh.step(t, g, { fight, aspect, map, ph, missiles, canBlast, canLaser });
//     g         the gesture reader's result of this moment (or null: no hands)
//     fight     true while missiles may fly (nothing fires outside a fight)
//     map       (x, y) -> [px, py]: a point of the tracked PICTURE (0..1, as the hand model gives it) -> the page
//               (mask-cam.js gives it: flip / nudge / size are in it). Not given = the picture itself, 1 = its height.
//     ph        page pixels per picture height (the size of one "picture height" on the page; 1 without a map)
//     missiles  [{ id, x, y, r }] the missiles in the air, page pixels (boss-cam.js gives them: where it draws them)
//   r = { hands, acts, charge, charging }
//     hands     [{ id, side, x, y, r, vx, vy, speed, pose, k, held, pts }] page pixels (speed in picture heights a second)
//     acts      what to tell the show director (js/v8-show.js `cmd`), in order:
//                 { action: 'swat', id, dir: [x, y], back, at: [x, y], speed, hand }   a fast hand went through a missile
//                 { action: 'blast', power, at: [x, y], hand }                         an open palm pushed at the camera
//                 { action: 'charge', k }                                              a fist is held: the face laser charges
//                 { action: 'laser', power }                                           it fires (the fist opened, or it was full)
//
// THE RULES
//   SWAT   the hand must be SEEN this frame (a held hand fires nothing new) and moving at `swat.speed` or faster (the faster of
//          the reader's smoothed speed and the palm's own last step, the step capped at twice the smoothed speed); the
//          missile must be within the palm's reach of the path the palm took since the last frame. `dir` is the way the
//          hand was going: the missile leaves along it. A swat at `swat.back` or faster sends it BACK at chat.
//   BLAST  the gesture reader's own `push` (an open hand that grows = comes at the camera), at most one every `blast.gap` s.
//   LASER  a fist (the reader's pose, with its hysteresis and dwell) held `laser.fistFor` s starts the charge; it fills in
//          `laser.time` s and goes on through a hold. It fires when the fist opens (with at least `laser.min` of a charge)
//          or `laser.full` s after it is full. A charge that is dropped early just fades. The fist must open before the next charge.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTBossHands = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const DEFAULTS = {
    swat: { speed: 0.8, back: 2.0, reach: 0.5, again: 2.0, minK: 0.5, pushRate: 0.15 },      // pushRate: a hand that is coming AT the camera this fast (the reader's `rate`) is a push, not a swat      // picture heights a second; reach in hand lengths; s before the same missile may be swatted again
    blast: { gap: 0.6 },
    laser: { fistFor: 0.3, time: 1.1, min: 0.35, full: 0.15, fade: 0.5 },
  };
  /** the distance from point p to the segment a-b */
  function segDist(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const u = l2 > 1e-9 ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2, 0, 1) : 0;
    return Math.hypot(p[0] - (a[0] + dx * u), p[1] - (a[1] + dy * u));
  }

  function create({ params = null } = {}) {
    const P = { swat: Object.assign({}, DEFAULTS.swat, params && params.swat), blast: Object.assign({}, DEFAULTS.blast, params && params.blast), laser: Object.assign({}, DEFAULTS.laser, params && params.laser) };
    let last = null, blastAt = -1e9, charge = 0, charging = false, fullAt = null, fistId = 0, spent = false;
    const prev = new Map(), swatted = new Map();      // hand id -> where its palm was; missile id -> when it was swatted

    function step(t, g, o = {}) {
      const dt = last == null ? 0 : clamp(t - last, 0, 0.25); last = t;
      const asp = o.aspect || 0.5625, ph = o.map ? (o.ph || 1) : 1, map = o.map || ((x, y) => [x * asp, y]);
      const acts = [], hands = [], fight = o.fight === true;
      const list = g && Array.isArray(g.hands) ? g.hands : [];
      for (const h of list) {
        if (!h || !h.on) continue;
        const c = map(h.x, h.y), vx0 = h.vx || 0, vy0 = h.vy || 0;
        const c1 = map(h.x + vx0 * 0.01, h.y + vy0 * 0.01), vx = (c1[0] - c[0]) / 0.01, vy = (c1[1] - c[1]) / 0.01;
        const speed = Math.hypot(vx, vy) / ph, r = (h.size || 0.12) * ph * 0.5;
        let pts = null;
        // (the reader gives its 21 shown points flat: x, y, x, y ..., with x in picture HEIGHTS (x times the aspect); a list of [x, y] in picture units is read too)
        if (h.pts && h.pts.length >= 42 && typeof h.pts[0] === 'number') { pts = []; for (let i = 0; i < 21; i++) pts.push(map(h.pts[i * 2] / asp, h.pts[i * 2 + 1])); }
        else if (Array.isArray(h.pts)) { pts = []; for (const p of h.pts) pts.push(map(p[0], p[1])); }
        hands.push({ id: h.id, side: h.side, x: c[0], y: c[1], r, vx, vy, speed, fast: speed, rate: h.rate || 0, pose: h.pose, poseFor: h.poseFor || 0, k: h.k === undefined ? 1 : h.k, held: !!h.held || h.seen === false, pts });
      }
      for (const [id, at] of swatted) if (t - at > P.swat.again) swatted.delete(id);

      // ---- SWAT
      if (fight && Array.isArray(o.missiles) && o.missiles.length) {
        for (const h of hands) {
          const was = prev.get(h.id);
          if (h.held || h.k < P.swat.minK || h.rate > P.swat.pushRate) continue;
          // how fast: the reader's speed is smoothed and runs behind a hand that is still speeding up (a short quick swing is over before
          // it has caught up), so the palm's own step since the last frame counts too. Never more than twice the smoothed speed: one jump
          // of the tracker is not a swat.
          const inst = was && t - was.t > 1e-4 && t - was.t < 0.2 ? Math.hypot(h.x - was.x, h.y - was.y) / (t - was.t) / ph : 0;
          h.fast = Math.max(h.speed, Math.min(inst, 2 * h.speed));
          if (h.fast < P.swat.speed) continue;
          const a = was && t - was.t < 0.2 ? [was.x, was.y] : [h.x - h.vx * Math.min(dt || 1 / 30, 0.05), h.y - h.vy * Math.min(dt || 1 / 30, 0.05)], b = [h.x, h.y];
          let best = null, bestD = Infinity;
          for (const m of o.missiles) {
            if (swatted.has(m.id)) continue;
            const d = segDist([m.x, m.y], a, b) - (m.r || 0);
            if (d <= h.r * 2 * P.swat.reach && d < bestD) { bestD = d; best = m; }
          }
          if (best) {
            swatted.set(best.id, t);
            const l = Math.hypot(h.vx, h.vy) || 1;
            acts.push({ action: 'swat', id: best.id, dir: [h.vx / l, h.vy / l], back: h.fast >= P.swat.back, at: [best.x, best.y], speed: h.fast, hand: h.id });
          }
        }
      }
      prev.clear();
      for (const h of hands) if (!h.held) prev.set(h.id, { x: h.x, y: h.y, t });

      // ---- PALM BLAST (the reader's push)
      if (fight && g && Array.isArray(g.events)) {
        for (const e of g.events) {
          if (e.type !== 'push' || t - blastAt < P.blast.gap || o.canBlast === false) continue;
          const h = hands.find((x) => x.id === e.id) || hands[0] || null;
          blastAt = t;
          acts.push({ action: 'blast', power: clamp(e.power || 1, 0.6, 1.4), at: h ? [h.x, h.y] : null, hand: h ? h.id : 0 });
        }
      }

      // ---- FACE LASER (a fist held)
      // (after it has fired the fist must open before a new charge starts: a fist kept shut does not fire again by itself)
      const anyFist = hands.some((h) => h.pose === 'fist'); if (!anyFist) spent = false;
      const fist = fight && !spent && o.canLaser !== false ? hands.find((h) => h.pose === 'fist' && h.poseFor >= P.laser.fistFor) || null : null;
      const before = charge;
      if (fist) {
        charging = true; fistId = fist.id;
        charge = clamp(charge + dt / P.laser.time, 0, 1);
        if (charge >= 1) { if (fullAt === null) fullAt = t; if (t - fullAt >= P.laser.full) fire(1); }
      } else if (charging) {
        // the fist opened (or the hand is gone for good): fire what there is, or let it fade
        charging = false;
        if (fight && o.canLaser !== false && charge >= P.laser.min) fire(charge);
      }
      if (!charging && charge > 0) charge = Math.max(0, charge - dt / P.laser.fade);
      function fire(power) { acts.push({ action: 'charge', k: 0 }); acts.push({ action: 'laser', power: clamp(power, 0.3, 1), hand: fistId }); charge = 0; charging = false; fullAt = null; spent = true; }
      if (!fist) fullAt = null;
      if (charge !== before && !acts.some((a) => a.action === 'laser')) acts.push({ action: 'charge', k: charging ? charge : 0 });

      return { hands, acts, charge, charging };
    }
    return { step, params: P, reset() { last = null; blastAt = -1e9; charge = 0; charging = false; fullAt = null; spent = false; prev.clear(); swatted.clear(); } };
  }
  return { create, DEFAULTS, segDist };
});
