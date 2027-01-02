// THE OPEN SKULL (Ryan, Dec 31: "it doesn't look like his brain ... a misplaced object slammed on top of his head").
// The head's own outline runs on over the top; an opening is broken into it and the brain lies inside. This file knows the
// shapes only: where the skull ends, its thick edge, the clamps on it, and the nerves that run from the brain into the face.
//   seat(x, y, z)         a place in the round space of the skull (its surface is at 1; x across, y up the tilted axis, z front) -> the head
//   polar(X, Y, Z)        a place on the head -> [how far out, angle from the crown, angle round it (0 = brows)]
//   edge(ph)              the angle from the crown at which the skull is broken off
//   above(X, Y, Z)        > 0: this place of the head lies in the opening
//   build(rest)           { rim, clamps, nerves } for a face mesh at rest: the edge meets HIS forehead, not a standard one
//   VEIN                  the nerves' last stretch, under the skin of the face (mask-looks.js holds the same words)
//   GLSL                  the same edge for the shaders: float crownCut(vec3 rest), above 0 in the opening
// Sizes are head units: 1 = the distance between the eyes, y up, z to the camera.
(function (root) {
  'use strict';
  const C = [0, 0.12, -0.92], R = [1.0835, 1.3987, 1.2411], TILT = 13 * Math.PI / 180, CT = Math.cos(TILT), ST = Math.sin(TILT), TAU = Math.PI * 2;
  const tri = (x) => { x -= Math.floor(x); return 1 - Math.abs(2 * x - 1); }, clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
  const seat = (x, y, z) => [C[0] + R[0] * x, C[1] + R[1] * (y * CT - z * ST), C[2] + R[2] * (y * ST + z * CT)];
  const unit = (th, ph, r) => { const s = Math.sin(th) * r; return [s * Math.sin(ph), Math.cos(th) * r, s * Math.cos(ph)]; };
  function polar(X, Y, Z) {
    const x = (X - C[0]) / R[0], b = (Y - C[1]) / R[1], c = (Z - C[2]) / R[2], y = b * CT + c * ST, z = c * CT - b * ST, r = Math.hypot(x, y, z) || 1e-9;
    return [r, Math.acos(Math.max(-1, Math.min(1, y / r))), Math.atan2(x, z)];
  }
  // a cut that broke: long flat runs and a few sharp corners. Every number of turns is whole, so it closes on itself
  const line = (ph) => 0.030 * Math.cos(ph) + 0.036 * Math.sin(2 * ph + 0.6) + 0.022 * Math.sin(3 * ph + 2.1);      // its slow run up and down: what is let into the edge (Core's ring) goes with it
  const edge = (ph) => { const t = ph / TAU; return 0.800 + line(ph) + 0.050 * (tri(t * 5 + 0.13) - 0.5) + 0.034 * (tri(t * 11 + 0.47) - 0.5) + 0.014 * (tri(t * 26 + 0.2) - 0.5); };
  /** at the front, where one looks at it, the broken edge is cut back further: one sees how thick his skull is */
  const front = (ph) => 0.062 * smooth((Math.cos(ph) - 0.30) / 0.65);
  const above = (X, Y, Z) => { const p = polar(X, Y, Z); return edge(p[2]) + front(p[2]) - p[1]; };
  const GLSL = `
  float crownTri(float x) { return 1.0 - abs(2.0 * fract(x) - 1.0); }
  float crownEdge(float ph) { float t = ph / 6.2831853; return 0.800 + 0.030 * cos(ph) + 0.036 * sin(2.0 * ph + 0.6) + 0.022 * sin(3.0 * ph + 2.1) + 0.050 * (crownTri(t * 5.0 + 0.13) - 0.5) + 0.034 * (crownTri(t * 11.0 + 0.47) - 0.5) + 0.014 * (crownTri(t * 26.0 + 0.2) - 0.5); }
  vec3 crownPolar(vec3 h) { vec3 u = (h - vec3(0.0, 0.12, -0.92)) / vec3(1.0835, 1.3987, 1.2411); u = vec3(u.x, u.y * 0.9743701 + u.z * 0.2249511, u.z * 0.9743701 - u.y * 0.2249511); float r = max(length(u), 1e-6); return vec3(r, acos(clamp(u.y / r, -1.0, 1.0)), atan(u.x, u.z)); }
  float crownCut(vec3 h) { vec3 p = crownPolar(h); return p.y > 1.2 ? -1.0 : crownEdge(p.z) + 0.062 * smoothstep(0.30, 0.95, cos(p.z)) - p.y; }`;
  const VEIN = `
  // where the wires and nerves end on his brow and temples they go on as fine veins under the skin, and the same pulse runs on through them (js/v9/mask-crown.js NERVES): x the vein, y the pulse, z the shadow under the wire's last stretch
  vec3 crownVein(vec3 h, float time, float beat) {
    const vec4 way[6] = vec4[6](vec4(0.50, -0.34, 1.16, -0.60), vec4(0.56, 0.36, 1.14, 0.56), vec4(0.52, -0.85, 1.18, -0.99), vec4(0.54, 0.82, 1.18, 1.00), vec4(0.60, -1.30, 1.16, -1.42), vec4(0.58, 1.28, 1.16, 1.46));
    vec3 v = vec3(0.0); if (h.y < -0.95 || h.y > 1.0) return v; vec3 p = crownPolar(h); if (p.y < 0.9 || p.y > 2.5 || abs(p.z) < 0.2) return v; float si = max(sin(p.y), 0.5);
    for (int i = 0; i < 6; i++) {
      float id = float(i), s = (p.y - way[i].x) / (way[i].z - way[i].x); if (s < 0.55 || s > 2.6 || abs(p.z - way[i].w) > 0.9) continue;
      float ph = way[i].y + (way[i].w - way[i].y) * s + ((sin(s * 4.3 + id * 1.7) - sin(id * 1.7)) * 0.060 + (sin(s * 9.5 + id * 2.9) - sin(id * 2.9)) * 0.016) / si, d = abs(p.z - ph) * si;
      float d2 = abs(p.z - ph + (mod(id, 2.0) > 0.5 ? -0.40 : 0.40) * max(s - 1.12, 0.0) + 0.02 * sin(s * 13.0 + id)) * si, live = smoothstep(0.70, 0.95, s) * smoothstep(2.6, 1.3, s), w = 0.0080 * max(1.45 - 0.42 * s, 0.35);
      float line = max(smoothstep(w * 1.9, w * 0.4, d), 0.7 * smoothstep(w * 1.6, w * 0.3, d2) * step(1.12, s)), halo = exp(-min(d, s > 1.12 ? d2 * 1.3 : 9.0) * 26.0);
      float run = fract(s * 0.85 - time * (0.42 + 0.05 * mod(id, 3.0)) - id * 0.37), e = (run - 0.5) / 0.055, fire = exp(-e * e) * (0.55 + 0.9 * beat);
      float sh = (p.z - ph) * si - 0.010; v = max(v, vec3(live * vec2(line, fire * (line + 0.30 * halo)), exp(-sh * sh * 1500.0) * smoothstep(1.02, 0.80, s)));
    }
    return v;
  }`;

  /** how far out the brain's own crowns lie at an angle from the top (the baked model keeps to this; see masks/classic/brain/bake.py) */
  const brainR = (th) => 0.952 - 0.125 * Math.pow(Math.min(1.3, Math.max(0, th) / 0.95), 2.2);

  /** his forehead: how far out the face mesh lies, and which of its points is the nearest. Where there is no face it is the skull (1) */
  function skin(rest) {
    const near = Array.from({ length: 48 }, () => []), cell = (ph) => Math.floor(ph * 12) + 24;      // (sorted round the head, so that a question looks at a few points only)
    for (let i = 0; rest && i < rest.length / 3; i += rest.length > 9000 ? 3 : 1) { const p = polar(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]); if (p[1] < 1.75 && Math.abs(p[2]) < 1.8 && p[0] > 0.85) near[cell(p[2])].push([p[0], p[1], p[2], i]); }
    return (th, ph) => {
      let w = 0.003, s = 0.003, best = -1, d0 = 0.012;
      const reach = Math.ceil(0.15 / Math.sin(th) * 12), at = cell(ph);
      for (let c = Math.max(0, at - reach); c <= Math.min(47, at + reach); c++) for (const q of near[c]) { const a = q[1] - th; if (a > 0.15 || a < -0.15) continue; const b = Math.sin(th) * (q[2] - ph), d = a * a + b * b; if (d > 0.02) continue; const k = Math.exp(-d / 0.0016); w += k; s += k * q[0]; if (d < d0) { d0 = d; best = q[3]; } }
      return { r: Math.max(1, s / w), at: best };
    };
  }

  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const from = (p) => norm([(p[0] - C[0]) / R[0] / R[0], (p[1] - C[1]) / R[1] / R[1], (p[2] - C[2]) / R[2] / R[2]]);      // straight out of the skull

  // Every shape here is [place on the head, normal, two numbers for the material] per corner
  function sheet(rows, mats, closed) {
    const n = rows[0].length, v = new Float32Array(rows.length * n * 8), ix = [], N = rows.length * n, P = rows.flat(), nr = P.map(() => [0, 0, 0]);
    for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, a = k * n + i, b = (k + 1) * n + i, c = k * n + j, d = (k + 1) * n + j; ix.push(a, b, c, c, b, d); for (const t of [[a, b, c], [c, b, d]]) { const q = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])); for (const x of t) for (let m = 0; m < 3; m++) nr[x][m] += q[m]; } }
    const o = nr[0], f = o[0] * (P[0][0] - C[0]) + o[1] * (P[0][1] - C[1]) + o[2] * (P[0][2] - C[2]) < 0 ? -1 : 1;
    for (let i = 0; i < N; i++) { const q = norm(nr[i]); v.set([P[i][0], P[i][1], P[i][2], q[0] * f, q[1] * f, q[2] * f, mats[i][0], mats[i][1]], i * 8); }
    return { v, i: Uint16Array.from(ix) };
  }

  /** the shadow a wire throws on what lies under it (0 none .. 1), at an angle from the crown and round it: a little to the right, away from the light */
  const wig = (u, id, k = 0) => Math.sin(u * 4.3 + id * 1.7 + k) * 0.060 + Math.sin(u * 9.5 + id * 2.9 + k) * 0.016;
  function cast(th, ph) {
    let o = 0; NERVES.forEach(([t0, p0, t1, p1, wide], id) => {
      const s = (th - t0) / (t1 - t0); if (s < -0.12 || s > 0.8) return; const u = Math.max(0, s), si = Math.max(0.5, Math.sin(th)); let d = ph - (p0 + (p1 - p0) * u + (wig(u, id) - wig(0, id)) * Math.min(1, u * 5) / si); d -= TAU * Math.round(d / TAU);
      const x = (d * si - 0.010) / (wide * 2.1); o = Math.max(o, Math.exp(-x * x) * smooth((s + 0.12) / 0.14)); }); return o;
  }

  /** the edge: enamel chipped back (0 .. .2), a thread of gold (.2 .. .3), the broken bone (.3 .. 1: hard outside, a porous groove, hard inside), the inner wall down into the dark (1 .. 2) */
  function rim(on, N = 320) {
    const rows = Array.from({ length: 16 }, () => []), mats = [];
    const rough = (ph, k, s) => { let o = 0; const t = ph / TAU; for (const [f, a] of [[23, 1], [41, 0.7], [67, 0.5]]) o += a * (tri(t * f + k * 0.37 + 0.05 * Math.sin(ph * 3 + k)) - 0.5); return o * s; };
    for (let i = 0; i < N; i++) {
      const ph = i / N * TAU, e = edge(ph), chip = 0.044 + 0.036 * clamp01(tri(ph / TAU * 12 + 0.21) - 0.35) + rough(ph, 1, 0.012) + front(ph), s = on(e + chip * 0.6, ph > Math.PI ? ph - TAU : ph).r;
      const put = (k, th, r, l) => { const m = 1 + (s - 1) * (1 - smooth((l - 0.9) / 0.9)); rows[k].push(seat(...unit(th, ph, r * m))); };
      [[e + chip + 0.020, 0.997, 0], [e + chip + 0.007, 1.013 + 0.006 * smooth((s - 1) * 40), 0.05], [e + chip - 0.004, 1.013 + 0.006 * smooth((s - 1) * 40), 0.10], [e + chip - 0.010, 0.997, 0.19], [e + chip - 0.017, 0.991, 0.28], [e + chip * 0.76, 0.987 + rough(ph, 2, 0.006), 0.38], [e + chip * 0.62, 0.972 + rough(ph, 3, 0.007), 0.48], [e + chip * 0.40, 0.960 + rough(ph, 5, 0.009), 0.62], [e + chip * 0.24, 0.965 + rough(ph, 6, 0.006), 0.76], [e + 0.002 + rough(ph, 4, 0.008), 0.950, 0.88], [e - 0.004, 0.922, 1], [e + 0.010, 0.900, 1.12], [e + 0.06, 0.884, 1.3], [e + 0.17, 0.870, 1.55], [e + 0.34, 0.858, 1.8], [e + 0.56, 0.845, 2]].forEach(([th, r, l], k) => put(k, th, r, l));
    }
    [0, 0.05, 0.10, 0.19, 0.28, 0.38, 0.48, 0.62, 0.76, 0.88, 1, 1.12, 1.3, 1.55, 1.8, 2].forEach((l) => { for (let i = 0; i < N; i++) mats.push([l, l > 0.2 && l < 1.2 ? cast(polar(...rows[Math.floor(mats.length / N)][i])[1], i / N * TAU) : 0]); });      // the second number: the wires' shadow on it
    return sheet(rows, mats, true);
  }

  const join = (list) => { let n = 0, m = 0; for (const p of list) { n += p.v.length; m += p.i.length; } const v = new Float32Array(n), ix = new Uint16Array(m); n = m = 0; for (const p of list) { v.set(p.v, n); for (let k = 0; k < p.i.length; k++) ix[m + k] = p.i[k] + n / 8; n += p.v.length; m += p.i.length; } return { v, i: ix }; };
  /** a round bar along a line of places; width and the two material numbers per place */
  function tube(line, wide, mat, sides = 10) {
    const v = [], ix = []; let up = from(line[0]);
    line.forEach((p, k) => {
      const d = norm(sub(line[Math.min(line.length - 1, k + 1)], line[Math.max(0, k - 1)])), a = norm(cross(d, up)); up = cross(a, d);
      for (let s = 0; s < sides; s++) { const w = s / sides * TAU, n = mad([a[0] * Math.cos(w), a[1] * Math.cos(w), a[2] * Math.cos(w)], up, Math.sin(w)); v.push(...mad(p, n, wide(k)), ...n, ...mat(k)); if (k + 1 < line.length) { const q = (s + 1) % sides, o = k * sides; ix.push(o + s, o + sides + s, o + q, o + q, o + sides + s, o + sides + q); } }
    });
    return { v: Float32Array.from(v), i: Uint16Array.from(ix) };
  }
  function ball(c, r, mat, flat = 1) {
    const n = from(c), a = norm(cross(n, [0, 0.3, 1])), b = cross(n, a), v = [], ix = [], A = 10, H = 6;
    for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) { const t = j / H * Math.PI, w = i / A * TAU, d = mad(mad([n[0] * Math.cos(t), n[1] * Math.cos(t), n[2] * Math.cos(t)], a, Math.sin(t) * Math.cos(w)), b, Math.sin(t) * Math.sin(w)), q = mad(d, n, (flat - 1) * Math.cos(t)); v.push(...mad(c, q, r), ...norm(mad(d, n, (1 / flat - 1) * Math.cos(t))), ...mat); }
    for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const o = j * (A + 1) + i, q = o + A + 1; ix.push(o, o + 1, q, q, o + 1, q + 1); }
    return { v: Float32Array.from(v), i: Uint16Array.from(ix) };
  }

  /** small clamps that hold the edge: a bent bar from the enamel over the lip to the inside, a bolt at its outer end */
  const CLAMPS = [-2.55, -1.72, -0.98, 0.86, 1.60, 2.48];
  function clamps(on) {
    const out = [];
    CLAMPS.forEach((ph, k) => {
      const e = edge(ph), s = on(e + 0.05, ph).r, half = 0.030, rows = [], mats = [];
      const path = [[e + 0.150, 0.996], [e + 0.150, 1.022], [e + 0.060, 1.026], [e + 0.012, 1.016], [e - 0.014, 0.985], [e - 0.020, 0.930], [e - 0.012, 0.900]];
      for (const [x, d] of [[-1, 0.012], [-0.82, 0], [0.82, 0], [1, 0.012]]) { rows.push(path.map(([th, r]) => seat(...unit(th, ph + x * half / Math.sin(th), (r - d) * (r > 0.95 ? s : 1 + (s - 1) * 0.5))))); path.forEach((_, i) => mats.push([i / path.length, k])); }
      out.push(sheet(rows, mats, false), ball(seat(...unit(e + 0.115, ph, 1.024 * s)), 0.021, [0.5, k], 0.6));
    });
    return join(out);
  }

  // where a nerve leaves the brain (from the crown, round it), where it ends on the face, how thick, gold wire (1) or living nerve (0)
  const NERVES = [
    [0.50, -0.34, 1.16, -0.60, 0.0155, 0], [0.56, 0.36, 1.14, 0.56, 0.0135, 1], [0.52, -0.85, 1.18, -0.99, 0.0170, 1], [0.54, 0.82, 1.18, 1.00, 0.0170, 0],
    [0.60, -1.30, 1.16, -1.42, 0.0130, 0], [0.58, 1.28, 1.16, 1.46, 0.0130, 1], [0.55, 2.10, 1.25, 2.02, 0.0140, 0], [0.55, -2.15, 1.25, -2.05, 0.0140, 1],
  ];
  function nerves(on, STEPS = 34) {
    const out = [], hold = [];      // hold: which point of the face each ring of corners goes with (-1: none), so that they move with his brows
    const add = (line, at, w0, w1, s0, s1, id) => {
      const n = line.length, t = tube(line, (k) => (w0 + (w1 - w0) * k / (n - 1)) * (s0 > 0 ? 1 : 0.45 + 0.55 * smooth(k / (n * 0.16))), (k) => [s0 + (s1 - s0) * k / (n - 1), id]); out.push(t); at.forEach((q) => { for (let s = 0; s < 10; s++) hold.push(q); });      // (its end goes down into the skin; from there on it is a vein: VEIN)
    };
    NERVES.forEach(([t0, p0, t1, p1, wide, gold], id) => {
      while (seat(...unit(t1, p1, on(t1, p1).r))[1] < 0.53 && t1 > 0.9) t1 -= 0.02;      // the brows stay free
      const run = (a, b, u0, k0) => { const line = [], at = []; for (let k = 0; k < STEPS; k++) {
        const u = k / (STEPS - 1), th = a[0] + (b[0] - a[0]) * u, ph = a[1] + (b[1] - a[1]) * u + (wig(u0 + u, id, k0) - wig(u0, id, k0)) * Math.min(1, u * 5) / Math.max(0.5, Math.sin(th)), e = edge(ph), f = on(th, ph), over = (th - e) / 0.10;
        // on the brain it lies in the folds, over the gap it hangs free, on the lip it bends over the edge, then it is set into the skin
        const inside = brainR(th) - 0.006 - 0.180 * (1 - smooth(u / 0.21)), lip = f.r * 1.020, skinR = f.r * (1.009 - 0.019 * smooth((u - 0.5) / 0.5)), r = over < 0 ? inside + (lip - inside) * smooth(1 + over / 1.7) : lip + (skinR - lip) * smooth(over / 1.1);
        line.push(seat(...unit(th, ph, r))); at.push(over > 0.2 ? f.at : -1); } return [line, at, a, b]; };
      const [line, at] = run([t0, p0], [t1, p1], 0, 0); add(line, at, wide, wide * 0.42, 0, 1, id + 0.5 * gold);
      const m = Math.round(STEPS * 0.66), um = m / (STEPS - 1), pm = polar(...line[m]);      // one branch each, to the side where it stays clear of its own wire
      const [[l2, a2, , b1]] = [-1, 1].map((side) => { const q = run([pm[1], pm[2]], [pm[1] + (t1 - t0) * 0.24, pm[2] + side * 0.21], um, 3); let near = 0; for (let k = 8; k < STEPS; k += 3) { let d = 9; for (let j = m; j < STEPS; j++) d = Math.min(d, Math.hypot(...sub(q[0][k], line[j]))); near += Math.min(d, 0.08); } return [q, near]; }).sort((a, b) => b[1] - a[1])[0];
      if (seat(...unit(b1[0], b1[1], 1))[1] > 0.5) add(l2.filter((_, k) => k % 2 === 0), a2.filter((_, k) => k % 2 === 0), wide * 0.62, wide * 0.30, um, 1, id + 0.5 * gold);
    });
    return { ...join(out), hold: Int32Array.from(hold) };
  }

  // the dark skin between the two halves, bowed up to their crowns (its second number is -1): without it one looks right through his head
  function between() {
    const rows = [], mats = []; for (let i = 0; i <= 28; i++) { const a = -1.12 + 2.24 * i / 28, top = brainR(Math.abs(a)) - 0.022 - 0.034 * smooth((Math.abs(a) - 0.10) / 0.35) * (0.8 + 0.2 * Math.sin(i * 2.3)) - 0.004 * Math.sin(i * 2.3); rows.push([[-0.078, 0.82], [-0.054, 0.935], [-0.027, 0.985], [0, 1], [0.027, 0.985], [0.054, 0.935], [0.078, 0.82], [0, 0.45]].map(([x, k]) => seat(x + 0.0035 * Math.sin(i * 1.3 + k * 9), Math.cos(a) * top * k, Math.sin(a) * top * k))); [1.6, 1.42, 1.26, 1.20, 1.26, 1.42, 1.6, 1.9].forEach((l) => mats.push([l, -1])); }
    return sheet(rows, mats, false);
  }

  function build(rest) { const on = skin(rest); return { rim: join([rim(on), between()]), clamps: clamps(on), nerves: nerves(on) }; }

  root.VTMaskCrown = { C, R, CT, ST, seat, unit, polar, line, edge, front, above, brainR, cast, build, GLSL, VEIN, NERVES };
  if (typeof module === 'object' && module && module.exports) module.exports = root.VTMaskCrown;
})(typeof window !== 'undefined' ? window : globalThis);
