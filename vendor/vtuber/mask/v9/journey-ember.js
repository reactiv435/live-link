// V9 JOURNEY, visual 2: EMBER NEBULA (task J, Dec 4 2026). "Your face bursts into a swirling ember-and-gold galaxy cloud
// that breathes with the bass, then pulls back into your face."
// One full-frame shader in the Mask's HDR scene (mask/v9/journey.js draws it). A galaxy seen at a tilt, built in depth:
//   two sheets of cloud at two distances (the camera drifts, so they slide over each other = parallax), each a
//   two-armed log spiral of domain-warped smoke that turns faster near the middle than at the rim (it really swirls);
//   dark dust lanes cut through the lit cloud (the picture has blacks in it, it is not a glow);
//   a burning core, gold in the middle, ember round it, with a soft bar of light along the galaxy's long axis;
//   embers: streams of sparks thrown outward from the core along the arms, round in the picture at any distance,
//   and a far field of still, twinkling ones behind everything.
// THE MUSIC: the whole cloud swells and its core brightens with the bass (the breath); the swirl's speed is the music's
// energy (journey.js FLOW; no music = a slow turn); every KICK is a wave of light that runs out through the cloud from
// the core: it lights only the smoke it passes (a thin band times the cloud's own density), never the whole frame, so
// no flash ledger entry; the hats are the sparks' glitter. Ember and gold on black; warm colours only (red >= green >= blue).
// PHONE TEXT: the fast things (sparks, the near sheet) are small or at the rim; the middle is the slow, soft core.
(function (root) {
  'use strict';
  const J = root.VTMaskJourney || (typeof require === 'function' ? require('./journey.js') : null);
  if (!J) return;
  const FS = `
  const vec3 DEEP = vec3(0.42, 0.030, 0.012), WARM = vec3(1.0, 0.86, 0.62);
  float fbm2(vec2 x) { return 0.64 * n2(x) + 0.36 * n2(mat2(1.6, 1.2, -1.2, 1.6) * x + vec2(17.3, 9.1)); }
  vec3 ramp(float x) {
    vec3 c = mix(vec3(0.003, 0.0003, 0.0001), vec3(0.55, 0.018, 0.008) * 0.20, smoothstep(0.0, 0.30, x));
    c = mix(c, vec3(1.0, 0.12, 0.015) * 0.30, smoothstep(0.24, 0.56, x));
    c = mix(c, EMB * 0.40, smoothstep(0.50, 0.82, x));
    c = mix(c, GOLD * 0.50, smoothstep(0.80, 1.10, x));
    return mix(c, GOLD * 0.60 + WARM * 0.25, smoothstep(1.10, 1.50, x));
  }
  // sparks in a ring-and-ray grid round the core: round in the picture whatever the distance
  float sparks(vec2 g, float n, float k, float drift, float seed, float keep, float size) {
    float r = length(g), a = atan(g.y, g.x) / TAU + 0.5;
    vec2 c = vec2(a * n, log(r + 0.02) * k - drift), id = floor(c), f = fract(c);
    id.x = mod(id.x, n);
    vec2 h = 0.25 + 0.5 * h22(id + seed);
    float on = step(keep, h21(id + seed * 1.7 + 3.3));
    vec2 d = (f - h) * vec2(TAU * r / n, (r + 0.02) / k);
    float tw = 0.55 + 0.45 * sin(uTime * (2.0 + 5.0 * h.x) + h.y * 40.0);
    float cell = min(TAU * r / n, (r + 0.02) / k);      // (a spark is only drawn where its cell has room for it)
    return on * tw * exp(-dot(d, d) / (size * size)) * smoothstep(size * 4.5, size * 7.0, cell);
  }
  void main() {
    // the burst: the cloud is thrown out of the face, fast, and settles; after that it breathes with the bass
    float burst = 1.0 - exp(-uIn * 1.9), swell = 1.0 + 0.085 * uBreath + 0.02 * sin(uTime * 0.31);
    vec2 p = (vUv - uCentre) * vec2(uAspect, 1.0) * 2.0 / ((0.16 + 0.84 * burst) * swell);
    p = rot(0.62 + 0.05 * sin(uTime * 0.05)) * p;
    vec2 g0 = vec2(p.x, p.y * 1.72);                                   // the galaxy's disc, seen at a tilt
    vec2 cam = vec2(sin(uTime * 0.071), cos(uTime * 0.053)) * 0.11;      // the camera's slow drift
    float r0 = length(g0);
    // the kicks: waves of light that run out from the core through the cloud
    float wave = 0.0;
    for (int i = 0; i < 8; i++) {
      float age = uKick[i].x, s = uKick[i].y, d = (r0 - (0.10 + age * 1.15)) * 7.0;
      wave += exp(-d * d) * s * exp(-age * 1.5) * step(age, 2.4);
    }
    wave = min(wave, 1.3);
    // far behind: the dark, a breath of red haze, still sparks
    vec3 col = vec3(0.004, 0.0006, 0.0003) + DEEP * 0.012 * n2(p * 0.9 + 4.0) * exp(-r0 * 0.35);
    vec2 sc = vUv * vec2(uAspect, 1.0) * 46.0, sid = floor(sc), sf = fract(sc) - 0.5;
    vec2 sh = h22(sid + 9.1);
    float star = step(0.90, sh.x) * exp(-dot(sf - (sh - 0.5) * 0.6, sf - (sh - 0.5) * 0.6) * 90.0) * (0.5 + 0.5 * sin(uTime * (1.0 + 3.0 * sh.y) + sh.x * 60.0));
    col += mix(EMB, WARM, sh.y) * star * 0.30;
    // two sheets of cloud, a far one and a near one (the frame's budget: every sheet is about 22 noise reads a pixel)
    float cover = 0.0;
    for (int i = 0; i < 2; i++) {
      if (i == 0 && uQ < 0.5) continue;      // (lighter: the near sheet alone)
      float fi = float(i) * 2.0, sc2 = 0.78 + 0.26 * fi;
      vec2 g = g0 / sc2 + cam * (fi - 1.0) * 0.6;
      float r = length(g), a = atan(g.y, g.x);
      float turn = uFlow * (0.13 + 0.05 * fi) / (0.35 + r) + uTime * 0.012;      // the middle turns faster than the rim
      float sw = a + log(r + 0.07) * (1.75 - 0.2 * fi) - turn + fi * 2.1;
      vec2 w = vec2(cos(sw), sin(sw)) * (r * 2.6 + 0.55) + fi * 13.7 + uSeed * 0.37;
      vec2 wp = w + 1.25 * vec2(fbm3(w * 0.85 + vec2(0.0, uTime * 0.021)), fbm3(w * 0.85 + vec2(5.2, -uTime * 0.017)));
      float den = fbm(wp * 1.45) * 0.50 + fbm(g * 2.1 + wp * 0.45 + fi * 5.1) * 0.50;      // the spiral's smoke, broken up by smoke that does not follow it
      float arms = 0.5 + 0.5 * cos(sw * 2.0 + 1.5 * n2(w * 0.6));
      float body = exp(-r * r * (0.62 - 0.10 * fi)) * (0.34 + 0.86 * arms * arms);
      float fil = 1.0 - abs(2.0 * fbm3(wp * 1.6 + g * 3.1 + 3.3) - 1.0);      // fine filaments in the smoke
      float d = smoothstep(0.40, 0.76, den * (0.60 + 1.15 * body)) * (0.55 + 0.45 * fil) * smoothstep(0.02, 0.22, r);      // (the spiral's own pinch is left to the core's light)
      // dust: dark veins through the lit smoke
      float dn = fbm2(wp * 2.6 + 7.7), lane = smoothstep(0.80, 0.985, 1.0 - abs(2.0 * dn - 1.0)) * smoothstep(0.15, 0.6, d);
      float heat = d * (0.24 + 0.60 * body) * (0.45 + 1.0 * den) * (0.50 + 0.70 * fil * fil) + 0.34 * exp(-r * 2.8) * (0.6 + 0.9 * uBreath) + wave * d * 0.45;
      vec3 c = ramp(heat * (1.0 - 0.80 * lane)) * (0.40 + 0.85 * d) * (1.0 - 0.72 * lane);
      float al = d * (0.58 + 0.14 * fi) * (1.0 - 0.3 * lane);
      col = col * (1.0 - al * 0.82) + c * al * (0.62 + 0.30 * fi);
      cover = max(cover, d);
    }
    // star dust: thousands of small suns, thick where the smoke is thick (the arms), turning with it
    if (uQ > 0.5) {
      float rs = length(g0), as = atan(g0.y, g0.x) - uFlow * 0.10 / (0.35 + rs) - uTime * 0.012;
      vec2 gs = vec2(cos(as), sin(as)) * rs * 58.0, si = floor(gs), sf2 = fract(gs) - 0.5;
      vec2 hs = h22(si + 31.7);
      vec2 dd = sf2 - (hs - 0.5) * 0.7;
      float tw = 0.6 + 0.4 * sin(uTime * (1.5 + 4.0 * hs.x) + hs.y * 50.0);
      float dust = step(0.55, hs.y) * exp(-dot(dd, dd) * (60.0 + 220.0 * hs.x)) * tw;
      col += mix(EMB, WARM, hs.x * hs.x) * dust * (0.05 + 0.9 * cover * cover) * (0.55 + 0.5 * uHigh + 0.5 * wave) * exp(-rs * 0.5);
    }
    // the core: a bar of light along the long axis, gold in the middle
    vec2 gc = g0;
    float rc = length(gc * vec2(0.62, 1.0)), core = exp(-rc * rc * 26.0), halo = exp(-rc * 3.4);
    float beat = 0.72 + 0.75 * uBreath + 0.22 * uKickE;
    col += (EMB * 0.030 * halo + GOLD * 0.30 * core + WARM * 0.50 * core * core * core) * beat;
    // the light of a wave on the smoke it is passing (and a thread of it on the dark between)
    col += (GOLD * 0.20 + EMB * 0.16) * wave * (0.04 + 0.85 * cover) * exp(-r0 * 0.55);
    // embers thrown out from the core along the arms: three sizes, three speeds
    float fl = uFlow * 0.55, hat = 0.35 + 1.6 * uHigh + 0.5 * uKickE;
    float e1 = sparks(g0 + cam * 0.5, 26.0, 5.0, fl, 1.7, 0.66, 0.011);
    float e2 = sparks(rot(0.7) * g0 + cam * 1.0, 17.0, 3.4, fl * 1.5, 5.3, 0.72, 0.016);
    float e3 = sparks(rot(1.9) * g0 * 0.8 + cam * 1.9, 9.0, 2.0, fl * 2.3, 8.9, 0.80, 0.030);
    col += (GOLD * 0.9 + WARM * 0.3) * e1 * hat * 0.8 + (EMB * 0.9 + GOLD * 0.4) * e2 * hat * 0.55;
    col += EMB * (0.5 + 0.4 * uBreath) * e3 * 0.45 * smoothstep(0.5, 1.4, r0);      // the near ones, soft, at the rim
    // the burst's first moment: a shell of ember round the face that runs out of the frame
    float sh0 = (length(p) * (0.16 + 0.84 * burst) - uIn * 2.1) * 4.0;
    col += (EMB * 0.45 + GOLD * 0.2) * exp(-sh0 * sh0) * exp(-uIn * 2.2);
    // the frame's own edge falls to the dark
    vec2 e = vUv - 0.5; col *= 1.0 - 0.55 * smoothstep(0.35, 0.95, dot(e, e) * 2.6);
    o = vec4(min(max(col, vec3(0.0)), vec3(4.0)), 1.0);
  }`;
  J.register('ember', { label: 'Ember nebula', tf: 'embers', fs: FS, about: 'Your face bursts into a swirling ember-and-gold galaxy cloud that breathes with the bass.' });
})(typeof window !== 'undefined' ? window : globalThis);
