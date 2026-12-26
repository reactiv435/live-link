// DEC 9 FACE, FACE MOVES: certain faces fire certain animations. Pure UMD, no DOM, no clock of its own.
// It reads the CALIBRATED 52 channels of js/face/face-fidelity.js (0 = his rest face, 1 = his strongest) and the head
// angles, and gives events; what an event DRAWS is the caller's (mask-face-morph.js draws the demo's; the show binds
// its own). Nothing here knows a picture.
//
//   const fm = VTFaceMoves.create();
//   const a = fm.step(tSec, { bs, head });        // bs: Float32Array(52) in VTFaceMoves.NAMES order, or { name: value }; head: { yaw, pitch } degrees
//   a.events   [{ move, phase, t, k }]            phase: 'fire' (it happened) | 'start' (a held move began to charge) | 'cancel' (let go too early) | 'end' (the face relaxed)
//   a.levels   { move: 0..1 }                     how far a held move has charged (cheekPuff, mouthO), or 1 while a fired face is still held
//   a.talking  true while his jaw moves like speech (mouth moves are not armed then)
//
// THE MAP (the default; the board's "Face Moves" card edits it through describe() / setMap()):
//   winkLeft / winkRight  one eye shut, the other open, 0.18 s         -> a lens flash and a beam glint on that side
//   browsUp               both brows up, held 0.45 s                    -> the ears spring up and a "!?" burst
//   bigSmile              a big smile both sides, held 0.5 s            -> the grin glows and the teeth sparkle (while held)
//   cheekPuff             cheeks puffed, lips shut: inflates while held -> pops to confetti when he lets go (or after 2 s)
//   tongueOut             tongue out, held 0.3 s                        -> a sound plus a slime drip
//   sneer                 nose sneer, held 0.3 s                        -> a steam puff from the nostrils
//   mouthO                mouth "O" held: 0.45 s, then charges 1.3 s    -> the hyper beam: 'start', a.levels.mouthO climbs, 'fire' at full, 'cancel' if he lets go
//   headShake             the head shaken (3 swings of 9 deg in 1.4 s)  -> a "NOPE" stamp
//   headNod               a nod (3 swings of 6 deg in 1.4 s)            -> an "APPROVED" stamp
// WHY TALKING DOES NOT FIRE THEM: every face has a level to reach (on), a lower level to leave (off: hysteresis, a
// wobble does not re-arm it), a time it must be HELD (dwell: a syllable is 60-150 ms), and a cooldown. Mouth moves are
// not armed while the jaw is moving like speech (and for 0.45 s after). A wink needs the OTHER eye open (a blink is
// both). A shake / nod needs three reversals, each bigger than the sway of a talking head.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceMoves = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const NAMES = ['browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
    'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft',
    'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthDimpleLeft',
    'mouthDimpleRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft', 'mouthPressRight',
    'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft',
    'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight', 'tongueOut'];
  const IDX = Object.fromEntries(NAMES.map((n, i) => [n, i]));
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  // on / off = the level to reach / to leave; dwell = seconds held before it counts; cooldown = seconds before it can fire again;
  // charge = seconds a held move takes to fill; max = seconds after which a held move goes off by itself; mouth = not armed while talking
  const DEFAULT_MAP = {
    winkLeft: { label: 'Wink (his left eye)', does: 'lens flash + beam glint, left', fx: 'lensFlashL', enabled: true, sens: 1, on: 0.6, off: 0.4, other: 0.35, dwell: 0.18, cooldown: 1.2, yawMax: 28 },
    winkRight: { label: 'Wink (his right eye)', does: 'lens flash + beam glint, right', fx: 'lensFlashR', enabled: true, sens: 1, on: 0.6, off: 0.4, other: 0.35, dwell: 0.18, cooldown: 1.2, yawMax: 28 },
    browsUp: { label: 'Both brows up, held', does: 'ears spring up + "!?" burst', fx: 'earsSpring', enabled: true, sens: 1, on: 0.5, off: 0.33, dwell: 0.25, cooldown: 3 },
    bigSmile: { label: 'Big smile', does: 'grin glows + teeth sparkle', fx: 'grinGlow', enabled: true, sens: 1, on: 0.65, off: 0.4, dwell: 0.5, cooldown: 4, mouth: true },
    cheekPuff: { label: 'Cheek puff', does: 'inflate, then pop to confetti', fx: 'puffPop', enabled: true, sens: 1, on: 0.5, off: 0.3, dwell: 0.35, charge: 1.2, max: 2.0, minPop: 0.25, cooldown: 5, jawMax: 0.18 },
    tongueOut: { label: 'Tongue out', does: 'a sound + slime drip', fx: 'slimeDrip', enabled: true, sens: 1, on: 0.55, off: 0.3, dwell: 0.3, cooldown: 4, mouth: true },
    sneer: { label: 'Nose sneer', does: 'steam puff from the nostrils', fx: 'steamPuff', enabled: true, sens: 1, on: 0.5, off: 0.3, dwell: 0.3, cooldown: 3, smileMax: 0.5 },
    mouthO: { label: 'Mouth "O", held', does: 'charge and fire the hyper beam', fx: 'hyperBeam', enabled: true, sens: 1, on: 0.5, off: 0.3, dwell: 0.45, charge: 1.3, cooldown: 6, jawMin: 0.1, mouth: true },
    headShake: { label: 'Head shake', does: '"NOPE" stamp', fx: 'stampNope', enabled: true, sens: 1, amp: 9, swings: 3, window: 1.4, cooldown: 3 },
    headNod: { label: 'Nod', does: '"APPROVED" stamp', fx: 'stampApproved', enabled: true, sens: 1, amp: 6, swings: 3, window: 1.4, cooldown: 3 },
  };
  const TALK = { speed: 1.2, tau: 0.3, hold: 0.45 };                 // jaw speed (range per second, smoothed) that counts as speech; how long after
  const NUM = ['sens', 'on', 'off', 'other', 'dwell', 'cooldown', 'charge', 'max', 'minPop', 'jawMax', 'jawMin', 'smileMax', 'yawMax', 'amp', 'swings', 'window'];

  function zigzag() { return { dir: 0, ext: NaN, at: [] }; }
  /** one sample of one head axis: records the time of every reversal that travelled at least `amp` degrees */
  function zz(z, v, t, amp, window) {
    if (!(z.ext === z.ext)) { z.ext = v; return; }
    if (z.dir === 0) { if (Math.abs(v - z.ext) >= amp) { z.dir = v > z.ext ? 1 : -1; z.ext = v; z.at.push(t); return; } }
    else if (z.dir > 0) { if (v > z.ext) z.ext = v; else if (z.ext - v >= amp) { z.dir = -1; z.ext = v; z.at.push(t); } }
    else if (v < z.ext) z.ext = v; else if (v - z.ext >= amp) { z.dir = 1; z.ext = v; z.at.push(t); }
    while (z.at.length && t - z.at[0] > window) z.at.shift();
    if (!z.at.length) { z.dir = 0; z.ext += 0.03 * (v - z.ext); }       // at rest the anchor follows slowly: a slow drift or a talking sway is not a swing
  }

  function create(opts) {
    const map = JSON.parse(JSON.stringify(DEFAULT_MAP));
    if (opts && opts.map) setMap(opts.map);
    const st = {}; for (const k of Object.keys(map)) st[k] = { phase: 'idle', since: 0, coolUntil: -1e9, held: 0 };
    let tPrev = NaN, jawPrev = NaN, talk = 0, talkUntil = -1e9;
    const zy = zigzag(), zp = zigzag();
    const levels = {}; for (const k of Object.keys(map)) levels[k] = 0;

    function setMap(patch) {
      let ok = true;
      for (const id of Object.keys(patch || {})) {
        const m = map[id], p = patch[id]; if (!m || !p || typeof p !== 'object') { ok = false; continue; }
        if ('enabled' in p) m.enabled = !!p.enabled;
        if (typeof p.fx === 'string' && p.fx.length < 40) m.fx = p.fx;
        for (const k of NUM) if (k in p) { const v = Number(p[k]); if (v === v && v >= 0 && v <= 60 && k in m) m[k] = v; else ok = false; }
        if (m.off > m.on) m.off = m.on * 0.7;
      }
      return ok;
    }

    function step(t, input) {
      const events = [], inp = input || {};
      const b = inp.bs, g = (n) => (b ? (b.length === NAMES.length ? b[IDX[n]] : b[n]) || 0 : 0);
      const dt = tPrev === tPrev ? Math.min(0.25, Math.max(0, t - tPrev)) : 0; tPrev = t;
      const lost = !b;
      // speech: the jaw's speed, smoothed
      const jaw = g('jawOpen');
      if (dt > 0 && jawPrev === jawPrev && !lost) { const sp = Math.abs(jaw - jawPrev) / dt; talk += Math.min(1, dt / TALK.tau) * (sp - talk); }
      jawPrev = lost ? NaN : jaw;
      if (talk > TALK.speed) talkUntil = t + TALK.hold;
      const talking = t < talkUntil;
      const head = inp.head || null, yaw = head ? head.yaw : 0;
      const smile = Math.min(g('mouthSmileLeft'), g('mouthSmileRight'));
      // the level of every face, 0..1 (before its own sensitivity)
      const L = {
        winkLeft: g('eyeBlinkLeft'), winkRight: g('eyeBlinkRight'),
        browsUp: Math.min(g('browInnerUp'), 0.5 * (g('browOuterUpLeft') + g('browOuterUpRight'))),
        bigSmile: smile, cheekPuff: g('cheekPuff'), tongueOut: g('tongueOut'),
        sneer: 0.5 * (g('noseSneerLeft') + g('noseSneerRight')),
        mouthO: Math.max(g('mouthFunnel'), 0.8 * g('mouthPucker')),
      };
      const allowed = {
        winkLeft: g('eyeBlinkRight') * map.winkLeft.sens <= map.winkLeft.other && Math.abs(yaw) <= map.winkLeft.yawMax,
        winkRight: g('eyeBlinkLeft') * map.winkRight.sens <= map.winkRight.other && Math.abs(yaw) <= map.winkRight.yawMax,
        browsUp: true, bigSmile: true, tongueOut: true,
        cheekPuff: jaw <= map.cheekPuff.jawMax,
        sneer: smile <= map.sneer.smileMax,
        mouthO: jaw >= map.mouthO.jawMin,
      };
      for (const id of Object.keys(L)) {
        const m = map[id], s = st[id], lv = lost ? 0 : L[id] * m.sens;
        const ok = m.enabled && !lost && allowed[id] && !(m.mouth && talking && s.phase !== 'held' && s.phase !== 'charging');
        if (s.phase === 'idle') {
          levels[id] = 0;
          if (ok && lv >= m.on && t >= s.coolUntil) { s.phase = 'arming'; s.since = t; }
        } else if (s.phase === 'arming') {
          if (!ok || lv < m.off) s.phase = 'idle';
          else if (t - s.since >= m.dwell) {
            if (m.charge) { s.phase = 'charging'; s.since = t; events.push({ move: id, phase: 'start', t, k: 0, fx: m.fx }); }
            else { s.phase = 'held'; s.coolUntil = t + m.cooldown; levels[id] = 1; events.push({ move: id, phase: 'fire', t, k: 1, fx: m.fx }); }
          }
        } else if (s.phase === 'charging') {
          const held = t - s.since, k = clamp01(held / m.charge), gone = !m.enabled || lost || lv < m.off || !allowed[id];
          levels[id] = k;
          if (id === 'cheekPuff') {                                  // pops when he lets go (if it had time to swell) or at its limit
            if (gone || held >= m.max) {
              if (held >= m.minPop) { events.push({ move: id, phase: 'fire', t, k, fx: m.fx }); s.coolUntil = t + m.cooldown; }
              else events.push({ move: id, phase: 'cancel', t, k, fx: m.fx });
              s.phase = gone ? 'idle' : 'held'; levels[id] = 0;
            }
          } else if (gone) { events.push({ move: id, phase: 'cancel', t, k, fx: m.fx }); s.phase = 'idle'; levels[id] = 0; s.coolUntil = t + 0.6; }
          else if (k >= 1) { events.push({ move: id, phase: 'fire', t, k: 1, fx: m.fx }); s.phase = 'held'; s.coolUntil = t + m.cooldown; levels[id] = 1; }
        } else if (s.phase === 'held') {
          levels[id] = map[id].charge ? 0 : 1;
          if (lost || lv < m.off || !m.enabled) { s.phase = 'idle'; levels[id] = 0; events.push({ move: id, phase: 'end', t, k: 0, fx: m.fx }); }
        }
      }
      // the head: a shake (yaw) and a nod (pitch)
      if (head && !lost) {
        const S = map.headShake, Nn = map.headNod;
        zz(zy, head.yaw, t, S.amp / S.sens, S.window); zz(zp, head.pitch, t, Nn.amp / Nn.sens, Nn.window);
        const shake = zy.at.length >= S.swings + 1, nod = zp.at.length >= Nn.swings + 1;   // the first entry is the start of the first swing
        if (shake && !(nod && zp.at.length > zy.at.length)) {
          if (S.enabled && t >= st.headShake.coolUntil) { events.push({ move: 'headShake', phase: 'fire', t, k: 1, fx: S.fx }); st.headShake.coolUntil = t + S.cooldown; }
          zy.at.length = 0; zp.at.length = 0;
        } else if (nod) {
          if (Nn.enabled && t >= st.headNod.coolUntil) { events.push({ move: 'headNod', phase: 'fire', t, k: 1, fx: Nn.fx }); st.headNod.coolUntil = t + Nn.cooldown; }
          zy.at.length = 0; zp.at.length = 0;
        }
      } else { zy.dir = 0; zy.ext = NaN; zy.at.length = 0; zp.dir = 0; zp.ext = NaN; zp.at.length = 0; }
      return { events, levels, talking, talk };
    }

    return {
      step, setMap,
      getMap: () => JSON.parse(JSON.stringify(map)),
      resetMap() { const d = JSON.parse(JSON.stringify(DEFAULT_MAP)); for (const k of Object.keys(d)) map[k] = d[k]; },
      /** the board's "Face Moves" card: one row per move (a switch, a sensitivity slider 0.5..2, what it does) */
      describe: () => Object.keys(map).map((id) => ({ id, label: map[id].label, does: map[id].does, fx: map[id].fx, enabled: map[id].enabled, sens: map[id].sens })),
      phases: () => Object.fromEntries(Object.keys(st).map((k) => [k, st[k].phase])),
    };
  }

  /** The hyper beam hook: turns mouthO's events and level into what js/v9/hyper-fx.js draws (VTHyperFx.draw(ctx, P): P.charge 0..1,
   *  P.beam 0..1, P.age seconds). hyper-fx.js is CALLED, never edited. beam.update(t, a) each frame -> { charge, beam, age } or null when dark. */
  function beamDriver(o) {
    const B = { beamSecs: 1.6, fade: 0.25, ...(o || {}) };
    let firedAt = -1e9, charge = 0;
    return {
      update(t, a) {
        for (const e of a.events) if (e.move === 'mouthO') { if (e.phase === 'fire') firedAt = t; }
        const lv = a.levels.mouthO || 0, age = t - firedAt;
        charge = age < B.beamSecs ? 1 : lv > charge ? lv : Math.max(lv, charge - 0.08);   // a cancelled charge dies down, it does not snap off
        if (age < B.beamSecs) return { charge: 1, beam: Math.min(1, age / 0.12) * clamp01((B.beamSecs - age) / B.fade), age };
        return charge > 0.01 ? { charge, beam: 0, age: 0 } : null;
      },
    };
  }
  return { create, beamDriver, NAMES, IDX, DEFAULT_MAP, TALK };
});
