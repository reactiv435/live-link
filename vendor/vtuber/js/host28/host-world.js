// HOST WORLDS (Show 3.1 playtest fix, 18 Dec): every Mask world, visualizer and Journey visual as the BACKGROUND LAYER
// behind a 3D or classic host. Until now those were drawn only by the Mask's own picture, so with Melanie, the
// Scientist or Ryo on stage only the venues and plates could play.
//
// Nothing is ported. This file owns a SECOND Mask renderer (mask/mask-live.js) on a canvas of its own, #hostworld,
// put UNDER the host's canvas (#stage, see-through where the host is not). It is switched to `setWorldOnly(true)`:
// the same world code runs (mask/v9/worlds.js, worlds-dec9.js, js/v9/world3d-host.js, the Visualizers of
// mask/mask-fx.js, the Journey visuals), the Mask's face is simply never drawn. The page stacks, back to front:
//     #hostworld (the world, opaque)  ->  #stage (the host)  ->  hand fire / boss layer  ->  gifts, HUD, names
// which is the same page structure OBS already captures (one Browser Source, no new source, no alpha change:
// the page is opaque exactly where the world is, as it is with a venue).
//
// The avatar message says what plays (js/logic.js): hostWorld = a Mask background id, hostViz = a Visualizer on top
// of it, hostVisual = a Journey visual on top of it. No hostWorld = nothing of this file runs and no canvas exists.
//
// BUDGET (owner: backgrounds about 4 ms a frame, little free memory): the world's cost per frame is measured. When
// it stays over the budget the WORLD's resolution steps down (1 -> 0.75 -> 0.5 of 720 x 1280), never the host's.
// The step is remembered for this PC. Leaving a world frees its renderer and the 3D engine after a few seconds.
(function (root) {
  'use strict';
  const doc = root.document;
  const L = root.VTLogic || null;
  const BASE = { short: 720, long: 1280 }, STEPS = [1, 0.75, 0.5];
  const BUDGET = { ms: 4, over: 5.5, holdMs: 4000, settleMs: 6000 };
  const KEY = 'rv-hostworld-step';
  const now = () => root.performance.now();

  /** pure: what the avatar message asks of this layer (null = nothing) */
  function wanted(a) {
    if (!a || a.on !== true || a.mask === true || typeof a.hostWorld !== 'string' || !a.hostWorld) return null;
    return { bg: a.hostWorld, viz: typeof a.hostViz === 'string' ? a.hostViz : '', visual: typeof a.hostVisual === 'string' ? a.hostVisual : '' };
  }
  /** pure: the page's layers, back to front (tests/show31-host-worlds.test.js holds this order) */
  const ORDER = Object.freeze(['hostworld', 'stage', 'effects', 'overlays']);
  /** pure: the next resolution step for a measured cost; never below the last step */
  function nextStep(step, ms, overForMs) {
    if (!(ms > BUDGET.over) || !(overForMs >= BUDGET.holdMs)) return step;
    return Math.min(STEPS.length - 1, step + 1);
  }
  /** pure: the canvas size for a page and a step (even numbers, the Mask's own limits) */
  function sizeFor(w, h, step) {
    const k = Math.min(1, BASE.short / Math.min(w, h), BASE.long / Math.max(w, h)) * (STEPS[step] || 1);
    return { width: Math.max(2, Math.round(w * k / 2) * 2), height: Math.max(2, Math.round(h * k / 2) * 2) };
  }

  const S = {
    want: null, canvas: null, still: null, mask: null, making: false, error: '', failAt: -1e9, fails: 0,
    applied: { bg: '', viz: '', visual: '', mode: '' }, drawn: false, shown: false,
    step: 0, ms: 0, overSince: 0, madeAt: 0, drops: 0, draws: 0, leaveTimer: 0, neutral: undefined, fed: false, heardAt: -1e9,
  };
  try { const s = Number(root.localStorage.getItem(KEY)); if (s === 1 || s === 2) S.step = s; } catch (e) { /* this session only */ }

  function pageSize() {
    const dpr = root.devicePixelRatio || 1;
    return [Math.max(2, Math.round((root.innerWidth || 1080) * dpr)), Math.max(2, Math.round((root.innerHeight || 1920) * dpr))];
  }
  function element(id, z) {
    const c = doc.createElement('canvas');
    c.id = id; c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;background:#000;z-index:' + z;
    doc.body.insertBefore(c, doc.body.firstChild);
    return c;
  }
  /** a face the Mask can stand on when this PC has no saved resting face (it is never drawn: the world only needs a head). Upright, as a camera sees it: y runs down in both */
  function syntheticFace() {
    const UV = root.VTFaceCanonical && root.VTFaceCanonical.UV, lm = new Float32Array(478 * 3);
    for (let i = 0; i < 468; i++) {
      const u = UV ? UV[i * 2] : 0.5 + 0.3 * Math.cos(i), v = UV ? UV[i * 2 + 1] : 0.5 + 0.3 * Math.sin(i), dx = u - 0.5, dy = v - 0.5;
      lm[i * 3] = 0.5 + dx * 0.5; lm[i * 3 + 1] = 0.5 + dy * 0.5 * 720 / 1280; lm[i * 3 + 2] = -0.12 * Math.max(0, 1 - 4 * (dx * dx + dy * dy));
    }
    const mid = (a, b, i) => { for (let k = 0; k < 3; k++) lm[i * 3 + k] = (lm[a * 3 + k] + lm[b * 3 + k]) / 2; };
    mid(33, 133, 468); mid(263, 362, 473);
    for (let k = 1; k < 5; k++) { for (const base of [468, 473]) { const i = base + k, ang = k * Math.PI / 2; lm[i * 3] = lm[base * 3] + 0.008 * Math.cos(ang); lm[i * 3 + 1] = lm[base * 3 + 1] + 0.008 * Math.sin(ang); lm[i * 3 + 2] = lm[base * 3 + 2]; } }
    return { lm, bs: new Float32Array(52), mat: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), size: { width: 720, height: 1280 } };
  }
  async function neutral() {
    if (S.neutral !== undefined) return S.neutral;
    let n = null;
    try { const r = await root.fetch('/api/vt/mask-rest', { cache: 'no-store' }); n = r.ok ? await r.json() : null; } catch (e) { n = null; }
    S.neutral = n && Array.isArray(n.lm) ? n : null;
    return S.neutral;
  }
  function hold() {      // the last picture stays up while the renderer is made again at a lower resolution (never a black dip)
    const c = S.canvas; if (!c || !S.shown) return;
    try {
      if (!S.still) S.still = element('hostworldStill', -2);
      S.still.width = c.width; S.still.height = c.height;
      S.still.getContext('2d').drawImage(c, 0, 0);
      S.still.style.display = 'block';
    } catch (e) { /* a dip to black then */ }
  }
  function destroy() {
    const m = S.mask, c = S.canvas;
    S.mask = null; S.canvas = null; S.drawn = false; S.shown = false; S.fed = false;
    S.applied = { bg: '', viz: '', visual: '', mode: '' };
    if (m) { try { m.destroy(); } catch (e) { /* gone */ } }
    if (c) c.remove();
  }
  function release(keepEngine) {      // the layer is not wanted: its renderer goes, and the 3D worlds' engine unless the Mask takes it over
    destroy();
    if (S.still) S.still.style.display = 'none';
    if (!keepEngine) { try { root.VTWorld3D?.host?.releaseMask?.(); } catch (e) { /* no engine */ } }
  }
  async function make() {
    if (S.mask || S.making || !S.want || now() - S.failAt < Math.min(30000, 2000 * S.fails)) return;
    if (!root.VTMaskLive || !doc || !doc.body) { S.error = 'the world renderer did not load'; return; }
    S.making = true;
    try {
      const n = await neutral();
      if (!S.want) { S.making = false; return; }
      const [w, h] = pageSize(), sz = sizeFor(w, h, S.step);
      const c = element('hostworld', -1);
      c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (c !== S.canvas) return; S.error = 'the graphics card dropped the world'; destroy(); S.failAt = now(); S.fails++; });
      const first = root.VTMaskLive.create(c, { neutral: n, bsNames: (root.VTMaskWire && root.VTMaskWire.BS_NAMES) || [], width: sz.width, height: sz.height, giftSounds: false, background: 'black', eyeLock: false, v8: false });
      first.setWorldOnly(true);
      if (!n) { const f = syntheticFace(); first.frame(f.lm, f.bs, f.mat, f.size, now()); }
      S.canvas = c; S.mask = first; S.madeAt = now(); S.error = ''; S.fails = 0; S.ms = 0; S.overSince = 0;
    } catch (e) {
      S.error = String(e && e.message ? e.message : e).slice(0, 160); S.failAt = now(); S.fails++;
      destroy();
    }
    S.making = false;
  }
  function applyLook(m) {
    const w = S.want, ap = S.applied;
    if (ap.bg !== w.bg) {
      ap.bg = w.bg;
      try { if (m.switchBackground) { if (!m.switchBackground(w.bg, S.drawn ? {} : { reduced: true })) S.error = 'this world cannot show here'; else S.error = ''; } else m.setBackground(w.bg); } catch (e) { S.error = 'this world cannot show here'; }
    }
    if (ap.visual !== w.visual) { ap.visual = w.visual; try { m.visual(w.visual || null); } catch (e) { /* the world alone */ } }
    if (ap.viz !== w.viz) { ap.viz = w.viz; if (w.viz) { try { m.setVisualizer(w.viz); } catch (e) { /* the Mask's own first one */ } } }
    const mode = w.viz ? 'visualizer' : 'face';
    if (ap.mode !== mode) { ap.mode = mode; try { m.setMode(mode); } catch (e) { /* the world alone */ } }
  }

  /** the song the desk knows about moves the world while the sound meter says nothing (js/v9/song-drive.js) */
  let driven = false;
  function drive(m) {
    const D = root.RVSongDrive, d = D && D.sample ? D.sample(Date.now()) : null, on = !!d && D.leads(d, now() - S.heardAt < 700);
    if (on) { try { m.audio(D.features(d)); } catch (e) { /* the next one */ } }
    else if (driven) { try { m.audio({ bass: 0, mid: 0, high: 0, beat: 0, kick: 0, hit: 0, level: 0, bright: 0 }); } catch (e) { /* the next one */ } }
    driven = on;
  }

  const api = {
    ORDER, STEPS, BUDGET, wanted, nextStep, sizeFor,
    /** js/avatar.js apply(): every avatar message */
    configure(a) {
      const w = wanted(a), was = S.want;
      S.want = w;
      root.clearTimeout(S.leaveTimer); S.leaveTimer = 0;
      if (!w) {
        if (S.canvas) S.canvas.style.display = 'none';
        if (S.still) S.still.style.display = 'none';
        S.shown = false;
        // the Mask itself is coming on stage: it needs the 3D worlds' one engine now; otherwise a short grace for a re-pick
        if (was && (S.mask || S.making)) { if (a && a.mask) release(true); else S.leaveTimer = root.setTimeout(() => { if (!S.want) release(false); }, 6000); }
        return;
      }
      if (!S.mask) make();
    },
    /** js/avatar.js tick(): once per drawn frame, before the host is drawn */
    frame() {
      const m = S.mask, w = S.want;
      if (!w) return false;
      if (!m) { if (!S.making) make(); return false; }
      applyLook(m);
      drive(m);
      const b = now();
      let drew = false;
      try { drew = m.draw() !== false; } catch (e) { S.error = String(e && e.message ? e.message : e).slice(0, 160); drew = false; }
      const t = now(), cost = t - b;
      if (!drew) return false;
      S.draws++; S.drawn = true;
      if (!S.shown) { S.shown = true; S.canvas.style.display = 'block'; if (S.still) S.still.style.display = 'none'; }
      // the budget: the first seconds of a world pay for its making and are not counted
      if (t - S.madeAt > BUDGET.settleMs) {
        S.ms += (cost - S.ms) * 0.04;
        if (S.ms > BUDGET.over) { if (!S.overSince) S.overSince = t; } else S.overSince = 0;
        const step = nextStep(S.step, S.ms, S.overSince ? t - S.overSince : 0);
        if (step !== S.step) api.setStep(step);
      }
      return true;
    },
    /** a lower (or the full) resolution for the world; the host is never touched */
    setStep(step) {
      step = Math.max(0, Math.min(STEPS.length - 1, step | 0));
      if (step === S.step) return false;
      S.step = step; S.drops++;
      try { root.localStorage.setItem(KEY, String(step)); } catch (e) { /* this session only */ }
      if (S.mask) { hold(); destroy(); make(); }
      return true;
    },
    /** js/mask-page.js onAudio: the music as the page hears it (already guarded against the page's own sounds) */
    audio(f) { if (f && f.level > 0.03) S.heardAt = now(); if (driven) return; if (S.mask && S.want && f) { try { S.mask.audio(f); } catch (e) { /* the next one */ } } },
    /** js/mask-page.js Boot.onAny: the 3D worlds' input bus hears the music and the viewers while this layer owns the world */
    message(m) {
      if (!S.mask || !S.want || !m) return;
      if(m.t==='mask-audio' && (root.VTMaskPage?.heroAudioHeld?.()||
          root.VTMaskPage?.venueProgram?.(m.s)===false))m={t:'mask-audio',own:true};
      const bus = root.VTWorld3D && root.VTWorld3D.bus;
      if (bus && (m.t === 'mask-audio' || m.t === 'mask-event')) { try { bus.message(m, now()); } catch (e) { /* one message lost */ } }
    },
    /** true while this layer holds the 3D worlds' engine (js/mask-page.js must not release it) */
    owns: () => !!(S.want && (S.mask || S.making)),
    /** the small picture's layer (js/avatar.js), or null */
    layer: () => (S.shown && S.canvas ? { canvas: S.canvas, mirror: false } : null),
    status() {
      const w = S.want;
      if (!w && !S.mask) return null;
      let st = null; try { st = S.mask ? S.mask.backgroundStatus() : null; } catch (e) { st = null; }
      return { world: w ? w.bg : '', viz: w ? w.viz : '', visual: w ? w.visual : '', state: S.error ? 'failed' : S.shown && !(st && st.pending) ? 'ready' : 'loading', error: S.error,
        step: S.step, scale: STEPS[S.step], w: S.canvas ? S.canvas.width : 0, h: S.canvas ? S.canvas.height : 0, ms: Math.round(S.ms * 100) / 100, drops: S.drops, draws: S.draws };
    },
    _state: S,
  };
  root.RVHostWorld = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
