// THE EYES of Reactiv Core and the default face (Ryan, Dec 23, 76 and 77). A cut gold iris with a ruby ring on the Core,
// amber crystal on the default face, a black pupil that moves with the song, a dim warm eyeball and one window highlight.
//   VTMaskEyes.on(G) -> { draw({ look: 'core' | 'classic', co, eyes, t, audio, kicks, model, vp, fade, gain, mood }) -> drawn? }
//   VTMaskEyes.choose('static' | 'spiral' | '')   the static of an old television inside the iris, as an eye choice (Dec 24 evening, 52)
// Energy is inside the iris, between pupil and rim, behind the highlight and under the lids: never painted over the eye (70).
//   RVMaskParts.eyes = false, or any error: false comes back and the caller draws the eyes it had before
// Units: 1 = the distance between the eyes. The face is points added to black; these are solid, so a pupil can be black.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VTMaskEyes = api;
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  const RING = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]];
  const IRIS = 0.145, GAZE = 0.20, SIDES = 64, FLOATS = 2 * SIDES * 3 * 5, SHUT = 0.13, HOLD = 0.07;
  const PUSH = { core: [1.18, 1.42], classic: [1.12, 1.26] };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  /** pupil and lids over time: the numbers only */
  function clock() {
    const s = { pupil: 0.44, lid: [1, 1] }, shut = [-9, -9]; let last = null, loud = 0;
    return { state: () => s, step(t, { open, kicks, level }) {
      const dt = last === null || t < last ? 0 : Math.min(0.1, t - last); if (last !== null && t < last) shut[0] = shut[1] = -9; last = t;
      loud += ((level > 0.7 ? 1 : 0) - loud) * (1 - Math.exp(-dt / 0.4));
      let k = 0; for (const h of kicks || []) if (h && h[0] >= 0 && h[0] < 0.28) k = Math.max(k, (h[0] < 0.06 ? h[0] / 0.06 : 1 - sstep(0.06, 0.28, h[0])) * clamp(h[1], 0, 1));
      s.pupil = clamp(0.44 + 0.04 * loud - 0.05 * k, 0.28, 0.52);
      for (let e = 0; e < 2; e++) { if (open[e] < SHUT) shut[e] = t; s.lid[e] = t - shut[e] < HOLD ? 0 : sstep(SHUT, 0.40, open[e]); }
      return s;
    } };
  }
  /** where the iris stands: inside the corners, near the middle, and calm */
  function aim() {
    const at = [null, null];
    return (co, E, ei) => {
      let cx = 0, cy = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const v of RING[ei]) { const x = co[v * 3], y = co[v * 3 + 1]; cx += x / 16; cy += y / 16; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const hw = Math.max(0, (x1 - x0) / 2 - IRIS * 0.95), hh = 0.30 * (y1 - y0) / 2, mx = (x0 + x1) / 2;
      const tx = clamp(E.c[0] + E.gaze[0] * GAZE, mx - hw, mx + hw), ty = clamp(E.c[1] + 0.012 + E.gaze[1] * GAZE, cy - hh, cy + hh);
      let p = at[ei]; if (!p) p = at[ei] = [tx - cx, ty - cy];
      else { const dx = tx - cx - p[0], dy = ty - cy - p[1], k = Math.hypot(dx, dy) < 0.006 ? 0.04 : 0.30; p[0] += dx * k; p[1] += dy * k; }
      const x = clamp(cx + p[0], mx - hw, mx + hw); p[0] = x - cx; return { x, y: cy + p[1], r: IRIS };
    };
  }
  /** the opening: 16 lid points, smoothed to 64, as a fan. Per corner: place, 0 at the lid .. 1 in the middle, +1 top lid / -1 lower lid */
  function lids(co, ei, { look, lid, turn }, out, o) {
    const ring = RING[ei], P = []; let cx = 0, cy = 0, cz = 0;
    for (const v of ring) { cx += co[v * 3] / 16; cy += co[v * 3 + 1] / 16; cz += co[v * 3 + 2] / 16; }
    const calm = 1 - sstep(0.12, 0.52, Math.abs(turn)), ax = 1 + (PUSH[look][0] - 1) * calm, ay = (1 + (PUSH[look][1] - 1) * (0.45 + 0.55 * calm)) * lid;
    ring.forEach((v, k) => { const up = k > 8 ? 1 : k > 0 && k < 8 ? -1 : 0, bow = Math.sin((k % 8) / 8 * Math.PI) * 0.011; P.push([cx + (co[v * 3] - cx) * ax, cy + (co[v * 3 + 1] - cy) * ay + up * bow, co[v * 3 + 2] + 0.02]); });
    const at = (i) => { const k = Math.floor(i / 4), f = (i % 4) / 4, a = P[(k + 15) % 16], b = P[k % 16], c = P[(k + 1) % 16], d = P[(k + 2) % 16]; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f)); };
    for (let i = 0; i < SIDES; i++) {
      const a = at(i), b = at((i + 1) % SIDES), side = i >= 32 ? 1 : -1;
      out.set([cx, cy, cz + 0.02, 1, side, a[0], a[1], a[2], 0, side, b[0], b[1], b[2], 0, side], o); o += 15;
    }
    return out;
  }

  const VS = `#version 300 es
  precision highp float; in vec3 aPos; in vec2 aIn; uniform mat4 uModel, uViewProj; out vec2 vP, vIn;
  void main() { vP = aPos.xy; vIn = aIn; gl_Position = uViewProj * (uModel * vec4(aPos, 1.0)); }`;
  const FS = `#version 300 es
  precision highp float; in vec2 vP, vIn; uniform vec2 uIris; uniform float uR, uPupil, uOpen, uTurn, uClassic, uFade, uGain, uSmile, uPower, uStatic, uSpiral, uTime; uniform vec3 uMood; out vec4 o;
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float window(vec2 p, vec2 s) { vec2 q = abs(p) - s; return 1.0 - smoothstep(-0.006, 0.008, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.011); }
  void main() {
    vec2 q = (vP - uIris) / uR; float d = length(q), a = atan(q.y, q.x), px = vIn.x / max(fwidth(vIn.x), 1e-5), one = fwidth(d) + 1e-5;
    float top = step(0.0, vIn.y);
    vec3 ball = vec3(0.105, 0.040, 0.014) * mix(0.22, 1.0, smoothstep(0.0, 0.55, vIn.x)) * (1.0 - 0.45 * smoothstep(1.35, 0.95, d));
    // CORE: fine cuts in gold, two soft bands of light that slide as the head turns, a thin ruby ring round the pupil
    float cutW = 6.2831853 * max(d, 0.2) / 60.0 / one, cut = mix(1.0, 0.72 + 0.28 * sin(a * 60.0), smoothstep(1.5, 3.0, cutW));
    float band = pow(abs(cos(a - 0.9 - uTurn * 1.4)), 9.0), step2 = 0.80 + 0.20 * smoothstep(0.70, 0.73, d);
    vec3 gold = vec3(1.0, 0.40, 0.030) * (0.62 + 2.60 * band) * cut * step2; gold += vec3(1.0, 0.30, 0.02) * 0.9 * exp(-pow((d - uPupil) / 0.22, 2.0)); gold *= mix(1.0, 0.10, smoothstep(0.80, 0.97, d));
    gold += vec3(1.0, 0.010, 0.022) * exp(-pow((d - uPupil - 0.050) / 0.040, 2.0)) * 1.7;
    // DEFAULT FACE: amber crystal, soft fibres, bright at the pupil and deep at the rim
    float f = a * 48.0 / 6.2831853, id = floor(f), fib = mix(hash(id), hash(mod(id + 25.0, 48.0) - 24.0), smoothstep(0.0, 1.0, fract(f)));
    vec3 amber = mix(vec3(2.60, 1.02, 0.085), vec3(1.05, 0.085, 0.012), smoothstep(uPupil, 0.92, d)) * (0.45 + 0.85 * fib);
    amber *= 0.72 + 0.75 * smoothstep(0.35, 1.0, dot(normalize(q + 1e-4), normalize(vec2(0.45 + uTurn, -0.85)))); amber = mix(amber, uMood * (0.35 + 0.6 * fib), 0.06);
    amber *= mix(1.0, 0.14, smoothstep(0.84, 0.98, d));
    vec3 iris = mix(gold, amber, uClassic) * (1.0 + 0.15 * uSmile) * 1.12;
    // energy: fine threads that turn slowly round the pupil and light the crystal from behind
    float wave = a + 0.55 * sin(d * 7.0 - uTime * 2.2) + uTime * 0.25, t1 = pow(0.5 + 0.5 * sin(wave * 7.0 + 2.0 * sin(d * 11.0 + uTime * 1.7)), 14.0), t2 = pow(0.5 + 0.5 * sin(wave * 11.0 - uTime * 3.1 + 3.0 * sin(d * 6.0 - uTime)), 22.0);
    float room = smoothstep(uPupil, uPupil + 0.12, d) * (1.0 - smoothstep(0.74, 0.94, d));
    iris += (vec3(1.0, 0.62, 0.22) * t1 + vec3(1.0, 0.86, 0.60) * t2 + vec3(1.0, 0.16, 0.05) * 0.30) * room * uPower * 1.7;
    // static: grains and rolling lines, new twenty times a second, only in the iris
    vec2 g = floor(q * 12.0); float z = floor(uTime * 20.0), snow = hash(g.x * 1.7 + g.y * 37.3 + z * 5.1), roll = 0.72 + 0.28 * sin(q.y * 42.0 - uTime * 9.0);
    iris = mix(iris, mix(vec3(0.80, 0.94, 1.10), vec3(1.10, 0.92, 0.80), step(0.5, fract(snow * 7.0))) * (0.34 + 1.9 * snow * snow) * (0.5 + 0.5 * roll) * mix(1.0, 0.45, smoothstep(0.93, 1.0, d)), uStatic);
    // spiral: two arms of cream and ruby that wind into the pupil and keep turning
    float arm = sin(a * 2.0 + log(max(d, 0.12)) * 5.5 + uTime * 2.6), soft = clamp(one * 5.5 / max(d, 0.2), 0.10, 0.9);
    iris = mix(iris, mix(vec3(0.42, 0.006, 0.016), vec3(1.35, 0.88, 0.44), smoothstep(-soft, soft, arm)) * mix(1.0, 0.35, smoothstep(0.88, 1.0, d)) * (1.0 + 0.5 * uPower), uSpiral);
    vec3 col = mix(ball, iris, 1.0 - smoothstep(1.0 - one, 1.0 + one, d));
    col = mix(vec3(0.0015, 0.0006, 0.0005), col, smoothstep(uPupil * mix(1.0, 0.55, max(uStatic, uSpiral)) - one, uPupil * mix(1.0, 0.55, max(uStatic, uSpiral)) + one, d));
    col *= 1.0 - 0.62 * top * (1.0 - smoothstep(0.05, 0.52, vIn.x));                                       // the top lid's shade
    vec2 h = vP - uIris; float s = mix(1.0, 1.35, uClassic);
    col += vec3(1.0, 0.93, 0.82) * (1.9 * window(h - vec2(-0.052, 0.040), vec2(0.011, 0.015) * s) + 0.5 * window(h - vec2(0.055, -0.045), vec2(0.006) * s));
    // the lids: a line that swells in the middle, heavier on top; shut, the two become one
    float mid = smoothstep(0.30, 0.05, abs(vP.x - uIris.x)), w = mix(1.3, mix(1.2, 3.0, mid), top); w = mix(2.6, w, smoothstep(0.0, 0.25, uOpen));
    col = mix(vec3(1.0, 0.42, 0.045) * mix(0.70, 2.3, max(top, 1.0 - smoothstep(0.0, 0.25, uOpen))), col, smoothstep(w - 0.7, w + 0.7, px));
    float al = smoothstep(0.0, 1.0, px) * uFade; o = vec4(col * uGain * al, al);
  }`;

  // both looks share one pair on one canvas: one drawing program, prepared before the show by js/host28/mask-ready.js
  let style = '', force = 0; const choose = (s) => (style = s === 'static' || s === 'spiral' ? s : '');
  /** how much energy is in them: a little with the music, much with a spell or a high hype level */
  function power(t, kicks, level) {
    let m = 0; try { const H = root.RVHandSpells; if (H && H.enabled && H.enabled() && ['fire', 'lightning', 'void', 'star', 'mech', 'wings', 'vanish'].includes((H.hint() || {}).kind)) m = 1; } catch (_) { /* no spells here */ }
    try { m = Math.max(m, clamp((root.RVHypeForms.level() - 1) / 3, 0, 1)); } catch (_) { /* no hype here */ }
    const k = kicks && kicks[0] && kicks[0][0] >= 0 ? clamp(kicks[0][1], 0, 1) * Math.exp(-kicks[0][0] * 5) : 0, want = 0.10 + 0.14 * clamp(level, 0, 1) + 0.9 * m; force += (want - force) * 0.08; return force * (1 + 0.4 * k);
  }
  const program = (G) => G.program(VS, FS), pairs = new WeakMap();
  const busy = (gl) => { const c = root.VTMaskGL && root.VTMaskGL.create; return !!(c && c.busy && c.busy(gl, VS, FS)); };
  function on(G) { let p = pairs.get(G); if (!p) pairs.set(G, p = pair(G)); return p; }
  function pair(G) {
    const gl = G.gl, beat = clock(), look = aim(), data = new Float32Array(FLOATS); let gpu = null, off = false, seen = 0;
    const build = () => { const p = program(G), vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      G.attrib(p, 'aPos', b, 3, { stride: 20, offset: 0 }); G.attrib(p, 'aIn', b, 2, { stride: 20, offset: 12 }); gl.bindVertexArray(null); return { p, vao, b }; };
    function draw(c) {
      if (off || (root.RVMaskParts && root.RVMaskParts.eyes === false)) return false;
      try {
        if (!gpu && busy(gl)) return false;      // (a moment longer with the old eyes, not a picture that stands still)
        if (!gpu) gpu = build();
        if (!(c.fade > 0.004)) return true;
        const m = c.model, turn = Math.atan2(m[8], m[10]), s = beat.step(c.t, { open: c.eyes.map((e) => e.open), kicks: c.kicks, level: c.audio.level });
        const at = c.eyes.map((e, i) => { lids(c.co, i, { look: c.look, lid: s.lid[i], turn }, data, i * FLOATS / 2); return look(c.co, e, i); });
        gl.bindBuffer(gl.ARRAY_BUFFER, gpu.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        gpu.p.use().u('uModel', m).u('uViewProj', c.vp).u('uTurn', turn).u('uPupil', s.pupil).u('uClassic', c.look === 'classic' ? 1 : 0).u('uGain', c.gain).u('uSmile', c.smile || 0).u('uMood', c.mood || [1, 0.4, 0.05]).u('uTime', c.t % 200).u('uStatic', style === 'static' ? 1 : 0).u('uSpiral', style === 'spiral' ? 1 : 0).u('uPower', power(c.t, c.kicks, c.audio.level));
        gl.bindVertexArray(gpu.vao);
        for (let i = 0; i < 2; i++) {
          // a head turned far away takes its far eye with it (turn > 0 shows more of the picture-left side)
          const away = (i ? 1 : -1) * turn > 0 ? sstep(0.73, 0.96, Math.abs(turn)) : 0; if (away >= 1) continue;
          gpu.p.u('uIris', [at[i].x, at[i].y]).u('uR', at[i].r).u('uOpen', s.lid[i]).u('uFade', c.fade * (1 - away)); gl.drawArrays(gl.TRIANGLES, i * SIDES * 3, SIDES * 3);
        }
        seen++; return true;
      } catch (e) { off = true; if (typeof console !== 'undefined') console.warn('new mask eyes switched off, the old ones are drawn: ' + String(e && e.message || e).slice(0, 160)); return false; }
      finally { try { gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } catch (_) { /* the picture is gone */ } }
    }
    return { draw, stats: () => ({ off, seen, ...beat.state() }) };
  }
  return { on, program, choose, power, style: () => style, clock, aim, lids, RING, FLOATS };
});
