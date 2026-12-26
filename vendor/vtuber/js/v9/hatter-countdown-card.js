// HATTER COUNTDOWN, what is READ (js/v9/hatter-countdown.js is the brain, hatter-countdown-gl.js the tubes): a broadcast
// graphic in black, crimson and chrome, set in Chakra Petch (vendor/fonts, SIL OFL). Canvas text only: a viewer's name is
// never HTML. Everything sits inside TikTok's free area of a 1080 x 1920 picture (x 60 .. 930, y 200 .. 1436).
//   THE TOP BAND     the wordmark, THE SHOW STARTS IN and the time in chrome; ENERGY with the taps, gifts and new viewers.
//                    In the last ten the number takes the time's place, hit on the beat. At the zero: WE ARE LIVE.
//   THE RIDERS       a new viewer's name rides a tube into the mask on a chrome plate, then pops WELCOME @name at the socket.
//   THE LOWER THIRD  the engagement callouts, one at a time (TAP THE SCREEN, SEND GIFTS, GOLDEN BUZZER ...). A question
//                    shows the word to type on a ruby key, with the live count of viewers who typed it.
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
  const SAFE = { L: 70, R: 920, T: 278, B: 1100 }, MID = (SAFE.L + SAFE.R) / 2;

  // big: the countdown over any host (js/v9-show-any.js, Dec 25): a clock twice the size, larger names and counts, and a call
  // to action under the ring (draw's o.call) whose place a question borrows. The Hatter's own opening keeps its layout.
  function create(canvas, { width = 1080, height = 1920, big = false } = {}) {
    const CX = big ? 540 : MID, PX = big ? 150 : SAFE.L + 10, PWD = big ? 780 : SAFE.R - SAFE.L - 20;      // the big layout stands over the ring, in the middle of the picture
    canvas.width = width; canvas.height = height;
    loadFont();
    const main = canvas.getContext('2d'), s = width / 1080, PW = width; let g = main;
    // big: the clock and the call are painted once and stamped each frame (a glow round letters this size is dear to paint)
    const kept = new Map();
    function stamp(slot, key, x, y, w, h, paint, px = x + w / 2, py = y + h / 2, zoom = 1) {
      let k = kept.get(slot); if (!k) { k = { c: document.createElement('canvas'), key: null }; k.c.width = Math.ceil(w * s); k.c.height = Math.ceil(h * s); k.g = k.c.getContext('2d'); kept.set(slot, k); }
      if (k.key !== key) { k.key = key; g = k.g; try { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, k.c.width, k.c.height); g.setTransform(s, 0, 0, s, 0, 0); g.translate(-x, -y); paint(); } finally { g = main; } }
      if (zoom) g.drawImage(k.c, px + (x - px) * zoom, py + (y - py) * zoom, w * zoom, h * zoom);
    }
    const fontKey = () => { try { return document.fonts && document.fonts.check('700 40px "Chakra Petch"') ? 1 : 0; } catch (e) { return 0; } };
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
    const wide = (txt, px, sp, face = FONT) => { g.font = `700 ${px}px ${face}`; space(sp); const n = g.measureText(txt).width; space(0); return n; };
    const few = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e5 ? Math.floor(n / 1e3) + 'K' : String(n));
    const mmss = (sec) => { const n = Math.max(0, Math.ceil(sec)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };

    // ---------------------------------------------------------------- the top band
    function topBig(f, a) {
      const mode = f.big > 0 ? 1 : !(f.zeroAge > 0) || f.phase === 'last10' || f.phase === 'dormant' || f.phase === 'waking' ? 2 : 0;
      const bw = 770, bx = CX - bw / 2, e = clamp01(f.life), fill = Math.round(Math.max(16, bw * e)), mine = 'ENERGY ' + Math.round(e * 100) + '%', all = ['TAPS ' + few(f.taps), 'GIFTS ' + few(f.gifts), 'NEW ' + few(f.viewers)];
      if (f.big > 0 && f.big <= 3) { title(0, 0, 0); title(1, 0, 0); }      // the title is painted ahead of the zero
      g.globalAlpha = a;
      stamp('head', mode + '|' + fontKey(), 0, 180, 1080, 440, () => headPaint(mode));
      if (mode === 1) {      // the last ten, and the last five bigger still
        const hit = Math.exp(-f.tickAge / 0.16), sc = 1 + 0.06 * hit, five = f.big <= 5, y = five ? 490 : 478;
        stamp('clock', f.big + '|' + fontKey(), 150, 190, 780, 330, () => chromeText(String(f.big), CX, y, five ? 315 : 255, 1), CX, y, sc);
      } else if (mode === 2) {
        const now = mmss(f.remaining); stamp('clock', now + '|' + fontKey(), 150, 190, 780, 330, () => chromeText(now, CX, 468, 212, 0.8, 'center', 4));
      }
      stamp('meter', fill + '|' + mine + all.join('|') + fontKey(), 60, 500, 960, 90, () => meterPaint(bx, bw, fill, mine, all));
      g.globalAlpha = 1;
    }
    function headPaint(mode) {
      const gr = g.createRadialGradient(CX, 390, 30, CX, 390, 470); gr.addColorStop(0, 'rgba(6,1,2,0.7)'); gr.addColorStop(1, 'rgba(6,1,2,0)');
      g.fillStyle = gr; g.fillRect(0, 190, 1080, 420);
      if (mode === 1) plain('GET READY', CX, 234, 36, 'rgba(255,214,200,0.95)', 'center', 9);
      else if (mode === 2) {
        chromeText(C.wordmark, CX, 234, 38, 0.6, 'center', 2);
        g.fillStyle = 'rgba(232,20,34,0.95)'; g.fillRect(CX - 350, 220, 150, 3); g.fillRect(CX + 200, 220, 150, 3);
        plain(C.starts, CX, 286, 37, 'rgba(250,238,232,0.96)', 'center', 5);
      }
    }
    function meterPaint(bx, bw, fill, mine, all) {
      const by = 508;
      g.fillStyle = 'rgba(48,14,17,0.9)'; rrect(bx, by, bw, 16, 8); g.fill(); g.strokeStyle = 'rgba(232,189,104,0.55)'; g.lineWidth = 1.5; g.stroke();
      const eg = g.createLinearGradient(bx, 0, bx + bw, 0); eg.addColorStop(0, '#8a0a18'); eg.addColorStop(0.6, '#ff1a2a'); eg.addColorStop(1, '#ffb347');
      g.fillStyle = eg; rrect(bx, by, fill, 16, 8); g.fill();
      // the counts, never under 36: when a big night makes the line too long, the least telling count goes first
      const most = PWD;
      while (all.length > 1 && wide(mine, 38, 1) + wide(all.join('  '), 38, 1) + 34 > most) all.pop();
      const room = all.join('  '), span = Math.min(most, Math.max(bw, wide(mine, 38, 1) + wide(room, 38, 1) + 34));
      plain(mine, CX - span / 2, 566, 38, '#ff7a6c', 'left', 1); plain(room, CX + span / 2, 566, 38, '#fbf2ee', 'right', 1);
    }
    /** the big title about its own middle, painted once: 0 as it stands, 1 its ghost in the slam */
    function title(ghost, y, zoom = 1) { stamp('title' + ghost, fontKey(), -540, y - 210, 1080, 320, () => chromeText(C.live, 0, y, 120, ghost ? 0.4 : 1.6, 'center', ghost ? 0 : 4), 0, 0, zoom); }
    /** THE CALL: what to do, in the largest words after the clock, on the same rendered plaque as the questions */
    function call(lines, k, t) {
      if (!lines || k <= 0.003) return;
      const A = root.RVSignArt, x0 = PX, y0 = 1270, w = PWD, h = 152, ready = !!(A && A.ready());
      g.save(); g.globalAlpha = k;
      stamp('call', lines.join('|') + ready + fontKey(), x0 - 40, y0 - 40, w + 80, h + 80, () => callPaint(lines, A, x0, y0, w, h, w - 64));
      if (ready) A.sweep(g, x0, y0, w, h, (t % 4) / 1.2, k);
      g.restore();
    }
    function callPaint(lines, A, x0, y0, w, h, most) {
      const art = !!(A && A.ready() && A.frame(g, x0, y0, w, h, 1.22));
      if (!art) { const pg = g.createLinearGradient(0, y0, 0, y0 + h); pg.addColorStop(0, '#5c0a15'); pg.addColorStop(0.5, '#2b0509'); pg.addColorStop(1, '#120204'); g.fillStyle = pg; rrect(x0, y0, w, h, 18); g.fill(); g.strokeStyle = '#e8bd68'; g.lineWidth = 4; g.stroke(); }
      let px = 72; while (px > 42 && wide(lines[0], px, 1) > most) px -= 2;
      if (art) A.type(g, lines[0], CX, y0 + 74, { px, min: px, align: 'center', track: 1, font: FONT }); else chromeText(lines[0], CX, y0 + 74, px, 0.7, 'center', 1);
      let q = 42; while (q > 34 && wide(lines[1], q, 2) > most) q -= 1;
      plain(lines[1], CX, y0 + 126, q, '#ffd685', 'center', 2);
    }
    function topBand(f, a) {
      if (a <= 0.003) return;
      if (big) return topBig(f, a);
      g.globalAlpha = a;
      // a soft dark oval behind the words only (the tubes and the hat stay visible)
      const gr = g.createRadialGradient(MID, 330, 20, MID, 330, 430); gr.addColorStop(0, 'rgba(6,1,2,0.62)'); gr.addColorStop(1, 'rgba(6,1,2,0)');
      g.fillStyle = gr; g.fillRect(SAFE.L - 20, 190, SAFE.R - SAFE.L + 40, 330);
      // the wordmark between two crimson hairlines
      if (!(f.big > 0)) { chromeText(C.wordmark, MID, 304, 36, 0.6, 'center', 2);
        g.fillStyle = 'rgba(232,20,34,0.95)'; g.fillRect(MID - 330, 294, 150, 3); g.fillRect(MID + 180, 294, 150, 3); }
      if (f.big > 0) {      // the last ten: the number, hit on the beat
        const hit = Math.exp(-f.tickAge / 0.16), sc = 1 + 0.13 * hit, px = 149;
        g.save(); g.translate(MID, 430); g.scale(sc, sc);
        plain('GET READY', 0, -124, 26, 'rgba(255,214,200,' + (0.85).toFixed(2) + ')', 'center', 8);
        chromeText(String(f.big), 0, 0, px, 0.9 + 1.4 * hit);
        g.restore();
      } else if (!(f.zeroAge > 0) || f.phase === 'last10' || f.phase === 'dormant' || f.phase === 'waking') {
        plain(C.starts, MID, 347, 28, 'rgba(244,230,224,0.9)', 'center', 5);
        chromeText(mmss(f.remaining), MID, 443, 105, 0.8, 'center', 4);
      }
      // ENERGY: the bar and the counts (the mask is the real meter; this tells the room it is theirs)
      const by = 470, bw = 520, bx = MID - bw / 2, e = clamp01(f.life);
      g.fillStyle = 'rgba(20,6,7,0.75)'; rrect(bx, by, bw, 10, 5); g.fill();
      const eg = g.createLinearGradient(bx, 0, bx + bw, 0); eg.addColorStop(0, '#5a0610'); eg.addColorStop(0.6, '#ff1a2a'); eg.addColorStop(1, '#ffb347');
      g.fillStyle = eg; rrect(bx, by, Math.max(10, bw * e), 10, 5); g.fill();
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,120,60,' + (0.25 + 0.5 * Math.min(1, f.surge)).toFixed(3) + ')'; g.fillRect(bx + bw * e - 4, by - 3, 8, 16); g.restore();
      // one centred line under it: measured, so a big night never runs the two halves together
      const mine = 'ENERGY ' + Math.round(e * 100) + '%', room = 'TAPS ' + few(f.taps) + '   GIFTS ' + few(f.gifts) + '   NEW ' + few(f.viewers), most = SAFE.R - SAFE.L - 20;
      let px = 27, span = wide(mine, px, 3) + wide(room, px, 2) + 30;
      if (span > most) { px = Math.max(22, px * most / span); span = most; } else span = Math.min(most, Math.ceil(span / 40) * 40);      // (steps of 40: no wobble as the digits change)
      plain(mine, MID - span / 2, by + 40, px, 'rgba(255,104,92,0.98)', 'left', 3);
      plain(room, MID + span / 2, by + 40, px, 'rgba(240,231,227,0.94)', 'right', 2);
      g.globalAlpha = 1;
    }
    /** A ruby key: the word to type and how many viewers have typed it. It dips as answers land and glows a little, never a flash. */
    function key(A, q, x, y, w, h, beat, tall) {
      const live = q.count > 0, ky = y + (live ? 5 * q.press : 3 * beat), n = q.count > 999 ? '999+' : String(Math.max(1, q.show)), warm = live ? 0.45 + 0.4 * q.press : 0.35 + 0.5 * beat;
      const foot = (q, x, y) => { g.save(); g.shadowColor = 'rgba(255,40,40,' + q.toFixed(3) + ')'; g.shadowBlur = 10 + 14 * q; g.fillStyle = '#3a0207'; rrect(x, y + 6, w, h - 2, 15); g.fill(); g.restore(); };
      if (big) {      // its glow in eight painted steps, each kept
        const q8 = Math.round(warm * 8); g.save(); g.translate(x, y); stamp('key' + q8 + '|' + Math.round(w) + '|' + h, 1, -40, -40, w + 80, h + 90, () => foot(q8 / 8, 0, 0)); g.restore();
      } else foot(warm, x, y);
      const cap = g.createLinearGradient(0, ky, 0, ky + h); cap.addColorStop(0, '#ff5a4d'); cap.addColorStop(0.12, '#e3202c'); cap.addColorStop(0.62, '#b30d1c'); cap.addColorStop(1, '#7a0613');
      g.fillStyle = cap; rrect(x, ky, w, h - 6, 15); g.fill();
      const rim = g.createLinearGradient(0, ky, 0, ky + h); rim.addColorStop(0, '#fff0c4'); rim.addColorStop(0.5, '#d18a32'); rim.addColorStop(1, '#ffd685');
      g.strokeStyle = rim; g.lineWidth = 3; g.stroke();
      if (tall && !live) { A.type(g, 'TYPE', x + w / 2, ky + 37, { px: 28, align: 'center', metal: 'gold', track: 3 }); A.type(g, q.say, x + w / 2, ky + 86, { px: 48, min: 36, max: w - 22, align: 'center', track: 1 }); }
      else if (tall) { A.type(g, q.say, x + w / 2, ky + 41, { px: 36, align: 'center', track: 2 }); A.type(g, n, x + w / 2, ky + 92, { px: 52, min: 40, max: w - 18, align: 'center', metal: 'gold' }); }
      else if (!live) A.type(g, q.say, x + w / 2, ky + h / 2 + 10, { px: 38, align: 'center', track: 2 });
      else { A.type(g, q.say, x + 20, ky + h / 2 + 9, { px: 34, track: 1 }); A.type(g, n, x + w - 20, ky + h / 2 + 12, { px: 42, align: 'right', metal: 'gold' }); }
    }
    /** The rendered plaque (js/v9/sign-art.js) in the same place: the title, then one or two rows a phone can read. A question
     *  adds its key; one that asks the room to pick a side has two. False until the picture is in: the drawn plate stands in. */
    function plaque(c, x0, y0, w, h, k) {
      const A = root.RVSignArt; if (!A || !A.ready()) return false;
      const beat = Math.pow(0.5 + 0.5 * Math.cos(c.age * Math.PI * 2.2), 6), keys = c.keys || [], x = x0 + 168, right = x0 + w - 32, turn = c.turn < 0.16 ? Math.max(0.05, Math.sin(c.turn / 0.16 * Math.PI / 2)) : 1;
      if (!A.frame(g, x0, y0, w, h, 1.22)) return false;
      A.medal(g, c.icon || 0, x0 + 84, y0 + h / 2, 146);
      // new words turn over like a split-flap board; the metal keeps still
      const flip = (y, f) => { if (turn === 1) return f(); g.save(); g.translate(0, y); g.scale(1, turn); g.translate(0, -y); f(); g.restore(); };
      if (keys.length > 1) {
        const side = wide(c.sub, 33, 0, A.FONT), kw = (right - x - 14) / 2;
        flip(y0 + 39, () => A.type(g, c.title, x, y0 + 55, { px: 48, min: 34, max: right - x - side - 24, track: 1 }));
        A.type(g, c.sub, right, y0 + 53, { px: 33, align: 'right', metal: '#f8e9e1' });
        keys.forEach((q, i) => key(A, q, x + i * (kw + 14), y0 + 67, kw, 64, beat, false));
      } else {
        const kw = keys.length ? Math.max(150, wide(keys[0].say, 36, 2, A.FONT) + 46) : 0, max = right - x - (kw ? kw + 20 : 0), rows = [''];
        if (kw) key(A, keys[0], right - kw, y0 + 19, kw, 112, beat, true);
        g.font = '700 33px ' + A.FONT; space(0);
        for (const word of c.sub.split(' ')) { const last = rows.length - 1, t = rows[last] ? rows[last] + ' ' + word : word; if (rows[last] && g.measureText(t).width > max) rows.push(word); else rows[last] = t; }
        const two = rows.length > 1;
        A.type(g, c.title, x, y0 + (two ? 55 : 71), { px: two ? 48 : 54, min: 34, max, track: 1 });
        flip(y0 + (two ? 98 : 104), () => rows.slice(0, 2).forEach((r, i) => A.type(g, r, x, y0 + (two ? 92 : 115) + i * 34, { px: 33, max, metal: '#f8e9e1' })));
      }
      A.sweep(g, x0, y0, w, h, (c.age - 0.35) / 1.1, k);
      return true;
    }
    // The instructions go just below the counter, above both the face and chat.
    function callout(f, a) {
      const c = f.callout; if (!c || c.k <= 0.003 || a <= 0.003) return;
      const k = c.k * a, inn = ease(c.age / 0.45), x0 = PX - 40 * (1 - inn), y0 = big ? 1271 : 547, w = PWD, h = 150;
      g.globalAlpha = k;
      if (plaque(c, x0, y0, w, h, k)) { g.globalAlpha = 1; return; }
      // the plate: warm black glass, a crimson bar, a chrome hairline; a crimson wipe sweeps it as it comes in
      const pg = g.createLinearGradient(x0, y0, x0 + w, y0); pg.addColorStop(0, 'rgba(14,3,4,0.86)'); pg.addColorStop(1, 'rgba(14,3,4,0.40)');
      g.fillStyle = pg; rrect(x0, y0, w, h, 10); g.fill();
      g.fillStyle = '#e8141f'; g.fillRect(x0, y0, 9, h);
      g.fillStyle = 'rgba(230,222,218,0.55)'; g.fillRect(x0 + 9, y0, w - 9, 1.5);
      const wipe = c.age < 0.7 ? sstep(0, 0.7, c.age) : 2;
      if (wipe <= 1) { g.save(); g.globalCompositeOperation = 'lighter'; const wx = x0 + w * wipe; const wg = g.createLinearGradient(wx - 160, 0, wx, 0); wg.addColorStop(0, 'rgba(255,30,40,0)'); wg.addColorStop(1, 'rgba(255,60,50,0.55)'); g.fillStyle = wg; g.fillRect(wx - 160, y0, 160, h); g.restore(); }
      chromeText(c.title, x0 + 36, y0 + 72, 56, 0.7, 'left', 3);
      plain(c.sub, x0 + 38, y0 + 120, big ? 33 : 29, 'rgba(244,232,226,0.92)', 'left', 1);
      const said = (c.keys || []).filter((q) => q.count).map((q) => q.say + ' ' + q.count).join('   '); if (said) plain(said, x0 + w - 24, y0 + 72, 33, '#ffd685', 'right', 1);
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
      if ((!f.riders.length && !kept.size) || typeof o.pointAt !== 'function') return;
      const boxes = [], up = new Set();
      // (DEC 11 rehearsal: "no words ever cover the mask". o.face = the head's box on the picture, 0..1 (the show page's fit):
      //  a plate that would touch it steps to the nearer side, smaller if it must; with no room at either side, under the chin)
      const F0 = o.face, FM = 18, FB = F0 && F0.r > F0.l && F0.b > F0.t ? (() => { const l = o.mirror ? 1 - F0.r : F0.l, r = o.mirror ? 1 - F0.l : F0.r; return { l: l * 1080 - FM, r: r * 1080 + FM, t: F0.t * 1920 - FM, b: F0.b * 1920 + FM }; })() : null;
      for (const r of f.riders) {
        const p = o.pointAt(r.tube, r.s); if (!p) continue;
        const x = (o.mirror ? PW - p[0] : p[0]) / s, y = p[1] / s;
        let name = '@' + r.text;
        let px = big ? 46 : 34; font(px); space(1); let tw = g.measureText(name).width;
        const fit = big ? kept.get('fit|' + name + fontKey()) : null;
        if (fit) { up.add('fit|' + name + fontKey()); ({ px, tw } = fit); name = fit.name; }
        else if (big) { const whole = 'fit|' + name + fontKey(); while (tw > 296 && px > 40) { px -= 2; font(px); tw = g.measureText(name).width; } while (tw > 296 && name.length > 4) { name = name.slice(0, -2) + '\u2026'; tw = g.measureText(name).width; } kept.set(whole, { px, tw, name }); up.add(whole); }
        if (FB) { const room = Math.max(FB.l - SAFE.L, SAFE.R - FB.r) / 0.72; if (room >= 190) while (tw + 48 > room && name.length > 4) { name = name.slice(0, -2) + '\u2026'; tw = g.measureText(name).width; } }      // (a long name is cut to fit at the head's side)
        space(0);
        const w = Math.max(tw + 48, big ? 250 : 190), h = big ? 78 : 62, tagH = big ? 42 : 30, popK = r.pop >= 0 ? r.pop : -1;
        let sc = popK < 0 ? (big ? 0.94 : 0.86) : 1 + 0.32 * Math.exp(-popK / 0.12) * Math.cos(popK * 22) * 0.6 + 0.12 * Math.exp(-popK / 0.25);
        const lift = popK < 0 ? 0 : 70 * ease(popK / 1.5);
        let cx = Math.min(SAFE.R - w / 2 * sc, Math.max(SAFE.L + w / 2 * sc, x)), cy = big ? Math.min(1200, Math.max(700, y - 58 - lift)) : Math.min(SAFE.B - 210, Math.max(SAFE.T + 400, y - 58 - lift));
        for (const b of boxes) if (Math.abs(cx - b.x) < (w + b.w) / 2 && Math.abs(cy - b.y) < (big ? 130 : 92)) cy = b.y + (big ? 132 : 94);      // never on top of another name
        if (FB) { const pl = placeOff(FB, cx, cy, w, h, sc); cx = pl.x; cy = pl.y; sc = pl.sc; }
        const margin=(big?588:f.callout?.k>0.003?704:520)+(h/2+tagH)*sc;
        cy=Math.max(margin,Math.min(cy,(big?1250:972)-h*sc/2));
        if(boxes.some(b=>Math.abs(cx-b.x)<(b.w+w*sc)/2&&Math.abs(cy-b.y)<(big?130:94)))continue;
        if(FB&&cx+w*sc/2>FB.l&&cx-w*sc/2<FB.r&&cy+h*sc/2>FB.t&&cy-(h/2+30)*sc<FB.b)continue;
        boxes.push({ x: cx, y: cy, w:w*sc });
        g.save(); g.globalAlpha = r.alpha; g.translate(cx, cy); g.scale(sc, sc);
        // the plate (chrome hairline, warm black, a crimson notch), the WELCOME tag above it, the name in chrome
        const plate = () => {
        g.shadowColor = 'rgba(255,30,40,' + (popK >= 0 ? 0.85 : 0.45) + ')'; g.shadowBlur = popK >= 0 ? 34 : 16;
        g.fillStyle = 'rgba(10,2,3,0.86)'; rrect(-w / 2, -h / 2, w, h, 9); g.fill(); g.shadowBlur = 0;
        g.strokeStyle = 'rgba(236,228,224,0.75)'; g.lineWidth = 1.5; rrect(-w / 2, -h / 2, w, h, 9); g.stroke();
        g.fillStyle = '#e8141f'; g.fillRect(-w / 2, -h / 2 + 10, 6, h - 20);
        const tagA = popK < 0 ? 0.85 : 1, tagW = big ? 222 : 150;
        g.fillStyle = 'rgba(232,20,31,' + tagA + ')'; rrect(-w / 2 + 14, -h / 2 - tagH, tagW, tagH, 5); g.fill();
        plain(C.welcome, -w / 2 + 14 + tagW / 2, -h / 2 - (big ? 9 : 7), big ? 33 : 21, '#fff4ef', 'center', big ? 4 : 6);
        chromeText(name, 6, big ? 16 : 12, px, popK >= 0 ? 1.2 : 0.5, 'center', 1);
        };
        if (big) { const slot = 'rider|' + (popK >= 0) + name; up.add(slot); stamp(slot, fontKey(), -w / 2 - 60, -h / 2 - tagH - 50, w + 120, h + tagH + 100, plate); } else plate();
        g.restore();
        if (popK >= 0 && popK < 0.6) {      // the pop: a crimson ring bursting off the plate
          const rr = 40 + 260 * ease(popK / 0.6);
          g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = r.alpha * (1 - popK / 0.6);
          g.strokeStyle = '#ff3a2a'; g.lineWidth = 6 * (1 - popK / 0.6) + 1; g.beginPath(); g.ellipse(cx, cy, rr, rr * 0.42, 0, 0, Math.PI * 2); g.stroke(); g.restore();
        }
      }
      if (big) for (const [q, k] of kept) if ((q.startsWith('rider|') || q.startsWith('fit|')) && !up.has(q)) { if (k.c) k.c.width = k.c.height = 1; kept.delete(q); }      // a name that has gone gives its picture back
    }
    // ---------------------------------------------------------------- the sting: WE ARE LIVE
    function sting(f) {
      const k = f.sting ? f.sting.title : 0; if (k <= 0.003) return;
      const LIVE = big ? 120 : 128, za = f.zeroAge, slam = Math.max(0, 1 - ease(za / 0.22)), sc = 1 + 0.9 * slam;
      g.save(); g.globalAlpha = k;
      // a crimson bar sweeps across under the title
      const sw = ease((za - 0.05) / 0.35), bw = (SAFE.R - SAFE.L + 40) * sw;
      const bg = g.createLinearGradient(CX - bw / 2, 0, CX + bw / 2, 0); bg.addColorStop(0, 'rgba(200,10,22,0)'); bg.addColorStop(0.5, 'rgba(232,20,31,0.92)'); bg.addColorStop(1, 'rgba(200,10,22,0)');
      g.fillStyle = bg; g.fillRect(CX - bw / 2, 352, bw, 64);
      g.translate(CX, 330); g.scale(sc, sc);
      if (big) { for (let j = 2; j >= 1 && slam > 0.004; j--) { g.save(); g.globalAlpha = k * 0.22 * slam; g.translate(0, j * 16 * slam); title(1, 0); g.restore(); } }
      else for (let j = 2; j >= 1; j--) { g.globalAlpha = k * 0.22 * slam; chromeText(C.live, 0, j * 16 * slam, LIVE, 0.4); }      // the slam's ghost
      g.globalAlpha = k; if (big) title(0, 0); else chromeText(C.live, 0, 0, LIVE, 1.6, 'center', 4);
      g.restore();
      g.globalAlpha = k * sstep(0.25, 0.55, za); plain(C.liveSub, CX, 402, 38, '#fff1ec', 'center', 10); g.globalAlpha = 1;
    }
    function draw(f, o = {}) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.setTransform(s, 0, 0, s, 0, 0);
      if (!f) return;
      const a = 1 - f.voidK, pre = f.zeroAge > 0 ? Math.exp(-f.zeroAge / 0.18) : 1;
      topBand(f, a * pre);
      riders(f, o);
      if (big) call(o.call, a * (1 - clamp01(f.callout ? f.callout.k * 1.6 : 0)), Number(o.t) || 0);
      callout(f, a);
      g.save();g.translate(0,100);sting(f);g.restore();
    }
    /** the painted pieces go back too */
    function dispose() { for (const k of kept.values()) if (k.c) k.c.width = k.c.height = 1; kept.clear(); }
    function clear() { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); }
    return { draw, clear, dispose };
  }
  // Lower bounds of the numeric header and the optional instruction card.
  const BAND = Object.freeze({ bottom: 522, plateBottom: 697 });
  root.VTHatterCard = { create, BAND };
})(typeof globalThis !== 'undefined' ? globalThis : self);
