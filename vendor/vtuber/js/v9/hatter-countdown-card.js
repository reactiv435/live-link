// HATTER COUNTDOWN, what is READ (js/v9/hatter-countdown.js is the brain, hatter-countdown-gl.js the tubes): a broadcast
// graphic in black, crimson and chrome, set in Chakra Petch (vendor/fonts, SIL OFL). Canvas text only: a viewer's name is
// never HTML. Everything sits inside TikTok's free area of a 1080 x 1920 picture (x 60 .. 930, y 200 .. 1436).
//   THE TOP BAND     the wordmark, THE SHOW STARTS IN and the time in chrome; ENERGY with the taps, gifts and new viewers.
//                    In the last ten the number takes the time's place, hit on the beat. At the zero: WE ARE LIVE.
//   THE RIDERS       a new viewer's name rides a tube into the mask on a chrome plate, then pops WELCOME @name at the socket.
//   THE LOWER THIRD  the engagement callouts, one at a time (TAP THE SCREEN, SEND GIFTS, GOLDEN BUZZER ...).
//   const card = VTHatterCard.create(canvas, { width, height });
//   card.draw(f, { t, pointAt(i, s) -> [x, y] (picture px), mirror })      card.clear()
(function (root) {
  'use strict';
  const HC = root.VTHatterCountdown;
  if (!HC) return;
  const FONT = '"Chakra Petch", "Bahnschrift", "Segoe UI", system-ui, sans-serif';
  const HERE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/js\/v9\/[^/]*$/, '') : '';
  let fontAsked = false;
  function loadFont() {
    if (fontAsked || typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return;
    fontAsked = true;
    try { const f = new FontFace('Chakra Petch', 'url(' + HERE + 'vendor/fonts/ChakraPetch-Bold.woff2) format("woff2")', { weight: '700' }); document.fonts.add(f); f.load().catch(() => null); } catch (e) { /* the fallback font */ }
  }
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const ease = (x) => 1 - Math.pow(1 - clamp01(x), 3);
  const sstep = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const C = HC.COPY;
  const SAFE = { L: 70, R: 920, T: 205, B: 1430 }, MID = (SAFE.L + SAFE.R) / 2;

  function create(canvas, { width = 1080, height = 1920 } = {}) {
    canvas.width = width; canvas.height = height;
    loadFont();
    const g = canvas.getContext('2d'), s = width / 1080, PW = width;
    const font = (px, w = 700) => { g.font = `${w} ${px}px ${FONT}`; };
    const space = (px) => { try { g.letterSpacing = px + 'px'; } catch (e) { /* no tracking */ } };
    function chrome(y0, y1) {
      const gr = g.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.40, '#e9e2de'); gr.addColorStop(0.53, '#7d716c'); gr.addColorStop(0.60, '#f6f1ee'); gr.addColorStop(1, '#a99d98');
      return gr;
    }
    /** chrome type with a dark edge and a crimson glow */
    function chromeText(txt, x, y, px, glow, align = 'center', sp = 0) {
      font(px); space(sp); g.textAlign = align; g.textBaseline = 'alphabetic';
      g.save(); g.shadowColor = 'rgba(255,24,36,' + (0.55 * glow).toFixed(3) + ')'; g.shadowBlur = px * 0.32 * glow; g.lineJoin = 'round';
      g.lineWidth = Math.max(2, px * 0.06); g.strokeStyle = 'rgba(10,2,3,0.92)'; g.strokeText(txt, x, y);
      g.restore();
      g.fillStyle = chrome(y - px * 0.82, y + px * 0.06); g.fillText(txt, x, y);
      space(0);
    }
    function plain(txt, x, y, px, col, align = 'center', sp = 0) { font(px); space(sp); g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = col; g.fillText(txt, x, y); space(0); }
    function rrect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
    const mmss = (sec) => { const n = Math.max(0, Math.ceil(sec)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };

    // ---------------------------------------------------------------- the top band
    function topBand(f, a) {
      if (a <= 0.003) return;
      g.globalAlpha = a;
      // a soft dark oval behind the words only (the tubes and the hat stay visible)
      const gr = g.createRadialGradient(MID, 330, 20, MID, 330, 430); gr.addColorStop(0, 'rgba(6,1,2,0.62)'); gr.addColorStop(1, 'rgba(6,1,2,0)');
      g.fillStyle = gr; g.fillRect(SAFE.L - 20, 190, SAFE.R - SAFE.L + 40, 330);
      // the wordmark between two crimson hairlines
      if (!(f.big > 0)) { chromeText(C.wordmark, MID, 246, 26, 0.6, 'center', 9);
        g.fillStyle = 'rgba(232,20,34,0.95)'; g.fillRect(MID - 330, 237, 150, 3); g.fillRect(MID + 180, 237, 150, 3); }
      if (f.big > 0) {      // the last ten: the number, hit on the beat
        const hit = Math.exp(-f.tickAge / 0.16), sc = 1 + 0.22 * hit, px = 236;
        g.save(); g.translate(MID, 430); g.scale(sc, sc);
        plain('GET READY', 0, -200, 28, 'rgba(255,214,200,' + (0.85).toFixed(2) + ')', 'center', 8);
        chromeText(String(f.big), 0, 0, px, 0.9 + 1.4 * hit);
        g.restore();
      } else if (!(f.zeroAge > 0) || f.phase === 'last10' || f.phase === 'dormant' || f.phase === 'waking') {
        plain(C.starts, MID, 304, 30, 'rgba(244,230,224,0.9)', 'center', 6);
        chromeText(mmss(f.remaining), MID, 420, 120, 0.8, 'center', 4);
      }
      // ENERGY: the bar and the counts (the mask is the real meter; this tells the room it is theirs)
      const by = 462, bw = 520, bx = MID - bw / 2, e = clamp01(f.life);
      g.fillStyle = 'rgba(20,6,7,0.75)'; rrect(bx, by, bw, 10, 5); g.fill();
      const eg = g.createLinearGradient(bx, 0, bx + bw, 0); eg.addColorStop(0, '#5a0610'); eg.addColorStop(0.6, '#ff1a2a'); eg.addColorStop(1, '#ffb347');
      g.fillStyle = eg; rrect(bx, by, Math.max(10, bw * e), 10, 5); g.fill();
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,120,60,' + (0.25 + 0.5 * Math.min(1, f.surge)).toFixed(3) + ')'; g.fillRect(bx + bw * e - 4, by - 3, 8, 16); g.restore();
      plain('ENERGY ' + Math.round(e * 100) + '%', bx, by + 40, 22, 'rgba(255,90,80,0.95)', 'left', 3);
      plain('TAPS ' + f.taps + '   GIFTS ' + f.gifts + '   NEW ' + f.viewers, bx + bw, by + 40, 22, 'rgba(236,226,222,0.88)', 'right', 2);
      g.globalAlpha = 1;
    }
    // ---------------------------------------------------------------- the lower third: the callouts
    function callout(f, a) {
      const c = f.callout; if (!c || c.k <= 0.003 || a <= 0.003) return;
      const k = c.k * a, inn = ease(c.age / 0.45), x0 = SAFE.L + 10 - 40 * (1 - inn), y0 = 1270, w = SAFE.R - SAFE.L - 20, h = 150;      // (DEC 11 owner: its bottom on the safe line (1436) less a margin: the head gets the room above it)
      g.globalAlpha = k;
      // the plate: warm black glass, a crimson bar, a chrome hairline; a crimson wipe sweeps it as it comes in
      const pg = g.createLinearGradient(x0, y0, x0 + w, y0); pg.addColorStop(0, 'rgba(14,3,4,0.86)'); pg.addColorStop(1, 'rgba(14,3,4,0.40)');
      g.fillStyle = pg; rrect(x0, y0, w, h, 10); g.fill();
      g.fillStyle = '#e8141f'; g.fillRect(x0, y0, 9, h);
      g.fillStyle = 'rgba(230,222,218,0.55)'; g.fillRect(x0 + 9, y0, w - 9, 1.5);
      const wipe = c.age < 0.7 ? sstep(0, 0.7, c.age) : 2;
      if (wipe <= 1) { g.save(); g.globalCompositeOperation = 'lighter'; const wx = x0 + w * wipe; const wg = g.createLinearGradient(wx - 160, 0, wx, 0); wg.addColorStop(0, 'rgba(255,30,40,0)'); wg.addColorStop(1, 'rgba(255,60,50,0.55)'); g.fillStyle = wg; g.fillRect(wx - 160, y0, 160, h); g.restore(); }
      chromeText(c.title, x0 + 36, y0 + 72, 56, 0.7, 'left', 3);
      plain(c.sub, x0 + 38, y0 + 120, 29, 'rgba(244,232,226,0.92)', 'left', 1);
      // a small index: which of the callouts (they rotate)
      const n = C.callouts.length; for (let i = 0; i < n; i++) { g.fillStyle = i === c.i ? '#ff2433' : 'rgba(230,222,218,0.35)'; g.fillRect(x0 + w - 24 - (n - i) * 16, y0 + 22, 10, 4); }
      g.globalAlpha = 1;
    }
    // ---------------------------------------------------------------- the riders: WELCOME @name
    /** a plate (centre cx, cy; w x h at scale sc, its WELCOME tag 30 over it) kept off the head box B: the nearer side first,
     *  shrunk to 0.62 if it must, then the other side, then under the chin, then above the hat; inside SAFE always */
    function placeOff(B, cx, cy, w, h, sc) {
      const hit = (x, y, k) => x + w / 2 * k > B.l && x - w / 2 * k < B.r && y + h / 2 * k > B.t && y - (h / 2 + 30) * k < B.b;
      if (!hit(cx, cy, sc)) return { x: cx, y: cy, sc };
      const yIn = (y, k) => Math.min(SAFE.B - 210, Math.max(SAFE.T + 300 + (h / 2 + 30) * k, y));
      const side = (left) => { const room = left ? B.l - SAFE.L : SAFE.R - B.r, k = Math.min(sc, room / w); if (k < 0.62) return null; return { x: left ? B.l - w / 2 * k : B.r + w / 2 * k, y: yIn(cy, k), sc: k }; };
      const near = cx < (B.l + B.r) / 2, a = side(near) || side(!near);
      if (a && !hit(a.x, a.y, a.sc)) return a;
      const k = Math.min(sc, 0.8), x = Math.min(SAFE.R - w / 2 * k, Math.max(SAFE.L + w / 2 * k, cx));
      const below = B.b + (h / 2 + 30) * k, above = B.t - h / 2 * k;
      if (below + h / 2 * k <= SAFE.B - 170) return { x, y: below, sc: k };
      if (above - (h / 2 + 30) * k >= SAFE.T + 300) return { x, y: above, sc: k };
      return a || { x: B.l - SAFE.L > SAFE.R - B.r ? SAFE.L + w / 2 * 0.62 : SAFE.R - w / 2 * 0.62, y: cy, sc: 0.62 };
    }
    function riders(f, o) {
      if (!f.riders.length || typeof o.pointAt !== 'function') return;
      const boxes = [];
      // (DEC 11 rehearsal: "no words ever cover the mask". o.face = the head's box on the picture, 0..1 (the show page's fit):
      //  a plate that would touch it steps to the nearer side, smaller if it must; with no room at either side, under the chin)
      const F0 = o.face, FM = 18, FB = F0 && F0.r > F0.l && F0.b > F0.t ? (() => { const l = o.mirror ? 1 - F0.r : F0.l, r = o.mirror ? 1 - F0.l : F0.r; return { l: l * 1080 - FM, r: r * 1080 + FM, t: F0.t * 1920 - FM, b: F0.b * 1920 + FM }; })() : null;
      for (const r of f.riders) {
        const p = o.pointAt(r.tube, r.s); if (!p) continue;
        const x = (o.mirror ? PW - p[0] : p[0]) / s, y = p[1] / s;
        let name = '@' + r.text;
        font(34); space(1); let tw = g.measureText(name).width;
        if (FB) { const room = Math.max(FB.l - SAFE.L, SAFE.R - FB.r) / 0.72; if (room >= 190) while (tw + 48 > room && name.length > 4) { name = name.slice(0, -2) + '\u2026'; tw = g.measureText(name).width; } }      // (a long name is cut to fit at the head's side)
        space(0);
        const w = Math.max(tw + 48, 190), h = 62, popK = r.pop >= 0 ? r.pop : -1;
        let sc = popK < 0 ? 0.86 : 1 + 0.32 * Math.exp(-popK / 0.12) * Math.cos(popK * 22) * 0.6 + 0.12 * Math.exp(-popK / 0.25);
        const lift = popK < 0 ? 0 : 70 * ease(popK / 1.5);
        let cx = Math.min(SAFE.R - w / 2 * sc, Math.max(SAFE.L + w / 2 * sc, x)), cy = Math.min(SAFE.B - 210, Math.max(SAFE.T + 400, y - 58 - lift));
        for (const b of boxes) if (Math.abs(cx - b.x) < (w + b.w) / 2 && Math.abs(cy - b.y) < 92) cy = b.y + 94;      // never on top of another name
        if (FB) { const pl = placeOff(FB, cx, cy, w, h, sc); cx = pl.x; cy = pl.y; sc = pl.sc; }
        boxes.push({ x: cx, y: cy, w });
        g.save(); g.globalAlpha = r.alpha; g.translate(cx, cy); g.scale(sc, sc);
        // the plate (chrome hairline, warm black, a crimson notch), the WELCOME tag above it, the name in chrome
        g.shadowColor = 'rgba(255,30,40,' + (popK >= 0 ? 0.85 : 0.45) + ')'; g.shadowBlur = popK >= 0 ? 34 : 16;
        g.fillStyle = 'rgba(10,2,3,0.86)'; rrect(-w / 2, -h / 2, w, h, 9); g.fill(); g.shadowBlur = 0;
        g.strokeStyle = 'rgba(236,228,224,0.75)'; g.lineWidth = 1.5; rrect(-w / 2, -h / 2, w, h, 9); g.stroke();
        g.fillStyle = '#e8141f'; g.fillRect(-w / 2, -h / 2 + 10, 6, h - 20);
        const tagA = popK < 0 ? 0.85 : 1, tagW = 150;
        g.fillStyle = 'rgba(232,20,31,' + tagA + ')'; rrect(-w / 2 + 14, -h / 2 - 30, tagW, 30, 5); g.fill();
        plain(C.welcome, -w / 2 + 14 + tagW / 2, -h / 2 - 7, 21, '#fff4ef', 'center', 6);
        chromeText(name, 6, 12, 34, popK >= 0 ? 1.2 : 0.5, 'center', 1);
        g.restore();
        if (popK >= 0 && popK < 0.6) {      // the pop: a crimson ring bursting off the plate
          const rr = 40 + 260 * ease(popK / 0.6);
          g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = r.alpha * (1 - popK / 0.6);
          g.strokeStyle = '#ff3a2a'; g.lineWidth = 6 * (1 - popK / 0.6) + 1; g.beginPath(); g.ellipse(cx, cy, rr, rr * 0.42, 0, 0, Math.PI * 2); g.stroke(); g.restore();
        }
      }
    }
    // ---------------------------------------------------------------- the sting: WE ARE LIVE
    function sting(f) {
      const k = f.sting ? f.sting.title : 0; if (k <= 0.003) return;
      const za = f.zeroAge, slam = Math.max(0, 1 - ease(za / 0.22)), sc = 1 + 0.9 * slam;
      g.save(); g.globalAlpha = k;
      // a crimson bar sweeps across under the title
      const sw = ease((za - 0.05) / 0.35), bw = (SAFE.R - SAFE.L + 40) * sw;
      const bg = g.createLinearGradient(MID - bw / 2, 0, MID + bw / 2, 0); bg.addColorStop(0, 'rgba(200,10,22,0)'); bg.addColorStop(0.5, 'rgba(232,20,31,0.92)'); bg.addColorStop(1, 'rgba(200,10,22,0)');
      g.fillStyle = bg; g.fillRect(MID - bw / 2, 352, bw, 64);
      g.translate(MID, 330); g.scale(sc, sc);
      for (let j = 2; j >= 1; j--) { g.globalAlpha = k * 0.22 * slam; chromeText(C.live, 0, j * 16 * slam, 128, 0.4); }      // the slam's ghost
      g.globalAlpha = k; chromeText(C.live, 0, 0, 128, 1.6, 'center', 4);
      g.restore();
      g.globalAlpha = k * sstep(0.25, 0.55, za); plain(C.liveSub, MID, 402, 38, '#fff1ec', 'center', 10); g.globalAlpha = 1;
    }
    function draw(f, o = {}) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.setTransform(s, 0, 0, s, 0, 0);
      if (!f) return;
      const a = 1 - f.voidK, pre = f.zeroAge > 0 ? Math.exp(-f.zeroAge / 0.18) : 1;
      topBand(f, a * pre);
      riders(f, o);
      callout(f, a);
      sting(f);
    }
    function clear() { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); }
    return { draw, clear };
  }
  // DEC 11 owner: the words' lowest pixel (the ENERGY / TAPS line, the last ten included) and the callout plate's top, in
  // card pixels (1080 wide): the Mask is fitted between them while the countdown runs (js/v9-show-page.js fit3)
  const BAND = Object.freeze({ bottom: 508, calloutTop: 1240 });
  root.VTHatterCard = { create, BAND };
})(typeof globalThis !== 'undefined' ? globalThis : self);
