// A practice song on the audience picture. Practice (--hardware) only.
// While a made-up song is live on the desk, this sends the picture what a real song sends: the show state that drives the
// hype bar (`v8-show`) and the sound level that moves the background, the Mochis and the spells (`mask-audio`).
// The level goes through sound.js, the same follower as OBS's own meter. It makes no request, writes no file and tells
// LIVE Link nothing: `broadcast` reaches only the pages of this run. When the desk goes quiet the song leaves by itself.
'use strict';
const Wire = require('./js/mask-wire.js');
const { createSound } = require('./sound.js');
const { find } = require('./js/v9/practice-songs.js');
const Music = require('./js/host28/practice-sound.js');

const LENGTH = Music.LENGTH, STEP = 50, STATE_EVERY = 1000, QUIET = 2500, RATE = 8000, INPUT = 'practice song';
// Pretend taps: every rank of the hype bar is seen once in thirty seconds.
const tapsAt = (t) => Math.round(20 * t + 8.4 * t * t);
const STEPS = [300, 900, 1800, 3600, 8000];               // js/v9/song-art.js tier()
function tier(taps) {
  const rank = taps > 0 ? 1 + STEPS.filter((n) => taps >= n).length : 0;
  return { rank, mythic: rank === 6 ? Math.max(0, Math.floor(taps / 8000) - 1) : 0 };
}
const made = new Map(), asked = new Set();
/** [magnitude, peak] of every 50 ms of the made-up song, as OBS would report them. Worked out in small pieces, so the
 *  app never stops for it; until it is ready there is no level. */
function levels(id) {
  if (made.has(id) || asked.has(id)) return made.get(id);
  asked.add(id);
  Music.slowly(Number(id.slice(1)), RATE, (x) => {
    const n = RATE * STEP / 1000, out = [];
    for (let a = 0; a < x.length; a += n) {
      let sum = 0, peak = 0;
      for (let i = a; i < a + n && i < x.length; i++) { sum += x[i] * x[i]; peak = Math.max(peak, Math.abs(x[i])); }
      out.push([Math.sqrt(sum / n), peak]);
    }
    if (made.size > 2) made.delete(made.keys().next().value);
    made.set(id, out); asked.delete(id);
  });
  return made.get(id);
}

/** allowed(): this run may show a practice song now. music(): the picture is on and listens to music. */
function createPracticeSong({ allowed, music, broadcast, now = Date.now, every = setInterval, stop = clearInterval }) {
  let song = null, timer = null, serial = 0, plays = 0;
  const meter = createSound({ metersOnly: true, onAudio: (m) => { if (song?.playing && music()) broadcast(m); } });
  const position = (t) => song.playing ? Math.min(LENGTH, song.pos + Math.max(0, t - song.at) / 1000) : song.pos;
  const send = (show, t) => { const s = Wire.cleanShow({ v: 2, type: 'show', at: t, ...show }); if (s) broadcast({ t: 'v8-show', s, rx: t }); };
  function listen(on) {
    meter.want(on);
    if (on) meter.meterInputs([INPUT]);
  }
  function state(t) {
    const at = position(t);
    song.taps = Math.max(song.taps, tapsAt(at)); song.sentAt = t;
    send({ onAir: true, song: { id: 'practice-' + song.id, title: song.title, artist: song.artist, playback: { playing: song.playing, at: t, progress: at / LENGTH } },
      context: { state: 'ready', serial, checkedAt: t, playState: 'open', playSerial: plays }, hype: { taps: song.taps, ...tier(song.taps) } }, t);
  }
  function end() {
    if (!song) return;
    song = null; stop(timer); timer = null; listen(false);
    const t = now(); serial++;
    send({ onAir: false, song: null, context: { state: 'ready', serial, checkedAt: t, playState: 'none', playSerial: 0 }, hype: {} }, t);
  }
  function tick() {
    if (!song) return;
    const t = now();
    if (!allowed() || t - song.heardAt > QUIET || t < song.heardAt - 1500) { end(); return; }
    if (song.playing && position(t) >= LENGTH) { song.pos = LENGTH; song.playing = false; listen(false); state(t); return; }
    if (song.playing && music()) {
      const all = levels(song.id), [mag, peak] = all ? all[Math.min(LENGTH * 1000 / STEP - 1, Math.floor(position(t) * 1000 / STEP))] : [0, 0];
      if (all) meter.meters({ inputs: [{ inputName: INPUT, inputLevelsMul: [[mag, peak, peak]] }] });
    }
    if (t - song.sentAt >= STATE_EVERY) state(t);
  }
  return {
    /** one message of the desk: { on, song: 's0'..'s8', pos, playing, at } */
    take(msg) {
      if (msg?.on !== true || !allowed()) { end(); return false; }
      const t = now(), what = find(msg.song);
      if (!what || !Number.isFinite(msg.pos) || msg.pos < 0 || msg.pos > LENGTH || typeof msg.playing !== 'boolean' ||
          !Number.isSafeInteger(msg.at) || Math.abs(t - msg.at) > 1500) return false;
      const fresh = song?.id !== what.id, again = !fresh && msg.playing && !song.playing && msg.pos < 1 && position(t) > 1;
      const was = fresh || again ? null : { playing: song.playing, pos: position(t) };
      if (fresh) serial++;
      if (fresh || again) { plays++; song = { ...what, taps: 0, sentAt: 0 }; levels(what.id); }
      Object.assign(song, { pos: msg.pos, playing: msg.playing, at: t, heardAt: t });
      listen(song.playing);
      if (!timer) { timer = every(tick, STEP); timer?.unref?.(); }
      if (!was || was.playing !== song.playing || Math.abs(was.pos - song.pos) > 1) state(t);
      return true;
    },
    playing: () => !!song?.playing,
    end,
  };
}
module.exports = { createPracticeSong, tapsAt, tier, LENGTH, QUIET };
