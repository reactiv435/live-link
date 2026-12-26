// SHOW TAB (Dec 11, branch show-ui): the pure part of the VTuber window's SHOW tab (js/v9/show-tab.js is the page part).
// The owner: "if I can't figure it out ain't no one going to". Everything he touches live, on one screen, one click each:
// the health strip (the avatar page's frames a second + frame time, the tracker: phone or PC camera, live or not, its rates,
// RECONNECT), SAFE MODE (a light look when frames drop, one click back), the three presets, the mask and world pickers, the
// hands, the show moments. Node tests this file (tests/show-ui.test.js); nothing here touches a page.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  root.VTShowTabLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);

  // ---------------------------------------------------------------- the pickers
  /** the masks he shows, in the order he wants them (only the ones this build offers are drawn) */
  const MASKS = Object.freeze([
    ['hatter', 'Mad Hatter'], ['conjure', 'Conjure Man'], ['neoncat', 'Neon Kitty'], ['toxiccat', 'Toxic Cat'],
    ['classic', 'Classic'], ['core', 'Reactiv Core'], ['quantum', 'Quantum Flow'], ['matrix', 'Matrix Link'], ['ethereal', 'Ethereal'], ['scarecrow', 'Scarecrow'],
  ].map(([id, label]) => Object.freeze({ id, label })));
  /** the worlds: the four music-reactive 3D worlds first, then the 2D ones he uses, then plain black */
  const WORLDS = Object.freeze([
    ['foundry3d', 'The Foundry', 'Rave'],
    ['willow3d', 'Willow Farm', 'Country'],
    ['helix3d', 'Helix 3D', '3d'], ['subway3d', 'Subway 3D', '3d'], ['fractal3d', 'Fractal 3D', '3d'], ['drive3d', 'Night Drive 3D', '3d'],
    ['abyss-club', 'Abyss Club', '2d'], ['storm-throne', 'Storm Throne', '2d'], ['neon-city', 'Neon City', '2d'], ['helix-tunnel', 'Helix Tunnel', '2d'],
    ['storm', 'Storm', '2d'], ['aurora', 'Aurora', '2d'], ['black', 'Black', 'plain'],
  ].map(([id, label, kind]) => Object.freeze({ id, label, kind })));
  const offered = (list, ok) => list.filter((x) => (typeof ok === 'function' ? ok(x.id) : true));

  // ---------------------------------------------------------------- health
  /** the avatar page's frames a second -> a level: ok >= 50, warn >= 35, bad below (0 / unknown = 'off') */
  // obs-scene.js provisions a browser source at 30 fps. Other render surfaces can still request the 60 fps scale.
  const OBS30 = Object.freeze({goal:30, good:28, low:24, ok:29, lowSecs:5, okSecs:20});
  function fpsLevel(fps, scale) {
    const f=num(fps); if (!(f > 0)) return 'off';
    return f >= (scale?.good || 50) ? 'ok' : f >= (scale?.low || 35) ? 'warn' : 'bad';
  }
  /** the tracker's state (the iframe's __tracker.state()) -> what the strip says. Phone first (his S26 app), else the PC camera. */
  function trackerLine(ts, now) {
    if (!ts || typeof ts !== 'object') return { level: 'off', source: '-', text: 'Tracker starting', fps: 0, hands: 0, ms: 0, phone: null };
    const s = ts.stats || {}, p = s.phone || null;
    const flowing = Number.isFinite(s.lastFrameAgo) && s.lastFrameAgo >= 0 && s.lastFrameAgo < 1500;
    if (p && p.live) {
      const f = Math.round(num(p.faceFps) || 0), h = Math.round(num(p.handFps) || 0), lat = Math.round(num(p.latencyMs) || num(p.delay && p.delay.med) || 0);
      const hot = !p.stale && (p.thermal >= 3 || p.heatLevel > 0), saver=!p.stale && p.saver===true;
      const paired=s.lowerBody?.paired===true, active=paired&&s.lowerBody.desktop;
      const tip=s.faceFound===false?' · No face':paired&&!active?' · Check body camera':hot?' · Heat guard':saver?' · Saver':'';
      return {level:f >= (saver?14:24) && !hot && s.faceFound!==false && (!paired||active)?'ok':'warn',
        source:active?'Phone + PC':'Phone',text:'Phone '+f+' fps'+(lat?' · '+lat+' ms':'')+tip,
        fps:f,hands:paired?0:h,ms:lat,phone:{device:p.device||'',thermal:p.thermal,battery:p.batteryC,
          percent:p.battery,stale:p.stale,plugged:p.plugged,paired:active,body:Math.round(num(s.bodyFps)||0)}};
    }
    const f = Math.round(num(s.perfFps) || num(s.faceFps) || num(s.fps) || 0);
    if (p && p.on !== false && p.relay && !p.live) {
      // the phone link is up but the phone sends nothing: the PC camera carries on (if it has a picture)
      return { level: flowing ? 'warn' : 'bad', source: 'PC cam', text: flowing ? 'Phone silent · PC cam ' + f + ' fps' : 'Phone silent · no picture', fps: f, hands: 0, ms: 0, phone: null };
    }
    if (!flowing) return { level: 'bad', source: s.source === 'obs' ? 'OBS cam' : 'PC cam', text: 'No picture', fps: 0, hands: 0, ms: 0, phone: null };
    return { level: s.faceFound === false ? 'warn' : f >= 24 ? 'ok' : 'warn', source: s.source === 'obs' ? 'OBS cam' : 'PC cam', text: (s.faceFound === false ? 'No face · ' : '') + f + ' fps', fps: f, hands: 0, ms: 0, phone: null };
  }
  /** a ring of the last n fps readings (one a second) for the meter */
  function pushRing(ring, v, n) { const r = Array.isArray(ring) ? ring.slice(-(n || 60) + 1) : []; r.push(Number.isFinite(v) ? v : 0); return r; }

  // ---------------------------------------------------------------- safe mode
  /** what safe mode changes (window settings) and to what: the light look. The Mask and its style stay his. */
  const SAFE = Object.freeze({ maskBg: 'black', shuffle: false, maskCam: false, galaxyOn: false, handKind: 'particle', strobe: false });
  const SAFE_GIFT_CAP = 2;      // safe mode: at most 2 gift / like effects drawn at once (the rest still count)
  /** settings now -> { snap: what to put back, patch: what to set }. Only what differs goes in (a light look already = empty patch). */
  function safePlan(s, extra) {
    const st = s || {}, x = extra || {}, snap = {}, patch = {};
    const now = { maskBg: st.maskBg, shuffle: !!st.shuffle, maskCam: !!st.maskCam, galaxyOn: !!(st.galaxy && st.galaxy.on), handKind: st.handFxKind === 'particle' ? 'particle' : 'powers', strobe: !!x.strobe };
    for (const k of Object.keys(SAFE)) {
      // No snap means recovery cannot overwrite a host's later choice either.
      if (k === 'handKind' && (!st.handFx || x.keepHandKind)) continue;
      if (k === 'maskBg' && x.keepPicture) continue;
      if (now[k] !== SAFE[k]) { snap[k] = now[k]; patch[k] = SAFE[k]; }
    }
    return { snap, patch, empty: !Object.keys(patch).length };
  }
  /** AUTO SAFE: the avatar page's fps once a second -> 'apply' after `lowSecs` low in a row (below `low`), 'clear' after
   *  `okSecs` good in a row (at or above `ok`) while safe; else ''. A reading of 0 / none counts as neither (the page is away). */
  function autoSafe(state, fps, o) {
    const q = Object.assign({ low: 40, ok: 52, lowSecs: 5, okSecs: 20 }, o || {}), st = Object.assign({ lowN: 0, okN: 0, safe: false }, state || {}), f = num(fps);
    if (!(f > 0)) return { state: st, act: '' };
    if (f < q.low) { st.lowN++; st.okN = 0; } else if (f >= q.ok) { st.okN++; st.lowN = 0; } else { st.lowN = 0; st.okN = 0; }
    let act = '';
    if (!st.safe && st.lowN >= q.lowSecs) { act = 'apply'; st.safe = true; st.lowN = 0; }
    else if (st.safe && st.okN >= q.okSecs) { act = 'clear'; st.okN = 0; }
    return { state: st, act };
  }

  // ---------------------------------------------------------------- presets
  /** the three built-in looks. Each step is one of the window's own calls (js/show-tab.js runs them in order). */
  const PRESETS = Object.freeze({
    hatter: Object.freeze({ label: 'HATTER SHOW', sub: 'Mad Hatter · 3D world · hand powers', steps: Object.freeze([
      ['camMode', false], ['faceCam', false], ['on', true], ['mode', 'face'], ['maskStyle', 'hatter'], ['maskBg', 'helix3d'], ['handFx', true], ['handKind', 'powers'], ['safe', false]]) }),
    facecam: Object.freeze({ label: 'FACE CAM', sub: 'your real face · face + hand powers', steps: Object.freeze([
      ['on', true], ['faceCam', true], ['camModeIfNoFaceCam', true], ['handFx', true], ['safe', false]]) }),
    chill: Object.freeze({ label: 'CHILL', sub: 'Classic mask · calm world · no hand FX', steps: Object.freeze([
      ['camMode', false], ['faceCam', false], ['on', true], ['mode', 'face'], ['maskStyle', 'classic'], ['maskBg', 'aurora'], ['handFx', false], ['shuffle', false], ['strobe', false], ['galaxy', false]]) }),
  });
  /** which preset the settings show now ('' = none of them) */
  function presetNow(s, o) {
    const st = s || {}, x = o || {};
    if (x.faceCam) return 'facecam';
    if (st.camMode) return x.hasFaceCam ? '' : 'facecam';
    if (!st.mask) return '';
    if (st.maskStyle === 'hatter' && /3d$/.test(String(st.maskBg || '')) && st.handFx && st.handFxKind !== 'particle') return 'hatter';
    if (st.maskStyle === 'classic' && st.maskBg === 'aurora' && !st.handFx) return 'chill';
    return '';
  }

  // ---------------------------------------------------------------- the moments (each presses a control that is already there)
  /** [id, label, selector of the control it presses, key it already has] */
  const MOMENTS = Object.freeze([
    ['opener', 'OPENER', '.sp-btn[data-id="opener"]', 'Home'], ['next', 'NEXT SONG', '.sp-btn[data-id="next"]', 'PgDn'], ['drop', 'DROP', '.sp-btn[data-id="drop"]', 'Z'],
    ['score', 'SCORE', '.sp-btn[data-id="score"]', 'S'], ['clip', 'CLIP THAT', '.sp-btn[data-id="clip"]', 'Q'], ['outro', 'OUTRO', '.sp-btn[data-id="outro"]', 'End'],
    ['rollcall', 'ROLL CALL', '#dkRollcall', ''], ['eat', 'EAT IT', '#dkEat', ''], ['strobe', 'STROBE', '#dkStrobe', ''], ['galaxy', 'GALAXY', '#dkGalaxy', ''], ['melt', 'MELT 30 s', '#dkMelt30', ''],
  ].map(([id, label, sel, key]) => Object.freeze({ id, label, sel, key })));
  /** is a pressed control lit now? (the deck's 'on', the board's 'bd-lit', the show pack's 'sp-on', aria-pressed) */
  function litOf(el) {
    if (!el) return false;
    const c = el.classList; if (c && (c.contains('on') || c.contains('bd-lit') || c.contains('sp-on') || c.contains('sel'))) return true;
    return el.getAttribute && (el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true');
  }

  // ---------------------------------------------------------------- SHOW CHECK (an extra): GO / NO-GO before he goes live
  /** i = { on, fps, tracker (a trackerLine), link, obs, music ('ok' | 'warn' | 'off' from the board's status lights), maskErr } ->
   *  { go, items: [{ id, label, ok, fix }] }. Only the avatar, its frames and the tracker are must-haves; the rest warn. */
  function showCheck(i) {
    const x = i || {}, t = x.tracker || {}, items = [];
    const add = (id, label, ok, fix, must) => items.push({ id, label, ok: !!ok, fix: ok ? '' : fix, must: !!must });
    add('avatar', 'Avatar on', x.on === true && !x.maskErr, x.maskErr ? 'The Mask says: ' + String(x.maskErr).slice(0, 60) : 'Press the big ON at the top of the board.', true);
    add('fps', x.scale===OBS30?'Smooth OBS picture (28–30 fps)':'Smooth (50+ fps)', fpsLevel(x.fps,x.scale)==='ok', Number(x.fps) > 0 ? 'Only ' + Math.round(x.fps) + ' fps: press SAFE MODE, or pick a lighter world.' : 'The avatar page is not answering: is OBS open?', true);
    add('tracker', 'Tracking live', t.level === 'ok', t.level === 'bad' ? 'No picture: press Reconnect tracker.' : 'Check your phone app / camera, then Reconnect tracker.', true);
    add('link', 'LIVE Link linked', x.link === 'ok', 'Open LIVE Link and switch the VTuber card on.', false);
    add('obs', 'OBS linked', x.obs === 'ok', 'Open OBS (Settings: OBS password).', false);
    add('music', 'Music heard', x.music === 'ok', 'Play a song: the Mask moves to what this PC plays.', false);
    return { go: items.every((it) => it.ok || !it.must), all: items.every((it) => it.ok), items };
  }

  // Frame rate exists only after ON. Using it as a trigger starts a second
  // WebGL world on the first visible frames of the selected scene.
  function canPrepareSpare(v, now) {
    const s = v?.settings, st = v?.st, phase = st?.maskAck?.prepare?.step;
    if (!v?.live || v.live.on !== false || !s?.mask || s.camMode || /3d$/.test(s.maskBg || '')) return false;
    const age = now - st?.maskAckAt;
    return age >= 0 && age < 3000 && ['scene','gifts','transitions','opening','hands','face'].includes(phase);
  }

  /** the tab's key: F9 (free on this window: the deck uses Alt+1..6, the scenes F8, the show pack Home/PgDn/Z/S/Q/End) */
  const KEY = 'F9';
  return { MASKS, WORLDS, offered, OBS30, fpsLevel, trackerLine, pushRing, SAFE, SAFE_GIFT_CAP, safePlan, autoSafe, PRESETS, presetNow, MOMENTS, litOf, showCheck, canPrepareSpare, KEY, clamp };
});
