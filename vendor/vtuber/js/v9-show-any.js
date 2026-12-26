// SHOW OPENING FOR EVERY HOST (Dec 18): the pre-show countdown card over WHATEVER host he picked (a 3D host such as cat07 /
// hatter15, classic Ryo / Melanie, Face Cam, or a Mask that cannot draw its own card), and at the zero the card burns away
// off that same host (VTShowOpen 'cardToHost': the scan line, the burning edge, the impact on the beat). It never switches
// the avatar: what is revealed is what he picked.
//
// Why this file: the Mask's opening (js/v9-show-page.js) is stepped from the Mask's own draw (afterDraw), which only runs on
// frames the Mask actually drew: no tracked face (or the Mask not on screen, or another host picked) = the clock never
// steps, taps are never read back and the zero never fires. Here the countdown has its OWN ticker (a frame loop plus a
// 100 ms timer), its own time (performance.now), and draws on its own layers above every host layer, so it always reaches
// its zero at the time he set, with or without a face, music or a Mask.
//
// The look is the Hatter countdown's own art (js/v9/hatter-countdown*.js: the same brain, the same glass tubes, the same
// words, meter and timer), plugged into a glass pod where the picked host sleeps (his host's portrait, grey and dim,
// waking to colour as the room pumps energy in). Dec 24: the pod is a gear ring with the picked host in it LIVE, copied from
// the picture the page has just drawn; its still portrait or the atom core stands in while there is none. Face Cam always
// keeps the atom core: the real face stays hidden until the zero.
//
// Routing (one wrapper round VTBoot.onAny, after js/mask-page.js):
//   show-cmd countdown   a look with an opening of its own (the Hatter, Conjure and the two cats, their own head ready): the
//                        Mask's own opening. Every other look runs here, so it is never swapped for another host's face.
//                        If the Mask does not take the
//                        command, or the Mask then stops drawing for 1.2 s, or he switches away from the Mask mid-run, this
//                        file takes the countdown over with the same end time and the taps / gifts so far.
//                        Any other host: this file.
//   show-cmd stop / music / musicFade   here too (and to the Mask's page, as before).
//   mask-event like / gift   charge the meter while the card is up (preview / practice send their simulated events on this
//                        same path; nothing here writes anywhere).
//   mask-audio           the beat clock the last ten and the impact land on.
// Kill switch: avatar.html?showopen=0 (as the Mask's opening).
(function (root) {
  'use strict';
  const doc = root.document, Open = root.VTShowOpen, HCX = root.VTHatterCountdown;
  if (!doc || !Open || /[?&]showopen=0(?:&|$)/.test(root.location ? root.location.search : '')) return;
  const now = () => performance.now() / 1000;
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sstep = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const Z = 9;      // above every host layer (the stage, the Mask and its layers, the old show layers at 4 / 5)
  const S = { state: 'off', cd: null, hc: null, tf: Open.createTransform(), A: null, view: null, f: null, fired: false, beat: null, clock: null, pulse: 0,
    el: null, g: null, tubesEl: null, tubes: null, cardEl: null, card: null, W: 0, H: 0, img: new Map(), host: null, opened: 0, error: '', from: '',
    music: null, musicOpt: { on: false, vol: 0.6 }, lastTick: -1, raf: false, live: null, liveAt: -9, liveK: 0, gear: null, halo: null, haloKey: '', seat: null, settled: false, snapped: false, timer: null, embers: [], s: null, impactAt: null, land: '', zeroAt: null, startAt: 0 };

  // ---------------------------------------------------------------- the host he picked (never changed here)
  function hostOf(A) {
    if (!A) return { kind: 'host', id: '', name: 'HOST' };
    if (A.mask && A.camMode) return { kind: 'cam', id: 'camera', name: S.who || 'THE SHOW' };
    if (A.mask) return { kind: 'mask', id: A.maskStyle || 'mask', name: LOOKS[A.maskStyle] || 'THE MASK' };
    const id = /^[a-z0-9_-]{1,24}$/i.test(A.character || '') ? A.character : '';
    return { kind: 'hero', id, name: hostName(id) };
  }
  // 19 Dec: the on-stream NAME, never the file id ("CAT07" read as a bug). Known hosts by name; any other installed host by
  // its cast label without the number ("07 · Moon cat" -> MOON CAT); nothing known -> YOUR HOST.
  const LOOKS = Object.freeze({ classic: 'CLASSIC MASK', core: 'REACTIV CORE', quantum: 'QUANTUM FLOW', matrix: 'MATRIX LINK', scarecrow: 'SCARECROW', ethereal: 'ETHEREAL', conjure: 'CONJURE', hatter: 'THE HATTER' });
  const HOST_NAMES = Object.freeze({ cat07: 'MELANIE', melanie: 'MELANIE', hatter15: 'THE HATTER', ryo: 'RYO' });
  function hostName(id) {
    if (!id) return 'YOUR HOST';
    if (HOST_NAMES[id]) return HOST_NAMES[id];
    let label = '';
    try { label = String(root.VTLogic?.CHARACTERS?.[id]?.label || ''); } catch (e) { /* no cast list */ }
    label = label.replace(/^\s*\d+\s*[·.:-]\s*/, '').replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
    return label && !/\d{2}$/.test(label) ? label.slice(0, 28) : 'YOUR HOST';
  }
  /** the host's own name, as the desk knows it from the pairing (Face Cam has no host name of its own). Short, plain and clean, or none. */
  function ownName(x) {
    if (typeof x !== 'string' || x.length > 80 || /[<>@\/\\:|]/.test(x)) return '';
    const s = x.normalize('NFKC').replace(/[^\p{L}\p{N} .'&-]/gu, '').replace(/\s+/g, ' ').trim();
    if (!s || Array.from(s).length > 18 || !/[\p{L}\p{N}]/u.test(s)) return '';
    try { if (HCX && HCX.isRude && HCX.isRude(s)) return ''; } catch (e) { return ''; }
    return s.toUpperCase();
  }
  // THE CALL (Dec 25): what a viewer can do, always, until the zero
  const GIFTS = 'GIFTS CHARGE IT FASTER', SHARE = 'SHARE THE LIVE. MORE PEOPLE, MORE POWER';
  const callNow = () => S.state !== 'card' || S.fired || !S.cd ? null : ['TAP TO POWER UP ' + (S.host ? S.host.kind === 'cam' ? S.who || 'THE SHOW' : S.host.name : 'YOUR HOST').replace(/ +/g, ' '), S.f && S.f.callout && S.f.callout.title === 'BRING YOUR PEOPLE' ? SHARE : GIFTS];
  // where the face is in each style's picture (198 x 352: eyes x, y, half the side of the square): the same framing the live head gets
  const FACES = Object.freeze({ classic: [96, 136, 118], core: [98, 146, 95], ethereal: [98, 93, 43], matrix: [98, 94, 48], quantum: [98, 94, 45], scarecrow: [98, 153, 79] });
  function portrait(h) {
    if (!h || !h.id || (h.kind !== 'hero' && h.kind !== 'mask')) return null;
    // a 3D / classic host: its portrait; a Mask style: its style picture (none = the atom core)
    const src = h.kind === 'hero' ? 'assets/ui/' + h.id + '.jpg' : /^[a-z0-9-]{1,24}$/.test(h.id) && h.id !== 'mask' && h.id !== 'classic' ? 'assets/ui/thumbs/style-' + h.id + '.webp' : null;
    if (!src) return null;
    let im = S.img.get(src);
    if (!im) { im = new root.Image(); im.decoding = 'async'; im.src = src; S.img.set(src, im); }
    return im.complete && im.naturalWidth > 0 ? im : null;
  }

  // ---------------------------------------------------------------- the host live (Dec 24)
  const hostKey = (h) => h ? h.kind + ':' + h.id : '';
  /**
   * The page has just drawn this host (js/avatar.js, js/mask-page.js; never the camera): while the card is up its head is
   * copied small, in the same frame. Only the host who is picked: any other name is ignored.
   */
  function host(id, canvas, mirror) {
    if (S.state !== 'card' || !S.host || S.host.kind === 'cam' || id !== hostKey(S.host) || !canvas || !(canvas.width > 1) || !(canvas.height > 1)) return;
    const t = now();
    if (t - S.liveAt < 0.02) return;
    let q = null; try { q = root.RVStage && root.RVStage.focus ? root.RVStage.focus() : null; } catch (e) { q = null; }
    if (!q || !Number.isFinite(q.x + q.eye + q.faceH) || !(q.faceH > 8) || performance.now() - q.at > 400) return;
    // the first live picture waits until the head's place holds still for 0.15 s (a new look glides over from the host before);
    // the style's own picture, framed the same, stands in. Somebody who never holds still is let in after 1.2 s.
    if (!S.settled) {
      if (!whole(t)) return;
      const p = S.seat; if (!p) S.seat = { x: q.x, eye: q.eye, faceH: q.faceH, from: t, still: t };
      else { if (Math.hypot(q.x - p.x, q.eye - p.eye, q.faceH - p.faceH) > 3) p.still = t; p.x = q.x; p.eye = q.eye; p.faceH = q.faceH; }
      if (!p || (t - p.still < 0.15 && t - p.from < 1.2)) return;
      S.settled = true;
    }
    const cw = canvas.width, ch = canvas.height, u = Math.min(cw / 720, ch / 1280);      // (the stage's own 720 x 1280 frame, centred)
    const half = q.faceH * (S.host.kind === 'hero' ? 1.18 : 1.3) * u;
    let x = cw / 2 + (q.x - 360) * u; if (mirror) x = cw - x;
    const y = ch / 2 + (q.eye - 640) * u - half * (S.host.kind === 'hero' ? 0.16 : 0);
    try {
      if (!S.live) { S.live = doc.createElement('canvas'); S.live.width = S.live.height = Math.min(640, Math.round(S.W * 0.58)); S.liveG = S.live.getContext('2d'); }
      const n = S.live.width, g = S.liveG;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); if (mirror) g.setTransform(-1, 0, 0, 1, n, 0);
      g.drawImage(canvas, x - half, y - half, half * 2, half * 2, 0, 0, n, n);
      S.liveAt = t;
    } catch (e) { S.error = 'live: ' + String(e && e.message || e).slice(0, 100); }
  }
  /** a Mask look still forming (1.5 s, dark at first) is finished at once: the card hides it. Not loaded yet: its picture stands in, 4 s at most. */
  function whole(t) {
    if (S.host.kind !== 'mask' || S.host.id === 'classic' || S.host.id === 'mask') return true;
    try {
      const M = root.VTMaskPage && root.VTMaskPage.debug && root.VTMaskPage.debug.mask, q = M && M.styleStats && M.styleStats();
      if (!q || q.failed || q.style !== S.host.id || typeof M.styleSnap !== 'function') return true;
      if (!q.ready) return t - S.startAt > 4;
      if (!(q.shown >= 0.99) && !S.snapped) { S.snapped = true; M.styleSnap(); return false; }
    } catch (e) { /* as it is */ }
    return true;
  }
  const liveNow = (t) => !!S.live && t - S.liveAt < 0.8;
  /** everything the card made goes back at once: the glass and its context, the big canvases, the pictures, the copy */
  function release() {
    if (S.tubes && S.tubes.dispose) { try { S.tubes.dispose(); } catch (e) { /* gone */ } }
    if (S.card && S.card.dispose) S.card.dispose();
    for (const c of [S.el, S.tubesEl, S.cardEl, S.live, S.gear, S.halo]) if (c) c.width = c.height = 1;
    S.tubes = S.card = S.tubesEl = S.cardEl = S.live = S.liveG = S.gear = S.halo = null; S.haloKey = ''; S.W = S.H = 0; S.liveAt = -9; S.liveK = 0; S.seat = null; S.settled = S.snapped = false; S.img.clear();
  }

  // ---------------------------------------------------------------- the layers (made at the first countdown, never before)
  function size() {
    const mk = doc.getElementById('maskc');
    let W = Math.round((root.innerWidth || 1080) * Math.min(2, root.devicePixelRatio || 1)), H = Math.round((root.innerHeight || 1920) * Math.min(2, root.devicePixelRatio || 1));
    if (mk && mk.width > 1 && mk.height > 1 && Math.abs(mk.width / mk.height - W / H) < 0.02) { W = mk.width; H = mk.height; }
    const k = Math.min(1, 2160 / Math.max(W, H)); return { W: Math.max(2, Math.round(W * k)), H: Math.max(2, Math.round(H * k)) };
  }
  function layers() {
    const { W, H } = size();
    if (S.el && S.W === W && S.H === H) return true;
    try {
      if (!S.el) {
        S.el = doc.createElement('canvas'); S.el.id = 'showany';
        S.el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;z-index:' + Z;
        doc.body.appendChild(S.el); S.g = S.el.getContext('2d');
      }
      S.el.width = W; S.el.height = H; S.W = W; S.H = H;
      // the Hatter countdown's own art, on unseen canvases composed into ours each frame
      S.tubes = null; S.card = null;
      if (HCX && root.VTHatterTubes) { try { S.tubesEl = doc.createElement('canvas'); S.tubes = root.VTHatterTubes.create(S.tubesEl, { width: W, height: H }); } catch (e) { S.tubes = null; S.error = 'tubes: ' + String(e && e.message || e).slice(0, 100); } }
      if (HCX && root.VTHatterCard) { try { S.cardEl = doc.createElement('canvas'); S.card = root.VTHatterCard.create(S.cardEl, { width: W, height: H, big: true }); } catch (e) { S.card = null; S.error = 'card: ' + String(e && e.message || e).slice(0, 100); } }
      return true;
    } catch (e) { S.error = String(e && e.message || e).slice(0, 160); return false; }
  }

  // ---------------------------------------------------------------- the countdown
  const CM = root.VTCountdownMusic;
  const cleanMusic = (x) => ({ on: !!(x && typeof x === 'object' && x.on === true), vol: x && Number.isFinite(Number(x.vol)) ? Math.min(1, Math.max(0, Number(x.vol))) : 0.6 });
  function music() { if (!S.music && CM) { try { S.music = CM.create({ clock: now, onFrame: null }); } catch (e) { S.music = null; } } return S.music; }
  /** while his countdown song plays for this countdown the zero is its own time (its drop is heard there), as on the Mask */
  function beatFor(t) {
    const cd = S.cd, M = S.music, end = cd ? cd.endAt : null;
    if (M && cd && cd.state.ticks[0] === null && t >= end - 0.65) { try { if (M.aims(end)) return { locked: true, period: 1, last: end, inBar: 0 }; } catch (e) { /* the heard beat */ } }
    return S.beat;
  }
  /**
   * start (or restart) the card. o = { seconds | minutes, music, carry: { taps, gifts, points, h3 }, from }
   * The end time is now + seconds and NOTHING moves it (taps and gifts never do; the engine's shave option stays off).
   */
  function start(o) {
    if (guardedOpening() && !S.A?.on) return false;
    o = o || {};
    const secs = Number(o.seconds) > 0 ? Number(o.seconds) : (Number(o.minutes) || 10) * 60;
    if (!layers()) return false;
    const t = now(), carry = o.carry || (S.state === 'card' && S.cd ? { taps: S.cd.state.taps, gifts: S.cd.state.gifts, points: S.cd.state.points, h3: S.hc && S.f && !S.f.zeroAge && S.hc.carry ? S.hc.carry() : null } : null);
    S.tf.cancel(); S.fired = false; S.s = null; S.impactAt = null; S.zeroAt = null; S.embers.length = 0; S.land = '';
    S.cd = Open.createCountdown({ seconds: Math.min(3600, Math.max(1, secs)), startAt: t, queue: [], carry: carry ? { taps: carry.taps, gifts: carry.gifts, points: carry.points } : null });
    S.startAt = t;
    S.hc = HCX ? HCX.create({ startAt: t, endAt: S.cd.endAt, carry: carry ? (carry.h3 || { taps: carry.taps, gifts: carry.gifts, bank: carry.points }) : null, seed: (Date.now() & 0xffff) || 7 }) : null;
    S.host = hostOf(S.A); S.from = String(o.from || 'any'); S.state = 'card'; S.view = null; S.f = null;
    if (o.music !== undefined) S.musicOpt = cleanMusic(o.music);
    const M = S.musicOpt.on ? music() : S.music;
    if (M) { try { M.set(S.musicOpt); if (S.musicOpt.on) M.start(S.cd.endAt); } catch (e) { /* silent */ } }
    S.el.style.display = 'block';
    run(); tick(true);
    return true;
  }
  function stop(fadeMusic = true) {
    if (fadeMusic && S.music) { try { S.music.stop(0.5); } catch (e) { /* silent */ } }
    S.tf.cancel(); S.cd = null; S.hc = null; S.view = null; S.f = null; S.s = null; S.fired = false; S.state = 'off'; S.embers.length = 0;
    if (S.g) { S.g.setTransform(1, 0, 0, 1, 0, 0); S.g.clearRect(0, 0, S.W, S.H); }
    if (S.el) S.el.style.display = 'none';
    release();
  }
  function event(e) {
    if (S.state !== 'card' || !S.cd || !e || typeof e !== 'object' || S.fired) return;
    const t = now();
    if (e.type === 'like') S.cd.tap(Number(e.count) || 1, t);
    else if (e.type === 'gift') S.cd.gift(Number(e.coins) || 1, Number(e.count) || 1, t);
    if (S.hc) { try { S.hc.event(e, t); } catch (er) { /* one event lost */ } }      // (the names are cleaned in there: canvas text only)
  }
  function audio(list) {
    if (S.state === 'off' || !Array.isArray(list) || list.length < 8) return;
    if (!S.clock && root.VTBeat) { try { S.clock = root.VTBeat.createClock(); } catch (e) { S.clock = null; } }
    if (!S.clock) return;
    const f = { bass: +list[0] || 0, mid: +list[1] || 0, high: +list[2] || 0, beat: +list[3] || 0, kick: +list[4] || 0, hit: +list[5] || 0, level: +list[6] || 0, bright: +list[7] || 0 }, t = now();
    let k = null; try { k = S.clock.push(f, t); } catch (e) { k = null; }
    if (!k || !k.locked) { S.beat = null; S.pulse = 0; return; }
    if (k.beat) S.beat = { locked: true, period: 60 / k.bpm, last: t, inBar: k.inBar };
    S.pulse = k.pulse || 0;
  }

  // ---------------------------------------------------------------- the clock of this layer: its own, whatever the host does
  function run() {
    if (!S.timer) S.timer = setInterval(() => tick(false), 100);      // (a paused or throttled frame loop still reaches the zero)
    if (!S.raf) { S.raf = true; const go = () => { if (S.state === 'off') { S.raf = false; return; } tick(false); root.requestAnimationFrame(go); }; root.requestAnimationFrame(go); }
  }
  function idle() { if (S.state === 'off' && S.timer) { clearInterval(S.timer); S.timer = null; } }
  function tick(force) {
    if (S.state === 'off') { idle(); return; }
    const t = now();
    if (!force && t === S.lastTick) return;      // (the frame loop and the timer in the same instant: once)
    S.lastTick = t;
    try { step(t); draw(t); } catch (e) { S.error = String(e && e.message || e).slice(0, 160); }
  }
  function step(t) {
    const cd = S.cd; if (!cd) return;
    const v = S.view = cd.step(t, S.music ? beatFor(t) : S.beat);
    S.f = S.hc ? S.hc.step(t, v) : null;
    if (v.done && !S.fired) {      // THE ZERO: the card burns away off the host he picked, the impact on the beat
      S.fired = true; S.zeroAt = t;
      const r = S.tf.fire('cardToHost', t, { beat: S.beat, power: v.power });
      S.land = r ? r.on : 'time';
      S.state = 'reveal';
    }
    S.s = S.tf.sample(t);
    if (S.s) for (const e of S.s.events) if (e === 'impact') S.impactAt = t;
    const za = S.zeroAt === null ? -1 : t - S.zeroAt, tEnd = HCX && HCX.ST ? HCX.ST.end : 4.0;
    if (S.state === 'reveal' && !S.tf.running && za > Math.min(tEnd, 3.4) && (!S.f || S.f.done || za > tEnd)) { S.opened++; stop(false); }
  }

  // ---------------------------------------------------------------- the picture
  const POD = Object.freeze({ y: 928 / 1920, r: 0.262 });      // between the counts (y 566) and the call (y 1270) of a 1080 x 1920 picture
  /** The wires are never asleep: with nobody there yet a slow pulse runs in along each one, in a low ruby light. All of it
   *  gives way as the room's own energy rises, so the first tap still shows. */
  function awake(f, t) {
    if (!f || f.zeroAge > 0) return f;
    const k = 1 - f.life, breath = 0.5 + 0.5 * Math.sin(t * 1.5), pulses = f.pulses.slice();
    for (let i = 0; i < 6; i++) { const s = (t / 5 + i * 0.29) % 1.2; if (s < 1) pulses.unshift({ tube: i, s, size: 0.5 * k, kind: 'tap' }); }
    return Object.assign({}, f, { pulses, life: Math.max(f.life, 0.2), colour: Math.max(f.colour, 0.38), glow: f.glow + (0.245 + 0.06 * breath) * k, flow: f.flow + 0.45 * k, writhe: f.writhe + 0.12 * k, sag: f.sag * 0.7 });
  }
  function pod(g, W, H, t) {
    const f = S.f, v = S.view, life = f ? f.life : clamp01(v ? 1 - v.remaining / Math.max(1, S.cd.endAtSet - S.startAt) : 0), colour = f ? f.colour : life;
    const stir = f && f.stir || 0;      // the room answered a question: the sleeper leans in and shakes
    // the last ten: the ring closes in on the host and beats once a second
    const rem = v && !v.done ? v.remaining : 0, last = v && !v.done && rem <= 10 ? 1 - rem / 10 : v && v.done ? 1 : 0, beat = last > 0 && v && !v.done ? Math.exp(-(1 - (rem % 1 || 1)) / 0.2) : 0;
    const cx = W * 0.5, cy = H * POD.y, r = W * POD.r * (1 + 0.008 * Math.sin(t * 1.4)) * (1 + 0.04 * (f ? Math.min(1, f.surge) : 0)) * (1 - 0.09 * sstep(0, 0.5, last)) * (1 + 0.03 * beat);
    // the room's light round the pod: crimson haze that grows with the wake, a kick on each beat
    const haze = g.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 2.6);
    haze.addColorStop(0, 'rgba(200,16,40,' + (0.18 + 0.26 * life + 0.12 * S.pulse).toFixed(3) + ')'); haze.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = haze; g.fillRect(0, 0, W, H);
    gearRing(g, cx, cy, r, v, last, beat);
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#050304'; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    const im = portrait(S.host), lift = S.host && S.host.id === 'ethereal' ? 0.24 * (1 - life) : 0;      // (Ethereal is a dark face: a little more light while it sleeps)
    if (im) {      // the host asleep: grey and dim, the colour coming back as the room wakes it
      const k = Math.max((2 * r) / im.naturalWidth, (2 * r) / im.naturalHeight) * (1.06 + 0.10 * stir), w = im.naturalWidth * k, h = im.naturalHeight * k;
      try { g.filter = 'grayscale(' + (0.6 * (1 - colour)).toFixed(3) + ') brightness(' + (0.80 + lift + 0.22 * life + 0.16 * (f ? Math.min(1, f.surge) : 0)).toFixed(3) + ') contrast(1.06)'; } catch (e) { /* plain */ }
      const F = S.host.kind === 'mask' ? FACES[S.host.id] : null;
      if (F) { const u = im.naturalWidth / 198, z = r * 2 * (1.02 + 0.06 * stir); g.drawImage(im, (F[0] - F[2]) * u, (F[1] - F[2]) * u, F[2] * 2 * u, F[2] * 2 * u, cx - z / 2 + r * 0.035 * stir * Math.sin(t * 31), cy - z / 2, z, z); }
      else g.drawImage(im, cx - w / 2 + r * 0.035 * stir * Math.sin(t * 31), cy - h * 0.42, w, h);
      try { g.filter = 'none'; } catch (e) { /* plain */ }
    } else if (!emblem(g, cx, cy, r, t, life, f)) atom(g, cx, cy, r * 0.78 * (1 + 0.12 * stir), t, life);
    // the same host live over it, fading in with its first picture and out when there is none
    S.liveK = clamp01(S.liveK + (liveNow(t) ? 0.06 : -0.06));
    if (S.live && S.liveK > 0) {
      const w = r * 2 * (1.02 + 0.06 * stir);
      g.save(); g.globalAlpha = S.liveK; g.fillStyle = '#050304'; g.fillRect(cx - r, cy - r, r * 2, r * 2);
      try { g.filter = 'grayscale(' + (0.6 * (1 - Math.max(colour, last))).toFixed(3) + ') brightness(' + (0.86 + lift + 0.18 * Math.max(life, 0.85 * last) + 0.16 * (f ? Math.min(1, f.surge) : 0)).toFixed(3) + ') contrast(1.04)'; } catch (e) { /* plain */ }
      g.drawImage(S.live, cx - w / 2 + r * 0.03 * stir * Math.sin(t * 31), cy - w / 2, w, w);
      g.restore();
    }
    // glass: a dark rim inside, a soft key light top left
    const vg = g.createRadialGradient(cx, cy, r * 0.55, cx, cy, r); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = vg; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    const kl = g.createRadialGradient(cx - r * 0.45, cy - r * 0.55, 0, cx - r * 0.45, cy - r * 0.55, r * 0.7); kl.addColorStop(0, 'rgba(255,240,235,0.16)'); kl.addColorStop(1, 'rgba(255,240,235,0)'); g.fillStyle = kl; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    // scan lines: the wires loading
    g.globalAlpha = 0.08; g.fillStyle = '#000'; const step = Math.max(2, Math.round(H / 480)); for (let y = cy - r + ((t * 40) % (step * 2)); y < cy + r; y += step * 2) g.fillRect(cx - r, y, 2 * r, step); g.globalAlpha = 1;
    g.restore();
    // the chrome rim and its crimson glow (brighter on taps, gifts and the beat)
    const rim = g.createLinearGradient(cx, cy - r, cx, cy + r); rim.addColorStop(0, '#f4eeeb'); rim.addColorStop(0.45, '#8b807b'); rim.addColorStop(0.55, '#e9e2de'); rim.addColorStop(1, '#5b514d');
    halo(g, cx, cy, r, life);
    g.lineWidth = W * 0.012; g.strokeStyle = rim; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.lineWidth = W * 0.003; g.strokeStyle = 'rgba(255,36,51,' + (0.45 + 0.5 * life).toFixed(3) + ')'; g.beginPath(); g.arc(cx, cy, r * 1.035, 0, Math.PI * 2); g.stroke();
    return { cx, cy, r, life };
  }
  /** the rim's crimson glow: painted when its size steps (ten steps from asleep to awake), stamped every frame */
  function halo(g, cx, cy, r, life) {
    const W = W0(), R = W * POD.r, n = Math.ceil(R * 2 + W * 0.2), key = Math.round(life * 10) + '|' + n;
    if (S.haloKey !== key) {
      if (!S.halo) S.halo = doc.createElement('canvas');
      S.halo.width = S.halo.height = n; const k = S.halo.getContext('2d');
      k.shadowColor = 'rgb(255,36,51)'; k.shadowBlur = W * (0.02 + 0.03 * Math.round(life * 10) / 10); k.lineWidth = W * 0.012; k.strokeStyle = '#8b807b'; k.beginPath(); k.arc(n / 2, n / 2, R, 0, Math.PI * 2); k.stroke(); S.haloKey = key;
    }
    const z = n * r / R; g.save(); g.globalAlpha = Math.min(1, 0.35 + 0.5 * life + 0.3 * S.pulse); g.drawImage(S.halo, cx - z / 2, cy - z / 2, z, z); g.restore();
  }
  /** the gear the glass sits in: black chrome teeth, engraved gold, ten ruby stones that light one by one in the last ten */
  function gearRing(g, cx, cy, r, v, last, beat) {
    const N = 40, R = W0() * 0.27;
    if (!S.gear) {
      const n = Math.ceil(R * 2.5), c = S.gear = doc.createElement('canvas'); c.width = c.height = n;
      const k = c.getContext('2d'); k.translate(n / 2, n / 2);
      const teeth = (o, i) => { k.beginPath(); for (let j = 0; j < N; j++) { const a = j * 2 * Math.PI / N, w = Math.PI / N; k.arc(0, 0, i, a - w, a - w * 0.55); k.arc(0, 0, o, a - w * 0.38, a + w * 0.38); k.arc(0, 0, i, a + w * 0.55, a + w); } k.closePath(); };
      const steel = k.createLinearGradient(-R, -R, R, R); for (const [q, s] of [[0, '#5d5755'], [0.22, '#171314'], [0.42, '#3b3534'], [0.55, '#0c090a'], [0.78, '#2c2726'], [1, '#6b6461']]) steel.addColorStop(q, s);
      const gold = k.createLinearGradient(-R, -R, R, R); for (const [q, s] of [[0, '#ffe9b0'], [0.3, '#a8742c'], [0.5, '#f3cd7a'], [0.72, '#7c5019'], [1, '#ffdf9a']]) gold.addColorStop(q, s);
      k.shadowColor = 'rgba(0,0,0,0.9)'; k.shadowBlur = R * 0.06; teeth(R * 1.2, R * 1.13); k.fillStyle = steel; k.fill(); k.shadowBlur = 0;
      k.lineWidth = Math.max(1, R * 0.008); k.strokeStyle = gold; k.stroke();
      for (const q of [1.045, 1.118]) { k.lineWidth = Math.max(1, R * 0.007); k.beginPath(); k.arc(0, 0, R * q, 0, 2 * Math.PI); k.stroke(); }
      for (let j = 0; j < 120; j++) { const a = j * Math.PI / 60, big = j % 10 === 0; k.lineWidth = Math.max(1, R * (big ? 0.012 : 0.005)); k.globalAlpha = big ? 1 : 0.6; k.beginPath(); k.moveTo(Math.cos(a) * R * 1.055, Math.sin(a) * R * 1.055); k.lineTo(Math.cos(a) * R * (big ? 1.108 : 1.08), Math.sin(a) * R * (big ? 1.108 : 1.08)); k.stroke(); }
    }
    // it moves like a clock: one tooth a second, with a small settle
    const rem = v ? v.remaining : 0, sec = Math.floor(rem), into = 1 - (rem - sec), turn = (sec + 1 - sstep(0, 0.16, into)) * 2 * Math.PI / N, z = S.gear.width * r / R;
    g.save(); g.translate(cx, cy); g.rotate(-turn); g.drawImage(S.gear, -z / 2, -z / 2, z, z); g.restore();
    if (last <= 0) return;
    const lit = v && !v.done ? 10 - Math.ceil(rem) + 1 : 10;
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i + 0.5) * Math.PI / 5, x = cx + Math.cos(a) * r * 1.082, y = cy + Math.sin(a) * r * 1.082, q = r * 0.034, on = i < lit, hot = i === lit - 1 ? beat : 0;
      const s = g.createRadialGradient(x - q * 0.35, y - q * 0.4, 0, x, y, q); s.addColorStop(0, on ? '#ffd9d2' : '#5c4640'); s.addColorStop(0.35, on ? '#ff2f45' : '#2a0c10'); s.addColorStop(1, on ? '#8a0018' : '#120406');
      if (on) { const h = g.createRadialGradient(x, y, 0, x, y, q * (2.6 + 1.6 * hot)); h.addColorStop(0, 'rgba(255,50,70,' + (0.45 + 0.4 * hot).toFixed(2) + ')'); h.addColorStop(1, 'rgba(255,30,50,0)'); g.fillStyle = h; g.beginPath(); g.arc(x, y, q * (2.6 + 1.6 * hot), 0, 2 * Math.PI); g.fill(); }
      g.fillStyle = s; g.beginPath(); g.arc(x, y, q, 0, 2 * Math.PI); g.fill(); g.strokeStyle = '#e8bd68'; g.lineWidth = Math.max(1, r * 0.009); g.stroke();
    }
  }
  const W0 = () => S.W || 720;
  /** Face Cam: the brand's own turning atom (js/host28/brand-emblem.js, rendered in gold and ruby) fills the ring; never the real face */
  function emblem(g, cx, cy, r, t, life, f) {
    const im = root.RVEmblem && root.RVEmblem.art; if (!im || !im.complete || im.naturalWidth !== 2880) return false;
    const n = Math.floor(t * 20) % 40, z = r * 2.86;
    try { g.filter = 'brightness(' + (0.92 + 0.3 * life + 0.2 * (f ? Math.min(1, f.surge) : 0)).toFixed(3) + ')'; } catch (e) { /* plain */ }
    g.drawImage(im, (n % 8) * 360, (n >> 3) * 360, 360, 360, cx - z / 2, cy - z / 2 + r * 0.012, z, z);
    // the lowest of the core's four lights is taken off: together they read as a small face
    g.fillStyle = '#d63322'; g.beginPath(); g.ellipse(cx + z * 1 / 360, cy + r * 0.012 + z * 5.7 / 360, z * 9.5 / 360, z * 4 / 360, 0, 0, Math.PI * 2); g.fill();
    try { g.filter = 'none'; } catch (e) { /* plain */ }
    return true;
  }
  /** the ReactivVibe atom asleep (no portrait: Face Cam, the Masks): chrome rings round a dim crimson core */
  function atom(g, cx, cy, r, t, life) {
    const core = g.createRadialGradient(cx - r * 0.08, cy - r * 0.1, 0, cx, cy, r * 0.26);
    core.addColorStop(0, 'rgba(255,' + Math.round(90 + 120 * life) + ',' + Math.round(100 + 100 * life) + ',' + (0.45 + 0.55 * life).toFixed(3) + ')'); core.addColorStop(0.5, 'rgba(225,20,48,' + (0.4 + 0.6 * life).toFixed(3) + ')'); core.addColorStop(1, 'rgba(60,0,8,0.9)');
    g.fillStyle = core; g.beginPath(); g.arc(cx, cy, r * 0.26, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3 + t * (0.05 + 0.5 * life * life);
      g.save(); g.translate(cx, cy); g.rotate(a);
      const gr = g.createLinearGradient(0, -r * 0.4, 0, r * 0.4); gr.addColorStop(0, '#f6f1ee'); gr.addColorStop(0.5, '#6f6560'); gr.addColorStop(1, '#d9d1cd');
      g.globalAlpha = 0.75 + 0.25 * life; g.lineWidth = r * 0.06; g.strokeStyle = gr; g.beginPath(); g.ellipse(0, 0, r, r * 0.36, 0, 0, Math.PI * 2); g.stroke();
      const e = t * (0.4 + 1.6 * life) + i * 2.1; g.fillStyle = '#ff2433'; g.beginPath(); g.arc(Math.cos(e) * r, Math.sin(e) * r * 0.36, r * 0.055, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.globalAlpha = 1;
  }
  /** the Hatter countdown's words, with "the Hatter" said as his host when another host sleeps in the pod */
  function words(f) {
    if (!f || !f.callout || !S.host) return f;
    // the call says tap and gift all the time: only the questions and the queue still borrow its place
    if (!f.callout.say && f.callout.title !== 'DROP IN THE QUEUE') return f.callout.k > 0 ? Object.assign({}, f, { callout: Object.assign({}, f.callout, { k: 0 }) }) : f;
    if (f.callout.k > 0 && f.callout.age > 9.5) f = Object.assign({}, f, { callout: Object.assign({}, f.callout, { k: f.callout.k * (1 - sstep(9.5, 10, f.callout.age)) }) });      // (and gives it back after ten seconds)
    if (S.host.id === 'hatter15' || S.host.id === 'hatter') return f;
    const c = f.callout, sub = String(c.sub || '').replace(/the Hatter/g, 'your host'), title = String(c.title || '').replace(/^WAKE HIM UP$/, 'WAKE THE HOST');
    return sub === c.sub && title === c.title ? f : Object.assign({}, f, { callout: Object.assign({}, c, { sub, title }) });
  }
  function draw(t) {
    const g = S.g, W = S.W, H = S.H; if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    const s = S.s, front = s ? s.front : -1, cut = S.state === 'reveal' ? (s ? Math.max(0, Math.min(1.02, front)) * H : H) : 0;
    if (cut < H) {
      g.save(); g.beginPath(); g.rect(0, cut, W, H - cut); g.clip();
      // the void: the host hidden behind it
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      const P = pod(g, W, H, t);
      if (S.tubes && S.f) {
        const sk = [[-0.86, -0.42], [0.86, -0.42], [-0.99, 0.10], [0.99, 0.10], [-0.62, 0.77], [0.62, 0.77]].map((q) => [P.cx + q[0] * P.r, P.cy + q[1] * P.r]);
        try { S.tubes.draw(awake(S.f, t), { sockets: sk, head: [P.cx, P.cy], r: P.r, t }); g.drawImage(S.tubesEl, 0, 0, W, H); } catch (e) { S.error = 'tubes: ' + String(e && e.message || e).slice(0, 100); }
      }
      g.restore();
    }
    // the words, the meter, the time (the Hatter card's), over the burn too: WE ARE LIVE reads over his host
    if (S.card && S.f) { try { S.card.draw(words(S.f), { t, pointAt: S.tubes ? S.tubes.pointAt : null, face: null, mirror: false, call: callNow() }); g.drawImage(S.cardEl, 0, 0, W, H); } catch (e) { /* the next frame */ } }
    else if (S.view) fallbackWords(g, W, H, S.view);
    // the burning edge on the line, and its embers
    if (S.state === 'reveal' && s && front > -0.05 && front < 1.06) {
      const y = cut, hot = g.createLinearGradient(0, y - H * 0.05, 0, y + H * 0.02);
      hot.addColorStop(0, 'rgba(255,36,51,0)'); hot.addColorStop(0.7, 'rgba(255,60,40,0.55)'); hot.addColorStop(0.93, 'rgba(255,210,150,0.95)'); hot.addColorStop(1, 'rgba(255,255,255,0)');
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = hot; g.fillRect(0, y - H * 0.05, W, H * 0.07);
      for (let i = 0; i < 6; i++) S.embers.push({ x: Math.random() * W, y, vx: (Math.random() - 0.5) * W * 0.05, vy: -H * (0.04 + Math.random() * 0.12), at: t, life: 0.5 + Math.random() * 0.6 });
      g.restore();
    }
    if (S.embers.length) {
      g.save(); g.globalCompositeOperation = 'lighter';
      S.embers = S.embers.filter((e) => t - e.at < e.life && t >= e.at);
      if (S.embers.length > 400) S.embers.splice(0, S.embers.length - 400);
      for (const e of S.embers) { const a = (t - e.at), k = 1 - a / e.life; g.fillStyle = 'rgba(255,' + Math.round(120 + 100 * k) + ',60,' + (0.8 * k).toFixed(3) + ')'; g.fillRect(e.x + e.vx * a, e.y + e.vy * a + 0.5 * H * 0.3 * a * a, W * 0.004, W * 0.004); }
      g.restore();
    }
    // THE IMPACT (on the beat when the music has one): one flash and a shock ring from where the pod was
    if (s && s.impact > 0.004) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(255,' + Math.round(90 + 120 * s.impact) + ',' + Math.round(90 + 110 * s.impact) + ',' + (0.22 * s.impact).toFixed(3) + ')'; g.fillRect(0, 0, W, H);
      const R = W * (0.25 + 1.6 * (1 - s.impact));
      g.lineWidth = W * 0.02 * s.impact; g.strokeStyle = 'rgba(255,60,70,' + (0.9 * s.impact).toFixed(3) + ')'; g.beginPath(); g.arc(W * 0.5, H * POD.y, R, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
  }
  /** no Hatter card files on this page: the time and the meter, plain */
  function fallbackWords(g, W, H, v) {
    g.save(); g.textAlign = 'center'; g.fillStyle = '#f4eeeb'; g.font = '700 ' + Math.round(W * 0.05) + 'px "Chakra Petch", sans-serif';
    g.fillText(v.done ? 'WE ARE LIVE' : 'THE SHOW STARTS IN', W / 2, H * 0.17);
    g.font = '700 ' + Math.round(W * (v.big ? 0.22 : 0.12)) + 'px "Chakra Petch", sans-serif'; if (!v.done) g.fillText(v.big ? String(v.n) : v.text, W / 2, H * 0.27);
    g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(W * 0.2, H * 0.30, W * 0.6, H * 0.008); g.fillStyle = '#ff2433'; g.fillRect(W * 0.2, H * 0.30, W * 0.6 * v.meter, H * 0.008);
    g.restore();
  }

  // ---------------------------------------------------------------- the Mask's opening, when it cannot go on itself
  const SPg = () => root.VTShowPage || null;
  // Dec 24: only a look that has an opening of its own goes there, and only with its own head ready. The Mask's page wakes the
  // Hatter for everything else and leaves its look on after the zero: another host's face over somebody else's pick.
  function ownOpening(style) {
    if (style === 'hatter') return true;
    if (style !== 'conjure' && style !== 'neoncat' && style !== 'toxiccat') return false;
    try { const L = root.VTHostSkin && root.VTHostSkin.last; return !!(L && L.name === style && typeof L.snap === 'function'); } catch (e) { return false; }
  }
  const maskPath = (A) => !!(SPg() && A && A.on && A.mask && !A.camMode && ownOpening(A.maskStyle));
  function spCard() { try { const P = SPg(), st = P && P.status ? P.status() : null; return !!(st && st.state === 'card'); } catch (e) { return false; } }
  /** take the Mask's running countdown over (same end time, same taps and gifts so far); its song plays on */
  function takeOver(why) {
    const P = SPg(); if (!P || typeof P.handOff !== 'function') return false;
    let h = null; try { h = P.handOff(); } catch (e) { h = null; }
    if (!h || !(h.remaining > 0)) return false;
    S.musicOpt = { on: false, vol: S.musicOpt.vol };      // (the Mask page's song keeps playing on its own; not started twice)
    return start({ seconds: h.remaining, carry: h.carry, from: 'mask:' + why });
  }
  setInterval(() => {      // the Mask's card is up but the Mask has not drawn for 1.2 s (no face, page or loop stopped): this layer takes it
    if (S.state !== 'off' || !spCard()) return;
    const P = SPg(), d = P && P.debug; if (!d || !Number.isFinite(d.drawAt)) return;
    if (performance.now() - d.drawAt > 1200) takeOver('no-draw');
  }, 250);

  // ---------------------------------------------------------------- the messages (one wrapper round the page's handler)
  const avatarOf = (m) => ({ on: m.on === true, mask: !!m.mask, camMode: m.camMode === true, character: String(m.character || ''), maskStyle: String(m.maskStyle || (m.mask ? 'classic' : '')) });      // (the desk leaves the style out for Classic)
  const guardedOpening=()=>root.location?.host==='127.0.0.1:8797'&&/^\?oneclick=1&run=[a-f0-9]{64}$/.test(root.location.search);
  function route(m) {
    if (!m || typeof m !== 'object') return null;
    if (m.t === 'avatar') {
      const before = S.A; S.A = avatarOf(m);
      // another host picked while the card is up: the ring and its name follow at once, the time does not move
      if (S.state === 'card') { const h = hostOf(S.A); if (hostKey(h) !== hostKey(S.host)) { S.host = h; S.liveAt = -9; S.liveK = 0; S.seat = null; S.settled = S.snapped = false; } }
      // A missing tracker does not pause the portrait. Only an explicit Off cancels an opening.
      if(guardedOpening() && m.on === false){
        if(S.state!=='off')stop(true);
        if(spCard()){
          const layer=root.VTMaskPage?.debug;
          SPg()?.stop?.(layer?.mask,layer?.canvas);
        }
        return null;
      }
      if (maskPath(before) && !maskPath(S.A) && S.state === 'off' && spCard()) takeOver('switched');      // switched away from the Mask (or to Face Cam) mid-countdown: the card stays, over the new host
      return null;
    }
    if (m.t === 'show-cmd') {
      const L = root.VTLogic; if (L && typeof L.v9Shows === 'function' && !L.v9Shows('countdown')) return null;
      if (m.do === 'countdown' && guardedOpening() && !S.A?.on)return 'skip';
      if (m.do === 'countdown') { S.who = ownName(m.host); if (maskPath(S.A)) { if (S.state !== 'off') stop(true); return 'mask'; } start({ seconds: m.seconds, minutes: m.minutes, music: m.music, from: 'cmd' }); return S.A && S.A.mask ? 'skip' : 'any'; }      // (over a Mask: its page must not start a second one)
      if (m.do === 'stop') { if (S.state !== 'off') stop(true); return null; }
      if (m.do === 'musicFade') { if (S.music && S.state !== 'off') { try { S.music.fadeOut(3); } catch (e) { /* silent */ } } return null; }
      if (m.do === 'music') {
        if (S.state === 'off' && !S.music) return null;
        S.musicOpt = cleanMusic(m); const M = S.musicOpt.on ? music() : S.music;
        if (M) { try { M.set(S.musicOpt); if (S.musicOpt.on && S.state === 'card' && S.cd && !(S.view && S.view.done)) M.start(S.cd.endAt); } catch (e) { /* silent */ } }
        return null;
      }
      return null;
    }
    if (m.t === 'mask-event' && m.e) { event(m.e); return null; }
    if (m.t === 'mask-audio') { audio(m.f); return null; }
    return null;
  }
  function hook() {
    const Boot = root.VTBoot; if (!Boot) return false;
    const prev = Boot.onAny;
    Boot.onAny = (m) => {
      let r = null; try { r = route(m); } catch (e) { S.error = String(e && e.message || e).slice(0, 160); }
      if(r==='skip')return;
      const out = typeof prev === 'function' ? prev(m) : undefined;
      // the Mask's page did not take the countdown (no Mask made yet, the kill switch, ...): it runs here, over the Mask
      if (r === 'mask' && !spCard()) { try { start({ seconds: m.seconds, minutes: m.minutes, music: m.music, from: 'mask-refused' }); } catch (e) { /* the next press */ } }
      else if (r === 'mask') { try { const d = SPg().debug; if (d) d.drawAt = performance.now(); } catch (e) { /* its own */ } }
      return out;
    };
    return true;
  }
  hook();
  try { const L0 = root.VTBoot && root.VTBoot.latest ? root.VTBoot.latest('avatar') : null; if (L0) S.A = avatarOf(L0); } catch (e) { /* the next avatar message */ }

  root.VTShowAny = {
    start, stop, event, audio, takeOver, tick, host,
    /** the card is up: gifts and taps charge the wires, nothing is thrown at the face behind it (js/mask-page.js asks) */
    holds: () => S.state === 'card',
    /** the card as the desk monitor's top layer, so the host sees the countdown viewers see */
    layer: () => S.state !== 'off' && S.el && S.el.style.display !== 'none' ? { canvas: S.el, mirror: false } : null,
    status() {
      const v = S.view, up = S.state === 'card';
      return { state: up ? 'card' : S.state === 'reveal' ? 'reveal' : 'off', any: true, running: S.tf.running, queued: false, left: v && up ? Math.ceil(v.remaining) : 0, rest: v && up ? Math.round(v.remaining * 1000) / 1000 : 0, meter: v ? Math.round(v.meter * 100) / 100 : 0, taps: v ? v.taps : S.cd ? S.cd.state.taps : 0, gifts: v ? v.gifts : S.cd ? S.cd.state.gifts : 0,
        beat: !!S.beat, host: S.host ? S.host.kind + ':' + S.host.id : '', live: up && liveNow(now()), from: S.from, call: callNow(), opened: S.opened, land: S.land, endAt: S.cd ? S.cd.endAt : null, music: S.music ? S.music.status() : null, error: S.error };
    },
    debug: S,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
