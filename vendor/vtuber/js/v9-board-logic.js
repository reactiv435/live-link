// V9 SHOW BOARD (Dec 9): the pure part of the one-screen control board. The owner, Dec 9: "The UI to the V Tuber app is
// very confusing at this time it's buried in tabs ... I would love everything just in one centralized location even if
// it's small buttons ... like Control Board ... settings can be buried away ... or like a huge selector to see more detail".
// He picked: ONE screen, small lit buttons grouped by colour (looks, worlds / visuals, boss, chat, show, sounds), a big
// picker with pictures for looks and worlds, set-once settings in a drawer. Plus a soundboard of our OWN sounds.
//
// HOW (js/v9-board.js): every board button PRESSES the deck's own control (js/v9-deck.js / js/v9-journey-deck.js / the
// window's own galaxy buttons), the same way deck 2 moves them: same handler, same message, same key, same greyed
// reason. Nothing is re-implemented. A control whose deck twin is missing is drawn greyed ("not in this build").
// This file: the board's map (GROUPS: every button and the deck control it presses), the sound list (SOUNDS), the
// hotkey and pin rules for the soundboard, the board's kept preferences, and the sound message the avatar page plays.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VTBoardLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- the board's map
  // An item: { t, id, label, src, ... }
  //   t 'btn'    one button: tap (click), hold (press / let go: the moves, the hyper beam), sw (a switch: lit = on)
  //   t 'chips'  a row of chips mirrored from the deck's own row `src` (its children, `key` = their data value)
  //   t 'range'  a slider mirrored from the deck's own slider `src`
  //   t 'select' a list mirrored from the deck's own list `src`
  //   t 'pick'   a big tile that opens the picture picker (`which` = looks | worlds)
  //   t 'text'   a text box mirrored from the deck's own box `src` (the vote's own question / answers)
//   t 'read'   read-only text from the deck's element `src` (`label` before it)
  //   t 'step'   the countdown minutes: - [n] + (src = the number, down / up = the deck's buttons)
  // `src` is an element id of the deck or the window (never a new control). `w` = how many grid cells it spans (1..4).
  const B = (id, label, src, kind, extra) => Object.freeze(Object.assign({ t: 'btn', id, label, src, kind: kind || 'tap', w: 1 }, extra || {}));
  const CH = (id, label, src, key, extra) => Object.freeze(Object.assign({ t: 'chips', id, label, src, key, w: 4 }, extra || {}));
  const GROUPS = Object.freeze([
    Object.freeze({ id: 'looks', title: 'Looks', sub: 'face · colour', tone: 'crimson', items: Object.freeze([
      Object.freeze({ t: 'pick', id: 'bdPickLook', label: 'Look', which: 'looks', w: 4 }),
      CH('bdFaces', 'Face', 'dkFaces', 'style|face', { thumbs: 'style' }),
      CH('bdThemes', 'Effect lighting', 'dkThemes', 'theme'),
      B('bdStrobe', 'Strobe', 'dkStrobe', 'sw', { w: 1 }),
      Object.freeze({ t: 'range', id: 'bdStrobeAmt', label: 'Strobe amt', src: 'dkStrobeAmt', w: 4 }),
      // DEC 9 (dec9-fixes): the beat pills. `opt` = the deck control arrives with that merge; the slot shows once it exists
      B('bdCBeat', 'Colour beat', 'dkCBeat', 'sw', { w: 2, opt: true }), B('bdGShift', 'Gradient shift', 'dkGShift', 'sw', { w: 2, opt: true }),
      CH('bdHype', 'Hype look', 'dkHypeLook', 'style'),
    ]) }),
    Object.freeze({ id: 'worlds', title: 'Worlds · Visuals', sub: 'world · visualizer · galaxy', tone: 'ember', items: Object.freeze([
      Object.freeze({ t: 'pick', id: 'bdPickWorld', label: 'World', which: 'worlds', w: 4 }),
      B('bdViz', 'Visualizer', 'dkViz', 'sw', { w: 1 }),
      CH('bdVizPick', 'Visualizer', 'dkVizPick', 'viz', { w: 3, compact: true }),
      B('bdBackLights', 'Back lights', 'dkBackLights', 'sw', { w: 4 }),      // the moving lamps, beams and fire behind him
      B('bdGalaxy', 'Galaxy', 'dkGalaxy', 'sw', { gk: 'galaxy' }), B('bdBlackhole', 'Black hole', 'gxBlackhole', 'tap', { why: 'Works with: every look and world, once the galaxy is out · call it first (Galaxy), then the black hole.' }), B('bdSupernova', 'Supernova', 'gxSupernova', 'tap', { why: 'Works with: every look and world, once the galaxy is out · call it first (Galaxy), then the supernova.' }), B('bdHandFx', 'Hand FX', 'dkHandFx', 'sw'),
      // DEC 9 CAMERA HANDS (js/v9/camhands-card.js, the window's Camera hands card): what his real hands draw on camera mode; greyed outside camera mode
      B('bdChAlbum', 'Album card', 'chAlbum', 'sw', { why: 'Works with: Camera mode only (any look, his real camera) · not on the Mask picture (Classic, Reactiv Core, host masks). Turn Camera mode on first.' }), B('bdChViz', 'Hand visualizer', 'chViz', 'sw', { why: 'Works with: Camera mode only (any look, his real camera) · not on the Mask picture (Classic, Reactiv Core, host masks). Turn Camera mode on first.' }), B('bdChHole', 'Black hole', 'chHole', 'sw', { why: 'Works with: Camera mode only (any look, his real camera) · not on the Mask picture (Classic, Reactiv Core, host masks). Turn Camera mode on first.' }), B('bdChTrails', 'Light trails', 'chTrails', 'sw', { why: 'Works with: Camera mode only (any look, his real camera) · not on the Mask picture (Classic, Reactiv Core, host masks). Turn Camera mode on first.' }), B('bdChFire', 'Hand fire', 'chFire', 'sw', { why: 'Works with: Camera mode only (any look, his real camera) · not on the Mask picture (Classic, Reactiv Core, host masks). Turn Camera mode on first.' }),
      B('bdJourney', 'Journey', 'dkJourney', 'sw'), B('bdJrWorm', 'Wormhole', 'dkJr-wormhole', 'sw'), B('bdJrEmber', 'Ember', 'dkJr-ember', 'sw'), B('bdJrChrome', 'Chrome', 'dkJr-chrome', 'sw'),
      B('bdMelt', 'Melt 30 s', 'dkMelt30', 'sw'), B('bdShuffle', 'Shuffle', 'dkShuffle', 'sw'), B('bdCam', 'Camera mode', 'dkCamMode', 'sw'), B('bdSmart', 'Smart cam', 'dkSmartCam', 'sw', { key: 'K' }),
      CH('bdShufAmt', 'Shuffle', 'dkShuffleAmt', 'amount', { w: 4, compact: true }),
    ]) }),
    Object.freeze({ id: 'boss', title: 'Boss', sub: 'fight · attacks', tone: 'blood', items: Object.freeze([
      B('bdFight', 'Boss fight', 'dkFight', 'sw', { w: 4, big: true, gk: 'fight' }),
      Object.freeze({ t: 'atk', id: 'bdAtk', label: 'Attacks', src: 'dkAtk', w: 4 }),
      B('bdFightSong', 'Fight in songs', 'dkFightSong', 'sw', { w: 2 }), B('bdBossMusic', 'Boss music', 'dkBossMusic', 'sw', { w: 2 }),
      B('bdWorldBeam', 'Beam in the world', 'v8WorldBeam', 'sw', { w: 2 }),      // DEC 9 INT r2 (dec9-beam): the hyper beam over the Mask's world; OFF as standard
      B('bdHandMoves', 'Hand moves', 'dkHandMoves', 'sw', { w: 2 }), B('bdMissiles', 'Gift turret', 'mslOn', 'sw', { w: 2 }),
      CH('bdBars', 'Bars', 'dkBarsPick', 'bars', { compact: true, w: 4 }), Object.freeze({ t: 'range', id: 'bdBarsY', label: 'Bars up/down', src: 'dkBarsY', w: 4 }),
    ]) }),
    Object.freeze({ id: 'chat', title: 'Chat · Moves', sub: 'votes · roll call · moves', tone: 'gold', items: Object.freeze([
      B('bdEat', 'Eat it', 'dkEat', 'tap', { w: 2, gk: 'eatIt' }), B('bdRollcall', 'Roll call', 'dkRollcall', 'sw', { w: 2 }),
      B('bdVote', 'Vote now', 'dkVote', 'tap', { w: 2, gk: 'vote' }), Object.freeze({ t: 'select', id: 'bdVoteWhich', label: 'Which vote', src: 'dkVoteWhich', w: 2 }),
      Object.freeze({ t: 'text', id: 'bdOwnQ', label: 'Own question', src: 'dkOwnQ', w: 2 }), Object.freeze({ t: 'text', id: 'bdOwnA', label: 'Answers: a, b', src: 'dkOwnA', w: 2 }),
      Object.freeze({ t: 'moves', id: 'bdMoves', label: 'Moves (hold)', src: 'dkMoves', w: 4 }),
      B('bdV8On', 'Mask tricks', 'dkV8On', 'sw', { w: 2 }), B('bdV8Chat', 'Chat moves', 'dkV8Chat', 'sw', { w: 2 }),
      B('bdRandVote', 'Surprise votes', 'dkVoteRand', 'sw', { w: 2 }), B('bdRcOn', 'Name cards', 'dkRcOn', 'sw', { w: 2 }),
      // DEC 9 (dec9-fixes): the roll call length chips 1:30 / 3:00 / 5:00 / 10:00 and his own minutes
      CH('bdRcLen', 'Roll call length', 'dkRcLen', 'secs', { w: 3, compact: true, opt: true }), Object.freeze({ t: 'text', id: 'bdRcMin', label: 'min', src: 'dkRcMin', w: 1, opt: true }),
      B('bdOrbit', 'Gifters orbit', 'dkV8Orbit', 'sw', { w: 2 }), B('bdPuppets', 'Hand puppets', 'dkV8Hands', 'sw', { w: 2 }),
    ]) }),
    Object.freeze({ id: 'show', title: 'Show', sub: 'opening · sign · overlay', tone: 'chrome', items: Object.freeze([
      Object.freeze({ t: 'step', id: 'bdMin', label: 'Min', src: 'dkMin', down: 'dkMinDown', up: 'dkMinUp', w: 1 }),
      B('bdCd', 'Countdown', 'dkCdStart', 'sw', { w: 2 }), Object.freeze({ t: 'read', id: 'bdCdLeft', label: '', src: 'dkCdLeft', w: 1 }),
      B('bdCdMusic', 'Music', 'dkCdMusic', 'sw'), Object.freeze({ t: 'range', id: 'bdCdVol', label: 'Music vol', src: 'dkCdVol', w: 4 }), B('bdCdFade', 'Fade out', 'dkCdFade'),
      B('bdTransform', 'Transform', 'dkTransform', 'sw', { w: 4, big: true }),
      CH('bdTfPick', 'Transform', 'dkTfPick', 'tf', { compact: true }),
      B('bdTfBeat', 'On the beat', 'dkTfBeat', 'sw', { w: 4, opt: true }),     // the deck shows it only when the window has the beat switch
      B('bdSignShow', 'Show sign', 'dkSignHide', 'tap', { w: 2, key: 'S', gk: 'sign', lit: 'shown' }), B('bdSignOn', 'Sign on', 'dkSignOn', 'sw', { w: 2 }),
      B('bdOvShow', 'Show overlay', 'dkOverlayHide', 'tap', { w: 2, key: 'H', lit: 'shown' }), B('bdOvOn', 'Overlay on', 'dkOverlayOn', 'sw', { w: 2 }),
    ]) }),
  ]);
  /** every board item, flat */
  const ITEMS = Object.freeze(GROUPS.reduce((a, g) => a.concat(g.items.map((it) => Object.freeze(Object.assign({ group: g.id }, it)))), []));
  /** every deck / window id the board presses or reads (the tests check each one exists in the deck's markup or the window) */
  const SOURCES = Object.freeze(Array.from(new Set(ITEMS.filter((it) => !it.opt).reduce((a, it) => a.concat([it.src, it.down, it.up].filter(Boolean)), []))));
  /** the slots kept for deck controls another Dec 9 branch adds (shown once the control exists) */
  const LATER = Object.freeze(ITEMS.filter((it) => it.opt).map((it) => it.src));
  /** the top bar's buttons (always shown): power, the three characters, and the board's own tools */
  const TOP = Object.freeze({ power: 'dkPower', chars: 'dkChars', reset: 'dk2Reset', keys: 'dk2Keys' });
  /** the group tones (no purple, no blue: the brand's crimson / chrome, the ember and gold of its themes, toxic green for the sounds) */
  const TONES = Object.freeze({ crimson: '#ff3b57', ember: '#ff7a2e', blood: '#e0182f', gold: '#f5c542', chrome: '#e8e0d8', toxic: '#7cff4f' });

  // ---------------------------------------------------------------- the soundboard
  // The original 30 sounds (generated for this show, Dec 9: AI Creator U's FOLI sound generator, 1 credit each), loudness-matched
  // by tools/v9-board-sfx-norm.py (about -16 LUFS, true peak under -1 dBFS) and kept in assets/sfx/<id>.mp3.
  const S = (id, label, cat, dur) => Object.freeze({ id, label, cat, dur, file: 'assets/sfx/' + id + '.mp3' });
  const SOUND_CATS = Object.freeze([['crowd', 'Crowd'], ['radio', 'Radio'], ['funny', 'Funny'], ['drop', 'Music show'],
    ['hello', 'Greetings'], ['notes', 'Feedback'], ['breaks', 'Transitions']]);
  const SOUNDS = Object.freeze([
    S('applause', 'Applause', 'crowd', 4.8), S('cheer', 'Cheer', 'crowd', 4.0), S('laugh', 'Laugh', 'crowd', 3.9), S('ooh', 'Ooooh', 'crowd', 2.4),
    S('gasp', 'Gasp', 'crowd', 1.9), S('aww', 'Awww', 'crowd', 2.3), S('boo', 'Boo', 'crowd', 2.9),
    S('airhorn', 'Airhorn', 'radio', 2.5), S('rimshot', 'Rimshot', 'radio', 1.5), S('scratch', 'Scratch', 'radio', 1.2), S('drumroll', 'Drumroll', 'radio', 4.0),
    S('ding', 'Ding', 'radio', 1.5), S('buzzer', 'Buzzer', 'radio', 1.5), S('trombone', 'Sad trombone', 'radio', 3.0), S('crickets', 'Crickets', 'radio', 4.0),
    S('kaching', 'Ka-ching', 'radio', 1.5), S('whoosh', 'Whoosh', 'radio', 0.8), S('explosion', 'Explosion', 'radio', 3.0),
    S('fart1', 'Fart', 'funny', 1.0), S('fart2', 'Squeaky fart', 'funny', 2.5), S('fart3', 'Mega fart', 'funny', 1.9), S('scream', 'Scream', 'funny', 2.0),
    S('goat', 'Goat', 'funny', 1.8), S('slide', 'Slide whistle', 'funny', 2.0), S('boing', 'Boing', 'funny', 1.5), S('fall', 'Cartoon fall', 'funny', 3.0), S('squeak', 'Squeak', 'funny', 1.0),
    S('impact', 'Drop impact', 'drop', 3.0), S('revcym', 'Reverse cymbal', 'drop', 2.5), S('bassdrop', 'Bass drop', 'drop', 3.0),
    // Original synthesized stings. Audio only, separate from site receipts and audience cards.
    S('doorbell', 'Door chime', 'hello', 1.6),
    S('island', 'Island strum', 'hello', 1.6),
    S('sunbeam', 'Sunbeam', 'hello', 2),
    S('woodwave', 'Mallet wave', 'hello', 1.4),
    S('porchjam', 'Porch jam', 'hello', 1.8),
    S('glimmer', 'Glitter', 'hello', 1.5),
    S('doubletap', 'Pencil taps', 'notes', 0.9),
    S('ponder', 'Question', 'notes', 1.3),
    S('headnod', 'Head nod', 'notes', 1.3),
    S('waitup', 'Wait up', 'notes', 1.1),
    S('rewind', 'Rewind', 'notes', 1.2),
    S('fives', 'High five', 'notes', 0.8),
    S('beatcut', 'Beat cut', 'breaks', 1.8),
    S('tapebrake', 'Tape stop', 'breaks', 1.6),
    S('bluehour', 'Blue hour', 'breaks', 2.3),
    S('jumpcut', 'Glitch cut', 'breaks', 1.5),
    S('neonlift', 'Neon lift', 'breaks', 1.9),
    S('drumbreak', 'Drum break', 'breaks', 1.9),
  ]);
  const SOUND_IDS = Object.freeze(SOUNDS.map((s) => s.id));
  const soundOf = (id) => SOUNDS.find((s) => s.id === id) || null;
  /** the ten hotkeys, in pin order: 1 2 3 4 5 6 7 8 9 0 */
  const PIN_KEYS = Object.freeze(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
  const DEFAULT_PINS = Object.freeze(['applause', 'airhorn', 'rimshot', 'laugh', 'boo', 'crickets', 'trombone', 'fart1', 'scratch', 'impact']);
  /** any kept pin list -> exactly 10 slots: a known sound id or '' (empty), no sound twice */
  function cleanPins(p) {
    const out = [], seen = new Set();
    const src = Array.isArray(p) ? p : DEFAULT_PINS;
    for (let i = 0; i < 10; i++) { const id = String(src[i] || ''); if (SOUND_IDS.includes(id) && !seen.has(id)) { out.push(id); seen.add(id); } else out.push(''); }
    return out;
  }
  /** pin (or unpin) a sound: pinned already -> its slot empties; else the first empty slot (none empty -> the last slot) */
  function togglePin(pins, id) {
    const p = cleanPins(pins); if (!SOUND_IDS.includes(id)) return p;
    const at = p.indexOf(id); if (at >= 0) { p[at] = ''; return p; }
    const free = p.indexOf(''); p[free >= 0 ? free : 9] = id; return p;
  }
  /** the slot (0..9) a key press asks for, or -1. Digits 1..0 on the top row or the number pad, nothing held with them. */
  function slotForCode(code) {
    const m = /^(?:Digit|Numpad)([0-9])$/.exec(String(code || '')); if (!m) return -1;
    return m[1] === '0' ? 9 : Number(m[1]) - 1;
  }
  /**
   * may this key press play a pinned sound? o = { code, ctrl, alt, meta, shift, repeat, typing, keyWait, on (the hotkeys
   * switch), mask (the Mask is picked), taken (the window's own key for that code: a puppet / boss / galaxy action, '' none) }
   * -> the slot 0..9, or -1. Never while he types, picks a new key, holds a modifier (Alt + 1..6 are deck 2's tabs,
   * Ctrl + Alt + digits are LIVE Link's), on a key the show already uses, or on 0 with Ryo / Melanie (0 = their Auto face).
   */
  function hotkeySlot(o) {
    o = o || {};
    if (!o.on || o.ctrl || o.alt || o.meta || o.shift || o.repeat || o.typing || o.keyWait || o.taken) return -1;
    const s = slotForCode(o.code);
    if (s < 0) return -1;
    if (s === 9 && !o.mask && /^Digit0$/.test(String(o.code))) return -1;
    return s;
  }

  // ---------------------------------------------------------------- the sound message (window -> avatar page)
  // { t: 'v9-sfx', action: 'play', id, vol } plays one sound on the avatar page (the OBS browser source: its sound goes to
  // the PC's speakers and so into the stream, the way the countdown music and the gift sounds do; never a microphone, never
  // OBS). { t: 'v9-sfx', action: 'stop' } stops every sound. vol 0..1 (the board's master volume), n = a counter so a
  // repeat of the same press is never taken as a replay of an old one.
  function cleanSfx(m) {
    if (!m || typeof m !== 'object' || m.t !== 'v9-sfx') return null;
    if (m.action === 'stop') return { t: 'v9-sfx', action: 'stop' };
    if (m.action !== 'play' || !SOUND_IDS.includes(String(m.id))) return null;
    const v = Number(m.vol);
    return { t: 'v9-sfx', action: 'play', id: String(m.id), vol: Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8, n: Math.max(0, Math.floor(Number(m.n) || 0)) };
  }
  const playMessage = (id, vol, n) => cleanSfx({ t: 'v9-sfx', action: 'play', id, vol, n });
  const stopMessage = () => ({ t: 'v9-sfx', action: 'stop' });
  /** at most this many sounds at once on the avatar page (the oldest stops first) and this many presses a second */
  const MAX_VOICES = 6, MAX_PER_S = 8;
  /** the press limiter: rateNew(); rateOk(st, nowMs) -> true while under MAX_PER_S in the last second */
  const rateNew = () => ({ at: [] });
  function rateOk(st, now) { st.at = st.at.filter((t) => now - t < 1000); if (st.at.length >= MAX_PER_S) return false; st.at.push(now); return true; }

  // ---------------------------------------------------------------- the board's kept preferences (this browser only)
  const PREF = 'vt-board';
  /** view: 'board' (the default) | 'deck' (deck 2's tabs) ; vol 0..1 ; keys = the 1..0 hotkeys on ; pins = 10 slots */
  function cleanPref(p) {
    p = p && typeof p === 'object' ? p : {};
    const v = Number(p.vol);
    return { view: p.view === 'deck' ? 'deck' : 'board', vol: Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8, keys: p.keys !== false, pins: cleanPins(p.pins) };
  }

  // ---------------------------------------------------------------- OBS scenes (Dec 10)
  // The board's OBS block (Show page) and the scene slot of a board Scene. The VTuber's own server answers
  // /api/vt/obs-scenes: { control, where, obs, program, scenes }. `control` is the host's switch in LIVE Link
  // (Settings, "OBS control"): off until he turns it on; the board cannot turn it on. Nothing here switches by itself.
  const OBS_MAX_SCENES = 60;
  /** the server's answer, made safe: null when it is not one */
  function cleanObsScenes(j) {
    if (!j || typeof j !== 'object' || typeof j.control !== 'boolean') return null;
    const scenes = [];
    for (const n of Array.isArray(j.scenes) ? j.scenes : []) { if (typeof n === 'string' && n && n.length <= 256 && !scenes.includes(n) && scenes.length < OBS_MAX_SCENES) scenes.push(n); }
    return { control: j.control, where: j.where === 'livelink' ? 'livelink' : 'none', obs: typeof j.obs === 'string' ? j.obs.slice(0, 16) : 'closed', program: typeof j.program === 'string' ? j.program.slice(0, 256) : '', scenes };
  }
  /**
   * what the OBS block says: { mode: 'none' | 'off' | 'wait' | 'on', line, how }. off = "OBS control off" + how to turn
   * it on; on = the scene on air. st = cleanObsScenes(...) or null (no answer).
   */
  function obsView(st) {
    if (!st) return { mode: 'none', line: 'OBS scenes: no answer yet', how: 'The scene buttons show when the VTuber is open from LIVE Link.' };
    if (!st.control) {
      return { mode: 'off', line: 'OBS control off', how: st.where === 'livelink'
        ? 'To switch OBS scenes from here: in LIVE Link, open Settings and switch on "OBS control". One click, and the buttons show here at once.'
        : 'OBS scenes are switched from here when the VTuber is opened from LIVE Link: its Settings have the "OBS control" switch.' };
    }
    if (st.obs !== 'ok') {
      const line = st.obs === 'closed' ? 'OBS is not open' : st.obs === 'off' ? 'OBS has its remote control switched off' : st.obs === 'password' ? 'OBS asks for its password' : 'OBS is busy';
      return { mode: 'wait', line, how: st.obs === 'closed' ? 'Open OBS: its scenes show here by themselves.' : st.obs === 'busy' ? '' : 'See Settings (the gear) for the OBS link.' };
    }
    return { mode: 'on', line: st.program ? 'On air: ' + st.program : 'Pick a scene', how: st.scenes.length ? 'One click puts a scene on air in OBS.' : 'OBS has no scenes.' };
  }
  /** the OBS scene a board Scene carries: a name, or '' (none) */
  const cleanObsSlot = (v) => (typeof v === 'string' && v.length <= 256 ? v : '');
  /** why a switch did not happen, in the board's words (code = the server's error, or 'net') */
  function obsRefusal(code, name) {
    if (code === 'off') return 'OBS control is off (LIVE Link, Settings): OBS stayed as it is.';
    if (code === 'no-scene') return 'OBS has no scene called "' + name + '" now.';
    if (code === 'obs') return 'OBS is not connected: nothing switched.';
    return 'OBS did not switch the scene.';
  }

  // ---------------------------------------------------------------- the picker
  /** the picker's sections, by which: [title, the deck row whose children are the tiles, their data key, thumbs kind] */
  const PICKER = Object.freeze({
    looks: Object.freeze({ title: 'Pick a look', rows: Object.freeze([['Who', 'dkChars', 'c', ''], ['Face', 'dkFaces', 'style|face', 'style'], ['Effect lighting', 'dkThemes', 'theme', ''], ['Mask colour', 'dkCols', 'hex', ''], ['Hype look', 'dkHypeLook', 'style', '']]) }),
    worlds: Object.freeze({ title: 'Pick a world', rows: Object.freeze([['World', 'dkBgs', 'bg', 'bg'], ['Visualizer style', 'dkVizPick', 'viz', '']]) }),
  });

  /** a deck element's state as the board shows it: lit / greyed / why (the deck's own words). el: { on, sel, run, shown, disabled, title, why } */
  function mirrorState(el, litRule) {
    if (!el) return { lit: false, off: true, why: 'Not in this build.' };
    const lit = litRule === 'shown' ? !!el.shown : !!(el.on || el.sel || el.run);
    const why = el.disabled ? String(el.why || el.title || 'Not available right now.').trim() : '';
    return { lit, off: !!el.disabled, why };
  }

  return { GROUPS, ITEMS, SOURCES, LATER, TOP, TONES, SOUNDS, SOUND_IDS, SOUND_CATS, soundOf, PIN_KEYS, DEFAULT_PINS, cleanPins, togglePin, slotForCode, hotkeySlot,
    cleanSfx, playMessage, stopMessage, MAX_VOICES, MAX_PER_S, rateNew, rateOk, PREF, cleanPref, PICKER, mirrorState,
    OBS_MAX_SCENES, cleanObsScenes, obsView, cleanObsSlot, obsRefusal };
});
