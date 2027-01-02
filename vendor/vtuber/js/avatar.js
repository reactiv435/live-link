// avatar.html: the OBS Browser Source. Draws ONLY the avatar (and its background). State arrives over the WebSocket.
// js/avatar-boot.js has already run: it painted the background / cover for the last known state and opened the socket
// before this file (and the 3D library) loaded, so an ON avatar never shows the camera while the models load.
//   ?manual=1  no WebSocket, no render loop: a capture script drives it with window.__vt.apply(msg) and __vt.step(ms)
//   ?on=1&character=ryo|melanie&bg=green&face=happy&zoom=1   a starting state, for looking at the page alone
//
// v2: the face is one continuously animated drawing (js/face2.js) driven by `perf` messages (protocol v2, V2-PLAN.md)
// through js/face-map.js. The page draws at the display rate and INTERPOLATES between perf messages (their `at` capture
// times); it never steps when a message arrives. A v1 `face` message is still understood (older tracker).
//
// PER-FRAME ORDER (tick). Other modules hook in at the marked places and nowhere else:
//   1. idle clip poses the skeleton                      (every joint is re-posed each frame)
//   2. FACE: FaceAnimator.update -> rig parameters       (perf.face, microphone, held preset, idle life)
//   3. HEAD: the head turn and the head shift are DECIDED (head.yaw / pitch / roll, shift) but not applied yet
//   4. BODY HOOK: hero.body.update(perf, t, dt, ctx)     (js/body.js, window.VTBody; ctx = { head, talk, shift, tracked })
//   5. HEAD applied to the joint chain, the whole-avatar shift applied to the holder; then the FRAME LIMIT: whatever the
//      slide, the body's lean and the head turn add up to, the face centre stays inside the picture
//   6. face picture redrawn + laid on the head, camera framed, scene rendered
(function () {
  'use strict';
  const B = window.BABYLON, L = window.VTLogic, F2 = window.VTFace2, M = window.VTFaceMap, Boot = window.VTBoot;
  const MANUAL = Boot.MANUAL;
  const BODY_ON = new URLSearchParams(location.search).get('body') !== '0';   // ?body=0: the face alone (face review captures)
  const HANDS3D_ON = new URLSearchParams(location.search).get('hands3d') !== '0';
  const GESTURES_ON = new URLSearchParams(location.search).get('gestures') !== '0';   // ?gestures=0: no talk gestures (fix round B1; on by default)   // ?hands3d=0: the model's own hands (no fingers)
  const GIFTS_ON = new URLSearchParams(location.search).get('gifts') !== '0';         // ?gifts=0: no gift missiles on the heroes (round 5; on by default)
  // V7 (js/v7-stage.js): ?place=0 the character sits at home, ?shuffle=0 no shuffle to the beat and no beat light, ?pv=0 no small picture
  const Stage = window.VTStage || { KILL: {}, picture: () => null, preload() {}, fadeTo(el, paint) { paint(); } }, Beat = window.VTBeat || null;
  /** where the character sits: size, left-right (+ = right in the picture), up-down (+ = up), in parts of the picture */
  const placeOf = (a) => (Stage.KILL.place ? { zoom: 1, x: 0, y: 0 } : { zoom: a.zoom, x: a.offsetX || 0, y: Math.min(a.offsetY, L.placeUp ? L.placeUp('hero') : 0.36) });   // (up: the middle of the face stays in the picture)
  // shuffle to the beat on the heroes: the backgrounds change on the phrase lines, and a rim of light pulses on the beat
  const SH = { sh: null, amount: '', bg: null, pick: 0, pulse: 0, pulseAt: -1e9, changes: 0 };
  const LIGHT = { calm: 0.45, normal: 0.75, wild: 1.0, rim: 1.5, key: 0.16, minGapMs: 340, fallMs: 170 };   // minGapMs: never more than 3 pulses a second
  const canvas = document.getElementById('stage');
  const RAD = Math.PI / 180;
  const errors = [];
  window.addEventListener('error', e => errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', e => errors.push(String(e.reason && e.reason.message || e.reason)));

  // ------------------------------------------------------------------ state
  const state = {
    avatar: Boot.initial,
    faceSince: 0,           // when the manual face last changed
    perf: null, perfAt: -1e9,          // the newest `perf` message and when it arrived (page clock)
    micAt: -1e9,
  };
  let clock = 0;            // ms; performance.now() live, stepped in manual mode
  const now = () => clock;
  const anim = new M.FaceAnimator(state.avatar.character, 5);
  // V5: the voice-led mouth and the snapping expressions (js/voice.js + js/expr.js). ?v5=0: the v2 face as it was.
  if (new URLSearchParams(location.search).get('v5') !== '0' && window.VTExpr && window.VTVoice) anim.v5 = window.VTExpr.create(state.avatar.character);
  // Round 5, EYES ON CAMERA (on unless the avatar message says eyes: false): the eyes point at the lens. The head still
  // turns, so the eyes turn against it (EYES.yawPer / pitchPer degrees of head turn = the whole of the eye's range).
  const EYES = { yawPer: 42, pitchPer: 36, max: 0.8 };
  const eyeLock = { x: 0, y: 0 };
  const PERF_STALE_MS = 1000;
  // Head: the tracker's angles go through a soft limit (the big chibi head breaks past it), are interpolated between
  // perf messages and followed by a short spring. v1 used a 90 ms half life; this is 28 ms.
  const HEAD = { gain: 1.25, yaw: 30, pitch: 18, roll: 18, halfLifeMs: 28, shiftX: 0.42, shiftY: 0.35, shiftZ: 0.9, shiftHalfLifeMs: 60, shiftMax: 0.6 };
  const head = { yaw: new L.Damped(HEAD.halfLifeMs), pitch: new L.Damped(HEAD.halfLifeMs), roll: new L.Damped(HEAD.halfLifeMs),
    x: new L.Damped(HEAD.shiftHalfLifeMs), y: new L.Damped(HEAD.shiftHalfLifeMs), z: new L.Damped(HEAD.shiftHalfLifeMs) };
  const headFrom = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, s: 1 }, headTo = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, s: 1 }, headNow = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, s: 1 };
  const headHeld = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, s: 1 };
  let headArrive = -1e9, headDur = 33, headAt = null, headLostAt = -1e9, headBackAt = -1e9, headBackK = 0, headEased = false, headGate = null;
  const soft = (v, limit) => limit * Math.tanh(v * HEAD.gain / limit);
  // Camera angles have already passed the tracker's velocity filter.
  // Only shorten the additional display lag for a sustained turn. A single
  // jump, reacquisition or side-to-side noise keeps the normal damping.
  const turn={x:0,y:0,z:0,travel:0,stamp:null,until:-Infinity,drive:0,strength:0,receipt:0};
  let angleDuration=headDur;
  function resetTurn() {
    turn.stamp=null;turn.travel=turn.drive=turn.strength=turn.receipt=0;
    turn.until=-Infinity;angleDuration=headDur;
    head.yaw.h=head.pitch.h=head.roll.h=HEAD.halfLifeMs;
  }
  function observeTurn(sample,face){
    turn.receipt=0;
    if(!sample||!face||headLostAt!==null){
      turn.travel=turn.drive=0;turn.stamp=null;turn.until=-Infinity;return;
    }
    const gap=sample.captured-turn.stamp,age=sample.arrived-sample.captured;
    const valid=turn.stamp!==null&&gap>=6&&gap<=128&&age<155;
    turn.stamp=sample.captured;
    if(!valid){turn.travel=turn.drive=0;turn.until=-Infinity;return;}
    const r=face.rot;
    const x=soft(+r?.[0]||0,HEAD.yaw)-soft(headTo.yaw,HEAD.yaw);
    const y=soft(+r?.[1]||0,HEAD.pitch)-soft(headTo.pitch,HEAD.pitch);
    const z=soft(+r?.[2]||0,HEAD.roll)-soft(headTo.roll,HEAD.roll);
    const travel=Math.hypot(x,y,z);
    const agree=travel>.16&&turn.travel>.16?(x*turn.x+y*turn.y+z*turn.z)/(travel*turn.travel):0;
    const deliberate=L.clamp((agree-.46)/.42,0,1)*L.clamp((travel/gap-.034)/.107,0,1);
    // A paired native frame has already arrived and been filtered. Begin
    // the turn on this display tick, ahead of the final damping spring.
    // Reversals, jumps, irregular links and reacquisition keep the
    // conservative start. Translation still uses a full source interval.
    const coherent=travel>.16&&turn.travel>.16?L.clamp((agree+.58)/1.10,0,1):.52;
    const reliable=L.clamp((91-gap)/40,0,1)*L.clamp((145-age)/53,0,1)*L.clamp((9-travel)/5,0,1);
    turn.receipt=(.30+.47*coherent)*reliable;
    turn.drive=travel<15&&turn.travel<15?deliberate:0;
    turn.until=sample.arrived+Math.min(122,gap*1.28+9);
    turn.x=x;turn.y=y;turn.z=z;turn.travel=travel;
  }
  function followTurn(t,dt,enabled){
    const target=enabled&&t<turn.until?turn.drive:0;
    if(!target&&!turn.strength)return;
    turn.strength+=(target-turn.strength)*(-Math.expm1(-dt/(target>turn.strength?24:78)));
    if(turn.strength<.001)turn.strength=0;
    head.yaw.h=head.pitch.h=head.roll.h=HEAD.halfLifeMs-9*turn.strength;
  }
  // 07/15: the compact tracker sends a calibrated, screen-relative head.
  // The binary companion has absolute camera angles and no translation.
  // Only compare the two when they describe exactly the same exposure.
  const headPair={at:-Infinity,latest:-Infinity,retired:-Infinity,yaw:0,pitch:0,roll:0,sign:1};
  let rawCarry=null;
  // Keep the 07/15 phone portrait steady through a noisy exposure.
  // Work on the display target only. Keep headTo and headPair at the
  // actual exposure so a raw/compact hand-off cannot inherit filter lag.
  let phoneHead=null,phoneDrawAt=null;
  function steadyPhoneHead(face,sample,held){
    if(!sample||face?.viewKind!=='phone'||!window.RVSmooth?.on){
      phoneHead=null;return;
    }
    const at=sample.captured, p=phoneHead, gap=at-p?.at;
    const measured=face.hasRotation!==false;
    // At five face checks per second, a score packet with no matrix
    // must still take the missing-rotation path. Limit the extension
    // to the same live view and the existing loss/return transition.
    const bridging=gap<=250&&(!measured||p?.missing||p?.returnPose);
    if(!p||!(gap>=6&&(gap<=155||bridging))||p.run!==face.viewRun||p.mirror!==face.mirror){
      phoneHead={...headTo,at,run:face.viewRun,mirror:face.mirror,dx:0,dy:0,dz:0,
        measuredAt:measured?at:-Infinity};
      return;
    }
    p.missing=!measured;
    if(!measured){
      // Score-only packets may contain expressions but no pose. The
      // zero placeholder is not a real nod or a new camera position.
      // Bridge three 15 Hz samples with modest capture jitter, or one
      // 5 Hz sample. Anchor the hold to the last measured rotation,
      // so continuing expressions never renew a missing head pose.
      const k=Math.exp(-L.clamp(at-p.measuredAt-220,0,gap)/190);
      p.yaw*=k;p.pitch*=k;p.roll*=k;p.x*=k;p.y*=k;p.s=1+(p.s-1)*k;
      p.at=at;p.dx=p.dy=p.dz=0;p.limited=false;
      return;
    }
    // A rejected outlier repeats the last accepted rotation. That repeat
    // cannot confirm a prior jump. Translation still belongs to this frame.
    if(held&&p.limited){
      p.x=headTo.x;p.y=headTo.y;p.s=headTo.s;
      p.at=at;
      return;
    }
    // Score-only packets leave the face live, so the full tracking-loss
    // handoff never runs. Ease just the rotation after a sustained loss.
    if(Number.isFinite(p.measuredAt)&&at-p.measuredAt>250&&Number.isFinite(sample.arrived)){
      p.returnPose={at:sample.arrived,yaw:p.yaw,pitch:p.pitch,roll:p.roll};
    }
    p.measuredAt=at;
    const dx=headTo.yaw-p.yaw,dy=headTo.pitch-p.pitch,dz=headTo.roll-p.roll;
    const move=Math.hypot(dx,dy,dz), prev=Math.hypot(p.dx,p.dy,p.dz);
    const together=prev>Math.max(.85,.26*move)&&move>.85&&dx*p.dx+dy*p.dy+dz*p.dz>.78*prev*move;
    // Let a large new direction start immediately but limit its first
    // excursion. A second coherent exposure opens the full range.
    const jump=move>Math.max(7,.125*gap)&&!together;
    const tau=together||move>4?18:102-78*L.clamp((move-1.5)/2.5,0,1);
    p.limited=jump;
    const blend=jump?2.2/move:-Math.expm1(-gap/tau);
    p.yaw+=dx*blend;p.pitch+=dy*blend;p.roll+=dz*blend;
    p.x=headTo.x;p.y=headTo.y;p.s=headTo.s;
    p.at=at;p.dx=dx;p.dy=dy;p.dz=dz;
  }
  // EVEN PLAYBACK (Dec 24 evening: "she's just spazzing out"). The phone's pictures are
  // taken evenly but arrive unevenly. Drawing each one as it lands makes the head sprint
  // and stop 15 times a second. Instead the turn is played back on the camera's own
  // clock, a small steady time behind it, just enough to always have the next picture.
  const play={q:[],need:0,delay:0,at:null};
  function playHead(sample){
    if(!phoneHead||!sample||!Number.isFinite(sample.arrived)){play.q.length=0;return;}
    const {captured,arrived}=sample,q=play.q,last=q[q.length-1];
    if(last&&captured<=last.at)return;
    if(!last||captured-last.at>250){
      // A start, or a return after a gap: cover the way there in a seventh of a second.
      q.length=0;play.need=Math.min(230,Math.max(0,arrived-captured)+40);
      play.delay=Math.max(0,arrived-captured)+140;play.at=null;
      q.push({at:arrived-play.delay,yaw:headNow.yaw,pitch:headNow.pitch,roll:headNow.roll});
    }else play.need=Math.min(230,Math.max(arrived-last.at+4,play.need-5));
    q.push({at:captured,yaw:phoneHead.yaw,pitch:phoneHead.pitch,roll:phoneHead.roll});
    if(q.length>8)q.shift();
  }
  function playAngles(t){
    const q=play.q,n=q.length;if(n<2)return false;
    // The delay itself changes slowly, so a late picture never shows as a jump.
    const dt=play.at===null?0:Math.max(0,Math.min(100,t-play.at));play.at=t;
    const d=play.need-play.delay;play.delay+=Math.max(-.45*dt,Math.min(.45*dt,d));
    // Nothing newer has come: wait there and go on from there, never leap after it.
    play.delay=Math.max(play.delay,t-q[n-1].at);
    const at=t-play.delay;let i=n-1;while(i>1&&q[i-1].at>=at)i--;
    const a=q[i-1],b=q[i],u=L.clamp((at-a.at)/Math.max(1,b.at-a.at),0,1);
    for(const k of ['yaw','pitch','roll'])headNow[k]=a[k]+(b[k]-a[k])*u;
    return true;
  }
  // A neck has limits, and they are shared: a head that is turned far cannot also nod
  // and tilt all the way. Against the chest: the shoulders already turn with the host
  // and the neck takes that back, so a head going the other way asked for 50 degrees
  // from one joint ("the head kind of breaks"). Straight through below the limits.
  const NECK={yaw:30,pitch:17,roll:15,chestYaw:34,chestRoll:17,back:.85};
  const ease=(v,max)=>{const a=Math.abs(v),k=.62*max;return a<=k?v:Math.sign(v)*(k+(max-k)*Math.tanh((a-k)/(max-k)));};
  function neckLimit(pose,torso){
    const e=Math.hypot(pose.yaw/NECK.yaw,pose.pitch/NECK.pitch,pose.roll/NECK.roll);
    const k=e>.7?ease(e,1)/e:1;
    let yaw=pose.yaw*k,roll=pose.roll*k;
    const twist=NECK.back*(Number(torso?.twist)||0),tilt=NECK.back*(Number(torso?.tilt)||0);
    yaw=twist+ease(yaw-twist,Math.max(NECK.chestYaw,Math.abs(twist)*1.2));
    roll=tilt+ease(roll-tilt,Math.max(NECK.chestRoll,Math.abs(tilt)*1.2));
    // room: what is left for a mood's own nod or tilt on top (tracking/lib/track-guard.js)
    return {yaw,pitch:pose.pitch*k,roll,room:1-.75*Math.min(1,e)};
  }
  // THE SCIENTIST KEEPS TO THE CAMERA (Dec 25: "make the head position on him more face the camera, even though I'm
  // looking off to the side"). Small turns stay 1:1, a long side look is drawn about half as far, with no stop.
  // Only what is drawn: the tracked turn, the nod, the tilt and the face are read as before.
  const CAMERA_YAW={hatter15:6};
  function cameraYaw(id,yaw){
    const w=CAMERA_YAW[id];
    return w?w*Math.asinh(yaw/w):yaw;
  }
  // Phone pose is already calibrated. Keep small turns close to 1:1
  // and ease only the larger arcs into the model's existing limits.
  function headAngle(value,limit,phone){
    const gain=1+.21*L.clamp(Math.abs(value)/limit,0,1);
    return phone ? limit*Math.tanh(value*gain/limit) : soft(value,limit);
  }
  function forgetHeadPair(){
    phoneHead=null;
    headPair.at=headPair.latest=-Infinity;rawCarry=null;
  }
  function pairHead(face,sample,a){
    if(!sample?.face?.rot||sample.captured===headPair.at||sample.captured!==headPair.latest||
       face.source!=='fidelity'||face.pictureSample!==sample.captured)return;
    const raw=face.head();
    if(!raw)return;
    const sign=(sample.face.mirror??a.mirror)?-1:1;
    headPair.at=sample.captured;headPair.sign=sign;
    headPair.yaw=headTo.yaw-sign*raw.yaw;
    headPair.pitch=headTo.pitch-raw.pitch;
    headPair.roll=headTo.roll+sign*raw.roll;
  }
  function followRawHead(raw,a,t){
    if(!rawCarry){
      const recent=headLostAt===null&&anim.hasFace&&headPair.latest===anim.lastPerf&&t-anim.lastPerf<M.ANIM.staleMs+220;
      const paired=recent&&headPair.at===anim.lastPerf;
      const sign=paired?headPair.sign:a.mirror?-1:1;
      // A later binary loss must not resurrect the old compact pose.
      headPair.retired=anim.lastPerf;
      // In the absence of a pair, continue from the last displayed turn.
      // A source that has only ever sent raw frames keeps its own origin.
      rawCarry={...headNow,start:t,sign,
        dy:paired?headPair.yaw:recent?headNow.yaw-sign*raw.yaw:0,
        dp:paired?headPair.pitch:recent?headNow.pitch-raw.pitch:0,
        dr:paired?headPair.roll:recent?headNow.roll+sign*raw.roll:0};
    }
    const c=rawCarry, age=t-c.start;
    // A fixed origin avoids integrating noise. Ease out only the three
    // missing positional channels, never carry a sideways lean forever.
    const blend=L.clamp(age/105,0,1), u=L.clamp(age/700,0,1), held=1-u*u*(3-2*u);
    headNow.yaw=c.yaw+(c.sign*raw.yaw+c.dy-c.yaw)*blend;
    headNow.pitch=c.pitch+(raw.pitch+c.dp-c.pitch)*blend;
    headNow.roll=c.roll+(-c.sign*raw.roll+c.dr-c.roll)*blend;
    headNow.x=c.x*held;headNow.y=c.y*held;headNow.s=1+(c.s-1)*held;
  }
  // Webcam-style framing: head and shoulders. Fractions of the frame height.
  const FRAME = { head: 0.40, eyes: 0.38 };   // crown to chin = 40 % of the height; the eye line sits 38 % from the top (v1 was 0.45 / 0.42; wider so raised hands and chest gestures stay in the picture)
  // How far the face centre may leave its rest place in the picture (review finding 7: leaning in close and sideways slid
  // the avatar half out of its frame). Sideways: up to the point where the face itself (not the hair) meets the frame's
  // edge, and never less than 12 % of the width; up: until the eye line is 14 % under the top edge; down: a quarter.
  const LIMIT = { faceHalf: 0.38, minX: 0.12, top: 0.14, down: 0.25, knee: 0.6 };
  /** d limited to +-max: straight up to knee * max, then eased so that it never passes max. */
  const softLimit = (d, max) => { const a = Math.abs(d), k = LIMIT.knee * max; return a <= k ? d : Math.sign(d) * (k + (max - k) * Math.tanh((a - k) / (max - k))); };

  // ------------------------------------------------------------------ engine + scene
  const engine = new B.Engine(canvas, true, {
    alpha: true, premultipliedAlpha: true, antialias: true, stencil: false, preserveDrawingBuffer: MANUAL,
    powerPreference: 'high-performance',
  }, false);
  try { window.RVHostSize?.fit(engine); } catch (_) { engine.resize(); }      // SHARP VTUBERS (Dec 24): as many dots as a Mask (js/host28/host-size.js)
  // PERF2 (Dec 19 playtest "a switch freezes"): pictures are decoded off the page, and a 3D host's 4K/8K maps are
  // decoded at 2K while it loads (js/host28/host-load.js). avatar.html?bitmap=0 / ?texmax=0 = as before.
  // The browser keeps a set number of drawing surfaces per page and takes the least used one away. It gives the host's back only
  // when another is closed, so the host stayed gone behind a Mask for the rest of the show (Dec 25 playtest). Opening a tiny
  // surface and closing it makes that room; Babylon then builds the host again by itself.
  let surfaceGone = 0;
  canvas.addEventListener('webglcontextlost', () => {
    surfaceGone = 1;
    if (!MANUAL && shown) window.RVStageHold?.gone?.('hero:' + shown.id);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    surfaceGone = 0;
    // a stand-in took over meanwhile: back to the host that was picked
    setTimeout(() => { const hold = window.RVStageHold; if (hold?.status?.().late?.look?.startsWith('hero:')) hold.retry?.(); }, 1000);
  });
  function bringBack() {
    if (!surfaceGone || surfaceGone++ < 2) return;      // the browser's own way comes first
    if (surfaceGone > 12 && surfaceGone % 10) return;   // a card that is really down is asked rarely
    try {
      const spare = document.createElement('canvas'); spare.width = spare.height = 1;
      spare.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch (_) { /* the next second tries again */ }
  }
  const HostLoad = window.RVHostLoad || null;
  try { HostLoad?.installTextures(engine, () => !!(warming || loading)); } catch (_) { /* pictures load as before */ }
  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(0, 0, 0, 0);
  scene.autoClear = true;
  scene.skipPointerMovePicking = true;
  const camera = new B.FreeCamera('cam', new B.Vector3(0, 1, 6), scene);
  camera.fov = 16 * RAD; camera.minZ = 0.2; camera.maxZ = 60;
  camera.inputs.clear();
  // soft, even light with a gentle key from the upper front: the faces are flat anime art and must read cleanly
  const sky = new B.HemisphericLight('sky', new B.Vector3(0.1, 1, 0.5), scene);
  sky.intensity = 0.9; sky.diffuse = new B.Color3(1, 0.98, 0.96); sky.groundColor = new B.Color3(0.8, 0.76, 0.74); sky.specular = new B.Color3(0, 0, 0);
  const key = new B.DirectionalLight('key', new B.Vector3(0.35, -0.55, -1), scene);
  key.intensity = 0.55; key.diffuse = new B.Color3(1, 0.97, 0.93); key.specular = new B.Color3(0.25, 0.25, 0.25);
  // V7: the beat light. A warm crimson light from behind one shoulder: it only shows on the edge of the character, and
  // only for the moment of a beat (intensity 0 otherwise, and always 0 when shuffle is off).
  const rim = new B.DirectionalLight('rim', new B.Vector3(-0.85, -0.15, 0.5), scene);
  rim.intensity = 0; rim.diffuse = new B.Color3(1, 0.30, 0.22); rim.specular = new B.Color3(0, 0, 0);
  scene.imageProcessingConfiguration.toneMappingEnabled = false;
  scene.imageProcessingConfiguration.exposure = 1;

  // ------------------------------------------------------------------ gift missiles (js/gift-fx.js + js/gifts3d.js)
  let gifts = null;
  if (GIFTS_ON && window.VTGifts3D && window.VTGiftFx) { try { gifts = window.VTGifts3D.create(scene, { noAudio: MANUAL }); } catch (e) { errors.push('gifts: ' + (e && e.message || e)); gifts = null; } }
  const faceC = new B.Vector3();
  let giftsAsked = -1e9, giftDrawn = true;
  /** his gift list (the Mask's: which gift sets off which size), read when the avatar goes ON; without it the standard list */
  function askGifts() {
    if (!gifts || MANUAL || performance.now() - giftsAsked < (arguments[0] || 5000)) return;
    giftsAsked = performance.now();
    fetch('/api/vt/gifts', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((g) => { if (g && Array.isArray(g.rows)) gifts.setMap(g.rows); }).catch(() => { /* the standard list */ });
  }

  // ------------------------------------------------------------------ heroes
  const HERO = {
    ryo: { file: 'ryo-arena.glb', idle: 'Ryo_Idle_Local', chain: ['Chest', 'Neck', 'Head'], share: [0.15, 0.25, 0.6] },
    melanie: { file: 'melanie-arena.glb', idle: 'Melanie_Idle_Local', chain: ['Spine', 'neck', 'Head'], share: [0.15, 0.25, 0.6] },
  };
  const faceData = id => fetch('assets/faces/' + id + '-face-data.json').then(r => {
    if (!r.ok) throw new Error(id + ': face data missing');
    return r.json();
  }).then(d => Object.assign(d, { url: 'assets/faces/' + id + '-face-atlas.webp', baseUrl: 'assets/faces/' + id + '-base-clean.webp',
    normalUrl: 'assets/faces/' + id + '-normal-clean.webp', ormUrl: 'assets/faces/' + id + '-orm-clean.webp',
    partsUrl: 'assets/faces/' + id + '-parts.json', partsImageUrl: 'assets/faces/' + id + '-parts.webp' }));
  const heroes = {};
  // Cache each painted host after selection. Only one native model may own textures,
  // lights and a skeleton in this scene at a time, including during a switch.
  const Faceit = window.RVFaceitHosts;
  const Dance = window.RVHostDance;
  const Venue = window.RVHouseScene?.create(B,engine,scene,window.VTWorld3D?.host,Beat);
  function reportDance() {
    // Pad transitions and count changes are lightweight acks, no preview
    // capture or extra gift-map request. The ordinary heartbeat continues.
    try { if (state.avatar.on && !state.avatar.mask) Boot.send(ackBody()); } catch (_) {}
  }
  function danceUnavailable() {
    try { Dance?.release(); } catch (_) {}
    if (!debug.danceError) { debug.danceError=true; errors.push('dance layer unavailable'); }
    reportDance();
  }
  const unavailable = new Map();
  let hostCovered = false, resident = null, loading = null;
  // STAGE (Dec 18 playtest): a 3D host that leaves the stage is parked (hidden, still in memory) and not thrown away,
  // so coming back from a Mask, Face Cam or the other host is a change of picture, not a model load. A host the
  // live grant allows is also warmed in the background before it is first picked. Nothing here grants anything:
  // every parked or warmed model is checked against the live lease (Faceit.enabled -> RVCast.allows) each frame and
  // is disposed the frame the lease no longer allows it. avatar.html?hostwarm=0 = as before (dispose on every change).
  const HOST_WARM = !MANUAL && new URLSearchParams(location.search).get('hostwarm') !== '0';
  const CAST_HOSTS = ['cat07','hatter15'], WARM_AFTER_MS = 3500;
  const parked = new Map(), warmTried = new Set();
  let warming = null, calmSince = 0;
  function dropParked(id) {
    const hero = parked.get(id);
    if (!hero) return;
    parked.delete(id);
    try { hero.dispose(); } catch (e) { errors.push(id + ': ' + (e?.message || 'host cleanup failed')); }
  }
  function guardParked() {
    for (const id of [...parked.keys()]) if (!Faceit?.enabled(id)) { dropParked(id); warmTried.delete(id); }
    if (warming && !Faceit?.enabled(warming.id)) warming.controller.abort();
  }
  // The lease changing or running out drops them at once, whether or not a frame is being drawn.
  try { window.RVCast?.subscribe?.(() => { try { guardParked(); } catch (_) {} }); } catch (_) {}
  const hostLoadOptions = signal => ({ signal, body: BODY_ON, hands: HANDS3D_ON, gestures: GESTURES_ON, legacyLights: [sky,key,rim] });
  /** Load `id` into the parked set without showing it. A promise that settles when it is there (or could not be made); null = nothing to wait for. */
  function warmHost(id) {
    if (!HOST_WARM || !Faceit?.enabled(id) || unavailable.has(id) || heroes[id] || parked.has(id)) return null;
    // If another decoder owns the slot, let the transition hold for it.
    // The gate requests the selected model only if the viewer still wants it.
    if (warming) return warming.task;
    if (loading) return loading.task;
    const job = warming = { id, controller: new AbortController() };
    // The hold expires after 12 s. A stuck background decode must not
    // prevent the foreground loader from starting its own bounded attempt.
    let release;
    const deadline = new Promise(resolve => { release = resolve; });
    const expire = () => {
      if (warming !== job) return;
      warming = null;
      job.controller.abort();
      release();
    };
    let budget = setTimeout(expire, 12000);
    const work = Faceit.load(id, scene, B, hostLoadOptions(job.controller.signal))
      .then(async hero => {
        if (!hero) return;
        if (job.controller.signal.aborted) { hero.dispose(); return; }
        // Once decoded, allow compileHost its existing 15 s shader budget.
        clearTimeout(budget);
        budget = setTimeout(expire, 18000);
        // PERF2: its materials are compiled now, a few a frame, not in the frame it is first drawn
        try { await HostLoad?.compileHost(hero, job.controller.signal); } catch (_) { /* compiled when drawn */ }
        if (job.controller.signal.aborted || !Faceit.enabled(id) || heroes[id] || parked.has(id)) { hero.dispose(); return; }
        parked.set(id, hero);
      })
      .catch(() => { /* a warm-up never reports: picking the host loads it again and reports as before */ })
      .finally(() => { clearTimeout(budget); if (warming === job) warming = null; });
    job.task = Promise.race([work, deadline]);
    return job.task;
  }
  /** The wanted host is parked: it takes the stage in this same turn (no load, no cover). */
  function adoptHost(a) {
    const id = wantedHost(a), hero = id ? parked.get(id) : null;
    if (!hero || resident || loading || heroes[id]) return false;
    parked.delete(id);
    resident = heroes[id] = hero;
    window.RVHostExtras?.configure?.(a);
    try { Dance?.bind(hero,B,reportDance); } catch (_) { danceUnavailable(); }
    if (gifts) { try { gifts.attach(hero); } catch (e) { errors.push('gifts: ' + (e?.message || e)); } }
    return true;
  }
  function warmIdle(t, a) {
    if (!HOST_WARM || !a.on || loading || warming || !debug.ready) { calmSince = t; return; }
    const hero = a.mask ? null : heroes[a.character];
    if ((!a.mask && !hero?.presented) || Dance?.active?.() || window.VTFaceTfRunning) { calmSince = t; return; }
    if (t - calmSince < WARM_AFTER_MS) return;
    const id = CAST_HOSTS.find(x => !warmTried.has(x) && !heroes[x] && !parked.has(x) && !unavailable.has(x) && Faceit?.enabled(x));
    if (!id) return;
    warmTried.add(id); calmSince = t;
    warmHost(id);
  }
  let failureId = 0;
  // Only fixed categories leave the renderer. Babylon errors can contain
  // local file paths, URLs and shader text.
  function loadReason(e) {
    const text = String(e?.message || '');
    if (/^(Model request failed|Failed to fetch|NetworkError)/i.test(text)) return 'read';
    if (/^(Missing Faceit targets|Missing morph positions|No morph buffers|Face tracking channel)/.test(text)) return 'face';
    if (/^(Missing body joint|Missing head marker|Invalid marker|Duplicate rig node|Expected a skinned character|Check the Hips|Check face markers|VTBody:)/.test(text)) return 'rig';
    return 'model';
  }
  function failHost(id, reason) {
    canvas.style.backgroundColor = '#120b09';
    hostCovered = true;
    window.VTBoot?.modelCover?.(true,state.avatar);
    unavailable.set(id, { hostReason: reason, hostFailure: ++failureId });
    errors.push(id + ': host ' + reason + ' failed');
    window.RVMochiLive?.retireHost?.(id);
    releaseHost(resident, null, true);
  }
  function wantedHost(a) {
    return a.on && !a.mask && Faceit?.enabled(a.character) ? a.character : null;
  }
  function releaseHost(hero, next, drop) {
    if (!hero || resident !== hero) return;
    Dance?.release();
    resident = null;
    const park = HOST_WARM && !drop && hero.presented === true && Faceit?.enabled(hero.id) && !parked.has(hero.id);
    if (shown === hero) { shown = null; if (park) { try { Faceit.select(null); } catch (_) {} } }
    delete heroes[hero.id];
    // The Mask normally receives the new choice first. Also clear its
    // projected joints, fitted props and transient effects on a failed
    // render or a direct change with no corresponding Mask message.
    for (const module of [window.RVHostGuests, window.RVHostExtras]) {
      try { module?.configure?.(next); }
      catch (e) { errors.push(hero.id + ': ' + (e?.message || 'host effects cleanup failed')); }
    }
    if (park) {
      // Hidden and still: its container stays in the scene, nothing of it is drawn or stepped while parked.
      try { hero.holder.setEnabled(false); parked.set(hero.id, hero); return; }
      catch (e) { parked.delete(hero.id); }
    }
    try { hero.dispose(); }
    catch (e) { errors.push(hero.id + ': ' + (e?.message || 'host cleanup failed')); }
  }
  function syncHost(a) {
    const id = wantedHost(a);
    guardParked();
    if (loading && loading.id !== id) loading.controller.abort();
    if (resident && resident.id !== id) releaseHost(resident, id ? a : null);
    if (id && !resident && !loading && !unavailable.has(id)) adoptHost(a);
  }
  function requestHost(a) {
    const id = wantedHost(a);
    if (!id || heroes[id] || unavailable.has(id)) return;
    if (adoptHost(a)) return;
    // A warm-up in flight settles first (one decode at a time); the next frame adopts it or loads as before.
    if (warming) return warming.task;
    // A cancelled Babylon decode must settle and dispose before starting
    // another. Only the latest selection is ever queued, even for A-B-A.
    if (loading) return loading.task;
    const job = loading = { id, controller: new AbortController() };
    const signal = job.controller.signal;
    const current = () => loading===job&&!signal.aborted&&wantedHost(state.avatar)===id;
    // Local reads and driver decodes can stall independently. Settle the
    // selection even if the underlying decoder never services cancellation.
    // A late result still goes through the identity check and disposal.
    let cancelled;
    const expire = () => {
      if(loading!==job)return;
      clearTimeout(cancelled);
      clearTimeout(budget);
      const required=current();
      loading=null;
      job.controller.abort();
      if(required)failHost(id,'read');
      else requestHost(state.avatar);
    };
    const budget=setTimeout(expire,45000);
    // Give a cancelled driver time to drain but keep its owner from
    // blocking a newer selection for the entire 45 s foreground budget.
    signal.addEventListener('abort', () => {
      if (loading === job) cancelled = setTimeout(expire,12000);
    }, {once:true});
    job.task = Faceit.load(id, scene, B, hostLoadOptions(signal))
      .then(async hero => {
        if (!hero) return;
        try { if (current()) await HostLoad?.compileHost(hero, signal); } catch (_) { /* compiled when drawn */ }
        if (!current()) { hero.dispose(); return; }
        resident = heroes[id] = hero;
        window.RVHostExtras?.configure?.(state.avatar);
        try { Dance?.bind(hero,B,reportDance); } catch (_) { danceUnavailable(); }
        if (gifts) { try { gifts.attach(hero); } catch (e) { errors.push('gifts: ' + (e?.message || e)); } }
      })
      .catch(e => {
        if (!current()) return;
        failHost(id, loadReason(e));
      })
      .finally(() => {
        clearTimeout(budget);
        clearTimeout(cancelled);
        if(loading!==job)return;
        loading = null;
        if (signal.aborted) return requestHost(state.avatar);
      });
    return job.task;
  }
  const painting=new Map(),paintFailed=new Set();
  function painted(a) {
    return a.on&&!a.mask&&Object.prototype.hasOwnProperty.call(HERO,a.character);
  }
  function requestPainted(a) {
    if(!painted(a))return;
    const id=a.character;
    if(heroes[id]||paintFailed.has(id))return;
    if(painting.has(id))return painting.get(id);
    const task=loadHero(id).catch(()=>{
      paintFailed.add(id);
      errors.push(id+': face assets unavailable');
    }).finally(()=>painting.delete(id));
    painting.set(id,task);
    return task;
  }
  // PERF2: the picked 3D host on its way (asked for by the face change hold, or selected): the stage shows a small
  // atom in its corner and the ack carries hostLoading:{id,since} until that host is drawn.
  let hostAsk = null, hostWant = { id: null, since: 0 };
  function hostLoadingNow(a, t) {
    let id = wantedHost(a);
    if (hostAsk && (t - hostAsk.since > 15000 || (id && id !== hostAsk.id) || (!id && (heroes[hostAsk.id] || parked.has(hostAsk.id)) && !a.mask))) hostAsk = null;
    if (!id && hostAsk) id = hostAsk.id;
    if (id !== hostWant.id) hostWant = { id, since: hostAsk && hostAsk.id === id ? hostAsk.since : t };
    const drawn = !!(id && shown && shown.id === id && shown.presented);
    if (drawn) hostAsk = null;
    return HostLoad?.loadingView({ wanted: id, shown: drawn, failed: !!id && unavailable.has(id), since: hostWant.since }) || null;
  }
  let hostLoading = null;
  function hostState(a) {
    if (!a.on || a.mask || (a.character !== 'cat07' && a.character !== 'hatter15')) return null;
    if (!Faceit?.enabled(a.character)) return 'missing';
    return unavailable.has(a.character) ? 'invalid' : (heroes[a.character] ? 'ready' : 'loading');
  }
  const tmpM = new B.Matrix(), tmpP = new B.Matrix(), tmpD = new B.Matrix(), tmpL = new B.Matrix(), tmpS = new B.Vector3(), tmpT = new B.Vector3(), tmpQ = new B.Quaternion();

  /**
   * The painted hero object. js/body.js receives it in VTBody.create(scene, hero) and may keep it: every field stays
   * the same object for the life of the page.  { id, spec, holder, root, skeleton, transformNodes, node(name), idle, nodes
   * (the head chain), rest, meshes, face, box, anchor, body }
   */
  async function loadHero(id) {
    const spec = HERO[id];
    // Import into a disabled container so a late first load cannot put
    // a painted model into a native portrait, even for one frame.
    const result = await B.SceneLoader.LoadAssetContainerAsync('assets/models/', spec.file, scene);
    const root = result.meshes[0];
    const holder = new B.TransformNode(id + '-holder', scene);
    holder.setEnabled(false);
    try {
      root.setEnabled(false);
      result.addAllToScene();
      root.parent = holder;
      root.setEnabled(true);
      for (const g of result.animationGroups) g.stop();
      const idle = result.animationGroups.find(g => g.name === spec.idle) || null;
      if (idle) { idle.start(true); idle.pause(); idle.goToFrame(idle.from); }
      const byName = new Map(result.transformNodes.map(n => [n.name, n]));
      const nodes = spec.chain.map(name => byName.get(name));
      if (nodes.some(n => !n)) throw new Error(id + ': missing joint ' + spec.chain.join('/'));
      const meshes = result.meshes.filter(m => m.getTotalVertices && m.getTotalVertices() > 0);
      for (const m of meshes) { m.alwaysSelectAsActiveMesh = true; m.isPickable = false; }
      const data = await faceData(id);
      const face = await F2.Face2Rig.create(scene, meshes, data, nodes[nodes.length - 1]);
      const hero = { id, spec, holder, root, skeleton: result.skeletons[0], transformNodes: result.transformNodes, node: name => byName.get(name) || null,
        idle, nodes, meshes, face, box: headBox(meshes, result.skeletons[0], 'Head'), rest: nodes.map(n => n.rotationQuaternion.clone()), body: null };
      hero.anchor = measureFace(hero, result.skeletons[0], 'Head');
      // the face centre (middle of the eye line) as a point of the head joint, for the frame limit
      const headNode = nodes[nodes.length - 1];
      hero.faceLocal = B.Vector3.TransformCoordinates(new B.Vector3(hero.anchor.x, hero.anchor.eye, headNode.getAbsolutePosition().z), headNode.computeWorldMatrix(true).clone().invert());
      face.set(M.params());
      // BODY: js/body.js (window.VTBody), when it is loaded. A failure there must never take the face down.
      if (BODY_ON && window.VTBody && typeof window.VTBody.create === 'function') {
        try { hero.body = window.VTBody.create(scene, hero); if (!GESTURES_ON) hero.body.params.gestures = false; } catch (e) { errors.push('body: ' + (e && e.message || e)); hero.body = null; }
      }
      // V5 HANDS HOOK (1 of 2): js/hands3d.js (window.VTHands3D) gives the hero fingers. ?hands3d=0 keeps the model's own hands.
      hero.hands3d = null;
      if (hero.body && HANDS3D_ON && window.VTHands3D && typeof window.VTHands3D.create === 'function') {
        try { hero.hands3d = window.VTHands3D.create(scene, hero); } catch (e) { errors.push('hands3d: ' + (e && e.message || e)); hero.hands3d = null; }
      }
      if (gifts) { try { gifts.attach(hero); } catch (e) { errors.push('gifts: ' + (e && e.message || e)); } }
      holder.setEnabled(false);
      heroes[id] = hero;
      return hero;
    } catch(e) {
      try { result.dispose(); } finally { holder.dispose(); }
      throw e;
    }
  }

  /** Bind-pose box of everything that moves with the head (hair, ears, glasses), in model units. */
  function headBox(meshes, skeleton, jointName) {
    const j = skeleton.bones.findIndex(b => b.name === jointName);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const mesh of meshes) {
      const p = mesh.getVerticesData(B.VertexBuffer.PositionKind), mi = mesh.getVerticesData(B.VertexBuffer.MatricesIndicesKind), mw = mesh.getVerticesData(B.VertexBuffer.MatricesWeightsKind);
      if (!p || !mi || !mw) continue;
      for (let v = 0; v < p.length / 3; v++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (mi[v * 4 + k] === j) w += mw[v * 4 + k];
        if (w < 0.6) continue;
        const x = p[v * 3], y = p[v * 3 + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    return { x0, x1, y0, y1 };
  }

  /**
   * Where the face sits in the idle pose (scene units): the eye line, the chin, the crown and the middle of the face.
   * The eye line comes from the face art (the blink areas); chin and crown are the lowest / highest points that move
   * with the head in a narrow strip down the middle of the face (so side hair, ears and long back hair do not count).
   */
  function measureFace(hero, skeleton, jointName) {
    const d = hero.face.data, j = skeleton.bones.findIndex(b => b.name === jointName);
    hero.root.computeWorldMatrix(true);
    for (const n of hero.nodes) n.computeWorldMatrix(true);
    skeleton.prepare(true);
    hero.face.update();
    const toCrop = hero.face.plugin.faceMatrix, fromCrop = toCrop.clone().invert();
    const zones = d.blinkZones, eyeU = (zones[0][0] + (zones[1] || zones[0])[0]) / 2 / 1024, eyeV = (zones[0][1] + (zones[1] || zones[0])[1]) / 2 / 1024;
    const depthMid = (d.depthRange[0] + d.depthRange[1]) / 2;
    const eye = B.Vector3.TransformCoordinates(new B.Vector3(eyeU, eyeV, depthMid), fromCrop);
    let chin = Infinity, crown = -Infinity, n = 0;
    const p = new B.Vector3(), c = new B.Vector3();
    for (const mesh of hero.meshes) {
      const mi = mesh.getVerticesData(B.VertexBuffer.MatricesIndicesKind), mw = mesh.getVerticesData(B.VertexBuffer.MatricesWeightsKind);
      let pos = null;
      try { pos = mesh.getPositionData(true, false); } catch (e) { pos = null; }
      if (!pos || !mi || !mw) continue;
      const world = mesh.computeWorldMatrix(true);
      for (let v = 0; v < pos.length / 3; v++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (mi[v * 4 + k] === j) w += mw[v * 4 + k];
        if (w < 0.3) continue;
        B.Vector3.TransformCoordinatesFromFloatsToRef(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], world, p);
        B.Vector3.TransformCoordinatesToRef(p, toCrop, c);
        if (w >= 0.6 && Math.abs(c.x - 0.5) < 0.35 && p.y > crown) crown = p.y;                     // top of the hair (not the ears at the sides)
        if (Math.abs(c.x - 0.5) < 0.1 && c.y > eyeV && c.z >= d.depthRange[0] && p.y < chin) chin = p.y;   // front surface, below the eyes
        n++;
      }
    }
    const headH = hero.box.y1 - hero.box.y0;
    if (!n || !Number.isFinite(chin) || !Number.isFinite(crown) || !(crown > eye.y && eye.y > chin)) {
      // could not measure (unexpected model): fall back to the head box, eyes a little under its middle
      return { x: -(hero.box.x0 + hero.box.x1) / 2, eye: hero.box.y0 + headH * 0.45, chin: hero.box.y0, crown: hero.box.y1, measured: false };
    }
    return { x: eye.x, eye: eye.y, chin, crown, measured: true };
  }

  /**
   * Webcam-style framing, the same for every hero and every frame shape: head and shoulders, the head (chin to crown)
   * FRAME.head of the frame height, the eye line FRAME.eyes from the top. The camera does not follow the head: like a
   * real webcam it stays put while the head moves in the picture. The panel's Size and Height sliders adjust around it.
   */
  // Use the same fit for the lens, face limits and gift targeting. The
  // optional wide frame leaves headroom over ears and room under both shoes.
  // A single exposure has one lens, shared by the face limiter, hands,
  // gifts and renderer. Advance it exactly once even on impact frames.
  let hostLens=null;
  function followLens(hero,a,t) {
    const mode=a.hostFraming;
    if (!hero.spec.faceit || !['auto','talk','dance'].includes(mode)) {
      hostLens=null; hero.hostShot=null; return;
    }
    const aspect=engine.getRenderWidth()/Math.max(1,engine.getRenderHeight());
    const pl=placeOf(a), body=hero.lowerBody;
    const isStanding=!!(a.fullBody&&a.posture==='standing');
    const forced=mode==='dance'||(mode==='auto'&&isStanding);
    const allow=mode!=='talk';
    const anew=hostLens?.hero!==hero || t<hostLens.at || t-hostLens.at>900;
    // Select the Talk starting frame only at entry. A trim made while
    // the host is talking stays relative to that lens, including the
    // very first notch. An existing custom position enters unchanged.
    const sameMode=hostLens?.hero===hero&&hostLens.mode===mode;
    const home=mode==='talk'&&pl.zoom===1&&pl.x===0&&pl.y===0;
    const talkHome=sameMode?hostLens.talkHome:home;
    const talk=talkHome&&!Dance?.active()?1:0;
    if(anew)hostLens={hero,at:t,wide:+forced,pads:+allow,reach:0,until:-Infinity,room:0,recover:0,talk};
    hostLens.mode=mode;hostLens.talkHome=talkHome;
    const c=hostLens,dt=L.clamp(t-c.at,0,80)*.001;
    c.at=t;
    // Exact critically damped integration. Reversing a take keeps its
    // current velocity instead of beginning another ramp at rest.
    function glide(key,goal,rate) {
      const error=c[key]-goal,velocity=c[key+'V']||0;
      const z=(velocity+rate*error)*dt,k=Math.exp(-rate*dt);
      c[key]=goal+(error+z)*k;
      c[key+'V']=(velocity-rate*z)*k;
      if(Math.abs(c[key]-goal)<.00025 && Math.abs(c[key+'V'])<.002) {
        c[key]=goal;c[key+'V']=0;
      }
    }
    glide('wide',+forced,8.8);
    glide('pads',+allow,8.8);
    glide('talk',talk,8.8);
    // Reserve a stable action area only while an actual arm is raised.
    // Use the model's solved elbow and wrist, including sleeve and fingers.
    // A voice nod, held idle or a synthetic dance joint cannot pull back.
    const base=hero.id==='cat07'?1.015:1.18;
    const unit=hero.id==='cat07'?1.50:1.58;
    const limit=hero.id==='hatter15'?2.50:2.24;
    // Each hand owns its framing. A hand resting near the desk cannot
    // report that the other hand has lowered when its sample goes missing.
    // This hold only affects the lens, never pickup or a gesture signal.
    const arms=c.arms || (c.arms={l:{room:0,until:-Infinity},r:{room:0,until:-Infinity}});
    const blocked=Dance?.blocksHands?.(hero,t);
    let observed=false,arrival=false,active=false;
    for(const key of ['l','r']) {
      const s=hero.body?.debug?.arms?.[key],p=arms[key];
      if(blocked||s?.src!=='real'||!Number.isFinite(s.sample)||s.edge||!s.wrist||!s.elbow||!s.shoulder)continue;
      if(t>=p.until){p.room=0;p.entry=0;p.inward=null;}
      if(!(s.w>.28)){
        // Anticipate the shoulder arc before the hand finishes blending.
        // The temporary allowance must expire even with both hands live.
        if(aspect<.70 && s.w>0 && s.handLive && s.handSample===s.sample && s.goal?.[1]>s.shoulder[1]+.10){
          p.room=limit;p.entry=t+700;p.until=t+590;
          observed=active=true;
          if(s.w>.12)arrival=true;
        }
        continue;
      }
      // Fade the existing upper-body framing reserve into a seated grip.
      // A hard cutoff at 29 cm made the same pinch jump a sixth of the
      // screen. A hand near a side still needs room, even when lowered.
      const x=Math.abs(s.wrist[0]),dy=s.shoulder[1]-s.wrist[1];
      const reach=L.clamp(Math.max((.29-dy)/.13,(x-.16)/.20),0,1);
      const confirmed=s.handLive&&s.w>.8;
      if(!reach&&!confirmed)continue;
      const edge=Math.max(x+.116,Math.abs(s.elbow[0])+.092);
      const y=Math.max(0,s.wrist[1]+.18-hero.anchor.eye);
      const need=Math.max(2.11*edge/Math.max(.36,aspect),y/.325);
      const full=Math.min(limit,Math.max(unit,Math.ceil(need*5)/5));
      const desired=reach?base+(full-base)*reach*reach*(3-2*reach):0;
      observed=true;
      // A broad wave can end back beside the cheek. Give that return a
      // full beat to settle before tightening. Repeated draws, missing
      // measurements and the other wrist cannot approve a new close-up.
      if(!confirmed || s.handSample!==s.sample || desired>p.room-.26 || p.entry){
        p.inward=null;
      }else if(!p.inward || t-p.inward.at>315){
        p.inward={since:t,at:t,sample:s.sample,count:1};
      }else if(s.sample>p.inward.sample){
        const back=p.inward;
        back.at=t;back.sample=s.sample;back.count++;
        if(back.count>=4 && t-back.since>=820){p.entry=t;p.inward=null;}
      }
      if(confirmed && reach<1 && desired<unit){
        p.room=desired;p.entry=0;
      }else if(p.entry && t>=p.entry && confirmed){
        // Ease out the provisional allowance without chasing small
        // oscillations in the measured reach once the arm has settled.
        p.room=Math.max(desired,p.room-dt*.90);
        if(p.room===desired)p.entry=0;
      }else p.room=Math.max(p.room,desired);
      if(desired){p.until=t+590;active=true;}
    }
    if(observed){
      if(arrival && mode==='talk')c.recoverBy=Math.max(c.recoverBy||0,t+150);
      c.room=Math.max(t<arms.l.until?arms.l.room:0,t<arms.r.until?arms.r.room:0);
      if(active)c.until=t+590;
      if(active && c.room>1.6)c.returnBy=t+2200;
    } else if(c.room && t<c.returnBy && hero.body?.debug?.sig===null){
      // A missing body feed is different from fresh empty hands. Keep
      // the current frame through a short outage and the first frames
      // of the returning arm blend. Stale input cannot renew returnBy.
      c.until=Math.max(c.until,t+350);
      // After 700 ms without new tracking, ease Talk wide enough for
      // the outstretched palm on its way back. Never pan after a wrist.
      if(mode==='talk' && c.returnBy-t<1500)c.recoverBy=t+550;
    }
    if(t>=c.until)c.room=0;
    // A squeeze hides fingers, a lift swings the elbow, and both used to
    // resize the shot. While a Mochi is in hand the lens keeps the frame it
    // had, then eases home once the hand has been free for a moment.
    const crowd=window.RVMochiLive;let inHand=false;
    try{inHand=!!(crowd?.holding?.()||crowd?.busy?.());}catch{/* a missing crowd never holds the lens */}
    if(inHand)c.gripBy=t+1100;
    const gripped=t<c.gripBy;
    if(!gripped)c.grip=null;
    glide('recover',!gripped&&t<c.recoverBy ? .50 : 0,4.5);
    // In the default Talk portrait let a held pen make room before its
    // first corner. A single incidental point cannot widen the lens. Read
    // only the existing recognition state, never add a sample here.
    const stroke=talk&&aspect<.70&&!blocked?window.RVHandSpells?.hint?.()?.kind:null;
    if(stroke==='pointing'||stroke==='drawing'){
      c.penAt??=t;
      if(stroke==='drawing'||t-c.penAt>=110)c.drawUntil=t+460;
    }else c.penAt=null;
    const drawRoom=talk&&!blocked&&t<c.drawUntil ? Math.min(limit,2.42)-base : 0;
    let aimed=Math.max(0,c.room-base,drawRoom);
    if(gripped){
      const g=c.grip||(c.grip={reach:aimed,auto:null,far:null});
      // The first lift may still be giving back its temporary allowance.
      if(aimed>0&&aimed<g.reach&&(arms.l.entry||arms.r.entry))g.reach=aimed;
      // Only a hand that would truly leave the picture earns more room.
      if(aimed>g.reach+.34){g.far??=t;if(t-g.far>420)g.reach=aimed;}else g.far=null;
      aimed=g.reach;c.soft=t+3200;
    }
    glide('reach',aimed,t<c.soft?1.9:c.room?(window.RVSmooth?.on?7.5:13):6.6);   // TRACK GUARD: a hand coming back after a feed cut widened the shot in ~0.1 s
    const live=!!(a.fullBody&&body&&a.posture!=='seated'&&body.status?.posture!=='seated');
    const measured=live?L.clamp(body.status?.frameMix||0,0,1):0;
    // A seated vote may arrive after the body first comes into view.
    // Blend that change as well, without allowing a false vote to snap in.
    if(anew)c.auto=measured;
    if(c.grip&&c.grip.auto===null)c.grip.auto=measured;
    glide('auto',c.grip?c.grip.auto:measured,t<c.soft?3.2:16);
    c.amount=L.clamp(c.wide+(1-c.wide)*c.pads*c.auto,0,1);
    c.span=base+c.reach*L.clamp(.48+.52*c.pads,.48,1);
    // Keep close speech and chest gestures unchanged. A wide reach in
    // Talk needs extra wrist room, eased by the same filter as Auto.
    c.span+=(1-c.pads)*(.40*Math.max(0,base+c.reach-1.6)+c.recover);
    const fit=baseLens(hero,a,pl,c);
    c.fit=Dance?.active()?Dance.frame(hero,fit,aspect,L.clamp(c.pads,0,1)):fit;
    const moving=!anew&&Math.abs((c.prior??c.fit.bodyMix)-c.fit.bodyMix)>.001;
    c.prior=c.fit.bodyMix;
    hero.hostShot={mode,wide:c.fit.bodyMix,moving,penRoom:drawRoom>0};
  }
  function lensFit(hero,a,pl) {
    if(hostLens?.hero===hero&&hostLens.fit)return hostLens.fit;
    const fit=baseLens(hero,a,pl);
    if(!Dance?.active()||!hero.spec.faceit)return fit;
    return Dance.frame(hero,fit,engine.getRenderWidth()/Math.max(1,engine.getRenderHeight()));
  }
  function baseLens(hero, a, pl, crop) {
    const an=hero.anchor, head=an.crown-an.chin;
    const body=hero.spec.faceit && (a.fullBody||crop) && hero.lowerBody;
    let span=Math.max(crop?.span||0,head/(an.fraction||FRAME.head));
    if(hero.id==='hatter15'&&hero.songSpace>0){
      // Peak width is 0.802 m partway through the swing. Reserve the arc in
      // portrait only. The host retains the final framing and zoom controls.
      const aspect=engine.getRenderWidth()/Math.max(1,engine.getRenderHeight());
      const needed=.885/Math.max(.42,aspect);
      span+=Math.max(0,needed-span)*hero.songSpace;
    }
    // As a real wrist approaches the edge, ease the added portrait
    // zoom away with the existing reach filter. Reserve the Hatter's
    // ear swing on drops. Never change a standing or dance framing.
    const room=L.clamp((crop?.reach||0)/.35,0,1);
    const ear=hero.id==='hatter15'?L.clamp(hero.songSpace||0,0,1):0;
    const talk=(crop?.talk||0)*(1-room*room*(3-2*room))*(1-ear);
    const cat=hero.id==='cat07';
    const closeH=span/(pl.zoom*(1+(cat?.27:.14)*talk));
    const offset=pl.y-(cat?.025:.035)*talk;
    // The leg solver votes on distinct captures, then eases both the shot
    // size and the change in eye level. Neither is driven by a voice nod.
    const wide=body && Number.isFinite(body.floorY) && body.floorY < an.chin-head;
    const amount=wide?crop?.amount??L.clamp(body.status?.frameMix??1,0,1):0;
    const eyeDrop=wide&&Number.isFinite(body.status?.eyeDrop)?Math.max(0,body.status.eyeDrop):0;
    const eyeY=an.eye-eyeDrop,closeY=eyeY-(.5-FRAME.eyes+offset)*closeH;
    if(!amount)return {h:closeH,y:closeY,x:pl.x,eye:FRAME.eyes-offset,eyeDrop,bodyMix:0,full:false};
    // Interpolate the offsets in world space. A saved off-centre portrait
    // should ease straight to the wide shot without swinging past it.
    const top=an.top-eyeDrop;
    const wideH=Math.max(an.top-an.chin,top-body.floorY)/.81/L.clamp(pl.zoom,.78,crop?1.08:1);
    const wideY=(top+body.floorY)*.5-(.006+L.clamp(pl.y,-.035,.035))*wideH;
    const h=closeH+(wideH-closeH)*amount,y=closeY+(wideY-closeY)*amount;
    const x=(pl.x*closeH*(1-amount)+L.clamp(pl.x,-.115,.115)*wideH*amount)/h;
    return {h,y,x,eye:.5-(eyeY-y)/h,eyeDrop,bodyMix:amount,full:true};
  }
  function frame(hero) {
    const an = hero.anchor, headH = an.crown - an.chin;
    const pl = placeOf(state.avatar), zoom = pl.zoom;
    const fit=lensFit(hero,state.avatar,pl);
    let viewH=fit.h,cy=fit.y;
    let cx=an.x+fit.x*viewH*engine.getRenderWidth()/Math.max(1,engine.getRenderHeight());
    if (debug.closeUp) { const b = hero.box; viewH = (b.y1 - b.y0) * debug.closeUp; cy = b.y0 + (b.y1 - b.y0) * debug.closeUpAt; cx = -(b.x0 + b.x1) / 2; }   // review close-up of the face
    const dist = (viewH / 2) / Math.tan(camera.fov / 2);
    camera.position.set(cx, cy, dist + (an.z || 0));     // the heroes face +z
    camTarget.set(cx, cy, an.z || 0);
    camera.setTarget(camTarget);
    if(hero.hostShot)hero.hostShot.lens={x:cx,y:cy,z:camera.position.z,
      factor:2*Math.tan(camera.fov/2)};
  }

  // The fitted marker rides on the skull. Read the camera in its frame
  // after IK, shoulder lean, eye-line framing and this frame's head turn.
  // Neutralising the marker basis also cancels the glTF reflection.
  const optInverse=B.Matrix.Identity(),toLens=B.Vector3.Zero(),optical=B.Vector3.Zero();
  const irisAim={x:0,y:0};
  function lensGaze(hero) {
    const node=hero.node('RV_Eyes');
    if(!node||!hero.restEyeBasis)return null;
    node.computeWorldMatrix(true).invertToRef(optInverse);
    B.Vector3.TransformCoordinatesToRef(camera.position,optInverse,toLens);
    B.Vector3.TransformNormalToRef(toLens,hero.restEyeBasis,optical);
    const {x,y,z}=optical;
    if(!Number.isFinite(x+y+z)||z<=.0001)return null;
    // In the neutral world the lens looks down -Z and picture right is -X.
    // Capped iris travel leaves sclera visible even through a deep lean.
    const gx=Math.atan2(-x,z)/(RAD*EYES.yawPer);
    const gy=Math.atan2(y,Math.hypot(x,z))/(RAD*EYES.pitchPer);
    irisAim.x=L.clamp(gx,-EYES.max,EYES.max);
    irisAim.y=L.clamp(gy,-EYES.max,EYES.max);
    const down=L.clamp(anim.downW||0,0,1);
    if(down>.002)irisAim.y+=(Math.min(irisAim.y,M.LOOKDOWN.lockGaze)-irisAim.y)*down;
    return irisAim;
  }

  // The gift layer and the audience see the dressed performance, including
  // the current lens, dance, squash and head turn. Unlike the older painted
  // hosts these four markers have independent calibrated positions.
  const aimMatrix = B.Matrix.Identity();
  function projectHostFocus(hero) {
    if (!window.RVStage?.target) return;
    const m=scene.getTransformMatrix(), vp=camera.viewport;
    const screen={x:vp.x,y:1-vp.y-vp.height,width:vp.width,height:vp.height};
    const aspect=engine.getRenderWidth()/Math.max(1,engine.getRenderHeight());
    if(!(aspect>0))return;
    const span=Math.max(1280,720/aspect);
    const point=name=>{
      const n=hero.node(name);
      if(!n)return null;
      n.computeWorldMatrix(true);
      const q=B.Vector3.Project(n.getAbsolutePosition(),aimMatrix,m,screen);
      if(!Number.isFinite(q.x+q.y+q.z)||q.z<0||q.z>1)return null;
      return {x:360+(q.x-.5)*span*aspect,y:640+(q.y-.5)*span};
    };
    const eye=point('RV_Eyes'),crown=point('RV_Crown'),chin=point('RV_Chin');
    if(!eye||!crown||!chin)return;
    const top=point('RV_Top')||crown;
    const dx=crown.x-chin.x,dy=chin.y-crown.y;
    const height=Math.hypot(dx,dy);
    if(!(height>=16&&height<1400))return;
    // The impact follows the hat or ears. The hole that protects the face
    // follows the eyes instead. Neither depends on the current hand mode.
    window.RVStage.target(eye.x,eye.y,.40*height,.52*height,
      Math.min(eye.y-.15*height,top.y+.24*(crown.y-top.y)),
      {topX:top.x+.24*(crown.x-top.x),tilt:Math.atan2(dx,dy)});
    if(hero.presented&&(window.RVHandSpells?.owns?.()||window.RVSpellRite?.wants?.())){
      try{window.RVSpellStage?.anchor?.(window.RVSpellAnchor?.rig(eye,crown,chin,point('LeftEye'),point('RightEye')));}
      catch{/* A missing cosmetic anchor cannot change the rendered host. */}
    }
  }

  /** Turn `node` by a model-space rotation `q` (applied on top of its current pose). */
  function turnInModelSpace(hero, node, q) {
    // parent's rotation relative to the model root (the root's own flip is left out: it only has a uniform scale below it)
    hero.root.computeWorldMatrix(true).invertToRef(tmpM);
    node.parent.computeWorldMatrix(true).multiplyToRef(tmpM, tmpP);
    tmpP.decompose(tmpS, tmpQ, tmpT);
    B.Matrix.FromQuaternionToRef(tmpQ, tmpP);                     // P: parent rotation only
    B.Matrix.FromQuaternionToRef(node.rotationQuaternion, tmpL);   // L: local rotation
    B.Matrix.FromQuaternionToRef(q, tmpD);                         // D: the extra turn, model space
    // L' = L * P * D * P^-1 (row vectors: local, then to model space, turn, back)
    tmpL.multiplyToRef(tmpP, tmpM); tmpM.multiplyToRef(tmpD, tmpL);
    tmpP.invertToRef(tmpM); tmpL.multiplyToRef(tmpM, tmpD);
    B.Quaternion.FromRotationMatrixToRef(tmpD, node.rotationQuaternion);
  }
  const camTarget = new B.Vector3();
  const AX = new B.Vector3(1, 0, 0), AY = new B.Vector3(0, 1, 0), AZ = new B.Vector3(0, 0, 1);
  /** Image-space angles (deg; +yaw = toward image right, +pitch = up, +roll = clockwise on screen) as a model-space turn. */
  function headQuaternion(yaw, pitch, roll, share) {
    const qy = B.Quaternion.RotationAxis(AY, yaw * RAD * share);
    const qx = B.Quaternion.RotationAxis(AX, -pitch * RAD * share);
    const qz = B.Quaternion.RotationAxis(AZ, -roll * RAD * share);
    return qz.multiply(qy.multiply(qx));
  }

  // ------------------------------------------------------------------ per frame
  let lastTick = null, cleared = false, shown = null, frames = 0, fps = 0, fpsAt = 0;
  const ctx = { head: { yaw: 0, pitch: 0, roll: 0 }, talk: 0, shift: { x: 0, y: 0, z: 0 }, tracked: false };   // what the body hook is told
  function tick(dt) {
    const t = now();
    if (resident || loading || parked.size || warming) syncHost(state.avatar);
    const a = state.avatar, status = hostState(a);
    // HOST WORLDS (js/host28/host-world.js): the Mask's world / visualizer as the layer UNDER this canvas, drawn in the
    // same turn as the host (one picture for OBS and for the small picture). Nothing unless the message names one.
    try { window.RVHostWorld?.frame(); } catch (_) { /* the host is drawn without its world */ }
    warmIdle(t, a);
    try { hostLoading = hostLoadingNow(a, t); HostLoad?.sign(hostLoading, t); } catch (_) { hostLoading = null; }
    Venue?.select(a);
    // Local fitting only. One clock drives both the outfit and the room.
    window.RVStudioCue?.step(t,a,shown,Venue?.status());
    if(painted(a)&&!heroes[a.character])requestPainted(a);
    const blocked = status ? status!=='ready' : painted(a)&&!heroes[a.character];
    const cover = blocked || ((status==='ready'||painted(a))&&!heroes[a.character].presented);
    if (cover !== hostCovered) {
      // A failed export must never fall back to the previously selected face or reveal
      // the private camera beneath a transparent browser source.
      canvas.style.backgroundColor = cover ? '#120b09' : '';
      hostCovered = cover;
      Boot.modelCover?.(cover,a);
    }
    if (status === 'loading') requestHost(a);
    const hero = blocked ? null : heroes[a.character];
    if (!a.on || !hero || a.mask) {     // a.mask: the Mask is shown instead (js/mask-page.js, its own canvas on top)
      hostLens=null;
      if (!a.on || a.mask) Boot.uncover();   // nothing to hide behind a cover when the avatar is off
      if (shown) { shown.holder.setEnabled(false); shown = null; Faceit?.select(null); }
      if (!cleared) { engine.clear(scene.clearColor, true, true); cleared = true; }
      return;
    }
    cleared = false;
    if (shown !== hero) { hostLens=null; if (shown) shown.holder.setEnabled(false); hero.holder.setEnabled(true); shown = hero; resetTurn(); forgetHeadPair(); anim.setHero(hero.id); Faceit?.select(hero); }
    const s = t / 1000;
    // gift missiles: what is in the air this frame, and what the character does about it (null = nothing)
    let react = null;
    if (gifts) { try { react = gifts.begin(hero.id, t); } catch (e) { react = null; if (!debug.giftsError) { debug.giftsError = String(e && e.message || e); errors.push('gifts: ' + debug.giftsError); } } }

    // Reverse in stack order. A running pad owns only the drawn pose;
    // this frame's tracker, leg solver and finger springs always run.
    if (hero.spec.faceit) {
      try { Dance?.begin(hero,t); } catch (_) { danceUnavailable(); }
    }
    hero.lowerBody?.begin();
    // --- 1. the idle clip poses every joint
    if (hero.idle) {
      const span = hero.idle.to - hero.idle.from;
      const rate = hero.spec.faceit ? hero.idle.targetedAnimations[0]?.animation.framePerSecond || 60 : 60;
      hero.idle.goToFrame(hero.idle.from + ((s * rate) % span));
    } else hero.nodes.forEach((n, i) => n.rotationQuaternion.copyFrom(hero.rest[i]));

    // --- 2. FACE: parameters for this frame (a held manual face overrides tracking)
    const manual = a.face !== 'auto' && (a.faceHoldMs === 0 || t - state.faceSince <= a.faceHoldMs + 2500) ? a.face : null;
    // Faceit applies the host's expression directly to the shape keys, below.
    const paintedPreset = hero.spec.faceit ? null : manual;
    if (paintedPreset !== anim.preset) anim.setPreset(paintedPreset);
    // eyes on camera: the eyes turn against the head (the angles the head was drawn with a frame ago)
    if (a.eyes !== false) { eyeLock.x = L.clamp(-ctx.head.yaw / EYES.yawPer, -EYES.max, EYES.max); eyeLock.y = L.clamp(-ctx.head.pitch / EYES.pitchPer, -EYES.max, EYES.max); anim.lock = eyeLock; } else anim.lock = null;
    let P = anim.update(t, dt);
    if (react) P = gifts.face(P, hero.id, a.eyes === false);      // a flinch on a hit, the shocked face at a finale; then his own again
    // This is a display cue only. Stage-owned gifts already have a renderer.
    if(hero.spec.faceit&&!MANUAL)react=window.RVStage?.hostReaction?.(hero.id,t,react)??react;
    if (debug.params0) P = debug.params0;                       // review tools: show exactly this parameter set
    if (Dance?.active() && a.eyes!==false && !manual && !debug.params0 && !(react?.look>.02))
      P=Dance.look(hero,P);
    if(!hero.spec.faceit&&!MANUAL&&!manual&&!debug.params0&&a.guestHands===true)
      P=window.RVHostGuests?.paintedFace?.(hero,P,t)??P;
    hero.face.set(P);
    // Ordinarily compact wins. Once the interpolation window is over
    // and an actual newer binary exposure has been displayed, follow that
    // movement instead of freezing for the full 350 ms stale timeout.
    anim.bridge=!hero.spec.faceit;      // a missed face keeps its expression (js/face-map.js); the private hosts keep their own guard
    const compact=anim.tracked&&(!hero.spec.faceit||anim.lastPerf!==headPair.retired);
    const advancing=hero.spec.faceit&&headPair.at===anim.lastPerf&&t-headArrive>120&&
      hero.face.source==='fidelity'&&hero.face.pictureSample>headPair.at;
    const rawHead=hero.spec.faceit&&(!compact||advancing)&&hero.face.head();
    const tracked=compact||!!rawHead;

    // --- 3. HEAD decided: interpolate between perf messages, soft limit, short spring; untracked = a slow drift
    if (tracked) {
      if (rawHead) followRawHead(rawHead,a,t);
      else interpolateHead(t);
      for (const k in headNow) headHeld[k] = headNow[k];
      if (headLostAt !== null && t - headLostAt > 30) { headBackAt = t; headBackK = L.clamp((t - headLostAt) / 350, 0.25, 1); }      // TRACK GUARD: reacquire eases, never pops
      headLostAt = null;
    } else {
      // tracking lost: ease from where the head was into the idle drift over 0.7 s (never a snap back to centre)
      // A hidden phone portrait skips draws. Only count the time
      // beyond a full stale interval if the face is still absent.
      const skipped=hero.spec.faceit&&phoneDrawAt!==null?
        Math.max(0,t-phoneDrawAt-M.ANIM.staleMs):0;
      if (headLostAt == null) { headLostAt = t-skipped; forgetHeadPair(); }
      const e = L.clamp((t - headLostAt) / 700, 0, 1), w = e * e * (3 - 2 * e);
      const drift = { yaw: 4 * Math.sin(s * 0.43) + 2 * Math.sin(s * 1.1 + 1), pitch: 2 * Math.sin(s * 0.61 + 2), roll: 1.6 * Math.sin(s * 0.37 + 0.5), x: 0, y: 0, s: 1 };
      for (const k in headNow) headNow[k] = headHeld[k] + (drift[k] - headHeld[k]) * w;
      // Advance the old angles through the skipped drift once.
      // Damped.update bounds this catch-up step to 100 ms.
      if(skipped>0)for(const k of ['yaw','pitch','roll'])
        head[k].update(headAngle(headNow[k],HEAD[k],false),skipped);
    }
    followTurn(t,dt,tracked&&hero.spec.faceit&&!rawHead);
    { const back = headBackK * (1 - L.clamp((t - headBackAt) / 650, 0, 1)), k = 1 + 6 * back * back; head.x.h = head.y.h = head.z.h = HEAD.shiftHalfLifeMs * k; if (back > 0 || headEased) { head.yaw.h = head.pitch.h = head.roll.h = (HEAD.halfLifeMs - 9 * turn.strength) * k; headEased = back > 0; } }
    const phonePose=!!phoneHead&&tracked&&!rawHead;
    phoneDrawAt=phonePose?t:null;
    let pose=headNow;
    if(phonePose&&phoneHead.returnPose){
      // Interpolate on the display clock. Keep the calibrated input and
      // paired raw head untouched, including while a new sample arrives.
      const r=phoneHead.returnPose, u=L.clamp((t-r.at)/300,0,1), w=u*u*(3-2*u);
      if(u>=1)phoneHead.returnPose=null;
      else pose={yaw:r.yaw+(headNow.yaw-r.yaw)*w,pitch:r.pitch+(headNow.pitch-r.pitch)*w,roll:r.roll+(headNow.roll-r.roll)*w};
    }
    const talkNod = anim.talk * (phonePose ? .45 : 1.6);   // leave room for the actual nod
    const yaw = head.yaw.update(headAngle(pose.yaw, HEAD.yaw,phonePose),dt);
    const pitch = head.pitch.update(headAngle(pose.pitch, HEAD.pitch,phonePose)+talkNod,dt)+(react?react.knock:0);
    const roll = head.roll.update(headAngle(pose.roll, HEAD.roll,phonePose),dt);
    // the whole avatar shifts a little in the frame as he does (head widths -> model units)
    const headW = hero.box.x1 - hero.box.x0, lim = HEAD.shiftMax;
    const sx = head.x.update(L.clamp(headNow.x, -lim, lim) * HEAD.shiftX * headW, dt), sy = head.y.update(L.clamp(headNow.y, -lim, lim) * HEAD.shiftY * headW, dt);
    const sz = head.z.update(L.clamp(headNow.s - 1, -0.3, 0.4) * HEAD.shiftZ * headW, dt);
    ctx.head.yaw = yaw; ctx.head.pitch = pitch; ctx.head.roll = roll; ctx.talk = anim.talk; ctx.voice = anim.v5 && anim.v5.voice ? anim.v5.voice.out : null; ctx.shift.x = -sx; ctx.shift.y = sy; ctx.shift.z = sz; ctx.tracked = tracked;

    // --- 4. BODY HOOK (js/body.js): torso, arms, hands, tails. Runs on the idle pose, before the head is turned.
    const drawnYaw=cameraYaw(hero.id,yaw);
    ctx.head.yaw=drawnYaw;      // hands near the face and the eye lock aim at the head that is drawn
    if (hero.body) {
      const perf = t - state.perfAt < PERF_STALE_MS ? state.perf : null;
      try {
        hero.body.update(perf, t, dt, ctx);
        hero.lowerBody?.update(perf, t, dt, ctx, a.fullBody===true, a.posture);
      } catch (e) { if (!debug.bodyError) { debug.bodyError = String(e && e.message || e); errors.push('body: ' + debug.bodyError); } }
      // V5 HANDS HOOK (2 of 2): fingers, pose snapping, wave (after the body has placed the arms)
      if (hero.hands3d) { try { hero.hands3d.update(perf, t, dt); } catch (e) { if (!debug.handsError) { debug.handsError = String(e && e.message || e); errors.push('hands3d: ' + debug.handsError); } } }
    }

    // --- 5. HEAD applied to the chain (chest, neck, head share the turn), shift applied to the holder
    // Layer the authored body before the real head turn. A tracked glance,
    // speech nod or gift reaction stays live on top of the phrase.
    let danceWeight=0;
    if(hero.spec.faceit&&Dance?.active()){
      try { danceWeight=Dance.apply(hero); } catch (_) { danceUnavailable(); }
    }
    const nk=hero.spec.faceit?neckLimit({yaw:drawnYaw,pitch,roll},hero.body?.debug?.torso):{yaw,pitch,roll,room:1};
    // A mood may not fill the space the softer turn leaves with a turn of its own.
    if(drawnYaw!==yaw)nk.room=neckLimit({yaw,pitch,roll},hero.body?.debug?.torso).room;
    hero.nodes.forEach((node, i) => turnInModelSpace(hero, node, headQuaternion(nk.yaw, nk.pitch, nk.roll, hero.spec.share[i])));
    // TRACK GUARD, CLASSIC hosts: the snapped expression (js/expr.js) drives the same body language, held-emotion reader and
    // big reactions as the 3D hosts, on the chest / neck / head chain only (no shoulders, no hands near the head).
    if(!hero.spec.faceit&&window.RVSmooth&&hero.nodes.length>=3){
      try { const ex=anim.v5&&!manual&&!debug.params0?anim.v5.state().expr:null;
        const N=hero.moodNodes||(hero.moodNodes={chest:hero.nodes[0],neck:hero.nodes[1],head:hero.nodes[hero.nodes.length-1],
          l:hero.transformNodes?.find(n=>n.name==='LeftShoulder'),r:hero.transformNodes?.find(n=>n.name==='RightShoulder'),free:1});
        // shoulders act only while no tracked arm hangs on them: a hand at the face stays where it was seen
        const pf=t-state.perfAt<PERF_STALE_MS?state.perf:null,arm=!!(pf?.hands?.l||pf?.hands?.r||pf?.body?.arms?.l||pf?.body?.arms?.r);
        N.free+=((arm?0:1)-N.free)*(1-Math.exp(-dt/(arm?120:450)));
        window.RVSmooth.classic(hero,N,ex,t,dt,anim.tracked&&!manual,anim.micSlow>.12); } catch (_) { /* the pose as it was */ }
    }
    // A planted foot already carries the measured root translation. Pull
    // out only the ornamental idle rotation and lift as the solver engages.
    const idleWeight=hero.spec.faceit?1-L.clamp(hero.lowerBody?.status?.mix||0,0,1):1;
    hero.holder.rotation.y = idleWeight * 1.2 * RAD * Math.sin(s * 0.5);
    hero.holder.position.x = -sx;   // the camera looks down -z, so model +x is screen LEFT; face.pos x is + toward picture right (ctx.shift.x carries this same value)
    hero.holder.position.y = sy + idleWeight * 0.006 * (hero.box.y1 - hero.box.y0) * Math.sin(s * 1.9);
    hero.holder.position.z = sz;
    if(danceWeight>0){
      // Motion already includes the hip transfer. Fade out the camera's
      // head-derived translation and breathing drift to keep the soles set.
      hero.holder.rotation.y*=1-danceWeight;
      hero.holder.position.scaleInPlace(1-danceWeight);
    }
    // TRACK GUARD (tracking/lib/track-guard.js): every tracked joint inside human speed limits, and what is live for the desk.
    try { const G=window.RVSmooth; if(G){ if(hero.spec.faceit)G.pose(hero,t,dt,nk.room); G.note(state.perf,state.perfAt,MANUAL?t:performance.now(),hero.lowerBody?.status?.live===true); } } catch (_) { /* the pose as it was */ }
    if(hero.spec.faceit){
      try { window.RVHostExtras?.prepare(hero,scene,B,Math.min(100,Math.max(0,dt))/1000,danceWeight); }
      catch(e){ if(!debug.hostPrepareError){ debug.hostPrepareError=true; errors.push('host pose unavailable'); } }
    }
    followLens(hero,a,t);
    // --- 5b. FRAME LIMIT: where the face centre has ended up against its rest place, limited; the holder takes the difference
    if (!debug.closeUp) {
      for (const n of hero.nodes) n.computeWorldMatrix(true);
      B.Vector3.TransformCoordinatesToRef(hero.faceLocal, hero.nodes[hero.nodes.length - 1].getWorldMatrix(), tmpT);
      const pl = placeOf(a);
      const an=hero.anchor,fit=lensFit(hero,a,pl),viewH=fit.h,viewW=viewH*engine.getRenderWidth()/Math.max(1,engine.getRenderHeight());
      // The camera already followed the change in level. Constrain only
      // the remaining head movement, or the limiter lifts the seated feet.
      const dx = tmpT.x - an.x, dy = tmpT.y - (an.eye-(fit.eyeDrop||0));
      // V7: the room to each side is counted from where he PUT the character (dx > 0 = toward picture left). A character
      // he pushed to an edge keeps the small room (minX) on that side, so his own head moves still show.
      const half = LIMIT.faceHalf * headW, roomL = Math.max(LIMIT.minX * viewW, (0.5 + fit.x) * viewW - half), roomR = Math.max(LIMIT.minX * viewW, (0.5 - fit.x) * viewW - half);
      const maxX = dx >= 0 ? roomL : roomR;
      const upRoom = Math.max(0.05, fit.eye - (hero.spec.faceit ? (an.top-an.eye)/viewH+.02 : LIMIT.top)) * viewH, downRoom = LIMIT.down * viewH;
      const lx = softLimit(dx, maxX), ly = dy >= 0 ? softLimit(dy, upRoom) : softLimit(dy, downRoom);
      if (Number.isFinite(lx) && Number.isFinite(ly)) { hero.holder.position.x += lx - dx; hero.holder.position.y += ly - dy; }
      debug.frameLimit = { dx: lx - dx, dy: ly - dy, maxX, upRoom };
      if(!hero.spec.faceit&&a.on&&!a.mask&&window.RVStage?.target&&Number.isFinite(lx)&&Number.isFinite(ly)){
        const x=.5+fit.x-lx/viewW,eye=fit.eye-ly/viewH;
        const aspect=engine.getRenderWidth()/Math.max(1,engine.getRenderHeight());
        const unit=Math.max(1280,720/aspect);
        const top=640+(eye-.5-((an.top ?? an.crown)-an.eye)/viewH)*unit;
        const size=unit*((an.crown-an.chin)/viewH)/FRAME.head;
        window.RVStage.target(360+(x-.5)*aspect*unit,640+(eye-.5)*unit,.159*size,.207*size,top+48);
      }
    }

    // --- 5c. a gift's hit shakes the avatar a little and a finale squashes it; the missiles are placed round the head as it is NOW
    const hh = hero.anchor.crown - hero.anchor.chin;
    if (react && (react.shakeX || react.shakeY || react.squash)) {
      hero.holder.position.x += react.shakeX * hh; hero.holder.position.y += react.shakeY * hh;
      const crush = hero.spec.faceit ? Math.min(.055,react.squash*.5) : react.squash;
      // A tall human rig scaled about the origin would slide a whole face
      // out of frame. Anchor a portrait at the shoulders and a wide shot at the boots.
      if (hero.spec.faceit && crush) {
        const shot=lensFit(hero,a,placeOf(a)),floor=hero.lowerBody?.floorY;
        const shoulder=hero.anchor.eye-(shot.eyeDrop||0)-.85*hh;
        const pivot=Number.isFinite(floor)?shoulder+(floor-shoulder)*(shot.bodyMix||0):shoulder;
        hero.holder.position.y += crush*pivot;
      }
      hero.holder.scaling.set(1 + 0.5 * crush, 1 - crush, 1 + 0.5 * crush);
    } else if (hero.holder.scaling.y !== 1) hero.holder.scaling.set(1, 1, 1);
    // nothing in the air: no joint matrices and no drawing (one more draw after the last thing has gone puts the rockets away)
    const giftBusy = !!(gifts && gifts.sample && gifts.sample.busy > 0);
    if (gifts && (giftBusy || giftDrawn)) {
      giftDrawn = giftBusy;
      hero.holder.computeWorldMatrix(true); hero.root.computeWorldMatrix(true);
      for (const n of hero.nodes) n.computeWorldMatrix(true);
      B.Vector3.TransformCoordinatesToRef(hero.giftLocal || hero.faceLocal, hero.nodes[hero.nodes.length - 1].getWorldMatrix(), faceC);
      try { gifts.draw(hero, faceC); } catch (e) { if (!debug.giftsError) { debug.giftsError = String(e && e.message || e); errors.push('gifts: ' + debug.giftsError); } }
    }

    frame(hero);
    // --- 6. the face picture follows the head; draw (a failure in the face drawing must not stop the avatar)
    try {
      if (hero.spec.faceit) {
        const mic=anim.v5?.voice;
        const bands=mic?.hasBands && t>=mic.bandsAt && t-mic.bandsAt<175 ? mic.read(t) : null;
        const tracking=MANUAL ? (t-state.perfAt < M.ANIM.staleMs ? state.perf : null) :
          hero.face.performanceAt(performance.now());
        const lock=!MANUAL&&!debug.params0&&!manual&&a.eyes!==false&&tracked&&
          !Dance?.active()&&!(react?.look>.02);
        const reading=!MANUAL&&anim.downOn&&anim.tracked?anim.downW:0;
        hero.face.update(t, dt, a, tracking, manual, react, bands, lock?lensGaze(hero):null, reading);
        if(!MANUAL)pairHead(hero.face,tracking,a);
      }
      else hero.face.update();
    } catch (e) { if (!debug.faceError) { debug.faceError = String(e && e.message || e); errors.push('face: ' + debug.faceError); } }
    // V7: the beat light falls off within a fifth of a second (0 when shuffle is off)
    SH.pulse *= Math.exp(-dt / LIGHT.fallMs);
    const lk = SH.sh ? (LIGHT[SH.amount] || 0) * SH.pulse : 0;
    rim.intensity = LIGHT.rim * lk; key.intensity = 0.55 + LIGHT.key * lk;
    if (hero.spec.faceit) {
      scene.updateTransformMatrix(true);
      try { projectHostFocus(hero); }
      catch (_) { if(!debug.aimError){ debug.aimError=true; errors.push('gift positioning unavailable'); } }
      // Keep projecting real head/perch anchors from the dressed rig.
      // No tracker samples enter hand recognizers through a scripted joint.
      // A pose behind the shader cover is invisible to the host. It
      // cannot take a viewer, charge an effect or finish a gesture.
      const interactive=!hero.presented||Dance?.blocksHands(hero,t)?null:state.perf;
      try { window.RVHostGuests?.tick(hero,scene,B,camera,interactive,state.perfAt,t,a,!!manual); }
      catch (e) { if (!debug.hostGuestsError) { debug.hostGuestsError = true; errors.push('guest gestures unavailable'); } }
      try { window.RVHostExtras?.tick(hero, scene, B, interactive); }
      catch (e) { if (!debug.hostExtrasError) { debug.hostExtrasError = String(e?.message || e); errors.push('host extras: ' + debug.hostExtrasError); } }
      try {
        hero.preparePortrait(lk,Venue?.lighting());
        if(Venue)Venue.picture(t,hero);else scene.render();
        try { window.RVHostBoss?.frame(hero, scene, B); } catch (_) { /* the host is drawn without the fight */ }
        // Parallel shader compilation can finish the skin, lashes, lenses
        // and hair on different frames. Reveal the complete portrait once.
        if (!hero.presented) {
          if (hero.meshes.some(m => m.isVisible && m.isEnabled() && !m.isReady(true))) {
            // Count actual display time. A hidden tab or a suspended source
            // must not consume its whole compilation window on one wake.
            hero.programWait=(hero.programWait||0)+Math.min(100,Math.max(0,dt));
            if(hero.programWait>=20000)failHost(hero.id,'render');
            engine.clear(scene.clearColor, true, true);
            return;
          }
          hero.presented = true;
          canvas.style.backgroundColor = ''; hostCovered = false; Boot.modelCover?.(false);
        }
      } catch {
        failHost(hero.id, 'render');
        engine.clear(scene.clearColor, true, true);
        return;
      }
    } else {
      if(!MANUAL&&a.guestHands===true){
        scene.updateTransformMatrix(true);
        if(hero.presented&&(window.RVHandSpells?.owns?.()||window.RVSpellRite?.wants?.())){
          try{window.RVSpellStage?.anchor?.(window.RVSpellAnchor?.classic(hero,scene,B,camera));}
          catch{/* Classic camera overlays are optional. */}
        }
        try {
          const interactive=!hero.presented||Dance?.blocksHands(hero,t)?null:state.perf;
          window.RVHostGuests?.tick(hero,scene,B,camera,interactive,state.perfAt,t,a,!!manual);
          window.RVHostExtras?.prepare?.(hero,scene,B,dt/1000);
          window.RVHostExtras?.tick?.(hero,scene,B,interactive);
        }
        catch (e) {
          window.RVWristSilk?.clear?.('hero');
          window.RVHeroFire?.clear?.();
          if (!debug.hostGuestsError) { debug.hostGuestsError=true; errors.push('classic guest gestures unavailable'); }
        }
      }
      if(Venue)Venue.picture(t);else scene.render();
      try { window.RVHostBoss?.frame(hero, scene, B); } catch (_) { /* the host is drawn without the fight */ }
      if(!hero.presented){
        // Wait for visible painted surfaces without holding either new
        // model behind a scene-wide shader-readiness promise.
        if(hero.meshes.some(m=>m.isVisible&&m.isEnabled()&&!m.isReady(true))){
          engine.clear(scene.clearColor,true,true);return;
        }
        hero.presented=true;canvas.style.backgroundColor='';hostCovered=false;Boot.modelCover?.(false);
      }
    }
    // A timer can keep sending acks while the render loop is suspended.
    // Only a completed portrait may advance the output freshness clock.
    debug.presentedAt = Date.now();
    if(!MANUAL)window.RVStageHold?.drew?.('hero:'+hero.id,()=>[{bg:SH.bg||a.bg},window.RVHostWorld?.layer?.()||null,{canvas}]);
    if(!MANUAL)window.RVMochiLive?.afterHost?.(hero.id);
    window.VTShowAny?.host?.('hero:'+hero.id,canvas,false);      // the opening countdown shows this very host in its ring
    window.VTMaskPage?.heroGifts?.();
    // V7: the small picture for the VTuber window (only while it asks for it; never in a capture script)
    if (a.pv && !MANUAL) {
      const valid=d=>{const active=state.avatar;if(shown===hero&&active.character===hero.id&&active.on&&active.pv&&!active.mask)Boot.send({...ackBody(),pv:d});};
      const layers=[{bg:SH.bg||a.bg},window.RVHostWorld?.layer?.()||null,{canvas},window.RVHostBoss?.layer?.()||null,...(window.VTMaskPage?.giftLayers?.()||[])];
      // The dedicated fitting window can show its single local prop in
      // the thumbnail. Real viewer tags never enter this copy.
      const prop=window.RVMochiLive?.fittedPicture?.(hero.id);
      if(prop)layers.push({canvas:prop,mirror:false});
      // SHOW 3.1 (perf2): test Mochis also show on the desk's stage monitor. Only while test Mochis are on (never with viewers).
      const practice=!prop&&window.RVMochiLive?.testPicture?.(hero.id);if(practice)layers.push({canvas:practice,mirror:false});
      const opening=window.VTShowAny?.layer?.();if(opening)layers.push(opening);
      const d=Stage.picture(layers,t,valid,window.RVPortraitMonitor?{id:hero.id,meters:a.fitExpressions&&hero.face?.expressionMeters||null,fire:window.RVHeroFire?.status?.()}:null);if(d)valid(d);
    }
    Boot.uncover();   // the avatar is on screen: the loading cover (if any) goes in the same frame
    frames++;
    if (window.RVStudioCue?.drawTiming)
      window.RVStudioCue.drawTiming(hero,a,!!Dance?.blocksHands(hero,t));
    debug.base = anim.preset || (tracked ? 'tracked' : 'idle'); debug.mouth = null;
    debug.blink = P.eyeL_open < 0.2 && P.eyeR_open < 0.2 && P.eyeL_happy < 0.5;
    debug.mouthState = P.mouthOpen > 0.55 ? 'loud' : P.mouthOpen > 0.1 ? 'talk' : 'closed';
    debug.v5 = anim.v5 ? anim.v5.state() : null;
    debug.tracker = tracked; debug.params = P; debug.faceMs = hero.face.ms; debug.head = ctx.head;
  }

  // ------------------------------------------------------------------ messages
  /** A v1 `face` message (older tracker) as a perf.face, so the v1 tracker still drives the v2 face. */
  function fromV1(m) {
    const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const smile = n(m.smile), up = n(m.browUp), down = n(m.browDown), wide = n(m.eyeWide), jaw = n(m.jaw);
    return {
      rot: [n(m.yaw), n(m.pitch), n(m.roll)], pos: [0, 0, 1], gaze: [0, 0], blink: [n(m.blinkL), n(m.blinkR)],
      bs: { jawOpen: jaw, mouthSmileLeft: smile, mouthSmileRight: smile, browInnerUp: up, browOuterUpLeft: up, browOuterUpRight: up, browDownLeft: down, browDownRight: down },
      lm: { mouthOpen: jaw, eyeOpenL: 1 + 0.5 * wide, eyeOpenR: 1 + 0.5 * wide, browL: up - down, browR: up - down, cornerL: smile, cornerR: smile },
    };
  }
  function interpolateHead(t) {
    const u = L.clamp((t - headArrive) / headDur, 0, 1);
    const rot=L.clamp((t-headArrive)/angleDuration+turn.receipt,0,1);
    const played=!!phoneHead&&playAngles(t);
    for (const k in headNow) {
      if(played&&(k==='yaw'||k==='pitch'||k==='roll'))continue;
      const mix=(k==='yaw'||k==='pitch'||k==='roll')?rot:u;
      headNow[k]=headFrom[k]+((phoneHead||headTo)[k]-headFrom[k])*mix;
    }
  }
  // A classic portrait has no mouth cavity. Opening its painted mouth
  // from a chin offset alone showed a permanent gap even at zero measured
  // lip aperture. Only constrain the two geometry guesses when the phone
  // has supplied their matching expression scores.
  // GRADED STRENGTH (Show 3.1, Dec 18 late): the phone gives weak expression scores, so the classic faces (js/expr.js,
  // tuned on webcam footage) only snapped on a huge one. A soft knee on the expression channels (never jaw, lids, gaze):
  // 0.24 -> 0.41, 0.48 -> 0.67, 0.8 -> 0.90, so a medium expression snaps and a small one stays live and calm.
  const CLASSIC_KNEE=/^(mouthSmile|mouthFrown|browInnerUp|browOuterUp|browDown|eyeWide|eyeSquint|cheekSquint|noseSneer|mouthPress|mouthUpperUp|mouthDimple)/;
  function classicGrade(face) {
    if(face?.viewKind!=='phone'||!face.bs||window.RVSmooth?.on===false)return face;
    const bs={...face.bs},g=2.2;
    for(const k in bs){const x=Number(bs[k]);if(CLASSIC_KNEE.test(k)&&x>0)bs[k]=Math.min(1,x*g/(1+(g-1)*x));}
    return {...face,bs};
  }
  function classicPhoneFace(face) {
    if(face?.viewKind!=='phone'||!face.lm||!face.bs)return face;
    const {lm,bs}=face;
    if(!Number.isFinite(lm.mouthOpen)||!Number.isFinite(bs.jawOpen))return face;
    const clean={...lm};
    if(Number.isFinite(clean.jaw))
      clean.jaw=Math.min(clean.jaw,Math.max(0,1.65*bs.jawOpen,1.85*lm.mouthOpen));
    for(const side of ['Left','Right']){
      const key='corner'+side[0],frown=bs['mouthFrown'+side];
      if(Number.isFinite(clean[key])&&Number.isFinite(frown))
        clean[key]=Math.max(clean[key],-.14-1.6*Math.max(0,frown));
    }
    return {...face,lm:clean};
  }
  function takeFace(face, at, sample) {
    // Native capture and receipt are both local performance milliseconds.
    // Capture determines freshness. Receipt starts the visible transition,
    // whose duration comes from the gap between the tracker's exposures.
    // Other heroes and the manual clock keep their single page timestamp.
    const t = sample?.captured ?? now(), arrived = sample?.arrived;
    if(rawCarry){
      // A returning compact frame starts at the displayed backup pose.
      // Never advance the pre-drop segment over it or infer a fast turn.
      forgetHeadPair();resetTurn();
    } else if (face && sample && headLostAt === null && anim.hasFace && arrived - anim.lastPerf <= M.ANIM.staleMs) {
      // Advance the old segment to receipt, even if another camera frame
      // arrived between draws. Restarting at the last draw can stall a turn.
      interpolateHead(arrived);
    }
    observeTurn(sample,face);
    anim.pushPerf(face, at, t, arrived);
    headPair.retired=-Infinity;
    headPair.latest=face&&sample?sample.captured:-Infinity;
    if (!face) return;
    for (const k in headNow) headFrom[k] = headNow[k];
    const p = face.pos || [0, 0, 1], n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
    // TRACK GUARD: a head angle that teleports (a bad landmark frame) waits one sample for confirmation; a real turn passes untouched
    const raw = face.rot || [], measured = [n(raw[0]), n(raw[1]), n(raw[2])];
    let r = measured;
    if (window.RVTrackGuard && window.RVSmooth?.on) { headGate = headGate || new window.RVTrackGuard.OutlierGate({ jump: 22, speed: 420, confirm: 12, maxHoldMs: 90 }); r = headGate.push(measured, t); }
    headTo.yaw = n(r[0]); headTo.pitch = n(r[1]); headTo.roll = n(r[2]); headTo.x = n(p[0]); headTo.y = n(p[1]); headTo.s = Number.isFinite(Number(p[2])) ? Number(p[2]) : 1;
    // OutlierGate.push returns its input on acceptance and its previous
    // accepted array on rejection. Only a fresh input can confirm a jump.
    steadyPhoneHead(face,sample,r!==measured);
    playHead(sample);
    const gap = headAt == null || !Number.isFinite(at) ? 33 : at - headAt;
    headDur = gap > 0 ? L.clamp(gap, 8, 100) : 33; headAt = Number.isFinite(at) ? at : null; headArrive = arrived ?? t;
    // Keep body translation on the original, longer segment. Never
    // extrapolate a rotation past the last actual camera orientation.
    angleDuration=Math.max(8,headDur*(1-.27*turn.drive));
  }
  function apply(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'avatar') {
      const next = L.readAvatarMessage(msg);
      if (!next) return;
      if (next.face !== state.avatar.face || next.character !== state.avatar.character) state.faceSince = now();
      const bgChanged = next.bg !== state.avatar.bg || next.on !== state.avatar.on || !!next.mask !== !!state.avatar.mask;
      const cameOn = next.on && !state.avatar.on;
      const prev = state.avatar;
      if(next.character!==prev.character||next.on!==prev.on||!!next.mask!==!!prev.mask||
         next.hostProfile!==prev.hostProfile||next.hostRest!==prev.hostRest||next.mirror!==prev.mirror)
        forgetHeadPair();
      if(next.character!==prev.character || next.on!==prev.on || !!next.mask!==!!prev.mask)
        debug.presentedAt = 0;
      state.avatar = next;
      try { window.RVHostWorld?.configure(next); window.RVHostBoss?.configure(next); } catch (_) { /* the host stands on its plate */ }
      if(bgChanged||next.character!==prev.character)window.RVStudioCue?.stop();
      Venue?.select(next);
      syncHost(next);
      if (next.character !== prev.character || cameOn || (prev.mask && !next.mask)) {
        unavailable.delete(next.character);paintFailed.delete(next.character);
      }
      if (gifts) { gifts.setSounds(next.sounds !== false); if (cameOn) askGifts(); }
      // V7 shuffle to the beat (heroes): switched on / off / to another amount; and a background he picked himself, or
      // any pick of his while it runs, shows his own background again at once
      const want = !Stage.KILL.shuffle && Beat && next.on && !next.mask && next.shuffle ? next.shuffle : '';
      let repaint = bgChanged;
      if (want !== SH.amount) { SH.amount = want; SH.sh = want ? Beat.createShuffle({ amount: want, seed: (Date.now() & 0xffff) || 1 }) : null; if (SH.bg) repaint = true; SH.bg = null; SH.pulse = 0; if (want) Stage.preload(Beat.HERO_BGS); }
      if (next.bg !== prev.bg || (next.pick || 0) !== SH.pick) { SH.pick = next.pick || 0; if (SH.bg) repaint = true; SH.bg = null; }
      if (repaint&&Venue?.keepUnderlay?.())Stage.cancelFade?.();
      if (repaint&&!Venue?.keepUnderlay?.()){
        if(next.on&&prev.on&&!next.mask&&!prev.mask&&next.bg?.startsWith('preset:')&&prev.bg?.startsWith('preset:'))
          Stage.fadeTo(document.getElementById('bg'),()=>Boot.paint(next),next.bg);
        else { Stage.cancelFade?.();Boot.paint(next); }
      }
    } else if (msg.t === 'v8-cmd' && msg.action === 'host-retry') {
      const a = state.avatar, id = wantedHost(a);
      const failed = id && unavailable.get(id);
      // Consume only this failure once. Leave the cover up until every
      // material on the replacement is ready to draw.
      if (failed && !loading && !resident && id === msg.character && msg.failure === failed.hostFailure) {
        unavailable.delete(id); warmTried.delete(id);
        requestHost(a);
      }
    } else if (msg.t === 'v8-cmd' && msg.action === 'fitting-costume') {
      // Only the private portrait installs this local pose control.
      if(!MANUAL&&window.RVHostExtras?.previewCostume?.(msg,shown))reportDance();
    } else if (msg.t === 'v8-cmd' && msg.action === 'fitting-lights') {
      if(window.RVStudioCue&&!MANUAL){
        window.RVStudioCue.command(msg,state.avatar,shown,Venue?.status());
        reportDance();
      }
    } else if (msg.t === 'v8-cmd' && msg.action === 'host-tongue') {
      const a=state.avatar,age=Date.now()-msg.at;
      if(a.on&&!a.mask&&a.face==='auto'&&shown?.spec?.faceit&&shown.presented&&
         shown.id===a.character&&msg.character===a.character&&
         Number.isSafeInteger(msg.at)&&age>=-150&&age<650)shown.face.tongue?.();
    } else if (msg.t === 'v8-cmd' && msg.action === 'host-kiss') {
      // This is a one-shot on the current character. Never queue through a load.
      const a=state.avatar;
      if(a.on&&!a.mask&&shown?.spec?.faceit&&shown.id===a.character&&a.character===msg.character)
        window.RVHostKiss?.manual(shown);
    } else if (msg.t === 'host-dance') {
      const a=state.avatar, hero=a.on&&!a.mask&&shown?.id===a.character?shown:null;
      try { Dance?.command(hero,msg,MANUAL?now():performance.now()); } catch (_) { danceUnavailable(); }
    } else if (msg.t === 'mask-audio') {
      heroMusic(msg);
    } else if (msg.t === 'mask-event') {
      if (msg.e?.type==='audience') return;
      Venue?.event(msg.e?.type);
      // a viewer event (LIVE Link, or a "Try the effects" button). The Mask takes its own in js/mask-page.js; these are the heroes'.
      const a = state.avatar;
      if (msg.e?.type==='gift' && window.VTMaskPage?.giftTaken?.(msg.e)) return;
      if (gifts && a.on && !a.mask && msg.e && typeof msg.e === 'object') { try { debug.giftLast = gifts.fire(msg.e, a.character, now()); debug.giftEvents = (debug.giftEvents || 0) + 1; } catch (e) { /* an event it does not know */ } }
    } else if (msg.t === 'mic') {
      state.micAt = now();
      anim.pushMic(msg.level, now(), msg.b);
    } else if (msg.t === 'perf') {
      const nativePacket=!MANUAL && wantedHost(state.avatar);
      // Receipt can be later than the preceding draw. A hand exposed in
      // between must not look like a future measurement to the guest bridge.
      const classicPacket=!MANUAL && painted(state.avatar);
      state.perf=msg; state.perfAt=nativePacket||classicPacket?performance.now():now();
      // Native face timing is independent from the hand and body streams.
      // A repeated measurement cannot renew the head or expression.
      if (nativePacket) {
        const sample = Faceit.performanceSample(msg, state.avatar.character);
        if (!sample) return;
        anim.setOverFace(false, sample.captured); // native hold covers the lower face only
        takeFace(sample.face, Number(msg.at), sample);
        return;
      }
      // a hand over the lower face (js/body: perf.hands.overFace): the face holds what it showed before the hand came.
      // A message without the field (an older body module) behaves as before.
      anim.setOverFace(!!(msg.hands && msg.hands.overFace === true), now());
      let signal=msg.face&&typeof msg.face==='object'?msg.face:null;
      if(painted(state.avatar))signal=classicGrade(signal);      // GRADED STRENGTH for the classic faces (phone scores only)
      if(classicPacket)signal=classicPhoneFace(signal);
      if(painted(state.avatar)&&window.RVClassicFace&&window.RVSmooth?.on!==false)signal=window.RVClassicFace.fill(signal);   // scores without points: js/host28/classic-face.js
      takeFace(signal, Number(msg.at));   // tracker already applied mirror
    } else if (msg.t === 'face') {
      if (now() - state.perfAt < PERF_STALE_MS) return;          // a v2 tracker is talking: its v1 status copy is not used
      if (!MANUAL && wantedHost(state.avatar)) {
        const sample = Faceit.performanceSample({at:msg.at,face:msg.ok===true ? fromV1(msg) : null}, state.avatar.character);
        if (sample) takeFace(sample.face, Number(msg.at), sample);
        return;
      }
      takeFace(msg.ok === true ? fromV1(msg) : null, Number(msg.at));
    }
  }

  /**
   * V7 SHUFFLE TO THE BEAT on Ryo / Melanie: the music the app hears (the same numbers the Mask gets) goes through the
   * beat clock. On a phrase line the background changes to another of the three painted places (only when he is on a
   * painted place himself: see-through, green and black are for people who cut the character out, and stay); on every
   * beat a rim of light pulses on the character (never the whole picture, never more than 3 a second). Nothing changes
   * while a gift is in the air, and nothing while the music is silent.
   */
  function heroMusic(m) {
    const a = state.avatar;
    if (!a.on || a.mask) return;
    const room=Venue?.active();
    if (!room && !SH.sh && !Dance?.ready(shown)) return;
    // Keep the sound packet's time independent of the native frame rate.
    // Source loss (including a switch to mic only) also reaches the gate.
    const received=!MANUAL&&(room||Dance?.ready(shown))?performance.now():now();
    if (!Array.isArray(m.f) || m.f.length !== 8 || !m.f.every(Number.isFinite) || (m.s !== 'pc' && m.s !== 'obs')) {
      if(room)Venue.audio(null,m,received);
      return;
    }
    const f = { bass: m.f[0], mid: m.f[1], high: m.f[2], beat: m.f[3], kick: m.f[4], hit: m.f[5], level: m.f[6], bright: m.f[7] }, t = Dance?.ready(shown)?received:now();
    // A like is silent. Only a real local sound should interrupt the music
    // detector. Let choreography continue at its measured tempo during it.
    const held=!!(m.own||gifts?.soundActive?.()||window.VTMaskPage?.heroAudioHeld?.());
    if(room)Venue.audio(f,m,received,held);
    if(held)return;
    if(!SH.sh){
      try { Dance?.audio(f,t,m.s); } catch (_) { /* coast on the current tempo */ }
      return;
    }
    const paintedPlace = Beat.HERO_BGS.includes(a.bg);
    let acts = null;
    try { acts = SH.sh.push(f, t / 1000, { kind: 'hero', busy: !!(gifts && gifts.sample && gifts.sample.busy > 0), bg: SH.bg || a.bg, bgs: paintedPlace ? Beat.HERO_BGS : null }); } catch (e) { acts = null; }
    const k = SH.sh.beat;
    try { Dance?.audio(f,t,m.s,k); } catch (_) { /* coast on the current tempo */ }
    if (k && !k.silent && (k.locked ? k.beat : f.kick > 0.6) && t - SH.pulseAt >= LIGHT.minGapMs) { SH.pulseAt = t; SH.pulse = Math.max(SH.pulse, k.boundary === 'drop' ? 1.6 : k.locked && k.inBar === 0 ? 1 : 0.7); }
    if (!acts) return;
    for (const x of acts) if (x.set === 'bg' && !Venue?.active()) { SH.bg = x.value; SH.changes++; debug.shuffleLast = { at: t, why: acts.why, bg: x.value }; Stage.fadeTo(document.getElementById('bg'), () => Boot.paint({ ...state.avatar, bg: x.value }),x.value); }
  }
  /** what this page tells the app once a second (and with every small picture) */
  function ackBody() {
    const a = state.avatar, k = SH.sh ? SH.sh.beat : null;
    const model = hostState(a);
    const sign = window.VTSignLayer?.status?.();
    const host = model === 'ready' && !heroes[a.character].presented ? 'loading' : model;
    const classic=painted(a)&&shown?.id===a.character&&shown.presented;
    const handSides=(host||classic)&&shown?.id===a.character&&a.on ? ['l','r'].filter(side=>{
      const driven=shown.body?.debug?.arms?.[side];
      if(host)return driven?.handLive===true;
      // Classic hands have an idle animation and a held pose after loss.
      // Neither counts as a measured hand on the desk.
      const m=state.perf,h=m?.hands?.[side],arm=m?.body?.arms?.[side];
      if(!h||!arm||arm.src!=='hand'||driven?.src!=='real'||h.ambiguous||
        !shown.hands3d?.debug?.[side]?.present)return false;
      const at=window.VTBody?.captureTime?.(m,h.at??m.hands.at,state.perfAt);
      return Number.isFinite(at)&&performance.now()-at<=225;
    }) : [];
    return { t: 'avatar-ack', presentedAt: debug.presentedAt || 0, ready: debug.ready && (!painted(a)||!!heroes[a.character]?.presented&&shown===heroes[a.character]) && (!host || (host === 'ready' && shown === heroes[a.character])), on: a.on, character: a.character, fps, w: engine.getRenderWidth(), h: engine.getRenderHeight(), at: Date.now(),
      ...(sign?{sign}:null),
      ...(window.RVTrackHealth?{track:window.RVTrackHealth}:null),      // TRACK GUARD: what is live, for the desk
      ...(Venue?.active()?{venue:Venue.status()}:null),
      ...(window.RVHostWorld?.status?.()?{hostWorld:window.RVHostWorld.status()}:null),
      ...(window.RVHostBoss?.status?.()?{v8:window.RVHostBoss.status()}:null),
      ...(window.RVStudioCue?{studio:window.RVStudioCue.status()}:null),
      ...(window.VTShowAny?{showAny:window.VTShowAny.status()}:null),      // Dec 18: the pre-show countdown over this host (js/v9-show-any.js)
      ...(host==='ready' && shown?.id===a.character && Dance?.ready(shown) ? {dance:Dance.status()} : null),
      ...(host === 'invalid' ? unavailable.get(a.character) : null),
      ...(hostLoading ? { hostLoading } : null),      // PERF2: the picked 3D host is on its way (the stage shows its atom)
      ...(window.RVHandSpells?.enabled?.()?{spell:window.RVHandSpells.hint(),...(window.RVHandSpells.news?.().items.length?{spellNews:window.RVHandSpells.news()}:null)}:null),
      ...(classic?{trackedHands:handSides.length,handSides}:null),
      ...(host ? { hostModel: host, trackedHands:handSides.length, handSides, lowerBody:shown?.id===a.character&&shown.lowerBody?.status ?
          {...shown.lowerBody.status} : null, faceDriver:shown?.id===a.character?shown.face?.source:null } : null),
      ...(host==='ready'&&shown?.id===a.character&&window.RVPortraitMonitor?
        {fireState:window.RVHeroFire?.status?.(),...(a.fitExpressions===true?{expressionMeters:shown.face?.expressionMeters||null}:null)}:null),
      ...(window.VTMaskPage?.roomSignals?.()||{}),
      ...(window.rv27Trace?{rv27:window.rv27Trace.packet()}:{}),
      ...(SH.sh ? { shuffle: SH.amount, look: { bg: SH.bg || a.bg }, changes: SH.changes, bpm: k && k.locked ? Math.round(k.bpm) : 0 } : null) };
  }
  function ack() {
    const a = state.avatar;
    if (a.mask && window.VTMaskPage) return;       // the Mask is shown: js/mask-page.js answers for it
    if (a.on) askGifts(20000);                     // a gift list saved meanwhile counts within 20 s
    Boot.send(ackBody());
  }

  // ------------------------------------------------------------------ start
  const debug = { closeUp: 0, closeUpAt: 0.3, params0: null, ready: false, base: null, mouth: null, blink: false, mouthState: 'closed', tracker: false, params: null, faceMs: 0, head: null, bodyError: null, faceError: null, frameLimit: null };
  window.__vt = {
    errors, debug, state, heroes, apply, anim, HEAD, EYES, SH, LIGHT, rim, get gifts() { return gifts; },
    // STAGE (Dec 18): what js/v9/face-tf-page.js asks before a change of face. prepareHost: null = `a` can show at
    // once (or cannot be helped here); else a promise that settles when its 3D host is in memory, so the old look
    // stays on screen meanwhile. hostShown: that host is the one drawn, with every surface ready.
    prepareHost(a) {
      const id = wantedHost(a), wait = id && !heroes[id] && !parked.has(id) ? warmHost(id) : null;
      if (wait && hostAsk?.id !== id) hostAsk = { id, since: performance.now() };
      return wait;
    },
    get hostLoading() { return hostLoading; },
    hostShown(id) { return !CAST_HOSTS.includes(id) ? true : !!(shown && shown.id === id && shown.presented); },
    /** is this host still being read or built? (js/host28/stage-hold.js: slow is not the same as failed) */
    hostBusy(id) { return !!(loading || warming || painting.has(id) || heroes[id] && !heroes[id].presented); },
    hostHere(id) { return !!heroes[id]; },
    hostAgain(id) { paintFailed.delete(id); },      // Try again on the desk: a painted host whose files failed once is asked for again
    get hostMemory() { return { resident: resident?.id || null, parked: [...parked.keys()], warming: warming?.id || null, loading: loading?.id || null }; },
    /** manual mode: advance the clock by `ms` and draw one frame */
    step(ms) { clock += ms; tick(ms); },
    setSize() { engine.resize(); },
    /** fraction of canvas pixels with any alpha (0 = fully transparent) */
    alphaCoverage() {
      cleared = false; tick(0);          // draw (or clear) now, then read the same buffer
      const gl = engine._gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let n = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 0) n++;
      return n / (w * h);
    },
    get fps() { return fps; },
  };
  try { window.RVHostWorld?.configure(state.avatar); window.RVHostBoss?.configure(state.avatar); } catch (_) { /* no world layer */ }
  Boot.take(apply);        // messages from now on (the state that arrived while this file loaded comes first)
  window.addEventListener('resize', () => { try { if (window.RVHostSize) return window.RVHostSize.fit(engine); } catch (_) { /* as before */ } engine.resize(); });
  window.__vtReady = (async () => {
    const warm=gifts&&new URLSearchParams(location.search).get('giftwarm')!=='0';
    if (MANUAL) {
      if (wantedHost(state.avatar)) await requestHost(state.avatar);
      else {
        // Keep the legacy capture workflow deterministic and off the live
        // clock. No synthetic warm-up shot is ever drawn on a host screen.
        const loaded=await Promise.allSettled(['ryo','melanie'].map(loadHero));
        if(!loaded.some(r=>r.status==='fulfilled'))throw Error('No painted portraits available');
        await scene.whenReadyAsync();
        if(warm)for(const id of ['ryo','melanie']){
          const h=heroes[id];if(!h)continue;
          h.holder.setEnabled(true);
          try{frame(h);await gifts.warm(h);}
          finally{h.holder.setEnabled(false);engine.clear(scene.clearColor,true,true);}
        }
      }
    } else {
      // The selected character starts immediately, independently of every
      // other portrait, its facial atlas and the gift materials.
      if(wantedHost(state.avatar))requestHost(state.avatar);
      else requestPainted(state.avatar);
      if(warm)Promise.resolve().then(()=>gifts.warmPrograms?.())
        .catch(()=>{errors.push('effect programs deferred');});
    }
    if(gifts)debug.gifts=gifts.stats;
    debug.ready = true;
    if (MANUAL) return true;
    askGifts();
    setInterval(ack, 1000);
    setInterval(bringBack, 1000);
    engine.runRenderLoop(() => {
      const t = performance.now();
      const dt = lastTick == null ? 16 : Math.min(100, t - lastTick);
      lastTick = t; clock = t;
      if (t - fpsAt >= 1000) { fps = Math.round(frames * 1000 / (t - fpsAt)); frames = 0; fpsAt = t; }
      tick(dt);
    });
    return true;
  })().catch(err => { errors.push(String(err && err.message || err)); console.error(err); return false; });
})();
