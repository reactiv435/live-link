// HATTER COUNTDOWN (Dec 12 show, branch countdown): the brain of the show opening. Pure UMD, no DOM, no clock of its own:
// the page, the tests and the render tool pass the time in seconds.
//
// What it plays (his words, Dec 11): during the opening countdown the rabbit (the Mad Hatter skin) is DORMANT: eyes shut,
// dim, grey. Glass tubes run in from beyond the frame and plug into the mask; glowing fluid is pumped through them. Every
// tap, every new viewer and every gift pumps energy: a pulse of fluid races down a tube into the mask. As energy builds the
// mask sprawls to life: colour spreads out from the sockets over the face, the glow fills in, the tubes writhe harder and
// small twitches start. New viewers' names ride a tube in and pop WELCOME @name at the socket. Engagement callouts rotate
// in the lower third. At ZERO the mask comes fully alive, the eyes OPEN and SPIRAL (the opening sting), the tubes are
// thrown off, and the next scene is the live rabbit tracking his face on a black void. HIS REAL FACE IS NEVER SHOWN.
//
//   const hc = VTHatterCountdown.create({ startAt, endAt, carry, seed });
//   hc.event(e, t)            a cleaned viewer event (js/mask-wire.js cleanEvent: like / gift / comment / follow / share,
//                             and 'join' should LIVE Link ever send one). Returns what it did: { pts, pulses, rider }.
//   const f = hc.step(t, view)   view = the countdown engine's step (js/v9-show-engine.js) or null (the zero = endAt)
//   f = { phase: 'dormant' | 'waking' | 'last10' | 'sting' | 'void', remaining, life, colour, gain, lid, spiral, writhe,
//         flow, glow, surge, pitch, yaw, roll, bs: { ARKit name: 0..1 }, pulses: [{ tube, s, size, kind }], flash: [6],
//         riders: [{ id, text, tube, s, pop, alpha }], callout: { i, title, sub, k, age }, big, tickAge, zero (true once),
//         zeroAge, sting: { flash, shock, title, detach }, voidK, faceK, done, taps, gifts, viewers, energy }
//   VTHatterCountdown.cleanName(raw)   -> { text, rude }   a stranger's name made safe to draw (canvas text only)
//   VTHatterCountdown.points(e)        -> { pts, pulses, size, kind }   the event -> energy mapping
//   VTHatterCountdown.tubePath(spec, s, t, writhe, sag, out)   a tube's centre line (shared by the GL layer and the card)
// Everything stays a finite number whatever the times do (0 dt, a huge jump, a step back, garbage).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHatterCountdown = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const clamp01 = (x) => clamp(x, 0, 1);
  const sstep = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const fin = (x, d) => (Number.isFinite(x) ? x : d);

  // ---------------------------------------------------------------- the words (one block he can edit; never "AI", never cheesy)
  const COPY = Object.freeze({
    wordmark: 'REACTIVVIBE',
    starts: 'THE SHOW STARTS IN',
    live: 'WE ARE LIVE',
    liveSub: "LET'S GET REACTIVE",
    welcome: 'WELCOME',
    newViewer: 'a new viewer',
    callouts: Object.freeze([
      Object.freeze(['TAP THE SCREEN', 'Every tap pumps power into the Hatter']),
      Object.freeze(['SEND GIFTS', 'Gifts cause reactions. Big ones cause chaos']),
      Object.freeze(['GOLDEN BUZZER', 'Is your music gonna win it tonight?']),
      Object.freeze(['WAKE HIM UP', 'He only moves when this room does']),
      Object.freeze(['BRING YOUR PEOPLE', 'Share the LIVE. More eyes, more voltage']),
      Object.freeze(['DROP IN THE QUEUE', 'Your song. His ears. No mercy']),
      Object.freeze(['DO NOT BLINK', 'The opening hits at zero']),
    ]),
  });

  // ---------------------------------------------------------------- a stranger's name, made safe
  // Words that never go on screen (ROT13 so the source reads clean). Substring list: matched anywhere after the name is
  // folded (lower case, leetspeak undone, only letters, runs collapsed). Short list: matched as a whole token only.
  const rot = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 97 + 13) % 26 + 97));
  const SUB = ['shpx', 'fuvg', 'phag', 'avtt', 'avtn', 'snttbg', 'snt', 'ovgpu', 'juber', 'fyhg', 'encvfg', 'ergneq', 'xvxr', 'cravf', 'intvan', 'cbea', 'chffl', 'pbpx', 'qvpx', 'jnax', 'gjng', 'qlxr', 'genaal', 'puvax', 'tbbx', 'anmv', 'uvgyre', 'zbyrfg', 'crqbcuvy', 'frkl', 'frk', 'ahqr', 'abbqf', 'obbof', 'pyvg', 'wvmm', 'qbhpur', 'onfgneq', 'jrgonpx', 'unaqwbo', 'oybjwbo', 'frzra', 'betnfz', 'gvgf', 'fhvpvqr', 'zbgureshpx'].map(rot);
  // (whole tokens only: these sit inside harmless words, e.g. a cucumber, a canal, a torpedo, something spicy)
  const WORD = ['nff', 'gvg', 'pbba', 'ubr', 'xxx', 'xlf', 'phz', 'nany', 'nahf', 'crqb', 'fcvp', 'encr'].map(rot);
  const LEET = { 0: 'o', 1: 'i', 2: 'z', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't', '€': 'e', '£': 'l' };
  const collapse = (s) => s.replace(/(.)\1+/g, '$1');
  const SUBC = SUB.map(collapse);
  function isRude(s) {
    if (typeof s !== 'string' || !s) return false;
    const low = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
    const leet = Array.from(low).map((c) => (LEET[c] !== undefined ? LEET[c] : c)).join('');
    const flat = collapse(leet.replace(/[^a-z]/g, ''));
    for (const w of SUBC) if (w && flat.includes(w)) return true;
    // tokens: split on anything not a letter AND on a case change of the original (BigAss -> big, ass)
    const toks = s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    const all = toks.split(/[^a-z]+/).concat(Array.from(toks).map((ch) => (LEET[ch] !== undefined ? LEET[ch] : ch)).join('').split(/[^a-z]+/));
    for (const tok0 of all) {
      if (!tok0) continue;
      for (const w of WORD) if (tok0 === w || (collapse(w).length >= 3 && collapse(tok0) === collapse(w))) return true;
    }
    return false;
  }
  // control, format and invisible characters (zero widths, direction marks, fillers, variation selectors, tags)
  const INVIS = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202f\u205f-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb]|[\u{e0000}-\u{e007f}]|[\u{1d173}-\u{1d17a}]/gu;
  const MAX_NAME = 20;
  /** a viewer's name as it may be drawn: no control / invisible characters, no combining-mark towers, at most 20 characters
   *  (the 20th an ellipsis), no leading @. A rude one is replaced by "a new viewer". */
  function cleanName(raw) {
    if (typeof raw !== 'string') return { text: '', rude: false };
    let s = raw.slice(0, 200).normalize('NFKC').replace(INVIS, '').replace(/\p{M}+/gu, (m) => m.slice(0, 1)).replace(/\s+/g, ' ').trim().replace(/^@+\s*/, '');
    if (!s || !/[\p{L}\p{N}]/u.test(s)) return { text: '', rude: false };
    if (isRude(s)) return { text: COPY.newViewer, rude: true };
    const g = Array.from(s);
    if (g.length > MAX_NAME) s = g.slice(0, MAX_NAME - 1).join('').trimEnd() + '…';
    return { text: s, rude: false };
  }

  // ---------------------------------------------------------------- the event -> energy mapping
  /** the size of a gift (1 coin .. 5000+), the same scale as the cable rig's: 0.15 small .. 1 huge */
  const giftSize = (coins) => clamp(Math.log10(Math.max(1, Number(coins) || 1) + 1) / 3.7, 0.15, 1);
  /** what one event is worth: energy points, how many pulses run in, how big */
  function points(e) {
    if (!e || typeof e !== 'object') return { pts: 0, pulses: 0, size: 0, kind: '' };
    const type = e.type;
    if (type === 'like') { const n = clamp(Math.round(fin(Number(e.count), 1)), 1, 9999); return { pts: Math.min(14, Math.pow(n, 0.7)), pulses: clamp(Math.ceil(n / 4), 1, 3), size: clamp(0.35 + 0.08 * Math.log2(n), 0.35, 0.8), kind: 'tap' }; }
    if (type === 'gift') {
      const c = clamp(fin(Number(e.coins), 1), 1, 1e6), k = clamp(Math.round(fin(Number(e.count), 1)), 1, 999), z = giftSize(c);
      return { pts: (4 + 14 * z) * Math.pow(Math.min(k, 8), 0.8), pulses: 6, size: 0.7 + 0.8 * z, kind: 'gift' };
    }
    if (type === 'join' || type === 'member') return { pts: 2.5, pulses: 1, size: 0.55, kind: 'join' };
    if (type === 'follow' || type === 'share') return { pts: 3.5, pulses: 2, size: 0.6, kind: 'join' };
    if (type === 'comment') return { pts: 0.8, pulses: 1, size: 0.4, kind: 'tap' };
    return { pts: 0, pulses: 0, size: 0, kind: '' };
  }

  // ---------------------------------------------------------------- the tubes' centre lines (pixels of the picture)
  /**
   * spec = { a: [x, y] (beyond the frame), b: [x, y] (the socket), c1, c2 (the bezier's handles), ph (phase), amp (px) }
   * s 0..1 from a to b; writhe 0..2 how hard it wiggles; sag 0..1 how much it hangs (asleep). out = [x, y, tx, ty]
   */
  function tubePath(spec, s, t, writhe, sag, out) {
    const o = out || [0, 0, 0, 0], u = clamp01(fin(s, 0)), tt = fin(t, 0), wr = clamp(fin(writhe, 0), 0, 3), sg = clamp01(fin(sag, 0));
    const a = spec.a, b = spec.b, c1 = spec.c1, c2 = spec.c2, v = 1 - u;
    const B = (i) => v * v * v * a[i] + 3 * v * v * u * c1[i] + 3 * v * u * u * c2[i] + u * u * u * b[i];
    const D = (i) => 3 * v * v * (c1[i] - a[i]) + 6 * v * u * (c2[i] - c1[i]) + 3 * u * u * (b[i] - c2[i]);
    let x = B(0), y = B(1), tx = D(0), ty = D(1); const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    // the wiggle: two travelling waves across the tube, none at the socket (it is plugged in) and little at the frame's edge
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), 1.15) * (1 - 0.35 * u), ph = fin(spec.ph, 0), amp = fin(spec.amp, 20);
    const w = Math.sin(2 * Math.PI * 1.35 * u - tt * (1.1 + 1.6 * wr) + ph) + 0.45 * Math.sin(2 * Math.PI * 3.1 * u + tt * (0.7 + 1.9 * wr) + 2.1 * ph) + 0.18 * Math.sin(2 * Math.PI * 6.3 * u - tt * 3.7 + ph);
    const d = amp * (0.25 + wr) * env * w;
    x += -ty * d; y += tx * d;
    y += sg * amp * 2.6 * Math.sin(Math.PI * u);      // asleep, the tubes hang
    o[0] = x; o[1] = y; o[2] = tx; o[3] = ty;
    return o;
  }

  // ---------------------------------------------------------------- the countdown's brain
  const TUBES = 6;
  const RUN = 1.05, RIDE = 2.5, POP = 1.7, RIDERS_MAX = 3, RIDERS_QUEUE = 8, RIDER_GAP = 0.65, PULSES_MAX = 48, CALLOUT = 5.6;
  // the sting after the zero (seconds): eyes open, spiral, tubes thrown off, the title, then the void
  const ST = Object.freeze({ eyes: 0.18, spiralIn: 0.35, spiralOut: [3.0, 3.9], detach: [0.25, 1.35], title: [0.08, 3.1], voidIn: [2.3, 3.4], face: [0.35, 1.25], end: 4.0 });
  const K_BANK = 70;      // energy points for 63 % of the chat's share of the wake

  function create({ startAt = 0, endAt = 60, carry = null, seed = 1 } = {}) {
    const t0 = fin(Number(startAt), 0), t1 = Math.max(t0 + 1, fin(Number(endAt), t0 + 60)), c = carry && typeof carry === 'object' ? carry : {};
    let rs = (Math.round(fin(Number(seed), 1)) >>> 0) || 1;
    const rnd = () => { rs ^= rs << 13; rs >>>= 0; rs ^= rs >> 17; rs ^= rs << 5; rs >>>= 0; return rs / 4294967296; };
    const S = {
      lastT: t0, bank: Math.max(0, fin(Number(c.bank), 0)), surge: 0, pulses: [], tube: 0, flash: new Float64Array(TUBES),
      riders: [], rq: [], seen: new Set(), nextRide: -1e9, rid: 0, zeroAt: null, zeroSent: false,
      taps: Math.max(0, Math.round(fin(Number(c.taps), 0))), gifts: Math.max(0, Math.round(fin(Number(c.gifts), 0))), viewers: Math.max(0, Math.round(fin(Number(c.viewers), 0))),
      tw: { at: -9, nextAt: t0 + 3, p: 0, y: 0, r: 0, kind: 0 }, flutter: -9, tickSeen: 11, tickAt: -9, tickN: -1, life: 0,
    };
    if (Array.isArray(c.seen)) for (const n of c.seen.slice(-500)) if (typeof n === 'string') S.seen.add(n);
    const now = (t) => (Number.isFinite(t) ? Math.max(t, S.lastT) : S.lastT);
    function pulse(tube, at, size, kind) {
      if (S.pulses.length >= PULSES_MAX) S.pulses.shift();
      S.pulses.push({ tube: ((tube % TUBES) + TUBES) % TUBES, at, size, kind });
    }
    function rider(text, at) {
      if (S.rq.length >= RIDERS_QUEUE) return false;      // a flood: the newest wait no more (the energy still counts)
      S.rq.push({ text, at }); return true;
    }
    function event(e, t) {
      if (!e || typeof e !== 'object' || S.zeroAt !== null) return { pts: 0, pulses: 0, rider: '' };
      const at = now(t), p = points(e);
      if (!p.kind) return { pts: 0, pulses: 0, rider: '' };
      S.bank += p.pts; S.surge = Math.min(1.6, S.surge + 0.05 * p.pts + (p.kind === 'gift' ? 0.5 : 0));
      if (e.type === 'like') S.taps += clamp(Math.round(fin(Number(e.count), 1)), 1, 9999);
      if (e.type === 'gift') S.gifts += clamp(Math.round(fin(Number(e.count), 1)), 1, 999);
      if (p.kind === 'gift') for (let i = 0; i < TUBES; i++) pulse(i, at + 0.04 * i, p.size, 'gift');
      else for (let i = 0; i < p.pulses; i++) { pulse(S.tube, at + 0.09 * i, p.size, p.kind); S.tube = (S.tube + 1) % TUBES; }
      // a viewer seen for the first time (a join, or the first like / comment / gift / follow from that name): WELCOME
      let said = '';
      const raw = typeof e.name === 'string' && e.name ? e.name : typeof e.handle === 'string' ? e.handle : '';
      const nm = cleanName(raw);
      if (nm.text) {
        const key = (typeof e.uid === 'string' && e.uid) ? 'u' + e.uid : 'n' + String(raw).toLowerCase().slice(0, 60);
        if (!S.seen.has(key)) {
          S.seen.add(key); if (S.seen.size > 600) S.seen.delete(S.seen.values().next().value);
          S.viewers++;
          if (rider(nm.text, at)) said = nm.text;
          if (e.type !== 'join' && e.type !== 'member') { S.bank += 1.5; }      // (a first appearance is a join too)
        }
      }
      return { pts: p.pts, pulses: p.kind === 'gift' ? TUBES : p.pulses, rider: said };
    }
    function step(t, view) {
      const tt = Number.isFinite(t) ? t : S.lastT, dt = clamp(tt - S.lastT, 0, 1e6); S.lastT = Math.max(S.lastT, tt);
      const T = S.lastT, v = view && typeof view === 'object' ? view : null;
      S.surge *= Math.exp(-Math.min(dt, 10) / 0.55); if (!(S.surge >= 0)) S.surge = 0;
      if (!(S.bank >= 0) || S.bank > 1e7) S.bank = 0;
      for (let i = 0; i < TUBES; i++) S.flash[i] *= Math.exp(-Math.min(dt, 10) / 0.28);
      if (S.zeroAt === null && ((v && v.done) || (!v && T >= t1))) S.zeroAt = v && v.done ? T - clamp(fin(v.doneAge, 0), 0, 5) : t1;
      const z = S.zeroAt !== null, za = z ? Math.max(0, T - S.zeroAt) : 0;
      const remaining = v ? Math.max(0, fin(v.remaining, 0)) : Math.max(0, t1 - T);
      // ---- the wake: the clock guarantees a floor, the room does the rest (the bank never goes down: a wake is not lost)
      const u = clamp01((T - t0) / (t1 - t0)), floor = 0.42 * Math.pow(u, 1.6), chat = 1 - Math.exp(-S.bank / K_BANK);
      const pre = Math.min(0.94, floor + (1 - floor) * 0.86 * chat);
      const life = z ? pre + (1 - pre) * sstep(0, 0.22, za) : pre;
      S.life = life;
      // ---- pulses: running in (accelerating: a pump's push), landing = a flash at that tube's socket
      const pulses = [];
      for (const p of S.pulses) {
        const age = T - p.at, k = age / RUN;
        if (age < 0) continue;
        if (k >= 1 && !p.hit) { p.hit = true; S.flash[p.tube] = Math.min(2.2, S.flash[p.tube] + (p.kind === 'gift' ? 1.2 : 0.75) * p.size + 0.2); }
        if (k < 1) pulses.push({ tube: p.tube, s: k * k * (0.55 + 0.45 * k) / 1, size: p.size, kind: p.kind });
      }
      S.pulses = S.pulses.filter((p) => T - p.at < RUN);
      // ---- riders: at most three on screen, one launched every 0.65 s, each rides a tube in, then pops WELCOME at the socket
      if (!z) {
        while (S.rq.length && S.riders.length < RIDERS_MAX && T >= S.nextRide) {
          const q = S.rq.shift(); const used = new Set(S.riders.map((r) => r.tube));
          let tb = -1; for (let k = 0; k < TUBES; k++) { const c2 = (S.tube + k * 5) % TUBES; if (!used.has(c2)) { tb = c2; break; } }
          if (tb < 0) { S.rq.unshift(q); break; }
          S.riders.push({ id: ++S.rid, text: q.text, tube: tb, at: T }); S.nextRide = T + RIDER_GAP; S.tube = (tb + 1) % TUBES;
          pulse(tb, T, 0.5, 'join');
        }
      }
      const riders = [];
      for (const r of S.riders) {
        const age = T - r.at, k = clamp01(age / RIDE), s = 1 - Math.pow(1 - k, 2.2) * (1 - 0.15 * k);
        const popAge = age - RIDE, pop = popAge >= 0 ? popAge : -1;
        if (popAge >= 0 && !r.hit) { r.hit = true; S.flash[r.tube] = Math.min(2.2, S.flash[r.tube] + 1.0); }
        const alpha = (z ? Math.exp(-za / 0.25) : 1) * clamp01(age / 0.25) * (pop < 0 ? 1 : 1 - sstep(POP - 0.45, POP, pop));
        riders.push({ id: r.id, text: r.text, tube: r.tube, s: clamp01(s), pop, alpha });
      }
      S.riders = S.riders.filter((r) => T - r.at < RIDE + POP && !(z && za > 1));
      // ---- the last ten (the engine put each number on the beat): the eyes flutter on 3, 2, 1
      let big = -1;
      if (v && v.big && Number.isFinite(v.n) && v.n >= 0) {
        big = v.n;
        if (v.n < S.tickSeen) { S.tickSeen = v.n; S.tickAt = T - clamp(fin(v.tickAge, 0), 0, 2); S.tickN = v.n; if (v.n > 0) { S.surge = Math.min(1.6, S.surge + 0.35); for (let i = 0; i < TUBES; i++) pulse(i, S.tickAt + 0.02 * i, 0.45 + 0.04 * (10 - v.n), 'tick'); } }
      }
      const tickAge = S.tickAt > -9 ? Math.max(0, T - S.tickAt) : 99;
      // ---- twitches: rare and small while it wakes, more and sharper as it comes alive (never while fully asleep)
      const tw = S.tw;
      if (!z && life > 0.18 && T >= tw.nextAt) {
        tw.at = T; tw.kind = Math.floor(rnd() * 4); const g = 0.4 + life;
        tw.p = (rnd() - 0.5) * 0.10 * g; tw.y = (rnd() - 0.5) * 0.16 * g; tw.r = (rnd() - 0.5) * 0.12 * g;
        const rate = 0.12 + 1.1 * life * life + 0.8 * S.surge; tw.nextAt = T + (0.35 + rnd() * 1.6) / rate;
      }
      const twAge = T - tw.at, twK = twAge >= 0 && twAge < 0.6 ? Math.exp(-twAge / 0.09) * (twAge < 0.03 ? twAge / 0.03 : 1) : 0;
      const flutterK = S.tickN >= 1 && S.tickN <= 3 && !z ? Math.exp(-Math.pow((tickAge - 0.1) / 0.06, 2)) : 0;
      // ---- the head: bowed asleep, breathing; it lifts as it wakes; the zero snaps it up
      const breathe = Math.sin((T - t0) * 2 * Math.PI / 4.8), sway = Math.sin((T - t0) * 2 * Math.PI / 9.1);
      const bow = -0.20 * (1 - life) - 0.03, build = z ? 0 : sstep(3.0, 0.3, remaining), inhale = z ? 0 : sstep(0.35, 0.05, remaining);
      const rest = bow + 0.018 * breathe * (1 - 0.6 * build) - 0.05 * build - 0.03 * inhale;
      const lift = 0.05, back = (x) => { const k = clamp01(x), cc = 1.7; return 1 + (cc + 1) * Math.pow(k - 1, 3) + cc * Math.pow(k - 1, 2); };
      const pitch = (z ? rest + (lift - rest) * back(za / 0.55) : rest) + twK * tw.p * (z ? 0 : 1);
      const yaw = (z ? 0.25 : 1) * 0.04 * sway * (0.6 + 0.4 * life) + twK * tw.y * (z ? 0 : 1);
      const roll = (z ? 0.25 : 1) * 0.025 * Math.sin((T - t0) * 2 * Math.PI / 6.7) + twK * tw.r * (z ? 0 : 1);
      // ---- small twitches in the face too (a nose, a lip corner, a brow): blendshape names the skin reads
      const bs = {};
      if (!z && twK > 0.02) {
        const a = twK * (0.35 + 0.65 * life);
        if (tw.kind === 0) { bs.noseSneerLeft = 0.9 * a; bs.noseSneerRight = 0.6 * a; }
        else if (tw.kind === 1) { bs.mouthLeft = 0.7 * a; bs.cheekSquintLeft = 0.6 * a; }
        else if (tw.kind === 2) { bs.browInnerUp = 0.8 * a; bs.browOuterUpRight = 0.6 * a; }
        else { bs.mouthRight = 0.7 * a; bs.jawOpen = 0.18 * a; }
      }
      // ---- the eyes: shut while it sleeps (they crack open a hair in a twitch late on, and flutter on 3, 2, 1); open at the zero
      const crack = !z && life > 0.55 ? 0.12 * twK * (life - 0.55) / 0.45 : 0;
      const lid = z ? 1 - sstep(0, ST.eyes, za) : clamp01(1 - crack - 0.32 * flutterK + 0.0 * inhale);
      const spiral = z ? sstep(0.04, ST.spiralIn, za) * (1 - sstep(ST.spiralOut[0], ST.spiralOut[1], za)) : 0;
      // ---- the look: colour comes in from the sockets; the gain from dim to full; the glow; the tubes' wiggle and flow
      const colour = clamp01(life);
      const gain = z ? 1 : 0.30 + 0.62 * Math.pow(life, 0.85) + 0.10 * S.surge * life + 0.08 * build - 0.12 * inhale;
      const glow = z ? 1 + 1.6 * Math.exp(-za / 0.5) : 0.12 + 0.85 * life + 0.5 * S.surge + 0.3 * build;
      const writhe = z ? 1.8 * Math.exp(-za / 0.6) : 0.10 + 0.85 * life + 0.55 * S.surge + 0.35 * build + (tickAge < 0.3 ? 0.4 * Math.exp(-tickAge / 0.1) : 0);
      const flow = z ? 3.0 : 0.18 + 1.6 * life + 1.2 * S.surge + 0.6 * build;
      const sag = z ? 0 : (1 - life) * (1 - build);
      // ---- callouts: one at a time, rotating; none in the last ten (the number owns the screen)
      const N = COPY.callouts.length, ct = Math.max(0, T - t0), ci = Math.floor(ct / CALLOUT) % N, cAge = ct - Math.floor(ct / CALLOUT) * CALLOUT;
      const ck = sstep(0, 0.45, cAge) * (1 - sstep(CALLOUT - 0.4, CALLOUT, cAge)) * (z ? 0 : 1) * sstep(10.4, 11.4, remaining);
      // ---- the sting
      let zero = false; if (z && !S.zeroSent) { S.zeroSent = true; zero = true; for (let i = 0; i < TUBES; i++) S.flash[i] = 2.2; }
      const sting = z ? { flash: Math.exp(-za / 0.32), shock: za < 1.4 ? za : -1, title: sstep(ST.title[0], ST.title[0] + 0.12, za) * (1 - sstep(ST.title[1] - 0.5, ST.title[1], za)), detach: sstep(ST.detach[0], ST.detach[1], za) } : { flash: 0, shock: -1, title: 0, detach: 0 };
      const voidK = z ? sstep(ST.voidIn[0], ST.voidIn[1], za) : 0;
      const faceK = z ? sstep(ST.face[0], ST.face[1], za) : 0;
      const done = z && za >= ST.end;
      const phase = z ? (done || voidK >= 1 ? 'void' : 'sting') : big > 0 || remaining <= 10.5 ? 'last10' : life < 0.2 ? 'dormant' : 'waking';
      const out = {
        phase, remaining, life, colour, gain: clamp(gain, 0, 2), lid: clamp01(lid), spiral: clamp01(spiral), writhe: clamp(writhe, 0, 3), flow: clamp(flow, 0, 5), glow: clamp(glow, 0, 4),
        surge: S.surge, sag: clamp01(sag), build, inhale, pitch, yaw, roll, bs, pulses, flash: Array.from(S.flash), riders,
        callout: { i: ci, title: COPY.callouts[ci][0], sub: COPY.callouts[ci][1], k: clamp01(ck), age: cAge },
        big, tickAge: Math.min(tickAge, 99), zero, zeroAge: za, sting, voidK, faceK, done,
        taps: S.taps, gifts: S.gifts, viewers: S.viewers, energy: Math.round(life * 100), queued: S.rq.length,
      };
      for (const k of Object.keys(out)) if (typeof out[k] === 'number' && !Number.isFinite(out[k])) out[k] = 0;
      return out;
    }
    /** what a new press (or a new time) carries on from this one */
    function carryOut() { return { bank: S.bank, taps: S.taps, gifts: S.gifts, viewers: S.viewers, seen: Array.from(S.seen).slice(-500) }; }
    return { event, step, carry: carryOut, startAt: t0, endAt: t1, state: S };
  }
  return { create, cleanName, isRude, points, giftSize, tubePath, COPY, TUBES, ST, RUN, RIDE, POP, RIDERS_MAX, RIDERS_QUEUE, MAX_NAME };
});
