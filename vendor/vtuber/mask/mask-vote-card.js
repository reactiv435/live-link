// DEC 9 VOTES: the broadcast graphic for the new chat votes, drawn on the Mask's 2D layer (mask/mask-hud.js hands it every
// vote whose kind is not a plain 'poll', and the prediction shout-out). One canvas, crisp, read on a phone.
//   const card = VTVoteCard.create(canvas2d);
//   card.vote(v, { colour })   // the engine's state (js/v8/votes.js step()), plus v.move for "Whose song is up next?"
//   card.shout(s)              // a settled prediction: who called it
// Kinds: rate (a live 1-10 histogram, then the big average), verdict (two halves, a stamp on the winner), and the list
// card for pick / predict / trivia / song-next (artist + title rows; trivia marks the right answer and names who got it;
// song-next turns its winner into an UP NEXT banner with the site's answer under it).
// House look: warm black glass, crimson, chrome hairlines, gold for a win; never blue, green or purple. Font: the Chakra
// Petch Bold that ships (vendor/fonts), loaded under its own name; numbers too. SAFE ZONE: every pixel drawn stays inside
// x 60-930, y 200-1080 of 1080 x 1920 (well above TikTok's chat, which starts round y 1100 on a phone). A test checks it.
(function (root) {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const outBack = (t) => { const c = 1.9; t = clamp(t) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  const FACE = 'VC Chakra Petch';
  const FONT = '"' + FACE + '", "RC Chakra Petch", "Chakra Petch", Bahnschrift, "Segoe UI", Arial, sans-serif';
  const BOX = Object.freeze({ x0: 84, x1: 906, y0: 226, y1: 1060 });       // the plate's edges (1080-wide units): its glow and corner brackets reach ~22 px further, still inside x 60-930, y 200
  const CRIMSON = '#e3142c', CRIMSON_D = '#7a0716', GOLD = '#ffc85a', GOLD_HI = '#ffe6a8', CHROME = '#ece7e1', INKA = 'rgba(11,6,5,0.90)';
  const TAG = { rate: 'RATE IT', verdict: 'THE VERDICT', pick: 'CHAT PICKS', predict: 'CALL IT', trivia: 'TRIVIA', 'song-next': 'UP NEXT VOTE', poll: 'VOTE' };
  /** the word under a song's average (the house's own words, never mean to an artist) */
  function rateWord(avg) { return avg >= 9 ? 'LEGENDARY' : avg >= 8 ? 'ON FIRE' : avg >= 6.5 ? 'SOLID' : avg >= 5 ? 'GROWING' : 'TOUGH CROWD'; }

  let fontAsked = false;
  function askFont() {
    if (fontAsked) return; fontAsked = true;
    try {
      const doc = root.document; if (!doc || typeof FontFace === 'undefined' || !doc.fonts) return;
      const me = doc.querySelector('script[src*="mask-vote-card.js"]'), base = me ? me.src.replace(/mask\/mask-vote-card\.js.*$/, '') : '';
      const f = new FontFace(FACE, 'url(' + base + 'vendor/fonts/ChakraPetch-Bold.woff2) format("woff2")', { weight: '100 900' });
      doc.fonts.add(f); f.load().catch(() => null);
    } catch (e) { /* the fallback font */ }
  }

  function create(canvas) {
    askFont();
    const x = canvas.getContext('2d');
    const K = () => canvas.width / 1080;
    const sp = (px) => { try { x.letterSpacing = (px * K()) + 'px'; } catch (e) { /* no tracking */ } };
    const font = (s, w = '700') => { x.font = w + ' ' + Math.round(s * K() * 10) / 10 + 'px ' + FONT; };
    const measure = (s, size, track = 0) => { font(size); sp(track); const w = x.measureText(s).width / K(); sp(0); return w; };
    function text(s, px, py, { size = 32, col = '#fff', align = 'left', track = 0, glow = null, stroke = 0, a = 1, fit = 0, grad = null } = {}) {
      if (a <= 0.005 || !s) return;
      const k = K(); s = String(s); font(size); sp(track);
      if (fit) { const tw = x.measureText(s).width / k; if (tw > fit) { size = Math.max(14, Math.floor(size * fit / tw)); font(size); } }
      x.textAlign = align; x.textBaseline = 'alphabetic'; x.globalAlpha = a;
      if (stroke) { x.lineJoin = 'round'; x.lineWidth = stroke * k; x.strokeStyle = 'rgba(8,4,3,0.9)'; x.strokeText(s, px * k, py * k); }
      if (glow) { x.shadowColor = glow; x.shadowBlur = 22 * k; }
      if (grad === 'chrome') { const g = x.createLinearGradient(0, (py - size * 0.8) * k, 0, py * k); g.addColorStop(0, '#ffffff'); g.addColorStop(0.48, '#d9d2cc'); g.addColorStop(0.52, '#8f8781'); g.addColorStop(1, '#f3eee8'); x.fillStyle = g; }
      else if (grad === 'gold') { const g = x.createLinearGradient(0, (py - size * 0.8) * k, 0, py * k); g.addColorStop(0, '#fff4cf'); g.addColorStop(0.5, '#ffc24a'); g.addColorStop(1, '#c9781a'); x.fillStyle = g; }
      else x.fillStyle = col;
      x.fillText(s, px * k, py * k); x.shadowBlur = 0; x.globalAlpha = 1; sp(0);
    }
    function rr(px, py, w, h, r) { const k = K(); px *= k; py *= k; w *= k; h *= k; r = Math.min(r * k, h / 2, w / 2); x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
    function wrap(s, maxW, size, lines = 2) { const words = String(s || '').split(/\s+/), out = []; let cur = ''; for (const w of words) { const tr = cur ? cur + ' ' + w : w; if (measure(tr, size) > maxW && cur) { out.push(cur); cur = w; } else cur = tr; } if (cur) out.push(cur); return out.slice(0, lines); }
    /** the glass plate: warm black, a chrome hairline, a crimson spine on top, broadcast corner brackets */
    function plate(px, py, w, h, a, accent = CRIMSON) {
      const k = K();
      // The rendered plaque, when its picture is in. Below, the drawn plate that stands in for it.
      if (root.RVSignArt && root.RVSignArt.ready()) { x.save(); x.globalAlpha = a; const done = root.RVSignArt.frame(x, (px - 12) * k, (py - 8) * k, (w + 24) * k, (h + 18) * k, 0.86 * k); x.restore(); if (done) return; }
      x.save(); x.globalAlpha = a;
      rr(px, py, w, h, 22); x.fillStyle = INKA; x.shadowColor = 'rgba(0,0,0,0.75)'; x.shadowBlur = 14 * k; x.fill(); x.shadowBlur = 0;
      const sheen = x.createLinearGradient(0, py * k, 0, (py + h) * k); sheen.addColorStop(0, 'rgba(255,236,224,0.07)'); sheen.addColorStop(0.35, 'rgba(255,236,224,0)'); x.fillStyle = sheen; x.fill();
      const gb = x.createLinearGradient(0, py * k, 0, (py + h) * k); gb.addColorStop(0, 'rgba(255,255,255,0.85)'); gb.addColorStop(0.3, 'rgba(170,160,154,0.45)'); gb.addColorStop(1, 'rgba(100,90,86,0.45)'); x.lineWidth = 2 * k; x.strokeStyle = gb; x.stroke();
      x.save(); rr(px, py, w, h, 22); x.clip(); const sg = x.createLinearGradient(px * k, 0, (px + w) * k, 0); sg.addColorStop(0, accent); sg.addColorStop(0.6, accent); sg.addColorStop(1, 'rgba(227,20,44,0)'); x.fillStyle = sg; x.fillRect(px * k, py * k, w * k, 6 * k); x.restore();
      x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 3 * k; const L = 26, o = -6;
      for (const [cx, cy, sx, sy] of [[px + o, py + o, 1, 1], [px + w - o, py + o, -1, 1], [px + o, py + h - o, 1, -1], [px + w - o, py + h - o, -1, -1]]) { x.beginPath(); x.moveTo(cx * k, (cy + sy * L) * k); x.lineTo(cx * k, cy * k); x.lineTo((cx + sx * L) * k, cy * k); x.stroke(); }
      x.restore();
    }
    function pill(s, px, py, a, { fill = CRIMSON, col = '#fff', size = 24 } = {}) {
      const w = measure(s, size, 4) + 36; x.save(); x.globalAlpha = a; rr(px, py, w, size + 18, (size + 18) / 2); x.fillStyle = fill; x.fill(); x.restore();
      text(s, px + w / 2, py + size + 4, { size, align: 'center', track: 4, col, a }); return w;
    }
    /** the countdown ring (top right): empties; hot in the last five seconds */
    function ring(cx, cy, r, v, a) {
      const k = K(), left = Math.ceil(v.left || 0), urgent = left <= 5, pulse = urgent ? 1 + 0.08 * Math.sin((v.t || 0) * 12) : 1;
      x.save(); x.globalAlpha = a; x.lineWidth = 6 * k; x.strokeStyle = 'rgba(255,255,255,0.16)'; x.beginPath(); x.arc(cx * k, cy * k, r * k, 0, 7); x.stroke();
      x.strokeStyle = urgent ? '#ff5a2a' : CHROME; if (urgent) { x.shadowColor = '#ff2a00'; x.shadowBlur = 16 * k; }
      x.beginPath(); x.arc(cx * k, cy * k, r * k * pulse, -Math.PI / 2, -Math.PI / 2 + 6.2832 * (1 - clamp(v.k || 0))); x.stroke(); x.restore();
      text(String(left), cx, cy + 12, { size: 34, align: 'center', a, col: urgent ? '#ffb08a' : '#fff' });
    }
    /** header: the kind's tag, the question (one or two lines), the ring and the vote count. -> the y under it */
    function header(v, X0, Y0, W, a, tag) {
      pill(tag, X0 + 28, Y0 + 24, a);
      if (v.active) { ring(X0 + W - 60, Y0 + 48, 28, v, a); text(v.total + (v.total === 1 ? ' vote' : ' votes'), X0 + W - 104, Y0 + 58, { size: 26, align: 'right', col: 'rgba(255,240,225,0.72)', a }); }
      const lines = wrap(v.question, W - 60, 48);
      lines.forEach((l, i) => text(l, X0 + 30, Y0 + 128 + i * 56, { size: 48, a, fit: W - 60 }));
      return Y0 + 128 + (lines.length - 1) * 56 + 26;
    }
    const ageOf = (v) => (v.active ? (v.k || 0) * (v.seconds || 30) : (v.seconds || 30) + (v.result ? v.result.age || 0 : 0));
    const fadeOf = (v) => (v.result ? 1 - ss((v.resultFor || 6) - 0.7, v.resultFor || 6, v.result.age || 0) : 1);
    function enter(v, Y0) { const e = ss(0, 0.35, ageOf(v)); return { a: e * fadeOf(v), y: Y0 + 36 * (1 - e) }; }      // (rises into place from below: never above the safe zone's top)

    // ------------------------------------------------------------------ rate: 1-10 live, the average revealed big
    function rate(v) {
      const X0 = BOX.x0, W = BOX.x1 - BOX.x0, E = enter(v, BOX.y0), a = E.a; if (a <= 0.01) return;
      const R = v.result, H = 560, Y0 = E.y; plate(X0, Y0, W, H, a);
      const y1 = header(v, X0, Y0, W, a, TAG.rate);
      const opts = v.options || [], max = Math.max(1, ...opts.map((o) => o.votes)), avg = R ? R.avg || 0 : v.avg || 0;
      const hx = X0 + 34, hw = W - 68, gy = y1 + 290, gh = 200, bw = hw / 10;
      const dim = R ? 1 - 0.75 * ss(0, 0.5, R.age || 0) : 1;
      // the histogram: one bar per score, crimson at the low end to gold at the top
      for (let i = 0; i < 10; i++) {
        const o = opts[i] || { votes: 0 }, h = gh * (o.votes / max), bx = hx + i * bw + 6, c = i / 9;
        x.save(); x.globalAlpha = a * dim; rr(bx, gy - gh, bw - 12, gh, 8); x.fillStyle = 'rgba(255,240,230,0.06)'; x.fill();
        if (h > 2) { const k = K(), g = x.createLinearGradient(0, (gy - h) * k, 0, gy * k); g.addColorStop(0, c > 0.6 ? GOLD_HI : '#ff6a4a'); g.addColorStop(1, c > 0.6 ? '#c9781a' : CRIMSON_D); rr(bx, gy - h, bw - 12, h, 8); x.fillStyle = g; x.shadowColor = c > 0.6 ? GOLD : CRIMSON; x.shadowBlur = 14 * k; x.fill(); }
        x.restore();
        text(String(i + 1), bx + (bw - 12) / 2, gy + 40, { size: 32, align: 'center', a: a * dim, col: o.votes === max && o.votes > 0 ? GOLD_HI : 'rgba(255,240,225,0.8)' });
      }
      if (!R) {
        // the live average: big chrome number left of the histogram's top, a marker on the scale
        if (v.total) { const mx = hx + (avg - 1) / 9 * (hw - bw) + (bw - 12) / 2 + 6, k = K(); x.save(); x.globalAlpha = a; x.strokeStyle = GOLD; x.lineWidth = 3 * k; x.setLineDash([8 * k, 8 * k]); x.beginPath(); x.moveTo(mx * k, (gy - gh - 14) * k); x.lineTo(mx * k, gy * k); x.stroke(); x.restore(); }
        text(v.total ? avg.toFixed(1) : '--', X0 + 34, y1 + 62, { size: 76, a, grad: 'chrome', stroke: 0 });
        text('LIVE AVERAGE', X0 + 34 + measure(v.total ? avg.toFixed(1) : '--', 76) + 18, y1 + 60, { size: 24, track: 5, a, col: 'rgba(255,240,225,0.7)' });
        text('Type 1 to 10 in chat', X0 + W / 2, Y0 + H - 26, { size: 30, align: 'center', a, col: 'rgba(255,240,225,0.8)' });
        return;
      }
      // the reveal: the average counts up and lands with a punch, its word under it
      const u = R.age || 0, shown = R.total ? avg * ss(0.1, 1.3, u) : 0, punch = u > 1.3 ? 1 + 0.18 * Math.exp(-(u - 1.3) * 8) : 1, cx = X0 + W / 2, cy = y1 + 210;
      if (R.total) {
        const k = K(), burst = ss(1.25, 1.9, u), ra = (1 - burst) * a;
        if (ra > 0.01) { x.save(); x.globalAlpha = ra; x.strokeStyle = GOLD; x.lineWidth = 8 * k * (1 - burst) + 1; x.beginPath(); x.arc(cx * k, (cy - 60) * k, (80 + 260 * burst) * k, 0, 7); x.stroke(); x.restore(); }
        x.save(); x.translate(cx * K(), (cy - 60) * K()); x.scale(punch, punch); x.translate(-cx * K(), -(cy - 60) * K());
        text(shown.toFixed(1), cx, cy + 20, { size: 220, align: 'center', a, grad: u > 1.3 ? 'gold' : 'chrome', glow: u > 1.3 ? '#ff8a1a' : null, stroke: 10 });
        x.restore();
        text('/ 10', cx + measure(avg.toFixed(1), 220) / 2 + 14, cy + 18, { size: 44, a: a * ss(1.2, 1.5, u), col: 'rgba(255,240,225,0.75)' });
        text(rateWord(avg), cx, cy + 96, { size: 56, align: 'center', track: 10, a: a * ss(1.35, 1.7, u), col: '#fff', glow: avg >= 8 ? '#ff3a1a' : null, stroke: 6 });
        text('from ' + R.total + (R.total === 1 ? ' score' : ' scores'), cx, Y0 + H - 26, { size: 28, align: 'center', a: a * ss(1.4, 1.8, u), col: 'rgba(255,240,225,0.7)' });
      } else text('No scores this time', cx, cy, { size: 52, align: 'center', a, col: 'rgba(255,240,225,0.85)' });
    }

    // ------------------------------------------------------------------ verdict: two halves, a stamp on the winner
    function verdict(v) {
      const X0 = BOX.x0, W = BOX.x1 - BOX.x0, E = enter(v, BOX.y0), a = E.a; if (a <= 0.01) return;
      const R = v.result, H = 590, Y0 = E.y, k = K(); plate(X0, Y0, W, H, a);
      const y1 = header(v, X0, Y0, W, a, TAG.verdict);
      const o = v.options || [], gap = 52, hw = (W - 56 - gap) / 2, hy = y1 + 14, hh = 300, u = R ? R.age || 0 : 0;
      const win = R ? R.winner : -1;
      [0, 1].forEach((i) => {
        const op = o[i] || { label: '', share: 0, votes: 0 }, hx = X0 + 28 + i * (hw + gap), good = i === 0;
        const isWin = win === i, lose = R && win >= 0 && !isWin, da = a * (lose ? 1 - 0.6 * ss(0.2, 0.7, u) : 1);
        const sc = isWin ? 1 + 0.07 * Math.exp(-Math.max(0, u - 0.25) * 7) * (u > 0.25 ? 1 : 0) : 1;
        x.save(); x.translate((hx + hw / 2) * k, (hy + hh / 2) * k); x.scale(sc, sc); x.translate(-(hx + hw / 2) * k, -(hy + hh / 2) * k);
        x.globalAlpha = da; rr(hx, hy, hw, hh, 18);
        const g = x.createLinearGradient(0, hy * k, 0, (hy + hh) * k);
        if (good) { g.addColorStop(0, 'rgba(227,20,44,0.85)'); g.addColorStop(1, 'rgba(70,6,12,0.92)'); } else { g.addColorStop(0, 'rgba(120,112,106,0.55)'); g.addColorStop(1, 'rgba(26,20,18,0.92)'); }
        x.fillStyle = g; if (isWin) { x.shadowColor = good ? '#ff3a1a' : '#ffffff'; x.shadowBlur = 40 * k; } x.fill(); x.shadowBlur = 0;
        x.lineWidth = (isWin ? 4 : 2) * k; x.strokeStyle = isWin ? GOLD : 'rgba(255,255,255,0.55)'; x.stroke();
        if (isWin && u < 0.35) { x.globalAlpha = da * (1 - u / 0.35) * 0.8; x.fillStyle = '#fff'; x.fill(); }
        x.restore();
        // the number to type, the word, the share
        x.save(); x.globalAlpha = da; x.beginPath(); x.arc((hx + 44) * k, (hy + 44) * k, 26 * k, 0, 7); x.fillStyle = 'rgba(255,255,255,0.92)'; x.fill(); x.restore();
        text(String(i + 1), hx + 44, hy + 56, { size: 34, align: 'center', col: '#1a0d08', a: da });
        text(op.label, hx + hw / 2, hy + 150, { size: 64, align: 'center', a: da, stroke: 6, fit: hw - 30, grad: good ? null : 'chrome' });
        text(Math.round((op.share || 0) * 100) + '%', hx + hw / 2, hy + 250, { size: 76, align: 'center', a: da, stroke: 6, grad: good ? 'gold' : 'chrome' });
      });
      // VS diamond
      { const cx = X0 + W / 2, cy = hy + hh / 2; x.save(); x.globalAlpha = a; x.translate(cx * k, cy * k); x.rotate(Math.PI / 4); x.fillStyle = 'rgba(12,7,6,0.95)'; x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 2.5 * k; x.fillRect(-24 * k, -24 * k, 48 * k, 48 * k); x.strokeRect(-24 * k, -24 * k, 48 * k, 48 * k); x.restore(); text('VS', cx, cy + 10, { size: 26, align: 'center', a }); }
      // the tug-of-war bar
      { const by = hy + hh + 34, bx = X0 + 28, bw = W - 56, s0 = v.total ? (o[0] ? o[0].share : 0.5) : 0.5, seam = bx + bw * s0;
        x.save(); x.globalAlpha = a; rr(bx, by, bw, 26, 13); x.fillStyle = 'rgba(255,240,230,0.08)'; x.fill(); x.clip();
        const g1 = x.createLinearGradient(bx * k, 0, seam * k, 0); g1.addColorStop(0, CRIMSON_D); g1.addColorStop(1, '#ff4a2a'); x.fillStyle = g1; x.fillRect(bx * k, by * k, (seam - bx) * k, 26 * k);
        const g2 = x.createLinearGradient(seam * k, 0, (bx + bw) * k, 0); g2.addColorStop(0, '#9a928c'); g2.addColorStop(1, '#3a3230'); x.fillStyle = g2; x.fillRect(seam * k, by * k, (bx + bw - seam) * k, 26 * k);
        x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 14 * k; x.fillRect((seam - 2) * k, by * k, 4 * k, 26 * k); x.restore(); }
      if (!R) { text('Type 1 or 2 in chat', X0 + W / 2, Y0 + H - 26, { size: 30, align: 'center', a, col: 'rgba(255,240,225,0.8)' }); return; }
      if (win < 0) { text('No votes this time', X0 + W / 2, Y0 + H - 26, { size: 30, align: 'center', a, col: 'rgba(255,240,225,0.8)' }); return; }
      // the stamp: slams down on the winner, sparks fly
      const hx = X0 + 28 + win * (hw + gap) + hw / 2, sy = hy + hh / 2 + 10, q = ss(0.15, 0.45, u), sa = a * ss(0.15, 0.3, u);
      if (u > 0.4) { x.save(); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { const ang = i * 2.39996, d = (u - 0.4) * (240 + 160 * ((i * 0.618) % 1)), la = a * (1 - ss(0.4, 1.6, u)); if (la <= 0.01) break; const px = hx + Math.cos(ang) * d, py = sy + Math.sin(ang) * d * 0.7; if (px < BOX.x0 || px > BOX.x1 || py < BOX.y0 || py > BOX.y1) continue; x.globalAlpha = la; x.fillStyle = i % 3 ? GOLD : '#ff5a2a'; x.beginPath(); x.arc(px * k, py * k, (5 - 3 * ss(0.4, 1.6, u)) * k, 0, 7); x.fill(); } x.restore(); }
      const word = (o[win] ? o[win].label : '') + '!';
      const sw = Math.min(hw, measure(word, 92, 4) + 60);
      // the slam: big to normal, but never wider than the room between the stamp and the safe zone's sides (its glow and tilt counted)
      const room = Math.min(hx - BOX.x0, BOX.x1 - hx) - 34, sc = Math.min(lerp(2.2, 1, outBack(q)), Math.max(1, room / (sw / 2 + 12)));
      x.save(); x.translate(hx * k, sy * k); x.rotate(-0.14); x.scale(sc, sc);
      x.globalAlpha = sa; rr(-sw / 2, -70, sw, 108, 16); x.lineWidth = 7 * k; x.strokeStyle = GOLD; x.shadowColor = '#ff6a00'; x.shadowBlur = 30 * k; x.stroke(); x.shadowBlur = 0; x.fillStyle = 'rgba(12,6,4,0.55)'; x.fill();
      x.restore();
      x.save(); x.translate(hx * k, sy * k); x.rotate(-0.14); x.scale(sc, sc); x.translate(-hx * k, -sy * k);
      text(word, hx, sy + 16, { size: 92, align: 'center', track: 4, a: sa, grad: 'gold', stroke: 8, fit: sw - 30 });
      x.restore();
      text(R.tie ? 'Tie broken by the dice' : R.total + ' votes: chat has spoken', X0 + W / 2, Y0 + H - 26, { size: 28, align: 'center', a: a * ss(0.5, 0.9, u), col: 'rgba(255,240,225,0.78)' });
    }

    // ------------------------------------------------------------------ the list card: pick, predict, trivia, song-next
    function list(v) {
      const X0 = BOX.x0, W = BOX.x1 - BOX.x0, E = enter(v, BOX.y0), a = E.a; if (a <= 0.01) return;
      const R = v.result, o = v.options || [], subs = o.some((p) => p.sub), rowH = subs ? 112 : 84, k = K(), song = v.kind === 'song-next';
      const u = R ? R.age || 0 : 0, banner = song && R && R.winner >= 0;
      const qLines = wrap(v.question, W - 60, 48).length, headH = 128 + (qLines - 1) * 56 + 26;
      const bodyH = banner ? 330 : o.length * rowH + 8;
      const H = Math.min(BOX.y1 - BOX.y0, headH + bodyH + 78), Y0 = E.y;
      plate(X0, Y0, W, H, a, song ? CRIMSON : v.kind === 'trivia' ? '#ff8a1a' : CRIMSON);
      const y1 = header(v, X0, Y0, W, a, TAG[v.kind] || TAG.poll);
      if (banner) { upNext(v, X0, y1, W, a, u); }
      else o.forEach((p, i) => {
        const y = y1 + i * rowH, right = v.kind === 'trivia' && R && R.answer === i, win = R && R.winner === i, wrong = v.kind === 'trivia' && R && !right;
        const lead = R ? (v.kind === 'trivia' ? right : win) : p.leading && v.total > 0, dim = R && !lead ? 0.38 : 1, da = a * dim;
        const bx = X0 + 108, bw = W - 108 - 30, ry = y + 8, rh = rowH - 16;
        x.save(); x.globalAlpha = da; rr(bx, ry, bw, rh, 14); x.fillStyle = 'rgba(255,240,230,0.07)'; x.fill();
        const w = bw * clamp(p.share || 0);
        if (w > 4) { x.save(); rr(bx, ry, bw, rh, 14); x.clip(); const g = x.createLinearGradient(bx * k, 0, (bx + w) * k, 0); if (right || (lead && R)) { g.addColorStop(0, '#8a4a0a'); g.addColorStop(1, GOLD); } else if (lead) { g.addColorStop(0, CRIMSON_D); g.addColorStop(1, '#ff3a2a'); } else { g.addColorStop(0, '#2a2220'); g.addColorStop(1, '#6a625e'); } x.fillStyle = g; if (lead) { x.shadowColor = R ? GOLD : CRIMSON; x.shadowBlur = 22 * k; } x.fillRect(bx * k, ry * k, w * k, rh * k); x.restore(); }
        if (right) { x.lineWidth = 4 * k; x.strokeStyle = GOLD; rr(bx, ry, bw, rh, 14); x.stroke(); }
        rr(X0 + 30, ry, 66, rh, 14); x.fillStyle = lead ? '#fff' : 'rgba(255,255,255,0.10)'; x.fill(); x.lineWidth = 2 * k; x.strokeStyle = 'rgba(255,255,255,0.7)'; x.stroke();
        x.restore();
        text(String(p.n || i + 1), X0 + 63, ry + rh / 2 + 15, { size: 42, align: 'center', col: lead ? '#1a0d08' : '#fff', a: da });
        const tail = R && (win || right) ? 300 : 120;
        if (p.sub) { text(p.label, bx + 22, ry + 44, { size: 36, a: da, stroke: 4, fit: bw - tail }); text('by ' + p.sub, bx + 22, ry + rh - 16, { size: 27, a: da, col: 'rgba(255,236,220,0.78)', fit: bw - tail }); }
        else text(p.label, bx + 22, ry + rh / 2 + 13, { size: 38, a: da, stroke: 4, fit: bw - tail });
        text(Math.round((p.share || 0) * 100) + '%', X0 + W - 48, ry + rh / 2 + 13, { size: 36, align: 'right', a: da, stroke: 4 });
        if (R && right) text('✓ RIGHT', X0 + W - 140, ry + rh / 2 + 11, { size: 26, align: 'right', track: 3, col: GOLD_HI, a: a * ss(0, 0.3, u), stroke: 4 });
        else if (R && win && v.kind !== 'trivia') text(v.kind === 'predict' ? 'CHAT CALLS IT' : R.tie ? 'WINS THE TIE' : 'WINNER', X0 + W - 140, ry + rh / 2 + 11, { size: 24, align: 'right', track: 3, col: GOLD_HI, a, stroke: 4 });
        else if (wrong && p.votes > 0) text('✗', X0 + W - 140, ry + rh / 2 + 13, { size: 34, align: 'right', col: '#ff6a4a', a: a * 0.8 });
      });
      // the footer: what to type, or what happened
      const fy = Y0 + H - 28, fc = 'rgba(255,240,225,0.8)';
      if (!R) text('Type the number in chat', X0 + W / 2, fy, { size: 30, align: 'center', a, col: fc });
      else if (v.kind === 'trivia') {
        const names = R.winners || [], n = R.nRight || 0;
        if (!n) text('Nobody got it! It was ' + (R.answerLabel || ''), X0 + W / 2, fy, { size: 30, align: 'center', a, col: fc, fit: W - 60 });
        else text('GOT IT: ' + names.slice(0, 4).map((s) => '@' + s).join('  ') + (n > Math.min(4, names.length) ? '  +' + (n - Math.min(4, names.length)) : ''), X0 + W / 2, fy, { size: 30, align: 'center', a: a * ss(0.2, 0.6, u), col: GOLD_HI, fit: W - 60, glow: '#ff8a1a' });
      } else if (R.winner < 0) text(song ? 'No votes: the queue stays as it is' : 'No votes this time', X0 + W / 2, fy, { size: 30, align: 'center', a, col: fc });
      else if (v.kind === 'predict') text('Called it? The host settles it later', X0 + W / 2, fy, { size: 28, align: 'center', a, col: fc });
    }
    /** song-next's winner: the UP NEXT banner (title big, the artist, and the site's answer) */
    function upNext(v, X0, y1, W, a, u) {
      const R = v.result, k = K(), p = (v.options || [])[R.winner] || { label: R.label, sub: R.sub }, mv = v.move || { state: 'pending' };
      const e = ss(0, 0.45, u), cx = X0 + W / 2, top = y1 + 10;
      x.save(); x.globalAlpha = a * e; rr(X0 + 28, top, W - 56, 300, 20);
      const g = x.createLinearGradient(0, top * k, 0, (top + 300) * k); g.addColorStop(0, 'rgba(227,20,44,0.75)'); g.addColorStop(1, 'rgba(40,6,8,0.92)'); x.fillStyle = g; x.shadowColor = '#ff3a1a'; x.shadowBlur = 40 * k * e; x.fill(); x.shadowBlur = 0;
      x.lineWidth = 4 * k; x.strokeStyle = GOLD; x.stroke();
      const sweep = ss(0.1, 0.9, u); if (sweep > 0 && sweep < 1) { x.clip(); const sx = (X0 + 28 + (W - 56) * sweep) * k, sg = x.createLinearGradient(sx - 120 * k, 0, sx + 120 * k, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,246,220,0.45)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sg; x.fillRect(sx - 120 * k, top * k, 240 * k, 300 * k); }
      x.restore();
      text('UP NEXT', cx, top + 62, { size: 40, align: 'center', track: 14, a: a * e, col: GOLD_HI, stroke: 5, glow: '#ff6a00' });
      const lines = wrap(p.label || '', W - 120, 64, 2);
      lines.forEach((l, i) => text(l, cx, top + 140 + i * 66, { size: 64, align: 'center', a: a * ss(0.15, 0.5, u), stroke: 7, fit: W - 110 }));
      text('by ' + (p.sub || ''), cx, top + 160 + (lines.length - 1) * 66 + 52, { size: 36, align: 'center', a: a * ss(0.25, 0.6, u), col: 'rgba(255,240,228,0.92)', fit: W - 110 });
      const line = mv.state === 'moved' ? '✓ LOCKED IN: next free song in the queue' : mv.state === 'refused' ? (mv.line || 'The queue could not move this time') : 'Locking it in' + '...'.slice(0, 1 + Math.floor((u * 3) % 3));
      text(line, cx, top + 300 + 44, { size: 28, align: 'center', a: a * ss(0.4, 0.8, u), col: mv.state === 'moved' ? GOLD_HI : mv.state === 'refused' ? '#ffb08a' : 'rgba(255,240,225,0.8)', fit: W - 60 });
    }

    // ------------------------------------------------------------------ a settled prediction: who called it
    function shout(s) {
      if (!s) return;
      const u = s.age || 0, a = ss(0, 0.3, u) * (1 - ss(7.2, 8, u)); if (a <= 0.01) return;
      const X0 = BOX.x0, W = BOX.x1 - BOX.x0, Y0 = BOX.y0 + 8, names = s.names || [], rows = Math.ceil(Math.min(names.length, 9) / 3), H = 330 + rows * 70, cx = X0 + W / 2, k = K();
      plate(X0, Y0, W, H, a, GOLD);
      pill('PREDICTION', X0 + 28, Y0 + 24, a, { fill: CRIMSON });
      text(s.question || '', X0 + 30, Y0 + 118, { size: 34, a, col: 'rgba(255,240,225,0.85)', fit: W - 60 });
      const sc = 1 + 0.25 * Math.exp(-u * 6);
      x.save(); x.translate(cx * k, (Y0 + 200) * k); x.scale(sc, sc); x.translate(-cx * k, -(Y0 + 200) * k);
      text(s.n ? 'CALLED IT!' : 'NOBODY CALLED IT', cx, Y0 + 218, { size: 92, align: 'center', track: 6, a, grad: 'gold', stroke: 8, glow: '#ff6a00', fit: W - 60 });
      x.restore();
      text('It was: ' + (s.label || ''), cx, Y0 + 280, { size: 36, align: 'center', a, fit: W - 80 });
      names.slice(0, 9).forEach((n, i) => {
        const col = i % 3, row = Math.floor(i / 3), w = (W - 100) / 3, px = X0 + 30 + col * (w + 20), py = Y0 + 314 + row * 70, ca = a * ss(0.3 + i * 0.08, 0.6 + i * 0.08, u);
        x.save(); x.globalAlpha = ca; rr(px, py, w, 54, 27); x.fillStyle = 'rgba(255,200,90,0.16)'; x.fill(); x.lineWidth = 2 * k; x.strokeStyle = 'rgba(255,200,90,0.8)'; x.stroke(); x.restore();
        text('@' + n, px + w / 2, py + 38, { size: 28, align: 'center', a: ca, fit: w - 24 });
      });
      if (s.n > Math.min(9, names.length)) text('+' + (s.n - Math.min(9, names.length)) + ' more called it', cx, Y0 + H - 16, { size: 26, align: 'center', a, col: 'rgba(255,240,225,0.75)' });
    }

    function vote(v) {
      if (!v) return;
      if (v.kind === 'rate') rate(v); else if (v.kind === 'verdict') verdict(v); else list(v);
    }
    return { vote, shout };
  }
  const api = { create, BOX, TAG, rateWord, FONT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.VTVoteCard = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
