// THE CENTRIFUGE round Reactive Core (Ryan, Dec 31: "a gradient of different particles or little orbs that rotate around on
// each axis. Almost like a centrifuge"). Four orbits, crossed, each with its own size, its own way and its own metal: gold, ruby glass,
// dark metal and embers. Round each lies a flat band of fine dust; in it run a few large orbs, and behind every one a tail of ever smaller ones.
// They pass behind the head and in front of it. None lies across his face: the two that cross stand off to one side each, and every
// path bends down out of the way of his mouth as it opens. A body never changes its size to make room.
//   bodies() -> [{ axis, lead, back, size, mat, ... }]   what flies, the same in every session
//   motion() -> { step(dt, audio, hits), state(), place(body, lip) }   the movement alone (no graphics; tests)
//   on(G) -> { program, step, lamps, draw }   used by mask/mask-v9.js
// Everything moves by the time that really passed (dt), never by the song's clock: a seek cannot make it jump.
// Sizes are head units (1 = the distance between the eyes), round the middle of the skull, y up, z to the camera.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
  // r: radius; near: where its near side lies in the picture (degrees, 0 = right, 90 = up); open: how round it looks (0 a line, 1 a circle);
  // off: how far the whole orbit is moved that way; w: turns a second at a song's pace, and direction; nod: how far the axis itself sways; mat: its metal
  const AXES = [
    { r: 1.71, near: 224, open: 0.46, off: 0.35, w: 0.235, nod: 0.050, first: 0.10, mat: 0 },     // gold: from high on his left down under the chin
    { r: 1.55, near: -46, open: 0.52, off: 0.45, w: -0.262, nod: 0.055, first: 0.42, mat: 1 },    // ruby: crosses it, the other way round
    { r: 1.36, near: 264, open: 0.25, off: 1.50, w: 0.290, nod: 0.050, first: 0.20, mat: 2 },     // dark metal: a flat ring under the chin
    { r: 1.31, near: 77, open: 0.30, off: 1.09, w: -0.285, nod: 0.050, first: 0.60, mat: 3 },     // embers: a crown above the open brain
  ];
  const LEADS = 3, TAIL = 78, MID = 19, DUST = 980, OWN = 0.84;      // large orbs per axis; bodies per large orb; free dust per axis (its `back` is 1 .. 2: it fills the whole circle); how much of an orbit is its own metal
  const ROOM = 0.21;      // from his lower lip to the middle of a path under it: half the largest orb, its nearness, and air
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  let list = null;
  function bodies() {
    if (list) return list; list = [];
    AXES.forEach((_, axis) => { for (let lead = 0; lead < LEADS; lead++) for (let k = 0; k < TAIL; k++) {
      const n = axis * 1000 + lead * 200 + k, a = rnd(n), b = rnd(n + 0.37), c = rnd(n + 0.71), back = k === 0 ? 0 : k < MID ? 0.035 + (k + 0.9 * a) / 24 : Math.pow(a, 0.85) * 0.98 + 0.02;
      // the leader, a swarm that shrinks behind it, then grains and dust
      const size = k === 0 ? [0.102, 0.076, 0.060][lead] : k < MID ? 0.040 * Math.pow(1 - back, 1.6) * (0.55 + 0.75 * b) + 0.0125 : 0.0115 * (1 - 0.62 * back) * (0.35 + 0.65 * b * b);
      const mat = k === 0 || c * 7.3 % 1 < OWN ? AXES[axis].mat : (AXES[axis].mat + 1 + (b < 0.5 ? 0 : 1)) % 4;
      list.push({ axis, lead, back, size, mat, side: k === 0 ? 0 : (c - 0.5) * 2, out: k === 0 ? 0 : (rnd(n + 0.93) - 0.5) * 2, light: 0.7 + 0.6 * a });
    }
    // the band: flat, thickest on its own line
    for (let k = 0; k < DUST; k++) { const n = 9000 + axis * 1000 + k, a = rnd(n), b = rnd(n + 0.37), c = rnd(n + 0.71), out = a + b - 1; list.push({ axis, lead: k % LEADS, back: 1.001 + 0.998 * c, size: 0.0056 + 0.0080 * Math.pow(rnd(n + 0.93), 4), mat: rnd(n + 0.17) < OWN ? AXES[axis].mat : 0, side: (rnd(n + 0.55) - 0.5) * 0.35, out, light: 1.10 + 1.0 * a }); } });
    return list;
  }

  /** how far a place gives way downward: soft, so that the path has no corner; nothing above the mouth, beside the head or behind it gives way */
  function bend(q, lip) { const t = q[1] - lip.y; return 0.5 * (t + Math.sqrt(t * t + 0.012)) * smooth((1.05 - Math.abs(q[0] - lip.x)) / 0.55) * smooth((q[2] - 0.15) / 0.45) * smooth((-0.15 - q[1]) / 0.45); }

  /** how much of a push outward a ring takes sideways when only `cap` of it fits into the picture: all of a small one, never more than cap */
  const fit = (sling, cap) => (!(cap < 9) || sling <= 0 ? sling : sling * cap / Math.sqrt(sling * sling + cap * cap + 1e-9));
  const RUSH = 0.072;      // a drop takes hold in two soft steps of this many seconds: it starts with the burst of his face and is all there after about a quarter of a second

  /** the movement: how fast it spins (it has weight), how far it is flung, how long its streaks are, where each axis has got to */
  function motion() {
    const s = { spin: 0.26, cruise: 0.26, sling: 0, streak: 0, rush: 0, fling: 0, tail: 0, turn: AXES.map((a) => a.first), sway: 0, beat: 0, cap: AXES.map(() => 9) }; let r1 = 0, f1 = 0;
    function step(dt, audio, hits) {
      dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0; const A = audio || {}, level = clamp01(A.level || 0), bass = clamp01(A.bass || 0);
      let hurl = 0, out = 0; for (const h of hits || []) if (h && h[0] >= 0 && h[0] < 5) { hurl = Math.max(hurl, clamp01(h[1]) * Math.exp(-h[0] * 1.1)); out = Math.max(out, clamp01(h[1]) * Math.exp(-h[0] * 2.4)); }      // a drop: round and outward, together with his face
      const play = smooth((level - 0.16) / 0.26), want = 0.26 + 0.66 * play + 0.32 * level * play + 0.12 * bass * play; s.beat += (clamp01(A.beat || 0) - s.beat) * (1 - Math.exp(-dt * 18));
      for (let left = dt; left > 1e-6;) {
        const d = Math.min(left, 1 / 120); left -= d; s.cruise += (want - s.cruise) * (1 - Math.exp(-d / (want > s.cruise ? 0.40 : 1.3)));
        const a = 1 - Math.exp(-d / RUSH); r1 += (hurl - r1) * a; s.rush += (r1 - s.rush) * a; f1 += (out - f1) * a; s.fling += (f1 - s.fling) * a;      // (speed, width and streaks all grow from these two, so none of them can jump)
        s.spin = s.cruise + 3.0 * s.rush; s.sling = 0.13 * clamp01((s.cruise - 0.5) / 1.2) + 0.36 * s.fling; s.streak = clamp01(0.15 * smooth((s.cruise - 0.5) / 0.7) + 0.95 * s.rush);
        for (let i = 0; i < AXES.length; i++) s.turn[i] = (s.turn[i] + d * s.spin * AXES[i].w + 1) % 1; s.tail += (smooth((s.spin - 0.35) / 1.6) - s.tail) * (1 - Math.exp(-d / 0.30)); s.sway = (s.sway + d * (0.10 + 0.10 * s.spin)) % (TAU * 8);
      }
      return s;
    }
    /** the plane of an axis now: two directions in it (v is its near side), the one across it, its middle */
    function plane(i) {
      const a = AXES[i], at = a.near * Math.PI / 180 + 1.3 * a.nod * Math.sin(s.sway * 0.75 + i * 1.3), X = Math.cos(at), Y = Math.sin(at), o = a.open + a.nod * Math.sin(s.sway + i * 2.1), z = Math.sqrt(1 - o * o);
      return { u: [-Y, X, 0], v: [X * o, Y * o, z], n: [X * z, Y * z, -o], c: [X * a.off, Y * a.off, 0], r: a.r };
    }
    const long = () => 0.17 + 0.13 * s.tail;      // how much of the circle a tail takes: faster = longer
    /** lip: { x, y } the lowest place of his mouth, with some room, in the same measure: a path in front of him bends down under it */
    function place(b, lip) {
      const p = plane(b.axis), a = AXES[b.axis], dir = Math.sign(a.w), free = b.back > 1, k = free ? 0.6 : b.back, th = TAU * (s.turn[b.axis] + b.lead / LEADS + (free ? 0 : b.lead * 0.03) - dir * (free ? (b.back - 1) / LEADS : b.back * long()));
      const wide = (free ? 0.085 : 0.045 + 0.050 * b.back) * (1 + 1.6 * s.sling), roll = free ? 0 : TAU * 5 * s.turn[b.axis] + 9 * b.back, cr = Math.cos(roll), sr = Math.sin(roll), far = 0.55 + 0.75 * k, band = (b.out * cr - b.side * sr) * wide, r = [fit(s.sling, s.cap[b.axis]), s.sling, s.sling].map((x) => p.r * (1 + x * far) + band), e = (b.side * cr + b.out * sr) * wide, c = Math.cos(th), d = Math.sin(th);
      const q = [0, 1, 2].map((i) => p.c[i] + (p.u[i] * c + p.v[i] * d) * r[i] + p.n[i] * e); if (lip) q[1] -= bend(q, lip) * (b.size < 0.014 ? 1 - 0.45 * Math.abs(b.out) : 1); return q;
    }
    return { step, place, plane, long, state: () => s };
  }

  /** how far each ring may still open sideways before it touches the side of the picture (0: it is there already). C, sc: the middle of the skull and the size of a head unit; vp: the camera */
  function room(move, C, sc, vp) {
    const s = move.state(), at = (r, x, y, z) => vp[r] * x + vp[4 + r] * y + vp[8 + r] * z + vp[12 + r];
    return AXES.map((_, i) => {
      const p = move.plane(i); let cap = 9;
      for (let k = 0; k < 32; k++) {
        const c = Math.cos(k / 32 * TAU), d = Math.sin(k / 32 * TAU), e = [0, 1, 2].map((j) => (p.u[j] * c + p.v[j] * d) * p.r), far = 1 + s.sling * 1.3, x = C[0] + (p.c[0] + e[0]) * sc, y = C[1] + (p.c[1] + e[1] * far) * sc, z = C[2] + (p.c[2] + e[2] * far) * sc;
        const w = at(3, x, y, z), grow = vp[0] * e[0] * 1.3 * sc, side = Math.sign(grow); if (w > 0 && Math.abs(grow) > 0.05 * Math.abs(vp[0] * sc)) cap = Math.min(cap, (0.965 * w - side * at(0, x, y, z) - 0.15 * Math.abs(vp[0]) * sc) / Math.abs(grow));
      }
      return Math.max(0, cap);
    });
  }

  const N = AXES.length, VS = `#version 300 es
  precision highp float; in vec2 aQuad; in vec4 aWho, aHow; uniform mat4 uViewProj; uniform vec3 uU[${N}], uV[${N}], uN[${N}], uO[${N}], uC; uniform vec4 uAx[${N}]; uniform vec2 uLip; uniform vec3 uKeep[4], uRight, uUp;
  uniform float uScale, uSling, uLong, uStreak, uK, uAsp, uPix, uPass; out vec2 vQ; out vec4 vM; out vec3 vW; flat out vec3 vAx;
  // aWho: axis, place of its leader, how far behind it, light; aHow: size, metal, across, outward. uAx: turn, radius, how far it is pushed out sideways, direction
  vec3 at(float back, float side, float outw) {
    int i = int(aWho.x + 0.5); bool free = aWho.z > 1.0; float k = free ? 0.6 : aWho.z, th = 6.2831853 * (uAx[i].x + aWho.y - uAx[i].w * (free ? (back - 1.0) / 3.0 : back * uLong)), wide = (free ? 0.085 : 0.045 + 0.050 * aWho.z) * (1.0 + 1.6 * uSling), roll = free ? 0.0 : 31.415927 * uAx[i].x + 9.0 * aWho.z;      // (a tail turns round its own path as well)
    float sr = sin(roll), cr = cos(roll); vec2 q = vec2(side * cr + outw * sr, outw * cr - side * sr); side = q.x; vec3 r = uAx[i].y * (1.0 + vec3(uAx[i].z, uSling, uSling) * (0.55 + 0.75 * k)) + q.y * wide;
    vec3 h = uO[i] + (uU[i] * cos(th) + uV[i] * sin(th)) * r + uN[i] * side * wide; float t = h.y - uLip.y;      // (the same bend as in place(); the dust keeps some of its spread, or it would lie in a line)
    h.y -= (aHow.x < 0.014 ? 1.0 - 0.45 * abs(aHow.w) : 1.0) * 0.5 * (t + sqrt(t * t + 0.012)) * smoothstep(0.0, 1.0, (1.05 - abs(h.x - uLip.x)) / 0.55) * smoothstep(0.0, 1.0, (h.z - 0.15) / 0.45) * smoothstep(0.0, 1.0, (-0.15 - h.y) / 0.45);
    return uC + uScale * h;
  }
  void main() {
    vec3 w = at(aWho.z, aHow.z, aHow.w), w2 = at(aWho.z + 0.02, aHow.z, aHow.w), d = w - w2; float front = clamp((w.z - uC.z) / (1.5 * uScale) * 0.5 + 0.5, 0.0, 1.0);
    vec4 c = uViewProj * vec4(w, 1.0); vec2 p = c.xy / c.w * vec2(uAsp, 1.0); float keep = 1.0;
    for (int i = 0; i < 3; i++) keep *= smoothstep(0.80, 1.30, length((p - uKeep[i].xy) * vec2(1.0, 1.5)) / uKeep[i].z);      // his eyes and mouth stay free
    keep *= smoothstep(0.70, 1.00, length((p - uKeep[3].xy) * vec2(1.15, 1.10)) / uKeep[3].z);      // and the middle of the face
    keep = aHow.x < 0.014 ? mix(1.0, keep, smoothstep(0.42, 0.56, front)) : 1.0;      // (dust alone fades there; what is behind him cannot be in the way)
    float size = aHow.x * uScale * uK * mix(0.74, 1.14, front), px = size * uPix / c.w;      // half its width in dots of the picture
    float dim = min(1.0, px / 0.85); size *= max(1.0, 0.85 / max(px, 1e-4)); dim *= dim;      // never smaller than a dot: it gets fainter instead, and does not flicker
    // the small ones draw out into streaks as it spins up
    vec3 along = d - dot(d, normalize(cross(uRight, uUp))) * normalize(cross(uRight, uUp)); float dl = length(along), run = (1.0 + (aHow.x < 0.02 ? 4.6 : 0.0) * uStreak) * smoothstep(0.0, 1e-4, dl); run = max(run, 1.0);
    vec3 X = run > 1.001 ? along / dl : uRight, Y = run > 1.001 ? normalize(cross(normalize(cross(uRight, uUp)), X)) : uUp;
    float drawn = smoothstep(1.0, 3.4, run); w += (X * aQuad.x * run + Y * aQuad.y * (1.0 - 0.42 * drawn)) * size * 1.12; px = mix(px, min(px, 1.25), drawn);      // (a streak is light, not a stretched ball)
    bool other = (uPass < 0.5) != (front < 0.5);
    float tip = 31.415927 * uAx[int(aWho.x + 0.5)].x + aWho.y * 40.0; vAx = normalize(vec3(0.75 * sin(tip), 1.0, 0.45 * cos(tip)));      // each one tumbles
    vQ = aQuad * 1.12; vM = vec4(aHow.y, aWho.w * dim * mix(0.42, 1.0, front) * keep * uK / sqrt(run), px, front); vW = w; gl_Position = other || vM.y < 0.004 ? vec4(9.0, 9.0, 9.0, 1.0) : uViewProj * vec4(w, 1.0);
  }`;
  const FS = `#version 300 es
  precision highp float; in vec2 vQ; in vec4 vM; in vec3 vW; flat in vec3 vAx; uniform vec3 uRight, uUp, uCam, uC; uniform float uGain, uHeat; uniform vec3 uKeep[4]; out vec4 o;
  const vec3 KEY = vec3(-0.420, 0.600, 0.681), WARM = vec3(0.905, 0.050, 0.420);
  float room(vec3 r) { return 0.04 + 0.16 * smoothstep(-0.3, 1.0, r.y) + 1.5 * smoothstep(0.80, 0.93, dot(r, KEY)) + 0.7 * smoothstep(0.90, 0.98, dot(r, WARM)) + 0.10 * smoothstep(0.10, 0.0, abs(r.y + 0.12)); }
  void main() {
    float r2 = dot(vQ, vQ), px = max(vM.z, 0.85), r = sqrt(r2), cover = clamp((1.0 - r) * px + 0.5, 0.0, 1.0); if (cover <= 0.0) discard;
    float z = sqrt(max(0.0, 1.0 - min(r2, 1.0))); vec3 F = normalize(cross(uRight, uUp)), n = normalize(uRight * vQ.x + uUp * vQ.y + F * z), v = normalize(uCam - vW), h = normalize(v + KEY), R = reflect(-v, n);
    float nl = dot(n, KEY), d = clamp(nl, 0.0, 1.0), nv = clamp(dot(n, v), 0.0, 1.0), fr = pow(1.0 - nv, 4.0), hot = pow(clamp(dot(n, h), 0.0, 1.0), 180.0), e = room(R);
    // the light of his own face on the side that looks at it
    vec3 inw = normalize(uC - vW); float mine = pow(clamp(dot(n, inw), 0.0, 1.0), 2.0) * (0.25 + 0.75 * smoothstep(0.2, 0.9, dot(R, inw)));
    // gold: polished, in a room with four lamps; one thin uneven seam, hot
    float hz = (R.y + 0.10) / 0.20, far1 = smoothstep(0.80, 0.95, r) * smoothstep(1.0, 0.95, r), env = (0.012 + 0.13 * smoothstep(-0.05, 0.9, R.y) + 1.5 * smoothstep(0.78, 0.93, dot(R, KEY)) + 0.75 * smoothstep(0.88, 0.97, dot(R, WARM)) + 0.42 * smoothstep(0.70, 0.98, dot(R, vec3(0.35, -0.72, 0.60))) + 0.20 * smoothstep(0.86, 0.97, dot(R, vec3(-0.80, -0.15, 0.58)))) * (1.0 - 0.80 * exp(-hz * hz)) * (1.0 - 0.55 * far1);
    float wob = sin(dot(n, vec3(9.0, 4.0, 7.0)) + vAx.x * 5.0) * 0.5 + sin(dot(n, vec3(-15.0, 11.0, 6.0)) + vAx.z * 9.0) * 0.3, sd = abs(dot(n, vAx) + 0.045 * wob), line = smoothstep(5.0, 11.0, px), seam = smoothstep(0.042 + 0.030 * wob, 0.012, sd) * line, under = smoothstep(0.10, -0.85, R.y);
    vec3 gold = mix(vec3(1.0, 0.255, 0.024), vec3(1.0, 0.45, 0.085), smoothstep(0.03, 0.55, env)) * (0.050 + 0.16 * d * d + 1.15 * env) + vec3(1.0, 0.72, 0.30) * 0.5 * smoothstep(0.80, 0.93, dot(R, KEY)) + vec3(1.0, 0.30, 0.030) * 0.75 * mine + vec3(1.0, 0.40, 0.07) * 0.22 * fr; gold = mix(gold * (1.0 - 0.55 * smoothstep(0.13, 0.04, sd) * line), vec3(1.0, 0.30, 0.045) * (1.6 + 2.2 * uHeat) * (0.35 + 0.65 * nv), seam);
    // glass: the light goes through it and gathers on the far side
    vec2 far = vQ + 0.50 * normalize(vec2(dot(KEY, uRight), dot(KEY, uUp)) + 1e-4); float pool = exp(-dot(far, far) * 5.0), ring = smoothstep(0.62, 0.86, r) * smoothstep(1.02, 0.90, r); vec3 ruby = vec3(0.012, 0.0002, 0.0006) + vec3(1.0, 0.060, 0.022) * pool * (0.62 + 0.5 * uHeat) + vec3(1.0, 0.32, 0.12) * pool * pool * pool * 0.55 + vec3(0.30, 0.004, 0.010) * ring * 0.45 + vec3(1.0, 0.62, 0.50) * (0.55 * e * (0.06 + 0.94 * fr) + 0.05 * fr);      // cut glass: dark towards the light, lit through at the far side
    vec3 dark = vec3(0.30, 0.235, 0.21) * (0.008 + 0.10 * d * d + 0.90 * e * (1.0 - 0.7 * exp(-hz * hz))) + vec3(1.0, 0.30, 0.06) * (0.20 * under * under + pow(1.0 - nv, 2.0) * 0.20 * smoothstep(-0.2, 0.6, dot(n, WARM)));
    // an ember: a black crust that has cracked, the fire inside breathes with the music
    vec3 cp = n * 3.1 + vAx * 4.0; float ck = min(abs(sin(cp.x + 1.3 * sin(cp.y * 1.7)) + 0.6 * sin(cp.z * 2.3)), abs(sin(cp.y * 1.4 + 1.1 * sin(cp.z * 1.9)) + 0.5 * sin(cp.x * 2.7))), hotk = exp(-ck * 5.5); vec3 coal = vec3(0.055, 0.030, 0.024) * (0.1 + d) + vec3(1.0, 0.75, 0.6) * 0.05 * e + vec3(1.0, 0.17, 0.018) * hotk * (0.85 + 1.5 * uHeat) + vec3(1.0, 0.60, 0.20) * pow(hotk, 5.0) * (0.7 + 1.2 * uHeat);
    vec3 copper = mix(vec3(1.0, 0.095, 0.010), vec3(1.0, 0.29, 0.060), smoothstep(0.03, 0.50, env)) * (0.115 + 0.42 * d * d + 1.30 * env) + vec3(1.0, 0.60, 0.34) * 0.45 * smoothstep(0.80, 0.93, dot(R, KEY)) + vec3(1.0, 0.13, 0.012) * 0.55 * fr; copper *= 1.0 - 0.60 * smoothstep(0.17, 0.05, sd) * line;
    copper = mix(copper, vec3(1.0, 0.21, 0.022) * (1.3 + 1.9 * uHeat) * (0.35 + 0.65 * nv), smoothstep(0.075 + 0.040 * wob, 0.030, sd) * smoothstep(3.5, 7.0, px));      // (the small ones are polished copper round a hot seam: a sharp edge and a sharp light, like the others)
    float crust = smoothstep(9.0, 16.0, px); coal = mix(copper, coal, crust);
    dark += vec3(0.42, 0.155, 0.040) * mine * 0.8; dark += vec3(0.040, 0.034, 0.032) * (1.0 - line); ruby += vec3(1.0, 0.070, 0.016) * mine * 0.10;
    vec3 big = (vM.x < 0.5 ? gold : vM.x < 1.5 ? ruby : vM.x < 2.5 ? dark : coal) + vec3(1.0, 0.90, 0.76) * hot * (vM.x < 0.5 ? 2.6 : vM.x < 2.5 ? 3.2 : mix(2.2, 0.35, crust));
    vec3 grain = vM.x < 0.5 ? vec3(1.75, 0.80, 0.170) : vM.x < 1.5 ? vec3(1.35, 0.060, 0.034) : vM.x < 2.5 ? vec3(0.78, 0.66, 0.60) : vec3(1.35, 0.235, 0.026);      // too small for a surface: its mean light
    vec3 c = mix(grain * (1.25 + 0.8 * uHeat) * exp(-r2 * 1.8), big, smoothstep(1.3, 3.2, px)); float a = cover * min(1.0, vM.y * 1.8 / mix(0.42, 1.0, vM.w)), solid = smoothstep(1.3, 3.0, px);
    o = vec4(c * vM.y * cover * uGain, a * solid);      // large ones cover what is behind them, dust only adds its light
  }`;

  /** where his eyes, his mouth and the middle of his face are in the picture (x times the picture's shape, y, radius) x 4: the orbits step back there */
  function zones(core, model, vp, shape) {
    const at = (p) => { const w = [0, 1, 2].map((i) => model[i] * p[0] + model[4 + i] * p[1] + model[8 + i] * p[2] + model[12 + i]), c = [0, 1, 3].map((r) => vp[r] * w[0] + vp[4 + r] * w[1] + vp[8 + r] * w[2] + vp[12 + r]); return [c[0] / c[2] * shape, c[1] / c[2]]; };
    const m = core.mouth.ring, a = at(core.eyes[0].c), b = at(core.eyes[1].c), c = [0, 0]; let lo = 9, hi = -9, le = 9, ri = -9; for (let k = 0; k < m.length; k += 6) { const q = at([m[k], m[k + 1], m[k + 2]]); le = Math.min(le, q[0]); ri = Math.max(ri, q[0]); lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); } c[0] = (le + ri) / 2; c[1] = (lo + hi) / 2; const d = Math.max(0.02, Math.hypot(a[0] - b[0], a[1] - b[1]), Math.abs((a[1] + b[1]) / 2 - c[1]) * 0.7);
    return Float32Array.of(a[0], a[1], d * 0.36, b[0], b[1], d * 0.36, c[0], c[1], Math.max(d * 0.46, (Math.hypot((ri - le) / 2, (hi - lo) / 2 * 1.1) + d * 0.05) / 0.8, ((hi - lo) / 2 + d * 0.10) * 1.5 / 0.8),      // (an open mouth needs more room)
      ((a[0] + b[0]) / 2 + c[0]) / 2, ((a[1] + b[1]) / 2 + c[1]) / 2, d * 0.92);
  }
  /** the lowest place of his mouth now, from the middle of the skull C, in head units, with room for the largest orb */
  function under(core, m, C, sc) {
    const r = core.mouth.ring; let x = 0, y = 9; for (let k = 0; k < r.length; k += 3) { x += (m[0] * r[k] + m[4] * r[k + 1] + m[8] * r[k + 2] + m[12]) * 3 / r.length; y = Math.min(y, m[1] * r[k] + m[5] * r[k + 1] + m[9] * r[k + 2] + m[13]); }
    return { x: (x - C[0]) / sc, y: (y - C[1]) / sc - ROOM };
  }
  /** the middle of the skull: what the orbits turn round */
  const middle = (m) => [0, 1, 2].map((i) => m[4 + i] * 0.12 - m[8 + i] * 0.80 + m[12 + i]);

  /** quiet: the calmer form for Classic (RVMaskParts.classicOrbits = true, off by itself): the halo and the crown's orbit alone, slower and dimmer */
  function on(G, { quiet = false } = {}) {
    const gl = G.gl, move = motion(); let p = null, vao = null, n = 0, off = false, leads = null, lip0 = null; const sets = {};
    for (const k of ['uU', 'uV', 'uN', 'uO']) sets[k] = new Float32Array(N * 3); sets.uAx = new Float32Array(N * 4);
    const program = () => p || (p = G.program(VS, FS));
    function build() {
      const all = bodies().filter((b) => !quiet || b.axis >= 2 && (b.back <= 1 || b.light < 0.95)).sort((a, b) => a.size - b.size), who = new Float32Array(all.length * 8); n = all.length;      // the large ones last: they lie over their own dust
      all.forEach((b, i) => who.set([b.axis, b.lead / LEADS + (b.back > 1 ? 0 : b.lead * 0.03), b.back, b.light, b.size, b.mat, b.side, b.out], i * 8));
      vao = gl.createVertexArray(); gl.bindVertexArray(vao); G.attrib(p, 'aQuad', G.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), 2); const w = G.buffer(who);
      G.attrib(p, 'aWho', w, 4, { stride: 32, offset: 0 }); G.attrib(p, 'aHow', w, 4, { stride: 32, offset: 16 });
      for (const name of ['aWho', 'aHow']) { const at = p.a(name); if (at >= 0) gl.vertexAttribDivisor(at, 1); } gl.bindVertexArray(null);
    }
    /** where the largest orbs are now, for their light on his face: [x, y, z in the picture's space, strength] x 4, the nearest ones */
    function lamps(C, sc, k, lip) {
      const out = new Float32Array(16), near = (leads || (leads = bodies().filter((b) => b.back === 0 && (!quiet || b.axis >= 2)))).map((b) => { const q = move.place(b, lip || lip0); return [q, b]; }).filter(([q]) => q[2] > 0.2).sort((a, b) => b[0][2] - a[0][2]).slice(0, 4);
      near.forEach(([q, b], i) => out.set([C[0] + q[0] * sc, C[1] + q[1] * sc, C[2] + q[2] * sc, k * [1, 0.55, 0.12, 0.9][b.mat] * smooth((q[2] - 0.2) / 0.5) * b.size / 0.088], i * 4)); return out;
    }
    /** ctx: the frame's own; C: the middle of the skull; k: 0 .. 1 there; pass 0 behind the head, 1 in front */
    function draw(ctx, { k, gain, C = middle(ctx.model), keep = zones(ctx.core, ctx.model, ctx.vp, G.W / G.H) }) {
      if (off || !(k > 0.003)) return;
      try {
        program(); if (!vao) build(); const s = move.state(), vp = ctx.vp, cam = ctx.cam, late = 0.5 * (1 - k); s.cap = room(move, C, ctx.sc, vp);
        AXES.forEach((a, i) => { const q = move.plane(i); sets.uU.set(q.u, i * 3); sets.uV.set(q.v, i * 3); sets.uN.set(q.n, i * 3); sets.uO.set(q.c, i * 3); sets.uAx.set([s.turn[i], q.r, fit(s.sling, s.cap[i]) + late, Math.sign(a.w)], i * 4); }); lip0 = under(ctx.core, ctx.model, C, ctx.sc);
        const f = [cam[0] - C[0], cam[1] - C[1], cam[2] - C[2]], l = Math.hypot(...f) || 1, F = f.map((x) => x / l), rl = Math.hypot(F[2], F[0]) || 1, X = [F[2] / rl, 0, -F[0] / rl], Y = [F[1] * X[2], F[2] * X[0] - F[0] * X[2], -F[1] * X[0]];
        gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.bindVertexArray(vao);
        p.use().u('uViewProj', vp).u('uC', C).u('uCam', cam).u('uRight', X).u('uUp', Y).u('uScale', ctx.sc).u('uSling', s.sling + late).u('uLong', move.long()).u('uStreak', s.streak).u('uK', k).u('uAsp', G.W / G.H).u('uPix', Math.hypot(vp[1], vp[5], vp[9]) * G.H / 2).u('uGain', gain * (quiet ? 0.62 : 1)).u('uHeat', clamp01(0.25 * s.spin + 0.5 * s.beat));
        for (const u of ['uU', 'uV', 'uN', 'uO']) p.uv(u, 3, sets[u]); p.u('uLip', [lip0.x, lip0.y]).uv('uAx', 4, sets.uAx).uv('uKeep', 3, keep);
        for (const pass of [0, 1]) { p.u('uPass', pass); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
      } catch (e) { off = true; if (typeof console !== 'undefined') console.warn('the orbits are switched off: ' + String(e && e.message || e).slice(0, 160)); }
      gl.bindVertexArray(null); gl.blendFunc(gl.ONE, gl.ONE);
    }
    return { program, step: quiet ? (dt, audio, hits) => move.step(dt * 0.6, audio, hits) : move.step, state: move.state, lamps, draw };
  }
  root.VTMaskOrbits = { on, bodies, motion, room, fit, zones, middle, under, bend, ROOM, AXES };
  if (typeof module === 'object' && module && module.exports) module.exports = root.VTMaskOrbits;
})(typeof window !== 'undefined' ? window : globalThis);
