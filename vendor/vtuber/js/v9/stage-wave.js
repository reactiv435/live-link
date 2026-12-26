// SHOW 3.1 WAVEFORM ON STREAM (Dec 19). GPT's Studio-31 "Picture & sound" switch "Waveform at bottom": the song on air
// as a thin waveform strip with a moving playhead (played = lit, unplayed = dim chrome). 19 Dec owner review: on TikTok
// LIVE the bottom third is the chat, the gift bar and the comment box, so the strip sits at the TOP of the picture, just
// under TikTok's header (GPT's audience monitor: header to 12-13%, the chat from ~64%), with the hype bar right under it. Before this file only the DESK drew it (js/host28/desk-waveform.js, #rdProgress).
//
// THREE PARTS, ONE FILE (the Watch Party's pattern, js/host28/watch-party.js)
//   1. pure helpers (node test: tests/show31-stage-wave.test.js): pack / read the message, the interpolated playhead,
//      the strip's place in the 720x1280 picture, the fade target.
//   2. desk half (vtuber.html): the 384 peaks the desk already decoded (RVWaveDeck.last, set by desk-waveform.js) + the
//      song key + the site player's time / duration / paused (the 'rv-site-monitor' event live-desk.js already fires)
//      -> { t:'rv-wave', ... } on its own page socket to /ws (the relay the Watch Party uses). 4 per second while a song
//      is on air, the peaks themselves only on a new song and every 5 s after (a reloaded portrait gets them back).
//      Switch "Waveform on stream" (default ON, localStorage 'rv-stage-wave'), on the Studio strip (review-board.js).
//   3. stage half (avatar.html): its own small canvas in the TOP BAND (y 160-192 of 720x1280, x 40-616 = the hype bar's
//      width), the hype bar right under it (song-hype.js TOP_BAND). Fades in while a song is on air, out when it ends,
//      when the desk goes quiet or when the switch is off. When the host's face comes up into the band it moves under the chin.
//      HONEST FALLBACK: no peaks (a video or a link submission, nothing decoded) = nothing drawn. Never a fake wave.
// It never writes to the website, never calls an endpoint, never touches OBS, the camera or the cast lease.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else { root.RVStageWave = api; try { api.boot(root); } catch (e) { /* the show works without its waveform strip */ } }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  const N = 384, SEND_MS = 250, PEAKS_EVERY_MS = 5000, STAGE_EXPIRE_MS = 3500, PAUSE_HIDE_MS = 45000, FADE_MS = 450;
  // In the 720 x 1280 picture (the same space as the hype bar and the cards). TikTok-safe zones (GPT's audience monitor,
  // Studio-31 audience.css: header to ~12%, chat from ~64%): SAFE_TOP 156 (under the host badge / viewers / close),
  // CHAT_TOP 800 (nothing important below it: comments, gift bar, comment box). The strip opens the top band.
  const SAFE_TOP = 156, CHAT_TOP = 800;
  const STRIP = Object.freeze({ x: 40, y: 160, w: 576, h: 32 });
  const HYPE_BOTTOM = 748, CARD_BOTTOM = CHAT_TOP;
  const KEY = 'rv-stage-wave';

  // ================================================================ 1. pure helpers
  /** 384 peaks 0..1 -> 384 integers 0..99 (about 1.1 kB of JSON). Anything else -> null (no fake wave). */
  function packPeaks(p) {
    if (!(Array.isArray(p) || ArrayBuffer.isView(p)) || p.length !== N) return null;
    const out = new Array(N);
    for (let i = 0; i < N; i++) { const v = p[i]; if (!Number.isFinite(v) || v < 0 || v > 1) return null; out[i] = Math.round(v * 99); }
    return out;
  }
  function unpackPeaks(q) {
    if (!Array.isArray(q) || q.length !== N) return null;
    const out = new Float32Array(N);
    for (let i = 0; i < N; i++) { const v = q[i]; if (!Number.isInteger(v) || v < 0 || v > 99) return null; out[i] = v / 99; }
    return out;
  }
  const cleanKey = (k) => typeof k === 'string' && /^[\w.:\-\/]{1,96}$/.test(k) ? k : '';
  /**
   * The desk's view of the site player (live-desk.js timeline()): {id, type, playback:{playing, position, duration, at}}
   * + the decoded peaks {id, duration, peaks} -> the message, or an "off" message.
   */
  function deskMessage({ on, song, peaks, nowWall, withPeaks }) {
    const t = Number.isFinite(nowWall) ? nowWall : Date.now();
    const key = cleanKey(song && song.id);
    const p = song && song.playback;
    const dur = p && Number.isFinite(p.duration) && p.duration > 0 ? p.duration : null;
    if (!on || !key || !p || !dur) return { t: 'rv-wave', on: false, at: t };
    const playing = p.playing === true;
    const dt = playing && Number.isFinite(p.at) ? Math.max(0, Math.min(4, (t - p.at) * 0.001)) : 0;
    const pos = Number.isFinite(p.position) ? Math.min(dur, Math.max(0, p.position + dt)) : null;
    if (pos === null) return { t: 'rv-wave', on: false, at: t };
    // The peaks must belong to this song and match its length (the desk's own "usable" rule, desk-waveform.js).
    const usable = !!(peaks && peaks.id === song.id && song.type !== 'video' && Number.isFinite(peaks.duration) &&
      Math.abs(peaks.duration - dur) < Math.max(1, dur * 0.01));
    const m = { t: 'rv-wave', on: true, key, pos: Math.round(pos * 100) / 100, dur: Math.round(dur * 100) / 100, paused: !playing, at: t, has: usable };
    if (usable && withPeaks) { const q = packPeaks(peaks.peaks); if (q) m.peaks = q; else m.has = false; }
    return m;
  }
  /** The stage's check of a relayed message -> a clean copy, or null. */
  function readMessage(m, nowWall) {
    if (!m || m.t !== 'rv-wave' || !Number.isSafeInteger(m.at)) return null;
    const t = Number.isFinite(nowWall) ? nowWall : Date.now();
    if (Math.abs(t - m.at) > 2500) return null;      // a late or replayed packet is no packet
    if (m.on !== true) return { on: false, at: m.at };
    const key = cleanKey(m.key);
    if (!key || !(m.dur > 0) || !Number.isFinite(m.dur) || m.dur > 6 * 3600 || !Number.isFinite(m.pos) || m.pos < 0) return null;
    const out = { on: true, key, pos: Math.min(m.dur, m.pos), dur: m.dur, paused: m.paused === true, at: m.at, has: m.has === true };
    if (m.peaks !== undefined) { const p = unpackPeaks(m.peaks); if (!p) return null; out.peaks = p; }
    return out;
  }
  /** The playhead between packets (a playing song moves on by the wall clock, at most 4 s past the last packet). */
  function playhead(s, nowWall) {
    if (!s || !(s.dur > 0)) return null;
    const dt = s.paused ? 0 : Math.max(0, Math.min(4, (nowWall - s.at) * 0.001));
    return Math.min(1, Math.max(0, (s.pos + dt) / s.dur));
  }
  /** Where the strip sits: the top band, or under the chin when the face is up there. bar = the hype bar's box, if it is on. */
  function home(head, bar) {
    const h = STRIP.h, face = head && Number.isFinite(head.eye) && head.faceH > 0 ? [head.eye - 0.67 * head.faceH - 11, head.eye + 1.18 * head.faceH + 4] : null;
    const box = bar && Number.isFinite(bar.y + bar.h) ? [bar.y, bar.y + bar.h] : null;
    const off = (y, r) => !r || y + h + 4 <= r[0] || y >= r[1];
    if (off(STRIP.y, face) && off(STRIP.y, box)) return STRIP.y;
    const low = CHAT_TOP - h, tries = [face && Math.ceil(face[1]), box && Math.ceil(box[1] + 6), box && Math.floor(box[0] - h - 6), low, low - 40, low - 100];
    for (const y of tries) if (Number.isFinite(y) && y >= SAFE_TOP && y <= low && off(y, face) && off(y, box)) return y;
    // A face that fills the picture: the chest or chin line, right above the chat.
    return off(low, box) ? low : Math.max(SAFE_TOP, Math.floor(box[0] - h - 6));
  }
  /** 1 = the strip should be on screen. head = RVStage.focus() in 720x1280 (eye + faceH), or null. */
  function target(o) {
    const { enabled, avatarOn, state, peaksKey, heardAt, nowWall, pausedSince } = o;
    if (!enabled || !avatarOn || !state || !state.on || !state.has || peaksKey !== state.key) return 0;
    if (!(nowWall - heardAt < STAGE_EXPIRE_MS)) return 0;
    if (state.paused && pausedSince && nowWall - pausedSince > PAUSE_HIDE_MS) return 0;
    return 1;
  }

  // ================================================================ 2. the desk half (vtuber.html)
  function bootDesk(win) {
    const doc = win.document;
    let pref = { on: true };
    try { const p = JSON.parse(win.localStorage.getItem(KEY) || 'null'); if (p && typeof p === 'object') pref = { on: p.on !== false }; } catch (e) { /* default ON */ }
    const keep = () => { try { win.localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) { /* this page only */ } };
    let sock = null, retry = 0, drill = null, song = null, songAt = 0, peaksSentKey = '', peaksSentAt = 0, lastOffAt = 0, sent = 0;
    function connect() {
      retry = 0;
      try { sock = new win.WebSocket('ws://' + win.location.host + '/ws'); } catch (e) { sock = null; retry = win.setTimeout(connect, 2500); return; }
      sock.onopen = () => { peaksSentKey = ''; };
      sock.onclose = () => { sock = null; if (!retry) retry = win.setTimeout(connect, 2500); };
      sock.onerror = () => { try { sock && sock.close(); } catch (x) { /* closing */ } };
    }
    const tell = (o) => { if (!sock || sock.readyState !== 1 || sock.bufferedAmount > 65536) return false; try { sock.send(JSON.stringify(o)); return true; } catch (e) { return false; } };
    win.addEventListener('rv-site-monitor', (e) => {
      const d = e.detail || {};
      song = d.state === 'ready' && d.song && d.song.id ? d.song : null; songAt = Date.now();
      if (song?.playback?.asked === true && doc.getElementById('shSafe')?.classList.contains('on')) song = null;   // Lighter effects: songs stay as quiet as today
    });
    const practising = () => doc.getElementById('rdLink')?.dataset?.hardware === 'yes' && !doc.querySelector?.('.rv31-preview');
    /** practice (js/v9/card-desk.js): { id, playing, position, duration, peaks } or null. Refused outside practice. */
    function practice(s) {
      const had = !!drill, now = Date.now();
      drill = s && practising() && /^s[0-8]$/.test(s.id) ? { heard: now, song: { id: 'practice-' + s.id, type: 'song', playback: { playing: s.playing === true, position: s.position, duration: s.duration, at: now } },
        peaks: s.peaks ? { id: 'practice-' + s.id, duration: s.duration, peaks: s.peaks } : null } : null;
      if (had && !drill) { lastOffAt = 0; step(); }
      return !!drill;
    }
    function step() {
      const now = Date.now();
      // A practice song only while no real one is known, and only for as long as practice keeps saying so.
      const made = !song && practising() && drill && now - drill.heard < 2000 ? drill : null, shown = made ? made.song : song;
      const live = pref.on && shown && (made || now - songAt < 15000);
      const peaks = made ? made.peaks : win.RVWaveDeck && win.RVWaveDeck.last || null;
      const due = live && (peaksSentKey !== (shown && shown.id) || now - peaksSentAt >= PEAKS_EVERY_MS);
      const m = deskMessage({ on: live, song: shown, peaks, nowWall: now, withPeaks: due });
      if (!m.on) { if (now - lastOffAt >= 2000 && tell(m)) lastOffAt = now; peaksSentKey = ''; return; }
      if (tell(m)) { sent++; if (m.peaks) { peaksSentKey = m.key; peaksSentAt = now; } }
    }
    connect();
    win.setInterval(step, SEND_MS);
    const desk = {
      on: () => pref.on,
      set(on) { pref.on = on === true; keep(); lastOffAt = 0; step(); return pref.on; },
      toggle() { return desk.set(!pref.on); },
      practice,
      status: () => ({ on: pref.on, song: song ? song.id : '', peaks: !!(win.RVWaveDeck && win.RVWaveDeck.last && song && win.RVWaveDeck.last.id === song.id), sent }),
    };
    api.desk = desk;
    void doc;
    return desk;
  }

  // ================================================================ 3. the stage half (avatar.html)
  function bootStage(win) {
    const doc = win.document, Boot = win.VTBoot;
    if (!Boot) return false;
    const S = { state: null, peaks: null, peaksKey: '', heardAt: 0, avatarOn: !!(Boot.shown && Boot.shown.on), pausedSince: 0,
      alpha: 0, goal: 0, lastT: 0, raf: 0, built: '', drawn: false, y: STRIP.y, shownY: STRIP.y, moveAt: 0 };
    // The picture's own frame (the same box as the broadcast canvas, js/v9/rv27-stage.js), the strip at its bottom.
    const c = doc.createElement('canvas');
    c.id = 'rvStageWave'; c.setAttribute('aria-hidden', 'true');
    // left/top/size as fractions of the picture box (min(100vw,56.25vh) x min(100vh,177.78vw), centred).
    const PW = 'min(100vw,56.25vh)', PH = 'min(100vh,177.7778vw)';
    c.style.cssText = 'position:fixed;left:calc(50% - ' + PW + '/2 + ' + PW + '*' + (STRIP.x / 720) + ');width:calc(' + PW + '*' + (STRIP.w / 720) + ');' +
      'height:calc(' + PH + '*' + (STRIP.h / 1280) + ');top:calc((100vh - ' + PH + ')/2 + ' + PH + '*' + (STRIP.y / 1280) + ');' +
      'z-index:5;pointer-events:none;display:none';
    (doc.body || doc.documentElement).appendChild(c);
    const g = c.getContext('2d');
    const lit = doc.createElement('canvas'), dim = doc.createElement('canvas');
    function size() {
      const f = Math.min(2, Math.max(1, Math.min(win.innerWidth / 720, win.innerHeight / 1280) * (win.devicePixelRatio || 1)));
      const w = Math.round(STRIP.w * f), h = Math.round(STRIP.h * f);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; S.built = ''; }
    }
    // Cache both layers by song, size and on-air palette. A host can switch looks mid-song.
    function build(theme, colours) {
      const w = c.width, h = c.height, p = S.peaks, key = S.peaksKey + '@' + w + 'x' + h + ':' + theme;
      if (S.built === key || !p) return;
      S.built = key;
      for (const L of [lit, dim]) { L.width = w; L.height = h; }
      let peak = 0.02; for (const v of p) peak = Math.max(peak, v);
      const pad = Math.round(h * 0.45), mid = h * 0.5, space = (w - 2 * pad) / N, bw = Math.max(1, space * 0.62);
      const a = lit.getContext('2d'), b = dim.getContext('2d');
      // Keep the dim, unplayed peaks separate from the bright played section.
      const grad = a.createLinearGradient(0, mid - h * 0.42, 0, mid + h * 0.42);
      const tip = colours?.[1] || '#ff2f48', band = colours?.[2] || '#ff7a3a';
      grad.addColorStop(0, tip); grad.addColorStop(0.32, band); grad.addColorStop(0.5, colours?.[3] || '#ffd27a');
      grad.addColorStop(0.68, band); grad.addColorStop(1, tip);
      a.fillStyle = grad; b.fillStyle = 'rgba(226,214,206,0.5)';
      for (let i = 0; i < N; i++) {
        const amp = Math.max(h * 0.035, Math.pow(p[i] / peak, 0.73) * h * 0.36);
        const x = pad + i * space + (space - bw) / 2;
        a.fillRect(x, mid - amp, bw, amp * 2); b.fillRect(x, mid - amp, bw, amp * 2);
      }
    }
    function draw(nowWall) {
      const w = c.width, h = c.height;
      g.clearRect(0, 0, w, h);
      if (!S.peaks || S.alpha <= 0.001) return;
      const palette = win.RVColours, theme = palette?.panels?.() || 'crimson';
      const colours = theme === 'crimson' ? null : palette.paint(theme);
      build(theme, colours);
      g.save(); g.globalAlpha = S.alpha;
      const r = h * 0.3;
      g.fillStyle = colours ? colours[4] + 'cc' : 'rgba(14,7,8,0.8)'; g.beginPath();
      if (g.roundRect) g.roundRect(0, 0, w, h, r); else g.rect(0, 0, w, h);
      g.fill(); g.strokeStyle = colours ? colours[1] + '6b' : 'rgba(255,80,96,0.42)'; g.lineWidth = Math.max(1, h * 0.04); g.stroke();
      const f = playhead(S.state, nowWall) || 0, pad = Math.round(h * 0.45), x = Math.round(pad + (w - 2 * pad) * f);
      g.drawImage(dim, 0, 0);
      if (x > 0) { g.save(); g.beginPath(); g.rect(0, 0, x, h); g.clip(); g.drawImage(lit, 0, 0); g.restore(); }
      const k = w / 720;
      g.shadowColor = colours ? colours[1] + 'e6' : 'rgba(255,50,73,0.9)'; g.shadowBlur = 8 * k;
      g.fillStyle = '#fff6ef'; g.fillRect(x - 1.2 * k, h * 0.1, 2.4 * k, h * 0.8);
      g.shadowBlur = 0; g.beginPath(); g.arc(x, h * 0.12, 3.2 * k, 0, Math.PI * 2); g.fill();
      g.restore();
      S.drawn = true;
    }
    function loop() {
      S.raf = 0;
      const t = win.performance.now(), wall = Date.now(), dt = S.lastT ? Math.min(100, t - S.lastT) : 16; S.lastT = t;
      let head = null; try { head = win.RVStage && win.RVStage.focus ? win.RVStage.focus() : null; } catch (e) { head = null; }
      S.goal = target({ enabled: true, avatarOn: S.avatarOn, state: S.state, peaksKey: S.peaksKey, heardAt: S.heardAt, nowWall: wall, pausedSince: S.pausedSince, head });
      try { if (win.RVWatchParty?.stage?.film?.()) S.goal = 0; } catch (e) { /* no film */ }      // a film plays: the strip rests, its place is the film's
      // It keeps its place until the new one has been right for a moment, so a nod moves nothing.
      let bar = null; try { bar = win.RVSongHype?.occupiedBox?.() || null; } catch (e) { /* not on */ }
      const y = home(head, bar);
      if (S.alpha <= 0.001) { S.y = y; S.moveAt = 0; } else if (Math.abs(y - S.y) < 14) S.moveAt = 0; else S.moveAt = S.moveAt || t;
      if (S.moveAt && t - S.moveAt > 700) S.goal = 0;      // fades out, comes back at the new place
      if (S.y !== S.shownY) { S.shownY = S.y; c.style.top = 'calc((100vh - ' + PH + ')/2 + ' + PH + '*' + (S.y / 1280) + ')'; }
      const step = dt / FADE_MS;
      S.alpha = S.goal > S.alpha ? Math.min(S.goal, S.alpha + step) : Math.max(S.goal, S.alpha - step);
      if (S.alpha > 0.001) { if (c.style.display !== 'block') { c.style.display = 'block'; size(); } draw(wall); }
      else { if (c.style.display !== 'none') { c.style.display = 'none'; g.clearRect(0, 0, c.width, c.height); } S.drawn = false; }
      // keep running while visible, fading, or a song is on air (to catch the face moving away); idle otherwise
      if (S.alpha > 0.001 || S.goal > 0 || (S.state && S.state.on && wall - S.heardAt < STAGE_EXPIRE_MS)) S.raf = win.requestAnimationFrame(loop);
    }
    const wake = () => { if (!S.raf) { S.lastT = 0; S.raf = win.requestAnimationFrame(loop); } };
    function take(m) {
      const r = readMessage(m, Date.now());
      if (!r) return;
      S.heardAt = Date.now();
      if (!r.on) { S.state = null; wake(); return; }
      if (r.peaks) { S.peaks = r.peaks; S.peaksKey = r.key; S.built = ''; }
      if (r.key !== S.peaksKey && !r.has) { S.peaks = null; S.peaksKey = ''; }      // a song with nothing decoded: nothing drawn
      if (r.paused) { if (!S.state || !S.state.paused || S.state.key !== r.key) S.pausedSince = Date.now(); } else S.pausedSince = 0;
      S.state = r;
      wake();
    }
    const prev = Boot.onAny;
    Boot.onAny = (m) => {
      if (m && m.t === 'rv-wave') { try { take(m); } catch (e) { /* one packet lost */ } return; }
      if (prev) prev(m);
      if (m && m.t === 'avatar') { S.avatarOn = m.on === true; wake(); }
    };
    win.addEventListener('resize', () => { if (c.style.display === 'block') size(); });
    api.stage = { status: () => ({ on: !!(S.state && S.state.on), key: S.state ? S.state.key : '', peaks: !!S.peaks, alpha: Math.round(S.alpha * 100) / 100,
      goal: S.goal, drawn: S.drawn, playhead: playhead(S.state, Date.now()), avatarOn: S.avatarOn }), take, rect: () => ({ ...STRIP, y: S.y }) };
    return true;
  }

  function boot(win) {
    if (!win || !win.document || !win.location) return;
    if (/\/avatar\.html$/.test(win.location.pathname)) { bootStage(win); return; }
    if (!['127.0.0.1:18791', '127.0.0.1:8797'].includes(win.location.host) || !/^\?private29=[a-f0-9]{64}$/.test(win.location.search)) return;
    const start = () => { bootDesk(win); };
    if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', start); else start();
  }
  const api = { N, STRIP, SAFE_TOP, CHAT_TOP, HYPE_BOTTOM, CARD_BOTTOM, SEND_MS, PEAKS_EVERY_MS, STAGE_EXPIRE_MS, PAUSE_HIDE_MS, KEY,
    packPeaks, unpackPeaks, deskMessage, readMessage, playhead, target, home, boot, bootDesk, bootStage, desk: null, stage: null };
  return api;
});
