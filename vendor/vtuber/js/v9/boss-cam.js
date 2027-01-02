// V9 BOSS FIGHT ON HIS REAL FACE: what the fight LOOKS like in camera mode (V9-BOSS-FACE.md items 1, 3, 4).
// The V8 fight is drawn by the Mask (mask-v8.js) on the Mask's own face. In camera mode there is no Mask: his real
// camera is the picture. This file draws the same fight (the same engine state, js/v8/boss-engine.js) on the see-through
// effects layer of camera mode (mask/mask-cam.js), as one of its hooks, round and at his TRACKED REAL FACE:
//   the two health bars above his head, the missiles with the viewers' pictures, hits that crack the air ROUND his head,
//   his face's own moves (shield, shockwave, eat ...), his HANDS (the swat, the palm blast, the face laser from his
//   eyes), the intro and the ending with the top 3.
// Pure UMD. Nothing here asks for gifts: the only call to action is the engine's own prompt.
//
//   const bc = VTBossCam.create({ avatarOf });         avatarOf(viewer) -> something a 2D canvas can draw, or null
//   bc.attach(cam)                                     once: cam = mask.camera() (it hangs itself on cam.hooks)
//   bc.state(bs)                                       every drawn frame, BEFORE the Mask draws: the director's fight state (or null)
//   bc.hands(r)                                        the hands adapter's result of this frame (js/v9/boss-hands.js) or null
//   bc.missiles()                                      where the missiles in the air are on the page: [{ id, x, y, r }] (for the swat)
//   bc.takeCues()                                      the sounds of what just happened: [{ t, kind, size, dur }] (mask-sfx.js plays them)
//   bc.stats()                                         { ms, drawn, sprites (light pictures made so far), made }
//
// THE RULES OF THE LOOK (the same ones camera mode has, and V9-BOSS-FACE.md item 4):
//   * black / crimson / chrome / white-hot. No purple, no blue.
//   * his face is never covered: bars sit ABOVE his head, cracks and auras run ROUND it. What lands ON the face is a
//     flash of at most 5 frames (never more than 60 % of white) and sparks that fly off; nothing older than 0.35 s is
//     drawn over his eyes or his mouth (mask-cam's own steering: `safe` for the place of a hit, `clearK` for the rest).
//   * no full-frame flash, ever: the biggest moment is a ring round his head and a thin light on the picture's edge.
//   * every word stays inside the part TikTok leaves free (x 60 - 930, y 200 - 1436 of 1080 x 1920).
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTBossCam = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const LINGER = 0.35, FLASH = 0.16, LASER = 0.32, HYPER = 0.55, TAU = Math.PI * 2;
  const HYPER_FX = 2.6;      // DEC 10, the beam's second look (js/v9/hyper-fx.js): long enough to see the braid wind and the hoops run (it was 1.4, the Mask's own beam's time); HYPER = the old 2D drawing's
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const css = (c, a = 1) => 'rgba(' + Math.round(255 * clamp(c[0])) + ',' + Math.round(255 * clamp(c[1])) + ',' + Math.round(255 * clamp(c[2])) + ',' + clamp(a).toFixed(3) + ')';
  const CRIMSON = [1.0, 0.16, 0.10], DEEP = [0.91, 0.07, 0.13], CHROME = [0.90, 0.88, 0.85], WHITE = [1.0, 0.96, 0.9], GOLD = [1.0, 0.66, 0.2], INK = [0.05, 0.03, 0.025];
  const FONT = 'Bahnschrift, "Segoe UI", Arial, sans-serif';
  const SAFE = Object.freeze({ x0: 60, x1: 930, y0: 200, y1: 1436, cx: 495 });
  const KIND_COL = { tap: CRIMSON, heavy: GOLD, swarm: CHROME };
  const spriteKey = (col) => (col[0] * 15 | 0) + ',' + (col[1] * 15 | 0) + ',' + (col[2] * 15 | 0);
  /** (look round 3) every light picture a fight can ask for: the house colours and every step between them that the charge
   *  (crimson -> white-hot), the beam (crimson -> gold), the cracks, the gloves and the flares mix. Each is made once, in the fight's
   *  intro, a few a frame and unseen, so no frame of the charge or the beam stops to make one (that was round 2's 80 ms frame). */
  const WARM_COLS = (() => { const out = [], keys = new Set(), add = (c) => { const k = spriteKey(c); if (!keys.has(k)) { keys.add(k); out.push(c); } }; for (const c of [CRIMSON, GOLD, WHITE, DEEP, CHROME]) add(c); for (let i = 0; i <= 120; i++) { const q = i / 120; add(mix(CRIMSON, WHITE, q)); add(mix(CRIMSON, GOLD, q)); add(mix(GOLD, WHITE, q)); add(mix(DEEP, WHITE, q)); } return out; })();

  let live = null;      // the newest layer: there is one Face Cam on the page
  function create({ avatarOf = null, trace = false, gl = true, parallelOnly = false } = {}) {
    let cam = null, B = null, HN = null, ms = 0, drawn = 0, lastT = null, made = 0;
    // DEC 9: the plasma of the hyper beam's new look (a small WebGL picture laid into this layer); null where there is no WebGL: the old drawing
    let FXL;
    const fxl = () => { if (FXL === undefined) { try { FXL = gl && root.VTHyperFx && root.document ? root.VTHyperFx.create({parallelOnly}) : null; } catch (e) { FXL = null; } } return FXL; };
    const ops = [], cues = [], sprites = new Map();
    const seen = new Map();          // missile id -> { x, y, vx, vy, state, at, col, u, back }
    const fx = [];                   // one-shot effects: { kind, t0, x, y, ... }
    const pops = [];                 // short words: { t0, text, x, y, col }
    const st = { warm: 0, vol: new Map(), hyOn: false, hyT: 0, place: 0, bar: null, pts: [], cracks: [], crackN: 0, stage: 'whole', phase: 'idle', launchAt: -9, blast: null, laserAt: -9, laserPow: 1, chargeOn: false, endAt: null, endW: null, shards: null, evT: -1e9, kick: 0 };
    let ctx = null, A = null, K = 1, T = 0;
    // DEC 9 INT, FINE CONTROLS in camera mode (js/v9/fx-tune.js, the board's sliders; the Mask's own drawing reads them in mask/mask-v8.js):
    // the swat, the palm blast, the face laser, the mouth missiles and the hyper beam drawn here take their strength (how bright),
    // size, speed and colour too. Not loaded, or a slider never moved = FX0 = today's look exactly (tagT stays null: no tuned path runs).
    const FX0 = Object.freeze({ strength: 1, size: 1, speed: 1, colour: '', rgb: null, def: true });
    const fxT = (id) => (root.VTFxTune && typeof root.VTFxTune.get === 'function' ? root.VTFxTune.get(id) : FX0);
    const fxCol = (FT, col) => (FT.rgb ? root.VTFxTune.tint(FT, col) : col);
    const TAG_FX = { swat: 'swat', blast: 'blast', laser: 'laser', volley: 'missiles', 'hyper-beam': 'hyper', 'hyper-charge': 'hyper', 'hyper-arc': 'hyper', 'hyper-ring': 'hyper', 'hyper-ready': 'hyper', 'hyper-ember': 'hyper' };
    let tagT = null;                 // a light's tag -> its effect's tune, only for the effects a slider moved (null = all at today's look)
    function fxTunes() { tagT = null; if (!root.VTFxTune) return; for (const tag in TAG_FX) { const FT = fxT(TAG_FX[tag]); if (!FT.def) (tagT || (tagT = {}))[tag] = FT; } }

    const cue = (t, kind, size = 1, dur = 0) => { cues.push({ t, kind, size, dur }); if (cues.length > 160) cues.splice(0, 80); };
    function sprite(col) {
      const key = spriteKey(col);
      let s = sprites.get(key); if (s) return s;
      made++;
      const doc = root.document;
      if (doc && doc.createElement) {
        s = doc.createElement('canvas'); s.width = s.height = 64;
        const g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32), c = (m, a) => 'rgba(' + Math.round(255 * Math.min(1, col[0] * m + (1 - m))) + ',' + Math.round(255 * Math.min(1, col[1] * m + (1 - m))) + ',' + Math.round(255 * Math.min(1, col[2] * m + (1 - m))) + ',' + a + ')';
        gr.addColorStop(0, c(0.15, 1)); gr.addColorStop(0.14, c(0.55, 0.95)); gr.addColorStop(0.34, c(1, 0.42)); gr.addColorStop(0.62, c(1, 0.12)); gr.addColorStop(1, c(1, 0));
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      } else s = { col };
      sprites.set(key, s); return s;
    }
    // ---- the two things every LIGHT is drawn with (additive). age = how long this light has been there.
    function spr(x, y, r, col, a, age, tag) {
      if (tagT && tagT[tag]) { const FT = tagT[tag]; r *= FT.size; a *= FT.strength; col = fxCol(FT, col); }      // (fine controls)
      if (age > LINGER) a *= A.clearK(x, y);
      if (a < 0.012 || r < 0.3) return;
      if (trace) ops.push({ k: 's', x, y, r, a: Math.min(1, a), age, tag });
      drawn++;
      ctx.globalAlpha = Math.min(1, a); ctx.drawImage(sprite(col), x - r, y - r, 2 * r, 2 * r);
    }
    function line(pts, col, a, w, age, tag, closed) {
      if (pts.length < 2) return;
      if (tagT && tagT[tag]) { const FT = tagT[tag]; w *= FT.size; a *= FT.strength; col = fxCol(FT, col); }      // (fine controls)
      if (age > LINGER) { let k = 1; for (const p of pts) k = Math.min(k, A.clearK(p[0], p[1])); a *= k; }
      if (a < 0.012) return;
      if (trace) ops.push({ k: 'l', pts, a: Math.min(1, a), w, age, tag });
      drawn++;
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      if (closed) ctx.closePath();
      ctx.lineWidth = w * 3.2; ctx.strokeStyle = css(col, a * 0.22); ctx.stroke();
      ctx.lineWidth = w; ctx.strokeStyle = css(mix(col, WHITE, 0.45), a); ctx.stroke();
    }
    const lights = () => { ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowBlur = 0; };
    const ink = () => { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; };
    /** a point on the oval round his head (r = 1: the head's own outline), as the camera sees it */
    const rim = (ang, r) => A.proj([A.HC[0] + Math.cos(ang) * 1.2 * r, A.HC[1] + Math.sin(ang) * 1.55 * r, 0]);
    const around = (r, n = 52, a0 = 0, a1 = TAU) => { const pts = []; for (let i = 0; i <= n; i++) pts.push(rim(a0 + (a1 - a0) * i / n, r)); return pts; };
    const circle = (x, y, r, n = 36) => { const pts = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return pts; };

    // ---- words and plates (never additive: they must read)
    function text(s, x, y, { w = '700', size = 32, col = '#fff', align = 'left', track = 0, glow = null, stroke = 0, a = 1, fit = 0, tag = 'text', at = null } = {}) {
      if (a <= 0.01) return 0;
      const f = (sz) => { ctx.font = w + ' ' + Math.round(sz * K * 10) / 10 + 'px ' + FONT; };
      f(size); try { ctx.letterSpacing = (track * K) + 'px'; } catch (e) { /* no tracking */ }
      let tw = ctx.measureText(s).width;
      if (fit && tw > fit * K) { size = Math.max(12, Math.floor(size * fit * K / tw)); f(size); tw = ctx.measureText(s).width; }
      if (trace) ops.push({ k: 't', x: at ? at[0] : x, y: at ? at[1] : y, w: tw, size: size * K, a, tag, text: s, align });      // (at: where it is on the page when the caller has moved the origin)
      drawn++;
      ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = clamp(a);
      if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = stroke * K; ctx.strokeStyle = 'rgba(8,4,3,0.88)'; ctx.strokeText(s, x, y); }
      if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 18 * K; }
      ctx.fillStyle = col; ctx.fillText(s, x, y); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      try { ctx.letterSpacing = '0px'; } catch (e) { /* no tracking */ }
      return tw;
    }
    /** a slanted bar: a dark track, the fill, the white ghost of what was just lost, ticks, a chrome edge */
    function bar(x0, y0, w, h, v, shown, col, { hit = 0, heal = 0, marks = [], a = 1 } = {}) {
      const sl = h * 0.36;
      const para = (xa, xb, inset) => { ctx.beginPath(); ctx.moveTo(xa + sl + inset, y0 + inset); ctx.lineTo(xb + sl - inset, y0 + inset); ctx.lineTo(xb - inset, y0 + h - inset); ctx.lineTo(xa + inset, y0 + h - inset); ctx.closePath(); };
      if (trace) ops.push({ k: 'b', x: x0, y: y0, w: w + sl, h, a, v: shown, tag: 'bar' });
      drawn++;
      ctx.save(); ctx.globalAlpha = a;
      para(x0, x0 + w, 0); ctx.fillStyle = 'rgba(12,7,6,0.86)'; ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 12 * K; ctx.fill(); ctx.shadowBlur = 0;
      ctx.save(); para(x0, x0 + w, 3 * K); ctx.clip();
      const gx = (q) => x0 + w * q;
      if (shown > v + 0.002) { ctx.fillStyle = 'rgba(255,244,230,0.88)'; ctx.fillRect(gx(v) - sl, y0, gx(shown) - gx(v) + sl * 2, h); }
      if (v > 0.001) {
        const g = ctx.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, css(mix(col, [1, 1, 1], 0.42))); g.addColorStop(0.45, css(col)); g.addColorStop(1, css(mix(col, [0, 0, 0], 0.5)));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0 - sl, y0); ctx.lineTo(gx(v) + sl, y0); ctx.lineTo(gx(v), y0 + h); ctx.lineTo(x0 - sl, y0 + h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x0 - sl, y0 + 3 * K, gx(v) - x0 + sl * 2, h * 0.24);
        ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.moveTo(gx(v) + sl - 1.5 * K, y0); ctx.lineTo(gx(v) + sl + 1.5 * K, y0); ctx.lineTo(gx(v) + 1.5 * K, y0 + h); ctx.lineTo(gx(v) - 1.5 * K, y0 + h); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.lineWidth = 1.5 * K;
      for (let i = 1; i < 4; i++) { const px = gx(i / 4); ctx.beginPath(); ctx.moveTo(px + sl, y0); ctx.lineTo(px, y0 + h); ctx.stroke(); }
      if (hit > 0.01) { ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * hit).toFixed(3) + ')'; ctx.fillRect(x0 - sl, y0, w + sl * 3, h); }
      if (heal > 0.01) { ctx.fillStyle = 'rgba(255,214,120,' + (0.4 * heal).toFixed(3) + ')'; ctx.fillRect(x0 - sl, y0, w + sl * 3, h); }
      ctx.restore();
      const gb = ctx.createLinearGradient(0, y0, 0, y0 + h); gb.addColorStop(0, 'rgba(255,255,255,0.96)'); gb.addColorStop(0.5, 'rgba(196,188,182,0.92)'); gb.addColorStop(1, 'rgba(112,104,100,0.92)');
      para(x0, x0 + w, 0); ctx.lineWidth = 2 * K; ctx.strokeStyle = gb; if (hit > 0.01) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 18 * K * hit; } ctx.stroke(); ctx.shadowBlur = 0;
      for (const m of marks) { const px = gx(m) + sl; ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.moveTo(px - 6 * K, y0 - 9 * K); ctx.lineTo(px + 6 * K, y0 - 9 * K); ctx.lineTo(px, y0 - 1 * K); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    function disc(img, cx, cy, r, ring, a = 1, name = '') {
      if (a <= 0.01) return;
      drawn++;
      ctx.save(); ctx.globalAlpha = clamp(a);
      ctx.beginPath(); ctx.arc(cx, cy, r + 2 * K, 0, TAU); ctx.fillStyle = 'rgba(10,6,5,0.92)'; ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
      if (img) { try { ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2); } catch (e) { img = null; } }
      if (!img) { ctx.fillStyle = '#2a1512'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); ctx.fillStyle = 'rgba(255,240,230,0.92)'; ctx.font = '700 ' + Math.round(r * 1.1) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(name || '?').replace(/^@/, '').charAt(0).toUpperCase(), cx, cy + r * 0.06); }
      ctx.restore();
      ctx.lineWidth = Math.max(1.5, 2.5 * K); ctx.strokeStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, r + 1 * K, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    const stand = new WeakSet();
    /** a real picture of the viewer, not the letter that stands in for one */
    /** 1 beside his head, 0 on it: a gift goes out as it arrives, it never lies on his face */
    const offFace = (p) => ss(1.12, 1.3, Math.hypot((p[0] - A.x) / A.rx, (p[1] - A.y) / A.ry));
    const hasPic = (img) => !!img && !stand.has(img);
    /** no picture: what was thrown. A gift with a gold bow, or a heart for the taps */
    function token(cx, cy, r, kind, ring, a) {
      if (a <= 0.01) return; drawn++;
      ctx.save(); ctx.globalAlpha = clamp(a); ctx.translate(cx, cy);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = '#1a070b'; ctx.fill(); ctx.lineWidth = Math.max(1.5, 2.5 * K); ctx.strokeStyle = ring; ctx.stroke();
      const q = r * 0.62;
      if (kind === 'tap') {
        ctx.beginPath(); ctx.moveTo(0, q); ctx.bezierCurveTo(-q * 1.9, -q * 0.25, -q * 0.75, -q * 1.45, 0, -q * 0.45); ctx.bezierCurveTo(q * 0.75, -q * 1.45, q * 1.9, -q * 0.25, 0, q); ctx.fillStyle = '#f0304a'; ctx.fill();
      } else {
        ctx.fillStyle = '#c9142f'; ctx.fillRect(-q * 0.85, -q * 0.15, q * 1.7, q * 1.05); ctx.fillStyle = '#ef3550'; ctx.fillRect(-q, -q * 0.5, q * 2, q * 0.42);
        ctx.fillStyle = '#ffd27a'; ctx.fillRect(-q * 0.15, -q * 0.5, q * 0.3, q * 1.4);
        ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = q * 0.2; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * q * 0.36, -q * 0.78, q * 0.34, q * 0.2, s * 0.5, 0, TAU); ctx.stroke(); }
      }
      ctx.restore();
    }
    /** a viewer with no picture (yet): a warm two-tone disc with the first letter of the name, in the house colours (never a purple or a blue one) */
    const phs = new Map();
    function warmPh(name) {
      const key = String(name || '?'); if (phs.has(key)) return phs.get(key);
      const doc = root.document; if (!doc || !doc.createElement) return null;
      const c = doc.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
      let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
      const tone = [['#e01f3d', '#5a0c18'], ['#ff7a2a', '#6b2408'], ['#ffb23a', '#7a4a08'], ['#d8d2cc', '#4a4440'], ['#b3122c', '#2a0a0e'], ['#f25a3c', '#58160c']][h % 6];
      const g = x.createLinearGradient(0, 0, 96, 96); g.addColorStop(0, tone[0]); g.addColorStop(1, tone[1]); x.fillStyle = g; x.fillRect(0, 0, 96, 96);
      x.fillStyle = 'rgba(255,255,255,0.14)'; x.beginPath(); x.arc(48, 112, 46, 0, TAU); x.fill();
      x.fillStyle = 'rgba(255,250,244,0.96)'; x.font = '700 50px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(key.replace(/^@/, '').charAt(0).toUpperCase() || '?', 48, 52);
      phs.set(key, c); stand.add(c); if (phs.size > 300) phs.delete(phs.keys().next().value); return c;
    }
    const picOf = (v) => { if (!v) return null; let p = null; try { p = avatarOf ? avatarOf(v) : v.avatar && typeof v.avatar === 'object' ? v.avatar : null; } catch (e) { p = null; } return p || warmPh(v.name); };
    function pop(t0, textS, x, y, col) {
      // a word never sits on his eyes or mouth: it is moved up out of them
      for (let i = 0; i < 6 && A && A.clearK(x, y) < 1; i++) y -= A.unit * 0.35;
      pops.push({ t0, text: textS, x: clamp(x, (SAFE.x0 + 90) * K, (SAFE.x1 - 90) * K), y: clamp(y, (SAFE.y0 + 140) * K, (SAFE.y1 - 30) * K), col });      // (it rises 46 px while it shows: it must still be inside the free part at the top) if (pops.length > 8) pops.shift();
    }

    // ---- where a missile is on the page: from the picture's edge it came in from, in an arc, to the (steered) spot on his face
    function pathOf(m) {
      const W = A.W, H = A.H, tg = A.proj(A.safe(m.target)), top = m.start[1] > 3.55, side = (m.start[0] < 0 ? -1 : 1) * A.sx;
      const s0 = top ? [W / 2 + clamp(m.start[0] / 2, -1, 1) * 0.45 * W, -0.06 * H] : [side < 0 ? -0.08 * W : 1.08 * W, clamp(tg[1] - (m.start[1] - 0.6) * 0.20 * H, 0.04 * H, 0.9 * H)];
      const c0 = [(s0[0] + tg[0]) / 2, Math.min(s0[1], tg[1]) - (0.06 + 0.16 * m.seed) * H];
      return (u) => { const e = Math.pow(clamp(u), 1.55), a = (1 - e) * (1 - e), b = 2 * e * (1 - e), c = e * e; return [a * s0[0] + b * c0[0] + c * tg[0], a * s0[1] + b * c0[1] + c * tg[1], e]; };
    }

    // ---- what happened since the last frame: sounds, one-shot effects, words
    function events(t) {
      for (const e of B.events || []) {
        if (e.t <= st.evT && e.t !== undefined) continue;
        const duck = 1;
        if (e.type === 'fight-intro') { st.warm = 2; st.warmQ = WARM_COLS.slice(); st.ghost = 1; cue(t, 'rise', 1.0, 1.1); st.cracks = []; st.crackN = 0; st.shards = null; st.endAt = null; pops.length = 0; fx.length = 0; }
        else if (e.type === 'fight-start') { cue(t, 'boom', 0.9); cue(t, 'ping', 0.9); fx.push({ kind: 'ring', t0: t, col: CRIMSON, r0: 1.1, r1: 3.6, life: 0.7 }); }
        else if (e.type === 'missile-launch') { if (t - st.launchAt > 0.3) { st.launchAt = t; cue(t, 'whoosh', e.kind === 'heavy' ? 1.0 : 0.45, 0.8); } }
        else if (e.type === 'missile-hit') { cue(t, e.damage > 0.03 ? 'boom' : 'bang', clamp(0.6 + e.damage * 20, 0.6, 1.6) * duck); st.kick = Math.min(1, st.kick + 0.5); }
        else if (e.type === 'ate') { cue(t, 'chomp', 0.9); const p = A.proj([0, -1.75, 0.3]); pop(t, 'ATE @' + (e.viewer ? e.viewer.name : ''), p[0], p[1] + A.unit * 0.3, GOLD); }
        else if (e.type === 'blocked') cue(t, 'ping', 0.8);
        else if (e.type === 'lasered') cue(t, 'bang', 0.5);
        else if (e.type === 'scream') { cue(t, 'scream', 1.1, 0.8); fx.push({ kind: 'ring', t0: t, col: WHITE, r0: 1.1, r1: 6, life: 0.6 }); }
        else if (e.type === 'shockwave') { cue(t, 'boom', 1.0); fx.push({ kind: 'ring', t0: t, col: CHROME, r0: 1.1, r1: 5.5, life: 0.7 }); }
        else if (e.type === 'swatted') { cue(t, 'swat', e.back ? 1.4 : 1.0); }
        else if (e.type === 'special') {
          if (e.name === 'blast') { cue(t, 'boom', 1.3); cue(t, 'whoosh', 1.2, 0.5); const h = HN && HN.hands && HN.hands.length ? HN.hands.slice().sort((a, b) => (b.pose === 'open') - (a.pose === 'open'))[0] : null, o = h ? [h.x, h.y] : A.proj([0, -2.6, 0.6]); st.blast = { t0: t, x: o[0], y: o[1] }; pop(t, 'PALM BLAST', o[0], o[1] - A.unit * 0.9, WHITE); }
          else if (e.name === 'laser') { st.laserAt = t; st.laserPow = e.power || 1; cue(t, 'laser', 1.6, 0.5); cue(t + 0.05, 'boom', 1.1); const p = beside(); pop(t, 'FACE LASER', p[0], p[1], CRIMSON); }
          else if (e.name === 'mouth') { /* the volley's own sounds are made where it is drawn */ }
          else if (e.name === 'hyper') { cue(t, 'hyper', 1.3 + 0.9 * (e.power || 1), 0.9); cue(t, 'boom', 1.2 + 1.0 * (e.power || 1)); st.kick = 1; const p = beside(); pop(t, 'HYPER BEAM', p[0], p[1], WHITE); for (let i = 0; i < 2; i++) fx.push({ kind: 'ring', t0: t + i * 0.12, col: i ? WHITE : CRIMSON, r0: 1.1, r1: 5 + i, life: 0.7 }); }
          else { cue(t, e.name === 'fire' ? 'fire' : 'goo', 1, 1.2); fx.push({ kind: 'ring', t0: t, col: e.name === 'fire' ? GOLD : CHROME, r0: 1.1, r1: e.name === 'fire' ? 3.2 : 6, life: 0.8 }); const p = beside(); pop(t, e.name === 'fire' ? 'FIRE HEAD' : 'GOO', p[0], p[1], e.name === 'fire' ? GOLD : CHROME); }
        }
        else if (e.type === 'strike-lock') cue(t, 'charge', 1.2, 2.4);
        else if (e.type === 'strike-fire') { cue(t, 'boom', 1.7); st.kick = 1; const p = A.proj(A.safe(e.pos)); fx.push({ kind: 'hit', t0: t, x: p[0], y: p[1], size: 3, col: GOLD, seed: e.id, hp: A.safe(e.pos) }); crack(e.pos, 0.45, t); }
        else if (e.type === 'stage') { cue(t, 'crack', 1.3); fx.push({ kind: 'ring', t0: t, col: e.stage === 'demon' ? CRIMSON : GOLD, r0: 1.05, r1: 2.6, life: 0.8 }); const p = beside(); pop(t, e.stage === 'demon' ? 'DEMON MODE' : 'CRACKED', p[0], p[1] + 60 * K, e.stage === 'demon' ? CRIMSON : GOLD); }
        else if (e.type === 'fight-end') {
          st.endAt = t; st.endW = e.winner;
          if (e.winner === 'boss') { cue(t, 'glass', 1.2); cue(t + 0.1, 'boom', 1.4); cue(t + 1.0, 'rise', 1, 1.0); }
          else if (e.winner === 'chat') { cue(t, 'boom', 2.0); cue(t + 0.15, 'bang', 1.3); cue(t + 0.1, 'glass', 1.0); }
          else cue(t, 'whoosh', 1, 0.8);
          if (e.winner) for (let i = 0; i < 3; i++) fx.push({ kind: 'ring', t0: t + i * 0.22, col: i === 1 ? WHITE : e.winner === 'boss' ? CRIMSON : GOLD, r0: 1.1, r1: 4.5 + i, life: 0.9 });
        }
      }
      const evs = B.events || []; if (evs.length) st.evT = Math.max(st.evT, evs[evs.length - 1].t === undefined ? st.evT : evs[evs.length - 1].t);
    }
    /** where a word about HIM goes: beside his head at eye height, on the side of the picture with more room (never on his face, never up in the bars) */
    const beside = () => { const right = A.x < SAFE.cx * K; return [A.x + (right ? 1 : -1) * (A.rx + 150 * K), A.y - A.ry * 0.15]; };
    /** a hit leaves a crack in the air at that side of his head (it stays for the fight); at most 10 */
    function crack(pos, r, t) {
      const ang = Math.atan2((pos[1] - A.HC[1]) / 1.55, (pos[0] - A.HC[0]) / 1.2) + (hash(st.crackN * 3.7) - 0.5) * 0.5;
      st.cracks.push({ ang, len: 0.3 + r * 1.9 + 0.25 * hash(st.crackN * 9.1), t0: t, seed: st.crackN++ });
      if (st.cracks.length > 10) st.cracks.shift();
    }

    // ---- the layers
    function auraLayer(t, a) {
      const U = A.unit, boss = B.boss, stage = boss.stage, fighting = B.phase === 'fight' || B.phase === 'intro';
      // the cracks: jagged lines that leave the head's outline and run out, white-hot when new, a dull crimson after
      for (const c of st.cracks) {
        const age = t - c.t0, grow = ss(0, 0.18, age), hot = 1 - ss(0.1, 0.9, age), n = 6, pts = [], br = [];
        for (let i = 0; i <= n; i++) { const q = i / n * grow, jit = (hash(c.seed * 13.1 + i * 2.3) - 0.5) * 0.16 * (i > 0 ? 1 : 0); pts.push(rim(c.ang + jit, 1.1 + c.len * q)); if (i === 3) { for (let j = 0; j <= 3; j++) br.push(rim(c.ang + jit + (hash(c.seed * 5.3) > 0.5 ? 1 : -1) * 0.07 * j * grow, 1.1 + c.len * (q + 0.13 * j * grow))); } }
        const col = mix(CRIMSON, WHITE, 0.15 + 0.85 * hot), al = a * (0.6 + 0.4 * hot) * (stage === 'demon' ? 0.75 + 0.25 * Math.sin(t * 11 + c.seed) : 1);
        line(pts, col, al, Math.max(1.8, U * (0.026 + 0.03 * hot)), 1, 'crack');
        line(br, col, al * 0.85, Math.max(1.4, U * 0.018), 1, 'crack');
        if (hot > 0.05) { const tip = pts[pts.length - 1]; spr(tip[0], tip[1], U * 0.16 * hot, WHITE, a * hot * 0.8, 1, 'crack'); }
      }
      if (!fighting) return;
      // the intro: the raid's targeting reticle closes on his head
      if (B.phase === 'intro') {
        const q = clamp(B.phaseT / 1.2), r = 2.4 - 1.12 * ss(0, 1, q), la = a * ss(0, 0.3, B.phaseT);
        line(around(r), CRIMSON, la * 0.9, Math.max(1.4, U * 0.024), 1, 'lock', true);
        line(around(r + 0.10), CHROME, la * 0.35, Math.max(1, U * 0.012), 1, 'lock', true);
        const bx = 1.2 * (r + 0.42), by = 1.55 * (r + 0.42), bl = 0.34;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line([A.proj([A.HC[0] + sx * bx, A.HC[1] + sy * (by - bl * 1.55), 0]), A.proj([A.HC[0] + sx * bx, A.HC[1] + sy * by, 0]), A.proj([A.HC[0] + sx * (bx - bl * 1.2), A.HC[1] + sy * by, 0])], CHROME, la, Math.max(1.6, U * 0.03), 1, 'lock');
        for (let i = 0; i < 4; i++) { const ang = i * Math.PI / 2 + (1 - q) * 1.4; line([rim(ang, r - 0.10), rim(ang, r + 0.24)], CHROME, la, Math.max(1.5, U * 0.03), 1, 'lock'); }
      }
      // how hurt he is: a thin crimson line round his head that breaks up as his bar falls; in demon mode it burns
      const hurt = 1 - boss.hp, hitK = boss.hit || 0;
      if (hurt > 0.02 || hitK > 0.02) {
        const segs = 10;
        for (let i = 0; i < segs; i++) {
          const h = hash(i * 7.7), gap = stage === 'whole' ? 0.08 : 0.2 + 0.3 * h, a0 = (i + gap * 0.5) / segs * TAU, a1 = (i + 1 - gap * 0.5) / segs * TAU;
          const fl = stage === 'demon' ? 0.6 + 0.4 * Math.sin(t * 13 + i * 2.1) : 1, off = stage === 'whole' ? 0 : (h - 0.5) * 0.07;
          line(around(1.07 + off + 0.05 * hitK, 6, a0, a1), mix(DEEP, WHITE, 0.25 + 0.5 * hitK), a * fl * Math.min(0.75, 0.18 + 0.55 * hurt + 0.4 * hitK), Math.max(1.2, U * 0.018), 1, 'rim');
        }
      }
      if (stage === 'demon') {
        for (let i = 0; i < 18; i++) {                                     // embers leave the outline and rise
          const h = hash(i * 3.3), h2 = hash(i * 8.1), ph = (t * (0.45 + 0.4 * h) + h2) % 1, ang = h * TAU, p = rim(ang, 1.1 + 0.15 * h2);
          spr(p[0] + (h2 - 0.5) * U * 0.3 * ph, p[1] - U * 1.3 * ph, U * (0.03 + 0.03 * h2), i % 3 ? CRIMSON : GOLD, a * Math.sin(Math.PI * ph) * 0.8, 1, 'ember');
        }
      }
      // his face's own moves (the V8 triggers work on his real face as they are)
      const mv = B.moves;
      if (mv.shield.on) { const e = mv.shield.energy; line(around(1.42), CHROME, a * (0.45 + 0.35 * e), Math.max(1.6, U * 0.035), 1, 'shield', true); line(around(1.5, 52, -Math.PI / 2, -Math.PI / 2 + TAU * e), WHITE, a * 0.7, Math.max(1.2, U * 0.014), 1, 'shield'); }
      if (mv.eat.on) { const mp = A.proj([0, -0.95, 0.35]); for (let i = 0; i < 8; i++) { const ph = (t * 2.2 + i / 8) % 1, ang = i / 8 * TAU + t; spr(mp[0] + Math.cos(ang) * U * 1.6 * (1 - ph), mp[1] + Math.sin(ang) * U * 1.6 * (1 - ph), U * 0.04, GOLD, a * ph * 0.8 * (ph < 0.75 ? 1 : 0), 1, 'eat'); } }
      if (mv.laser.on && mv.laser.to && A.iris) { ctx.save(); root.RVRealCamera?.spareEyes?.(ctx); const to = A.proj(mv.laser.to); for (const e of A.iris) line([e, to], CRIMSON, a * 0.8, Math.max(1.4, U * 0.03), 0, 'eye-beam'); spr(to[0], to[1], U * 0.2, WHITE, a * 0.8, 0, 'eye-beam'); ctx.restore(); }
      // the face laser charging: light is drawn in to a chrome arc round his head that fills (never on his eyes: it would sit there a second)
      const v9 = B.v9 || {}, ch = clamp(v9.charge || 0);
      if (ch > 0.01) {
        if (!st.chargeOn) { st.chargeOn = true; cue(t, 'charge', 1.1, v9.src === 'key' ? 0.9 : 1.1); }
        line(around(1.3, 60), CHROME, a * 0.25, Math.max(1, U * 0.012), 1, 'charge', true);
        line(around(1.3, 60, -Math.PI / 2 - Math.PI * ch, -Math.PI / 2 + Math.PI * ch), mix(CRIMSON, WHITE, ch), a * (0.5 + 0.5 * ch), Math.max(2, U * (0.03 + 0.03 * ch)), 1, 'charge');
        for (let i = 0; i < 22; i++) { const h = hash(i * 2.9), ph = (t * (1.2 + h) + h * 5) % 1, ang = h * TAU + i, p = rim(ang, 3.0 - 1.65 * ph); spr(p[0], p[1], U * (0.03 + 0.03 * ch), i % 3 ? CRIMSON : WHITE, a * ch * ph * 0.9, 1, 'charge'); }
        if (A.iris) for (const e of A.iris) { const o = [e[0] + (e[0] < A.x ? -1 : 1) * U * 0.62, e[1] - U * 0.05]; spr(o[0], o[1], U * (0.06 + 0.10 * ch), WHITE, a * ch * (0.6 + 0.4 * Math.sin(t * 30)), 1, 'charge'); }      // two glints at his temples, beside the eyes
      } else st.chargeOn = false;
    }
    function missileLayer(t, a) {
      const U = A.unit; st.pts.length = 0;
      const live = new Set();
      for (const m of B.missiles) {
        live.add(m.id);
        let s = seen.get(m.id);
        const col = KIND_COL[m.kind] || CRIMSON;
        if (!s) { const path = pathOf(m), p0 = path(m.u); s = { x: p0[0], y: p0[1], vx: 0, vy: 0, state: '', at: t, col, u: m.u, u0: m.u, x0: p0[0], y0: p0[1], dx: 0, dy: 0, path, size: m.size || 1 }; seen.set(m.id, s); }
        if (m.state !== s.state) {                                       // it changed: what that looks like
          const was = s.state; s.state = m.state; s.at = t;
          if (m.state === 'hit') { const hp = A.safe(m.target), p = A.proj(hp); s.x = p[0]; s.y = p[1]; fx.push({ kind: 'hit', t0: t, x: p[0], y: p[1], size: s.size * Math.sqrt(m.power || 1), col, seed: m.id, hp }); crack(m.target, clamp(0.12 + 0.09 * Math.sqrt(m.power || 1), 0.12, 0.45), t); }
          else if (m.state === 'swatted') { fx.push({ kind: 'swat', t0: t, x: s.x, y: s.y, dx: m.dir ? m.dir[0] * A.sx : (s.x < A.x ? -1 : 1), dy: m.dir ? -m.dir[1] : -0.4, back: !!m.back, col, seed: m.id }); pop(t, m.back ? 'RETURNED!' : 'SWAT!', s.x, s.y - U * 0.55, m.back ? GOLD : WHITE); s.dx = m.dir ? m.dir[0] * A.sx : (s.x < A.x ? -1 : 1); s.dy = m.dir ? -m.dir[1] : -0.4; s.back = !!m.back; s.x0 = s.x; s.y0 = s.y; }
          else if (m.state === 'blocked' || m.state === 'lasered' || m.state === 'screamed' || m.state === 'burned' || m.state === 'slimed' || m.state === 'beamed') fx.push({ kind: 'pop', t0: t, x: s.x, y: s.y, size: s.size, col: m.state === 'blocked' ? CHROME : m.state === 'burned' ? GOLD : WHITE, seed: m.id });
          else if (m.state === 'eaten') fx.push({ kind: 'pop', t0: t, x: s.x, y: s.y, size: 0.6, col: GOLD, seed: m.id, age0: 0.25 });
          else if (m.state === 'pulled' || m.state === 'gulped') { s.x0 = s.x; s.y0 = s.y; }
          else if (m.state === 'blown') { s.u0 = s.u; }
          void was;
        }
        const base = U * 0.30 * Math.sqrt(s.size);
        if (m.state === 'fly') {
          const p = s.path(m.u), z = 1 + 1.6 * (1 - p[2]);
          if (s.u > 0 && lastT !== null && t > lastT) { s.vx = (p[0] - s.x) / (t - lastT); s.vy = (p[1] - s.y) / (t - lastT); }
          s.x = p[0]; s.y = p[1]; s.u = m.u;
          const N = s.size >= 2 ? 20 : 14;
          for (let j = N; j >= 1; j--) { const u = m.u - j * 0.013; if (u <= 0) continue; const q = s.path(u), f = 1 - j / (N + 1); spr(q[0], q[1], base * (0.3 + 0.5 * f) * (1 + 0.8 * (1 - q[2])), col, a * 0.3 * f * f * offFace(q), 0, 'trail'); }
          spr(p[0], p[1], base * 1.55 * z, col, a * 0.4 * offFace(p), 0, 'missile');
          if (m.u >= 0.12) st.pts.push({ id: m.id, x: p[0], y: p[1], r: base * 1.2 * z, u: m.u, pic: picOf(m.viewer), name: m.viewer ? m.viewer.name : '', size: s.size, z, kind: m.kind });
        } else {
          const age = t - s.at;
          if (m.state === 'pulled' || m.state === 'gulped') { const mp = A.proj([0, -0.95, 0.35]), kk = clamp(age / (m.state === 'pulled' ? 0.25 : 0.5)); spr(lerp(s.x0, mp[0], kk * kk), lerp(s.y0, mp[1], kk * kk), base * 1.6 * (1 - 0.6 * kk), col, a * (1 - kk * 0.6), age, 'missile'); }
          else if (m.state === 'blown') { const kk = clamp(age / 0.7), p = s.path(s.u0 * (1 - kk)); spr(p[0], p[1], base * 2 * (1 + 1.6 * (1 - p[2])), col, a * (1 - kk) * 0.8, 0, 'missile'); spr(p[0], p[1], base * 0.8, WHITE, a * (1 - kk), 0, 'missile'); }
          else if (m.state === 'dodged') { spr(s.x + s.vx * age, s.y + s.vy * age, base * 2, col, a * (1 - age / 0.6) * 0.7, 0, 'missile'); }
          else if (m.state === 'swatted') {
            // knocked away along the hand's own way; a hard one curls up into CHAT's bar
            const kk = clamp(age / 0.5), bx = st.bar ? st.bar.chatX : A.x, by = st.bar ? st.bar.chatY : A.top;
            let px = s.x0 + s.dx * U * 9 * age, py = s.y0 + s.dy * U * 9 * age + U * 2.2 * age * age;
            if (s.back) { const e = kk * kk * (3 - 2 * kk); px = lerp(px, bx, e); py = lerp(py, by, e); }
            const fade = s.back ? 1 : 1 - ss(0.3, 0.8, age);
            for (let j = 5; j >= 1; j--) { const ag = Math.max(0, age - j * 0.022); let qx = s.x0 + s.dx * U * 9 * ag, qy = s.y0 + s.dy * U * 9 * ag + U * 2.2 * ag * ag; if (s.back) { const e2 = clamp(ag / 0.5); const e3 = e2 * e2 * (3 - 2 * e2); qx = lerp(qx, bx, e3); qy = lerp(qy, by, e3); } spr(qx, qy, base * (1.6 - 0.2 * j), j % 2 ? WHITE : col, a * fade * (0.6 - 0.09 * j), 0, 'swat'); }
            if (!(s.back && kk >= 1)) { spr(px, py, base * 2.1, col, a * fade * 0.8, 0, 'swat'); spr(px, py, base * 0.9, WHITE, a * fade, 0, 'swat'); }
            if (s.back && kk >= 1 && !s.landed) { s.landed = true; fx.push({ kind: 'pop', t0: t, x: bx, y: by, size: 1.6, col: WHITE, seed: m.id + 0.5 }); cue(t, 'bang', 0.9); }
          }
        }
      }
      for (const id of seen.keys()) if (!live.has(id)) seen.delete(id);
      // the viewers' pictures ride on the missiles (drawn after every light, so they read)
      ink();
      for (const p of st.pts) { const r = clamp(U * 0.24 * Math.sqrt(p.size) * (0.8 + 0.25 * p.z), 26 * K, 50 * K), al = a * ss(0.1, 0.2, p.u) * offFace([p.x, p.y]), ring = p.size >= 2 ? '#ffd27a' : 'rgba(255,255,255,0.9)';      // (it goes out as it reaches his face)
        if (hasPic(p.pic)) disc(p.pic, p.x, p.y, r, ring, al, p.name); else token(p.x, p.y, r, p.kind, ring, al); }
      lights();
    }
    function fxLayer(t, a) {
      const U = A.unit;
      let live = 0; for (const f of fx) if (f.kind === 'hit' && t - f.t0 < FLASH) live++;
      const share = 1 / Math.sqrt(Math.max(1, live));
      for (const f of fx) {
        const age = t - f.t0; if (age < 0) continue;
        if (f.kind === 'hit') {
          const sz = clamp(f.size, 0.6, 2.4), c = [f.x, f.y];
          // the flash: 5 frames, no wider than his face, never more than 60 % white, shared out when several land together
          if (age < FLASH) { const q = age / FLASH; spr(c[0], c[1], U * Math.min(1.1, (0.25 + 0.7 * q) * sz * 0.7), mix(f.col, WHITE, 0.4), a * (1 - q) * (1 - q) * 0.6 * share, age, 'flash'); spr(c[0], c[1], U * Math.min(0.38, (0.10 + 0.22 * q) * sz), WHITE, a * (1 - q) * 0.6 * share, age, 'flash'); }
          if (age < 0.42) { const q = age / 0.42, r = U * (0.15 + 1.25 * q) * sz * 0.8; line(circle(c[0], c[1], r, 28), mix(f.col, WHITE, 0.3), a * (1 - q) * (1 - q), Math.max(1.6, U * 0.06 * (1 - q)), age, 'shock', true); }
          const n = Math.round(Math.min(44, 20 + 11 * sz) * (live > 3 ? 0.5 : 1));
          for (let i = 0; i < n; i++) {
            const h1 = hash(f.seed * 97 + i * 1.7), h2 = hash(f.seed * 31 + i * 5.3), h3 = hash(f.seed * 53 + i * 9.1), life = 0.4 + 0.5 * h3; if (age >= life) continue;
            const ang = h1 * TAU, sp = (0.7 + 1.9 * h2) * sz, d = U * sp * (1 - Math.exp(-age * 4.2)), q = 1 - age / life;
            spr(c[0] + Math.cos(ang) * d, c[1] + Math.sin(ang) * d * 0.9 + U * 1.5 * age * age, U * (0.06 + 0.07 * h3) * (0.6 + sz * 0.4), i % 3 ? f.col : WHITE, a * q * q * 0.95, age, 'spark');
            if (i % 2 === 0) { const d2 = U * sp * (1 - Math.exp(-Math.max(0, age - 0.04) * 4.2)); line([[c[0] + Math.cos(ang) * d2, c[1] + Math.sin(ang) * d2 * 0.9 + U * 1.5 * age * age], [c[0] + Math.cos(ang) * d, c[1] + Math.sin(ang) * d * 0.9 + U * 1.5 * age * age]], i % 3 ? f.col : WHITE, a * q * q * 0.8, Math.max(1.2, U * 0.014), age, 'spark'); }
          }
        } else if (f.kind === 'pop') {
          const sz = clamp(f.size || 1, 0.5, 2), a0 = f.age0 || 0;
          if (age < 0.12) spr(f.x, f.y, U * 0.5 * sz, mix(f.col, WHITE, 0.5), a * (1 - age / 0.12) * 0.55, age + a0, 'flash');
          for (let i = 0; i < 14; i++) { const h1 = hash(f.seed * 17 + i * 2.1), h2 = hash(f.seed * 41 + i * 6.7), life = 0.3 + 0.3 * h2; if (age >= life) continue; const ang = h1 * TAU, d = U * (0.5 + 1.4 * h2) * sz * (1 - Math.exp(-age * 5)), q = 1 - age / life; spr(f.x + Math.cos(ang) * d, f.y + Math.sin(ang) * d + U * age * age, U * 0.045 * sz, i % 2 ? f.col : WHITE, a * q * q, age + a0, 'spark'); }
        } else if (f.kind === 'swat') {
          // the swat itself: a hard white star where the hand met it, and streaks along the hand's way
          const age = (t - f.t0) * fxT('swat').speed;      // (fine controls: the swat's own clock runs at its speed)
          if (age < 0.14) { const q = age / 0.14; spr(f.x, f.y, U * (0.35 + 0.5 * q), WHITE, a * (1 - q) * 0.6, age, 'flash'); for (let i = 0; i < 4; i++) { const ang = i * Math.PI / 4 + 0.3, l = U * (0.5 + 1.1 * q); line([[f.x - Math.cos(ang) * l, f.y - Math.sin(ang) * l], [f.x + Math.cos(ang) * l, f.y + Math.sin(ang) * l]], WHITE, a * (1 - q) * 0.9, Math.max(1.4, U * 0.03 * (1 - q)), age, 'swat'); } }
          for (let i = 0; i < 16; i++) { const h1 = hash(f.seed * 7 + i * 3.1), h2 = hash(f.seed * 29 + i * 1.3), life = 0.3 + 0.35 * h2; if (age >= life) continue; const spread = (h1 - 0.5) * 1.3, ca = Math.cos(spread), sa = Math.sin(spread), dx = f.dx * ca - f.dy * sa, dy = f.dx * sa + f.dy * ca, d = U * (1.2 + 3.2 * h2) * (1 - Math.exp(-age * 5)), q = 1 - age / life; spr(f.x + dx * d, f.y + dy * d + U * 1.2 * age * age, U * (0.035 + 0.04 * h1), i % 3 ? WHITE : (f.back ? GOLD : CRIMSON), a * q * q, age, 'spark'); }
        } else if (f.kind === 'ring') {
          if (age < f.life) { const q = age / f.life; line(around(lerp(f.r0, f.r1, 1 - (1 - q) * (1 - q)), 60), f.col, a * (1 - q) * (1 - q) * 0.85, Math.max(1.5, U * 0.05 * (1 - q)), 1, 'ring', true); }
        }
      }
      for (let i = fx.length - 1; i >= 0; i--) if (t - fx[i].t0 > 1.4) fx.splice(i, 1);
      // THE PALM BLAST: rings thrown out from his palm, and streaks; thin lines only (never a wash)
      const bT = fxT('blast');      // (fine controls: the palm blast's speed and size here; its brightness and colour by its lights' tag)
      if (st.blast && (t - st.blast.t0) * bT.speed < 0.7) {
        const b = st.blast, age = (t - b.t0) * bT.speed, q = age / 0.7, R = A.H * 0.75 * bT.size * (1 - (1 - q) * (1 - q));
        line(circle(b.x, b.y, R, 48), WHITE, a * (1 - q) * 0.9, Math.max(2, U * 0.07 * (1 - q)), 1, 'blast', true);
        line(circle(b.x, b.y, R * 0.72, 44), CRIMSON, a * (1 - q) * 0.75, Math.max(1.5, U * 0.05 * (1 - q)), 1, 'blast', true);
        line(circle(b.x, b.y, R * 0.45, 36), CHROME, a * (1 - q) * 0.5, Math.max(1.2, U * 0.03 * (1 - q)), 1, 'blast', true);
        for (let i = 0; i < 20; i++) { const h = hash(i * 5.1), ang = i / 20 * TAU + h, r0 = R * (0.55 + 0.3 * h), r1 = r0 + U * (0.5 + 0.9 * h); line([[b.x + Math.cos(ang) * r0, b.y + Math.sin(ang) * r0], [b.x + Math.cos(ang) * r1, b.y + Math.sin(ang) * r1]], i % 3 ? CRIMSON : WHITE, a * (1 - q) * 0.7, Math.max(1.2, U * 0.02), 1, 'blast'); }
        if (age < 0.12) spr(b.x, b.y, U * (0.5 + 2 * age / 0.12), WHITE, a * (1 - age / 0.12) * 0.55, age, 'flash');
      }
      // THE FACE LASER: two beams out of his real eyes (the tracked iris points), at chat: they sweep the bottom of the picture, where chat is
      const lT = fxT('laser'), la = (t - st.laserAt) * lT.speed, lCrim = fxCol(lT, CRIMSON), lK = lT.strength;      // (fine controls)
      if (la >= 0 && la < LASER + 0.5 && A.iris) {
        const W = A.W, H = A.H, pw = clamp(st.laserPow, 0.3, 1), q = clamp(la / LASER), on = la < LASER, sw = q * q * (3 - 2 * q);
        const ends = [[lerp(0.04, 0.50, sw) * W, lerp(0.80, 0.90, sw) * H], [lerp(0.96, 0.50, sw) * W, lerp(0.80, 0.90, sw) * H]];
        const order = A.iris[0][0] <= A.iris[1][0] ? [0, 1] : [1, 0];
        ctx.save(); root.RVRealCamera?.spareEyes?.(ctx);      // Eye color off: the beams start at the lids, nothing sits on the iris
        for (let j = 0; j < 2; j++) {
          const e = A.iris[order[j]], to = ends[j];
          if (on) {
            const w1 = U * (0.10 + 0.10 * pw) * (0.8 + 0.2 * Math.sin(la * 90)) * lT.size, dx = to[0] - e[0], dy = to[1] - e[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
            if (trace) ops.push({ k: 'beam', from: [e[0], e[1]], to: [to[0], to[1]], a: 0.85, age: la, tag: 'laser' });
            drawn++;
            // a cone: thin at his eye, wide where it lands (it comes at the viewer)
            ctx.globalAlpha = 1;
            const cone = (w0, wE, colr, al) => { const g = ctx.createLinearGradient(e[0], e[1], to[0], to[1]); g.addColorStop(0, css(colr, al)); g.addColorStop(1, css(colr, al * 0.55)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(e[0] + nx * w0, e[1] + ny * w0); ctx.lineTo(to[0] + nx * wE, to[1] + ny * wE); ctx.lineTo(to[0] - nx * wE, to[1] - ny * wE); ctx.lineTo(e[0] - nx * w0, e[1] - ny * w0); ctx.closePath(); ctx.fill(); };
            cone(w1 * 0.5, w1 * 4.2, lCrim, Math.min(1, 0.22 * lK)); cone(w1 * 0.3, w1 * 2.2, lCrim, Math.min(1, 0.4 * lK)); cone(w1 * 0.12, w1 * 0.8, WHITE, Math.min(1, 0.85 * lK));
            spr(e[0], e[1], U * 0.16, WHITE, a * 0.6, la, 'laser');                  // the point of light on his iris: 10 frames, then gone
            spr(to[0], to[1], U * 0.9, CRIMSON, a * 0.7, 0, 'laser'); spr(to[0], to[1], U * 0.4, WHITE, a * 0.9, 0, 'laser');
          }
          // what the sweep leaves: sparks along the line it burned
          for (let i = 0; i < 14; i++) { const h = hash(i * 4.7 + j * 31), born = h * LASER, age = la - born; if (age < 0 || age > 0.45) continue; const s2 = born / LASER, e2 = s2 * s2 * (3 - 2 * s2), bx = lerp(j ? 0.96 : 0.04, 0.50, e2) * W, by = lerp(0.80, 0.90, e2) * H, k2 = 1 - age / 0.45; spr(bx + (hash(i * 9.3) - 0.5) * U * 1.5 * age * 3, by - U * 2.2 * age * (0.5 + h), U * 0.06, i % 2 ? CRIMSON : WHITE, a * k2 * k2, 0, 'laser'); }
        }
        ctx.restore();
      }
    }
    // ---- OUT OF HIS MOUTH (his note of Nov 26): the mouth missiles, the HYPER BEAM and its charge. From his TRACKED mouth (A.mouth).
    // His own ask overrides the 0.35 s rule here, and only here: while it charges (2 s) there is a small core of light in his mouth and his
    // face is lit by it; the beam leaves his mouth for half a second. Both are capped (the core is small, nothing is a wash).
    function mouthLayer(t, a) {
      const U = A.unit, W = A.W, H = A.H, mp = A.mouth || A.proj([0, -0.95, 0.35]), v9 = B.v9 || {}, hy = v9.hyper || null, mT = fxT('missiles');
      // the missiles of a volley: out of his mouth in a fan, each to the missile it takes out (or up into the raid's bar)
      for (const v of B.volleys || []) {
        let vs = st.vol.get(v.id);
        if (!vs) { vs = { landed: false, ends: [] }; st.vol.set(v.id, vs); cue(t, 'pop', 1.1); cue(t, 'whoosh', 0.9, 0.35); if (st.vol.size > 12) st.vol.delete(st.vol.keys().next().value); }
        v.shots.forEach((sh, i) => {
          const tg = sh.target != null ? seen.get(sh.target) : null, n = v.shots.length;
          const end = vs.ends[i] && !tg ? vs.ends[i] : tg ? [tg.x, tg.y] : [(st.bar ? st.bar.chatX : A.x) + (i - (n - 1) / 2) * 46 * K, (st.bar ? st.bar.chatY : A.top) + 6 * K];
          vs.ends[i] = end;
          if (v.landed) return;
          const k = clamp(v.k * mT.speed * 1.12 - i * 0.025), e = k * k * (3 - 2 * k), side = (i % 2 ? 1 : -1) * (0.35 + 0.25 * hash(v.id * 3 + i)), dx = end[0] - mp[0], dy = end[1] - mp[1];
          const at = (q) => [mp[0] + dx * q - dy * side * Math.sin(Math.PI * q) * 0.35, mp[1] + dy * q + dx * side * Math.sin(Math.PI * q) * 0.35];
          if (k <= 0) return;
          for (let j = 24; j >= 1; j--) {                                // a smoky ember trail: hot behind the head, dull and drifting further back
            const q = e - j * 0.02; if (q <= 0) continue; const p = at(q), f = 1 - j / 25, jx = (hash(v.id * 3.1 + i * 7.7 + j * 1.3) - 0.5) * U * 0.5 * (1 - f), jy = (hash(v.id * 5.3 + i * 2.9 + j * 2.1) - 0.5) * U * 0.5 * (1 - f) - U * 0.25 * (1 - f);
            spr(p[0] + jx, p[1] + jy, U * (0.16 + 0.26 * f), f > 0.6 ? GOLD : j % 2 ? CRIMSON : DEEP, a * (0.18 + 0.5 * f * f), 0, 'volley');
          }
          const p = at(e); spr(p[0], p[1], U * 0.8, CRIMSON, a * 0.8, 0, 'volley'); spr(p[0], p[1], U * 0.42, GOLD, a * 0.8, 0, 'volley'); spr(p[0], p[1], U * 0.26, WHITE, a, 0, 'volley');
        });
        if (v.age < 0.14) { const q = v.age / 0.14; spr(mp[0], mp[1], U * (0.4 + 0.7 * q), mix(CRIMSON, WHITE, 0.5), a * (1 - q) * 0.6, v.age, 'flash'); for (let i = 0; i < 6; i++) { const ang = i * 1.047 + v.id; line([[mp[0] + Math.cos(ang) * U * 0.2, mp[1] + Math.sin(ang) * U * 0.2], [mp[0] + Math.cos(ang) * U * (0.5 + 0.9 * q), mp[1] + Math.sin(ang) * U * (0.5 + 0.9 * q)]], WHITE, a * (1 - q) * 0.8, Math.max(1.4, U * 0.03), v.age, 'volley'); } }      // the mouth flare of the launch
        if (v.landed && !vs.landed) { vs.landed = true; for (let i = 0; i < vs.ends.length; i++) fx.push({ kind: 'pop', t0: t, x: vs.ends[i][0], y: vs.ends[i][1], size: 1.8, col: i % 2 ? GOLD : CRIMSON, seed: v.id * 7 + i }); cue(t, 'bang', 0.9); st.kick = Math.min(1, st.kick + 0.25); }
      }
      // (the beam's pictures are made and handed to the card at the START of the fight, unseen, so the frame it first fires in does not pay for them)
      if (st.warmQ && st.warmQ.length) { ctx.globalAlpha = 0.004; for (let i = 0; i < 5 && st.warmQ.length; i++) ctx.drawImage(sprite(st.warmQ.shift()), mp[0] - U, mp[1] - U, 2 * U, 2 * U); ctx.globalAlpha = 1; }      // (look round 3: the fight's light pictures, a few a frame through the intro)
      if (st.warm > 0) { st.warm--; for (const col of [CRIMSON, GOLD, WHITE, DEEP, CHROME, mix(CRIMSON, GOLD, 0.4), mix(CRIMSON, GOLD, 0.6), mix(CRIMSON, WHITE, 0.6), mix(CRIMSON, WHITE, 0.5)]) { ctx.globalAlpha = 0.004; ctx.drawImage(sprite(col), mp[0] - U, mp[1] - U, 2 * U, 2 * U); } const wg = ctx.createLinearGradient(mp[0] - U, mp[1], mp[0] + U, mp[1]); wg.addColorStop(0, css(DEEP, 0)); wg.addColorStop(0.5, css(WHITE, 0.004)); wg.addColorStop(1, css(DEEP, 0)); ctx.globalAlpha = 1; ctx.fillStyle = wg; ctx.beginPath(); ctx.moveTo(mp[0] - U, mp[1]); ctx.lineTo(mp[0] + U * 3, H); ctx.lineTo(mp[0] - U * 3, H); ctx.closePath(); ctx.fill(); }
      // THE CHARGE: energy sucked into his mouth from the whole picture, crackling arcs, warning rings closing in, a core that goes from crimson to white-hot
      const c = hy && hy.charging ? clamp(hy.charge) : 0;
      const G = fxl(), gfx = !!(G && G.ready());      // (DEC 9: the new look when its plasma is ready; the old drawing until then, and where there is no WebGL)
      if (G && !gfx) G.warm(W, H, ctx);
      if (c > 0 && gfx) {
        if (!st.hyOn || Math.floor(t * 4) !== Math.floor(st.hyT * 4)) cue(t, 'whine', 0.6 + 0.8 * c, 0.3);
        st.hyOn = true; st.hyT = t;
        st.kick = Math.max(st.kick, 0.15 + 0.85 * c * c);
        if (trace) ops.push({ k: 'core', x: mp[0], y: mp[1], r: U * (0.14 + 0.26 * c), a: 0.6, tag: 'hyper-core', c });      // (its white heart; the ball round it is the plasma's)
      } else if (c > 0) {
        if (!st.hyOn || Math.floor(t * 4) !== Math.floor(st.hyT * 4)) cue(t, 'whine', 0.6 + 0.8 * c, 0.3);      // the rising whine, a quarter second at a time (it stops when he lets go)
        st.hyOn = true; st.hyT = t;
        st.kick = Math.max(st.kick, 0.15 + 0.85 * c * c);                   // the shake builds
        const hot = mix(CRIMSON, WHITE, c * c), n = Math.round(60 + 80 * c), heads = [];
        for (let i = 0; i < n; i++) {                                       // the inflow: streaks from far out, faster and thicker as it fills
          const h = hash(i * 3.71), h2 = hash(i * 9.13), ph = (t * (0.7 + 1.7 * c) * (0.6 + 0.8 * h) + h2) % 1, ang = h * TAU + i, R = (0.35 + 0.65 * h2) * H * 0.7;
          const e0 = Math.pow(ph, 2.4), e1 = Math.max(0, e0 - (0.05 + 0.22 * ph) * (0.6 + 0.8 * c)), sw = 0.3 * (1 - ph);      // (they speed up as they come: long streaks near his mouth)
          const px = (e) => [mp[0] + Math.cos(ang + sw * (1 - e)) * R * (1 - e), mp[1] + Math.sin(ang + sw * (1 - e)) * R * (1 - e) * 0.9], p0 = px(e0), p1 = px(e1);
          if (ph > 0.93) continue;
          line([p1, p0], i % 4 ? CRIMSON : hot, a * (0.3 + 0.7 * c) * (0.25 + 0.75 * ph), Math.max(1.4, U * (0.014 + 0.03 * c) * (0.5 + ph)), 0, 'hyper-charge');
          if (i % 2 === 0) spr(p0[0], p0[1], U * (0.04 + 0.06 * c), i % 4 ? hot : GOLD, a * ph * (0.4 + 0.6 * c), 0, 'hyper-charge');
          if (i % 8 === 0 && ph > 0.3 && ph < 0.9) heads.push(p0);
        }
        const arcs = Math.round(3 + 8 * c), tick = Math.floor(t * 22);            // the arcs: they jump every other frame
        for (let k = 0; k < arcs; k++) {
          // from a streak to his face: every third one into his mouth, the others to the outline of his head (never held: they jump every other frame)
          if (!heads.length) break;
          const s0 = tick * 13.7 + k * 5.1, from = heads[Math.floor(hash(s0) * heads.length) % heads.length], to = k % 3 === 0 ? mp : rim(hash(s0 + 2) * TAU, 1.0), pts = [], steps = 9;
          const adx = to[0] - from[0], ady = to[1] - from[1], al = Math.hypot(adx, ady) || 1;
          for (let j = 0; j <= steps; j++) { const q = j / steps, jit = j > 0 && j < steps ? (hash(s0 + j * 2.3) - 0.5) * U * 0.7 * Math.sin(Math.PI * q) : 0; pts.push([from[0] + adx * q - ady / al * jit, from[1] + ady * q + adx / al * jit]); }
          line(pts, k % 2 ? WHITE : hot, a * (0.5 + 0.5 * c) * (0.6 + 0.4 * hash(s0 + 9)), Math.max(1.5, U * (0.018 + 0.024 * c)), 0, 'hyper-arc');
        }
        { const ph = (t * (0.8 + 1.4 * c)) % 1; line(around(3.0 - 1.8 * ph * ph, 60), mix(CRIMSON, GOLD, 0.35 + 0.4 * c), a * (0.3 + 0.7 * c) * Math.sin(Math.PI * ph), Math.max(2, U * (0.03 + 0.05 * c)), 1, 'hyper-ring', true); }      // ONE hot ring that closes in
        if (c > 0.6) { const fl = 0.5 + 0.5 * Math.sin(t * 34); for (const s of [-1, 1]) line([rim(Math.PI / 2 + s * 0.5, 1.9), rim(Math.PI / 2 + s * 0.2, 1.62)], WHITE, a * fl * (c - 0.6) * 2.2, Math.max(1.6, U * 0.03), 1, 'hyper-ring'); }
        // the core, in his mouth (small, capped), and the light it throws on his face
        const pulse = 0.74 + 0.26 * Math.sin(t * (34 + 46 * c)) * Math.sin(t * 13.7);      // (it flickers)
        if (trace) ops.push({ k: 'core', x: mp[0], y: mp[1], r: U * (0.14 + 0.26 * c), a: 0.6, tag: 'hyper-core', c });
        ctx.globalAlpha = Math.min(0.42, a * (0.12 + 0.3 * c) * pulse); ctx.drawImage(sprite(CRIMSON), mp[0] - U * (1.0 + 1.0 * c), mp[1] - U * (1.0 + 1.0 * c), 2 * U * (1.0 + 1.0 * c), 2 * U * (1.0 + 1.0 * c));      // his face lit from inside, more and more
        if (c >= 0.999) { const pu = 0.55 + 0.45 * Math.sin(t * 26), L = U * (1.7 + 1.3 * pu); line([[mp[0] - L, mp[1]], [mp[0] + L, mp[1]]], WHITE, a * pu * 0.9, Math.max(1.6, U * 0.03), 0, 'hyper-ready'); line([[mp[0], mp[1] - L * 0.45], [mp[0], mp[1] + L * 0.45]], WHITE, a * pu * 0.8, Math.max(1.4, U * 0.024), 0, 'hyper-ready'); }      // full: a pulsing "ready" spike
        ctx.globalAlpha = Math.min(0.6, a * (0.35 + 0.25 * c) * pulse); ctx.drawImage(sprite(hot), mp[0] - U * (0.14 + 0.26 * c), mp[1] - U * (0.14 + 0.26 * c), 2 * U * (0.14 + 0.26 * c), 2 * U * (0.14 + 0.26 * c));
        ctx.globalAlpha = Math.min(0.6, a * 0.6 * c * pulse); ctx.drawImage(sprite(WHITE), mp[0] - U * (0.05 + 0.12 * c), mp[1] - U * (0.05 + 0.12 * c), 2 * U * (0.05 + 0.12 * c), 2 * U * (0.05 + 0.12 * c));
        drawn += 3;
      } else st.hyOn = false;
      // THE BEAM: out of his mouth, down and across the bottom of the picture (where chat is), huge where it lands
      if (gfx) hyperFx(t, a, c, B.moves.special, U, W, H, mp, G); else beam(t, a, B.moves.special, U, W, H, mp);
      // (look round 3) ONE ghost of the beam in the fight's intro, at 2 % and unseen (and untraced): every kind of drawing the beam
      // does (its many-stop gradients, the edge flash, the rising fire, its word with a glow) is first done there, so the card
      // prepares them then and not in the frame the beam really fires in (round 2's single slow frame: 80 - 890 ms, at the beam's start)
      if (st.ghost === 1 && !gfx && B.phase === 'intro' && !(st.warmQ && st.warmQ.length)) {      // (after the light pictures are made)
        st.ghost = 0; const kk = st.kick, dn = drawn, tr = trace; trace = false;
        beam(t, a * 0.02, { name: 'hyper', age: 0.05, power: 1 }, U, W, H, mp);
        ctx.save(); ctx.translate(mp[0], mp[1]); ctx.scale(1.4, 1.4); text('HYPER BEAM', 0, 0, { w: '800', size: 34, align: 'center', track: 3, a: 0.02, stroke: 6, col: css(mix(WHITE, [1, 1, 1], 0.35)), glow: css(WHITE, 0.9) }); ctx.restore(); lights();
        st.kick = kk; drawn = dn; trace = tr;
      }
    }
    function beam(t, a, sp, U, W, H, mp) {
      const hT = fxT('hyper'), ba = sp && sp.name === 'hyper' && sp.age !== null && sp.age !== undefined ? sp.age * hT.speed : -1;
      if (ba >= 0 && ba < HYPER + 0.6) {
        const pw = clamp(sp.power || 1, 0.15, 1), on = ba < HYPER, q = clamp(ba / HYPER), sw = q * q * (3 - 2 * q), fade = on ? Math.min(1, ba / 0.04) * (1 - ss(0.8, 1, q)) : 0;
        const dir = A.x < W / 2 ? 1 : -1, ex = (0.5 - dir * 0.42 + dir * 0.84 * sw) * W, ey = 0.99 * H, to = [ex, ey];
        if (on) {
          const dx = to[0] - mp[0], dy = to[1] - mp[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, fl = 0.86 + 0.14 * Math.sin(ba * 110), w0 = U * (0.30 + 0.38 * pw) * fl, wE = Math.min(U * (2.2 + 3.4 * pw), W * 0.36) * fl;      // (huge where it lands, never the whole width)
          if (trace) ops.push({ k: 'hbeam', from: [mp[0], mp[1]], to, a: 0.9 * fade, age: ba, w: wE, tag: 'hyper-beam' });
          drawn++;
          ctx.globalAlpha = clamp(a);      // (the layer's own fade: 1 in a fight; the intro's ghost of the beam is 2 %)
          const cone = (k0, kE, colr, al) => { const g = ctx.createLinearGradient(mp[0], mp[1], to[0], to[1]); g.addColorStop(0, css(colr, al * fade)); g.addColorStop(1, css(colr, al * 0.7 * fade)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(mp[0] + nx * w0 * k0, mp[1] + ny * w0 * k0); ctx.lineTo(to[0] + nx * wE * kE, to[1] + ny * wE * kE); ctx.lineTo(to[0] - nx * wE * kE, to[1] - ny * wE * kE); ctx.lineTo(mp[0] - nx * w0 * k0, mp[1] - ny * w0 * k0); ctx.closePath(); ctx.fill(); };
          void cone;
          // one soft-edged body: across the beam it runs dark crimson - crimson - gold - white-hot - gold - crimson - dark, so its edges glow instead of banding
          { const bw = wE * 1.25, g = ctx.createLinearGradient(to[0] - nx * bw, to[1] - ny * bw, to[0] + nx * bw, to[1] + ny * bw), F = fade;
            g.addColorStop(0, css(DEEP, 0)); g.addColorStop(0.16, css(DEEP, 0.26 * F)); g.addColorStop(0.3, css(CRIMSON, 0.55 * F)); g.addColorStop(0.4, css(mix(CRIMSON, GOLD, 0.6), 0.75 * F)); g.addColorStop(0.46, css(WHITE, 0.92 * F)); g.addColorStop(0.54, css(WHITE, 0.92 * F)); g.addColorStop(0.6, css(mix(CRIMSON, GOLD, 0.6), 0.75 * F)); g.addColorStop(0.7, css(CRIMSON, 0.55 * F)); g.addColorStop(0.84, css(DEEP, 0.26 * F)); g.addColorStop(1, css(DEEP, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(mp[0] + nx * w0 * 1.5, mp[1] + ny * w0 * 1.5); ctx.lineTo(to[0] + nx * bw, to[1] + ny * bw); ctx.lineTo(to[0] - nx * bw, to[1] - ny * bw); ctx.lineTo(mp[0] - nx * w0 * 1.5, mp[1] - ny * w0 * 1.5); ctx.closePath(); ctx.fill();
            // the white-hot heart, a little narrower, flickering
            const g2 = ctx.createLinearGradient(to[0] - nx * wE * 0.5, to[1] - ny * wE * 0.5, to[0] + nx * wE * 0.5, to[1] + ny * wE * 0.5); g2.addColorStop(0, css(WHITE, 0)); g2.addColorStop(0.5, css(WHITE, 0.6 * F * fl)); g2.addColorStop(1, css(WHITE, 0));
            ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(mp[0] + nx * w0, mp[1] + ny * w0); ctx.lineTo(to[0] + nx * wE * 0.5, to[1] + ny * wE * 0.5); ctx.lineTo(to[0] - nx * wE * 0.5, to[1] - ny * wE * 0.5); ctx.lineTo(mp[0] - nx * w0, mp[1] - ny * w0); ctx.closePath(); ctx.fill(); }
          // its edges CHURN (the same turbulence as on the Mask): lumps of fire that two waves of different speed push in and out as they run
          // down the beam, hotter where they bulge; tongues of flame tear off where a wave peaks
          for (let i = 0; i < 20; i++) { const k2 = (i + 0.5) / 20, wv = w0 * 1.2 + (wE * 1.05 - w0 * 1.2) * k2; for (const s of [-1, 1]) {
            const n1 = Math.sin(k2 * 21 - ba * 34 + s * 1.3), n2 = Math.sin(k2 * 47 - ba * 71 + s * 4.1 + 2 * n1), h = hash(i * 1.7 + s * 5.1 + Math.floor(ba * 30) * 0.37), off = wv * (0.78 + 0.3 * n1 + 0.18 * n2), heat = clamp(0.5 + 0.5 * n2);
            spr(mp[0] + dx * k2 + nx * off * s, mp[1] + dy * k2 + ny * off * s, wv * (0.5 + 0.3 * h), heat > 0.55 ? mix(CRIMSON, GOLD, heat) : CRIMSON, a * fade * (0.3 + 0.35 * heat), 0, 'hyper-beam');
            if (n1 > 0.45) { const out = wv * (1.2 + 1.1 * (n1 - 0.45) / 0.55 + 0.4 * h); spr(mp[0] + dx * (k2 - 0.03) + nx * out * s, mp[1] + dy * (k2 - 0.03) + ny * out * s, wv * (0.22 + 0.2 * h), i % 2 ? CRIMSON : DEEP, a * fade * 0.5, 0, 'hyper-beam'); }
          } }
          finery(ba, a * fade, U, mp, dx, dy, nx, ny, (s) => w0 + (wE - w0) * clamp(s), 1);
          // light that bleeds off its length
          for (let i = 1; i <= 7; i++) { const ph = i / 8, wv = w0 + (wE - w0) * ph; spr(mp[0] + dx * ph, mp[1] + dy * ph, wv * 2.2, CRIMSON, a * fade * 0.28, 0, 'hyper-beam'); }
          // the edges tear: bright threads that run down the cone
          for (let i = 0; i < 34; i++) { const h = hash(i * 7.7), ph = (ba * (3 + 3 * h) + h) % 1, s = (i % 2 ? 1 : -1) * (0.5 + 0.9 * hash(i * 2.9)), wv = w0 + (wE - w0) * ph; spr(mp[0] + dx * ph + nx * wv * s, mp[1] + dy * ph + ny * wv * s, U * (0.07 + 0.16 * ph), i % 3 ? WHITE : GOLD, a * fade * 0.8, 0, 'hyper-beam'); }
          // sparks and debris thrown off its sides
          for (let i = 0; i < 44; i++) { const h = hash(i * 5.3), h2 = hash(i * 11.9), born = h * HYPER, age = ba - born; if (age < 0 || age > 0.32) continue; const k2 = 0.1 + 0.85 * h2, s = i % 2 ? 1 : -1, wv = (w0 + (wE - w0) * k2) * 1.3, fly = U * (1.5 + 5 * hash(i * 3.1)) * age, q2 = 1 - age / 0.32, px = mp[0] + dx * k2 + nx * (wv + fly) * s + dx / l * fly * 0.6, py = mp[1] + dy * k2 + ny * (wv + fly) * s + dy / l * fly * 0.6 + U * 2 * age * age; spr(px, py, U * (0.05 + 0.07 * h2), i % 3 ? GOLD : WHITE, a * q2 * q2, 0, 'hyper-beam'); line([[px - (nx * s + dx / l * 0.6) * U * 0.35, py - (ny * s + dy / l * 0.6) * U * 0.35], [px, py]], i % 3 ? CRIMSON : GOLD, a * q2 * 0.8, Math.max(1.2, U * 0.014), 0, 'hyper-beam'); }
          // the muzzle: rings thrown off his mouth
          for (let i = 0; i < 2; i++) { const rq = (ba * 3.2 + i * 0.5) % 1; line(circle(mp[0] + dx * 0.05 * rq, mp[1] + dy * 0.05 * rq, U * (0.2 + 0.9 * rq), 26), i ? WHITE : CRIMSON, a * fade * (1 - rq) * 0.8, Math.max(1.5, U * 0.035 * (1 - rq)), 0, 'hyper-beam', true); }
          // the muzzle flare: a hard star on his mouth for the first frames, then a hot glow that stays small
          if (ba < 0.16) { const fq = ba / 0.16; spr(mp[0], mp[1], U * (0.9 + 1.4 * fq), mix(CRIMSON, WHITE, 0.6), a * (1 - fq) * 0.6, ba, 'flash'); for (let i = 0; i < 8; i++) { const ang = i * 0.785 + 0.3, L2 = U * (0.8 + 2.4 * fq); line([[mp[0] + Math.cos(ang) * U * 0.3, mp[1] + Math.sin(ang) * U * 0.3], [mp[0] + Math.cos(ang) * L2, mp[1] + Math.sin(ang) * L2]], WHITE, a * (1 - fq) * 0.9, Math.max(1.6, U * 0.04 * (1 - fq)), ba, 'hyper-beam'); } }
          spr(mp[0], mp[1], U * 0.7, CRIMSON, a * 0.5 * fade, 0, 'hyper-beam'); spr(mp[0], mp[1], U * 0.36, WHITE, a * 0.6 * fade, 0, 'hyper-beam');
          // where it lands
          // the blast where it lands: wide and low along the bottom of the picture, with a ring that runs out
          for (let i = -2; i <= 2; i++) spr(to[0] + i * wE * 0.8, to[1] - Math.abs(i) * U * 0.1, wE * (1.3 - 0.2 * Math.abs(i)), i === 0 ? mix(CRIMSON, GOLD, 0.4) : CRIMSON, a * (0.55 - 0.1 * Math.abs(i)) * fade, 0, 'hyper-beam');
          spr(to[0], to[1], wE * 0.8, WHITE, a * 0.6 * fade, 0, 'hyper-beam');
          { const rq = (ba * 2.6) % 1, pts = []; for (let i = 0; i <= 30; i++) { const an = Math.PI + i / 30 * Math.PI; pts.push([to[0] + Math.cos(an) * wE * (1 + 2.4 * rq), to[1] + Math.sin(an) * wE * (0.5 + 1.1 * rq)]); } line(pts, GOLD, a * fade * (1 - rq) * 0.9, Math.max(2, U * 0.06 * (1 - rq)), 0, 'hyper-beam'); }
          st.kick = Math.max(st.kick, ba < 0.1 ? 2.2 : 1.3 - 0.6 * q);      // the recoil: the whole layer kicks when it fires, and keeps shaking
        }
        if (ba < 0.16) { const fq = ba / 0.16, ea = 0.3 * (1 - fq) * a, d = 0.06 * W; if (trace) ops.push({ k: 'e', a: ea, tag: 'flash-edge' }); ctx.globalAlpha = 1; for (const [xa, ya, xb, yb, rx, ry, rw, rh] of [[0, 0, d, 0, 0, 0, d, H], [W, 0, W - d, 0, W - d, 0, d, H], [0, 0, 0, d, 0, 0, W, d], [0, H, 0, H - d, 0, H - d, W, d]]) { const g = ctx.createLinearGradient(xa, ya, xb, yb); g.addColorStop(0, css(CRIMSON, ea)); g.addColorStop(1, css(CRIMSON, 0)); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); } }
        // what it leaves along the bottom: fire that rises and dies
        for (let i = 0; i < 80; i++) { const h = hash(i * 4.7), born = h * HYPER, age = ba - born; if (age < 0 || age > 0.6) continue; const s2 = born / HYPER, e2 = s2 * s2 * (3 - 2 * s2), bx = (0.5 - dir * 0.42 + dir * 0.84 * e2) * W, k2 = 1 - age / 0.6; spr(bx + (hash(i * 9.3) - 0.5) * U * 4.5 * (0.3 + age), ey - U * (0.2 + 6.5 * age * (0.4 + h)), U * (0.09 + 0.14 * h) * (0.5 + pw), i % 3 ? CRIMSON : i % 2 ? GOLD : WHITE, a * k2 * k2 * 0.9, 0, 'hyper-beam'); }
      }
    }
    // DEC 9, THE HYPER BEAM'S NEW LOOK (after the three concept pictures he picked: previews/beam/beam-B, -A, -C). The plasma is
    // js/v9/hyper-fx.js's (one WebGL picture under everything here): the ball of the charge, the beam's white core in its winding
    // sheath, the shockwave rings, the furnace in his mouth, the light on his face and hands, the dark red room. Over it, crisp, this
    // layer's own: the embers that spiral in, the crimson lightning, the sparks the beam throws, the embers in the air.
    //   the charge (B): the ball in front of his mouth.   the beam at the camera (A): from his mouth down the picture, huge at the
    //   bottom.   his head turned (C): a long blast to that side with a flare and rings where it lands.
    // DEC 24 (evening), "hyper beam definitely needs to be improved. On the look of it": what makes it a jewel, not a lamp. Two gold
    // ribbons and a crystal one wind round the plasma, engraved hoops of gold run down it, and a wide ruby and gold glow
    // stands round the whole length. It starts under his lip, so nothing of it lies on his mouth or his eyes.
    const FOIL = [0.86, 0.48, 0.05];
    function finery(ba, al, U, mp, dx, dy, nx, ny, wAt, front) {
      if (al < 0.02) return;
      const grow = clamp(ba / 0.22), end = 0.99 * grow;
      const off = (p) => p[1] < mp[1] + U * 0.28 && Math.hypot((p[0] - A.x) / A.rx, (p[1] - A.y) / A.ry) < 1.06;      // on his face
      const at = (s, k) => { const w = wAt(s) * k; return [mp[0] + dx * s + nx * w, mp[1] + dy * s + ny * w]; };
      // the glow round it, soft and wide
      for (let i = 1; i <= 6; i++) { const s = (0.12 + 0.15 * i) * grow, p = at(s, 0); if (off(p)) continue; spr(p[0], p[1], wAt(s) * 2.5, i % 2 ? CRIMSON : GOLD, al * 0.2, 0, 'hyper-beam'); }
      // the ribbons: near the front they are bright and thick, behind it thin and dim
      for (let r = 0; r < 2; r++) {
        const col = FOIL, turn = r * TAU / 2 - ba * 9, n = 84;
        let run = [], side = 0;
        const put = () => { if (run.length > 1) { const s = run[run.length - 1][2]; line(run, col, al * (side > 0 ? 0.62 : 0.18), Math.max(1.4, U * (0.012 + 0.022 * s * (0.4 + 0.6 * front)) * (side > 0 ? 1 : 0.5)), 0, 'hyper-beam'); ctx.globalCompositeOperation = 'lighter'; } };      // (in front it is metal: laid over the plasma, not added to it, or it burns out to white)
        for (let i = 0; i <= n; i++) {
          const s = 0.08 + (end - 0.08) * i / n; if (s <= 0.08 && i) break;
          const ph = turn + 11 * Math.pow(s, 0.62), p = at(s, 1.16 * Math.sin(ph)), sd = Math.cos(ph) > 0 ? 1 : -1;
          p.push(s); if (off(p)) { put(); run = []; continue; }
          if (sd !== side) { if (run.length) run.push(p); put(); run = []; side = sd; }
          run.push(p);
        }
        put();
      }
      // the hoops: a ring seen from the side, growing as it runs at the picture
      for (let i = 0; i < 4; i++) {
        const q = (ba * 1.25 + i / 4) % 1, s = 0.1 + 0.88 * q * q; if (s > end) continue;
        const c0 = at(s, 0), w = wAt(s) * 1.45, l = Math.hypot(dx, dy) || 1, d = w * 0.3, pts = [];
        for (let j = 0; j < 48; j++) { const g = j / 48 * TAU; pts.push([c0[0] + nx * w * Math.cos(g) + dx / l * d * Math.sin(g), c0[1] + ny * w * Math.cos(g) + dy / l * d * Math.sin(g)]); }
        if (pts.some(off)) continue;
        line(pts, i % 2 ? GOLD : CRIMSON, al * 0.5 * Math.sin(Math.PI * clamp(0.12 + 0.88 * q)), Math.max(1.4, U * (0.012 + 0.03 * s)), 0, 'hyper-beam', true);
      }
    }
    function hyperFx(t, a, c, sp, U, W, H, mp, G) {
      const hT = fxT('hyper'), ba = sp && sp.name === 'hyper' && sp.age !== null && sp.age !== undefined ? sp.age * hT.speed : -1, live = ba >= 0 && ba < HYPER_FX + 0.6, on = live && ba < HYPER_FX;
      if (!(c > 0) && !live) { st.fxDim = 0; return; }
      const pw = clamp(sp && sp.power || 1, 0.15, 1), q = clamp(ba / HYPER_FX), fade = on ? Math.min(1, ba / 0.05) * (1 - ss(0.84, 1, q)) : 0, after = live && !on ? 1 - (ba - HYPER_FX) / 0.6 : 0;
      // which way it goes: at the camera, or (his head turned) to that side
      const o = A.proj([0, 0, 0]), f1 = A.proj([0, 0, 1]), fwx = (f1[0] - o[0]) / U, fwy = (f1[1] - o[1]) / U, front = 1 - ss(0.30, 0.52, Math.abs(fwx));
      const dir = A.x < W / 2 ? 1 : -1, sw = q * q * (3 - 2 * q), fl = 0.9 + 0.1 * Math.sin(ba * 110);
      const tf = [(0.5 - dir * 0.27 + dir * 0.54 * sw) * W, 0.995 * H];      // (at the camera: down the picture, and across its bottom, where chat is)
      const sx = fwx >= 0 ? W * 0.93 : W * 0.07, tsd = [sx, clamp(mp[1] + clamp(fwy / Math.max(0.3, Math.abs(fwx)), -0.35, 0.5) * Math.abs(sx - mp[0]) + U * 0.2, 0.08 * H, 0.92 * H)];
      const to = [lerp(tsd[0], tf[0], front), lerp(tsd[1], tf[1], front)];
      const w0 = U * (0.20 + 0.20 * pw) * fl, wE = lerp(U * (0.80 + 0.62 * pw), Math.min(U * (2.6 + 3.8 * pw), 0.36 * W), front) * fl;      // (huge where it lands, never the whole width)
      const kx = st.kx || 0, ky = st.ky || 0;
      // DEC 10: the music's pulse (the page hands it over with beat(); without one, a steady 128 a minute): the beam's width and its mouth shockwaves ride it
      const beat = c > 0 || on ? (BEAT !== null ? clamp(BEAT) : Math.pow(1 - ((t * 128 / 60) % 1), 3)) : 0;
      // the room goes dark and red (eased: never a jump)
      const dimTo = c > 0 ? 0.30 + 0.62 * c : on ? Math.max(0.55, 0.95 * fade) : 0.6 * after;
      st.fxDim = (st.fxDim || 0) + (dimTo - (st.fxDim || 0)) * 0.22;
      const hands = []; if (HN && HN.hands) for (const h of HN.hands) if (hands.length < 2 && h.k > 0.05 && !h.held) hands.push([h.x + kx, h.y + ky, h.r * 1.25, clamp(h.k)]);
      if (trace) ops.push({ k: 'fx', tag: 'hyper-fx', c, beam: fade, front, dim: st.fxDim });
      drawn++;
      G.draw(ctx, { W, H, t, mouth: [mp[0], mp[1]], unit: on ? U * 0.3 : U,      // (the flare round its start is kept small: it sits on his mouth, not over his nose and eyes)
        charge: c, beam: fade, age: Math.max(0, ba), to: [to[0] + kx, to[1] + ky], front, w0, wE, head: [A.x + kx, A.y + ky, A.rx, A.ry], hands, dim: st.fxDim, lite: Math.max(0.75 * c, fade, 0.4 * after), alpha: a, beat,
        back: BACK, backFlip: BACKFLIP, shake: [kx, ky], ca: on ? (ba < 0.3 ? 1 : 0.4) + 0.4 * beat : 0.2 * c * c });      // (DEC 10: over a picture of this page, the Mask's world, it is bent, shaken and lit: js/v9/hyper-fx.js)
      // the plasma's heart is white light; seen on a phone it hid the host. It is toned to molten gold, a thin white thread left in it.
      if (on && fade > 0.02) {
        const ex = to[0] - mp[0], ey = to[1] - mp[1], el = Math.hypot(ex, ey) || 1, px = -ey / el, py = ex / el;
        ctx.save(); ctx.globalCompositeOperation = 'source-atop';      // (only what is lit already: nothing is painted on him)
        for (const [k, al2] of [[0.62, 0.2], [0.42, 0.24], [0.26, 0.24]]) {
          const m = ctx.createLinearGradient(mp[0], mp[1], to[0], to[1]); m.addColorStop(0, 'rgba(255,158,38,0)'); m.addColorStop(0.22, 'rgba(255,158,38,1)'); m.addColorStop(1, 'rgba(255,158,38,1)');
          ctx.globalAlpha = a * fade * al2; ctx.fillStyle = m; ctx.beginPath();
          ctx.moveTo(mp[0] + px * w0 * k, mp[1] + py * w0 * k); ctx.lineTo(to[0] + px * wE * k, to[1] + py * wE * k); ctx.lineTo(to[0] - px * wE * k, to[1] - py * wE * k); ctx.lineTo(mp[0] - px * w0 * k, mp[1] - py * w0 * k); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
      // ---- embers in the air (they keep off his eyes and mouth)
      { const E = Math.max(0.55 * c, fade, after);
        for (let i = 0; i < 96; i++) { const h = hash(i * 2.17), h2 = hash(i * 7.31), h3 = hash(i * 4.43), ph = (t * (0.10 + 0.22 * h) + h2) % 1, big = h > 0.86 ? 2.6 : 1;
          spr((h3 + 0.05 * Math.sin(t * 1.3 + i)) * W, H * (1.03 - ph * (0.5 + 0.55 * h)), U * (0.02 + 0.05 * h2 * h2) * big, i % 4 === 0 ? WHITE : i % 2 ? GOLD : CRIMSON, a * E * Math.sin(Math.PI * ph) * (0.6 + 0.4 * Math.sin(t * (9 + 7 * h) + i)) * (big > 1 ? 0.45 : 0.85), 1, 'hyper-ember'); } }
      // ---- THE CHARGE: embers and lines that spiral into the ball, crimson lightning off it
      if (c > 0) {
        const S0 = [mp[0], mp[1] + U * (0.10 + 0.34 * c)], Rs = U * (0.26 + 0.62 * c) * hT.size, hot = mix(CRIMSON, WHITE, c * c), n = Math.round(30 + 40 * c);
        const at = (ang, R) => [S0[0] + Math.cos(ang) * R, S0[1] + Math.sin(ang) * R * 0.92];
        for (let i = 0; i < n; i++) {
          const h = hash(i * 3.71), h2 = hash(i * 9.13), h3 = hash(i * 5.77), ph = (t * (0.35 + 1.0 * c) * (0.6 + 0.8 * h) + h2) % 1, e = Math.pow(ph, 1.8);
          const R = (e2) => Rs * 1.02 + (1 - e2) * U * (1.5 + 5.4 * h2), an = (e2) => h * TAU + i + 2.3 * e2, p = at(an(e), R(e));
          const al = a * (0.25 + 0.75 * c) * Math.min(1, ph * 5) * (0.35 + 0.65 * e) * (p[1] < mp[1] - U * 0.1 && Math.hypot((p[0] - A.x) / A.rx, (p[1] - A.y) / A.ry) < 1.08 ? 0.1 : 1);      // (never over his face)
          spr(p[0], p[1], U * (0.03 + 0.05 * h3) * (0.6 + 0.7 * e), i % 7 === 0 ? WHITE : i % 4 === 0 ? GOLD : CRIMSON, al, 0, 'hyper-charge');
          if (i % 3 === 0 && ph > 0.08) { const e0 = Math.max(0, e - 0.05 - 0.07 * c); line([at(an(e0), R(e0)), at(an((e0 + e) / 2), R((e0 + e) / 2)), p], i % 2 ? CRIMSON : hot, al * 0.8, Math.max(1.2, U * (0.010 + 0.014 * c)), 0, 'hyper-charge'); }
        }
        const arcs = Math.round(2 + 7 * c), tick = Math.floor(t * 24);            // the lightning: it jumps every frame or two, never held
        const bolt = (from, to2, s0, jit, w2, col) => { const pts = [], steps = 8, bx = to2[0] - from[0], by = to2[1] - from[1], bl = Math.hypot(bx, by) || 1;
          for (let j = 0; j <= steps; j++) { const qq = j / steps, jj = j > 0 && j < steps ? (hash(s0 + j * 2.3) - 0.5) * jit * (0.4 + Math.sin(Math.PI * qq)) : 0; pts.push([from[0] + bx * qq - by / bl * jj, from[1] + by * qq + bx / bl * jj]); }
          line(pts, col, a * (0.45 + 0.55 * c) * (0.55 + 0.45 * hash(s0 + 9)), w2, 0, 'hyper-arc'); return pts; };
        for (let k = 0; k < arcs; k++) {
          const s0 = tick * 13.7 + k * 5.1, a0 = hash(s0) * TAU, from = at(a0, Rs * 0.96), a1 = a0 + (hash(s0 + 2) - 0.5) * 1.3, far = Rs + U * (0.5 + (1.2 + 2.2 * c) * hash(s0 + 4));
          const hand = HN && HN.hands && HN.hands.length && k % 3 === 0 ? HN.hands[k % HN.hands.length] : null;
          const end = hand && hand.k > 0.05 ? [hand.x + (hash(s0 + 6) - 0.5) * hand.r, hand.y + (hash(s0 + 7) - 0.5) * hand.r] : k % 4 === 1 ? rim(-Math.PI * hash(s0 + 2), 1.0) : at(a1, Math.sin(a1) < -0.15 ? Rs + U * 0.35 : far);      // (never up across his eyes)
          const pts = bolt(from, end, s0, U * 0.42, Math.max(1.4, U * (0.014 + 0.02 * c)), k % 3 ? mix(CRIMSON, WHITE, 0.25) : hot);
          if (c > 0.3) { const m = pts[4 + (k % 3)], ab = a1 + (hash(s0 + 11) - 0.5) * 2.2; bolt(m, [m[0] + Math.cos(ab) * U * (0.5 + 0.9 * hash(s0 + 12)), m[1] + Math.sin(ab) * U * (0.5 + 0.9 * hash(s0 + 13))], s0 + 31, U * 0.22, Math.max(1.1, U * 0.011), CRIMSON); }      // a fork
        }
        for (let k = 0; k < 3; k++) { const s0 = tick * 7.3 + k * 3.9, a0 = hash(s0) * TAU, pts = []; for (let j = 0; j <= 7; j++) pts.push(at(a0 + j * 0.13, Rs * (0.97 + 0.09 * (hash(s0 + j * 1.7) - 0.5)))); line(pts, WHITE, a * (0.3 + 0.5 * c) * hash(s0 + 5), Math.max(1.2, U * 0.012), 0, 'hyper-arc'); }      // short ones that crawl over the ball
        if (c >= 0.999) { const pu = 0.55 + 0.45 * Math.sin(t * 26);      // full: a pulsing "ready" crown of six jagged white bolts off the ball (DEC 10: never a straight line, it read as a glitch)
          for (let k = 0; k < 6; k++) { const s0 = tick * 3.1 + k * 7.7, ang = k * TAU / 6 + (hash(s0) - 0.5) * 0.7, L = U * (1.0 + 1.3 * pu) * (0.6 + 0.6 * hash(s0 + 1)), pts = [];
            for (let j = 0; j <= 6; j++) { const qq = j / 6, r = Rs * 0.9 + L * qq, jj = (hash(s0 + j * 1.9) - 0.5) * U * 0.26 * Math.sin(Math.PI * Math.min(1, qq + 0.15)); pts.push([S0[0] + Math.cos(ang) * r - Math.sin(ang) * jj, S0[1] + Math.sin(ang) * r * 0.92 + Math.cos(ang) * jj]); }
            line(pts, WHITE, a * pu * 0.8, Math.max(1.5, U * 0.022), 0, 'hyper-ready'); } }
      }
      if (!live) return;
      // ---- THE BEAM: the sparks it throws
      const dx = to[0] - mp[0], dy = to[1] - mp[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux, wAt = (s) => (w0 + (wE - w0) * Math.pow(clamp(s), lerp(0.8, 1.2, front))) * (1 + 0.3 * front * clamp(s)) * hT.size;      // (fine controls: the plasma's own width is scaled in js/v9/hyper-fx.js)
      if (on) {
        if (trace) ops.push({ k: 'hbeam', from: [mp[0], mp[1]], to, a: 0.9 * fade, age: ba, w: wE, tag: 'hyper-beam', front });
        finery(ba, a * fade, U, mp, dx, dy, nx, ny, wAt, front);
        for (let i = 0; i < 120; i++) {      // off its sides: they fly out and on with it (at the camera: they grow)
          const h = hash(i * 5.3), h2 = hash(i * 11.9), h3 = hash(i * 3.1), sd = i % 2 ? 1 : -1, s0 = 0.04 + 0.8 * h3, al0 = a * fade * (0.5 + 0.5 * h);
          const P = (ph) => { const s = s0 + 0.28 * ph * (0.4 + s0), out = wAt(s) * (0.9 + 1.9 * ph * (0.5 + h)); return [mp[0] + dx * s + nx * out * sd, mp[1] + dy * s + ny * out * sd + U * 1.2 * ph * ph * (1 - front), s]; };
          const ph = (ba * (1.1 + 1.6 * h) + h2) % 1, p = P(ph), size = U * (0.03 + 0.05 * h2) * (1 + 2.2 * p[2] * p[2] * front);
          spr(p[0], p[1], size, i % 7 === 0 ? CRIMSON : i % 3 ? GOLD : WHITE, al0 * (1 - ph), 0, 'hyper-beam');
          if (ph > 0.07) { const p0 = P(ph - 0.07); line([[p0[0], p0[1]], [p[0], p[1]]], i % 3 ? CRIMSON : GOLD, al0 * (1 - ph) * 0.7, Math.max(1.2, size * 0.3), 0, 'hyper-beam'); }
        }
        if (front < 0.7) for (let i = 0; i < 80; i++) {      // where the side blast lands: debris thrown back off the spot
          const h = hash(i * 4.9), h2 = hash(i * 8.3), h3 = hash(i * 2.3), ph = (ba * (1.3 + 1.5 * h) + h2) % 1, ang = Math.atan2(-uy, -ux) + (h3 - 0.5) * 2.9, r = U * (0.3 + 4.4 * ph * (0.35 + h)), al = a * fade * (1 - front) * (1 - ph) * (0.5 + 0.5 * h2);
          const px = to[0] + Math.cos(ang) * r, py = to[1] + Math.sin(ang) * r + U * 1.6 * ph * ph, r0 = Math.max(0, r - U * 0.5);
          spr(px, py, U * (0.035 + 0.06 * h2), i % 3 ? GOLD : WHITE, al, 0, 'hyper-beam'); line([[to[0] + Math.cos(ang) * r0, to[1] + Math.sin(ang) * r0 + U * 1.6 * ph * ph], [px, py]], i % 2 ? GOLD : CRIMSON, al * 0.7, Math.max(1.2, U * 0.014), 0, 'hyper-beam');
        }
        // the muzzle flare: a hard star on his mouth for the first frames
        if (ba < 0.16) { const fq = ba / 0.16; spr(mp[0], mp[1], U * (0.9 + 1.4 * fq), mix(CRIMSON, WHITE, 0.6), a * (1 - fq) * 0.6, ba, 'flash'); for (let i = 0; i < 8; i++) { const ang = i * 0.785 + 0.3, L2 = U * (0.8 + 2.4 * fq); line([[mp[0] + Math.cos(ang) * U * 0.3, mp[1] + Math.sin(ang) * U * 0.3], [mp[0] + Math.cos(ang) * L2, mp[1] + Math.sin(ang) * L2]], WHITE, a * (1 - fq) * 0.9, Math.max(1.6, U * 0.04 * (1 - fq)), ba, 'hyper-beam'); } }
        st.kick = Math.max(st.kick, ba < 0.12 ? 2.2 : 1.5 - 0.5 * q);      // the recoil: the whole layer kicks when it fires, and keeps shaking
      }
      if (ba < 0.16) { const fq = ba / 0.16, ea = 0.3 * (1 - fq) * a, d = 0.06 * W; if (trace) ops.push({ k: 'e', a: ea, tag: 'flash-edge' }); ctx.globalAlpha = 1; for (const [xa, ya, xb, yb, rx, ry, rw, rh] of [[0, 0, d, 0, 0, 0, d, H], [W, 0, W - d, 0, W - d, 0, d, H], [0, 0, 0, d, 0, 0, W, d], [0, H, 0, H - d, 0, H - d, W, d]]) { const g = ctx.createLinearGradient(xa, ya, xb, yb); g.addColorStop(0, css(CRIMSON, ea)); g.addColorStop(1, css(CRIMSON, 0)); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); } }
      // what it leaves along the bottom (at the camera): fire that rises and dies
      if (front > 0.3) for (let i = 0; i < 80; i++) { const h = hash(i * 4.7), born = h * HYPER_FX, age = ba - born; if (age < 0 || age > 0.6) continue; const s2 = born / HYPER_FX, e2 = s2 * s2 * (3 - 2 * s2), bx = (0.5 - dir * 0.27 + dir * 0.54 * e2) * W, k2 = 1 - age / 0.6; spr(bx + (hash(i * 9.3) - 0.5) * U * 5.5 * (0.3 + age), 0.99 * H - U * (0.2 + 6.5 * age * (0.4 + h)), U * (0.09 + 0.14 * h) * (0.5 + pw), i % 3 ? CRIMSON : i % 2 ? GOLD : WHITE, a * front * k2 * k2 * 0.9, 0, 'hyper-beam'); }
    }
    function handsLayer(t, a) {
      if (!HN || !HN.hands) return;
      const U = A.unit, v9 = B.v9 || {};
      for (const h of HN.hands) {
        const k = a * clamp(h.k) * (h.held ? 0.5 : 1); if (k < 0.02) continue;
        // a faint glove of light on a hand that is in the fight; it flares when the hand is fast enough to swat
        const fast = ss(0.5, 1.2, h.speed), fist = h.pose === 'fist' ? clamp(v9.charge || 0) : 0;
        spr(h.x, h.y, h.r * (1.5 + 0.6 * fast + 0.5 * fist), fist > 0 ? mix(CRIMSON, WHITE, fist) : CRIMSON, k * (0.16 + 0.34 * fast + 0.4 * fist), 1, 'glove');
        if (fast > 0.05) { const l = Math.hypot(h.vx, h.vy) || 1, n = 5; for (let i = 1; i <= n; i++) spr(h.x - h.vx / l * h.r * 0.7 * i, h.y - h.vy / l * h.r * 0.7 * i, h.r * (1.0 - 0.13 * i), i % 2 ? WHITE : CRIMSON, k * fast * (0.4 - 0.06 * i), 1, 'glove'); }
        if (fist > 0.02) for (let i = 0; i < 8; i++) { const ph = (t * 2.4 + i / 8) % 1, ang = i * 0.785 + t * 3; spr(h.x + Math.cos(ang) * h.r * 2.2 * (1 - ph), h.y + Math.sin(ang) * h.r * 2.2 * (1 - ph), U * 0.04, WHITE, k * fist * ph, 1, 'glove'); }
      }
      void t;
    }
    // ---- the bars, above his head (they glide after him; they never sit on his face and never leave the free part)
    function barsLayer(t, a, dt) {
      const boss = B.boss, chat = B.chat, E = B.ending, U = A.unit;
      // While a film plays the host is small under it (js/v9/camera-view.js): the bars stand beside that window, never behind the film.
      let film = false; try { film = (root.RVCameraView?.film?.()?.s ?? 1) < 0.7; } catch (e) { /* no film */ }
      const bw = film ? 444 * K : clamp(U * 3.5, 450 * K, 540 * K), ph = 168 * K;
      // above his head (the place he asked for); `bars` 0..1 slides them down to under his chin for a layout that has something up there
      const above = (A.over ?? A.top - U * 0.16) - ph, under = A.y + A.ry * 1.12 + 26 * K;
      let tx = clamp(A.x - bw / 2, (SAFE.x0 + 14) * K, SAFE.x1 * K - bw - 14 * K), ty = clamp(lerp(above, under, st.place), (SAFE.y0 + 12) * K, (SAFE.y1 - 12) * K - ph);
      if (film) { tx = 470 * K; ty = 744 * K; }
      if (!st.bar || Math.hypot(st.bar.x - tx, st.bar.y - ty) > A.H * 0.25) st.bar = { x: tx, y: ty, chatX: 0, chatY: 0 };
      else { const k = 1 - Math.exp(-dt / 0.22); st.bar.x += (tx - st.bar.x) * k; st.bar.y += (ty - st.bar.y) * k; }
      const sh = st.kick > 0.02 ? st.kick : 0, x0 = Math.round(st.bar.x + (hash(Math.floor(t * 40)) - 0.5) * 10 * K * sh), y0 = Math.round(st.bar.y + (hash(Math.floor(t * 40) + 9) - 0.5) * 8 * K * sh);
      let aB = a, aC = a, shatter = -1, who = null;
      if (B.phase === 'intro') { let q = ss(0, 0.5, B.phaseT); const ty0 = titleY(); if (ty0 - 70 * K < y0 + ph + 10 * K && ty0 + 80 * K > y0 - 8 * K) q = Math.min(q, ss(0, 0.35, 0.35 - (B.introLeft || 0))); aB *= q; aC *= q; }      // the title first, where both want one place
      if (E) {
        const out = E.winner === null ? 1 - ss(0, 1, E.t) : 1 - ss(3.2, 3.9, E.t); aB *= out; aC *= out;
        if (E.winner === 'boss') { shatter = clamp(E.t / 1.0); who = 'chat'; } else if (E.winner === 'chat') { shatter = clamp(E.t / 1.0); who = 'boss'; }
      }
      st.bar.chatX = x0 + bw * 0.5; st.bar.chatY = y0 + 77 * K;
      // The roll call board is glass over a camera: the fight's box leaves while the names are read, and comes back after.
      let board = false; try { board = !!root.VTRollcall?.boardUp?.(); } catch (e) { /* no board */ }
      st.away = clamp((st.away || 0) + (board ? dt / 0.2 : -dt / 0.3)); aB *= 1 - st.away; aC *= 1 - st.away;
      if (st.away >= 1) st.plate = null;
      if (aB <= 0.01 && aC <= 0.01) return;
      const pct = (v) => Math.max(0, Math.ceil(v * 100)) + '%', stage = boss.stage;
      const bossCol = stage === 'demon' ? mix(DEEP, [1, 0.3, 0.1], 0.5 + 0.5 * Math.sin(t * 9)) : DEEP;
      // the plate: a dark panel with a chrome hairline and a crimson edge, so the bars read on any room and over anything of his layout
      { const pa = Math.max(aB, aC), px = x0 - 14 * K, py = y0 - 8 * K, pw = bw + 28 * K, phh = ph + 10 * K; st.plate = { x: px, y: py, w: pw, h: phh };
        if (trace) ops.push({ k: 'plate', x: px, y: py, w: pw, h: phh, a: 0.86 * pa, tag: 'plate' });
        drawn++;
        ctx.save(); ctx.globalAlpha = pa; ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 18 * K;
        const pg = ctx.createLinearGradient(0, py, 0, py + phh); pg.addColorStop(0, 'rgba(44,14,20,0.94)'); pg.addColorStop(0.3, 'rgba(17,8,11,0.93)'); pg.addColorStop(1, 'rgba(5,3,4,0.92)');
        ctx.fillStyle = pg; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(px, py, pw, phh, 10 * K); else ctx.rect(px, py, pw, phh); ctx.fill(); ctx.shadowBlur = 0;
        { const m = ctx.createLinearGradient(px, py, px + pw, py + phh); m.addColorStop(0, '#fff0b8'); m.addColorStop(0.3, '#c98a2c'); m.addColorStop(0.55, '#ffe49a'); m.addColorStop(0.8, '#8a5214'); m.addColorStop(1, '#ffdc8a'); ctx.lineWidth = 2.5 * K; ctx.strokeStyle = m; ctx.stroke(); }
        ctx.lineWidth = 1 * K; ctx.strokeStyle = 'rgba(255,214,140,0.22)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(px + 5 * K, py + 5 * K, pw - 10 * K, phh - 10 * K, 7 * K); else ctx.rect(px + 5 * K, py + 5 * K, pw - 10 * K, phh - 10 * K); ctx.stroke();
        ctx.restore(); }
      const shards = (bx, by, w, h, col, q) => { ctx.save(); ctx.globalAlpha = a * (1 - q); for (let i = 0; i < 12; i++) { const r = hash(i * 12.9 + 1), u0 = i / 12; ctx.save(); ctx.translate(bx + u0 * w + w / 24 + (r - 0.5) * 200 * K * q, by + h / 2 + (100 + 480 * r) * K * q * q); ctx.rotate((r - 0.5) * 5 * q); ctx.fillStyle = css(mix(col, [1, 1, 1], r * 0.5)); ctx.fillRect(-w / 24, -h / 2, w / 12 - 2 * K, h); ctx.restore(); } ctx.restore(); drawn++; };
      // BOSS
      const by = y0 + 28 * K, bh = 30 * K, bwid = bw - 10 * K;
      if (who === 'boss' && shatter >= 0) { if (shatter < 1) shards(x0, by, bwid, bh, bossCol, shatter); }
      else {
        const lw = text('BOSS', x0 + 4 * K, y0 + 21 * K, { size: 22, col: '#ffd98a', track: 5, a: aB, stroke: 2 });
        if (stage !== 'whole') text(stage === 'demon' ? 'DEMON MODE' : 'CRACKED', x0 + lw + 22 * K, y0 + 20 * K, { size: 19, col: stage === 'demon' ? '#ff5a2a' : '#ffc46b', track: 2.5, a: aB, stroke: 2, glow: stage === 'demon' ? '#ff2a00' : null });
        text(pct(boss.shown), x0 + bw, y0 + 22 * K, { size: 30, align: 'right', a: aB, stroke: 2 });
        bar(x0, by, bwid, bh, Math.min(boss.shown, boss.hp), boss.shown, bossCol, { hit: boss.hit || 0, heal: boss.heal || 0, marks: [0.5, 0.2], a: aB });
      }
      // CHAT
      const cy = y0 + 68 * K, chh = 18 * K, cx0 = x0 + 74 * K, cw = bw - 74 * K - 70 * K;
      if (who === 'chat' && shatter >= 0) { if (shatter < 1) shards(cx0, cy, cw, chh, CHROME, shatter); }
      else {
        text('CHAT', x0 + 4 * K, cy + 16 * K, { size: 19, col: '#ffd98a', track: 4, a: aC, stroke: 2 });
        bar(cx0, cy, cw, chh, Math.min(chat.shown, chat.hp), chat.shown, CHROME, { hit: chat.hit || 0, a: aC });
        text(pct(chat.shown), x0 + bw, cy + 17 * K, { size: 22, align: 'right', a: aC, stroke: 2 });
      }
      // the one call to action (the engine's own words), and who is in front
      if (B.prompt && !E) {
        const p = 0.93 + 0.07 * Math.sin(t * TAU * 0.8);
        text('»', x0 + 2 * K + 4 * K * Math.sin(t * TAU * 0.8), y0 + 150 * K, { size: 56, col: '#ffd98a', a: aB * p, stroke: 3 });
        text(String(B.prompt).toUpperCase(), x0 + 40 * K, y0 + 150 * K, { w: '800', size: 64, track: 2, col: '#fff3d0', a: aB * p, stroke: 4, fit: (bw - 44 * K) / K });
        if (B.top && B.top.length && B.phase === 'fight') { let px = x0 + bw - 92 * K; for (let i = Math.min(3, B.top.length) - 1; i >= 0; i--) { const v = B.top[i].viewer; disc(picOf(v), px - 11 * K, y0 + 13 * K, 10 * K, i === 0 ? '#ffd27a' : i === 1 ? '#e8e4e0' : '#c98a55', aB, v ? v.name : ''); px -= 26 * K; } }
      }
    }
    // 19 Dec sweep 2 (E3): the title's line. It was y 1356 of 1920, inside TikTok's chat column (the left side from ~64 %).
    // Now: under his chin when the block (about 70 px over and 80 px under the line) fits above CHAT_TOP 1152; else above
    // his head, never above the top band (y 297: TikTok's header, the waveform, the hype bar); else the lowest safe line.
    function titleY() {
      const up = 70 * K, down = 80 * K, floor = 1152 * K - down, roof = 297 * K + up;
      if (A.over) return Math.max(roof, A.over - down);      // GROUP CAMERA: above the frame with the people (js/v9/group-stage.js)
      const low = A.y + A.ry * 1.12 + 26 * K + up, under = low - floor < A.ry * 0.1 + 24 * K ? Math.min(low, floor) : low, over = A.top - A.unit * 0.16 - down;
      return under <= floor ? under : over >= roof ? over : floor;
    }
    function titlesLayer(t, a) {
      const E = B.ending, cx = SAFE.cx * K;
      if (B.phase === 'intro') {
        const q = ss(0, 0.35, B.phaseT) * (1 - ss(0, 0.5, 0.5 - (B.introLeft || 0))), sc = 1 + 0.25 * (1 - ss(0, 0.3, B.phaseT)), y = titleY();
        ctx.save(); ctx.translate(cx, y); ctx.scale(sc, sc);
        text('BOSS FIGHT', 0, 0, { w: '800', size: 104, align: 'center', track: 6, a: a * q, stroke: 10, glow: css(DEEP), fit: 800, tag: 'title', at: [cx, y] });
        ctx.restore();
        ctx.save(); ctx.globalAlpha = a * q; ctx.fillStyle = css(DEEP); ctx.fillRect(cx - 250 * K * q, y + 18 * K, 500 * K * q, 4 * K); ctx.restore();
        text('THE RAID GATHERS  ' + Math.ceil(B.introLeft || 0), cx, y + 60 * K, { w: '600', size: 32, align: 'center', track: 5, a: a * q, stroke: 6, col: css(CHROME), tag: 'title' });
      }
      if (E && E.winner) {
        const q = ss(0.25, 0.5, E.t) * (1 - ss(0, 1, E.stage === 'reform' ? E.k : 0)), sc = 1 + 0.35 * (1 - ss(0.25, 0.55, E.t)), y = titleY();
        const head = E.winner === 'boss' ? 'THE BOSS WINS' : 'THE RAID WINS', sub = E.text && E.text.toUpperCase() !== head ? E.text : '';
        ctx.save(); ctx.translate(cx, y); ctx.scale(sc, sc);
        text(head, 0, 0, { w: '800', size: 96, align: 'center', track: 5, a: a * q, stroke: 10, glow: css(E.winner === 'boss' ? DEEP : GOLD), fit: 820, tag: 'title', at: [cx, y] });
        ctx.restore();
        ctx.save(); ctx.globalAlpha = a * q; ctx.fillStyle = css(E.winner === 'boss' ? DEEP : GOLD); ctx.fillRect(cx - 270 * K * q, y + 18 * K, 540 * K * q, 4 * K); ctx.restore();
        if (sub) text(sub, cx, y + 58 * K, { w: '600', size: 30, align: 'center', track: 2, a: a * q, stroke: 6, col: css(CHROME), fit: 820, tag: 'title' });
        // the top 3 of the raid: a short board beside his head, on the side of the picture with more room (never on his face)
        const t3 = E.top3 || [], out = 1 - ss(0, 1, E.stage === 'reform' ? E.k : 0);
        if (t3.length) {
          const right = A.x < cx, bw = 330 * K, bx = right ? clamp(A.x + A.rx * 1.25, SAFE.x0 * K, SAFE.x1 * K - bw) : clamp(A.x - A.rx * 1.25 - bw, SAFE.x0 * K, SAFE.x1 * K - bw);
          const by = clamp(A.y - A.ry * 0.75, (SAFE.y0 + 150) * K, 900 * K), ha = a * ss(1.1, 1.5, E.t) * out, hh = (58 + 84 * t3.length) * K;
          if (ha > 0.01) {
            if (trace) ops.push({ k: 'plate', x: bx, y: by - 34 * K, w: bw, h: hh, a: 0.72 * ha, tag: 'board' });
            ctx.save(); ctx.globalAlpha = 0.72 * ha; ctx.fillStyle = 'rgba(10,6,5,0.9)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by - 34 * K, bw, hh, 12 * K); else ctx.rect(bx, by - 34 * K, bw, hh); ctx.fill(); ctx.fillStyle = css(DEEP); ctx.fillRect(bx, by - 34 * K, 5 * K, hh); ctx.restore();
            text('TOP RAIDERS', bx + 24 * K, by, { w: '700', size: 22, track: 5, a: ha, col: css(CHROME), tag: 'board' });
          }
          t3.forEach((r, i) => {
            const ra = a * ss(1.3 + i * 0.25, 1.6 + i * 0.25, E.t) * out, slide = -(1 - ss(1.3 + i * 0.25, 1.6 + i * 0.25, E.t)) * 40 * K * (right ? 1 : -1), yy = by + (62 + i * 84) * K, ring = i === 0 ? '#ffd27a' : i === 1 ? '#e8e4e0' : '#c98a55';
            if (ra <= 0.01) return;
            disc(picOf(r.viewer), bx + 58 * K + slide, yy, 30 * K, ring, ra, r.viewer.name);
            text('#' + (i + 1), bx + 104 * K + slide, yy - 8 * K, { w: '800', size: 22, col: ring, a: ra, stroke: 3, tag: 'board' });
            text('@' + r.viewer.name, bx + 104 * K + slide, yy + 22 * K, { w: '600', size: 25, a: ra, stroke: 3, fit: 205, tag: 'board' });
            text(Math.round((r.damage || 0) * 100) + '%', bx + bw - 18 * K + slide, yy - 8 * K, { w: '700', size: 20, align: 'right', col: 'rgba(255,240,225,0.8)', a: ra, stroke: 3, tag: 'board' });
          });
        }
      }
      // the hyper beam charging: its name and how full, beside his head (he sees when to let go)
      { const hy = B.v9 && B.v9.hyper; if (hy && hy.charging) { const c = clamp(hy.charge), p = beside(), full = c >= 1, bl = full ? 0.6 + 0.4 * Math.sin(t * 22) : 1, px = clamp(p[0], (SAFE.x0 + 120) * K, (SAFE.x1 - 120) * K);
        text('HYPER BEAM', px, p[1] - 14 * K, { w: '800', size: 30, align: 'center', track: 3, a: a * bl, stroke: 6, col: full ? '#fff' : css(mix(CRIMSON, [1, 1, 1], 0.3 + 0.5 * c)), glow: css(CRIMSON, 0.9), tag: 'hyper-word' });
        text(full ? 'LET GO!' : Math.round(c * 100) + '%', px, p[1] + 26 * K, { w: '800', size: full ? 34 : 38, align: 'center', track: 2, a: a * bl, stroke: 6, col: '#fff', tag: 'hyper-word' }); } }
      // the short words
      for (const p of pops) { const age = t - p.t0; if (age < 0 || age > 0.9) continue; const q = age / 0.9, sc = 1 + 0.4 * (1 - ss(0, 0.12, age)); ctx.save(); ctx.translate(p.x, p.y - 46 * K * q); ctx.scale(sc, sc); text(p.text, 0, 0, { w: '800', size: 34, align: 'center', track: 3, a: a * (1 - ss(0.55, 1, q)), stroke: 6, col: css(mix(p.col, [1, 1, 1], 0.35)), glow: css(p.col, 0.9), tag: 'pop', at: [p.x, p.y - 46 * K * q] }); ctx.restore(); }
    }
    /** the ending's light: the loser's side bursts ROUND his head (never on it), a thin light on the picture's edge */
    function endingLayer(t, a) {
      const E = B.ending; if (!E || !E.winner) return;
      const U = A.unit, et = E.t, col = E.winner === 'boss' ? CRIMSON : GOLD;
      if (et < 1.6) for (let i = 0; i < 54; i++) { const h1 = hash(i * 1.37), h2 = hash(i * 4.91), life = 0.7 + 0.9 * h2; if (et >= life) continue; const q = 1 - et / life, p = rim(h1 * TAU, 1.15 + (0.8 + 3.2 * h2) * (1 - Math.exp(-et * 2.6))); spr(p[0], p[1] + U * 0.8 * et * et, U * (0.04 + 0.06 * h2), i % 3 ? col : WHITE, a * q * q * 0.9, 1, 'end'); }
      if (E.winner === 'boss' && et > 1 && et < 8.5) for (let i = 0; i < 16; i++) { const h = hash(i * 3.3), h2 = hash(i * 8.1), ph = (t * (0.35 + 0.3 * h) + h2) % 1, p = rim(h * TAU, 1.12 + 0.1 * h2); spr(p[0], p[1] - U * 1.4 * ph, U * 0.045, i % 3 ? GOLD : WHITE, a * Math.sin(Math.PI * ph) * 0.7 * (1 - ss(7.5, 8.5, et)), 1, 'end'); }
      if (et < 0.2) { const ea = 0.28 * (1 - et / 0.2) * a, W = A.W, H = A.H, d = 0.05 * W; if (trace) ops.push({ k: 'e', a: ea, tag: 'flash-edge' }); ctx.globalAlpha = 1; for (const [xa, ya, xb, yb, rx, ry, rw, rh] of [[0, 0, d, 0, 0, 0, d, H], [W, 0, W - d, 0, W - d, 0, d, H], [0, 0, 0, d, 0, 0, W, d], [0, H, 0, H - d, 0, H - d, W, d]]) { const g = ctx.createLinearGradient(xa, ya, xb, yb); g.addColorStop(0, css(col, ea)); g.addColorStop(1, css(col, 0)); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); } }
    }

    // DEC 9, item 7: THE HYPER BEAM WITHOUT A FIGHT (camera mode: his plain camera + the overlay). The show hands the charge and the
    // shot (bs.v9.hyper.free); the same mouth layer draws them from his tracked mouth: the core and the arcs while it charges, the
    // beam, its recoil and its sounds. No bars, no missiles, no titles: nothing of a fight.
    let FREE = null, freeAge = 9, BEAT = null, BACK = null, BACKFLIP = false;
    function drawFree(c, anchor, t, k) {
      const hy = FREE.v9.hyper, b0 = root.performance ? root.performance.now() : 0, dt = lastT === null ? 1 / 30 : clamp(t - lastT, 0, 0.1);
      ctx = c; A = anchor; K = A.W / 1080; T = t;
      if (trace) ops.length = 0;
      drawn = 0;
      if (hy.firedAge < freeAge && hy.firedAge < 0.2) { cue(t, 'hyper', 1.3 + 0.9 * (hy.power || 1), 0.9); cue(t, 'boom', 1.2 + 1.0 * (hy.power || 1)); st.kick = 1; }
      freeAge = hy.firedAge;
      const keep = B;
      B = { phase: 'free', boss: { shake: 0 }, v9: FREE.v9, volleys: [], events: [], moves: { special: { name: 'hyper', age: hy.firedAge, power: hy.power || 1 } } };
      try {
        ctx.save();
        st.kick = Math.max(0, st.kick - dt * 2.4);
        const kx = (hash(Math.floor(t * 45)) - 0.5) * A.unit * 0.16 * st.kick, ky = (hash(Math.floor(t * 45) + 5) - 0.5) * A.unit * 0.16 * st.kick;
        st.kx = kx; st.ky = ky;
        lights(); ctx.setTransform(1, 0, 0, 1, kx, ky);
        mouthLayer(t, k);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.restore();
      } finally { B = keep; }
      lastT = t; free++;
      if (root.performance) ms += (root.performance.now() - b0 - ms) * 0.05;
    }
    let free = 0, pre = 0, preQ = null;
    // DEC 10, THE FIRST CHARGE OF THE NIGHT NEVER FREEZES: the browser prepares every kind of drawing the first time it is used
    // (the light pictures, the plasma's copy into this layer, the lightning's strokes, the edge flash), and that cost 80 - 150 ms
    // in the frame he first held the charge. It is paid here instead, on idle frames in camera mode: the light pictures a dozen a
    // frame, then ONE frame of each stage of the beam through the real drawing at 1.5 % (unseen), with no sound, no trace, no state kept.
    const PRE = [{ charge: 0.5, charging: true, firedAge: 1e9 }, { charge: 1, charging: true, firedAge: 1e9 }, { charge: 0, charging: false, firedAge: 0.05 }, { charge: 0, charging: false, firedAge: 0.6 }, { charge: 0, charging: false, firedAge: HYPER_FX + 0.2 }];
    function preWarm(c, anchor, t) {
      if (pre >= PRE.length || !c || !c.drawImage) return;
      if (!preQ) preQ = WARM_COLS.slice();
      if (preQ.length) { const m = anchor.mouth || [anchor.x, anchor.y], u = anchor.unit; c.globalAlpha = 0.004; for (let i = 0; i < 12 && preQ.length; i++) c.drawImage(sprite(preQ.shift()), m[0] - u, m[1] - u, 2 * u, 2 * u); c.globalAlpha = 1; return; }
      const G = fxl(); if (G && !G.ready()) { const s = G.stats(); if (!s.failed && !s.lost) return; }      // (after the plasma is made)
      const snap = Object.assign({}, st), keep = { cues: cues.length, freeAge, free, lastT, trace, ms, drawn, FREE };
      FREE = { v9: { cam: true, hyper: Object.assign({ free: true, power: 1 }, PRE[pre++]) } };
      try { trace = false; drawFree(c, anchor, t, 0.015); }
      finally { for (const k2 of Object.keys(st)) if (!(k2 in snap)) delete st[k2]; Object.assign(st, snap); cues.length = keep.cues; freeAge = keep.freeAge; free = keep.free; lastT = keep.lastT; trace = keep.trace; ms = keep.ms; drawn = keep.drawn; FREE = keep.FREE; }
    }
    /** camera mode's hook: once per drawn frame, after its own effects */
    function draw(c, anchor, t, k) {
      fxTunes();      // (fine controls: which effects a slider moved, read once a frame)
      if (k > 0) { const G = fxl(); if (G && !G.ready()) G.warm(c && c.canvas ? c.canvas.width : 1080, c && c.canvas ? c.canvas.height : 1920, c); }      // (DEC 9: the beam's plasma is made on idle frames, a little a frame)
      if ((!B || B.phase === 'idle') && FREE && k > 0 && anchor) { drawFree(c, anchor, t, k); return; }
      if ((!B || B.phase === 'idle') && k > 0 && anchor) preWarm(c, anchor, t);
      if (!B || B.phase === 'idle' || !(k > 0) || !anchor) { if (!B || B.phase === 'idle') { seen.clear(); st.pts.length = 0; st.bar = null; st.cracks.length = 0; fx.length = 0; pops.length = 0; st.blast = null; st.laserAt = -9; st.chargeOn = false; st.evT = -1e9; st.kick = 0; st.vol.clear(); st.hyOn = false; } lastT = t; return; }
      const b0 = root.performance ? root.performance.now() : 0;
      ctx = c; A = anchor; K = A.W / 1080; T = t;
      const dt = lastT === null ? 1 / 30 : clamp(t - lastT, 0, 0.1);
      if (trace) ops.length = 0;
      drawn = 0;
      ctx.save();
      events(t);
      st.kick = Math.max(0, Math.max(st.kick, B.boss.shake || 0) - dt * 2.4);
      const kx = (hash(Math.floor(t * 45)) - 0.5) * A.unit * 0.16 * st.kick, ky = (hash(Math.floor(t * 45) + 5) - 0.5) * A.unit * 0.16 * st.kick - (st.kick > 1.4 ? A.unit * 0.22 * (st.kick - 1.4) : 0);      // (over 1.4 = the hyper beam's recoil: the layer jumps up, away from the beam)
      st.kx = kx; st.ky = ky;
      lights(); ctx.setTransform(1, 0, 0, 1, kx, ky);
      auraLayer(t, k); missileLayer(t, k); fxLayer(t, k); mouthLayer(t, k); handsLayer(t, k); endingLayer(t, k);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ink(); barsLayer(t, k, dt); titlesLayer(t, k * (1 - (st.away || 0)));
      ctx.restore();
      lastT = t;
      if (root.performance) ms += (root.performance.now() - b0 - ms) * 0.05;
      void T;
    }
    return live = {
      attach(c) { cam = c; if (c && c.hooks && !c.hooks.includes(draw)) c.hooks.push(draw); return !!c; },
      detach() { if (cam && cam.hooks) { const i = cam.hooks.indexOf(draw); if (i >= 0) cam.hooks.splice(i, 1); } cam = null; try { FXL?.release?.(); } catch (e) { /* gone */ } FXL = undefined; },
      state(bs) { B = bs && bs.phase && bs.phase !== 'idle' ? bs : null; const hy = bs && bs.phase === 'idle' && bs.v9 && (bs.v9.cam === true || (bs.v9.hyper && bs.v9.hyper.world === true)) ? bs.v9.hyper : null; FREE = hy && hy.free === true && (hy.charging || (hy.firedAge >= 0 && hy.firedAge * fxT('hyper').speed < HYPER_FX + 0.7)) ? bs : null; if (!FREE) freeAge = 9; },
      /** DEC 9: how many frames of the hyper beam without a fight were drawn (a proof's readout) */
      freeDrawn: () => free,
      // Warm just the plasma. No director, fake attack, audio or audience draw.
      warmPlasma(){
        const g=fxl();
        if(!g||g.ready())return true;
        const s=g.stats();
        return s.failed||s.lost||g.warm(1080,1920);
      },
      /** DEC 10: true once every stage of the beam has been drawn once, unseen (preWarm) */
      warmed: () => pre >= PRE.length,
      /** DEC 10: the music's pulse for the beam (0..1; null = its own steady one) */
      beat(v) { BEAT = v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v); },
      /** DEC 10, the Mask's world: the picture the beam is drawn over (a canvas of this page; flip = it is shown mirrored). null = over a camera */
      backdrop(el, flip) { BACK = el || null; BACKFLIP = !!flip; },
      hands(r) { HN = r || null; },
      /** where the bars sit: 0 = above his head (the default) .. 1 = under his chin */
      setBars(v) { st.place = clamp(Number(v) || 0); },
      plate: () => st.plate && lastT !== null && B && B.phase !== 'idle' ? { ...st.plate } : null,
      missiles: () => st.pts.map((p) => ({ id: p.id, x: p.x, y: p.y, r: p.r })),
      takeCues() { return cues.splice(0); },
      draw, debug: { k: () => K * 1.5, ops, trace(v) { trace = !!v; }, st, seen, fx, pops },
      stats: () => ({ ms, drawn, sprites: sprites.size, made }),
      /** DEC 9: the beam's plasma (js/v9/hyper-fx.js): { ready, lost, failed, ms, draws, w, h }, or null where there is none */
      fxStats: () => (FXL ? FXL.stats() : null),
    };
  }
  /** where the bars of the fight on Face Cam stand, in the 720 x 1280 picture; null = none */
  const plate = () => { const p = live && live.plate(), k = live && live.debug.k(); return p && k ? { x: p.x / k, y: p.y / k, w: p.w / k, h: p.h / k } : null; };
  return { create, plate, LINGER, FLASH, LASER, HYPER, HYPER_FX, SAFE, WARM_COLS, spriteKey };
});
