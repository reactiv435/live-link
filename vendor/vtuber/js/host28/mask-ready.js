// SPEED, THE FIRST MASK (Dec 24). A Mask is about fifty small drawing programs, and the graphics card needs time to prepare
// each of them. Until now the page asked for one, stood still until it was finished and only then asked for the next: 22 to 30
// seconds without a picture for the first Mask or Face Cam of the evening. Here they are prepared before the show, a few at a
// time beside the moving picture, and handed over finished when a Mask is picked.
//   which ones  the Masks' own files are run once on a card that does nothing and only keeps the texts they ask for
//   where       on the Mask's own canvas (a program belongs to one canvas), so nothing is made twice and no memory is added
//   when        before the show only, five seconds after a VTuber stands on the stage; it stops the moment the show goes on
//   how         one line in mask/mask-gl.js program() asks VTMaskGL.create.ready. What is missing or went wrong: made the old way
// Picked before anything is ready: Classic's programs are at least started side by side. Off: RVMaskReady.on = false
(function (root) {
  'use strict';
  const GL = root.VTMaskGL, L = root.VTMaskLive;
  if (!GL || !L) return;
  const IDLE = 1500, CALM = 5000, BEAT = 100, WORK = 1, DONE = 2, GONE = 3;
  const list = [];                // [vertex text, fragment text] of every program the Masks ask for, Classic's own first
  const jobs = new WeakMap();     // graphics context -> { gl, canvas, K, made: [{ p, state }] in the order of the list }
  let silent = null, steps = null, learned = false, classic = 0, calmAt = null, job = null, rest = 0, longest = 0, error = '';
  const now = () => root.performance.now(), ask = (f) => { try { return f() || {}; } catch (e) { return {}; } };
  const oops = (e) => { error = String(e && e.message ? e.message : e).slice(0, 120); };

  /** a graphics card that does nothing */
  function nothing() {
    const C = root.WebGL2RenderingContext || {}, none = () => undefined, thing = () => ({});
    const t = { isContextLost: () => false, getError: () => 0, getParameter: () => 0, getQueryParameter: () => false, getAttribLocation: () => 0, getUniformLocation: thing,
      checkFramebufferStatus: () => C.FRAMEBUFFER_COMPLETE, getExtension: (n) => (/color_buffer/.test(n) ? {} : null) };
    return new Proxy(t, { get: (o, k) => (k in o || typeof k !== 'string' ? o[k] : (o[k] = /^[A-Z][A-Z0-9_]*$/.test(k) ? C[k] : /^create/.test(k) ? thing : none)) });
  }
  /** the flat plan of a face (as mask/mask-live.js bindSkin has it): the programs do not depend on whose face it is */
  function face() {
    const uv = root.VTFaceCanonical.UV, lm = [], x0 = (uv[66] + uv[266]) / 2, w = (uv[526] + uv[724]) / 2 - x0, y0 = (uv[67] + uv[267] + uv[527] + uv[725]) / 4;
    for (let i = 0; i < 468; i++) { const x = (uv[2 * i] - x0) / w - 0.5, y = (y0 - uv[2 * i + 1]) / w; lm.push(x, y, 0.18 * (0.25 - x * x) - 0.09 * y * y); }
    for (let i = 468; i < 478; i++) lm.push(i < 473 ? -0.5 : 0.5, 0, 0);
    return { lm, gaze: [[0, 0], [0, 0]] };
  }
  /** what do the Masks ask for? One small step at a time (a few thousandths of a second each) */
  function* learn() {
    silent = nothing();
    const G = GL.create({ width: 64, height: 114, getContext: () => silent });
    const core = root.VTMaskCore.create({ neutral: face(), bsNames: root.VTMaskWire.BS_NAMES, restR: null, boost: 1 });
    yield;
    root.VTMaskLooks.create(G, core);
    yield;
    G.worldVeil.warm();
    if (root.VTMaskBrain && root.VTMaskBrain.program) root.VTMaskBrain.program(G);      // Classic has a brain too (Dec 24 evening)
    if (root.VTMaskEyes) root.VTMaskEyes.program(G);      // last, because a Mask may start without them (busy below)
    classic = list.length; yield;                      // Classic, and Face Cam, which stands on it
    const H = root.VTMaskHands && root.VTMaskHands.create(G);
    for (let i = 0; H && i < 30 && H.preparePowers() === false; i++) yield;
    // a style makes its programs first and then opens its big pictures. Here the pictures are shut: it stops right there
    const shut = new Proxy({}, { get() { throw new Error('shut'); } }), V = root.VTMaskV9 && root.VTMaskV9.create(G, { assets: shut }), hosts = (root.VTHostMasks && root.VTHostMasks.NAMES) || [];
    let oneHost = false;                               // the private hosts' Masks share theirs: one that is allowed here is enough
    for (const head of V ? [null, core] : []) {
      if (head) try { V.setCore(head); } catch (e) { /* stopped at its pictures */ }
      for (const s of V.STYLES) {
        if (s === 'classic' || (oneHost && hosts.includes(s))) continue;
        try { if (V.setStyle(s) && hosts.includes(s)) oneHost = true; } catch (e) { /* stopped at its pictures */ }
        yield;
      }
    }
  }
  function step() {
    if (learned) return;
    steps = steps || learn();
    try { learned = steps.next().done === true; } catch (e) { learned = true; oops(e); }      // (with what it has: the rest is made the old way)
  }

  function open(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: true, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });      // word for word as mask/mask-gl.js asks for it
    if (!gl || gl.isContextLost()) return null;
    let j = jobs.get(gl);
    if (!j) {
      jobs.set(gl, j = { gl, canvas, K: gl.getExtension('KHR_parallel_shader_compile'), made: [] });
      canvas.addEventListener('webglcontextlost', () => { jobs.delete(gl); if (job && job.gl === gl) job = null; });
    }
    return j;
  }
  /** started, and nothing asked: the card works beside the picture */
  function begin(j, i) {
    const gl = j.gl, p = gl.createProgram();
    [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((type, n) => { const s = gl.createShader(type); gl.shaderSource(s, list[i][n]); gl.compileShader(s); gl.attachShader(p, s); });
    gl.linkProgram(p); j.made[i] = { p, state: WORK };
  }
  /** one that the card says is finished: its answers are fetched now, so that nobody has to wait for them later */
  function settle(j) {
    const gl = j.gl, m = j.made.find((x) => x.state === WORK && gl.getProgramParameter(x.p, j.K.COMPLETION_STATUS_KHR));
    if (!m) return;
    if (gl.getProgramParameter(m.p, gl.LINK_STATUS)) { gl.getUniformLocation(m.p, 'uTime'); m.state = DONE; } else { gl.deleteProgram(m.p); m.state = GONE; }
  }
  const working = (j) => j.made.filter((m) => m.state === WORK).length;
  const finished = (j) => !!j && learned && j.made.length === list.length && !working(j);

  /** before the show, a VTuber on the stage, no Mask made or wanted, nothing big going on */
  function calm() {
    const a = ask(() => root.VTBoot.latest('avatar')), P = ask(() => root.VTMaskPage.debug), h = ask(() => root.RVStageHold.status());
    if (a.on !== true || a.mask || !P.canvas || P.mask || (P.S && P.S.making) || root.document.hidden || root.VTFaceTfRunning) return false;
    if (h.mode && (h.mode !== 'clear' || !/^hero:/.test(h.look))) return false;
    const g = ask(() => root.RVMochiLive.status()), song = ask(() => root.VTBoot.latest('v8-show')).s;
    if (g.testLive === true || g.n > (g.test || 0) || (song && song.onAir === true)) return false;
    return [ask(() => root.VTShowPage.status()), ask(() => root.VTShowAny.status())].every((s) => !s.running && (!s.state || s.state === 'off'));
  }
  function beat() {
    if (!api.on || rest-- > 0) return;
    rest = 0; const from = now();
    try {
      const canvas = ask(() => root.VTMaskPage.debug).canvas;
      if (job && job.canvas === canvas && (!job.K || finished(job))) return;      // all of it is ready: nothing left to do
      if (!calm()) { calmAt = null; rest = 4; return; }      // (during a show: one short look every half second)
      if (calmAt === null) calmAt = now();
      if (now() - calmAt < CALM) return;
      step();
      job = open(canvas);
      if (!job || !job.K) return;                      // (a card that cannot work beside the picture: the old way)
      settle(job);
      const most = Math.max(1, Math.min(3, Math.floor(((root.navigator && root.navigator.hardwareConcurrency) || 4) / 4)));
      for (let i = job.made.length, n = working(job); i < list.length && n < most; i++, n++) begin(job, i);
    } catch (e) { oops(e); calmAt = null; } finally { longest = Math.max(longest, now() - from); }
  }
  /** a Mask is wanted now: whatever Classic still needs is started side by side, not one after the other */
  function hurry(canvas) {
    if (!api.on || !canvas) return null;
    while (!classic && !learned) step();
    const j = open(canvas);
    for (let i = 0; j && i < classic; i++) if (!j.made[i]) begin(j, i);
    return j;
  }

  /** the saved look while the show is Off: nobody waits, so the desk must be idle first, then one small step at a time.
   *  Every press stops it for a moment. On is pressed: the rest at once */
  async function gently(canvas) {
    const look = () => ask(() => root.VTBoot.latest('avatar')), off = () => look().on === false;
    let said = JSON.stringify(look()), since = now(), j = null;
    while (api.on && canvas && off()) {
      if (look().mask !== true) return null;           // he picked something else: no more of it
      const s = JSON.stringify(look());
      if (s !== said) { said = s; since = now(); }
      if (now() - since >= IDLE) {
        if (!classic && !learned) step();
        else {
          j = j || open(canvas);
          if (!j || !j.K || j.gl.isContextLost()) break;
          let i = 0; while (i < classic && j.made[i]) i++;
          if (i >= classic) break;
          begin(j, i);
        }
      }
      await new Promise((r) => root.setTimeout(r, 16));
    }
    return hurry(canvas);
  }

  GL.create.ready = (gl, vs, fs) => {
    if (gl === silent) { list.push([vs, fs]); return {}; }
    const j = api.on && jobs.get(gl), m = j && j.made.find((x, i) => x.state < GONE && list[i][1] === fs && list[i][0] === vs);
    if (!m) return null;
    const was = m.state; m.state = GONE;               // handed out once: two of a kind stay two programs
    return was === WORK && !gl.getProgramParameter(m.p, gl.LINK_STATUS) ? null : m.p;      // (a refused one is made again the old way, which says why)
  };
  /** still being worked on beside the picture: whoever can do without it for a moment need not wait */
  GL.create.busy = (gl, vs, fs) => {
    const j = api.on && jobs.get(gl), m = j && j.K && j.made.find((x, i) => x.state === WORK && list[i][1] === fs && list[i][0] === vs);
    return !!m && !gl.getProgramParameter(m.p, j.K.COMPLETION_STATUS_KHR);
  };
  const make = L.create;
  L.create = function (canvas, o) { try { hurry(canvas); } catch (e) { oops(e); } return make.call(this, canvas, o); };

  const api = root.RVMaskReady = {
    on: true,
    /** for js/mask-page.js make(): waits, with the picture moving, until Classic's programs are finished on this canvas */
    async before(canvas, most = 20000) {
      try {
        const j = await gently(canvas), end = now() + most;
        while (j && j.K && now() < end && !j.gl.isContextLost() && j.made.some((m, i) => i < classic && m.state === WORK)) { settle(j); await new Promise((r) => root.setTimeout(r, 16)); }
      } catch (e) { oops(e); }
    },
    status: () => ({ on: api.on, known: list.length, classic, started: job ? job.made.length : 0, finished: job ? job.made.length - working(job) : 0, done: finished(job) && job.canvas === ask(() => root.VTMaskPage.debug).canvas, longest: Math.round(longest), error }),
  };
  root.setInterval(beat, BEAT);
})(typeof window !== 'undefined' ? window : globalThis);
