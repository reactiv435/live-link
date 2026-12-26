// REACTIVE CORE: the working brain (Ryan, Dec 23, 76). The top of the head is open; a dark ruby brain with gold in its
// folds sits in a black chrome gear. Kicks click the gear one tooth and lift the two halves; bass glows in the folds.
// Dec 24 evening (66 to 69): it never steps aside. Neurons fire through the folds with the music, sparks jump over it, and
// a spell or a high hype level makes all of it brighter. Classic has one of its own, made of light like its face (light()).
//   VTMaskBrain.on(G, base) -> { load, sort, step, skull, draw }   used by mask/mask-v9.js for the Core look only
//   VTMaskBrain.light(G, base) -> { load, draw }                   used by mask/mask-looks.js for Classic only
//   VTMaskBrain.status() -> { ready, failed, tries }               a load that failed is tried again by itself; the desk may say so
//   RVMaskParts.brain = false (before the look is picked): the closed head of points, exactly as before
// Sizes are head units: 1 = the distance between the eyes, y up, z to the camera. Model: swarm/second/core-face/build.
(function (root) {
  'use strict';
  const TEETH = 36, TOOTH = Math.PI * 2 / TEETH, TILT = 28 * Math.PI / 180, CT = Math.cos(TILT), ST = Math.sin(TILT), Y0 = 0.61, Z0 = 0.22, FRONT = 0.78;
  const SPELL = new Set(['fire', 'lightning', 'void', 'star', 'mech', 'wings', 'vanish']), AGAIN = [2500, 8000, 20000, 45000, 90000];
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
  /** a place in the seat (x across, y up out of the head, z to the front) -> the head */
  const seat = (x, y, z) => [x, Y0 + y * CT - (z - FRONT) * ST, Z0 + y * ST + (z - FRONT) * CT];
  /** how far a head point lies above the seat's plane */
  const above = (x, y, z) => (y - Y0) * CT + (z - Z0) * ST;

  /** all the shapes, as [place, normal, gold, fold] per corner */
  function shape(meta, buf) {
    const n = meta.points, s16 = new Int16Array(buf, 0, n * 8), v = new Float32Array(n * 8);
    for (let i = 0; i < n * 8; i++) v[i] = s16[i] / (i % 8 < 3 ? meta.posScale : 32000);
    const parts = [{ name: 'halves', v, i: new Uint16Array(buf.slice(n * 16, n * 16 + meta.indices * 2)), halves: meta.halves }];
    const make = (name) => { const p = { name, v: [], i: [] }; parts.push(p); return p; };
    const quad = (p, a, b, c, d, gold, out) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      let q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...q) || 1;
      const k = (q[0] * out[0] + q[1] * out[1] + q[2] * out[2] < 0 ? -1 : 1) / l; q = q.map((x) => x * k);
      const o = p.v.length / 8; for (const c4 of [a, b, c, d]) p.v.push(c4[0], c4[1], c4[2], q[0], q[1], q[2], gold, 0);
      p.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    const at = (r, y, a) => [Math.sin(a) * r, y, Math.cos(a) * r];
    // the gear: truly round, so it can turn; two fine gold lines on its top
    const gear = make('gear'), SEG = 8, prof = [[0.775, -0.03, 0], [0.775, 0.080, 0], [0.785, 0.100, 1], [0.808, 0.100, 0], [0.840, 0.100, 1], [0.863, 0.100, 0], [0.880, 0.080, 0], [0.880, -0.03, 0]];
    const tooth = (k) => [0, 0, 0.6, 1, 1, 1, 0.6, 0][k % SEG] * 0.040;
    for (let k = 0; k < TEETH * SEG; k++) {
      const a = k / (TEETH * SEG) * Math.PI * 2, b = (k + 1) / (TEETH * SEG) * Math.PI * 2, m = (a + b) / 2;
      for (let j = 0; j < prof.length; j++) {
        const p = prof[j], q = prof[(j + 1) % prof.length], R = (e, kk) => e[0] + (e[0] > 0.87 ? tooth(kk) : 0), dr = q[0] - p[0], dy = q[1] - p[1];
        quad(gear, at(R(p, k), p[1], a), at(R(p, k + 1), p[1], b), at(R(q, k + 1), q[1], b), at(R(q, k), q[1], a), p[2], [Math.sin(m) * -dy * (-1), dr, Math.cos(m) * dy].map((x, i3) => (i3 === 1 ? (Math.abs(dr) > Math.abs(dy) ? (p[1] > 0 ? 1 : -1) : 0) : (i3 === 0 ? Math.sin(m) : Math.cos(m)) * (p[0] < 0.8 && Math.abs(dy) > Math.abs(dr) ? -1 : 1) * (Math.abs(dy) >= Math.abs(dr) ? 1 : 0.001))));
      }
    }
    // the collar under it: closes the head at the sides and the back, stays clear of the brows in front
    const collar = make('collar'), C = 96;
    for (let k = 0; k < C; k++) {
      const a = k / C * Math.PI * 2, b = (k + 1) / C * Math.PI * 2, deep = (x) => 0.012 + 0.29 * smooth((1 - Math.cos(x)) / 1.1), rr = (x) => 0.872 + 0.05 * smooth((1 - Math.cos(x)) / 1.1);
      quad(collar, at(0.872, -0.02, a), at(0.872, -0.02, b), at(rr(b), -0.02 - deep(b), b), at(rr(a), -0.02 - deep(a), a), 0, [Math.sin(a), 0, Math.cos(a)]);
      quad(collar, at(0.80, 0, a), at(0.80, 0, b), at(0, -0.012, b), at(0, -0.012, a), 0, [0, 1, 0]);      // the floor under the brain
    }
    // the gold rod with its beads, over the middle, following the brain's own height
    const rod = make('rod'), top = new Float32Array(33).fill(0);
    for (let i = 0; i < n; i++) if (Math.abs(v[i * 8]) < 0.08) { const k = Math.round((v[i * 8 + 2] / 0.74 + 1) * 16); if (k >= 0 && k < 33) top[k] = Math.max(top[k], v[i * 8 + 1]); }
    const hi = (z) => { const x = clamp01((z / 0.74 + 1) / 2) * 32, k = Math.min(31, x | 0); return (top[k] + (top[k + 1] - top[k]) * (x - k)) * 0.35 + 0.65 * (0.045 + 0.52 * Math.sqrt(Math.max(0, 1 - (z / 0.775) * (z / 0.775)))) + 0.006; };
    const tube = (z) => { const e = 0.01, d = hi(z + e) - hi(z - e), l = Math.hypot(d, 2 * e); return { c: [0, hi(z), z], up: [0, 2 * e / l, -d / l] }; };
    const S = 40, RN = 8;
    for (let k = 0; k < S; k++) for (let j = 0; j < RN; j++) {
      const z = (q) => -0.73 + 1.46 * q / S, P = (q, w) => { const f = tube(z(q)), g = w / RN * Math.PI * 2, r = 0.014; return [Math.cos(g) * r, f.c[1] + f.up[1] * Math.sin(g) * r, f.c[2] + f.up[2] * Math.sin(g) * r]; }, g = (j + 0.5) / RN * Math.PI * 2, f = tube(z(k));
      quad(rod, P(k, j), P(k + 1, j), P(k + 1, j + 1), P(k, j + 1), 1, [Math.cos(g), f.up[1] * Math.sin(g), f.up[2] * Math.sin(g)]);
    }
    for (let q = 0; q < 8; q++) {
      const c = tube(-0.66 + 1.32 * q / 7).c, R = 0.034, o = rod.v.length / 8, A = 12, H = 8;
      for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) { const a = j / H * Math.PI, b = i / A * Math.PI * 2, d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; rod.v.push(c[0] + d[0] * R, c[1] + d[1] * R, c[2] + d[2] * R, d[0], d[1], d[2], 1, 0); }
      for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const a = o + j * (A + 1) + i, b = a + A + 1; rod.i.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    for (const p of parts) { if (Array.isArray(p.v)) p.v = Float32Array.from(p.v); if (Array.isArray(p.i)) p.i = Uint16Array.from(p.i); }
    return { parts };
  }

  /** the movement, from the music clock only (no graphics): gear, halves, glow, and how much magic is in it. It is always there. */
  function clock() {
    const s = { turn: 0, from: 0, to: 0, at: -9, open: 0, glow: 0, show: 1, magic: 0, beat: 0, kickAge: 99, last: null };
    const click = (t) => { s.from = s.to; s.to += TOOTH; s.at = t; };
    function step(t, kicks, bass, kind, hype = 0) {
      const dt = s.last === null ? 0 : Math.max(0, Math.min(0.1, t - s.last)); if (s.last !== null && t < s.last) s.at = t; s.last = t;
      const k = kicks && kicks[0] ? kicks[0] : [99, 0], fresh = k[0] >= 0 && k[0] < 0.25 && k[0] < s.kickAge - 1e-6; s.kickAge = k[0];
      if (s.at < -8) s.at = t;
      if (fresh && t - s.at >= 0.18) click(t); else if (k[0] > 2 && t - s.at >= 1) click(t);
      const q = clamp01((t - s.at) / 0.13), back = q < 0.7 ? 1.12 * smooth(q / 0.7) : 1.12 - 0.12 * smooth((q - 0.7) / 0.3); s.turn = s.from + (s.to - s.from) * back;
      const deep = Math.min(1, Math.max(0, bass) / 0.35); let o = 0;
      for (const h of kicks || []) if (h && h[0] >= 0 && h[0] < 0.34) o = Math.max(o, (h[0] < 0.04 ? h[0] / 0.04 : 1 - smooth((h[0] - 0.04) / 0.26)) * clamp01(h[1]));
      s.open = 5.5 * Math.PI / 180 * o * deep;
      const g = 0.25 + 0.75 * clamp01(bass); s.glow += (g - s.glow) * (1 - Math.exp(-dt / (g > s.glow ? 0.08 : 0.25)));
      const m = Math.max(SPELL.has(kind) ? 1 : kind === 'drawing' ? 0.6 : 0, 0.8 * clamp01(hype)); s.magic += (m - s.magic) * (1 - Math.exp(-dt / (m > s.magic ? 0.18 : 0.9)));
      s.beat = k[0] >= 0 && k[0] < 1 ? clamp01(k[1]) * Math.exp(-k[0] * 5) : 0;
      return s;
    }
    return { step, state: () => s };
  }

  /** the head's points above the seat move to the end of their block, so they can be left out: returns how many stay */
  function sort(B) {
    const keep = (i) => above(B.rest[i * 3], B.rest[i * 3 + 1], B.rest[i * 3 + 2]) < 0.01, order = [], count = {};
    for (const [name, a, n] of [['face', 0, B.nFace], ['dome', B.nFace, B.nDome]]) { const yes = [], no = []; for (let i = a; i < a + n; i++) (keep(i) ? yes : no).push(i); count[name] = yes.length; for (const i of yes) order.push(i); for (const i of no) order.push(i); }
    for (const [key, w] of [['tri', 3], ['bary', 3], ['rn', 4], ['rest', 3], ['tx', 4]]) { const src = B[key].slice(0, order.length * w), dst = B[key]; order.forEach((from, to) => { for (let c = 0; c < w; c++) dst[to * w + c] = src[from * w + c]; }); }
    return count;
  }

  const VS = `#version 300 es
  precision highp float; in vec3 aPos, aNrm; in vec2 aMat; uniform mat4 uModel, uViewProj; uniform float uSpin, uOpen, uSide; uniform vec4 uSeat; out vec3 vN, vW, vP; out vec2 vM;
  void main() {
    vec3 p = aPos, n = aNrm; float c = cos(uSpin), s = sin(uSpin);
    p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x); n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x);
    if (uSide != 0.0) { float a = uOpen * uSide, ca = cos(a), sa = sin(a); vec2 q = p.xy - vec2(uSide * 0.71, 0.0); p.xy = vec2(uSide * 0.71, 0.0) + vec2(ca * q.x + sa * q.y, ca * q.y - sa * q.x); n.xy = vec2(ca * n.x + sa * n.y, ca * n.y - sa * n.x); }
    vP = aPos; vM = aMat; p.z -= ${FRONT.toFixed(2)};
    vec3 h = vec3(p.x, uSeat.x + p.y * uSeat.z - p.z * uSeat.w, uSeat.y + p.y * uSeat.w + p.z * uSeat.z), hn = vec3(n.x, n.y * uSeat.z - n.z * uSeat.w, n.y * uSeat.w + n.z * uSeat.z);
    vec4 w = uModel * vec4(h, 1.0); vW = w.xyz; vN = mat3(uModel) * hn; gl_Position = uViewProj * w;
  }`;
  // the nerves: thin paths in the brain with pulses that run along them, and single cells that flash. A place on it and the time, nothing else
  const NERVE = `
  uniform float uTime, uBeat, uMagic;
  float nh(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float nz(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(nh(i), nh(i + vec3(1, 0, 0)), f.x), mix(nh(i + vec3(0, 1, 0)), nh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(nh(i + vec3(0, 0, 1)), nh(i + vec3(1, 0, 1)), f.x), mix(nh(i + vec3(0, 1, 1)), nh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  vec2 nerve(vec3 p, float fine) {
    vec3 q = p + 20.0; float a = nz(q * 5.6), b = nz(q * 9.4 + 3.1), way = dot(p, vec3(1.3, 2.1, 2.9)) + a * 1.3;
    float path = exp(-pow((a - 0.5) / (0.034 * fine), 2.0)) + 0.7 * exp(-pow((b - 0.5) / (0.040 * fine), 2.0));
    float run = pow(0.5 + 0.5 * sin(way * 5.2 - uTime * (3.4 + 2.6 * uMagic)), 9.0) + 0.6 * pow(0.5 + 0.5 * sin(way * 3.7 + uTime * 2.3 + b * 5.0), 14.0);
    vec3 c = floor(q * 7.0); float h = nh(c), s = uTime * (0.9 + 0.8 * h) + h * 9.0, on = step(0.90 - 0.10 * uMagic - 0.06 * uBeat, nh(c + floor(s) * 3.7)), near = length(fract(q * 7.0) - 0.5);
    return vec2(path * (0.10 + run * (0.85 + 0.9 * uBeat)), on * exp(-fract(s) * 5.0) * smoothstep(0.52, 0.08, near)) * (1.0 + 1.5 * uMagic);
  }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vN, vW, vP; in vec2 vM; uniform vec3 uCam; uniform float uGain, uShow, uGlow, uRuby; out vec4 o;` + NERVE + `
  float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  // the room it mirrors: one soft window up and left, a thin warm strip on the right, a dim floor
  float room(vec3 r) { float w = smoothstep(0.62, 0.90, dot(r, normalize(vec3(-0.50, 0.72, 0.48)))), s = smoothstep(0.88, 0.97, dot(r, normalize(vec3(0.86, 0.22, 0.46)))); return 0.05 + 0.10 * clamp(r.y * 0.5 + 0.5, 0.0, 1.0) + 1.0 * w + 0.45 * s; }
  void main() {
    if (uShow < 0.999 && hash(floor(vP * 95.0) + 7.0) > uShow) discard;
    vec3 N = normalize(vN), V = normalize(uCam - vW); if (dot(N, V) < 0.0) N = -N;
    vec3 L = normalize(vec3(-0.50, 0.72, 0.48)), R = reflect(-V, N); float nl = clamp(dot(N, L) * 0.6 + 0.4, 0.0, 1.0), fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2), e = room(R);
    float fold = vM.y, gold = smoothstep(0.22, 0.50, vM.x);
    vec3 ruby = vec3(0.012, 0.0, 0.0005) + vec3(0.150, 0.0008, 0.0025) * pow(nl, 3.0) + vec3(0.20, 0.001, 0.003) * fr;
    ruby *= mix(1.0, 0.18, fold); ruby += vec3(0.95, 0.050, 0.010) * uGlow * uGlow * (0.10 + smoothstep(0.30, 0.9, fold)) * 0.80; ruby += vec3(1.0, 0.80, 0.74) * 1.1 * smoothstep(0.945, 0.985, dot(R, L)) + vec3(1.0, 0.24, 0.07) * 0.26 * smoothstep(0.88, 0.99, dot(R, normalize(vec3(0.86, 0.22, 0.46))));
    if (uRuby > 0.5) { vec2 e = nerve(vP, 1.0); ruby += (vec3(1.0, 0.20, 0.035) * min(e.x, 1.2) * 1.7 + vec3(1.0, 0.72, 0.34) * pow(min(e.x, 2.6), 2.4) * 1.0 + vec3(1.0, 0.78, 0.46) * e.y * 3.2) * (1.0 - 0.7 * gold); ruby += vec3(0.62, 0.030, 0.012) * uMagic * (0.18 + 0.5 * fr + 0.4 * fold); }
    vec3 au = vec3(1.0, 0.50, 0.10) * (0.26 + 1.25 * e + 0.40 * nl), chrome = vec3(0.62, 0.58, 0.60) * (0.010 + 0.85 * e * e + 0.030 * nl + 0.13 * fr);
    o = vec4(mix(mix(chrome, ruby, uRuby), au, gold) * uGain, 1.0);
  }`;
  // sparks that jump from place to place over it: no data, each one is made from its number and the time
  const BVS = `#version 300 es
  precision highp float; uniform mat4 uModel, uViewProj; uniform vec4 uSeat; uniform float uTime, uBeat, uMagic, uFade, uAsp; out vec2 vB;
  float h(float a, float b) { return fract(sin(a * 127.1 + b * 311.7) * 43758.5453); }
  vec2 disc(float a, float b) { float t = 6.2831853 * h(a, b), r = sqrt(h(a + 3.0, b)); return vec2(cos(t) * 0.68, sin(t) * 0.70) * r; }
  vec4 at(float u, vec2 a, vec2 b, float i, float g, float lift) {
    float s = sin(3.14159265 * u), k = floor(u * 12.0 + 0.5), z = floor(uTime * 16.0); vec2 q = mix(a, b, u), d = normalize(b - a + 1e-4); q += vec2(-d.y, d.x) * (h(i + k * 7.0, g + z) - 0.5) * 0.17 * s;
    float y = 0.050 + 0.55 * sqrt(max(0.0, 1.0 - q.x * q.x / 0.53 - q.y * q.y / 0.60)) + 0.012 + lift * s + (h(i + k * 3.0, g + z + 5.0) - 0.4) * 0.05 * s; float pz = q.y - ${FRONT.toFixed(2)};
    return uViewProj * (uModel * vec4(q.x, uSeat.x + y * uSeat.z - pz * uSeat.w, uSeat.y + y * uSeat.w + pz * uSeat.z, 1.0));
  }
  void main() {
    float i = float(gl_InstanceID), u = float(gl_VertexID >> 1) / 12.0, side = float(gl_VertexID & 1) * 2.0 - 1.0, s = uTime * (1.5 + 0.9 * h(i, 1.0)) + 7.0 * h(i, 2.0), g = mod(floor(s), 512.0), age = fract(s);
    float live = step(h(i, g + 9.0), 0.30 + 0.45 * uBeat + 0.60 * uMagic), k = live * uFade * smoothstep(0.0, 0.06, age) * pow(1.0 - age, 1.6) * (0.65 + 0.35 * h(i, floor(uTime * 24.0)));
    vec2 a = disc(i, g), b = disc(i + 50.0, g); b = a + (b - a) * min(1.0, 0.85 / max(length(b - a), 1e-3)); float lift = mod(i, 3.0) < 2.0 ? 0.004 : 0.05 + 0.16 * h(i, g + 4.0) * (1.0 + 0.7 * uMagic);      // two of three run through the folds, one jumps
    vec4 p = at(u, a, b, i, g, lift), q = at(u + (u < 0.99 ? 0.0834 : -0.0834), a, b, i, g, lift); vec2 d = (q.xy / q.w - p.xy / p.w) * vec2(uAsp, 1.0) * (u < 0.99 ? 1.0 : -1.0); d = normalize(d + 1e-6);
    p.xy += vec2(-d.y / uAsp, d.x) * side * (0.0065 + 0.0035 * uMagic) * p.w * sqrt(k); if (k < 0.004) p = vec4(9.0, 9.0, 9.0, 1.0); vB = vec2(side, k); gl_Position = p;
  }`;
  const BFS = `#version 300 es
  precision highp float; in vec2 vB; uniform float uGain; out vec4 o; void main() { float x = vB.x * vB.x; o = vec4((vec3(1.0, 0.24, 0.05) * exp(-x * 2.6) * 0.8 + vec3(1.0, 0.86, 0.62) * exp(-x * 26.0) * 3.4) * vB.y * uGain, 1.0); }`;
  // the solid head behind the points, open above the seat
  const SVS = `#version 300 es
  precision highp float; in vec3 aPos; uniform mat4 uModel, uViewProj; uniform vec3 uC, uRad; out vec3 vH;
  void main() { vH = uC + aPos * uRad; gl_Position = uViewProj * (uModel * vec4(vH, 1.0)); }`;
  const SFS = `#version 300 es
  precision highp float; in vec3 vH; uniform vec4 uSeat; out vec4 o; void main() { if ((vH.y - uSeat.x) * uSeat.z + (vH.z - uSeat.y) * uSeat.w > -0.02) discard; o = vec4(0.0, 0.0, 0.0, 1.0); }`;

  // both looks read one model, once. A failed read is tried again by itself: the show must not lose its brain to one slow moment
  const said = { ready: false, failed: '', tries: 0 }; let model1 = null;
  function open(base) {
    return model1 || (model1 = new Promise((done, no) => {
      const read = (n) => Promise.all([fetch(base + 'core-brain.json').then((r) => { if (!r.ok) throw new Error('core-brain.json'); return r.json(); }), fetch(base + 'core-brain.bin').then((r) => { if (!r.ok) throw new Error('core-brain.bin'); return r.arrayBuffer(); })])
        .then(([m, b]) => { const s = shape(m, b); said.ready = true; said.failed = ''; done(s); }).catch((e) => {
          said.failed = String(e && e.message || e).slice(0, 120); said.tries = n + 1; if (typeof console !== 'undefined') console.warn('brain not loaded yet: ' + said.failed);
          if (n < AGAIN.length && root.setTimeout) root.setTimeout(() => read(n + 1), AGAIN[n]); else { model1 = null; no(e); } });
      read(0);
    }));
  }
  const kindNow = () => { try { const H = root.RVHandSpells; return H && H.enabled && H.enabled() ? (H.hint() || {}).kind : null; } catch (_) { return null; } };      // (or the spells are not on this page)
  const hypeNow = () => { try { return (root.RVHypeForms.level() - 1) / 5; } catch (_) { return 0; } };
  // the programs of a canvas, made once; js/host28/mask-ready.js prepares them before the show
  const sets = new WeakMap(), program = (G) => { let s = sets.get(G); if (!s) sets.set(G, s = { bolt: G.program(BVS, BFS), solid: G.program(VS, FS) }); return s; };
  const busy = (gl) => { const c = root.VTMaskGL && root.VTMaskGL.create; return !!(c && c.busy && (c.busy(gl, BVS, BFS) || c.busy(gl, VS, FS))); };
  function bolts(G, ctx, s, count, gain, fade) {
    const gl = G.gl, st = G.__brainAir || (G.__brainAir = gl.createVertexArray());
    program(G).bolt.use().u('uModel', ctx.model).u('uViewProj', ctx.vp).u('uSeat', [Y0, Z0, CT, ST]).u('uTime', (s.last || 0) % 300).u('uBeat', s.beat).u('uMagic', s.magic).u('uFade', fade).u('uAsp', (G.W || 9) / (G.H || 16)).u('uGain', gain);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.bindVertexArray(st); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 26, count); gl.bindVertexArray(null);
  }

  // the brain as it is on Core: the same model, the same material
  const mesh = (G, p, list) => {
    const gl = G.gl, parts = {};
    for (const m of list) {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = G.buffer(m.v);
      G.attrib(p, 'aPos', b, 3, { stride: 32, offset: 0 }); G.attrib(p, 'aNrm', b, 3, { stride: 32, offset: 12 }); G.attrib(p, 'aMat', b, 2, { stride: 32, offset: 24 });
      const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); parts[m.name] = { vao, n: m.i.length, halves: m.halves };
    }
    gl.bindVertexArray(null); return parts;
  };
  const solid = (G, p, q, ctx, s, gain, show, own) => {
    const gl = G.gl; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    p.use().u('uModel', ctx.model).u('uViewProj', ctx.vp).u('uCam', ctx.cam).u('uSeat', [Y0, Z0, CT, ST]).u('uGain', gain).u('uShow', show).u('uGlow', s.glow).u('uSpin', 0).u('uOpen', s.open).u('uTime', s.last % 300).u('uBeat', s.beat).u('uMagic', s.magic);
    gl.bindVertexArray(q.halves.vao); p.u('uRuby', 1);
    q.halves.halves.forEach(([from, n], i) => { p.u('uSide', i ? 1 : -1); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, from * 2); });
    p.u('uSide', 0).u('uRuby', 0);
    for (const name of ['collar', 'rod', 'gear']) { if (own && name === 'gear') continue; p.u('uSpin', name === 'gear' ? s.turn % (Math.PI * 2) : 0); gl.bindVertexArray(q[name].vao); gl.drawElements(gl.TRIANGLES, q[name].n, gl.UNSIGNED_SHORT, 0); }
  };

  // ---- Core's own gear (Ryan, Dec 25: "I would love to see the gear more, maybe like rustic metal texture into it"). Old bronze
  // with 24 strong teeth: worn bright on the corners, dark in the gaps and along the foot, scratched, with stones of ruby enamel. Its cross
  // section below is unrolled into two pictures (mask/v9/core-gear-n.png: slopes and roughness, core-gear-c.jpg: the metal's colour).
  // Until they are there, or if they never come, the plain gear of shape() stands in. Classic keeps the plain one
  //   GROW: [radius, how much of a tooth's depth is added, height] from the inside over the top and down the outside
  const GTEETH = 24, GDEEP = 0.096, GROW = [[0.768, 0, 0], [0.768, 0, 0.176], [0.780, 0, 0.190], [0.808, 0, 0.190], [0.814, 0, 0.174], [0.842, 0, 0.174], [0.848, 0, 0.190], [0.878, 0, 0.190], [0.894, 0, 0.170], [0.894, 0.87, 0.170], [0.897, 1, 0.157], [0.897, 1, 0.030], [0.886, 1, 0.017], [0.988, 0, 0.010], [0.988, 0, -0.017], [0.880, 0, -0.017]];
  /** the shape, as [place, normal, along the turn, picture place] per corner */
  function gearShape() {
    const cuts = [0, 0.07, 0.14, 0.187, 0.234, 0.28, 0.39, 0.5, 0.61, 0.72, 0.766, 0.813, 0.86, 0.93], top = (t) => clamp01((0.36 - Math.abs(t - 0.5)) / 0.14), v = [], ix = [], len = [0];
    for (let j = 1; j < GROW.length; j++) len.push(len[j - 1] + Math.hypot(GROW[j][0] - GROW[j - 1][0] + (GROW[j][1] - GROW[j - 1][1]) * GDEEP, GROW[j][2] - GROW[j - 1][2]));
    const at = (j, k, t) => { const a = (k + t) / GTEETH * Math.PI * 2, r = GROW[j][0] + GROW[j][1] * GDEEP * top(t); return [Math.sin(a) * r, GROW[j][2], Math.cos(a) * r]; };
    for (let k = 0; k < GTEETH; k++) for (let c = 0; c < cuts.length; c++) for (let j = 0; j + 1 < GROW.length; j++) {
      const t = [cuts[c], c + 1 < cuts.length ? cuts[c + 1] : 1], p = [at(j, k, t[0]), at(j, k, t[1]), at(j + 1, k, t[1]), at(j + 1, k, t[0])];
      const u = [0, 1, 2].map((i) => p[1][i] - p[0][i] + p[2][i] - p[3][i]), w = [0, 1, 2].map((i) => p[3][i] - p[0][i] + p[2][i] - p[1][i]);
      let n = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; const l = Math.hypot(...n), lu = Math.hypot(...u) || 1; if (l < 1e-9) continue;      // (between the teeth their tops have no width)
      n = n.map((x) => x / l); const o = v.length / 11;
      p.forEach((q, i) => v.push(...q, ...n, u[0] / lu, u[1] / lu, u[2] / lu, (k + t[i === 1 || i === 2 ? 1 : 0]) / GTEETH * 2, len[j + (i > 1 ? 1 : 0)] / len[len.length - 1]));
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    return { v: Float32Array.from(v), i: Uint16Array.from(ix) };
  }
  const GVS = `#version 300 es
  precision highp float; in vec3 aPos, aNrm, aTan; in vec2 aUV; uniform mat4 uModel, uViewProj; uniform float uSpin; uniform vec4 uSeat; out vec3 vN, vT, vW, vP, vC; out vec2 vUV;
  vec3 seat(vec3 p) { return vec3(p.x, p.y * uSeat.z - p.z * uSeat.w, p.y * uSeat.w + p.z * uSeat.z); }
  vec3 spin(vec3 p) { float c = cos(uSpin), s = sin(uSpin); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
  void main() {
    vec3 o = vec3(0.0, uSeat.xy); vP = aPos; vUV = aUV; vN = mat3(uModel) * seat(spin(aNrm)); vT = mat3(uModel) * seat(spin(aTan)); vC = (uModel * vec4(o + seat(vec3(0.0, 0.26, ${(-FRONT).toFixed(2)})), 1.0)).xyz;
    vec4 w = uModel * vec4(o + seat(spin(aPos) - vec3(0.0, 0.0, ${FRONT.toFixed(2)})), 1.0); vW = w.xyz; gl_Position = uViewProj * w;
  }`;
  const GFS = `#version 300 es
  precision highp float; in vec3 vN, vT, vW, vP, vC; in vec2 vUV; uniform vec3 uCam; uniform float uGain, uShow, uGlow, uMagic; uniform sampler2D uGearN, uGearC; out vec4 o;
  float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  // one soft lamp in the room, wider and weaker the rougher the metal is
  float lamp(vec3 r, vec3 d, float size, float a) { float w = size + a * 0.55; return size / w * exp((dot(r, d) - 1.0) / w); }
  void main() {
    if (uShow < 0.999 && hash(floor(vP * 95.0) + 7.0) > uShow) discard;
    vec3 g = normalize(vN), T = normalize(vT), V = normalize(uCam - vW), m = texture(uGearN, vUV).xyz, c = texture(uGearC, vUV).rgb; c *= c * (0.3 * c + 0.7);
    vec2 s = m.xy * 2.0 - 1.0; vec3 N = normalize(T * s.x + cross(T, g) * s.y + g * sqrt(max(0.05, 1.0 - dot(s, s))));
    // what is finer than a dot of the picture becomes roughness instead of sparkle
    vec3 dx = dFdx(N), dy = dFdy(N); float r = m.z, a = r * r; a = min(1.0, a * a + min(0.35, 0.35 * (dot(dx, dx) + dot(dy, dy))));
    float nv = clamp(dot(N, V), 0.0, 1.0), ruby = smoothstep(0.08, 0.22, c.r - 3.0 * c.g), old = smoothstep(0.55, 0.92, r); vec3 R = reflect(-V, N), F = c + (1.0 - c) * pow(1.0 - nv, 5.0) * (1.0 - r) * 0.7;
    const vec3 KEY = vec3(-0.500, 0.720, 0.480), WARM = vec3(0.860, 0.220, 0.460), LOW = vec3(-0.16, -0.80, 0.578), TOP = vec3(0.10, 0.86, -0.50), RED = vec3(0.70, -0.50, 0.51);
    vec3 e = vec3(0.070, 0.050, 0.046) + vec3(0.24, 0.215, 0.21) * smoothstep(-0.25, 0.25, R.y);
    e += vec3(1.0, 0.93, 0.84) * 9.0 * lamp(R, KEY, 0.05, a) + vec3(1.0, 0.66, 0.36) * 6.0 * lamp(R, WARM, 0.04, a) + vec3(1.0, 0.90, 0.80) * 4.0 * lamp(R, LOW, 0.08, a) + vec3(1.0, 0.86, 0.66) * 4.5 * lamp(R, TOP, 0.12, a) + vec3(1.0, 0.16, 0.10) * 2.2 * lamp(R, RED, 0.08, a);
    vec3 d = vec3(0.20) + vec3(1.0, 0.93, 0.84) * 1.5 * max(dot(N, KEY), 0.0) + vec3(1.0, 0.70, 0.42) * 0.75 * max(dot(N, LOW), 0.0) + vec3(1.0, 0.6, 0.35) * 0.45 * max(dot(N, WARM), 0.0);
    vec3 q = mix(F * e * (1.0 - 0.55 * old) + c * d * (0.04 + 0.55 * old), c * d * 0.75 + vec3(0.95, 0.88, 0.82) * lamp(R, LOW, 0.03, a), ruby);      // enamel: red below, clear glass over it
    float beat = uGlow * uGlow + 0.8 * uMagic; q += c * vec3(1.0, 0.10, 0.03) * beat * 1.5 * max(dot(N, normalize(vC - vW)), 0.0);      // the brain's own light falls on it
    q += vec3(0.85, 0.030, 0.012) * ruby * (0.05 + 0.30 * beat);      // the enamel glows with the bass
    o = vec4(q * uGain, 1.0);
  }`;
  let metal1 = null;
  const metal = (base, n = 0) => metal1 || (metal1 = Promise.all(['core-gear-n.png', 'core-gear-c.jpg'].map((f) => fetch(base + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))))
    .catch((e) => { metal1 = null; if (n < 3 && root.setTimeout) return new Promise((go) => root.setTimeout(go, AGAIN[n])).then(() => metal(base, n + 1)); throw e; }));
  /** Core's gear on one canvas: draw() says whether it was drawn */
  function ownGear(G, base) {
    const gl = G.gl, p = G.program(GVS, GFS); let g = null, off = false;
    const fail = (e) => { off = true; g = null; if (typeof console !== 'undefined') console.warn('the plain gear stands in: ' + String(e && e.message || e).slice(0, 120)); };
    const pic = (img) => {
      const t = gl.createTexture(), X = gl.getExtension('EXT_texture_filter_anisotropic'), P = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR); P(gl.TEXTURE_WRAP_S, gl.REPEAT); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (X) P(X.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
    };
    const load = () => metal(base).then(([n, c]) => {
      const m = gearShape(), tn = pic(n), tc = pic(c), vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = G.buffer(m.v);
      [['aPos', 3, 0], ['aNrm', 3, 12], ['aTan', 3, 24], ['aUV', 2, 36]].forEach(([k, w, offset]) => G.attrib(p, k, b, w, { stride: 44, offset })); const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
      gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, null); g = { vao, n: m.i.length, tn, tc };
    }).catch(fail);
    function draw(ctx, s, gain, show) {
      try {
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); G.bindTex(0, g.tn); G.bindTex(1, g.tc);
        p.use().ui('uGearN', 0).ui('uGearC', 1).u('uModel', ctx.model).u('uViewProj', ctx.vp).u('uCam', ctx.cam).u('uSeat', [Y0, Z0, CT, ST]).u('uGain', gain).u('uShow', show).u('uGlow', s.glow).u('uMagic', s.magic).u('uSpin', s.turn * TEETH / GTEETH % (Math.PI * 2));      // one kick is one tooth here too
        gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(null);
      } catch (e) { fail(e); }
    }
    return { load, draw, ready: () => !!g && !off };
  }

  function on(G, base) {
    if (root.RVMaskParts && root.RVMaskParts.brain === false) return null;
    const gl = G.gl, SEAT = [Y0, Z0, CT, ST], move = clock(); let loading = null, model = null, gpu = null, off = false, cut = null, shown = 0;
    const fail = (e) => { if (!off && typeof console !== 'undefined') console.warn('core brain switched off, the closed head is drawn: ' + String(e && e.message || e).slice(0, 160)); off = true; shown = 0; };
    let made = null; const programs = () => made || (made = { p: G.program(VS, FS), sk: G.program(SVS, SFS), air: program(G), gear: ownGear(G, base) });
    function load() {
      if (loading) return loading;
      try { programs(); } catch (e) { fail(e); return (loading = Promise.resolve()); }      // first, so that they can be prepared before the show
      made.gear.load(); return (loading = open(base).then((s) => { model = s; build(); }).catch(fail));
    }
    function build() {
      const { p, sk } = programs(), parts = mesh(G, p, model.parts);
      const sv = [], si = [], S = 32, RG = 20;
      for (let j = 0; j <= RG; j++) for (let i = 0; i <= S; i++) { const a = j / RG * Math.PI, b = i / S * 2 * Math.PI; sv.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); }
      for (let j = 0; j < RG; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; si.push(a, a + 1, b, b, a + 1, b + 1); }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); G.attrib(sk, 'aPos', G.buffer(new Float32Array(sv)), 3); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(si), gl.STATIC_DRAW);
      gl.bindVertexArray(null); model = null; gpu = { p, sk, parts, skull: { vao, n: si.length } };
    }
    /** once a frame, first: how much of it shows (0 = draw the closed head as before) */
    function step(ctx, e, t) {
      if (off || !gpu || !cut) return (shown = 0);
      const s = move.step(t, ctx.kicks, ctx.audio.bass, kindNow(), hypeNow());
      return (shown = s.show * smooth((e - 0.55) / 0.45) * clamp01(ctx.faceK === undefined ? 1 : ctx.faceK));
    }
    function skull(ctx, C, R) {
      const g = gpu; g.sk.use().u('uModel', ctx.model).u('uViewProj', ctx.vp).u('uC', C).u('uRad', [R[0] * 0.965, R[1] * 0.965, R[2] * 0.965]).u('uSeat', SEAT);
      gl.bindVertexArray(g.skull.vao); gl.drawElements(gl.TRIANGLES, g.skull.n, gl.UNSIGNED_SHORT, 0);
    }
    function draw(ctx, gain) {
      try {
        const s = move.state(); solid(G, gpu.p, gpu.parts, ctx, s, gain, shown, made.gear.ready()); if (made.gear.ready()) made.gear.draw(ctx, s, gain, shown);
        bolts(G, ctx, s, 20, gain, shown);
      } catch (e) { fail(e); }
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    }
    return { load, step, skull, draw, sort: (B) => (cut = sort(B)), cut: () => cut, stats: () => ({ shown, off, ready: !!gpu, gear: !!made && made.gear.ready(), ...move.state() }) };
  }
  /** Classic's own: Core's brain on Classic's head. It lies in front of the head of points; draw() leaves the state as those points need it */
  function light(G, base) {
    if (root.RVMaskParts && root.RVMaskParts.brain === false) return null;
    const gl = G.gl, move = clock(); let loading = null, gpu = null, off = false, data = null, up = 0, last = null;
    const fail = (e) => { off = true; if (typeof console !== 'undefined') console.warn('classic brain switched off: ' + String(e && e.message || e).slice(0, 160)); };
    const load = () => loading || (loading = open(base).then((s) => { data = s.parts; }).catch(fail));
    function draw(ctx) {
      if (off) return false; load(); if (!data && !gpu) return false;
      try {
        if (!gpu) { if (busy(gl)) return false; const p = program(G).solid; gpu = { p, parts: mesh(G, p, data) }; data = null; }
        const s = move.step(ctx.t, ctx.kicks, ctx.audio.bass, kindNow(), hypeNow()), dt = last === null ? 0 : clamp01(ctx.t - last); last = ctx.t; up = Math.min(1, up + dt / 0.9); const fade = ctx.fade * smooth(up); if (!(fade > 0.004)) return true;
        gl.depthRange(0, 0.2); solid(G, gpu.p, gpu.parts, ctx, s, ctx.gain, fade);
        bolts(G, ctx, s, 20, ctx.gain, fade); gl.depthRange(0, 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); return true;
      } catch (e) { fail(e); return false; }
    }
    return { load, draw, stats: () => ({ off, ready: !!gpu, shown: up, ...move.state() }) };
  }
  /** an even handful of the model's corners */
  function pick(v, n) {
    const all = v.length / 8, out = new Float32Array(Math.min(n, all) * 8), step = all / (out.length / 8);
    for (let i = 0; i < out.length / 8; i++) { const k = Math.min(all - 1, Math.floor((i + 0.5 * ((i * 0.618034) % 1)) * step)) * 8; for (let c = 0; c < 8; c++) out[i * 8 + c] = v[k + c]; }
    return out;
  }
  root.VTMaskBrain = { on, light, program, pick, status: () => ({ ...said }), sort, shape, gearShape, seat, clock, TEETH };
  if (typeof module === 'object' && module && module.exports) module.exports = root.VTMaskBrain;
})(typeof window !== 'undefined' ? window : globalThis);
