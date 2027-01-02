// SHOW TAB (Dec 11, branch show-ui): the VTuber window's SHOW tab. One screen with every control he needs live, one click each:
//   HEALTH   the avatar page's frames a second (the meter: the last 60 s), the frame time, the tracker (phone or PC camera, live or
//            not, its rates, its heat) and RECONNECT (one click: the source again; still nothing after 4 s = the tracker reloaded)
//   SAFE     SAFE MODE (one click: the light look; again = his look back) and AUTO SAFE (on: frames under 24 for 5 s = safe mode by itself)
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
  let paintMode, faceRestAt=0,faceCancelAt=0,guide=null,rehearsal=null;
  const STORE = 'vt-showtab';
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const vt = () => window.__vt || null;
  // privateFit = the desk and its fitting tools. offlineFit = no audience (the 2.9 fitting only).
  // Show 3.1 (port 8797) has the desk AND the real audience: practice-only controls follow offlineFit.
  const show31 = location.host==='127.0.0.1:8797';
  const privateFit = ['127.0.0.1:18791','127.0.0.1:8797'].includes(location.host) && /^\?private29=[a-f0-9]{64}$/.test(location.search);
  const offlineFit = privateFit && !show31;
  // Gestures own spell casting. Audience events retain their own effects.
  let pref = { auto: true, safe: null, crowd: false, faceMoves: false, faceSens: 1 };
  try { pref = Object.assign(pref, JSON.parse(localStorage.getItem(STORE) || '{}') || {}); } catch (e) { /* defaults */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(pref)); return true; } catch (e) { return false; } };
  const fit=window.RVHandModes.fit(window.VTHandGestures.measure);
  const slot=()=>[1,2,3].includes(pref.hostSlot)?pref.hostSlot:1;
  // Who is hosting: three people, each with their own scan, hand size and posture. Names stay on this computer.
  const clean=s=>String(s??'').replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,16);
  const hostName=(n=slot())=>clean(pref.hostNames?.[n])||'Host '+n;
  const hostBusy=()=>fit.status(Date.now()).busy||!!guide?.active?.();
  // On a show a name asks first: the face, the hands and the magic on the stream change with it.
  let site=null,asked=null,news=null;
  const magicOf={};
  window.addEventListener('rv-site-monitor',e=>{site=e.detail||null;});
  const songPlays=()=>!!site&&Date.now()-site.at<12000&&(site.playerPlaying===true||site.song?.playback?.playing===true||site.song?.stage==='playing');
  const onShow=()=>{const s=vt()?.st?.srv;return s?.roomLive===true||s?.privateOutput===true||s?.privatePicture?.outputs==='active'||songPlays();};
  /** the question, or what the last press changed; '' after a few seconds */
  const hostNews=()=>{
    if(hostAsks())return 'Change to '+hostName(asked.n)+'? Viewers see it: the face, the hand size and the hand magic change. Press '+hostName(asked.n)+' once more.';
    return news&&Date.now()<news.until&&news.n===slot()?news.text:'';
  };
  const hostAsks=()=>asked&&Date.now()<asked.until?asked.n:0;
  function chooseHost(n){
    if(![1,2,3].includes(n)||hostBusy())return false;
    if(n===slot()){asked=null;return true;}
    const now=Date.now();
    if(onShow()){
      if(!asked||asked.n!==n||now>=asked.until){asked={n,at:now,until:now+7000};paint();return false;}
      if(now-asked.at<450)return false;             // a double click is one press
    }
    const v=vt(),from=slot(),had=v?.wantedHands?.()||'off',back=magicOf[n]||'off';
    asked=null;magicOf[from]=had;
    fit.cancel();clearTimeout(handTimer);faceCancelAt=faceRestAt;faceRestAt=0;pref.hostSlot=n;
    sessionOnly=!save();
    const wasOff=v?.settings?.handsOff===true;
    if(v?.hostHands)v.hostHands(back);else v?.chooseHandMode('off');
    v?.hostOff?.(from,n,wasOff);
    news=had!=='off'&&back==='off'&&!(v?.settings?.mask&&v.settings.camMode&&v.settings.groupCam)?{n,until:now+12000,text:'The hand magic is off for '+hostName(n)+'. Turn it on under Performance, Hand effects.'}:null;
    paint();
    return true;
  }
  function nameHost(n,name){
    if(![1,2,3].includes(n))return false;
    pref.hostNames={...pref.hostNames,[n]:clean(name)};
    if(!pref.hostNames[n])delete pref.hostNames[n];
    save();paint();return true;
  }
  const poses=['auto','seated','standing'];
  const posture=n=>{
    const value=pref.postures?.[slot()+'-'+n];
    return poses.includes(value)?value:'auto';
  };
  if(!Array.isArray(pref.handSpans))pref.handSpans=[];
  const savedSpan=()=>pref.handSpans[slot()-1];
  let handTimer=0, sessionOnly=false;
  // SHOW 3.1 (sweep B1, Dec 19): setup and calibration only pause the hand powers (vtuber.js handsHold); an older page: Off
  function holdHands(on){const v=vt();if(!v)return;if(typeof v.handsHold==='function')v.handsHold(on);else if(on)v.chooseHandMode('off');}
  function handSample(m){
    rehearsal?.onHand(m);
    guide?.sample(m);
    if(!fit.step(m,Date.now()))return;
    clearTimeout(handTimer);
    pref.handSpans[slot()-1]=fit.status(Date.now()).span;
    sessionOnly=!save();
    say(sessionOnly?'Hand span measured for this session.':'Hand span saved for '+hostName()+'.');
    if(!guide?.active?.())holdHands(false);
    vt().sendAvatar(); if(S.open)paint();
  }
  function guidedSetup(){
    if(!window.RVFitGuide)return;
    // On the desk every scan goes through the tracker, also with the portrait on and from Just my camera: that way is saved for the
    // person. The older window without the desk still measures inside the picture, for this session only.
    const native=()=>privateFit||!(vt()?.settings.mask&&vt()?.live.on);
    const ready=()=>!native()||!!window.RVHostCheck?.connected();
    let nativeAt=0;
    const tip={'off-angle':'angle',gaze:'gaze',expression:'brows',source:'source',timeout:'timeout',tilt:'tilt',pose:'pose','no-face':'lost','no-picture':'picture','mouth-open':'relax',smiling:'relax','eyes-closed':'eyes',moving:'steady'};
    if(!Array.isArray(pref.fitOffered))pref.fitOffered=[];
    const ack=()=>{pref.fitOffered[slot()-1]=true;save();$('rvFitOffer').hidden=true;};
    $('rvFitLater').onclick=ack;
    guide=window.RVFitGuide.mount({
      slot,name:()=>hostName(),saved:()=>!!nativeAt&&vt()?.st.restSaved===true,ack,ready,native,sessionOnly:()=>sessionOnly,
      preparing:()=>!!window.RVHostCheck?.active(),
      complete:()=>window.RVHostCheck?.completed(slot()),
      finish:()=>window.RVHostCheck?.finish(true),
      tracker:()=>vt()?.tracker?.(),
      disarm(){holdHands(true);},
      flowing(){
        if(native())return !!window.RVHostCheck?.tracking();
        const v=vt(),ack=v.st.maskAck;
        return !!ack?.ok&&performance.now()-v.st.maskAckAt<1700&&ack.faceHz>=6;
      },
      face(){
        fit.cancel();clearTimeout(handTimer);
        if(native()){
          nativeAt=Date.now();faceRestAt=0;
          vt().readFace(nativeAt);return;
        }
        nativeAt=0;faceRestAt=Date.now();faceCancelAt=0;
        holdHands(true);vt().sendAvatar();
      },
      hands:fitHands,
      faceStatus(){
        if(nativeAt){
          const v=vt(),c=v.tracker()?.capture;
          if(c?.state==='done'&&v.st.restSaved===true)return {state:'ready',progress:100,hint:'done'};
          if(c?.state==='done'&&v.st.restSaved==='failed')return {state:'retry',hint:'save'};
          if(c?.state==='rejected'||Date.now()-nativeAt>13500)return {state:'retry',hint:c?.state==='done'?'save':tip[c?.reason]||'timeout'};
          return {state:'measuring',progress:Math.min(99,Math.round((c?.progress||0)*100)),guide:c?.guide,hint:tip[c?.reason]||'hold'};
        }
        const now=Date.now(),a=vt().st.maskAck?.faceMoves;
        if(!faceRestAt||now-faceRestAt>8500)return {state:'retry',hint:'lost'};
        if(!a||a.request!==faceRestAt||performance.now()-vt().st.maskAckAt>2200)return {state:'waiting',hint:'center'};
        return {state:a.calibration,hint:a.hint,guide:a.guide,progress:a.progress};
      },
      handStatus:()=>fit.status(Date.now()),
      cancel(safe=false){
        clearTimeout(handTimer);
        if(nativeAt){vt().cancelGuided?.();nativeAt=0;}
        if(fit.status(Date.now()).busy)fit.cancel();
        if(!guide?.active?.()&&!window.RVHostCheck?.active?.()){
          if(safe)holdHands(false);
          else if(show31&&vt().deferHands)vt().deferHands();
          else vt().chooseHandMode('off');
        }
        const a=vt().st.maskAck?.faceMoves;
        if(faceRestAt&&!(a?.request===faceRestAt&&a.calibration==='ready')){
          faceCancelAt=faceRestAt;faceRestAt=0;
        }
        vt().sendAvatar();
        if(S.open)paint();
      }
    });
    $('rvCalibrate').onclick=guide.open;
    $('rvFitFirst').onclick=guide.open;
  }
  function fitHands(){
    const v=vt();
    if((!v.settings.mask || !v.live.on)&&!window.RVHostCheck?.connected()){say(privateFit?'Connect RV Tracker or use an existing OBS camera first.':'Connect OBS and your camera first.');return;}
    fit.start(Date.now());
    holdHands(true);v.sendAvatar();
    say('Hold both hands open and apart at your normal distance for one second.');
    clearTimeout(handTimer);
    handTimer=setTimeout(()=>{
      fit.status(Date.now());
      if(!guide?.active?.()){
        if(show31&&v.deferHands)v.deferHands();
        else v.chooseHandMode('off');
      }
      v.sendAvatar();if(S.open)paint();
    },8050);
    paint();
  }
  const S = { ring: [], auto: { lowN: 0, okN: 0, safe: !!pref.safe }, say: '', sayUntil: 0, rc: null, open: false, homes: {} };

  // ---------------------------------------------------------------- the window's own calls
  const press = (sel) => { const e = document.querySelector(sel); if (!e || e.disabled) return false; e.click(); return true; };
  const lit = (sel) => K.litOf(document.querySelector(sel));
  function setStrobe(on) { const b = $('dkStrobe'); if (b && !b.disabled && K.litOf(b) !== !!on) b.click(); }
  function setHandFx(on) { const v = vt(); if (v && !!v.settings.handFx !== !!on) press('#handFx'); }
  function setHandKind(k) { if (show31) return; press('#handFxKind [data-kind="' + (k === 'particle' ? 'particle' : 'powers') + '"]'); }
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
      case 'maskStyle': if (window.VTLogic.maskStylesOffered().includes(val)) { ensureMask(); v.setMaskStyle(val); } break;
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
    if (id === 'hatter' && !window.RVCast?.allows(id)) return;
    for (const [k, val] of p.steps) { try { step(k, val); } catch (e) { /* the next step */ } }
    say(p.label + ' is on.');
  }

  // ---------------------------------------------------------------- safe mode
  function safeOn(auto) {
    const v = vt(); if (!v || pref.safe) return;
    // A low FPS reading must not call ensureMask() or replace the gesture
    // reader with Particle Play. Keep music camera cuts, shuffle, galaxy,
    // strobe and simultaneous gifts eligible for load reduction.
    const gentle=!!(show31&&auto);
    const plan = K.safePlan(v.settings, { strobe: lit('#dkStrobe'),
      keepHandKind:show31,keepPicture:gentle||show31&&(!v.settings.mask||v.settings.camMode) });
    pref.safe = { snap: plan.snap, at: Date.now(), auto: !!auto }; save();
    S.appliedAuto=gentle?pref.safe:null;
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
    // Older installs may have stored a background and a hand type in
    // Auto Safe. Never restore either over today's performer or powers.
    const gentle=!!(show31&&s.auto);
    if ('maskBg' in q && !gentle && (!show31||v.settings.mask&&!v.settings.camMode)) step('maskBg', q.maskBg);
    if ('shuffle' in q) step('shuffle', q.shuffle);
    if ('maskCam' in q && typeof v.setSmartCam === 'function') v.setSmartCam(!!q.maskCam);
    if ('galaxyOn' in q) setGalaxy(!!q.galaxyOn);
    if ('handKind' in q && !gentle) setHandKind(q.handKind);
    if ('strobe' in q) setStrobe(!!q.strobe);
    S.appliedAuto=null;
    pref.safe = null; save(); S.auto = { lowN: 0, okN: 0, safe: false };
    try { v.claim(); v.sendAvatar(); } catch (e) { /* the next message drops the gift cap */ }
    if (!quiet) say('Your look is back.');
  }

  // The selected world is already loaded by the avatar. Give the Hatter
  // preset spare time only during a private setup with a flat background.
  const PWS = { sock: null, sentFor: 0 };
  function sockSend(o) {
    const s = PWS.sock;
    if (s && s.readyState === 1) { s.send(JSON.stringify(o)); return true; }
    if (!s || s.readyState > 1) { try { PWS.sock = new WebSocket('ws://' + location.host + '/ws'); PWS.sock.addEventListener('open', () => { try { PWS.sock.send(JSON.stringify(o)); } catch (e) { /* next second */ } }); } catch (e) { PWS.sock = null; } }
    return false;
  }
  function prewarmWorlds() {
    const want = [];
    for (const p of Object.values(K.PRESETS)) for (const [k, val] of p.steps) if (k === 'maskBg' && /3d$/.test(val)) want.push(val);
    return Array.from(new Set(want));
  }
  function prewarmTick() {
    const v = vt(); if (!K.canPrepareSpare(v, performance.now())) return;
    const pw = v.st.maskAck && v.st.maskAck.prewarm, asked = (pw && (pw.done.length + pw.failed.length + pw.queue.length + (pw.busy ? 1 : 0))) || 0;
    const want = prewarmWorlds().filter((id) => id !== v.settings.maskBg);
    if (!want.length) return;
    const missing = !pw ? want : want.filter((id) => !pw.done.includes(id) && !pw.failed.includes(id) && !pw.queue.includes(id) && pw.busy !== id);
    if (!missing.length) return;
    if (PWS.sentFor && performance.now() - PWS.sentFor < 10000) return;      // (asked: give it 10 s to say so before asking again)
    PWS.sentFor = performance.now(); sockSend({ t: 'show-prewarm', worlds: missing });
    if (!asked && S.open) say('Preparing the Hatter scene while the avatar is Off.');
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
/* Display scaling can leave less room than the underlying board's
   minimum width. Keep Show in reach and let the other tools scroll. */
@media(max-width:1160px){
  #bd:has(#shBtn[data-fitting]){overflow:auto;scrollbar-width:thin;scrollbar-color:#be344e #150c0a}
  #bd #shBtn[data-fitting]{order:-1;margin-right:0;border-color:#ed5368}
}
#shBtn { align-self: stretch; min-width: 86px; margin-right: 6px; border-radius: 9px; border: 2px solid #e0283a; background: linear-gradient(180deg, #3a0c13, #1a0608); color: #fff; font: 800 15px/1 var(--label, "Chakra Petch", Bahnschrift, sans-serif); letter-spacing: .16em; cursor: pointer; box-shadow: 0 0 14px rgba(224, 40, 58, .35); }
#shBtn small { display: block; font: 600 9px/1 var(--num, Bahnschrift, sans-serif); letter-spacing: .06em; opacity: .7; margin-top: 3px; }
#shBtn:hover { background: #4a0f18; }
#shFloat { position: fixed; right: 12px; bottom: 12px; z-index: 45; }
#shTab { position: fixed; inset: 0; z-index: 46; display: flex; flex-direction: column; gap: 8px; padding: 10px 14px; overflow: auto; background: radial-gradient(120% 80% at 50% 0%, #1c0f0c 0%, #0b0706 62%, #050303 100%); color: #f3e7e1; font-family: "DK Chakra Petch", "Chakra Petch", Bahnschrift, "Segoe UI", sans-serif; }
#shTab[hidden] { display: none; }
#rvPrivateMenu { position:fixed; z-index:55; pointer-events:none; left:50%; top:50%; transform:translate(-50%,-50%); width:min(352px,94vw,126vh); box-sizing:border-box; padding:12px 10px 3px; border:1px solid #874656; border-radius:12px; background:#130d14fa; box-shadow:0 10px 40px #030108a0; font:700 12px/1.15 "DK Chakra Petch",Bahnschrift,sans-serif; color:#fff1e6 }
#rvPrivateMenu[hidden] { display:none }
#rvPrivateMenu strong { display:block; text-align:center; letter-spacing:.045em }
#rvPrivateMenu canvas { display:block; width:100%; height:auto }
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
    #shTab #rvObsGo:not([hidden]){display:flex;gap:13px;align-items:center;justify-content:center;background:#291e18;border-left:3px solid #f9b457;padding:8px 12px;color:#ffe1b9;font:600 13px/1.35 "Segoe UI",sans-serif}
    #shTab #rvObsGo b{letter-spacing:.1em;color:#f9b457}
    #shTab #rvObsGo.rv-picture:not([hidden]){display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 14px;justify-content:stretch;padding:10px 12px;border:1px solid #543c35;border-left:3px solid #e19d53;background:linear-gradient(103deg,#2c211e,#1c181b);border-radius:5px}
    #shTab .rv-picture .rv-link-state{min-width:0;overflow-wrap:anywhere}
    #shTab #rvObsGo.rv-picture b{display:block;letter-spacing:.02em;font:700 15px/1.2 Bahnschrift,"Segoe UI",sans-serif}
    #shTab .rv-picture .rv-link-state span{display:block;margin-top:3px;font-size:12px;color:#e0cdbe;font-weight:500}
    #shTab #rvObsGo.rv-picture[data-linked=yes]{border-left-color:#75d9ac}
    #shTab #rvObsGo.rv-picture[data-linked=yes] b{color:#a8edcf}
    #shTab #rvObsLink{min-height:39px;min-width:123px;font-size:13px;letter-spacing:.015em;padding:6px 12px}
    #shTab #rvObsLink:disabled{opacity:.58;cursor:default}
    @media(max-width:435px){#shTab #rvObsGo.rv-picture:not([hidden]){grid-template-columns:1fr}#shTab #rvObsLink{width:100%}}
    #shTab .rv-room{margin-top:11px;border-top:1px solid #4e3433;color:#ecdfcf;line-height:1.4;font:500 12px/1.5 "Segoe UI",system-ui,sans-serif}
    #shTab #rvCastNote{margin-top:9px;border-top:1px solid #654a45;color:#dfd3c8;font:500 13px/1.4 'Segoe UI',system-ui,sans-serif}
    #shTab #rvCastNote summary{padding:8px 0 1px;cursor:pointer;font:600 13px/1.3 'DK Chakra Petch',Bahnschrift,sans-serif}
    #shTab #rvCastCount{float:right;font-variant-numeric:tabular-nums;color:#f4d6aa}
    #shTab #rvCastNote p{margin:7px 0}
    #shTab #rvCastNote strong{color:#fff4e6}
    #shTab .rv-room summary{cursor:pointer;padding:9px 0 1px;text-transform:uppercase;font-weight:700;letter-spacing:.04em}
    #shTab .rv-room summary strong{float:right;color:#fcbf75;letter-spacing:0;font-size:11px;text-transform:none}
    #shTab .rv-room summary strong[data-ok=yes]{color:#97e5be}
    #shTab #rvHypeBar{width:100%;min-height:38px;margin-top:7px;padding:6px 9px;border:1px solid #77423e;border-radius:5px;background:#21171a;color:#ffe4c5;font:700 14px/1.3 Bahnschrift,sans-serif}
    #shTab #rvHypeBar:focus-visible{outline:2px solid #ffc892;outline-offset:2px}
    #shTab #rvSignTools{margin-top:9px}
    #shTab #rvSignTools small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #shTab #rvSignSetup .card{margin:0;min-width:0}
    #shTab #rvSignSetup{container-type:inline-size}
    @container (max-width:450px){#shTab #rvSignSetup .place{grid-template-columns:minmax(0,1fr)}}
    #shTab .rv-room .rv-pair{display:grid;grid-template-columns:4.3em 1fr;gap:6px;border-top:1px solid #ffffff0d;margin-top:7px;padding-top:6px}
    #shTab .rv-room b{color:#ffdbac}
  #shTab .rv-room .rv-flow{margin:10px 0 1px;border-block:1px solid #725036;padding:9px 0 10px;background:linear-gradient(100deg,#f89b460d,transparent 80%)}
  #shTab .rv-room .rv-flow[hidden]{display:none}
  #shTab .rv-room .rv-flow dl{margin:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));line-height:1.1;align-items:end;color:#ffe5cf}
  #shTab .rv-room .rv-flow dl div{padding:0 6px;border-right:1px solid #705248}
  #shTab .rv-room .rv-flow dl div:last-child{border-right:0;color:#a9efcd}
  #shTab .rv-room .rv-flow dt{font-size:11px;line-height:1.24;font-weight:600}
  #shTab .rv-room .rv-flow dd{margin:4px 0 0;font:700 21px/1.2 "DK Chakra Petch",Bahnschrift,sans-serif;font-variant-numeric:tabular-nums}
  #shTab .rv-room .rv-flow p{margin:7px 6px 0;line-height:1.35;color:#e5cbb8}
  #shTab .rv-room .rv-flow p[data-warn=yes]{color:#ffc775}
    #shTab .rv-room small{display:block;color:#bba99f;margin-top:7px}
    #shTab .rv-room button{background:#43201d;border:1px solid #864332;padding:6px 11px;color:#ffe2b1;margin-top:7px;border-radius:5px;font:inherit;font-weight:700;cursor:pointer}
    #shTab .rv-room button[hidden],#shTab #rvFittingMochi[hidden],#shTab #rvPopper[hidden],#shTab #rvShelf[hidden]{display:none}
    #shTab #rvCameraTools[hidden],#shTab .rv-room #rvCameraPads[hidden],#shTab .rv-room small[hidden]{display:none}
    #shTab #rvCameraTitle{font:700 16px/1.25 "DK Chakra Petch",Bahnschrift,sans-serif;color:#ffe5cf}
    #shTab #rvCameraWatch{width:100%;min-height:39px;color:#bffff4;background:#0e2c2b;border-color:#387168}
    #shTab #rvCameraWatch[aria-pressed=true]{color:#d5fff8;border-left:4px solid #62dfca;background:#17463f}
    #shTab #rvCameraWatch:disabled{opacity:.56;cursor:default}
    #shTab #rvCameraPads{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
    #shTab #rvCameraPads button{display:flex;flex-direction:column;gap:5px;align-items:center;justify-content:center;padding:6px 2px;min-height:56px;font:700 13px/1 "DK Chakra Petch",Bahnschrift,sans-serif;background:linear-gradient(#4d2025,#28161b);color:#ffbd98;border-color:#994535}
    #shTab #rvCameraPads #rvConfused{color:#f8d694;border-color:#9e7848;background:linear-gradient(#483223,#251a17)}
    #shTab #rvCameraPads #rvTears{color:#afe7ff;border-color:#387ba1;background:linear-gradient(#233d52,#141f2d)}
    #shTab #rvCameraPads svg{width:19px;height:20px;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.8}
    #shTab #rvCameraPads button:not(:disabled):active{transform:translateY(1px);filter:brightness(1.35)}
    #shTab #rvCameraPads button:disabled,#shTab #rvCheek:disabled{opacity:.54;cursor:default}
    #shTab #rvCheek[aria-pressed=true]{background:#603028;border-color:#f5a451;color:#ffdcac}
    #shTab #rvCenterPerch[hidden]{display:none}
    #shTab #rvCenterPerch:not([hidden]){width:100%;margin-top:7px;min-height:44px;flex-direction:row;flex-wrap:wrap;gap:4px 11px;border-color:#aa674c;color:#ffe3bb;background:linear-gradient(110deg,#401c21,#23151a)}
    #shTab #rvCenterPerch small{font-size:11px;color:#e0c2b3}
    #shTab #rvCenterPerch:focus-visible,#shTab #rvCenterPerch:hover{outline:2px solid #ffc892;outline-offset:2px}
    #shTab .rv-costumes .rv-preference{width:100%;display:grid;grid-template-columns:27px minmax(0,1fr) auto;align-items:center;text-align:left;gap:5px;padding:7px 10px;background:#21171a;border-color:#583a3d;color:#f4e5db}
    #shTab .rv-costumes .rv-preference i{font:800 14px ui-monospace,monospace;color:#e79578}
    #shTab .rv-costumes .rv-preference small{margin-top:0;font-weight:500}
    #shTab .rv-costumes .rv-preference em{display:inline-block;font:700 11px system-ui;padding:3px 9px;border-radius:14px;color:#d8c7c9;background:#443137}
    #shTab .rv-costumes .rv-preference[aria-pressed=true]{border-color:#d65854;background:#3b1c20}
    #shTab .rv-costumes .rv-preference[aria-pressed=true] em{color:#30121a;background:#ffbb83}
    #shTab #rvCostumeCue{width:100%;display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;min-height:38px;color:#ffeaca;background:#392122;border-color:#9a6046}
    #shTab #rvCostumeCue[aria-pressed=true]{color:#fff1cf;border-color:#f7b660;background:linear-gradient(90deg,#743d30 var(--fill),#321b20 var(--fill))}
    #shTab #rvCostumeCue:disabled{background:#241b1b;color:#beada5;border-color:#554044;cursor:default}
    #shTab #rvCostumeCue small{font-size:11px;color:inherit;font-variant-numeric:tabular-nums;margin:0}
    #shTab #rvMotion[hidden],#shTab #rvMotion tr[hidden]{display:none}
    #shTab #rvMotion{margin:5px 0 7px;background:#150f12;border-left:2px solid #cc6a50;border-radius:0 4px 4px 0;line-height:1.35}
    #shTab #rvMotion summary{font:700 11px/1.45 'DK Chakra Petch',Bahnschrift,sans-serif;letter-spacing:.045em;color:#ffd2b0;padding:8px;margin:0}
    #shTab #rvMotion summary:focus-visible{outline:2px solid #ffc28a;outline-offset:2px}
    #shTab #rvMotion summary strong{font-size:11px;letter-spacing:0;text-transform:none;font-weight:500;margin-left:6px;color:#d1bdba}
    #shTab #rvMotion table{width:100%;border-collapse:collapse;color:#fcece7;text-align:right;font:600 12px/1.23 'DK Chakra Petch',Bahnschrift,sans-serif;font-variant-numeric:tabular-nums}
    #shTab #rvMotion th,#shTab #rvMotion td{padding:5px;border-top:1px solid #ffffff14;text-align:right}
    #shTab #rvMotion th:first-child{padding-left:9px;text-align:left}
    #shTab #rvMotion tbody td:nth-child(2){color:#8be4c9}
    #shTab #rvMotion tr>:last-child{padding-right:9px}
    #shTab #rvMotion thead th{color:#d8bcb2;font-size:10px;letter-spacing:.04em;text-transform:uppercase}
    #shTab #rvMotion p{font-size:11px;color:#dbcac2;line-height:1.4;padding:5px 9px 9px;margin:0}
    #shTab #rvRigInput:not([hidden]){margin:10px 0 8px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:6px 0;background:#140f12;border-block:1px solid #533b39}
    #shTab #rvRigInput>div{display:grid;align-items:center;grid-template-columns:14px minmax(0,1fr);column-gap:4px;row-gap:2px;min-width:0;padding:1px 8px;border-left:1px solid #ffffff16;--lamp:#b2a3a1}
    #shTab #rvRigInput>div:first-child{border-left:0}
    #shTab #rvRigInput>div[data-signal=ok]{--lamp:#8be4c9}
    #shTab #rvRigInput>div[data-signal=find]{--lamp:#ffc080}
    #shTab #rvRigInput svg{width:14px;height:14px;fill:none;stroke:var(--lamp);stroke-width:1.45;stroke-linecap:round;stroke-linejoin:round}
    #shTab #rvRigInput span{font:700 10px/1.2 'DK Chakra Petch',Bahnschrift,sans-serif;letter-spacing:.075em;text-transform:uppercase;color:#d6c3ba}
    #shTab #rvRigInput strong{grid-column:1/-1;color:var(--lamp);font:600 12px/1.2 'DK Chakra Petch',Bahnschrift,sans-serif;overflow-wrap:anywhere}
    #shTab .rv-costumes summary strong{float:none;display:inline-block;margin-left:7px}
    #shTab .rv-costumes button:focus-visible{outline:2px solid #ffc892;outline-offset:2px}
    #shTab #rvKissRow:not([hidden]){display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:center;margin:8px 0 12px}
    #shTab .rvCuts{display:grid;gap:7px;margin:9px 0 14px;padding:11px 0 8px;border-block:1px solid #ffffff20;color:var(--text,#faeadf)}
    #shTab .rvCuts .rvLine{display:flex;align-items:center;justify-content:space-between;gap:7px;flex-wrap:wrap;font:600 12px/1.25 "Segoe UI",sans-serif}
    #shTab .rvCuts .rvStyles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
    #shTab .rvCuts :is(button,select){font:600 12px/1.3 "Segoe UI",sans-serif;min-height:30px;background:linear-gradient(#302429,#20191e);color:#f8e7df;border:1px solid #675354;border-radius:5px;padding:5px 8px;letter-spacing:0;text-transform:none}
    #shTab .rvCuts select{margin-left:5px;background-color:#23191a;color-scheme:dark}
    #shTab .rvCuts button:hover{border-color:#f6be82}
    #shTab .rvCuts [aria-pressed=true]{border-color:var(--rv-accent,#ff6374);box-shadow:inset 0 -2px 0 var(--rv-accent,#ff6374);color:#fff;background:linear-gradient(#4a2930,#271b20)}
    #shTab .rvCuts [data-snap]::before{content:'○ ';color:#cab3b3}
    #shTab .rvCuts [data-snap][aria-pressed=true]::before{content:'✓ ';color:#ffdaa2}
    #shTab .rvCuts .rvStyles button{min-height:50px;padding:4px;display:grid;justify-items:stretch;gap:3px;align-items:center}
    #shTab .rvCuts i{height:18px;display:block;background:linear-gradient(120deg,#150b12 6%,#ff296950 37%,#ffa76c 43%,#ffecc7 45%,#b63761 47%,#5f224258 52%,#0f111b 63%);border-radius:3px}
    #shTab .rvCuts [data-switch="velvet"] i{background:linear-gradient(98deg,#160d19,#c13e74 37%,#f3ad93 62%,#3a1731)}
    #shTab .rvCuts [data-switch="atom"] i{background:radial-gradient(ellipse 22px 13px,#170614 50%,#ffc57a 60%,#cb3463 69%,#431626 85%,#160b16)}
    #shTab .rvCuts small{display:block;text-align:left;color:#d9c6b9;font-size:12px;line-height:1.4}
    #shTab #rvKiss{gap:6px;background:linear-gradient(137deg,#48151f,#261319);border-color:#9e3949;color:#ffe8da;letter-spacing:.045em}
    #shTab #rvKiss svg{width:29px;height:23px}
    #shTab #rvKiss:enabled:hover,#shTab #rvKiss:focus-visible{border-color:#ffc892;background:#581b26}
    #shTab #rvTongue{gap:7px;color:#ffeade;background:linear-gradient(137deg,#492325,#23161c);border-color:#954b4a;align-self:stretch}
    #shTab #rvTongue:enabled:is(:hover,:focus-visible){border-color:#ffc892;background:#581b26}
    #shTab #rvTongueHint,#shTab #rvKissHint{font-size:12px;line-height:1.35;color:#d4bfb4}
    #shTab #rvKissArt{display:block;color:#ffb095;font:600 12px/1.3 "DK Chakra Petch",Bahnschrift,sans-serif;margin-bottom:3px}
#shTab .sh-b { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 48px; padding: 6px 8px; border-radius: 9px; border: 1px solid rgba(255, 226, 214, .18); background: rgba(255, 238, 230, .05); color: #f3e7e1; font: 800 13px/1.05 "DK Chakra Petch", "Chakra Petch", Bahnschrift, sans-serif; letter-spacing: .08em; text-transform: uppercase; cursor: pointer; text-align: center; }
#shTab .sh-b small { font: 500 10px/1.15 "DK Chakra Petch", "Chakra Petch", sans-serif; letter-spacing: .02em; text-transform: none; color: #b5a39b; }
#shTab .sh-b kbd { position: absolute; right: 5px; top: 4px; font: 700 9px/1 Bahnschrift, monospace; color: #8d7d76; }
#shTab .sh-b:hover:not(:disabled) { border-color: #e0283a; background: rgba(224, 40, 58, .12); }
#shTab .sh-b.on { border-color: #e0283a; background: linear-gradient(180deg, #5a0d16, #2a070b); color: #fff; box-shadow: 0 0 12px rgba(224, 40, 58, .45), inset 0 0 0 1px rgba(255, 255, 255, .08); }
#shTab .sh-b.on small { color: #ffd9d9; }
#shTab .sh-b:disabled { opacity: .35; cursor: not-allowed; }
#shTab .sh-b.big { min-height: 64px; font-size: 16px; }
#shTab #rvHouseCue { width:100%; margin:5px 0; min-height:44px; padding:6px 10px 7px; display:grid; grid-template-columns:max-content 1fr; gap:4px 12px; text-align:left; border:1px solid #695048; background:linear-gradient(100deg,#231217,#100e13); overflow:hidden }
#shTab #rvHouseCue[hidden]{display:none}
#shTab #rvHouseCue:disabled { opacity:.7 }
#shTab #rvHouseCue strong {font:700 12px/1.1 "DK Chakra Petch",Bahnschrift,sans-serif;letter-spacing:.045em;color:#ffd9ab}
#shTab #rvHouseCue small {align-self:center; justify-self:end; font-size:11px; text-align:right; color:#e1cfbf}
#shTab #rvHouseCue i {grid-column:1/-1; display:block; position:relative; height:3px; width:100%; background:repeating-linear-gradient(90deg,#7e5652 0 1px,#35272a 1px 5%)}
#shTab #rvHouseCue i::after {content:"";position:absolute;left:60%;top:-2px;width:2px;height:7px;background:#ffc777}
#shTab #rvHouseCue i::before {content:"";position:absolute;left:0;top:0;height:100%;width:100%;transform-origin:left;transform:scaleX(var(--pass,0));background:#f97960}
#shTab #rvHouseCue:hover:enabled, #shTab #rvHouseCue.on {border-color:#de715f}
#shTab #rvHouseCue.on {background:linear-gradient(100deg,#5d181d,#241318);box-shadow:none}
#shTab #rvHouseCue[data-now="true"] small {color:#ffe4aa;font-weight:800}
@media(max-width:545px){#shTab #rvHouseCue {grid-template-columns:minmax(0,1fr)} #shTab #rvHouseCue small {justify-self:start;text-align:left}}
#shTab .sh-b.hot { border-color: #e0283a; }
#shTab .sh-b.chrome { background: linear-gradient(180deg, #e9e4e1, #8f8885); color: #120b09; border-color: #fff; }
#shTab .sh-b.chrome small { color: #2a1d19; }
#shTab .sh-b.safe.on { background: linear-gradient(180deg, #ffb347, #a8610b); color: #120b09; border-color: #ffd28f; box-shadow: 0 0 16px rgba(255, 179, 71, .5); }
#shTab .sh-b.safe.on small { color: #2a1406; }
#shTab .sh-b.pulse { animation: shPulse .9s ease-in-out infinite; }
@keyframes shPulse { 50% { box-shadow: 0 0 22px rgba(255, 59, 78, .9); border-color: #ff3b4e; } }
#shTab .sh-g { display: grid; gap: 6px; }
#shTab .sh-g.c2 { grid-template-columns:repeat(2,minmax(0,1fr)); } #shTab .sh-g.c3 { grid-template-columns: repeat(3, 1fr); } #shTab .sh-g.c4 { grid-template-columns: repeat(4, 1fr); } #shTab .sh-g.c5 { grid-template-columns: repeat(5, 1fr); } #shTab .sh-g.c6 { grid-template-columns: repeat(6, 1fr); }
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
#shTab .sh-sens span { flex: 1; } #shTab .sh-sens .sh-b { min-height: 28px; width: 34px; padding: 0; font-size: 16px; } #shTab .sh-sens b { font: 700 13px/1 Bahnschrift, sans-serif; min-width: 80px; text-align: center; }
/* A docked or scaled host window may have far less space than OBS. */
html:has(#shTab:not([hidden])), body:has(#shTab:not([hidden])) { overflow:hidden }
#shTab { box-sizing:border-box; overscroll-behavior:contain }
#shTab > * { flex-shrink:0; min-width:0 }
#shTab .sh-row > *, #shTab .sh-g > *, #shTab .sh-h > *, #shTab .sh-say {min-width:0}
#shTab .sh-b, #shTab .sh-sw, #shTab .sh-h, #shTab .sh-say { overflow-wrap:anywhere }
#shTab .sh-close { font:700 12px/1.1 "DK Chakra Petch",Bahnschrift,sans-serif;white-space:nowrap }
#shTab .sh-sw i { flex:none }
@media(max-width:1120px){
 #shTab .sh-hud { grid-template-columns:repeat(2,minmax(0,1fr)) }
 #shTab .sh-h { flex-wrap:wrap;column-gap:6px;row-gap:3px }
 #shTab .sh-g.c6 {grid-template-columns:repeat(3,minmax(0,1fr))}
 #shTab .sh-g.c5 {grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}
}
@media(max-width:840px){
 #shTab .sh-mid,#shTab .sh-low { grid-template-columns:minmax(0,1fr) }
 #shTab .sh-top { display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px }
 #shTab .sh-say { grid-column:1/-1;grid-row:2;font-size:12px;line-height:1.32;color:#cfbdb3 }
 #shTab .sh-g.c4 {grid-template-columns:repeat(2,minmax(0,1fr))}
 #shTab .sh-g.c3 {grid-template-columns:repeat(3,minmax(0,1fr))}
 #shTab .sh-g.c6 {grid-template-columns:repeat(auto-fill,minmax(100px,1fr))}
 #shTab #shCheck { padding:4px 9px!important }
 #shTab .sh-close { padding:0 9px }
 #shTab .sh-top .sh-title {font-size:19px;letter-spacing:.2em}
 #shTab .sh-line { white-space:normal; overflow-wrap:anywhere;line-height:1.3 }
 #shTab #rvFitOffer { flex-wrap:wrap;gap:7px;padding:10px }
 #shTab #rvFitOffer span { min-width:0;flex:1 1 100%;font-size:13px;line-height:1.32 }
 #shTab #rvFitOffer button { font-size:13px;min-height:34px }
 #shTab #rvFitFirst { flex:1 }
}
@media(max-width:540px){
 #shTab {padding:9px 9px 26px;gap:9px}
 #shTab .sh-close .sh-long, #shTab #shCheck small {display:none}
 #shTab .sh-top .sh-title {font-size:18px;letter-spacing:.15em}
 #shTab #shCheck,#shTab .sh-close {font-size:11px;letter-spacing:.055em}
 #shTab .sh-hud { grid-template-columns:minmax(0,1fr) }
 #shTab .sh-card {padding:10px}
 #shTab .sh-sw {max-width:100%;text-align:left;line-height:1.25}
 #shTab .sh-g.auto { grid-template-columns:repeat(2,minmax(0,1fr)) }
 #shTab .sh-g.c5,#shTab .sh-g.c6 {grid-template-columns:repeat(3,minmax(0,1fr))}
 #shTab .sh-b {font-size:12px;min-height:42px;letter-spacing:.035em;line-height:1.12;padding:6px 3px}
 #shTab .sh-b kbd{display:none}
 #shTab select,#shTab .sh-sens,#shTab .sh-fcp{min-width:0;max-width:100%}
 #shTab .sh-sens,#shTab .sh-fcp {flex-wrap:wrap}
}
@media(max-width:370px){
 #shTab .sh-top .sh-title {font-size:16px;letter-spacing:.08em}
 #shTab .sh-close,#shTab #shCheck {padding:4px 6px!important;font-size:10.5px}
 #shTab #rvFitOffer button{padding:5px 9px}
 #shTab .sh-g.c5,#shTab .sh-g.c6 {grid-template-columns:repeat(2,minmax(0,1fr))}
}
`;

  function build() {
    const st = mk('style'); st.id = 'shCss'; st.textContent = CSS; document.head.appendChild(st);
    const tab = mk('section'); tab.id = 'shTab'; tab.hidden = true; tab.setAttribute('role', 'dialog'); tab.setAttribute('aria-label', 'SHOW tab');
    tab.innerHTML = `
<div class="sh-top"><div class="sh-title">SH<b>O</b>W</div><button class="sh-b" id="shCheck" type="button" style="min-height:34px;padding:0 14px">Show check<small>GO / NO-GO</small></button><div class="sh-say" id="shSay">${privateFit?'Private fitting. Choose your host, then check the camera.':'Everything live, one click each. F9 opens and closes this.'}</div><button class="sh-close" id="shClose" type="button"><span class="sh-long">Back to the </span>Board &middot; F9</button></div>
    ${privateFit?`<section id="rvObsGo" class="rv-picture" aria-label="OBS picture">
      <div class="rv-link-state" role="status"><b id="rvObsState">OBS · Portrait</b><span id="rvObsNote">Open your private picture first.</span></div>
      <button id="rvObsLink" type="button" class="sh-b" aria-describedby="rvObsNote" disabled>Connect OBS</button>
    </section>`:'<div id="rvObsGo" hidden role="status"><b>OBS</b><span></span></div>'}
<div id="rvFitOffer" hidden><span id="rvFitFor"></span><button type="button" id="rvFitFirst">Calibrate face &amp; hands</button><button type="button" id="rvFitLater">Later</button></div>
<div id="rvRun"></div>
<div id="rvCards"></div>
<div id="rvColors"></div>
<div id="rvStreamTimer"></div>
<div class="sh-row sh-hud">
  <div class="sh-card"><div class="sh-h"><span>Avatar</span><span id="shRes"></span></div><div class="sh-big" id="shFps" data-l="off">-<small>FPS</small></div><div class="sh-line" id="shMs">frame -</div></div>
  <div class="sh-card"><div class="sh-h"><span>Performance &middot; last 60 s</span><span id="shPerfTag"></span></div><canvas class="sh-meter" id="shMeter" width="600" height="88"></canvas><div class="sh-line" id="shPerfLine">OBS target 30 fps &middot; under 24 for 5 s may need Safe Mode</div></div>
  <div class="sh-card"><div class="sh-h"><span>Tracker</span><span id="shSrc">-</span></div><div class="sh-line" style="font-size:15px;margin-top:0"><i class="sh-dot" id="shTrkDot" data-l="off"></i><b id="shTrk">Starting</b></div><div class="sh-line" id="shTrk2"></div><button class="sh-b" id="shReconnect" type="button" style="min-height:34px;margin-top:6px;width:100%">Reconnect tracker<small>one click: source again, then a restart</small></button></div>
  <div class="sh-card"><div class="sh-h"><span>Safety</span></div><button class="sh-b safe big" id="shSafe" type="button" style="width:100%">Safe mode<small>light look when frames drop</small></button><button class="sh-sw" id="shAuto" type="button" role="switch" aria-checked="false"><i></i>Auto safe (under 24 fps for 5 s)</button></div>
</div>
<div class="sh-card"><div class="sh-h"><span>Presets &middot; one click</span><span id="shPresetNow"></span></div><div class="sh-g c4" id="shPresets"></div></div>
<div class="sh-row sh-mid">
  <div class="sh-card"><div class="sh-h" style="align-items:center"><span>Mask</span><span id="shMaskNow"></span>
    <button id="rvMaskSee" type="button" aria-haspopup="dialog" aria-label="Full-screen preview of your Mask, private to this board" aria-describedby="shMaskNow" hidden>
      <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 8V2h6m4 0h6v6m0 4v6h-6m-4 0H2v-6"/></svg>
      Full-screen preview
    </button>
  </div><div class="sh-g c5" id="shMasks"></div>
    <details id="rvCastNote">
      <summary>Private avatars <span id="rvCastCount" role="status">Checking</span></summary>
      <p>Have a code? Enter it on the website under <strong>Dashboard → LIVE Link → My avatars</strong>.</p>
      <p>Use that verified account in LIVE Link. Ask the owner for the matching files, then reopen the app.</p>
      <p>Owners manage codes under <strong>Admin → Control Center → Avatar access</strong> or from their LIVE Link dashboard.</p>
    </details>
  </div>
  <div class="sh-card"><div class="sh-h"><span>World &middot; music-reactive</span><span id="shWorldNow"></span></div><div class="rvVenues" id="rvVenues" aria-label="Venues"></div><div id="rvSceneDesk"></div><div class="sh-g auto" id="shWorlds"></div></div>
</div>
<div class="sh-row sh-low">
  <div class="sh-card"><div class="sh-h"><span>Show moments</span><span>the keys still work</span></div><div class="sh-g c6" id="shMoments"></div><div class="sh-g c5" id="shPins" style="margin-top:6px"></div>
    <details class="rv-room">
      <summary><span>Hype bar &amp; Now Playing</span><strong id="rvHypeBarSource"></strong></summary>
      <select id="rvHypeBar" aria-label="Hype bar source" aria-describedby="rvHypeBarHint"></select>
      <small id="rvHypeBarHint" role="status"></small>
    </details>
    <div class="sh-g c2" id="rvSignTools" hidden>
      <button type="button" class="sh-b" id="rvEditSign" aria-controls="rvSignSetup" aria-expanded="false">Show sign setup<small id="rvSignName">Choose your video</small></button>
      <button type="button" class="sh-b" id="rvToggleSign" disabled><span>Show sign</span><small id="rvSignHint">Choose your video first</small></button>
    </div>
    <div class="sh-setup" id="rvSignSetup" hidden></div>
    <div class="sh-h" style="margin-top:14px"><span>Boss fight</span><span id="rvFightState"></span></div>
    <div class="sh-g" id="rvFightBar" style="grid-template-columns:1fr 1fr"></div>
    <div class="sh-note" id="rvThemeStatus" role="status" style="margin-top:7px"></div>
    <div class="sh-h" style="margin-top:14px"><span>Front row</span><span id="rvGuests">Waiting for chat</span></div>
    <div id="rvCheckins" hidden style="margin:0 0 10px;padding:3px 10px;border-left:2px solid #e44050">
      <b id="rvCheckinCount" style="display:block;font:700 15px/1.3 'DK Chakra Petch',Bahnschrift,sans-serif;color:#ffe6d1"></b>
      <span id="rvCheckinState" class="sh-note" style="display:block;margin-top:2px"></span>
    </div>
    <div class="sh-g c2">
      <button class="sh-b" id="rvPopper" type="button">Star blaster<small>Arm one shot</small></button>
      <button class="sh-b" id="rvShelf" type="button">Clap menu<small>Private on this board</small></button>
    </div>
    <div class="sh-note" id="rvHandsHint" style="margin-top:6px"></div>
    <button type="button" class="sh-b" id="rvCenterPerch" aria-describedby="rvHandsHint" hidden>Center avatar<small>Reset zoom and position</small></button>
    <details class="rv-room" id="rvHide"><summary><span>Hide a Mochi</span><strong id="rvHideNow"></strong></summary>
      <div class="sh-note">Press a name. That viewer's Mochi stays off for the rest of this LIVE. Press it again to undo.</div>
      <p id="rvHideCount"></p><div class="sh-g c2" id="rvHideList"></div>
    </details>
    <details class="rv-room"><summary><span>Room check</span><strong id="rvRoomLight">Waiting for OBS</strong></summary>
      <section class="rv-flow" id="rvPresenceFlow" aria-label="Check-in details" hidden>
        <dl>
          <div><dt>Identified</dt><dd id="rvIdentityTotal">—</dd></div>
          <div><dt>Queued</dt><dd id="rvPendingTotal">—</dd></div>
          <div><dt>Checked in</dt><dd id="rvReceiptTotal">—</dd></div>
        </dl>
        <p id="rvReceiptNote"></p>
      </section>
      <div class="rv-pair"><b>Chat</b><span id="rvChatIn"></span></div>
      <div class="rv-pair"><b>Name cards</b><span id="rvHereStatus"></span></div>
      <button type="button" id="rvWakeHere" hidden>Turn on name cards</button>
      <div class="rv-pair"><b>Gifts</b><span id="rvGiftStatus"></span></div>
      <button type="button" id="rvGiftRetry" hidden>Reload gift animation</button>
      <div class="rv-pair"><b>Mochi</b><span id="rvGuestStatus"></span></div>
      <small>Private host view · No viewer names in the counters.</small>
    </details>
    <section class="rv-room" id="rvCameraTools" hidden aria-labelledby="rvCameraTitle">
      <b id="rvCameraTitle">Camera effects</b>
      <div class="rv-pair"><b>Video</b><span id="rvFaceStatus"></span></div>
      <button type="button" id="rvCameraWatch" aria-pressed="false" aria-describedby="rvCameraRate" hidden>Preview selected camera</button>
      <button type="button" id="rvSmallPicture" aria-pressed="false" aria-describedby="rvCameraRate" hidden>Enable Small picture</button>
      <small id="rvCameraRate" hidden></small>
      <button type="button" id="rvReaction" hidden>Add tears and highlights</button>
      <button type="button" id="rvLens" hidden>Turn on cartoon stretch</button>
      <button type="button" id="rvBoost" hidden aria-label="Stronger stage expressions" aria-pressed="false">Expression strength · Natural</button>
      <small id="rvStageNote" hidden></small>
      <div id="rvCameraPads" hidden role="group" aria-label="Stage expressions" aria-describedby="rvStageNote">
        <button type="button" id="rvHeat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2c.5 4-3.5 5-4.8 10C7 11 6.5 9.5 6.6 8.3 2 13.3 4.3 22 12 22s10.6-9.1 5.3-15c.2 2.1-.5 3.3-1.3 4C16.5 6 15.5 4 13 2Z"/><path d="M9.8 21c-2.3-3 .8-5.3 2.2-7.3 2.2 2.5 4 5.1 2 7.3"/></svg>Heat</button>
        <button type="button" id="rvConfused"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 8a5.5 5.5 0 1 1 8.8 4.4c-2.5 1.5-3.3 2-3.3 4M12 20v.5"/></svg>Confused</button>
        <button type="button" id="rvTears"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C10 6 5 10 5 15a7 7 0 1 0 14 0c0-5-5-9-7-13Z"/><path d="M8.5 15a3.5 3.5 0 0 0 3.5 3.5"/></svg>Tears</button>
      </div>
      <button type="button" id="rvCheek" aria-pressed="false" aria-describedby="rvCheekHint" hidden>Stretch cheek</button>
      <small id="rvCheekHint" hidden></small>
    </section>
    <details class="rv-room rv-costumes" id="rvWardrobe">
      <summary><span>Performance rig</span><strong id="rvRigSummary">Select a host</strong></summary>
      <div class="sh-g c2">
        <button type="button" class="sh-b" id="rvSelect07">07 · Moon cat<small>Private model</small></button>
        <button type="button" class="sh-b" id="rvSelect15">15 · Scientist<small>Private model</small></button>
      </div>
      <div id="rvRigInput" role="group" aria-label="Private picture tracking" hidden>
        <div><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h4m6 0h4m-14 0v4m14-4v4M3 13v4h4m10-4v4h-4M7 8v1m6-1v1m-5 3q2 2 4 0"/></svg><span>Face</span><strong id="rvSignalFace"></strong></div>
        <div><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 17c-2-1-4-5-5-7 1-1 2-.6 4 1V4q1-2 2 0v4-5q1-2 2 0v5-4q1-2 2 0v5-3q1-2 2 0v7q0 4-4 4z"/></svg><span>Hands</span><strong id="rvSignalHands"></strong></div>
        <div><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l1 5-2 4v2h5v-1l-2-2 2-3 1-5m3 0-1 5 1 6h4v-1l-2-2 1-5M2 17h16"/></svg><span>Legs</span><strong id="rvSignalLegs"></strong></div>
      </div>
      <small id="rvFitHint" role="status">Choose a host to see their controls.</small>
      <details id="rvMotion" hidden>
        <summary>Motion timing <strong id="rvMotionSpan">Measuring</strong></summary>
        <table aria-label="Recent motion on the private picture">
          <thead><tr><th scope="col">Source</th><th scope="col">Per sec</th><th scope="col">Longest gap</th></tr></thead>
          <tbody>
            <tr id="rvLinePicture"><th scope="row">Picture</th><td id="rvSpeedPicture">…</td><td id="rvPausePicture">…</td></tr>
            <tr id="rvLineFace"><th scope="row">Face</th><td id="rvSpeedFace">…</td><td id="rvPauseFace">…</td></tr>
            <tr id="rvLineHands"><th scope="row">Hands</th><td id="rvSpeedHands">…</td><td id="rvPauseHands">…</td></tr>
            <tr id="rvLineLegs"><th scope="row">Legs</th><td id="rvSpeedLegs">…</td><td id="rvPauseLegs">…</td></tr>
          </tbody>
        </table>
        <p>Picture counts frames drawn here. The other rows count new poses used on those frames. Moving out of view can leave a gap.</p>
      </details>
      <button type="button" id="rvHostRetry" aria-describedby="rvFitHint" hidden>Retry character</button>
      <div id="rvRigBody" hidden>
        <button type="button" class="rv-preference" id="rvGlasses" aria-pressed="true"><i>01</i><span>Glasses<small>Frames and both lenses</small></span><em>On</em></button>
        <button type="button" class="rv-preference" id="rvLayer" aria-pressed="true"><i>02</i><span id="rvLayerName">Cardigan</span><em>On</em></button>
        <button type="button" class="rv-preference" id="rvFullBody" aria-pressed="false"><i>03</i><span>Full body<small id="rvBodyLabel">Choose a posture to turn on</small></span><em>Off</em></button>
        <div id="rvPosture" class="rv-posture" role="group" aria-label="Full body posture" aria-describedby="rvBodyLabel"></div>
        <button type="button" class="rv-preference" id="rvSignature" aria-pressed="true"><i>04</i><span>Signature effects<small id="rvSignatureLabel"></small></span><em>On</em></button>
        <button type="button" class="rv-preference" id="rvExpress" aria-pressed="true"><i>05</i><span>Stage expressions<small>Stronger smiles, frowns, anger and surprise</small></span><em>On</em></button>
        <small>${privateFit?'Kept for each character until this fitting ends.':'Saved by character on this computer.'} Returning to Off ends hand gestures.</small>
      </div>
    </details>
    <details class="rv-room rv-costumes">
      <summary><span>Costume burst</span><strong id="rvBurstSummary">Optional</strong></summary>
      <small>${privateFit?'Enable your character to try a six-second swell, air blast and reset.':'Each gift grows the outfit. At 20 it releases a wave of air and resets. Every Rose counts.'}</small>
      <button type="button" id="rvBurst07" class="rv-preference" aria-pressed="false"><i>07</i><span>Moon cat<small id="rvFit07"></small></span><em>Off</em></button>
      <button type="button" id="rvBurst15" class="rv-preference" aria-pressed="false"><i>15</i><span>Scientist<small id="rvFit15"></small></span><em>Off</em></button>
      <small>${privateFit?'Local preview only. Live gifts stay disconnected. Closing the fitting clears these choices.':'Saved separately on this computer. Switching avatars clears the count. No change to the real camera or other gift effects.'}</small>
    </details>
    </div>
  <div class="sh-card"><div class="sh-h"><span>Hands &middot; Face</span><span id="shHandNow"></span></div>
    <div id="rvModes"></div>
    <section id="rvDancePads" aria-label="Dance pads" hidden></section>
    <div id="rvKissRow" hidden>
      <button type="button" class="sh-b" id="rvKiss" aria-describedby="rvKissHint" disabled>
        <svg viewBox="0 0 32 25" aria-hidden="true" focusable="false">
          <path d="M16 23 3 11 5 4 11 2 16 5 21 2 27 4 29 11Z" fill="#c52446" stroke="#ffb08b" stroke-width="1.3" stroke-linejoin="round"/>
          <path d="m3 11 7-3 6 15zm26 0-7-3-6 15z" fill="#81112f"/>
          <path d="M5 4 10 8l6-3 6 3 5-4M10 8h12l-6 15Z" fill="#ed3c54" stroke="#ff997c" stroke-width=".8"/>
          <path d="m6 6 2-2 3-.7M22 4l2 .5" stroke="#fff0df" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
        Blow a kiss
      </button>
      <div><b id="rvKissArt"></b><span id="rvKissHint"></span></div>
      <button type="button" class="sh-b" id="rvTongue" aria-describedby="rvTongueHint" disabled>
        <svg width="27" height="24" viewBox="0 0 30 26" aria-hidden="true" focusable="false">
          <path d="M2 6Q15 11 28 6Q25 18 15 18T2 6Z" fill="#3b111b" stroke="#ffb990" stroke-width="1.6"/>
          <path d="M8 13Q15 9 22 13V17C22 26 8 26 8 17Z" fill="#ef526e" stroke="#ff9e96" stroke-width="1.3"/>
          <path d="M15 13V17M10 18Q10 20 12 20" fill="none" stroke="#ffcbba" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
        Tongue out
      </button>
      <span id="rvTongueHint">Tap to stick your tongue out.</span>
    </div>
    <details id="rvMoveGuide" class="sh-note" style="margin:6px 0 11px;line-height:1.55" hidden>
      <summary style="cursor:pointer;color:#ffd292;font-weight:700">How to move fire</summary>
      <div style="margin:7px 0 0 4px;padding:0 10px;border-left:2px solid #c9263d">
        <b>Light</b> &nbsp; Lift one flat palm and hold it still.<br>
        <b>Blow</b> &nbsp; Bring that flame beside your mouth, relax your lips, then purse them for a beat. Uses face tracking.<br>
        <b>Drop</b> &nbsp; Lower that hand, turn the palm down and hold it open.<br>
        <b>Throw</b> &nbsp; Cup both hands, let the ball grow, then push forward.<br>
        <b>Clap</b> &nbsp; Bring both hands together and separate for embers.
      </div>
    </details>
    <div class="sh-g c3" id="rvFit" style="margin:7px 0">
      <label style="display:grid;align-content:center;gap:3px;font-size:11px;color:#decfc8">Who is hosting<select id="rvHost" style="font:600 14px Segoe UI;background:#241e1c;border:1px solid #625653;border-radius:6px;color:#fff;padding:3px"><option value="1">Host 1</option><option value="2">Host 2</option><option value="3">Host 3</option></select></label>
    </div><div class="sh-g c2" style="margin-bottom:6px"><button type="button" class="sh-b" id="rvCalibrate">Calibrate face &amp; hands<small>Guided setup</small></button><button type="button" class="sh-b" id="rvExport">Save show log</button></div><button type="button" class="sh-b" id="rvPractice" style="width:100%;margin-bottom:6px">Private rehearsal<small>Test gestures &amp; phone · 30 min</small></button><div class="sh-g c4" id="shHands"></div>
    <div class="sh-g c4" id="shFace" style="margin-top:6px"></div>
    <div class="sh-setup" id="shSetup" hidden></div>
    <div class="sh-note" id="shFaceNote"></div></div>
</div>`;
    document.body.appendChild(tab);
    window.RVReviewBoard?.mount($('rvRun'),say);
    window.RVCardDesk?.mount($('rvCards'),vt,offlineFit);
    window.RVTimerDesk?.mount($('rvStreamTimer'));
    window.RVSceneDesk?.mount($('rvSceneDesk'),vt);
    window.RVColorDesk?.mount($('rvColors'),()=>{const v=vt();if(v){v.claim();v.sendAvatar()}});
    // the SHOW button: on the board's top bar (before its tools), else floating
    const btn = mk('button'); btn.id = 'shBtn'; btn.type = 'button'; btn.innerHTML = 'SHOW<small>F9</small>'; btn.title = 'The SHOW tab: every live control, one click each (F9)';
    btn.addEventListener('click', () => toggle());
    const tools = document.querySelector('#bd .bd-tools');
    if (tools && tools.parentNode) tools.parentNode.insertBefore(btn, tools); else { btn.id = 'shBtn'; const f = mk('div'); f.id = 'shFloat'; f.appendChild(btn); document.body.appendChild(f); }

    $('shClose').addEventListener('click', () => toggle(false));
    $('shCheck').addEventListener('click', check);
    if(privateFit){
      btn.dataset.fitting='true';
      $('rvWardrobe').open=true;
      $('rvObsLink').onclick=e=>{
        if(e.isTrusted&&!e.currentTarget.disabled)linkPicture(vt()?.st?.srv,false);
      };
      $('shCheck').textContent='Camera check';
      $('shCheck').appendChild(mk('small','','Private fitting'));
      $('rvRoomLight').closest('details').hidden=true;
      $('rvCameraWatch').onclick=e=>{
        if(!e.isTrusted)return;
        if(lensRun)stopPreview();else startPreview();
        roomPaint(vt());
      };
      $('rvSmallPicture').onclick=e=>{
        if(!e.isTrusted||e.currentTarget.hidden||lensRun)return;
        const tracker=$('trk')?.contentWindow?.__tracker;
        if(!tracker?.previewAvailability||!tracker.smallPicture)return;
        const show=tracker.previewAvailability(vt()?.st.srv?.camera)==='off';
        if(!show&&!restoredPicture)return;
        tracker.smallPicture(show);restoredPicture=show;
        roomPaint(vt());
      };
      const costume=mk('button');
      costume.type='button';costume.id='rvCostumeCue';costume.disabled=true;
      costume.innerHTML='<span>Preview air burst</span><small>Choose 07 or 15</small>';
      costume.setAttribute('aria-pressed','false');
      $('rvBurst15').after(costume);
      costume.onclick=e=>{
        if(!e.isTrusted||costume.disabled||!S.open||document.hidden)return;
        const v=vt(),ack=room(),cue=costumeCue(v,ack);
        if(!cue.ready)return;
        const on=!cue.playing,at=Date.now(),character=v.settings.character;
        costumeRequest={character,at,on};
        v.v8Cmd({action:'fitting-costume',character,on,at});
        roomPaint(v);
      };
      costume.closest('details').addEventListener('toggle',e=>{if(!e.target.open)stopCostumeCue();});
      const lights=mk('button','sh-b');
      lights.type='button';lights.id='rvHouseCue';lights.hidden=true;
      lights.innerHTML='<strong>Stage lights</strong><small></small><i aria-hidden="true"></i>';
      lights.setAttribute('aria-pressed','false');
      lights.onclick=()=>{
        const v=vt(),ack=room();
        if(!activeHost(v)||ack?.character!==v.settings.character||ack.hostModel!=='ready'||
           ack.venue?.id!==v.settings.bg||ack.venue?.state!=='ready'||typeof ack.studio?.active!=='boolean')return;
        v.v8Cmd({action:'fitting-lights',character:v.settings.character,room:ack.venue.id,
          on:!lightsPlaying(ack),at:Date.now()});
      };
      $('rvVenues').after(lights);
      const friend=mk('button','sh-b','');
      friend.type='button';friend.id='rvFittingMochi';friend.disabled=true;
      friend.setAttribute('aria-pressed','false');friend.setAttribute('aria-describedby','rvHandsHint');
      friend.innerHTML='Mochi<small>Private prop</small>';
      friend.onclick=()=>{
        const v=vt(),ack=room();
        const character=guestTarget(v,ack);
        if(!character)return;
        v.v8Cmd({action:'fitting-prop',character,on:!ack.mochi.prop,at:Date.now()});
      };
      $('rvPopper').before(friend);
      $('rvPopper').hidden=true;
      $('shPins').hidden=true;
    }
    $('rvMaskSee').onclick=()=>window.RVMonitor?.mask?.open();
    $('shReconnect').addEventListener('click', reconnect);
    $('shSafe').addEventListener('click', () => (pref.safe ? safeOff() : safeOn(false)));
    $('shAuto').addEventListener('click', () => { pref.auto = !pref.auto; save(); say(pref.auto ? 'AUTO SAFE is on: under 24 fps for 5 seconds puts the light look on by itself.' : 'AUTO SAFE is off.'); paint(); });
    const B = (host, o) => { const b = mk('button', 'sh-b' + (o.cls ? ' ' + o.cls : '')); b.type = 'button'; b.innerHTML = '<span></span>' + (o.sub ? '<small></small>' : '') + (o.key ? '<kbd></kbd>' : ''); b.firstChild.textContent = o.label; if (o.sub) b.querySelector('small').textContent = o.sub; if (o.key) b.querySelector('kbd').textContent = o.key; if (o.id) b.id = o.id; b.addEventListener('click', o.go); host.appendChild(b); return b; };
    // THE HATTER COUNTDOWN (Dec 12): ONE press starts the show opening (the same as the SHOW card's Start countdown, its length
    // from the minutes box there, 0.5 = 30 s); a second press stops it. Zero -> the opening sting -> the live Mask on black.
    B($('shPresets'), { id: 'shCountdown', label: 'Countdown', sub: 'start the show opening', cls: 'big hot', go: () => { const b = $('showStart'); if (b && !b.disabled) { const was = b.textContent === 'Stop the countdown'; b.click(); say(was ? 'Countdown stopped.' : 'Countdown started: the Hatter sleeps on the tubes. Zero = the opening, then the live Mask on black.'); } else say('The countdown needs the Mask ON (and Camera mode off).'); } });
    for (const [id, p] of Object.entries(K.PRESETS)) B($('shPresets'), { id: 'shP-' + id, label: p.label, sub: p.sub, cls: 'big' + (id === 'hatter' ? ' hot' : id === 'chill' ? ' chrome' : ''), go: () => runPreset(id) });
    const L = window.VTLogic;
    // Keep pad positions steady when access changes. A disabled pad never
    // enters Mask mode or starts a preset.
    const cast = window.RVCast;
    for (const m of K.MASKS) B($('shMasks'), { id:'shM-'+m.id, label:m.label, go:()=>step('maskStyle',m.id) });
    function castPads() {
      const styles = L?.maskStylesOffered() || ['classic'];
      const ready = cast?.ids.filter(cast.allows).length || 0;
      $('rvCastCount').textContent = ready+' of 6 ready';
      for (const m of K.MASKS) {
        const b = $('shM-'+m.id);
        b.disabled = !styles.includes(m.id);
        b.title = b.disabled ? 'Needs account access and matching avatar files' : m.label;
      }
      const show = $('shP-hatter');
      if (show) show.disabled = !cast?.allows('hatter');
      if ($('shCountdown')) $('shCountdown').lastElementChild.textContent =
        cast?.allows('hatter') ? 'Hatter opening' : 'show opening';
      for (const [n,id] of hostIds) {
        $('rvSelect'+n).disabled = $('rvBurst'+n).disabled = !cast?.allows(id);
      }
    }
    castPads();
    cast?.subscribe(castPads);
    for (const w of K.offered(K.WORLDS, (id) => !L || L.maskBgKnown(id))) {
      const venue=L?.VENUES?.includes(w.id);
      const button=B($(venue?'rvVenues':'shWorlds'),{id:'shW-'+w.id,label:w.label,
        sub:venue?w.kind:w.kind==='3d'?'3D':w.kind==='2d'?'world':'',go:()=>{
          const v=vt(); if(!v)return;
          window.RVSceneDesk?.touched();
          const leavingVenue=w.id==='black'&&L?.VENUES?.includes(v.settings.bg);
          if(!v.settings.mask && (venue||leavingVenue)) { v.setBg(w.id);return; }
          if(venue && v.settings.camMode) { say('Turn off Camera mode to use a venue.');return; }
          if(!v.settings.mask && activeHost(v)){
            if(w.id==='black')v.setBg('black');
            else say('Choose one of the three music venues to keep this character.');
            return;
          }
          step('maskBg',w.id);
        }});
      // This custom property is consumed in js/host28/dance-pads.css.
      // Resolve the venue art from the board, not the consuming stylesheet.
      if(venue)button.style.setProperty('--place','url("'+new URL('assets/ui/thumbs/bg-'+w.id+'.webp',document.baseURI).href+'")');
    }
    for (const m of K.MOMENTS) B($('shMoments'), { id: 'shMo-' + m.id, label: m.label, key: m.key, cls: m.id === 'drop' || m.id === 'clip' ? 'hot' : '', go: () => { if (m.id === 'opener' && window.RVOpening) { window.RVOpening.press(); return; } if (!press(m.sel)) say(m.label + ' is not ready right now (' + whyOff(m.sel) + ').'); } });
    B($('rvFightBar'),{id:'rvFight',label:'Start fight',sub:'Keep current mask',go:()=>{
      const v=vt();
      // FIX-F (19 Dec): the fight also runs on a 3D or classic host (js/host28/host-boss.js, the host's own ack), so only the avatar must be on.
      if(!v.live.on){say('Turn on your avatar first.');return;}
      if(v.KILL?.v8){say('The boss fight is switched off in this build.');return;}
      const f=v.v8Ack()?.fight;
      if(!f)v.v8Set({on:true,fightSong:true,bossMusic:true});
      v.v8Fight(); paint();
    }});
    B($('rvFightBar'),{id:'rvMusic',label:'Start music',sub:'Mortis Rex',go:()=>{
      const v=vt();
      if(!v.v8Ack()?.fight){say('Start a fight first.'); return;}
      v.v8Set({bossMusic:true});v.hostReq('show-refresh');v.v8Cmd({action:'music-retry'});
      say('Checking the song and retrying the theme.');paint();
    }});
    $('rvExport').onclick = () => {
      const data = {...window.rv27Report?.exportData(),...window.RVReviewBoard?.log(),handDrops:vt()?.handDrops?.()};
      if (!data?.events?.length&&!data?.moments?.length) { say('Waiting for the avatar to send its first event.'); return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
      link.download = 'ReactivVibe-show-' + Date.now() + '.json';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    };
    roomBind();
    paintMode = window.RVHandModes.mount($('rvModes'), mode => { vt().pickHands(mode); paint(); });
    guidedSetup();
    rehearsal=window.RVRehearsalView?.mount(vt,savedSpan);
    if(rehearsal)$('rvPractice').onclick=rehearsal.open;
    $('rvHost').value=String(slot());
    $('rvHost').onchange=()=>{chooseHost(Number($('rvHost').value));$('rvHost').value=String(slot());if(hostNews())say(hostNews());paint();};
    B($('rvFit'),{id:'rvFitHands',label:'Fit hands',sub:'Open both hands',go:fitHands});
    if (!show31) {      // one magic system on this desk: no older gestures or particles to switch to
    B($('shHands'), { id: 'shHandPow', label: 'Custom', sub: 'saved gestures', go: () => { vt().chooseHandMode('custom'); paint(); } });
    B($('shHands'), { id: 'shHandPart', label: 'Particle', sub: 'Particle Play', go: () => setHandKind('particle') });
    B($('shHands'), { id: 'shHandSetup', label: 'Hands setup', sub: 'spells and hands', go: () => setup('hands') });
    }
    B($('shFace'), { id: 'shFaceCam', label: 'Face Cam', sub: 'your real face + powers', go: () => { if (!setFaceCam(!faceCamOn())) say('Face Cam is not in this build yet.'); } });
    { const w = mk('div', 'sh-fcp'); w.id = 'shFcPresets'; w.innerHTML = '<span>Face Cam look</span>'; $('shFace').after(w);
      for (const [id, label] of FC_PRESETS) { const b = mk('button', 'sh-b', label); b.type = 'button'; b.id = 'shFcP-' + id; b.addEventListener('click', () => { setFcPreset(id); paint(); }); w.appendChild(b); } }
    B($('shFace'), { id: 'shFaceSetup', label: 'Face setup', sub: 'triggers · tongue', go: () => setup('face') });
    B($('rvFit'), { id:'shRestFace', label:'Rest face', sub:'Relax for 1.5 seconds', go:()=>{
      const v=vt();
      if(!v.settings.mask || !v.live.on) { say('Turn on the mask and tracker first.'); return; }
      faceRestAt=Date.now(); v.claim(); v.sendAvatar();
      say('Relax your face and look ahead for 1.5 seconds.'); paint();
    }});
    B($('shFace'), { id: 'shFaceMoves', label: 'Wink & nod', sub: 'winks · brows · nods', cls: 'hot', go: () => { setFaceMoves(!pref.faceMoves); say(pref.faceMoves ? 'Wink & nod is on: wink, brows up, big smile, cheek puff, tongue, sneer, mouth O, head shake (NOPE), nod (APPROVED).' : 'Wink & nod is off.'); paint(); } });
    { const w = mk('div', 'sh-sens'); w.innerHTML = '<span>Wink &amp; nod sensitivity</span><button type="button" class="sh-b" id="shFmLess">-</button><b id="shFmSens">1.00</b><button type="button" class="sh-b" id="shFmMore">+</button>'; $('shFace').after(w);
      $('shFmLess').addEventListener('click', () => { setFaceMoves(undefined, pref.faceSens - 0.25); paint(); });
      $('shFmMore').addEventListener('click', () => { setFaceMoves(undefined, pref.faceSens + 0.25); paint(); }); }
    B($('shFace'), { id: 'shCamMode', label: 'Camera mode', sub: 'real face, effects only', go: () => { const v = vt(); if (v) { const enter=(privateFit&&!v.settings.mask)||!v.settings.camMode;ensureMask(); v.setCamMode(enter); } } });
    S.built = true;
  }
  // SHOW CHECK (an extra): one click, GO or what to fix (read from the board's own status lights, the tracker and the avatar's answer)
  function check() {
    const v = vt(); if (!v) return;
    if(privateFit){
      if(window.RVHostCheck?.active){
        // Use the same local guide as LIVE Link, retaining the private session.
        window.location.hash='setup';return;
      }
      const d=v.st.srv?.delivery;
      say(!d?.sceneReady?'Connect RV Tracker or use a camera visible in your current OBS scene.':
        !window.RVHostCheck?.tracking()?'Keep your face in the camera picture.':
        !v.live.on?'Camera ready. Turn on your private picture.':
        !d.pictureReady?'Waiting for the picture. Reopen it from LIVE Link if you closed it.':
        'Your private picture is ready. Use Connect OBS to link the portrait. Audio stays off.');
      return;
    }
    const s = (id) => { const e = $(id); return e ? e.dataset.s || 'off' : 'off'; };
    const k = v.st.maskAck, fps = S.ring.length ? S.ring[S.ring.length - 1] : 0;
    const r = K.showCheck({ scale:K.OBS30, on: !!v.live.on, fps, tracker: K.trackerLine(v.tracker()), link: s('dkStLink'), obs: s('dkStObs'), music: s('dkStMusic'), maskErr: v.settings.mask && k && k.error && k.error !== 'loading' ? k.error : '' });
    const bad = r.items.filter((it) => !it.ok);
    S.check = { at: performance.now(), r };
    say(r.all ? 'GO: avatar, frames, tracking, LIVE Link, OBS and music are all good.' : (r.go ? 'GO, but: ' : 'NOT YET: ') + bad.map((it) => it.label + ' - ' + it.fix).join('  |  '));
    paint();
  }
  function whyOff(sel) { const e = document.querySelector(sel); return !e ? 'not in this build' : (e.title || e.getAttribute('data-why') || 'greyed on the board').slice(0, 80); }
  // Move the original controls here temporarily. In particular there must only be one sign uploader and keyed preview.
  function setup(which) {
    const box = $(which === 'sign' ? 'rvSignSetup' : 'shSetup');
    const id = which === 'sign' ? 'signCard' : which === 'hands' ? 'handsCard' : 'faceCamCard', el = $(id);
    if (!el) { say(which === 'hands' ? 'The Hands card is not in this build.' : 'Face setup comes with the Face Cam build.'); return; }
    if (S.setupOpen === id) { putBack(); return; }
    putBack();
    S.homes[id] = { parent: el.parentNode, next: el.nextSibling, hidden: el.hidden };
    box.appendChild(el); el.hidden = false; box.hidden = false; S.setupOpen = id;
    if (which === 'sign') {
      $('rvEditSign').setAttribute('aria-expanded','true');
      window.VTSignCard?.placement?.touch();
    }
  }
  function putBack() {
    const id = S.setupOpen; if (!id) return; const el = $(id), h = S.homes[id];
    if (el && h && h.parent) { h.parent.insertBefore(el, h.next && h.next.parentNode === h.parent ? h.next : null); el.hidden = h.hidden; }
    S.setupOpen = ''; $('shSetup').hidden = true;
    $('rvSignSetup').hidden = true;
    $('rvEditSign').setAttribute('aria-expanded','false');
  }
  function say(t) { S.say = t; S.sayUntil = performance.now() + 5000; const e = $('shSay'); if (e) e.textContent = t; }
  function toggle(on) {
    if (!S.built) return;
    const want = on === undefined ? $('shTab').hidden : !!on;
    if (want && !S.open) { if (show31) holdHands(false); else vt().chooseHandMode('off'); }      // (sweep B1: on the 3.1 desk opening it ends setup: his hand powers come back)
    if (!want){if(privateFit)stopCostumeCue();window.RVMonitor?.mask?.close();guide?.close();putBack();}
    $('shTab').hidden = !want; S.open = want;
    if (want) paint();
  }

  // ---------------------------------------------------------------- once a second: the health, the auto safe; twice a second: the lights
  function meter(c, ring) {
    const g = c.getContext('2d'), w = c.width, h = c.height; g.clearRect(0, 0, w, h);
    const y = (f) => h - 4 - Math.min(1, f / 35) * (h - 8);
    g.strokeStyle = 'rgba(255,226,214,.12)'; g.lineWidth = 1; for (const f of [15, 30]) { g.beginPath(); g.moveTo(0, y(f)); g.lineTo(w, y(f)); g.stroke(); }
    g.strokeStyle = 'rgba(255,179,71,.45)'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(0, y(K.OBS30.low)); g.lineTo(w, y(K.OBS30.low)); g.stroke(); g.setLineDash([]);
    if (ring.length < 2) return;
    const dx = w / 59;
    g.beginPath(); ring.forEach((f, i) => { const X = w - (ring.length - 1 - i) * dx; if (i) g.lineTo(X, y(f)); else g.moveTo(X, y(f)); });
    g.lineTo(w, h); g.lineTo(w - (ring.length - 1) * dx, h); g.closePath();
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(224,40,58,.55)'); gr.addColorStop(1, 'rgba(224,40,58,0)'); g.fillStyle = gr; g.fill();
    g.beginPath(); ring.forEach((f, i) => { const X = w - (ring.length - 1 - i) * dx; if (i) g.lineTo(X, y(f)); else g.moveTo(X, y(f)); });
    g.strokeStyle = '#ff4a5c'; g.lineWidth = 2.5; g.stroke();
  }
  function second() {
    if(!S.open) window.RVReviewBoard?.paint();
    const v = vt(); if (!v) return;
    window.RVSceneDesk?.tick(v,pref.safe);
    const fps = v.live.on && Number(v.st.ackFps) > 0 && performance.now() - (v.st.ackAt || -1e9) < 4000 ? Number(v.st.ackFps) : 0;
    S.ring = K.pushRing(S.ring, fps, 60);
    try { prewarmTick(); } catch (e) { /* the world warms when picked, as before */ }
    // A missing picture cannot join two unrelated runs of good or poor
    // frame rates. Require consecutive seconds around the change.
    if(show31&&!(fps>0)){S.auto.lowN=0;S.auto.okN=0;}
    const r = K.autoSafe(S.auto, fps, K.OBS30);
    S.auto = r.state;
    if (r.act==='clear'&&show31&&pref.safe?.auto&&pref.safe===S.appliedAuto)safeOff(true);
    if (r.act === 'apply') { if (pref.auto) safeOn(true); else { S.auto.safe = false; S.suggest = performance.now(); say('FRAMES ARE DROPPING (under 24 fps). Press SAFE MODE for the light look.'); } }
    if (S.open) paint();
  }
  const room=()=>{const v=vt(),isMask=v.settings.mask;
    const ack=isMask?v.st.maskAck:v.st.heroAck,stamp=isMask?v.st.maskAckAt:v.st.heroAckAt;
    return v.live.on && ack && performance.now()-stamp<3600 ? ack : null;
  };
  // The private portrait receives no pictures until a real control click.
  // The session ends rather than following a different camera or account.
  let lensPort=null,lensRun=null,lensSequence=0,restoredPicture=false;
  const smallPicture=v=>$('trk')?.contentWindow?.__tracker?.previewAvailability?.(v?.st.srv?.camera);
  function previewKey(v,cam){
    if(!privateFit||!lensPort||document.hidden||!v?.live?.on||v.panel?.active===false||!v.settings.mask||
       !v.settings.camMode||guide?.active?.()||v.st.srvFails||v.st.recovering||
       !cam?.on||!cam.tracking||cam.input!=='webcam')return '';
    const srv=v.st.srv, state=srv?.delivery;
    if(!srv?.privateLensCandidate||srv.privateOutput||state?.active||state?.virtual||!srv.lookScope||!srv.camera||srv.obs!=='ok'||!state?.privatePreview||
       !state.sceneReady||state.phoneOnly||!state.signature||srv.capture?.mode!=='shots'||
       v.st.applied!=='shots|'+srv.camera+'|0'||smallPicture(v)!=='ready')return '';
    return srv.lookScope+'|'+state.signature+'|'+srv.privateLensCandidate+'|'+slot();
  }
  function stopPreview(){
    const r=lensRun;if(!r)return;
    lensRun=null;clearInterval(r.watch);r.check?.abort();
    try{r.tracker.borrowPreview(null,null);}catch(_){}
    try{lensPort?.postMessage({stop:r.id});}catch(_){}
  }
  async function startPreview(){
    const v=vt(),key=previewKey(v,room()?.cameraFx);
    if(!key||lensRun)return;
    const tracker=$('trk')?.contentWindow?.__tracker;
    if(!tracker?.borrowPreview)return;
    const revision=v.st.srv.privateLensCandidate;
    const r=lensRun={id:++lensSequence,tracker,last:performance.timeOrigin+performance.now(),pending:0,check:new AbortController()};
    const valid=()=>lensRun===r&&key===previewKey(v,room()?.cameraFx)&&$('trk')?.contentWindow?.__tracker===tracker;
    r.watch=setInterval(()=>{
      if(lensRun===r&&(!valid()||performance.timeOrigin+performance.now()-r.last>(r.check?2150:580)))stopPreview();
    },90);
    // Never arm from an old heartbeat. An off-air receipt has to follow
    // this click, belong to the current input and arrive before expiry.
    let receipt;
    try{
      const response=await fetch('/api/vt/state?privateLens=1',{signal:r.check.signal,cache:'no-store'});
      if(response.ok)receipt=await response.json();
    }catch(_){/* unknown output status keeps the portrait transparent */}
    if(!valid()||receipt?.privateLens!==revision||performance.timeOrigin+performance.now()-r.last>2150){
      if(lensRun===r)stopPreview();
      return;
    }
    r.check=null;r.last=performance.timeOrigin+performance.now();
    const sent=tracker.borrowPreview(v.st.srv.camera,(image,at)=>{
      if(!valid()){if(lensRun===r)stopPreview();return;}
      if(r.pending||at<=r.last||image.width!==360||image.height>960)return;
      r.pending=at;
      createImageBitmap(image).then(bmp=>{
        if(!valid()||Math.abs(performance.timeOrigin+performance.now()-at)>230){
          bmp.close();r.pending=0;return;
        }
        try{lensPort.postMessage({id:r.id,at,bmp},[bmp]);}
        catch(_){bmp.close();stopPreview();}
      },()=>{if(lensRun===r)stopPreview();});
    },revision);
    if(!sent)stopPreview();
  }
  if(privateFit){
    window.addEventListener('message',e=>{
      if(e.source!==window||e.origin!==location.origin||e.data?.type!=='rv-private-lens'||
         e.data.role!=='board'||e.ports.length!==1)return;
      stopPreview();lensPort?.close();
      const port=lensPort=e.ports[0];
      // A receipt releases the next frame, never a control or command.
      port.onmessage=({data})=>{
        const r=lensRun;
        if(port!==lensPort||!r||data?.id!==r.id)return;
        if(data.stop===true)stopPreview();
        else if(r.pending&&data.at===r.pending){r.last=r.pending;r.pending=0;}
      };
      port.onmessageerror=()=>{if(port===lensPort)stopPreview();};
    });
    window.addEventListener('pagehide',stopPreview);
    window.addEventListener('pagehide',stopCostumeCue);
    document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPreview();stopCostumeCue();}});
  }
  const danceOwnsHands=ack=>!!(ack?.dance?.handsBlocked||ack?.dance?.state==='playing'||ack?.dance?.state==='ending');
  const hostIds=[['07','cat07'],['15','hatter15']];
  let costumeRequest=null;
  function stopCostumeCue(){
    const req=costumeRequest;costumeRequest=null;
    if(!offlineFit||!req?.on||Date.now()-req.at>9500)return;
    vt()?.v8Cmd({action:'fitting-costume',character:req.character,on:false,at:Date.now()});
  }
  function costumeCue(v,ack){
    const n=activeHost(v),id=v.settings.character,current=ack?.costume;
    const enabled=!!n&&v.settings['burst'+n]===true;
    const ready=!!(offlineFit&&enabled&&v.live.on&&v.st.srv?.delivery?.privatePreview&&
      ack?.on&&ack.ready&&ack.character===id&&ack.hostModel==='ready'&&
      current?.id===id&&current.on&&current.ready&&Object.hasOwn(current,'preview'));
    // Let a second click cancel immediately, even before the first reply.
    const pending=!!costumeRequest&&costumeRequest.character===id&&Date.now()-costumeRequest.at<750;
    const playing=ready&&(pending?costumeRequest.on:!!current.preview);
    const units=playing?current.preview?.units||0:0;
    const hint=!n?'Choose 07 or 15':!enabled?'Turn on '+n:!ready?'Waiting for '+n:
      playing?units+' / 20':'20 steps · '+(window.RVLiveDesk?.burstSound?.()?'Sound on':'Silent');
    return {ready,playing,units,hint};
  }
  function costumePaint(v,ack,write){
    const a=v.settings;
    const state=ack?.costume, cue=offlineFit?costumeCue(v,ack):null;
    let summary='Optional';
    for(const [n,id] of hostIds){
      const el=$('rvBurst'+n),on=a['burst'+n]===true,here=state?.id===id;
      const installed=window.RVCast?.allows(id)===true;
      const counter=here&&(!offlineFit||on)&&state.on&&state.ready?(offlineFit?(cue.playing?'Preview':'Ready'):
        state.count+' / 20'+(state.queued?' · '+state.queued+' queued':'')):'';
      const text=!installed?'Private avatar unavailable':here&&!state.ready?'Model needs fitted layers':
          counter||(!on?'Gift effect off':here?'Waiting for the show':'Ready when selected');
      el.setAttribute('aria-pressed',String(on));
      if(el.lastElementChild.textContent!==(on?'On':'Off'))el.lastElementChild.textContent=on?'On':'Off';
      write('rvFit'+n,text);
      if(here&&on)summary=counter||'Waiting for fit';
    }
    if(cue){
      const button=$('rvCostumeCue');
      button.disabled=!cue.ready;
      button.setAttribute('aria-pressed',String(cue.playing));
      button.style.setProperty('--fill',cue.units*5+'%');
      button.firstElementChild.textContent=cue.playing?'Stop preview':'Preview air burst';
      button.lastElementChild.textContent=cue.hint;
      if(cue.playing)summary='Preview · '+cue.hint;
    }
    write('rvBurstSummary',summary);
  }
  // A local guest has no viewer identity. Wait for the actual selected
  // stage, so a click during a transition cannot target the previous host.
  const classicGuest=v=>!v.settings.mask&&['ryo','melanie'].includes(v.settings.character);
  function guestTarget(v,ack){
    if(!offlineFit||!v.live.on||typeof ack?.mochi?.prop!=='boolean')return '';
    // room() returns the inner mask status for masks, the full acknowledgement for avatars.
    if(v.settings.mask){
      if(!ack.drawn||!ack.ok)return '';
      if(v.settings.camMode)return ack.cameraFx?.on&&(ack.mochi.prop||ack.cameraFx.tracking)?'camera':'';
      return !ack.cam?.on&&!ack.cameraFx?.on?'mask':'';
    }
    if(!ack.on||!ack.ready||ack.mask||ack.character!==v.settings.character)return '';
    return (classicGuest(v)||activeHost(v)&&ack.hostModel==='ready')?v.settings.character:'';
  }
  function activeHost(v){
    if(v.settings.mask)return '';
    return hostIds.find(pair=>pair[1]===v.settings.character)?.[0]||'';
  }
  // Show and the private camera check operate a single host preference.
  // The master switch retains its previous setting for each character.
  function mountPosture(strip,setup,refresh){
    const paths={
      off:'M10 2v7 M6 5a7 7 0 1 0 8 0',
      auto:'M3 7V3h4 M13 3h4v4 M17 13v4h-4 M7 17H3v-4 M10 6v8 M7.5 8.5 10 6l2.5 2.5 M7.5 11.5 10 14l2.5-2.5',
      seated:'M9 4a1.8 1.8 0 1 1-3.6 0A1.8 1.8 0 0 1 9 4 M7 8v3h6l1 6h2 M3 8v6h7 M5 14v3',
      standing:'M12 4a2 2 0 1 1-4 0a2 2 0 0 1 4 0 M5 11l2-3h6l2 3 M8 8v4l-1 5 M12 8v4l1 5'
    };
    const items=(setup?['off',...poses]:poses).map(value=>{
      const b=mk('button');b.type='button';
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      const path=document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d',paths[value]);svg.setAttribute('viewBox','0 0 20 20');
      svg.setAttribute('aria-hidden','true');svg.appendChild(path);
      b.append(svg,value[0].toUpperCase()+value.slice(1));
      b.onclick=()=>{
        const v=vt(),n=v&&activeHost(v);
        if(!n||b.disabled||strip.hidden||setup&&(v.live.on||guide?.active?.()||!privateFit))return;
        const on=value!=='off',key='fullBody'+n;
        if(v.settings[key]===on&&(!on||posture(n)===value))return;
        v.claim();
        if(on){
          if(!pref.postures||typeof pref.postures!=='object'||Array.isArray(pref.postures))pref.postures={};
          pref.postures[slot()+'-'+n]=value;
          save();
        }
        v.settings[key]=on;v.save();v.sendAvatar();refresh(v);
      };
      strip.appendChild(b);
      return {b,value};
    });
    return (v,disabled=false)=>{
      const n=v&&activeHost(v);
      strip.hidden=!n;
      if(!n)return;
      const current=v.settings['fullBody'+n]?posture(n):'off';
      for(const {b,value} of items){
        const pressed=String(current===value);
        if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
        b.disabled=disabled;
      }
    };
  }
  let paintPosture=null;
  function hiddenPerch(v,ack){
    const g=ack?.mochi;
    return !!(activeHost(v)&&ack?.on&&ack.ready&&ack.hostModel==='ready'&&ack.character===v.settings.character&&
      !danceOwnsHands(ack)&&g?.perched&&g.perchHidden&&!g.stale&&!g.error);
  }
  function canCenterPerch(v,ack){
    if(!hiddenPerch(v,ack)||ack.mochi.held||ack.hostGuests?.busy||v.KILL?.place||typeof v.resetPlace!=='function')return false;
    const p=v.placeNow?.();
    // The portrait lens still applies if the selected model has no leg rig.
    const full=v.settings['fullBody'+activeHost(v)]===true&&ack.lowerBody?.frameMix>=.99;
    return !!p&&(p.x!==0||p.y!==0||(full?p.zoom<1:p.zoom!==1));
  }
  let retrySent=null;
  function failedHost(v,ack){
    const id=v.settings.character;
    return !!(v.live.on&&activeHost(v)&&window.RVCast?.allows(id)===true&&ack?.on&&
      ack.character===id&&ack.hostModel==='invalid'&&Number.isSafeInteger(ack.hostFailure)&&ack.hostFailure>0);
  }
  function failureHint(code){
    switch(code){
      case 'read':return 'The character file could not be read.';
      case 'face':return 'The character’s facial controls could not load.';
      case 'rig':return 'The character’s movement controls could not load.';
      case 'render':return 'The graphics engine could not draw the character.';
      default:return 'The 3D model could not open.';
    }
  }
  const rigKeys=n=>[['rvGlasses','glasses'+n],['rvLayer',n==='07'?'bag07':'cardigan15'],['rvFullBody','fullBody'+n],['rvSignature','signature'+n],['rvExpress','expressionStage'+n]];
  function bodySignal(v,n,ack,tracker){
    const source=tracker?.stats,data=source?.lowerBody,cam=ack?.lowerBody;
    const age=performance.timeOrigin+performance.now()-source?.now;
    const live=age>=-1&&age<1050&&performance.now()-v.st.heroAckAt<2200;
    const mode=posture(n),seat=mode==='seated'||(mode==='auto'&&cam?.posture==='seated');
    const ready=live&&data?.host===v.settings.character&&data.active&&(data.desktop||data.phonePose)&&data.confidence>0&&
      cam?.mode==='tracking'&&cam.confidence>0;
    const label=seat?'Seated':mode==='standing'||cam?.posture==='standing'?'Standing':'Auto';
    if(!v.settings['fullBody'+n])return ['idle','Off','Choose a posture to turn on'];
    if(!v.live.on)return ['idle','Standby',mode==='auto'?'Auto · Follow my posture':label+' · Ready for Show'];
    if(!cam)return ['find','Waiting','Waiting for the leg rig'];
    if(danceOwnsHands(ack))return ['idle','Dance','Dance pad controls the body'];
    if(ready)return ['ok',seat?'In view':'Tracked',label+' · Legs in view'];
    if(live&&cam.mode==='acquiring')return ['find','Finding','Finding the floor. Rest both feet.'];
    if(live&&cam.mode==='coasting')return ['find','Brief gap','Brief gap · Holding the framing'];
    if(data?.faults&&!data.active)return ['find','Offline','Pose reader unavailable. Keep the portrait.'];
    if(mode==='seated')return ['idle','Seated','Seated portrait · Feet optional'];
    if(source?.phone?.live&&!data?.paired){
      if(!live)return ['find','Waiting','Keep RV Tracker open on your phone.'];
      if(data?.poseState==='unavailable')return ['find','No video','Phone decoder unavailable. Use Seated or choose another camera.'];
      if(data?.poseState==='video')return ['find','No video','Retry your phone picture in the mirror check.'];
      if(!data?.phonePose)return ['find','Starting','Opening your phone picture for body tracking.'];
      return ['find',seat?'Seated':'Framing','Show the phone both hips, knees and shoes.'];
    }
    if(seat)return ['idle','Seated','Seated portrait · Feet optional'];
    if(!live||!data?.desktop)return ['find','Waiting','Body camera paused. Check OBS.'];
    return ['find','Portrait',mode==='standing'?'Keep both shoes in view.':'Show hips, knees and feet, or choose Seated.'];
  }
  // The operator sees the last measured signals from the selected portrait.
  // A connected phone or a camera in the OBS list is not a tracked face.
  function motionTiming(v,ack,ready,write){
    const panel=$('rvMotion'),timing=ack?.studio?.pace;
    const fresh=ready&&performance.now()-v.st.heroAckAt<2200&&timing?.host===v.settings.character;
    panel.hidden=!fresh;
    if(!fresh)return;
    write('rvMotionSpan',timing.span<6000?'Measuring':'Last 6 s');
    for(const name of ['Picture','Face','Hands','Legs']){
      const row=timing[name.toLowerCase()],line=$('rvLine'+name);
      line.hidden=!row;
      if(!row)continue;
      const ready=Number.isFinite(row.rate)&&Number.isFinite(row.gap);
      write('rvSpeed'+name,ready?String(row.rate):row.waiting?'…':'–');
      write('rvPause'+name,ready?row.gap+' ms':row.waiting?'…':name==='Picture'?'Paused':'No signal');
    }
  }
  // Read this host's current evidence, never cached labels from the last rig.
  function nativeSignals(v,ack,n,tracker){
    const stats=tracker?.stats,now=performance.now();
    const age=performance.timeOrigin+now-stats?.now,lag=now-v.st.heroAckAt;
    const ready=!!(v.live.on&&n&&!v.settings.mask&&ack?.on&&ack.ready&&
      ack.character===v.settings.character&&ack.hostModel==='ready'&&lag>=0&&lag<2200);
    const fresh=ready&&age>=-2&&age<1400&&stats.lastFrameAgo>=0&&
      stats.lastFrameAgo+age<(stats.phone?.live?1100:1420);
    const dance=ready&&danceOwnsHands(ack);
    const face=fresh&&['fidelity','perf'].includes(ack.faceDriver);
    const hands=fresh&&Number.isInteger(ack.trackedHands)?ack.trackedHands:0;
    const legs=bodySignal(v,n,fresh||dance?ack:null,tracker);
    return {fresh,dance,face,hands,legs,
      Face:face?['ok','Tracked']:['find','Waiting'],
      Hands:dance?['idle','Dance']:hands?['ok',hands>1?'Both':'One']:['find','Waiting'],
      Legs:legs};
  }
  function fittingSignal(v,ack,n,loaded,tracker,write){
    const panel=$('rvRigInput');
    panel.hidden=!(n&&loaded&&v.live.on);
    motionTiming(v,ack,!panel.hidden,write);
    if(panel.hidden)return '';
    const label=(id,state,caption)=>{
      const el=$('rvSignal'+id),parent=el.parentElement;
      if(parent.dataset.signal!==state)parent.dataset.signal=state;
      write(el.id,caption);
    };
    const stats=tracker?.stats,phone=!!stats?.phone?.live;
    const signals=nativeSignals(v,ack,n,tracker);
    const {fresh,face,dance,hands,legs}=signals,g=ack.hostGuests;
    const full=!!v.settings['fullBody'+n];
    const enabled=v.settings.handFx&&v.settings.handFxKind!=='particle'&&['flow','fire','space'].includes(v.handMode());
    const fxHands=enabled&&fresh&&g?.on&&g.ready&&g.reason==='ready'&&g.tracking?g.inFrame||0:0;
    for(const key of ['Face','Hands','Legs'])label(key,signals[key][0],signals[key][1]);
    if(!fresh)return 'Waiting for a fresh picture. Reopen the portrait in LIVE Link if you closed it.';
    if(!face)return phone?'Look at the phone and keep your face in view.':'Center your face in the visible OBS camera.';
    if(dance)return 'Your face is live. Press the lit pad to return to your own movement.';
    if(!hands)return g?.reason==='joints'?'The finger rig is unavailable. Reload the character.':
      phone?'Keep your face and an open palm together in the phone picture. Hands track even with effects off.':
        'Keep your face and an open palm together in the camera picture.';
    if(full&&legs[0]==='find')return legs[2];
    if(!enabled)return (hands>1?'Both hands are tracking. ':'One hand is tracking. ')+'Choose Flow or Fire for effects.';
    if(!fxHands)return 'Arms are following you. Turn your palms toward the camera for Mochi.';
    if(fxHands===1)return 'One hand is ready for Mochi. Show the other for two-hand gestures.';
    return ack.mochi?.prop?'Both hands are in view. Follow the cues under Front row.':
      'Both hands are in view. Add Mochi under Front row.';
  }
  function rigPaint(v,ack,write,tracker){
    const n=activeHost(v),a=v.settings;
    const model=n&&ack?.on&&ack.character===a.character?ack.hostModel:null;
    const loaded=model==='ready'&&ack.ready===true;
    const failed=failedHost(v,ack),button=$('rvHostRetry');
    // A lost command can be tried by hand again after one status window.
    // A new failure is a new decision. No timer resends the command.
    if(retrySent&&(!failed||retrySent.id!==a.character||retrySent.failure!==ack.hostFailure||
      performance.now()-retrySent.at>=3600))retrySent=null;
    button.hidden=!failed;button.disabled=!failed||!!retrySent;
    if(failed)write('rvHostRetry',retrySent?'Retrying…':'Retry '+(n==='07'?'Moon cat':'Scientist'));
    const st=loaded&&ack.costume?.id===a.character?ack.costume:null,cam=loaded?ack.lowerBody:null;
    const parts=st?.available;
    for(const [num,id] of hostIds){
      const b=$('rvSelect'+num),available=window.RVCast?.allows(id)===true;
      if(num==='07')b.hidden=v.st?.srv?.melanie3d===false;   // show switch melanie3d
      b.disabled=!available;b.setAttribute('aria-pressed',String(n===num));b.classList.toggle('on',n===num);
      const text=available?n===num?'Selected':'Select host':'Unavailable';
      if(b.lastElementChild.textContent!==text)b.lastElementChild.textContent=text;
    }
    const inputHint=privateFit?fittingSignal(v,ack,n,loaded,tracker,write):'';
    write('rvRigSummary',!n?'Choose a host':!v.live.on?'Standby':loaded?n+(privateFit?' · On screen':' · Ready'):
      retrySent||model==='loading'?'Loading…':failed?n+' · Retry available':'Waiting for model');
    $('rvRigBody').hidden=!n;
    window.RVDancePads?.paint(v);
    $('rvKissRow').hidden=!n;
    const kiss=st?.kiss;
    const tease=$('rvTongue');
    const heldFace=v.live.faceFor===a.character&&v.live.face&&v.live.face!=='auto';
    tease.disabled=!loaded||!!heldFace||!!kiss?.active||!!kiss?.blocked||!!ack?.mochi?.busy||
      performance.now()<(Number(tease.dataset.release)||0);
    write('rvTongueHint',!v.live.on?'Turn on your avatar first.':!loaded?'Waiting for this host.':heldFace?'Press Use my face first.':
      kiss?.active||kiss?.blocked||ack?.mochi?.busy?'Finish the current move first.':
      'Tap to stick your tongue out.');
    $('rvKiss').disabled=!loaded||!kiss?.ready||kiss.blocked||kiss.active;
    if(n){
      write('rvKissArt',n==='07'?'Ruby heart · petals and butterfly':'Ruby heart · sparks and gold orbit');
      write('rvKissHint',!v.live.on?'Turn on your avatar first.':!loaded?'Waiting for the selected host.':
        !kiss?.ready?'This overlay needs the glass heart effect.':
        kiss.blocked?'Finish the Mochi or fire move first.':kiss.active?'In flight…':
        kiss.automatic?'Hold open fingers just below your lips, pucker, then sweep out. A lit palm blows fire.':
        'Tap to send one. For the gesture, turn on Signature effects and choose Flow or Fire.');
    }
    if(!n){write('rvFitHint','Select an installed host to change the outfit, framing and signature effects.');return;}
    write('rvFitHint',!v.live.on?'Appearance settings are saved while the show is off.':
      privateFit?(failed?(retrySent?'Reloading the character.':failureHint(ack.hostReason)):
        !loaded?'Waiting for the selected character in your private picture.':
        inputHint):
      failed?(retrySent?'Reloading the character.':failureHint(ack.hostReason))+' Your camera stays covered.':
      model==='loading'?'Loading the character. Your camera stays covered.':!loaded?
      (model?'The model could not be opened. Check the installed character before going live.':'Waiting for the selected character.'):
      ack.faceDriver==='idle'?'Waiting for the face tracker.':(n==='07'?'Hold up one finger in Fire. Sweep an arm at a musical peak.':'The meter follows the artist. Big drops lift the ears and light the hat.'));
    write('rvLayerName',n==='07'?'Shoulder bag':'Cardigan');
    const layer=$('rvLayer');
    layer.hidden=n==='07'&&parts?.bag!==true;
    for(const [i,id] of ['rvFullBody','rvSignature','rvExpress'].entries()){
      const number='0'+(i+(layer.hidden?2:3)),label=$(id).firstElementChild;
      if(label.textContent!==number)label.textContent=number;
    }
    write('rvSignatureLabel',n==='07'?'Butterfly and velvet petals':'Music meter, ear lift and Atom');
    paintPosture?.(v,loaded&&!cam);
    write('rvBodyLabel',loaded&&!cam?'This character has no leg rig':
      bodySignal(v,n,loaded?ack:null,tracker)[2]);
    for(const [el,key] of rigKeys(n)){
      // A hidden pair of glasses still exists. Visibility is a preference,
      // while availability comes from the meshes bound to this exact model.
      const b=$(el),on=!!a[key],available=!loaded||(
        el==='rvLayer'?!parts||(n==='07'?parts.bag:parts.cardigan):el==='rvGlasses'?!parts||parts.glasses:el==='rvFullBody'?!!cam:true);
      const value=!available?'Missing':on?'On':'Off';
      b.disabled=!available;
      b.setAttribute('aria-pressed',String(on&&available));if(b.lastElementChild.textContent!==value)b.lastElementChild.textContent=value;
    }
  }
  // The menu belongs to this authenticated board, including when F9 is
  // closed. The OBS canvas never receives the controls or a picture of it.
  let menuPanel,menuCanvas,menuExpiry;
  const menuSlots=[['Cover','record'],['Sound','wave'],['Orbit','orbit'],['Trails','flow'],['Hands','bolt'],['Close','exit']];
  function menuIcon(c,s){
    c.lineWidth=1.65;c.lineCap='round';c.lineJoin='round';c.beginPath();
    if(s==='record'){c.arc(0,0,9,0,Math.PI*2);c.moveTo(2.5,0);c.arc(0,0,2.5,0,Math.PI*2);c.moveTo(-6,-1);c.lineTo(-4,-4);}
    if(s==='wave')for(let i=-2;i<=2;i++){const h=[4,7,10,5,3][i+2];c.moveTo(i*4,-h);c.lineTo(i*4,h);}
    if(s==='orbit'){c.ellipse(0,0,11,4,-.56,0,Math.PI*2);c.moveTo(7,0);c.arc(0,0,7,0,Math.PI*2);}
    if(s==='flow')for(let i=-1;i<=1;i++){c.moveTo(-10,i*5+3);c.bezierCurveTo(-3,i*5-6,4,i*5+6,10,i*5-4);}
    if(s==='bolt'){c.moveTo(2,-10);c.lineTo(-7,1);c.lineTo(-1,1);c.lineTo(-3,10);c.lineTo(7,-2);c.lineTo(1,-2);c.closePath();}
    if(s==='exit'){c.moveTo(-6,-6);c.lineTo(6,6);c.moveTo(-6,6);c.lineTo(6,-6);}
    c.stroke();
  }
  function cameraMenu(m){
    clearTimeout(menuExpiry);
    const v=vt();
    if(!m?.open||!v?.live?.on||!v.settings.mask||!v.settings.camMode||!['flow','fire','space'].includes(v.handMode())){
      if(menuPanel)menuPanel.hidden=true;
      return;
    }
    if(!menuPanel){
      menuPanel=mk('aside');menuPanel.id='rvPrivateMenu';
      menuPanel.setAttribute('aria-label','Private camera effects. Point at an effect and hold to choose.');
      menuCanvas=mk('canvas');menuCanvas.width=656;menuCanvas.height=288;
      menuPanel.append(mk('strong','','PRIVATE  ·  Point and hold to choose'),menuCanvas);
      document.body.appendChild(menuPanel);
    }
    menuPanel.hidden=false;
    // Expire if the host closes OBS or the relay disconnects mid-gesture.
    menuExpiry=setTimeout(()=>{menuPanel.hidden=true;},750);
    const c=menuCanvas.getContext('2d');if(!c)return;
    c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,328,144);
    menuSlots.forEach(([label,symbol],i)=>{
      const active=m.hot===i,selected=m.selected===i;
      c.save();c.translate(64+(i%3)*100,41+Math.floor(i/3)*62);
      c.beginPath();c.moveTo(-45,-18);c.lineTo(-36,-27);c.lineTo(45,-27);c.lineTo(45,18);c.lineTo(36,27);c.lineTo(-45,27);c.closePath();
      c.fillStyle=active?'#781833':selected?'#391222':'#100f1a';c.fill();c.lineWidth=active?1.6:.9;
      c.strokeStyle=active?'#ffe49c':selected?'#f26180':'#8f8089';c.stroke();
      c.strokeStyle=active?'#ffdda5':i===5?'#d3ced3':'#ff7189';c.translate(0,-8);menuIcon(c,symbol);
      c.fillStyle='#fff4e9';c.font='bold 12.5px "DK Chakra Petch", "Segoe UI", sans-serif';c.textAlign='center';
      c.fillText(i===4?(m.fire?'Fire':v.handMode()==='space'?'Space':'Flow'):label,0,25);
      if(active&&m.fill>0){c.fillStyle='#f7d58a';c.fillRect(-34,31,68*m.fill/100,2.5);}
      c.restore();
    });
    if(m.x>=0&&m.y>=0){
      c.fillStyle='#fff5c4';c.strokeStyle='#521329';c.lineWidth=1.3;
      c.beginPath();c.arc(m.x,m.y,4.4,0,Math.PI*2);c.fill();c.stroke();
    }
  }
  function roomBind(){
    paintPosture=mountPosture($('rvPosture'),false,v=>roomPaint(v));
    vt()?.bindHypeBar?.($('rvHypeBar'));
    if(window.VTSignCard && $('signCard')){
      $('rvSignTools').hidden=false;
      $('rvEditSign').onclick=()=>setup('sign');
      $('rvToggleSign').onclick=()=>{
        const sign=vt().settings.sign;
        if(!sign.file)return;
        if(!sign.on)$('signOn').click();
        else window.VTSignCard.toggle('sign');
        roomPaint(vt());
      };
    }
    for(const [n,id] of hostIds)$('rvSelect'+n).onclick=()=>{
      const v=vt();if(!window.RVCast?.allows(id))return;
      // MASKHANDS (Dec 19 playtest): on 3.1 a host pick keeps his hand powers (it used to switch them Off and save that,
      // so the Hatter host and every Mask after it showed no hand effects until he found Flow / Fire again)
      if(!show31)v.chooseHandMode('off');v.setCharacter(id);roomPaint(v);
    };
    $('rvHostRetry').onclick=()=>{
      const v=vt(),ack=room();
      if(retrySent||!failedHost(v,ack))return;
      retrySent={id:ack.character,failure:ack.hostFailure,at:performance.now()};
      v.v8Cmd({action:'host-retry',character:ack.character,failure:ack.hostFailure});
      roomPaint(v);
    };
    for(const [id] of rigKeys('07'))$(id).onclick=()=>{
      const v=vt(),n=activeHost(v);if(!n||$(id).hidden||$(id).disabled)return;
      const key=rigKeys(n).find(x=>x[0]===id)[1];
      v.claim();v.settings[key]=!v.settings[key];v.save();v.sendAvatar();roomPaint(v);
    };
    for(const [n] of hostIds)$('rvBurst'+n).onclick=()=>{
      if (!window.RVCast?.allows(n==='07'?'cat07':'hatter15'))return;
      const v=vt(),key='burst'+n;
      v.claim();v.settings[key]=!v.settings[key];v.save();v.sendAvatar();roomPaint(v);
      say('Costume burst '+(v.settings[key]?'on':'off')+' for '+n+(offlineFit?' for this fitting.':'. Saved on this computer.'));
    };
    $('rvWakeHere').onclick=()=>{const v=vt();v.claim();v.settings.rollcall=true;v.save();v.sendAvatar();say('Name cards are on.');};
    setInterval(()=>{try{hidePaint(vt());}catch{}},1000);      // the Performance page shows the same list while this tab is closed
    $('rvHideList').onclick=e=>{
      const key=e.target?.closest?.('button[data-uid]');if(!key||performance.now()-hideAt<1050)return;
      const uid=key.dataset.uid,name=key.dataset.name,off=hiddenViewers.has(uid);hideAt=performance.now();
      vt().hostReq(off?'viewer-show':'viewer-hide',{uid});
      if(off)hiddenViewers.delete(uid);else hiddenViewers.set(uid,name);
      say(off?name+' can come back.':name+' is off the picture for this LIVE.');hidePaint(vt());
    };
    $('rvGiftRetry').onclick=()=>{
      const v=vt(),m=room()?.missiles;
      if(!m||m.blocked||m.loading||m.retrying)return;
      if(!m.on||v.settings.msl===false){v.claim();v.settings.msl=true;v.save();v.v8Cmd({action:'missiles',on:true,vol:v.settings.mslVol});}
      if(!m.ready)v.v8Cmd({action:'retry-gift-layer'});
      say('Checking the gift animation. The show stays on.');
    };
    $('rvPopper').onclick=()=>{
      const ack=room();
      if(!ack||danceOwnsHands(ack))return;
      vt().v8Cmd({action:'mochi-pop',on:!ack.mochi?.armed});
    };
    $('rvCenterPerch').onclick=()=>{
      // This changes only the selected host's saved framing, never the
      // guest, wardrobe, hand mode or the separately placed OBS elements.
      const v=vt(),ack=room(),button=$('rvCenterPerch');
      if(button.hidden||button.dataset.host!==v.settings.character||!canCenterPerch(v,ack))return;
      v.resetPlace();
      roomPaint(v);
    };
    $('rvTongue').onclick=()=>{
      const v=vt(),ack=room(),button=$('rvTongue');
      if(button.disabled||!activeHost(v)||ack?.character!==v.settings.character||
          ack.hostModel!=='ready'||ack.costume?.kiss?.active||ack.costume?.kiss?.blocked||ack.mochi?.busy)return;
      button.disabled=true;button.dataset.release=String(performance.now()+1150);
      v.v8Cmd({action:'host-tongue',character:v.settings.character,at:Date.now()});
    };
    $('rvKiss').onclick=()=>{
      const v=vt(),ack=room(),s=ack?.costume?.kiss;
      if(activeHost(v)&&ack?.character===v.settings.character&&ack.hostModel==='ready'&&s?.ready&&!s.blocked&&!s.active)
        v.v8Cmd({action:'host-kiss',character:v.settings.character});
    };
    $('rvShelf').onclick=()=>vt().v8Cmd({action:'camera-shelf',on:!room()?.cameraFx?.menu});
    $('rvReaction').onclick=()=>vt().v8Cmd({action:'camera-reactions',on:!room()?.cameraFx?.reaction});
    $('rvLens').onclick=()=>vt().v8Cmd({action:'camera-lens',on:!room()?.cameraFx?.lens});
    $('rvBoost').onclick=()=>vt().v8Cmd({action:'camera-boost',on:!room()?.cameraFx?.boost});
    $('rvCheek').onclick=()=>{
      const cam=room()?.cameraFx;
      if(cam?.cheekArmed||cam?.cheekReady)vt().v8Cmd({action:'camera-cheek',on:!cam.cheekArmed});
    };
    for(const [id,action] of [['rvHeat','camera-heat'],['rvConfused','camera-huh'],['rvTears','camera-tears']]){
      $(id).onclick=()=>{const cam=room()?.cameraFx;if(cam?.stageReady||(id==='rvTears'&&cam?.tearsLeft>0))vt().v8Cmd({action});};
    }
  }
  // This action links only the private picture window. The server checks
  // ownership, the current drawing and idle outputs again before each write.
  let linking=null,lastLink=null;
  async function linkPicture(srv,restore){
    const p=srv?.privatePicture,v=vt();
    if(!privateFit||!srv?.lookScope||!p||p.issue||p.busy||linking||restore&&!p.restore||
      document.hidden||!v?.live?.on||v.st.srv!==srv||v.panel?.active===false)return;
    const job=linking={scope:srv.lookScope,restore};
    lastLink=null;
    if(S.built)paintPicture(v);
    let result;
    try{
      const r=await fetch('/api/vt/obs-picture',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({lookScope:job.scope,action:restore?'restore':'link'})});
      if(r.ok)result=await r.json();
    }catch{/* The next heartbeat is authoritative. */}
    linking=null;
    if(job.scope!==vt()?.st?.srv?.lookScope)return;
    lastLink={scope:job.scope,srv:v.st.srv,linked:!!result?.ok,preview:!!result?.preview,
      reason:result?.reason||(!result?.ok?'connection':'')};
    if(S.built)paintPicture(v);
  }
  function paintPicture(v){
    const srv=v.st.srv,p=srv?.privatePicture,button=$('rvObsLink'),wrap=$('rvObsGo');
    if(!button||!wrap)return;
    if(lastLink&&lastLink.srv!==srv)lastLink=null;
    const busy=!!linking||p?.busy;
    const status=lastLink?.srv===srv&&lastLink?.scope===srv?.lookScope?lastLink:p;
    const issue=!srv?.lookScope?'account':!v.live.on?'launch':p?.issue||status?.reason;
    // A link records a previous action. The open window, scene and outputs
    // must still agree. Only an explicitly connected show can suggest sending.
    const session=$('rdRecorder')?.dataset?.session;
    const condition=window.RVPictureCondition?.();
    const match=status?.preview===true?p?.capture==='preview':p?.capture==='signal';
    const idle=srv?.privateOutputKnown===true&&srv?.privateOutput===false;
    const linked=!!status?.linked&&!issue&&!busy;
    const connected=linked&&condition==='visible'&&idle&&match;
    const outputNote=p?.outputs==='active'?'OBS output in use. Check Replay Buffer and all other outputs before linking.':
      p?.outputs==='unknown'?'Cannot confirm all OBS outputs. Check Replay Buffer and OBS before linking.':'';
    const warning=p?.capture==='wrong'?'Check Window Capture. The controls may be visible in OBS.':
      p?.capture==='layers'?'Check every visible source in the LIVE Link scene. Keep the controls hidden.':
      outputNote&&(linked||issue==='active'||!issue)?outputNote:
      !linked?'':
      condition==='hung'?'Open Troubleshoot to restart the unresponsive Picture window.':
      condition==='loading'?'Wait for the Picture window to finish loading.':
      condition!=='visible'?'Restore the Picture window in Troubleshoot. Wave and check that OBS follows.':
      !idle?'Check all OBS outputs. Keep them off while you verify the picture.':
      p?.capture==='inactive'?'No picture signal. Check the source eye, crop and fit in OBS.':
      p?.capture==='manual'?'Check the moving portrait in your manual OBS source.':
      p?.capture==='hidden'?'Check the eye beside the portrait source in OBS.':
      p?.capture==='missing'?'The dedicated scene is missing. Recheck with OBS outputs off.':
      p?.capture==='elsewhere'?'A different scene is selected in OBS. Check the intended scene.':
      !match?'Compare the moving portrait with OBS Program and Preview before continuing.':'';
    const notes={
      account:'OBS linking needs LIVE Link paired and ready on this PC. Check the pairing card in the LIVE Link window (pairing takes about 2 minutes).',
      launch:'Open your private picture first. Linking is optional.',
      tracking:'Move back into view. Wait for tracking to resume.',
      phone:'Face Cam needs a moving phone picture. Check RV Tracker and USB.',
      camera:'Face Cam needs a moving camera picture. Look at Your camera in Setup.',
      picture:'Keep the portrait open and visible. Wait for the first moving picture.',
      connection:srv?.obs==='off'||srv?.obs==='password'?'Check the WebSocket connection in OBS under Tools.':
        srv?.obs==='ok'?'Check the OBS connection and retry.':'Open OBS on this computer. Leave its outputs off while linking.',
      active:'OBS is already in use. Linking waits until all outputs are off.',
      changed:'Your scene or picture changed. Recheck when you want to use the LIVE Link scene.',
      select:'A different scene is selected. Recheck to select the LIVE Link scene.',
      custom:'The saved scene or source was edited. Check the LIVE Link scene in OBS.',
      occupied:'That name is already in use. Choose a different name for the other scene or source.',
      version:'This OBS connection lacks scene identifiers. Check your OBS version.',
      size:'Check the canvas size in OBS Settings → Video, then try again.',
      studio:'Turn on Studio Mode in OBS to preview the portrait while your tracking camera stays on Program.',
      waiting:'Keep the portrait visible and check Window Capture in the LIVE Link scene.',
    };
    const title=busy?'Checking OBS…':warning?'Check OBS picture':connected?'Scene linked · Check picture':
      issue==='active'?'OBS · Output in use':issue&&status?.reason?'OBS · Check connection':'OBS · Portrait';
    const note=busy?'Checking the portrait and idle outputs. Keep the window visible.':
      warning?warning:
      connected&&session!=='connected'?'Keep all OBS outputs off. Wave and compare the Picture window with '+(status.preview?'Studio Preview.':'OBS.'):
      connected?(status.preview?'Check Studio Preview. Choose Preview as the Virtual Camera output before pressing Start Virtual Camera in OBS.':
        'Check the portrait in OBS, then press Start Virtual Camera yourself. Audio stays off here.'):
      notes[issue]||'Selects a separate LIVE Link scene. Only the portrait goes to OBS. Leave it selected to restore it with your phone next time.';
    const label=busy?'Checking…':p?.saved||connected?'Recheck OBS':'Connect OBS';
    if($('rvObsState').textContent!==title)$('rvObsState').textContent=title;
    if($('rvObsNote').textContent!==note)$('rvObsNote').textContent=note;
    if(button.textContent!==label)button.textContent=label;
    button.disabled=!!(busy||!p||!srv?.lookScope||!v.live.on||p.issue||v.panel?.active===false);
    wrap.dataset.linked=connected?'yes':'no';
  }
  // Everybody up now, and whoever the host took off. Built only when the list changes, so a press never lands on a moved key.
  const hiddenViewers=new Map();let hideAt=-Infinity,hideDrawn='';
  function hidePaint(v){
    const box=$('rvHideList'),up=Array.isArray(v?.st?.srv?.stageUp)?v.st.srv.stageUp:[];if(!box)return;
    if(performance.now()-hideAt>8000)for(const p of up)hiddenViewers.delete(p.uid);      // up again: a new LIVE, or undone
    const rows=[...Array.from(hiddenViewers,([uid,name])=>({uid,name,off:true})),...up.filter(p=>!hiddenViewers.has(p.uid))];
    const srv=v?.st?.srv,line=srv?.stageLine>0?' · '+srv.stageLine+' waiting':'',seen=srv?.attendance?.count;
    const head=(up.length?up.length+' up':'Nobody up yet')+line+(Number.isSafeInteger(seen)&&seen>0?' · '+seen+' checked in':'');
    const now=JSON.stringify([rows,head]);if(now===hideDrawn)return;hideDrawn=now;
    $('rvHideNow').textContent=hiddenViewers.size?hiddenViewers.size+' hidden':up.length?up.length+' up':'Nobody up';
    $('rvHideCount').textContent=head;
    box.replaceChildren(...rows.map(p=>{
      const key=document.createElement('button'),small=document.createElement('small'),name=document.createElement('span');
      key.type='button';key.className='sh-b'+(p.off?' on':'');key.dataset.uid=p.uid;key.dataset.name=p.name;
      key.setAttribute('aria-pressed',String(!!p.off));name.textContent=p.off?p.name+' (hidden)':p.name;key.append(name);key.title=p.off?'Hidden for this LIVE. Press to undo.':'Take this Mochi off the picture for this LIVE.';small.textContent=p.off?'Hidden · press to undo':'Hide';key.append(small);return key;
    }));
  }
  function roomPaint(v,tracker=v.tracker?.()) {
    const ack=room(),ready=!!ack,r=ack?.hereFeedback,g=ack?.missiles,guest=ack?.mochi,cam=ack?.cameraFx;
    const write=(id,msg)=>{const el=$(id);if(el.textContent!==msg)el.textContent=msg};
    if(!$('rvSignTools').hidden){
      const sign=v.settings.sign, visible=sign.file&&sign.on&&v.live.signShow!==false;
      const button=$('rvToggleSign'), label=visible?'Hide sign':'Show sign';
      if(button.firstElementChild.textContent!==label)button.firstElementChild.textContent=label;
      button.disabled=!sign.file;
      write('rvSignName',sign.file||'Choose your video');
      const hint=visible&&window.VTSignCard?.signLine?.();
      write('rvSignHint',!sign.file?'Choose your video first':!sign.on?'Turn on for all avatars':
        hint&&(hint[0]==='busy'||hint[0]==='bad')?hint[1]:'S · Show or hide');
      button.title=visible&&hint?hint[1]:label;
      $('rvEditSign').classList.toggle('on',S.setupOpen==='signCard');
      button.classList.toggle('on',!!visible);
    }
    const tally=v.st.srv?.attendance;
    $('rvCheckins').hidden=!tally;
    if(tally){
      const number=tally.count,known=Number.isSafeInteger(number);
      const issue=({
        idle:'Waiting for your verified TikTok LIVE.',checking:'Checking the website…',
        heartbeat:'XP waits for the website to see this LIVE. Everyone is queued.',
        reconnecting:'Reconnecting to this LIVE. XP continues by itself.',
        limited:'XP is not getting through yet: website busy. Everyone is queued.',retrying:'XP is not getting through: website unavailable. Retrying by itself.',
        account:'XP is not getting through. Check your host account in LIVE Link.',
        unavailable:'XP is not getting through: the website check-in is off. Retrying by itself.',
        contract:'XP is not getting through: the website needs the check-in update.'
      })[tally.state];
      write('rvCheckinCount',known?number.toLocaleString()+' linked '+(number===1?'viewer':'viewers')+' checked in':'Automatic check-in');
      write('rvCheckinState',tally.overflow?'The check-in list reached its limit. Some sightings could not be saved.':
        issue||'Private · Once per show · '+(tally.pending?tally.pending+' waiting':'No chat command needed'));
    }
    costumePaint(v,ack,write);rigPaint(v,ack,write,tracker);
    const send=$('rvObsGo'),delivery=v.st.srv?.delivery;
    send.hidden=!privateFit&&(!v.live.on||!delivery?.sceneReady||delivery.virtual!==false||delivery.active);
    if(privateFit){
      paintPicture(v);
    }else if(!send.hidden){
      const t=ready?'Your show is in OBS. Check sound, then press Start Virtual Camera in OBS.':'Waiting for the OBS picture. Leave Virtual Camera off until you see your show.';
      if(send.lastElementChild.textContent!==t)send.lastElementChild.textContent=t;
    }
    hidePaint(v);
    const a=$('rvPopper'),b=$('rvShelf'),hands=ready&&(v.settings.mask||!!activeHost(v)||classicGuest(v))&&v.settings.handFx&&v.settings.handFxKind!=='particle'&&['flow','fire','space'].includes(v.handMode());
    const off=v.settings.rollcall===false||r?.off;
    const issue=offlineFit?'Offline fitting':!ready?(show31?'Waiting for the picture':'Waiting for OBS'):
      tally&&(tally.overflow||['account','contract','unavailable','limited','retrying','heartbeat','reconnecting'].includes(tally.state))?'Check attendance':
      !r||!g?'Check overlay version':g.blocked?'Gift layer unavailable':!g.on?'Cannon off':g.retrying?'Retrying gifts':g.failed?'Gift layer needs help':g.loading?'Loading gifts':!g.ready?'Waiting for gifts':r.errors||r.beyond||r.skipped?'Check name cards':off&&!tally?'Name cards off':'Ready';
    write('rvRoomLight',issue);$('rvRoomLight').dataset.ok=issue==='Ready'?'yes':'no';
    const missing=ready?'This overlay has no current counters.':'Start the overlay to see these numbers.';
    const skipped=(r?.skipped||0)+(r?.beyond||0)+(r?.errors||0);
    const intake=r?.fromLink,fromTikTok=Number.isSafeInteger(intake);
    const figures=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString():'—';
    $('rvPresenceFlow').hidden=!tally||offlineFit;
    if(tally&&!offlineFit){
      write('rvIdentityTotal',figures(tally.identified));
      write('rvPendingTotal',figures(tally.pending));
      write('rvReceiptTotal',figures(tally.count));
      const signals=tally.missing||0;
      // The web receipt covers the entire LIVE, including any checks before
      // this process joined. Never subtract it from local IDs or guest seats.
      const heading=tally.overflow?'Some check-ins could not be queued.':
        tally.state!=='ready'?$('rvCheckinState').textContent:
        signals&&tally.identified===0?'Activity reached LIVE Link without a usable account ID.':
        tally.pending?'Waiting for the website. A queued check can be a repeat.':
        tally.count===0&&tally.identified?'IDs arrived. The website has not confirmed a linked account yet.':
        'Identified here · Checked in across this LIVE · One credit per linked viewer.';
      $('rvReceiptNote').dataset.warn=tally.overflow||tally.state!=='ready'||signals&&!tally.identified?'yes':'no';
      write('rvReceiptNote',heading+(signals&&tally.identified!==0?' '+figures(signals)+(signals===1?' event had':' events had')+' no account ID.':''));
    }
    write('rvChatIn',offlineFit?'Offline fitting. No TikTok events or website receipts.':!r?missing:
      fromTikTok?figures(intake)+(intake===1?' comment':' comments')+' in LIVE Link · '+figures(r.hereFromLink)+' said here':
      figures(r.comments)+(r.comments===1?' comment':' comments')+' in the overlay');
    write('rvHereStatus',offlineFit?'Live greetings stay off while fitting.':!r?missing:
      (off?'Name cards are off. ':'')+figures(r.seen)+' received · '+figures(r.shown||0)+' shown · '+figures(r.waiting||0)+' waiting'+
      (r.repeats?' · '+figures(r.repeats)+(r.repeats===1?' repeat':' repeats'):'')+(r.disabled?' · '+figures(r.disabled)+' while off':'')+
      (skipped?' · '+figures(skipped)+' skipped':'')+(r.recovered?' · '+figures(r.recovered)+' recovered':'')+
      (tally?' · Optional welcome only':''));
    $('rvWakeHere').hidden=offlineFit||!off;
    const why={load:'Could not load the 3D scene.',draw:'Rendering stopped.',graphics:'Graphics interrupted.',missing:'Missing gift files.'};
    write('rvGiftStatus',offlineFit?'Real gifts stay disconnected.':!g?missing:(g.blocked?'Disabled for this source.':!g.on?'Cannon disabled. Other gift effects remain on.':g.retrying?'Trying again shortly.':g.failed?why[g.reason]||'The animation could not load.':g.loading?'Loading · '+g.seconds+'s':g.ready?'Cannon ready.':'Waiting for the scene.')+
      ' '+g.gifts+' gifts accepted · '+g.rendered+' launches · '+g.fallback+' alternate effects'+(g.ms>0?' · '+g.ms.toFixed(1)+' ms to draw':''));
    $('rvGiftRetry').hidden=offlineFit||!g||g.blocked||g.loading||g.retrying||(!g.failed&&g.on&&g.ready);
    write('rvGiftRetry',g&&!g.on?'Enable gift cannon':'Reload gift animation');
    const prop=offlineFit&&guest?.prop===true,character=activeHost(v);
    const cameraProp=!!(offlineFit&&v.settings.mask&&v.settings.camMode&&cam?.on);
    // Show 3.1: no private test guest and no costume preview while the real room is connected.
    if(show31){for(const id of ['rvFittingMochi','rvCostumeCue']){const el=$(id);if(el){el.hidden=true;el.disabled=true;}}}
    if(offlineFit){
      const friend=$('rvFittingMochi'),native=!!character;
      friend.hidden=!native&&!v.settings.mask&&!classicGuest(v);
      friend.disabled=!guestTarget(v,ack);
      friend.classList.toggle('on',prop);friend.setAttribute('aria-pressed',String(prop));
      friend.querySelector('small').textContent=prop?'Put away':cameraProp?'Add private camera prop':'Add private prop';
      friend.style.gridColumn=cameraProp?'1 / -1':'';
      a.hidden=friend.hidden;b.hidden=!cameraProp;
    }
    const hidden=hiddenPerch(v,ack),center=$('rvCenterPerch');
    center.hidden=!canCenterPerch(v,ack);
    if(!center.hidden)center.dataset.host=v.settings.character;
    const inLine=v.st.srv?.stageLine>0?' · '+v.st.srv.stageLine+' waiting':'',frontRow=guest?.n?guest.n+' / 30'+inLine+(guest.perched?' · 1 perched':' on screen'):'Waiting for guests';
    write('rvGuests',hidden?(prop?'Perched · out of view':guest.n+' / 30 · 1 out of view'):
      offlineFit?(!prop?'Chat off for fitting':guest.error?'Could not load Mochi':guest.held?'In hand':guest.perched?'Perched':'Private prop'):frontRow);
    write('rvGuestStatus',offlineFit?'Your private Mochi stays separate from attendance.':!guest?missing:
      guest.error?'Could not load Mochi art.':guest.stale?'Waiting for the website to recheck public appearances.':
      guest.lookup?(guest.n>=30?'All 30 places are filled.'+(v.st.srv?.stageLine?' '+figures(v.st.srv.stageLine)+' waiting, they take turns.':' Check-ins can continue.'):
      figures(guest.n)+' of 30 places used. Joining or saying anything brings a Mochi.'):'Saved looks need the website connection.');
    const lostHost=!!character&&hands&&(!ack?.hostGuests?.tracking||ack.hostGuests.reason!=='ready'||ack.hostGuests.inFrame===0);
    const hint=tracker?.stats?.phone?.live?
      'Keep your face and your whole hand together in the phone picture.':
      'Keep your face and your whole hand together in the camera picture.';
    const dancing=danceOwnsHands(ack);
    a.disabled=dancing||!hands||lostHost||(!guest?.n&&!prop)||!!guest?.held||!!cam?.exclusive||!!cam?.open||!!(cam?.on&&!cam.tracking);
    a.classList.toggle('on',!!guest?.armed);a.setAttribute('aria-pressed',String(!!guest?.armed));
    a.querySelector('small').textContent=dancing?'After the dance':guest?.armed?'Point or cancel':'Arm one shot';
    b.disabled=!cam?.on||!cam.privateMenu||!hands||(!cam.tracking&&!cam.menu);
    b.classList.toggle('on',!!cam?.menu);b.setAttribute('aria-pressed',String(!!cam?.menu));
    b.querySelector('small').textContent=cam?.open?'Turn menu off':cam?.menu?'Clap to open':cam?.on&&!cam.privateMenu?'Use the LIVE Link overlay':'Private on this board';
    const seatHint=hidden&&!guest.held&&!ack.hostGuests?.busy?
      'Mochi is still '+(character==='07'?'at the neckline.':'on the hat brim.')+
      (center.hidden?' Face forward to bring Mochi back into view.':' Center this avatar to bring the perch back into view.'):'';
    write('rvHandsHint',seatHint||(dancing&&hands?'Hand controls return after the dance.':lostHost?(ack?.hostGuests?.reason==='joints'?'Hand tracking needs the finger rig.':hint):cam?.on&&!cam.tracking?'Center your face for tracking. Use Align if the effects miss you.':guest?.held?(cam?.on?'Keep pinching at your open mouth to chew and spit. Close your fist to squeeze or flick to toss.':prop&&character?'Close your fist to squeeze. Try the mouth or '+(character==='07'?'release at the neckline.':'release on the hat brim.'):'Open to drop. Flick to toss. Hold by your mouth to chew.'):guest?.armed?'Point at one Mochi. The star blaster disarms after one shot.':
      cam?.open?'Hold a fingertip on one effect to choose.':cam?.choice==='album'?'Pinch and pull down for the cover. Hold at your open mouth and close to eat.':
      cam?.choice==='viz'?'Turn a palm up to hold the music. Clap again to change.':
      cam?.choice==='hole'?'Hold a fist to charge. Clap again to change.':
      cam?.menu?'Clap to open effects on this board. Turn the menu off for Fire claps.':
      show31&&v.settings.mochiPickup===false?'Pickup is off. Turn it on in the Mochi front row.':
      !hands&&show31&&v.handMode()==='off'?'Open your fingers, then pinch a guest. Hand effects stay off.':
      !hands?'Flow or Fire enables hand controls.':cameraProp?prop?'Pinch Mochi to lift. Bring the pinch to your open mouth to chew and spit.':'Add a private Mochi. No viewer account or attendance is involved.':prop&&guest?.perched?'Pinch Mochi to lift again or select Put away.':prop?'Pinch to lift. Point down for one pulse or swipe an open palm.':character&&guest?.n?'Pinch to lift. Hold a downward point on a Mochi for one pulse. Relax your fingers before the next.':
      offlineFit&&character?'Add Mochi to play with your hands. This prop has no viewer account.':
      'Pinch to lift, squeeze for a squeak, then open to drop or flick to toss. Swipe an open palm to bat one away.'));
    $('rvCameraTools').hidden=!cam?.on;
    if(privateFit){
      const watch=$('rvCameraWatch'),small=$('rvSmallPicture'),available=smallPicture(v),ok=!!previewKey(v,cam);
      watch.hidden=!cam?.on||cam.input==='phone'||cam.source==='camera';
      watch.disabled=!lensRun&&!ok;
      watch.setAttribute('aria-pressed',String(!!lensRun&&!lensRun.check));
      write('rvCameraWatch',lensRun?.check?'Cancel output check':lensRun?'Stop camera preview':'Preview selected camera');
      small.hidden=watch.hidden||!!lensRun||available!=='off'&&!restoredPicture;
      small.setAttribute('aria-pressed',String(available!=='off'));
      write('rvSmallPicture',available==='off'?'Enable Small picture':'Hide Small picture');
      $('rvCameraRate').hidden=watch.hidden;
      write('rvCameraRate',available==='off'?'Tracker preview is off. Select Enable Small picture, then Preview selected camera.':
        v.st.srv?.privateOutput?'Preview unavailable while an OBS output is active.':
        lensRun?.check?'Checking stream, recording and virtual camera in OBS.':
        ok&&v.st.srv?.privateOutputKnown===false?'OBS output status is unknown. Select Preview selected camera to check again.':
        available==='waiting'?'Waiting for a fresh tracker picture. Keep the selected OBS camera visible.':
        ok?'Use off air only. Private picture at up to 10 fps.':
        'Choose a visible, recognized OBS camera in Camera check and center your face.');
    }
    write('rvFaceStatus',!cam?.on?'Real camera effects are available in Camera mode.':
      cam.source==='camera'?(!cam.tracking?'Your camera · center your face.':cam.lens?'Your camera · cartoon stretch on':'Your camera · natural face'):
      privateFit&&cam.source!=='phone'?(cam.input==='phone'?'RV Tracker · waiting for live phone video.':
        cam.lensReady?cam.lens?'Private camera · cartoon stretch on':'Private camera · natural face':
        cam.tracking?'Private tracking · waiting for the selected camera picture.':'Center your face to begin private tracking.'):
      cam.source==='phone'?(cam.input==='legacy'?'Phone video · update the tracker to use the lens.':
        !cam.tracking?'Phone video · center your face.':
        !cam.lensReady?'Phone video · check phone rotation for the lens.':
        cam.lens?'Phone video · cartoon stretch on':'Phone video · natural face'):
      cam.input==='phone'?'Phone tracker · waiting for phone video.':
      cam.tracking?'Tracking only · use your camera picture in OBS.':
      cam.input==='webcam'?'PC camera · center your face.':'Waiting for tracking.');
    $('rvReaction').hidden=!cam?.on;
    write('rvReaction',cam?.reaction?'Turn off tears and highlights':'Add tears and highlights');
    for(const [id,val] of [['rvReaction',cam?.reaction],['rvLens',cam?.lens],['rvBoost',cam?.boost]])$(id).setAttribute('aria-pressed',String(!!val));
    $('rvLens').hidden=!cam?.on||!cam.lensReady&&!cam.lens;
    write('rvLens',cam?.lens?'Turn off cartoon stretch':'Turn on cartoon stretch');
    $('rvBoost').hidden=!cam?.on||typeof cam.boost!=='boolean'||!(cam.lens||cam.reaction);
    write('rvBoost',cam?.boost?'Expression strength · Stage':'Expression strength · Natural');
    $('rvBoost').title=cam?.boost?'Return to natural strength':'Switch to Stage for stronger expressions on small screens';
    const stageFx=!!(cam?.on&&cam.reaction&&cam.boost);
    $('rvStageNote').hidden=!cam?.on||typeof cam.stageReady!=='boolean'||!(cam.reaction||cam.lens);
    const tearsOn=stageFx&&cam.tearsLeft>0;
    write('rvStageNote',tearsOn?'Tears active · Press again to stop.':!cam?.reaction?'Turn on highlights and choose Stage for heat and question marks.':
      !stageFx?'Stage adds heat and question marks.':
      !cam.tracking?'Center your face for Stage expressions.':
      !cam.stageReady?'Stage pauses during other gestures.':
      'Stage adds heat and question marks. Hold an expression or tap a pad.');
    $('rvCameraPads').hidden=!stageFx||(!cam.tracking&&!tearsOn)||typeof cam.stageReady!=='boolean';
    $('rvHeat').disabled=$('rvConfused').disabled=!cam?.stageReady;
    $('rvTears').disabled=!tearsOn&&!cam?.stageReady;
    $('rvTears').setAttribute('aria-pressed',String(tearsOn));
    write('rvTears',tearsOn?'Stop · '+cam.tearsLeft+'s':'Tears · 30s');
    $('rvCheek').hidden=!cam?.on||!cam.lens||typeof cam.cheekReady!=='boolean';
    $('rvCheek').disabled=!(cam?.cheekReady||cam?.cheekArmed);
    $('rvCheek').setAttribute('aria-pressed',String(!!cam?.cheekArmed));
    write('rvCheek',cam?.cheekArmed?'Cancel cheek stretch':'Stretch cheek');
    $('rvCheekHint').hidden=$('rvCheek').hidden;
    write('rvCheekHint',cam?.cheekHeld?'Pull outward. Open your fingers to let go.':
      cam?.cheekArmed?'Show one open hand beside your cheek. Pinch and pull outward.':
      cam?.cheekReady?'Arms one pull for 10 seconds.':'Use Flow with a free hand and close other tools.');
  }
  const lightsPlaying=ack=>ack?.studio?.active===true&&Number.isFinite(ack.studio.ends)&&ack.studio.ends>Date.now();
  let cueAnimation=0;
  function paintLights(v,ack,stage){
    const b=$('rvHouseCue'),actor=activeHost(v);
    // FIX-F (lane E E5): Stage lights exist only where the stage page has the cue engine (js/host28/studio-cue.js, the
    // private fitting); its answer then carries `studio`. On the show build there is none: hide the key, never a dead button.
    b.hidden=!actor||!ack?.studio;
    if(b.hidden)return;
    const ready=stage?.state==='ready'&&ack?.hostModel==='ready'&&typeof ack?.studio?.active==='boolean';
    const active=ready&&lightsPlaying(ack);
    const end=active?ack.studio.ends:0;
    const sig=ack?.costume?.signature===true;
    const hand=ack?.hostGuests;
    const gestures=hand?.on&&hand.ready&&!hand.busy&&hand.tracking&&hand.inFrame>0&&!danceOwnsHands(ack)&&!ack?.mochi?.held;
    const sweep=actor==='07'&&sig&&gestures;
    b.disabled=!ready||(!active&&!!stage?.listening);
    b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active));
    b.firstElementChild.textContent=active?'Stop lights':'Stage lights';
    const note=b.querySelector('small');
    if(cueAnimation){cancelAnimationFrame(cueAnimation);cueAnimation=0;}
    if(!active){
      b.dataset.now='false';b.style.removeProperty('--pass');
      note.textContent=!v.live.on?'Open your private picture':!window.VTLogic?.VENUES?.includes(v.settings.bg)?
        'Choose a venue above':stage?.state==='failed'?'Choose another venue':!ready?'Waiting for the picture':
        stage.listening?'Following music':!sig?'10s silent · room only':actor==='15'?'10s silent · watch the meter and ears':
        sweep?'10s silent · sweep at the gold mark':'10s silent · Flow and one visible hand for petals';
      return;
    }
    const draw=()=>{
      cueAnimation=0;
      if(!S.open||b.hidden)return;
      const t=10-(end-Date.now())/1000;
      const now=t>=5.60&&t<6.26;
      const hint=!sig?'Venue only':actor==='15'?'Watch the hat':sweep?(now?'Sweep now':t<6?'Sweep at the mark':'Stage lights'):'Stage lights';
      const left=t<5.6?Math.ceil(6-t)+'s to peak':now?'Peak':Math.max(0,Math.ceil(10-t))+'s left';
      if(b.dataset.now!==String(now))b.dataset.now=String(now);
      const msg=hint+' · '+left;
      if(note.textContent!==msg)note.textContent=msg;
      b.style.setProperty('--pass',String(Math.max(0,Math.min(1,t/10))));
      if(t<10)cueAnimation=requestAnimationFrame(draw);
    };
    draw();
  }
  function paint() {
    const v = vt(); if (!v || !S.built) return;
    const tracker=v.tracker();
    roomPaint(v,tracker);
    window.RVReviewBoard?.paint();
    window.RVCardDesk?.paint(v);
    const C = (el, c, on) => { if (el) el.classList.toggle(c, !!on); };
    const fps = S.ring.length ? S.ring[S.ring.length - 1] : 0, lv = K.fpsLevel(fps, K.OBS30);
    const fe = $('shFps'); fe.dataset.l = lv; fe.firstChild.textContent = fps > 0 ? String(Math.round(fps)) : '-';
    const ms = v.st.maskAck && Number(v.st.maskAck.drawMs);
    $('shMs').textContent = (fps > 0 ? 'frame ' + (1000 / fps).toFixed(1) + ' ms' : 'avatar off or not linked') + (ms > 0 ? ' · Mask draws in ' + ms.toFixed(1) + ' ms' : '');
    const k = v.st.maskAck; $('shRes').textContent = k && k.w ? k.w + '×' + k.h : '';
    meter($('shMeter'), S.ring);
    const low = S.ring.slice(-60).filter((f) => f > 0), mn = low.length ? Math.min(...low) : 0;
    { const pw = v.st.maskAck && v.st.maskAck.prewarm; $('shPerfTag').textContent = (low.length ? 'low ' + Math.round(mn) : '') + (pw ? (pw.busy ? ' · warming ' + pw.busy : pw.done.length ? ' · 3D warm: ' + pw.done.join(', ') : '') : ''); }
    $('shPerfLine').textContent = lv === 'bad' ? 'Frames are dropping: press SAFE MODE (one click back).' : lv === 'warn' ? 'A little slow. SAFE MODE if it stays here.' : (lv==='off'?(v.live.on?'Waiting for fresh frames from OBS':'Avatar Off · OBS target 30 fps'):'Smooth · OBS target 30 fps');
    if(privateFit&&lv!=='bad'&&lv!=='warn')$('shPerfLine').textContent=lv==='off'?(v.live.on?'Waiting for the private picture':'Avatar off'):'Private picture · Target 30 fps';
    const tl = K.trackerLine(tracker);
    $('shTrkDot').dataset.l = tl.level; $('shTrk').textContent = S.rc ? (S.rc.hard ? 'Restarting ...' : 'Reconnecting ...') : tl.text; $('shSrc').textContent = tl.source;
    const p=tl.phone;
    $('shTrk2').textContent=p?[p.paired?'Body '+p.body+' fps':p.device||'Phone',tl.hands?'Hands '+tl.hands+' fps':'',
      p.stale?'Phone readings paused':Number.isFinite(p.percent)?p.percent+'%':'',
      !p.stale&&Number.isFinite(p.battery)?Math.round(p.battery)+'°C':'',!p.stale&&p.plugged===false?'Unplugged':''
    ].filter(Boolean).join(' · '):tl.level==='bad'?'No picture: press Reconnect.':'';
    C($('shReconnect'), 'pulse', tl.level === 'bad' && !S.rc);
    const sb = $('shSafe'); C(sb, 'on', !!pref.safe); C(sb, 'pulse', !pref.safe && (lv === 'bad' || performance.now() - (S.suggest || -1e9) < 15000));
    sb.firstChild.textContent = pref.safe ? 'SAFE MODE ON' : 'SAFE MODE'; sb.querySelector('small').textContent = pref.safe ? 'press for your look back' : 'light look when frames drop';
    $('shAuto').setAttribute('aria-checked', String(!!pref.auto));
    const pn = K.presetNow(v.settings, { faceCam: faceCamOn(), hasFaceCam: hasFaceCam() });
    for (const id of Object.keys(K.PRESETS)) C($('shP-' + id), 'on', pn === id);
    $('shPresetNow').textContent = pn ? 'on now: ' + K.PRESETS[pn].label : '';
    for (const m of K.MASKS) C($('shM-' + m.id), 'on', v.settings.mask && v.settings.maskStyle === m.id);
    for (const w of K.WORLDS) {
      const b=$('shW-'+w.id); if(!b)continue;
      const venue=window.VTLogic?.VENUES?.includes(w.id), mask=v.settings.mask;
      const chosen=mask ? v.settings.maskBg===w.id : v.settings.bg===w.id;
      b.hidden=!!(activeHost(v)&&!venue&&w.id!=='black');
      b.disabled=!!(mask&&v.settings.camMode&&venue);
      b.setAttribute('aria-pressed',String(chosen&&!b.disabled));
      C(b,'on',chosen&&!b.disabled);
    }
    const preview=$('rvMaskSee'),monitor=window.RVMonitor?.mask;
    preview.hidden=!monitor||v.KILL.place||!v.settings.mask||!!v.settings.camMode;
    const unavailable=preview.hidden?'':monitor.reason();
    preview.disabled=!!unavailable;
    preview.title=unavailable||'Expand this Mask on your control board.';
    $('shMaskNow').textContent = !v.settings.mask?'a hero is on: a pick switches to the Mask':
      v.settings.camMode?'Camera mode':unavailable;
    const choice=v.settings.mask?v.settings.maskBg:v.settings.bg;
    const selected=window.VTLogic?.VENUES?.includes(choice);
    const output=v.settings.mask?v.st.maskAck:v.st.heroAck;
    const age=performance.now()-(v.settings.mask?v.st.maskAckAt:v.st.heroAckAt);
    const current=age<3300&&(v.settings.mask||output?.character===v.settings.character);
    const stage=v.live.on&&selected&&current&&output?.venue?.id===choice?output.venue:null;
    if(privateFit)paintLights(v,output,stage);
    $('shWorldNow').textContent=v.settings.mask&&v.settings.camMode?'Clean camera':
      stage?.changing?'Changing venue':stage?.waiting?'On the next beat':
      privateFit&&stage?.state==='ready'&&lightsPlaying(output)?'Silent cue':
      privateFit&&stage?.state==='ready'&&!stage.listening?'Studio':
      stage?.state==='failed'?(stage.displaying?'Held the last venue':'Venue unavailable'):stage?.state==='loading'?'Loading…':
      selected&&v.live.on?(stage?.listening?'Following music':stage?.state==='ready'?'Waiting for music':'Venue selected'):'';
    for (const m of K.MOMENTS) { const b = $('shMo-' + m.id), src = document.querySelector(m.sel); if (b) { b.disabled = !src || !!src.disabled; C(b, 'on', K.litOf(src)); b.title = b.disabled ? whyOff(m.sel) : ''; } }
    {
      const k=v.v8Ack(), f=k?.fight, q=k?.theme;
      const stop=f?.phase==='ending', song=k?.song||q?.why==='song';
      const playing=q?.state==='playing' && q.audible;
      const fightOff=!v.live.on||!!v.KILL?.v8;
      $('rvFight').disabled=stop||fightOff;      // avatar off also stops a host fight (host-boss.js configure), so nothing is left to end
      $('rvFight').title=fightOff?(v.live.on?'The boss fight is switched off in this build.':'Turn on your avatar first.'):'';
      $('rvFight').firstChild.textContent=stop?'Finishing':f?'End fight':'Start fight';
      $('rvFight').querySelector('small').textContent=f?'Boss '+f.boss+'% · Chat '+f.chat+'%':fightOff&&!v.live.on?'Avatar off':v.settings.mask?'Keep current mask':'Keep current host';
      $('rvFightState').textContent=!f?'Ready':stop?'Finishing':f.phase==='intro'?'Starting':f.left+'s left';
      $('rvMusic').disabled=!f||stop||!!song||playing;
      $('rvMusic').firstChild.textContent=song?'Song first':playing?'Music on':'Start music';
      $('rvMusic').querySelector('small').textContent=song?'Theme paused':'Mortis Rex';
      $('rvThemeStatus').textContent=!f?'Your song stays on. Mortis Rex fills the silence.':
        stop?'Ending the fight':song?'The current song has priority. The theme returns after it ends.':
        q?.why==='no-link'?'Waiting for LIVE Link. Start music checks again.':
        q?.why==='hidden'?'Theme paused while the show is hidden.':
        q?.why==='off'?'Theme muted. Press Start music to turn it on.':
        playing?'Mortis Rex is playing.':q?.state==='blocked'?'Audio paused by browser. Retry Start music.':
        ['none','missing'].includes(q?.state)?'Theme unavailable. Press Start music to retry.':
        q?.state==='waiting'?'Waiting for a clean gap between songs.':'Starting the theme…';
    }
    const log = window.rv27Report?.summary();
    if (log) $('rvExport').textContent = 'Save show log · '+log.fires+' powers · '+log.gifts+' gifts'+(log.missed?' · '+log.missed+' missing':'');
    paintMode(v.settings.handFxKind === 'particle' && v.settings.handFx ? 'particle' : v.handMode());
    $('rvMoveGuide').hidden=v.settings.handFxKind==='particle'||v.handMode()!=='fire';
    if(guide){
      const show=!!v.settings.mask&&!pref.fitOffered[slot()-1]&&!guide.active();
      $('rvFitOffer').hidden=!show;
      if(show)$('rvFitFor').textContent=hostName()+' · Set your resting face and hand size before the show.';
    }
    const fitted=fit.status(Date.now());
    for(const o of $('rvHost').options){const t=hostName(Number(o.value));if(o.textContent!==t)o.textContent=t;}
    if($('rvHost').value!==String(slot()))$('rvHost').value=String(slot());
    $('rvHost').disabled=fitted.busy; $('rvFitHands').disabled=fitted.busy;
    $('rvFitHands').querySelector('small').textContent=fitted.busy ?
      (fitted.state==='measuring'?'Hold still…':'Open both hands') :
      fitted.state==='retry'?'Try again · both hands':savedSpan()?(sessionOnly?'This session':'Span saved'):'Open both hands';
    C($('shHandPow'), 'on', v.handMode() === 'custom' && v.settings.handFxKind !== 'particle'); C($('shHandPart'), 'on', v.settings.handFx && v.settings.handFxKind === 'particle');
    C($('shHandSetup'), 'on', S.setupOpen === 'handsCard'); C($('shFaceSetup'), 'on', S.setupOpen === 'faceCamCard');
    const fc = hasFaceCam(); $('shFaceCam').disabled = !fc; C($('shFaceCam'), 'on', faceCamOn());
    { const st = fcStatus(), cmd = !!(FCC() && typeof FCC().command === 'function'); for (const [id] of FC_PRESETS) { const b = $('shFcP-' + id); b.disabled = !cmd; C(b, 'on', !!(st && st.preset === id)); } } $('shFaceSetup').disabled = !$('faceCamCard');
    $('shFaceNote').textContent = fc ? '' : 'Face Cam (your real face) arrives with the Face Cam build. Face moves work on the Mask now.';
    C($('shCamMode'), 'on', !!v.settings.camMode); C($('shFaceMoves'), 'on', !!pref.faceMoves); $('shFmSens').textContent = pref.faceSens.toFixed(2) + (pref.faceSens > 1 ? ' easier' : pref.faceSens < 1 ? ' harder' : '');
    {
      const fs=v.st.maskAck?.faceMoves, age=Date.now()-faceRestAt;
      const state=faceRestAt && fs?.request===faceRestAt ? fs.calibration : faceRestAt ? 'waiting' : 'idle';
      const busy=state==='waiting'||state==='measuring';
      const button=$('shRestFace'); button.disabled=busy && age<8500;
      button.querySelector('small').textContent=busy && age>=8500 ? 'No signal · retry' :
        ({waiting:'Waiting for tracker',measuring:'Hold still…',ready:'Calibrated this session',retry:'Face lost · retry'})[state] || 'Relax for 1.5 seconds';
    }
    { const fs = v.st.maskAck && v.st.maskAck.faceMoves; $('shFaceMoves').querySelector('small').textContent = pref.faceMoves && fs && fs.on ? (fs.fired ? fs.fired + ' fired · last ' + fs.last : 'on · waiting for a face') : 'winks · brows · nods'; }
    const ck = S.check && performance.now() - S.check.at < 30000 ? S.check.r : null, cb = $('shCheck'); C(cb, 'on', !!(ck && ck.all)); cb.querySelector('small').textContent = privateFit?'Private fitting':ck ? (ck.all ? 'GO' : ck.go ? 'GO, with warnings' : 'NOT YET') : 'GO / NO-GO';
    $('shHandNow').textContent = v.settings.handFx ? (v.settings.handFxKind === 'particle' ? 'Particle Play' : v.handMode().toUpperCase()) : 'hand FX off';
    // the pinned sounds (the board's own pins)
    const pins = Array.from(document.querySelectorAll('#bdPins .bd-sfx')).slice(0, 5), box = $('shPins');
    if (box.childElementCount !== pins.length || pins.some((p, i) => box.children[i].dataset.t !== p.textContent)) {
      box.textContent = '';
      pins.forEach((p, i) => { const b = mk('button', 'sh-b'); b.type = 'button'; b.dataset.t = p.textContent; b.innerHTML = '<span></span><small>sound</small><kbd></kbd>'; b.firstChild.textContent = (p.getAttribute('aria-label') || (p.querySelector('span') || p).textContent || 'Sound').replace(/\s+/g, ' ').trim().slice(0, 18); b.querySelector('kbd').textContent = String((i + 1) % 10); b.addEventListener('click', () => p.click()); box.appendChild(b); });
    }
    if (performance.now() > S.sayUntil) $('shSay').textContent = pref.safe ? 'SAFE MODE is on (the light look). Press it again for your look back.' :
      privateFit?'For full body, choose Auto or Standing and keep both shoes in your camera picture.':'Everything live, one click each. F9 opens and closes this.';
  }

  window.VTShowTab = {
    nativeSignals,
    restorePicture:srv=>{if(privateFit&&srv?.privatePicture?.restore)linkPicture(srv,true);},
    cameraMenu,
    /** the avatar message: Crowd powers (only with the hand powers on; no field = off) */
    handSample,
    fitting:()=>fit.status(Date.now()).busy,
    rehearsing:()=>!!rehearsal?.active(),
    calibrate:()=>{const g=vt()?.settings;if(!guide||g?.mask&&g.camMode&&g.groupCam||rehearsal?.visible())return false;guide.open();return true;},
    calibrating:()=>!!guide?.active(),
    cancelCalibration:()=>guide?.close(),
    pauseCalibration:()=>guide?.pause(),
    hostSlot:slot, hostName, hostBusy, chooseHost, hostNews, hostAsks, nameHost, handSpan:savedSpan, posture, mountPosture,
    fields(m) {
      if (!m) return m;
      if(fit.status(Date.now()).busy && !m.handFx){m.handFx=true;m.handPowers={mode:'off'};}
      if(m.handPowers && savedSpan())m.handPowers.span=savedSpan();
      delete m.crowdPowers; // Ignore older settings even when reusing an avatar message.
      if (pref.safe) m.giftCap = K.SAFE_GIFT_CAP;      // safe mode: at most 2 gift effects drawn at once
      m.fitHost=slot();
      if(faceCancelAt&&Date.now()-faceCancelAt<12000)m.faceCancelAt=faceCancelAt;
      if(faceRestAt && Date.now()-faceRestAt<4000) m.faceRestAt=faceRestAt;
      if (pref.faceMoves) { m.faceMoves = true; if (pref.faceSens !== 1) m.faceMovesSens = pref.faceSens; }
      return m;
    },
    lighter: () => !!pref.safe,      // LIGHTER EFFECTS is on (js/vtuber.js sends it for every host)
    setFaceMoves, setFaceCam,
    check,
    open: () => toggle(true), close: () => toggle(false), toggle, safeOn, safeOff, reconnect, runPreset, paint, second,
    state: () => ({ open: S.open, safe: pref.safe, auto: pref.auto, crowd: false, faceMoves: pref.faceMoves, faceSens: pref.faceSens, ring: S.ring.slice(), setup: S.setupOpen || '' }),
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
