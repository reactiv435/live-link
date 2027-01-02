// V9 CONTROL DECK: the pure part (no DOM). The deck (js/v9-deck.js) is a second face of the VTuber window: every button
// on it drives the SAME control of the window (the classic layout, kept unchanged behind "Classic controls"), so the
// messages, settings and keys are the window's own. This file holds what the deck and the tests share:
//   momentOf(...)    which zone glows (the zone of the moment)        layoutFor(width)  three zones side by side or stacked
//   TABS             the SETTINGS drawer's tabs                       GLOBAL_KEYS       LIVE Link's keys (shown, never set here)
//   INVENTORY        every row of design-source/v9-deck/CONTROL-INVENTORY.md and where it went on the deck
//   HOOKS            the placeholder hooks for features that are still on their own branches
'use strict';
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VTDeckLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  /** below this many pixels of window width the three zones stack (the zone of the moment open, the other two folded) */
  const STACK_BELOW = 1000;
  const layoutFor = (width) => (Number(width) > 0 && Number(width) < STACK_BELOW ? 'stack' : 'wide');

  /**
   * the zone of the moment: FIGHT while a boss fight runs, PRE-SHOW while the countdown card is up, a transform runs, or
   * after the zero while his real face shows (the transform is next, even with a song or the countdown music playing),
   * ON AIR while a song plays. '' = none of these (nothing glows).
   * `v8` = the avatar page's puppet-show answer (or null), `show` = its show-opening answer (or null), `on` = avatar ON.
   */
  function momentOf({ on, v8, show } = {}) {
    if (!on) return '';
    if (v8 && v8.fight) return 'fight';
    // the countdown runs / a transform is under way / the countdown hit zero and his real face shows (Transform is next)
    if (show && (show.state === 'card' || show.running || show.queued || show.state === 'real')) return 'pre';
    if (v8 && v8.song) return 'air';
    return '';
  }
  /** in the stacked layout the zone of the moment is open; with no moment ON AIR is (it holds the most-used controls) */
  const openZoneFor = (moment) => moment || 'air';

  /**
   * the stacked layout's folding. A zone he opens (or closes) by hand stays so for as long as that moment lasts; it goes
   * back to the default only once the moment has really moved on, i.e. a new moment held MOMENT_HOLD_MS (a flicker of
   * the song or of the avatar page's answer is not a new moment). The default: the zone of the moment is open (it glows),
   * with no moment ON AIR is open, the rest are folded to their main buttons.
   *   const f = foldNew();  foldTick(f, moment, nowMs) on every sync;  foldToggle(f, zone, isOpenNow) on a header click;
   *   zoneOpen(f, zone) = is it open now
   */
  const MOMENT_HOLD_MS = 1500;
  const foldNew = () => ({ raw: null, since: 0, stable: null, hand: {} });
  function foldTick(f, moment, t) {
    const m = moment || '';
    if (m !== f.raw) { f.raw = m; f.since = t; }
    if (f.raw !== f.stable && (f.stable === null || t - f.since >= MOMENT_HOLD_MS)) {
      f.stable = f.raw;
      for (const id of Object.keys(f.hand)) if (f.hand[id].at !== f.stable) delete f.hand[id];
    }
    return f;
  }
  function foldToggle(f, zone, isOpen) { f.hand[zone] = { open: !isOpen, at: f.raw || '' }; return f; }
  function zoneOpen(f, zone) { const h = f.hand[zone]; return h ? h.open : !f.raw && zone === openZoneFor(f.raw); }

  /**
   * the alert (the window's own sentence while it needs him): shown once it has been wanted ALERT_SHOW_MS without a
   * break, hidden once it has not been wanted ALERT_HIDE_MS, so a 200 ms 'wait' never flashes it on and off under
   * his cursor.   const a = alertNew();  alertTick(a, wanted, nowMs).on
   */
  const ALERT_SHOW_MS = 1000, ALERT_HIDE_MS = 3000;
  const alertNew = () => ({ on: false, want: false, since: 0 });
  function alertTick(a, want, t) {
    const w = !!want;
    if (w !== a.want) { a.want = w; a.since = t; }
    if (w !== a.on && t - a.since >= (w ? ALERT_SHOW_MS : ALERT_HIDE_MS)) a.on = w;
    return a;
  }

  /** m:ss */
  function clock(sec) { const s = Math.max(0, Math.round(Number(sec) || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  const TABS = Object.freeze([
    ['mic', 'Microphone'], ['tracking', 'Tracking'], ['framing', 'Framing'], ['keys', 'Keys'], ['obs', 'OBS link'],
    ['colours', 'Colours'], ['sign', 'Show sign'], ['overlay', 'Hype & overlay'], ['gifts', 'Gifts'], ['try', 'Try the effects'],
  ]);

  /** LIVE Link's global keys (they work from any window). Shown on the deck; changed in LIVE Link, never here.
   *  sign = the show sign's show / hide (ruling R28: Ctrl+Alt+0, Stream Deck F22; 9 is the galaxy's). The live overlay
   *  (URL) has no standard LIVE Link key (its button and H; he can assign one in LIVE Link). */
  const GLOBAL_KEYS = Object.freeze({ goo: 'Ctrl+Alt+1', fire: 'Ctrl+Alt+2', melt: 'Ctrl+Alt+3', crack: 'Ctrl+Alt+4', eat: 'Ctrl+Alt+5', fight: 'Ctrl+Alt+6', vote: 'Ctrl+Alt+7', eatIt: 'Ctrl+Alt+8', galaxy: 'Ctrl+Alt+9', sign: 'Ctrl+Alt+0' });

  /** the fight's attacks (V9 boss): tap = one press, hold = charge while held, fire on letting go */
  const ATTACKS = Object.freeze([
    { name: 'mouth', label: 'Mouth missiles', kind: 'tap' }, { name: 'hyper', label: 'Hyper beam', kind: 'hold', sub: 'hold to charge, let go to fire' },
    { name: 'swat', label: 'Swat', kind: 'tap' }, { name: 'blast', label: 'Palm blast', kind: 'tap' }, { name: 'laser', label: 'Face laser', kind: 'tap', wide: true },
  ]);

  /** the transform picker as the deck draws it until the transforms branch gives its own list (HOOKS.transform) */
  const TRANSFORMS = Object.freeze([
    { id: 'scan', label: 'Scan line' }, { id: 'embers', label: 'Embers' }, { id: 'shatter', label: 'Shatter', isNew: true }, { id: 'portal', label: 'Portal', isNew: true },
  ]);

  /**
   * PLACEHOLDER HOOKS: features whose code is on a branch that is not merged into this one yet. The deck draws their
   * control greyed with the reason below until the hook is there at runtime; nothing is sent meanwhile.
   *   window.VTDeckHooks.transform = { list: [{ id, label }], get(): id, set(id) }        (v9-transforms: the picker setting)
   *   window.VTDeckHooks.galaxy    = { press() }      (v9-galaxy: the window-side call; LIVE Link sends control tap 'galaxy')
   *   window.VTDeckHooks.handFx    = { get(): bool, set(on) }    (v9-hands: Particle Play is not wired into the show yet)
   * The deck also follows these by themselves once merged (no hook needed): the boss attacks (VTShow.HAND_MOVES and the
   * keys swat / blast / laser / mouth / hyper in L.V8_ACTIONS), #v8FightSong / #v8HandMoves / #v8BossMusic, countdown music (#showMusic,
   * #showVol, #showMusicFade), the show sign and the live overlay (URL) (#signOn, #signShow, #overlayOn, #overlayShow,
   * #signCard, #overlayCard: ruling R31, the sign branch's URL frame is 'overlay'; 'hype' is only the Aura to Nebula
   * meter), new Mask styles (L.maskStylesOffered()), new backgrounds (L.MASK_BACKGROUNDS / the Mask's own list), new
   * votes (VTShow.VOTES), a countdown "tap" test (a 'tap' kind in the window's Try buttons).
   */
  const HOOKS = Object.freeze({
    transform: 'Scan line plays on every change of face; the VTuber window\'s Transform picker sets the others.',
    galaxy: 'Galaxy Hands: the VTuber window did not start it. Close and open the VTuber window.',
    handFx: 'Hand effect: the VTuber window did not start it. Close and open the VTuber window.',
  });
  /** why a control is greyed (one line, plain words). (V9 PACK, Dec 3, the release gate: countdown music, the show sign, the
   *  overlay and the smart camera are all in this build, so a missing one means the window did not start it: the line says what
   *  to do, never a release word. `boss` is the boss-fight line's own row, left to its merge)
   *  (V9 PACK, Dec 3, + v9-boss 9ab7703: the boss fight is in this build too: its line says what to do, like the others) */
  const WAITS = Object.freeze({
    boss: 'The boss fight: the VTuber window did not start it. Close and open the VTuber window.',
    cdMusic: 'Countdown music: the VTuber window did not start it. Close and open the VTuber window.',
    sign: 'The show sign: the VTuber window did not start it. Close and open the VTuber window.',
    overlay: 'The live overlay (URL): the VTuber window did not start it. Close and open the VTuber window.',
    smartcam: 'The smart camera: the VTuber window did not start it. Close and open the VTuber window.',
    mask: 'This is the Mask\'s: pick MASK at the top.',
    v8off: 'The Puppet show switch is off.',
    camMode: 'Camera mode is on: the countdown and the transform need the Mask.',
  });

  // INVENTORY: every row of CONTROL-INVENTORY.md (110) + the roll call's two (111-112), where it sits on the deck and what it drives in the window.
  // (V9 PACK, Dec 3: + the deck's other later rows, 113-115: the colour themes and the strobe (V9 COLOURS; 111-113 on its branch,
  // renumbered after the roll call's two, which keep 111-112))
  // (V9 PACK, Dec 3: + V9 GIFT MISSILES' two, 116-117: the window's own switch and slider, in SETTINGS > Gifts. On its branch they
  // were 111-112 ("rows 111-112 came after it (V9 gift missiles, Saturday Show Pack task 3: the window's own switch and slider, in
  // SETTINGS > Gifts)"); renumbered after the roll call's 111-112 and the colours' 113-115; 118 stays the boss's)
  //   place: TOP | PRE | AIR | FIGHT | LOOKS | STATUS | SET:<tab>
  //   deck:  the deck's element (a CSS selector)
  //   via:   '#id ...'   the window's own control (the deck presses it: the same handler, message, setting, key)
  //          'moved #id' the window's own control itself, moved into the SETTINGS drawer while the deck shows
  //          'fn:name'   the window's own function (window.__vt.name)
  //          'hook:name' a placeholder hook (HOOKS)
  //          'read:...'  read only (what the window or the avatar page reports)
  //          'deck'      new on the deck (no control of the window does it)
  //   needs: the branch that brings the window's control, when it is not in this build (the deck greys / hides it then)
  const R = (n, place, deck, via, needs) => ({ n, place, deck, via, needs: needs || '' });
  const INVENTORY = Object.freeze([
    R(1, 'TOP', '#dkPower', '#power'),
    R(2, 'TOP', '#dkChars [data-c="ryo"]', '#heroes [data-id="ryo"]'),
    R(3, 'TOP', '#dkChars [data-c="melanie"]', '#heroes [data-id="melanie"]'),
    R(4, 'TOP', '#dkChars [data-c="mask"]', '#heroes [data-id="mask"]'),
    R(5, 'TOP', '#dkGear', 'deck'),
    R(6, 'PRE', '#dkMin', '#showMin'),
    R(7, 'PRE', '#dkCdStart', '#showStart'),
    R(8, 'PRE', '#dkCdRead', 'read:show'),
    R(9, 'PRE', '#dkCdMusic', '#showMusic', 'v9-countdown'),
    R(10, 'PRE', '#dkCdVol', '#showVol', 'v9-countdown'),
    R(11, 'PRE', '#dkCdFade', '#showMusicFade', 'v9-countdown'),
    R(12, 'PRE', '#dkTransform', '#showFire'),
    R(13, 'PRE', '#dkTfPick', '#faceTfs [data-tf] (else hook:transform)', 'v9-transforms'),
    R(14, 'PRE', '#dkCamMode', '#camMode'),
    R(15, 'PRE', '#dkSmartCam', '#smartCam'),
    R(16, 'PRE', '#dkSignOn', '#signOn', 'v9-sign'),
    R(17, 'PRE', '#dkSignHide', '#signShow', 'v9-sign'),
    R(18, 'PRE', '#dkOverlayOn', '#overlayOn', 'v9-sign'),
    R(19, 'PRE', '#dkOverlayHide', '#overlayShow', 'v9-sign'),
    R(20, 'AIR', '#dkEat', '#v8Eat'),
    R(21, 'AIR', '#dkEatLine', 'read:#v8EatLine'),
    R(22, 'AIR', '#dkViz', '#mode'),
    R(23, 'AIR', '#dkVizPick [data-viz]', '#maskVizs [data-viz]'),
    R(24, 'AIR', '#dkVote', '#v8Vote'),
    R(25, 'AIR', '#dkVoteWhich', '#v8VoteWhich'),
    R(26, 'AIR', '#dkVoteWhich', '#v8VoteWhich', 'the 7 new votes: the list follows VTShow.VOTES'),
    R(27, 'AIR', '#dkOwnQ', '#v8OwnQ'),
    R(28, 'AIR', '#dkVoteRand', '#v8Rand'),
    R(29, 'AIR', '#dkMoves [data-move="goo"]', 'fn:v8Down'),
    R(30, 'AIR', '#dkMoves [data-move="fire"]', 'fn:v8Down'),
    R(31, 'AIR', '#dkMoves [data-move="melt"]', 'fn:v8Down'),
    R(32, 'AIR', '#dkMoves [data-move="crack"]', 'fn:v8Down'),
    R(33, 'AIR', '#dkMoves [data-move="eat"]', 'fn:v8Down'),
    R(34, 'AIR', '#dkGalaxy', 'hook:galaxy', 'v9-galaxy'),
    R(35, 'AIR', '#dkGalaxy small', 'read:hint'),
    R(36, 'AIR', '#dkV8On', '#v8On'),
    R(37, 'AIR', '#dkV8Chat', '#v8Chat'),
    R(38, 'AIR', '#dkV8Hands', '#v8Hands'),
    R(39, 'AIR', '#dkV8Orbit', '#v8Orbit'),
    R(40, 'AIR', '#dkHandFx', 'hook:handFx', 'v9-hands'),
    R(41, 'AIR', '#dkShuffle', '#shuffle'),
    R(42, 'AIR', '#dkShuffleAmt [data-amount]', '#shuffleAmt [data-amount]'),
    R(43, 'AIR', '#dkHypeLook [data-style]', '#hypeStyles [data-style]'),
    R(44, 'FIGHT', '#dkFight', '#v8Fight'),
    R(45, 'FIGHT', '#dkFightWhy', 'read:#v8FightWhy'),
    R(46, 'FIGHT', '#dkAtk [data-atk="mouth"]', 'fn:v8Cmd', 'v9-boss'),
    R(47, 'FIGHT', '#dkAtk [data-atk="hyper"]', 'fn:v8Cmd', 'v9-boss'),
    R(48, 'FIGHT', '#dkAtk [data-atk="swat"]', 'fn:v8Cmd', 'v9-boss'),
    R(49, 'FIGHT', '#dkAtk [data-atk="blast"]', 'fn:v8Cmd', 'v9-boss'),
    R(50, 'FIGHT', '#dkAtk [data-atk="laser"]', 'fn:v8Cmd', 'v9-boss'),
    R(51, 'FIGHT', '#dkFightSong', '#v8FightSong', 'v9-boss'),
    R(52, 'FIGHT', '#dkHandMoves', '#v8HandMoves', 'v9-boss'),
    R(53, 'FIGHT', '#dkBarsPick [data-bars]', '#v8Bars [data-bars]'),
    R(54, 'FIGHT', '#dkBarsY', '#v8BarsY'),
    R(55, 'FIGHT', '#dkBars', 'read:fight'),
    R(56, 'LOOKS', '#dkMon', 'read:#pv'),
    R(57, 'LOOKS', '#dkFaces [data-style="classic"]', '#maskStyles [data-style="classic"]'),
    R(58, 'LOOKS', '#dkFaces [data-style="core"]', '#maskStyles [data-style="core"]'),
    R(59, 'LOOKS', '#dkFaces [data-style="quantum"]', '#maskStyles [data-style="quantum"]'),
    R(60, 'LOOKS', '#dkFaces [data-style="matrix"]', '#maskStyles [data-style="matrix"]'),
    R(61, 'LOOKS', '#dkFaces [data-style="ethereal"]', '#maskStyles [data-style="ethereal"]'),
    R(62, 'LOOKS', '#dkFaces [data-face]', 'fn:setHeroFace'),
    R(63, 'LOOKS', '#dkBgs [data-bg]', '#maskBgs [data-bg]'),
    R(64, 'LOOKS', '#dkBgs [data-bg]', '#maskBgs [data-bg]', 'v9-backgrounds: the list follows L.MASK_BACKGROUNDS'),
    R(65, 'LOOKS', '#dkBgs [data-bg]', '#bgs [data-bg]'),
    R(66, 'LOOKS', '#dkCols [data-hex]', '#swatches [data-hex]'),
    R(67, 'LOOKS', '#dkCols .more', 'deck'),
    R(68, 'SET:colours', '#colourMusic', 'moved #colourMusic'),
    R(69, 'STATUS', '#dkStLink', 'read:link'),
    R(70, 'STATUS', '#dkStSong', 'read:song'),
    R(71, 'STATUS', '#dkStEat', 'read:#v8EatLine'),
    R(72, 'STATUS', '#dkStTrack', 'read:tracker'),
    R(73, 'STATUS', '#dkStFps', 'read:fps'),
    R(74, 'STATUS', '#dkStMic', 'read:mic'),
    R(75, 'STATUS', '#dkStMusic', 'read:#sound'),
    R(76, 'STATUS', '#dkStObs', 'read:obs'),
    R(77, 'STATUS', '#dkStTick', 'read:#v8Note'),
    R(78, 'SET:mic', '#micDevice', 'moved #micDevice'),
    R(79, 'SET:mic', '#dkMicSens', 'fn:settings'),
    R(80, 'SET:tracking', '#cams', 'moved #cams'),
    R(81, 'SET:tracking', '#face', 'moved #face'),
    R(82, 'SET:tracking', '#eyes', 'moved #eyes'),
    R(83, 'SET:tracking', '#mirror', 'moved #mirror'),
    R(84, 'SET:tracking', '#v8Swap', 'moved #v8Swap'),
    R(85, 'SET:tracking', '#hands', 'moved #hands'),
    R(86, 'SET:tracking', '#dkFaceHold', 'deck'),
    R(87, 'SET:framing', '#stage', 'moved #stage'),
    R(88, 'SET:framing', '#zoom', 'moved #zoom'),
    R(89, 'SET:framing', '#offx', 'moved #offx'),
    R(90, 'SET:framing', '#offy', 'moved #offy'),
    R(91, 'SET:framing', '#placeReset', 'moved #placeReset'),
    R(92, 'SET:framing', '#camAlignRow', 'moved #camAlignRow'),
    R(93, 'SET:keys', '#v8Keys', 'moved #v8Keys'),
    R(94, 'SET:keys', '#v8KeysReset', 'moved #v8KeysReset'),
    R(95, 'SET:keys', '#dkGlobalKeys', 'deck'),
    R(96, 'SET:obs', '#pwbox', 'moved #pwbox'),
    R(97, 'SET:obs', '#remove', 'moved #remove'),
    R(98, 'SET:colours', '#wheel', 'moved #wheel'),
    R(99, 'SET:sign', '#signCard', 'moved #signCard', 'v9-sign'),
    R(100, 'SET:sign', '#signCard', 'moved #signCard', 'v9-sign'),
    R(101, 'SET:sign', '#signCard', 'moved #signCard', 'v9-sign'),
    R(102, 'SET:sign', '#signCard', 'moved #signCard', 'v9-sign'),
    R(103, 'SET:sign', '#signCard', 'moved #signCard', 'v9-sign'),
    R(104, 'SET:overlay', '#overlayCard', 'moved #overlayCard', 'v9-sign'),
    R(105, 'SET:overlay', '#overlayCard', 'moved #overlayCard', 'v9-sign'),
    R(106, 'SET:overlay', '#overlayCard', 'moved #overlayCard', 'v9-sign'),
    R(107, 'SET:gifts', '#giftSounds', 'moved #giftSounds'),
    R(108, 'SET:gifts', '#gifts', 'moved #gifts'),
    R(109, 'SET:try', '#tries', 'moved #tries'),
    R(110, 'SET:try', '#tries', 'moved #tries', 'v9-countdown: a "tap" kind in the Try buttons'),
    // V9 ROLL CALL (not in CONTROL-INVENTORY.md: new with the deck): the one-click pad, and its off switch (fix round 1)
    R(111, 'AIR', '#dkRollcall', 'fn:hostReq'),
    R(112, 'SET:gifts', '#dkRcOn', 'deck'),
    // V9 COLOURS (Saturday show pack; not in CONTROL-INVENTORY.md, which lists what the window had): new on the deck
    // (V9 PACK, Dec 3: 111-113 on its branch; 113-115 here, after the roll call's 111-112)
    R(113, 'LOOKS', '#dkThemes [data-theme]', 'fn:themeCmd'),
    R(114, 'LOOKS', '#dkStrobe', 'fn:themeCmd'),
    R(115, 'LOOKS', '#dkStrobeAmt', 'fn:themeCmd'),
    // V9 GIFT MISSILES (Saturday show pack task 3; not in CONTROL-INVENTORY.md): the window's own switch and slider, moved into the drawer
    // (V9 PACK, Dec 3: 111-112 on its branch; 116-117 here, after the roll call's 111-112 and the colours' 113-115)
    R(116, 'SET:gifts', '#mslOn', 'moved #mslOn'),      // V9 GIFT MISSILES: Gift missiles (on by default)
    R(117, 'SET:gifts', '#mslVol', 'moved #mslVol'),    // V9 GIFT MISSILES: Missile volume
    R(118, 'FIGHT', '#dkBossMusic', '#v8BossMusic', 'v9-boss'),      // (added with v9-boss's "Boss music", Dec 3; R118 not R111: 111 is v9-missiles / v9-rollcall / v9-colors, the integrator renumbers: his song under a fight with no song on air)
    R(119, 'AIR', '#dkMelt30', 'fn:v8Cmd'),             // V9 MELT (Dec 4): the 30-second melt, one tap; a tap while melted = the early reform (119: the next free row)
    R(120, 'LOOKS', '#dkFaces [data-style="scarecrow"]', '#maskStyles [data-style="scarecrow"]'),      // V9 SPECTRAL SCARECROW (Dec 4; 120: the next free row, the integrator renumbers)
    R(121, 'LOOKS', '#dkCBeat', 'fn:themeCmd'),         // DEC 9: Colour beat (the Mask's colour steps through the theme on the beat; off until clicked)
    R(122, 'LOOKS', '#dkGShift', 'fn:themeCmd'),        // DEC 9: Gradient shift (the Mask's light glides through the theme on the beat; off until clicked)
    R(123, 'LOOKS', '#dkBackLights', 'fn:setBackLights'),      // BACK LIGHTS: the moving lamps, beams and fire behind the host (on until clicked)
  ]);

  /** the classic nodes the SETTINGS drawer shows while the deck is up, by tab (moved back when Classic controls opens) */
  const MOVED = Object.freeze({
    mic: ['micDevice'],
    tracking: ['cams', 'camHint', 'face', 'faceText', 'faceBarWrap', 'eyes', 'eyesHint', 'mirror', 'v8Swap', 'v8SwapHint', 'hands'],
    framing: ['placeCard', 'camAlign'],
    keys: ['v8Keys', 'v8KeysHint', 'v8KeysReset'],
    obs: ['pwbox', 'remove', 'removeHint'],
    colours: ['colourCard'],
    sign: ['signCard'],
    overlay: ['hypeBarCard', 'overlayCard'],
    gifts: ['giftSounds', 'mslCard', 'giftsHint', 'gifts', 'giftAdd', 'giftsNote'],
    try: ['tries', 'tryHint'],
  });

  /** a hero face from a window key while Ryo or Melanie is picked: I W E R T Y = the six faces, 0 = Auto; '' = not a face key.
   *  (SHOW 3.1, 12-19, the owner's call: Q is the Clip show cue, which runs first and eats Q, so the first face moved from Q
   *  to I: no show cue, puppet / boss / galaxy default, sign, smart camera, theme, tab, pin or LIVE Link key uses I. Q is
   *  never a face key now.) */
  const HERO_FACE_KEYS = 'IWERTY';
  function heroFaceForKey(code, faces) {
    if (code === 'Digit0' || code === 'Numpad0') return 'auto';
    const m = /^Key([IWERTY])$/.exec(String(code || ''));
    if (!m || !Array.isArray(faces)) return '';
    return faces[HERO_FACE_KEYS.indexOf(m[1])] || '';
  }
  const HERO_FACE_HOLDS = Object.freeze([[0, 'until I change it'], [3000, '3 s'], [5000, '5 s'], [10000, '10 s']]);

  /**
   * V9 ROLL CALL: why the deck's Roll call button is greyed ('' = it can be pressed). LIVE Link runs the roll call with
   * the site, so the button only works inside LIVE Link (`embedded`), with the avatar ON (the board is on the avatar
   * page), and not while a board is already on stream (`running`, from the avatar page's answer).
   */
  /** SHOW FIX 6: the line LIVE Link put on the board ("Roll call works when your TikTok LIVE is on: ..."), for the deck to say ONCE */
  function rollcallSays({ ack, said } = {}) {
    const s = ack && typeof ack.status === 'string' ? ack.status.trim() : '';
    return s && s !== said ? s : '';
  }
  // DEC 9 (the owner: "roll call is too short: 5 minutes as standard, and a timer I can set"): the length in seconds,
  // kept in the settings (rollcallSecs), sent to LIVE Link in the request's name
  const ROLLCALL = Object.freeze({ def: 300, min: 30, max: 900, picks: Object.freeze([90, 180, 300, 600]) });
  function rollcallSecs(v) { return typeof v === 'number' && Number.isFinite(v) ? Math.max(ROLLCALL.min, Math.min(ROLLCALL.max, Math.round(v))) : ROLLCALL.def; }
  function rollcallClock(secs) { const s = Math.max(0, Math.round(Number(secs) || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function rollcallReq(secs) { return 'rollcall-start-' + rollcallSecs(secs); }
  /** what he typed in the "min" box -> seconds, or null (not a length) */
  function rollcallMinutes(text) { const m = Number(String(text === undefined || text === null ? '' : text).trim().replace(',', '.')); return Number.isFinite(m) && m > 0 ? rollcallSecs(m * 60) : null; }
  function rollcallWhy({ embedded, on, running, off } = {}) {
    if (!embedded) return 'Roll call needs LIVE Link: open VTuber from LIVE Link.';
    if (off) return 'Names and roll call are off. Turn them on under Setup, What is on my show.';
    if (!on) return 'Turn the avatar ON first.';
    if (running) return 'A roll call is on stream now.';
    return '';
  }

  /**
   * V9 MELT: why the deck's "Melt 30 s" pad is greyed ('' = it can be pressed). Only the particle Masks melt; `ack` is what
   * the avatar page says about it ({ on, phase, left, can, why }, mask/mask-live.js meltState), null = no answer.
   * While a melt is on the pad is never greyed: a tap is the early reform.
   */
  const MELT_WHY = Object.freeze({ none: 'Only the particle Mask melts: pick a Mask look.', look: 'The 30 s melt is for the Classic Mask style.', visualizer: 'Switch back to the face first.', camera: 'Camera mode is on: the melt is for the Mask.', boss: 'A boss fight is on.', face: 'The Mask needs your face first.' });
  function meltWhy({ on, ack } = {}) {
    if (!on) return 'Turn the avatar ON first.';
    if (!ack) return 'The Mask is loading.';
    if (ack.on) return '';
    if (ack.can) return '';
    return MELT_WHY[ack.why] || MELT_WHY.none;
  }
  /**
   * SHOW FIX 3 ("the melt ... is grayed out for some reason"): on another Mask style (Core, Quantum) the pad is NOT greyed:
   * one tap switches the Mask to the Classic style and starts the melt as soon as the Mask says it can.
   * meltOneClick -> true when a tap would do that; meltWait = the step after the tap ('wait' | 'go' = send the melt now |
   * 'done' = it is melting | 'late' = the Mask never said it could: say so).
   */
  const MELT_ONE = 'One tap: the Mask switches to the Classic style and melts into a puddle for 30 seconds (only the Classic style melts). Tap again to reform early.';
  const MELT_ONE_SUB = 'tap: Classic + melt';
  const MELT_WAIT_MS = 6000;
  function meltOneClick({ on, ack } = {}) { return !!(on && ack && !ack.on && !ack.can && ack.why === 'look'); }
  function meltWait({ since, now, ack } = {}) {
    if (ack && ack.on) return 'done';
    if (ack && ack.can) return 'go';
    return now - since > MELT_WAIT_MS ? 'late' : 'wait';
  }
  const MELT_HOLD = 30;      // seconds (mask/mask-melt.js MELT_HOLD: pinned together in tests/v9-melt.test.js)

  /** V9 COLOURS: the colour theme's and the strobe's keys while this window is in front (both views). Never a letter or a
   *  digit: the other show controls have those (the puppet show, the boss fight, the galaxy, the sign, the smart camera,
   *  the hero faces), and a puppet key can be moved onto any of them, never onto these. */
  const THEME_KEYS = Object.freeze({ next: Object.freeze({ code: 'BracketRight', label: ']' }), prev: Object.freeze({ code: 'BracketLeft', label: '[' }), strobe: Object.freeze({ code: 'Backslash', label: '\\' }) });
  /** a key press -> 'next' | 'prev' | 'strobe' | '' (never with Ctrl / Alt / Meta, never a held key's repeat) */
  function themeKey(e) {
    if (!e || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return '';
    for (const k of ['next', 'prev', 'strobe']) if (e.code === THEME_KEYS[k].code) return k;
    return '';
  }
  /** the next (dir 1) or the one before (dir -1) in the table's order, round the ends; an unknown one counts as the first */
  function stepTheme(ids, cur, dir) { const n = ids.length, i = Math.max(0, ids.indexOf(cur)); return n ? ids[((i + (dir < 0 ? -1 : 1)) % n + n) % n] : cur; }

  /** SHOW FIX 2 (Dec 4: "it just says on but I don't see it functioning"): the Strobe button's small line says what the avatar
   *  page REALLY does, not only that the switch is on. o = { on, intensity, ack: the page's theme answer ({ strobe, flashes }) or
   *  null, sound: what the page hears ('pc' | 'obs' | 'voice'), rising: its flash count went up in the last 2 s, cam: camera mode } */
  function strobeSays(o) {
    const i = Number(o && o.intensity) || 0, look = i <= 35 ? 'a colour wash' : i < 75 ? 'wash + light hit' : 'full club hit';
    if (!o || !o.on || !o.ack) return look;
    if (i <= 0) return 'intensity 0: no flash';
    if (o.cam) return 'off over your camera';
    if (o.ack.strobe !== true) return 'starting';
    if (o.rising) return 'flashing on the beat';
    if (o.sound !== 'pc' && o.sound !== 'obs') return 'no music heard on this PC';
    return 'on the beat: ' + look;
  }
  return { ROLLCALL, rollcallSecs, rollcallClock, rollcallReq, rollcallMinutes, strobeSays, rollcallWhy, rollcallSays, meltWhy, MELT_WHY, MELT_HOLD, meltOneClick, meltWait, MELT_ONE, MELT_ONE_SUB, MELT_WAIT_MS, STACK_BELOW, layoutFor, momentOf, openZoneFor, MOMENT_HOLD_MS, foldNew, foldTick, foldToggle, zoneOpen, ALERT_SHOW_MS, ALERT_HIDE_MS, alertNew, alertTick, clock, TABS, GLOBAL_KEYS, ATTACKS, TRANSFORMS, HOOKS, WAITS, INVENTORY, MOVED, heroFaceForKey, HERO_FACE_KEYS, HERO_FACE_HOLDS, THEME_KEYS, themeKey, stepTheme };
});
