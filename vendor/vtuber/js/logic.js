// Pure logic shared by avatar.html, control.html and the tests (no DOM, no Babylon). All clocks are milliseconds.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.VTLogic = factory(); root.RVBoss = { available: root.VTLogic.bossAvailable, ATTACKS: root.VTLogic.BOSS_ATTACKS }; }      // HOST BOSS: window.RVBoss.available(mode) -> the attacks that work
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /** Small deterministic random source (mulberry32). */
  function seededRandom(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------------ characters
  /** Faces per character, the mouth cells, the tracker mood map and the panel's face keys (I W E R T Y; Q is the Clip cue). */
  const CHARACTERS = {
    ryo: {
      label: 'Ryo',
      faces: ['neutral', 'happy', 'surprised', 'smug', 'bored', 'shout'],
      faceLabels: { neutral: 'Neutral', happy: 'Happy', surprised: 'Surprised', smug: 'Smug', bored: 'Bored', shout: 'Shout' },
      rest: 'neutral', talk: 'talk', loud: 'shout', blink: 'blink',
      mood: { neutral: 'neutral', happy: 'happy', surprised: 'surprised', smug: 'smug', bored: 'bored', annoyed: 'bored' },
      // faces whose own mouth is already wide open: the talking mouth does not replace it
      ownMouth: ['shout'],
      noBlink: ['shout'],
    },
    melanie: {
      label: 'Melanie',
      faces: ['neutral', 'smile', 'alarmed', 'skeptical', 'annoyed', 'blink'],
      faceLabels: { neutral: 'Deadpan', smile: 'Smile', alarmed: 'Alarmed', skeptical: 'Skeptical', annoyed: 'Annoyed', blink: 'Eyes shut' },
      rest: 'neutral', talk: 'talk', loud: 'alarmed', blink: 'blink',
      mood: { neutral: 'neutral', happy: 'smile', surprised: 'alarmed', annoyed: 'annoyed', smug: 'skeptical', bored: 'neutral' },
      ownMouth: [],
      noBlink: ['blink'],
    },
  };
  // Keep the six familiar expression hotkeys on the two authored Faceit hosts.
  const cast = globalThis.RVCast;
  // Without the cast session (node tests, a page that loads logic.js alone) the installed-files list decides, read-only.
  const installed = id => cast ? cast.allows(id) === true : globalThis.RVHostFiles?.[id] === true;
  function refreshCharacters() {
    for (const [id,label] of [['cat07','07 · Moon cat'],['hatter15','15 · Scientist']]) {
      if (installed(id)) CHARACTERS[id] = {
      ...CHARACTERS.ryo,label,
      faces:[...CHARACTERS.ryo.faces,'sad','angry'],
      faceLabels:{...CHARACTERS.ryo.faceLabels,sad:'Sad',angry:'Angry'}
    };
      else delete CHARACTERS[id];
    }
  }
  refreshCharacters();
  cast?.subscribe(refreshCharacters);
  const FACE_KEYS = ['i', 'w', 'e', 'r', 't', 'y'];      // SHOW 3.1 (12-19): Q is the Clip cue, so the first face is I (v9-deck-logic.js HERO_FACE_KEYS)
  const VENUES = Object.freeze(['foundry3d', 'willow3d', 'echo3d']);
  const BACKGROUNDS = ['transparent', 'green', 'black', 'preset:courtyard', 'preset:grove', 'preset:frostkeep', ...VENUES];
  const isCharacter = id => Object.prototype.hasOwnProperty.call(CHARACTERS, id) &&
    (!['cat07','hatter15'].includes(id) || cast?.allows(id) === true);
  // every name the Mask's background may have (mask/mask-live.js stats().backgrounds is what the picker shows; a name
  // that is not in this list is never sent on)
  const MASK_BACKGROUNDS = ['black', 'summer', 'ice', 'forge', 'nebula', 'studio', 'street'];
  // V9 BACKGROUNDS (mask/v9/worlds.js): the newer ones, offered after the seven ('face-world' = the world of the face style
  // that is on). Taking a name out of this list stops it being offered or sent; a saved one then reads as 'black'.
  // SCENE BACKGROUNDS: then the seven scenes (natural colours, his picks only: never in the beat shuffle, ruling R30)
  // (V9 PACK, Dec 4, the owner's call: + Storm Throne, last: selectable, not the opener; the default and every saved one unchanged)
  const MASK_WORLDS = ['storm', 'neon-city', 'aurora', 'matrix', 'circuit', 'shrine', 'hall', 'face-world', 'heaven', 'hell', 'ocean', 'hurricane', 'twister', 'beach', 'arctic', 'storm-throne', 'abyss-club', 'leviathan-sea', 'helix-tunnel', 'code-hallway', 'helix3d', 'subway3d', 'fractal3d', 'drive3d', 'foundry3d', 'willow3d', 'echo3d'];      // (+ DEC 9 WORLDS: mask/v9/worlds-dec9.js; + 3D WORLDS: js/v9/world3d-host.js, the ones it lists)
  const MASK_VISUALS = ['wormhole', 'ember', 'chrome'];      // >>> V9 JOURNEY (mask/v9/journey*.js): the visual systems the Mask's face transforms into <<<
  const maskBgKnown = (n) => MASK_BACKGROUNDS.includes(n) || MASK_WORLDS.includes(n);
  /** HOST WORLDS: the Mask worlds that can play as the layer behind a 3D / classic host (every one but the venues, which the hosts draw themselves) */
  const hostWorldKnown = (n) => typeof n === 'string' && maskBgKnown(n) && !VENUES.includes(n);
  // every name the Mask's Visualizer style may have (the same list as mask/mask-fx.js VISUALIZERS; a test keeps them
  // equal). A name that is not in it is never kept and never sent on, exactly as with the backgrounds.
  const MASK_VISUALIZERS = ['orb', 'tunnel', 'yinyang', 'ridges', 'blackhole', 'helix'];
  // V9: the Mask's STYLES (mask/mask-v9.js STYLES; a test keeps them equal). 'classic' = the Mask as it always was and is
  // never sent: a message without `maskStyle` reads exactly as before V9.
  const MASK_STYLES = ['classic', 'core'];
  // V9 cables: the cable looks (js/v9/mask-cables.js adds them to the Mask's own list). The picker and the message take both lists.
  const MASK_CABLE_STYLES = ['quantum', 'matrix'];
  MASK_CABLE_STYLES.push('ethereal');      // V9 ETHEREAL BIND (js/v9/mask-ethereal.js)
  MASK_CABLE_STYLES.push('scarecrow');
  MASK_CABLE_STYLES.push('neoncat', 'toxiccat', 'conjure', 'hatter');   // V9 HOST MASKS (js/v9/mask-hostmasks.js; the other hosts' looks, they ride the same picker list)     // V9 SPECTRAL SCARECROW (js/v9/mask-scarecrow.js; not a cable look, it rides the same picker list)
  const MASK_STYLES_ALL = MASK_STYLES.concat(MASK_CABLE_STYLES);
  // These looks draw their own wrist effect even without general hand powers.
  // The Hatter shares the picker group but has no built-in hand layer.
  const maskHasHands = style => style !== 'hatter' && MASK_CABLE_STYLES.includes(style);
  // GROUP CAMERA: two or more people on the host's own camera and nobody is scanned. It rides on camera mode, so every card, bar
  // and banner works as it does there; whatever needs one person's face, eyes or hands is taken out of the message here, once.
  const GROUP_DROPS = ['handFx','handFxKind','handPowers','handTest','camHands','faceCam','eyeColor','faceMoves','faceMovesSens','mochiPickup','fitHands','fitWrists','guestHands','hostHandMode','drawSpells','cast','castAt','roomAt','fitFloor','fitExpressions'];
  const isGroupCam = a => a?.groupCam===true&&a.mask===true&&a.camMode===true;
  function groupMessage(m) {
    const out = {...m};
    for (const k of GROUP_DROPS) delete out[k];
    if (m.v8 && typeof m.v8==='object' && !Array.isArray(m.v8)) out.v8 = {...m.v8, hands:false, handMoves:false};
    if (m.galaxy && typeof m.galaxy==='object' && !Array.isArray(m.galaxy)) out.galaxy = {...m.galaxy, on:false};
    out.camFrame = {...(m.camFrame&&typeof m.camFrame==='object'&&!Array.isArray(m.camFrame)?m.camFrame:{room:true}), follow:false};
    if (m.deskCam && typeof m.deskCam==='object') { const {look:_look, wait:_wait, ...cam} = m.deskCam; out.deskCam = {...cam, look:cam.turn}; }
    return out;
  }
  const wantsMaskHands = a => !!(a?.on&&a.mask&&!(a.groupCam===true&&a.camMode===true)&&(
    a.camMode||a.handFx||a.mochiPickup||a.galaxy?.on||maskHasHands(a.maskStyle)||
    (a.v8?.on!==false&&a.v8?.hands===true)||
    ['album','viz','hole','trails','fire'].some(k=>a.camHands?.[k]===true)));
  // V9 INTEGRATION (review/V9-INT-NOTES.md): what of V9 THIS BUILD shows. The one place. The owner's call (Nov 26):
  // everything built goes live on Saturday, so every name is in the list. Taking a name out hides that piece: it is
  // not offered in the VTuber window, not sent to the avatar page, and a saved setting for it reads as off.
  //   'countdown' the Show opening card (Countdown 2.0 and the transform that follows its zero)
  //   'smartcam'  the Smart camera switch and its K key (off until he switches it on)
  //   'styles'    the Mask style picker (Reactiv Core, Quantum Flow with the stream between his hands)
  //   'bgburn'    a change of background burns in behind a scan line (never a cut)
  //   'nebula'    the Aura to Nebula hype bar          'galaxy'  Galaxy Hands
  //   'handfx'    the deck's Hand effect: Particle Play (catch and throw particles) between his hands in the show
  const V9_SHOW = ['countdown', 'nebula', 'smartcam', 'galaxy', 'styles', 'bgburn', 'handfx'];
  const v9Shows = (k) => V9_SHOW.includes(k);
  /** the Mask styles he can pick in this build (classic alone = no picker) */
  const maskStylesOffered = () => v9Shows('styles') ? MASK_STYLES_ALL.filter(id =>
    !['conjure','toxiccat','neoncat','hatter'].includes(id) || cast?.allows(id) === true) : ['classic'];
  // V9 TRANSFORMS (js/v9/face-tf-*.js): what plays when the face changes (Ryo, Melanie, the Mask's styles). The first is
  // the default and what an unknown or hidden name reads as. Shipping with only the scan line = FACE_TF ['scan'] (the
  // picker is then not shown, nothing else changes). `faceTfBeat`: the change lands on the next beat / bar line.
  const FACE_TF = ['scan', 'embers', 'shatter', 'portal'];
  const faceTfOffered = () => FACE_TF;
  // V9 HYPE: the look of the hype-bar ranks (mask/mask-hype.js STYLES; a test keeps them equal). The first one, 'nebula'
  // (Aura to Nebula), is the show's own and is never sent: a message without `hypeStyle` = nebula. 'classic' = the V8 ladder.
  const HYPE_STYLES = ['nebula', 'classic', 'aura', 'orbit', 'smoke', 'material', 'stage'];
  // Source of the song strip across every picture, separate from the Mask's rank effects.
  const HYPE_BARS = Object.freeze(['auto', 'external', 'stage', 'off']);      // off: no bar and no flames
  /** the look the avatar page is REALLY drawing when it is not the one he picked ('' = nothing to say). The page's answer
   *  lags a click by up to about a second, so only an answer that arrived well AFTER the pick was sent counts (HYPE_ACK_LAG),
   *  and only a fresh one. times in ms on one clock: sentAt = the pick was sent, ackAt = the answer arrived. */
  const HYPE_ACK_LAG = 1500;
  function hypeMismatch({ picked, ackHype, ackAt, sentAt, now }) {
    if (typeof ackHype !== 'string' || !HYPE_STYLES.includes(ackHype) || ackHype === picked) return '';
    if (!(now - ackAt < 3500) || !(ackAt - sentAt >= HYPE_ACK_LAG)) return '';
    return ackHype;
  }
  // V9 CAMERA MODE: how the tracked picture sits in the avatar page: flipped, nudged (parts of the page), sized. Home = { false, 0, 0, 1 }.
  const CAM_ALIGN_HOME = { flip: false, dx: 0, dy: 0, zoom: 1, names: 0 };      // names: the lane of the viewer names, up (-) / down (+) from under his chin
  function cleanCamAlign(a) {
    const o = a && typeof a === 'object' && !Array.isArray(a) ? a : {}, n = (v, d, lo, hi) => (Number.isFinite(Number(v)) ? Math.round(Math.min(hi, Math.max(lo, Number(v))) * 1000) / 1000 : d);
    return { flip: o.flip === true, dx: n(o.dx, 0, -0.5, 0.5), dy: n(o.dy, 0, -0.5, 0.5), zoom: n(o.zoom, 1, 0.5, 2), names: n(o.names, 0, -0.8, 0.8) };
  }
  const camAlignSet = (a) => { const c = cleanCamAlign(a); return c.flip || c.dx !== 0 || c.dy !== 0 || c.zoom !== 1 || c.names !== 0; };
  // ---- V7: where the character sits in the picture, the Mask's own colour, shuffle to the beat
  // PLACE: Size (zoom) and where the middle of the face is against its usual place, in parts of the picture
  // (x: + = to the right, y: + = up). The limits keep the face at least half inside the picture: never lost.
  // Up: the middle of the face must stay in the picture. At home it sits 0.36 of the height under the top edge on the
  // heroes and 0.45 on the Mask, so that is as far up as each may go (fix round S3: +0.5 lost a hero's whole head).
  const PLACE = Object.freeze({ zoom: [0.5, 2], x: [-0.5, 0.5], y: [-0.5, 0.5], up: Object.freeze({ hero: 0.36, mask: 0.45 }) });
  /** how far up this one may go ('mask', or a hero) */
  const placeUp = (kind) => (kind === 'mask' ? PLACE.up.mask : PLACE.up.hero);
  const PLACE_HOME = Object.freeze({ zoom: 1, x: 0, y: 0 });
  /** any value -> a place inside the limits ({ zoom, x, y }; what is missing or not a number = home) */
  function cleanPlace(p, kind) {
    const n = (v, d, r) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, r[0], r[1]) : d);
    const q = p && typeof p === 'object' ? p : {};
    return { zoom: n(q.zoom, 1, PLACE.zoom), x: n(q.x, 0, PLACE.x), y: n(q.y, 0, [PLACE.y[0], kind ? placeUp(kind) : PLACE.y[1]]) };
  }
  /** '#rrggbb' (lower case) or '' for anything else */
  function cleanHex(v) { return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : ''; }
  // the one-tap colours of the Mask. Hot Pink is there by name (the owner's ask); crimson, gold and chrome are the house's.
  const MASK_SWATCHES = Object.freeze([
    { id: 'crimson', label: 'Crimson', hex: '#e01f3d' }, { id: 'hotpink', label: 'Hot Pink', hex: '#ff2d95' },
    { id: 'gold', label: 'Gold', hex: '#ffb224' }, { id: 'chrome', label: 'Chrome', hex: '#efe6df' },
    { id: 'ember', label: 'Ember', hex: '#ff5a1f' }, { id: 'ice', label: 'Ice', hex: '#35c8ff' },
    { id: 'emerald', label: 'Emerald', hex: '#1fe08a' }, { id: 'violet', label: 'Violet', hex: '#9a55ff' },
  ]);
  const SHUFFLE_LEVELS = ['calm', 'normal', 'wild', 'crazy'];      // (DEC 11 owner: + crazy; the window shows On Beat / Wild / Crazy, calm stays for old settings)
  /** h 0..360, s 0..1, v 0..1 -> '#rrggbb' */
  function hsvToHex(h, s, v) {
    h = ((Number(h) % 360) + 360) % 360; s = clamp(Number(s) || 0, 0, 1); v = clamp(Number(v) || 0, 0, 1);
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c, k = Math.floor(h / 60);
    const rgb = k === 0 ? [c, x, 0] : k === 1 ? [x, c, 0] : k === 2 ? [0, c, x] : k === 3 ? [0, x, c] : k === 4 ? [x, 0, c] : [c, 0, x];
    return '#' + rgb.map((u) => Math.round((u + m) * 255).toString(16).padStart(2, '0')).join('');
  }
  /** '#rrggbb' -> { h 0..360, s 0..1, v 0..1 } (null for anything else) */
  function hexToHsv(hex) {
    const c = cleanHex(hex); if (!c) return null;
    const r = parseInt(c.slice(1, 3), 16) / 255, g = parseInt(c.slice(3, 5), 16) / 255, b = parseInt(c.slice(5, 7), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d > 0) h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    return { h: (h + 360) % 360, s: mx ? d / mx : 0, v: mx };
  }
  // "Lift your hands into the camera ...": shown only when his hands are rarely in the picture. Judged over the last two
  // minutes of body checks (at least one minute of them, with his face there): a hand in under 3 % of the checks.
  const HANDS_HINT = { windowMs: 120000, minMs: 60000, minChecks: 300, rare: 0.03, faceShare: 0.5 };
  /** log: [[time ms, body checks, checks with a hand, face seen 0/1], ...] one row per pulse -> true = hands rarely seen */
  function handsRarelySeen(log, o = HANDS_HINT) {
    if (!Array.isArray(log) || log.length < 2) return false;
    if (log[log.length - 1][0] - log[0][0] < o.minMs) return false;
    let checks = 0, hand = 0, face = 0;
    for (const r of log) { checks += r[1]; hand += r[2]; face += r[3] ? 1 : 0; }
    if (checks < o.minChecks || face / log.length < o.faceShare) return false;
    return hand / checks < o.rare;
  }
  /** A face name this character can show as a resting face, else null. */
  function validFace(character, name) {
    const c = CHARACTERS[character];
    return c && typeof name === 'string' && c.faces.includes(name) ? name : null;
  }
  /** The resting face for a tracker mood (unknown or null mood: the character's default). */
  function moodFace(character, mood) {
    const c = CHARACTERS[character];
    if (!c) return null;
    return (typeof mood === 'string' && Object.prototype.hasOwnProperty.call(c.mood, mood)) ? c.mood[mood] : c.rest;
  }

  // ------------------------------------------------------------------ mouth from a level
  const MOUTH_DEFAULTS = Object.freeze({
    talkOn: 0.14, talkOff: 0.08, loudOn: 0.72, loudOff: 0.52,
    holdMs: 110,           // a state lasts at least this long (no flicker)
    attackMs: 12,          // level smoothing: fast up
    releaseMs: 110,        //                  slower down
    flapOpenMs: [150, 260], // steady speech: the mouth closes briefly after being open this long...
    flapShutMs: [70, 110],  // ...for this long, so a held vowel still reads as talking
    staleMs: 350,          // no level for this long = silence
  });

  /** level (0..1) -> 'closed' | 'talk' | 'loud', with hysteresis, a minimum hold, fast attack and slower release. */
  class MouthGate {
    constructor(options, seed) {
      this.o = Object.assign({}, MOUTH_DEFAULTS, options || {});
      this.rand = seededRandom(seed == null ? 7 : seed);
      this.env = 0;
      this.state = 'closed';
      this.since = -1e9;       // when the state began
      this.target = 0;
      this.targetAt = -1e9;
      this.flapUntil = -1;     // forced shut until
      this.openLimit = 0;
      this.last = null;
    }
    /** Feed the newest level (0..1) and when it was measured. */
    push(level, now) { this.target = clamp(Number(level) || 0, 0, 1); this.targetAt = now; }
    _set(state, now) {
      if (state === this.state) return;
      this.state = state; this.since = now;
      if (state !== 'closed') {
        const [a, b] = this.o.flapOpenMs;
        this.openLimit = a + (b - a) * this.rand();
      }
    }
    /** Advance to `now`; returns the state to draw. */
    update(now) {
      const o = this.o;
      const dt = this.last == null ? 16 : clamp(now - this.last, 0, 200);
      this.last = now;
      const target = now - this.targetAt > o.staleMs ? 0 : this.target;
      const tau = target > this.env ? o.attackMs : o.releaseMs;
      this.env += (target - this.env) * (1 - Math.exp(-dt / Math.max(1, tau)));
      const e = this.env, held = now - this.since >= o.holdMs;
      let want = this.state;
      if (this.state === 'closed') {
        if (now >= this.flapUntil) want = e >= o.loudOn ? 'loud' : e >= o.talkOn ? 'talk' : 'closed';
      } else if (this.state === 'talk') {
        if (e >= o.loudOn) want = 'loud';
        else if (e < o.talkOff) want = 'closed';
      } else if (e < o.talkOff) want = 'closed';
      else if (e < o.loudOff) want = 'talk';
      // steady speech: a brief shut so the mouth keeps moving
      if (want !== 'closed' && this.state !== 'closed' && now - this.since >= this.openLimit && want === this.state) {
        const [a, b] = o.flapShutMs;
        this.flapUntil = now + a + (b - a) * this.rand();
        this._set('closed', now);
        return this.state;
      }
      if (want !== this.state && held) this._set(want, now);
      return this.state;
    }
    get speaking() { return this.state !== 'closed' || this.last < this.flapUntil; }
  }

  // ------------------------------------------------------------------ blinks
  const BLINK = Object.freeze({ everyMs: [2000, 6000], lengthMs: 120 });
  /** Automatic blinks every 2-6 s (random), ~120 ms each. */
  class BlinkClock {
    constructor(seed) { this.rand = seededRandom(seed == null ? 11 : seed); this.next = -1; this.until = -1; }
    _schedule(now) { this.next = now + BLINK.everyMs[0] + (BLINK.everyMs[1] - BLINK.everyMs[0]) * this.rand(); }
    /** True while a blink shows. `allowed` false (a face that must not blink) postpones it. */
    update(now, allowed) {
      if (this.next < 0) this._schedule(now);
      if (allowed === false) { this.until = -1; return false; }
      if (this.until >= 0) {
        if (now < this.until) return true;
        this.until = -1; this._schedule(now);
      }
      if (now >= this.next) { this.until = now + BLINK.lengthMs; return true; }
      return false;
    }
  }
  const TRACKED_BLINK = Object.freeze({
    closeAt: 0.6, openAt: 0.5,    // hysteresis on the mean of both eyes (the tracker has already removed look-down and squint)
    capMs: 400,                   // a tracked closure is shown for at most this long...
    shutAt: 0.9,                  // ...unless BOTH eyes still read fully shut then (eyes really held closed)
    rearmBelow: 0.3,              // after a capped closure the eyes must open in the data before they can close again
  });
  /**
   * Tracked eyelids -> blink. Closes above `closeAt`, reopens below `openAt`.
   * A real blink lasts 0.1-0.4 s, so a closure that runs past `capMs` is treated as a lowered lid (looking down, a
   * squint, a tracking plateau) and the eyes reopen, EXCEPT while both eyes still read above `shutAt` (the tracker
   * only reports that when the lid gap is gone): then the eyes stay shut, because he really closed them. After a forced reopen nothing closes again
   * until the reading has dropped below `rearmBelow`, so a long plateau cannot blink over and over.
   */
  class TrackedBlink {
    constructor(options) { this.o = Object.assign({}, TRACKED_BLINK, options || {}); this.closed = false; this.since = 0; this.locked = false; this.t = 0; }
    update(blinkL, blinkR, now) {
      const o = this.o;
      const l = clamp(Number(blinkL) || 0, 0, 1), r = clamp(Number(blinkR) || 0, 0, 1), v = (l + r) / 2;
      this.t = Number.isFinite(now) ? now : this.t + 16;
      if (this.locked && v < o.rearmBelow) this.locked = false;
      if (this.closed) {
        if (v < o.openAt) this.closed = false;
        else if (this.t - this.since >= o.capMs && Math.min(l, r) < o.shutAt) { this.closed = false; this.locked = true; }
      } else if (!this.locked && v > o.closeAt) { this.closed = true; this.since = this.t; }
      return this.closed;
    }
  }

  // ------------------------------------------------------------------ head
  const HEAD_LIMIT = Object.freeze({ yaw: 25, pitch: 15, roll: 15 });
  /** Tracker angles (image space, degrees, ALREADY mirrored by the tracker when mirror is on) -> clamped avatar angles. */
  function headTarget(face) {
    const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return {
      yaw: clamp(n(face && face.yaw), -HEAD_LIMIT.yaw, HEAD_LIMIT.yaw),
      pitch: clamp(n(face && face.pitch), -HEAD_LIMIT.pitch, HEAD_LIMIT.pitch),
      roll: clamp(n(face && face.roll), -HEAD_LIMIT.roll, HEAD_LIMIT.roll),
    };
  }
  /** Critically damped follower (one per angle): smooth, no overshoot, frame-rate independent. */
  class Damped {
    constructor(halfLifeMs) { this.h = halfLifeMs; this.x = 0; this.v = 0; }
    update(target, dtMs) {
      const dt = clamp(dtMs, 0, 100) / 1000;
      const w = 2 * Math.LN2 / Math.max(0.001, this.h / 1000);   // stiffness from the half life
      const j = this.x - target, k = (this.v + j * w) * dt, e = Math.exp(-w * dt);
      this.x = target + (j + k) * e;
      this.v = (this.v - k * w) * e;
      return this.x;
    }
  }

  // ------------------------------------------------------------------ which face to draw
  /**
   * The face to draw this frame.
   *   manual   : a face name while the owner's pick is active, else null
   *   mood     : the tracker's mood (or null)
   *   mouth    : 'closed' | 'talk' | 'loud'
   * Returns { base, mouth } : `base` = the whole-face picture (eyes, brows, resting mouth),
   * `mouth` = a face whose MOUTH AREA ONLY is laid over it while speaking (null = keep the base's own mouth).
   */
  function pickFace(character, manual, mood, mouth) {
    const c = CHARACTERS[character];
    const base = validFace(character, manual) || moodFace(character, mood);
    let over = null;
    if (mouth === 'talk') over = c.talk;
    else if (mouth === 'loud') over = c.loud;
    if (over === base || c.ownMouth.includes(base)) over = null;
    return { base, mouth: over };
  }

  // ------------------------------------------------------------------ messages
  /** A well-formed copy of an `avatar` message (unknown values fall back to safe ones), or null. */
  function readAvatarMessage(m) {
    if (!m || m.t !== 'avatar') return null;
    if (cast) m = cast.safe(m);
    else if ((!m.mask && ['cat07','hatter15'].includes(m.character)) ||
             (m.mask && ['conjure','toxiccat','neoncat','hatter'].includes(m.maskStyle))) {
      m = { ...m, character:'ryo', mask:false, camMode:false, face:'auto', bg:'black' };
    }
    if (isGroupCam(m)) m = groupMessage(m);
    const character = isCharacter(m.character) ? m.character : 'ryo';
    const host29=m.on===true&&m.mask!==true&&['cat07','hatter15'].includes(character);
    const classic=m.on===true&&m.mask!==true&&(m.character==='ryo'||m.character==='melanie');
    const stageHands=(host29||classic) && m.guestHands===true && (['flow','fire','space'].includes(m.hostHandMode)||(m.hostHandMode==='off'&&m.on===true&&m.mochiPickup===true&&m.fitHands!==true));
    const bg = typeof m.bg === 'string' && (BACKGROUNDS.includes(m.bg) || /^preset:[a-z0-9-]{1,40}$/.test(m.bg)) ? m.bg : 'transparent';
    const face = m.face === 'auto' ? 'auto' : (validFace(character, m.face) || 'auto');
    const num = (v, d, a, b) => (Number.isFinite(Number(v)) ? clamp(Number(v), a, b) : d);
    return {
      t: 'avatar', on: m.on === true, character, bg, face,
      // HOST WORLDS (js/host28/host-world.js): a Mask world / Visualizer / Journey visual as the layer BEHIND a 3D or classic
      // host (never with the Mask itself, never a venue or a plate: the hosts draw those themselves). Not there = as before.
      ...(m.on === true && m.mask !== true && hostWorldKnown(m.hostWorld) ? { hostWorld: m.hostWorld,
        ...(MASK_VISUALIZERS.includes(m.hostViz) ? { hostViz: m.hostViz } : MASK_VISUALS.includes(m.hostVisual) ? { hostVisual: m.hostVisual } : null) } : null),
      // HOST BOSS (js/host28/host-boss.js): the fight's switches when a 3D or classic host is on stage (the Mask keeps `v8` below)
      ...(m.mask !== true && m.hostV8 && typeof m.hostV8 === 'object' && !Array.isArray(m.hostV8) ? { hostV8: cleanV8(m.hostV8) } : null),
      ...(['prism','velvet','atom'].includes(m.sceneChange)?{sceneChange:m.sceneChange}:null),
      ...(m.sceneBeat===false?{sceneBeat:false}:null),
      ...(m.mochisOn===false?{mochisOn:false}:null),      // no Mochis on the picture (not there = on)
      ...(m.lightFx===true?{lightFx:true}:null),      // LIGHTER EFFECTS, whoever the host is (not there = the full look)
      ...(m.backLights===false?{backLights:false}:null),      // BACK LIGHTS off behind any host (not there = on)
      ...(HYPE_BARS.includes(m.hypeBar) ? { hypeBar: m.hypeBar } : null),
      // Accept palette names only. Account scope and UI choices stay private.
      ...(m.ribbon && globalThis.RVColours ? {ribbon:globalThis.RVColours.pair(m.ribbon)} : null),
      ...(m.panelTheme && globalThis.RVColours ? {panelTheme:globalThis.RVColours.theme(m.panelTheme)} : null),
      ...(m.streamTimer && globalThis.RVStreamTime?{streamTimer:globalThis.RVStreamTime.screen(m.streamTimer)}:null),
      ...(m.timerQuiet===true?{timerQuiet:true}:null),
      ...(m.timerDismiss===true?{timerDismiss:true}:null),
      // Every picture can use the local show sign. Only the Mask and Camera modes host a web page.
      ...signFields(m),
      ...(m.on===true&&(m.mochiLayout==='wide'||m.mochiLayout==='clear')?{mochiLayout:m.mochiLayout}:{}),
      ...(m.on===true&&['calm','lively','wild'].includes(m.mochiMood)?{mochiMood:m.mochiMood}:{}),
      ...(typeof m.mochiPickup==='boolean'?{mochiPickup:m.on===true&&m.fitHands!==true&&m.mochiPickup}:{}),
      ...(stageHands?{guestHands:true,hostHandMode:m.hostHandMode}:{}),
      ...(host29?{
        hostProfile:[1,2,3].includes(m.hostProfile)?m.hostProfile:1,
        hostRest:Number.isSafeInteger(m.hostRest)&&m.hostRest>0?m.hostRest:0,
        ...(['auto','talk','dance'].includes(m.hostFraming)?{hostFraming:m.hostFraming}:{}),
        ...(['natural','stage','bold'].includes(m.expressionRange)?{expressionRange:m.expressionRange}:{}),
        ...(m.fitExpressions===true?{fitExpressions:true}:{}),
        ...(['clear','big'].includes(m.speechSize)?{speechSize:m.speechSize}:{}),
        ...(m.stageSmile==='soft'?{stageSmile:'soft'}:{}),
        ...(m.burst07===true&&character==='cat07'?{burst07:true}:{}),
        ...(m.burst15===true&&character==='hatter15'?{burst15:true}:{}),
        ...(m.fullBody===true?{fullBody:true,posture:m.posture==='seated'||m.posture==='standing'?m.posture:'auto'}:{}),
        ...(m.glasses===false?{glasses:false}:{}),
        ...(m.bag===true&&character==='cat07'?{bag:true}:{}),
        ...(m.cardigan===false&&character==='hatter15'?{cardigan:false}:{}),
        ...(m.signature===false?{signature:false}:{}),
        ...(m.expressionStage===true?{expressionStage:true}:{}),
      }:{}),
      faceHoldMs: num(m.faceHoldMs, 4000, 0, 600000), mirror: m.mirror === true,
      zoom: num(m.zoom, 1, 0.5, 2), offsetY: num(m.offsetY, 0, -0.5, 0.5),
      // V7: left-right (only there when it is not 0: a message without it reads exactly as before), shuffle to the beat
      // (only there when it is on), and `pv`: the page's small picture wants to see what OBS shows
      ...(num(m.offsetX, 0, -0.5, 0.5) !== 0 ? { offsetX: num(m.offsetX, 0, -0.5, 0.5) } : null),
      ...(SHUFFLE_LEVELS.includes(m.shuffle) ? { shuffle: m.shuffle } : null),
      ...(m.pv === true ? { pv: true } : null),
      ...(m.magicAuto === true ? { magicAuto: true, ...(['calm', 'lively', 'wild'].includes(m.magicLevel) ? { magicLevel: m.magicLevel } : null) } : null),   // SHOW 3.1 MAGIC AUTO (js/v9/magic-auto.js): the master switch and its sensitivity (no field = off)
      ...(m.fitHands === true ? { fitHands:true } : null),
      // `pick`: a number the page raises each time he picks a look himself. While shuffle runs, a new number means
      // "show exactly what the message says again" (his pick wins at once; shuffle goes on from there)
      ...(num(m.pick, 0, 0, 1e9) > 0 ? { pick: num(m.pick, 0, 0, 1e9) } : null),
      // round 5: eyes on camera (the Mask and the heroes) is ON unless the message says `eyes: false`
      ...(m.eyes === false ? { eyes: false } : null),
      ...(m.sounds === false ? { sounds: false } : null),   // gift sounds off for the heroes (the Mask has maskSounds)
      // V9 TRANSFORMS: what a change of face plays (not there = the scan line) and whether it lands on the beat (not there = at once)
      ...(m.faceTf !== FACE_TF[0] && faceTfOffered().includes(m.faceTf) ? { faceTf: m.faceTf } : null),
      ...(m.faceTfBeat === true ? { faceTfBeat: true } : null),
      // V4: the Mask is a third choice. `character` stays one of the two heroes (older pages only know those); `mask`
      // says the mask is shown instead, with its own mode, background and gift sounds. gifts / rest: the numbers the
      // server gives the gift list and the saved resting face (a change = the avatar page reads them again).
      // (The fields are only there when the Mask is chosen: a message without it reads exactly as before.)
      ...(m.mask === true ? {
        mask: true, maskMode: m.maskMode === 'visualizer' ? 'visualizer' : 'face',
        maskBg: maskBgKnown(m.maskBg) ? m.maskBg : 'black', maskSounds: m.maskSounds !== false,
        maskGifts: num(m.maskGifts, 0, 0, 1e15), maskRest: num(m.maskRest, 0, 0, 1e15),
        maskViz: MASK_VISUALIZERS.includes(m.maskViz) ? m.maskViz : '',   // the Visualizer's style ('' = the mask's own first one)
        ...(m.maskStyle !== 'classic' && maskStylesOffered().includes(m.maskStyle) ? { maskStyle: m.maskStyle } : null),   // V9: a style on top of the Mask (not there = classic)
        ...(MASK_VISUALS.includes(m.maskVisual) && m.camMode !== true ? { maskVisual: m.maskVisual } : null),      // >>> V9 JOURNEY: a visual in the face's place; only the avatar page itself sets it (js/v9/journey-page.js); not there = his face <<<
        ...(m.maskCam === 'smart' && v9Shows('smartcam') ? { maskCam: 'smart' } : null),   // V9 SMART CAMERA: the virtual camera that cuts with the music (not there = the Mask's own camera)
        ...(m.hypeStyle !== 'nebula' && HYPE_STYLES.includes(m.hypeStyle) ? { hypeStyle: m.hypeStyle } : null),   // V9 HYPE: the ranks' look (not there = Aura to Nebula)
        // V9 CAMERA MODE: his real camera is the picture, the Mask draws only the effects (not there = the Mask as before);
        // camAlign = how the tracked picture sits in the page (only when he moved it), camShow = a count: a change shows the Align outline
        ...(m.camMode === true ? { camMode: true, ...(m.groupCam === true ? { groupCam: true } : null), ...(camAlignSet(m.camAlign) ? { camAlign: cleanCamAlign(m.camAlign) } : null), ...cameraFields(m, num), ...(num(m.camShow, 0, 0, 1e9) ? { camShow: num(m.camShow, 0, 0, 1e9) } : null) } : null),
        // FACE CAM EYE COLOR (js/host28/face-desk.js): only with camera mode, only a known colour (not there = his own eyes)
        ...(m.eyeColor === 'static' || m.eyeColor === 'spiral' ? { eyeColor: m.eyeColor } : m.camMode === true && ['blue', 'ice', 'green', 'hazel', 'honey', 'violet', 'grey', 'ruby'].includes(m.eyeColor) ? { eyeColor: m.eyeColor } : null),
        // V7: a colour he picked ('#rrggbb'; not there = Auto), and whether the music still moves it (not there = yes)
        ...(cleanHex(m.maskColour) ? { maskColour: cleanHex(m.maskColour), ...(m.maskColourMusic === false ? { maskColourMusic: false } : null) } : null),
        // V8: the puppet show's switches (only there when the page sends them: a message without `v8` reads exactly as before)
        ...(m.v8 && typeof m.v8 === 'object' && !Array.isArray(m.v8) ? { v8: cleanV8(m.v8) } : null),
        // V9 GALAXY: the Galaxy card's switches (only there when the page sends them)
        ...(m.galaxy && typeof m.galaxy === 'object' && !Array.isArray(m.galaxy) && v9Shows('galaxy') ? { galaxy: cleanGalaxy(m.galaxy) } : null),
        // V9 HANDS IN THE SHOW: the deck's Hand effect switch, Particle Play between his hands (only there while it is on)
        ...(m.handFx === true && v9Shows('handfx') ? { handFx: true, ...handPowersFields(m) } : null),
        // DEC 9 CAMERA HANDS (js/v9/camhands-card.js): the five switches of his hands' effects on camera mode (only there with camera mode, only while one is on)
        ...(m.camMode === true && m.camHands && typeof m.camHands === 'object' && !Array.isArray(m.camHands) && ['album', 'viz', 'hole', 'trails', 'fire'].some((k) => m.camHands[k] === true) ? { camHands: Object.fromEntries(['album', 'viz', 'hole', 'trails', 'fire'].map((k) => [k, m.camHands[k] === true])) } : null),
        // DEC 11 FACE CAM (js/v9/face-cam*.js): his face gestures fire effects on his real face (only with camera mode, only while on)
        ...faceCamFields(m),
        // SHOW TAB (js/v9/face-moves-live.js): the Mask's FACE MOVES on the live page (wink, brows, smile, puff, tongue, sneer, "O", NOPE / APPROVED);
        // only there while the SHOW tab's switch is on; faceMovesSens 0.5..2 (1 = as made, not sent)
        // SHOW TAB SAFE MODE: at most this many gift / like effects drawn at once (1..8; not there = no cap, as before)
        ...(Number.isInteger(m.giftCap) && m.giftCap >= 1 && m.giftCap <= 8 ? { giftCap: m.giftCap } : null),
        ...([1,2,3].includes(m.fitHost)?{fitHost:m.fitHost}:null),
        ...(Number.isSafeInteger(m.faceCancelAt)&&m.faceCancelAt>0?{faceCancelAt:m.faceCancelAt}:null),
        ...(Number.isSafeInteger(m.faceRestAt) && m.faceRestAt>0 ? {faceRestAt:m.faceRestAt} : null),
        ...(m.faceMoves === true ? { faceMoves: true, ...(Number(m.faceMovesSens) >= 0.5 && Number(m.faceMovesSens) <= 2 && Number(m.faceMovesSens) !== 1 ? { faceMovesSens: Math.round(Number(m.faceMovesSens) * 100) / 100 } : null) } : null),
      } : null),
    };
  }

  /** CAMERA FRAMING (js/v9/camera-frame.js): how the host's camera becomes the 9:16 shot (not there = follow the face), and the
   *  camera plugged into this PC that the Picture opens by name (not there = the phone, or the camera in OBS). */
  function cameraFields(m, num) {
    const f = m.camFrame, d = m.deskCam, TURNS = [0, 90, 180, 270], out = {};
    if (f && typeof f === 'object' && !Array.isArray(f)) out.camFrame = { follow: f.follow !== false, room: f.room === true, mirror: f.mirror === true, zoom: num(f.zoom, 1, 0.5, 2), x: num(f.x, 0, -1, 1), y: num(f.y, 0, -1, 1) };
    if (d && typeof d === 'object' && typeof d.name === 'string' && d.name.trim() && d.name.length <= 120)
      out.deskCam = { name: d.name, turn: TURNS.includes(d.turn) ? d.turn : 0, look: TURNS.includes(d.look) ? d.look : 0, ...(d.wait === true ? { wait: true } : null) };
    return out;
  }

  /** DEC 9 HANDS v2: the hand effect's kind ('particle' = the fallback; not there = the hand powers), the Hands card's map (cleaned by
   *  js/v9/hand-powers.js when that file is there) and its last Test press { action, n } */
  function handPowersFields(m) {
    if (m.handFxKind === 'particle') return { handFxKind: 'particle' };
    let PW = null;
    try { PW = typeof module === 'object' && module && module.exports && typeof require === 'function' ? require('./v9/hand-powers.js') : (typeof self !== 'undefined' ? self.VTHandPowers : null); } catch (e) { PW = null; }
    if (!PW) return null;
    const out = {};
    if (m.handPowers && typeof m.handPowers === 'object' && !Array.isArray(m.handPowers)) out.handPowers = PW.normalize(m.handPowers);
    const t = m.handTest; if (t && typeof t.action === 'string' && Object.prototype.hasOwnProperty.call(PW.ACTIONS, t.action) && Number.isFinite(t.n)) out.handTest = { action: t.action, n: Math.max(0, Math.floor(t.n)) };
    return out;
  }
  /** DEC 11 FACE CAM: `faceCam` cleaned by js/v9/face-cam.js when that file is there (else nothing; a page without it never sees it) */
  function faceCamFields(m) {
    if (m.camMode !== true || !m.faceCam) return null;
    let FC = null;
    try { FC = typeof module === 'object' && module && module.exports && typeof require === 'function' ? require('./v9/face-cam.js') : (typeof self !== 'undefined' ? self.VTFaceCam : null); } catch (e) { FC = null; }
    const w = FC && FC.cleanWire ? FC.cleanWire(m.faceCam) : null;
    return w ? { faceCam: w } : null;
  }

  /** V9: the show sign and the live overlay, cleaned by js/v9-sign.js when that file is there (else nothing) */
  function signFields(m) {
    if (!m.sign && !(m.mask === true && m.overlay)) return null;
    let VS = null;
    try { VS = typeof module === 'object' && module && module.exports && typeof require === 'function' ? require('./v9-sign.js') : (typeof self !== 'undefined' ? self.VTSign : null); } catch (e) { VS = null; }
    if (!VS) return null;
    const sign = m.sign ? VS.cleanSign(m.sign) : null, overlay = m.mask === true && m.overlay ? VS.cleanOverlay(m.overlay) : null;
    return { ...(sign ? { sign } : null), ...(overlay ? { overlay } : null) };
  }

  // ------------------------------------------------------------------ V8: the puppet show's switches and keys
  // on = the whole puppet show; chat = chat words and gifts set off moves; hands = the angel / devil hand puppets;
  // rand = a random vote every few minutes; bars = where the BOSS + CHAT bars sit, 0 (top) .. 1 (bottom) of the part of
  // the picture TikTok leaves free.
  // orbit = a gifter's picture joins the orbit round the Mask (V9 HYPE; on unless switched off).
  // V9: bossMusic = "Boss music" (a fight with NO song on air plays his "Mortis Rex" under it; js/v9/boss-music.js; independent of fightSong);
  // V9: fightSong = "Fights during music" (a boss fight may start and go on while a song plays; off = between songs only, as V8);
  // handMoves = his hands fight too in camera mode (swat, palm blast, face laser).
  const V8_DEFAULTS = Object.freeze({ on: true, chat: true, hands: false, rand: false, bars: 0, swap: false, orbit: true, fightSong: true, handMoves: true, bossMusic: true, worldBeam: false });      // swap: "Swap hands" (the angel showed on his left hand)
  const V8_BARS = Object.freeze({ top: 0, middle: 0.5, bottom: 1 });
  function cleanV8(v) {
    const q = v && typeof v === 'object' ? v : {};
    const b = (x, d) => (typeof x === 'boolean' ? x : d);
    return { on: b(q.on, true), chat: b(q.chat, true), hands: b(q.hands, false), rand: b(q.rand, false), bars: typeof q.bars === 'number' && Number.isFinite(q.bars) ? Math.round(clamp(q.bars, 0, 1) * 100) / 100 : 0, swap: b(q.swap, false), orbit: b(q.orbit, true), fightSong: b(q.fightSong, true), handMoves: b(q.handMoves, true), bossMusic: b(q.bossMusic, true), worldBeam: b(q.worldBeam, false) };
  }
  /**
   * RELEASE A, the line under EAT IT in the VTuber window: what the Mask will do with the song and why, in one line.
   * on = the avatar is ON; ack = what the avatar page last reported about the show (its `v8`), or null.
   * -> { text, state: 'off' | 'wait' | 'ready' | 'waiting' | 'no-cover' | 'not-linked' | 'busy', can: the button may be pressed }
   * It does not look at the Puppet show switch: eating works with it off.
   */
  function eatLine({ on, ack } = {}) {
    if (!on) return { text: 'Turn the avatar ON first.', state: 'off', can: false };
    const e = ack && typeof ack === 'object' && ack.eat && typeof ack.eat === 'object' ? ack.eat : null;
    if (!e) return { text: 'Waiting for the Mask in OBS ...', state: 'wait', can: false };
    const text = typeof e.reason === 'string' ? Array.from(e.reason.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')).slice(0, 160).join('') : '';
    return { text, state: e.busy ? 'busy' : ['ready', 'waiting', 'no-cover', 'not-linked'].includes(e.state) ? e.state : 'waiting', can: true };
  }
  // THE KEYS (while the VTuber window has the focus). One plain key each, no Ctrl / Alt: nothing a browser or OBS uses
  // when this window is in front (OBS's own hotkeys only fire while OBS has the focus, unless he made them global;
  // none of OBS's defaults is a bare letter). Space stays ON / OFF. He can change every one.
  // V9: the three hand moves of a fight have keys too (he may not have his hands free): J = swat, P = palm blast, L = face laser.
  // Out of his mouth (his note of Nov 26): X = mouth missiles, U = the hyper beam (HOLD to charge, let go to fire). (M is Melt's key here.)
  // (Swat was S and the hyper beam H until Dec 3: the show sign has S and H, shipped first in LIVE Link 2.4.0. J and U sit with P and
  // L on the right hand, free of the show's keys, the smart camera's K, the deck's hero faces I W E R T Y 0 and the galaxy's O D N.)
  // V9 GALAXY: O = the galaxy (call it up / send it away), D = black hole, N = supernova (the keyboard's way when tracking
  // fails mid-show). G and B were asked for, but G is Goo's and B the boss fight's here: O, D and N are free of every key
  // of the show, the control deck (I W E R T Y 0), the show sign (S, H) and the smart camera (K).
  // (V9 PACK, Dec 3: v9-boss moved swat / the hyper beam to J / U; the galaxy's O, D and N are free of those two as well)
  const V8_ACTIONS = Object.freeze(['goo', 'fire', 'melt', 'crack', 'eat', 'fight', 'vote', 'swat', 'blast', 'laser', 'mouth', 'hyper', 'galaxy', 'blackhole', 'supernova']);
  const V8_KEYS = Object.freeze({ goo: 'KeyG', fire: 'KeyF', melt: 'KeyM', crack: 'KeyC', eat: 'KeyE', fight: 'KeyB', vote: 'KeyV', swat: 'KeyJ', blast: 'KeyP', laser: 'KeyL', mouth: 'KeyX', hyper: 'KeyU', galaxy: 'KeyO', blackhole: 'KeyD', supernova: 'KeyN' });
  const GALAXY_ACTIONS = Object.freeze(['galaxy', 'blackhole', 'supernova']);
  /** a key the show may use: letters, digits, F1 - F12 (never Space, Tab, Enter, Escape, arrows: the page and the browser use those) */
  const keyAllowed = (code) => typeof code === 'string' && /^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[0-2]))$/.test(code) && code !== 'F5' && code !== 'F11' && code !== 'F12';
  // V9 FIX, Dec 4 (final review M-4): S and H are the show sign's keys (the sign and the live overlay, LIVE Link 2.4.0): a
  // puppet key is never moved onto them (setKey refuses; the window says why). A map kept from before that has one still
  // loads as it is (cleanKeys keeps his own key; the sign then has its button and LIVE Link's key, as before).
  const SIGN_KEYS = Object.freeze(['KeyS', 'KeyH']);
  /** why a key cannot be a puppet key, in the window's words ('' = nothing against it here) */
  function keyRefusal(code) { return SIGN_KEYS.includes(code) ? 'S and H are the show sign\'s keys (the sign and the live overlay). Pick another letter, a number or F1 - F10. Esc = leave it as it is.' : ''; }
  /** what is printed on a button for a key code: 'KeyG' -> 'G', 'Digit1' -> '1', 'Numpad3' -> 'Num 3', 'F9' -> 'F9' */
  function keyLabel(code) { const m = /^(Key|Digit|Numpad)?(.+)$/.exec(String(code || '')); return !m || !keyAllowed(code) ? '' : m[1] === 'Numpad' ? 'Num ' + m[2] : m[2]; }
  /** any saved map -> a full, valid one: unknown actions dropped, a key that is not allowed or used twice falls back to its default (or to none: '') */
  function cleanKeys(map) {
    const q = map && typeof map === 'object' ? map : {}, out = {}, used = new Set();
    for (const a of V8_ACTIONS) { const k = q[a]; if (k === '' ) out[a] = ''; else if (keyAllowed(k) && !used.has(k)) { out[a] = k; used.add(k); } else out[a] = null; }
    for (const a of V8_ACTIONS) if (out[a] === null) { const d = V8_KEYS[a]; if (!used.has(d)) { out[a] = d; used.add(d); } else out[a] = ''; }
    return out;
  }
  /** set one key: -> the new map, or null when the key is not allowed. A key another action had is taken from it (that one is left without a key). */
  function setKey(map, action, code) {
    if (!V8_ACTIONS.includes(action) || !(code === '' || keyAllowed(code))) return null;
    if (SIGN_KEYS.includes(code)) return null;      // V9 FIX, Dec 4 (final review M-4): never onto the show sign's S or H
    const out = cleanKeys(map);
    if (code) for (const a of V8_ACTIONS) if (out[a] === code) out[a] = '';
    out[action] = code;
    return out;
  }
  /** which action a pressed key is (the event's `code`), or '' */
  function keyAction(map, code) { for (const a of V8_ACTIONS) if (map && map[a] && map[a] === code) return a; return ''; }

  // ------------------------------------------------------------------ V9 GALAXY: the Galaxy card's switches (kept between starts)
  // on = his galaxy key works (nothing is drawn until he presses it); palette = 'particle' (Particle Play, his pick as shown)
  // | 'crimson' (the brand); chat = chat may play with it; face = what the Mask does while it is out: 'shown' | 'dim' | 'hidden'
  // (hidden = the galaxy alone, like the Visualizer).
  const GALAXY_DEFAULTS = Object.freeze({ on: true, palette: 'particle', chat: true, face: 'shown' });
  const GALAXY_PALETTES = Object.freeze(['particle', 'crimson']), GALAXY_FACES = Object.freeze(['shown', 'dim', 'hidden']);
  function cleanGalaxy(g) {
    const q = g && typeof g === 'object' && !Array.isArray(g) ? g : {}, own = (k) => Object.prototype.hasOwnProperty.call(q, k) ? q[k] : undefined;
    return { on: typeof own('on') === 'boolean' ? own('on') : true, palette: GALAXY_PALETTES.includes(own('palette')) ? own('palette') : 'particle', chat: typeof own('chat') === 'boolean' ? own('chat') : true, face: GALAXY_FACES.includes(own('face')) ? own('face') : 'shown' };
  }

  // ------------------------------------------------------------------ the camera picture: black (phone off) or frozen (phone asleep)
  /**
   * The brightness of an RGBA picture, every `step`-th pixel across and down. Near-white / grey and yellow pixels are
   * marked 255+ (not used): the tracker draws its face dots, arm lines and hand lines in those colours on its picture.
   */
  function lumaOf(rgba, w, h, step = 2, mark = true) {
    const cols = Math.ceil(w / step), rows = Math.ceil(h / step), out = new Uint16Array(cols * rows);
    let k = 0;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const i = (y * w + x) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
        const drawn = mark && ((r > 200 && g > 200 && b > 200) || (r > 200 && g > 160 && b < 150));
        out[k++] = drawn ? 999 : Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      }
    }
    return out;
  }
  /** mean brightness, the share of lit pixels, and the share of pixels that changed since `prev` (1 = no prev) */
  function pictureLook(luma, prev) {
    let sum = 0, used = 0, lit = 0, both = 0, changed = 0;
    for (let i = 0; i < luma.length; i++) {
      const v = luma[i];
      if (v > 255) continue;
      used++; sum += v; if (v > 40) lit++;
      if (prev && prev[i] <= 255) { both++; if (Math.abs(v - prev[i]) > 4) changed++; }
    }
    return { mean: used ? sum / used : 0, lit: used ? lit / used : 0, changed: prev && both > 100 ? changed / both : 1, used };
  }
  /** fed one look about every 0.7 s: 'dark' after 2 s of a black picture, 'frozen' after 4 s of one that does not change */
  class PictureWatch {
    constructor(o = {}) { this.darkMs = o.darkMs || 2000; this.frozenMs = o.frozenMs || 4000; this.still = o.still || 0.0005; this.reset(); }
    reset() { this.darkSince = 0; this.stillSince = 0; this.state = 'ok'; }
    feed(look, now) {
      const dark = look.used !== 0 && look.mean < 16 && look.lit < 0.005;
      const still = !dark && look.changed < this.still;
      this.darkSince = dark ? this.darkSince || now : 0;
      this.stillSince = still ? this.stillSince || now : 0;
      this.state = this.darkSince && now - this.darkSince >= this.darkMs ? 'dark' : this.stillSince && now - this.stillSince >= this.frozenMs ? 'frozen' : 'ok';
      return this.state;
    }
  }

  // HOST BOSS (18 Dec): which boss-fight attacks can be fired with WHO on stage. One list for the desk and the stage page
  // (window.RVBoss.available). mode: 'mask' | 'cam' (Face Cam, his real face) | 'host' | a character id ('cat07', 'ryo' ...).
  //   fight   the boss fight itself (chat's missiles, the bars, the ending)      mouth   mouth missiles
  //   hyper   the hyper beam in a fight        beam    the hyper beam outside a fight ("Beam in the world")
  //   swat / blast / laser   the hand moves (his tracked hands, or their keys)
  //   turret  the gift turret (js/v9/missile-scene.js): the Mask and the hosts; not Face Cam (gifts play the Mask's own effect there)
  const BOSS_ATTACKS = ['fight', 'mouth', 'hyper', 'beam', 'swat', 'blast', 'laser', 'turret'];
  function bossAvailable(mode) {
    const m = typeof mode === 'string' ? mode : mode && mode.mask ? (mode.camMode ? 'cam' : 'mask') : mode && mode.character ? mode.character : '';
    if (m === 'mask') return BOSS_ATTACKS.slice();
    if (m === 'cam') return BOSS_ATTACKS.filter((a) => a !== 'turret');
    if (m === 'host' || /^[a-z][a-z0-9-]{2,31}$/.test(m))      // (a host id: ryo, melanie, cat07, hatter15 ...)
      return BOSS_ATTACKS.slice();      // (the turret too: with a host on stage it rises on the page's own gift layer, seen on cat07, hatter15, Ryo and Melanie classic)
    return [];
  }

  return {
    BOSS_ATTACKS, bossAvailable,
    clamp, seededRandom, CHARACTERS, FACE_KEYS, BACKGROUNDS, VENUES, MASK_BACKGROUNDS, MASK_WORLDS, MASK_VISUALS, maskBgKnown, hostWorldKnown, MASK_VISUALIZERS, MASK_STYLES, MASK_CABLE_STYLES, MASK_STYLES_ALL, maskHasHands, wantsMaskHands, isGroupCam, groupMessage, CAM_ALIGN_HOME, cleanCamAlign, camAlignSet, HYPE_STYLES, HYPE_ACK_LAG, hypeMismatch, V9_SHOW, v9Shows, maskStylesOffered, FACE_TF, faceTfOffered, PLACE, PLACE_HOME, placeUp, cleanPlace, cleanHex, MASK_SWATCHES, SHUFFLE_LEVELS, hsvToHex, hexToHsv, HANDS_HINT, handsRarelySeen, isCharacter, validFace, moodFace,
    MOUTH_DEFAULTS, MouthGate, BLINK, BlinkClock, TRACKED_BLINK, TrackedBlink, HEAD_LIMIT, headTarget, Damped, pickFace, readAvatarMessage,
    lumaOf, pictureLook, PictureWatch, HYPE_BARS,
    V8_DEFAULTS, V8_BARS, cleanV8, eatLine, V8_ACTIONS, V8_KEYS, keyAllowed, keyLabel, cleanKeys, setKey, keyAction,
    SIGN_KEYS, keyRefusal,      // V9 FIX, Dec 4 (final review M-4)
    GALAXY_ACTIONS, GALAXY_DEFAULTS, GALAXY_PALETTES, GALAXY_FACES, cleanGalaxy,
  };
});
