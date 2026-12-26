// V9 BOSS MUSIC: his own song "Mortis Rex" (assets/v9/boss/mortis-rex.mp3, 2:09) under a boss fight when NO song is on air.
// The owner, Dec 3: "when we do a boss fight and there's no music there needs to be a toggle to turn on boss music ... I also
// want to be able to do boss battles while listening to music as well so this needs to be a toggle switch".
// The switch is settings.v8.bossMusic ("Boss music", default ON; js/logic.js), next to "Fights during music" (its own switch:
// a fight during his song is that one's business; this one only fills the silence). js/mask-page.js asks wants() every frame
// and on a timer, and tells the player:
//   VTBossMusic.wants({ on, mask, visible, status, music })  -> { want, why }   why: fight | song | no-link | no-fight | off | mask | hidden
//                      (no-link: "no song" is believed only from a FRESH word from LIVE Link, the director's songSrc 'link':
//                      while this plays the Mask's ear is fed nothing, so the ear alone could never hear his song start)
//                      (music: true while the page plays other music of its own, e.g. master's countdown song: it gives way as to his)
//   const p = VTBossMusic.create({ makeContext?, load?, url? })
//   p.set(want, why)   want: (loads the song the first time) fades in over 0.6 s from just after its lead-in silence;
//                      not wanted: fades out over 1 s and stops (the stop is scheduled on the sound card, so a hidden page
//                      whose timers sleep still stops). After his song made it give way, it comes back only once there has
//                      been no song for 2 s (a gap between two songs never brings it back for a moment).
//   p.step()           keeps the next loop parts scheduled (a fight longer than the song: bar-aligned equal-power loop)
//   p.audible()        true while any of it can still be heard (the page then feeds the Mask's ear nothing)
//   p.status()         { state: off | loading | missing | waiting | playing | fading | none, why, parts }
// Nothing runs (no file, no AudioContext) until a fight wants it. No WebAudio, a missing file, a decode error: silent, never
// an error out of here (a failed load is tried again by a fight 5 s or more later).
// The level: the file is -16.0 LUFS integrated (ffmpeg ebur128; true peak -4.6 dBFS); gain 0.72 puts it at ~-18.9 LUFS, where
// the countdown music sits (-14.4 LUFS at 0.6): under his voice. The fight's duck (FIGHT_DUCK, under a song) never applies:
// it never plays under a song.
// The loop (measured on the file: 74.00 BPM, the first bar line at 0.163 s): loopA = 68.271 s and loopB = 126.649 s are bar
// lines 18 bars apart, where the 4 s before each sound most alike (log-band spectra, cosine 0.58; their chroma 0.93). The
// first pass plays from 0.35 s (its 0.41 s of lead-in silence skipped) to loopB (2:06.6, just before its last decaying bar),
// then loopA .. loopB again and again, each seam a 0.12 s equal-power crossfade centred on the bar line.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTBossMusic = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (root) {
  'use strict';
  const SONG = Object.freeze({ url: 'assets/v9/boss/mortis-rex.mp3', length: 129.36, start: 0.35, bpm: 74, loopA: 68.271, loopB: 126.649, xf: 0.12, gain: 0.72, lufs: -16.0 });
  // fadeIn / fadeOut: the switch's fades; back: no song for this long before it comes back after giving way to one;
  // ahead: how far ahead loop parts are scheduled; lead: a part never starts sooner than this after now; retry: a failed load
  const T = Object.freeze({ fadeIn: 0.6, fadeOut: 1.0, back: 2.0, ahead: 30, lead: 0.03, retry: 5 });
  const HALF_PI = Math.PI / 2, CURVE_N = 64;
  const curve = (up) => { const c = new Float32Array(CURVE_N); for (let i = 0; i < CURVE_N; i++) { const u = i / (CURVE_N - 1); c[i] = up ? Math.sin(HALF_PI * u) : Math.cos(HALF_PI * u); } return c; };

  /** should it play? The director's status (js/v8-show.js status()): a fight in its intro or on, and no song on air, which it
   *  knows only from LIVE Link's own word, fresh (songSrc 'link': it sends at least every 5 s, the director trusts a word 15 s).
   *  Dec 24 evening rule (Ryan: "I have no song on ... it doesn't work"): no word from the desk means no song, unless a song was
   *  live when the desk went quiet (lost). A song that is on the desk but not playing (paused) does not silence it either. */
  function wants({ on, mask, visible, status, music, paused, lost } = {}) {
    if (on === false) return { want: false, why: 'off' };
    if (mask === false) return { want: false, why: 'mask' };
    if (visible === false) return { want: false, why: 'hidden' };
    const f = status && status.fight, phase = f ? f.phase : '';
    if (phase !== 'intro' && phase !== 'fight') return { want: false, why: 'no-fight' };
    if ((status.song && paused !== true) || music === true) return { want: false, why: 'song' };      // (music: other music this page plays itself, e.g. master's countdown song)
    if (status.songSrc !== 'link' && lost === true) return { want: false, why: 'no-link' };
    return { want: true, why: 'fight' };
  }

  /** the parts, relative to the start: { at, off, dur, fin, fout } (part 0 = the first pass; then the loop, again and again) */
  function plan(n, S = SONG) {
    const out = [{ at: 0, off: S.start, dur: S.loopB - S.start + S.xf / 2, fin: 0, fout: S.xf }];
    for (let k = 1; k < n; k++) { const a = out[k - 1]; out.push({ at: a.at + a.dur - S.xf, off: S.loopA - S.xf / 2, dur: S.loopB - S.loopA + S.xf, fin: S.xf, fout: S.xf }); }
    return out;
  }
  function partAt(k, S) { return k === 0 ? plan(1, S)[0] : { at: (S.loopB - S.start - S.xf / 2) + (k - 1) * (S.loopB - S.loopA), off: S.loopA - S.xf / 2, dur: S.loopB - S.loopA + S.xf, fin: S.xf, fout: S.xf }; }

  function create({ makeContext = null, load = null, url = SONG.url, song = SONG, wall = null } = {}) {
    const S = song;
    const mk = makeContext || (() => { const C = root.AudioContext || root.webkitAudioContext; return C ? new C() : null; });
    const get = load || (async (u) => { const r = await root.fetch(u); if (!r.ok) throw new Error('boss music: ' + r.status); return r.arrayBuffer(); });
    // wall: seconds by the page's own clock (review M1: a sound card kept asleep has a clock stuck at 0; a failed load is still tried again)
    const wallNow = wall || (() => (root.performance && root.performance.now ? root.performance.now() : Date.now()) / 1000);
    const P = { ctx: undefined, buf: null, loading: false, failAt: -1e9, failWall: -1e9, missing: false, want: false, why: 'no-fight', song: false, since: null, sessions: [] };
    const now = () => (P.ctx ? P.ctx.currentTime : 0);
    function context() {
      if (P.ctx === undefined) { try { P.ctx = mk() || null; } catch (e) { P.ctx = null; } }
      return P.ctx;
    }
    function wake() {
      if(P.ctx && P.ctx.state==='suspended' && typeof P.ctx.resume==='function') {
        try { Promise.resolve(P.ctx.resume()).catch(()=>{}); } catch (e) { /* report blocked below */ }
      }
    }
    function fetchSong() {
      const ctx = context(); if (!ctx || P.buf || P.loading || Math.max(now() - P.failAt, wallNow() - P.failWall) < T.retry) return;
      P.loading = true;
      Promise.resolve().then(() => get(url)).then((ab) => ctx.decodeAudioData(ab)).then((b) => { P.buf = b; P.missing = false; P.loading = false; tick(); })
        .catch(() => { P.loading = false; P.missing = true; P.failAt = now(); P.failWall = wallNow(); });
    }
    const live = () => P.sessions.filter((x) => x.stopAt === null);
    /** one playing of the song: its own gain (the fades) and its parts, scheduled ahead */
    function start() {
      const ctx = P.ctx, t0 = ctx.currentTime + T.lead;
      try { if (ctx.state === 'suspended' && ctx.resume) { const r = ctx.resume(); if (r && typeof r.catch === 'function') r.catch(() => { /* it plays when it can */ }); } } catch (e) { /* it plays when it can */ }
      const g = ctx.createGain(); g.connect(ctx.destination);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(S.gain, t0 + T.fadeIn);
      const ses = { t0, g, parts: [], next: 0, stopAt: null };
      P.sessions.push(ses); schedule(ses);
    }
    function schedule(ses) {
      const ctx = P.ctx;
      while (ses.stopAt === null) {
        const p = partAt(ses.next, S), at = ses.t0 + p.at;
        if (at > ctx.currentTime + T.ahead) break;
        const pg = ctx.createGain(), src = ctx.createBufferSource();
        src.buffer = P.buf; src.connect(pg); pg.connect(ses.g);
        if (p.fin > 0) pg.gain.setValueCurveAtTime(curve(true), at, p.fin);
        if (p.fout > 0) pg.gain.setValueCurveAtTime(curve(false), at + p.dur - p.fout, p.fout);
        src.start(at, p.off, p.dur);
        ses.parts.push({ src, pg, at, end: at + p.dur }); ses.next++;
      }
    }
    /** the session's own level at time t (its fade-in, then held) */
    const levelAt = (ses, t) => (t <= ses.t0 ? 0 : t >= ses.t0 + T.fadeIn ? S.gain : S.gain * (t - ses.t0) / T.fadeIn);
    function fadeOut(ses, sec) {
      const t = P.ctx.currentTime, v = levelAt(ses, t), end = t + sec;
      try { ses.g.gain.cancelScheduledValues(t); ses.g.gain.setValueAtTime(v, t); ses.g.gain.linearRampToValueAtTime(0, end); } catch (e) { /* stopped below anyway */ }
      ses.stopAt = end + 0.02;
      for (const p of ses.parts) { try { p.src.stop(Math.max(ses.stopAt, p.at)); } catch (e) { /* already stopped */ } }
    }
    function tick() {
      const ctx = P.ctx; if (!ctx) return;
      const t = ctx.currentTime;
      P.sessions = P.sessions.filter((x) => x.stopAt === null || t < x.stopAt);      // (faded out and stopped: gone)
      const playing = live();
      if (P.want && P.buf && !playing.length && (P.since === null || t - P.since >= T.back)) { P.since = null; P.song = false; start(); }
      else if (!P.want) for (const s of playing) fadeOut(s, T.fadeOut);
      const on = live(); for (const s of on) schedule(s);
      root.RVPictureSound?.music(on.length > 0);      // (the picture is muted: LIVE Link's main window plays the song; asked again on every tick)
    }
    return {
      set(want, why) {
        const w = !!want; P.why = String(why || (w ? 'fight' : 'no-fight'));
        if (!w && P.why === 'song') { P.song = true; P.since = null; }
        else if (!w) { P.song = false; P.since = null; }
        else if (P.song && P.since === null) P.since = now();
        P.want = w;
        if (w) { if (!context()) return; fetchSong(); }
        tick();
      },
      retry() {
        // Retry a blocked or failed start without layering a second copy.
        if(!P.want)return false;
        if(P.ctx===null || P.ctx?.state==='closed'){P.ctx=undefined;P.sessions=[];}
        if(!context())return false;
        P.failAt=P.failWall=-1e9;
        wake(); fetchSong(); tick(); return true;
      },
      step() { tick(); },
      audible() { if (!P.ctx || (P.ctx.state && P.ctx.state !== 'running')) return false; const t = P.ctx.currentTime;      // (asleep or closed: nothing is heard, the ear is fed; review M1)
        return P.sessions.some((x) => x.stopAt === null || t < x.stopAt); },
      status() {
        const t = now(), on = live().length > 0, fading = P.sessions.some((x) => x.stopAt !== null && t < x.stopAt);
        const state = P.ctx === null ? 'none' : on ? 'playing' : fading ? 'fading' : P.loading ? 'loading' : P.missing ? 'missing' : P.want && P.buf ? 'waiting' : 'off';
        return { state, blocked: P.want && !!P.ctx && ['suspended','closed','interrupted'].includes(P.ctx.state), why: P.why, parts: P.sessions.reduce((n, x) => n + x.parts.length, 0) };
      },
      /** the page is going away: silent now */
      stopNow() { if (!P.ctx) return; P.want = false; for (const s of live()) fadeOut(s, 0.05); root.RVPictureSound?.music(false); },
    };
  }
  return { SONG, T, wants, plan, create };
});
