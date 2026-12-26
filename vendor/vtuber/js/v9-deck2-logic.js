// V9 DECK 2 (Dec 5): the control deck brought together. The owner: "I can control it quick, I have all the controls at my
// fingertips and are easy to understand and find and use throughout the show".
// ONE deck, six tabs: LIVE (the front page: every show control, one click) · LOOKS (the picture picker: faces, worlds,
// colours) · VISUALS · BOSS · CHAT · SETTINGS. This file is the pure part: where every control of the deck sits now
// (PLACE, by its row of js/v9-deck-logic.js INVENTORY), the "on now" strip, the key sheet, the reset to the show default,
// and the picker's picture tiles. The page part is js/v9-deck2.js; it MOVES the deck's own buttons (js/v9-deck.js), so
// every id, message, setting and key is the deck's own, unchanged.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VTDeck2Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** the six tabs, in order; LIVE is the front page */
  const TABS = Object.freeze([
    Object.freeze({ id: 'live', label: 'Live', sub: 'the show, one click' }),
    Object.freeze({ id: 'looks', label: 'Looks', sub: 'face · world · colour' }),
    Object.freeze({ id: 'visuals', label: 'Visuals', sub: 'visualizer · galaxy · camera' }),
    Object.freeze({ id: 'boss', label: 'Boss', sub: 'fight setup · mask tricks' }),
    Object.freeze({ id: 'chat', label: 'Chat', sub: 'votes · roll call · chat moves' }),
    Object.freeze({ id: 'settings', label: 'Settings', sub: 'set once' }),
  ]);
  const TAB_IDS = Object.freeze(TABS.map((t) => t.id));
  /** the tab a key picks while the deck shows: Alt + 1 .. Alt + 6. Alt alone with a digit is nobody's key: the show's keys
   *  never use Alt, and LIVE Link's global keys are Ctrl + Alt + digit (so Ctrl must be up here). */
  const TAB_KEYS = Object.freeze({ Digit1: 'live', Digit2: 'looks', Digit3: 'visuals', Digit4: 'boss', Digit5: 'chat', Digit6: 'settings' });
  const tabKeyLabel = (id) => { const k = Object.keys(TAB_KEYS).find((c) => TAB_KEYS[c] === id); return k ? 'Alt+' + k.slice(5) : ''; };
  /** is he typing there? a text box, a list, a text area, anything he can edit (a slider, a tick box and a button are not typing) */
  const NOT_TYPING = { range: 1, checkbox: 1, radio: 1, button: 1, submit: 1, reset: 1, color: 1, file: 1, image: 1 };
  function typingIn(t) {
    if (!t) return false;
    const tag = String(t.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') return !NOT_TYPING[String(t.type || '').toLowerCase()];
    if (t.isContentEditable) return true;
    try { return typeof t.closest === 'function' && !!t.closest('[contenteditable]:not([contenteditable="false"])'); } catch (e) { return false; }
  }
  /** the tab a key press asks for ('' = none). Never while he types in a box (the overlay address, a vote question) and
   *  never while he picks a new key (busy): that press is his text, or his new key. */
  const tabForKey = (e, busy) => (e && !busy && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !typingIn(e.target) && TAB_KEYS[String(e.code || '')]) || '';

  // ---------------------------------------------------------------- where everything sits
  // One entry = one block of the deck moved as it is. `at` = an id inside the block; `take` = which element moves
  // ('blk' the deck's block round it, 'self' the element, 'col' / 'row' / 'group' / 'strobe' its nearest such box).
  // `rows` = the INVENTORY rows (js/v9-deck-logic.js) the block carries: every row is in exactly one block (tested).
  const P = (tab, sec, at, take, rows, name) => Object.freeze({ tab, sec, at, take, rows: Object.freeze(rows), name });
  const PLACE = Object.freeze([
    // LIVE: the show
    P('live', 'show', 'dkEat', 'blk', [20, 21, 111, 119], 'Eat it · Roll call · Melt 30 s'),
    P('live', 'show', 'dkJourneyRow', 'self', [], 'Journey + its 3 visuals'),
    P('live', 'show', 'dkMoves', 'blk', [29, 30, 31, 32, 33, 34, 35], 'Moves · Galaxy (the Sign pad is with them, not shown: Show sign is in On the picture)'),
    P('live', 'quick', 'dkViz', 'self', [22], 'Mask face / Visualizer'),
    P('live', 'quick', 'dkStrobe', 'strobe', [114, 115], 'Strobe + intensity'),
    P('live', 'quick', 'dkSignHide', 'self', [17], 'Show sign: show / hide'),
    P('live', 'quick', 'dkOverlayHide', 'self', [19], 'Live overlay: show / hide'),
    P('live', 'fight', 'dkFight', 'blk', [44, 45, 55], 'Boss fight + the two bars'),
    P('live', 'fight', 'dkAtk', 'blk', [46, 47, 48, 49, 50], 'Boss moves (Hyper beam = hold to charge)'),
    P('live', 'fight', 'dkFightMoves', 'blk', [], 'Moves with your face in a fight (Goo, Fire head)'),
    P('live', 'now', 'dkMon', 'self', [56], 'The stream, small'),
    P('live', 'open', 'dkCdStart', 'blk', [6, 7, 8], 'Countdown'),
    P('live', 'open', 'dkTransform', 'blk', [12, 13], 'Transform'),
    // LOOKS: the picker
    P('looks', 'faces', 'dkFaces', 'group', [57, 58, 59, 60, 61, 62, 120], 'Face style (picture tiles)'),
    P('looks', 'worlds', 'dkBgs', 'group', [63, 64, 65], 'World / background (picture tiles)'),
    P('looks', 'colour', 'dkThemes', 'group', [113, 121, 122], 'Effect lighting + Colour beat / Gradient shift'),
    P('looks', 'colour', 'dkCols', 'group', [66, 67], 'Mask colour'),
    P('looks', 'colour', 'dkHypeLook', 'blk', [43], 'Hype look'),
    // VISUALS
    P('visuals', 'viz', 'dkVizPick', 'self', [23], 'Visualizer style'),
    P('visuals', 'cam', 'dkCamMode', 'blk', [14, 15], 'Camera mode · Smart camera'),
    P('visuals', 'layers', 'dkSignOn', 'blk', [16, 18], 'Show sign · Live overlay (the switches)'),
    P('visuals', 'shuffle', 'dkShuffle', 'self', [41], 'Shuffle'),
    P('visuals', 'shuffle', 'dkShuffleAmt', 'blk', [42], 'Shuffle amount'),
    P('visuals', 'hands', 'dkHandFx', 'self', [40], 'Hand effect'),
    P('visuals', 'music', 'dkCdMusic', 'blk', [9, 10, 11], 'Countdown music'),
    P('visuals', 'galaxy', 'galaxyCard', 'park', [], 'Galaxy: key, black hole, supernova, colours, the Mask while it is out'),
    // BOSS
    P('boss', 'fightsw', 'dkFightSong', 'blk', [51, 52, 118], 'Fight switches'),
    P('boss', 'bars', 'dkBarsPick', 'blk', [53, 54], 'Where the bars sit'),
    P('boss', 'puppet', 'dkV8On', 'self', [36], 'Mask tricks'),
    P('boss', 'puppet', 'dkV8Hands', 'self', [38], 'Hand puppets'),
    P('boss', 'puppet', 'dkV8Orbit', 'self', [39], 'Gifters orbit'),
    // CHAT
    P('chat', 'vote', 'dkVote', 'col', [24, 25, 26, 28], 'Vote now · which vote · surprise votes'),
    P('chat', 'vote', 'dkOwnBox', 'self', [27], 'Your own question'),
    P('chat', 'chatsw', 'dkV8Chat', 'self', [37], 'Chat triggers moves'),
    P('chat', 'chatsw', 'dkRcOn', 'self', [112], 'Name cards'),
    // SETTINGS: the deck's drawer, whole (its ten panes and Classic controls), shown as the tab
    P('settings', 'drawer', 'dkDrawer', 'self', [68, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 116, 117], 'Mic, tracking, framing, keys, OBS link, colours, show sign, live overlay, gifts, try the effects, Classic controls'),
  ]);
  /** rows that stay where they are: the top bar and the status bar are on every tab */
  const ALWAYS = Object.freeze({ top: Object.freeze([1, 2, 3, 4, 5]), status: Object.freeze([69, 70, 71, 72, 73, 74, 75, 76, 77]) });
  /** the tab an INVENTORY row is on now: a tab id, or 'top' / 'status' (on every tab); '' = nowhere (a bug) */
  function tabOfRow(n) {
    for (const k of ['top', 'status']) if (ALWAYS[k].includes(n)) return k;
    const hit = PLACE.filter((p) => p.rows.includes(n));
    return hit.length === 1 ? hit[0].tab : '';
  }
  /** the sections of each tab, in the order the page lays them out, with their plain titles */
  const SECTIONS = Object.freeze({
    live: Object.freeze([['show', 'Show'], ['quick', 'On the picture'], ['fight', 'Boss fight'], ['now', 'On stream now'], ['open', 'Show opening']]),
    looks: Object.freeze([['faces', 'Face'], ['worlds', 'World'], ['colour', 'Colour']]),
    visuals: Object.freeze([['viz', 'Visualizer style'], ['cam', 'Camera'], ['layers', 'Picture layers'], ['shuffle', 'Shuffle'], ['hands', 'Hands'], ['music', 'Countdown music'], ['galaxy', 'Galaxy']]),
    boss: Object.freeze([['fightsw', 'Fight switches'], ['bars', 'Where the bars sit'], ['puppet', 'Mask tricks']]),
    chat: Object.freeze([['vote', 'Votes'], ['chatsw', 'Chat and roll call']]),
    settings: Object.freeze([['drawer', '']]),
  });

  // ---------------------------------------------------------------- the picker's picture tiles
  // assets/ui/thumbs/<kind>-<id>.webp, cut by tools/v9-deck2-thumbs.py from this repo's own review frames (the pretend
  // face only). A world or look that is not listed keeps the window's own swatch (never a blank tile).
  const THUMBS = Object.freeze({
    bg: Object.freeze(['black', 'summer', 'ice', 'forge', 'nebula', 'studio', 'street', 'storm', 'neon-city', 'aurora', 'matrix', 'circuit', 'shrine', 'hall', 'face-world', 'heaven', 'hell', 'ocean', 'hurricane', 'twister', 'beach', 'arctic', 'storm-throne', 'abyss-club', 'leviathan-sea', 'helix-tunnel', 'code-hallway', 'helix3d', 'fractal3d', 'subway3d', 'drive3d', 'foundry3d', 'willow3d', 'echo3d']),
    style: Object.freeze(['classic', 'core', 'quantum', 'matrix', 'ethereal', 'scarecrow', 'neoncat', 'toxiccat', 'conjure', 'hatter']),
  });
  const thumbFor = (kind, id) => (THUMBS[kind] && THUMBS[kind].includes(String(id)) ? 'assets/ui/thumbs/' + kind + '-' + id + '.webp' : '');

  // ---------------------------------------------------------------- "on now": the strip every tab shows
  /** what is on stream now, as five short cells. state: { on, who, look, world, music, strobe, strobeSays, overlayOn,
   *  overlayShown, signOn, signShown }. Each cell: { id, label, text, lit }. */
  function nowStrip(s) {
    s = s || {};
    const t = (v, d) => (v === undefined || v === null || String(v).trim() === '' || String(v).trim() === '-' ? d : String(v).trim());
    const layer = (on, shown) => (!on ? 'Off' : shown ? 'Showing' : 'Hidden');
    return [
      { id: 'look', label: 'Look', text: s.on ? t(s.look, t(s.who, 'Avatar')) : 'Avatar off', lit: !!s.on },
      { id: 'world', label: 'World', text: t(s.world, 'None picked'), lit: !!s.on },
      { id: 'music', label: 'Music', text: t(s.music, 'None heard'), lit: !!s.musicOn },
      { id: 'strobe', label: 'Strobe', text: s.strobe ? 'On' + (s.strobeSays ? ' · ' + String(s.strobeSays).trim() : '') : 'Off', lit: !!s.strobe },
      { id: 'overlay', label: 'Overlay', text: layer(s.overlayOn, s.overlayShown), lit: !!s.overlayOn && !!s.overlayShown },
      { id: 'sign', label: 'Sign', text: layer(s.signOn, s.signShown), lit: !!s.signOn && !!s.signShown },
    ];
  }

  // ---------------------------------------------------------------- the key sheet: every key and what it does
  const ACTION_SAYS = Object.freeze({
    goo: 'Goo (hold)', fire: 'Fire head (hold)', melt: 'Melt (the short one)', crack: 'Crack open', eat: 'Eat a comment', fight: 'Boss fight: start / end', vote: 'Vote now',
    swat: 'Boss move: Swat', blast: 'Boss move: Palm blast', laser: 'Boss move: Face laser', mouth: 'Boss move: Mouth missiles', hyper: 'Boss move: Hyper beam (hold to charge, let go to fire)',
    galaxy: 'Galaxy: call it / send it away', blackhole: 'Galaxy: black hole', supernova: 'Galaxy: supernova',
  });
  const GLOBAL_SAYS = Object.freeze({ goo: 'Goo', fire: 'Fire head', melt: 'Melt (the short one)', crack: 'Crack open', eat: 'Eat a comment', fight: 'Boss fight: start / end', vote: 'Vote now', eatIt: 'Eat it (the song\'s cover)', galaxy: 'Galaxy: call it / send it away', sign: 'Show sign: show / hide' });
  /** the sheet's three groups. o: { actions: ['goo', ...] (the window's list), keys: { goo: 'G', ... } (the key each has
   *  NOW, as its label), global: { goo: 'Ctrl+Alt+1', ... }, theme: { next, prev, strobe } labels, sign: 'S', overlay: 'H',
   *  smart: 'K' }. Rows: [what it does, key]. A puppet action with no key says "no key set". */
  function keySheet(o) {
    o = o || {};
    const keys = o.keys || {}, th = o.theme || { next: ']', prev: '[', strobe: '\\' };
    const show = (o.actions || Object.keys(ACTION_SAYS)).filter((a) => ACTION_SAYS[a]).map((a) => [ACTION_SAYS[a], keys[a] || 'no key set']);
    const win = [
      ['Avatar on / off', 'Space'], ['Show sign: show / hide', o.sign || 'S'], ['Live overlay: show / hide', o.overlay || 'H'], ['Smart camera on / off (Mask)', o.smart || 'K'],
      ['Strobe on / off', th.strobe], ['Effect lighting · next', th.next], ['Effect lighting · previous', th.prev],
      ['Hero faces (Ryo / Melanie)', 'I W E R T Y'], ['Hero face: back to Auto', '0'],
      ...TABS.map((t) => ['Tab: ' + t.label, tabKeyLabel(t.id)]),
      ['This key sheet', '?'], ['Close the key sheet / leave Settings', 'Esc'],
    ];
    const gl = Object.keys(GLOBAL_SAYS).filter((k) => (o.global || {})[k]).map((k) => [GLOBAL_SAYS[k], o.global[k]]);
    return [
      { id: 'show', title: 'The show (this window in front)', note: 'Change these in Settings > Keys.', rows: show },
      { id: 'window', title: 'This window', note: '', rows: win },
      { id: 'global', title: 'From any window (LIVE Link)', note: 'They work while you are in another app. Change them in LIVE Link.', rows: gl },
    ];
  }

  // ---------------------------------------------------------------- reset to the show default (two clicks: ask, then do)
  const RESET_ARM_MS = 5000;
  const RESET_GUARD_MS = 700;      // a double click is one click: the second click counts only this long after the ask (-> 'wait')
  /** the show default, in plain words (the confirm step lists them) */
  const SHOW_DEFAULT = Object.freeze([
    ['face', 'The Mask\'s face shows (Visualizer off)'], ['galaxy', 'Galaxy sent away'], ['journey', 'Journey off'], ['melt', 'Melt ended'],
    ['camMode', 'Camera mode off'], ['strobe', 'Strobe off'], ['theme', 'Effect lighting · Crimson'], ['sign', 'Show sign showing (if it is switched on)'],
    ['overlay', 'Live overlay showing (if it is switched on)'], ['puppet', 'Mask tricks on'], ['rollcall', 'Name cards on'],
  ]);
  /** what the reset must press, from what is on now. s: { mask, viz, galaxyOut, journeyOn, melting, camMode, strobe,
   *  intensity, theme, signOn, signShown, overlayOn, overlayShown, puppet, rollcall, fight }. Nothing that is already at the
   *  default is touched; your look, your world, your place in the picture, your keys and gifts are never touched; a boss
   *  fight that is running is left to finish. */
  function resetPlan(s) {
    s = s || {};
    const out = [];
    if (s.mask && s.viz) out.push('face');
    if (s.galaxyOut) out.push('galaxy');
    if (s.journeyOn) out.push('journey');
    if (s.melting) out.push('melt');
    if (s.mask && s.camMode) out.push('camMode');
    if (s.strobe) out.push('strobe');
    if (Number(s.intensity) !== 60) out.push('intensity');
    if (s.theme && s.theme !== 'crimson') out.push('theme');
    if (s.signOn && !s.signShown) out.push('sign');
    if (s.overlayOn && !s.overlayShown) out.push('overlay');
    if (s.mask && s.puppet === false) out.push('puppet');
    if (s.rollcall === false) out.push('rollcall');
    return out;
  }
  /** the reset button's two steps: { armed, until }. click(st, now) -> 'arm' (first click: it asks), 'wait' (a click in the
   *  first 700 ms of the ask: the tail of a double click, nothing happens) or 'go' (a second click after that, inside 5 s); tick(st, now) lets an unanswered ask run out. */
  const resetNew = () => ({ armed: false, at: 0, until: 0 });
  function resetClick(st, now) {
    if (st.armed && now <= st.until) { if (now < st.at + RESET_GUARD_MS) return 'wait'; st.armed = false; return 'go'; }
    st.armed = true; st.at = now; st.until = now + RESET_ARM_MS; return 'arm';
  }
  function resetTick(st, now) { if (st.armed && now > st.until) st.armed = false; return st.armed; }

  // ---------------------------------------------------------------- the click count (the report's table; tested)
  // For each show control: clicks to reach AND use it from the front page. Before = the old deck at 1366x768 (three
  // zones + a LOOKS strip + the SETTINGS drawer + Classic controls). After = this deck. 1 = it is on the front page.
  const CLICKS = Object.freeze([
    ['Roll call', 1, 1], ['Eat it', 1, 1], ['Melt 30 s', 1, 1], ['Journey', 1, 1], ['Journey: Wormhole / Ember / Chrome', 1, 1],
    ['Boss fight', 1, 1], ['Boss moves (Mouth, Hyper, Swat, Palm, Laser)', 1, 1], ['Moves (Goo, Fire, Melt, Crack, Eat)', 1, 1],
    ['Galaxy: call / send away', 1, 1], ['Strobe on / off', 1, 1], ['Strobe intensity', 1, 1], ['Show sign: show / hide', 1, 1],
    ['Live overlay: show / hide', 1, 1], ['Mask face / Visualizer', 1, 1], ['Countdown start', 1, 1], ['Transform', 1, 1],
    ['Pick a face style (in view)', 1, 2], ['Pick a world (in view: the first 5 of 23)', 1, 2], ['Pick a world (out of view: slide the strip, then click)', 3, 2],
    ['Effect lighting', 1, 2], ['Mask colour', 1, 2], ['Vote now', 1, 2], ['Visualizer style', 1, 2], ['Camera mode', 1, 2], ['Smart camera', 1, 2],
    ['Fight switches (Fights during music, Boss music, Hand moves)', 1, 2], ['Roll call on stream (the off switch)', 3, 2],
    ['Galaxy: black hole / supernova buttons', 4, 2], ['Galaxy: colours, the Mask while it is out, chat', 4, 2],
    ['See what is on now (look, world, music, strobe, overlay, sign)', 0, 0], ['Key sheet (every key)', 3, 1], ['Reset to the show default', 0, 2],
  ]);

  return { TABS, TAB_IDS, TAB_KEYS, tabKeyLabel, tabForKey, typingIn, PLACE, ALWAYS, tabOfRow, SECTIONS, THUMBS, thumbFor, nowStrip, ACTION_SAYS, GLOBAL_SAYS, keySheet, RESET_ARM_MS, RESET_GUARD_MS, SHOW_DEFAULT, resetPlan, resetNew, resetClick, resetTick, CLICKS };
});
