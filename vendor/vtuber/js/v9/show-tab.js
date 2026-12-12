// SHOW TAB (Dec 11, branch show-ui): the VTuber window's SHOW tab. One screen with every control he needs live, one click each:
//   HEALTH   the avatar page's frames a second (the meter: the last 60 s), the frame time, the tracker (phone or PC camera, live or
//            not, its rates, its heat) and RECONNECT (one click: the source again; still nothing after 4 s = the tracker reloaded)
//   SAFE     SAFE MODE (one click: the light look; again = his look back) and AUTO SAFE (on: frames under 40 for 5 s = safe mode by itself)
//   PRESETS  HATTER SHOW · FACE CAM · CHILL
//   MASK / WORLD   the pickers (one click puts it on)
//   HANDS    hand effect on/off, Powers | Particle, and HANDS SETUP (which move fires which power, rave / glove colours) in place
//   FACE     FACE CAM and its setup (face triggers, sensitivity, tongue) when the Face Cam build is in
//   MOMENTS  OPENER, NEXT SONG, DROP, SCORE, CLIP THAT, OUTRO, ROLL CALL, EAT IT, STROBE, GALAXY, MELT, the pinned sounds
// Every button presses a control that is already in the window (the deck's, the board's, the show pack's) or calls the window's
// own function (window.__vt), so every message, setting and key stays theirs. The SHOW button sits on the board's top bar; F9
// opens / closes it; Esc closes it. ?showtab=0 = none of it. Pure part: js/v9/show-tab-logic.js.
(function () {
  'use strict';
  if (/[?&]showtab=0(?:&|$)/.test(location.search)) return;
  const K = window.VTShowTabLogic; if (!K) return;
  const STORE = 'vt-showtab';
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const vt = () => window.__vt || null;
  let pref = { auto: false, safe: null, crowd: false, faceMoves: false, faceSens: 1 };
  try { pref = Object.assign(pref, JSON.parse(localStorage.getItem(STORE) || '{}') || {}); } catch (e) { /* defaults */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(pref)); } catch (e) { /* not kept */ } };
  const S = { ring: [], auto: { lowN: 0, okN: 0, safe: !!pref.safe }, say: '', sayUntil: 0, rc: null, open: false, homes: {} };

  // ---------------------------------------------------------------- the window's own calls
  const press = (sel) => { const e = document.querySelector(sel); if (!e || e.disabled) return false; e.click(); return true; };
  const lit = (sel) => K.litOf(document.querySelector(sel));
  function setStrobe(on) { const b = $('dkStrobe'); if (b && !b.disabled && K.litOf(b) !== !!on) b.click(); }
  function setHandFx(on) { const v = vt(); if (v && !!v.settings.handFx !== !!on) press('#handFx'); }
  function setHandKind(k) { press('#handFxKind [data-kind="' + (k === 'particle' ? 'particle' : 'powers') + '"]'); }
  function setGalaxy(on) { const v = vt(); if (v && v.settings.galaxy && !!v.settings.galaxy.on !== !!on) press('#gxOn'); }
  // FACE CAM (branch facecam): its one-click is VTFaceCamCard.go(__vt, on) (the same call its own #fcGo button makes: the Mask on, camera
  // mode on, the hand effects it needs, then the avatar message); a build with only the button: the button is pressed
  // (facecam @ 603681e: the stable call is VTFaceCamCard.command({ faceCam, preset, hands }) -> { on, preset, hands, live }; an older
  // facecam build: VTFaceCamCard.go(__vt, on); a build with only the button: #fcGo pressed)
  const FCC = () => (window.VTFaceCamCard && (typeof window.VTFaceCamCard.command === 'function' || typeof window.VTFaceCamCard.go === 'function') ? window.VTFaceCamCard : null);
  const FC_PRESETS = [['default', 'Default'], ['chill', 'Chill'], ['wild', 'Wild']];
  const hasFaceCam = () => !!(FCC() || $('fcGo'));
  const fcStatus = () => { try { const f = FCC(), v = vt(); if (f && typeof f.status === 'function') return f.status(v); if (f) { const s = f.state(); return { on: s.on, preset: s.preset || 'default', live: !!(s.on && v && v.settings.camMode) }; } } catch (e) { /* none */ } return null; };
  const faceCamOn = () => { const s = fcStatus(); return !!(s && s.live); };
  function fcCommand(c) {
    const f = FCC(), v = vt();
    if (f && typeof f.command === 'function') { try { return f.command(c, v || undefined); } catch (e) { return null; } }
    if ('faceCam' in c) { if (f && v && typeof f.go === 'function') { try { f.go(v, !!c.faceCam); } catch (e) { press('#fcGo'); } } else press('#fcGo'); }
    return fcStatus();
  }
  function setFaceCam(on) {
    if (!hasFaceCam()) return false;
    if (faceCamOn() === !!on) return true;
    fcCommand({ faceCam: !!on });
    return true;
  }
  function setFcPreset(p) {
    const f = FCC(); if (!f || typeof f.command !== 'function') { say('Face Cam presets come with the newer Face Cam build.'); return; }
    const r = fcCommand({ preset: p }); say('Face Cam preset: ' + ((r && r.preset) || p) + (r && r.live ? '.' : ' (applies when Face Cam is on).'));
  }
  function setFaceMoves(on, sens) {
    if (on !== undefined) pref.faceMoves = !!on;
    if (sens !== undefined) pref.faceSens = Math.min(2, Math.max(0.5, Math.round(Number(sens) * 20) / 20 || 1));
    save(); const v = vt(); if (v) { v.claim(); v.sendAvatar(); }
  }
  function ensureMask() { const v = vt(); if (v && !v.settings.mask) v.setCharacter('mask'); }

  function step(k, val) {
    const v = vt(); if (!v) return;
    switch (k) {
      case 'on': if (!!v.live.on !== !!val) v.setOn(!!val); break;
      case 'mode': ensureMask(); v.setMode(val); break;
      case 'maskStyle': ensureMask(); v.setMaskStyle(val); break;
      case 'maskBg': ensureMask(); if (window.VTLogic.maskBgKnown(val)) v.setMaskBg(val); break;
      case 'camMode': if (!!v.settings.camMode !== !!val) v.setCamMode(!!val); break;
      case 'faceCam': setFaceCam(val); break;
      case 'camModeIfNoFaceCam': if (!hasFaceCam()) { ensureMask(); if (!v.settings.camMode) v.setCamMode(true); } break;
      case 'handFx': setHandFx(val); break;
      case 'handKind': setHandKind(val); break;
      case 'shuffle': if (!!v.settings.shuffle !== !!val) v.setShuffle(!!val); break;
      case 'strobe': setStrobe(val); break;
      case 'galaxy': setGalaxy(val); break;
      case 'safe': if (!val && pref.safe) safeOff(true); break;
      default: break;
    }
  }
  function runPreset(id) {
    const p = K.PRESETS[id]; if (!p) return;
    for (const [k, val] of p.steps) { try { step(k, val); } catch (e) { /* the next step */ } }
    say(p.label + ' is on.');
  }

  // ---------------------------------------------------------------- safe mode
  function safeOn(auto) {
    const v = vt(); if (!v || pref.safe) return;
    const plan = K.safePlan(v.settings, { strobe: lit('#dkStrobe') });
    pref.safe = { snap: plan.snap, at: Date.now(), auto: !!auto }; save();
    const p = plan.patch;
    if ('maskBg' in p) step('maskBg', p.maskBg);
    if ('shuffle' in p) step('shuffle', p.shuffle);
    if ('maskCam' in p && typeof v.setSmartCam === 'function') v.setSmartCam(false);
    if ('galaxyOn' in p) setGalaxy(false);
    if ('handKind' in p) setHandKind(p.handKind);
    if ('strobe' in p) setStrobe(false);
    S.auto.safe = true;
    try { v.claim(); v.sendAvatar(); } catch (e) { /* the next message carries the gift cap */ }
    say(auto ? 'AUTO SAFE: frames dropped, the light look is on. SAFE MODE again = your look back.' : 'SAFE MODE: the light look is on. Press again for your look back.');
  }
  function safeOff(quiet) {
    const v = vt(), s = pref.safe; if (!v || !s) return;
    const q = s.snap || {};
    if ('maskBg' in q) step('maskBg', q.maskBg);
    if ('shuffle' in q) step('shuffle', q.shuffle);
    if ('maskCam' in q && typeof v.setSmartCam === 'function') v.setSmartCam(!!q.maskCam);
    if ('galaxyOn' in q) setGalaxy(!!q.galaxyOn);
    if ('handKind' in q) setHandKind(q.handKind);
    if ('strobe' in q) setStrobe(!!q.strobe);
    pref.safe = null; save(); S.auto = { lowN: 0, okN: 0, safe: false };
    try { v.claim(); v.sendAvatar(); } catch (e) { /* the next message drops the gift cap */ }
    if (!quiet) say('Your look is back.');
  }

  // ---------------------------------------------------------------- WORLD PREWARM: the 3D worlds made on the avatar page before he goes live
  // (js/v9/world-prewarm.js there). Sent on its own socket (as the show pack's board does) once the avatar page answers, and again
  // when it answers with nothing warmed (it was reloaded). What: HATTER SHOW's world + the 3D world picked now.
  const PWS = { sock: null, sentFor: 0 };
  function sockSend(o) {
    const s = PWS.sock;
    if (s && s.readyState === 1) { s.send(JSON.stringify(o)); return true; }
    if (!s || s.readyState > 1) { try { PWS.sock = new WebSocket('ws://' + location.host + '/ws'); PWS.sock.addEventListener('open', () => { try { PWS.sock.send(JSON.stringify(o)); } catch (e) { /* next second */ } }); } catch (e) { PWS.sock = null; } }
    return false;
  }
  function prewarmWorlds() {
    const v = vt(); const want = [];
    for (const p of Object.values(K.PRESETS)) for (const [k, val] of p.steps) if (k === 'maskBg' && /3d$/.test(val)) want.push(val);
    if (v && /3d$/.test(v.settings.maskBg || '')) want.push(v.settings.maskBg);
    return Array.from(new Set(want));
  }
  function prewarmTick(fps) {
    const v = vt(); if (!v || !(fps > 0)) return;
    const pw = v.st.maskAck && v.st.maskAck.prewarm, asked = (pw && (pw.done.length + pw.failed.length + pw.queue.length + (pw.busy ? 1 : 0))) || 0;
    const want = prewarmWorlds().filter((id) => id !== v.settings.maskBg);
    if (!want.length) return;
    const missing = !pw ? want : want.filter((id) => !pw.done.includes(id) && !pw.failed.includes(id) && !pw.queue.includes(id) && pw.busy !== id);
    if (!missing.length) return;
    if (performance.now() - PWS.sentFor < 10000) return;      // (asked: give it 10 s to say so before asking again)
    PWS.sentFor = performance.now(); sockSend({ t: 'show-prewarm', worlds: missing });
    if (!asked) say('Warming the 3D worlds on the avatar (a few seconds, once), so switching on air is instant.');
  }

  // ---------------------------------------------------------------- reconnect the tracker
  function reconnect() {
    const fr = $('trk'); if (!fr) return;
    let t = null; try { t = fr.contentWindow && fr.contentWindow.__tracker; } catch (e) { t = null; }
    S.rc = { at: performance.now(), hard: false };
    try { if (t && typeof t.applySource === 'function') t.applySource(); } catch (e) { /* the hard way below */ }
    say('Reconnecting the tracker ...');
    setTimeout(() => {
      const l = K.trackerLine(vt() ? vt().tracker() : null);
      if (l.level === 'ok') { say('Tracker back: ' + l.text + '.'); S.rc = null; return; }
      S.rc = { at: performance.now(), hard: true };
      try { fr.contentWindow.location.reload(); } catch (e) { fr.src = fr.src; }
      say('Tracker restarted (about 5 seconds). Keep your phone app open.');
      setTimeout(() => { S.rc = null; }, 8000);
    }, 4000);
  }

  // ---------------------------------------------------------------- the page
  const CSS = `
#shBtn { align-self: stretch; min-width: 86px; margin-right: 6px; border-radius: 9px; border: 2px solid #e0283a; background: linear-gradient(180deg, #3a0c13, #1a0608); color: #fff; font: 800 15px/1 var(--label, "Chakra Petch", Bahnschrift, sans-serif); letter-spacing: .16em; cursor: pointer; box-shadow: 0 0 14px rgba(224, 40, 58, .35); }
#shBtn small { display: block; font: 600 9px/1 var(--num, Bahnschrift, sans-serif); letter-spacing: .06em; opacity: .7; margin-top: 3px; }
#shBtn:hover { background: #4a0f18; }
#shFloat { position: fixed; right: 12px; bottom: 12px; z-index: 45; }
#shTab { position: fixed; inset: 0; z-index: 46; display: flex; flex-direction: column; gap: 8px; padding: 10px 14px; overflow: auto; background: radial-gradient(120% 80% at 50% 0%, #1c0f0c 0%, #0b0706 62%, #050303 100%); color: #f3e7e1; font-family: "DK Chakra Petch", "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif; }
#shTab[hidden] { display: none; }
#shTab * { box-sizing: border-box; }
#shTab .sh-top { display: flex; align-items: center; gap: 12px; }
#shTab .sh-title { font: 800 22px/1 Bahnschrift, "DK Chakra Petch", sans-serif; letter-spacing: .3em; color: #fff; text-shadow: 0 0 12px rgba(224, 40, 58, .6); }
#shTab .sh-title b { color: #e0283a; }
#shTab .sh-say { flex: 1; font-size: 13px; color: #d9c7bf; min-height: 16px; }
#shTab .sh-close { height: 34px; padding: 0 14px; border-radius: 8px; border: 1px solid #6b2a2a; background: #1a0d0b; color: #fff; font: 700 12px/1 inherit; letter-spacing: .08em; cursor: pointer; text-transform: uppercase; }
#shTab .sh-row { display: grid; gap: 8px; }
#shTab .sh-hud { grid-template-columns: 1.1fr 1.6fr 1.15fr 1fr; }
#shTab .sh-card { position: relative; border: 1px solid rgba(255, 226, 214, .13); border-radius: 10px; background: linear-gradient(180deg, rgba(255, 238, 230, .045), rgba(255, 238, 230, .015)); padding: 8px 10px; }
#shTab .sh-card::before, #shTab .sh-card::after { content: ""; position: absolute; width: 10px; height: 10px; border: 2px solid #c9c2bf; opacity: .55; }
#shTab .sh-card::before { left: -1px; top: -1px; border-right: 0; border-bottom: 0; border-radius: 10px 0 0 0; }
#shTab .sh-card::after { right: -1px; bottom: -1px; border-left: 0; border-top: 0; border-radius: 0 0 10px 0; }
#shTab .sh-h { font: 700 10px/1 Bahnschrift, sans-serif; letter-spacing: .22em; text-transform: uppercase; color: #a8958d; margin-bottom: 6px; display: flex; justify-content: space-between; gap: 8px; }
#shTab .sh-big { font: 800 40px/1 Bahnschrift, sans-serif; letter-spacing: .02em; }
#shTab .sh-big small { font-size: 13px; color: #a8958d; margin-left: 6px; letter-spacing: .1em; }
#shTab [data-l="ok"] { color: #f4f1ee; } #shTab [data-l="warn"] { color: #ffb347; } #shTab [data-l="bad"] { color: #ff3b4e; } #shTab [data-l="off"] { color: #6e625d; }
#shTab .sh-dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 7px; background: #6e625d; vertical-align: 1px; }
#shTab .sh-dot[data-l="ok"] { background: #e0283a; box-shadow: 0 0 8px #e0283a; } #shTab .sh-dot[data-l="warn"] { background: #ffb347; } #shTab .sh-dot[data-l="bad"] { background: #ff3b4e; animation: shBlink .7s steps(2) infinite; }
@keyframes shBlink { 50% { opacity: .2; } }
#shTab canvas.sh-meter { width: 100%; height: 44px; display: block; }
#shTab .sh-line { font-size: 12.5px; color: #d9c7bf; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#shTab .sh-b { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 48px; padding: 6px 8px; border-radius: 9px; border: 1px solid rgba(255, 226, 214, .18); background: rgba(255, 238, 230, .05); color: #f3e7e1; font: 800 13px/1.05 "DK Chakra Petch", "Chakra Petch", Bahnschrift, sans-serif; letter-spacing: .08em; text-transform: uppercase; cursor: pointer; text-align: center; }
#shTab .sh-b small { font: 500 10px/1.15 "DK Chakra Petch", "Chakra Petch", sans-serif; letter-spacing: .02em; text-transform: none; color: #b5a39b; }
#shTab .sh-b kbd { position: absolute; right: 5px; top: 4px; font: 700 9px/1 Bahnschrift, monospace; color: #8d7d76; }
#shTab .sh-b:hover:not(:disabled) { border-color: #e0283a; background: rgba(224, 40, 58, .12); }
#shTab .sh-b.on { border-color: #e0283a; background: linear-gradient(180deg, #5a0d16, #2a070b); color: #fff; box-shadow: 0 0 12px rgba(224, 40, 58, .45), inset 0 0 0 1px rgba(255, 255, 255, .08); }
#shTab .sh-b.on small { color: #ffd9d9; }
#shTab .sh-b:disabled { opacity: .35; cursor: not-allowed; }
#shTab .sh-b.big { min-height: 64px; font-size: 16px; }
#shTab .sh-b.hot { border-color: #e0283a; }
#shTab .sh-b.chrome { background: linear-gradient(180deg, #e9e4e1, #8f8885); color: #120b09; border-color: #fff; }
#shTab .sh-b.chrome small { color: #2a1d19; }
#shTab .sh-b.safe.on { background: linear-gradient(180deg, #ffb347, #a8610b); color: #120b09; border-color: #ffd28f; box-shadow: 0 0 16px rgba(255, 179, 71, .5); }
#shTab .sh-b.safe.on small { color: #2a1406; }
#shTab .sh-b.pulse { animation: shPulse .9s ease-in-out infinite; }
@keyframes shPulse { 50% { box-shadow: 0 0 22px rgba(255, 59, 78, .9); border-color: #ff3b4e; } }
#shTab .sh-g { display: grid; gap: 6px; }
#shTab .sh-g.c3 { grid-template-columns: repeat(3, 1fr); } #shTab .sh-g.c4 { grid-template-columns: repeat(4, 1fr); } #shTab .sh-g.c5 { grid-template-columns: repeat(5, 1fr); } #shTab .sh-g.c6 { grid-template-columns: repeat(6, 1fr); }
#shTab .sh-g.auto { grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); }
#shTab .sh-mid { grid-template-columns: 1fr 1fr; }
#shTab .sh-low { grid-template-columns: 1.25fr 1fr; }
#shTab .sh-sw { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #d9c7bf; cursor: pointer; background: none; border: 0; padding: 4px 0; }
#shTab .sh-sw i { width: 30px; height: 16px; border-radius: 8px; border: 1px solid #4a2c28; background: #1a1110; position: relative; }
#shTab .sh-sw i::after { content: ""; position: absolute; left: 2px; top: 2px; width: 10px; height: 10px; border-radius: 50%; background: #6f625e; transition: left .12s; }
#shTab .sh-sw[aria-checked="true"] i { background: #5a0b13; border-color: #e0283a; } #shTab .sh-sw[aria-checked="true"] i::after { left: 16px; background: #fff; }
#shTab .sh-setup { margin-top: 6px; }
#shTab .sh-setup .hc { max-width: none; }
#shTab .sh-note { font-size: 11px; color: #8d7d76; margin-top: 4px; }
@media (max-height: 820px) { #shTab { gap: 5px; padding: 6px 10px; } #shTab .sh-card { padding: 5px 8px; } #shTab .sh-b { min-height: 38px; padding: 4px 6px; font-size: 12px; } #shTab .sh-b.big { min-height: 46px; font-size: 14px; } #shTab .sh-b small { font-size: 9px; } #shTab .sh-big { font-size: 30px; } #shTab canvas.sh-meter { height: 30px; } #shTab .sh-h { margin-bottom: 4px; } #shTab .sh-fcp .sh-b, #shTab .sh-sens .sh-b { min-height: 24px; } }
#shTab .sh-fcp { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-size: 12px; color: #d9c7bf; } #shTab .sh-fcp span { flex: 1; } #shTab .sh-fcp .sh-b { min-height: 28px; padding: 0 12px; font-size: 11px; }
#shTab .sh-sens { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-size: 12px; color: #d9c7bf; }
#shTab .sh-sens span { flex: 1; } #shTab .sh-sens .sh-b { min-height: 28px; width: 34px; padding: 0; font-size: 16px; } #shTab .sh-sens b { font: 700 13px/1 Bahnschrift, sans-serif; min-width: 80px; text-align: center; }`;

  function build() {
    const st = mk('style'); st.id = 'shCss'; st.textContent = CSS; document.head.appendChild(st);
    const tab = mk('section'); tab.id = 'shTab'; tab.hidden = true; tab.setAttribute('role', 'dialog'); tab.setAttribute('aria-label', 'SHOW tab');
    tab.innerHTML = `
<div class="sh-top"><div class="sh-title">SH<b>O</b>W</div><button class="sh-b" id="shCheck" type="button" style="min-height:34px;padding:0 14px">Show check<small>GO / NO-GO</small></button><div class="sh-say" id="shSay">Everything live, one click each. F9 opens and closes this.</div><button class="sh-close" id="shClose" type="button">Back to the board &middot; F9</button></div>
<div class="sh-row sh-hud">
  <div class="sh-card"><div class="sh-h"><span>Avatar</span><span id="shRes"></span></div><div class="sh-big" id="shFps" data-l="off">-<small>FPS</small></div><div class="sh-line" id="shMs">frame -</div></div>
  <div class="sh-card"><div class="sh-h"><span>Performance &middot; last 60 s</span><span id="shPerfTag"></span></div><canvas class="sh-meter" id="shMeter" width="600" height="88"></canvas><div class="sh-line" id="shPerfLine">50+ fps = smooth &middot; under 40 = press SAFE MODE</div></div>
  <div class="sh-card"><div class="sh-h"><span>Tracker</span><span id="shSrc">-</span></div><div class="sh-line" style="font-size:15px;margin-top:0"><i class="sh-dot" id="shTrkDot" data-l="off"></i><b id="shTrk">Starting</b></div><div class="sh-line" id="shTrk2"></div><button class="sh-b" id="shReconnect" type="button" style="min-height:34px;margin-top:6px;width:100%">Reconnect tracker<small>one click: source again, then a restart</small></button></div>
  <div class="sh-card"><div class="sh-h"><span>Safety</span></div><button class="sh-b safe big" id="shSafe" type="button" style="width:100%">Safe mode<small>light look when frames drop</small></button><button class="sh-sw" id="shAuto" type="button" role="switch" aria-checked="false"><i></i>Auto safe (under 40 fps for 5 s)</button></div>
</div>
<div class="sh-card"><div class="sh-h"><span>Presets &middot; one click</span><span id="shPresetNow"></span></div><div class="sh-g c3" id="shPresets"></div></div>
<div class="sh-row sh-mid">
  <div class="sh-card"><div class="sh-h"><span>Mask</span><span id="shMaskNow"></span></div><div class="sh-g c5" id="shMasks"></div></div>
  <div class="sh-card"><div class="sh-h"><span>World &middot; music-reactive</span><span id="shWorldNow"></span></div><div class="sh-g auto" id="shWorlds"></div></div>
</div>
<div class="sh-row sh-low">
  <div class="sh-card"><div class="sh-h"><span>Show moments</span><span>the keys still work</span></div><div class="sh-g c6" id="shMoments"></div><div class="sh-g c5" id="shPins" style="margin-top:6px"></div></div>
  <div class="sh-card"><div class="sh-h"><span>Hands &middot; Face</span><span id="shHandNow"></span></div>
    <div class="sh-g c4" id="shHands"></div>
    <div class="sh-g c4" id="shFace" style="margin-top:6px"></div>
    <div class="sh-setup" id="shSetup" hidden></div>
    <div class="sh-note" id="shFaceNote"></div></div>
</div>`;
    document.body.appendChild(tab);
    // the SHOW button: on the board's top bar (before its tools), else floating
    const btn = mk('button'); btn.id = 'shBtn'; btn.type = 'button'; btn.innerHTML = 'SHOW<small>F9</small>'; btn.title = 'The SHOW tab: every live control, one click each (F9)';
    btn.addEventListener('click', () => toggle());
    const tools = document.querySelector('#bd .bd-tools');
    if (tools && tools.parentNode) tools.parentNode.insertBefore(btn, tools); else { btn.id = 'shBtn'; const f = mk('div'); f.id = 'shFloat'; f.appendChild(btn); document.body.appendChild(f); }

    $('shClose').addEventListener('click', () => toggle(false));
    $('shCheck').addEventListener('click', check);
    $('shReconnect').addEventListener('click', reconnect);
    $('shSafe').addEventListener('click', () => (pref.safe ? safeOff() : safeOn(false)));
    $('shAuto').addEventListener('click', () => { pref.auto = !pref.auto; save(); say(pref.auto ? 'AUTO SAFE is on: under 40 fps for 5 seconds puts the light look on by itself.' : 'AUTO SAFE is off.'); paint(); });
    const B = (host, o) => { const b = mk('button', 'sh-b' + (o.cls ? ' ' + o.cls : '')); b.type = 'button'; b.innerHTML = '<span></span>' + (o.sub ? '<small></small>' : '') + (o.key ? '<kbd></kbd>' : ''); b.firstChild.textContent = o.label; if (o.sub) b.querySelector('small').textContent = o.sub; if (o.key) b.querySelector('kbd').textContent = o.key; if (o.id) b.id = o.id; b.addEventListener('click', o.go); host.appendChild(b); return b; };
    // THE HATTER COUNTDOWN (Dec 12): ONE press starts the show opening (the same as the SHOW card's Start countdown, its length
    // from the minutes box there, 0.5 = 30 s); a second press stops it. Zero -> the opening sting -> the live Mask on black.
    B($('shPresets'), { id: 'shCountdown', label: 'Countdown', sub: 'start the show opening', cls: 'big hot', go: () => { const b = $('showStart'); if (b && !b.disabled) { const was = b.textContent === 'Stop the countdown'; b.click(); say(was ? 'Countdown stopped.' : 'Countdown started: the Hatter sleeps on the tubes. Zero = the opening, then the live Mask on black.'); } else say('The countdown needs the Mask ON (and Camera mode off).'); } });
    for (const [id, p] of Object.entries(K.PRESETS)) B($('shPresets'), { id: 'shP-' + id, label: p.label, sub: p.sub, cls: 'big' + (id === 'hatter' ? ' hot' : id === 'chill' ? ' chrome' : ''), go: () => runPreset(id) });
    const L = window.VTLogic;
    for (const m of K.offered(K.MASKS, (id) => !L || L.maskStylesOffered().includes(id))) B($('shMasks'), { id: 'shM-' + m.id, label: m.label, go: () => step('maskStyle', m.id) });
    for (const w of K.offered(K.WORLDS, (id) => !L || L.maskBgKnown(id))) B($('shWorlds'), { id: 'shW-' + w.id, label: w.label, sub: w.kind === '3d' ? '3D' : w.kind === '2d' ? 'world' : '', go: () => step('maskBg', w.id) });
    for (const m of K.MOMENTS) B($('shMoments'), { id: 'shMo-' + m.id, label: m.label, key: m.key, cls: m.id === 'drop' || m.id === 'clip' ? 'hot' : '', go: () => { if (!press(m.sel)) say(m.label + ' is not ready right now (' + whyOff(m.sel) + ').'); } });
    B($('shHands'), { id: 'shHandFx', label: 'Hand FX', sub: 'on / off', go: () => { const v = vt(); if (v) setHandFx(!v.settings.handFx); } });
    B($('shHands'), { id: 'shHandPow', label: 'Powers', sub: 'gestures fire', go: () => setHandKind('powers') });
    B($('shHands'), { id: 'shHandPart', label: 'Particle', sub: 'Particle Play', go: () => setHandKind('particle') });
    B($('shHands'), { id: 'shHandSetup', label: 'Hands setup', sub: 'remap · rave · glove', go: () => setup('hands') });
    B($('shFace'), { id: 'shFaceCam', label: 'Face Cam', sub: 'your real face + powers', go: () => { if (!setFaceCam(!faceCamOn())) say('Face Cam is not in this build yet.'); } });
    { const w = mk('div', 'sh-fcp'); w.id = 'shFcPresets'; w.innerHTML = '<span>Face Cam look</span>'; $('shFace').after(w);
      for (const [id, label] of FC_PRESETS) { const b = mk('button', 'sh-b', label); b.type = 'button'; b.id = 'shFcP-' + id; b.addEventListener('click', () => { setFcPreset(id); paint(); }); w.appendChild(b); } }
    B($('shFace'), { id: 'shFaceSetup', label: 'Face setup', sub: 'triggers · tongue', go: () => setup('face') });
    B($('shHands'), { id: 'shCrowd', label: 'Crowd powers', sub: 'gifts + like storms fire them', cls: 'hot', go: () => { pref.crowd = !pref.crowd; save(); const v = vt(); if (v) { v.claim(); v.sendAvatar(); } say(pref.crowd ? 'CROWD POWERS on: a gift or a like storm fires one of your hand powers (needs Hand FX on, Powers).' : 'Crowd powers off.'); paint(); } });
    B($('shFace'), { id: 'shFaceMoves', label: 'Face moves', sub: 'wink · brows · tongue · NOPE', cls: 'hot', go: () => { setFaceMoves(!pref.faceMoves); say(pref.faceMoves ? 'FACE MOVES on: wink, brows up, big smile, cheek puff, tongue, sneer, mouth O, head shake (NOPE), nod (APPROVED).' : 'Face moves off.'); paint(); } });
    { const w = mk('div', 'sh-sens'); w.innerHTML = '<span>Face moves sensitivity</span><button type="button" class="sh-b" id="shFmLess">-</button><b id="shFmSens">1.00</b><button type="button" class="sh-b" id="shFmMore">+</button>'; $('shFace').after(w);
      $('shFmLess').addEventListener('click', () => { setFaceMoves(undefined, pref.faceSens - 0.25); paint(); });
      $('shFmMore').addEventListener('click', () => { setFaceMoves(undefined, pref.faceSens + 0.25); paint(); }); }
    B($('shFace'), { id: 'shCamMode', label: 'Camera mode', sub: 'real face, effects only', go: () => { const v = vt(); if (v) { ensureMask(); v.setCamMode(!v.settings.camMode); } } });
    S.built = true;
  }
  // SHOW CHECK (an extra): one click, GO or what to fix (read from the board's own status lights, the tracker and the avatar's answer)
  function check() {
    const v = vt(); if (!v) return;
    const s = (id) => { const e = $(id); return e ? e.dataset.s || 'off' : 'off'; };
    const k = v.st.maskAck, fps = S.ring.length ? S.ring[S.ring.length - 1] : 0;
    const r = K.showCheck({ on: !!v.live.on, fps, tracker: K.trackerLine(v.tracker()), link: s('dkStLink'), obs: s('dkStObs'), music: s('dkStMusic'), maskErr: v.settings.mask && k && k.error && k.error !== 'loading' ? k.error : '' });
    const bad = r.items.filter((it) => !it.ok);
    S.check = { at: performance.now(), r };
    say(r.all ? 'GO: avatar, frames, tracking, LIVE Link, OBS and music are all good.' : (r.go ? 'GO, but: ' : 'NOT YET: ') + bad.map((it) => it.label + ' - ' + it.fix).join('  |  '));
    paint();
  }
  function whyOff(sel) { const e = document.querySelector(sel); return !e ? 'not in this build' : (e.title || e.getAttribute('data-why') || 'greyed on the board').slice(0, 80); }
  // the setup cards are the window's own (the Hands card, the Face Cam card): moved in while the SHOW tab shows them, put back after
  function setup(which) {
    const box = $('shSetup'), id = which === 'hands' ? 'handsCard' : 'faceCamCard', el = $(id);
    if (!el) { say(which === 'hands' ? 'The Hands card is not in this build.' : 'Face setup comes with the Face Cam build.'); return; }
    if (S.setupOpen === id) { putBack(); return; }
    putBack();
    S.homes[id] = { parent: el.parentNode, next: el.nextSibling, hidden: el.hidden };
    box.appendChild(el); el.hidden = false; box.hidden = false; S.setupOpen = id;
  }
  function putBack() {
    const id = S.setupOpen; if (!id) return; const el = $(id), h = S.homes[id];
    if (el && h && h.parent) { h.parent.insertBefore(el, h.next && h.next.parentNode === h.parent ? h.next : null); el.hidden = h.hidden; }
    S.setupOpen = ''; $('shSetup').hidden = true;
  }
  function say(t) { S.say = t; S.sayUntil = performance.now() + 5000; const e = $('shSay'); if (e) e.textContent = t; }
  function toggle(on) {
    if (!S.built) return;
    const want = on === undefined ? $('shTab').hidden : !!on;
    if (!want) putBack();
    $('shTab').hidden = !want; S.open = want;
    if (want) paint();
  }

  // ---------------------------------------------------------------- once a second: the health, the auto safe; twice a second: the lights
  function meter(c, ring) {
    const g = c.getContext('2d'), w = c.width, h = c.height; g.clearRect(0, 0, w, h);
    const y = (f) => h - 4 - Math.min(1, f / 70) * (h - 8);
    g.strokeStyle = 'rgba(255,226,214,.12)'; g.lineWidth = 1; for (const f of [30, 60]) { g.beginPath(); g.moveTo(0, y(f)); g.lineTo(w, y(f)); g.stroke(); }
    g.strokeStyle = 'rgba(255,179,71,.45)'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(0, y(40)); g.lineTo(w, y(40)); g.stroke(); g.setLineDash([]);
    if (ring.length < 2) return;
    const dx = w / 59;
    g.beginPath(); ring.forEach((f, i) => { const X = w - (ring.length - 1 - i) * dx; if (i) g.lineTo(X, y(f)); else g.moveTo(X, y(f)); });
    g.lineTo(w, h); g.lineTo(w - (ring.length - 1) * dx, h); g.closePath();
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(224,40,58,.55)'); gr.addColorStop(1, 'rgba(224,40,58,0)'); g.fillStyle = gr; g.fill();
    g.beginPath(); ring.forEach((f, i) => { const X = w - (ring.length - 1 - i) * dx; if (i) g.lineTo(X, y(f)); else g.moveTo(X, y(f)); });
    g.strokeStyle = '#ff4a5c'; g.lineWidth = 2.5; g.stroke();
  }
  function second() {
    const v = vt(); if (!v) return;
    const fps = v.live.on && Number(v.st.ackFps) > 0 && performance.now() - (v.st.ackAt || -1e9) < 4000 ? Number(v.st.ackFps) : 0;
    S.ring = K.pushRing(S.ring, fps, 60);
    try { prewarmTick(fps); } catch (e) { /* the world warms when picked, as before */ }
    const r = K.autoSafe(S.auto, fps);
    S.auto = r.state;
    if (r.act === 'apply') { if (pref.auto) safeOn(true); else { S.auto.safe = false; S.suggest = performance.now(); say('FRAMES ARE DROPPING (under 40 fps). Press SAFE MODE for the light look.'); } }
    if (S.open) paint();
  }
  function paint() {
    const v = vt(); if (!v || !S.built) return;
    const C = (el, c, on) => { if (el) el.classList.toggle(c, !!on); };
    const fps = S.ring.length ? S.ring[S.ring.length - 1] : 0, lv = K.fpsLevel(fps);
    const fe = $('shFps'); fe.dataset.l = lv; fe.firstChild.textContent = fps > 0 ? String(Math.round(fps)) : '-';
    const ms = v.st.maskAck && Number(v.st.maskAck.drawMs);
    $('shMs').textContent = (fps > 0 ? 'frame ' + (1000 / fps).toFixed(1) + ' ms' : 'avatar off or not linked') + (ms > 0 ? ' · Mask draws in ' + ms.toFixed(1) + ' ms' : '');
    const k = v.st.maskAck; $('shRes').textContent = k && k.w ? k.w + '×' + k.h : '';
    meter($('shMeter'), S.ring);
    const low = S.ring.slice(-60).filter((f) => f > 0), mn = low.length ? Math.min(...low) : 0;
    { const pw = v.st.maskAck && v.st.maskAck.prewarm; $('shPerfTag').textContent = (low.length ? 'low ' + Math.round(mn) : '') + (pw ? (pw.busy ? ' · warming ' + pw.busy : pw.done.length ? ' · 3D warm: ' + pw.done.join(', ') : '') : ''); }
    $('shPerfLine').textContent = lv === 'bad' ? 'Frames are dropping: press SAFE MODE (one click back).' : lv === 'warn' ? 'A little slow. SAFE MODE if it stays here.' : '50+ fps = smooth · under 40 = press SAFE MODE';
    const tl = K.trackerLine(v.tracker());
    $('shTrkDot').dataset.l = tl.level; $('shTrk').textContent = S.rc ? (S.rc.hard ? 'Restarting ...' : 'Reconnecting ...') : tl.text; $('shSrc').textContent = tl.source;
    $('shTrk2').textContent = tl.phone ? (tl.phone.device || 'phone') + (tl.hands ? ' · hands ' + tl.hands + ' fps' : '') + (Number.isFinite(tl.phone.battery) ? ' · ' + Math.round(tl.phone.battery) + '°C' : '') + (tl.phone.plugged === false ? ' · ON BATTERY' : '') : tl.level === 'bad' ? 'No picture: press Reconnect.' : '';
    C($('shReconnect'), 'pulse', tl.level === 'bad' && !S.rc);
    const sb = $('shSafe'); C(sb, 'on', !!pref.safe); C(sb, 'pulse', !pref.safe && (lv === 'bad' || performance.now() - (S.suggest || -1e9) < 15000));
    sb.firstChild.textContent = pref.safe ? 'SAFE MODE ON' : 'SAFE MODE'; sb.querySelector('small').textContent = pref.safe ? 'press for your look back' : 'light look when frames drop';
    $('shAuto').setAttribute('aria-checked', String(!!pref.auto));
    const pn = K.presetNow(v.settings, { faceCam: faceCamOn(), hasFaceCam: hasFaceCam() });
    for (const id of Object.keys(K.PRESETS)) C($('shP-' + id), 'on', pn === id);
    $('shPresetNow').textContent = pn ? 'on now: ' + K.PRESETS[pn].label : '';
    for (const m of K.MASKS) C($('shM-' + m.id), 'on', v.settings.mask && v.settings.maskStyle === m.id);
    for (const w of K.WORLDS) C($('shW-' + w.id), 'on', v.settings.mask && v.settings.maskBg === w.id);
    $('shMaskNow').textContent = v.settings.mask ? '' : 'a hero is on: a pick switches to the Mask';
    $('shWorldNow').textContent = v.settings.camMode ? 'camera mode: no world' : '';
    for (const m of K.MOMENTS) { const b = $('shMo-' + m.id), src = document.querySelector(m.sel); if (b) { b.disabled = !src || !!src.disabled; C(b, 'on', K.litOf(src)); b.title = b.disabled ? whyOff(m.sel) : ''; } }
    C($('shHandFx'), 'on', !!v.settings.handFx);
    C($('shHandPow'), 'on', v.settings.handFx && v.settings.handFxKind !== 'particle'); C($('shHandPart'), 'on', v.settings.handFx && v.settings.handFxKind === 'particle');
    C($('shHandSetup'), 'on', S.setupOpen === 'handsCard'); C($('shFaceSetup'), 'on', S.setupOpen === 'faceCamCard');
    const fc = hasFaceCam(); $('shFaceCam').disabled = !fc; C($('shFaceCam'), 'on', faceCamOn());
    { const st = fcStatus(), cmd = !!(FCC() && typeof FCC().command === 'function'); for (const [id] of FC_PRESETS) { const b = $('shFcP-' + id); b.disabled = !cmd; C(b, 'on', !!(st && st.preset === id)); } } $('shFaceSetup').disabled = !$('faceCamCard');
    $('shFaceNote').textContent = fc ? '' : 'Face Cam (your real face) arrives with the Face Cam build. Face moves work on the Mask now.';
    C($('shCamMode'), 'on', !!v.settings.camMode); C($('shFaceMoves'), 'on', !!pref.faceMoves); $('shFmSens').textContent = pref.faceSens.toFixed(2) + (pref.faceSens > 1 ? ' easier' : pref.faceSens < 1 ? ' harder' : '');
    { const fs = v.st.maskAck && v.st.maskAck.faceMoves; $('shFaceMoves').querySelector('small').textContent = pref.faceMoves && fs && fs.on ? (fs.fired ? fs.fired + ' fired · last ' + fs.last : 'on · waiting for a face') : 'wink · brows · tongue · NOPE'; } C($('shCrowd'), 'on', !!pref.crowd);
    const ck = S.check && performance.now() - S.check.at < 30000 ? S.check.r : null, cb = $('shCheck'); C(cb, 'on', !!(ck && ck.all)); cb.querySelector('small').textContent = ck ? (ck.all ? 'GO' : ck.go ? 'GO, with warnings' : 'NOT YET') : 'GO / NO-GO';
    $('shHandNow').textContent = v.settings.handFx ? (v.settings.handFxKind === 'particle' ? 'Particle Play' : 'Hand powers') : 'hand FX off';
    // the pinned sounds (the board's own pins)
    const pins = Array.from(document.querySelectorAll('#bdPins .bd-sfx')).slice(0, 5), box = $('shPins');
    if (box.childElementCount !== pins.length || pins.some((p, i) => box.children[i].dataset.t !== p.textContent)) {
      box.textContent = '';
      pins.forEach((p, i) => { const b = mk('button', 'sh-b'); b.type = 'button'; b.dataset.t = p.textContent; b.innerHTML = '<span></span><small>sound</small><kbd></kbd>'; b.firstChild.textContent = (p.getAttribute('aria-label') || (p.querySelector('span') || p).textContent || 'Sound').replace(/\s+/g, ' ').trim().slice(0, 18); b.querySelector('kbd').textContent = String((i + 1) % 10); b.addEventListener('click', () => p.click()); box.appendChild(b); });
    }
    if (performance.now() > S.sayUntil) $('shSay').textContent = pref.safe ? 'SAFE MODE is on (the light look). Press it again for your look back.' : 'Everything live, one click each. F9 opens and closes this.';
  }

  window.VTShowTab = {
    /** the avatar message: Crowd powers (only with the hand powers on; no field = off) */
    fields(m) {
      if (!m) return m;
      if (pref.crowd && m.handFx && m.handFxKind !== 'particle') m.crowdPowers = true;
      if (pref.safe) m.giftCap = K.SAFE_GIFT_CAP;      // safe mode: at most 2 gift effects drawn at once
      if (pref.faceMoves) { m.faceMoves = true; if (pref.faceSens !== 1) m.faceMovesSens = pref.faceSens; }
      return m;
    },
    setFaceMoves, setFaceCam,
    check,
    open: () => toggle(true), close: () => toggle(false), toggle, safeOn, safeOff, reconnect, runPreset, paint, second,
    state: () => ({ open: S.open, safe: pref.safe, auto: pref.auto, crowd: pref.crowd, faceMoves: pref.faceMoves, faceSens: pref.faceSens, ring: S.ring.slice(), setup: S.setupOpen || '' }),
  };
  function boot() {
    if (S.built) return true;
    if (!window.__vt) return false;
    if (!document.querySelector('#bd .bd-tools') && performance.now() < 9000) return false;      // wait a moment for the board
    build(); setInterval(second, 1000); setInterval(() => { if (S.open) paint(); }, 500);
    window.addEventListener('keydown', (e) => {
      const typing = window.VTDeck2Logic && window.VTDeck2Logic.typingIn ? window.VTDeck2Logic.typingIn(e.target) : /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
      if (e.code === K.KEY && !e.repeat && !typing) { e.preventDefault(); toggle(); }
      else if (e.code === 'Escape' && S.open && !typing) toggle(false);
    });
    return true;
  }
  const t = setInterval(() => { try { if (boot()) clearInterval(t); } catch (e) { clearInterval(t); window.__shBootError = String(e && e.stack || e); } }, 200);
})();
