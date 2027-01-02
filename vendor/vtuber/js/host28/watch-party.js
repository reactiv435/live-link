// SHOW 3.1 WATCH PARTY (Dec 19). The owner: "if someone sends me a video and I play it from the app, be intelligent enough
// to understand it's a video that shows on the screen. Maybe shrink our avatar, and all the bunnies look up at the screen.
// Bonus points if they eat popcorn."
//
// THREE PARTS, ONE FILE (the Show Director's pattern)
//   1. core(opts)  pure (node test: tests/show31-watch-party.test.js). Decides WATCHING from signals that already exist:
//                  - local: the in-app site console reports a <video> with a real picture (videoWidth > 0) playing
//                    (src/private-media-edge.js -> src/core/private-review-pane.js status().video). Audio-only = no.
//                  - site:  the website song feed says the active submission is type 'video' and its player is playing.
//                  - manual: the desk's one-click "Watch mode" pad (for when detection misses). Esc ends it.
//                  The "Watch party" switch (default ON) gates everything: OFF = nothing on this page ever changes.
//                  "Video on stream" (default OFF, kept with it in localStorage 'rv-watch-party'.show): OFF = the app never
//                  captures the video's picture and the stage screen shows the NOW WATCHING card; ON = the picture.
//   2. desk half   (vtuber.html) one message to the stage: { t:'rv-watch', on:true|false, look, at } on every change and
//                  every 4 s while on (a heartbeat: a stage that stops hearing it ends the watch by itself after 12 s).
//                  The Show Director reads watching() and holds its ambient moments (js/host28/show-director.js).
//   3. stage half  (avatar.html) the host eases to a small picture in a corner (CSS on the host's own layers, so
//                  tracking keeps running and the avatar is NEVER switched), the room "lights go down" around a screen
//                  frame where the video sits, and every Mochi turns to the screen with a popcorn bucket and munches
//                  (js/mochi/physics-pose.js asks crowd() each frame; null = off = the crowd exactly as before).
//
// It never writes to the website, never calls an endpoint, never touches OBS, the camera or the cast lease.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else { root.RVWatchParty = api; try { api.boot(root); } catch (e) { /* the show works without its watch party */ } }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  const HEARTBEAT_MS = 4000, STAGE_EXPIRE_MS = 12000, END_GRACE_S = 1.5, EASE_S = 0.6;
  const LOOKS = Object.freeze(['turn', 'backs']);
  const FILMS = Object.freeze(['video', 'music_video', 'ai_film']);      // the website's names for a work you watch

  // ================================================================ 1. the pure detector
  /**
   * observe({ t (s), enabled, local:{video:boolean|null, full:boolean}, site:{id, type, playing} })
   *   -> { on, why, changed }
   * manual(t) toggles the one-click pad · escape(t) ends the watch now and keeps it off until this video stops.
   */
  function core(opts) {
    const o = opts || {};
    let on = false, manualOn = false, snoozeKey = null, why = 'off', lastVideoAt = -1e9, enabled = o.enabled !== false, key = '';
    function autoVideo(s) {
      const local = !!(s.local && s.local.video === true);
      const site = !!(s.site && FILMS.includes(s.site.type) && s.site.playing === true);
      return { any: local || site, local, site, key: site ? 'site:' + String(s.site.id || '') : local ? 'local' : '' };
    }
    function observe(s) {
      const t = Number.isFinite(s && s.t) ? s.t : 0;
      if (s && typeof s.enabled === 'boolean') enabled = s.enabled;
      const v = autoVideo(s || {}), was = on;
      if (v.any) { lastVideoAt = t; key = v.key || key; }
      const auto = v.any || (on && !manualOn && t - lastVideoAt < END_GRACE_S);   // a seek / a buffering blip is not an end
      // the snooze (Esc, or the pad pressed off during a video) lasts until that video stops
      if (snoozeKey && !v.any && t - lastVideoAt >= END_GRACE_S) snoozeKey = null;
      if (!enabled) { on = false; manualOn = false; why = 'switched off'; }
      else if (manualOn) { on = true; why = 'manual'; }
      else if (auto && !snoozeKey) { on = true; why = v.local ? 'video in the site console' : v.site ? 'the site is playing a video' : 'video (grace)'; }
      else { on = false; why = snoozeKey ? 'Esc: off until this video stops' : 'no video'; }
      return { on, why, changed: on !== was, video: v.any };
    }
    function manual(t) {
      if (!enabled) return { on: false, why: 'switched off', changed: false };
      if (on) { manualOn = false; snoozeKey = key || 'manual'; on = false; why = 'Watch mode off'; return { on, why, changed: true }; }
      manualOn = true; snoozeKey = null; on = true; why = 'manual'; return { on, why, changed: true };
    }
    function escape() {
      if (!on) return { on, why, changed: false };
      manualOn = false; snoozeKey = key || 'manual'; on = false; why = 'Esc: off until this video stops'; return { on, why, changed: true };
    }
    return { observe, manual, escape, get on() { return on; }, get why() { return why; }, get enabled() { return enabled; }, get manualOn() { return manualOn; },
      setEnabled(v) { enabled = !!v; if (!enabled) { on = false; manualOn = false; } } };
  }

  // ================================================================ the screen's picture (pure; node test)
  // The stage's screen shows the video's own picture (frames from the host's site console, via the app: never the
  // console page) while frames arrive; a paused film keeps its last picture; no picture (none yet, unreadable, or the
  // feed went quiet) = the NOW WATCHING card. Frame = {seq, w, h, jpeg|null, t, paused} | null.
  const FRAME_FRESH_MS = 1500, PAUSED_FRESH_MS = 2500, FIRST_FRAME_WAIT_MS = 1800;
  function screenMode(s) {
    const o = s || {}, now = +o.now || 0;
    if (!o.on) return 'off';
    if (o.show === false) return 'card';   // "Show video on stream" is off (the default): the card, never a picture
    if (o.lastFrameAt && now - o.lastFrameAt < (o.paused ? PAUSED_FRESH_MS : FRAME_FRESH_MS) && !(o.noneAt > o.lastFrameAt)) return 'video';
    if (!o.lastFrameAt && !o.noneAt && now - (o.since || 0) < FIRST_FRAME_WAIT_MS) return 'wait';   // the first frame is on its way
    return 'card';
  }
  /** one validated frame message, or null (anything with a string, an extra key or a wrong size is dropped) */
  function frameMsg(f) {
    if (!f || typeof f !== 'object') return null;
    const keys = Object.keys(f).sort().join(',');
    if (keys !== 'h,jpeg,paused,seq,t,w') return null;
    if (!Number.isSafeInteger(f.seq) || !Number.isSafeInteger(f.t) || typeof f.paused !== 'boolean') return null;
    if (f.jpeg === null) return f.w === 0 && f.h === 0 ? { seq: f.seq, none: true } : null;
    const okBytes = f.jpeg && typeof f.jpeg.length === 'number' && f.jpeg.length >= 64 && f.jpeg[0] === 0xff && f.jpeg[1] === 0xd8;
    if (!okBytes || !Number.isInteger(f.w) || !Number.isInteger(f.h) || f.w < 2 || f.h < 2 || f.w > 1280 || f.h > 720) return null;
    return { seq: f.seq, w: f.w, h: f.h, jpeg: f.jpeg, t: f.t, paused: f.paused };
  }
  /** "Artist · Title" for the card: short plain text only (a link or an address is never shown) */
  function nowPlaying(np) {
    const clean = (v) => typeof v === 'string' ? v.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    if (!np || typeof np !== 'object') return '';
    const bad = (v) => /:\/\/|www\.|\b[a-z0-9-]+\.(?:[a-z0-9-]+\.)*(?:com|net|org|io|app|co|dev|me|tv|ly|gg|xyz|link|site|cloud|storage)\b/i.test(v);
    const t = clean(np.title), a = clean(np.artist);
    return [a, t].filter((v) => v && !bad(v)).join(' \u00b7 ');
  }

  // ================================================================ popcorn art (procedural, pre-rendered once)
  function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /** one fluffy kernel: four lobes, a butter blush, a hull fleck (drawn at x,y, size r) */
  function kernel(g, x, y, r, rand, dark) {
    const lobes = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + rand() * 0.9, d = r * (0.34 + 0.18 * rand()), rr = r * (0.52 + 0.22 * rand());
      const cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d * 0.85;
      const grd = g.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, rr * 0.1, cx, cy, rr);
      grd.addColorStop(0, dark ? '#f6e7c2' : '#fffdf6'); grd.addColorStop(0.62, dark ? '#e9cf94' : '#fbefcf'); grd.addColorStop(1, dark ? '#c9a061' : '#e8c987');
      g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fillStyle = grd; g.fill();
    }
    if (rand() < 0.75) { g.beginPath(); g.ellipse(x + r * 0.15, y + r * 0.1, r * 0.42, r * 0.3, rand() * 3, 0, Math.PI * 2); g.fillStyle = 'rgba(255,196,48,.42)'; g.fill(); }
    if (rand() < 0.6) { g.beginPath(); g.ellipse(x - r * 0.25, y + r * 0.35, r * 0.17, r * 0.1, rand() * 3, 0, Math.PI * 2); g.fillStyle = 'rgba(120,62,22,.75)'; g.fill(); }
  }
  let ART = null;
  /** the bucket (red and cream stripes, a crimson band, a gold star, a heaped dome of popcorn) and two loose kernels */
  function art(doc) {
    if (ART || !doc) return ART;
    const mk = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
    const S = 3, W = 160, H = 210;   // drawn at 3x the design units, scaled down on the crowd
    const buckets = [];
    for (let v = 0; v < 3; v++) {
      const c = mk(W * S, H * S), g = c.getContext('2d'); g.scale(S, S);
      const rand = rnd(9001 + v * 77);
      const top = 78, bot = 200, tw = 122, bw = 88, cx = 80;
      const xAt = (f, y) => { const k = (y - top) / (bot - top), w = tw + (bw - tw) * k; return cx - w / 2 + f * w; };
      // the heap behind the rim (back kernels, darker)
      for (let i = 0; i < 16; i++) { const a = rand(), x = 26 + a * 108, y = 70 - 26 * Math.sin(a * Math.PI) + rand() * 10; kernel(g, x, y, 10 + rand() * 4, rand, true); }
      // the bucket body: stripes that follow the taper
      g.save(); g.beginPath(); g.moveTo(xAt(0, top), top); g.lineTo(xAt(1, top), top); g.lineTo(xAt(1, bot) - 3, bot - 4); g.quadraticCurveTo(xAt(1, bot) - 6, bot + 1, xAt(1, bot) - 12, bot + 1);
      g.lineTo(xAt(0, bot) + 12, bot + 1); g.quadraticCurveTo(xAt(0, bot) + 6, bot + 1, xAt(0, bot) + 3, bot - 4); g.closePath(); g.clip();
      const N = 7;
      for (let i = 0; i < N; i++) {
        g.beginPath(); g.moveTo(xAt(i / N, top - 2), top - 2); g.lineTo(xAt((i + 1) / N, top - 2), top - 2); g.lineTo(xAt((i + 1) / N, bot + 3), bot + 3); g.lineTo(xAt(i / N, bot + 3), bot + 3); g.closePath();
        g.fillStyle = i % 2 ? '#fff4e2' : '#d0142f'; g.fill();
      }
      // round-body shading: lit from the left, the screen's glow on the rim
      const sh = g.createLinearGradient(xAt(0, 140), 0, xAt(1, 140), 0);
      sh.addColorStop(0, 'rgba(255,255,255,.30)'); sh.addColorStop(0.22, 'rgba(255,255,255,.06)'); sh.addColorStop(0.6, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(40,0,6,.42)');
      g.fillStyle = sh; g.fillRect(0, top - 4, W, bot - top + 10);
      const vs = g.createLinearGradient(0, top, 0, bot); vs.addColorStop(0, 'rgba(0,0,0,0)'); vs.addColorStop(1, 'rgba(30,0,4,.30)'); g.fillStyle = vs; g.fillRect(0, top, W, bot - top + 4);
      g.restore();
      // the band and its chrome lip
      g.beginPath(); g.moveTo(xAt(0, top) - 4, top - 2); g.lineTo(xAt(1, top) + 4, top - 2); g.lineTo(xAt(1, top + 20) + 2, top + 20); g.lineTo(xAt(0, top + 20) - 2, top + 20); g.closePath();
      const band = g.createLinearGradient(0, top - 2, 0, top + 20); band.addColorStop(0, '#a50d22'); band.addColorStop(0.5, '#7c0716'); band.addColorStop(1, '#5a0410'); g.fillStyle = band; g.fill();
      g.lineWidth = 2.4; g.strokeStyle = '#f3e3d6'; g.beginPath(); g.moveTo(xAt(0, top) - 4, top - 2); g.lineTo(xAt(1, top) + 4, top - 2); g.stroke();
      g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(xAt(0, top) - 1, top + 1.4); g.lineTo(xAt(0.45, top) , top + 1.4); g.stroke();
      // the gold star on the band
      g.save(); g.translate(cx, top + 9.5); g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3.4 : 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath();
      const gold = g.createLinearGradient(0, -8, 0, 8); gold.addColorStop(0, '#fff1b0'); gold.addColorStop(0.5, '#f2b632'); gold.addColorStop(1, '#a86a0c'); g.fillStyle = gold; g.fill(); g.lineWidth = 0.8; g.strokeStyle = '#5a3405'; g.stroke(); g.restore();
      // the outline (a soft ink edge, like the Mochi art)
      g.lineWidth = 2; g.strokeStyle = 'rgba(52,8,14,.55)';
      g.beginPath(); g.moveTo(xAt(0, top + 20) - 2, top + 20); g.lineTo(xAt(0, bot) + 3, bot - 4); g.quadraticCurveTo(xAt(0, bot) + 6, bot + 1, xAt(0, bot) + 12, bot + 1); g.lineTo(xAt(1, bot) - 12, bot + 1); g.quadraticCurveTo(xAt(1, bot) - 6, bot + 1, xAt(1, bot) - 3, bot - 4); g.lineTo(xAt(1, top + 20) + 2, top + 20); g.stroke();
      // the front of the heap spills over the rim
      for (let i = 0; i < 11; i++) { const a = rand(), x = 22 + a * 116, y = 80 - 30 * Math.sin(a * Math.PI) + rand() * 9; kernel(g, x, y, 11 + rand() * 4, rand, false); }
      for (let i = 0; i < 3; i++) kernel(g, 50 + i * 30 + rand() * 8, 44 - rand() * 12 - (i === 1 ? 10 : 0), 11, rand, false);
      buckets.push(c);
    }
    const kernels = [];
    for (let v = 0; v < 3; v++) { const c = mk(36 * S, 36 * S), g = c.getContext('2d'); g.scale(S, S); kernel(g, 18, 18, 12, rnd(31 + v * 13), false); kernels.push(c); }
    ART = { buckets, kernels, W, H };
    return ART;
  }

  // ================================================================ 3a. the crowd hook (js/mochi/physics-pose.js paint)
  // amount 0..1 eases in and out; look 'turn' = each Mochi turns three-quarters toward the screen and tips its head up,
  // 'backs' = the cinema view: they turn their backs to us to face the screen (tails showing), popcorn at their side.
  const W8 = { amount: 0, target: 0, at: 0, look: 'turn', last: 0, seen: 0, flipAt: -1e9 };
  // THE ENTRANCE (19 Dec, owner: "a puff of smoke ... the screen moves into position, the Mochi grab their popcorn, the
  // avatar shrinks into position"). Each Mochi reaches for its bucket on its own beat (0.25-0.75 s after the cue, seeded by
  // seat), with a small hop; on the way out they set it down, staggered the same way. grab(i, since, on) -> 0..1.
  const GRAB_S = 0.32, SETDOWN_S = 0.28, EXIT_HOLD_S = 1.0;
  const grabDelay = (i) => 0.25 + (((i | 0) * 0.137) % 1) * 0.5;
  function grab(i, since, on) {
    if (on) return ease((since - grabDelay(i)) / GRAB_S);
    return 1 - ease((since - grabDelay(i) * 0.6) / SETDOWN_S);
  }
  /** the hop while reaching: 0..1..0 over the grab (on the way in only) */
  function hop(i, since, on) { if (!on) return 0; const u = (since - grabDelay(i)) / GRAB_S; return u > 0 && u < 1.25 ? Math.sin(Math.PI * Math.min(1, u / 1.25)) : 0; }
  const frac = (x) => x - Math.floor(x), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  /** per Mochi: its munch clock (seeded by seat), so a room of 30 never chews in unison */
  function cycle(i, t) {
    const T = 3.3 + ((i * 0.618) % 1) * 2.6, u = frac(t / T + i * 0.377), n = Math.floor(t / T + i * 0.377);
    return { u, n, toss: (n + i) % 3 === 0 };
  }
  function eligible(r) {
    if (!r || r.vis < 0.5 || r.grip || r.panic || r.finale || r.room || r.kind === 'perch' || r.kind === 'enter' || r.kind === 'eat') return false;
    return !(r.p && r.p.action && r.p.action.kind && r.p.action.kind !== 'enter');
  }
  function crowd(t, doc) {
    const now = Number.isFinite(t) ? t : 0;
    if (W8.last) { const dt = clamp(now - W8.last, 0, 0.25); W8.amount += clamp(W8.target - W8.amount, -dt / EASE_S, dt / EASE_S); }
    W8.last = now;
    if (W8.target !== W8.seen) { W8.seen = W8.target; W8.flipAt = now; }
    const since = now - W8.flipAt, entering = W8.target === 1;
    if (W8.amount <= 0.001 && W8.target === 0 && since > EXIT_HOLD_S) return null;
    const A = art(doc || (root.document || null)); if (!A) return null;
    const k = ease(W8.amount), backs = W8.look === 'backs';
    function bucket(c, r, x, y, w, alpha) {
      const img = A.buckets[(r.i | 0) % 3], h = w * A.H / A.W;
      const q = c.imageSmoothingQuality; c.imageSmoothingQuality = 'high';
      c.globalAlpha *= alpha; c.drawImage(img, x - w / 2, y - h * 0.62, w, h); c.imageSmoothingQuality = q;
    }
    function flying(c, r, X, Y, h, t2, top, mouth) {
      const cy = cycle(r.i | 0, t2), u = cy.u;
      const img = A.kernels[((r.i | 0) + cy.n) % 3], s = h * 0.15;
      if (u < 0.34) {   // up from the bucket to the mouth; one time in three it is tossed high and caught
        const v = u / 0.34, apex = cy.toss ? h * 0.95 : h * 0.18;
        const x = top.x + (mouth.x - top.x) * v, y = top.y + (mouth.y - top.y) * v - apex * 4 * v * (1 - v);
        c.save(); c.translate(x, y); c.rotate(v * (cy.toss ? 9 : 3)); c.drawImage(img, -s / 2, -s / 2, s, s); c.restore();
      } else if (u < 0.52) {   // nom: crumbs at the mouth
        const v = (u - 0.34) / 0.18;
        for (let j = 0; j < 3; j++) { const a = -Math.PI / 2 + (j - 1) * 0.9, d = h * (0.05 + 0.1 * v); c.globalAlpha = (1 - v) * 0.9 * k; c.beginPath(); c.arc(mouth.x + Math.cos(a) * d, mouth.y + Math.sin(a) * d * 0.7 - h * 0.02, h * 0.018, 0, Math.PI * 2); c.fillStyle = j === 1 ? '#ffd76a' : '#fff3d0'; c.fill(); }
        c.globalAlpha = k;
      } else if (u > 0.8 && (r.i | 0) % 4 === 0) {   // now and then a kernel pops out of the bucket and drops back in
        const v = (u - 0.8) / 0.2, y = top.y - h * 0.32 * 4 * v * (1 - v);
        c.save(); c.translate(top.x + h * 0.06, y); c.rotate(v * 6); c.drawImage(img, -s * 0.4, -s * 0.4, s * 0.8, s * 0.8); c.restore();
      }
    }
    return {
      amount: k, look: W8.look, since, entering,
      /** before the doll is posed: pick the view, tip the head toward the screen, (backs) the bucket behind the body */
      before(c, r, t2) {
        if (!eligible(r) || (k < 0.02 && !(grab(r.i, since, entering) > 0.01))) return;
        const X = r.X, Y = r.Y, h = r.h; if (!Number.isFinite(X + Y + h)) return;
        if (k > 0.5) r.faceView = backs ? 8 : 6;
        r.watchOn = true;
        const dir = r.x > 194 ? -1 : 1, pivot = Y - h * 0.5;
        // three-quarter: tip back toward the screen above (a small, living sway with the munch)
        const sway = backs ? 0 : Math.sin(t2 * 1.3 + (r.i | 0)) * 0.012;
        const tilt = (backs ? 0 : -0.09 * dir) * k + sway * k;
        const up = hop(r.i, since, entering) * h * 0.075;
        if (up) c.translate(0, -up);
        if (tilt) { c.translate(X, pivot); c.rotate(tilt); c.translate(-X, -pivot); }
        const g = grab(r.i, since, entering);
        if (backs && g > 0.01) bucket(c, r, X + dir * h * 0.34, Y - h * 0.16 + (1 - g) * h * 0.2, h * 0.4 * (0.55 + 0.45 * g), g);
      },
      /** after the doll: the bucket held at the belly (front views) and the kernel on its way to the mouth */
      after(c, r, t2) {
        if (!r.watchOn) return; r.watchOn = false;
        const X = r.X, Y = r.Y, h = r.h, dir = r.x > 194 ? -1 : 1;
        const g = grab(r.i, since, entering);
        c.globalAlpha = Math.max(k, Math.min(1, g * 1.6));
        if (backs) {
          if (k <= 0.5 || g < 0.9) return;
          const top = { x: X + dir * h * 0.34, y: Y - h * 0.4 }, mouth = { x: X + dir * h * 0.12, y: Y - h * 0.86 };
          flying(c, r, X, Y, h, t2, top, mouth);
          return;
        }
        // the bucket comes up from below into the paws (and goes back down on the way out)
        const pop = g, w = h * 0.46 * (0.55 + 0.45 * pop);
        const bx = X + dir * h * 0.05, by = Y - h * 0.19 + (1 - pop) * h * 0.24;
        if (pop > 0.01) bucket(c, r, bx, by, w, Math.min(1, pop * 1.6));
        c.globalAlpha = k;
        if (k > 0.5 && pop > 0.9) flying(c, r, X, Y, h, t2, { x: bx, y: by - w * 0.62 * A.H / A.W * 0.55 }, { x: X + dir * h * 0.13, y: Y - h * 0.47 });
      },
    };
  }

  // ================================================================ 3c. the smoke puff (the entrance and the exit)
  // Pre-rendered billows (many soft overlapping lobes under a round falloff, lit from above) in three tints: warm stage
  // grey, crimson and chrome. A puff = ~30 of them blooming out of the screen's centre with drag, growing and turning as
  // they thin, a crimson core flash and chrome sparks (additive). drawImage only, ~1.6 s, then the layer sleeps.
  let PUFF = null;
  function puffArt(doc) {
    if (PUFF !== null) return PUFF;
    try {
      const tints = [['#efe6e2', '#b3a5a1', '#4f4341'], ['#ff7d8f', '#c8132f', '#3d040c'], ['#ffffff', '#dcd6d3', '#7b7472']];
      const out = [];
      tints.forEach((tc, ti) => {
        for (let v = 0; v < 3; v++) {
          const c = doc.createElement('canvas'); c.width = 192; c.height = 192; const g = c.getContext('2d'); if (!g) throw Error('no 2d');
          const rand = rnd(4242 + ti * 97 + v * 13);
          for (let i = 0; i < 34; i++) {
            const a = rand() * Math.PI * 2, d = Math.pow(rand(), 0.7) * 54, x = 96 + Math.cos(a) * d * 1.08, y = 100 + Math.sin(a) * d * 0.86;
            const r = 20 + rand() * 32, grd = g.createRadialGradient(x - r * 0.3, y - r * 0.38, r * 0.05, x, y, r);
            grd.addColorStop(0, tc[0]); grd.addColorStop(0.45, tc[1]); grd.addColorStop(1, 'rgba(0,0,0,0)');
            g.globalAlpha = 0.1 + rand() * 0.16; g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
          }
          // the underside in shadow, the top lit (it reads as a volume, not a flat disc)
          g.globalAlpha = 1; g.globalCompositeOperation = 'source-atop';
          const sh = g.createLinearGradient(0, 40, 0, 170); sh.addColorStop(0, 'rgba(255,255,255,.18)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, tc[2] + 'aa');
          g.fillStyle = sh; g.fillRect(0, 0, 192, 192);
          g.globalCompositeOperation = 'destination-in';
          const m = g.createRadialGradient(96, 98, 18, 96, 98, 92); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.62, 'rgba(0,0,0,.8)'); m.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = m; g.fillRect(0, 0, 192, 192); g.globalCompositeOperation = 'source-over';
          out.push({ c, tint: ti });
        }
      });
      PUFF = out;
    } catch (e) { PUFF = false; }
    return PUFF;
  }
  function makeSmoke(win, canvas) {
    const doc = win.document, parts = [], sparks = [];
    let flash = null, raf = 0, rand = rnd(Date.now() & 0xffff);
    const now = () => win.performance.now() / 1000;
    function puff(kind, box) {   // box: the screen's rect in canvas pixels
      const art = puffArt(doc); if (!art) return;
      const t0 = now(), W = box.w, cx = box.x + box.w / 2, cy = box.y + box.h / 2, n = kind === 'in' ? 30 : 18;
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2, sp = (kind === 'in' ? 0.32 + rand() * 0.62 : 0.2 + rand() * 0.4) * W;
        const pick = rand(), tint = pick < 0.55 ? 0 : pick < 0.85 ? 1 : 2, choices = art.filter((p) => p.tint === tint);
        parts.push({ t0: t0 + (kind === 'in' ? rand() * 0.12 : rand() * 0.05), life: (kind === 'in' ? 0.95 : 0.75) + rand() * 0.55,
          x: cx + (rand() - 0.5) * box.w * 0.25, y: cy + (rand() - 0.5) * box.h * 0.25, vx: Math.cos(a) * sp * 1.5, vy: Math.sin(a) * sp * 0.75 - W * 0.04,
          s0: W * (kind === 'in' ? 0.11 + rand() * 0.08 : 0.08 + rand() * 0.06), grow: 1.9 + rand() * 1.3, rot: rand() * 6.28, spin: (rand() - 0.5) * 1.4,
          a0: 0.5 + rand() * 0.35, img: choices[(rand() * choices.length) | 0].c });
      }
      if (kind === 'in') for (let i = 0; i < 18; i++) { const a = rand() * Math.PI * 2, sp = (0.9 + rand() * 0.9) * W; sparks.push({ t0, life: 0.35 + rand() * 0.25, x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.55 }); }
      flash = { t0, x: cx, y: cy, r: W * (kind === 'in' ? 0.42 : 0.28), life: kind === 'in' ? 0.42 : 0.3 };
      if (!raf) raf = win.requestAnimationFrame(draw);
    }
    function draw() {
      raf = 0;
      const g = canvas.getContext('2d'); if (!g) return;
      const t = now();
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
      if (flash) {
        const u = (t - flash.t0) / flash.life;
        if (u >= 1) flash = null;
        else if (u >= 0) {
          const k = Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u), grd = g.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, flash.r * (0.6 + u));
          grd.addColorStop(0, 'rgba(255,240,236,' + (0.85 * k) + ')'); grd.addColorStop(0.35, 'rgba(255,42,72,' + (0.55 * k) + ')'); grd.addColorStop(1, 'rgba(120,0,16,0)');
          g.globalCompositeOperation = 'lighter'; g.fillStyle = grd; g.fillRect(flash.x - flash.r * 2, flash.y - flash.r * 2, flash.r * 4, flash.r * 4);
        }
      }
      g.globalCompositeOperation = 'source-over';
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i], u = (t - p.t0) / p.life;
        if (u >= 1) { parts.splice(i, 1); continue; }
        if (u < 0) continue;
        const d = (1 - Math.exp(-3.2 * u)) / 3.2 * p.life, x = p.x + p.vx * d, y = p.y + p.vy * d - u * u * p.s0 * 0.6;
        const sz = p.s0 * (1 + (p.grow - 1) * (1 - Math.pow(1 - u, 2.2))), al = p.a0 * Math.min(1, u / 0.07) * Math.pow(1 - u, 1.5);
        g.globalAlpha = al; g.save(); g.translate(x, y); g.rotate(p.rot + p.spin * u * p.life); g.drawImage(p.img, -sz, -sz, sz * 2, sz * 2); g.restore();
      }
      g.globalCompositeOperation = 'lighter';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i], u = (t - p.t0) / p.life;
        if (u >= 1) { sparks.splice(i, 1); continue; }
        const d = (1 - Math.exp(-4 * u)) / 4 * p.life, x = p.x + p.vx * d, y = p.y + p.vy * d, tail = 0.06 * p.life;
        g.globalAlpha = (1 - u) * 0.9; g.strokeStyle = i % 3 ? '#f4eeea' : '#ff5a70'; g.lineWidth = Math.max(1, canvas.width / 540);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - p.vx * tail, y - p.vy * tail); g.stroke();
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (parts.length || sparks.length || flash) raf = win.requestAnimationFrame(draw);
      else g.clearRect(0, 0, canvas.width, canvas.height);
    }
    return { puff, busy: () => parts.length + sparks.length + (flash ? 1 : 0) };
  }

  // ================================================================ 3b. the stage half (avatar.html)
  // The host's own layers (3D / classic #stage, the Mask #maskc and its gift missiles, the transform and boss layers). Face Cam's
  // real camera is not on this page (OBS draws it under the page), so its effect layer stays where his face is.
  // When the camera is drawn on this page, js/v9/camera-view.js makes it small itself, with everything that hangs on it.
  const HOST_LAYERS = ['stage', 'maskc', 'maskmsl', 'maskmslTags', 'facetf', 'hostboss', 'maskfacefx'];
  // THE FILM IS IN FRONT (Dec 25, the host: "the UI's got to be underneath the video. Not over the video when it plays").
  // While it is up, playing or paused, its frame stands over every other layer, and what the room should read moves below it (js/v9/rv27-stage.js).
  // All in the 720 x 1280 picture: the frame with its shelf and the WATCH PARTY tag, and the free room under them.
  const FILM = Object.freeze({ x: 14, y: 46, w: 692, h: 436 }), SMALL = 0.4, FRONT_Z = 44;
  /** the sign and strip slots (1080 x 1920) as the layout should see them with the film up: the film's own room is taken */
  function filmSlots(film, sign, strip) {
    if (!film) return [sign, strip];
    const f = { x: 0, y: film.y * 1.5, w: 1080, h: film.h * 1.5 }, up = (r) => !!r && r.w > 0 && r.h > 0;
    const meets = (r) => r.y < f.y + f.h && r.y + r.h > f.y;
    const both = (r) => { if (!up(r)) return f; const y = Math.min(f.y, r.y); return { x: 0, y, w: 1080, h: Math.max(f.y + f.h, r.y + r.h) - y }; };
    if (!up(sign) || meets(sign)) return [both(sign), strip];
    return [sign, both(strip)];
  }
  /** a head measured on the full-size host -> where it stands while the host is small in the corner (the CSS below) */
  function smallHead(head, W, H) {
    if (!head) return head;
    const k = Math.min(W / 720, H / 1280) || 1, ox = (W - 720 * k) / 2, oy = (H - 1280 * k) / 2;
    const X = (x) => (SMALL * (ox + x * k) + 0.016 * W - ox) / k, Y = (y) => (SMALL * (oy + y * k) + 0.37 * H - oy) / k, o = { ...head };
    for (const n of ['x', 'topX']) if (Number.isFinite(o[n])) o[n] = X(o[n]);
    for (const n of ['y', 'eye']) if (Number.isFinite(o[n])) o[n] = Y(o[n]);
    for (const n of ['faceW', 'faceH']) if (Number.isFinite(o[n])) o[n] *= SMALL;
    return o;
  }

  /** for js/host28/first-use.js, before the show: the popcorn and the smoke once, one step at a time, on a canvas nobody sees; null = that was all */
  function rehearse(g, step) {
    const doc = root.document || null, A = step ? art(doc) : null;
    if (step === 0) return art(doc) ? true : null;
    if (!A) return null;
    g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.translate(200, 200);
    if (step < 4) { g.rotate(0.1); g.globalAlpha = 0.9; g.imageSmoothingQuality = 'high'; g.drawImage(A.buckets[step - 1], -30, -40, 60, 60 * A.H / A.W); return true; }
    if (step === 4) { g.rotate(0.6); g.drawImage(A.kernels[0], -8, -8, 16, 16); g.beginPath(); g.arc(40, 0, 3, 0, Math.PI * 2); g.fillStyle = '#ffe9b0'; g.fill(); return true; }
    const P = puffArt(doc); if (!P) return null;
    if (step < 5 + P.length) { g.rotate(0.4); g.globalAlpha = 0.5; g.drawImage(P[step - 5].c, -60, -60, 120, 120); return true; }
    if (step > 5 + P.length) return null;
    const light = g.createRadialGradient(0, 0, 0, 0, 0, 80); light.addColorStop(0, 'rgba(255,240,236,.8)'); light.addColorStop(0.35, 'rgba(255,42,72,.5)'); light.addColorStop(1, 'rgba(120,0,16,0)');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = light; g.fillRect(-160, -160, 320, 320);
    g.strokeStyle = '#f4eeea'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(20, 9); g.stroke();
    return true;
  }

  function bootStage(win) {
    const Boot = win.VTBoot, doc = win.document; if (!Boot || win.__rvWatchStage) return false;
    win.__rvWatchStage = true;
    const S = { on: false, heardAt: 0, look: 'turn', since: 0, show: false };   // show: the desk's "Show video on stream" (default OFF)
    let css = null, screen = null, glow = null, tag = null, expire = 0, vid = null, card = null, np = '', smoke = null, smokeC = null, settle = 0, outT = 0, front = null, plays = false;
    function puff(kind) {
      try {
        if (!smoke || !smokeC || !screen) return;
        const b = smokeC.getBoundingClientRect(), r = screen.getBoundingClientRect(), k = 0.5;   // half resolution: soft smoke
        const w = Math.max(2, Math.round(b.width * k)), h = Math.max(2, Math.round(b.height * k));
        if (smokeC.width !== w || smokeC.height !== h) { smokeC.width = w; smokeC.height = h; }
        // the screen's settled box (its transform may be mid-animation): from the layout, not the drawn rect
        const sx = screen.offsetLeft, sy = screen.offsetTop, sw = screen.offsetWidth, sh = screen.offsetHeight;
        const box = sw > 0 ? { x: sx * k, y: sy * k, w: sw * k, h: sh * k } : { x: (r.left - b.left) * k, y: (r.top - b.top) * k, w: r.width * k, h: r.height * k };
        smoke.puff(kind, box);
      } catch (e) { /* no smoke: the rest of the entrance still plays */ }
    }
    // the video picture: latest frame wins; one decode at a time
    const F = { lastFrameAt: 0, noneAt: 0, paused: false, seq: 0, w: 0, h: 0, frames: 0, decoding: false, pending: null, mode: 'off' };
    function paintCard() { if (card && typeof card.querySelector === 'function') { const sp = card.querySelector('span'); if (!sp) return; const text = np || 'A video from the chat'; if (sp.textContent !== text) sp.textContent = text; } }
    function mode() {
      const m = screenMode({ on: S.on, show: S.show, now: Date.now(), lastFrameAt: F.lastFrameAt, noneAt: F.noneAt, paused: F.paused, since: S.since });
      if (m !== F.mode) { F.mode = m; if (screen && screen.dataset) screen.dataset.mode = m; }
      playing();
      return m;
    }
    /** the film is up (playing, buffering or paused, for as long as its frame is on the stage): it stands in front, and the stage makes room under it */
    function playing() {
      let opening = false; try { const s = win.VTShowAny && win.VTShowAny.status && win.VTShowAny.status(); opening = !!(s && (s.state !== 'off' || s.running)); } catch (e) { /* no opening */ }
      const now = S.on && !opening;
      if (now === plays) return;
      plays = now;
      try { doc.body.classList.toggle('rv-film', plays); } catch (e) { /* no body yet */ }
      try { if (win.RVStage && win.RVStage.redraw) win.RVStage.redraw(); } catch (e) { /* the next picture */ }
    }
    /** the desk's small preview is put together from canvases, without this page's CSS: how far the host has moved (0..1) and the film screen */
    function preview() {
      const t = (Date.now() - S.since) / 1000, u = S.on ? Math.min(1, Math.max(0, (t - 0.1) / 0.95)) : S.since ? 1 - Math.min(1, Math.max(0, t / EASE_S)) : 0;
      if (!(u > 0)) return null;
      const k = u * u * (3 - 2 * u);
      return { k, front: plays, hosts: HOST_LAYERS, paint(g, W, H) {
        const x = 0.04 * W, y = 0.045 * H, w = 0.92 * W, h = 0.291 * H, r = 0.011 * H;
        g.save(); g.globalAlpha = k;
        g.fillStyle = '#a3122a'; g.beginPath(); g.roundRect(x - 0.009 * H, y - 0.009 * H, w + 0.018 * H, h + 0.018 * H, r * 1.4); g.fill();
        g.fillStyle = '#d8ccc6'; g.beginPath(); g.roundRect(x - 0.0045 * H, y - 0.0045 * H, w + 0.009 * H, h + 0.009 * H, r); g.fill();
        g.fillStyle = '#170506'; g.fillRect(x, y, w, h);
        if (F.mode === 'video' && vid && vid.width > 1) g.drawImage(vid, x, y, w, h);
        else {
          g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff4a62'; g.font = '700 ' + 0.016 * H + 'px "Chakra Petch","Segoe UI",sans-serif'; g.fillText('NOW WATCHING', W / 2, y + h * 0.4, w * 0.88);
          g.fillStyle = '#fff6f0'; g.font = '800 ' + 0.026 * H + 'px "Chakra Petch","Segoe UI",sans-serif'; g.fillText(np || 'A video from the chat', W / 2, y + h * 0.56, w * 0.88);
        }
        g.fillStyle = '#b9adaa'; g.fillRect(x - 0.012 * H, y + h + 0.014 * H, w + 0.024 * H, 0.012 * H);
        g.fillStyle = '#150a08'; g.beginPath(); g.roundRect(0.055 * W, 0.351 * H, 0.33 * W, 0.024 * H, 0.012 * H); g.fill();
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff6f0'; g.font = '700 ' + 0.0145 * H + 'px "Chakra Petch","Segoe UI",sans-serif'; g.fillText('WATCH PARTY', 0.22 * W, 0.3635 * H, 0.3 * W);
        g.restore();
      } };
    }
    function drawFrame(bmp) {
      if (!vid || !screen) { if (bmp.close) bmp.close(); return; }
      const r = screen.getBoundingClientRect(), dpr = Math.min(2, win.devicePixelRatio || 1);
      const cw = Math.max(2, Math.round(r.width * dpr)), ch = Math.max(2, Math.round(r.height * dpr));
      if (vid.width !== cw || vid.height !== ch) { vid.width = cw; vid.height = ch; }
      const g = vid.getContext('2d', { alpha: false });
      g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch);
      const k = Math.min(cw / bmp.width, ch / bmp.height), w = bmp.width * k, h = bmp.height * k;
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, (cw - w) / 2, (ch - h) / 2, w, h);
      if (bmp.close) bmp.close();
    }
    function decode() {
      if (F.decoding || !F.pending) return;
      const f = F.pending; F.pending = null; F.decoding = true;
      const blob = new win.Blob([f.jpeg], { type: 'image/jpeg' });
      Promise.resolve(win.createImageBitmap(blob)).then((bmp) => { if (S.on) drawFrame(bmp); else if (bmp && bmp.close) bmp.close(); })
        .catch(() => { /* one lost frame */ }).then(() => { F.decoding = false; decode(); });
    }
    function onFrame(raw) {
      if (raw === null) { F.noneAt = 0; F.lastFrameAt = 0; F.seq = 0; F.paused = false; mode(); return; }   // the feed ended
      const f = frameMsg(raw); if (!f || (f.seq <= F.seq && F.seq - f.seq < 50)) return;   // stale or repeated (a big step back = a new feed)
      F.seq = f.seq;
      if (f.none) { F.noneAt = Date.now(); F.paused = false; mode(); return; }
      if (!S.show) return;   // "Show video on stream" off: a stray frame is never drawn
      F.lastFrameAt = Date.now(); F.paused = f.paused; F.w = f.w; F.h = f.h; F.frames++;
      if (!S.on) return;
      ensure(); F.pending = f; decode(); mode();
    }
    try { if (win.RVPrivateWatch && typeof win.RVPrivateWatch.onFrame === 'function') win.RVPrivateWatch.onFrame(onFrame); } catch (e) { /* no private picture link: the card shows */ }
    if (typeof win.setInterval === 'function') win.setInterval(() => { if (S.on || F.mode !== 'off') mode(); }, 250);
    // The screen is put up in parts. Before a show js/host28/first-use.js puts up one part at a time (rehearse below); a film that comes sooner gets
    // what is missing at once. (Jan 1: all of it at the first film held the picture still for up to 0.6 s: rules, fonts, layout, first paint.)
    let built = 0;
    const ensure = () => { while (built < PARTS.length) PARTS[built++](); };
    const PARTS = [() => {
      css = doc.createElement('style'); css.id = 'rvWatchCss';
      const T = 'transform ' + EASE_S + 's cubic-bezier(.3,.9,.3,1),filter ' + EASE_S + 's';
      css.textContent = HOST_LAYERS.map((id) => '#' + id).join(',') + '{transform-origin:0 0;transition:' + T + '}'
        + 'body.rv-watch ' + HOST_LAYERS.map((id) => '#' + id).join(',body.rv-watch ') + '{transform:translate(1.6vw,37vh) scale(.4);filter:drop-shadow(0 .6vh 1.6vh rgba(0,0,0,.75)) drop-shadow(0 0 .25vh rgba(224,31,61,.9))}'
        // the 9:16 frame every sign and the Mochi row use
        + '#rvWatchBox,#rvWatchFront,#rvWatchGlow{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(100vw,56.25vh);height:min(177.7777778vw,100vh);pointer-events:none}'
        + '#rvWatchBox,#rvWatchFront{z-index:0}body.rv-film #rvWatchFront{z-index:' + FRONT_Z + '}'
        // the room's lights go down behind the host, never over it
        + '#rvWatchDim{position:absolute;inset:-100vmax;background:rgba(6,2,3,.5);opacity:0;transition:opacity ' + EASE_S + 's}body.rv-watch #rvWatchDim{opacity:1}'
        + '#rvWatchBox::before{content:"";position:absolute;inset:-100vmax;background:radial-gradient(ellipse 60vh 70vh at 50% 58%,#3a1216,#160708 55%,#0a0404);visibility:hidden;transition:visibility 0s 1.1s}body.rv-solid.rv-watch #rvWatchBox::before{visibility:visible;transition:none}'
        // full-picture boards (show moments, fight bars) stand smaller in the room under the film
        + '#showpack,#maskhud{transition:transform .45s cubic-bezier(.45,0,.2,1)}body.rv-film #showpack{transform-origin:50% 100%;transform:scale(.62)}'
        // a Mask's fight bars stand beside the small Mask, under the film
        + '#maskhud{transform-origin:0 0}body.rv-film #maskhud{transform-origin:0 0;transform:translate(39.8%,30.7%) scale(.538)}'
        + '#rvWatchGlow{z-index:5;mix-blend-mode:screen;opacity:0;transition:opacity ' + EASE_S + 's}'
        // THE ENTRANCE: the host eases down into the corner just after the puff; on the way out it grows back after it
        + HOST_LAYERS.map((id) => '#' + id).join(',') + '{transition:transform .75s cubic-bezier(.45,0,.2,1) .16s,filter .75s .16s}'
        + HOST_LAYERS.map((id) => 'body.rv-watch #' + id).join(',') + '{transition:transform .95s cubic-bezier(.55,-.08,.25,1.04) .1s,filter .95s .1s}'
        + '#rvWatchSmoke{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none}'
        + 'body.rv-watch #rvWatchScreen{animation:rvWatchIn .82s cubic-bezier(.2,.85,.25,1) .2s both}'
        + 'body.rv-watch-out #rvWatchScreen{animation:rvWatchOut .46s cubic-bezier(.55,0,.8,.35) both}'
        + '@keyframes rvWatchIn{0%{opacity:0;transform:translateY(5vh) scale(.16) rotate(-4deg);filter:blur(.9vh) brightness(2.2)}45%{opacity:1;filter:blur(.15vh) brightness(1.35)}'
        + '62%{transform:translateY(-.4vh) scale(1.065) rotate(.6deg);filter:none}80%{transform:translateY(.15vh) scale(.985) rotate(-.15deg)}100%{opacity:1;transform:none;filter:none}}'
        + '@keyframes rvWatchOut{0%{opacity:1;transform:none;filter:none}35%{transform:scale(1.04);filter:brightness(1.4)}100%{opacity:0;transform:translateY(4vh) scale(.2) rotate(3deg);filter:blur(.7vh) brightness(2)}}'
        + 'body.rv-watch #rvWatchTag{transition-delay:.85s}'
        + '#rvWatchScreen{position:absolute;left:4%;top:4.5%;width:92%;height:29.1%;border-radius:1.1vh;opacity:0;transform:scale(.96);transition:opacity ' + EASE_S + 's,transform ' + EASE_S + 's,box-shadow ' + EASE_S + 's;'
        + 'box-shadow:0 0 0 0 rgba(6,2,3,0);outline:.45vh solid #d8ccc6;outline-offset:0;'
        + 'background:radial-gradient(ellipse 90% 80% at 50% 40%,#1a0b0c,#060303)}'
        + '#rvWatchScreen::before{content:"";position:absolute;inset:-.9vh;border-radius:1.6vh;border:.35vh solid #a3122a;box-shadow:0 0 2.2vh rgba(224,31,61,.75),inset 0 0 1.4vh rgba(224,31,61,.45)}'
        + '#rvWatchScreen::after{content:"";position:absolute;left:-1.2vh;right:-1.2vh;bottom:-2.6vh;height:1.2vh;border-radius:.6vh;background:linear-gradient(90deg,#3a3332,#e9e1dc 20%,#8d8380 50%,#f4eeea 80%,#3a3332);box-shadow:0 .4vh 1vh #000}'
        + 'body.rv-watch #rvWatchScreen{opacity:1;transform:none}'
        // the video's own picture (letterboxed on black) and the NOW WATCHING card, inside the frame
        + '#rvWatchVideo,#rvWatchCard{position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;opacity:0;transition:opacity .35s}'
        + '#rvWatchVideo{background:#000}body.rv-watch-settled #rvWatchScreen[data-mode=video] #rvWatchVideo{opacity:1}'
        + '#rvWatchCard{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.1vh;overflow:hidden;'
        + 'background:radial-gradient(ellipse 80% 90% at 50% 45%,#3a0a12 0%,#170506 55%,#070303 100%)}'
        + '#rvWatchCard::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(115deg,rgba(255,255,255,.035) 0 .25vh,transparent .25vh 1.6vh);animation:rvWatchSheen 6s linear infinite}'
        + '#rvWatchCard b{position:relative;font:700 1.5vh/1 "Chakra Petch","Segoe UI",sans-serif;letter-spacing:.42em;color:#ff4a62;text-shadow:0 0 1.2vh rgba(255,42,72,.8)}'
        + '#rvWatchCard span{position:relative;max-width:88%;text-align:center;font:800 2.5vh/1.2 "Chakra Petch","Segoe UI",sans-serif;letter-spacing:.04em;color:#fff6f0;'
        + 'background:linear-gradient(180deg,#fff,#d9cfca 55%,#9b908c);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 .3vh .5vh #000)}'
        + '#rvWatchCard i{position:relative;width:24%;height:.35vh;border-radius:.2vh;background:linear-gradient(90deg,transparent,#e01f3d,transparent)}'
        + 'body.rv-watch-settled #rvWatchScreen[data-mode=card] #rvWatchCard{opacity:1}'
        + '@keyframes rvWatchSheen{to{background-position:0 0,22vh 0}}'
        + '#rvWatchTag{position:absolute;left:5.5%;top:35.1%;display:flex;align-items:center;gap:.6vh;padding:.45vh 1.1vh .5vh .7vh;border-radius:99vh;opacity:0;transition:opacity ' + EASE_S + 's;'
        + 'font:700 1.45vh/1 "Chakra Petch","Segoe UI",sans-serif;letter-spacing:.2em;color:#fff6f0;background:linear-gradient(180deg,#1c0d0b,#0b0605);border:.18vh solid #a3122a;box-shadow:0 0 1.2vh rgba(224,31,61,.55)}'
        + '#rvWatchTag i{width:1vh;height:1vh;border-radius:50%;background:#ff2a48;box-shadow:0 0 .9vh #ff2a48;animation:rvWatchRec 1.4s infinite}'
        + 'body.rv-watch #rvWatchTag{opacity:1}'
        + '#rvWatchGlow::before{content:"";position:absolute;left:0;right:0;top:34.5%;height:65.5%;background:radial-gradient(ellipse 70% 55% at 50% 0%,rgba(190,205,255,.16),rgba(255,90,110,.07) 45%,rgba(0,0,0,0) 75%);animation:rvWatchFlick 2.3s infinite}'
        + 'body.rv-watch #rvWatchGlow{opacity:1}'
        // no film: nothing of it is drawn and nothing of it moves
        + 'body:not(.rv-watch):not(.rv-watch-out) #rvWatchFront,body:not(.rv-watch):not(.rv-watch-out) #rvWatchGlow{visibility:hidden}'
        + 'body:not(.rv-watch) #rvWatchCard::before,body:not(.rv-watch) #rvWatchTag i,body:not(.rv-watch) #rvWatchGlow::before{animation-play-state:paused}'
        // the look drawn once before the show, far too faint to see (under half a step of 255): the graphics card's first drawing of these frames, glows and blurs takes long
        + ((w) => w + '#rvWatchFront,' + w + '#rvWatchGlow{visibility:visible;opacity:.0019;transition:none}' + w + '#rvWatchScreen{opacity:1;transform:none;transition:none}'
          + 'body.rv-warm2:not(.rv-watch):not(.rv-watch-out) #rvWatchCard,body.rv-warm3:not(.rv-watch):not(.rv-watch-out) #rvWatchTag{opacity:1;transition:none}'
          + 'body.rv-warm4:not(.rv-watch):not(.rv-watch-out) #rvWatchScreen{animation:rvWatchIn .5s linear both}'
          + '#rvWatchWarm{position:absolute;left:4%;top:40%;width:40%;height:40%;will-change:transform;filter:drop-shadow(0 .6vh 1.6vh rgba(0,0,0,.75)) drop-shadow(0 0 .25vh rgba(224,31,61,.9))}')('body.rv-warm1:not(.rv-watch):not(.rv-watch-out) ')
        + '@keyframes rvWatchRec{50%{opacity:.25}}@keyframes rvWatchFlick{0%,100%{opacity:.85}23%{opacity:1}41%{opacity:.7}63%{opacity:.95}81%{opacity:.78}}';
      (doc.head || doc.documentElement).appendChild(css);
    }, () => {
      // before the host's canvas in the page: the dimmed room sits under the host and the Mochi, over the background
      const box = doc.createElement('div'); box.id = 'rvWatchBox'; box.setAttribute('aria-hidden', 'true');
      const dim = doc.createElement('div'); dim.id = 'rvWatchDim'; box.appendChild(dim);
      front = doc.createElement('div'); front.id = 'rvWatchFront'; front.setAttribute('aria-hidden', 'true');
      const st = doc.getElementById('stage'); if (st && st.parentNode) { st.parentNode.insertBefore(box, st); st.parentNode.insertBefore(front, st); } else { doc.body.appendChild(box); doc.body.appendChild(front); }
    }, () => {
      screen = doc.createElement('div'); screen.id = 'rvWatchScreen'; front.appendChild(screen);
      vid = doc.createElement('canvas'); vid.id = 'rvWatchVideo'; screen.appendChild(vid);
    }, () => {
      card = doc.createElement('div'); card.id = 'rvWatchCard'; card.innerHTML = '<b>NOW WATCHING</b><i></i><span></span>'; screen.appendChild(card);
      paintCard();
    }, () => {
      tag = doc.createElement('div'); tag.id = 'rvWatchTag'; tag.innerHTML = '<i></i><span>WATCH PARTY</span>'; front.appendChild(tag);
      try { smokeC = doc.createElement('canvas'); smokeC.id = 'rvWatchSmoke'; front.appendChild(smokeC); smoke = makeSmoke(win, smokeC); } catch (e) { smoke = null; }
    }, () => {
      glow = doc.createElement('div'); glow.id = 'rvWatchGlow'; glow.setAttribute('aria-hidden', 'true'); doc.body.appendChild(glow);
    }];
    /** for first-use.js, before the show: the film's screen, a part at a time, out of sight; null = all of it is up */
    function rehearse() {
      if (built < PARTS.length) { PARTS[built++](); return true; }
      if (built === PARTS.length) { built++; nowPlaying({ title: 'A song', artist: 'An artist' }); return true; }      // (the words' own check is slow the first time)
      if (S.on || warm >= WARM) { cool(); return null; }
      warm++; warmed();
      if (warm <= 4) doc.body.classList.toggle('rv-warm' + warm, true);
      else if (warm === 5) { warmC = doc.createElement('canvas'); warmC.id = 'rvWatchWarm'; warmC.width = warmC.height = 64; const g = warmC.getContext('2d'); if (g) { g.fillStyle = '#a3122a'; g.fillRect(8, 8, 48, 48); } front.appendChild(warmC); }
      return true;
    }
    // the faint drawing goes away by itself, also when a show starts in the middle of it
    const WARM = 8; let warm = 0, warmC = null, warmT = 0;
    function warmed() { if (warmT) win.clearTimeout(warmT); warmT = win.setTimeout(cool, 1200); }
    function cool() {
      if (warmT) { win.clearTimeout(warmT); warmT = 0; }
      for (let i = 1; i <= 4; i++) doc.body.classList.toggle('rv-warm' + i, false);
      if (warmC) { try { warmC.remove(); } catch (e) { /* gone */ } warmC = null; }
    }
    function set(on, look) {
      if (look && LOOKS.includes(look)) S.look = look;
      W8.look = S.look;
      if (on === S.on) return;
      S.on = on; S.since = Date.now();
      if (on) { ensure(); cool(); try { const L = win.RVMochiLive; if (L && L.cancel) L.cancel(); } catch (e) { /* a held Mochi stays held */ } }
      W8.target = on ? 1 : 0;
      try {
        const cl = doc.body.classList;
        if (settle) { win.clearTimeout(settle); settle = 0; }
        if (outT) { win.clearTimeout(outT); outT = 0; }
        if (on) { cl.toggle('rv-watch-out', false); cl.toggle('rv-watch', true); settle = win.setTimeout(() => { settle = 0; if (S.on) cl.toggle('rv-watch-settled', true); }, 950); }
        else { cl.toggle('rv-watch-settled', false); cl.toggle('rv-watch', false); if (screen) { cl.toggle('rv-watch-out', true); outT = win.setTimeout(() => { outT = 0; cl.toggle('rv-watch-out', false); }, 900); } }
      } catch (e) { /* no body yet */ }
      puff(on ? 'in' : 'out');
      if (!on) { F.pending = null; F.lastFrameAt = 0; F.noneAt = 0; }
      mode();
    }
    const prev = Boot.onAny;
    Boot.onAny = (m) => {
      if (prev) prev(m);
      // a mask paints its own room, which goes small with it: the rest of the picture must not turn see-through (a camera may lie under it in OBS)
      if (m && m.t === 'avatar') { try { doc.body.classList.toggle('rv-solid', !!(m.on && m.mask && !m.camMode && !['transparent', 'green'].includes(m.maskBg))); } catch (e) { /* no body yet */ } }
      if (!m || m.t !== 'rv-watch') return;
      if (!Number.isSafeInteger(m.at) || Math.abs(Date.now() - m.at) > 2500) return;      // a late or replayed cue is no cue
      S.heardAt = Date.now();
      const text = nowPlaying(m.np); if (text !== np) { np = text; paintCard(); }
      const show = m.show === true;   // only an explicit true shows the picture (an older desk = the card)
      if (show !== S.show) { S.show = show; if (!show) { F.pending = null; F.lastFrameAt = 0; } }
      set(m.on === true, typeof m.look === 'string' ? m.look : '');
      mode();
      if (expire) win.clearTimeout(expire);
      // the desk repeats "on" every 4 s; silence (the desk closed, the app quit) ends the watch by itself
      if (S.on) expire = win.setTimeout(function check() { if (Date.now() - S.heardAt >= STAGE_EXPIRE_MS) set(false); else expire = win.setTimeout(check, 1000); }, STAGE_EXPIRE_MS);
    };
    /** how far the small host is on its way, 0..1: Face Cam's camera picture (js/v9/camera-view.js) makes the same move as the layers above */
    const move = () => {
      const t = (Date.now() - S.since) / 1000, u = S.on ? Math.min(1, Math.max(0, (t - 0.1) / 0.95)) : S.since ? 1 - Math.min(1, Math.max(0, (t - 0.16) / 0.75)) : 0;
      return u * u * (3 - 2 * u);
    };
    api.stage = { move, rehearse, status: () => ({ on: S.on, look: S.look, show: S.show, amount: W8.amount, since: S.since, screen: F.mode, frames: F.frames, size: F.w + 'x' + F.h, paused: F.paused, np, playing: plays }), set,
      film: () => plays ? FILM : null, slots: (a, b) => filmSlots(plays ? FILM : null, a, b),
      preview, host: (h) => S.on ? smallHead(h, win.innerWidth, win.innerHeight) : h };
    return true;
  }

  // ================================================================ 2. the desk half (vtuber.html)
  function bootDesk(win) {
    const doc = win.document, KEY = 'rv-watch-party';
    // show = "Show video on stream" (19 Dec, owner: "some hosts can't play videos [on stream] ... a toggle, OFF by default").
    // OFF: the host still plays and watches the video in the site console; the app never captures its picture (the pane
    // is never armed: src/core/private-review-pane.js stream()); the stage shows the NOW WATCHING card. ON: the picture.
    let pref = { on: true, look: 'turn', show: false };
    try { const p = JSON.parse(win.localStorage.getItem(KEY) || 'null'); if (p && typeof p === 'object') pref = { on: p.on !== false, look: LOOKS.includes(p.look) ? p.look : 'turn', show: p.show === true }; } catch (e) { /* defaults */ }
    const keep = () => { try { win.localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) { /* this page only */ } };
    const C = core({ enabled: pref.on });
    const now = () => win.performance.now() / 1000;
    const L = { video: null, full: false, at: 0 }, site = { id: '', type: '', playing: null, at: 0 };
    let sock = null, retry = 0, sentAt = 0, lastSent = null;
    function connect() {
      retry = 0;
      try { sock = new win.WebSocket('ws://' + win.location.host + '/ws'); } catch (e) { sock = null; retry = win.setTimeout(connect, 2500); return; }
      sock.onopen = () => { lastSent = null; };
      sock.onclose = () => { sock = null; if (!retry) retry = win.setTimeout(connect, 2500); };
      sock.onerror = () => { try { sock && sock.close(); } catch (x) { /* closing */ } };
    }
    const tell = (o) => { if (!sock || sock.readyState !== 1) return false; try { sock.send(JSON.stringify(o)); return true; } catch (e) { return false; } };
    function send(force) {
      const on = C.on, t = Date.now();
      if (!force && lastSent === on && (!on || t - sentAt < HEARTBEAT_MS)) return;
      const np = on && Date.now() - site.at < 15000 && (site.title || site.artist) ? { title: site.title, artist: site.artist } : undefined;
      if (tell({ t: 'rv-watch', on, look: pref.look, show: pref.show, at: t, ...(np ? { np } : {}) })) { lastSent = on; sentAt = t; }
    }
    // the website song feed (live-desk.js): the active submission's type and its player state
    win.addEventListener('rv-site-monitor', (e) => {
      const d = e.detail || {}, s = d.state === 'ready' ? d.song : null;
      site.id = s && s.id ? String(s.id) : ''; site.type = s && typeof s.type === 'string' ? s.type.toLowerCase() : '';
      site.playing = s && s.playback && typeof s.playback.playing === 'boolean' ? s.playback.playing : null; site.at = Date.now();
      site.title = s && typeof s.title === 'string' ? s.title.slice(0, 120) : ''; site.artist = s && typeof s.stageArtist === 'string' ? s.stageArtist.slice(0, 120) : '';
    });
    // the in-app site console (src/core/private-review-pane.js status().video): a real picture is playing right now
    let asking = false;
    function poll() {
      const api = win.RVReviewLink; if (!api || typeof api.status !== 'function' || asking) return;
      asking = true;
      Promise.resolve(api.status()).then((v) => { L.video = v && typeof v.video === 'boolean' ? v.video : null; L.full = !!(v && v.full); L.at = Date.now();
        // the pane holds its own copy of "Show video on stream" (default off): put the desk's choice back if it differs
        // (a new pane, an app restart). At most one poll (0.5 s) behind the switch.
        if (v && typeof v.onStream === 'boolean' && v.onStream !== pref.show) syncStream(); })
        .catch(() => { L.video = null; }).then(() => { asking = false; });
    }
    function syncStream() {
      const api = win.RVReviewLink; if (!api || typeof api.stream !== 'function') return;
      try { Promise.resolve(api.stream(pref.show === true)).catch(() => { /* the next poll tries again */ }); } catch (e) { /* the next poll tries again */ }
    }
    function signals() {
      const fresh = Date.now() - site.at < 15000, local = Date.now() - L.at < 4000;
      return { t: now(), enabled: pref.on, local: { video: local ? L.video : null, full: local && L.full }, site: fresh ? site : null };
    }
    let ui = null, badge = null;
    function step() {
      poll();
      const r = C.observe(signals());
      send(r.changed);
      paint();
    }
    // Esc on the desk ends the watch (a video's own full screen gives Esc to the site, which ends full screen there)
    doc.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.repeat || !C.on) return; const r = C.escape(now()); if (r.changed) { send(true); paint(); } }, true);
    function mount() {
      if (ui && doc.contains(ui)) return;
      const anchor = doc.querySelector('[data-sec="timer"]') || doc.querySelector('[data-sec="screen"]');
      const host = anchor && anchor.parentNode;
      if (!host) return;
      ui = doc.createElement('div'); ui.className = 'bk-sec rv-watch-sec'; ui.dataset.sec = 'watch';
      ui.innerHTML = '<h3>Watch party <small>A video plays: the host goes small, the Mochi watch</small></h3>'
        + '<div class="mx-wall bk-grid">'
        + '<button type="button" class="bk-t" data-watch="pad" aria-pressed="false" title="One click: watch mode on or off now (for when a video is not picked up by itself). Esc also ends it."><i></i><span>Watch mode</span></button>'
        + '<button type="button" class="bk-t" data-watch="switch" role="switch" aria-checked="true" title="Watch party: when a video plays in the site console the show reacts by itself. Off = nothing changes, ever."><i></i><span>Watch party</span></button>'
        + '<button type="button" class="bk-t" data-watch="stream" role="switch" aria-checked="false" title="Show video on stream. Off (default): you watch the video in the site console; viewers see the Now Watching card. On: viewers see the video\'s picture in the stage screen."><i></i><span>Video on stream: off</span></button>'
        + '<button type="button" class="bk-t" data-watch="look" title="How the Mochi watch: turned to the screen, or backs to us like a cinema."><i></i><span>Mochi: turned</span></button>'
        + '</div><p class="rv-watch-stream" data-watch="streamwhy"></p><p class="rv-watch-why" data-watch="why"></p>';
      if (anchor.nextSibling) host.insertBefore(ui, anchor.nextSibling); else host.appendChild(ui);
      ui.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('[data-watch]'); if (!b) return;
        if (b.dataset.watch === 'pad') { C.manual(now()); send(true); }
        else if (b.dataset.watch === 'switch') { pref.on = !pref.on; keep(); C.setEnabled(pref.on); C.observe(signals()); send(true); }
        else if (b.dataset.watch === 'stream') { desk.stream(); return; }
        else if (b.dataset.watch === 'look') { pref.look = pref.look === 'turn' ? 'backs' : 'turn'; keep(); send(true); }
        paint();
      });
    }
    function paint() {
      mount();
      if (!badge || !doc.contains(badge)) {
        const dir = doc.getElementById('rvDirector');
        if (dir && dir.parentNode) { badge = doc.createElement('span'); badge.className = 'rv-watch-badge'; badge.setAttribute('role', 'status'); badge.hidden = true;
          badge.style.cssText = 'display:inline-flex;align-items:center;gap:.4em;padding:.25em .7em;border-radius:99em;font:700 12px/1 "Chakra Petch",sans-serif;letter-spacing:.12em;color:#fff;background:#a3122a;box-shadow:0 0 10px rgba(224,31,61,.6)';
          badge.textContent = 'WATCHING'; dir.parentNode.insertBefore(badge, dir); }
      }
      if (badge) { badge.hidden = !C.on; badge.title = C.on ? 'Watch party: ' + C.why + '. Esc or Watch mode ends it.' : ''; }
      if (!ui) return;
      const pad = ui.querySelector('[data-watch="pad"]'), sw = ui.querySelector('[data-watch="switch"]'), lk = ui.querySelector('[data-watch="look"]');
      pad.setAttribute('aria-pressed', String(C.on)); pad.classList.toggle('on', C.on); pad.disabled = !pref.on;
      pad.querySelector('span').textContent = C.on ? 'Watching · tap to end' : 'Watch mode';
      sw.setAttribute('aria-checked', String(pref.on)); sw.classList.toggle('on', pref.on); sw.querySelector('span').textContent = pref.on ? 'Watch party: on' : 'Watch party: off';
      lk.querySelector('span').textContent = pref.look === 'turn' ? 'Mochi: turned' : 'Mochi: cinema';
      const st = ui.querySelector('[data-watch="stream"]');
      if (st) { st.setAttribute('aria-checked', String(pref.show)); st.classList.toggle('on', pref.show); st.querySelector('span').textContent = pref.show ? 'Video on stream: on' : 'Video on stream: off'; }
      const sw2 = ui.querySelector('[data-watch="streamwhy"]'), stext = pref.show ? 'On: viewers see the video in the stage screen.' : 'Off: you watch the video; viewers see the Now Watching card.';
      if (sw2 && sw2.textContent !== stext) sw2.textContent = stext;
      const w = ui.querySelector('[data-watch="why"]'), text = !pref.on ? 'Off: a video changes nothing on stage.' : C.on ? 'Watching (' + C.why + ')' + (pref.show ? ', video on stream.' : ', Now Watching card on stream.') : 'Waiting for a video. Audio-only tracks never start it.';
      if (w.textContent !== text) w.textContent = text;
    }
    connect();
    syncStream();
    win.setInterval(step, 500);
    const desk = { watching: () => C.on, core: C,
      stream: () => { pref.show = !pref.show; keep(); syncStream(); send(true); paint(); return pref.show; }, pref: () => ({ ...pref }), why: () => C.why };
    api.desk = desk;
    return desk;
  }

  /** the Show Director asks this each tick (js/host28/show-director.js signals()) */
  function watching() { try { return !!(api.desk && api.desk.watching()); } catch (e) { return false; } }

  function boot(win) {
    if (!win || !win.document || !win.location) return;
    if (/\/avatar\.html$/.test(win.location.pathname)) { bootStage(win); return; }
    if (!['127.0.0.1:18791', '127.0.0.1:8797'].includes(win.location.host) || !/^\?private29=[a-f0-9]{64}$/.test(win.location.search)) return;
    const start = () => { bootDesk(win); };
    if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', start); else start();
  }
  const api = { FILM, FRONT_Z, filmSlots, smallHead, core, crowd, rehearse, cycle, grab, hop, grabDelay, screenMode, frameMsg, nowPlaying, FRAME_FRESH_MS, boot, bootStage, bootDesk, watching, HOST_LAYERS, LOOKS, HEARTBEAT_MS, STAGE_EXPIRE_MS, END_GRACE_S, desk: null, stage: null, _w: W8 };
  return api;
});
