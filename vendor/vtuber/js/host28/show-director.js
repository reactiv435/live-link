// SHOW 3.1 SHOW DIRECTOR ("Run my show"). The owner, Dec 18: "when I load into it and I turn on my show I want all my
// gestures and stuff to just work off the bat ... the mochis can randomly attack ... things that happen throughout the
// entire show randomly that I want to just spawn and trigger smart and intelligently. I don't want fire all over the place."
//
// THREE PARTS, ONE FILE
//   1. core(opts)   pure (node tests: tests/show31-director-*.test.js). A SHOW STATE model from signals that already exist,
//                   and a weighted, cooldown-governed, budgeted scheduler of MOMENTS. Seeded: same seed + same signals =
//                   same show. It never touches the page: it returns actions, the desk half carries them out.
//   2. desk half    (vtuber.html) reads the signals (website player, LIVE Link's show state, the PC's music analysis,
//                   the audience roster, the deck's own lamps), and carries a moment out by PRESSING THE CONTROL THAT IS
//                   ALREADY THERE (the deck's own buttons, window.__vt's own functions). No effect is re-implemented.
//   3. stage half   (avatar.html) one message: { t:'rv-director', do:'mochi', kind:'pile'|'pop' } -> RVMochiLive.roomAction,
//                   the room gag that until now only a chat vote could start. The Mochi layer itself refuses it without
//                   real linked guests on the picture.
//
// HONESTY RULES (in code, see eligible()):
//   - a Mochi moment needs real linked viewers on a real room; zero viewers = host / world / lighting moments only
//   - practice (the fitting port, or the preview's "Sample guest" crowd) is labelled PRACTICE and never starts a vote or
//     anything else that talks to the room; the director has NO action that writes to the website at all (no roll call,
//     no clip mark, no score, no queue move, no gift, no XP, no Sparks: none of those controls is in ACTIONS)
//   - no moment grants or implies a reward
//
// DIRECTOR v2 (Dec 18, late): built for 4-hour shows.
//   - AVATARS / HOSTS / MASK FACES / FACE CAM ARE NEVER SWITCHED (AVATAR_LOCK, tested). Everything else is fair game.
//   - 66 moments in 8 categories (Worlds, Lights, Effects & dances, Mochi mischief, Mochi chatter, Boss, Gift, Sounds), each
//     tagged (energy, size, stage modes, audience, tracking, visual/audio). Generic moments PRESS THE DECK'S OWN CONTROL.
//   - variety memory (fresh first, ~20 min recovery, hourly rotation, one-tenth share cap), arc (opening, lull lift, finale),
//     fatigue (ten-minute load), bounded memory (log capped, windows by time, queue of 6).
//   - core.gift(t, e): a REAL gift event plays a moment sized to the gift at once (queue, never two big moments together).
//     It buys a show only: never a grade, a queue place or a reward. The director never invents a gift.
//   - Mochi chatter: lines from js/host28/mochi-lines.js (spice 1..3; the desk's default is 3 Spicy, the bare core's is 2), one bubble on the stage page.
//   - audience action messages are limited to Mochi and chatter. Host gestures own magic.
//   - desk strip: + "Allowed" popover (8 switches, chatter spice, the locked line "Avatars: never switched").
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else { root.RVShowDirector = api; try { api.boot(root); } catch (e) { /* the desk works without its director */ } }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  // ---------------------------------------------------------------- the numbers
  /** cost of a moment by size, counted against the per-minute intensity budget */
  const COST = Object.freeze({ S: 1, M: 3, L: 6 });
  /**
   * budget   intensity points in any rolling 60 s          gap     least seconds between two moments
   * bigEvery least seconds between two L moments           ambient mean seconds between ambient (unprompted) moments
   * defer    seconds the director waits after a manual press   lead   how far ahead it announces an ambient moment
   */
  const ENERGY = Object.freeze({
    chill: Object.freeze({ id: 'chill', label: 'Chill', budget: 4, gap: 25, bigEvery: Infinity, ambient: 85, defer: 10, lead: [8, 14] }),
    show: Object.freeze({ id: 'show', label: 'Show', budget: 8, gap: 12, bigEvery: 180, ambient: 42, defer: 6, lead: [6, 10] }),
    chaos: Object.freeze({ id: 'chaos', label: 'Chaos', budget: 14, gap: 6, bigEvery: 90, ambient: 20, defer: 4, lead: [4, 7] }),
  });
  const LEVELS = Object.freeze(['chill', 'show', 'chaos']);
  /** how long a call from the show itself (song start, a drop, the grade, a hype rank) waits for its moment */
  const EDGE_KEEP = Object.freeze({ song: 10, hype: 20, drop: 1.5, high: 5, low: 5 });
  const INTRO_S = 12, REVEAL_S = 8, SCORING_MAX_S = 150, PLAYED_MIN_S = 20, GIFT_BURST = 3, GIFT_WINDOW_S = 10, DROP_GAP_S = 25;

  // ---------------------------------------------------------------- the moments
  // size S/M/L · dur = seconds it holds the stage · cool = own cooldown per level (0 = not at this level)
  // on = the edge that calls it ('' = ambient: it may come by itself) · phases = where it may play
  // needs: mask (a Mask look, not Face Cam) · stage (a host or mask, not Face Cam) · puppet (Puppet show switch) ·
  //        crowd n (Mochi on the picture) · room (talks to the real room: never in practice) · quiet (not while he talks)
  // DIRECTOR v2 · cat = the "What's allowed" category · tags = what the picker reads (energy 1..3, size, the stage modes it
  // supports, needs an audience, needs tracking, visual or audio) · press / hold / magic = HOW it is carried out: always the
  // control that is already on the deck (a selector of the deck's own button), never a re-implementation.
  // HARD RULE: no moment may name an avatar, host, mask-face or Face Cam control. AVATAR_LOCK is tested against every selector.
  const AVATAR_LOCK = /data-(char|host|mask|legacy|face|cast|tray|avatar)\b|dkTransform|showFire|bdTransform|dkChars|dkFaces|rvCast|cast-|#rdLive \[data-do="face"\]|setMode|setChar|setHost|pickMask/i;
  const CATS = Object.freeze([['world', 'Worlds'], ['lights', 'Lights'], ['effects', 'Effects & dances'], ['mischief', 'Mochi mischief'], ['chatter', 'Mochi chatter'], ['boss', 'Boss moments'], ['gift', 'Gift moments'], ['sounds', 'Sounds']]);
  const CAT_OF = Object.freeze({ world: 'world', lights: 'lights', hype: 'lights', strobe: 'lights', drop: 'effects', viz: 'effects', shuffle: 'effects', pop: 'mischief', pile: 'mischief', goo: 'mischief', vote: 'mischief', boss: 'boss', scoreHigh: 'score', scoreLow: 'score' });
  const CAT_WEIGHT = Object.freeze({ world: 1, lights: 1.5, effects: 1.7, mischief: 1.4, chatter: 1.6, boss: 0.3, sounds: 0.7, gift: 0, score: 0 });
  const tagsOf = (m) => { const n = m.needs || {}; return Object.freeze({ energy: m.energy || (m.size === 'L' ? 3 : m.size === 'M' ? 2 : 1), size: m.size, modes: Object.freeze(n.mask ? ['mask'] : n.hero ? ['hero'] : n.cam ? ['cam'] : n.stage ? ['mask', 'hero'] : ['mask', 'hero', 'cam']), audience: !!n.crowd, tracking: !!n.tracking, av: m.av || 'visual' }); };
  const M = (id, label, size, dur, cool, o) => { const m = Object.assign({ id, label, size, dur, cool: Object.freeze(cool), on: '', phases: ['playing'], weight: 1, stop: false, cat: CAT_OF[id] || 'effects' }, o); m.tags = tagsOf(m); return Object.freeze(m); };
  const C3 = (chill, show, chaos) => ({ chill, show, chaos });
  const ALLP = ['intro', 'playing', 'between'];
  /** the deck's 30 sounds (v9-board-logic.js SOUNDS): id, label, kind, seconds */
  const SOUND_LIST = Object.freeze([['applause', 'Applause', 'crowd', 5], ['cheer', 'Cheer', 'crowd', 4], ['laugh', 'Laugh', 'crowd', 4], ['ooh', 'Ooooh', 'crowd', 3], ['gasp', 'Gasp', 'crowd', 2], ['aww', 'Awww', 'crowd', 3], ['boo', 'Boo', 'crowd', 3],
    ['airhorn', 'Airhorn', 'radio', 3], ['rimshot', 'Rimshot', 'radio', 2], ['scratch', 'Scratch', 'radio', 2], ['drumroll', 'Drumroll', 'radio', 4], ['ding', 'Ding', 'radio', 2], ['buzzer', 'Buzzer', 'radio', 2], ['trombone', 'Sad trombone', 'radio', 3], ['crickets', 'Crickets', 'radio', 4],
    ['kaching', 'Ka-ching', 'radio', 2], ['whoosh', 'Whoosh', 'radio', 1], ['explosion', 'Explosion', 'radio', 3],
    ['fart1', 'Fart', 'funny', 1], ['fart2', 'Squeaky fart', 'funny', 3], ['fart3', 'Mega fart', 'funny', 2], ['scream', 'Scream', 'funny', 2], ['goat', 'Goat', 'funny', 2], ['slide', 'Slide whistle', 'funny', 2], ['boing', 'Boing', 'funny', 2], ['fall', 'Cartoon fall', 'funny', 3], ['squeak', 'Squeak', 'funny', 1],
    ['impact', 'Drop impact', 'drop', 3], ['revcym', 'Reverse cymbal', 'drop', 3], ['bassdrop', 'Bass drop', 'drop', 3]]);
  // a sound never plays over the song under review, and the rude ones wait until he stops talking; Chill keeps the crowd ones only
  const SOUND_MOMENTS = SOUND_LIST.map(([id, label, kind, dur]) => M('snd-' + id, 'Sound: ' + label.toLowerCase(), 'S', dur, C3(kind === 'crowd' ? 1500 : 0, 900, 420),
    { cat: 'sounds', av: 'audio', fam: 'sound', phases: ['between'], needs: kind === 'funny' ? { quiet: true } : {}, energy: kind === 'crowd' ? 1 : 2, weight: kind === 'funny' ? 1.2 : 1, press: { sel: '.sp-btn[data-id="' + id + '"]' } }));
  const MOMENTS = Object.freeze([
    M('world', 'World change', 'M', 8, { chill: 400, show: 150, chaos: 60 }, { on: 'song', phases: ['intro'], needs: { stage: true }, next: 'world change at song start' }),
    M('lights', 'Lighting to the song', 'S', 3, { chill: 90, show: 40, chaos: 18 }, { phases: ['intro', 'playing'], needs: { mask: true }, weight: 1.4 }),
    M('hype', 'Lighting for the hype rank', 'S', 3, { chill: 120, show: 45, chaos: 20 }, { on: 'hype', phases: ['intro', 'playing', 'between'], needs: { mask: true } }),
    M('strobe', 'Strobe on the drop', 'M', 6, { chill: 0, show: 120, chaos: 55 }, { on: 'drop', needs: { mask: true }, stop: true }),
    M('drop', 'DROP cue', 'L', 8, { chill: 0, show: 240, chaos: 100 }, { on: 'drop', needs: { portrait: true }, weight: 0.7 }),
    M('viz', 'Visualizer takeover', 'M', 20, { chill: 600, show: 300, chaos: 140 }, { needs: { mask: true, quiet: true }, stop: true, weight: 0.8 }),
    M('shuffle', 'Look shuffle on the beat', 'M', 24, { chill: 0, show: 0, chaos: 200 }, { needs: { mask: true, energy: true }, stop: true, weight: 0.6 }),
    M('pop', 'Mochi mischief: pop shots at the host', 'M', 4, { chill: 260, show: 110, chaos: 50 }, { phases: ['intro', 'playing', 'between'], needs: { crowd: 1 }, mochi: true, weight: 1.3 }),
    M('pile', 'Mochi mischief: they pile on the host', 'M', 5, { chill: 380, show: 170, chaos: 80 }, { phases: ['playing', 'between'], needs: { crowd: 3 }, mochi: true, weight: 1.1 }),
    M('goo', 'Mochi mischief: goo', 'M', 3, { chill: 0, show: 200, chaos: 90 }, { needs: { mask: true, puppet: true, crowd: 1 }, mochi: true, stop: true, weight: 0.7 }),
    M('vote', 'Chat vote', 'M', 20, { chill: 480, show: 260, chaos: 200 }, { phases: ['playing', 'between'], needs: { mask: true, puppet: true, crowd: 3, room: true }, weight: 0.9 }),
    M('boss', 'Boss fight', 'L', 60, { chill: 0, show: 0, chaos: 1500 }, { needs: { stage: true, puppet: true, crowd: 5 }, weight: 0.35 }),
    M('scoreHigh', 'Big score: gold light, Mochi rush the host', 'M', 6, { chill: 20, show: 20, chaos: 20 }, { on: 'high', phases: ['reveal'], needs: { stage: true }, score: true }),
    M('scoreLow', 'Low score: the host melts', 'M', 6, { chill: 0, show: 20, chaos: 20 }, { on: 'low', phases: ['reveal'], needs: { mask: true }, score: true }),
    // ---- v2: the long tail. Lights
    M('hypelook', 'Hype look change', 'S', 3, C3(420, 170, 80), { cat: 'lights', phases: ALLP, needs: { mask: true }, press: { sel: '#dkHypeLook [data-style]', pick: 'other' } }),
    M('cbeat', 'Colour on the beat', 'S', 30, C3(0, 420, 200), { cat: 'lights', needs: { mask: true, energy: true }, stop: true, press: { sel: '#dkCBeat', toggle: true } }),
    M('gshift', 'Gradient shift', 'S', 30, C3(700, 420, 240), { cat: 'lights', phases: ALLP, needs: { mask: true }, stop: true, press: { sel: '#dkGShift', toggle: true } }),
    M('stagelights', 'Stage lights', 'S', 24, C3(520, 240, 120), { cat: 'lights', phases: ALLP, needs: { hero: true }, stop: true, press: { sel: '#rdLive button[data-do="lights"]', toggle: true } }),
    // ---- effects, transforms, dances
    // no Transform here: it takes the mask off and shows the host's real face. Only the host's own press may do that (AVATAR_LOCK)
    M('galaxy', 'Galaxy', 'M', 25, C3(0, 600, 300), { needs: { mask: true, quiet: true }, stop: true, press: { sel: '#dkGalaxy', toggle: true }, weight: 0.9 }),
    M('journey', 'Journey', 'M', 25, C3(0, 720, 360), { needs: { mask: true, quiet: true }, stop: true, press: { sel: '#dkJourney', toggle: true }, weight: 0.8 }),
    M('meltwave', 'Melt', 'M', 30, C3(0, 0, 600), { needs: { mask: true }, press: { sel: '#dkMelt30' }, weight: 0.5 }),
    M('kiss', 'Blow a kiss', 'S', 3, C3(700, 320, 160), { phases: ALLP, needs: { hero: true }, press: { sel: '#rdLive button[data-do="kiss"]' } }),
    M('tongue', 'Tongue out', 'S', 3, C3(0, 420, 190), { phases: ALLP, needs: { hero: true }, press: { sel: '#rdLive button[data-do="tongue"]' } }),
    M('dance', 'Dance break', 'M', 16, C3(0, 420, 210), { needs: { hero: true, quiet: true }, stop: true, press: { sel: '#rvDancePads button[data-cue]:not([data-cue="stop"])', pick: 'rotate', stopSel: '#rvDancePads button[data-cue="stop"]' }, weight: 1.3 }),
    M('camhands', 'Camera hands', 'S', 25, C3(0, 300, 150), { phases: ALLP, needs: { cam: true, tracking: true }, stop: true, press: { sel: '#chTrails,#chFire,#chViz,#chHole,#chAlbum', pick: 'rotate', toggle: true } }),
    // ---- Mochi mischief (the same hold moves as the Goo pad) and Mochi chatter
    M('crack', 'Mochi mischief: crack', 'M', 3, C3(0, 300, 130), { cat: 'mischief', needs: { mask: true, puppet: true, crowd: 1 }, mochi: true, stop: true, hold: 'crack', weight: 0.6 }),
    M('firehead', 'Mochi mischief: fire head', 'M', 3, C3(0, 340, 140), { cat: 'mischief', needs: { mask: true, puppet: true, crowd: 1 }, mochi: true, stop: true, hold: 'fire', weight: 0.6 }),
    M('eat', 'Mochi mischief: eat', 'M', 3, C3(0, 380, 160), { cat: 'mischief', needs: { mask: true, puppet: true, crowd: 1 }, mochi: true, stop: true, hold: 'eat', weight: 0.5 }),
    M('chatter', 'Mochi chatter', 'S', 5, C3(240, 90, 45), { cat: 'chatter', phases: ALLP, needs: { crowd: 1, lines: true }, mochi: true, weight: 1, varied: true }),   // varied: every play is a different line, so the one-tenth share cap does not apply
    // ---- gift moments: never ambient, never on an edge. Only core.gift() (a REAL gift event) can start one.
    M('giftS', 'Gift: a flourish', 'S', 3, C3(1, 1, 1), { cat: 'gift', on: 'gift', phases: [] }),
    M('giftM', 'Gift: hype moment', 'M', 6, C3(1, 1, 1), { cat: 'gift', on: 'gift', phases: [] }),
    M('giftL', 'Gift: BIG moment', 'L', 8, C3(1, 1, 1), { cat: 'gift', on: 'gift', phases: [] }),
  ].concat(SOUND_MOMENTS));
  /** gift tiers by coins x count: the same steps the stage's crowd powers use (v9/crowd-powers.js: 100 and 1000 coins) */
  const GIFT_TIER = Object.freeze({ M: 100, L: 1000 }), GIFT_Q_MAX = 6, GIFT_KEEP_S = 45, GIFT_GAP_S = Object.freeze({ S: 1.5, M: 4, L: 6 });
  const THANKS = Object.freeze(['Thank you, {name}!', '{name}! Legend behaviour.', 'We see you, {name}!', '{name} just made the Mochis very happy.', 'Big love, {name}!', '{name} came to play!']);
  /** variety over a 4-hour show */
  const VAR = Object.freeze({ fresh: 1.8, tau: 1200, low: 0.05, shareAfter: 30, share: 0.09, shareCut: 0.08, hourBonus: 1.5, famCool: Object.freeze({ sound: C3(300, 140, 50) }) });
  const ARC = Object.freeze({ opening: 480, finale: 720, lull: 3.2, load: 600, tired: 0.62, rested: 0.42 });
  const LOG_KEEP = 400;
  const cleanName = (x) => String(x == null ? '' : x).normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\u2060-\u206f\ufeff<>]/g, '').trim().slice(0, 24);
  const BY = new Map(MOMENTS.map((m) => [m.id, m]));
  /** every action a moment may turn into. NOTHING here writes to the website, the queue, a score or a wallet. */
  // v2 adds: press (a deck control named by the moment), hold (a chat move pad), magic (RVMagic.fire on the stage), chatter (a Mochi bubble).
  const ACTIONS = Object.freeze(['world', 'lights', 'strobe', 'drop', 'viz', 'shuffle', 'mochi', 'goo', 'vote', 'boss', 'melt', 'press', 'hold', 'magic', 'chatter']);
  const GENRE_LIGHT = Object.freeze([[/metal|rock|punk|grunge|hard|drill|trap|phonk/i, ['inferno', 'crimson']], [/edm|house|techno|dance|electro|rave|dubstep|bass|hyper/i, ['toxic', 'ice', 'crimson']],
    [/r&b|rnb|soul|jazz|lo-?fi|chill|ambient|acoustic|folk|ballad|piano/i, ['chrome', 'gold']], [/pop|k-?pop|disco|funk|latin|reggaeton|afro|hip|rap/i, ['gold', 'crimson', 'toxic']], [/country|blues|americana/i, ['gold', 'chrome']]]);
  const ANY_LIGHT = Object.freeze(['crimson', 'chrome', 'gold', 'toxic', 'inferno', 'ice']);
  const GENRE_VENUE = Object.freeze([[/edm|house|techno|dance|electro|rave|dubstep|bass|hip|rap|trap|pop/i, 'foundry3d'], [/country|folk|acoustic|americana|blues/i, 'willow3d'], [/rock|metal|punk|alt|indie|grunge/i, 'foundry3d']]);
  const HYPE_LIGHT = Object.freeze(['crimson', 'inferno', 'inferno', 'gold', 'gold', 'ice', 'gold']);
  const pickBy = (table, text) => { for (const [re, v] of table) if (re.test(String(text || ''))) return v; return ''; };

  /** mulberry32: the one source of chance (tests give the seed) */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------------------------------------------------------------- the core
  /**
   * core({ seed, energy, on }) -> { tick(sig), manual(t), notNow(t), setOn, setEnergy, line(), state, log, weights }
   * sig (all optional but t): {
   *   t seconds · started (tracking live or a track started: the show has begun) · portrait · mode 'mask'|'hero'|'cam' · puppet
   *   song { id, playing, genre } | null · level 0..1 (music loudness, undefined = no analysis) · bass 0..1
   *   hype 0..6 · grade 'A'..'F' | null · score 0..100 | null · reveal (an id that changes when a grade is revealed)
   *   crowd n · crowdReal · practice · rollcall · fight · voting · gifts (count seen so far) · speaking · magic (host is casting)
   *   caps { momentId: boolean } (what the page can carry out right now; missing = true)
   * }
   * tick returns actions: { do, phase:'start'|'stop', moment, arg, r, t }
   */
  // Only the host chooses an artist, plays music and publishes a verdict. The director
  // observes these confirmed boundaries. It cannot advance a queue or issue a site action.
  function reviewFlow() {
    let scope = '', id = '', start = null, turn = 0, played = false, award = false;
    let pending = null, lastPlay = 0, leftAt = null, wasLive = false, serial = null, snapshot = false, hasRoom = false;
    function next(key, at) {
      id = key; start = at; turn++; played = award = false; pending = null; leftAt=null; lastPlay=0;
    }
    return (s, site, wall) => {
      if (Number.isFinite(site?.at) && (wall-site.at< -1500 || wall-site.at>=12000)) site = null;
      if (Number.isFinite(s?.at) && (wall-s.at< -1500 || wall-s.at>=20000)) s = null;
      const real = site?.state === 'ready', sources = [];
      const newScope = typeof site?.draftScope === 'string' ? site.draftScope : '';
      let reset = false;
      if (newScope && scope && newScope !== scope) {
        next('', null); hasRoom = wasLive = snapshot = false; reset = true; s = null;
      }
      if (newScope) scope = newScope;
      if (Number.isSafeInteger(s?.context?.serial)) {
        if (serial != null && serial !== s.context.serial) { next('', null); reset = true; }
        serial = s.context.serial;
      }
      const active = real && site.streamLive !== false;
      const selected = active && site.song?.id ? site.song : null;
      const current = s?.onAir && s.song?.id ? s.song : null;
      const fresh = (at, max) => !Number.isFinite(at) || (wall-at>=-1500 && wall-at<max);
      const confirmed = (track) => {
        const p=track?.playback;
        if (!p || p.observedOnly || typeof p.playing!=='boolean' || !fresh(p.at,15000)) return;
        sources.push(p.playing);
      };
      const hasScope = s?.context?.state == null || s.context.state === 'ready';
      // Explicit host or song disagreement is a hold, never permission to carry
      // one track's music, chat result or grade into another track.
      const conflict = !!(selected && current && String(selected.id)!==String(current.id));
      const ended = site?.streamLive === false;
      const airing = !ended && !conflict && (selected || (hasScope && current));
      const key = airing ? String(airing.id) : '';
      const at = Number.isFinite(selected?.started) ? selected.started : null;
      const quiet = (section) => ({section, reset, cycle:turn, song:null, hype:0, protected:true, reveal:null, grade:null, score:null});
      if (ended) {
        if (wasLive || id) { next('', null); reset=true; }
        hasRoom = wasLive = false;
        return quiet('standby');
      }
      if (conflict || (s?.context?.state && ['unpaired','signedOut','revoked'].includes(s.context.state))) return quiet('sync');
      if (site?.streamLive === true || current) hasRoom = true;
      const linked = (real && fresh(site.at,12000)) || (s && hasScope && fresh(s.at,20000));
      if (!linked && (hasRoom || id)) return quiet('sync');
      if (key) {
        if (key !== id || (start != null && at != null && start !== at)) next(key,at);
        if (start == null) start = at;
        // The open Hype ledger identifies an airing, not player state. Its serial
        // is zero on a pause. Only a new positive serial for an existing airing
        // is a new turn; the initial positive value often arrives after play.
        const sample=current && hasScope && !current.playerOnly && s?.context?.playState==='open' ? s.context.playSerial : 0;
        if (Number.isSafeInteger(sample) && sample>0) {
          if (lastPlay && sample<lastPlay) return quiet('sync');
          if (lastPlay && lastPlay!==sample) next(key,start);
          lastPlay=sample;
        }
        if (selected) confirmed(selected);
        if (current && hasScope && (!selected || start==null || !Number.isFinite(current.playback?.at) || current.playback.at>=start-1500)) confirmed(current);
      }
      if (sources.includes(true) && sources.includes(false)) return quiet('sync');
      const playing = sources.includes(true), suspended = sources.includes(false);
      // Lighter effects on: a song that only the player's own answer names stays as quiet as before that answer existed.
      const unassigned = playing ? selected?.playback?.asked===true && !!root.document?.getElementById?.('shSafe')?.classList?.contains('on') : site?.playerPlaying === true || selected?.playback?.observedOnly===true;
      const ledger = !s?.song?.playerOnly;
      const matched = !!(ledger && id && hasScope && String(s?.song?.id||'')===id && (!key || key===id));
      const finished = !!(ledger && id && String(s?.finish?.id||'')===id && Number.isFinite(s?.finish?.at) && fresh(s.finish.at,20000) && (start==null || s.finish.at>=start-1500));
      const reviewed = !!(ledger && selected && selected.grade && Number.isFinite(selected.reviewedAt) && (start == null || selected.reviewedAt>=start-1500) && fresh(selected.reviewedAt,45000));
      const g = reviewed ? selected.grade : matched && (played || finished) ? s.grade : null;
      const score = matched && (played || finished) && Number.isFinite(s.score) ? s.score : null;
      // No retroactive victory on page load. A grade can arrive one site poll
      // before pause. Enqueue exactly once for that airing and expire on a change.
      if (!award && snapshot && id && (g || score!=null) && !pending && (played || reviewed || finished)) {
        pending = {grade:g,score,until:wall+20000};
      }
      if (!snapshot && (g || score!=null)) award = true;
      snapshot = true;
      if (pending && wall>pending.until) { pending = null; award=true; }
      if (unassigned || (!ledger && !playing && !played)) return quiet('sync');
      if (playing) { played = true; wasLive=true; }
      if (key && played && !playing && !suspended && !finished && !reviewed && !award) return quiet('sync');
      const song = key ? {id:key,playing,genre:airing.genre||''} : null;
      const info = {cycle:turn, reset, song, grade:null, score:null, reveal:null, hype:playing && matched ? Number(s.hype?.rank)||0 : 0};
      if (pending && !playing && (suspended || finished || reviewed || !key)) {
        info.reveal = id + '|' + turn; info.grade = pending.grade; info.score = pending.score;
        award = true; pending=null;
      }
      if (key) { wasLive=true; leftAt=null; }
      if (!key && played && leftAt==null) leftAt=wall;
      if (!key && leftAt!=null && wall-leftAt>150000 && id) next('',null);
      let section = playing ? 'song' : award ? 'next' : key && !played && !finished ? 'artist' :
        (played && !award) || finished ? 'verdict' : wasLive ? 'next' : 'opening';
      if (!key && id && !s?.song?.id && !pending && !award && !played) { next('',null); section = 'next'; }
      return {...info, section, protected: section==='artist'||section==='verdict'};
    };
  }

  function musicFrame(m) {
    return !m?.own && (m?.s==='obs'||m?.s==='pc') && Array.isArray(m.f) &&
      m.f.length>=7 && m.f.slice(0,7).every(x => Number.isFinite(x) && x>=0 && x<=1) ? m.f.slice(0,7) : null;
  }

  const CUE_TEXT = Object.freeze({
    standby:['Off air','Waiting for the show'], opening:['Opening','Pick the first song'], artist:['Artist intro','Play when ready'],
    sync:['Checking playback','Holding show cues'], song:['Song playing','Listening for the beat'], verdict:['Your verdict','Resume or grade'],
    grade:['Grade reveal','Room reaction'], next:['Up next','Pick another song'], watch:['Watch party','Video has the stage'],
  });


  function core(opts) {
    const o = opts || {};
    const rand = rng(Number.isFinite(o.seed) ? o.seed : 20261219);
    let energy = ENERGY[o.energy] ? o.energy : 'show', on = o.on !== false;
    const S = {
      phase: 'idle', overlay: '', began: false, songId: '', songAt: -1e9, played: 0, playingWas: false, lastT: null,
      scoringAt: -1e9, revealAt: -1e9, revealSeen: null, hype: 0, gifts: 0, giftTimes: [], giftUntil: -1e9,
      fast: 0, slow: 0, lowAt: -1e9, dropAt: -1e9, hasAudio: false, songs: 0, watching: false,
    };
    const weights = {}, last = {}, spent = [], active = [], log = [], calls = [];
    let planned = null, thinkAt = 0, deferUntil = -1e9, hushUntil = -1e9, lastAny = -1e9, lastBig = -1e9, did = null, sig = { t: 0 };
    const E = () => ENERGY[energy];
    // ---- v2 state. Everything here is BOUNDED: per-moment maps (one key per catalogue entry), time-windowed lists, a capped queue.
    const allowed = {}; for (const [id] of CATS) allowed[id] = !(o.allowed && o.allowed[id] === false);
    const lines = Array.isArray(o.lines) ? o.lines.filter((l) => l && typeof l.text === 'string' && [1, 2, 3].includes(l.spice)) : [];
    let spice = [1, 2, 3].includes(o.spice) ? o.spice : 2, bag = [], bagSpice = 0;
    const plays = {}, lastFam = {}, lastCat = {}, giftQ = [], load = [], hourSeen = new Set();
    const ambPlays = {}; let ambTotal = 0, total = 0, hourNo = -1, tired = false, lastMid = -1e9, lastGift = -1e9, beganAt = null, giftsDropped = 0, thanksI = 0;
    const target = (Number.isFinite(o.hours) && o.hours > 0 ? o.hours : 4) * 3600, keepLog = o.keep === Infinity || Number.isFinite(o.keep) ? o.keep : LOG_KEEP, onLog = typeof o.onLog === 'function' ? o.onLog : null;
    /** where the show is in its arc: opening lifts worlds and lights, a lull gets a bigger moment, the finale runs hotter */
    function arc(t) {
      if (beganAt == null) return 'pre'; const el = t - beganAt;
      if (el < ARC.opening) return 'opening'; if (el >= target - ARC.finale && el < target + 600) return 'finale';
      return t - Math.max(lastMid, beganAt) > ARC.lull * E().ambient && S.phase !== 'scoring' ? 'lull' : 'body';
    }
    /** fatigue: how full the last ten minutes were (0..1 of the most the budget allows) */
    function loadOf(t) { while (load.length && load[0][0] <= t - ARC.load) load.shift(); let n = 0; for (const x of load) n += x[1]; return n / (E().budget * ARC.load / 60); }
    function pace(t) { const a = arc(t), l = loadOf(t); tired = tired ? l > ARC.rested : l > ARC.tired; return (a === 'opening' ? 0.75 : a === 'finale' ? 0.7 : a === 'lull' ? 0.6 : 1) * (tired ? 1.6 : 1); }
    const lineCount = () => { let n = 0; for (const l of lines) if (l.spice <= spice) n++; return n; };
    /** the next chatter line: a shuffled bag, so no line repeats until every allowed line has been said */
    function nextLine() {
      if (!bag.length || bagSpice !== spice) { bag = []; lines.forEach((l, i) => { if (l.spice <= spice) bag.push(i); }); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), x = bag[i]; bag[i] = bag[j]; bag[j] = x; } bagSpice = spice; }
      return bag.length ? lines[bag.pop()] : null;
    }
    const used = (t) => { while (spent.length && spent[0][0] <= t - 60) spent.shift(); let n = 0; for (const s of spent) n += s[1]; return n; };
    const big = (m) => m.size !== 'S';

    function observe(s) {
      const t = s.t, dt = S.lastT == null ? 0 : Math.max(0, Math.min(5, t - S.lastT)); S.lastT = t;
      const edges = [];
      // Cut only director-owned effects on artist/host boundaries. A host's
      // manual choice, gesture or a viewer's real gift has its own lifetime.
      const boundary = s.reset || (s.cycle!=null && S.cycle!==s.cycle);
      if (boundary) {
        S.phase='between'; S.songId=''; S.playingWas=false; S.played=0; S.hype=0;
        S.revealSeen=null; S.fast=S.slow=0; S.cycle=s.cycle;
        if (s.reset) { giftQ.length=0; S.giftTimes.length=0; S.giftUntil=-1e9; S.openAt=null; }
      }
      if (s.section==='opening' && s.started && S.openAt==null) S.openAt=t;
      const protect = !!s.protected || (s.section==='opening' && (S.openAt==null || t-S.openAt<12));
      if (boundary || (protect && !S.protected) || (s.section==='song' && S.section!=='song')) edges.push('handover');
      S.protected=protect; S.section=s.section || '';

      if (s.started) S.began = true;
      const song = s.song && s.song.id ? s.song : null, playing = !!(song && song.playing);
      if (playing) S.began = true;
      // --- the song
      if (playing && song.id !== S.songId) { S.songId = song.id; S.songAt = t; S.played = 0; S.songs++; S.phase = 'intro'; S.fast = S.slow = 0; S.lowAt = t; edges.push('song'); }
      else if (playing) {
        S.played += dt;
        if (S.phase === 'scoring' || S.phase === 'between' || S.phase === 'idle' || S.phase === 'reveal') S.phase = 'playing';   // he pressed play again
        if (S.phase === 'intro' && t - S.songAt >= INTRO_S) S.phase = 'playing';
      } else if (S.playingWas) {
        // the music stopped: after a real listen this is HIS moment (the scoring speech). Nothing of ours plays in it.
        if (S.played >= PLAYED_MIN_S) { S.phase = 'scoring'; S.scoringAt = t; edges.push('scoring'); } else S.phase = 'between';
      }
      if (!playing && S.phase === 'intro') S.phase = 'between';
      if (!playing && S.phase === 'playing') S.phase = 'between';
      if (S.phase === 'scoring' && t - S.scoringAt > SCORING_MAX_S) S.phase = 'between';
      if (S.phase === 'reveal' && t - S.revealAt > REVEAL_S) S.phase = 'between';
      if (S.phase === 'idle' && S.began) S.phase = 'between';
      S.playingWas = playing;
      // --- the grade is revealed (the website's own event): the only thing that may play in the scoring window
      if (s.reveal != null && s.reveal !== S.revealSeen) {
        const first = S.revealSeen === null && !S.began; S.revealSeen = s.reveal;
        if (!first && !playing) {
          const g = String(s.grade || ''), n = Number.isFinite(s.score) ? s.score : null;
          const high = /^(?:A|B|fire|gem)$/i.test(g) || (g === '' && n != null && n >= 80), low = /^(?:D|F|promising)$/i.test(g) || (g === '' && n != null && n < 50);
          S.phase = 'reveal'; S.revealAt = t; edges.push(high ? 'high' : low ? 'low' : 'mid');
        }
      }
      // --- hype rank up
      const h = Number.isFinite(s.hype) ? s.hype : 0; if (h > S.hype && S.began) edges.push('hype'); S.hype = h;
      // --- a burst of gifts owns the stage for a while (the gift effects are the show then)
      const g = Number.isFinite(s.gifts) ? s.gifts : 0;
      if (g > S.gifts) for (let i = 0; i < Math.min(20, g - S.gifts); i++) S.giftTimes.push(t);
      S.gifts = g; while (S.giftTimes.length && S.giftTimes[0] < t - GIFT_WINDOW_S) S.giftTimes.shift();
      if (S.giftTimes.length >= GIFT_BURST) S.giftUntil = t + GIFT_WINDOW_S;
      // --- the drop: loudness jumps well above its own slow average after a quieter stretch (no analysis = no drops)
      S.hasAudio = Number.isFinite(s.level);
      if (S.hasAudio && playing && dt > 0) {
        const x = Math.max(s.level, Number.isFinite(s.bass) ? s.bass : 0);
        S.fast += (x - S.fast) * Math.min(1, dt / 0.8); S.slow += (x - S.slow) * Math.min(1, dt / 12);
        if (S.fast < S.slow * 0.8 || S.fast < 0.22) S.lowAt = t;
        if (S.phase === 'playing' && S.fast > 0.38 && S.fast > S.slow * 1.4 && t - S.lowAt < 8 && t - S.dropAt > DROP_GAP_S) { S.dropAt = t; edges.push('drop'); }
      }
      S.overlay = s.fight ? 'boss' : s.rollcall ? 'rollcall' : t < S.giftUntil ? 'gifts' : s.voting ? 'vote' : '';
      // WATCH PARTY (js/host28/watch-party.js): a video is on the screen. Nothing of ours plays over it; it resumes after.
      if (s.watch === true && !S.watching) edges.push('watch');
      S.watching = s.watch === true;
      return edges;
    }

    /** may this moment start now? -> '' (yes) or the reason it may not (tests and the strip's tooltip read it) */
    function eligible(m, t, edge) {
      const e = E(), cool = m.cool[energy], need = m.needs || {}, s = sig;
      if (m.cat === 'gift') return 'gift only';                                       // only a real gift event starts one (serveGifts)
      if (S.protected && !m.score) return 'host speaking';
      if (allowed[m.cat] === false) return 'switched off';                            // the "What's allowed" popover
      if (!cool) return 'not at ' + e.label;
      if (s.caps && s.caps[m.id] === false) return 'not available';
      if (!m.phases.includes(S.phase)) return 'phase';
      if (S.phase === 'scoring') return 'scoring';                                   // belt and braces: no moment lists it
      if (S.phase === 'reveal' && !m.score) return 'scoring';
      if (S.watching) return 'watch party';                                            // a video is on: no fire over it
      if (t < deferUntil && !m.score) return 'manual';                                // (his Reveal press IS the score cue)
      if (t < hushUntil) return 'not now';
      if (s.magic) return 'magic';
      if (S.overlay === 'boss' && m.id !== 'hype') return 'boss fight';
      if (S.overlay && S.overlay !== 'boss' && big(m) && !m.score) return S.overlay;
      if (need.portrait && s.portrait === false) return 'portrait off';
      if ((need.mask || need.stage || need.crowd || need.hero || need.cam) && s.portrait === false) return 'portrait off';
      if (need.mask && s.mode !== 'mask') return 'needs a mask';
      if (need.hero && s.mode !== 'hero') return 'needs a 3D host';
      if (need.cam && s.mode !== 'cam') return 'needs Face Cam';
      if (need.tracking && (s.tracking === false || s.group)) return 'no tracking';
      if (need.lines && !lineCount()) return 'no lines';
      if (m.fam && t - (lastFam[m.fam] ?? -1e9) < VAR.famCool[m.fam][energy]) return 'cooldown';
      if (need.stage && s.mode === 'cam') return 'not on Face Cam';
      if (need.puppet && !s.puppet) return 'mask tricks are off';
      if (need.energy && !(S.hasAudio && S.fast > 0.45)) return 'song is calm';
      if (need.quiet && s.speaking) return 'host is talking';
      if (big(m) && s.speaking && S.phase === 'between' && !m.score) return 'host is talking';
      // HONESTY: Mochi moments use only real linked viewers on a real room; practice Mochi are allowed and labelled
      if (need.crowd) { if (!((s.crowd | 0) >= need.crowd)) return 'no Mochi on stage'; if (!s.crowdReal && !s.practice) return 'no real viewers'; }
      if (need.room && (s.practice || !s.crowdReal)) return 'practice';             // never talks to the room in practice
      if (t - (last[m.id] ?? -1e9) < cool) return 'cooldown';
      if (big(m) && active.some((a) => big(a.m))) return 'another moment is on';     // never two big moments at once
      if (t - lastAny < (edge ? e.gap / 2 : e.gap)) return 'gap';
      if (m.size === 'L' && t - lastBig < e.bigEvery) return 'big cooldown';
      // between songs an unprompted moment leaves room for the song-start world change
      const keep = !edge && S.phase === 'between' && energy !== 'chill' && big(m) ? COST.M : 0;
      if (used(t) + COST[m.size] > e.budget - keep) return 'budget';
      return '';
    }
    /** VARIETY: a moment not played yet (or not this hour) is wanted more, one just played is wanted little and recovers over ~20 min, and no moment may own more than a tenth of the show */
    function weightOf(m, t, a) {
      let w = m.weight * (weights[m.id] ?? 1);
      const l = last[m.id]; w *= l == null ? VAR.fresh : Math.max(VAR.low, Math.min(1.5, (t - l) / VAR.tau));
      if (!hourSeen.has(m.id)) w *= VAR.hourBonus;
      if (!m.varied && ambTotal >= VAR.shareAfter && (ambPlays[m.id] || 0) / ambTotal > VAR.share) w *= VAR.shareCut;   // counted over what it picked by itself
      if (m.size !== 'S') w *= a === 'lull' ? 2.5 : a === 'finale' ? 1.5 : 1;
      if (a === 'opening' && (m.cat === 'world' || m.cat === 'lights')) w *= 1.3;
      return w;
    }
    /** two steps: the CATEGORY first (so 30 sounds cannot drown 1 world change), then the moment inside it */
    function choose(list) {
      if (!list.length) return null;
      const t = sig.t, a = arc(t), cats = new Map();
      for (const m of list) { const w = weightOf(m, t, a); if (!(w > 0)) continue; let c = cats.get(m.cat); if (!c) cats.set(m.cat, c = { sum: 0, items: [], w: 0 }); c.sum += w; c.items.push([m, w]); }
      let sum = 0;
      for (const [cat, c] of cats) { const lc = lastCat[cat]; c.w = (CAT_WEIGHT[cat] || 1) * (lc == null ? 1.3 : Math.max(0.25, Math.min(1.3, (t - lc) / 240))) * Math.min(1, c.sum); sum += c.w; }
      if (!(sum > 0)) return null;
      let x = rand() * sum, pick = null; for (const c of cats.values()) { pick = c; x -= c.w; if (x <= 0) break; }
      let y = rand() * pick.sum; for (const [m, w] of pick.items) { y -= w; if (y <= 0) return m; } return pick.items[pick.items.length - 1][0];
    }
    let theme = 'crimson';
    /** the first light of `list` (from a seeded start) that is not on already */
    function light(list, r) { const n = list.length, k = Math.floor(r * n) % n; for (let i = 0; i < n; i++) { const x = list[(k + i) % n]; if (x !== theme) { theme = x; return x; } } return theme; }
    /** the page actions of a moment (one moment = one or two presses of controls that already exist) */
    function actionsOf(m, t, r, gf) {
      const a = (d, arg) => ({ do: d, phase: 'start', moment: m.id, arg: arg ?? null, r, t });
      const s = sig, g = s.song && s.song.genre;
      switch (m.id) {
        case 'world': return [a('world', { prefer: pickBy(GENRE_VENUE, g) })];
        case 'lights': return [a('lights', { theme: light(pickBy(GENRE_LIGHT, g) || ANY_LIGHT, r) })];      // a light that fits the genre and is not the one already on
        case 'hype': return [a('lights', { theme: light([HYPE_LIGHT[Math.max(0, Math.min(6, S.hype))], 'gold', 'inferno'], 0) })];
        case 'pop': case 'pile': return [a('mochi', { kind: m.id, practice: !!s.practice })];
        case 'scoreHigh': { theme = 'gold'; const l = [a('lights', { theme: 'gold' })]; if ((s.crowd | 0) >= 1 && (s.crowdReal || s.practice)) l.push(a('mochi', { kind: 'pile', practice: !!s.practice })); return l; }
        case 'scoreLow': return [a('melt')];
        case 'chatter': { const l = nextLine(); return l ? [a('chatter', { text: l.text, spice: l.spice, practice: !!s.practice })] : []; }
        // GIFT moments: sized to the gift, built only from switched-on categories. No reward, no grade, no queue move: just a show.
        case 'giftS': case 'giftM': case 'giftL': {
          const l = [], mask = s.mode === 'mask', crowd = (s.crowd | 0) >= 1 && (s.crowdReal || s.practice), song = S.phase === 'playing' || S.phase === 'intro';
          if (allowed.lights && mask) { theme = 'gold'; l.push(a('lights', { theme: 'gold' })); }
          if (m.id !== 'giftS') {
            if (allowed.lights && mask) l.push(a('press', { id: 'hypelook' }));
            if (allowed.sounds && !song) l.push(a('press', { id: m.id === 'giftL' ? 'snd-airhorn' : 'snd-cheer' }));     // never a sound over the song under review
            if (allowed.mischief && crowd) l.push(a('mochi', { kind: m.id === 'giftL' ? 'pile' : 'pop', practice: !!s.practice }));
          }
          if (m.id === 'giftL' && allowed.effects && s.mode !== 'cam' && !mask) l.push(a('press', { id: 'kiss' }));      // a mask stays on, whatever the gift
          if (gf && gf.name && crowd) l.push(a('chatter', { text: THANKS[thanksI++ % THANKS.length].replace('{name}', gf.name), spice: 1, practice: !!s.practice, thanks: true }));
          return l;
        }
        default: return m.press ? [a('press', { id: m.id })] : m.hold ? [a('hold', { name: m.hold })] : m.magic ? [a('magic', { kind: m.magic })] : [a(m.id)];
      }
    }
    function fire(m, t, edge, out, g) {
      const r = rand(), acts = actionsOf(m, t, r, g), isGift = m.cat === 'gift', cost = isGift ? 0 : COST[m.size];   // a gift moment is paid for by the gift, not by the random budget
      last[m.id] = t; if (!isGift || m.size !== 'S') lastAny = t; if (m.size === 'L') lastBig = t; if (m.size !== 'S') lastMid = t;
      if (cost) spent.push([t, cost]); load.push([t, COST[m.size]]); const on_ = { m, at: t, end: t + m.dur, entry: null }; active.push(on_);
      plays[m.id] = (plays[m.id] || 0) + 1; total++; if (!edge) { ambPlays[m.id] = (ambPlays[m.id] || 0) + 1; ambTotal++; } hourSeen.add(m.id); lastCat[m.cat] = t; if (m.fam) lastFam[m.fam] = t;
      did = { id: m.id, label: g && g.name ? m.label + ' · ' + g.name : m.label, at: t };
      const entry = { t, id: m.id, cat: m.cat, size: m.size, cost, end: t + m.dur, phase: S.phase, overlay: S.overlay, edge: edge || '', energy, arc: arc(t), used: used(t), practice: !!sig.practice, crowd: sig.crowd | 0, acts: acts.map((x) => x.do), say: (acts.find((x) => x.do === 'chatter') || { arg: {} }).arg.text || '', from: g ? g.name : '', coins: g ? g.coins : 0 };
      on_.entry = entry; log.push(entry); if (log.length > keepLog) log.splice(0, log.length - keepLog);
      if (onLog) { try { onLog(entry); } catch (e) { /* a listener's own trouble */ } }
      for (const x of acts) out.push(x);
    }
    function stop(a, t, out, why) { const m = a.m; if (why && a.entry && a.entry.end > t) { a.entry.end = t; a.entry.cut = why; }   // cut short (his scoring speech, Not now): the log says so
      if (m.stop) out.push({ do: m.press ? 'press' : m.hold ? 'hold' : m.id, phase: 'stop', moment: m.id, arg: m.press ? { id: m.id } : m.hold ? { name: m.hold } : null, r: 0, t, why: why || 'done' }); }
    /**
     * A REAL gift arrived (the desk calls this once per gift event from LIVE Link). It plays a moment sized to the gift at once,
     * past the random schedule, through a short queue so two big moments never share the stage. It never invents a gift, never
     * counts one twice and never touches a grade, a queue place or a wallet.
     */
    function gift(t, e) {
      const ev = e || {}, coins = Math.max(0, Math.min(1e6, Number(ev.coins) || 0)) * Math.max(1, Math.min(99, Number(ev.count) || 1));
      const tier = coins >= GIFT_TIER.L ? 'L' : coins >= GIFT_TIER.M ? 'M' : 'S', g = { tier, coins, name: cleanName(ev.name), gift: cleanName(ev.gift), at: t };
      if (!on || !allowed.gift) return null;
      if (giftQ.length >= GIFT_Q_MAX) {                                               // a flood: keep the biggest, drop the smallest
        const rank = { S: 0, M: 1, L: 2 }; let k = 0; for (let i = 1; i < giftQ.length; i++) if (rank[giftQ[i].tier] < rank[giftQ[k].tier]) k = i;
        giftsDropped++; if (rank[giftQ[k].tier] >= rank[tier]) return null; giftQ.splice(k, 1);
      }
      giftQ.push(g); return g;
    }
    function serveGifts(t, out) {
      while (giftQ.length) {
        const g = giftQ[0];
        if (t - g.at > GIFT_KEEP_S || sig.portrait === false) { giftQ.shift(); giftsDropped++; continue; }
        if (S.phase === 'scoring' || S.overlay === 'boss' || S.overlay === 'rollcall') return;        // his speech, the fight and roll call come first; the gift waits
        const tier = t < hushUntil || sig.magic || S.watching || S.protected ? 'S' : g.tier, m = BY.get('gift' + tier);   // (a watch party: the gift still plays, small)            // after "Not now" (or under his own magic) a gift gets the small flourish
        if (t - lastGift < GIFT_GAP_S[tier]) return;
        if (big(m) && active.some((a) => big(a.m))) return;                                           // never two big moments at once
        giftQ.shift(); lastGift = t; fire(m, t, 'gift', out, g);
        if (planned && big(planned.m) && big(m)) planned = null;
        return;
      }
    }

    function tick(s) {
      sig = s || sig; const t = sig.t, out = [];
      const edges = observe(sig);
      for (let i = active.length - 1; i >= 0; i--) if (t >= active[i].end) { stop(active[i], t, out); active.splice(i, 1); }
      if (edges.includes('handover')) {
        for (let i=active.length-1;i>=0;i--) if (active[i].m.cat!=='gift') { stop(active[i],t,out,'handover'); active.splice(i,1); }
        planned=null; calls.length=0;
      }
      if (edges.includes('scoring')) { for (const a of active.splice(0)) stop(a, t, out, 'scoring'); planned = null; calls.length = 0; }   // his speech: the stage is his
      if (edges.includes('watch')) { for (const a of active.splice(0)) stop(a, t, out, 'watch party'); planned = null; calls.length = 0; }   // the video has the stage
      if (S.began && beganAt == null) beganAt = t;
      const hr = beganAt == null ? -1 : Math.floor((t - beganAt) / 3600); if (hr !== hourNo) { hourNo = hr; hourSeen.clear(); }   // each hour starts its own rotation
      if (on && giftQ.length) { if (!S.began) { S.began = true; beganAt = t; } serveGifts(t, out); }
      if (!on || !S.began || (S.protected && S.phase!=='reveal')) { planned = null; return out; }
      // --- a moment the show itself calls for (song start, the drop, the grade, a hype rank)
      // (a call keeps for a few seconds: a world change that could not start on the first beat still lands in the intro)
      for (const edge of edges) if (EDGE_KEEP[edge]) { const i = calls.findIndex((c) => c.edge === edge); if (i >= 0) calls.splice(i, 1); calls.push({ edge, until: t + EDGE_KEEP[edge] }); }
      for (let i = 0; i < calls.length; i++) {
        const c = calls[i]; if (t > c.until) { calls.splice(i--, 1); continue; }
        const m = choose(MOMENTS.filter((x) => x.on === c.edge && !eligible(x, t, true)));
        if (m) { calls.splice(i--, 1); fire(m, t, c.edge, out); if (planned && big(planned.m) && big(m)) planned = null; }
      }
      // --- the announced moment comes due
      if (planned && t >= planned.at) {
        const m = planned.m; planned = null;
        if (!eligible(m, t, false)) { fire(m, t, '', out); thinkAt = t + Math.max(E().gap, E().ambient * (0.55 + 0.9 * rand()) * pace(t) - E().lead[0]); }
        else thinkAt = t + E().gap;
      }
      // --- think of the next one, and say so on the strip before it happens
      if (!planned && t >= thinkAt) {
        const e = E(), lead = e.lead[0] + (e.lead[1] - e.lead[0]) * rand();
        const list = MOMENTS.filter((m) => !m.on && !eligible2(m, t));
        const m = choose(list);
        if (m) planned = { m, at: t + lead }; else thinkAt = t + 3;
      }
      return out;
    }
    /** eligible, ignoring the two reasons a lead time cures by itself */
    function eligible2(m, t) { const why = eligible(m, t, false); return why === 'gap' || why === 'another moment is on' ? '' : why; }

    /** he pressed something himself: the director steps back for a few seconds (an announced moment waits, it is not lost) */
    function manual(t) { deferUntil = Math.max(deferUntil, t + E().defer); if (planned) planned.at = Math.max(planned.at, deferUntil + 2); }
    /** his cast (RVMagic gesture): the same step back, shorter */
    function gesture(t) { deferUntil = Math.max(deferUntil, t + 3); if (planned) planned.at = Math.max(planned.at, deferUntil + 1); }
    /** "Not now": skip what is on or announced, and want it half as much for the rest of this session */
    function notNow(t) {
      const out = []; let id = '';
      const a = active.length ? active[active.length - 1] : null;
      // what he is looking at wins: the moment on stage now, else the one announced, else the one that just played
      if (a) { id = a.m.id; stop(a, t, out, 'not now'); active.splice(active.indexOf(a), 1); planned = null; }
      else if (planned) { id = planned.m.id; planned = null; }
      else if (did && t - did.at < 30) id = did.id;
      if (id) weights[id] = Math.max(0.1, (weights[id] ?? 1) * 0.5);
      hushUntil = t + Math.max(20, E().defer * 3); thinkAt = hushUntil;
      return { id, actions: out };
    }
    /** the strip's two lines: what it just did, what is next */
    function line(t) {
      const now = t ?? sig.t, e = E();
      const didText = did && now - did.at < 90 ? did.label + ' · ' + Math.max(0, Math.round(now - did.at)) + ' s ago' : '';
      let next;
      if (!on) next = 'Off. You run every effect by hand.';
      else if (!S.began) next = 'Starts by itself with your first track, or when tracking is live.';
      else if (now < hushUntil) next = 'Holding back for ' + Math.ceil(hushUntil - now) + ' s (Not now).';
      else if (S.phase === 'scoring') next = 'Quiet: your scoring moment. Next: the score reveal.';
      else if (S.watching) next = 'Watch party: quiet while the video plays. Gifts still play, small.';
      else if (S.overlay === 'boss') next = 'The boss fight has the stage.';
      else if (S.overlay === 'rollcall') next = 'Quiet during roll call.';
      else if (giftQ.length) next = 'Gift' + (giftQ[0].name ? ' from ' + giftQ[0].name : '') + ': waiting for the stage.';
      else if (S.overlay === 'gifts') next = 'The gifts have the stage.';
      else if (now < deferUntil) next = 'You are driving. Back in ' + Math.ceil(deferUntil - now) + ' s.';
      else if (sig.magic) next = 'Your magic has the stage.';
      else if (planned) next = 'Next: ' + planned.m.label.toLowerCase() + ' in ' + Math.max(1, Math.ceil(planned.at - now)) + ' s';
      else if (S.phase === 'between' || S.phase === 'idle') { const w = eligible2(BY.get('world'), now); next = w === '' || w === 'phase' ? 'Next: world change at song start' : sig.mode === 'mask' ? 'Next: lighting at song start' : 'Waiting for the next song.'; }
      else next = S.hasAudio ? 'Riding the song. Watching for the drop.' : 'Riding the song.';
      const section = S.watching ? 'watch' : S.phase==='reveal' ? 'grade' : S.section;
      return { section, protected:S.protected, did: didText, next, phase: S.phase, overlay: S.overlay, used: used(now), budget: e.budget, energy, on, began: S.began, practice: !!sig.practice, planned: planned ? planned.m.id : '', arc: arc(now), tired, gifts: giftQ.length };
    }
    return {
      tick, manual, gesture, notNow, line, eligible: (id, t) => (BY.get(id) ? eligible(BY.get(id), t ?? sig.t, false) : 'unknown'),
      setOn(v) { on = !!v; if (!on) planned = null; }, setEnergy(id) { if (ENERGY[id]) { energy = id; planned = null; thinkAt = Math.min(thinkAt, (sig.t || 0) + 2); } },
      get on() { return on; }, get energy() { return energy; }, get state() { return S; }, get planned() { return planned; }, log, weights, active,
      gift, arc: (t) => arc(t ?? sig.t), plays, get total() { return total; }, get spice() { return spice; }, get lineCount() { return lineCount(); },
      setSpice(n) { if ([1, 2, 3].includes(n)) spice = n; },
      setLines(list) { lines.length = 0; bag = []; if (Array.isArray(list)) for (const l of list) if (l && typeof l.text === 'string' && [1, 2, 3].includes(l.spice)) lines.push(l); },
      allowed, setAllowed(cat, v) { if (cat in allowed) { allowed[cat] = !!v; if (planned && planned.m.cat === cat && !v) planned = null; if (cat === 'gift' && !v) giftQ.length = 0; } },
      /** every list and map the core keeps, by size: the 4-hour test asserts none of them grows without bound */
      sizes: () => ({ spent: spent.length, load: load.length, active: active.length, log: log.length, calls: calls.length, giftQ: giftQ.length, giftTimes: S.giftTimes.length, hourSeen: hourSeen.size, bag: bag.length, last: Object.keys(last).length, plays: Object.keys(plays).length, weights: Object.keys(weights).length, lastFam: Object.keys(lastFam).length, lastCat: Object.keys(lastCat).length, giftsDropped }),
    };
  }

  // ================================================================ the stage half (avatar.html): the one Mochi message
  function bootStage(win) {
    const Boot = win.VTBoot; if (!Boot || win.__rvDirectorStage) return false;
    win.__rvDirectorStage = true;
    let casting = false, castAt = 0;
    const hookMagic = () => { const mg = win.RVMagic; if (!mg || typeof mg.on !== 'function' || hookMagic.done) return; hookMagic.done = true; try { mg.on('effect-start', () => { casting = true; castAt = Date.now(); }); mg.on('effect-end', () => { casting = false; }); } catch (e) { /* no hooks in this build */ } };
    const prev = Boot.onAny;
    Boot.onAny = (m) => {
      if (prev) prev(m);
      if (!m || m.t !== 'rv-director') return;
      if (!Number.isSafeInteger(m.at) || Math.abs(Date.now() - m.at) > 2500) return;      // a late or replayed cue is no cue
      if (m.do === 'mochi' && m.kind === 'release') {
        // 19 Dec: the desk's Release pad. The stage's own drop (RVMochiLive.release: the held Mochi goes back to its seat);
        // it answers false and does nothing when nothing is held. Never blocked by his magic: letting go is always safe.
        try { const L = win.RVMochiLive; if (L && typeof L.release === 'function') L.release(); } catch (e) { /* nothing held */ }
      } else if (m.do === 'mochi' && (m.kind === 'pile' || m.kind === 'pop')) {
        hookMagic(); if (m.pad !== true && casting && Date.now() - castAt < 8000) return;   // his fire / ribbons own the stage, unless he pressed the pad himself
        try { const L = win.RVMochiLive; if (L && L.roomReady && L.roomReady()) L.roomAction(m.kind); } catch (e) { /* the crowd carries on as it was */ }
      } else if (m.do === 'chatter' && typeof m.text === 'string') say(m.text, m.practice === true);
    };
    // v2 MOCHI CHATTER: one short speech bubble over the Mochi row. Text only (textContent), one at a time, gone in 5 s.
    let bubble = null, bubbleOff = 0, side = 0;
    function say(text, practice) {
      const doc = win.document; if (!doc || !doc.body || typeof text !== 'string') return;
      const line = text.replace(/\{host\}/g, 'the host').replace(/[\u0000-\u001f<>]/g, '').replace(/^the host/, 'The host').trim().slice(0, 90); if (!line) return;
      try {
        if (!bubble) {
          bubble = doc.createElement('div'); bubble.id = 'rvMochiSay'; bubble.setAttribute('aria-hidden', 'true');
          bubble.style.cssText = 'position:fixed;z-index:40;bottom:17%;max-width:34vw;padding:.55em .9em .6em;border-radius:1.1em 1.1em 1.1em .25em;pointer-events:none;opacity:0;transform:translateY(12px) scale(.92);transition:opacity .22s,transform .28s cubic-bezier(.2,1.4,.4,1);'
            + 'font:700 clamp(15px,2.1vw,34px)/1.22 "Chakra Petch","Segoe UI",sans-serif;color:#2a1410;background:linear-gradient(180deg,#fffaf2,#ffe9cf);border:.14em solid #ffb347;box-shadow:0 .3em 1em #000a,0 0 0 .08em #2a1410;text-wrap:balance';
          doc.body.appendChild(bubble);
        }
        bubble.textContent = line;
        if (practice) { const tag = doc.createElement('small'); tag.textContent = 'PRACTICE'; tag.style.cssText = 'display:block;margin-top:.3em;font:700 .42em/1 "Chakra Petch",sans-serif;letter-spacing:.14em;color:#a3122a'; bubble.appendChild(tag); }
        side = (side + 1) % 4; bubble.style.left = [9, 52, 24, 61][side] + '%';
        bubble.style.opacity = '1'; bubble.style.transform = 'none';
        if (bubbleOff) win.clearTimeout(bubbleOff);
        bubbleOff = win.setTimeout(() => { bubbleOff = 0; if (bubble) { bubble.style.opacity = '0'; bubble.style.transform = 'translateY(12px) scale(.92)'; } }, 4600);
      } catch (e) { /* no bubble: the show goes on */ }
    }
    return true;
  }

  // ================================================================ the desk half (vtuber.html)
  function bootDesk(win) {
    const doc = win.document, KEY = 'rv-show-director';
    const show31 = win.location.host === '127.0.0.1:8797';
    const $ = (id) => doc.getElementById(id), q = (s) => doc.querySelector(s), qa = (s) => Array.from(doc.querySelectorAll(s));
    const now = () => win.performance.now() / 1000;
    // v2 prefs: what is allowed (all ON by default) and the chatter spice (1 Mild · 2 Mild+ · 3 Spicy the default, owner's choice 2026-12-18). Avatars are not a preference: never switched.
    let pref = { on: true, energy: 'show', allow: {}, spice: 3 };
    try { const p = JSON.parse(win.localStorage.getItem(KEY) || 'null'); if (p && typeof p === 'object') pref = { on: p.on !== false, energy: ENERGY[p.energy] ? p.energy : 'show', allow: p.allow && typeof p.allow === 'object' ? p.allow : {}, spice: [1, 2, 3].includes(p.spice) ? p.spice : 3 }; } catch (e) { /* defaults */ }
    const keep = () => { try { win.localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) { /* this page only */ } };
    const allow0 = {}; for (const [id] of CATS) allow0[id] = pref.allow[id] !== false;
    const D = core({ seed: (Date.now() ^ 0x5eed) >>> 0, energy: pref.energy, on: pref.on, allowed: allow0, spice: pref.spice, lines: (win.RVMochiLines && win.RVMochiLines.LINES) || [] });
    // the line bank is its own file (js/host28/mochi-lines.js); the desk page does not list it, so the director fetches it once
    if (!win.RVMochiLines) { try { const sc = doc.createElement('script'); sc.src = 'js/host28/mochi-lines.js'; sc.onload = () => { if (win.RVMochiLines) D.setLines(win.RVMochiLines.LINES); }; (doc.head || doc.documentElement).appendChild(sc); } catch (e) { /* no chatter without the bank */ } }
    const vt = () => win.__vt || null;
    const lit = (el) => !!el && (el.classList.contains('on') || el.classList.contains('sel') || el.getAttribute('aria-pressed') === 'true');
    const usable = (el) => !!el && !el.disabled;
    const press = (el) => { if (!usable(el)) return false; el.click(); return true; };

    // ---- signals that arrive on the relay (our own socket, as the soundboard and the show card have)
    const R = { show: null, showAt: 0, audio: null, audioAt: 0, gifts: 0, combos: new Set(), people: new Map(), site: null, siteAt: 0, magic: false, magicAt: 0, sock: null };
    const readReview=reviewFlow();
    function hear(m) {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'v8-show' && m.s && typeof m.s === 'object') { R.show = m.s; R.showAt = Date.now(); }
      else if (m.t === 'mask-audio') { R.audio = musicFrame(m); R.audioAt = Date.now(); }
      else if (m.t === 'mask-event' && m.e) {
        const e = m.e;
        // a growing combo: a moment at its first gift and one at its finish, sized to all of it, never one for each step between
        if (e.type === 'gift' && e.combo && !e.combo.end) {
          if (R.combos.has(e.combo.id)) return;
          R.combos.add(e.combo.id); if (R.combos.size > 200) R.combos.delete(R.combos.values().next().value);
        }
        if (e.type === 'gift') { R.gifts++; try { D.gift(now(), { coins: e.coins, count: e.combo && e.combo.end ? e.combo.total : e.count, name: e.name, gift: e.gift }); } catch (x) { /* the gift's own effects still play */ } }   // v2: a real gift event from LIVE Link, once
        else if (e.type === 'audience') {
          if (e.reset) R.people.clear();
          if (Array.isArray(e.viewers)) { if (e.roster) R.people.clear(); for (const v of e.viewers) if (v && v.uid != null && v.visible !== false && v.linked !== false) R.people.set(String(v.uid), String(v.name || '')); }
        }
      }
    }
    let retry = 0;
    function connect() {
      retry = 0;
      try { R.sock = new win.WebSocket('ws://' + win.location.host + '/ws'); } catch (e) { R.sock = null; retry = win.setTimeout(connect, 2500); return; }
      R.sock.onmessage = (e) => { if (typeof e.data !== 'string') return; try { hear(JSON.parse(e.data)); } catch (x) { /* not ours */ } };
      R.sock.onclose = () => { R.sock = null; if (!retry) retry = win.setTimeout(connect, 2500); };
      R.sock.onerror = () => { try { R.sock && R.sock.close(); } catch (x) { /* closing */ } };
    }
    const tell = (o) => { if (!R.sock || R.sock.readyState !== 1) return false; try { R.sock.send(JSON.stringify(o)); return true; } catch (e) { return false; } };
    win.addEventListener('rv-site-monitor', (e) => {
      const incoming=e.detail || null;
      if(incoming?.draftScope && R.lastScope && R.lastScope!==incoming.draftScope || incoming?.streamLive===false) {
        R.show=null; R.showAt=0; R.audio=null; R.audioAt=0; R.people.clear();
      }
      if(incoming?.draftScope) R.lastScope=incoming.draftScope;
      R.site=incoming; R.siteAt=Date.now();
    });
    // ---- his own hands on the desk (trusted presses only: the director's own clicks are not his)
    let strip = null;
    doc.addEventListener('pointerdown', (e) => { if (!e.isTrusted) return; const b = e.target && e.target.closest && e.target.closest('button,select,input'); if (!b || (strip && strip.contains(b))) return; D.manual(now()); }, true);
    doc.addEventListener('keydown', (e) => { if (!e.isTrusted || e.repeat || e.ctrlKey || e.metaKey) return; const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; if (e.key.length === 1 || /^(Home|End|PageDown|PageUp|Escape|F\d+)$/.test(e.key)) D.manual(now()); }, true);
    // ---- the magic lane (window.RVMagic = { auto, sensitivity, fire, on }): step back while he is casting. Feature-detected.
    function hookMagic() {
      const mg = win.RVMagic; if (!mg || typeof mg.on !== 'function' || hookMagic.done) return; hookMagic.done = true;
      try { mg.on('gesture', () => D.gesture(now())); mg.on('effect-start', () => { R.magic = true; R.magicAt = Date.now(); }); mg.on('effect-end', () => { R.magic = false; D.gesture(now()); }); } catch (e) { /* no hooks in this build */ }
    }

    const isCam = () => { const v = vt(); return !!(v && v.settings && (v.settings.camMode === true || v.settings.faceCam === true)) || lit(q('#rdLive [data-do="face"]')); };
    const places = () => qa('#rdLive button[data-place]').filter((b) => usable(b) && !/^(green|black|transparent)$/.test(b.dataset.place));
    function heroFightReady(v,now) {
      const a=v?.st?.heroAck,age=now-v?.st?.heroAckAt, s=v?.settings;
      if(!show31||!s||s.mask||!s.v8?.on||v.KILL?.v8||!v.live?.on||typeof v.v8Fight!=='function'||
        !(age>=0&&age<3500)||!a?.on||!a.ready||a.character!==s.character||
        (a.hostModel&&a.hostModel!=='ready')||a.v8?.error||a.v8?.fight||
        (a.v8?.song&&!s.v8.fightSong))return false;
      const m=a.mochi;
      return !!(m&&m.n>=5&&!m.stale&&!m.error&&!m.busy&&!m.held&&!m.test);
    }
    function signals() {
      const v = vt(), t = now(), wall = Date.now(), set = (v && v.settings) || {};
      const mode = set.mask ? (isCam() ? 'cam' : 'mask') : 'hero';
      const portrait = !!(v && v.live && v.live.on);
      const s=R.show && wall>=R.showAt && wall-R.showAt<20000 ? R.show : null;
      const site=R.site && wall>=R.siteAt && wall-R.siteAt<12000 ? R.site : null;
      const review=readReview(s,site,wall);
      const {song,hype,grade,score,reveal}=review;
      const a=song?.playing && R.audio && wall>=R.audioAt && wall-R.audioAt<450 ? R.audio : null;
      const ack = v?.st && (set.mask ? v.st.maskAck : v.st.heroAck?.character===set.character?v.st.heroAck:null);
      const age=win.performance.now()-(set.mask?v?.st?.maskAckAt:v?.st?.heroAckAt);
      const fresh=age>=0&&age<3500;
      const onStage = ack && fresh && ack.mochi && Number.isFinite(ack.mochi.n) ? ack.mochi.n : null;
      const names = Array.from(R.people.values()), sample = names.length > 0 && names.every((n) => /^Sample guest \d+$/.test(n));
      const practice = !show31 || sample, crowd = onStage != null ? onStage : names.length;
      let tracking = false; try { tracking = !!(win.RVHostCheck && (win.RVHostCheck.canAnimate ? win.RVHostCheck.canAnimate() : win.RVHostCheck.tracking && win.RVHostCheck.tracking())); } catch (e) { tracking = false; }
      const puppet = !!(set.v8 && set.v8.on) && !(v && v.KILL && v.KILL.v8);
      let rollcall = false; try { rollcall = !!(v && v.rollcallAck && v.rollcallAck()); } catch (e) { rollcall = false; }
      const busy = !!(ack && fresh && ack.mochi && (ack.mochi.held || ack.mochi.busy));
      const magic = (R.magic && wall - R.magicAt < 8000) || busy;
      const caps = {};
      // v2: a moment that presses a deck control is possible exactly when that control is there and not greyed (its own safety check)
      for (const m of MOMENTS) { if (m.press) caps[m.id] = !!target(m, 0, true); else if (m.hold) caps[m.id] = !!(v && v.v8Down); else if (m.id === 'chatter') caps[m.id] = !!(R.sock && R.sock.readyState === 1); }
      Object.assign(caps, {
        world: mode !== 'cam' && places().some((b) => !lit(b)),
        lights: qa('#dkThemes button').some(usable), hype: qa('#dkThemes button').some(usable),
        strobe: false, drop: !!q('.sp-btn[data-id="drop"]'),
        viz: mode === 'mask' && qa('#rdLive button[data-viz]').some(usable), shuffle: usable($('dkShuffle')) && !lit($('dkShuffle')),
        pop: !!(R.sock && R.sock.readyState === 1), pile: !!(R.sock && R.sock.readyState === 1),
        goo: !!(v && v.v8Down), vote: usable($('dkVote')) && !lit($('dkVote')) && !lit($('dkVoteRand')), boss: mode==='hero'?heroFightReady(v,win.performance.now()):usable($('dkFight')) && !lit($('dkFight')),
        scoreHigh: true, scoreLow: usable($('dkMelt30')),
      });
      return { ...review, t, group: !!(set.mask && set.camMode && set.groupCam), started: (portrait && tracking) || !!(song && song.playing), portrait, mode, puppet, tracking, song, level: a ? a[6] : undefined, bass: a ? a[0] : undefined,
        hype, grade, score, reveal, crowd, crowdReal: show31 && !sample && crowd > 0, practice, rollcall, fight: mode==='hero'?!!(fresh&&ack?.v8?.fight):lit($('dkFight')), voting: lit($('dkVote')),
        gifts: R.gifts, speaking: !!(v && v.st && v.st.level > 0.14), magic, caps,
        watch: !!(win.RVWatchParty && typeof win.RVWatchParty.watching === 'function' && win.RVWatchParty.watching()) };
    }

    // ---- carrying a moment out: each line presses a control that is already on the deck or calls the window's own function
    const mine = { strobe: false, shuffle: false, viz: false, goo: false };
    // v2: the generic press. HARD RULE: never an avatar, host, mask-face or Face Cam control, whatever the catalogue says.
    const rot = {}, held = {}, holds = {}, worldsSeen = [];
    const avatarControl = (el) => { const d = el.dataset || {}; return !!(d.mask || d.legacy || d.char || d.host || d.cast || d.avatar || /^(cast-|face$)/.test(d.do || '') || (el.closest && el.closest('#dkChars,#dkFaces,[data-tray-body="hosts"],[data-tray-body="masks"]'))); };
    function target(m, r, peek) {
      const p = m.press; if (!p || AVATAR_LOCK.test(p.sel)) return null;
      let list = qa(p.sel).filter((b) => usable(b) && !avatarControl(b)); if (!list.length) return null;
      if (p.pick === 'other' || (p.pick === 'rotate' && p.toggle)) list = list.filter((b) => !lit(b));
      if (p.toggle && !p.pick && lit(list[0])) return null;                                 // he has it on himself: it is his
      if (!list.length) return null; if (peek) return list[0];
      if (p.pick === 'rotate') { rot[m.id] = ((rot[m.id] ?? Math.floor(r * list.length)) + 1) % list.length; return list[rot[m.id]]; }
      return p.pick === 'other' ? list[Math.floor(r * list.length) % list.length] : list[0];
    }
    const BYID = new Map(MOMENTS.map((m) => [m.id, m]));
    function carry(a) {
      const v = vt();
      try {
        if (a.do === 'press') {
          const m = BYID.get(a.arg && a.arg.id); if (!m || !m.press) return false;
          if (a.phase === 'stop') { const b = held[m.id]; delete held[m.id]; if (!b) return true; if (m.press.stopSel) return press(q(m.press.stopSel)); if (m.press.toggle && lit(b)) return press(b); return true; }
          const b = target(m, a.r || 0, false); if (!b) return false; b.click(); if (m.stop) held[m.id] = b; return true;
        }
        if (a.do === 'hold') {
          const name = a.arg && a.arg.name; if (!v || !v.v8Down || !/^(goo|fire|crack|eat|melt)$/.test(name || '')) return false;
          if (a.phase === 'stop') { if (holds[name]) { delete holds[name]; v.v8Up && v.v8Up(name); } return true; }
          v.v8Down(name); holds[name] = true; return true;
        }
        if (a.do === 'chatter') return a.phase === 'stop' ? true : tell({ t: 'rv-director', do: 'chatter', text: String(a.arg.text || '').slice(0, 120), practice: !!a.arg.practice, at: Date.now() });
        if (a.phase === 'stop') {
          if (a.do === 'strobe' && mine.strobe) { mine.strobe = false; if (lit($('dkStrobe'))) press($('dkStrobe')); }
          else if (a.do === 'shuffle' && mine.shuffle) { mine.shuffle = false; if (lit($('dkShuffle'))) press($('dkShuffle')); }
          else if (a.do === 'viz' && mine.viz) { mine.viz = false; press(q('#rdLive button[data-maskface]')); }
          else if (a.do === 'goo' && mine.goo) { mine.goo = false; v && v.v8Up && v.v8Up('goo'); }
          return true;
        }
        switch (a.do) {
          case 'world': {
            let list = places().filter((b) => !lit(b)); if (!list.length) return false;
            const fresh = list.filter((b) => !worldsSeen.includes(b.dataset.place)); if (fresh.length) list = fresh;      // v2: not one of the last worlds while another is left
            const want = a.arg && a.arg.prefer ? list.find((b) => b.dataset.place === a.arg.prefer) : null;
            const b = want && a.r < 0.7 ? want : list[Math.floor(a.r * list.length) % list.length];
            worldsSeen.push(b.dataset.place); while (worldsSeen.length > Math.max(1, Math.min(6, places().length - 2))) worldsSeen.shift();
            return v && v.byItself ? v.byItself(() => press(b)) : press(b);      // no pick of the host: never ends the Outro or Transform
          }
          case 'lights': { const b = q('#dkThemes button[data-theme="' + a.arg.theme + '"]'); return lit(b) ? true : press(b); }
          case 'strobe': if (lit($('dkStrobe'))) return true; mine.strobe = press($('dkStrobe')); return mine.strobe;
          case 'shuffle': if (lit($('dkShuffle'))) return true; mine.shuffle = press($('dkShuffle')); return mine.shuffle;
          case 'drop': return press(q('.sp-btn[data-id="drop"]'));
          case 'viz': { const list = qa('#rdLive button[data-viz]').filter(usable); if (!list.length) return false; mine.viz = press(list[Math.floor(a.r * list.length) % list.length]); return mine.viz; }
          case 'mochi': return tell({ t: 'rv-director', do: 'mochi', kind: a.arg.kind, at: Date.now() });
          case 'goo': if (!v || !v.v8Down) return false; v.v8Down('goo'); mine.goo = true; return true;
          case 'vote': return press($('dkVote'));
          case 'boss':
            if(v?.settings&&!v.settings.mask){
              if(!heroFightReady(v,win.performance.now()))return false;
              v.v8Fight();return true;
            }
            return lit($('dkFight')) ? true : press($('dkFight'));
          case 'melt': return press($('dkMelt30'));
        }
      } catch (e) { /* one press lost: the show goes on */ }
      return false;
    }

    // ---- the strip
    function mount(box) {
      strip = box; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Show Director');
      box.innerHTML = '<button type="button" class="dr-run" data-dr="run" aria-pressed="true" title="Cue lights, worlds and Mochi. You choose the song and grade.">'
        + '<svg viewBox="0 0 42 42" aria-hidden="true"><g stroke="currentColor" stroke-width="2" fill="none"><ellipse cx="21" cy="21" rx="19" ry="7.4"/><ellipse cx="21" cy="21" rx="19" ry="7.4" transform="rotate(60 21 21)"/><ellipse cx="21" cy="21" rx="19" ry="7.4" transform="rotate(-60 21 21)"/></g><circle cx="21" cy="21" r="5" fill="currentColor"/></svg>'
        + '<span><b data-dr="run-label">Pause</b><small data-dr="state">On</small></span></button>'
        + '<div class="dr-energy" role="group" aria-label="Director energy">' + LEVELS.map((id) => '<button type="button" data-dr-energy="' + id + '" aria-pressed="false" title="' + { chill: 'Chill: a moment about every minute and a half. No strobe, no DROP cue.', show: 'Show: something every 40 seconds or so, the big ones spaced out.', chaos: 'Chaos: busy. Boss fights and look shuffles may start by themselves.' }[id] + '">' + ENERGY[id].label + '</button>').join('') + '</div>'
        + '<div class="dr-live" role="status" aria-live="polite"><b data-dr="did"></b><span data-dr="next"></span><i class="dr-meter" aria-hidden="true"><u></u></i></div>'
        + '<button type="button" class="dr-skip" data-dr="skip" title="Skip this moment. The director also does it less for the rest of this session.">Skip this one</button>'
        + '<button type="button" class="dr-allowbtn" data-dr="allow" aria-expanded="false" aria-controls="rvDirectorAllow" title="What the director may do by itself. Your own buttons always work.">Allowed</button>'
        + '<div class="dr-allow" id="rvDirectorAllow" role="group" aria-label="What the director may do" hidden><b>What\'s allowed</b>'
        + CATS.map(([id, label]) => '<button type="button" role="switch" data-dr-cat="' + id + '" aria-checked="true"><i aria-hidden="true"></i><span>' + label + '</span></button>'
          + (id === 'chatter' ? '<div class="dr-spice" role="group" aria-label="Mochi chatter spice">' + [[1, 'Mild'], [2, 'Mild+'], [3, 'Spicy']].map(([n, l]) => '<button type="button" data-dr-spice="' + n + '" aria-pressed="false" title="' + ['Cute and silly lines only.', 'Adds cheeky roasts of the host and the show.', 'Adds the rudest roasts. The default. TikTok LIVE moderation applies: your call.'][n - 1] + '">' + l + '</button>').join('') + '</div>' : '')).join('')
        + '<p class="dr-lock"><i aria-hidden="true"></i>Avatars: never switched</p><p class="dr-note" data-dr="gag"></p></div>';
      const pop = box.querySelector('.dr-allow'), popBtn = box.querySelector('[data-dr="allow"]');
      const place = () => { const r = popBtn.getBoundingClientRect(); pop.style.right = Math.max(8, win.innerWidth - r.right) + 'px'; pop.style.bottom = Math.max(8, win.innerHeight - r.top + 8) + 'px'; };
      const shut = () => { if (!pop.hidden) { pop.hidden = true; popBtn.setAttribute('aria-expanded', 'false'); } };
      doc.addEventListener('pointerdown', (e) => { if (!pop.hidden && !box.contains(e.target)) shut(); }, true);
      doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
      win.addEventListener('resize', shut);
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.dr === 'run') choose({ run: !D.on });
        else if (b.dataset.drEnergy) choose({ energy: b.dataset.drEnergy });
        else if (b.dataset.dr === 'skip') { const r = D.notNow(now()); for (const a of r.actions) carry(a); }
        else if (b.dataset.dr === 'allow') { if (pop.hidden) { place(); pop.hidden = false; b.setAttribute('aria-expanded', 'true'); } else shut(); }
        else if (b.dataset.drCat) choose({ cat: b.dataset.drCat, on: !D.allowed[b.dataset.drCat] });
        else if (b.dataset.drSpice) choose({ spice: Number(b.dataset.drSpice) });
        paint();
      });
      paint();
    }
    const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
    function paint() {
      if (!strip) return;
      const l = D.line(now());
      strip.dataset.state = !l.on ? 'off' : !l.began ? 'wait' : 'run';
      strip.dataset.practice = String(l.practice && l.on);
      const run = strip.querySelector('[data-dr="run"]'); if (run.getAttribute('aria-pressed') !== String(l.on)) run.setAttribute('aria-pressed', String(l.on)); const tip = l.on ? 'Pause automatic cues. You control playback and verdicts.' : 'Start automatic lighting, worlds and crowd cues.';
      if (run.title !== tip) {run.title=tip; run.setAttribute('aria-label',l.on?'Automatic cues on, pause':'Automatic cues off, start');}
      put(strip.querySelector('[data-dr="run-label"]'), l.on ? 'Pause' : 'Start');
      put(strip.querySelector('[data-dr="state"]'), !l.on ? 'Auto off' : l.practice ? 'Practice' : 'Auto on');
      for (const b of strip.querySelectorAll('[data-dr-energy]')) { const on = b.dataset.drEnergy === l.energy; if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on)); }
      const preview=!!q('.rv31-preview');
      const phoneCheck=!preview&&$('rdLink')?.dataset.hardware==='yes';
      const sample=phoneCheck&&$('rvBoard3')?.dataset.practice==='yes';
      const cue=preview ? ['Offline preview','Live cues paused'] :
        sample ? ['Sample review','Silent · stays here'] :
        phoneCheck ? ['Hardware check','Try samples in Review'] : CUE_TEXT[l.section] || CUE_TEXT.opening;
      const tipBox=strip.querySelector('.dr-live');
      const small=!l.on ? 'Manual cues' : !preview && !phoneCheck && l.section==='song' && l.planned ? 'Next · ' + (BY.get(l.planned)?.label || 'Lighting') : cue[1];
      put(strip.querySelector('[data-dr="did"]'),cue[0]);
      put(strip.querySelector('[data-dr="next"]'),small);
      if(tipBox) {
        const hint=phoneCheck?cue.join(' · '):[l.did,l.next].filter(Boolean).join(' · ');
        if (tipBox.title!==hint) tipBox.title=hint;
        if (tipBox.dataset.section!==l.section) tipBox.dataset.section=l.section;
      }
      const bar = strip.querySelector('.dr-meter u'), w = Math.round(100 * Math.min(1, l.used / l.budget)) + '%'; if (bar.style.width !== w) bar.style.width = w;
      strip.querySelector('.dr-meter').title = 'Intensity this minute: ' + l.used + ' of ' + l.budget;
      const skip = strip.querySelector('[data-dr="skip"]'); skip.disabled = !l.on || !l.began;
      const pop = strip.querySelector('.dr-allow');
      if (pop && !pop.hidden) {
        for (const b of pop.querySelectorAll('[data-dr-cat]')) { const v = String(D.allowed[b.dataset.drCat] !== false); if (b.getAttribute('aria-checked') !== v) b.setAttribute('aria-checked', v); }
        for (const b of pop.querySelectorAll('[data-dr-spice]')) { const v = String(Number(b.dataset.drSpice) === D.spice); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); b.disabled = D.allowed.chatter === false; if (b.disabled) b.dataset.why = 'Turn Mochi chatter on first.'; else delete b.dataset.why; }
        const gag = q('#rdLive button[data-do="burst"]');
        put(pop.querySelector('[data-dr="gag"]'), 'Gifts: under 100 coins a flourish · 100+ a hype moment · 1,000+ a big moment.' + (gag ? ' The 20-gift costume gag is ' + (lit(gag) ? 'ON' : 'OFF') + ' for this host (Reactions → 20 gifts).' : ''));
      }
      const ab = strip.querySelector('[data-dr="allow"]'), offs = CATS.filter(([id]) => D.allowed[id] === false).length; put(ab, offs ? 'Allowed · ' + (CATS.length - offs) + ' of ' + CATS.length : 'What’s allowed');
    }

    /** the host's own choice, from the keys here or from "What is on my show" (my-show.js): switched, kept, and what runs is stopped */
    function choose(c) {
      if (typeof c.run === 'boolean') { pref.on = c.run; D.setOn(pref.on); if (!pref.on) for (const k of Object.keys(mine)) if (mine[k]) carry({ do: k, phase: 'stop' }); }
      if (ENERGY[c.energy]) { pref.energy = c.energy; D.setEnergy(pref.energy); }
      if (c.cat && c.cat in D.allowed) { D.setAllowed(c.cat, c.on === true); pref.allow[c.cat] = c.on === true; }
      if ([1, 2, 3].includes(c.spice)) { pref.spice = c.spice; D.setSpice(pref.spice); }
      keep();
      if (!pref.on) { for (const id of Object.keys(held)) carry({ do: 'press', phase: 'stop', arg: { id } }); for (const name of Object.keys(holds)) carry({ do: 'hold', phase: 'stop', arg: { name } }); }
      paint();
    }
    D.choose = choose;
    function step() {
      hookMagic();
      if (!strip) { const box = $('rvDirector'); if (box) mount(box); }
      if (!vt() || q('.rv31-preview')) { paint(); return; }
      let acts = []; try { acts = D.tick(signals()); } catch (e) { acts = []; }
      for (const a of acts) carry(a);
      paint();
    }
    connect();
    win.setInterval(step, 250);
    return D;
  }

  function boot(win) {
    if (!win || !win.document || !win.location) return;
    if (/\/avatar\.html$/.test(win.location.pathname)) { bootStage(win); return; }
    // the desk only: the same private pages the live desk mounts on
    if (!['127.0.0.1:18791', '127.0.0.1:8797'].includes(win.location.host) || !/^\?private29=[a-f0-9]{64}$/.test(win.location.search)) return;
    const start = () => { api.desk = bootDesk(win); };
    if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', start); else start();
  }
  const api = { core, reviewFlow, musicFrame, CUE_TEXT, boot, bootStage, bootDesk, ENERGY, LEVELS, MOMENTS, ACTIONS, COST, rng, desk: null, CATS, AVATAR_LOCK, GIFT_TIER, GIFT_Q_MAX, VAR, ARC, LOG_KEEP, SOUND_LIST };
  return api;
});
