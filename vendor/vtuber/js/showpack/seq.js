// DEC 9 SHOW PACK (the run of show): THE SEQUENCER. Pure UMD: no DOM, no timer, no clock of its own (the tests run it).
//
// What a show needs and the Mask did not have: an opener, a drop, a next-song sting, a score reveal, a "clip that"
// badge, an outro, a transition for every change of world, and a face that keeps living when the tracker loses him.
// This file holds the WHEN of all of it; js/showpack/layer.js draws it, js/showpack/page.js is the avatar page's glue,
// js/showpack/board.js is the SHOW card in the VTuber window.
//
//   const d = VTShowPackSeq.createDirector();
//   d.fire('drop', null, tSec, beat)        a press. beat = { locked, bpm, toNext (s to the next beat) } or null
//   const { live, cues } = d.step(tSec)     live = what to draw now, cues = what just fell due (a sound, a flash, a world)
//
// THE LANES. A beat runs on one of three lanes, and the lanes never wait for each other:
//   'main'    opener, next, score, outro   one at a time. opener / outro start at once and clear the lane; a next or a
//             score pressed while another runs is KEPT (it starts the moment the lane is free: a press is never lost).
//   'world'   transition                   one at a time; a second world asked before the swap takes the swap over
//   'accent'  drop, clip                   any number, over everything
// The outro ends in a hold (black): clear(), the opener, or a look the host picks (lift()) takes it away.
'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTShowPackSeq = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a || 1e-9), 0, 1); return x * x * (3 - 2 * x); };

  const MSG = 'v9-showpack', ACK = 'v9-showpack-ack';
  /** the world the show starts in when none was picked (never the plain Black) */
  const DEFAULT_WORLD = 'abyss-club';
  /** every word the pack puts on stream, in one block (the board sends his own title over `title`) */
  const COPY = Object.freeze({
    brand: 'REACTIVVIBE AI', title: ['MUSIC', 'REVIEW'], live: 'LIVE',
    next: 'NEXT UP', sentBy: 'SENT BY', score: 'SCORE', outOf: '/ 10',
    tiers: { high: 'CERTIFIED HEAT', mid: 'SOLID', low: '?!' }, lowStamp: 'NEEDS WORK',
    clip: 'CLIP', thanks: ['THANK', 'YOU'], thanksSub: 'FOR WATCHING', gifters: 'TOP SUPPORTERS', bye: 'SEE YOU NEXT SHOW',
  });

  // ---------------------------------------------------------------- the beats (seconds from the beat's own start)
  // cue kinds: sfx (id of the board's sound list), flash (big = a full-frame flash, asked of the page's flash ledger),
  // shake (0..1), world (to: a name, 'first' = the show's first world, 'black'), flare (the Mask's own flare), mark
  // (the clip marker), swap (a transition's change of world), land (the score lands: the tier's cues follow).
  const OPENER = Object.freeze({
    dur: 12.0, lane: 'main',
    black: 0.5,            // the frame is fully black from here
    ignite: 1.0,           // the atom lights
    assemble: 3.4,         // its light breaks into points that fly to the Mask's shape
    reveal: 7.2,           // the beam: the real Mask stands where the points were
    title: 8.4,            // the title slams in
    world: 10.4,           // the first world hits
    out: 11.2,             // the title leaves
    cues: [
      { at: 0.0, cue: 'sfx', id: 'revcym' },
      { at: 0.55, cue: 'world', to: 'black', cut: true },
      { at: 1.0, cue: 'sfx', id: 'whoosh' },
      { at: 7.2, cue: 'flash', big: true }, { at: 7.2, cue: 'shake', k: 0.8 }, { at: 7.2, cue: 'sfx', id: 'impact' }, { at: 7.2, cue: 'flare' },
      { at: 8.4, cue: 'flash', big: true }, { at: 8.4, cue: 'shake', k: 0.55 }, { at: 8.4, cue: 'sfx', id: 'bassdrop' },
      { at: 10.4, cue: 'world', to: 'first', kind: 'streak' }, { at: 10.4, cue: 'shake', k: 0.4 }, { at: 10.4, cue: 'sfx', id: 'cheer' },
    ],
  });
  const DROP = Object.freeze({
    dur: 2.6, lane: 'accent', quant: 0.45,
    strobe: [0, 0.34, 0.68],        // the flash starts (the ledger's rule: 3 a second at most, 334 ms apart)
    cues: [
      { at: 0, cue: 'flash', big: true }, { at: 0, cue: 'shake', k: 1 }, { at: 0, cue: 'flare' }, { at: 0, cue: 'worldDrop' },
      { at: 0, cue: 'sfx', id: 'bassdrop' }, { at: 0, cue: 'sfx', id: 'impact' },
      { at: 0.34, cue: 'flash' }, { at: 0.34, cue: 'shake', k: 0.5 },
      { at: 0.68, cue: 'flash' }, { at: 0.68, cue: 'shake', k: 0.3 },
    ],
  });
  const NEXT = Object.freeze({
    dur: 5.2, lane: 'main', inAt: 0.0, title: 0.28, name: 0.55, out: 4.4,
    cues: [{ at: 0, cue: 'sfx', id: 'whoosh' }, { at: 0.28, cue: 'shake', k: 0.25 }, { at: 0.28, cue: 'sfx', id: 'ding' }],
  });
  const SCORE = Object.freeze({
    dur: 7.6, lane: 'main', land: 3.6, out: 6.8,
    cues: [{ at: 0, cue: 'sfx', id: 'drumroll' }, { at: 3.6, cue: 'land' }],
    tiers: {
      high: [{ cue: 'flash', big: true }, { cue: 'shake', k: 0.7 }, { cue: 'flare' }, { cue: 'sfx', id: 'impact' }, { cue: 'sfx', id: 'cheer' }],
      mid: [{ cue: 'shake', k: 0.3 }, { cue: 'sfx', id: 'ding' }],
      low: [{ cue: 'shake', k: 0.65 }, { cue: 'sfx', id: 'trombone' }],
    },
  });
  const CLIP = Object.freeze({ dur: 1.9, lane: 'accent', cues: [{ at: 0, cue: 'mark' }, { at: 0, cue: 'sfx', id: 'ding' }] });
  const OUTRO = Object.freeze({
    dur: 10.6, lane: 'main', hold: true,
    dim: 0.6, thanks: 0.5, gifters: 1.6, atom: 5.6, collapse: 7.4, implode: 8.6, black: 10.2,
    cues: [
      { at: 0, cue: 'sfx', id: 'applause' }, { at: 0.5, cue: 'shake', k: 0.4 },
      { at: 6.4, cue: 'sfx', id: 'revcym' }, { at: 8.6, cue: 'sfx', id: 'impact' }, { at: 8.6, cue: 'shake', k: 0.5 },
    ],
  });
  const TRANSITION = Object.freeze({ lane: 'world', quant: 0.5, swap: 0.5, cover: [0.42, 0.58], min: 0.6, max: 1.2, plain: 0.9 });
  const BEATS = Object.freeze({ opener: OPENER, drop: DROP, next: NEXT, score: SCORE, clip: CLIP, outro: OUTRO, transition: TRANSITION });
  const KINDS = Object.freeze(Object.keys(BEATS));

  // ---------------------------------------------------------------- transitions
  const TRANSITIONS = Object.freeze(['iris', 'shatter', 'streak']);
  // a world's own way in (the pair's `to` decides first, then its `from`); anything else: one of the three, never twice running
  const WAY_IN = Object.freeze({
    'abyss-club': 'iris', hell: 'iris', forge: 'iris', shrine: 'iris', nebula: 'iris', 'face-world': 'iris',
    'helix-tunnel': 'streak', 'code-hallway': 'streak', matrix: 'streak', circuit: 'streak', 'neon-city': 'streak', street: 'streak',
    'leviathan-sea': 'shatter', ice: 'shatter', arctic: 'shatter', storm: 'shatter', 'storm-throne': 'shatter', hurricane: 'shatter', twister: 'shatter', ocean: 'shatter',
  });
  /** which transition for this pair of worlds. rand = () => 0..1 (the page's, or a seeded one); last = the one before (not repeated on a free pick) */
  function transitionFor(from, to, rand, last) {
    if (WAY_IN[to]) return WAY_IN[to];
    if (WAY_IN[from]) return WAY_IN[from];
    const pool = TRANSITIONS.filter((k) => k !== last);
    const r = typeof rand === 'function' ? Number(rand()) : 0;
    return pool[Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * pool.length)))];
  }
  /** how long a transition takes: a whole number of beats (1, 2 or 4) that falls in 0.6 .. 1.2 s, the nearest to 0.9 s; no beat = 0.9 s */
  function transitionDur(bpm) {
    const b = Number(bpm);
    if (!(b >= 40 && b <= 240)) return TRANSITION.plain;
    const beat = 60 / b; let best = 0;
    for (const n of [0.5, 1, 2, 4]) { const d = n * beat; if (d >= TRANSITION.min - 1e-6 && d <= TRANSITION.max + 1e-6 && (!best || Math.abs(d - 0.9) < Math.abs(best - 0.9))) best = d; }
    return best || TRANSITION.plain;
  }
  /** seconds to wait so a beat starts ON the music's next beat: 0 when there is no beat, or the next one is further than `max` away */
  function quantise(beat, max) {
    if (!beat || !beat.locked) return 0;
    const w = Number(beat.toNext);
    return Number.isFinite(w) && w > 0.02 && w <= max ? w : 0;
  }

  // ---------------------------------------------------------------- the score
  /** any score he may type -> 0 .. 10 with one decimal (a 0..100 number is taken as a percentage), or null */
  function cleanScore(v) {
    let n = typeof v === 'string' ? Number(v.replace(',', '.').trim()) : Number(v);
    if (v === '' || v === null || v === undefined || !Number.isFinite(n) || n < 0) return null;
    if (n > 10 && n <= 100) n /= 10;
    if (n > 10) return null;
    return Math.round(n * 10) / 10;
  }
  const scoreTier = (s) => (s >= 8 ? 'high' : s <= 4 ? 'low' : 'mid');
  /** the number on screen `age` seconds into the reveal: it churns, slows and lands on the score exactly at SCORE.land */
  function scoreShown(age, score) {
    const s = cleanScore(score); if (s === null) return '0.0';
    if (age >= SCORE.land) return s.toFixed(1);
    // a slot reel: it steps through real scores only (x.x), fast at first, each step slower, and stops on the score
    const u = clamp(age / SCORE.land, 0, 1), left = Math.round(96 * Math.pow(1 - u, 2.4));
    const v = (((Math.round(s * 10) - left) % 100) + 100) % 100;
    return (v / 10).toFixed(1);
  }

  // ---------------------------------------------------------------- what a press carries
  const text = (v, max) => (typeof v === 'string' ? Array.from(v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('') : '');
  /**
   * A relay message checked and clipped, or null: { t: MSG, do: one of KINDS | 'clear', n }, plus per kind:
   * opener { title: [line, line] }, next { name, title }, score { score }, transition { to, from, kind }.
   */
  function cleanCmd(m) {
    if (!m || typeof m !== 'object' || m.t !== MSG || typeof m.do !== 'string') return null;
    if (m.do !== 'clear' && !KINDS.includes(m.do)) return null;
    const out = { t: MSG, do: m.do, n: Number.isFinite(Number(m.n)) ? Math.floor(Number(m.n)) : 0 };
    if (m.do === 'opener' && Array.isArray(m.title)) { const l = m.title.map((x) => text(x, 14).toUpperCase()).filter(Boolean).slice(0, 2); if (l.length) out.title = l; }
    if (m.do === 'next') { out.name = text(m.name, 28); out.title = text(m.title, 60); }
    if (m.do === 'score') { const s = cleanScore(m.score); if (s === null) return null; out.score = s; }
    if (m.do === 'transition') { if (typeof m.to !== 'string' || !/^[a-z0-9-]{1,24}$/.test(m.to)) return null; out.to = m.to; if (typeof m.from === 'string' && /^[a-z0-9-]{1,24}$/.test(m.from)) out.from = m.from; if (TRANSITIONS.includes(m.kind)) out.kind = m.kind; }
    return out;
  }

  // ---------------------------------------------------------------- the director
  function createDirector(o) {
    o = o || {};
    let seed = (Number(o.seed) || 1) >>> 0, lastWay = '';
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const lanes = { main: null, world: null }; let accents = [], kept = null, keptWorld = null, lastT = -Infinity, uid = 0;
    const out = [];                    // cues that fell due outside step() (a refused press says nothing)

    function make(kind, payload, at) {
      const B = BEATS[kind];
      const b = { id: ++uid, kind, at, dur: B.dur, payload: payload || {}, seed: rnd(), done: -1, hold: !!B.hold };
      if (kind === 'transition') {
        b.payload = Object.assign({}, payload);
        b.payload.kind = TRANSITIONS.includes(b.payload.kind) ? b.payload.kind : transitionFor(b.payload.from, b.payload.to, rnd, lastWay);
        lastWay = b.payload.kind; b.dur = transitionDur(b.payload.bpm); b.swapped = false;
      }
      if (kind === 'score') b.payload.tier = scoreTier(b.payload.score);
      return b;
    }
    function fire(kind, payload, t, beat) {
      if (!KINDS.includes(kind) || !Number.isFinite(t)) return { ok: false, why: 'unknown' };
      const B = BEATS[kind];
      if (B.lane === 'accent') {
        if (accents.filter((a) => a.kind === kind && t - a.at < 0.25).length) return { ok: false, why: 'twice' };       // a key bounce
        if (accents.length >= 6) accents.shift();
        const b = make(kind, payload, t + (B.quant ? quantise(beat, B.quant) : 0)); accents.push(b);
        return { ok: true, at: b.at, wait: b.at - t };
      }
      if (B.lane === 'world') {
        const p = Object.assign({}, payload, { bpm: beat && beat.locked ? beat.bpm : 0 });
        const cur = lanes.world;
        if (cur && !cur.swapped) { cur.payload.to = p.to; return { ok: true, at: cur.at, wait: 0, joined: true }; }   // the swap has not happened: it takes the new world
        if (cur) { keptWorld = p; return { ok: true, queued: true }; }
        const b = make(kind, p, t + quantise(beat, B.quant)); lanes.world = b;
        return { ok: true, at: b.at, wait: b.at - t, way: b.payload.kind, dur: b.dur };
      }
      const cur = lanes.main;
      if (kind === 'opener' || kind === 'outro') { kept = null; lanes.main = make(kind, payload, t); return { ok: true, at: t, wait: 0 }; }
      if (cur && cur.kind === 'outro') return { ok: false, why: 'outro' };
      if (cur) { kept = { kind, payload }; return { ok: true, queued: true }; }
      lanes.main = make(kind, payload, t);
      return { ok: true, at: t, wait: 0 };
    }
    function cuesOf(b, a0, a1, list) {
      const B = BEATS[b.kind];
      for (const c of B.cues || []) if (c.at > a0 && c.at <= a1) {
        if (c.cue === 'land') { list.push({ cue: 'land', beat: b.kind, tier: b.payload.tier, score: b.payload.score }); for (const x of SCORE.tiers[b.payload.tier] || []) list.push(Object.assign({ beat: b.kind }, x)); }
        else list.push(Object.assign({ beat: b.kind }, c));
      }
      if (b.kind === 'transition' && !b.swapped && a1 >= b.dur * TRANSITION.swap) { b.swapped = true; list.push({ cue: 'swap', beat: 'transition', to: b.payload.to, way: b.payload.kind }); }
    }
    function view(b, t) { const age = t - b.at; return { id: b.id, kind: b.kind, age, dur: b.dur, p: clamp(age / b.dur, 0, 1), payload: b.payload, seed: b.seed, held: b.hold && age >= b.dur }; }
    function step(t) {
      const cues = out.splice(0), live = [];
      if (!Number.isFinite(t)) return { live, cues };
      const run = (b) => { const age = t - b.at; if (age < 0) return true; cuesOf(b, b.done, Math.min(age, b.dur), cues); b.done = Math.min(age, b.dur); return age < b.dur || b.hold; };
      if (lanes.world && !run(lanes.world)) lanes.world = null;
      if (!lanes.world && keptWorld) { lanes.world = make('transition', keptWorld, t); keptWorld = null; run(lanes.world); }
      if (lanes.main && !run(lanes.main)) lanes.main = null;
      if (!lanes.main && kept) { lanes.main = make(kept.kind, kept.payload, t); kept = null; run(lanes.main); }
      accents = accents.filter(run);
      if (lanes.world && t >= lanes.world.at) live.push(view(lanes.world, t));
      if (lanes.main && t >= lanes.main.at) live.push(view(lanes.main, t));
      for (const a of accents) if (t >= a.at) live.push(view(a, t));
      lastT = t;
      return { live, cues };
    }
    /** everything off at once (Esc on the board; the outro's black goes with it). A transition that has not swapped still swaps: a world is never lost */
    function clear() {
      if (lanes.world && !lanes.world.swapped) out.push({ cue: 'swap', beat: 'transition', to: lanes.world.payload.to, way: 'cut' });
      if (keptWorld) out.push({ cue: 'swap', beat: 'transition', to: keptWorld.to, way: 'cut' });
      lanes.main = null; lanes.world = null; accents = []; kept = null; keptWorld = null;
    }
    /** the host picked a look: the outro's black must never hide it. Already black: gone now. Still playing: it plays to its end and does not stay */
    function lift() {
      const b = lanes.main; if (!b || b.kind !== 'outro') return false;
      if (lastT - b.at >= b.dur) lanes.main = null; else b.hold = false;
      return true;
    }
    const busy = () => !!(lanes.main || lanes.world || accents.length || out.length);
    const status = () => ({ main: lanes.main ? lanes.main.kind : '', held: !!(lanes.main && lanes.main.hold && lastT - lanes.main.at >= lanes.main.dur), world: lanes.world ? lanes.world.payload.kind : '', accents: accents.map((a) => a.kind), kept: kept ? kept.kind : '', t: lastT, mainAge: lanes.main ? lastT - lanes.main.at : -1 });
    return { fire, step, clear, lift, busy, status };
  }

  // ---------------------------------------------------------------- top gifters (for the outro; kept in memory only, never stored)
  function createGifters(max) {
    const by = new Map(); const cap = max || 400;
    return {
      /** one gift event as LIVE Link sends it ({ type: 'gift', name, coins, count }) */
      add(e) {
        if (!e || e.type !== 'gift') return;
        const name = text(e.name, 24); if (!name) return;
        const coins = Math.max(0, Number(e.coins) || 0) * Math.max(1, Number(e.count) || 1);
        if (!by.has(name) && by.size >= cap) return;
        by.set(name, (by.get(name) || 0) + (coins || 1));
      },
      top(n) { return Array.from(by.entries()).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n || 3).map(([name, coins]) => ({ name, coins })); },
      clear() { by.clear(); }, size: () => by.size,
    };
  }

  // ---------------------------------------------------------------- THE FACE WHEN THE TRACKER LOSES HIM
  // The Mask held its last face when no face came: a frozen head on stream (a USB wobble did exactly that once).
  // Now: no face for more than `lostMs` -> the last good face eases into a breathing idle (a slow head sway, blinks,
  // the eyes and the jaw following the music) and eases back into his real face the moment the tracker has him again.
  // The idle is built FROM his last real frame (the same 478 points, turned and moved a little), so nothing snaps in
  // or out. Nothing here runs while the tracker is fine: face() hands his frame back untouched.
  const BS = Object.freeze({ blinkL: 9, blinkR: 10, lookDownL: 11, lookDownR: 12, lookInL: 13, lookInR: 14, lookOutL: 15, lookOutR: 16, lookUpL: 17, lookUpR: 18, jawOpen: 25, smileL: 44, smileR: 45 });
  const IDLE = Object.freeze({ lostMs: 500, easeIn: 0.8, easeOut: 0.45, yaw: 4.2, pitch: 2.4, roll: 1.7, bob: 0.0045, blinkEvery: 3.4, blinkLen: 0.17 });
  const RAD = Math.PI / 180;
  function rot3(yaw, pitch, roll) {                       // image space: x right, y down, z away. R = Rz(roll) * Ry(yaw) * Rx(pitch), row-major
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    return [cr * cy, cr * sy * sp - sr * cp, cr * sy * cp + sr * sp, sr * cy, sr * sy * sp + cr * cp, sr * sy * cp - cr * sp, -sy, cy * sp, cy * cp];
  }
  /** when the n-th blink starts (s): every 3.4 s on average, never even */
  const blinkAt = (n) => n * IDLE.blinkEvery + 0.9 * Math.sin(n * 12.9898) + 0.5 * Math.sin(n * 4.1414 + 1.3);
  function blinkAmount(t) {
    const n = Math.floor(t / IDLE.blinkEvery); let v = 0;
    for (const k of [n - 1, n, n + 1]) { const a = t - blinkAt(k); if (a >= 0 && a < IDLE.blinkLen) v = Math.max(v, Math.sin(Math.PI * a / IDLE.blinkLen)); }
    return v;
  }
  function createIdle(opts) {
    const P = Object.assign({}, IDLE, opts || null);
    let last = null, lastAt = -Infinity, w = 0, stepAt = -Infinity, idleSince = 0, lostCount = 0, wasIdle = false;
    const pose = { lm: null, bs: null, mat: null };
    let ret = null, out = null;                 // the way back: the idle pose it started from, and the last blended frame handed out
    let au = { level: 0, bass: 0, pulse: 0 };
    function keep(f) {
      if (!last || last.lm.length !== f.lm.length) last = { lm: new Float32Array(f.lm.length), bs: new Float32Array(52), mat: new Float32Array(16), hasMat: false, w: 1, h: 1 };
      last.lm.set(f.lm); if (f.bs) last.bs.set(Array.prototype.slice.call(f.bs, 0, 52)); last.hasMat = !!f.mat; if (f.mat) last.mat.set(f.mat); last.w = f.w || 1; last.h = f.h || 1;
    }
    /** the idle pose at time tMs, weight k (0 = his last face exactly) -> pose (buffers reused) */
    function build(tMs, k) {
      const t = (tMs - idleSince) / 1000, n = last.lm.length;
      if (!pose.lm || pose.lm.length !== n) { pose.lm = new Float32Array(n); pose.bs = new Float32Array(52); pose.mat = new Float32Array(16); }
      const nod = 1.6 * au.pulse * clamp(au.level * 2, 0, 1);
      const yaw = k * RAD * (P.yaw * Math.sin(t * 2 * Math.PI / 5.3) + 1.4 * Math.sin(t * 2 * Math.PI / 2.1 + 1));
      const pitch = k * RAD * (P.pitch * Math.sin(t * 2 * Math.PI / 4.1 + 0.6) + nod);
      const roll = k * RAD * P.roll * Math.sin(t * 2 * Math.PI / 6.7 + 2);
      const bob = k * P.bob * Math.sin(t * 2 * Math.PI / 3.6);
      const R = rot3(yaw, pitch, roll), W = last.w, H = last.h;
      let cx = 0, cy = 0, cz = 0; const L = last.lm;
      for (let i = 0; i < n; i += 3) { cx += L[i]; cy += L[i + 1]; cz += L[i + 2]; }
      const m = n / 3; cx /= m; cy /= m; cz /= m;
      for (let i = 0; i < n; i += 3) {
        const X = (L[i] - cx) * W, Y = (L[i + 1] - cy) * H, Z = (L[i + 2] - cz) * W;      // MediaPipe's z is on x's scale
        pose.lm[i] = cx + (R[0] * X + R[1] * Y + R[2] * Z) / W;
        pose.lm[i + 1] = cy + bob + (R[3] * X + R[4] * Y + R[5] * Z) / H;
        pose.lm[i + 2] = cz + (R[6] * X + R[7] * Y + R[8] * Z) / W;
      }
      // the matrix: MediaPipe's is y up, z towards the camera. The same turn there is S R S with S = diag(1, -1, -1); the place stays
      if (last.hasMat) {
        const M = last.mat, Q = [R[0], -R[1], -R[2], -R[3], R[4], R[5], -R[6], R[7], R[8]];
        for (let c = 0; c < 3; c++) { const a = M[c * 4], b = M[c * 4 + 1], d = M[c * 4 + 2]; pose.mat[c * 4] = Q[0] * a + Q[1] * b + Q[2] * d; pose.mat[c * 4 + 1] = Q[3] * a + Q[4] * b + Q[5] * d; pose.mat[c * 4 + 2] = Q[6] * a + Q[7] * b + Q[8] * d; pose.mat[c * 4 + 3] = M[c * 4 + 3]; }
        pose.mat[12] = M[12]; pose.mat[13] = M[13] - bob * 30; pose.mat[14] = M[14]; pose.mat[15] = M[15];
      }
      // the face itself: what he last did relaxes (a held grimace would look wrong), then blinks, the eyes on the music, the jaw on the bass
      const B = pose.bs, calm = 0.85 * k;
      for (let i = 0; i < 52; i++) B[i] = last.bs[i] * (1 - calm);
      B[BS.smileL] = Math.max(B[BS.smileL], 0.1 * k); B[BS.smileR] = Math.max(B[BS.smileR], 0.1 * k);
      const bl = blinkAmount(t) * k; B[BS.blinkL] = Math.max(B[BS.blinkL], bl); B[BS.blinkR] = Math.max(B[BS.blinkR], bl);
      const gx = k * (0.22 + 0.3 * clamp(au.level * 2, 0, 1)) * Math.sin(t * 2 * Math.PI / 2.9), gy = k * 0.16 * Math.sin(t * 2 * Math.PI / 4.7 + 1) + k * 0.12 * au.pulse;
      if (gx > 0) { B[BS.lookOutL] = Math.max(B[BS.lookOutL], gx); B[BS.lookInR] = Math.max(B[BS.lookInR], gx); } else { B[BS.lookInL] = Math.max(B[BS.lookInL], -gx); B[BS.lookOutR] = Math.max(B[BS.lookOutR], -gx); }
      if (gy > 0) { B[BS.lookUpL] = Math.max(B[BS.lookUpL], gy); B[BS.lookUpR] = Math.max(B[BS.lookUpR], gy); } else { B[BS.lookDownL] = Math.max(B[BS.lookDownL], -gy); B[BS.lookDownR] = Math.max(B[BS.lookDownR], -gy); }
      B[BS.jawOpen] = Math.max(B[BS.jawOpen], k * clamp(0.03 + 0.22 * au.bass + 0.1 * au.pulse * au.level, 0, 0.3));
      return pose;
    }
    return {
      P,
      /** the music as the Mask hears it ({ level, bass }) and the beat's pulse (1 on the beat, falling), for the eyes, the jaw and the nod */
      audio(f, pulse) { au = { level: clamp(Number(f && f.level) || 0, 0, 1), bass: clamp(Number(f && f.bass) || 0, 0, 1), pulse: clamp(Number(pulse) || 0, 0, 1) }; },
      /**
       * one tracker result at tMs: f = { lm, bs, mat, w, h } (lm null = no face). -> the frame to give the Mask: his own,
       * untouched, while all is well; on the way back from the idle, his own blended from the idle pose (no snap).
       */
      face(f, tMs) {
        if (!f || !f.lm) return f;
        if (w <= 0.001 || !last || last.lm.length !== f.lm.length) { w = 0; ret = null; keep(f); lastAt = tMs; return f; }
        // the way back: from the idle pose AS IT STOOD when he came back (kept once, before his new frame replaces the last one)
        if (!ret) { const p = build(tMs, ss(0, 1, w)); ret = { lm: Float32Array.from(p.lm), bs: Float32Array.from(p.bs), mat: last.hasMat ? Float32Array.from(p.mat) : null }; }
        keep(f); lastAt = tMs;
        const k = ss(0, 1, w), n = f.lm.length, o = { lm: new Float32Array(n), bs: new Float32Array(52), mat: f.mat ? new Float32Array(16) : null, w: f.w, h: f.h, at: f.at, blend: k };
        for (let i = 0; i < n; i++) o.lm[i] = lerp(f.lm[i], ret.lm[i], k);
        for (let i = 0; i < 52; i++) o.bs[i] = lerp(f.bs ? f.bs[i] || 0 : 0, ret.bs[i], k);
        if (o.mat) for (let i = 0; i < 16; i++) o.mat[i] = ret.mat ? lerp(f.mat[i], ret.mat[i], k) : f.mat[i];
        out = o;
        return o;
      },
      /**
       * once a drawn frame at tMs: -> null while the tracker has him (or never had him), else the idle frame to give the
       * Mask { lm, bs, mat, w, h, idle: weight }. Call it every frame: it also runs the ease back.
       */
      step(tMs) {
        const dt = clamp((tMs - stepAt) / 1000, 0, 0.1); stepAt = tMs;
        if (!last) return null;
        const lost = tMs - lastAt > P.lostMs;
        if (lost) {
          if (!wasIdle) {
            wasIdle = true; lostCount++;
            // lost again in the middle of the way back: the idle starts over from the blended face that is on screen (no jump)
            if (ret && out) { keep({ lm: out.lm, bs: out.bs, mat: out.mat, w: out.w, h: out.h }); w = 0; }
            ret = null; out = null;
            if (w <= 0.001) idleSince = tMs;
          }
          w = Math.min(1, w + dt / P.easeIn);
          const p = build(tMs, ss(0, 1, w));
          return { lm: p.lm, bs: p.bs, mat: last.hasMat ? p.mat : null, w: last.w, h: last.h, idle: w };
        }
        wasIdle = false;
        if (w > 0) { w = Math.max(0, w - dt / P.easeOut); if (w === 0) { ret = null; out = null; } }
        return null;
      },
      status: (tMs) => ({ idle: !!last && tMs - lastAt > P.lostMs, w, lostMs: last ? Math.max(0, tMs - lastAt) : 0, lost: lostCount }),
    };
  }

  // ---------------------------------------------------------------- a hand the tracker drops for a moment
  // A hand that vanishes for a frame or two cut its effect dead. Now a lost hand is held where it was for `hold` ms
  // with a fade (1 -> 0) the effect layers can read (`fade` on the hand); after that it is gone. A hand that comes
  // back inside the hold simply goes on. Hands are told apart by their side (label / handedness / side), else by place in the list.
  function createHandCoast(opts) {
    const hold = (opts && opts.hold) || 380, seen = new Map();
    const keyOf = (h, i) => String((h && (h.side || h.label || h.handedness || h.hand)) || i);
    return {
      hold,
      push(hands, tMs) {
        const list = Array.isArray(hands) ? hands.slice(0, 2) : [], have = new Set(), outL = [];
        list.forEach((h, i) => { if (!h) return; const k = keyOf(h, i); have.add(k); seen.set(k, { h, at: tMs }); outL.push(h); });
        for (const [k, s] of seen) {
          if (have.has(k)) continue;
          const age = tMs - s.at;
          if (age > hold || outL.length >= 2) { seen.delete(k); continue; }
          outL.push(Object.assign({}, s.h, { coast: true, fade: clamp(1 - age / hold, 0, 1) }));
        }
        return outL;
      },
      clear() { seen.clear(); },
    };
  }

  return { MSG, ACK, DEFAULT_WORLD, COPY, BEATS, KINDS, TRANSITIONS, WAY_IN, transitionFor, transitionDur, quantise, cleanScore, scoreTier, scoreShown, cleanCmd, createDirector, createGifters, IDLE, BS, createIdle, createHandCoast, blinkAmount, clamp, lerp, ss, text };
});
