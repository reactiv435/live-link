// DEC 9 HANDS: THE GESTURE -> ACTION MAP. Pure UMD, no DOM, no clock of its own, nothing drawn here (js/v9/fx-hand-powers.js
// draws). It reads what the gesture reader makes (js/v9/hand-gestures.js: hands with pose, place, speed + push / pull / twist)
// and says which POWER each clear shape or move fires. The map is the host's: every gesture has an on / off and an action
// picked from a list (the board's Hands card, js/v9/hands-card.js).
//
//   const pw = VTHandPowers.create({ map });            // map = normalize()'s shape; nothing given = DEFAULT_MAP
//   const r = pw.step(t, dt, snap, au);                 // snap = the reader's step (hands + events of this frame); au = { level, kickNow, hitNow }
//   r.fired  [{ action, gesture, id, side, x, y, vx, vy, power, dir, t }]   one-shot powers that fire NOW (picture units, y down)
//   r.held   { action: [{ id, side, gesture, for, k }] }                     powers that are ON while their gesture is held (k = 0..1 fade)
//   r.charge 0..1, r.charging, r.rave (the rave colour cycle is on), r.spin { id: -1 | 0 | 1 }
//   pw.setMap(map), pw.map(), pw.fire(action, o)       (fire: the board's "test" button, or chat)
//
// THE RULES (owner, Dec 9: "a cooldown, and never fire from a hand that is half out of frame")
//   EDGE     a power STARTS only from a hand that is seen this frame, fully faded in, and whole inside the picture
//            (the reader's `whole`: none of its 21 points at the picture's edge). A power that is on stays on through a
//            short dropout (the reader holds the hand) and ends when the hand has gone.
//   COOLDOWN every gesture has a rest time after it fires (one-shots 1 s, the chat signs 4 s), times the map's `cooldown`;
//            and no two one-shots within `gap` s of each other, whatever fired them.
//   DWELL    poses come from the reader with their hysteresis and dwell; a pose must also be held `after` s here.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHandPowers = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // kind 'pose' = a hand shape that is held; 'state' = something the hands are doing for a while; 'move' = it happens once
  const GESTURES = [
    { id: 'move', kind: 'state', label: 'Open hand moving', hint: 'wave an open hand', def: 'trails', rest: 0 },
    { id: 'spin', kind: 'state', label: 'Wrist circle', hint: 'draw circles with a hand', def: 'poi', rest: 0.5 },
    { id: 'palmup', kind: 'pose', label: 'Palm up', hint: 'a flat hand, palm to the ceiling', def: 'flame', rest: 0.3, after: 0.18 },
    { id: 'push', kind: 'move', label: 'Palm push', hint: 'push an open palm at the camera', def: 'fireball', rest: 1.0 },
    { id: 'twist', kind: 'move', label: 'Twist', hint: 'turn a flat hand over', def: 'none', rest: 1.0 },
    { id: 'fist', kind: 'pose', label: 'Fist (hold, then open)', hint: 'hold a fist to charge, open to release', def: 'charge', rest: 0.4, after: 0.35 },
    { id: 'pull', kind: 'move', label: 'Palm pull', hint: 'pull an open hand back', def: 'magnet', rest: 1.0 },
    { id: 'pinch', kind: 'pose', label: 'Pinch', hint: 'thumb on index: grab and drag', def: 'orb', rest: 0.3, after: 0.18 },
    { id: 'point', kind: 'pose', label: 'Point', hint: 'index finger out', def: 'laser', rest: 0.3, after: 0.22 },
    { id: 'apart', kind: 'move', label: 'Hands pulled apart', hint: 'hands together, then pull them apart', def: 'summon', rest: 2.5 },
    { id: 'clap', kind: 'move', label: 'Clap / fists together', hint: 'slam both hands together', def: 'drop', rest: 2.0 },
    { id: 'peace', kind: 'pose', label: 'Peace sign', hint: 'two fingers up', def: 'confetti', rest: 4.0, after: 0.1, sign: true },
    { id: 'thumb', kind: 'pose', label: 'Thumbs up', hint: 'thumb up', def: 'hype', rest: 4.0, after: 0.1, sign: true },
    { id: 'horns', kind: 'pose', label: 'Rock horns', hint: 'index + little finger up', def: 'inferno', rest: 4.0, after: 0.1, sign: true },
  ];
  // hold = it is ON while the gesture is; shot = it fires once. `for` = how long a hold action runs when a MOVE fires it.
  const ACTIONS = {
    none: { label: 'Nothing', type: 'shot' },
    trails: { label: 'Light trails (LED glove)', type: 'hold', for: 3 },
    poi: { label: 'Poi (fire / LED on tethers)', type: 'hold', for: 6 },
    flame: { label: 'Palm flame (fire bending)', type: 'hold', for: 3 },
    fireball: { label: 'Fireball', type: 'shot' },
    charge: { label: 'Charge, release = shockwave', type: 'hold', for: 1.5 },
    shockwave: { label: 'Shockwave', type: 'shot' },
    magnet: { label: 'Magnet (pull the light in)', type: 'shot' },
    orb: { label: 'Grab and drag the orb', type: 'hold', for: 3 },
    laser: { label: 'Fingertip laser', type: 'hold', for: 2 },
    summon: { label: 'Summon the galaxy', type: 'shot' },
    drop: { label: 'Screen-shake drop', type: 'shot' },
    confetti: { label: 'Confetti (chat reaction)', type: 'shot' },
    hype: { label: 'Hype burst (chat reaction)', type: 'shot' },
    inferno: { label: 'Flame pillars (chat reaction)', type: 'shot' },
    rave: { label: 'Rave colours on / off', type: 'shot' },
    glove: { label: 'Glove colours: next mode', type: 'shot' },
  };
  // V3 GLOVING: the LED glove's colour modes (the fingertip orbs and their tracers). Default = brand crimson; the others are
  // the host's opt-in (the Hands card, or a gesture given the 'glove' action). All of them are locked to the music: the kick
  // steps them, the bass sizes the orbs, a drop flips a multi-colour mode to the next one (gloveDrop).
  const GLOVE_MODES = [
    { id: 'crimson', label: 'Brand crimson (solid)' },
    { id: 'fingers', label: 'Five colours, one per finger' },
    { id: 'chase', label: 'Colour chase (steps on the kick)' },
    { id: 'ladder', label: 'Ladder fade (finger to finger)' },
  ];
  const GLOVE_IDS = GLOVE_MODES.map((m) => m.id);
  // Warm highlights only, including when an old saved glove changes on the beat.
  const GLOVE_SET = [[1,.03,.02],[1,.68,.12],[.78,.05,.03],[1,.94,.86],[1,.32,.06]];
  const GLOVE_CRIMSON = [1.0, 0.045, 0.03];
  const DEFAULT_MAP = { cooldown: 1, rave: false, glove: 'crimson', gloveDrop: true, camTrails: false, g: {} };      // (camTrails: light trails over the CAMERA picture; off by default, the owner's call 12-11)
  for (const g of GESTURES) DEFAULT_MAP.g[g.id] = { on: true, action: g.def };

  /** any object -> a whole, valid map (unknown gestures and actions fall back to the defaults) */
  function normalize(m) {
    const o = { cooldown: 1, rave: false, glove: 'crimson', gloveDrop: true, camTrails: false, g: {} }, src = m && typeof m === 'object' ? m : {}, sg = src.g && typeof src.g === 'object' ? src.g : {};
    if (Number.isFinite(src.cooldown)) o.cooldown = clamp(src.cooldown, 0.25, 4);
    if ('mode' in src) o.mode = ['fire','flow','space'].includes(src.mode) ? src.mode : 'off';
    if (src.performance === true) o.performance = true;
    if (Number.isFinite(src.span) && src.span>=0.07 && src.span<=0.45) o.span = Math.round(src.span*10000)/10000;
    o.rave = src.rave === true;
    o.glove = GLOVE_IDS.includes(src.glove) ? src.glove : 'crimson';
    o.gloveDrop = src.gloveDrop !== false;
    o.camTrails = src.camTrails === true;
    for (const g of GESTURES) {
      const q = sg[g.id] && typeof sg[g.id] === 'object' ? sg[g.id] : {};
      // A retired effect must never reassign an old wrist turn to a different shot.
      if (q.action === 'whip') { o.g[g.id] = {on:false, action:'none'}; continue; }
      o.g[g.id] = { on: q.on === undefined ? true : q.on === true, action: typeof q.action === 'string' && Object.prototype.hasOwnProperty.call(ACTIONS, q.action) ? q.action : g.def };
    }
    return o;
  }

  const PARAMS = {
    gap: 0.25, late: 0.35,                                     // s between any two one-shots
    move: { on: 0.42, off: 0.16, linger: 0.7 },    // picture heights a second: an open hand this fast leaves trails; they stay `linger` s after it slows
    spin: { speed: 0.30, turn: 4.4, max: 6.5, leak: 1.6, linger: 1.6 },   // radians the hand's heading must turn (one way) before it is a circle; it leaks away when the hand goes straight or stops
    apart: { near: 0.17, far: 0.30, within: 0.9, dwell: 0.2 },   // picture heights between the palms
    clap: { near: 0.14, speed: 0.60, armed: 0.20 }, // they must have been further apart than `armed` since the last clap
    charge: { rate: 0.42, level: 0.30, kick: 0.07, min: 0.22, auto: 1.2 },   // auto: s a full charge is held before it fires by itself
    kIn: 9, kOut: 4,
  };

  /** THE GLOVE: what colour each fingertip LED is, this frame. Pure (no clock of its own: step() is given t and the music).
   *   const gl = glove('crimson'); gl.step(t, dt, { kickNow, bass, hitNow }); gl.finger(f, side, out) -> out = [r, g, b, k, core]
   *   k = brightness, core = how white the LED's heart is. gl.mode(), gl.set(id), gl.next(), gl.state() */
  function glove(mode0, o) {
    const opt = o || {};
    let mode = GLOVE_IDS.includes(mode0) ? mode0 : 'crimson', drop = opt.drop !== false;
    let step = 0, lastKick = -9, period = 0.5, phase = 0, kickHeld = false, kickK = 0, bass = 0, t0 = 0, flips = 0, dropK = 0;
    const st = { mode: () => mode };
    function next() { mode = GLOVE_IDS[(GLOVE_IDS.indexOf(mode) + 1) % GLOVE_IDS.length]; return mode; }
    function set(id) { if (GLOVE_IDS.includes(id)) mode = id; return mode; }
    function stepFn(t, dt, au) {
      const A = au || {}; t0 = t;
      const kick = (A.kickNow || 0) > 0.55;
      if (kick && !kickHeld) { const iv = t - lastKick; if (iv > 0.25 && iv < 1.0) period += (iv - period) * 0.3; lastKick = t; step++; kickK = 1; }
      kickHeld = kick;
      phase = clamp((t - lastKick) / period, 0, 1.999);
      kickK = Math.max(0, kickK - (dt || 0) * 6);
      bass += (clamp(A.bass || 0, 0, 1) - bass) * (1 - Math.exp(-(dt || 0) * 14));
      dropK = Math.max(0, dropK - (dt || 0) * 2.5);
      if ((A.hitNow || 0) > 0.5) { dropK = 1; if (drop && mode !== 'crimson') { mode = GLOVE_IDS[1 + (GLOVE_IDS.indexOf(mode) % (GLOVE_IDS.length - 1))]; flips++; } }
      return st;
    }
    /** finger f (0 thumb .. 4 little), side (+1 right, -1 left) */
    function finger(f, side, out) {
      const o2 = out || [0, 0, 0, 0, 0], ff = side < 0 ? 4 - f : f, c = [0, 0, 0];
      let k = 1, core = 0.55 + 0.35 * kickK;
      if (mode === 'crimson') { c[0] = GLOVE_CRIMSON[0]; c[1] = GLOVE_CRIMSON[1]; c[2] = GLOVE_CRIMSON[2]; core = 0.45 + 0.5 * kickK + 0.4 * dropK; }
      else if (mode === 'fingers') { const q = GLOVE_SET[f]; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; }
      else if (mode === 'chase') { const q = GLOVE_SET[(ff + step) % 5]; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; }
      else if (mode === 'ladder') { const q = GLOVE_SET[step % 5], lit = (phase * 5) % 5, d = ((ff - lit) % 5 + 5) % 5; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; k = 0.12 + 0.88 * Math.exp(-(5 - d) % 5 * 0.9); }
      o2[0] = c[0]; o2[1] = c[1]; o2[2] = c[2]; o2[3] = k; o2[4] = clamp(core, 0, 1);
      return o2;
    }
    st.step = stepFn; st.finger = finger; st.next = next; st.set = set;
    st.setDrop = (v) => { drop = v !== false; };
    st.state = () => ({ mode, step, period, phase, kick: kickK, bass, drop: dropK, flips });
    return st;
  }

  // Extract six numbers from a face frame at ingestion. Never retain its mesh.
  function mouth(f,names){
    if(!f?.lm || !f.bs || !f.w || !f.h || !Number.isFinite(f.seq))return null;
    const x=(f.lm[39]+f.lm[42])*.5,y=(f.lm[40]+f.lm[43])*.5;
    const pucker=f.bs[names.indexOf('mouthPucker')],jaw=f.bs[names.indexOf('jawOpen')];
    if(![x,y,pucker,jaw].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||!x||!y)return null;
    return {x,y,pucker,jaw,seq:f.seq,aspect:f.w/f.h};
  }
  function create(o) {
    const P = Object.assign({}, PARAMS, o && o.params);
    let map = normalize(o && o.map);
    const G = {}; for (const g of GESTURES) G[g.id] = g;
    const lastFire = {};                           // gesture id (+ hand) -> when it last fired
    let lastShot = -9, rave = map.rave, charge = 0, chargeFullAt = null, chargeHand = null;
    const hs = new Map();                          // per hand id: { moveAt, moving, turn, spin, spinAt, hx, hy, ok }
    const runs = [];                               // hold actions a MOVE started: { action, gesture, id, until }
    const heldK = new Map();                       // action + ':' + id -> { k, since, gesture, id, side, on }
    const two = { armed: false, nearAt: -9, dist: null, wasFar: true };
    const queued = [], late = [];
    // Fire performance: time on the tracker clock, never on repeated draw frames.
    let cup = null, clap = null, embers = null, nextFire = -1, drawnBall = null;
    const paths = new Map();
    let decision;
    function quench(p){
      if(!p)return;
      p.lit=p.raised=p.lift=false;p.history.length=0;
      p.steady=p.palm=0;p.wick=p.flatAt=p.releaseDecision=null;
    }
    function quenchAll(){for(const p of paths.values())quench(p);}
    // Look for two observed hands moving toward the lens, not a larger
    // outline caused by turning one hand, a tracker jump or losing a wrist.
    function capturePair(a,b){
      return new Map([a,b].map(h=>[h.id,{size:h.size,z:h.depth}]));
    }
    function pushing(c,a,b,snap,time){
      if(c.pushAt===time)return false;
      c.pushAt=time;
      const hands=[a,b],from=hands.map(h=>c.startPose?.get(h.id));
      if(!from[0]||!from[1])return false;
      const open=hands.every(h=>['open','relaxed','palmup'].includes(h.pose)&&h.f&&
        h.f.straight.reduce((v,x)=>v+x,0)/h.f.straight.length>.54);
      let forward=false;
      if(open&&snap.projected){
        // Native arm Z is measured relative to the shoulders. The virtual
        // camera has a long lens, so projected hand size cannot prove a push.
        forward=hands.every((h,i)=>Number.isFinite(h.depth)&&Number.isFinite(from[i].z)&&
          h.depth-from[i].z>.156&&(h.forward>.24||c.press&&time-c.press.last<=.14&&h.depth>=c.press.at.get(h.id)-.024));
      }else if(open){
        const cue=(snap.events||[]).some(e=>e.type==='push'&&(e.id===a.id||e.id===b.id));
        const ratios=hands.map((h,i)=>h.size/from[i].size);
        forward=Math.min(...ratios)>1.065&&(ratios[0]+ratios[1])*.5>1.115
          &&(Math.min(a.rate,b.rate)>(cue ? .034 : .067)||c.press&&time-c.press.last<=.14&&hands.every(h=>h.size>=.98*c.press.at.get(h.id)));
      }
      if(forward){
        if(!c.press||time-c.press.last>.14)c.press={start:time,last:time,count:0};
        c.press.last=time;c.press.count++;
        c.press.at=new Map(hands.map(h=>[h.id,snap.projected?h.depth:h.size]));
        return c.press.count>=2&&time-c.press.start>=.024;
      }
      c.press=null;return false;
    }
    // A lit hand is the only entrance to either move. A turn can outlast
    // the reader's palm-up category, so remember the flame through the turn
    // only while the hand is actually visible. Never launch on loss of tracking.
    function releasePalm(p,h,m,time,asp,shot,clock) {
      if(p.releaseAt===time){
        if(p.releaseDecision)decision=p.releaseDecision;
        return false;
      }
      p.releaseDecision=null;
      p.releaseAt=time;
      const open=h.f && Math.min(...h.f.straight)>.64 && h.size>.04 &&
        (h.f.gap==null||h.f.gap>.42);
      if(!open){p.wick=null;return false;}
      const up=h.f.up;
      const lit=p.lit&&h.pose==='palmup'&&up>.42;
      if(lit && !p.wick)p.wick={peak:h.y,peakAt:time,at:time};
      const q=p.wick;
      if(!q)return false;
      if(lit){
        q.at=time;
        if(h.y<q.peak||time-q.peakAt>1.05){q.peak=h.y;q.peakAt=time;}
      }
      if(time-q.at>.69){p.wick=null;return false;}
      function release(id,action,started,count,extra){
        if(!shot(id,action,h,extra))return false;
        nextFire=clock+.85;
        decision={intent:id,reason:'release',id:h.id,ms:1000*(time-started),samples:count};
        quenchAll();
        return true;
      }
      if(h.y-q.peak>.56*h.size && h.vy>.06 && time-q.peakAt<1.04)q.lowered=time;
      if(up<-.38 && time-q.lowered<.6 && h.y-q.peak>.50*h.size){
        if(!q.down)q.down={count:0,start:time};
        const d=q.down;
        d.count++;
        if(d.count>=3 && time-d.start>=.25-1e-6)return release('tip','dropped',d.start,d.count);
        decision=p.releaseDecision={intent:'tip',reason:'holding',samples:d.count,ms:1000*(time-d.start)};
      }else q.down=null;
      // Require a relaxed mouth beside the flame first. No audio input.
      const dx=m?(h.x-m.x)*asp:0,dy=m?h.y-m.y:0;
      const near=lit && m && Math.abs(asp/m.aspect-1)<.04 && Math.abs(dx)>.38*h.size &&
        Math.hypot(dx,dy)<1.85*h.size && dy>-.14*h.size && dy<1.45*h.size &&
        Math.hypot(h.vx*asp,h.vy)<.22 && m.jaw<.33;
      if(!near){q.rest=null;q.blow=null;return false;}
      if(m.pucker<.34){q.rest=time;q.blow=null;}
      if(m.pucker<.61){q.blow=null;return false;}
      if(q.rest==null||time-q.rest>1.05)return false;
      if(!q.blow)q.blow={count:0,start:time};
      const b=q.blow;
      if(m.seq!==b.seq){b.count++;b.seq=m.seq;}
      if(b.count>=3 && time-b.start>=.25-1e-6)return release('blow','breath',b.start,b.count,
        {across:Math.sign(dx),rise:clamp(-dy/Math.abs(dx),-.52,.18)});
      decision=p.releaseDecision={intent:'blow',reason:'holding',samples:b.count,ms:1000*(time-b.start)};
      return false;
    }
    function perform(t, snap, hands, asp, want, shot, mouth) {
      const time = snap.t ?? t, visible = hands.filter(ok);
      // Native dwell and velocity use the hand exposure. Keep the visible
      // reaction, cooldowns and ember lifetime on the original local clock.
      const clock=o?.projected?t:time;
      if(o?.projected&&snap.repeated&&visible.length){
        // Repaint only effects already underway. No pose, pucker, charge
        // progress, clap, push or single-shot check on a repeated exposure.
        for(const [key,s] of heldK){
          if(!s.on||!visible.some(h=>h.id===s.id))continue;
          if(s.action==='embers'&&!(clock<embers?.until))continue;
          want.set(key,{gesture:s.gesture,h:s});
        }
        return drawnBall;
      }
      drawnBall=null;
      // Reference separation in picture heights, with bounded adjustment for a host's
      // saved distance to the camera. A push must still grow relative to this charge.
      const observed = visible.length===2 ? (visible[0].size+visible[1].size)/2 : 0.15;
      const scale = snap.projected ? clamp(observed/.15,.45,1.33)
        : map.span ? clamp((0.75*observed+0.25*map.span)/0.15,0.82,1.28) : 1;
      const hold = (action, gesture, h) => want.set(action+':'+h.id,{gesture,h});
      const open=h=>['palmup','relaxed','open'].includes(h.pose);
      const extended=h=>open(h)&&h.f&&(h.f.gap==null||h.f.gap>.385)&&
        h.f.straight.filter(n=>n>.55).length>=3;
      const flatPalm=h=>h.f&&h.f.up>.55&&Math.min(...h.f.straight)>.74&&(h.f.gap==null||h.f.gap>.48);
      for (const id of paths.keys()) if (!visible.some(h=>h.id===id)) paths.delete(id);
      for (const h of visible) {
        let p = paths.get(h.id);
        if (!p || time-p.at>0.20) {
          p={at:-1,history:[],palm:0,since:time,lit:false};
          paths.set(h.id,p);
        }
        if(clock<nextFire||h.ambiguous){quench(p);p.at=time;continue;}
        if (p.at===time) continue;
        p.at=time;
        // A closed hand lifting a drink must not supply the approach to
        // a later palm flame. Count only an observed, extended hand rising.
        const rising=h.f&&Math.min(...h.f.straight)>.55&&h.f.up>.11&&
          (h.f.gap==null||h.f.gap>.41);
        p.history.push({time,x:h.x,y:h.y,mx:h.mx,my:h.my,rising,open:open(h)});
        while(p.history.length && time-p.history[0].time>0.65) p.history.shift();
        p.lift = p.history.some(q => q.rising && q.y-h.y > 0.42*h.size &&
          (!snap.projected||!Number.isFinite(h.my)||h.my-q.my>.115));
        const flat=flatPalm(h);
        if(!flat) { p.flatAt=null; if(!p.lit) p.raised=false; }
        // A downward return can outlast the reader's pose hysteresis. Only a
        // recent rise counts. Once lit the hand can dance freely.
        if(!p.lit && p.raised && (time-p.since>0.75 || h.vy>0.15)) p.raised=false;
        else if(flat && p.flatAt==null) p.flatAt=time;
        if(h.pose==='palmup') {
          if(!p.palm) p.since=time;
          p.palm++;
          if(flat && p.lift && h.vy<0.10 && !p.raised) {
            p.raised=true; p.since=time; p.palm=1;
          }
        } else { p.lit=false; p.palm=0; p.raised=false; p.steady=0; }
      }
      const [a,b] = visible;
      const pair = b && [a.id,b.id].sort().join('/');
      function lightClap(mid,ids) {
        if(clock<nextFire || !shot('clap','snap',mid,{both:true}))return;
        embers={ids,until:clock+1.4}; nextFire=clock+0.55;
        decision={intent:'clap',reason:'contact'};quenchAll();
        cup=null; clap.armed=false; clap.approach=null;
      }
      // At a real clap one palm often hides the other before a frame at contact.
      // A single remaining hand must reach the predicted midpoint in that next
      // frame. A tracker gap on its own never emits an action.
      const q=clap?.approach;
      if(snap.projected&&a&&!b&&q?.measured&&!a.ambiguous&&extended(a)&&q.ids.includes(a.id)&&
          time>clap.time&&time-clap.time<=.115&&Number.isFinite(a.mx+a.my)){
        // One hand is often lost just before contact. Require a genuine
        // fast two-palm convergence followed by direct observation at the
        // center, both in sensor coordinates and on the rendered figure.
        // One missing frame, a disappearing hand or zoom alone never fire.
        const gap=Math.hypot(a.mx-q.mx,a.my-q.my);
        const view=Math.hypot((a.x-q.mid.x)*asp,a.y-q.mid.y);
        if(gap<Math.min(.13,q.separation*.33)&&view<Math.min(.38*q.d,.54*a.size)){
          lightClap(q.mid,q.ids);
        }else if(gap<q.separation*.46&&view<q.d*.49&&time-clap.time<.082){
          return null;
        }
      }
      if(!snap.projected && a && !b && q && extended(a) && time>clap.time && time-clap.time<=0.13 && q.ids.includes(a.id)
          && Math.hypot((a.x-q.mid.x)*asp,a.y-q.mid.y)<Math.min(q.d*0.36,a.size*0.42)) {
        lightClap(q.mid,q.ids);
      }
      if (!b || clap?.pair !== pair || time - clap.time > 0.2) {
        if (cup?.ready) {
          nextFire=clock+0.45;quenchAll();
          decision={intent:'cup',reason:'tracking-gap'};
        }
        cup = null; clap = null;
      }
      let paired=false;
      if (b) {
        const d = Math.hypot((a.x-b.x)*asp,a.y-b.y);
        const mid = { ...a, x:(a.x+b.x)/2, y:(a.y+b.y)/2 };
        const elapsed = clap ? time-clap.time : 0;
        const closing = elapsed > 0 ? (clap.d-d)/elapsed : 0;
        const armed = d > 0.21*scale || !!clap?.armed;
        // The fitted actors supply measured wrist positions as well as the
        // projected palms. A lens pull or the body settling into pose can
        // put the palms on top of each other without any physical approach.
        const measured=snap.projected&&Number.isFinite(a.mx+a.my+b.mx+b.my);
        const separation=measured?Math.hypot(a.mx-b.mx,a.my-b.my):0;
        const approaching=measured&&elapsed>0&&elapsed<.2&&clap.separation-separation>Math.max(.011,.41*elapsed);
        const closingHands=!measured||approaching||(clap?.nearerAt!=null&&time-clap.nearerAt<.14);
        const dx=(a.x-b.x)*asp, dy=a.y-b.y;
        // Both hands move toward the contact. Passing a stationary hand is not a clap.
        const toward = h => (h.vx*asp*dx+h.vy*dy)/(d||1);
        const disputed=!!(a.ambiguous||b.ambiguous);
        const meeting = !disputed && toward(a) < -0.09*scale && toward(b) > 0.09*scale;
        if(!clap || elapsed!==0) clap = {time,pair,d,armed,separation,
          nearerAt:approaching?time:clap?.nearerAt};
        // Sparse captures can miss the contact frame when one hand occludes
        // the other. Project at most 50 ms of measured two-hand closure.
        const near = Math.min(0.16*scale,0.125*scale+Math.max(0,closing)*Math.min(elapsed,0.05));
        // At 10 Hz the contact can be the next sample after a rapid approach.
        // Require both palms still converging on the same point with a shorter gap.
        const contact=q&&clap?.pair===pair&&q.ids.includes(a.id)&&q.ids.includes(b.id)&&
          elapsed>0&&elapsed<=0.13&&closing>0&&d<q.d-observed*0.12&&d<observed*0.92&&
          Math.hypot((mid.x-q.mid.x)*asp,mid.y-q.mid.y)<observed*0.34;
        // A pair of lifted open palms approaching one another is a cradle.
        // A clap instead needs two extended, converging hands and cannot
        // interrupt a charge already in the host's hands.
        const lifted=a.f&&b.f&&Math.min(a.f.up,b.f.up)>.16&&a.f.up+b.f.up>.7;
        if(clock>=nextFire && !cup && !lifted && armed && closingHands && (meeting || (disputed&&contact)) && extended(a) && extended(b) && (closing>0.50*scale||contact)) {
          if(d<near) lightClap(mid,[a.id,b.id]);
          else if(d<1.65*observed && d-closing*0.13<observed)
            clap.approach={ids:[a.id,b.id],mid,d,measured:approaching&&separation<.75&&closing>.63,
              separation,mx:(a.mx+b.mx)*.5,my:(a.my+b.my)*.5};
        }
        // Hands moving together low in the frame are common during a dance.
        // Require two upward or inward palms, beyond merely being relaxed.
        const cradled = h => h.f && h.f.up>0.16 && Math.min(...h.f.straight)>0.44;
        if (disputed) { if (cup?.ready) nextFire=clock+.38; cup=null; quenchAll(); }
        const cradle = !disputed && d >= 0.08*scale && d <= 0.235*scale && Math.abs(a.y-b.y)<0.10*scale &&
          open(a) && open(b) && cradled(a) && cradled(b) && (a.f.up+b.f.up)>0.7;
        // Let hands start at any height. Resting close together cannot arm a charge.
        const pa=paths.get(a.id), pb=paths.get(b.id);
        paired=cradle;
        if(cradle)for(const p of [pa,pb]){
          p.lit=p.raised=false;p.palm=p.steady=0;p.wick=null;
        }
        const gap = d+0.38*(a.size+b.size)/2;
        const gather = !cup && cradle && pa.history.some((q,i)=>{
          const r=pb.history[i+pb.history.length-pa.history.length];
          return r && q.open && r.open && r.time===q.time && time-r.time>=.064 &&
            Math.hypot((q.x-r.x)*asp,q.y-r.y)>gap &&
            (!measured||Math.hypot(q.mx-r.mx,q.my-r.my)>separation+.09);
        });
        // Motion before a lost hand or a release must never re-arm the next charge.
        if(clock<nextFire) {
          pa.history.length=0; pb.history.length=0;
        }
        const entered=gather || (pa.lift && pb.lift);
        if(clock<nextFire) decision={intent:'fire',reason:'cooldown',ms:(nextFire-clock)*1000};
        else if(cradle && !cup && !entered) decision={intent:'cup',reason:'no-approach'};
        if (clock >= nextFire && cradle && (cup || entered)) {
          if (!cup) cup = {start:time, count:0, last:-1};
          if (cup.last !== time) { cup.count++; cup.last=time; }
          if (!cup.ready && cup.count>=3 && time-cup.start>=0.30-1e-6){
            cup.ready=true;cup.startPose=capturePair(a,b);
          }
          decision={intent:'cup',reason:cup.ready?'charging':'holding',samples:cup.count,ms:(time-cup.start)*1000};
        }
        if (cup?.ready && time-cup.last<0.32 && d<0.34*scale) {
          const power = clamp((time-cup.start-0.3)/1.1,0,1);
          if (pushing(cup,a,b,snap,time) && power>=0.06 &&
              shot('cup','fireball',mid,{power:0.55+power})) {
            decision={intent:'cup',reason:'push',samples:cup.count,ms:(time-cup.start)*1000};
            nextFire=clock+0.75; cup=null;quenchAll();
          } else {
            hold('charge','cup',mid);
            drawnBall={x:mid.x,y:mid.y,power};
            return drawnBall;
          }
        } else if (!cradle) {
          if(cup?.ready){nextFire=clock+0.45;quenchAll();}
          cup=null;
        }
      }
      for (const h of visible) {
        if (embers && clock<embers.until && embers.ids.includes(h.id)) hold('embers','clap',h);
        else if (!h.ambiguous && !cup && clock>=nextFire) {
          const track=paths.get(h.id);
          const separated=!b||Math.hypot((a.x-b.x)*asp,a.y-b.y)>1.56*observed;
          if(!separated)track.wick=null;
          if(separated&&!paired&&releasePalm(track,h,mouth,time,asp,shot,clock))continue;
          if(h.pose!=='palmup'){
            if(track.wick?.down)hold('flame','palmup',h);
            continue;
          }
          const p=paths.get(h.id), age=time-p.since;
          if (paired) { p.raised=false; p.lit=false; p.palm=0; }
          // The reader keeps a pose through small interruptions. Start a flame only
          // on a fresh, flat, upward-facing palm after the lift has settled.
          const flat=flatPalm(h);
          const still = Math.hypot(h.vx*asp,h.vy) < 0.13;
          if (p.checked!==time) {
            p.checked=time;
            p.steady = !paired && flat && still ? (p.steady||0)+1 : 0;
          }
          if (p.palm>=3 && age>=0.25-1e-6 && p.raised && !paired && p.steady>=2 && p.flatAt!=null && time-p.flatAt>=0.30-1e-6) p.lit=true;
          if(p.lit) hold('flame','palmup',h);
          if(!decision) decision={intent:'palm',reason:p.lit?'lit':paired?'pair-visible':p.raised ? (!flat?'curl':!still?'moving':'holding') : 'no-lift',samples:p.palm,ms:age*1000};
        }
      }
      return null;
    }

    const ok = (h) => !!h && h.on && h.seen !== false && !h.held && !h.moving && (h.score===undefined ? h.k>0.6 : h.score>=0.55) && h.whole !== false;
    const rest = (gid) => (G[gid].rest || 0) * map.cooldown;
    const ready = (gid, key, t) => t - (lastFire[key] === undefined ? -99 : lastFire[key]) >= rest(gid);

    // DEC 12 OWNER ("fire springs open when I try trails; I pinch and nothing happens; it doesn't feel intelligent"):
    // ONE GESTURE -> ONE EFFECT, per hand. THE TABLE (the map's defaults; the board's Hands card can change each):
    //   open hand moving = light trails | wrist circle = poi | palm up = palm flame | point = fingertip laser |
    //   pinch = a SNAP of sparks at the fingertips (at once) + grab the orb | fist = charge (open = shockwave) |
    //   push = fireball | pull = magnet | twist = unassigned | apart = galaxy | clap = drop | signs = chat reactions
    // A hand runs ONE held power at a time: a held shape (pose) beats circling, circling beats moving; the power that is on
    // keeps its hand until it ends (no flicker), and a hand that just ended one waits SWITCH s before another starts.
    // Every shape must be held at least HOLD_MIN s (after) before it does anything.
    const SWITCH = 0.25, PRIO = { move: 1, spin: 2 };
    const handOwner = new Map();                   // hand id -> { action, offAt }
    const prioOf = (gid) => (G[gid] && G[gid].kind === 'pose' ? 3 : PRIO[gid] || 2);
    function oneEach(want, t) {
      const by = new Map();
      for (const [key, w] of want) { const id = w.h.id; (by.get(id) || by.set(id, []).get(id)).push([key, w]); }
      for (const [id, list] of by) {
        const own = handOwner.get(id), cur = own && own.on ? list.find(([key]) => key === own.key) : null;
        let keep = cur;
        if (!keep) {
          list.sort((x, y) => prioOf(y[1].gesture) - prioOf(x[1].gesture));
          keep = list[0];
          if (own && !own.on && own.key !== keep[0] && t - own.offAt < SWITCH) keep = null;      // (hysteresis: the hand changes power only after a breath)
        } else {
          const top = list.reduce((m, q) => (prioOf(q[1].gesture) > prioOf(m[1].gesture) ? q : m), cur);
          if (prioOf(top[1].gesture) > prioOf(cur[1].gesture)) keep = top;      // a deliberate shape takes over from circling, circling from moving
        }
        for (const [key] of list) if (!keep || key !== keep[0]) want.delete(key);
        if (keep) handOwner.set(id, { key: keep[0], on: true, offAt: 0 });
        else if (own && own.on) { own.on = false; own.offAt = t; }
      }
      for (const [id, own] of handOwner) if (own.on && !by.has(id)) { own.on = false; own.offAt = t; }
    }
    // Space owns pinch, spread and fist only when selected. A single
    // stable owner drives the orb while both hands may stretch a galaxy.
    const spaceFists=new Map();
    let nearPair=null,orbId=null;
    function clearSpace(){spaceFists.clear();nearPair=orbId=null;}
    function space(time,snap,hands,asp,want,shot){
      const valid=hands.filter(h=>ok(h)&&!h.ambiguous);
      const pinch=h=>h.pose==='pinch'||h.pose!=='fist'&&h.f?.gap<.29;
      const orbs=valid.filter(pinch);
      const orb=orbs.find(h=>h.id===orbId)||orbs[0];
      orbId=orb?.id??null;
      if(orb)want.set('orb:'+orb.id,{gesture:'pinch',h:orb});
      if(!valid.length){clearSpace();return;}
      if(snap.repeated)return;
      const sparse=valid.every(h=>h.seen&&h.whole&&h.score>=.62)&&
        (snap.projected?snap.sparsePhone===true:!!globalThis.RVStageHands?.sparseSample?.(valid.length));
      const interval=sparse ? .255 : .205;
      for(const id of spaceFists.keys())if(!valid.some(h=>h.id===id&&h.pose==='fist'))spaceFists.delete(id);
      for(const h of valid)if(h.pose==='fist'){
        let f=spaceFists.get(h.id);
        if(!f||time<f.at||time-f.at>interval){f={start:time};spaceFists.set(h.id,f);}
        f.at=time;
        if(!f.done&&time-f.start>=.35){
          if(shot('fist','magnet',h))for(const q of spaceFists.values())q.done=true;
        }
      }
      if(valid.length!==2||!valid.every(h=>pinch(h)||['open','relaxed','palmup'].includes(h.pose))){nearPair=null;return;}
      const [a,b]=valid,pair=valid.map(h=>h.id).sort().join('/');
      const d=Math.hypot((a.x-b.x)*asp,a.y-b.y),m=Math.hypot(a.mx-b.mx,a.my-b.my);
      const scale=snap.projected?clamp((a.size+b.size)/.30,.45,1.33):1;
      if(nearPair&&(pair!==nearPair.pair||time<nearPair.last||time-nearPair.last>interval))nearPair=null;
      if(d<.225*scale){
        if(!nearPair)nearPair={pair,start:time,d,m};
        if(time-nearPair.start>=.09){nearPair.ready=time;nearPair.d=d;nearPair.m=m;}
      }
      if(!nearPair)return;
      nearPair.last=time;
      if(d>=.29*scale&&d-nearPair.d>.105*scale&&time-nearPair.ready<.82&&
         (!snap.projected||m-nearPair.m>.20)){
        shot('apart','summon',{...a,x:(a.x+b.x)*.5,y:(a.y+b.y)*.5},{spread:d});nearPair=null;
      }else if(d>=.225*scale&&(!Number.isFinite(nearPair.ready)||time-nearPair.ready>=.82))nearPair=null;
    }
    function step(t, dt, snap, au) {
      const A = au || {}, asp = snap && snap.aspect ? snap.aspect : 0.5625;
      const hands = globalThis.RVStageHands?.exclusive?.() ? [] : (snap && snap.hands ? snap.hands : []).filter((h) => !h.moving);
      const fired = [], want = new Map();          // want: action:id -> { gesture, h }
      const cfg = (gid) => map.g[gid];
      // Only the board chooses a mode. Explicit host/chat commands stay independent.
      const on2 = hands.filter((h) => h.on);
      if (map.mode === 'flow') for (const h of on2) {
        if (h.seen !== false && !h.held) want.set('trails:' + h.id, { gesture:'move', h });
      }
      const shot = (gid, action, h, more) => {
        if (o?.projected && snap?.repeated) return false;
        if (action === 'none'||(gid==='clap' && globalThis.RVRealCamera?.reservesClap?.())) return false;
        if (t - lastShot < P.gap) return false;
        lastShot = t;
        if (action === 'rave') rave = !rave;
        fired.push(Object.assign({ action, gesture: gid, id: h ? h.id : 0, side: h ? h.side : 0, x: h ? h.x : 0.5, y: h ? h.y : 0.5, vx: h ? h.vx || 0 : 0, vy: h ? h.vy || 0 : 0, dir: h && h.dir ? h.dir.slice() : [0, -1], power: 1, t }, more));
        return true;
      };
      decision=null;
      if(map.mode==='space')space(snap?.t??t,snap||{},hands,asp,want,shot);
      const performing = map.mode === 'fire' && map.performance;
      const ball = performing ? perform(t,snap,hands,asp,want,shot,A.mouth) : null;
      if (!performing && (map.mode === 'fire' || map.mode === undefined)) {
      /** a gesture happened / is on: its action starts (shot) or is wanted (hold) */
      const trig = (gid, h, isOn, startNow, more) => {
        const c = cfg(gid); if (!c || !c.on) return false;
        if(gid==='clap' && globalThis.RVRealCamera?.reservesClap?.())return false;
        const a = ACTIONS[c.action], key = a.type === 'shot' ? gid : gid + ':' + (h ? h.id : 0);   // a one-shot rests for both hands together
        if (a.type === 'hold') {
          if (G[gid].kind === 'move') { if (startNow && ok(h) && ready(gid, key, t)) { lastFire[key] = t; runs.push({ action: c.action, gesture: gid, id: h.id, until: t + (a.for || 2) }); return true; } }
          else if (isOn) {
            const cur = heldK.get(c.action + ':' + h.id);
            if ((cur && cur.on) || (ok(h) && ready(gid, key, t))) want.set(c.action + ':' + h.id, { gesture: gid, h });
          }
        } else if (startNow && ok(h) && ready(gid, key, t)) { if (shot(gid, c.action, h, more)) { lastFire[key] = t; return true; } }
        return false;
      };

      // ---- per hand: poses, moving, circling
      for (const id of hs.keys()) if (!hands.some((h) => h.id === id)) hs.delete(id);
      for (const h of hands) {
        let s = hs.get(h.id); if (!s) { s = { moveAt: -9, moving: false, turn: 0, spin: 0, spinAt: -9, head: null, pose: '', poseStart: false }; hs.set(h.id, s); }
        const sp = Math.hypot((h.vx || 0) * asp, h.vy || 0);
        if (!ok(h) || s.candidate !== h.pose || t - s.at > 0.2) { s.samples = 0; s.since = t; }
        if (ok(h) && s.at !== (snap.t ?? t)) { s.samples++; s.at = snap.t ?? t; }
        s.candidate = h.pose;
        // a pose, held `after` s (the reader has given it its dwell already)
        for (const g of GESTURES) {
          if (g.kind !== 'pose') continue;
          const on = h.on && h.pose === g.id && h.poseFor >= Math.max(map.mode ? 0.25 : 0, g.after || 0)
            && (!map.mode || (ok(h) && s.samples >= 3 && t - s.since >= 0.249));
          // (the start may wait a moment: the frame the sign lands on can be one the tracker dropped, or inside another power's gap)
          const key = 'p:' + g.id; const was = !!s[key]; s[key] = on;
          if (on && !was) { s[key + 'At'] = t; s[key + 'Done'] = false; if (g.id === 'pinch' && cfg('pinch').on && cfg('pinch').action === 'orb' && ok(h) && ready('pinch','pinch:'+h.id,t)) shot('pinch','snap',h); }      // (DEC 12: a pinch SNAPS at once, visibly)
          const start = on && !s[key + 'Done'] && t - s[key + 'At'] <= P.late;
          if (trig(g.id, h, on, start) && start) s[key + 'Done'] = true;
        }
        // moving: an open (or resting) hand that is going somewhere
        const openish = h.pose === 'open' || h.pose === 'relaxed';      // (DEC 12: palm up is the flame's, never the trails')
        if (h.on && openish && sp > P.move.on) s.moveAt = t;
        const mv = h.on && openish && (sp > P.move.on || (t - s.moveAt < P.move.linger && sp > P.move.off * 0.2) || t - s.moveAt < P.move.linger);
        trig('move', h, mv, mv && !s.moving); s.moving = mv;
        // circling: the way the hand is going keeps turning the same way
        if (h.on && !h.held && sp > P.spin.speed && dt > 0) {
          const hd = Math.atan2(h.vy, h.vx * asp);
          if (s.head !== null) { let d = hd - s.head; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < 1.6) s.turn = clamp(s.turn + d, -P.spin.max, P.spin.max); }
          s.head = hd; s.turn -= Math.sign(s.turn) * Math.min(Math.abs(s.turn), P.spin.leak * 0.35 * dt);
        } else { s.head = null; s.turn -= Math.sign(s.turn) * Math.min(Math.abs(s.turn), P.spin.leak * 3 * dt); }
        const circ = Math.abs(s.turn) > P.spin.turn;
        if (circ) { s.spinAt = t; s.spin = Math.sign(s.turn); }
        const spOn = h.on && (circ || t - s.spinAt < P.spin.linger);
        trig('spin', h, spOn, circ && !s.spun); s.spun = spOn; if (!spOn) s.spin = 0;
      }
      // ---- the reader's own moves
      for (const e of (snap && snap.events) || []) {
        if (e.type !== 'push' && e.type !== 'pull' && e.type !== 'twist') continue;
        const h = hands.find((q) => q.id === e.id); if (!h) continue;
        if (!trig(e.type, h, false, true, { power: clamp(e.power || 1, 0.5, 1.5), facing: e.facing })) late.push({ gid: e.type, id: e.id, until: t + P.late, more: { power: clamp(e.power || 1, 0.5, 1.5), facing: e.facing } });
      }
      // a move that could not start on its own frame (a dropped frame, another power's gap) tries again for a moment
      for (let i = late.length - 1; i >= 0; i--) {
        const q = late[i], h = hands.find((x) => x.id === q.id);
        if (t > q.until || !h) { late.splice(i, 1); continue; }
        if (trig(q.gid, h, false, true, q.more)) late.splice(i, 1);
      }
      // ---- two hands: pulled apart, slammed together
      if (on2.length >= 2) {
        const a = on2[0], b = on2[1], d = Math.hypot((a.x - b.x) * asp, a.y - b.y), mid = { id: a.id, side: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: 0, vy: 0, dir: [0, -1], on: true, k: Math.min(a.k, b.k), whole: a.whole !== false && b.whole !== false, seen: a.seen !== false && b.seen !== false, held: a.held || b.held };
        const closing = two.dist === null || !(dt > 0) ? 0 : (two.dist - d) / dt;
        two.close = two.close === undefined ? closing : two.close + (closing - two.close) * (dt > 0 ? 1 - Math.exp(-dt / 0.06) : 1);
        if (d > P.clap.armed) two.wasFar = true;
        // (together = both hands open or resting, side by side for a moment: two fists that open, or a clap, are not "together")
        const calm2 = (h) => h.pose === 'open' || h.pose === 'relaxed' || h.pose === 'palmup';
        if (d < P.apart.near && calm2(a) && calm2(b)) { if (two.nearFrom === undefined || two.nearFrom < 0) two.nearFrom = t; if (t - two.nearFrom >= P.apart.dwell) two.nearAt = t; } else two.nearFrom = -1;
        if (d > P.apart.far && t - two.nearAt < P.apart.within && two.close < -0.15) { two.nearAt = -9; trig('apart', mid, false, true, { spread: d }); }
        if (d < P.clap.near && two.wasFar && two.close > P.clap.speed) { two.wasFar = false; two.nearAt = -9; trig('clap', mid, false, true, { power: clamp(two.close / 1.2, 0.6, 1.5) }); }
        two.dist = d;
      } else { two.dist = null; two.close = undefined; two.nearAt = -9; }
      }
      // ---- hold actions a move started run for their time (while their hand is there)
      for (let i = runs.length - 1; i >= 0; i--) { const r = runs[i], h = hands.find((q) => q.id === r.id && q.on); if (!h || t > r.until) { runs.splice(i, 1); continue; } want.set(r.action + ':' + r.id, { gesture: r.gesture, h }); }
      // ---- the board's test button / chat
      for (const q of queued.splice(0)) {
        const a = ACTIONS[q.action]; if (!a) continue;
        const h = on2[0] || { id: 0, side: 0, x: 0.5, y: 0.55, vx: 0, vy: 0, dir: [0, -1] };
        if (a.type === 'hold') { if (on2[0]) runs.push({ action: q.action, gesture: 'test', id: on2[0].id, until: t + (a.for || 2) }); }
        else { lastShot = -9; shot('test', q.action, h, q.more); }
      }
      // A steady, fully visible point only fires the crowd laser with a guest on stage.
      // Custom Fire assignments still belong to the host.
      if (performing && !snap?.projected && !ball && globalThis.RVMochiLive?.active?.()
        && !globalThis.RVStageHands?.blocked?.() && !globalThis.RVMochiLive?.status?.().armed) {
        for(const h of on2)if(h.seen&&!h.held&&h.whole&&h.score>=.62&&h.pose==='point'&&h.poseFor>=.26)
          want.set('laser:'+h.id,{gesture:'point',h});
      }
      oneEach(want, t);      // DEC 12: one power per hand
      // ---- what is held: fade in and out; the end of a hold
      const held = {};
      for (const [key, w] of want) {
        let s = heldK.get(key); if (!s) { s = { k: 0, since: t, action: key.split(':')[0] }; heldK.set(key, s); }
        if (!s.on) { s.since = t; s.on = true; }
        s.gesture = w.gesture; s.id = w.h.id; s.side = w.h.side; s.seenAt = t;
      }
      const releasingId = chargeHand;
      let charging = false;
      for (const [key, s] of heldK) {
        const isOn = want.has(key);
        if (!isOn && s.on) { s.on = false; lastFire[s.gesture + ':' + s.id] = t; if (s.action === 'charge' && chargeHand === s.id) chargeHand = -1; }
        s.k = clamp(s.k + (isOn ? P.kIn : -P.kOut) * dt, 0, 1);
        if (!isOn && s.k <= 0) { heldK.delete(key); continue; }
        (held[s.action] || (held[s.action] = [])).push({ id: s.id, side: s.side, gesture: s.gesture, for: t - s.since, k: s.k, on: isOn });
        if (s.action === 'charge' && isOn) { charging = true; chargeHand = s.id; }
      }
      // ---- the charge: it fills while held (the music adds), and letting go throws it out as a shockwave
      if (ball) { charge = ball.power; chargeHand = null; }
      else if (charging) {
        const n = (held.charge || []).filter((q) => q.on).length;
        charge = clamp(charge + dt * (P.charge.rate * (1 + 0.5 * (n - 1)) + P.charge.level * (A.level || 0)) + P.charge.kick * (A.kickNow || 0), 0, 1);
        if (charge >= 1) { if (chargeFullAt === null) chargeFullAt = t; } else chargeFullAt = null;
      }
      const release = !charging && chargeHand === -1;
      if (release) {
        const h = hands.find(q => ok(q) && q.id === releasingId && ['open','relaxed'].includes(q.pose));
        if (h && charge >= P.charge.min && ready('fist','release',t)) { if (shot('fist','shockwave',h,{power:charge})) lastFire.release=t; }
        charge = 0; chargeFullAt = null; chargeHand = null;
      } else if (!charging) { charge = Math.max(0, charge - dt * 0.8); chargeHand = null; }
      const spin = {}; for (const [id, s] of hs) spin[id] = s.spin;
      const cooldownMs=performing ? Math.round(1000*Math.max(0,nextFire-(o?.projected?t:(snap?.t??t)))) : 0;
      return { fired, held, charge, charging, rave, spin, ball, decision, cooldownMs };
    }
    /** DEC 12: what each hand is read as now and the one power it runs (the ?gdebug=1 overlay, the tests) */
    function debug(snap) { const out = []; for (const h of (snap && snap.hands) || []) { const o = handOwner.get(h.id); out.push({ id: h.id, pose: h.pose || '-', conf: Math.round((h.score ?? h.conf ?? 0) * 100) / 100, for: Math.round((h.poseFor || 0) * 100) / 100, power: o && o.on ? o.key.split(':')[0] : '-' }); } return out; }
    return {
      debug,
      step,
      setMap(m) { const was = map.rave, prev = map.mode, profile = map.performance, span = map.span; map = normalize(m); if (map.mode !== prev || map.performance !== profile || map.span!==span) this.reset(); if (map.rave !== was) rave = map.rave; return map; },
      map: () => JSON.parse(JSON.stringify(map)),
      fire(action, more) { if (ACTIONS[action]) queued.push({ action, more }); return !!ACTIONS[action]; },
      // A fitted host's lens changed. Invalidate uncommitted gestures,
      // preserving the current cooldown and any clap already on the hands.
      resetMeasurements() {
        if(!o?.projected)return;
        clearSpace();paths.clear();cup=clap=drawnBall=null;
        charge=0;chargeFullAt=chargeHand=null;
        for(const [key,h] of heldK)if(h.action!=='embers')heldK.delete(key);
        for(const [id,h] of handOwner)if(!heldK.has(h.key))handOwner.delete(id);
      },
      reset() { clearSpace();paths.clear(); cup = clap = embers = drawnBall = null; nextFire = -1; handOwner.clear(); two.nearAt = -9; two.close = undefined; hs.clear(); late.length = 0; runs.length = 0; heldK.clear(); charge = 0; chargeHand = null; chargeFullAt = null; lastShot = -9; for (const k of Object.keys(lastFire)) delete lastFire[k]; two.dist = null; two.wasFar = true; },
      params: P,
    };
  }
  return { create, mouth, normalize, glove, GESTURES, ACTIONS, DEFAULT_MAP, PARAMS, GLOVE_MODES, GLOVE_SET, STORE_KEY: 'vt-hand-powers', LINE: 'v9-handpowers' };
});
