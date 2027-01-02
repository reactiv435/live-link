// THE KNOWN SONG (Dec 24 evening, items 72, 86, 88). The desk already tells the picture which song is on, where it is and
// how its whole shape looks ('rv-wave', js/v9/stage-wave.js; 'v8-show' as the second witness). A world must never go dead
// because the sound meter is quiet, muted, or held back while a Mochi squeaks. This file turns that knowledge into the
// same numbers the meter gives: level, bass, mid, high, beat, kick, section.
//   practice songs: the notes are ours, so the beat and the sections are exact (js/host28/practice-sound.js)
//   real songs:     the loudness and the sections come from the song's own peaks; the beat only from what was HEARD of
//                   this very song (learn()). Without that there is a swell and no invented beat.
// Nothing is drawn, played, fetched or stored here.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else { root.RVSongDrive = api.page = api.create(); Object.assign(root.RVSongDrive, { create: api.create, sectionOf: api.sectionOf }); try { api.boot(root, root.RVSongDrive); } catch (e) { /* the meter alone */ } }
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const BPM = [112, 92, 126, 84, 104], LENGTH = 30, HOLD = 3500, STEPS = 384;
  const clamp = (x, a = 0, b = 1) => (x > a ? (x < b ? x : b) : a);
  const LEVEL = { intro: 0.30, verse: 0.44, build: 0.56, drop: 0.96, chorus: 0.80, outro: 0.24 };
  /** a practice song's bars: two bars of rise, then a drop; a calm bar, a rise, the lift */
  function sectionOf(bar) {
    if (bar < 2) return 'build';
    const b = bar % 8;
    if (b === 4 || bar === 2) return 'drop';
    if (b === 3) return 'build';
    return b > 4 ? 'chorus' : 'verse';
  }
  /** the sections of a real song from its 384 peaks (made once, when the peaks arrive) */
  function planOf(peaks, dur) {
    const step = dur / STEPS, n = Math.max(1, Math.round(3 / step)), sum = new Float32Array(STEPS + 1), out = { level: new Float32Array(STEPS), section: new Array(STEPS) };
    let top = 0.05; for (let i = 0; i < STEPS; i++) { sum[i + 1] = sum[i] + peaks[i]; top = Math.max(top, peaks[i]); }
    const mean = (a, b) => { a = Math.max(0, a); b = Math.min(STEPS, b); return b > a ? (sum[b] - sum[a]) / (b - a) : 0; };
    const sorted = Array.from({ length: STEPS }, (_, i) => mean(i - n, i + n)).sort((x, y) => x - y), low = sorted[Math.floor(STEPS * 0.3)], high = sorted[Math.floor(STEPS * 0.72)];
    const wide = high - low > top * 0.08; let dropAt = -1e9;
    for (let i = 0; i < STEPS; i++) {
      const here = mean(i - 1, i + 2), before = mean(i - n * 2, i), after = mean(i, i + n * 2), t = i * step;
      out.level[i] = clamp(here / top);
      let s = wide ? (mean(i - n, i + n) >= (low + high) / 2 ? 'chorus' : 'verse') : 'chorus';
      if (t < 6 && here < top * 0.35) s = 'intro';
      if (dur - t < 7 && mean(i, STEPS) < top * 0.5) s = 'outro';
      if (after - before > top * 0.17 && here > before * 1.12 && t - dropAt > 14 && t > 4) { dropAt = t; for (let k = i - 1; k >= 0 && t - k * step < 5; k--) if (out.section[k] !== 'drop') out.section[k] = 'build'; }
      if (t - dropAt < 4 && t >= dropAt) s = 'drop';
      out.section[i] = s;
    }
    return out;
  }
  function create() {
    let S = null, plan = null, planKey = '', learned = null, lastDrop = '', playing = false;
    const out = { live: false, key: '', practice: false, exact: false, pos: 0, dur: 0, bpm: 0, beatN: 0, bar: 0, phase: 0, kick: 0, kickAge: 99, level: 0, bass: 0, mid: 0, high: 0, bright: 0, hit: 0, section: 'intro', rise: 0, drop: false, kicks: new Float32Array(16) };
    const env = { bass: 0, mid: 0, high: 0, beat: 0, kick: 0, hit: 0, level: 0, bright: 0 };
    const practiceOf = (key) => { const m = /^practice-s([0-8])$/.exec(key || ''); return m ? Number(m[1]) : -1; };
    /** { key, pos, dur, paused, at, peaks? } as js/v9/stage-wave.js readMessage gives it, or null = no song */
    function take(r, wall) {
      if (!r || r.on === false) { S = null; return; }
      if (!r.key || !(r.dur > 0) || !Number.isFinite(r.pos)) return;
      if (!S || S.key !== r.key) { lastDrop = ''; if (learned && learned.key !== r.key) learned = null; }
      S = { key: r.key, pos: r.pos, dur: r.dur, paused: r.paused === true, at: Number.isFinite(r.at) ? Math.min(r.at, wall) : wall, heard: wall, n: practiceOf(r.key) };
      if (r.peaks && r.peaks.length === STEPS && planKey !== r.key + '@' + r.dur) { plan = planOf(r.peaks, r.dur); planKey = r.key + '@' + r.dur; }
    }
    /** the show state (once a second): used when no 'rv-wave' came for this song (the strip can be switched off) */
    function show(m, wall) {
      const s = m && m.s, song = s && s.song, p = song && song.playback;
      if (!s) return;
      if (!s.onAir || !song || !song.id) { if (S && S.byShow) S = null; return; }
      if (practiceOf(song.id) < 0 || !p || (S && !S.byShow && wall - S.heard < HOLD)) return;
      const f = Number(p.progress); if (!Number.isFinite(f)) return;
      take({ key: song.id, pos: clamp(f) * LENGTH, dur: LENGTH, paused: p.playing !== true, at: Number(p.at) }, wall); if (S) S.byShow = true;
    }
    /** what the meter's beat clock found in this very song: { bpm, beatWall = the wall time of a beat } */
    function learn(bpm, beatWall) {
      if (!S || S.paused || S.n >= 0 || !(bpm > 55 && bpm < 210) || !Number.isFinite(beatWall)) return;
      learned = { key: S.key, bpm, at: S.pos + (beatWall - S.at) / 1000 };
    }
    const where = (wall) => (S ? S.pos + (S.paused ? 0 : clamp((wall - S.at) / 1000, 0, 4)) : 0);
    const live = (wall) => !!S && !S.paused && wall >= S.heard - 1500 && wall - S.heard < HOLD && where(wall) < S.dur - 0.05 && !root.VTShowPage?.musicOwns?.();
    function sample(wall) {
      playing = live(wall); out.live = playing; out.drop = false;
      if (!playing) return null;
      const pos = where(wall), own = S.n >= 0, L = learned && learned.key === S.key ? learned : null, bpm = own ? BPM[S.n % BPM.length] : L ? L.bpm : 0, len = bpm ? 60 / bpm : 0;
      out.key = S.key; out.practice = own; out.exact = own || !!L; out.pos = pos; out.dur = S.dur; out.bpm = bpm;
      const at = len ? (pos - (own ? 0 : L.at)) / len : 0, n = Math.floor(at), ph = at - n;
      out.beatN = len ? n + (own ? 0 : 4096) : 0; out.phase = ph; out.bar = Math.floor(out.beatN / 4);
      let sec, lv, has = true;
      if (own) {
        sec = sectionOf(out.bar); has = out.bar >= 2; lv = LEVEL[sec];
        if (sec === 'build') lv = LEVEL.verse + 0.22 * ((at % 4) / 4) - (out.bar < 2 ? 0.12 : 0);
        lv *= clamp((S.dur - pos) / 1.4);
        if (S.dur - pos < 1.4) sec = 'outro';
      } else if (plan && planKey === S.key + '@' + S.dur) {
        const x = clamp(pos / S.dur, 0, 0.9999) * STEPS, i = Math.floor(x); sec = plan.section[i]; lv = plan.level[i] + (plan.level[Math.min(STEPS - 1, i + 1)] - plan.level[i]) * (x - i); has = sec !== 'intro' && sec !== 'outro' && lv > 0.2;
      } else { sec = 'verse'; lv = 0.42; }
      const age = len ? ph * len : 99, one = ((n % 4) + 4) % 4 === 0, str = has && len ? (one ? 1 : 0.78) : 0, pulse = str * Math.exp(-age * 7.5);
      out.section = sec; out.kickAge = str ? age : 99; out.kick = pulse; out.hit = str && one && age < 0.06 && sec === 'drop' ? 1 : 0;
      out.level = clamp(lv + 0.10 * pulse); out.bass = clamp(has ? lv * 0.62 + 0.42 * pulse : lv * 0.5); out.mid = clamp(lv * 0.78); out.high = clamp(lv * (sec === 'build' ? 0.5 + 0.45 * ((at % 4) / 4) : 0.62)); out.bright = 0.8;
      out.rise = sec === 'build' ? (own ? (at % 4) / 4 : 0.7) : 0;
      const dk = sec === 'drop' ? S.key + ':' + (own ? out.bar : Math.floor(pos / 5)) : '';
      if (dk && dk !== lastDrop) { out.drop = own || lastSection !== 'drop'; lastDrop = dk; }
      lastSection = sec;
      for (let i = 0; i < 8; i++) { const a = age + i * len, m = (((n - i) % 4) + 4) % 4; const on = str && (!own || n - i >= 8); out.kicks[i * 2] = on ? Math.min(99, a) : 99; out.kicks[i * 2 + 1] = on ? (m === 0 ? 1 : 0.78) : 0; }
      return out;
    }
    let lastSection = '';
    /** the same numbers as a meter packet's (what a Mask world reads) */
    function features(d) { env.bass = d.bass; env.mid = d.mid; env.high = d.high; env.beat = d.kick; env.kick = d.kickAge < 0.05 ? 0.8 : 0; env.hit = d.hit; env.level = d.level; env.bright = d.bright; return env; }
    /** the known song leads when it is ours (exact), or when nobody else hears anything */
    const leads = (d, heard) => !!d && (d.practice || !heard);
    return { take, show, learn, sample, live, features, leads, status: () => ({ key: S ? S.key : '', live: playing, learned: learned ? Math.round(learned.bpm) : 0 }), clear() { S = null; } };
  }
  function boot(win, drive) {
    const Boot = win.VTBoot; if (!Boot) return;
    // (after every other script of the page: js/v9/stage-wave.js keeps the wave messages to itself)
    const wire = () => {
      const prev = Boot.onAny;
      try { win.RVLightShow?.hear?.(Boot.latest?.('avatar') || Boot.initial); } catch (e) { /* the next message says it again */ }
      Boot.onAny = (m) => {
        try {
          if (m && m.t === 'rv-wave') { const r = win.RVStageWave?.readMessage?.(m, Date.now()); if (r) drive.take(r, Date.now()); }
          else if (m && m.t === 'v8-show') drive.show(m, Date.now());
          else if (m && m.t === 'mask-event') { win.RVLightShow?.event?.(m.e); }
          else if (m && m.t === 'avatar') { win.RVLightShow?.hear?.(m); }      // BACK LIGHTS: the host's switch
        } catch (e) { /* one message lost */ }
        if (prev) return prev(m);
      };
    };
    if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', wire, { once: true }); else wire();
  }
  return { create, sectionOf, planOf, boot, BPM, LENGTH };
});
