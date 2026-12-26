// DEC 9 VOTES: the question pool. Pure data + a picker (UMD, no DOM, no clock, no network).
//   const P = VTVotePool;
//   P.draw('verdict', rnd)          -> a fresh question of that kind (never one of the last few of that kind)
//   P.ROTATION                      -> the families the "random vote" switch draws from (js/v8-show.js expands a family into a real vote)
//   P.genreGuess(genre, rnd)        -> a trivia vote when the song's genre is known, else null
// Tone: a music show on TikTok LIVE at night. Short (a phone reads it in a second), playful, never mean to an artist,
// never asks for gifts / coins / follows. Every question fits the card: question <= 44 characters, answers <= 22.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTVotePool = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const yes = (label = 'Yes') => ({ label, words: ['yes', 'y', 'yeah', 'yep'] });
  const no = (label = 'No') => ({ label, words: ['no', 'n', 'nah', 'nope'] });

  // ---- Rate this song (1-10 live while it plays; a big average at the end)
  const RATE = [
    'Rate this song 1-10', 'Score it! Type 1 to 10', 'Out of 10, how hard does this go?', 'Judges, your scores: 1-10',
    'How many points? 1 to 10', 'Rate the vibe 1-10', 'Type your score: 1-10', 'Be honest: 1 to 10?',
    'Rate this beat 1-10', 'How hard is this hitting? 1-10', 'Score the chorus 1-10', 'Rate the vocals 1-10',
    'Rate the drop 1-10', 'Replay value? 1 to 10', 'Main-character energy? 1-10', 'Headphones test: score it 1-10',
    'Would you add it? Rate 1-10', 'Rate the production 1-10', 'Rate the energy 1-10', 'Night-drive rating: 1-10',
    'How loud would you play it? 1-10', 'Rate the hook 1-10', 'Gym playlist worthy? Score 1-10', 'Crowd score! 1 to 10',
  ].map((question, i) => ({ id: 'rate-' + i, kind: 'rate', question, seconds: 45 }));

  // ---- Hit or Miss / Fire or Trash (two answers; options[0] is the good one: the reveal plays it big)
  const V = (question, a, aw, b, bw) => ({ question, options: [{ label: a, words: aw }, { label: b, words: bw }] });
  const VERDICT = [
    V('Hit or Miss?', 'HIT', ['hit'], 'MISS', ['miss']),
    V('Fire or Trash?', 'FIRE', ['fire', '\u{1F525}'], 'TRASH', ['trash', '\u{1F5D1}']),
    V('Banger or Skip?', 'BANGER', ['banger'], 'SKIP', ['skip']),
    V('Replay or Next?', 'REPLAY', ['replay', 'again'], 'NEXT', ['next']),
    V('Playlist it or pass?', 'PLAYLIST', ['playlist', 'add'], 'PASS', ['pass']),
    V('Radio ready?', 'RADIO READY', ['ready', 'yes'], 'NOT YET', ['not yet', 'no']),
    V('Cook or Cooked?', 'COOKING', ['cook', 'cooking'], 'COOKED', ['cooked']),
    V('Certified or Uncertain?', 'CERTIFIED', ['certified', 'cert'], 'UNSURE', ['unsure', 'uncertain']),
    V('Slaps or Snooze?', 'SLAPS', ['slaps', 'slap'], 'SNOOZE', ['snooze']),
    V('Viral or Vault?', 'VIRAL', ['viral'], 'VAULT', ['vault']),
    V('Main stage or side stage?', 'MAIN STAGE', ['main'], 'SIDE STAGE', ['side']),
    V('Chart it or park it?', 'CHART IT', ['chart'], 'PARK IT', ['park']),
    V('Goosebumps or nah?', 'GOOSEBUMPS', ['goosebumps', 'yes'], 'NAH', ['nah', 'no']),
    V('Heat or Lukewarm?', 'HEAT', ['heat', 'hot'], 'LUKEWARM', ['lukewarm', 'warm']),
    V('On repeat or one and done?', 'ON REPEAT', ['repeat'], 'ONE AND DONE', ['done']),
    V('Headliner or opener?', 'HEADLINER', ['headliner', 'head'], 'OPENER', ['opener', 'open']),
    V('Platinum or practice?', 'PLATINUM', ['platinum', 'plat'], 'PRACTICE', ['practice']),
    V('Crowd jumps or crowd sits?', 'JUMPS', ['jump', 'jumps'], 'SITS', ['sit', 'sits']),
    V('Volume up or volume down?', 'VOLUME UP', ['up'], 'VOLUME DOWN', ['down']),
    V('Ship it or studio it?', 'SHIP IT', ['ship'], 'BACK TO STUDIO', ['studio']),
    V('Is this a hit?', 'HIT', ['hit', 'yes'], 'NOT YET', ['not yet', 'no']),
    V('Fire or Mid?', 'FIRE', ['fire', '\u{1F525}'], 'MID', ['mid']),
    V('Summer anthem or winter mood?', 'SUMMER', ['summer'], 'WINTER', ['winter']),
    V('Dance floor or deep thoughts?', 'DANCE', ['dance'], 'DEEP', ['deep', 'think']),
  ].map((d, i) => Object.assign({ id: 'verdict-' + i, kind: 'verdict', seconds: 30 }, d));

  // ---- Pick: the world / the look / the next hand power (the answers come from what this show has: js/v8-show.js)
  const PICK = {
    world: ['Pick the next world!', 'Where do we go next?', 'Chat, choose the world', 'New world! Which one?', 'Send him somewhere new', 'Which world fits this song?', 'Teleport time: pick one', 'Change the scenery?'],
    look: ['Pick his next look!', 'What should he wear?', 'Chat picks the look', 'Which mask next?', 'Glow-up time: pick one', 'Which look fits this song?', 'Switch his style?', 'Dress him up, chat'],
    power: ['Pick the next hand power!', 'Which power does he use?', 'Chat picks the power', 'Power up! Which one?', 'What do his hands do next?', 'Choose his next move', 'Next special attack?', 'Loadout time: pick one'],
  };

  // ---- Predictions (no answer yet: chat calls it, the host settles it later with one button; who called it gets a shout-out)
  const P = (question, options, extra) => Object.assign({ question, options }, extra || {});
  const PREDICT = [
    P('Will this song drop hard?', [yes('IT DROPS'), no('NO DROP')], { needsSong: true }),
    P('Will the host give it 8+?', [yes('8 OR MORE'), no('UNDER 8')], { needsSong: true }),
    P('Does the chorus come back?', [yes('IT COMES BACK'), no('ONE AND DONE')], { needsSong: true }),
    P('Key change before the end?', [yes('KEY CHANGE'), no('NO CHANGE')], { needsSong: true }),
    P('Will there be a guitar solo?', [yes('SOLO'), no('NO SOLO')], { needsSong: true }),
    P('Does it end with a fade-out?', [yes('FADE OUT'), no('HARD STOP')], { needsSong: true }),
    P('Beat switch coming?', [yes('BEAT SWITCH'), no('SAME BEAT')], { needsSong: true }),
    P('Will the host replay it?', [yes('REPLAY'), no('NEXT SONG')], { needsSong: true }),
    P('Longer than 3 minutes?', [yes('OVER 3:00'), no('UNDER 3:00')], { needsSong: true }),
    P('Is there a rap verse?', [yes('RAP VERSE'), no('NO RAP')], { needsSong: true }),
    P('Will the host dance?', [yes('HE DANCES'), no('STAYS COOL')], { needsSong: true }),
    P('Does the bass get louder?', [yes('BASS UP'), no('SAME BASS')], { needsSong: true }),
    P('Will chat rate it 7+?', [yes('7 OR MORE'), no('UNDER 7')], { needsSong: true }),
    P('Does it go quiet before the end?', [yes('BREAKDOWN'), no('FULL SPEED')], { needsSong: true }),
    P('Fire or Mid: the host\'s verdict?', [{ label: 'FIRE', words: ['fire'] }, { label: 'MID', words: ['mid'] }], { needsSong: true }),
    P('What genre is this?', [{ label: 'HIP HOP', words: ['hip hop', 'rap'] }, { label: 'POP', words: ['pop'] }, { label: 'EDM', words: ['edm', 'electronic'] }, { label: 'ROCK', words: ['rock'] }], { needsSong: true }),
    P('Slow song or fast song next?', [{ label: 'SLOW', words: ['slow'] }, { label: 'FAST', words: ['fast'] }]),
    P('Will the next song be a banger?', [yes('BANGER'), no('CHILL ONE')]),
    P('More or fewer than 10 songs tonight?', [{ label: '10 OR MORE', words: ['more'] }, { label: 'UNDER 10', words: ['fewer', 'less'] }]),
    P('Boss fight tonight?', [yes('BOSS FIGHT'), no('PEACEFUL')]),
    P('Will the Mask eat the next album?', [yes('NOM'), no('SPARED')]),
    P('Hype bar hits LEGENDARY tonight?', [yes('LEGENDARY'), no('NOT TONIGHT')]),
    P('Next song: same artist again?', [yes('SAME ARTIST'), no('NEW ARTIST')]),
    P('Love song next?', [yes('LOVE SONG'), no('NOT A LOVE SONG')]),
  ].map((d, i) => Object.assign({ id: 'predict-' + i, kind: 'predict', seconds: 30 }, d));

  // ---- Music trivia (answer = 0-based index of the right one; winners get an on-screen shout-out)
  const T = (question, options, answer) => ({ question, options: options.map((label) => ({ label })), answer });
  const TRIVIA = [
    T('How many strings on a standard guitar?', ['4', '6', '8'], 1),
    T('How many keys on a standard piano?', ['76', '88', '96'], 1),
    T('BPM stands for...', ['Beats per minute', 'Bass per mix', 'Bars per measure'], 0),
    T('Hip hop was born in which decade?', ['1960s', '1970s', '1990s'], 1),
    T('A standard bass guitar has how many strings?', ['4', '6', '7'], 0),
    T('How many lines on a music staff?', ['4', '5', '6'], 1),
    T('Which note comes after A?', ['B', 'G', 'H'], 0),
    T('Notes in a major scale (one octave)?', ['5', '7', '12'], 1),
    T('How many semitones in an octave?', ['8', '10', '12'], 2),
    T('"A cappella" means...', ['Voices only', 'Very loud', 'Very fast'], 0),
    T('"Forte" means play it...', ['Loud', 'Soft', 'Slow'], 0),
    T('Which tempo is the fastest?', ['Largo', 'Andante', 'Presto'], 2),
    T('"Crescendo" means...', ['Getting louder', 'Getting slower', 'Stop'], 0),
    T('Beats in one bar of 4/4?', ['3', '4', '8'], 1),
    T('A waltz is usually in...', ['3/4', '4/4', '7/8'], 0),
    T('Michael Jackson\'s best-selling album?', ['Thriller', 'Bad', 'Off the Wall'], 0),
    T('Who is the "King of Rock and Roll"?', ['Elvis Presley', 'Chuck Berry', 'Little Richard'], 0),
    T('The Beatles came from...', ['Liverpool', 'London', 'Manchester'], 0),
    T('Queen\'s lead singer?', ['Freddie Mercury', 'Mick Jagger', 'Robert Plant'], 0),
    T('"Bohemian Rhapsody" is by...', ['Queen', 'ABBA', 'The Who'], 0),
    T('Ziggy Stardust was a persona of...', ['David Bowie', 'Elton John', 'Prince'], 0),
    T('Eminem\'s alter ego?', ['Slim Shady', 'Ziggy Stardust', 'Sasha Fierce'], 0),
    T('Beyonce\'s alter ego?', ['Sasha Fierce', 'Slim Shady', 'Ziggy Stardust'], 0),
    T('"Get Lucky" is on which Daft Punk album?', ['Random Access Memories', 'Discovery', 'Homework'], 0),
    T('Reggae comes from...', ['Jamaica', 'Brazil', 'Ireland'], 0),
    T('K-pop comes from...', ['South Korea', 'Japan', 'Thailand'], 0),
    T('Grunge broke out of which city?', ['Seattle', 'Miami', 'Detroit'], 0),
    T('Techno was born in which US city?', ['Detroit', 'Nashville', 'Seattle'], 0),
    T('House music grew up in...', ['Chicago', 'Paris', 'Los Angeles'], 0),
    T('Jazz was born in...', ['New Orleans', 'Boston', 'Denver'], 0),
    T('Nashville is "Music City" for...', ['Country', 'Punk', 'Techno'], 0),
    T('The TR-808 is a famous...', ['Drum machine', 'Guitar amp', 'Microphone'], 0),
    T('Auto-Tune mainly changes a voice\'s...', ['Pitch', 'Volume', 'Speed'], 0),
    T('A song\'s "hook" is...', ['The catchy part', 'The intro', 'The fade-out'], 0),
    T('A DJ scratches records on a...', ['Turntable', 'Synth', 'Drum pad'], 0),
    T('A "sample" in hip hop is...', ['A piece of a record', 'A free song', 'A backing singer'], 0),
    T('MIDI mostly sends...', ['Note data', 'Audio files', 'Lyrics'], 0),
    T('Which is a woodwind?', ['Saxophone', 'Trumpet', 'Trombone'], 0),
    T('Violin, viola, cello: lowest?', ['Violin', 'Viola', 'Cello'], 2),
    T('How many players in a quartet?', ['3', '4', '5'], 1),
    T('Who sang "Purple Rain"?', ['Prince', 'David Bowie', 'Madonna'], 0),
    T('Who is the "Queen of Pop"?', ['Madonna', 'Adele', 'Cher'], 0),
  ].map((d, i) => Object.assign({ id: 'trivia-' + i, kind: 'trivia', seconds: 25 }, d));

  const GENRES = ['Hip Hop', 'Pop', 'EDM', 'Rock', 'R&B', 'Country', 'Metal', 'Reggaeton', 'House', 'Trap', 'Lo-fi', 'Phonk', 'Drum & Bass', 'Afrobeats', 'Indie', 'Jazz', 'Punk', 'Dubstep'];
  /** genre guess as TRIVIA when the song on air has a known genre: the real one + two others, shuffled; else null */
  function genreGuess(genre, rnd = Math.random) {
    const g = String(genre || '').trim(); if (!g || g.length > 22) return null;
    const lower = g.toLowerCase(), others = GENRES.filter((x) => x.toLowerCase() !== lower);
    const pick = [];
    while (pick.length < 2 && others.length) pick.push(others.splice(Math.floor(rnd() * others.length), 1)[0]);
    const opts = [g, ...pick];
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    return { id: 'genre', kind: 'trivia', question: 'Genre guess! What is this?', options: opts.map((label) => ({ label })), answer: opts.indexOf(g), seconds: 25, needsSong: true };
  }

  const BY_KIND = { rate: RATE, verdict: VERDICT, predict: PREDICT, trivia: TRIVIA };
  const used = new Map();       // kind -> ids drawn lately (so a pool never repeats until most of it has run)
  /** a fresh question of a kind: never one of the last ~2/3 of that pool drawn; `filter(def)` (e.g. needsSong) narrows it */
  function draw(kind, rnd = Math.random, filter = null) {
    const list = (BY_KIND[kind] || []).filter((d) => !filter || filter(d));
    if (!list.length) return null;
    const keep = Math.max(1, Math.floor(list.length * 2 / 3));
    const last = used.get(kind) || [];
    let pool = list.filter((d) => !last.includes(d.id)); if (!pool.length) pool = list;
    const pick = pool[Math.floor(rnd() * pool.length)];
    last.push(pick.id); while (last.length > keep) last.shift(); used.set(kind, last);
    return JSON.parse(JSON.stringify(pick));
  }
  /** a pick question for a family ('world' | 'look' | 'power') */
  function pickQuestion(what, rnd = Math.random) { const l = PICK[what] || []; return l.length ? l[Math.floor(rnd() * l.length)] : null; }

  /** the families the "random vote" switch draws from (js/v8-show.js expands them): `every` = s between two of the same,
   *  needsSong = only while a song is on air. Song-next runs at most once every 15 minutes in the rotation (owner, Dec 9). */
  const ROTATION = Object.freeze([
    { id: 'song-next', family: 'song-next', every: 900 },
    { id: 'rate', family: 'rate', needsSong: true, every: 240 },
    { id: 'verdict', family: 'verdict', needsSong: true, every: 180 },
    { id: 'pick-world', family: 'pick', what: 'world', every: 300 },
    { id: 'pick-look', family: 'pick', what: 'look', every: 300 },
    { id: 'pick-power', family: 'pick', what: 'power', every: 240 },
    { id: 'predict', family: 'predict', every: 240 },
    { id: 'trivia', family: 'trivia', every: 180 },
  ]);
  /** the types a board button may start (startVote(type)): the families above, plus the old show votes by id */
  const TYPES = Object.freeze(['random', 'song-next', 'rate', 'verdict', 'pick-world', 'pick-look', 'pick-power', 'predict', 'trivia', 'genre']);

  return { RATE, VERDICT, PICK, PREDICT, TRIVIA, GENRES, ROTATION, TYPES, draw, pickQuestion, genreGuess, _reset() { used.clear(); } };
});
