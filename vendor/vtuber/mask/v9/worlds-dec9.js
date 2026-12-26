// DEC 9 WORLDS (evolution week, show Dec 12): new worlds for the Mask, added to mask/v9/worlds.js's list with
// VTMaskWorlds.add(). Nothing here runs, compiles or loads until one of them is picked.
//
// HOW THEY ARE MADE. Each set is BUILT in Blender from Meshy hero models (tools/dec9/blender_worlds.py) and rendered
// with Cycles: real volumetric water, shadows, reflections. It is rendered once per LIGHT GROUP (the floor tiles in
// three groups, the stage, the shafts from the surface, the jellyfish) and packed (tools/dec9/pack_worlds.py). The
// page adds the groups back together, each with a gain and a colour of its own that the MUSIC drives: the kick really
// relights the set (its reflections, its haze, the light on the columns), which no overlay can fake. On top of the
// plate, live: the crowd (two sets that jump on alternate beats), laser beams placed in the set's own 3D space, bubble
// columns off the floor on the kicks, drifting jellyfish, marine snow, the water's own wobble with the bass, and on
// the DROP a whale passes overhead and its shadow crosses the whole room.
//
// WHAT THE SONG IS DOING (SHOW below): pure and stateful, stepped once a frame from the numbers worlds.js already has
// (bass, level, high, the last kicks, the big hit). It gives every world here: the energy against the song's own
// full (0..1), a build (0..1 while the bass is away), the DROP (its age in seconds), the section count (each drop
// starts a new one: the worlds change colour with it), a travel distance (speed follows the energy, so tunnels and
// roads never jump), and a count of the kicks.
(function (root) {
  'use strict';
  const Wd = root.VTMaskWorlds;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

  const SHOW = {
    make() { return { t: -1, fast: 0, slow: 0, hi: 0.2, bassHi: 0.2, rel: 0, quiet: 0, armed: -1e9, dropAt: -1e9, sect: 0, travel: 0, build: 0, beatN: 0, lastAge: 99, seed: 0.37, kickAt: -1e9 }; },
    /** e = worlds.js's env (bass, mid, high, level, kick[16] = age, strength x 8); hit = the big hit's strength this frame (0 = none) */
    step(st, t, e, hit) {
      t = num(t, 0); let dt = st.t < 0 ? 0 : t - st.t; st.t = t;
      if (!(dt > 0)) dt = 0; if (dt > 0.5) { dt = 0; st.quiet = 0; st.armed = -1e9; }      // the tab slept: that is not music
      const en = 0.40 * num(e.level, 0) + 0.35 * num(e.bass, 0) + 0.25 * num(e.high, 0);
      st.fast += (en - st.fast) * (1 - Math.exp(-dt / 0.25)); st.slow += (en - st.slow) * (1 - Math.exp(-dt / 4));
      st.hi = Math.max(st.hi * Math.exp(-dt / 25), st.fast, 0.2);
      st.bassHi = Math.max(st.bassHi * Math.exp(-dt / 25), num(e.bass, 0), 0.2);
      const rel = clamp(st.fast / st.hi, 0, 1); st.rel += (rel - st.rel) * (1 - Math.exp(-dt / 0.6));
      let age = 99, str = 0; for (let i = 0; i < 8; i++) { const a = num(e.kick[i * 2], 99); if (a < age) { age = a; str = num(e.kick[i * 2 + 1], 0); } }
      const kicked = age < st.lastAge - 0.03 && str > 0.05; st.lastAge = age;
      if (kicked) { st.beatN++; st.kickAt = t; }
      const thin = num(e.bass, 0) < 0.45 * st.bassHi || rel < 0.6;
      st.quiet = thin ? st.quiet + dt : Math.max(0, st.quiet - dt * 3);
      if (st.quiet > 0.9) st.armed = t + 2.0;
      const bt = st.quiet > 0.9 ? Math.min(1, st.quiet / 4) : 0; st.build += (bt - st.build) * (1 - Math.exp(-dt / (bt > st.build ? 0.5 : 0.15)));
      const big = num(hit, 0), strong = (kicked && str > 0.55) || big > 0;
      const since = t - st.dropAt;
      if ((strong && rel > 0.75 && t < st.armed && since > 8) || (big > 0.7 && since > 24 && rel > 0.7)) {
        st.dropAt = t; st.sect++; st.seed = (st.seed * 7.13 + 0.61) % 1; st.armed = -1e9; st.quiet = 0;
      }
      st.travel += dt * (0.25 + 1.3 * st.rel + 0.9 * Math.exp(-Math.max(0, t - st.dropAt) / 1.5));
      return st;
    },
  };
  /** every world here: its own state of the song, and the two uniforms the shaders read */
  function extraOf() {
    const st = SHOW.make(), show = [0, 0, 0, 0], drop = [99, 0, 0, 0];
    const fn = (P, x, e, clock) => {
      SHOW.step(st, clock, e, x && x.A ? x.A.hit : 0);
      if (typeof root.__dec9DropT === 'number' && clock >= root.__dec9DropT) { root.__dec9DropT = null; st.dropAt = clock; st.sect++; st.seed = (st.seed * 7.13 + 0.61) % 1; }      // (the render tool only: a drop where the preview wants it)
      show[0] = st.rel; show[1] = st.travel % 4096; show[2] = st.build; show[3] = st.sect % 64;
      drop[0] = Math.min(99, clock - st.dropAt); drop[1] = Math.min(99, clock - st.kickAt); drop[2] = st.seed; drop[3] = st.beatN % 4096;
      P.u('uShow', show).u('uDrop', drop);
      root.__dec9State = { t: clock, dropAge: drop[0], kickAge: drop[1], rel: st.rel, travel: st.travel, beatN: st.beatN, sect: st.sect };      // (for the render tool and the tests)
    };
    fn.state = st; return fn;
  }

  // what every world here shares: the song's state, more pictures, the plate back through the page's grade
  const DEC = `
  uniform sampler2D uTex1, uTex2, uVid; uniform vec4 uShow, uDrop; uniform vec2 uVidOn;      // uVid: the world's video (worlds.js def.video); uVidOn = (how far it has faded in, its width / height)
  const vec3 ICE = vec3(0.55, 0.92, 1.0), BLOOD = vec3(1.0, 0.10, 0.03), EMB = vec3(1.0, 0.36, 0.08);
  const float ZOOM = 1.07;
  vec3 pal(float i) { i = mod(i, 3.0); return i < 0.5 ? vec3(0.04, 0.85, 0.72) : i < 1.5 ? vec3(1.0, 0.05, 0.30) : vec3(1.0, 0.48, 0.05); }
  vec2 plate(vec2 q) { return vec2(0.5 + 0.5 * q.x / 0.5625, 0.5 - 0.5 * q.y); }
  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  // a picture as it was painted, back through the page's own grade (mask-gl.js FINAL), as worlds.js's scenes do
  vec3 untone(vec3 l) {
    vec3 x = clamp(l, 0.0, 0.985);
    for (int i = 0; i < 2; i++) { vec3 f = 0.65 * x + 0.35 * x * x * (3.0 - 2.0 * x) - l; x = clamp(x - f / (0.65 + 2.1 * x * (1.0 - x)), 0.0, 0.985); }
    float t = max(max(x.r, x.g), max(x.b, 1e-4));
    return x * (-log(1.0 - t) / t);
  }
  // a world's base where it has a film: the film, cover-fitted to the 9:16 plate it was made from (the centre kept), over the still
  vec3 base(vec2 uv, vec3 still) {
    if (uVidOn.x <= 0.0) return still;
    vec2 k = vec2(min(1.0, 0.5625 / uVidOn.y), min(1.0, uVidOn.y / 0.5625));
    vec3 c = texture(uVid, 0.5 + (uv - 0.5) * k).rgb;      // (as the film was encoded: its curve undone here, the pictures' textures do theirs by themselves)
    return mix(still, mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)), uVidOn.x);
  }
  vec3 hue(vec3 c, float a) { vec3 k = vec3(0.57735); float cs = cos(a), sn = sin(a); return c * cs + cross(k, c) * sn + k * dot(k, c) * (1.0 - cs); }
  `;

  // ABYSS CLUB: a nightclub on the sea bed, seen from behind the DJ booth (the owner's pick, Dec 9: key art
  // 03-abyss-booth-A.png, the decks in front of him, the crowd beyond them; its plate is that picture without its whale: abyss-0 = the plate with its
  // depth in alpha; abyss-1 = what the music may touch: R the LED floor, G the jellyfish, B the light in the water,
  // A the crowd; abyss-2 = Cycles renders of the Meshy models: a jellyfish, the humpback and the manta from below).
  // LIVE, on the plate: depth parallax with his head; the water swims (far things most) and every kick sends a pressure
  // ring through the room; the kick runs down the LED floor as a line of light and every bar the floor changes colour;
  // the crowd jumps (neighbours on alternate beats); the jellyfish breathe with the mids; the mirror ball flares and
  // throws turning dots; lasers sweep from the truss, strobing with the highs; bubble columns leave the floor on the
  // kicks; jellyfish drift past the lens; a manta crosses in calm parts; on the DROP the humpback passes overhead and
  // its shadow crosses the room.
  const ABYSS = DEC + `
  const vec2 BALL = vec2(0.007, 0.722);
  vec4 cell(vec2 l, float i) {      // a sprite of the sheet (3 cells side by side), l = -0.5..0.5 across it, y up
    vec2 u = vec2(l.x + 0.5, 0.5 - l.y); float in1 = step(0.0, u.x) * step(u.x, 1.0) * step(0.0, u.y) * step(u.y, 1.0);
    return textureLod(uTex2, vec2((i + clamp(u.x, 0.004, 0.996)) / 3.0, clamp(u.y, 0.002, 0.998)), 0.6) * in1;      // (a fixed level: it is asked for inside branches)
  }
  float bub(vec2 l) {
    vec2 c = floor(l / 0.34), f = fract(l / 0.34) - 0.5; float r = h21(c); vec2 o = (vec2(h21(c + 3.1), h21(c + 7.7)) - 0.5) * 0.5;
    float rad = 0.07 + 0.20 * r, d = length(f - o);
    return step(0.42, r) * (fall(rad - 0.05, rad, d) * 0.18 + fall(0.0, 0.035, abs(d - rad)) + fall(0.0, 0.05, length(f - o - vec2(-0.3, 0.3) * rad)) * 0.9);
  }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, en = uShow.x, sect = uShow.w, dAge = uDrop.x, ka = uDrop.y, beatN = uDrop.w;
    float k1 = min(kicks(9.0), 1.5), hitK = exp(-ka * 4.5), dropF = exp(-dAge * 1.2);
    vec2 q = p / (ZOOM * max(1.0, uAspect / 0.5625)), sc = vec2(0.0, -0.25);
    // the bass is pressure: every kick sends a ring out through the water from the stage, and the room bends with it
    float rr = length((p - sc) * vec2(1.0, 0.8)), ring = 0.0;
    for (int i = 0; i < 3; i++) { float a = uKick[i].x; ring += uKick[i].y * exp(-a * 3.2) * exp(-P2((rr - 0.05 - a * 1.5) * 8.0)); }
    q += normalize(p - sc + 1e-4) * 0.0060 * ring;
    float near = texture(uTex, plate(q)).a;
    float film = uVidOn.x;
    q -= par * 0.050 * (near - 0.35);                                                                          // near things slide more as he moves
    q += 0.0017 * (0.5 + 1.3 * uBass) * (1.0 - near) * (1.0 - 0.6 * film) * vec2(sin(q.y * 38.0 + T * 1.4), cos(q.x * 33.0 + T * 1.15));      // far things swim (the film's water moves by itself)
    vec4 M = texture(uTex1, plate(q));
    // the crowd jumps: neighbours on alternate beats
    float odd = mod(beatN, 2.0), who = step(0.5, n2(vec2(q.x * 15.0, 3.0))), jump = (abs(odd - who) < 0.5 ? 1.0 : 0.25) * hitK;
    q.y -= (0.004 + 0.011 * en) * jump * M.a * (1.0 - 0.5 * film);
    vec2 uv = plate(q); vec4 A0 = texture(uTex, uv); M = texture(uTex1, uv);
    vec3 raw = base(uv, A0.rgb), col = untone(raw);
    // in the film the jellyfish drift and the light moves: what glows warm and what is lit water is read off the frame itself
    vec3 sg = sqrt(max(raw, 0.0)); float Lm = max(sg.r, max(sg.g, sg.b)), above = smoothstep(0.62, 0.56, uv.y);
    M.g = mix(M.g, smoothstep(1.25, 1.9, sg.r / max(sg.b, 0.02)) * smoothstep(0.30, 0.60, Lm) * above, film);
    M.b = mix(M.b, 0.22 * smoothstep(0.34, 0.14, uv.y) * smoothstep(0.20, 0.7, Lm), film);
    // the LED floor: the kick runs down it from the stage to the lens; every bar it changes colour
    // his decks and the booth: their red light beats with the kick; every bar the room's colour moves on
    float bar = floor(beatN / 4.0) + sect;
    col *= 1.0 + M.r * (0.25 * en + 1.3 * hitK + 1.2 * exp(-dAge * 3.0) - 0.15);
    // the jellyfish breathe with the mids, each to its own count; the light in the water shimmers
    float ph = n2(q * 3.0) * 6.28;
    col *= 1.0 + M.g * (0.15 + 1.5 * uMid * (0.5 + 0.5 * sin(T * 1.9 + ph)) + 0.9 * hitK);
    float ca = pow(0.5 + 0.5 * sin(q.x * 31.0 + sin(q.y * 17.0 + T * 0.9) * 1.7) * sin(q.y * 13.0 + sin(q.x * 11.0 - T * 0.7) * 1.9), 2.0);
    col *= 1.0 + M.b * (0.9 * ca - 0.30 + 0.7 * k1 + 0.5 * uHigh);
    // the mirror ball: it flares on the kick, its rays turn, its dots cross the room
    vec2 bd = p - BALL; float bl = length(bd), ba = atan(bd.y, bd.x);
    col += ICE * exp(-bl * 13.0) * (0.10 + 0.9 * hitK + 0.8 * dropF);
    col += (pow(abs(sin(ba * 9.0 + T * 0.35)), 40.0) * ICE + pow(abs(sin(ba * 7.0 - T * 0.27 + 1.0)), 60.0) * pal(bar + 1.0)) * exp(-bl * 3.6) * smoothstep(0.10, 0.16, bl) * (0.10 + 0.45 * en + 0.5 * k1);
    vec2 dg = vec2(ba * 5.1 + T * 0.10, log(bl + 0.02) * 4.4 - T * 0.05), dc = fract(dg) - 0.5;
    col += mix(ICE, pal(floor(dg.x) + bar), 0.6) * fall(0.03, 0.16, length(dc)) * smoothstep(0.16, 0.5, bl) * (0.035 + 0.11 * en) * (0.4 + 0.6 * near);
    // marine snow, lit where the light is
    vec3 lightHere = col * 0.5 + ICE * 0.05;
    for (int i = 0; i < 2; i++) {
      float fi = float(i), s2 = 26.0 + 22.0 * fi; vec2 g = (p + par * (0.10 + 0.1 * fi)) * s2 + vec2(T * 0.25, -T * (0.5 + 0.3 * fi)) + sin(p.yx * 3.0 + T * 0.3) * 0.6;
      vec2 c = floor(g), f = fract(g) - 0.5; float r = h21(c + fi * 17.0);
      col += (lightHere + ICE * 0.04) * step(0.72, r) * fall(0.0, 0.10 + 0.10 * r, length(f - (vec2(h21(c + 1.3), h21(c + 2.9)) - 0.5) * 0.6)) * (0.6 + 0.8 * r);
    }
    // lasers from the truss and the speaker stacks: they fan and sweep, strobe with the highs, thicken on the kick
    float lg = smoothstep(0.30, 0.65, en) * (0.40 + 0.9 * uHigh + 0.9 * k1) + 1.2 * dropF; vec3 lc = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float fi = float(i), sd = i < 4 ? -1.0 : 1.0, j = mod(fi, 4.0);
      vec2 E = j < 2.0 ? vec2(sd * (0.575 - 0.03 * j), 0.60 - 0.035 * j) : vec2(sd * (0.56 - 0.03 * (j - 2.0)), 0.12 - 0.30 * (j - 2.0));      // the spot lamps high on the walls, the balconies
      float an = (j < 2.0 ? -1.5708 - sd * 0.75 : sd > 0.0 ? 2.75 : 0.39) + (j < 2.0 ? 0.50 : 0.42) * sin(T * (0.42 + 0.11 * fi) + fi * 2.1 + beatN * 0.8);
      vec2 dr = vec2(cos(an), sin(an)), pa = p - E; float h = clamp(dot(pa, dr), 0.0, 1.6), d = length(pa - dr * h), w = mix(0.0018, 0.0075, h / 1.6) * (1.0 + 0.6 * k1);
      lc += pal(fi + bar) * (exp(-P2(d / w)) + 0.20 * exp(-d * 55.0)) * (1.0 - 0.5 * h / 1.6) * step(0.001, h);
    }
    col += lc * lg * 1.3 * (1.0 - 0.55 * M.a) * smoothstep(-0.50, -0.28, p.y);      // (they die in the crowd: none cross his decks)
    // every kick: a column of bubbles off the floor
    for (int i = 0; i < 4; i++) {
      float age = uKick[i].x, s = uKick[i].y; if (s < 0.25 || age > 5.0) continue;
      float id = floor((T - age) * 6.0 + 0.5), hx = h21(vec2(id, 1.7)), hy = h21(vec2(id, 9.1)), ms = 0.035 + 0.06 * hy, rise = age * 2.7;
      vec2 b = vec2((hx - 0.5) * (0.6 + 0.4 * hy), -0.30 - 0.14 * hy), l = (p - b) / ms; if (l.y < 0.0 || l.y > rise + 0.3 || abs(l.x) > 1.0) continue;
      l.x += 0.16 * sin(l.y * 2.6 + id * 9.0 + T);
      float m = exp(-P2(l.x / (0.22 + 0.07 * l.y))) * fall(rise - 0.8, rise, l.y) * smoothstep(0.0, 0.4, l.y) * exp(-age * 0.45) * s;
      col += (ICE * 0.5 + lightHere) * bub(vec2(l.x, l.y - rise)) * m;
    }
    // jellyfish that drift close to the lens, at the edges
    for (int i = 0; i < 2; i++) {
      float fi = float(i), sd = i == 1 ? 1.0 : -1.0, hgt = i == 0 ? 0.66 : 0.50;
      vec2 c = vec2(sd * (0.50 + 0.05 * sin(T * 0.13 + fi * 2.0)), (i == 0 ? -0.02 : 0.30) + 0.08 * sin(T * 0.21 + fi * 1.7)) - par * 0.14;
      vec2 l = (p - c) / vec2(hgt * 0.5, hgt); float beat2 = 0.5 + 0.5 * sin(T * 2.2 + fi * 2.0);
      l.x += 0.035 * sin(l.y * 7.0 - T * 1.7 + fi) * smoothstep(0.15, -0.5, l.y);                    // the tentacles trail
      l.x *= 1.0 + 0.10 * (beat2 - 0.5) * smoothstep(0.0, 0.5, l.y) - 0.06 * hitK;                 // the bell beats (and jumps on the kick)
      vec4 s = cell(l, 0.0); vec3 tint = i == 1 ? vec3(1.0, 0.42, 0.62) : vec3(1.0, 0.62, 0.30);
      col = mix(col, untone(s.rgb) * tint * (1.2 + 1.2 * uMid + 0.8 * hitK), s.a * 0.90);
      col += tint * 0.07 * (0.6 + uMid + hitK) * exp(-dot(l - vec2(0.0, 0.25), l - vec2(0.0, 0.25)) * 7.0);
    }
    col *= 0.86 + 0.8 * exp(-dAge * 3.5);
    return col;
  }`;

  // LEVIATHAN SEA: open ocean under a blood moon. Its base is a FILM (leviathan-loop.mp4, a 45 s seamless loop, locked
  // camera: the swells roll in, the clouds drift, a humpback breaches on the left and crashes back); leviathan-0 is the
  // film's first frame (what shows until the film is up). LIVE, on the film: the moon swells and flares on the kick; the
  // kick sends a swell line in from the horizon; the moon's road on the water glitters with the highs; the plankton in
  // the near water lights with the bass; the DROP is a flash of the whole sea and sky (the film has its own whale).
  const LEVI = DEC + `
  const float HZ = -0.25; const vec2 MC = vec2(0.214, 0.56);
  vec3 seaAt(vec2 q) { vec2 uv = plate(q); return untone(base(uv, texture(uTex, uv).rgb)); }
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, en = uShow.x, dAge = uDrop.x, kk = min(kicks(5.0), 1.4);
    vec2 q = p / (ZOOM * max(1.0, uAspect / 0.5625)) - par * vec2(0.020, 0.012); float y = q.y - HZ; vec3 col;
    if (y > 0.0) {
      // the sky: the moon swells on the kick, the rims of the clouds flare with it
      vec2 md = q - MC; float ml = length(md), sw = 1.0 + 0.030 * kk * fall(0.26, 0.40, ml);
      col = seaAt(MC + md / sw);
      col *= 1.0 + (0.55 * kk + 0.25 * en) * exp(-ml * 2.4) + 0.5 * exp(-dAge * 2.5);
      col += BLOOD * 0.10 * kk * exp(-ml * 5.0);
    } else {
      // the sea: z = how far out this row is; the kick's swell line runs in from the horizon and lifts the water
      float z = 1.0 / max(-y, 0.012), nearK = clamp(-y / 0.7, 0.0, 1.0);
      float swl = 0.0; for (int i = 0; i < 3; i++) swl += uKick[i].y * exp(-uKick[i].x * 1.0) * exp(-P2((z - (26.0 - uKick[i].x * 20.0)) / (1.2 + 0.25 * z)));
      vec2 wob = vec2(0.0, 0.022 * swl * (0.3 + 0.7 * nearK));
      vec2 q1 = q + wob; q1.y = min(q1.y, HZ - 0.004);
      col = seaAt(q1);
      float red = max(col.r - 1.6 * col.b, 0.0), teal = max(min(col.g, col.b) - col.r, 0.0);
      // the moon's road glitters; the plankton lights with the bass and under the swell line
      float gl = 0.0;
      for (int i = 0; i < 2; i++) {
        float fi = float(i), sc2 = 95.0 + 70.0 * fi; vec2 gg = vec2(q.x * sc2, (q.y + wob.y * 3.0) * sc2 * 2.6 + T * (1.1 + 0.6 * fi)), gc = floor(gg);
        float gr = h21(gc + fi * 31.0), tw = h21(gc + floor(T * 6.0 + gr * 9.0));
        gl += step(0.72, gr) * step(0.55, tw) * fall(0.0, 0.42, length((fract(gg) - 0.5) * vec2(1.0, 1.6)));
      }
      col += (BLOOD * 1.4 + EMB) * red * gl * (0.6 + 2.2 * uHigh + 1.4 * kk);
      col *= 1.0 + red * (0.45 * kk + 0.8 * swl) + 0.5 * exp(-dAge * 2.5);
      float shim = n2(vec2(q.x * 14.0, z * 3.0 + T * 1.2)) * n2(q * 31.0 - T * 0.7);
      col += vec3(0.04, 0.95, 0.80) * teal * (0.25 + 2.4 * uBass + 3.0 * swl) * (0.35 + 1.6 * shim) + vec3(0.04, 0.95, 0.80) * teal * gl * (0.4 + 1.5 * uBass);
    }
    return col;
  }`;

  // The two FLIGHTS (Helix Tunnel, Code Hallway): each is a FILM flown down the centre of an endless tunnel (helix-loop.mp4,
  // code-loop.mp4: 45 s seamless loops; helix-0 / code-0 = their first frames, shown until the film is up). The film
  // carries the flight; the music is laid on it.
  // HELIX TUNNEL: each kick punches the lens in, a ring of light leaves the far end and passes him, and the far end
  // flares; the energy brightens the tube and lights speed lines at the rim. The DROP: a lurch, a white-hot core.
  const HELIX = DEC + `
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, en = uShow.x, dAge = uDrop.x, kk = min(kicks(6.0), 1.4), dropF = exp(-dAge * 1.3);
    vec2 q = (p - par * 0.035) / (ZOOM * max(1.0, uAspect / 0.5625)); float r = length(q), a = atan(q.y, q.x);
    q *= 1.0 - 0.035 * kk * exp(-r * 1.5) - 0.10 * dropF;                                 // the kick punches the lens in
    vec2 uv = plate(q); vec3 col = untone(base(uv, texture(uTex, uv).rgb)); float dk = exp(-r * 2.2);
    col *= 0.60 + 0.28 * en + 0.45 * kk * dk + 0.6 * dropF;      // (held down: the film's blacks stay black under the page's bloom)
    for (int i = 0; i < 3; i++) { float ag = uKick[i].x, rr = 0.03 + ag * ag * 2.6 + ag * 0.5; col += (EMB + BLOOD * 0.6) * uKick[i].y * exp(-ag * 1.6) * exp(-P2((r - rr) / (0.006 + 0.020 * rr))) * 0.55; }
    col += (vec3(1.0, 0.72, 0.42) * (0.10 + 0.9 * kk) + vec3(1.0) * 1.6 * dropF) * exp(-r * (9.0 - 4.0 * dropF));      // the far end
    float streak = pow(abs(sin(a * 23.0 + T * 0.3 + sin(a * 7.0) * 2.0)), 24.0) * smoothstep(0.25, 0.9, r);
    col += BLOOD * streak * (0.10 * en * en + 0.7 * dropF) * (0.5 + 0.5 * sin(r * 30.0 - uShow.y * 9.0));       // speed lines at the rim
    return col * (1.0 - 0.35 * smoothstep(0.7, 1.25, r));
  }`;
  // CODE HALLWAY: the highs make the glyphs flicker; white-hot runs go down the walls towards the lens; a scan frame
  // leaves the far end on every kick and passes him; the far light breathes with the bass. The DROP: the corridor goes
  // white-hot from the far end outward and the flight lurches.
  const CODE = DEC + `
  vec3 world(vec2 p, vec2 par, vec2 hd) {
    float T = uTime, en = uShow.x, dAge = uDrop.x, kk = min(kicks(6.0), 1.4), dropF = exp(-dAge * 1.3);
    vec2 q = (p - par * 0.035) / (ZOOM * max(1.0, uAspect / 0.5625));
    q *= 1.0 - 0.03 * kk * exp(-length(q) * 1.5) - 0.10 * dropF;
    vec2 uv = plate(q); vec3 col = untone(base(uv, texture(uTex, uv).rgb)); float dk = exp(-length(q) * 2.2);
    float bx = max(abs(q.x) / 0.5625, abs(q.y)), z = 1.0 / max(bx, 0.02);                 // the corridor's own depth: frames of equal bx
    vec2 cg = vec2(atan(q.y, q.x) * 46.0, z * 2.2 + uShow.y * 3.0), cc = floor(cg); float hr = h21(cc), fl = h21(cc + floor(T * 9.0));
    col *= 0.80 + 0.30 * en + 0.9 * uHigh * step(0.6, fl) * hr + 0.5 * kk * dk;          // the glyphs flicker with the highs
    col += vec3(1.0, 0.82, 0.62) * max(col.r - 0.25, 0.0) * step(0.62, hr) * fall(0.0, 0.5, fract(cg.y * 0.5 + hr * 7.0)) * (0.3 + 1.0 * en) * smoothstep(0.05, 0.4, bx);      // white-hot runs towards the lens
    for (int i = 0; i < 3; i++) { float ag = uKick[i].x, rr = 0.03 + ag * ag * 2.4 + ag * 0.45; col += (EMB * 0.8 + BLOOD) * uKick[i].y * exp(-ag * 1.5) * exp(-P2((bx - rr) / (0.008 + 0.035 * rr))); }      // the scan frame
    col += (vec3(1.0, 0.55, 0.30) * (0.8 * uBass + 0.6 * kk) + vec3(1.0) * 1.5 * dropF) * exp(-bx * (8.0 - 4.5 * dropF));
    col += vec3(1.0, 0.62, 0.36) * dropF * exp(-P2((bx - dAge * 1.6) / 0.035)) * 0.45 * max(col.r, 0.15);        // the drop's front, far end outward
    return col * (1.0 - 0.3 * smoothstep(0.75, 1.25, length(q)));
  }`;

  const TINT_SEA = { shade: [0.20, 0.85, 0.95], shade2: [1.10, 0.20, 0.45], key: [0.92, 1.05, 1.10], accent: [1.20, 0.60, 0.30] };
  const imgs = (n, k) => Array.from({ length: k }, (_, i) => n + '-' + i + '.webp');
  const DEFS = {
    'abyss-club': { label: 'Abyss Club', fs: ABYSS, imgs: imgs('abyss', 3), lin: [0, 1, 0], video: 'abyss-loop.mp4', cool: 1, tint: TINT_SEA },      // (video: its moving base, worlds.js; no file = the plate)
  };
  DEFS['leviathan-sea'] = { label: 'Leviathan Sea', fs: LEVI, imgs: imgs('leviathan', 1), lin: [0], video: 'leviathan-loop.mp4', cool: 1, tint: { shade: [1.15, 0.06, 0.03], shade2: [1.25, 0.34, 0.08], key: [1.15, 0.95, 0.85], accent: [0.30, 1.0, 0.85] } };
  const TINT_EMBER = { shade: [1.15, 0.10, 0.04], shade2: [1.25, 0.42, 0.10], key: [1.15, 0.92, 0.80], accent: [1.0, 0.75, 0.45] };
  DEFS['helix-tunnel'] = { label: 'Helix Tunnel', fs: HELIX, imgs: imgs('helix', 1), lin: [0], video: 'helix-loop.mp4', tint: TINT_EMBER };
  DEFS['code-hallway'] = { label: 'Code Hallway', fs: CODE, imgs: imgs('code', 1), lin: [0], video: 'code-loop.mp4', tint: TINT_EMBER };
  const NAMES = Object.keys(DEFS);
  if (Wd && typeof Wd.add === 'function') for (const n of NAMES) Wd.add(n, Object.assign({ extra: extraOf() }, DEFS[n]));
  const api = { SHOW, NAMES, DEFS, LABELS: Object.fromEntries(NAMES.map((n) => [n, DEFS[n].label])) };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTWorldsDec9 = api;
})(typeof window !== 'undefined' ? window : globalThis);
