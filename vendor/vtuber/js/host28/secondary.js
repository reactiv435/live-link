// Small, optional secondary motion on the native Faceit hosts only. The artist
// specifies a pivot chain for each moving part. Never infer loose parts by mesh name.
(function (G) {
  'use strict';
  // Whole-chain cone in degrees, natural frequency (Hz), damping ratio, and
  // response per head length / second. The end links lag a little more.
  const profiles = {
    Fringe:     [ 2.0, 4.6, 0.94, 0.18],
    Lock:       [ 8.0, 3.5, 0.81, 0.23],
    BackHair:   [16.0, 2.7, 0.72, 0.27],
    Earring:    [13.0, 4.2, 0.62, 0.33],
    Cuff:       [ 7.0, 3.9, 0.84, 0.17],
    Cardigan:   [ 9.0, 2.9, 0.87, 0.19],
    CoatTie:    [17.0, 2.4, 0.72, 0.25],
    CoatFlap:   [12.0, 2.3, 0.82, 0.22],
    SkirtFront: [ 6.0, 3.3, 0.90, 0.17],
    SkirtSide:  [10.0, 2.9, 0.83, 0.21],
    SkirtBack:  [14.0, 2.5, 0.79, 0.24],
    CatEarTip:  [ 6.0, 5.1, 0.61, 0.25],
    RabbitTip:  [17.0, 3.1, 0.54, 0.28],
    CatTail:    [23.0, 1.9, 0.67, 0.33]
  };

  function create(hero, B) {
    const chains = [], size = hero.anchor.crown - hero.anchor.chin;
    const authored = new Set((hero.idle?.targetedAnimations || []).map(t => t.target));
    const eyes = hero.node('RV_Eyes');
    let enabled = true, earGain = 1;

    function add(kind, side, parent, count) {
      const prefix = 'RV_' + kind + (side ? '.' + side : '');
      const anchor = hero.node(parent);
      if (!anchor) return;
      const nodes = [];
      for (let j = 1; j <= count; j++) {
        const node = hero.node(prefix + '.0' + j);
        if (!node) break;
        if (authored.has(node) || !node.rotationQuaternion ||
            (j === 1 ? !node.isDescendantOf(anchor) : node.parent !== nodes[j - 2])) return;
        nodes.push(node);
      }
      if (!nodes.length) return;
      const [degrees, hz, damping, gain] = profiles[kind];
      const links = nodes.map((node, n) => ({
        node, rest: node.rotationQuaternion.clone(),
        // Positive weights sum to one, so the total bend is capped even on a long chain.
        limit: degrees * Math.PI / 180 * 2 * (n + 1) / (nodes.length * (nodes.length + 1)),
        omega: 2 * Math.PI * hz * (1 - 0.27 * n / Math.max(1, nodes.length - 1)),
        x: 0, z: 0, vx: 0, vz: 0
      }));
      chains.push({ prefix, kind, side, links, damping, gain, guard: kind === 'Fringe' || kind === 'Lock',
        prev: new B.Vector3(), primed: false, ax: 0, az: 0, lastJaw: 0, voice:0, wink: false, kick: 0, cooldown: 0 });
    }

    for (const side of ['L', 'R']) {
      for (const part of ['Fringe', 'Lock', 'BackHair', 'Earring']) add(part, side, 'Head', 4);
      add('Cuff', side, side === 'L' ? 'LeftArm' : 'RightArm', 2);
      if (hero.id === 'cat07') {
        for (const panel of ['SkirtFront', 'SkirtSide', 'SkirtBack']) add(panel, side, 'Hips', 3);
        add('CatEarTip', side, 'ear.' + side, 2);
      } else if (hero.id === 'hatter15') {
        add('Cardigan', side, 'Hips', 3);
        add('CoatTie', side, 'Hips', 3);
        add('CoatFlap', side, 'Hips', 3);
        add('RabbitTip', side, 'ear.' + side, 3);
      }
    }
    add('BackHair', 'C', 'Head', 4);
    if (hero.id === 'cat07') add('CatTail', '', 'Hips', 6);
    if (!chains.length) return null;

    const xAxis = new B.Vector3(), yAxis = new B.Vector3(), zAxis = new B.Vector3();
    const probe = new B.Vector3(), delta = new B.Vector3(), q = new B.Quaternion();
    const dot = B.Vector3.Dot;
    function reset() {
      for (const c of chains) {
        c.primed = c.wink = false; c.ax = c.az = c.kick = c.cooldown = c.voice = c.lastJaw = 0;
        for (const j of c.links) {
          j.x = j.z = j.vx = j.vz = 0;
          j.node.rotationQuaternion.copyFrom(j.rest);
        }
      }
    }

    function apply(c) {
      const gain = c.kind === 'RabbitTip' ? earGain : 1;
      for (const j of c.links) {
        const r = Math.hypot(j.x, j.z), half = r * j.limit * gain * 0.5;
        const k = r > 1e-7 ? Math.sin(half) / r : 0;
        q.set(j.x * k, 0, j.z * k, Math.cos(half));
        j.rest.multiplyToRef(q, j.node.rotationQuaternion);
      }
    }
    function setEarLift(value) {
      const t = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
      // These pivots rest on the hanging ear. Let the authored arc take
      // over while it lifts away from them. The spring continues integrating
      // quietly, so it resumes on the current syllable as the ear returns.
      const gain = 1 - t * t * (3 - 2 * t);
      if (gain === earGain) return;
      earGain = gain;
      if (enabled) for (const c of chains) if (c.kind === 'RabbitTip') apply(c);
    }
    function step(seconds, bs, idx) {
      if (!enabled || !(seconds > 0) || !Number.isFinite(seconds)) return;
      const dt = Math.min(seconds, 1 / 15), steps = Math.ceil(dt * 120), h = dt / steps;
      eyes.computeWorldMatrix(true);
      const eye = eyes.getAbsolutePosition();
      for (const c of chains) {
        const first = c.links[0];
        // Measure an unbent point near the free end, including head and limb
        // rotation. Last frame's spring pose can never feed itself back in.
        first.node.rotationQuaternion.copyFrom(first.rest);
        const m = first.node.computeWorldMatrix(true);
        B.Vector3.TransformNormalToRef(B.Axis.X, m, xAxis); xAxis.normalize();
        B.Vector3.TransformNormalToRef(B.Axis.Y, m, yAxis); yAxis.normalize();
        B.Vector3.TransformNormalToRef(B.Axis.Z, m, zAxis); zAxis.normalize();
        const offset = size * 0.43;
        probe.set(m.m[12] + yAxis.x * offset, m.m[13] + yAxis.y * offset, m.m[14] + yAxis.z * offset);
        probe.subtractToRef(c.prev, delta);
        c.prev.copyFrom(probe);
        if (!c.primed || seconds > 0.09 || delta.lengthSquared() > size * size) {
          c.primed = true; c.ax = c.az = 0;
        } else {
          const k = c.gain / (size * Math.max(dt, 1 / 240));
          const a = 1 - Math.exp(-24 * dt);
          c.ax += (Math.tanh(-dot(delta, zAxis) * k) - c.ax) * a;
          c.az += (Math.tanh( dot(delta, xAxis) * k) - c.az) * a;
        }
        // Only a deliberate one-sided blink twitches a cat tip. Both ear
        // roots remain under the brow response in VTFaceMorph.
        if (c.kind === 'CatEarTip') {
          const left = c.side === 'L';
          const wink = bs[left ? idx.eyeBlinkLeft : idx.eyeBlinkRight] > 0.76 &&
            bs[left ? idx.eyeBlinkRight : idx.eyeBlinkLeft] < 0.30;
          c.cooldown = Math.max(0, c.cooldown - dt);
          if (wink && !c.wink && !c.cooldown) { c.kick = left ? -0.85 : 0.85; c.cooldown = 0.45; }
          c.wink = wink;
        }
        if (c.kind === 'RabbitTip') {
          // Brief asymmetric responses to syllable onsets, not a metronome.
          // The ear bases stay expressive and the authored lift owns big drops.
          const jaw = Math.min(1, Math.max(0, bs[idx.jawOpen] || 0));
          const accent = (jaw - c.lastJaw) / Math.max(dt, 1/120);
          c.lastJaw = jaw;
          c.cooldown = Math.max(0, c.cooldown - dt);
          const side = c.side === 'L' ? -1 : 1;
          if (!c.cooldown && jaw > .043 && accent > .46) {
            c.kick = side * Math.min(.99, .46 + Math.abs(accent)*.14);
            c.cooldown = side<0 ? .155 : .183;
          }
          c.voice += (Math.min(.46,jaw*1.48) - c.voice) * (1-Math.exp(-dt*(side<0?12:9)));
        }
        let gx = 0, gz = 0;
        if (c.guard) {
          // Project out any rotation that would swing a temple lock inward.
          probe.subtractToRef(eye, delta);
          gx = dot(delta, zAxis); gz = -dot(delta, xAxis);
          const length = Math.hypot(gx, gz);
          if (length > size * 0.03) { gx /= length; gz /= length; }
          else { gx = gz = 0; }
        }
        for (let pass = 0; pass < steps; pass++) {
          let tx = c.ax, tz = c.az + c.kick + (c.side==='L'?-c.voice:c.voice);
          c.kick *= Math.exp((c.kind==='RabbitTip'?-13:-29) * h);
          for (const j of c.links) {
            const w = j.omega, drag = 2 * c.damping * w;
            j.vx += ((tx - j.x) * w * w - drag * j.vx) * h;
            j.vz += ((tz - j.z) * w * w - drag * j.vz) * h;
            j.x += j.vx * h; j.z += j.vz * h;
            if (c.guard) {
              if (!gx && !gz) j.x = j.z = j.vx = j.vz = 0;
              const inward = Math.min(0, gx * j.x + gz * j.z);
              j.x -= gx * inward; j.z -= gz * inward;
              if (inward < 0) {
                const speed = Math.min(0, gx * j.vx + gz * j.vz);
                j.vx -= gx * speed; j.vz -= gz * speed;
              }
            }
            const r = Math.hypot(j.x, j.z);
            if (r > 1) {
              j.x /= r; j.z /= r;
              const outward = Math.max(0, j.x * j.vx + j.z * j.vz);
              j.vx -= j.x * outward; j.vz -= j.z * outward;
            }
            tx = 0.55 * j.x + 0.45 * tx; tz = 0.55 * j.z + 0.45 * tz;
          }
        }
        apply(c);
      }
    }
    return {
      step, reset, setEarLift, names: chains.map(c => c.prefix),
      get earGain() { return earGain; },
      get enabled() { return enabled; },
      setEnabled(on) { enabled = !!on; if (!enabled) reset(); }
    };
  }

  G.RVHostSecondary = { create };
})(window);
