// V9 SHOW BOARD SOUNDS (Dec 9): the avatar page's soundboard player. The VTuber window's board sends
// { t: 'v9-sfx', action: 'play', id, vol, n } or { t: 'v9-sfx', action: 'stop' } on the relay (js/v9-board.js); this page
// plays our own sounds (assets/sfx/<id>.mp3, the list in js/v9-board-logic.js) through its own WebAudio, the same way the
// countdown music and the boss music play here. This page is the browser source in OBS: what it plays goes to the PC's
// speakers and so into the stream's desktop audio. It never opens a microphone, never talks to OBS.
//
// Nothing runs (no AudioContext, no file) until the first sound is asked for. A file is fetched and decoded once, then
// kept. A missing file, a decode error or no WebAudio: silent, never an error on stream. At most MAX_VOICES at once
// (the oldest stops first); stop ends all of them at once (a 40 ms fade, no click).
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.VTBoardSfx = api;
    // the page: hear every message (after the Mask's page and the sign layer; they still get each message first)
    const Boot = root.VTBoot;
    if (Boot && root.VTBoardLogic) {
      const player = api.create({ logic: root.VTBoardLogic });
      root.VTBoardSfx.player = player;
      const prev = Boot.onAny;
      Boot.onAny = (m) => {
        if (prev) prev(m);
        if (m && m.t === 'v9-sfx') { try { player.handle(m); } catch (e) { /* silent on stream */ } }
      };
    }
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  /**
   * create(o): o.logic = VTBoardLogic; o.makeContext() -> an AudioContext (tests pass a fake); o.fetch(url) -> a
   * Response (tests pass a fake); o.base = where assets/ is ('' = this page's folder).
   * -> { handle(msg), play(id, vol), stop(), voices(), loaded(id), ctx() }
   */
  function create(o) {
    o = o || {};
    const L = o.logic;
    const mk = o.makeContext || (() => { const C = root && (root.AudioContext || root.webkitAudioContext); return C ? new C() : null; });
    const get = o.fetch || ((u) => root.fetch(u));
    const base = o.base || '';
    let ctx = null, dead = false, lastN = -1;
    const bufs = new Map();          // id -> AudioBuffer | Promise | null (null = it failed: never asked again this run)
    const live = [];                 // { src, gain, id, at }

    function context() {
      if (ctx || dead) return ctx;
      try { ctx = mk(); } catch (e) { ctx = null; }
      if (!ctx) dead = true;
      return ctx;
    }
    function wake() {
      try { if (ctx && ctx.state === 'suspended' && ctx.resume) { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); } } catch (e) { /* plays when it can */ }
    }
    function load(id) {
      if (bufs.has(id)) return bufs.get(id);
      const s = L.soundOf(id); if (!s) return null;
      const p = Promise.resolve()
        .then(() => get(base + s.file))
        .then((r) => { if (!r || (r.ok === false)) throw new Error('no file'); return r.arrayBuffer(); })
        .then((ab) => new Promise((res, rej) => {
          // both forms: the promise one (Chrome) and the callback one (older engines)
          let done = false;
          const ok = (b) => { if (!done) { done = true; res(b); } }, bad = (e) => { if (!done) { done = true; rej(e); } };
          try { const q = ctx.decodeAudioData(ab, ok, bad); if (q && q.then) q.then(ok, bad); } catch (e) { bad(e); }
        }))
        .then((b) => { bufs.set(id, b); return b; }, () => { bufs.set(id, null); return null; });
      bufs.set(id, p);
      return p;
    }
    function drop(v) { const i = live.indexOf(v); if (i >= 0) live.splice(i, 1); }
    function fadeOut(v, sec) {
      try {
        const t = ctx.currentTime;
        v.gain.gain.cancelScheduledValues(t);
        v.gain.gain.setValueAtTime(v.gain.gain.value, t);
        v.gain.gain.linearRampToValueAtTime(0, t + sec);
        v.src.stop(t + sec + 0.01);
      } catch (e) { try { v.src.stop(); } catch (e2) { /* gone */ } }
      drop(v);
    }
    function start(id, buf, vol) {
      if (!buf || !ctx) return false;
      while (live.length >= L.MAX_VOICES) fadeOut(live[0], 0.04);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const gain = ctx.createGain(); gain.gain.value = vol;
      src.connect(gain); gain.connect(ctx.destination);
      const v = { src, gain, id, at: ctx.currentTime };
      src.onended = () => drop(v);
      live.push(v);
      try { src.start(); } catch (e) { drop(v); return false; }
      return true;
    }
    /** play(id, vol 0..1) -> a promise of true (played) / false (silent: no WebAudio, no file) */
    function play(id, vol) {
      if (!context()) return Promise.resolve(false);
      wake();
      const b = load(id);
      if (!b) return Promise.resolve(false);
      if (b && typeof b.then !== 'function') return Promise.resolve(start(id, b, vol));
      return b.then((buf) => start(id, buf, vol));
    }
    function stop() { if (!ctx) return; for (const v of live.slice()) fadeOut(v, 0.04); }
    function handle(msg) {
      const m = L.cleanSfx(msg);
      if (!m) return null;
      if (m.action === 'stop') { stop(); return Promise.resolve(true); }
      // the same press seen twice (a relay replay) plays once
      if (m.n && m.n === lastN) return Promise.resolve(false);
      lastN = m.n || -1;
      return play(m.id, m.vol);
    }
    return { handle, play, stop, voices: () => live.length, loaded: (id) => { const b = bufs.get(id); return !!(b && typeof b.then !== 'function'); }, ctx: () => ctx };
  }
  return { create };
});
