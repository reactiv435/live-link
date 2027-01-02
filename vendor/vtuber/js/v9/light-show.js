// THE LIGHT SHOW (Dec 24 evening, items 72, 86, 89, 97). One festival rig for EVERY world: moving heads with real light
// cones, laser fans, spark fountains and fire launchers at the back, run by one conductor like a lighting desk: programs
// that change on the phrase, calm verses, builds that tighten, drops that open everything.
//
//   where    behind the host, in front of the world. Mask worlds and host worlds: right after the world itself is drawn
//            (a wrapper round VTMaskWorlds.create().hook). The three venues: js/host28/venue-scene.js calls draw().
//   cost     one small buffer, one instanced draw call, one program made ahead. No textures, no reads, no garbage.
//   safety   never bright over the face (a soft oval stays clear), at most three flashes a second (one shared ledger),
//            nothing but slow moving light without music.
// The conductor is pure (tests/night-worlds-lights.test.cjs); the drawing is raw WebGL2.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.RVLightShow = api;
  try { api.wrap(root.VTMaskWorlds); } catch (e) { /* worlds without lights */ }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => (x > a ? (x < b ? x : b) : a), mix = (a, b, k) => a + (b - a) * k;
  const ease = (dt, tau) => 1 - Math.exp(-dt / tau), hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const now = () => (root.performance ? root.performance.now() : Date.now());

  // ================================================================ 1. the conductor
  // Colours in light, not paint. [a, b, laser]
  const RUBY = [1, 0.035, 0.075], GOLD = [1, 0.52, 0.12], PEARL = [1, 0.80, 0.60], WHITE = [1, 0.93, 0.86], CYAN = [0.05, 0.75, 1], VIOLET = [0.48, 0.10, 1], GREEN = [0.08, 1, 0.34], AMBER = [1, 0.34, 0.04], PINK = [1, 0.08, 0.42], BLUE = [0.06, 0.22, 1];
  const HOUSE = [[RUBY, GOLD, RUBY], [RUBY, PEARL, GREEN], [VIOLET, RUBY, CYAN], [GOLD, PINK, RUBY], [BLUE, RUBY, CYAN]];
  const SETS = {
    foundry3d: [[AMBER, RUBY, RUBY], [CYAN, AMBER, CYAN], [RUBY, PEARL, GREEN], [VIOLET, CYAN, PINK]],
    willow3d: [[AMBER, VIOLET, GREEN], [GOLD, CYAN, GREEN], [PINK, GOLD, CYAN], [VIOLET, GREEN, VIOLET]],
    aurora: [[GOLD, VIOLET, CYAN], [CYAN, RUBY, GOLD]], ocean: [[CYAN, BLUE, GREEN], [CYAN, PEARL, CYAN]], arctic: [[CYAN, PEARL, BLUE], [VIOLET, CYAN, CYAN]],
    'neon-city': [[PINK, CYAN, CYAN], [VIOLET, CYAN, PINK]], matrix: [[GREEN, PEARL, GREEN], [GREEN, CYAN, GREEN]], subway3d: [[CYAN, RUBY, CYAN], [BLUE, PINK, GREEN]],
    circuit: [[RUBY, GOLD, RUBY], [RUBY, PEARL, GOLD], [VIOLET, RUBY, CYAN], [GOLD, PINK, RUBY]],
    beach: [[GOLD, PINK, CYAN], [CYAN, GOLD, CYAN]], heaven: [[WHITE, RUBY, RUBY], [RUBY, WHITE, WHITE]], drive3d: [[PINK, BLUE, CYAN], [VIOLET, AMBER, PINK]],
  };
  // where a world has ground for a fire launcher: y and x in the picture (half-heights, shares of the half width), its size.
  // A world that is not here has nothing to stand one on: it gets the lights, no launchers and no fire.
  const GROUND = new Map([
    [SETS.willow3d, { farm: true, y: -0.315, x: [0.90, 0.53], size: 1, tall: [0.27, 0.40] }],
    [SETS.foundry3d, { y: -0.47, x: [0.80, 0.62], size: 1.05, tall: [0.42, 0.50] }],
    [SETS['neon-city'], { hz: -0.45, soft: 0.72, slow: 0.30, truss: true, y: -0.76, x: [0.90, 0.66], size: 1.45, tall: [0.62, 0.74] }],
    [SETS.circuit, { hz: -0.45, soft: 0.72, slow: 0.30, burn: 0.8, truss: true, y: -0.76, x: [0.90, 0.66], size: 1.45, tall: [0.62, 0.74] }],
    [SETS.aurora, { hz: -0.45, soft: 0.38, slow: 0.45, truss: true, y: -0.79, x: [0.90, 0.66], size: 1.45, tall: [0.62, 0.74] }],
  ]);
  const PLAIN = new Set(['', 'black', 'green', 'transparent', 'camera']);
  const PROGRAMS = ['sweep', 'fan', 'cross', 'chase', 'pillars', 'wave', 'circle'];
  const CALM = ['sweep', 'wave', 'pillars'], LOUD = ['fan', 'cross', 'chase', 'circle', 'wave'];
  /** a flash may start: never more than three in a second, and never two within a third of one */
  function limiter(ledger) {
    const at = [];
    return (t, big) => {
      while (at.length && (t - at[0] >= 1.001 || t < at[0])) at.shift();
      if (at.length >= 3 || (at.length && t - at[at.length - 1] < 0.34)) return false;
      if (ledger && !ledger(big)) return false;
      at.push(t); return true;
    };
  }
  function createScore(o = {}) {
    const flashOk = limiter(o.ledger), pulseOk = limiter();
    const q = { t: 0, mode: 'idle', music: false, power: 0.12, pulse: 0, flash: 0, laser: 0, flame: 0, spark: 0, rain: 0, dim: 0, tight: 0, program: 0, name: 'sweep', step: 0, beats: 0, bar: 0, phrase: 0, set: 0, gift: 0, drops: 0, flashes: [], downAt: -99, dropAt: -99, giftAt: -99 };
    let eF = 0, eS = 0, top = 0.35, bassAway = 0, hiS = 0, lastBeat = null, own = 0, tempo = 2, lastPhrase = -1, modeAt = -99, giftBig = 0, sparkTo = -99, flameTo = -99, rainTo = -99;
    const go = (m) => { if (q.mode !== m) { q.mode = m; modeAt = q.t; } };
    function drop() { q.dropAt = q.t; q.drops++; go('drop'); flameTo = q.t + 1.15; sparkTo = q.t + 3.4; rainTo = q.t + 2.6; q.program++; if (flashOk(q.t, true)) { q.flash = 1; q.flashes.push(q.t); if (q.flashes.length > 64) q.flashes.shift(); } }
    /** s = { music, level, bass, high, kick (strength on the beat), beat (true on the frame of a beat), beatN, phase, bpm, section?, drop?, rise? } */
    function frame(dt, s) {
      dt = clamp(dt, 0, 0.1); q.t += dt; const t = q.t, music = !!(s && s.music);
      q.music = music; q.flash *= Math.exp(-dt * 5.2); q.pulse *= Math.exp(-dt * 5.5); q.gift = Math.max(0, q.gift - dt / 2.2);
      if (!music) {
        go('idle'); eF += (0 - eF) * ease(dt, 0.5); own += dt * 0.35; q.beats += dt * 0.35; q.tight += (0 - q.tight) * ease(dt, 0.8); q.power += (0.14 - q.power) * ease(dt, 0.9); q.laser += (0 - q.laser) * ease(dt, 0.35);
        lastBeat = null; bassAway = 0;
      } else {
        const lv = clamp(s.level), bass = clamp(s.bass), hi = clamp(s.high);
        eF += (lv - eF) * ease(dt, 0.35); eS += (lv - eS) * ease(dt, 5); hiS += (hi - hiS) * ease(dt, 3); top = Math.max(0.35, eF, top * Math.exp(-dt / 45));
        const rel = eF / top;
        // the beat
        const n = Number.isFinite(s.beatN) ? s.beatN : null; let beat = s.beat === true;
        if (n !== null && lastBeat !== null && n !== lastBeat && s.beat === undefined) beat = true;
        if (n !== null) { if (lastBeat !== null && n !== lastBeat) own = Math.floor(own) + 1; lastBeat = n; }
        else if (beat) own = Math.floor(own) + 1;
        tempo = s.bpm > 50 && s.bpm < 220 ? s.bpm / 60 : 2;
        const goal = Math.floor(own) + (Number.isFinite(s.phase) ? clamp(s.phase, 0, 0.999) : Math.min(0.96, q.beats + dt * tempo - Math.floor(own)));
        q.beats = Math.max(q.beats, Math.abs(goal - q.beats) > 2 ? goal : q.beats + clamp(goal - q.beats, 0, dt * tempo * 3));
        if (beat && (s.kick === undefined || s.kick > 0.2) && pulseOk(t)) q.pulse = clamp(0.55 + 0.45 * (s.kick || 0.6));
        if (beat) { const c = Math.floor(own) % 4; if (c === 0) { q.bar++; q.downAt = t; if (q.mode === 'chorus' && q.bar % 2 === 0) flameTo = Math.max(flameTo, t + 0.42); if (q.mode === 'chorus' && q.bar % 4 === 0) sparkTo = Math.max(sparkTo, t + 1.6); } }
        // where the song is: told (a known song), or heard
        const thin = bass < 0.32; const wasAway = bassAway; bassAway = thin ? bassAway + dt : bass > 0.5 ? 0 : bassAway;
        let want = s.section, hit = s.drop === true;
        if (!want) {
          if (!hit && wasAway > 1.7 && bass > 0.5 && t - q.dropAt > 8) hit = true;
          if (q.mode === 'drop' && t - q.dropAt < 5) want = 'drop';
          else if (thin && hi > hiS + 0.05 && rel > 0.4) want = 'build';
          else want = rel > 0.74 && !thin ? 'chorus' : rel < 0.24 ? 'intro' : t - modeAt < 1.5 && q.mode !== 'idle' ? q.mode : 'verse';
        }
        if (hit) drop();
        else if (want === 'drop') { if (q.mode !== 'drop' && q.mode !== 'chorus') { if (t - q.dropAt > 6) drop(); else go('chorus'); } else if (t - q.dropAt > 5) go('chorus'); }
        else if (want !== q.mode && (t - modeAt > 1.2 || want === 'build')) go(want);
        const m = q.mode, rise = m === 'build' ? clamp(Number.isFinite(s.rise) && s.rise > 0 ? s.rise : (t - modeAt) / 6) : 0;
        const P = m === 'drop' ? 1 : m === 'chorus' ? 0.86 : m === 'build' ? 0.42 + 0.44 * rise : m === 'intro' ? 0.28 : m === 'outro' ? 0.24 : 0.44;
        q.power += (P * mix(0.82, 1.06, clamp(rel)) - q.power) * ease(dt, P > q.power ? 0.10 : 0.55);
        q.tight += (rise - q.tight) * ease(dt, 0.25);
        const L = m === 'drop' ? 1 : m === 'chorus' ? 0.75 : m === 'build' ? 0.15 + 0.5 * rise : 0; q.laser += (L - q.laser) * ease(dt, L > q.laser ? 0.12 : 0.4);
        // a new program every two bars, a new pair of colours every eight
        const ph = Math.floor(q.bar / 2); if (ph !== lastPhrase) { lastPhrase = ph; q.phrase++; q.program++; if (ph % 4 === 0) q.set++; }
      }
      q.name = q.mode === 'drop' || q.mode === 'chorus' ? LOUD[q.program % LOUD.length] : q.mode === 'build' ? 'pillars' : CALM[q.program % CALM.length];
      if (t - q.giftAt < 0.05 && giftBig > 0) { sparkTo = Math.max(sparkTo, t + 1.2 + giftBig * 2.2); if (giftBig > 0.45) flameTo = Math.max(flameTo, t + 0.5 + giftBig * 0.7); if (giftBig > 0.7) rainTo = Math.max(rainTo, t + 3); }
      q.flame += ((t < flameTo ? 1 : 0) - q.flame) * ease(dt, t < flameTo ? 0.05 : 0.16);
      q.spark += ((t < sparkTo ? 1 : 0) - q.spark) * ease(dt, t < sparkTo ? 0.08 : 0.4);
      q.dim += ((q.music ? 1 : 0) - q.dim) * ease(dt, 1.1);
      q.rain += ((t < rainTo ? 1 : 0) - q.rain) * ease(dt, 0.35);
      return q;
    }
    /** a viewer's gift: the rig answers at once, music or not */
    function gift(coins) { q.giftAt = q.t; giftBig = clamp(Math.log10(1 + Math.max(0, Number(coins) || 1)) / 3.6, 0.12, 1); q.gift = Math.max(q.gift, 0.45 + 0.55 * giftBig); }
    return { frame, gift, q };
  }

  // ================================================================ 2. the rig (metres; the eye is at 0, 1.65, 0)
  const FY = 1 / 0.6667;
  const HEADS = [];
  const head = (x, y, z, up, side, lens) => HEADS.push({ x, y, z, up, side, lens, i: HEADS.length, pan: 0, tilt: 0, on: 0, ax: 0, ay: 0, az: 0, spread: x / 4.2 });
  for (let i = 0; i < 9; i++) head(-3.5 + i * 0.875, 7.05, 9.2, 0, 0, 0.13);            // the back truss
  for (let i = 0; i < 6; i++) head([-3.3, -2.45, -1.6, 1.6, 2.45, 3.3][i], 0.12, 9.6, 1, 0, 0.13);      // the back floor
  for (let i = 0; i < 6; i++) head((i % 2 ? 1 : -1) * 2.28, 5.4 - (i >> 1) * 1.15, 6.2, 0, i % 2 ? 1 : -1, 0.10);      // the side towers
  const TIER = { high: { heads: 21, lasers: 30, sparks: 300, flames: 6 }, med: { heads: 15, lasers: 18, sparks: 150, flames: 4 }, low: { heads: 9, lasers: 8, sparks: 60, flames: 4 } };
  const GERBS = [-2.85, 2.85, -2.05, 2.05];
  const MAX = 21 * 3 + 40 + 300 + 6 * 3 + 16, STRIDE = 16;

  // the farm's players (u, v, half width, half height in half-heights of the picture): no spark crosses a face
  const FACES = [[-0.45, 0.30, 0.155, 0.16], [0.44, 0.25, 0.165, 0.17], [0.29, 0.085, 0.085, 0.085], [-0.29, 0.07, 0.09, 0.085]];
  const offFace = (x, y) => { let k = 1; for (const f of FACES) { const a = (x - f[0]) / f[2], b = (y - f[1]) / f[3], d = a * a + b * b; if (d < 1.5) k = Math.min(k, clamp((d - 1) * 2)); } return k; };
  /** the whole picture as numbers: fills `out` (STRIDE floats each) and returns how many shapes. Pure. */
  function layout(q, dt, aspect, out, tier, sets) {
    const T = TIER[tier] || TIER.high, set = sets[q.set % sets.length], A = set[0], Bc = set[1], Lc = set[2];
    let n = 0; const fx = FY / aspect;
    const put = (kind, x0, y0, x1, y1, w0, w1, r, g, b, a, seed, extra, more, z1, z0) => { if (n >= MAX) return; const k = n++ * STRIDE; out[k] = x0; out[k + 1] = y0; out[k + 2] = x1; out[k + 3] = y1; out[k + 4] = w0; out[k + 5] = w1; out[k + 6] = kind; out[k + 7] = seed; out[k + 8] = r; out[k + 9] = g; out[k + 10] = b; out[k + 11] = a; out[k + 12] = extra || 0; out[k + 13] = more || 0; out[k + 14] = z1 || 0; out[k + 15] = z0 || 0; };
    // screen: x in half-heights (so a circle is round), y -1..1
    const farm = sets === SETS.willow3d, ground = GROUND.get(sets), hz = ground && ground.hz || 0, soft = ground && ground.soft || 1, slow = ground && ground.slow || 0.13;      // over snow the beams burn lower and turn slower
    const sx = (x, z) => x / z * FY, sy = (y, z) => (y - 1.65) / z * FY + hz; void fx;
    const mt = q.beats, beat = Math.floor(mt), ph = mt - beat, snap = ph * ph * (3 - 2 * ph), P = q.power, pulse = q.pulse, live = q.music ? 1 : 0, name = q.name;
    // a bright world goes dark for the show, so the beams can be seen
    if (sets === SETS.heaven && q.dim > 0.01) put(8, 0, 0, 0.01, 0, aspect, 1, 0.012, 0.004, 0.010, 0.66 * q.dim, 0, 2, 0);
    if (ground && ground.truss) put(9, 0, 0.962, 0.01, 0.962, aspect, 0.041, 0, 0, 0, 1, 0, 9.2, 0);
    const own = ground && ground.truss ? 0.22 : 1;
    for (let j = 0; j < T.heads; j++) {
      const f = HEADS[j], i = f.i, s = f.spread, odd = i & 1 ? 1 : -1; let pan = 0, tilt = 0.5, on = 0.75, narrow = 1;
      if (name === 'sweep') { pan = 0.55 * Math.sin(mt * 0.196 * 2 + i * 0.35) + s * 0.25; tilt = 0.50 + 0.22 * Math.sin(mt * 0.39 + i * 0.5); on = 0.7; }
      else if (name === 'wave') { pan = s * 0.32 + 0.35 * Math.sin(mt * 0.785 - i * 0.6); tilt = 0.42 + 0.30 * Math.sin(mt * 0.785 - i * 0.6 + 1.2); on = 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(mt * 1.57 - i * 0.7)); }
      else if (name === 'pillars') { const c = mix(1, 0.12, q.tight); pan = s * 0.22 * c + 0.10 * c * Math.sin(mt * 0.39 + i); tilt = mix(0.30, 0.75, q.tight); narrow = mix(1, 0.62, q.tight); on = 0.55 + 0.35 * q.tight; }
      else if (name === 'fan') { const k = beat % 2 ? 1 - snap : snap; pan = s * mix(0.18, 1.15, k); tilt = 0.40 + 0.25 * k; on = 0.95; }
      else if (name === 'cross') { const d = (beat >> 1) % 2 ? 1 : -1, was = ((beat - 1) >> 1) % 2 ? 1 : -1; pan = odd * 0.62 * mix(was, d, snap) - s * 0.35; tilt = 0.45; on = 0.95; }
      else if (name === 'chase') { const w = ((i - beat * 2) % 4 + 4) % 4; on = w < 2 ? 1 : 0.16; pan = s * 0.75 * ((beat >> 2) % 2 ? -1 : 1); tilt = 0.55; }
      else { const a = mt * 0.785 + i * TAU / 9; pan = 0.55 * Math.cos(a) + s * 0.2; tilt = 0.52 + 0.32 * Math.sin(a); on = 0.9; }      // circle
      if (f.side) { pan = -f.side * (0.95 + 0.30 * Math.sin(mt * 0.785 + i)); tilt = 0.30 + 0.25 * Math.sin(mt * 0.39 + i); }
      if (q.gift > 0.02) on = Math.max(on, q.gift);
      // a moving head has weight: it travels, it never jumps
      const v = ease(dt, live ? slow : 0.6); f.pan += (pan - f.pan) * v; f.tilt += (tilt - f.tilt) * v; f.on += (on - f.on) * ease(dt, on > f.on ? 0.05 : 0.16);
      const cp = Math.cos(f.pan), ct = Math.cos(f.tilt), dx = Math.sin(f.pan), dy = (f.up ? 1 : -1) * cp * ct, dz = -cp * Math.sin(f.tilt);
      const fy = f.up ? f.y : f.y - hz * f.z / FY; let len = f.up ? 8.5 : hz ? 16 : 9.5, land = 0; if (f.z + dz * len < 2.6) len = (2.6 - f.z) / dz; if (hz && fy + dy * len < 0) { len = -fy / dy; land = f.z; }
      const x1 = f.x + dx * len, y1 = fy + dy * len, z1 = f.z + dz * len, half = 0.052 * narrow, X0 = sx(f.x, f.z), Y0 = sy(fy, f.z);
      const g = q.gift, C = (i + (name === 'chase' ? beat : 0)) % 3 === 1 ? Bc : A, cr = mix(C[0], 1, g * 0.5), cg = mix(C[1], 0.72, g * 0.5), cb = mix(C[2], 0.34, g * 0.4);
      const bright = soft * f.on * P * (0.70 + 0.42 * pulse) * (f.side ? 0.55 : f.up ? 0.72 : 1) + q.flash * 0.22;
      put(0, X0, Y0, sx(x1, z1), sy(y1, z1), f.lens / f.z * FY * 0.62, (f.lens + len * half) / z1 * FY, cr * bright, cg * bright, cb * bright, 0, hash(i), len, 0, z1, land);
      const look = clamp(-dz * 1.25 - 0.10), fl = (0.35 + 1.5 * look * look) * f.on * P * (0.75 + 0.45 * pulse) + q.flash * 0.5, R = (0.085 + 0.21 * look * P) * (9 / f.z) * 0.8;
      if (!f.up || farm || hz) put(6, X0, Y0, X0 + dx * 0.02, Y0 + dy * 0.02 + 1e-4, 0.0165 * 9 / f.z, 0.0165 * 9 / f.z, cr * f.on * P, cg * f.on * P, cb * f.on * P, 1, hash(i + 40), f.up ? 1 : 0);
      if (!f.up || farm) put(2, X0, Y0, X0 + R * 0.01, Y0, R, R, mix(cr, 1, 0.25) * fl, mix(cg, 0.9, 0.25) * fl, mix(cb, 0.8, 0.25) * fl, 0, hash(i + 9), look);
    }
    // the laser fans: two at the back corners, one low in the middle (behind the host), two on the truss
    if (q.laser > 0.02) {
      const per = Math.max(2, Math.floor(T.lasers / 5)), src = [[-3.15, 0.35, 9.6, 1], [3.15, 0.35, 9.6, 1], [0, 0.9, 9.8, 1], [-1.75, 6.95, 9.2, -1], [1.75, 6.95, 9.2, -1]], bar = beat >> 2, open = 0.5 - 0.5 * Math.cos(mt * Math.PI / 4), k = q.laser * (0.62 + 0.5 * pulse);
      for (let s = 0; s < 5; s++) for (let i = 0; i < per; i++) {
        const S = src[s], u = per > 1 ? i / (per - 1) * 2 - 1 : 0, lean = s === 0 || s === 3 ? 0.42 : s === 1 || s === 4 ? -0.42 : 0, style = (bar + s) % 3;
        const a = lean + (style === 0 ? u * mix(0.15, 0.85, open) : style === 1 ? u * 0.55 + 0.30 * Math.sin(mt * 0.785 + s) : u * 0.7 * Math.cos(mt * 0.39 + s)), til = 0.28 + 0.22 * Math.sin(mt * 0.52 + s * 1.7 + (style === 2 ? i * 0.5 : 0));
        const gate = style === 1 ? ((i + beat) % 2 ? 1 : 0.18) : 1, L = 9.5, Sy = S[1] < 3 ? S[1] : S[1] - hz * S[2] / FY, dx = Math.sin(a), dy = S[3] * Math.cos(a) * Math.cos(til), dz = -Math.cos(a) * Math.sin(til), z1 = Math.max(2.6, S[2] + dz * L), len = Math.abs(dz) > 1e-3 ? (z1 - S[2]) / dz : L, c = s === 2 ? A : Lc, b = k * gate;
        put(1, sx(S[0], S[2]), sy(Sy, S[2]), sx(S[0] + dx * len, z1), sy(Sy + dy * len, z1), 0.0042, 0.0062, c[0] * b, c[1] * b, c[2] * b, 0, hash(s * 31 + i), len);
      }
    }
    // fire: launchers that stand on this world's own ground and throw one after the other, from the outside in
    if (ground) {
      const Z = ground.size, Y = ground.y;
      for (let i = 0; i < Math.min(4, T.flames); i++) {
        const late = (i >> 1) * 0.07, k = clamp(q.flame * 1.25 - late * 2), g = i & 1 ? 1 : -1, X = g * ground.x[i >> 1] * aspect;
        if (!farm) put(8, X, Y - 0.084 * Z, X + 0.01, Y - 0.084 * Z, 0.085 * Z, 0.020 * Z, 0, 0, 0, 0.85, 0, 0, 0);
        if (k >= 0.03) {
          const H = ground.tall[i >> 1] * (1 + 0.25 * hash(i + Math.floor(q.dropAt * 7))) * (0.35 + 0.65 * k), b = k * 0.8 * (ground.burn || 1), W = 0.048 * Z;
          put(4, X, Y, X + g * 0.012, Y + H, W, W * 1.35, b, b, b, farm ? 0 : 0.92 * k, hash(i + 3), q.t);
          put(2, X, Y + 0.04, X + 0.01, Y + 0.04, 0.17 * Z, 0.17 * Z, 0.42 * b, 0.13 * b, 0.03 * b, 0, 0.5, 0);
          if (!farm) put(3, X, Y - 0.088 * Z, X + 0.01, Y - 0.088 * Z, 0.20 * Z, 0.035 * Z, 0.75 * b * own, 0.26 * b * own, 0.05 * b * own, 0, i, 0);
        }
        put(7, X, Y - 0.036 * Z, X, Y, 0.036 * Z, 0.05 * Z, k, 0, 0, 1, hash(i + 5), 0);
      }
    }
    // cold sparks: fountains from the floor, and a curtain from the truss on the big moments
    const S = T.sparks, curtain = Math.floor(S * 0.4);
    if (q.spark > 0.02 || q.rain > 0.02) for (let i = 0; i < S; i++) {
      const h1 = hash(i * 1.7), h2 = hash(i * 3.1 + 5), h3 = hash(i * 5.3 + 11), falls = i < curtain; const k = falls ? q.rain : q.spark; if (k < 0.02 || h3 > k * 1.2 || (!falls && !farm)) continue;
      const life = falls ? 1.25 + h2 * 0.5 : 0.75 + h2 * 0.55, age = ((q.t / life + h1) % 1) * life, z = falls ? 9.1 : 8.9; let x, y, vx, vy;
      if (falls) { const X = (h3 / Math.max(0.05, k * 1.2)) * 2 - 1; x = X * 3.3; vx = (h2 - 0.5) * 0.5; vy = -0.6 - 5.2 * age; y = 6.9 - 0.6 * age - 2.6 * age * age; x += vx * age; }
      else { const g = GERBS[i % 4], v = 5.6 + 2.2 * h2, a = (h3 / Math.max(0.05, k * 1.2) - 0.5) * 0.55; vx = Math.sin(a) * v; vy = Math.cos(a) * v - 9.2 * age; x = g + vx * age * 0.8; y = 0.15 + Math.cos(a) * v * age - 4.6 * age * age; if (y < 0) continue; }
      y += falls ? -hz * z / FY : 0; const f = (1 - age / life), tw = 0.6 + 0.4 * Math.sin(q.t * 40 + i), l = 0.045, b = k * (0.35 + 1.5 * f) * tw * (farm ? offFace(sx(x, z), sy(y, z)) : 1);
      if (b < 0.004) continue;
      put(5, sx(x, z), sy(y, z), sx(x - vx * l, z), sy(y - vy * l, z), 0.0036, 0.0016, 1.0 * b, (0.42 + 0.42 * f) * b, (0.10 + 0.42 * f * f) * b, 0, h1, f);
    }
    // the light the rig lays on the floor behind the host
    const glow = P * (0.10 + 0.10 * pulse) + 0.10 * q.flash;
    for (let i = 0; i < 4; i++) { const c = i & 1 ? Bc : A, x = [-2.6, 2.6, -0.9, 0.9][i], X = sx(x, 7.4), Y = sy(0, 7.4); put(3, X, Y, X + 0.01, Y, 0.62, 0.105, c[0] * glow * 0.22, c[1] * glow * 0.22, c[2] * glow * 0.22, 0, i, 0); }
    return n;
  }

  // ================================================================ 3. the drawing
  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec4 aLine; layout(location=1) in vec4 aShape; layout(location=2) in vec4 aColor; layout(location=3) in vec4 aMore;
  uniform float uAspect, uArtOn;
  out vec2 vP; flat out vec4 vLine; flat out vec4 vShape; flat out vec4 vColor; flat out vec4 vMore;
  void main() {
    vec2 c = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 2.0 - 1.0);
    vec2 a = aLine.xy, b = aLine.zw, d = b - a; float l = length(d); vec2 u = l > 1e-5 ? d / l : vec2(0.0, 1.0), n = vec2(-u.y, u.x);
    float k = aShape.z, w = max(aShape.x, aShape.y); vec2 p;
    if (k < 0.5) { float s = c.y < 0.0 ? aShape.x : aShape.y; p = mix(a, b, c.y * 0.5 + 0.5) + n * c.x * s * 1.9; }
    else if (k < 1.5) p = mix(a, b, c.y * 0.5 + 0.5) + n * c.x * w * 5.0;
    else if (k < 2.5) p = a + c * w * 1.35;
    else if (k < 3.5) p = a + c * vec2(aShape.x, aShape.y);
    else if (k < 4.5) p = mix(a, b, c.y * 0.68 + 0.52) + vec2(c.x * w * 1.9, 0.0);
    else if (k < 5.5) p = mix(a, b, c.y * 0.5 + 0.5) + n * c.x * w * 3.0 + u * c.y * w * 3.0;
    else if (k < 6.5) p = a + c * w * mix(2.2, 3.6, uArtOn);
    else p = a + c * vec2(aShape.x, aShape.y) * 1.15;
    vP = p; vLine = aLine; vShape = aShape; vColor = aColor; vMore = aMore;
    gl_Position = vec4(p.x / uAspect, p.y, 0.0, 1.0);
  }`;
  const FS = `#version 300 es
  precision highp float;
  in vec2 vP; flat in vec4 vLine; flat in vec4 vShape; flat in vec4 vColor; flat in vec4 vMore;
  uniform float uTime, uGain, uFaceOn, uArtOn; uniform vec4 uFace; uniform vec3 uWash[2]; uniform sampler2D uLook, uMake; out vec4 o;
  float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
  // one point of an object from its maps (px in the 512 x 640 atlas), turned by rot, in the light of the rig, of the fire over it and of the night
  vec4 object(vec2 px, float lod, vec2 rot, vec3 own, vec3 fire) {
    vec2 uv = px / vec2(512.0, 640.0); vec4 L = textureLod(uLook, uv, lod), M = textureLod(uMake, uv, lod); if (L.a < 0.004) return vec4(0.0);
    vec2 t = M.xy * 2.0 - 1.0; t = vec2(t.x * rot.x - t.y * rot.y, t.x * rot.y + t.y * rot.x); vec3 N = normalize(vec3(t, sqrt(max(0.03, 1.0 - dot(t, t))))), c = vec3(0.0), b = L.rgb;
    float me = step(0.5, M.a), ro = clamp((M.a - 0.5 * me) * 2.0, 0.08, 1.0), ao = M.b, e = 2.0 / (ro * ro * ro * ro + 0.002) - 2.0; vec3 F = mix(vec3(0.045), b, me), D = b * (1.0 - me);
    for (int i = 0; i < 4; i++) {
      vec3 l = i == 0 ? vec3(-0.62, -0.45, 0.64) : i == 1 ? vec3(0.62, -0.45, 0.64) : i == 2 ? vec3(0.25, 0.86, 0.44) : vec3(0.0, 0.94, 0.34), k = i < 2 ? uWash[i] * 1.0 : i == 2 ? vec3(0.30, 0.27, 0.32) : fire;
      float n = max(dot(N, l), 0.0), s = pow(max(dot(N, normalize(l + vec3(0.0, 0.0, 1.0))), 0.0), min(e, 220.0)) * (min(e, 220.0) + 8.0) * 0.045; c += k * n * (D + F * s);
    }
    c += (F * 1.6 + 0.04) * (vec3(0.34, 0.10, 0.036) + 0.30 * (uWash[0] + uWash[1])) * pow(1.0 - N.z, 2.0) + F * me * vec3(0.030, 0.022, 0.026);      // the glow of the place on the edges
    float glass = (1.0 - me) * (1.0 - smoothstep(0.16, 0.30, ro)) * step(300.0, px.x) * step(px.y, 256.0); c = c * ao + own * glass * 2.6;
    return vec4(c * L.a, L.a);
  }
  void main() {
    vec2 a = vLine.xy, d = vLine.zw - a; float l2 = max(dot(d, d), 1e-8), l = sqrt(l2), k = vShape.z, sd = vShape.w; vec2 r = vP - a;
    float t = dot(r, d) / l2, c = (r.x * -d.y + r.y * d.x) / l, dark = 1.0; vec3 col = vColor.rgb; float I = 0.0, A = 0.0;
    if (k < 0.5) {                       // a light cone: a hot heart, haze drifting through it, longer than it is bright
      float w = mix(vShape.x, vShape.y, clamp(t, 0.0, 1.0)), x = c / max(w, 1e-4), m = l * t;
      float body = exp(-x * x * 2.3) * 0.60 + exp(-x * x * 9.0) * 0.40;
      // the haze it shows: smoke in slow curls at two sizes, finer rays from the lens, motes that catch the light
      vec2 g = vP * vec2(2.6, 3.4) + vec2(uTime * 0.11 + sd * 9.0, -uTime * 0.15); float s1 = n2(g), s2 = n2(g * 2.7 + vec2(s1 * 1.6 - uTime * 0.21, s1 * 1.2));
      float haze = 0.24 + 1.45 * pow(s1 * 0.62 + s2 * 0.38, 1.7); haze *= 0.80 + 0.34 * n2(vec2(x * 5.0 + sd * 40.0, uTime * 0.35 + sd * 7.0));
      vec2 mo = vP * 118.0 + vec2(uTime * 1.7, -uTime * 1.1) + sd * 60.0, mi = floor(mo); float mh = h2(mi); haze += step(0.982, mh) * exp(-dot(fract(mo) - 0.5, fract(mo) - 0.5) * 26.0) * (1.4 + 1.4 * sin(uTime * 3.0 + mh * 900.0));
      float end = vMore.w > 0.0 ? 1.0 - smoothstep(0.90, 1.0, t) : 1.0 - smoothstep(0.55, 1.0, t);
      I = body * haze * end * smoothstep(-0.004, 0.012, t) * (0.30 + 1.85 / (1.0 + m * 2.4 + m * m * 3.2)) * (1.0 - smoothstep(1.3, 1.9, abs(x)));
      // the performer stands in the haze: behind the head the beam is broken
      if (uFaceOn > 0.5) { vec2 fr = max(uFace.zw, vec2(0.02)), pa = (a - uFace.xy) / fr, pd = (vP - uFace.xy) / fr - pa; float at = clamp(dot(-pa, pd) / max(dot(pd, pd), 1e-5), 0.0, 1.0); dark = mix(0.22, 1.0, smoothstep(0.55, 1.10, length(pa + pd * at))); }
      col = mix(col, vec3(dot(col, vec3(0.45))), 0.34 * exp(-x * x * 20.0) * exp(-m * 5.0));
    } else if (k < 1.5) {                // a laser: a wire of light with dust in it
      float x = abs(c) / vShape.y, dust = 0.72 + 0.55 * n2(vec2(t * l * 46.0 - uTime * 2.1, sd * 50.0));
      dust = 0.30 + 1.05 * dust * n2(vP * vec2(5.0, 7.0) + vec2(uTime * 0.23, -uTime * 0.31)); I = (exp(-x * x * 15.0) * 1.15 + exp(-x * 1.5) * 0.10) * dust * (1.0 - smoothstep(0.62, 1.0, t)) * smoothstep(0.0, 0.01, t);
      col = mix(col, vec3(1.0) * max(col.r, max(col.g, col.b)), 0.42 * exp(-x * x * 14.0));
    } else if (k < 2.5) {                // the lamp itself, seen from the front: a white heart, a bloom, a short streak
      vec2 q = r / vShape.x; float x = length(q);
      I = (exp(-x * x * 90.0) * 1.5 + exp(-x * 5.6) * 0.34 + exp(-abs(q.y) * 34.0 - abs(q.x) * 3.4) * 0.22 * vMore.x) * (1.0 - smoothstep(0.7, 1.3, x));
      col = mix(col, vec3(max(col.r, max(col.g, col.b))), 0.7 * exp(-x * x * 70.0));
    } else if (k < 3.5) { vec2 q = r / vShape.xy; I = pow(max(0.0, 1.0 - dot(q, q)), 2.0) * (0.75 + 0.5 * n2(vP * vec2(5.0, 22.0) + uTime * 0.1)); }
    else if (k < 4.5) {                  // fire: a column that tears itself up, white at the mouth, ruby at the tips
      float y = clamp(t, -0.12, 1.3), w = mix(vShape.x, vShape.y, clamp(y, 0.0, 1.0)), T = uTime * 2.6 + sd * 31.0;
      vec2 g = vec2(r.x * 12.0, r.y * 3.6 - T); float a1 = n2(g), a2 = n2(g * vec2(2.3, 2.0) + vec2(a1 * 2.2, -T * 0.9)), a3 = n2(g * vec2(6.0, 4.4) + vec2(a2 * 2.6, -T * 2.0)), a4 = n2(g * vec2(13.0, 9.0) + vec2(a3 * 2.0, -T * 3.6)), n = a1 * 0.34 + a2 * 0.32 + a3 * 0.21 + a4 * 0.13;
      float x = abs(r.x + (a1 - 0.5) * w * 1.7 * y + (a3 - 0.5) * w * 0.5 * y) / (w * (0.15 + 1.10 * smoothstep(-0.05, 0.45, y) * (1.0 - 0.50 * y)));
      float h = 1.10 - x * (0.86 + 0.2 * y) - y * 0.66 + (n - 0.5) * (0.8 + 3.0 * y); h *= smoothstep(-0.12, -0.02, y) * (1.0 - smoothstep(0.86, 1.22, y));
      float lick = 0.55 + 0.9 * smoothstep(0.30, 0.75, a3 * 0.6 + a4 * 0.4);      // darker folds between the tongues
      // heat to colour: dark ruby skin, orange body, yellow and white only where it is hottest
      col = vColor.r * lick * (vec3(0.70, 0.050, 0.006) * smoothstep(0.08, 0.40, h) + vec3(1.05, 0.36, 0.030) * smoothstep(0.34, 0.80, h) + vec3(1.7, 1.05, 0.22) * smoothstep(0.72, 1.10, h) + vec3(2.4, 2.3, 1.7) * smoothstep(1.02, 1.45, h));
      I = 1.0; A = vColor.a * smoothstep(0.12, 0.45, h) * 0.95;
    } else if (k > 8.5) {                // the truss
      if (uArtOn < 0.5) { o = vec4(0.0); return; }
      vec2 q = r / vec2(vShape.xy); float m = vP.x * vMore.x / 1.5; o = object(vec2(fract(m * 0.5 + 0.25) * 511.0 + 0.5, clamp(576.0 - q.y * 64.0, 513.0, 639.0)), 1.6, vec2(1.0, 0.0), vec3(0.0), vec3(0.0)); return;
    } else if (k < 5.5) { float e = clamp(t, 0.0, 1.0), x = length(r - d * e) / mix(vShape.x, vShape.y, e); I = exp(-x * x * 16.0) * (1.0 - e) * (1.0 - e) * 4.2 + exp(-dot(r, r) / (vShape.x * vShape.x * 0.12)) * 3.0; }
    else if (k > 7.5) {                  // extra 0: the shade a launcher stands in; 2: the whole picture, darker
      vec2 q = r / vShape.xy;
      if (vMore.x > 1.5) A = vColor.a * (0.80 + 0.20 * smoothstep(0.2, 1.2, length(vec2(vP.x * 1.4, vP.y))));
      else A = vColor.a * pow(max(0.0, 1.0 - dot(q, q)), 1.4);
      o = vec4(vColor.rgb * A, A); return;
    }
    else if (k > 6.5 && uArtOn > 0.5) {
      float s = (r.y + vShape.y) / (vShape.x + vShape.y); vec2 px = vec2(128.0 + r.x * 226.0 / (vShape.x + vShape.y), 256.0 + mix(252.0, 26.0, s)); if (px.y < 257.0 || px.y > 511.0 || px.x < 1.0 || px.x > 255.0) { o = vec4(0.0); return; }
      o = object(px, 0.8, vec2(1.0, 0.0), vec3(0.0), vColor.r * vec3(3.2, 1.0, 0.26)); o.rgb += o.a * vColor.r * vec3(1.6, 0.42, 0.08) * smoothstep(0.80, 1.0, s); return;
    }
    else if (k > 6.5) {                  // a fire launcher: a black steel barrel on a flat foot, gold bands, the mouth glowing when it throws
      vec2 q = r / vShape.xy; float wide = mix(0.62, 0.70, step(0.72, q.y)) + 0.38 * smoothstep(-0.70, -0.80, q.y), side = abs(q.x) / wide;
      float mouth = smoothstep(1.0, 0.86, length(vec2(q.x / 0.62, (q.y - 0.90) / 0.10))), body = smoothstep(1.06, 0.96, side) * smoothstep(1.02, 0.97, abs(q.y)), round_ = sqrt(max(0.0, 1.0 - side * side));
      float gold = smoothstep(0.05, 0.02, abs(q.y - 0.66)) + smoothstep(0.05, 0.02, abs(q.y + 0.42)) + 0.7 * smoothstep(0.06, 0.02, abs(q.y + 0.76));
      col = vec3(0.018, 0.016, 0.020) + vec3(0.10, 0.095, 0.11) * pow(round_, 3.0) * smoothstep(0.75, 0.1, abs(q.x / wide + 0.35)); col = mix(col, vec3(0.78, 0.49, 0.17) * (0.25 + 0.75 * round_), min(1.0, gold));
      col = mix(col, vec3(0.03, 0.012, 0.008) + vColor.r * vec3(1.0, 0.52, 0.16), mouth) + vColor.r * vec3(0.30, 0.10, 0.02) * smoothstep(-0.2, 1.0, q.y);
      A = body * vColor.a; o = vec4(col * A, A); return;
    }
    else if (uArtOn > 0.5) {              // the moving head: its yoke hangs still, its body turns with the beam
      vec2 q = r / (vShape.x * 3.6), dir = d / l; float side = vMore.y > 0.5 || dir.y > 0.35 ? -1.0 : 1.0, lod = 1.4;
      vec2 y = vec2(q.x, q.y * side), b = vec2(dot(q, vec2(-dir.y, dir.x)), dot(q, -dir)); vec4 Y = vec4(0.0), Bd = vec4(0.0); vec2 py = vec2(128.0 + y.x * 128.0, 160.0 - y.y * 128.0), pb = vec2(384.0 + b.x * 128.0, 128.0 - b.y * 128.0);
      if (py.y > 1.0 && py.y < 254.0) Y = object(py, lod, vec2(1.0, 0.0), vec3(0.0), vec3(0.0));
      if (pb.y > 1.0 && pb.y < 254.0 && pb.x > 258.0) Bd = object(pb, lod, vec2(-dir.y, dir.x), vColor.rgb, vec3(0.0));
      o = Bd + Y * (1.0 - Bd.a); return;
    }
    else {                               // the fixture: black chrome with a gold ring, so the light comes from something
      vec2 q = r / vShape.x; float x = length(q * vec2(1.0, 0.86)), ring = exp(-pow((x - 0.80) * 13.0, 2.0)), body = 1.0 - smoothstep(0.96, 1.06, x);
      col = mix(vec3(0.012, 0.010, 0.012) + 0.05 * smoothstep(0.2, 1.0, q.y), vec3(0.72, 0.44, 0.15) * (0.35 + 0.65 * smoothstep(-0.6, 1.0, q.y - q.x * 0.5)), ring); A = body; o = vec4(col * A, A); return;
    }
    vec2 f = (vP - uFace.xy) / max(uFace.zw, vec2(0.02)); float clear = mix(1.0, mix(0.10, 1.0, smoothstep(0.75, 1.75, length(f))), uFaceOn);
    o = vec4(max(col * I * uGain * clear * dark, vec3(0.0)), A * clear);
  }`;
  const HERE = root.document && root.document.currentScript && root.document.currentScript.src ? root.document.currentScript.src.replace(/js\/v9\/[^/]*$/, '') + 'mask/v9/worlds/' : '';
  /** the maps of the lamps, launchers and truss: read beside the picture, sent up when both are there; until then (or without them) the rig draws its simple shapes */
  function art(gl, R) {
    R.art = [null, null]; if (!HERE || typeof root.Image !== 'function') return;
    ['rig-look.webp', 'rig-make.webp'].forEach((f, i) => { const im = new root.Image(); im.decoding = 'async'; im.src = HERE + f; if (im.decode) im.decode().then(() => { R.art[i] = im; }, () => {}); });
  }
  function sendArt(gl, R) {
    if (R.maps || !R.art || !R.art[0] || !R.art[1]) return;
    const fy = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL), pm = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    R.maps = R.art.map((im, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + 7 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, i ? gl.RGBA8 : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; });
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!fy); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pm); R.art = null;
  }
  const gls = new WeakMap(), wash = new Float32Array(6);
  // BACK LIGHTS: the whole picture of the rig, turned up and down by one number, whatever the shapes above do
  const faded = (fs) => fs.replace(/void main\s*\(\s*\)/, 'void rig()') + '\n  uniform float uFade; void main() { rig(); o *= uFade; }';
  /** everything the drawing needs, once for a context: made before the show, never in it */
  function prepare(gl) {
    if (!gl || typeof gl.drawArraysInstanced !== 'function') return null;
    let R = gls.get(gl); if (R) return R.bad ? null : R;
    R = { bad: true }; gls.set(gl, R); gl.canvas?.addEventListener?.('webglcontextrestored', () => gls.delete(gl), { once: true });      // a surface the card took back starts again
    try {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, faded(FS)), p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      R.p = p; R.v = v; R.f = f; R.ext = gl.getExtension('KHR_parallel_shader_compile'); R.data = new Float32Array(MAX * STRIDE);
      R.vao = gl.createVertexArray(); R.buf = gl.createBuffer(); gl.bindVertexArray(R.vao); gl.bindBuffer(gl.ARRAY_BUFFER, R.buf); gl.bufferData(gl.ARRAY_BUFFER, R.data.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); R.bad = false; R.at = now(); art(gl, R);
    } catch (e) { return null; }
    return R;
  }
  function usable(gl, R) {
    if (R.ok) return true; if (R.bad) return false;
    if (R.ext && now() - R.at < 4000 && !gl.getProgramParameter(R.p, R.ext.COMPLETION_STATUS_KHR)) return false;      // still compiling beside the picture: next frame
    if (!gl.getProgramParameter(R.p, gl.LINK_STATUS)) { R.bad = true; const why = String(gl.getShaderInfoLog(R.v) || gl.getShaderInfoLog(R.f) || gl.getProgramInfoLog(R.p) || 'lost').slice(0, 300); console.warn('LIGHT SHOW: no lights on this picture:', why); return false; }
    gl.deleteShader(R.v); gl.deleteShader(R.f); R.u = {}; for (const n of ['uAspect', 'uTime', 'uGain', 'uFace', 'uFaceOn', 'uFade', 'uArtOn', 'uLook', 'uMake', 'uWash']) R.u[n] = gl.getUniformLocation(R.p, n);
    return (R.ok = true);
  }

  // ================================================================ 4. one show for the page
  let score = null, lastAt = 0, lastMs = -1, on = true, choice = 'auto', tier = 'high', over = 0, gapAt = 0, shapes = 0, cost = 0;
  // BACK LIGHTS: the host's own switch (js/vtuber.js "Back lights"). `want` = the switch, `on` = the rig is drawn now: on goes false when the
  // fade has ended, and then nothing of this file runs for a picture.
  const FADE = 500; let want = true, toldOnce = false, fade = 1, fadeFrom = 1, fadeAt = -1e9;
  function backLights(v, atOnce) {
    if (v === undefined || (v !== false) === want) return want;
    want = v !== false; fadeFrom = atOnce ? (want ? 1 : 0) : on ? fade : 0; fadeAt = now(); fade = fadeFrom; on = want || fade > 0;
    return want;
  }
  /** the picture's own message (js/v9/song-drive.js hands it on). No word about it = on. The first one is the page starting: no fade. */
  function hear(m) {
    if (!m || m.t !== 'avatar' || (m.on !== true && m.backLights !== false)) return;
    backLights(m.backLights !== false, !toldOnce); toldOnce = true;
  }
  const heard = { music: false, level: 0, bass: 0, high: 0, kick: 0, beat: undefined, beatN: null, phase: undefined, bpm: 0, section: '', drop: false, rise: 0 };
  let kickSeen = 99, count = 0, countAt = 0, period = 0.5;
  const face = [0, 0.1, 0.25, 0.3], last = { data: null, n: 0, stride: STRIDE, world: '' };
  const ledger = (big) => { const L = root.VTFlashLedger; if (!L || !L.page) return true; try { return L.page().ask('lights', { big }); } catch (e) { return true; } };
  /** what the rig hears: the known song, else the meter (A as the worlds get it, or the venue's own numbers) */
  function listen(A, kicks, ms) {
    const D = root.RVSongDrive, d = D && D.sample ? D.sample(Date.now()) : null, live = !!A && (A.level || 0) > 0.03 && A.idle !== true;
    heard.drop = false; heard.beat = undefined; heard.section = ''; heard.rise = 0;
    if (d && D.leads(d, live)) {
      heard.music = true; heard.level = d.level; heard.bass = d.bass; heard.high = d.high; heard.kick = d.kick; heard.section = d.section; heard.drop = d.drop; heard.rise = d.rise; heard.bpm = d.bpm; heard.beatN = d.exact ? d.beatN : null; heard.phase = d.exact ? d.phase : undefined; heard.beat = d.exact ? undefined : false;
      return heard;
    }
    heard.music = live; if (!live) return heard;
    heard.level = A.level || 0; heard.bass = A.bass || 0; heard.high = A.high !== undefined ? A.high : A.highs || 0; heard.drop = A.drop === true;
    if (Number.isFinite(A.beatN)) { heard.beatN = A.beatN; heard.phase = A.bpm ? A.beat : undefined; heard.kick = Math.max(0.5, A.kick || 0); heard.bpm = A.bpm || 0; return heard; }
    // the Mask's kicks: ages and strengths
    let age = 99, str = 0; if (kicks) for (let i = 0; i < 8; i++) if (kicks[i * 2 + 1] > 0.25 && kicks[i * 2] < age) { age = kicks[i * 2]; str = kicks[i * 2 + 1]; }
    const t = ms / 1000; if (age < kickSeen - 0.001 && t - countAt > 0.25) { if (t - countAt < 1.1) period += (t - countAt - period) * 0.25; count++; countAt = t; } kickSeen = age;
    heard.beatN = count; heard.phase = undefined; heard.kick = str; heard.bpm = 60 / clamp(period, 0.3, 1);
    return heard;
  }
  function pace(ms) {
    const gap = ms - gapAt; gapAt = ms;
    if (choice !== 'auto') { tier = choice; return; }
    if (!(gap > 0) || gap > 250 || root.__videoStepped || root.document?.visibilityState === 'hidden') return;
    over = gap > 27 ? over + 1 : Math.max(0, over - 0.6);
    if (over > 110) { over = 0; tier = tier === 'high' ? 'med' : 'low'; }      // one step, and it stays (no pumping up and down)
  }
  /** one picture of the rig, into whatever is bound now. o = { world, aspect, face: [x, y, rx, ry] in half-heights or null, A, kicks, gain } */
  function draw(gl, o) {
    if (!on) return false;
    fade = clamp(fadeFrom + (want ? 1 : -1) * (now() - fadeAt) / FADE, 0, 1); if (!want && fade <= 0) { on = false; score = null; return false; }      // BACK LIGHTS (and no half finished burst waits for the next time)
    const R = prepare(gl); if (!R || !usable(gl, R)) return false;
    const ms = now(); if (!score) score = createScore({ ledger });
    if (ms !== lastMs) { const dt = lastMs < 0 ? 1 / 60 : clamp((ms - lastMs) / 1000, 0, 0.1); lastMs = ms; lastAt = dt; pace(ms); listen(o.A, o.kicks, ms); score.frame(dt, heard); }
    const q = score.q, sets = SETS[o.world] || HOUSE, aspect = o.aspect > 0 ? o.aspect : 0.5625, n = shapes = layout(q, lastAt, aspect, R.data, tier, sets);
    last.fade = fade; last.data = R.data; last.n = n; last.world = o.world;
    gl.useProgram(R.p); gl.bindVertexArray(R.vao); gl.bindBuffer(gl.ARRAY_BUFFER, R.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, R.data, 0, n * STRIDE);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const F = o.face; if (F) for (let i = 0; i < 4; i++) face[i] = F[i];
    gl.uniform1f(R.u.uAspect, aspect); gl.uniform1f(R.u.uTime, q.t % 600); gl.uniform1f(R.u.uGain, o.gain || 1); gl.uniform4f(R.u.uFace, face[0], face[1], face[2], face[3]); gl.uniform1f(R.u.uFaceOn, F ? 1 : 0); gl.uniform1f(R.u.uFade, fade);
    sendArt(gl, R); gl.uniform1f(R.u.uArtOn, R.maps ? 1 : 0); gl.uniform1i(R.u.uLook, 7); gl.uniform1i(R.u.uMake, 8);
    if (R.maps) for (let i = 0; i < 2; i++) { gl.activeTexture(gl.TEXTURE0 + 7 + i); gl.bindTexture(gl.TEXTURE_2D, R.maps[i]); }
    wash.fill(0); for (let i = 0; i < n; i++) { const k = i * STRIDE; if (R.data[k + 6] === 0) { const s = R.data[k] < 0 ? 0 : 3; for (let j = 0; j < 3; j++) wash[s + j] += R.data[k + 8 + j] * 0.13; } }
    gl.uniform3fv(R.u.uWash, wash);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    cost += (now() - ms - cost) * 0.05;
    return true;
  }

  // ================================================================ 5. every Mask world and every world behind a host
  const env = {};
  function wrap(W) {
    if (!W || typeof W.create !== 'function' || W.create.rvLights) return false;
    const make = W.create;
    W.create = function (G) {
      const w = make.apply(this, arguments); if (!w || typeof w.hook !== 'function' || !G || !G.gl) return w;
      prepare(G.gl);
      const hook = w.hook, F = [0, 0, 0.3, 0.4]; let inner = null, name = '';
      const lit = (x) => {
        // the known song also moves the world itself, when the sound meter has nothing to say
        let x2 = x; const D = root.RVSongDrive, d = D && D.sample ? D.sample(Date.now()) : null, live = !!x.A && (x.A.level || 0) > 0.03;
        if (d && D.leads(d, live)) { Object.assign(env, x); env.A = D.features(d); if (d.exact) env.kicks = d.kicks; x2 = env; }
        const r = inner ? inner(x2) : true;
        if (!on) pace(now());      // lights off: nobody else watches whether this PC keeps up
        if (r !== false && on) {
          const h = x.head || [0, 0.1], R = Math.max(0.12, x.headR || 0.28), hidden = x.away > 0.5 || x.viz > 0.5;
          F[0] = h[0] * x.aspect; F[1] = h[1]; F[2] = R * 0.92; F[3] = R * 1.25;
          try { draw(G.gl, { world: name, aspect: x.aspect, face: hidden ? null : F, A: x.A, kicks: x.kicks, gain: 1.15 }); } catch (e) { on = false; console.warn('LIGHT SHOW stopped:', e && e.message ? e.message : e); }
        }
        return r;
      };
      w.hook = function (bg, style, t, defer) {
        inner = hook.apply(this, arguments); name = String(bg || ''); if (name === 'echo3d') name = 'foundry3d';
        if (PLAIN.has(name) || (!inner && !on)) return inner;
        lit.cool = inner ? inner.cool : 0;
        return lit;
      };
      return w;
    };
    W.create.rvLights = true; return true;
  }
  return {
    createScore, layout, limiter, PROGRAMS, GROUND, TIER, STRIDE, MAX, SETS, HOUSE, VS, FS, prepare, draw, wrap,
    /** js/v9/song-drive.js: every viewer event of the page */
    event(e) { if (!e || e.type !== 'gift' || !want) return; if (!score) score = createScore({ ledger }); score.gift((Number(e.coins) || 1) * Math.max(1, Number(e.count) || 1)); },
    /** 'auto' | 'high' | 'med' | 'low'; false = no lights */
    quality(v) { if (v === undefined) return tier; if (['auto', 'high', 'med', 'low'].includes(v)) { choice = v; if (v === 'auto') tier = 'high'; over = 0; } return tier; },
    enable(v) { on = v !== false; return on; },
    wanted: () => on,
    backLights, hear,
    /** the last picture's shapes, for a world whose stone and floor take the rig's light (mask/v9/worlds.js); null = none */
    seen: (world) => (on && last.n && last.world === world ? last : null),
    status: () => ({ on, backLights: want, fade, tier, shapes, ms: Math.round(cost * 100) / 100, mode: score ? score.q.mode : 'idle', program: score ? score.q.name : '', music: score ? score.q.music : false, drops: score ? score.q.drops : 0 }),
  };
});
