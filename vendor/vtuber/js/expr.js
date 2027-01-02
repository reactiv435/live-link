// V5: the mouth that follows his SPEECH, and expressions that SNAP.
// Pure logic (no DOM, no Babylon): shared by avatar.html (through FaceAnimator in js/face-map.js) and the tests.
//
//   const v5 = VTExpr.create(hero)             one per FaceAnimator: `anim.v5 = v5` switches all of this on
//   v5.push(face, now)                         every perf.face (tracking/lib/face-signal.js), null = no face
//   v5.mic(level, bands, now)                  every `mic` message (bands = the four band levels of js/voice.js, or undefined)
//   v5.apply(aim, anim, now, dt, tracked)      called by FaceAnimator.update on the parameters it aims at, before the springs
//   v5.state()                                 { expr, weights, voice, gate, counts } for the page's debug and the tools
//
// 1. THE MOUTH. His jaw hardly moves when he talks (jawOpen: median 0.03-0.06, 90 % under 0.25 on his show footage), so
//    the camera alone gives a mouth that sits nearly shut. His voice gives the timing (no camera delay) and the vowel
//    (open "ah", wide "ee", round "oo", teeth together "s"). The camera is the witness: the voice moves the mouth only
//    while the camera sees his lips move (`gate`), so music or another voice on the microphone never flaps a shut mouth.
// 2. SNAPPING. A classifier over the calibrated blendshape scores (+ the voice) names the expression he is close to.
//    Each has a score, an ENTER level, an EXIT level under it (hysteresis), a dwell before it starts and a minimum
//    hold. While one is on, its authored, exaggerated face (SNAP[hero][name]) is laid over the live face; his gaze,
//    blinks, head and talking mouth stay live. No expression = the live face, untouched: neutral stays neutral.
(function (root, factory) {
  const Voice = (typeof module === 'object' && module && module.exports) ? require('./voice.js') : root.VTVoice;
  const api = factory(Voice);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTExpr = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (Voice) {
  'use strict';
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const num = (v) => (Number.isFinite(v) ? v : 0);

  // ------------------------------------------------------------------ the classifier
  /**
   * Per expression: enter / exit = levels of its score, dwellMs = how long the score must stay over `enter` before
   * the face snaps, holdMs = the least time it stays, rank = who wins when two are on (higher wins).
   * The levels were set on his own footage (calibrated scores; review/V5-NOTES.md has the table): e.g. his smile
   * score is under 0.03 in 90 % of plain talk and 0.65 at the median of a laugh; his brows-down score is under 0.44 in
   * 90 % of talk and 0.80 at the median of his stern face; he raises his brows to 0.5-0.7 in ordinary talk, so
   * "surprise" needs more than that and has to last.
   */
  const RULES = {
    wink: { enter: 0.6, exit: 0.35, dwellMs: 180, holdMs: 380, rank: 10 },                   // fix round: was 110 (one-eyed blinks while he talks read as winks)
    laugh: { enter: 0.6, exit: 0.3, dwellMs: 90, holdMs: 1600, underMs: 500, rank: 9 },      // fix round B5: was 1000 / 260 (a long laugh flickered)
    grin: { enter: 0.6, exit: 0.32, dwellMs: 130, holdMs: 800, underMs: 260, rank: 8 },
    smirk: { enter: 0.6, exit: 0.35, dwellMs: 200, holdMs: 600, rank: 7 },
    smile: { enter: 0.55, exit: 0.28, dwellMs: 110, holdMs: 700, underMs: 380, rank: 6 },
    shocked: { enter: 0.6, exit: 0.35, dwellMs: 170, holdMs: 600, rank: 5 },
    surprise: { enter: 0.6, exit: 0.35, dwellMs: 230, holdMs: 550, rank: 4 },
    angry: { enter: 0.6, exit: 0.35, dwellMs: 280, holdMs: 650, underMs: 300, rank: 3 },
    sad: { enter: 0.6, exit: 0.35, dwellMs: 300, holdMs: 700, rank: 2 },
    brow: { enter: 0.6, exit: 0.35, dwellMs: 240, holdMs: 500, underMs: 200, rank: 2.5 },     // one raised brow ("really?")
    squint: { enter: 0.6, exit: 0.35, dwellMs: 320, holdMs: 600, rank: 1 },
    tongue: { enter: 0.6, exit: 0.35, dwellMs: 150, holdMs: 500, rank: 11 },
  };
  const NAMES = Object.keys(RULES);
  // A feeling that is far over its level needs less proof: it waits this share of its dwell (never under two readings).
  const SURE = { at: 0.92, share: 0.55, names: { smile: 1, grin: 1, surprise: 1, shocked: 1, angry: 1, sad: 1, brow: 1 } };
  // A resting face is the host's own face: what the brows, lids and lip corners do while nothing is going on is learned and
  // taken off before sad, angry, one brow, smirk, squint and wink are read (one host was drawn crying all show).
  //   up / fall / even  how slowly a new rest is believed (ms); `on` = the same while a feeling is being shown, so a false
  //                     one ends by itself and a real one lasts;
  //   calm              nothing is learned in a smile, an open mouth, raised brows, a blink or a far turn, nor this long after
  //                     (a laugh wiped the rest, and the resting face that came back counted as a new sadness);
  //   news, newsMs      a rise this big is something happening: only when it has lasted is it learned (raised brows: browsMs);
  //   room              the least room above a rest that is counted as the whole feeling (noise near the top is not a feeling).
  const RIDE = { keep: 0.96, up: 2200, fall: 7000, even: 4000, on: 15000, calm: 500, room: 0.35, brows: 0.35, news: 0.18, newsMs: 700, browsMs: 2500, goneMs: 2900 };
  const RIDE_UP = ['frown', 'browIn', 'tilt', 'browDn', 'pinch', 'squint', 'browUp'], RIDE_EVEN = ['brow1', 'lop', 'lids'];
  const above = (v, rest) => { const r = RIDE.keep * clamp(num(rest), 0, 1); return (v - r) / Math.max(RIDE.room, 1 - r); };
  const EASE = { inMs: 70, outMs: 190 };
  // Fix round B5: the smile family (smile, big grin, laugh) is one feeling. A long laugh crossed its three levels 31
  // times in 26 s (eyes shut, open, shut). The latch:
  //   - while he still smiles, a laugh stays on until its own score has been away for `laughLatchMs` (not 0.5 s);
  //   - after a laugh the only step down is to the smile: no big grin for `afterLaughMs`;
  //   - a smirk (one corner up) cannot start within `smirkAfterMs` of any of the three: half way out of a laugh one
  //     corner always leads;
  //   - a face that has just gone is kept `stepDownMs` before a lower one may show (it often comes straight back),
  //     and inside the family a step DOWN waits until the face has been shown `familyMinMs`.
  // Surprise from a brow JUMP (he raises his brows for emphasis while he talks): after one ends, no new one for
  // `jumpRestMs`, and it is drawn milder than a real, wide-eyed surprise (SOFT_SURPRISE).
  const LATCH = { laughLatchMs: 1500, afterLaughMs: 1500, smirkAfterMs: 1200, stepDownMs: 250, familyMinMs: 1100, jumpRestMs: 1500 };
  const FAMILY = ['smile', 'grin', 'laugh'];
  // V7 (the next refinement, each from a moment on his footage that read wrong ON THE MODEL; review/V7-TRACKING-NOTES.md):
  //   - smileOpenDwellMs: a smile score that comes with a wide-open jaw is usually a syllable ("ah", "ee" pull the corners
  //     for 150 ms): it must last this long before the smile snaps (a real open smile lasts; a laugh has its own rule).
  //     Not within smileRecentMs of a smile, grin or laugh: there an open smile is the same feeling coming back;
  //   - (tried and dropped: no surprise while he looks down / with lowered lids. He nods into his real brow raises, so
  //     that rule took 5 of his 10 real surprises with the one false one. The switch is left in at "off": surDownCut 0.)
  //   - a shocked "O" ends when his jaw has been shut for shockedShutMs (it was held 0.6 - 0.9 s over a closed mouth);
  //   - an angry face that is ON stays on while he looks down or aside (those only block a START): it dropped out for
  //     0.4 s at every glance; and it needs angryUnderMs under its level to go.
  // avatar.html?expr7=0 (or VTExpr.create(hero, { v7: false })) = the rules and faces of round 5.
  const V7 = { smileOpenJaw: 0.55, smileOpenDwellMs: 280, smileRecentMs: 2500, surDownCut: 0, shockedShutJaw: 0.35, shockedShutMs: 150, shockedMinMs: 280, angryUnderMs: 650 };

  /** The measurements the scores are made of, from one perf.face. */
  function features(f, voice) {
    const bs = f.bs || {}, lm = f.lm || {}, b = (k) => num(bs[k]), l = (k) => num(lm[k]);
    const smL = b('mouthSmileLeft'), smR = b('mouthSmileRight');
    const blink = Array.isArray(f.blink) ? [num(f.blink[0]), num(f.blink[1])] : [b('eyeBlinkLeft'), b('eyeBlinkRight')];
    const eyeL = Number.isFinite(lm.eyeOpenL) ? lm.eyeOpenL : 1, eyeR = Number.isFinite(lm.eyeOpenR) ? lm.eyeOpenR : 1;
    return {
      smL, smR, sm: (smL + smR) / 2,
      jaw: Math.max(b('jawOpen'), 0.9 * l('mouthOpen')),
      // a nod stretches the measured brow height (0.85 with no raise at all): it counts only as far as the brow scores agree
      browUp: clamp(Math.max(Math.min((l('browL') + l('browR')) / 2, 0.12 + (0.6 * (b('browOuterUpLeft') + b('browOuterUpRight')) / 2 + 0.5 * b('browInnerUp'))), 0.6 * (b('browOuterUpLeft') + b('browOuterUpRight')) / 2 + 0.5 * b('browInnerUp')), 0, 1.3),
      browIn: b('browInnerUp'), browDn: (b('browDownLeft') + b('browDownRight')) / 2, pinch: l('browPinch'),
      tilt: (l('browTiltL') + l('browTiltR')) / 2,
      frown: Math.max((b('mouthFrownLeft') + b('mouthFrownRight')) / 2, -(l('cornerL') + l('cornerR')) / 2),
      eye: (eyeL + eyeR) / 2, squint: (b('eyeSquintLeft') + b('eyeSquintRight')) / 2,
      blinkL: blink[0], blinkR: blink[1],
      pucker: Math.max(b('mouthPucker'), b('mouthFunnel')), wide: l('mouthWide'),
      tongue: b('tongueOut'), brow1: l('browL') - l('browR'), browLo: Math.min(l('browL'), l('browR')), press: (b('mouthPressLeft') + b('mouthPressRight')) / 2,
      yaw: Math.abs(num((f.rot || [0])[0])),
      aside: Math.max(sstep(0.45, 0.7, Math.abs(num((f.gaze || [0])[0]))), sstep(14, 24, Math.abs(num((f.rot || [0])[0])))),   // a look to the side (the chat): lowered brows there are not anger
      down: Math.max(sstep(8, 16, -num((f.rot || [0, 0])[1])), sstep(0.35, 0.6, -num((f.gaze || [0, 0])[1]))),   // looking down (at his hands, his desk): the brow scores drop with it
      loud: voice && voice.on ? voice.loud : 0,
    };
  }
  /** The score of every expression (0..1) for those measurements. */
  function scores(m, out, v7) {
    const s = out || {}, own = m.own || {};
    const noSmile = 1 - sstep(0.15, 0.32, m.sm - 0.5 * Math.abs(num(own.lop))), shut = 1 - sstep(0.2, 0.42, m.jaw);
    // a laugh = a big smile with the jaw dropped, or with the eyes squeezed while the mouth is open (smiling talk is a smile)
    s.laugh = sstep(0.48, 0.7, m.sm) * Math.max(sstep(0.4, 0.6, m.jaw), sstep(0.55, 0.75, m.squint) * sstep(0.15, 0.3, m.jaw));
    s.grin = sstep(0.6, 0.85, m.sm) * (1 - sstep(0.3, 0.5, m.jaw));
    s.smile = sstep(0.28, 0.5, m.sm);
    const hi = Math.max(m.smL, m.smR), lo = Math.min(m.smL, m.smR);
    s.smirk = sstep(0.32, 0.52, hi) * sstep(0.22, 0.38, Math.min(hi - lo, Math.abs(m.smL - m.smR - num(own.lop)))) * (1 - sstep(0.22, 0.4, lo)) * shut;
    s.shocked = sstep(0.55, 0.8, m.jaw) * sstep(0.4, 0.7, m.browUp) * noSmile;
    // brows far up, or brows that JUMP up against where they have been riding (he talks with raised brows for whole
    // stretches: only the jump is a surprise)
    const dn = above(m.browDn, own.browDn), pin = above(m.pinch, own.pinch);
    let surOk = noSmile * (1 - sstep(0.3, 0.5, dn));
    if (v7 && V7.surDownCut > 0) surOk *= 1 - V7.surDownCut * num(m.down);
    m.surFar = sstep(0.78, 0.98, above(m.browUp, Math.max(0, num(own.browUp) - RIDE.brows))) * surOk;                                             // brows far up: the full surprise
    m.surJump = m.noJump ? 0 : sstep(0.25, 0.42, m.browUp - num(m.browBase)) * sstep(0.55, 0.75, m.browUp) * surOk;   // a jump: the milder one
    s.surprise = Math.max(m.surFar, m.surJump);
    if (m.noSmirk) s.smirk = 0;
    // brows pulled together as well as down are proof enough at a lower level (a medium frown never counted before)
    const sure = sstep(0.28, 0.5, pin), angryFace = sstep(0.55 - 0.1 * sure, 0.78 - 0.13 * sure, dn) * sstep(0.25, 0.5, pin + 0.5 * dn) * noSmile * (1 - sstep(0.3, 0.6, m.browUp));
    s.angry = angryFace * (1 - num(m.down)) * (1 - 0.6 * num(m.aside));
    m.angryStay = v7 ? angryFace : s.angry;        // V7: what keeps an angry face that is already on
    // a mouth that always reads down says nothing: then the brows alone decide
    const lift = above(m.browIn, own.browIn), worry = Math.max(lift, Math.min(above(m.tilt, own.tilt), lift + 0.2)), low = sstep(0.55, 0.8, num(own.frown)) * sstep(0.5, 0.75, m.frown) * (own.age == null ? 1 : sstep(4000, 6000, own.age));      // (a rest learned for only a few seconds is not sure enough for this)
    s.sad = Math.max(sstep(0.34, 0.54, above(m.frown, own.frown)), low) * sstep(0.32, 0.55, worry) * (1 - sstep(0.3, 0.5, dn)) * shut * noSmile;
    // one brow well over the other, the other not raised, the head facing the camera (a turn or a shadow fakes it)
    s.brow = sstep(0.3, 0.46, Math.min(Math.abs(num(m.brow1)), Math.abs(num(m.brow1) - num(own.brow1)))) * (1 - sstep(0.3, 0.5, num(m.browLo))) * (1 - sstep(10, 18, m.yaw)) * noSmile * (1 - sstep(0.35, 0.55, m.jaw)) * (1 - sstep(0.45, 0.7, dn)) * (1 - sstep(0.4, 0.7, Math.max(m.blinkL, m.blinkR)));
    s.squint = sstep(0.7, 0.86, above(m.squint, own.squint)) * sstep(1.02, 0.86, m.eye) * (1 - sstep(0.5, 0.7, m.browDn)) * noSmile * (1 - sstep(0.5, 0.8, Math.max(m.blinkL, m.blinkR))) * (1 - num(m.down));     // lowered lids on a look down are not a squint
    const bh = Math.max(m.blinkL, m.blinkR), bl = Math.min(m.blinkL, m.blinkR);
    s.wink = sstep(0.62, 0.8, bh) * sstep(0.2, 0.4, Math.abs(m.blinkL - m.blinkR - num(own.lids))) * (1 - sstep(0.2, 0.4, bl)) * (1 - sstep(14, 22, m.yaw));
    s.tongue = sstep(0.35, 0.6, m.tongue);     // MediaPipe's face model gives no tongue score today (always 0): kept for a tracker that does
    return s;
  }

  class Classifier {
    constructor(rules, v7) {
      this.rules = rules || RULES; this.v7 = v7 !== false;
      this.t = {}; for (const n of NAMES) this.t[n] = { over: -1, under: -1, on: false, since: -1e9 };
      this.cur = null; this.side = 1; this.s = {}; this.m = null;
      this.soft = false; this.jumpEndAt = -1e9; this.familyAt = -1e9; this.laughEndAt = -1e9; this.laughSeenAt = -1e9; this.curSince = -1e9; this.lostAt = -1; this.now = 0;
      this.counts = Object.fromEntries(NAMES.map((n) => [n, 0])); this.ms = Object.fromEntries(NAMES.map((n) => [n, 0])); this.lastNow = null;
    }
    reset() { for (const n of NAMES) { const t = this.t[n]; t.over = t.under = -1; t.on = false; } this.cur = null; this.soft = false; this.lostAt = -1; this.jumpEndAt = this.familyAt = this.laughEndAt = this.laughSeenAt = this.curSince = -1e9; }
    /** One perf.face (or null) -> the name of the expression that is on, or null. */
    push(f, voice, now) {
      if (this.lastNow != null && this.cur) this.ms[this.cur] += clamp(now - this.lastNow, 0, 200);
      this.lastNow = now; this.now = now;
      if (!f) {       // no face: what is on runs out its hold, nothing new starts
        for (const n of NAMES) { const t = this.t[n]; t.over = -1; if (t.on && now - t.since > this.rules[n].holdMs) t.on = false; }
        return this._pick();
      }
      const m = this.m = features(f, voice);
      // where his brows have been riding lately (about 4 s; it follows a fall faster than a rise)
      const dtB = this.browAt == null ? 0 : clamp(now - this.browAt, 0, 500); this.browAt = now;
      this.browBase = this.browBase == null ? m.browUp : this.browBase + (m.browUp - this.browBase) * (1 - Math.exp(-dtB / (m.browUp < this.browBase ? 1200 : 4000)));
      m.browBase = this.browBase;
      this._rest(m, now, dtB);
      if (m.jaw < V7.shockedShutJaw) { if (this.shutAt == null) this.shutAt = now; } else this.shutAt = null;
      m.noJump = !this.t.surprise.on && now - this.jumpEndAt < LATCH.jumpRestMs;                 // a brow-jump surprise just ended
      m.noSmirk = !this.t.smirk.on && now - this.familyAt < LATCH.smirkAfterMs;                  // inside / just after a smile, grin or laugh
      const s = scores(m, this.s, this.v7);
      if (s.laugh >= this.rules.laugh.exit) this.laughSeenAt = now;
      const smiling = this.t.smile.on || this.t.grin.on || s.smile >= this.rules.smile.exit;
      for (const n of NAMES) {
        const R = this.rules[n], t = this.t[n], v = n === 'angry' && t.on ? Math.max(s[n], num(m.angryStay)) : s[n];
        const dwell = this.v7 && n === 'smile' && m.jaw > V7.smileOpenJaw && now - this.familyAt > V7.smileRecentMs ? Math.max(R.dwellMs, V7.smileOpenDwellMs) : this.v7 && SURE.names[n] && v >= SURE.at ? SURE.share * R.dwellMs : R.dwellMs;
        if (!t.on) {
          if (v >= R.enter) { if (t.over < 0) t.over = now; if (now - t.over >= dwell) { t.on = true; t.since = now; t.under = -1; if (n === 'wink') this.side = m.blinkL >= m.blinkR ? -1 : 1; if (n === 'smirk') this.side = m.smL >= m.smR ? -1 : 1; if (n === 'brow') this.side = m.brow1 >= 0 ? -1 : 1; if (n === 'surprise') this.soft = m.surFar < R.enter; } }
          else t.over = -1;
        } else if (v < R.exit) {
          if (t.under < 0) t.under = now;
          // the laugh's latch: while he still smiles, its own score must have been away for laughLatchMs
          let under = n === 'laugh' && smiling ? Math.max(R.underMs || 120, LATCH.laughLatchMs) : (R.underMs || 120);
          if (this.v7 && n === 'angry') under = Math.max(under, V7.angryUnderMs);
          // V7: a shocked "O" over a mouth he has shut is let go early
          const shut = this.v7 && n === 'shocked' && this.shutAt != null && now - this.shutAt >= V7.shockedShutMs && now - t.since >= V7.shockedMinMs;
          if (shut || (now - t.since >= R.holdMs && now - t.under >= under)) {
            t.on = false; t.over = -1;
            if (shut) this.noKeep = true;                 // his mouth is shut: the "O" goes now, whatever is under it
            if (n === 'laugh') this.laughEndAt = now;
            if (n === 'surprise' && this.soft) this.jumpEndAt = now;
          }
        } else t.under = -1;
        if (n === 'surprise' && t.on && this.soft && m.surFar >= R.enter) this.soft = false;      // it grew into the full one
        // a brow jump WITH widened lids is a real, medium surprise: drawn part of the way to the full one (only ever grows)
        if (n === 'surprise') this.wide = t.on ? Math.max(num(this.wide), sstep(0.6, 0.85, m.browUp) * sstep(1.08, 1.25, m.eye)) : 0;
      }
      if (this.t.smile.on || this.t.grin.on || this.t.laugh.on) this.familyAt = now;
      return this._pick();
    }
    /** his own resting face (RIDE) -> m.own */
    _rest(m, now, dt) {
      const r = this.rest || (this.rest = { age: 0 }), T = this.t;
      m.lop = m.smL - m.smR; m.lids = m.blinkL - m.blinkR;
      const busy = Math.min(m.smL, m.smR) > 0.2 || m.jaw > 0.45 || m.yaw > 25 || T.smile.on || T.grin.on || T.laugh.on || T.surprise.on || T.shocked.on;
      if (busy) this.busyAt = now;
      let news = 0;
      if (r.age > 0) for (const k of RIDE_UP) { const d = m[k] - num(r[k]); if (d > RIDE.brows && k === 'browUp') news = RIDE.browsMs; else if (d > RIDE.news && news < RIDE.newsMs) news = RIDE.newsMs; }
      if (!news) this.newsAt = null; else if (this.newsAt == null) this.newsAt = now;
      if (news && r.age > 600 && now - this.newsAt < news) return void (m.own = r);
      if (!(busy || now - num(this.busyAt) < RIDE.calm || Math.min(m.blinkL, m.blinkR) > 0.35)) {
        const on = T.sad.on || T.angry.on || T.brow.on || T.smirk.on || T.squint.on || T.wink.on, young = 200 + 0.8 * r.age, held = lerp(1200, RIDE.on, sstep(1000, 5000, r.age));      // the first seconds count for more
        const go = (k, v, ms) => { r[k] = k in r ? r[k] + (v - r[k]) * (1 - Math.exp(-dt / (on ? held : Math.min(ms, young)))) : v; };
        for (const k of RIDE_UP) { const v = clamp(m[k], 0, 1); go(k, v, v > num(r[k]) ? RIDE.up : RIDE.fall); }
        for (const k of RIDE_EVEN) go(k, m[k], RIDE.even);
        r.age += dt;
      }
      m.own = r;
    }
    _pick() {
      let best = null;
      const now = this.now, rank = (n) => this.rules[n].rank;
      for (const n of NAMES) if (this.t[n].on && (!best || rank(n) > rank(best))) best = n;
      // after a laugh the only step down is to the smile (never the big grin)
      if (best === 'grin' && now - this.laughEndAt < LATCH.afterLaughMs) best = this.t.smile.on ? 'smile' : (this.cur === 'laugh' || this.cur === 'smile' ? this.cur : 'smile');
      const cur = this.cur;
      if (cur && best && best !== cur && rank(best) < rank(cur)) {
        // a step DOWN to another face: the one that has just gone is kept a moment (it often comes straight back), and
        // inside the smile family it must have been shown for a while
        if (this.lostAt < 0) this.lostAt = now;
        const family = FAMILY.includes(cur) && FAMILY.includes(best);
        if (this.noKeep && cur === 'shocked') { /* V7: let go at once */ }
        else if (now - this.lostAt < LATCH.stepDownMs || (family && now - this.curSince < LATCH.familyMinMs)) best = cur;
      } else this.lostAt = -1;
      this.noKeep = false;
      // counts = how often the face CHANGED to that expression (what a viewer sees)
      if (best && best !== cur) this.counts[best]++;
      if (best !== cur) { this.curSince = now; this.lostAt = -1; }
      this.cur = best;
      return best;
    }
  }

  // ------------------------------------------------------------------ the authored faces
  // Parameter names are those of js/face-map.js (PARAMS). `set` = where the face goes; `eyes: 'live'` = his own blinks
  // still close these eyes; `mouth: 'talk'` = the mouth keeps talking inside the expression (its open amount is his,
  // never under `open`); `mouth: 'held'` = the mouth is the picture's. side-dependent ones (wink, smirk) are written for
  // the picture's LEFT and mirrored when it is the right.
  const COMMON = {
    smile: { set: { mouthCornerL: 1.35, mouthCornerR: 1.35, mouthWide: 0.75, eyeL_squint: 0.42, eyeR_squint: 0.42, blush: 0.5, browL_bend: 0.35, browR_bend: 0.35 }, eyes: 'live', mouth: 'talk', open: 0 },
    grin: { set: { mouthCornerL: 1.35, mouthCornerR: 1.35, mouthWide: 0.9, mouthTeeth: 1, mouthTongue: 0, mouthRound: 0, mouthPress: 0, eyeL_squint: 0.45, eyeR_squint: 0.45, eyeL_open: 1.05, eyeR_open: 1.05, blush: 0.55,
      browL_y: 0.35, browR_y: 0.35, browL_bend: 0.6, browR_bend: 0.6, browL_ang: 0.1, browR_ang: 0.1 }, eyes: 'live', mouth: 'talk', open: 0.34 },
    laugh: { set: { eyeL_happy: 1, eyeR_happy: 1, eyeL_squint: 0, eyeR_squint: 0, mouthCornerL: 1.4, mouthCornerR: 1.4, mouthWide: 0.85, mouthTeeth: 1, mouthTongue: 0.85, mouthRound: 0, mouthPress: 0, blush: 0.75,
      browL_y: 0.55, browR_y: 0.55, browL_bend: 0.85, browR_bend: 0.85, browL_ang: 0.3, browR_ang: 0.3 }, eyes: 'held', mouth: 'talk', open: 0.58 },
    surprise: { set: { browL_y: 1, browR_y: 1, browL_bend: 1, browR_bend: 1, browL_ang: 0.4, browR_ang: 0.4, eyeL_open: 1.4, eyeR_open: 1.4, eyeL_squint: 0, eyeR_squint: 0, pupil: 0.82, mouthCornerL: 0, mouthCornerR: 0 }, eyes: 'live', mouth: 'talk', open: 0.6, round: 0.72 },
    shocked: { set: { browL_y: 1, browR_y: 1, browL_bend: 1, browR_bend: 1, browL_ang: 0.55, browR_ang: 0.55, eyeL_open: 1.4, eyeR_open: 1.4, eyeL_squint: 0, eyeR_squint: 0, pupil: 0.7,
      mouthOpen: 0.9, mouthRound: 1, mouthWide: -0.45, mouthCornerL: 0, mouthCornerR: 0, mouthTeeth: 0, mouthTongue: 0.7, mouthPress: 0 }, eyes: 'live', mouth: 'held' },
    angry: { set: { browL_y: -0.95, browR_y: -0.95, browL_ang: -1, browR_ang: -1, browL_bend: 0, browR_bend: 0, eyeL_open: 0.82, eyeR_open: 0.82, eyeL_squint: 0.5, eyeR_squint: 0.5,
      mouthCornerL: -1.15, mouthCornerR: -1.15, mouthWide: 0.35, mouthTeeth: 0.7, mouthPress: 0.1, blush: 0 }, eyes: 'live', mouth: 'talk', open: 0 },
    sad: { set: { browL_y: 0.25, browR_y: 0.25, browL_ang: 1, browR_ang: 1, browL_bend: -0.5, browR_bend: -0.5, eyeL_open: 0.78, eyeR_open: 0.78, eyeL_squint: 0.15, eyeR_squint: 0.15,
      mouthCornerL: -1.15, mouthCornerR: -1.15, mouthWide: -0.1, mouthPress: 0, mouthTeeth: 0, pupil: 1.1 }, eyes: 'live', mouth: 'talk', open: 0 },
    // the approved "skeptical" idea: one brow high over a wider eye, the other low over a narrowed one, the mouth pulled aside
    brow: { set: { browL_y: 1, browL_bend: 0.9, browL_ang: 0.15, browR_y: -0.55, browR_ang: -0.45, browR_bend: 0, eyeL_open: 1.22, eyeR_open: 0.74, eyeL_squint: 0, eyeR_squint: 0.35,
      mouthCornerL: 0.55, mouthCornerR: -0.35, mouthWide: 0.1, mouthX: -0.55, mouthPress: 0.1 }, eyes: 'live', mouth: 'talk', open: 0, sided: true },
    smirk: { set: { mouthCornerL: 1.35, mouthCornerR: -0.1, mouthWide: 0.55, mouthX: -0.75, mouthPress: 0, browL_y: 0.6, browL_bend: 0.6, browL_ang: 0, browR_y: -0.4, browR_ang: -0.7, browR_bend: 0,
      eyeL_open: 1.02, eyeR_open: 0.86, eyeL_squint: 0.25, eyeR_squint: 0.3 }, eyes: 'live', mouth: 'talk', open: 0, sided: true },
    wink: { set: { eyeL_open: 0, eyeL_happy: 0, eyeL_squint: 1, eyeR_open: 1.08, eyeR_squint: 0.1, eyeR_happy: 0, mouthCornerL: 1.2, mouthCornerR: 0.6, mouthWide: 0.5, mouthX: -0.35, browL_y: -0.3, browL_ang: 0.2, browR_y: 0.45, browR_bend: 0.5, blush: 0.4 }, eyes: 'held', mouth: 'talk', open: 0, sided: true },
    squint: { set: { eyeL_open: 0.5, eyeR_open: 0.5, eyeL_squint: 0.95, eyeR_squint: 0.95, browL_y: -0.45, browL_ang: -0.45, browL_bend: 0, browR_y: 0.4, browR_ang: 0, browR_bend: 0.5,
      mouthCornerL: -0.35, mouthCornerR: -0.2, mouthWide: -0.3, mouthPress: 0.5, mouthX: 0.35 }, eyes: 'live', mouth: 'talk', open: 0 },
    tongue: { set: { mouthOpen: 0.55, mouthWide: 0.4, mouthCornerL: 0.9, mouthCornerR: 0.9, mouthTongue: 1, mouthTeeth: 0.4, mouthRound: 0, eyeL_happy: 1, eyeR_happy: 1, blush: 0.5 }, eyes: 'held', mouth: 'held' },
  };
  // per hero: where the approved pictures of the hero differ (Ryo's grin is his approved "happy" mouth; Melanie's brows
  // sit under her fringe and her eyes behind glasses, so her lids and mouth carry more)
  const OVER = {
    ryo: {
      grin: { set: { mouthCornerL: 1.0, mouthCornerR: 1.3 } },
      smirk: { set: { mouthCornerL: 1.3, mouthX: -0.8, mouthWide: 0.56 } },
      squint: { set: { eyeL_open: 0.55, eyeR_open: 0.55 } },
    },
    melanie: {
      smile: { set: { mouthCornerL: 1.3, mouthCornerR: 1.5, mouthWide: 0.85, eyeL_open: 1.12, eyeR_open: 1.12, blush: 0.55 } },
      grin: { set: { mouthCornerL: 1.5, mouthCornerR: 1.5, mouthWide: 1 }, open: 0.46 },
      smirk: { set: { mouthCornerL: 1.6, mouthWide: 0.8, mouthX: -0.9, eyeR_open: 0.7 } },
      angry: { set: { eyeL_open: 0.5, eyeR_open: 0.5, eyeL_squint: 0.2, eyeR_squint: 0.2, mouthCornerL: -1.2, mouthCornerR: -1.2, mouthWide: -0.2, mouthTeeth: 0 } },
      shocked: { set: { mouthOpen: 0.95, mouthRound: 0.6, mouthWide: 0.3, mouthTongue: 1 } },
      sad: { set: { eyeL_open: 0.72, eyeR_open: 0.72, mouthCornerL: -1.2, mouthCornerR: -1.2, mouthWide: -0.5, pupil: 1.2, blush: 0 } },
      squint: { set: { eyeL_open: 0.42, eyeR_open: 0.42, eyeL_squint: 0.6, eyeR_squint: 0.6, mouthX: 0.6, mouthWide: -0.1 } },
    },
  };
  // Fix round: a surprise that is only a brow JUMP (emphasis while he talks) is drawn milder: brows up, eyes a little
  // wider, no shrunken pupils, no rounded mouth. Brows far up = the full authored surprise.
  const SOFT_SURPRISE = { set: { browL_y: 0.8, browR_y: 0.8, browL_bend: 0.8, browR_bend: 0.8, browL_ang: 0.3, browR_ang: 0.3, eyeL_open: 1.24, eyeR_open: 1.24, eyeL_squint: 0, eyeR_squint: 0 }, eyes: 'live', mouth: 'talk', open: 0, round: 0 };
  const SWAP = (k) => (/L_/.test(k) ? k.replace('L_', 'R_') : /R_/.test(k) ? k.replace('R_', 'L_') : k === 'mouthCornerL' ? 'mouthCornerR' : k === 'mouthCornerR' ? 'mouthCornerL' : k);
  function build(hero) {
    const out = {};
    for (const n of NAMES) {
      const c = COMMON[n], o = (OVER[hero] || {})[n] || {};
      out[n] = Object.assign({}, c, o, { set: Object.assign({}, c.set, o.set || {}) });
      if (c.sided) { const mir = {}; for (const k in out[n].set) mir[SWAP(k)] = k === 'mouthX' ? -out[n].set[k] : out[n].set[k]; out[n].mirror = mir; }
    }
    return out;
  }
  const SNAP6 = { ryo: build('ryo'), melanie: build('melanie') };        // the faces of round 5 (?expr7=0)
  // V7: what read wrong on the model. Ryo's resting brows are stern, so his smile read as smug: the smile takes the
  // brows of his approved "happy" face. Melanie's mouth is small and her brows sit under the fringe: her smile and grin
  // are carried by the eyes as well (lower lids up, more blush), and her grin opens further.
  const OVER7 = {
    ryo: {
      smile: { set: { browL_y: 0.5, browR_y: 0.5, browL_ang: 0.35, browR_ang: 0.35, browL_bend: 0.75, browR_bend: 0.75, blush: 0.6 } },
      grin: { set: { browL_y: 0.5, browR_y: 0.5, browL_ang: 0.35, browR_ang: 0.35, browL_bend: 0.75, browR_bend: 0.75 } },
    },
    melanie: {
      smile: { set: { eyeL_squint: 0.5, eyeR_squint: 0.5, blush: 0.85, browL_y: 0.3, browR_y: 0.3, browL_bend: 0.6, browR_bend: 0.6, mouthCornerL: 1.5, mouthCornerR: 1.55, mouthWide: 0.9, mouthTeeth: 0.5, mouthTongue: 0.6 }, open: 0.42 },
      // her brows are under the fringe: anger is lids slanting down to the nose over clenched teeth (half lids looked sleepy), sadness is big wet eyes over a wide frown
      // (with low lids on both, the two looked the same on a phone)
      angry: { set: { eyeL_open: 0.88, eyeR_open: 0.88, eyeL_squint: 0.3, eyeR_squint: 0.3, lidSlant: 1, pupil: 0.86, mouthCornerL: -1.2, mouthCornerR: -1.2, mouthWide: 0.95, mouthTeeth: 1, mouthTongue: 0, mouthRound: 0, mouthPress: 0 }, open: 0.46 },
      sad: { set: { eyeL_open: 1.06, eyeR_open: 1.06, eyeL_squint: 0.45, eyeR_squint: 0.45, pupil: 1.3, browL_y: -0.3, browR_y: -0.3, mouthWide: 0.6, mouthCornerL: -1.2, mouthCornerR: -1.2 } },
      wink: { set: { mouthCornerL: 1.6, mouthCornerR: 1.3, mouthWide: 0.85, mouthTeeth: 0.5, mouthTongue: 0.6, blush: 0.7 }, open: 0.4 },
      surprise: { set: { mouthWide: -0.15, pupil: 0.66, mouthTeeth: 0, blush: 0 }, open: 0.86, round: 0.95, keepRound: true },      // a tall "o": with a wide mouth she looked pleased
      brow: { set: { eyeL_open: 1.32, eyeR_open: 0.5, eyeR_squint: 0.5, mouthCornerL: 1.1, mouthCornerR: -0.6, mouthWide: 0.5, mouthX: -0.7 } },
      grin: { set: { eyeL_squint: 0.55, eyeR_squint: 0.55, blush: 0.8 }, open: 0.6 },
    },
  };
  for (const h in OVER7) for (const n in OVER7[h]) { const o = OVER7[h][n], base = OVER[h][n] || (OVER[h][n] = {}); base.set = Object.assign({}, base.set || {}, o.set); for (const k of ['open', 'round', 'keepRound']) if (o[k] != null) base[k] = o[k]; }
  const SNAP = { ryo: build('ryo'), melanie: build('melanie') };

  // ------------------------------------------------------------------ the mouth: camera + voice
  const MOUTH = Object.freeze({
    gateOn: [0.1, 0.38],      // how much lip movement the camera must see before the voice may move the mouth
    actFallMs: 420,           // the camera's "his lips are moving" falls away this slowly (it arrives late and in steps)
    voiceGain: 0.95, camKeep: 0.7,
    noMicGain: 1.3,           // no microphone at all: the camera's small openings are drawn larger
  });

  function create(hero, opts) {
    let v7 = !(opts && opts.v7 === false);
    try { if (typeof location !== 'undefined' && location && new URLSearchParams(location.search || '').get('expr7') === '0') v7 = false; } catch (e) { /* no page */ }
    const FACES = v7 ? SNAP : SNAP6;
    const cls = new Classifier(null, v7), voice = new Voice.Mouth();
    const w = Object.fromEntries(NAMES.map((n) => [n, 0]));
    let snap = FACES[hero] || FACES.ryo, heroId = hero;
    let camAct = 0, camPrev = 0, camAt = -1e9, liveBlink = [0, 0], gate = 0, lastFace = null, cur = null, wideNow = 0, mouthKeep = 1, faceAt = Infinity;
    const dbg = { expr: null, gate: 0, voiceOpen: 0, camOpen: 0, open: 0 };
    return {
      classifier: cls, voice, weights: w,
      setHero(h) { if (h !== heroId) { heroId = h; snap = FACES[h] || FACES.ryo; } },
      mic(level, bands, now) { voice.update(level, Array.isArray(bands) ? bands : null, now); },
      push(face, now) {
        lastFace = face || null;
        const v = voice.read(now);
        // gone for about 3 s: it may be somebody else, whose own resting face must not be read against the last one
        // (not sooner: a feeling that goes on through a short loss would be learned as the rest)
        if (face) { if (now - faceAt >= RIDE.goneMs) { cls.rest = { age: 0 }; cls.newsAt = null; } faceAt = now; }
        cur = cls.push(face || null, v, now);
        if (face) {
          const lm = face.lm || {}, bs = face.bs || {};
          const raw = Math.max(num(lm.mouthOpen), 0.55 * num(bs.jawOpen));
          const a = clamp(Math.max(raw / 0.3, Math.abs(raw - camPrev) / 0.07), 0, 1);
          // what was there decays first, then the new evidence
          camAct = Math.max(a, camAct * Math.exp(-clamp(now - camAt, 0, 1000) / MOUTH.actFallMs));
          camPrev = raw; camAt = now;
          liveBlink = Array.isArray(face.blink) ? [clamp(num(face.blink[0]), 0, 1), clamp(num(face.blink[1]), 0, 1)] : [0, 0];
        }
      },
      /** aim: the parameters FaceAnimator is about to follow (changed in place). tracked: a face is being tracked now. */
      apply(aim, now, dt, tracked) {
        const v = voice.read(now), step = clamp(Number(dt) || 0, 0, 100);
        // ---- 1. the talking mouth
        const act = tracked ? camAct * Math.exp(-clamp(now - camAt, 0, 1000) / MOUTH.actFallMs) : 0;
        gate = tracked ? sstep(MOUTH.gateOn[0], MOUTH.gateOn[1], act) : 0;
        const camOpen = aim.mouthOpen;
        let talkOpen = camOpen;
        if (tracked) {
          if (v.on && v.talking && gate > 0) {
            const vo = MOUTH.voiceGain * v.open;
            talkOpen = lerp(camOpen, Math.max(MOUTH.camKeep * camOpen, vo), gate);
            aim.mouthWide = clamp(lerp(aim.mouthWide, 0.45 * aim.mouthWide + 0.9 * v.wide, 0.8 * gate), -1, 1);
            aim.mouthRound = clamp(Math.max(aim.mouthRound * (1 - 0.5 * gate * Math.max(0, v.wide)), v.round * gate), 0, 1);
            aim.mouthTeeth = clamp(Math.max(aim.mouthTeeth, 0.85 * v.sib * gate), 0, 1);
            aim.mouthTongue = clamp(Math.max(aim.mouthTongue, 0.8 * sstep(0.15, 0.45, talkOpen)) * (1 - v.sib), 0, 1);
            aim.mouthPress = aim.mouthPress * (1 - gate * sstep(0.05, 0.2, talkOpen));
          } else if (!v.on) talkOpen = clamp(MOUTH.noMicGain * camOpen, 0, 1);
          aim.mouthOpen = clamp(talkOpen, 0, 1);
        }
        // a mouth that rests low is his own mouth, not a frown: only what is under his rest is drawn
        const m = cls.m, lowMouth = tracked && m && m.frown > 0.02 ? clamp(above(m.frown, num(m.own && m.own.frown)) / m.frown, 0, 1) : 1;
        mouthKeep += (lowMouth - mouthKeep) * (1 - Math.exp(-step / 160));
        if (aim.mouthCornerL < 0) aim.mouthCornerL *= mouthKeep;
        if (aim.mouthCornerR < 0) aim.mouthCornerR *= mouthKeep;
        // ---- 2. the expression that is on, laid over the live face
        const on = tracked ? cur : null;
        let any = false;
        for (const n of NAMES) {
          const goal = n === on ? 1 : 0;
          w[n] += (goal - w[n]) * (1 - Math.exp(-step / (goal > w[n] ? EASE.inMs : EASE.outMs)));
          if (w[n] < 0.004 && !goal) w[n] = 0;
          if (w[n] > 0) any = true;
        }
        if (any) {
          const liveOpen = aim.mouthOpen, liveRound = aim.mouthRound;
          // lowest rank first, so the winner is laid on last
          for (let i = NAMES.length - 1; i >= 0; i--) {
            const n = NAMES[i], k = w[n];
            if (!(k > 0)) continue;
            const S = n === 'surprise' && cls.soft ? SOFT_SURPRISE : snap[n], set = S.sided && cls.side > 0 ? S.mirror : S.set;
            const grow = S === SOFT_SURPRISE ? (wideNow += (num(cls.wide) - wideNow) * (1 - Math.exp(-step / 90))) : 0, full = grow > 0 ? snap.surprise : null;
            for (const key in set) if (key in aim) aim[key] = lerp(aim[key], full && key in full.set ? lerp(set[key], full.set[key], grow) : set[key], k);
            if (S.mouth === 'talk') {
              aim.mouthOpen = lerp(aim.mouthOpen, Math.max(full ? full.open * grow : S.open || 0, liveOpen), k);
              if (full) aim.mouthRound = lerp(aim.mouthRound, Math.max(liveRound, full.round * grow * (full.keepRound ? 1 : 1 - sstep(0.25, 0.5, liveOpen))), k);
              if (S.round) aim.mouthRound = lerp(aim.mouthRound, Math.max(liveRound, S.round * (S.keepRound ? 1 : 1 - sstep(0.25, 0.5, liveOpen))), k);
            }
            if (S.eyes === 'live') { aim.eyeL_open *= 1 - k * sstep(0.45, 0.8, liveBlink[0]); aim.eyeR_open *= 1 - k * sstep(0.45, 0.8, liveBlink[1]); }
          }
        }
        dbg.expr = on; dbg.gate = gate; dbg.voiceOpen = v.on ? v.open : -1; dbg.camOpen = camOpen; dbg.open = aim.mouthOpen;
        return aim;
      },
      state() { return { soft: dbg.expr === 'surprise' && cls.soft, expr: dbg.expr, gate: dbg.gate, voiceOpen: dbg.voiceOpen, camOpen: dbg.camOpen, open: dbg.open, weights: w, counts: cls.counts, ms: cls.ms, scores: cls.s, voice: voice.out }; },
      /** the face is really gone: whatever was on is over, the learned rest stays */
      drop() { cls.reset(); if (cls.rest) cls.rest.age = Math.min(cls.rest.age, 1500); cur = null; camAct = 0; },      // (learn quickly again; after RIDE.goneMs the rest is forgotten, see push)
      reset() { cls.reset(); voice.reset(); for (const n of NAMES) w[n] = 0; camAct = 0; },
    };
  }

  return { create, Classifier, features, scores, RULES, NAMES, SNAP, SNAP6, COMMON, OVER, MOUTH, EASE, LATCH, SOFT_SURPRISE, V7, SURE, RIDE, above };
});
