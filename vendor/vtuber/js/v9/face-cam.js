// DEC 11 FACE CAM: HIS REAL FACE, NO MASK, AND HIS FACE IS THE CONTROLLER. Pure UMD, no DOM, no clock of its own.
// Camera mode (mask/mask-cam.js) already lays a see-through layer over his real camera; Face Cam reads his face from the
// phone tracker (52 MediaPipe scores, the 4x4 head matrix, the 478-point face map) and says which FACE GESTURE just
// happened. What each gesture DOES is a map he owns (the Face Cam card): any gesture -> any effect (js/v9/fx-face-cam.js draws).
//
//   const fc = VTFaceCam.create({ map });                 // map: setMap()'s shape; nothing given = DEFAULT_MAP
//   const a = fc.step(t, { bs, mat, lm, w, h });           // bs: 52 scores in MediaPipe's order (with _neutral first) or { name: value };
//                                                          // mat: the 4x4 head matrix (column-major, 16 numbers); lm: 478 x 3 (0..1 of the picture); w, h: the picture
//   a.events  [{ gesture, fx, phase, t, k }]   phase 'fire' (do it) | 'start' (a held gesture began to charge) | 'cancel' | 'end' (he let go)
//   a.levels  { gesture: 0..1 }                 1 while a fired gesture is still held (an effect can last as long as his face does); a charge climbing
//   a.talking true while his jaw moves like speech: mouth gestures are not armed then
//   a.derived { tongue, mouthO, sneer, browsDown }   the gestures the phone does not score, made from the face map (0..1)
//   a.head    { yaw, pitch, roll } degrees, from the head matrix
//
// WHY TALKING DOES NOT FIRE THEM (his show is talking about music on camera):
//   LEVEL + HYSTERESIS  each gesture has a level to reach (on) and a lower one to leave (off).
//   DWELL               held for `dwell` s before it counts (a syllable is 60-150 ms).
//   TALKING GATE        speech is the jaw going up and down: 4 or more jaw reversals of 0.07 or more within 1.1 s (and 0.5 s
//                       after) = talking, and the mouth gestures (tongue, mouth O, roar) are not armed. One big open (a roar) is
//                       ONE reversal, so a roar is never mistaken for talk.
//   COOLDOWN            each gesture rests `cooldown` s after it fires.
//   GUARDS              a wink needs the other eye clearly open; the long blink needs no big smile (a grin squints both eyes);
//                       a nod / shake needs three swings bigger than a talking head's sway.
// TONGUE / CHEEK / SNEER: the phone's model scores tongueOut, cheekPuff and noseSneer as 0, so they come from the face map:
//   tongue = the lips parted further than the jaw explains (something is between them), mouth gated; its threshold is on the card (tongueGap).
//   mouth O = a narrow, round mouth (the corners pulled in against his rest width) that is open; sneer = the upper lip pulled up.
//   brows down = the brows nearer the eyes than at rest. "Rest" is learned while his face is quiet (a slow average), so it is his own face.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceCam = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const MP_NAMES = ['_neutral', 'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
    'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight',
    'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight',
    'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight',
    'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft',
    'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight'];
  const MP_IDX = Object.fromEntries(MP_NAMES.map((n, i) => [n, i]));
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  // THE EFFECTS a gesture can fire (js/v9/fx-face-cam.js draws each, anchored on his face). `where` = what it sits on.
  const EFFECTS = Object.freeze({
    smileLight: { label: 'Warm smile', where: 'cheeks', hold: true, secs: 1.35 },
    wow: { label: 'Eye light', where: 'eyes', hold: true, secs: 1.4 },
    sparkleTears: { label: 'Tears', where: 'cheeks', hold: true, secs: 2.65 },
    halo: { label: 'Hair light', where: 'head', hold: true, secs: 2.4 },
    fireBreath: { label: 'Fire breath', where: 'mouth', hold: true, secs: 1.4 },
    laserEyes: { label: 'Laser eyes', where: 'eyes', hold: false, secs: 1.6 },
    none: { label: 'Nothing', where: '', hold: false, secs: 0 },
  });
  // Old local presets can supply these IDs. No retired sticker artwork or
  // hard-edged ring is reachable via a restored map or an old preview ID.
  const legacy=Object.freeze({horns:'halo',starWink:'wow',bleh:'smileLight',shockRing:'wow',stampYes:'smileLight',stampNope:'none'});
  const FX_IDS = Object.keys(EFFECTS);

  // on / off = the level to reach / leave; dwell = s held before it counts; cooldown = s before it can fire again; mouth = gated by talking;
  // charge = s a held gesture takes to fill (it fires when he LETS GO: the long blink's lasers come out when he opens his eyes)
  // Only compound expressions are enabled out of the box. Larger powers
  // and custom triggers need their switch on the host's Face Cam card.
  const DEFAULT_MAP = {
    smile: { label: 'Big smile', fx: 'smileLight', enabled: true, sens: 1, on: .63, off: .37, dwell: .19, cooldown: .6, talk: false },
    wideEyes: { label: 'Surprised eyes', fx: 'wow', enabled: true, sens: 1, on: .46, off: .23, dwell: .17, cooldown: .65, talk: false },
    sad: { label: 'Sad expression', fx: 'sparkleTears', enabled: true, sens: 1, on: .29, off: .16, dwell: .28, cooldown: .9, talk: true },
    browsUp: { label: 'Brows up', fx: 'halo', enabled: false, sens: 1, on: .84, off: .56, dwell: .48, cooldown: 4, talk: true },
    roar: { label: 'Jaw open wide (roar)', fx: 'fireBreath', enabled: false, sens: 1, on: .74, off: .46, dwell: .48, cooldown: 4, talk: true },
    longBlink: { label: 'Eyes shut, held (then open)', fx: 'laserEyes', enabled: false, sens: 1, on: .7, off: .5, dwell: .35, charge: .7, max: 3, cooldown: 4, smileMax: .5 },
    browsDown: { label: 'Brows down (frown)', fx: 'sparkleTears', enabled: false, sens: 1, on: .65, off: .38, dwell: .6, cooldown: 5, smileMax: .4, talk: true },
    winkLeft: { label: 'Wink (left eye)', fx: 'wow', enabled: false, sens: 1, on: .55, off: .4, other: .3, dwell: .3, cooldown: 3, yawMax: 30, talk: true },
    winkRight: { label: 'Wink (right eye)', fx: 'wow', enabled: false, sens: 1, on: .55, off: .4, other: .3, dwell: .3, cooldown: 3, yawMax: 30, talk: true },
    tongue: { label: 'Tongue out', fx: 'smileLight', enabled: false, sens: 1, on: .55, off: .3, dwell: .45, cooldown: 5, talk: true, tongueGap: .16, smileMax: .3 },
    mouthO: { label: 'Mouth "O"', fx: 'wow', enabled: false, sens: 1, on: .7, off: .62, dwell: .4, cooldown: 4, talk: true },
    nod: { label: 'Nod', fx: 'smileLight', enabled: false, sens: 1, amp: 10, big: 20, swings: 3, window: 3.5, swingMax: 1.3, cooldown: 5, talk: true },
    shake: { label: 'Head shake', fx: 'wow', enabled: false, sens: 1, amp: 12, big: 24, swings: 3, window: 2.0, swingMax: .75, cooldown: 5, talk: true },
  };
  const GLOBAL = { gap: 1.2 };      // s: no two effects closer than this (a fire that would land sooner waits while the gesture is still held)
  const GESTURES = Object.keys(DEFAULT_MAP);
  const NUM = ['sens', 'on', 'off', 'other', 'dwell', 'cooldown', 'charge', 'max', 'smileMax', 'yawMax', 'amp', 'swings', 'window', 'swingMax', 'tongueGap', 'big'];
  const TALK = { amp: 0.07, reversals: 4, window: 1.1, hold: 1.0 };
  const REST_TAU = 6;          // s: how fast "his rest face" follows him while he is quiet

  // ---------------------------------------------------------------- the face map's measures (in units of the distance between his eye corners)
  /** lm: 478 x 3 numbers (0..1 of a w x h picture) -> { open, mouthW, upper, lower, brow, ok } or null */
  function measures(lm, w, h) {
    if (!lm || lm.length < 468 * 3) return null;
    const W = w || 1, Hh = h || 1;
    const d = (a, b) => Math.hypot((lm[a * 3] - lm[b * 3]) * W, (lm[a * 3 + 1] - lm[b * 3 + 1]) * Hh, (lm[a * 3 + 2] - lm[b * 3 + 2]) * W);      // (3D: a turned or tipped head foreshortens less)
    const nose = d(168, 2); if (!(nose > 1e-6)) return null;
    const eyes = d(33, 263); if (!(eyes > 1e-6)) return null;
    return {
      eyes,
      open: d(13, 14) / eyes,                                   // the inner lips apart
      mouthW: d(61, 291) / eyes,                                // corner to corner
      upper: d(0, 13) / eyes,                                   // the upper lip's height (a sneer pulls it up: it shrinks)
      lower: d(14, 17) / eyes,
      brow: (d(105, 159) + d(334, 386)) / 2 / nose,             // brow to the top of the eye, against the nose's length (both up-down: a nod cancels out)
    };
  }
  /** the head matrix (column-major 4 x 4) -> { yaw, pitch, roll } degrees */
  function headAngles(m) {
    if (!m || m.length < 16) return null;
    const deg = 180 / Math.PI;
    return { yaw: Math.atan2(m[8], m[10]) * deg, pitch: Math.asin(Math.max(-1, Math.min(1, -m[9]))) * deg, roll: Math.atan2(m[1], m[0]) * deg };
  }
  /** the gestures the phone does not score, 0..1, from the measures, his rest and the scores (g(name)) */
  function derive(M, rest, g, map) {
    if (!M || !rest) return { tongue: 0, mouthO: 0, sneer: 0, browsDown: 0 };
    const jaw = g('jawOpen'), gap = (map && map.tongue && map.tongue.tongueGap) || DEFAULT_MAP.tongue.tongueGap;
    const excess = M.open - 0.45 * jaw;                        // the lips apart beyond what the jaw explains (his own ratio measured 0.42-0.45 on a plain open)
    const tongue = Math.max(clamp01((excess - gap) / 0.14), g('tongueOut'));
    const narrow = clamp01((1 - M.mouthW / rest.mouthW - 0.05) / 0.09), opened = clamp01((M.open - 0.07) / 0.07);
    const mouthO = Math.max(narrow * opened * (jaw < 0.6 ? 1 : 0), g('mouthFunnel'), 0.8 * g('mouthPucker') * opened);
    const sneer = Math.max(clamp01((1 - M.upper / rest.upper - 0.12) / 0.15), 0.5 * (g('noseSneerLeft') + g('noseSneerRight')));
    const browsDown = clamp01((1 - (M.brow + 0.15 * (M.sinPitch || 0)) / rest.brow - 0.12) / 0.1);      // (his brow-to-eye ratio drifts about 8 % with no frown: a real frown is 12 % and more; a head tipped down shortens it a little, put back)
    return { tongue, mouthO, sneer, browsDown };
  }

  function zigzag() { return { dir: 0, ext: NaN, at: [] }; }
  /** one sample of a signal: records the time of every reversal that travelled at least `amp` */
  function zz(z, v, t, amp, window, settle, maxGap) {
    // each reversal keeps its time AND the extreme it turned at (z.ex): the swing's size is the spread of those extremes
    if (!z.ex) z.ex = [];
    const push = (turned) => { if (maxGap && z.at.length && t - z.at[z.at.length - 1] > maxGap) { z.at.length = 0; z.ex.length = 0; } z.at.push(t); z.ex.push(turned); };      // (a slow sway is not a shake: swings must follow each other quickly)
    if (!(z.ext === z.ext)) { z.ext = v; return; }
    if (z.dir === 0) { if (Math.abs(v - z.ext) >= amp) { const o = z.ext; z.dir = v > z.ext ? 1 : -1; z.ext = v; push(o); } }
    else if (z.dir > 0) { if (v > z.ext) z.ext = v; else if (z.ext - v >= amp) { const o = z.ext; z.dir = -1; z.ext = v; push(o); } }
    else if (v < z.ext) z.ext = v; else if (v - z.ext >= amp) { const o = z.ext; z.dir = 1; z.ext = v; push(o); }
    while (z.at.length && t - z.at[0] > window) { z.at.shift(); z.ex.shift(); }
    if (!z.at.length) { z.dir = 0; z.ext += (settle || 0.012) * (v - z.ext); }
  }
  /** the biggest swing among the reversals counted (degrees for the head) */
  const zzSpan = (z) => (z.ex && z.ex.length ? Math.max(...z.ex) - Math.min(...z.ex) : 0);

  /** the talking gate on its own (tests): feed jaw values -> true while it looks like speech */
  function talkGate() {
    const z = zigzag(); let until = -1e9;
    return { step(t, jaw) { zz(z, jaw, t, TALK.amp, TALK.window, 0.2); if (z.at.length >= TALK.reversals) until = t + TALK.hold; return t < until; }, reversals: () => z.at.length };
  }

  function cleanMap(src) {
    const map = JSON.parse(JSON.stringify(DEFAULT_MAP));
    if (src) setInto(map, src);
    return map;
  }
  function setInto(map, patch) {
    let ok = true;
    for (const id of Object.keys(patch || {})) {
      const m = map[id], p = patch[id]; if (!m || !p || typeof p !== 'object') { ok = false; continue; }
      if ('enabled' in p) m.enabled = p.enabled === true;
      if ('fx' in p) { if (typeof p.fx === 'string' && FX_IDS.includes(p.fx)) m.fx = p.fx; else ok = false; }
      for (const k of NUM) if (k in p) { const v = Number(p[k]); if (v === v && v >= 0 && v <= 60 && k in m) m[k] = v; else ok = false; }
      if (m.off !== undefined && m.off > m.on) m.off = m.on * 0.7;
    }
    return ok;
  }

  // The same reader as the camera's own reactions (js/v9/face-read.js): smile, surprise
  // and sad mean the same on the card and on the show. It compares with his own rest.
  const reading = () => { try { return (typeof globalThis !== 'undefined' ? globalThis : self).RVFaceRead || null; } catch (e) { return null; } };
  function create(opts) {
    const o = opts || {}, map = cleanMap(o.map), names = o.bsNames || MP_NAMES, reader = (o.reader || reading())?.create() || null;
    const idx = names === MP_NAMES ? MP_IDX : Object.fromEntries(names.map((n, i) => [n, i]));
    const st = {}; for (const k of GESTURES) st[k] = { phase: 'idle', since: 0, coolUntil: -1e9 };
    const levels = {}; for (const k of GESTURES) levels[k] = 0;
    const talk = talkGate(), zy = zigzag(), zp = zigzag();
    let lastFireAt = -1e9, eyesBusyUntil = -1e9, rest = null, restN = 0, tPrev = NaN, talking = false, lastHead = null;

    function step(t, input) {
      const inp = input || {}, events = [], b = inp.bs;
      const g = (n) => { if (!b) return 0; if (Array.isArray(b) || ArrayBuffer.isView(b)) { const i = idx[n]; return i === undefined ? 0 : +b[i] || 0; } return +b[n] || 0; };
      const dt = tPrev === tPrev ? Math.min(0.25, Math.max(0, t - tPrev)) : 0; tPrev = t;
      const M = measures(inp.lm, inp.w, inp.h), head = headAngles(inp.mat), lost = !b || inp.found === false;
      if (head) lastHead = head;
      if (M && head) M.sinPitch = Math.sin(head.pitch * Math.PI / 180);
      const jaw = g('jawOpen');
      talking = lost ? false : talk.step(t, jaw);
      // his rest face: learned while he is quiet (not talking, nothing armed, mouth near shut)
      const busy = GESTURES.some((k) => st[k].phase !== 'idle');
      if (M && !lost) {
        if (!rest) { rest = { mouthW: M.mouthW, upper: M.upper, brow: M.brow + 0.15 * (M.sinPitch || 0) }; restN = 1; }
        else if (!talking && !busy && jaw < 0.12 && M.open < 0.1 && Math.min(g('mouthSmileLeft'), g('mouthSmileRight')) < 0.5) {
          const a = restN < 30 ? 1 / ++restN : Math.min(1, dt / REST_TAU);
          for (const k of ['mouthW', 'upper']) rest[k] += a * (M[k] - rest[k]);
          rest.brow += a * (M.brow + 0.15 * (M.sinPitch || 0) - rest.brow);
        }
      }
      const D = derive(M, rest, g, map);
      const smile = Math.min(g('mouthSmileLeft'), g('mouthSmileRight'));
      const cheek = (g('cheekSquintLeft') + g('cheekSquintRight')) * .5;
      const inner = g('browInnerUp'), brow = Math.max(inner, (g('browOuterUpLeft') + g('browOuterUpRight')) * .5);
      const frown = Math.min(g('mouthFrownLeft'),g('mouthFrownRight'));
      const bl = g('eyeBlinkLeft'), br = g('eyeBlinkRight'), yaw = head ? head.yaw : 0;
      const L = {
        roar: jaw, longBlink: Math.min(bl, br), wideEyes: Math.min(g('eyeWideLeft'), g('eyeWideRight')), smile,
        sad: frown,
        browsUp: Math.max(g('browInnerUp'), 0), browsDown: D.browsDown, winkLeft: bl, winkRight: br, tongue: D.tongue, mouthO: D.mouthO,
      };
      // A natural face the reader is sure of counts as reached. His own sensitivity still scales it.
      const mild = reader && b && inp.found !== false ? reader.read(t, g, inp.lm, (inp.w || 1) / (inp.h || 1)) : null;
      const sure = { smile: mild?.level.smile > 0, wideEyes: mild?.level.wow > 0, sad: mild?.level.sad > 0 };
      for (const id of Object.keys(sure)) if (sure[id]) L[id] = Math.max(L[id], map[id].on * 1.15);
      const allowed = {
        roar: true, mouthO: true, browsUp: true,
        smile: smile > .33 && (cheek > .12 || smile > .72),
        wideEyes: brow > .29 && Math.max(bl,br) < .42,
        sad: inner > .28 && smile < .19 && frown > .12,
        // the tongue: never on a grin or a sneer (both part the lips too), never on a wide jaw
        tongue: jaw < map.roar.on && smile <= map.tongue.smileMax && D.sneer < 0.35 && Math.max(g('mouthUpperUpLeft'), g('mouthUpperUpRight')) < 0.35 && Math.max(g('mouthStretchLeft'), g('mouthStretchRight')) < 0.4,
        longBlink: smile <= map.longBlink.smileMax,
        browsDown: smile <= map.browsDown.smileMax && g('browInnerUp') < 0.4,
        winkLeft: br * map.winkLeft.sens <= bl * map.winkLeft.sens - map.winkLeft.other && Math.abs(yaw) <= map.winkLeft.yawMax,
        winkRight: bl * map.winkRight.sens <= br * map.winkRight.sens - map.winkRight.other && Math.abs(yaw) <= map.winkRight.yawMax,
      };
      for (const id of Object.keys(sure)) if (sure[id]) allowed[id] = true;
      for (const id of Object.keys(L)) {
        const m = map[id], s = st[id], lv = lost ? 0 : L[id] * m.sens;
        const ok = m.enabled && m.fx !== 'none' && !lost && allowed[id] && !((m.talk || m.mouth) && talking && (s.phase === 'idle' || s.phase === 'arming'));
        // A source starting on a stationary pose must see that gesture
        // released before a fresh hold can begin, including restored settings.
        if(lost || !m.enabled) {s.ready=false;s.neutral=null;}
        else if(lv < m.off) {
          if(s.neutral == null)s.neutral=t;
          if(t-s.neutral>=.09)s.ready=true;
        } else s.neutral=null;
        if (s.phase === 'idle') {
          levels[id] = 0;
          if (s.ready && ok && lv >= m.on && t >= s.coolUntil) { s.phase = 'arming'; s.since = t; s.samples=1; }
        } else if (s.phase === 'arming') {
          if (!ok || lv < m.off) s.phase = 'idle';
          else if (++s.samples>=3 && t - s.since >= m.dwell && t >= lastFireAt + GLOBAL.gap) {
            if (m.charge) { s.phase = 'charging'; s.since = t; events.push({ gesture: id, fx: m.fx, phase: 'start', t, k: 0 }); }
            else { s.phase = 'held'; s.coolUntil = t + m.cooldown; lastFireAt = t; levels[id] = 1; events.push({ gesture: id, fx: m.fx, phase: 'fire', t, k: 1 }); }
          }
        } else if (s.phase === 'charging') {
          // the long blink: charges while his eyes are shut, FIRES when he opens them (or at `max`); let go too early = cancel
          const held = t - s.since, k = clamp01(held / m.charge), gone = !m.enabled || lost || lv < m.off;
          levels[id] = k;
          if (gone || held >= m.max) {
            if (ok && lv < m.off && k >= 1 && t >= lastFireAt + GLOBAL.gap) { events.push({ gesture: id, fx: m.fx, phase: 'fire', t, k: 1 }); s.coolUntil = t + m.cooldown; lastFireAt = t; }
            else { events.push({ gesture: id, fx: m.fx, phase: 'cancel', t, k }); s.coolUntil = t + 0.4; }
            s.phase = gone ? 'idle' : 'held'; levels[id] = 0;
          }
        } else if (s.phase === 'held') {
          levels[id] = m.charge ? 0 : 1;
          if (!ok || lv < m.off) {
            if(s.release==null)s.release=t;
            if(!m.enabled||lost||t-s.release>=.105) {
              s.phase='idle';s.release=null;levels[id]=0;
              events.push({ gesture:id,fx:m.fx,phase:'end',t,k:0 });
            }
          } else s.release=null;
        }
      }
      // the head: a shake (yaw) and a nod (pitch), each three swings in its window. (Winking, he jerks his head: no shake within 0.8 s of one eye shut.)
      if (Math.max(bl, br) > 0.5 && Math.abs(bl - br) > 0.25) eyesBusyUntil = t + 0.8;
      if (head && !lost) {
        const S = map.shake, N = map.nod;
        zz(zy, head.yaw, t, S.amp / S.sens, S.window, 0, S.swingMax); zz(zp, head.pitch, t, N.amp / N.sens, N.window, 0, N.swingMax);
        const shake = zy.at.length >= S.swings + 1 && zzSpan(zy) >= S.big / S.sens, nod = zp.at.length >= N.swings + 1 && zzSpan(zp) >= N.big / N.sens;      // three swings, one of them big
        if (shake && !(nod && zp.at.length > zy.at.length)) {
          if (S.enabled && !(S.talk && talking) && t >= st.shake.coolUntil && t >= eyesBusyUntil && t >= lastFireAt + GLOBAL.gap) { events.push({ gesture: 'shake', fx: S.fx, phase: 'fire', t, k: 1 }); st.shake.coolUntil = t + S.cooldown; lastFireAt = t; }
          zy.at.length = 0; zp.at.length = 0; zy.ex.length = 0; zp.ex.length = 0;
        } else if (nod) {
          if (N.enabled && !(N.talk && talking) && t >= st.nod.coolUntil && t >= lastFireAt + GLOBAL.gap) { events.push({ gesture: 'nod', fx: N.fx, phase: 'fire', t, k: 1 }); st.nod.coolUntil = t + N.cooldown; lastFireAt = t; }
          zy.at.length = 0; zp.at.length = 0; zy.ex.length = 0; zp.ex.length = 0;
        }
      } else { zy.dir = 0; zy.ext = NaN; zy.at.length = 0; zp.dir = 0; zp.ext = NaN; zp.at.length = 0; }
      return { events, levels, talking, derived: D, head: head || lastHead, rest: rest ? { ...rest } : null };
    }

    return {
      step,
      setMap: (patch) => setInto(map, patch),
      getMap: () => JSON.parse(JSON.stringify(map)),
      resetMap() { const d = cleanMap(null); for (const k of Object.keys(d)) map[k] = d[k]; },
      /** the card: one row per gesture (a switch, the effect it fires, a sensitivity 0.5..2) */
      describe: () => GESTURES.map((id) => ({ id, label: map[id].label, fx: map[id].fx, enabled: map[id].enabled, sens: map[id].sens })),
      phases: () => Object.fromEntries(GESTURES.map((k) => [k, st[k].phase])),
    };
  }
  // A recalled preset changes expression sensitivity only. Bigger powers
  // cannot be armed by simply selecting a more responsive expression preset.
  const accents = sens => Object.fromEntries(['smile','wideEyes','sad'].map(g=>[g,{sens}]));
  const PRESETS = { default:{}, chill:accents(.88), wild:accents(1.16) };
  /** a map patch from anywhere (saved, sent) -> a clean one: { gesture: { fx, enabled, sens, tongueGap? } } (unknown = dropped, numbers clamped) */
  function cleanPatch(v) {
    const out = {}; if (!v || typeof v !== 'object') return out;
    for (const g of GESTURES) {
      const p = v[g]; if (!p || typeof p !== 'object') continue;
      const r = {};
      if (typeof p.fx === 'string') {
        const fx=Object.prototype.hasOwnProperty.call(legacy,p.fx)?legacy[p.fx]:p.fx;
        if(FX_IDS.includes(fx))r.fx=fx;
      }
      if (typeof p.enabled === 'boolean') r.enabled = p.enabled;
      if (Number.isFinite(+p.sens) && p.sens !== null && p.sens !== '') r.sens = Math.min(2, Math.max(0.5, +p.sens));
      if (g === 'tongue' && Number.isFinite(+p.tongueGap) && p.tongueGap !== null && p.tongueGap !== '') r.tongueGap = Math.min(0.3, Math.max(0.08, +p.tongueGap));
      if (Object.keys(r).length) out[g] = r;
    }
    return out;
  }
  /** THE WIRE (js/logic.js readAvatarMessage keeps `faceCam` through this): { on: true, map, preset?, hands?, pulse?: false, test? } or null (off) */
  function cleanWire(v) {
    if (!v || typeof v !== 'object' || v.on !== true) return null;
    const o = { on: true, map: cleanPatch(v.map) };
    if (typeof v.preset === 'string' && PRESETS[v.preset]) o.preset = v.preset;
    if (v.pulse === false) o.pulse = false; // beat light only while an intentional power is visible
    if (v.hands === 'camhands' || v.hands === 'powers' || v.hands === 'off') o.hands = v.hands;      // not there = auto (powers when the page has them, else Camera Hands)
    const t = v.test; if (t && typeof t === 'object' && typeof t.fx === 'string' && FX_IDS.includes(t.fx) && Number.isFinite(+t.n)) o.test = { fx: t.fx, n: +t.n, at: Number.isFinite(+t.at) ? +t.at : 0 };
    return o;
  }
  /** the map a wire message means: the preset under his own changes */
  function wireMap(w) { const p = (w && PRESETS[w.preset]) || {}, m = {}; for (const g of GESTURES) { const a = Object.assign({}, p[g] || {}, (w && w.map && w.map[g]) || {}); if (Object.keys(a).length) m[g] = a; } return m; }
  return { create, GLOBAL, cleanMap, cleanPatch, cleanWire, wireMap, PRESETS, measures, headAngles, derive, talkGate, MP_NAMES, EFFECTS, FX_IDS, GESTURES, DEFAULT_MAP, TALK };
});
