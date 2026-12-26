// 3D WORLDS, THE INPUT BUS (js/v9/worlds3d/README.md): everything a real-time 3D world is told once a frame, as ONE
// object `a`. Pure UMD: no DOM, no drawing, no clock of its own, no sound of its own, no network (tests/v9-world3d.test.js
// runs it in Node). The host (js/v9/world3d-host.js) owns one bus and gives its `a` to world.update(dt, a).
//
//   const bus = VTWorld3DBus.create();
//   bus.message(m)            a page message as js/mask-page.js gets it: { t: 'mask-event', e } (gifts, comments, likes
//                             from LIVE Link's relay), { t: 'v8-hands', hands, w, h } (the hand model), { t: 'mask-audio', b }
//                             (the spectrum's 32 bands, when the app sends them). Anything else is ignored.
//   bus.event(e)              one viewer event, already cleaned (js/mask-wire.js cleanEvent)
//   bus.face(bs, mat)         his face this moment: MediaPipe's 52 scores and its 4x4 matrix (null = no face)
//   bus.hands(list, aspect)   the hand model's raw result
//   bus.push(ev)              an event straight into a.events (the test panel)
//   bus.handsDirect(list, ev) his hands as the worlds get them, without the hand model (the test panel)
//   bus.bands(arr32)          the spectrum's 32 bands, 0..1 (the tools)
//   bus.maskVisible(bool)     whether the Mask is in front of the world (a.maskVisible; true when the page never says)
//   bus.force(phase | null)   hold a.phase at this value (the test panel); 'drop' also fires a.drop once
//   const a = bus.frame(t, e, hit, look)      once a drawn frame. t = the Mask's clock (s); e = mask/v9/worlds.js's env
//                             ({ bass, mid, high, level, beat, kick: Float32Array(16) = age, strength x 8 }); hit = the
//                             big hit's strength this frame; look = the lens drift [x, y] (optional)
//
// THE MUSIC is read with the detector the Dec 9 worlds already use (mask/v9/worlds-dec9.js SHOW: the energy against the
// song's own full, the build, the drop, the sections, the kicks): there is no second analyser. On top of it, here:
// the tempo (from the kicks), a.phase and a.fft.
//
// a.phase: 'intro' | 'build' | 'silence' | 'drop' | 'breakdown' | 'outro'
//   intro      the song has not been full yet
//   build      a riser: the bass is away and the top end climbs (a.riser 0..1 says how far)
//   silence    the beat of silence before a drop: the level falls away inside a build
//   drop       the music is FULL (a.drop is true on the ONE frame it lands; the phase stays while the song stays full)
//   breakdown  the song exhales after a full part
//   outro      it has been low for a long time and is going away (or it stopped)
// No output is ever NaN; a missing sound is a calm default; a clock that jumps is not music.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTWorld3DBus = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const part = (dt, tau) => (tau > 0 ? 1 - Math.exp(-dt / tau) : 1);
  const PHASES = ['intro', 'build', 'silence', 'drop', 'breakdown', 'outro'];
  const NB = 32, NONE = Object.freeze([]);
  const JAW = 25, BLINK_L = 9, BLINK_R = 10, SMILE_L = 44, SMILE_R = 45;      // js/mask-wire.js BS_NAMES
  const YAW_FULL = 0.61, PITCH_FULL = 0.44;                                      // rad: a.face.yaw / pitch are -1..1 at 35 / 25 degrees

  function showOf() {
    if (root.VTWorldsDec9 && root.VTWorldsDec9.SHOW) return root.VTWorldsDec9.SHOW;
    if (typeof require === 'function') { try { return require('../../mask/v9/worlds-dec9.js').SHOW; } catch (e) { /* the page loads it */ } }
    return null;
  }

  /** the phase of the song, from the SHOW state and the frame's sound */
  function createPhase() {
    const P = { phase: 'intro', since: 0, t: -1, full: 0, low: 0, lvF: 0.45, lvS: 0.45, hiF: 0.2, hiS: 0.2, quiet: 0, gap: 0, flat: 0, riser: 0, hadFull: false, hardAt: -1e9, forced: null, fire: false };
    const go = (p, t) => { if (P.phase !== p) { P.phase = p; P.since = t; if (p === 'drop') P.low = 0; else P.full = 0; } };      // (what led here is spent: no flapping back)
    return {
      state: P,
      force(p) { P.forced = PHASES.includes(p) ? p : null; if (P.forced === 'drop') P.fire = true; },
      /** -> true when the phase machine itself calls a drop this frame (the kick that ends the silence) */
      step(t, e, st, dropNow, kickAge, kickStr) {
        let dt = P.t < 0 ? 0 : t - P.t; P.t = t; if (!(dt > 0) || dt > 0.5) dt = 0;
        const level = num(e.level, 0), bass = num(e.bass, 0), high = num(e.high, 0), rel = num(st.rel, 0), thin = bass < 0.45 * num(st.bassHi, 0.2);
        P.lvF += (level - P.lvF) * part(dt, 0.07); P.lvS += (level - P.lvS) * part(dt, 2.5);
        P.hiF += (high - P.hiF) * part(dt, 0.4); P.hiS += (high - P.hiS) * part(dt, 3);
        const rising = clamp((P.hiF - P.hiS) / 0.12, 0, 1) * (thin ? 1 : 0.4), want = Math.max(num(st.build, 0), rising);
        P.riser += (want - P.riser) * part(dt, want > P.riser ? 0.35 : 0.2);
        P.full = rel > 0.72 && !thin ? Math.min(8, P.full + dt) : Math.max(0, P.full - dt * 3);
        P.low = rel < 0.55 || thin ? P.low + dt : Math.max(0, P.low - dt * 3);
        P.quiet = level < 0.06 ? P.quiet + dt : 0;
        P.gap = P.lvF < 0.45 * P.lvS && kickAge > 0.22 ? P.gap + dt : 0;
        P.flat = P.riser < 0.15 ? P.flat + dt : 0;
        let hard = false;
        if (P.forced) { go(P.forced, t); const f = P.fire; P.fire = false; if (P.forced === 'drop') P.hadFull = true; return f; }
        const inFor = t - P.since;
        if (dropNow) { go('drop', t); P.hadFull = true; P.full = Math.max(P.full, 1); P.low = 0; }
        else if (P.quiet > 2.5) { go(P.hadFull ? 'outro' : 'intro', t); if (P.quiet > 6) P.hadFull = false; }
        else if (P.phase === 'intro') { if (P.full > 6) { go('drop', t); P.hadFull = true; } else if (P.riser > 0.45 && inFor > 2) go('build', t); }
        else if (P.phase === 'drop') { if (P.low > 1.2) go(P.riser > 0.45 ? 'build' : 'breakdown', t); }
        else if (P.phase === 'breakdown') { if (P.riser > 0.45) go('build', t); else if (P.full > 2.5) go('drop', t); else if (P.low > 16 && P.lvS < 0.25) go('outro', t); }
        else if (P.phase === 'build') { if (P.gap > 0.1) go('silence', t); else if (P.full > 1.5) { go('drop', t); P.hadFull = true; } else if (P.flat > 3) go(P.hadFull ? 'breakdown' : 'intro', t); }
        else if (P.phase === 'silence') {
          if ((kickAge < 0.06 && kickStr > 0.4 && inFor > 0.08) || (P.lvF > 0.8 * P.lvS && P.lvF > 0.2 && inFor > 0.15)) { go('drop', t); P.hadFull = true; P.low = 0; if (t - P.hardAt > 6) { hard = true; P.hardAt = t; } }
          else if (inFor > 3) go('breakdown', t);
        }
        else if (P.phase === 'outro') { if (P.full > 1) go('drop', t); else if (P.riser > 0.45 && P.quiet === 0) go('build', t); }
        return hard;
      },
    };
  }

  function create() {
    const SHOW = showOf();
    const st = SHOW ? SHOW.make() : { rel: 0, build: 0, bassHi: 0.2, dropAt: -1e9, kickAt: -1e9, beatN: 0, sect: 0, travel: 0, t: -1 };
    const ph = createPhase(), fft = new Float32Array(NB), raw = new Float32Array(NB);
    let rawAt = -1e9, rawTop = 0.3, lastT = -1, lastDropAt = -1e9, lastBeatN = 0, period = 0.5, bpmOk = false, queue = [];
    const ivals = [];
    const F = { bs: null, mat: null, at: -1e9, seen: false }, H = { list: null, aspect: 0.5625, at: -1e9, g: null, fresh: false, direct: null, directAt: -1e9, directEv: [] };
    const face = { on: false, yaw: 0, pitch: 0, roll: 0, mouth: 0, blink: 0, smile: 0, yawRad: 0, pitchRad: 0 };
    const hands = { on: false, list: NONE, events: NONE };
    const a = { t: 0, kick: 0, bass: 0, mids: 0, highs: 0, energy: 0, beat: 0, bar: 0, drop: false, bpm: 120,
      phase: 'intro', phaseT: 0, riser: 0, fft, face, hands, events: NONE,
      level: 0, hit: 0, kickAge: 99, dropAge: 99, build: 0, section: 0, beatN: 0, travel: 0, look: [0, 0], maskVisible: true };
    let songAt = -Infinity, receivedAt;
    // The simulation clock can be parked for minutes between worlds. The
    // caller also supplies monotonic milliseconds for venue-specific expiry.
    let giftAt, spectrumAt;
    let wall = 0;      // a clock of frames for what arrives between frames (the page's messages carry no time of the Mask's)

    function event(e, receivedMs) {
      if (!e || typeof e !== 'object' || typeof e.type !== 'string') return;
      const name = typeof e.name === 'string' ? e.name.slice(0, 40) : '';
      let out = null;
      if (e.type === 'gift') out = { type: 'gift', name, kind: typeof e.gift === 'string' && e.gift ? e.gift.slice(0, 40) : 'gift', coins: num(e.coins, 0), count: num(e.count, 1) };
      else if (e.type === 'comment') {
        // a chat command ("!warp", "!color red") or a short answer (a vote: the WHOLE comment, as js/v8/votes.js reads one). No other comment text is kept or passed on.
        const s = typeof e.text === 'string' ? e.text.normalize('NFKC').trim() : '';
        if (s[0] === '!' && s.length > 1) { const w = s.slice(1).trim().split(/\s+/); out = { type: 'cmd', cmd: w[0].toLowerCase().slice(0, 24), arg: w.slice(1).join(' ').slice(0, 40), name }; }
        else { const v = s.replace(/[️⃣]/g, '').replace(/^#+/, '').replace(/[.!?]+$/, '').trim().toLowerCase(); if (v && v.length <= 12 && !/\s/.test(v)) out = { type: 'vote', choice: v, name }; }
      }
      else if (e.type === 'like') out = { type: 'like', name, count: num(e.count, 1) };
      else if (e.type === 'follow' || e.type === 'share') out = { type: e.type, name };
      else if (e.type === 'vote') out = { type: 'vote', choice: String(e.choice == null ? '' : e.choice).toLowerCase().slice(0, 12), name };
      else if (e.type === 'cmd') out = { type: 'cmd', cmd: String(e.cmd || '').toLowerCase().slice(0, 24), arg: String(e.arg || '').slice(0, 40), name };
      if (out?.type==='gift')giftAt=receivedMs;
      if (out) push(out);
    }
    function push(ev) { if (ev && typeof ev === 'object' && typeof ev.type === 'string') { if (queue.length >= 32) queue.shift(); queue.push(ev); } }
    function message(m, receivedMs) {
      if (!m || typeof m !== 'object') return;
      if (m.t==='mask-audio') {
        // OBS keeps sending packets at zero. A connected source alone does
        // not mean there is music. Do not turn a held effect into a song.
        const active=!m.own&&(m.s==='pc'||m.s==='obs')&&Array.isArray(m.f)&&
          Number.isFinite(m.f[6])&&m.f[6]>.016;
        songAt=active?wall:-Infinity;
        receivedAt=active?receivedMs:undefined;
        if(m.own){rawAt=spectrumAt=-Infinity;return;}
      }
      if (m.t === 'mask-event') event(m.e,receivedMs);
      else if (m.t === 'v8-hands') { if (Array.isArray(m.hands)) setHands(m.hands.slice(0, 2), m.w && m.h ? m.w / m.h : 0.5625); }
      else if (m.t === 'mask-audio' && Array.isArray(m.b) && m.b.length === NB) { for (let i = 0; i < NB; i++) raw[i] = clamp(num(Number(m.b[i]), 0) / 99, 0, 1); rawAt = wall; spectrumAt=receivedMs; }
      else if (m.t==='mask-audio')spectrumAt=-Infinity;
    }
    function setFace(bs, mat) { F.bs = bs || null; F.mat = mat || null; F.at = wall; F.seen = !!(bs || mat); }
    function setHands(list, aspect) { H.list = list; H.aspect = num(aspect, 0.5625); H.at = wall; H.fresh = true; }
    /** the spectrum's bands handed over directly (the tools): 32 numbers 0..1 */
    function bands(arr) { if (arr && arr.length === NB) { for (let i = 0; i < NB; i++) raw[i] = clamp(num(Number(arr[i]), 0), 0, 1); rawAt = wall; } }

    function frame(t, e, hit, look, venueMs) {
      t = num(t, 0); e = e || {}; if (!e.kick) e = Object.assign({ kick: new Float32Array(16).fill(99) }, e);
      let dt = lastT < 0 ? 0 : t - lastT; lastT = t; if (!(dt > 0) || dt > 0.5) dt = 0;
      wall += dt > 0 ? dt : 1 / 60;
      if (SHOW) SHOW.step(st, t, e, num(hit, 0));
      if (typeof root.__dec9DropT === 'number' && t >= root.__dec9DropT) { root.__dec9DropT = null; st.dropAt = t; st.sect++; }      // (the render tools: a drop where the preview wants it)
      // the kicks: the newest one's age and strength; the pulse; the tempo from the gaps between them
      let age = 99, str = 0, pulse = 0;
      for (let i = 0; i < 8; i++) { const ag = num(e.kick[i * 2], 99), s = num(e.kick[i * 2 + 1], 0); if (ag < age) { age = ag; str = s; } pulse = Math.max(pulse, s * Math.exp(-ag * 7)); }
      if (st.beatN !== lastBeatN) {
        lastBeatN = st.beatN; const at = t - age, prev = ivals.last;
        if (prev !== undefined) { let iv = at - prev; if (iv > 0.2 && iv < 2.5) { while (iv < 0.333) iv *= 2; while (iv > 0.75) iv /= 2; ivals.push(iv); if (ivals.length > 9) ivals.shift(); if (ivals.length >= 3) { const s = ivals.slice().sort((x, y) => x - y); period = s[s.length >> 1]; bpmOk = true; } } }
        ivals.last = at;
      }
      let dropNow = st.dropAt !== lastDropAt && st.dropAt > -1e8;
      const hard = ph.step(t, e, st, dropNow, age, str), P = ph.state;
      if (hard && !dropNow) { st.dropAt = t; st.sect++; dropNow = true; }
      lastDropAt = st.dropAt;
      a.music=wall-songAt<.45&&(venueMs===undefined||receivedAt===undefined||
        (venueMs>=receivedAt&&venueMs-receivedAt<450));
      a.t = t; a.kick = clamp(pulse, 0, 1); a.bass = clamp(num(e.bass, 0.25), 0, 1); a.mids = clamp(num(e.mid, 0.3), 0, 1); a.highs = clamp(num(e.high, 0.2), 0, 1);
      a.level = clamp(num(e.level, 0.45), 0, 1); a.energy = clamp(num(st.rel, 0), 0, 1); a.hit = clamp(num(hit, 0), 0, 1);
      a.kickAge = Math.min(99, age); a.beat = clamp(age / period, 0, 1); a.beatN = st.beatN; a.bar = Math.floor(st.beatN / 4); a.bpm = bpmOk ? Math.round(60 / period) : 120;
      a.drop = dropNow; a.dropAge = clamp(t - st.dropAt, 0, 99); a.build = clamp(num(st.build, 0), 0, 1); a.section = st.sect; a.travel = num(st.travel, 0);
      a.phase = P.phase; a.phaseT = Math.max(0, t - P.since); a.riser = clamp(P.riser, 0, 1);
      a.look[0] = clamp(num(look && look[0], 0), -1, 1); a.look[1] = clamp(num(look && look[1], 0), -1, 1);
      // the spectrum: the app's 32 bands when they are fresh; otherwise drawn from the three bands (so a world always has 32)
      const live = wall - rawAt < 0.5 && (venueMs===undefined||spectrumAt===undefined||venueMs-spectrumAt<500);
      if (live) { let top = 0; for (let i = 0; i < NB; i++) top = Math.max(top, raw[i]); rawTop = Math.max(rawTop * Math.exp(-dt / 8), top, 0.15); }
      for (let i = 0; i < NB; i++) {
        let v;
        if (live) v = clamp(raw[i] / rawTop, 0, 1);
        else { const x = i / (NB - 1), wB = clamp(1 - x / 0.3, 0, 1), wH = clamp((x - 0.6) / 0.4, 0, 1), wM = Math.max(0, 1 - wB - wH); const n = 0.5 + 0.5 * Math.sin(t * (5 + i * 0.83) + i * 2.4) * Math.sin(t * 1.7 + i * 0.9); v = clamp((a.bass * wB * (0.55 + 0.6 * a.kick) + a.mids * wM + a.highs * wH) * (0.55 + 0.45 * n), 0, 1); }
        fft[i] += (v - fft[i]) * (dt > 0 ? part(dt, v > fft[i] ? 0.03 : 0.22) : 1);
      }
      // his face: eased a little; no face for a second = it rests
      const fOn = F.seen && wall - F.at < 1, k = dt > 0 ? part(dt, 0.07) : 1;
      let yaw = 0, pitch = 0, roll = 0, mouth = 0, blink = 0, smile = 0;
      if (fOn) {
        const m = F.mat, b = F.bs;
        if (m && m.length >= 16) { yaw = num(Math.atan2(m[8], m[10]), 0); pitch = num(Math.asin(clamp(-m[9], -1, 1)), 0); roll = num(Math.atan2(m[1], m[5]), 0); }
        if (b && b.length > SMILE_R) { mouth = clamp(num(b[JAW], 0) / 0.6, 0, 1); blink = clamp(Math.max(num(b[BLINK_L], 0), num(b[BLINK_R], 0)), 0, 1); smile = clamp((num(b[SMILE_L], 0) + num(b[SMILE_R], 0)) / 2, 0, 1); }
      }
      face.on = fOn; face.yawRad += (yaw - face.yawRad) * k; face.pitchRad += (pitch - face.pitchRad) * k; face.roll += (roll - face.roll) * k;
      face.yaw = clamp(face.yawRad / YAW_FULL, -1, 1); face.pitch = clamp(face.pitchRad / PITCH_FULL, -1, 1);
      face.mouth += (mouth - face.mouth) * k; face.smile += (smile - face.smile) * k; face.blink = blink;
      // his hands: the page's own gesture reader (js/v9/hand-gestures.js), stepped only while the hand model sends
      const hOn = !!H.list && wall - H.at < 0.6, HG = root.VTHandGestures;
      hands.on = false; hands.list = NONE; hands.events = NONE;
      if (H.direct && wall - H.directAt < 0.6) { hands.list = H.direct; hands.on = H.direct.length > 0; hands.events = H.directEv.length ? H.directEv : NONE; H.directEv = []; }
      else if (hOn && HG && typeof HG.create === 'function') {
        try {
          if (!H.g) H.g = HG.create();
          const s = H.g.step(t, H.fresh ? H.list : H.list, { aspect: H.aspect }); H.fresh = false;
          if (s && Array.isArray(s.hands)) { hands.list = s.hands.filter((h) => h && h.on).map((h) => ({ side: h.side, x: num(h.x, 0), y: num(h.y, 0), size: num(h.size, 0), pose: h.pose || 'relaxed', k: num(h.k, 1), push: num(h.push, 0) })); hands.on = hands.list.length > 0; hands.events = Array.isArray(s.events) && s.events.length ? s.events.slice() : NONE; }
        } catch (err) { hands.on = false; }
      }
      // The venue draws one accent for simultaneous gifts. Do not re-run a
      // historical accent after coming back from a different background.
      if(queue.length&&venueMs!==undefined&&venueMs-giftAt>1500)queue=queue.filter(e=>e.type!=='gift');
      a.events = queue.length ? queue : NONE; if (queue.length) queue = [];
      return a;
    }
    /** the test panel: his hands as the worlds get them, without the hand model: [{ side, x, y, size, pose }], and gesture events */
    function handsDirect(list, events) { H.direct = Array.isArray(list) ? list.map((h) => ({ side: h.side || 1, x: num(h.x, 0.5), y: num(h.y, 0.5), size: num(h.size, 0.2), pose: h.pose || 'open', k: 1, push: 0 })) : null; H.directAt = wall; H.directEv = Array.isArray(events) ? events.slice() : []; }
    /** DEC 9 INT r2: the page says whether the Mask is in front (false: the face-hide button is on, the Visualizer has no face, the opener has not yet brought the Mask in). a.maskVisible; true when nobody says */
    function maskVisible(v) { a.maskVisible = v !== false; }
    return { message, event, push, face: setFace, hands: setHands, handsDirect, bands, maskVisible, frame, force: (p) => ph.force(p), a, show: st, phase: ph };
  }
  return { create, createPhase, PHASES, BANDS: NB };
});
