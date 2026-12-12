// DEC 9 HANDS: THE GESTURE -> ACTION MAP. Pure UMD, no DOM, no clock of its own, nothing drawn here (js/v9/fx-hand-powers.js
// draws). It reads what the gesture reader makes (js/v9/hand-gestures.js: hands with pose, place, speed + push / pull / twist)
// and says which POWER each clear shape or move fires. The map is the host's: every gesture has an on / off and an action
// picked from a list (the board's Hands card, js/v9/hands-card.js).
//
//   const pw = VTHandPowers.create({ map });            // map = normalize()'s shape; nothing given = DEFAULT_MAP
//   const r = pw.step(t, dt, snap, au);                 // snap = the reader's step (hands + events of this frame); au = { level, kickNow, hitNow }
//   r.fired  [{ action, gesture, id, side, x, y, vx, vy, power, dir, t }]   one-shot powers that fire NOW (picture units, y down)
//   r.held   { action: [{ id, side, gesture, for, k }] }                     powers that are ON while their gesture is held (k = 0..1 fade)
//   r.charge 0..1, r.charging, r.rave (the rave colour cycle is on), r.spin { id: -1 | 0 | 1 }
//   pw.setMap(map), pw.map(), pw.fire(action, o)       (fire: the board's "test" button, or chat)
//
// THE RULES (owner, Dec 9: "a cooldown, and never fire from a hand that is half out of frame")
//   EDGE     a power STARTS only from a hand that is seen this frame, fully faded in, and whole inside the picture
//            (the reader's `whole`: none of its 21 points at the picture's edge). A power that is on stays on through a
//            short dropout (the reader holds the hand) and ends when the hand has gone.
//   COOLDOWN every gesture has a rest time after it fires (one-shots 1 s, the chat signs 4 s), times the map's `cooldown`;
//            and no two one-shots within `gap` s of each other, whatever fired them.
//   DWELL    poses come from the reader with their hysteresis and dwell; a pose must also be held `after` s here.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHandPowers = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // kind 'pose' = a hand shape that is held; 'state' = something the hands are doing for a while; 'move' = it happens once
  const GESTURES = [
    { id: 'move', kind: 'state', label: 'Open hand moving', hint: 'wave an open hand', def: 'trails', rest: 0 },
    { id: 'spin', kind: 'state', label: 'Wrist circle', hint: 'draw circles with a hand', def: 'poi', rest: 0.5 },
    { id: 'palmup', kind: 'pose', label: 'Palm up', hint: 'a flat hand, palm to the ceiling', def: 'flame', rest: 0.3, after: 0.18 },
    { id: 'push', kind: 'move', label: 'Palm push', hint: 'push an open palm at the camera', def: 'fireball', rest: 1.0 },
    { id: 'twist', kind: 'move', label: 'Twist', hint: 'turn a flat hand over', def: 'whip', rest: 1.0 },
    { id: 'fist', kind: 'pose', label: 'Fist (hold, then open)', hint: 'hold a fist to charge, open to release', def: 'charge', rest: 0.4, after: 0.35 },
    { id: 'pull', kind: 'move', label: 'Palm pull', hint: 'pull an open hand back', def: 'magnet', rest: 1.0 },
    { id: 'pinch', kind: 'pose', label: 'Pinch', hint: 'thumb on index: grab and drag', def: 'orb', rest: 0.3, after: 0.18 },
    { id: 'point', kind: 'pose', label: 'Point', hint: 'index finger out', def: 'laser', rest: 0.3, after: 0.22 },
    { id: 'apart', kind: 'move', label: 'Hands pulled apart', hint: 'hands together, then pull them apart', def: 'summon', rest: 2.5 },
    { id: 'clap', kind: 'move', label: 'Clap / fists together', hint: 'slam both hands together', def: 'drop', rest: 2.0 },
    { id: 'peace', kind: 'pose', label: 'Peace sign', hint: 'two fingers up', def: 'confetti', rest: 4.0, after: 0.1, sign: true },
    { id: 'thumb', kind: 'pose', label: 'Thumbs up', hint: 'thumb up', def: 'hype', rest: 4.0, after: 0.1, sign: true },
    { id: 'horns', kind: 'pose', label: 'Rock horns', hint: 'index + little finger up', def: 'inferno', rest: 4.0, after: 0.1, sign: true },
  ];
  // hold = it is ON while the gesture is; shot = it fires once. `for` = how long a hold action runs when a MOVE fires it.
  const ACTIONS = {
    none: { label: 'Nothing', type: 'shot' },
    trails: { label: 'Light trails (LED glove)', type: 'hold', for: 3 },
    poi: { label: 'Poi (fire / LED on tethers)', type: 'hold', for: 6 },
    flame: { label: 'Palm flame (fire bending)', type: 'hold', for: 3 },
    fireball: { label: 'Fireball', type: 'shot' },
    whip: { label: 'Flame whip', type: 'shot' },
    charge: { label: 'Charge, release = shockwave', type: 'hold', for: 1.5 },
    shockwave: { label: 'Shockwave', type: 'shot' },
    magnet: { label: 'Magnet (pull the light in)', type: 'shot' },
    orb: { label: 'Grab and drag the orb', type: 'hold', for: 3 },
    laser: { label: 'Fingertip laser', type: 'hold', for: 2 },
    summon: { label: 'Summon the galaxy', type: 'shot' },
    drop: { label: 'Screen-shake drop', type: 'shot' },
    confetti: { label: 'Confetti (chat reaction)', type: 'shot' },
    hype: { label: 'Hype burst (chat reaction)', type: 'shot' },
    inferno: { label: 'Flame pillars (chat reaction)', type: 'shot' },
    rave: { label: 'Rave colours on / off', type: 'shot' },
    glove: { label: 'Glove colours: next mode', type: 'shot' },
  };
  // V3 GLOVING: the LED glove's colour modes (the fingertip orbs and their tracers). Default = brand crimson; the others are
  // the host's opt-in (the Hands card, or a gesture given the 'glove' action). All of them are locked to the music: the kick
  // steps them, the bass sizes the orbs, a drop flips a multi-colour mode to the next one (gloveDrop).
  const GLOVE_MODES = [
    { id: 'crimson', label: 'Brand crimson (solid)' },
    { id: 'fingers', label: 'Five colours, one per finger' },
    { id: 'chase', label: 'Colour chase (steps on the kick)' },
    { id: 'strobe', label: 'Strobe (flashes on the beat)' },
    { id: 'ladder', label: 'Ladder fade (finger to finger)' },
    { id: 'rainbow', label: 'Rainbow cycle' },
  ];
  const GLOVE_IDS = GLOVE_MODES.map((m) => m.id);
  // the gloving set (the flow-art reference: red, yellow, purple, white, pink), saturated LED colours, linear 0..1
  const GLOVE_SET = [[1.0, 0.03, 0.03], [1.0, 0.72, 0.02], [0.62, 0.06, 1.0], [1.0, 1.0, 1.0], [1.0, 0.10, 0.48]];
  const GLOVE_CRIMSON = [1.0, 0.045, 0.03];
  const DEFAULT_MAP = { cooldown: 1, rave: false, glove: 'crimson', gloveDrop: true, camTrails: false, g: {} };      // (camTrails: light trails over the CAMERA picture; off by default, the owner's call 12-11)
  for (const g of GESTURES) DEFAULT_MAP.g[g.id] = { on: true, action: g.def };

  /** any object -> a whole, valid map (unknown gestures and actions fall back to the defaults) */
  function normalize(m) {
    const o = { cooldown: 1, rave: false, glove: 'crimson', gloveDrop: true, camTrails: false, g: {} }, src = m && typeof m === 'object' ? m : {}, sg = src.g && typeof src.g === 'object' ? src.g : {};
    if (Number.isFinite(src.cooldown)) o.cooldown = clamp(src.cooldown, 0.25, 4);
    o.rave = src.rave === true;
    o.glove = GLOVE_IDS.includes(src.glove) ? src.glove : 'crimson';
    o.gloveDrop = src.gloveDrop !== false;
    o.camTrails = src.camTrails === true;
    for (const g of GESTURES) {
      const q = sg[g.id] && typeof sg[g.id] === 'object' ? sg[g.id] : {};
      o.g[g.id] = { on: q.on === undefined ? true : q.on === true, action: typeof q.action === 'string' && Object.prototype.hasOwnProperty.call(ACTIONS, q.action) ? q.action : g.def };
    }
    return o;
  }

  const PARAMS = {
    gap: 0.25, late: 0.35,                                     // s between any two one-shots
    move: { on: 0.42, off: 0.16, linger: 0.7 },    // picture heights a second: an open hand this fast leaves trails; they stay `linger` s after it slows
    spin: { speed: 0.30, turn: 4.4, max: 6.5, leak: 1.6, linger: 1.6 },   // radians the hand's heading must turn (one way) before it is a circle; it leaks away when the hand goes straight or stops
    apart: { near: 0.17, far: 0.30, within: 0.9, dwell: 0.2 },   // picture heights between the palms
    clap: { near: 0.14, speed: 0.60, armed: 0.20 }, // they must have been further apart than `armed` since the last clap
    charge: { rate: 0.42, level: 0.30, kick: 0.07, min: 0.22, auto: 1.2 },   // auto: s a full charge is held before it fires by itself
    kIn: 9, kOut: 4,
  };

  const hue = (h, out) => { for (let i = 0; i < 3; i++) { const k = (((h % 1) + 1) % 1 * 6 + [0, 4, 2][i]) % 6; out[i] = clamp(Math.abs(k - 3) - 1, 0, 1); } return out; };
  /** THE GLOVE: what colour each fingertip LED is, this frame. Pure (no clock of its own: step() is given t and the music).
   *   const gl = glove('crimson'); gl.step(t, dt, { kickNow, bass, hitNow }); gl.finger(f, side, out) -> out = [r, g, b, k, core]
   *   k = how lit (0 = off in a strobe gap), core = how white the LED's heart is. gl.mode(), gl.set(id), gl.next(), gl.state() */
  function glove(mode0, o) {
    const opt = o || {};
    let mode = GLOVE_IDS.includes(mode0) ? mode0 : 'crimson', drop = opt.drop !== false;
    let step = 0, lastKick = -9, period = 0.5, phase = 0, kickHeld = false, kickK = 0, bass = 0, t0 = 0, flips = 0, dropK = 0;
    const st = { mode: () => mode };
    function next() { mode = GLOVE_IDS[(GLOVE_IDS.indexOf(mode) + 1) % GLOVE_IDS.length]; return mode; }
    function set(id) { if (GLOVE_IDS.includes(id)) mode = id; return mode; }
    function stepFn(t, dt, au) {
      const A = au || {}; t0 = t;
      const kick = (A.kickNow || 0) > 0.55;
      if (kick && !kickHeld) { const iv = t - lastKick; if (iv > 0.25 && iv < 1.0) period += (iv - period) * 0.3; lastKick = t; step++; kickK = 1; }
      kickHeld = kick;
      phase = clamp((t - lastKick) / period, 0, 1.999);
      kickK = Math.max(0, kickK - (dt || 0) * 6);
      bass += (clamp(A.bass || 0, 0, 1) - bass) * (1 - Math.exp(-(dt || 0) * 14));
      dropK = Math.max(0, dropK - (dt || 0) * 2.5);
      if ((A.hitNow || 0) > 0.5) { dropK = 1; if (drop && mode !== 'crimson') { mode = GLOVE_IDS[1 + (GLOVE_IDS.indexOf(mode) % (GLOVE_IDS.length - 1))]; flips++; } }
      return st;
    }
    /** finger f (0 thumb .. 4 little), side (+1 right, -1 left) */
    function finger(f, side, out) {
      const o2 = out || [0, 0, 0, 0, 0], ff = side < 0 ? 4 - f : f, c = [0, 0, 0];
      let k = 1, core = 0.55 + 0.35 * kickK;
      if (mode === 'crimson') { c[0] = GLOVE_CRIMSON[0]; c[1] = GLOVE_CRIMSON[1]; c[2] = GLOVE_CRIMSON[2]; core = 0.45 + 0.5 * kickK + 0.4 * dropK; }
      else if (mode === 'fingers') { const q = GLOVE_SET[f]; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; }
      else if (mode === 'chase') { const q = GLOVE_SET[(ff + step) % 5]; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; }
      else if (mode === 'strobe') { const q = GLOVE_SET[step % 5]; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; k = (Math.floor(phase * 8) & 1) === 0 ? 1 : 0.06; core = 0.7; }
      else if (mode === 'ladder') { const q = GLOVE_SET[step % 5], lit = (phase * 5) % 5, d = ((ff - lit) % 5 + 5) % 5; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; k = 0.12 + 0.88 * Math.exp(-(5 - d) % 5 * 0.9); }
      else { hue(t0 * 0.22 + ff * 0.11 + (side < 0 ? 0.5 : 0), c); }
      o2[0] = c[0]; o2[1] = c[1]; o2[2] = c[2]; o2[3] = k; o2[4] = clamp(core, 0, 1);
      return o2;
    }
    st.step = stepFn; st.finger = finger; st.next = next; st.set = set;
    st.setDrop = (v) => { drop = v !== false; };
    st.state = () => ({ mode, step, period, phase, kick: kickK, bass, drop: dropK, flips });
    return st;
  }

  function create(o) {
    const P = Object.assign({}, PARAMS, o && o.params);
    let map = normalize(o && o.map);
    const G = {}; for (const g of GESTURES) G[g.id] = g;
    const lastFire = {};                           // gesture id (+ hand) -> when it last fired
    let lastShot = -9, rave = map.rave, charge = 0, chargeFullAt = null, chargeHand = null;
    const hs = new Map();                          // per hand id: { moveAt, moving, turn, spin, spinAt, hx, hy, ok }
    const runs = [];                               // hold actions a MOVE started: { action, gesture, id, until }
    const heldK = new Map();                       // action + ':' + id -> { k, since, gesture, id, side, on }
    const two = { armed: false, nearAt: -9, dist: null, wasFar: true };
    const queued = [], late = [];

    const ok = (h) => !!h && h.on && h.seen !== false && !h.held && !h.moving && h.k > 0.6 && h.whole !== false;
    const rest = (gid) => (G[gid].rest || 0) * map.cooldown;
    const ready = (gid, key, t) => t - (lastFire[key] === undefined ? -99 : lastFire[key]) >= rest(gid);

    // DEC 12 OWNER ("fire springs open when I try trails; I pinch and nothing happens; it doesn't feel intelligent"):
    // ONE GESTURE -> ONE EFFECT, per hand. THE TABLE (the map's defaults; the board's Hands card can change each):
    //   open hand moving = light trails | wrist circle = poi | palm up = palm flame | point = fingertip laser |
    //   pinch = a SNAP of sparks at the fingertips (at once) + grab the orb | fist = charge (open = shockwave) |
    //   push = fireball | pull = magnet | twist = flame whip | apart = galaxy | clap = drop | signs = chat reactions
    // A hand runs ONE held power at a time: a held shape (pose) beats circling, circling beats moving; the power that is on
    // keeps its hand until it ends (no flicker), and a hand that just ended one waits SWITCH s before another starts.
    // Every shape must be held at least HOLD_MIN s (after) before it does anything.
    const SWITCH = 0.25, PRIO = { move: 1, spin: 2 };
    const handOwner = new Map();                   // hand id -> { action, offAt }
    const prioOf = (gid) => (G[gid] && G[gid].kind === 'pose' ? 3 : PRIO[gid] || 2);
    function oneEach(want, t) {
      const by = new Map();
      for (const [key, w] of want) { const id = w.h.id; (by.get(id) || by.set(id, []).get(id)).push([key, w]); }
      for (const [id, list] of by) {
        const own = handOwner.get(id), cur = own && own.on ? list.find(([key]) => key === own.key) : null;
        let keep = cur;
        if (!keep) {
          list.sort((x, y) => prioOf(y[1].gesture) - prioOf(x[1].gesture));
          keep = list[0];
          if (own && !own.on && own.key !== keep[0] && t - own.offAt < SWITCH) keep = null;      // (hysteresis: the hand changes power only after a breath)
        } else {
          const top = list.reduce((m, q) => (prioOf(q[1].gesture) > prioOf(m[1].gesture) ? q : m), cur);
          if (prioOf(top[1].gesture) > prioOf(cur[1].gesture)) keep = top;      // a deliberate shape takes over from circling, circling from moving
        }
        for (const [key] of list) if (!keep || key !== keep[0]) want.delete(key);
        if (keep) handOwner.set(id, { key: keep[0], on: true, offAt: 0 });
        else if (own && own.on) { own.on = false; own.offAt = t; }
      }
      for (const [id, own] of handOwner) if (own.on && !by.has(id)) { own.on = false; own.offAt = t; }
    }
    function step(t, dt, snap, au) {
      const A = au || {}, asp = snap && snap.aspect ? snap.aspect : 0.5625;
      const hands = (snap && snap.hands ? snap.hands : []).filter((h) => !h.moving);
      const fired = [], want = new Map();          // want: action:id -> { gesture, h }
      const cfg = (gid) => map.g[gid];
      const shot = (gid, action, h, more) => {
        if (action === 'none') return false;
        if (t - lastShot < P.gap) return false;
        lastShot = t;
        if (action === 'rave') rave = !rave;
        fired.push(Object.assign({ action, gesture: gid, id: h ? h.id : 0, side: h ? h.side : 0, x: h ? h.x : 0.5, y: h ? h.y : 0.5, vx: h ? h.vx || 0 : 0, vy: h ? h.vy || 0 : 0, dir: h && h.dir ? h.dir.slice() : [0, -1], power: 1, t }, more));
        return true;
      };
      /** a gesture happened / is on: its action starts (shot) or is wanted (hold) */
      const trig = (gid, h, isOn, startNow, more) => {
        const c = cfg(gid); if (!c || !c.on) return false;
        const a = ACTIONS[c.action], key = a.type === 'shot' ? gid : gid + ':' + (h ? h.id : 0);   // a one-shot rests for both hands together
        if (a.type === 'hold') {
          if (G[gid].kind === 'move') { if (startNow && ok(h) && ready(gid, key, t)) { lastFire[key] = t; runs.push({ action: c.action, gesture: gid, id: h.id, until: t + (a.for || 2) }); return true; } }
          else if (isOn) {
            const cur = heldK.get(c.action + ':' + h.id);
            if ((cur && cur.on) || (ok(h) && ready(gid, key, t))) want.set(c.action + ':' + h.id, { gesture: gid, h });
          }
        } else if (startNow && ok(h) && ready(gid, key, t)) { if (shot(gid, c.action, h, more)) { lastFire[key] = t; return true; } }
        return false;
      };

      // ---- per hand: poses, moving, circling
      for (const id of hs.keys()) if (!hands.some((h) => h.id === id)) hs.delete(id);
      for (const h of hands) {
        let s = hs.get(h.id); if (!s) { s = { moveAt: -9, moving: false, turn: 0, spin: 0, spinAt: -9, head: null, pose: '', poseStart: false }; hs.set(h.id, s); }
        const sp = Math.hypot((h.vx || 0) * asp, h.vy || 0);
        // a pose, held `after` s (the reader has given it its dwell already)
        for (const g of GESTURES) {
          if (g.kind !== 'pose') continue;
          const on = h.on && h.pose === g.id && h.poseFor >= (g.after || 0);
          // (the start may wait a moment: the frame the sign lands on can be one the tracker dropped, or inside another power's gap)
          const key = 'p:' + g.id; const was = !!s[key]; s[key] = on;
          if (on && !was) { s[key + 'At'] = t; s[key + 'Done'] = false; if (g.id === 'pinch' && cfg('pinch') && cfg('pinch').on && ok(h)) fired.push({ action: 'snap', gesture: 'pinch', id: h.id, side: h.side, x: h.x, y: h.y, vx: 0, vy: 0, dir: [0, -1], power: 1, t }); }      // (DEC 12: a pinch SNAPS at once, visibly)
          const start = on && !s[key + 'Done'] && t - s[key + 'At'] <= P.late;
          if (trig(g.id, h, on, start) && start) s[key + 'Done'] = true;
        }
        // moving: an open (or resting) hand that is going somewhere
        const openish = h.pose === 'open' || h.pose === 'relaxed';      // (DEC 12: palm up is the flame's, never the trails')
        if (h.on && openish && sp > P.move.on) s.moveAt = t;
        const mv = h.on && openish && (sp > P.move.on || (t - s.moveAt < P.move.linger && sp > P.move.off * 0.2) || t - s.moveAt < P.move.linger);
        trig('move', h, mv, mv && !s.moving); s.moving = mv;
        // circling: the way the hand is going keeps turning the same way
        if (h.on && !h.held && sp > P.spin.speed && dt > 0) {
          const hd = Math.atan2(h.vy, h.vx * asp);
          if (s.head !== null) { let d = hd - s.head; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < 1.6) s.turn = clamp(s.turn + d, -P.spin.max, P.spin.max); }
          s.head = hd; s.turn -= Math.sign(s.turn) * Math.min(Math.abs(s.turn), P.spin.leak * 0.35 * dt);
        } else { s.head = null; s.turn -= Math.sign(s.turn) * Math.min(Math.abs(s.turn), P.spin.leak * 3 * dt); }
        const circ = Math.abs(s.turn) > P.spin.turn;
        if (circ) { s.spinAt = t; s.spin = Math.sign(s.turn); }
        const spOn = h.on && (circ || t - s.spinAt < P.spin.linger);
        trig('spin', h, spOn, circ && !s.spun); s.spun = spOn; if (!spOn) s.spin = 0;
      }
      // ---- the reader's own moves
      for (const e of (snap && snap.events) || []) {
        if (e.type !== 'push' && e.type !== 'pull' && e.type !== 'twist') continue;
        const h = hands.find((q) => q.id === e.id); if (!h) continue;
        if (!trig(e.type, h, false, true, { power: clamp(e.power || 1, 0.5, 1.5), facing: e.facing })) late.push({ gid: e.type, id: e.id, until: t + P.late, more: { power: clamp(e.power || 1, 0.5, 1.5), facing: e.facing } });
      }
      // a move that could not start on its own frame (a dropped frame, another power's gap) tries again for a moment
      for (let i = late.length - 1; i >= 0; i--) {
        const q = late[i], h = hands.find((x) => x.id === q.id);
        if (t > q.until || !h) { late.splice(i, 1); continue; }
        if (trig(q.gid, h, false, true, q.more)) late.splice(i, 1);
      }
      // ---- two hands: pulled apart, slammed together
      const on2 = hands.filter((h) => h.on);
      if (on2.length >= 2) {
        const a = on2[0], b = on2[1], d = Math.hypot((a.x - b.x) * asp, a.y - b.y), mid = { id: a.id, side: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: 0, vy: 0, dir: [0, -1], on: true, k: Math.min(a.k, b.k), whole: a.whole !== false && b.whole !== false, seen: a.seen !== false && b.seen !== false, held: a.held || b.held };
        const closing = two.dist === null || !(dt > 0) ? 0 : (two.dist - d) / dt;
        two.close = two.close === undefined ? closing : two.close + (closing - two.close) * (dt > 0 ? 1 - Math.exp(-dt / 0.06) : 1);
        if (d > P.clap.armed) two.wasFar = true;
        // (together = both hands open or resting, side by side for a moment: two fists that open, or a clap, are not "together")
        const calm2 = (h) => h.pose === 'open' || h.pose === 'relaxed' || h.pose === 'palmup';
        if (d < P.apart.near && calm2(a) && calm2(b)) { if (two.nearFrom === undefined || two.nearFrom < 0) two.nearFrom = t; if (t - two.nearFrom >= P.apart.dwell) two.nearAt = t; } else two.nearFrom = -1;
        if (d > P.apart.far && t - two.nearAt < P.apart.within && two.close < -0.15) { two.nearAt = -9; trig('apart', mid, false, true, { spread: d }); }
        if (d < P.clap.near && two.wasFar && two.close > P.clap.speed) { two.wasFar = false; two.nearAt = -9; trig('clap', mid, false, true, { power: clamp(two.close / 1.2, 0.6, 1.5) }); }
        two.dist = d;
      } else { two.dist = null; two.close = undefined; two.nearAt = -9; }
      // ---- hold actions a move started run for their time (while their hand is there)
      for (let i = runs.length - 1; i >= 0; i--) { const r = runs[i], h = hands.find((q) => q.id === r.id && q.on); if (!h || t > r.until) { runs.splice(i, 1); continue; } want.set(r.action + ':' + r.id, { gesture: r.gesture, h }); }
      // ---- the board's test button / chat
      for (const q of queued.splice(0)) {
        const a = ACTIONS[q.action]; if (!a) continue;
        const h = on2[0] || { id: 0, side: 0, x: 0.5, y: 0.55, vx: 0, vy: 0, dir: [0, -1] };
        if (a.type === 'hold') { if (on2[0]) runs.push({ action: q.action, gesture: 'test', id: on2[0].id, until: t + (a.for || 2) }); }
        else { lastShot = -9; shot('test', q.action, h, q.more); }
      }
      oneEach(want, t);      // DEC 12: one power per hand
      // ---- what is held: fade in and out; the end of a hold
      const held = {};
      for (const [key, w] of want) {
        let s = heldK.get(key); if (!s) { s = { k: 0, since: t, action: key.split(':')[0] }; heldK.set(key, s); }
        if (!s.on) { s.since = t; s.on = true; }
        s.gesture = w.gesture; s.id = w.h.id; s.side = w.h.side; s.seenAt = t;
      }
      let charging = false;
      for (const [key, s] of heldK) {
        const isOn = want.has(key);
        if (!isOn && s.on) { s.on = false; lastFire[s.gesture + ':' + s.id] = t; if (s.action === 'charge' && chargeHand === s.id) chargeHand = -1; }
        s.k = clamp(s.k + (isOn ? P.kIn : -P.kOut) * dt, 0, 1);
        if (!isOn && s.k <= 0) { heldK.delete(key); continue; }
        (held[s.action] || (held[s.action] = [])).push({ id: s.id, side: s.side, gesture: s.gesture, for: t - s.since, k: s.k, on: isOn });
        if (s.action === 'charge' && isOn) { charging = true; chargeHand = s.id; }
      }
      // ---- the charge: it fills while held (the music adds), and letting go throws it out as a shockwave
      if (charging) {
        const n = (held.charge || []).filter((q) => q.on).length;
        charge = clamp(charge + dt * (P.charge.rate * (1 + 0.5 * (n - 1)) + P.charge.level * (A.level || 0)) + P.charge.kick * (A.kickNow || 0), 0, 1);
        if (charge >= 1) { if (chargeFullAt === null) chargeFullAt = t; } else chargeFullAt = null;
      }
      const release = (!charging && chargeHand === -1) || (charging && chargeFullAt !== null && t - chargeFullAt > P.charge.auto);
      if (release) {
        const h = hands.find((q) => q.on) || null;
        if (charge >= P.charge.min) { lastShot = -9; shot('fist', 'shockwave', h, { power: charge }); }
        charge = 0; chargeFullAt = null; chargeHand = null;
        if (charging) for (const [key, s] of heldK) if (s.action === 'charge') { s.on = false; lastFire[s.gesture + ':' + s.id] = t + 0.6; heldK.delete(key); }      // (fired by itself: the fist must open before the next charge)
      } else if (!charging) { charge = Math.max(0, charge - dt * 0.8); chargeHand = null; }
      const spin = {}; for (const [id, s] of hs) spin[id] = s.spin;
      return { fired, held, charge, charging, rave, spin };
    }
    /** DEC 12: what each hand is read as now and the one power it runs (the ?gdebug=1 overlay, the tests) */
    function debug(snap) { const out = []; for (const h of (snap && snap.hands) || []) { const o = handOwner.get(h.id); out.push({ id: h.id, pose: h.pose || '-', conf: Math.round((h.k || 0) * 100) / 100, for: Math.round((h.poseFor || 0) * 100) / 100, power: o && o.on ? o.key.split(':')[0] : '-' }); } return out; }
    return {
      debug,
      step,
      setMap(m) { const was = map.rave; map = normalize(m); if (map.rave !== was) rave = map.rave; return map; },
      map: () => JSON.parse(JSON.stringify(map)),
      fire(action, more) { if (ACTIONS[action]) queued.push({ action, more }); return !!ACTIONS[action]; },
      reset() { hs.clear(); late.length = 0; runs.length = 0; heldK.clear(); charge = 0; chargeHand = null; chargeFullAt = null; lastShot = -9; for (const k of Object.keys(lastFire)) delete lastFire[k]; two.dist = null; two.wasFar = true; },
      params: P,
    };
  }
  return { create, normalize, glove, GESTURES, ACTIONS, DEFAULT_MAP, PARAMS, GLOVE_MODES, GLOVE_SET, STORE_KEY: 'vt-hand-powers', LINE: 'v9-handpowers' };
});
