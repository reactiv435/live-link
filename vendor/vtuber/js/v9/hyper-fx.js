// DEC 10, THE HYPER BEAM, SECOND LOOK ("beam2"): the plasma of the charge and of the beam, drawn by ONE WebGL program
// on a canvas of its own and laid into a 2D layer (js/v9/boss-cam.js does that, and draws the crisp things over it:
// the jagged lightning, the embers, the sparks). After the three concept pictures he picked (previews/beam/beam-B, -A, -C):
//   THE CHARGE (B)   a dark crimson ball with veins of fire and a white star heart grows at his mouth; fine lines of
//                    energy and sparks spiral in; long orbits of light; a corona; the air bends round it.
//   THE BEAM (A, C)  a white-hot heart in a sheath of yellow fire, fibrous strands that wind round it (in front of it
//                    for half a turn, behind it for the other half), over a body of turbulent fire; hoops of fire that
//                    run along it; sparks off its sides; lightning that crawls it; a shockwave at his mouth when it
//                    fires and one on every beat; its width pulses on the beat.
//   WHERE IT LANDS   (his head turned) a burst: rays, a cloud of fire, sparks thrown back, rings.
//   THE LIGHT        on his face (from below, a hot rim on the jaw), on his hands, on the room (it goes dark and red).
// TWO WAYS TO DRAW IT:
//   over a camera    (no P.back) light on a see-through page: it cannot bend or shake the camera's picture.
//   over a picture   (P.back = a canvas of this page, the Mask's world) the picture is drawn through the plasma: the
//                    heat bends it, the recoil shakes it, the colours split, and its surfaces are really lit.
// No blue, no purple: dark crimson -> crimson -> amber -> white-hot.
// Pure UMD. Without a document or without WebGL create() gives null and boss-cam.js draws the beam the old way.
//
//   const fx = VTHyperFx.create();            null when there is nothing to draw with
//   fx.warm(W, H)                             a little of the making per call (the noise picture, the program, one unseen
//                                             draw); true once it is ready. Call it on idle frames: the frame the charge
//                                             starts in pays for nothing.
//   fx.draw(ctx, P)                           draws into ctx (source-over, premultiplied); false when it could not
//   fx.stats()                                { ready, lost, ms, w, h, draws }
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTHyperFx = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const NOISE = 256;
  const imul = Math.imul;
  const rnd = (i, j, s) => { let h = imul(i, 374761393) + imul(j, 668265263) + imul(s, 1274126177) | 0; h = imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  /** smooth noise that repeats every `per` cells */
  function vn(x, y, per, s) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const x0 = xi % per, x1 = (xi + 1) % per, y0 = yi % per, y1 = (yi + 1) % per;
    const a = rnd(x0, y0, s), b = rnd(x1, y0, s), c = rnd(x0, y1, s), d = rnd(x1, y1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  /** one row of the noise picture (it tiles): r, g, b = clouds of three sizes (5 octaves), a = fine grain (3 octaves) */
  const BASE = [4, 6, 3, 16], OCT = [5, 5, 5, 3];
  function noiseRow(out, y, N = NOISE) {
    for (let x = 0; x < N; x++) for (let ch = 0; ch < 4; ch++) {
      let f = 0, amp = 0.5, tot = 0;
      for (let o = 0; o < OCT[ch]; o++) { const per = BASE[ch] << o; f += amp * vn(x / N * per, y / N * per, per, ch * 17 + o + 1); tot += amp; amp *= 0.5; }
      f = (f / tot - 0.5) * 1.9 + 0.5;      // (more contrast: a sum of octaves sits round the middle)
      out[(y * N + x) * 4 + ch] = Math.max(0, Math.min(255, Math.round(f * 255)));
    }
  }

  const VS = 'attribute vec2 aP; void main() { gl_Position = vec4(aP, 0.0, 1.0); }';
  const FS = `
precision highp float;
uniform sampler2D uN, uB;
uniform vec2 uRes, uPage, uM, uTo, uHc, uHr, uShake;
uniform vec4 uHand0, uHand1;
uniform float uU, uT, uC, uBeam, uAge, uFront, uW0, uWE, uDim, uLite, uBeat, uBack, uCA, uFlip, uGain, uSz;      // (DEC 9 INT, fine controls: uGain = the Hyper beam slider's strength, uSz = its size; both 1 = today's look)
const vec3 CRIM = vec3(1.0, 0.10, 0.06), DEEP = vec3(0.40, 0.012, 0.02), AMB = vec3(1.0, 0.50, 0.12), HOT = vec3(1.0, 0.95, 0.86);
const float TAU = 6.2831853;
// the temperature of the plasma: 0 dark .. 1 white-hot (the house colours)
vec3 ramp(float h) {
  vec3 c = DEEP * smoothstep(0.0, 0.22, h);
  c = mix(c, CRIM, smoothstep(0.14, 0.42, h));
  c = mix(c, vec3(1.0, 0.36, 0.08), smoothstep(0.36, 0.62, h));
  c = mix(c, vec3(1.0, 0.74, 0.36), smoothstep(0.56, 0.84, h));
  c = mix(c, HOT, smoothstep(0.80, 1.05, h));
  return c * (0.55 + 1.9 * h * h);
}
vec4 N(vec2 uv) { return texture2D(uN, uv); }
float ridge(float n) { return 1.0 - abs(2.0 * n - 1.0); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// a field of sparks: one in a cell of g (they move as g moves), drawn out along g.y
float sparks(vec2 g, float keep, float len) {
  vec2 id = floor(g), f = fract(g) - 0.5; float a = h1(id), b = h1(id + 17.3), c = h1(id + 41.7);
  vec2 d = f - vec2(a - 0.5, b - 0.5) * 0.6; d.y /= len;
  return step(keep, c) * smoothstep(0.11, 0.0, length(d)) * (0.4 + 0.6 * a);
}
float castOn(vec2 p, vec4 hand) {
  if (hand.w < 0.01) return 0.0;
  vec2 hq = (p - hand.xy) / hand.z - 0.35 * normalize(uM - hand.xy); float hl = length(hq);
  return exp(-hl * hl * 1.9) * hand.w;
}
// the picture behind (page pixels)
vec3 BK(vec2 q) { vec2 uv = q / uPage; if (uFlip > 0.5) uv.x = 1.0 - uv.x; return texture2D(uB, uv).rgb; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) * (uPage / uRes);
  vec3 col = vec3(0.0); float occ = 0.0, t = uT, lightF = 0.0; vec2 warp = vec2(0.0);
  vec2 qm = (p - uM) / uU; float dm = length(qm);
  vec2 hq = (p - uHc) / uHr; float hd = length(hq);
  // ---- THE CHARGE
  if (uC > 0.001) {
    float c = uC, Rs = (0.30 + 0.72 * pow(c, 0.6)) * uSz;
    vec2 S = uM + vec2(0.0, uU * (0.20 + 0.80 * pow(c, 0.6)));
    vec2 q = (p - S) / uU; float rho = length(q) + 1e-4, r = rho / Rs, ang = atan(q.y, q.x);
    float pulse = 0.9 + 0.1 * sin(t * (18.0 + 26.0 * c)) + 0.25 * uBeat * c;
    float tong = N(vec2(ang / TAU * 3.0 + t * 0.05, rho * 0.10 - t * 0.35)).g * N(vec2(ang / TAU * 5.0 - t * 0.03, rho * 0.17 - t * 0.5 + 0.3)).r;
    float cor = exp(-max(r - 1.0, 0.0) * (2.6 - 0.8 * c));
    col += (CRIM * (0.5 + 0.9 * c) + AMB * 0.35 * c) * cor * step(1.0, r) * (0.35 + 2.6 * tong) * pulse;
    col += CRIM * (0.10 + 0.30 * c) / (1.0 + rho * rho * 0.20) * pulse;
    float faceOff = max(smoothstep(0.9, 1.5, hd), smoothstep(-0.1, 0.5, qm.y)); float env = smoothstep(Rs * 0.95, Rs * 1.35, rho) * smoothstep(6.0, 1.2, rho) * faceOff;
    {
      // fine lines of energy and sparks that spiral in (never over his face)
      float lg = log(rho + 0.12), sp = 0.10 + 0.22 * c;
      float s1 = N(vec2((ang / TAU + 0.42 * lg) * 3.0 + t * 0.02, lg * 0.22 + t * sp)).a;
      float s2 = N(vec2((ang / TAU - 0.27 * lg) * 2.0 - t * 0.015, lg * 0.31 + t * sp * 1.4 + 0.37)).a;
      float s3 = N(vec2((ang / TAU + 0.75 * lg) * 5.0, lg * 0.5 + t * sp * 2.0 + 0.71)).g;
      float st = pow(ridge(s1), 44.0) + 0.6 * pow(ridge(s2), 44.0) + 0.25 * pow(ridge(s3), 60.0);
      float hotin = smoothstep(2.5, 0.0, rho - Rs);
      col += (CRIM * 2.0 + AMB * 1.4 * hotin + HOT * 0.8 * hotin * hotin) * st * env * (0.22 + 0.9 * c);
      vec2 g = vec2((ang / TAU + 0.30 * lg) * 26.0, lg * 5.5 + t * (1.6 + 3.2 * c));
      float spk = sparks(g * 0.6, 0.66, 2.6) + sparks(g * 1.1 + 7.3, 0.80, 3.0);
      col += (AMB * 1.6 + HOT * 1.2 * hotin) * spk * env * (0.4 + 1.4 * c);
    }
    // long orbits of light round it, each with a hot head that runs and a long tail
    for (int i = 0; i < 5; i++) {
      float fi = float(i), A = (4.6 - 1.6 * c) * (0.42 + 0.19 * fi), Bq = A * (0.24 + 0.07 * mod(fi, 3.0));
      vec2 e = rot(0.35 + fi * 1.25 + 0.20 * sin(t * 0.7 + fi * 2.0)) * q, el = e / vec2(A, Bq);
      float er = length(el) + 1e-4, kq = el.x / er, d = abs(er - 1.0) * A * mix(Bq / A, 1.0, kq * kq), ea = atan(el.y, el.x), sg = mod(fi, 2.0) > 0.5 ? -1.0 : 1.0, wv = t * (2.0 + 0.9 * fi + 3.0 * c) * sg;
      float k = fract((ea - wv) * sg / TAU), tail = pow(k, 2.5), hd2 = pow(k, 40.0), th = 0.022 + 0.022 * c;
      float brk = 0.55 + 0.6 * N(vec2(ea / TAU * 2.0 + fi * 0.37, t * 0.2)).g;
      col += ((CRIM * 1.9 + AMB * 0.25) * tail * brk + mix(CRIM, HOT, 0.6) * 1.8 * hd2) * exp(-d * d / (th * th)) * (0.30 + 0.85 * c) * faceOff;
      col += CRIM * 0.14 * exp(-d / 0.20) * tail * (0.3 + c) * faceOff;
    }
    // the ball: a dark body, veins of fire that crawl (a near side and a far side), a white heart with a star in it, a bright rim
    float rays = pow(N(vec2(ang / TAU * 2.0, 0.2 + t * 0.11)).a, 3.0) + 0.6 * pow(N(vec2(ang / TAU * 4.0 + 0.5, 0.7 - t * 0.07)).a, 4.0);
    if (r < 1.0) {
      float z = sqrt(1.0 - r * r);
      vec2 fa = rot(t * 0.35) * (q / Rs / (1.0 + z)), bk = rot(-t * 0.22) * (q / Rs / (1.0 + 0.35 * z)) * 1.3;
      float v1 = ridge(N(fa * 0.55 + vec2(t * 0.03, -t * 0.02)).b), v2 = ridge(N(fa * 1.2 - vec2(t * 0.05, t * 0.012) + 0.37).r), v3 = ridge(N(fa * 2.5 + vec2(0.11, t * 0.04)).g);
      float veins = pow(v1, 7.0) + 0.7 * pow(v2, 9.0) + 0.4 * pow(v3, 10.0);
      float vb = pow(ridge(N(bk * 0.6 + vec2(-t * 0.04, t * 0.03) + 0.6).g), 6.0);
      float lump = N(fa * 0.45 + t * 0.02).g;
      float coreR = 0.07 + 0.26 * c * c, core = exp(-r * r / (coreR * coreR));
      vec3 body = DEEP * (0.25 + 1.0 * lump) + CRIM * 0.28 * lump * lump;
      body += ramp(0.30 + 0.25 * c) * vb * 0.55 * (1.0 - core);
      body += ramp(0.46 + 0.28 * c + 0.35 * core) * veins * (1.3 + 1.5 * c);
      body += (CRIM * 1.7 + AMB * 0.9 * c) * pow(1.0 - z, 2.4);
      body += HOT * core * (1.4 + 2.8 * c) * pulse + AMB * exp(-r * r / (coreR * coreR * 5.0)) * (0.25 + 0.5 * c) + mix(AMB, HOT, 0.5) * rays * exp(-r * 3.4) * (0.9 + 2.2 * c);
      float edge = smoothstep(1.0, 0.94, r);
      col = col * (1.0 - 0.85 * edge) + body * edge; occ = 0.85 * edge;
    } else col += mix(CRIM, AMB, 0.6) * rays * exp(-(r - 1.0) * 2.6) * (0.3 + 1.4 * c) * c;
    // the air bends round it (only a picture of this page can be bent)
    float hm = c * exp(-max(r - 1.0, 0.0) * 1.1);
    warp += (N(p / uU * 0.13 + vec2(0.0, -t * 0.8)).rg - 0.5) * uU * 0.30 * hm - (q / rho) * uU * 0.22 * c * exp(-(r - 1.15) * (r - 1.15) * 5.0);
    lightF += c / (1.0 + rho * rho * 0.30);
  }
  // ---- THE BEAM
  if (uBeam > 0.001) {
    vec2 dv = uTo - uM; float L = length(dv) + 1e-3; vec2 ax = dv / L, nx = vec2(-ax.y, ax.x), pm = p - uM;
    float sp = dot(pm, ax), s = sp / L, x = dot(pm, nx), F = uFront, sc = clamp(s, 0.0, 1.4), pw = mix(0.8, 1.25, F);
    float a = mix(sp / uU, 17.0 * sc / (0.42 + sc), F), flow = a - t * mix(10.0, 5.5, F);
    float bulge = 1.0 + 0.22 * uBeat + 0.10 * sin(a * 1.15 - t * 15.0);
    float w = mix(uW0, uWE, pow(sc, pw)) * (1.0 + 0.30 * F * sc) * bulge;
    float head = uAge / 0.10 * 1.5;
    float along = smoothstep(-0.02, 0.03, s) * mix(1.0 - smoothstep(0.96, 1.03, s), 1.0, F) * (1.0 - smoothstep(head - 0.04, head + 0.08, s));
    float xn = x / w, ax_ = abs(xn), Tb = 1.0;
    if (ax_ < 2.2 && along > 0.001) {
      // the body: fire wrapped round a cylinder, a near wall and a far wall that wind opposite ways
      float xw = xn + 0.16 * (N(vec2(flow * 0.07, xn * 0.21 + 0.4)).g - 0.5) * smoothstep(0.1, 0.6, ax_);
      float xc = clamp(xw / 1.25, -1.0, 1.0), phi = asin(xc) / 3.14159, thick = sqrt(1.0 - xc * xc);
      float vA = ridge(N(vec2(phi * 1.6 + flow * 0.09, flow * 0.15)).g), vB = ridge(N(vec2(0.4 - phi * 1.1 + flow * 0.06, flow * 0.11 + 0.3)).r);
      float cl = N(vec2(phi * 0.8 - flow * 0.04, flow * 0.07 + 0.7)).b;
      float bodyH = (0.55 * pow(vA, 4.0) + 0.35 * pow(vB, 3.0)) * (0.35 + 1.3 * cl) + 0.10 * cl;
      vec3 body = ramp(0.12 + 0.50 * bodyH) * thick * (0.30 + 0.55 * bodyH);
      float bodyO = thick * (0.25 + 0.5 * bodyH);
      // the heart: white-hot, alive, in a sheath of yellow fire
      float life = 0.75 + 0.5 * N(vec2(flow * 0.33, xn * 0.6)).a;
      float coreI = exp(-xw * xw / 0.011) * life, sheI = exp(-xw * xw / 0.13) * (0.25 + 1.5 * N(vec2(xw * 0.5 + flow * 0.05, flow * 0.3)).g * N(vec2(xw * 0.3 - 0.2, flow * 0.19)).r);
      vec3 heart = HOT * coreI * 3.4 + vec3(1.0, 0.72, 0.30) * exp(-xw * xw / 0.040) * 0.9 * life + ramp(0.5 + 0.3 * sheI) * sheI * 1.3;
      float heartO = min(coreI * 1.4 + sheI * 0.5, 1.0);
      // the braid: THREE THICK ROPES of fire that wind round the heart, a third of a turn apart (and two thin wisps outside them); each is in front of the heart for half a turn and behind it for the other half
      vec3 frontC = vec3(0.0), backC = vec3(0.0); float frontT = 1.0, backT = 1.0;
      for (int k = 0; k < 5; k++) {
        float fk = float(k), big = step(fk, 2.5), ph = flow * mix(1.45, 0.52, big) + fk * 2.094 + 0.25 * big * sin(flow * 0.21 + fk * 2.0) + (1.0 - big) * 0.6 * sin(flow * 0.3 + fk);
        float rad = mix(1.25, 0.86, big) + mix(0.22, 0.06, big) * sin(flow * (0.53 + 0.09 * fk) + fk * 2.1);
        float cx = rad * cos(ph), cz = sin(ph), sig = mix(0.05, 0.25, big) * (1.0 + 0.25 * cz) * (0.8 + 0.5 * N(vec2(flow * 0.13 + fk * 0.31, 0.2 + fk * 0.13)).g);
        float d = (xw - cx) / sig, g = exp(-d * d);
        float fib = N(vec2(d * 0.11 + fk * 0.37, flow * 0.42 + fk * 0.2)).a, fib2 = N(vec2(d * 0.23 - fk * 0.21, flow * 0.9)).g;
        float tex = 0.55 + 1.1 * pow(fib, 2.0) + 0.7 * pow(ridge(fib2), 6.0);
        float hot = exp(-d * d * 7.0);
        // (the three thick ones are ropes: round, with an edge, and they hide what is behind them)
        float rnd = sqrt(max(1.0 - d * d * 0.55, 0.0)); vec3 sc3 = (ramp(0.22 + 0.14 * tex + 0.24 * rnd * big) * mix(g, rnd * smoothstep(1.35, 1.1, abs(d)), big) * tex * mix(0.8, 1.05, big) + mix(AMB, HOT, 0.5) * 0.5 * hot * hot * big) * mix(0.8, 1.0, big);
        float so = mix(g * 0.35, smoothstep(1.35, 1.0, abs(d)) * 0.72, big);
        float wf = smoothstep(-0.25, 0.25, cz);
        frontC += frontT * sc3 * wf * (0.85 + 0.35 * cz); frontT *= 1.0 - so * wf;
        backC += backT * sc3 * (1.0 - wf) * 0.6; backT *= 1.0 - so * (1.0 - wf) * 0.6;
      }
      vec3 beamC = frontC + frontT * (heart + (1.0 - heartO) * (body * 0.95 + backC + backT * body * 0.6));
      float fil = pow(ridge(N(vec2(phi * 3.0 - flow * 0.05, flow * 0.21)).a), 12.0) * exp(-(ax_ - 1.2) * (ax_ - 1.2) / 0.08);
      beamC += (AMB * 1.3 + HOT * 0.6) * fil;
      col += beamC * along * uBeam; Tb = mix(1.0, frontT * (1.0 - heartO) * (1.0 - bodyO), along * uBeam);
    }
    col += (CRIM * 0.34 + AMB * 0.05) * exp(-ax_ * 1.15) * along * uBeam * (0.6 + 0.5 * uBeat);
    // sparks off its sides
    { float sd = step(0.0, x); vec2 g = vec2(ax_ * 2.6 - t * 1.7 + sd * 3.7, (a - t * mix(5.0, 2.6, F)) * 1.25);
      float em = sparks(g, 0.45, 1.5) + sparks(g * 2.3 + 11.1, 0.5, 1.8) + 0.8 * sparks(g * 0.55 + 3.3, 0.6, 1.2);
      float ev = smoothstep(0.55, 1.05, ax_) * exp(-max(ax_ - 1.0, 0.0) * 0.75);
      col += mix(AMB * 1.8, HOT * 1.6, 0.35) * em * ev * along * uBeam; }
    // lightning that crawls it: bolts that run along it and jump
    { float tk = floor(t * 16.0), fl = h1(vec2(tk, 3.1));
      float arc = 0.0, ag = 0.0;
      for (int j = 0; j < 3; j++) { float fj = float(j), sgn = mod(fj, 2.0) > 0.5 ? -1.0 : 1.0;
        float xa = sgn * (0.95 + 0.25 * fj) + 1.5 * (N(vec2(a * 0.045 + tk * 0.37 + fj * 0.21, 0.3 + fj * 0.17)).g - 0.5) + 0.30 * (N(vec2(a * 0.42 + tk * 0.13, 0.7 + fj * 0.3)).a - 0.5);
        float on = smoothstep(0.56, 0.62, N(vec2(a * 0.02 + tk * 0.53 + fj * 0.4, 0.11 + fj * 0.23)).r) * step(0.3, h1(vec2(tk, fj)));
        float d = abs(xn - xa) * w, th = uU * 0.034; arc += exp(-d * d / (th * th)) * on; ag += exp(-d / (uU * 0.16)) * on; }
      col += ((HOT * 1.6 + AMB * 0.6) * arc + CRIM * 0.5 * ag) * along * uBeam * (0.6 + 0.4 * fl); }
    // hoops of fire that run along it (the far half of each is seen through the beam)
    float ringW = mix(0.12, 0.7, F);
    for (int i = 0; i < 8; i++) {
      float fi = float(i), u = fract(uAge * mix(1.4, 0.55, F) + fi / 8.0 + 0.04 * sin(fi * 12.9)), si = pow(u, mix(1.0, 1.9, F));
      float wi = mix(uW0, uWE, pow(si, pw)) * (1.0 + 0.30 * F * si), Rr = wi * mix(2.1 + 1.3 * u, 1.55 + 0.30 * sin(fi * 2.4), F), e = mix(0.22, 0.30 + 0.05 * sin(fi * 4.1), F);
      vec2 pc = rot(0.10 * sin(fi * 5.3 + 1.0)) * (pm - ax * (si * L)); vec2 el = vec2(dot(pc, nx) / Rr, dot(pc, ax) / (Rr * e));
      float er = length(el) + 1e-4; if (er > 1.6 || er < 0.4) continue;
      float kk = el.x / er, ea = atan(el.y, el.x) / TAU;
      float sdr = (er - 1.0) * Rr * mix(e, 1.0, kk * kk), th = Rr * 0.014 + uU * 0.016;
      float n1 = N(vec2(ea * 3.0 + fi * 0.31 + t * 0.10, fi * 0.17 + t * 0.05)).g - 0.5, n2 = N(vec2(ea * 5.0 - t * 0.13 + fi * 0.7, 0.4 + fi * 0.11)).r - 0.5, n3 = N(vec2(ea * 8.0 + t * 0.2, 0.8 + fi * 0.23)).b - 0.5;
      float e1 = sdr + Rr * 0.035 * n1, e2 = sdr + Rr * 0.07 * n2 + Rr * 0.025, e3 = sdr + Rr * 0.10 * n3 - Rr * 0.03;
      float ln = exp(-e1 * e1 / (th * th)) + 0.7 * exp(-e2 * e2 / (th * th)) + 0.5 * exp(-e3 * e3 / (th * th * 0.6));
      float glow = exp(-abs(sdr) / (Rr * 0.10));
      float node = pow(N(vec2(ea * 6.0 + fi, t * 0.3)).a, 3.0);
      float near = smoothstep(-0.25, 0.25, el.y / er);
      float vis = mix(Tb * 0.55, 1.0, near);
      float life = sqrt(sin(3.14159 * u)) * mix(1.0 - 0.6 * u, 1.0, F);
      col += ((AMB * 1.6 + HOT * 1.4 * node) * ln + CRIM * 0.45 * glow * (1.0 + n1)) * vis * life * ringW * uBeam;
    }
    // his mouth, a furnace
    vec2 fm = vec2(dot(pm, nx), dot(pm, ax) * 0.7) / uU; float df = length(fm);
    col += (HOT * 2.8 * exp(-df * df * 9.0) + AMB * 1.6 * exp(-df * 2.6) + CRIM * 0.45 / (1.0 + dm * dm * 1.2)) * uBeam;
    // the shockwave at his mouth when it fires, and a smaller one on every beat
    { vec2 pn = normalize(pm + 1e-3); float lp = length(pm * vec2(1.0, 1.12)), sr = uAge / 0.55;
      if (sr < 1.0) { float R = uU * (0.5 + 11.0 * sr * (2.0 - sr)), wd = uU * (0.22 + 0.5 * sr), d = (lp - R) / wd, g = exp(-d * d);
        warp += pn * (-d * g) * wd * 1.6 * (1.0 - sr); col += (HOT * 1.2 * g * g * g + AMB * 0.7 * g + CRIM * 0.5 * exp(-d * d * 0.12)) * (1.0 - sr) * (1.0 - sr); }
      float br = 1.0 - uBeat, R2 = uU * (0.4 + 5.0 * br), wd2 = uU * (0.15 + 0.25 * br), d2 = (lp - R2) / wd2, g2 = exp(-d2 * d2);
      warp += pn * (-d2 * g2) * wd2 * 0.9 * uBeat * uBeam; col += (AMB * 0.5 * g2 + CRIM * 0.25 * exp(-d2 * d2 * 0.15)) * uBeat * uBeat * uBeam; }
    // where the side blast lands: a flare, rays, a cloud of fire, sparks thrown back, two rings
    float I = (1.0 - F) * uBeam * smoothstep(0.06, 0.12, uAge);
    if (I > 0.002) {
      vec2 pe = p - uTo; float de = length(pe) / uU + 1e-3, ea = atan(pe.y, pe.x);
      float ray = pow(N(vec2(ea / TAU * 3.0, 0.6 + t * 1.1)).a, 3.0) + 0.7 * pow(N(vec2(ea / TAU * 6.0 + 0.3, 0.2 - t * 0.8)).g, 4.0);
      vec3 fc = ramp(0.25 + 1.35 * N(pe / uU * 0.07 + vec2(t * 0.10, -t * 0.2)).g * N(pe / uU * 0.04 - vec2(0.0, t * 0.08) + 0.4).r);
      float back = 0.55 + 0.45 * smoothstep(0.3, -0.6, dot(pe / (de * uU), ax));
      col += (HOT * 1.3 * exp(-de * de * 9.0) + AMB * 0.35 * exp(-de * 1.8) + mix(CRIM, AMB, 0.7) * ray * 0.9 / (0.5 + de * 1.2) * smoothstep(5.5, 0.4, de) * back + fc * 0.85 * exp(-de * 0.7)) * I * (0.85 + 0.4 * uBeat);
      vec2 g = vec2(ea / TAU * 34.0, log(de + 0.06) * 4.5 - t * 3.4);
      col += (AMB * 1.8 + HOT) * (sparks(g, 0.4, 2.8) + sparks(g * 1.6 + 5.0, 0.55, 3.4)) * smoothstep(6.0, 1.0, de) * smoothstep(0.2, 0.8, de) * back * I;
      for (int k = 0; k < 2; k++) {
        float u = fract(uAge * 1.1 + float(k) * 0.5), Rk = uU * (0.7 + 4.6 * u), ek = 0.42;
        vec2 el = vec2(dot(pe, nx) / Rk, dot(pe, ax) / (Rk * ek)); float er = length(el) + 1e-4, kk = el.x / er, sdr = (er - 1.0) * Rk * mix(ek, 1.0, kk * kk), th = uU * (0.09 + 0.09 * (1.0 - u));
        float d = sdr + Rk * 0.04 * (N(vec2(atan(el.y, el.x) / TAU * 4.0 + float(k) * 0.4 + t * 0.07, 0.3)).g - 0.5);
        col += (ramp(0.62) * 0.8 * exp(-d * d / (th * th)) + CRIM * 0.4 * exp(-abs(sdr) / (uU * 0.4))) * (1.0 - u) * (1.0 - u) * I * 0.7;
      }
      lightF += 1.2 * I / (1.0 + de * de * 0.25);
    }
    // aimed at the camera: it floods the bottom of the picture
    col += ramp(0.4) * 0.25 * smoothstep(0.6, 1.1, s) * exp(-xn * xn * 0.40) * F * uBeam * (0.8 + 0.4 * uBeat);
    float hmB = uBeam * along * exp(-max(ax_ - 0.6, 0.0) * 0.8);
    warp += (N(vec2(a * 0.05 - t * 0.5, xn * 0.12 + 0.3)).rg - 0.5) * uU * 0.34 * hmB * smoothstep(0.5, 1.2, ax_);
    lightF += uBeam * (1.1 * along * exp(-ax_ * 0.42) + 0.9 / (1.0 + dm * dm * 0.5));
  }
  // ---- the light it throws: his face (from below, a hot rim on the jaw), his hands, the room
  float flick = 0.82 + 0.36 * N(vec2(t * 0.7, 0.31)).g;
  vec3 tint = mix(CRIM, AMB, 0.22 + 0.45 * uBeam);
  float faceIn = smoothstep(1.06, 0.88, hd), under = smoothstep(-1.0, 0.9, hq.y);
  float rimF = exp(-(hd - 0.97) * (hd - 0.97) * 70.0) * smoothstep(-0.3, 0.8, hq.y);
  float faceL = (0.55 * faceIn * under * under + 0.9 * rimF) * uLite * flick;
  float handL = (castOn(p, uHand0) + castOn(p, uHand1)) * uLite * flick;
  // ---- the room: it goes dark (never his face), with a thin crimson haze
  float dimA = 0.0;
  if (uDim > 0.002) {
    vec2 hp = p / uPage.y; float haze = N(hp * vec2(0.55, 0.35) + vec2(t * 0.010, -t * 0.016)).r * N(hp * 0.9 - vec2(0.0, t * 0.02)).g;
    float off = 0.30 + 0.70 * smoothstep(0.8, 1.7, hd);
    col += vec3(0.50, 0.03, 0.025) * haze * 0.75 * uDim * smoothstep(0.5, 3.0, dm) * off;
    dimA = uDim * 0.66 * smoothstep(0.3, 4.0, dm) * (0.35 + 0.65 * smoothstep(0.8, 1.7, hd));
  }
  if (uBack < 0.5) {
    // over a camera: light on a see-through page
    col += tint * (0.34 * faceL + 0.42 * handL);
    vec3 m = 1.0 - exp(-col * uGain);
    float al = clamp(max(m.r, max(m.g, m.b)) * 1.1, 0.0, 1.0);
    al = max(al, occ); al += (1.0 - al) * dimA;
    m += (N(gl_FragCoord.xy / 256.0 + t).a - 0.5) / 140.0;
    gl_FragColor = vec4(clamp(m, vec3(0.0), vec3(al)), al);
  } else {
    // over a picture of this page: bent by the heat, shaken, its colours split, its surfaces lit
    vec2 q2 = p + warp + uShake, cd = normalize(p - uM + 1e-3) * uCA * uU * 0.10 * (0.4 + 0.25 * dm);
    vec3 b = vec3(BK(q2 + cd).r, BK(q2).g, BK(q2 - cd).b);
    float Lw = lightF * flick;
    b *= 1.0 - dimA * (1.0 - clamp(Lw, 0.0, 1.0));
    b *= 1.0 + (Lw * 1.6 + faceL * 2.2 + handL * 2.0) * (tint * 1.5 + 0.15);
    b += tint * (0.05 * Lw + 0.10 * faceL);
    b *= 1.0 - occ;
    vec3 m = 1.0 - exp(-col * uGain);
    m += (N(gl_FragCoord.xy / 256.0 + t).a - 0.5) / 140.0;
    gl_FragColor = vec4(b * (1.0 - m) + m, 1.0);
  }
}`;
  const UNI = ['uN', 'uB', 'uRes', 'uPage', 'uM', 'uTo', 'uHc', 'uHr', 'uShake', 'uHand0', 'uHand1', 'uU', 'uT', 'uC', 'uBeam', 'uAge', 'uFront', 'uW0', 'uWE', 'uDim', 'uLite', 'uBeat', 'uBack', 'uCA', 'uFlip', 'uGain', 'uSz'];

  // DEC 9 INT, FINE CONTROLS (js/v9/fx-tune.js, the board's Hyper beam sliders): strength = how bright the plasma is, size = how wide the
  // beam and how big the charge ball. Not loaded, or never moved = 1 and 1 = today's look exactly. (Its speed is the caller's: js/v9/boss-cam.js.)
  const TUNE0 = { strength: 1, size: 1 };
  const tune = () => { const T = root.VTFxTune && typeof root.VTFxTune.get === 'function' ? root.VTFxTune.get('hyper') : null; return T && !T.def ? T : TUNE0; };

  /** scale / maxW: over a camera the plasma is drawn at this part of the layer's size (it is soft light; 0.6 keeps a 1080 x 1920
   *  layer near 1 ms on his card); backScale / backMaxW: over a picture of the page the whole picture goes through it, so more of it */
  function create({ scale = 0.6, maxW = 720, backScale = 0.75, backMaxW = 810, parallelOnly = false } = {}) {
    const doc = root.document;
    if (!doc || !doc.createElement) return null;
    let cv = null, gl = null, prog = null, tex = null, texB = null, U = null, stage = 0, row = 0, px = null, lost = false, ms = 0, draws = 0, failed = false, backs = 0;
    const now = () => (root.performance ? root.performance.now() : 0);
    try { cv = doc.createElement('canvas'); cv.width = cv.height = 16; gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
    if (!gl) return null;
    // Never stall a host frame for the optional plasma. BossCam already has
    // a canvas beam for older cards and for the frames before GL is ready.
    let parallel=gl.getExtension?.('KHR_parallel_shader_compile');
    if(parallelOnly && !parallel)return null;
    if (cv.addEventListener) {
      cv.addEventListener('webglcontextlost', (e) => { try { e.preventDefault(); } catch (x) { /* nothing */ } lost = true; }, false);
      cv.addEventListener('webglcontextrestored', () => { lost = false; parallel=gl.getExtension?.('KHR_parallel_shader_compile');
        if(parallelOnly&&!parallel)failed=true;
        stage = row >= NOISE ? 1 : 0; prog = tex = texB = null; }, false);
    }
    function startLink() {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!parallel && !gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('hyper-fx shader: ' + gl.getShaderInfoLog(s)); return s; };
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(prog, 0, 'aP'); gl.linkProgram(prog);
      if(parallel)gl.flush();
    }
    function build() {
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('hyper-fx link: ' + gl.getProgramInfoLog(prog));
      U = {}; for (const n of UNI) U[n] = gl.getUniformLocation(prog, n);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, NOISE, NOISE, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
      texB = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texB);      // the picture behind (1 dark pixel until one is handed over)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    }
    function size(W, H, back) { const k = back ? Math.min(backScale, backMaxW / Math.max(1, W)) : Math.min(scale, maxW / Math.max(1, W)), w = Math.max(16, Math.round(W * k)), h = Math.max(16, Math.round(H * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
    function render(P) {
      const W = P.W, H = P.H, hs = P.hands || [], h4 = (h) => (h ? [h[0], h[1], Math.max(1, h[2]), Math.max(0, Math.min(1, h[3] === undefined ? 1 : h[3]))] : [0, 0, 1, 0]), hd = P.head || [W / 2, H / 2, W, H];
      let back = false;
      gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texB);
      if (P.back) { try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, P.back); back = true; backs++; } catch (e) { back = false; } }      // (a picture it may not read: then light only)
      gl.uniform1i(U.uB, 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U.uN, 0);
      gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform2f(U.uPage, W, H); gl.uniform2f(U.uM, P.mouth[0], P.mouth[1]);
      const to = P.to || [P.mouth[0], H], sk = back && P.shake ? P.shake : [0, 0]; gl.uniform2f(U.uTo, to[0], to[1]); gl.uniform2f(U.uShake, sk[0] || 0, sk[1] || 0);
      gl.uniform2f(U.uHc, hd[0], hd[1]); gl.uniform2f(U.uHr, Math.max(1, hd[2]), Math.max(1, hd[3]));
      gl.uniform4fv(U.uHand0, h4(hs[0])); gl.uniform4fv(U.uHand1, h4(hs[1]));
      gl.uniform1f(U.uU, Math.max(1, P.unit)); gl.uniform1f(U.uT, (P.t || 0) % 600); gl.uniform1f(U.uC, P.charge || 0); gl.uniform1f(U.uBeam, P.beam || 0); gl.uniform1f(U.uAge, P.age || 0);
      gl.uniform1f(U.uFront, P.front === undefined ? 1 : P.front); const T = tune(); gl.uniform1f(U.uW0, (P.w0 || 1) * T.size); gl.uniform1f(U.uWE, (P.wE || 1) * T.size); gl.uniform1f(U.uGain, T.strength); gl.uniform1f(U.uSz, T.size); gl.uniform1f(U.uDim, P.dim || 0); gl.uniform1f(U.uLite, P.lite || 0);
      gl.uniform1f(U.uBeat, Math.max(0, Math.min(1, P.beat || 0))); gl.uniform1f(U.uBack, back ? 1 : 0); gl.uniform1f(U.uCA, back ? Math.max(0, Math.min(2, P.ca || 0)) : 0); gl.uniform1f(U.uFlip, P.backFlip ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return back;
    }
    /** a little of the making per call; true once everything is ready (the noise picture: 8 rows a call, about 1 ms; ready in about a second of idle frames) */
    function warm(W, H, ctx) {
      if (failed || lost) return false;
      if (stage === 3) return true;
      try {
        if (parallel && !prog) startLink();
        if (stage === 0) { if (!px) px = new Uint8Array(NOISE * NOISE * 4); for (let i = 0; i < 8 && row < NOISE; i++) noiseRow(px, row++); if (row >= NOISE) stage = 1; return false; }
        if (stage === 1) {
          if(!prog)startLink();
          // LINK_STATUS, locations and shader status can all block the renderer.
          if(parallel&&!gl.getProgramParameter(prog,parallel.COMPLETION_STATUS_KHR))return false;
          build(); stage = 2; return false;
        }
        size(W || 1080, H || 1920, false);
        render({ W: W || 1080, H: H || 1920, t: 1, mouth: [(W || 1080) / 2, (H || 1920) * 0.4], unit: (W || 1080) / 6, charge: 0.5, beam: 0.5, age: 0.2, to: [(W || 1080) / 2, H || 1920], w0: 40, wE: 300, dim: 0.5, lite: 0.5, front: 0.5, beat: 0.5 });      // (unseen: the card makes the program ready)
        if(!parallel)gl.finish(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (!parallel && ctx && ctx.drawImage) { try { ctx.drawImage(cv, 0, 0, W || 1080, H || 1920); } catch (e) { /* nothing */ } }      // (empty: the first copy into the 2D layer is the slow one, done here, unseen)
        stage = 3; return true;
      } catch (e) { failed = true; if (root.console && root.console.warn) root.console.warn(String(e && e.message ? e.message : e)); return false; }
    }
    /** P: { W, H, t, mouth, unit, charge, beam, age, to, front, w0, wE, head: [x, y, rx, ry], hands: [[x, y, r, k]], dim, lite, alpha,
     *       beat (0..1, the music's pulse), back (a canvas of this page to draw through the plasma), backFlip (it is shown mirrored),
     *       shake: [x, y] and ca (0..1.4, the colour split): both only with back } (page pixels) */
    function draw(ctx, P) {
      if (stage !== 3 || lost || failed) return false;
      const b0 = now();
      try {
        size(P.W, P.H, !!P.back); render(P);
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.max(0, Math.min(1, P.alpha === undefined ? 1 : P.alpha));
        ctx.imageSmoothingEnabled = true; ctx.drawImage(cv, 0, 0, P.W, P.H); ctx.restore();
      } catch (e) { failed = true; return false; }
      draws++; ms += (now() - b0 - ms) * 0.1;
      return true;
    }
    /** its graphics context goes back at once (a page may hold about 16); this one draws nothing afterwards */
    function release() { lost = true; try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) { /* gone */ } }
    return { warm, draw, release, ready: () => stage === 3 && !lost && !failed, stats: () => ({ ready: stage === 3 && !lost && !failed, lost, failed, ms, draws, backs, w: cv.width, h: cv.height }), debug: { canvas: cv, gl: () => gl } };
  }
  return { create, noiseRow, vn, NOISE, FS, preload: () => Promise.resolve(null) };
});
