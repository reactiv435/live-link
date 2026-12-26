// V9 JOURNEY, visual 3: LIQUID CHROME (task J, Dec 4 2026). "Your face melts into a chrome-and-crimson liquid ocean that
// ripples and splashes to the music."
// One full-frame shader in the Mask's HDR scene (mask/v9/journey.js draws it). A real sea seen from just above it, to a
// horizon: every pixel under the horizon is a ray that is walked onto a moving surface of liquid metal (swell + chop +
// the rings of the kicks), and what is drawn there is the surface's MIRROR of a black studio sky: a crimson sun sitting
// on the horizon where the face was, long chrome strip lights overhead, a gold line at the world's edge. The liquid is
// two metals that never mix: chrome, and crimson lacquer drawn through it in slow marbled streaks.
// THE MUSIC: the swell's height is the bass (the breath), the sea's speed the music's energy (journey.js FLOW; no music =
// a slow glassy roll); every KICK drops a ring into the sea (a real ripple in the surface, so the mirror bends with it)
// and throws up a crown of chrome drops on ballistic arcs; the hats are the glitter on the crests. Nothing lights the
// whole frame (a ripple only bends what is already there), so no flash ledger entry. Chrome and crimson on black; the
// chrome is warm (red >= green >= blue), never blue.
// PHONE TEXT: the big moving shapes are the near waves = the bottom edge; the middle is the far, calm, slow sea.
(function (root) {
  'use strict';
  const J = root.VTMaskJourney || (typeof require === 'function' ? require('./journey.js') : null);
  if (!J) return;
  const FS = `
  const vec3 LAC = vec3(0.95, 0.022, 0.035);
  float amp() { return 0.060 + 0.095 * uBreath + 0.035 * uMus; }
  // where a kick lands on the sea (the same place all its life: its birth time picks it)
  vec2 dropAt(float age, float k) {
    float born = floor((uTime - age) * 2.0 + 0.5);
    vec2 h = h22(vec2(born, k * 7.3 + uSeed));
    return vec2((h.x - 0.5) * 5.0, 2.6 + h.y * 6.5);
  }
  vec4 gDrop[5];      // the last five kicks' rings (older ones have run out of the picture), worked out once a pixel: where it landed (xy), how far its front has run (z), its strength now (w; 0 = none)
  void drops() {
    for (int i = 0; i < 5; i++) {
      float age = uKick[i].x, st = uKick[i].y;
      gDrop[i] = age > 3.0 || st <= 0.0 ? vec4(0.0) : vec4(dropAt(age, 0.0), age * 2.3, st * exp(-age * 1.1));
    }
  }
  float rings(vec2 x) {
    float s = 0.0;
    for (int i = 0; i < 5; i++) {
      if (gDrop[i].w <= 0.0) continue;
      float d = length(x - gDrop[i].xy), e = d - gDrop[i].z;
      if (abs(e) > 1.7) continue;
      s += gDrop[i].w * sin(e * 9.0) * exp(-e * e * 1.6) / (1.0 + d * 0.35);
    }
    return s;
  }
  float sea(vec2 x, float t) {
    float h = 0.0;
    h += 0.55 * sin(dot(x, vec2(0.52, 0.85)) * 1.05 + t * 1.10);
    h += 0.32 * sin(dot(x, vec2(-0.74, 0.67)) * 1.85 + t * 1.55 + 1.7);
    h += 0.20 * sin(dot(x, vec2(0.95, 0.31)) * 3.10 + t * 2.05 + 4.1);
    h += 0.13 * sin(dot(x, vec2(-0.28, 0.96)) * 5.30 + t * 2.70 + 0.6);
    return h;
  }
  float height(vec2 x, float t, float detail) {
    float a = amp();
    vec2 xw = x;
    if (uQ > 0.5) xw += 0.35 * vec2(n2(x * 0.4 + t * 0.05), n2(x * 0.4 - t * 0.04 + 9.0));      // (lighter: the swell unbent)
    float h = a * sea(xw, t);
    if (detail > 0.0) h += a * 0.55 * (fbm3(x * 1.7 + vec2(t * 0.22, -t * 0.16)) - 0.5) * detail;
    return h + 0.075 * rings(x);
  }
  // the sky the metal mirrors: black, a crimson sun on the horizon, chrome strip lights overhead, a gold edge
  vec3 sky(vec3 d, float sunX, float mirror) {
    float up = max(d.y, 0.0), az = d.x / max(length(d.xz), 1e-3);
    float ds = length(vec2((az - sunX) * 1.05, up * 1.5));
    float glow = 0.55 + 0.5 * uBreath;
    vec3 c = vec3(0.0035, 0.0006, 0.0004);
    c += LAC * (0.34 * exp(-ds * ds * 34.0) + 0.016 * exp(-ds * 3.6)) * glow;                    // the sun and its haze
    c += (LAC * 0.5 + EMB * 0.30 + GOLD * 0.10) * exp(-ds * ds * 170.0) * glow;                                 // its hot heart
    c += (GOLD * 0.045 + LAC * 0.05) * exp(-up * 34.0);                                           // the world's edge
    // strip lights: long soft chrome bars across the sky, drifting; broken by slow cloud so they are never a flat wash
    float bars = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i), y0 = 0.30 + 0.21 * fi, wob = 0.05 * sin(az * 2.3 + uTime * 0.11 + fi * 2.0);
      bars += smoothstep(0.030, 0.014, abs(up - y0 - wob)) * (0.55 + 0.45 * sin(az * 3.1 + fi * 1.9 + uTime * 0.07)) * (1.0 - 0.25 * fi);
    }
    float cloud = smoothstep(0.30, 0.75, 0.64 * n2(vec2(az * 2.2 + uTime * 0.02, up * 5.0)) + 0.36 * n2(vec2(az * 5.1 - uTime * 0.03, up * 11.0 + 3.0)));
    c += CHR * bars * (0.12 + 0.88 * cloud) * 0.62 * mirror;      // (the strip lights are seen only in the metal: the sky itself stays black)
    c += CHR * (0.010 * smoothstep(0.55, 1.0, up) + 0.030 * smoothstep(0.03, 0.40, up) * (0.4 + 0.6 * cloud)) * mirror;                                              // the dome's own faint light
    return c;
  }
  void main() {
    // the melt: the picture starts high over a wild sea (the face has just run down into it) and settles low and calm
    float melt = exp(-uIn * 1.35);
    drops();
    vec2 uv = (vUv - vec2(uCentre.x, uCentre.y + 0.035)) * vec2(uAspect, 1.0);
    uv = rot(0.035 * sin(uTime * 0.21) + 0.02 * sin(uTime * 0.13 + 1.0)) * uv;      // the boat's slow roll
    float camH = 0.62 + 0.9 * melt + 0.05 * sin(uTime * 0.33);
    vec3 ro = vec3(0.0, camH, 0.0), rd = normalize(vec3(uv.x, uv.y - 0.02 - 0.25 * melt, 0.95));
    float t = uFlow * 0.9, sunX = 0.0;
    vec3 col;
    if (rd.y > -0.0015) col = sky(rd, sunX, 0.0) * (0.9 + 0.1 * smoothstep(0.0, 0.2, rd.y));
    else {
      // onto the surface: the flat sea first, then two closer looks at the swell's real height there (the chop only bends the mirror)
      float dist = ro.y / -rd.y;
      vec2 x = ro.xz + rd.xz * dist; x.y += t * 0.55;
      float detail = 1.0 / (1.0 + dist * 0.10);
      for (int i = 0; i < 2; i++) {
        if (i == 1 && uQ < 0.5) break;      // (lighter: one look)
        float h = amp() * sea(x, t) * (1.0 + 2.2 * melt);
        dist = (ro.y - h) / -rd.y;
        x = ro.xz + rd.xz * dist; x.y += t * 0.55;
      }
      float eps = 0.012 + dist * 0.012, k = 1.0 + 2.2 * melt;
      float h0 = height(x, t, detail) * k, hx = height(x + vec2(eps, 0.0), t, detail) * k, hz = height(x + vec2(0.0, eps), t, detail) * k;
      vec3 n = normalize(vec3(-(hx - h0) / eps, 1.0, -(hz - h0) / eps));
      n = normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(5.0, 26.0, dist) * 0.93));      // the far sea is a calm sheet (no shimmer behind the text)
      vec3 rf = reflect(rd, n); rf.y = abs(rf.y) + 0.002;
      float fres = pow(1.0 - max(dot(-rd, n), 0.0), 4.0);
      // two metals: chrome, and crimson lacquer marbled through it (carried along with the sea)
      vec2 mx = x * 0.42;
      if (uQ > 0.5) mx += 0.9 * vec2(n2(x * 0.45 + vec2(t * 0.05, 0.0)), n2(x * 0.45 + vec2(4.0, -t * 0.04)));
      else mx += 0.45 * vec2(sin(x.y * 0.5 + t * 0.05), cos(x.x * 0.5 - t * 0.04)) + 0.45;
      float mar = fbm3(mx * 1.3) * 1.14, lac = smoothstep(0.53, 0.60, mar) * (1.0 - smoothstep(0.66, 0.72, mar));
      lac = max(lac, smoothstep(0.40, 0.31, mar) * 0.9);
      vec3 env = sky(rf, sunX, 1.0);
      vec3 tint = mix(CHR, LAC * 0.62, lac * 0.95);
      col = env * tint * (0.86 + 0.5 * fres);
      col += LAC * 0.020 * lac * (0.4 + 0.6 * n.y);                                              // the lacquer's own depth of colour
      col += LAC * 0.008 * smoothstep(0.0, -0.10, h0 / k);                                       // the troughs keep a red dark
      // glitter on the crests: the hats
      float crest = smoothstep(0.02, 0.10, h0 / k) * (1.0 - n.y) * 14.0;
      vec2 gc = x * 38.0, gi = floor(gc);
      float gl = step(0.86, h21(gi + floor(uTime * 7.0) * 0.37)) * smoothstep(0.5, 0.1, length(fract(gc) - 0.5));
      col += (CHR * 0.9 + GOLD * 0.3) * gl * crest * (0.10 + 1.5 * uHigh) * smoothstep(2.5, 5.0, dist) / (1.0 + dist * 0.2);      // (far enough to be points, never dots in the near water)
      // the ripple's lip catches the light for a moment
      col += (CHR * 0.5 + LAC * 0.3) * max(rings(x), 0.0) * 0.35 / (1.0 + dist * 0.12);
      // the far sea goes into the horizon's haze
      float far = 1.0 - exp(-dist * 0.035);
      col = mix(col, (LAC * 0.030 + GOLD * 0.008) * (0.6 + 0.5 * uBreath), far * far);
    }
    // the splashes: every kick throws a crown of drops up from where it landed; each is a small mirror ball.
    // (The loop only FINDS the drop over this pixel, the cheap part; the ball is shaded once, after it.)
    vec3 best = vec3(0.0, 0.0, 2.0); float bh = 0.0;
    for (int i = 0; i < 4; i++) {
      float age = uKick[i].x, st = uKick[i].y;
      if (age > 1.6 || st <= 0.05 || (i > 1 && uQ < 0.5)) continue;      // (lighter: the last two kicks' crowns)
      vec2 at = gDrop[i].xy;
      for (int j = 0; j < 4; j++) {
        vec2 hj = h22(at * 3.1 + float(j) * 5.7);
        float vy = (2.4 + 1.8 * hj.x) * (0.6 + 0.5 * st), ang = hj.y * TAU, sp = 0.55 + 0.6 * hj.x;
        vec3 v = vec3(at.x + cos(ang) * sp * age, vy * age - 4.6 * age * age, at.y + sin(ang) * sp * age) - ro;
        // (the same camera as the sea: the drop on the picture)
        vec2 sp2 = v.xy / v.z * 0.95 + vec2(0.0, 0.02 + 0.25 * melt);
        float rad = (0.085 + 0.065 * hj.y) * (0.7 + 0.5 * st) / v.z * (1.0 - 0.35 * age);
        vec2 dd = (uv - sp2) / rad; float d2 = dot(dd, dd) + step(v.y + ro.y, -0.02) * 9.0;      // (under the sea = no drop)
        if (d2 < best.z) { best = vec3(dd, d2); bh = hj.x; }
      }
    }
    if (best.z < 1.0) {
      float d2 = best.z;
      vec3 nb = vec3(best.xy, -sqrt(1.0 - d2)), rb = reflect(vec3(0.0, 0.0, 1.0), nb); rb.y = abs(rb.y);
      // (its own small mirror of the sky, without the sky's clouds: the sun low in front, the strip lights as two bands)
      float bu = rb.y, bs = length(vec2(rb.x / max(length(rb.xz), 1e-3), bu * 1.5));
      vec3 bsky = LAC * 0.34 * exp(-bs * bs * 30.0) * (0.55 + 0.5 * uBreath) + CHR * 0.30 * (smoothstep(0.05, 0.01, abs(bu - 0.33)) + 0.7 * smoothstep(0.05, 0.01, abs(bu - 0.58))) + CHR * 0.02 * smoothstep(0.03, 0.4, bu);
      vec3 ball = bsky * mix(CHR, LAC, step(0.6, bh) * 0.8) * 1.5 + CHR * 0.05 * (0.4 + 0.6 * nb.y)
        + CHR * 0.9 * pow(max(dot(nb, normalize(vec3(-0.4, 0.7, -0.6))), 0.0), 40.0) + LAC * 0.25 * pow(1.0 - sqrt(1.0 - d2), 2.0);
      col = mix(col, ball, smoothstep(1.0, 0.82, d2));
    }
    // the melt's first moment: the face's red runs down the picture into the sea
    col += LAC * 0.14 * melt * melt * smoothstep(0.35, -0.5, uv.y) * (0.5 + 0.5 * fbm3(vec2(uv.x * 6.0, uv.y * 1.5 + uIn * 2.0)));
    vec2 e = vUv - 0.5; col *= 1.0 - 0.45 * smoothstep(0.4, 1.0, dot(e, e) * 2.4);
    o = vec4(min(max(col, vec3(0.0)), vec3(4.0)), 1.0);
  }`;
  J.register('chrome', { label: 'Liquid chrome', tf: 'shatter', fs: FS, about: 'Your face melts into a chrome-and-crimson liquid ocean that ripples and splashes to the music.' });
})(typeof window !== 'undefined' ? window : globalThis);
