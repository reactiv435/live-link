// V9 JOURNEY, visual 1: WORMHOLE DIVE (task J, Dec 4 2026). "Your face tears open into a crimson tunnel; the camera flies
// through it, rings flash on the kick, then your face reforms at the end."
// One full-frame shader in the Mask's HDR scene (mask/v9/journey.js draws it). A real tunnel, not a spiral picture: every
// pixel is solved to a place on the wall of a throat that BENDS (its axis is a path through space; the far end swings as
// the camera follows it), TWISTS and breathes (three lobes that turn along its length, wider on the bass). On that wall:
//   plating with relief lit from the far light, ember veins that run its length, chrome ribs in broken arcs, fast glints;
//   a second, nearer skin of thin plasma threads that moves faster than the wall (parallax = depth);
//   the light at the end, ember and gold, with slow rays; fog that takes the far wall into it.
// THE MUSIC: the flight's speed is the music's energy (journey.js FLOW: it never stops; no music = a slow glide); the
// veins and the far light breathe with the bass; the glints are the hats; every KICK is a ring of gold light born at the
// far end that rushes down the throat past the camera, lighting the wall as it goes. A ring is a thin band (never the
// whole frame), so no flash ledger entry; its light is capped below.
// PHONE TEXT: the fast part is the near wall = the frame's edges; the middle is the far, slow, foggy end.
(function (root) {
  'use strict';
  const J = root.VTMaskJourney || (typeof require === 'function' ? require('./journey.js') : null);
  if (!J) return;
  const FS = `
  const float SPEED = 3.0, BEND = 0.85;
  float pn(vec2 x, float per) {
    vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
    return mix(mix(h21(vec2(x0, i.y)), h21(vec2(x1, i.y)), f.x), mix(h21(vec2(x0, i.y + 1.0)), h21(vec2(x1, i.y + 1.0)), f.x), f.y);
  }
  float pfbm(vec2 x, float per) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * pn(x, per); x = x * 2.0 + vec2(0.0, 7.3); per *= 2.0; a *= 0.5; } return s; }
  float pfbm2(vec2 x, float per) { return 0.62 * pn(x, per) + 0.38 * pn(x * 2.0 + vec2(0.0, 7.3), per * 2.0); }
  vec2 path(float z) { return vec2(sin(z * 0.21) * 1.1 + sin(z * 0.083 + 1.3) * 1.6, cos(z * 0.17 + 0.5) * 0.9 + sin(z * 0.061) * 1.3) * BEND; }
  float throat(float a, float v) { return 1.0 + 0.17 * sin(a * 3.0 + v * 0.33) + 0.09 * sin(a * 5.0 - v * 0.21 + 1.7) + 0.05 * sin(a * 2.0 + v * 0.11) + 0.10 * uBreath; }
  void main() {
    // the dive: it starts pulled back and fast (the face has just torn open) and settles into the flight
    float dive = exp(-uIn * 1.5);
    vec2 p = (vUv - uCentre) * vec2(uAspect, 1.0) * 2.0 * (1.0 + 0.45 * dive);
    float Zc = uFlow * SPEED + 5.0 * (1.0 - dive), Zn = mod(Zc, 1024.0);
    float roll = 0.35 * sin(uTime * 0.11) + Zc * 0.021;
    p = rot(roll) * p;
    vec2 P0 = path(Zc), aim = (path(Zc + 0.6) - P0) / 0.6;      // where the camera looks: along the path
    // the wall under this pixel: depth z along the throat (a damped fixed point), angle a round it
    float z = 1.0 / max(length(p), 0.02), a = 0.0; vec2 q = p;
    for (int i = 0; i < 4; i++) {
      if (i == 3 && uQ < 0.5) break;      // (lighter: one round less)
      q = p - ((path(Zc + z) - P0) / z - aim);
      a = atan(q.y, q.x);
      z = mix(z, throat(a, Zc + z) / max(length(q), 0.012), 0.75);
    }
    float zr = z; z = min(z, 13.0);      // past this the throat's turns fold over each other: the light at the end takes it from there
    float u = a / TAU + 0.5, v = z + Zn, lq = length(q);
    float fog = exp(-z * 0.15), near = smoothstep(0.6, 1.7, z);
    // the kicks: rings of light that run from the far end to the camera
    float ring = 0.0, ringHot = 0.0, lz = log(z);
    for (int i = 0; i < 8; i++) {
      float age = uKick[i].x, s = uKick[i].y;
      float zk = 11.0 * exp(-age * 2.0), d = (lz - log(zk)) * 9.0;
      float g = exp(-d * d) * s * exp(-age * 0.8) * step(age, 2.2);
      ring += g; ringHot += g * exp(-d * d * 6.0);
    }
    ring = min(ring, 1.6); ringHot = min(ringHot, 1.4);
    // the wall: dark plates in relief (some cut again into smaller ones), lit from the far end; hot seams between them
    float h0 = pfbm(vec2(u * 14.0, v * 0.55), 14.0), h1 = pfbm2(vec2(u * 14.0, (v + 0.35) * 0.55), 14.0), h0b = pfbm2(vec2(u * 14.0, v * 0.55), 14.0);
    float lit = clamp((h1 - h0b) * 9.0 + 0.4, 0.0, 1.5);
    vec2 pc = vec2(u * 16.0, v * 0.5), pid = floor(pc), pf = fract(pc);
    pid.x = mod(pid.x, 16.0);
    float ph = h21(pid + 3.1);
    if (ph > 0.45) { vec2 sub = ph > 0.75 ? vec2(2.0, 2.0) : vec2(1.0, 3.0); vec2 sp = pf * sub; pid = pid * 3.0 + floor(sp) + 0.37; pf = fract(sp); pc *= sub; }
    float plate = h21(pid + 7.7), fw = fwidth(pc.x) + fwidth(pc.y);
    vec2 e2 = min(pf, 1.0 - pf);
    float edge = min(e2.x, e2.y), seam = smoothstep(0.02 + fw, 0.06 + fw * 2.0, edge), bevel = smoothstep(0.16, 0.05, edge) * seam;
    float grain = pn(vec2(u * 160.0, v * 2.6), 160.0);
    vec3 WALL = vec3(1.0, 0.028, 0.045);
    vec3 col = WALL * (0.008 + 0.075 * lit * (0.25 + 0.95 * plate) * (0.65 + 0.7 * grain)) * seam;
    col += (CHR * 0.10 + WALL * 0.05) * bevel * lit * (0.4 + 0.8 * plate);                 // the plates' worn edges catch the far light
    float run = 0.5 + 0.5 * sin(v * 1.3 - uFlow * 7.0 + plate * 6.0);                       // light that runs down the seams with the flight
    col += mix(WALL, EMB, 0.12 * run) * (1.0 - seam) * (0.16 + 0.6 * pow(run, 4.0) * (0.3 + uMus) + 0.9 * ring);
    // ember veins that run the length of the throat over the plates; they breathe with the bass and light up under a ring
    float vn = pfbm(vec2(u * 7.0 + 0.5 * h0, v * 0.26 - uTime * 0.04), 7.0), ridge = 1.0 - abs(2.0 * vn - 1.0);
    float vein = pow(ridge, 26.0), veinGlow = pow(ridge, 7.0);
    float pulse = 0.4 + 1.2 * uBreath + 0.3 * uMus + 0.9 * ring;
    col += WALL * veinGlow * 0.085 * pulse;
    col += mix(WALL, EMB, 0.65 * vein * vein) * vein * 1.7 * pulse;
    // chrome ribs: raised bands in broken arcs, each turning its own way; they answer the kick
    float rv = v * 0.5, rid = floor(rv + 0.5), rs = rv - rid, rd = abs(rs), rw = 0.05 + fwidth(rv);
    float spin = uTime * (0.03 + 0.05 * h11(rid + 2.0)) * (h11(rid) > 0.5 ? 1.0 : -1.0);
    float arc = smoothstep(0.36, 0.42, pn(vec2((u + spin) * 9.0, rid * 3.7), 9.0));
    float band = smoothstep(rw, rw * 0.7, rd) * arc, face2 = clamp(0.5 - rs / rw * 0.5, 0.0, 1.0);      // its far-facing side is the lit one
    col = mix(col, CHR * (0.012 + 0.11 * face2 * face2 * face2) + WALL * 0.02, band * smoothstep(0.8, 1.6, z));
    float lip = smoothstep(rw * 0.28, 0.0, abs(rd - rw * 0.62)) * arc;
    col += (CHR * 0.6 + GOLD * 0.2) * lip * (0.42 + 1.1 * uKickE + 1.5 * ring) * smoothstep(0.9, 1.9, z);
    col += WALL * exp(-rd * rd * 90.0) * arc * (0.10 + 0.5 * uKickE + 0.6 * ring);
    // the ring's own light on the wall
    col += (GOLD * 0.75 + EMB * 0.6) * ringHot * 1.15 + WALL * ring * 0.3;
    // fast glints that streak past: the hats
    if (uQ > 0.5) {      // (lighter: without the glints and the nearer skin)
    vec2 sc = vec2(u * 52.0, (v + uFlow * 6.0) * 0.5), sid = floor(sc), sf = fract(sc);
    sid.x = mod(sid.x, 52.0);
    float sh = h21(sid + 11.7), streak = step(0.90, sh) * smoothstep(0.16, 0.02, abs(sf.x - 0.5)) * smoothstep(0.0, 0.25, sf.y) * smoothstep(1.0, 0.5, sf.y);
    col += mix(CHR, GOLD, h21(sid + 4.4)) * streak * (0.12 + 1.2 * uHigh) * smoothstep(1.3, 2.6, z);
    }
    // fog: the far wall goes into the dark, then the light at the end
    col = col * fog * (0.35 + 0.65 * near) + WALL * 0.010 * (1.0 - fog);
    // a nearer skin of thin plasma threads, faster than the wall
    if (uQ > 0.5) {
    float z2 = 0.52 * throat(a + 0.6, Zc * 1.5 + z * 0.5) / max(lq, 0.012), v2 = z2 + mod(Zc * 1.7, 1024.0);
    float tn = pfbm2(vec2(u * 6.0 + v2 * 0.03, v2 * 0.42), 6.0), thread = pow(1.0 - abs(2.0 * tn - 1.0), 30.0);
    col += mix(WALL, EMB, 0.2) * thread * exp(-z2 * 0.16) * smoothstep(0.35, 1.2, z2) * (0.14 + 0.5 * uMus + 0.5 * ring);
    }
    // the light at the end of the throat: a small burning iris with slow rays, in the dark the fog leaves
    vec2 qe = p - ((path(Zc + 12.0) - P0) / 12.0 - aim);      // where the throat's far end sits on the picture
    float ce = length(qe) * 7.0, far = max(smoothstep(11.0, 13.0, zr), smoothstep(1.15, 0.8, ce));
    float rays = pow(pn(vec2(u * 28.0 + uTime * 0.02, 1.5), 28.0), 3.0) * 0.6 + pow(pn(vec2(u * 11.0 - uTime * 0.013, 4.5), 11.0), 2.0) * 0.4;
    float iris = smoothstep(1.1, 0.15, ce), hotc = exp(-ce * ce * 5.0);
    vec3 endL = (mix(WALL, EMB, 0.55) * (0.45 + 0.5 * rays) * iris + (EMB * 1.1 + GOLD * 0.5) * hotc) * (0.75 + 0.8 * uBreath + 0.3 * uKickE);
    col = mix(col, endL, far);
    col += mix(WALL, EMB, 0.3) * exp(-length(q) * 6.5) * (0.05 + 0.40 * rays) * (0.6 + 0.9 * uBreath);
    // the dive's first moment: the mouth of the tear, a rim of ember round the frame that falls behind
    col += EMB * dive * 0.35 * smoothstep(0.7, 1.6, length(p));
    o = vec4(min(max(col, vec3(0.0)), vec3(4.0)), 1.0);
  }`;
  J.register('wormhole', { label: 'Wormhole', tf: 'portal', fs: FS, about: 'Your face tears open into a crimson tunnel; the camera flies through it, rings flash on the kick.' });
})(typeof window !== 'undefined' ? window : globalThis);
