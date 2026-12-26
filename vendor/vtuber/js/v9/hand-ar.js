// DEC 9 CAMERA HANDS (plain camera mode: his real face, no Mask): what his hands DO to the picture. The engine: pure
// UMD, no DOM, no clock of its own. js/v9/hand-ar-gl.js draws what this file says; js/v9/hand-ar-cam.js hangs both on
// camera mode's layer. It reads the gesture reader's result (js/v9/hand-gestures.js, never edited from here) and has
// three small readers of its own for shapes that reader does not name (noted for INT / the hands lane):
//   palm UP      an open hand held like a tray (the palm's own normal points up)
//   palm OUT     an open hand, palm at the camera, held still (the fire's way in)
//   FRAME        index out, thumb out, the other three in: two of them frame a rectangle
//
//   const ar = VTHandAR.create();
//   const o = ar.step(t, dt, s, env)
//     s    the gesture reader's step() result: { aspect, hands, events }
//     env  { face: { x, y, rx, ry } | null   his face in the picture: middle and half sizes, x and rx in picture WIDTHS,
//                                            y and ry in picture heights
//            song: { id, title, artist, cover } | null        LIVE Link's song on air (the show message)
//            audio: { level, bass, mid, high, beat, kick, hit } | null     the Mask's music numbers
//            on: { album, viz, hole, trails, fire }            the board's switches (default: all on) }
//   o = { album, viz, hole, fire, trails, lights, events, cover }      every length in picture HEIGHTS (x = width * aspect)
//
// THE MOVES
//   ALBUM   pinch, then pull DOWN (a blind pulled down)  -> the song's cover flies in and snaps between his fingers.
//           two FRAME hands                               -> it appears in the frame, at the frame's size.
//           it follows the pinch, leans with the hand; a second pinch stretches and turns it; a twist spins it;
//           let go slowly = it parks and floats; let go in a flick = thrown away. A pinch near a parked card takes it.
//   VIZ     open palm UP -> a spectrum crown above the palm. A second open hand -> a wide waveform between the palms.
//   HOLE    a fist, held -> a black hole charges above it; open the hand -> it stays and grows with the spread of
//           the fingers; a fist again tightens and charges it. A flick or a palm push makes a blast.
//           Lost tracking quietly fades it. It swallows the album card when the card comes near.
//   FIRE    open palm OUT, held still -> a flame stands on the palm; a palm push throws a fireball at the camera, a
//           flick throws it along the hand's way.
//   TRAILS  every fingertip of a seen hand writes light (the renderer keeps it: a long exposure).
// DROPOUTS: a held hand (the reader holds it 0.4 s) keeps everything; a hand that is gone PARKS the card (it never
// throws it), lets the hole stand a moment and fades the rest. Nothing jumps: every place is a spring.
// HIS FACE: nothing may sit over his eyes and mouth for long. A thing that stays there slides off to the near side
// (o.cover = how long each has been over them now).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHandAR = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), fin = Number.isFinite;
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const ease = (v, to, dt, tau) => v + (to - v) * (1 - Math.exp(-dt / Math.max(1e-4, tau)));
  const TAU = Math.PI * 2;
  const wrap = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

  const DEFAULTS = {
    album: {
      pinchFor: 0.18, pull: 0.065, pullIn: 1.6,      // s the pinch is held; picture heights it is pulled down; within s
      frameFor: 0.30, frameMin: 0.10, frameMax: 0.75, // s both frame hands are held; their distance (heights)
      size: 0.21, min: 0.09, max: 0.52,               // the card's edge (picture heights)
      fly: 0.42, grab: 0.55,                          // s it flies in; a pinch this near (card sizes) takes a parked card
      throwSpeed: 0.9, throwFor: 1.0,                // heights a second at the let-go = a throw; s it flies
      w: 16, wHeld: 26,                               // spring rates (1 / s): parked, in the fingers
      eat: 0.85, spin: 0.55,
    },
    viz: { up: 0.45, upFor: 0.28, grace: 0.6, wideAt: 1.5, r: 0.8, lift: 1.05 },
    hole: {
      fistFor: 0.45, rate: 0.6, kick: 0.05, level: 0.18, leak: 0.03,
      r: 0.05, rMax: 0.1, lift: 1.15, flick: 1.15, gone: 0.55, blastAt: 0.35, blast: 1.2, collapse: 0.2, eatR: 2.4,
    },
    fire: { out: 0.55, stay: 0.3, outFor: 0.55, calm: 0.22, spread: 0.33, grace: 0.4, flick: 1.0, ball: 1.15, camBall: 0.62 },
    face: { ex: 0.78, ey: 0.62, dy: 0.06, after: 0.3, tau: 0.3, pad: 0.6 },
    trails: { strobeHz: 0 },
  };

  /** what the three local readers see in one hand of the gesture reader */
  function read(h) {
    const p = h.pts, z = h.z, f = h.f;
    if (!p) return { up: 0, out: 0, spread: 0, frame: false, open: 0 };
    const ax = p[10] - p[0], ay = p[11] - p[1], az = z ? z[5] - z[0] : 0, bx = p[34] - p[0], by = p[35] - p[1], bz = z ? z[17] - z[0] : 0;
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1e-9, sd = h.side >= 0 ? 1 : -1;
    nx = nx / l * sd; ny = ny / l * sd; nz = nz / l * sd;
    // the tips' spread: the mean gap between neighbouring fingertips, in hand sizes (a fist ~0.1, a wide hand ~0.45)
    let g = 0; for (const [a, b] of [[8, 12], [12, 16], [16, 20]]) g += Math.hypot(p[a * 2] - p[b * 2], p[a * 2 + 1] - p[b * 2 + 1]);
    const st = f ? f.straight : [0, 0, 0, 0], rest3 = (st[1] + st[2] + st[3]) / 3;
    return {
      up: -ny, out: -nz, spread: clamp((g / 3 / Math.max(1e-4, h.size) - 0.1) / 0.3, 0, 1), open: (st[0] + rest3 * 3) / 4,
      frame: !!f && st[0] > 0.8 && rest3 < 0.62 && f.gap > 0.75,
    };
  }

  function create({ params = null } = {}) {
    const P = JSON.parse(JSON.stringify(DEFAULTS));
    if (params) for (const k in params) Object.assign(P[k] || (P[k] = {}), params[k]);
    const H = new Map();      // per hand id: its timers
    const A = { mode: 'off', k: 0, x: 0, y: 0, vx: 0, vy: 0, s: P.album.size, sT: P.album.size, roll: 0, rollT: 0, yaw: 0, pitch: 0, spin: 0, spinT: 0, by: 0, by2: 0, t0: -9, from: null, base: null, eat: 0, song: null, flipAt: -9, ox: 0, oy: 0, cover: 0 };
    const V = { k: 0, wide: 0, x: 0, y: 0, r: 0.08, ax: 0, ay: 0, bx: 0, by: 0, id: 0, seenAt: -9, has: false, ox: 0, oy: 0, cover: 0, tilt: 0 };
    const B = { mode: 'off', k: 0, x: 0, y: 0, r: P.hole.r, rT: P.hole.r, charge: 0, id: 0, lostAt: -9, t0: -9, flare: 0, spin: 0, ox: 0, oy: 0, cover: 0, blast: null, fast: 0 };
    const F = { flames: new Map(), balls: [], bursts: [] };
    const M = { beat: 0, strobe: 0, drop: 0, level: 0, bass: 0, mid: 0, high: 0, kickAt: -9, bar: 0 };
    let asp = 0.5625, ev = [], sampleAt=null;
    const rest=[A,V,B,M].map(o=>({...o}));
    function reset(){
      H.clear();sampleAt=null;
      [A,V,B,M].forEach((o,i)=>{
        for(const key of Object.keys(o))if(!(key in rest[i]))delete o[key];
        Object.assign(o,rest[i]);
      });
      F.flames.clear();F.balls.length=F.bursts.length=0;
    }

    /** keep (x, y) of a thing of radius r off his eyes and mouth: where it should be, and whether it is over them now */
    function faceClear(face, x, y, r) {
      if (!face) return null;
      const cx = face.x * asp, cy = face.y + face.ry * P.face.dy, ex = face.rx * asp * P.face.ex + r * P.face.pad, ey = face.ry * P.face.ey + r * P.face.pad;
      const dx = (x - cx) / ex, dy = (y - cy) / ey, d = Math.hypot(dx, dy);
      if (d >= 1) return null;
      // out sideways first (the near side), a little along the way it already is
      const sx = dx >= 0 ? 1 : -1, ang = Math.atan2(dy * 0.55, Math.abs(dx) + 0.25);
      return { x: cx + sx * Math.cos(ang) * ex * 1.04, y: cy + Math.sin(ang) * ey * 1.04 };
    }
    /** the slide off his face: o.{ox, oy, cover} follow; returns the shown place */
    function offFace(o, face, x, y, r, dt, live) {
      const c = live ? faceClear(face, x, y, r) : null;
      // (the test is on the place it would have WITHOUT the slide, so it does not hop back and forth at the edge)
      o.want = c ? (o.want||0) + dt : Math.max(0, (o.want || 0) - dt * 2);
      const go = c && o.want > P.face.after;
      o.ox = ease(o.ox, go ? c.x - x : 0, dt, P.face.tau); o.oy = ease(o.oy, go ? c.y - y : 0, dt, P.face.tau);
      const sx = x + o.ox, sy = y + o.oy;
      o.cover = live && faceClear(face, sx, sy, r * 0.5) ? o.cover + dt : 0;
      return [sx, sy];
    }

    function music(t, dt, au) {
      const a = au || {};
      M.level = fin(a.level) ? a.level : 0; M.bass = fin(a.bass) ? a.bass : 0; M.mid = fin(a.mid) ? a.mid : 0; M.high = fin(a.high) ? a.high : 0;
      M.beat = Math.max(0, M.beat - dt / 0.22); M.strobe = Math.max(0, M.strobe - dt / 0.11); M.drop = Math.max(0, M.drop - dt / 1.4);
      if (a.kick > 0) { M.beat = Math.max(M.beat, 0.55 + 0.45 * clamp(a.kick, 0, 1)); M.strobe = 1; M.kickAt = t; M.bar++; ev.push({ type: 'kick', t }); }
      if (a.hit > 0) { M.drop = 1; ev.push({ type: 'drop', t }); }
      if (fin(a.beat)) M.beat = Math.max(M.beat, a.beat * 0.8);
    }

    function step(t, dt, s, env) {
      const e = env || {}, on = Object.assign({ album: true, viz: true, hole: true, trails: true, fire: true }, e.on || {});
      const face = e.face && fin(e.face.x + e.face.y + e.face.rx + e.face.ry) ? e.face : null;
      dt = clamp(fin(dt) ? dt : 0, 0, 0.1); asp = s && s.aspect > 0 ? s.aspect : asp; ev = [];
      music(t, dt, e.audio);
      const hands = (s && s.hands ? s.hands : []).filter((h) => h.on && !h.moving && h.pts);
      const evs = s && s.events ? s.events : [];
      const sample=fin(s?.t)?s.t:t, nextSample=sample!==sampleAt;
      sampleAt=sample;
      // A pose may be drawn many times between camera samples. Only a new
      // measured hand can start an effect or grab a previously parked card.
      const measured=h=>h.seen&&!h.held&&h.whole!==false&&(h.score==null||h.score>=.52);
      const confirm=h=>nextSample&&measured(h);
      // ---- every hand's own numbers and timers
      for (const id of H.keys()) if (!hands.some((h) => h.id === id)) H.delete(id);
      const hs = hands.map((h) => {
        let q = H.get(h.id);
        if (!q) { q = { pinch: null, upFor: 0, fistFor: 0, outFor: 0, frameFor: 0, pinchOff: 0, vx: 0, vy: 0, sp: 0, peak: 0, pvx: 0, pvy: 0 }; H.set(h.id, q); }
        const r = read(h), X = h.x * asp, Y = h.y, vx = h.vx * asp, vy = h.vy;
        if (h.seen) { q.vx = ease(q.vx, vx, dt, 0.06); q.vy = ease(q.vy, vy, dt, 0.06); }
        q.sp = Math.hypot(q.vx, q.vy);
        // the fastest it has just been (the reader names a new pose a moment late: by then a flick is already slowing)
        if (q.sp >= q.peak) { q.peak = q.sp; q.pvx = q.vx; q.pvy = q.vy; } else q.peak = Math.max(q.sp, q.peak - dt * 2);
        const px = h.pinchAt[0] * asp, py = h.pinchAt[1];
        if (h.seen&&!h.held&&h.pose === 'pinch') { if (!q.pinch) q.pinch = { x: px, y: py, t, used: false, top: py }; q.pinch.top = Math.min(q.pinch.top, py); q.pinchOff = 0; }
        else { q.pinchOff += dt; if (q.pinchOff > 0.09) q.pinch = null; }
        const isOpen = h.pose === 'open' || h.pose === 'palmup' ||      // (DEC 9 INT r2: dec9-hands names a flat palm to the ceiling 'palmup'; it is still an open hand for the visualizer)
           (h.pose === 'relaxed' && r.open > 0.72);
        q.upFor = isOpen && r.up > P.viz.up ? Math.min(0.8, q.upFor + dt) : Math.max(0, q.upFor - dt * 2);
        q.fistFor = h.seen&&!h.held&&h.pose === 'fist' ? q.fistFor + dt : 0;
        q.outFor = h.pose === 'open' && r.out > P.fire.out && r.up < P.viz.up && r.spread >= P.fire.spread && q.sp < P.fire.calm ? Math.min(0.9, q.outFor + dt) : Math.max(0, q.outFor - dt * 3);
        q.frameFor = r.frame ? Math.min(0.8, q.frameFor + dt) : Math.max(0, q.frameFor - dt * 3);
        return { h, q, r, X, Y, px, py, isOpen };
      });
      const byId = (id) => hs.find((o) => o.h.id === id) || null;

      // ================================================================= ALBUM
      const song = e.song && (e.song.id || e.song.title) ? e.song : null, songKey = song ? String(song.id || song.title) : null;
      if (songKey !== A.song) { if (A.mode !== 'off' && A.song !== null && songKey) { A.flipAt = t; A.spinT += TAU; ev.push({ type: 'album-song', t }); } A.song = songKey; }
      const pinching = hs.filter((o) => confirm(o.h)&&o.q.pinch && o.h.pose === 'pinch' && t - o.q.pinch.t >= P.album.pinchFor);
      const summon = (x, y, sz, from, mode, ids, how) => { A.mode = 'in'; A.next = mode; A.ids = ids; A.t0 = t; A.from = from; A.x = from[0]; A.y = from[1]; A.vx = 0; A.vy = 0; A.sT = sz; A.s = sz * 0.55; A.spin = -Math.PI * 1.5; A.spinT = 0; A.roll = 0.5; A.eat = 0; A.tx = x; A.ty = y; ev.push({ type: 'album-summon', how, t }); };
      if (!on.album) { if (A.mode !== 'off' && A.mode !== 'gone') { A.mode = 'gone'; A.t0 = t; } }
      else if (A.mode === 'off' || A.mode === 'gone') {
        // the blind pulled down: a held pinch that has come down by `pull`
        const pl = pinching.find((o) => !o.q.pinch.used && o.py - o.q.pinch.top >= P.album.pull && t - o.q.pinch.t <= P.album.pullIn && !(B.mode !== 'off' && B.id === o.h.id));
        const fr = hs.filter((o) => confirm(o.h)&&o.q.frameFor >= P.album.frameFor);
        if (pl) { pl.q.pinch.used = true; summon(pl.px, pl.py, P.album.size, [pl.px + (pl.px < asp / 2 ? -0.12 : 0.12), -0.3], 'held', [pl.h.id], 'pull'); }
        else if (fr.length >= 2) {
          const d = Math.hypot(fr[0].px - fr[1].px, fr[0].py - fr[1].py);
          if (d >= P.album.frameMin && d <= P.album.frameMax) summon((fr[0].px + fr[1].px) / 2, (fr[0].py + fr[1].py) / 2, clamp(d, P.album.min, P.album.max), [(fr[0].px + fr[1].px) / 2, (fr[0].py + fr[1].py) / 2 - 0.02], 'free', [], 'frame');
        }
      }
      if (A.mode !== 'off') {
        const C = P.album, held = (A.ids || []).map(byId).filter((o) => o && o.h.pose === 'pinch');
        let tx = A.tx, ty = A.ty, w = C.w, live = true;
        if (A.mode === 'in' || A.mode === 'held' || A.mode === 'two' || A.mode === 'free') {
          // who has it now
          if (A.mode !== 'in' || t - A.t0 >= C.fly) {
            if (A.mode === 'in') {
              A.mode = A.next === 'held' && held.length ? 'held' : 'free';
              if (A.mode === 'free') A.ids = [];
            }
            // a pinch near a parked card takes it; a second pinch while it is held stretches it
            for (const o of pinching) {
              if ((A.ids || []).includes(o.h.id) || o.q.pinch.used) continue;
              // A card floating beside the face can be a full width away
              // from its spring target. Hit the visible cover.
              const near = Math.hypot(o.px - (A.sx??A.x), o.py - (A.sy??A.y)) < A.s * (A.mode === 'free' ? C.grab + 0.5 : 2.2);
              if (!near || (B.mode !== 'off' && B.id === o.h.id)) continue;
              o.q.pinch.used = true;
              if (A.mode === 'free') { A.mode = 'held'; A.ids = [o.h.id]; ev.push({ type: 'album-grab', t }); }
              else if (A.mode === 'held' && held.length === 1) { A.mode = 'two'; A.ids = [held[0].h.id, o.h.id]; const d = Math.hypot(o.px - held[0].px, o.py - held[0].py); A.base = { d: Math.max(0.03, d), s: A.sT, ang: Math.atan2(o.py - held[0].py, o.px - held[0].px), roll: A.rollT }; ev.push({ type: 'album-stretch', t }); }
            }
          }
          const now = (A.ids || []).map(byId).filter((o) => o && o.h.pose === 'pinch');
          if (A.mode === 'two') {
            if (now.length === 2) {
              const d = Math.hypot(now[1].px - now[0].px, now[1].py - now[0].py), ang = Math.atan2(now[1].py - now[0].py, now[1].px - now[0].px);
              A.sT = clamp(A.base.s * d / A.base.d, C.min, Math.min(C.max, asp * 0.64)); A.rollT = A.base.roll + wrap(ang - A.base.ang);
              tx = (now[0].px + now[1].px) / 2; ty = (now[0].py + now[1].py) / 2; w = C.wHeld;
            } else if (now.length === 1) { A.mode = 'held'; A.ids = [now[0].h.id]; }
            else { A.mode = 'free'; A.ids = []; }
          }
          if (A.mode === 'held') {
            const o = now[0], any = byId((A.ids || [])[0]);
            if (o) {
              // between his fingers: they hold its lower edge, it stands up from them along the hand's lean
              const lean = clamp(o.h.tilt || 0, -0.9, 0.9) * 0.6; A.rollT = lean;
              tx = o.px + Math.sin(lean) * A.s * 0.46; ty = o.py - Math.cos(lean) * A.s * 0.46; w = C.wHeld; A.last = { vx: o.q.pvx, vy: o.q.pvy, sp: o.q.peak, seen: o.h.seen };
            } else if (any && any.h.on) {
              // he let go: a flick throws it, a calm hand parks it. (A hand the tracker only HOLDS never throws.)
              const L = A.last || { sp: 0, vx: 0, vy: 0 };
                if (confirm(any.h) && L.seen && L.sp >= C.throwSpeed) { A.mode = 'thrown'; A.t0 = t; A.vx = L.vx * 1.25; A.vy = L.vy * 1.25; A.spinRate = (L.vx >= 0 ? 1 : -1) * (5 + L.sp * 3); ev.push({ type: 'album-throw', t, speed: L.sp }); }
              else { A.mode = 'free'; A.ids = []; ev.push({ type: 'album-park', t }); }
            } else { A.mode = 'free'; A.ids = []; ev.push({ type: 'album-park', t, lost: true }); }      // the hand is gone: it parks where it is
          }
          if (A.mode === 'free') { tx = A.tx; ty = A.ty; A.rollT = ease(A.rollT, 0, dt, 0.6); }
          if (A.mode === 'in') { const f = clamp((t - A.t0) / C.fly, 0, 1), o = now[0]; if (o) { A.tx = o.px; A.ty = o.py - A.sT * 0.46; } tx = A.tx; ty = A.ty; w = 6 + 30 * f; }
          else if (A.mode !== 'thrown') { A.tx = tx; A.ty = ty; }
          // a twist spins it
          for (const g of evs) if (g.type === 'twist' && A.mode !== 'in') { const th = byId(g.id); A.spinT += TAU * (th && th.h.side < 0 ? -1 : 1); ev.push({ type: 'album-spin', t }); }      // (every turn-over of the hand is one more spin, the same way round)
          A.tx = clamp(A.tx, -0.05, asp + 0.05); A.ty = clamp(A.ty, 0.02, 1.02);
        }
        if (A.mode === 'thrown') {
          A.x += A.vx * dt; A.y += A.vy * dt; A.vy += 0.5 * dt; A.spin += A.spinRate * dt; A.spinT = A.spin; live = false;
          const f = (t - A.t0) / C.throwFor; A.k = clamp(1 - f * f, 0, 1);
          if (f >= 1 || A.x < -0.4 || A.x > asp + 0.4 || A.y < -0.4 || A.y > 1.4) { A.mode = 'off'; A.k = 0; }
        } else if (A.mode === 'eaten') {
          if(A.bite&&e.mouth){A.bite.x=e.mouth.x;A.bite.y=e.mouth.y;}
          A.eat = clamp((t - A.t0) / C.eat, 0, 1); live = false;
          const f = A.eat * A.eat; A.x = ease(A.x, A.bite?.x ?? B.x, dt, 0.16 - 0.1 * f); A.y = ease(A.y, A.bite?.y ?? B.y, dt, 0.16 - 0.1 * f); A.spin += dt * (A.bite ? 2 : (3 + 22 * f)); A.spinT = A.spin; A.k = 1 - ss(0.75, 1, A.eat);
          if (A.eat >= 1) { A.mode = 'off'; A.k = 0; if(A.bite){e.bite?.(t);A.bite=null;}else B.flare = 1; ev.push({ type: 'album-swallowed', t }); }
        } else if (A.mode === 'gone') { A.k = Math.max(0, A.k - dt / 0.35); live = false; if (A.k <= 0) A.mode = 'off'; }
        else if (A.mode !== 'off') {
          // the spring to its place (critically damped: no ringing in his fingers), the lean from its own speed
          { const e1 = Math.exp(-w * dt), dx = A.x - tx, dy = A.y - ty, jx = (A.vx + w * dx) * dt, jy = (A.vy + w * dy) * dt;      // (the exact step: steady at any frame time)
            A.x = tx + (dx + jx) * e1; A.y = ty + (dy + jy) * e1; A.vx = (A.vx - jx * w) * e1; A.vy = (A.vy - jy * w) * e1; }
          A.k = Math.min(1, A.k + dt / 0.18); A.s = ease(A.s, A.sT, dt, 0.09); A.roll = ease(A.roll, A.rollT, dt, 0.08); A.spin = ease(A.spin, A.spinT, dt, P.album.spin / 3);
          A.yaw = ease(A.yaw, clamp(-A.vx * 0.55, -0.7, 0.7), dt, 0.1); A.pitch = ease(A.pitch, clamp(A.vy * 0.5, -0.6, 0.6), dt, 0.1);
          if (A.mode!=='eaten' && B.mode !== 'off' && B.k > 0.6 && A.mode !== 'in' && Math.hypot(A.x - B.x, A.y - B.y) < B.r * P.hole.eatR + A.s * 0.35) { A.bite=null; A.mode = 'eaten'; A.t0 = t; A.ids = []; ev.push({ type: 'album-swallow', t }); }
        }
        const fl = A.mode === 'free' ? 1 : 0; A.by = ease(A.by, fl, dt, 0.5);
        // Ease out of face avoidance only for an intentional approach.
        // The actual displayed card must touch the lips on distinct samples.
        const lip=e.mouth,heldLive=lip&&(A.mode==='held'||A.mode==='two')&&t-sample<.15&&held.some(o=>measured(o.h));
        const reach=lip?clamp(A.s*.32+lip.unit*.31,.047,.107):0;
        const ready=A.biteReady!=null&&t-A.biteReady<.46;
        const approach=heldLive&&(lip.open>.45||ready)&&Math.hypot(A.x-lip.x,A.y-lip.y)<reach*1.25;
        if(approach){
          A.ox*=Math.exp(-dt/.07);A.oy*=Math.exp(-dt/.07);A.want=0;
        }
        const bob = A.by * 0.008 * Math.sin(t * 1.7), sh = offFace(A, face, A.x, A.y + bob, A.s * 0.5, dt, live && A.mode !== 'in'&&!approach);
        A.sx = sh[0]; A.sy = sh[1];
        if(!heldLive||Math.hypot(A.sx-lip.x,A.sy-lip.y)>=reach){
          A.began=A.biteReady=A.sample=null;
        }else if((lip.sample??t)!==A.sample){
          A.sample=lip.sample??t;
          if(lip.open>.56){
            A.began??=t;
            if(t-A.began>=.145)A.biteReady=t;
          }else if(lip.open<.26&&ready){
            A.bite={x:lip.x,y:lip.y};A.mode='eaten';A.t0=t;A.ids=[];A.began=A.biteReady=null;
            ev.push({type:'album-bite',t});
          }else if(lip.open<.39)A.began=null;
        }
      } else { A.k = 0; A.ox = A.oy = 0; A.cover = 0; A.ids=[];A.bite=A.began=A.biteReady=A.sample=null; }

      // ================================================================= VISUALIZER
      {
        const ups = on.viz ? hs.filter((o) => confirm(o.h) && o.q.upFor >= P.viz.upFor && !(B.mode !== 'off' && B.id === o.h.id)) : [];
        let a = ups.find((o) => o.h.id === V.id) || ups[0] || null;
        if (a) { V.id = a.h.id; V.seenAt = t; V.has = true; }
        else if (V.has && t - V.seenAt < P.viz.grace) a = byId(V.id);      // a moment of grace (and a held hand keeps it)
        if (!a) V.has = false;
        V.k = ease(V.k, a ? 1 : 0, dt, a ? 0.16 : 0.22);
        if (a) {
          const sz = a.h.size, r = clamp(sz * P.viz.r, 0.05, 0.16), x = a.X, y = a.Y - sz * P.viz.lift * 0.45 - r * 0.55;
          const first = V.k < 0.05;
          V.r = first ? r : ease(V.r, r, dt, 0.12); V.x = first ? x : ease(V.x, x, dt, 0.05); V.y = first ? y : ease(V.y, y, dt, 0.05);
          V.tilt = ease(V.tilt, clamp(a.q.vx * 0.5, -0.5, 0.5), dt, 0.12);
          // a second open hand: the wide waveform between the two palms
          const b = hs.find((o) => o.h.id !== a.h.id && o.isOpen && !(B.mode !== 'off' && B.id === o.h.id));
          const wide = b && Math.hypot(b.X - a.X, b.Y - a.Y) > sz * P.viz.wideAt;
          V.wide = ease(V.wide, wide ? 1 : 0, dt, 0.18);
          const l = wide && b.X < a.X ? b : a, rr = wide ? (l === a ? b : a) : a;
          const lift = sz * 0.35, ex = [l.X, l.Y - lift, rr.X, rr.Y - lift];
          if (first || !V.ends) V.ends = ex; else for (let i = 0; i < 4; i++) V.ends[i] = ease(V.ends[i], ex[i], dt, 0.05);
        } else V.wide = ease(V.wide, 0, dt, 0.2);
        const sh = offFace(V, face, V.x, V.y, V.r * 0.9, dt, V.k > 0.3 && V.wide < 0.5);
        V.sx = sh[0]; V.sy = sh[1];
      }

      // ================================================================= BLACK HOLE
      {
        const C = P.hole;
        let o = B.mode !== 'off' && B.mode !== 'blast' ? byId(B.id) : null;
        if (!on.hole) { if (B.mode !== 'off' && B.mode !== 'blast') { B.mode = 'fade'; } }
        else if (B.mode === 'off') {
          const f = hs.find((q) => confirm(q.h) && q.q.fistFor >= C.fistFor && !(A.ids || []).includes(q.h.id));
          if (f) { B.mode = 'charge'; B.id = f.h.id; B.t0 = t; B.charge = 0.05; B.k = 0; B.r = C.r * 0.3; B.x = f.X; B.y = f.Y - f.h.size * 0.6; B.flare = 0; B.fast = 0; B.blast = null; o = f; ev.push({ type: 'hole-spawn', t }); }
        }
        const fire = (power, dir) => { B.blast = { t0: t, x: B.x + B.ox, y: B.y + B.oy, power: clamp(power, 0.25, 1), dx: dir[0], dy: dir[1], r0: B.r }; B.mode = 'blast'; B.t0 = t; ev.push({ type: 'hole-blast', t, power: B.blast.power }); };
        if (B.mode === 'charge' || B.mode === 'held') {
          if (o) {
            B.lostAt = t;
            const fist = o.h.pose === 'fist';
            if (fist) { B.mode = 'charge'; if (o.h.seen) B.charge = clamp(B.charge + dt * (C.rate + C.level * M.level) + (e.audio && e.audio.kick > 0 ? C.kick : 0), 0, 1); B.rT = C.r * (0.55 + 0.6 * B.charge); }
            else { if (B.mode === 'charge' && B.charge > 0.12) B.mode = 'held'; if (B.mode === 'held') { B.charge = Math.max(0, B.charge - dt * C.leak); B.rT = C.r * (0.9 + 0.3 * B.charge) + (C.rMax - C.r) * (0.6 * clamp((o.r.open - 0.6) / 0.36, 0, 1) + 0.4 * clamp(o.r.spread / 0.42, 0, 1)); } else B.charge = Math.max(0, B.charge - dt * 0.5); }
            const tx = o.X, ty = o.Y - o.h.size * C.lift * 0.5 - B.rT * 1.6;
            B.x = ease(B.x, tx, dt, 0.07); B.y = ease(B.y, ty, dt, 0.07);
            // the let-go: a flick (two frames of speed, a seen hand) or a palm push
            if(nextSample)B.fast = B.mode === 'held' && o.h.seen && o.q.sp > C.flick ? B.fast + 1 : 0;
            const push = evs.some((g) => g.type === 'push' && g.id === o.h.id);
            if (B.mode === 'held' && (B.fast >= 2 || push)) fire(0.35 + 0.65 * B.charge, push ? [0, 0] : [o.q.vx / o.q.sp, o.q.vy / o.q.sp]);
            else if (B.mode === 'charge' && !fist && B.charge <= 0.12 && t - B.t0 > 0.3) B.mode = 'fade';
          } else if (t - B.lostAt > C.gone) B.mode = 'fade';
          B.k = Math.min(1, B.k + dt / 0.35);
        }
        if (B.mode === 'fade') { B.k = Math.max(0, B.k - dt / 0.5); B.rT = C.r * 0.3; if (B.k <= 0) { B.mode = 'off'; B.charge = 0; } }
        if (B.mode === 'blast') { const f = (t - B.t0) / C.collapse; B.k = clamp(1 - f, 0, 1); B.rT = C.r * 0.15; if (t - B.blast.t0 >= C.blast) { B.mode = 'off'; B.blast = null; B.charge = 0; B.k = 0; } }
        B.r = ease(B.r, B.rT, dt, B.mode === 'blast' ? 0.05 : 0.14); B.flare = Math.max(0, B.flare - dt / 0.8);
        B.spin += dt * (1.2 + 2.5 * B.charge + 1.5 * M.level);
        if (B.mode === 'off') { B.ox = B.oy = 0; B.cover = 0; }
        else { const sh = offFace(B, face, B.x, B.y, B.r * 3.0, dt, B.mode !== 'blast' && B.k > 0.3); B.sx = sh[0]; B.sy = sh[1]; }
      }

      // ================================================================= FIRE
      {
        const C = P.fire;
        for (const o of hs) {
          let f = F.flames.get(o.h.id);
          const busy = (B.mode !== 'off' && B.id === o.h.id) || (A.ids || []).includes(o.h.id) || (V.has && V.id === o.h.id);
          if (!f && on.fire && !busy && confirm(o.h) && o.q.outFor >= C.outFor) { f = { id: o.h.id, k: 0, x: o.X, y: o.Y, size: o.h.size, lean: 0, okAt: t, born: t, fast: 0 }; F.flames.set(o.h.id, f); ev.push({ type: 'fire-on', t }); }
          if (!f) continue;
          const ok = on.fire && !busy && o.isOpen && o.r.out > C.stay;
          if (ok) f.okAt = t;
          f.live = t - f.okAt < C.grace;
          f.x = ease(f.x, o.X, dt, 0.04); f.y = ease(f.y, o.Y, dt, 0.04); f.size = ease(f.size, o.h.size, dt, 0.1); f.lean = ease(f.lean, clamp(-o.q.vx * 0.9, -1, 1), dt, 0.1);
          // the throw: a palm push = at the camera; a flick = along the hand's way
          const push = evs.some((g) => g.type === 'push' && g.id === o.h.id);
          if(nextSample)f.fast = o.h.seen && o.q.sp > C.flick ? f.fast + 1 : 0;
          if (on.fire && !busy && o.h.seen && f.live && f.k > 0.6 && (push || f.fast >= 2)) {
            F.balls.push(push ? { cam: true, x: f.x, y: f.y - f.size * 0.3, vx: 0, vy: -0.05, r: f.size * 0.4, t0: t, life: C.camBall } : { cam: false, x: f.x, y: f.y - f.size * 0.3, vx: o.q.vx * 1.15, vy: o.q.vy * 1.15, r: f.size * 0.42, t0: t, life: C.ball });
            f.k = 0.15; f.fast = 0; ev.push({ type: 'fire-throw', t, cam: !!push });
          }
        }
        for (const [id, f] of F.flames) {
          if (!byId(id)) f.live = false;
          f.k = ease(f.k, f.live ? 1 : 0, dt, f.live ? 0.22 : 0.18);
          if (!f.live && f.k < 0.02) F.flames.delete(id);
        }
        for (const b of F.balls) {
          const a = (t - b.t0) / b.life; b.a = a;
          if (b.cam) { b.r += dt * (0.12 + 0.5 * a); b.y += b.vy * dt; } else { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 0.25 * dt; }
          if (a >= 1 && !b.done) { b.done = true; F.bursts.push({ x: b.x, y: b.y, t0: t, r: b.r, cam: b.cam }); ev.push({ type: 'fire-burst', t }); }
        }
        F.balls = F.balls.filter((b) => !b.done && b.x > -0.3 && b.x < asp + 0.3 && b.y > -0.3 && b.y < 1.3);
        F.bursts = F.bursts.filter((b) => t - b.t0 < 0.9);
      }

      // ================================================================= what is handed to the renderer
      const tips = [];
      if (on.trails) for (const o of hs) { if (!o.h.seen) continue; for (let i = 0; i < 5; i++) { const j = 4 + i * 4; tips.push({ id: o.h.id * 8 + i, f: i, side: o.h.side, x: o.h.pts[j * 2], y: o.h.pts[j * 2 + 1], k: o.h.k, sp: o.q.sp }); } }
      const lights = [];
      for (const f of F.flames.values()) if (f.k > 0.02) lights.push({ x: f.x, y: f.y - f.size * 0.5, r: 0.34 + 0.1 * M.beat, i: 0.55 * f.k * (0.85 + 0.3 * M.beat), c: [1, 0.5, 0.16] });
      for (const b of F.balls) lights.push({ x: b.x, y: b.y, r: 0.3 + b.r * 2, i: b.cam ? 0.5 + 0.9 * b.a : 0.7, c: [1, 0.46, 0.12] });
      for (const b of F.bursts) { const a = (t - b.t0) / 0.9; lights.push({ x: b.x, y: b.y, r: 0.45 + 0.3 * a, i: 1.1 * (1 - a) * (1 - a), c: [1, 0.55, 0.2] }); }
      if (B.mode !== 'off' && B.k > 0.05) lights.push({ x: B.sx, y: B.sy, r: B.r * 6, i: 0.22 * B.k * (0.6 + 0.8 * M.beat + B.flare), c: [1, 0.22, 0.1] });
      if (B.blast) { const a = (t - B.blast.t0) / P.hole.blast; lights.push({ x: B.blast.x, y: B.blast.y, r: 0.3 + 0.6 * a, i: 0.9 * B.blast.power * (1 - a) * (1 - a), c: [1, 0.35, 0.14] }); }
      if (V.k > 0.05) lights.push({ x: V.sx, y: V.sy, r: V.r * 3.2, i: 0.16 * V.k * (0.5 + M.beat + M.drop), c: [1, 0.2, 0.12] });
      return {
        t, aspect: asp, events: ev,
        music: { beat: M.beat, strobe: M.strobe, drop: M.drop, level: M.level, bass: M.bass, mid: M.mid, high: M.high, bar: M.bar },
        album: { on: A.mode !== 'off', mode: A.mode, k: A.k, x: A.sx === undefined ? A.x : A.sx, y: A.sy === undefined ? A.y : A.sy, s: A.s, roll: A.roll, yaw: A.yaw, pitch: A.pitch, spin: A.spin, eat: A.mode === 'eaten' ? A.eat : 0, fly: A.mode === 'in' ? clamp((t - A.t0) / P.album.fly, 0, 1) : 1, flip: clamp((t - A.flipAt) / 0.5, 0, 1), hx: A.bite?.x ?? B.x, hy: A.bite?.y ?? B.y, song },
        viz: { on: V.k > 0.01, k: V.k, wide: V.wide, x: V.sx, y: V.sy, r: V.r, tilt: V.tilt, ends: V.ends ? V.ends.slice() : null },
        hole: { on: B.mode !== 'off', mode: B.mode, k: B.k, x: B.sx === undefined ? B.x : B.sx, y: B.sy === undefined ? B.y : B.sy, r: B.r * (1 + 0.1 * M.beat), charge: B.charge, spin: B.spin, flare: B.flare, blast: B.blast ? Object.assign({ a: clamp((t - B.blast.t0) / P.hole.blast, 0, 1) }, B.blast) : null },
        fire: { flames: Array.from(F.flames.values()).map((f) => ({ id: f.id, x: f.x, y: f.y, size: f.size, k: f.k, lean: f.lean, age: t - f.born })), balls: F.balls.map((b) => ({ x: b.x, y: b.y, r: b.r, a: b.a, cam: b.cam, vx: b.vx, vy: b.vy })), bursts: F.bursts.map((b) => ({ x: b.x, y: b.y, a: (t - b.t0) / 0.9, r: b.r, cam: b.cam })) },
        trails: { on: on.trails, tips, strobeHz: P.trails.strobeHz },
        lights, cover: { album: A.cover, viz: V.cover, hole: B.cover },
        hands: hs.map((o) => ({ id: o.h.id, x: o.X, y: o.Y, size: o.h.size, pose: o.h.pose, up: o.r.up, out: o.r.out, spread: o.r.spread, frame: o.r.frame, seen: o.h.seen })),
      };
    }
    return { step, params: P, reset };
  }

  /** Legacy senders sometimes packed "Artist - Title" into one field. A new
   * explicit empty credit means no public artist was supplied. */
  function credit(song) {
    if (!song) return { title: '', artist: '' };
    const title = String(song.title || '').trim(), artist = String(song.artist || '').trim();
    if (artist || Object.prototype.hasOwnProperty.call(song, 'artist')) return { title, artist };
    const m = /^(.{1,60}?)\s+[-–—]\s+(.{1,80})$/.exec(title);
    return m ? { artist: m[1].trim(), title: m[2].trim() } : { title, artist: '' };
  }

  return { create, read, credit, DEFAULTS };
});
