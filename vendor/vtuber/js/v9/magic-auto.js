// SHOW 3.1 PLAYTEST FIX (Dec 18): MAGIC AUTO, the one master switch, and the FIRE BENDER reader.
// Pure UMD: the logic has no DOM and no clock of its own (node tests: tests/show31-magic-*.test.js). Loaded on the desk
// (vtuber.html) and on the stage (avatar.html).
//
// THE MASTER SWITCH (ON unless he switched it off; kept in this window: localStorage 'rv-magic-auto')
//   window.RVMagicAuto.on            true | false  (read it any time; on the stage it follows the desk's avatar message)
//   window.RVMagicAuto.set(on)       switch it (the desk); window.RVMagicAuto.toggle()
//   window event 'rv-magic-auto'     CustomEvent, detail { on, source: 'desk' | 'stage' }: fired on every change
//   window.RVMagicAuto.plan(ctx)     what Auto arms for a stage mode (pure; the table in review/playtest-fix/magic/TRIGGER-MAP.md)
// With Auto on and tracking running, every expression and gesture trigger is armed in every stage mode (3D host, Mask,
// Face Cam). A manual button still fires its effect; a trigger he switches off by hand stays off until he switches it on
// again or presses the master again. Nothing starts locked.
//
// THE FIRE BENDER (Fire mode; js/v9/fx-hand-powers.js draws it with its own flame, breath and shockwave)
//   const b = RVMagicAuto.createBender();
//   const r = b.step(t, hands);      hands: [{ id, x, y, vx, vy, open, fist, seen, push }]  picture heights from the middle of the picture, y UP, per second
//   r.hands   Map id -> { heat 0..1 (flame on the hand, scaled by its motion and how high it is held), charge 0..1 }
//   r.events  [{ type: 'blast' | 'burst' | 'wave', id, x, y, dx, dy, power }]
//     blast   an OPEN palm thrust (fast, and it travelled): fire leaves the palm the way the palm went, stronger when faster
//     burst   a FIST held (the charge builds) then OPENED: a burst from that hand, as strong as the charge
//     wave    BOTH open palms thrust within a moment of each other: one wide wave
//   Flames rise with raised open hands and die when the hands drop, close or leave. Talking hands do not fire: a blast
//   needs speed AND distance AND an open palm, every move has a cooldown, and no two shots come within `gap` seconds.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.RVMagicAuto = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ss = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const STORE = 'rv-magic-auto', EVENT = 'rv-magic-auto';

  // ------------------------------------------------------------------ the master switch
  // SENSITIVITY (owner, Dec 18: "very eager"): three steps, WILD unless he backs it off. window.RVMagicAuto.level,
  // .setLevel('calm' | 'lively' | 'wild'), .cycleLevel(); the same event carries detail.level. Kept as 'rv-magic-level'.
  const LEVELS = ['calm', 'lively', 'wild'], LEVEL_STORE = 'rv-magic-level';
  let on = true, source = 'desk', level = 'lively';      // (owner, Dec 18, later: default Lively)
  try { if (root.localStorage && root.localStorage.getItem(STORE) === '0') on = false; } catch (e) { /* a private window: on */ }
  try { const v = root.localStorage && root.localStorage.getItem(LEVEL_STORE); if (LEVELS.includes(v)) level = v; } catch (e) { /* lively */ }
  function announce() {
    try { if (root.dispatchEvent && typeof root.CustomEvent === 'function') root.dispatchEvent(new root.CustomEvent(EVENT, { detail: { on, level, source } })); } catch (e) { /* no listeners */ }
  }
  function setLevel(v, from) {
    if (!LEVELS.includes(v)) return level;
    source = from === 'stage' ? 'stage' : 'desk';
    if (v === level) return level;
    level = v;
    if (source === 'desk') { try { if (root.localStorage) root.localStorage.setItem(LEVEL_STORE, level); } catch (e) { /* not kept */ } }
    announce(); return level;
  }
  /** the desk: switch it and keep it */
  function set(v) {
    v = !!v; source = 'desk';
    if (v === on) return on;
    on = v;
    try { if (root.localStorage) root.localStorage.setItem(STORE, on ? '1' : '0'); } catch (e) { /* not kept */ }
    announce(); return on;
  }
  /** the stage: follow the desk's avatar message (`magicAuto: true`; no field = off). Not kept: the desk owns it */
  function follow(v, lv) { v = !!v; source = 'stage'; if (LEVELS.includes(lv) && lv !== level) { level = lv; if (v === on) announce(); } if (v === on) return on; on = v; announce(); return on; }

  /** WHAT AUTO ARMS. ctx: { auto, mode: 'host' | 'mask' | 'facecam', handMode, declined: { key: true } }.
   *  A key he switched off by hand (declined) stays off. Pure. */
  const ARMS = Object.freeze({
    host: ['hands', 'fire', 'kiss'],
    mask: ['hands', 'fire', 'faceMoves'],
    facecam: ['hands', 'fire', 'reactions', 'strong'],
  });
  function plan(ctx) {
    const c = ctx || {}, d = c.declined || {}, out = {};
    const list = ARMS[c.mode] || [];
    for (const k of ['hands', 'fire', 'kiss', 'faceMoves', 'reactions', 'strong']) out[k] = c.auto === true && list.includes(k) && d[k] !== true;
    out.handMode = c.auto === true && !d.hands ? (['flow','space'].includes(c.handMode) ? c.handMode : 'fire') : (c.handMode || 'off');
    return out;
  }

  // ------------------------------------------------------------------ the fire bender
  // The numbers, against what the rig already measures (js/v9/hand-powers.js PARAMS, picture heights a second):
  //   trails start at 0.42 and a clap closes at 0.60: a talking hand lives under ~0.8. A thrust is clearly above: 1.15.
  const BEND = {
    thrust: { on: 1.15, off: 0.55, travel: 0.10, within: 0.30, rest: 0.75 },   // speed in, speed out, heights travelled, s, s per hand
    wave: { window: 0.20, rest: 1.1 },                                          // both palms within this = one wave
    charge: { after: 0.30, full: 1.2, min: 0.25, open: 0.35, leak: 1.6 },       // fist held s before it counts; s to full; least charge that bursts; s to open; leak a second when lost
    heat: { speed0: 0.25, speed1: 1.4, low: 0.02, high: 0.24, up: 9, down: 3.2, drop: -0.36 },
    // FLOW (ribbons): slow, continuous open-hand motion, under a thrust's speed, kept up for `dwell` s; ends `linger` s after the hand settles
    flow: { on: 0.16, off: 0.08, dwell: 0.3, linger: 0.6, mute: 0.5, reach: 0.12 },      // reach: heights the hand must really cover (a talking beat stays inside it)   // y up from the middle of the picture, in picture heights (-0.5 = the bottom edge): below `drop` the fire dies
    gap: 0.25,                                                                  // s between any two shots (as PARAMS.gap)
  };
  // The three steps. CALM = the numbers above (a deliberate thrust). WILD = almost any clear, quick open-hand move
  // fires; cooldowns short. Hysteresis (speed out, travel, one shot per hand per rest) stays in every step: one move, one burst.
  const STEPS = {
    calm: {},
    lively: { thrust: { on: 0.85, off: 0.45, travel: 0.08, within: 0.32, rest: 0.55 }, charge: { after: 0.22, full: 0.95, min: 0.2, open: 0.4, leak: 1.6 }, gap: 0.2 },
    wild: { thrust: { on: 0.62, off: 0.34, travel: 0.06, within: 0.35, rest: 0.4 }, wave: { window: 0.2, rest: 0.8 }, charge: { after: 0.15, full: 0.7, min: 0.15, open: 0.45, leak: 1.6 },
      heat: { speed0: 0.12, speed1: 0.9, low: -0.08, high: 0.16, up: 11, down: 3.2, drop: -0.4 }, flow: { on: 0.12, off: 0.06, dwell: 0.2, linger: 0.7, mute: 0.4, reach: 0.09 }, gap: 0.15 },
  };
  const bendParams = (lv) => ({ ...BEND, ...(STEPS[lv] || {}) });
  /** how much a face reaction's threshold / dwell / cooldown is scaled at a step (1 = as made) */
  const FACE_SCALE = { calm: { level: 1, dwell: 1, rest: 1 }, lively: { level: 0.85, dwell: 0.8, rest: 0.7 }, wild: { level: 0.7, dwell: 0.6, rest: 0.45 } };
  const faceScale = (lv) => (on ? FACE_SCALE[lv || level] : FACE_SCALE.calm) || FACE_SCALE.calm;
  function createBender(params) {
    let P = { ...bendParams(params && params.level ? params.level : level), ...(params || {}) }, pLevel = level;
    const fixed = !!(params && params.level);
    const hs = new Map();
    let last = null, lastShot = -9, waveAt = -9;
    function reset() { hs.clear(); last = null; lastShot = -9; waveAt = -9; }
    function step(t, hands) {
      const events = [], out = new Map();
      if (!fixed && pLevel !== level) { pLevel = level; P = { ...bendParams(level), ...(params || {}) }; }
      if (!Number.isFinite(t)) return { hands: out, events };
      const dt = last === null ? 0 : clamp(t - last, 0, 0.1);
      // Across a verified sparse interval preserve only the same fist's
      // stationary charge. Never extend travel, push or throw history.
      let carry=null;
      if(last!==null&&t-last>.205&&t-last<=.255&&hands?.length===1&&hands[0].sparse){
        const h=hands[0],before=hs.get(h.id);
        if(h.seen&&(h.fist||h.open)&&before?.fistAt===last)carry=before;
      }
      if (last !== null && (t < last || t - last > .205)) { hs.clear(); if(t<last)lastShot=waveAt=-9; }
      last = t;
      const list = Array.isArray(hands) ? hands.filter((h) => h && h.seen!==false && Number.isFinite(h.x + h.y)) : [];
      for (const id of hs.keys()) if (!list.some((h) => h.id === id)) {
        const s = hs.get(id); s.gone = (s.gone || 0) + dt;
        if (s.flow) { s.flow = false; events.push({ type: 'flow-end', id, x: 0, y: 0, dx: 0, dy: 0, power: 0 }); }
        s.heat = Math.max(0, s.heat - dt * P.heat.down); s.charge = 0; s.thrust = null; s.fistFor = 0; s.path=[];s.fistAt=-9;s.zAt=null;
        if (s.gone > 0.5) hs.delete(id);
      }
      const ready = [];
      for (const h of list) {
        let s = hs.get(h.id);
        if (!s) { s = { heat: 0, charge: 0, fistFor: 0, openedAt: -9, thrust: null, shotAt: -9, gone: 0 }; hs.set(h.id, s); }
        if(carry){s.fistFor=carry.fistFor;s.charge=carry.charge;s.fistAt=carry.fistAt;s.shotAt=carry.shotAt;}
        s.gone = 0;
        const vx = Number.isFinite(h.vx) ? h.vx : 0, vy = Number.isFinite(h.vy) ? h.vy : 0, speed = Math.hypot(vx, vy);
        const seen = h.seen !== false, open = !!h.open && seen, fist = !!h.fist && seen;
        // Measure actual displacement BEFORE the fast sample. At 8–15 Hz an
        // entire flick can happen between two reads. Ignore held screen data
        // after a gap and keep projected camera motion out of the measurement.
        const projected = Number.isFinite(h.mx+h.my);
        const path=s.path||(s.path=[]);
        while(path.length && (t-path[0].t>.245 || path[0].projected!==projected))path.shift();
        const prev=path[path.length-1],time=prev?t-prev.t:0;
        const reach=(p)=>!projected||Math.hypot(h.mx-p.mx,h.my-p.my)>.115;
        const dxyz=prev&&time>.006&&reach(prev)?Math.hypot(h.x-prev.x,h.y-prev.y)/time:0;
        const peak=speed>.2||time>=.08&&dxyz<2.4?Math.max(speed,dxyz):speed;
        const start=prev&&time>.006&&time<=.17&&prev.open?prev:h;
        if(!prev||time>0)path.push({t,x:h.x,y:h.y,mx:h.mx,my:h.my,depth:h.depth,projected,open,fist});
        if(!open||!Number.isFinite(h.depth))s.zAt=null;
        else if(!s.zAt&&h.forward>.45&&path.some(p=>p.open&&t-p.t>=.045&&h.depth-p.depth>.21)){
          s.zAt={t,z:h.depth};
        }
        const depthPush=!!s.zAt&&t-s.zAt.t>=.022&&t-s.zAt.t<=.16&&h.depth>=s.zAt.z-.025;
        if(s.zAt&&(depthPush||t-s.zAt.t>.16||h.depth<s.zAt.z-.025))s.zAt=null;
        // HEAT: an open hand burns hotter the faster it moves and the higher it is held; a fist, a dropped or a lost hand cools
        const raised = ss(P.heat.low, P.heat.high, h.y), moving = ss(P.heat.speed0, P.heat.speed1, speed);
        const want = open && h.y > P.heat.drop && raised > 0.02 ? clamp(raised * (0.5 + 0.5 * moving), 0, 1) : 0;
        s.heat += (want - s.heat) * (1 - Math.exp(-dt * (want > s.heat ? P.heat.up : P.heat.down)));
        if (s.heat < 0.01) s.heat = 0;
        // CHARGE: a fist held builds it; opening the hand soon after lets it go
        if (fist) {
          s.fistFor += dt;
          if (s.fistFor >= P.charge.after) s.charge = clamp(s.charge + dt / P.charge.full, 0, 1);
          s.fistAt = t;
        } else {
          if (open && s.charge >= P.charge.min && t - (s.fistAt ?? -9) <= P.charge.open && t - lastShot >= P.gap) {
            const origin=path.find(p=>p.fist && t-p.t>.016 && t-p.t<.2 && reach(p)
              && Math.hypot(h.x-p.x,h.y-p.y)>=Math.max(.048,.45*P.thrust.on*(t-p.t)));
            const n=origin?Math.hypot(h.x-origin.x,h.y-origin.y):1;
            const toward=!origin&&h.forward>.32&&path.some(p=>p.fist&&h.depth-p.depth>.15);
            const cast=!!origin||toward;
            events.push({ type:cast?'blast':'burst',throw:cast,id:h.id,x:h.x,y:h.y,
              dx:origin?(h.x-origin.x)/n:toward?(h.x>=0?.8:-.8):0,
              dy:origin?(h.y-origin.y)/n:toward?.6:1,power:0.6+s.charge });
            lastShot = t; s.shotAt = t; s.charge = 0; s.thrust = null;
          } else if (t - (s.fistAt ?? -9) > P.charge.open) s.charge = Math.max(0, s.charge - dt * P.charge.leak);
          s.fistFor = 0;
        }
        // THRUST: an open palm, fast, that really travelled. One per hand per `rest`.
        const pushed = (h.push === true || depthPush) && open;
        if (open && t - s.shotAt >= P.thrust.rest) {
          if (!s.thrust && (peak >= P.thrust.on || pushed)) s.thrust = { at: t, x:start.x, y:start.y, mx:start.mx,my:start.my, peak: 0, vx: 0, vy: 0 };
          const q = s.thrust;
          if (q) {
            if (peak > q.peak) { q.peak=peak;
              q.vx=dxyz>speed?(h.x-prev.x)/time:vx; q.vy=dxyz>speed?(h.y-prev.y)/time:vy; }
            const travel = Math.hypot(h.x - q.x, h.y - q.y);
            if (pushed || (travel >= P.thrust.travel && reach(q))) ready.push({ h, s, q, pushed });
            else if (speed < P.thrust.off || t - q.at > P.thrust.within) s.thrust = null;
          }
        } else s.thrust = null;
        // FLOW: weaving, not thrusting. Never together with a shot: a thrust under way or a recent shot mutes it.
        const calm = P.allowFlow!==false && open && !s.thrust && t - s.shotAt >= P.flow.mute;
        if (calm && speed >= P.flow.on && speed < P.thrust.on) {
          if (!s.flowFor) { s.fx = h.x; s.fy = h.y; s.reach = 0; }
          s.flowFor = (s.flowFor || 0) + dt; s.reach = Math.max(s.reach || 0, Math.hypot(h.x - s.fx, h.y - s.fy));
          if (s.flowFor >= P.flow.dwell && s.reach >= P.flow.reach) s.flowAt = t;
          else if (s.flowFor > 1.2 && !s.flow) s.flowFor = 0;      // (moving on the spot: start the measure again)
        }
        else if (!calm || speed >= P.thrust.on) { s.flowFor = 0; if (!calm) s.flowAt = -9; }
        else if (speed < P.flow.off) s.flowFor = 0;
        const flowing = calm && t - (s.flowAt ?? -9) <= (s.flow ? P.flow.linger : 0);
        if (flowing !== !!s.flow) { s.flow = flowing; events.push({ type: flowing ? 'flow-start' : 'flow-end', id: h.id, x: h.x, y: h.y, dx: 0, dy: 0, power: clamp(speed / P.thrust.on, 0, 1) }); }
        out.set(h.id, { heat: s.heat, charge: fist || t - (s.fistAt ?? -9) <= P.charge.open ? s.charge : 0, flow: !!s.flow });
      }
      if (ready.length && t - lastShot >= P.gap) {
        const dirOf = (r) => {
          const n = Math.hypot(r.q.vx, r.q.vy);
          // a push at the camera has no direction in the picture: the fire leaves away from the middle, and up
          if (r.pushed && n < P.thrust.off) { const sx = r.h.x >= 0 ? 1 : -1; return [0.8 * sx, 0.6]; }
          return n > 1e-6 ? [r.q.vx / n, r.q.vy / n] : [0, 1];
        };
        // BOTH PALMS: the other open hand is thrusting too (or just did) = one wide wave
        const other = ready.length >= 2 ? ready[1] : null;
        if (other && t - waveAt >= P.wave.rest) {
          const a = ready[0], b = other, power = clamp((a.q.peak + b.q.peak) / 2 / 1.6, 0.6, 1.6);
          events.push({ type: 'wave', id: a.h.id, ids: [a.h.id, b.h.id], x: (a.h.x + b.h.x) / 2, y: (a.h.y + b.h.y) / 2, dx: 0, dy: 0, power,
            from: [{ x: a.h.x, y: a.h.y, d: dirOf(a) }, { x: b.h.x, y: b.h.y, d: dirOf(b) }] });
          for (const r of [a, b]) { r.s.shotAt = t; r.s.thrust = null; }
          waveAt = t; lastShot = t;
        } else {
          const r = ready[0];
          // a moment's wait when the other hand is open and already fast: it may be the second half of a wave
          const mate = list.find((h) => h.id !== r.h.id && h.open && h.seen !== false && Math.hypot(h.vx || 0, h.vy || 0) >= P.thrust.on * 0.8);
          if (mate && t - r.q.at < P.wave.window && t - waveAt >= P.wave.rest) { /* wait for it */ }
          else {
            const d = dirOf(r);
            events.push({ type: 'blast', push:r.pushed, id: r.h.id, x: r.h.x, y: r.h.y, dx: d[0], dy: d[1], power: clamp(Math.max(r.q.peak, r.pushed ? 1.3 : 0) / 1.6, 0.55, 1.6) });
            r.s.shotAt = t; r.s.thrust = null; lastShot = t;
          }
        }
      }
      return { hands: out, events };
    }
    return { step, reset, params: () => JSON.parse(JSON.stringify(P)) };
  }

  // Keep older stages safe during an upgrade. All instructions belong to
  // the host's Troubleshoot page. No viewer markup, storage writes or timer.
  const HINT_TEXT='', HINT_TIMES=0;
  const hint=()=>false, hintDue=()=>false, hintCount=()=>0;

  // ------------------------------------------------------------------ THE HOOKS other code builds on (window.RVMagic)
  //   RVMagic.auto          true | false (the master)          RVMagic.sensitivity   'calm' | 'lively' | 'wild'
  //   RVMagic.fire(kind, opts)   ask for an effect now, on the page that draws the stage (avatar.html): kind 'fireball' | 'burst' | 'wave';
  //                              opts { x, y (picture heights from the middle, y up; default: a tracked hand, else the middle), dx, dy, power 0.5..1.6, hand }
  //                              -> true when queued (Fire's renderer draws it on its next frame), false when nothing can draw it
  //   RVMagic.on(evt, fn) -> off()   evt 'gesture' { kind: 'fireball' | 'burst' | 'wave' | 'flow', hand, strength, x, y, dx, dy }
  //                                      'effect-start' / 'effect-end' { kind, hand, strength, source: 'gesture' | 'call' }
  //                                      'change' { auto, sensitivity }
  //   The same three also go out as window events 'rv-magic-gesture', 'rv-magic-effect-start', 'rv-magic-effect-end'.
  const KINDS = { blast: 'fireball', burst: 'burst', wave: 'wave', flow: 'flow' }, LASTS = { fireball: 0.8, burst: 1.0, wave: 0.9 };
  const listeners = { gesture: new Set(), 'effect-start': new Set(), 'effect-end': new Set(), change: new Set() }, asked = [];
  let drawer = 0;      // when a renderer last took the queue (performance clock, ms)
  function emit(evt, detail) {
    for (const fn of listeners[evt] || []) { try { fn(detail); } catch (e) { /* a listener's own trouble */ } }
    try { if (evt !== 'change' && root.dispatchEvent && typeof root.CustomEvent === 'function') root.dispatchEvent(new root.CustomEvent('rv-magic-' + evt, { detail })); } catch (e) { /* no window */ }
  }
  /** the renderer reports what the bender read (an event of step()) or drew for a call */
  function report(e, sourceOf) {
    const flow = e.type === 'flow-start' || e.type === 'flow-end', kind = flow ? 'flow' : KINDS[e.type] || e.type;
    const d = { kind, hand: e.id ?? null, strength: clamp(e.power || 0, 0, 1.6), source: sourceOf || 'gesture' };
    if (e.type === 'flow-end') { emit('effect-end', d); return; }
    if (d.source === 'gesture') emit('gesture', { ...d, x: e.x, y: e.y, dx: e.dx, dy: e.dy });
    emit('effect-start', d);
    if (!flow) { if (typeof root.setTimeout === 'function') root.setTimeout(() => emit('effect-end', d), 1000 * (LASTS[kind] || 0.8)); else emit('effect-end', d); }
  }
  function fire(kind, opts) {
    if (!['fireball', 'burst', 'wave'].includes(kind)) return false;
    const now = root.performance && root.performance.now ? root.performance.now() : 0;
    if (!drawer || now - drawer > 1500 || asked.length >= 4) return false;      // (nothing is drawing Fire on this page right now)
    const o = opts && typeof opts === 'object' ? opts : {};
    asked.push({ kind, x: Number.isFinite(o.x) ? clamp(o.x, -1, 1) : null, y: Number.isFinite(o.y) ? clamp(o.y, -0.5, 0.5) : null,
      dx: Number.isFinite(o.dx) ? o.dx : 0, dy: Number.isFinite(o.dy) ? o.dy : 1, power: clamp(Number.isFinite(o.power) ? o.power : 1, 0.5, 1.6), hand: o.hand ?? null });
    return true;
  }
  /** the renderer: what was asked for since its last frame */
  function take() { drawer = root.performance && root.performance.now ? root.performance.now() : 1; return asked.length ? asked.splice(0) : asked; }
  const hooks = {
    get auto() { return on; }, set auto(v) { set(v); },
    get sensitivity() { return level; }, set sensitivity(v) { setLevel(v); },
    fire, on(evt, fn) { const l = listeners[evt]; if (!l || typeof fn !== 'function') return () => {}; l.add(fn); return () => l.delete(fn); },
  };
  root.RVMagic = hooks;
  if (root.addEventListener) root.addEventListener(EVENT, () => emit('change', { auto: on, sensitivity: level }));

  // ------------------------------------------------------------------ the desk's one row ([data-magic] buttons; js/host28/live-desk.js holds the markup)
  if (root.document && root.addEventListener) {
    const paint = () => {
      for (const b of root.document.querySelectorAll('[data-magic]')) {
        const auto = b.dataset.magic === 'auto', label = b.querySelector('span') || b;
        if (auto) { b.setAttribute('aria-pressed', String(on)); label.textContent = on ? 'Auto effects: on' : 'Auto effects: off'; }
        else { b.disabled = !on; label.textContent = 'Gestures: ' + ({ calm: 'Low', lively: 'Normal', wild: 'High' })[level]; }
        b.style.cssText = 'min-height:44px;border-radius:14px;font:700 15px/1.1 inherit;cursor:pointer;color:#fff;border:1px solid ' +
          (auto ? (on ? '#ffb347;background:linear-gradient(135deg,#ff7a18,#c2185b);box-shadow:0 0 18px rgba(255,122,24,.45)' : '#6a625c;background:linear-gradient(#34302d,#211f1e)')
            : '#8f6bff;background:linear-gradient(135deg,#3d2a7a,#22184a)') + (b.disabled ? ';opacity:.5' : '');
      }
    };
    root.document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-magic]') : null;
      if (!b) return;
      if (b.dataset.magic === 'auto') set(!on); else if (on) setLevel(LEVELS[(LEVELS.indexOf(level) + 2) % 3]);
      paint(); b.blur();
    });
    root.addEventListener(EVENT, paint);
    let tries = 0; const first = root.setInterval(() => { paint(); if (root.document.querySelector('[data-magic]') || ++tries > 60) root.clearInterval(first); }, 500);
  }

  return {
    EVENT, STORE, ARMS, BEND, STEPS, LEVELS, HINT_TEXT, HINT_TIMES, bendParams, faceScale,
    get level() { return level; }, setLevel, cycleLevel: () => setLevel(LEVELS[(LEVELS.indexOf(level) + 2) % 3]),
    hooks, report, take, fire,
    get on() { return on; }, set, toggle: () => set(!on), follow, plan, createBender, hint, hintDue, hintCount,
    state: () => ({ on, level, source }),
  };
});
