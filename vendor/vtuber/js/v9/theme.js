// V9 COLOURS (Saturday show pack): the one-tap colour THEMES and the BEAT STROBE. The pure part: no page, no clock of its
// own, no drawing. The avatar page's glue is js/v9-theme-page.js; the deck's buttons are in js/v9-deck.js.
//
//   THEMES                      the six themes, in the deck's order: { id, label, accent, set: [3-4 colours the strobe goes through] }
//   byId(id)                    a theme (anything unknown = Crimson)
//   lightOf(id)                 the light the Mask's shaders burn in for a theme (linear, 0..1): what was the constant crimson
//   maskOf(id)                  the colour the Mask itself takes (the accent; Inferno has a fire orange of its own: see MASK)
//   clean(msg) / message(state) the deck's message { t: 'v9-theme', theme, strobe, intensity } made valid / made
//   mixHex(a, b, k)             two colours mixed in linear light (the crossfade)
//   createStrobe({ maxPerSec: 3, theme }) -> { step(beat, nowMs, intensity0to100, strength = 1), setTheme(id) }
//        step = null, or ONE flash to start now: { hex, alpha, blend, wash, hit, beams, ms, n }
//        Never more than 3 flashes a second, whatever is asked for and whatever the beat detector does (STROBE_GAP_MS apart).
//   flashLook(fl, { over: 'mask' | 'page' }) -> what ONE flash puts on screen: its layers' colours, opacities and gradients
//        (js/v9-theme-page.js only turns them into elements), and light = { full, mean }: the light it can add. THE CEILING:
//        counted as plain paint over a black frame (no blend helping: the worst case, e.g. a hero's see-through page),
//        light.full <= FULL_LIGHT anywhere from the layers that cover the whole frame, light.mean <= MEAN_LIGHT over the
//        frame with the lamp: never a white or pale frame, at any intensity, on any theme. Pale colours get less paint.
//   createRunner() -> { set(msg, nowMs), paint({ mask, sign }, nowMs, { base, music, over, force }), locked(), fading(nowMs), status() }
//        the theme that is picked, its 300 ms crossfade, and the one place that paints it: mask.setColour (the face, the
//        Visualizer, the hype look and the fight's bars follow that colour by themselves), mask.setTheme (the lights the
//        shaders burn in) and sign.setAccent (the brand crimson inside his show sign).
// Crimson is the default and means "as it always was": the colour is his own pick or Auto, the lights are the house
// crimson, shuffle to the beat may move the colour. Any other theme is LOCKED: shuffle leaves the colour alone.
// Brand: black / crimson / chrome. Nothing here is purple or blue (tests/v9-colors.test.js checks every colour and
// every half-way point of every crossfade).
'use strict';
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VTTheme = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const freeze = (t) => Object.freeze({ ...t, set: Object.freeze(t.set.slice()) });
  const THEMES = Object.freeze([
    { id: 'crimson', label: 'Crimson', accent: '#e01f3d', set: ['#e01f3d', '#ff3b57', '#efe6df', '#ffb224'] },         // the house: crimson, hot crimson, chrome, gold
    { id: 'gold', label: 'Gold', accent: '#ffb224', set: ['#ffb224', '#ffd36b', '#ff8a1f', '#fff1d0'] },               // gold, pale gold, amber, a warm white
    { id: 'ice', label: 'Ice White', accent: '#f2f6f8', set: ['#f2f6f8', '#ffffff', '#e9eeef', '#efe6df'] },           // whites only (no blue): ice, pure, a soft grey-white, chrome
    { id: 'toxic', label: 'Toxic Green', accent: '#7cff00', set: ['#7cff00', '#b6ff3c', '#e4ff7a', '#3ddc00'] },       // the goo's green: acid, lime, a pale yellow-green, deep
    { id: 'inferno', label: 'Inferno Orange', accent: '#ff5a1f', set: ['#ff5a1f', '#ff8a1f', '#ffb224', '#e01f3d'] },  // fire: orange, amber, gold, back to crimson
    { id: 'chrome', label: 'Chrome', accent: '#efe6df', set: ['#efe6df', '#ffffff', '#cfc4bb', '#ffd9b8'] },           // warm whites: chrome, pure, a steel shadow, a warm glint
  ].map(freeze));
  const DEFAULT = 'crimson', FADE_MS = 300, INTENSITY_DEFAULT = 60, EXTRA = Object.freeze(['own', 'cbeat', 'gshift']);
  const BY = new Map(THEMES.map((t) => [t.id, t]));
  const byId = (id) => BY.get(id) || BY.get(DEFAULT);
  // the Mask's own colour: its points are shaded in linear light, where Inferno's accent (#ff5a1f, green 0.10 of red) burns
  // red, a second Crimson (the look check, run 2). It takes a fire orange; its accent (the swatch, the sign) stays.
  const MASK = { inferno: '#ff801f' };
  const maskOf = (id) => MASK[byId(id).id] || byId(id).accent;

  // ---------------------------------------------------------------- colour numbers
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const toLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const isHex = (h) => typeof h === 'string' && /^#[0-9a-fA-F]{6}$/.test(h);
  const hexLin = (h) => [1, 3, 5].map((i) => toLin(parseInt(h.slice(i, i + 2), 16) / 255));
  const linHex = (c) => '#' + c.map((v) => Math.round(clamp(toSrgb(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  /** a to b in linear light (k = 0 is a, 1 is b, to the digit) */
  function mixHex(a, b, k) {
    if (!(k > 0)) return a.toLowerCase(); if (k >= 1) return b.toLowerCase();
    const x = hexLin(a), y = hexLin(b);
    return linHex([x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]);
  }
  /**
   * The light a theme gives the Mask's shaders (mask-looks.js `CRIM`: the rim and side lights, the irises, the tubes of
   * the studio, the glow under the chin). The house crimson is the hand-set number the shaders always had. For the
   * others: the accent in linear light with its brightest channel at 1, then dimmed by how much brighter than crimson
   * it reads (a white light at crimson's numbers would wash the face out), and blue never leads it.
   * Inferno's hue is hand-set like crimson's: its accent's green (0x5a) is 0.10 of red in linear light, and a light that
   * thin burned the face red on the look check, a second Crimson. Fire needs about a quarter-green to read orange.
   */
  const CRIM = Object.freeze([1.0, 0.045, 0.03]), LUM = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const HUE = { inferno: [1.0, 0.27, 0.02] };
  const LIGHTS = new Map(THEMES.map((t) => {
    if (t.id === DEFAULT) return [t.id, CRIM];
    const c = HUE[t.id] || hexLin(t.accent), mx = Math.max(c[0], c[1], c[2], 1e-3), n = [c[0] / mx, c[1] / mx, c[2] / mx];
    n[2] = Math.min(n[2], Math.max(n[0], n[1]));
    const k = Math.pow(LUM(CRIM) / Math.max(LUM(CRIM), LUM(n)), 0.42);
    return [t.id, Object.freeze([n[0] * k, n[1] * k, n[2] * k])];
  }));
  const lightOf = (id) => LIGHTS.get(byId(id).id);

  // ---------------------------------------------------------------- the deck's message
  function clean(m) {
    const q = m && typeof m === 'object' ? m : {}, i = Number(q.intensity);
    const c = { theme: byId(q.theme).id, strobe: q.strobe === true, intensity: typeof q.intensity === 'number' && Number.isFinite(i) ? Math.round(clamp(i, 0, 100)) : INTENSITY_DEFAULT };
    // DEC 9: three more switches, each in the message only when it is ON (an older page reads the rest as before):
    //   own    = he picked a colour AFTER the theme: the Mask takes his colour, the theme keeps its lights (item 4)
    //   cbeat  = COLOUR BEAT: the Mask's colour steps through the theme's colours on the beat (item 5)
    //   gshift = GRADIENT SHIFT: the light the textures are shaded with glides through them on the beat (item 5)
    for (const k of EXTRA) if (q[k] === true) c[k] = true;
    return c;
  }
  // ---------------------------------------------------------------- DEC 9: the beat colour modes (both OFF until he clicks)
  // The same safety cap as the strobe: a beat is taken at most 3 times a second. A colour step is a change of hue between
  // the theme's own colours (never a flash to white: the Mask's points keep their shading), the light glides (no jump).
  const BEAT = Object.freeze({ gapMs: 334, stepMs: 70, glideMs: 260, holdMs: 2500 });
  /** the colours the Mask steps through: its home colour first, then the theme's others */
  function beatRing(id, home) {
    const h = isHex(home) ? home.toLowerCase() : maskOf(id), out = [h];
    for (const c of byId(id).set) if (c.toLowerCase() !== h && !out.includes(c.toLowerCase())) out.push(c.toLowerCase());
    return out;
  }
  /** a colour as a shader light (the numbers of LIGHTS below: brightest channel 1, dimmed to crimson's weight, blue never leads) */
  function lightFrom(hex) {
    if (hex.toLowerCase() === BY.get(DEFAULT).accent) return CRIM;
    const c = hexLin(hex), mx = Math.max(c[0], c[1], c[2], 1e-3), n = [c[0] / mx, c[1] / mx, c[2] / mx];
    n[2] = Math.min(n[2], Math.max(n[0], n[1]));
    const k = Math.pow(LUM(CRIM) / Math.max(LUM(CRIM), LUM(n)), 0.42);
    return [n[0] * k, n[1] * k, n[2] * k];
  }
  /** the lights the gradient shifts through: the theme's own first, then its other colours' (two that read the same are
   *  one stop; a theme of whites alone gets a dimmed stop, so the shift still shows) */
  function lightRing(id) {
    const home = Array.from(lightOf(id)), out = [home], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.06;
    for (const c of byId(id).set) { const l = lightFrom(c); if (out.every((o) => far(o, l))) out.push(l); }
    if (out.length < 3) out.push([home[0] * 0.5, home[1] * 0.5, home[2] * 0.5]);
    return out;
  }
  const message = (s) => ({ t: 'v9-theme', ...clean(s) });

  // ---------------------------------------------------------------- the strobe
  // The safety cap: at most 3 flashes a second (the photosensitive guideline), whatever the BPM. Two flashes are never
  // closer than STROBE_GAP_MS, so no one-second window can hold a fourth. At a tempo above 180 BPM that is every other beat.
  const STROBE_MAX = 3, STROBE_GAP_MS = 334;
  function createStrobe({ maxPerSec = STROBE_MAX, theme = DEFAULT } = {}) {
    const per = clamp(Number(maxPerSec) || STROBE_MAX, 0.2, STROBE_MAX), gap = Math.max(STROBE_GAP_MS, Math.ceil(1000 / per) + 1);
    let set = byId(theme).set, n = 0, last = -Infinity;
    function step(beat, nowMs, intensity, strength) {
      const t = Number(nowMs), i = clamp(Number(intensity) || 0, 0, 100);
      if (!Number.isFinite(t)) return null;
      if (t < last - 2000) last = t;                         // the clock started again (a page made new): wait one gap from here
      if (!beat || i <= 0 || t - last < gap) return null;    // (a clock that steps back a little: the last flash's time stands)
      last = t;
      const k = i / 100, s = strength === undefined ? 1 : clamp(Number(strength) || 0, 0, 1);
      // low = a colour WASH over the visuals (what is lit takes the colour, black stays black); from about a third up a
      // light HIT comes in on top (a lamp, its beams, the blinder); at the top the whole frame is hit
      // (SHOW FIX 2, Dec 4: "it just says on but I don't see it functioning". At his starting 60 the hit was a faint lamp in a
      // corner: a 6 % lit frame, beams at a fifth, 0.02 of light in all, on a dark Mask next to nothing. The hit now comes in
      // FAST above the wash zone: 60 is a clear light hit (the lamp, its beams, the frame lit in the theme's colour), about
      // what 85 was; 100 is unchanged. Every flash is still held to the light ceiling below, the cap and the flash ledger.)
      const hit = i <= 35 ? 0 : Math.pow((i - 35) / 65, 0.45), wash = Math.min(1, i / 35) * (1 - 0.35 * hit), beams = clamp((i - 35) / 40, 0, 1);
      const alpha = (0.10 + 0.82 * Math.pow(k, 1.1)) * (0.7 + 0.3 * s);
      const hex = set[n % set.length];
      return { hex, alpha, blend: i <= 35 ? 'overlay' : 'screen', wash, hit, beams, ms: Math.round(220 + 90 * k), n: n++ };
    }
    return { step, setTheme(id) { const s2 = byId(id).set; if (s2 !== set) { set = s2; n = 0; } }, get gap() { return gap; } };
  }

  // ---------------------------------------------------------------- the strobe's look and its LIGHT CEILING (photosensitive safety)
  // One flash is two layers over the picture. The WASH: the colour over the whole frame in the `overlay` blend (what is lit
  // takes the colour and brightens, black stays black). The HIT, in the `screen` blend: a lamp above the frame (its white-hot
  // core, the colour falling off down the picture), a fan of beams, a streak of flare, and the BLINDER: the whole frame lit
  // a little. The owner's rule: never a full white frame. So every flash is counted as if each layer were plain paint over
  // a black frame (no blend helping: the worst case, and exactly what a hero's see-through page gets), in light: relative
  // luminance added, 0 = none, 1 = the frame white. The layers that cover the whole frame (wash, blinder) may add at most
  // FULL_LIGHT anywhere (WASH_LIGHT + BLIND_LIGHT), and the whole flash at most MEAN_LIGHT over the frame. A pale colour
  // (Ice, Chrome, Gold's whites) reaches the ceiling with less paint, so it gets less: the numbers scale by its luminance.
  const WASH_LIGHT = 0.10, BLIND_LIGHT = 0.12, FULL_LIGHT = WASH_LIGHT + BLIND_LIGHT, MEAN_LIGHT = 0.30, BLIND_MAX = 0.30;
  const LAMPS = Object.freeze([22, 78, 50, 30, 70]);      // where the lamp hangs (% from the left), in turn
  const lumHex = (h) => LUM(hexLin(h));
  const rgba = (hex, a) => 'rgba(' + parseInt(hex.slice(1, 3), 16) + ',' + parseInt(hex.slice(3, 5), 16) + ',' + parseInt(hex.slice(5, 7), 16) + ',' + (Math.round(a * 1000) / 1000) + ')';
  // the gradients, as stops [where 0..1, colour, alpha] (the same lists make the page's CSS and the light count)
  const WASH_STOPS = (hex) => [[0, hex, 1], [0.55, hex, 0.86], [1, hex, 0.62]];
  const LAMP_STOPS = (hex, hot) => [[0, hot, 1], [0.14, hex, 0.95], [0.38, hex, 0.55], [0.64, hex, 0.20], [0.84, hex, 0.05], [0.96, hex, 0]];
  const BLIND_STOPS = (hex, top) => [[0, top, 1], [0.45, hex, 1], [1, hex, 0.8]];
  const MASK_STOPS = [[0, '', 1], [0.30, '', 0.75], [0.62, '', 0.22], [0.86, '', 0]];
  const BEAM_DUTY = 0.215;                                  // the beams' mean cover across their fan (lit 4.8 of every 13 degrees, soft edges)
  const css = {
    radial: (shape, at, stops) => 'radial-gradient(' + shape + ' at ' + at + ', ' + stops.map(([t, c, a]) => rgba(c, a) + ' ' + Math.round(t * 1000) / 10 + '%').join(', ') + ')',
    linear: (deg, stops) => 'linear-gradient(' + deg + 'deg, ' + stops.map(([t, c, a]) => rgba(c, a) + ' ' + Math.round(t * 1000) / 10 + '%').join(', ') + ')',
  };
  function stopAt(stops, t, L) {                            // [luminance, alpha] of a gradient at t (0..1), L = colour -> luminance
    if (t <= stops[0][0]) return [L(stops[0][1]), stops[0][2]];
    for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const a = stops[i - 1], b = stops[i], k = (t - a[0]) / (b[0] - a[0]); return [L(a[1]) + (L(b[1]) - L(a[1])) * k, a[2] + (b[2] - a[2]) * k]; }
    const z = stops[stops.length - 1]; return [L(z[1]), z[2]];
  }
  const NX = 18, NY = 32, FW = 1080, FH = 1920;             // the show's frame, sampled 18 x 32 for the count
  /** the light a look can add (plain paint over black): { full: the most anywhere from the whole-frame layers, mean, parts } */
  function flashLight(lk) {
    const memo = new Map(), L = (h) => { if (!h) return 0; let v = memo.get(h); if (v === undefined) { v = lumHex(h); memo.set(h, v); } return v; };
    const x = lk.x / 100, P = { wash: 0, blind: 0, lamp: 0, beams: 0, streak: 0 }; let full = 0;
    const hP = lk.hit.peak, sx = lk.streak.from, sTo = lk.streak.to;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const px = (i + 0.5) / NX * FW, py = (j + 0.5) / NY * FH;
      const w = stopAt(lk.wash.stops, Math.hypot((px - 0.5 * FW) / (0.85 * FW), (py - 0.44 * FH) / (0.70 * FH)), L), lw = lk.wash.peak * w[0] * w[1];
      const b = stopAt(lk.blind.stops, py / FH, L), lb = hP * lk.blind.opacity * b[0] * b[1];
      const la = stopAt(lk.lamp.stops, Math.hypot((px - x * FW) / (0.70 * FW), (py + 0.08 * FH) / (1.05 * FH)), L), ll = hP * la[0] * la[1];
      const mk = stopAt(MASK_STOPS, Math.hypot((px - x * FW) / (0.92 * FW), (py - 0.048 * FH) / (1.404 * FH)), L)[1], lbe = hP * lk.beams.opacity * mk * BEAM_DUTY * (0.5 * L(lk.hex) + 0.5 * L(lk.hot));
      let ls = 0;
      if (py >= sx * FH && py <= sTo * FH) { const st = stopAt(lk.streak.stops, (px + 0.1 * FW) / (1.2 * FW), L); ls = hP * lk.streak.opacity * st[0] * st[1]; }
      P.wash += lw; P.blind += lb; P.lamp += ll; P.beams += lbe; P.streak += ls;
      if (lw + lb > full) full = lw + lb;
    }
    const n = NX * NY; for (const k in P) P[k] /= n;
    return { full, mean: P.wash + P.blind + P.lamp + P.beams + P.streak, parts: P };
  }
  /**
   * What ONE flash (createStrobe's step) puts on screen, held to the ceiling. over = 'mask' (the Mask's picture under it)
   * or 'page' (a hero: the page may be see-through); both are counted the same, as plain paint.
   */
  function flashLook(fl, opts) {
    const over = opts && opts.over === 'page' ? 'page' : 'mask';
    const hex = isHex(fl && fl.hex) ? fl.hex.toLowerCase() : BY.get(DEFAULT).accent, n = Math.max(0, Math.floor(Number(fl && fl.n) || 0));
    const alpha = clamp(Number(fl && fl.alpha) || 0, 0, 1), hitK = clamp(Number(fl && fl.hit) || 0, 0, 1), washK = clamp(Number(fl && fl.wash) || 0, 0, 1), beamK = clamp(Number(fl && fl.beams) || 0, 0, 1);
    const hot = mixHex(hex, '#fff6ee', 0.72), top = mixHex(hex, '#fff6ee', 0.45), x = LAMPS[n % LAMPS.length];
    const Lh = Math.max(lumHex(hex), 1e-3), Lt = Math.max(lumHex(top), 1e-3);
    // the wash: as strong as asked, but never more than WASH_LIGHT of paint (a pale colour gets less)
    const washPeak = Math.min(Math.min(1, alpha * 2.2) * washK, WASH_LIGHT / Lh);
    // the hit: on at once, falling fast; the blinder never over BLIND_MAX, and never more than BLIND_LIGHT of paint
    let hitPeak = hitK > 0.004 ? Math.min(1, alpha * (0.45 + 0.55 * hitK)) : 0;
    const blindOp = hitPeak > 0 ? Math.min(0.62 * Math.pow(hitK, 1.5), BLIND_MAX, BLIND_LIGHT / (hitPeak * Lt)) : 0;      // (SHOW FIX 2: the lit frame comes in with the hit, not only at the very top of the slider)
    const bx = 25 + x / 2, by = 36;                         // the lamp's place inside the (twice as wide) beam sheet
    const lk = {
      over, hex, hot, top, x, n,
      wash: { peak: washPeak, blend: 'overlay', stops: WASH_STOPS(hex) },
      hit: { peak: hitPeak, blend: 'screen' },
      blind: { opacity: blindOp, stops: BLIND_STOPS(hex, top) },
      lamp: { stops: LAMP_STOPS(hex, hot) },
      beams: { opacity: beamK, origin: bx + '% ' + by + '%' },
      streak: { opacity: 0.35 + 0.65 * beamK, from: 0.052, to: 0.063, stops: [[0, hex, 0], [Math.max(0, x - 30) / 100, hex, 0.55], [x / 100, hot, 1], [Math.min(100, x + 30) / 100, hex, 0.55], [1, hex, 0]] },
      ms: Math.max(60, Math.round(Number(fl && fl.ms) || 250)),
    };
    let light = flashLight(lk);
    // the whole flash over MEAN_LIGHT: the hit (everything but the wash) is turned down until it fits
    if (light.mean > MEAN_LIGHT && hitPeak > 0) {
      const hitPart = light.mean - light.parts.wash, k2 = clamp((MEAN_LIGHT - light.parts.wash) / hitPart, 0, 1) * 0.999;
      lk.hit.peak = hitPeak = hitPeak * k2; light = flashLight(lk);
    }
    lk.light = light;
    lk.css = {
      wash: css.radial('ellipse 85% 70%', '50% 44%', lk.wash.stops),
      lamp: css.radial('ellipse 70% 105%', x + '% -8%', lk.lamp.stops),
      blind: css.linear(180, lk.blind.stops),
      beams: 'repeating-conic-gradient(from 97deg at ' + bx + '% ' + by + '%, ' + rgba(hex, 0) + ' 0deg, ' + rgba(hex, 0.85) + ' 1.6deg, ' + rgba(hot, 0.95) + ' 2.4deg, ' + rgba(hex, 0.85) + ' 3.2deg, ' + rgba(hex, 0) + ' 4.8deg, ' + rgba(hex, 0) + ' 13deg)',
      beamsMask: 'radial-gradient(ellipse 46% 78% at ' + bx + '% ' + by + '%, #000 0%, rgba(0,0,0,0.75) 30%, rgba(0,0,0,0.22) 62%, transparent 86%)',
      streak: css.linear(90, lk.streak.stops),
    };
    return lk;
  }

  // ---------------------------------------------------------------- the runner: the picked theme, its crossfade, what it paints
  function createRunner() {
    const st = { theme: DEFAULT, strobe: false, intensity: INTENSITY_DEFAULT };
    // the crossfade: from what was on screen when he picked (a colour, a light) to the theme, over FADE_MS
    const F = { t0: -1e9, hex: '', light: null };
    const O = { base: '', music: true, over: false };          // what the page wants under the theme: his own colour ('' = Auto), a voted colour
    const P = { mask: null, col: undefined, light: undefined, sign: undefined, signObj: null };      // what was painted last (nothing twice)
    const kAt = (now) => clamp((now - F.t0) / FADE_MS, 0, 1);
    const locked = () => st.theme !== DEFAULT;
    const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    // DEC 9, item 4 ("after selecting a theme, picking a colour no longer works"): a theme other than Crimson held the
    // Mask's colour and his own pick was never painted. A colour picked AFTER the theme (`own`, said by the deck) is
    // painted; the theme keeps its lights, its strobe colours and the sign. Auto (no colour of his) = the theme's colour.
    const ownNow = () => locked() && st.own === true && !!O.base;
    /** the Mask's colour now: '' = Auto (his own pick is `base`) */
    function colourAt(now) {
      const k = kAt(now), th = byId(st.theme);
      if (locked() && !ownNow()) return k >= 1 ? maskOf(th.id) : mixHex(F.hex || maskOf(th.id), maskOf(th.id), k);
      if (k >= 1 || !F.hex) return O.base;
      return mixHex(F.hex, O.base || th.accent, k);
    }
    /** the shaders' light now: null = the house crimson (the constant the Mask always had) */
    function lightAt(now) {
      const k = kAt(now), to = lightOf(st.theme);
      if (k >= 1 || !F.light) return locked() ? to : null;
      return mix3(F.light, to, k);
    }
    /** the accent the show sign's crimson turns to now: null = his sign as he made it */
    function signAt(now) {
      const k = kAt(now), th = byId(st.theme);
      if (k >= 1 || !F.hex) return locked() ? th.accent : null;
      return mixHex(F.signHex || BY.get(DEFAULT).accent, th.accent, k);
    }
    function set(msg, nowMs) {
      const c = clean(msg), now = Number(nowMs) || 0;
      if (c.theme !== st.theme || (c.own === true) !== (st.own === true)) {
        const hex = colourAt(now) || BY.get(DEFAULT).accent, light = lightAt(now) || CRIM, signHex = signAt(now) || BY.get(DEFAULT).accent;
        st.theme = c.theme; F.t0 = now; F.hex = hex; F.light = Array.from(light); F.signHex = signHex;
      }
      st.strobe = c.strobe; st.intensity = c.intensity;
      for (const k of EXTRA) { if (c[k] === true) st[k] = true; else delete st[k]; }
      if (!beatOn()) B.n = 0;
      return { ...st };
    }
    // ---- DEC 9, item 5: the beat colour modes
    const B = { n: 0, t: -1e9 };                             // beats taken in this run of music, and when the last one was
    const beatOn = () => st.cbeat === true || st.gshift === true;
    /** a beat of the music (real music only: the page says so). true = taken (at most 3 a second) */
    function beat(nowMs) {
      const t = Number(nowMs);
      if (!beatOn() || !Number.isFinite(t)) return false;
      if (t < B.t - 2000) B.t = -1e9;                        // the clock started again
      if (t - B.t < BEAT.gapMs) return false;
      if (t - B.t > BEAT.holdMs + FADE_MS) B.n = 0;          // the music was quiet: a new run starts from home
      B.t = t; B.n++;
      return true;
    }
    const moving = (nowMs) => beatOn() && B.n > 0 && Number(nowMs) - B.t <= BEAT.holdMs + FADE_MS + 40;
    const ease = (k) => k * k * (3 - 2 * k);
    /** COLOUR BEAT: the Mask's colour on this beat (null = its home colour) */
    function beatColour(now, home) {
      if (st.cbeat !== true || B.n === 0) return null;
      const age = now - B.t, ring = beatRing(st.theme, home), L = ring.length, cur = ring[B.n % L], prev = ring[(B.n - 1) % L];
      if (age <= BEAT.holdMs) return mixHex(prev, cur, clamp(age / BEAT.stepMs, 0, 1));
      if (age < BEAT.holdMs + FADE_MS) return mixHex(cur, ring[0], (age - BEAT.holdMs) / FADE_MS);
      return null;
    }
    /** GRADIENT SHIFT: the shaders' light on this beat (null = the theme's own) */
    function beatLight(now) {
      if (st.gshift !== true || B.n === 0) return null;
      const age = now - B.t, ring = lightRing(st.theme), L = ring.length, cur = ring[B.n % L], prev = ring[(B.n - 1) % L];
      if (age <= BEAT.holdMs) return mix3(prev, cur, ease(clamp(age / BEAT.glideMs, 0, 1)));
      if (age < BEAT.holdMs + FADE_MS) return mix3(cur, ring[0], ease((age - BEAT.holdMs) / FADE_MS));
      return null;
    }
    /**
     * Paint what the theme asks for now. Called by the page whenever its own colour changes (opts) and once a frame
     * (no opts: a crossfade steps). Only what differs from the last paint is sent. `over` = a voted colour shows for
     * its while: it wins. `force` = the Mask was made again: everything is sent.
     */
    function paint(targets, nowMs, opts) {
      const now = Number(nowMs) || 0, T = targets || {}, mask = T.mask || null, sign = T.sign || null;
      if (opts) { if (opts.base !== undefined) O.base = isHex(opts.base) ? opts.base.toLowerCase() : ''; if (opts.music !== undefined) O.music = opts.music !== false; if (opts.over !== undefined) O.over = !!opts.over; }
      const all = !!(opts && opts.force) || mask !== P.mask;
      P.mask = mask;
      let done = false;
      if (mask) {
        const home = colourAt(now), col = O.over ? O.base : (beatColour(now, home) || home), ck = col + '|' + O.music;
        if ((all || ck !== P.col) && typeof mask.setColour === 'function') { P.col = ck; mask.setColour(col || null, O.music); done = true; }
        const li = beatLight(now) || lightAt(now), lk = li ? li.map((v) => v.toFixed(4)).join(',') : '';
        if ((all || lk !== P.light) && typeof mask.setTheme === 'function') { P.light = lk; mask.setTheme(li ? { light: li } : null); done = true; }
      }
      if (sign && typeof sign.setAccent === 'function') {
        const sa = signAt(now);
        if (sign !== P.signObj || sa !== P.sign) { P.signObj = sign; P.sign = sa; sign.setAccent(sa); done = true; }
      }
      return done;
    }
    return { set, paint, beat, moving, locked, fading: (nowMs) => kAt(Number(nowMs) || 0) < 1, status: () => ({ ...st }), colourAt, lightAt, signAt };
  }

  return { BEAT, beatRing, lightRing, THEMES, DEFAULT, FADE_MS, INTENSITY_DEFAULT, STROBE_MAX, STROBE_GAP_MS, WASH_LIGHT, BLIND_LIGHT, FULL_LIGHT, MEAN_LIGHT, BLIND_MAX, LAMPS, byId, lightOf, maskOf, clean, message, mixHex, hexLin, linHex, lumHex, createStrobe, flashLook, flashLight, createRunner };
});
