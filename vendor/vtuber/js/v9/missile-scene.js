// V9 GIFT MISSILES: the DRAWING (Saturday Show Pack, Task 3). A Babylon layer of its own over the Mask (avatar.html
// #maskmsl, see-through; the 2D name tags on #maskmslTags above it). The logic is js/v9/missiles.js; js/mask-page.js
// owns both and calls draw() once per picture.
//
//   const sc = VTMissileScene.create(canvas, { tags, base: 'assets/v9/missiles/', volume: 0.8, pic: (viewer) => canvas | null });
//   await sc.load()                    the engine, the turret + missile GLBs, the studio light, every shader warmed
//   sc.env()                           { muzzle, dir, w, h } in page pixels (for logic.step)
//   sc.draw(dtMs, res, ctx)            res = logic.step(...); ctx = { logic, head, eat(rec) -> bool, hit(rec) }
//                                      renders ONLY while something is out (turret up, a missile, smoke, a tag): between
//                                      gifts it costs nothing and the canvas is hidden
//   sc.setVolume(0..1), sc.level()     the missile sounds (own AudioContext); level = how loud right now (the page's own-sound guard)
//   sc.setSounds(bool)                 the deck's "Gift sounds" switch (also opts.sounds): OFF = silent missiles
//   sc.stats(), sc.destroy()
//
// Page pixels everywhere (x right, y DOWN, z toward the camera); Babylon world = (x, -y, z), right-handed, the camera
// straight down -Z with a 30 deg lens, so the z = 0 plane is exactly the page. The head occluder (a depth-only ellipsoid
// at headState()) makes a missile that circles behind him disappear behind his head. Colours: black, crimson, chrome,
// gold, white-hot. Never blue.
(function (root) {
  'use strict';
  const FX_MAX = 3200, FOV = 30 * Math.PI / 180, POOL = 48;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const TIER_LEN = [0, 78, 96, 120, 150, 196];                 // missile length on the page, px
  const TIER_COL = [null, [0.92, 0.9, 0.88], [1.0, 0.16, 0.2], [1.0, 0.66, 0.2], [1.0, 0.74, 0.3], [1.0, 0.92, 0.7]];
  const BOOM = [null, { s: 120, fire: 3, spark: 16, ember: 0, smoke: 2, ring: 1, life: 0.42, flash: 0, shake: 0 },
    { s: 170, fire: 5, spark: 26, ember: 6, smoke: 4, ring: 1, life: 0.55, flash: 0, shake: 4 },
    { s: 280, fire: 9, spark: 42, ember: 16, smoke: 7, ring: 1, life: 0.8, flash: 0.08, shake: 9, fa: 0.28, fc: 1.3, ra: 0.14, rw: 0.06, ca: 0.32 },
    { s: 440, fire: 10, spark: 70, ember: 30, smoke: 11, ring: 2, life: 1.1, flash: 0.08, shake: 18, fa: 0.3, fc: 1.5, ra: 0.14, rw: 0.05, ca: 0.35 },
    { s: 700, fire: 14, spark: 150, ember: 70, smoke: 18, ring: 3, life: 1.6, flash: 0.08, shake: 40, fa: 0.3, fc: 1.5, ra: 0.14, rw: 0.05, rs: 1.4, ca: 0.35 }];
  // (fa = each fireball's alpha, fc = how fast a fireball cools from white-hot, ra = the first ring's alpha, rw / rs = the rings'
  //  width / reach, ca = the white-hot core's strength: the big tiers' light
  //  budget, so a tier-5 never sheets the frame white long after its capped flash; review round 2. Tier 3 joined the table in fix round 4:
  //  on the old formula its 9 fireballs at 1.02 carried twice a tier 5's light; now a lone tier 3 carries less than a tier 4)

  // ---------------------------------------------------------------- the effect quads (one mesh, one draw call)
  // kind (vK.x): 0 glow, 1 ring (par = width), 2 streak (bright at +x), 3 four-point sparkle, 4 fireball (par = seed + heat),
  // 5 smoke (par = seed; drawn OVER, not added), 6 flat fill, 7 beam (par = sharpness across), 8 the lock-on reticle (par = its
  // turn, rad: a cut ring, a dashed ring that turns the other way, ticks), 9 the rift (par = time, s: a torn hole, its dark
  // drawn OVER, a burning rim and the glow far below added). Premultiplied output: alpha 0 = added light.
  const VS = 'precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec2 uv2; attribute vec4 color; uniform mat4 viewProjection; varying vec2 vUv; varying vec2 vK; varying vec4 vC;' +
    'void main(){ vUv = uv; vK = uv2; vC = color; gl_Position = viewProjection * vec4(position, 1.0); }';
  const FS = 'precision highp float; varying vec2 vUv; varying vec2 vK; varying vec4 vC;' +
    'float hs(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }' +
    'float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }' +
    'float fb(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * ns(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }' +
    'void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), k = vK.x, par = vK.y, i = 0.0, ad = 1.0; vec3 col = vC.rgb;' +
    ' if (k < 0.5) i = exp(-r * r * 4.2) * smoothstep(1.0, 0.6, r);' +
    ' else if (k < 1.5) { float d = (r - 0.8) / max(par, 0.01); i = exp(-d * d) * smoothstep(1.0, 0.9, r); }' +
    ' else if (k < 2.5) i = exp(-p.y * p.y * 7.0) * smoothstep(-1.0, 0.6, p.x) * smoothstep(1.0, 0.72, p.x);' +
    ' else if (k < 3.5) { float s = max(exp(-abs(p.x) * 12.0) * smoothstep(1.0, 0.1, abs(p.y)), exp(-abs(p.y) * 12.0) * smoothstep(1.0, 0.1, abs(p.x))); i = (exp(-r * r * 9.0) + 0.9 * s) * smoothstep(1.0, 0.85, r); }' +
    ' else if (k < 4.5) { float heat = fract(par), sd = floor(par), n = fb(p * 1.7 + vec2(sd * 3.1, sd * 1.7) + vec2(heat * 1.3, -heat * 0.9));' +
    '   float body = smoothstep(1.0, 0.3, r + (n - 0.5) * 0.95), h = clamp(heat * 1.3 + (n - 0.5) * 0.7 - r * 0.45, 0.0, 1.0);' +
    '   vec3 c = mix(vec3(0.22, 0.02, 0.015), vec3(0.95, 0.12, 0.05), smoothstep(0.05, 0.35, h)); c = mix(c, vec3(1.0, 0.48, 0.1), smoothstep(0.3, 0.6, h));' +
    '   c = mix(c, vec3(1.0, 0.82, 0.42), smoothstep(0.58, 0.8, h)); c = mix(c, vec3(1.0, 0.97, 0.9), smoothstep(0.82, 0.97, h));' +
    '   col = c * vC.rgb; i = body * (0.3 + 0.9 * h); ad = smoothstep(0.08, 0.42, heat); }' +
    ' else if (k < 5.5) { float n = fb(p * 1.9 + vec2(par * 7.3, par * 3.1)); i = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.85) * (0.5 + 0.5 * n); ad = 0.0; }' +
    ' else if (k < 6.5) i = 1.0;' +
    ' else if (k < 7.5) i = exp(-p.y * p.y * par) * smoothstep(1.0, 0.92, abs(p.x));' +
    ' else if (k < 8.5) { float a = atan(p.y, p.x), m = min(abs(p.x), abs(p.y));' +
    '   float ring = exp(-pow((r - 0.62) / 0.034, 2.0)) * smoothstep(0.1, 0.17, abs(fract((a + par) * 0.63662) - 0.5));' +
    '   float dash = exp(-pow((r - 0.86) / 0.02, 2.0)) * step(0.5, fract((a - par * 1.7) * 3.8197));' +
    '   float tick = exp(-pow(m / 0.02, 2.0)) * (smoothstep(0.68, 0.73, r) * smoothstep(0.99, 0.94, r) + 0.8 * smoothstep(0.1, 0.15, r) * smoothstep(0.36, 0.3, r));' +
    '   i = ring + 0.75 * dash + tick; }' +
    ' else if (k < 9.5) { float a = atan(p.y, p.x), n = fb(p * 2.1 + vec2(par * 0.55, -par * 0.8)), d = r - (0.66 + (n - 0.5) * 0.46 + 0.05 * sin(a * 7.0 + par * 2.3));' +
    '   float hole = smoothstep(0.03, -0.05, d), rim = exp(-d * d * 240.0) + 0.5 * exp(-abs(d) * 7.5) * smoothstep(0.34, 0.0, d);' +
    '   float sw = fb(vec2(cos(a + r * 3.2 - par * 1.1), sin(a + r * 3.2 - par * 1.1)) * (1.4 + r * 2.4) + vec2(par * 0.3, 0.0));' +
    '   float deep = hole * (0.07 + 0.6 * sw * sw * smoothstep(0.8, 0.05, r) + 0.55 * exp(-r * r * 7.0));' +
    '   col = (vec3(0.95, 0.05, 0.08) * deep + vec3(1.0, 0.14, 0.13) * rim + vec3(1.0, 0.72, 0.5) * rim * rim * rim * 0.75) * smoothstep(1.0, 0.86, r); i = 1.0; ad = 1.0 - hole * smoothstep(1.0, 0.9, r); }' +
    // T2 damage: 10 = a chunk knocked out of his face (a ragged hole, dark behind, a molten edge; par = its seed + its heat),
    // 11 = a crack (a dark split with a crimson glow and a gold core; par = how hot)
    ' else if (k < 10.5) { float sd = floor(par), heat = fract(par), n = fb(p * 2.4 + vec2(sd * 1.31, sd * 0.77)), d = r - (0.6 + (n - 0.5) * 0.5);' +
    '   float hole = smoothstep(0.035, -0.035, d), rim = exp(-d * d * 150.0), soft = exp(-abs(d) * 8.0) * smoothstep(0.3, 0.0, d);' +
    '   float deep = hole * (0.02 + 0.2 * fb(p * 3.7 + vec2(sd, heat * 2.0)) * smoothstep(-0.05, -0.5, d));' +
    '   col = (vec3(0.8, 0.05, 0.04) * deep + mix(vec3(1.0, 0.1, 0.07), vec3(1.0, 0.7, 0.28), rim * rim) * (rim + 0.45 * soft) * (0.35 + 1.3 * heat)) * smoothstep(1.0, 0.9, r);' +
    '   i = 1.0; ad = 1.0 - max(hole, 0.5 * rim) * smoothstep(1.0, 0.9, r); }' +
    ' else { float c = exp(-p.y * p.y * 38.0), h = exp(-p.y * p.y * 4.5), e = smoothstep(1.0, 0.8, abs(p.x));' +
    '   col = mix(vec3(1.0, 0.09, 0.06), vec3(1.0, 0.74, 0.3), c) * (0.5 * h + 1.5 * c * par); i = e * max(h, c); ad = 0.4; }' +
    ' float v = clamp(i * vC.a, 0.0, 4.0); vec3 o = col * v;' +
    ' if (k < 3.5 || (k > 5.5 && k < 8.5)) o = mix(o, vec3(min(v, 1.0)), clamp((v - 0.8) * 1.3, 0.0, 0.65));' +
    ' gl_FragColor = vec4(o, min(v, 1.0) * (1.0 - ad)); }';

  /** a name tag's disc, centre (cx, cy), radius r: the viewer's picture once it has LOADED (pic.state 'ok'); otherwise a
   *  crimson disc with a chrome initial. Never the V8 placeholder canvas (mask-hud.js paints it in hues 200 / 280 / 320:
   *  blue and purple, which the house palette never shows; review I3). The chrome ring round it is the tag's own. */
  function tagDisc(x, cx, cy, r, pic, name) {
    if (pic && pic.state === 'ok' && pic.c) {
      x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
      x.drawImage(pic.c, cx - r, cy - r, r * 2, r * 2);
      x.restore(); return;
    }
    const g = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#a3202c'); g.addColorStop(0.55, '#5c0d16'); g.addColorStop(1, '#1c0507');
    x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = g; x.fill();
    x.beginPath(); x.arc(cx, cy, r - 2.5, 0, Math.PI * 2); x.strokeStyle = 'rgba(255,190,180,0.22)'; x.lineWidth = 1; x.stroke();
    const m = /[\p{L}\p{N}]/u.exec(String(name == null ? '' : name)), ch = m ? m[0].toUpperCase() : '?';
    x.font = '700 ' + Math.round(r * 1.15) + 'px "MSL Chakra Petch", "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#efe7e1';
    x.fillText(ch, cx, cy + r * 0.06);
    x.textAlign = 'left';
  }

  // ---------------------------------------------------------------- light that fills the frame: safe for a stream (review M8)
  // A full-frame white flash is a photosensitive risk on a live stream. So the full-field flash of a big blast is capped
  // at 0.25 of white and tinted warm (crimson / chrome), at most 3 flashes start in any 1 s (a 4th big blast inside that
  // second is drawn as a small one: no flash, no shake), and the white-hot core of any blast is never wider than a third
  // of the frame (a fifth of its area, under the quarter of the screen that counts as a "general flash").
  const FLASH = { cap: 0.25, max: 3, window: 1, tau: 0.16 }, CORE_MAX = 0.34;
  function flashGate(o) {
    const P = Object.assign({}, FLASH, o || {}), log = [];
    let level = 0, most = 0, refused = 0;
    return {
      /** a blast that wants a flash of `want` at time t (s): -> the flash it gets (0 = refused: 3 already in this second) */
      boom(t, want) {
        while (log.length && t - log[0] >= P.window) log.shift();
        if (!(want > 0)) return 0;
        if (log.length >= P.max) { refused++; return 0; }
        log.push(t); most = Math.max(most, log.length);
        const a = Math.min(P.cap, want); level = Math.max(level, a); return a;
      },
      /** the flash fades (one picture of `sec` seconds) -> the level now */
      step(sec) { level *= Math.exp(-Math.max(0, Number(sec) || 0) / P.tau); if (level < 0.01) level = 0; return level; },
      level: () => level,
      recent: () => log.slice(),
      most: () => most,
      refused: () => refused,
      clear() { log.length = 0; level = 0; },
    };
  }
  // V9 FIX, Dec 4 (final review I-1): the page's one flash ledger (js/v9/flash-ledger.js) counts a blast's flash with every
  // other full-frame flash on the page (the strobe, the stage's, Storm's strikes): tier 4 / 5 ask as BIG (never starved by the
  // strobe), tier 3 as routine. A blast the LEDGER refuses keeps its tier, its fireballs, sparks, rings and shake: only its
  // full-field flash is dropped (and the Mask's own hit flash with it: mask-live.js reads ledger.last('missile')). The scene's
  // own gate above is kept as it was (a 4th big blast of the scene's own inside 1 s: the small pop). led: the ledger to use
  // (a check); left out = the page's (none on the page = the scene's own gate alone, as before).
  const pageLedger = () => { try { const F = root.VTFlashLedger; return F && typeof F.page === 'function' ? F.page() : null; } catch (e) { return null; } };
  /** which blast a gift gets: a big tier's flash goes through the gate; one the gate refuses (a 4th inside 1 s) is a small
   *  tier-2 pop, and it sounds like one (the tier-2 boom, never boom-5 over a small pop) */
  function boomTier(gate, t, tier, small, led) {
    let flash = 0;
    const L = !small && BOOM[tier] && BOOM[tier].flash > 0 ? (led === undefined ? pageLedger() : led) : null, big = tier >= 4;      // (V9 FIX, I-1)
    if (L && !L.allows('missile', { big })) { L.ask('missile', { big }); return { tier, small: false, flash: 0, sound: 'boom-' + tier, held: true }; }      // (V9 FIX, I-1: the blast without its flash)
    if (!small && BOOM[tier] && BOOM[tier].flash > 0) { flash = gate.boom(t, BOOM[tier].flash); if (!flash) { small = true; tier = 2; } }
    if (L && flash) L.ask('missile', { big });            // (V9 FIX, I-1: the start is written down)
    return { tier, small: !!small, flash, sound: 'boom-' + tier };
  }
  /** the white-hot core of a blast of size s on a frame W wide: two sprites, never wider than CORE_MAX of the frame; the
   *  big tiers warmer and a little softer (their size is in the rings, the fireballs, the sparks and the shake) */
  function boomCore(tier, s, W) {
    const r = W * CORE_MAX, big = tier >= 4;
    return [
      { kind: 0, s0: Math.min(s * 1.3, r), s1: Math.min(s * 0.5, r), a: big ? 1.2 : 2.4, life: 0.14, c: big ? [1, 0.82, 0.62] : [1, 0.92, 0.78] },
      { kind: 3, s0: Math.min(s * 0.9, r * 0.75), s1: Math.min(s * 1.4, r), a: big ? 1.1 : 1.6, life: 0.1, c: big ? [1, 0.86, 0.7] : [1, 0.95, 0.85] },
    ];
  }

  // ---------------------------------------------------------------- the light governor (fix round 4, the controller's ruling)
  // Blasts that overlap (a burst of Universes, a swarm of tier 3s) are drawn down TOGETHER, so the summed added light of every live
  // blast (its fireballs alpha x count, its rings, its white-hot core, each by its area on the frame against a tier 5's, and its
  // full-field flash) never tops a lone tier 5's own light (x GOV.k). A lone blast of any tier is drawn exactly as it is.
  // (the caps, measured in the round-4 hold. k: at a lone tier 5's light, six Universes read 0.39 at +0.2 s after the first
  //  with one blast live; at 0.6 they read 0.33. A lone tier 1-4 stays under it, drawn as it is; a lone tier 5 is drawn at it.
  //  ks: the blasts' smoke, its own cap: the smoke of several Universes stacked into a haze over his face, 0.39-0.43 between
  //  hits; the same run with the blast smoke off passed. At one Universe's smoke the six still read 0.353-0.377 a second
  //  after the last hits; at half of it every light case passed. A lone tier 1-4's smoke is drawn as it is, a lone Universe's at the cap)
  const GOV = { k: 0.6, ks: 0.5 };
  const fireAlpha = (B) => (B.fa !== undefined ? B.fa : 1.25 / Math.sqrt(Math.max(1, B.fire / 6)));      // (many fireballs over one another: each fainter)
  const ringAlpha = (B, i) => (B.ra !== undefined ? B.ra * (1 - i * 0.2) : 1.3 - i * 0.3);
  /** one blast's added light (small = a refused or defended pop: 0.55 of the size, no flash) */
  function boomLight(tier, small) {
    const B = BOOM[tier]; if (!B) return 0;
    let ring = 0; for (let i = 0; i < B.ring; i++) ring += ringAlpha(B, i);
    const core = boomCore(tier, 1, 1e9).reduce((a, c) => a + c.a, 0) * (B.ca !== undefined ? B.ca : 1);
    return (B.fire * fireAlpha(B) + ring + core) * Math.pow((B.s * (small ? 0.55 : 1)) / BOOM[5].s, 2) + (small ? 0 : B.flash);
  }
  /** one blast's smoke: its puffs (count x their 0.5 alpha) by their area on the frame against a tier 5's (a pop: 0.55 of the size) */
  function boomSmoke(tier, small) {
    const B = BOOM[tier]; if (!B) return 0;
    return B.smoke * 0.5 * Math.pow((B.s * (small ? 0.55 : 1)) / BOOM[5].s, 2);
  }
  /** how long a blast's smoke stays: every puff lives its blast's life x 2.2 plus up to 1 s, and starts up to 0.18 s late */
  const smokeLife = (tier, small) => Math.min(1.2, BOOM[tier].life * (small ? 0.75 : 1) * 0.9 + 0.3);      // (DEC 11 rehearsal: was life x 2.2 + 1.18, ~4.7 s for a Universe: a brown cloud parked on his face; now <= 1.2 s)
  /** blasts come in with their light and how long they burn (each fades out over that time); gain(t) = what every live blast's
   *  added light is drawn at now (1 = as it is): the sum of their light, drawn, never above the cap */
  function lightGov(o) {
    const P = o || {}, live = [];
    const cap = () => (P.cap !== undefined ? P.cap : boomLight(5, false) * GOV.k);
    function total(t) {
      let s = 0;
      for (let i = live.length - 1; i >= 0; i--) { const b = live[i], u = (t - b.t0) / b.life; if (u >= 1) { live.splice(i, 1); continue; } s += b.light * (u < 0 ? 1 : 1 - u); }
      return s;
    }
    return {
      add(t, light, life) { if (light > 0 && life > 0) live.push({ t0: t, light, life }); },
      total,
      gain(t) { const s = total(t), c = cap(); return s <= c * (1 + 1e-9) ? 1 : c / s; },
      cap,
      live: () => live.length,
      clear() { live.length = 0; },
    };
  }

  const SFX = ['spinup', 'launch', 'boom-1', 'boom-2', 'boom-3', 'boom-4', 'boom-5'];
  /** the missile sounds: an AudioContext and an output gain of their own. `sounds` = the deck's "Gift sounds" switch
   *  (OFF = silent missiles: nothing starts, the output is at 0 and the context rests); `volume` = the Missile volume
   *  slider (gain = volume squared), which applies while the switch is ON (review M6). */
  function sfx(opts) {
    const O = Object.assign({ base: 'assets/v9/missiles/', volume: 0.8, sounds: true }, opts || {});
    const A = { ctx: null, out: null, buf: {}, vol: clamp(Number(O.volume), 0, 1), on: O.sounds !== false, last: {}, playing: [] };
    const gain = () => (A.on ? A.vol * A.vol : 0);
    function rest() { try { if (A.ctx && A.ctx.state === 'running' && A.ctx.suspend) A.ctx.suspend(); } catch (e) { /* it runs on */ } }
    function load() {
      try {
        const AC = O.AudioContext || root.AudioContext || root.webkitAudioContext, get = O.fetch || root.fetch;
        if (!AC || !get) return;
        A.ctx = new AC(); A.out = A.ctx.createGain(); A.out.gain.value = gain(); A.out.connect(A.ctx.destination);
        if (!A.on) rest();
        for (const n of SFX) {
          get(O.base + 'sfx/' + n + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => (ab ? A.ctx.decodeAudioData(ab) : null)).then((b) => { if (b) A.buf[n] = b; }).catch(() => null);
        }
      } catch (e) { A.ctx = null; }
    }
    function play(name, g, rate) {
      if (!A.on || !A.ctx || !A.buf[name] || A.vol <= 0) return;
      const now = A.ctx.currentTime; if (A.last[name] !== undefined && now - A.last[name] < (name === 'launch' ? 0.06 : 0.05)) return;
      A.playing = A.playing.filter((q) => q.end > now);
      if (A.playing.length > 10) return;
      try {
        if (A.ctx.state === 'suspended') A.ctx.resume();
        root.RVPictureSound?.play(name, { gain: clamp(g, 0, 1.5) * gain(), rate: rate || 1 });      // (the picture is muted: LIVE Link's main window plays it)
        const src = A.ctx.createBufferSource(), gn = A.ctx.createGain(); src.buffer = A.buf[name]; src.playbackRate.value = rate || 1; gn.gain.value = clamp(g, 0, 1.5);
        src.connect(gn); gn.connect(A.out); src.start(now);
        A.last[name] = now; A.playing.push({ end: now + src.buffer.duration / (rate || 1), lv: clamp(g, 0, 1) * A.vol, src });
      } catch (e) { /* silent */ }
    }
    function setVolume(v) { A.vol = clamp(Number(v) || 0, 0, 1); if (A.out) A.out.gain.value = gain(); return A.vol; }
    function setOn(on) { A.on = on !== false; if (A.out) A.out.gain.value = gain(); if (!A.on) { for (const q of A.playing) { try { if (q.src && q.src.stop) q.src.stop(); } catch (e) { /* ended */ } } A.playing.length = 0; rest(); } return A.on; }
    function level() { if (!A.ctx || !A.on) return 0; const now = A.ctx.currentTime; let v = 0; for (const q of A.playing) if (q.end > now) v = Math.max(v, q.lv); return v; }
    function close() { try { if (A.ctx) A.ctx.close(); } catch (e) { /* ignore */ } A.ctx = null; A.out = null; }
    const stats = () => ({ volume: A.vol, on: A.on, gain: A.out ? A.out.gain.value : gain(), sounds: Object.keys(A.buf).length, ctx: A.ctx ? A.ctx.state : 'none' });
    return { load, play, setVolume, setOn, level, close, stats };
  }

  function create(canvas, opts) {
    const B = root.BABYLON;
    if (!B) throw new Error('missile-scene: Babylon is not on this page');
    const O = Object.assign({ base: 'assets/v9/missiles/', volume: 0.8, tags: null, pic: null, font: 'vendor/fonts/ChakraPetch-Bold.woff2' }, opts || {});
    const S = { W: 1080, H: 1920, D: 3583, ready: false, failed: '', loading: null, shown: false, renders: 0, ms: 0, msMax: 0, frames: 0, t: 0, shakeK: 0, shakeT: 0, flash: 0, gain: 1, gainMin: 1, smokeGain: 1, smokeGainMin: 1, quads: 0, maxQuads: 0, hits: 0, launches: 0, mouthHits: 0, mouthVolleys: 0 };
    let engine = null, scene = null, cam = null;
    let T = null, MSL = null, OCC = null, Q = null, LIGHTS = null;
    let protect=null, eyeBox=null;
    const FG = flashGate(), GV = lightGov(), SG = lightGov({ get cap() { return boomSmoke(5, false) * GOV.ks; } });      // (the light, the smoke)

    // ================================================================ load
    function load() {
      if (S.loading) return S.loading;
      S.loading = (async () => {
        try {
          engine = new B.Engine(canvas, true, { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false, stencil: false, antialias: true, powerPreference: 'high-performance', doNotHandleContextLost: true }, false);
          scene = new B.Scene(engine);
          scene.useRightHandedSystem = true;
          scene.clearColor = new B.Color4(0, 0, 0, 0);
          scene.skipPointerMovePicking = true; scene.skipFrustumClipping = true;
          scene.setRenderingAutoClearDepthStencil(1, false, false, false);       // group 0 = the head occluder's depth; group 1 tests against it
          cam = new B.FreeCamera('msl-cam', new B.Vector3(0, 0, 1), scene); cam.fov = FOV; cam.minZ = 20; cam.inputs.clear();
          resize(true);
          lights();
          await studio();
          Q = quads();
          OCC = occluder();
          protect = eyeGuard();
          await Promise.all([turret(), missile()]);
          A.load();
          fontLoad();
          await warm();
          S.ready = true;
          return true;
        } catch (e) { S.failed = String(e && e.message || e); console.warn('V9 MISSILES: the scene could not be made:', e); return false; }
      })();
      return S.loading;
    }
    /** the page size: the camera sits where the z = 0 plane fills the canvas exactly */
    function resize(force) {
      const w = Math.round(canvas.clientWidth || root.innerWidth || 1080), h = Math.round(canvas.clientHeight || root.innerHeight || 1920);
      if (!force && w === S.W && h === S.H) return;
      S.W = Math.max(64, w); S.H = Math.max(64, h); S.D = (S.H / 2) / Math.tan(FOV / 2);
      if (engine) { engine.setSize(S.W, S.H); }
      if (O.tags) { O.tags.width = S.W; O.tags.height = S.H; }
      if (cam) { cam.maxZ = S.D * 3; place(0, 0); }
      layout();                                            // (the turret keeps its size and spot on a new page size)
    }
    function place(sx, sy) { cam.position.set(S.W / 2 + sx, -S.H / 2 + sy, S.D); cam.setTarget(new B.Vector3(S.W / 2 + sx, -S.H / 2 + sy, 0)); }

    // ---------------------------------------------------------------- light: a warm key, a crimson rim, a muzzle flash, a studio to reflect
    function lights() {
      const amb = new B.HemisphericLight('msl-amb', new B.Vector3(0.2, 1, 0.4), scene);
      amb.intensity = 0.9; amb.diffuse = new B.Color3(0.92, 0.9, 0.96); amb.groundColor = new B.Color3(0.16, 0.05, 0.04); amb.specular = new B.Color3(0, 0, 0);
      const key = new B.DirectionalLight('msl-key', new B.Vector3(-0.45, -0.62, -0.64), scene);
      key.intensity = 7.5; key.diffuse = new B.Color3(1.0, 0.97, 0.95); key.specular = new B.Color3(1.0, 0.92, 0.84);
      const rim = new B.DirectionalLight('msl-rim', new B.Vector3(0.62, -0.22, 0.75), scene);
      rim.intensity = 6.5; rim.diffuse = new B.Color3(1.0, 0.1, 0.13); rim.specular = new B.Color3(1.0, 0.2, 0.18);
      const flash = new B.PointLight('msl-flash', new B.Vector3(0, 0, 0), scene);
      flash.intensity = 0; flash.diffuse = new B.Color3(1.0, 0.55, 0.2); flash.specular = new B.Color3(1.0, 0.7, 0.4); flash.range = 900;
      // T2: the rift's own light, from under the turret (crimson up its flanks), and a chrome kicker from behind its left shoulder:
      // with the outline (hull()) the turret reads on a dark world and on a bright one
      const rift = new B.PointLight('msl-rift', new B.Vector3(0, 0, 0), scene);
      rift.intensity = 0; rift.diffuse = new B.Color3(1.0, 0.12, 0.1); rift.specular = new B.Color3(1.0, 0.3, 0.24); rift.range = 1400;
      const kick = new B.DirectionalLight('msl-kick', new B.Vector3(0.7, -0.5, 0.35), scene);
      kick.intensity = 5.2; kick.diffuse = new B.Color3(1.0, 0.94, 0.88); kick.specular = new B.Color3(1.0, 0.96, 0.92);
      LIGHTS = { amb, key, rim, flash, rift, kick, keyBase: key.intensity, flashK: 0, boomK: 0 };
    }
    /** a small studio rendered once into a cube: what the chrome and the steel reflect (warm softboxes, crimson strips, a dark floor) */
    async function studio() {
      try {
        const P = new B.Vector3(0, 0, -60000), list = [];
        const panel = (name, w, h, x, y, z, rx, ry, c) => {
          const m = B.MeshBuilder.CreatePlane(name, { width: w, height: h, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
          m.position = P.add(new B.Vector3(x, y, z)); m.rotation.x = rx; m.rotation.y = ry;
          const mt = new B.StandardMaterial(name, scene); mt.disableLighting = true; mt.emissiveColor = c; mt.backFaceCulling = false; m.material = mt; m.isPickable = false;
          list.push(m); return m;
        };
        panel('st-key', 900, 700, 500, 700, 700, Math.PI / 3, -Math.PI / 5, new B.Color3(2.2, 1.95, 1.7));
        panel('st-fill', 700, 900, -900, 100, 500, 0, Math.PI / 3, new B.Color3(0.5, 0.36, 0.3));
        panel('st-rimL', 220, 1800, -900, 200, -700, 0, -Math.PI / 4, new B.Color3(1.6, 0.12, 0.14));
        panel('st-rimR', 220, 1800, 900, 200, -700, 0, Math.PI / 4, new B.Color3(1.2, 0.08, 0.1));
        panel('st-top', 3000, 3000, 0, 1400, 0, Math.PI / 2, 0, new B.Color3(0.05, 0.035, 0.03));
        panel('st-floor', 3000, 3000, 0, -900, 0, Math.PI / 2, 0, new B.Color3(0.09, 0.06, 0.05));
        panel('st-strip', 2200, 90, 0, -300, -1000, 0, 0, new B.Color3(1.4, 0.55, 0.22));
        const probe = new B.ReflectionProbe('msl-studio', 128, scene, true, false);
        probe.position = P; for (const m of list) probe.renderList.push(m);
        probe.refreshRate = B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
        scene.environmentTexture = probe.cubeTexture; scene.environmentIntensity = 0.95;
        S.studio = { probe, list };
      } catch (e) { S.studioErr = String(e); }
    }

    // ---------------------------------------------------------------- the quads
    function quads() {
      const n = FX_MAX, pos = new Float32Array(n * 12), col = new Float32Array(n * 16), uv = new Float32Array(n * 8), k = new Float32Array(n * 8), idx = new Uint32Array(n * 6);
      for (let i = 0; i < n; i++) { uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); }
      const mesh = new B.Mesh('msl-fx', scene);
      mesh.setVerticesData(B.VertexBuffer.PositionKind, pos, true, 3);
      mesh.setVerticesData(B.VertexBuffer.UVKind, uv, false, 2);
      mesh.setVerticesData(B.VertexBuffer.UV2Kind, k, true, 2);
      mesh.setVerticesData(B.VertexBuffer.ColorKind, col, true, 4);
      mesh.setIndices(idx);
      const mat = new B.ShaderMaterial('msl-fx-mat', scene, { vertexSource: VS, fragmentSource: FS }, { attributes: ['position', 'uv', 'uv2', 'color'], uniforms: ['viewProjection'], needAlphaBlending: true });
      mat.alphaMode = B.Engine.ALPHA_PREMULTIPLIED; mat.backFaceCulling = false; mat.disableDepthWrite = true;
      mesh.material = mat; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true; mesh.hasVertexAlpha = true;
      mesh.renderingGroupId = 1; mesh.alphaIndex = 50;
      return { mesh, pos, col, k, n, used: 0, prev: 0 };
    }
    /** a quad: centre (world), half-extent vectors a (its length) and b (across), z at each end (a beam leans in depth) */
    function quad(cx, cy, cz, ax, ay, bx, by, r, g, b, a, kind, par, za, zb) {
      if (Q.used >= Q.n || !(a > 0.002)) return;
      const o = Q.used * 12, c = Q.used * 16, u = Q.used * 8, P = Q.pos, C = Q.col, K = Q.k, z0 = za === undefined ? cz : za, z1 = zb === undefined ? cz : zb;
      P[o] = cx - ax - bx; P[o + 1] = cy - ay - by; P[o + 2] = z0;
      P[o + 3] = cx + ax - bx; P[o + 4] = cy + ay - by; P[o + 5] = z1;
      P[o + 6] = cx + ax + bx; P[o + 7] = cy + ay + by; P[o + 8] = z1;
      P[o + 9] = cx - ax + bx; P[o + 10] = cy - ay + by; P[o + 11] = z0;
      for (let i = 0; i < 4; i++) { C[c + i * 4] = r; C[c + i * 4 + 1] = g; C[c + i * 4 + 2] = b; C[c + i * 4 + 3] = a; K[u + i * 2] = kind; K[u + i * 2 + 1] = par; }
      Q.used++;
    }
    /** a round sprite at a page point */
    const sprite = (x, y, z, size, c, a, kind, par) => quad(x, -y, z, size, 0, 0, size, c[0], c[1], c[2], a, kind, par || 0);
    /** a streak from (x0,y0) to (x1,y1) (page), bright at the second end */
    function streak(x0, y0, z0, x1, y1, z1, w, c, a, kind, par) {
      const dx = (x1 - x0) / 2, dy = -(y1 - y0) / 2, l = Math.hypot(dx, dy) || 1e-3, nx = -dy / l * w, ny = dx / l * w;
      quad((x0 + x1) / 2, -(y0 + y1) / 2, (z0 + z1) / 2, dx, dy, nx, ny, c[0], c[1], c[2], a, kind === undefined ? 2 : kind, par || 0, z0, z1);
    }
    function flush() {
      for (let i = Q.used; i < Q.prev; i++) Q.pos.fill(0, i * 12, i * 12 + 12);
      if (Q.used || Q.prev) {
        Q.mesh.updateVerticesData(B.VertexBuffer.PositionKind, Q.pos, false, false);
        Q.mesh.updateVerticesData(B.VertexBuffer.ColorKind, Q.col, false, false);
        Q.mesh.updateVerticesData(B.VertexBuffer.UV2Kind, Q.k, false, false);
      }
      Q.mesh.setEnabled(Q.used > 0);
      S.quads = Q.used; S.maxQuads = Math.max(S.maxQuads, Q.used);
      Q.prev = Q.used; Q.used = 0;
    }

    // Keep the face readable on the avatar layer when an orbit passes
    // in front or several impacts coincide. One small feathered rectangle
    // in the existing transparent pass, no copy or readback of the portrait.
    function eyeGuard(){
      const m=new B.Mesh('msl-eyes',scene);
      m.setVerticesData(B.VertexBuffer.PositionKind,[-1,-1,0,1,-1,0,1,1,0,-1,1,0],false,3);
      m.setIndices([0,1,2,0,2,3]);
      const mat=new B.ShaderMaterial('msl-eyes-mat',scene,{
        vertexSource:'precision highp float; attribute vec3 position; uniform vec4 axes; uniform vec2 eye; varying vec2 local; void main(){ local=position.xy; gl_Position=vec4(eye+axes.xy*local.x+axes.zw*local.y,0.,1.); }',
        fragmentSource:'precision mediump float; varying vec2 local; void main(){ float a=smoothstep(.58,1.,length(local)); gl_FragColor=vec4(a); }'
      },{attributes:['position'],uniforms:['eye','axes'],needAlphaBlending:true});
      // MIN keeps transparent pixels transparent and fades both premultiplied
      // colour and alpha to zero inside the opening. Nothing behind the
      // missiles is altered, including the independent portrait canvas.
      mat.alphaMode=B.Constants.ALPHA_MIN;mat.backFaceCulling=false;
      mat.disableDepthWrite=true;mat.depthFunction=B.Constants.ALWAYS;
      m.material=mat;m.renderingGroupId=2;m.isPickable=false;
      m.alwaysSelectAsActiveMesh=true;m.setEnabled(false);
      const eye=new B.Vector2(0,0),axes=new B.Vector4(0,0,0,0);
      return e=>{
        m.setEnabled(!!e);eyeBox=null;
        if(!e)return;
        const c=Math.cos(e.tilt),s=Math.sin(e.tilt),rx=e.scale*1.44,ry=e.scale*1.24;
        const x=e.x-.29*s*e.scale,y=e.y+.29*c*e.scale;
        const w=2/S.W,h=2/S.H;
        mat.setVector2('eye',eye.set(x*w-1,1-y*h));
        mat.setVector4('axes',axes.set(rx*c*w,-rx*s*h,-ry*s*w,-ry*c*h));
        eyeBox={x,y,rx,ry:Math.hypot(rx*s,ry*c)};
      };
    }

    // ---------------------------------------------------------------- his head, in depth only
    function occluder() {
      const m = B.MeshBuilder.CreateSphere('msl-head', { segments: 20, diameter: 2 }, scene);
      const mt = new B.StandardMaterial('msl-head-mat', scene); mt.disableColorWrite = true; mt.disableLighting = true; m.material = mt;
      m.renderingGroupId = 0; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.rotationQuaternion = new B.Quaternion();
      m.setEnabled(false);
      return m;
    }
    const OCC_C = [0, -0.3, -0.62], OCC_R = [1.2, 1.75, 1.0];
    function placeOccluder(lg) {
      const h = lg.head();
      const c = lg.face(OCC_C), R = h.R, s = h.scale;
      OCC.position.set(c.x, -c.y, c.z);
      // the turn: face -> page is R with page y down; world is y up, so the same R; a mirrored R (det < 0) is fine for an ellipsoid once its x column is flipped back
      const det = R[0] * (R[4] * R[8] - R[5] * R[7]) - R[1] * (R[3] * R[8] - R[5] * R[6]) + R[2] * (R[3] * R[7] - R[4] * R[6]), f = det < 0 ? -1 : 1;
      const m = B.Matrix.FromValues(f * R[0], f * R[3], f * R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, 0, 0, 0, 1);
      B.Quaternion.FromRotationMatrixToRef(m, OCC.rotationQuaternion);
      OCC.scaling.set(OCC_R[0] * s, OCC_R[1] * s, OCC_R[2] * s);
      OCC.setEnabled(true);
    }
    /** is a page point hidden by his head (behind it, inside its outline)? for the 2D tags */
    /** the head's ellipse on the tag canvas (the occluder's, 10 % larger): null when there is no head */
    function faceOnScreen(lg) {
      try { const h = lg.head(), c = lg.face(OCC_C), s = h.scale; if (!c || !(s > 0)) return null; const k = S.D / Math.max(1, S.D - c.z);
        return { x: S.W / 2 + (c.x - S.W / 2) * k, y: S.H / 2 + (c.y - S.H / 2) * k, rx: OCC_R[0] * s * k * 1.1, ry: OCC_R[1] * s * k * 1.1 }; } catch (e) { return null; }
    }
    /** a tag's box (x, y, w, h) touches that ellipse: its nearest point to the centre is inside */
    function tagOnFace(f, x, y, w, h) {
      if (!f) return false;
      const nx = clamp(f.x, x, x + w), ny = clamp(f.y, y, y + h), dx = (nx - f.x) / f.rx, dy = (ny - f.y) / f.ry;
      return dx * dx + dy * dy < 1;
    }
    function behindHead(lg, x, y, z) {
      const h = lg.head(), c = lg.face(OCC_C), s = h.scale, dx = (x - c.x) / (OCC_R[0] * s), dy = (y - c.y) / (OCC_R[1] * s);
      return z < c.z + OCC_R[2] * s * 0.3 && dx * dx + dy * dy < 1;
    }

    // ---------------------------------------------------------------- the turret
    async function turret() {
      const res = await B.SceneLoader.ImportMeshAsync('', O.base, 'turret.glb', scene);
      for (const g of res.animationGroups) g.stop();
      const node = (n) => scene.getNodeByName(n);
      const rootNode = res.meshes.find((m) => m.name === '__root__') || res.meshes[0];
      const rig = new B.TransformNode('msl-rig', scene); rig.rotationQuaternion = new B.Quaternion();
      rootNode.parent = rig;
      const N = {}; for (const n of ['turret_base', 'turret_ring', 'turret_column', 'turret_lift', 'turret_gun', 'turret_barrels', 'turret_muzzle', 'turret_sensor', 'turret_laser']) N[n] = node(n);
      for (const n of Object.keys(N)) if (!N[n]) throw new Error('turret.glb: no ' + n);
      const rest = new Map();
      for (const n of Object.values(N)) { if (!n.rotationQuaternion) n.rotationQuaternion = B.Quaternion.FromEulerVector(n.rotation); rest.set(n, { p: n.position.clone(), q: n.rotationQuaternion.clone(), s: n.scaling.clone() }); }
      const clips = {};
      for (const g of res.animationGroups) { const fps = (g.targetedAnimations[0] && g.targetedAnimations[0].animation.framePerSecond) || 60; clips[g.name] = { g, from: g.from, to: g.to, fps, len: (g.to - g.from) / fps }; }
      for (const c of ['rise', 'spinup', 'fire', 'retract']) if (!clips[c]) throw new Error('turret.glb: no clip ' + c);
      const barrels = N.turret_barrels;
      for (const m of res.meshes) if (m.material) { const mt = m.material; if ('usePhysicalLightFalloff' in mt) mt.usePhysicalLightFalloff = false; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.renderingGroupId = 1; }
      // size: the rest pose's height -> 22% of the picture
      // (every node of the turret, parents first: their world matrices are made again in this order after each picture's pose)
      const order = [rig, rootNode, ...rootNode.getDescendants(false)];
      for (const n of order) n.computeWorldMatrix(true);
      const bv = rootNode.getHierarchyBoundingVectors(true), lo = bv.min.y, hi = bv.max.y;
      const meshes = res.meshes.filter((m) => m.geometry && m.material), mats = [...new Set(meshes.map((m) => m.material))];
      T = { rig, root: rootNode, N, rest, clips, barrels, order, meshes, mats, height: Math.max(0.2, hi - lo), lo, spin: 0, spinV: 0, kick: 0, heat: 0, aimK: 0, yaw: 0, pitch: 0, state: 'idle', age: 0, shown: false,
        muzzle: { x: 0, y: 0, z: 0 }, dir: { x: 0.3, y: -0.95, z: 0 }, laser: { x: 0, y: 0, z: 0 }, lockFrom: null, smokeT: 0, sweep: 0, sens: 0 };
      hull(meshes);
      for (const mt of mats) { if ('environmentIntensity' in mt) mt.environmentIntensity = 3.4; if ('emissiveIntensity' in mt) mt.emissiveIntensity = 2.2;
        // black chrome: a neutral dark body, solid, that mirrors the room; the ruby rim and rift lights draw its edges
        if (typeof mt.metallic === 'number') mt.metallic *= 0.8; mt.alpha = 1; if ('transparencyMode' in mt) mt.transparencyMode = 0;
        const q = mt.albedoColor, k = q && q.r > 0.5 && q.r < 0.9 ? 0.8 : 1.9; if (q) { q.r *= k; q.g *= k * 0.96; q.b *= k; } }
      rig.setEnabled(false);
      layout();
    }
    // ---------------------------------------------------------------- T2: the outline (an inverted hull: each mesh again, pushed
    // out along its normals, front faces culled, one flat crimson). 4 px of light round the whole silhouette: the turret
    // reads on Hell's dark foreground and on Heaven's bright one alike. Cut by the rift's plane like the turret itself.
    const HVS = 'precision highp float; attribute vec3 position; attribute vec3 normal; uniform mat4 world; uniform mat4 viewProjection; uniform float w; uniform vec4 clip; varying float vD;' +
      'void main(){ vec4 wp = world * vec4(position + normalize(normal) * w, 1.0); vD = dot(wp.xyz, clip.xyz) + clip.w; gl_Position = viewProjection * wp; }';
    const HFS = 'precision highp float; uniform vec4 col; varying float vD; void main(){ if (vD > 0.0) discard; gl_FragColor = col; }';
    function hull(meshes) {
      const mat = new B.ShaderMaterial('msl-hull-mat', scene, { vertexSource: HVS, fragmentSource: HFS }, { attributes: ['position', 'normal'], uniforms: ['world', 'viewProjection', 'w', 'clip', 'col'] });
      mat.backFaceCulling = true; mat.cullBackFaces = O.hullFlip ? false : true;      // (the glb's meshes are mirrored by its root: THIS is the side that leaves the hull's far faces)
      mat.setFloat('w', 0.005); mat.setVector4('clip', new B.Vector4(0, 0, 0, -1)); mat.setColor4('col', new B.Color4(.85, .15, .12, 1));
      T.hull = { mat, list: [] };
      for (const m of meshes) {
        const h = new B.Mesh(m.name + '-hull', scene);
        m.geometry.applyToMesh(h); h.parent = m; h.material = mat; h.isPickable = false; h.alwaysSelectAsActiveMesh = true; h.renderingGroupId = 1;
        T.hull.list.push(h);
      }
    }
    // Let the largest impact take priority over the portal's glow.
    const BIG = { at: -9 };
    // The portal sits above LIVE comments and the floating gift notices.
    // Keep the original animated asset, launch timing and sound design.
    const RIFT = { tilt: 0.5, z: 340, x: 0.158, y: 0.605, rx: 0.165, size: 0.168, sink: 0.2, open: 0, was: 0, t: 0, ember: 0, sealed: true, c: { x: 0, y: 0 }, r: 0 };
    const persp = (z) => S.D / Math.max(1, S.D - z);
    const at = (sx, sy, z) => { const k = persp(z); return { x: S.W / 2 + (sx - S.W / 2) / k, y: S.H / 2 + (sy - S.H / 2) / k }; };
    const seen = (x, y, z) => { const k = persp(z); return { x: S.W / 2 + (x - S.W / 2) * k, y: S.H / 2 + (y - S.H / 2) * k }; };
    function layout() {
      if (!T) return;
      const k = persp(RIFT.z), s = (RIFT.size * S.H) / T.height / k, c = at(RIFT.x * S.W, RIFT.y * S.H, RIFT.z);
      RIFT.c = c; RIFT.r = (RIFT.rx * S.W) / k;
      T.rig.scaling.set(s, s, s);
      T.rig.position.set(c.x, -c.y - (T.lo + RIFT.sink) * s, RIFT.z);      // (seated in the rift: its base a little under the plane)
      B.Quaternion.RotationYawPitchRollToRef(0.95, 0, 0, T.rig.rotationQuaternion);
      T.scale = s;
      // the plane of the rift: through its centre, its normal up and toward the camera; what is under it is not drawn
      const ct = Math.cos(RIFT.tilt), st = Math.sin(RIFT.tilt), d = ct * -c.y + st * RIFT.z;
      T.plane = new B.Plane(0, -ct, -st, d);
      for (const mt of T.mats) mt.clipPlane = T.plane;
      T.hull.mat.setVector4('clip', new B.Vector4(0, -ct, -st, d));
      T.hull.mat.setFloat('w', 1.9 / (s * k));              // A narrow rim preserves the model's surface detail.
    }
    const Y = new B.Vector3(0, 1, 0), X = new B.Vector3(1, 0, 0), Z = new B.Vector3(0, 0, 1);
    // the logic's own times (js/v9/missiles.js TIMING, ms); LOCK_AT: the share of the lock by which the beam is ON his face (then the reticle snaps shut)
    const TM = Object.assign({ rise: 850, scan: 350, lock: 500, spin: 600, retract: 600 }, (root.VTMissiles && root.VTMissiles.TIMING) || null), LOCK_AT = 0.7;
    const tmpQ = new B.Quaternion(), tmpV = new B.Vector3(), tmpM = new B.Matrix();
    function clipAt(name, sec) {
      const c = T.clips[name], f = c.from + clamp(sec, 0, c.len) * c.fps;
      for (const ta of c.g.targetedAnimations) {
        const v = ta.animation.evaluate(f), p = ta.animation.targetProperty, tg = ta.target;
        if (!tg || v === undefined || v === null) continue;
        if (tg[p] && tg[p].copyFrom && v.copyFrom) tg[p].copyFrom(v); else tg[p] = v;
      }
    }
    /** the turret for this picture: its clip, the barrels' spin, the aim at his face, the recoil */
    function turretUpdate(dt, lg, res) {
      const tu = lg.turret(), st = tu.state, age = tu.age / 1000, sec = dt / 1000;
      if (st === 'idle') { if (T.shown) { T.rig.setEnabled(false); T.shown = false; } T.spinV = 0; T.heat = Math.max(0, T.heat - sec * 0.3); return; }
      if (!T.shown) { T.rig.setEnabled(true); T.shown = true; }
      for (const [n, r] of T.rest) { n.position.copyFrom(r.p); n.rotationQuaternion.copyFrom(r.q); n.scaling.copyFrom(r.s); }
      const firing = st === 'firing' && res.launch.length > 0;
      if (firing) T.fireT = 0;
      T.fireT = (T.fireT === undefined ? 9 : T.fireT) + sec;
      let spinClip = false;
      // T2: the rift tears open first (0.22 s), then it climbs out: the base up through the hole over the first half of what is
      // left (the clip's own first 0.2 s, slowed to be seen), the column, the gun and the sensor head unfolding over the rest
      if (st === 'rising') { const u = clamp((age - 0.22) / (TM.rise / 1000 - 0.22), 0, 1); clipAt('rise', u < 0.5 ? 0.2 * (1 - Math.pow(1 - u / 0.5, 2.2)) : 0.2 + 0.6 * ((u - 0.5) / 0.5)); }
      else if (st === 'retracting') clipAt('retract', age * (T.clips.retract.len / (TM.retract / 1000)));
      else if (st === 'spinning') { clipAt('spinup', age); spinClip = true; T.spin = 0; T.spinV = 41.9; }
      if ((st === 'firing' || st === 'hold') && T.fireT < 0.25) clipAt('fire', T.fireT);
      // barrels: full speed while firing; they run down in the hold, then stop
      if (!spinClip) {
        if (st === 'firing') T.spinV = Math.min(41.9, T.spinV + sec * 90);
        else T.spinV *= Math.exp(-sec / (st === 'hold' ? 0.9 : 0.25));
        T.spin = (T.spin + T.spinV * sec) % (Math.PI * 2);
        B.Quaternion.RotationAxisToRef(Z, T.spin, tmpQ); T.N.turret_barrels.rotationQuaternion.multiplyInPlace(tmpQ);
      }
      // the aim: the column turns, the gun lifts, the sensor head looks at his face (eased in after the rise, out for the retract)
      const want = st === 'rising' ? ss(0.7, 1.0, age / (TM.rise / 1000)) * 0.35 : st === 'retracting' ? 1 - ss(0, 0.45, age) : 1;
      T.aimK += (want - T.aimK) * (1 - Math.exp(-sec * 9));
      // T2, the scan: before it settles on his face the column swivels away and back across him (sweep: 0 -> +1 -> -1, then
      // home over the lock) and the sensor head sweeps faster on its own neck. The beam's far end rides the same sweep (laserDraw).
      const sc = TM.scan / 1000, lk = TM.lock / 1000;
      let sweep = 0, sens = 0;
      if (st === 'scanning') { const u = clamp(age / sc, 0, 1); sweep = Math.sin(u * Math.PI * 1.5); sens = Math.sin(u * Math.PI * 3) * (1 - 0.3 * u); }
      else if (st === 'locking') { const u = clamp(age / (lk * LOCK_AT), 0, 1), e = 1 - Math.pow(1 - u, 3); sweep = -(1 - e); sens = -(1 - e) * Math.cos(u * 9) * 0.6; }
      T.sweep = sweep; T.sens = sens;
      const head = lg.head(), F = lg.face([0, -0.2, 0]);
      for (const n of T.order) n.computeWorldMatrix(true);
      const base = T.N.turret_base;
      base.getWorldMatrix().invertToRef(tmpM);
      B.Vector3.TransformCoordinatesFromFloatsToRef(F.x, -F.y, F.z + 0.6 * head.scale, tmpM, tmpV);
      const cp = T.rest.get(T.N.turret_column).p, gp = T.rest.get(T.N.turret_gun).p;
      const dx = tmpV.x - cp.x - gp.x, dy = tmpV.y - cp.y - gp.y, dz = tmpV.z - cp.z - gp.z;
      const yaw = Math.atan2(dx, dz), pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.2, 1.25);
      T.yaw = yaw; T.pitch = pitch;
      B.Quaternion.RotationAxisToRef(Y, yaw * T.aimK + sweep * 0.52, tmpQ); T.N.turret_column.rotationQuaternion.multiplyInPlace(tmpQ);
      B.Quaternion.RotationAxisToRef(X, -pitch * T.aimK * (1 - 0.22 * Math.abs(sweep)), tmpQ); T.N.turret_gun.rotationQuaternion.multiplyInPlace(tmpQ);
      B.Quaternion.RotationAxisToRef(Y, sens * 0.7, tmpQ); T.N.turret_sensor.rotationQuaternion.multiplyInPlace(tmpQ);
      B.Quaternion.RotationAxisToRef(X, -pitch * 0.85 * T.aimK, tmpQ); T.N.turret_sensor.rotationQuaternion.multiplyInPlace(tmpQ);
      // the punch of each launch, on top of the clip's own small recoil: a hard kick back, the barrels heat up
      if (firing) { T.kick = Math.min(1.4, T.kick + 0.75); T.heat = Math.min(1, T.heat + 0.07); }
      T.kick *= Math.exp(-sec / 0.07); T.heat = Math.max(0, T.heat - sec * (st === 'firing' ? 0.08 : 0.22));
      T.N.turret_gun.position.z -= 0.07 * T.kick;
      // where the barrel and the laser are now (for the logic's launches and the beam)
      for (const n of T.order) n.computeWorldMatrix(true);
      const gp2 = T.N.turret_gun.getAbsolutePosition(); T.gunAt = { x: gp2.x, y: -gp2.y, z: gp2.z };
      const mp = T.N.turret_muzzle.getAbsolutePosition(), md = T.N.turret_muzzle.getDirection(Z), lp = T.N.turret_laser.getAbsolutePosition();
      T.muzzle.x = mp.x; T.muzzle.y = -mp.y; T.muzzle.z = mp.z; const l = Math.hypot(md.x, md.y, md.z) || 1; T.dir.x = md.x / l; T.dir.y = -md.y / l; T.dir.z = md.z / l;
      T.laser.x = lp.x; T.laser.y = -lp.y; T.laser.z = lp.z;
      T.state = st; T.age = age;
    }

    // ---------------------------------------------------------------- the missiles (thin instances of one mesh)
    async function missile() {
      const res = await B.SceneLoader.ImportMeshAsync('', O.base, 'missile.glb', scene);
      const mesh = res.meshes.find((m) => m.name === 'missile') || res.meshes.find((m) => m.getTotalVertices && m.getTotalVertices() > 0);
      if (!mesh) throw new Error('missile.glb: no mesh');
      const ex = scene.getNodeByName('missile_exhaust');
      mesh.setParent(null); mesh.position.set(0, 0, 0); mesh.rotationQuaternion = new B.Quaternion(); mesh.scaling.set(1, 1, 1);
      for (const m of res.meshes) if (m !== mesh) m.setEnabled(false);
      if (mesh.material && 'usePhysicalLightFalloff' in mesh.material) mesh.material.usePhysicalLightFalloff = false;
      mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.renderingGroupId = 1;
      mesh.computeWorldMatrix(true);
      const bb = mesh.getBoundingInfo().boundingBox, len = Math.max(0.1, bb.maximumWorld.z - bb.minimumWorld.z);
      const buf = new Float32Array(POOL * 16);
      mesh.thinInstanceSetBuffer('matrix', buf, 16, false);
      mesh.thinInstanceCount = 0; mesh.setEnabled(false);
      MSL = { mesh, buf, len, tail: ex ? ex.position.z / len : -0.457, n: 0, vis: new Map(), extra: [], q: new B.Quaternion(), s: new B.Vector3(), p: new B.Vector3(), m: new B.Matrix() };
    }
    const axX = new B.Vector3(), axY = new B.Vector3(), axZ = new B.Vector3(), UPV = new B.Vector3(0, 1, 0);
    /** one missile into the buffer: page position, direction (page), length px, roll */
    function putMissile(x, y, z, dx, dy, dz, lenPx, roll) {
      if (MSL.n >= POOL) return;
      axZ.set(dx, -dy, dz); if (axZ.lengthSquared() < 1e-8) axZ.set(0, 1, 0); axZ.normalize();
      B.Vector3.CrossToRef(UPV, axZ, axX); if (axX.lengthSquared() < 1e-6) axX.set(1, 0, 0); axX.normalize();
      B.Vector3.CrossToRef(axZ, axX, axY);
      const c = Math.cos(roll), s = Math.sin(roll), x1 = axX.x * c + axY.x * s, y1 = axX.y * c + axY.y * s, z1 = axX.z * c + axY.z * s;
      axY.set(-axX.x * s + axY.x * c, -axX.y * s + axY.y * c, -axX.z * s + axY.z * c); axX.set(x1, y1, z1);
      B.Quaternion.RotationQuaternionFromAxisToRef(axX, axY, axZ, MSL.q);
      const k = lenPx / MSL.len; MSL.s.set(k, k, k); MSL.p.set(x, -y, z);
      B.Matrix.ComposeToRef(MSL.s, MSL.q, MSL.p, MSL.m);
      MSL.m.copyToArray(MSL.buf, MSL.n * 16); MSL.n++;
    }
    function flushMissiles() {
      MSL.mesh.thinInstanceCount = MSL.n;
      if (MSL.n) MSL.mesh.thinInstanceBufferUpdated('matrix');
      MSL.mesh.setEnabled(MSL.n > 0);
      const n = MSL.n; MSL.n = 0; return n;
    }

    // ---------------------------------------------------------------- particles (CPU), drawn as quads
    const parts = [];
    function emit(o) { if (parts.length >= FX_MAX - 120) { if (o.kind === 5 || o.optional) return; parts.shift(); } parts.push(o); return o; }
    const rnd = Math.random, rs = (a) => (rnd() - 0.5) * 2 * a;
    /** DEC 11 rehearsal: smoke never parks over his face. A smoke puff whose centre falls on the face (its ellipse x 1.3)
     *  is drawn at 15 %, rising to full at the edge, so stacked blasts can't build a dark cloud over the look. */
    function smokeOnFace(fe, p) {
      if (!fe) return 1;
      const k = S.D / Math.max(1, S.D - p.z), dx = (S.W / 2 + (p.x - S.W / 2) * k - fe.x) / (fe.rx * 1.3), dy = (S.H / 2 + (p.y - S.H / 2) * k - fe.y) / (fe.ry * 1.3), d2 = dx * dx + dy * dy;
      return d2 >= 1 ? 1 : 0.15 + 0.85 * d2;
    }
    function particlesDraw(sec, fe) {
      // smoke first (it is laid OVER), back to front; then the light (added: any order)
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if ((p.kind === 5) !== (pass === 0)) continue;
          const u = p.age / p.life; if (u < 0 || u > 1) continue;
          const sz = lerp(p.s0, p.s1, p.ease ? 1 - Math.pow(1 - u, p.ease) : u), fade = p.fin ? ss(0, p.fin, u) : 1, a = p.a * fade * (1 - ss(p.fout || 0.6, 1, u)) * (p.gv ? S.gain : 1) * (p.gs ? S.smokeGain : 1) * (p.kind === 5 ? smokeOnFace(fe, p) : 1);
          const c = p.c1 ? [lerp(p.c[0], p.c1[0], u), lerp(p.c[1], p.c1[1], u), lerp(p.c[2], p.c1[2], u)] : p.c;
          if (p.kind === 2) {
            const sp = Math.hypot(p.vx, p.vy) || 1e-3, L = Math.max(sz, sp * p.stretch);
            streak(p.x - p.vx / sp * L, p.y - p.vy / sp * L, p.z, p.x, p.y, p.z, p.w || sz * 0.18, c, a, 2, 0);
          } else if (p.kind === 4) sprite(p.x, p.y, p.z, sz, c, a, 4, p.seed + clamp(1 - u * p.cool, 0, 0.999));
          else sprite(p.x, p.y, p.z, sz, c, a, p.kind, p.par || 0);
        }
      }
      // move them on
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.age += sec;
        if (p.age > p.life) { parts.splice(i, 1); continue; }
        const dr = Math.exp(-(p.drag || 0) * sec);
        p.vx *= dr; p.vy = p.vy * dr + (p.grav || 0) * sec; p.vz *= dr;
        p.x += p.vx * sec; p.y += p.vy * sec; p.z += p.vz * sec;
      }
    }

    // ---------------------------------------------------------------- the moments
    function muzzleFlash(tier) {
      const m = T.muzzle, d = T.dir, k = 0.8 + 0.12 * tier;
      emit({ kind: 3, x: m.x + d.x * 20, y: m.y + d.y * 20, z: m.z, vx: 0, vy: 0, vz: 0, s0: 90 * k, s1: 150 * k, a: 2.2, life: 0.07, age: 0, c: [1, 0.86, 0.6] });
      emit({ kind: 0, x: m.x, y: m.y, z: m.z, vx: 0, vy: 0, vz: 0, s0: 130 * k, s1: 60 * k, a: 1.6, life: 0.12, age: 0, c: [1, 0.5, 0.14] });
      emit({ kind: 2, x: m.x + d.x * 40, y: m.y + d.y * 40, z: m.z, vx: d.x * 900, vy: d.y * 900, vz: 0, s0: 26 * k, s1: 10, stretch: 0.11, w: 9 * k, a: 2.0, life: 0.09, age: 0, c: [1, 0.9, 0.7] });
      for (let i = 0; i < 7; i++) { const a = Math.atan2(d.y, d.x) + rs(0.7), v = 500 + rnd() * 900; emit({ kind: 2, x: m.x, y: m.y, z: m.z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rs(200), s0: 8, s1: 3, stretch: 0.03, w: 2.2, a: 1.6, life: 0.16 + rnd() * 0.14, age: 0, c: [1, 0.72, 0.3], drag: 3, optional: true }); }
      for (let i = 0; i < 2; i++) emit({ kind: 5, x: m.x + rs(10), y: m.y + rs(10), z: m.z, vx: d.x * 60 + rs(30), vy: d.y * 60 - 40, vz: 0, s0: 30, s1: 110, ease: 2, a: 0.5, fin: 0.1, fout: 0.3, life: 1.1 + rnd() * 0.5, age: 0, c: [0.36, 0.29, 0.25], par: rnd() * 10, drag: 1.2 });
      LIGHTS.flashK = 1;
    }
    function explode(x, y, z, tier, n, small) {
      const bt = boomTier(FG, S.t, tier, small), flashA = bt.flash; tier = bt.tier; small = bt.small;      // (a 4th big blast inside 1 s: a small pop, no flash, no sweeping rings)
      const Bm = BOOM[tier];
      GV.add(S.t, boomLight(tier, small), Bm.life * (small ? 0.75 : 1) * 1.2);      // (the light governor: fix round 4)
      SG.add(S.t, boomSmoke(tier, small), smokeLife(tier, small));      // (and its smoke's: the round-4 hold)
      const k = (small ? 0.55 : 1) * Math.min(1.6, 1 + 0.12 * Math.log2(Math.max(1, n || 1))), s = Math.min(Bm.s * k, S.W * 0.8), L = Bm.life * (small ? 0.75 : 1);
      const zz = z + 30, fireA = fireAlpha(Bm), fireC = Bm.fc !== undefined ? Bm.fc : 1.05;          // (many fireballs over one another: each fainter, so the stack keeps its colour)
      for (const c of boomCore(tier, s, S.W)) emit({ gv: 1, kind: c.kind, x, y, z: zz, vx: 0, vy: 0, vz: 0, s0: c.s0, s1: c.s1, a: c.a * (Bm.ca !== undefined ? Bm.ca : 1), life: c.life, age: 0, c: c.c });
      for (let i = 0; i < Bm.ring; i++) emit({ gv: 1, kind: 1, x, y, z: zz, vx: 0, vy: 0, vz: 0, s0: s * 0.25, s1: s * (1.5 + i * 0.9) * (Bm.rs !== undefined ? Bm.rs : tier === 5 ? 2.2 : 1), ease: 3, a: ringAlpha(Bm, i), life: 0.28 + i * 0.16 + (tier === 5 ? 0.3 : 0), age: -i * 0.04, c: tier >= 4 ? [1, 0.8, 0.45] : [1, 0.45, 0.16], par: Bm.rw !== undefined ? Bm.rw : tier >= 4 ? 0.1 : 0.16 });
      for (let i = 0; i < Bm.fire; i++) {
        const a = rnd() * Math.PI * 2, r = rnd() * s * 0.28, v = s * (0.6 + rnd() * 0.9);
        emit({ gv: 1, kind: 4, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: zz + rs(20), vx: Math.cos(a) * v, vy: Math.sin(a) * v - s * 0.15, vz: rs(40), s0: s * (0.22 + rnd() * 0.12), s1: s * (0.55 + rnd() * 0.3), ease: 2.2, a: fireA, fout: 0.55, life: L * (0.7 + rnd() * 0.5), age: -rnd() * 0.05, c: [1, 1, 1], seed: Math.floor(rnd() * 40), cool: fireC, drag: 3.2 });
      }
      for (let i = 0; i < Bm.spark; i++) {
        const a = rnd() * Math.PI * 2, v = (350 + rnd() * 1300) * (0.6 + 0.4 * tier) * (small ? 0.6 : 1);
        emit({ gv: 1, kind: 2, x, y, z: zz + rs(60), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, vz: rs(300), s0: 9, s1: 3, stretch: 0.035, w: 2.4 + rnd() * 1.6, a: 1.8, life: 0.3 + rnd() * 0.6 * (tier >= 4 ? 1.5 : 1), age: 0, c: rnd() < 0.3 ? [1, 0.95, 0.8] : [1, 0.6, 0.18], c1: [1, 0.2, 0.06], grav: 900, drag: 1.6, optional: true });
      }
      for (let i = 0; i < Bm.ember; i++) {
        const a = rnd() * Math.PI * 2, v = 80 + rnd() * 380;
        emit({ gv: 1, kind: 3, x: x + rs(s * 0.3), y: y + rs(s * 0.3), z: zz, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, vz: 0, s0: 7 + rnd() * 8, s1: 3, a: 1.4, life: 0.8 + rnd() * 1.4, age: -rnd() * 0.2, c: [1, 0.66, 0.22], c1: [0.9, 0.12, 0.08], grav: -60, drag: 1.4, optional: true });
      }
      for (let i = 0; i < Bm.smoke; i++) {
        const a = rnd() * Math.PI * 2, v = s * (0.25 + rnd() * 0.4);
        emit({ gs: 1, kind: 5, x: x + rs(s * 0.2), y: y + rs(s * 0.2), z: zz - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, vz: 0, s0: s * 0.3, s1: s * (0.45 + rnd() * 0.25), ease: 2, a: 0.32, fin: 0.18, fout: 0.4, life: Math.min(1.2, L * 0.9 + 0.3 * rnd()), age: -0.08 - rnd() * 0.1, c: [0.26, 0.2, 0.17], par: rnd() * 10, drag: 1.5 });
      }
      if (!small) {
        if (flashA) S.flash = FG.level();
        if (Bm.shake) { S.shakeK = Math.max(S.shakeK, Bm.shake); S.shakeT = 0; }
        LIGHTS.boomK = Math.max(LIGHTS.boomK, tier / 5);
      }
      return bt;
    }
    /** a swat: sparks off his face, the missile tumbles away and pops on its own */
    function swat(rec) {
      const v = { x: rec.vx * 1000, y: rec.vy * 1000, z: rec.vz * 1000 };
      for (let i = 0; i < 26; i++) { const a = Math.atan2(v.y, v.x) + rs(1.4), sp = 300 + rnd() * 1100; emit({ kind: 2, x: rec.x, y: rec.y, z: rec.z + 20, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rs(300), s0: 8, s1: 3, stretch: 0.03, w: 2.4, a: 2, life: 0.2 + rnd() * 0.3, age: 0, c: [1, 0.92, 0.7], c1: [1, 0.45, 0.12], grav: 600, drag: 2, optional: true }); }
      emit({ kind: 3, x: rec.x, y: rec.y, z: rec.z + 20, vx: 0, vy: 0, vz: 0, s0: 120, s1: 180, a: 2, life: 0.09, age: 0, c: [1, 0.95, 0.85] });
      emit({ kind: 1, x: rec.x, y: rec.y, z: rec.z + 20, vx: 0, vy: 0, vz: 0, s0: 30, s1: 170, ease: 3, a: 1.2, life: 0.22, age: 0, c: [1, 0.85, 0.6], par: 0.12 });
      MSL.extra.push({ kind: 'swat', id: rec.id, tier: rec.tier, n: rec.n, name: rec.name, viewer: rec.viewer, x: rec.x, y: rec.y, z: rec.z, v, age: 0, life: 0.55, spin: rs(14), roll: 0, dir: { x: v.x, y: v.y, z: v.z } });
      play('boom-1', 0.35, 1.35);
    }
    /** an eat: it flies into his open mouth (the Mask's eat move opens it at 1.05-1.45 s and chomps at 2.15 s) */
    function eat(rec, lg) {
      const to = lg.mouth();
      MSL.extra.push({ kind: 'eat', id: rec.id, tier: rec.tier, n: rec.n, name: rec.name, viewer: rec.viewer, x: rec.x, y: rec.y, z: rec.z, from: { x: rec.x, y: rec.y, z: rec.z }, to, age: 0, life: 2.4, roll: 0, dir: { x: rec.vx, y: rec.vy, z: rec.vz }, chomp: false });
    }

    // ---------------------------------------------------------------- the laser: the beam, the dot on his face, the lock-on reticle
    // T2: the room SEES it line up. Scanning: the beam is out already, its far end sweeping across him with the column, a
    // loose reticle riding it (ACQUIRING). Locking: the far end swings in onto the spot between his eyes while the reticle
    // closes round it; at LOCK_AT of the lock it snaps shut (a crimson pulse, never a frame-wide flash: TARGET LOCKED), and
    // it stays on him, small, while the barrels spin and fire.
    const LOCK = { a: 0, x: 0, y: 0, r: 0, text: '', on: false };

    // ---------------------------------------------------------------- T2: the damage on his face (js/v9/missiles.js createDamage: one field, face units)
    // Drawn HERE, on the missiles' own layer over the Mask, so it is the same on every look (Classic, Core, Matrix, Ethereal)
    // with no line in a look's own file: each wound's cracks (a dark split, a crimson glow, a gold core) and its hole (a
    // ragged chunk gone, dark behind, a molten edge), stuck to his face as it turns. A look that draws its own reads the same field.
    const DMG = { f: root.VTFaceDamage && typeof root.VTFaceDamage.page === 'function' ? root.VTFaceDamage.page() : null, drawn: 0, quads: 0, ember: 0, at: -9 };
    /** a bench's readout (off unless a tool turns it on): the damage's own draw and the engine's render, every picture, ms */
    const PROF = { on: false, t: 0, dmg: [], render: [] };
    const pm = (k) => { if (PROF.on) { const n = performance.now(); (PROF[k] || (PROF[k] = [])).push(n - PROF.t); PROF.t = n; } };
    const PJ = { x: 0, y: 0, z: 0 }, LOD_AT = 8, DMG_LIGHT = 0.05;
    const GOLD_HOT = [1.0, 0.72, 0.3], CRACK_RED = [1.0, 0.16, 0.1];
    /** the face's own depth at (x, y), face units: just in front of the head the missiles hide behind */
    const faceZ = (x, y) => -0.42 + Math.sqrt(Math.max(0.06, 1 - (x / 1.2) * (x / 1.2) - ((y + 0.3) / 1.75) * ((y + 0.3) / 1.75)));
    function damageDraw(lg, sec) {
      DMG.drawn = 0; DMG.quads = 0;
      const F = DMG.f; if (!F) return;
      const tms = S.t * 1000; if (!F.on(tms)) return;
      const hd = lg.head(); if (!hd.ok) return;                                  // (no face on the page: nothing to stick it to; it goes on healing)
      const D = F.sample(tms), sc = hd.scale, q0 = Q.used;
      const pt = (x, y) => { const P = lg.face([x, y, faceZ(x, y)]), w = at(P.x, P.y, P.z); w.z = P.z; return w; };
      // (fix round 1: a crack's points are put on the picture with no object made per point: the same sums as lg.face + at())
      const R = hd.R, W2 = S.W / 2, H2 = S.H / 2, WH = S.W * S.H;
      // THE WOUNDS' OWN LIGHT BUDGET (fix round 1): their glow is drawn down with the blasts' light (the governor's gain); it comes up
      // only as a big blast's light dies (0.35 of it for the first 0.9 s after a tier 4 / 5 hit, all of it by 2 s: his Mask's own
      // burst-and-reform owns that second); and all the cracks together never glow over more than DMG_LIGHT of the picture.
      let lit = 0; for (const w of D.wounds) { const ww = 2 * sc * 0.046 * 0.72 * (0.6 + 0.4 * w.open + 0.15 * w.tier) * w.grow; for (const c of w.cracks) lit += c.len * sc * ww * c.w; }
      const big = S.t - BIG.at, gk = (0.4 + 0.6 * S.gain) * (0.35 + 0.65 * ss(0.9, 2.0, big)) * Math.min(1, DMG_LIGHT * WH / Math.max(1, lit));
      const pj = (x, y) => { const z = faceZ(x, y), fz = (R[6] * x + R[7] * y + R[8] * z) * sc, k = persp(fz); PJ.x = W2 + (hd.x + (R[0] * x + R[1] * y + R[2] * z) * sc - W2) / k; PJ.y = H2 + (hd.y - (R[3] * x + R[4] * y + R[5] * z) * sc - H2) / k; PJ.z = fz; };
      const flick = 0.86 + 0.14 * Math.sin(S.t * 23), lod = D.wounds.length > LOD_AT, busyK = parts.length > 600 ? 0.35 : 1;      // (a storm: fewer embers off the wounds)
      for (const w of D.wounds) {
        const g = w.glow * flick * gk;
        // the cracks, from the spot outward, as far as they have grown
        for (const c of w.cracks) {
          // (LOD: past LOD_AT wounds a crack is drawn through every second of its points: half the quads, the same reach)
          const m = c.pts.length / 2 - 1, st = lod ? 2 : 1, n = Math.ceil(m / st), upto = w.grow * n; pj(c.pts[0], c.pts[1]); let ax = PJ.x, ay = PJ.y, az = PJ.z, j0 = 0;
          for (let i = 0; i < n && i < upto; i++) {
            const j1 = Math.min(m, j0 + st), f = Math.min(1, upto - i), x1 = c.pts[j0 * 2] + (c.pts[j1 * 2] - c.pts[j0 * 2]) * f, y1 = c.pts[j0 * 2 + 1] + (c.pts[j1 * 2 + 1] - c.pts[j0 * 2 + 1]) * f; pj(x1, y1);
            const thin = 1 - 0.55 * (i + f) / n;
            streak(ax, ay, az + 2, PJ.x, PJ.y, PJ.z + 2, sc * 0.046 * c.w * thin * (0.6 + 0.4 * w.open + 0.15 * w.tier), CRACK_RED, gk * (0.5 + 0.5 * g) * (0.45 + 0.55 * Math.min(1, w.grow * 1.6)), 11, 0.35 + 0.65 * g);
            ax = PJ.x; ay = PJ.y; az = PJ.z; j0 = j1;
          }
        }
        // the hole: a quad lying on his face (its two axes turn with his head)
        if (w.r > 0.012) {
          const c = pt(w.x, w.y), ex = pt(w.x + w.r * 1.62, w.y), ey = pt(w.x, w.y + w.r * 1.62);
          quad(c.x, -c.y, c.z + 4, ex.x - c.x, -(ex.y - c.y), ey.x - c.x, -(ey.y - c.y), 1, 1, 1, Math.min(1, 0.25 + w.open * 1.5), 10, Math.floor(w.seed * 97) + Math.min(0.98, 0.12 + 0.86 * g), c.z + 4, c.z + 4);
          // an ember or two off a fresh edge
          DMG.ember += sec * 5 * g * w.tier * busyK;
          while (DMG.ember >= 1 && parts.length < 900) { DMG.ember -= 1; const an = rnd() * Math.PI * 2, rr = w.r * sc * 0.9; emit({ kind: 3, x: c.x + Math.cos(an) * rr, y: c.y + Math.sin(an) * rr, z: c.z + 8, vx: rs(60), vy: 30 + rnd() * 110, vz: 0, s0: 4 + rnd() * 5, s1: 1.5, a: 1.2, life: 0.35 + rnd() * 0.45, age: 0, c: rnd() < 0.4 ? GOLD_HOT : CRACK_RED, c1: [0.9, 0.08, 0.06], grav: 260, drag: 1.1, optional: true }); }
          if (DMG.ember > 1) DMG.ember = 1;                                       // (the pool was full: no burst when it frees up)
        }
        DMG.drawn++;
      }
      DMG.quads = Q.used - q0;
    }
    function laserDraw(lg, st, age, t) {
      if (!(st === 'scanning' || st === 'locking' || st === 'spinning' || st === 'firing' || st === 'hold')) { LOCK.a = 0; LOCK.on = false; T.locked = false; return; }
      const head = lg.head(), dot = lg.face([0, 0.08, 0.62]), hs = head.scale;
      let k = 1, x = dot.x, y = dot.y, z = dot.z, rr = 0.42, ra = 0.5, locked = true, wide = 1;
      if (st === 'scanning') {
        const u = clamp(age / (TM.scan / 1000), 0, 1);
        x = dot.x + T.sweep * hs * 1.15; y = dot.y + hs * (0.55 - 0.35 * u) + Math.cos(u * 7) * hs * 0.12;
        k = ss(0, 0.25, u); rr = 0.62; ra = 0.75 * k; locked = false; wide = 1.5;
      } else if (st === 'locking') {
        const u = clamp(age / (TM.lock / 1000 * LOCK_AT), 0, 1), e = 1 - Math.pow(1 - u, 3), a = 2.2 + 5 * u;
        x = dot.x + T.sweep * hs * 1.15 + Math.cos(a) * hs * 0.16 * (1 - e); y = dot.y + hs * 0.2 * (1 - e) + Math.sin(a) * hs * 0.16 * (1 - e);
        rr = lerp(0.62, 0.42, e); ra = lerp(0.75, 1.0, e); locked = u >= 1; wide = lerp(1.5, 1.15, e);
        if (locked) { const v = clamp((age - TM.lock / 1000 * LOCK_AT) / 0.12, 0, 1); rr = 0.42 * (1 - 0.16 * Math.sin(v * Math.PI)); ra = 1.25; }
      } else if (st === 'spinning') ra = 0.8;
      else if (st === 'firing') ra = 0.5;
      if (st === 'hold') { k = 0.55; ra = 0.3; }
      const fl = 0.82 + 0.18 * Math.sin(t * 61) * Math.sin(t * 23), jx = st === 'firing' ? rs(3) : 0, jy = st === 'firing' ? rs(3) : 0;
      const L = T.laser;
      streak(L.x, L.y, L.z, x + jx, y + jy, z, 26 * wide, [1, 0.05, 0.08], 0.26 * k * fl, 7, 2.2);       // (its haze: the line reads at phone size)
      streak(L.x, L.y, L.z, x + jx, y + jy, z, 9 * wide, [1, 0.08, 0.1], 0.6 * k * fl, 7, 3.0);
      streak(L.x, L.y, L.z, x + jx, y + jy, z, 3.4 * wide, [1, 0.55, 0.5], 1.5 * k * fl, 7, 2.2);
      sprite(L.x, L.y, L.z + 4, 30, [1, 0.12, 0.12], 1.3 * k, 0);
      sprite(x + jx, y + jy, z + 6, 40, [1, 0.1, 0.12], 1.5 * k * fl, 0);
      sprite(x + jx, y + jy, z + 7, 16, [1, 0.8, 0.75], 1.6 * k, 3);
      // the reticle (kind 8): it turns; loose while it searches, tight and steady once it has him
      sprite(x, y, z + 8, hs * rr, [1, 0.1, 0.13], ra * (locked ? 1 : 0.85 + 0.15 * fl), 8, locked ? t * 0.6 : t * 3.2);
      if (locked && !T.locked) {
        T.locked = true;
        emit({ kind: 1, x, y, z: z + 8, vx: 0, vy: 0, vz: 0, s0: hs * 0.95, s1: hs * 0.3, ease: 2.5, a: 1.3, life: 0.2, age: 0, c: [1, 0.16, 0.16], par: 0.07 });      // (it shuts)
        emit({ kind: 1, x, y, z: z + 8, vx: 0, vy: 0, vz: 0, s0: hs * 0.3, s1: hs * 0.8, ease: 3, a: 1.1, life: 0.34, age: -0.1, c: [1, 0.24, 0.2], par: 0.1 });      // (and rings out)
        emit({ kind: 3, x, y, z: z + 9, vx: 0, vy: 0, vz: 0, s0: hs * 0.13, s1: hs * 0.24, a: 1.0, life: 0.12, age: 0, c: [1, 0.4, 0.34] });
      }
      if (st === 'scanning') T.locked = false;
      // the words under it (drawn on the tags' canvas): where it is seen, what it says
      const p = seen(x, y, z + 8), kz = persp(z + 8);
      LOCK.x = p.x; LOCK.y = p.y; LOCK.r = hs * rr * kz; LOCK.on = locked; LOCK.text = locked ? 'TARGET LOCKED' : 'ACQUIRING';
      LOCK.a = st === 'scanning' ? k : st === 'locking' ? 1 : st === 'spinning' ? 1 : st === 'firing' ? clamp(1 - age / 0.35, 0, 1) : 0;
    }
    /** LIVE uses the sender strip. Standalone scenes keep a steady label. */
    function lockLabel(x) {
      if(root.RVStage?.cannonLabel){
        root.RVStage.cannonLabel(LOCK.a>.02?LOCK.text:'');
        return;
      }
      if (!(LOCK.a > 0.02) || !LOCK.text) return;
      const px = Math.round(clamp(S.H * 0.019, 18, 44)), ty = LOCK.y + LOCK.r * 0.92 + px;
      x.save();
      x.font = '700 ' + px + 'px "MSL Chakra Petch", "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      try { x.letterSpacing = Math.round(px * 0.14) + 'px'; } catch (e) { /* an older canvas: unspaced */ }
      x.globalAlpha = clamp(LOCK.a, 0, 1);
      const w = x.measureText(LOCK.text).width + px * 1.2;
      x.fillStyle = 'rgba(12,4,5,0.72)'; x.fillRect(LOCK.x - w / 2, ty - px * 0.78, w, px * 1.56);
      x.fillStyle = LOCK.on ? '#ff2a3c' : 'rgba(255,90,100,0.9)'; x.fillRect(LOCK.x - w / 2, ty - px * 0.78, 3, px * 1.56); x.fillRect(LOCK.x + w / 2 - 3, ty - px * 0.78, 3, px * 1.56);
      x.shadowColor = 'rgba(255,30,50,0.9)'; x.shadowBlur = LOCK.on ? 14 : 6;
      x.fillStyle = LOCK.on ? '#ffe9e4' : '#ff8088'; x.fillText(LOCK.text, LOCK.x, ty + 1);
      x.restore();
    }

    // ---------------------------------------------------------------- T2: the rift it comes out of (and goes back into)
    // A torn hole in the air where the chat is: one quad of kind 9 lying on the rift's plane (its far edge behind the turret,
    // its near edge in front of it: the turret's own depth cuts it), a shaft of crimson light up out of it BEHIND the turret
    // (its silhouette reads against it), embers rising off the rim, the light under the turret. It tears open on the gift
    // (a slash that widens, sparks along it), stays while the turret is up, and seals with an ember puff once it is back down.
    function riftDraw(st, sec, t) {
      const up = st !== 'idle';
      RIFT.was = RIFT.open;
      RIFT.open = clamp(RIFT.open + (up ? sec / 0.3 : -sec / 0.38), 0, 1);
      const o = RIFT.open, c = RIFT.c, R = RIFT.r, z = RIFT.z;
      LIGHTS.rift.intensity = 0;
      if (!(o > 0.003)) return;
      const ct = Math.cos(RIFT.tilt), sn = Math.sin(RIFT.tilt);
      // (a slash first: its width leads, its height follows; a little past full and back as it lands)
      const u = clamp(o * 1.5, 0, 1), ew = up ? 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2) : ss(0, 0.8, o), eh = up ? ss(0.2, 1, o) : o * o;
      const fl = 0.86 + 0.14 * Math.sin(t * 17) * Math.sin(t * 7.3), a = (up ? ss(0, 0.2, o) : ss(0, 0.35, o));
      // (fix round 1, the light budget: the rift's shaft and glow give way to a big blast: a quarter of them for 1.8 s after a
      // tier 4 / 5 hit, back by 2.6 s. The burning rim stays. Measured: with the turret up they added about 0.03 of mean luma.)
      const yk = 0.25 + 0.75 * ss(1.8, 2.6, S.t - BIG.at);
      quad(c.x, -c.y, z, 0, -R * sn * eh * 1.18, R * ew * 1.18, 0, 1, 1, 1, a, 9, t % 512, z - R * ct * eh * 1.18, z + R * ct * eh * 1.18);
      // the shaft: light up out of the hole, behind the turret
      const zb = z - R * 0.75, top = c.y - S.H * RIFT.size * 1.25 * eh;
      streak(c.x, top, zb, c.x, c.y + 6, zb, R * 0.95 * ew, [1, 0.07, 0.09], 0.5 * a * fl * yk, 2, 0);
      streak(c.x - R * 0.2, top + 60, zb, c.x - R * 0.2, c.y + 6, zb, R * 0.42 * ew, [1, 0.2, 0.12], 0.34 * a * (1.86 - fl) * yk, 2, 0);
      streak(c.x + R * 0.3, top + 110, zb, c.x + R * 0.3, c.y + 6, zb, R * 0.3 * ew, [1, 0.3, 0.16], 0.3 * a * fl * yk, 2, 0);
      sprite(c.x, c.y, z - R * 0.3, R * 1.5 * ew, [1, 0.08, 0.08], 0.34 * a * fl * yk, 0);              // (the glow it lays round itself)
      LIGHTS.rift.position.set(c.x + R * 0.25, -c.y + R * 0.1, z + R * 0.9);
      LIGHTS.rift.intensity = 9 * a * fl;
      // it tears open: sparks out along the slash, a crack of light
      if (up && RIFT.sealed) {
        RIFT.sealed = false;
        for (let i = 0; i < 34; i++) { const d = rnd() < 0.5 ? -1 : 1, v = 500 + rnd() * 1300; emit({ kind: 2, x: c.x + rs(R * 0.5), y: c.y + rs(8), z, vx: d * v, vy: rs(260) - 160, vz: rs(200), s0: 9, s1: 3, stretch: 0.035, w: 2.6, a: 1.8, life: 0.25 + rnd() * 0.4, age: 0, c: rnd() < 0.35 ? [1, 0.9, 0.75] : [1, 0.25, 0.14], c1: [1, 0.1, 0.06], grav: 700, drag: 2.2, optional: true }); }
        emit({ kind: 7, x: c.x, y: c.y, z: z + 4, vx: 0, vy: 0, vz: 0, s0: R * 1.5, s1: R * 0.9, a: 1.6, life: 0.2, age: 0, c: [1, 0.5, 0.42], par: 60 });
        emit({ kind: 0, x: c.x, y: c.y, z: z + 4, vx: 0, vy: 0, vz: 0, s0: R * 0.7, s1: R * 1.5, a: 1.1, life: 0.26, age: 0, c: [1, 0.12, 0.1] });
      }
      // embers off the rim while it is open
      RIFT.ember += sec * (up ? 30 : 12) * o * (parts.length > 600 ? 0.5 : 1);      // (a storm: the blasts own the particles)
      while (RIFT.ember >= 1) {
        RIFT.ember -= 1;
        const an = rnd() * Math.PI * 2, q = 0.45 + rnd() * 0.5, ex = Math.cos(an) * R * q * ew, ez = Math.sin(an) * R * q * eh;
        emit({ kind: 3, x: c.x + ex, y: c.y + ez * sn, z: z + ez * ct, vx: rs(50) + ex * 0.25, vy: -(90 + rnd() * 260), vz: rs(30), s0: 6 + rnd() * 9, s1: 2, a: 1.5, life: 0.6 + rnd() * 1.0, age: 0, c: rnd() < 0.25 ? [1, 0.78, 0.4] : [1, 0.26, 0.14], c1: [0.9, 0.08, 0.06], grav: -90, drag: 0.9, optional: true });
      }
      // it seals: the last of its light folds in, an ember puff
      if (!up && !RIFT.sealed && o < 0.55) {
        RIFT.sealed = true;
        for (let i = 0; i < 40; i++) { const an = rnd() * Math.PI * 2, v = 120 + rnd() * 520; emit({ kind: 3, x: c.x + Math.cos(an) * R * 0.5, y: c.y + Math.sin(an) * R * 0.5 * sn, z, vx: Math.cos(an) * v, vy: Math.sin(an) * v * 0.5 - 260 - rnd() * 240, vz: rs(60), s0: 7 + rnd() * 9, s1: 2, a: 1.6, life: 0.6 + rnd() * 1.1, age: 0, c: rnd() < 0.3 ? [1, 0.8, 0.42] : [1, 0.3, 0.14], c1: [0.85, 0.08, 0.06], grav: 240, drag: 1.3, optional: true }); }
        for (let i = 0; i < 3; i++) emit({ kind: 5, x: c.x + rs(R * 0.4), y: c.y + rs(10), z, vx: rs(40), vy: -50 - rnd() * 50, vz: 0, s0: R * 0.3, s1: R * (0.7 + rnd() * 0.3), ease: 2, a: 0.34, fin: 0.12, fout: 0.35, life: 1.0 + rnd() * 0.5, age: 0, c: [0.3, 0.2, 0.18], par: rnd() * 10, drag: 1.2 });
        emit({ kind: 1, x: c.x, y: c.y, z: z + 4, vx: 0, vy: 0, vz: 0, s0: R * 1.2, s1: R * 0.15, ease: 2, a: 1.1, life: 0.24, age: 0, c: [1, 0.2, 0.16], par: 0.09 });
        emit({ kind: 3, x: c.x, y: c.y, z: z + 5, vx: 0, vy: 0, vz: 0, s0: R * 0.5, s1: R * 0.15, a: 1.5, life: 0.2, age: 0, c: [1, 0.55, 0.4] });
      }
    }

    /** the barrels glow hot after a burst (dull red to orange along them, brightest at the muzzle) and smoke while they cool */
    function heatDraw(st, sec) {
      if (!T.shown || !T.gunAt || T.heat < 0.03) return;
      const g = T.gunAt, m = T.muzzle, h = Math.pow(T.heat, 1.3), L = Math.hypot(m.x - g.x, m.y - g.y) || 1;
      for (let i = 0; i < 5; i++) {
        const u = 0.42 + i * 0.145, x = lerp(g.x, m.x, u), y = lerp(g.y, m.y, u), z = lerp(g.z, m.z, u) + 8;
        sprite(x, y, z, L * (0.16 + 0.05 * u), [1, lerp(0.12, 0.42, u * h), 0.04], 0.75 * h * (0.55 + 0.45 * u), 0);
      }
      sprite(m.x, m.y, m.z + 10, L * 0.22, [1, 0.62, 0.22], 0.9 * h, 0);
      T.smokeT = (T.smokeT || 0) + sec;
      if (st !== 'firing' && T.heat > 0.25 && T.smokeT > 0.09) { T.smokeT = 0; emit({ kind: 5, x: m.x + rs(6), y: m.y + rs(6), z: m.z, vx: rs(20), vy: -70 - rnd() * 40, vz: 0, s0: L * 0.08, s1: L * 0.45, ease: 1.8, a: 0.32 * T.heat, fin: 0.15, fout: 0.3, life: 1.4, age: 0, c: [0.38, 0.31, 0.27], par: rnd() * 10, drag: 0.8 }); }
    }

    // ---------------------------------------------------------------- one picture
    const seenTags = new Map();
    function draw(dtMs, res, ctx) {
      if (!S.ready || !ctx || !ctx.logic) return false;
      const lg = ctx.logic, b0 = performance.now(), dt = clamp(Number(dtMs) || 0, 0, 100), sec = dt / 1000;
      S.t += sec; S.frames++;
      resize(false);
      const eyes=ctx.head?.eyes;
      protect(eyes);
      const gate=root.RVRealCamera?.status?.().group===true ? .735 : eyes ? .605 : .524;      // GROUP CAMERA: lower, under the faces. One host: beside his body, under his face: over it the face guard rubs the launcher out
      if(gate!==RIFT.y){RIFT.y=gate;layout();}
      // what happened in the logic this step
      for (const l of res.launch) { muzzleFlash(l.tier); play('launch', 0.42 + 0.06 * l.tier, 0.92 + rnd() * 0.18); S.launches++; MSL.vis.set(l.id, { born: S.t }); }
      for (const e of res.explode) { const bt = explode(e.x, e.y, e.z, e.tier, e.n, false); play(bt.sound, 0.75 + 0.05 * bt.tier, 0.97 + rnd() * 0.06); S.hits++; S.lastBoom = { tier: e.tier, shown: bt.tier, t: S.t }; if (bt.tier >= 4) BIG.at = S.t; if (DMG.f && e.face) { try { DMG.f.hit({ tier: bt.tier, n: e.n, face: e.face }, S.t * 1000); DMG.at = S.t; } catch (er) { /* the wound is a bonus */ } } if (ctx.hit) { try { ctx.hit(bt.tier === e.tier ? e : Object.assign({}, e, { tier: bt.tier })); } catch (er) { /* the Mask's reaction is a bonus */ } } }
      for (const d of res.defended) {
        if (d.kind === 'eat') { let ok = false; try { ok = ctx.eat ? !!ctx.eat(d) : false; } catch (er) { ok = false; } if (ok) eat(d, lg); else swat(Object.assign({}, d, { vx: d.x >= lg.head().x ? 1.4 : -1.4, vy: -0.8, vz: 0.4 })); }
        else if (d.kind === 'swat') swat(d);
        else { explode(d.x, d.y, d.z, 1, 1, true); play('boom-1', 0.5, 1.1); }
      }
      if (res.changed && res.turret === 'spinning') play('spinup', 0.7, 1);
      // SHOW FIX 4: the boss fight's MOUTH MISSILES, in this layer's own missile art. This frame's list (mouthShots): a blast where one lands.
      const ml = MV.list || []; MV.list = null; let mouthHeads = 0;
      for (const l of ml) {
        if (!l.land) { mouthHeads++; continue; }
        const bt = explode(l.x, l.y, 70, 2, 1, false); MV.m.delete(l.id + ':' + l.i); S.mouthHits++;
        if (S.t - MV.boomAt > 0.2) { MV.boomAt = S.t; play(bt.sound, 0.5, 1.12 + rnd() * 0.1); }
      }
      const live = lg.live(), st = lg.turret().state;
      const busy = mouthHeads > 0 || st !== 'idle' || live.length > 0 || parts.length > 0 || MSL.extra.length > 0 || S.flash > 0.01 || S.shakeK > 0.5 || RIFT.open > 0.003 || !!(DMG.f && DMG.f.on(S.t * 1000));
      if (!busy) { if (S.shown) hide(); return false; }
      if (!S.shown) show();
      PROF.t = b0; pm('logic');
      turretUpdate(dt, lg, res); pm('turret');
      riftDraw(st, sec, S.t); pm('rift');                                // (first into the quads: everything else of the layer is laid over it)
      placeOccluder(lg);
      // the missiles in the air
      const tNow = S.t;
      for (const m of live) {
        const tl = TIER_LEN[m.tier] * Math.min(1.5, 1 + 0.08 * Math.log2(Math.max(1, m.n)));
        const sp = Math.hypot(m.vx, m.vy, m.vz), dx = sp > 1e-4 ? m.vx / sp : T.dir.x, dy = sp > 1e-4 ? m.vy / sp : T.dir.y, dz = sp > 1e-4 ? m.vz / sp : 0;
        putMissile(m.x, m.y, m.z, dx, dy, dz, tl, m.id * 1.7 + tNow * (5 + m.tier));
        exhaust(m, dx, dy, dz, tl, m.phase === 'climb' ? 1.35 : m.phase === 'dive' ? 1.25 : 1, sec);
      }
      // the eaten and the swatted, still on their way
      for (let i = MSL.extra.length - 1; i >= 0; i--) {
        const e = MSL.extra[i]; e.age += sec;
        const tl = TIER_LEN[e.tier] * Math.min(1.5, 1 + 0.08 * Math.log2(Math.max(1, e.n)));
        if (e.kind === 'swat') {
          e.v.y += 1200 * sec; e.x += e.v.x * sec; e.y += e.v.y * sec; e.z += e.v.z * sec; e.roll += e.spin * sec;
          const ca = Math.cos(e.roll * 0.7), sa = Math.sin(e.roll * 0.7);
          putMissile(e.x, e.y, e.z, ca, sa, 0.3, tl, e.roll);
          exhaust(e, ca, sa, 0.3, tl, 0.6, sec);
          if (e.age >= e.life) { explode(e.x, e.y, e.z, Math.min(2, e.tier), 1, true); play('boom-1', 0.6, 0.95); MSL.extra.splice(i, 1); }
        } else {
          const to = lg.mouth(), u = clamp(e.age / 1.35, 0, 1), w = u * u * (3 - 2 * u);
          if (u < 1) {
            const mx = (e.from.x + to.x) / 2, my = Math.min(e.from.y, to.y) - lg.head().scale * 0.5;
            const x = (1 - w) * (1 - w) * e.from.x + 2 * (1 - w) * w * mx + w * w * to.x, y = (1 - w) * (1 - w) * e.from.y + 2 * (1 - w) * w * my + w * w * to.y, z = lerp(e.from.z, to.z + 40, w);
            const dx = x - e.x, dy = y - e.y; e.x = x; e.y = y; e.z = z;
            const l = Math.hypot(dx, dy) || 1, k = lerp(1, 0.35, ss(0.75, 1, u));
            putMissile(x, y, z, dx / l, dy / l, 0, tl * k, tNow * 9);
            exhaust(e, dx / l, dy / l, 0, tl * k, 0.8 * (1 - ss(0.8, 1, u)), sec);
          } else if (!e.chomp && e.age >= 2.15) {
            e.chomp = true;
            for (let j = 0; j < 18; j++) { const a = -Math.PI / 2 + rs(1.2), v = 200 + rnd() * 500; emit({ kind: 3, x: to.x + rs(30), y: to.y, z: to.z + 50, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0, s0: 9, s1: 3, a: 1.6, life: 0.4 + rnd() * 0.4, age: 0, c: [1, 0.7, 0.25], grav: 900, drag: 1.2, optional: true }); }
            emit({ kind: 5, x: to.x, y: to.y - 20, z: to.z + 40, vx: 0, vy: -60, vz: 0, s0: 40, s1: 160, ease: 2, a: 0.4, fin: 0.1, life: 1.2, age: 0, c: [0.34, 0.27, 0.23], par: rnd() * 10 });
          }
          if (e.age >= e.life) MSL.extra.splice(i, 1);
        }
      }
      // SHOW FIX 4: the mouth missiles in the air: the same lit body and exhaust, smaller than a gift's, flown where the Mask says
      if (mouthHeads > 0) {
        const mT = root.VTFxTune && typeof root.VTFxTune.get === 'function' ? root.VTFxTune.get('missiles') : null;      // (V9 board fine controls: their size and their exhaust's strength; never moved = today's)
        const lenM = Math.max(52, S.H * 0.065) * (mT ? mT.size : 1), mo = typeof lg.mouth === 'function' ? lg.mouth() : null;
        for (const l of ml) {
          if (l.land) continue;
          const key = l.id + ':' + l.i; let m = MV.m.get(key);
          if (!m) { m = { id: l.id * 7 + l.i, tier: 2, n: 1, x: mo ? mo.x : l.x, y: mo ? mo.y : l.y, z: 70, dx: 0, dy: 1, _smk: 0 }; MV.m.set(key, m); if (MV.volley !== l.id) { MV.volley = l.id; play('launch', 0.4, 1.25 + rnd() * 0.1); S.mouthVolleys++; } }
          const ddx = l.x - m.x, ddy = l.y - m.y, d = Math.hypot(ddx, ddy); if (d > 0.5) { m.dx = ddx / d; m.dy = ddy / d; }
          m.x = l.x; m.y = l.y; m.seen = S.frames;
          putMissile(m.x, m.y, m.z, m.dx, m.dy, 0, lenM, m.id * 1.7 + tNow * 7);
          exhaust(m, m.dx, m.dy, 0, lenM, 1.2 * (mT ? mT.strength : 1), sec);
        }
      }
      for (const [key, m] of MV.m) if (m.seen !== S.frames) MV.m.delete(key);
      pm('missiles');
      laserDraw(lg, st, T.age, tNow);
      heatDraw(st, sec); pm('laser');
      // the picture shakes with a big hit; a tier 5 fills it with light
      S.shakeT += sec; const sk = S.shakeK * Math.exp(-S.shakeT * 5.5);
      if (sk < 0.3) S.shakeK = 0;
      place(sk * Math.sin(S.shakeT * 47), sk * Math.cos(S.shakeT * 39));
      S.gain = GV.gain(S.t); S.gainMin = Math.min(S.gainMin, S.gain);      // (overlapping blasts drawn down together: fix round 4)
      S.smokeGain = SG.gain(S.t); S.smokeGainMin = Math.min(S.smokeGainMin, S.smokeGain);
      S.flash = FG.level();
      if (S.flash > 0.01) quad(S.W / 2, -S.H / 2, 200, S.W * 0.6, 0, 0, S.H * 0.6, 1, 0.6, 0.48, S.flash * S.gain, 6, 0);      // (capped and warm: review M8)
      S.flash = FG.step(sec);
      particlesDraw(sec, eyeBox||faceOnScreen(lg)); pm('parts');
      const p0 = PROF.on ? performance.now() : 0;
      damageDraw(lg, sec);                                   // (T2: over the blasts' smoke, so a wound is seen the moment it is made)
      if (PROF.on) PROF.dmg.push(performance.now() - p0);
      // the lights follow: the muzzle flash lights the turret, a big blast lights it too
      LIGHTS.flash.position.set(T.muzzle.x, -T.muzzle.y, T.muzzle.z + 60);
      LIGHTS.flash.intensity = 6 * LIGHTS.flashK; LIGHTS.flashK *= Math.exp(-sec / 0.05);
      LIGHTS.key.intensity = LIGHTS.keyBase * (1 + 1.6 * LIGHTS.boomK); LIGHTS.boomK *= Math.exp(-sec / 0.2);
      flush();
      flushMissiles();
      const p1 = PROF.on ? performance.now() : 0;
      scene.render();
      if (PROF.on) { PROF.render.push(performance.now() - p1); PROF.t = performance.now(); }
      tagsDraw(lg, live); pm('tags');
      S.renders++;
      const ms = performance.now() - b0; S.ms += (ms - S.ms) * 0.05; S.msMax = Math.max(S.msMax, ms);
      return true;
    }
    /** SHOW FIX 4: this frame's mouth missiles from the Mask ([{ id, i, x, y (page px), land? }], mask-live.js mouthShots); drawn by the next draw() */
    const MV = { list: null, m: new Map(), boomAt: -1e9, volley: -1 };
    function mouthShots(list) { MV.list = Array.isArray(list) && list.length ? list : null; return !!MV.list; }
    function exhaust(m, dx, dy, dz, tl, boost, sec) {
      const tx = m.x + dx * tl * MSL.tail, ty = m.y + dy * tl * MSL.tail, tz = m.z + dz * tl * MSL.tail, fl = 0.75 + 0.25 * Math.sin(S.t * 71 + m.id) * Math.sin(S.t * 37 + m.id * 2), L = tl * 0.62 * boost * fl;
      const hot = m.tier >= 4 ? [1, 0.9, 0.62] : [1, 0.78, 0.4];
      streak(tx - dx * L, ty - dy * L, tz - dz * L, tx, ty, tz, tl * 0.13, [1, 0.32, 0.08], 1.3, 2, 0);
      streak(tx - dx * L * 0.55, ty - dy * L * 0.55, tz, tx, ty, tz, tl * 0.06, hot, 1.8, 2, 0);
      sprite(tx, ty, tz, tl * 0.32 * fl, [1, 0.45, 0.12], 1.1, 0);
      if (m.tier >= 3) sprite(m.x, m.y, m.z - 6, tl * 0.75, TIER_COL[m.tier], 0.35 + 0.1 * Math.sin(S.t * 9 + m.id), 0);
      m._smk = (m._smk || 0) + sec;
      while (m._smk > 0.024) {
        m._smk -= 0.024;
        emit({ kind: 5, x: tx - dx * L * 0.6 + rs(4), y: ty - dy * L * 0.6 + rs(4), z: tz, vx: -dx * 70 + rs(25), vy: -dy * 70 + rs(25) - 30, vz: 0, s0: tl * 0.16, s1: tl * (0.55 + 0.1 * m.tier), ease: 1.6, a: 0.3, fin: 0.12, fout: 0.35, life: 0.75 + rnd() * 0.45, age: 0, c: [0.36, 0.29, 0.25], par: rnd() * 10, drag: 1.1 });
        emit({ kind: 0, x: tx - dx * L * 0.3, y: ty - dy * L * 0.3, z: tz, vx: -dx * 40, vy: -dy * 40, vz: 0, s0: tl * 0.2, s1: tl * 0.05, a: 0.8, life: 0.16, age: 0, c: [1, 0.4, 0.1], optional: true });
        if (m.tier >= 4 && rnd() < 0.6) emit({ kind: 3, x: tx + rs(8), y: ty + rs(8), z: tz, vx: rs(160) - dx * 120, vy: rs(160) - dy * 120, vz: 0, s0: 8, s1: 2, a: 1.4, life: 0.4, age: 0, c: [1, 0.75, 0.3], grav: 300, optional: true });
      }
    }

    // ---------------------------------------------------------------- the name tags (2D, above the 3D layer)
    function fontLoad() {
      try { if (root.FontFace && root.document && root.document.fonts) { const f = new root.FontFace('MSL Chakra Petch', 'url(' + O.font + ') format("woff2")', { weight: '700' }); root.document.fonts.add(f); f.load().catch(() => null); } } catch (e) { /* Bahnschrift / Segoe UI then */ }
    }
    const TAGS_MAX = 8;
    const FONT = '700 25px "MSL Chakra Petch", "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif', FONTN = '700 22px "MSL Chakra Petch", "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif';
    function tagOf(m, n) {
      let t = seenTags.get(m.id); n = n || m.n || 1;
      const pic = O.pic && m.viewer ? O.pic(m.viewer) : null, picOk = !!(pic && pic.state === 'ok');
      if (t && t.picOk === picOk && t.n === n) return t;
      const c = (t && t.c) || root.document.createElement('canvas'), x = c.getContext('2d');
      x.font = FONT; const nw = Math.ceil(x.measureText(m.name).width); x.font = FONTN; const cnt = n > 1 ? '×' + n : '', cw = cnt ? Math.ceil(x.measureText(cnt).width) + 10 : 0;
      const hgt = 46, w = 12 + 36 + 10 + nw + cw + 16; c.width = w + 8; c.height = hgt + 8;
      x.clearRect(0, 0, c.width, c.height); x.translate(4, 4);
      const tc = TIER_COL[m.tier], glow = 'rgba(' + Math.round(tc[0] * 255) + ',' + Math.round(tc[1] * 255) + ',' + Math.round(tc[2] * 255) + ',';
      x.shadowColor = glow + (m.tier >= 3 ? '0.75)' : '0.45)'); x.shadowBlur = m.tier >= 3 ? 10 : 6;
      const r = hgt / 2; x.beginPath(); x.moveTo(r, 0); x.lineTo(w - 8, 0); x.lineTo(w, 8); x.lineTo(w, hgt); x.lineTo(r, hgt); x.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); x.closePath();
      x.fillStyle = 'rgba(14,7,7,0.82)'; x.fill(); x.shadowBlur = 0;
      x.lineWidth = 2; x.strokeStyle = m.tier >= 3 ? glow + '0.95)' : 'rgba(224,31,61,0.9)'; x.stroke();
      tagDisc(x, r, r, 17, pic, m.name);      // (his picture only once it has loaded: never the placeholder's blue / purple)
      x.beginPath(); x.arc(r, r, 17.5, 0, Math.PI * 2); x.strokeStyle = 'rgba(235,228,222,0.85)'; x.lineWidth = 1.5; x.stroke();
      x.font = FONT; x.textBaseline = 'middle'; x.fillStyle = '#f4ece6'; x.fillText(m.name, 12 + 36 + 10, r + 1);
      if (cnt) { x.font = FONTN; x.fillStyle = m.tier >= 3 ? '#ffd27a' : '#ff5a6a'; x.fillText(cnt, 12 + 36 + 10 + nw + 10, r + 1); }
      t = { c, w: c.width, h: c.height, picOk, n, a: t ? t.a : 0 };
      seenTags.set(m.id, t); if (seenTags.size > 80) seenTags.delete(seenTags.keys().next().value);
      return t;
    }
    function tagsDraw(lg, live) {
      const cv = O.tags; if (!cv) return;
      const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height);
      // A tag can be mid-flight when Review begins. Clear now instead
      // of letting a sender's name fade over the artist's clip.
      if (root.RVStage?.hideGiftLabels?.()) {
        seenTags.clear();
        root.RVStage.cannonLabel('');
        return;
      }
      lockLabel(x);
      const list = live.concat(MSL.extra.filter((e) => e.kind === 'eat' ? e.age < 1.2 : e.age < 0.3));
      const by = new Map();
      for (const m of list) { const key = (m.viewer && m.viewer.id) || m.name, g = by.get(key); if (!g) by.set(key, { m, n: m.n || 1 }); else { g.n += m.n || 1; if (m.id > g.m.id) g.m = m; } }
      const pick = new Map([...by.values()].sort((a, b) => b.m.id - a.m.id).slice(0, TAGS_MAX).map((g) => [g.m, g.n]));
      const fe = faceOnScreen(lg);
      for (const m of list) {
        const on = pick.has(m); let t = seenTags.get(m.id);
        if (!on && !t) continue;
        if (on) t = tagOf(m, pick.get(m));
        const k = S.D / Math.max(1, S.D - m.z), sx = S.W / 2 + (m.x - S.W / 2) * k, sy = S.H / 2 + (m.y - S.H / 2) * k;
        const sz = TIER_LEN[m.tier] * k;
        const live=root.RV27Review?.LIVE, scale=live?Math.min(cv.width/720,cv.height/1280):1;
        const ox=(cv.width-720*scale)/2,oy=(cv.height-1280*scale)/2;
        const fit=live?Math.min(scale,scale*(live.right-live.left)/t.w):1,w=t.w*fit,h=t.h*fit;
        const qx=Math.round(clamp(sx-w/2,live?ox+live.left*scale:4,live?ox+live.right*scale-w:cv.width-w-4));
        const qy=Math.round(clamp(sy-sz*.55-h-6,live?oy+255*scale:4,live?oy+live.bottom*scale-h:cv.height-h-4));
        const hid = root.RVStage?.textBusy?.() || behindHead(lg, m.x, m.y, m.z) || tagOnFace(fe, qx, qy, w, h), want = on && !hid ? 1 : 0;      // (DEC 11 rehearsal: a name never sits on his face; it fades as its missile closes in)
        if(tagOnFace(eyeBox,qx,qy,w,h)){t.a=0;continue;}
        t.a += (want - t.a) * 0.25;
        if (t.a < 0.03) continue;
        x.globalAlpha = t.a; x.drawImage(t.c, qx, qy, w, h);
      }
      x.globalAlpha = 1;
    }

    // ---------------------------------------------------------------- sound
    const A = sfx(O), play = A.play, setVolume = A.setVolume, setSounds = A.setOn, level = A.level;

    // ---------------------------------------------------------------- shown / hidden, warm
    function show() { canvas.style.display = 'block'; if (O.tags) O.tags.style.display = 'block'; S.shown = true; }
    function hide() {
      canvas.style.display = 'none'; S.shown = false;
      if (O.tags) { O.tags.getContext('2d').clearRect(0, 0, O.tags.width, O.tags.height); O.tags.style.display = 'none'; }
      if (T) { T.rig.setEnabled(false); T.shown = false; } if (OCC) OCC.setEnabled(false);
      RIFT.open = 0; RIFT.sealed = true; LOCK.a = 0;
      seenTags.clear();
    }
    /** everything drawn once, unseen (the canvas is hidden), so the first gift of the show costs what the tenth does */
    async function warm() {
      T.rig.setEnabled(true); OCC.setEnabled(true); OCC.scaling.set(1, 1, 1);
      protect({x:S.W*.5,y:S.H*.4,scale:4,tilt:0});
      putMissile(S.W / 2, S.H / 2, 0, 0, -1, 0, 100, 0); flushMissiles();
      for (let k = 0; k < 10; k++) quad(S.W / 2, -S.H / 2, 0, 40, 0, 0, 40, 1, 1, 1, 0.5, k, k === 4 ? 0.5 : 0.2);
      flush();
      await scene.whenReadyAsync();
      scene.render(); scene.render();      // (the studio stays where it is, 60000 px behind the page, far past the camera's far plane: a re-render of the probe still sees it)
      protect(null);
      T.rig.setEnabled(false); OCC.setEnabled(false); MSL.mesh.setEnabled(false); Q.mesh.setEnabled(false);
      canvas.style.display = 'none';
    }

    /** everything in the air gone at once, the canvas hidden (the Mask switched off) */
    function clear() { root.RVStage?.cannonLabel?.(''); if (DMG.f) DMG.f.clear(); RIFT.open = 0; RIFT.sealed = true; LOCK.a = 0; parts.length = 0; if (MSL) MSL.extra.length = 0; S.flash = 0; FG.clear(); GV.clear(); S.gain = S.gainMin = 1; SG.clear(); S.smokeGain = S.smokeGainMin = 1; S.shakeK = 0; seenTags.clear(); if (S.ready) { if (Q) { Q.used = 0; flush(); } if (S.shown) hide(); } }
    function env() { return T ? { muzzle: T.muzzle, dir: T.dir, w: S.W, h: S.H } : { w: S.W, h: S.H }; }
    function stats() { return { mouthHits: S.mouthHits, mouthVolleys: S.mouthVolleys, ready: S.ready, failed: S.failed, shown: S.shown, renders: S.renders, ms: +S.ms.toFixed(2), msMax: +S.msMax.toFixed(2), quads: S.quads, maxQuads: S.maxQuads, particles: parts.length, launches: S.launches, hits: S.hits, t: +S.t.toFixed(3), lastBoom: S.lastBoom || null, flash: +S.flash.toFixed(3), gain: +S.gain.toFixed(3), gainMin: +S.gainMin.toFixed(3), smokeGain: +S.smokeGain.toFixed(3), smokeGainMin: +S.smokeGainMin.toFixed(3), govLight: +GV.total(S.t).toFixed(3), govCap: +GV.cap().toFixed(3), flashes: FG.recent().map((x) => +x.toFixed(3)), flashMost: FG.most(), flashRefused: FG.refused(), extra: MSL ? MSL.extra.map((e) => [e.kind, +e.age.toFixed(3)]) : [], size: [S.W, S.H], volume: A.stats().volume, giftSounds: A.stats().on, sounds: A.stats().sounds, studio: S.studioErr || 'ok', turret: T ? { state: T.state, yaw: +T.yaw.toFixed(3), pitch: +T.pitch.toFixed(3), muzzle: [Math.round(T.muzzle.x), Math.round(T.muzzle.y), Math.round(T.muzzle.z)], sweep: +T.sweep.toFixed(3), box: turretBox() } : null,
      damage: (() => { const d = DMG.f ? DMG.f.sample(S.t * 1000) : null; return { on: !!(d && d.on), heal: d ? +d.heal.toFixed(3) : 1, amount: d ? +d.amount.toFixed(4) : 0, wounds: d ? d.wounds.length : 0, drawn: DMG.drawn, quads: DMG.quads, since: +(S.t - DMG.at).toFixed(3) }; })(),
      rift: { open: +RIFT.open.toFixed(3), sealed: RIFT.sealed, box: riftBox() }, lock: { a: +LOCK.a.toFixed(2), on: LOCK.on, text: LOCK.text, x: Math.round(LOCK.x), y: Math.round(LOCK.y), r: Math.round(LOCK.r) } }; }
    /** where the turret is SEEN, [x0, y0, x1, y1] in picture pixels: every mesh's box, what is under the rift's plane left out (a proof's readout: is it inside the safe zone?) */
    function turretBox() {
      if (!T || !T.shown || !T.plane) return null;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const pl = T.plane;
      for (const m of T.meshes) {
        m.computeWorldMatrix(true);
        for (const v of m.getBoundingInfo().boundingBox.vectorsWorld) {
          let y = v.y; const d = pl.normal.x * v.x + pl.normal.y * y + pl.normal.z * v.z + pl.d;
          if (d > 0) y += d / -pl.normal.y;               // (under the plane: up onto it)
          const p = seen(v.x, -y, v.z);
          x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
        }
      }
      return [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)];
    }
    function riftBox() {
      const c = RIFT.c, R = RIFT.r * 0.92, sn = Math.sin(RIFT.tilt), ct = Math.cos(RIFT.tilt);      // (0.92: where its burning rim is)
      const a = seen(c.x - R, c.y, RIFT.z), b = seen(c.x + R, c.y, RIFT.z), f = seen(c.x, c.y - R * sn, RIFT.z - R * ct), n = seen(c.x, c.y + R * sn, RIFT.z + R * ct);
      return [Math.round(a.x), Math.round(f.y), Math.round(b.x), Math.round(n.y)];
    }
    function destroy() { A.close(); try { if (engine) engine.dispose(); } catch (e) { /* ignore */ } S.ready = false; }
    return { load, draw, env, clear, setVolume, setSounds, level, stats, destroy, mouth: mouthShots, prof: PROF, active: () => S.shown, ready: () => S.ready };
  }
  root.VTMissileScene = { create, BOOM, TIER_LEN, tagDisc, sfx, flashGate, boomTier, boomCore, FLASH, GOV, boomLight, lightGov, boomSmoke, smokeLife };
})(typeof window !== 'undefined' ? window : globalThis);
