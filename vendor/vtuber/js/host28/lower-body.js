// LIVE Link 2.9. Native 07 / 15 opt-in leg layer, applied AFTER VTBody.
// begin() removes only our previous edits before the next idle/body pass.
// Everything is solved in hero.root child space, as in js/body.js. +X is
// picture right, +Y up, +Z toward the camera. No edits to holder or camera.
(function (G) {
  'use strict';
  const finite = Number.isFinite;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const mix = (a, b, f) => a + (b - a) * f;
  const ease = (dt, rate) => -Math.expm1(-dt * rate);
  const smooth = v => v*v*(3-2*v);
  const towards = (v, goal, step) => v + clamp(goal-v, -step, step);
  const length = p => Math.hypot(...p);
  const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const scale = (a, k) => [a[0]*k, a[1]*k, a[2]*k];
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = (a, fallback) => { const n = length(a); return n > 1e-7 ? scale(a, 1/n) : fallback; };
  const blend = (a, b, f) => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)];
  const project = (v, axis) => sub(v, scale(axis, dot(v, axis)));
  const vec = p => [p.x, p.y, p.z];
  const rotation = q => [q.x, q.y, q.z, q.w];
  const identity = [0, 0, 0, 1];
  const inverse = q => [-q[0], -q[1], -q[2], q[3]];
  const qUnit = q => {
    const n = length(q);
    return n > 1e-7 ? [q[0]/n, q[1]/n, q[2]/n, q[3]/n] : identity;
  };
  const qMul = (a, b) => [
    a[3]*b[0] + a[0]*b[3] + a[1]*b[2] - a[2]*b[1],
    a[3]*b[1] - a[0]*b[2] + a[1]*b[3] + a[2]*b[0],
    a[3]*b[2] + a[0]*b[1] - a[1]*b[0] + a[2]*b[3],
    a[3]*b[3] - a[0]*b[0] - a[1]*b[1] - a[2]*b[2]
  ];
  const rotate = (q, v) => {
    const t = scale(cross(q, v), 2);
    return add(v, add(scale(t, q[3]), cross(q, t)));
  };
  const axisAngle = (n, angle) => [...scale(n, Math.sin(angle / 2)), Math.cos(angle / 2)];
  const fromTo = (a, b) => {
    const c = clamp(dot(a, b), -1, 1);
    if (c > 0.999999) return identity;
    if (c < -0.9999) {
      const v = cross(a, Math.abs(a[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]);
      return [...unit(v, [0, 0, 1]), 0];
    }
    return qUnit([...cross(a, b), 1 + c]);
  };
  const qMix = (a, b, f) => {
    const sign = dot(a, b) + a[3]*b[3] < 0 ? -1 : 1;
    return qUnit(a.map((x, i) => mix(x, sign*b[i], f)));
  };
  const bounded = (x, lo, hi) => finite(x) && x >= lo && x <= hi;
  const packetAgeMs = 390;
  const direction = v => Array.isArray(v) && v.length === 3 && v.every(finite) && bounded(length(v), 0.98, 1.02);
  function validPose(perf, host) {
    const p = perf?.lowerBody;
    // Match worker-hub's paired-camera window. A desktop pose may lead a
    // phone face by 150 ms. Rounded packet times can hit the upper limits.
    if (p?.v !== 1 || p.host !== host || !finite(p.at) || !finite(p.run) || p.run < 0 || p.at < p.run ||
        !finite(perf.at) || !finite(perf.sent) || perf.at > perf.sent + 1 ||
        !bounded(p.c, 0.39, 1) || !bounded(p.roll, -0.3, 0.3) || !bounded(p.turn, -0.72, 0.72) ||
        !Array.isArray(p.shift) || p.shift.length !== 3 || !p.shift.every(v => bounded(v, -0.5, 0.5)) ||
        !bounded(perf.at - p.at, -150, 300) || !bounded(perf.sent - p.at, -1, packetAgeMs)) return false;
    for (const leg of [p.l, p.r]) {
      if (!leg || !direction(leg.ankle) || !direction(leg.thigh) ||
          !bounded(leg.c, 0.39, 1) || !bounded(leg.bend, 0, 2.5) ||
          !bounded(leg.yaw, -1.05, 1.05) || !bounded(leg.pitch, -0.7, 0.55) ||
          !bounded(leg.lift, 0, 1.21) || typeof leg.plant !== 'boolean') return false;
    }
    return true;
  }

  // Only a new, checked pair of legs may vote. The detector gives unit
  // hip-to-ankle and hip-to-knee directions and a knee bend in radians.
  // Reconstruct a shin with equal *performer* segments for classification
  // only. The actual solve below uses each avatar's different proportions.
  function postureVote(p) {
    if (p.c < .54 || !(p.l.plant || p.r.plant)) return '';
    const forward = [Math.sin(p.turn), 0, Math.cos(p.turn)];
    let seated = p.shift[1] < -.205 && Math.max(p.l.lift,p.r.lift) < .09;
    let standing = p.shift[1] > -.145;
    for (const leg of [p.l,p.r]) {
      const { ankle, thigh, bend } = leg;
      if (leg.c < .54) return '';
      const n = 2*Math.cos(.5*bend), ahead = dot(ankle,forward);
      const shinY = n*ankle[1]-thigh[1], shinZ = n*ahead-dot(thigh,forward);
      // A squat usually folds the shins back under the hips. Require feet
      // ahead of the pelvis, knees forward and both shins mostly vertical.
      seated &&= bend > 1.02 && bend < 2.14 && thigh[1] > -.48 && thigh[1] < .26 &&
        dot(thigh,forward) > .64 && ahead > .37 && shinY < -.63 && shinZ > -.41 && shinZ < .54;
      // Standing up into a walk need not end in a two-foot freeze.
      standing &&= leg.plant ? bend < .68 && thigh[1] < -.76 && ankle[1] < -.79 :
        bend < 1.05 && thigh[1] < -.59 && ankle[1] < -.71;
    }
    return seated ? 'seated' : standing ? 'standing' : '';
  }

  function postureFor(rig, id) {
    // 07 has a short femur above tall boots and a ruffled skirt. A shallower
    // angle and slightly closer knees keep the front panels together. Use
    // the actual leg lengths for the seat height and the step back.
    const upper = .5*(rig.legs[0].upper+rig.legs[1].upper);
    const angle = id === 'cat07' ? 1.32 : 1.415;
    const out = id === 'cat07' ? .045 : .145;
    const span = rig.legLength;
    let known, vote, since, votes, visible, seenAt, first, frames, liftedAt;
    let wide, hold, seat, support, origin;
    function reset() {
      known = 'unknown'; vote = ''; votes = frames = 0;
      since = seenAt = first = liftedAt = -Infinity;
      visible = false; wide = hold = seat = 0;
      support = origin = null;
    }
    reset();
    function observe(p, observed, restart) {
      // Accumulate distinct exposure time, never display frames. A delayed
      // repeat, camera switch or gap cannot complete a pending decision.
      if (observed-seenAt > 1080) visible = false;
      if (restart || observed-seenAt > 355 || observed <= seenAt) {
        votes = frames = 0;
        vote = ''; liftedAt = -Infinity;
      }
      if (p.c >= .51) {
        if (frames === 0) first = observed;
        ++frames;
        seenAt = observed;
        if (frames >= 3 && observed-first >= 125) visible = true;
      }
      const next = postureVote(p);
      // Do not wait for a static upright pose while a host is already
      // dancing. Several distinct exposures of stepping or rising cancel
      // a previously detected chair. A single bad knee cannot unlock it.
      if (known === 'seated') {
        const moving = p.c >= .54 && next !== 'seated' &&
          (Math.max(p.l.lift,p.r.lift) > .115 || p.shift[1] > -.122 || next === 'standing');
        if (!moving) liftedAt = -Infinity;
        else if (!finite(liftedAt)) liftedAt = observed;
        else if (observed-liftedAt >= 72) { known = 'standing'; liftedAt = -Infinity; }
      }
      if (!next || next !== vote) { vote = next; since = observed; votes = 0; }
      if (!next) return;
      ++votes;
      const sit = next === 'seated';
      if (votes >= (sit ? 4 : 3) && observed-since >= (sit ? 630 : 325)) known = next;
    }
    function lock(sample) {
      // Pin the shoes in the stage plane BEFORE lowering the hips. Retain
      // measured contacts for a comfortable stance, or use the bind soles
      // when there is no leg camera. No new contacts are inferred from a nod.
      const feet = rig.legs.map(leg => {
        const rest = leg.foot.rest, yaw = clamp(leg.yaw || 0, -.3, .3);
        const pad = rotate(axisAngle([0,1,0], yaw*.85), leg.pad);
        const foot = leg.pin && !leg.released ? sub(leg.pin,pad) : leg.goal || rest;
        return { goal:[foot[0],rest[1],foot[2]], yaw };
      });
      const width = feet[1].goal[0]-feet[0].goal[0];
      const stagger = Math.abs(feet[0].goal[2]-feet[1].goal[2]);
      const relaxed = width < .11*span || width > (id === 'cat07' ? .30 : .42)*span || stagger > .26*span;
      origin = [0,0,0];
      for (let i=0; i<2; ++i) origin = add(origin,scale(sub(feet[i].goal,rig.legs[i].foot.rest),.5));
      if (relaxed) for (let i=0; i<2; ++i) feet[i].goal = add(rig.legs[i].foot.rest,origin);
      support = { feet, turn:clamp(sample?.turn || 0,-.37,.37) };
    }
    function advance(t, dt, choice, sample, fresh, status) {
      const automatic = choice !== 'seated' && choice !== 'standing';
      status.posture = automatic ? known : choice;
      const sit = status.posture === 'seated';
      if (t-seenAt > 1080) visible = false;
      wide = towards(wide,visible ? 1 : 0,dt/(visible ? .66 : .78));
      status.frameMix = smooth(wide);
      // The stance is a fallback when the camera cannot see legs, or
      // when the host chose Standing from a chair. During a step neither
      // shoe may be planted long enough to classify a static stance.
      // A valid moving sample must drive the rig even before that vote.
      const upright = choice === 'standing' && (!sample || t-seenAt > 410 ||
        known === 'seated' || (known === 'unknown' && vote === 'seated'));
      seat = towards(seat,sit ? 1 : 0,dt/(sit ? .60 : .52));
      const want = sit || upright;
      if (want && !support) {
        lock(sample);
        // An already seated performer has just been following their real
        // knees. Blend into the same seat once, without standing up first.
        if (sit && fresh && known === 'seated') seat = 1;
      }
      hold = towards(hold,want ? 1 : 0,dt/(want ? .36 : .44));
      if (!hold && !want) { support = origin = null; seat = 0; }
      // A reversal can happen mid-transition. The same phase runs back
      // along the arc, rather than restarting at the other endpoint.
      const f = smooth(hold);
      status.seatMix = smooth(seat)*f;
      if (!support) return null;
      const a = angle*smooth(seat);
      const drop = upper*(1-Math.cos(a)) + .006*span;
      const back = upper*Math.sin(a)*(.50+.42*smooth(seat));
      const turn = support.turn;
      const centre = add(rig.hips.rest,origin);
      const root = add(centre,[-back*Math.sin(turn),-drop,-back*Math.cos(turn)]);
      return { f, root, turn, feet:support.feet, out };
    }
    return { observe, advance, reset };
  }

  // Keep transform calculations in memory until a complete, finite two-leg
  // solution is ready. Read authored joint directions, lengths and bone rolls
  // from the rest pose. No assumptions about Blender's local knee hinge axis.
  function rigFor(hero) {
    const list = [], table = new Map();
    function include(node) {
      if (!node || node === hero.root) return null;
      if (table.has(node)) return table.get(node);
      if (!node.rotationQuaternion || !node.position || !node.scaling) throw Error('Incomplete leg transform');
      const parent = include(node.parent);
      const joint = { node, parent };
      list.push(joint);
      table.set(node, joint);
      return joint;
    }
    function read() {
      for (const j of list) {
        const n = j.node;
        j.p0 = j.p = vec(n.position);
        j.q0 = j.q = rotation(n.rotationQuaternion);
        const s = vec(n.scaling);
        if (!s.every(finite) || !(Math.min(...s) > 0) || Math.max(...s) > 1.025 * Math.min(...s) ||
            !j.p.every(finite) || !j.q.every(finite) || !bounded(length(j.q), 0.97, 1.03)) return false;
        j.s = (s[0] + s[1] + s[2]) / 3;
      }
      return true;
    }
    function locate(j) {
      const p = j.parent;
      if (p) {
        j.world = add(p.world, scale(rotate(p.orientation, j.p), p.size));
        j.orientation = qMul(p.orientation, j.q);
        j.size = p.size * j.s;
      } else {
        j.world = j.p;
        j.orientation = j.q;
        j.size = j.s;
      }
    }
    function fk() { for (const j of list) locate(j); }
    // After a joint turn, only its own branch needs refreshing, including
    // any twist/offset nodes between the primary joints.
    function refresh(end, start) {
      if (end !== start) refresh(end.parent, start);
      locate(end);
    }
    const hips = include(hero.node('Hips'));
    const chest = include(hero.node('Chest'));
    const legs = [];
    if (!hips || !chest) return null;
    let spine = chest;
    while (spine && spine.parent !== hips) spine = spine.parent;
    if (!spine) return null;
    for (const side of ['Left', 'Right']) {
      const thigh = include(hero.node(side + 'UpLeg'));
      const shin = include(hero.node(side + 'Leg'));
      const foot = include(hero.node(side + 'Foot'));
      if (!thigh || !shin || !foot || !thigh.node.isDescendantOf(hips.node) ||
          !shin.node.isDescendantOf(thigh.node) || !foot.node.isDescendantOf(shin.node)) return null;
      const end = hero.node(side + 'ToeBase');
      const toe = end?.isDescendantOf(foot.node) ? include(end) : null;
      const pad = hero.node('RV_Sole.' + (side === 'Left' ? 'L' : 'R'));
      // A missing or malformed cosmetic marker cannot disable IK.
      const soleLocal = pad?.parent === foot.node && pad.position ? vec(pad.position) : null;
      legs.push({ thigh, shin, foot, toe, soleLocal });
    }
    if (!read()) return null;
    fk();
    for (const j of list) { j.rest = j.world; j.restQ = j.orientation; }
    legs.sort((a, b) => a.thigh.rest[0] - b.thigh.rest[0]);
    let floorY = Infinity, legLength = 0;
    const modified = [hips, spine];
    for (const [index, leg] of legs.entries()) {
      leg.side = index ? 'r' : 'l';
      leg.sign = index ? 1 : -1;
      leg.upper = length(sub(leg.thigh.rest, leg.shin.rest));
      leg.lower = length(sub(leg.shin.rest, leg.foot.rest));
      leg.span = leg.upper + leg.lower;
      if (!bounded(leg.span, 0.25, 2) || !bounded(leg.upper / leg.lower, 0.45, 2.1)) return null;
      legLength += 0.5 * leg.span;
      let sole = leg.toe ? Math.min(leg.toe.rest[1], leg.foot.rest[1]) - 0.036 * leg.span :
        leg.foot.rest[1] - 0.095 * leg.span;
      if (leg.soleLocal?.every(finite)) {
        const pad = rotate(leg.foot.restQ, scale(leg.soleLocal, leg.foot.size));
        if (length(pad) < 0.42 * leg.span && bounded(-pad[1] / leg.span, 0.018, 0.32)) {
          sole = leg.foot.rest[1] + pad[1];
          leg.pad = pad;
        }
      }
      // Offset in the same model axes as leg.foot.rest. In particular, 15's
      // fitted contact point is well forward of the ankle in the long shoe.
      if (!leg.pad) leg.pad = [0, sole - leg.foot.rest[1], 0];
      const toeZ = leg.toe ? leg.toe.rest[2] - leg.foot.rest[2] : 0;
      leg.toeReach = clamp(Math.max(leg.pad[2], toeZ + .04*leg.span), .094*leg.span, .285*leg.span);
      floorY = Math.min(floorY, sole);
      modified.push(leg.thigh, leg.shin, leg.foot);
    }
    return { hips, spine, legs, read, fk, refresh, modified, floorY, legLength };
  }

  function worldTurn(j, world) {
    j.q = qUnit(j.parent ? qMul(inverse(j.parent.orientation), world) : world);
  }
  function aim(j, tip, target) {
    const from = unit(sub(tip.world, j.world)), to = unit(sub(target, j.world));
    if (from && to) worldTurn(j, qMul(fromTo(from, to), j.orientation));
  }
  function movePelvis(hips, target) {
    const parent = hips.parent;
    hips.p = parent ? scale(rotate(inverse(parent.orientation), sub(target, parent.world)), 1 / parent.size) : target;
  }
  function clearFoot(leg) {
    leg.pin = null;
    leg.plant = 0;
    leg.pinYaw = 0;
    leg.uncertainAt = null;
    leg.released = false;
    leg.pole = null;
    leg.goal = null;
    leg.yaw = 0;
    leg.pitch = 0;
  }

  // Fit a deep bend before it has been held long enough to classify. The
  // worker estimates height change with equal thigh and shin lengths. 07's
  // tall platform boots put her knee much higher, so applying the unmodified
  // estimate would carry her hips below her knees and overfold the skirt.
  function transfer(rig, sample, root, turn, dt, fresh) {
    const span = rig.legLength;
    const deep = smooth(clamp((-sample.shift[1]-.055)/.18,0,1));
    let rise = 0, move = 0, votes = 0;
    for (const leg of rig.legs) {
      const s = sample[leg.side], a = s.bend*.5;
      const along = leg.span*Math.cos(a), off = (leg.upper-leg.lower)*Math.sin(a);
      const flat = scale(s.ankle,Math.hypot(along,off));
      const knee = project(s.thigh,s.ankle);
      const k = deep*smooth(clamp((length(knee)-.12)/.3,0,1));
      if (k > 0) {
        const side = scale(unit(knee),off);
        leg.reach = blend(flat,add(scale(s.ankle,along),side),k);
        rise -= .5*k*side[1];
      } else leg.reach = flat;
      if (s.plant && leg.pin && !leg.released) {
        // The camera scale alone misses a backward transfer when sitting.
        // Estimate it from actual support without moving the shoes forward.
        const hip = add(root,rotate(turn,leg.offset));
        const pad = rotate(axisAngle([0,1,0],leg.pinYaw*.85),leg.pad);
        move += leg.pin[2] - pad[2] - hip[2] - leg.reach[2];
        ++votes;
      }
    }
    if (fresh) {
      const target = votes === 2 ? clamp(.5*move,-.55*span,.12*span)*deep : 0;
      rig.transferZ = mix(rig.transferZ || 0,target,ease(dt, votes === 2 ? 14 : 6));
    }
    root[1] += rise;
    root[2] += rig.transferZ || 0;
  }

  // Derive the ankle goal from measured bend using the rig's own proportions.
  // Contact pins live in stage space. Later, subtract the holder motion so a
  // head lean cannot skate a standing foot across the stage.
  function planFoot(leg, sample, root, turn, dt, fresh, brace) {
    // During a real gap hold the last solved goals as the entire contribution
    // decays. Coasting must never create, move or release a support contact.
    if (!fresh && leg.goal) return;
    const s = sample[leg.side];
    const span = leg.span;
    const hip = add(root, rotate(turn, leg.offset));
    const target = add(hip,leg.reach);
    const floor = leg.foot.rest[1];
    const support = fresh && s.plant && s.c >= .45;
    const soleAt = yaw => rotate(axisAngle([0,1,0], yaw*.85), leg.pad);
    const contact = add(target, soleAt(s.yaw));
    contact[1] = floor + leg.pad[1];
    const slip = leg.pin ? Math.hypot(contact[0]-leg.pin[0], contact[2]-leg.pin[2]) / span : 0;
    // The worker needs several still captures to confirm a plant after
    // jitter. Bridge one doubtful reading on this foot alone. A measured
    // lift or a lateral step must start immediately, even during that grace.
    if (support) {
      leg.uncertainAt = null;
      if (!leg.pin || leg.released) {
        leg.pin = contact;
        leg.pinYaw = s.yaw;
      }
      leg.released = false;
    } else if (leg.pin && !leg.released) {
      if (leg.uncertainAt === null) leg.uncertainAt = sample.at;
      const step = s.c >= .46 && (s.lift > .054 || slip > .088 || Math.abs(s.pitch) > .235);
      leg.released = step || sample.at - leg.uncertainAt >= 122;
    }
    const grounded = !!leg.pin && !leg.released;
    // Fuse projected lift with depth-corrected joint height on a swing. Prevent
    // the toe from dipping through the floor when the ankle points down.
    const footLift = Math.max(0, s.lift - 0.018) * span;
    const pitch = grounded ? 0 : s.pitch * 0.75;
    const pivot = pitch < 0 ? leg.toeReach : -.067*span;
    const clearance = Math.max(0, leg.pad[1]*(1-Math.cos(pitch)) - pivot*Math.sin(pitch));
    target[1] = grounded ? floor : Math.max(floor + clearance, mix(target[1], floor + footLift, 0.47));
    if (support) {
      // Release a drifting floor estimate gradually rather than yanking a knee.
      // Pelvis depth comes from apparent camera scale. It misses much of
      // the real backward travel when sitting down. Keep a pair of planted
      // soles fixed while the knees advance. A measured step still releases.
      const follow = brace ? 0 : clamp((slip - 0.095) / 0.20, 0, 1);
      if (follow > 0) leg.pin = blend(leg.pin, contact, ease(dt, 8 * follow));
      if (Math.abs(s.yaw - leg.pinYaw) > 0.28) leg.pinYaw = mix(leg.pinYaw, s.yaw, ease(dt, 5));
    }
    leg.plant = mix(leg.plant, grounded ? 1 : 0, ease(dt, grounded ? 24 : 33));
    if (!grounded && leg.plant < 0.025) { leg.pin = null; leg.plant = 0; }
    leg.yaw = mix(leg.yaw, mix(s.yaw, leg.pinYaw, leg.plant), ease(dt, 21));
    leg.pitch = mix(leg.pitch, pitch, ease(dt, 25));
    // Filter the ankle in unconstrained space, then apply the sole pin.
    // Filtering after projection would drag the toe on every planted pivot.
    const motion = leg.goal ? length(sub(leg.goal, target)) / span : 0;
    const trust = clamp((s.c - .39)/.20, 0, 1);
    const rate = (18 + 32*clamp(motion / .22, 0, 1)) * (.44 + .56*trust);
    const free = leg.goal ? blend(leg.goal, target, ease(dt, rate)) : target;
    leg.goal = leg.pin ? blend(free, sub(leg.pin, soleAt(leg.yaw)), leg.plant) : free;
  }

  function solveLeg(rig, leg, sample, holder, dt, lock) {
    const s = sample?.[leg.side];
    const hip = leg.thigh.world;
    const relative = sub(sub(leg.destination, holder), hip);
    const ray = unit(relative, [0, -1, 0]);
    const a = leg.upper, b = leg.lower;
    // Retain a small flex at maximum extension. The knee plane is undefined on
    // a perfectly straight leg, especially on noisy front-facing footage.
    const dist = clamp(length(relative), Math.abs(a-b) + 0.038*leg.span, leg.span * 0.9997);
    const along = (a*a - b*b + dist*dist) / (2*dist);
    const off = Math.sqrt(Math.max(0, a*a - along*along));
    const target = add(hip, scale(ray, dist));
    const f = lock?.f || 0;
    const projected = s ? project(s.thigh, ray) : [0,0,0];
    const direction = mix(.44*Math.sin(sample?.turn || 0),Math.sin(lock?.turn || 0),f);
    const spread = mix(.12,lock?.out ?? .12,f);
    const safe = unit(project([spread*leg.sign + direction, 0, 1], ray),
      unit(project([0, 1, 0], ray), [leg.sign, 0, 0]));
    const measured = unit(projected, safe);
    let trust = (1-f) * clamp(((s?.bend || 0) - 0.12) / 0.59, 0, 1) * clamp(length(projected) * 4.5, 0, 1);
    // A noisy front-camera depth estimate can reverse a bent knee. Avoid
    // switching abruptly from a forward pole to a backward one on a squat.
    const front = clamp((dot(safe, measured) + .72) / .68, 0, 1);
    trust *= .14 + .86 * front*front*(3 - 2*front);
    const pole = unit(blend(safe, measured, trust * 0.89), safe);
    const prior = leg.pole ? unit(project(leg.pole, ray), safe) : safe;
    leg.pole = unit(blend(prior, pole, ease(dt, 14 + 14*trust)), safe);
    const knee = add(add(hip, scale(ray, along)), scale(leg.pole, off));
    aim(leg.thigh, leg.shin, knee);
    rig.refresh(leg.foot, leg.thigh);
    aim(leg.shin, leg.foot, target);
    rig.refresh(leg.foot.parent, leg.shin);
    // Reapply the authored foot orientation after IK, preserving boot pitch.
    const bearing = lock ? mix(leg.yaw,lock.feet[leg.side==='l'?0:1].yaw,f) : leg.yaw;
    const facing = qMul(axisAngle([0, 1, 0], bearing * 0.85), axisAngle([1, 0, 0], -leg.pitch*(1-f)));
    worldTurn(leg.foot, qMul(facing, leg.foot.restQ));
  }

  function pose(rig, sample, ctx, dt, fresh, lock) {
    if (!rig.read()) return false;
    rig.fk();
    const { hips, spine, legs, legLength } = rig;
    const shift = ctx?.shift;
    const holder = shift && [shift.x, shift.y, shift.z].every(finite) ?
      [-shift.x, shift.y, shift.z] : [0, 0, 0];
    const bodyOrientation = spine.orientation;
    let turn = sample ? qMul(axisAngle([0,1,0],sample.turn*.72),axisAngle([0,0,1],sample.roll*.77)) : identity;
    let root = sample ? add(hips.rest,scale(sample.shift,legLength)) : hips.rest.slice();
    const brace = sample && sample.l.plant && sample.r.plant && sample.shift[1] < -.07;
    if (sample) transfer(rig,sample,root,turn,dt,fresh);
    for (const [i,leg] of legs.entries()) {
      if (sample) planFoot(leg,sample,root,turn,dt,fresh,brace);
      const goal = leg.goal || leg.foot.rest;
      // Blend targets, never the two solved leg rotations. This puts both
      // soles on the floor at every intermediate point of a sit or rise.
      leg.destination = lock ? blend(goal,lock.feet[i].goal,lock.f) : goal;
    }
    if (lock) {
      root = blend(root,lock.root,lock.f);
      turn = qMix(turn,axisAngle([0,1,0],lock.turn),lock.f);
    }

    // A planted foot can require a slightly lower pelvis during a sideways
    // transfer. Bound this correction rather than stretching the shorter leg.
    let drop = 0;
    for (const leg of legs) {
      const plant = lock ? mix(leg.plant,1,lock.f) : leg.plant;
      if (plant < 0.1) continue;
      const hip = add(root, rotate(turn, leg.offset));
      const delta = sub(hip, leg.destination);
      const allowed = Math.sqrt(Math.max(0, Math.pow(leg.span*0.999, 2) - delta[0]**2 - delta[2]**2));
      drop = Math.max(drop, plant * Math.max(0, delta[1] - allowed));
    }
    root[1] -= Math.min(drop, 0.11 * legLength);
    movePelvis(hips, sub(root, holder));
    worldTurn(hips, qMul(turn, hips.restQ));
    rig.refresh(hips, hips);
    // VTBody already solved chest twist, leaning, the arms and head. Cancel
    // the extra pelvic rotation at the base of the spine so it is applied once.
    worldTurn(spine, bodyOrientation);
    for (const leg of legs) {
      rig.refresh(leg.foot, hips);
      solveLeg(rig, leg, sample, holder, dt, lock);
    }
    rig.drop = hips.rest[1]-root[1];
    return rig.modified.every(j => j.p.every(finite) && j.q.every(finite));
  }

  function interpolate(from, to, f) {
    if (!from || f >= 1) return to;
    const out = { ...to, shift: blend(from.shift, to.shift, f), turn: mix(from.turn, to.turn, f),
      roll: mix(from.roll, to.roll, f) };
    for (const side of ['l', 'r']) {
      const a = from[side], b = to[side];
      out[side] = { ...b, ankle: unit(blend(a.ankle, b.ankle, f), b.ankle),
        thigh: unit(blend(a.thigh, b.thigh, f), b.thigh),
        bend: mix(a.bend, b.bend, f), lift: mix(a.lift, b.lift, f),
        pitch: mix(a.pitch, b.pitch, f), yaw: mix(a.yaw, b.yaw, f),
        plant: a.plant && b.plant ? true : b.plant && f >= 0.72 };
    }
    return out;
  }

  function create(hero) {
    if (!hero?.spec?.faceit || !hero.body || !['cat07', 'hatter15'].includes(hero.id)) return null;
    let rig;
    try { rig = rigFor(hero); } catch (_) { return null; }
    if (!rig) return null;
    for (const leg of rig.legs) leg.offset = sub(leg.thigh.rest, rig.hips.rest);
    const posture = postureFor(rig,hero.id);
    const status = { mode: 'off', confidence: 0, mix: 0, leftPlanted: false, rightPlanted: false,
      posture:'unknown', seatMix:0, frameMix:0, eyeDrop:0 };
    let written = false, enabled = false, weight = 0;
    let from = null, target = null, interval = 45, blendMs = 35;
    let arrived = -Infinity, captured = -Infinity, lastTick = -Infinity;
    // Keep the accepted timestamp across a fade to idle. A stalled relay may
    // retain one performance message on the avatar page for a full second.
    let consumed = -Infinity, lastRun = -Infinity, lastAccepted = -Infinity;

    function begin() {
      if (!written) return;
      written = false;
      // Restore the exact VTBody output so its base-pose reuse guard can work
      // even on a model with no idle animation or with only some keyed joints.
      for (const j of rig.modified) {
        j.node.rotationQuaternion.copyFromFloats(...j.q0);
        if (j === rig.hips) j.node.position.copyFromFloats(...j.p0);
      }
    }
    function forget(mode) {
      target = from = null;
      interval = 45;
      rig.transferZ = 0;
      weight = 0;
      for (const leg of rig.legs) clearFoot(leg);
      status.mode = mode;
      status.confidence = status.mix = status.eyeDrop = 0;
      status.leftPlanted = status.rightPlanted = false;
    }
    function reset() {
      begin();
      forget('off');
      posture.reset();
      status.posture = 'unknown';
      status.seatMix = status.frameMix = 0;
      enabled = false;
      arrived = captured = lastTick = -Infinity;
    }
    function current(t) {
      return interpolate(from, target, clamp((t - arrived) / blendMs, 0, 1));
    }
    function ingest(perf, t) {
      const p = perf?.lowerBody;
      if (!p || !finite(p.at) || p.at === consumed) return;
      if (!validPose(perf, hero.id)) return;
      // Include wire and render backlog as well as the detector's time.
      // A stalled avatar page can retain a perf message longer than a step.
      const observed = G.VTBody?.captureTime ? G.VTBody.captureTime(perf, p.at, t) :
        t - Math.max(0, perf.sent - p.at);
      if (!bounded(t - observed, 0, packetAgeMs)) return;
      // A camera restart after a clock correction can have a smaller epoch.
      // Require a different acquisition and a genuine silence before rebasing.
      const clockReset = t - lastAccepted > 620 && p.run !== lastRun;
      if ((p.at < consumed || p.run < lastRun || observed <= captured) && !clockReset) return;
      const restart = !target || p.run !== target.run || p.at - target.at > 360;
      from = target ? current(t) : null;
      if (restart) {
        // Interpolate out of the old silhouette, but never plant a new
        // camera's shoe at the previous camera's reference point.
        if (from) from = { ...from, l: { ...from.l, plant: false }, r: { ...from.r, plant: false } };
        rig.transferZ = 0;
        for (const leg of rig.legs) clearFoot(leg);
        interval = 45;
        blendMs = 125;
        status.mode = 'acquiring';
      } else {
        interval = mix(interval, clamp(p.at - target.at, 10, 280), 0.42);
        blendMs = clamp(0.74 * interval, 12, 97);
      }
      posture.observe(p,observed,restart);
      target = p;
      consumed = p.at;
      lastRun = p.run;
      arrived = lastAccepted = t;
      captured = observed;
    }

    // choice is a local host preference, never an assertion that a pose
    // was seen. Keep freshness, confidence and performance timestamps real.
    function update(perf, t, dtMs, ctx, on, choice = 'auto') {
      if (on !== true || !finite(t)) {
        if (enabled) reset();
        return;
      }
      if (!enabled || t < lastTick) {
        if (enabled) reset();
        forget('waiting');
        enabled = true;
      }
      lastTick = t;
      const dt = clamp(finite(dtMs) ? dtMs : 16.7, 0, 82) / 1000;
      ingest(perf, t);
      const age = t - captured;
      const hold = clamp(70 + interval * 1.65, 175, 360);
      const fresh = !!target && t - arrived < hold && age <= packetAgeMs;
      const sample = target ? current(t) : null;
      const lock = posture.advance(t,dt,choice,sample,fresh,status);
      if (!target && !lock && weight === 0) return;
      // Filter uncertain swing goals per foot. A single uncertain toe
      // should not drag the opposite supporting leg back to its idle pose.
      const trust = fresh ? clamp(((target.l.c + target.r.c)*.5 - .39) / .26, 0, 1) : 0;
      // A momentary occlusion on both supported feet can coast in place.
      // Never hold a mid-step pose, count another vote or report it live.
      const bridge = target && age <= 560 && target.c >= .52 && target.l.plant && target.r.plant;
      const amount = lock ? 1 : fresh ? .49 + .51*trust : bridge ? weight : 0;
      weight = mix(weight, amount, ease(dt, amount ? 11 : 12.5));
      if (!fresh && !lock && weight < .01) {
        forget('idle');
        return;
      }
      if (weight <= 0) return;
      if (!pose(rig, sample, ctx, dt, fresh, lock)) { forget('idle'); return; }
      // Endpoints are local transforms. Blending all layers by the same
      // factor avoids popping the pelvis ahead of the knee on reacquisition.
      written = true;
      for (const j of rig.modified) {
        j.node.rotationQuaternion.copyFromFloats(...qMix(j.q0, j.q, weight));
        if (j === rig.hips) j.node.position.copyFromFloats(...blend(j.p0, j.p, weight));
      }
      status.mode = fresh ? (weight > .65*amount ? 'tracking' : 'acquiring') :
        !target ? (finite(captured) ? 'idle' : 'waiting') : age > packetAgeMs + 340 ? 'idle' : 'coasting';
      status.confidence = fresh ? target.c * weight : 0;
      status.mix = weight;
      // Signed in model axes, positive down. Ignore small hip bobs so the
      // lens can follow a change of level without chasing every dance step.
      const descent = clamp(rig.drop / rig.legLength,0,.58);
      const level = weight*rig.legLength*descent*smooth(clamp((descent-.035)/.15,0,1));
      const lag = rig.legLength*.046;
      status.eyeDrop = clamp(mix(status.eyeDrop,level,ease(dt,16)),level-lag,level+lag);
      status.leftPlanted = fresh && target.l.plant && rig.legs[0].plant * weight > 0.6;
      status.rightPlanted = fresh && target.r.plant && rig.legs[1].plant * weight > 0.6;
      if (!fresh && age > packetAgeMs+340 && lock?.f === 1 && target) {
        // Hold only the authored seat or stance. Forget the stale camera
        // goals so a later source can plant its own shoes on reacquisition.
        target = from = null;
        for (const leg of rig.legs) clearFoot(leg);
      }
    }
    return { begin, update, reset, status, floorY: rig.floorY, legLength: rig.legLength,
      get pictureSample(){return target&&(status.mode==='tracking'||status.mode==='acquiring')?captured:null;}
    };
  }
  G.RVLowerBody = Object.freeze({ create });
})(window);
