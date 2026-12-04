// V9 GALAXY IN CAMERA MODE: his galaxy, and the deck's Hand effect (Particle Play), on his REAL camera.
// In camera mode (mask/mask-cam.js) the Mask is not drawn at all: his camera is the picture, and a see-through 2D layer over
// it carries the effects. The hands layer still steps there (mask-live.js), so the galaxy's host (js/v9/galaxy.js) moves on
// with his hands and the music; this file draws what the host has, as one of camera mode's hooks, at the tracked place of his
// hands in his picture:
//   the GALAXY: a painted spiral (its gas with dust lanes carved in, its stars and clusters, two layers turning against each
//     other), live stars flowing in along its arms, a white-hot core that a kick flashes, the bass breathing it; it leans with
//     his hands and turns with the song.
//   the BLACK HOLE: a real black disc on his camera (the only thing drawn opaque), the accretion ring round it, its far side
//     bent up over the hole, matter falling in.
//   the SUPERNOVA: the core gathers and burns; the hit: a flash (the galaxy's size, never the frame) and a shock ring flying
//     out, the debris flung and pulled back, the galaxy re-forming.
//   HIS HANDS: real here (not the Mask's obsidian ones): the galaxy's light on them, electric tendrils from his fingertips to
//     its rim, a ring where a fingertip touches it. A hand the tracker has lost (only held by the gesture reader) draws none.
//   THE HAND EFFECT (the deck's R40): Particle Play at his real hands while the galaxy is not out: particles round each palm,
//     sparks at his fingertips, a little spiral between two hands with streams into it; a kick pulses it, a fist tightens it.
// Pure UMD. No network, no clock of its own (the hook is given the time).
//
//   const gc = VTGalaxyCam.create({ host, hands, canvas })
//     host()        -> the galaxy's host (VTGalaxy.create()) or null; its last() is read every frame
//     hands()       -> the hands layer's state (mask-live handsState()) or null: whether the Hand effect is on, and his hands
//                      (those are used only when the host has none: the galaxy key switched off)
//     canvas(w, h)  -> a 2D canvas for its own pictures (the painted discs, the dots; made once). Default: an OffscreenCanvas
//                      or a page canvas. When there is none it paints everything itself, every frame.
//   gc.attach(cam)    once: cam = mask.camera(); it hangs its hook on cam.hooks -> true
//   gc.detach()
//   gc.stats()     -> { drawn, fx, form, at: { x, y, r }, rot, core, hole, shock, flashR, tendrils, lit, ms, err }
//   VTGalaxyCam.last  the last one made (for tests and tools)
//
// THE RULES OF THE LOOK (camera mode's own): his face is never covered for long: over his face the galaxy lets it through
// (dimmed); no full-frame flash, ever (the supernova's flash is the galaxy's size). Colours: the galaxy's palettes
// (fx-galaxy.js): 'particle' = his picture as shown (the owner's exception to the brand), 'crimson' = the brand (warm only).
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTGalaxyCam = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const TAU = Math.PI * 2, fin = Number.isFinite;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const num = (v, d = 0) => (fin(v) ? v : d);
  const ss = (a, b, x) => { const q = clamp((x - a) / (b - a)); return q * q * (3 - 2 * q); };
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const frac = (x) => x - Math.floor(x);
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const css = (c, a = 1) => 'rgba(' + Math.round(255 * clamp(c[0])) + ',' + Math.round(255 * clamp(c[1])) + ',' + Math.round(255 * clamp(c[2])) + ',' + clamp(a).toFixed(3) + ')';
  const WHITE = [1, 1, 1], BLACK = [0, 0, 0];
  // the galaxy's palettes, as fx-galaxy.js has them (there HDR for the Mask's bloom; here on a camera picture, 0..1)
  const PAL = {
    particle: {
      core: [1, 0.93, 1], armA: [0.12, 0.38, 1], armA2: [0.3, 0.78, 1], armB: [0.58, 0.1, 0.95], armB2: [1, 0.3, 0.86],
      haze: [0.36, 0.16, 0.92], outer: [0.2, 0.1, 0.62], ringHot: [1, 0.8, 0.95], ringCool: [0.62, 0.16, 0.98], bolt: [0.62, 0.44, 1], light: [0.5, 0.22, 1],
    },
    crimson: {
      core: [1, 0.95, 0.88], armA: [0.86, 0.06, 0.05], armA2: [1, 0.2, 0.12], armB: [0.66, 0.6, 0.56], armB2: [0.96, 0.88, 0.82],
      haze: [0.5, 0.06, 0.04], outer: [0.3, 0.03, 0.02], ringHot: [1, 0.86, 0.74], ringCool: [0.95, 0.12, 0.07], bolt: [1, 0.32, 0.18], light: [0.95, 0.16, 0.08],
    },
    // (fix 1, I2) chat's two other picks, the brand's too (warm only)
    gold: {
      core: [1, 0.94, 0.8], armA: [0.9, 0.5, 0.05], armA2: [1, 0.7, 0.14], armB: [0.68, 0.6, 0.48], armB2: [0.98, 0.88, 0.7],
      haze: [0.5, 0.26, 0.04], outer: [0.3, 0.14, 0.02], ringHot: [1, 0.9, 0.7], ringCool: [0.95, 0.5, 0.07], bolt: [1, 0.68, 0.18], light: [0.95, 0.56, 0.1],
    },
    white: {
      core: [1, 0.97, 0.92], armA: [0.8, 0.74, 0.66], armA2: [1, 0.94, 0.85], armB: [0.56, 0.51, 0.45], armB2: [0.94, 0.87, 0.78],
      haze: [0.4, 0.36, 0.3], outer: [0.24, 0.2, 0.17], ringHot: [1, 0.96, 0.88], ringCool: [0.8, 0.72, 0.63], bolt: [1, 0.93, 0.82], light: [0.9, 0.82, 0.72],
    },
  };
  const PAL_FADE = 0.3;                          // s: a colour change cross-fades (never a hard cut)
  const mixPal = (a, b, k) => { const o = {}; for (const key of Object.keys(b)) o[key] = mix(a[key] || b[key], b[key], k); return o; };
  const DOTS = (P) => [P.armA, P.armA2, P.armB, P.armB2, P.haze, mix(P.core, WHITE, 0.5), P.ringHot, P.ringCool, P.bolt];
  // Particle Play (the deck's Hand effect): his picture as shown (violet, magenta, electric blue, a white-pink heart)
  const PP = { heart: [1, 0.88, 1], glow: [0.5, 0.18, 1], cols: [[0.3, 0.62, 1], [1, 0.32, 0.88], [0.66, 0.24, 1], [0.42, 0.86, 1], [0.86, 0.36, 1], [0.24, 0.36, 1]] };
  const SZ = 512, HS = 256, RS = 236, WIND = 3.0, ARMS = 4;
  const INC = 0.62, BANK = -0.14;                   // the disc leans back (seen a little from above) and banks a little
  const HP = { galaxy: 0.4 / 1.2, blackhole: 0.4 / 1.2, supernova: 0.25 / 2.5 };   // where the hit is in a change (galaxy-state.js's own numbers)
  const STALE = 0.5;                                // s: a host that has not stepped for this long is not drawn
  const TIPS = [4, 8, 12, 16, 20];
  const armAt = (j, rho) => WIND * Math.log(Math.max(0.02, rho)) + j * TAU / ARMS;   // where arm j is at radius rho (0..1 of the disc)
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => (r() + r() + r() + r() - 2) * 1.73;
  function defCanvas(w, h) {
    try {
      if (typeof root.OffscreenCanvas === 'function') return new root.OffscreenCanvas(w, h);
      const d = root.document; if (d && typeof d.createElement === 'function') { const c = d.createElement('canvas'); if (c) { c.width = w; c.height = h; } return c; }
    } catch (e) { /* no canvas here */ }
    return null;
  }
  function blob(g, x, y, r, c, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, css(c, a)); gr.addColorStop(0.45, css(c, a * 0.45)); gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // ---- the painted disc (made once per palette): seen face on, centre (HS, HS), radius RS
  function paintGas(g, P) {
    const r = rng(11);
    g.globalCompositeOperation = 'lighter';
    blob(g, HS, HS, RS * 1.08, P.outer, 0.4); blob(g, HS, HS, RS * 0.72, P.haze, 0.38); blob(g, HS, HS, RS * 0.34, mix(P.haze, P.core, 0.5), 0.5);
    for (let i = 0; i < 560; i++) {
      const j = i % ARMS, main = j % 2 === 0, rho = 0.07 + 0.93 * Math.pow(r(), 0.85), th = armAt(j, rho) + gauss(r) * (0.1 + 0.16 * rho);
      const c0 = j === 0 ? mix(P.armA, P.armA2, r()) : j === 2 ? mix(P.armB, P.armB2, r()) : mix(P.haze, j === 1 ? P.armA : P.armB, 0.4 * r());
      blob(g, HS + Math.cos(th) * rho * RS, HS + Math.sin(th) * rho * RS, RS * (0.05 + 0.1 * rho) * (main ? 1 : 0.75), mix(c0, P.core, clamp(0.36 - rho) * 2.2), (main ? 0.13 : 0.075) * (1 - 0.45 * rho));
    }
    // the dust lanes: carved out along the inner edge of the two main arms
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 300; i++) { const j = (i % 2) * 2, rho = 0.13 + 0.74 * r(), th = armAt(j, rho) - 0.22 - 0.06 * r(); blob(g, HS + Math.cos(th) * rho * RS, HS + Math.sin(th) * rho * RS, RS * (0.022 + 0.03 * rho), BLACK, 0.34); }
    g.globalCompositeOperation = 'source-over';
  }
  function paintStars(g, P) {
    const r = rng(23);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4800; i++) {
      const haze = r() < 0.16, j = r() < 0.74 ? (r() < 0.5 ? 0 : 2) : (r() < 0.5 ? 1 : 3);
      const rho = haze ? 0.05 + 0.95 * Math.sqrt(r()) : 0.04 + 0.96 * Math.pow(r(), 0.75);
      const th = haze ? r() * TAU : armAt(j, rho) + gauss(r) * (0.07 + 0.2 * rho) * (j % 2 ? 0.8 : 1.2);
      const base = j === 0 ? (r() < 0.3 ? P.armA2 : P.armA) : j === 2 ? (r() < 0.35 ? P.armB2 : P.armB) : P.haze;
      const s = 0.7 + 1.3 * r() * r() + (r() < 0.02 ? 1.4 : 0);
      g.fillStyle = css(mix(base, WHITE, clamp(clamp(0.5 - rho) * 1.6 + 0.25 * r())), (haze ? 0.35 : 0.78) * (0.5 + 0.5 * r()));
      g.fillRect(HS + Math.cos(th) * rho * RS - s / 2, HS + Math.sin(th) * rho * RS - s / 2, s, s);
    }
    for (let i = 0; i < 44; i++) { const j = (i % 2) * 2, rho = 0.18 + 0.75 * r(), th = armAt(j, rho) + gauss(r) * 0.08; blob(g, HS + Math.cos(th) * rho * RS, HS + Math.sin(th) * rho * RS, 3 + 5 * r(), mix(j ? P.armB2 : P.armA2, WHITE, 0.55), 0.85); }
    g.globalCompositeOperation = 'source-over';
  }
  function paintDot(g, c) {
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, css(mix(c, WHITE, 0.75), 1)); gr.addColorStop(0.25, css(c, 0.85)); gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  }

  function create({ host = null, hands = null, canvas = defCanvas } = {}) {
    const st = { cam: null, lastT: null, rot: 0, rot2: 0, ppRot: 0, drawn: 0, fx: 0, form: 'none', at: { x: 0, y: 0, r: 0 }, core: 0, hole: 0, shock: 0, flashR: 0, tendrils: 0, lit: 0, ms: 0, err: null, idle: 0, pal: null, palFrom: null, palK: 1, palT: -1e9, dotPal: 'particle' };
    const SPR = {}, DOT = {}, noCanvas = { v: false };
    function pic(w, h) {
      if (noCanvas.v) return null;
      let c = null; try { c = canvas ? canvas(w, h) : null; } catch (e) { c = null; }
      const g = c && typeof c.getContext === 'function' ? c.getContext('2d') : null;
      if (!g) { noCanvas.v = true; return null; }
      return { c, g };
    }
    function disc(pal) {
      if (SPR[pal] !== undefined) return SPR[pal];
      const P = PAL[pal], a = pic(SZ, SZ), b = a && pic(SZ, SZ);
      if (!a || !b) return (SPR[pal] = null);
      paintGas(a.g, P); paintStars(b.g, P);
      return (SPR[pal] = { gas: a.c, stars: b.c });
    }
    function dots(key, list) {
      if (DOT[key] !== undefined) return DOT[key];
      const out = [];
      for (const c of list) { const p = pic(32, 32); if (!p) return (DOT[key] = null); paintDot(p.g, c); out.push(p.c); }
      return (DOT[key] = out);
    }
    // the live stars on the disc (the same for every frame: each its arm, its place along it, its size and twinkle)
    const LIVE = [];
    { const r = rng(5); for (let i = 0; i < 220; i++) LIVE.push({ j: r() < 0.7 ? (r() < 0.5 ? 0 : 2) : (r() < 0.5 ? 1 : 3), u: r(), off: gauss(r) * 0.12, sz: 3 + 7 * r() * r(), tw: r() * TAU, ci: Math.floor(r() * 6), sp: 0.6 + 0.8 * r() }); }

    // ---- what the host gave the hands layer last frame, made safe
    function readHost(t) {
      const H = host ? host() : null;
      if (!H || typeof H.last !== 'function') return null;
      const L = H.last();
      if (!L || !fin(L.t) || Math.abs(t - L.t) > STALE || !L.g || !L.g.state) return null;
      return L;
    }
    const goodPts = (p) => { if (!p || typeof p.length !== 'number' || p.length < 42) return false; for (let i = 0; i < 42; i++) if (!fin(p[i])) return false; return true; };
    /** his hands on the page: true units (x times the aspect, y down, picture heights) -> page pixels (the camera layer's own mapping) */
    function handsOf(list, A) {
      const o = A.to(0, 0), sx = num(A.sx, 1), ph = A.ph, P = (x, y) => [o[0] + sx * x * ph, o[1] + y * ph], out = [];
      if (!Array.isArray(list)) return out;
      for (const h of list) {
        if (!h || !fin(h.x) || !fin(h.y) || h.on === false) continue;
        const k = fin(h.k) ? clamp(h.k) : 1; if (!(k > 0.03)) continue;
        const c = P(h.x, h.y), tips = goodPts(h.pts) ? TIPS.map((j) => P(h.pts[j * 2], h.pts[j * 2 + 1])) : null;
        const pin = h.pose === 'pinch' && Array.isArray(h.pinchAt) && fin(h.pinchAt[0]) && fin(h.pinchAt[1]) ? P(h.pinchAt[0], h.pinchAt[1]) : null;
        out.push({ id: h.id, side: h.side, x: c[0], y: c[1], k, seen: h.seen !== false, size: clamp(num(h.size, 0.16), 0.04, 0.5) * ph, pose: h.pose || 'relaxed', tips, pin });
      }
      return out;
    }
    // ---- the shape of the moment: how much of the galaxy (G), of the hole (B), where the supernova is (N: 0..1 after its hit)
    function shape(s) {
      const form = s.form, ph = s.phase, p = clamp(num(s.p, 1)), k = clamp(num(s.k, 1)), from = s.from;
      const o = { G: 0, B: 0, N: -1, core: 1, spin: 1, flare: 0, scale: 1 };
      if (form === 'none') return o;
      if (ph === 'out') { const base = form === 'blackhole' ? 'B' : 'G'; o[base] = 1; o.scale = k; o.spin = 1 + 3 * (1 - k); return o; }
      if (ph !== 'in') { if (form === 'blackhole') o.B = 1; else o.G = 1; return o; }
      const hp = HP[form] || 0.33, pre = p < hp, q = pre ? p / hp : 0, q2 = pre ? 0 : (p - hp) / Math.max(1e-6, 1 - hp);
      if (from === 'none') { o.G = 1; o.scale = k * (1 + 0.18 * Math.sin(Math.PI * k)); o.spin = 1 + 2.5 * (1 - k); o.core = 1 + 0.6 * (1 - k); return o; }
      if (form === 'blackhole') {
        if (pre) { o.G = 1; o.scale = 1 - 0.3 * q; o.spin = 1 + 2 * q; o.B = 0.35 * q; o.core = 1 + 0.8 * q; }
        else { o.G = 0.7 * (1 - ss(0, 0.6, q2)); o.scale = 0.7; o.spin = 3; o.B = 1; o.flare = 1 - q2; }
        return o;
      }
      if (form === 'galaxy') {      // from the black hole back to the galaxy
        if (pre) { o.B = 1; o.flare = q; o.core = 1 + q; }
        else { o.G = ss(0, 1, q2); o.scale = 0.4 + 0.6 * ss(0, 1, q2); o.B = 1 - ss(0, 0.7, q2); o.spin = 1 + 2 * (1 - q2); }
        return o;
      }
      // the supernova
      if (pre) { if (from === 'blackhole') { o.B = 1 - q; o.G = q * 0.3; } else o.G = 1; o.scale = 1 - 0.55 * q; o.spin = 1 + 3 * q; o.core = 1 + 2.5 * q; return o; }
      o.N = q2; o.G = ss(0.35, 1, q2); o.scale = 0.45 + 0.55 * ss(0.35, 1, q2); o.core = 1 + 3 * (1 - ss(0, 0.25, q2)); return o;
    }

    function hook(ctx, A, t, kIn) {
      const b0 = root.performance && root.performance.now ? root.performance.now() : 0;
      let saved = false;
      try {
        if (!ctx || !A || typeof A.to !== 'function' || !fin(A.ph) || !fin(t)) return;
        ctx.save(); saved = true;
        draw(ctx, A, t, clamp(num(kIn, 0)));
      } catch (e) {
        if (!st.err) { st.err = String(e && e.message ? e.message : e).slice(0, 200); try { if (root.console) root.console.warn('V9 GALAXY CAMERA:', e); } catch (_) { /* silent */ } }
      } finally {
        if (saved) { try { ctx.restore(); } catch (e) { /* the layer's own */ } }
        if (b0) st.ms += ((root.performance.now() - b0) - st.ms) * 0.05;
      }
    }

    function draw(ctx, A, t, kCam) {
      const dt = st.lastT === null ? 0 : clamp(t - st.lastT, 0, 0.1); st.lastT = t;
      st.shock = 0; st.flashR = 0; st.tendrils = 0; st.lit = 0;
      const L = readHost(t), g = L ? L.g : null, s = g ? g.state : null;
      st.form = s && typeof s.form === 'string' ? s.form : 'none';
      const out = s && s.form !== 'none';
      if (out) {
        if (drawGalaxy(ctx, A, t, dt, kCam, L)) st.drawn++;
        return;
      }
      const hs = hands ? hands() : null;
      if (hs && hs.on) {
        const fromHost = L && L.s ? handsOf(L.s.hands, A) : [];
        const list = fromHost.length ? fromHost : handsOf(hs.picture, A);
        if (drawParticlePlay(ctx, A, t, dt, kCam, list, L ? L.au : null)) st.fx++;
        return;
      }
      if (st.idle++ > 8) { disc('particle'); disc('crimson'); if (st.idle > 20) disc('gold'); if (st.idle > 32) disc('white'); }      // nothing to draw: its pictures are made now, not on his key (chat's two colours a little later, one at a time)
    }

    function setDisc(ctx, cx, cy, R, sq, bank, rot) {
      const cb = Math.cos(bank), sb = Math.sin(bank), B0 = cb * R, B1 = sb * R, B2 = -sb * R * sq, B3 = cb * R * sq, cr = Math.cos(rot), sr = Math.sin(rot);
      ctx.setTransform((B0 * cr + B2 * sr) / RS, (B1 * cr + B3 * sr) / RS, (-B0 * sr + B2 * cr) / RS, (-B1 * sr + B3 * cr) / RS, cx, cy);
      return (x, y) => { const X = x * cr - y * sr, Y = x * sr + y * cr; return [cx + B0 * X + B2 * Y, cy + B1 * X + B3 * Y]; };      // a point of the disc (radius 1) -> the page
    }

    function drawGalaxy(ctx, A, t, dt, kCam, L) {
      const g = L.g, s = g.state, c = g.ctl, m = g.music || {};
      if (!c || !fin(c.x) || !fin(c.y) || !fin(c.r) || !(c.r > 0)) return false;
      const pal = PAL[g.palette] ? g.palette : 'particle';
      // (fix 1, I2) a colour change cross-fades over PAL_FADE s: the colours mixed, the two painted discs laid over each other
      if (st.pal === null || t - st.palT > 0.25) { st.pal = pal; st.palK = 1; st.palFrom = null; }      // (it was not out: nothing to fade from)
      else if (pal !== st.pal) { st.palFrom = st.pal; st.pal = pal; st.palK = 0; }
      st.palT = t;
      if (st.palK < 1) { st.palK = Math.min(1, st.palK + dt / PAL_FADE); if (st.palK > 0.9999) { st.palK = 1; st.palFrom = null; } }
      const fk = st.palK * st.palK * (3 - 2 * st.palK), P = st.palK < 1 ? mixPal(PAL[st.palFrom], PAL[pal], fk) : PAL[pal];
      const dotPal = st.dotPal = st.palK < 0.5 ? st.palFrom : pal, big = clamp(num(g.nova, 1), 1, 2);
      const sh = shape(s), k = s.phase === 'in' && s.from === 'none' ? 1 : clamp(num(s.k, 1));
      const flash = clamp(num(m.flash, 0)), breathe = clamp(num(m.breathe, 0)), sparkle = clamp(num(m.sparkle, 0)), bright = clamp(num(m.bright, 0.5)), spinM = clamp(num(m.spin, 1), 0, 3);
      const C = A.to(c.x, c.y), cx = C[0], cy = C[1];
      if (!fin(cx) || !fin(cy)) return false;
      const R = c.r * A.ph * (1 + 0.12 * breathe), Rd = R * sh.scale;
      // over his face (he reviews music on camera) it lets his face through
      const fdx = (cx - num(A.x, -1e9)) / (num(A.rx, 1) + 0.5 * R), fdy = (cy - num(A.y, -1e9)) / (num(A.ry, 1) + 0.5 * R), dimF = 1 - 0.45 * (1 - ss(0.6, 1.25, Math.hypot(fdx, fdy)));
      const K = kCam * k * dimF;
      const tl = Array.isArray(c.tilt) ? c.tilt : [0, 0], sq = Math.max(0.3, Math.cos(INC + clamp(num(tl[0], 0), -0.5, 0.5))), bank = BANK + clamp(num(tl[1], 0), -0.6, 0.6);
      const w = 0.42 * spinM * clamp(num(c.spin, 1), -4, 4) * sh.spin;
      st.rot += dt * w; st.rot2 += dt * w * 1.12;
      st.at = { x: cx, y: cy, r: Rd };
      const coreL = (0.75 + 0.25 * bright) * (1 + 0.9 * flash) * sh.core;
      st.core = coreL;
      const alpha = (v) => { ctx.globalAlpha = clamp(clamp(v) * K); };
      ctx.globalCompositeOperation = 'lighter';
      // ---- the galaxy
      if (sh.G > 0.002 && Rd > 0.5) {
        const G = sh.G;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        alpha(0.22 * G * (0.8 + 0.3 * bright)); blob(ctx, cx, cy, Rd * 1.7, P.haze, 0.6);
        const S2 = disc(pal), S1 = st.palK < 1 ? disc(st.palFrom) : null;
        if (S2) {
          for (const [S, a] of S1 ? [[S1, 1 - fk], [S2, fk]] : [[S2, 1]]) {
            setDisc(ctx, cx, cy, Rd, sq, bank, st.rot);
            alpha(a * G * (0.78 + 0.3 * bright + 0.3 * flash)); ctx.drawImage(S.gas, -HS, -HS, SZ, SZ);
            setDisc(ctx, cx, cy, Rd, sq, bank, st.rot2);
            alpha(a * G * (0.9 + 0.2 * sparkle)); ctx.drawImage(S.stars, -HS, -HS, SZ, SZ);
            if (flash > 0.05) { setDisc(ctx, cx, cy, Rd, sq, bank, st.rot); alpha(a * G * 0.45 * flash); ctx.drawImage(S.gas, -HS, -HS, SZ, SZ); }
          }
        } else {
          // no canvas for its pictures: the gas painted here, a blob a step along each arm
          const at = setDisc(ctx, cx, cy, Rd, sq, bank, st.rot); ctx.setTransform(1, 0, 0, 1, 0, 0);
          for (let i = 0; i < 28; i++) { const j = i % ARMS, rho = 0.12 + 0.85 * ((i >> 2) / 7), q = at(Math.cos(armAt(j, rho)) * rho, Math.sin(armAt(j, rho)) * rho); alpha(G * (j % 2 ? 0.5 : 0.85)); blob(ctx, q[0], q[1], Rd * (0.12 + 0.12 * rho), j === 0 ? P.armA2 : j === 2 ? P.armB2 : P.haze, 0.35 * (1 - 0.5 * rho)); }
        }
        // the live stars: flowing in along the arms, twinkling with the highs
        const at = setDisc(ctx, cx, cy, Rd, sq, bank, st.rot); ctx.setTransform(1, 0, 0, 1, 0, 0);
        const D = dots(dotPal, DOTS(PAL[dotPal]));
        for (let i = 0; i < LIVE.length; i++) {
          const L2 = LIVE[i], rho = 0.08 + 0.92 * frac(L2.u - t * 0.025 * L2.sp * spinM), th = armAt(L2.j, rho) + L2.off;
          const q = at(Math.cos(th) * rho, Math.sin(th) * rho), tw = 0.55 + 0.45 * Math.sin(t * (2 + 6 * sparkle) + L2.tw), sz = L2.sz * (Rd / 240) * (0.7 + 0.6 * tw) * (1 + 0.5 * flash);
          alpha(G * (0.35 + 0.65 * tw) * (0.6 + 0.4 * (1 - rho)));
          if (D) ctx.drawImage(D[L2.ci], q[0] - sz, q[1] - sz, sz * 2, sz * 2);
          else { ctx.fillStyle = css(DOTS(P)[L2.ci], 1); ctx.fillRect(q[0] - sz * 0.35, q[1] - sz * 0.35, sz * 0.7, sz * 0.7); }
        }
        // the core: white-hot, a kick flashes it, a flare across it
        const cr = Rd * (0.13 + 0.03 * breathe) * (1 + 0.35 * flash) * Math.min(2.2, sh.core);
        alpha(G * 0.85 * Math.min(1, coreL)); blob(ctx, cx, cy, cr * 3.4, mix(P.haze, P.core, 0.6), 0.55);
        alpha(G * Math.min(1, coreL)); blob(ctx, cx, cy, cr * 1.4, mix(P.core, WHITE, 0.6), 1);
        if (flash > 0.05 || sh.core > 1.2) { ctx.setTransform(1, 0, 0, 0.07, 0, cy * 0.93); alpha(G * clamp(0.6 * flash + 0.25 * (sh.core - 1))); blob(ctx, cx, cy, Rd * 1.5, mix(P.core, WHITE, 0.5), 0.8); ctx.setTransform(1, 0, 0, 1, 0, 0); }
        // where a fingertip touches it: a ring
        if (Array.isArray(c.touches)) for (const tc of c.touches) {
          if (!tc || !fin(tc.x) || !fin(tc.y)) continue;
          const q = A.to(tc.x, tc.y), tk = clamp(num(tc.k, 1)); if (!fin(q[0]) || !fin(q[1])) continue;
          alpha(G * tk * 0.9); ctx.strokeStyle = css(mix(P.ringHot, WHITE, 0.4), 1); ctx.lineWidth = Math.max(1.5, Rd * 0.012);
          ctx.beginPath(); ctx.arc(q[0], q[1], Rd * (0.07 + 0.05 * Math.sin(t * 9 + num(tc.id, 0))), 0, TAU); ctx.stroke();
        }
      }
      // ---- the black hole: its glow, the far side of the ring, the ring bent over the hole, the hole (opaque), the photon ring, the near side, the matter falling in
      if (sh.B > 0.002) drawHole(ctx, A, t, cx, cy, R, sh, P, K, bank, flash);
      // ---- the supernova: the flash (the galaxy's size, never the frame), the shock ring flying out, the debris flung and pulled back
      if (sh.N >= 0 && sh.N < 1) {
        const q2 = sh.N, ease = 1 - Math.pow(1 - q2, 3);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (q2 < 0.08) { const fr = R * (0.8 + 1.5 * q2 / 0.08); st.flashR = fr; alpha(1 - q2 / 0.08); blob(ctx, cx, cy, fr, WHITE, 0.95); }
        const rs = R * (0.6 + 5.6 * ease) * big; st.shock = rs;      // (big: a 5,000 coin gift's supernova)
        alpha(Math.pow(1 - q2, 1.5)); ctx.lineWidth = Math.max(2, R * 0.13 * (1 - q2)); ctx.strokeStyle = css(P.ringHot, 0.9); ctx.beginPath(); ctx.arc(cx, cy, rs, 0, TAU); ctx.stroke();
        alpha(0.6 * Math.pow(1 - q2, 2)); ctx.lineWidth = Math.max(1.5, R * 0.05); ctx.strokeStyle = css(P.ringCool, 0.9); ctx.beginPath(); ctx.arc(cx, cy, rs * 0.86, 0, TAU); ctx.stroke();
        const D = dots(dotPal, DOTS(PAL[dotPal])), back = ss(0.45, 1, q2);
        for (let i = 0; i < 170; i++) {
          const h = hash(i + 1), an = h * TAU * 7 + i, d = R * (0.3 + (0.8 + 4 * hash(i + 77)) * ss(0, 0.35, q2)) * (1 - 0.85 * back), x = cx + Math.cos(an) * d, y = cy + Math.sin(an) * d * (0.65 + 0.35 * hash(i + 9));
          const sz = (2 + 5 * hash(i + 31)) * (R / 240) * (1.4 - 0.6 * q2);
          alpha((1 - 0.7 * back) * (0.5 + 0.5 * hash(i + 5)));
          if (D) ctx.drawImage(D[i % D.length], x - sz, y - sz, sz * 2, sz * 2); else { ctx.fillStyle = css(i % 2 ? P.ringHot : P.ringCool, 1); ctx.fillRect(x - sz * 0.4, y - sz * 0.4, sz * 0.8, sz * 0.8); }
        }
      }
      // ---- his hands: the galaxy's light on them, tendrils from his fingertips to its rim
      if (sh.G > 0.15 || sh.B > 0.5) {
        const hs = handsOf(L.s ? L.s.hands : null, A), pres = Math.max(sh.G, sh.B);
        for (const h of hs) {
          if (!h.seen) continue;
          const d = Math.hypot(h.x - cx, h.y - cy), near = clamp(1 - (d - Rd) / (1.6 * Math.max(Rd, 1)));
          if (!(near > 0.02)) continue;
          st.lit++;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          alpha(0.42 * near * pres * h.k * (0.75 + 0.5 * flash)); blob(ctx, h.x, h.y, Math.max(h.size * 0.9, Rd * 0.5), P.light, 0.7);
          if (!h.tips || sh.G < 0.15) continue;
          h.tips.forEach((tp, f) => {
            const dx = tp[0] - cx, dy = tp[1] - cy, dd = Math.hypot(dx, dy);
            if (!(dd > Rd * 1.02 && dd < Rd * 2.6)) return;
            const cc = clamp(1 - (dd - Rd) / (1.6 * Rd)) * (f === 1 ? 1 : 0.7) * h.k;
            const ex = cx + dx / dd * Rd * 0.96, ey = cy + dy / dd * Rd * 0.96;
            bolt(ctx, tp[0], tp[1], ex, ey, t, num(h.id, 0) * 7 + f, P, cc * pres * (0.7 + 0.5 * sparkle), K);
            st.tendrils++;
          });
        }
      }
      return true;
    }

    function bolt(ctx, x0, y0, x1, y1, t, seed, P, a, K) {
      const n = 7, len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len, tick = Math.floor(t * 14);
      const pts = [];
      for (let i = 0; i <= n; i++) { const u = i / n, j = i === 0 || i === n ? 0 : (hash(seed * 13.7 + tick * 3.1 + i) - 0.5) * len * 0.22 * Math.sin(Math.PI * u); pts.push([x0 + (x1 - x0) * u + nx * j, y0 + (y1 - y0) * u + ny * j]); }
      const line = (wd, c, al) => { ctx.globalAlpha = clamp(clamp(al) * K); ctx.lineWidth = wd; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); };
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      line(7, css(P.bolt, 0.5), 0.35 * a); line(2.2, css(mix(P.bolt, WHITE, 0.55), 1), 0.95 * a);
    }

    function drawHole(ctx, A, t, cx, cy, R, sh, P, K, bank, flash) {
      const B = sh.B, Rh = 0.42 * R * B * (1 + 0.06 * Math.sin(t * 3)) * (sh.scale < 1 && sh.G === 0 ? sh.scale : 1);
      if (!(Rh > 0.5)) return;
      st.hole = Rh;
      const alpha = (v) => { ctx.globalAlpha = clamp(clamp(v) * K); };
      const cb = Math.cos(bank), sb = Math.sin(bank), rot = () => ctx.setTransform(cb, sb, -sb, cb, cx, cy), sqR = 0.27;
      ctx.globalCompositeOperation = 'lighter';
      ctx.setTransform(1, 0, 0, 1, 0, 0); alpha(0.3 * B); blob(ctx, cx, cy, Rh * 3.4, P.ringCool, 0.55);
      const ring = (from, to, al) => {
        rot();
        for (let i = 0; i < 4; i++) {
          const rx = Rh * (1.45 + 0.36 * i), gr = ctx.createLinearGradient(-rx, 0, rx, 0);
          gr.addColorStop(0, css(mix(P.ringHot, WHITE, 0.3), 1)); gr.addColorStop(0.5, css(P.ringHot, 0.9)); gr.addColorStop(1, css(P.ringCool, 0.8));
          alpha(al * B * (1 - 0.18 * i) * (1 + 0.4 * sh.flare + 0.3 * flash)); ctx.strokeStyle = gr; ctx.lineWidth = Rh * (0.34 - 0.06 * i);
          ctx.beginPath(); ctx.ellipse(0, 0, rx, rx * sqR, 0, from, to); ctx.stroke();
        }
      };
      ring(Math.PI, TAU, 0.55);                                                   // the far side of the ring
      rot(); alpha(0.7 * B); ctx.strokeStyle = css(P.ringHot, 0.9); ctx.lineWidth = Rh * 0.14;   // ... bent up over the hole by its pull
      ctx.beginPath(); ctx.ellipse(0, -Rh * 0.04, Rh * 1.3, Rh * 1.12, 0, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();
      // the hole itself: black on his camera
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; alpha(B);
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, Rh * 1.12);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.97)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, Rh * 1.12, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      alpha(0.9 * B); ctx.strokeStyle = css(mix(P.ringHot, WHITE, 0.4), 1); ctx.lineWidth = Math.max(1.2, Rh * 0.045); ctx.beginPath(); ctx.arc(cx, cy, Rh, 0, TAU); ctx.stroke();
      alpha(0.3 * B); ctx.lineWidth = Rh * 0.16; ctx.strokeStyle = css(P.ringHot, 0.8); ctx.beginPath(); ctx.arc(cx, cy, Rh * 1.04, 0, TAU); ctx.stroke();
      ring(0, Math.PI, 0.85);                                                     // the near side, across the front
      // the matter falling in: round and round, faster as it goes in
      rot(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      const D = dots(st.dotPal, DOTS(PAL[st.dotPal]));
      for (let i = 0; i < 150; i++) {
        const u = frac(t * 0.32 * (0.7 + 0.6 * hash(i + 3)) + hash(i + 1)), rr = Rh * (3.3 - 2.2 * u), an = hash(i + 7) * TAU + t * (0.9 + 2.6 * u * u) + 5 * u;
        const ex = Math.cos(an) * rr, ey = Math.sin(an) * rr * sqR, x = cx + cb * ex - sb * ey, y = cy + sb * ex + cb * ey;
        if (ey < 0 && Math.hypot(x - cx, y - cy) < Rh * 1.05) continue;       // behind the hole: hidden by it
        const sz = (1.6 + 3.2 * hash(i + 11)) * (R / 240);
        alpha(B * Math.sin(Math.PI * u) * 0.9);
        if (D) ctx.drawImage(D[6 + (i % 2)], x - sz, y - sz, sz * 2, sz * 2); else { ctx.fillStyle = css(i % 2 ? P.ringHot : P.ringCool, 1); ctx.fillRect(x - sz * 0.4, y - sz * 0.4, sz * 0.8, sz * 0.8); }
      }
    }

    // ---- the deck's Hand effect in camera mode: Particle Play at his real hands
    function drawParticlePlay(ctx, A, t, dt, kCam, hs, au) {
      if (!hs.length) return false;
      const a = au || {}, kick = clamp(num(a.kick, 0)), level = clamp(num(a.level, 0.45));
      const pulse = 1 + 0.14 * kick, lit = 0.7 + 0.5 * level;
      st.ppRot += dt * (1.3 + 0.8 * level);
      ctx.globalCompositeOperation = 'lighter'; ctx.setTransform(1, 0, 0, 1, 0, 0);
      const alpha = (v) => { ctx.globalAlpha = clamp(clamp(v) * kCam); };
      const D = dots('pp', PP.cols.concat([PP.heart]));
      const dot = (x, y, sz, ci, al) => { alpha(al); if (D) ctx.drawImage(D[ci], x - sz, y - sz, sz * 2, sz * 2); else { ctx.fillStyle = css(ci < 6 ? PP.cols[ci] : PP.heart, 1); ctx.fillRect(x - sz * 0.4, y - sz * 0.4, sz * 0.8, sz * 0.8); } };
      for (const h of hs) {
        const fist = h.pose === 'fist', sz = h.size * (fist ? 0.55 : 1) * pulse, dir = h.side === 'left' ? -1 : 1;
        alpha(0.32 * h.k * lit); blob(ctx, h.x, h.y, sz * 0.95, fist ? mix(PP.glow, WHITE, 0.35) : PP.glow, 0.7);
        for (let i = 0; i < 40; i++) {
          const an = (i / 40) * TAU + dir * st.ppRot * (1 + 0.35 * hash(i + 3)), rr = sz * (0.5 + 0.2 * hash(i + 1)) * (1 + 0.08 * Math.sin(t * 3 + i));
          dot(h.x + Math.cos(an) * rr, h.y + Math.sin(an) * rr * 0.72, (4 + 6 * hash(i + 5)) * (h.size / 300) * pulse, i % 6, h.k * (0.45 + 0.45 * hash(i + 9)) * lit);
        }
        if (h.tips) h.tips.forEach((tp, f) => { dot(tp[0], tp[1], 7 * (h.size / 300) * (f === 1 ? 1.4 : 1), 6, h.k * 0.9 * lit); for (let j = 0; j < 3; j++) { const an = t * 5 + j * 2.1 + f; dot(tp[0] + Math.cos(an) * 9, tp[1] + Math.sin(an) * 9, 3, (f + j) % 6, h.k * 0.6 * lit); } });
        if (h.pin) for (let i = 0; i < 14; i++) { const u = frac(t * 0.9 + i / 14), an = i * 2.4 + t * 4, rr = sz * 0.6 * (1 - u); dot(h.pin[0] + Math.cos(an) * rr, h.pin[1] + Math.sin(an) * rr, 4 * (1 - 0.5 * u), i % 6, h.k * u); }
      }
      // two hands up: a little spiral between them, streams flowing into it from each palm
      const two = hs.filter((h) => h.k > 0.2).slice(0, 2);
      if (two.length === 2) {
        const [h0, h1] = two, mx = (h0.x + h1.x) / 2, my = (h0.y + h1.y) / 2, dist = Math.hypot(h1.x - h0.x, h1.y - h0.y);
        if (dist > 0.05 * A.ph) {
          const Rm = 0.34 * dist * pulse, k2 = Math.min(h0.k, h1.k), S2 = disc('particle');
          if (S2) { setDisc(ctx, mx, my, Rm, 0.82, -0.1, st.ppRot * 0.7); alpha(0.85 * k2 * lit); ctx.drawImage(S2.gas, -HS, -HS, SZ, SZ); alpha(0.95 * k2); ctx.drawImage(S2.stars, -HS, -HS, SZ, SZ); ctx.setTransform(1, 0, 0, 1, 0, 0); }
          else { alpha(0.7 * k2 * lit); blob(ctx, mx, my, Rm, PP.cols[2], 0.6); }
          alpha(k2 * lit); blob(ctx, mx, my, Rm * 0.32 * (1 + 0.4 * kick), PP.heart, 0.95);
          const nx = -(h1.y - h0.y) / dist, ny = (h1.x - h0.x) / dist;
          for (const [h, sgn] of [[h0, 1], [h1, -1]]) for (let i = 0; i < 22; i++) {
            const u = frac(t * 0.55 + i / 22 + (sgn > 0 ? 0 : 0.5)), bend = 0.22 * dist * Math.sin(Math.PI * u) * sgn;
            const x = h.x + (mx - h.x) * u + nx * bend, y = h.y + (my - h.y) * u + ny * bend;
            dot(x, y, (3 + 4 * (1 - u)) * (dist / 600) * pulse, (i + (sgn > 0 ? 0 : 3)) % 6, k2 * (0.3 + 0.6 * Math.sin(Math.PI * u)) * lit);
          }
        }
      }
      return true;
    }

    const gc = {
      attach(cam) {
        if (!cam || !Array.isArray(cam.hooks)) return false;
        if (st.cam && st.cam !== cam) gc.detach();
        if (!cam.hooks.includes(hook)) cam.hooks.push(hook);
        st.cam = cam; return true;
      },
      detach() { if (st.cam) { const i = st.cam.hooks.indexOf(hook); if (i >= 0) st.cam.hooks.splice(i, 1); } st.cam = null; },
      stats: () => ({ drawn: st.drawn, fx: st.fx, form: st.form, palK: st.palK, at: { ...st.at }, rot: st.rot, core: st.core, hole: st.hole, shock: st.shock, flashR: st.flashR, tendrils: st.tendrils, lit: st.lit, ms: st.ms, err: st.err }),
    };
    api.last = gc;
    return gc;
  }
  const api = { create, PALETTES: PAL, last: null };
  return api;
});
