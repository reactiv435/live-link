// V9 MELT (Saturday Show Pack, task M): the 30-second melt. His words: "when the face melts can we have that last a
// little bit longer maybe like 30 seconds. That way I could look like a droopy face on the floor talking as I melted".
//
// What it is: a STATE of the particle Mask looks (the classic Mask and Reactiv Core; never a cable look, Ryo, Melanie or
// his camera). The face runs like wax (the jaw and the cheeks go first, the eyes droop, the brow last; every column of
// it at its own speed, so it strings out into runs), lands as a droopy flattened face on a floor near the bottom of the
// picture, and STAYS there, still his face: it is his live mesh that is bent (mask-core.js's points, his mouth line,
// his eyes), so the puddle's mouth opens when his does and its lids shut when he blinks. After MELT_HOLD seconds (or a
// second press of the pad) it pulls back up the way it came, in MELT_REFORM seconds.
//
// How: nothing of the Mask's shaders is touched. Once per picture, between the stage's own bend (mask-v8.js) and the
// drawing, apply() moves the live mesh (core.pos, core.mouth.ring, core.eyes) to where the melt has it, and hands back
// the head everything else hangs on (rings, auras, a missile's aim): it sinks to the floor with the face. restore()
// puts the mesh back after the drawing, so the tracker and the stage never see a bent face. The colour is the palette's
// (hot orange and gold, cooling to dark warm chrome); drips, their threads, the pool and its embers are plain points
// (mask-looks.js draws S.pts with the gift effects' own program).
//
// Pure UMD: no DOM, no GL, no clock, no timer, no listener. Nothing is allocated per picture (every buffer is made once).
//
//   const m = VTMaskMelt.create();
//   m.start(t, why) -> true | false      (false: one is running: a new trigger never restarts or stacks it)
//   m.end(t)        -> true | false      the early reform (the pad pressed again); false when off or already reforming
//   m.toggle(t)     -> 'melt' | 'reform' | 'busy'
//   m.abort()       -> true | false      off at once and clean (a change of look, a transform, the boss)
//   m.step(t)       -> the state { on, phase: 'off' | 'melt' | 'puddle' | 'reform', k: 0..1, age, left, glow, why }
//   m.carrier(head, frame, t) -> the head to draw with (before the stage's step); m.apply(core, head, t) bends the live mesh
//                                (after the stage's own bend); m.restore() after the drawing, always
//   m.palette(pal)  -> the palette to draw with;  m.points() -> { data: Float32Array (x, y, z, r, g, b, size), n }
(function (root) {
  'use strict';
  const MELT_HOLD = 30;          // s, from the trigger to the start of the reform (his "30 seconds")
  const MELT_RUN = 5;            // s, from the trigger until all of the face lies on the floor
  const MELT_REFORM = 1.8;       // s, the puddle pulls back up into the face
  const MELT_AFTER_HIT = 1.9;    // s after a tier-5 (Universe) hit lands: where its white-hot burst has burnt out (mask-live.js)
  const MELT_FLOOR = -0.84;      // where the floor is in the picture (-1 = the bottom edge, +1 = the top): 92 % of the way down
  const MELT_HEIGHT = 1.42;      // how tall the puddled face is, in his eye distances (about 24 % of the picture at his usual size)
  const MELT_GAPE = 0.40;        // how far a wide-open mouth lifts the top of the puddle, in eye distances
  // the phone: TikTok's chat covers the bottom of the vertical frame (safe zone: y 200-1436 of 1920). The floor is RAISED until the
  // middle of his talking mouth is at or above MELT_MOUTH_PX of 1920 (the cap asked for is 1380), whatever his size in the picture.
  const MELT_MOUTH_PX = 1350, MELT_MOUTH_CAP = 1 - 2 * MELT_MOUTH_PX / 1920;      // the same line in the picture's own units (-1 = the bottom edge)
  const MELT_MOUTH_H = 0.40;     // the least height of his mouth's middle above the floor, in eye distances (heightOf(-1.2) less the swell)
  const MELT_WIDTH = 1.44;       // how far it spreads to each side of its middle, in eye distances
  const STYLES = Object.freeze(['classic']);      // the looks that can melt: the Classic particle Mask (Core's cranium and rings stay rigid and gold: it read as a half-sunk head, so it is out)
  const PTS_MAX = 1400;
  // linear light, warm only (red >= green >= blue everywhere: no white, no blue, no purple)
  const HOT = Object.freeze({ shade: [0.95, 0.17, 0.02], shade2: [1.0, 0.40, 0.05], key: [1.0, 0.70, 0.28], accent: [1.0, 0.82, 0.46], gain: 1.18 });
  const COOL = Object.freeze({ shade: [0.19, 0.042, 0.028], shade2: [0.20, 0.115, 0.070], key: [0.64, 0.42, 0.25], accent: [1.0, 0.56, 0.22], gain: 0.80 });
  const DRIP_HOT = Object.freeze([1.0, 0.50, 0.10]), DRIP_COOL = Object.freeze([0.46, 0.27, 0.15]), EMBER = Object.freeze([1.0, 0.36, 0.05]);

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sm = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
  const ss = (a, b, x) => sm((x - a) / (b - a));
  const lerp = (a, b, k) => a + (b - a) * k;
  // a sine and a bell for the 8000 points of every picture: close enough for a swell of 3 % (sine within 0.001, bell within 0.03), a third of the cost
  const fsin = (a) => { a *= 0.15915494309189535; a -= Math.floor(a + 0.5); const y = 16 * a * (0.5 - (a < 0 ? -a : a)); return 0.225 * (y * (y < 0 ? -y : y) - y) + y; };
  const bell = (d2) => 1 / (1 + d2 + 0.5 * d2 * d2);      // ~ exp(-d2)
  const h1 = (x) => { const v = Math.sin(x * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  /** a column of the face and how fast it runs (0.22 .. 1): a few long runs between slow ones (as mask-v8.js's short melt) */
  const runOf = (x) => { const c = 0.5 + 0.5 * Math.sin(x * 4.1 + 0.6) * Math.cos(x * 2.3 - 0.9); return 0.22 + 0.78 * c * c; };
  // the puddled face's height above the floor for a height on his face: the brow is squeezed flat, the eyes and above all
  // the mouth keep their size (so he can be read, and SEEN to talk), the chin is the base
  const KY = [-2.60, -1.97, -1.45, -0.80, -0.30, 0.35, 1.07, 1.60], KH = [0.027, 0.09, 0.23, 0.7277, 0.9077, 1.2704, 1.4259, 1.494];
  function heightOf(y) {
    if (y <= KY[0]) return KH[0];
    for (let i = 1; i < KY.length; i++) if (y <= KY[i]) return KH[i - 1] + (KH[i] - KH[i - 1]) * (y - KY[i - 1]) / (KY[i] - KY[i - 1]);
    return KH[KH.length - 1];
  }
  /** where a point of his face (head space) lies in the puddle: out = (x from the middle, height above the floor, depth), in eye distances */
  function puddleOf(x, y, z, t, out) {
    let Y = heightOf(y); const hk = clamp01(Y / MELT_HEIGHT), nx = Math.min(1.25, Math.abs(x) / 1.05);
    Y -= 0.34 * nx * Math.sqrt(nx) * hk;                                         // it hangs: the outer corners of the eyes and the brow drop
    Y *= 1 + 0.028 * fsin(t * 1.15 + x * 2.1) + 0.012 * fsin(t * 2.3 - x * 5.0);   // it is still liquid: a slow swell runs through it
    if (Y < 0.03) Y = 0.03;
    const base = (1 - hk) * (1 - hk);
    out[0] = x * (1.20 + 0.17 * base) + 0.014 * fsin(t * 0.9 + Y * 5.0);              // spread, widest at the base
    out[1] = Y;
    out[2] = z * 0.55 - 0.18 * Y + 0.10;                                                   // flattened, lying back
    return out;
  }
  /** when a point of the face lets go (0 = at once .. 0.56 = last), from where it is: the jaw and the cheeks first, the brow last, each column at its own speed */
  function delayOf(x, y) {
    const hf = clamp01((y + 2.0) / 3.07), lat = Math.min(1, Math.abs(x) / 1.05);
    const d = 0.50 * Math.pow(hf, 0.85) - 0.10 * lat * (1 - hf) + 0.11 * (0.61 - runOf(x));
    return d < 0 ? 0 : d > 0.56 ? 0.56 : d;
  }
  const WINDOW = 0.44;
  function orth(R) {      // rows made a turn again (row-major 3x3), in place
    let a = Math.hypot(R[0], R[1], R[2]) || 1; R[0] /= a; R[1] /= a; R[2] /= a;
    let d = R[0] * R[3] + R[1] * R[4] + R[2] * R[5]; R[3] -= d * R[0]; R[4] -= d * R[1]; R[5] -= d * R[2];
    a = Math.hypot(R[3], R[4], R[5]) || 1; R[3] /= a; R[4] /= a; R[5] /= a;
    R[6] = R[1] * R[5] - R[2] * R[4]; R[7] = R[2] * R[3] - R[0] * R[5]; R[8] = R[0] * R[4] - R[1] * R[3];
    return R;
  }

  function create() {
    const st = { on: false, phase: 'off', k: 0, age: 0, left: 0, glow: 0, why: '', t0: 0, tR: -1, kR: 1, runs: 0 };
    const headOut = { x: 0, y: 0, scale: 1, R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, palOut = {}, palC = { shade: [0, 0, 0], shade2: [0, 0, 0], key: [0, 0, 0], accent: [0, 0, 0] }, q3 = [0, 0, 0], p3 = [0, 0, 0], RP = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const pts = { data: new Float32Array(PTS_MAX * 7), n: 0 };
    let backup = null, ringBk = new Float32Array(60), eyeBk = new Float64Array(16), bent = null, drips = null, dripN = 0, lastMesh = null, ready = false;
    let pre = null;      // per point of the mesh, found once per mesh from its rest shape: when it lets go, how fast its column runs, how high it sits
    const F = { ax: 0, fy: 0, u: 1, t: 0, open: 0, my: -1.2, mx: 0 };      // the floor of this picture: its middle (world x), its height (world y), the size of an eye distance on it
    const reset = () => { ready = false; st.on = false; st.phase = 'off'; st.k = 0; st.age = 0; st.left = 0; st.glow = 0; st.tR = -1; st.kR = 1; pts.n = 0; };

    function step(t) {
      if (!st.on) return st;
      const age = Math.max(0, t - st.t0); st.age = age;
      if (st.tR < 0 && age >= MELT_HOLD) { st.tR = st.t0 + MELT_HOLD; st.kR = 1; }
      if (st.tR < 0) { st.k = clamp01(age / MELT_RUN); st.phase = st.k < 1 ? 'melt' : 'puddle'; st.left = MELT_HOLD - age + MELT_REFORM; }
      else {
        const u = Math.max(0, t - st.tR) / MELT_REFORM;
        if (u >= 1) { reset(); return st; }
        st.k = st.kR * (1 - u); st.phase = 'reform'; st.left = (1 - u) * MELT_REFORM;
      }
      // the heat: gold and orange while it runs, cooled to dark chrome by 14 s; the reform warms it once more
      st.glow = Math.max(1 - ss(4, 14, age), st.phase === 'reform' ? 0.55 * Math.sin(Math.PI * clamp01((t - st.tR) / MELT_REFORM)) : 0);
      return st;
    }
    function start(t, why) {
      if (st.on) return false;                                  // one melt at a time: a new trigger is ignored, it never restarts or stacks
      reset(); st.on = true; st.t0 = t; st.why = typeof why === 'string' ? why : 'pad'; st.runs++; step(t);
      return true;
    }
    function end(t) {
      if (!st.on) return false;
      step(t);
      if (!st.on || st.tR >= 0) return false;                   // already on its way back
      st.tR = t; st.kR = st.k; step(t);
      return true;
    }
    function toggle(t, why) { return st.on ? (end(t) ? 'reform' : 'busy') : (start(t, why) ? 'melt' : 'busy'); }
    function abort() { const was = st.on; reset(); return was; }

    /** the points the drips hang from: for each of 22 columns, the lowest point of the front of his face (found once per mesh) */
    function prep(core) {
      const M = core.mesh, R = M.rest, n = M.nFine; dripN = 22;
      drips = new Int32Array(dripN);
      for (let j = 0; j < dripN; j++) {
        const xj = ((j + 0.5) / dripN * 2 - 1) * 0.98; let best = -1, by = 1e9;
        for (let i = 0; i < n; i++) { if (Math.abs(R[i * 3] - xj) > 0.07 || R[i * 3 + 2] < -0.55) continue; if (R[i * 3 + 1] < by) { by = R[i * 3 + 1]; best = i; } }
        drips[j] = best;
      }
      if (!pre || pre.length !== n * 3) pre = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const x = R[i * 3], y = R[i * 3 + 1]; pre[i * 3] = delayOf(x, y); pre[i * 3 + 1] = runOf(x); pre[i * 3 + 2] = clamp01((y + 2.0) / 3.07); }
      lastMesh = M;
    }

    /** he TALKS from the floor: the jaw has no room to drop there, so an open mouth lifts all that is above the lip line (the puddle heaves with his words) and presses the lower lip down a little */
    function gape(x, y, q3) {
      if (!(F.open > 0.002)) return;
      const up = sm((y - F.my + 0.07) / 0.14), dx = (x - F.mx) / 0.80, wx = 0.50 + 0.50 * bell(dx * dx);
      q3[1] += F.open * MELT_GAPE * up * wx - F.open * 0.07 * (1 - up) * bell(dx * dx * 2.5) * clamp01(q3[1] / 0.30);
    }
    /** one point of his face (head space, of the live head H) -> where the melt has it, in the head space of the head C that is drawn */
    function move(x, y, z, H, C, k, t, out, d, run, hf) {
      const u = F.u;
      if (d === undefined) { d = delayOf(x, y); run = runOf(x); hf = clamp01((y + 2.0) / 3.07); }
      const sl = k >= 1 ? 1 : clamp01((k - d) / WINDOW);
      if (sl >= 1) {      // the puddle (25 of the 30 s): everything has landed, so only the puddle's own shape is worked out (the same numbers as the long way below gives at k = 1, at half the cost)
        puddleOf(x, y, z, t, q3); gape(x, y, q3);
        const X = F.ax + q3[0] * u - C.x, Y = F.fy + q3[1] * u - C.y, Z = q3[2] * u, c = C.R, cs = C.scale;
        out[0] = (c[0] * X + c[3] * Y + c[6] * Z) / cs; out[1] = (c[1] * X + c[4] * Y + c[7] * Z) / cs; out[2] = (c[2] * X + c[5] * Y + c[8] * Z) / cs;
        return 1;
      }
      const R = H.R, s = H.scale;
      const wx = (R[0] * x + R[1] * y + R[2] * z) * s + H.x, wy = (R[3] * x + R[4] * y + R[5] * z) * s + H.y, wz = (R[6] * x + R[7] * y + R[8] * z) * s;
      const qx = (wx - F.ax) / u, qy = (wy - F.fy) / u, qz = wz / u;
      if (sl <= 0) {      // it has not let go yet: it only sags (nothing of the puddle is in it)
        const sag0 = 0.60 * sm(k / (d + 0.22)) * (1 - 0.45 * hf) * (0.35 + run);
        const X0 = F.ax + qx * u - C.x, Y0 = F.fy + (qy - sag0) * u - C.y, Z0 = qz * u, c0 = C.R, cs0 = C.scale;
        out[0] = (c0[0] * X0 + c0[3] * Y0 + c0[6] * Z0) / cs0; out[1] = (c0[1] * X0 + c0[4] * Y0 + c0[7] * Z0) / cs0; out[2] = (c0[2] * X0 + c0[5] * Y0 + c0[8] * Z0) / cs0;
        return 0;
      }
      const sf = sm(sl), fall = sf * Math.sqrt(Math.sqrt(sf)) * (0.95 + 0.05 * sf), spread = sm((sl - 0.40) / 0.60);      // ~ sf ^ 1.3 without pow (within 0.006)
      puddleOf(x, y, z, t, q3);
      gape(x, y, q3);
      // before it lets go it SAGS (the eyes droop, the cheeks hang); once it runs, the sag is what it already fell
      const sag = 0.60 * sm(k / (d + 0.22)) * (1 - 0.45 * hf) * (0.35 + run) * (1 - fall);
      const visc = 0.07 * fsin(qy * 2.6 + t * 1.3 + x * 2.0) * 4 * fall * (1 - fall);      // it does not fall straight: it swings as it runs
      const px = lerp(qx, q3[0], spread) + visc, py = lerp(qy - sag, q3[1], fall), pz = lerp(qz, q3[2], spread);
      const X = F.ax + px * u - C.x, Y = F.fy + py * u - C.y, Z = pz * u, c = C.R, cs = C.scale;
      out[0] = (c[0] * X + c[3] * Y + c[6] * Z) / cs; out[1] = (c[1] * X + c[4] * Y + c[7] * Z) / cs; out[2] = (c[2] * X + c[5] * Y + c[8] * Z) / cs;
      return fall;
    }

    /**
     * The head to draw with this picture (call it BEFORE the stage's own step, so everything that hangs on the head goes with
     * it). head = { x, y, scale, R } as mask-live.js has it; frame = { floorY, midX, halfW } in the drawing's own units (the
     * floor's height, the middle of the picture and half its width, where the face is). Off = the head as given.
     */
    function carrier(head, frame, t) {
      ready = false;
      if (!st.on || !head || !frame || !(st.k > 0)) return head;
      const k = st.k, mid = Number(frame.midX) || 0;
      // the floor: under his head, never out of the picture; an eye distance on it is his own, made smaller only if the puddle would not fit
      const u = Math.min(head.scale, frame.halfW * 0.93 / MELT_WIDTH), room = Math.max(0, frame.halfW - MELT_WIDTH * u);
      F.u = u; F.fy = Number.isFinite(frame.capY) ? Math.max(frame.floorY, frame.capY - MELT_MOUTH_H * u) : frame.floorY; F.ax = Math.max(mid - room, Math.min(mid + room, head.x)); F.t = t;
      // the head everything else hangs on sinks to the floor with the face, levels out (a third of his turn stays), and takes the floor's size
      const cK = ss(0.30, 0.90, k), C = headOut, HR = head.R;
      for (let i = 0; i < 9; i++) { const id = i % 4 === 0 ? 1 : 0; RP[i] = lerp(id, HR[i], 0.30); }
      orth(RP);
      for (let i = 0; i < 9; i++) C.R[i] = lerp(HR[i], RP[i], cK);
      orth(C.R);
      C.x = lerp(head.x, F.ax, cK); C.y = lerp(head.y, F.fy + KH[5] * 0.86 * u, cK); C.scale = lerp(head.scale, u, cK);
      ready = true;
      return C;
    }
    /** bend the live mesh for this picture (AFTER the stage's own bend, before the drawing): head = the same live head carrier() was given */
    function apply(core, head, t) {
      if (!ready || !st.on || !core || !head) return false;
      const k = st.k, C = headOut, u = F.u, M = core.mesh, n = M.nFine, P = core.pos;
      if (lastMesh !== M || !drips) prep(core);
      if (!backup || backup.length !== P.length) backup = new Float32Array(P.length);
      backup.set(P); ringBk.set(core.mouth.ring);
      { // how open his mouth is right now, from its own ring (head space): its height, and where its middle is
        const rg = core.mouth.ring; let lo = 1e9, hi = -1e9, mx = 0, cnt = 0;
        for (let o = 0; o + 2 < rg.length; o += 3) { const yy = rg[o + 1]; if (yy < lo) lo = yy; if (yy > hi) hi = yy; mx += rg[o]; cnt++; }
        F.open = cnt ? clamp01((hi - lo - 0.07) / 0.42) : 0; F.my = cnt ? (hi + lo) / 2 : -1.2; F.mx = cnt ? mx / cnt : 0;
      }
      for (let i = 0; i < n; i++) { const o = i * 3; move(P[o], P[o + 1], P[o + 2], head, C, k, t, p3, pre[o], pre[o + 1], pre[o + 2]); P[o] = p3[0]; P[o + 1] = p3[1]; P[o + 2] = p3[2]; }
      const ring = core.mouth.ring;
      for (let o = 0; o + 2 < ring.length; o += 3) { move(ring[o], ring[o + 1], ring[o + 2], head, C, k, t, p3); ring[o] = p3[0]; ring[o + 1] = p3[1]; ring[o + 2] = p3[2]; }
      for (let e = 0; e < core.eyes.length && e < 4; e++) {
        const E = core.eyes[e], c = E.c, o = e * 4; eyeBk[o] = c[0]; eyeBk[o + 1] = c[1]; eyeBk[o + 2] = c[2]; eyeBk[o + 3] = E.r;
        const fall = move(c[0], c[1], c[2], head, C, k, t, p3); c[0] = p3[0]; c[1] = p3[1]; c[2] = p3[2];
        E.r = lerp(E.r * head.scale, E.r * 0.60 * u, fall) / C.scale;      // the eyeball flattens with its lids, so it never pokes through them
      }
      bent = core;
      points(core, C, k, t);
      return true;
    }
    /** put the live mesh back (after the drawing; safe to call when nothing was bent) */
    function restore() {
      if (!bent) return;
      const core = bent; bent = null;
      core.pos.set(backup); core.mouth.ring.set(ringBk);
      for (let e = 0; e < core.eyes.length && e < 4; e++) { const E = core.eyes[e], o = e * 4; E.c[0] = eyeBk[o]; E.c[1] = eyeBk[o + 1]; E.c[2] = eyeBk[o + 2]; E.r = eyeBk[o + 3]; }
    }

    // ---------------------------------------------------------------- what is not the face: drips and their threads, the pool, bubbles, embers
    function put(x, y, z, r, g, b, sz) { if (pts.n >= PTS_MAX) return; const o = pts.n * 7, d = pts.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = sz; pts.n++; }
    function points(core, C, k, t) {
      pts.n = 0;
      const u = F.u, ax = F.ax, fy = F.fy, g = st.glow, P = core.pos, c = C.R, cs = C.scale;
      const cr = lerp(DRIP_COOL[0], DRIP_HOT[0], g), cg = lerp(DRIP_COOL[1], DRIP_HOT[1], g), cb = lerp(DRIP_COOL[2], DRIP_HOT[2], g), lit = 0.30 + 0.70 * g;
      const landed = ss(0.10, 0.80, k), run = st.phase === 'reform' ? 0 : ss(0.02, 0.10, k) * (1 - ss(0.86, 1.0, k));
      // ---- the pool: it spreads on the floor as the face arrives. A lobed rim of beads that catch the light, a dim glow inside
      if (landed > 0.01) {
        const rx = (MELT_WIDTH + 0.36) * u * Math.sqrt(landed), NR = 300, FL = 0.15;
        for (let j = 0; j < NR; j++) {
          const th = j / NR * Math.PI * 2, lobe = 1 + 0.10 * Math.sin(3 * th + 1.0) + 0.06 * Math.sin(7 * th + t * 0.21 + 2.0) + 0.035 * Math.sin(13 * th - t * 0.13), r = rx * lobe;
          const glint = Math.pow(0.5 + 0.5 * Math.sin(th * 2 - t * 0.55 + 0.7 * Math.sin(th * 5)), 10), front = 0.5 - 0.5 * Math.sin(th);
          const br = (0.95 + 2.6 * glint) * (0.40 + 0.60 * front) * landed * (0.55 + 0.45 * lit);
          put(ax + Math.cos(th) * r, fy - 0.03 * u + Math.sin(th) * r * FL, 0.35 * u - Math.sin(th) * 0.5 * u, cr * br, cg * br, cb * br, 1.15 + 1.2 * glint);
        }
        for (let j = 0; j < 130; j++) {      // the lit surface: soft, wide, slow
          const a = h1(j * 1.7 + 3) * Math.PI * 2, rr = Math.sqrt(h1(j * 2.9 + 11)) * rx * 0.92, br = (0.05 + 0.06 * h1(j * 5.1)) * landed * (0.38 + 0.62 * g) * (0.8 + 0.2 * Math.sin(t * (0.6 + h1(j)) + j));
          put(ax + Math.cos(a) * rr, fy - 0.02 * u + Math.sin(a) * rr * FL, 0.2 * u, EMBER[0] * br, EMBER[1] * br, EMBER[2] * br, 7 + 7 * h1(j * 3.3));
        }
        for (let j = 0; j < 90; j++) {       // glints that drift across it and wink: it is liquid metal, not a stain
          const a = h1(j * 3.9 + 1) * Math.PI * 2 + t * 0.05 * (h1(j * 1.3) - 0.5), rr = Math.sqrt(h1(j * 6.1 + 5)) * rx * 0.96, w = Math.pow(0.5 + 0.5 * Math.sin(t * (0.5 + 0.9 * h1(j * 2.2)) + j * 2.4), 6);
          const br = (0.25 + 2.6 * w) * landed * (0.45 + 0.55 * lit);
          put(ax + Math.cos(a) * rr, fy - 0.03 * u + Math.sin(a) * rr * FL, 0.3 * u, cr * br, cg * br, cb * br, 0.7 + 0.8 * w);
        }
      }
      // ---- drips: a bead swells on the lowest edge of a column, hangs on a thread that thins, lets go, falls, and lands with a small splash
      if (run > 0.01 && drips) {
        for (let j = 0; j < dripN; j++) {
          const i = drips[j]; if (i < 0) continue;
          const o = i * 3, hx = P[o], hy = P[o + 1], hz = P[o + 2];
          const sx = (c[0] * hx + c[1] * hy + c[2] * hz) * cs + C.x, sy = (c[3] * hx + c[4] * hy + c[5] * hz) * cs + C.y, sz = (c[6] * hx + c[7] * hy + c[8] * hz) * cs + 0.12 * u;
          const room = sy - fy; if (room < 0.30 * u) continue;                    // this column is down already
          const per = 0.95 + 1.5 * h1(j * 7.3), ph = (t / per + h1(j * 3.1)) % 1, seed = Math.floor(t / per + h1(j * 3.1)) * 13.7 + j;
          if (h1(seed) < 0.22) continue;                                          // not every column drips every time
          const size = (0.9 + 0.9 * h1(seed + 2)) * run, hang = (0.10 + 0.34 * sm(ph / 0.38)) * u;
          let by = sy - hang, thread = 1;
          if (ph > 0.38) { const tf = (ph - 0.38) * per, drop = 5.2 * u * tf * tf + 0.5 * u * tf; by = sy - hang - drop; thread = 1 - sm(drop / (1.3 * u)); }
          if (by > fy) {
            const br = 5.5 * lit;
            put(sx, by, sz, cr * br, cg * br, cb * br, 1.9 * size);                                  // the bead
            put(sx, by, sz, cr * 0.5 * lit, cg * 0.5 * lit, cb * 0.5 * lit, 7.5 * size);             // its glow
            if (thread > 0.02) for (let q = 1; q <= 9; q++) { const f = q / 10, w = 1 - 0.75 * Math.sin(Math.PI * f); put(sx + 0.012 * u * Math.sin(f * 6 + t * 3 + j), lerp(sy, by, f), sz, cr * 2.4 * lit * thread, cg * 2.4 * lit * thread, cb * 2.4 * lit * thread, 0.95 * size * w); }
          } else {
            const tl = Math.sqrt(Math.max(0, room - hang) / (5.2 * u)), since = (ph - 0.38) * per - tl;      // (about) how long ago it landed
            if (since >= 0 && since < 0.42) { const f = 1 - since / 0.42; for (let q = 0; q < 5; q++) { const a = (q + 0.5) / 5 * Math.PI, v = (0.55 + 0.5 * h1(seed + q)) * u; put(sx + Math.cos(a) * v * since * 1.6, fy + Math.sin(a) * v * since * 1.5 - 2.6 * u * since * since, sz, cr * 4 * f * f * lit, cg * 4 * f * f * lit, cb * 4 * f * f * lit, 0.9 * size); } }
          }
        }
      }
      // ---- while it is still hot: bubbles that swell and burst on the puddle, and embers that rise off it
      const hot = g * landed;
      if (hot > 0.04) {
        for (let j = 0; j < 7; j++) {
          const per = 2.6 + 2.8 * h1(j * 4.7), ph = (t / per + h1(j * 9.1)) % 1, seed = Math.floor(t / per + h1(j * 9.1)) * 5.3 + j * 31;
          const bx = ax + (h1(seed) * 2 - 1) * MELT_WIDTH * 0.9 * u, by = fy + (0.04 + 0.10 * h1(seed + 1)) * u, grow = sm(ph / 0.8), pop = ph > 0.8 ? 1 - (ph - 0.8) / 0.2 : 0;
          if (ph <= 0.8) put(bx, by + 0.05 * u * grow, 0.5 * u, cr * 1.6 * hot * grow, cg * 1.6 * hot * grow, cb * 1.6 * hot * grow, 1.2 + 2.6 * grow);
          else for (let q = 0; q < 4; q++) { const a = (q + 0.5) / 4 * Math.PI, d = (1 - pop) * 0.22 * u; put(bx + Math.cos(a) * d, by + Math.sin(a) * d, 0.5 * u, cr * 3 * hot * pop, cg * 3 * hot * pop, cb * 3 * hot * pop, 0.8); }
        }
        for (let j = 0; j < 26; j++) {
          const life = 1.6 + 1.8 * h1(j * 2.3), ph = (t / life + h1(j * 6.7)) % 1, seed = Math.floor(t / life + h1(j * 6.7)) * 3.1 + j * 17;
          const ex = ax + (h1(seed) * 2 - 1) * MELT_WIDTH * u + 0.10 * u * Math.sin(t * 1.7 + j), ey = fy + (0.2 + 1.9 * ph + 0.9 * h1(seed + 4) * ph) * u, f = Math.sin(Math.PI * Math.pow(ph, 0.6));
          const br = 2.3 * hot * f * (0.6 + 0.4 * Math.sin(t * (11 + 9 * h1(j)) + j));
          put(ex, ey, 0.6 * u, EMBER[0] * br, EMBER[1] * br, EMBER[2] * br, 0.55 + 0.5 * h1(seed + 7));
        }
      }
    }

    /** the palette to draw with: his own at the ends (so nothing pops), hot while it runs, dark warm chrome once it has cooled */
    function palette(pal) {
      if (!st.on || !pal || !(st.k > 0)) return pal;
      const mk = ss(0, 0.14, st.k), g = st.glow, dense = lerp(1, 0.72, sm(st.k));      // (the puddle packs the points closer: it is turned down so it never burns out)
      Object.assign(palOut, pal);
      for (const key of ['shade', 'shade2', 'key', 'accent']) {
        const a = pal[key] || COOL[key], o = palC[key];
        for (let i = 0; i < 3; i++) o[i] = lerp(a[i], lerp(COOL[key][i], HOT[key][i], g), mk);
        palOut[key] = o;
      }
      palOut.gain = (pal.gain === undefined ? 1 : pal.gain) * lerp(1, lerp(COOL.gain, HOT.gain, g) * dense, mk);
      return palOut;
    }
    return { start, end, toggle, abort, step, carrier, apply, restore, palette, points: () => pts, state: () => st, floor: () => F };
  }

  const api = { create, MELT_MOUTH_PX, MELT_MOUTH_CAP, MELT_MOUTH_H, MELT_GAPE, MELT_HOLD, MELT_RUN, MELT_REFORM, MELT_AFTER_HIT, MELT_FLOOR, MELT_HEIGHT, MELT_WIDTH, STYLES, HOT, COOL, DRIP_HOT, DRIP_COOL, EMBER, PTS_MAX, heightOf, puddleOf, delayOf, WINDOW };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.VTMaskMelt = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
