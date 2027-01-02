// THE FACE READER. Learns how this host's face rests, then reads what changed from it.
// The phone's scores are not the same for everybody: one face rests with its brows
// half down, another with half a smile, and a sad mouth hardly scores at all. Fixed
// levels therefore miss natural faces and catch resting ones. Every reader of the
// real face (rv28-camera.js and the Face Cam card, face-cam.js) asks here, so both
// mean the same thing by "smile" or "sad".
//   const r = RVFaceRead.create();
//   const q = r.read(t, get, lm, aspect)    t in seconds, get(name) -> 0..1, lm = 478 x 3 or nothing
//   q.kind    '' or the one face that is meant now: smile sad angry wow wink puff confused sly
//   q.level   0..1 per kind, held steady from packet to packet, 0 when it is not meant
//   q.calm    true when none of them is near
//   q.talking true while the jaw moves like speech
// A face counts when it was there in nearly every packet for a moment. Syllables, vowels
// and blinks come and go inside that moment, so talking and singing do not count. While
// he talks the moment is longer and the bar a little higher. Numbers only, no storage.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.RVFaceRead = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';
  const {min, max, abs, hypot, exp} = Math, sat = x => x > 0 ? x < 1 ? x : 1 : 0;
  const KINDS = ['wink', 'sly', 'confused', 'angry', 'sad', 'puff', 'wow', 'smile'];   // the more particular one wins
  // seconds it has to be there: quiet, and while talking. gone: seconds it may be missing before it ends.
  const HOLD = {
    smile: [.20, .50], sad: [.30, .55], angry: [.26, .50], wow: [.18, .60], wink: [.15, .22],
    puff: [.28, 9], confused: [.34, .60], sly: [.30, .60],
  };
  const GONE = {smile: .16, sad: .24, angry: .20, wow: .16, wink: .10, puff: .16, confused: .20, sly: .20};
  const ONE = ['browInnerUp', 'jawOpen', 'mouthPucker', 'mouthFunnel', 'mouthShrugLower', 'mouthRollLower', 'mouthRollUpper'];
  const TWO = ['mouthSmile', 'mouthFrown', 'browDown', 'browOuterUp', 'eyeWide', 'eyeSquint', 'mouthPress', 'noseSneer', 'mouthUpperUp', 'eyeLookDown'];
  const NAMES = [...ONE, ...TWO.flatMap(k => [k + 'Left', k + 'Right'])];
  // Dec 31: the first resting brows are a GUESS: he may be greeting with lifted brows or laughing just then. They are KNOWN
  // once they were quiet long enough, longer when the guess holds raised brows or a smile. Until then brows that go down only
  // find the place where they sit, and that is learned at once; it is a frown only if mouth or nose clearly join in, and the
  // further the face came down out of the guess, the more of them it takes. Once known, brows below their place are a frown.
  const HEAVY = /browDown|eyeSquint/, UP = /browInnerUp|browOuterUp/, knowAfter = high => 4 + 15 * high, joins = fell => .07 + .42 * fell;
  const median = a => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
  /** the few shapes the phone does not score, in eye distances, free of head roll */
  function shapes(lm, aspect) {
    if (!lm || lm.length < 1404 || !(aspect > 0)) return null;
    const x = i => lm[i * 3] * aspect, y = i => lm[i * 3 + 1], z = i => lm[i * 3 + 2] * aspect;
    const w = x(263) - x(33), h = y(263) - y(33), e = hypot(w, h);
    if (!(e > .01)) return null;
    const down = i => (-(x(i) - x(33)) * h + (y(i) - y(33)) * w) / (e * e) * (w < 0 ? -1 : 1);
    const far = (a, b) => hypot(x(a) - x(b), y(a) - y(b), z(a) - z(b));
    return {
      corner: (down(61) + down(291)) / 2 - down(13),                       // up = lower mouth corners
      puff: (far(205, 425) + .5 * (far(425, 152) + far(205, 152))) / far(33, 263),
      gap: hypot(x(13) - x(14), y(13) - y(14)) / e,
      turn: (x(1) - (x(33) + x(263)) / 2) / e,                             // the nose against the eyes: how far the head is turned
      nod: down(1),
    };
  }
  function create() {
    let rest, first, since, calm, known, last, hits, on, level, jaw, words, talkUntil, out;
    function reset() {
      rest = null; first = []; since = last = -1; calm = 0; known = false; hits = []; on = Object.create(null); level = Object.create(null);
      jaw = {dir: 0, ext: NaN}; words = []; talkUntil = -9;
      for (const k of KINDS) { on[k] = {is: false, off: -1}; level[k] = 0; }
      out = {kind: '', level, calm: false, talking: false, ready: false, near: 0};
    }
    reset();
    // Up and down of the jaw, three turns inside a second: speech, a song or a laugh.
    function speaking(t, v) {
      if (!(jaw.ext === jaw.ext)) jaw.ext = v;
      const turn = () => { jaw.ext = v; words.push(t); };
      if (jaw.dir >= 0) { if (v > jaw.ext) jaw.ext = v; else if (jaw.ext - v > .06) { jaw.dir = -1; turn(); } }
      else if (v < jaw.ext) jaw.ext = v; else if (v - jaw.ext > .06) { jaw.dir = 1; turn(); }
      while (words.length && t - words[0] > 1.1) words.shift();
      if (words.length >= 3) talkUntil = t + .55;
      return t < talkUntil;
    }
    function read(t, get, lm, aspect) {
      if (!Number.isFinite(t)) return out;
      if (last >= 0 && (t < last || t - last > 6)) reset();
      if (t === last) return out;
      const hole = last >= 0 && t - last > .30, dt = last < 0 ? 0 : min(.12, t - last);
      last = t;
      const now = Object.create(null); for (const n of NAMES) now[n] = sat(+get(n) || 0);
      const s = shapes(lm, aspect);
      const bl = sat(+get('eyeBlinkLeft') || 0), br = sat(+get('eyeBlinkRight') || 0), shut = max(bl, br), both = min(bl, br);
      if (hole) { hits.length = 0; for (const k of KINDS) if (on[k].is) { on[k].is = false; level[k] = 0; } }
      const talking = speaking(t, now.jawOpen);
      out.talking = talking;
      // Full cheeks need closed lips. A jaw that has been still longer than a syllable has stopped talking for them.
      const voiced = talking && t - (words.length ? words[words.length - 1] : -9) < .35;
      if (!rest) {
        // The first moment is the first guess. It mends itself below when he was smiling just then.
        if (since < 0) since = t;
        if (both < .4) first.push({now, s});
        if (first.length < 5 || t - since < .30) return out;
        rest = Object.create(null); for (const n of NAMES) rest[n] = min(median(first.map(f => f.now[n])), /browDown|eyeSquint/.test(n) ? .55 : /mouthSmile/.test(n) ? .40 : /browInnerUp|mouthFrown|mouthShrugLower/.test(n) ? .75 : .30);   // Dec 31: brows that sit high and a mouth that turns down are how some faces are built, not sorrow
        const g = first.map(f => f.s).filter(Boolean);
        rest.s = g.length > 2 ? {corner: median(g.map(f => f.corner)), puff: median(g.map(f => f.puff)), turn: median(g.map(f => f.turn)), nod: median(g.map(f => f.nod))} : null;
        first = [];
      }
      const d = Object.create(null); for (const n of NAMES) d[n] = max(0, now[n] - rest[n]);
      const lo = k => min(d[k + 'Left'], d[k + 'Right']), mid = k => (d[k + 'Left'] + d[k + 'Right']) / 2, hi = k => max(d[k + 'Left'], d[k + 'Right']);
      const abso = k => min(now[k + 'Left'], now[k + 'Right']);
      const facing = !s || !rest.s || abs(s.turn - rest.s.turn) < .20 && abs(s.nod - rest.s.nod) < .16;
      const corner = s && rest.s && facing && s.gap < .10 ? s.corner - rest.s.corner : 0;
      const puffed = s && rest.s && facing ? s.puff - rest.s.puff : 0;
      const inner = d.browInnerUp, outer = lo('browOuterUp'), smile = lo('mouthSmile'), low = lo('browDown'), wide = lo('eyeWide');
      const skew = d.browOuterUpLeft - d.browOuterUpRight, smirk = d.mouthSmileLeft - d.mouthSmileRight;
      const tight = mid('eyeSquint') + .9 * mid('mouthPress') + 1.2 * mid('noseSneer') + .4 * max(d.mouthRollLower, d.mouthRollUpper);
      const lifted = max(inner, outer) > .10;
      let guess = false, left = false;                                     // both brows only find their place, or just left it
      if (!known) {
        const was = k => (rest[k + 'Left'] + rest[k + 'Right']) / 2, is = k => (now[k + 'Left'] + now[k + 'Right']) / 2;
        const fell = max(0, rest.browInnerUp - now.browInnerUp, was('browOuterUp') - is('browOuterUp'), was('mouthSmile') - is('mouthSmile'));
        guess = low > .04 && max(mid('mouthPress'), 1.3 * mid('noseSneer')) < joins(fell);
        const off = is('browDown') - was('browDown');
        left = off < -.10;
        if (!lifted && !out.kind) calm = max(0, calm + (abs(off) > .10 ? -dt : dt));
        known = calm > knowAfter(max(rest.browInnerUp, was('browOuterUp'), was('mouthSmile')));
      }
      // 1 = the bar. Each asks for two parts of the face that belong together.
      const raw = {
        smile: abso('mouthSmile') > .27 && mid('mouthFrown') < .12 ? min(smile / .19, 1.6) : 0,
        sad: smile > .12 || now.jawOpen > .42 || wide > .22 ? 0 :
          // Dec 31: 1.35 times the first bar. A mild real one gives 1.6 to 2 of those, listening closely or a "not bad" nod 1.1 to 1.3.
          min(inner / .15, max(mid('mouthFrown') / .065, talking ? 0 : d.mouthShrugLower / .20, corner / .028), (inner - .75 * outer) / .09) / 1.35,
        angry: guess || smile > .16 || abso('eyeLookDown') > .45 || inner > .20 ? 0 : min(low / .155, max(tight / .14, low / .34)),
        wow: smile > .28 || shut > .42 ? 0 : min(wide / (talking ? .17 : .075), (outer + inner) / 2 / .19, outer / .13),
        wink: abs(bl - br) > .32 && shut > .46 && both < .34 && facing ? min(shut / .46, abs(bl - br) / .32) : 0,
        puff: now.jawOpen > .16 || voiced || smile > .15 || s && s.gap > .05 ? 0 : max(puffed / .055, sat(+get('cheekPuff') || 0) / .40),
        confused: smile > .25 || abs(smirk) > .17 || shut > .55 ? 0 :
          min(abs(skew) / .145, max(d.browOuterUpLeft, d.browOuterUpRight) / .18, max(hi('eyeSquint') / .06, hi('browDown') / .07, abs(skew) / .27)),
        sly: abs(smirk) > .15 && max(now.mouthSmileLeft, now.mouthSmileRight) > .27 && now.jawOpen < .3 ? min(abs(smirk) / .17, max(abs(skew) / .10, hi('eyeSquint') / .08)) : 0,
      };
      if (raw.sly >= 1) raw.smile = 0;
      // A blink closes both eyes for one or two packets. It says nothing about the rest.
      const blink = both > .40 && !(raw.smile >= 1);
      if (!blink) hits.push({t, raw});
      while (hits.length && t - hits[0].t > .9) hits.shift();
      const loud = talking ? 1.10 : 1;
      let kind = '';
      for (const k of KINDS) {
        const bar = k === 'sad' ? 1 : loud;                                // sad already asks for more
        const span = HOLD[k][(k === 'puff' ? voiced : talking) ? 1 : 0], q = on[k];
        if (!q.is) {
          let n = 0, good = 0, sum = 0, whole = false;
          for (let i = hits.length - 1; i >= 0; i--) {
            n++; sum += hits[i].raw[k]; if (hits[i].raw[k] >= bar) good++;
            if (t - hits[i].t >= span - 1e-6) { whole = true; break; }
          }
          // Nearly every packet, the newest one, and never fewer than three.
          if (whole && good >= 3 && good >= n - (n >= 6 ? 1 : 0) && raw[k] >= bar && !blink &&
            (k !== 'sad' || sum >= n * 1.12)) { q.is = true; q.off = -1; }
        } else if (!blink) {
          if (raw[k] >= .55) q.off = -1; else if (q.off < 0) q.off = t; else if (t - q.off >= GONE[k]) q.is = false;
        }
        if (!q.is) level[k] = 0;
        else if (!blink) { const want = sat(.62 + .38 * (raw[k] - 1)); level[k] = max(.62, level[k] + (want - level[k]) * (1 - exp(-dt / .12))); }
        if (q.is && !kind) kind = k;
      }
      const near = blink ? out.near : KINDS.reduce((m, k) => max(m, raw[k]), 0);
      out.kind = kind; out.near = near; out.calm = near < .72; out.ready = true; out.raw = raw;
      out.side = bl > br ? 1 : -1;
      // His resting face follows him: quickly to a calmer face, slowly to a busier one, and
      // hardly at all while a face is held. A long sad song does not become his rest.
      const slow = kind || near > .8 ? 60 : talking ? 25 : 9;
      // Low brows go the other way about: a lift, a laugh or a surprise does not teach that they sit high. While they are
      // still a guess they follow quickly both ways, and when they leave a low place the raised ones follow too.
      const busy = kind || near > .8, find = talking ? 3 : 1.6;
      const leave = busy || known && lifted ? 60 : known ? 12 : find, raise = left && !busy ? 1.6 : slow;
      if (!blink && dt) for (const n of NAMES) {
        const v = now[n] - rest[n], brow = HEAVY.test(n);
        rest[n] += v * (1 - exp(-dt / (v < 0 ? brow ? leave : find : brow && guess ? .45 : UP.test(n) ? raise : slow)));
      }
      if (s && rest.s && !talking && near < .6 && s.gap < .06 && now.jawOpen < .12) for (const n in rest.s) rest.s[n] += (s[n] - rest.s[n]) * (1 - exp(-dt / 4));
      else if (s && !rest.s && near < .6) rest.s = {corner: s.corner, puff: s.puff, turn: s.turn, nod: s.nod};
      return out;
    }
    return {read, reset, state: () => out, rest: () => rest};
  }
  return {create, KINDS, HOLD, shapes};
});
