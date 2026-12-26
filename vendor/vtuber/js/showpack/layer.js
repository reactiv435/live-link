// DEC 9 SHOW PACK: THE PICTURE. One 2D canvas over the whole avatar page (above the Mask, its worlds and its HUD) that
// draws the show's beats: the opener (blackout, the crimson atom, the points that assemble into the Mask, the beam,
// the title), the drop, the three world transitions (crimson iris, chrome shatter, light-speed streak), the next-song
// sting, the score reveal, the CLIP badge and the outro. js/showpack/seq.js says WHEN; this file only draws what it is
// handed. Nothing is drawn (and the canvas is hidden by the page) while no beat runs: an idle show costs nothing.
//
// Everything is drawn in a 1080 x 1920 space and scaled to the canvas. Words stay inside TikTok's safe zone
// (x 60..930, y 200..1436). Colours: black, crimson, chrome (warm: R >= G >= B everywhere), ember for sparks. No blue.
// Light is drawn with small ready-made glow pictures added on top of each other ('lighter'): no blur filter, no
// shadow on the particles, so a full drop stays a few milliseconds.
//
//   const layer = VTShowPackLayer.create(canvas, { seq: VTShowPackSeq });
//   layer.draw(live, { t, face: { x, y, r }, gifters: [{ name, coins }] })   live = director.step(t).live
//   layer.flash(t, k)                                                       a full-frame flash the ledger allowed
'use strict';
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTShowPackLayer = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  const W = 1080, H = 1920, TAU = Math.PI * 2;
  const SAFE = Object.freeze({ x0: 60, x1: 930, y0: 200, y1: 1436 });
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a || 1e-9), 0, 1); return x * x * (3 - 2 * x); };
  const outExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(x, 0, 1)));
  const outBack = (x) => { const c = 1.70158, y = clamp(x, 0, 1) - 1; return 1 + (c + 1) * y * y * y + c * y * y; };
  const outCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const inCubic = (x) => Math.pow(clamp(x, 0, 1), 3);
  function prng(seed) { let s = (Math.floor((seed || 0.5) * 4294967295) ^ 0x9e3779b9) >>> 0; return () => { s += 0x6d2b79f5; let z = s; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; }; }

  const COL = Object.freeze({
    crimson: '#ff1f3d', deep: '#b0001c', blood: '#5a000e', hot: '#fff3ea', chrome: '#e9e2dc', steel: '#8a807a', ember: '#ff7a2a', black: '#050303',
    confetti: ['#ff1f3d', '#b0001c', '#e9e2dc', '#fff6ee', '#ff7a2a', '#8a807a'],
  });
  const FONT = Object.freeze({
    display: '"Unbounded", "Chakra Petch", "Arial Black", Impact, sans-serif',
    num: '"Oxanium", "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif',
    label: '"Chakra Petch", Bahnschrift, "Segoe UI", sans-serif',
  });
  const DEFAULT_FACE = Object.freeze({ x: 540, y: 945, r: 450 });      // where the Mask sits on the 1080 x 1920 page at its standard zoom (looked at in the real page, Dec 10)

  function create(canvas, o) {
    o = o || {};
    const Seq = o.seq || root.VTShowPackSeq;
    const COPY = Object.assign({}, Seq ? Seq.COPY : {}, o.copy || null);
    const B = Seq.BEATS;
    const ctx = canvas.getContext('2d');
    const doc = o.document || root.document;
    const mkCanvas = o.makeCanvas || ((w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; });
    const UV = o.uv || (root.VTFaceCanonical && root.VTFaceCanonical.UV) || null;
    const flashes = [];
    const cache = new Map();              // beat id -> what was made for it once (its particles)
    let frames = 0, ms = 0;

    // ---------------------------------------------------------------- the glow pictures
    function glow(stops, size) {
      const c = mkCanvas(size, size), g = c.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
      for (const [p, col] of stops) gr.addColorStop(p, col);
      g.fillStyle = gr; g.fillRect(0, 0, size, size);
      return c;
    }
    const SPR = {
      crimson: glow([[0, 'rgba(255,90,100,1)'], [0.25, 'rgba(255,31,61,0.75)'], [0.6, 'rgba(176,0,28,0.25)'], [1, 'rgba(90,0,14,0)']], 128),
      hot: glow([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,243,234,0.9)'], [0.5, 'rgba(255,120,110,0.35)'], [1, 'rgba(255,31,61,0)']], 128),
      ember: glow([[0, 'rgba(255,240,210,1)'], [0.3, 'rgba(255,122,42,0.8)'], [0.7, 'rgba(200,30,20,0.25)'], [1, 'rgba(120,0,10,0)']], 64),
      chrome: glow([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(233,226,220,0.7)'], [1, 'rgba(138,128,122,0)']], 64),
      ash: glow([[0, 'rgba(150,128,118,0.55)'], [0.6, 'rgba(110,90,82,0.3)'], [1, 'rgba(60,46,40,0)']], 128),
      smoke: glow([[0, 'rgba(60,52,48,0.85)'], [0.5, 'rgba(40,34,31,0.5)'], [1, 'rgba(20,16,14,0)']], 128),
    };
    const add = () => { ctx.globalCompositeOperation = 'lighter'; };
    const over = () => { ctx.globalCompositeOperation = 'source-over'; };
    function spr(img, x, y, r, a) { if (a <= 0.004 || r <= 0.2) return; ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(img, x - r, y - r, r * 2, r * 2); }
    function ring(x, y, r, wd, a, col) { if (a <= 0.004 || r <= 0) return; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.globalAlpha = clamp(a * 0.22, 0, 1); ctx.lineWidth = wd * 4 + 14; ctx.stroke(); ctx.globalAlpha = clamp(a * 0.4, 0, 1); ctx.lineWidth = wd * 2 + 5; ctx.stroke(); ctx.globalAlpha = clamp(a, 0, 1); ctx.lineWidth = wd; ctx.stroke(); }
    function chromeFill(y0, y1) {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.42, '#e9e2dc'); g.addColorStop(0.5, '#8a807a'); g.addColorStop(0.56, '#f4efe9'); g.addColorStop(1, '#b3a9a2');
      return g;
    }
    /** a line of words, shrunk to fit maxW; -> the size used */
    function fit(str, size, maxW, family, weight) {
      ctx.font = (weight || 800) + ' ' + size + 'px ' + family;
      const w = ctx.measureText(str).width || str.length * size * 0.6;
      if (w > maxW) { size = Math.max(18, Math.floor(size * maxW / w)); ctx.font = (weight || 800) + ' ' + size + 'px ' + family; }
      return size;
    }
    /** big chrome letters with a crimson body behind them (two offset passes: a hard drop + a soft halo) */
    function chromeText(str, x, y, size, a, align) {
      if (a <= 0.004) return;
      ctx.textAlign = align || 'center'; ctx.textBaseline = 'alphabetic';
      over(); ctx.lineJoin = 'round';
      const ex = Math.max(3, Math.round(size * 0.075));
      ctx.globalAlpha = a; ctx.lineWidth = Math.max(4, size * 0.09); ctx.strokeStyle = COL.black; ctx.strokeText(str, x + ex * 0.6, y + ex);
      for (let i = ex; i >= 1; i -= 2) { ctx.fillStyle = i > ex * 0.5 ? COL.blood : COL.deep; ctx.fillText(str, x + i * 0.6, y + i); }
      ctx.lineWidth = Math.max(3, size * 0.045); ctx.strokeStyle = COL.black; ctx.strokeText(str, x, y);
      ctx.fillStyle = chromeFill(y - size * 0.78, y + size * 0.06); ctx.fillText(str, x, y);
    }
    function spaced(str, x, y, gap, align) {          // letter-spaced label (canvas letterSpacing is not everywhere)
      const chars = Array.from(str); let w = 0; const ws = chars.map((c) => { const m = ctx.measureText(c).width || 10; w += m + gap; return m; }); w -= gap;
      let px = align === 'left' ? x : align === 'right' ? x - w : x - w / 2; ctx.textAlign = 'left';
      chars.forEach((c, i) => { ctx.fillText(c, px, y); px += ws[i] + gap; });
      return w;
    }

    // ---------------------------------------------------------------- the atom (the brand's mark, in light)
    function atom(x, y, R, t, k, squeeze) {
      if (k <= 0.004 || R <= 1) return;
      const q = 1 - clamp(squeeze || 0, 0, 1);
      add();
      spr(SPR.crimson, x, y, R * (1.5 + 0.1 * Math.sin(t * 5)) * (0.4 + 0.6 * q), 0.55 * k);
      spr(SPR.hot, x, y, R * (0.42 + 0.05 * Math.sin(t * 9)) * (0.6 + 0.4 * q) * (1 + (1 - q) * 1.2), k);
      for (let i = 0; i < 3; i++) {
        const rot = i * Math.PI / 3 + t * 0.35, rx = R * q, ry = R * 0.36 * q;
        if (rx < 1.5) continue;
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
        ctx.globalAlpha = 0.5 * k; ctx.strokeStyle = COL.crimson; ctx.lineWidth = 9; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 0.85 * k; ctx.strokeStyle = COL.hot; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
        const sp = (2.6 + i * 0.7) * (1 + (1 - q) * 5), th = t * sp + i * 2.1;
        for (let j = 0; j < 12; j++) { const a = th - j * 0.085, f = 1 - j / 12; spr(j ? SPR.crimson : SPR.hot, rx * Math.cos(a), ry * Math.sin(a), (j ? 16 : 22) * f + 4, k * f * (j ? 0.6 : 1)); }
        ctx.restore();
      }
    }
    /** a pillar of light through (x, *), its lens streak through (*, y) */
    function beam(x, y, wd, a, t) {
      if (a <= 0.004) return;
      add();
      const fl = 0.86 + 0.14 * Math.sin(t * 61) * Math.sin(t * 23);
      const g = ctx.createLinearGradient(x - wd, 0, x + wd, 0);
      g.addColorStop(0, 'rgba(90,0,14,0)'); g.addColorStop(0.3, 'rgba(255,31,61,0.5)'); g.addColorStop(0.46, 'rgba(255,200,190,0.95)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.54, 'rgba(255,200,190,0.95)'); g.addColorStop(0.7, 'rgba(255,31,61,0.5)'); g.addColorStop(1, 'rgba(90,0,14,0)');
      ctx.globalAlpha = clamp(a * fl, 0, 1); ctx.fillStyle = g; ctx.fillRect(x - wd, 0, wd * 2, H);
      const hg = ctx.createLinearGradient(0, y - 26, 0, y + 26);
      hg.addColorStop(0, 'rgba(255,31,61,0)'); hg.addColorStop(0.5, 'rgba(255,240,230,0.95)'); hg.addColorStop(1, 'rgba(255,31,61,0)');
      ctx.globalAlpha = clamp(a * 0.8, 0, 1); ctx.fillStyle = hg; ctx.fillRect(0, y - 26, W, 52);
      spr(SPR.hot, x, y, wd * 1.6 + 120, a);
    }
    function vignette(a, col) {
      if (a <= 0.004) return;
      over(); const g = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.22, W / 2, H * 0.45, H * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, col || 'rgba(176,0,28,1)');
      ctx.globalAlpha = clamp(a, 0, 1); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    function black(a) { if (a <= 0.004) return; over(); ctx.globalAlpha = clamp(a, 0, 1); ctx.fillStyle = COL.black; ctx.fillRect(0, 0, W, H); }

    // ---------------------------------------------------------------- particles made once per beat
    function made(b, make) { const k = b.kind + ':' + b.id; let m = cache.get(k); if (!m) { m = make(prng(b.seed)); cache.set(k, m); } return m; }
    function sparks(r, n, v0, v1) { const out = []; for (let i = 0; i < n; i++) { const a = r() * TAU, v = lerp(v0, v1, Math.pow(r(), 1.6)); out.push({ vx: Math.cos(a) * v, vy: Math.sin(a) * v - v * 0.25, s: 5 + r() * 12, life: 0.7 + r() * 1.1, hot: r() < 0.3 }); } return out; }
    function drawSparks(list, x, y, age, grav, a) {
      add();
      for (const p of list) {
        if (age >= p.life) continue;
        const dr = 1 - Math.exp(-age * 1.6), px = x + p.vx * dr / 1.6, py = y + p.vy * dr / 1.6 + 0.5 * grav * age * age, f = 1 - age / p.life;
        spr(p.hot ? SPR.hot : SPR.ember, px, py, p.s * (0.5 + f), a * f);
      }
    }
    function confetti(r, n, cone) { const out = []; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (r() - 0.5) * cone, v = 1100 + r() * 1500; out.push({ vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 12 + r() * 16, h: 7 + r() * 9, c: COL.confetti[Math.floor(r() * COL.confetti.length)], rot: r() * TAU, spin: (r() - 0.5) * 14, fl: 3 + r() * 5, ph: r() * TAU, d: r() * 0.12 }); } return out; }
    function drawConfetti(list, x, y, age, life, a) {
      over();
      for (const p of list) {
        const t = age - p.d; if (t <= 0) continue;
        const dr = (1 - Math.exp(-t * 1.9)) / 1.9, px = x + p.vx * dr + Math.sin(t * p.fl + p.ph) * 26, py = y + p.vy * dr + 420 * t * t;
        if (py > H + 40) continue;
        const f = a * (1 - ss(life * 0.7, life, age));
        if (f <= 0.01) continue;
        ctx.save(); ctx.translate(px, py); ctx.rotate(p.rot + p.spin * t); ctx.scale(1, Math.cos(t * p.fl * 1.7 + p.ph));
        ctx.globalAlpha = f; ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
    }

    // ---------------------------------------------------------------- THE OPENER
    function facePoints(r) {
      // where the points land: the canonical face (468 places, three points each), else a head of rings
      const out = [];
      if (UV && UV.length >= 936) { for (let k = 0; k < 3; k++) for (let i = 0; i < 468; i++) out.push({ u: UV[i * 2] - 0.5 + (r() - 0.5) * 0.012 * k, v: UV[i * 2 + 1] - 0.5 + (r() - 0.5) * 0.012 * k }); }
      else { for (let i = 0; i < 1400; i++) { const ringN = i % 7, a = r() * TAU, rr = (0.12 + ringN * 0.06) * (0.96 + r() * 0.08); out.push({ u: Math.cos(a) * rr * 0.82, v: Math.sin(a) * rr * 1.05 - 0.02 }); } }
      return out.map((p, i) => ({ u: p.u, v: p.v, orb: i % 3, th: r() * TAU, d: Math.pow(r(), 0.8) * 1.7, sw: (r() - 0.5) * 520, s: 3.5 + r() * 5.5, hot: r() < 0.22, bx: (r() - 0.5), by: (r() - 0.5), tw: r() * TAU }));
    }
    function titleBlock(lines, s, exit, y0) {
      // s = seconds since the slam; exit = 0..1 leaving
      if (s < 0 || exit >= 1) return;
      const cx = 495, maxW = 850, a = ss(0, 0.05, s) * (1 - exit), sc = 1 + 2.4 * (1 - outExpo(s / 0.16)), slide = inCubic(exit) * 500;
      // the band the words sit on: the Mask is behind them, so they get their own dark
      { over(); const bg = ctx.createLinearGradient(0, y0 - 150, 0, y0 + 520); bg.addColorStop(0, 'rgba(5,3,3,0)'); bg.addColorStop(0.28, 'rgba(5,3,3,0.86)'); bg.addColorStop(0.8, 'rgba(5,3,3,0.86)'); bg.addColorStop(1, 'rgba(5,3,3,0)');
        ctx.globalAlpha = ss(0, 0.12, s) * (1 - exit); ctx.fillStyle = bg; ctx.fillRect(0, y0 - 150, W, 670);
        add(); const gl = ctx.createLinearGradient(0, y0 - 40, 0, y0 + 420); gl.addColorStop(0, 'rgba(176,0,28,0)'); gl.addColorStop(0.5, 'rgba(176,0,28,0.34)'); gl.addColorStop(1, 'rgba(176,0,28,0)'); ctx.fillStyle = gl; ctx.fillRect(0, y0 - 40, W, 460); }
      ctx.save(); ctx.translate(cx + slide, y0 + 150); ctx.scale(sc, sc); ctx.transform(1, 0, -0.1, 1, 0, 0); ctx.translate(-cx, -(y0 + 150));
      // the kicker: brand + LIVE
      over(); ctx.font = '700 40px ' + FONT.label; ctx.fillStyle = COL.crimson; ctx.globalAlpha = a * ss(0.1, 0.3, s);
      ctx.fillStyle = COL.chrome; const kw = spaced(COPY.brand, cx - 70, y0, 9, 'center');
      const lx = cx - 70 + kw / 2 + 34; ctx.globalAlpha = a * ss(0.2, 0.4, s);
      ctx.fillStyle = COL.crimson; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(lx, y0 - 38, 128, 48, 10); else ctx.rect(lx, y0 - 38, 128, 48); ctx.fill();
      ctx.fillStyle = COL.hot; ctx.beginPath(); ctx.arc(lx + 24, y0 - 14, 8 * (0.7 + 0.3 * Math.sin(s * 7)), 0, TAU); ctx.fill();
      ctx.font = '700 32px ' + FONT.label; ctx.textAlign = 'left'; ctx.fillStyle = COL.hot; ctx.fillText(COPY.live, lx + 42, y0 - 3);
      // the title, one or two lines
      let y = y0 + 40;
      for (const line of lines.slice(0, 2)) { const size = fit(line, 190, maxW, FONT.display, 900); y += size * 0.96; chromeText(line, cx, y, size, a); y += 22; }
      // the bar that wipes in under it, and its hot tip
      const bw = maxW * outCubic((s - 0.12) / 0.35);
      if (bw > 2) { over(); ctx.globalAlpha = a; ctx.fillStyle = COL.crimson; ctx.fillRect(cx - maxW / 2, y + 8, bw, 14); add(); spr(SPR.hot, cx - maxW / 2 + bw, y + 15, 44, a * (1 - ss(0.4, 0.8, s))); }
      // the slam's ghost: the title once more, bigger and fading (a hit, not a fade-in)
      if (s < 0.35) { add(); ctx.globalAlpha = 0.35 * (1 - s / 0.35); ctx.fillStyle = COL.crimson; let gy = y0 + 40; const g = 1 + s * 1.2; ctx.translate(cx, y0 + 150); ctx.scale(g, g); ctx.translate(-cx, -(y0 + 150)); for (const line of lines.slice(0, 2)) { const size = fit(line, 190, maxW, FONT.display, 900); gy += size * 0.96; ctx.textAlign = 'center'; ctx.fillText(line, cx, gy); gy += 22; } }
      ctx.restore();
    }
    function opener(b, env) {
      const O = B.opener, a = b.age, t = env.t, F = env.face || DEFAULT_FACE;
      const m = made(b, (r) => ({ pts: facePoints(r), slam: sparks(r, 90, 300, 1500), burst: sparks(r, 160, 400, 1900) }));
      black(a < O.reveal ? ss(0, O.black, a) : 1 - ss(O.reveal, O.reveal + 0.7, a));
      const ax = F.x, ay = F.y, AR = 300, PS = F.r / 250;
      // the spark before the light, then the atom
      if (a > 0.72 && a < O.ignite + 0.1) { add(); spr(SPR.hot, ax, ay, 10 + 26 * Math.abs(Math.sin(a * 47)), 0.9 * ss(0.72, 0.8, a)); }
      const ak = ss(O.ignite - 0.05, O.ignite + 0.25, a) * (1 - ss(O.assemble + 0.3, O.assemble + 1.5, a));
      if (ak > 0) {
        const R = AR * outBack((a - O.ignite) / 0.7) * (1 + 0.5 * ss(O.assemble - 0.4, O.assemble + 1.2, a));
        atom(ax, ay, R, t * (1 + 2.5 * ss(O.ignite, O.assemble, a)), ak, 0);
        add(); const ra = a - O.ignite;
        if (ra > 0 && ra < 1.1) { ring(ax, ay, 60 + 900 * outCubic(ra / 1.1), 14 * (1 - ra / 1.1) + 1, 0.9 * (1 - ra / 1.1), COL.crimson); ring(ax, ay, 40 + 640 * outCubic(ra / 1.1), 4, 0.8 * (1 - ra / 1.1), COL.hot); }
        vignette(0.22 * ak * (0.7 + 0.3 * Math.sin(t * 3)));
      }
      // the points: off the atom's orbits, a swirl, into the Mask's shape; at the beam they blow outward
      if (a > O.assemble - 0.1 && a < O.reveal + 0.6) {
        add();
        const fly = 1.9, after = a - O.reveal, gone = after > 0 ? 1 - ss(0, 0.55, after) : 1;
        const R0 = AR * 1.5;
        for (const p of m.pts) {
          const u = clamp((a - O.assemble - p.d) / fly, 0, 1), e = u * u * (3 - 2 * u);
          // each point rides a spiral arm out of the atom's heart to its place: the Mask's shape is there, small and turning, from the first frame
          const tx = F.x + p.u * F.r * 2.1 + Math.sin(t * 3 + p.tw) * 2.5, ty = F.y + p.v * F.r * 2.5 + Math.cos(t * 2.3 + p.tw) * 2.5;
          const dx = tx - ax, dy = ty - ay, rt = Math.hypot(dx, dy), at = Math.atan2(dy, dx);
          // out along one of the atom's three spiral arms to its own radius, then round the ring to its own place
          const rr = rt * outCubic(Math.min(1, e / 0.62)), arm = p.orb * TAU / 3 + t * 0.9 + rr / F.r * 2.4;
          const an = arm + ((((at - arm) % TAU) + TAU) % TAU) * ss(0.4, 1, e);
          let x = ax + Math.cos(an) * rr, y = ay + Math.sin(an) * rr;
          if (after > 0) { const k = outCubic(after / 0.6) * 620; x += p.bx * k * 2; y += p.by * k * 2; }
          const al = ss(0, 0.06, u) * gone * (0.55 + 0.45 * e);
          spr(p.hot && e > 0.9 ? SPR.hot : SPR.crimson, x, y, p.s * PS * (1.4 - 0.4 * e), al);
        }
        // the shape heats up as it fills
        spr(SPR.crimson, F.x, F.y, F.r * 2.2, 0.28 * ss(O.assemble + 1.5, O.reveal, a) * gone);
      }
      // THE BEAM
      const bm = a - O.reveal;
      if (bm >= 0 && bm < 1.4) {
        beam(F.x, F.y, 46 + 380 * Math.exp(-bm * 3.2), 1 - ss(0.45, 1.4, bm), t);
        add(); for (let i = 0; i < 3; i++) { const ra = bm - i * 0.12; if (ra > 0 && ra < 0.9) ring(F.x, F.y, F.r * 0.6 + 1100 * outCubic(ra / 0.9), 10 * (1 - ra / 0.9) + 1, 0.8 * (1 - ra / 0.9), i ? COL.crimson : COL.hot); }
        drawSparks(m.burst, F.x, F.y, bm, 700, 1);
      }
      // THE TITLE
      const ts = a - O.title;
      if (ts >= 0) {
        const lines = b.payload.title && b.payload.title.length ? b.payload.title : COPY.title;
        titleBlock(lines, ts, ss(O.out, B.opener.dur - 0.05, a), 940);
        drawSparks(m.slam, 495, 1170, ts, 900, 0.9);
        vignette(0.3 * Math.exp(-ts * 3));
      }
    }

    // ---------------------------------------------------------------- THE DROP
    function drop(b, env) {
      const a = b.age, t = env.t, F = env.face || DEFAULT_FACE;
      const m = made(b, (r) => ({ sp: sparks(r, 240, 500, 2300), cf: confetti(r, 170, 1.5), cf2: confetti(r, 70, 2.6) }));
      vignette(0.5 * Math.exp(-a * 2.4));
      beam(F.x, F.y, 60 + 300 * Math.exp(-a * 3) + 26 * Math.sin(a * 40), (1 - ss(0.8, 1.7, a)), t);
      add();
      for (const s0 of B.drop.strobe) { const ra = a - s0; if (ra > 0 && ra < 0.8) { ring(F.x, F.y, F.r * 0.5 + 1300 * outCubic(ra / 0.8), 16 * (1 - ra / 0.8) + 1, 0.85 * (1 - ra / 0.8), COL.crimson); ring(F.x, F.y, F.r * 0.3 + 900 * outCubic(ra / 0.8), 3, 0.7 * (1 - ra / 0.8), COL.hot); } }
      // eight hard rays out of the Mask (a festival's lamps swinging open)
      const rk = 1 - ss(0.25, 1.2, a);
      if (rk > 0) { ctx.save(); ctx.translate(F.x, F.y); for (let i = 0; i < 8; i++) { const an = i * TAU / 8 + a * 0.9 + 0.2; const g = ctx.createLinearGradient(0, 0, Math.cos(an) * 1500, Math.sin(an) * 1500); g.addColorStop(0, 'rgba(255,220,210,0.8)'); g.addColorStop(0.25, 'rgba(255,31,61,0.4)'); g.addColorStop(1, 'rgba(90,0,14,0)'); ctx.globalAlpha = rk * 0.75; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an - 0.035) * 1700, Math.sin(an - 0.035) * 1700); ctx.lineTo(Math.cos(an + 0.035) * 1700, Math.sin(an + 0.035) * 1700); ctx.closePath(); ctx.fill(); } ctx.restore(); }
      drawSparks(m.sp, F.x, F.y, a, 1500, 1);
      drawConfetti(m.cf, F.x, F.y + F.r * 0.4, a, B.drop.dur, 1);
      drawConfetti(m.cf2, F.x, F.y + F.r * 0.4, a - 0.34, B.drop.dur - 0.34, 1);
    }

    // ---------------------------------------------------------------- THE WORLD TRANSITIONS (the frame is fully covered from p 0.42 to 0.58: the world changes under it)
    const [C0, C1] = B.transition.cover;
    function iris(b, env) {
      const p = b.p, cx = env.face ? env.face.x : 540, cy = env.face ? env.face.y : 860, RM = 1300;
      const r = p < C0 ? RM * (1 - outCubic(p / C0)) : p > C1 ? RM * inCubic((p - C1) / (1 - C1)) : 0;
      over(); ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(cx, cy, Math.max(1, r), cx, cy, Math.max(2, r) + 520);
      g.addColorStop(0, '#3a0009'); g.addColorStop(0.12, '#1c0206'); g.addColorStop(1, COL.black);
      ctx.fillStyle = g; ctx.beginPath(); ctx.rect(0, 0, W, H); if (r > 0.5) ctx.arc(cx, cy, r, 0, TAU, true); ctx.fill('evenodd');
      if (r > 0.5) {
        // the blades' edges and the hot rim
        add(); ctx.save(); ctx.translate(cx, cy); ctx.rotate(p * 2.2);
        for (let i = 0; i < 8; i++) { const an = i * TAU / 8; ctx.globalAlpha = 0.5; ctx.strokeStyle = COL.deep; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(Math.cos(an) * r, Math.sin(an) * r); ctx.lineTo(Math.cos(an + 0.9) * (r + 700), Math.sin(an + 0.9) * (r + 700)); ctx.stroke(); }
        ctx.restore();
        ring(cx, cy, r + 6, 22, 0.55, COL.crimson); ring(cx, cy, r, 5, 1, COL.hot); ring(cx, cy, r + 26, 2, 0.6, COL.chrome);
        spr(SPR.crimson, cx, cy, r + 260, 0.25);
      } else { add(); const k = 1 - Math.abs((p - 0.5) / ((C1 - C0) / 2)); spr(SPR.hot, cx, cy, 30 + 120 * k, 0.9 * k); spr(SPR.crimson, cx, cy, 420 * k, 0.6 * k); }
    }
    function shards(r) {
      // a jittered grid cut into triangles: together they cover the frame (with overlap), apart they are chrome glass
      const nx = 5, ny = 8, gx = [], out = [];
      for (let j = 0; j <= ny; j++) { gx[j] = []; for (let i = 0; i <= nx; i++) gx[j][i] = [i * W / nx + (i && i < nx ? (r() - 0.5) * 120 : 0) + (i === 0 ? -30 : i === nx ? 30 : 0), j * H / ny + (j && j < ny ? (r() - 0.5) * 130 : 0) + (j === 0 ? -30 : j === ny ? 30 : 0)]; }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = gx[j][i], b2 = gx[j][i + 1], c = gx[j + 1][i + 1], d = gx[j + 1][i], flip = r() < 0.5;
        for (const tri of flip ? [[a, b2, c], [a, c, d]] : [[a, b2, d], [b2, c, d]]) {
          const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, dx = mx - W / 2, dy = my - H * 0.45, dl = Math.hypot(dx, dy) || 1;
          out.push({ tri: tri.map((q) => [q[0] - mx, q[1] - my]), mx, my, nx: dx / dl, ny: dy / dl, far: 900 + r() * 900, rot: (r() - 0.5) * 3.2, d: (dl / 1100) * 0.5 + r() * 0.12, tone: r(), ga: r() * Math.PI });
        }
      }
      return out;
    }
    function shatter(b) {
      const p = b.p, m = made(b, (r) => ({ sh: shards(r) }));
      const inP = clamp(p / C0, 0, 1), outP = clamp((p - C1) / (1 - C1), 0, 1);
      black(ss(0.7, 1, inP) * (1 - ss(0, 0.25, outP)));                    // the guarantee: the frame is whole while the world changes
      for (const s of m.sh) {
        // in: the far shards first; out: the middle bursts first
        const ki = 1 - outCubic(clamp((inP - (0.5 - s.d) * 0.55) / 0.45, 0, 1)), ko = inCubic(clamp((outP - s.d * 0.5) / 0.6, 0, 1));
        const k = p < 0.5 ? ki : ko;
        const x = s.mx + s.nx * s.far * k, y = s.my + s.ny * s.far * k + (p >= 0.5 ? 500 * ko * ko : 0), rot = s.rot * k;
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1 + k * 0.5, 1 + k * 0.5);
        over(); ctx.globalAlpha = 1;
        const g = ctx.createLinearGradient(Math.cos(s.ga) * -160, Math.sin(s.ga) * -160, Math.cos(s.ga) * 160, Math.sin(s.ga) * 160);
        const lo = 6 + Math.floor(s.tone * 14);
        g.addColorStop(0, 'rgb(' + (lo + 6) + ',' + (lo + 1) + ',' + lo + ')'); g.addColorStop(0.44, 'rgb(' + (lo + 22) + ',' + (lo + 8) + ',' + (lo + 6) + ')'); g.addColorStop(0.5, 'rgb(' + (lo + 150) + ',' + (lo + 120) + ',' + (lo + 110) + ')'); g.addColorStop(0.56, 'rgb(' + (lo + 16) + ',' + (lo + 5) + ',' + (lo + 4) + ')'); g.addColorStop(1, 'rgb(' + (lo + 4) + ',' + lo + ',' + lo + ')');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(s.tri[0][0], s.tri[0][1]); ctx.lineTo(s.tri[1][0], s.tri[1][1]); ctx.lineTo(s.tri[2][0], s.tri[2][1]); ctx.closePath(); ctx.fill();
        add(); ctx.strokeStyle = COL.crimson; ctx.globalAlpha = 0.3; ctx.lineWidth = 12; ctx.stroke(); ctx.globalAlpha = 0.55 + 0.45 * (1 - k); ctx.strokeStyle = k < 0.05 ? COL.hot : COL.crimson; ctx.lineWidth = k < 0.05 ? 3.5 : 2.5; ctx.stroke();
        ctx.restore();
      }
      // the lock: one white crack of light along every seam, then the crimson heat before it bursts
      const lk = 1 - Math.abs((p - 0.5) / 0.09);
      if (lk > 0) { add(); spr(SPR.hot, W / 2, H * 0.45, 500 * lk, 0.5 * lk); vignette(0.5 * lk); }
    }
    function streak(b, env) {
      const p = b.p, t = env.t, cx = env.face ? env.face.x : 540, cy = env.face ? env.face.y : 860;
      const m = made(b, (r) => { const l = []; for (let i = 0; i < 150; i++) l.push({ an: r() * TAU, r0: 60 + r() * 420, w: 1.5 + r() * 5, sp: 0.6 + r() * 0.8, hot: r() < 0.35, ph: r() }); return { l }; });
      const k = p < 0.5 ? clamp(p / C0, 0, 1) : clamp((1 - p) / (1 - C1), 0, 1), cover = ss(0.62, 1, k);
      // the flood: a deep crimson night, never a white frame (a transition is not a flash)
      over(); const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 1500);
      g.addColorStop(0, '#5a000e'); g.addColorStop(0.35, '#22030a'); g.addColorStop(1, COL.black);
      ctx.globalAlpha = cover; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      add(); ctx.lineCap = 'round';
      const len = 40 + 1900 * k * k, pull = p < 0.5 ? 1 : -1;
      for (const s of m.l) {
        const ph = (s.ph + t * s.sp * 1.4 * pull + 8) % 1, r0 = s.r0 * (0.3 + ph * 1.4), r1 = r0 + len * s.sp, cs = Math.cos(s.an), sn = Math.sin(s.an);
        const lg = ctx.createLinearGradient(cx + cs * r0, cy + sn * r0, cx + cs * r1, cy + sn * r1);
        lg.addColorStop(0, s.hot ? 'rgba(255,243,234,0)' : 'rgba(255,31,61,0)'); lg.addColorStop(0.3, s.hot ? 'rgba(255,243,234,0.95)' : 'rgba(255,60,80,0.9)'); lg.addColorStop(1, 'rgba(176,0,28,0)');
        ctx.globalAlpha = clamp(k * 1.3, 0, 1); ctx.strokeStyle = lg; ctx.lineWidth = s.w * (1 + k * 2.2); ctx.beginPath(); ctx.moveTo(cx + cs * r0, cy + sn * r0); ctx.lineTo(cx + cs * r1, cy + sn * r1); ctx.stroke();
      }
      spr(SPR.hot, cx, cy, 60 + 300 * k, 0.9 * k); spr(SPR.crimson, cx, cy, 300 + 700 * k, 0.5 * k);
    }
    function transition(b, env) { const k = b.payload.kind; if (k === 'iris') iris(b, env); else if (k === 'shatter') shatter(b, env); else streak(b, env); }

    // ---------------------------------------------------------------- NEXT SONG
    function next(b, env) {
      const N = B.next, a = b.age, t = env.t, exit = ss(N.out, N.dur, a), cx = 495, maxW = 800, y0 = 1050;
      const title = b.payload.title || '', name = b.payload.name || '';
      // the slash: a crimson blade across the lower third, then the plate the words sit on
      const sw = outExpo(a / 0.3), go = inCubic(exit);
      over(); ctx.save(); ctx.translate(W * 1.2 * go, 0);
      ctx.globalAlpha = 0.86 * (1 - exit); const pg = ctx.createLinearGradient(0, y0 - 80, 0, y0 + 390);
      pg.addColorStop(0, 'rgba(5,3,3,0)'); pg.addColorStop(0.18, 'rgba(5,3,3,0.92)'); pg.addColorStop(0.85, 'rgba(5,3,3,0.92)'); pg.addColorStop(1, 'rgba(5,3,3,0)');
      ctx.fillStyle = pg; ctx.fillRect(0, y0 - 80, W * sw, 470);
      ctx.globalAlpha = 1 - exit; ctx.fillStyle = COL.crimson; ctx.beginPath(); ctx.moveTo(0, y0 - 34); ctx.lineTo(W * sw, y0 - 34); ctx.lineTo(W * sw - 34, y0 - 16); ctx.lineTo(0, y0 - 16); ctx.closePath(); ctx.fill();
      add(); spr(SPR.hot, W * sw, y0 - 22, 60, (1 - ss(0.25, 0.6, a)));
      over();
      // NEXT UP (slams), the title (from the right), who sent it (from the left)
      const ks = a - 0.08; if (ks > 0) { const sc = 1 + 1.6 * (1 - outExpo(ks / 0.14)); ctx.save(); ctx.translate(SAFE.x0 + 30, y0 + 44); ctx.scale(sc, sc); ctx.font = '700 44px ' + FONT.label; ctx.globalAlpha = ss(0, 0.05, ks) * (1 - exit); let tw = 0; for (const c of Array.from(COPY.next)) tw += (ctx.measureText(c).width || 26) + 10; ctx.fillStyle = COL.crimson; ctx.beginPath(); ctx.moveTo(-22, -50); ctx.lineTo(tw + 34, -50); ctx.lineTo(tw + 12, 18); ctx.lineTo(-22, 18); ctx.closePath(); ctx.fill(); ctx.fillStyle = COL.black; spaced(COPY.next, 0, 0, 10, 'left'); ctx.restore(); }
      const ts = a - N.title; if (ts > 0 && title) {
        const lines = wrap(title, 124, maxW, FONT.display, 900), size = lines.size; let y = y0 + 74;
        lines.rows.forEach((row, i) => { const e = outExpo((ts - i * 0.08) / 0.34); y += size * 1.02; if (e > 0) chromeText(row, SAFE.x0 + 30 + (1 - e) * 1100, y, size, e, 'left'); });
        const ns = a - N.name; if (ns > 0 && name) { const e = outExpo(ns / 0.3); over(); ctx.globalAlpha = e; ctx.font = '700 38px ' + FONT.label; ctx.fillStyle = COL.chrome; ctx.textAlign = 'left'; const lab = COPY.sentBy + '  '; const lw = ctx.measureText(lab).width || 150; ctx.fillText(lab, SAFE.x0 + 30 - (1 - e) * 500, y + 70); ctx.font = '700 54px ' + FONT.label; fitKeep('@' + name.replace(/^@/, ''), 54, maxW - lw - 10, FONT.label, 700); ctx.fillStyle = COL.crimson; ctx.fillText('@' + name.replace(/^@/, ''), SAFE.x0 + 30 + lw - (1 - e) * 500, y + 70); }
      }
      ctx.restore();
      void t; void cx;
    }
    function fitKeep(str, size, maxW, family, weight) { return fit(str, size, maxW, family, weight); }
    /** a title on one line, or two when one would get too small */
    function wrap(str, size, maxW, family, weight) {
      ctx.font = weight + ' ' + size + 'px ' + family;
      const w = ctx.measureText(str).width || str.length * size * 0.6, words = str.split(' ');
      if (w <= maxW || words.length < 2) return { rows: [str], size: fit(str, size, maxW, family, weight) };
      let best = 1, bd = Infinity;
      for (let i = 1; i < words.length; i++) { const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
      const rows = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
      const s = Math.min(fit(rows[0], Math.min(size, 104), maxW, family, weight), fit(rows[1], Math.min(size, 104), maxW, family, weight));
      ctx.font = weight + ' ' + s + 'px ' + family;
      return { rows, size: s };
    }

    // ---------------------------------------------------------------- THE SCORE REVEAL
    function score(b, env) {
      const S = B.score, a = b.age, t = env.t, F = env.face || DEFAULT_FACE, tier = b.payload.tier, sc = b.payload.score;
      const exit = ss(S.out, S.dur, a), al = ss(0, 0.25, a) * (1 - exit), cx = 495, cy = 1110, landed = a >= S.land, la = a - S.land;
      const m = made(b, (r) => ({ sp: sparks(r, 200, 400, 2000), cf: confetti(r, 190, 1.7), puffs: Array.from({ length: 30 }, () => ({ x: (r() - 0.5) * 320, v: 120 + r() * 200, s: 110 + r() * 150, d: r() * 0.5, dr: (r() - 0.5) * 160 })), glints: Array.from({ length: 12 }, () => ({ x: (r() - 0.5) * 2.4, y: (r() - 0.5) * 2.6, d: r() * 0.9, s: 26 + r() * 40 })) }));
      // the plate
      over(); ctx.globalAlpha = 0.9 * al; const pg = ctx.createRadialGradient(cx, cy - 40, 60, cx, cy - 40, 470);
      pg.addColorStop(0, 'rgba(5,3,3,0.96)'); pg.addColorStop(0.62, 'rgba(5,3,3,0.9)'); pg.addColorStop(0.8, 'rgba(5,3,3,0.5)'); pg.addColorStop(1, 'rgba(5,3,3,0)');
      ctx.fillStyle = pg; ctx.fillRect(cx - 480, cy - 520, 960, 960);
      // the gauge: a ring that winds up with the drumroll and stops on the score
      const u = clamp(a / S.land, 0, 1), frac = landed ? sc / 10 : (0.5 + 0.5 * Math.sin(a * (5 + 16 * u))) * (0.35 + 0.65 * u), R = 258;
      add(); ctx.lineCap = 'round';
      ring(cx, cy - 40, R, 10, 0.25 * al, COL.blood);
      ctx.globalAlpha = al; ctx.strokeStyle = COL.crimson; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(cx, cy - 40, R, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(frac, 0.005, 1)); ctx.stroke();
      ctx.strokeStyle = COL.hot; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy - 40, R, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(frac, 0.005, 1)); ctx.stroke();
      const ea = -Math.PI / 2 + TAU * frac; spr(SPR.hot, cx + Math.cos(ea) * R, cy - 40 + Math.sin(ea) * R, 30, al);
      for (let i = 0; i < 40; i++) { const an = i * TAU / 40 - Math.PI / 2, on = i / 40 <= frac; ctx.globalAlpha = al * (on ? 0.9 : 0.25); ctx.strokeStyle = on ? COL.chrome : COL.steel; ctx.lineWidth = i % 4 ? 2 : 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * (R + 22), cy - 40 + Math.sin(an) * (R + 22)); ctx.lineTo(cx + Math.cos(an) * (R + (i % 4 ? 36 : 46)), cy - 40 + Math.sin(an) * (R + (i % 4 ? 36 : 46))); ctx.stroke(); }
      // the number: it shakes harder as the roll builds, then slams
      const shown = Seq.scoreShown(a, sc), jit = landed ? 0 : 2 + 9 * u, jx = Math.sin(t * 83) * jit, jy = Math.cos(t * 71) * jit;
      const slam = landed ? 1 + 0.9 * (1 - outExpo(la / 0.18)) : 1;
      over(); ctx.save(); ctx.translate(cx + jx, cy + 30 + jy); ctx.scale(slam, slam);
      ctx.font = '800 250px ' + FONT.num; chromeText(shown, 0, 0, 250, al);
      if (!landed) { add(); ctx.globalAlpha = 0.25 * al; ctx.fillStyle = COL.crimson; ctx.fillText(shown, 0, -14 - 8 * u); ctx.fillText(shown, 0, 14 + 8 * u); }
      ctx.restore();
      over(); ctx.font = '700 40px ' + FONT.label; ctx.fillStyle = COL.crimson; ctx.globalAlpha = al; spaced(COPY.score, cx, cy - 196, 14, 'center');
      ctx.font = '700 34px ' + FONT.num; ctx.fillStyle = COL.steel; ctx.textAlign = 'center'; ctx.fillText(COPY.outOf, cx, cy + 104);
      if (!landed) return;
      // it landed: the tier's word, and the Mask's own reaction round his head
      const word = COPY.tiers[tier] || '', ws = la - 0.15;
      if (tier !== 'low' && ws > 0) { const e = outBack(ws / 0.3); ctx.save(); ctx.translate(cx, cy + 318); ctx.scale(e, e); const size = fit(word, 60, 760, FONT.display, 900); chromeText(word, 0, 0, size, al * ss(0, 0.1, ws)); ctx.restore(); }
      if (tier === 'high') {
        add(); for (let i = 0; i < 3; i++) { const ra = la - i * 0.14; if (ra > 0 && ra < 0.9) ring(cx, cy - 40, R + 900 * outCubic(ra / 0.9), 12 * (1 - ra / 0.9) + 1, 0.8 * (1 - ra / 0.9), i ? COL.crimson : COL.hot); }
        drawSparks(m.sp, cx, cy - 40, la, 1300, 1);
        drawConfetti(m.cf, F.x, F.y + F.r * 0.5, la, 3.4, 1 - exit);
        // the jewels flare: four-point glints over the Mask
        add(); for (const g of m.glints) { const ga = la - g.d; if (ga < 0 || ga > 0.7) continue; const k = Math.sin(Math.PI * ga / 0.7), x = F.x + g.x * F.r, y = F.y + g.y * F.r, s = g.s * k; ctx.globalAlpha = 0.9 * k; ctx.fillStyle = COL.hot; ctx.fillRect(x - s * 2.6, y - 1.5, s * 5.2, 3); ctx.fillRect(x - 1.5, y - s * 1.7, 3, s * 3.4); spr(SPR.crimson, x, y, s * 1.8, 0.6 * k); spr(SPR.hot, x, y, s * 0.55, k); }
        vignette(0.35 * Math.exp(-la * 2));
      } else if (tier === 'low') {
        // the comedy landing: a big dark smoke burst off the Mask, embers that fizzle out, the stamp, and the "?!"
        over(); for (const p of m.puffs) { const pa = la - p.d * 0.25; if (pa < 0 || pa > 2.6) continue; const k = pa / 2.6, o = outCubic(Math.min(1, pa / 0.5)), fade = (1 - k) * ss(0, 0.08, pa);
          const x = F.x + p.x * 0.7 + p.dr * 2.6 * o, y = F.y - F.r * 0.55 - p.v * 1.5 * o - 90 * pa, sz = p.s * (0.7 + 1.0 * o + 0.6 * k);
          spr(SPR.ash, x, y, sz * 1.1, 0.34 * fade); spr(SPR.smoke, x, y, sz, 0.8 * fade); }
        add(); for (const p of m.sp) { const ea = la - 0.04; if (ea < 0 || ea >= p.life * 1.3 || !(p.s > 0)) continue; const dr = 1 - Math.exp(-ea * 2.2), f = 1 - ea / (p.life * 1.3), fl = 0.45 + 0.55 * Math.abs(Math.sin(ea * 31 + p.vx));
          spr(f > 0.55 ? SPR.ember : SPR.crimson, F.x + p.vx * 0.42 * dr / 2.2, F.y - F.r * 0.1 + p.vy * 0.42 * dr / 2.2 + 260 * ea * ea, p.s * (0.35 + 0.5 * f), al * f * fl); }
        const st = la - 0.1; if (st > 0) { const e = outExpo(st / 0.16), sc2 = 1 + 2.6 * (1 - e), sh = Math.exp(-st * 9) * 16, word2 = COPY.lowStamp || 'NEEDS WORK';
          over(); ctx.save(); ctx.translate(cx + Math.sin(st * 90) * sh, cy + 262 + Math.cos(st * 77) * sh); ctx.rotate(-0.09); ctx.scale(sc2, sc2); ctx.globalAlpha = (1 - exit) * ss(0, 0.05, st);
          const size = fit(word2, 104, 700, FONT.display, 900); ctx.font = '900 ' + size + 'px ' + FONT.display; const tw = Math.min(700, ctx.measureText(word2).width || word2.length * size * 0.62), bw = tw + 90, bh = size + 64;
          ctx.fillStyle = 'rgba(5,3,3,0.88)'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh); ctx.strokeStyle = COL.crimson; ctx.lineWidth = 10; ctx.strokeRect(-bw / 2, -bh / 2, bw, bh); ctx.lineWidth = 3; ctx.strokeRect(-bw / 2 + 16, -bh / 2 + 16, bw - 32, bh - 32);
          ctx.fillStyle = COL.crimson; ctx.textAlign = 'center'; ctx.fillText(word2, 0, size * 0.36);
          ctx.restore(); if (st < 0.5) { add(); ring(cx, cy + 262, 200 + 700 * outCubic(st / 0.5), 10 * (1 - st / 0.5) + 1, 0.6 * (1 - st / 0.5), COL.crimson); } }
        const qs = la - 0.2; if (qs > 0) { const e = outBack(qs / 0.35), wob = Math.sin(qs * 9) * 0.12 * Math.exp(-qs * 1.4); ctx.save(); ctx.translate(Math.min(SAFE.x1 - 150, F.x + F.r * 1.05), Math.max(SAFE.y0 + 220, F.y - F.r * 0.95)); ctx.rotate(0.2 + wob); ctx.scale(e, e); ctx.font = '900 230px ' + FONT.display; chromeText(word, 0, 0, 230, (1 - exit) * ss(0, 0.08, qs)); ctx.restore(); }
      } else { add(); const ra = la; if (ra < 0.8) ring(cx, cy - 40, R + 500 * outCubic(ra / 0.8), 8 * (1 - ra / 0.8) + 1, 0.7 * (1 - ra / 0.8), COL.chrome); }
    }

    // ---------------------------------------------------------------- CLIP THAT
    function clip(b) {
      const a = b.age, D = B.clip.dur, al = ss(0, 0.06, a) * (1 - ss(D - 0.5, D, a)), e = outBack(a / 0.22);
      // the shutter: four corner brackets snap in at the safe zone's corners
      over(); const br = 1 - ss(0.5, 1.0, a), L = 90, off = 40 * (1 - outExpo(a / 0.2));
      ctx.globalAlpha = br; ctx.strokeStyle = COL.hot; ctx.lineWidth = 7; ctx.lineCap = 'square';
      for (const [x, y, sx, sy] of [[SAFE.x0 - off, SAFE.y0 - off, 1, 1], [SAFE.x1 + off, SAFE.y0 - off, -1, 1], [SAFE.x0 - off, SAFE.y1 + off, 1, -1], [SAFE.x1 + off, SAFE.y1 + off, -1, -1]]) { ctx.beginPath(); ctx.moveTo(x + sx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * L); ctx.stroke(); }
      // the badge (top right of the safe zone): a rec dot and the word
      const bx = SAFE.x1 - 150, by = SAFE.y0 + 70;
      ctx.save(); ctx.translate(bx, by); ctx.scale(e, e); ctx.globalAlpha = al;
      ctx.fillStyle = COL.crimson; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-140, -44, 280, 88, 16); else ctx.rect(-140, -44, 280, 88); ctx.fill();
      ctx.strokeStyle = COL.hot; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = COL.hot; ctx.beginPath(); ctx.arc(-92, 0, 17 * (0.75 + 0.25 * Math.sin(a * 14)), 0, TAU); ctx.fill();
      ctx.font = '800 62px ' + FONT.num; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = COL.hot; ctx.fillText(COPY.clip, -58, 4);
      ctx.restore(); ctx.textBaseline = 'alphabetic';
      add(); spr(SPR.hot, bx, by, 260 * (1 - ss(0, 0.4, a)), 0.6 * (1 - ss(0, 0.4, a)));
    }

    // ---------------------------------------------------------------- THE OUTRO
    function outro(b, env) {
      const O = B.outro, a = b.age, t = env.t, cx = 495;
      black(0.74 * ss(0, O.dim, a));
      const fade = 1 - ss(O.implode - 0.9, O.implode + 0.2, a);
      // THANK YOU
      const ts = a - O.thanks;
      if (ts > 0 && fade > 0) {
        const sc = 1 + 2.2 * (1 - outExpo(ts / 0.16)); let y = 420;
        ctx.save(); ctx.translate(cx, 560); ctx.scale(sc, sc); ctx.translate(-cx, -560);
        for (const line of COPY.thanks) { const size = fit(line, 170, 800, FONT.display, 900); y += size * 0.98; chromeText(line, cx, y, size, fade * ss(0, 0.05, ts)); }
        over(); ctx.font = '700 40px ' + FONT.label; ctx.fillStyle = COL.crimson; ctx.globalAlpha = fade * ss(0.3, 0.6, ts); spaced(COPY.thanksSub, cx, y + 70, 12, 'center');
        ctx.restore();
      }
      // the top supporters (or the goodbye line)
      const gs = a - O.gifters, list = (env.gifters || []).slice(0, 3);
      if (gs > 0 && fade > 0) {
        over(); ctx.font = '700 34px ' + FONT.label; ctx.fillStyle = COL.steel; ctx.globalAlpha = fade * ss(0, 0.3, gs);
        if (list.length) {
          spaced(COPY.gifters, cx, 930, 10, 'center');
          list.forEach((g, i) => {
            const e = outExpo((gs - 0.25 - i * 0.35) / 0.4); if (e <= 0) return;
            const y = 1030 + i * 112, x0 = SAFE.x0 + 70 + (i % 2 ? 1 : -1) * (1 - e) * 900;
            over(); ctx.globalAlpha = fade * e * 0.9; ctx.fillStyle = 'rgba(5,3,3,0.8)'; ctx.fillRect(x0, y - 66, 730, 92); ctx.fillStyle = COL.crimson; ctx.fillRect(x0, y - 66, 8, 92);
            ctx.font = '800 72px ' + FONT.num; ctx.fillStyle = COL.crimson; ctx.textAlign = 'left'; ctx.globalAlpha = fade * e; ctx.fillText(String(i + 1), x0 + 30, y);
            const nm = '@' + String(g.name).replace(/^@/, ''); const size = fit(nm, 58, 520, FONT.label, 700); chromeText(nm, x0 + 110, y - 4, size, fade * e, 'left');
          });
        } else { const e = outExpo((gs - 0.3) / 0.5); const size = fit(COPY.bye, 62, 800, FONT.display, 900); chromeText(COPY.bye, cx, 1060, size, fade * e); }
      }
      // the atom comes, collapses, and takes the light with it
      const as = a - O.atom;
      if (as > 0 && a < O.implode + 0.5) {
        const q = ss(O.collapse, O.implode, a), k = ss(0, 0.6, as) * (a < O.implode ? 1 : 1 - ss(O.implode, O.implode + 0.3, a));
        atom(540, 1500, 170, t * (1 + 3 * q), k, q * q);
        const ia = a - O.implode; if (ia > 0 && ia < 0.5) { add(); spr(SPR.hot, 540, 1300, 30 + 700 * (1 - ia / 0.5) * (ia < 0.08 ? ia / 0.08 : 1), 1 - ia / 0.5); ring(540, 1300, 900 * outCubic(ia / 0.5), 6, 0.8 * (1 - ia / 0.5), COL.crimson); }
      }
      black(ss(O.implode + 0.1, O.black, a));
    }

    const DRAW = { opener, drop, transition, next, score, clip, outro };
    const ORDER = { transition: 0, outro: 1, opener: 1, next: 2, score: 2, drop: 3, clip: 4 };

    return {
      W, H, SAFE,
      /** a full-frame flash that was allowed (the page asked the flash ledger): k = how strong (1 = the drop's) */
      flash(t, k) { flashes.push({ t, k: clamp(k === undefined ? 1 : k, 0.1, 1) }); if (flashes.length > 6) flashes.shift(); },
      /** one frame. live = the director's list; env = { t, face, gifters } -> true when something was drawn */
      draw(live, env) {
        const t0 = root.performance && root.performance.now ? root.performance.now() : 0;
        env = env || { t: 0 };
        const cw = canvas.width, ch = canvas.height;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; over(); ctx.clearRect(0, 0, cw, ch);
        const ids = new Set(); let drew = false;
        if (live && live.length) {
          ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
          for (const b of live.slice().sort((x, y) => (ORDER[x.kind] || 0) - (ORDER[y.kind] || 0))) { ids.add(b.kind + ':' + b.id); const f = DRAW[b.kind]; if (!f) continue; ctx.save(); try { f(b, env); drew = true; } finally { ctx.restore(); ctx.globalAlpha = 1; over(); } }
        }
        for (const k of cache.keys()) if (!ids.has(k)) cache.delete(k);
        // the flashes: warm white, 160 ms, on top of everything
        ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
        for (let i = flashes.length - 1; i >= 0; i--) { const age = env.t - flashes[i].t; if (age > 0.16 || age < -0.5) { flashes.splice(i, 1); continue; } if (age < 0) continue; over(); ctx.globalAlpha = 0.82 * flashes[i].k * (1 - age / 0.16); ctx.fillStyle = COL.hot; ctx.fillRect(0, 0, W, H); drew = true; }
        ctx.globalAlpha = 1; over();
        if (t0) { frames++; ms += ((root.performance.now() - t0) - ms) * 0.08; }
        return drew;
      },
      stats: () => ({ frames, ms: Math.round(ms * 100) / 100, cached: cache.size }),
    };
  }
  return { create, W, H, SAFE, COL, FONT, DEFAULT_FACE };
});
