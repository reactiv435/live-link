// V9 JOURNEY (Saturday show pack, task J, Dec 4 2026): THE VISUAL SYSTEMS the Mask's face transforms into. A visual is a
// full-frame picture drawn into the Mask's own HDR scene (mask/mask-gl.js) in the place of the face: the worlds' pattern
// (mask/v9/worlds.js): prep / state / hook, programs compiled off the frame, a 'fail' keeps the picture that is on (the
// face) and warns once. Nothing here is made until a visual is asked for; never asked = the Mask exactly as before.
//
//   VTMaskJourney.register(name, { label, fs, tf })     a visual's own file adds itself (journey-wormhole.js, -ember.js, -chrome.js):
//                                                       fs = the body of its fragment shader (after PRE below), tf = the face
//                                                       transform that opens and closes it (js/v9/face-tf-engine.js KINDS)
//   const J = VTMaskJourney.create(G)                   G = the Mask's VTMaskGL
//   J.prep(name)                                        start compiling it now (no frame pays for it)
//   J.state(name) -> 'ready' | 'wait' | 'fail'
//   J.hook(name, t, dt, { audio, kicks, hits, live, centre }) -> draw | null
//                                                       once a frame while it is on: the drawing function mask-looks.js calls
//                                                       right after its own background (scene.bgx), or null while it cannot draw
//                                                       (the face stays). audio = the frame's features, kicks / hits = [[age s,
//                                                       strength], ...] newest first, live = music is really arriving,
//                                                       centre = where the face sits ([x, y] 0..1, y UP, the scene's own)
//   J.leave()                                           the visual went away: its clocks start fresh next time
//   J.stats()
// THE MUSIC (VTMaskJourney.MUSIC, pure, tested): one small state per Mask turns the frame's features into what every visual
// reads: a FLOW clock that runs faster on loud music and never stops (no music = a gentle drift), a slow breath of the bass,
// the music's energy 0..1, the kicks as eight (age, strength) pairs, the age of the last big hit. Every number finite.
// ONE PROGRAM AT A TIME (fix round 1, I-1): however many visuals are asked for, only one is ever compiling; the others
// queue and each starts no sooner than COMPILE_GAP ms after the one before it STARTED and only once that one is done.
// QUALITY (fix round 1, I-2): each visual has two levels (uniform uQ: 1 = full, 0 = lighter: fewer sheets / march steps /
// octaves). While a visual is on, its own GPU time is measured (EXT_disjoint_timer_query_webgl2, one query in flight;
// without it the time between frames); a window that runs over the budget steps it DOWN, and it never steps back up
// while that visual stays on (a fresh showing starts at full again). VTMaskJourney.FORCE_Q = 0 | 1 pins it (tools).
// LIGHT RULES: a visual never flashes the whole frame (its kick light is a thin ring or a local glow, capped in the shader),
// so it asks the flash ledger nothing; brand colours only (black, crimson, chrome, gold, ember orange).
(function (root) {
  'use strict';
  const fin = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const VISUALS = Object.create(null), ORDER = [];
  function register(name, def) {
    if (typeof name !== 'string' || !def || typeof def.fs !== 'string') return false;
    if (!VISUALS[name]) ORDER.push(name);
    VISUALS[name] = { label: def.label || name, fs: def.fs, tf: def.tf || 'portal', about: def.about || '' };
    return true;
  }
  const has = (n) => typeof n === 'string' && Object.prototype.hasOwnProperty.call(VISUALS, n);

  // ------------------------------------------------------------------------------------------------ the shared shader head
  const PRE = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform float uTime, uFlow, uBass, uMid, uHigh, uBeat, uLevel, uAspect, uIn, uMus, uBreath, uKickE, uHitAge, uSeed, uQ;
  uniform vec2 uRes, uCentre; uniform vec2 uKick[8];
  const vec3 CRIM = vec3(1.0, 0.045, 0.10), EMB = vec3(1.0, 0.33, 0.04), GOLD = vec3(1.0, 0.68, 0.20), CHR = vec3(0.88, 0.855, 0.82);
  const float TAU = 6.28318530718;
  float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fbm(vec2 x) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(x); x = mat2(1.6, 1.2, -1.2, 1.6) * x + vec2(17.3, 9.1); a *= 0.5; } return s; }
  float fbm3(vec2 x) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * n2(x); x = mat2(1.6, 1.2, -1.2, 1.6) * x + vec2(17.3, 9.1); a *= 0.5; } return s; }
  float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  `;

  // ------------------------------------------------------------------------------------------------ the music's touch (pure)
  // What a visual reads, from the frame's features. No allocation in step(); every output finite; time going back or a
  // jump = one calm frame. Without music (live false, or the feed a flat line) the FLOW still drifts (QUIET_FLOW a second)
  // and everything else eases to rest, so a visual moves gently and never stands still.
  const MUSIC = {
    QUIET_FLOW: 0.32, LOUD_FLOW: 1.55, KICK_FLOW: 0.5, ENERGY_UP: 2.2, ENERGY_DOWN: 0.7, BREATH_UP: 9, BREATH_DOWN: 2.6,
    make() { return { t: -1, flow: 0, energy: 0, breath: 0, kickE: 0, hitAge: 99, since: 0, kick: new Float32Array(16), a: { bass: 0, mid: 0, high: 0, beat: 0, level: 0 } }; },
    reset(m) { m.t = -1; m.flow = 0; m.energy = 0; m.breath = 0; m.kickE = 0; m.hitAge = 99; m.since = 0; m.kick.fill(0); for (let i = 0; i < 8; i++) m.kick[i * 2] = 99; return m; },
    /** one frame: t (s), the features (or null), kicks / hits = [[age, strength], ...], live = the music really arrives */
    step(m, t, A, kicks, hits, live) {
      const tt = fin(t, 0, 0, 1e7);
      let dt = m.t < 0 ? 1 / 60 : tt - m.t; if (!(dt > 0) || dt > 0.25) dt = dt > 0.25 ? 1 / 30 : 0;
      m.t = tt; m.since += dt;
      const on = !!live && !!A, a = m.a;
      a.bass = on ? fin(A.bass, 0, 0, 1.5) : 0; a.mid = on ? fin(A.mid, 0, 0, 1.5) : 0; a.high = on ? fin(A.high, 0, 0, 1.5) : 0; a.beat = on ? fin(A.beat, 0, 0, 1.5) : 0; a.level = on ? fin(A.level, 0, 0, 1.5) : 0;
      let ke = 0;
      for (let i = 0; i < 8; i++) {
        const k = on && kicks && kicks[i] ? kicks[i] : null, age = k ? fin(k[0], 99, 0, 99) : 99, s = k ? fin(k[1], 0, 0, 1.5) : 0;
        m.kick[i * 2] = age; m.kick[i * 2 + 1] = s; ke += s * Math.exp(-age * 5.5);
      }
      m.kickE = Math.min(1.25, ke);
      m.hitAge = on && hits && hits[0] ? fin(hits[0][0], 99, 0, 99) : 99;
      const want = on ? Math.min(1, Math.max(0, (a.level - 0.12) * 1.5 + a.bass * 0.35)) : 0;
      m.energy += (want - m.energy) * Math.min(1, dt * (want > m.energy ? MUSIC.ENERGY_UP : MUSIC.ENERGY_DOWN));
      m.breath += (a.bass - m.breath) * Math.min(1, dt * (a.bass > m.breath ? MUSIC.BREATH_UP : MUSIC.BREATH_DOWN));
      m.flow += dt * (MUSIC.QUIET_FLOW + (MUSIC.LOUD_FLOW - MUSIC.QUIET_FLOW) * m.energy + MUSIC.KICK_FLOW * m.kickE);
      if (m.flow > 4096) m.flow -= 4096;      // (the shaders only ever use it through periodic functions and small offsets)
      return m;
    },
  };

  // ------------------------------------------------------------------------------------------------ the quality step (pure)
  // GPU_MS: the mean of a window of the visual's own GPU times that is too much (the time between
  // frames is used only where the GPU cannot be timed: feedGap). SKIP = samples ignored after it comes on (the transform is running).
  const QUALITY = {
    GPU_MS: 3.4, WINDOW: 12, SKIP: 20,
    // (fix round 2) without a GPU timer the time between frames is judged against THIS page's own pace, never a fixed
    // number: the median gap of the first BASE_MS of the showing x GAP_K, and GAP_NEED slow windows in a row (a steady
    // 30 fps page stays full; one hitch does not step it down)
    BASE_MS: 1000, BASE_MIN: 8, GAP_K: 1.35, GAP_NEED: 2,
    make() { return { q: 1, n: 0, sum: 0, seen: 0, steps: 0, last: 0, base: 0, bs: [], bsum: 0, over: 0 }; },
    reset(s) { s.q = 1; s.n = 0; s.sum = 0; s.seen = 0; s.last = 0; s.base = 0; s.bs = []; s.bsum = 0; s.over = 0; return s; },
    /** one sample (ms) against a limit -> true = it stepped down just now */
    feed(s, ms, limit) {
      if (!(ms >= 0) || !Number.isFinite(ms) || s.q <= 0) return false;
      if (s.seen++ < QUALITY.SKIP) return false;
      s.sum += Math.min(ms, 250); s.n++;
      if (s.n < QUALITY.WINDOW) return false;
      const mean = s.sum / s.n; s.n = 0; s.sum = 0; s.last = mean;
      if (mean > limit) { s.q = 0; s.steps++; return true; }
      return false;
    },
    /** (fix round 2) one time between two frames (ms), no GPU timer -> true = it stepped down just now */
    feedGap(s, ms) {
      if (!(ms > 0) || !Number.isFinite(ms) || s.q <= 0) return false;
      if (s.seen++ < QUALITY.SKIP) return false;
      const g = Math.min(ms, 250);
      if (!s.base) {      // this page's own pace first
        s.bs.push(g); s.bsum += g;
        if (s.bsum >= QUALITY.BASE_MS && s.bs.length >= QUALITY.BASE_MIN) { const a = s.bs.slice().sort((x, y) => x - y); s.base = a[a.length >> 1]; s.bs = []; }
        return false;
      }
      s.sum += g; s.n++;
      if (s.n < QUALITY.WINDOW) return false;
      const mean = s.sum / s.n; s.n = 0; s.sum = 0; s.last = mean;
      if (mean > s.base * QUALITY.GAP_K) { if (++s.over >= QUALITY.GAP_NEED) { s.q = 0; s.steps++; return true; } } else s.over = 0;
      return false;
    },
  };
  const COMPILE_GAP = 250;

  function create(G) {
    const gl = G.gl, progs = {}, pend = {}, bad = {}, queue = [], Q = QUALITY.make(), wall = () => Date.now();   // the real clock on purpose: a page whose performance.now is driven by a test still spaces its compiles
    let startedAt = -1e9, TQ, tq = null, lastWall = 0;
    const M = MUSIC.reset(MUSIC.make()), C = new Float32Array([0.5, 0.62]), RES = new Float32Array(2);
    let KHR, warned = false, cur = null, onAt = 0, seed = 0, clock = 0, drawn = 0;
    function wrap(p) {
      const locs = new Map(), loc = (n) => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(p, n)); return locs.get(n); };
      return {
        p, use() { gl.useProgram(p); return this; },
        u(n, v) { const l = loc(n); if (l === null) return this; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else gl.uniform4fv(l, v); return this; },
        uv2(n, arr) { const l = loc(n); if (l !== null) gl.uniform2fv(l, arr); return this; },
      };
    }
    function fail(n, why) { bad[n] = String(why).slice(0, 400); if (!warned) { warned = true; if (root.console) root.console.warn('V9 JOURNEY: ' + n + ' cannot be drawn (the face stays):', bad[n]); } }
    function start(n) {
      if (progs[n] || pend[n] || bad[n] || !has(n)) return;
      // one at a time: another is compiling (or has only just started) = this one waits its turn
      if (Object.keys(pend).length || wall() - startedAt < COMPILE_GAP) { if (!queue.includes(n)) queue.push(n); return; }
      const qi = queue.indexOf(n); if (qi >= 0) queue.splice(qi, 1);
      startedAt = wall();
      if (KHR === undefined) { try { KHR = gl.getExtension('KHR_parallel_shader_compile') || null; } catch (e) { KHR = null; } }
      try {
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
        const vs = sh(gl.VERTEX_SHADER, G.FS_TRI), fs = sh(gl.FRAGMENT_SHADER, PRE + VISUALS[n].fs), p = gl.createProgram();
        gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
        pend[n] = { p, vs, fs };
      } catch (e) { fail(n, e && e.message ? e.message : e); }
    }
    function poll(n) {
      const q = pend[n]; if (!q) return;
      if (KHR && !gl.getProgramParameter(q.p, KHR.COMPLETION_STATUS_KHR || 0x91B1)) return;      // still compiling: asked again next frame
      delete pend[n];
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) { fail(n, 'link: ' + gl.getProgramInfoLog(q.p) + ' ' + (gl.getShaderInfoLog(q.fs) || '')); return; }
      progs[n] = wrap(q.p);
    }
    /** whatever is compiling is asked if it is done; then the next in the queue may start */
    function turn() { for (const k of Object.keys(pend)) poll(k); if (queue.length && !Object.keys(pend).length) start(queue[0]); }
    function prep(n) { if (!has(n)) return false; turn(); start(n); return true; }
    function state(n) { if (!has(n)) return 'fail'; if (bad[n]) return 'fail'; turn(); start(n); return bad[n] ? 'fail' : progs[n] ? 'ready' : 'wait'; }
    /** mask-looks.js calls this right after its own background: the visual over the whole frame, in the HDR scene */
    function draw() {
      const P = cur ? progs[cur] : null; if (!P) return;
      measure();
      const F = root.VTMaskJourney ? root.VTMaskJourney.FORCE_Q : null, q = F === 0 || F === 1 ? F : Q.q;
      let timing = false;
      if (TQ && !tq) { try { tq = gl.createQuery(); gl.beginQuery(TQ.TIME_ELAPSED_EXT, tq); timing = true; } catch (e) { tq = null; TQ = null; } }
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      try {
      RES[0] = G.W; RES[1] = G.H;
      const a = M.a;
      P.use().u('uTime', clock).u('uFlow', M.flow).u('uBass', a.bass).u('uMid', a.mid).u('uHigh', a.high).u('uBeat', a.beat).u('uLevel', a.level)
        .u('uAspect', G.W / G.H).u('uIn', Math.max(0, clock - onAt)).u('uMus', M.energy).u('uBreath', M.breath).u('uKickE', M.kickE).u('uHitAge', M.hitAge).u('uSeed', seed)
        .u('uRes', RES).u('uCentre', C).uv2('uKick', M.kick).u('uQ', q);
      G.fsTri();
      } finally { gl.depthMask(true); if (timing) { try { gl.endQuery(TQ.TIME_ELAPSED_EXT); } catch (e) { tq = null; TQ = null; } } }
      drawn++;
    }
    /** the last timed draw's answer, if it has come (never waited for); without a GPU timer: the time between frames */
    function measure() {
      const w = wall(), gap = lastWall ? w - lastWall : 0; lastWall = w;
      if (TQ === undefined) { try { TQ = gl.getExtension('EXT_disjoint_timer_query_webgl2') || null; } catch (e) { TQ = null; } }
      if (!TQ) { if (gap > 0 && gap < 250 && QUALITY.feedGap(Q, gap)) said(); return; }
      if (!tq) return;
      try {
        if (!gl.getQueryParameter(tq, gl.QUERY_RESULT_AVAILABLE)) return;
        const bad2 = gl.getParameter(TQ.GPU_DISJOINT_EXT), ns = gl.getQueryParameter(tq, gl.QUERY_RESULT);
        gl.deleteQuery(tq); tq = null;
        if (!bad2 && QUALITY.feed(Q, ns / 1e6, QUALITY.GPU_MS)) said();
      } catch (e) { tq = null; TQ = null; }
    }
    function said() { if (root.console) root.console.info('V9 JOURNEY: ' + cur + ' runs lighter from here (its frames ran over: ' + Q.last.toFixed(1) + ' ms)'); }
    function hook(n, t, dt, x) {
      clock = fin(t, clock, 0, 1e7);
      if (!has(n)) { leave(); return null; }
      if (state(n) !== 'ready') return null;
      if (cur !== n) { cur = n; onAt = clock; seed = (seed + 1) % 97; MUSIC.reset(M); QUALITY.reset(Q); lastWall = 0; }
      const X = x || {};
      MUSIC.step(M, clock, X.audio || null, X.kicks || null, X.hits || null, X.live !== false);
      if (X.centre) { const k = Math.min(1, fin(dt, 1 / 30, 0, 0.25) * 1.6); C[0] += (fin(X.centre[0], 0.5, 0.2, 0.8) - C[0]) * k; C[1] += (fin(X.centre[1], 0.62, 0.3, 0.8) - C[1]) * k; }      // (it follows his head slowly: he steers the picture, it never jumps)
      return draw;
    }
    function leave() { if (cur) { cur = null; MUSIC.reset(M); QUALITY.reset(Q); lastWall = 0; } }
    return { prep, state, hook, leave, stats: () => ({ on: cur, since: cur ? clock - onAt : 0, drawn, compiled: Object.keys(progs), pending: Object.keys(pend), queued: queue.slice(), quality: Q.q, steps: Q.steps, ms: Q.last, timer: TQ ? 'gpu' : 'frames', broken: Object.keys(bad), errors: Object.assign({}, bad), energy: M.energy, flow: M.flow }) };
  }

  root.VTMaskJourney = { create, register, has, MUSIC, QUALITY, COMPILE_GAP, FORCE_Q: null, PRE, VISUALS, list: () => ORDER.slice(), label: (n) => (has(n) ? VISUALS[n].label : ''), tfOf: (n) => (has(n) ? VISUALS[n].tf : 'scan') };
  if (typeof module === 'object' && module && module.exports) module.exports = root.VTMaskJourney;
})(typeof window !== 'undefined' ? window : globalThis);
