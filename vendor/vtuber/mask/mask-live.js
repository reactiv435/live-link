// V4 MASK: the one object a LIVE page needs. It owns the canvas and glues the mask modules together the way the demo
// renderer does (mask.html), one camera frame and one audio frame at a time, never looking ahead.
// Load order: face-topology.js, mask-core.js, mask-gl.js, mask-looks.js, mask-mood.js, mask-fx.js, mask-sfx.js, mask-live.js.
//
//   const mask = VTMaskLive.create(canvas, { neutral, bsNames, width: 1080, height: 1920 });
//   mask.frame(lm, bs, mat, { width, height }, tMs)   one tracker result: lm = 478 * (x, y, z) exactly as MediaPipe's
//                                                     FaceLandmarker gives them (un-mirrored, 0..1), bs = its 52 blendshape
//                                                     scores in its own order (names passed once as `bsNames`), mat = its
//                                                     4x4 matrix (16 numbers, column-major) or null, tMs = capture time.
//                                                     Pass lm = null when there is no face: the mask holds its last face.
//   mask.audio(f)                                     one result of VTMaskAudio (audio-features.js): { bass, mid, high, beat,
//                                                     kick, hit, level, bright }, about 60 a second. Not called = the mask
//                                                     still lives (it breathes on a quiet default).
//   mask.fire(event)                                  a viewer event, in the shape LIVE Link sends (V4-MASK.md): { type: 'gift' |
//                                                     'like' | 'comment' | 'follow' | 'share', name, gift, coins, count, text }.
//                                                     Returns false when it was ignored (cooldown, rate cap, unknown).
//                                                     Chat commands ("boom", "grow") are read here from comment text.
//   mask.setMode('face' | 'visualizer')               the big button; the change takes 1.5 s
//   mask.setVisualizer('orb' | 'tunnel' | 'yinyang' | 'ridges' | 'blackhole' | 'helix')   which formation the Visualizer shows (remembered by the page);
//                                                     changed while it is on, the points fly from one into the other
//   mask.setBackground('black' | 'summer' | 'ice' | 'forge' | 'nebula' | 'studio' | 'street')   the list is stats().backgrounds
//                                                     (V9 BACKGROUNDS: + mask/v9/worlds.js's; 'face-world' follows the style: worldDue() / worldTake())
//   mask.setHead('none' | 'head' | 'hair' | 'horns' | 'flames' | 'demon')   what is round the face (none = the mask alone)
//   mask.setStyle('classic' | 'core')                 V9: a high-end style on top of the Mask (mask-v9.js, loaded after mask-looks.js;
//                                                     without that file only 'classic' exists). 'core' = Reactiv Core, the gold particle
//                                                     face. The change is a transform, never a cut; styles() lists them
//   mask.setEyeLock(true | false)                     eyes on camera (default true): the eyes point at the lens; stats().eyeLock
//   mask.setPlace({ zoom, x, y })                     V7: where the face sits (x / y in parts of the picture, + = right / up) and how
//                                                     big; the background stays full frame. null = home
//   mask.setColour('#rrggbb' | null, music = true)    V7: a colour he picked (null = Auto: crimson home, the moods move it);
//                                                     music false = the colour holds, true = the song still moves it round his colour
//   mask.setTheme({ light: [r, g, b] } | null)        V9 COLOURS: the light the shaders burn in (linear; null = the house crimson)
//   mask.busy()                                       true while the effect of a gift is playing (shuffle to the beat waits for it)
//   mask.setGiftSounds(true | false)                  procedural gift sounds through this page's own audio output
//   mask.sfxOutput()                                  the gift sounds' output node (a GainNode on the mask's own AudioContext) or null;
//                                                     stats().sfxLevel = 0..1, how loud the gift sounds are right now (0 = none)
//   mask.setGiftMap(rows)                             the gift list (see GIFT MAP in review/V4-PHASE2-NOTES.md)
//   mask.setNeutral(neutral)                          his resting face (from learnNeutral or a saved one)
//   mask.learnNeutral(seconds = 2) -> Promise         collects the frames of the next seconds and makes a neutral from
//                                                     the calmest of them (he should hold a relaxed face); resolves with
//                                                     the neutral object to save (small JSON), rejects when too few faces
//   mask.names()                                      the viewer names to show right now (follow / share / "<name> sent <gift>"),
//                                                     each for 2.5 s; the PAGE draws them (text is not drawn into the canvas)
//   mask.draw()                                       call once per requestAnimationFrame
//   mask.stats()                                      { drawMs, coreMs, frames, faces, mode, visualizer, visualizers: [names], background, backgrounds: [names], audio: bool, warm: bool, sfxLevel }
//   mask.destroy()
// Without a neutral the mask still shows his face, but un-boosted and with the first second's face taken as rest;
// with one, expressions are boosted exactly as in the demos.
(function (root) {
  'use strict';
  // One requested room and one outgoing GPU plate. Requests replace one
  // another while loading. During a reveal only the newest request waits.
  // A full camera never enters this compositor.
  function createRoomSwitch(veil,io){
    let pending=null,cut=null,failed=null;
    const durations=[1.05,1.30,1.24,.40];
    function release(){
      cut=null;
      try{veil.drop();}finally{io.release();}
    }
    function cancel(){pending=null;}
    function reset(){cancel();failed=null;if(cut)release();}
    function check(name){
      try{return io.state(name);}catch(e){return 'fail';}
    }
    function request(name,options={},retake=false){
      failed=null;
      if(!retake&&name===io.current()){cancel();return true;}
      // Warm programs, lighting, pictures and the Babylon runner while
      // the outgoing world is still being animated by its normal clock.
      const status=check(name);
      if(status==='fail'||!veil.warm()){failed=name;cancel();return false;}
      const mode=options.reduced?3:options.style==='velvet'?1:options.style==='atom'?2:0;
      pending={name,mode,retake,waitBeat:options.waitBeat,at:io.clock(),readyAt:null,take:false};
      return true;
    }
    function before(t){
      const q=pending;if(!q)return;
      q.take=false;
      // The wait counts from the first picture drawn: a page may be open long before Start.
      if(!q.drawn){q.drawn=true;q.at=t;}
      const status=check(q.name);
      if(status==='fail'||(status!=='ready'&&t-q.at>(/3d$/.test(q.name)?45:15))){
        failed=q.name;cancel();return;
      }
      if(cut||status!=='ready'){q.readyAt=null;return;}
      if(q.readyAt===null)q.readyAt=t;
      // Only defer to a fresh, locked track. No beat extrapolation.
      if(q.mode!==3&&t-q.readyAt<.55&&q.waitBeat?.()===true)return;
      q.take=true;
    }
    function rollback(){
      failed=cut.to;
      io.restore(cut.from);
      cut.rollback=true;
    }
    function after(t,ok){
      if(cut){
        if(!ok){
          // A failed first upload must not reach the viewer for one frame.
          if(!cut.rollback)rollback();
          veil.paint(0,3);return;
        }
        if(!cut.rollback){
          if(cut.last!==null)cut.age+=Math.max(0,Math.min(.08,t-cut.last));
          cut.last=t;
          const p=cut.age/durations[cut.mode];
          if(p<1){veil.paint(p,cut.mode);return;}
        }
        release();
      }
      const q=pending;
      if(!q?.take||!ok)return;
      cancel();
      if(!veil.capture()){failed=q.name;return;}
      cut={from:io.current(),to:q.name,last:null,mode:q.mode,age:0,rollback:false};
      try{
        io.hold();
        if(!io.select(q.name,q.retake))rollback();
      }catch(e){rollback();}
    }
    function hide(t){
      // A hidden mask cannot advance a room or let a warm-up expire behind
      // the host's camera. Resume the newest choice on a visible frame.
      if(pending){pending.at=t;pending.readyAt=null;pending.take=false;}
      if(cut&&(cut.rollback||cut.last!==null))release();
    }
    // Keep the existing deep-shadow tint with its room, rather than
    // switching the whole camera grade when the first pixel changes.
    function cool(value){
      if(!cut)return value;
      if(cut.cool===undefined)cut.cool=value;
      const p=cut.rollback?0:Math.min(1,cut.age/durations[cut.mode]);
      return cut.cool+(value-cut.cool)*p*p*(3-2*p);
    }
    return {request,before,after,reset,cancel,hide,cool,busy:()=>!!(pending||cut),
      status:()=>({pending:pending?.name||null,from:cut?.from||null,failed})};
  }
  function create(canvas, { neutral = null, bsNames = [], restR = null, width = 1080, height = 1920, look = 'particlesC', giftMap = null, giftSounds = true, background = 'black', visualizer = 'orb', eyeLock = true, v8 = true, gooColour = 'toxic', vizEyes = true, style = 'classic' } = {}) {
    const Core = root.VTMaskCore, GL = root.VTMaskGL, Looks = root.VTMaskLooks, Mood = root.VTMaskMood, Fx = root.VTMaskFx, Sfx = root.VTMaskSfx;
    // Keep the show's shared blendshape order independent of mask changes.
    bsNames = Array.isArray(bsNames) ? bsNames.slice() : [];
    canvas.width = width; canvas.height = height;
    const G = GL.create(canvas);
    const t0 = performance.now(), now = () => (performance.now() - t0) / 1000;
    let core = null, looks = null, provisional = false, finder = null, found = null;
    // V9 (mask-v9.js): a high-end STYLE switched on top of the look. Nothing of it is made until one is asked for.
    let v9 = null;
    // V9 HANDS (mask-hands.js + an effect file): his hands and a live visual between them. Nothing of it is made until it is switched on.
    let hfx = null;
    const handsOn = () => { if (!hfx && root.VTMaskHands) hfx = root.VTMaskHands.create(G); return hfx; };
    let scam = null;      // V9 SMART CAMERA (js/v9/smart-camera.js): made the first time he switches it on; null = the Mask's own camera, untouched
    const styleOn = () => { if (!v9 && root.VTMaskV9) { v9 = root.VTMaskV9.create(G); if (core) v9.setCore(core); } return v9; };
    // V9 CAMERA MODE (mask-cam.js): his real camera is the picture, only the effects are drawn (on a see-through canvas of
    // the page's). Nothing of it is made until the page asks for it; never asked = the Mask exactly as before.
    let cam = null;
    const camOn = () => { if (!cam && root.VTMaskCam) cam = root.VTMaskCam.create(); return cam; };
    // V9 BACKGROUNDS (mask/v9/worlds.js): the newer backgrounds. Nothing of it is made until one of them is asked for.
    const Worlds = root.VTMaskWorlds || null; let wld = null;
    const wldOn = () => { if (!wld && Worlds) wld = Worlds.create(G); return wld; };
    // >>> V9 JOURNEY (mask/v9/journey.js): the visual systems the face transforms into. Nothing of it is made until one is asked for.
    const Journey = root.VTMaskJourney || null; let jrn = null;
    const jrnOn = () => { if (!jrn && Journey) jrn = Journey.create(G); return jrn; };
    function visual(n) { if (!n) { if (S.visual) { S.visual = null; if (jrn) jrn.leave(); } return true; } if (!Journey || !Journey.has(n)) return false; jrnOn().prep(n); S.visual = n; return true; }
    // <<< V9 JOURNEY
    let fx = Fx.create(giftMap ? { map: giftMap } : {});
    const mood = Mood.create();
    // V8 (mask-v8.js): puppet moves, hype layers, the song, the boss fight's look, hand puppets. `v8: false` at create = none of it.
    const stage = v8 !== false && root.VTMaskV8 ? root.VTMaskV8.create({ gooColour, sounds: true }) : null;
    const S = { eyeLock: eyeLock !== false, bg: background, sounds: giftSounds, mode: 'face', viz: Fx.VISUALIZERS.includes(visualizer) ? visualizer : 'orb', frames: 0, faces: 0, coreMs: 0, drawMs: 0, lastDraw: null, audioAt: -9 };
    let a = { bass: 0.25, mid: 0.3, high: 0.2, beat: 0, level: 0.45, bright: 0.8 }, beat = 0;
    const kicks = [];                                   // [t, strength, big strength]
    let head = null, cx = null, cy = 0, cs = 0, lastBs = null, lastSeen = -9, palette = null;
    let centreAt = 0;
    let learn = null, actx = null, sfxOut = null, cueT = 0;
    const playing = [];                                 // gift sounds that are sounding: [end time, level]
    const extra = [];                                   // V9: sounds a layer outside the Mask asked for (the fight in camera mode), on the Mask's clock
    let duck = 1;                                       // V9: the fight's sounds while a song plays (under the music, never louder)
    fx.setVisualizer(S.viz, -9);
    const cmdAt = {}, cuePlayed = new WeakSet();
    const BACKGROUNDS = ['black', 'summer', 'ice', 'forge', 'nebula', 'studio', 'street'];      // the same list, in the same order, as mask-looks.js draws
    const bgState=b=>BACKGROUNDS.includes(b)?'ready':Worlds?.has(b)?wldOn().state(b,S.style||'classic'):'fail';
    const room=createRoomSwitch(G.worldVeil,{
      current:()=>S.bg,clock:now,state:bgState,
      hold:()=>wld?.hold?.(),release:()=>wld?.release?.(),
      restore:previous=>{S.bg=previous;wld?.restore?.();},
      select(b,retake){
        if(retake)return S.bg==='face-world'&&!!wld?.take(S.bg,S.style||'classic');
        if(!BACKGROUNDS.includes(b)&&!wldOn()?.prep(b,S.style||'classic'))return false;
        S.bg=b;return true;
      }
    });

    function build(n) {
      core = Core.create({ neutral: n, bsNames, restR, boost: provisional ? 0 : 1 });
      core.eyeLock = S.eyeLock;
      finder = Core.finder({ names: bsNames, saved: provisional ? null : n });      // no scan, or somebody else's: their own resting face, from calm moments of the show
      looks = Looks.create(G, core);
      if (v9) v9.setCore(core);
      head = null; cx = null; S.look1 = now() + 1;
      warm();
    }
    /**
     * Everything a gift needs for the first time (the point sets, the effect points' program on the graphics card, the
     * sound output and its noise) is made HERE, when the mask is built, not in the frame the first gift starts: two
     * frames of the biggest gift are drawn once, unseen, and the picture is cleared again. Without this the first gift
     * of a show cost one frame of 100 - 400 ms.
     */
    function warm() {
      S.warm = false;
      try {
        const w = Fx.create(), I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
        w.fire({ type: 'gift', gift: 'warm', coins: 100000, count: 1 }, 0); w.fire({ type: 'gift', gift: 'warm', coins: 30, count: 1 }, 0.4); w.fire({ type: 'like', value: 5 }, 1.2); w.setMode('visualizer', 0.2);
        for (const t of [1.3, 1.75, 2.4]) looks.draw(look, { time: t, audio: { bass: 0.5, mid: 0.5, high: 0.5, beat: 0.5, level: 0.5, bright: 0.8 }, kicks: [[0.1, 0.8]], hits: [[0.2, 0.8]], head: { R: I, x: 0, y: 0, scale: 1 }, palette: null, fx: w.sample(t), eyeStyle: 1, bg: S.bg, headPart: 'none', vizEyes: false });      // (vizEyes: the vortex eyes need no warming: they are drawn with the gift's own program and buffer)
        const gl = G.gl; G.worldVeil.warm(); gl.finish();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        S.warm = true;
      } catch (e) { /* a warm-up that fails changes nothing: the first gift then pays for it, as before */ }
      if (S.sounds) audioOut(true);
    }
    /** the gift sounds' output: one gain node on this page's own AudioContext, made once (and warmed: the noise, one silent sound of each kind) */
    function audioOut(warmIt) {
      try {
        if (!actx) {
          actx = new (root.AudioContext || root.webkitAudioContext)();
          sfxOut = actx.createGain(); sfxOut.connect(actx.destination);
          Sfx.schedule(actx, sfxOut, [{ t: 0, kind: 'whoosh', size: 1, dur: 0.05 }, { t: 0, kind: 'bang', size: 1 }, { t: 0, kind: 'boom', size: 1 }, { t: 0, kind: 'charge', size: 1, dur: 0.05 }], actx.currentTime + 0.01, { volume: 0 });
        }
        if (actx.state === 'suspended') actx.resume();
      } catch (e) { /* no audio output here: the mask goes on silently */ }
      return sfxOut;
    }
    function setNeutral(n) {
      // A new host without a saved neutral uses the original first-frame path.
      if(!n&&found){provisional=false;build(found);return;}
      if(!n){core=null;head=null;cx=null;provisional=true;return;}
      provisional = false; found = null; build(n);
    }
    if (neutral) build(neutral);
    if (style && style !== 'classic') setStyle(style);
    // An unbuilt saved room has no prior frame. The built-in studio is
    // immediately drawable and remains under the host until it is warm.
    if(!BACKGROUNDS.includes(background)){
      S.bg='studio';room.request(background,{reduced:true});
    }

    // The skin only needs a model to fit its two eye anchors onto. On a
    // first-ever compact capture, use the bundled UV layout in bind space.
    // This is display geometry only. Never feed it to process(), camera
    // effects, rest capture, a controller, or the detected-face counters.
    function bindSkin() {
      const uv = root.VTFaceCanonical?.UV;
      if (!uv || uv.length < 936) return false;
      const x0 = (uv[66] + uv[266]) / 2, x1 = (uv[526] + uv[724]) / 2;
      const y0 = (uv[67] + uv[267] + uv[527] + uv[725]) / 4;
      const lm = new Float32Array(Core.NL * 3);
      for (let i = 0; i < 468; i++) {
        const x = (uv[i * 2] - (x0 + x1) / 2) / (x1 - x0);
        const y = (y0 - uv[i * 2 + 1]) / (x1 - x0);
        lm[3*i] = x; lm[3*i+1] = y;
        lm[3*i+2] = .18 * (.25 - x*x) - .09 * y*y;
      }
      for (let i = 468; i < Core.NL; i++) lm[3*i] = i < 473 ? -.5 : .5;
      provisional = true;
      build({ lm, gaze: [[0, 0], [0, 0]] });
      core.displayOnly = true;
      return true;
    }

    // The tracker already filters these angles in degrees. Restore a
    // row-major, right-handed head matrix for mask-looks and both skins.
    function compactHead(sample, k) {
      const rad = k * Math.PI / 180;
      const [yaw, pitch, roll] = sample.rot || [0, 0, 0];
      const a = Math.cos(yaw * rad), b = Math.sin(yaw * rad);
      const c = Math.cos(pitch * rad), d = Math.sin(pitch * rad);
      const e = Math.cos(roll * rad), f = Math.sin(roll * rad);
      const [x, y, size] = sample.pos || [0, 0, 1];
      return { R: [a*e + b*d*f, a*f - b*d*e, b*c, -c*f, c*e, d,
        -b*e + a*d*f, -b*f - a*d*e, a*c],
        x: .55 * Math.tanh(2*x) * k, y: .4 * Math.tanh(2*y) * k,
        scale: 1 + (Math.pow(size, .6) - 1) * k };
    }
    // Classic, the point styles and alternate models read the visible
    // mesh. Pose it directly from the measured jaw and blink channels.
    // Start at the bind shape each time. No input is written into the
    // tracker, its raw landmark buffer or its calibration history.
    function compactSurface(sample) {
      const { neutral, coarse, mouth, eyes } = core, bs = sample?.bs;
      const jaw = bs ? bs[25] * (1 - bs[27]) : 0;
      coarse.set(neutral);
      const lip = neutral[14*3+1];
      for (let v = 0; v < 468*3; v += 3) {
        const weight = Math.max(0, Math.min(1, (lip - neutral[v+1]) / .11));
        coarse[v+1] -= jaw * .29 * weight * Math.max(0, 1 - neutral[v]*neutral[v]);
      }
      Core.LIP_IN.forEach((v,j) => {
        if (j > 10) coarse[3*v+1] = neutral[3*v+1] - jaw * .29 * Math.sin((j-10) * Math.PI/10);
        for (let k=0; k<3; k++) mouth.ring[3*j+k] = coarse[3*v+k];
      });
      mouth.open = jaw;
      [Core.EYE_R, Core.EYE_L].forEach((ring,i) => {
        const shut = bs ? bs[10-i] : 0;
        eyes[i].open = 1 - shut;
        for (let j=1; j<8; j++) for (let k=0; k<3; k++) {
          const upper = 3*ring[16-j]+k, lower = 3*ring[j]+k;
          coarse[upper] += (neutral[lower] - neutral[upper]) * shut * .94;
        }
        const x = core.eyeLock || !sample?.gaze ? 0 : sample.gaze[0]*.6;
        const y = core.eyeLock || !sample?.gaze ? 0 : sample.gaze[1]*.45;
        const d = Math.hypot(x,y,1);
        eyes[i].gaze = [x/d,y/d,1/d];
      });
      core.rebuild();
    }
    function compactFace(sample) {
      if (!sample) {
        if (core?.compact) {
          head = compactHead(core.compact, 0);
          compactSurface(null);
          core.compact = null;
          // Never resurrect the raw expression that preceded the gap.
          if (core.rig) core.rig.expired = true;
        }
        return false;
      }
      const style = S.style || 'classic';
      const allowed = root.VTHostMasks?.NAMES?.includes(style) ? root.RVCast?.allows(style)
        : style === 'classic' || root.VTMaskV9?.STYLES?.includes(style);
      if (sample.style !== style || !allowed || cam?.active(now()) || (!core && !bindSkin())) return false;
      if (!sample.frozen) compactSurface(sample);
      core.compact = sample;
      const pose = compactHead(sample, 1);
      head = sample.frozen && head ? { ...head, R: pose.R } : pose;
      // Only a real raw capture can supply a camera anchor.
      S.pic = null;
      lastSeen = -9; lastBs = null;
      return true;
    }

    // A slow private preview must prove the selected model was drawn
    // on this exact frame. Ignore idle, handoff and camera animation.
    function skinMotion() {
      const sample = core?.compact || core?.rig, style = S.style || 'classic';
      const view = looks?.lastView?.();
      if (!sample || sample.expired || sample.idle || sample.blend || sample.style !== style ||
          (core.compact && (!sample.rot || performance.now() - sample.received > 210)) ||
          !head || S.visibleAt !== S.lastDraw ||
          view?.at !== S.lastDraw || view.R !== head.R) return null;
      if (root.VTHostMasks?.NAMES?.includes(style)) {
        if (!v9?.hostmasks?.painted?.(style, S.lastDraw)) return null;
      } else if (style !== 'classic') {
        const state = v9?.stats?.();
        if (!state?.ready || state.style !== style || !state.shown || state.failed || state.throws) return null;
      }
      // A seated speaker can move only their jaw. Use the measured value
      // supplied to this rendered skin, before smoothing, chewing or idle.
      // Never treat a local animation or a redraw as a second phone frame.
      let speechJaw = null;
      if (!sample.chewing && !sample.frozen && root.VTHostMasks?.NAMES?.includes(style)) {
        const scores = core.compact ? sample.bs : core.bs;
        const index = !core.compact && core.bsNames?.length ? core.bsNames.indexOf('jawOpen') : 25;
        const n = index < 0 ? null : scores?.[index];
        if (Number.isFinite(n) && n >= 0 && n <= 1) speechJaw = n;
      }
      return { at: sample.at - performance.timeOrigin, style, run: sample.run, R: view.R, speechJaw, continuous: !sample.frozen };
    }

    function frame(lm, bs, mat, size, tMs) {
      S.frames++;
      if (!lm) return false;
      const idle = !!size.rig?.idle;
      if (learn && !idle) { learn.frames.push({ lm: Array.from(lm), bs: Array.from(bs || []), mat: mat ? Array.from(mat) : null }); learn.size = size; }
      if (!core || core.displayOnly) {
        // no resting face yet: take this one as rest (no boost) until a real one is set or learned
        if (!mat) return false;
        try { provisional = true; build(Core.calibrate([{ lm, bs, mat }, { lm, bs, mat }, { lm, bs, mat }, { lm, bs, mat }, { lm, bs, mat }, { lm, bs, mat }, { lm, bs, mat }, { lm, bs, mat }], bsNames, size)); } catch (e) { return false; }
      }
      const b = performance.now();
      const own = !idle && finder && finder.add(lm, bs, mat, size, tMs, core.neutral);
      if (own) { core.adopt(own); found = own; }
      const ok = core.process(lm, bs, mat, size, tMs);
      if (hfx && !idle) hfx.face(lm, size);
      S.coreMs += (performance.now() - b - S.coreMs) * 0.05;
      if (!ok) return false;
      core.compact = null;
      // The show's breathing idle still draws. It cannot renew a measured
      // face, a camera anchor or a resting-face capture.
      if (idle) { lastBs = null; lastSeen = -9; S.pic = null; }
      else { S.faces++; lastBs = bs; lastSeen = now(); S.pic = size; }
      // Retire the old camera origin on a source change.
      // At 60 Hz an old fixed 0.004 step erased a deliberate lean twice
      // as quickly as it did at 30 Hz. Keep the same eight-second drift.
      if (size.rig?.cut) cx = null;
      const elapsed = Math.max(0, Math.min(100, tMs - centreAt));
      const P = core.pose, k = !size.rig ? .004 : size.rig.idle ? 0 : 1 - Math.exp(-elapsed / 8300);
      centreAt = tMs;
      if (cx === null) { cx = P.x; cy = P.y; cs = P.size; } else { cx += (P.x - cx) * k; cy += (P.y - cy) * k; cs += (P.size - cs) * k; }
      const soft = (v, lim) => lim * Math.tanh(v / lim);
      head = { R: P.R.slice(), x: soft((P.x - cx) / (2 * cs) * 0.55, 0.55), y: soft((P.y - cy) / (2 * cs) * 0.55, 0.4), scale: Math.min(1.18, Math.max(0.86, Math.pow(P.size / cs, 0.6))) };
      return true;
    }
    function audio(f) {
      const t = now();
      a = { bass: f.bass, mid: f.mid, high: f.high, beat: f.beat, level: f.level, bright: f.bright === undefined ? 0.8 : f.bright };
      S.audioAt = t;
      if (scam && scam.on) scam.audio(f, t);      // V9 SMART CAMERA: the director hears the music (only while it is on)
      if (f.kick) { kicks.push([t, f.kick, f.hit || 0]); if (kicks.length > 64) kicks.splice(0, 32); }
      if (f.hit) S.hit = Math.max(S.hit || 0, f.hit);                    // kept until the next draw: the colour turns on the hit itself
    }
    function fire(ev) {
      if (!ev || typeof ev.type !== 'string') return false;
      const t = now();
      if (ev.type === 'comment') {
        const c = String(ev.text || '').trim().toLowerCase().replace(/^!/, '');
        if (Fx.COMMANDS[c]) fx.fire({ type: 'command', text: c, name: ev.name }, t);      // exact word only; the cooldown is inside
        return fx.fire({ type: 'comment', name: ev.name }, t);
      }
      if (ev.type === 'like') return fx.fire({ type: 'like', value: Math.max(1, Math.min(50, Number(ev.count) || 1)) }, t);
      if (ev.type === 'gift' || ev.type === 'follow' || ev.type === 'share' || ev.type === 'command') return fx.fire(ev, t);
      return false;
    }
    function setMode(m) { if (m !== 'face' && m !== 'visualizer') return false; S.mode = m; return fx.setMode(m, now() - (S.worldOnly ? 5 : 0)); }      // HOST WORLDS: behind a 3D host the change is whole at once (no face is ever seen forming)
    function setVisualizer(v) { if (!Fx.VISUALIZERS.includes(v)) return false; S.viz = v; fx.setVisualizer(v, now()); return true; }
    function setBackground(b) {
      // The scripted void in the countdown is a deliberate blackout. A
      // manual request for black goes through switchBackground instead.
      S.resumeRoom=null;
      if(b==='black'){room.reset();S.bg=b;return true;}
      return room.request(b);
    }
    function setGiftSounds(on) { S.sounds = !!on; if (S.sounds && core) audioOut(true); }
    /** eyes on camera (round 5): true = the eyes point at the lens whatever he looks at; blinks and the head are still his */
    function setEyeLock(on) { S.eyeLock = !!on; if (core) core.eyeLock = S.eyeLock; return true; }
    /** The whole brain shows while the song bar is up (Ryan's rule: nothing covers it). The chin stays where it is or goes a little lower and the
     *  head gets a little smaller, just enough; slowly, and it stays a while after the bar has gone, so a bar that comes and goes never makes him jump. */
    const room4 = { a: 0, k: 0, low: 0, seen: -99, at: null };
    function under(place, bottom, back) {
      const P = place || { zoom: 1, x: 0, y: 0 }, V = looks.VIEW, b = back || 1, u = 1 / V.halfH / b, top = 1 - 2 * (bottom + 8) / 1280, crown = (1.95 - V.targetY) * u, chin = (-1.6 - V.targetY) * u;
      if (crown * P.zoom + 2 * P.y <= top) return null;                         // it shows already
      const c = Math.max(-0.42, Math.min(chin * P.zoom + 2 * P.y, -0.40)), zoom = Math.max(P.zoom * 0.7, Math.min(P.zoom, (top - c) / (crown - chin)));
      return { zoom, x: P.x, y: Math.max(-0.5, Math.min(0.5, (top - crown * zoom) / 2)) };
    }
    function placeNow(t) {
      const r = room4, H = root.RVSongHype, st = S.style || 'classic', dt = r.at === null ? 9 : Math.min(0.1, Math.max(0, t - r.at)); r.at = t; let b = null;
      try { b = H && H.native && H.native() ? H.occupiedBox() : null; } catch (e) { b = null; }
      if (b && b.y < 330) { const low = b.y + Math.min(b.h, 89); r.low = r.low && r.k > 0.01 ? Math.max(low, r.low + (low - r.low) * Math.min(1, dt)) : low; r.seen = t; }
      const go = (st === 'classic' || st === 'core') && t - r.seen < 6 ? 1 : 0;
      if (dt === 9) r.a = r.k = go; else { r.a += (go - r.a) * (1 - Math.exp(-dt / 0.45)); r.k += (r.a - r.k) * (1 - Math.exp(-dt / 0.45)); }
      if (!(r.k > 0.002) || !looks) return S.place || null;
      const w = under(S.place, r.low, S.v9back), P = S.place || { zoom: 1, x: 0, y: 0 }; if (!w) return S.place || null;
      return { zoom: P.zoom + (w.zoom - P.zoom) * r.k, x: P.x, y: P.y + (w.y - P.y) * r.k };
    }
    function setPlace(p) { S.place = p && typeof p === 'object' ? { zoom: Math.min(2, Math.max(0.15, Number(p.zoom) || 1)), x: Math.min(0.5, Math.max(-0.5, Number(p.x) || 0)), y: Math.min(0.5, Math.max(-0.5, Number(p.y) || 0)) } : null; return true; }
    function setColour(hex, music) { const c = Mood.hexLinear(hex); S.colour = c ? { hex: hex.toLowerCase(), c, music: music !== false, viz: Mood.customViz(c) } : null; return !!c || hex === null || hex === ''; }
    function busy() { const s = fx.sample(now()); return !!((stage && stage.busy()) || s.busy > 0 || s.missiles.length || s.glints.length || s.lock || Math.abs(s.scale - 1) > 0.02 || s.shatter > 0.05 || s.brace > 0.05 || s.rainbow > 0.05); }
    /** V9: 'classic' (what the Mask has always been) or a style on top of it ('core' = Reactiv Core). The change is a transform, about 1.5 s. */
    function setStyle(name) {
      const was = S.style || 'classic', ok = putStyle(name);
      if (ok && name !== was) { S.look1 = now() + 1; S.mended = false; }      // a change keeps the face that is there: look at it again, and mend it once if it is empty
      return ok;
    }
    function putStyle(name) {
      if (name === 'classic') { S.style = name; if (v9) v9.setStyle(name); if (stage && stage.setHypeTone) stage.setHypeTone('classic', false); return true; }
      const m = styleOn(); if (!m || !m.setStyle(name)) return false;
      S.style = name; if (stage && stage.setHypeTone) stage.setHypeTone(name === 'quantum' || name === 'matrix' ? name : 'classic', name !== 'classic'); return true;
    }
    function setHead(h) { if (!['none', 'head', 'hair', 'horns', 'flames', 'demon'].includes(h)) return false; S.head = h; return true; }
    function setGiftMap(rows) {
      // a new list takes effect for the next gift; what is in the air finishes with the old one
      const mode = S.mode; fx = Fx.create({ map: rows }); fx.setVisualizer(S.viz, -9); if (mode === 'visualizer') fx.setMode('visualizer', now() - 5);
    }
    function learnNeutral(seconds = 2) {
      return new Promise((res, rej) => {
        learn = { frames: [], size: null };
        setTimeout(() => {
          const L = learn; learn = null;
          const good = L.frames.filter((f) => f.mat);
          if (good.length < 20) { rej(new Error('too few frames with a face (' + good.length + ')')); return; }
          try { const n = Core.calibrate(good, bsNames, L.size); setNeutral(n); res(n); } catch (e) { rej(e); }
        }, seconds * 1000);
      });
    }
    // V9 GIFT MISSILES (js/v9/missiles.js + missile-scene.js): the turret's missiles fly on the page's own layer; these two are all
    // they need from the Mask. headState = where his head is on the PAGE (CSS pixels of this canvas, from the last picture drawn:
    // { x, y, scale = px per eye distance, R = face -> page turn, ok = he is tracked }; { mirror: true } when the page flips this
    // canvas). missileHit = one landed on his face ({ tier 1-5, n, face: [x, y, z] in face units}): the Mask FEELS it, on top of
    // the frame's own effect numbers (mask-fx.js is untouched): the spot is chipped / blown out like the Mask's own gift missiles
    // do it, the camera shakes, a flash, and tier 5 blows the whole face apart white-hot and rebuilds it.
    const mhits = [];
    // V9 MELT (mask-melt.js): the 30-second melt of the particle Masks. Nothing of it is made until one is asked for; never
    // asked (or the file not loaded) = the Mask exactly as before. melt(what) -> 'melt' | 'reform' | 'busy' | 'no':
    //   'start'  a trigger (the end of a tier-5 hit): ignored while one runs    'toggle'  the deck's pad: melt, or the early reform
    //   'end'    the early reform                                               'abort'   off at once (a change of look, the boss)
    const Melt = root.VTMaskMelt || null; let melt = null;
    const meltF = { floorY: 0, capY: 0, midX: 0, halfW: 1 }; let meltHead = null;
    /** the stage's own short melt (the 3.6 s puppet move: pad, M key, chat word, big gifts) is playing right now */
    const meltShort = () => !!(stage && stage.state && stage.state.moves && stage.state.moves.melt && stage.state.moves.melt.on);
    /** the long melt is on, or is waiting to start: the short one is refused meanwhile (never two melts on top of each other) */
    const meltBusy = () => !!(S.meltDue || (melt && melt.step(now()).on));
    /** why the Mask cannot melt right now ('' = it can): only the particle Masks melt, only as a face, never over his camera or in a boss fight */
    function meltWhy() {
      if (!Melt || !/^particles/.test(look)) return 'none';
      if (!Melt.STYLES.includes(S.style || 'classic')) return 'look';
      if (S.mode !== 'face') return 'visualizer';
      if (cam && cam.active(now())) return 'camera';
      if (stage && stage.state && stage.state.boss) return 'boss';
      if (!core || !head) return 'face';
      return '';
    }
    const meltSeen = { mode: '', style: '', head: '' };
    /** a change of look (mode, style, head part) or a boss fight ends a melt at once; called before every answer and every picture */
    function meltWatch() {
      const m = S.mode, st = S.style || 'classic', h = S.head || 'none', same = m === meltSeen.mode && st === meltSeen.style && h === meltSeen.head;
      meltSeen.mode = m; meltSeen.style = st; meltSeen.head = h;
      if (melt && (!same || (stage && stage.state && stage.state.boss))) { S.meltDue = false; melt.abort(); }
    }
    function meltCmd(what, why) {
      const t = now(); meltWatch();
      if (what === 'abort') { S.meltDue = false; return melt && melt.abort() ? 'abort' : 'no'; }
      if (what === 'end') return melt && melt.end(t) ? 'reform' : 'no';
      const on = !!(melt && melt.step(t).on);
      if (what === 'toggle' && on) return melt.end(t) ? 'reform' : 'busy';
      if (what !== 'toggle' && what !== 'start') return 'no';
      if (on) return 'busy';                                   // one melt at a time: a new Universe never restarts or stacks it
      if (meltWhy()) return 'no';
      if (meltShort()) { S.meltDue = true; return 'queued'; }      // the short melt is playing: it is let finish, then this one starts (the frame starts it)
      if (!melt) melt = Melt.create();
      return melt.start(t, why || (what === 'toggle' ? 'pad' : 'universe')) ? 'melt' : 'busy';
    }
    const meltState = () => { meltWatch(); const s = melt ? melt.step(now()) : null, w = meltWhy(); return { on: !!(s && s.on), phase: s && s.on ? s.phase : 'off', left: s && s.on && s.phase !== 'reform' ? Math.max(0, Math.round(Melt.MELT_HOLD - s.age)) : 0, can: !w, why: w }; };
    function meltFail(e) { if (melt) { try { melt.restore(); } catch (e2) { /* nothing was bent */ } melt.abort(); } if (!S.meltErr) { S.meltErr = String(e); console.warn('V9 MELT (the melt is put away; the Mask draws on):', e); } }
    const MH = [null, { r: 0.34, s: 0.9, ret: 2.2, size: 1.1, kick: 0.16, fl: 0 }, { r: 0.42, s: 1.0, ret: 2.0, size: 1.5, kick: 0.3, fl: 0 }, { r: 0.6, s: 1.2, ret: 1.7, size: 2.2, kick: 0.55, fl: 0.12, ring: 0.8 }, { r: 0.85, s: 1.4, ret: 1.4, size: 3.0, kick: 0.95, fl: 0.15, ring: 1.1 }, { r: 1.2, s: 1.6, ret: 1.2, size: 3.4, kick: 1.6, fl: 0.15, ring: 1.1, shatter: 1.7 }];
    // Use the same camera, place and fitted mouth geometry that the host
    // saw on the last draw. A fixed displacement from the eye line landed
    // at the nose on the larger looks and missed on a tilted head.
    function mouthPoint(mirror, requireSkin=false) {
      const view=looks?.lastView?.(),ring=core?.mouth?.ring;
      if(!view?.model||!view.vp||!ring?.length||S.visual)return null;
      const skin=S.style==='hatter'?root.VTSkinMask?.last:root.VTHostSkin?.last;
      const mul=(m,p,i)=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+m[i+12];
      const point=(m,p)=>[mul(m,p,0),mul(m,p,1),mul(m,p,2)];
      let local;
      // A transition may have drawn one of the other looks before this one.
      if(skin?.lips&&skin.at===view.at&&(S.style==='hatter'||skin.name===S.style)){
        const {at,upper,lower}=skin.lips;
        const mid=i=>(mul(upper,at,i)+mul(lower,at,i))*.5;
        local=point(skin.fit,[mid(0),mid(1),mid(2)]);
      }else{
        if(requireSkin)return null;
        const c=[0,0,0];
        for(let i=0;i<ring.length;i+=3){c[0]+=ring[i];c[1]+=ring[i+1];c[2]+=ring[i+2];}
        const k=3/ring.length;local=[c[0]*k,c[1]*k,c[2]*k];
      }
      const p=point(view.model,local),w=mul(view.vp,p,3);
      if(!(w>0))return null;
      const x=.5+(mirror?-.5:.5)*mul(view.vp,p,0)/w,y=.5-.5*mul(view.vp,p,1)/w;
      return x>=0&&x<=1&&y>=0&&y<=1?[x,y]:null;
    }
    // A pose measured by the phone can move a rendered mask without
    // providing a raw face mesh. This projection is for visible effects
    // only. Never renew lastSeen, a camera frame, calibration or a blink.
    function displayedHead(o) {
      const q=headState(o), sample=core?.compact;
      if(!sample)return q;
      const age=performance.now()-sample.received;
      const style=S.style||'classic';
      const allowed=root.VTHostMasks?.NAMES?.includes(style)?root.RVCast?.allows?.(style):
        style==='classic'||root.VTMaskV9?.STYLES?.includes(style);
      q.ok=!!(allowed&&age>=-1&&age<=210&&!sample.frozen&&sample.rot&&
        !cam?.active?.(now())&&skinMotion()?.continuous&&q.scale>0&&
        [q.x,q.y,q.scale,...q.R].every(Number.isFinite));
      return q;
    }
    function headState(o) {
      const L = looks && looks.lastView ? looks.lastView() : null, t = now(), mir = !!(o && o.mirror), r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      const cw = (r && r.width) || canvas.clientWidth || G.W, ch = (r && r.height) || canvas.clientHeight || G.H;
      if (!L || !L.vp || !L.R) return { x: cw * 0.5, y: ch * 0.36, scale: ch * 0.057, R: [1, 0, 0, 0, 1, 0, 0, 0, 1], ok: false };
      const m = L.vp, pj = (x, y) => { const w = m[3] * x + m[7] * y + m[15]; return [((m[0] * x + m[4] * y + m[12]) / w * 0.5 + 0.5) * cw, (0.5 - (m[1] * x + m[5] * y + m[13]) / w * 0.5) * ch]; };
      const c = pj(L.hx, L.hy), e = pj(L.hx + L.sc, L.hy), R = L.R, f = mir ? -1 : 1;
      return { x: mir ? cw - c[0] : c[0], y: c[1], scale: Math.hypot(e[0] - c[0], e[1] - c[1]), R: [f * R[0], f * R[1], f * R[2], R[3], R[4], R[5], R[6], R[7], R[8]], ok: !!(head && t - lastSeen < 0.5 && t - L.at < 0.5 && !(cam && cam.active(t))) };
    }
    /** HYPE EVOLUTION (js/v9/hype-forms.js): where his face is in the picture just drawn, as CSS pixels: at(landmark), the irises, and for a modelled
     *  head its outermost points (rim). null = no face is drawn. Read only, nothing is measured or moved here. */
    function outline(o) {
      const L = looks?.lastView?.(), co = core?.coarse;
      if (!L?.vp || !L.model || !co || S.visual || now() - L.at > 0.5) return null;
      const r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null, cw = (r && r.width) || canvas.clientWidth || G.W, ch = (r && r.height) || canvas.clientHeight || G.H, mir = !!(o && o.mirror);
      const go = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
      const pj = (p) => { const q = go(L.model, p), m = L.vp, w = m[3] * q[0] + m[7] * q[1] + m[11] * q[2] + m[15], x = (m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12]) / w * 0.5 + 0.5; return [(mir ? 1 - x : x) * cw, (0.5 - (m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13]) / w * 0.5) * ch]; };
      const skin = S.style === 'hatter' ? root.VTSkinMask?.last : root.VTHostSkin?.last, fits = skin?.rim && skin.at === L.at && (S.style === 'hatter' || skin.name === S.style);
      let rim = null; if (fits) { rim = []; for (let i = 0; i < skin.rim.length; i += 3) rim.push(pj(go(skin.fit, [skin.rim[i], skin.rim[i + 1], skin.rim[i + 2]]))); }
      const iris = core.eyes?.map((e) => pj([e.c[0] + e.gaze[0] * 0.2, e.c[1] + 0.012 + e.gaze[1] * 0.2, e.c[2] + 0.2]));
      return { at: (i) => pj([co[i * 3], co[i * 3 + 1], co[i * 3 + 2]]), iris, rim };
    }
    function missileHit(o) {
      const tier = Math.max(1, Math.min(5, Math.round(Number(o && o.tier) || 1))), p = o && Array.isArray(o.face) && o.face.length === 3 && o.face.every(Number.isFinite) ? o.face.slice() : [0, -0.45, 0.6];
      mhits.push({ t0: now(), tier, pos: p, k: Math.min(1.6, 1 + 0.12 * Math.log2(Math.max(1, Number(o && o.n) || 1))), seed: Math.random() });
      if (mhits.length > 32) mhits.splice(0, 16);
      // V9 FIX, Dec 4 (final review I-1): this flash rides on the blast's own start in the page's flash ledger (js/v9/flash-ledger.js,
      // asked a moment ago by the missile scene for this very blast): a blast the ledger refused flashes the Mask no more (the dent,
      // the burst, the kick, the ring and the shatter all stay). No ledger: as before.
      try { const F = root.VTFlashLedger, L = F && typeof F.page === 'function' ? F.page() : null, l = L && MH[tier].fl ? L.last('missile') : null; if (l && !l.ok && L.now() - l.at < 50) mhits[mhits.length - 1].nofl = true; } catch (e) { /* the flash as before */ }
      return true;
    }
    function withHits(out, t) {
      if (!mhits.length) return out;
      for (let i = mhits.length - 1; i >= 0; i--) if (t - mhits[i].t0 > 5) mhits.splice(i, 1);
      const NI = out.imp.length / 4, HOTC = [1.0, 0.42, 0.12], GOLDC = [1.0, 0.62, 0.16], WHITEC = [1.0, 0.66, 0.24];
      for (const h of mhits) {
        const age = t - h.t0, M = MH[h.tier], col = h.tier >= 5 ? WHITEC : h.tier >= 3 ? GOLDC : HOTC, k = h.k; if (age < 0) continue;
        if (h.tier >= 5 && !h.melt && Melt && age >= Melt.MELT_AFTER_HIT) { h.melt = true; S.meltDue = true; }      // V9 MELT: where a Universe's burst has burnt out, the face melts
        if (out.nImp < NI) { const n = out.nImp++; out.imp.set([h.pos[0], h.pos[1], h.pos[2], M.r * k], n * 4); out.impT.set([age, M.s, M.ret, M.size * k], n * 4); out.impC.set(col, n * 3); }
        if (age < 1.7) out.bursts.push({ pos: h.pos, age, s: M.s, col, size: M.size * k, blast: M.size * k, seed: h.seed });
        if (age < 0.9) { const e = M.kick * k * Math.exp(-age * 6.5); out.kick[0] += e * Math.sin(age * 41 + h.t0 * 7); out.kick[1] += e * Math.cos(age * 33 + h.t0 * 5); out.kick[2] += e; }
        if (M.fl && !h.nofl && age < 0.35 && M.fl * (1 - age / 0.35) > out.flash[3]) out.flash = [col[0], col[1], col[2], M.fl * (1 - age / 0.35)];
        if (M.ring && age < out.ring[0]) { out.ring = [age, M.ring]; out.ringCol = col; }
        if (M.shatter) { out.shatter += M.shatter * (Math.exp(-age * 1.7) - Math.exp(-age * 15)); if (age < 1.9) out.rainbow = Math.max(out.rainbow, Math.min(1, age * 8) * Math.pow(1 - age / 1.9, 1.5)); }
      }
      out.busy += mhits.length;
      return out;
    }
    function sounds(t) {
      // V8 (phase 2): a puppet move is asked for BETWEEN two pictures, with its first sound due at once: that moment is
      // already behind the window the last picture looked through. The stage's sounds are therefore taken by what has
      // not been played yet (a look-back of 0.4 s), each exactly once; a late one plays now.
      let cues = fx.cuesBetween(cueT, t + 0.12), fight = [];
      // V9: while a song plays in a fight (duck < 1) the stage's sounds and the camera-mode fight's sounds go out on their own, turned down
      if (stage) { const sc = stage.cuesBetween(cueT - 0.4, t + 0.12).filter((c) => !cuePlayed.has(c)); for (const c of sc) cuePlayed.add(c); if (sc.length) { const late = sc.map((c) => (c.t < t ? { ...c, t } : c)); if (duck < 1) fight = late; else cues = cues.concat(late); } }
      if (extra.length) fight = fight.concat(extra.splice(0).map((c) => (c.t < t ? { ...c, t } : c)));
      cueT = t + 0.12;
      if (S.sounds && fight.length) {
        try {
          const out = audioOut(false);
          if (out) { Sfx.schedule(actx, out, fight.map((c) => ({ ...c, t: c.t - t })), actx.currentTime + 0.02, { volume: duck }); for (const c of fight) { const k = Math.sqrt(Math.max(0.3, c.size || 1)); playing.push([c.t, c.t + (c.kind === 'boom' ? 1.0 + 0.35 * k : Math.max(0.3, c.dur || 0.4)) + 0.1, Math.min(1, (c.kind === 'boom' ? 0.6 : c.kind === 'bang' ? 0.4 : 0.2) * k * duck)]); } }
        } catch (e) { /* no audio output here: the fight goes on silently */ }
      }
      if (!S.sounds || !cues.length) return;
      try {
        const out = audioOut(false); if (!out) return;
        Sfx.schedule(actx, out, cues.map((c) => ({ ...c, t: c.t - t })), actx.currentTime + 0.02);
        for (const c of cues) { const k = Math.sqrt(Math.max(0.3, c.size || 1)), len = c.kind === 'boom' ? 1.0 + 0.35 * k : c.kind === 'bang' ? 0.3 : Math.max(0.3, c.dur || 0.5); playing.push([c.t, c.t + len + 0.1, Math.min(1, (c.kind === 'boom' ? 0.6 : c.kind === 'bang' ? 0.4 : 0.15) * k)]); }
        if (playing.length > 96) playing.splice(0, 48);
      } catch (e) { /* no audio output here: the mask goes on silently */ }
    }
    /** 0..1: how loud the mask's own gift sounds are right now (0 = none sounding, or sounds off). From what was scheduled, not measured. */
    function sfxLevel() { const t = now(); let v = 0; for (const p of playing) if (t >= p[0] - 0.05 && t < p[1]) v = Math.max(v, p[2] * Math.min(1, (p[1] - t) / 0.25 + 0.2)); return S.sounds ? v : 0; }
    function hfxFail(e) { if (!S.hfxErr) { S.hfxErr = String(e); console.warn('V9 HANDS:', e); } }
    /** GROUP CAMERA: two or more people on his real camera and nobody is scanned. place(w, h) = where the boss battle happens; null = one
     *  host again. No face is waited for, and the Mask nobody sees is not worked out: only the effects layer is drawn. */
    function nobody(place) {
      const fn = typeof place === 'function' ? place : null;
      if (fn === (S.nobody || null)) return true;
      S.nobody = fn; if (camOn()) cam.still(fn);
      return true;
    }
    function drawNobody() {
      const b = performance.now(), t = now(); S.lastDraw = t; S.hit = 0;
      sounds(t);
      if (cam && cam.active(t)) cam.frame(t, { core: null, fx: fx.sample(t), pic: null });
      S.drawMs += (performance.now() - b - S.drawMs) * 0.05;
      return true;
    }
    function draw() {
      if (S.nobody) return drawNobody();
      if (!core) return false;
      if (!head) { if (!S.worldOnly) return false; head = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], x: 0, y: 0, scale: 1 }; }      // HOST WORLDS: no tracked face is needed for a world behind a host
      const b = performance.now(), t = now(), dt = S.lastDraw === null ? 1 / 30 : Math.min(0.1, t - S.lastDraw);
      S.lastDraw = t;
      // one look at the face a second after it is made: an empty or inside-out one (Core without its gold) is made again, once, from the face that is there (Face Cam shows none: it waits)
      if (S.look1 && t > S.look1 && !(cam && cam.active(t))) { S.look1 = 0; if (!S.worldOnly && !S.mended && !Core.whole(core)) { S.mended = true; console.warn('the mask came up empty: made again'); core = null; head = null; cx = null; provisional = true; return false; } }
      if (core.compact) {
        const age = b - core.compact.received;
        if (age >= 340) compactFace(null);
        else if (age > 210) head = compactHead(core.compact, (340 - age) / 130);
      }
      const live = t - S.audioAt < 1.5;
      const au = live ? a : { bass: 0.25, mid: 0.3, high: 0.2, beat: 0, level: 0.45, bright: 0.8 };
      const ks = [], hs = [];
      for (let k = kicks.length - 1; k >= 0 && ks.length < 8; k--) ks.push([t - kicks[k][0], kicks[k][1]]);
      for (let k = kicks.length - 1; k >= 0 && hs.length < 4; k--) if (kicks[k][2]) hs.push([t - kicks[k][0], kicks[k][2]]);
      const hitNow = live ? S.hit || 0 : 0; S.hit = 0;
      const moodNow = mood.step({ level: au.level, bass: au.bass, beat: au.beat, bright: au.bright, hit: hitNow }, t - lastSeen < 0.5 ? lastBs : null, bsNames, dt);
      // a colour he picked wins over the light of the background (the background still shows, in its own colours)
      palette = S.colour ? Mood.custom(moodNow, S.colour.c, S.colour.music) : Mood.tint(moodNow, S.bg);
      sounds(t);
      // V9 CAMERA MODE: the effects go onto his real face; once the change is over the Mask itself is not drawn at all
      if (hfx && cam && cam.active(t) && cam.k(t) >= 1) { try { hfx.pre(t, dt, { audio: au, kicks: live ? ks : [], hits: live ? hs : [] }); } catch (e) { hfxFail(e); } }      // V9 GALAXY: there too the hands layer (his galaxy's host) steps; js/v9/galaxy-cam.js draws it on camera mode's layer
      if (cam && cam.active(t) && cam.frame(t, { core, fx: fx.sample(t), pic: S.pic }) >= 1) { room.hide(t); S.drawMs += (performance.now() - b - S.drawMs) * 0.05; return true; }
      // V9 MELT: the stage's own short melt (a puppet move) is let finish first; then the head everything hangs on sinks with the face.
      // (`head` is the sunk head for the next two lines only: the stage's step and the scene; his own head is put back right after.)
      if (meltHead) { head = meltHead; meltHead = null; }
      const here = placeNow(t);      // where he stands in this picture: his own place, or a little lower and smaller under the song bar
      let mOn = false;
      if (Melt && (S.meltDue || melt)) {
        try {
          if (melt) melt.restore();
          meltWatch();
          if (S.meltDue && !meltShort()) { S.meltDue = false; meltCmd('start', 'universe'); }
          const ms = melt ? melt.step(t) : null;
          if (ms && ms.on && meltWhy()) melt.abort();
          else if (ms && ms.on) {
            const V = looks.VIEW, P = here, ps = P ? P.zoom : 1;
            meltF.floorY = V.targetY + (Melt.MELT_FLOOR - (P ? 2 * P.y : 0)) / ps * V.halfH; meltF.capY = V.targetY + (Melt.MELT_MOUTH_CAP - (P ? 2 * P.y : 0)) / ps * V.halfH; meltF.halfW = V.halfH * (G.W / G.H) / ps; meltF.midX = -(P ? 2 * P.x : 0) / ps * V.halfH * (G.W / G.H);
            const hd = melt.carrier(head, meltF, t); if (hd !== head) { mOn = true; meltHead = head; head = hd; }
          }
        } catch (e) { meltFail(e); if (meltHead) { head = meltHead; meltHead = null; } mOn = false; }
      }
      const fxS = withHits(fx.sample(t), t), o = stage ? stage.pre(t, { core, palette, fx: fxS, head, place: here, mood: moodNow, colour: S.colour ? S.colour.c : null, audio: au }) : null;
      const scene = { time: t, audio: au, kicks: live ? ks : [], hits: live ? hs : [], head: o ? o.head : head, palette: o ? o.palette : palette, fx: o ? o.fx : fxS, eyeStyle: 1, bg: S.bg, headPart: S.head || 'none', place: o ? o.place : here, vizCol: S.colour ? S.colour.viz : null, v8: o ? o.v8 : null, vizEyes: vizEyes !== false, crim: S.crim || null };
      if (meltHead) { head = meltHead; meltHead = null; }      // V9 MELT: his own head again
      if (mOn) { try { if (melt.apply(core, head, t)) { scene.palette = melt.palette(scene.palette); scene.pts = melt.points(); } } catch (e) { meltFail(e); } }      // V9 MELT: his live mesh, bent for this picture only (put back after the drawing)
      wld?.tick?.(t);
      if(S.resumeRoom){const saved=S.resumeRoom;S.resumeRoom=null;room.request(saved,{reduced:true});}
      room.before(t);
      scene.needsWorld=!BACKGROUNDS.includes(S.bg);
      if(wld||scene.needsWorld||window.RVLightShow?.wanted?.()){
        try{scene.bgx=wldOn()?.hook(S.bg,S.style||'classic',t,true);}
        catch(e){scene.bgx=null;}
      }
      if(room.busy()){
        scene.roomFrame=ok=>room.after(t,ok);
        scene.roomCool=room.cool;
      }
      // V9: a style that is on (or on its way in or out) takes the palette and the effects through its own hands and draws itself into the same scene
      // Only the classic mesh has the damage holes. Keep those uniforms on
      // that mesh and leave the selected style in front throughout the fight.
      // Heat and the other stage effects still reach the selected style.
      const u8 = scene.v8 && scene.v8.u;
      const styleU = u8 && stage && stage.state && stage.state.boss ?
        { ...u8, nDmg:0, gone:false, v8:[0,u8.v8[1],u8.v8[2],u8.v8[3]] } : u8;
      const sty = v9 ? v9.pre(t, dt, { palette: scene.palette, fx: scene.fx, v8u: styleU || null, audio: au, hits: scene.hits }) : null;
      if (sty) { scene.palette = sty.palette; scene.fx = sty.fx; scene.v9 = sty.hook; } S.v9back = scene.v9 && scene.v9.back || 1;
      // V9 HANDS: off or no hand up = null = the scene is what it was
      // (galaxy fix 1, C1: the layer guards itself, js/v9/mask-hands.js; an error that still comes out of it = said once, the Mask draws on, as the smart camera below)
      let hf = null;
      if (hfx) { try { hf = hfx.pre(t, dt, { audio: au, kicks: scene.kicks, hits: scene.hits }); if (hf) { scene.hfx = hf; scene.faceK = hf.faceK; scene.place = hfx.place(scene.place); } } catch (e) { hf = null; scene.hfx = undefined; scene.faceK = undefined; hfxFail(e); } }      // (V9 GALAXY: faceK = the face button, undefined = the Mask as it is)
      if (scam) { try { scam.frame(t, dt, scene, stage, v9); } catch (e) { scene.cam = null; if (!scam.err) { scam.err = String(e); console.warn('V9 SMART CAMERA:', e); } } }      // V9 SMART CAMERA: off = it touches nothing; an error in it = said once, the Mask draws on
      // >>> V9 JOURNEY: a visual that is on and can draw IS the picture (the face is not drawn; the stage rests); it cannot draw or it throws = the face, said once
      if (S.visual) { try { const hsJ = headState(null), cwJ = canvas.clientWidth || G.W, chJ = canvas.clientHeight || G.H, jd = jrnOn().hook(S.visual, t, dt, { audio: au, kicks: scene.kicks, hits: scene.hits, live, centre: hsJ.ok ? [hsJ.x / cwJ, 1 - hsJ.y / chJ] : null }); if (jd) { room.hide(t); scene.roomFrame=scene.roomCool=null; scene.bgx = jd; scene.faceK = 0; scene.v8 = null; } } catch (e) { if (!S.jrnWarned) { S.jrnWarned = true; console.warn('V9 JOURNEY: a visual threw (the face that frame; the Mask keeps drawing):', e && e.message ? e.message : e); } } }
      // <<< V9 JOURNEY
      // HOST WORLDS (js/host28/host-world.js): the world alone, behind a 3D host. The face is not drawn; a Visualizer or a Journey visual still is.
      if (S.worldOnly && !S.visual && S.mode !== 'visualizer') { scene.faceK = 0; scene.v8 = null; }
      // Vanish: the world stays, the face goes. The number comes from the clock and is 1 again when the spell ends.
      // Behind a hero (HOST WORLDS) it is the hero who goes, and the world is told the same way.
      scene.away = root.RVSpellVanish?.away?.() || 0; scene.tear = !S.worldOnly && root.RVSpellVanish?.tear?.() || null;
      if (scene.tear?.k > .95) { scene.faceK = 0; scene.v8 = null; }
      // the body glow (js/v9/body-glow.js) lies behind this Mask: it takes its outline from what is drawn after the room
      if (!S.worldOnly && !S.visual) try { window.RVBodyGlow?.mask?.(G, scene, canvas); } catch (e) { /* no light this frame */ }
      looks.draw(look, scene);
      if (S.mode === 'face' && !S.visual && !S.worldOnly && scene.faceK !== 0) S.visibleAt = t;
      if (melt) melt.restore();      // V9 MELT: the mesh is his again (if the drawing threw: put back at the start of the next picture)
      if (stage) stage.post();
      S.drawMs += (performance.now() - b - S.drawMs) * 0.05;
      return true;
    }
    return {
      /** The gift sounds' output: a GainNode on the mask's own AudioContext (`node.context`), connected to that context's
       *  destination. The page may connect it on to an analyser of its own. null when this page has no audio output. */
      sfxOutput: () => (S.sounds ? audioOut(false) : sfxOut),
      // Meter packets are frequent. Read an existing cue envelope without
      // allocating a full stats snapshot or starting an audio context.
      soundLevel: () => actx?.state === 'running' ? sfxLevel() : 0,
      parkLiveWorlds: () => {
        const id=room.status().pending||S.bg;
        room.reset();wld?.parkLiveWorlds?.();
        if(/3d$/.test(S.bg))S.bg='studio';
        if(id!==S.bg)S.resumeRoom=id;
      },
      // V8: the puppet show. All of these are no-ops (false / null) when the mask was made with v8: false.
      puppet: (name, o) => (stage ? stage.puppet(name, o || {}, now()) : false), release: (name) => (stage ? stage.release(name, now()) : false),
      setHype: (rank, k) => { if (stage) stage.setHype(rank, k, now()); return !!stage; }, hypePlus: () => (stage ? stage.hypePlus(now()) : false),
      // release A (album eating): cover = a song on air gives the Mask its colour only; eat = the Mask eats the cover (no image =
      // a glowing record), chomps on the beat and chews; verdict = it spits his word ('fire' | 'gem' | 'solid' | 'promising');
      // gulp = it swallows, no word. score = a LIVE Link 2.3.0's number, as before.
      cover: (o) => { if (stage) stage.cover(o, now()); return !!stage; }, songOff: () => { if (stage) stage.songOff(); },
      eat: (o) => (stage ? stage.eat(o, now()) : false), verdict: (word) => (stage ? stage.verdict(word, now()) : false), gulp: () => (stage ? stage.gulp(now()) : false),
      /** fix round V-2: a word that was owed (the song was eaten earlier and swallowed with no word): a belch, then the word with its title */
      belch: (word, o) => (stage ? stage.belch(word, o || {}, now()) : false),
      score: (n) => { if (stage) stage.score(n, now()); return !!stage; },
      /** V9 HYPE: the look of the ranks ('classic' = as it always was, 'aura' | 'orbit' | 'smoke' | 'material' | 'stage'); a gifter's picture joins the orbit */
      setHypeStyle: (name) => (stage && stage.setHypeStyle ? stage.setHypeStyle(name) : false), hypeStyles: () => (stage && stage.hypeStyles ? stage.hypeStyles() : ['classic']),
      /** the hype look that is REALLY drawing ('classic' when a look could not be made on this card) */
      hypeStyle: () => (stage && stage.state && stage.state.hypeStyle ? stage.state.hypeStyle : 'classic'),
      gifter: (viewer, coins) => (stage && stage.gifter ? stage.gifter(viewer, coins, now()) : false),
      boss: (s) => { if (stage) stage.boss(s); }, vote: (v) => { if (stage) stage.vote(v); }, hands: (p, o) => { if (stage) stage.hands(p, o); },
      /** what the 2D layer over the canvas draws this frame (mask-hud.js): bars, the vote, names on missiles, the cover, the score */
      hud: () => (stage ? stage.hud() : null), v8: () => stage, clock: now,
      /** V8 phase 2: Mirror is on (the page flips this canvas as a whole): words the Mask spells in points are drawn flipped, so they read right */
      setMirror: (on) => { if (stage && stage.setMirror) stage.setMirror(!!on); },
      /** where the fight's bars sit, 0 (top) .. 1 (bottom) of the part TikTok leaves free: the Mask makes room on the other side */
      setBars: (y) => { if (stage && stage.setBars) stage.setBars(Number(y) || 0); },
      /** one soft full-frame flare (a big gift); goes through the stage's own limit (never 3 a second) */
      flare: () => (stage ? stage.flash(now(), [1.0, 0.82, 0.5], 0.45) : false),
      frame, compactFace, skinMotion, audio, fire, setMode, setVisualizer, setBackground, setHead, setStyle,
      currentStyle: () => S.style || "classic",
      /** HOST WORLDS: true = this Mask draws only its world (and a Visualizer / Journey visual when one is on), for the layer behind a 3D host */
      setWorldOnly: (on) => { S.worldOnly = !!on; return true; },
      worldDue: () => !room.busy()&&!!wld?.due(S.bg,S.style||'classic'),
      worldTake: options => S.bg==='face-world'&&room.request(S.bg,options,true),
      switchBackground: (b,options)=>{S.resumeRoom=null;return room.request(b,options);},
      cancelBackground: room.cancel,
      backgroundBusy: room.busy,
      backgroundStatus: room.status,
      bgState,
      /** V9 GIFT MISSILES: where his head is on the page, and a turret missile landing on his face (see headState / missileHit above) */
      headState, displayedHead, mouthPoint, missileHit, outline,
      /** V9 MELT: the 30-second melt (see meltCmd above) and what it is doing: { on, phase, left (s), can, why } */
      melt: (what, why) => meltCmd(what === undefined ? 'toggle' : what, why), meltState,
      /** SHOW FIX 4: the mouth missiles for the page's missile layer (js/v9/missile-scene.js). volleyExt(true) = that layer draws them (the Mask
       *  then draws none of its own); mouthShots({ mirror }) -> this frame's [{ id, i, x, y (page pixels), land? }] */
      volleyExt: (on) => { if (stage && stage.state) stage.state.volExt = !!on; return !!on; },
      mouthShots: (o) => {
        const list = stage && stage.state && stage.state.volExt ? stage.state.volOut : null; if (!list || !list.length) return [];
        const mir = !!(o && o.mirror), r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null, cw = (r && r.width) || canvas.clientWidth || G.W, ch = (r && r.height) || canvas.clientHeight || G.H;
        return list.map((m) => ({ id: m.id, i: m.i, x: (mir ? 1 - m.nx : m.nx) * cw, y: m.ny * ch, land: !!m.land }));
      },
      /** V9 MELT: the same `puppet` as above (this later key is the one that counts), but the short "melt" move is refused while the long melt is on or waiting */
      puppet: (name, o) => (name === 'melt' && meltBusy() ? false : (stage ? stage.puppet(name, o || {}, now()) : false)),
      /** V9 HANDS: the hand effect on / off ({ effect: 'particle-play', room: true }); handsInput = the hand model's hands as the tracker sends them
       *  ({ aspect, face? }); handsState = his hands for other modules (place, speed, pose: a gift missile can ask where a hand is) */
      // Only the private standby can request this. Keep hands disarmed.
      prepareHandPowers: () => handsOn()?.preparePowers?.()!==false,
      handsFx: (on, o) => { const h = on ? handsOn() : hfx; if (!h) return false; if (o && o.effect) h.setEffect(o.effect); if (o && o.room !== undefined) h.setRoom(o.room); if (o && o.gain) h.setGain(o.gain); h.setOn(!!on); return true; },
      handsInput: (hands, o) => { if (hfx) hfx.input(hands, o, now()); }, handsState: () => (hfx ? hfx.state() : null), handsStats: () => (hfx ? hfx.stats() : { on: false }),
      /** V9 GALAXY: the galaxy's host (js/v9/galaxy.js) on the hands layer, or null to take it off -> false on a page without the hands layer */ handsHost: (h) => { const x = h ? handsOn() : hfx; return x ? x.setHost(h || null) || !h : false; },
      /** (galaxy fix 1, I4) one small step of making his galaxy on the graphics card ahead of his key; called BETWEEN frames -> true = done / nothing to do */ handsWarm: () => (hfx && typeof hfx.warm === 'function' ? hfx.warm() : true),
      /** V9 SMART CAMERA: on / off (off = the Mask's own camera, untouched) -> the camera (stats, aside, fire), or null on a page without smart-camera.js */ smartCam: (on, o) => { if (on && !scam && root.VTSmartCam) scam = root.VTSmartCam.create(o); if (scam) scam.setOn(!!on); return scam; },
      handEffects: () => (root.VTMaskHands ? root.VTMaskHands.effects() : []),
      /** V9: sounds for a layer outside the Mask (the fight in camera mode): [{ t (the Mask's clock), kind, size, dur }]; and how loud the fight's sounds are (1 = as tuned, lower while a song plays) */
      cues: (list) => { if (Array.isArray(list)) for (const c of list) if (c && typeof c.kind === 'string') extra.push(c); if (extra.length > 200) extra.splice(0, 100); }, setDuck: (v) => { duck = Math.min(1, Math.max(0.2, Number(v) || 1)); }, duck: () => duck,
      /** V9 CAMERA MODE: the effects-only layer (mask-cam.js: layer, set, align, showAlign, face, k, anchor, hooks), or null when that file is not loaded */
      camera: () => camOn(), nobody,
      /** DEC 9 CAMERA HANDS: the music as the Mask hears it right now (null when it has heard nothing for 1.5 s); lastKick = [t, strength, big] */
      audioNow: () => (a && now() - S.audioAt < 1.5 ? { bass: a.bass, mid: a.mid, high: a.high, beat: a.beat, level: a.level, lastKick: kicks.length ? kicks[kicks.length - 1] : null } : null),
      /** V9: the styles this build has (the first is the classic Mask) and what the style is doing right now */
      styles: () => (root.VTMaskV9 ? root.VTMaskV9.STYLES.slice() : ['classic']), styleStats: () => (v9 ? v9.stats() : { style: 'classic', shown: 0, ready: false, points: 0 }), setPlace, setColour, setTheme: (o) => { const c = o && o.light; S.crim = Array.isArray(c) && c.length === 3 && c.every((v) => Number.isFinite(v)) ? [Math.min(1, Math.max(0, c[0])), Math.min(1, Math.max(0, c[1])), Math.min(1, Math.max(0, c[2]))] : null; return true; }, busy, setGiftSounds, setGiftMap, setNeutral, learnNeutral, draw, setEyeLock,
      /** >>> V9 JOURNEY: a visual system in the face's place (a name of VTMaskJourney.list(), or null = the face) -> false = no such visual; visualState(name) = 'ready' | 'wait' | 'fail' (asking starts its making); visualStats() <<< */
      visual, visualState: (n) => (Journey && Journey.has(n) ? jrnOn().state(n) : 'fail'), visualStats: () => ({ visual: S.visual || null, list: Journey ? Journey.list() : [], ...(jrn ? jrn.stats() : {}) }),
      styleSnap: () => { if (v9 && typeof v9.snap === 'function') v9.snap(); },      // V9 TRANSFORMS (js/v9/face-tf-page.js): the asked-for style whole at once, under its transform
      /** the short-lived names to show right now: [{ text, kind: 'follow' | 'share' | 'gift', age (s, of 2.5) }], at most two. The page draws them. */
      names: () => fx.sample(now()).names,
      stats: () => ({ drawMs: S.drawMs, coreMs: S.coreMs, frames: S.frames, faces: S.faces, mode: S.mode, visualizer: S.viz, visualizers: Fx.VISUALIZERS.slice(), background: S.bg, backgrounds: BACKGROUNDS.concat(Worlds ? Worlds.LISTED : []), audio: now() - S.audioAt < 1.5, warm: !!S.warm, eyeLock: S.eyeLock, place: S.place || null, colour: S.colour ? S.colour.hex : '', colourMusic: S.colour ? S.colour.music : true, sfxLevel: sfxLevel(), neutral: core && !core.displayOnly ? (found ? 'found' : provisional ? 'provisional' : 'set') : 'none', renderer: G.info.renderer, style: S.style || 'classic', ...(cam ? { camera: cam.stats() } : null) }),
      destroy() { room.reset(); try { if (actx) actx.close(); } catch (e) { /* ignore */ } const lose = G.gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); },
    };
  }
  root.VTMaskLive = { create };
})(typeof globalThis !== 'undefined' ? globalThis : self);
