// DEC 9 FACE, MASK WRAP + FACE MOVES ON SCREEN: drives a mask's ARKit-52 morphs from the 52 channels of
// js/face/face-fidelity.js, springs its hero parts, and draws what the Face Moves fire. Pure UMD; the drawing parts
// need a 2D canvas context handed in, nothing here makes a canvas, opens a camera or plays a sound by itself.
//
// TWO WAYS TO WEAR THE MORPHS (the same shapes, made by tools/face-morphs/arkit_fields.py):
//  A. a GLB with morph targets (tools/face-morphs/add_arkit_shapekeys.py), in Babylon:
//       const drv = VTFaceMorph.babylon(meshes);          // finds every morph target by its ARKit name, and the hero bones
//       drv.apply(out.bs, rig.step(dt, out.bs, a));       // each frame: 52 influences + the ears / hat / jaw bones
//  B. a real-time host mask (mask/v9/hostmask-<name>-rt.bin, the live Mask's own GL) + its morph file (build_rt_morphs.py):
//       const set = VTFaceMorph.parse(metaJson, arrayBuffer);
//       const bl = VTFaceMorph.blender(set, basePoints, stride);   // basePoints: the mesh's own Float32Array (never written)
//       const r = bl.apply(weights, outPoints);           // outPoints: a copy the page uploads; r = { lo, hi } the points that changed
//       weights = VTFaceMorph.weights(set, out.bs, rig.step(...))   // Float32Array over set.names (the 52 + the hero shapes)
//
// THE HERO PARTS (VTFaceMorph.rig): the ears and the hat are SPRUNG (they overshoot and settle), which no shape key can do:
//   ears   rest on how far his brows are up, kick upright when browsUp fires, flick with a wink on that side
//   hat    hops with browInnerUp, jumps when the cheek puff pops
//
// THE EFFECTS (VTFaceMorph.fx): fx.on(event) for every Face Moves event, fx.draw(ctx, t, dt, P) each frame.
//   P = { W, H, unit, lensL, lensR, mouth, nose, earL, earR, top, levels }  page pixels; "L" = HIS left (the blue lens on the Hatter)
//   lensFlashL / R   a white-hot flash on that lens, a star glint, a thin beam glint sweeping out
//   earsSpring       "!?" bursts above the hat, speed lines
//   grinGlow         the grin glows while he holds the smile, teeth sparkles twinkle along it
//   puffPop          a ring swells with the puff (levels.cheekPuff), then confetti bursts from both cheeks
//   slimeDrip        green slime strings stretch and drip from the mouth (the sound is the caller's: opts.sound('slime'))
//   steamPuff        two jets of steam from the nostrils, curling up
//   hyperBeam        hands the charge to js/v9/hyper-fx.js when the page gave one (opts.hyper = VTHyperFx.create()), else draws its own ball and beam
//   stampNope / stampApproved   a rubber stamp slams in, tilted, with a dust ring: for song reviews
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTFaceMorph = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const NAMES = ['browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
    'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft',
    'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthDimpleLeft',
    'mouthDimpleRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft', 'mouthPressRight',
    'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft',
    'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight', 'tongueOut'];
  const IDX = Object.fromEntries(NAMES.map((n, i) => [n, i]));
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const swap = (n) => (/Left$/.test(n) ? n.replace(/Left$/, 'Right') : /Right$/.test(n) ? n.replace(/Right$/, 'Left') : n);

  // ------------------------------------------------------------------ B. the real-time morph file
  function parse(meta, buf) {
    if (!meta || meta.v !== 1 || !Array.isArray(meta.shapes)) throw new Error('morphs: not a version 1 file');
    const ab = buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf;
    const unique = meta.unique || meta.points;
    const shapes = meta.shapes.map((s) => {
      if (s.off % 4 || s.off + s.count * 10 > ab.byteLength) throw new Error('morphs: ' + s.name + ' runs past the file');
      return { name: s.name, idx: new Uint32Array(ab, s.off, s.count), d: new Int16Array(ab, s.off + s.count * 4, s.count * 3) };
    });
    for (const s of shapes) for (let i = 0; i < s.idx.length; i += 997) if (s.idx[i] >= unique) throw new Error('morphs: ' + s.name + ' points past the mesh');
    // the weld: a real-time mesh repeats a position once per triangle corner; the shapes are stored once per POSITION
    let start = null, list = null, map = null;
    if (meta.weld) {
      if (meta.weld.off % 4 || meta.weld.off + meta.points * 4 > ab.byteLength) throw new Error('morphs: the weld map runs past the file');
      map = new Uint32Array(ab, meta.weld.off, meta.points); start = new Uint32Array(unique + 1); list = new Uint32Array(meta.points);
      for (let p = 0; p < meta.points; p++) { if (map[p] >= unique) throw new Error('morphs: bad weld map'); start[map[p] + 1]++; }
      for (let u = 0; u < unique; u++) start[u + 1] += start[u];
      const fill = start.slice(0, unique); for (let p = 0; p < meta.points; p++) list[fill[map[p]]++] = p;
    }
    return { points: meta.points, unique, scale: meta.scale, names: shapes.map((s) => s.name), shapes, weld: start ? { start, list, map } : null, anchors: meta.anchors || null };
  }
  /** CPU blend: only the points a live shape touches are written; the ones last frame touched are put back first.
   *  A shape under `floor` (0.01) is not live: resting noise must not wake 52 shapes. */
  function blender(set, base, stride, floor) {
    const S = stride || 3, n = set.points, U = set.unique || n, FL = floor == null ? 0.01 : floor, W = set.weld;
    if (base.length < n * S) throw new Error('morphs: the mesh has fewer points than the morph file');
    const acc = new Float32Array(U * 3), mark = new Uint8Array(U);
    const ws0 = W ? W.start : null, wl = W ? W.list : null;
    let dirty = new Uint32Array(4096), was = new Uint32Array(4096), nd = 0, last = null;
    /** write the points of the positions q[0..count): base + acc when add, base alone when not (skipping the ones still marked) */
    function scatter(q, count, out, add, range) {
      let lo = range[0], hi = range[1];
      for (let k = 0; k < count; k++) {
        const u = q[k]; if (!add && mark[u]) continue;
        const a = u * 3, x = add ? acc[a] : 0, y = add ? acc[a + 1] : 0, z = add ? acc[a + 2] : 0;
        if (wl) { for (let m = ws0[u], e = ws0[u + 1]; m < e; m++) { const i = wl[m], o = i * S; out[o] = base[o] + x; out[o + 1] = base[o + 1] + y; out[o + 2] = base[o + 2] + z; if (i < lo) lo = i; if (i > hi) hi = i; } }
        else { const o = u * S; out[o] = base[o] + x; out[o + 1] = base[o + 1] + y; out[o + 2] = base[o + 2] + z; if (u < lo) lo = u; if (u > hi) hi = u; }
      }
      range[0] = lo; range[1] = hi;
    }
    const range = [0, 0], wPrev = new Float32Array(set.shapes.length);
    return {
      apply(w, out) {
        // nothing moved by more than 1/250 since the last blend: the points are already right (a still face costs nothing)
        let same = !!last; for (let i = 0; same && i < set.shapes.length; i++) { const v = w[i] > FL || w[i] < -FL ? w[i] : 0; if (Math.abs(v - wPrev[i]) > 0.004) same = false; }
        if (same) { last = { lo: 0, hi: 0, moved: nd, live: last.live, same: true }; return last; }
        for (let i = 0; i < set.shapes.length; i++) wPrev[i] = w[i] > FL || w[i] < -FL ? w[i] : 0;
        const old = nd, t = was; was = dirty; dirty = t;             // `was` = what the last frame moved
        if (dirty.length < was.length) dirty = new Uint32Array(was.length);
        for (let k = 0; k < old; k++) { const a = was[k] * 3; acc[a] = 0; acc[a + 1] = 0; acc[a + 2] = 0; mark[was[k]] = 0; }
        nd = 0; let live = 0;
        for (let s = 0; s < set.shapes.length; s++) {
          const ws = w[s]; if (!(ws > FL || ws < -FL)) continue;
          live++; const sh = set.shapes[s], idx = sh.idx, d = sh.d, k = ws * set.scale, c = idx.length;
          if (nd + c > dirty.length) { const g = new Uint32Array(Math.max(dirty.length * 2, nd + c)); g.set(dirty.subarray(0, nd)); dirty = g; }
          for (let j = 0, q = 0; j < c; j++, q += 3) {
            const u = idx[j], a = u * 3;
            acc[a] += d[q] * k; acc[a + 1] += d[q + 1] * k; acc[a + 2] += d[q + 2] * k;
            if (mark[u] === 0) { mark[u] = 1; dirty[nd++] = u; }
          }
        }
        range[0] = n; range[1] = -1;
        scatter(dirty, nd, out, true, range);
        scatter(was, old, out, false, range);                        // moved last frame, not this one: back to the mesh's own place
        last = { lo: range[1] >= range[0] ? range[0] : 0, hi: range[1] >= range[0] ? range[1] + 1 : 0, moved: nd, live };
        return last;
      },
      stats: () => last,
    };
  }
  /** The GPU way (for a page that would rather not upload points every frame): the shapes as ONE integer texture array,
   *  a layer per shape, a texel per welded position (x, y, z as i16; multiply by set.scale), and the vertex shader lines
   *  that add up to 24 live shapes. The mesh needs one more attribute: its welded id (set.weld.map as floats).
   *  NOT YET RUN ON A GPU (Dec 10): the CPU blender above is the tested path. */
  function gpuData(set, width) {
    const Wd = width || 2048, rows = Math.ceil(set.unique / Wd), data = new Int16Array(Wd * rows * set.shapes.length * 4);
    set.shapes.forEach((sh, L) => { const o = L * Wd * rows * 4; for (let j = 0; j < sh.idx.length; j++) { const t = o + sh.idx[j] * 4; data[t] = sh.d[j * 3]; data[t + 1] = sh.d[j * 3 + 1]; data[t + 2] = sh.d[j * 3 + 2]; } });
    const glsl = ['uniform highp isampler2DArray uMorph; uniform int uLive; uniform int uShape[24]; uniform float uWeight[24]; uniform float uMorphScale;',
      'vec3 morphed(vec3 p, float weldId) { ivec2 st = ivec2(int(weldId) % ' + Wd + ', int(weldId) / ' + Wd + ');',
      '  for (int i = 0; i < 24; i++) { if (i >= uLive) break; p += vec3(texelFetch(uMorph, ivec3(st, uShape[i]), 0).xyz) * (uWeight[i] * uMorphScale); } return p; }'].join('\n');
    return { width: Wd, height: rows, layers: set.shapes.length, data, internalFormat: 'RGBA16I', format: 'RGBA_INTEGER', type: 'SHORT', glsl };
  }
  /** the 52 channels (+ the rig) -> a weight per shape of the set. opts.mirror: the page shows him mirrored, so Left and Right swap. */
  function weights(set, bs, rig, opts) {
    const w = weights._w && weights._w.length === set.names.length ? weights._w : (weights._w = new Float32Array(set.names.length));
    const mirror = !!(opts && opts.mirror), gain = (opts && opts.gain) || 1;
    for (let s = 0; s < set.names.length; s++) {
      const n = set.names[s], i = IDX[mirror ? swap(n) : n];
      if (i !== undefined) w[s] = clamp01(bs[i] * gain);
      else if (rig) w[s] = n === 'heroEarLeftUp' ? (mirror ? rig.earR : rig.earL) : n === 'heroEarRightUp' ? (mirror ? rig.earL : rig.earR) : n === 'heroHatLift' ? rig.hat : 0;
      else w[s] = 0;
    }
    return w;
  }

  // ------------------------------------------------------------------ the sprung hero parts
  function spring(freq, damp) { let x = 0, v = 0; const w = 2 * Math.PI * freq; return { step(target, dt) { const h = Math.min(dt, 0.033); for (let left = dt; left > 1e-6; left -= h) { const s = Math.min(h, left); v += (w * w * (target - x) - 2 * damp * w * v) * s; x += v * s; } return x; }, kick(dv) { v += dv; }, get x() { return x; } }; }
  function rig() {
    const eL = spring(3.2, 0.28), eR = spring(3.0, 0.3), hat = spring(2.6, 0.4);
    const r = { earL: 0, earR: 0, hat: 0,
      step(dt, bs, a) {
        const brows = Math.min(bs[IDX.browInnerUp], 0.5 * (bs[IDX.browOuterUpLeft] + bs[IDX.browOuterUpRight]));
        for (const e of (a && a.events) || []) {
          if (e.phase !== 'fire') continue;
          if (e.move === 'browsUp') { eL.kick(14); eR.kick(12.5); hat.kick(6); }
          else if (e.move === 'winkLeft') eL.kick(-5); else if (e.move === 'winkRight') eR.kick(-5);
          else if (e.move === 'cheekPuff') { hat.kick(9); eL.kick(6); eR.kick(6); }
          else if (e.move === 'headShake') { eL.kick(-6); eR.kick(6); } else if (e.move === 'headNod') hat.kick(4);
        }
        const held = a && a.levels && a.levels.browsUp ? 0.35 : 0;
        r.earL = eL.step(0.55 * brows + held + 0.25 * bs[IDX.eyeWideLeft], dt); r.earR = eR.step(0.55 * brows + held + 0.25 * bs[IDX.eyeWideRight], dt);
        r.hat = Math.max(-0.3, hat.step(0.6 * bs[IDX.browInnerUp], dt));
        return r;
      } };
    return r;
  }

  // ------------------------------------------------------------------ A. Babylon
  function babylon(meshes, opts) {
    const targets = new Array(NAMES.length).fill(null).map(() => []), bones = {}, mirror = !!(opts && opts.mirror);
    for (const m of meshes || []) {
      const mm = m.morphTargetManager;
      if (mm) for (let i = 0; i < mm.numTargets; i++) { const t = mm.getTarget(i), k = IDX[t.name]; if (k !== undefined) targets[k].push(t); }
      const sk = m.skeleton;
      if (sk) for (const b of sk.bones) if (['jaw', 'ear.L', 'ear.R', 'hat'].includes(b.name)) { const node = b.getTransformNode ? b.getTransformNode() : null; bones[b.name] = { bone: b, node, rest: node && node.rotationQuaternion ? node.rotationQuaternion.clone() : null, y: node ? node.position.y : 0 }; }
    }
    const found = targets.filter((t) => t.length).length;
    return {
      found, bones: Object.keys(bones), missing: NAMES.filter((n, i) => !targets[i].length),
      apply(bs, r) {
        for (let i = 0; i < NAMES.length; i++) { const t = targets[i]; if (!t.length) continue; const v = clamp01(bs[mirror ? IDX[swap(NAMES[i])] : i]); for (let k = 0; k < t.length; k++) t[k].influence = v; }
        if (r && typeof BABYLON !== 'undefined') {
          const turn = (b, ang) => { if (b && b.node && b.rest) b.node.rotationQuaternion = b.rest.multiply(BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Z, ang)); };
          turn(bones['ear.L'], -0.28 * (mirror ? r.earR : r.earL)); turn(bones['ear.R'], 0.28 * (mirror ? r.earL : r.earR));
          if (bones.hat && bones.hat.node) bones.hat.node.position.y = bones.hat.y + 0.06 * r.hat;
        }
      },
    };
  }

  // ------------------------------------------------------------------ the effects
  const TAU = Math.PI * 2;
  let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const CONFETTI = ['#ff2d3d', '#ffb02e', '#fff3d6', '#ff6a3d', '#ffd24a', '#c8102e'];
  function fx(opts) {
    const O = opts || {}, parts = [], live = {};          // parts: every flying thing; live: the held states by effect
    const sound = (n) => { if (typeof O.sound === 'function') { try { O.sound(n); } catch (e) { /* the caller's */ } } };
    let Plast = null, beam = null;
    const add = (p) => { if (parts.length < 900) parts.push(p); };
    function on(e) {
      const P = Plast; if (!e) return;
      if (e.phase === 'end' || e.phase === 'cancel') { if (e.fx === 'grinGlow') live.grin = 0; if (e.fx === 'puffPop' && e.phase === 'cancel') live.puff = 0; return; }
      if (e.phase === 'start') { if (e.fx === 'puffPop') live.puff = 1; if (e.fx === 'hyperBeam') sound('charge'); return; }
      if (!P) return;
      const u = P.unit, t0 = e.t;
      if (e.fx === 'lensFlashL' || e.fx === 'lensFlashR') { const c = e.fx === 'lensFlashL' ? P.lensL : P.lensR, dir = e.fx === 'lensFlashL' ? 1 : -1; add({ k: 'flash', x: c[0], y: c[1], t0, life: 0.55, dir, tint: O.tint && O.tint[e.fx] || '#fff1e0' }); sound('glint'); }
      else if (e.fx === 'earsSpring') { for (let i = 0; i < 2; i++) add({ k: 'text', s: i ? '?' : '!', x: P.top[0] + (i ? 0.55 : -0.45) * u, y: P.top[1] - 0.2 * u, vx: (i ? 1 : -1) * 0.5 * u, vy: -2.6 * u, t0, life: 1.1, rot: (i ? 1 : -1) * 0.25, size: 1.5 * u }); for (let i = 0; i < 14; i++) { const a = -Math.PI * (0.15 + 0.7 * rnd()); add({ k: 'line', x: P.top[0], y: P.top[1], a, r0: (1.1 + rnd()) * u, len: (0.4 + 0.5 * rnd()) * u, t0, life: 0.45 }); } sound('boing'); }
      else if (e.fx === 'grinGlow') { live.grin = 1; live.grinAt = t0; sound('sparkle'); }
      else if (e.fx === 'puffPop') { live.puff = 0; for (const c of [P.lensL, P.lensR]) { const cx = c[0], cy = P.mouth[1] - 0.2 * u; for (let i = 0; i < 70; i++) { const a = rnd() * TAU, sp = (2 + 5 * rnd()) * u; add({ k: 'conf', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2 * u, t0, life: 1.6 + rnd(), col: CONFETTI[(rnd() * CONFETTI.length) | 0], w: (0.06 + 0.08 * rnd()) * u, spin: (rnd() - 0.5) * 14, ph: rnd() * TAU }); } } add({ k: 'ring', x: P.mouth[0], y: P.mouth[1] - 0.3 * u, t0, life: 0.5, r: 2.4 * u }); sound('pop'); }
      else if (e.fx === 'slimeDrip') { for (let i = 0; i < 5; i++) add({ k: 'slime', x: P.mouth[0] + (i - 2) * 0.16 * u + (rnd() - 0.5) * 0.05 * u, y: P.mouth[1] + 0.12 * u, t0: t0 + i * 0.07 * rnd(), life: 1.5 + 0.7 * rnd(), len: (0.5 + 0.9 * rnd()) * u, w: (0.05 + 0.05 * rnd()) * u }); sound('slime'); }
      else if (e.fx === 'steamPuff') { for (const sd of [-1, 1]) for (let i = 0; i < 16; i++) add({ k: 'steam', x: P.nose[0] + sd * 0.1 * u, y: P.nose[1] + 0.05 * u, vx: sd * (0.9 + 1.4 * rnd()) * u, vy: (0.5 - 0.5 * rnd()) * u, t0: t0 + i * 0.018, life: 0.9 + 0.5 * rnd(), r: (0.07 + 0.06 * rnd()) * u }); sound('steam'); }
      else if (e.fx === 'hyperBeam') { beam = { t0 }; sound('beam'); }
      else if (e.fx === 'stampNope' || e.fx === 'stampApproved') { add({ k: 'stamp', s: e.fx === 'stampNope' ? 'NOPE' : 'APPROVED', col: e.fx === 'stampNope' ? '#ff2338' : '#ffb02e', x: P.W / 2, y: P.mouth[1] + 1.7 * u, t0, life: 1.9, rot: e.fx === 'stampNope' ? -0.16 : 0.1 }); sound('stamp'); }
    }
    function draw(ctx, t, dt, P) {
      Plast = P; const u = P.unit, lv = P.levels || {};
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // the grin's glow and its sparkles, while he holds the smile
      if (live.grin) {
        const k = clamp01((t - live.grinAt) / 0.25), g = ctx.createRadialGradient(P.mouth[0], P.mouth[1], 0.05 * u, P.mouth[0], P.mouth[1], 1.5 * u);
        g.addColorStop(0, 'rgba(255,214,150,' + 0.5 * k + ')'); g.addColorStop(0.4, 'rgba(255,90,40,' + 0.25 * k + ')'); g.addColorStop(1, 'rgba(255,40,20,0)');
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(P.mouth[0], P.mouth[1], 1.6 * u, 0.85 * u, 0, 0, TAU); ctx.fill();
        for (let i = 0; i < 7; i++) { const ph = (t * (1.3 + 0.17 * i) + i * 0.37) % 1, a = Math.sin(Math.PI * ph) * k, x = P.mouth[0] + (i - 3) * 0.2 * u, y = P.mouth[1] - 0.04 * u + Math.abs(i - 3) * -0.05 * u; star(ctx, x, y, (0.1 + 0.16 * a) * u, a, '#fffaf0'); }
      }
      // the cheek puff swelling
      if (live.puff && lv.cheekPuff > 0) { const k = lv.cheekPuff; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,190,90,' + (0.25 + 0.5 * k) + ')'; ctx.lineWidth = (0.03 + 0.05 * k) * u; const wob = 1 + 0.03 * Math.sin(t * 40) * k; ctx.beginPath(); ctx.ellipse(P.mouth[0], P.mouth[1] - 0.3 * u, (1.5 + 0.7 * k) * u * wob, (1.2 + 0.5 * k) * u / wob, 0, 0, TAU); ctx.stroke(); }
      // the hyper beam: the charge, then the beam (hyper-fx.js when the page has it)
      const charge = lv.mouthO || 0, bAge = beam ? t - beam.t0 : -1, beamOn = bAge >= 0 && bAge < 1.6;
      if (!beamOn && beam && bAge >= 1.6) beam = null;
      if (charge > 0.01 || beamOn) {
        const HP = { W: P.W, H: P.H, t, mouth: P.mouth, unit: u, charge: beamOn ? 1 : charge, beam: beamOn ? Math.min(1, bAge / 0.12) * clamp01((1.6 - bAge) / 0.25) : 0, age: Math.max(0, bAge), to: [P.mouth[0], P.H * 1.05], front: 1, w0: 0.5 * u, wE: 2.2 * u, dim: 0.5, lite: 1, alpha: 1 };
        let done = false; if (O.hyper && typeof O.hyper.draw === 'function') { try { done = O.hyper.draw(ctx, HP) !== false; } catch (e) { done = false; } }
        if (!done) {
          ctx.globalCompositeOperation = 'lighter'; const r = (0.25 + 0.55 * HP.charge) * u * (1 + 0.05 * Math.sin(t * 50));
          const g = ctx.createRadialGradient(P.mouth[0], P.mouth[1], 0, P.mouth[0], P.mouth[1], r * 2.2); g.addColorStop(0, 'rgba(255,255,240,' + (0.5 + 0.5 * HP.charge) + ')'); g.addColorStop(0.3, 'rgba(255,120,40,0.7)'); g.addColorStop(1, 'rgba(200,16,46,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(P.mouth[0], P.mouth[1], r * 2.2, 0, TAU); ctx.fill();
          for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + t * 3, rr = (2.4 - 1.6 * ((t * 1.7 + i * 0.13) % 1)) * u; ctx.strokeStyle = 'rgba(255,170,90,' + 0.5 * HP.charge + ')'; ctx.lineWidth = 0.02 * u; ctx.beginPath(); ctx.moveTo(P.mouth[0] + Math.cos(a) * rr, P.mouth[1] + Math.sin(a) * rr); ctx.lineTo(P.mouth[0] + Math.cos(a + 0.25) * rr * 0.8, P.mouth[1] + Math.sin(a + 0.25) * rr * 0.8); ctx.stroke(); }
          if (HP.beam > 0) { const w = (0.5 + 1.7 * HP.beam) * u, gy = ctx.createLinearGradient(P.mouth[0] - w, 0, P.mouth[0] + w, 0); gy.addColorStop(0, 'rgba(200,16,46,0)'); gy.addColorStop(0.3, 'rgba(255,90,30,' + 0.8 * HP.beam + ')'); gy.addColorStop(0.5, 'rgba(255,255,240,' + HP.beam + ')'); gy.addColorStop(0.7, 'rgba(255,90,30,' + 0.8 * HP.beam + ')'); gy.addColorStop(1, 'rgba(200,16,46,0)'); ctx.fillStyle = gy; ctx.beginPath(); ctx.moveTo(P.mouth[0] - 0.3 * w, P.mouth[1]); ctx.lineTo(P.mouth[0] - w * 1.6, P.H); ctx.lineTo(P.mouth[0] + w * 1.6, P.H); ctx.lineTo(P.mouth[0] + 0.3 * w, P.mouth[1]); ctx.fill(); }
        }
      }
      // the flying things
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i], age = t - p.t0; if (age < 0) continue; if (age > p.life) { parts.splice(i, 1); continue; }
        const q = age / p.life; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        if (p.k === 'flash') {
          ctx.globalCompositeOperation = 'lighter'; const a = Math.pow(1 - q, 2), r = (0.5 + 1.6 * q) * u, g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          g.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g.addColorStop(0.35, 'rgba(255,200,150,' + 0.6 * a + ')'); g.addColorStop(1, 'rgba(255,80,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
          star(ctx, p.x, p.y, (0.5 + 1.4 * Math.sin(Math.PI * Math.min(1, q * 1.6))) * u, a, p.tint);
          const sw = clamp01(q * 2.2), bx = p.x + p.dir * sw * 3.2 * u, by = p.y - sw * 0.5 * u, ga = Math.sin(Math.PI * sw); ctx.strokeStyle = 'rgba(255,245,230,' + 0.9 * ga + ')'; ctx.lineWidth = 0.035 * u; ctx.beginPath(); ctx.moveTo(p.x + p.dir * 0.2 * u, p.y); ctx.lineTo(bx, by); ctx.stroke(); star(ctx, bx, by, 0.25 * u * ga, ga, '#ffffff');
        } else if (p.k === 'text') {
          const x = p.x + p.vx * age, y = p.y + p.vy * age + 2.2 * u * age * age, sc = 1 + 0.5 * Math.sin(Math.PI * Math.min(1, age / 0.18)) * (age < 0.18 ? 1 : 0); ctx.globalAlpha = clamp01((1 - q) * 3);
          ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + 0.2 * Math.sin(age * 9)); ctx.font = '900 ' + Math.round(p.size * sc) + 'px "Chakra Petch", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 0.14 * u; ctx.strokeStyle = '#1a0606'; ctx.strokeText(p.s, 0, 0); ctx.fillStyle = p.s === '!' ? '#ff2338' : '#ffb02e'; ctx.fillText(p.s, 0, 0); ctx.restore();
        } else if (p.k === 'line') {
          const r = p.r0 + q * 1.2 * u; ctx.globalAlpha = 1 - q; ctx.strokeStyle = '#fff1dc'; ctx.lineWidth = 0.035 * u; ctx.beginPath(); ctx.moveTo(p.x + Math.cos(p.a) * r, p.y + Math.sin(p.a) * r); ctx.lineTo(p.x + Math.cos(p.a) * (r + p.len), p.y + Math.sin(p.a) * (r + p.len)); ctx.stroke();
        } else if (p.k === 'conf') {
          const drag = Math.exp(-1.8 * age), x = p.x + p.vx * (1 - drag) / 1.8, y = p.y + p.vy * (1 - drag) / 1.8 + 3.2 * u * age * age; ctx.globalAlpha = clamp01((1 - q) * 2.5);
          ctx.save(); ctx.translate(x, y); ctx.rotate(p.ph + p.spin * age); ctx.scale(1, Math.cos(p.ph + age * 9)); ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.w * 0.3, p.w, p.w * 0.6); ctx.restore();
        } else if (p.k === 'ring') {
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - q; ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = (0.12 * (1 - q) + 0.01) * u; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.3 + 0.7 * Math.sqrt(q)), 0, TAU); ctx.stroke();
        } else if (p.k === 'slime') {
          const grow = clamp01(age / 0.5), len = p.len * (1 - Math.pow(1 - grow, 2)), drop = age > 0.55 ? (age - 0.55) : 0, a = clamp01((1 - q) * 3);
          const g = ctx.createLinearGradient(0, p.y, 0, p.y + len); g.addColorStop(0, 'rgba(150,255,60,' + 0.95 * a + ')'); g.addColorStop(1, 'rgba(60,200,30,' + 0.9 * a + ')');
          ctx.strokeStyle = g; ctx.lineWidth = p.w * (1 - 0.5 * grow); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(p.x + 0.04 * u * Math.sin(age * 5), p.y + len * 0.5, p.x, p.y + len); ctx.stroke();
          const by = p.y + len + 4.5 * u * drop * drop; ctx.fillStyle = 'rgba(140,250,60,' + a + ')'; ctx.beginPath(); ctx.ellipse(p.x, by, p.w * 0.9, p.w * (1.1 + 1.5 * drop), 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(240,255,220,' + 0.8 * a + ')'; ctx.beginPath(); ctx.arc(p.x - p.w * 0.25, by - p.w * 0.3, p.w * 0.22, 0, TAU); ctx.fill();
        } else if (p.k === 'steam') {
          const drag = 1 - Math.exp(-2.5 * age), x = p.x + p.vx * drag / 2.5 + 0.08 * u * Math.sin(age * 7 + p.r), y = p.y + p.vy * drag / 2.5 - 1.3 * u * age * age, r = p.r * (1 + 4 * q), a = 0.35 * Math.sin(Math.PI * Math.min(1, q * 1.15));
          const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,240,225,' + a + ')'); g.addColorStop(1, 'rgba(255,220,200,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        } else if (p.k === 'stamp') {
          const slam = clamp01(age / 0.14), sc = 2.6 - 1.6 * (1 - Math.pow(1 - slam, 3)), a = age < 1.5 ? 1 : clamp01((p.life - age) / 0.4), shake = age > 0.14 && age < 0.3 ? Math.sin(age * 160) * 0.03 * u : 0;
          ctx.save(); ctx.translate(p.x + shake, p.y); ctx.rotate(p.rot); ctx.scale(sc, sc); ctx.globalAlpha = a * slam; const fs = 0.95 * u; ctx.font = '900 ' + Math.round(fs) + 'px "Chakra Petch", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const tw = ctx.measureText(p.s).width || fs * p.s.length * 0.62, bw = tw + 0.7 * u, bh = fs * 1.45; ctx.lineWidth = 0.1 * u; ctx.strokeStyle = p.col; ctx.fillStyle = 'rgba(20,6,6,0.55)'; rr(ctx, -bw / 2, -bh / 2, bw, bh, 0.16 * u); ctx.fill(); ctx.stroke(); ctx.lineWidth = 0.03 * u; rr(ctx, -bw / 2 + 0.11 * u, -bh / 2 + 0.11 * u, bw - 0.22 * u, bh - 0.22 * u, 0.1 * u); ctx.stroke(); ctx.fillStyle = p.col; ctx.fillText(p.s, 0, 0.04 * u); ctx.restore();
          if (age > 0.14 && age < 0.6) { const k = (age - 0.14) / 0.46; ctx.globalAlpha = 0.6 * (1 - k); ctx.strokeStyle = p.col; ctx.lineWidth = 0.05 * u * (1 - k); ctx.beginPath(); ctx.ellipse(p.x, p.y, (2.2 + 2.6 * k) * u, (0.8 + 0.9 * k) * u, p.rot, 0, TAU); ctx.stroke(); }
        }
      }
      ctx.restore();
    }
    return { on, draw, count: () => parts.length, state: () => ({ ...live, beam: !!beam }) };
  }
  function star(ctx, x, y, r, a, col) {
    if (!(r > 0) || !(a > 0)) return; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, a); ctx.fillStyle = col; ctx.translate(x, y);
    for (let k = 0; k < 2; k++) { ctx.rotate(k ? Math.PI / 4 : 0); const s = k ? 0.45 : 1; ctx.beginPath(); ctx.moveTo(0, -r * s); ctx.quadraticCurveTo(0, 0, r * s, 0); ctx.quadraticCurveTo(0, 0, 0, r * s); ctx.quadraticCurveTo(0, 0, -r * s, 0); ctx.quadraticCurveTo(0, 0, 0, -r * s); ctx.fill(); }
    ctx.restore();
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); }

  return { parse, blender, gpuData, weights, rig, babylon, fx, NAMES, IDX };
});
