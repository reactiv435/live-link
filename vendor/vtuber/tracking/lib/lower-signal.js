// LIVE Link 2.9. Optional desktop signal for the native body rigs.
// A second view of the already completed PoseLandmarker result. No model,
// frames, images or individual landmarks are added to the relay. Axes match
// VTBodySignal: +x picture right, +y up, +z toward the lens. l/r are screen sides.
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const mix = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));
  const len = v => Math.hypot(...v);
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const unit = v => { const n = len(v); return n > 1e-6 ? v.map(x => x / n) : null; };
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const ease = (dt, rate) => -Math.expm1(-dt * rate);
  const quant = v => Math.round(v * 1000) / 1000;
  const dead = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d);
  const sides = ['l', 'r'];
  const finite = Number.isFinite;
  const valid3 = p => p && finite(p.x) && finite(p.y) && finite(p.z);
  const reliability = p => Math.min(p.visibility ?? 1, p.presence ?? 1);
  const within = p => p.x >= 0.003 && p.x <= 0.997 && p.y >= 0.003 && p.y <= 0.997;

  // Derive one camera scale from several long bones. Avoid measuring a crouch
  // as a zoom or a lifted foot as a change of performer height. Zero-length or
  // foreshortened observations cannot vote. Require a genuine full-body view.
  function measure(pose, w, h, mirror, acquired) {
    const src = pose?.landmarks?.[0], world = pose?.worldLandmarks?.[0];
    if (!src || !world || src.length < (acquired ? 29 : 33) || world.length < (acquired ? 29 : 33) || !(w > 0 && h > 0)) return null;
    const px = [], pos = [], conf = [];
    for (const i of [11, 12, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]) {
      const p = src[i], q = world[i];
      const c = valid3(p) && valid3(q) && within(p) ? reliability(p) : 0;
      if (!finite(c) || c < (acquired ? 0.39 : 0.56)) {
        // An acquired ankle can still drive the leg while the other
        // boot crosses in front of its toe. Never relax the initial lock.
        if (acquired && i >= 29) continue;
        return null;
      }
      conf[i] = clamp(c, 0, 1);
      px[i] = [(mirror ? 1 - p.x : p.x) * w, -p.y * h];
      pos[i] = [mirror ? -q.x : q.x, -q.y, -q.z];
    }
    // MediaPipe 23 is anatomical left. Before a mirror it appears at screen right.
    const left = mirror ? 23 : 24, right = mirror ? 24 : 23;
    const pelvis = mix(px[left], px[right], 0.5);
    const shoulder = mix(px[11], px[12], 0.5);
    const axis = sub(pos[right], pos[left]);
    if (len(axis) < 0.085 || len(axis) > 0.62 || axis[0] < -0.03 || shoulder[1] < pelvis[1] + 0.04 * h) return null;
    const scaleVotes = [], limb = [];
    for (const [a, b] of [[23, 25], [25, 27], [24, 26], [26, 28], [11, 23], [12, 24]]) {
      const bone = sub(pos[a], pos[b]), length = len(bone);
      const projection = Math.hypot(bone[0], bone[1]);
      if (a >= 23) {
        if (length < 0.14 || length > 0.85) return null;
        limb.push(length);
      }
      if (projection > 0.16) scaleVotes.push(len(sub(px[a], px[b])) / projection);
    }
    if (scaleVotes.length < 3 || Math.max(...limb) > 2.05 * Math.min(...limb)) return null;
    scaleVotes.sort((a, b) => a - b);
    const metres = (limb[0] + limb[1] + limb[2] + limb[3]) * 0.5;
    const n = scaleVotes.length;
    const scale = metres * (scaleVotes[(n - 1) >> 1] + scaleVotes[n >> 1]) * 0.5;
    if (!(scale > Math.max(35, 0.15*h) && scale < 0.92*h)) return null;

    // Use image-space x/y when the depth estimate wobbles. Use the measured
    // world depth to retain the knee bend when a thigh points at the lens.
    function direction(a, b) {
      const d = sub(pos[b], pos[a]), image = sub(px[b], px[a]);
      return unit([lerp(d[0] / metres, image[0] / scale, 0.55),
                   lerp(d[1] / metres, image[1] / scale, 0.55), d[2] / metres]);
    }
    function side(i) {
      const thigh = direction(i, i + 2), shin = direction(i + 2, i + 4);
      const ankle = direction(i, i + 4);
      const foot = px[i+6] && px[i+8] ? direction(i + 6, i + 8) : null;
      if (!thigh || !shin || !ankle || (!foot && !acquired) || ankle[1] > 0.32) return null;
      const bend = Math.min(2.48, Math.acos(clamp(dot(thigh, shin), -1, 1)));
      const joint = Math.min(conf[i], conf[i+2], conf[i+4]);
      const limb = { thigh, ankle, bend, pivot:px[i+4], z:pos[i+4][2] / metres };
      if (!foot) return { ...limb, c:Math.min(.64,joint), sole:null };
      const sole = [(px[i+6][0] + px[i+8][0]) * 0.5, Math.min(px[i+6][1], px[i+8][1])];
      return { ...limb, sole, c:Math.min(joint,conf[i+6],conf[i+8]),
        yaw: clamp(Math.atan2(foot[0], Math.max(0.08, foot[2])), -1.03, 1.03),
        pitch: clamp(Math.asin(clamp(foot[1], -1, 1)), -0.69, 0.52) };
    }
    const l = side(left), r = side(right);
    if (!l || !r) return null;
    const roll = Math.atan2(axis[1], Math.max(0.07, axis[0]));
    const turn = Math.atan2(-axis[2], Math.max(0.07, axis[0]));
    return { l, r, pelvis, scale, metres, floor: l.sole && r.sole ? Math.min(l.sole[1], r.sole[1]) : null,
      roll: clamp(roll, -0.27, 0.27), turn: clamp(turn, -0.7, 0.7) };
  }

  function create(host) {
    if (!['cat07', 'hatter15'].includes(host)) return null;
    let track = null;
    function reset() { track = null; }
    function process(pose, at, w, h, mirror) {
      if (!finite(at) || !finite(w) || !finite(h)) return null;
      if (track && (w !== track.w || h !== track.h || mirror !== track.mirror || at - track.at > 360)) reset();
      if (track && at <= track.at) return null;
      const obs = measure(pose, w, h, mirror, !!track?.ready);
      if (!obs) {
        // One low-confidence heel/toe between complete observations can
        // otherwise keep a standing host out of Auto indefinitely. Retain
        // only the prior real observations, never score or publish the miss.
        if (track && !track.ready) {
          const pts=pose?.landmarks?.[0];
          const brief=!track.skipped && at-track.at<=110 &&
            [11,12,23,24,25,26,27,28,29,30,31,32].every(i=>{
              const p=pts?.[i];
              return valid3(p) && within(p) && reliability(p)>=(i>=29 ? .2 : .56);
            }) && [29,30,31,32].filter(i=>reliability(pts[i])<.56).length===1;
          if (brief) track.skipped=true;
          else reset();
        }
        return null;
      }
      if (track?.skipped && !track.ready && (at-track.at>220 || at-track.start>360)) reset();
      if (!track) {
        const reach = Math.max(...sides.map(k => -obs[k].ankle[1] * Math.cos(obs[k].bend * 0.5)));
        track = { w, h, mirror, at, start: at, count: 1, ready: false, metres: obs.metres,
          floor: obs.floor, scale: obs.scale, scale0: obs.scale, centre: obs.pelvis[0],
          reach: clamp(reach, 0.94, 0.997), prev: obs, shift: [0, 0, 0], roll: 0, turn: 0 };
        for (const k of sides) {
          const a = obs[k];
          track[k] = { ankle: a.ankle, thigh: a.thigh, bend: a.bend,
            footAt:at, pad:clamp((a.pivot[1]-a.sole[1])/obs.scale,.012,.215),
            // Preserve the authored boot splay in a quiet starting stance.
            restYaw: clamp(a.yaw, -0.32, 0.32), restPitch: clamp(a.pitch, -0.22, 0.16),
            yaw: 0, pitch: 0, speed: 0, still: 0, planted: false };
        }
        return null;
      }
      const t = track;
      // One complete foot plus two credible ankles still gives us a
      // stance. If both toes are hidden, bridge a crossing for at most
      // a quarter second. Longer losses use the ordinary idle fade.
      if (!obs.l.sole && !obs.r.sole && at-Math.max(t.l.footAt,t.r.footAt)>250) return null;
      const dt = clamp((at - t.at) * 0.001, 0.008, 0.25);
      // Drop a one-frame identity swap or the model inventing a much larger leg.
      // A genuine lens / subject change gets a new origin after the 360 ms gap.
      const jump = len(sub(obs.pelvis, t.prev.pelvis)) / t.scale;
      if (Math.abs(obs.metres / t.metres - 1) > 0.32 || Math.abs(obs.scale / t.scale - 1) > 0.44 ||
          jump > 0.14 + 3.8*dt || sides.some(k => len(sub(obs[k].ankle, t.prev[k].ankle)) > 0.48 + 8*dt)) {
        if (!t.ready) reset();
        return null;
      }
      t.at = at;
      t.count++;
      t.ready = t.count >= 3 && at - t.start >= 56;
      t.scale = lerp(t.scale, obs.scale, ease(dt, 5));
      t.metres = lerp(t.metres, obs.metres, ease(dt, 2));

      // Low, quiet feet define the floor. Follow a lower floor quickly and a
      // higher one slowly so a jump does not pull the floor into the air.
      const unitPx = t.scale;
      if (obs.floor !== null) {
        const floorChange = (obs.floor - t.floor) / unitPx;
        const steadyFloor = t.prev.floor !== null && Math.abs(obs.floor - t.prev.floor) / unitPx < 0.007 + dt * 0.18;
        if (steadyFloor || floorChange < 0) {
          t.floor = lerp(t.floor, obs.floor, ease(dt, floorChange < 0 ? 10 : floorChange < 0.035 ? 2 : 0.48));
        }
      }
      const sample = { v: 1, host, at: Math.round(at * 10) / 10, run: Math.round(t.start * 10) / 10 };
      let confidence = 1, reach = 0, rise = 0.2;
      for (const k of sides) {
        const state = t[k], cur = obs[k], prev = t.prev[k];
        // World depth has higher frame-to-frame noise than the projected sole.
        // Enter and leave support at different speeds / heights to avoid chatter.
        const d = cur.sole && prev.sole ? sub(cur.sole, prev.sole) : sub(cur.pivot, prev.pivot);
        if (cur.sole) {
          state.footAt=at;
          state.pad=lerp(state.pad,clamp((cur.pivot[1]-cur.sole[1])/unitPx,.012,.215),ease(dt,7));
        }
        const speed = Math.hypot(d[0] / unitPx, d[1] / unitPx, (cur.z - prev.z) * 0.22) / dt;
        state.speed = lerp(state.speed, Math.min(speed, 5), ease(dt, 14));
        const bottom = cur.sole ? cur.sole[1] : cur.pivot[1]-state.pad*unitPx;
        const lift = clamp((bottom - t.floor) / unitPx, 0, 1.2);
        // The renderer already has a short, per-foot pin release grace.
        // Never start or prolong a support claim from an estimated sole.
        if (!cur.sole || !prev.sole) {
          state.still = 0; state.planted = false;
        } else if (state.planted) {
          if (lift > 0.065 || state.speed > 0.58 || cur.c < 0.45) {
            state.planted = false;
            state.still = 0;
          }
        } else {
          state.still = lift < 0.038 && state.speed < 0.29 && cur.c >= 0.54 ? state.still + dt : 0;
          state.planted = state.still >= 0.085;
        }
        // More damping near rest and on uncertain measurements. A single limb
        // cannot force the other into support or determine its bending plane.
        const motion = len(sub(cur.ankle, state.ankle)) + 0.45*Math.abs(cur.bend - state.bend);
        const rate = (9 + 31*clamp(motion / 0.24, 0, 1)) * (0.65 + 0.35*cur.c);
        const a = ease(dt, rate);
        state.ankle = unit(mix(state.ankle, cur.ankle, a)) || state.ankle;
        state.thigh = unit(mix(state.thigh, cur.thigh, a)) || state.thigh;
        state.bend = lerp(state.bend, cur.bend, a);
        const yaw = cur.sole ? clamp(dead(cur.yaw - state.restYaw, 0.037), -1.03, 1.03) : 0;
        const pitch = cur.sole ? clamp(dead(cur.pitch - state.restPitch, 0.037), -0.69, 0.52) : 0;
        state.yaw = lerp(state.yaw, yaw, ease(dt, !cur.sole ? 5 : state.planted ? 7 : 16));
        state.pitch = lerp(state.pitch, state.planted ? 0 : pitch, ease(dt, cur.sole ? 14 : 6));
        confidence = Math.min(confidence, cur.c);
        reach = Math.max(reach, -state.ankle[1] * Math.cos(state.bend * 0.5));
        rise = Math.min(rise, lift);
        sample[k] = { ankle: state.ankle.map(quant), thigh: state.thigh.map(quant),
          bend: quant(state.bend), yaw: quant(state.yaw), pitch: quant(state.pitch), lift: quant(lift),
          plant: state.planted, c: quant(cur.c) };
      }
      // Motion is measured in leg lengths. Keep the performer near the stage
      // centre. Recenter only outside the useful range, never during a held bend.
      const drift = (obs.pelvis[0] - t.centre) / unitPx;
      t.centre += dead(drift, 0.47) * unitPx * ease(dt, 1.4);
      if (t.l.planted && t.r.planted && reach > 0.94) t.reach = lerp(t.reach, reach, ease(dt, 0.46));
      const goal = [
        clamp(dead(drift, 0.009), -0.45, 0.45),
        clamp(dead(reach - t.reach, 0.013) + (obs.floor === null ? 0 : dead(rise, 0.035)), -0.48, 0.16),
        clamp(dead(Math.log(t.scale / t.scale0), 0.055) * 0.47, -0.18, 0.18)
      ];
      t.shift = mix(t.shift, goal, ease(dt, 12 + 14*clamp(len(sub(goal, t.shift)) / 0.2, 0, 1)));
      t.roll = lerp(t.roll, dead(obs.roll, 0.022), ease(dt, 12));
      t.turn = lerp(t.turn, dead(obs.turn, 0.045), ease(dt, 9));
      t.prev = obs;
      return !t.ready ? null : Object.assign(sample, {
        c: quant(confidence), shift: t.shift.map(quant), roll: quant(t.roll), turn: quant(t.turn)
      });
    }
    // Local corroboration for a real step back from a desk. The sampler
    // needs this only on frames that passed the full leg checks above.
    return { process, reset, get pixelsPerMetre() {
      return track?.ready && track.prev.floor !== null && track.metres > 0 ? track.scale / track.metres : 0;
    } };
  }
  root.RVLowerSignal = { create };
})(typeof self !== 'undefined' ? self : globalThis);
